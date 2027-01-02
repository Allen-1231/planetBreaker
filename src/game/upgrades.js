/* 擊碎行星後的強化選擇。強化的文字與數值在 data/upgrades.js。 */
import { sfx } from '../audio/sfx.js';
import { $ } from '../core/scene.js';
import { state } from '../core/state.js';
import { UPGRADES } from '../data/upgrades.js';
import { tryLock } from '../input/input.js';
import { news } from '../ui/news.js';
import { setMode } from './flow.js';
import { HULL_MAX, game, mode } from './session.js';

const CHOICES = 3;
const ICONS = {
  rapid: 'M3 7h9M3 12h13M3 17h9M17 8l4 4-4 4',
  twin: 'M4 8h13M4 16h13M17 5l4 3-4 3M17 13l4 3-4 3',
  spread: 'M4 12h16M4 12l14-7M4 12l14 7',
  pierce: 'M2 12h20M17 7l5 5-5 5M9 5v14M13 5v14',
  rail: 'M3 9h18M3 15h18M7 9v6M12 9v6M17 9v6',
  arc: 'M13 2L5 13h6l-1 9 9-12h-6z',
  swarm: 'M5 19l6-6M12 20l5-5M4 12l5-5M11 13l1-5 5 5zM17 15l1-4 3 3zM9 7l1-4 4 4z',
  drone: 'M12 9a3 3 0 100 6 3 3 0 000-6zM4 5l5 5M20 5l-5 5M4 19l5-5M20 19l-5-5',
  bomb: 'M12 7a7 7 0 100 14 7 7 0 000-14zM12 7V3M12 3l4-1M9 14h6M12 11v6',
  cool: 'M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 4l3 2 3-2M9 20l3-2 3 2',
  core: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  hunter: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 1v6M12 17v6M1 12h6M17 12h6',
  shield: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z',
  hull: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  leech: 'M12 21s-8-5-8-11a4.5 4.5 0 018-3 4.5 4.5 0 018 3c0 6-8 11-8 11zM12 10v6M9 13h6',
  drive: 'M4 12l7-7v4h9v6h-9v4zM2 7v10',
  frenzy: 'M12 2c1 5 6 6 6 12a6 6 0 01-12 0c0-3 2-4 2-7 2 1 3 2 4-5z',
};
const TAG_CLASS = { 火力: 'fire', 支援: 'aid', 熱能: 'heat', 生存: 'life', 機動: 'move' };

export const newUp = () => Object.fromEntries(UPGRADES.map(({ id }) => [id, 0]));

/* 選取當下立刻生效的部分；其餘效果在各系統計算時讀取 game.up。 */
function applyUpgrade(id) {
  if (id === 'bomb') game.bombs += 2;
  else if (id === 'hull') game.hull = Math.min(HULL_MAX, game.hull + 40);
  else if (id === 'shield') game.shieldWait = 0;
}

function shuffled(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/* 每次的三張卡至少來自兩種類別，避免三選一其實沒得選。 */
function drawChoices() {
  const pool = shuffled(UPGRADES.filter((upgrade) => game.up[upgrade.id] < upgrade.max));
  const picks = pool.slice(0, CHOICES);
  if (picks.length === CHOICES && picks.every((one) => one.tag === picks[0].tag)) {
    const other = pool.find((one) => one.tag !== picks[0].tag);
    if (other) picks[CHOICES - 1] = other;
  }
  return picks;
}

const icon = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[id]}"/></svg>`;

function createCard(upgrade, index) {
  const level = game.up[upgrade.id];
  const card = document.createElement('button');
  card.type = 'button';
  card.className = `ucard ${TAG_CLASS[upgrade.tag]}`;
  card.innerHTML = `
    <span class="utop">${icon(upgrade.id)}<span class="utag">${upgrade.tag}</span><kbd>${index + 1}</kbd></span>
    <b>${upgrade.name}</b>
    <span class="ud">${upgrade.desc}</span>
    <span class="ul">${level ? `等級 ${level} → ${level + 1}` : '新能力'}<span class="dots"></span></span>`;
  const dots = card.querySelector('.dots');
  for (let i = 0; i < upgrade.max; i++) {
    const dot = document.createElement('i');
    if (i < level) dot.className = 'on';
    else if (i === level) dot.className = 'next';
    dots.append(dot);
  }
  card.addEventListener('click', () => selectUpgrade(index));
  return card;
}

/* 已擁有的強化，幫助玩家判斷要繼續堆疊還是補足缺口。 */
function showOwned() {
  const owned = UPGRADES.filter(({ id }) => game.up[id]);
  $('owned').hidden = !owned.length;
  $('owned').innerHTML = owned
    .map(({ id, name, tag }) => `<span class="${TAG_CLASS[tag]}">${icon(id)}${name} ${game.up[id]}</span>`)
    .join('');
}

export let pickSel = -1;

export function offerUpgrades() {
  game.offer = drawChoices();
  if (!game.offer.length) return;
  $('cards').replaceChildren(...game.offer.map(createCard));
  showOwned();
  pickSel = -1;
  $('bPickOk').disabled = true;
  $('bPickOk').textContent = '請先選一項';
  setMode('pick');
  if (document.pointerLockElement) document.exitPointerLock();
  sfx.offer();
}

export function selectUpgrade(index) {
  if (mode !== 'pick' || !game.offer?.[index]) return;
  pickSel = index;
  [...$('cards').children].forEach((card, i) => card.classList.toggle('sel', i === index));
  $('bPickOk').disabled = false;
  $('bPickOk').textContent = `確定：${game.offer[index].name}`;
  sfx.click();
}

export function chooseUpgrade(index) {
  if (mode !== 'pick' || !game.offer?.[index]) return;
  const { id, name } = game.offer[index];
  game.up[id]++;
  applyUpgrade(id);
  game.offer = null;
  game.picked++;
  news(`強化：${name}${game.up[id] > 1 ? ` Lv.${game.up[id]}` : ''}`, 'good', true);
  setMode('play');
  state.keys = {};
  state.mouseL = state.mouseR = false;
  tryLock();
  sfx.upgrade();
}

$('bPickOk').addEventListener('click', () => {
  if (pickSel >= 0) chooseUpgrade(pickSel);
});
