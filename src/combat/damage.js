import * as THREE from 'three';
import { state } from '../core/state.js';
import { V3 } from '../core/scene.js';
import { BELT_R, ORDER, SUN_R } from '../data/solarSystem.js';
import { bodies } from '../world/planets.js';
import { ZERO, belt, fieldCands, rings } from '../world/asteroids.js';
import { burst } from '../fx/particles.js';
import { HULL_MAX, PLANET_REWARDS, game } from '../game/session.js';
import { fireball, ring } from '../fx/explosions.js';
import { PFX_TH, pfxDying, planetFx } from '../fx/breakup.js';
import { spawnDebris } from '../fx/debris.js';
import { enemies, hurtEnemy } from './enemies.js';
import { award, bump } from '../game/score.js';
import { planetDamageMultiplier, stopAttack } from './planetAttacks.js';
import { boss, bossHit } from './sunBoss.js';

/* ---------- core update (no rendering) ---------- */
export function damage(amount, kind) {
  if ((game.invuln > 0 && kind !== 'bullet') || game.result) return false;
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
export function hitPlanet(B, dmg) {
  if (B.state !== 'alive') return;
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
    B.dyingT = 1.5;
    state.events.push({ type: 'dying', id: B.id });
    pfxDying(B);
  }
}
export function boom(p, radius, dmg) {
  fireball(p, radius * 1.3, 0.7);
  ring(p, radius * 2.2, 0xffc680, 0.7);
  burst(p, 40, radius * 0.8, 2.0, 1, 0.7, 0.3, 0.9);
  game.bombsUsed++;
  state.shake = Math.max(state.shake, Math.max(0.3, 1.6 - game.pos.distanceTo(p) / 700));
  if (boss.alive && boss.pos.distanceTo(p) < radius + SUN_R) bossHit(dmg * 0.8);
  enemies.forEach(function (d) {
    if (d.alive && d.pos.distanceTo(p) < radius + d.r) hurtEnemy(d, dmg);
  });
  ORDER.forEach(function (id) {
    const B = bodies[id];
    if (B.state === 'alive' && B.pos.distanceTo(p) < radius + B.R) hitPlanet(B, dmg * 1.5);
  });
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
  planetFx(B);
  spawnDebris(B, Math.round(Math.min(520, Math.max(160, B.R * 1.5))));
  const tcc = new THREE.Color(PFX_TH[B.id].a);
  burst(B.pos, 60, B.R * 1.2, Math.max(3, B.R * 0.04), tcc.r, tcc.g, tcc.b, 1.4);
  const dist = game.pos.distanceTo(B.pos);
  state.shake = Math.max(state.shake, Math.max(0.6, 3.2 - dist / (B.R * 2.2)));
  state.flashVig = Math.max(state.flashVig, Math.max(0.4, 1.1 - dist / (B.R * 8)));
  state.slowT = 1.1;
  state.events.push({ type: 'pdie', id: B.id });
  if (game.destroyed >= ORDER.length) {
    game.bossT = 3.4;
    state.events.push({ type: 'bossWarn' });
  } else game.pickT = 2.4;
}
