import * as THREE from 'three';
import { state } from '../core/state.js';
import { TAU, V3, scene } from '../core/scene.js';
import { ORDER } from '../data/solarSystem.js';
import { bodies } from '../world/planets.js';
import { createShipModel } from '../world/shipModels.js';
import { burst } from '../fx/particles.js';
import { ENERGY_MAX, HULL_MAX, game, tmpA, tmpB, tmpC } from '../game/session.js';
import { UPV, spawnBullet } from './bullets.js';
import { fireball, ring } from '../fx/explosions.js';
import { ENEMY_TYPES } from './enemyTypes.js';
import { SHIPS, updateShip } from './ships.js';
import { muzzlePosition, turnFighter } from './shipBody.js';
import { award, bump, tmpE } from '../game/score.js';
import { boss, guardDown } from './sunBoss.js';
import { buildGuard, guardDeathFx, updateGuard } from './guardians.js';
import { damage } from './damage.js';
import { ENEMY_GRACE } from '../data/balance.js';
import { planetAttack } from './planetAttacks.js';

/* 守衛由程式建模；其他敵艦先放空的群組，等模型載入完再由 attachShipModels 裝上。 */
function createBody(type) {
  if (type.startsWith('g_')) return buildGuard(type);
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  return group;
}
export function attachShipModels() {
  for (const enemy of enemies) {
    if (enemy.guard) continue;
    enemy.model = createShipModel(enemy.type);
    enemy.g.add(enemy.model.root);
  }
}
export const ENEMY_POOL = (function () {
  const spec = [],
    f = { mercury: 2, venus: 3, earth: 3, mars: 3, jupiter: 5, saturn: 4, uranus: 3, neptune: 4, pluto: 2 };
  ORDER.forEach(function (id) {
    for (let k = 0; k < f[id]; k++) spec.push({ type: 'fighter', home: id, k: k, n: f[id] });
  });
  for (let s = 0; s < 12; s++) spec.push({ type: 'shuttle', home: null });
  spec.push({ type: 'warship', home: 'mars' });
  spec.push({ type: 'frigate', home: null });
  spec.push({ type: 'frigate', home: null });
  [
    ['frigate', 3],
    ['warship', 4],
    ['cruiser', 3],
    ['carrier', 2],
    ['dread', 3],
  ].forEach(function (p) {
    for (let q = 0; q < p[1]; q++) spec.push({ type: p[0], home: null, reserve: true, sched: true });
  });
  for (let r = 0; r < 58; r++) spec.push({ type: 'fighter', home: null, reserve: true });
  for (let r2 = 0; r2 < 4; r2++) spec.push({ type: 'shuttle', home: null, reserve: true });
  for (let r3 = 0; r3 < 3; r3++) spec.push({ type: 'frigate', home: null, reserve: true });
  ['g_bulwark', 'g_lancer', 'g_hive', 'g_reaper'].forEach(function (t) {
    spec.push({ type: t, home: null, reserve: true, guard: true });
  });
  return spec;
})();
export let enemies = [],
  reinT = 14,
  schedT = 25,
  fightT = 6,
  FIGHT_CAP = 12;
ENEMY_POOL.forEach(function (sp) {
  const T = ENEMY_TYPES[sp.type];
  enemies.push({
    g: createBody(sp.type),
    model: null,
    bank: 0,
    sc: T.sc,
    type: sp.type,
    name: T.name,
    r: T.r,
    max: T.hp,
    sp: sp,
    pos: new V3(),
    vel: new V3(),
    hp: 0,
    alive: false,
    awake: false,
    home: sp.home,
    anchor: new V3(),
    pr: 300,
    ang: 0,
    fireT: 0,
    burst: 0,
    burstT: 0,
    side: 1,
    ph: Math.random() * 6,
    flash: 0,
    ramT: 0,
    charge: 0,
    reserve: !!sp.reserve,
    guard: !!sp.guard,
    ship: SHIPS.indexOf(sp.type) >= 0,
    sched: !!sp.sched,
    cnt: 0,
    st: 0,
    stT: 3,
    dashDir: new V3(),
    ls: 0,
    lT: 0,
    aim: new V3(),
    bdir: new V3(),
    bhit: false,
    spT: 6,
  });
});
export function randAnchor(out, minFromStart) {
  for (let t = 0; t < 40; t++) {
    const a = Math.random() * TAU,
      rr = 1800 + Math.pow(Math.random(), 0.8) * 12500;
    out.set(Math.cos(a) * rr, (Math.random() - 0.5) * 300, Math.sin(a) * rr);
    if (out.distanceTo(game.pos) < minFromStart) continue;
    var ok = true;
    ORDER.forEach(function (id) {
      if (out.distanceTo(bodies[id].pos) < bodies[id].R * 2.4 + 300) ok = false;
    });
    if (ok) return;
  }
}
export function placeEnemy(d, center) {
  d.g.position.copy(d.pos);
  d.g.visible = true;
  d.vel.set(0, 0, 0);
}
export function resetDrones() {
  reinT = 14;
  schedT = 25;
  fightT = 6;
  enemies.forEach(function (d) {
    const sp = d.sp,
      T = ENEMY_TYPES[d.type];
    d.alive = !d.reserve;
    d.awake = false;
    d.hp = T.hp;
    d.max = T.hp;
    d.fireT = 1 + Math.random() * 2.5;
    d.burst = 0;
    d.burstT = 0;
    d.flash = 0;
    d.ramT = 0;
    d.charge = 0;
    d.side = Math.random() < 0.5 ? -1 : 1;
    d.vel.set(0, 0, 0);
    d.ang = Math.random() * TAU;
    d.ph = Math.random() * 6;
    if (d.reserve) {
      d.g.visible = false;
      return;
    }
    if (sp.home) {
      const B = bodies[sp.home];
      d.home = sp.home;
      d.ang = sp.k !== undefined ? (sp.k / sp.n) * TAU : Math.random() * TAU;
      d.pr = d.type === 'warship' ? B.R * 1.6 + 420 : B.R * 1.9 + 140;
      d.pos.set(
        B.pos.x + Math.cos(d.ang) * d.pr,
        B.pos.y + (Math.random() - 0.5) * B.R * 0.5,
        B.pos.z + Math.sin(d.ang) * d.pr,
      );
    } else {
      d.home = null;
      randAnchor(d.anchor, d.ship ? 5500 : 3000);
      d.pr = d.ship ? 500 : 260;
      d.pos.set(d.anchor.x + Math.cos(d.ang) * d.pr, d.anchor.y, d.anchor.z + Math.sin(d.ang) * d.pr);
    }
    d.g.position.copy(d.pos);
    d.g.scale.setScalar(d.sc);
    d.g.visible = true;
  });
}
export function spawnReinforce(n) {
  let made = 0;
  for (let k = 0; k < n; k++) {
    const free = enemies.filter(function (d) {
      return d.reserve && !d.alive && !d.guard && !d.sched;
    });
    if (!free.length) break;
    var heavy = game.destroyed >= 1 && Math.random() < 0.3,
      mid = Math.random() < 0.3,
      want = heavy ? 'frigate' : mid ? 'shuttle' : 'fighter';
    let pick = free.filter(function (d) {
      return d.type === want;
    });
    if (!pick.length) pick = free;
    const d = pick[Math.floor(Math.random() * pick.length)],
      T = ENEMY_TYPES[d.type];
    d.alive = true;
    d.awake = true;
    d.hp = T.hp;
    d.max = T.hp;
    d.fireT = 1.6 + Math.random();
    d.flash = 0;
    d.burst = 0;
    d.charge = 0;
    d.vel.set(0, 0, 0);
    const vx = Math.random() * 2 - 1,
      vy = (Math.random() * 2 - 1) * 0.7,
      vz = Math.random() * 2 - 1,
      vl = Math.hypot(vx, vy, vz) || 1,
      rr = 1100 + Math.random() * 500;
    d.pos.set(game.pos.x + (vx / vl) * rr, game.pos.y + (vy / vl) * rr, game.pos.z + (vz / vl) * rr);
    d.g.position.copy(d.pos);
    d.g.visible = true;
    d.g.scale.setScalar(d.sc);
    made++;
    ring(d.pos, 60, 0xff7744, 0.5);
  }
  return made;
}
export function shipTarget(t) {
  const pts = [
    [0, 2],
    [90, 3],
    [240, 6],
    [420, 9],
    [600, 10],
    [780, 7],
  ];
  if (t >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 1; i < pts.length; i++)
    if (t < pts[i][0]) {
      const a = pts[i - 1],
        b = pts[i];
      return Math.round(a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]));
    }
  return 2;
}
export function fighterTarget(t) {
  return Math.round(3 + (FIGHT_CAP - 3) * (1 - Math.exp(-t / 360)));
}
export function spawnFighters() {
  let awakeF = 0;
  enemies.forEach(function (d) {
    if (d.alive && d.awake && d.type === 'fighter') awakeF++;
  });
  let need = Math.min(2, fighterTarget(game.t) - awakeF),
    made = 0;
  for (let i = 0; i < enemies.length && made < need; i++) {
    const d = enemies[i];
    if (!d.reserve || d.alive || d.type !== 'fighter' || d.guard || d.sched) continue;
    const a = Math.random() * TAU,
      rr = 2000 + Math.random() * 700,
      T = ENEMY_TYPES.fighter;
    d.alive = true;
    d.awake = true;
    d.hp = T.hp;
    d.max = T.hp;
    d.fireT = 1.6 + Math.random();
    d.flash = 0;
    d.burst = 0;
    d.charge = 0;
    d.vel.set(0, 0, 0);
    d.pos.set(
      game.pos.x + Math.cos(a) * rr,
      game.pos.y + (Math.random() - 0.5) * 500,
      game.pos.z + Math.sin(a) * rr,
    );
    d.g.position.copy(d.pos);
    d.g.visible = true;
    d.g.scale.setScalar(d.sc);
    ring(d.pos, 50, 0xff7744, 0.5);
    made++;
  }
  return made;
}
export function spawnCapital() {
  let t = game.t,
    alive = 0,
    dreads = 0,
    cand = [];
  enemies.forEach(function (d) {
    if (d.alive && d.ship && !d.guard) {
      alive++;
      if (d.type === 'dread') dreads++;
    }
  });
  if (alive >= shipTarget(t)) return false;
  let W = {
      frigate: t < 240 ? 3 : 1,
      warship: t > 60 ? (t < 300 ? 3 : 1.5) : 0,
      cruiser: t > 150 ? (t < 300 ? 2 : 3) : 0,
      carrier: t > 240 ? 2.5 : 0,
      dread: t > 330 && dreads < (t > 540 ? 2 : 1) ? 1 : 0,
    },
    tot = 0;
  enemies.forEach(function (d) {
    if (d.sched && !d.alive && W[d.type] > 0) {
      cand.push(d);
      tot += W[d.type];
    }
  });
  if (!cand.length) return false;
  let r = Math.random() * tot,
    pick = cand[0];
  for (let i = 0; i < cand.length; i++) {
    r -= W[cand[i].type];
    if (r <= 0) {
      pick = cand[i];
      break;
    }
  }
  const d = pick,
    T = ENEMY_TYPES[d.type],
    a = Math.random() * TAU,
    rr = 4800 + Math.random() * 1400;
  d.alive = true;
  d.awake = true;
  d.hp = T.hp;
  d.max = T.hp;
  d.fireT = 2.5 + Math.random();
  d.flash = 0;
  d.burst = 0;
  d.charge = 0;
  d.spT = 6;
  d.vel.set(0, 0, 0);
  d.pos.set(
    game.pos.x + Math.cos(a) * rr,
    game.pos.y + (Math.random() - 0.5) * 600,
    game.pos.z + Math.sin(a) * rr,
  );
  d.g.position.copy(d.pos);
  d.g.visible = true;
  d.g.scale.setScalar(d.sc);
  ring(d.pos, d.r * 0.8, 0xff7744, 0.8);
  return true;
}
export function killDrone(d, byBomb) {
  const T = ENEMY_TYPES[d.type];
  d.alive = false;
  d.g.visible = false;
  game.kills++;
  award('killScore', T.score);
  bump(T.bump);
  const big = d.ship || d.guard,
    kk =
      d.type === 'dread'
        ? 3.4
        : d.type === 'carrier'
          ? 2.4
          : d.type === 'cruiser'
            ? 2.0
            : d.type === 'warship'
              ? 1.7
              : d.type === 'frigate'
                ? 1.2
                : d.guard
                  ? 2
                  : 1;
  if (d.guard) guardDeathFx(d);
  else {
    burst(d.pos, big ? 70 : 16, (big ? 120 : 36) * kk, big ? 3 : 1.4, 1, 0.6, 0.3, big ? 1.2 : 0.7);
    fireball(d.pos, (big ? 130 : d.type === 'shuttle' ? 54 : 34) * kk, big ? 1.2 : 0.5);
    ring(d.pos, (big ? 160 : 50) * kk, 0xff7744, big ? 0.9 : 0.5);
  }
  state.events.push({ type: big ? 'boom' : 'drone', p: d.pos.clone(), name: T.name });
  state.crossHit = 0.3;
  state.crossKind = 'kill';
  state.hitStop = big ? 0.09 : 0.035;
  if (game.up.leech) game.hull = Math.min(HULL_MAX, game.hull + (big ? 6 : 1.5) * game.up.leech);
  if (big) {
    state.shake = Math.max(state.shake, Math.max(0.5, 2 - game.pos.distanceTo(d.pos) / 400));
    const dr = d.type === 'dread' || d.type === 'carrier' || d.type === 'cruiser' || d.guard;
    game.energy = Math.min(ENERGY_MAX, game.energy + (dr ? 100 : 30));
    if (dr) game.bombs += 2;
    else if (Math.random() < 0.4) game.bombs++;
    state.events.push({ type: 'enemyDown', name: T.name });
  } else if (Math.random() < (d.type === 'shuttle' ? 0.4 : 0.18)) {
    game.energy = Math.min(ENERGY_MAX, game.energy + 12);
  }
}
export function hurtEnemy(d, dmg) {
  if (!d.alive) return;
  d.hp -= dmg;
  d.flash = 1;
  d.awake = true;
  if (d.hp <= 0) {
    killDrone(d, false);
    if (d.guard) guardDown(d);
  }
}
/* 敵方開火：朝玩家的預測位置射擊。spread 是左右偏移，kind 2 是重砲。 */
export function eShot(d, speed, spread, kind, w, len, col, life) {
  const fromTurret = muzzlePosition(d, kind === 2, tmpB);
  if (!fromTurret) tmpB.copy(d.pos);
  const lead = tmpB.distanceTo(game.pos) / speed;
  tmpC
    .copy(game.pos)
    .addScaledVector(game.vel, lead * 0.75)
    .sub(tmpB)
    .normalize();
  if (spread) {
    tmpE.crossVectors(tmpC, UPV).normalize();
    tmpC.addScaledVector(tmpE, spread).normalize();
  }
  // 砲塔射擊從砲口前緣出發，其他敵人從機身前緣
  tmpB.addScaledVector(tmpC, fromTurret ? d.sc * 4 : d.r * 0.9);
  if (fromTurret) burst(tmpB, 3, d.sc * 5, d.sc * 0.5, 1, 0.6, 0.3, 0.18);
  tmpC.multiplyScalar(speed);
  tmpC.x += (Math.random() - 0.5) * 24;
  tmpC.y += (Math.random() - 0.5) * 24;
  tmpC.z += (Math.random() - 0.5) * 24;
  spawnBullet(false, tmpB, tmpC, life || 3.4, { kind: kind || 0, w: w || 1.5, len: len || 36, col: col });
}
function runSpawnTimers(dt) {
  reinT -= dt;
  if (reinT <= 0) {
    reinT = 22 + Math.random() * 8;
    const awake = enemies.filter((d) => d.alive && d.awake).length;
    if (awake < 6 && spawnReinforce(2)) state.events.push({ type: 'reinforce' });
  }
  fightT -= dt;
  if (fightT <= 0) {
    fightT = 7;
    spawnFighters();
  }
  schedT -= dt;
  if (schedT <= 0) {
    schedT = 14;
    if (spawnCapital()) state.events.push({ type: 'reinforce' });
  }
}

export function updateDrones(dt) {
  // 開場緩衝期與行星出招期間不增援，避免彈幕疊在一起看不清楚
  const planetBusy = planetAttack.phase === 'charge' || planetAttack.phase === 'fire';
  if (!game.result && !boss.alive && game.t > ENEMY_GRACE && !planetBusy) runSpawnTimers(dt);
  enemies.forEach(function (d) {
    if (!d.alive) return;
    const T = ENEMY_TYPES[d.type],
      toP = tmpA.copy(game.pos).sub(d.pos),
      dist = toP.length();
    d.flash = Math.max(0, d.flash - dt * 5);
    if (d.ramT > 0) d.ramT -= dt;
    if (d.guard) {
      updateGuard(d, dt, dist);
      return;
    }
    if (d.ship) {
      updateShip(d, dt, dist);
      return;
    }
    if (!d.awake) {
      d.ang += dt * 0.22;
      if (d.home) {
        const B = bodies[d.home];
        tmpB.set(
          B.pos.x + Math.cos(d.ang) * d.pr,
          B.pos.y + Math.sin(d.ang * 2 + d.ph) * 40,
          B.pos.z + Math.sin(d.ang) * d.pr,
        );
        if (B.state === 'dead') d.awake = true;
      } else
        tmpB.set(
          d.anchor.x + Math.cos(d.ang) * d.pr,
          d.anchor.y + Math.sin(d.ang * 2 + d.ph) * 30,
          d.anchor.z + Math.sin(d.ang) * d.pr,
        );
      d.vel.copy(tmpB).sub(d.pos).multiplyScalar(2);
      d.pos.lerp(tmpB, 1 - Math.exp(-dt * 2));
      if (dist < T.wake && game.t > ENEMY_GRACE) d.awake = true;
      if (d.awake) d.fireT = Math.max(d.fireT, 0.8 + Math.random());
    } else {
      if (dist > 5200 && d.hp >= d.max) {
        d.awake = false;
        d.g.position.copy(d.pos);
        return;
      }
      const dir = toP.divideScalar(Math.max(dist, 1)),
        want = tmpB.set(0, 0, 0);
      if (d.type === 'fighter') {
        if (dist > 320) want.copy(dir).multiplyScalar(300);
        else if (dist < 170) want.copy(dir).multiplyScalar(-220);
        tmpC.set(-dir.z, 0, dir.x).multiplyScalar(d.side * 120);
        want.add(tmpC);
        want.y += Math.sin(game.t * 1.3 + d.ph) * 30;
        want.addScaledVector(game.vel, 0.56);
        d.vel.lerp(want, 1 - Math.exp(-dt * 1.4));
      } else if (d.type === 'shuttle') {
        if (dist > 650) want.copy(dir).multiplyScalar(230);
        else if (dist < 380) want.copy(dir).multiplyScalar(-170);
        tmpC.set(-dir.z, 0, dir.x).multiplyScalar(d.side * 90);
        want.add(tmpC);
        want.y += Math.sin(game.t * 0.9 + d.ph) * 40;
        want.addScaledVector(game.vel, 0.44);
        d.vel.lerp(want, 1 - Math.exp(-dt * 1.0));
      }
      d.pos.addScaledVector(d.vel, dt);
      d.fireT -= dt;
      if (d.fireT <= 0 && dist > 90) {
        if (d.type === 'fighter' && dist < 950) {
          d.fireT = 1.7 + Math.random() * 1.5;
          eShot(d, 560, 0, 0, 1.5, 36, null, 3.2);
        } else if (d.type === 'shuttle' && dist < 1100) {
          d.fireT = 2.4 + Math.random() * 1.1;
          eShot(d, 430, -0.05, 0, 1.8, 44, [1, 0.7, 0.2], 3.6);
          eShot(d, 430, 0.05, 0, 1.8, 44, [1, 0.7, 0.2], 3.6);
        }
      }
      if (dist < d.r + 3 && !game.result && d.ramT <= 0) {
        if (damage(d.type === 'shuttle' ? 10 : 8, 'drone')) burst(game.pos, 12, 24, 1.0, 1, 0.5, 0.3, 0.6);
        killDrone(d, false);
        return;
      }
    }
    ORDER.forEach(function (id) {
      const P = bodies[id];
      if (P.state === 'dead') return;
      const dd = d.pos.distanceTo(P.pos);
      if (dd < P.R * 1.12 + d.r) {
        tmpC.copy(d.pos).sub(P.pos).normalize();
        d.pos.copy(P.pos).addScaledVector(tmpC, P.R * 1.12 + d.r);
      }
    });
    d.g.position.copy(d.pos);
    d.g.scale.setScalar(d.sc * (1 + d.flash * 0.06));
    turnFighter(d, dt, dist);
  });
}
