import * as THREE from 'three';
import { scene } from '../core/scene.js';
import { glowTex } from '../core/glow.js';

/* shock rings + fireballs */
export const ringTex = glowTex([
  [0, 'rgba(255,255,255,0)'],
  [0.82, 'rgba(255,255,255,0)'],
  [0.93, 'rgba(255,255,255,1)'],
  [1, 'rgba(255,255,255,0)'],
]);
export const fbTex = glowTex([
  [0, 'rgba(255,255,230,1)'],
  [0.25, 'rgba(255,200,110,0.85)'],
  [0.6, 'rgba(255,110,40,0.35)'],
  [1, 'rgba(255,60,20,0)'],
]);
export const rings3 = [],
  fireballs = [];
for (let ri = 0; ri < 8; ri++) {
  const rm = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: ringTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    }),
  );
  rm.visible = false;
  scene.add(rm);
  rings3.push({ s: rm, t: 1, dur: 1, size: 1 });
}
for (let fi = 0; fi < 6; fi++) {
  const fs = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: fbTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  fs.visible = false;
  scene.add(fs);
  fireballs.push({ s: fs, t: 1, dur: 1, size: 1 });
}
export let ringN = 0,
  fbN = 0;
export function ring(p, size, color, dur) {
  const r = rings3[ringN];
  ringN = (ringN + 1) % rings3.length;
  r.t = 0;
  r.size = size;
  r.dur = dur;
  r.s.position.copy(p);
  r.s.material.color.setHex(color);
  r.s.visible = true;
}
export function fireball(p, size, dur) {
  const f = fireballs[fbN];
  fbN = (fbN + 1) % fireballs.length;
  f.t = 0;
  f.size = size;
  f.dur = dur;
  f.s.position.copy(p);
  f.s.visible = true;
}
export function updateFx(dt) {
  rings3.forEach(function (r) {
    if (!r.s.visible) return;
    r.t += dt / r.dur;
    if (r.t >= 1) {
      r.s.visible = false;
      return;
    }
    const e = 1 - Math.pow(1 - r.t, 2.4);
    r.s.scale.setScalar(Math.max(0.01, r.size * (0.05 + e)));
    r.s.material.opacity = (1 - r.t) * 0.9;
  });
  fireballs.forEach(function (f) {
    if (!f.s.visible) return;
    f.t += dt / f.dur;
    if (f.t >= 1) {
      f.s.visible = false;
      return;
    }
    const e = 1 - Math.pow(1 - f.t, 2);
    f.s.scale.setScalar(Math.max(0.01, f.size * (0.2 + 0.8 * e)));
    f.s.material.opacity = Math.min(1, (1 - f.t) * 1.6);
  });
}
