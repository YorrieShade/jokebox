// 夏祭りの終わった、海辺の坂。丘の上の社から、提灯通りと木の桟橋を通って、沖の浅瀬まで。ほかのコースと同じ問い合わせ口を持つ
// 祭りの神輿が海へ下りる道すじを、そのままこたつが下る。桟橋の先より向こうは、くるぶしほどの深さの海
import { rng, clamp, lerp, smooth, noise2, fbm2 } from '../noise.js';
import { curve } from './course.js';

const D0 = -90, D1 = 1080, DZ = 0.75, ROWS = Math.round((D1 - D0) / DZ) + 1, OM = 48, COLS = OM * 2 / DZ + 1, RAD = Math.PI / 180;
export const PIER = { d0: 692, d1: 770 }, FINISH = 866, DECK = 6.6;          // 桟橋の始まりと先端、沖の鳥居、先端の床の高さ（海面から）
// 道の向き（度。+ が右）。跳ぶ所の前後は、まっすぐ
const TH = [[-90, 0], [24, 0], [46, 15], [62, 15], [92, -15], [108, -15], [130, 0], [208, 0], [234, -21], [252, -21], [284, 23], [300, 23], [320, 0], [376, 0], [396, -16], [410, -16], [440, 20], [458, 20], [478, 0], [496, -20], [510, -20], [534, 20], [544, 20], [560, 0], [616, 0], [636, -23], [648, -23], [674, 14], [680, 14], [692, 0], [1080, 0]];
const GRADE = [[-90, 0], [-8, 0], [1, 0.06], [9, 0.25], [26, 0.26], [44, 0.16], [100, 0.13], [138, 0.12], [150, 0.10],
  [151.2, 0.62], [156, 0.62], [163, 0.50], [194, 0.46], [207, 0.20], [218, 0.11], [300, 0.115], [326, 0.09], [340, 0.06],
  [341.2, 0.62], [345, 0.62], [351, 0.42], [372, 0.35], [386, 0.15], [398, 0.10], [466, 0.10], [500, 0.13], [560, 0.12], [574, 0.08],
  [575.2, 0.78], [580, 0.78], [587, 0.50], [612, 0.42], [626, 0.17], [636, 0.17], [676, 0.19], [692, 0.09], [752, 0.07], [772, 0.03], [774, 0], [1080, 0]];
// 滑れる幅（道に直角の半分）と、その外の、屋台のならぶ余地
const HW = [[-90, 10], [0, 6.6], [40, 5.8], [100, 6.0], [142, 5.6], [206, 5.8], [230, 6.4], [300, 6.3], [326, 5.6], [340, 5.0], [352, 5.0], [374, 5.8], [396, 9], [412, 11.5], [450, 11.5], [472, 7.4], [498, 6.3], [560, 6.0], [612, 6.3], [640, 7.4], [676, 6.2], [690, 4.9], [771, 4.9], [774, 9], [800, 18], [880, 26], [1080, 60]];
const SW = [[-90, 5], [0, 4], [140, 3], [150, 1.5], [206, 1.5], [220, 3.9], [314, 3.9], [328, 1.0], [372, 1.0], [392, 5], [468, 5], [486, 3.7], [562, 3.7], [574, 1.4], [612, 1.4], [626, 4.6], [676, 4.6], [688, 0.7], [1080, 0.7]];
// 道の外の傾き [距離, 左, 右]（+ で上り）。左は山、右はゆるく下がって、海が見える
const SIDE = [[-90, 0.10, 0.04], [60, 0.14, -0.05], [150, 0.20, 0.10], [206, 0.16, 0.05], [260, 0.18, -0.10], [340, 0.16, -0.14], [430, 0.13, -0.09], [540, 0.16, -0.10], [620, 0.16, 0.02], [690, 0.10, 0.02], [1080, 0.10, 0.02]];
export const KICKERS = [
  { d: 150, len: 14, h: 0.95, w: 30, off: 0, name: '石段' },
  { d: 340, len: 13, h: 1.35, w: 30, off: 0, name: '太鼓橋' },
  { d: 574, len: 14, h: 1.0, w: 30, off: 0, name: '堤防' },
  { d: PIER.d1, len: 17, h: 3.4, w: 30, off: 0, name: '桟橋の先' },
];
export const STAIR = { d0: 151.4, d1: 206, run: 0.62 }, BRIDGE = { d0: 327, d1: 351 }, PLAZA = { d: 427, lat: -3.6 };
// 灯の門 [d, 横ずれ]。くぐると、次の門までの提灯に灯がともる
const GATES = [[40, 0], [74, 1.6], [106, -1.5], [150, 0], [222, -1.3], [256, 2.0], [292, -1.8], [340, 0], [402, 3.0], [450, 2.6], [506, -1.8], [540, 1.7], [574, 0], [644, -1.8], [698, 0], [PIER.d1, 0]];
const seg = (P, d, j = 1) => { let i = 0; while (i < P.length - 2 && d > P[i + 1][0]) i++; const a = P[i], b = P[i + 1]; return lerp(a[j], b[j], smooth(a[0], b[0], d)); };

export class Fest {
  constructor(seed = 21) {
    Object.assign(this, { id: 'fest', finish: FINISH, touch: true, kickers: KICKERS, par: 60, splits: [5, 11], ahead: [9, 1], big: 3, guide: 1.35, shake: 8, keep: 0.8, push: 17, shove: 4.4, glide: 34, clatter: 0.30, D0, D1, DZ, ROWS, COLS, titleView: [[0.60, 0.80, 1.72], [0.30, 1.20, 1.95]], finishView: [[1.35, 1.04, 50, 0.90], [1.55, 0.75, 62, 0.97]], brakeAt: [[143, 150], [333, 340], [566, 574]] });
    const A = () => new Float32Array(ROWS); this.cxA = A(); this.tA = A(); this.HA = A(); this.SA = A(); this.hA = A(); this.fA = A(); this.wL = A(); this.wR = A(); this.Hs = A(); this.kA = A();
    let x = 0, H = 0, S = 0; const z = Math.round(-D0 / DZ);
    for (let r = 0; r < ROWS; r++) {
      const d = D0 + r * DZ, t = curve(TH, d) * RAD; this.tA[r] = t;
      if (r) { const m = curve(TH, d - DZ / 2) * RAD; x += Math.tan(m) * DZ; S += DZ / Math.cos(m); H -= seg(GRADE, d - DZ / 2) * DZ; }
      this.cxA[r] = x; this.SA[r] = S; this.HA[r] = H; this.hA[r] = seg(HW, d); this.fA[r] = this.hA[r] + seg(SW, d);
    }
    const h0 = this.HA[z], s0 = this.SA[z], c0 = this.cxA[z];
    for (let r = 0; r < ROWS; r++) { this.HA[r] -= h0; this.SA[r] -= s0; this.cxA[r] -= c0; const k = this.hA[r] / Math.cos(this.tA[r]); this.wL[r] = this.cxA[r] - k; this.wR[r] = this.cxA[r] + k; }
    for (let r = 1; r < ROWS - 1; r++) this.kA[r] = (this.tA[r + 1] - this.tA[r - 1]) / (this.SA[r + 1] - this.SA[r - 1]);
    this.sea = this.at(this.HA, PIER.d1) - DECK; this.px = this.cx(PIER.d1);      // 海面の高さと、桟橋の x
    // 坂を大きくならした高さ（道から離れるほど、段差に合わせなくなる）
    { const n = Math.round(26 / DZ); for (let r = 0; r < ROWS; r++) { let a = 0, q = 0; for (let i = -n * 2; i <= n * 2; i += 4) { const w = Math.exp(-i * i / (n * n)); a += w * this.HA[clamp(r + i, 0, ROWS - 1)]; q += w; } this.Hs[r] = a / q; } }
    this.grid = new Float32Array(ROWS * COLS); for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) this.grid[r * COLS + c] = this.shape(D0 + r * DZ, -OM + c * DZ);
    this.objects = []; this.gates = []; this.populate(seed);
  }
  row(d) { return clamp((d - D0) / DZ, 0, ROWS - 1.001); }
  at(A, d) { const r = this.row(d), i = r | 0; return lerp(A[i], A[i + 1], r - i); }
  cx(d) { return this.at(this.cxA, d); }
  th(d) { return this.at(this.tA, d); }
  hw(d) { return this.at(this.hA, d); }
  face(d) { return this.at(this.fA, d); }                                          // 家の前面まで
  width(d) { return this.hw(d) / Math.cos(this.th(d)); }
  arc(d) { return this.at(this.SA, d); }
  pos(d, lat, y = 0) { const off = lat / Math.cos(this.th(d)); return [this.cx(d) + off, this.heightDO(d, off) + y, -d]; }
  // 道にまっすぐ直角な線の上の点（門、橋、桟橋など、向きのそろう物）
  perp(d, lat, y = 0) { const t = this.th(d), x = this.cx(d) + lat * Math.cos(t), dd = d - lat * Math.sin(t); return [x, this.heightDO(dd, x - this.cx(dd)) + y, -dd]; }
  proj(d, off) { const o = clamp(off, -14, 14), x = this.cx(d) + o; let q = d; for (let i = 0; i < 4; i++) { const t = this.th(q); q = clamp(q + ((x - this.cx(q)) * Math.sin(t) + (d - q) * Math.cos(t)) * Math.cos(t), d - 12, d + 12); } return q; }
  // 岸の線。湾になっていて、両わきは沖へ張り出す
  coast(x) { const e = x - this.px, a = Math.abs(e); return 686 + 190 * (1 - Math.exp(-(a * a) / 62000)) * (e < 0 ? 1 : 0.86) + 5 * noise2(x * 0.02, 3, 41) * smooth(10, 40, a); }
  // 道の外の地面。岸の先は、石垣を下りて砂浜、その先は海の底
  land(d, off) {
    const x = this.cx(d) + off, lat = off * Math.cos(this.th(d)), o = Math.max(0, Math.abs(lat) - this.face(d)), sl = seg(SIDE, d, off < 0 ? 1 : 2), q = d - this.coast(x);
    let y = lerp(this.at(this.HA, Math.min(d, 690)), this.at(this.Hs, Math.min(d, 676)), smooth(1, 24, o)) + 0.10 + sl * 90 * (1 - Math.exp(-o / 90));
    y += smooth(8, 60, o) * (fbm2(x * 0.018, d * 0.018, 4, 52) * 9) + smooth(1, 8, o) * noise2(x * 0.11, d * 0.11, 53) * 0.35; y = Math.max(y, this.sea + 5.6);
    y -= 3.4 * this.brook(d) * smooth(0.2, 2.6, o);
    if (q > -1.5) { const b = this.sea + 2.5 - 3.6 * smooth(0, 1, q / 62) - 5 * smooth(40, 190, q) + 0.22 * noise2(x * 0.07, d * 0.07, 54) * (1 - smooth(20, 44, q)); y = lerp(y, b, smooth(-1.5, 0.3, q)); }
    return y;
  }
  // 沖の浅瀬。桟橋の先から、鳥居のまわりまで、砂がすぐ下にある
  shoal(x, d) { const e = (x - this.px) / 58, f = (d - 880) / 104; return clamp(1.35 - Math.hypot(e, f) + 0.16 * noise2(x * 0.045, d * 0.045, 57), 0, 1); }
  // 太鼓橋の下の、谷川の筋
  brook(d) { return Math.exp(-(((d - 342) / 6.5) ** 2)); }
  shape(d, off) {
    const x = this.cx(d) + off; if (d > PIER.d1 + 1.3) return Math.max(this.sea, this.land(d, off));
    const q = this.proj(d, off), lat = off * Math.cos(this.th(d)), a = Math.abs(lat), h = this.hw(d); if (d > PIER.d0 + 1 && a > h + 0.95) return Math.max(this.sea, this.land(d, off));
    let y = this.at(this.HA, q) - clamp(this.at(this.kA, q) * 1.5, -0.05, 0.05) * clamp(lat, -9, 9); if (d < PIER.d0) y += noise2(d * 0.05, off * 0.09, 3) * 0.06 * smooth(12, 30, d) * (1 - smooth(676, 690, d));
    for (const k of KICKERS) { const t = (q - (k.d - k.len)) / k.len; if (t > 0 && q <= k.d + 1.2) y += t <= 1.0001 ? k.h * t * t * (1.45 - 0.45 * t) : k.h * (1 - smooth(0, 1.2, q - k.d)); }
    if (d > PIER.d1) return lerp(y, this.sea, smooth(PIER.d1, PIER.d1 + 1.2, d));
    const f = this.face(d); if (a > h + 0.3) y += 0.10 * smooth(h + 0.3, h + 0.6, a) * (1 - smooth(684, 690, d)); return a > f ? lerp(y, this.land(d, off), smooth(f, f + 2.5, a)) : y;
  }
  heightDO(d, off) { const r = this.row(d), i = r | 0, fr = r - i, c = clamp((off + OM) / DZ, 0, COLS - 1.001), j = c | 0, fc = c - j, g = this.grid, a = i * COLS + j; return lerp(lerp(g[a], g[a + 1], fc), lerp(g[a + COLS], g[a + COLS + 1], fc), fr); }
  height(x, z) { const d = -z; return this.heightDO(d, x - this.cx(d)); }
  normal(x, z, out, e = 0.7) { const nx = this.height(x - e, z) - this.height(x + e, z), nz = this.height(x, z - e) - this.height(x, z + e), l = 1 / Math.hypot(nx, 2 * e, nz); out[0] = nx * l; out[1] = 2 * e * l; out[2] = nz * l; return out; }
  // 海の上か（0 か 1）。桟橋の床は海ではない
  wet(x, d) { return this.height(x, -d) < this.sea + 0.03 ? 1 : 0; }
  flow(x, d) { return this.wet(x, d) ? 0.35 : 0; }                                 // 海に落ちたみかんは、浮いて、ゆっくり沖へ
  limits(d, lane, L) { const e = 0.75, A = this.wL, B = this.wR; L[0] = this.at(A, d); L[1] = this.at(B, d); L[2] = clamp((this.at(A, d + e) - this.at(A, d - e)) / (2 * e), -1.6, 1.6); L[3] = clamp((this.at(B, d + e) - this.at(B, d - e)) / (2 * e), -1.6, 1.6); return L; }
  camLimits(d, lane, L) { const k = (this.hw(d) + (d > 398 && d < 470 ? 1.5 : 0.5)) / Math.cos(this.th(d)); L[0] = this.cx(d) - k; L[1] = this.cx(d) + k; return L; }
  // [ゆれの強さ, 間隔, 段か]。石段と、板張りの橋と桟橋はガタガタする
  rough(d) { if (d > STAIR.d0 && d < STAIR.d1) return [1, STAIR.run, 1]; if (d > BRIDGE.d0 && d < 340 || d > PIER.d0 && d < PIER.d1) return [0.46, 1.35, 1]; return d > PIER.d1 ? [0.16, 2.4, 0] : [0.20, 0.33, 0]; }

  add(type, d, lat, r, extra) { const p = this.pos(d, lat), o = { type, x: p[0], y: p[1], z: p[2], d, off: p[0] - this.cx(d), lat, s: 1, r, rot: -this.th(d), v: 0, ...extra }; this.objects.push(o); return o; }
  populate(seed) {
    const R = (this.rand = rng(seed));
    // 道へはみ出した、かたづけの途中の物。まんなかは、いつも空けてある。main: 絵を置く所（長い物は、円を 2 つ並べて当たりにする）
    const long = (type, d, s, r, l, h, v, i) => { const lat = s * (this.hw(d) - i), t = this.th(d); this.add(type, d, lat, r, { h, v, side: s, main: true }); for (const e of [-l, l]) this.add(type, d + e * Math.cos(t), lat, r, { h, v, side: s }); };
    const stall = (d, s, v) => long('stall', d, s, 0.95, 1.05, 2.3, v, 1.0), cart = (d, s, v) => long('cart', d, s, 0.72, 0.95, 1.15, v, 1.0);
    const small = (type, d, s, r, h, i, v) => this.add(type, d, s * (this.hw(d) - i), r, { h, v: v ?? (R() * 4) | 0, side: s, rot: R() * 6.28 }), tank = (d, s, i = 0.75, v) => small('tank', d, s, 0.27, 0.58, i, v), box = (d, s, i = 0.75) => small('case', d, s, 0.40, 0.98, i), sign = (d, s, v) => small('sign', d, s, 0.34, 1.05, 0.8, v);
    // 参道
    sign(58, 1, 0); box(88, -1); tank(118, 1); tank(119.1, 1, 1.25);
    // 提灯通り
    sign(212, 1, 1); stall(234, 1, 0); tank(243, -1); tank(243.8, -1, 1.3); tank(244.9, -1, 0.8); cart(268, -1, 0); box(277, 1); tank(279, 1, 1.2); stall(304, -1, 1); tank(314, 1); tank(315.2, 1, 1.4);
    // 盆踊りの広場。まんなかに、やぐら
    this.add('yagura', PLAZA.d, PLAZA.lat, 2.35, { h: 9, mid: 1 }); tank(394, -1); box(396, 1); cart(416, 1, 1); tank(438, 1, 1.0); tank(439, 1, 1.7); box(462, -1, 1.0); sign(476, 1, 2);
    // 二つめの通り。かたづけが進んでいて、物が多い
    tank(490, -1); tank(490.9, -1, 1.35); stall(499, 1, 2); box(515, -1); tank(522, 1); tank(522.8, 1, 1.4); tank(523.9, 1, 0.9); stall(531, -1, 3); cart(552, 1, 2); tank(559, -1); sign(566, -1, 3);
    // 海岸通り
    box(630, 1, 1.0); tank(632, 1, 0.9); cart(655, 1, 3); tank(664, -1); tank(665.1, -1, 1.35); sign(684, 1, 4);
    // 桟橋の上は、釣り人の道具だけ
    for (const [d, s] of [[716, 1], [738, -1]]) this.add('cooler', d, s * (this.hw(d) - 0.55), 0.30, { h: 0.5, v: s > 0 ? 0 : 1, side: s, rot: 0.2 * s });
    for (const s of [-1, 1]) this.add('torii', FINISH, s * 5.2, 0.50, { h: 12, mid: 1 });
    this.solid = this.objects.sort((a, b) => a.d - b.d);
    GATES.forEach(([d, lat], i) => { const kk = KICKERS.find((k) => k.d === d), half = kk ? 3.7 : 3.0, t = this.th(d), c = Math.cos(t), g = { i, d, off: lat / c, lat, half: half / c, x: this.cx(d) + lat / c, z: -d, color: i & 1, poles: [] }; for (const s of [-1, 1]) { const x = g.x + s * half * c, z = -(d - s * half * Math.sin(t)); g.poles.push({ x, z, y: this.height(x, z) }); } this.gates.push(g); });
  }
  line(d) { const g = this.gates; let a = { d: 0, lat: 0 }, b = g[0]; for (let i = 0; i < g.length; i++) if (g[i].d < d) { a = g[i]; b = g[i + 1] || { d: 880, lat: 0 }; } return this.cx(d) + lerp(a.lat, b.lat, smooth(0, 1, clamp((d - a.d) / (b.d - a.d), 0, 1))) / Math.cos(this.th(d)); }
}
