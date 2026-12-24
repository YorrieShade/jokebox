// 質感はすべてコードで描く
import * as THREE from 'three';
import { noise2, fbm2, rng, clamp, lerp, smooth } from '../noise.js';

export function dataTex(data, w, h, { srgb = false, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true; return t;
}
export function canvasTex(w, h, draw, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 高さ → 法線マップ（端はつながる）
export function normalFrom(H, w, h, k) {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = H[y * w + ((x + 1) % w)] - H[y * w + ((x + w - 1) % w)], b = H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x];
    let nx = -a * k, ny = -b * k; const l = 1 / Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
    d[i] = (nx * l * 0.5 + 0.5) * 255; d[i + 1] = (ny * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  return dataTex(d, w, h);
}

export function makeSnow(n = 512) { // RG = 傾き, B = 高さ, A = 大きなむら
  const H = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n;
    const wv = noise2(u * 5, v * 5, 41, 5) * 0.35;
    const rip = Math.pow(1 - Math.abs(noise2(u * 7 + wv, v * 16 + wv * 3, 42, 7, 16)), 2.2); // 風紋
    H[y * n + x] = rip * 0.55 + fbm2(u * 8, v * 8, 4, 43, 8) * 0.55 + noise2(u * 96, v * 96, 47, 96) * 0.05 + noise2(u * 200, v * 200, 48, 200) * 0.035;
  }
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, a = H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n], b = H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x];
    d[i * 4] = clamp(128 - a * 900, 0, 255); d[i * 4 + 1] = clamp(128 - b * 900, 0, 255);
    d[i * 4 + 2] = clamp(H[i] * 160 + 70, 0, 255); d[i * 4 + 3] = clamp(128 + fbm2(x / n * 4, y / n * 4, 5, 60, 4) * 150, 0, 255);
  }
  return dataTex(d, n, n);
}
export function makeCloudNoise(n = 512) {
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = (y * n + x) * 4;
    const w = fbm2(u * 4, v * 4, 3, 91, 4) * 0.25;
    d[i] = clamp(128 + 190 * fbm2(u * 4 + w, v * 4 + w, 7, 81, 4), 0, 255);
    d[i + 1] = clamp(128 + 190 * fbm2(u * 3 + w * 2, v * 14 + w, 6, 101, 0) * smooth(0, 0.06, u) * smooth(1, 0.94, u), 0, 255);
    d[i + 2] = clamp(255 * Math.pow(1 - Math.abs(fbm2(u * 6, v * 6, 5, 111, 6)), 3), 0, 255);
    d[i + 3] = 255;
  }
  return dataTex(d, n, n);
}
// 天板: 欅ふうの木目
export function makeWood(w = 1024, h = 512) {
  const col = new Uint8Array(w * h * 4), H = new Float32Array(w * h), ro = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h, board = Math.floor(v * 3), bv = v * 3 - board, s = board * 17.3;
    // 板目: 年輪を斜めに切った、山形の模様
    const cx = (u - 0.35 - 0.2 * Math.sin(s)) * 2.1, cy = (bv - 0.5 + 0.12 * Math.cos(s * 2)) * 2.0;
    const wob = fbm2(u * 3 + s, v * 7 + s, 4, 5) * 0.55;
    const r = Math.sqrt(cx * cx * 0.10 + cy * cy) * 7.5 + wob * 1.8 + cx * 0.5;
    const f = r - Math.floor(r), ring = Math.pow(f, 2.6) * (1 - smooth(0.93, 1.0, f));
    const fib = noise2(u * 26 + s, v * 420, 6) * 0.5 + noise2(u * 70 + s, v * 900, 7) * 0.4;
    const pore = Math.max(0, noise2(u * 60 + s, v * 620, 8) - 0.45) * (0.5 + ring);
    const tone = 0.5 + 0.35 * fbm2(u * 1.5 + s, v * 3, 3, 9) + (board - 1) * 0.05;
    const k = clamp(0.62 * ring + 0.10 * fib + pore * 0.9 + (0.5 - tone) * 0.5, 0, 1);
    const i = y * w + x, e = Math.min(bv, 1 - bv) * h / 3, gap = 1 - smooth(0.3, 1.8, e);
    const A = [196, 118, 58], B = [98, 44, 17];
    for (let c = 0; c < 3; c++) col[i * 4 + c] = lerp(lerp(A[c], B[c], k), 40, gap * 0.55); col[i * 4 + 3] = 255;
    H[i] = -pore * 0.35 - gap * 0.5 + ring * 0.05;
    const rr = 0.30 + pore * 0.5 + 0.10 * fbm2(u * 6, v * 5, 4, 12) + gap * 0.3; ro[i * 4] = 255; ro[i * 4 + 1] = clamp(rr, 0.12, 1) * 255; ro[i * 4 + 2] = 0; ro[i * 4 + 3] = 255;
  }
  return { map: dataTex(col, w, h, { srgb: true, repeat: false }), rough: dataTex(ro, w, h, { repeat: false }), normal: normalFrom(H, w, h, 1.6) };
}
// 布の織り目 + 大きなしわ
export function weaveNormal(n = 256, cells = 64, wr = 1.2, k = 1.5) {
  const H = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * cells, v = y / n * cells, a = Math.floor(u), b = Math.floor(v), up = (a + b) & 1;
    const fu = Math.sin((u - a) * Math.PI), fv = Math.sin((v - b) * Math.PI);
    H[y * n + x] = (up ? fu * (0.5 + 0.5 * fv) : fv * (0.5 + 0.5 * fu)) * 0.55 + wr * fbm2(x / n * 5, y / n * 5, 4, 71, 5);
  }
  return normalFrom(H, n, n, k);
}
// 毛糸のメリヤス編み
export function makeKnit(n = 256, cols = 12) {
  const H = new Float32Array(n * n), d = new Uint8Array(n * n * 4);
  const rows = cols;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * cols, v = y / n * rows, fu = u - Math.floor(u), side = fu < 0.5 ? fu * 2 : (1 - fu) * 2; // 0..1..0
    const s = v + side * 0.62, fs = s - Math.floor(s);
    const st = Math.pow(Math.sin(fs * Math.PI), 0.7) * Math.pow(Math.sin(Math.min(1, side + 0.02) * Math.PI * 0.94 + 0.09), 0.6);
    const fz = noise2(x / n * 40, y / n * 40, 31, 40) * 0.12 + noise2((x + y) / n * 60, (y - x) / n * 24, 33) * 0.0;
    H[y * n + x] = st + fz; const c = clamp(0.32 + 0.72 * st + fz, 0, 1) * 255, i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = c; d[i + 3] = 255;
  }
  return { normal: normalFrom(H, n, n, 2.2), map: dataTex(d, n, n, { srgb: true }) };
}
// こたつ布団: えんじ地に、七宝つなぎと花の丸
export function makeFutonMap(n = 1024) {
  return canvasTex(n, n, (g) => {
    g.fillStyle = '#8f1a20'; g.fillRect(0, 0, n, n);
    const S = n / 8;
    g.lineWidth = n / 340; g.strokeStyle = 'rgba(214,150,96,.55)';
    for (let i = -1; i <= 9; i++) for (let j = -1; j <= 9; j++) { g.beginPath(); g.arc((i + (j & 1) * 0.5) * S, j * S / 2, S / 2, 0, 7); g.stroke(); }
    for (let i = -1; i <= 9; i++) for (let j = -1; j <= 17; j++) { g.fillStyle = 'rgba(232,190,128,.55)'; g.beginPath(); g.arc((i + (j & 1) * 0.5) * S / 1, j * S / 2, S * 0.05, 0, 7); g.fill(); }
    const flower = (x, y, r, a, b, rot) => {
      g.save(); g.translate(x, y); g.rotate(rot);
      g.fillStyle = '#6d1218'; g.beginPath(); g.arc(0, 0, r * 1.12, 0, 7); g.fill();
      g.strokeStyle = '#e6c48c'; g.lineWidth = r * 0.045; g.beginPath(); g.arc(0, 0, r * 1.03, 0, 7); g.stroke();
      for (let k = 0; k < 5; k++) { g.save(); g.rotate(k * Math.PI * 2 / 5); g.fillStyle = a; g.beginPath(); g.ellipse(0, -r * 0.5, r * 0.33, r * 0.42, 0, 0, 7); g.fill(); g.strokeStyle = b; g.lineWidth = r * 0.03; for (const t of [-0.25, 0, 0.25]) { g.beginPath(); g.moveTo(0, -r * 0.12); g.lineTo(Math.sin(t) * r * 0.75, -Math.cos(t) * r * 0.75); g.stroke(); } g.restore(); }
      g.fillStyle = '#e0a53a'; g.beginPath(); g.arc(0, 0, r * 0.15, 0, 7); g.fill();
      g.restore();
    };
    const P = [[0.25, 0.25, 0.115], [0.75, 0.75, 0.115], [0.75, 0.25, 0.075], [0.25, 0.75, 0.075]];
    P.forEach(([x, y, r], i) => flower(x * n, y * n, r * n, i < 2 ? '#f0e2cf' : '#d9813f', i < 2 ? '#c07a5a' : '#8c3f1a', i));
    // 織りのむら
    const im = g.getImageData(0, 0, n, n), D = im.data;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, k = 1 + 0.05 * noise2(x / n * 24, y / n * 24, 61, 24) + (((x + y) & 1) ? 0.035 : -0.035) + ((x * 7 + y * 13) % 5 - 2) * 0.008; D[i] *= k; D[i + 1] *= k; D[i + 2] *= k; }
    g.putImageData(im, 0, 0);
  });
}
// 布団のふくらみ（四角いキルティング）
export function makeQuilt(n = 512, cells = 3) {
  const H = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * cells, v = y / n * cells, fu = u - Math.floor(u), fv = v - Math.floor(v);
    const puff = Math.pow(Math.sin(fu * Math.PI), 0.42) * Math.pow(Math.sin(fv * Math.PI), 0.42);
    const ex = Math.min(fu, 1 - fu), ey = Math.min(fv, 1 - fv);
    const pucker = Math.sin((fu * 9 + noise2(u * 3, v * 3, 3, cells * 3) * 1.2) * Math.PI * 2) * Math.exp(-ey * 13) + Math.sin((fv * 9 + noise2(v * 3, u * 3, 4, cells * 3)) * Math.PI * 2) * Math.exp(-ex * 13);
    H[y * n + x] = puff * 9 + pucker * 0.75 + fbm2(u * 2, v * 2, 5, 14, cells * 2) * 3.2;
  }
  return normalFrom(H, n, n, 0.85);
}
// はんてん: 紺地に白の縞とかすり
export function makeHanten(n = 512) {
  return canvasTex(n, n, (g) => {
    g.fillStyle = '#16244c'; g.fillRect(0, 0, n, n);
    const m = 4, s = n / m;
    for (let i = 0; i < m; i++) {
      const x = i * s + s / 2;
      g.fillStyle = 'rgba(196,206,226,.80)'; g.fillRect(x - s * 0.05, 0, s * 0.10, n);
      g.fillStyle = 'rgba(150,170,210,.34)'; g.fillRect(x - s * 0.22, 0, s * 0.035, n); g.fillRect(x + s * 0.19, 0, s * 0.035, n);
    }
    const im = g.getImageData(0, 0, n, n), D = im.data;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, k = 1 + 0.16 * noise2(x / n * 90, y / n * 14, 63, 90, 14) + 0.10 * noise2(x / n * 9, y / n * 9, 64, 9) + (((x >> 1) + (y >> 1)) & 1 ? 0.05 : -0.05); D[i] *= k; D[i + 1] *= k; D[i + 2] *= k; }
    g.putImageData(im, 0, 0);
  });
}
// 背中の紋: 丸に橘（みかんの仲間の家紋を、自分で描き起こしたもの）
export function makeMon(n = 256) {
  return canvasTex(n, n, (g) => {
    g.clearRect(0, 0, n, n); g.translate(n / 2, n / 2); g.fillStyle = g.strokeStyle = '#eceae2';
    g.lineWidth = n * 0.045; g.beginPath(); g.arc(0, 0, n * 0.44, 0, 7); g.stroke();
    const leaf = (rot, l, w) => { g.save(); g.rotate(rot); g.beginPath(); g.moveTo(0, n * 0.05); g.quadraticCurveTo(w, -l * 0.45, 0, -l); g.quadraticCurveTo(-w, -l * 0.45, 0, n * 0.05); g.fill(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = n * 0.012; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -l * 0.86); g.stroke(); g.restore(); };
    for (const r of [-1.12, -0.6, 0.6, 1.12]) leaf(r, n * 0.36, n * 0.13);
    g.globalCompositeOperation = 'source-over'; g.beginPath(); g.arc(0, -n * 0.12, n * 0.155, 0, 7); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.lineWidth = n * 0.016; g.beginPath(); g.arc(0, -n * 0.12, n * 0.115, 0, 7); g.stroke();
    g.globalCompositeOperation = 'source-over';
    for (const r of [-2.5, 2.5, 3.14]) leaf(r, n * 0.3, n * 0.12);
  }, { repeat: false });
}
export function makeTatami(n = 512) {
  const col = new Uint8Array(n * n * 4), H = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, rows = 90, r = v * rows, fr = r - Math.floor(r), row = Math.floor(r), seg = Math.floor(u * 26 + (row & 1) * 0.5);
    const t = 0.5 + 0.5 * noise2(row * 0.9 + 0.5, seg * 0.7 + 0.5, 5) + 0.25 * noise2(u * 180, row * 1.7, 6);
    const i = y * n + x, e = Math.sin(fr * Math.PI), kn = Math.abs(((u * 26 + (row & 1) * 0.5) % 1) - 0.5) * 2;
    H[i] = e * 0.7 + (kn > 0.86 ? -0.25 : 0);
    const k = 0.62 + 0.38 * e, a = [158 + 34 * t, 152 + 24 * t, 88 + 16 * t];
    for (let c = 0; c < 3; c++) col[i * 4 + c] = clamp(a[c] * k, 0, 255); col[i * 4 + 3] = 255;
  }
  return { map: dataTex(col, n, n, { srgb: true }), normal: normalFrom(H, n, n, 1.6) };
}
// 畳のへり
export function makeHeri() {
  return canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#1f3a2c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a88a3e'; g.lineWidth = 3; g.globalAlpha = 0.75;
    for (const x of [32, 96]) { g.beginPath(); g.moveTo(x - 26, h / 2); g.lineTo(x, 10); g.lineTo(x + 26, h / 2); g.lineTo(x, h - 10); g.closePath(); g.stroke(); g.fillStyle = '#a88a3e'; g.fillRect(x - 5, h / 2 - 5, 10, 10); }
  });
}
// みかんの皮の細かいくぼみ
export function makePeel(n = 256) {
  const H = new Float32Array(n * n), R = rng(5);
  for (let k = 0; k < 1500; k++) { const cx = R() * n, cy = R() * n, r = 1.6 + R() * 1.8; for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const d = Math.hypot(x, y) / r; if (d < 1.6) H[(((cy + y) | 0) + n) % n * n + (((cx + x) | 0) + n) % n] -= Math.exp(-d * d * 2) * 0.8; } }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] += fbm2(x / n * 6, y / n * 6, 3, 9, 6) * 1.6;
  return normalFrom(H, n, n, 0.9);
}
// 針葉樹の枝（上に雪）。左が幹、右が枝先
export function makeBranch(w = 512, h = 256) {
  const R = rng(12);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; let out;
  ((g) => {
    g.fillStyle = 'rgba(24,36,24,0)'; g.clearRect(0, 0, w, h);
    const mid = h / 2;
    const needle = (x, y, a, l, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); };
    const twig = (x0, y0, a, len) => {
      const n = (len / 2.4) | 0;
      g.strokeStyle = '#2b2118'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len); g.stroke();
      for (let i = 0; i < n; i++) { const t = i / n, x = x0 + Math.cos(a) * len * t, y = y0 + Math.sin(a) * len * t, L = 17 * (1 - t * 0.5);
        for (const s of [-1, 1]) for (let q = 0; q < 2; q++) { const v = 26 + R() * 40; needle(x, y, a + s * (0.55 + R() * 0.55), L * (0.7 + R() * 0.5), `rgb(${v * 0.62 | 0},${v * 1.02 | 0},${v * 0.72 | 0})`, 1.7); } }
    };
    for (let i = 0; i < 15; i++) { const t = i / 15, x = 8 + t * (w - 60), L = (h * 0.47) * Math.pow(1 - t, 0.55) * (0.72 + R() * 0.3) + 12; twig(x, mid, -0.85 + t * 0.25 + (R() - 0.5) * 0.2, L); twig(x + 8, mid, 0.85 - t * 0.25 + (R() - 0.5) * 0.2, L); }
    twig(4, mid, 0, w - 26);
    // 雪のかたまり（小枝の上に乗る）
    for (let i = 0; i < 15; i++) { const t = i / 15, x = 14 + t * (w - 78), L = (h * 0.36) * Math.pow(1 - t, 0.6);
      for (const s of [-1, 1]) { const a = s * (0.85 - t * 0.25); for (let k = 0; k < 15; k++) { const q = k / 15, r = (10 - 5 * q) * (0.65 + R() * 0.6); if (R() < 0.13) continue; const c = 216 + R() * 36 | 0; g.fillStyle = `rgb(${c - 6},${c},${Math.min(255, c + 7)})`; g.beginPath(); g.ellipse(x + Math.cos(a) * L * q + (R() - 0.5) * 5, mid + Math.sin(a) * L * q + (R() - 0.5) * 5, r * 1.15, r * 0.8, a, 0, 7); g.fill(); } } }
    for (let k = 0; k < 90; k++) { const t = R(), r = 11 * (1 - t * 0.55) * (0.7 + R() * 0.5), c = 222 + R() * 30 | 0; g.fillStyle = `rgb(${c - 5},${c},${Math.min(255, c + 6)})`; g.beginPath(); g.ellipse(6 + t * (w - 40), mid + (R() - 0.5) * 8, r * 1.3, r * 0.8, 0, 0, 7); g.fill(); }
    // ふち用に、透明部分の色を葉の色で埋める
    const im = g.getImageData(0, 0, w, h), D = im.data; for (let i = 0; i < D.length; i += 4) if (D[i + 3] < 24) { D[i] = 70; D[i + 1] = 82; D[i + 2] = 78; }
    out = new Uint8Array(D.buffer.slice(0));
  })(cv.getContext('2d', { willReadFrequently: true }));
  return dataTex(out, w, h, { srgb: true, repeat: false, aniso: 4 });
}
export function makePuff(n = 128) {
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * 2 - 1, v = y / n * 2 - 1, r = Math.hypot(u, v);
    const f = fbm2(x / n * 5, y / n * 5, 5, 201);
    const a = clamp((1 - r) * 1.15 + f * 0.85 - 0.12, 0, 1) * smooth(1, 0.72, r), i = (y * n + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = clamp(190 + f * 120 - v * 26, 0, 255); d[i + 3] = 255 * Math.pow(a, 1.25);
  }
  return dataTex(d, n, n, { repeat: false });
}
