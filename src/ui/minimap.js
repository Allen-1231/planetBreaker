import { $, DPR, TAU } from '../core/scene.js';
import { ORBITS, ORDER, PLANETS } from '../data/solarSystem.js';
import { bodies } from '../world/planets.js';
import { game, mode } from '../game/session.js';
import { enemies } from '../combat/enemies.js';
import { boss } from '../combat/sunBoss.js';

export const miniCv = $('mini'),
  mctx = miniCv.getContext('2d');
export const MX0 = -15500,
  MX1 = 15500,
  MZ0 = -15500,
  MZ1 = 15500;
export function drawMini() {
  const s = miniCv.width,
    c = s / 2,
    sc = (s - 12 * DPR) / Math.max(MX1 - MX0, MZ1 - MZ0),
    cx = (MX0 + MX1) / 2,
    cz = (MZ0 + MZ1) / 2;
  function P(x, z) {
    return [c + (x - cx) * sc, c + (z - cz) * sc];
  }
  mctx.clearRect(0, 0, s, s);
  const o = P(0, 0);
  mctx.strokeStyle = 'rgba(143,180,232,0.12)';
  mctx.lineWidth = 1;
  ORDER.forEach(function (id) {
    const xz = ORBITS[id].xz;
    mctx.beginPath();
    for (let k = 0; k < xz.length; k += 2) {
      const q = P(xz[k], xz[k + 1]);
      if (k) mctx.lineTo(q[0], q[1]);
      else mctx.moveTo(q[0], q[1]);
    }
    mctx.stroke();
  });
  mctx.fillStyle = '#ffc766';
  mctx.beginPath();
  mctx.arc(o[0], o[1], 3.5 * DPR, 0, TAU);
  mctx.fill();
  ORDER.forEach(function (id) {
    const B = bodies[id],
      p = P(B.pos.x, B.pos.z),
      r = (2 + Math.log(B.R) * 0.5) * DPR,
      tg = game && game.tgt === B && mode !== 'menu';
    if (B.state === 'dead') {
      mctx.strokeStyle = 'rgba(160,170,190,0.5)';
      mctx.lineWidth = 1;
      mctx.beginPath();
      mctx.arc(p[0], p[1], r, 0, TAU);
      mctx.stroke();
      return;
    }
    mctx.fillStyle = PLANETS[id].col;
    mctx.beginPath();
    mctx.arc(p[0], p[1], r, 0, TAU);
    mctx.fill();
    if (tg) {
      mctx.strokeStyle = '#fff';
      mctx.lineWidth = 1.3 * DPR;
      mctx.beginPath();
      mctx.arc(p[0], p[1], r + 2.5 * DPR, 0, TAU);
      mctx.stroke();
    }
    if (B.hp < B.maxHp) {
      mctx.strokeStyle = '#ff6a4a';
      mctx.lineWidth = 1.5 * DPR;
      mctx.beginPath();
      mctx.arc(p[0], p[1], r + 1.2 * DPR, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - B.hp / B.maxHp));
      mctx.stroke();
    }
  });
  if (game && mode !== 'menu') {
    mctx.fillStyle = '#ff5a4d';
    enemies.forEach(function (d) {
      if (!d.alive) return;
      const p = P(d.pos.x, d.pos.z),
        z = (d.type === 'dread' ? 5.5 : d.ship ? 3.6 : d.type === 'shuttle' ? 2.4 : 1.8) * DPR;
      mctx.globalAlpha = d.awake ? 1 : 0.55;
      mctx.fillRect(p[0] - z / 2, p[1] - z / 2, z, z);
    });
    mctx.globalAlpha = 1;
  }
  if (boss.alive && game && mode !== 'menu') {
    const bp = P(boss.pos.x, boss.pos.z);
    mctx.fillStyle = '#ff8a30';
    mctx.beginPath();
    mctx.arc(bp[0], bp[1], 4 * DPR, 0, TAU);
    mctx.fill();
  }
  const pos = game && mode !== 'menu' ? game.pos : bodies.earth.pos,
    yaw = game ? game.yaw : 0,
    sp = P(pos.x, pos.z);
  mctx.save();
  mctx.translate(sp[0], sp[1]);
  mctx.rotate(-yaw + Math.PI);
  mctx.fillStyle = '#fff';
  mctx.shadowColor = '#7fe3ff';
  mctx.shadowBlur = 6 * DPR;
  mctx.beginPath();
  mctx.moveTo(0, 5 * DPR);
  mctx.lineTo(3.4 * DPR, -3.5 * DPR);
  mctx.lineTo(0, -1.5 * DPR);
  mctx.lineTo(-3.4 * DPR, -3.5 * DPR);
  mctx.closePath();
  mctx.fill();
  mctx.restore();
}
