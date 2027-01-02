/* 行星丟出的實體：隕石與感應雷。和子彈不同，它們有血量，玩家可以擊落。 */
import * as THREE from 'three';
import { V3, scene } from '../core/scene.js';
import { state } from '../core/state.js';
import { emit } from '../fx/particles.js';
import { explosion, flare } from '../fx/flares.js';
import { award, bump } from '../game/score.js';
import { game, refVel } from '../game/session.js';
import { rockGeo } from '../world/asteroids.js';
import { damage } from './damage.js';

const MAX = 28;
const MINE_TRIGGER = 80; // 感應距離，也是爆炸範圍
const MINE_FUSE = 0.5;

export const meteors = Array.from({ length: MAX }, () => ({
  alive: false,
  mine: false,
  pos: new V3(),
  vel: new V3(),
  spin: new V3(),
  radius: 1,
  hp: 1,
  life: 0,
  age: 0,
  fuse: -1, // 感應雷觸發後的倒數
  damage: 0,
  color: [1, 1, 1],
}));

/* 表面帶著自己的顏色微微發光，背光面才看得見。 */
function glowingMaterial(strength, options) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.6, ...options });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.0);
       totalEmissiveRadiance += vColor * (${strength.toFixed(2)} + rim * 0.9);`,
    );
  };
  material.customProgramCacheKey = () => `meteor-${strength}`;
  return material;
}
const crystal = new THREE.OctahedronGeometry(1, 0).scale(0.72, 1.35, 0.72);
const makeMesh = (geometry, material) => {
  const mesh = new THREE.InstancedMesh(geometry, material, MAX);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.setColorAt(0, new THREE.Color());
  scene.add(mesh);
  return mesh;
};
const rockMesh = makeMesh(rockGeo, glowingMaterial(0.05, { metalness: 0.1 }));
const mineMesh = makeMesh(crystal, glowingMaterial(0.12, { metalness: 0.3, flatShading: true }));

const toPlayer = new V3();
const placement = new THREE.Object3D();
const tint = new THREE.Color();

function spawn(options) {
  const slot = meteors.find((one) => !one.alive);
  if (!slot) return;
  slot.alive = true;
  slot.age = 0;
  slot.fuse = -1;
  slot.mine = !!options.mine;
  slot.pos.copy(options.pos);
  slot.vel.copy(options.vel);
  slot.spin.randomDirection().multiplyScalar(1.5 + Math.random() * 2);
  slot.radius = options.radius;
  slot.hp = options.hp;
  slot.life = options.life;
  slot.damage = options.damage;
  slot.color = options.color;
}
export const spawnMeteor = (options) => spawn({ hp: 34, life: 7.5, ...options });
export const spawnMine = (options) => spawn({ mine: true, hp: 22, life: 11, radius: 13, ...options });

function shatter(one, byPlayer) {
  one.alive = false;
  explosion(one.pos, one.radius * (one.mine ? 5 : 3.6), one.color);
  if (!byPlayer) return;
  award('rockScore', 30);
  bump(1);
  state.events.push({ type: 'meteorDown', p: one.pos.clone() });
}

/* 子彈（reach = 0）或爆炸（reach = 半徑）是否打中；有打中就扣血。 */
export function hitMeteor(point, amount, reach = 0) {
  let hit = false;
  for (const one of meteors) {
    if (!one.alive || one.pos.distanceTo(point) > one.radius * 1.25 + reach) continue;
    one.hp -= amount;
    hit = true;
    if (one.hp <= 0) shatter(one, true);
    if (!reach) break;
  }
  return hit;
}

function updateRock(one, dt, distance) {
  // 前 2.2 秒會微幅修正方向，之後直線飛行，橫移就能閃開
  if (one.age < 2.2) {
    const speed = one.vel.length();
    one.vel
      .normalize()
      .lerp(toPlayer, 0.5 * dt)
      .normalize()
      .multiplyScalar(speed);
  }
  for (let i = 0; i < 2; i++) {
    const jitter = () => (Math.random() - 0.5) * one.radius;
    emit(
      one.pos.x + jitter(),
      one.pos.y + jitter(),
      one.pos.z + jitter(),
      one.vel.x * 0.25,
      one.vel.y * 0.25,
      one.vel.z * 0.25,
      0.6,
      one.radius * 0.5,
      ...one.color,
    );
  }
  if (distance > one.radius + 5) return;
  damage(one.damage, 'planetAttack');
  shatter(one, false);
}

function updateMine(one, dt, distance) {
  one.vel.copy(refVel).addScaledVector(toPlayer, 62);
  if (one.fuse < 0) {
    if (distance > MINE_TRIGGER || one.age < 0.8) return;
    one.fuse = MINE_FUSE;
    state.events.push({ type: 'strikeMark' });
    return;
  }
  one.fuse -= dt;
  if (one.fuse > 0) return;
  if (distance < MINE_TRIGGER) damage(one.damage, 'planetAttack');
  flare('ring', one.pos, one.color, 10, MINE_TRIGGER * 2.2, 0.4);
  state.events.push({ type: 'strikeBlast' });
  shatter(one, false);
}

export function updateMeteors(dt) {
  for (const one of meteors) {
    if (!one.alive) continue;
    one.age += dt;
    if (one.age > one.life) {
      shatter(one, false);
      continue;
    }
    toPlayer.copy(game.pos).sub(one.pos);
    const distance = toPlayer.length();
    toPlayer.divideScalar(Math.max(distance, 1));
    if (one.mine) updateMine(one, dt, distance);
    else updateRock(one, dt, distance);
    one.pos.addScaledVector(one.vel, dt);
  }
}

export function syncMeteors() {
  let rocks = 0;
  let mines = 0;
  for (const one of meteors) {
    if (!one.alive) continue;
    const mesh = one.mine ? mineMesh : rockMesh;
    const index = one.mine ? mines++ : rocks++;
    const flashing = one.fuse >= 0 && Math.sin(one.age * 60) > 0;
    placement.position.copy(one.pos);
    placement.rotation.set(one.spin.x * one.age, one.spin.y * one.age, one.spin.z * one.age);
    placement.scale.setScalar(one.radius * Math.min(1, one.age * 4) * (flashing ? 1.25 : 1));
    placement.updateMatrix();
    mesh.setMatrixAt(index, placement.matrix);
    if (flashing) tint.setRGB(1, 1, 1);
    else tint.setRGB(...one.color).multiplyScalar(0.55); // 表面不能太亮，才看得出稜角
    mesh.setColorAt(index, tint);
  }
  rockMesh.count = rocks;
  mineMesh.count = mines;
  for (const mesh of [rockMesh, mineMesh]) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }
}

export function clearMeteors() {
  for (const one of meteors) one.alive = false;
}
