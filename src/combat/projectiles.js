/* 子彈飛行與命中判定（玩家與敵方共用同一個物件池，前 NB 格是玩家的）。 */
import { state } from '../core/state.js';
import { V3 } from '../core/scene.js';
import { ORDER, SUN_R } from '../data/solarSystem.js';
import { bodies, addScar } from '../world/planets.js';
import { belt, rings } from '../world/asteroids.js';
import { burst, emit } from '../fx/particles.js';
import { flare } from '../fx/flares.js';
import { lightning } from '../fx/tracers.js';
import { POWER } from '../data/upgrades.js';
import { popDamage } from '../ui/damageNumbers.js';
import { PHIT, game } from '../game/session.js';
import { award } from '../game/score.js';
import {
  NB,
  NBUL,
  bChill,
  bDamage,
  bGhost,
  bHome,
  bKind,
  bLife,
  bPierce,
  bPos,
  bVel,
  bulletAlive,
} from './bullets.js';
import { damage, fieldHit, hitPlanet } from './damage.js';
import { enemies, hurtEnemy } from './enemies.js';
import { hullDistance } from './shipBody.js';
import { hitMeteor } from './meteors.js';
import { isExposed } from './planetAttacks.js';
import { boss, bossHit } from './sunBoss.js';

const MAX_STEP = 22; // 每小步最多前進的距離，避免高速子彈穿過目標
const DEFAULT_ENEMY_DAMAGE = [5, 7, 16]; // 依子彈種類（一般、散彈、重砲）
const RAIL = 3; // 玩家磁軌砲的 kind
const point = new V3();
const heading = new V3();
const toTarget = new V3();

/* 命中回饋：準星閃動，顏色依結果不同。 */
function markHit(kind) {
  game.shotsHit++;
  state.crossHit = 0.12;
  state.crossKind = kind;
}

/* 命中火花：大小隨距離放大，遠處打中也看得見。normal 是表面朝外的方向。 */
const normal = new V3();
function impact(rgb, strength) {
  const size = Math.max(7, Math.min(95, point.distanceTo(game.pos) * 0.055)) * strength;
  flare('spark', point, rgb, size * 0.5, size * 1.7, 0.16);
  flare('glow', point, rgb, size * 0.7, size * 0.3, 0.1);
  for (let n = 0; n < 4; n++) {
    const speed = size * (1.5 + Math.random() * 3.5);
    heading.randomDirection().multiplyScalar(0.7).add(normal).multiplyScalar(speed);
    emit(point.x, point.y, point.z, heading.x, heading.y, heading.z, 0.35, size * 0.055, ...rgb);
  }
}

/* 強化「電弧連鎖」：命中敵人後依序跳到最近的其他敵人。 */
function chainArc(source, dmg) {
  const struck = [source];
  for (let jump = 0; jump < game.up.arc; jump++) {
    const from = struck[struck.length - 1];
    let next = null;
    let nearest = POWER.arcReach;
    for (const enemy of enemies) {
      if (!enemy.alive || struck.includes(enemy)) continue;
      const distance = enemy.pos.distanceTo(from.pos) - enemy.r;
      if (distance < nearest) {
        nearest = distance;
        next = enemy;
      }
    }
    if (!next) return;
    lightning(from.pos, next.pos, 1.1, [0.5, 0.75, 1], 0.2, 7, 0.1);
    flare('spark', next.pos, [0.5, 0.8, 1], next.r * 0.6, next.r * 1.8, 0.2);
    struck.push(next);
    hurtEnemy(next, dmg * POWER.arcDamage);
  }
}

/* 把速度方向朝目標轉，最多轉 turnRate 弧度。 */
function steerBullet(i, target, turnRate) {
  const speed = Math.hypot(bVel[i * 3], bVel[i * 3 + 1], bVel[i * 3 + 2]);
  heading.set(bVel[i * 3], bVel[i * 3 + 1], bVel[i * 3 + 2]).divideScalar(speed);
  toTarget.set(target.x - bPos[i * 3], target.y - bPos[i * 3 + 1], target.z - bPos[i * 3 + 2]).normalize();
  const angle = heading.angleTo(toTarget);
  if (angle < 1e-3) return;
  heading
    .lerp(toTarget, Math.min(1, turnRate / angle))
    .normalize()
    .multiplyScalar(speed);
  bVel[i * 3] = heading.x;
  bVel[i * 3 + 1] = heading.y;
  bVel[i * 3 + 2] = heading.z;
}

/* 追蹤飛彈：找前方錐形範圍內角度最小的敵人；沒有敵人就飛向正在攻擊的行星。 */
function homingTarget(i) {
  heading.set(bVel[i * 3], bVel[i * 3 + 1], bVel[i * 3 + 2]).normalize();
  let best = null;
  let bestAngle = 0.9;
  const consider = (pos, maxDistance) => {
    toTarget.set(pos.x - bPos[i * 3], pos.y - bPos[i * 3 + 1], pos.z - bPos[i * 3 + 2]);
    const distance = toTarget.length();
    if (distance > maxDistance || distance < 12) return;
    const angle = toTarget.angleTo(heading);
    if (angle < bestAngle) {
      bestAngle = angle;
      best = pos;
    }
  };
  for (const enemy of enemies) if (enemy.alive) consider(enemy.pos, 1800);
  if (boss.alive && boss.stage === 2) consider(boss.pos, Infinity);
  const planet = game.hitPl;
  return best || (planet && planet.state === 'alive' ? planet.pos : null);
}

/* 貫穿彈命中後還能繼續飛；回傳 true 代表子彈消失。 */
function consume(i) {
  if (bPierce[i] > 0) {
    bPierce[i]--;
    return false;
  }
  return true;
}

function playerBulletHits(i) {
  for (const id of ORDER) {
    const planet = bodies[id];
    if (planet.state === 'dead' || point.distanceTo(planet.pos) >= planet.R * PHIT) continue;
    normal.copy(point).sub(planet.pos).normalize();
    if (planet.state === 'alive') {
      const weak = isExposed(planet);
      const heavy = bKind[i] === RAIL;
      const dealt = hitPlanet(planet, bDamage[i] * (1 + POWER.armorBonus * game.up.pierce));
      addScar(planet, point, (0.035 + 2.2 / planet.R) * (heavy ? 2 : 1));
      markHit(weak ? 'weak' : 'planet');
      award('proxScore', 1);
      state.events.push({ type: 'phit', weak });
      popDamage(planet, point, dealt, weak ? 'weak' : 'planet');
      impact(weak ? [1, 0.85, 0.3] : [1, 0.55, 0.25], (weak ? 1.35 : 1) * (heavy ? 2 : 1));
    }
    return true;
  }
  for (const enemy of enemies) {
    if (!enemy.alive || hullDistance(enemy, point) > 0) continue;
    markHit('enemy');
    normal.copy(point).sub(enemy.pos).normalize();
    impact([1, 0.7, 0.4], bKind[i] === RAIL ? 1.8 : 0.8);
    state.events.push({ type: 'tick' });
    popDamage(enemy, point, bDamage[i], 'enemy');
    hurtEnemy(enemy, bDamage[i]);
    if (game.up.arc) chainArc(enemy, bDamage[i]);
    return consume(i);
  }
  if (hitMeteor(point, bDamage[i])) {
    markHit('enemy');
    impact([1, 0.8, 0.5], 0.8);
    state.events.push({ type: 'tick' });
    return consume(i);
  }
  if (boss.alive && boss.pos.distanceTo(point) < SUN_R) {
    normal.copy(point).sub(boss.pos).normalize();
    const dealt = bDamage[i] * (1 + POWER.armorBonus * game.up.pierce);
    if (bossHit(dealt)) {
      state.crossKind = 'enemy';
      popDamage(boss, point, dealt, 'enemy');
      impact([1, 0.75, 0.3], 1.1);
      state.events.push({ type: 'tick' });
    } else impact([0.6, 0.8, 1], 0.9);
    return true;
  }
  if (fieldHit(belt, point, 2.5) || fieldHit(rings, point, 2.5)) {
    markHit('rock');
    burst(point, 6, 20, 1, 0.8, 0.72, 0.6, 0.4);
    return consume(i);
  }
  return false;
}

function enemyBulletHits(i) {
  if (!game.result && point.distanceTo(game.pos) < 6.5) {
    if (damage(bDamage[i] || DEFAULT_ENEMY_DAMAGE[bKind[i]], 'bullet')) {
      game.invuln = Math.max(game.invuln, 0.12);
      if (bChill[i]) game.chillT = 2;
      burst(game.pos, 6, 14, 0.8, 1, 0.5, 0.3, 0.4);
    }
    return true;
  }
  return ORDER.some((id) => bodies[id].state !== 'dead' && point.distanceTo(bodies[id].pos) < bodies[id].R);
}

export function updateProjectiles(dt) {
  for (let i = 0; i < NBUL; i++) {
    if (!bulletAlive[i]) continue;
    bLife[i] -= dt;
    if (bLife[i] <= 0) {
      bulletAlive[i] = 0;
      continue;
    }
    if (bGhost[i]) {
      for (let axis = 0; axis < 3; axis++) bPos[i * 3 + axis] += bVel[i * 3 + axis] * dt;
      continue;
    }
    const isPlayer = i < NB;
    if (bHome[i]) {
      const target = isPlayer ? homingTarget(i) : game.pos;
      if (target) steerBullet(i, target, (isPlayer ? 2.2 + 1.6 * bHome[i] : 1.5) * dt);
      if (!isPlayer) emit(bPos[i * 3], bPos[i * 3 + 1], bPos[i * 3 + 2], 0, 0, 0, 0.5, 5, 1, 0.55, 0.25);
    }
    const speed = Math.hypot(bVel[i * 3], bVel[i * 3 + 1], bVel[i * 3 + 2]);
    const steps = Math.max(1, Math.ceil((speed * dt) / MAX_STEP));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      bPos[i * 3] += bVel[i * 3] * h;
      bPos[i * 3 + 1] += bVel[i * 3 + 1] * h;
      bPos[i * 3 + 2] += bVel[i * 3 + 2] * h;
      point.set(bPos[i * 3], bPos[i * 3 + 1], bPos[i * 3 + 2]);
      if (isPlayer ? playerBulletHits(i) : enemyBulletHits(i)) {
        bulletAlive[i] = 0;
        break;
      }
    }
  }
}
