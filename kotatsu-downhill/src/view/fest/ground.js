// 地面: 参道の土と敷石、石段、石だたみの通り、桟橋の板、道の外の草地、堤防の下の砂浜
import * as THREE from 'three';
import { groundMaterial } from './mat.js';
import { STAIR, BRIDGE, PIER } from '../../sim/fest.js';
import { lerp, clamp, smooth, noise2 } from '../../noise.js';

class Strip { // 行ごとに点を並べた帯
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.i = []; }
  v(p, n, c, k) { this.p.push(...p); this.n.push(...n); this.c.push(...c); this.k.push(...k); return this.p.length / 3 - 1; }
  row(r, W, flip) { for (let k = 0; k < W - 1; k++) { const a = (r - 1) * W + k, b = a + 1, q = a + W, w = q + 1; flip ? this.i.push(a, q, b, b, q, w) : this.i.push(a, b, q, b, w, q); } }
  build() { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['aCo', this.c, 4], ['aK', this.k, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
// 土・草・砂。道からの離れと、道のりで決める
export const kinds = (c, d, lat) => {
  const a = Math.abs(lat), h = c.hw(d), f = c.face(d), o = a - h, sh = 1 - smooth(196, 212, d), up = 1 - smooth(136, 150, d), pz = smooth(388, 398, d) * (1 - smooth(462, 474, d)), br = smooth(322, 330, d) * (1 - smooth(366, 378, d)), sea = smooth(566, 576, d) * (1 - smooth(612, 626, d));
  let dirt = Math.max(up * smooth(1.6, 2.1, a) * 0.95, pz * (0.88 - 0.3 * smooth(6, 11, a)), 0.62 * smooth(0.6, 2.2, o) * (1 - up)), grass = Math.max(smooth(f - h + 0.2, f - h + 2.2, o), up * smooth(0.2, 1.8, o), sh * smooth(0.4, 1.4, o), br * smooth(0.5, 1.2, o), sea * smooth(0.2, 1.0, o)); void grass;
  return [dirt, clamp(grass, 0, 1), smooth(676, 688, d) * smooth(0.3, 2, o) * 0.55, 0];
};
export function buildGround(c) {
  const G = new THREE.Group(), mat = groundMaterial('ground'), add = (s) => { const m = new THREE.Mesh(s.build(), mat); m.receiveShadow = true; G.add(m); return m; };
  const NN = (d, off, f, e = 0.35) => { const x = c.cx(d) + off, H = (dd, xx) => f(dd, xx - c.cx(dd)), nx = H(d, x - e) - H(d, x + e), nz = H(d + e, x) - H(d - e, x), l = 1 / Math.hypot(nx, 2 * e, nz); return [nx * l, 2 * e * l, nz * l]; }, shape = (d, off) => c.shape(d, off), land = (d, off) => c.land(d, off);
  const DZ = c.DZ, first = c.D0, last = 691, step = 128, deck = (q) => q > BRIDGE.d0 && q < 340.02;
  // 道
  for (let r0 = 0; first + r0 * DZ < last; r0 += step) {
    const s = new Strip(); let W = 0; for (let r = 0; r <= step; r++) {
      const d = Math.min(last, first + (r0 + r) * DZ), t = Math.cos(c.th(d)), h = c.hw(d), f = c.face(d), L = [-f - 2.6, -f - 1.2, -f, -(h + f) / 2, -h - 0.62, -h - 0.44, -h - 0.28, -h, ...[-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75].map((k) => k * h), h, h + 0.28, h + 0.44, h + 0.62, (h + f) / 2, f, f + 1.2, f + 2.6]; W = L.length;
      for (const lat of L) { const off = lat / t, x = c.cx(d) + off, q = c.proj(d, off), a = Math.abs(lat), st = q > STAIR.d0 + 0.1 && q < STAIR.d1 - 0.1 && a < h + 0.3, dk = deck(q) && a < h + 0.7; let y = c.shape(d, off); if (st) y -= 0.40; if (dk) y -= 0.5; s.v([x, y, -d], NN(d, off, shape), [lat, c.arc(d) + off * Math.sin(c.th(d)), h, Math.max(0, y - c.sea)], kinds(c, d, lat)); }
      if (r) s.row(r, W); if (d >= last) break;
    } add(s);
  }
  // 石段: 段鼻をつないだ面が、物理の坂と同じ高さ
  { const s = new Strip(), T = STAIR.run, n = Math.round((STAIR.d1 - STAIR.d0) / T), SN = 8; for (let i = 0; i < n; i++) {
    const d0 = STAIR.d0 + i * T, d1 = d0 + T, w = c.hw(d0) + 0.25, line = (d) => { const a = c.perp(d, -w), b = c.perp(d, w); return [[a[0], a[2]], [b[0], b[2]]]; }, A = line(d0), B = line(d1), y0 = c.shape(d0, 0) + 0.012, y1 = c.shape(d1, 0) + 0.012, t = c.th(d0);
    const row = (P, y, S, nn) => { const o = []; for (let k = 0; k <= SN; k++) { const f = k / SN; o.push(s.v([lerp(P[0][0], P[1][0], f), y, lerp(P[0][1], P[1][1], f)], nn, [lerp(-w, w, f), S, 9, 5], [0, 0, 0, 1])); } return o; }, quad = (a, b) => { for (let k = 0; k < SN; k++) s.i.push(a[k], a[k + 1], b[k], a[k + 1], b[k + 1], b[k]); }, fr = [Math.sin(t), 0, -Math.cos(t)], up = [0, 1, 0];
    quad(row(A, y0, d0, fr), row(A, y1, d0, fr)); quad(row(A, y1, d0, up), row(B, y1, d1, up)); } add(s); }
  // 桟橋と、太鼓橋の手前がわの板
  { const s = new Strip(), pl = (d0, d1, ex, dz) => { const b = s.p.length / 3, n = Math.round((d1 - d0) / dz), L = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]; for (let i = 0; i <= n; i++) { const d = lerp(d0, d1, i / n), w = c.hw(d) + ex; for (const k of L) { const p = c.perp(d, k * w), off = clamp(k * w, -c.hw(d) - 0.2, c.hw(d) + 0.2), y = c.shape(d, off) + 0.012, N = NN(d, off, shape); s.v([p[0], y, p[2]], [0, N[1], N[2]].map((v) => v / Math.hypot(N[1], N[2])), [k * w, c.arc(d), 99, -1], [0, 0, 0, 0]); } if (i) for (let k = 0; k < 8; k++) { const a = b + (i - 1) * 9 + k; s.i.push(a, a + 1, a + 9, a + 1, a + 10, a + 9); } } }; pl(PIER.d0 - 2.2, PIER.d1, 0.9, 0.6); pl(BRIDGE.d0, 340, 0.55, 0.5); add(s); }
  // 道の外の草地。岸でとまる
  const X0 = [0, 1.2, 3, 5.5, 9, 14, 21, 30, 42, 58, 80, 110, 150, 210, 300, 420]; for (const sd of [-1, 1]) { let ds = []; for (let d = -90; d <= 900; d += (d > 326 && d < 358 ? 1.5 : 4.5)) ds.push(d); for (let i0 = 0; i0 < ds.length - 1; i0 += 32) { const s = new Strip(); let r = 0; for (let i = i0; i <= Math.min(ds.length - 1, i0 + 32); i++, r++) for (const [k, q] of X0.entries()) {
    let d = ds[i]; const base = (dd) => sd * ((c.face(Math.min(dd, 690)) + 1.9) / Math.cos(c.th(dd)) + q), x = c.cx(Math.min(d, 690)) + base(Math.min(d, 690)), cl = c.coast(x) - 1.55; d = Math.min(d, cl); const off = x - c.cx(d), y = land(d, off) - (k ? 0 : 0.10); s.v([x, y, -d], NN(d, off, (dd, o) => land(Math.min(dd, c.coast(c.cx(dd) + o) - 1.55), o), 1.2), [off, d, 0, y - c.sea], [0.25 * (1 - smooth(0, 3, q)), 1, 0, 0]); if (!k && r) s.row(r, X0.length, sd < 0); } add(s); } }
  for (const m of G.children) if (m.geometry.index.count === 0) m.visible = false;
  // 砂浜
  { const xs = []; for (let e = 0; e < 420; e += e < 40 ? 2.2 : e < 120 ? 5 : 14) xs.push(e); const X = [...xs.slice(1).reverse().map((v) => -v), ...xs], Q = [0.35, 1.5, 3, 5, 8, 12, 17, 23, 30, 38, 48, 62, 80, 110], s = new Strip(); X.forEach((e, i) => { const x = c.px + e; for (const q of Q) { const d = c.coast(x) + q, off = x - c.cx(d), y = land(d, off); s.v([x, y, -d], NN(d, off, land, 0.8), [e, d, 0, y - c.sea], [0, 0.0, 1, 0]); } if (i) s.row(i, Q.length, true); }); const m = add(s); m.name = 'beach'; }
  G.material = mat; void noise2; return G;
}
