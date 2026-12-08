// Gol Senja — small WebAudio sounds, made from oscillators and noise, no
// audio files: a kick thump, the referee's whistle, a crowd cheer and the
// goal horn. Created lazily on the first user gesture; silent in headless runs.
let ctx = null;
let muted = false;

export function setMuted(m) {
  muted = m;
}

export function ensureAudio() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

function noise(dur, gain, filterFreq) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start(t);
}

export function playKick() {
  tone(160, 0.12, 'sine', 0.5, 55);
}

export function playPass() {
  tone(320, 0.07, 'triangle', 0.25, 240);
}

export function playWhistle(long) {
  tone(2350, long ? 0.9 : 0.35, 'square', 0.12);
  setTimeout(() => tone(2350, long ? 0.9 : 0.3, 'square', 0.12), long ? 220 : 120);
}

export function playGoal() {
  tone(392, 0.5, 'sawtooth', 0.16, 392);
  tone(523, 0.5, 'sawtooth', 0.16, 523);
  noise(1.4, 0.3, 900);
}

export function playCheer() {
  noise(0.9, 0.18, 1200);
}
