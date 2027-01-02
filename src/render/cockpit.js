/* 第一人稱看得到的東西：左右機炮、砲口火光、浮游砲與護盾。
   這裡只讀取遊戲狀態來擺放模型，不影響命中判定。 */
import * as THREE from 'three';
import { MUZZLE } from '../combat/weapons.js';
import { V3, camera, scene } from '../core/scene.js';
import { state } from '../core/state.js';
import { fxTime } from '../fx/clock.js';
import { game, mode } from '../game/session.js';
import { isScoped } from '../input/input.js';
import { createShipModel, fleetReady } from '../world/shipModels.js';

const EYE = new V3(0, 0.8, -0.9); // 鏡頭相對於戰機中心的位置，與 camera.js 相同
const GUN_SCALE = 0.95;

const rig = new THREE.Group();
rig.visible = false;
scene.add(rig);

/* 砲口火光：中央白熱，加上長短不一的尖刺。 */
function flashTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.translate(128, 128);
  ctx.globalCompositeOperation = 'lighter';
  const SPIKES = 11;
  for (let i = 0; i < SPIKES; i++) {
    const reach = i % 2 ? 62 : 122;
    const gradient = ctx.createLinearGradient(0, 0, reach, 0);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.35, 'rgba(120,205,255,0.8)');
    gradient.addColorStop(1, 'rgba(40,120,255,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(reach, 0);
    ctx.lineTo(0, 11);
    ctx.fill();
    ctx.rotate((Math.PI * 2) / SPIKES);
  }
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 50);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(0.5, 'rgba(160,225,255,0.65)');
  core.addColorStop(1, 'rgba(60,150,255,0)');
  ctx.fillStyle = core;
  ctx.fillRect(-128, -128, 256, 256);
  return new THREE.CanvasTexture(canvas);
}
const flashMaterial = new THREE.SpriteMaterial({
  map: flashTexture(),
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const COLD_FLASH = new THREE.Color(0.75, 1.15, 1.6);
const HOT_FLASH = new THREE.Color(1.7, 0.85, 0.35);

const guns = [];
const droneModels = [];

fleetReady.then(
  () => {
    for (const side of [-1, 1]) guns.push(createGun(side));
    for (let i = 0; i < 2; i++) {
      const model = createShipModel('drone');
      model.far.visible = false;
      model.root.visible = false;
      model.root.rotation.order = 'YXZ';
      scene.add(model.root);
      droneModels.push(model);
    }
  },
  () => {},
);

function createGun(side) {
  const model = createShipModel('gun');
  model.far.visible = false;
  model.root.scale.set(side * GUN_SCALE, GUN_SCALE, GUN_SCALE); // 左側直接鏡射右側的模型
  model.root.rotation.y = Math.PI;
  const holder = new THREE.Group();
  holder.add(model.root);
  const tip = new THREE.Box3().setFromObject(model.root).min.z; // 砲口在最前端
  model.root.position.z = -tip;
  const barrel = model.turrets[0];
  const barrelMaterial = model.hull.clone();
  barrel.traverse((part) => {
    if (part.isMesh && part.material === model.hull) part.material = barrelMaterial;
  });
  const flash = new THREE.Sprite(flashMaterial.clone());
  holder.add(flash);
  rig.add(holder);
  return { side, holder, barrel, barrelMaterial, flash, barrelHome: barrel.position.z, recoil: 0 };
}

/* 護盾：以玩家為中心的半透明蜂巢球面，只在擋下攻擊與充能完成時閃現。 */
const shieldUniforms = { now: fxTime, strength: { value: 0 } };
const shield = new THREE.Mesh(
  new THREE.SphereGeometry(14, 40, 28),
  new THREE.ShaderMaterial({
    uniforms: shieldUniforms,
    vertexShader:
      'varying vec3 vLocal; void main() { vLocal = position / 14.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 vLocal; uniform float now, strength;
      float hexEdge(vec2 p) {
        p = abs(mod(p, vec2(1.0, 1.732)) - vec2(0.5, 0.866));
        float a = max(p.x, dot(p, vec2(0.5, 0.866)));
        return smoothstep(0.43, 0.5, a);
      }
      void main() {
        vec2 grid = vec2(atan(vLocal.z, vLocal.x) * 11.459, asin(clamp(vLocal.y, -1.0, 1.0)) * 11.459);
        float web = hexEdge(grid) * 0.6 + 0.06;
        float sweep = 0.5 + 0.5 * sin(vLocal.y * 7.0 - now * 9.0);
        gl_FragColor = vec4(vec3(0.3, 0.75, 1.0) * web * (0.4 + sweep * 0.7) * strength, 1.0);
      }`,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  }),
);
shield.visible = false;
shield.renderOrder = 8;
scene.add(shield);

const sway = { x: 0, y: 0, z: 0, roll: 0 };
const follow = (key, goal, rate, dt) => {
  sway[key] += (goal - sway[key]) * (1 - Math.exp(-rate * dt));
};

/* 機炮比鏡頭慢半拍跟上，轉向、平移、加速都會產生慣性位移；靜止時緩慢浮動。 */
function updateSway(dt) {
  const t = game.t;
  follow('x', game.yawV * 0.12 + Math.sin(t * 0.9) * 0.035 + (game.dashT > 0 ? -game.dashX * 0.7 : 0), 9, dt);
  follow(
    'y',
    -game.pitchV * 0.12 + Math.sin(t * 1.3) * 0.045 + (game.dashT > 0 ? -game.dashY * 0.5 : 0),
    9,
    dt,
  );
  follow('z', game.boosting ? 0.75 : game.braking ? -0.35 : 0, 5, dt);
  follow('roll', -game.bank * 0.35, 6, dt);
  if (!game.boosting) return;
  sway.x += Math.sin(t * 71) * 0.004;
  sway.y += Math.sin(t * 83) * 0.005;
}

function updateGuns(dt, hot) {
  guns.forEach((gun, index) => {
    // recoil 由 weapons.js 設為 1，代表這一側剛開火
    game.recoil[index] *= Math.exp(-dt * 15);
    const kick = game.recoil[index];
    gun.holder.position.set(MUZZLE.x * gun.side - EYE.x, MUZZLE.y - EYE.y, MUZZLE.z - EYE.z + kick * 0.22);
    gun.holder.rotation.set(kick * 0.012, 0, 0);
    gun.barrel.position.z = gun.barrelHome - kick * 0.55;
    const heat = Math.max(0, game.heat - 0.35) / 0.65;
    const pulse = game.overheat ? 0.8 + 0.2 * Math.sin(game.t * 18) : 1;
    gun.barrelMaterial.emissive.setRGB(1.1 * heat * heat * pulse, 0.24 * heat * heat * pulse, 0.03 * heat);

    const burning = Math.max(0, kick - 0.35) / 0.65;
    gun.flash.visible = burning > 0.02;
    if (!gun.flash.visible) return;
    gun.flash.material.color.copy(hot ? HOT_FLASH : COLD_FLASH);
    gun.flash.material.opacity = burning;
    gun.flash.material.rotation = game.shots * 1.9;
    gun.flash.scale
      .set(2.6 + Math.random(), 1.7 + Math.random() * 0.8, 1)
      .multiplyScalar(0.5 + burning * 0.6);
  });
}

const facing = new V3();
function updateDroneModels(shown) {
  droneModels.forEach((model, index) => {
    const drone = game.drones[index];
    model.root.visible = shown && drone.active;
    if (!model.root.visible) return;
    model.root.position
      .copy(game.pos)
      .add(drone.offset)
      .addScaledVector(drone.aim, -drone.kick * 0.6);
    model.root.lookAt(facing.copy(model.root.position).add(drone.aim));
    for (const { sprite, size } of model.engines) sprite.scale.setScalar(size * (0.8 + 0.15 * Math.random()));
  });
}

export function updateCockpit(dt, hot) {
  const inside = ['play', 'ready', 'pause', 'pick'].includes(mode) && game.result !== 'lose';
  rig.visible = inside && !isScoped() && guns.length > 0;
  updateDroneModels(inside && !isScoped());
  state.shieldFlash = Math.max(0, state.shieldFlash - dt * 2.2);
  shield.visible = inside && state.shieldFlash > 0;
  shield.position.copy(camera.position);
  shieldUniforms.strength.value = state.shieldFlash;
  if (!rig.visible) return;
  updateSway(dt);
  rig.position.copy(camera.position);
  rig.quaternion.copy(camera.quaternion);
  rig.translateX(sway.x).translateY(sway.y).translateZ(sway.z);
  rig.rotateZ(sway.roll);
  updateGuns(dt, hot);
}
