/* 進入點：載入貼圖後啟動主迴圈。
   每一幀的順序固定：輸入 → 模擬（step）→ 事件（音效、訊息）→ 鏡頭 → 同步畫面 → 繪製 → HUD。 */
import './style.css';
import { state } from './core/state.js';
import { msgEl } from './core/scene.js';
import { texturesReady } from './core/textures.js';
import { updateOrbits } from './world/orbits.js';
import { updateParticles } from './fx/particles.js';
import { updateFx } from './fx/explosions.js';
import { updatePfx } from './fx/pfx.js';
import { updatePlanetBreak } from './fx/planetBreak.js';
import { updateDebris } from './fx/debris.js';
import { attachShipModels, enemies } from './combat/enemies.js';
import { planetAttack } from './combat/planetAttacks.js';
import { boss } from './combat/sunBoss.js';
import { FLIGHT, game, mode } from './game/session.js';
import { updateCountdown } from './game/countdown.js';
import { handleEvents } from './game/events.js';
import { endGame, newGame, setMode } from './game/flow.js';
import { step } from './game/step.js';
import { gatherInput } from './input/input.js';
import { resize, stage, updateCamera } from './render/camera.js';
import { renderScene } from './render/postfx.js';
import { trackFrame } from './render/quality.js';
import { syncScene } from './render/syncScene.js';
import { updateEngine } from './audio/engine.js';
import { setMusicScene } from './audio/music.js';
import { mk, mkCv, updateHud } from './ui/hud.js';
import { drawMini } from './ui/minimap.js';
import { capEl } from './ui/news.js';
import { fleetReady } from './world/shipModels.js';
import { playerShipReady } from './world/playerShip.js';
import { initOverlays } from './ui/overlays.js';
import { initSettingsPanels } from './ui/settingsPanel.js';

const MAX_FRAME = 0.05; // 單幀最多模擬這麼久，避免切回分頁時瞬間跳很遠
const NO_INPUT = {
  yaw: 0,
  pitch: 0,
  dyaw: 0,
  dpitch: 0,
  thrust: 0,
  strafe: 0,
  lift: 0,
  boost: false,
  dash: false,
  scoped: false,
  fire: false,
  bomb: false,
};
const IN_COCKPIT = ['play', 'pause', 'ready', 'pick'];

/* 擊殺停頓與擊碎行星的慢動作，只影響模擬，不影響鏡頭與介面。 */
function timeScale(dt) {
  if (state.hitStop > 0) {
    state.hitStop -= dt;
    return 0.08;
  }
  if (state.slowT > 0) {
    state.slowT -= dt;
    return 0.35;
  }
  return 1;
}

let combatUntil = 0;
function musicScene() {
  if (mode === 'menu' || mode === 'brief') return 'menu';
  if (mode === 'ready') return 'ready';
  if (mode === 'over') return 'quiet';
  if (boss.alive) return 'boss';
  const now = performance.now();
  const threatened =
    planetAttack.phase !== 'idle' ||
    enemies.some((d) => d.alive && d.awake && d.pos.distanceTo(game.pos) < 1600);
  if (threatened) combatUntil = now + 6000; // 威脅消失後延續幾秒，避免配樂來回切換
  return now < combatUntil ? 'combat' : 'explore';
}

function updatePlay(dt) {
  step(dt * timeScale(dt), game.result ? NO_INPUT : gatherInput());
  handleEvents();
  if (game.result) {
    game.endT -= dt;
    if (game.endT <= 0) endGame();
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = (now - state.last) / 1000;
  const dt = Math.max(0, Math.min(MAX_FRAME, elapsed));
  state.last = now;

  updateCountdown();
  if (mode === 'play') {
    updatePlay(dt);
    trackFrame(elapsed);
  }
  if (mode === 'menu' || mode === 'over') updateOrbits(dt);
  if (mode !== 'pause') {
    updateParticles(dt);
    updateFx(dt);
    updatePfx(dt);
    updatePlanetBreak(dt);
    if (mode === 'over' || mode === 'pick') updateDebris(dt);
  }
  if (state.capTimer > 0) {
    state.capTimer -= dt;
    if (state.capTimer <= 0) capEl.classList.remove('on');
  }

  updateEngine(mode === 'play' && !game.result, Math.min(1, game.relSpeed / FLIGHT.boost), game.boosting);
  setMusicScene(musicScene(), mode === 'pause');

  updateCamera(dt);
  syncScene(mode === 'pause' ? 0 : dt);
  const playing = mode === 'play';
  renderScene(playing ? Math.min(1, state.redVig) : 0, playing ? state.rush : 0, mode === 'pause' ? 0 : dt);

  if (IN_COCKPIT.includes(mode)) updateHud(dt);
  else if (state.mkDirty) {
    mk.clearRect(0, 0, mkCv.width, mkCv.height);
    state.mkDirty = false;
  }
  drawMini();
}

async function main() {
  initOverlays();
  initSettingsPanels();
  new ResizeObserver(resize).observe(stage);
  resize();
  newGame();
  setMode('menu');
  if (import.meta.env.DEV) {
    await import('./dev/testHooks.js');
    window.__game.frame = frame; // 效能測試用：手動推進一幀
  }
  await Promise.all([texturesReady, playerShipReady]);
  fleetReady.then(attachShipModels, () => {}); // 敵艦模型較大，玩家看選單時在背景載入
  msgEl.classList.add('done');
  requestAnimationFrame(frame);
}
main();
