/* 設定面板：選單與暫停畫面各放一份，內容相同。 */
import { applyVolumes } from '../audio/engine.js';
import { sfx } from '../audio/sfx.js';
import { $ } from '../core/scene.js';
import { saveSettings, settings } from '../core/settings.js';
import { notifyQuality } from '../render/quality.js';

const QUALITY = { auto: '自動', low: '低', medium: '中', high: '高' };
const panels = [];

function slider(key, label, min, max, onChange) {
  const row = document.createElement('label');
  row.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="0.05"><output></output>`;
  const [, input, output] = row.children;
  input.addEventListener('input', () => {
    saveSettings({ [key]: Number(input.value) });
    onChange();
    refresh();
  });
  return {
    row,
    refresh: () => (
      (input.value = settings[key]),
      (output.textContent = `${Math.round(settings[key] * 100)}%`)
    ),
  };
}

function choice(label, options, getValue, setValue) {
  const row = document.createElement('div');
  row.innerHTML = `<span>${label}</span><div class="seg" role="group" aria-label="${label}"></div>`;
  const buttons = Object.entries(options).map(([value, text]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', () => {
      setValue(value);
      sfx.click();
      refresh();
    });
    row.lastChild.appendChild(button);
    return [value, button];
  });
  return {
    row,
    refresh: () =>
      buttons.forEach(([value, button]) => button.setAttribute('aria-pressed', String(value === getValue()))),
  };
}

function refresh() {
  for (const control of panels) control.refresh();
  $('bMute').setAttribute('aria-pressed', String(settings.muted));
  $('bMute').textContent = settings.muted ? '靜音中' : '聲音';
}

export function initSettingsPanels() {
  for (const container of document.querySelectorAll('.settings')) {
    const controls = [
      slider('sfxVolume', '音效', 0, 1, () => {
        applyVolumes();
        sfx.click();
      }),
      slider('musicVolume', '配樂', 0, 1, applyVolumes),
      slider('sensitivity', '靈敏度', 0.3, 2.5, () => {}),
      choice(
        '畫質',
        QUALITY,
        () => settings.quality,
        (value) => {
          saveSettings({ quality: value });
          notifyQuality();
        },
      ),
      choice(
        '上下視角',
        { normal: '一般', inverted: '反轉' },
        () => (settings.invertY ? 'inverted' : 'normal'),
        (value) => saveSettings({ invertY: value === 'inverted' }),
      ),
    ];
    for (const control of controls) {
      container.appendChild(control.row);
      panels.push(control);
    }
  }
  $('bMute').addEventListener('click', () => {
    saveSettings({ muted: !settings.muted });
    applyVolumes();
    refresh();
  });
  $('bSettings').addEventListener('click', () => {
    const panel = $('menuSettings');
    panel.hidden = !panel.hidden;
    $('bSettings').setAttribute('aria-expanded', String(!panel.hidden));
  });
  refresh();
}
