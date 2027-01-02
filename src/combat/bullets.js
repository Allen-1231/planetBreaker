/* 子彈與 Boss 光束的資料。玩家與敵方共用同一個物件池，前 NB 格是玩家的。
   飛行與命中在 projectiles.js，繪製在 fx/tracers.js。 */
import { V3 } from '../core/scene.js';
import { STYLE, beginShots, drawShot, endShots } from '../fx/tracers.js';

export const NB = 720;
export const NBUL = NB + 320;
export const NBEAM = 16; // 3、4 號給 Boss，8 號之後給行星的瞄準線
export const UPV = new V3(0, 1, 0);

export const bulletAlive = new Uint8Array(NBUL);
export const bPos = new Float32Array(NBUL * 3);
export const bVel = new Float32Array(NBUL * 3);
export const bLife = new Float32Array(NBUL);
export const bPierce = new Uint8Array(NBUL);
export const bHome = new Uint8Array(NBUL);
export const bChill = new Uint8Array(NBUL); // 命中後會凍結推進器
export const bGhost = new Uint8Array(NBUL); // 只有外觀、沒有命中判定（例如飛向落點的隕石）
export const bDamage = new Float32Array(NBUL); // 0 代表用該種子彈的預設傷害
export const bKind = new Uint8Array(NBUL);
const bOrigin = new Float32Array(NBUL * 3);
const bLength = new Float32Array(NBUL);
const bWidth = new Float32Array(NBUL);
const bColor = new Float32Array(NBUL * 3);
const bStyle = new Uint8Array(NBUL);

/* 找空位；玩家的格子用完時，覆蓋剩餘時間最短的那一發。 */
function freeSlot(isPlayer) {
  const start = isPlayer ? 0 : NB;
  const end = isPlayer ? NB : NBUL;
  let oldest = -1;
  let shortest = Infinity;
  for (let i = start; i < end; i++) {
    if (!bulletAlive[i]) return i;
    if (isPlayer && bLife[i] < shortest) {
      shortest = bLife[i];
      oldest = i;
    }
  }
  return oldest;
}

/* options：kind 傷害種類、dmg 傷害、pierce 貫穿數、home 追蹤強度、chill 凍結、ghost 無判定，
   col 顏色、w 半寬、len 長度、style 外觀。 */
export function spawnBullet(isPlayer, position, velocity, life, options = {}) {
  const i = freeSlot(isPlayer);
  if (i < 0) return -1;
  const k = i * 3;
  bulletAlive[i] = 1;
  bPos[k] = bOrigin[k] = position.x;
  bPos[k + 1] = bOrigin[k + 1] = position.y;
  bPos[k + 2] = bOrigin[k + 2] = position.z;
  bVel[k] = velocity.x;
  bVel[k + 1] = velocity.y;
  bVel[k + 2] = velocity.z;
  bLife[i] = life;
  bKind[i] = options.kind || 0;
  bPierce[i] = options.pierce || 0;
  bHome[i] = options.home || 0;
  bChill[i] = options.chill || 0;
  bGhost[i] = options.ghost || 0;
  bDamage[i] = options.dmg || 0;
  bLength[i] = options.len || 36;
  bWidth[i] = options.w || 1.5;
  bStyle[i] = options.style ?? (options.kind === 2 ? STYLE.orb : STYLE.bolt);
  const color = options.col || (isPlayer ? [0.3, 0.85, 1.0] : [1.0, 0.32, 0.16]);
  bColor[k] = color[0];
  bColor[k + 1] = color[1];
  bColor[k + 2] = color[2];
  return i;
}

const beams = Array.from({ length: NBEAM }, () => ({
  on: false,
  a: new V3(),
  b: new V3(),
  w: 1,
  rgb: [1, 1, 1],
}));
export function setBeam(i, a, b, width, red, green, blue, brightness) {
  const beam = beams[i];
  beam.on = true;
  beam.a.copy(a);
  beam.b.copy(b);
  beam.w = width;
  beam.rgb = [red * brightness, green * brightness, blue * brightness];
}
export function clearBeam(i) {
  beams[i].on = false;
}

/* 敵彈在遠處也要看得見才閃得掉，所以各有螢幕上的最小寬度（像素）。
   玩家的是負值，代表同時限制最大寬度（見 tracers.js）。 */
const MIN_PIXELS = { player: -2.2, enemy: 2.6, heavy: 5 };

export function syncBullets() {
  beginShots();
  for (let i = 0; i < NBUL; i++) {
    if (!bulletAlive[i]) continue;
    const k = i * 3;
    const x = bPos[k];
    const y = bPos[k + 1];
    const z = bPos[k + 2];
    const vx = bVel[k];
    const vy = bVel[k + 1];
    const vz = bVel[k + 2];
    const speed = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
    // 剛發射時尾跡不能長到砲口後方
    const travelled = Math.hypot(x - bOrigin[k], y - bOrigin[k + 1], z - bOrigin[k + 2]);
    const back = Math.min(bLength[i], travelled) / speed;
    const pixels = i < NB ? MIN_PIXELS.player : bKind[i] === 2 ? MIN_PIXELS.heavy : MIN_PIXELS.enemy;
    drawShot(
      x,
      y,
      z,
      x - vx * back,
      y - vy * back,
      z - vz * back,
      bWidth[i],
      bColor[k],
      bColor[k + 1],
      bColor[k + 2],
      bStyle[i],
      pixels,
    );
  }
  for (const { on, a, b, w, rgb } of beams)
    if (on) drawShot(b.x, b.y, b.z, a.x, a.y, a.z, w, rgb[0], rgb[1], rgb[2], STYLE.beam, 1.2);
  endShots();
}
