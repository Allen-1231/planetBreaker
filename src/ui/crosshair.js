/* 準星。所有戰鬥當下需要的資訊都放在視線中心：
     中央     瞄準點，四條刻度會隨射擊張開
     右側弧   機炮熱度，刻度線以上是熾熱區
     左側弧   推進能量
     命中     打中目標時出現的 X，擊殺時變大變紅
   開鏡時中央改由狙擊鏡顯示，只留下弧線與裝填進度。 */
import { hotZone } from '../combat/weapons.js';
import { waves } from '../combat/attackField.js';
import { DPR, V3, camera } from '../core/scene.js';
import { state } from '../core/state.js';
import { ENERGY_MAX, FLIGHT, fwd, game } from '../game/session.js';
import { isScoped, touchMode } from '../input/input.js';

const COLORS = {
  idle: '#8fe9ff',
  lock: '#ff8a5a',
  hot: '#ffb04a',
  danger: '#ff4a3a',
  dim: 'rgba(255,255,255,0.16)',
};
const HIT_COLORS = { planet: '#ffffff', weak: '#ffd24a', enemy: '#ff9a5a', kill: '#ff3a2a', rock: '#9aa7b8' };
const ARC_HALF = 0.62; // 左右弧線的一半張角（弧度）

const projected = new V3();
let spread = 0;
let kill = 0;

function toScreen(ctx, point) {
  projected.copy(point).project(camera);
  if (projected.z >= 1) return null;
  return [(projected.x * 0.5 + 0.5) * ctx.canvas.width, (-projected.y * 0.5 + 0.5) * ctx.canvas.height];
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/* side 為 1 畫在右邊、-1 畫在左邊；都是由下往上填滿。 */
function gauge(ctx, x, y, radius, side, value, color, width) {
  const center = side > 0 ? 0 : Math.PI;
  const bottom = center + side * ARC_HALF;
  const stroke = (from, to, style, lineWidth) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.arc(x, y, radius, bottom - side * ARC_HALF * 2 * from, bottom - side * ARC_HALF * 2 * to, side > 0);
    ctx.stroke();
  };
  stroke(0, 1, COLORS.dim, width);
  if (value > 0.005) stroke(0, Math.min(1, value), color, width);
  return stroke;
}

function drawGauges(ctx, x, y, unit) {
  const radius = 46 * unit;
  const zone = hotZone();
  const hot = game.heat >= zone;
  const blink = game.overheat ? 0.55 + 0.45 * Math.sin(performance.now() / 55) : 1;
  ctx.globalAlpha = blink;
  const heatColor = game.overheat ? COLORS.danger : hot ? COLORS.hot : COLORS.idle;
  const stroke = gauge(ctx, x, y, radius, 1, game.heat, heatColor, 3.5 * unit);
  stroke(zone - 0.012, zone + 0.012, '#ffffff', 7 * unit);
  ctx.globalAlpha = 0.85;
  const low = game.energy < FLIGHT.dashCost;
  gauge(ctx, x, y, radius, -1, game.energy / ENERGY_MAX, low ? COLORS.danger : '#6fa8ff', 3.5 * unit);
  ctx.globalAlpha = 1;
}

function drawReticle(ctx, x, y, unit) {
  const color = game.overheat ? COLORS.danger : game.lock ? COLORS.lock : COLORS.idle;
  const gap = (8 + spread * 9) * unit;
  const length = 9 * unit;
  ctx.lineCap = 'round';
  // 先畫深色外框，亮背景（太陽、木星）前才看得清楚
  for (const [style, width] of [
    ['rgba(0,8,18,0.55)', 4.5 * unit],
    [color, 2 * unit],
  ]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      line(ctx, x + dx * gap, y + dy * gap, x + dx * (gap + length), y + dy * (gap + length));
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 1.9 * unit, 0, Math.PI * 2);
  ctx.fill();
  if (!game.lock) return;
  // 鎖定時外圍多一個緩慢旋轉的方框
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4 + game.t * 0.7);
  ctx.lineWidth = 1.6 * unit;
  ctx.strokeStyle = COLORS.lock;
  const half = 20 * unit;
  for (const [sx, sy] of [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(sx * half, sy * half * 0.5);
    ctx.lineTo(sx * half, sy * half);
    ctx.lineTo(sx * half * 0.5, sy * half);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHitMarker(ctx, x, y, unit) {
  if (state.crossHit <= 0 && kill <= 0) return;
  const isKill = kill > 0;
  const color = isKill ? HIT_COLORS.kill : HIT_COLORS[state.crossKind] || HIT_COLORS.planet;
  const inner = (isKill ? 11 + (1 - kill) * 10 : 11) * unit;
  const outer = inner + (isKill ? 14 : 8) * unit;
  ctx.globalAlpha = isKill ? Math.min(1, kill * 2) : Math.min(1, state.crossHit / 0.06);
  ctx.strokeStyle = color;
  ctx.lineWidth = (isKill ? 3.2 : 2.2) * unit;
  for (const [dx, dy] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ])
    line(ctx, x + dx * inner * 0.7, y + dy * inner * 0.7, x + dx * outer * 0.7, y + dy * outer * 0.7);
  ctx.globalAlpha = 1;
}

/* 子彈需要飛行時間。這個小圈標出鎖定目標在子彈抵達時的位置。 */
const lead = new V3();
function drawLeadMarker(ctx, unit) {
  const target = game.lock;
  if (!target || !target.v) return;
  lead.copy(target.p).addScaledVector(target.v, game.pos.distanceTo(target.p) / 4200);
  const at = toScreen(ctx, lead);
  if (!at) return;
  ctx.strokeStyle = COLORS.lock;
  ctx.lineWidth = 1.8 * unit;
  ctx.beginPath();
  ctx.arc(at[0], at[1], 6 * unit, 0, Math.PI * 2);
  ctx.stroke();
}

/* 球狀衝擊波逼近時，圓圈收到準星大小的瞬間就是側閃時機。 */
const SWIPE_AT = 0.26;
function drawWaveCue(ctx, x, y, unit) {
  let soonest = Infinity;
  for (const wave of waves) {
    if (wave.passed) continue;
    const gap = game.pos.distanceTo(wave.center) - wave.radius;
    soonest = Math.min(soonest, gap / wave.speed);
  }
  if (soonest > 1.4) return;
  const now = soonest < SWIPE_AT;
  ctx.strokeStyle = now ? '#ffffff' : '#ffd24a';
  ctx.globalAlpha = 0.95;
  ctx.lineWidth = (now ? 5 : 3) * unit;
  ctx.beginPath();
  ctx.arc(x, y, (62 + Math.max(0, soonest - SWIPE_AT) * 190) * unit, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = now ? '#ffffff' : '#ffd24a';
  ctx.font = `900 ${(now ? 30 : 20) * unit}px Noto Sans TC, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(now ? '側閃！' : touchMode ? '準備按側閃' : '準備：方向鍵＋Shift', x, y + 104 * unit);
  ctx.globalAlpha = 1;
}

export function drawCrosshair(ctx, dt, scale) {
  const unit = DPR * Math.max(0.8, scale);
  spread = Math.max(0, spread - dt * 7);
  spread = Math.max(spread, Math.max(game.recoil[0], game.recoil[1]) * 0.9);
  kill = Math.max(0, kill - dt * 2.4);
  if (state.crossKind === 'kill' && state.crossHit > 0) {
    kill = 1;
    state.crossKind = '';
  }
  const at = toScreen(ctx, lead.copy(game.pos).addScaledVector(fwd, 1400));
  if (!at) return;
  const [x, y] = at;
  ctx.lineCap = 'butt';
  drawGauges(ctx, x, y, isScoped() ? unit * 1.9 : unit);
  if (isScoped()) {
    // 磁軌砲裝填：外圈轉滿就能再開火
    ctx.strokeStyle = game.railReady >= 1 ? COLORS.idle : COLORS.hot;
    ctx.lineWidth = 3 * unit;
    ctx.beginPath();
    ctx.arc(x, y, 26 * unit, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * game.railReady);
    ctx.stroke();
  } else drawReticle(ctx, x, y, unit);
  drawLeadMarker(ctx, unit);
  drawHitMarker(ctx, x, y, unit);
  drawWaveCue(ctx, x, y, unit);
}
