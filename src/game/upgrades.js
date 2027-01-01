import { state } from '../core/state.js';
import { $ } from '../core/scene.js';
import { sfx } from '../audio/sfx.js';
import { news } from '../ui/news.js';
import { HULL_MAX, game, mode } from './session.js';
import { setMode } from './flow.js';
import { tryLock } from '../input/input.js';

/* ---------- upgrades ---------- */
export const UPGRADES = [
  { id: 'rapid', name: '超頻機炮', desc: '射速提高 22%，火力更連貫。', max: 3 },
  { id: 'twin', name: '雙槍齊射', desc: '兩側機炮同時開火，火力加倍。', max: 1 },
  { id: 'spread', name: '扇形散射', desc: '每次射擊多射出斜向光束，更容易命中。', max: 2 },
  { id: 'pierce', name: '貫穿光束', desc: '光束可貫穿敵機與岩石，最多再打中兩個目標。', max: 1 },
  { id: 'homing', name: '導引光束', desc: '光束會自動偏向附近的敵人。', max: 2 },
  { id: 'cool', name: '液冷核心', desc: '升溫 −20%、冷卻 +30%，能更久維持在熾熱區。', max: 2 },
  { id: 'vent', name: '過熱衝擊波', desc: '過熱的瞬間釋放衝擊波，震傷周圍敵人並清除敵彈。', max: 2 },
  { id: 'arc', name: '電弧連鎖', desc: '命中敵機時，電弧會跳向附近另一架，造成 50% 傷害。', max: 2 },
  { id: 'hunter', name: '弱點獵手', desc: '行星破綻延長 0.5 秒，期間傷害倍率再 +0.5。', max: 2 },
  { id: 'leech', name: '殘骸回收', desc: '每擊落一架敵機就修復船體，戰艦修復更多。', max: 2 },
  { id: 'bomb', name: '核融合彈頭', desc: '炸彈範圍與威力提升，立刻補 2 顆。', max: 2 },
  { id: 'hull', name: '複合裝甲', desc: '承受傷害 −12%，並立即修復 40% 船體。', max: 3 },
  { id: 'drive', name: '推進增幅', desc: '加速更省能量，能量回復更快。', max: 2 },
  { id: 'chain', name: '連擊延長', desc: '連擊維持時間 +1.2 秒，倍率更好維持。', max: 2 },
];
export function newUp() {
  const o = {};
  UPGRADES.forEach(function (u) {
    o[u.id] = 0;
  });
  return o;
}
export function applyUp(id) {
  if (id === 'bomb') game.bombs += 2;
  else if (id === 'hull') game.hull = Math.min(HULL_MAX, game.hull + 40);
}
export function offerUpgrades() {
  const pool = UPGRADES.filter(function (u) {
    return game.up[u.id] < u.max;
  });
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1)),
      t = pool[i];
    pool[i] = pool[j];
    pool[j] = t;
  }
  game.offer = pool.slice(0, 3);
  if (!game.offer.length) return;
  const box = $('cards');
  box.innerHTML = '';
  game.offer.forEach(function (u, i) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ucard';
    b.innerHTML = '<span class="uk"></span><b></b><span class="ud"></span><span class="ul"></span>';
    b.children[0].textContent = String(i + 1);
    b.children[1].textContent = u.name;
    b.children[2].textContent = u.desc;
    b.children[3].textContent = game.up[u.id]
      ? '等級 ' + game.up[u.id] + ' → ' + (game.up[u.id] + 1)
      : '新能力';
    b.addEventListener('click', function () {
      selectUpgrade(i);
    });
    box.appendChild(b);
  });
  pickSel = -1;
  const okb = $('bPickOk');
  if (okb) {
    okb.disabled = true;
    okb.textContent = '請先選一項';
  }
  setMode('pick');
  try {
    if (document.exitPointerLock) document.exitPointerLock();
  } catch (_) {}
  sfx.offer();
}
export let pickSel = -1;
export function selectUpgrade(i) {
  if (mode !== 'pick' || !game.offer || !game.offer[i]) return;
  pickSel = i;
  const cs = $('cards').children;
  for (let k = 0; k < cs.length; k++) cs[k].classList.toggle('sel', k === i);
  const okb = $('bPickOk');
  okb.disabled = false;
  okb.textContent = '確定：' + game.offer[i].name;
  sfx.click();
}
$('bPickOk').addEventListener('click', function () {
  if (pickSel >= 0) chooseUpgrade(pickSel);
});
export function chooseUpgrade(i) {
  if (mode !== 'pick' || !game.offer || !game.offer[i]) return;
  const u = game.offer[i];
  game.up[u.id]++;
  applyUp(u.id);
  game.offer = null;
  game.picked++;
  news('強化：' + u.name + (game.up[u.id] > 1 ? ' Lv.' + game.up[u.id] : ''), 'good', true);
  setMode('play');
  state.keys = {};
  state.mouseL = state.mouseR = false;
  tryLock();
  sfx.upgrade();
}
