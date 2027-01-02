/* 速度感：鏡頭周圍的星塵。靜止時是漂浮的微塵，加速時沿飛行方向拉成光痕。

   每顆星塵的位置固定在世界裡，超出範圍就從另一側補回來（用餘數計算），
   因此只要傳入鏡頭位置與速度，其餘都由 GPU 處理。 */
import * as THREE from 'three';
import { V3, scene } from '../core/scene.js';
import { tracerScreen } from './tracers.js';

const COUNT = 620;
const RANGE = 240; // 只在鏡頭周圍這個距離內出現

const seeds = new Float32Array(COUNT * 4);
for (let i = 0; i < COUNT * 4; i++) seeds[i] = Math.random();
const geometry = new THREE.InstancedBufferGeometry();
geometry.setAttribute(
  'position',
  new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]), 3),
);
geometry.setIndex([0, 1, 2, 1, 3, 2]);
geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
geometry.instanceCount = COUNT;

const uniforms = {
  screen: tracerScreen,
  streak: { value: new V3() }, // 光痕的方向與長度
  color: { value: new THREE.Color() },
  opacity: { value: 0 },
};
const mesh = new THREE.Mesh(
  geometry,
  new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute vec4 aSeed; uniform vec2 screen; uniform vec3 streak;
      varying vec2 vShape; varying float vAlpha;
      void main() {
        const float RANGE = ${RANGE.toFixed(1)};
        vec3 offset = mod(aSeed.xyz * 2.0 * RANGE - cameraPosition, 2.0 * RANGE) - RANGE;
        vec3 a = mat3(viewMatrix) * offset, b = mat3(viewMatrix) * (offset + streak);
        float distanceToCamera = length(offset);
        vAlpha = smoothstep(RANGE, RANGE * 0.45, distanceToCamera) * smoothstep(8.0, 30.0, distanceToCamera) * (0.35 + 0.65 * aSeed.w);
        if (a.z > -1.0 || b.z > -1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec4 clipA = projectionMatrix * vec4(a, 1.0), clipB = projectionMatrix * vec4(b, 1.0);
        vec2 pixelA = clipA.xy / clipA.w * screen * 0.5, pixelB = clipB.xy / clipB.w * screen * 0.5;
        vec2 along = pixelB - pixelA; float len = length(along);
        along = len > 0.5 ? along / len : vec2(1.0, 0.0);
        bool end = position.x > 0.5;
        vec4 clip = end ? clipB : clipA;
        float width = clamp(0.1 * screen.y / clip.w, 0.8, 3.2);
        vec2 pixel = (end ? pixelB : pixelA) + vec2(-along.y, along.x) * position.y * width + along * (end ? width : -width);
        gl_Position = vec4(pixel / (screen * 0.5) * clip.w, clip.zw);
        vShape = position.xy;
      }`,
    fragmentShader: `
      varying vec2 vShape; varying float vAlpha; uniform vec3 color; uniform float opacity;
      void main() {
        float soft = (1.0 - abs(vShape.y)) * sin(clamp(vShape.x, 0.0, 1.0) * 3.14159);
        gl_FragColor = vec4(color * soft * vAlpha * opacity, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  }),
);
mesh.frustumCulled = false;
mesh.visible = false;
scene.add(mesh);

const DUST = new THREE.Color(0.55, 0.68, 0.85);
const RUSH = new THREE.Color(0.5, 0.85, 1.25);

/* rush 是 0～1 的加速程度。 */
export function updateSpeedLines(velocity, rush, active) {
  mesh.visible = active;
  if (!active) return;
  const speed = velocity.length();
  const length = Math.min(95, speed * (0.03 + 0.055 * rush));
  uniforms.streak.value.copy(velocity).multiplyScalar(-length / Math.max(speed, 1));
  uniforms.color.value.lerpColors(DUST, RUSH, rush);
  uniforms.opacity.value = 0.34 + Math.min(0.45, speed / 1400) + 0.5 * rush;
}
