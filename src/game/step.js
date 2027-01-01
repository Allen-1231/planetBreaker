/* 一個模擬步：只更新遊戲狀態，不碰畫面。順序會影響結果，調整時請留意。 */
import { state } from '../core/state.js';
import { ENERGY_MAX, game } from './session.js';
import { award, bump } from './score.js';
import { ORDER } from '../data/solarSystem.js';
import { bodies } from '../world/planets.js';
import { belt, rings } from '../world/asteroids.js';
import { orbs } from '../world/orbs.js';
import { updateOrbits } from '../world/orbits.js';
import { emit } from '../fx/particles.js';
import { updateDebris } from '../fx/debris.js';
import { checkSurroundings, updateFlight } from '../player/flight.js';
import { collideField, destroyPlanet, prepField, targetPlanet } from '../combat/damage.js';
import { updateDrones } from '../combat/enemies.js';
import { updatePlanetAttacks } from '../combat/planetAttacks.js';
import { updateProjectiles } from '../combat/projectiles.js';
import { startBoss, updateBoss } from '../combat/sunBoss.js';
import { updateWeapons } from '../combat/weapons.js';

export function step(dt, input) {
  if (!game) return;
  game.t += dt;
  prepField(belt);
  prepField(rings);

  updateFlight(dt, input);
  if (game.comboT > 0) {
    game.comboT -= dt;
    if (game.comboT <= 0) game.combo = 0;
  }
  updateOrbits(dt);
  updatePlanetCondition(dt);
  checkSurroundings(dt);
  collideField(belt, 2.6, 'rock');
  collideField(rings, 2.6, 'ring');
  collectOrbs(dt);

  updatePlanetAttacks(dt);
  updateBoss(dt);
  runTimers(dt);

  updateWeapons(dt, input);
  updateProjectiles(dt);
  updateDrones(dt);
  updateDebris(dt);

  if (game.invuln > 0) game.invuln -= dt;
  if (game.hull <= 0 && !game.result) {
    game.hull = 0;
    game.result = 'lose';
    game.endT = 1.8;
    state.events.push({ type: 'lose' });
  }
  game.tgt = targetPlanet();
}

/* 更新行星裂痕的程度；瀕死的行星倒數結束後崩解。 */
function updatePlanetCondition(dt) {
  for (const id of ORDER) {
    const planet = bodies[id];
    if (planet.state === 'dead') continue;
    if (planet.state === 'dying') {
      planet.dyingT -= dt;
      planet.u.dmg.value = 1;
      planet.u.flash.value = 0.5 + 0.5 * Math.sin(game.t * 40);
      for (let i = 0; i < 2; i++) {
        const offset = planet.scratch.randomDirection().multiplyScalar(planet.R).add(planet.pos);
        emit(offset.x, offset.y, offset.z, 0, 0, 0, 0.5, Math.max(2, planet.R * 0.05), 1, 0.55, 0.2);
      }
      if (planet.dyingT <= 0) destroyPlanet(planet);
    } else {
      const wear = 1 - planet.hp / planet.maxHp;
      planet.u.dmg.value += (wear - planet.u.dmg.value) * (1 - Math.exp(-dt * 6));
      planet.u.flash.value = Math.max(0, planet.u.flash.value - dt * 5);
    }
  }
}

function collectOrbs(dt) {
  for (const orb of orbs) {
    if (orb.got) continue;
    const position = orb.mesh.position;
    if (game.pos.distanceTo(position) < 70) position.lerp(game.pos, Math.min(1, dt * 4));
    if (game.pos.distanceTo(position) >= 12) continue;
    orb.got = true;
    orb.mesh.visible = false;
    game.orbs++;
    award('orbScore', 100);
    bump(1);
    game.energy = Math.min(ENERGY_MAX, game.energy + 35);
    if (game.orbs % 3 === 0) game.bombs++;
    state.events.push({ type: 'orb', p: position.clone() });
  }
}

/* 擊碎行星後隔一段時間才跳出強化選單或 Boss，讓玩家看完崩解。 */
function runTimers(dt) {
  if (game.pickT > 0) {
    game.pickT -= dt;
    if (game.pickT <= 0 && !game.result) state.events.push({ type: 'pick' });
  }
  if (game.bossT > 0) {
    game.bossT -= dt;
    if (game.bossT <= 0) startBoss();
  }
}
