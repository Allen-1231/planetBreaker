/* 玩家戰機的飛行：轉向、推進、側閃、引力與能量。

   飛行輔助的想法：不直接推加速度，而是替「前後、左右、上下」三個方向
   各算出想要的速度，再以不同快慢追上去。
   - 有按鍵的方向追得快，所以反應俐落。
   - 放開後追得慢，戰機會帶著慣性漂一段才停。
   - 機鼻轉向時，原本的前進速度會變成側向速度，慢慢消退，形成甩尾。
   靠近行星時，以上速度都以行星為基準，玩家不必自己追著它跑。 */
import { UPV } from '../combat/bullets.js';
import { damage, nearestPlanet } from '../combat/damage.js';
import { clearEnemyBullets } from '../combat/powers.js';
import { V3 } from '../core/scene.js';
import { state } from '../core/state.js';
import { POWER } from '../data/upgrades.js';
import { BELT_R, ORDER, PLANETS, SUN_R } from '../data/solarSystem.js';
import { burst, emit } from '../fx/particles.js';
import { flare } from '../fx/flares.js';
import {
  ENERGY_MAX,
  FLIGHT,
  PITCH_RATE,
  SPEED_BASE,
  YAW_RATE,
  forwardOf,
  fwd,
  game,
  refVel,
  tmpA,
  tmpG,
} from '../game/session.js';
import { bodies } from '../world/planets.js';
import { gravityAt, tmpRt, tmpUp } from '../world/orbits.js';

const relative = new V3();
const DASH_SECONDS = 0.28;

export function steer(dt, input) {
  const smoothing = 1 - Math.exp(-dt * 14);
  game.yawV += (-input.yaw * YAW_RATE - game.yawV) * smoothing;
  game.pitchV += (input.pitch * PITCH_RATE - game.pitchV) * smoothing;
  const turn = game.yawV * dt + (input.dyaw || 0);
  game.yaw += turn;
  const pitch = game.pitch + game.pitchV * dt + (input.dpitch || 0);
  game.pitch = Math.max(-1.45, Math.min(1.45, pitch));

  // 側傾：轉彎與平移都會讓機身往同側倒，側閃時更明顯
  const yawRate = dt > 0 ? Math.max(-2.2, Math.min(2.2, turn / dt)) : 0;
  const lean = yawRate * 0.085 - input.strafe * 0.085 - (game.dashT > 0 ? game.dashX * 0.34 : 0);
  game.bank += (lean - game.bank) * (1 - Math.exp(-dt * (game.dashT > 0 ? 16 : 5)));
}

/* 某個方向的速度往目標值靠近；rate 越大反應越快。 */
const approach = (value, goal, rate, dt) => goal + (value - goal) * Math.exp(-rate * dt);

/* 側閃：按住平移方向時按下加速鍵。短暫無敵，可穿過衝擊波與彈幕。 */
function tryDash(input) {
  const pressed = input.dash && !game.dashHeld;
  game.dashHeld = input.dash;
  const x = input.dashX || input.strafe;
  const y = input.dashY || input.lift;
  const cost = FLIGHT.dashCost * (1 - POWER.driveSaving * game.up.drive);
  if (!pressed || (!x && !y) || game.dashWait > 0 || game.energy < cost || game.result) return;
  game.energy -= cost;
  game.dashT = DASH_SECONDS;
  game.dashWait = FLIGHT.dashWait;
  const length = Math.hypot(x, y);
  game.dashX = x / length;
  game.dashY = y / length;
  if (game.up.drive) clearEnemyBullets(POWER.driveClearRadius * game.up.drive);
  flare('ring', game.pos, [0.35, 0.75, 1], 6, 90, 0.35);
  state.events.push({ type: 'dash' });
}

function updateVelocity(dt, input, enginePower) {
  relative.copy(game.vel).sub(refVel);
  let forward = relative.dot(fwd);
  let sideways = relative.dot(tmpRt);
  let vertical = relative.dot(tmpUp);

  if (game.boosting) forward = approach(forward, FLIGHT.boost * enginePower, 2.6, dt);
  else if (input.thrust > 0) forward = approach(forward, FLIGHT.cruise * enginePower, 2.4, dt);
  else if (input.thrust < 0) forward = approach(forward, -FLIGHT.reverse * enginePower, 3.2, dt);
  else forward = approach(forward, 0, FLIGHT.coast, dt);

  if (game.dashT > 0) {
    sideways = game.dashX * FLIGHT.dash;
    vertical = game.dashY * FLIGHT.dash;
  } else {
    const limit = FLIGHT.strafe * enginePower;
    sideways = approach(sideways, input.strafe * limit, input.strafe ? 4.2 : FLIGHT.settle, dt);
    vertical = approach(vertical, input.lift * limit, input.lift ? 4.2 : FLIGHT.settle, dt);
  }
  relative
    .copy(fwd)
    .multiplyScalar(forward)
    .addScaledVector(tmpRt, sideways)
    .addScaledVector(tmpUp, vertical);
  game.vel.copy(refVel).add(relative);
}

export function updateFlight(dt, input) {
  game.dashWait = Math.max(0, game.dashWait - dt);
  game.dashT = Math.max(0, game.dashT - dt);
  tryDash(input);
  steer(dt, input);
  const nearest = nearestPlanet();
  game.altInfo = nearest;
  const closeness =
    nearest.id === 'sun' ? Math.max(0, 1 - nearest.rel / 0.8) * 0.5 : Math.max(0, 1 - nearest.rel / 1.6);
  game.prox += (closeness - game.prox) * (1 - Math.exp(-dt * 4));

  // 被冰凍時推進力下降
  game.chillT = Math.max(0, (game.chillT || 0) - dt);
  const enginePower = game.chillT > 0 ? 0.45 : 1;
  const wasBoosting = game.boosting;
  game.boosting = input.boost && game.energy > (wasBoosting ? 0.5 : 8);
  game.braking = input.thrust < 0 && !game.boosting;
  if (game.boosting && !wasBoosting) state.events.push({ type: 'boostStart' });

  forwardOf(game.yaw, game.pitch, fwd);
  tmpRt.crossVectors(fwd, UPV);
  if (tmpRt.lengthSq() < 1e-6) tmpRt.set(1, 0, 0);
  tmpRt.normalize();
  tmpUp.crossVectors(tmpRt, fwd).normalize();

  refVel.set(0, 0, 0);
  if (nearest.id !== 'sun' && nearest.rel < 8) refVel.copy(bodies[nearest.id].vel);
  updateVelocity(dt, input, enginePower);

  gravityAt(game.pos, tmpG);
  game.gmag = tmpG.length();
  game.vel.addScaledVector(tmpG, dt);
  game.pos.addScaledVector(game.vel, dt);
  game.speed = game.vel.length();
  game.relV.copy(game.vel).sub(refVel);
  game.relSpeed = game.relV.length();

  updateEnergy(dt);
  game.proxScore += 40 * game.prox * game.prox * (game.speed / SPEED_BASE) * dt;
}

/* 停止加速一小段時間後能量才開始回復，靠近行星回得更快。 */
function updateEnergy(dt) {
  const drive = game.up.drive;
  if (game.boosting) {
    game.energy = Math.max(0, game.energy - 24 * (1 - POWER.driveSaving * drive) * dt);
    game.restT = 0;
    return;
  }
  game.restT += dt;
  if (game.restT > 0.5) game.energy = Math.min(ENERGY_MAX, game.energy + (13 + 13 * game.prox) * dt);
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
