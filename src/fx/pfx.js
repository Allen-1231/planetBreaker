import * as THREE from 'three';
import { TAU, V3, scene } from '../core/scene.js';
import { glowTex } from '../core/glow.js';

/* 守衛與 Boss 用的網格特效：放大、旋轉、淡出的幾何圖形。
   面向鏡頭的光效請用 flares.js；行星爆炸在 planetBreak.js。 */
export const pfxGeo = {
  ring: new THREE.RingGeometry(0.94, 1, 96),
  annulus: new THREE.RingGeometry(1.25, 2.3, 96),
  sph: new THREE.SphereGeometry(1, 24, 16),
  ico1: new THREE.IcosahedronGeometry(1, 1),
  ico2: new THREE.IcosahedronGeometry(1, 2),
  octa: new THREE.OctahedronGeometry(1, 0),
  dodeca: new THREE.DodecahedronGeometry(1, 0),
  tetra: new THREE.TetrahedronGeometry(1, 0),
};
export const pfxGlowTex = glowTex([
  [0, 'rgba(255,255,255,1)'],
  [0.3, 'rgba(255,255,255,0.45)'],
  [1, 'rgba(255,255,255,0)'],
]);
export const pfxList = [],
  pfxZ = new V3(0, 0, 1);
export function pfx(o) {
  let m;
  if (o.sprite)
    m = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: pfxGlowTex,
        color: o.col,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
  else if (o.lines)
    m = new THREE.LineSegments(
      o.geoObj,
      new THREE.LineBasicMaterial({
        color: o.col,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
  else
    m = new THREE.Mesh(
      pfxGeo[o.geo],
      new THREE.MeshBasicMaterial({
        color: o.col,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        wireframe: !!o.wire,
      }),
    );
  m.position.copy(o.pos);
  if (o.q) m.quaternion.copy(o.q);
  m.scale.setScalar(Math.max(0.001, o.s0));
  m.visible = false;
  m.frustumCulled = false;
  m.renderOrder = 6;
  scene.add(m);
  o.m = m;
  o.t = 0;
  pfxList.push(o);
  return o;
}
export function pfxFree(o) {
  scene.remove(o.m);
  if (o.m.material) o.m.material.dispose();
  if (o.geoObj) o.geoObj.dispose();
}
export function clearPfx() {
  for (let i = pfxList.length - 1; i >= 0; i--) pfxFree(pfxList[i]);
  pfxList.length = 0;
}
export function updatePfx(dt) {
  for (let i = pfxList.length - 1; i >= 0; i--) {
    const o = pfxList[i];
    o.t += dt;
    const tt = o.t - (o.delay || 0);
    if (tt < 0) continue;
    const u = tt / o.dur;
    if (u >= 1) {
      pfxFree(o);
      pfxList.splice(i, 1);
      continue;
    }
    const m = o.m;
    m.visible = true;
    const e = o.ease === 'in' ? u * u : o.ease === 'lin' ? u : 1 - Math.pow(1 - u, 2.2),
      s = o.s0 + (o.s1 - o.s0) * e;
    if (o.sy) m.scale.set(s, s * o.sy, s);
    else m.scale.setScalar(Math.max(0.001, s));
    if (o.vel) m.position.addScaledVector(o.vel, dt);
    if (o.rz) m.rotateZ(o.rz * dt);
    if (o.spin) {
      m.rotation.x += o.spin[0] * dt;
      m.rotation.y += o.spin[1] * dt;
      m.rotation.z += o.spin[2] * dt;
    }
    const fi = o.fin ? Math.min(1, tt / o.fin) : 1,
      fl = o.flick ? 0.65 + 0.35 * Math.sin(o.t * o.flick) : 1;
    m.material.opacity = o.op * fi * fl * Math.pow(1 - u, o.k === undefined ? 1.3 : o.k);
    if (o.upd) o.upd(o, u, dt);
  }
}
export function pfxSpikes(n, inner, jit) {
  const arr = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU,
      e = Math.random() * 2 - 1,
      kk = Math.sqrt(1 - e * e),
      dx = Math.cos(a) * kk,
      dz = Math.sin(a) * kk,
      l = inner + Math.random() * jit;
    arr.push(dx * inner, e * inner, dz * inner, dx * l, e * l, dz * l);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arr), 3));
  return g;
}
