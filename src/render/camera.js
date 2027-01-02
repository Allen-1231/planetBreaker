import { state } from '../core/state.js';
import { $, DPR, FOV0, V3, camera, renderer } from '../core/scene.js';
import { bodies } from '../world/planets.js';
import { sky } from '../world/sky.js';
import { shipG } from '../world/playerShip.js';
import { pMat } from '../fx/particles.js';
import { FPFOV, SCOPE_FOV, game, mode, tmpA } from '../game/session.js';
import { shipE } from '../game/score.js';
import { isScoped, scopeBtn } from '../input/input.js';
import { MUZZLE } from '../combat/weapons.js';
import { setEmberScale } from '../fx/planetBreak.js';
import { tracerScreen } from '../fx/tracers.js';
import { countdownLeft } from '../game/countdown.js';
import { configurePostFx } from './postfx.js';
import { currentQuality, onQualityChange } from './quality.js';

/* ---------- camera / frame ---------- */
export let stage = $('stage'),
  W = 1,
  Hh = 1;
export function resize() {
  W = Math.max(1, stage.clientWidth);
  Hh = Math.max(1, stage.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, currentQuality().pixelRatio));
  renderer.setSize(W, Hh, false);
  configurePostFx(W, Hh);
  tracerScreen.value.set(W, Hh).multiplyScalar(renderer.getPixelRatio());
  camera.aspect = W / Hh;
  MUZZLE.x = 3.1 * Math.max(0.42, Math.min(1, camera.aspect / 1.6)); // 直式螢幕把機炮往中間靠，才不會跑出畫面
  camera.updateProjectionMatrix();
  const m = $('mini'),
    s = m.clientWidth || 112;
  m.width = Math.round(s * DPR);
  m.height = Math.round(s * DPR);
  const mc = $('mk');
  mc.width = Math.round(W * DPR);
  mc.height = Math.round(Hh * DPR);
}
onQualityChange(resize);
/* 震動用平滑曲線而不是每幀隨機跳動：更新率再高也不會變成雜訊，看起來像撞擊而非畫面閃爍。 */
let shakeTime = 0;
const wobble = (speed, phase) =>
  Math.sin(shakeTime * speed + phase) * 0.6 + Math.sin(shakeTime * speed * 1.73 + phase * 2.1) * 0.4;

export let menuAng = 0,
  camBack = new V3(),
  camLook = new V3(),
  camWant = new V3();
export function updateCamera(rdt) {
  let fovT = FOV0;
  if (mode === 'menu' || mode === 'brief') {
    // 首頁構圖：戰機在右側前景，地球在它後方，鏡頭緩慢擺動
    menuAng += rdt * 0.12;
    const ship = bodies.earth.pos.clone().add(game.startOffset);
    const toEarth = game.startOffset.clone().negate().normalize();
    const left = new V3(toEarth.z, 0, -toEarth.x).normalize();
    camWant
      .copy(ship)
      .addScaledVector(toEarth, -25)
      .addScaledVector(left, 9 + 4 * Math.sin(menuAng));
    camWant.y += 6 + 2 * Math.sin(menuAng * 0.7);
    camLook.copy(ship).addScaledVector(left, 9).addScaledVector(toEarth, 20);
    camera.position.copy(camWant);
    camera.up.set(0, 1, 0);
    camera.lookAt(camLook);
    shipG.position.copy(ship);
    shipG.rotation.set(
      0.05,
      Math.atan2(-toEarth.x, -toEarth.z) - 0.25,
      0.22 + 0.06 * Math.sin(menuAng * 2),
      'YXZ',
    );
    shipG.visible = true;
  } else if (game) {
    /* first-person cockpit camera */
    shipE.set(game.pitch, game.yaw, game.bank, 'YXZ');
    state.kick *= Math.exp(-rdt * 10);
    tmpA.set(0, 0.8, -0.9).applyEuler(shipE);
    camera.position.copy(game.pos).add(tmpA);
    const scopedNow = isScoped();
    const kick = state.kick * (scopedNow ? 0.3 : 0.8);
    // 沒有操作時，機身像漂在水面上一樣緩慢起伏
    const idle = scopedNow ? 0.0006 : 0.0035 * (1 - Math.min(0.8, game.relSpeed / 500));
    let pitch = game.pitch + kick + Math.sin(game.t * 0.8) * idle;
    let yaw = game.yaw + Math.sin(game.t * 0.55 + 1) * idle * 0.6;
    let roll = game.bank + Math.sin(game.t * 0.47) * idle * 2.2;
    const strength = state.shake > 0.01 ? state.shake * (scopedNow ? 0.1 : 0.55) : 0;
    if (strength) {
      shakeTime += rdt;
      camera.position.x += wobble(61, 0) * strength * 0.45;
      camera.position.y += wobble(67, 2) * strength * 0.45;
      pitch += wobble(53, 1) * strength * 0.009;
      yaw += wobble(59, 4) * strength * 0.009;
      roll += wobble(41, 3) * strength * 0.02;
      state.shake *= Math.exp(-rdt * 6);
    } else state.shake = 0;
    camera.rotation.order = 'YXZ';
    camera.rotation.set(pitch, yaw, roll);

    // rush：加速的臨場感，同時控制視野、放射模糊與速度線
    const rushing = mode === 'play' && !game.result ? (game.boosting ? 1 : game.dashT > 0 ? 0.55 : 0) : 0;
    state.rush += (rushing - state.rush) * (1 - Math.exp(-rdt * (rushing > state.rush ? 7 : 3.5)));
    fovT =
      FPFOV +
      19 * state.rush +
      Math.min(7, game.relSpeed * 0.011) +
      (game.braking ? -5 : 0) +
      5 * game.prox +
      kick * 90 -
      (mode === 'ready' ? 22 * countdownLeft() ** 2 : 0);
    shipG.visible = false;
  }
  const scoped = isScoped();
  if (!scoped && scopeBtn.classList.contains('on') && !state.touchScope) scopeBtn.classList.remove('on');
  if (scoped) fovT = SCOPE_FOV;
  if (scoped !== state.scopeShown) {
    state.scopeShown = scoped;
    document.body.classList.toggle('scoped', scoped);
  }
  camera.fov += (fovT - camera.fov) * (1 - Math.exp(-rdt * (scoped ? 14 : 7)));
  camera.updateProjectionMatrix();
  const pixelsPerUnit = (Hh * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  pMat.uniforms.uScale.value = pixelsPerUnit;
  setEmberScale(pixelsPerUnit);
  sky.position.copy(camera.position);
}
