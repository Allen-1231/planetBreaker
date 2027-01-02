import * as THREE from 'three';
import { state } from '../core/state.js';
import { $, V3, scene } from '../core/scene.js';
import { ORDER, SUN_R } from '../data/solarSystem.js';
import { bodies, clearScars } from '../world/planets.js';
import { sunGlow, sunMesh } from '../world/sun.js';
import { glowSprite, glowTex } from '../core/glow.js';
import { shipG } from '../world/playerShip.js';
import { fleetReady } from '../world/shipModels.js';
import { ZERO, belt, dummy, rings } from '../world/asteroids.js';
import { orbs } from '../world/orbs.js';
import { fmtN, fmtT } from '../ui/hud.js';
import { initAudio } from '../audio/engine.js';
import { sfx } from '../audio/sfx.js';
import { startMusic } from '../audio/music.js';
import { planetHp } from '../data/balance.js';
import { resetPlanetAttacks } from '../combat/planetAttacks.js';
import { warmUp } from '../render/warmUp.js';
import { startCountdown } from './countdown.js';
import { newsEl } from '../ui/news.js';
import { ENERGY_MAX, HULL_MAX, game, mode, setGame, assignMode } from './session.js';
import { NBEAM, bulletAlive, clearBeam } from '../combat/bullets.js';
import { clearFlares } from '../fx/flares.js';
import { clearPfx } from '../fx/pfx.js';
import { clearPlanetBreak } from '../fx/planetBreak.js';
import { clearStreaks } from '../fx/tracers.js';
import { clearMeteors } from '../combat/meteors.js';
import { clearDamageNumbers } from '../ui/damageNumbers.js';
import { ND, dLife, debMesh } from '../fx/debris.js';
import { resetDrones } from '../combat/enemies.js';
import { newUp } from './upgrades.js';
import { orbitVel, resetOrbits } from '../world/orbits.js';
import { boss, sunGlow0 } from '../combat/sunBoss.js';
import { scopeBtn, stickEl, tryLock } from '../input/input.js';
import { hideVictory } from '../ui/overlays.js';

/* ---------- flow ---------- */
export function setMode(m) {
  assignMode(m);
  document.body.classList.remove('menu', 'ready', 'play', 'pause', 'over', 'pick', 'brief');
  document.body.classList.add(m === 'ready' ? 'play' : m);
  document.body.classList.toggle('ready', m === 'ready');
  $('ovMenu').hidden = m !== 'menu';
  $('ovBrief').hidden = m !== 'brief';
  $('ovPause').hidden = m !== 'pause';
  $('ovEnd').hidden = m !== 'over';
  $('ovPick').hidden = m !== 'pick';
}
export const bombObj = { alive: false, life: 0, pos: new V3(), vel: new V3(), mesh: null };
(function () {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(3.5, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe0a0 }),
  );
  const halo = glowTex([
    [0, 'rgba(255,240,200,1)'],
    [0.25, 'rgba(255,170,60,0.6)'],
    [1, 'rgba(255,80,20,0)'],
  ]);
  m.add(glowSprite(52, halo));
  m.visible = false;
  scene.add(m);
  bombObj.mesh = m;
})();
export function newGame() {
  resetOrbits();
  const e = bodies.earth;
  // 從側面、靠向陽面的位置開場，第一眼看到的是明亮的地球
  const sunward = e.pos.clone().negate().normalize();
  const sOff = new V3(-sunward.z, 0, sunward.x).multiplyScalar(470).addScaledVector(sunward, 300).setY(36);
  ORDER.forEach(function (id) {
    if (id === 'earth') return;
    const Pn = bodies[id],
      dd = e.pos.distanceTo(Pn.pos);
    if (dd < Pn.R * 4 + 1500) {
      const aw = e.pos.clone().sub(Pn.pos).setY(0).normalize().multiplyScalar(560);
      sOff.set(aw.x, 36, aw.z);
    }
  });
  const start = e.pos.clone().add(sOff),
    look = e.pos.clone().sub(start);
  setGame({
    t: 0,
    pos: start,
    startOffset: sOff,
    yaw: Math.atan2(-look.x, -look.z),
    pitch: Math.atan2(look.y, Math.hypot(look.x, look.z)) * 0.5,
    yawV: 0,
    pitchV: 0,
    bank: 0,
    speed: 0,
    hull: HULL_MAX,
    energy: ENERGY_MAX,
    heat: 0,
    overheat: false,
    bombs: 3,
    cdFire: 0,
    cdBomb: 0,
    side: 1,
    bomb: bombObj,
    destroyed: 0,
    kills: 0,
    rocks: 0,
    orbs: 0,
    hits: 0,
    shots: 0,
    shotsHit: 0,
    dmgDealt: 0,
    bombsUsed: 0,
    prox: 0,
    proxScore: 0,
    planetScore: 0,
    killScore: 0,
    rockScore: 0,
    orbScore: 0,
    invuln: 0,
    boosting: false,
    braking: false,
    camYaw: 0,
    camPitch: 0,
    endT: 0,
    result: null,
    heatWarn: -9,
    altInfo: null,
    bestAlt: 1e9,
    tgt: e,
    hitLog: { rock: 0, ring: 0, planet: 0, heat: 0, bullet: 0, drone: 0, debris: 0 },
    combo: 0,
    comboT: 0,
    maxCombo: 0,
    up: newUp(),
    picked: 0,
    offer: null,
    pickT: 0,
    bossT: 0,
    bossScore: 0,
    bossKilled: false,
    lock: null,
    chillT: 0,
    sinceShot: 0,
    dashHeld: false,
    dashT: 0, // 側閃剩餘時間；大於 0 時無敵
    dashWait: 0,
    dashX: 0,
    dashY: 0,
    restT: 1, // 停止加速多久了
    recoil: [0, 0], // 左、右機炮的後座力，1 代表剛開火
    railReady: 1,
    shieldWait: 0,
    swarmCount: 0,
    drones: [0, 1].map(() => ({
      active: false,
      offset: new V3(),
      aim: new V3(0, 0, -1),
      reload: 0,
      kick: 0,
    })),
    hitPl: null,
    hitPlT: -99,
  });
  game.camYaw = game.yaw;
  game.camPitch = game.pitch;
  state.capSeen = {};
  state.shake = 0;
  state.flashVig = 0;
  state.redVig = 0;
  state.slowT = 0;
  state.hitStop = 0;
  state.acid = 0;
  state.events = [];
  belt.alive.fill(1);
  rings.alive.fill(1);
  restoreField(belt);
  restoreField(rings);
  orbs.forEach(function (o) {
    o.got = false;
    o.mesh.visible = true;
  });
  ORDER.forEach(function (id) {
    const B = bodies[id];
    B.maxHp = planetHp(B.R);
    B.hp = B.maxHp;
    clearScars(B);
    B.state = 'alive';
    B.u.dmg.value = 0;
    B.u.flash.value = 0;
    B.group.visible = true;
    B.group.scale.setScalar(1);
    if (B.ring) B.ring.visible = true;
  });
  clearPfx();
  clearFlares();
  clearStreaks();
  clearPlanetBreak();
  clearMeteors();
  clearDamageNumbers();
  bulletAlive.fill(0);
  bombObj.alive = false;
  bombObj.mesh.visible = false;
  dLife.fill(0);
  state.dActive = 0;
  for (let i = 0; i < ND; i++) debMesh.setMatrixAt(i, ZERO);
  debMesh.instanceMatrix.needsUpdate = true;
  resetPlanetAttacks();
  resetDrones();
  game.vel = new V3();
  orbitVel('earth', game.vel);
  game.relV = new V3();
  game.relSpeed = 0;
  game.gmag = 0;
  game.speed = game.vel.length();
  shipG.visible = true;
  state.kick = 0;
  state.rush = 0;
  state.shieldFlash = 0;
  sunMesh.visible = true;
  sunMesh.scale.setScalar(1);
  sunGlow.visible = true;
  boss.dyBoom = false;
  boss.dyT = 0;
  boss.alive = false;
  boss.stage = 0;
  boss.dying = 0;
  boss.g.visible = false;
  sunGlow.scale.setScalar(sunGlow0);
  boss.core.material.emissiveIntensity = 1.3;
  for (let bq = 0; bq < NBEAM; bq++) clearBeam(bq);
}
export function restoreField(f) {
  for (let i = 0; i < f.N; i++) {
    dummy.position.set(f.lx[i], f.ly[i], f.lz[i]);
    dummy.rotation.set(i * 1.7, i * 2.3, i * 0.9);
    dummy.scale.setScalar(f.lr[i]);
    dummy.updateMatrix();
    f.setRockMatrix(i, dummy.matrix);
  }
}
/* 開場流程：選單 → 任務簡報 → 倒數 → 遊玩。
   重置世界與編譯 shader 會卡住畫面，所以放在玩家閱讀簡報時做，倒數期間就不會停頓。 */
export function openBriefing() {
  initAudio();
  startMusic();
  sfx.click();
  setMode('brief');
  $('bGo').disabled = true;
  $('bGo').textContent = '敵艦情報載入中…';
  fleetReady.then(prepareMission, () => ($('bGo').textContent = '模型載入失敗，請重新整理頁面'));
}

let missionId = 0;
async function prepareMission() {
  const id = ++missionId;
  // 玩家中途返回選單或重新打開簡報時，舊的準備工作就不再更新按鈕
  const outdated = () => mode !== 'brief' || id !== missionId;
  $('bGo').textContent = '戰機準備中…';
  await new Promise((resolve) => setTimeout(resolve, 80)); // 等簡報先畫出來
  if (outdated()) return;
  newGame();
  await warmUp();
  if (outdated()) return;
  $('bGo').disabled = false;
  $('bGo').textContent = '確認，開始倒數';
}

function launch() {
  hideVictory();
  newsEl.innerHTML = '';
  clearInput();
  setMode('ready');
  tryLock();
  startCountdown();
}

/* 簡報按下確認；世界已經準備好了。 */
export function confirmBriefing() {
  if (mode !== 'brief' || $('bGo').disabled) return;
  launch();
}

/* 重新出擊：玩家已經看過簡報，直接倒數。 */
export function restartGame() {
  initAudio();
  startMusic();
  newGame();
  launch();
}

export function backToMenu() {
  sfx.click();
  setMode('menu');
}

function clearInput() {
  state.keys = {};
  state.mouseL = state.mouseR = false;
  state.touchScope = false;
  state.touchStick = null;
  state.bombReq = false;
  state.accDx = state.accDy = 0;
  scopeBtn.classList.remove('on');
  stickEl.style.display = 'none';
}

export function pauseGame() {
  if (mode !== 'play' || game.result) return;
  setMode('pause');
  try {
    if (document.exitPointerLock) document.exitPointerLock();
  } catch (_) {}
}
export function resumeGame() {
  if (mode !== 'pause') return;
  setMode('play');
  clearInput();
  tryLock();
}
export function totalScore() {
  let s =
    game.planetScore + game.killScore + game.rockScore + game.orbScore + game.proxScore + game.bossScore;
  if (game.result === 'win') s += 2000 + Math.round(game.hull) * 15 + Math.max(0, 300 - game.t) * 10;
  return s;
}
export const RANKS = [
  [12000, '見習砲手', '你把太陽系打爛了，但連擊還沒能真正接起來。'],
  [24000, '星際轟炸員', '護盾一層層剝開，行星一顆顆崩解，連太陽守衛都對你另眼相看。'],
  [40000, '毀滅者', '貼著行星開火、串起連擊、閃過彈幕，天文學家已經不想再寫論文了。'],
  [1e9, '星系終結者', '快、準、狠，連擊倍率一路頂滿。太陽系現在只剩下太陽的殘骸。'],
];
export function endGame() {
  let win = game.result === 'win',
    sc = totalScore(),
    r = RANKS[0];
  for (let i = 0; i < RANKS.length; i++) {
    if (sc < RANKS[i][0]) {
      r = RANKS[i];
      break;
    }
  }
  setMode('over');
  hideVictory();
  let best = 0,
    key = 'planetBreakerBest';
  try {
    const old = parseFloat(localStorage.getItem(key));
    if (old > 0) best = old;
    if (sc > best) {
      best = sc;
      localStorage.setItem(key, String(Math.round(best)));
    }
  } catch (_) {
    best = Math.max(best, sc);
  }
  $('endEye').textContent = win ? 'Solar System Cleared' : 'Mission Failed';
  $('endTitle').textContent = win
    ? r[1]
    : game.altInfo && game.altInfo.id === 'sun' && game.pos.length() < SUN_R + 40
      ? '太陽烤熟了你'
      : '戰鬥機解體';
  try {
    if (document.exitPointerLock) document.exitPointerLock();
  } catch (_) {}
  $('endText').textContent = win
    ? r[2]
    : '擊碎了 ' +
      game.destroyed +
      ' 顆行星後，戰鬥機解體。太陽系還剩 ' +
      (ORDER.length - game.destroyed) +
      ' 顆行星正在慶祝。';
  $('endScore').textContent = fmtN(sc);
  const acc = game.shots ? Math.round((game.shotsHit / game.shots) * 100) : 0;
  const rows = [
    ['擊碎行星', game.destroyed + ' / ' + ORDER.length],
    ['用時', fmtT(game.t)],
    ['擊落敵艦', game.kills + ' 架'],
    ['造成傷害', fmtN(game.dmgDealt)],
    ['最高連擊', game.maxCombo],
    ['強化', game.picked + ' 項'],
    ['擊碎小行星', game.rocks + ' 顆'],
    ['命中率', acc + '%'],
    ['船體剩餘', Math.round(game.hull) + '%'],
    ['最佳紀錄', fmtN(best)],
  ];
  const dl = $('endStats');
  dl.innerHTML = '';
  rows.forEach(function (rw) {
    const a = document.createElement('div');
    a.innerHTML = '<dt></dt><dd></dd>';
    a.firstChild.textContent = rw[0];
    a.lastChild.textContent = rw[1];
    dl.appendChild(a);
  });
}

$('bStart').addEventListener('click', openBriefing);
$('bGo').addEventListener('click', confirmBriefing);
$('bBack').addEventListener('click', backToMenu);
$('bAgain').addEventListener('click', restartGame);
$('bRestartP').addEventListener('click', restartGame);
$('bResume').addEventListener('click', resumeGame);
$('bPause').addEventListener('click', function () {
  if (mode === 'play') pauseGame();
  else if (mode === 'pause') resumeGame();
});
