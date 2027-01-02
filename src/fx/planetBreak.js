/* 行星崩解。分兩段：
     beginCollapse  血量歸零後塌縮：裂縫漏光、碎屑被吸入、星體收縮
     breakPlanet    炸開：地殼碎塊、熔融核心、火焰外殼、衝擊波盤、餘燼與星雲

   地殼碎塊沿用行星自己的貼圖：預先把球面切成數十塊有厚度的碎片，
   所有碎塊合成一個模型，由頂點著色器各自飛散與翻滾，所以整場爆炸只需少數幾次繪製。 */
import * as THREE from 'three';
import { state } from '../core/state.js';
import { TAU, V3, camera, scene } from '../core/scene.js';
import { startShockwave } from '../render/postfx.js';
import { fxTime } from './clock.js';
import { flare } from './flares.js';
import { emit } from './particles.js';
import { NOISE_GLSL } from './shaderNoise.js';
import { lightning } from './tracers.js';

const LIFE = 7.5; // 整場爆炸的長度（秒）
const SHARDS = 56;
const EMBERS = 2600;

/* 每顆行星的色調。molten 是碎塊內側與核心，smoke 是最後留下的星雲。 */
const THEMES = {
  mercury: {
    a: [1, 0.62, 0.25],
    b: [1, 0.92, 0.75],
    molten: [1, 0.42, 0.1],
    smoke: [0.3, 0.2, 0.12],
    fires: 12,
  },
  venus: {
    a: [1, 0.82, 0.25],
    b: [0.85, 1, 0.45],
    molten: [1, 0.55, 0.12],
    smoke: [0.42, 0.36, 0.1],
    clouds: 20,
  },
  earth: { a: [0.3, 0.75, 1], b: [0.9, 1, 1], molten: [1, 0.4, 0.1], smoke: [0.16, 0.3, 0.46], clouds: 18 },
  mars: {
    a: [1, 0.38, 0.14],
    b: [1, 0.75, 0.45],
    molten: [1, 0.32, 0.06],
    smoke: [0.42, 0.14, 0.06],
    fires: 14,
  },
  jupiter: {
    a: [1, 0.62, 0.32],
    b: [0.75, 0.88, 1],
    molten: [1, 0.5, 0.16],
    smoke: [0.36, 0.22, 0.13],
    bolts: 20,
  },
  saturn: {
    a: [1, 0.82, 0.45],
    b: [1, 0.95, 0.78],
    molten: [1, 0.58, 0.2],
    smoke: [0.36, 0.28, 0.14],
    ringPlane: true,
  },
  uranus: {
    a: [0.45, 1, 0.95],
    b: [0.95, 1, 1],
    molten: [0.2, 0.85, 1],
    smoke: [0.1, 0.32, 0.34],
    icy: true,
  },
  neptune: {
    a: [0.3, 0.45, 1],
    b: [0.75, 0.6, 1],
    molten: [0.25, 0.45, 1],
    smoke: [0.1, 0.14, 0.44],
    bolts: 16,
  },
  pluto: { a: [1, 0.85, 0.95], b: [1, 1, 1], molten: [0.7, 0.55, 1], smoke: [0.26, 0.2, 0.3], icy: true },
  sun: {
    a: [1, 0.6, 0.2],
    b: [1, 0.95, 0.75],
    molten: [1, 0.55, 0.15],
    smoke: [0.5, 0.24, 0.07],
    clouds: 20,
    fires: 16,
  },
};

/* ---------- 地殼碎塊的形狀（所有行星共用一份單位球） ---------- */
function buildShards() {
  const sphere = new THREE.IcosahedronGeometry(1, 9);
  const source = sphere.attributes.position;
  const seeds = Array.from({ length: SHARDS }, () => ({
    direction: new V3().randomDirection(),
    depth: 0.5 + Math.random() * 0.28, // 碎塊內側的半徑，越小越厚
    random: [Math.random(), Math.random(), Math.random()],
  }));
  const faces = [];
  const edgeOwners = new Map();
  const keyOf = (v) => `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
  for (let i = 0; i < source.count; i += 3) {
    const corners = [0, 1, 2].map((k) => new V3().fromBufferAttribute(source, i + k).normalize());
    const middle = new V3().add(corners[0]).add(corners[1]).add(corners[2]).normalize();
    let owner = 0;
    let closest = -2;
    seeds.forEach((seed, index) => {
      const nearness = seed.direction.dot(middle) + Math.random() * 0.012; // 讓邊緣參差
      if (nearness > closest) {
        closest = nearness;
        owner = index;
      }
    });
    faces.push({ corners, owner });
    for (let k = 0; k < 3; k++) {
      const edge = [keyOf(corners[k]), keyOf(corners[(k + 1) % 3])].sort().join('|');
      edgeOwners.set(edge, [...(edgeOwners.get(edge) || []), owner]);
    }
  }

  const position = [];
  const uv = [];
  const center = [];
  const inner = [];
  const random = [];
  const addTriangle = (points, seed, insideFlags, us) =>
    points.forEach((point, k) => {
      position.push(point.x, point.y, point.z);
      uv.push(us ? us[k][0] : 0, us ? us[k][1] : 0);
      center.push(
        ...seed.direction
          .clone()
          .multiplyScalar((1 + seed.depth) / 2)
          .toArray(),
      );
      inner.push(insideFlags[k]);
      random.push(...seed.random);
    });
  for (const { corners, owner } of faces) {
    const seed = seeds[owner];
    // 與 SphereGeometry 相同的經緯度貼圖座標；跨越接縫的三角形要補 1 圈
    const us = corners.map((v) => [(Math.atan2(v.z, -v.x) / TAU + 1) % 1, 1 - Math.acos(v.y) / Math.PI]);
    const widest = Math.max(...us.map((pair) => pair[0]));
    for (const pair of us) if (widest - pair[0] > 0.5) pair[0] += 1;
    const deep = corners.map((v) => v.clone().multiplyScalar(seed.depth));
    addTriangle(corners, seed, [0, 0, 0], us);
    addTriangle([deep[0], deep[2], deep[1]], seed, [1, 1, 1]);
    for (let k = 0; k < 3; k++) {
      const next = (k + 1) % 3;
      const edge = [keyOf(corners[k]), keyOf(corners[next])].sort().join('|');
      if (edgeOwners.get(edge).every((other) => other === owner)) continue;
      addTriangle([corners[k], deep[k], corners[next]], seed, [0.5, 1, 0.5]);
      addTriangle([corners[next], deep[k], deep[next]], seed, [0.5, 1, 1]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('aCenter', new THREE.Float32BufferAttribute(center, 3));
  geometry.setAttribute('aInner', new THREE.Float32BufferAttribute(inner, 1));
  geometry.setAttribute('aRandom', new THREE.Float32BufferAttribute(random, 3));
  return geometry;
}

function buildEmbers() {
  const direction = new Float32Array(EMBERS * 3);
  const random = new Float32Array(EMBERS * 4);
  const v = new V3();
  for (let i = 0; i < EMBERS; i++) {
    v.randomDirection();
    direction.set([v.x, v.y, v.z], i * 3);
    random.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(direction, 3));
  geometry.setAttribute('aRandom', new THREE.BufferAttribute(random, 4));
  return geometry;
}

/* 裂縫漏出的光：從球心往外的細長三角形，每道由兩片交叉的面組成。 */
function buildRays(count = 30) {
  const position = [];
  const shape = [];
  const direction = new V3();
  const wide = new V3();
  for (let i = 0; i < count; i++) {
    direction.randomDirection();
    const reach = 1.5 + Math.random() * 1.9;
    const starts = Math.random() * 0.65;
    for (let plane = 0; plane < 2; plane++) {
      wide
        .randomDirection()
        .cross(direction)
        .normalize()
        .multiplyScalar(0.05 + Math.random() * 0.09);
      const base = direction.clone().multiplyScalar(0.9);
      const tip = direction.clone().multiplyScalar(reach);
      const corners = [
        [base.clone().addScaledVector(wide, -0.35), 0, -1],
        [base.clone().addScaledVector(wide, 0.35), 0, 1],
        [tip.clone().addScaledVector(wide, 2.4), 1, 1],
        [tip.clone().addScaledVector(wide, -2.4), 1, -1],
      ];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        position.push(...corners[k][0].toArray());
        shape.push(corners[k][1], corners[k][2], starts);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aShape', new THREE.Float32BufferAttribute(shape, 3));
  return geometry;
}

/* ---------- 材質 ---------- */
const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const clock = '(now - start)';
const head = 'uniform float now, start, radius;';

const shardMaterial = {
  uniforms: { map: { value: null }, sunDir: { value: new V3(1, 0, 0) }, molten: { value: new V3() } },
  side: THREE.DoubleSide,
  vertexShader: `
    ${head} attribute vec3 aCenter, aRandom; attribute float aInner;
    varying vec2 vUv; varying vec3 vNormalW, vLocal; varying float vInner, vRandom, vNear;
    vec3 rotate(vec3 v, vec3 axis, float angle) { return mix(dot(axis, v) * axis, v, cos(angle)) + cross(axis, v) * sin(angle); }
    void main() {
      float t = max(0.0, ${clock} - aRandom.y * 0.1);
      vec3 axis = normalize(aRandom - 0.5 + 0.01);
      float angle = t * (0.25 + aRandom.z * 1.5);
      float travel = (0.5 + aRandom.x * 1.7) * (1.0 - exp(-t * 0.75)) * 2.3;
      vec3 p = aCenter + rotate(position - aCenter, axis, angle) + normalize(aCenter) * travel;
      vUv = uv; vInner = aInner; vRandom = aRandom.x; vLocal = position;
      vNormalW = normalize(mat3(modelMatrix) * rotate(normalize(position) * (aInner > 0.75 ? -1.0 : 1.0), axis, angle));
      vec4 world = modelMatrix * vec4(p, 1.0);
      vNear = 1.0 - smoothstep(0.15, 0.6, distance(world.xyz, cameraPosition) / radius);
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: `
    ${head} uniform sampler2D map; uniform vec3 sunDir, molten;
    varying vec2 vUv; varying vec3 vNormalW, vLocal; varying float vInner, vRandom, vNear;
    ${NOISE_GLSL}
    void main() {
      float t = ${clock};
      float n = fbm3(vLocal * 5.0);
      // 最後兩秒由雜訊侵蝕成灰燼，而不是突然消失
      float burn = smoothstep(${(LIFE - 3).toFixed(1)}, ${LIFE.toFixed(1)}, t + vRandom) * 1.1;
      if (n < max(burn, vNear * 0.9) - 0.05) discard; // 貼近鏡頭的碎塊也溶解，才不會擋住整個畫面
      float heat = exp(-t * (0.3 + 0.3 * vRandom));
      float light = 0.1 + 0.62 * max(dot(vNormalW, sunDir), 0.0);
      vec3 crust = texture2D(map, vUv).rgb * light;
      // 外殼裂縫仍在發紅；內側是冷卻中的岩漿
      float crack = smoothstep(0.07 * heat + 0.015, 0.0, abs(fbm3(vLocal * 7.0 + 11.0) - 0.5));
      crust += molten * crack * heat * 2.2;
      float vein = smoothstep(0.35, 0.75, fbm3(vLocal * 9.0 + 4.0));
      vec3 rock = vec3(0.10, 0.08, 0.075) * (0.5 + n) * light;
      vec3 lava = mix(molten, vec3(1.0, 0.9, 0.65), heat * heat * 0.7) * (0.35 + vein * 1.5);
      vec3 inside = mix(rock, lava, clamp(heat * 1.25 * (0.45 + vein), 0.0, 1.0));
      vec3 c = mix(crust, inside, smoothstep(0.1, 0.5, vInner));
      c += molten * smoothstep(0.1, 0.0, n - burn) * step(0.01, burn) * 1.6;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

const coreMaterial = {
  uniforms: { molten: { value: new V3() } },
  vertexShader: `
    ${head} varying vec3 vLocal; varying float vFacing;
    void main() {
      float t = ${clock};
      float size = mix(0.72, 1.05, smoothstep(0.0, 0.35, t)) * mix(1.0, 0.3, smoothstep(0.4, 3.2, t));
      vLocal = position;
      vec4 world = modelMatrix * vec4(position * size, 1.0);
      vFacing = dot(normalize(mat3(modelMatrix) * position), normalize(cameraPosition - world.xyz));
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: `
    ${head} uniform vec3 molten; varying vec3 vLocal; varying float vFacing;
    ${NOISE_GLSL}
    void main() {
      float t = ${clock};
      float n = fbm3(vLocal * 3.2 + vec3(0.0, t * 0.9, 0.0)), fine = fbm3(vLocal * 9.0 - t * 0.6);
      float cooled = smoothstep(0.8, 3.4, t);
      if (n * 0.6 + fine * 0.4 < cooled * 0.72 - 0.06) discard;
      float heat = 1.0 - cooled * 0.8;
      vec3 c = mix(molten * 0.5, mix(molten, vec3(1.0, 0.95, 0.8), heat), smoothstep(0.3, 0.72, n + fine * 0.3 + heat * 0.15));
      c *= 0.35 + 0.6 * heat; c += molten * pow(1.0 - clamp(vFacing, 0.0, 1.0), 2.0);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/* 向外吹開的火焰外殼；只畫正面，鏡頭被包進去時不會變成整片橘色。 */
const shellMaterial = {
  uniforms: { tint: { value: new V3() }, seconds: { value: 1.9 } },
  ...additive,
  vertexShader: `
    ${head} uniform float seconds; varying vec3 vLocal; varying float vFacing;
    void main() {
      float u = clamp(${clock} / seconds, 0.0, 1.0);
      vLocal = position;
      vec4 world = modelMatrix * vec4(position * mix(1.0, 3.6, 1.0 - pow(1.0 - u, 2.6)), 1.0);
      vFacing = dot(normalize(mat3(modelMatrix) * position), normalize(cameraPosition - world.xyz));
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: `
    ${head} uniform float seconds; uniform vec3 tint; varying vec3 vLocal; varying float vFacing;
    ${NOISE_GLSL}
    void main() {
      float u = ${clock} / seconds;
      if (u >= 1.0) discard;
      float n = fbm3(vLocal * 4.2 + u * 1.3);
      float flame = smoothstep(0.3 + u * 0.42, 0.62 + u * 0.3, n);
      float soft = smoothstep(0.0, 0.6, vFacing);
      vec3 c = mix(tint * vec3(1.0, 0.6, 0.45), vec3(1.0, 0.95, 0.8), pow(flame, 3.0) * (1.0 - u)) * flame * soft;
      gl_FragColor = vec4(c * pow(1.0 - u, 1.4) * 1.05, 1.0);
    }`,
};

const discMaterial = {
  uniforms: { tint: { value: new V3() }, seconds: { value: 2.4 } },
  ...additive,
  side: THREE.DoubleSide,
  vertexShader:
    'varying vec2 vPos; void main() { vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    ${head} uniform float seconds; uniform vec3 tint; varying vec2 vPos;
    ${NOISE_GLSL}
    void main() {
      float u = ${clock} / seconds, d = length(vPos);
      if (u < 0.0 || u >= 1.0 || d > 1.0) discard;
      float front = 1.0 - pow(1.0 - u, 3.0);
      float angle = atan(vPos.y, vPos.x);
      float spokes = fbm3(vec3(cos(angle) * 6.0, sin(angle) * 6.0, d * 5.0 - u * 3.0));
      float back = front * 0.35;
      float band = smoothstep(back, front, d) * smoothstep(front + 0.012, front, d);
      float edge = exp(-pow((d - front) * 90.0, 2.0));
      vec3 c = tint * band * band * (0.3 + spokes * 1.5) + mix(tint, vec3(1.0), 0.5) * edge * 0.9;
      gl_FragColor = vec4(c * pow(1.0 - u, 1.5), 1.0);
    }`,
};

const emberMaterial = {
  uniforms: {
    colorA: { value: new V3() },
    colorB: { value: new V3() },
    reach: { value: 1 }, // 飛散距離倍率
    twinkle: { value: 0 },
    pixelScale: { value: 600 },
  },
  ...additive,
  vertexShader: `
    ${head} uniform float reach, pixelScale, twinkle; attribute vec4 aRandom;
    uniform vec3 colorA, colorB; varying vec3 vColor; varying float vAlpha;
    void main() {
      float t = ${clock}, life = 1.6 + aRandom.y * 5.0, u = t / life;
      if (u >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
      float speed = 0.25 + pow(aRandom.x, 2.5) * 5.5;
      vec3 p = position * (0.55 + speed * (1.0 - exp(-t * 0.95)) * reach);
      vec4 view = viewMatrix * modelMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * view;
      gl_PointSize = clamp(radius * (0.02 + aRandom.z * aRandom.z * 0.075) * pixelScale / max(-view.z, 1.0), 2.2, 30.0);
      float shine = 1.0 - twinkle * 0.7 * (0.5 + 0.5 * sin(t * (9.0 + aRandom.z * 20.0) + aRandom.w * 40.0));
      vColor = mix(vec3(1.0, 0.95, 0.85), mix(colorA, colorB, step(0.6, aRandom.w)), smoothstep(0.0, 0.3, u));
      vAlpha = pow(1.0 - u, 1.2) * shine * 1.6;
    }`,
  fragmentShader: `
    varying vec3 vColor; varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      if (d > 1.0) discard;
      gl_FragColor = vec4(vColor * vAlpha * (pow(1.0 - d, 1.8) + exp(-d * d * 14.0)), 1.0);
    }`,
};

const rayMaterial = {
  uniforms: { tint: { value: new V3() }, seconds: { value: 2.4 } },
  ...additive,
  side: THREE.DoubleSide,
  vertexShader: `
    ${head} uniform float seconds; attribute vec3 aShape; varying vec2 vShape; varying float vPower;
    void main() {
      float u = clamp(${clock} / seconds, 0.0, 1.0);
      vPower = smoothstep(aShape.z, aShape.z + 0.25, u) * (0.8 + 0.2 * sin(now * 40.0 + aShape.z * 90.0));
      vShape = aShape.xy;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position * (0.92 + 0.3 * u * aShape.x), 1.0);
    }`,
  fragmentShader: `
    uniform vec3 tint; varying vec2 vShape; varying float vPower;
    void main() {
      float soft = pow(max(0.0, 1.0 - abs(vShape.y)), 1.6) * pow(clamp(1.0 - vShape.x, 0.0, 1.0), 1.8);
      gl_FragColor = vec4(mix(tint, vec3(1.0, 0.95, 0.85), soft * 0.6) * soft * vPower * 1.1, 1.0);
    }`,
};

/* ---------- 兩組可重複使用的爆炸（炸彈可能同時炸掉兩顆行星） ---------- */
const shardGeometry = buildShards();
const emberGeometry = buildEmbers();
const rayGeometry = buildRays();
const ballGeometry = new THREE.IcosahedronGeometry(1, 24);
const discGeometry = new THREE.PlaneGeometry(2, 2);

function createStage() {
  const start = { value: -99 };
  const radius = { value: 1 };
  const root = new THREE.Group();
  const add = (Kind, geometry, { uniforms, ...options }, order) => {
    const copies = THREE.UniformsUtils.clone(uniforms);
    const material = new THREE.ShaderMaterial({
      ...options,
      uniforms: { ...copies, now: fxTime, start, radius },
    });
    const object = new Kind(geometry, material);
    object.frustumCulled = false;
    object.visible = false;
    object.renderOrder = order;
    root.add(object);
    return object;
  };
  const stage = {
    root,
    start,
    radius,
    planet: null,
    phase: 'idle',
    seconds: 1,
    rays: add(THREE.Mesh, rayGeometry, rayMaterial, 4),
    shards: add(THREE.Mesh, shardGeometry, shardMaterial, 0),
    core: add(THREE.Mesh, ballGeometry, coreMaterial, 0),
    shell: add(THREE.Mesh, ballGeometry, shellMaterial, 4),
    discs: [0, 1].map(() => add(THREE.Mesh, discGeometry, discMaterial, 3)),
    embers: add(THREE.Points, emberGeometry, emberMaterial, 5),
  };
  scene.add(root);
  return stage;
}
const stages = [createStage(), createStage()];
let nextStage = 0;

const parts = (stage) => [stage.rays, stage.shards, stage.core, stage.shell, ...stage.discs, stage.embers];
function stop(stage) {
  stage.phase = 'idle';
  stage.planet = null;
  for (const part of parts(stage)) part.visible = false;
}

const scaled = (rgb, amount) => rgb.map((channel) => channel * amount);
const FORWARD = new V3(0, 0, 1);
const point = new V3();
const velocity = new V3();

/* ---------- 第一段：塌縮 ---------- */
export function beginCollapse(planet, seconds) {
  const stage = stages[nextStage];
  nextStage = (nextStage + 1) % stages.length;
  stop(stage);
  const theme = THEMES[planet.id];
  stage.phase = 'collapse';
  stage.planet = planet;
  stage.seconds = seconds;
  stage.pulse = 0;
  stage.start.value = fxTime.value;
  stage.radius.value = planet.R;
  stage.root.position.copy(planet.pos);
  stage.rays.visible = true;
  stage.rays.scale.setScalar(planet.R);
  stage.rays.material.uniforms.tint.value.set(...theme.molten);
  stage.rays.material.uniforms.seconds.value = seconds;
}

/* 塌縮期間的星體大小：先顫動，最後一刻向內收縮。 */
export function collapseScale(planet) {
  const stage = stages.find((one) => one.planet === planet && one.phase === 'collapse');
  if (!stage) return 1;
  const u = Math.min(1, (fxTime.value - stage.start.value) / stage.seconds);
  return 1 + 0.008 * Math.sin(fxTime.value * 70) * u - 0.16 * Math.max(0, (u - 0.72) / 0.28) ** 2;
}

function updateCollapse(stage, dt) {
  const { planet, seconds } = stage;
  const u = (fxTime.value - stage.start.value) / seconds;
  const theme = THEMES[planet.id];
  stage.root.position.copy(planet.pos);
  stage.rays.rotation.y += dt * 0.25;
  // 碎屑由外往內被吸入
  for (let i = 0; i < 4; i++) {
    velocity.randomDirection();
    const distance = planet.R * (1.9 + Math.random() * 1.2);
    point.copy(planet.pos).addScaledVector(velocity, distance);
    velocity.multiplyScalar(-distance * 1.5).add(planet.vel);
    emit(point.x, point.y, point.z, velocity.x, velocity.y, velocity.z, 0.6, planet.R * 0.035, ...theme.a);
  }
  stage.pulse -= dt;
  if (stage.pulse > 0) return;
  stage.pulse = Math.max(0.08, 0.42 - 0.3 * u); // 表面爆點越來越密
  point
    .randomDirection()
    .multiplyScalar(planet.R * 1.02)
    .add(planet.pos);
  flare('fire', point, theme.molten, planet.R * 0.15, planet.R * 0.7, 0.6, { velocity: planet.vel });
  flare('glow', planet.pos, scaled(theme.a, 0.4), planet.R * 2.4, planet.R * (2.8 + 1.6 * u), 0.4, {
    velocity: planet.vel,
  });
  state.shake = Math.max(state.shake, 0.25 + 0.5 * u);
}

/* ---------- 第二段：炸開 ---------- */
function ignite(stage, center, R, theme, texture, quaternion, sunDir) {
  stage.phase = 'burst';
  stage.planet = null;
  stage.start.value = fxTime.value;
  stage.radius.value = R;
  stage.root.position.copy(center);
  stage.rays.visible = false;
  // 小行星離玩家遠時，光效以距離決定最小尺寸，才有足夠的份量
  const size = Math.max(R, camera.position.distanceTo(center) * 0.11);

  stage.shards.visible = !!texture;
  if (texture) {
    const { uniforms } = stage.shards.material;
    uniforms.map.value = texture;
    uniforms.sunDir.value.copy(sunDir);
    uniforms.molten.value.set(...theme.molten);
    stage.shards.quaternion.copy(quaternion);
    stage.shards.scale.setScalar(R);
  }
  stage.core.visible = true;
  stage.core.scale.setScalar(R * 0.8);
  stage.core.material.uniforms.molten.value.set(...theme.molten);
  stage.shell.visible = true;
  stage.shell.scale.setScalar(size);
  stage.shell.material.uniforms.tint.value.set(...theme.a);
  stage.discs.forEach((disc, i) => {
    disc.visible = true;
    disc.scale.setScalar(size * (i ? 5.5 : 9));
    velocity.set(i ? 0.9 : 0.12, i ? 0.35 : 1, i ? 0.4 : 0.15).normalize();
    disc.quaternion.setFromUnitVectors(FORWARD, velocity);
    disc.material.uniforms.tint.value.set(...(i ? theme.b : theme.a));
    disc.material.uniforms.seconds.value = i ? 2.4 : 4.2;
  });
  const embers = stage.embers.material.uniforms;
  stage.embers.visible = true;
  stage.embers.scale.setScalar(size);
  embers.colorA.value.set(...theme.a);
  embers.colorB.value.set(...theme.b);
  embers.twinkle.value = theme.icy ? 1 : 0.25;

  flare('glow', center, [1, 0.97, 0.9], size * 5, size * 13, 0.32);
  flare('glow', center, scaled(theme.a, 0.5), size * 2.2, size * 7, 1.1);
  flare('spark', center, scaled(theme.b, 0.55), size * 3, size * 11, 0.7);
  flare('ring', center, theme.b, size * 2, size * 16, 1.1);
  for (let i = 0; i < (theme.fires || 7); i++) {
    point.randomDirection().multiplyScalar(R * (0.5 + Math.random() * 1.1));
    velocity.copy(point).multiplyScalar(0.7);
    flare(
      'fire',
      point.add(center),
      theme.molten,
      R * 0.4,
      R * (1.2 + Math.random() * 1.3),
      0.8 + Math.random() * 0.9,
      {
        delay: Math.random() * 0.9,
        velocity,
      },
    );
  }
  for (let i = 0; i < (theme.clouds || 11); i++) {
    point.randomDirection().multiplyScalar(size * (0.3 + Math.random() * 1.5));
    velocity.copy(point).multiplyScalar(0.28);
    flare(
      'smoke',
      point.add(center),
      scaled(theme.smoke, 1.9),
      size * 1.5,
      size * (3.2 + Math.random() * 2.4),
      4 + Math.random() * 3.4,
      {
        delay: 0.15 + Math.random() * 0.5,
        velocity,
      },
    );
  }
  for (let i = 0; i < (theme.bolts || 0); i++) {
    point
      .randomDirection()
      .multiplyScalar(R * (1.8 + Math.random() * 2.2))
      .add(center);
    lightning(center, point, R * 0.018, theme.b, 0.35 + Math.random() * 0.6, 8, 0.12);
  }
  startShockwave(center, size * 14, 1.5);
}

export function breakPlanet(planet) {
  const stage = stages.find((one) => one.planet === planet) || stages[nextStage];
  ignite(
    stage,
    planet.pos,
    planet.R,
    THEMES[planet.id],
    planet.u.map.value,
    planet.mesh.getWorldQuaternion(new THREE.Quaternion()),
    planet.sunDir,
  );
}

/* 太陽的最終爆炸：沒有地殼，其餘演出相同。 */
export function breakSun(center, radius) {
  ignite(stages[0], center, radius, THEMES.sun, null);
  for (let wave = 1; wave <= 3; wave++)
    flare('ring', center, THEMES.sun.b, radius * 2, radius * (10 + wave * 5), 1.4, { delay: wave * 0.35 });
}

export function updatePlanetBreak(dt) {
  for (const stage of stages) {
    if (stage.phase === 'collapse') updateCollapse(stage, dt);
    else if (stage.phase === 'burst' && fxTime.value - stage.start.value > LIFE) stop(stage);
  }
}

export const setEmberScale = (pixelsPerUnit) => {
  for (const stage of stages) stage.embers.material.uniforms.pixelScale.value = pixelsPerUnit;
};
export const clearPlanetBreak = () => stages.forEach(stop);
