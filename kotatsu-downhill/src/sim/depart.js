// 閉店まぎわの百貨店。坂の街（town.js）と同じ問い合わせ口を持つ、もう1つのコース
// 屋上から入り、売り場と大階段を順に下りて、坂下の玄関へ抜ける。床の高さは進んだ距離だけで決まり（どの階も水平に見える）、通路だけが売り場のあいだを曲がる
import { rng, clamp, lerp, smooth } from '../noise.js';
import { curve } from './course.js';

const D0 = -60, D1 = 900, DZ = 0.75, ROWS = Math.round((D1 - D0) / DZ) + 1, OM = 48, COLS = OM * 2 / DZ + 1, RAD = Math.PI / 180;
export const FINISH = 784;                        // 坂下玄関の、扉の線
// 階。d0..d1 が床、そのあいだが階段。xw: 売り場の壁まで、top: 天井の高さ
export const FLOORS = [
  { n: 'R', name: '屋上', d0: -60, d1: 46, xw: 21, top: 0 },
  { n: '8', name: '催事場', d0: 75, d1: 156, xw: 20, top: 6.6 },
  { n: '7', name: '食器', d0: 203, d1: 256, xw: 17, top: 5.8 },
  { n: '6', name: '紳士服', d0: 291, d1: 366, xw: 20, top: 5.8 },
  { n: '5', name: '家具', d0: 417, d1: 510, xw: 20, top: 6.2 },
  { n: '1', name: '正面ホール', d0: 588, d1: 654, xw: 22, top: 7.0 },
  { n: 'B1', name: '食品', d0: 700, d1: 784, xw: 17, top: 5.4 },
];
// 階段。段を描く区間（w: 段の幅の半分。通路の縁 + 少し）
export const TREAD = 0.72;
export const STAIRS = [{ d0: 48, d1: 74.6 }, { d0: 156.75, d1: 202 }, { d0: 260, d1: 289.5 }, { d0: 366.75, d1: 415.5 }, { d0: 510.75, d1: 586.5 }, { d0: 654.75, d1: 699 }];
// 通路の向き（度。+ が右）
const TH = [[-70, 0], [78, 0], [92, 21], [104, 21], [122, -21], [134, -21], [148, 0], [205, 0], [215, -16], [224, -16], [238, 16], [247, 16], [257, 0], [294, 0], [306, 24], [314, 24], [334, -24], [342, -24], [354, 0], [420, 0], [432, -20], [444, -20], [464, 20], [476, 20], [488, 0], [590, 0], [601, 25], [609, 25], [628, -25], [636, -25], [647, 0], [701, 0], [711, -15], [720, -15], [734, 15], [743, 15], [753, 0], [900, 0]];
const GRADE = [[-70, 0], [-8, 0], [2, 0.05], [10, 0.12], [30, 0.08], [44, 0.07], [54, 0.32], [66, 0.32], [77, 0.09], [90, 0.06], [142, 0.055], [156, 0.05],
  [157.2, 0.36], [188, 0.37], [197, 0.20], [205, 0.07], [216, 0.045], [254, 0.05], [264, 0.30], [280, 0.30], [292, 0.08], [306, 0.05], [352, 0.05], [366, 0.04],
  [367.2, 0.32], [398, 0.34], [409, 0.20], [419, 0.07], [432, 0.055], [498, 0.055], [510, 0.045],
  [511.2, 0.52], [520, 0.58], [560, 0.57], [576, 0.28], [589, 0.07], [602, 0.045], [642, 0.045], [654, 0.04],
  [655.2, 0.31], [682, 0.32], [692, 0.18], [702, 0.07], [714, 0.05], [776, 0.05], [790, 0.04], [810, 0.02], [832, 0], [900, 0]];
const HW = [[-70, 9], [0, 7], [30, 6.4], [45, 4.4], [73, 4.4], [84, 5.7], [148, 5.7], [157, 6.4], [198, 6.4], [212, 4.9], [250, 4.9], [261, 5.0], [290, 5.0], [302, 5.6], [354, 5.6], [367, 6.4], [412, 6.4], [428, 5.8], [492, 5.8], [508, 7.2], [580, 7.2], [598, 5.9], [642, 5.9], [655, 6.4], [696, 6.4], [708, 5.0], [748, 5.0], [764, 6.4], [784, 6.6], [796, 14], [900, 15]];
export const KICKERS = [
  { d: 156, len: 14, h: 0.7, w: 30, off: 0, name: '催事場の大階段' },
  { d: 366, len: 14, h: 0.8, w: 30, off: 0, name: '紳士服の大階段' },
  { d: 510, len: 16, h: 1.4, w: 30, off: 0, name: '吹き抜け' },
  { d: 654, len: 14, h: 0.8, w: 30, off: 0, name: '地下への大階段' },
];
// 灯の柱 [d, 横ずれ]
const GATES = [[36, 0], [92, 1.2], [116, -1.2], [156, 0], [216, -0.8], [242, 0.8], [306, 1.2], [337, -1.2], [366, 0], [438, -1.2], [470, 1.2], [510, 0], [606, 1.0], [654, 0], [716, -0.8], [748, 0]];
// 行き過ぎのない、なめらかなつなぎ
const seg = (P, d) => { let i = 0; while (i < P.length - 2 && d > P[i + 1][0]) i++; const [a, b] = P[i], [c, e] = P[i + 1]; return lerp(b, e, smooth(a, c, d)); };

export class Depart {
  constructor(seed = 21) {
    Object.assign(this, { id: 'depart', finish: FINISH, kickers: KICKERS, par: 60, splits: [5, 11], ahead: [9, 1], big: 2, guide: 1.35, shake: 8, keep: 0.8, push: 13, clatter: 0.30, mu: 0.030, D0, DZ, ROWS, COLS, titleView: [[0.58, 1.10, 1.55], [0.34, 1.35, 1.9]], finishView: [[1.42, 1.02, 50], [1.62, 0.30, 64]], brakeAt: [[150, 156], [360, 366], [502, 510], [648, 654]] });
    const A = () => new Float32Array(ROWS); this.cxA = A(); this.tA = A(); this.HA = A(); this.SA = A(); this.hA = A(); this.wL = A(); this.wR = A();
    let x = 0, H = 0, S = 0; const z = Math.round(-D0 / DZ);
    for (let r = 0; r < ROWS; r++) {
      const d = D0 + r * DZ, t = curve(TH, d) * RAD; this.tA[r] = t;
      if (r) { const m = curve(TH, d - DZ / 2) * RAD; x += Math.tan(m) * DZ; S += DZ / Math.cos(m); H -= seg(GRADE, d - DZ / 2) * DZ; }
      this.cxA[r] = x; this.SA[r] = S; this.HA[r] = H; this.hA[r] = seg(HW, d);
    }
    // 曲がりの行きと帰りの、わずかな差をならす（大階段と玄関が、建物のまんなかに来る）
    const mid = [[-60, 75], [150, 203], [258, 291], [357, 418], [490, 589], [650, 700], [755, 900]]; const fix = mid.map(([a, b]) => [a, b, this.cxA[Math.round(((a + b) / 2 - D0) / DZ)]]);
    for (let r = 0; r < ROWS; r++) { const d = D0 + r * DZ; let i = 0; while (i < fix.length - 1 && d > fix[i + 1][0]) i++; const [, b, e] = fix[i], n = fix[i + 1]; this.cxA[r] -= n ? lerp(e, n[2], clamp((d - b) / (n[0] - b), 0, 1)) : e; }
    const h0 = this.HA[z], s0 = this.SA[z]; for (let r = 0; r < ROWS; r++) { this.HA[r] -= h0; this.SA[r] -= s0; const k = this.hA[r] / Math.cos(this.tA[r]); this.wL[r] = this.cxA[r] - k; this.wR[r] = this.cxA[r] + k; }
    this.grid = new Float32Array(ROWS); for (let r = 0; r < ROWS; r++) this.grid[r] = this.shape(D0 + r * DZ);
    this.objects = []; this.gates = []; this.populate(seed);
  }
  row(d) { return clamp((d - D0) / DZ, 0, ROWS - 1.001); }
  at(A, d) { const r = this.row(d), i = r | 0; return lerp(A[i], A[i + 1], r - i); }
  cx(d) { return this.at(this.cxA, d); }
  th(d) { return this.at(this.tA, d); }
  hw(d) { return this.at(this.hA, d); }
  width(d) { return this.hw(d) / Math.cos(this.th(d)); }
  arc(d) { return this.at(this.SA, d); }
  pos(d, lat, y = 0) { return [this.cx(d) + lat / Math.cos(this.th(d)), this.floor(d) + y, -d]; }
  // 床の高さ（横には変わらない）
  shape(d) { let y = this.at(this.HA, d); for (const k of KICKERS) { const t = (d - (k.d - k.len)) / k.len; if (t > 0 && d <= k.d + 1.2) y += t <= 1.0001 ? k.h * t * t * (1.45 - 0.45 * t) : k.h * (1 - smooth(0, 1.2, d - k.d)); } return y; }
  floor(d) { return this.at(this.grid, d); }
  heightDO(d) { return this.floor(d); }
  height(x, z) { return this.floor(-z); }
  normal(x, z, out, e = 0.7) { const nz = this.floor(e - z) - this.floor(-z - e), l = 1 / Math.hypot(2 * e, nz); out[0] = 0; out[1] = 2 * e * l; out[2] = nz * l; return out; }
  // 滑れる範囲 [左の x, 右の x, 左の傾き dx/dd, 右の傾き]
  limits(d, lane, L) { const e = 0.75, A = this.wL, B = this.wR; L[0] = this.at(A, d); L[1] = this.at(B, d); L[2] = clamp((this.at(A, d + e) - this.at(A, d - e)) / (2 * e), -1.6, 1.6); L[3] = clamp((this.at(B, d + e) - this.at(B, d - e)) / (2 * e), -1.6, 1.6); return L; }
  // カメラが入ってよい範囲。塔屋の細い階段だけは、壁の内側まで
  camLimits(d, lane, L) { const k = (this.hw(d) + (d > 40 && d < 80 ? -0.15 : 1.0)) / Math.cos(this.th(d)); L[0] = this.cx(d) - k; L[1] = this.cx(d) + k; return L; }
  stair(d) { return STAIRS.some((s) => d > s.d0 && d < s.d1); }
  // [ゆれの強さ, 床の継ぎ目（段）の間隔, 階段か]
  rough(d) { return this.stair(d) ? [0.85, TREAD, 1] : [d < 46 || d > FINISH ? 0.16 : 0.07, 0.9, 0]; }

  add(type, d, lat, r, extra) { const p = this.pos(d, lat), o = { type, x: p[0], y: p[1], z: p[2], d, off: p[0] - this.cx(d), lat, s: 1, r, rot: -this.th(d), v: 0, ...extra }; this.objects.push(o); return o; }
  populate(seed) {
    this.rand = rng(seed); let n = 0;
    // 通路の縁に寄せて置く物。まんなかは、いつも空けてある
    const put = (type, d, s, r, h, i = 0.75) => this.add(type, d, s * (this.hw(d) - i), r, { h, v: n++ });
    put('stand', 28, -1, 0.34, 1.15); put('crate', 86, -1, 0.5, 0.95); put('crate', 100, 1, 0.5, 0.95); put('crate', 126, -1, 0.5, 0.95); put('stand', 146, 1, 0.34, 1.15);
    put('plant', 209, 1, 0.36, 1.5); put('wagon', 229, 1, 0.7, 1.0, 0.95); put('stand', 251, -1, 0.34, 1.15);
    put('dummy', 299, -1, 0.34, 1.85); put('dummy', 319, 1, 0.34, 1.85); put('dummy', 326, -1, 0.34, 1.85); put('wagon', 347, 1, 0.7, 1.0, 0.95);
    put('plant', 424, -1, 0.36, 1.5); put('stand', 450, 1, 0.34, 1.15); put('plant', 482, -1, 0.36, 1.5); put('stand', 497, 1, 0.34, 1.15);
    put('plant', 594, -1, 0.36, 1.5); put('stand', 622, 1, 0.34, 1.15); put('plant', 643, -1, 0.36, 1.5);
    put('wagon', 708, 1, 0.7, 1.0, 0.95); put('stand', 727, -1, 0.34, 1.15); put('wagon', 757, -1, 0.7, 1.0, 0.95);
    GATES.forEach(([d, lat], i) => { const kk = KICKERS.find((k) => k.d === d), half = kk ? 3.7 : 3.0, t = this.th(d), c = Math.cos(t), g = { i, d, off: lat / c, lat, half: half / c, x: this.cx(d) + lat / c, z: -d, color: i & 1, poles: [] }; for (const s of [-1, 1]) { const x = g.x + s * half * c, z = -(d - s * half * Math.sin(t)); g.poles.push({ x, z, y: this.height(x, z) }); } this.gates.push(g); });
    this.solid = this.objects.sort((a, b) => a.d - b.d);
  }
  line(d) { const g = this.gates; let a = { d: 0, lat: 0 }, b = g[0]; for (let i = 0; i < g.length; i++) if (g[i].d < d) { a = g[i]; b = g[i + 1] || { d: 840, lat: 0 }; } return this.cx(d) + lerp(a.lat, b.lat, smooth(0, 1, clamp((d - a.d) / (b.d - a.d), 0, 1))) / Math.cos(this.th(d)); }
}
