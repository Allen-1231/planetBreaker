/* 行星攻擊的共用資料與工具。
   招式（attackKinds.js）只把「場上有什麼」寫進這些清單，
   畫面（render/attackVisuals.js）與 HUD 每幀讀取清單來繪製，兩邊互不呼叫。 */
import { V3 } from '../core/scene.js';
import { flare } from '../fx/flares.js';
import { STYLE } from '../fx/tracers.js';
import { game } from '../game/session.js';
import { spawnBullet } from './bullets.js';

export const beams = []; // 光束：{ from, direction, radius, color, warning }
export const blades = []; // 環刃：{ center, normal, radius, life, color, hit }
export const waves = []; // 球狀衝擊波：{ center, radius, speed, reach, damage, color, passed }
export const hazards = []; // 落點標記與酸霧：{ kind, pos, radius, time, delay, … }

export const BEAM_LENGTH = 12000;

export function clearField() {
  beams.length = 0;
  blades.length = 0;
  waves.length = 0;
}

const UP = new V3(0, 1, 0);
const aim = new V3();
const velocity = new V3();

/* 以玩家方向建立的座標系：toPlayer 朝向玩家，side／lift 是與它垂直的兩軸，muzzle 是砲口。 */
export const frame = { toPlayer: new V3(), side: new V3(), lift: new V3(), muzzle: new V3() };

export function aimFrame(planet, leadSeconds) {
  const { toPlayer, side, lift, muzzle } = frame;
  aim.copy(game.pos).addScaledVector(game.relV, leadSeconds).sub(planet.pos);
  toPlayer.copy(aim).normalize();
  side.crossVectors(toPlayer, UP);
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  lift.crossVectors(side, toPlayer).normalize();
  muzzle.copy(planet.pos).addScaledVector(toPlayer, planet.R * 1.03);
}

export const surfaceDistance = (planet) => game.pos.distanceTo(planet.pos) - planet.R;

/* 從砲口朝玩家方向射一發，offsetX／offsetY 是偏離中心的角度。 */
export function shoot(planet, spec, offsetX, offsetY, options = {}) {
  velocity
    .copy(frame.toPlayer)
    .addScaledVector(frame.side, offsetX)
    .addScaledVector(frame.lift, offsetY)
    .normalize()
    .multiplyScalar(options.speed || spec.speed)
    .add(planet.vel);
  spawnBullet(false, frame.muzzle, velocity, options.life || 7, {
    kind: 2,
    w: 8,
    len: 70,
    col: spec.color,
    dmg: spec.damage,
    chill: spec.chill ? 1 : 0,
    style: spec.ice ? STYLE.ice : STYLE.orb,
    ...options,
  });
}

/* 光暈跟著行星變大，面積越大看起來越亮；大行星要調暗，才不會整片白。 */
export const softGlow = (color, planet) => {
  const amount = Math.min(1, 34 / planet.R);
  return color.map((channel) => channel * amount);
};

/* 砲口火光；大小依行星大小，但小行星也要看得清楚。 */
export function muzzleFlash(planet, spec, scale = 1) {
  const size = Math.min(300, Math.max(130, planet.R * 1.2)) * scale;
  const options = { velocity: planet.vel };
  flare('glow', frame.muzzle, softGlow(spec.color, planet), size * 2.2, size * 1.2, 0.3, options);
  flare('spark', frame.muzzle, softGlow(spec.color, planet), size * 0.8, size * 2.2, 0.35, options);
  flare('ring', frame.muzzle, softGlow(spec.color, planet), size * 0.3, size * 1.9, 0.45, options);
}
