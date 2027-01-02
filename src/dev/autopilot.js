/* 測試用的自動駕駛：依建議順序攻擊、維持距離、閃避招式、控制熱度。
   用來快轉模擬整場遊戲，檢查平衡與錯誤；不代表真人玩家的表現。 */
import { V3 } from '../core/scene.js';
import { SUN_R } from '../data/solarSystem.js';
import { bodies } from '../world/planets.js';
import { enemies } from '../combat/enemies.js';
import { hazards, waves } from '../combat/attackField.js';
import { meteors } from '../combat/meteors.js';
import { planetAttack } from '../combat/planetAttacks.js';
import { boss } from '../combat/sunBoss.js';
import { forwardOf } from '../game/session.js';

const PLANET_ORDER = ['mercury', 'mars', 'earth', 'venus', 'pluto', 'neptune', 'uranus', 'saturn', 'jupiter'];
const STILL = new V3();
const UP = new V3(0, 1, 0);
const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
const press = (error) => (Math.abs(error) < 12 ? 0 : Math.sign(error));
let cooling = false;

function chooseTarget(game) {
  let nearest = null;
  for (const enemy of enemies) {
    if (!enemy.alive || (!enemy.awake && !enemy.guard)) continue;
    const distance = enemy.pos.distanceTo(game.pos);
    const wanted = boss.alive && boss.stage === 1 ? enemy.guard : distance < 800;
    if (wanted && (!nearest || distance < nearest.distance)) {
      nearest = {
        pos: enemy.pos,
        vel: enemy.vel,
        radius: enemy.r,
        standoff: 550,
        distance,
        guard: enemy.guard,
      };
    }
  }
  if (nearest) return nearest;
  // 靠近的隕石與感應雷要先打掉
  for (const one of meteors) {
    const distance = one.alive ? one.pos.distanceTo(game.pos) : Infinity;
    if (distance < 420 && (!nearest || distance < nearest.distance))
      nearest = { pos: one.pos, vel: one.vel, radius: one.radius, standoff: 300, distance };
  }
  if (nearest) return nearest;
  if (boss.alive) return { pos: boss.pos, vel: STILL, radius: SUN_R, standoff: 1700, big: true };
  const id = PLANET_ORDER.find((name) => bodies[name].state === 'alive');
  return id && { pos: bodies[id].pos, vel: bodies[id].vel, radius: bodies[id].R, standoff: 750, big: true };
}

export function autopilot(game) {
  const input = {
    yaw: 0,
    pitch: 0,
    dyaw: 0,
    dpitch: 0,
    thrust: 0,
    strafe: 0,
    lift: 0,
    boost: false,
    dash: false,
    scoped: false,
    fire: false,
    bomb: false,
  };
  const target = chooseTarget(game);
  if (!target) return input;

  const offset = target.pos.clone().sub(game.pos);
  const surface = offset.length() - target.radius;
  const toTarget = offset.clone().normalize();

  // 瞄準預測位置
  const aim = offset.clone().addScaledVector(target.vel, offset.length() / 4200);
  const yawError = Math.atan2(
    Math.sin(Math.atan2(-aim.x, -aim.z) - game.yaw),
    Math.cos(Math.atan2(-aim.x, -aim.z) - game.yaw),
  );
  const pitchError = Math.atan2(aim.y, Math.hypot(aim.x, aim.z)) - game.pitch;
  input.dyaw = clamp(yawError * 0.25, 0.05);
  input.dpitch = clamp(pitchError * 0.25, 0.05);

  // 想要的相對速度 = 維持距離 + 側向閃避 + 遠離太近的天體
  const forward = forwardOf(game.yaw, game.pitch, new V3());
  const right = new V3().crossVectors(forward, UP).normalize();
  const up = new V3().crossVectors(right, forward);
  const wanted = toTarget.multiplyScalar(Math.max(-150, Math.min(520, (surface - target.standoff) * 0.5)));
  const attacked = planetAttack.phase === 'fire' || planetAttack.phase === 'charge' || hazards.length > 0;
  const sway = surface < 2500 ? (attacked ? 190 : 80) : 0;
  wanted.addScaledVector(right, sway * Math.sign(Math.sin(game.t * 1.9)));
  wanted.addScaledVector(up, sway * 0.7 * Math.sign(Math.cos(game.t * 1.3)));
  for (const body of [...Object.values(bodies), { pos: STILL, R: SUN_R * 1.5, state: 'alive' }]) {
    if (body.state === 'dead') continue;
    const away = game.pos.clone().sub(body.pos);
    const altitude = away.length() - body.R;
    if (altitude < 420) wanted.addScaledVector(away.normalize(), (420 - altitude) * 1.5);
  }
  const error = wanted.sub(game.vel.clone().sub(target.vel));
  input.thrust = press(error.dot(forward));
  input.strafe = press(error.dot(right));
  input.lift = press(error.dot(up));
  input.boost = error.dot(forward) > 180 && game.energy > 25;

  // 衝擊波即將到達時側閃
  const incoming = waves.some(
    (wave) => !wave.passed && (game.pos.distanceTo(wave.center) - wave.radius) / wave.speed < 0.14,
  );
  if (incoming) {
    input.strafe = input.strafe || 1;
    input.dash = true;
  }

  // 熱度快滿就停火，冷卻後再開
  if (game.heat > 0.94) cooling = true;
  if (game.heat < 0.3) cooling = false;
  const aligned =
    Math.hypot(yawError, pitchError) < Math.max(0.03, Math.atan(target.radius / offset.length()) * 0.8);
  input.fire = aligned && !cooling && surface < (target.big ? 4000 : 1800);
  input.bomb = aligned && (target.big || target.guard) && surface < 1000;
  return input;
}
