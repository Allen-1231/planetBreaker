import { state } from '../core/state.js';
import { $, DPR, V3, camera } from '../core/scene.js';
import { ORDER, PLANETS, SUN_R } from '../data/solarSystem.js';
import { bodies } from '../world/planets.js';
import { KMS, fwd, game, mode, tmpA } from '../game/session.js';
import { enemies } from '../combat/enemies.js';
import { clampN, comboMult } from '../game/score.js';
import { attackBanner, hazards, planetAttack } from '../combat/planetAttacks.js';
import { HOT_ZONE } from '../combat/weapons.js';
import { sfx } from '../audio/sfx.js';
import { boss } from '../combat/sunBoss.js';
import { objective } from '../combat/targeting.js';
import { totalScore } from '../game/flow.js';
import { uiS } from '../input/input.js';
import { Hh, W } from '../render/camera.js';

/* ---------- HUD builders ---------- */
export const pipsEl = $('pips'),
  pips = [];
ORDER.forEach(function (id) {
  const pp = document.createElement('span');
  pp.className = 'pip';
  pp.style.setProperty('--c', PLANETS[id].col);
  pp.title = PLANETS[id].name;
  pp.textContent = PLANETS[id].short;
  pipsEl.appendChild(pp);
  pips.push(pp);
});
export const hpListEl = document.createElement('div');
hpListEl.id = 'hpList';
hpListEl.setAttribute('aria-label', '太陽與行星血量');
export const hpRows = [];
['sun'].concat(ORDER).forEach(function (id) {
  const row = document.createElement('div');
  row.className = 'hr';
  row.innerHTML = '<span class="hn"></span><span class="hb"><i></i></span><span class="hv"></span>';
  row.firstChild.textContent = id === 'sun' ? '太陽' : PLANETS[id].name;
  hpListEl.appendChild(row);
  hpRows.push({
    id: id,
    row: row,
    bar: row.querySelector('i'),
    val: row.querySelector('.hv'),
    cf: -1,
    ct: '',
  });
});
document.body.appendChild(hpListEl);
export function updateHpList() {
  for (let i = 0; i < hpRows.length; i++) {
    var r = hpRows[i],
      f,
      t,
      st = '';
    if (r.id === 'sun') {
      if (boss.alive) {
        f = boss.hp / boss.max;
        t = boss.stage === 1 ? '守衛中' : String(Math.ceil(boss.hp));
        st = boss.stage === 1 ? 'guard' : '';
      } else if (game.bossKilled || boss.dying > 0) {
        f = 0;
        t = '已擊毀';
        st = 'dead';
      } else {
        f = 1;
        t = String(boss.max);
        st = 'wait';
      }
    } else {
      const B = bodies[r.id];
      if (B.state === 'dead') {
        f = 0;
        t = '已擊毀';
        st = 'dead';
      } else {
        f = B.state === 'dying' ? 0 : B.hp / B.maxHp;
        t = B.state === 'dying' ? '崩解中' : Math.ceil(B.hp) + '';
        st = game.tgt === B ? 'tgt' : '';
      }
    }
    const w = (Math.max(0, Math.min(1, f)) * 100).toFixed(1);
    if (w !== r.cf) {
      r.cf = w;
      r.bar.style.width = w + '%';
    }
    if (t + st !== r.ct) {
      r.ct = t + st;
      r.val.textContent = t;
      r.row.className = 'hr' + (st ? ' ' + st : '');
    }
  }
}
export function fmtT(t) {
  const m = Math.floor(t / 60),
    s = Math.floor(t % 60);
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
export function fmtN(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
export const speedEl = $('speed'),
  altEl = $('alt'),
  hullFill = $('hullFill'),
  hullOut = $('hullOut'),
  enFill = $('enFill'),
  enOut = $('enOut'),
  timerEl = $('timer'),
  vigEl = $('vig'),
  navEl = $('nav'),
  cntEl = $('count');
export let heatFill = $('heatFill'),
  heatOut = $('heatOut'),
  bombEl = $('bombs'),
  tgtName = $('tgtName'),
  tgtFill = $('tgtFill'),
  tgtOut = $('tgtOut'),
  crossEl = $('cross'),
  scoreEl = $('score'),
  lastSpeedTxt = '',
  dispScore = 0;
export const comboEl = $('combo'),
  comboN = $('comboN'),
  comboT = $('comboT'),
  comboB = $('comboB');
export const mkCv = $('mk'),
  mk = mkCv.getContext('2d'),
  mkV = new V3();
/* 落點標記：圓圈大小等於真正的爆炸範圍，弧線是剩餘時間。 */
function drawHazards(focal) {
  const inside = hazards.some((h) => game.pos.distanceTo(h.pos) < h.radius);
  if (inside) {
    mk.globalAlpha = 0.7 + 0.3 * Math.sin(game.t * 22);
    mk.fillStyle = '#ff6a5a';
    mk.font = `700 ${22 * DPR * uiS}px Noto Sans TC, sans-serif`;
    mk.textAlign = 'center';
    mk.fillText('在攻擊範圍內，快離開', mkCv.width / 2, mkCv.height * 0.66);
  }
  for (const hazard of hazards) {
    if (hazard.opened && hazard.kind !== 'cloud') continue;
    mkV.copy(hazard.pos).project(camera);
    if (mkV.z >= 1 || Math.abs(mkV.x) > 1.3 || Math.abs(mkV.y) > 1.3) continue;
    const x = (mkV.x * 0.5 + 0.5) * mkCv.width;
    const y = (-mkV.y * 0.5 + 0.5) * mkCv.height;
    const radius = Math.max(12, (hazard.radius * focal) / camera.position.distanceTo(hazard.pos)) * DPR;
    if (radius > mkCv.width * 2) continue;
    const left = hazard.opened ? 1 : 1 - hazard.time / hazard.delay;
    mk.strokeStyle = hazard.kind === 'cloud' ? '#9cf04a' : '#ff4a3a';
    mk.globalAlpha = hazard.opened ? 0.3 : 0.45 + 0.4 * (1 - left);
    mk.lineWidth = 1.5 * DPR;
    mk.beginPath();
    mk.arc(x, y, radius, 0, Math.PI * 2);
    mk.stroke();
    if (hazard.opened) continue;
    mk.lineWidth = 4 * DPR;
    mk.beginPath();
    mk.arc(x, y, radius + 4 * DPR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
    mk.stroke();
  }
}

/* 出招的行星不在畫面內時，在邊緣畫箭頭指向它。 */
function drawAttackerArrow() {
  if (planetAttack.phase !== 'charge' && planetAttack.phase !== 'fire') return;
  mkV.copy(planetAttack.planet.pos).project(camera);
  const behind = mkV.z > 1;
  if (!behind && Math.abs(mkV.x) < 0.95 && Math.abs(mkV.y) < 0.95) return;
  let dx = behind ? -mkV.x : mkV.x;
  let dy = behind ? mkV.y : -mkV.y;
  const scale = 1 / Math.max(Math.abs(dx) / 0.82, Math.abs(dy) / 0.7, 1e-3);
  dx *= scale;
  dy *= scale;
  const size = (17 + 3 * Math.sin(game.t * 14)) * DPR;
  mk.save();
  mk.translate((dx * 0.5 + 0.5) * mkCv.width, (dy * 0.5 + 0.5) * mkCv.height);
  mk.rotate(Math.atan2(dy * mkCv.height, dx * mkCv.width));
  mk.globalAlpha = 0.95;
  mk.fillStyle = '#ff4a3a';
  mk.beginPath();
  mk.moveTo(size, 0);
  mk.lineTo(-size * 0.7, size * 0.8);
  mk.lineTo(-size * 0.25, 0);
  mk.lineTo(-size * 0.7, -size * 0.8);
  mk.fill();
  mk.restore();
}

/* 準星旁的熱度弧：刻度線右側是熾熱區，不必把視線移到角落就能判斷何時停火。 */
function drawHeatArc() {
  if (mode !== 'play' || (game.heat < 0.02 && !game.overheat)) return;
  mkV.copy(game.pos).addScaledVector(fwd, 700).project(camera);
  const x = (mkV.x * 0.5 + 0.5) * mkCv.width;
  const y = (-mkV.y * 0.5 + 0.5) * mkCv.height;
  const radius = 34 * DPR;
  const from = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  const arc = (start, end, color, width, alpha) => {
    mk.strokeStyle = color;
    mk.lineWidth = width * DPR;
    mk.globalAlpha = alpha;
    mk.beginPath();
    mk.arc(x, y, radius, from + sweep * start, from + sweep * end);
    mk.stroke();
  };
  arc(0, 1, '#ffffff', 2, 0.14);
  arc(HOT_ZONE, 1, '#ffb04a', 2, 0.5);
  const color = game.overheat ? '#ff4a3a' : game.heat >= HOT_ZONE ? '#ffb04a' : '#7fe3ff';
  const blink = game.overheat ? 0.55 + 0.4 * Math.sin(performance.now() / 60) : 0.95;
  arc(0, Math.min(1, game.heat), color, 4, blink);
}

const attackEl = $('attack');
let attackText = '';
function updateAttackBanner() {
  const banner = attackBanner();
  attackEl.hidden = !banner || mode !== 'play';
  if (!banner) return;
  const text = banner.kind + banner.title + banner.hint;
  if (text !== attackText) {
    attackText = text;
    attackEl.className = banner.kind;
    attackEl.children[0].textContent = banner.title;
    attackEl.children[1].textContent = banner.hint;
  }
  attackEl.children[2].firstChild.style.transform = `scaleX(${banner.progress.toFixed(3)})`;
}

export function drawMarkers() {
  mk.clearRect(0, 0, mkCv.width, mkCv.height);
  state.mkDirty = true;
  if (!game || mode === 'menu' || mode === 'over') return;
  const f = (Hh * 0.5) / Math.tan((camera.fov * Math.PI) / 360);
  function mark(pos, rad, col, ref, lbl) {
    const dist = camera.position.distanceTo(pos);
    mkV.copy(pos).project(camera);
    if (mkV.z >= 1 || Math.abs(mkV.x) > 1.05 || Math.abs(mkV.y) > 1.05) return null;
    const x = (mkV.x * 0.5 + 0.5) * mkCv.width,
      y = (-mkV.y * 0.5 + 0.5) * mkCv.height,
      half = clampN((rad * f) / dist, 9, 70) * DPR,
      lock = game.lock === ref,
      c = half * 0.45;
    mk.strokeStyle = col;
    mk.lineWidth = (lock ? 2.4 : 1.4) * DPR;
    mk.globalAlpha = lock ? 1 : 0.7;
    mk.beginPath();
    mk.moveTo(x - half, y - half + c);
    mk.lineTo(x - half, y - half);
    mk.lineTo(x - half + c, y - half);
    mk.moveTo(x + half - c, y - half);
    mk.lineTo(x + half, y - half);
    mk.lineTo(x + half, y - half + c);
    mk.moveTo(x + half, y + half - c);
    mk.lineTo(x + half, y + half);
    mk.lineTo(x + half - c, y + half);
    mk.moveTo(x - half + c, y + half);
    mk.lineTo(x - half, y + half);
    mk.lineTo(x - half, y + half - c);
    mk.stroke();
    if (lock || lbl) {
      mk.fillStyle = col;
      mk.globalAlpha = 0.95;
      mk.font = 11 * DPR * uiS + 'px IBM Plex Mono, monospace';
      mk.textAlign = 'center';
      mk.fillText((lbl ? lbl + ' ' : '') + fmtN(dist), x, y + half + 13 * DPR);
    }
    return [x, y, half];
  }
  function hpBar(sc, d) {
    if (!sc) return;
    const bw = Math.max(40 * DPR * uiS, Math.min(sc[2] * 2, 120 * DPR * uiS)),
      bh = 5 * DPR * uiS,
      bx = sc[0] - bw / 2,
      by = sc[1] - sc[2] - 12 * DPR * uiS,
      fr = Math.max(0, d.hp / d.max);
    mk.globalAlpha = 0.95;
    mk.fillStyle = 'rgba(25,0,0,0.78)';
    mk.fillRect(bx - DPR, by - DPR, bw + 2 * DPR, bh + 2 * DPR);
    mk.fillStyle = fr < 0.3 ? '#ff1f1f' : '#ff4a3a';
    mk.fillRect(bx, by, bw * fr, bh);
    mk.strokeStyle = 'rgba(255,120,100,0.8)';
    mk.lineWidth = DPR;
    mk.strokeRect(bx - DPR, by - DPR, bw + 2 * DPR, bh + 2 * DPR);
    mk.fillStyle = '#ff9a8a';
    mk.font = 10 * DPR * uiS + 'px Noto Sans TC, sans-serif';
    mk.textAlign = 'center';
    mk.fillText(d.name, sc[0], by - 4 * DPR * uiS);
  }
  for (let i = 0; i < enemies.length; i++) {
    const d = enemies[i];
    if (d.alive && game.pos.distanceTo(d.pos) < 3200) {
      const sc = mark(d.pos, d.r, '#ff6a52', d);
      hpBar(sc, d);
    }
  }
  drawHazards(f);
  drawAttackerArrow();
  drawHeatArc();
  if (boss.alive) {
    const bsc = mark(boss.pos, SUN_R, '#ffa040', boss, '太陽');
    if (boss.stage === 2)
      hpBar(bsc, { hp: boss.hp, max: boss.max, name: boss.inv > 0 ? '太陽（無敵）' : '太陽' });
  }
  mk.globalAlpha = 1;
}
export function updateHud(dt) {
  if (!game) return;
  updateAttackBanner();
  const kms = Math.round((game.relSpeed || 0) * KMS * 10) / 10;
  const st = kms.toFixed(1);
  if (st !== lastSpeedTxt) {
    speedEl.firstChild.nodeValue = st;
    lastSpeedTxt = st;
  }
  const hp = Math.max(0, game.hull);
  hullFill.style.width = hp + '%';
  hullFill.className = hp < 30 ? 'low' : hp < 60 ? 'mid' : '';
  hullOut.textContent = Math.round(hp) + '%';
  enFill.style.width = game.energy + '%';
  enOut.textContent = Math.round(game.energy) + '%';
  timerEl.textContent = fmtT(game.t);
  heatFill.style.width = game.heat * 100 + '%';
  heatFill.className = game.overheat ? 'low' : game.heat >= HOT_ZONE ? 'mid' : '';
  heatOut.textContent = game.overheat
    ? '過熱鎖定'
    : game.heat >= HOT_ZONE
      ? '熾熱 傷害 ×1.6'
      : Math.round(game.heat * 100) + '%';
  bombEl.textContent = '炸彈 ' + game.bombs;
  $('bBomb').textContent = '炸彈 ' + game.bombs;
  dispScore += (totalScore() - dispScore) * 0.2;
  if (Math.abs(totalScore() - dispScore) < 1) dispScore = totalScore();
  scoreEl.textContent = fmtN(dispScore);
  const T0 = objective();
  if (T0) {
    tgtName.textContent = T0.name;
    tgtFill.style.width = T0.frac * 100 + '%';
    tgtFill.className = T0.shield ? 'sh' : T0.boss ? 'bs' : '';
    tgtOut.textContent = fmtN(game.pos.distanceTo(T0.pos) - T0.R);
  } else {
    tgtName.textContent = '全數擊碎';
    tgtFill.style.width = '0%';
    tgtOut.textContent = '';
  }
  const np = game.altInfo;
  if (np && np.rel < 3 && np.id !== 'sun') {
    const info = PLANETS[np.id],
      km = Math.round(((np.alt / info.R) * info.km) / 100) * 100;
    altEl.textContent = info.name + ' · 高度 ' + fmtN(km) + ' km';
    altEl.className = np.rel < 0.12 ? 'hot' : np.rel < 0.6 ? 'close' : '';
  } else if (np && np.id === 'sun' && np.rel < 2) {
    altEl.textContent = '太陽 · 距離 ' + fmtN(np.alt) + ' 單位';
    altEl.className = np.rel < 0.5 ? 'hot' : 'close';
  } else {
    altEl.textContent = '深空巡航';
    altEl.className = '';
  }
  if (game.chillT > 0) {
    altEl.textContent = '推進器凍結';
    altEl.className = 'hot';
  }
  if (game.gmag > 0.8) altEl.textContent += ' · 引力 ' + game.gmag.toFixed(1);
  if (game.pos.length() > 16000) {
    altEl.textContent = '太陽系邊界・引力場正在拉你回來';
    altEl.className = 'hot';
  }
  updateHpList();
  pips.forEach(function (p, i) {
    const B = bodies[ORDER[i]];
    p.classList.toggle('done', B.state === 'dead');
    p.classList.toggle('next', game.tgt === B && B.state !== 'dead');
  });
  let vig = 0,
    vc = 'rgba(255,70,50,0.6)';
  if (hp < 30) vig = Math.max(vig, ((30 - hp) / 30) * 0.6 + 0.15);
  if (state.redVig > 0) {
    vig = Math.max(vig, state.redVig * 0.65);
    state.redVig = Math.max(0, state.redVig - 2.4 * dt);
  }
  if (state.flashVig > 0) {
    vig = Math.max(vig, state.flashVig * 0.8);
    vc = 'rgba(255,240,220,0.8)';
    state.flashVig = Math.max(0, state.flashVig - 1.5 * dt);
  }
  if (state.acid > 0) {
    vig = Math.max(vig, state.acid * 0.75);
    vc = 'rgba(130,230,40,0.55)';
    state.acid = Math.max(0, state.acid - 3 * dt);
    sfx.acid();
  } else if (game.chillT > 0) {
    vig = Math.max(vig, Math.min(0.7, game.chillT * 0.5));
    vc = 'rgba(140,225,255,0.6)';
  }
  vigEl.style.setProperty('--vc', vc);
  vigEl.style.opacity = mode === 'play' || mode === 'pause' ? vig.toFixed(2) : 0;
  // crosshair
  tmpA.copy(game.pos).addScaledVector(fwd, 700).project(camera);
  crossEl.style.transform =
    tmpA.z < 1
      ? 'translate(' +
        ((tmpA.x * 0.5 + 0.5) * W).toFixed(1) +
        'px,' +
        ((-tmpA.y * 0.5 + 0.5) * Hh).toFixed(1) +
        'px)'
      : 'translate(-999px,-999px)';
  crossEl.dataset.hit = state.crossHit > 0 ? state.crossKind : '';
  state.crossHit = Math.max(0, state.crossHit - dt);
  crossEl.classList.toggle('hot', game.overheat);
  crossEl.classList.toggle('lock', !!game.lock);
  if (game.combo > 0) {
    comboEl.style.display = 'block';
    comboN.textContent = '×' + comboMult();
    comboT.textContent = '連擊 ' + game.combo;
    comboB.style.width = Math.max(0, (game.comboT / (4.2 + 1.2 * game.up.chain)) * 100) + '%';
    comboEl.className = 'm' + comboMult();
  } else comboEl.style.display = 'none';
  drawMarkers();
  // nav marker to target
  if (T0 && mode === 'play') {
    tmpA.copy(T0.pos).project(camera);
    let onScreen = tmpA.z < 1 && Math.abs(tmpA.x) < 0.92 && Math.abs(tmpA.y) < 0.88,
      d = game.pos.distanceTo(T0.pos),
      dx = tmpA.x,
      dy = tmpA.y;
    if (tmpA.z > 1) {
      dx = -dx;
      dy = -dy;
    }
    // 標籤放在目標上緣，才不會擋住準星
    const topEdge = ((T0.R / d) * Hh * 0.5) / Math.tan((camera.fov * Math.PI) / 360);
    const arrow = navEl.firstChild;
    navEl.lastChild.textContent = T0.label + ' ' + fmtN(d - T0.R);
    if (onScreen && d > T0.R * 2.2) {
      arrow.className = 'dia';
      navEl.style.transform =
        'translate(' +
        ((dx * 0.5 + 0.5) * W - 11).toFixed(1) +
        'px,' +
        Math.max(50, (-dy * 0.5 + 0.5) * Hh - topEdge - 46).toFixed(1) +
        'px)';
      arrow.style.transform = '';
    } else if (onScreen) navEl.style.transform = 'translate(-999px,-999px)';
    else {
      const m = Math.max(Math.abs(dx) / 0.9, Math.abs(dy) / 0.8) || 1;
      dx /= m;
      dy /= m;
      arrow.className = '';
      navEl.style.transform =
        'translate(' +
        ((dx * 0.5 + 0.5) * W - 11).toFixed(1) +
        'px,' +
        ((-dy * 0.5 + 0.5) * Hh - 11).toFixed(1) +
        'px)';
      arrow.style.transform = 'rotate(' + (Math.atan2(-dy, dx) + Math.PI / 2).toFixed(3) + 'rad)';
    }
  } else navEl.style.transform = 'translate(-999px,-999px)';
}
