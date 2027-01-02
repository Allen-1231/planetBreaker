/* 會自己運作的強化：蜂群飛彈、浮游砲、脈衝護盾，以及共用的傷害加成。 */
import { V3 } from '../core/scene.js';
import { state } from '../core/state.js';
import { POWER } from '../data/upgrades.js';
import { flare } from '../fx/flares.js';
import { STYLE } from '../fx/tracers.js';
import { comboMult } from '../game/score.js';
import { fwd, game } from '../game/session.js';
import { NB, NBUL, UPV, bPos, bulletAlive, spawnBullet } from './bullets.js';
import { enemies } from './enemies.js';

const right = new V3();
const up = new V3();
const start = new V3();
const velocity = new V3();
const wanted = new V3();

/* 連擊狂熱：倍率越高傷害越高。 */
export const comboPower = () => 1 + POWER.frenzyDamage * game.up.frenzy * (comboMult() - 1);

/* 清除半徑內的敵彈，回傳清掉幾發。 */
export function clearEnemyBullets(radius) {
  let cleared = 0;
  for (let i = NB; i < NBUL; i++) {
    if (!bulletAlive[i]) continue;
    const k = i * 3;
    start.set(bPos[k], bPos[k + 1], bPos[k + 2]);
    if (start.distanceTo(game.pos) > radius) continue;
    bulletAlive[i] = 0;
    cleared++;
    flare('spark', start, [0.5, 0.85, 1], 4, 22, 0.25);
  }
  return cleared;
}

/* 機炮每射一發呼叫一次；累積到指定發數就自動發射飛彈。 */
export function countSwarmShot() {
  if (!game.up.swarm || ++game.swarmCount < POWER.swarmEvery) return;
  game.swarmCount = 0;
  const amount = 1 + game.up.swarm;
  right.crossVectors(fwd, UPV).normalize();
  for (let i = 0; i < amount; i++) {
    const side = (i % 2 ? 1 : -1) * (1 + Math.floor(i / 2) * 0.5);
    start
      .copy(game.pos)
      .addScaledVector(right, side * 4)
      .addScaledVector(fwd, -2);
    velocity
      .copy(fwd)
      .addScaledVector(right, side * 0.42)
      .addScaledVector(UPV, 0.25)
      .normalize()
      .multiplyScalar(1150);
    spawnBullet(true, start, velocity, 3.2, {
      home: 3,
      dmg: POWER.swarmDamage * comboPower(),
      col: [1, 0.6, 0.25],
      style: STYLE.missile,
      w: 1.5,
      len: 42,
    });
  }
  state.events.push({ type: 'swarm' });
}

/* 浮游砲的目標：鎖定中的敵人 → 附近醒著的敵機 → 正在攻擊的行星。 */
function droneTarget() {
  if (game.lock) return game.lock.p;
  let nearest = null;
  let best = POWER.droneRange;
  for (const enemy of enemies) {
    if (!enemy.alive || !(enemy.awake || enemy.guard)) continue;
    const distance = enemy.pos.distanceTo(game.pos);
    if (distance < best) {
      best = distance;
      nearest = enemy;
    }
  }
  if (nearest) return nearest.pos;
  const planet = game.hitPl;
  return planet && planet.state === 'alive' && game.t - game.hitPlT < 4 ? planet.pos : null;
}

/* 浮游砲以彈簧跟隨的方式飄在座艙兩側，轉彎時會慢半拍。 */
function updateDrones(dt) {
  right.crossVectors(fwd, UPV).normalize();
  up.crossVectors(right, fwd);
  const target = droneTarget();
  game.drones.forEach((drone, index) => {
    const active = index < game.up.drone;
    drone.active = active;
    if (!active) return;
    const side = index ? -1 : 1;
    wanted
      .set(0, 0, 0)
      .addScaledVector(right, side * (7.6 + 0.5 * Math.sin(game.t * 1.3 + index)))
      .addScaledVector(up, 2.9 + 0.6 * Math.sin(game.t * 1.9 + index * 2))
      .addScaledVector(fwd, 15);
    drone.offset.lerp(wanted, 1 - Math.exp(-dt * 9));
    drone.kick *= Math.exp(-dt * 12);
    drone.aim.copy(fwd);
    if (!target) return;
    start.copy(game.pos).add(drone.offset);
    velocity.copy(target).sub(start).normalize();
    if (velocity.dot(fwd) < 0.2) return; // 不朝後方射擊，避免玩家看不到目標卻聽到槍聲
    drone.aim.copy(velocity);
    drone.reload -= dt;
    if (drone.reload > 0) return;
    drone.reload = POWER.droneInterval;
    drone.kick = 1;
    spawnBullet(true, start, velocity.multiplyScalar(3600), 2.2, {
      dmg: POWER.droneDamage * comboPower(),
      col: [0.55, 1, 0.8],
      w: 0.55,
      len: 70,
    });
  });
}

/* 護盾擋下一次攻擊時由 damage() 呼叫。 */
export function absorbWithShield() {
  if (!game.up.shield || game.shieldWait > 0) return false;
  game.shieldWait = POWER.shieldSeconds[game.up.shield];
  game.invuln = 0.35;
  state.events.push({ type: 'shieldHit' });
  return true;
}

export function updatePowers(dt) {
  if (game.up.shield && game.shieldWait > 0) {
    game.shieldWait -= dt;
    if (game.shieldWait <= 0) state.events.push({ type: 'shieldReady' });
  }
  updateDrones(dt);
}
