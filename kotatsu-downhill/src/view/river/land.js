// 川の形: 岸の地面、水と氷の面、谷の影の地図、崖をおおう氷瀑とつらら
import * as THREE from 'three';
import { RSUN } from '../common.js';
import { dataTex } from '../textures.js';
import { FALLS, RAPIDS, PANCAKE, IU, IW } from '../../sim/river.js';
import { clamp, lerp, smooth, noise2, rng } from '../../noise.js';

const v3a = (n) => new Float32Array(n);
// 岸の地面。川のまんなかの、水にかくれる所は描かない
export function buildLand(c, mat) {
  const { ROWS, COLS, offs: O, D0, DZ } = c, n = ROWS * COLS, P = v3a(n * 3), N = v3a(n * 3), C = v3a(n * 4), G = new THREE.Group(), bed = c.bed, half = c.half;
  for (let r = 0; r < ROWS; r++) { const d = D0 + r * DZ, cx = c.cxA[r], cs = Math.cos(c.tA[r]), W = c.W[r], ra = Math.max(0, r - 1), rb = Math.min(ROWS - 1, r + 1);
    for (let q = 0; q < COLS; q++) { const i = r * COLS + q, x = cx + O[q], a = Math.max(0, q - 1), b = Math.min(COLS - 1, q + 1), hx = (bed[r * COLS + b] - bed[r * COLS + a]) / (O[b] - O[a]);
      const sh = (c.cxA[rb] - c.cxA[ra]) / ((rb - ra) * DZ), hd = (bed[rb * COLS + q] - bed[ra * COLS + q]) / ((rb - ra) * DZ) - hx * sh, l = 1 / Math.hypot(hx, 1, hd);   // 列は川に合わせて斜めに並ぶので、そのぶんを引く
      P.set([x, bed[i], -d], i * 3); N.set([-hx * l, l, hd * l], i * 3); C.set([Math.abs(O[q] * cs) - c.hA[r], c.SA[r], bed[i] - W, q < half ? -1 : 1], i * 4); } }
  const at = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3), aCo: new THREE.BufferAttribute(C, 4) }, hid = (r, q) => Math.abs(O[q] * Math.cos(c.tA[r])) < c.hA[r] - 1.6, step = 64;
  for (let r0 = 0; r0 < ROWS - 1; r0 += step) { const r1 = Math.min(ROWS - 1, r0 + step); let lo = 1e9, hi = -1e9; for (let i = r0 * COLS; i < (r1 + 1) * COLS; i++) { lo = Math.min(lo, bed[i]); hi = Math.max(hi, bed[i]); }
    const mk = (s, k) => { const I = []; for (let r = r0; r < r1; r += s) { const e = Math.min(r + s, r1); for (let q = 0; q < COLS - 1; q++) { if (hid(r, q) && hid(r, q + 1) && hid(e, q) && hid(e, q + 1)) continue; const a = r * COLS + q, b = a + 1, f = e * COLS + q, g = f + 1; I.push(a, b, f, b, g, f); } } return new THREE.BufferAttribute(new Uint32Array(I), 1); };
    const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); const hiI = mk(1), loI = mk(2); g.setIndex(hiI); const zc = -(D0 + (r0 + r1) / 2 * DZ); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (lo + hi) / 2, zc), Math.hypot(345, (hi - lo) / 2, step * DZ / 2)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData = { z: zc, hi: hiI, lo: loI }; G.add(m); }
  G.lod = (z, back) => { for (const m of G.children) { const u = m.userData, i = Math.abs(u.z - z) > 110 ? u.lo : u.hi; if (m.geometry.index !== i) m.geometry.setIndex(i); m.visible = back || u.z < z + 60; } }; return G;
}
// 水と氷の面
const NU = 36, UM = 1.10;
export function buildSurface(c, mat) {
  const { ROWS, D0, DZ } = c, W = NU + 1, n = ROWS * W, P = v3a(n * 3), N = v3a(n * 3), C = v3a(n * 4), R = v3a(n * 4), G = new THREE.Group(), step = 64;
  for (let r = 0; r < ROWS; r++) { const d = D0 + r * DZ, th = c.tA[r], hw = c.hA[r], wd = hw / Math.cos(th), g = (c.water(d + 0.4) - c.water(d - 0.4)) / 0.8, l = 1 / Math.hypot(1, g), rp = c.rapid(d), sp = 1.1 + 14 * clamp(-g, 0, 0.5);
    for (let k = 0; k <= NU; k++) { const i = r * W + k, u = (k / NU * 2 - 1) * UM; P.set([c.cxA[r] + u * wd, c.W[r], -d], i * 3); N.set([0, l, g * l], i * 3); C.set([u * hw, c.SA[r], hw, th], i * 4); R.set([rp, u, sp, 0], i * 4); } }
  const at = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3), aCo: new THREE.BufferAttribute(C, 4), aR: new THREE.BufferAttribute(R, 4) };
  for (let r0 = 0; r0 < ROWS - 1; r0 += step) { const r1 = Math.min(ROWS - 1, r0 + step), I = []; for (let r = r0; r < r1; r++) for (let k = 0; k < NU; k++) { const a = r * W + k, b = a + 1, f = a + W, g = f + 1; I.push(a, b, f, b, g, f); }
    const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(I); const m0 = (r0 + r1) / 2 | 0, y = (c.W[r0] + c.W[r1]) / 2; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.cxA[m0], y, -(D0 + m0 * DZ)), Math.hypot(step * DZ / 2 + 2, Math.abs(c.W[r0] - c.W[r1]) / 2 + 1, Math.max(c.hA[r0], c.hA[r1]) * 1.4 + 14)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; G.add(m); }
  return G;
}
// 川の地図 2 枚。1: 氷・泡・深さ / 2: 左岸の高さ・蓮葉氷・右岸の高さ（映りこみに使う）
export function riverMaps(c, rocks) {
  const w = 64, h = 1755, A = new Uint8Array(w * h * 4), B = new Uint8Array(w * h * 4), DD = 1170 / h, foam = new Float32Array(w * h), g = c.ice, BH = (d, s) => { let m = 0; const k = Math.cos(c.th(d)); for (const o of [4, 9, 15]) m = Math.max(m, (c.sample(c.bed, d, s * (c.hw(d) + o) / k) - c.water(d) + (o > 6 ? 6.5 : 0)) * (o === 15 ? 0.62 : 1)); return m; };
  for (let j = 0; j < h; j++) { const d = c.D0 + (j + 0.5) * DD, hw = c.hw(d), rp = c.rapid(d), S = c.arc(d), HL = BH(d, -1), HR = BH(d, 1); let fall = 0; for (const f of FALLS) fall = Math.max(fall, smooth(f.d0 + 0.6, f.d0 + 2.4, d) * lerp(1, 0.55, smooth(f.d0 + 8, f.d1 - 6, d)) * (1 - smooth(f.d1 - 2, f.d1 + 20, d))); let pk = 0; for (const [a, b] of PANCAKE) pk = Math.max(pk, smooth(a - 3, a + 5, d) * (1 - smooth(b - 5, b + 3, d)));
    for (let i = 0; i < w; i++) { const u = ((i + 0.5) / w * 2 - 1) * IU, lat = u * hw, k = (j * w + i) * 4, fi = clamp((u / IU + 1) / 2 * IW - 0.5, 0, IW - 1.001), fj = clamp(d - c.D0, 0, c.iceH - 1.001), a = fi | 0, b = fj | 0, q = b * IW + a, x = fi - a, y = fj - b, ed = hw - Math.abs(lat);
      A[k] = lerp(lerp(g[q], g[q + 1], x), lerp(g[q + IW], g[q + IW + 1], x), y);
      const st = 0.5 + 0.5 * noise2(lat * 0.55, S * 0.045, 41), s2 = 0.5 + 0.5 * noise2(lat * 0.35 + 9, S * 0.10, 42); foam[j * w + i] = Math.max(fall * lerp(0.62, 1, st), rp * 0.62 * s2 * (0.5 + 0.7 * st), 0.30 * (1 - smooth(0, 0.9, ed)), 0.05 + 0.20 * smooth(0.62, 0.9, s2));
      A[k + 2] = 255 * clamp(smooth(0, 3.4, ed) * (1 - 0.55 * rp) * (0.78 + 0.35 * noise2(lat * 0.25, S * 0.05, 43)), 0, 1); A[k + 3] = 255; B[k] = clamp(HL / 40, 0, 1) * 255; B[k + 1] = 255 * pk * clamp(0.85 + 0.6 * noise2(lat * 0.3, S * 0.12, 44), 0, 1); B[k + 3] = clamp(HR / 40, 0, 1) * 255; } }
  for (const o of rocks) { const hw = c.hw(o.d), r = o.r; for (let j = Math.max(0, ((o.d - 3 - c.D0) / DD) | 0), e = Math.min(h - 1, ((o.d + 14 - c.D0) / DD) | 0); j <= e; j++) { const dl = c.D0 + (j + 0.5) * DD - o.d; for (let i = 0; i < w; i++) { const lt = ((i + 0.5) / w * 2 - 1) * IU * hw - o.lat, R = Math.hypot(lt, dl), ring = Math.exp(-(((R - r * 1.10) / 0.42) ** 2)) * (dl < 0 ? 1 : 0.7), tl = dl > 0 ? Math.exp(-dl / 6.5) * Math.exp(-(((Math.abs(lt) - r * 0.75 - dl * 0.11) / (0.30 + dl * 0.055)) ** 2)) : 0, sh = dl > 0 ? Math.exp(-dl / 2.2) * Math.exp(-((lt / (r * 0.8)) ** 2)) * 0.8 : 0; const q = j * w + i; foam[q] = Math.max(foam[q], ring * 0.85, tl * 0.88, sh); } } }
  for (let q = 0; q < w * h; q++) A[q * 4 + 1] = clamp(foam[q], 0, 1) * 255; const o = { repeat: false, aniso: 4 }; return [dataTex(A, w, h, o), dataTex(B, w, h, o)];
}
// 谷そのものの影: 地面から日の向きへたどって、崖や山にさえぎられるか
export class Shade {
  constructor(c, rect) {
    const w = (this.w = 160), h = (this.h = 780), px = new Uint8Array(w * h * 4), sl = Math.hypot(RSUN.x, RSUN.z), ux = RSUN.x / sl, uz = RSUN.z / sl, tn = RSUN.y / sl, H = (x, d) => c.height(x, -d); this.rect = rect; const [x0, z0, rw, rh] = rect;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = x0 + (i + 0.5) / w * rw, d = (j + 0.5) / h * rh - z0, y = H(x, d) + 0.25; let v = 1; for (let t = 1.6; t < 120 && v > 0; t *= 1.30) { const D = d - uz * t; if (D > c.D1 - 2) break; v = Math.min(v, clamp((y + tn * t - H(x + ux * t, D)) / (0.35 + t * 0.05) + 0.5, 0, 1)); }
      let up = 0; for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4], [8, 0], [-8, 0]]) up += clamp((H(x + a, clamp(d + b, c.D0, c.D1 - 1)) - y) / (Math.abs(a + b) * 1.2), 0, 1); const k = (j * w + i) * 4; px[k] = v * 255; px[k + 1] = 255 * (1 - 0.62 * Math.min(1, up / 3)); px[k + 2] = px[k + 3] = 255; }
    this.px = px; this.tex = dataTex(px, w, h, { repeat: false }); this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter;
  }
  at(x, z) { const [x0, z0, rw, rh] = this.rect, a = clamp((x - x0) / rw * this.w - 0.5, 0, this.w - 1.001), b = clamp((z0 - z) / rh * this.h - 0.5, 0, this.h - 1.001), i = a | 0, j = b | 0, g = (u, v) => this.px[(v * this.w + u) * 4] / 255; return lerp(lerp(g(i, j), g(i + 1, j), a - i), lerp(g(i, j + 1), g(i + 1, j + 1), a - i), b - j); }
}
// 崖の面: 水面からの高さ h になる所の、岸からの離れ
export function face(c, d, side) { const hw = c.hw(d), k = Math.cos(c.th(d)), W = c.water(d), L = []; for (let o = -0.4; o < 16; o += 0.25) L.push(c.sample(c.bed, d, side * (hw + o) / k) - W); return { max: Math.max(...L), at: (h) => { for (let i = 1; i < L.length; i++) if (L[i] >= h) return -0.4 + 0.25 * (i - 1 + clamp((h - L[i - 1]) / (L[i] - L[i - 1] || 1), 0, 1)); return 16; } }; }
// 氷瀑: 崖をつたって凍った水。cover(s, h, H) が 0 より大きい所だけ、岩から盛り上がる
export function curtain(c, side, d0, d1, cover, seed = 0, ds = 0.36) {
  const nd = Math.round((d1 - d0) / ds), nh = 44, P = [], C = [], I = [];
  for (let j = 0; j <= nd; j++) { const d = d0 + (d1 - d0) * j / nd, S = c.arc(d), F = face(c, d, side), H = Math.min(F.max, 30), W = c.water(d), cx = c.cx(d), th = c.th(d), hw = c.hw(d);
    for (let i = 0; i <= nh; i++) { const t = i / nh, h = t * H, wob = 0.35 * noise2(h * 0.16, S * 0.12, seed + 1), cv = cover(S, h, H); const f1 = ((S + wob) / 1.25 + 0.4 * noise2(S * 0.3, 0.5, seed)) % 1, f2 = ((S + wob * 0.6) / 0.42 + 0.5 * noise2(S * 0.9, h * 0.05, seed + 3)) % 1, b1 = Math.sqrt(1 - (2 * Math.abs(f1) - 1) ** 2), b2 = Math.sqrt(1 - (2 * Math.abs(f2) - 1) ** 2);
      const T = cv * (0.30 + 0.62 * b1 + 0.20 * b2 + 0.9 * Math.pow(1 - t, 4) + 0.35 * noise2(S * 0.4, h * 0.3, seed + 5)) - 0.12, o = F.at(h) - T, lat = side * (hw + o); P.push(cx + lat * Math.cos(th), W + h + 0.02, -d + lat * Math.sin(th)); C.push(clamp(T / 1.7, 0, 1), t > 0.96 ? 0.6 : 0, 0); } }
  const w = nh + 1; for (let j = 0; j < nd; j++) for (let i = 0; i < nh; i++) { const a = j * w + i, b = a + 1, e = a + w, f = e + 1; if (Math.max(C[a * 3], C[b * 3], C[e * 3], C[f * 3]) < 0.01) continue; side > 0 ? I.push(a, b, e, b, f, e) : I.push(a, e, b, b, e, f); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aE', new THREE.BufferAttribute(v3a(P.length / 3), 1)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
export function icicleGeo(seed = 1) { const R = rng(seed), L = []; for (let i = 0; i <= 9; i++) { const t = i / 9; L.push(new THREE.Vector2(0.075 * Math.pow(1 - t, 0.85) * (1 + 0.16 * Math.sin(t * 24 + seed)) + 0.002, -t)); } const g = new THREE.LatheGeometry(L.reverse(), 7), n = g.attributes.position.count, C = v3a(n * 3); for (let i = 0; i < n; i++) C.set([0.1, 0, 0], i * 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aE', new THREE.BufferAttribute(v3a(n), 1)); g.deleteAttribute('uv'); return g; }
// つらら。L = [[x, y, z, 太さ, 長さ], …]
export function icicles(L, mat) { const m = new THREE.InstancedMesh(icicleGeo(3), mat, L.length), X = new THREE.Matrix4(); L.forEach((q, i) => { X.makeRotationY(i * 2.4).scale(new THREE.Vector3(q[3], q[4], q[3])).setPosition(q[0], q[1], q[2]); m.setMatrixAt(i, X); }); m.computeBoundingSphere(); return m; }
