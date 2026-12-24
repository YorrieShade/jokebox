// 坂の街。雪山（course.js）と同じ問い合わせ口（cx・width・height・gates・solid…）を持つ、もう1つのコース
// 道の中心線は「向き θ(d)」で書き、足し合わせて x を出す。断面は道に直角。道の縁（縁石）が滑れる範囲の壁になる
import { rng, clamp, lerp, smooth, noise2 } from '../noise.js';
import { curve } from './course.js';

const D0 = -60, D1 = 880, DZ = 0.75, ROWS = Math.round((D1 - D0) / DZ) + 1, OM = 48, COLS = OM * 2 / DZ + 1, RAD = Math.PI / 180;
export const FINISH = 770, QUAY = 829, SEA_DROP = 3.6;
// 道の向き（度。+ が右）
const TH = [[-70, 0], [50, 0], [82, 33], [102, 33], [146, -34], [162, -34], [190, 0], [256, 0], [282, -26], [356, -26], [386, 0], [456, 0], [480, 44], [488, 44], [540, -44], [548, -44], [572, 0], [664, 0], [684, 15], [716, -15], [736, 0], [900, 0]];
// 道にそった勾配
const GRADE = [[-70, 0], [-12, 0], [0, 0.03], [12, 0.25], [45, 0.22], [80, 0.15], [120, 0.13], [150, 0.15], [185, 0.20], [196, 0.12], [208, 0.10], [212, 0.36], [240, 0.36], [256, 0.22], [282, 0.15], [290, 0.34], [312, 0.34], [314, 0.06], [318, 0.06], [321, 0.40], [352, 0.38], [358, 0.16], [386, 0.12], [396, 0.10], [408, 0.08], [412, 0.34], [440, 0.30], [456, 0.18], [480, 0.12], [540, 0.11], [572, 0.18], [600, 0.14], [618, 0.10], [623, 0.44], [660, 0.34], [676, 0.20], [720, 0.16], [750, 0.10], [768, 0.03], [790, 0], [900, 0]];
// 縁石までの半幅と、その外の歩道の幅（どちらも道に直角）
const HW = [[-70, 9], [0, 6.6], [40, 5.8], [82, 6.4], [146, 6.4], [190, 5.8], [208, 5.7], [256, 5.9], [290, 5.3], [348, 5.5], [364, 6.8], [380, 6.6], [402, 4.9], [416, 5.1], [456, 6.0], [480, 6.4], [514, 7.2], [548, 6.4], [572, 5.9], [618, 6.0], [664, 6.0], [736, 6.3], [752, 8], [768, 18], [900, 18]];
const SW = [[-70, 3], [0, 2.7], [388, 2.6], [400, 0.7], [416, 0.8], [430, 2.6], [748, 2.7], [768, 8], [900, 8]];
// 小路（近道）: 本道が右へ大きく回りこむあいだを、まっすぐ抜ける石段
export const ALLEY = { d0: 457, n0: 480, n1: 548, d1: 571, w: 2.9 };
const AGRADE = [[456, 0.16], [476, 0.10], [482, 0.32], [502, 0.32], [506, 0.05], [518, 0.05], [522, 0.32], [538, 0.32], [542, 0.06], [572, 0.12]];
export const KICKERS = [
  { d: 208, len: 14, h: 1.25, w: 30, off: 0, name: '十字路' },
  { d: 318, len: 5, h: 0.42, w: 30, off: 0, name: '踊り場' },
  { d: 408, len: 15, h: 1.45, w: 30, off: 0, name: '石橋' },
  { d: 618, len: 18, h: 2.1, w: 30, off: 0, name: '見晴らし' },
];
// 石段の区間。run = 踏み面の奥行き
export const STAIRS = [{ d0: 290, d1: 312, lane: 0 }, { d0: 321, d1: 352, lane: 0 }, { d0: 482, d1: 502, lane: 1 }, { d0: 522, d1: 538, lane: 1 }];
export const TREAD = 0.72;
// 灯の門 [d, 横ずれ（道に直角、右が +）, 小路側にも立つか]
const GATES = [[34, 0], [72, 1.4], [104, -1.2], [138, 1.6], [176, -1.0], [208, 0], [300, 1.2], [368, -1.2], [408, 0], [446, 0.6], [506, -1.6, 1], [536, 1.2, 1], [618, 0], [676, 0], [712, 1.2], [748, 0]];

// 行き過ぎのない、なめらかなつなぎ（幅は曲線でつなぐと膨らむ）
const seg = (P, d) => { let i = 0; while (i < P.length - 2 && d > P[i + 1][0]) i++; const [a, b] = P[i], [c, e] = P[i + 1]; return lerp(b, e, smooth(a, c, d)); };

export class Town {
  constructor(seed = 12) {
    Object.assign(this, { id: 'town', finish: FINISH, kickers: KICKERS, par: 60, splits: [5, 10], ahead: [9, 1], big: 3, guide: 1.35, shake: 9, keep: 0.8, push: 13, clatter: 0.33, D0, DZ, ROWS, COLS, titleView: [[0.64, 0.60, 1.90], [0.42, 1.05, 2.1]], finishView: [[1.42, 0.93, 50], [1.62, 0.08, 64]], brakeAt: [[202, 208], [312, 318], [402, 408], [610, 618]] });
    this.cxA = new Float32Array(ROWS); this.tA = new Float32Array(ROWS); this.HA = new Float32Array(ROWS); this.SA = new Float32Array(ROWS); this.hA = new Float32Array(ROWS); this.fA = new Float32Array(ROWS); this.kA = new Float32Array(ROWS);
    let x = 0, H = 0, S = 0; const z = Math.round(-D0 / DZ);
    for (let r = 0; r < ROWS; r++) {
      const d = D0 + r * DZ, t = curve(TH, d) * RAD; this.tA[r] = t;
      if (r) { const m = curve(TH, d - DZ / 2) * RAD, ds = DZ / Math.cos(m); x += Math.tan(m) * DZ; S += ds; H -= curve(GRADE, d - DZ / 2) * ds; }
      this.cxA[r] = x; this.SA[r] = S; this.HA[r] = H; this.hA[r] = seg(HW, d); this.fA[r] = this.hA[r] + seg(SW, d);
    }
    const x0 = this.cxA[z], h0 = this.HA[z], s0 = this.SA[z]; for (let r = 0; r < ROWS; r++) { this.cxA[r] -= x0; this.HA[r] -= h0; this.SA[r] -= s0; }
    for (let r = 1; r < ROWS - 1; r++) this.kA[r] = (this.tA[r + 1] - this.tA[r - 1]) / (this.SA[r + 1] - this.SA[r - 1]); // 曲がり具合（+ = 右）
    this.wL = new Float32Array(ROWS); this.wR = new Float32Array(ROWS); for (let r = 0; r < ROWS; r++) { const k = this.hA[r] / Math.cos(this.tA[r]); this.wL[r] = this.cxA[r] - k; this.wR[r] = this.cxA[r] + k; }
    this.ax = this.cx(ALLEY.d0); this.sea = this.at(this.HA, FINISH + 20) - SEA_DROP;
    // 小路の高さ: 口と出口で、本道の面とぴったり続くように勾配を合わせる
    this.aH = null; const my = (d) => this.shape(d, this.ax - this.cx(d)), A0 = ALLEY.n0, A1 = ALLEY.n1 + 3, n = Math.round((A1 - A0) * 2), q = [0]; for (let i = 1; i <= n; i++) q.push(q[i - 1] + curve(AGRADE, A0 + (i - 0.5) * 0.5) * 0.5);
    const top = my(A0), fall = top - my(A1), H2 = []; for (let d = ALLEY.d0; d <= ALLEY.d1; d += 0.5) H2.push(d < A0 || d > A1 ? my(d) : top - q[Math.round((d - A0) * 2)] * fall / q[n]); this.aH = H2;
    this.grid = new Float32Array(ROWS * COLS); for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) this.grid[r * COLS + c] = this.shape(D0 + r * DZ, -OM + c * DZ);
    this.objects = []; this.gates = []; this.populate(seed);
  }
  row(d) { return clamp((d - D0) / DZ, 0, ROWS - 1.001); }
  at(A, d) { const r = this.row(d), i = r | 0; return lerp(A[i], A[i + 1], r - i); }
  cx(d) { return this.at(this.cxA, d); }
  th(d) { return this.at(this.tA, d); }
  hw(d) { return this.at(this.hA, d); }
  face(d) { return this.at(this.fA, d); }                                          // 建物の前面まで（道に直角）
  width(d) { return this.hw(d) / Math.cos(this.th(d)); }
  arc(d) { return this.at(this.SA, d); }
  laneX() { return this.ax; }
  laneW(d) { return lerp(ALLEY.w, 5, smooth(ALLEY.n1 + 4, ALLEY.d1, d)); }
  // 横ずれ lat（道に直角に測った長さ）→ 世界の点。縁石の線（limits）と同じ測り方なので、曲がり角でもはみ出さない
  pos(d, lat, y = 0) { const off = lat / Math.cos(this.th(d)); return [this.cx(d) + off, this.shape(d, off) + y, -d]; }
  // 道にまっすぐ直角な線の上の点（石段・車など、向きのそろう物）
  perp(d, lat, y = 0) { const t = this.th(d), x = this.cx(d) + lat * Math.cos(t), dd = d - lat * Math.sin(t); return [x, this.shape(dd, x - this.cx(dd)) + y, -dd]; }
  proj(d, off) { // 中心線への足。遠すぎる点は頭打ち
    const o = clamp(off, -15, 15), x = this.cx(d) + o; let q = d; for (let i = 0; i < 4; i++) { const t = this.th(q); q = clamp(q + ((x - this.cx(q)) * Math.sin(t) + (d - q) * Math.cos(t)) * Math.cos(t), d - 13, d + 13); } return q;
  }
  alleyH(d) { const k = clamp((d - ALLEY.d0) * 2, 0, this.aH.length - 1.001), i = k | 0; return lerp(this.aH[i], this.aH[i + 1], k - i); }
  // 小路にどれだけ入っているか 0..1
  inAlley(d, x) { if (!this.aH || d < ALLEY.d0 || d > ALLEY.d1) return 0; const e = d < 514 ? smooth(ALLEY.d0, ALLEY.d0 + 6, d) : 1 - smooth(ALLEY.d1 - 6, ALLEY.d1, d); return e * (1 - smooth(ALLEY.w + 0.3, ALLEY.w + 1.6, Math.abs(x - this.ax))) * (1 - smooth(-2.6, 0.2, x - this.at(this.wL, d))); }
  shape(d, off) {
    const x = this.cx(d) + off, q = this.proj(d, off), lat = off * Math.cos(this.th(d)), a = Math.abs(lat), h = this.hw(d);
    let y = this.at(this.HA, q) - clamp(this.at(this.kA, q) * 1.5, -0.055, 0.055) * clamp(lat, -9, 9); // 曲がり角は外側を少し高く
    y += noise2(d * 0.05, off * 0.09, 3) * 0.07 * smooth(12, 30, d) * (1 - smooth(745, 765, d));
    for (const k of KICKERS) { const t = (q - (k.d - k.len)) / k.len; if (t > 0 && q <= k.d + 1.2) y += t <= 1.0001 ? k.h * t * t * (1.45 - 0.45 * t) : k.h * (1 - smooth(0, 1.2, q - k.d)); }
    const g = this.inAlley(d, x); if (g > 0) y = lerp(y, this.alleyH(d), g);
    else if (a > h + 0.3) y += 0.13 * smooth(h + 0.3, h + 0.6, a);
    return y;
  }
  heightDO(d, off) {
    const r = this.row(d), i = r | 0, fr = r - i, c = clamp((off + OM) / DZ, 0, COLS - 1.001), j = c | 0, fc = c - j, g = this.grid, a = i * COLS + j;
    return lerp(lerp(g[a], g[a + 1], fc), lerp(g[a + COLS], g[a + COLS + 1], fc), fr);
  }
  height(x, z) { const d = -z; return this.heightDO(d, x - this.cx(d)); }
  normal(x, z, out, e = 0.7) { const nx = this.height(x - e, z) - this.height(x + e, z), nz = this.height(x, z - e) - this.height(x, z + e), l = 1 / Math.hypot(nx, 2 * e, nz); out[0] = nx * l; out[1] = 2 * e * l; out[2] = nz * l; return out; }
  laneOf(x, d, lane) {
    if (d < ALLEY.d0 + 4 || d > ALLEY.d1 - 1) return 0;
    if (d < ALLEY.n0) { const w = this.at(this.wL, d); return lane ? (x > w + 3.2 ? 0 : 1) : d > ALLEY.d0 + 8 && x < w + 1.8 ? 1 : 0; }
    return lane;
  }
  // 滑れる範囲 [左の x, 右の x, 左の傾き dx/dd, 右の傾き]
  limits(d, lane, L) {
    const e = 0.75, A = ALLEY, l = (q) => {
      const fun = this.ax - lerp(lerp(6.0, A.w, smooth(A.d0, A.d0 + 16, q)), 5.9, smooth(A.n1 + 6, A.d1, q));
      return lane ? fun : q > A.n1 && q < A.d1 ? Math.min(fun, this.at(this.wL, q)) : this.at(this.wL, q);
    }, r = (q) => (lane ? (q < A.n0 ? this.ax + A.w + (A.n0 - q) * 0.45 : q > A.n1 ? this.at(this.wR, q) : this.ax + A.w) : this.at(this.wR, q));
    L[0] = l(d); L[1] = r(d); L[2] = clamp((l(d + e) - l(d - e)) / (2 * e), -1.6, 1.6); L[3] = clamp((r(d + e) - r(d - e)) / (2 * e), -1.6, 1.6); return L;
  }
  // カメラが入ってよい範囲（建物の前面まで）
  camLimits(d, lane, L) {
    if (lane && d > ALLEY.d0 && d < ALLEY.d1) { const q = this.limits(d, 1, this.tmp || (this.tmp = [0, 0, 0, 0])); L[0] = q[0] + 0.25; L[1] = q[1] - 0.25; return L; }
    const k = Math.min(this.face(d) - 1.1, this.hw(d) + 0.55) / Math.cos(this.th(d)); L[0] = this.cx(d) - k; L[1] = this.cx(d) + k; if (d > ALLEY.n0 - 1 && d < ALLEY.n1) L[0] = Math.max(L[0], this.ax + ALLEY.w + 1.2); return L; // 島の先の塀をまたがない
  }
  // [ゆれの強さ, 石（段）の間隔, 階段か]
  rough(d, lane) { for (const s of STAIRS) if (s.lane === (lane ? 1 : 0) && d > s.d0 && d < s.d1) return [1, TREAD, 1]; return [d > FINISH ? 0.12 : 0.26, 0.31, 0]; }

  add(type, d, lat, r, extra) { const p = this.pos(d, lat), o = { type, x: p[0], y: p[1], z: p[2], d: -p[2], off: p[0] - this.cx(-p[2]), s: 1, r, rot: -this.th(d), v: 0, ...extra }; this.objects.push(o); return o; }
  populate(seed) {
    this.rand = rng(seed);
    // 道ばたの物。どれも縁石に寄せて、まんなかは空けてある
    const car = (d, s, v) => { const l = s * (this.hw(d) - 1.15); this.add('car', d, l, 0.85, { h: 1.7, v, main: true }); for (const e of [-1.25, 1.25]) { const t = this.th(d); this.add('car', d + e * Math.cos(t), l, 0.85, { h: 1.7, v }); } };
    car(58, -1, 0); car(268, -1, 1); car(428, -1, 2); car(604, 1, 0); car(700, -1, 1);
    const small = (type, d, s, r = 0.34, h = 0.95, i = 0.75) => this.add(type, d, s * (this.hw(d) - i), r, { h, v: (this.rand() * 4) | 0 });
    small('sign', 44, 1); small('pot', 90, -1); small('pot', 92.2, -1); small('sign', 118, 1); small('barrel', 158, 1, 0.4, 1.0); small('sign', 196, -1); small('pot', 246, -1); small('pot', 248.4, -1);
    small('sign', 270, 1); small('barrel', 372, 1, 0.4, 1.0); small('barrel', 373.4, 1, 0.4, 1.0, 1.5); small('sign', 392, -1); small('pot', 462, 1); small('sign', 496, 1); small('pot', 520, 1); small('pot', 522.5, 1); small('sign', 584, -1); small('barrel', 660, -1, 0.4, 1.0); small('pot', 690, 1); small('sign', 726, 1);
    this.objects.push(...[[492, -2.35], [511, 2.35], [545, -2.3]].map(([d, o], i) => { const x = this.ax + o; return { type: 'pot', x, y: this.height(x, -d), z: -d, d, off: x - this.cx(d), s: 1, r: 0.3, rot: 0, v: i, h: 0.95 }; }));
    GATES.forEach(([d, lat, alt], i) => {
      const kk = KICKERS.find((k) => k.d === d), half = kk ? 3.7 : 3.0, t = this.th(d), c = Math.cos(t), g = { i, d, off: lat / c, lat, half: half / c, x: this.cx(d) + lat / c, z: -d, color: i & 1, poles: [] };
      const pole = (x, z) => g.poles.push({ x, z, y: this.height(x, z) });
      for (const s of [-1, 1]) pole(g.x + s * half * c, -(d - s * half * Math.sin(t)));
      if (alt) { g.alt = { x: this.ax, half: 2.0 }; for (const s of [-1, 1]) pole(this.ax + s * 2.0, -d); }
      this.gates.push(g);
    });
    this.solid = this.objects.sort((a, b) => a.d - b.d);
  }
  line(d, lane = 0) {
    if (lane && d > ALLEY.d0) return this.ax;
    const g = this.gates; let a = { d: 0, lat: 0 }, b = g[0]; for (let i = 0; i < g.length; i++) if (g[i].d < d) { a = g[i]; b = g[i + 1] || { d: 840, lat: 0 }; }
    return this.cx(d) + lerp(a.lat, b.lat, smooth(0, 1, clamp((d - a.d) / (b.d - a.d), 0, 1))) / Math.cos(this.th(d));
  }
}
