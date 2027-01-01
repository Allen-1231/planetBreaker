/* 玩家戰機的轉向、推進、引力與能量。 */
import { UPV } from '../combat/bullets.js';
import { damage, nearestPlanet } from '../combat/damage.js';
import { state } from '../core/state.js';
import { BELT_R, ORDER, PLANETS, SUN_R } from '../data/solarSystem.js';
import { burst, emit } from '../fx/particles.js';
import {
  ACC_BOOST,
  ACC_BRAKE,
  ACC_MAIN,
  ACC_SIDE,
  ENERGY_MAX,
  PITCH_RATE,
  SPEED_BASE,
  VMAX,
  VMAX_BOOST,
  YAW_RATE,
  forwardOf,
  fwd,
  game,
  refVel,
  tmpA,
  tmpAcc,
  tmpG,
  tmpRel,
} from '../game/session.js';
import { bodies } from '../world/planets.js';
import { gravityAt, tmpRt, tmpUp } from '../world/orbits.js';

export function steer(dt, input) {
  const smoothing = 1 - Math.exp(-dt * 14);
  game.yawV += (-input.yaw * YAW_RATE - game.yawV) * smoothing;
  game.pitchV += (input.pitch * PITCH_RATE - game.pitchV) * smoothing;
  game.yaw += game.yawV * dt + (input.dyaw || 0);
  const pitch = game.pitch + game.pitchV * dt + (input.dpitch || 0);
  game.pitch = Math.max(-1.45, Math.min(1.45, pitch));
}

export function updateFlight(dt, input) {
  steer(dt, input);
  const nearest = nearestPlanet();
  game.altInfo = nearest;
  const closeness =
    nearest.id === 'sun' ? Math.max(0, 1 - nearest.rel / 0.8) * 0.5 : Math.max(0, 1 - nearest.rel / 1.6);
  game.prox += (closeness - game.prox) * (1 - Math.exp(-dt * 4));

  // 被冰凍時推進力下降
  game.chillT = Math.max(0, (game.chillT || 0) - dt);
  const enginePower = game.chillT > 0 ? 0.45 : 1;
  game.boosting = input.boost && game.energy > 1.5;
  game.braking = input.thrust < 0 && !game.boosting;

  forwardOf(game.yaw, game.pitch, fwd);
  tmpRt.crossVectors(fwd, UPV);
  if (tmpRt.lengthSq() < 1e-6) tmpRt.set(1, 0, 0);
  tmpRt.normalize();
  tmpUp.crossVectors(tmpRt, fwd).normalize();

  tmpAcc.set(0, 0, 0);
  if (game.boosting) tmpAcc.addScaledVector(fwd, ACC_BOOST);
  else if (input.thrust > 0) tmpAcc.addScaledVector(fwd, ACC_MAIN);
  if (input.strafe) tmpAcc.addScaledVector(tmpRt, input.strafe * ACC_SIDE);
  if (input.lift) tmpAcc.addScaledVector(tmpUp, input.lift * ACC_SIDE);
  tmpAcc.multiplyScalar(enginePower);

  // 靠近行星時，煞車與速度顯示都以該行星為參考，玩家才能跟著它一起移動
  refVel.set(0, 0, 0);
  if (nearest.id !== 'sun' && nearest.rel < 8) refVel.copy(bodies[nearest.id].vel);
  if (game.braking) {
    tmpRel.copy(game.vel).sub(refVel);
    const speed = tmpRel.length();
    if (speed > 0.01)
      game.vel.addScaledVector(tmpRel, -Math.min(speed, ACC_BRAKE * enginePower * dt) / speed);
  }

  gravityAt(game.pos, tmpG);
  game.gmag = tmpG.length();
  game.vel.addScaledVector(tmpAcc.add(tmpG), dt);
  const speed = game.vel.length();
  const limit = game.boosting ? VMAX_BOOST : VMAX;
  if (speed > limit) game.vel.multiplyScalar(Math.max(limit / speed, 1 - 2.5 * dt));
  game.pos.addScaledVector(game.vel, dt);
  game.speed = game.vel.length();
  game.relV.copy(game.vel).sub(refVel);
  game.relSpeed = game.relV.length();

  const drive = game.up.drive;
  if (game.boosting) game.energy = Math.max(0, game.energy - 26 * (1 - 0.3 * drive) * dt);
  else game.energy = Math.min(ENERGY_MAX, game.energy + (5 + 14 * game.prox) * (1 + 0.4 * drive) * dt);
  game.proxScore += 40 * game.prox * game.prox * (game.speed / SPEED_BASE) * dt;
}

/* 撞上行星表面、大氣摩擦、靠近太陽，以及首次接近時的天體介紹。 */
export function checkSurroundings(dt) {
  for (const id of ORDER) {
    const planet = bodies[id];
    if (planet.state === 'dead') continue;
    const distance = game.pos.distanceTo(planet.pos);
    const surface = planet.R * 1.03;
    if (distance < surface + 2) {
      tmpA.copy(game.pos).sub(planet.pos).normalize();
      game.pos.copy(planet.pos).addScaledVector(tmpA, surface + 2);
      const inward = planet.vel.dot(tmpA) - game.vel.dot(tmpA);
      if (inward > 0) game.vel.addScaledVector(tmpA, inward * 1.35);
      if (damage(Math.min(45, 8 + Math.max(0, inward) * 0.08), 'planet'))
        burst(game.pos, 24, 30, 1.2, 1, 0.7, 0.35, 0.8);
    } else if (PLANETS[id].atm && id !== 'earth' && distance < planet.R * 1.075) {
      const depth = 1 - (distance - surface) / (planet.R * 0.045);
      game.hull -= 7 * depth * dt;
      state.shake = Math.max(state.shake, 0.45);
      state.redVig = Math.max(state.redVig, 0.5);
      const jitter = () => (Math.random() - 0.5) * 3;
      emit(
        game.pos.x + jitter(),
        game.pos.y + jitter(),
        game.pos.z + jitter(),
        -fwd.x * 40,
        6,
        -fwd.z * 40,
        0.4,
        0.7,
        1,
        0.55,
        0.2,
      );
      if (game.t - game.heatWarn > 3) {
        game.heatWarn = game.t;
        state.events.push({ type: 'heat', id });
      }
    }
    if (planet.state === 'alive' && !state.capSeen[id] && distance < planet.R * 4.2 && game.t > 2) {
      state.capSeen[id] = 1;
      state.events.push({ type: 'cap', key: id });
    }
  }
  const inBelt = Math.abs(Math.hypot(game.pos.x, game.pos.z) - BELT_R) < 400 && Math.abs(game.pos.y) < 200;
  if (inBelt && !state.capSeen.belt) {
    state.capSeen.belt = 1;
    state.events.push({ type: 'cap', key: 'belt' });
  }

  const sunDistance = game.pos.length();
  if (sunDistance < SUN_R + 20 && !game.result) {
    game.hull = 0;
    state.events.push({ type: 'sunburn' });
  }
  const fallSpeed = -game.vel.dot(game.pos) / Math.max(sunDistance, 1);
  if (sunDistance - SUN_R < 1300 && fallSpeed > 60 && game.t - (game.sunWarnT || -9) > 2.5) {
    game.sunWarnT = game.t;
    state.events.push({ type: 'sunWarn' });
  }
}
