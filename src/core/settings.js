/* 玩家設定，存在 localStorage。無痕模式可能禁止存取，失敗時退回預設值。 */
const KEY = 'planetBreakerSettings';
const DEFAULTS = {
  quality: 'auto',
  sensitivity: 1,
  invertY: false,
  sfxVolume: 0.8,
  musicVolume: 0.55,
  muted: false,
};

function load() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export const settings = load();

export function saveSettings(changes) {
  Object.assign(settings, changes);
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* 無法儲存時，這次遊玩仍會套用 */
  }
}
