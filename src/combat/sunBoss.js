import * as THREE from 'three';
import { state } from '../core/state.js';
import { TAU, V3 } from '../core/scene.js';
import { SUN_R } from '../data/solarSystem.js';
import { sunPos } from '../world/planets.js';
import { sunGlow, sunMesh } from '../world/sun.js';
import { glowTex } from '../core/glow.js';
import { burst, emit } from '../fx/particles.js';
import { ENERGY_MAX, HULL_MAX, game, tmpA, tmpB, tmpC } from '../game/session.js';
import { NB, NBUL, UPV, bPos, bulletAlive, clearBeam, setBeam, spawnBullet } from './bullets.js';
import { fireball, ring } from '../fx/explosions.js';
import { pfx, pfxSpikes, pfxZ } from '../fx/breakup.js';
import { ENEMY_TYPES } from './enemyTypes.js';
import { sDir } from './ships.js';
import { enemies } from './enemies.js';
import { award, segDist, tmpD, tmpE } from '../game/score.js';
import { MAX_ESCORTS, guardsLeft, ringShot } from './guardians.js';
import { damage } from './damage.js';
import { HP_SCALE } from '../data/balance.js';

/* ---------- final boss: guardians first, then the Sun itself ---------- */
export const sunGlow0 = sunGlow.scale.x;
export const boss = {
  alive: false,
  stage: 0,
  dying: 0,
  hp: 0,
  max: 50000 * HP_SCALE,
  pos: new V3(),
  ph: 1,
  t: 0,
  atk: 0,
  ringT: 0,
  spawnT: 0,
  beamT: 0,
  beamS: 0,
  beamT2: 0,
  beamHit: false,
  beamDir: new V3(),
  aim: new V3(),
  rainT: 0,
  novaT: 0,
  novaS: 0,
  hintT: 0,
  inv: 0,
  flash: 0,
  g: new THREE.Group(),
  rings: [],
};
(function () {
  boss.core = { material: { emissiveIntensity: 1 } };
  boss.g.visible = false;
})();
export const flameTex = glowTex([
  [0, 'rgba(255,250,210,0.95)'],
  [0.3, 'rgba(255,150,40,0.55)'],
  [1, 'rgba(255,80,10,0)'],
]);
export function sunSurface(dir, out) {
  return out.copy(sunPos).addScaledVector(dir, SUN_R * 1.03);
}
export function startBoss() {
  boss.alive = true;
  boss.stage = 1;
  boss.dying = 0;
  boss.ph = 1;
  boss.t = 0;
  boss.pos.copy(sunPos);
  boss.hp = boss.max;
  boss.inv = 999;
  boss.flash = 1;
  boss.hintT = 0;
  // 太陽甦醒的衝擊波清掉場上雜兵，讓玩家專心對付守衛
  enemies.forEach(function (d) {
    if (!d.alive || d.guard) return;
    d.alive = false;
    d.g.visible = false;
    if (d.pos.distanceTo(game.pos) < 3000) burst(d.pos, 10, 40, 1.4, 1, 0.6, 0.3, 0.6);
  });
  let gi = 0;
  enemies.forEach(function (d) {
    if (!d.guard) return;
    const a = (gi / 4) * TAU + 0.6;
    gi++;
    d.alive = true;
    d.awake = false;
    d.hp = ENEMY_TYPES[d.type].hp;
    d.max = d.hp;
    d.ang = a;
    d.pr = 1500;
    d.fireT = 3 + Math.random() * 2;
    d.flash = 0;
    d.vel.set(0, 0, 0);
    d.side = gi % 2 ? 1 : -1;
    d.st = 0;
    d.stT = 3;
    d.ls = 0;
    d.lT = 0;
    d.spT = 6;
    d.charge = 0;
    d.pos.set(Math.cos(a) * 1500, (gi - 2.5) * 60, Math.sin(a) * 1500);
    d.g.position.copy(d.pos);
    d.g.visible = true;
    d.g.scale.setScalar(d.sc);
    ring(d.pos, 430, 0xffa060, 1.0);
  });
  ring(sunPos, 900, 0xffa060, 1.4);
  fireball(sunPos, 900, 1.2);
  game.bombs = Math.max(game.bombs, 5);
  game.hull = HULL_MAX;
  game.energy = ENERGY_MAX;
  state.shake = Math.max(state.shake, 1.2);
  state.events.push({ type: 'bossStart' });
}
export function guardDown(d) {
  const left = guardsLeft();
  game.hull = Math.min(HULL_MAX, game.hull + 25);
  if (d.type === 'g_lancer') clearBeam(4);
  state.events.push({ type: 'guardDown', name: ENEMY_TYPES[d.type].name, left: left });
  if (left <= 0 && boss.alive && boss.stage === 1) {
    boss.stage = 2;
    game.hull = HULL_MAX; // 進入太陽戰前的喘息點
    boss.inv = 3.2;
    boss.hp = boss.max;
    boss.ph = 1;
    boss.flash = 1;
    boss.atk = 3.5;
    boss.ringT = 6;
    boss.rainT = 5;
    boss.beamT = 9;
    boss.beamS = 0;
    boss.spawnT = 12;
    boss.novaT = 12;
    boss.novaS = 0;
    ring(sunPos, 1400, 0xffd080, 1.6);
    fireball(sunPos, 1100, 1.4);
    state.shake = Math.max(state.shake, 1.8);
    state.flashVig = Math.max(state.flashVig, 0.6);
    state.events.push({ type: 'sunAwake' });
  }
}
export function bossPhase(n) {
  boss.ph = n;
  game.hull = Math.min(HULL_MAX, game.hull + 25); // 每打進一個階段修復船體，和擊碎行星一致
  boss.inv = 2.4;
  boss.flash = 1;
  boss.atk = 3.5;
  boss.ringT = 4;
  boss.rainT = 3;
  boss.beamS = 0;
  boss.beamT = 6;
  boss.novaT = n === 3 ? 7 : 99;
  boss.novaS = 0;
  clearBeam(3);
  for (let i = NB; i < NBUL; i++)
    if (bulletAlive[i]) {
      bulletAlive[i] = 0;
      burst(tmpA.set(bPos[i * 3], bPos[i * 3 + 1], bPos[i * 3 + 2]), 2, 10, 1, 1, 0.5, 0.2, 0.4);
    }
  ring(sunPos, 1200, 0xffc080, 1.2);
  fireball(sunPos, 800, 1.0);
  state.shake = Math.max(state.shake, 1.4);
  state.events.push({ type: 'bossPhase', n: n });
}
export function bossHit(dmg) {
  if (!boss.alive) return false;
  if (boss.stage !== 2 || boss.inv > 0) {
    if (boss.stage === 1 && boss.hintT <= 0) {
      boss.hintT = 4;
      state.events.push({ type: 'sunShielded' });
    }
    return false;
  }
  boss.hp -= dmg;
  boss.flash = Math.min(1, boss.flash + 0.25);
  game.shotsHit++;
  state.crossHit = 0.12;
  if (boss.hp <= 0) {
    boss.hp = 0;
    boss.alive = false;
    boss.dying = 5.4;
    boss.dyT = 0;
    boss.dyBoom = false;
    boss.ringD = 0;
    clearBeam(3);
    for (let i = NB; i < NBUL; i++) bulletAlive[i] = 0;
    state.events.push({ type: 'bossDie' });
  } else if (boss.ph === 1 && boss.hp < boss.max * 0.66) bossPhase(2);
  else if (boss.ph === 2 && boss.hp < boss.max * 0.33) bossPhase(3);
  return true;
}
export const sPt = new V3();
export function aimDirFromSun(lead) {
  return sDir.copy(game.pos).addScaledVector(game.vel, lead).sub(sunPos).normalize();
}
export function sunVolley(n, spread, speed, kind, w, len) {
  const dist = game.pos.length(),
    dir = aimDirFromSun((dist / speed) * 0.8);
  tmpE.crossVectors(dir, UPV).normalize();
  const up2 = tmpA.crossVectors(tmpE, dir).normalize();
  for (let k = 0; k < n; k++) {
    const o = (k - (n - 1) / 2) * spread;
    tmpC
      .copy(dir)
      .addScaledVector(tmpE, o)
      .addScaledVector(up2, (Math.random() - 0.5) * spread)
      .normalize();
    sunSurface(tmpC, tmpB);
    tmpC.multiplyScalar(speed);
    spawnBullet(false, tmpB, tmpC, 11, { kind: kind, len: len, w: w, col: [1, 0.5, 0.1] });
  }
  emit(tmpB.x, tmpB.y, tmpB.z, 0, 0, 0, 0.5, 120, 1, 0.6, 0.2);
  sunFlare(tmpB, n > 4);
}
export function sunFlare(p, big) {
  fireball(p, big ? 760 : 460, 0.8);
  ring(p, big ? 1000 : 640, 0xffc060, 0.8);
  burst(p, 44, 280, 6, 1, 0.65, 0.2, 1.0);
}
export function updateBoss(dt) {
  if (boss.hintT > 0) boss.hintT -= dt;
  if (boss.dying > 0) {
    boss.dying -= dt;
    const du = 1 - boss.dying / 5.4;
    boss.dyT = (boss.dyT || 0) + dt;
    if (du < 0.58) {
      sunMesh.scale.setScalar(1 + 0.03 * Math.sin(boss.dyT * 40) * (0.5 + du * 2));
      sunGlow.scale.setScalar(sunGlow0 * (1.2 + du * 0.9 + Math.random() * 0.15));
      state.shake = Math.max(state.shake, 0.5 + du);
      if (Math.random() < dt * (8 + du * 26)) {
        tmpB.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        sunSurface(tmpB, sPt);
        fireball(sPt, 240 + Math.random() * 240, 0.7);
        burst(sPt, 18, 150, 3.2, 1, 0.65, 0.25, 1.0);
        pfx({
          lines: true,
          geoObj: pfxSpikes(10, 30, 360),
          pos: sPt.clone(),
          col: 0xffc070,
          s0: 1,
          s1: 2.2,
          dur: 0.5,
          op: 1,
        });
        state.events.push({ type: 'bossBoom' });
      }
      boss.ringD = (boss.ringD || 0) - dt;
      if (boss.ringD <= 0) {
        boss.ringD = 0.75 - du * 0.4;
        ring(sunPos, 1300 + du * 1500, 0xffb060, 0.9);
      }
    } else if (!boss.dyBoom && du < 0.82) {
      const dk = (du - 0.58) / 0.24;
      sunMesh.scale.setScalar(Math.max(0.06, 1 - 0.94 * dk * dk));
      sunGlow.scale.setScalar(sunGlow0 * (2.1 + dk * 1.4));
      state.shake = Math.max(state.shake, 1.2 + dk * 1.5);
      if (Math.random() < dt * 40) {
        tmpB
          .set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
          .normalize()
          .multiplyScalar(SUN_R * (1.2 + Math.random() * 1.4));
        burst(tmpB, 3, -120, 2.4, 1, 0.85, 0.5, 0.5);
      }
    } else if (!boss.dyBoom) {
      boss.dyBoom = true;
      sunMesh.visible = false;
      sunGlow.visible = false;
      state.flashVig = 1;
      state.shake = 3.2;
      state.events.push({ type: 'sunNova' });
      pfx({
        sprite: 1,
        pos: sunPos.clone(),
        col: 0xffffff,
        s0: SUN_R * 1.2,
        s1: SUN_R * 16,
        dur: 1.3,
        op: 1,
        k: 1.4,
      });
      pfx({
        sprite: 1,
        pos: sunPos.clone(),
        col: 0xffb060,
        s0: SUN_R * 1.0,
        s1: SUN_R * 22,
        dur: 2.0,
        op: 0.8,
        k: 1.2,
      });
      pfx({
        geo: 'sph',
        pos: sunPos.clone(),
        col: 0xff8a3a,
        s0: SUN_R * 0.6,
        s1: SUN_R * 11,
        dur: 1.5,
        op: 0.45,
        k: 1.0,
      });
      pfx({
        geo: 'ico2',
        wire: true,
        pos: sunPos.clone(),
        col: 0xffd890,
        s0: SUN_R * 0.8,
        s1: SUN_R * 9,
        dur: 1.6,
        op: 0.7,
        spin: [0.4, 0.7, 0.2],
      });
      for (let nq = 0; nq < 4; nq++) {
        tmpB.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        pfx({
          geo: 'ring',
          pos: sunPos.clone(),
          q: new THREE.Quaternion().setFromUnitVectors(pfxZ, tmpB),
          col: nq % 2 ? 0xffd080 : 0xffffff,
          s0: SUN_R * 0.5,
          s1: SUN_R * (7 + nq * 2.5),
          dur: 1.1 + nq * 0.25,
          op: 0.95,
        });
      }
      pfx({
        lines: true,
        geoObj: pfxSpikes(110, SUN_R * 0.9, SUN_R * 3.4),
        pos: sunPos.clone(),
        col: 0xfff0c0,
        s0: 1,
        s1: 3.6,
        dur: 1.4,
        op: 1,
        k: 1.0,
      });
      pfx({
        lines: true,
        geoObj: pfxSpikes(80, SUN_R * 0.9, SUN_R * 5.5),
        pos: sunPos.clone(),
        col: 0xffa050,
        s0: 1,
        s1: 4.6,
        dur: 1.9,
        op: 0.9,
        k: 1.2,
      });
      ring(sunPos, 6000, 0xffffff, 1.8);
      ring(sunPos, 3600, 0xffb060, 1.4);
      burst(sunPos, 160, 900, 10, 1, 0.8, 0.4, 2.0);
    } else {
      state.shake = Math.max(state.shake, 1.0);
    }
    if (boss.dying <= 0) {
      award('bossScore', 8000);
      game.bossKilled = true;
      game.result = 'win';
      game.endT = 4.4;
      state.events.push({ type: 'win' });
    }
    return;
  }
  if (!boss.alive) {
    if (sunGlow.scale.x !== sunGlow0) sunGlow.scale.setScalar(sunGlow0);
    return;
  }
  boss.t += dt;
  boss.flash = Math.max(0, boss.flash - dt * 1.6);
  if (boss.inv > 0 && boss.stage === 2) boss.inv -= dt;
  sunGlow.scale.setScalar(
    sunGlow0 * (1 + boss.flash * 0.25 + (boss.novaS === 1 ? 0.3 * Math.sin(boss.t * 22) + 0.3 : 0)),
  );
  sunMesh.scale.setScalar(1 + boss.flash * 0.035 + (boss.novaS === 1 ? 0.03 * Math.sin(boss.t * 30) : 0));
  const ds = game.pos.length() - SUN_R;
  if (ds < 520 && !game.result) {
    game.hull -= (14 * (1 - ds / 520) + 3) * dt;
    state.redVig = Math.max(state.redVig, 0.45);
    state.shake = Math.max(state.shake, 0.25);
  }
  if (boss.stage !== 2 || boss.inv > 0 || game.result) return;
  const f = boss.ph === 3 ? 0.7 : boss.ph === 2 ? 0.85 : 1;
  boss.atk -= dt;
  if (boss.atk <= 0) {
    boss.atk = 1.7 * f;
    sunVolley(boss.ph === 3 ? 9 : boss.ph === 2 ? 7 : 5, 0.07, 440, 2, 26, 180);
    boss.flash = Math.max(boss.flash, 0.8);
    state.events.push({ type: 'bossShot' });
  }
  boss.rainT -= dt;
  if (boss.rainT <= 0) {
    boss.rainT = 3.4 * f;
    const cnt = boss.ph === 1 ? 9 : 13;
    for (let c = 0; c < cnt; c++) {
      tmpD.copy(game.pos).normalize();
      tmpC
        .set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
        .multiplyScalar(0.9)
        .add(tmpD)
        .normalize();
      sunSurface(tmpC, sPt);
      for (let q = 0; q < 3; q++) {
        tmpE.copy(game.pos).addScaledVector(game.vel, 3).sub(sPt).normalize();
        tmpE.x += (Math.random() - 0.5) * 0.5;
        tmpE.y += (Math.random() - 0.5) * 0.5;
        tmpE.z += (Math.random() - 0.5) * 0.5;
        tmpE.normalize().multiplyScalar(240 + Math.random() * 60);
        spawnBullet(false, sPt, tmpE, 12, { kind: 1, len: 64, w: 5.5, col: [1, 0.4, 0.1] });
      }
      emit(sPt.x, sPt.y, sPt.z, tmpC.x * 60, tmpC.y * 60, tmpC.z * 60, 0.6, 90, 1, 0.5, 0.15);
      fireball(sPt, 300, 0.6);
    }
    state.events.push({ type: 'sunRain' });
  }
  if (boss.ph >= 2) {
    boss.ringT -= dt;
    if (boss.ringT <= 0) {
      boss.ringT = 4.2 * f;
      tmpD.copy(game.pos).normalize();
      tmpC.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      tmpD.crossVectors(tmpD, tmpC).normalize();
      if (tmpD.lengthSq() < 0.5) tmpD.set(0, 1, 0);
      ringShot(sunPos, 56, 290, 1, 8, 90, [1, 0.45, 0.12], 12, tmpD);
      ring(sunPos, 1800, 0xffa040, 1.0);
      boss.flash = Math.max(boss.flash, 1.0);
      state.events.push({ type: 'bossRing' });
    }
    boss.spawnT -= dt;
    if (boss.spawnT <= 0) {
      boss.spawnT = 14;
      const escorts = enemies.filter((e) => e.alive && !e.guard).length;
      const wanted = Math.min(3, MAX_ESCORTS - escorts);
      let made = 0;
      for (let di = 0; di < enemies.length && made < wanted; di++) {
        const d = enemies[di];
        if (d.alive || !d.reserve || d.guard || d.type !== 'fighter') continue;
        d.alive = true;
        d.awake = true;
        d.hp = ENEMY_TYPES.fighter.hp;
        d.max = d.hp;
        d.fireT = 1.5;
        d.vel.set(0, 0, 0);
        tmpC.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        sunSurface(tmpC, d.pos);
        d.pos.addScaledVector(tmpC, 150);
        d.g.position.copy(d.pos);
        d.g.visible = true;
        d.g.scale.setScalar(d.sc);
        made++;
        ring(d.pos, 60, 0xff7744, 0.5);
      }
    }
    // flame jet: telegraphed beam from the sun's surface
    if (boss.beamS === 0) {
      boss.beamT -= dt;
      if (boss.beamT <= 0) {
        boss.beamS = 1;
        boss.beamT2 = 0;
        boss.aim.copy(game.pos).addScaledVector(game.vel, 1.5);
        state.events.push({ type: 'bossCharge' });
      }
    } else if (boss.beamS === 1) {
      boss.beamT2 += dt;
      if (boss.beamT2 < 1.1)
        boss.aim.lerp(tmpA.copy(game.pos).addScaledVector(game.vel, Math.max(0.4, 1.5 - boss.beamT2)), 0.08);
      boss.beamDir.copy(boss.aim).sub(sunPos).normalize();
      sunSurface(boss.beamDir, tmpC);
      tmpB.copy(tmpC).addScaledVector(boss.beamDir, 6500);
      setBeam(3, tmpC, tmpB, 1.2 + boss.beamT2 * 3.2, 1, 0.3, 0.1, 0.5 + boss.beamT2 * 0.4);
      boss.flash = Math.max(boss.flash, 0.4 + boss.beamT2 * 0.4);
      if (boss.beamT2 >= 1.4) {
        boss.beamS = 2;
        boss.beamT2 = 0;
        boss.beamHit = false;
        sunFlare(tmpC, true);
        state.events.push({ type: 'bossBeam' });
        state.shake = Math.max(state.shake, 1.0);
      }
    } else {
      boss.beamT2 += dt;
      sunSurface(boss.beamDir, tmpC);
      tmpB.copy(tmpC).addScaledVector(boss.beamDir, 6500);
      setBeam(3, tmpC, tmpB, 30, 1, 0.7, 0.3, 1.0);
      if (!boss.beamHit && segDist(game.pos, tmpC, tmpB) < 42) {
        boss.beamHit = true;
        if (damage(22, 'beam')) burst(game.pos, 20, 36, 1.3, 1, 0.7, 0.3, 0.7);
      }
      if (boss.beamT2 > 0.8) {
        boss.beamS = 0;
        boss.beamT = 5 * f;
        clearBeam(3);
      }
    }
  }
  if (boss.ph === 3) {
    if (boss.novaS === 0) {
      boss.novaT -= dt;
      if (boss.novaT <= 0) {
        boss.novaS = 1;
        boss.novaT2 = 0;
        state.events.push({ type: 'novaCharge' });
      }
    } else {
      boss.novaT2 += dt;
      if (boss.novaT2 >= 2.6) {
        boss.novaS = 0;
        boss.novaT = 10;
        const N = 90;
        for (let k = 0; k < N; k++) {
          const y = 1 - ((k + 0.5) / N) * 2,
            rr = Math.sqrt(1 - y * y),
            th = k * 2.399963;
          tmpC.set(Math.cos(th) * rr, y, Math.sin(th) * rr);
          sunSurface(tmpC, tmpB);
          tmpC.multiplyScalar(310);
          spawnBullet(false, tmpB, tmpC, 13, { kind: 0, len: 40, w: 3.2, col: [1, 0.6, 0.2] });
        }
        ring(sunPos, 1800, 0xffd080, 1.2);
        fireball(sunPos, 2400, 1.1);
        boss.flash = 1.4;
        state.shake = Math.max(state.shake, 1.6);
        state.events.push({ type: 'novaBlast' });
      }
    }
  }
}
