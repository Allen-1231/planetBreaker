/* 開發用：在主控台以 window.__game 操作遊戲，正式版建置不會包含這個檔案。 */
import { camera, renderer } from '../core/scene.js';
import { state } from '../core/state.js';
import { PLANET_ATTACKS } from '../data/planetAttacks.js';
import { bodies, sunPos } from '../world/planets.js';
import { updateParticles } from '../fx/particles.js';
import { updateFx } from '../fx/explosions.js';
import { updatePfx } from '../fx/pfx.js';
import { updatePlanetBreak } from '../fx/planetBreak.js';
import { bulletAlive } from '../combat/bullets.js';
import { enemies, hurtEnemy } from '../combat/enemies.js';
import { beams, blades, hazards, waves } from '../combat/attackField.js';
import { hitPlanet } from '../combat/damage.js';
import { meteors } from '../combat/meteors.js';
import { planetAttack } from '../combat/planetAttacks.js';
import { boss, bossHit, startBoss } from '../combat/sunBoss.js';
import { game, mode } from '../game/session.js';
import { handleEvents } from '../game/events.js';
import * as audioEngine from '../audio/engine.js';
import * as music from '../audio/music.js';
import { sfx } from '../audio/sfx.js';
import { autopilot } from './autopilot.js';
import { newGame, setMode, totalScore } from '../game/flow.js';
import { step } from '../game/step.js';
import { chooseUpgrade, offerUpgrades, selectUpgrade } from '../game/upgrades.js';

const IDLE = { yaw: 0, pitch: 0, thrust: 0, strafe: 0, lift: 0, boost: false, fire: false, bomb: false };

window.__game = {
  get game() {
    return game;
  },
  get mode() {
    return mode;
  },
  bodies,
  enemies,
  hazards,
  beams,
  blades,
  waves,
  meteors,
  planetAttack,
  hitPlanet,
  boss,
  state,
  renderer,
  camera,
  bulletAlive,
  IDLE,
  setMode,
  step,
  handleEvents,
  hurtEnemy,
  bossHit,
  startBoss,
  offerUpgrades,
  selectUpgrade,
  chooseUpgrade,
  PLANET_ATTACKS,

  /* 開新局並把玩家放在某顆行星旁，朝向它。 */
  place(id, distance) {
    newGame();
    const planet = bodies[id];
    const towardSun = sunPos.clone().sub(planet.pos).normalize();
    game.vel.copy(planet.vel);
    game.pos.copy(planet.pos).addScaledVector(towardSun, planet.R + distance);
    const look = planet.pos.clone().sub(game.pos);
    game.yaw = Math.atan2(-look.x, -look.z);
    game.pitch = Math.atan2(look.y, Math.hypot(look.x, look.z));
    setMode('play');
  },

  /* 不等畫面，直接快轉模擬。pilot 回傳每一步的操作。 */
  run(seconds, pilot) {
    for (let i = 0; i < seconds * 60 && !game.result; i++) {
      step(1 / 60, pilot ? pilot(game) : IDLE);
      handleEvents();
      if (mode === 'pick') {
        const choice = Math.floor(Math.random() * game.offer.length);
        chooseUpgrade(choice);
      }
      updateParticles(1 / 60);
      updateFx(1 / 60);
      updatePfx(1 / 60);
      updatePlanetBreak(1 / 60);
    }
    return {
      t: game.t,
      hull: Math.round(game.hull),
      destroyed: game.destroyed,
      hits: game.hitLog,
      result: game.result,
      score: Math.round(totalScore()),
    };
  },

  autopilot,
  audioEngine,
  music,
  sfx,
};
