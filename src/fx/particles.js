import * as THREE from 'three';
import { TAU, scene } from '../core/scene.js';
import { NL, lineBase, lineGeo } from '../world/orbs.js';

export const lineMat = new THREE.LineBasicMaterial({
  color: 0xbfe6ff,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
export const lines = new THREE.LineSegments(lineGeo, lineMat);
lines.frustumCulled = false;
scene.add(lines);
export const LB = 220;
for (let li = 0; li < NL; li++) {
  lineBase[li * 3] = (Math.random() * 2 - 1) * LB;
  lineBase[li * 3 + 1] = (Math.random() * 2 - 1) * LB;
  lineBase[li * 3 + 2] = (Math.random() * 2 - 1) * LB;
}
export const PN = 700,
  pPos = new Float32Array(PN * 3),
  pCol = new Float32Array(PN * 4),
  pSize = new Float32Array(PN);
export let pVel = new Float32Array(PN * 3),
  pLife = new Float32Array(PN),
  pMax = new Float32Array(PN),
  pBase = new Float32Array(PN * 3),
  pNext = 0;
export const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('aCol', new THREE.BufferAttribute(pCol, 4));
pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
export const pMat = new THREE.ShaderMaterial({
  uniforms: { uScale: { value: 600 } },
  vertexShader:
    'attribute vec4 aCol; attribute float aSize; uniform float uScale; varying vec4 vC; void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(aSize * uScale / -mv.z, 1.0, 120.0); gl_Position = projectionMatrix * mv; }',
  fragmentShader:
    'varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float a = pow(1.0 - d, 1.6); gl_FragColor = vec4(vC.rgb * a * vC.a, a * vC.a); }',
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
export const pPts = new THREE.Points(pGeo, pMat);
pPts.frustumCulled = false;
scene.add(pPts);
export function emit(x, y, z, vx, vy, vz, life, size, r, g, b) {
  const i = pNext;
  pNext = (pNext + 1) % PN;
  pPos[i * 3] = x;
  pPos[i * 3 + 1] = y;
  pPos[i * 3 + 2] = z;
  pVel[i * 3] = vx;
  pVel[i * 3 + 1] = vy;
  pVel[i * 3 + 2] = vz;
  pLife[i] = life;
  pMax[i] = life;
  pSize[i] = size;
  pBase[i * 3] = r;
  pBase[i * 3 + 1] = g;
  pBase[i * 3 + 2] = b;
}
export function updateParticles(dt) {
  for (let i = 0; i < PN; i++) {
    if (pLife[i] <= 0) {
      pCol[i * 4 + 3] = 0;
      continue;
    }
    pLife[i] -= dt;
    const k = Math.max(0, pLife[i] / pMax[i]);
    pPos[i * 3] += pVel[i * 3] * dt;
    pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt;
    pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
    pCol[i * 4] = pBase[i * 3];
    pCol[i * 4 + 1] = pBase[i * 3 + 1];
    pCol[i * 4 + 2] = pBase[i * 3 + 2];
    pCol[i * 4 + 3] = k;
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.aCol.needsUpdate = true;
  pGeo.attributes.aSize.needsUpdate = true;
}
export function burst(p, n, speed, size, r, g, b, life) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU,
      e = (Math.random() - 0.5) * 2,
      s = speed * (0.3 + Math.random() * 0.9),
      k = Math.sqrt(1 - e * e);
    emit(
      p.x,
      p.y,
      p.z,
      Math.cos(a) * k * s,
      e * s,
      Math.sin(a) * k * s,
      (life || 0.8) * (0.6 + Math.random() * 0.6),
      size * (0.6 + Math.random() * 0.8),
      r,
      g,
      b,
    );
  }
}
