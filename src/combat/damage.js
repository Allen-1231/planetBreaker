import { state } from '../core/state.js';
import { V3 } from '../core/scene.js';
import { BELT_R, ORDER, SUN_R } from '../data/solarSystem.js';
import { bodies } from '../world/planets.js';
import { ZERO, belt, fieldCands, rings } from '../world/asteroids.js';
import { burst } from '../fx/particles.js';
import { HULL_MAX, PLANET_REWARDS, game } from '../game/session.js';
import { explosion } from '../fx/flares.js';
import { beginCollapse, breakPlanet } from '../fx/planetBreak.js';
import { spawnDebris } from '../fx/debris.js';
import { enemies, hurtEnemy } from './enemies.js';
import { award, bump } from '../game/score.js';
import { planetDamageMultiplier, stopAttack } from './planetAttacks.js';
import { absorbWithShield } from './powers.js';
import { hitMeteor } from './meteors.js';
import { hullDistance } from './shipBody.js';
import { boss, bossHit } from './sunBoss.js';

/* ---------- core update (no rendering) ---------- */
export function damage(amount, kind) {
  if ((game.invuln > 0 && kind !== 'bullet') || game.result) return false;
  if (game.dashT > 0 || absorbWithShield()) return false; // 側閃期間無敵；護盾可擋一次
  amount *= 1 - 0.12 * game.up.hull;
  if (kind === 'bullet' || kind === 'drone' || kind === 'beam' || kind === 'planetAttack') amount *= 0.65;
  game.hull -= amount;
  game.invuln = kind === 'bullet' ? game.invuln : kind === 'heat' ? 0 : 0.6;
  game.hits++;
  game.hitLog[kind] = (game.hitLog[kind] || 0) + 1;
  if (kind !== 'heat') {
    if (amount >= 8) {
      if (game.combo >= 4) state.events.push({ type: 'comboBreak' });
      game.combo = 0;
      game.comboT = 0;
    } else if (game.comboT > 0) game.comboT = Math.max(0.05, game.comboT - 1.2);
  }
  state.shake = Math.max(state.shake, Math.min(2.2, 0.5 + amount * 0.06));
  state.redVig = Math.max(state.redVig, kind === 'bullet' ? 0.55 : 1);
  state.kick += kind === 'bullet' ? 0.012 : 0.03;
  state.events.push({ type: 'hit', kind: kind, amount: amount });
  return true;
}
const COLLAPSE_SECONDS = 2.4; // 血量歸零到炸開之間的塌縮演出

export function nearestPlanet() {
  let best = null,
    bd = 1e12;
  ORDER.forEach(function (id) {
    const P = bodies[id];
    if (P.state === 'dead') return;
    const d = game.pos.distanceTo(P.pos) - P.R,
      rel = d / P.R;
    if (rel < bd) {
      bd = rel;
      best = { id: id, alt: d, rel: rel };
    }
  });
  const ds = game.pos.length() - SUN_R;
  if (ds / SUN_R < bd || !best) best = { id: 'sun', alt: ds, rel: ds / SUN_R };
  return best;
}
export function targetPlanet() {
  if (game.hitPl && game.hitPl.state !== 'dead' && game.t - game.hitPlT < 6) return game.hitPl;
  let best = null,
    bd = 1e12;
  ORDER.forEach(function (id) {
    const P = bodies[id];
    if (P.state === 'dead') return;
    const d = game.pos.distanceTo(P.pos);
    if (d < bd) {
      bd = d;
      best = P;
    }
  });
  return best;
}
export function prepField(f) {
  f.group.updateMatrixWorld(true);
  f.spin.updateMatrixWorld(true);
  f.inv.copy(f.spin.matrixWorld).invert();
}
export const lp = new V3();
export function killRock(f, i, scored) {
  f.alive[i] = 0;
  f.setRockMatrix(i, ZERO);
  if (scored) {
    award('rockScore', 5);
    game.rocks++;
  }
}
export function collideField(f, shipR, kind) {
  lp.copy(game.pos).applyMatrix4(f.inv);
  if (kind === 'rock') {
    if (Math.abs(Math.hypot(lp.x, lp.z) - BELT_R) > 520 || Math.abs(lp.y) > 160) return;
  } else {
    const lim = bodies.saturn.R * 2.4;
    if (Math.abs(lp.x) > lim || Math.abs(lp.z) > lim || Math.abs(lp.y) > 400) return;
  }
  const cl = fieldCands(f, lp.x, lp.z, shipR + 40),
    cn = cl ? cl.length : f.N;
  for (let ci = 0; ci < cn; ci++) {
    const i = cl ? cl[ci] : ci;
    if (!f.alive[i]) continue;
    const dx = f.lx[i] - lp.x;
    if (dx > 40 || dx < -40) continue;
    const dy = f.ly[i] - lp.y,
      dz = f.lz[i] - lp.z,
      rr = f.lr[i] * 0.9 + shipR;
    if (dx * dx + dy * dy + dz * dz < rr * rr) {
      killRock(f, i, false);
      const amount = kind === 'rock' ? 6 + f.lr[i] * 0.9 : 3 + f.lr[i];
      if (damage(amount, kind)) {
        game.vel.multiplyScalar(0.7);
        burst(game.pos, 14, 24, 1.0, 0.8, 0.72, 0.6, 0.7);
      } else burst(game.pos, 6, 16, 0.8, 0.8, 0.72, 0.6, 0.5);
    }
  }
}
export function fieldHit(f, p, r) {
  // world point p; returns true when a rock inside radius r was removed (count)
  lp.copy(p).applyMatrix4(f.inv);
  let n = 0;
  if (f === belt) {
    if (Math.abs(Math.hypot(lp.x, lp.z) - BELT_R) > 520 || Math.abs(lp.y) > 160) return 0;
  } else {
    const lim = bodies.saturn.R * 2.4;
    if (Math.abs(lp.x) > lim || Math.abs(lp.z) > lim || Math.abs(lp.y) > 400) return 0;
  }
  const cl = fieldCands(f, lp.x, lp.z, r),
    cn = cl ? cl.length : f.N;
  for (let ci = 0; ci < cn; ci++) {
    const i = cl ? cl[ci] : ci;
    if (!f.alive[i]) continue;
    const dx = f.lx[i] - lp.x;
    if (dx > r + f.lr[i] || dx < -r - f.lr[i]) continue;
    const dy = f.ly[i] - lp.y,
      dz = f.lz[i] - lp.z,
      rr = f.lr[i] + r;
    if (dx * dx + dy * dy + dz * dz < rr * rr) {
      killRock(f, i, true);
      n++;
      if (r < 10) break;
    }
  }
  return n;
}
/* 回傳實際造成的傷害（含破綻倍率），用來顯示傷害數字。 */
export function hitPlanet(B, dmg) {
  if (B.state !== 'alive') return 0;
  dmg *= planetDamageMultiplier(B);
  if (game) {
    game.hitPl = B;
    game.hitPlT = game.t;
  }
  B.hp -= dmg;
  B.u.flash.value = Math.min(1, B.u.flash.value + 0.5);
  game.dmgDealt += dmg;
  if (B.hp <= 0) {
    B.hp = 0;
    B.state = 'dying';
    B.dyingT = COLLAPSE_SECONDS;
    state.events.push({ type: 'dying', id: B.id });
    beginCollapse(B, COLLAPSE_SECONDS);
  }
  return dmg;
}
const BOMB_PLANET_LIMIT = 0.3; // 一顆炸彈最多造成行星最大血量的比例
export function boom(p, radius, dmg) {
  explosion(p, radius * 1.5);
  burst(p, 40, radius * 0.8, 2.0, 1, 0.7, 0.3, 0.9);
  game.bombsUsed++;
  state.shake = Math.max(state.shake, Math.max(0.3, 1.6 - game.pos.distanceTo(p) / 700));
  if (boss.alive && boss.pos.distanceTo(p) < radius + SUN_R) bossHit(dmg * 0.8);
  enemies.forEach(function (d) {
    if (d.alive && hullDistance(d, p) < radius) hurtEnemy(d, dmg);
  });
  ORDER.forEach(function (id) {
    const B = bodies[id];
    if (B.state === 'alive' && B.pos.distanceTo(p) < radius + B.R)
      // 小行星血量低，設上限才不會一兩顆炸彈就結束，看不到它的招式
      hitPlanet(B, Math.min(dmg * 1.5, B.maxHp * BOMB_PLANET_LIMIT));
  });
  hitMeteor(p, dmg, radius);
  fieldHit(belt, p, radius * 0.9);
  fieldHit(rings, p, radius * 0.9);
  state.events.push({ type: 'boom' });
}
export function destroyPlanet(B) {
  B.state = 'dead';
  game.destroyed++;
  award('planetScore', PLANET_REWARDS[B.id].score);
  bump(4);
  game.hull = Math.min(HULL_MAX, game.hull + 25);
  game.bombs++;
  stopAttack();
  breakPlanet(B);
  spawnDebris(B, Math.round(Math.min(420, Math.max(140, B.R * 1.2))));
  const dist = game.pos.distanceTo(B.pos);
  state.shake = Math.max(state.shake, Math.max(0.6, 3.2 - dist / (B.R * 2.2)));
  state.flashVig = Math.max(state.flashVig, Math.max(0.4, 1.1 - dist / (B.R * 8)));
  state.hitStop = 0.12;
  state.slowT = 1.3;
  state.events.push({ type: 'pdie', id: B.id });
  if (game.destroyed >= ORDER.length) {
    game.bossT = 3.4;
    state.events.push({ type: 'bossWarn' });
  } else game.pickT = 3.2;
}
