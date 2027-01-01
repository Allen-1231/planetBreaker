/* 開場倒數。用真實時鐘計時，不用逐幀累加：就算開場掉幀，數字仍會和音效同步。 */
import { sfx } from '../audio/sfx.js';
import { $ } from '../core/scene.js';
import { mode } from './session.js';
import { setMode } from './flow.js';

const SECONDS = 3;
const DELAY = 0.45; // 先讓鏡頭從選單淡入駕駛艙
const label = $('count');
let startedAt = 0;
let shown = '';

export function startCountdown() {
  startedAt = performance.now() + DELAY * 1000;
  shown = '';
  label.textContent = '';
  sfx.countdown(SECONDS, DELAY);
}

/* 倒數剩餘的比例 1→0，鏡頭用它做推進效果。 */
export const countdownLeft = () =>
  Math.max(0, Math.min(1, 1 - (performance.now() - startedAt) / (SECONDS * 1000)));

function show(text) {
  if (text === shown) return;
  shown = text;
  label.textContent = text;
  label.classList.remove('beat');
  void label.offsetWidth; // 強制重新計算版面，動畫才會重播
  if (text) label.classList.add('beat');
}

export function updateCountdown() {
  const elapsed = (performance.now() - startedAt) / 1000;
  if (mode === 'ready') {
    if (elapsed < 0) return;
    if (elapsed < SECONDS) show(String(SECONDS - Math.floor(elapsed)));
    else {
      show('GO');
      setMode('play');
    }
  } else if (shown && elapsed > SECONDS + 0.7) show('');
}
