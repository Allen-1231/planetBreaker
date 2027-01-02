/* 命中時跳出的傷害數字。連射時同一目標的傷害會累加在同一個數字上，
   否則每秒十幾個數字會疊成一團。 */
import { DPR, V3, camera } from '../core/scene.js';

const MERGE_SECONDS = 0.4; // 這段時間內再次命中就累加
const SHOW_SECONDS = 0.9;
const COLORS = { planet: '#dff3ff', weak: '#ffd24a', enemy: '#ffb38a' };

const entries = [];
const projected = new V3();

export function popDamage(target, point, amount, kind) {
  if (!(amount > 0)) return;
  let entry = entries.find((one) => one.target === target && one.age < MERGE_SECONDS && one.total < 9999);
  if (!entry) {
    entry = { target, point: new V3(), total: 0, kind, age: 0, rise: 0, bump: 0 };
    entries.push(entry);
    if (entries.length > 24) entries.shift();
  }
  entry.total += amount;
  entry.kind = kind;
  entry.age = 0;
  entry.bump = 1;
  entry.point.copy(point);
}

export const clearDamageNumbers = () => {
  entries.length = 0;
};

export function drawDamageNumbers(ctx, dt, scale) {
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    entry.age += dt;
    entry.bump *= Math.exp(-dt * 12);
    if (entry.age > SHOW_SECONDS) {
      entries.splice(i, 1);
      continue;
    }
    projected.copy(entry.point).project(camera);
    if (projected.z >= 1) continue;
    const fade = Math.min(1, (SHOW_SECONDS - entry.age) * 3);
    const size = (15 + Math.min(9, entry.total / 60) + entry.bump * 4) * scale * DPR;
    const rise = Math.max(0, entry.age - MERGE_SECONDS) * 40 * DPR;
    const x = (projected.x * 0.5 + 0.5) * ctx.canvas.width + 30 * scale * DPR;
    const y = (-projected.y * 0.5 + 0.5) * ctx.canvas.height - 22 * scale * DPR - rise;
    const text = String(Math.round(entry.total)) + (entry.kind === 'weak' ? '!' : '');
    ctx.globalAlpha = fade;
    ctx.font = `500 ${size}px IBM Plex Mono, monospace`;
    ctx.lineWidth = 3 * DPR;
    ctx.strokeStyle = 'rgba(2, 6, 14, 0.8)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = COLORS[entry.kind] || COLORS.planet;
    ctx.fillText(text, x, y);
  }
  ctx.globalAlpha = 1;
}
