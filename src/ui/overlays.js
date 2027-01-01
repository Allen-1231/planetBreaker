import { $ } from '../core/scene.js';
import { sfx } from '../audio/sfx.js';
import { news } from './news.js';
import { touchMode, updateUiScale } from '../input/input.js';

/* fit each overlay panel (menu / pause / pick / end) to the actual viewport */
export const vicEl = document.createElement('div');
vicEl.id = 'victory';
vicEl.innerHTML =
  '<div class="vw"><div class="vt">Victory</div><i class="vstar"></i><b class="sp">\u2726</b><b class="sp">\u2727</b><b class="sp">\u2726</b><b class="sp">\u2727</b></div>';
document.body.appendChild(vicEl);
export function showVictory() {
  vicEl.classList.remove('on');
  void vicEl.offsetWidth;
  vicEl.classList.add('on');
}
export function hideVictory() {
  vicEl.classList.remove('on');
}
export function fitOverlays() {
  const w = window.innerWidth,
    h = window.innerHeight;
  ['ovMenu', 'ovBrief', 'ovPause', 'ovPick', 'ovEnd'].forEach(function (id) {
    const ov = document.getElementById(id);
    if (!ov || ov.hidden) return;
    const el = id === 'ovPick' ? ov.querySelector('.pickc') : ov.querySelector('.card');
    if (!el) return;
    const key = id + w + 'x' + h + ':' + el.innerHTML.length + (touchMode ? 't' : '');
    if (el._fk === key) return;
    el._fk = key;
    // 簡報與強化選單較寬；直向螢幕改成單欄
    const wide = id === 'ovPick' || id === 'ovBrief',
      stack = wide && (w < 680 || h > w * 1.05),
      Wb = wide ? (stack ? 400 : 920) : w < 680 ? 340 : 580;
    el.classList.toggle('stack', stack);
    el.style.zoom = 1;
    el.style.width = Wb + 'px';
    el.style.maxWidth = 'none';
    let lap = !touchMode && (w < 1700 || h < 900),
      H = el.offsetHeight || 1,
      z = Math.min((w * (lap ? 0.7 : 0.94)) / Wb, (h * (lap ? 0.66 : 0.9)) / H);
    z = Math.max(0.45, Math.min(lap ? (wide ? 1.05 : 1.15) : wide ? 1.5 : 1.7, z));
    el.style.zoom = z.toFixed(3);
  });
}

/* 由 main.js 在所有模組載入後呼叫，避免循環匯入時讀到尚未初始化的變數。 */
export function initOverlays() {
  const refresh = () => {
    updateUiScale();
    fitOverlays();
  };
  window.addEventListener('resize', refresh);
  window.addEventListener('orientationchange', () => setTimeout(refresh, 250));
  setInterval(fitOverlays, 200);
  refresh();
  document.addEventListener('pointerover', (event) => {
    const button = event.target.closest && event.target.closest('button');
    if (button && !button.disabled && !button.contains(event.relatedTarget)) sfx.hover();
  });
}
export function fsLock() {
  const fe = document.fullscreenElement || document.webkitFullscreenElement;
  try {
    if (navigator.keyboard) {
      if (fe && navigator.keyboard.lock) navigator.keyboard.lock(['Escape']).catch(function () {});
      else if (!fe && navigator.keyboard.unlock) navigator.keyboard.unlock();
    }
  } catch (_) {}
  try {
    if (fe && touchMode && screen.orientation && screen.orientation.lock)
      screen.orientation.lock('landscape').catch(function () {});
  } catch (_) {}
  setTimeout(updateUiScale, 120);
}
document.addEventListener('fullscreenchange', fsLock);
document.addEventListener('webkitfullscreenchange', fsLock);
export function fsFail() {
  const m = '此環境不允許網頁全螢幕。請按瀏覽器的全螢幕（F11），或使用頁面右上角的展開功能。';
  ['fsNote', 'fsNoteP'].forEach(function (id) {
    const el = $(id);
    if (el) el.textContent = m;
  });
  news(m, 'bad', true);
}
export function toggleFS() {
  try {
    let fe = document.fullscreenElement || document.webkitFullscreenElement,
      r = document.documentElement,
      p;
    if (fe) p = (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else {
      const rf = r.requestFullscreen || r.webkitRequestFullscreen;
      if (!rf) throw 0;
      p = rf.call(r);
    }
    if (p && p.catch) p.catch(fsFail);
  } catch (e) {
    fsFail();
  }
}
['bFull', 'bFullM', 'bFullP'].forEach(function (id) {
  const b = $(id);
  if (b) b.addEventListener('click', toggleFS);
});
