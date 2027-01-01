import * as THREE from 'three';
import { V3 } from '../core/scene.js';
import { ORDER } from '../data/solarSystem.js';
import { bodies } from '../world/planets.js';

/* ---------- game state ---------- */
export let mode = 'menu'; // menu | brief | ready | play | pick | pause | over
export let game = null;
export const HULL_MAX = 100,
  ENERGY_MAX = 100;
export const SPEED_BASE = 300,
  SPEED_BOOST = 700,
  SPEED_CRUISE = 300,
  SPEED_IDLE = 130,
  STRAFE_V = 150,
  LIFT_V = 120,
  ACC_MAIN = 190,
  ACC_BOOST = 520,
  ACC_SIDE = 130,
  ACC_BRAKE = 240,
  VMAX = 800,
  VMAX_BOOST = 1150,
  MU_SUN = 9.77e6,
  GRAVITY_SCALE = 3.6,
  YAW_RATE = 0.8,
  PITCH_RATE = 0.65,
  FPFOV = 74,
  MSENS = 0.0008,
  SCOPE_FOV = 19,
  PHIT = 0.92;
export const KMS = 0.1;
export const GRAV = {
  mercury: 3.7,
  venus: 8.9,
  earth: 9.8,
  mars: 3.7,
  jupiter: 24.8,
  saturn: 10.4,
  uranus: 8.9,
  neptune: 11.2,
  pluto: 0.62,
};
export const tmpAcc = new V3(),
  tmpG = new V3(),
  tmpRel = new V3(),
  refVel = new V3(),
  gGrav = new V3();
export const PLANET_REWARDS = {
  mercury: { drones: 3, score: 1200 },
  venus: { drones: 4, score: 1800 },
  earth: { drones: 5, score: 1500 },
  mars: { drones: 3, score: 1000 },
  jupiter: { drones: 8, score: 3500 },
  saturn: { drones: 7, score: 3000 },
  uranus: { drones: 5, score: 2200 },
  neptune: { drones: 6, score: 2500 },
  pluto: { drones: 4, score: 2000 },
};
export const DESTROY_NEWS = {
  mercury: '水星被擊碎。它本來就繞太陽太近，現在終於不用再被烤了。',
  venus: '金星被擊碎。這下不用再擔心它的酸雨了。',
  earth: '地球被擊碎。保險公司：天災不理賠，這是你炸的。',
  mars: '火星被擊碎。火星人（如果有的話）：我們才剛搬來。',
  jupiter: '木星被擊碎，大紅斑終於不再是問題。',
  saturn: '土星被擊碎，環變成了一條漂亮的碎石帶。',
  uranus: '天王星被擊碎。這次不是側躺，是躺平。',
  neptune: '海王星被擊碎。太陽系最後的藍色也消失了。',
  pluto: '冥王星被擊碎。這次連「矮行星」的身分都不用爭了。',
};
export const fwd = new V3(),
  tmpA = new V3(),
  tmpB = new V3(),
  tmpC = new V3(),
  qTmp = new THREE.Quaternion();
export function forwardOf(yaw, pitch, out) {
  const cp = Math.cos(pitch);
  return out.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
}

/* planets as targets */
ORDER.forEach(function (id) {
  const B = bodies[id];
  B.hp = 1;
  B.maxHp = 1;
  B.state = 'alive';
  B.dyingT = 0;
  B.u.dmg = { value: 0 };
  B.u.flash = { value: 0 };
});
export function setGame(value) {
  game = value;
}

export function assignMode(value) {
  mode = value;
}
