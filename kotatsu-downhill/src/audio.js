// 音はすべて合成。風・雪・布・ぶつかる音・みかん
export class Sound {
  constructor() { this.on = true; this.x = null; }
  init(Ctx = window.AudioContext || window.webkitAudioContext, ctx = null) {
    if (this.x) { if (this.x.state === 'suspended') this.x.resume?.(); return; }
    if (!ctx && !Ctx) return;
    let x; try { x = this.x = ctx || new Ctx({ latencyHint: 'interactive' }); } catch { return; }
    const out = (this.out = x.createGain()); out.gain.value = this.on ? 1.25 : 0; const lim = x.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.16; out.connect(lim);
    // 最後の安全弁: どんなに重なっても 0.92 を超えない
    const pre = x.createGain(), sh = x.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const v = (i / 1024 - 1) * 2; cv[i] = 0.92 * Math.tanh(v / 0.92); } sh.curve = cv; pre.gain.value = 0.5; lim.connect(pre); pre.connect(sh); sh.connect(x.destination);
    const n = x.sampleRate * 3, b = (this.nb = x.createBuffer(1, n, x.sampleRate)), d = b.getChannelData(0); let br = 0; const b2 = (this.bb = x.createBuffer(1, n, x.sampleRate)), d2 = b2.getChannelData(0);
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; d[i] = w; br = (br + 0.03 * w) / 1.03; d2[i] = br * 3.2; }
    for (const a of [d, d2]) for (let i = 0; i < 4000; i++) { const k = i / 4000; a[i] = a[i] * k + a[n - 4000 + i] * (1 - k); } // 継ぎ目
    const rl = (x.sampleRate * 1.8) | 0, rb = x.createBuffer(2, rl, x.sampleRate); for (let c = 0; c < 2; c++) { const r = rb.getChannelData(c); for (let i = 0; i < rl; i++) r[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 3.2); }
    this.rev = x.createConvolver(); this.rev.buffer = rb; const rg = x.createGain(); rg.gain.value = 0.22; this.rev.connect(rg); rg.connect(out);
    const loop = (buf, chain) => { const s = x.createBufferSource(); s.buffer = buf; s.loop = true; s.loopEnd = 3 - 4000 / x.sampleRate; let p = s; const fs = chain.map(([t, f, q]) => { const k = x.createBiquadFilter(); k.type = t; k.frequency.value = f; k.Q.value = q; p.connect(k); p = k; return k; }); const g = x.createGain(); g.gain.value = 0; p.connect(g); g.connect(out); s.start(0, Math.random() * 2); return { g: g.gain, f: fs.map((k) => k.frequency), node: g }; };
    this.wind = loop(this.bb, [['bandpass', 380, 0.5]]); this.whis = loop(this.nb, [['bandpass', 900, 5], ['bandpass', 900, 4]]);
    this.snow = loop(this.nb, [['highpass', 1500, 0.3], ['lowpass', 6500, 0.3]]); this.carve = loop(this.nb, [['bandpass', 950, 0.8]]); this.rum = loop(this.bb, [['lowpass', 95, 0.6]]);
    this.cloth = loop(this.bb, [['bandpass', 260, 0.7]]); const am = x.createGain(); am.gain.value = 0.5; this.cloth.node.disconnect(); this.cloth.node.connect(am); am.connect(out); const l = x.createOscillator(); l.frequency.value = 9; this.lfo = l; const lg = x.createGain(); lg.gain.value = 0.5; l.connect(lg); lg.connect(am.gain); l.start();
  }
  // 街の音: 石だたみを擦る音（石の数だけ震える）、縁石を擦る音、狭い道の響き、遠くの汽笛
  street() {
    const x = this.x, mk = (f, q, am) => { const s = x.createBufferSource(), k = x.createBiquadFilter(), g = x.createGain(), a = x.createGain(); s.buffer = this.nb; s.loop = true; s.loopEnd = 3 - 4000 / x.sampleRate; k.type = 'bandpass'; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; a.gain.value = 1; s.connect(k); k.connect(a); a.connect(g); g.connect(this.out); s.start(0, Math.random() * 2); let o = null; if (am) { o = x.createOscillator(); const d = x.createGain(); o.type = 'triangle'; o.frequency.value = 8; d.gain.value = am; a.gain.value = 1 - am * 0.6; o.connect(d); d.connect(a.gain); o.start(); } return { g: g.gain, f: k.frequency, am: o?.frequency, node: g }; };
    this.cob = mk(430, 0.7, 0.75); this.grit = mk(2300, 0.6, 0.45); this.curb = mk(1250, 1.4, 0.3); this.send = x.createGain(); this.send.gain.value = 0; for (const n of [this.cob, this.grit, this.curb]) n.node.connect(this.send); this.send.connect(this.rev); this.hornT = x.currentTime + 5;
  }
  horn(v = 1) { const x = this.x, t = x.currentTime; for (const [f, a] of [[185, 1], [233.1, 0.7], [370, 0.18]]) { const o = x.createOscillator(), k = x.createBiquadFilter(), g = x.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.985, t); o.frequency.linearRampToValueAtTime(f, t + 0.5); k.type = 'lowpass'; k.frequency.value = 420; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.030 * a * v, t + 0.45); g.gain.setValueAtTime(0.030 * a * v, t + 1.9); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.1); o.connect(k); k.connect(g); g.connect(this.out); g.connect(this.rev); o.start(t); o.stop(t + 3.2); } }
  updateTown(sim, s, gr, dk) {
    if (!this.cob) this.street(); const on = this.town ? 1 : 0, nw = sim.lane ? 1 : 0.32, st = sim.rum > 0.5 ? 0.4 : 1;
    this.set(this.cob.g, on * gr * dk * st * Math.min(1, s * 1.5) * 0.30, 0.04); this.set(this.cob.f, 320 + 260 * s); this.set(this.cob.am, 5 + sim.speed / 0.62); this.set(this.grit.g, on * gr * dk * (s * 0.050 + sim.brakeAmt * s * 0.10), 0.04); this.set(this.grit.am, 4 + sim.speed / 0.9); this.set(this.curb.g, on * (sim.scrape || 0) * s * 0.42, 0.03); this.set(this.send.gain, on * nw, 0.2);
    if (on && this.x.currentTime > this.hornT) { this.hornT = this.x.currentTime + 24 + Math.random() * 14; this.horn(); }
  }
  mute(m) { this.on = !m; if (this.out) this.out.gain.setTargetAtTime(m ? 0 : 1.25, this.x.currentTime, 0.05); }
  set(p, v, t = 0.07) { p.setTargetAtTime(v, this.x.currentTime, t); }
  update(sim, gust = 0) {
    if (!this.x) return; const dk = this.duck > this.x.currentTime ? 0.55 : 1, s = Math.min(1.15, sim.speed / 30), gr = sim.air ? 0 : 1, sl = Math.min(1, Math.abs(sim.slip) / 6), br = sim.brakeAmt;
    this.set(this.wind.g, (0.10 + 0.05 * gust + s * s * 0.62 + (sim.air ? 0.10 : 0)) * dk); this.set(this.wind.f[0], 260 + 620 * s + 90 * gust);
    this.set(this.whis.g, 0.004 + s * s * 0.055 + (sim.air ? 0.02 : 0)); this.set(this.whis.f[0], 620 + 900 * s + 120 * gust); this.set(this.whis.f[1], 640 + 920 * s + 120 * gust);
    this.set(this.snow.g, dk * gr * (s * 0.085 + sl * s * 0.11 + br * s * 0.12), 0.03); this.set(this.snow.f[0], 1900 - 900 * sl - 500 * br);
    this.set(this.carve.g, gr * (sl * s * 0.42 + br * s * 0.34 + (sim.state === 'finish' ? s * 0.6 : 0)), 0.04); this.set(this.rum.g, gr * s * 0.75, 0.03);
    if (this.town || this.cob) this.updateTown(sim, s, gr, dk); if (this.town) { this.set(this.snow.g, dk * gr * (s * 0.030 + sl * s * 0.06 + br * s * 0.05), 0.03); this.set(this.wind.g, (0.06 + 0.03 * gust + s * s * 0.46 + (sim.air ? 0.10 : 0)) * dk); }
    this.set(this.cloth.g, s * s * 0.75 + (sim.air ? 0.12 : 0)); this.set(this.lfo.frequency, 6 + 9 * s);
  }
  tone(type, f0, f1, dur, vol, at = 0, rev = 0) { const x = this.x, t = x.currentTime + at, o = x.createOscillator(), g = x.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.006, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(this.out); if (rev) g.connect(this.rev); o.start(t); o.stop(t + dur + 0.02); }
  noise(type, f, q, dur, vol, at = 0, f1 = f, rev = 0) { const x = this.x, t = x.currentTime + at, s = x.createBufferSource(), k = x.createBiquadFilter(), g = x.createGain(); s.buffer = this.nb; k.type = type; k.frequency.setValueAtTime(f, t); k.frequency.exponentialRampToValueAtTime(f1, t + dur); k.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(k); k.connect(g); g.connect(this.out); if (rev) g.connect(this.rev); s.start(t, Math.random() * 2, dur + 0.05); }
  // おじさんの声。声帯の波（のこぎり波 + 息）を、口の形にあたる共鳴に通す。言葉にはせず、母音だけ
  voice(kind) {
    if (!this.x) return; const x = this.x, t = x.currentTime + 0.02, R = 0.94 + Math.random() * 0.12;
    const A = [700, 1150, 2500], O = [470, 820, 2450], U = [340, 1150, 2250], E = [500, 1750, 2450];
    // [長さ, 高さの道すじ, はじめの口, おわりの口, 大きさ, 息]
    const K = { aa: [0.95, [128, 138, 116, 88], A, A, 1, 0.10], oh: [0.17, [128, 150], O, O, 1.1, 0.06], uu: [0.55, [122, 112, 84], U, U, 1.2, 0.10], oo: [0.95, [102, 128, 140, 108], O, O, 0.95, 0.08], hee: [0.60, [98, 112, 102], O, E, 0.7, 0.12], fuu: [1.0, [96, 80], U, U, 0.35, 0.55] }[kind]; if (!K) return;
    const [d, f, a, b, vol, br] = K, src = x.createOscillator(), sg = x.createGain(), n = x.createBufferSource(), ng = x.createGain(), tilt = x.createBiquadFilter(), out = x.createGain(); src.type = 'sawtooth'; n.buffer = this.nb; tilt.type = 'lowpass'; tilt.frequency.value = 1500; tilt.Q.value = 0.3;
    src.frequency.setValueAtTime(f[0] * R, t); f.forEach((q, i) => i && src.frequency.linearRampToValueAtTime(q * R, t + d * i / (f.length - 1)));
    const lf = x.createOscillator(), lg = x.createGain(); lf.frequency.value = 5.4; lg.gain.value = d > 0.4 ? 2.2 : 0; lf.connect(lg); lg.connect(src.frequency);
    sg.gain.value = 0.5; ng.gain.value = br; src.connect(sg); sg.connect(tilt); n.connect(ng); ng.connect(tilt);
    a.forEach((q, i) => { const k = x.createBiquadFilter(), g = x.createGain(); k.type = 'bandpass'; k.frequency.setValueAtTime(q, t); k.frequency.linearRampToValueAtTime(b[i], t + d); k.Q.value = [7, 9, 11][i]; g.gain.value = [1, 0.55, 0.22][i]; tilt.connect(k); k.connect(g); g.connect(out); });
    const body = x.createBiquadFilter(), bg = x.createGain(); body.type = 'lowpass'; body.frequency.value = 260; bg.gain.value = 0.22; tilt.connect(body); body.connect(bg); bg.connect(out);
    this.duck = t + d; const v = 1.15 * vol, at = kind === 'oh' ? 0.018 : 0.07; out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(v, t + at); out.gain.setValueAtTime(v, t + d * 0.45); out.gain.exponentialRampToValueAtTime(0.001, t + d); out.connect(this.out); const rg = x.createGain(); rg.gain.value = 0.35; out.connect(rg); rg.connect(this.rev);
    for (const s of [src, lf]) { s.start(t); s.stop(t + d + 0.05); } n.start(t, Math.random(), d + 0.05);
  }
  beep(last) { if (!this.x) return; this.tone('sine', last ? 1320 : 880, last ? 1320 : 880, last ? 0.55 : 0.13, 0.16, 0, 1); this.tone('sine', last ? 2640 : 1760, last ? 2640 : 1760, last ? 0.4 : 0.1, 0.03, 0, 1); }
  event(e) {
    if (!this.x) return; const v = e.v || 0;
    switch (e.type) {
      case 'land': { const k = Math.min(1, v / 9); this.tone('sine', 105, 38, 0.32, 0.55 * k); this.noise('lowpass', 900, 0.4, 0.42, 0.55 * k, 0, 200); this.tone('triangle', 210, 150, 0.09, 0.16 * k, 0.01); for (let i = 0; i < 3; i++) this.tone('triangle', 620 + 130 * i, 560 + 120 * i, 0.05, 0.05 * k, 0.03 + i * 0.045); break; }
      case 'hit': { const k = Math.min(1, v / 12); this.tone('sine', 150, 48, 0.28, 0.65 * k); this.noise('bandpass', e.what === 'rock' ? 1500 : 600, 0.8, 0.25, 0.7 * k, 0, 240, 1); this.tone('triangle', 330, 240, 0.12, 0.28 * k, 0, 1); this.noise('highpass', 1800, 0.3, 0.7, 0.16 * k, 0.06, 900); break; }
      case 'wall': { const k = Math.min(1, v / 8); this.tone('sine', 120, 52, 0.20, 0.42 * k); this.noise('bandpass', 900, 0.7, 0.30, 0.42 * k, 0, 380, 1); this.tone('triangle', 260, 190, 0.08, 0.14 * k, 0.01, 1); break; }
      case 'step': { const n = this.x.currentTime; if (n - (this.ls || 0) < 0.052) break; this.ls = n; const k = e.k * (0.75 + Math.random() * 0.4), a = (this.alt = !this.alt); this.tone('triangle', a ? 205 : 168, a ? 150 : 124, 0.055, 0.20 * k); this.noise('lowpass', 820, 0.6, 0.045, 0.24 * k, 0, 260, 1); if (Math.random() < 0.35) this.tone('triangle', 640 + Math.random() * 200, 560, 0.03, 0.035 * k); break; }
      case 'pole': this.tone('triangle', 520, 390, 0.09, 0.20, 0, 1); this.noise('bandpass', 1300, 1.5, 0.10, 0.35, 0, 800); this.noise('highpass', 2500, 0.4, 0.22, 0.07, 0.04); break;
      case 'knock': { const n = this.x.currentTime; if (n - (this.lk || 0) < 0.045) break; this.lk = n; const k = Math.min(1, v / 2.2); this.tone('sine', 300 + Math.random() * 90, 170, 0.065, 0.20 * k); this.noise('lowpass', 700, 0.5, 0.04, 0.14 * k); break; }
      case 'lost': this.tone('sine', 420, 230, 0.10, 0.14); break;
      case 'plop': this.noise('lowpass', 620, 0.6, 0.14, 0.32, 0, 180); this.tone('sine', 140, 70, 0.10, 0.14); break;
      case 'near': this.noise('bandpass', 1500, 0.9, 0.32, 0.30, 0, 380); this.noise('lowpass', 300, 0.7, 0.22, 0.30, 0.02, 120); break;
      case 'trick': [[0, 587.33], [0.07, 880]].forEach(([a, f]) => this.tone('sine', f, f, 0.7, 0.075, a, 1)); break;
      case 'stumble': this.tone('triangle', 190, 120, 0.16, 0.22, 0, 1); this.noise('lowpass', 800, 0.6, 0.4, 0.35, 0, 200); for (let i = 0; i < 4; i++) this.tone('triangle', 560 - 40 * i, 480 - 40 * i, 0.05, 0.06, 0.08 + i * 0.09); break;
      case 'lamp': { const f = [587.33, 659.25, 783.99, 880, 987.77][(e.n * 2) % 5]; this.tone('sine', f, f, 1.1, 0.045, 0, 1); this.tone('sine', f * 2.01, f * 2.01, 0.6, 0.012, 0.01, 1); this.noise('bandpass', 700, 0.8, 0.20, 0.10, 0, 1500); break; }
      case 'fox': this.tone('sine', 150, 90, 0.10, 0.20); this.noise('lowpass', 500, 0.6, 0.08, 0.16, 0, 220); break;
      case 'takeoff': this.noise('bandpass', 900, 0.6, 0.35, 0.16, 0, 2200); break;
      case 'finish': if (this.town) [[0, 392], [1.5, 392], [3.0, 392]].forEach(([a, f]) => { this.tone('sine', f, f, 2.4, 0.040, a, 1); this.tone('sine', f * 2.76, f * 2.76, 1.2, 0.012, a, 1); this.tone('sine', f * 0.5, f * 0.5, 2.8, 0.028, a, 1); }); [0, 0.02, 0.05].forEach((a, i) => this.tone('sine', [523.25, 783.99, 1046.5][i], [523.25, 783.99, 1046.5][i], 2.6, [0.10, 0.07, 0.04][i], a, 1)); break;
      case 'stop': [[196, 0], [293.66, 0.12], [392, 0.24], [493.88, 0.4]].forEach(([f, a]) => { this.tone('sine', f, f, 4.2, 0.055, a, 1); this.tone('triangle', f * 1.002, f * 1.002, 3.2, 0.018, a, 1); }); break;
    }
  }
}
