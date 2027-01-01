import { state } from '../core/state.js';
import { $ } from '../core/scene.js';

/* ---------- news / captions ---------- */
export let newsEl = $('news'),
  capEl = $('cap'),
  lastNews = -99;
export function news(text, kind, force) {
  const now = performance.now() / 1000;
  if (!force && now - lastNews < 0.8) return;
  const d = document.createElement('div');
  d.className = 'toast' + (kind ? ' ' + kind : '');
  const em = document.createElement('em');
  em.textContent = kind === 'bad' ? '警告' : kind === 'good' ? '得分' : '通報';
  d.appendChild(em);
  d.appendChild(document.createTextNode(text));
  newsEl.appendChild(d);
  while (newsEl.children.length > 3) newsEl.removeChild(newsEl.firstChild);
  setTimeout(function () {
    if (d.parentNode) d.parentNode.removeChild(d);
  }, 4300);
  lastNews = now;
}
export const FACTS = {
  mercury: ['水星', '太陽系最小的行星，公轉一圈只要 88 天，但自轉很慢，日出到日出要 176 個地球日。'],
  venus: ['金星', '自轉方向與其他行星相反，一天比一年還長；表面溫度高到足以熔化鉛。'],
  pluto: ['冥王星', '軌道傾斜又偏心，有時比海王星更靠近太陽；自轉像滾動般躺著。'],
  earth: ['地球', '唯一已知擁有液態海洋與生命的行星。夜側的點點燈火，是人類。'],
  mars: ['火星', '擁有太陽系最高的火山——奧林帕斯山，高約 22 公里。'],
  belt: ['小行星帶', '真實的小行星帶其實非常空曠。這個版本的比較擠，請見諒。'],
  jupiter: ['木星', '太陽系最大的行星。大紅斑是一場存在了近兩百年的風暴，寬度約與地球相當。'],
  saturn: ['土星環', '土星的密度比水還低；環寬幾十萬公里，厚度卻只有約十公尺到一公里。'],
  uranus: ['天王星', '側躺著繞太陽，一個冬天長達二十一年。'],
  neptune: ['海王星', '太陽系風速最快的行星，風速可超過每小時 2,000 公里。'],
};
export function caption(key) {
  const f = FACTS[key];
  capEl.firstChild.textContent = f[0];
  capEl.lastChild.textContent = f[1];
  capEl.classList.add('on');
  state.capTimer = 6.5;
}
