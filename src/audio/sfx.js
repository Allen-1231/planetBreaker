/* 所有音效。每個函式只描述「聽起來是什麼」，發聲細節在 engine.js。
   設計原則：常出現的聲音（射擊、命中）短而輕，少見的事件（擊碎行星）長而厚。 */
import { bell, duckMusic, graph, hiss, tone } from './engine.js';

const vary = (value, amount = 0.06) => value * (1 + (Math.random() * 2 - 1) * amount);
const now = () => graph.ctx.currentTime;

/* 同一種音效的最短間隔，避免大量事件同時發生時疊成噪音。 */
const lastPlayed = {};
function tooSoon(name, seconds) {
  if (!graph) return true;
  const time = now();
  if (time - (lastPlayed[name] ?? -1) < seconds && time >= lastPlayed[name]) return true;
  lastPlayed[name] = time;
  return false;
}

const SEMITONE = 2 ** (1 / 12);
const D4 = 293.66;
const note = (semitones) => D4 * SEMITONE ** semitones;

export const sfx = {
  /* ---- 武器 ---- */
  /* 三層：短促的氣爆（打擊感）、下滑的能量聲（科幻感）、低頻的後座力 */
  shot(hot) {
    if (tooSoon('shot', 0.04)) return;
    const pitch = hot ? 880 : 1180;
    tone({
      freq: vary(pitch),
      to: 170,
      type: 'sawtooth',
      cutoff: 3200,
      cutoffTo: 500,
      gain: 0.13,
      attack: 0.001,
      decay: 0.1,
    });
    tone({ freq: vary(pitch * 1.5), to: 320, type: 'triangle', gain: 0.15, attack: 0.001, decay: 0.07 });
    tone({ freq: vary(165), to: 46, gain: hot ? 0.62 : 0.52, attack: 0.001, decay: 0.1 });
    hiss({ from: vary(hot ? 3000 : 4600), to: 700, gain: hot ? 0.3 : 0.2, attack: 0.001, decay: 0.045 });
  },
  /* 磁軌砲：先是清脆的放電，再是厚重的低頻與餘響 */
  railShot() {
    if (!graph) return;
    duckMusic(0.5, 0.4);
    hiss({ filter: 'highpass', from: 5200, to: 1500, gain: 0.4, attack: 0.001, decay: 0.12, send: 0.35 });
    tone({
      freq: 1900,
      to: 90,
      type: 'sawtooth',
      cutoff: 6000,
      cutoffTo: 300,
      gain: 0.26,
      attack: 0.001,
      decay: 0.28,
      send: 0.3,
    });
    tone({ freq: 120, to: 30, gain: 0.85, attack: 0.001, decay: 0.42 });
    tone({ freq: 240, to: 1250, type: 'triangle', gain: 0.07, attack: 0.3, decay: 0.12, at: now() + 0.3 }); // 重新充能
  },
  swarm() {
    if (tooSoon('swarm', 0.1)) return;
    for (const delay of [0, 0.06])
      hiss({ from: 700, to: 3400, q: 1.3, gain: 0.2, attack: 0.02, decay: 0.32, at: now() + delay });
  },
  dash() {
    if (!graph) return;
    hiss({ from: 900, to: 5200, q: 0.8, gain: 0.42, attack: 0.008, decay: 0.26, send: 0.15 });
    tone({ freq: 210, to: 70, type: 'triangle', gain: 0.42, attack: 0.003, decay: 0.22 });
  },
  boostStart() {
    if (tooSoon('boostStart', 0.4)) return;
    hiss({ filter: 'lowpass', from: 300, to: 2600, gain: 0.42, attack: 0.05, decay: 0.6, send: 0.1 });
    tone({ freq: 48, to: 96, gain: 0.5, attack: 0.03, decay: 0.5 });
  },
  dashThrough() {
    if (!graph) return;
    [7, 14, 19].forEach((step, i) =>
      tone({
        freq: note(step),
        type: 'triangle',
        gain: 0.14,
        attack: 0.002,
        decay: 0.22,
        at: now() + i * 0.045,
        send: 0.25,
      }),
    );
  },
  shieldHit() {
    if (!graph) return;
    bell({ freq: 420, ratio: 1.41, depth: 2.2, gain: 0.3, attack: 0.002, decay: 0.7, send: 0.35 });
    hiss({ from: 3600, to: 800, q: 1.2, gain: 0.25, attack: 0.002, decay: 0.3 });
  },
  shieldReady() {
    if (!graph) return;
    tone({ freq: note(0), to: note(12), type: 'triangle', gain: 0.12, attack: 0.05, decay: 0.3, send: 0.2 });
  },
  overheat() {
    if (!graph) return;
    hiss({ from: 5200, to: 900, q: 0.5, gain: 0.352, attack: 0.01, decay: 0.9, send: 0.15 });
    tone({ freq: 520, to: 130, type: 'sawtooth', cutoff: 1600, cutoffTo: 200, gain: 0.208, decay: 0.5 });
  },
  gunReady() {
    if (!graph) return;
    tone({ freq: note(7), type: 'triangle', gain: 0.144, decay: 0.12 });
    tone({ freq: note(12), type: 'triangle', gain: 0.16, decay: 0.2, at: now() + 0.07 });
  },
  bombLaunch() {
    if (!graph) return;
    tone({
      freq: 90,
      to: 260,
      type: 'sawtooth',
      cutoff: 500,
      cutoffTo: 1400,
      gain: 0.32,
      attack: 0.02,
      decay: 0.45,
    });
    hiss({ from: 400, to: 2400, gain: 0.32, attack: 0.03, decay: 0.45, send: 0.1 });
  },

  /* ---- 命中 ---- */
  hitEnemy() {
    if (tooSoon('hitEnemy', 0.045)) return;
    bell({ freq: vary(1650, 0.04), ratio: 1.41, depth: 0.8, gain: 0.247, attack: 0.001, decay: 0.07 });
  },
  hitPlanet(weak) {
    if (tooSoon('hitPlanet', 0.07)) return;
    if (weak) {
      bell({
        freq: vary(note(24), 0.01),
        ratio: 3,
        depth: 0.7,
        gain: 0.21,
        attack: 0.001,
        decay: 0.16,
        send: 0.1,
      });
      tone({ freq: 130, to: 55, gain: 0.48, attack: 0.002, decay: 0.1 });
    } else {
      hiss({ filter: 'lowpass', from: vary(950, 0.15), to: 180, gain: 0.36, attack: 0.002, decay: 0.1 });
      tone({ freq: vary(95, 0.1), to: 48, gain: 0.3, attack: 0.002, decay: 0.09 });
    }
  },
  kill(pan = 0, volume = 1) {
    if (tooSoon('kill', 0.05)) return;
    hiss({
      filter: 'lowpass',
      from: vary(3200),
      to: 160,
      gain: 0.54 * volume,
      attack: 0.002,
      decay: 0.42,
      pan,
      send: 0.18,
    });
    tone({ freq: vary(170), to: 42, gain: 0.54 * volume, attack: 0.002, decay: 0.28, pan });
    bell({ freq: note(19), ratio: 2, depth: 0.5, gain: 0.09, attack: 0.002, decay: 0.16, at: now() + 0.03 });
  },
  explosion(pan = 0, volume = 1) {
    if (tooSoon('explosion', 0.08)) return;
    hiss({
      filter: 'lowpass',
      from: 2600,
      to: 90,
      gain: 0.42 * volume,
      attack: 0.003,
      decay: 1.0,
      pan,
      send: 0.3,
    });
    hiss({ from: 900, to: 260, q: 0.6, gain: 0.16 * volume, attack: 0.05, decay: 1.2, pan, send: 0.3 });
    tone({ freq: 120, to: 30, gain: 0.42 * volume, attack: 0.003, decay: 0.7, pan });
  },
  /* 擊碎行星：衝擊 → 低頻下沉 → 碎石餘響 */
  /* 星體塌縮：所有聲音往上吸，停頓一瞬，接著才是爆炸 */
  collapse() {
    if (!graph) return;
    const SECONDS = 2.3;
    duckMusic(0.2, SECONDS);
    for (const detune of [-12, 12])
      tone({
        freq: 41,
        to: 330,
        type: 'sawtooth',
        detune,
        cutoff: 180,
        cutoffTo: 3000,
        q: 4,
        gain: 0.13,
        attack: SECONDS * 0.95,
        decay: 0.04,
        send: 0.2,
      });
    hiss({ from: 200, to: 6500, q: 1.1, gain: 0.3, attack: SECONDS * 0.96, decay: 0.04, send: 0.2 });
    for (let i = 0; i < 9; i++)
      tone({
        freq: vary(75, 0.25),
        to: 34,
        gain: 0.34,
        attack: 0.002,
        decay: 0.16,
        at: now() + SECONDS * (1 - (1 - i / 9) ** 1.6),
      });
  },
  planetDestroyed() {
    if (!graph) return;
    duckMusic(0.75, 2.2);
    const at = now();
    hiss({ filter: 'lowpass', from: 7000, to: 70, gain: 0.55, attack: 0.004, decay: 2.8, send: 0.45 });
    tone({ freq: 105, to: 24, glide: 1.3, gain: 0.6, attack: 0.004, hold: 0.15, decay: 2.2 });
    tone({ freq: 52, to: 27, type: 'triangle', gain: 0.35, attack: 0.02, decay: 2.8 });
    for (let i = 0; i < 9; i++) {
      hiss({
        from: vary(1500, 0.6),
        to: 300,
        q: 2,
        gain: 0.07,
        attack: 0.002,
        decay: 0.16 + Math.random() * 0.2,
        at: at + 0.35 + Math.random() * 1.5,
        pan: Math.random() * 1.6 - 0.8,
        send: 0.4,
      });
    }
    [0, 7, 12, 15].forEach((step, i) =>
      bell({
        freq: note(step),
        ratio: 1,
        depth: 0.6,
        gain: 0.07,
        attack: 0.02,
        decay: 2,
        at: at + 0.9 + i * 0.1,
        send: 0.5,
      }),
    );
  },

  /* ---- 受傷 ---- */
  hurt(strength) {
    if (tooSoon('hurt', 0.07)) return;
    hiss({ filter: 'lowpass', from: 1500, to: 160, gain: 0.28 + 0.28 * strength, attack: 0.002, decay: 0.2 });
    tone({ freq: 125, to: 42, type: 'triangle', gain: 0.4 + 0.3 * strength, attack: 0.002, decay: 0.24 });
    bell({
      freq: vary(340),
      ratio: 1.73,
      depth: 1.6,
      gain: 0.1 + 0.06 * strength,
      attack: 0.001,
      decay: 0.16,
    });
  },
  acid() {
    if (tooSoon('acid', 0.22)) return;
    hiss({ from: vary(5200, 0.2), to: 3400, q: 1.6, gain: 0.112, attack: 0.02, decay: 0.25 });
  },

  /* ---- 行星攻擊 ---- */
  /* 蓄力：長度與蓄力秒數相同，音高與亮度一路升高，聽得出何時要發射 */
  planetCharge(seconds, ultimate) {
    if (!graph) return;
    // 終極技多一聲低沉的號角，聽到就知道這次不一樣
    if (ultimate)
      for (const step of [-24, -17, -12])
        tone({
          freq: note(step),
          type: 'sawtooth',
          cutoff: 300,
          cutoffTo: 1500,
          q: 2,
          gain: 0.13,
          attack: 0.15,
          hold: 0.7,
          decay: 0.8,
          send: 0.4,
        });
    duckMusic(0.35, seconds);
    for (const detune of [-9, 9]) {
      tone({
        freq: 73,
        to: 220,
        type: 'sawtooth',
        detune,
        cutoff: 260,
        cutoffTo: 2600,
        q: 3,
        gain: 0.1,
        attack: seconds * 0.9,
        decay: 0.12,
        send: 0.2,
      });
    }
    hiss({ from: 300, to: 3600, q: 2.2, gain: 0.09, attack: seconds * 0.92, decay: 0.1, send: 0.2 });
    // 警示音越來越密
    let at = now();
    const end = at + seconds;
    while (at < end - 0.08) {
      tone({ freq: note(10), type: 'triangle', gain: 0.1, decay: 0.07, at });
      tone({ freq: note(15), type: 'triangle', gain: 0.06, decay: 0.07, at });
      at += Math.max(0.11, (end - at) * 0.3);
    }
  },
  planetFire(kind) {
    if (!graph || tooSoon(`fire-${kind}`, 0.1)) return;
    if (kind === 'beam') {
      for (const detune of [-14, 0, 14])
        tone({
          freq: 110,
          to: 82,
          type: 'sawtooth',
          detune,
          cutoff: 3400,
          cutoffTo: 500,
          q: 2,
          gain: 0.12,
          attack: 0.01,
          hold: 0.8,
          decay: 0.5,
          send: 0.2,
        });
      hiss({ from: 2600, to: 1100, q: 0.6, gain: 0.16, attack: 0.01, hold: 0.7, decay: 0.5, send: 0.2 });
      tone({ freq: 70, to: 36, gain: 0.45, attack: 0.004, decay: 0.7 });
    } else if (kind === 'bolts') {
      tone({
        freq: 330,
        to: 72,
        type: 'sawtooth',
        cutoff: 1900,
        cutoffTo: 240,
        gain: 0.391,
        decay: 0.28,
        send: 0.15,
      });
      hiss({ filter: 'lowpass', from: 2400, to: 260, gain: 0.46, attack: 0.003, decay: 0.3, send: 0.15 });
    } else if (kind === 'missile') {
      hiss({ from: 500, to: 2600, q: 1, gain: 0.391, attack: 0.03, decay: 0.5, send: 0.15 });
      tone({ freq: 120, to: 300, type: 'triangle', gain: 0.299, attack: 0.02, decay: 0.3 });
    } else if (kind === 'blade') {
      bell({ freq: 196, ratio: 2.76, depth: 2.4, gain: 0.368, attack: 0.004, decay: 1.1, send: 0.35 });
      hiss({ from: 6000, to: 900, q: 1.4, gain: 0.276, attack: 0.02, decay: 0.8, send: 0.3 });
    } else if (kind === 'nova') {
      tone({ freq: 92, to: 26, gain: 0.8, attack: 0.004, decay: 1.3, send: 0.2 });
      hiss({ filter: 'lowpass', from: 3600, to: 180, gain: 0.5, attack: 0.01, decay: 1.5, send: 0.35 });
      bell({ freq: 110, ratio: 1.5, depth: 3, gain: 0.2, attack: 0.01, decay: 1.6, send: 0.4 });
    } else if (kind === 'pull') {
      tone({
        freq: 62,
        to: 38,
        type: 'sawtooth',
        cutoff: 420,
        cutoffTo: 130,
        gain: 0.3,
        attack: 0.4,
        hold: 2.4,
        decay: 1.2,
      });
      hiss({ from: 240, to: 700, q: 1.2, gain: 0.2, attack: 0.5, hold: 2.4, decay: 1.1, send: 0.2 });
    } else {
      hiss({ from: 1800, to: 500, q: 0.7, gain: 0.286, attack: 0.05, decay: 0.8, send: 0.25 });
    }
  },
  strikeMark() {
    if (tooSoon('strikeMark', 0.12)) return;
    tone({ freq: note(22), to: note(17), type: 'triangle', gain: 0.225, decay: 0.13 });
  },
  strikeBlast(lightning, volume) {
    if (tooSoon('strikeBlast', 0.06)) return;
    if (lightning) {
      hiss({
        filter: 'highpass',
        from: 1800,
        to: 700,
        gain: 0.42 * volume,
        attack: 0.001,
        decay: 0.22,
        send: 0.3,
      });
      tone({
        freq: 95,
        to: 34,
        type: 'sawtooth',
        cutoff: 800,
        cutoffTo: 90,
        gain: 0.42 * volume,
        attack: 0.002,
        decay: 0.7,
        send: 0.2,
      });
    } else sfx.explosion(0, volume * 0.8);
  },
  exposed() {
    if (!graph) return;
    [0, 7, 12].forEach((step, i) =>
      bell({
        freq: note(step + 7),
        ratio: 2,
        depth: 0.7,
        gain: 0.11,
        attack: 0.003,
        decay: 0.55,
        at: now() + i * 0.07,
        send: 0.25,
      }),
    );
  },

  /* ---- 提示 ---- */
  warn() {
    if (tooSoon('warn', 0.5)) return;
    for (const delay of [0, 0.16]) {
      tone({ freq: note(10), type: 'triangle', gain: 0.13, hold: 0.04, decay: 0.07, at: now() + delay });
      tone({ freq: note(4), type: 'triangle', gain: 0.09, hold: 0.04, decay: 0.07, at: now() + delay });
    }
  },
  orb() {
    if (!graph) return;
    [12, 16, 19].forEach((step, i) =>
      bell({
        freq: note(step),
        ratio: 2,
        depth: 0.5,
        gain: 0.112,
        attack: 0.002,
        decay: 0.3,
        at: now() + i * 0.05,
        send: 0.2,
      }),
    );
  },
  hover() {
    if (tooSoon('hover', 0.05)) return;
    tone({ freq: note(12), gain: 0.06, decay: 0.05 });
  },
  click() {
    if (!graph) return;
    tone({ freq: note(7), type: 'triangle', gain: 0.198, decay: 0.07 });
    tone({ freq: note(14), type: 'triangle', gain: 0.132, decay: 0.1, at: now() + 0.035 });
  },
  offer() {
    if (!graph) return;
    [0, 4, 7, 11].forEach((step, i) =>
      bell({
        freq: note(step),
        ratio: 2,
        depth: 0.6,
        gain: 0.075,
        attack: 0.004,
        decay: 0.7,
        at: now() + i * 0.08,
        send: 0.35,
      }),
    );
  },
  upgrade() {
    if (!graph) return;
    [7, 12, 16, 19].forEach((step, i) =>
      bell({
        freq: note(step),
        ratio: 2,
        depth: 0.8,
        gain: 0.1,
        attack: 0.002,
        decay: 0.45,
        at: now() + i * 0.055,
        send: 0.25,
      }),
    );
    tone({ freq: 73, to: 147, type: 'triangle', gain: 0.18, attack: 0.02, decay: 0.35 });
  },

  /* ---- Boss 與結局 ---- */
  roar() {
    if (!graph) return;
    duckMusic(0.5, 1.6);
    for (const detune of [-20, 0, 17])
      tone({
        freq: 74,
        to: 31,
        type: 'sawtooth',
        detune,
        cutoff: 900,
        cutoffTo: 110,
        q: 2,
        gain: 0.17,
        attack: 0.15,
        hold: 0.5,
        decay: 1.9,
        send: 0.35,
      });
    hiss({ from: 700, to: 110, q: 0.7, gain: 0.25, attack: 0.15, decay: 2, send: 0.3 });
  },
  win() {
    if (!graph) return;
    duckMusic(0.6, 3);
    const at = now();
    [0, 4, 7, 12, 16, 19, 24].forEach((step, i) =>
      bell({
        freq: note(step),
        ratio: 2,
        depth: 0.8,
        gain: 0.11,
        attack: 0.004,
        decay: 1.6,
        at: at + i * 0.13,
        send: 0.4,
      }),
    );
    for (const step of [-12, 0, 4, 7])
      tone({
        freq: note(step),
        type: 'sawtooth',
        cutoff: 400,
        cutoffTo: 2200,
        gain: 0.06,
        attack: 0.9,
        hold: 1.2,
        decay: 1.8,
        send: 0.3,
      });
  },
  lose() {
    if (!graph) return;
    duckMusic(0.9, 3);
    sfx.explosion(0, 1);
    [3, 0, -5, -12].forEach((step, i) =>
      tone({
        freq: note(step),
        type: 'triangle',
        cutoff: 1500,
        cutoffTo: 300,
        gain: 0.13,
        attack: 0.02,
        decay: 0.9,
        at: now() + 0.5 + i * 0.3,
        send: 0.4,
      }),
    );
  },

  /* 開場倒數。所有聲音一次排進音訊時鐘，即使畫面掉幀，節拍也不會亂。
     seconds 是倒數總秒數，最後一拍就是 GO。 */
  countdown(seconds, delay = 0) {
    if (!graph) return;
    duckMusic(0.55, seconds);
    const start = now() + delay;
    for (let beat = 0; beat < seconds; beat++) {
      const at = start + beat;
      tone({ freq: 118, to: 46, glide: 0.16, gain: 0.5, attack: 0.003, decay: 0.34, at });
      hiss({ filter: 'highpass', from: 5200, gain: 0.05, attack: 0.001, decay: 0.05, at });
      bell({ freq: note(12), ratio: 1, depth: 0.45, gain: 0.15, attack: 0.004, decay: 0.55, at, send: 0.3 });
      tone({ freq: note(0), type: 'triangle', gain: 0.1, attack: 0.004, decay: 0.3, at });
    }
    // 漸強的氣流把情緒推向 GO
    const rise = seconds - 0.9;
    hiss({
      from: 260,
      to: 5200,
      q: 1.1,
      gain: 0.13,
      attack: rise,
      decay: 0.06,
      at: start + 0.85,
      send: 0.25,
    });
    tone({
      freq: note(-24),
      to: note(-12),
      type: 'sawtooth',
      cutoff: 180,
      cutoffTo: 1900,
      q: 2,
      gain: 0.08,
      attack: rise,
      decay: 0.06,
      at: start + 0.85,
    });

    const go = start + seconds;
    tone({ freq: 150, to: 36, glide: 0.35, gain: 0.6, attack: 0.003, decay: 0.9, at: go });
    hiss({ filter: 'lowpass', from: 7000, to: 300, gain: 0.2, attack: 0.003, decay: 0.9, at: go, send: 0.3 });
    for (const step of [12, 19, 24])
      bell({
        freq: note(step),
        ratio: 1,
        depth: 0.6,
        gain: 0.13,
        attack: 0.004,
        decay: 1.1,
        at: go,
        send: 0.35,
      });
  },
};
