// Synthesized sound with WebAudio — no audio files, nothing to download.
// Everything is created lazily on the first user gesture.
let ctx = null;
let slideGain = null;
let slideFilter = null;
let muted = false;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  // Looping filtered noise for the stone's rumble on pebbled ice.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  slideFilter = ctx.createBiquadFilter();
  slideFilter.type = 'lowpass';
  slideFilter.frequency.value = 420;
  slideGain = ctx.createGain();
  slideGain.gain.value = 0;
  src.connect(slideFilter).connect(slideGain).connect(ctx.destination);
  src.start();
  return true;
}

export function setMuted(m) {
  muted = m;
  if (slideGain) slideGain.gain.value = 0;
}
export function isMuted() { return muted; }

// level 0..1 follows the fastest stone; sweeping adds a bright swish.
export function slide(level, sweeping) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  slideGain.gain.setTargetAtTime(Math.min(0.16, level * 0.16), t, 0.08);
  slideFilter.frequency.setTargetAtTime(sweeping ? 1500 : 380 + level * 500, t, 0.08);
}

export function clack(strength) {
  if (muted || !ensure()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1900 + Math.min(900, strength * 3), t);
  osc.frequency.exponentialRampToValueAtTime(700, t + 0.07);
  gain.gain.setValueAtTime(Math.min(0.32, 0.05 + strength / 700), t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.16);
}

export function release() {
  if (muted || !ensure()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(240, t);
  osc.frequency.exponentialRampToValueAtTime(520, t + 0.12);
  gain.gain.setValueAtTime(0.06, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.18);
}

export function chime(good) {
  if (muted || !ensure()) return;
  const notes = good ? [523.25, 659.25, 783.99] : [392, 329.63, 261.63];
  notes.forEach((f, i) => {
    const t = ctx.currentTime + i * 0.13;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.6);
  });
}

export function unlockAudio() { if (!muted) ensure(); }

// Crowd cheer: a swell of band-passed noise with a few happy voices on top.
export function cheer() {
  if (muted || !ensure()) return;
  const t = ctx.currentTime;
  const len = ctx.sampleRate * 1.6;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(700, t);
  bp.frequency.exponentialRampToValueAtTime(1250, t + 0.35);
  bp.Q.value = 0.7;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.14, t + 0.22);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
  src.connect(bp).connect(gain).connect(ctx.destination);
  src.start(t);
  src.stop(t + 1.6);
  [659.25, 783.99, 1046.5].forEach((f, i) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = f;
    const at = t + 0.08 + i * 0.12;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.07, at + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.6);
    osc.connect(g).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.65);
  });
}

// A short crowd gasp for a stone that just misses or a takeout that
// rattles around the house: breathy noise sweeping up then falling away.
export function gasp() {
  if (muted || !ensure()) return;
  const t = ctx.currentTime;
  const len = ctx.sampleRate * 0.7;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.1;
  bp.frequency.setValueAtTime(900, t);
  bp.frequency.exponentialRampToValueAtTime(1700, t + 0.18);
  bp.frequency.exponentialRampToValueAtTime(800, t + 0.65);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.09, t + 0.16);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.68);
  src.connect(bp).connect(gain).connect(ctx.destination);
  src.start(t);
  src.stop(t + 0.72);
}

// Polite arena applause for a well-made shot: many tiny filtered noise
// claps at irregular intervals, swelling and settling.
export function applause(strength = 1) {
  if (muted || !ensure()) return;
  const t = ctx.currentTime;
  const claps = Math.round(26 * strength);
  for (let i = 0; i < claps; i++) {
    const at = t + Math.random() * 1.1;
    const gain = ctx.createGain();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1300 + Math.random() * 900;
    bp.Q.value = 2.2;
    const len = Math.floor(ctx.sampleRate * 0.05);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let j = 0; j < len; j++) {
      data[j] = (Math.random() * 2 - 1) * (1 - j / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    gain.gain.setValueAtTime(0.05 + Math.random() * 0.05, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
    src.connect(bp).connect(gain).connect(ctx.destination);
    src.start(at);
    src.stop(at + 0.1);
  }
}

// Soft UI tick for title-screen card selection.
export function uiClick() {
  if (muted || !ensure()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(880, t);
  osc.frequency.exponentialRampToValueAtTime(660, t + 0.06);
  gain.gain.setValueAtTime(0.045, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.1);
}
