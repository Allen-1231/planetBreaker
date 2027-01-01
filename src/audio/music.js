/* 自動生成的配樂。四個聲部照同一個和弦進行演奏，
   依遊戲狀態調整各聲部音量，所以切換場景時不會中斷或跳拍。 */
import { bell, graph, hiss, tone } from './engine.js';

const TEMPO = 104;
const STEP = 60 / TEMPO / 4; // 十六分音符
const STEPS_PER_CHORD = 32; // 每個和弦兩小節
const LOOKAHEAD = 0.25;

const midi = (number) => 440 * 2 ** ((number - 69) / 12);
// D 小調：Dm – B♭ – F – C – Dm – Gm – B♭ – A
const CHORDS = [
  { root: 38, notes: [62, 65, 69] },
  { root: 34, notes: [62, 65, 70] },
  { root: 41, notes: [60, 65, 69] },
  { root: 36, notes: [60, 64, 67] },
  { root: 38, notes: [62, 65, 69] },
  { root: 43, notes: [62, 67, 70] },
  { root: 34, notes: [58, 62, 65] },
  { root: 33, notes: [61, 64, 69] },
];
const ARP = [0, 1, 2, 3, 2, 1, 4, 2];
const BASS_PATTERN = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0];

/* 各場景的聲部音量。 */
const SCENES = {
  menu: { pad: 1, arp: 0.35, bass: 0, drums: 0 },
  ready: { pad: 0.7, arp: 0, bass: 0, drums: 0 },
  explore: { pad: 0.9, arp: 0.6, bass: 0.55, drums: 0 },
  combat: { pad: 0.7, arp: 0.8, bass: 1, drums: 0.8 },
  boss: { pad: 1, arp: 1, bass: 1.15, drums: 1.1 },
  quiet: { pad: 0.6, arp: 0, bass: 0, drums: 0 },
};

let layers = null;
let scene = 'menu';
let step = 0;
let nextStepTime = 0;

export function createLayers() {
  layers = {};
  for (const name of ['pad', 'arp', 'bass', 'drums']) {
    layers[name] = graph.ctx.createGain();
    layers[name].gain.value = SCENES[scene][name];
    layers[name].connect(graph.musicBus);
  }
  step = 0;
  nextStepTime = graph.ctx.currentTime + 0.1;
}

export function setMusicScene(next, paused = false) {
  if (!layers) {
    scene = next;
    return;
  }
  const time = graph.ctx.currentTime;
  // 暫停時配樂變悶變小聲，像隔著一道牆
  graph.musicFilter.frequency.setTargetAtTime(paused ? 420 : 16000, time, 0.15);
  if (next === scene) return;
  scene = next;
  for (const name of Object.keys(layers))
    layers[name].gain.setTargetAtTime(
      SCENES[next][name],
      time,
      next === 'combat' || next === 'boss' ? 0.4 : 1.4,
    );
}

const active = (name) => SCENES[scene][name] > 0;

function playStep(index, at) {
  const chord = CHORDS[Math.floor(index / STEPS_PER_CHORD) % CHORDS.length];
  const inChord = index % STEPS_PER_CHORD;
  const inBar = index % 16;

  if (inChord === 0) {
    const length = STEPS_PER_CHORD * STEP;
    for (const number of chord.notes) {
      for (const detune of [-6, 7]) {
        tone({
          freq: midi(number),
          type: 'sawtooth',
          detune,
          cutoff: 520,
          cutoffTo: 900,
          gain: 0.026,
          attack: 1.4,
          hold: length - 1.9,
          decay: 1.8,
          at,
          bus: layers.pad,
          send: 0.5,
        });
      }
    }
    tone({
      freq: midi(chord.root),
      gain: 0.1,
      attack: 0.8,
      hold: length - 1.4,
      decay: 1.4,
      at,
      bus: layers.pad,
    });
  }
  if (active('arp') && index % 2 === 0) {
    const degree = ARP[(index / 2) % ARP.length];
    const number = chord.notes[degree % 3] + 12 * Math.floor(degree / 3);
    bell({
      freq: midi(number + (scene === 'menu' ? 0 : 12)),
      ratio: 2,
      depth: 0.5,
      gain: 0.03,
      attack: 0.004,
      decay: 0.34,
      at,
      bus: layers.arp,
      send: 0.45,
      pan: index % 4 ? 0.35 : -0.35,
    });
  }
  if (active('bass') && BASS_PATTERN[inBar]) {
    const octave = inBar === 13 ? 12 : 0;
    tone({
      freq: midi(chord.root + octave),
      type: 'sawtooth',
      cutoff: scene === 'explore' ? 320 : 760,
      cutoffTo: 130,
      q: 3,
      gain: 0.13,
      attack: 0.005,
      decay: 0.2,
      at,
      bus: layers.bass,
    });
  }
  if (active('drums')) {
    const kick = scene === 'boss' ? index % 4 === 0 : inBar === 0 || inBar === 6 || inBar === 10;
    if (kick)
      tone({ freq: 135, to: 44, glide: 0.1, gain: 0.34, attack: 0.002, decay: 0.22, at, bus: layers.drums });
    if (inBar === 4 || inBar === 12) {
      hiss({
        from: 1900,
        to: 1200,
        q: 0.6,
        gain: 0.13,
        attack: 0.001,
        decay: 0.15,
        at,
        bus: layers.drums,
        send: 0.2,
      });
      tone({
        freq: 190,
        to: 140,
        type: 'triangle',
        gain: 0.09,
        attack: 0.001,
        decay: 0.09,
        at,
        bus: layers.drums,
      });
    }
    if (index % 2 === 0)
      hiss({
        filter: 'highpass',
        from: 8000,
        gain: inBar % 4 === 2 ? 0.045 : 0.022,
        attack: 0.001,
        decay: 0.045,
        at,
        bus: layers.drums,
      });
  }
}

/* 把 until 之前的音符排進音訊時鐘。 */
export function scheduleMusic(until) {
  while (nextStepTime < until) {
    playStep(step, nextStepTime);
    step++;
    nextStepTime += STEP;
  }
}

/* 每 60 毫秒檢查一次，提前排好接下來 0.25 秒。 */
export function startMusic() {
  if (layers || !graph) return;
  createLayers();
  setInterval(() => {
    const time = graph.ctx.currentTime;
    if (graph.ctx.state !== 'running') return;
    if (nextStepTime < time) nextStepTime = time + 0.05; // 分頁休眠後重新對齊
    scheduleMusic(time + LOOKAHEAD);
  }, 60);
}
