import { state } from '../core/state.js';
import { $, canvas } from '../core/scene.js';
import { settings } from '../core/settings.js';
import { FPFOV, MSENS, SCOPE_FOV, game, mode } from '../game/session.js';
import { clampN } from '../game/score.js';
import { chooseUpgrade, pickSel, selectUpgrade } from '../game/upgrades.js';
import { confirmBriefing, openBriefing, pauseGame, resumeGame } from '../game/flow.js';
import { toggleFS } from '../ui/overlays.js';

/* ---------- input ---------- */
export let usePL = false;
export let uiS = 1,
  uiT = 1;
export function isScoped() {
  return !!(game && mode === 'play' && (touchMode ? state.touchScope : state.mouseR) && !game.result);
}
export function updateUiScale() {
  let w = window.innerWidth,
    h = window.innerHeight,
    s = Math.max(0.7, Math.min(1.2, Math.min(w / 1700, h / 900))),
    t = Math.max(0.8, Math.min(1.25, Math.min(w / 900, h / 520)));
  if (touchMode) s = w < 700 ? Math.max(0.85, Math.min(1.05, w / 430)) : Math.max(s, 0.85);
  uiS = s;
  uiT = t;
  const st = document.documentElement.style;
  st.setProperty('--s', s.toFixed(3));
  st.setProperty('--ts', t.toFixed(3));
  document.body.classList.toggle('narrow', w < 700);
  document.body.classList.toggle('short', h < 520);
}
export const scopeBtn = document.createElement('button');
scopeBtn.id = 'bScope';
scopeBtn.type = 'button';
scopeBtn.className = 'tbtn';
scopeBtn.textContent = '狙擊';
scopeBtn.setAttribute('aria-label', '狙擊鏡');
scopeBtn.addEventListener('pointerdown', function (e) {
  e.preventDefault();
  state.touchScope = !state.touchScope;
  scopeBtn.classList.toggle('on', state.touchScope);
});
document.body.appendChild(scopeBtn);
export const scopeEl = document.createElement('div');
scopeEl.id = 'scope';
scopeEl.innerHTML =
  '<svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid meet"><circle cx="100" cy="100" r="98" fill="none" stroke="rgba(127,227,255,.55)" stroke-width="1.2"/><circle cx="100" cy="100" r="46" fill="none" stroke="rgba(127,227,255,.35)" stroke-width="0.8"/><path d="M100 6V88M100 112V194M6 100H88M112 100H194" stroke="rgba(127,227,255,.9)" stroke-width="1.1"/><path d="M100 58V70M100 130V142M58 100H70M130 100H142M80 100h4M116 100h4M100 80v4M100 116v4" stroke="rgba(127,227,255,.7)" stroke-width="1"/><circle cx="100" cy="100" r="1.6" fill="#ff5a4d"/></svg><b>放大 ×' +
  (FPFOV / SCOPE_FOV).toFixed(1) +
  '</b>';
document.body.appendChild(scopeEl);
export let mouseNDC = { x: 0, y: 0 },
  mouseSeen = false,
  touchMode = false,
  btnBoost = false,
  btnDash = false,
  btnFire = false,
  btnThrust = false,
  btnBrake = false;
export function setTouch(on) {
  if (touchMode === on) return;
  touchMode = on;
  document.body.classList.toggle('touch', on);
  updateUiScale();
}
if (window.matchMedia && matchMedia('(pointer: coarse)').matches) setTouch(true);
window.addEventListener('keydown', function (e) {
  if ((e.ctrlKey || e.metaKey) && (mode === 'play' || mode === 'pause')) e.preventDefault();
  if (e.repeat) {
    if (e.code === 'Space') e.preventDefault();
    return;
  }
  state.keys[e.code] = true;
  if (e.code === 'Space' || e.code.indexOf('Arrow') === 0) e.preventDefault();
  if (mode === 'pick') {
    const pk =
      e.code === 'Digit1' || e.code === 'Numpad1'
        ? 0
        : e.code === 'Digit2' || e.code === 'Numpad2'
          ? 1
          : e.code === 'Digit3' || e.code === 'Numpad3'
            ? 2
            : -1;
    if (pk >= 0) selectUpgrade(pk);
    else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && pickSel >= 0) chooseUpgrade(pickSel);
    return;
  }
  if (e.code === 'KeyE') state.bombReq = true;
  if (e.code === 'KeyF') toggleFS();
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (mode === 'play') pauseGame();
    else if (mode === 'pause') resumeGame();
  }
  if (e.code === 'Enter' || e.code === 'NumpadEnter') {
    if (mode === 'menu') openBriefing();
    else if (mode === 'brief') confirmBriefing();
  }
});
window.addEventListener('keyup', function (e) {
  state.keys[e.code] = false;
  if (e.code === 'Space') e.preventDefault();
});
document.addEventListener(
  'click',
  function (e) {
    const t = e.target;
    if (t && t.tagName === 'BUTTON' && t.blur)
      setTimeout(function () {
        t.blur();
      }, 0);
  },
  true,
);
window.addEventListener('blur', function () {
  state.keys = {};
  state.mouseL = state.mouseR = false;
  if (mode === 'play') pauseGame();
});
document.addEventListener('visibilitychange', function () {
  if (document.hidden && mode === 'play') pauseGame();
});
export const aimEl = $('aim'),
  stickEl = $('stick'),
  knobEl = $('knob'),
  STICK_R = 54;
canvas.addEventListener('pointerdown', function (e) {
  if (e.pointerType === 'touch') {
    setTouch(true);
    if (mode === 'play' && !state.touchStick && e.clientX < window.innerWidth * 0.62) {
      state.touchStick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
      stickEl.style.display = 'block';
      stickEl.style.left = e.clientX + 'px';
      stickEl.style.top = e.clientY + 'px';
      knobEl.style.transform = 'translate(0,0)';
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
  } else {
    setTouch(false);
    if (mode === 'play' && !usePL) tryLock();
    if (e.button === 0) state.mouseL = true;
    else if (e.button === 2) {
      state.mouseR = true;
    }
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (_) {}
  }
});
canvas.addEventListener('pointermove', function (e) {
  if (e.pointerType === 'touch') {
    if (state.touchStick && e.pointerId === state.touchStick.id) {
      const dx = e.clientX - state.touchStick.ox,
        dy = e.clientY - state.touchStick.oy,
        m = Math.hypot(dx, dy),
        k = m > STICK_R ? STICK_R / m : 1;
      state.touchStick.dx = (dx * k) / STICK_R;
      state.touchStick.dy = (dy * k) / STICK_R;
      knobEl.style.transform = 'translate(' + (dx * k).toFixed(1) + 'px,' + (dy * k).toFixed(1) + 'px)';
    }
  } else if (usePL) {
    state.accDx += e.movementX || 0;
    state.accDy += e.movementY || 0;
  } else {
    mouseNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouseNDC.y = (e.clientY / window.innerHeight) * 2 - 1;
    mouseSeen = true;
    aimEl.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)';
  }
});
export function endPtr(e) {
  if (e.pointerType === 'touch') {
    if (state.touchStick && e.pointerId === state.touchStick.id) {
      state.touchStick = null;
      stickEl.style.display = 'none';
    }
  } else {
    if (e.button === 0) state.mouseL = false;
    else if (e.button === 2) state.mouseR = false;
  }
}
document.addEventListener(
  'mousedown',
  function (e) {
    if (touchMode || mode !== 'play') return;
    if (e.button === 0) state.mouseL = true;
    else if (e.button === 2) state.mouseR = true;
  },
  true,
);
window.addEventListener(
  'mouseup',
  function (e) {
    if (e.button === 0) state.mouseL = false;
    else if (e.button === 2) state.mouseR = false;
  },
  true,
);
canvas.addEventListener('pointerup', endPtr);
canvas.addEventListener('pointercancel', endPtr);
canvas.addEventListener('contextmenu', function (e) {
  e.preventDefault();
});
document.addEventListener('mouseleave', function () {
  mouseSeen = false;
});
export function holdBtn(el, setter, tap) {
  el.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'touch') setTouch(true);
    setter(true);
    if (tap) state.bombReq = true;
    el.classList.add('on');
    try {
      el.setPointerCapture(e.pointerId);
    } catch (_) {}
    e.preventDefault();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) {
    el.addEventListener(n, function () {
      setter(false);
      el.classList.remove('on');
    });
  });
  el.addEventListener('contextmenu', function (e) {
    e.preventDefault();
  });
}
holdBtn($('bThrust'), function (v) {
  btnThrust = v;
});
holdBtn($('bBrake'), function (v) {
  btnBrake = v;
});
holdBtn($('bBoost'), function (v) {
  btnBoost = v;
});
holdBtn($('bDash'), function (v) {
  btnDash = v;
});
holdBtn($('bFire'), function (v) {
  btnFire = v;
});
holdBtn($('bBomb'), function () {}, true);
export function tryLock() {
  if (touchMode || usePL || !canvas.requestPointerLock) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(function () {});
  } catch (_) {}
}
document.addEventListener('pointerlockchange', function () {
  usePL = document.pointerLockElement === canvas;
  document.body.classList.toggle('pl', usePL);
  state.accDx = state.accDy = 0;
  if (!usePL && mode === 'play') pauseGame();
});
document.addEventListener('pointerlockerror', function () {
  usePL = false;
  document.body.classList.remove('pl');
});
export function dz(v) {
  const a = Math.abs(v);
  if (a < 0.07) return 0;
  return Math.sign(v) * Math.pow((a - 0.07) / 0.93, 1.25);
}
export function gatherInput() {
  let yaw = 0,
    pitch = 0,
    dyaw = 0,
    dpitch = 0;
  if (state.touchStick) {
    const tmk = isScoped() ? SCOPE_FOV / FPFOV : 1;
    yaw += state.touchStick.dx * tmk;
    pitch += -state.touchStick.dy * tmk;
  }
  if (usePL) {
    const msk = isScoped() ? SCOPE_FOV / FPFOV : 1;
    dyaw = clampN(-state.accDx * MSENS * msk, -0.45, 0.45);
    dpitch = clampN(-state.accDy * MSENS * msk * (settings.invertY ? -1 : 1), -0.45, 0.45);
    state.accDx = state.accDy = 0;
  } else if (mouseSeen && !touchMode) {
    yaw += dz(mouseNDC.x) * 0.6;
    pitch += -dz(mouseNDC.y) * 0.6;
  }
  yaw = Math.max(-1, Math.min(1, yaw)) * settings.sensitivity;
  pitch = Math.max(-1, Math.min(1, pitch)) * settings.sensitivity;
  if (settings.invertY) pitch = -pitch;
  dyaw *= settings.sensitivity;
  dpitch *= settings.sensitivity;
  const bomb = state.bombReq;
  state.bombReq = false;
  const shift = !!(state.keys.ShiftLeft || state.keys.ShiftRight);
  // 觸控沒有平移鍵：側閃方向取自搖桿，沒推搖桿時左右輪流
  const stick = state.touchStick;
  const tilted = stick && Math.hypot(stick.dx, stick.dy) > 0.3;
  return {
    scoped: isScoped(),
    dash: touchMode ? btnDash : shift,
    dashX: btnDash ? (tilted ? stick.dx : game.dashX < 0 ? 1 : -1) : 0,
    dashY: btnDash && tilted ? -stick.dy : 0,
    yaw: yaw,
    pitch: pitch,
    dyaw: dyaw,
    dpitch: dpitch,
    thrust: touchMode
      ? (btnThrust ? 1 : 0) - (btnBrake ? 1 : 0)
      : (state.keys.KeyW || state.keys.ArrowUp ? 1 : 0) - (state.keys.KeyS || state.keys.ArrowDown ? 1 : 0),
    strafe:
      (state.keys.KeyD || state.keys.ArrowRight ? 1 : 0) - (state.keys.KeyA || state.keys.ArrowLeft ? 1 : 0),
    lift: (state.keys.Space ? 1 : 0) - (state.keys.KeyC || state.keys.KeyQ ? 1 : 0),
    boost: shift || btnBoost,
    fire: !!(state.mouseL || btnFire || state.keys.KeyJ),
    bomb: bomb,
  };
}
