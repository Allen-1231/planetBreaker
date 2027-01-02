/* 後製流程：場景 → 泛光 → 收尾（柔化過亮處、暗角、受傷色散、加速的放射模糊、爆炸的空間扭曲）。
   低畫質直接畫到螢幕，不經過離屏貼圖。 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { V3, camera, renderer, scene } from '../core/scene.js';
import { currentQuality } from './quality.js';

const FINISH_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    aberration: { value: 0 },
    rush: { value: 0 }, // 加速程度 0～1
    shock: { value: new THREE.Vector4(0.5, 0.5, 0, 0) }, // 衝擊波：畫面位置、半徑、強度
    aspect: { value: 1 },
  },
  vertexShader:
    'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float aberration, rush, aspect;
    uniform vec4 shock;
    vec3 shoulder(vec3 c) { vec3 over = max(c - 0.75, 0.0); return min(c, 0.75) + 0.25 * (1.0 - exp(-over / 0.25)); }
    void main() {
      vec2 uv = vUv;
      if (shock.w > 0.0) {
        // 波前經過的地方把畫面往外推，看起來像空間被擠壓
        vec2 away = (vUv - shock.xy) * vec2(aspect, 1.0);
        float d = length(away), wave = (d - shock.z) / 0.07;
        uv -= away / max(d, 0.001) / vec2(aspect, 1.0) * exp(-wave * wave) * wave * shock.w * 0.05;
      }
      vec2 fromCenter = uv - 0.5;
      float r2 = dot(fromCenter, fromCenter);
      vec2 shift = fromCenter * (0.0015 + aberration * 0.02 + rush * 0.006) * r2 * 4.0;
      vec3 c = vec3(texture2D(tDiffuse, uv - shift).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv + shift).b);
      if (rush > 0.01) {
        // 越靠近畫面邊緣，沿放射方向取樣越遠，中央維持清晰
        vec3 blurred = c;
        for (int i = 1; i <= 5; i++) blurred += texture2D(tDiffuse, uv - fromCenter * r2 * rush * 0.085 * float(i)).rgb;
        c = mix(c, blurred / 6.0, smoothstep(0.03, 0.22, r2));
      }
      c = shoulder(c);
      c *= 1.0 - 0.42 * smoothstep(0.12, 0.62, r2 * 1.5);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

let composer = null;
let finish = null;

/* 視窗大小或畫質改變時重建。 */
export function configurePostFx(width, height) {
  const quality = currentQuality();
  if (composer) {
    composer.passes.forEach((pass) => pass.dispose && pass.dispose());
    composer.dispose();
    composer = null;
  }
  if (!quality.bloom) return;
  const ratio = renderer.getPixelRatio();
  const target = new THREE.WebGLRenderTarget(width * ratio, height * ratio, {
    type: THREE.HalfFloatType,
    samples: quality.samples,
  });
  composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(ratio);
  composer.setSize(width, height);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.5, 0.55, 0.82);
  // 泛光本身很模糊，用一半解析度計算即可
  const setSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => setSize(w / 2, h / 2);
  composer.addPass(bloom);
  finish = new ShaderPass(FINISH_SHADER);
  composer.addPass(finish);
  composer.setSize(width, height);
}

/* 行星爆炸時觸發一次：從 position 向外擴張的扭曲波。 */
const shockwave = { position: new V3(), time: 1, seconds: 1, reach: 1 };
const projected = new V3();
export function startShockwave(position, reach, seconds) {
  shockwave.position.copy(position);
  shockwave.reach = reach;
  shockwave.seconds = seconds;
  shockwave.time = 0;
}

function updateShockwave(dt, uniforms) {
  shockwave.time += dt / shockwave.seconds;
  projected.copy(shockwave.position).project(camera);
  if (shockwave.time >= 1 || projected.z > 1) {
    uniforms.shock.value.w = 0;
    return;
  }
  const distance = camera.position.distanceTo(shockwave.position);
  const size = shockwave.reach / (distance * 2 * Math.tan((camera.fov * Math.PI) / 360));
  const spread = 1 - (1 - shockwave.time) ** 2;
  uniforms.shock.value.set(
    projected.x * 0.5 + 0.5,
    projected.y * 0.5 + 0.5,
    size * spread,
    (1 - shockwave.time) * 1.2,
  );
}

export function renderScene(hurt, rush = 0, dt = 0) {
  if (!composer) {
    renderer.render(scene, camera);
    return;
  }
  finish.uniforms.aberration.value = hurt;
  finish.uniforms.rush.value = rush;
  finish.uniforms.aspect.value = camera.aspect;
  updateShockwave(dt, finish.uniforms);
  composer.render();
}
