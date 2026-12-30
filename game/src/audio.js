// All sound is synthesised: granite rumble, the click of a takeout, brush
// swish, and a small club-room chime for a scored end. No audio files.

let ctx = null;
let master = null;
let rumble = null;
let muted = false;

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}
export function isMuted() { return muted; }

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  } catch {
    return false;
  }
}

function noiseBuffer(seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function stoneRumble(speed) {
  if (!ensure()) return;
  stopRumble();
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(2);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 240 + speed * 60;
  const gain = ctx.createGain();
  gain.gain.value = Math.min(0.22, 0.05 + speed * 0.02);
  src.connect(filter).connect(gain).connect(master);
  src.start();
  rumble = { src, gain, filter };
}

export function updateRumble(speed, sweeping) {
  if (!rumble || !ctx) return;
  rumble.gain.gain.setTargetAtTime(Math.min(0.24, 0.03 + speed * 0.022), ctx.currentTime, 0.08);
  rumble.filter.frequency.setTargetAtTime(220 + speed * 65 + (sweeping ? 500 : 0), ctx.currentTime, 0.08);
}

export function stopRumble() {
  if (!rumble) return;
  try { rumble.src.stop(); } catch { /* already stopped */ }
  rumble = null;
}

export function graniteClick(strength) {
  if (!ensure()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1180 + strength * 420, t);
  osc.frequency.exponentialRampToValueAtTime(420, t + 0.07);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(Math.min(0.5, 0.12 + strength * 0.16), t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.16);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.05);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 2600;
  const ng = ctx.createGain();
  ng.gain.value = Math.min(0.3, strength * 0.12);
  src.connect(hp).connect(ng).connect(master);
  src.start(t);
}

export function brushSwish() {
  if (!ensure()) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.22);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1500, t);
  bp.frequency.linearRampToValueAtTime(2400, t + 0.18);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.1, t + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  src.connect(bp).connect(gain).connect(master);
  src.start(t);
}

function tone(freq, at, dur, gainValue, type = 'sine') {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(gainValue, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(master);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

export function endChime(scored) {
  if (!ensure()) return;
  const t = ctx.currentTime;
  if (scored) {
    tone(523.25, t, 0.5, 0.12);
    tone(659.25, t + 0.13, 0.5, 0.12);
    tone(783.99, t + 0.26, 0.8, 0.14);
  } else {
    tone(392, t, 0.5, 0.1);
    tone(329.63, t + 0.16, 0.7, 0.1);
  }
}

export function uiTick() {
  if (!ensure()) return;
  tone(880, ctx.currentTime, 0.08, 0.05, 'triangle');
}
