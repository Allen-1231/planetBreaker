/* 面向鏡頭的光效：爆炸火球、衝擊波、砲口火光、命中火花、煙霧。

   CPU 只在產生時寫入一次位置、大小與時間，動畫由 GPU 計算，
   所以同時存在數百個也幾乎不花 CPU。 */
import * as THREE from 'three';
import { V3, scene } from '../core/scene.js';
import { fxTime } from './clock.js';
import { NOISE_GLSL } from './shaderNoise.js';

const MAX = 420;
const KIND = { glow: 0, spark: 1, ring: 2, fire: 3, smoke: 4 };

const place = new Float32Array(MAX * 4); // xyz + 種類
const color = new Float32Array(MAX * 4); // rgb + 隨機種子
const timing = new Float32Array(MAX * 4); // 開始時間、持續秒數、起始大小、結束大小
const drift = new Float32Array(MAX * 3); // 每秒移動量

const geometry = new THREE.InstancedBufferGeometry();
geometry.setAttribute(
  'position',
  new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3),
);
geometry.setIndex([0, 1, 2, 1, 3, 2]);
const buffers = [
  ['aPlace', place, 4],
  ['aColor', color, 4],
  ['aTiming', timing, 4],
  ['aDrift', drift, 3],
].map(([name, array, size]) => {
  const buffer = new THREE.InstancedBufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute(name, buffer);
  return buffer;
});
geometry.instanceCount = MAX;

const material = new THREE.ShaderMaterial({
  uniforms: { now: fxTime },
  vertexShader: `
    attribute vec4 aPlace, aColor, aTiming; attribute vec3 aDrift;
    uniform float now;
    varying vec2 vPos; varying vec3 vColor; varying float vAge; varying float vKind; varying float vSeed;
    void main() {
      float age = aTiming.y > 0.0 ? (now - aTiming.x) / aTiming.y : 2.0;
      if (age < 0.0 || age >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float grow = 1.0 - pow(1.0 - age, 2.4);
      float size = mix(aTiming.z, aTiming.w, grow) * 0.5;
      vec3 center = (viewMatrix * vec4(aPlace.xyz + aDrift * (now - aTiming.x), 1.0)).xyz;
      // 往鏡頭方向拉近一點（大小同比縮小），避免火光切進行星或船身的表面
      float pull = clamp(size * 0.7 / max(length(center), 1.0), 0.0, 0.45);
      center *= 1.0 - pull; size *= 1.0 - pull;
      float turn = aColor.w * 6.2832 + (aPlace.w > 2.5 ? age * (aColor.w - 0.5) : 0.0);
      vec2 corner = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy;
      gl_Position = projectionMatrix * vec4(center + vec3(corner * size, 0.0), 1.0);
      vPos = position.xy; vColor = aColor.rgb; vAge = age; vKind = aPlace.w; vSeed = aColor.w * 91.0;
    }`,
  fragmentShader: `
    varying vec2 vPos; varying vec3 vColor; varying float vAge; varying float vKind; varying float vSeed;
    ${NOISE_GLSL}
    void main() {
      float d = length(vPos), fade = 1.0 - vAge;
      if (d > 1.0) discard;
      vec3 c;
      if (vKind < 0.5) {             // 柔光
        float g = pow(1.0 - d, 2.6);
        c = mix(vColor, vec3(1.0), g * g * 0.8) * g * fade * 1.5;
      } else if (vKind < 1.5) {      // 放射狀火花
        float angle = atan(vPos.y, vPos.x);
        float rays = pow(noise3(vec3(cos(angle) * 4.0, sin(angle) * 4.0, vSeed)), 3.0) * 3.4;
        float g = pow(1.0 - d, 1.5) * (rays * (1.0 - d) + exp(-d * d * 26.0) * 2.0);
        c = mix(vColor, vec3(1.0), exp(-d * d * 12.0)) * g * fade * 1.6;
      } else if (vKind < 2.5) {      // 衝擊波：外緣銳利、內側漸淡，帶一點不規則
        float angle = atan(vPos.y, vPos.x);
        float edge = 0.9 + 0.06 * noise3(vec3(cos(angle) * 3.0, sin(angle) * 3.0, vSeed));
        float inner = smoothstep(edge - 0.34 * fade - 0.03, edge, d) * smoothstep(edge + 0.03, edge, d);
        c = mix(vColor, vec3(1.0), pow(inner, 6.0) * 0.7) * inner * inner * fade * 1.05;
      } else if (vKind < 3.5) {      // 火球：雜訊侵蝕的火焰，由白熱冷卻成暗紅
        float n = fbm3(vec3(vPos * 2.6, vSeed + vAge * 1.6));
        float body = smoothstep(0.0, 0.55, 1.05 - d - n * 0.75 - vAge * 0.55);
        float heat = clamp(body * 1.3 - vAge * 0.9, 0.0, 1.0);
        c = mix(vColor * vec3(0.55, 0.3, 0.22), mix(vColor, vec3(1.0, 0.95, 0.82), heat), smoothstep(0.0, 0.6, heat + 0.15)) * body * (0.3 + heat * 1.1) * smoothstep(1.0, 0.75, vAge);
      } else {                       // 煙霧：緩慢翻騰的薄霧
        float n = fbm3(vec3(vPos * 1.8, vSeed + vAge * 0.9));
        float g = smoothstep(1.0, 0.15, d) * smoothstep(0.28, 0.75, n);
        c = vColor * g * smoothstep(0.0, 0.12, vAge) * fade * 0.75;
      }
      gl_FragColor = vec4(c, 1.0);
    }`,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const mesh = new THREE.Mesh(geometry, material);
mesh.frustumCulled = false;
mesh.renderOrder = 6;
scene.add(mesh);

let next = 0;
let changed = true;
/* 產生一個光效。大小是直徑，drift 是每秒移動量，delay 是幾秒後才出現。 */
export function flare(kind, position, rgb, from, to, seconds, { delay = 0, velocity = null } = {}) {
  const i = next;
  next = (next + 1) % MAX;
  // 延後出現的光效要先沿速度推進，出現時才會對準已經移動的目標
  const ahead = velocity ? delay : 0;
  place.set(
    velocity
      ? [
          position.x + velocity.x * ahead,
          position.y + velocity.y * ahead,
          position.z + velocity.z * ahead,
          KIND[kind],
        ]
      : [position.x, position.y, position.z, KIND[kind]],
    i * 4,
  );
  color.set([rgb[0], rgb[1], rgb[2], Math.random()], i * 4);
  timing.set([fxTime.value + delay, seconds, from, to], i * 4);
  drift.set(velocity ? [velocity.x, velocity.y, velocity.z] : [0, 0, 0], i * 3);
  changed = true;
}

export function clearFlares() {
  timing.fill(0);
  changed = true;
}

export function syncFlares() {
  if (!changed) return;
  for (const buffer of buffers) buffer.needsUpdate = true;
  changed = false;
}

const scattered = new V3();
/* 一般爆炸：閃光 → 火球 → 衝擊波 → 餘煙。size 約等於火球直徑。 */
export function explosion(position, size, rgb = [1, 0.5, 0.18]) {
  flare('glow', position, [1, 0.85, 0.6], size * 1.2, size * 2.6, 0.22);
  flare('spark', position, rgb, size * 0.8, size * 2.2, 0.3);
  for (let i = 0; i < 3; i++) {
    scattered.randomDirection().multiplyScalar(size * 0.22 * i);
    flare('fire', scattered.add(position), rgb, size * 0.35, size * (1.15 - i * 0.18), 0.6 + i * 0.16, {
      delay: i * 0.05,
    });
  }
  flare('ring', position, rgb, size * 0.3, size * 2.5, 0.5);
  flare('smoke', position, [0.32, 0.24, 0.2], size * 0.8, size * 2, 1.5, { delay: 0.12 });
}
