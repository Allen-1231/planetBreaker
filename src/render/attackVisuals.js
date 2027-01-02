/* 把行星攻擊的清單（combat/attackField.js）畫出來：光束、環刃、衝擊波、落點球。
   每種形狀用一個 InstancedMesh，數量不同時只改 count，不必反覆建立物件。 */
import * as THREE from 'three';
import { V3, scene } from '../core/scene.js';
import { BEAM_LENGTH, beams, blades, hazards, waves } from '../combat/attackField.js';
import { clearBeam, setBeam } from '../combat/bullets.js';
import { fxTime } from '../fx/clock.js';
import { NOISE_GLSL } from '../fx/shaderNoise.js';

const VERTEX = `
  attribute vec4 aTint; varying vec4 vTint; varying vec3 vLocal, vWorld, vNormalW; varying vec2 vUv;
  void main() {
    vTint = aTint; vLocal = position; vUv = uv;
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormalW = normalize(mat3(instanceMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const HEADER = `
  varying vec4 vTint; varying vec3 vLocal, vWorld, vNormalW; varying vec2 vUv; uniform float now;
  ${NOISE_GLSL}
  // 貼近鏡頭的部分會佔滿畫面並疊成一片白，所以越近越淡
  float nearFade() { return mix(0.3, 1.0, smoothstep(40.0, 320.0, distance(vWorld, cameraPosition))); }
`;

function createLayer(geometry, capacity, side, body) {
  const tints = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  geometry.setAttribute('aTint', tints);
  const material = new THREE.ShaderMaterial({
    uniforms: { now: fxTime },
    vertexShader: VERTEX,
    fragmentShader: `${HEADER} void main() { vec3 toEye = normalize(cameraPosition - vWorld); float facing = min(1.0, abs(dot(normalize(vNormalW), toEye))); ${body} }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.renderOrder = 4;
  scene.add(mesh);
  return { mesh, tints, capacity };
}

/* 光束：外層能量流動、內層白熱。只畫朝外的面，鏡頭在光束裡時才不會整片變白。 */
const beamLayer = createLayer(
  new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0),
  16,
  THREE.FrontSide,
  `float along = vUv.y * 90.0;
   float flow = fbm3(vec3(vLocal.x * 2.0, along - now * 16.0, vLocal.z * 2.0));
   float core = pow(facing, 7.0), glow = pow(facing, 1.7);
   vec3 c = vTint.rgb * glow * (0.5 + flow * 1.3) + mix(vTint.rgb, vec3(1.0), 0.85) * core * 1.05;
   gl_FragColor = vec4(c * vTint.a, 1.0);`,
);

/* 環刃分兩部分：有高度的帶狀光刃（高度等於判定範圍），以及後方的拖尾圓盤。 */
const bandLayer = createLayer(
  new THREE.CylinderGeometry(1, 1, 1, 128, 1, true),
  10,
  THREE.DoubleSide,
  `float h = abs(vUv.y - 0.5) * 2.0;
   float saw = fbm3(vec3(vLocal.x * 24.0, vLocal.z * 24.0, now * 5.0));
   vec3 c = vTint.rgb * pow(max(0.0, 1.0 - h), 1.3) * (0.08 + saw * saw * 0.9) + mix(vTint.rgb, vec3(1.0), 0.6) * exp(-h * h * 260.0) * 0.9;
   gl_FragColor = vec4(c * vTint.a * nearFade(), 1.0);`,
);
const trailLayer = createLayer(
  new THREE.RingGeometry(0.72, 1, 128, 1).rotateX(-Math.PI / 2),
  10,
  THREE.DoubleSide,
  `// 圓盤側面朝向鏡頭時，內插值會超出範圍；不夾住的話 r³ 會變成極大的亮點
   float r = clamp((length(vLocal.xz) - 0.72) / 0.28, 0.0, 1.0);
   float streaks = fbm3(vec3(normalize(vLocal.xz) * 26.0, r * 2.0 - now * 1.5));
   gl_FragColor = vec4(vTint.rgb * r * r * r * streaks * streaks * vTint.a * 0.7 * nearFade(), 1.0);`,
);

/* 衝擊波：邊緣亮、正面是流動的能量紋，看得出一道牆正在逼近。 */
const waveLayer = createLayer(
  new THREE.IcosahedronGeometry(1, 24),
  4,
  THREE.DoubleSide,
  `vec3 p = vLocal * 9.0;
   float cells = abs(noise3(p * 2.4 + now * 0.6) - 0.5) * 2.0;
   float cloud = fbm3(p * 0.7 + vec3(0.0, now * 1.2, 0.0));
   float web = smoothstep(0.13, 0.0, cells) * smoothstep(0.35, 0.7, cloud);
   float rim = pow(1.0 - facing, 2.6);
   vec3 c = vTint.rgb * (rim * 1.15 + web * 0.5 + cloud * cloud * 0.42) + vec3(1.0) * rim * rim * 0.5;
   gl_FragColor = vec4(c * vTint.a, 1.0);`,
);

/* 落點球：輪廓光加上向內收縮的環，收到中心就是爆炸的時刻。aTint.a 是倒數進度 0～1。 */
const markLayer = createLayer(
  new THREE.SphereGeometry(1, 32, 20),
  24,
  THREE.FrontSide,
  `float rim = pow(1.0 - facing, 3.0), d = sqrt(max(0.0, 1.0 - facing * facing));
   float closing = exp(-pow((d - (1.0 - vTint.a)) * 26.0, 2.0));
   float blink = 0.75 + 0.25 * sin(now * (10.0 + vTint.a * 50.0));
   vec3 c = vTint.rgb * (rim * 0.9 + closing * 0.9 + 0.05) * blink * (0.55 + vTint.a * 0.6);
   gl_FragColor = vec4(c, 1.0);`,
);

const UP = new V3(0, 1, 0);
const matrix = new THREE.Matrix4();
const rotation = new THREE.Quaternion();
const scale = new V3();

function draw(layer, index, position, up, sx, sy, sz, color, alpha) {
  if (index >= layer.capacity) return;
  rotation.setFromUnitVectors(UP, up);
  layer.mesh.setMatrixAt(index, matrix.compose(position, rotation, scale.set(sx, sy, sz)));
  layer.tints.setXYZW(index, color[0], color[1], color[2], alpha);
}

function finish(layer, count) {
  layer.mesh.count = Math.min(count, layer.capacity);
  if (!count) return;
  layer.mesh.instanceMatrix.needsUpdate = true;
  layer.tints.needsUpdate = true;
}

/* 瞄準線用曳光系統的細線來畫，遠近都有固定的最小粗細。8 號之後的格子保留給這裡。 */
const FIRST_LINE = 8;
const MAX_LINES = 8;
const lineEnd = new V3();

export function syncAttackVisuals() {
  let solid = 0;
  let lines = 0;
  for (const beam of beams) {
    if (beam.warning) {
      if (lines >= MAX_LINES) continue;
      lineEnd.copy(beam.from).addScaledVector(beam.direction, BEAM_LENGTH);
      setBeam(FIRST_LINE + lines++, beam.from, lineEnd, beam.radius, ...beam.color, 0.8);
    } else
      draw(
        beamLayer,
        solid++,
        beam.from,
        beam.direction,
        beam.radius,
        BEAM_LENGTH,
        beam.radius,
        beam.color,
        1,
      );
  }
  for (let i = lines; i < MAX_LINES; i++) clearBeam(FIRST_LINE + i);
  finish(beamLayer, solid);

  blades.forEach((blade, i) => {
    const alpha = Math.min(1, blade.life * 2.5);
    draw(bandLayer, i, blade.center, blade.normal, blade.radius, 70, blade.radius, blade.color, alpha);
    draw(trailLayer, i, blade.center, blade.normal, blade.radius, 1, blade.radius, blade.color, alpha);
  });
  finish(bandLayer, blades.length);
  finish(trailLayer, blades.length);

  waves.forEach((wave, i) => {
    const alpha = Math.min(1, (wave.reach - wave.radius) / 500) * (wave.passed ? 0.45 : 1);
    draw(waveLayer, i, wave.center, UP, wave.radius, wave.radius, wave.radius, wave.color, alpha);
  });
  finish(waveLayer, waves.length);

  let marks = 0;
  for (const hazard of hazards) {
    if (hazard.opened) continue;
    const { radius } = hazard;
    draw(
      markLayer,
      marks++,
      hazard.pos,
      UP,
      radius,
      radius,
      radius,
      hazard.color,
      hazard.time / hazard.delay,
    );
  }
  finish(markLayer, marks);
}
