// 街の形をためこむ袋。部品ごとの座標系（x = 前から見て右、y = 上、z = 手前）で書くと、世界の座標へ直して1つの形にまとめる
import * as THREE from 'three';
import { noise2 } from '../../noise.js';

export const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
// 素材の番号（mat.js の塗り分けと合わせる）
export const ID = { plain: 0, brick: 1, stucco: 2, board: 3, stone: 4, tile: 5, glass: 6, shop: 7, iron: 8, wood: 9, sign: 10, louvre: 11, far: 12, lamp: 13, snow: 14, stripe: 15, leaf: 16, clock: 17 };
export const M = (id, hex = 0xffffff, r = 0, e = 0, snow = 1) => ({ id, c: rgb(hex), r: r * 255 | 0, e: e * 255 | 0, s: snow * 255 | 0 });
export const SNOW = M(ID.snow, 0xf2f6ff);

export class Mesher {
  constructor() { this.n = 0; this.room = 0; this.idx = this.main = []; this.fine = []; this.grow(4096); this.f = { x: 0, y: 0, z: 0, tx: 1, tz: 0, nx: 0, nz: 1, g: 0 }; }
  grow(c) { const g = (T, k, o) => { const a = new T(c * k); if (o) a.set(o); return a; }; this.P = g(Float32Array, 3, this.P); this.N = g(Int8Array, 4, this.N); this.UV = g(Float32Array, 2, this.UV); this.C = g(Uint8Array, 4, this.C); this.A = g(Uint8Array, 4, this.A); this.G = g(Float32Array, 1, this.G); this.room = c; }
  // こまかい飾り（遠くでは描かない）
  detail(on) { this.idx = on ? this.fine : this.main; }
  // 座標系: 原点、x 軸の向き（世界の水平方向）、足もとの地面の高さ
  frame(x, y, z, tx, tz, g = y) { return (this.f = { x, y, z, tx, tz, nx: -tz, nz: tx, g }); }
  sub(x, y, z, a, fn) { const f = this.f, c = Math.cos(a), s = Math.sin(a); this.f = { x: f.x + x * f.tx + z * f.nx, y: f.y + y, z: f.z + x * f.tz + z * f.nz, tx: c * f.tx + s * f.nx, tz: c * f.tz + s * f.nz, nx: -s * f.tx + c * f.nx, nz: -s * f.tz + c * f.nz, g: f.g }; fn(this); this.f = f; }
  world(x, y, z) { const f = this.f; return [f.x + x * f.tx + z * f.nx, f.y + y, f.z + x * f.tz + z * f.nz]; }
  v(p, nx, ny, nz, u, w, m) {
    const f = this.f, i = this.n++; if (i >= this.room) this.grow(this.room * 2); const a = i * 3, b = i * 4;
    this.P[a] = f.x + p[0] * f.tx + p[2] * f.nx; this.P[a + 1] = f.y + p[1]; this.P[a + 2] = f.z + p[0] * f.tz + p[2] * f.nz;
    this.N[b] = (nx * f.tx + nz * f.nx) * 127; this.N[b + 1] = ny * 127; this.N[b + 2] = (nx * f.tz + nz * f.nz) * 127;
    this.UV[i * 2] = u; this.UV[i * 2 + 1] = w; this.C[b] = m.c[0]; this.C[b + 1] = m.c[1]; this.C[b + 2] = m.c[2]; this.C[b + 3] = m.s; this.A[b] = m.id; this.A[b + 1] = m.r; this.A[b + 2] = m.e; this.A[b + 3] = m.k || 0; this.G[i] = f.g; return i;
  }
  // 四角（外から見て左回り）。uv は壁なら [横, 高さ]（m）
  q(a, b, c, d, m, uv) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) { const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; nx = uy * wz - uz * wy; ny = uz * wx - ux * wz; nz = ux * wy - uy * wx; l = Math.hypot(nx, ny, nz) || 1; } nx /= l; ny /= l; nz /= l;
    const wall = Math.abs(ny) < 0.6, h = Math.hypot(nx, nz) || 1, U = (p) => (wall ? (p[0] * nz - p[2] * nx) / h : p[0]), W = (p) => (wall ? p[1] : Math.hypot(p[2], p[1]) * (p[2] < 0 ? -1 : 1));
    const k = [a, b, c, d].map((p, i) => this.v(p, nx, ny, nz, uv ? uv[i][0] : U(p), uv ? uv[i][1] : W(p), m)); this.idx.push(k[0], k[1], k[2], k[0], k[2], k[3]);
  }
  tri(a, b, c, m) { this.q(a, b, c, c, m); }
  poly(P, m) { for (let i = 1; i < P.length - 1; i++) this.tri(P[0], P[i], P[i + 1], m); }
  // 箱。faces: f 前 b 後 l 左 r 右 t 上 u 下
  box(x0, x1, y0, y1, z0, z1, m, faces = 'flrt') {
    for (const f of faces) {
      if (f === 'f') this.q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], m); else if (f === 'b') this.q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], m);
      else if (f === 'l') this.q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], m); else if (f === 'r') this.q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], m);
      else if (f === 't') this.q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], m); else this.q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], m);
    }
  }
  // 四角い輪を下から積む。[x0,x1,z0,z1,y]。屋根・煙突・雪の帽子に
  loft(R, m, top = true, bottom = false) {
    const p = (r) => [[r[0], r[4], r[3]], [r[1], r[4], r[3]], [r[1], r[4], r[2]], [r[0], r[4], r[2]]];
    for (let i = 0; i < R.length - 1; i++) { const a = p(R[i]), b = p(R[i + 1]); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; if (Math.hypot(a[k][0] - a[j][0], a[k][2] - a[j][2]) < 1e-4) continue; const n = Math.hypot(b[k][0] - b[j][0], b[k][2] - b[j][2]) < 1e-4; n ? this.tri(a[k], a[j], b[j], m) : this.q(a[k], a[j], b[j], b[k], m); } }
    if (top) { const a = p(R[R.length - 1]); if (R[R.length - 1][1] - R[R.length - 1][0] > 1e-3 && R[R.length - 1][3] - R[R.length - 1][2] > 1e-3) this.q(...a, m); } if (bottom) { const a = p(R[0]); this.q(a[3], a[2], a[1], a[0], m); }
  }
  // 角の丸い雪の帽子
  cap(x0, x1, z0, z1, y, h, o = 0.03) { const e = Math.min(h * 0.9, (x1 - x0) * 0.3, (z1 - z0) * 0.3); this.loft([[x0 - o * 0.4, x1 + o * 0.4, z0 - o * 0.4, z1 + o * 0.4, y - 0.005], [x0 - o, x1 + o, z0 - o, z1 + o, y + h * 0.35], [x0 + e * 0.25, x1 - e * 0.25, z0 + e * 0.25, z1 - e * 0.25, y + h * 0.8], [x0 + e, x1 - e, z0 + e, z1 - e, y + h]], SNOW); }
  // 回転体。R = [[半径, 高さ], ...] 下から
  lathe(x, z, R, n, m, top = false, a0 = 0, seg = 1) {
    const base = [], N = [];
    for (let i = 0; i < R.length; i++) { const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; N.push([dy / l, -dr / l]); }
    for (let i = 0; i < R.length; i++) { base.push(this.n); for (let k = 0; k <= n; k++) { const t = a0 + k / n * Math.PI * 2 * seg, c = Math.cos(t), s = Math.sin(t); this.v([x + c * R[i][0], R[i][1], z - s * R[i][0]], c * N[i][0], N[i][1], -s * N[i][0], t * R[i][0], R[i][1], m); } }
    for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { const a = base[i] + k, b = base[i + 1] + k; this.idx.push(a, a + 1, b + 1, a, b + 1, b); }
    if (top) { const r = R[R.length - 1], c = this.v([x, r[1], z], 0, 1, 0, 0, 0, m), s = this.n; for (let k = 0; k <= n; k++) { const t = a0 + k / n * Math.PI * 2; this.v([x + Math.cos(t) * r[0], r[1], z - Math.sin(t) * r[0]], 0, 1, 0, 0, 0, m); } for (let k = 0; k < n; k++) this.idx.push(c, s + k, s + k + 1); }
  }
  // 角柱（面が平らな塔）
  prism(x, z, R, n, m, a0 = 0) { for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { const a = a0 + k / n * 6.28319, b = a0 + (k + 1) / n * 6.28319, p = (r, t) => [x + Math.cos(t) * r[0], r[1], z - Math.sin(t) * r[0]]; R[i + 1][0] < 1e-3 ? this.tri(p(R[i], a), p(R[i], b), p(R[i + 1], b), m) : this.q(p(R[i], a), p(R[i], b), p(R[i + 1], b), p(R[i + 1], a), m); } }
  // 棒（2点を結ぶ細い角棒）
  bar(a, b, r, m, n = 4) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, k = d.map((v) => v / l), u = Math.abs(k[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; let s = [k[1] * u[2] - k[2] * u[1], k[2] * u[0] - k[0] * u[2], k[0] * u[1] - k[1] * u[0]]; const sl = Math.hypot(...s) || 1; s = s.map((v) => v / sl); const t = [k[1] * s[2] - k[2] * s[1], k[2] * s[0] - k[0] * s[2], k[0] * s[1] - k[1] * s[0]];
    const [r0, r1] = Array.isArray(r) ? r : [r, r], b0 = this.n; for (const [p, q, w] of [[a, r0, 0], [b, r1, l]]) for (let i = 0; i <= n; i++) { const g = i / n * 6.28319, c = Math.cos(g), e = Math.sin(g), nn = [0, 1, 2].map((j) => s[j] * c + t[j] * e); this.v([0, 1, 2].map((j) => p[j] + nn[j] * q), ...nn, i / n, w, m); }
    for (let i = 0; i < n; i++) { const p = b0 + i, q = p + n + 1; this.idx.push(p, p + 1, q + 1, p, q + 1, q); }
  }
  // 閉じた輪切りを前から順につないだ、なめらかな塊（車など）。S[i] = [[x,y,z]...]
  skin(S, m, ends = true) {
    const n = S[0].length, b0 = this.n, V = (i, k) => S[i][(k + n) % n];
    for (let i = 0; i < S.length; i++) for (let k = 0; k <= n; k++) { const a = V(i, k + 1), b = V(i, k - 1), c = S[Math.min(S.length - 1, i + 1)][k % n], d = S[Math.max(0, i - 1)][k % n], u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], w = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; const x = u[1] * w[2] - u[2] * w[1], y = u[2] * w[0] - u[0] * w[2], z = u[0] * w[1] - u[1] * w[0], l = Math.hypot(x, y, z) || 1, p = V(i, k); this.v(p, x / l, y / l, z / l, p[0], p[1], typeof m === 'function' ? m(i, k % n) : m); }
    for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < n; k++) { const a = b0 + i * (n + 1) + k, b = a + n + 1; this.idx.push(a, a + 1, b + 1, a, b + 1, b); }
    if (ends) { const mm = typeof m === 'function' ? m(0, 0) : m; this.poly([...S[0]].reverse(), mm); this.poly(S[S.length - 1], mm); }
  }
  // ふちの波打つ雪の屋根。棟は x 方向、[z, y] の断面を x0..x1 に引きのばす
  snowRoof(prof, x0, x1, seed = 0, amp = 0.06) {
    const nx = Math.max(2, Math.round((x1 - x0) / 0.9)), k = prof.length, b0 = this.n; const nn = prof.map((p, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(k - 1, i + 1)], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1; return [-dz === 0 && dy === 0 ? 1 : -dz / l, dy / l]; });
    for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx; for (let j = 0; j < k; j++) { const e = 1 - Math.min(1, Math.min(j, k - 1 - j) / 2.2), w = noise2(x * 0.8 + seed, j < k / 2 ? 1.5 : 7.5, 5) * amp * e, u = noise2(x * 0.4 + seed, j * 0.6, 8) * amp * 0.6; this.v([x, prof[j][1] + u + w * 0.4, prof[j][0] + (j < k / 2 ? w : -w) * 1.8], 0, nn[j][0], nn[j][1], x, prof[j][0], SNOW); } }
    for (let i = 0; i < nx; i++) for (let j = 0; j < k - 1; j++) { const a = b0 + i * k + j, b = a + k; this.idx.push(a, b, b + 1, a, b + 1, a + 1); }
    for (const [x, r] of [[x0, 1], [x1, 0]]) { const P = prof.map(([z, y]) => [x, y, z]); this.poly(r ? P.reverse() : P, SNOW); }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, n * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.UV.slice(0, n * 2), 2)); g.setAttribute('aCol', new THREE.BufferAttribute(this.C.slice(0, n * 4), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(this.A.slice(0, n * 4), 4)); g.setAttribute('aG', new THREE.BufferAttribute(this.G.slice(0, n), 1));
    const M = this.main.length, F = this.fine.length, ix = n > 65535 ? new Uint32Array(M + F) : new Uint16Array(M + F); ix.set(this.main); ix.set(this.fine, M); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.userData.main = M; g.computeBoundingSphere(); return g;
  }
}
