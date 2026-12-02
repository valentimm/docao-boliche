/** Sons sintetizados (WebAudio): rolagem, pinos, canaleta, strike, spare, oinc. */

let ctx = null;
let master = null;
let rollGain = null;
let rollFilter = null;
let noiseBuf = null;
let muted = localStorage.getItem('docao-boliche-mute') === '1';

export function isMuted() { return muted; }
export function setMuted(v) {
  muted = v;
  localStorage.setItem('docao-boliche-mute', v ? '1' : '0');
  if (master) master.gain.value = v ? 0 : 0.8;
}

export function unlock() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  rollFilter = ctx.createBiquadFilter();
  rollFilter.type = 'lowpass';
  rollFilter.frequency.value = 180;
  rollGain = ctx.createGain();
  rollGain.gain.value = 0;
  src.connect(rollFilter).connect(rollGain).connect(master);
  src.start();
}

export function setRoll(speed, inGutter) {
  if (!ctx) return;
  const v = Math.min(1, speed / 9);
  rollGain.gain.setTargetAtTime(v * (inGutter ? 0.5 : 0.9), ctx.currentTime, 0.05);
  rollFilter.frequency.setTargetAtTime(inGutter ? 420 : 120 + v * 160, ctx.currentTime, 0.05);
}

function noiseHit(vol, freq, q, len) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  const t = ctx.currentTime;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random());
  s.stop(t + len + 0.05);
}

function tone(f, t0, len, vol, type = 'square', slide) {
  const o = ctx.createOscillator();
  o.type = type;
  const g = ctx.createGain();
  const t = ctx.currentTime + t0;
  o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + len + 0.05);
}

let lastClack = 0;
export function pinClack(impact) {
  if (!ctx || impact < 0.4) return;
  const now = ctx.currentTime;
  if (now - lastClack < 0.012) return;
  lastClack = now;
  const v = Math.min(0.9, impact / 6);
  noiseHit(v, 1800 + Math.random() * 1400, 2.5, 0.09);
  tone(700 + Math.random() * 500, 0, 0.05, v * 0.25, 'triangle');
}

export function thud() { if (ctx) { noiseHit(0.5, 120, 1, 0.25); tone(90, 0, 0.2, 0.35, 'sine', 50); } }
export function whoosh() { if (ctx) noiseHit(0.25, 900, 0.7, 0.3); }
export function gutter() { if (ctx) { tone(330, 0, 0.25, 0.15, 'sawtooth', 160); tone(250, 0.22, 0.35, 0.15, 'sawtooth', 110); } }
export function oink() { if (ctx) { tone(420, 0, 0.12, 0.2, 'sawtooth', 260); tone(380, 0.14, 0.16, 0.2, 'sawtooth', 220); } }
export function click() { if (ctx) tone(900, 0, 0.05, 0.12, 'triangle'); }

export function fanfare(kind) {
  if (!ctx) return;
  const notes = kind === 'strike' ? [523, 659, 784, 1047, 784, 1047] : kind === 'spare' ? [523, 659, 784, 1047] : [392, 523];
  notes.forEach((f, i) => tone(f, i * 0.11, 0.22, 0.16, 'square'));
  if (kind === 'strike') {
    for (let i = 0; i < 10; i++) setTimeout(() => noiseHit(0.18, 2500 + Math.random() * 2500, 1, 0.3), i * 70);
    setTimeout(oink, 750);
  }
}
