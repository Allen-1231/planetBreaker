/* 子彈飛行與命中判定（玩家與敵方共用同一個物件池，前 NB 格是玩家的）。 */
import { state } from '../core/state.js';
import { V3 } from '../core/scene.js';
import { ORDER, SUN_R } from '../data/solarSystem.js';
import { bodies, addScar } from '../world/planets.js';
import { belt, rings } from '../world/asteroids.js';
import { burst, emit } from '../fx/particles.js';
import { pfx } from '../fx/breakup.js';
import * as THREE from 'three';
import { PHIT, game } from '../game/session.js';
import { award } from '../game/score.js';
import {
  NB,
  NBUL,
  bChill,
  bDamage,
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
import { isExposed } from './planetAttacks.js';
import { boss, bossHit } from './sunBoss.js';

const MAX_STEP = 22; // 每小步最多前進的距離，避免高速子彈穿過目標
const DEFAULT_ENEMY_DAMAGE = [5, 7, 16]; // 依子彈種類（一般、散彈、重砲）
const point = new V3();
const heading = new V3();
const toTarget = new V3();

/* 命中回饋：準星閃動，顏色依結果不同。 */
function markHit(kind) {
  game.shotsHit++;
  state.crossHit = 0.12;
  state.crossKind = kind;
}

/* 強化「電弧連鎖」：命中敵人後跳到附近另一台。 */
function chainArc(source, dmg) {
  const reach = 260 + 80 * game.up.arc;
  let next = null;
  let nearest = reach;
  for (const enemy of enemies) {
    if (!enemy.alive || enemy === source) continue;
    const distance = enemy.pos.distanceTo(source.pos) - enemy.r;
    if (distance < nearest) {
      nearest = distance;
      next = enemy;
    }
  }
  if (!next) return;
  const geometry = new THREE.BufferGeometry().setFromPoints([source.pos.clone(), next.pos.clone()]);
  pfx({ lines: true, geoObj: geometry, col: 0x9fd8ff, op: 1, pos: new V3(), s0: 1, s1: 1, dur: 0.16 });
  hurtEnemy(next, dmg * 0.5 * game.up.arc);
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

/* 導引光束：找前方錐形範圍內角度最小的目標。 */
function homingTarget(i) {
  heading.set(bVel[i * 3], bVel[i * 3 + 1], bVel[i * 3 + 2]).normalize();
  let best = null;
  let bestAngle = 0.42;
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
  return best;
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
    if (planet.state === 'alive') {
      const weak = isExposed(planet);
      hitPlanet(planet, bDamage[i]);
      addScar(planet, point, 0.035 + 2.2 / planet.R);
      markHit(weak ? 'weak' : 'planet');
      award('proxScore', 1);
      state.events.push({ type: 'phit', weak });
      if (weak) burst(point, 4, planet.R * 0.5, Math.max(2, planet.R * 0.02), 1, 0.85, 0.3, 0.45);
    }
    burst(point, 4, Math.max(26, planet.R * 0.25), Math.max(1.5, planet.R * 0.014), 1, 0.6, 0.35, 0.4);
    return true;
  }
  for (const enemy of enemies) {
    if (!enemy.alive || enemy.pos.distanceTo(point) >= enemy.r) continue;
    markHit('enemy');
    burst(point, 5, 26, 0.9, 1, 0.7, 0.4, 0.3);
    state.events.push({ type: 'tick' });
    hurtEnemy(enemy, bDamage[i]);
    if (game.up.arc) chainArc(enemy, bDamage[i]);
    return consume(i);
  }
  if (boss.alive && boss.pos.distanceTo(point) < SUN_R) {
    if (bossHit(bDamage[i])) {
      state.crossKind = 'enemy';
      burst(point, 4, 40, 2, 1, 0.6, 0.25, 0.4);
      state.events.push({ type: 'tick' });
    } else burst(point, 3, 30, 2, 0.6, 0.8, 1, 0.3);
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
