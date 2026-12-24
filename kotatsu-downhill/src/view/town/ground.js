// 街の地面: 道（石だたみ・歩道）、小路、石段、家並みの外の雪
import * as THREE from 'three';
import { groundMaterial } from './mat.js';
import { outer } from './street.js';
import { STAIRS, TREAD, ALLEY } from '../../sim/town.js';
import { lerp, clamp } from '../../noise.js';

class Strip { // 行ごとに点を並べた帯
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  v(p, n, c) { this.p.push(...p); this.n.push(...n); this.c.push(...c); return this.p.length / 3 - 1; }
  build() { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['aCo', this.c, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
export function buildGround(c) {
  const G = new THREE.Group(), mat = groundMaterial('ground'), add = (s) => { const m = new THREE.Mesh(s.build(), mat); m.receiveShadow = true; G.add(m); return m; };
  const e = 0.35, N = (d, off, f) => { const x = c.cx(d) + off, H = (dd, xx) => f(dd, xx - c.cx(dd)); const nx = H(d, x - e) - H(d, x + e), nz = H(d + e, x) - H(d - e, x), l = 1 / Math.hypot(nx, 2 * e, nz); return [nx * l, 2 * e * l, nz * l]; };
  const inStair = (d, lane) => STAIRS.some((s) => s.lane === lane && d > s.d0 + 0.1 && d < s.d1 - 0.1), shape = (d, off) => c.shape(d, off);
  const DZ = c.DZ, first = c.D0, last = 829, step = 128;
  // 道: 縁石の所は点を寄せる
  for (let r0 = 0; first + r0 * DZ < last; r0 += step) {
    const s = new Strip(); let W = 0; for (let r = 0; r <= step; r++) {
      const d = Math.min(last, first + (r0 + r) * DZ), t = Math.cos(c.th(d)), h = c.hw(d), f = c.face(d), tn = Math.tan(c.th(d)); const L = [-f - 0.6, -f, -(h + f) / 2, -h - 0.62, -h - 0.46, -h - 0.22, -h, -h + 0.06, ...[-0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8].map((k) => k * h), h - 0.06, h, h + 0.22, h + 0.46, h + 0.62, (h + f) / 2, f, f + 0.6]; W = L.length; 
      for (const lat of L) { const off = lat / t, a = Math.abs(lat), x = c.cx(d) + off, st = a < h + 0.3 && inStair(c.proj(d, off), 0); let y = shape(d, off), n = N(d, off, shape), kind = 0; const rg = a >= h - 0.01 && a <= h + 0.63 ? [[0, 0], [0.22, 0.17], [0.46, 0.20], [0.62, 0.13]].reduce((b, q) => (Math.abs(a - h - q[0]) < 0.03 ? q[1] : b), 0) : 0; if (rg && d < 764) { const k = 1 - clamp((d - 752) / 12, 0, 1); y += Math.max(0, rg - (a > h + 0.4 ? 0.13 : 0)) * k; const sg = Math.sign(lat) * (a < h + 0.3 ? -0.55 : 0.12) * k; const l = Math.hypot(n[0] + sg, n[1], n[2]); n = [(n[0] + sg) / l, n[1] / l, n[2] / l]; }
        const ga = c.inAlley(d, x); if (ga > 0.02) { kind = ga > 0.6 ? 1 : 0; if (d > ALLEY.n0 - 6 && d < ALLEY.n1 + 6) y -= 0.35; } else if (d > ALLEY.n0 && d < ALLEY.n1 && Math.abs(x - c.ax) < ALLEY.w + 1.7) y -= 0.35; if (d > 764) kind = 3; if (st) y -= 0.45;
        s.v([x, y, -d], n, [lat, c.arc(d) + off * Math.sin(c.th(d)), h, kind === 3 ? 0.9 : kind]); }
      if (r) for (let k = 0; k < W - 1; k++) { const a = (r - 1) * W + k, b = a + 1, q = a + W, w = q + 1; s.i.push(a, b, q, b, w, q); }
      if (d >= last) break;
    } add(s);
  }
  // 小路
  { const s = new Strip(), L = [-3.6, -3.0, -2.2, -1.1, 0, 1.1, 2.2, 3.0, 3.6]; let r = 0; for (let d = ALLEY.n0 - 8; d <= ALLEY.n1 + 8.01; d += 0.5, r++) { const st = inStair(d, 1); for (const x of L) { const off = c.ax + x - c.cx(d); s.v([c.ax + x, c.shape(d, off) + 0.012 - (st ? 0.45 : 0), -d], N(d, off, shape), [x, d, 3.4, 1]); } if (r) for (let k = 0; k < L.length - 1; k++) { const a = (r - 1) * L.length + k, b = a + 1, q = a + L.length, w = q + 1; s.i.push(a, b, q, b, w, q); } } add(s); }
  // 石段: 段鼻をつないだ面が、物理の坂と同じ高さ
  for (const S of STAIRS) {
    const s = new Strip(), n = Math.round((S.d1 - S.d0) / TREAD); for (let i = 0; i < n; i++) {
      const d0 = S.d0 + i * TREAD, d1 = d0 + TREAD, line = (d) => { if (S.lane) return [[c.ax - 3.5, -d], [c.ax + 3.5, -d]]; const h = c.hw(d) + 0.22, a = c.perp(d, -h), b = c.perp(d, h); return [[a[0], a[2]], [b[0], b[2]]]; }, A = line(d0), B = line(d1), y0 = S.lane ? c.alleyH(d0) : c.shape(d0, 0) + 0.015, y1 = S.lane ? c.alleyH(d1) : c.shape(d1, 0) + 0.015; const t = S.lane ? 0 : c.th(d0), K = 1.2, w = S.lane ? 3.5 : c.hw(d0) + 0.22, hw = 9;
      // 踏み面は、次の段鼻（y1）の高さ。蹴上げはその手前の面
      const top = y1 + 0.0, SN = 8, row = (P, y, sS, nn) => { const o = []; for (let k = 0; k <= SN; k++) { const f = k / SN; o.push(s.v([lerp(P[0][0], P[1][0], f), y, lerp(P[0][1], P[1][1], f)], nn, [lerp(-w, w, f), sS, hw, K])); } return o; }; const quad = (a, b) => { for (let k = 0; k < SN; k++) s.i.push(a[k], a[k + 1], b[k], a[k + 1], b[k + 1], b[k]); };
      const a0 = S.lane ? d0 : c.arc(d0), a1 = S.lane ? d1 : c.arc(d1); const up = [0, 1, 0], fr = [Math.sin(t), 0, -Math.cos(t)]; quad(row(A, y0, a0, fr), row(A, top, a0 + 0.1, fr)); const e0 = 0.17 / TREAD, C1 = [0, 1].map((k) => [lerp(B[k][0], A[k][0], e0), lerp(B[k][1], A[k][1], e0)]); quad(row(A, top, 0.02, up), row(C1, top, 0.55, up)); quad(row(C1, top, 0.86, up), row(B, top, 0.98, up));   // 奥に雪、段鼻は石
    } add(s);
  }
  // 外の地面。粗い升目
  { const xs = [0, 5, 11, 18, 27, 38, 52, 70, 95, 130, 175, 235, 300]; for (const sd of [-1, 1]) for (let d0 = -60; d0 < 930; d0 += 165) { const s = new Strip(); let r = 0; const W = xs.length; for (let d = d0; d <= d0 + 165.01; d += 5, r++) { const t = Math.cos(c.th(d)); for (const q of xs) { const off = sd * ((c.face(d) + 0.4) / t + q), y = outer(c, d, off) - (q ? 0 : 0.05), h = (dd, o) => outer(c, dd, o), n = (() => { const E = 2, nx = h(d, off - E) - h(d, off + E), nz = h(d + E, off) - h(d - E, off), l = 1 / Math.hypot(nx, 2 * E, nz); return [nx * l, 2 * E * l, nz * l]; })(); let yy = y; if (sd < 0 && d > ALLEY.n0 - 8 && d < ALLEY.n1 + 8) { const x = c.cx(d) + off; if (Math.abs(x - c.ax) < 11) yy = Math.min(yy, c.alleyH(clamp(d, ALLEY.d0, ALLEY.d1)) - 0.12); } s.v([c.cx(d) + off, yy, -d], n, [off * t, d, 1, 2]); } if (r) for (let k = 0; k < W - 1; k++) { const a = (r - 1) * W + k, b = a + 1, q = a + W, w = q + 1; sd > 0 ? s.i.push(a, b, q, b, w, q) : s.i.push(a, q, b, b, q, w); } } add(s); } }
  G.material = mat; return G;
}
