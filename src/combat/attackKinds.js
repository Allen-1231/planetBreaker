/* 行星的各種招式。每一種是一組函式：
     charging(a)   蓄力期間每步呼叫，用來畫瞄準線（可省略）
     start(a)      蓄力結束、開始攻擊時呼叫一次
     update(a, dt) 攻擊期間每步呼叫，回傳 true 代表這招結束
   a 是 planetAttacks.js 的 planetAttack：a.planet 出招的行星、a.spec 設定、a.data 暫存資料。 */
import { TAU, V3 } from '../core/scene.js';
import { state } from '../core/state.js';
import { flare } from '../fx/flares.js';
import { burst, emit } from '../fx/particles.js';
import { STYLE, lightning } from '../fx/tracers.js';
import { segDist } from '../game/score.js';
import { game } from '../game/session.js';
import {
  BEAM_LENGTH,
  aimFrame,
  beams,
  blades,
  frame,
  hazards,
  muzzleFlash,
  shoot,
  surfaceDistance,
  waves,
} from './attackField.js';
import { spawnBullet } from './bullets.js';
import { damage } from './damage.js';
import { spawnMeteor, spawnMine } from './meteors.js';

const { toPlayer, side, lift, muzzle } = frame;
const point = new V3();
const motion = new V3();
const beamEnd = new V3();
const desired = new V3();
const randomUnit = () => new V3().randomDirection();
const say = (type, kind) => state.events.push({ type, kind });

/* 對玩家造成傷害，並附上命中火花與凍結效果。側閃或護盾擋下時回傳 false。 */
function strikePlayer(spec) {
  if (!damage(spec.damage, 'planetAttack')) return false;
  if (spec.chill) game.chillT = 2.5;
  burst(game.pos, 20, 36, 1.3, ...spec.color, 0.7);
  return true;
}

/* ---------- 光束類 ---------- */
const LOCK_SECONDS = 0.5; // 發射前最後這段時間不再追蹤玩家
const LOCKED = [1, 0.25, 0.2];

function addBeam(planet, direction, radius, color, warning = false) {
  const from = planet.pos.clone().addScaledVector(direction, planet.R * 0.98);
  beams.push({ from, direction: direction.clone(), radius, color, warning });
}

function beamTouchesPlayer() {
  return beams.some((beam) => {
    if (beam.warning) return false;
    beamEnd.copy(beam.from).addScaledVector(beam.direction, BEAM_LENGTH);
    return segDist(game.pos, beam.from, beamEnd) < beam.radius + 6;
  });
}

/* 發射與收束時由細變粗、由粗變細。 */
const beamWidth = (time, seconds) => Math.max(0.05, Math.min(1, time * 10, (seconds - time) * 4));

/* 光束陣列：以 center 為中心，把數道光束排成會旋轉、開合的隊形。 */
function placeLattice(a, warning, locked, time) {
  const { spec, planet, data } = a;
  const distance = data.center.distanceTo(planet.pos);
  const angle = data.angle + (warning ? 0 : time * 0.55);
  const breathing = spec.waves === 1 && !warning ? 0.8 + 0.2 * Math.cos(time * 1.7) : 1;
  beams.length = 0;
  for (let i = 0; i < spec.beams; i++) {
    // 七道以上時，第一道放中央，其餘圍成一圈
    const centered = spec.beams > 6 && i === 0;
    const around = (i / (spec.beams > 6 ? spec.beams - 1 : spec.beams)) * TAU + angle;
    const reach = centered ? 0 : spec.spacing * breathing;
    point
      .copy(data.center)
      .addScaledVector(side, Math.cos(around) * reach)
      .addScaledVector(lift, Math.sin(around) * reach)
      .sub(planet.pos)
      .divideScalar(distance)
      .normalize();
    if (warning) addBeam(planet, point, locked ? 2.4 : 1, locked ? LOCKED : spec.color, true);
    else addBeam(planet, point, spec.radius * beamWidth(time, spec.seconds), spec.color);
  }
}

/* 隊形中心。單次的雷射網讓玩家一開始就在空隙裡；多次齊射則直接瞄準預測位置。 */
function aimLattice(a, lead) {
  const { spec, data } = a;
  data.center ??= new V3();
  data.angle ??= Math.random() * TAU;
  aimFrame(a.planet, lead);
  data.center.copy(game.pos).addScaledVector(game.relV, lead);
  if (spec.waves > 1) return;
  const gap = data.angle + Math.PI / (spec.beams - 1);
  data.center.addScaledVector(side, -Math.cos(gap) * spec.spacing * 0.58);
  data.center.addScaledVector(lift, -Math.sin(gap) * spec.spacing * 0.58);
}

/* ---------- 落點類 ---------- */
const STRIKE_DELAY = 1.25;

function addHazard(options) {
  hazards.push({ time: 0, ...options });
  state.events.push({ type: 'strikeMark' });
}

/* 標出落點的同時，射出一發沒有判定的彈體，在倒數結束時剛好抵達。 */
function dropShell(planet, target, spec, delay) {
  motion.copy(target).sub(planet.pos).normalize();
  motion.addScaledVector(randomUnit(), 0.5).normalize();
  point.copy(planet.pos).addScaledVector(motion, planet.R);
  motion.copy(target).sub(point).divideScalar(delay);
  spawnBullet(false, point, motion, delay, {
    ghost: 1,
    w: 9,
    len: 190,
    col: spec.color,
    style: STYLE.missile,
  });
  flare('glow', point, spec.color, 150, 60, 0.3);
}

export const ATTACK_KINDS = {
  /* 瞄準線追著玩家，最後 0.5 秒鎖定不動，接著沿鎖定方向發射。 */
  beam: {
    charging(a) {
      const remaining = a.duration - a.time;
      const locked = remaining <= LOCK_SECONDS && a.data.direction;
      if (!locked) {
        aimFrame(a.planet, 0.45);
        a.data.direction = toPlayer.clone();
      }
      beams.length = 0;
      addBeam(a.planet, a.data.direction, locked ? 2.6 : 1.1, locked ? LOCKED : a.spec.color, true);
    },
    start(a) {
      muzzle.copy(a.planet.pos).addScaledVector(a.data.direction, a.planet.R);
      muzzleFlash(a.planet, a.spec, 1.5);
      say('planetFire', 'beam');
    },
    update(a, dt) {
      const SECONDS = 1.3;
      // 發射後仍會緩慢掃向玩家，停在原地不會安全
      aimFrame(a.planet, 0);
      desired.copy(toPlayer);
      const angle = a.data.direction.angleTo(desired);
      if (angle > 1e-4) a.data.direction.lerp(desired, Math.min(1, (0.1 * dt) / angle)).normalize();
      beams.length = 0;
      addBeam(a.planet, a.data.direction, a.spec.radius * beamWidth(a.time, SECONDS), a.spec.color);
      state.shake = Math.max(state.shake, 0.25);
      if (!a.data.hit && beamTouchesPlayer()) a.data.hit = strikePlayer(a.spec);
      return a.time >= SECONDS;
    },
  },

  /* 多道光束排成隊形。waves 為 1 是持續旋轉的雷射網；大於 1 則是反覆瞄準、齊射。 */
  lattice: {
    charging(a) {
      const locked = a.duration - a.time <= LOCK_SECONDS && a.data.center;
      if (!locked) aimLattice(a, 0.45);
      placeLattice(a, true, locked, 0);
    },
    start(a) {
      a.data.wave = 0;
      a.data.waveStart = 0;
      muzzleFlash(a.planet, a.spec, 1.5);
      say('planetFire', 'beam');
    },
    update(a, dt) {
      const AIM_SECONDS = 0.95;
      const { spec, data } = a;
      const time = a.time - data.waveStart;
      if (time < 0) {
        // 下一輪的瞄準時間
        const locked = time > -0.4;
        if (!locked) aimLattice(a, 0.5);
        placeLattice(a, true, locked, 0);
        data.ready = true;
        return false;
      }
      if (data.ready) {
        data.ready = false;
        data.hit = false;
        muzzleFlash(a.planet, spec, 1.2);
        say('planetFire', 'beam');
      }
      if (spec.waves === 1) {
        // 雷射網會慢慢跟著玩家，不能停在同一個空隙不動
        desired.copy(game.pos).sub(data.center);
        const away = desired.length();
        data.center.addScaledVector(desired, Math.min(1, (55 * dt) / Math.max(away, 1)));
      }
      placeLattice(a, false, false, time);
      if (!data.hit && beamTouchesPlayer()) data.hit = strikePlayer(spec);
      if (time < spec.seconds) return false;
      data.wave++;
      data.waveStart = a.time + AIM_SECONDS;
      return data.wave >= spec.waves;
    },
  },

  /* ---------- 彈幕類 ---------- */

  /* 數波扇形彈幕，每波重新瞄準，並左右錯開留出縫隙。 */
  volley: {
    start(a) {
      a.data.wave = 0;
    },
    update(a) {
      const { spec, data } = a;
      if (data.wave < spec.waves && a.time >= data.wave * 0.55) {
        aimFrame(a.planet, Math.min(2.5, surfaceDistance(a.planet) / spec.speed));
        const shift = (data.wave % 2) * 0.5;
        for (let i = 0; i < spec.count; i++) {
          const x = (i - (spec.count - 1) / 2 + shift) * spec.spread;
          shoot(a.planet, spec, x, 0);
          if (i % 2 === 0) shoot(a.planet, spec, x, (Math.random() < 0.5 ? -1 : 1) * spec.spread * 1.4);
        }
        muzzleFlash(a.planet, spec);
        say('planetFire', 'bolts');
        data.wave++;
      }
      return a.time >= spec.waves * 0.55 + 0.4;
    },
  },

  /* 旋轉的多臂彈流，張角會開合。 */
  spiral: {
    start(a) {
      a.data.next = 0;
      say('planetFire', 'bolts');
    },
    update(a) {
      const { spec, data } = a;
      while (data.next <= a.time && data.next < spec.seconds) {
        aimFrame(a.planet, Math.min(2.5, surfaceDistance(a.planet) / spec.speed));
        const open = 0.01 + 0.17 * (0.5 + 0.5 * Math.sin(data.next * 3));
        for (let arm = 0; arm < spec.arms; arm++) {
          const angle = data.next * 5.2 + (arm / spec.arms) * TAU;
          shoot(a.planet, spec, Math.cos(angle) * open, Math.sin(angle) * open);
        }
        if (Math.floor(data.next / 0.5) !== Math.floor((data.next + 0.085) / 0.5))
          muzzleFlash(a.planet, spec, 0.7);
        data.next += 0.085;
      }
      return a.time >= spec.seconds + 0.3;
    },
  },

  /* 追蹤飛彈：轉向速度有限，急轉或側閃可以甩開。 */
  missiles: {
    start(a) {
      a.data.fired = 0;
    },
    update(a) {
      const { spec, data } = a;
      if (data.fired < spec.count && a.time >= data.fired * 0.22) {
        aimFrame(a.planet, 0.5);
        const angle = (data.fired / spec.count) * TAU;
        const options = { speed: 480, home: 1, life: 6.5, style: STYLE.missile, w: 5, len: 130 };
        shoot(a.planet, spec, Math.cos(angle) * 0.7, Math.sin(angle) * 0.7, options);
        muzzleFlash(a.planet, spec, 0.6);
        say('planetFire', 'missile');
        data.fired++;
      }
      return a.time >= spec.count * 0.22 + 1.2;
    },
  },

  /* ---------- 區域類 ---------- */

  /* 在玩家預測位置標出落點，倒數結束後爆炸。閃電版由行星拉出電弧。 */
  strikes: {
    start(a) {
      a.data.placed = 0;
    },
    update(a) {
      const { spec, data, planet } = a;
      if (data.placed < spec.count && a.time >= data.placed * 0.3) {
        const pos = game.pos.clone().addScaledVector(game.vel, STRIKE_DELAY);
        // 每三發有一發直接瞄準預測點，其餘落在周圍封住退路
        if (data.placed % 3 !== 0) pos.addScaledVector(randomUnit(), 110 + Math.random() * 120);
        addHazard({ ...spec, kind: 'strike', pos, delay: STRIKE_DELAY, planet });
        if (!spec.lightning) dropShell(planet, pos, spec, STRIKE_DELAY);
        data.placed++;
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
      const { spec, data } = a;
      if (data.placed < spec.count && a.time >= data.placed * 0.35) {
        const pos = game.pos.clone().addScaledVector(game.vel, 1.2);
        if (data.placed > 0) pos.addScaledVector(randomUnit(), 120 + Math.random() * 190);
        addHazard({ ...spec, kind: 'cloud', pos, radius: 150, delay: 1, linger: 6.5 });
        dropShell(a.planet, pos, spec, 1);
        data.placed++;
      }
      return a.time >= spec.count * 0.35 + 1;
    },
  },

  /* 平面擴張的環刃：只在環的平面上有判定，往垂直方向移動即可閃過。
     cross 代表每波兩片、互相垂直。 */
  rings: {
    start(a) {
      a.data.wave = 0;
    },
    update(a, dt) {
      const { spec, planet, data } = a;
      if (data.wave < spec.waves && a.time >= data.wave * spec.interval) {
        aimFrame(planet, 0.8);
        const roll = (Math.random() - 0.5) * 1.6;
        for (const turn of spec.cross ? [0, Math.PI / 2] : [0]) {
          const normal = lift
            .clone()
            .multiplyScalar(Math.cos(roll + turn))
            .addScaledVector(side, Math.sin(roll + turn));
          const reach = Math.max(1500, surfaceDistance(planet) + planet.R + 700);
          const radius = planet.R * 1.1;
          blades.push({
            center: planet.pos,
            normal,
            radius,
            life: (reach - radius) / spec.speed,
            color: spec.color,
          });
        }
        muzzleFlash(planet, spec);
        say('planetFire', 'blade');
        data.wave++;
      }
      for (let i = blades.length - 1; i >= 0; i--) {
        const blade = blades[i];
        blade.life -= dt;
        if (blade.life <= 0) {
          blades.splice(i, 1);
          continue;
        }
        blade.radius += spec.speed * dt;
        motion.copy(game.pos).sub(planet.pos);
        const height = motion.dot(blade.normal);
        const inPlane = Math.sqrt(Math.max(0, motion.lengthSq() - height * height));
        if (!blade.hit && Math.abs(height) < 38 && Math.abs(inPlane - blade.radius) < 40)
          blade.hit = strikePlayer(spec);
      }
      return data.wave >= spec.waves && !blades.length;
    },
  },

  /* 球狀衝擊波：沒有空隙，必須在波前到達時側閃穿過。 */
  nova: {
    start(a) {
      a.data.wave = 0;
    },
    update(a, dt) {
      const { spec, planet, data } = a;
      if (data.wave < spec.waves && a.time >= data.wave * 1.5) {
        aimFrame(planet, 0);
        const distance = surfaceDistance(planet);
        // 玩家離得遠時加快，讓波前約 3 秒內抵達
        waves.push({
          center: planet.pos,
          radius: planet.R,
          speed: Math.max(spec.speed, distance / 3),
          reach: planet.R + distance + 900,
          color: spec.color,
          passed: false,
        });
        muzzleFlash(planet, spec, 2);
        flare('glow', planet.pos, spec.color, planet.R * 2.5, planet.R * 6, 0.6, { velocity: planet.vel });
        if (spec.lightning) novaSparks(planet, spec);
        state.shake = Math.max(state.shake, 1.2);
        say('planetFire', 'nova');
        data.wave++;
      }
      for (let i = waves.length - 1; i >= 0; i--) {
        const wave = waves[i];
        wave.radius += wave.speed * dt;
        if (!wave.passed && wave.radius >= game.pos.distanceTo(wave.center)) {
          wave.passed = true;
          state.shake = Math.max(state.shake, 0.8);
          if (game.dashT > 0) state.events.push({ type: 'dashThrough' });
          else strikePlayer(spec);
        }
        if (wave.radius > wave.reach) waves.splice(i, 1);
      }
      return data.wave >= spec.waves && !waves.length;
    },
  },

  /* ---------- 可擊落的實體 ---------- */

  rocks: {
    start(a) {
      a.data.fired = 0;
    },
    update(a) {
      const { spec, data, planet } = a;
      if (data.fired < spec.count && a.time >= data.fired * 0.3) {
        aimFrame(planet, 1);
        motion.copy(toPlayer).addScaledVector(randomUnit(), 0.75).normalize();
        point.copy(planet.pos).addScaledVector(motion, planet.R);
        motion.multiplyScalar(spec.speed * (0.9 + Math.random() * 0.3)).add(planet.vel);
        spawnMeteor({
          pos: point,
          vel: motion,
          radius: 13 + Math.random() * 11,
          damage: spec.damage,
          color: spec.color,
        });
        flare('fire', point, spec.color, planet.R * 0.3, planet.R * 1.1, 0.7, { velocity: planet.vel });
        flare('glow', point, spec.color, planet.R * 1.6, planet.R * 0.5, 0.35, { velocity: planet.vel });
        say('planetFire', 'missile');
        data.fired++;
      }
      return a.time >= spec.count * 0.3 + 2.6;
    },
  },

  /* 感應雷散布在玩家四周並慢慢靠近，前方較多，方便玩家擊落。 */
  mines: {
    start(a) {
      aimFrame(a.planet, 0);
      muzzleFlash(a.planet, a.spec, 1.6);
      say('planetFire', 'cloud');
      a.data.placed = 0;
    },
    update(a) {
      const { spec, data } = a;
      if (data.placed < spec.count && a.time >= data.placed * 0.16) {
        aimFrame(a.planet, 0);
        motion.randomDirection();
        if (data.placed % 3) motion.addScaledVector(toPlayer, -1.3).normalize();
        point.copy(game.pos).addScaledVector(motion, 260 + Math.random() * 190);
        spawnMine({ pos: point, vel: a.planet.vel, damage: spec.damage, color: spec.color });
        flare('ring', point, spec.color, 90, 10, 0.4);
        flare('glow', point, spec.color, 10, 90, 0.4);
        data.placed++;
      }
      return a.time >= spec.count * 0.16 + 4;
    },
  },

  /* ---------- 推力類 ---------- */

  /* 重力井：把玩家往行星拉，同時零星射擊。 */
  pull: {
    start(a) {
      a.data.pulse = 0;
      a.data.shot = 0.6;
      say('planetFire', 'pull');
    },
    update(a, dt) {
      const { spec, planet, data } = a;
      aimFrame(planet, 0);
      if (surfaceDistance(planet) > 60) game.vel.addScaledVector(toPlayer, -spec.force * dt);
      state.shake = Math.max(state.shake, 0.22);
      for (let i = 0; i < 4; i++) {
        point.copy(game.pos).addScaledVector(randomUnit(), 50 + Math.random() * 150);
        motion.copy(toPlayer).multiplyScalar(-560).add(planet.vel);
        emit(point.x, point.y, point.z, motion.x, motion.y, motion.z, 0.8, 2.4, ...spec.color);
      }
      if (a.time >= data.pulse) {
        data.pulse += 0.4;
        flare('ring', planet.pos, spec.color, planet.R * 5.5, planet.R * 1.9, 0.9, { velocity: planet.vel });
      }
      if (a.time >= data.shot) {
        data.shot += 0.7;
        aimFrame(planet, 1);
        for (const x of [-0.12, 0, 0.12]) shoot(planet, spec, x, (Math.random() - 0.5) * 0.1, { speed: 430 });
        muzzleFlash(planet, spec, 0.6);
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
      say('planetFire', 'pull');
    },
    update(a, dt) {
      const { spec, data, planet } = a;
      game.vel.addScaledVector(data.wind, spec.force * dt);
      state.shake = Math.max(state.shake, 0.2);
      for (let i = 0; i < 6; i++) {
        point
          .copy(game.pos)
          .addScaledVector(randomUnit(), 40 + Math.random() * 170)
          .addScaledVector(data.wind, -170);
        motion.copy(game.vel).addScaledVector(data.wind, 680);
        emit(point.x, point.y, point.z, motion.x, motion.y, motion.z, 0.55, 2.4, ...spec.color);
      }
      if (a.time >= data.shot) {
        data.shot += 0.6;
        aimFrame(planet, 1);
        for (let i = -2; i <= 2; i++)
          shoot(planet, spec, i * 0.08, (Math.random() - 0.5) * 0.08, { speed: 480 });
        muzzleFlash(planet, spec, 0.7);
      }
      return a.time >= spec.seconds;
    },
  },
};

function novaSparks(planet, spec) {
  for (let i = 0; i < 8; i++) {
    point
      .randomDirection()
      .multiplyScalar(planet.R * (1.6 + Math.random()))
      .add(planet.pos);
    lightning(planet.pos, point, planet.R * 0.02, spec.color, 0.3 + Math.random() * 0.4, 8, 0.1);
  }
}

/* ---------- 落點與酸霧：招式結束後仍會繼續倒數 ---------- */
export function updateHazards(dt) {
  for (let i = hazards.length - 1; i >= 0; i--) {
    const hazard = hazards[i];
    hazard.time += dt;
    const inside = game.pos.distanceTo(hazard.pos) < hazard.radius;
    if (!hazard.opened && hazard.time >= hazard.delay) {
      hazard.opened = true;
      if (hazard.kind === 'strike') {
        explodeStrike(hazard, inside);
        hazards.splice(i, 1);
        continue;
      }
      openCloud(hazard);
    }
    if (hazard.kind === 'cloud' && hazard.opened) {
      if (inside && !game.result) {
        game.hull -= hazard.damage * (1 - 0.12 * game.up.hull) * dt;
        state.acid = 1;
      }
      if (hazard.time >= hazard.delay + hazard.linger) hazards.splice(i, 1);
    }
  }
}

function explodeStrike(hazard, inside) {
  const { pos, radius, color } = hazard;
  flare('glow', pos, color, radius * 1.5, radius * 3.6, 0.3);
  flare('spark', pos, color, radius, radius * 3.4, 0.35);
  flare('ring', pos, color, radius * 0.4, radius * 3, 0.5);
  for (let n = 0; n < 3; n++) {
    point
      .randomDirection()
      .multiplyScalar(radius * 0.4 * n)
      .add(pos);
    flare(hazard.lightning ? 'smoke' : 'fire', point, color, radius * 0.5, radius * 2, 0.7 + n * 0.15);
  }
  burst(pos, 22, radius * 1.5, 2.4, ...color, 0.7);
  if (hazard.lightning) {
    motion.copy(pos).sub(hazard.planet.pos).normalize();
    point.copy(hazard.planet.pos).addScaledVector(motion, hazard.planet.R);
    lightning(point, pos, 5, [1, 1, 1], 0.28, 14, 0.035);
    lightning(point, pos, 2.6, color, 0.45, 14, 0.06);
    for (let n = 0; n < 5; n++) {
      point
        .randomDirection()
        .multiplyScalar(radius * 1.3)
        .add(pos);
      lightning(pos, point, 2, color, 0.3, 5, 0.15);
    }
  }
  state.shake = Math.max(state.shake, 1.3 - game.pos.distanceTo(pos) / 320);
  state.events.push({ type: 'strikeBlast', lightning: hazard.lightning });
  if (inside) damage(hazard.damage, 'planetAttack');
}

function openCloud(hazard) {
  for (let n = 0; n < 9; n++) {
    point
      .randomDirection()
      .multiplyScalar(hazard.radius * 0.6 * Math.random())
      .add(hazard.pos);
    const color = n % 3 ? hazard.color : [0.25, 0.5, 0.1];
    flare(
      'smoke',
      point,
      color,
      hazard.radius * 0.7,
      hazard.radius * 2.1,
      hazard.linger * (0.9 + 0.3 * Math.random()),
    );
  }
  flare('ring', hazard.pos, hazard.color, 20, hazard.radius * 2.4, 0.5);
  say('planetFire', 'cloud');
}
