import * as THREE from 'three';
import { DPR, V3, camera, scene } from '../core/scene.js';

/* ---------- weapon & effect systems ---------- */
export const NB = 720,
  NE = 320,
  NBUL = NB + NE,
  NBEAM = 8,
  NRIB = NBUL + NBEAM,
  UPV = new V3(0, 1, 0);
export const bulletAlive = new Uint8Array(NBUL),
  bPos = new Float32Array(NBUL * 3),
  bVel = new Float32Array(NBUL * 3),
  bLife = new Float32Array(NBUL),
  bOrg = new Float32Array(NBUL * 3);
export const bPierce = new Uint8Array(NBUL),
  bHome = new Uint8Array(NBUL),
  bChill = new Uint8Array(NBUL), // 命中後會凍結推進器
  bDamage = new Float32Array(NBUL), // 0 代表用該種子彈的預設傷害
  bKind = new Uint8Array(NBUL),
  bLen = new Float32Array(NBUL),
  bW = new Float32Array(NBUL),
  bCol = new Float32Array(NBUL * 3);
export const bulPos = new Float32Array(NBUL * 3),
  bulCol = new Float32Array(NBUL * 3),
  bulSize = new Float32Array(NBUL);
export const bulGeo = new THREE.BufferGeometry();
bulGeo.setAttribute('position', new THREE.BufferAttribute(bulPos, 3));
bulGeo.setAttribute('aCol', new THREE.BufferAttribute(bulCol, 3));
bulGeo.setAttribute('aSize', new THREE.BufferAttribute(bulSize, 1));
export const bulPts = new THREE.Points(
  bulGeo,
  new THREE.ShaderMaterial({
    uniforms: { uPx: { value: DPR } },
    vertexShader:
      'attribute vec3 aCol; attribute float aSize; uniform float uPx; varying vec3 vC; void main(){ vC = aCol; gl_PointSize = aSize * uPx; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float a = pow(1.0 - d, 1.4); gl_FragColor = vec4(mix(vC, vec3(1.0), 0.55) * a, a); }',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }),
);
bulPts.frustumCulled = false;
scene.add(bulPts);
/* stretched energy-bolt ribbons (bullets + beams share one mesh) */
export const ribPos = new Float32Array(NRIB * 12),
  ribUv = new Float32Array(NRIB * 8),
  ribCol = new Float32Array(NRIB * 12),
  ribIdx = new Uint16Array(NRIB * 6);
(function () {
  for (let i = 0; i < NRIB; i++) {
    const o = i * 4;
    ribUv.set([0, -1, 0, 1, 1, -1, 1, 1], i * 8);
    ribIdx.set([o, o + 1, o + 2, o + 1, o + 3, o + 2], i * 6);
    for (let k = 0; k < 4; k++) ribPos[i * 12 + k * 3 + 1] = -1e7;
  }
})();
export const ribGeo = new THREE.BufferGeometry();
ribGeo.setAttribute('position', new THREE.BufferAttribute(ribPos, 3));
ribGeo.setAttribute('uv', new THREE.BufferAttribute(ribUv, 2));
ribGeo.setAttribute('aC', new THREE.BufferAttribute(ribCol, 3));
ribGeo.setIndex(new THREE.BufferAttribute(ribIdx, 1));
export const ribMesh = new THREE.Mesh(
  ribGeo,
  new THREE.ShaderMaterial({
    vertexShader:
      'attribute vec3 aC; varying vec2 vUv; varying vec3 vC; void main(){ vUv = uv; vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'varying vec2 vUv; varying vec3 vC; void main(){ float v = vUv.y, u = vUv.x; float along = smoothstep(0.0, 0.8, u) * (1.0 - smoothstep(0.9, 1.0, u)); float core = exp(-v * v * 18.0); float glow = exp(-v * v * 3.4) * 0.6; vec3 c = vC * glow + vec3(1.0) * core * 0.95 + vC * core * 0.35; gl_FragColor = vec4(c * along, 1.0); }',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  }),
);
ribMesh.frustumCulled = false;
scene.add(ribMesh);
export const beams = [];
for (let bmI = 0; bmI < NBEAM; bmI++)
  beams.push({ on: false, a: new V3(), b: new V3(), w: 1, r: 1, g: 1, bl: 1, k: 1 });
export function setBeam(i, a, b, w, r, g, bl, k) {
  const m = beams[i];
  m.on = true;
  m.a.copy(a);
  m.b.copy(b);
  m.w = w;
  m.r = r;
  m.g = g;
  m.bl = bl;
  m.k = k;
}
export function clearBeam(i) {
  beams[i].on = false;
}
export const rq = new V3(),
  rd = new V3(),
  rs = new V3();
export function hideRib(slot) {
  const o = slot * 12;
  for (let k = 0; k < 4; k++) ribPos[o + k * 3 + 1] = -1e7;
}
export function writeRib(slot, hx, hy, hz, tx, ty, tz, hwMin, hwMax, r, g, b, kk) {
  rd.set(hx - tx, hy - ty, hz - tz);
  const L = rd.length();
  if (L < 1e-3) {
    hideRib(slot);
    return;
  }
  rd.multiplyScalar(1 / L);
  const mx = (hx + tx) * 0.5,
    my = (hy + ty) * 0.5,
    mz = (hz + tz) * 0.5;
  rq.set(camera.position.x - mx, camera.position.y - my, camera.position.z - mz);
  let dist = rq.length(),
    hw = Math.max(dist * 0.002 * (kk || 1), Math.min(dist * 0.0036 * (kk || 1), hwMax));
  if (hwMin > hw) hw = hwMin;
  rs.crossVectors(rd, rq);
  let sl = rs.length();
  if (sl < 1e-3) {
    rs.crossVectors(rd, UPV);
    sl = rs.length() || 1;
  }
  rs.multiplyScalar(hw / sl);
  const o = slot * 12;
  ribPos[o] = tx - rs.x;
  ribPos[o + 1] = ty - rs.y;
  ribPos[o + 2] = tz - rs.z;
  ribPos[o + 3] = tx + rs.x;
  ribPos[o + 4] = ty + rs.y;
  ribPos[o + 5] = tz + rs.z;
  ribPos[o + 6] = hx - rs.x;
  ribPos[o + 7] = hy - rs.y;
  ribPos[o + 8] = hz - rs.z;
  ribPos[o + 9] = hx + rs.x;
  ribPos[o + 10] = hy + rs.y;
  ribPos[o + 11] = hz + rs.z;
  for (let k = 0; k < 4; k++) {
    ribCol[o + k * 3] = r;
    ribCol[o + k * 3 + 1] = g;
    ribCol[o + k * 3 + 2] = b;
  }
}
export function spawnBullet(isPlayer, p, v, life, o) {
  o = o || {};
  const s = isPlayer ? 0 : NB,
    e = isPlayer ? NB : NBUL;
  let fi = -1,
    oldL = 1e9;
  for (let i = s; i < e; i++) {
    if (!bulletAlive[i]) {
      fi = i;
      break;
    }
    if (isPlayer && bLife[i] < oldL) {
      oldL = bLife[i];
      fi = i;
    }
  }
  if (fi >= 0) {
    const i = fi;
    bulletAlive[i] = 1;
    bPos[i * 3] = p.x;
    bPos[i * 3 + 1] = p.y;
    bPos[i * 3 + 2] = p.z;
    bOrg[i * 3] = p.x;
    bOrg[i * 3 + 1] = p.y;
    bOrg[i * 3 + 2] = p.z;
    bVel[i * 3] = v.x;
    bVel[i * 3 + 1] = v.y;
    bVel[i * 3 + 2] = v.z;
    bLife[i] = life;
    bKind[i] = o.kind || 0;
    bPierce[i] = o.pierce || 0;
    bHome[i] = o.home || 0;
    bChill[i] = o.chill || 0;
    bDamage[i] = o.dmg || 0;
    bLen[i] = o.len || (isPlayer ? 40 : 36);
    bW[i] = o.w || (isPlayer ? 22 : 1.5);
    const c = o.col || (isPlayer ? [0.3, 0.85, 1.0] : [1.0, 0.32, 0.16]);
    bCol[i * 3] = c[0];
    bCol[i * 3 + 1] = c[1];
    bCol[i * 3 + 2] = c[2];
    bulCol[i * 3] = c[0];
    bulCol[i * 3 + 1] = c[1];
    bulCol[i * 3 + 2] = c[2];
    return i;
  }
  return -1;
}
export function syncBullets() {
  for (let i = 0; i < NBUL; i++) {
    if (!bulletAlive[i]) {
      bulSize[i] = 0;
      bulPos[i * 3 + 1] = -1e7;
      hideRib(i);
      continue;
    }
    const x = bPos[i * 3],
      y = bPos[i * 3 + 1],
      z = bPos[i * 3 + 2];
    bulPos[i * 3] = x;
    bulPos[i * 3 + 1] = y;
    bulPos[i * 3 + 2] = z;
    bulSize[i] = i < NB ? 15 : bKind[i] === 2 ? 56 : bKind[i] === 1 ? 11 : 14;
    const vx = bVel[i * 3],
      vy = bVel[i * 3 + 1],
      vz = bVel[i * 3 + 2],
      sp = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
    const ox = x - bOrg[i * 3],
      oy = y - bOrg[i * 3 + 1],
      oz = z - bOrg[i * 3 + 2],
      od = Math.sqrt(ox * ox + oy * oy + oz * oz),
      L = Math.min(bLen[i], od);
    writeRib(
      i,
      x,
      y,
      z,
      x - (vx / sp) * L,
      y - (vy / sp) * L,
      z - (vz / sp) * L,
      0,
      bW[i],
      bCol[i * 3],
      bCol[i * 3 + 1],
      bCol[i * 3 + 2],
      i < NB ? 5.5 : 1,
    );
  }
  for (let q = 0; q < NBEAM; q++) {
    const m = beams[q];
    if (!m.on) {
      hideRib(NBUL + q);
      continue;
    }
    writeRib(NBUL + q, m.b.x, m.b.y, m.b.z, m.a.x, m.a.y, m.a.z, 0, m.w, m.r * m.k, m.g * m.k, m.bl * m.k);
  }
  bulGeo.attributes.position.needsUpdate = true;
  bulGeo.attributes.aSize.needsUpdate = true;
  bulGeo.attributes.aCol.needsUpdate = true;
  ribGeo.attributes.position.needsUpdate = true;
  ribGeo.attributes.aC.needsUpdate = true;
}
