// コース。d = 坂を下った距離（z = -d）、off = 中心線からの横ずれ（x = cx(d) + off）
// 地面は格子に焼いておき、物理も絵も同じ格子を読む（めり込み防止）
import { rng, clamp, lerp, smooth, noise2, fbm2 } from '../noise.js';

export const D0 = -90, D1 = 1050, DZ = 0.75;
export const FINISH = 800;
export const ROWS = Math.round((D1 - D0) / DZ) + 1;

const CX = [[-90, 0], [0, 0], [55, 0], [130, 13], [205, -8], [250, -6], [300, -4], [350, 14], [425, 32], [500, 12], [570, -10], [635, -3], [672, 0], [740, 2], [800, 2], [1050, 2]];
const GRADE = [[-90, -1.9], [-62, -1.3], [-40, -0.4], [-14, -0.12], [-4, 0.02], [5, 0.12], [15, 0.36], [40, 0.44], [90, 0.31], [150, 0.27], [215, 0.25], [262, 0.23], [272, 0.38], [312, 0.37], [345, 0.25], [430, 0.27], [500, 0.31], [570, 0.28], [640, 0.23], [672, 0.23], [686, 0.47], [738, 0.42], [768, 0.2], [800, 0.1], [860, 0.03], [905, 0.03], [935, 0.3], [1050, 0.95]];
const WIDTH = [[-90, 16], [0, 10], [40, 13], [130, 15], [230, 14], [300, 15], [350, 13], [430, 13], [500, 15], [600, 13], [672, 14], [740, 17], [800, 15], [1050, 26]];
// 片側の斜面の傾き（+で上り、-で下りて谷が見える）
const SIDE_R = [[-90, -0.5], [0, -0.5], [120, -0.34], [230, -0.12], [330, 0.05], [420, 0.12], [520, -0.1], [640, -0.36], [800, -0.12], [1050, -0.3]];
const SIDE_L = [[-90, -0.45], [0, -0.32], [110, 0.05], [240, 0.22], [380, 0.12], [520, 0.24], [680, 0.18], [800, 0.12], [1050, -0.2]];

export function curve(P, d) {
  if (d <= P[0][0]) return P[0][1];
  const n = P.length;
  if (d >= P[n - 1][0]) return P[n - 1][1];
  let i = 0;
  while (d > P[i + 1][0]) i++;
  const [x1, y1] = P[i], [x2, y2] = P[i + 1];
  const m = (j) => { // 有限差分の傾き
    if (j <= 0 || j >= n - 1) return 0;
    const a = (P[j][1] - P[j - 1][1]) / (P[j][0] - P[j - 1][0]);
    const b = (P[j + 1][1] - P[j][1]) / (P[j + 1][0] - P[j][0]);
    return a * b <= 0 ? 0 : (a + b) / 2;
  };
  const h = x2 - x1, t = (d - x1) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y1 + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * y2 + (t3 - t2) * h * m(i + 1);
}

export const KICKERS = [
  { d: 111, len: 15, h: 1.5, w: 6.5, off: 0 },
  { d: 262.5, len: 17, h: 1.75, w: 5.6, off: 0 },
  { d: 384, len: 15, h: 1.6, w: 6, off: 0 },
  { d: 566.25, len: 16, h: 1.8, w: 6, off: 0 },
  { d: 672, len: 21, h: 2.7, w: 7.5, off: 0 },
];
export const MOGUL = { d0: 442, d1: 502 };
// 朱い鳥居の並ぶ道（中盤の見せ場）
export const TORII = [...Array(17)].map((_, i) => ({ d: 446 + i * 3.4, off: 0, half: 5.0, h: 4.9 }));

// 横方向の列: 中央は細かく、外は粗く
export const columns = (grow) => {
  const a = [];
  for (let x = 0; x <= 24; x += 0.75) a.push(x);
  let x = 24, s = 0.75;
  while (x < 300) { s *= grow; x += s; a.push(x); }
  return Float32Array.from([...a.slice(1).reverse().map((v) => -v), ...a]);
};
const OFFS = columns(1.17);
const C24 = 32; // 中央の等間隔区間の片側の数

export class Course {
  // コースの顔ぶれ。ほかの形のコースを作るときは、ここと shape・populate を差し替える
  get spec() { return { CX, GRADE, WIDTH, OFFS, of: { id: 'snow', finish: FINISH, kickers: KICKERS, par: 60, splits: [5, 10], ahead: [6, 2], big: 4 } }; }
  constructor(seed = 7) {
    this.seed = seed;
    const { CX, GRADE, WIDTH, OFFS, of } = this.spec, COLS = OFFS.length; Object.assign(this, of); this.offs = OFFS; this.cols = COLS; this.half = (COLS - 1) / 2; this.omax = OFFS[COLS - 1];
    this.cxA = new Float32Array(ROWS);
    this.wA = new Float32Array(ROWS);
    this.HA = new Float32Array(ROWS);
    let H = 0;
    const zero = Math.round(-D0 / DZ);
    for (let r = 0; r < ROWS; r++) {
      const d = D0 + r * DZ;
      this.cxA[r] = curve(CX, d);
      this.wA[r] = curve(WIDTH, d);
      if (r > 0) H -= curve(GRADE, d - DZ / 2) * DZ;
      this.HA[r] = H;
    }
    const h0 = this.HA[zero];
    for (let r = 0; r < ROWS; r++) this.HA[r] -= h0;
    this.grid = new Float32Array(ROWS * COLS);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) this.grid[r * COLS + c] = this.shape(r, OFFS[c]);
    this.objects = [];
    this.gates = [];
    this.populate();
  }
  row(d) { return clamp((d - D0) / DZ, 0, ROWS - 1.001); }
  cx(d) { const r = this.row(d), i = r | 0; return lerp(this.cxA[i], this.cxA[i + 1], r - i); }
  width(d) { const r = this.row(d), i = r | 0; return lerp(this.wA[i], this.wA[i + 1], r - i); }

  shape(r, off) {
    const d = D0 + r * DZ, w = this.wA[r], a = Math.abs(off), x = this.cxA[r] + off;
    let y = this.HA[r];
    const side = curve(off > 0 ? SIDE_R : SIDE_L, d);
    const out = Math.max(0, a - w);
    // 圧雪面のゆるいうねり
    y += noise2(d * 0.028, off * 0.05, 3) * 0.55 * smooth(10, 40, d) * (1 - smooth(780, 800, d) * 0.8);
    y += noise2(d * 0.11, x * 0.13, 5) * 0.1;
    // 縁の土手（自然の壁。ゆるく押し戻す）
    const bank = smooth(20, 60, d) * (1 - smooth(850, 900, d));
    y += bank * (smooth(-3, 7, a - w) * 1.9 - smooth(8, 22, out) * 0.6 * (side < 0 ? 1.6 : 0.4));
    // 外の斜面と、吹きだまり
    const far = Math.max(0, out - 7);
    const lim = side < 0 ? 130 : 90;
    y += side * lim * (1 - Math.exp(-far / lim));
    if (out > 0) {
      const k = smooth(2, 26, out);
      y += k * (fbm2(x * 0.035, d * 0.035, 4, 11) * 5.2 + noise2(x * 0.16, d * 0.16, 21) * 0.5);
      y += smooth(40, 200, out) * fbm2(x * 0.009, d * 0.009, 4, 31) * 46;
    }
    y -= smooth(130, 320, a) * 300;                         // 端は雲海の下へ
    // ジャンプ台
    for (const k of KICKERS) {
      const t = (d - (k.d - k.len)) / k.len;
      if (t > 0 && d <= k.d + 1.6) {
        const yy = t <= 1.0001 ? k.h * t * t * (1.45 - 0.45 * t) : k.h * (1 - smooth(0, 1.6, d - k.d));
        y += yy * (1 - smooth(k.w - 0.4, k.w + 2.0, Math.abs(off - k.off)));
      }
    }
    // こぶ斜面（左端だけは整地してある）
    if (d > MOGUL.d0 && d < MOGUL.d1) {
      const m = smooth(MOGUL.d0, MOGUL.d0 + 12, d) * (1 - smooth(MOGUL.d1 - 12, MOGUL.d1, d));
      const lane = smooth(-8.5, -5.5, off) * (1 - smooth(w - 3, w, a));
      y += m * lane * 0.10 * Math.sin((d / 11.5) * Math.PI * 2 + (Math.round(off / 5) & 1) * Math.PI * 0.0) * (0.75 + 0.25 * Math.cos((off / 5) * Math.PI * 2));
    }
    // ゴール先の、雪の止め壁
    y += smooth(868, 880, d) * (1 - smooth(884, 900, d)) * 2.4 * (1 - smooth(w + 2, w + 14, a));
    return y;
  }
  colOf(off) {
    const a = Math.min(Math.abs(off), this.omax - 0.01);
    let k;
    if (a < 24) k = a / 0.75;
    else {
      const OFFS = this.offs, HALF = this.half;
      let i = C24;
      while (OFFS[HALF + i + 1] < a) i++;
      const x0 = OFFS[HALF + i];
      k = i + (a - x0) / (OFFS[HALF + i + 1] - x0);
    }
    return off < 0 ? this.half - k : this.half + k;
  }
  heightDO(d, off) {
    const r = this.row(d), i = r | 0, fr = r - i, COLS = this.cols;
    const c = clamp(this.colOf(off), 0, COLS - 1.001), j = c | 0, fc = c - j;
    const g = this.grid, a = i * COLS + j;
    // メッシュの三角形と同じ割り方（対角線 = 左奥〜右手前）
    const h00 = g[a], h01 = g[a + 1], h10 = g[a + COLS], h11 = g[a + COLS + 1];
    return fr + fc <= 1 ? h00 + (h01 - h00) * fc + (h10 - h00) * fr : h11 + (h10 - h11) * (1 - fc) + (h01 - h11) * (1 - fr);
  }
  height(x, z) { const d = -z; return this.heightDO(d, x - this.cx(d)); }
  normal(x, z, out, e = 0.7) {
    const nx = this.height(x - e, z) - this.height(x + e, z);
    const nz = this.height(x, z - e) - this.height(x, z + e);
    const l = 1 / Math.hypot(nx, 2 * e, nz);
    out[0] = nx * l; out[1] = 2 * e * l; out[2] = nz * l;
    return out;
  }

  add(type, d, off, s, extra) {
    const x = this.cx(d) + off, z = -d, y = this.height(x, z);
    const R = this.rand;
    const o = { type, x, y, z, d, off, s, rot: R() * Math.PI * 2, v: (R() * 3) | 0, r: 0, ...extra };
    o.r = type === 'fir' ? 0.32 * s : type === 'juhyo' ? 1.18 * s : type === 'rock' ? 0.95 * s : 0.1;
    this.objects.push(o);
    return o;
  }
  populate() {
    const R = (this.rand = rng(this.seed * 991));
    // コース内の障害物（よける楽しみ）
    this.add('juhyo', 184, -5.5, 0.95); this.add('juhyo', 188, -8.8, 0.75); this.add('juhyo', 192.5, -6.4, 0.7);
    this.add('juhyo', 214, 6.5, 0.9); this.add('juhyo', 219, 9, 0.7);
    this.add('rock', 236, -8.5, 0.9);
    this.add('fir', 350, -6.6, 0.8); this.add('fir', 355, -9.0, 1.0); this.add('fir', 359, -6.4, 0.7);
    this.add('fir', 398, 9.4, 0.95); this.add('fir', 402, 11.2, 0.75); this.add('rock', 405, 9.8, 0.7);
    this.add('rock', 528, -4.8, 1.0); this.add('rock', 532, -7.3, 0.8); this.add('fir', 535, -5.6, 0.9);
    this.add('fir', 634, 5.4, 1.0); this.add('fir', 639, 7.8, 0.8); this.add('rock', 642, 5.8, 0.7);
    for (const t of TORII) for (const s of [-1, 1]) { const o = this.add('torii', t.d, t.off + s * t.half, 1); o.r = 0.2; }
    const inCourse = this.objects.length;
    // 森
    for (let i = 0; i < 9000 && this.objects.length < 2350; i++) {
      const d = lerp(-30, 1000, R()), sd = R() < 0.5 ? -1 : 1;
      const w = this.width(d);
      const out = 5 + Math.pow(R(), 1.7) * 170;
      const off = sd * (w + out);
      const dens = smooth(-0.35, 0.35, fbm2(d * 0.018, off * 0.03, 3, 77) + (out < 26 ? 0.12 : 0)) * (d > 800 ? 0.45 : 1);
      if (R() > dens) continue;
      if (d > 755 && d < 815 && out < 14) continue;
      const top = 1 - smooth(210, 345, d + noise2(off * 0.05, d * 0.05, 9) * 40);
      const ju = R() < top;
      if (d < 26 && out < 7) continue;
      if (d > -16 && d < 24 && off > 0 && off < 48) continue;          // 題字のうしろは空けておく
      const s = ju ? lerp(0.75, 1.5, R()) : lerp(0.8, 1.65, Math.pow(R(), 1.2));
      let ok = true;
      for (let k = this.objects.length - 1; k >= 0 && ok; k--) {
        const o = this.objects[k];
        if (Math.abs(o.d - d) < 3.2 && Math.abs(o.off - off) < 2.6) ok = false;
      }
      if (ok) this.add(ju ? 'juhyo' : 'fir', d, off, s);
    }
    for (let i = 0; i < 60; i++) {
      const d = lerp(20, 780, R()), sd = R() < 0.5 ? -1 : 1;
      this.add('rock', d, sd * (this.width(d) + 3 + R() * 30), 0.7 + R() * 1.3);
    }
    this.inCourse = inCourse;
    // 旗門（赤・青を交互に）
    const G = [[64, 3], [111, 0], [170, -1], [202, 2.5], [262.5, 0], [333, 0], [384, 0], [430, 0], [509, 0], [530, 3], [566.25, 0], [622, -3.2], [672, 0], [748, 0]];
    G.forEach(([d, off], i) => {
      const x = this.cx(d) + off, kk = KICKERS.find((k) => k.d === d), half = kk ? kk.w + 0.4 : 5.2;
      this.gates.push({ i, d, off, half, x, z: -d, color: i & 1, poles: [-1, 1].map((s) => ({ x: x + s * half, z: -d, y: this.height(x + s * half, -d) })) });
    });
    // 近くだけ調べられるように d で並べ替えた当たり判定の表
    this.solid = this.objects.filter((o) => Math.abs(o.off) < this.width(o.d) + 34).sort((a, b) => a.d - b.d);
    this.objects.sort((a, b) => a.d - b.d);
  }
  // 整地レーンも考えた、自動操作用のお手本ライン
  line(d) {
    const g = this.gates;
    let a = { d: 0, off: 0 }, b = g[0];
    for (let i = 0; i < g.length; i++) { if (g[i].d < d) { a = g[i]; b = g[i + 1] || { d: 860, off: 0 }; } }
    const t = smooth(0, 1, clamp((d - a.d) / (b.d - a.d), 0, 1));
    return this.cx(d) + lerp(a.off, b.off, t);
  }
}
