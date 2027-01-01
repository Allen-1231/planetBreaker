/* 玩家武器：機炮、熱度與炸彈。

   熱度的取捨：
   - 持續開火不會散熱，停火 COOL_DELAY 秒後才開始冷卻。
   - 熱度超過 HOT_ZONE 進入「熾熱」，傷害提高。
   - 升到 100% 會鎖住，直到降回 UNLOCK_AT 才能再開火。
   所以最佳打法是把熱度維持在熾熱區，並在鎖住前停手。 */
import { state } from '../core/state.js';
import { ORDER, SUN_R } from '../data/solarSystem.js';
import { bodies } from '../world/planets.js';
import { belt, rings } from '../world/asteroids.js';
import { burst, emit } from '../fx/particles.js';
import { ring } from '../fx/explosions.js';
import { PHIT, fwd, game, tmpA, tmpB, tmpC } from '../game/session.js';
import { clampN, shipE, tmpD, tmpE } from '../game/score.js';
import { touchMode } from '../input/input.js';
import { NB, NBUL, UPV, bPos, bulletAlive, spawnBullet } from './bullets.js';
import { boom, fieldHit } from './damage.js';
import { enemies, hurtEnemy } from './enemies.js';
import { boss } from './sunBoss.js';
import { findTarget } from './targeting.js';

export const HOT_ZONE = 0.6;
export const HOT_DAMAGE = 1.6;
const COOL_DELAY = 0.25;
const COOL_RATE = 0.45;
const UNLOCK_AT = 0.15;
const HEAT_PER_SHOT = 0.02;
const BULLET_DAMAGE = 11;
const BULLET_SPEED = 3000;
const CONVERGE_AT = 1100; // 兩側砲口在準星前方這個距離交會

function coolDown(dt) {
  game.sinceShot = (game.sinceShot || 0) + dt;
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

function bulletColor(hot) {
  if (hot) return [1.0, 0.5, 0.12];
  if (game.up.homing) return [0.75, 0.55, 1.0];
  if (game.up.pierce) return [0.5, 1.0, 0.7];
  return [0.3, 0.85, 1.0];
}

function fire() {
  const up = game.up;
  const hot = game.heat >= HOT_ZONE;
  game.cdFire = (0.135 - 0.04 * game.spool) * (1 - 0.22 * up.rapid);
  game.sinceShot = 0;
  game.shots++;
  game.heat +=
    HEAT_PER_SHOT * (1 - 0.2 * up.cool) * (1 - 0.12 * up.rapid) * (1 + 0.3 * up.twin + 0.12 * up.spread);
  state.shake = Math.max(state.shake, (0.07 + 0.09 * game.spool) * (hot ? 1.5 : 1));
  state.kick += 0.0042 + 0.003 * game.spool;

  // 有鎖定目標時瞄準它的預測位置，否則瞄準準星前方
  const target = tmpD.copy(game.pos).addScaledVector(fwd, CONVERGE_AT);
  if (game.lock) {
    const travel = game.pos.distanceTo(game.lock.p) / BULLET_SPEED;
    target.copy(game.lock.p).addScaledVector(game.lock.v, travel * 0.8);
  }
  const damage = BULLET_DAMAGE * (1 + 0.1 * up.rapid) * (hot ? HOT_DAMAGE : 1);
  const color = bulletColor(hot);
  const sides = up.twin ? [-1, 1] : [(game.side = -game.side)];
  const boltsPerSide = 1 + 2 * up.spread;
  for (const sideSign of sides) {
    const barrel = tmpA
      .set(sideSign * 1.9, -1.0, -2.4)
      .applyEuler(shipE)
      .add(game.pos);
    tmpC.copy(target).sub(barrel).normalize();
    tmpE.crossVectors(tmpC, UPV).normalize();
    for (let i = 0; i < boltsPerSide; i++) {
      const angle = (i - (boltsPerSide - 1) / 2) * 0.05;
      tmpB.copy(tmpC).addScaledVector(tmpE, angle).normalize().multiplyScalar(BULLET_SPEED);
      tmpB.x += (Math.random() - 0.5) * 4;
      tmpB.y += (Math.random() - 0.5) * 4;
      tmpB.z += (Math.random() - 0.5) * 4;
      spawnBullet(true, barrel, tmpB, 4.6, {
        pierce: up.pierce ? 2 : 0,
        home: up.homing,
        col: color,
        dmg: damage,
      });
    }
    // 砲口火光與拋殼
    emit(
      barrel.x + fwd.x * 1.5,
      barrel.y + fwd.y * 1.5,
      barrel.z + fwd.z * 1.5,
      game.vel.x,
      game.vel.y,
      game.vel.z,
      0.05,
      hot ? 4.6 : 3.6,
      ...color,
    );
    emit(
      barrel.x,
      barrel.y,
      barrel.z,
      game.vel.x + (Math.random() - 0.5) * 30 + sideSign * 22,
      game.vel.y + 14 + Math.random() * 10,
      game.vel.z + (Math.random() - 0.5) * 30,
      0.35,
      0.5,
      1,
      0.8,
      0.4,
    );
  }
  state.events.push({ type: 'shot', hot });

  if (game.heat >= 1) {
    game.heat = 1;
    game.overheat = true;
    state.events.push({ type: 'overheat' });
    if (up.vent) ventShockwave(up.vent);
  }
}

/* 強化「過熱衝擊波」：過熱瞬間震開附近敵人並清除敵彈。 */
function ventShockwave(level) {
  const radius = 300 + 120 * level;
  ring(game.pos, radius * 2, 0xffa040, 0.6);
  burst(game.pos, 50, radius, 2.4, 1, 0.6, 0.2, 0.7);
  for (const enemy of enemies) {
    if (enemy.alive && enemy.pos.distanceTo(game.pos) < radius + enemy.r) hurtEnemy(enemy, 90 * level);
  }
  for (let i = NB; i < NBUL; i++) {
    if (
      bulletAlive[i] &&
      Math.hypot(bPos[i * 3] - game.pos.x, bPos[i * 3 + 1] - game.pos.y, bPos[i * 3 + 2] - game.pos.z) <
        radius
    )
      bulletAlive[i] = 0;
  }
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
  bomb.vel.copy(fwd).multiplyScalar(480 + game.speed * 0.7);
  bomb.mesh.visible = true;
  state.kick += 0.02;
  state.events.push({ type: 'bombLaunch' });
}

function bombTouches(pos) {
  if (
    ORDER.some((id) => bodies[id].state === 'alive' && pos.distanceTo(bodies[id].pos) < bodies[id].R * PHIT)
  )
    return true;
  if (enemies.some((enemy) => enemy.alive && enemy.pos.distanceTo(pos) < enemy.r + 2)) return true;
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
  game.lock = active ? findTarget(0.075 + 0.04 * game.up.homing + (touchMode ? 0.05 : 0), 2600) : null;
  shipE.set(game.pitch, game.yaw, 0, 'YXZ');
  game.spool = clampN((game.spool || 0) + (firing ? dt / 0.8 : -dt * 2.2), 0, 1);

  // 保留不足一發的餘數，射速才不會隨畫面更新率改變
  game.cdFire = firing ? game.cdFire - dt : Math.max(0, game.cdFire - dt);
  let shots = 0;
  while (firing && game.cdFire <= 0 && !game.overheat && shots++ < 4) {
    const overshoot = game.cdFire;
    fire();
    game.cdFire += overshoot;
  }

  game.cdBomb -= dt;
  if (active && input.bomb && game.cdBomb <= 0 && game.bombs > 0) launchBomb();
  updateBomb(dt);
}
