/* 舊有程式使用的簡短介面：ring 是衝擊波，fireball 是火球。實際繪製都在 flares.js。 */
import * as THREE from 'three';
import { advanceFxTime } from './clock.js';
import { flare, syncFlares } from './flares.js';

const color = new THREE.Color();

export function ring(position, size, hex, seconds) {
  color.setHex(hex, THREE.LinearSRGBColorSpace);
  flare('ring', position, color.toArray(), size * 0.05, size, seconds);
}

export function fireball(position, size, seconds) {
  flare('glow', position, [1, 0.7, 0.35], size * 0.5, size * 1.5, seconds * 0.45);
  flare('fire', position, [1, 0.48, 0.16], size * 0.35, size * 1.25, seconds * 1.35);
}

export function updateFx(dt) {
  advanceFxTime(dt);
  syncFlares();
}
