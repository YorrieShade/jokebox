// 川下り。冬の朝の渓流を、船着場から湖まで。坂の街・百貨店と同じ問い合わせ口を持つ
// 川の面は横に水平で、流れにそって下がる。滝の落ち口には氷が積もって、ゆるい踏み切り台になっている
import { rng, clamp, lerp, smooth, noise2, fbm2 } from '../noise.js';
import { curve, columns } from './course.js';

const D0 = -90, D1 = 1080, DZ = 0.75, ROWS = Math.round((D1 - D0) / DZ) + 1, RAD = Math.PI / 180;
const OFFS = columns(1.17), COLS = OFFS.length, C24 = 32;
export const FINISH = 800;                        // 川口の木橋
// 流れの向き（度。+ が右）。滝の前後は、まっすぐ
const TH = [[-90, 0], [26, 0], [50, 17], [68, 17], [102, -16], [118, -16], [138, 0], [200, 0], [222, -27], [242, -27], [270, 23], [280, 23], [296, 0], [354, 0], [380, 29], [402, 29], [436, -9], [446, -9], [458, 0], [472, 13], [486, 13], [506, -11], [516, -11], [530, 0], [624, 0], [646, -29], [662, -29], [690, 22], [696, 22], [711, 0], [1080, 0]];
const GRADE = [[-90, 0], [-8, 0], [1, 0.06], [9, 0.26], [26, 0.30], [35, 0.10], [44, 0.035], [100, 0.04], [112, 0.09], [132, 0.09], [140, 0.05], [150, 0.05],
  [151.2, 0.62], [155, 0.62], [160, 0.39], [184, 0.36], [196, 0.16], [207, 0.06], [240, 0.05], [262, 0.07], [282, 0.10], [294, 0.05], [306, 0.05],
  [307.2, 0.60], [311, 0.60], [316, 0.36], [340, 0.34], [352, 0.16], [364, 0.06], [440, 0.05], [452, 0.065], [520, 0.07], [530, 0.05], [544, 0.045],
  [545.2, 0.90], [551, 0.90], [558, 0.57], [594, 0.55], [610, 0.27], [624, 0.08], [660, 0.07], [700, 0.09], [709, 0.05], [720, 0.045],
  [721.2, 0.60], [725, 0.60], [730, 0.34], [752, 0.32], [764, 0.16], [776, 0.06], [800, 0.035], [822, 0.004], [830, 0], [1080, 0]];
const HW = [[-90, 6], [0, 4.6], [24, 4.8], [44, 9.4], [92, 9.4], [114, 7.6], [138, 7.0], [196, 7.2], [214, 8.8], [262, 8.4], [292, 7.0], [350, 7.2], [372, 9.4], [434, 9.0], [454, 5.8], [526, 5.8], [544, 6.8], [612, 7.2], [634, 10], [700, 9.2], [712, 7.0], [764, 7.4], [788, 9], [803, 10], [816, 17], [848, 46], [900, 62], [1080, 74]];
// 岸。[距離, 岸から崖までの幅, 崖の高さ, その先の傾き]。左は日の来る側なので低め
const BANK = [
  [[-90, 14, 2, 0.20], [30, 13, 2, 0.24], [60, 7, 4, 0.34], [140, 3, 5, 0.40], [200, 2.0, 4, 0.36], [232, 9, 4, 0.34], [290, 3, 5, 0.40], [352, 2.4, 4, 0.34], [376, 15, 5, 0.40], [424, 15, 6, 0.42], [446, 1.2, 13, 0.40], [536, 0.8, 14, 0.36], [560, 1.6, 6, 0.24], [604, 2.4, 3, 0.16], [640, 16, 2, 0.16], [712, 5, 3, 0.20], [770, 5, 2, 0.16], [830, 16, 1, 0.20], [1080, 10, 2, 0.30]],
  [[-90, 15, 3, 0.34], [30, 14, 4, 0.40], [58, 2.4, 12, 0.46], [140, 1.4, 12, 0.48], [200, 1.6, 9, 0.44], [214, 1.2, 24, 0.50], [262, 1.2, 22, 0.50], [290, 2, 8, 0.44], [352, 2.4, 7, 0.44], [376, 2.0, 10, 0.44], [430, 2.6, 9, 0.44], [446, 1.0, 17, 0.42], [536, 0.8, 18, 0.40], [560, 1.6, 8, 0.28], [604, 2.4, 4, 0.18], [636, 18, 3, 0.18], [704, 16, 3, 0.20], [716, 5, 4, 0.22], [770, 6, 2, 0.18], [830, 16, 1, 0.22], [1080, 10, 2, 0.32]]];
export const KICKERS = [
  { d: 150, len: 14, h: 0.8, w: 30, off: 0, name: '一の滝' },
  { d: 306, len: 14, h: 0.85, w: 30, off: 0, name: '二の滝' },
  { d: 544, len: 16, h: 1.4, w: 30, off: 0, name: '大滝' },
  { d: 720, len: 14, h: 0.85, w: 30, off: 0, name: '川口の滝' },
];
// 滝。落ち口から、流れが落ち着くまで
export const FALLS = [{ d0: 150, d1: 200 }, { d0: 306, d1: 357 }, { d0: 544, d1: 615 }, { d0: 720, d1: 769 }];
// 浅く荒れた瀬 [はじめ, おわり, 荒れ方]
export const RAPIDS = [[104, 137, 0.75], [262, 292, 0.7], [622, 640, 0.6], [676, 706, 0.75], [764, 778, 0.5]];
// 氷の張った所 [はじめ, おわり, 左端, 右端]（横は、川の半幅を 1 とした割合）
const ICE = [[-90, 30, -2, 2], [58, 97, 0.08, 2], [84, 108, -2, -0.45], [137, 151.5, -2, 2], [206, 232, -2, -0.02], [236, 264, 0.10, 2], [252, 278, -2, -0.50], [293, 307.5, -2, 2], [441, 545.5, -2, 2], [648, 666, -2, -0.30], [660, 684, 0.12, 2], [707, 721.5, -2, 2], [774, 1080, -2, 2]];
// 蓮葉氷（丸い氷の板がぶつかり合う所） [はじめ, おわり]
export const PANCAKE = [[100, 116], [426, 442], [634, 700], [764, 782]];
// 旗門 [d, 横ずれ]。川をまたぐ綱から、2 本の竿が下がる
const GATES = [[56, 0], [86, 3.0], [150, 0], [218, -2.8], [248, 2.8], [276, -1.6], [306, 0], [382, 3.0], [410, -3.0], [478, 1.2], [510, -1.2], [544, 0], [646, -3.2], [676, 3.2], [720, 0], [784, 0]];
const seg = (P, d) => { let i = 0; while (i < P.length - 2 && d > P[i + 1][0]) i++; const [a, b] = P[i], [c, e] = P[i + 1]; return lerp(b, e, smooth(a, c, d)); };
const bank3 = (P, d, o) => { let i = 0; while (i < P.length - 2 && d > P[i + 1][0]) i++; const a = P[i], b = P[i + 1], t = smooth(a[0], b[0], d); o[0] = lerp(a[1], b[1], t); o[1] = lerp(a[2], b[2], t); o[2] = lerp(a[3], b[3], t); return o; };

// 氷の地図: 1 m × 横 48 等分。物理も絵も、同じ物を読む
export const IW = 48, IU = 1.3;

export class River {
  constructor(seed = 33) {
    Object.assign(this, { id: 'river', finish: FINISH, falls: FALLS, kickers: KICKERS, par: 60, splits: [5, 11], ahead: [9, 1], big: 2, guide: 1.35, shake: 7, keep: 0.8, push: 19, shove: 5.2, glide: 52, clatter: 0, D0, D1, DZ, ROWS, COLS, offs: OFFS, half: (COLS - 1) / 2, omax: OFFS[COLS - 1], titleView: [[0.60, 1.02, 1.62], [0.30, 1.30, 1.95]], finishView: [[1.50, 0.86, 48], [1.66, 0.40, 60]], brakeAt: [[141, 150], [297, 306], [533, 544], [711, 720]] });
    const A = () => new Float32Array(ROWS); this.cxA = A(); this.tA = A(); this.HA = A(); this.SA = A(); this.hA = A(); this.wL = A(); this.wR = A(); this.W = A(); this.Ws = A();
    let x = 0, H = 0, S = 0; const z = Math.round(-D0 / DZ);
    for (let r = 0; r < ROWS; r++) {
      const d = D0 + r * DZ, t = curve(TH, d) * RAD; this.tA[r] = t;
      if (r) { const m = curve(TH, d - DZ / 2) * RAD; x += Math.tan(m) * DZ; S += DZ / Math.cos(m); H -= seg(GRADE, d - DZ / 2) * DZ; }
      this.cxA[r] = x; this.SA[r] = S; this.HA[r] = H; this.hA[r] = seg(HW, d);
    }
    const h0 = this.HA[z], s0 = this.SA[z], c0 = this.cxA[z];
    for (let r = 0; r < ROWS; r++) { this.HA[r] -= h0; this.SA[r] -= s0; this.cxA[r] -= c0; const k = this.hA[r] / Math.cos(this.tA[r]); this.wL[r] = this.cxA[r] - k; this.wR[r] = this.cxA[r] + k; }
    for (let r = 0; r < ROWS; r++) this.W[r] = this.level(D0 + r * DZ);
    // 谷の底の、ならした高さ（岸から離れるほど、滝の段差に合わせなくなる）
    { const n = Math.round(30 / DZ), g = []; let s = 0; for (let i = -n * 2; i <= n * 2; i++) { const w = Math.exp(-i * i / (n * n)); g.push(w); s += w; } for (let r = 0; r < ROWS; r++) { let a = 0; for (let i = -n * 2; i <= n * 2; i += 4) a += g[i + n * 2] * this.HA[clamp(r + i, 0, ROWS - 1)]; let q = 0; for (let i = -n * 2; i <= n * 2; i += 4) q += g[i + n * 2]; this.Ws[r] = a / q; } }
    this.ice = this.freeze();
    const n = ROWS * COLS; this.grid = new Float32Array(n); this.bed = new Float32Array(n); const b = [0, 0, 0];
    for (let r = 0; r < ROWS; r++) { const d = D0 + r * DZ, c = Math.cos(this.tA[r]); for (const s of [0, 1]) { bank3(BANK[s], d, b); for (let q = s ? this.half : 0; s ? q < COLS : q < this.half; q++) { const i = r * COLS + q, y = this.land(r, d, OFFS[q], c, b); this.bed[i] = y; this.grid[i] = Math.abs(OFFS[q] * c) < this.hA[r] + 0.6 ? this.W[r] : Math.max(y, this.W[r]); } } }
    this.objects = []; this.gates = []; this.populate(seed);
  }
  level(d) { let y = this.at(this.HA, d); for (const k of KICKERS) { const t = (d - (k.d - k.len)) / k.len; if (t > 0 && d <= k.d + 1.2) y += t <= 1.0001 ? k.h * t * t * (1.45 - 0.45 * t) : k.h * (1 - smooth(0, 1.2, d - k.d)); } return y; }
  // 川底と岸の形。b = [崖までの幅, 崖の高さ, その先の傾き]
  land(r, d, off, c, b) {
    const hw = this.hA[r], a = Math.abs(off * c), out = a - hw, W = this.W[r], x = this.cxA[r] + off, S = this.SA[r], sg = off < 0 ? 0 : 50;
    const rag = noise2(S * 0.22, sg + a * 0.05, 71) * 0.7 + noise2(S * 0.07, sg, 72) * 0.9;                       // 岸の線の、でこぼこ
    if (out + rag * 0.35 < -0.2) { const k = smooth(0.2, 4.5, -out); return W - 0.25 - k * (1.15 + 0.35 * noise2(x * 0.12, d * 0.12, 73)); }
    const o = Math.max(0, out + rag * 0.35), base = lerp(W, this.Ws[r] + 0.6, smooth(3, 30, o)), [wd, ch, sl] = b;
    let y = base + smooth(-0.3, 1.5, out + rag * 0.35) * 0.62 + noise2(S * 0.35, sg + a * 0.35, 74) * 0.18 * smooth(0.3, 2, o) + Math.min(o, wd) * 0.09;
    const e = wd * (1 + 0.35 * noise2(S * 0.045, sg, 75)), hgt = ch * (1 + 0.30 * noise2(S * 0.035, sg, 76)), th = 1.6 + hgt * 0.20 + 1.2 * noise2(S * 0.12, sg, 77), t = clamp((o - e) / th, 0, 1);
    const led = t + 0.075 * Math.sin(t * 12.6 + 3 * noise2(S * 0.06, sg, 78)) * smooth(0, 0.2, t) * (1 - smooth(0.8, 1, t));   // 崖の棚
    y += hgt * (led * 0.55 + smooth(0, 1, led) * 0.45);
    const far = Math.max(0, o - e - th * 0.8), lim = 170; y += sl * lim * (1 - Math.exp(-far / lim)) * smooth(0, 5, far);
    const k = smooth(2, 24, o - e * 0.4); y += k * (fbm2(x * 0.034, d * 0.034, 4, 81) * 4.4 + noise2(x * 0.15, d * 0.15, 82) * 0.4) * smooth(0, 1, (o - e * 0.6) / 6) + smooth(40, 200, o) * fbm2(x * 0.009, d * 0.009, 4, 83) * 40;
    return Math.max(y, W + 0.05 * smooth(0, 1, o));
  }
  freeze() {
    const h = D1 - D0 + 1, g = new Uint8Array(IW * h);
    for (let j = 0; j < h; j++) { const d = D0 + j; for (let i = 0; i < IW; i++) { const u = ((i + 0.5) / IW * 2 - 1) * IU, n = noise2(d * 0.085, u * 2.2, 91) * 0.34 + noise2(d * 0.24, u * 5, 92) * 0.18; let v = 0; for (const [a, b, l, r] of ICE) { const t = Math.min((d - a) / 5, (b - d) / 5, (u - l) / 0.30, (r - u) / 0.30); v = Math.max(v, l < -1 && r > 1 ? clamp(0.5 + t * 2, 0, 1) : clamp(0.5 + t + n, 0, 1)); }
      const warm = smooth(362, 372, d) * (1 - smooth(424, 434, d)), sh = 0.90 + 0.22 * noise2(d * 0.06, u > 0 ? 5 : 9, 93); v = Math.max(v, clamp(0.5 + (Math.abs(u) - sh) * 4 + n * 0.6, 0, 1) * (1 - warm)); g[j * IW + i] = v * 255; } }   // 岸の近くは凍る。湯の流れこむ所だけは、凍らない
    this.iceH = h; return g;
  }
  row(d) { return clamp((d - D0) / DZ, 0, ROWS - 1.001); }
  at(A, d) { const r = this.row(d), i = r | 0; return lerp(A[i], A[i + 1], r - i); }
  cx(d) { return this.at(this.cxA, d); }
  th(d) { return this.at(this.tA, d); }
  hw(d) { return this.at(this.hA, d); }
  width(d) { return this.hw(d) / Math.cos(this.th(d)); }
  arc(d) { return this.at(this.SA, d); }
  water(d) { return this.at(this.W, d); }
  pos(d, lat, y = 0) { const x = this.cx(d) + lat / Math.cos(this.th(d)); return [x, this.height(x, -d) + y, -d]; }
  // 足もとの氷ぐあい。0 = 水、1 = 氷
  iceAt(x, d) { const u = (x - this.cx(d)) / this.width(d), i = clamp((u / IU + 1) / 2 * IW - 0.5, 0, IW - 1.001), j = clamp(d - D0, 0, this.iceH - 1.001), a = i | 0, b = j | 0, f = i - a, g = this.ice, k = b * IW + a, m = lerp(g[k], g[k + 1], f), n = lerp(g[k + IW], g[k + IW + 1], f); return smooth(0.36, 0.64, lerp(m, n, j - b) / 255); }
  // 水の上なら、流れの速さ（m/s）
  flow(x, d) { return Math.abs(x - this.cx(d)) > this.width(d) - 0.3 || this.iceAt(x, d) > 0.5 ? 0 : 3.2 + 16 * clamp(seg(GRADE, d), 0, 0.5); }
  colOf(off) { const a = Math.min(Math.abs(off), this.omax - 0.01); let k; if (a < 24) k = a / 0.75; else { let i = C24; while (OFFS[this.half + i + 1] < a) i++; const x0 = OFFS[this.half + i]; k = i + (a - x0) / (OFFS[this.half + i + 1] - x0); } return off < 0 ? this.half - k : this.half + k; }
  sample(g, d, off) { const r = this.row(d), i = r | 0, fr = r - i, c = clamp(this.colOf(off), 0, COLS - 1.001), j = c | 0, fc = c - j, a = i * COLS + j, h00 = g[a], h01 = g[a + 1], h10 = g[a + COLS], h11 = g[a + COLS + 1]; return fr + fc <= 1 ? h00 + (h01 - h00) * fc + (h10 - h00) * fr : h11 + (h10 - h11) * (1 - fc) + (h01 - h11) * (1 - fr); }
  heightDO(d, off) { return Math.abs(off) < this.width(d) ? this.water(d) : this.sample(this.grid, d, off); }
  height(x, z) { const d = -z; return this.heightDO(d, x - this.cx(d)); }
  ground(x, z) { const d = -z; return this.sample(this.bed, d, x - this.cx(d)); }        // 川底もふくめた地面（絵の物を置くとき）
  normal(x, z, out, e = 0.7) { const nx = this.height(x - e, z) - this.height(x + e, z), nz = this.height(x, z - e) - this.height(x, z + e), l = 1 / Math.hypot(nx, 2 * e, nz); out[0] = nx * l; out[1] = 2 * e * l; out[2] = nz * l; return out; }
  limits(d, lane, L) { const e = 0.75, A = this.wL, B = this.wR; L[0] = this.at(A, d); L[1] = this.at(B, d); L[2] = clamp((this.at(A, d + e) - this.at(A, d - e)) / (2 * e), -1.6, 1.6); L[3] = clamp((this.at(B, d + e) - this.at(B, d - e)) / (2 * e), -1.6, 1.6); return L; }
  camLimits(d, lane, L) { const k = (this.hw(d) + (d > 440 && d < 612 ? 0.1 : 0.9)) / Math.cos(this.th(d)); L[0] = this.cx(d) - k; L[1] = this.cx(d) + k; return L; }
  rapid(d) { let v = 0; for (const [a, b, k] of RAPIDS) v = Math.max(v, k * smooth(a - 5, a + 5, d) * (1 - smooth(b - 5, b + 5, d))); for (const f of FALLS) v = Math.max(v, smooth(f.d0, f.d0 + 3, d) * (1 - smooth(f.d1, f.d1 + 16, d))); return v; }
  // [ゆれの強さ, 間隔, 階段か]。水は大きくゆっくり、氷は細かく
  rough(d, lane, ice) { return [lerp(0.16 + 0.22 * this.rapid(d), 0.09, ice), lerp(2.9, 0.55, ice), 0]; }

  add(type, d, lat, r, extra) { const p = this.pos(d, lat), o = { type, x: p[0], y: this.water(d), z: p[2], d, off: p[0] - this.cx(d), lat, s: 1, r, rot: 0, v: 0, ...extra }; this.objects.push(o); return o; }
  populate(seed) {
    const R = (this.rand = rng(seed)); let n = 0;
    // 川の中の岩と、氷の塊。mid: 両わきを抜けられる
    const rock = (d, lat, s, k = 1) => this.add('rock', d, lat, 0.95 * s, { s, rot: R() * 6.28, v: n++ % 3, mid: k });
    rock(72, -4.6, 0.9); rock(103, -6.0, 0.9, 0); rock(120, -4.6, 1.0); rock(127, 4.3, 0.75);
    rock(228, 5.6, 1.1, 0); rock(234, -4.6, 0.7); rock(262, -4.4, 0.9); rock(268, 3.6, 0.8); rock(286, 5.0, 0.8, 0);
    rock(372, -6.0, 1.0, 0); rock(396, 3.6, 0.85); rock(400, 7.0, 1.1, 0); rock(424, 3.6, 0.95); rock(430, -6.4, 0.9, 0);
    rock(634, 5.8, 1.1); rock(640, 2.6, 0.8); rock(656, 1.9, 0.85); rock(666, -6.6, 1.1, 0); rock(686, -3.4, 0.9); rock(692, 6.0, 1.0, 0);
    for (const [d, lat, r] of [[464, -4.3, 0.55], [494, 4.3, 0.6], [522, -4.4, 0.5], [780, 5.4, 0.55]]) this.add('ice', d, lat, r, { h: r * 1.5, s: r, rot: R() * 6.28, v: n++ % 3 });
    for (const [d, s] of [[70, 1], [414, -1], [698, 1]]) { const lat = s * (this.hw(d) - 0.9); this.add('log', d, lat, 0.55, { h: 0.75, s, v: 0 }); }   // 岸から突き出た倒木の先
    this.solid = this.objects.sort((a, b) => a.d - b.d);
    GATES.forEach(([d, lat], i) => { const kk = KICKERS.find((k) => k.d === d), half = kk ? 3.7 : 2.9, t = this.th(d), c = Math.cos(t), g = { i, d, off: lat / c, lat, half: half / c, x: this.cx(d) + lat / c, z: -d, color: i & 1, poles: [] }; for (const s of [-1, 1]) { const x = g.x + s * half * c, z = -(d - s * half * Math.sin(t)); g.poles.push({ x, z, y: this.height(x, z) }); } this.gates.push(g); });
  }
  line(d) { const g = this.gates; let a = { d: 0, lat: 0 }, b = g[0]; for (let i = 0; i < g.length; i++) if (g[i].d < d) { a = g[i]; b = g[i + 1] || { d: 860, lat: 0 }; } return this.cx(d) + lerp(a.lat, b.lat, smooth(0, 1, clamp((d - a.d) / (b.d - a.d), 0, 1))) / Math.cos(this.th(d)); }
}
