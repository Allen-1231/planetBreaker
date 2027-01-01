/* 音訊引擎：混音匯流排與兩種基本發聲方式（振盪器、噪音）。

   訊號路徑：
     sfxBus ─┐
     engineBus ─┼→ master → 壓縮器 → 柔性限幅 → 喇叭
     musicBus → duck ─┘
   每個聲音可另外送一點到共用殘響（send），聽起來才像在同一個空間。

   graph 可以換成 OfflineAudioContext 建立的版本，用來離線檢查波形。 */
import { settings } from '../core/settings.js';

export let graph = null;
export const setGraph = (value) => (graph = value);

const SILENT = 0.0001;

function createNoise(ctx, seconds) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/* 用衰減的噪音當脈衝響應；越後面越悶，接近真實空間。 */
function createImpulse(ctx, seconds) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const brightness = 0.55 * (1 - t) + 0.06;
      smooth += (Math.random() * 2 - 1 - smooth) * brightness;
      data[i] = smooth * Math.pow(1 - t, 2.6);
    }
  }
  return buffer;
}

/* 超過 0.8 的部分平滑壓彎，永遠不會超過 1，避免爆音。 */
function createSoftClip(ctx) {
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = i / 1024 - 1;
    const size = Math.abs(x);
    curve[i] = Math.sign(x) * (size < 0.8 ? size : 0.8 + 0.17 * Math.tanh((size - 0.8) / 0.17));
  }
  shaper.curve = curve;
  return shaper;
}

export function createGraph(ctx) {
  const gain = (value, target) => {
    const node = ctx.createGain();
    node.gain.value = value;
    if (target) node.connect(target);
    return node;
  };
  const softClip = createSoftClip(ctx);
  softClip.connect(ctx.destination);
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 10;
  compressor.ratio.value = 5;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.18;
  compressor.connect(softClip);

  const master = gain(settings.muted ? 0 : 0.75, compressor);
  const sfxBus = gain(settings.sfxVolume, master);
  const engineBus = gain(settings.sfxVolume, master);
  const duck = gain(1, master); // 大爆炸與暫停時壓低配樂
  const musicFilter = ctx.createBiquadFilter();
  musicFilter.type = 'lowpass';
  musicFilter.frequency.value = 16000;
  musicFilter.connect(duck);
  const musicBus = gain(settings.musicVolume, musicFilter);

  const reverb = ctx.createConvolver();
  reverb.buffer = createImpulse(ctx, 1.6);
  reverb.connect(gain(0.9, sfxBus));
  const musicReverb = ctx.createConvolver();
  musicReverb.buffer = reverb.buffer;
  musicReverb.connect(gain(0.9, musicBus));

  return {
    ctx,
    master,
    sfxBus,
    engineBus,
    musicBus,
    musicFilter,
    duck,
    reverb,
    musicReverb,
    noise: createNoise(ctx, 2),
    engine: null,
  };
}

/* 瀏覽器規定要有使用者操作才能發聲，所以在第一次點擊或按鍵時呼叫。 */
export function initAudio() {
  if (graph) {
    if (graph.ctx.state === 'suspended') graph.ctx.resume();
    return;
  }
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  graph = createGraph(new Context({ latencyHint: 'interactive' }));
  startEngine();
}

/* 音量滑桿與靜音：短暫漸變，避免切換時出現喀聲。 */
export function applyVolumes() {
  if (!graph) return;
  const now = graph.ctx.currentTime;
  graph.master.gain.setTargetAtTime(settings.muted ? 0 : 0.75, now, 0.03);
  graph.sfxBus.gain.setTargetAtTime(settings.sfxVolume, now, 0.03);
  graph.engineBus.gain.setTargetAtTime(settings.sfxVolume, now, 0.03);
  graph.musicBus.gain.setTargetAtTime(settings.musicVolume, now, 0.03);
}

/* 音量包絡：從 0 線性升到峰值，再以指數衰減，最後歸零才停止，頭尾都不會有喀聲。 */
function envelope(param, at, { gain, attack = 0.004, hold = 0, decay }) {
  const end = at + attack + hold + decay;
  param.setValueAtTime(0, at);
  param.linearRampToValueAtTime(gain, at + attack);
  param.setValueAtTime(gain, at + attack + hold);
  param.exponentialRampToValueAtTime(Math.max(SILENT, gain * 0.001), end);
  param.linearRampToValueAtTime(0, end + 0.01);
  return end + 0.02;
}

function route(node, { send = 0, pan = 0, bus }) {
  let output = node;
  if (pan) {
    const panner = graph.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    node.connect(panner);
    output = panner;
  }
  output.connect(bus || graph.sfxBus);
  if (send > 0) {
    const sendGain = graph.ctx.createGain();
    sendGain.gain.value = send;
    output.connect(sendGain);
    sendGain.connect(bus && bus !== graph.sfxBus ? graph.musicReverb : graph.reverb);
  }
}

/* 有音高的聲音。to：滑到的頻率；cutoff／cutoffTo：低通濾波的起訖頻率。 */
export function tone(options) {
  if (!graph) return;
  const { ctx } = graph;
  const {
    freq,
    to,
    glide,
    type = 'sine',
    detune = 0,
    cutoff,
    cutoffTo,
    q = 0.7,
    at = ctx.currentTime,
  } = options;
  const oscillator = ctx.createOscillator();
  const amp = ctx.createGain();
  const stop = envelope(amp.gain, at, options);
  oscillator.type = type;
  oscillator.detune.value = detune;
  oscillator.frequency.setValueAtTime(freq, at);
  if (to) oscillator.frequency.exponentialRampToValueAtTime(to, at + (glide || stop - at));
  if (cutoff) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(cutoff, at);
    if (cutoffTo) filter.frequency.exponentialRampToValueAtTime(cutoffTo, stop);
    oscillator.connect(filter).connect(amp);
  } else oscillator.connect(amp);
  route(amp, options);
  oscillator.start(at);
  oscillator.stop(stop);
}

/* 噪音類的聲音：爆炸、氣流、金屬擦撞。from／to 是濾波頻率的起訖。 */
export function hiss(options) {
  if (!graph) return;
  const { ctx } = graph;
  const { from, to = from, q = 0.8, filter: filterType = 'bandpass', at = ctx.currentTime } = options;
  const source = ctx.createBufferSource();
  source.buffer = graph.noise;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.Q.value = q;
  const amp = ctx.createGain();
  const stop = envelope(amp.gain, at, options);
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, stop);
  source.connect(filter).connect(amp);
  route(amp, options);
  source.start(at, Math.random() * 1.9);
  source.stop(stop);
}

/* 鐘聲：用一個振盪器去調變另一個的頻率（FM），比單純正弦波更有質感。 */
export function bell({ freq, ratio = 2, depth = 1.2, ...options }) {
  if (!graph) return;
  const { ctx } = graph;
  const at = options.at ?? ctx.currentTime;
  const carrier = ctx.createOscillator();
  const modulator = ctx.createOscillator();
  const modulation = ctx.createGain();
  const amp = ctx.createGain();
  const stop = envelope(amp.gain, at, options);
  carrier.frequency.value = freq;
  modulator.frequency.value = freq * ratio;
  modulation.gain.setValueAtTime(freq * depth, at);
  modulation.gain.exponentialRampToValueAtTime(freq * 0.02, at + options.decay * 0.6);
  modulator.connect(modulation).connect(carrier.frequency);
  carrier.connect(amp);
  route(amp, options);
  for (const oscillator of [carrier, modulator]) {
    oscillator.start(at);
    oscillator.stop(stop);
  }
}

/* 短暫壓低配樂，讓重要音效聽得清楚。 */
export function duckMusic(amount, seconds) {
  if (!graph) return;
  const now = graph.ctx.currentTime;
  const { gain } = graph.duck;
  gain.cancelScheduledValues(now);
  gain.setTargetAtTime(1 - amount, now, 0.03);
  gain.setTargetAtTime(1, now + seconds, 0.5);
}

/* ---------- 引擎：持續發聲，只調整音量與音色 ---------- */
function startEngine() {
  const { ctx, engineBus, noise } = graph;
  const rumbleGain = ctx.createGain();
  const rumbleFilter = ctx.createBiquadFilter();
  rumbleFilter.type = 'lowpass';
  rumbleFilter.frequency.value = 160;
  const oscillators = [-7, 7].map((detune) => {
    const oscillator = ctx.createOscillator();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = 46;
    oscillator.detune.value = detune;
    oscillator.connect(rumbleFilter);
    oscillator.start();
    return oscillator;
  });
  const air = ctx.createBufferSource();
  const airFilter = ctx.createBiquadFilter();
  const airGain = ctx.createGain();
  air.buffer = noise;
  air.loop = true;
  airFilter.type = 'bandpass';
  airFilter.Q.value = 0.5;
  airFilter.frequency.value = 400;
  rumbleGain.gain.value = 0;
  airGain.gain.value = 0;
  rumbleFilter.connect(rumbleGain).connect(engineBus);
  air.connect(airFilter).connect(airGain).connect(engineBus);
  air.start();
  graph.engine = { oscillators, rumbleFilter, rumbleGain, airFilter, airGain };
}

/* speed：0～1；active 為 false 時漸漸安靜。 */
export function updateEngine(active, speed, boosting) {
  if (!graph || !graph.engine) return;
  const now = graph.ctx.currentTime;
  const { oscillators, rumbleFilter, rumbleGain, airFilter, airGain } = graph.engine;
  rumbleGain.gain.setTargetAtTime(active ? 0.05 + 0.05 * speed + (boosting ? 0.05 : 0) : 0, now, 0.12);
  airGain.gain.setTargetAtTime(active ? 0.012 + 0.04 * speed + (boosting ? 0.09 : 0) : 0, now, 0.15);
  rumbleFilter.frequency.setTargetAtTime(140 + 180 * speed + (boosting ? 160 : 0), now, 0.15);
  airFilter.frequency.setTargetAtTime(380 + 900 * speed + (boosting ? 500 : 0), now, 0.15);
  for (const oscillator of oscillators)
    oscillator.frequency.setTargetAtTime(44 + 34 * speed + (boosting ? 10 : 0), now, 0.15);
}
