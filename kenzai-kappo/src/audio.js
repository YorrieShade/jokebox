// 音はぜんぶその場で合成する。
let ctx; let out; let noise; let koto = []; let next = 0; let muted = false;
const loops = {};

export function open(isMuted) {
  muted = isMuted;
  if (ctx) { ctx.resume(); return; }
  const AC = window.AudioContext ?? window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  out = ctx.createGain(); out.gain.value = muted ? 0 : 0.8;
  const press = ctx.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5;
  out.connect(press); press.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // 琴。弦をはじいた音を作り置きする。
  koto = [146.8, 155.6, 196, 220, 261.6, 293.7, 311.1, 392, 440, 523.3].map((f) => string(f, 2.6));
  loops.saw = loop('bandpass', 900, 1.1);
  loops.torch = loop('lowpass', 620, 0.4);
  loops.brush = loop('bandpass', 2600, 0.7);
  next = ctx.currentTime + 1;
}
export const mute = (m) => { muted = m; if (ctx) out.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.03); };
export const isMuted = () => muted;

function string(f, sec) {
  const sr = ctx.sampleRate; const b = ctx.createBuffer(1, sr * sec, sr); const d = b.getChannelData(0);
  const n = Math.round(sr / f); const line = new Float32Array(n);
  for (let i = 0; i < n; i++) line[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n);
  let last = 0;
  for (let i = 0; i < d.length; i++) { const k = i % n; const v = line[k]; d[i] = v * Math.min(1, i / 60); line[k] = (v * 0.62 + last * 0.38) * 0.9965; last = v; }
  return b;
}
function loop(type, f, q) {
  const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
  const k = ctx.createBiquadFilter(); k.type = type; k.frequency.value = f; k.Q.value = q;
  const g = ctx.createGain(); g.gain.value = 0;
  s.connect(k); k.connect(g); g.connect(out); s.start();
  return { gain: g.gain, freq: k.frequency, q: k.Q };
}
function level(name, v, f) {
  if (!ctx) return;
  loops[name].gain.setTargetAtTime(v, ctx.currentTime, 0.03);
  if (f) loops[name].freq.setTargetAtTime(f, ctx.currentTime, 0.02);
}
const GRIT = { chalk: [2400, 0.10], fluff: [700, 0.05], steel: [3600, 0.22], stone: [1500, 0.20], wood: [900, 0.16] };
export const saw = (grit, k) => { const [f, v] = GRIT[grit]; level('saw', v * Math.min(1, k), f * (0.85 + 0.3 * Math.random())); };
export const torch = (on) => level('torch', on ? 0.34 : 0);
export const brush = (k) => level('brush', 0.05 * Math.min(1, k));

function hit(f, sec, vol, { type = 'sine', to = f, at = 0 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at; const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + sec);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + sec + 0.05);
}
function burst(f, sec, vol, { q = 0.8, type = 'bandpass', at = 0 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at; const s = ctx.createBufferSource(); s.buffer = noise;
  const k = ctx.createBiquadFilter(); k.type = type; k.frequency.value = f; k.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
  s.connect(k); k.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + sec + 0.05);
}
/** 鹿おどし。場面が変わる合図。 */
export const kakon = () => { hit(520, 0.16, 0.5, { to: 430 }); hit(1130, 0.09, 0.22, { to: 960 }); burst(1400, 0.05, 0.3); hit(500, 0.12, 0.10, { at: 0.24 }); };
export const thunk = () => { hit(150, 0.14, 0.5, { to: 70 }); burst(600, 0.06, 0.25); };
export const stamp = () => { hit(95, 0.2, 0.8, { to: 45 }); burst(300, 0.09, 0.5, { type: 'lowpass' }); };
export const focus = () => { hit(1500, 0.05, 0.05); hit(2000, 0.06, 0.05, { at: 0.08 }); };
export const tick = () => hit(1900, 0.03, 0.07, { type: 'triangle' });
export const blip = (f = 300) => hit(f, 0.04, 0.045, { type: 'triangle' });
export const bell = () => [1, 2.76, 5.4].forEach((k, i) => hit(660 * k, 2.2 / (i + 1), 0.12 / (i + 1)));
export function crunch(kind) {
  if (!ctx) return;
  const bite = { crisp: [[3200, 0.07], 9], soft: [[500, 0.22], 2], metal: [[2600, 0.05], 3], stone: [[1300, 0.10], 12], wood: [[1700, 0.05], 11], brick: [[1900, 0.09], 11] }[kind];
  for (let i = 0; i < bite[1]; i++) burst(bite[0][0] * (0.7 + Math.random() * 0.6), bite[0][1], kind === 'soft' ? 0.18 : 0.55, { q: 1.4, at: i * (kind === 'wood' ? 0.11 : 0.035) + Math.random() * 0.03 });
  if (kind === 'metal') [420, 1173, 2260, 3470].forEach((f, i) => hit(f, 1.6 / (i + 1), 0.3 / (i + 1), { to: f * 0.995 }));
}
/** 静かな琴。ときどき、ぽろん。 */
export function music(on) {
  if (!ctx || !on || document.hidden) return;
  const now = ctx.currentTime;
  if (now < next) return;
  const run = Math.random() < 0.3 ? 3 : Math.random() < 0.5 ? 2 : 1;
  let k = Math.floor(Math.random() * koto.length);
  for (let i = 0; i < run; i++) {
    const s = ctx.createBufferSource(); s.buffer = koto[k]; const g = ctx.createGain(); g.gain.value = 0.16;
    s.connect(g); g.connect(out); s.start(now + 0.05 + i * 0.26);
    k = Math.max(0, Math.min(koto.length - 1, k + (Math.random() < 0.6 ? -1 : 1)));
  }
  next = now + 1.6 + Math.random() * 2.2 + run * 0.3;
}
export const quiet = () => { if (ctx) { level('saw', 0); level('torch', 0); level('brush', 0); } };
