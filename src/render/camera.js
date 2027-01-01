import { state } from '../core/state.js';
import { $, DPR, FOV0, V3, camera, renderer } from '../core/scene.js';
import { bodies } from '../world/planets.js';
import { sky } from '../world/sky.js';
import { shipG } from '../world/playerShip.js';
import { pMat } from '../fx/particles.js';
import { FPFOV, SCOPE_FOV, SPEED_BASE, SPEED_BOOST, game, mode, tmpA } from '../game/session.js';
import { shipE } from '../game/score.js';
import { isScoped, scopeBtn } from '../input/input.js';
import { bulPts } from '../combat/bullets.js';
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
  bulPts.material.uniforms.uPx.value = renderer.getPixelRatio();
  camera.aspect = W / Hh;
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
    shipE.set(game.pitch, game.yaw, game.bank * 0.45, 'YXZ');
    state.kick *= Math.exp(-rdt * 10);
    tmpA.set(0, 0.8, -0.9).applyEuler(shipE);
    camera.position.copy(game.pos).add(tmpA);
    let sp = Math.max(0, (game.speed - SPEED_BASE) / (SPEED_BOOST - SPEED_BASE)),
      scopedNow = isScoped(),
      sk = state.shake > 0.01 ? state.shake * (scopedNow ? 0.12 : 0.55) : 0,
      kk2 = scopedNow ? 0.2 : 0.8,
      jx = 0,
      jy = 0,
      jz = 0;
    if (sk) {
      camera.position.x += (Math.random() - 0.5) * sk * 0.9;
      camera.position.y += (Math.random() - 0.5) * sk * 0.9;
      camera.position.z += (Math.random() - 0.5) * sk * 0.9;
      jx = (Math.random() - 0.5) * sk * 0.018;
      jy = (Math.random() - 0.5) * sk * 0.018;
      jz = (Math.random() - 0.5) * sk * 0.03;
      state.shake *= Math.exp(-rdt * 6);
    } else state.shake = 0;
    camera.rotation.order = 'YXZ';
    camera.rotation.set(game.pitch + state.kick * kk2 + jx, game.yaw + jy, game.bank * 0.45 + jz);
    fovT =
      FPFOV +
      22 * sp +
      (game.braking ? -6 : 0) +
      6 * game.prox +
      state.kick * 40 * kk2 -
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
  pMat.uniforms.uScale.value = (Hh * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  sky.position.copy(camera.position);
}
