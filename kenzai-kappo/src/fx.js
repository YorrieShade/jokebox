// 火花、粉、煙、炎、はけ。絵の上に重ねる 2D の層。
export class Fx {
  constructor(canvas, view) { this.c = canvas; this.g = canvas.getContext('2d'); this.v = view; this.list = []; this.tools = []; }
  resize() {
    const k = Math.min(devicePixelRatio || 1, 2); const w = Math.round(this.c.clientWidth * k); const h = Math.round(this.c.clientHeight * k);
    if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; }
  }
  add(kind, p, n = 1, speed = 1) {
    for (let i = 0; i < n && this.list.length < 500; i++) {
      const a = Math.random() * 6.28; const r = Math.random();
      const o = { kind, p: [...p], age: 0, r };
      if (kind === 'spark') { o.v = [(0.25 + 0.5 * r) * speed, Math.cos(a) * 0.16 - 0.1, 0.1 + 0.42 * Math.random()]; o.life = 0.25 + 0.35 * r; }
      else if (kind === 'smoke') { o.v = [Math.cos(a) * 0.008, Math.sin(a) * 0.008, 0.05 + 0.03 * r]; o.life = 1.4 + r; }
      else if (kind === 'fluff') { o.v = [Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.04 + 0.06 * r]; o.life = 1.1 + r; }
      else { o.v = [Math.cos(a) * 0.09 * speed, Math.sin(a) * 0.09 * speed - 0.03, 0.04 + 0.12 * r]; o.life = 0.4 + 0.5 * r; }
      this.list.push(o);
    }
  }
  step(dt) {
    for (const o of this.list) {
      o.age += dt;
      const fall = { spark: 1.7, dust: 1.2, chip: 1.5 }[o.kind] ?? 0;
      o.v[2] -= fall * dt;
      if (!fall) { const k = Math.exp(-dt * 1.5); o.v[0] *= k; o.v[1] *= k; if (o.kind === 'fluff') o.v[2] -= 0.05 * dt; }
      for (let i = 0; i < 3; i++) o.p[i] += o.v[i] * dt;
      if (fall && o.p[2] < 0.001) { o.p[2] = 0.001; o.v[2] *= -0.3; o.v[0] *= 0.5; o.v[1] *= 0.5; }
    }
    this.list = this.list.filter((o) => o.age < o.life);
  }
  draw(clock) {
    if (!this.list.length && !this.tools.length && this.clean) return;
    this.resize();
    const { g, c } = this; const W = c.width; const H = c.height;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    this.clean = true;
    for (const o of this.list) {
      this.clean = false;
      const [x, y, s] = this.v.toScreen(o.p); const k = o.age / o.life; const u = s * H * 0.0018;
      if (o.kind === 'spark') {
        const [x2, y2] = this.v.toScreen(o.p.map((q, i) => q - o.v[i] * 0.022));
        g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(255,${200 - 120 * k | 0},${110 - 100 * k | 0},${1 - k})`; g.lineWidth = u * 0.4;
        g.beginPath(); g.moveTo(x * W, y * H); g.lineTo(x2 * W, y2 * H); g.stroke();
      } else {
        g.globalCompositeOperation = 'source-over';
        const [rgb, size, al] = { smoke: ['190,185,180', 5 + 14 * k, 0.10], fluff: ['255,190,195', 0.5 + 0.5 * o.r, 0.8], dust: [o.rgb ?? '225,218,205', 0.35 + 0.5 * o.r, 0.8], chip: ['214,172,112', 0.5 + 0.7 * o.r, 0.9] }[o.kind];
        const alpha = al * (1 - k) * (o.kind === 'smoke' ? Math.min(1, k * 6) : 1);
        if (o.kind === 'smoke') { const m = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, size * u * 1.6); m.addColorStop(0, `rgba(${rgb},${alpha})`); m.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = m; } else g.fillStyle = `rgba(${rgb},${alpha})`;
        g.beginPath(); g.arc(x * W, y * H, size * u * (o.kind === 'smoke' ? 1.6 : 1), 0, 7); g.fill();
      }
    }
    for (const t of this.tools) { this.clean = false; this[t.kind](t, clock, W, H); }
    g.globalCompositeOperation = 'source-over';
  }
  torch(t, clock, W, H) {
    const { g } = this; const [x, y, s] = this.v.toScreen([t.p[0], t.p[1], 0.044]); const u = s * H * 0.0018;
    g.save(); g.translate(x * W, y * H); g.rotate(0.62); // 右上から差し込む
    if (t.on) {
      g.globalCompositeOperation = 'lighter';
      for (const [len, wide, a, b] of [[40, 9, 'rgba(255,120,30,.30)', 'rgba(255,80,10,0)'], [33, 5.5, 'rgba(90,130,255,.55)', 'rgba(60,90,255,0)'], [20, 3, 'rgba(200,225,255,.95)', 'rgba(120,160,255,0)']]) {
        const L = len * u * (0.93 + 0.1 * Math.sin(clock * 47 + len)); const w2 = wide * u;
        const q = g.createLinearGradient(0, -40 * u, 0, -40 * u + L); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q;
        g.beginPath(); g.moveTo(-2.2 * u, -40 * u); g.quadraticCurveTo(-w2, -40 * u + L * 0.45, Math.sin(clock * 31) * u, -40 * u + L); g.quadraticCurveTo(w2, -40 * u + L * 0.45, 2.2 * u, -40 * u); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    const m = g.createLinearGradient(-5 * u, 0, 5 * u, 0); [[0, '#3c2a15'], [0.3, '#d9b46a'], [0.45, '#fff0c0'], [0.7, '#9a7434'], [1, '#2c1e0e']].forEach(([k, v]) => m.addColorStop(k, v));
    g.fillStyle = m; g.beginPath(); g.moveTo(-3 * u, -40 * u); g.lineTo(3 * u, -40 * u); g.lineTo(4.5 * u, -58 * u); g.lineTo(4.5 * u, -150 * u); g.lineTo(-4.5 * u, -150 * u); g.lineTo(-4.5 * u, -58 * u); g.closePath(); g.fill();
    g.fillStyle = '#7d1f17'; g.fillRect(-13 * u, -300 * u, 26 * u, 155 * u); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(-8 * u, -300 * u, 4 * u, 155 * u);
    g.restore();
  }
  brush(t, clock, W, H) {
    const { g } = this; const [x, y, s] = this.v.toScreen([t.p[0], t.p[1], 0.036]); const u = s * H * 0.0018;
    g.save(); g.translate(x * W, y * H); g.rotate(0.5 + (t.tilt ?? 0));
    g.fillStyle = '#e9dcc0'; g.beginPath(); g.moveTo(-13 * u, -26 * u); g.lineTo(13 * u, -26 * u); g.quadraticCurveTo(14 * u, -8 * u, 9 * u, 0); g.quadraticCurveTo(0, 5 * u, -10 * u, 1 * u); g.quadraticCurveTo(-15 * u, -9 * u, -13 * u, -26 * u); g.fill();
    g.strokeStyle = 'rgba(90,65,35,.45)'; g.lineWidth = 0.7 * u; for (let i = -5; i <= 5; i++) { g.beginPath(); g.moveTo(i * 2.3 * u, -25 * u); g.lineTo(i * 1.9 * u, (i % 2 ? -1 : -5) * u); g.stroke(); }
    g.fillStyle = '#241a12'; g.fillRect(-14 * u, -34 * u, 28 * u, 9 * u);
    const m = g.createLinearGradient(-9 * u, 0, 9 * u, 0); m.addColorStop(0, '#6d4726'); m.addColorStop(0.4, '#b98652'); m.addColorStop(1, '#573518');
    g.fillStyle = m; g.beginPath(); g.moveTo(-14 * u, -34 * u); g.quadraticCurveTo(-5 * u, -52 * u, -5 * u, -80 * u); g.lineTo(-6 * u, -170 * u); g.lineTo(6 * u, -170 * u); g.lineTo(5 * u, -80 * u); g.quadraticCurveTo(5 * u, -52 * u, 14 * u, -34 * u); g.fill();
    g.restore();
  }
}
