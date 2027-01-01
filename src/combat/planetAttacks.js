/* 行星的主動攻擊。

   同一時間只有一顆行星出手，流程固定為：
     idle（冷卻）→ charge（蓄力預警）→ fire（攻擊）→ exposed（破綻，傷害加倍）→ idle
   每種攻擊型態是 ATTACK_KINDS 裡的一組函式：
     start(a)      蓄力結束、開始攻擊時呼叫一次
     charging(a)   蓄力期間每步呼叫（可省略）
     update(a, dt) 攻擊期間每步呼叫，回傳 true 代表這招結束
   HUD 直接讀取下面匯出的 planetAttack 與 hazards 來畫警告。 */
import * as THREE from 'three';
import { state } from '../core/state.js';
import { TAU, V3, camera, scene } from '../core/scene.js';
import { ORDER, PLANETS } from '../data/solarSystem.js';
import { ATTACK_TIMING, LONG_RANGE_ATTACK, PLANET_ATTACKS } from '../data/planetAttacks.js';
import { bodies } from '../world/planets.js';
import { burst, emit } from '../fx/particles.js';
import { fireball, ring } from '../fx/explosions.js';
import { pfx, pfxRingAt } from '../fx/breakup.js';
import { HULL_MAX, game } from '../game/session.js';
import { segDist } from '../game/score.js';
import { spawnBullet } from './bullets.js';
import { damage } from './damage.js';

export const planetAttack = {
  planet: null,
  phase: 'idle',
  time: 0, // 目前階段已經過的秒數
  duration: 1, // 目前階段的總秒數
  cooldown: 0,
  spec: null,
  turn: 0, // 輪流出招用
  data: {}, // 各攻擊型態自己的暫存資料
};

/* 場上的危險區：落雷、轟炸標記、酸霧。 */
export const hazards = [];

const UP = new V3(0, 1, 0);
const toPlayer = new V3();
const side = new V3();
const lift = new V3();
const muzzle = new V3();
const aim = new V3();
const velocity = new V3();

const hexOf = (c) => new THREE.Color(c[0], c[1], c[2]).getHex(THREE.LinearSRGBColorSpace);
const randomUnit = () => new V3().randomDirection();

/* 以玩家方向建立座標系：toPlayer 朝向玩家，side／lift 是與它垂直的兩軸。 */
function aimFrame(planet, leadSeconds) {
  aim.copy(game.pos).addScaledVector(game.vel, leadSeconds).sub(planet.pos);
  toPlayer.copy(aim).normalize();
  side.crossVectors(toPlayer, UP);
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  lift.crossVectors(side, toPlayer).normalize();
  muzzle.copy(planet.pos).addScaledVector(toPlayer, planet.R * 1.03);
}

const surfaceDistance = (planet) => game.pos.distanceTo(planet.pos) - planet.R;

/* 從行星表面朝玩家方向射一發，offsetX／offsetY 是偏離中心的角度。 */
function shoot(spec, offsetX, offsetY, options = {}) {
  velocity.copy(toPlayer).addScaledVector(side, offsetX).addScaledVector(lift, offsetY).normalize();
  velocity.multiplyScalar(options.speed || spec.speed);
  spawnBullet(false, muzzle, velocity, options.life || 7, {
    kind: 2,
    w: 9,
    len: 80,
    col: spec.color,
    dmg: spec.damage,
    chill: spec.chill ? 1 : 0,
    home: options.home || 0,
  });
}

function muzzleFlash(planet, spec, scale = 1) {
  const size = Math.min(260, Math.max(130, planet.R * 1.2)) * scale;
  fireball(muzzle, size, 0.45);
  ring(muzzle, size * 1.5, hexOf(spec.color), 0.5);
}

function addHazard(options) {
  const hazard = { time: 0, hit: false, ...options };
  // 中心的光點越來越亮；實際範圍與倒數由 HUD 的圓圈表示（ui/hud.js 的 drawHazards）
  if (hazard.delay > 0) {
    const color = hexOf(options.color);
    const size = hazard.radius;
    pfx({
      sprite: true,
      col: color,
      op: 0.75,
      pos: hazard.pos,
      s0: size * 0.3,
      s1: size * 1.3,
      dur: hazard.delay,
      k: 0.1,
      fin: hazard.delay * 0.8,
      ease: 'in',
      flick: 30,
    });
  }
  hazards.push(hazard);
}

/* ---------- 光束：兩層圓柱，從任何角度看都有厚度 ---------- */
const beamGeometry = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0);
const beamMaterial = (opacity) =>
  new THREE.MeshBasicMaterial({
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
const beamCore = new THREE.Mesh(beamGeometry, beamMaterial(0.9));
const beamGlow = new THREE.Mesh(beamGeometry, beamMaterial(0.35));
for (const mesh of [beamCore, beamGlow]) {
  mesh.visible = false;
  mesh.frustumCulled = false;
  scene.add(mesh);
}
const BEAM_LENGTH = 12000;
const BEAM_RADIUS = 30;

function showBeam(from, direction, radius, color) {
  for (const [mesh, scale] of [
    [beamCore, 0.4],
    [beamGlow, 1],
  ]) {
    mesh.visible = true;
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(UP, direction);
    mesh.scale.set(radius * scale, BEAM_LENGTH, radius * scale);
  }
  // 鏡頭在光束裡時調淡，否則整個畫面會變成全白
  beamEnd.copy(from).addScaledVector(direction, BEAM_LENGTH);
  const clearance = segDist(camera.position, from, beamEnd) / radius;
  const visibility = Math.max(0.07, Math.min(1, (clearance - 1) / 1.5));
  beamCore.material.opacity = 0.9 * visibility;
  beamGlow.material.opacity = 0.35 * visibility;
  beamGlow.material.color.setRGB(color[0], color[1], color[2]);
  beamCore.material.color.setRGB(0.6 + color[0] * 0.4, 0.6 + color[1] * 0.4, 0.6 + color[2] * 0.4);
}

function hideBeam() {
  beamCore.visible = false;
  beamGlow.visible = false;
}

const desired = new V3();
const beamEnd = new V3();

const ATTACK_KINDS = {
  /* 蓄力時瞄準線追著玩家，最後 0.5 秒鎖定不動，接著沿鎖定方向發射。 */
  beam: {
    charging(a) {
      const remaining = a.duration - a.time;
      if (!a.data.direction) a.data.direction = new V3();
      if (remaining > 0.5 || a.data.direction.lengthSq() === 0) {
        aimFrame(a.planet, 0.45);
        a.data.direction.copy(toPlayer);
      }
      muzzle.copy(a.planet.pos).addScaledVector(a.data.direction, a.planet.R);
      const locked = remaining <= 0.5;
      showBeam(muzzle, a.data.direction, locked ? 2.6 : 1.1, locked ? [1, 0.25, 0.2] : a.spec.color);
    },
    start(a) {
      muzzle.copy(a.planet.pos).addScaledVector(a.data.direction, a.planet.R);
      muzzleFlash(a.planet, a.spec, 1.3);
      state.events.push({ type: 'planetFire', kind: 'beam' });
    },
    update(a, dt) {
      // 發射後仍會緩慢掃向玩家，停在原地不會安全
      aimFrame(a.planet, 0);
      desired.copy(toPlayer);
      const angle = a.data.direction.angleTo(desired);
      if (angle > 1e-4) a.data.direction.lerp(desired, Math.min(1, (0.1 * dt) / angle)).normalize();
      muzzle.copy(a.planet.pos).addScaledVector(a.data.direction, a.planet.R);
      const fade = Math.min(1, (1.3 - a.time) * 4, a.time * 12);
      showBeam(
        muzzle,
        a.data.direction,
        BEAM_RADIUS * Math.max(0.05, fade) * (0.92 + Math.random() * 0.16),
        a.spec.color,
      );
      beamEnd.copy(muzzle).addScaledVector(a.data.direction, BEAM_LENGTH);
      if (!a.data.hit && segDist(game.pos, muzzle, beamEnd) < BEAM_RADIUS + 6) {
        a.data.hit = true;
        if (damage(a.spec.damage, 'planetAttack') && a.spec.chill) game.chillT = 2.5;
        burst(game.pos, 20, 36, 1.3, ...a.spec.color, 0.7);
      }
      return a.time >= 1.3;
    },
  },

  /* 數波扇形彈幕，每波重新瞄準，並左右錯開留出縫隙。 */
  volley: {
    start(a) {
      a.data.wave = 0;
    },
    update(a) {
      const { spec } = a;
      if (a.data.wave < spec.waves && a.time >= a.data.wave * 0.55) {
        aimFrame(a.planet, Math.min(2.5, surfaceDistance(a.planet) / spec.speed));
        const shift = (a.data.wave % 2) * 0.5;
        for (let i = 0; i < spec.count; i++) {
          const x = (i - (spec.count - 1) / 2 + shift) * spec.spread;
          shoot(spec, x, 0);
          if (i % 2 === 0) shoot(spec, x, (Math.random() < 0.5 ? -1 : 1) * spec.spread * 1.4);
        }
        muzzleFlash(a.planet, spec);
        state.events.push({ type: 'planetFire', kind: 'bolts' });
        a.data.wave++;
      }
      return a.time >= spec.waves * 0.55 + 0.4;
    },
  },

  /* 追蹤飛彈：轉向速度有限，加速或急轉可以甩開。 */
  missiles: {
    start(a) {
      a.data.fired = 0;
    },
    update(a) {
      const { spec } = a;
      if (a.data.fired < spec.count && a.time >= a.data.fired * 0.22) {
        aimFrame(a.planet, 0.5);
        const angle = (a.data.fired / spec.count) * TAU;
        shoot(spec, Math.cos(angle) * 0.7, Math.sin(angle) * 0.7, { speed: 460, home: 1, life: 6.5 });
        muzzleFlash(a.planet, spec, 0.6);
        state.events.push({ type: 'planetFire', kind: 'missile' });
        a.data.fired++;
      }
      return a.time >= spec.count * 0.22 + 1.2;
    },
  },

  /* 在玩家預測位置標出落點，倒數結束後爆炸。閃電版會從行星拉出一道電弧。 */
  strikes: {
    start(a) {
      a.data.placed = 0;
    },
    update(a) {
      const { spec } = a;
      if (a.data.placed < spec.count && a.time >= a.data.placed * 0.3) {
        const delay = 1.25;
        const pos = game.pos.clone().addScaledVector(game.vel, delay);
        // 每三發有一發直接瞄準預測點，其餘落在周圍封住退路
        if (a.data.placed % 3 !== 0) pos.addScaledVector(randomUnit(), 110 + Math.random() * 120);
        addHazard({
          kind: 'strike',
          pos,
          radius: spec.radius,
          delay,
          damage: spec.damage,
          color: spec.color,
          lightning: spec.lightning,
          planet: a.planet,
        });
        state.events.push({ type: 'strikeMark' });
        a.data.placed++;
      }
      return a.time >= spec.count * 0.3 + 1.3;
    },
  },

  /* 酸霧：展開後停留數秒，待在裡面會持續受損。 */
  cloud: {
    start(a) {
      a.data.placed = 0;
    },
    update(a) {
      const { spec } = a;
      if (a.data.placed < spec.count && a.time >= a.data.placed * 0.35) {
        const pos = game.pos.clone().addScaledVector(game.vel, 1.2);
        if (a.data.placed > 0) pos.addScaledVector(randomUnit(), 120 + Math.random() * 190);
        addHazard({
          kind: 'cloud',
          pos,
          radius: 150,
          delay: 1.0,
          linger: 6.5,
          damage: spec.damage,
          color: spec.color,
        });
        state.events.push({ type: 'strikeMark' });
        a.data.placed++;
      }
      return a.time >= spec.count * 0.35 + 1;
    },
  },

  /* 平面擴張的環刃：只在環的平面上有判定，往垂直方向移動即可閃過。 */
  rings: {
    start(a) {
      a.data.wave = 0;
      a.data.blades = [];
    },
    update(a, dt) {
      const { spec, planet } = a;
      if (a.data.wave < spec.waves && a.time >= a.data.wave * 1.0) {
        aimFrame(planet, 0.8);
        const roll = (Math.random() - 0.5) * 1.6;
        const normal = lift
          .clone()
          .multiplyScalar(Math.cos(roll))
          .addScaledVector(side, Math.sin(roll))
          .normalize();
        const blade = { normal, radius: planet.R * 1.1, hit: false };
        const reach = Math.max(1500, surfaceDistance(planet) + planet.R + 700);
        blade.life = (reach - blade.radius) / spec.speed;
        for (const scale of [1, 0.95]) {
          pfxRingAt(
            planet.pos,
            normal,
            scale === 1 ? hexOf(spec.color) : 0xffffff,
            blade.radius * scale,
            reach * scale,
            blade.life,
            0,
            1,
            { ease: 'lin', k: 0.25 },
          );
        }
        a.data.blades.push(blade);
        muzzleFlash(planet, spec);
        state.events.push({ type: 'planetFire', kind: 'blade' });
        a.data.wave++;
      }
      let active = a.data.wave < spec.waves;
      for (const blade of a.data.blades) {
        blade.life -= dt;
        if (blade.life <= 0) continue;
        active = true;
        blade.radius += spec.speed * dt;
        velocity.copy(game.pos).sub(planet.pos);
        const height = velocity.dot(blade.normal);
        const inPlane = Math.sqrt(Math.max(0, velocity.lengthSq() - height * height));
        if (!blade.hit && Math.abs(height) < 38 && Math.abs(inPlane - blade.radius) < 45) {
          blade.hit = true;
          if (damage(spec.damage, 'planetAttack')) burst(game.pos, 20, 36, 1.3, ...spec.color, 0.7);
        }
      }
      return !active;
    },
  },

  /* 旋轉的雙臂彈流，張角會開合。 */
  spiral: {
    start(a) {
      a.data.next = 0;
      state.events.push({ type: 'planetFire', kind: 'bolts' });
    },
    update(a) {
      const { spec } = a;
      while (a.data.next <= a.time && a.data.next < spec.seconds) {
        aimFrame(a.planet, Math.min(2.5, surfaceDistance(a.planet) / spec.speed));
        const angle = a.data.next * 5.2;
        const open = 0.01 + 0.17 * (0.5 + 0.5 * Math.sin(a.data.next * 3));
        for (const arm of [0, Math.PI])
          shoot(spec, Math.cos(angle + arm) * open, Math.sin(angle + arm) * open);
        a.data.next += 0.085;
      }
      return a.time >= spec.seconds + 0.3;
    },
  },

  /* 重力井：把玩家往行星拉，同時零星射擊。 */
  pull: {
    start(a) {
      a.data.pulse = 0;
      a.data.shot = 0.6;
      state.events.push({ type: 'planetFire', kind: 'pull' });
    },
    update(a, dt) {
      const { spec, planet } = a;
      aimFrame(planet, 0);
      const near = surfaceDistance(planet);
      if (near > 60) game.vel.addScaledVector(toPlayer, -spec.force * dt);
      state.shake = Math.max(state.shake, 0.22);
      for (let i = 0; i < 2; i++) {
        muzzle.copy(game.pos).addScaledVector(randomUnit(), 60 + Math.random() * 120);
        emit(
          muzzle.x,
          muzzle.y,
          muzzle.z,
          -toPlayer.x * 520,
          -toPlayer.y * 520,
          -toPlayer.z * 520,
          0.7,
          2.2,
          ...spec.color,
        );
      }
      if (a.time >= a.data.pulse) {
        a.data.pulse += 0.45;
        pfxRingAt(planet.pos, toPlayer, hexOf(spec.color), planet.R * 2.7, planet.R * 1.02, 0.9, 0, 0.8, {
          ease: 'in',
          k: 0.3,
        });
      }
      if (a.time >= a.data.shot) {
        a.data.shot += 0.7;
        aimFrame(planet, 1);
        for (const x of [-0.12, 0, 0.12]) shoot(spec, x, (Math.random() - 0.5) * 0.1, { speed: 430 });
      }
      return a.time >= spec.seconds;
    },
  },

  /* 側風：把玩家往旁邊吹，再用彈幕逼迫走位。 */
  gust: {
    start(a) {
      aimFrame(a.planet, 0);
      const angle = Math.random() * TAU;
      a.data.wind = side
        .clone()
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(lift, Math.sin(angle) * 0.6)
        .normalize();
      a.data.shot = 0.5;
      state.events.push({ type: 'planetFire', kind: 'pull' });
    },
    update(a, dt) {
      const { spec } = a;
      const wind = a.data.wind;
      game.vel.addScaledVector(wind, spec.force * dt);
      state.shake = Math.max(state.shake, 0.18);
      for (let i = 0; i < 3; i++) {
        muzzle
          .copy(game.pos)
          .addScaledVector(randomUnit(), 50 + Math.random() * 130)
          .addScaledVector(wind, -150);
        emit(
          muzzle.x,
          muzzle.y,
          muzzle.z,
          game.vel.x + wind.x * 620,
          game.vel.y + wind.y * 620,
          game.vel.z + wind.z * 620,
          0.55,
          2.4,
          ...spec.color,
        );
      }
      if (a.time >= a.data.shot) {
        a.data.shot += 0.6;
        aimFrame(a.planet, 1);
        for (let i = -2; i <= 2; i++) shoot(spec, i * 0.08, (Math.random() - 0.5) * 0.08, { speed: 480 });
        muzzleFlash(a.planet, spec, 0.7);
      }
      return a.time >= spec.seconds;
    },
  },
};

/* ---------- 流程控制 ---------- */

export const isExposed = (planet) => planetAttack.phase === 'exposed' && planetAttack.planet === planet;

/* 玩家對這顆行星的傷害倍率。強化「弱點獵手」會再提高破綻期間的倍率。 */
export function planetDamageMultiplier(planet) {
  return isExposed(planet) ? ATTACK_TIMING.exposedMultiplier + 0.5 * game.up.hunter : 1;
}

export function resetPlanetAttacks() {
  stopAttack();
  hazards.length = 0;
  planetAttack.turn = 0;
  planetAttack.cooldown = 2;
  planetAttack.planet = null;
}

/* 行星死亡或離開射程時中止目前的攻擊。 */
export function stopAttack() {
  const a = planetAttack;
  if (a.planet) a.planet.u.charge.value = 0;
  hideBeam();
  a.phase = 'idle';
  a.time = 0;
  a.spec = null;
  a.data = {};
}

/* 由誰攻擊：優先選最近正在被打的行星，否則選玩家附近的行星。 */
function chooseAttacker() {
  if (game.hitPl && game.hitPl.state === 'alive' && game.t - game.hitPlT < 5) return game.hitPl;
  let nearest = null;
  let nearestDistance = Infinity;
  for (const id of ORDER) {
    const planet = bodies[id];
    if (planet.state !== 'alive') continue;
    const distance = surfaceDistance(planet);
    if (distance < Math.max(1100, planet.R * 4) && distance < nearestDistance) {
      nearest = planet;
      nearestDistance = distance;
    }
  }
  return nearest;
}

function beginCharge(planet) {
  const a = planetAttack;
  const enraged = planet.hp < planet.maxHp * ATTACK_TIMING.enragedBelow;
  a.planet = planet;
  a.phase = 'charge';
  a.time = 0;
  a.duration = ATTACK_TIMING.charge * (enraged ? 0.8 : 1);
  a.enraged = enraged;
  a.data = {};
  a.spec = surfaceDistance(planet) > 2600 ? LONG_RANGE_ATTACK : PLANET_ATTACKS[planet.id][a.turn++ % 2];

  const hex = hexOf(a.spec.color);
  planet.u.chargeColor.value.set(...a.spec.color);
  const follow = (effect) => effect.m.position.copy(planet.pos);
  aimFrame(planet, 0);
  for (let i = 0; i < 4; i++) {
    pfxRingAt(
      planet.pos,
      toPlayer,
      i % 2 ? 0xffffff : hex,
      planet.R * 2.8,
      planet.R * 1.03,
      a.duration * 0.55,
      i * a.duration * 0.15,
      0.95,
      { ease: 'in', k: 0.3, fin: 0.1, upd: follow },
    );
  }
  pfx({
    sprite: true,
    col: hex,
    op: 0.2,
    pos: planet.pos,
    s0: planet.R * 1.6,
    s1: planet.R * 4.2,
    dur: a.duration,
    k: 0.1,
    fin: a.duration * 0.6,
    ease: 'in',
    flick: 20,
    upd: follow,
  });
  state.events.push({ type: 'planetCharge', id: planet.id, seconds: a.duration });
}

function updateHazards(dt) {
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    h.time += dt;
    const inside = game.pos.distanceTo(h.pos) < h.radius;
    if (!h.opened && h.time >= h.delay) {
      h.opened = true;
      const hex = hexOf(h.color);
      if (h.kind === 'strike') {
        fireball(h.pos, h.radius * 2.6, 0.55);
        ring(h.pos, h.radius * 3.2, hex, 0.5);
        burst(h.pos, 26, h.radius * 1.3, 2.4, ...h.color, 0.7);
        if (h.lightning) lightningBolt(h.planet, h.pos, h.color);
        state.shake = Math.max(state.shake, 1.3 - game.pos.distanceTo(h.pos) / 320);
        state.events.push({ type: 'strikeBlast', lightning: h.lightning });
        if (inside) damage(h.damage, 'planetAttack');
        hazards.splice(i, 1);
        continue;
      }
      for (let k = 0; k < 7; k++) {
        const pos = h.pos.clone().addScaledVector(randomUnit(), h.radius * 0.55 * Math.random());
        pfx({
          sprite: true,
          col: k % 2 ? hex : 0x3f7a1a,
          op: 0.3,
          pos,
          s0: h.radius * 0.6,
          s1: h.radius * 2.2,
          dur: h.linger,
          k: 0.5,
          fin: 0.5,
        });
      }
      state.events.push({ type: 'planetFire', kind: 'cloud' });
    }
    if (h.kind === 'cloud' && h.opened) {
      if (inside && !game.result) {
        game.hull -= h.damage * (1 - 0.12 * game.up.hull) * dt;
        state.acid = 1;
      }
      if (h.time >= h.delay + h.linger) hazards.splice(i, 1);
    }
  }
}

/* 從行星表面到落點的鋸齒電弧。 */
function lightningBolt(planet, target, color) {
  const from = target.clone().sub(planet.pos).normalize().multiplyScalar(planet.R).add(planet.pos);
  const length = from.distanceTo(target);
  for (let strand = 0; strand < 3; strand++) {
    const points = [];
    let previous = from.clone();
    for (let s = 1; s <= 14; s++) {
      const next = from.clone().lerp(target, s / 14);
      if (s < 14) next.addScaledVector(randomUnit(), length * 0.035);
      points.push(previous, next);
      previous = next;
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    pfx({
      lines: true,
      geoObj: geometry,
      col: strand ? hexOf(color) : 0xffffff,
      op: 1,
      pos: new V3(),
      s0: 1,
      s1: 1,
      dur: 0.35,
      flick: 60,
    });
  }
}

export function updatePlanetAttacks(dt) {
  const a = planetAttack;
  updateHazards(dt);
  if (a.planet && a.planet.state !== 'alive' && a.phase !== 'idle') stopAttack();
  if (game.result) {
    stopAttack();
    return;
  }

  if (a.phase === 'idle') {
    a.cooldown -= dt;
    if (a.cooldown > 0 || game.t < ATTACK_TIMING.firstAttackAt) return;
    const attacker = chooseAttacker();
    if (attacker) beginCharge(attacker);
    return;
  }

  a.time += dt;
  const kind = ATTACK_KINDS[a.spec.kind];
  const glow = a.planet.u.charge;
  if (a.phase === 'charge') {
    glow.value = Math.min(1, a.time / a.duration);
    if (kind.charging) kind.charging(a);
    if (a.time >= a.duration) {
      a.phase = 'fire';
      a.time = 0;
      a.hullBefore = game.hull;
      kind.start(a);
      state.shake = Math.max(state.shake, 0.7);
    }
  } else if (a.phase === 'fire') {
    glow.value = 0.75;
    if (kind.update(a, dt)) {
      hideBeam();
      a.dodged = game.hull >= a.hullBefore && game.hull > 0;
      if (a.dodged) game.hull = Math.min(HULL_MAX, game.hull + ATTACK_TIMING.dodgeRepair);
      a.phase = 'exposed';
      a.time = 0;
      a.duration = ATTACK_TIMING.exposed + 0.5 * game.up.hunter;
      a.planet.u.chargeColor.value.set(1, 0.85, 0.3);
      state.events.push({ type: 'planetExposed', id: a.planet.id });
    }
  } else if (a.phase === 'exposed') {
    glow.value = 0.55 + 0.35 * Math.sin(a.time * 12);
    if (a.time >= a.duration) {
      const enraged = a.enraged;
      stopAttack();
      a.cooldown = ATTACK_TIMING.cooldown * (enraged ? ATTACK_TIMING.enragedSpeed : 1);
    }
  }
}

/* HUD 用的文字。 */
export function attackBanner() {
  const a = planetAttack;
  if (a.phase === 'idle' || !a.planet) return null;
  const name = PLANETS[a.planet.id].name;
  const progress = Math.min(1, a.time / a.duration);
  if (a.phase === 'exposed') {
    return {
      kind: 'exposed',
      title: `${name}露出破綻`,
      hint: `${a.dodged ? `完美閃避，船體 +${ATTACK_TIMING.dodgeRepair}%。` : ''}傷害 ×${planetDamageMultiplier(a.planet)}，全力開火！`,
      progress: 1 - progress,
    };
  }
  return {
    kind: a.phase === 'charge' ? 'charge' : 'fire',
    title: `${name}${a.enraged ? '（狂暴）' : ''}：${a.spec.name}`,
    hint: a.spec.hint,
    progress: a.phase === 'charge' ? progress : 1,
  };
}
