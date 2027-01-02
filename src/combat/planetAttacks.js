/* 行星主動攻擊的流程。

   同一時間只有一顆行星出手，流程固定為：
     idle（冷卻）→ charge（蓄力預警）→ fire（攻擊）→ exposed（破綻，傷害加倍）→ idle
   各招式的內容在 attackKinds.js，數值與文字在 data/planetAttacks.js。 */
import { state } from '../core/state.js';
import { ATTACK_TIMING, LONG_RANGE_ATTACK, PLANET_ATTACKS } from '../data/planetAttacks.js';
import { ORDER, PLANETS } from '../data/solarSystem.js';
import { flare } from '../fx/flares.js';
import { emit } from '../fx/particles.js';
import { HULL_MAX, game } from '../game/session.js';
import { bodies } from '../world/planets.js';
import { V3 } from '../core/scene.js';
import { aimFrame, clearField, frame, hazards, softGlow, surfaceDistance } from './attackField.js';
import { ATTACK_KINDS, updateHazards } from './attackKinds.js';

export const planetAttack = {
  planet: null,
  phase: 'idle',
  time: 0, // 目前階段已經過的秒數
  duration: 1, // 目前階段的總秒數
  cooldown: 0,
  spec: null,
  turn: 0, // 一般招式輪流用
  ultimate: false, // 目前這招是不是終極技
  data: {}, // 各招式自己的暫存資料
};

const offset = new V3();

export const isExposed = (planet) => planetAttack.phase === 'exposed' && planetAttack.planet === planet;

/* 玩家對這顆行星的傷害倍率。強化「弱點獵手」會再提高破綻期間的倍率。 */
export function planetDamageMultiplier(planet) {
  return isExposed(planet) ? ATTACK_TIMING.exposedMultiplier + 0.5 * game.up.hunter : 1;
}

export function resetPlanetAttacks() {
  stopAttack();
  hazards.length = 0;
  planetAttack.turn = 0;
  planetAttack.ultimate = false;
  planetAttack.cooldown = 2;
  planetAttack.planet = null;
}

/* 行星死亡或離開射程時中止目前的攻擊。 */
export function stopAttack() {
  const a = planetAttack;
  if (a.planet) a.planet.u.charge.value = 0;
  clearField();
  a.phase = 'idle';
  a.time = 0;
  a.spec = null;
  a.data = {};
}

/* 由誰攻擊：優先選最近正在被打的行星，否則選玩家附近的行星。 */
function chooseAttacker() {
  if (game.hitPl && game.hitPl.state === 'alive' && game.t - game.hitPlT < 5) return game.hitPl;
  let nearest = null;
  let nearestDistance = Infinity;
  for (const id of ORDER) {
    const planet = bodies[id];
    if (planet.state !== 'alive') continue;
    const distance = surfaceDistance(planet);
    if (distance < Math.max(1100, planet.R * 4) && distance < nearestDistance) {
      nearest = planet;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/* 狂暴後終極技與一般招式交替出現。 */
function chooseAttack(a, planet) {
  const { normal, ultimate } = PLANET_ATTACKS[planet.id];
  const far = surfaceDistance(planet) > 2600;
  a.ultimate = !far && a.enraged && !a.ultimate;
  if (far) return LONG_RANGE_ATTACK;
  return a.ultimate ? ultimate : normal[a.turn++ % normal.length];
}

function beginCharge(planet) {
  const a = planetAttack;
  a.planet = planet;
  a.phase = 'charge';
  a.time = 0;
  a.enraged = planet.hp < planet.maxHp * ATTACK_TIMING.enragedBelow;
  a.data = {};
  a.spec = chooseAttack(a, planet);
  a.duration = a.ultimate ? ATTACK_TIMING.ultimateCharge : ATTACK_TIMING.charge * (a.enraged ? 0.8 : 1);
  planet.u.chargeColor.value.set(...a.spec.color);

  // 向內收縮的光圈：不論行星多遠，都能看出它正在集氣
  const options = { velocity: planet.vel };
  const pulses = a.ultimate ? 6 : 4;
  for (let i = 0; i < pulses; i++) {
    const delay = (i / pulses) * a.duration * 0.75;
    flare('ring', planet.pos, a.spec.color, planet.R * 6.5, planet.R * 2, a.duration * 0.4, {
      ...options,
      delay,
    });
  }
  flare('glow', planet.pos, softGlow(a.spec.color, planet), planet.R * 3, planet.R * 5, a.duration, options);
  state.events.push({ type: 'planetCharge', id: planet.id, seconds: a.duration, ultimate: a.ultimate });
}

/* 蓄力期間，能量從四周匯聚到行星面向玩家的一側。 */
function gatherEnergy(a) {
  const { planet, spec } = a;
  const progress = a.time / a.duration;
  aimFrame(planet, 0);
  const amount = a.ultimate ? 6 : 3;
  for (let i = 0; i < amount; i++) {
    offset.randomDirection().multiplyScalar(planet.R * (1 + Math.random() * 1.2));
    const { muzzle } = frame;
    emit(
      muzzle.x + offset.x,
      muzzle.y + offset.y,
      muzzle.z + offset.z,
      planet.vel.x - offset.x * 2,
      planet.vel.y - offset.y * 2,
      planet.vel.z - offset.z * 2,
      0.48,
      Math.max(3, planet.R * 0.045),
      ...spec.color,
    );
  }
  a.data.nextGlow ??= 0;
  if (a.time < a.data.nextGlow) return;
  a.data.nextGlow += 0.09;
  const size = Math.max(40, planet.R * 0.9) * (0.25 + progress);
  flare('glow', frame.muzzle, softGlow(spec.color, planet), size, size * 1.15, 0.2, { velocity: planet.vel });
}

export function updatePlanetAttacks(dt) {
  const a = planetAttack;
  updateHazards(dt);
  if (a.planet && a.planet.state !== 'alive' && a.phase !== 'idle') stopAttack();
  if (game.result) {
    stopAttack();
    return;
  }

  if (a.phase === 'idle') {
    a.cooldown -= dt;
    if (a.cooldown > 0 || game.t < ATTACK_TIMING.firstAttackAt) return;
    const attacker = chooseAttacker();
    if (attacker) beginCharge(attacker);
    return;
  }

  a.time += dt;
  const kind = ATTACK_KINDS[a.spec.kind];
  const glow = a.planet.u.charge;
  if (a.phase === 'charge') {
    glow.value = Math.min(1, a.time / a.duration);
    gatherEnergy(a);
    if (kind.charging) kind.charging(a);
    if (a.time >= a.duration) {
      a.phase = 'fire';
      a.time = 0;
      a.hullBefore = game.hull;
      kind.start(a);
      state.shake = Math.max(state.shake, 0.7);
    }
  } else if (a.phase === 'fire') {
    glow.value = 0.75;
    if (kind.update(a, dt)) expose(a);
  } else if (a.phase === 'exposed') {
    glow.value = 0.55 + 0.35 * Math.sin(a.time * 12);
    if (a.time >= a.duration) {
      const { enraged } = a;
      stopAttack();
      a.cooldown = ATTACK_TIMING.cooldown * (enraged ? ATTACK_TIMING.enragedSpeed : 1);
    }
  }
}

/* 攻擊結束，行星露出破綻。 */
function expose(a) {
  const { planet } = a;
  clearField();
  a.dodged = game.hull >= a.hullBefore && game.hull > 0;
  if (a.dodged) game.hull = Math.min(HULL_MAX, game.hull + ATTACK_TIMING.dodgeRepair);
  a.phase = 'exposed';
  a.time = 0;
  a.duration = (a.ultimate ? ATTACK_TIMING.ultimateExposed : ATTACK_TIMING.exposed) + 0.5 * game.up.hunter;
  planet.u.chargeColor.value.set(1, 0.85, 0.3);
  flare('ring', planet.pos, [1, 0.85, 0.3], planet.R * 2, planet.R * 5, 0.7, { velocity: planet.vel });
  state.events.push({ type: 'planetExposed', id: planet.id });
}

/* HUD 用的文字。 */
export function attackBanner() {
  const a = planetAttack;
  if (a.phase === 'idle' || !a.planet) return null;
  const { name } = PLANETS[a.planet.id];
  const progress = Math.min(1, a.time / a.duration);
  if (a.phase === 'exposed') {
    return {
      kind: 'exposed',
      title: `${name}露出破綻`,
      hint: `${a.dodged ? `完美閃避，船體 +${ATTACK_TIMING.dodgeRepair}%。` : ''}傷害 ×${planetDamageMultiplier(a.planet)}，全力開火！`,
      progress: 1 - progress,
    };
  }
  return {
    kind: (a.phase === 'charge' ? 'charge' : 'fire') + (a.ultimate ? ' ultimate' : ''),
    title: `${name}${a.ultimate ? ' 終極技' : a.enraged ? '（狂暴）' : ''}：${a.spec.name}`,
    hint: a.spec.hint,
    progress: a.phase === 'charge' ? progress : 1,
  };
}
