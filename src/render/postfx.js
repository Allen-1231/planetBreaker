/* 後製流程：場景 → 泛光 → 收尾（柔化過亮處、暗角、受傷色散）。
   低畫質直接畫到螢幕，不經過離屏貼圖。 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { camera, renderer, scene } from '../core/scene.js';
import { currentQuality } from './quality.js';

const FINISH_SHADER = {
  uniforms: { tDiffuse: { value: null }, aberration: { value: 0 } },
  vertexShader:
    'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float aberration;
    vec3 shoulder(vec3 c) { vec3 over = max(c - 0.75, 0.0); return min(c, 0.75) + 0.25 * (1.0 - exp(-over / 0.25)); }
    void main() {
      vec2 fromCenter = vUv - 0.5;
      float r2 = dot(fromCenter, fromCenter);
      vec2 shift = fromCenter * (0.0015 + aberration * 0.02) * r2 * 4.0;
      vec3 c = vec3(texture2D(tDiffuse, vUv - shift).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + shift).b);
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

export function renderScene(hurt) {
  if (!composer) {
    renderer.render(scene, camera);
    return;
  }
  finish.uniforms.aberration.value = hurt;
  composer.render();
}
