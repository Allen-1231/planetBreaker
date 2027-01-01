/* 背景天空：星雲在載入時烘焙成立方體貼圖，之後每幀只需取樣，不必重算雜訊。 */
import * as THREE from 'three';
import { TAU, V3, renderer, scene } from '../core/scene.js';

export const sky = new THREE.Group();
scene.add(sky);

const GALAXY_POLE = new V3(0.32, 0.88, 0.34).normalize(); // 銀河盤面的法線

const DIRECTION_VS = `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const NEBULA_FS = `
  varying vec3 vDir;
  uniform vec3 pole;
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 7; i++) { s += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }
  void main() {
    vec3 d = normalize(vDir);
    vec3 warp = vec3(fbm(d * 2.1 + 3.0), fbm(d * 2.1 + 11.0), fbm(d * 2.1 + 29.0)) - 0.5;
    vec3 q = d + warp * 0.9;
    float band = exp(-pow(dot(d, pole) + warp.x * 0.22, 2.0) * 16.0);
    float cloud = smoothstep(0.38, 0.85, fbm(q * 2.6 + 5.0));
    float wisps = pow(fbm(q * 6.5 + 40.0), 2.2);
    float dust = smoothstep(0.45, 0.72, fbm(q * 4.2 + 70.0));
    vec3 violet = vec3(0.24, 0.13, 0.40), teal = vec3(0.05, 0.24, 0.34), rose = vec3(0.42, 0.14, 0.16), gold = vec3(0.36, 0.27, 0.20);
    vec3 tint = mix(violet, teal, smoothstep(0.35, 0.65, fbm(d * 1.5 + 90.0)));
    tint = mix(tint, rose, smoothstep(0.55, 0.78, fbm(d * 1.9 + 130.0)) * 0.8);
    vec3 col = vec3(0.006, 0.009, 0.018);
    col += tint * cloud * (0.12 + 0.5 * band);
    col += gold * band * wisps * 1.1;
    col += tint * wisps * cloud * 0.55;
    col *= 1.0 - 0.72 * dust * band;
    // 抖動可避免深色漸層出現色階
    col += (hash(d * 917.0) - 0.5) / 255.0;
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }`;

const SKY_FS = `
  varying vec3 vDir;
  uniform samplerCube nebula;
  void main() { gl_FragColor = vec4(textureCube(nebula, vec3(-vDir.x, vDir.y, vDir.z)).rgb, 1.0); }`;

function bakeNebula(size) {
  const bakeScene = new THREE.Scene();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(10, 10, 10),
    new THREE.ShaderMaterial({
      vertexShader: DIRECTION_VS,
      fragmentShader: NEBULA_FS,
      uniforms: { pole: { value: GALAXY_POLE } },
      side: THREE.BackSide,
    }),
  );
  bakeScene.add(box);
  const target = new THREE.WebGLCubeRenderTarget(size, {
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
  });
  new THREE.CubeCamera(0.1, 50, target).update(renderer, bakeScene);
  box.geometry.dispose();
  box.material.dispose();
  return target.texture;
}

const backdrop = new THREE.Mesh(
  new THREE.BoxGeometry(70000, 70000, 70000),
  new THREE.ShaderMaterial({
    vertexShader: DIRECTION_VS,
    fragmentShader: SKY_FS,
    uniforms: { nebula: { value: bakeNebula(1024) } },
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
  }),
);
backdrop.renderOrder = -100;
backdrop.frustumCulled = false;
sky.add(backdrop);

/* 星點：少量亮星平均分布，大量暗星集中在銀河帶。 */
function addStars(count, bandFraction, size, opacity) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const tilt = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), GALAXY_POLE);
  const direction = new V3();
  for (let i = 0; i < count; i++) {
    if (Math.random() < bandFraction) {
      const angle = Math.random() * TAU;
      const latitude = ((Math.random() + Math.random() + Math.random() + Math.random() - 2) / 0.58) * 0.13;
      direction.set(
        Math.cos(angle) * Math.cos(latitude),
        Math.sin(latitude),
        Math.sin(angle) * Math.cos(latitude),
      );
      direction.applyQuaternion(tilt);
    } else direction.randomDirection();
    direction.multiplyScalar(30000).toArray(positions, i * 3);
    const brightness = 0.25 + Math.pow(Math.random(), 4) * 1.1;
    const warmth = Math.random();
    colors.set(
      [brightness * (0.75 + 0.3 * warmth), brightness * 0.9, brightness * (1.05 - 0.35 * warmth)],
      i * 3,
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity,
      depthWrite: false,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = -99;
  sky.add(points);
}
addStars(420, 0, 2.6, 1);
addStars(2400, 0.2, 1.6, 0.9);
addStars(12000, 0.85, 1, 0.5);
