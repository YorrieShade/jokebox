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
  // 百貨店の音: 館内放送（閉店の音楽は、古いスコットランド民謡「オールド・ラング・サイン」）、エスカレーターのうなり、人のざわめき、鳴るうつわ
  store() {
    const x = this.x, pa = (this.pa = x.createGain()), hp = x.createBiquadFilter(), lp = x.createBiquadFilter(), g = (this.paG = x.createGain()), r = x.createGain(); hp.type = 'highpass'; hp.frequency.value = 330; lp.type = 'lowpass'; lp.frequency.value = 3000; lp.Q.value = 0.9; g.gain.value = 0; r.gain.value = 1.3; pa.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.out); g.connect(r); r.connect(this.rev);
    const bed = (buf, L, v) => { const s = x.createBufferSource(), q = x.createGain(); s.buffer = buf; s.loop = true; s.loopEnd = 3 - 4000 / x.sampleRate; let p = s; for (const [t, f, k] of L) { const n = x.createBiquadFilter(); n.type = t; n.frequency.value = f; n.Q.value = k; p.connect(n); p = n; } q.gain.value = 0; p.connect(q); q.connect(this.out); const w = x.createGain(); w.gain.value = v; q.connect(w); w.connect(this.rev); s.start(0, Math.random() * 2); return q.gain; };
    this.crowd = bed(this.nb, [['bandpass', 520, 1.1], ['bandpass', 760, 0.9]], 0.9); this.slab = bed(this.nb, [['bandpass', 720, 0.8], ['lowpass', 1900, 0.5]], 0.5);
    this.esc = x.createGain(); this.esc.gain.value = 0; this.esc.connect(this.out); for (const [f, v] of [[50, 0.5], [100, 0.34], [151, 0.10], [302, 0.03]]) { const o = x.createOscillator(), q = x.createGain(); o.type = 'triangle'; o.frequency.value = f; q.gain.value = v; o.connect(q); q.connect(this.esc); o.start(); }
    this.song = []; let t = 0; for (const w of ('D4 1 G4 1.5 G4 .5 G4 1 B4 1 A4 1.5 G4 .5 A4 1 B4 1 G4 1.5 G4 .5 B4 1 D5 1 E5 3 E5 1 D5 1.5 B4 .5 B4 1 G4 1 A4 1.5 G4 .5 A4 1 B4 1 G4 1.5 E4 .5 E4 1 D4 1 G4 3 ' + 'E5 1 D5 1.5 B4 .5 B4 1 G4 1 A4 1.5 G4 .5 A4 1 E5 1 D5 1.5 B4 .5 B4 1 D5 1 E5 3 E5 1 D5 1.5 B4 .5 B4 1 G4 1 A4 1.5 G4 .5 A4 1 B4 1 G4 1.5 E4 .5 E4 1 D4 1 G4 3').match(/\S+ \S+/g)) { const [n, d] = w.split(' '); this.song.push([t, { D4: 293.66, E4: 329.63, G4: 392, A4: 440, B4: 493.88, D5: 587.33, E5: 659.25 }[n], +d]); t += +d; } this.songL = t + 1;
    this.bass = ['G', 'D', 'G', 'C', 'G', 'D', 'C', 'G', 'G', 'D', 'G', 'C', 'G', 'D', 'C', 'G'].map((c) => ({ G: [196, 246.94, 293.66], D: [220, 293.66, 369.99], C: [196, 261.63, 329.63] })[c]);
  }
  // 放送のスピーカーから出る、一つの音
  spk(f, t, d, v) { const x = this.x; for (const [m, a, k] of [[1, 1, 1], [2, 0.20, 0.6], [3.98, 0.10, 0.22]]) { const o = x.createOscillator(), g = x.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * a, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d * k); o.connect(g); g.connect(this.pa); o.start(t); o.stop(t + d * k + 0.02); } }
  updateStore(sim, s, gr, dk, sl, br) {
    if (!this.pa) this.store(); const now = this.x.currentTime, d = -sim.p[2], c = (a, b) => Math.max(0, Math.min(1, (d - a) / (b - a))), end = sim.state === 'finish' || sim.state === 'stop', on = this.shop ? 1 : 0, io = on * c(38, 60) * (1 - c(778, 800));
    this.set(this.paG.gain, on * (0.10 + 0.90 * io) * (dk < 1 ? 0.6 : 1) * (end ? 0.35 : 1), 0.35); this.set(this.crowd, io * 0.050 + on * (1 - io) * 0.006, 0.4);
    const st = on * [[48, 74], [157, 202], [260, 289], [367, 415], [511, 586], [655, 699]].some(([a, b]) => d > a - 4 && d < b + 4); this.set(this.esc.gain, st * 0.060, 0.4); this.set(this.slab, io * gr * dk * (st ? 0.05 : 0.16) * (s + sl * s * 0.8 + br * s), 0.05); if (!on) { this.songI = -1; return; }
    this.set(this.wind.g, dk * ((0.10 + s * s * 0.5) * (1 - io) + io * (0.012 + s * s * 0.30) + (sim.air ? 0.10 : 0))); this.set(this.whis.g, (1 - 0.75 * io) * (0.004 + s * s * 0.05)); this.set(this.snow.g, dk * gr * (s * 0.085 + sl * s * 0.11 + br * s * 0.12) * (1 - 0.72 * io), 0.03); this.set(this.rum.g, gr * s * (st ? 0.75 : 0.42), 0.03);
    // 館内に入ると、合図の四つの音。そのあと、閉店の音楽
    if (sim.state === 'ready' || d < 30) this.songI = -1; else if (this.songI === -1 && d > 46 && !end) { [493.88, 392, 440, 293.66].forEach((f, i) => this.spk(f, now + 0.15 + i * 0.42, i === 3 ? 2.0 : 1.3, 0.16)); this.songI = 0; this.bassI = 0; this.songT = now + 2.5; }
    const B = 0.66; while (this.songI >= 0 && !end) { if (this.songI >= this.song.length) { this.songI = this.bassI = 0; this.songT += this.songL * B; } const [t, f, l] = this.song[this.songI], T = this.songT + t * B; if (T < now - 0.5) this.songT = now + 0.1 - t * B; else if (T > now + 0.4) break; else { this.spk(f, Math.max(now, T), 0.7 + l * B * 1.5, 0.135); this.songI++; } }
    while (this.songI >= 0 && !end && this.bassI < 16) { const T = this.songT + (1 + this.bassI * 4) * B; if (T > now + 0.4) break; if (T > now - 0.2) this.bass[this.bassI].forEach((f, i) => { this.spk(f, Math.max(now, T + i * B), 1.7, 0.042); if (i) this.spk(f, Math.max(now, T + (i + 1) * B), 1.4, i === 2 ? 0.03 : 0.0002); }); this.bassI++; }
    // 食器売り場: 通ると、皿と茶碗がかすかに鳴る
    const ch = d > 198 && d < 262 ? 1 : 0; if (ch && gr && sim.speed > 4 && now > (this.tinkT || 0)) { this.tinkT = now + (0.05 + Math.random() * 0.12) / (0.5 + s); this.tink(0.010 + 0.014 * s); }
  }
  // 川の音: 流れ（いつもの瀬音、早瀬と滝のとどろき）、こたつが水を切る音、氷を擦る音。氷の回廊では響く
  stream() {
    const x = this.x, mk = (buf, L, am = 0, f = 0) => { const s = x.createBufferSource(), a = x.createGain(), g = x.createGain(); s.buffer = buf; s.loop = true; s.loopEnd = 3 - 4000 / x.sampleRate; let p = s; const fs = L.map(([t, q, k]) => { const n = x.createBiquadFilter(); n.type = t; n.frequency.value = q; n.Q.value = k; p.connect(n); p = n; return n.frequency; }); a.gain.value = 1 - am * 0.5; g.gain.value = 0; p.connect(a); a.connect(g); g.connect(this.out); g.connect(this.gorge); if (am) for (const [k, w] of [[1, 0.6], [1.73, 0.4]]) { const o = x.createOscillator(), d = x.createGain(); o.frequency.value = f * k; d.gain.value = am * w * 0.5; o.connect(d); d.connect(a.gain); o.start(); } s.start(0, Math.random() * 2); return { g: g.gain, f: fs }; };
    this.gorge = x.createGain(); this.gorge.gain.value = 0; this.gorge.connect(this.rev);
    this.brook = mk(this.nb, [['bandpass', 640, 0.9], ['lowpass', 2100, 0.4]], 0.5, 1.7); this.rush = mk(this.nb, [['lowpass', 1500, 0.3], ['highpass', 110, 0.3]], 0.25, 0.6); this.roar = mk(this.bb, [['lowpass', 260, 0.5]]);
    this.wash = mk(this.nb, [['bandpass', 1050, 0.55]], 0.35, 6.3); this.fizz = mk(this.nb, [['highpass', 3000, 0.3], ['lowpass', 8500, 0.3]]); this.skate = mk(this.nb, [['bandpass', 2600, 1.6]], 0.3, 11); this.edge = mk(this.nb, [['bandpass', 4300, 3.2]], 0.45, 23); this.hum = mk(this.nb, [['bandpass', 410, 6]]); this.birdT = x.currentTime + 2; this.crkT = x.currentTime + 6; this.dripT = 0;
  }
  // 氷がきしむ。高い音が先に、低い音があとから届く
  creak(v = 1) { const f = 1700 + Math.random() * 1500, n = 1 + (Math.random() * 2.5 | 0); for (let i = 0; i < n; i++) { const a = i * (0.09 + Math.random() * 0.16); this.tone('sine', f * (1 - 0.12 * i), 95 + 60 * Math.random(), 0.20 + 0.16 * Math.random(), 0.050 * v, a, 1); this.noise('bandpass', 2400, 1.2, 0.05, 0.07 * v, a, 900, 1); } }
  // 小鳥。二声か三声、すこし下がって上がる
  bird() { const f = 3300 + Math.random() * 1100, n = 2 + (Math.random() * 3 | 0), v = 0.010 + Math.random() * 0.010; for (let i = 0; i < n; i++) { const a = i * 0.15 + Math.random() * 0.02; this.tone('sine', f * (i % 2 ? 0.86 : 1.06), f * (i % 2 ? 1.04 : 0.93), 0.085, v, a, 1); } }
  quack(at = 0) { const x = this.x, t = x.currentTime + at, o = x.createOscillator(), g = x.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(255 + 40 * Math.random(), t); o.frequency.exponentialRampToValueAtTime(170, t + 0.17); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.075, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19); for (const [f, q, v] of [[1050, 6, 1], [2350, 8, 0.5]]) { const k = x.createBiquadFilter(), h = x.createGain(); k.type = 'bandpass'; k.frequency.value = f; k.Q.value = q; h.gain.value = v; o.connect(k); k.connect(h); h.connect(g); } g.connect(this.out); g.connect(this.rev); o.start(t); o.stop(t + 0.22); }
  updateRiver(sim, s, gr, dk, sl, br, gust) {
    if (!this.brook) this.stream(); const c = sim.c, now = this.x.currentTime, on = this.river ? 1 : 0, S = this.set.bind(this); if (!on) { for (const k of ['brook', 'rush', 'roar', 'wash', 'fizz', 'skate', 'edge', 'hum']) S(this[k].g, 0, 0.1); S(this.gorge.gain, 0); return; }
    const d = -sim.p[2], ice = sim.ice || 0, w = 1 - ice, wet = d > 25 ? 1 : 0, clear = (a, b) => Math.max(0, Math.min(1, (d - a) / 10)) * Math.max(0, Math.min(1, (b - d) / 10)), cave = clear(440, 548), lake = clear(796, 2000), rp = c.rapid ? c.rapid(d) : 0; let fall = 0; for (const f of c.falls || []) { const u = (d - f.d0 - (f.d1 - f.d0) * 0.55) / 46; fall = Math.max(fall, Math.exp(-u * u)); }
    const near = Math.max(0.25, Math.min(1, (d + 60) / 80)); S(this.gorge.gain, 0.10 + 0.9 * cave, 0.3);
    S(this.brook.g, dk * near * (0.105 + 0.06 * rp) * (1 - 0.75 * cave) * (1 - 0.92 * lake), 0.25); S(this.rush.g, dk * near * (0.020 + 0.13 * rp * (1 - cave) + 0.14 * fall) * (1 - 0.95 * lake), 0.2); S(this.roar.g, dk * (0.10 * rp + 0.62 * fall) * (1 - 0.9 * lake), 0.25);
    S(this.wash.g, dk * gr * wet * w * (s * 0.42 + sl * s * 0.38 + br * s * 0.30), 0.035); S(this.wash.f[0], 760 + 720 * s + 300 * sl); S(this.fizz.g, dk * gr * wet * w * (s * 0.060 + sl * s * 0.10), 0.05);
    S(this.skate.g, dk * gr * wet * ice * (s * 0.115 + sl * s * 0.17 + br * s * 0.16), 0.03); S(this.skate.f[0], 2100 + 1500 * s - 500 * sl); S(this.edge.g, dk * gr * wet * ice * (sl * s * 0.20 + br * s * 0.12), 0.03); S(this.hum.g, dk * gr * wet * ice * s * 0.36, 0.06); S(this.hum.f[0], 300 + 260 * s);
    S(this.snow.g, dk * gr * (1 - wet) * (s * 0.085 + sl * s * 0.11 + br * s * 0.12), 0.03); S(this.carve.g, gr * (wet ? 0.05 : 1) * (sl * s * 0.42 + br * s * 0.34), 0.04); S(this.rum.g, gr * s * (0.75 - 0.35 * w * wet), 0.03); S(this.wind.g, (0.06 + 0.04 * gust + s * s * 0.44 + (sim.air ? 0.10 : 0)) * dk);
    if (now > this.birdT) { this.birdT = now + 2.6 + Math.random() * 5; if (!cave && fall < 0.4 && rp < 0.5) this.bird(); } if (now > this.crkT) { this.crkT = now + (cave ? 1.6 : 4) + Math.random() * 4; if (wet && (ice > 0.5 || cave || lake)) this.creak(0.5 + 0.5 * cave); }
    if (wet && !cave && !lake && now > this.dripT) { this.dripT = now + 0.05 + Math.random() * 0.22; const f = 380 + Math.random() * 620; this.tone('sine', f, f * (1.25 + Math.random() * 0.5), 0.05 + Math.random() * 0.06, 0.012 + 0.012 * Math.random()); }
  }
  // 夏の夜の海辺: 寄せて返す波（雑音の大きさと高さを、うねりで動かす）、虫の声、石だたみと板張りを擦る音、浅瀬を切る音
  shore() {
    const x = this.x, mk = (buf, L, am = 0, f = 0) => { const s = x.createBufferSource(), a = x.createGain(), g = x.createGain(); s.buffer = buf; s.loop = true; s.loopEnd = 3 - 4000 / x.sampleRate; let p = s; const fs = L.map(([t, q, k]) => { const n = x.createBiquadFilter(); n.type = t; n.frequency.value = q; n.Q.value = k; p.connect(n); p = n; return n.frequency; }); a.gain.value = 1 - am * 0.5; g.gain.value = 0; p.connect(a); a.connect(g); g.connect(this.out); let o = null; if (am) { o = x.createOscillator(); const d = x.createGain(); o.type = 'triangle'; o.frequency.value = f; d.gain.value = am * 0.5; o.connect(d); d.connect(a.gain); o.start(); } s.start(0, Math.random() * 2); return { g: g.gain, f: fs, am: o?.frequency, node: g }; };
    this.swell = mk(this.bb, [['lowpass', 420, 0.4]]); this.surf = mk(this.nb, [['lowpass', 900, 0.3], ['highpass', 160, 0.3]]); this.foam = mk(this.nb, [['highpass', 2600, 0.3], ['lowpass', 9000, 0.3]]); this.surf.node.connect(this.rev);
    this.pave = mk(this.nb, [['bandpass', 430, 0.7]], 0.8, 8); this.sandy = mk(this.nb, [['bandpass', 2300, 0.6]], 0.45, 8); this.plank = mk(this.bb, [['bandpass', 210, 1.1]], 0.85, 12); this.wade = mk(this.nb, [['bandpass', 1050, 0.55]], 0.35, 6.3); this.voices = mk(this.nb, [['bandpass', 520, 1.1], ['bandpass', 760, 0.9]], 0.3, 0.7); this.voices.node.connect(this.rev);
    this.bugs = [[4180, 31, 0.9], [3420, 23, 1.7], [4700, 43, 2.6]].map(([f, a, p]) => { const o = x.createOscillator(), m = x.createGain(), l = x.createOscillator(), d = x.createGain(), g = x.createGain(); o.frequency.value = f; l.frequency.value = a; m.gain.value = 0.5; d.gain.value = 0.5; g.gain.value = 0; l.connect(d); d.connect(m.gain); o.connect(m); m.connect(g); g.connect(this.out); g.connect(this.rev); o.start(); l.start(); return { g: g.gain, p }; });
  }
  updateFest(sim, s, gr, dk, sl, br, gust) {
    if (!this.swell) this.shore(); const S = this.set.bind(this); if (!this.fest) { for (const k of ['swell', 'surf', 'foam', 'pave', 'sandy', 'plank', 'wade', 'voices']) S(this[k].g, 0, 0.1); for (const b of this.bugs) S(b.g, 0, 0.1); this.fc = null; return; }
    this.fc = sim.c; const t = this.x.currentTime, d = -sim.p[2], q = (a, b) => Math.max(0, Math.min(1, (d - a) / (b - a))); this.fp = sim.p; const wet = sim.wet > 0.5 ? 1 : 0, deck = q(326, 328) * (1 - q(340, 342)) + q(691, 693) * (1 - q(770, 772)), near = 0.16 + 0.24 * q(0, 560) + 0.60 * q(560, 700) - 0.35 * q(740, 850);
    // 波ひとつ: 盛り上がり、くずれ、砂の上を引いていく。二つのうねりが、すこしずれて重なる
    let a = 0, b = 0; for (const [T, o, k] of [[8.7, 0, 1], [12.1, 5.2, 0.72]]) { const u = ((t + o) % T) / T, up = Math.min(1, u / 0.30), dn = Math.max(0, (u - 0.30) / 0.70); a = Math.max(a, k * (u < 0.30 ? up * up : Math.exp(-dn * 5.5))); b = Math.max(b, k * (u < 0.27 ? 0 : Math.min(1, (u - 0.27) / 0.06) * Math.exp(-Math.max(0, u - 0.33) * 6.0))); }
    S(this.swell.g, dk * near * (0.30 + 0.34 * a), 0.2); S(this.surf.g, dk * near * (0.030 + 0.20 * a), 0.12); S(this.surf.f[0], 420 + 1500 * a * (0.4 + 0.6 * near), 0.15); S(this.foam.g, dk * (near * near) * (0.006 + 0.085 * b), 0.15); S(this.foam.f[0], 3600 - 1500 * b, 0.2);
    const wood = (1 - q(150, 214)) + 0.45 * q(560, 590) * (1 - q(676, 700)) + 0.12; this.bugs.forEach((g, i) => S(g.g, dk * wood * (1 - 0.6 * s) * 0.0085 * Math.max(0, Math.sin(t * 0.9 / g.p + i * 2)) ** 0.5, 0.10)); S(this.voices.g, dk * 0.016 * q(190, 240) * (1 - 0.6 * q(540, 580)) * (1 - q(640, 690)), 0.3);
    const st = sim.rum > 0.5 ? 0.4 : 1, dry = gr * dk * (1 - wet); S(this.pave.g, dry * (1 - deck) * st * Math.min(1, s * 1.5) * 0.28, 0.04); S(this.pave.f[0], 320 + 260 * s); S(this.pave.am, 5 + sim.speed / 0.62); S(this.sandy.g, dry * (1 - 0.6 * deck) * (s * 0.045 + br * s * 0.10), 0.04); S(this.sandy.am, 4 + sim.speed / 0.9); S(this.plank.g, dry * deck * Math.min(1, s * 1.6) * 1.05, 0.03); S(this.plank.f[0], 170 + 150 * s); S(this.plank.am, 4 + sim.speed / 0.94);
    S(this.wade.g, dk * gr * wet * (s * 0.42 + sl * s * 0.38 + br * s * 0.30), 0.035); S(this.wade.f[0], 760 + 720 * s + 300 * sl); S(this.snow.g, dk * gr * (s * 0.024 + sl * s * 0.05 + br * s * 0.05) * (wet ? 0.6 : 1), 0.03); S(this.carve.g, gr * (wet ? 0.05 : 1) * (sl * s * 0.36 + br * s * 0.30), 0.04); S(this.rum.g, gr * s * (wet ? 0.40 : 0.72), 0.03); S(this.wind.g, (0.05 + 0.03 * gust + s * s * 0.44 + (sim.air ? 0.10 : 0)) * dk); S(this.whis.g, 0.003 + s * s * 0.040 + (sim.air ? 0.016 : 0));
  }
  // 太鼓。胴の低い音と、皮の短い音
  taiko(v, at = 0) { this.tone('sine', 104, 56, 0.62, 0.42 * v, at, 1); this.tone('sine', 196, 128, 0.16, 0.13 * v, at); this.noise('lowpass', 520, 0.6, 0.09, 0.30 * v, at, 180, 1); }
  // 海辺の坂だけの、できごとの音
  festEvent(e, v) {
    const p = this.fp, wet = p && this.fc?.wet(p[0], -p[2]) > 0.5; switch (e.type) {
      case 'land': case 'plop': if (!wet) return false; this.wetN = 1; this.riverEvent(e, v); this.wetN = -1; return true;
      case 'hit': { const k = Math.min(1, v / 12); if (e.what === 'tank') { this.tone('sine', 176, 118, 0.20, 0.42 * k + 0.08); this.tone('triangle', 395, 330, 0.10, 0.20 * k + 0.05, 0, 1); this.noise('bandpass', 620, 2.2, 0.13, 0.42 * k + 0.05, 0, 420, 1); for (let i = 1; i < 4; i++) this.tone('sine', 205 + 22 * i, 150, 0.09, (0.12 * k + 0.02) / i, 0.10 + 0.13 * i, 1); return true; }
        if (e.what === 'case') for (let i = 0; i < 11; i++) this.tink(0.035 * k + 0.008, 0.01 + Math.random() * 0.42); if (e.what === 'yagura') this.taiko(0.5 + 0.5 * k, 0.03); if (e.what === 'stall' || e.what === 'cart') for (let i = 0; i < 6; i++) this.tone('triangle', 420 + Math.random() * 520, 380, 0.06, 0.07 * k + 0.01, 0.04 + Math.random() * 0.35, 1); return false; }
      case 'pole': for (let i = 0; i < 3; i++) this.noise('bandpass', 2100, 1.2, 0.05, 0.10, 0.04 + i * 0.07, 1400); return false;
      case 'lamp': { const f = [1567.98, 1760, 2093, 2349.32, 2637.02][(e.n * 2) % 5]; this.tone('sine', f, f, 1.7, 0.030, 0.04, 1); this.tone('sine', f * 2.71, f * 2.70, 0.5, 0.008, 0.04, 1); this.tone('sine', f / 4, f / 4, 0.8, 0.026, 0, 1); return true; } // 風鈴がひとつ
      case 'wave': for (let i = 0; i < 11; i++) this.noise('bandpass', 420 + 45 * i, 0.9, 0.12, 0.15 * Math.exp(-i * 0.16), i * 0.085, 900 + 60 * i, 1); return true; // 提灯の灯が、順に遠くへともっていく（絵の波と同じ速さ）
      case 'taiko': this.taiko(v); return true;
      case 'up': this.tone('sine', 620, 1280, 1.55, 0.012, 0, 1); this.noise('bandpass', 1500, 3, 1.5, 0.03, 0, 2600, 1); return true;
      case 'bang': this.tone('sine', 74, 28, 1.5, 0.55, 0, 1); this.noise('lowpass', 420, 0.5, 1.3, 0.60, 0, 90, 1); for (let i = 0; i < 26; i++) this.noise('bandpass', 2600 + Math.random() * 2200, 1.4, 0.03, 0.035 * (0.4 + Math.random()), 0.9 + Math.random() * 1.7, 2000, 1); return true;
      case 'finish': [[0, 523.25], [0.9, 659.25], [1.8, 783.99]].forEach(([a, f]) => { this.tone('sine', f * 2, f * 2, 1.8, 0.020, a, 1); this.tone('sine', f * 5.42, f * 5.40, 0.5, 0.005, a, 1); }); return false;
    } return false;
  }
  tink(v, at = 0) { const f = 1900 + Math.random() * 2300; this.tone('sine', f, f * 0.998, 0.10 + Math.random() * 0.16, v, at, 1); this.tone('sine', f * 2.63, f * 2.62, 0.05, v * 0.35, at); }
  mute(m) { this.on = !m; if (this.out) this.out.gain.setTargetAtTime(m ? 0 : 1.25, this.x.currentTime, 0.05); }
  set(p, v, t = 0.07) { p.setTargetAtTime(v, this.x.currentTime, t); }
  update(sim, gust = 0) {
    if (!this.x) return; const dk = this.duck > this.x.currentTime ? 0.55 : 1, s = Math.min(1.15, sim.speed / 30), gr = sim.air ? 0 : 1, sl = Math.min(1, Math.abs(sim.slip) / 6), br = sim.brakeAmt;
    this.set(this.wind.g, (0.10 + 0.05 * gust + s * s * 0.62 + (sim.air ? 0.10 : 0)) * dk); this.set(this.wind.f[0], 260 + 620 * s + 90 * gust);
    this.set(this.whis.g, 0.004 + s * s * 0.055 + (sim.air ? 0.02 : 0)); this.set(this.whis.f[0], 620 + 900 * s + 120 * gust); this.set(this.whis.f[1], 640 + 920 * s + 120 * gust);
    this.set(this.snow.g, dk * gr * (s * 0.085 + sl * s * 0.11 + br * s * 0.12), 0.03); this.set(this.snow.f[0], 1900 - 900 * sl - 500 * br);
    this.set(this.carve.g, gr * (sl * s * 0.42 + br * s * 0.34 + (sim.state === 'finish' ? s * 0.6 : 0)), 0.04); this.set(this.rum.g, gr * s * 0.75, 0.03);
    if (this.town || this.cob) this.updateTown(sim, s, gr, dk); if (this.town) { this.set(this.snow.g, dk * gr * (s * 0.030 + sl * s * 0.06 + br * s * 0.05), 0.03); this.set(this.wind.g, (0.06 + 0.03 * gust + s * s * 0.46 + (sim.air ? 0.10 : 0)) * dk); }
    if (this.shop || this.pa) this.updateStore(sim, s, gr, dk, sl, br);
    if (this.river || this.brook) this.updateRiver(sim, s, gr, dk, sl, br, gust); this.wetN = this.river && -sim.p[2] > 25 ? 1 - (sim.ice || 0) : -1;
    if (this.fest || this.swell) this.updateFest(sim, s, gr, dk, sl, br, gust);
    this.set(this.cloth.g, s * s * 0.75 * (1 + 0.5 * Math.min(1, Math.abs(sim.flipV) / 6)) + (sim.air ? 0.12 : 0)); this.set(this.lfo.frequency, 6 + 9 * s);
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
  // 川だけの、できごとの音。true を返したら、いつもの音は鳴らさない
  riverEvent(e, v) {
    const w = this.wetN; switch (e.type) {
      case 'land': { if (w < 0) return false; const k = Math.max(Math.min(1, v / 9), Math.min(1, (e.air || 0) / 2)); if (w > 0.5) { this.tone('sine', 88, 34, 0.42, 0.55 * k); this.noise('lowpass', 2600, 0.4, 0.95, 0.75 * k, 0, 240, 1); this.noise('bandpass', 700, 0.7, 0.5, 0.40 * k, 0.03, 260); this.noise('highpass', 3200, 0.3, 1.5, 0.12 * k, 0.10, 1900); for (let i = 0; i < 9; i++) { const f = 340 + Math.random() * 700; this.tone('sine', f, f * 1.5, 0.06, 0.035 * k, 0.35 + Math.random() * 0.9); } } else { this.tone('sine', 120, 42, 0.26, 0.55 * k); this.noise('bandpass', 1900, 0.8, 0.16, 0.55 * k, 0, 700, 1); this.creak(1.6 * k); for (let i = 0; i < 8; i++) this.tink(0.022 * k, 0.05 + Math.random() * 0.4); } for (let i = 0; i < 3; i++) this.tone('triangle', 620 + 130 * i, 560 + 120 * i, 0.05, 0.05 * k, 0.03 + i * 0.045); return true; }
      case 'hit': if (e.what === 'ice') for (let i = 0; i < 9; i++) this.tink(0.03 * Math.min(1, v / 10) + 0.006, 0.02 + Math.random() * 0.35); return false;
      case 'wall': if (w <= 0.5 && w >= 0) for (let i = 0; i < 4; i++) this.tink(0.012, Math.random() * 0.2); return false;
      case 'plop': if (w < 0) return false; this.tone('sine', 330, 880, 0.085, 0.16, 0.02); this.tone('sine', 520, 1150, 0.06, 0.07, 0.11); this.noise('lowpass', 1600, 0.6, 0.16, 0.20, 0, 400); return true;
      case 'pole': for (let i = 0; i < 4; i++) this.tink(0.014, 0.03 + i * 0.05); return false;
      case 'lamp': { const f = [1174.66, 1318.51, 1567.98, 1760, 1975.53][(e.n * 2) % 5]; [[1, 0.030, 1.2], [2.005, 0.012, 0.7], [3.01, 0.006, 0.4]].forEach(([m, a, d]) => this.tone('sine', f * m, f * m, d, a, 0, 1)); for (let i = 0; i < 5; i++) this.tink(0.006, 0.06 + Math.random() * 0.4); return true; } // くぐると、霜がこぼれる
      case 'duck': { const n = this.x.currentTime; if (n - (this.dkT || 0) < 0.28) return true; this.dkT = n; } for (let i = 0; i < 2 + (Math.random() * 2 | 0); i++) this.quack(i * 0.21 + Math.random() * 0.05); this.noise('bandpass', 900, 0.7, 0.5, 0.10, 0, 1700); return true;
    } return false;
  }
  beep(last) { if (!this.x) return; this.tone('sine', last ? 1320 : 880, last ? 1320 : 880, last ? 0.55 : 0.13, 0.16, 0, 1); this.tone('sine', last ? 2640 : 1760, last ? 2640 : 1760, last ? 0.4 : 0.1, 0.03, 0, 1); }
  event(e) {
    if (!this.x) return; const v = e.v || 0; if (this.river && this.riverEvent(e, v) || this.fest && this.festEvent(e, v)) return;
    switch (e.type) {
      case 'land': { const k = Math.min(1, v / 9); this.tone('sine', 105, 38, 0.32, 0.55 * k); this.noise('lowpass', 900, 0.4, 0.42, 0.55 * k, 0, 200); this.tone('triangle', 210, 150, 0.09, 0.16 * k, 0.01); for (let i = 0; i < 3; i++) this.tone('triangle', 620 + 130 * i, 560 + 120 * i, 0.05, 0.05 * k, 0.03 + i * 0.045); break; }
      case 'hit': { const k = Math.min(1, v / 12); this.tone('sine', 150, 48, 0.28, 0.65 * k); this.noise('bandpass', e.what === 'rock' ? 1500 : 600, 0.8, 0.25, 0.7 * k, 0, 240, 1); this.tone('triangle', 330, 240, 0.12, 0.28 * k, 0, 1); this.noise('highpass', 1800, 0.3, 0.7, 0.16 * k, 0.06, 900); if (this.shop && e.what === 'wagon') for (let i = 0; i < 7; i++) this.tink(0.03 * k + 0.01, 0.03 + i * 0.05); break; }
      case 'wall': { const k = Math.min(1, v / 8); this.tone('sine', 120, 52, 0.20, 0.42 * k); this.noise('bandpass', 900, 0.7, 0.30, 0.42 * k, 0, 380, 1); this.tone('triangle', 260, 190, 0.08, 0.14 * k, 0.01, 1); break; }
      case 'step': { const n = this.x.currentTime; if (n - (this.ls || 0) < 0.052) break; this.ls = n; const k = e.k * (0.75 + Math.random() * 0.4), a = (this.alt = !this.alt); if (this.shop) { this.tone('triangle', a ? 176 : 148, a ? 118 : 96, 0.065, 0.19 * k); this.noise('lowpass', 430, 0.6, 0.05, 0.22 * k, 0, 170); break; } this.tone('triangle', a ? 205 : 168, a ? 150 : 124, 0.055, 0.20 * k); this.noise('lowpass', 820, 0.6, 0.045, 0.24 * k, 0, 260, 1); if (Math.random() < 0.35) this.tone('triangle', 640 + Math.random() * 200, 560, 0.03, 0.035 * k); break; }
      case 'pole': this.tone('triangle', 520, 390, 0.09, 0.20, 0, 1); this.noise('bandpass', 1300, 1.5, 0.10, 0.35, 0, 800); this.noise('highpass', 2500, 0.4, 0.22, 0.07, 0.04); break;
      case 'knock': { const n = this.x.currentTime; if (n - (this.lk || 0) < 0.045) break; this.lk = n; const k = Math.min(1, v / 2.2); this.tone('sine', 300 + Math.random() * 90, 170, 0.065, 0.20 * k); this.noise('lowpass', 700, 0.5, 0.04, 0.14 * k); break; }
      case 'lost': this.tone('sine', 420, 230, 0.10, 0.14); break;
      case 'plop': this.noise('lowpass', 620, 0.6, 0.14, 0.32, 0, 180); this.tone('sine', 140, 70, 0.10, 0.14); break;
      case 'near': this.noise('bandpass', 1500, 0.9, 0.32, 0.30, 0, 380); this.noise('lowpass', 300, 0.7, 0.22, 0.30, 0.02, 120); break;
      case 'flip': this.noise('bandpass', 320, 0.8, 0.75, 0.30, 0, 1100); this.noise('lowpass', 420, 0.6, 0.30, 0.22, 0.02, 160); break;
      case 'trick': [[0, 587.33], [0.07, 880], ...(e.m ? [[0.15, 1174.66]] : [])].forEach(([a, f]) => this.tone('sine', f, f, 0.7, 0.075, a, 1)); break;
      case 'stumble': this.tone('triangle', 190, 120, 0.16, 0.22, 0, 1); this.noise('lowpass', 800, 0.6, 0.4, 0.35, 0, 200); for (let i = 0; i < 4; i++) this.tone('triangle', 560 - 40 * i, 480 - 40 * i, 0.05, 0.06, 0.08 + i * 0.09); break;
      case 'lamp': { if (this.shop) { const f = [1174.66, 1318.51, 1567.98, 1760, 1975.53][(e.n * 2) % 5]; this.tone('sine', f, f, 1.6, 0.040, 0, 1); this.tone('sine', f * 2.74, f * 2.74, 0.5, 0.009, 0, 1); this.tone('sine', f / 2, f / 2, 0.9, 0.016, 0, 1); break; } // エレベーターの「チン」
        const f = [587.33, 659.25, 783.99, 880, 987.77][(e.n * 2) % 5]; this.tone('sine', f, f, 1.1, 0.045, 0, 1); this.tone('sine', f * 2.01, f * 2.01, 0.6, 0.012, 0.01, 1); this.noise('bandpass', 700, 0.8, 0.20, 0.10, 0, 1500); break; }
      case 'fox': this.tone('sine', 150, 90, 0.10, 0.20); this.noise('lowpass', 500, 0.6, 0.08, 0.16, 0, 220); break;
      case 'takeoff': this.noise('bandpass', 900, 0.6, 0.35, 0.16, 0, 2200); break;
      case 'finish': if (this.town) [[0, 392], [1.5, 392], [3.0, 392]].forEach(([a, f]) => { this.tone('sine', f, f, 2.4, 0.040, a, 1); this.tone('sine', f * 2.76, f * 2.76, 1.2, 0.012, a, 1); this.tone('sine', f * 0.5, f * 0.5, 2.8, 0.028, a, 1); }); [0, 0.02, 0.05].forEach((a, i) => this.tone('sine', [523.25, 783.99, 1046.5][i], [523.25, 783.99, 1046.5][i], 2.6, [0.10, 0.07, 0.04][i], a, 1)); break;
      case 'stop': [[196, 0], [293.66, 0.12], [392, 0.24], [493.88, 0.4]].forEach(([f, a]) => { this.tone('sine', f, f, 4.2, 0.055, a, 1); this.tone('triangle', f * 1.002, f * 1.002, 3.2, 0.018, a, 1); }); break;
    }
  }
}
