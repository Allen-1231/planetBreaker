/* 所有「一條光」的繪製：子彈、Boss 光束、閃電與殘光。

   每條光是一個 instance，只記錄頭尾兩點、寬度、顏色與樣式。
   頂點著色器把兩點投影到螢幕後，再展開成面向鏡頭的膠囊形；
   所以正對著看是一顆光球，側面看則是拖長的光束，不會變成一條線。 */
import * as THREE from 'three';
import { V3, scene } from '../core/scene.js';
import { fxTime } from './clock.js';
import { NOISE_GLSL } from './shaderNoise.js';

export const STYLE = { bolt: 0, orb: 1, ice: 2, missile: 3, beam: 4, arc: 5 };

const MAX_SHOTS = 1048; // 子彈與 Boss 光束；由 combat/bullets.js 每幀寫入
const MAX_STREAKS = 220; // 殘光；產生後自己淡出
const MAX = MAX_SHOTS + MAX_STREAKS;

const head = new Float32Array(MAX * 4); // xyz + 半寬
const tail = new Float32Array(MAX * 4); // xyz + 樣式
const tint = new Float32Array(MAX * 4); // rgb + 螢幕上的最小半寬（像素）
const life = new Float32Array(MAX * 2); // 開始時間、持續秒數（0 代表不會淡出）

const geometry = new THREE.InstancedBufferGeometry();
geometry.setAttribute(
  'position',
  new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]), 3),
);
geometry.setIndex([0, 1, 2, 1, 3, 2]);
const attribute = (name, array, size) => {
  const buffer = new THREE.InstancedBufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute(name, buffer);
  return buffer;
};
const buffers = [
  attribute('aHead', head, 4),
  attribute('aTail', tail, 4),
  attribute('aTint', tint, 4),
  attribute('aLife', life, 2),
];
geometry.instanceCount = 0;

export const tracerScreen = { value: new THREE.Vector2(1, 1) }; // 畫布像素大小，由 camera.js 更新
const material = new THREE.ShaderMaterial({
  uniforms: { screen: tracerScreen, now: fxTime },
  vertexShader: `
    attribute vec4 aHead, aTail, aTint; attribute vec2 aLife;
    uniform vec2 screen; uniform float now;
    varying vec4 vShape; varying vec3 vTint; varying float vStyle; varying float vFade; varying float vSeed;
    void main() {
      float age = aLife.y > 0.0 ? (now - aLife.x) / aLife.y : 0.0;
      vFade = 1.0 - clamp(age, 0.0, 1.0);
      if (aHead.w <= 0.0 || age >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec3 h = (viewMatrix * vec4(aHead.xyz, 1.0)).xyz;
      vec3 t = (viewMatrix * vec4(aTail.xyz, 1.0)).xyz;
      // 尾端可能在鏡頭後方，先裁到近平面前面，投影才不會翻轉
      const float NEAR = -0.6;
      if (h.z > NEAR && t.z > NEAR) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      if (t.z > NEAR) t = mix(h, t, (NEAR - h.z) / (t.z - h.z));
      if (h.z > NEAR) h = mix(t, h, (NEAR - t.z) / (h.z - t.z));
      vec4 clipH = projectionMatrix * vec4(h, 1.0), clipT = projectionMatrix * vec4(t, 1.0);
      vec2 pixelH = clipH.xy / clipH.w * screen * 0.5, pixelT = clipT.xy / clipT.w * screen * 0.5;
      float scale = projectionMatrix[1][1] * screen.y * 0.5;
      float least = abs(aTint.w);
      float widthH = max(aHead.w * scale / -h.z, least), widthT = max(aHead.w * scale / -t.z, least);
      if (aTint.w < 0.0) {           // 負值代表限制最大粗細：自己的子彈貼著鏡頭發射，不能遮住視線
        float most = least * 3.6 * screen.y / 810.0;
        widthH = min(widthH, most); widthT = min(widthT, most);
      }
      vec2 along = pixelH - pixelT;
      float len = length(along);
      along = len > 0.5 ? along / len : vec2(0.0, 1.0);
      vec2 across = vec2(-along.y, along.x);
      bool isHead = position.x > 0.5;
      float width = isHead ? widthH : widthT;
      vec2 pixel = (isHead ? pixelH : pixelT) + across * position.y * width + along * (isHead ? width : -width);
      vec4 clip = isHead ? clipH : clipT;
      gl_Position = vec4(pixel / (screen * 0.5) * clip.w, clip.zw);
      // vShape.x 以「半寬」為單位沿長度前進：0 是尾端中心，vShape.z 是頭端中心
      float units = len / max(widthH, 1.0);
      // 先乘上 w，片段著色器再除回來：這樣是照螢幕距離內插，光束近處那一大段才不會變暗
      vShape = vec4(isHead ? units + 1.0 : -1.0, position.y, units, 1.0) * clip.w;
      vTint = aTint.rgb; vStyle = aTail.w; vSeed = float(gl_InstanceID);
    }`,
  fragmentShader: `
    varying vec4 vShape; varying vec3 vTint; varying float vStyle; varying float vFade; varying float vSeed;
    uniform float now;
    ${NOISE_GLSL}
    void main() {
      vec3 shape = vShape.xyz / vShape.w;
      float x = shape.x, y = shape.y, len = shape.z;
      float beyond = x > len ? x - len : (x < 0.0 ? -x : 0.0);   // 超出頭尾中心的部分畫成圓頭
      float d = length(vec2(beyond, y));
      if (d > 1.0) discard;
      float u = clamp(x / max(len, 0.001), 0.0, 1.0);            // 0 尾端、1 頭端
      float fromHead = length(vec2(x - len, y));
      float soft = pow(1.0 - d, 2.0);
      vec3 c;
      if (vStyle < 0.5) {            // 光束彈：白熱彈頭，尾跡變細變淡
        float trail = len < 1.5 ? 1.0 : 0.25 * u + 0.75 * u * u;
        float core = exp(-d * d * 15.0), glow = soft;
        float tip = exp(-fromHead * fromHead * 2.2);
        c = (vTint * glow * 0.9 + mix(vTint, vec3(1.0), 0.8) * core * 1.3) * trail + vec3(1.0) * tip * core;
      } else if (vStyle < 1.5) {     // 電漿球：亮邊、翻騰的內部，後面拖著淡淡的尾焰
        float swirl = noise3(vec3(vec2(x - len, y) * 3.2, now * 6.0 + vSeed));
        float r = fromHead;
        float ball = smoothstep(0.72, 0.5, r), rim = exp(-pow((r - 0.55) * 7.0, 2.0));
        c = vTint * (rim * 1.5 + ball * (0.35 + swirl * 0.9)) + vec3(1.0) * exp(-r * r * 16.0) + vTint * exp(-r * 3.0) * 0.5;
        c += vTint * soft * u * u * 0.45 * step(x, len);
      } else if (vStyle < 2.5) {     // 冰晶：菱形銳利外框
        float r = abs(x - len) * 0.62 + abs(y);
        float edge = exp(-pow((r - 0.5) * 11.0, 2.0)), inside = smoothstep(0.52, 0.4, r);
        c = mix(vTint, vec3(1.0), 0.55) * edge * 1.3 + vTint * inside * 0.55 + vec3(1.0) * exp(-r * r * 26.0) + vTint * soft * u * u * 0.35;
      } else if (vStyle < 3.5) {     // 飛彈：小而亮的彈頭，長而抖動的尾焰
        float flame = noise3(vec3(x * 1.4 + now * 26.0, y * 2.5, vSeed));
        float body = exp(-pow(y * (1.5 + 2.4 * (1.0 - u)), 2.0) * 3.0) * u;
        c = vTint * body * (0.55 + flame) + vec3(1.0, 0.9, 0.7) * exp(-fromHead * fromHead * 9.0) * 1.5 + vTint * body * body * 0.8;
      } else if (vStyle < 4.5) {     // 持續光束
        float flow = noise3(vec3(x * 0.6 - now * 22.0, y * 2.0, vSeed));
        c = vTint * soft * (0.6 + 0.8 * flow) + mix(vTint, vec3(1.0), 0.75) * exp(-y * y * 16.0) * 1.2;
      } else {                       // 電弧與殘光
        c = vTint * soft * 0.9 + vec3(1.0) * exp(-y * y * 22.0);
        c *= 0.75 + 0.25 * sin(now * 90.0 + vSeed);
      }
      gl_FragColor = vec4(c * vFade * vFade, 1.0);
    }`,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
});
const mesh = new THREE.Mesh(geometry, material);
mesh.frustumCulled = false;
mesh.renderOrder = 5;
scene.add(mesh);

/* 寫入一條光。座標直接傳數字，避免每幀為上千發子彈建立物件。 */
function write(slot, hx, hy, hz, tx, ty, tz, width, r, g, b, style, minPixels) {
  const i = slot * 4;
  head[i] = hx;
  head[i + 1] = hy;
  head[i + 2] = hz;
  head[i + 3] = width;
  tail[i] = tx;
  tail[i + 1] = ty;
  tail[i + 2] = tz;
  tail[i + 3] = style;
  tint[i] = r;
  tint[i + 1] = g;
  tint[i + 2] = b;
  tint[i + 3] = minPixels;
}

/* 殘光放在前面的固定區段，子彈依序排在後面，GPU 只需處理實際存在的數量。 */
let shotCount = 0;
export const beginShots = () => {
  shotCount = 0;
};
export function drawShot(hx, hy, hz, tx, ty, tz, width, r, g, b, style, minPixels) {
  if (shotCount >= MAX_SHOTS) return;
  write(MAX_STREAKS + shotCount++, hx, hy, hz, tx, ty, tz, width, r, g, b, style, minPixels);
}
export function endShots() {
  geometry.instanceCount = MAX_STREAKS + shotCount;
  for (const buffer of buffers) buffer.needsUpdate = true;
}

let nextStreak = 0;
/* 從 a 到 b 留下一道會淡出的光，用於閃電、電弧與磁軌砲彈道。 */
export function streak(a, b, width, color, seconds, style = STYLE.arc) {
  const slot = nextStreak;
  nextStreak = (nextStreak + 1) % MAX_STREAKS;
  write(slot, b.x, b.y, b.z, a.x, a.y, a.z, width, color[0], color[1], color[2], style, 1.2);
  life[slot * 2] = fxTime.value;
  life[slot * 2 + 1] = seconds;
}

const from = new V3();
const to = new V3();
const jitter = new V3();
/* 鋸齒狀閃電：把直線分段，每個折點隨機偏移。 */
export function lightning(a, b, width, color, seconds, segments = 10, roughness = 0.06) {
  const reach = a.distanceTo(b) * roughness;
  from.copy(a);
  for (let s = 1; s <= segments; s++) {
    to.lerpVectors(a, b, s / segments);
    if (s < segments) to.addScaledVector(jitter.randomDirection(), reach * (0.4 + Math.random()));
    streak(from, to, width, color, seconds);
    from.copy(to);
  }
}

export function clearStreaks() {
  life.fill(0);
  for (let i = 0; i < MAX_STREAKS; i++) head[i * 4 + 3] = 0;
}
