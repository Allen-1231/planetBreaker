import * as THREE from 'three';
import { V3 } from '../core/scene.js';
import { POWER } from '../data/upgrades.js';
import { game } from './session.js';

/* ---------- combo / score ---------- */
export function comboMult() {
  return Math.min(5, 1 + Math.floor(game.combo / 4));
}
export function award(key, base) {
  const m = comboMult();
  game[key] += base * m;
}
/* 連擊多久沒延續就中斷。 */
export const comboSeconds = () => 4.2 + POWER.frenzySeconds * game.up.frenzy;
export function bump(n) {
  game.combo += n;
  game.comboT = comboSeconds();
  if (game.combo > game.maxCombo) game.maxCombo = game.combo;
}
export function clampN(v, a, b) {
  return v < a ? a : v > b ? b : v;
}
export function segDist(p, a, b) {
  const abx = b.x - a.x,
    aby = b.y - a.y,
    abz = b.z - a.z,
    l2 = abx * abx + aby * aby + abz * abz || 1;
  const t = clampN(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / l2, 0, 1),
    dx = a.x + abx * t - p.x,
    dy = a.y + aby * t - p.y,
    dz = a.z + abz * t - p.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
export const tmpD = new V3(),
  tmpE = new V3(),
  shipE = new THREE.Euler(0, 0, 0, 'YXZ');
