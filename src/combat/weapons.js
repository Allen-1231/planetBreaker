/* 玩家武器：機炮、開鏡磁軌砲、熱度與炸彈。

   熱度的取捨：
   - 持續開火不會散熱，停火 COOL_DELAY 秒後才開始冷卻。
   - 熱度進入熾熱區後，傷害提高。
   - 升到 100% 會鎖住，直到降回 UNLOCK_AT 才能再開火。
   所以最佳打法是把熱度維持在熾熱區，並在鎖住前停手。

   機炮與磁軌砲共用熱度：機炮適合近距離連射，磁軌砲單發重、飛行快，適合開鏡打遠處或破綻。 */
import { hullDistance } from './shipBody.js';
import { state } from '../core/state.js';
import { V3 } from '../core/scene.js';
import { POWER } from '../data/upgrades.js';
import { ORDER, SUN_R } from '../data/solarSystem.js';
import { bodies } from '../world/planets.js';
import { belt, rings } from '../world/asteroids.js';
import { emit } from '../fx/particles.js';
import { flare } from '../fx/flares.js';
import { STYLE, streak } from '../fx/tracers.js';
import { PHIT, fwd, game } from '../game/session.js';
import { clampN, shipE } from '../game/score.js';
import { touchMode } from '../input/input.js';
import { UPV, spawnBullet } from './bullets.js';
import { boom, fieldHit } from './damage.js';
import { enemies, hurtEnemy } from './enemies.js';
import { clearEnemyBullets, comboPower, countSwarmShot } from './powers.js';
import { boss } from './sunBoss.js';
import { findTarget } from './targeting.js';

const HOT_ZONE = 0.6;
const HOT_DAMAGE = 1.6;
const COOL_DELAY = 0.25;
const COOL_RATE = 0.45;
const UNLOCK_AT = 0.15;

const GUN = { damage: 11, speed: 4200, interval: 0.1, heat: 0.02, life: 3.2 };
const RAIL = { damage: 96, speed: 13000, interval: 0.8, heat: 0.14, life: 1, pierce: 4 };
const CONVERGE_AT = 1100; // 沒有鎖定目標時，兩側砲口在準星前方這個距離交會

/* 砲口相對於座艙的位置；render/cockpit.js 的機炮模型也對齊這一點。 */
export const MUZZLE = new V3(3.1, -1.05, -7.4);

export const hotZone = () => HOT_ZONE - POWER.coreZone * game.up.core;
export const hotDamage = () => HOT_DAMAGE + POWER.coreDamage * game.up.core;
const isHot = () => game.heat >= hotZone();

const target = new V3();
const barrel = new V3();
const direction = new V3();
const side = new V3();
const velocity = new V3();

function coolDown(dt) {
  game.sinceShot += dt;
  const bonus = 1 + 0.3 * game.up.cool;
  if (game.overheat) {
    game.heat = Math.max(0, game.heat - 0.42 * bonus * dt);
    if (game.heat <= UNLOCK_AT) {
      game.overheat = false;
      state.events.push({ type: 'gunReady' });
    }
  } else if (game.sinceShot > COOL_DELAY) {
    game.heat = Math.max(0, game.heat - COOL_RATE * bonus * dt);
  }
}

function addHeat(amount) {
  game.sinceShot = 0;
  game.heat += amount * (1 - 0.2 * game.up.cool);
  if (game.heat < 1) return;
  game.heat = 1;
  game.overheat = true;
  state.events.push({ type: 'overheat' });
  if (game.up.core) overheatBlast();
}

/* 有鎖定目標時瞄準它的預測位置，否則瞄準準星前方。 */
function aimPoint(bulletSpeed) {
  if (!game.lock) return target.copy(game.pos).addScaledVector(fwd, CONVERGE_AT);
  const travel = game.pos.distanceTo(game.lock.p) / bulletSpeed;
  return target.copy(game.lock.p).addScaledVector(game.lock.v, travel);
}

function muzzleOf(sideSign) {
  return barrel
    .set(MUZZLE.x * sideSign, MUZZLE.y, MUZZLE.z)
    .applyEuler(shipE)
    .add(game.pos);
}

function gunColor(hot) {
  if (hot) return [1.0, 0.5, 0.14];
  return game.up.pierce ? [0.4, 1.0, 0.75] : [0.3, 0.8, 1.0];
}

function fireGun() {
  const up = game.up;
  const hot = isHot();
  game.cdFire = GUN.interval * (1 - POWER.rapidRate * up.rapid);
  game.shots++;
  aimPoint(GUN.speed);
  const damage = GUN.damage * (hot ? hotDamage() : 1) * (up.twin ? POWER.twinDamage : 1) * comboPower();
  const sides = up.twin ? [-1, 1] : [(game.side = -game.side)];
  for (const sideSign of sides) {
    muzzleOf(sideSign);
    direction.copy(target).sub(barrel).normalize();
    side.crossVectors(direction, UPV).normalize();
    for (let i = -up.spread; i <= up.spread; i++) {
      velocity
        .copy(direction)
        .addScaledVector(side, i * POWER.spreadAngle)
        .normalize()
        .multiplyScalar(GUN.speed);
      spawnBullet(true, barrel, velocity, GUN.life, {
        pierce: 2 * up.pierce,
        dmg: damage * (i ? POWER.spreadDamage : 1),
        col: gunColor(hot),
        w: (hot ? 1.7 : 1.35) * (i ? 0.65 : 1),
        len: 360,
      });
    }
    game.recoil[sideSign < 0 ? 0 : 1] = 1;
    ejectSpark(sideSign);
  }
  state.kick += hot ? 0.0034 : 0.0022;
  state.shake = Math.max(state.shake, hot ? 0.13 : 0.08);
  state.events.push({ type: 'shot', hot });
  countSwarmShot();
  addHeat(GUN.heat * (1 - 0.1 * up.rapid) * (1 + 0.25 * up.twin + 0.1 * up.spread));
}

/* 砲口側面噴出的火星，跟著戰機一起移動。 */
function ejectSpark(sideSign) {
  for (let i = 0; i < 2; i++) {
    const { vel } = game;
    emit(
      barrel.x,
      barrel.y,
      barrel.z,
      vel.x + side.x * sideSign * (25 + Math.random() * 30) + (Math.random() - 0.5) * 24,
      vel.y + 10 + Math.random() * 18,
      vel.z + side.z * sideSign * (25 + Math.random() * 30) + (Math.random() - 0.5) * 24,
      0.22,
      0.16,
      1,
      0.75,
      0.35,
    );
  }
}

/* 開鏡時改用磁軌砲：單發重擊，彈道瞬間貫穿整條直線。 */
function fireRail() {
  const level = game.up.rail;
  const hot = isHot();
  game.cdFire = RAIL.interval * (1 - POWER.railReload * level);
  game.shots++;
  aimPoint(RAIL.speed);
  barrel.copy(game.pos).addScaledVector(fwd, 6);
  barrel.y -= 1.2;
  direction.copy(target).sub(barrel).normalize();
  velocity.copy(direction).multiplyScalar(RAIL.speed);
  spawnBullet(true, barrel, velocity, RAIL.life, {
    pierce: RAIL.pierce,
    dmg: RAIL.damage * (1 + POWER.railDamage * level) * (hot ? hotDamage() : 1) * comboPower(),
    col: hot ? [1, 0.55, 0.2] : [0.55, 0.75, 1],
    w: 2.2,
    len: 420,
    kind: 3,
  });
  const end = velocity.copy(barrel).addScaledVector(direction, 5000);
  streak(barrel, end, 1.1, hot ? [0.9, 0.42, 0.14] : [0.3, 0.5, 1], 0.45, STYLE.beam);
  state.kick += 0.03;
  state.shake = Math.max(state.shake, 1.1);
  state.events.push({ type: 'railShot' });
  addHeat(RAIL.heat);
}

/* 強化「過載核心」：過熱瞬間震開附近敵人並清除敵彈。 */
function overheatBlast() {
  const radius = POWER.coreRadius;
  flare('ring', game.pos, [1, 0.6, 0.25], 30, radius * 2.2, 0.6);
  flare('glow', game.pos, [1, 0.55, 0.2], 60, radius, 0.35);
  for (const enemy of enemies)
    if (enemy.alive && hullDistance(enemy, game.pos) < radius) hurtEnemy(enemy, 110 * game.up.core);
  clearEnemyBullets(radius);
  state.shake = Math.max(state.shake, 0.9);
  state.events.push({ type: 'boom' });
}

function launchBomb() {
  const bomb = game.bomb;
  game.cdBomb = 1.2;
  game.bombs--;
  bomb.alive = true;
  bomb.life = 3.2;
  bomb.pos.copy(game.pos).addScaledVector(fwd, 8);
  bomb.vel.copy(fwd).multiplyScalar(620 + game.speed * 0.7);
  bomb.mesh.visible = true;
  state.kick += 0.02;
  state.events.push({ type: 'bombLaunch' });
}

function bombTouches(pos) {
  if (
    ORDER.some((id) => bodies[id].state === 'alive' && pos.distanceTo(bodies[id].pos) < bodies[id].R * PHIT)
  )
    return true;
  if (enemies.some((enemy) => enemy.alive && hullDistance(enemy, pos) < 2)) return true;
  if (boss.alive && boss.pos.distanceTo(pos) < SUN_R) return true;
  return fieldHit(belt, pos, 3) > 0 || fieldHit(rings, pos, 3) > 0;
}

function updateBomb(dt) {
  const bomb = game.bomb;
  if (!bomb.alive) return;
  bomb.life -= dt;
  // 速度很快，分段前進才不會穿過小目標
  const steps = Math.max(1, Math.ceil((bomb.vel.length() * dt) / 30));
  let exploded = false;
  for (let s = 0; s < steps && !exploded; s++) {
    bomb.pos.addScaledVector(bomb.vel, dt / steps);
    exploded = bombTouches(bomb.pos);
  }
  bomb.mesh.position.copy(bomb.pos);
  emit(bomb.pos.x, bomb.pos.y, bomb.pos.z, 0, 0, 0, 0.35, 2.0, 1, 0.7, 0.3);
  if (exploded || bomb.life <= 0) {
    bomb.alive = false;
    bomb.mesh.visible = false;
    boom(bomb.pos, 150 * (1 + 0.3 * game.up.bomb), 420 * (1 + 0.4 * game.up.bomb));
  }
}

export function updateWeapons(dt, input) {
  coolDown(dt);
  const active = !game.result;
  const firing = active && input.fire && !game.overheat;
  game.lock = active ? findTarget(0.075 + (touchMode ? 0.05 : 0), input.scoped ? 5200 : 2600) : null;
  shipE.set(game.pitch, game.yaw, 0, 'YXZ');

  // 保留不足一發的餘數，射速才不會隨畫面更新率改變
  game.cdFire = firing ? game.cdFire - dt : Math.max(0, game.cdFire - dt);
  let shots = 0;
  while (firing && game.cdFire <= 0 && !game.overheat && shots++ < 4) {
    const overshoot = game.cdFire;
    if (input.scoped) fireRail();
    else fireGun();
    game.cdFire += overshoot;
  }
  game.railReady = input.scoped ? 1 - clampN(game.cdFire / RAIL.interval, 0, 1) : 1;

  game.cdBomb -= dt;
  if (active && input.bomb && game.cdBomb <= 0 && game.bombs > 0) launchBomb();
  updateBomb(dt);
}
