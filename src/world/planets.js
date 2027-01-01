import * as THREE from 'three';
import { V3, scene } from '../core/scene.js';
import { textures } from '../core/textures.js';
import { ORDER, PLANETS, PLANET_LOOK, orbitPos } from '../data/solarSystem.js';
import { timeU } from '../core/time.js';

/* ---------- shaders ---------- */
export const PLANET_VS = [
  'varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vNo; varying vec3 vW; varying vec3 vObj;',
  'void main(){ vUv = uv; vObj = position; vec3 n = normalize(normal); vec3 e = normalize(cross(vec3(0.,1.,0.), n)); vec3 no = cross(n, e);',
  '  mat3 m = mat3(modelMatrix); vN = normalize(m * n); vE = normalize(m * e); vNo = normalize(m * no);',
  '  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
].join('\n');
export const PLANET_FS = [
  'uniform sampler2D map, bumpMap, ringMap, nightMap, cloudMap;',
  'uniform float useBump, bumpK, rimK, ringOn, ringIn, ringOut, amb, earthOn, detailK, stretch, flow, time, pr, dmg, flash;',
  'uniform vec2 bumpTexel; uniform vec3 sunDir, rimColor, ringN, pc;',
  'varying vec2 vUv; varying vec3 vN; varying vec3 vE; varying vec3 vNo; varying vec3 vW; varying vec3 vObj;',
  'float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
  'float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);',
  '  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),',
  '             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }',
  'float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(p); p *= 2.03; a *= 0.5; } return s; }',
  '#define SCARS 12',
  'uniform vec4 scars[SCARS]; uniform float scarSize[SCARS]; uniform float charge; uniform vec3 chargeColor;',
  'void main(){',
  '  vec3 N = normalize(vN); vec3 Nb = N;',
  '  vec2 uvv = vUv + vec2(flow * time * (1.0 - 0.6 * abs(vUv.y - 0.5) * 2.0), 0.0);',
  '  if (useBump > 0.5) {',
  '    float hx = texture2D(bumpMap, vUv + vec2(bumpTexel.x,0.)).r - texture2D(bumpMap, vUv - vec2(bumpTexel.x,0.)).r;',
  '    float hy = texture2D(bumpMap, vUv + vec2(0.,bumpTexel.y)).r - texture2D(bumpMap, vUv - vec2(0.,bumpTexel.y)).r;',
  '    Nb = normalize(N - bumpK * (hx * normalize(vE) + hy * normalize(vNo))); }',
  '  vec3 V = normalize(cameraPosition - vW); float cd = length(cameraPosition - vW);',
  '  float ndl = dot(N, sunDir); float soft = smoothstep(-0.07, 0.24, ndl);',
  '  vec3 c = texture2D(map, uvv).rgb;',
  '  float near = clamp(1.0 - cd / (pr * 3.5), 0.0, 1.0);',
  '  vec3 pn = normalize(vObj); vec3 q = vec3(pn.x, pn.y * stretch, pn.z);',
  '  float d1 = fbm(q * 14.0 + 3.1), d2 = 0.5, d3 = 0.5; if (near > 0.0) { d2 = fbm(q * 55.0 + 7.7); d3 = vn(q * 220.0); }',
  '  float dn = d1 * 0.55 + d2 * 0.33 + d3 * 0.12;',
  '  c *= 1.0 + (dn - 0.5) * detailK * (0.4 + 1.2 * near);',
  '  float cl = 0.0;',
  '  if (earthOn > 0.5) { cl = texture2D(cloudMap, vUv + vec2(time * 0.00012, 0.0)).r; cl = clamp(cl * 1.1 + (d2 - 0.5) * 0.25 * near, 0.0, 1.0); c = mix(c, vec3(1.0), cl * 0.82); }',
  '  float l = clamp(dot(Nb, sunDir), 0.0, 1.0); float shade = 1.0;',
  '  if (ringOn > 0.5) { float dn2 = dot(sunDir, ringN);',
  '    if (abs(dn2) > 0.001) { float t = dot(pc - vW, ringN) / dn2;',
  '      if (t > 0.0) { vec3 hit = vW + sunDir * t; float rr = length(hit - pc); float u = (rr - ringIn) / (ringOut - ringIn);',
  '        if (u > 0.0 && u < 1.0) shade = 1.0 - texture2D(ringMap, vec2(u, 0.5)).a * 0.88; } } }',
  '  vec3 col = c * (amb + 1.15 * pow(l, 0.78) * soft * shade);',
  '  if (earthOn > 0.5) { vec3 nc = texture2D(nightMap, vUv).rgb; col += nc * vec3(1.0, 0.85, 0.55) * smoothstep(0.08, -0.18, ndl) * 1.5 * (1.0 - cl * 0.85); }',
  '  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);',
  '  col += rimColor * fres * (0.08 + 0.92 * clamp(ndl + 0.35, 0.0, 1.0)) * rimK;',
  '  if (dmg > 0.02) { float ridge = abs(fbm(q * 7.0 + 11.0) - 0.5); float ck = smoothstep(0.012 + dmg * 0.08, 0.0, ridge) * smoothstep(0.02, 0.22, dmg); col += vec3(1.0, 0.42, 0.08) * ck * (0.6 + 2.0 * dmg); col *= 1.0 - 0.25 * dmg; }',
  // 彈著點：外圈焦黑，中心的熔岩會隨時間冷卻（scars.w 是溫度）
  '  float burnt = 0.0, molten = 0.0;',
  '  for (int i = 0; i < SCARS; i++) { if (scarSize[i] <= 0.0) continue; float sd = distance(pn, scars[i].xyz) / scarSize[i] + (d1 - 0.5) * 0.9; burnt = max(burnt, 1.0 - smoothstep(0.55, 1.15, sd)); molten = max(molten, (1.0 - smoothstep(0.1, 0.7, sd)) * scars[i].w); }',
  '  col *= 1.0 - 0.78 * burnt; col += vec3(1.5, 0.5, 0.12) * molten * (0.7 + 0.6 * d1);',
  // 蓄力攻擊：能量沿著裂紋湧出，輪廓同時發亮
  '  if (charge > 0.0) { col *= 1.0 - 0.62 * charge; float vein = smoothstep(0.10, 0.0, abs(fbm(q * 4.0 + time * 0.25) - 0.5)); col += chargeColor * charge * (vein * (0.9 + 0.5 * sin(time * 14.0)) + fres * 1.1 + 0.05); }',
  '  col += vec3(1.0, 0.7, 0.4) * flash * (0.25 + 0.75 * fres);',
  '  gl_FragColor = vec4(col, 1.0); }',
].join('\n');
export const ATMO_VS =
  'varying vec3 vNw; varying vec3 vWp; void main(){ vNw = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vWp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
export const ATMO_FS = [
  'uniform vec3 sunDir, color; uniform float k; varying vec3 vNw; varying vec3 vWp;',
  'void main(){ vec3 V = normalize(cameraPosition - vWp); vec3 n = normalize(vNw);',
  '  float i = pow(clamp(0.60 - dot(n, V), 0.0, 1.0), 3.4); float lit = clamp(dot(n, sunDir) + 0.55, 0.0, 1.0);',
  '  vec3 c = mix(color * 0.55, mix(color, vec3(1.0), 0.25), i);',
  '  gl_FragColor = vec4(c * i * (0.25 + 0.95 * lit) * 1.5 * k, 1.0); }',
].join('\n');
export const RING_VS =
  'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
export const RING_FS = [
  'uniform sampler2D ringMap; uniform vec3 sunDir, pc, ringN; uniform float pr; varying vec2 vUv; varying vec3 vW;',
  'void main(){ vec4 t = texture2D(ringMap, vec2(vUv.x, 0.5)); vec3 oc = vW - pc;',
  '  float b = dot(oc, sunDir); float c = dot(oc, oc) - pr * pr; float disc = b * b - c; float sh = 1.0;',
  '  if (disc > 0.0 && (-b - sqrt(disc)) > 0.0) sh = 1.0 - smoothstep(0.0, 0.10, disc / (pr * pr));',
  '  float lit = 0.10 + 0.90 * pow(abs(dot(ringN, sunDir)), 0.45);',
  '  gl_FragColor = vec4(t.rgb * lit * (0.06 + 0.94 * sh) * 1.05, t.a * 0.96); }',
].join('\n');
export const SUN_VS =
  'varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
export const SUN_FS = [
  'uniform sampler2D map; uniform float time; varying vec2 vUv; varying vec3 vN; varying vec3 vW;',
  'void main(){ vec3 V = normalize(cameraPosition - vW); float mu = clamp(dot(normalize(vN), V), 0.0, 1.0);',
  '  vec3 a = texture2D(map, vUv + vec2(time * 0.0040, 0.0)).rgb; vec3 b = texture2D(map, vUv + vec2(0.37 - time * 0.0027, 0.0)).rgb;',
  '  vec3 c = mix(a, b, 0.5); float lum = dot(c, vec3(0.3, 0.59, 0.11));',
  '  c = mix(c, vec3(1.0, 0.82, 0.5) * (lum * 1.5 + 0.2), 0.3); c *= 0.52 + 0.78 * pow(mu, 0.5);',
  '  c += vec3(1.0, 0.5, 0.12) * pow(1.0 - mu, 3.0) * 0.30; gl_FragColor = vec4(c * 1.1, 1.0); }',
].join('\n');
export const sunPos = new V3(0, 0, 0);
const SCAR_COUNT = 12; // 需與 shader 的 SCARS 相同

export function makeBody(id) {
  const d = PLANETS[id],
    v = PLANET_LOOK[id],
    R = d.R;
  const o = { id: id, R: R, v: v, sunDir: new V3(1, 0, 0), pos: orbitPos(id, new V3()) };
  o.group = new THREE.Group();
  o.tilt = new THREE.Group();
  o.group.add(o.tilt);
  o.tilt.rotation.z = (-v.tilt * Math.PI) / 180;
  const rim = v.rim;
  o.u = {
    map: { value: textures[v.tex] },
    bumpMap: { value: v.bump ? textures[v.bump] : textures[v.tex] },
    ringMap: { value: textures.ring },
    nightMap: { value: textures.earthNight || textures[v.tex] },
    cloudMap: { value: textures.clouds || textures[v.tex] },
    earthOn: { value: v.earth ? 1 : 0 },
    useBump: { value: v.bump ? 1 : 0 },
    bumpK: { value: v.bk || 0 },
    bumpTexel: { value: new THREE.Vector2(1 / 1024, 1 / 512) },
    rimK: { value: rim[3] },
    rimColor: { value: new V3(rim[0], rim[1], rim[2]) },
    sunDir: { value: o.sunDir },
    ringOn: { value: v.ring ? 1 : 0 },
    ringN: { value: new V3(0, 1, 0) },
    pc: { value: o.pos },
    ringIn: { value: R * 1.24 },
    ringOut: { value: R * 2.27 },
    amb: { value: 0.07 },
    detailK: { value: v.detail },
    stretch: { value: v.stretch },
    flow: { value: v.flow },
    time: timeU,
    pr: { value: R },
    dmg: { value: 0 },
    flash: { value: 0 },
    charge: { value: 0 },
    chargeColor: { value: new V3(1, 0.5, 0.2) },
    scars: { value: Array.from({ length: SCAR_COUNT }, () => new THREE.Vector4(0, 1, 0, 0)) },
    scarSize: { value: new Array(SCAR_COUNT).fill(0) },
  };
  o.mesh = new THREE.Mesh(
    new THREE.SphereGeometry(R, v.seg[0], v.seg[1]),
    new THREE.ShaderMaterial({ uniforms: o.u, vertexShader: PLANET_VS, fragmentShader: PLANET_FS }),
  );
  o.tilt.add(o.mesh);
  o.atmoMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R * v.atmo[4], 64, 40),
    new THREE.ShaderMaterial({
      uniforms: {
        sunDir: { value: o.sunDir },
        color: { value: new V3(v.atmo[0], v.atmo[1], v.atmo[2]) },
        k: { value: v.atmo[3] },
      },
      vertexShader: ATMO_VS,
      fragmentShader: ATMO_FS,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  o.group.add(o.atmoMesh);
  if (v.ring) {
    const inner = R * 1.24,
      outer = R * 2.27,
      rg = new THREE.RingGeometry(inner, outer, 192, 1),
      p = rg.attributes.position,
      uv = rg.attributes.uv;
    for (let i = 0; i < p.count; i++)
      uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - inner) / (outer - inner), 0.5);
    rg.rotateX(-Math.PI / 2);
    o.ring = new THREE.Mesh(
      rg,
      new THREE.ShaderMaterial({
        uniforms: {
          ringMap: { value: textures.ring },
          sunDir: { value: o.sunDir },
          pc: o.u.pc,
          ringN: o.u.ringN,
          pr: { value: R },
        },
        vertexShader: RING_VS,
        fragmentShader: RING_FS,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    o.tilt.add(o.ring);
  }
  o.scratch = new V3();
  o.nextScar = 0;
  o.group.position.copy(o.pos);
  o.sunDir.copy(sunPos).sub(o.pos).normalize();
  scene.add(o.group);
  return o;
}
export const bodies = {};
ORDER.forEach(function (id) {
  bodies[id] = makeBody(id);
});
/* Saturn's ring plane: slightly tilted about the x axis (shared with the debris field) */
export const SAT_TILT = 0.06,
  satQ = new THREE.Quaternion();

/* 在行星表面留下彈痕。打在既有彈痕附近會把它擴大，避免 12 格很快用完。 */
export function addScar(planet, worldPoint, size) {
  const local = planet.mesh.worldToLocal(planet.scratch.copy(worldPoint)).normalize();
  const { scars, scarSize } = planet.u;
  for (let i = 0; i < SCAR_COUNT; i++) {
    const scar = scars.value[i];
    if (scarSize.value[i] > 0 && local.distanceTo(scar) < scarSize.value[i] * 1.1) {
      scarSize.value[i] = Math.min(0.3, scarSize.value[i] + size * 0.05);
      scar.w = Math.min(1.3, scar.w + 0.25);
      return;
    }
  }
  const slot = planet.nextScar;
  planet.nextScar = (slot + 1) % SCAR_COUNT;
  scars.value[slot].set(local.x, local.y, local.z, 1);
  scarSize.value[slot] = size;
}

export function coolScars(dt) {
  const keep = Math.exp(-dt * 0.45);
  for (const id of ORDER) for (const scar of bodies[id].u.scars.value) scar.w *= keep;
}

export function clearScars(planet) {
  planet.u.scarSize.value.fill(0);
  planet.u.charge.value = 0;
  planet.nextScar = 0;
}
