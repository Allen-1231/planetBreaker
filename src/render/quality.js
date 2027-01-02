/* 畫質分級。「自動」會依實際幀時間往下降級，避免在內顯上卡頓。 */
import { settings } from '../core/settings.js';

export const QUALITY_LEVELS = {
  low: { label: '低', pixelRatio: 0.85, bloom: false, samples: 0 },
  medium: { label: '中', pixelRatio: 1, bloom: true, samples: 2 },
  high: { label: '高', pixelRatio: 1.5, bloom: true, samples: 4 },
};
const ORDER = ['low', 'medium', 'high'];
const SLOW_FRAME = 1 / 42; // 平均幀時間超過這個值就降一級
const CHECK_SECONDS = 3;

let autoLevel = 'medium';
let elapsed = 0;
let frames = 0;
const listeners = [];

export const currentQuality = () =>
  QUALITY_LEVELS[settings.quality === 'auto' ? autoLevel : settings.quality];
export const onQualityChange = (listener) => listeners.push(listener);
export const notifyQuality = () => listeners.forEach((listener) => listener(currentQuality()));

/* 只在實際遊玩時統計，載入與切換分頁的停頓不算。 */
export function trackFrame(seconds) {
  if (settings.quality !== 'auto' || seconds > 0.25) return;
  elapsed += seconds;
  frames++;
  if (elapsed < CHECK_SECONDS) return;
  const average = elapsed / frames;
  elapsed = 0;
  frames = 0;
  if (average > SLOW_FRAME && autoLevel !== ORDER[0]) {
    autoLevel = ORDER[ORDER.indexOf(autoLevel) - 1];
    notifyQuality();
  }
}
