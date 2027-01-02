import * as THREE from 'three';
import { glowTex } from '../core/glow.js';
import { TAU, V3, scene } from '../core/scene.js';
import { BELT_R } from '../data/solarSystem.js';
import { bodies } from './planets.js';
import { timeU } from '../core/time.js';

/* ---------- obstacle fields ---------- */
export const rockGeo = new THREE.IcosahedronGeometry(1, 1);
(function () {
  const p = rockGeo.attributes.position,
    v = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = 0.78 + 0.5 * (Math.sin(v.x * 3.1 + v.y * 2.3) * Math.cos(v.z * 2.7 + v.x * 1.9) * 0.5 + 0.5);
    v.normalize().multiplyScalar(n);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  rockGeo.computeVertexNormals();
})();
export const dummy = new THREE.Object3D(),
  ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const SECTORS = 24;
const rockGeoFar = new THREE.IcosahedronGeometry(1, 0);
const sectorCenter = new V3();

/* 近處的扇區換成細緻模型；距離太遠的土星環碎石直接隱藏，由環面 shader 代表。 */
export function updateFieldDetail(f, cameraPosition, detailDistance, hideDistance) {
  for (const mesh of f.sectors) {
    sectorCenter.copy(mesh.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
    const distance = sectorCenter.distanceTo(cameraPosition) - mesh.boundingSphere.radius;
    mesh.visible = distance < hideDistance;
    mesh.geometry = distance < detailDistance ? rockGeo : rockGeoFar;
  }
}

export function makeField(N, gen, baseColor, rough) {
  const f = {
    N: N,
    lx: new Float32Array(N),
    ly: new Float32Array(N),
    lz: new Float32Array(N),
    lr: new Float32Array(N),
    alive: new Uint8Array(N),
    inv: new THREE.Matrix4(),
  };
  f.group = new THREE.Group();
  f.spin = new THREE.Group();
  f.group.add(f.spin);
  scene.add(f.group);
  // 依角度排序後切成數個扇區，鏡頭外的扇區整塊不畫，遠處的用低面數模型
  const rocks = Array.from({ length: N }, (_, i) => gen(i));
  rocks.sort((a, b) => Math.atan2(a[2], a[0]) - Math.atan2(b[2], b[0]));
  const perSector = Math.ceil(N / SECTORS);
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough, metalness: 0.05 });
  f.sectors = [];
  for (let start = 0; start < N; start += perSector) {
    const mesh = new THREE.InstancedMesh(rockGeoFar, material, Math.min(perSector, N - start));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    f.sectors.push(mesh);
    f.spin.add(mesh);
  }
  f.setRockMatrix = (i, matrix) => {
    const mesh = f.sectors[Math.floor(i / perSector)];
    mesh.setMatrixAt(i % perSector, matrix);
    mesh.instanceMatrix.needsUpdate = true;
  };
  const col = new THREE.Color();
  rocks.forEach((o, i) => {
    f.lx[i] = o[0];
    f.ly[i] = o[1];
    f.lz[i] = o[2];
    f.lr[i] = o[3];
    f.alive[i] = 1;
    dummy.position.set(o[0], o[1], o[2]);
    dummy.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    dummy.scale.set(
      o[3] * (0.8 + Math.random() * 0.5),
      o[3] * (0.7 + Math.random() * 0.5),
      o[3] * (0.8 + Math.random() * 0.5),
    );
    dummy.updateMatrix();
    f.setRockMatrix(i, dummy.matrix);
    baseColor(col, 0.55 + Math.random() * 0.45);
    f.sectors[Math.floor(i / perSector)].setColorAt(i % perSector, col);
  });
  for (const mesh of f.sectors) mesh.computeBoundingSphere();
  return f;
}
export let belt = null,
  rings = null;
export function fieldBuild(f) {
  const NBK = 360;
  f.nbk = NBK;
  f.bk = [];
  for (let k = 0; k < NBK; k++) f.bk.push([]);
  f.rmax = 0;
  for (let i = 0; i < f.N; i++) {
    const b = Math.floor(((Math.atan2(f.lz[i], f.lx[i]) + Math.PI) / (2 * Math.PI)) * NBK) % NBK;
    f.bk[b].push(i);
    if (f.lr[i] * 1.4 > f.rmax) f.rmax = f.lr[i] * 1.4;
  }
  f.cand = [];
}
export function fieldCands(f, x, z, r) {
  const rho = Math.sqrt(x * x + z * z) + 1,
    da = (r + f.rmax + 6) / rho;
  if (da > 1.2) return null;
  const NBK = f.nbk,
    a0 = Math.atan2(z, x) + Math.PI,
    c = (a0 / (2 * Math.PI)) * NBK,
    span = Math.ceil((da / (2 * Math.PI)) * NBK) + 1,
    out = f.cand;
  out.length = 0;
  for (let k = -span; k <= span; k++) {
    let bb = (Math.floor(c) + k) % NBK;
    if (bb < 0) bb += NBK;
    const L = f.bk[bb];
    for (let q = 0; q < L.length; q++) out.push(L[q]);
  }
  return out;
}
(function () {
  belt = makeField(
    8000,
    function () {
      const a = Math.random() * TAU,
        rr = BELT_R + (Math.random() + Math.random() - 1) * 420,
        y = (Math.random() + Math.random() - 1) * 70,
        u = Math.random();
      return [
        Math.cos(a) * rr,
        y,
        Math.sin(a) * rr,
        u < 0.74 ? 3.5 + Math.random() * 6 : u < 0.96 ? 9 + Math.random() * 9 : 18 + Math.random() * 12,
      ];
    },
    function (c, s) {
      const t = Math.random();
      if (t < 0.5) c.setRGB(0.52 * s, 0.46 * s, 0.4 * s);
      else if (t < 0.8) c.setRGB(0.4 * s, 0.4 * s, 0.43 * s);
      else c.setRGB(0.62 * s, 0.4 * s, 0.28 * s);
    },
    0.95,
  );
  fieldBuild(belt);
  const dg = new Float32Array(16000 * 3),
    dc = new Float32Array(16000 * 3);
  for (let di = 0; di < 16000; di++) {
    const da = Math.random() * TAU,
      dr = BELT_R + (Math.random() + Math.random() - 1) * 520,
      dh = 0.7 + Math.random() * 0.3;
    dg[di * 3] = Math.cos(da) * dr;
    dg[di * 3 + 1] = (Math.random() + Math.random() - 1) * 90;
    dg[di * 3 + 2] = Math.sin(da) * dr;
    dc[di * 3] = 0.8 * dh;
    dc[di * 3 + 1] = 0.72 * dh;
    dc[di * 3 + 2] = 0.6 * dh;
  }
  const dgeo = new THREE.BufferGeometry();
  dgeo.setAttribute('position', new THREE.BufferAttribute(dg, 3));
  dgeo.setAttribute('color', new THREE.BufferAttribute(dc, 3));
  const dust = new THREE.Points(
    dgeo,
    new THREE.PointsMaterial({
      map: glowTex([
        [0, 'rgba(255,255,255,1)'],
        [0.4, 'rgba(255,255,255,0.5)'],
        [1, 'rgba(255,255,255,0)'],
      ]),
      size: 3.2,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  dust.frustumCulled = false;
  belt.spin.add(dust);
  const sat = bodies.saturn,
    R = sat.R;
  function ringBand(r) {
    /* [density, shade] by radius in planet radii: C ring, B ring, Cassini gap, A ring, Encke gap, F ring */
    if (r < 1.52) return [0.45, 0.42];
    if (r < 1.95) return [1.0, 0.95];
    if (r < 2.03) return [0.05, 0.5];
    if (r < 2.2) return [0.8, 0.72];
    if (r < 2.225) return [0.05, 0.6];
    if (r < 2.3) return [0.7, 0.66];
    return [0.0, 0.5];
  }
  rings = makeField(
    9000,
    function () {
      let r,
        bd,
        tries = 0;
      do {
        r = 1.3 + Math.random() * 1.02;
        bd = ringBand(r);
        tries++;
      } while (Math.random() > bd[0] && tries < 30);
      if (tries >= 30) r = 1.7;
      const a = Math.random() * TAU,
        rr = R * r,
        thick = (Math.random() + Math.random() + Math.random() - 1.5) * 5,
        u = Math.random();
      return [
        Math.cos(a) * rr,
        thick,
        Math.sin(a) * rr,
        u < 0.88
          ? 0.55 + Math.random() * 1.0
          : u < 0.985
            ? 1.6 + Math.random() * 1.6
            : 3.4 + Math.random() * 2.4,
      ];
    },
    function (c, s) {
      c.setRGB(0.93 * s + 0.07, 0.86 * s + 0.06, 0.72 * s + 0.04);
    },
    0.7,
  );
  fieldBuild(rings);
  (function () {
    const geo = new THREE.RingGeometry(R * 1.24, R * 2.34, 256, 4);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uT: timeU, uR: { value: R } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      vertexShader:
        'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader:
        'uniform float uT; uniform float uR; varying vec3 vP; float h(float x){ return fract(sin(x * 127.1) * 43758.5453); } float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); } void main(){ float r = length(vP.xy) / uR, an = atan(vP.y, vP.x);' +
        ' float dens = r < 1.52 ? 0.30 : (r < 1.95 ? 0.80 : (r < 2.03 ? 0.04 : (r < 2.2 ? 0.55 : (r < 2.225 ? 0.03 : 0.42))));' +
        ' dens *= smoothstep(1.24, 1.30, r) * (1.0 - smoothstep(2.30, 2.34, r));' +
        ' float st = 0.55 + 0.45 * n1(r * 60.0) * n1(r * 17.0 + 3.0); float fine = 0.75 + 0.25 * sin(r * 340.0 + n1(r * 25.0) * 6.0);' +
        ' float wave = 0.88 + 0.12 * sin(r * 70.0 - an * 3.0 + uT * 0.6) * sin(an * 2.0 + uT * 0.15);' +
        ' vec3 cC = vec3(0.42, 0.36, 0.30), cB = vec3(1.0, 0.90, 0.72), cA = vec3(0.78, 0.70, 0.58); vec3 col = r < 1.52 ? cC : (r < 2.03 ? mix(cB, vec3(0.95, 0.80, 0.60), n1(r * 40.0)) : cA);' +
        ' float sp = pow(max(0.0, sin(an * 180.0 + r * 500.0 - uT * 1.5)), 40.0) * 0.5;' +
        ' gl_FragColor = vec4(col * (st * 0.8 + 0.35) * wave + sp, clamp(dens * st * fine * 1.05, 0.0, 0.95)); }',
    });
    const disc = new THREE.Mesh(geo, mat);
    disc.rotation.x = -Math.PI / 2;
    disc.renderOrder = 1;
    disc.frustumCulled = false;
    rings.group.add(disc);
    rings.disc = disc;
  })();
  rings.group.position.copy(sat.pos);
  rings.group.quaternion.copy(sat.tilt.quaternion);
})();
