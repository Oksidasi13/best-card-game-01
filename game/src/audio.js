// audio.js — every sound in Emberfall Duel, synthesised live with WebAudio
// oscillators. No audio files, no network. The context is created lazily on
// the first user gesture (browser autoplay rules) and every call is safe to
// make before that: it simply stays silent.

let ctx = null;
let master = null;
let muted = false;

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  // Everything routes through one master gain + compressor, so a chain
  // arpeggio landing on a damage thud stacks musically instead of clipping.
  master = ctx.createGain();
  master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 6;
  master.connect(comp).connect(ctx.destination);
  return ctx;
}

/** Call from any click/key handler so later sounds are allowed to play. */
export function unlockAudio() {
  ensureContext();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

// One oscillator note with a soft attack/decay envelope. `slideTo` bends the
// pitch (used for the damage thud and the victory rise).
function tone(freq, { type = 'sine', dur = 0.16, gain = 0.12, delay = 0, slideTo = null } = {}) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

// A short filtered noise burst — the papery snap of a card landing.
function snap(delay = 0, gain = 0.1) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.floor(ac.sampleRate * 0.07);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, { type: 'triangle', dur: 0.07, gain: 0.06 }); },
  deal() { snap(0, 0.07); tone(392, { type: 'triangle', dur: 0.09, gain: 0.05, delay: 0.02 }); },
  play() { snap(); tone(523, { type: 'triangle', dur: 0.14, gain: 0.1, slideTo: 784 }); },
  enemyPlay() { snap(0, 0.08); tone(330, { type: 'triangle', dur: 0.14, gain: 0.09, slideTo: 262 }); },
  chain() { [784, 988, 1175].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.12, gain: 0.09, delay: i * 0.06 })); },
  hit() { tone(160, { type: 'sawtooth', dur: 0.22, gain: 0.12, slideTo: 60 }); snap(0, 0.12); },
  hurt() { tone(220, { type: 'square', dur: 0.2, gain: 0.07, slideTo: 110 }); },
  blocked() { tone(196, { type: 'triangle', dur: 0.18, gain: 0.1 }); tone(147, { delay: 0.08, dur: 0.2, gain: 0.08 }); },
  turn() { tone(440, { type: 'triangle', dur: 0.1, gain: 0.07 }); tone(587, { type: 'triangle', dur: 0.12, gain: 0.07, delay: 0.09 }); },
  denied() { tone(185, { type: 'square', dur: 0.12, gain: 0.05 }); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.34, gain: 0.11, delay: i * 0.13 })); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.36, gain: 0.1, delay: i * 0.16 })); },
};
