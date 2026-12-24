// 洋館と商店。屋根の形・出窓・よろい戸・軒・煙突・玄関の段・壁の素材を組み合わせる。実在の建物はまねていない
import { M, ID, SNOW } from './mesher.js';
import { lerp, clamp } from '../../noise.js';

const pick = (R, a) => a[(R() * a.length) | 0];
// 検査用: 中へ入ってはいけない箱（建物・出窓・玄関の段）を覚えておく
export const solid = (L, m, x0, x1, y0, y1, z0, z1) => { if (L && L.boxes) { const { x, y, z, tx, tz, nx, nz } = m.f; L.boxes.push({ x, y, z, tx, tz, nx, nz, b: [x0, x1, y0, y1, z0, z1] }); } };
export const COL = {
  board: [0xe9e2cf, 0xb9cdbf, 0xc9b7a4, 0x9fb4c4, 0xd9c9a0, 0xcfa79a, 0x8fa89a], brick: [0x8e4a35, 0x7d3f30, 0x9a5b40, 0x6f3a30], stucco: [0xe6dcc6, 0xd8c3a0, 0xcbb9a8, 0xb8c0bd, 0xdab9a2], stone: [0x9a928c, 0xa89d8e, 0x86868c],
  trim: [0xf3eee0, 0xe9dfc8, 0x3b4a44, 0x4a2f24, 0xf0ead8], shut: [0x2f5a4c, 0x274a63, 0x7a2f28, 0x4d5a3a, 0x33404a], roof: [0x3d4550, 0x5a3832, 0x47423f, 0x34434a], door: [0x6b2a1e, 0x24463e, 0x2a3c57, 0x51321d], awn: [0x9a2f26, 0x2c5b4c, 0x2f4a72, 0xa86a24],
};
const IRON = M(ID.iron, 0x23262c), WOODD = M(ID.wood, 0x3a261a), STONE = M(ID.stone, 0x8e8780);
const glass = (w, h, r, lit, shop) => ({ id: shop ? ID.shop : ID.glass, c: [Math.min(255, w * 31.875 | 0), Math.min(255, h * 31.875 | 0), 0], r: r * 255 | 0, e: lit * 255 | 0, s: 0 });

// 窓。x は中心、y は下端。L があれば、もれる明かりを地面へ置く
export function win(m, R, x, y, w, h, z, o) {
  const T = o.trim, d = 0.085, b = o.b ?? 0.085, lit = o.lit ?? (R() < 0.76 ? 0.55 + 0.45 * R() : 0), r = R(), x0 = x - w / 2, x1 = x + w / 2, y1 = y + h; const ww = (w * 31.875 | 0) / 31.875, hh = (h * 31.875 | 0) / 31.875;
  m.q([x0, y, z + 0.012], [x1, y, z + 0.012], [x1, y1, z + 0.012], [x0, y1, z + 0.012], glass(w, h, r, lit, o.shop), [[0, 0], [ww, 0], [ww, hh], [0, hh]]);
  m.box(x0 - b, x0, y - b, y1 + b, z, z + d, T); m.box(x1, x1 + b, y - b, y1 + b, z, z + d, T); if (!o.arch) m.box(x0, x1, y1, y1 + b, z, z + d, T, 'fut');
  if (o.arch) { const n = 8, ry = o.arch; const g = glass(w, h, r, lit, o.shop), P = [[0, 0, 0]]; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; P.push([Math.cos(a), Math.sin(a)]); }
    for (let i = 1; i <= n; i++) { const [c, s] = P[i], [c2, s2] = P[i + 1]; m.q([x, y1, z + 0.012], [x + c * w / 2, y1 + s * ry, z + 0.012], [x + c2 * w / 2, y1 + s2 * ry, z + 0.012], [x, y1, z + 0.012], g, [[w / 2, h * 0.96], [w / 2 + c * w / 2, h * 0.96], [w / 2 + c2 * w / 2, h * 0.96], [w / 2, h * 0.96]]); const k = 1 + 2.6 * b / w, k2 = 1 + 2.2 * b / ry; m.q([x + c * w / 2, y1 + s * ry, z + d], [x + c * w / 2 * k, y1 + s * ry * k2, z + d], [x + c2 * w / 2 * k, y1 + s2 * ry * k2, z + d], [x + c2 * w / 2, y1 + s2 * ry, z + d], o.archM || T); m.q([x + c2 * w / 2 * k, y1 + s2 * ry * k2, z + d], [x + c * w / 2 * k, y1 + s * ry * k2, z + d], [x + c * w / 2 * k, y1 + s * ry * k2, z], [x + c2 * w / 2 * k, y1 + s2 * ry * k2, z], o.archM || T); } m.box(x0, x1, y1 - 0.02, y1 + 0.035, z, z + 0.05, T, 'fut'); }
  const D0 = m.idx === m.fine; m.detail(true); const nv = o.nv ?? (w > 1.5 ? 3 : w > 0.75 ? 2 : 1), nh = o.nh ?? Math.max(1, Math.round(h / 0.62)), t = 0.018;
  for (let i = 1; i < nv; i++) { const q = x0 + w * i / nv; m.box(q - t, q + t, y, y1, z, z + 0.045, T, 'flr'); } for (let i = 1; i < nh; i++) { const q = y + h * i / nh; m.box(x0, x1, q - t, q + t, z, z + 0.04, T, 'fut'); }
  if (!o.nosill) { m.box(x0 - b - 0.05, x1 + b + 0.05, y - b - 0.07, y - b, z, z + 0.19, o.sill || T, 'flrtu'); m.cap(x0 - b - 0.04, x1 + b + 0.04, z + 0.04, z + 0.185, y - b, 0.085, 0.02); }
  if (o.hood) { m.box(x0 - b - 0.07, x1 + b + 0.07, y1 + b, y1 + b + 0.09, z, z + 0.20, T, 'flrtu'); m.cap(x0 - b - 0.06, x1 + b + 0.06, z + 0.03, z + 0.19, y1 + b + 0.09, 0.08, 0.02); }
  if (o.shut) { const sw = Math.min(0.55, w * 0.52); for (const s of [-1, 1]) { const a = s < 0 ? x0 - b - sw - 0.02 : x1 + b + 0.02; m.box(a, a + sw, y - 0.02, y1 + 0.02, z, z + 0.045, o.shut, 'flrtu'); m.box(a + 0.05, a + sw - 0.05, y + 0.06, y1 - 0.06, z + 0.045, z + 0.06, { ...o.shut, id: ID.louvre }, 'flrt'); } }
  if (o.flower && R() < 0.5) { m.box(x0, x1, y - b - 0.02, y - b + 0.16, z + 0.05, z + 0.24, WOODD, 'flrt'); for (let i = 0; i < 5; i++) { const q = x0 + w * (i + 0.5) / 5; m.lathe(q, z + 0.15, [[0.10, y + 0.02], [0.13, y + 0.13], [0.05, y + 0.24]], 5, M(ID.leaf, 0x2f4a34), true); } }
  if (!D0) m.detail(false);
  if (o.L && lit > 0.2) { const p = m.world(x, 0, z), f = m.f; o.L.push({ x: p[0], z: p[2], nx: f.nx, nz: f.nz, w, y: f.y + y - f.g, i: lit * (o.shop ? 1.5 : 0.42) * Math.min(2.2, w), shop: !!o.shop }); }
}
// 切妻の屋根。いまの座標系で棟は x 方向、奥行きは z = 0 .. -D
export function gable(m, R, W, D, y, rise, o) {
  const ov = o.ov ?? 0.42, ox = o.ox ?? 0.32, k = rise / (D / 2), th = 0.12, ey = y - ov * k, x0 = -ox, x1 = W + ox, t = o.tile, tr = o.trim;
  m.tri([W, y, 0], [W, y, -D], [W, y + rise, -D / 2], o.wall); m.tri([0, y, -D], [0, y, 0], [0, y + rise, -D / 2], o.wall);
  m.q([x0, ey, ov], [x1, ey, ov], [x1, ey + th, ov], [x0, ey + th, ov], tr); m.q([x1, ey, -D - ov], [x0, ey, -D - ov], [x0, ey + th, -D - ov], [x1, ey + th, -D - ov], tr);
  m.q([x0, ey + th, ov], [x1, ey + th, ov], [x1, y + rise + th, -D / 2], [x0, y + rise + th, -D / 2], t); m.q([x1, ey + th, -D - ov], [x0, ey + th, -D - ov], [x0, y + rise + th, -D / 2], [x1, y + rise + th, -D / 2], t);
  m.q([x0, ey, ov], [x0, y + rise, -D / 2], [x1, y + rise, -D / 2], [x1, ey, ov], { ...tr, s: 0 }); m.q([x1, ey, -D - ov], [x1, y + rise, -D / 2], [x0, y + rise, -D / 2], [x0, ey, -D - ov], { ...tr, s: 0 });
  for (const [x, s] of [[x0, -1], [x1, 1]]) for (const e of [1, -1]) { const z = e > 0 ? ov : -D - ov, a = [x, ey, z], b = [x, y + rise, -D / 2], c = [x, y + rise + th, -D / 2], d = [x, ey + th, z]; (s * e > 0) ? m.q(a, b, c, d, tr) : m.q(b, a, d, c, tr); } // 破風
  // 雪。軒先は少し手前で終わり、瓦の列がのぞく
  const h = o.snow ?? 0.24, in0 = 0.10 + R() * 0.10, z0 = ov - in0, y0 = ey + in0 * k + th, zr = -D / 2, yr = y + rise + th; const P = [[z0 + 0.02, y0], [z0 + 0.05, y0 + h * 0.45], [z0 - 0.06, y0 + h * 0.92], [z0 - 0.26, y0 + h + 0.26 * k * 0.9], [lerp(z0, zr, 0.5), lerp(y0, yr, 0.5) + h], [zr + 0.35, yr + h - 0.35 * k * 0.75], [zr, yr + h * 0.86]];
  const back = P.slice(0, -1).reverse().map(([z, yy]) => [2 * zr - z, yy]); m.snowRoof([...P, ...back], x0 + 0.05, x1 - 0.05, R() * 50);
  if (o.ice && !o.lite) { m.detail(true); for (let i = 0; i < W * 1.3; i++) { const x = lerp(x0 + 0.1, x1 - 0.1, R()), l = 0.10 + 0.34 * R() * R(); m.tri([x - 0.018, ey + 0.02, ov - 0.01], [x, ey - l, ov - 0.02], [x + 0.018, ey + 0.02, ov - 0.01], M(ID.iron, 0xb9c8dc, 0, 0, 0)); } m.detail(false); }
}
// 寄棟・腰折れ
export function hip(m, R, W, D, y, rise, o) {
  const ov = o.ov ?? 0.45, i = Math.min(D, W) / 2, th = 0.14, h = o.snow ?? 0.24, x0 = -ov, x1 = W + ov, z1 = ov, z0 = -D - ov, r = o.flat ? 1 - o.flat : 1, ii = (i + ov) * r, ins = 0.13, rr = rise * r;
  m.loft([[x0 + 0.1, x1 - 0.1, z0 + 0.1, z1 - 0.1, y - 0.1], [x0, x1, z0, z1, y - 0.02], [x0, x1, z0, z1, y + th]], o.trim, false, true); m.loft([[x0, x1, z0, z1, y + th], [x0 + ii, x1 - ii, z0 + ii, z1 - ii, y + rr]], o.tile, true);
  const k = rr / ii, y2 = y + th + ins * k; m.loft([[x0 + ins, x1 - ins, z0 + ins, z1 - ins, y2], [x0 + ins - 0.05, x1 - ins + 0.05, z0 + ins - 0.05, z1 - ins + 0.05, y2 + h * 0.45], [x0 + ins + 0.10, x1 - ins - 0.10, z0 + ins + 0.10, z1 - ins - 0.10, y2 + h + 0.10 * k], [x0 + ii, x1 - ii, z0 + ii, z1 - ii, y + rr + h * 0.9]], SNOW, true);
}
export function chimney(m, x, z, y0, y1, w, mat, smoke) { m.loft([[x - w, x + w, z - w, z + w, y0], [x - w, x + w, z - w, z + w, y1 - 0.25], [x - w - 0.07, x + w + 0.07, z - w - 0.07, z + w + 0.07, y1 - 0.2], [x - w - 0.07, x + w + 0.07, z - w - 0.07, z + w + 0.07, y1]], mat); m.cap(x - w - 0.05, x + w + 0.05, z - w - 0.05, z + w + 0.05, y1, 0.16); for (const s of [-1, 1]) m.lathe(x + s * w * 0.45, z, [[0.10, y1 + 0.05], [0.085, y1 + 0.42]], 8, M(ID.brick, 0x8a4a34), true); if (smoke) smoke.push(m.world(x, y1 + 0.5, z)); }
function vane(m, x, y, z, sg) { m.bar([x, y, z], [x, y + 1.35, z], 0.022, IRON, 5); m.bar([x - 0.34, y + 0.62, z], [x + 0.34, y + 0.62, z], 0.013, IRON); m.bar([x, y + 0.62, z - 0.34], [x, y + 0.62, z + 0.34], 0.013, IRON); m.lathe(x, z, [[0, y + 0.28], [0.055, y + 0.34], [0, y + 0.40]], 8, M(ID.iron, 0x8a6a2c)); const [u0, v0, u1, v1] = sg.cock, a = 0.62; m.sub(x, 0, z, a, () => m.q([-0.46, y + 0.88, 0], [0.46, y + 0.88, 0], [0.46, y + 1.80, 0], [-0.46, y + 1.80, 0], M(ID.sign, 0x2a2622, 0, 0, 0), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]])); }
// 風見鶏ののった塔
function turret(m, R, x, z, r, y0, y1, o) {
  const n = 8, a0 = Math.PI / 8; m.prism(x, z, [[r, y0], [r, y1]], n, o.wall, a0); m.prism(x, z, [[r + 0.05, y0 - 0.05], [r + 0.05, y0 + 0.25]], n, o.trim, a0); m.prism(x, z, [[r, y1 - 0.3], [r + 0.12, y1 - 0.16], [r + 0.30, y1], [r + 0.32, y1 + 0.10]], n, o.trim, a0);
  const ap = r * Math.cos(Math.PI / 8); for (let k = 0; k < n; k++) { const t = a0 + (k + 0.5) / n * 6.28319, c = Math.cos(t), s = -Math.sin(t); if (s < -0.5) continue; m.sub(x + c * ap, 0, z + s * ap, Math.atan2(s, c) - Math.PI / 2, () => { for (let y = o.f0; y < y1 - 1.6; y += o.fh) win(m, R, 0, y + 0.85, Math.min(0.78, r * 0.5), 1.35, 0, { trim: o.trimW, lit: o.lit, nv: 1, nh: 2, L: null, b: 0.06 }); }); }
  const H = o.cone ?? 2.6; m.lathe(x, z, [[r + 0.32, y1 + 0.10], [r * 0.80, y1 + 0.55], [r * 0.40, y1 + H * 0.62], [0.05, y1 + H]], 16, o.tile); m.lathe(x, z, [[r + 0.20, y1 + 0.17], [r + 0.24, y1 + 0.30], [r + 0.08, y1 + 0.46], [r * 0.80, y1 + 0.74], [r * 0.42, y1 + H * 0.62 + 0.16], [0.10, y1 + H * 0.96]], 16, SNOW); vane(m, x, y1 + H - 0.05, z, o.signs);
}
function awning(m, x0, x1, y, z, col, depth = 1.15) { const a = M(ID.stripe, col, 0, 0.10, 0.6), h = 0.42; m.q([x0, y - h, z + depth], [x1, y - h, z + depth], [x1, y, z], [x0, y, z], a, [[x0, 0], [x1, 0], [x1, 1], [x0, 1]]); m.q([x0, y - h - 0.20, z + depth], [x1, y - h - 0.20, z + depth], [x1, y - h, z + depth], [x0, y - h, z + depth], a); m.tri([x0, y - h, z], [x0, y - h, z + depth], [x0, y, z], a); m.tri([x1, y - h, z + depth], [x1, y - h, z], [x1, y, z], a); m.q([x0, y - h, z + depth - 0.01], [x0, y - 0.01, z], [x1, y - 0.01, z], [x1, y - h, z + depth - 0.01], { ...a, s: 0, e: 60 }); m.snowRoof([[z + depth - 0.10, y - h + 0.03], [z + depth - 0.08, y - h + 0.11], [z + depth * 0.7, y - h * 0.7 + 0.15], [z + 0.12, y - 0.02 + 0.10], [z, y + 0.02]], x0 + 0.05, x1 - 0.05, x0, 0.04); }
function sideSign(m, R, x, y, z, sg, L) { // 袖看板（両面）
  const [u0, v0, u1, v1] = sg, h = 1.55, w = 0.50, c = M(ID.sign, 0xffffff, 0, 0.62, 0); m.bar([x, y + h + 0.10, z], [x, y + h + 0.10, z + 0.86], 0.022, IRON); m.bar([x, y + h - 0.35, z], [x, y + h + 0.08, z + 0.55], 0.014, IRON);
  for (const s of [-1, 1]) m.sub(x + s * 0.045, 0, z + 0.55, -s * Math.PI / 2, () => m.q([-w / 2, y, 0], [w / 2, y, 0], [w / 2, y + h, 0], [-w / 2, y + h, 0], c, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]])); m.box(x - 0.045, x + 0.045, y - 0.04, y + h + 0.04, z + 0.27, z + 0.30, IRON); m.box(x - 0.045, x + 0.045, y - 0.04, y + h + 0.04, z + 0.80, z + 0.83, IRON, 'flrt'); m.box(x - 0.05, x + 0.05, y + h, y + h + 0.05, z + 0.27, z + 0.83, IRON); m.cap(x - 0.05, x + 0.05, z + 0.27, z + 0.83, y + h + 0.05, 0.07, 0.015);
}
function lantern(m, x, y, z, L, s = 1) { m.bar([x, y + 0.32 * s, z - 0.32], [x, y + 0.32 * s, z], 0.016, IRON); m.loft([[x - 0.07 * s, x + 0.07 * s, z - 0.07 * s, z + 0.07 * s, y - 0.02], [x - 0.11 * s, x + 0.11 * s, z - 0.11 * s, z + 0.11 * s, y + 0.24 * s]], M(ID.lamp, 0xffb45e, 0.4, 0.8), false); m.loft([[x - 0.14 * s, x + 0.14 * s, z - 0.14 * s, z + 0.14 * s, y + 0.24 * s], [x, x, z, z, y + 0.38 * s]], IRON, false); if (L) { const p = m.world(x, 0, z), f = m.f; L.push({ x: p[0], z: p[2], nx: f.nx, nz: f.nz, w: 0.4, y: 1.8, i: 0.7, shop: true }); L.halo.push([...m.world(x, y + 0.1 * s, z), 0.55]); } }
// 玄関。段は地面からの高さぶん
function door(m, R, x, y0, gy, z, o) {
  gy = Math.min(gy, y0 - 0.05);
  const w = 1.0, h = 2.15, n = clamp(Math.ceil((y0 - gy) / 0.18), 1, 9), run = 0.27, c = M(ID.wood, o.col, R(), 1, 0.2), T = o.trim;
  m.box(x - w / 2, x + w / 2, y0, y0 + h, z, z + 0.05, c, 'f'); for (const s of [-1, 1]) for (const [a, b] of [[0.12, 0.85]]) m.box(x + (s < 0 ? -w / 2 + 0.10 : 0.06), x + (s < 0 ? -0.06 : w / 2 - 0.10), y0 + a, y0 + b, z + 0.05, z + 0.07, c, 'flrt'); win(m, R, x, y0 + 1.05, w - 0.26, 0.86, z + 0.045, { trim: c, lit: 0.8, nv: 2, nh: 2, nosill: true, b: 0.03 });
  m.box(x - w / 2 - 0.16, x - w / 2, y0, y0 + h + 0.36, z, z + 0.13, T); m.box(x + w / 2, x + w / 2 + 0.16, y0, y0 + h + 0.36, z, z + 0.13, T); win(m, R, x, y0 + h + 0.05, w - 0.06, 0.24, z + 0.02, { trim: T, lit: 0.9, nv: 3, nh: 1, nosill: true, b: 0.03 }); m.box(x - w / 2 - 0.26, x + w / 2 + 0.26, y0 + h + 0.36, y0 + h + 0.48, z, z + 0.62, T, 'flrtu'); m.cap(x - w / 2 - 0.25, x + w / 2 + 0.25, z + 0.02, z + 0.61, y0 + h + 0.48, 0.17); for (const s of [-1, 1]) m.box(x + s * (w / 2 + 0.08) - 0.05, x + s * (w / 2 + 0.08) + 0.05, y0 + h, y0 + h + 0.36, z + 0.13, z + 0.5, T, 'flru');
  for (let i = 0; i < n; i++) { const top = y0 - (y0 - gy) * i / n - 0.01, dz = (o.flat ? 0.24 : 0.42) + run * i; if (dz > (o.flat ? 0.3 : 1.75)) break; m.box(x - w / 2 - 0.24, x + w / 2 + 0.24, gy - 0.3, top, z, z + dz, STONE, 'flrt'); m.cap(x - w / 2 - 0.22, x - 0.30, z + dz - run, z + dz - 0.01, top, 0.05, 0.01); m.cap(x + 0.30, x + w / 2 + 0.22, z + dz - run, z + dz - 0.01, top, 0.05, 0.01); }
  solid(o.L, m, x - w / 2 - 0.24, x + w / 2 + 0.24, gy - 0.3, y0, z, z + Math.min(o.flat ? 0.3 : 1.75, 0.42 + run * (n - 1)));
  lantern(m, x + w / 2 + 0.42, y0 + 1.75, z + 0.32, o.L, 0.9);
}
function bay(m, R, x, y, w, h, o, foot) { // 出窓（三方の窓）
  const d = 0.62, b = w / 2, i = 0.42, P = [[x - b, 0], [x - b + i, d], [x + b - i, d], [x + b, 0]], F = (y0, y1, mt, e = 0) => { for (let k = 0; k < 3; k++) { const p = P[k], q = P[k + 1], ex = (v, c) => [x + (v[0] - x) * (1 + e * 0.5), v[1] + (v[1] > 0 ? e : 0)]; const a = ex(p), c = ex(q); m.q([a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]], mt); } }, lid = (yy, mt, e = 0, dn) => { const Q = P.map((v) => [x + (v[0] - x) * (1 + e * 0.5), yy, v[1] + (v[1] > 0 ? e : 0)]); m.poly(dn ? Q.reverse() : Q, mt); };
  F(y - (foot ?? 0.65), y + 0.12, o.panel || o.trim); F(y + h - 0.05, y + h + 0.22, o.trim, 0.06); lid(y + h + 0.22, o.trim, 0.06); lid(y - (foot ?? 0.65), o.trim, 0, true); F(y + 0.06, y + 0.14, o.trim, 0.05); lid(y + 0.14, o.trim, 0.05);
  solid(o.L, m, x - b + 0.2, x + b - 0.2, y - (foot ?? 0.65), y + h + 0.3, 0, d);
  const Q = [[x - b, 0.02], [x - b + i, d], [x + b - i, d], [x + b, 0.02]]; { const top = y + h + 0.22; const S = Q.map(([a, z]) => [x + (a - x) * 1.02, z + 0.03]); for (let k = 0; k < 3; k++) { const p = S[k], q = S[k + 1], t = (v, f) => [x + (v[0] - x) * f, v[1] * f]; const p2 = t(p, 0.80), q2 = t(q, 0.80); m.q([p[0], top, p[1]], [q[0], top, q[1]], [q[0], top + 0.10, q[1]], [p[0], top + 0.10, p[1]], SNOW); m.q([p[0], top + 0.10, p[1]], [q[0], top + 0.10, q[1]], [q2[0], top + 0.27, q2[1]], [p2[0], top + 0.27, p2[1]], SNOW); } m.poly(S.map(([a, z]) => [x + (a - x) * 0.80, top + 0.27, z * 0.80]), SNOW); }
  for (let k = 0; k < 3; k++) { const p = P[k], q = P[k + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]); m.sub((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, Math.atan2(q[1] - p[1], q[0] - p[0]), () => win(m, R, 0, y + 0.16, l - 0.20, h - 0.24, 0, { trim: o.trimW, nosill: true, lit: o.lit ?? 0.95, nv: k === 1 ? 3 : 1, nh: 3, L: k === 1 ? o.L : null, b: 0.07 })); }
}
function dormer(m, R, x, y, z, w, o) { m.box(x - w / 2, x + w / 2, y, y + 1.25, z - 1.6, z, o.wall, 'flr'); win(m, R, x, y + 0.18, w - 0.42, 0.90, z, { trim: o.trimW, L: null, nh: 2, b: 0.06 }); m.sub(x + w / 2 + 0.0, 0, z, -Math.PI / 2, () => gable(m, R, 1.7, w, y + 1.25, w * 0.42, { ...o, ov: 0.16, ox: 0.14, snow: 0.16, ice: false })); }

// 1軒ぶん。原点は前面の左下（床の高さ）。gl, gr: 左右のはしの地面（床から見た高さ、負）
export function house(m, S) {
  const { W, D, R, L, signs, kind } = S, g = (x) => lerp(S.gl, S.gr, x / W), fh = S.fh || 3.15, fl = S.fl, wc = pick(R, COL[kind === 'timber' ? 'stucco' : kind] || COL.board), wall = M(ID[kind === 'timber' ? 'stucco' : kind] ?? ID.board, S.color ?? wc, R(), 0, 0.5);
  const dark = R() < 0.35, trimC = kind === 'board' ? pick(R, [0xf3eee0, 0xefe6d2, 0x5d4334]) : kind === 'brick' ? pick(R, [0xd8ccb8, 0xc9bca6, 0xe9e0cd]) : pick(R, COL.trim), trim = M(ID.plain, trimC), trimW = M(ID.plain, dark ? 0x3b2c22 : trimC), tile = M(ID.tile, pick(R, COL.roof)), shutC = M(ID.plain, pick(R, COL.shut)), o = { wall, trim, trimW, tile, L, signs, ice: !S.lite }, H = fl * fh, gm = Math.min(S.gl, S.gr);
  m.box(-0.07, W + 0.07, gm - 0.8, 0.06, -D, 0.08, STONE, 'flrt');                        // 石の基礎（坂の下がるぶん高く見える）
  m.box(0, W, 0, H, -D, 0, wall, 'flrb'); solid(L, m, 0, W, gm - 0.8, H + 1, -D, 0.08);
  const cols = Math.max(2, Math.round(W / (kind === 'brick' || kind === 'stone' ? 2.25 : 2.6))), cx = (i) => W * (i + 0.5) / cols, arch = (kind === 'brick' || kind === 'stone') && R() < 0.6, shut = S.shut ?? ((kind === 'board' || kind === 'stucco') && R() < 0.75), ww = Math.min(1.15, W / cols * 0.44), wh = 1.62;
  if (kind === 'board') for (const x of [0, W]) m.box(x - 0.09, x + 0.09, 0, H, -0.09, 0.05, trim, 'flr'); if (kind === 'brick' || kind === 'stone') { for (const x of [0, W]) for (let y = 0.1, k = 0; y < H - 0.3; y += 0.46, k++) { const e = k & 1 ? 0.34 : 0.22; m.box(x ? W - e : -0.03, x ? W + 0.03 : e, y, y + 0.40, -0.3, 0.045, trim, 'flrtu'); } }
  if (kind === 'timber') { const T = M(ID.wood, 0x3b2419, R(), 0, 0.3), z = 0.06; for (let f = 0; f <= fl; f++) m.box(-0.05, W + 0.05, Math.min(H - 0.24, f * fh - 0.12 + (f ? 0 : 0.12)), Math.min(H, f * fh + 0.14 + (f ? 0 : 0.12)), -0.05, z + 0.03, T, 'flrtu'); for (let i = 0; i <= cols; i++) m.box(W * i / cols - 0.09, W * i / cols + 0.09, S.shop ? fh : 0, H, -0.05, z, T, 'flr'); for (let f = S.shop ? 1 : 0; f < fl; f++) for (let i = 0; i < cols; i++) for (const s of [-1, 1]) if ((i + f) % 2) m.bar([cx(i) + s * (W / cols / 2 - 0.1), f * fh + 0.2, z - 0.03], [cx(i) + s * (W / cols / 2 - 0.62), f * fh + 0.98, z - 0.03], 0.075, T); }
  // 1階
  const di = S.di ?? ((S.gl > S.gr) === R() < 0.8 ? 0 : cols - 1); let y1 = 0;
  if (S.shop) {
    const sg = signs.list[S.sign % signs.list.length], fc = M(ID.wood, pick(R, COL.door), R(), 0.4, 0.3), a0 = 0.18, a1 = W - 0.18, dw = 1.15, dx = di ? a1 - dw / 2 - 0.1 : a0 + dw / 2 + 0.1, w0 = di ? a0 + 0.12 : a0 + dw + 0.35, w1 = di ? a1 - dw - 0.35 : a1 - 0.12; m.box(a0 - 0.10, a1 + 0.10, 0, fh - 0.12, 0, 0.09, fc, 'flrt');
    const nw = Math.max(1, Math.round((w1 - w0) / 2.3)); for (let i = 0; i < nw; i++) { const w = (w1 - w0) / nw - 0.14; win(m, R, w0 + (i + 0.5) * (w1 - w0) / nw, 0.62, w, 1.62, 0.085, { trim: fc, shop: true, lit: 0.95, nv: 3, nh: 1, nosill: i > 99, b: 0.06, L }); }
    door(m, R, dx, 0, g(dx), 0.06, { col: pick(R, COL.door), trim: fc, L, flat: S.flat }); m.box(a0 - 0.14, a1 + 0.14, 2.55, 3.02, 0.02, 0.20, fc, 'flrtu'); m.cap(a0 - 0.12, a1 + 0.12, 0.03, 0.19, 3.02, 0.10);
    { const [u0, v0, u1, v1] = sg.h, sw = Math.min(a1 - a0 - 0.3, 3.4), sh = sw * 0.125, xc = (a0 + a1) / 2; m.q([xc - sw / 2, 2.785 - sh / 2, 0.215], [xc + sw / 2, 2.785 - sh / 2, 0.215], [xc + sw / 2, 2.785 + sh / 2, 0.215], [xc - sw / 2, 2.785 + sh / 2, 0.215], M(ID.sign, 0xffffff, 0, 0.42, 0), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]); }
    if (S.awn) awning(m, w0 - 0.05, w1 + 0.05, 2.52, 0.10, pick(R, COL.awn)); if (S.side !== false) sideSign(m, R, di ? 0.25 : W - 0.25, fh + 0.35, 0.02, sg.v, L); y1 = 1;
  }
  const hasBay = !S.shop && S.bay !== false && (kind === 'board' || kind === 'timber' || kind === 'stucco') && W > 6.5, bi = di ? 0 : cols - 1;
  for (let f = y1; f < fl; f++) for (let i = 0; i < cols; i++) {
    const y = f * fh; if (!f && i === di) { door(m, R, cx(i), 0, g(cx(i)), 0, { col: pick(R, COL.door), trim, L, flat: S.flat }); continue; } if (hasBay && i === bi && f < 2) { if (!f) { for (let q = 0; q < Math.min(2, fl); q++) bay(m, R, cx(bi), q * fh + 0.75, Math.min(2.5, W / cols * 0.92), 1.95, { ...o, panel: wall }, q ? 0.28 : 0.75 - gm); } continue; }
    win(m, R, cx(i), y + (arch ? 0.78 : 0.82), ww, wh - (arch ? 0.18 : 0), 0, { trim: trimW, sill: trim, arch: arch ? 0.30 : 0, archM: trim, shut: shut && !arch ? shutC : null, L: f < 2 ? L : null, hood: !arch && !shut && kind !== 'timber', flower: kind !== 'brick' });
  }
  if (kind !== 'timber') for (let f = 1; f < fl; f++) m.box(-0.06, W + 0.06, f * fh - 0.10, f * fh + 0.06, -0.05, 0.10, trim, 'flrtu');
  // 横の壁の窓
  for (const [s, a] of [[0, -Math.PI / 2], [1, Math.PI / 2]]) m.sub(s ? W : 0, 0, s ? 0 : -D, a === Math.PI / 2 ? -Math.PI / 2 : Math.PI / 2, () => { for (let f = 0; f < fl; f++) for (const q of [0.27, 0.70]) if (R() < 0.8) win(m, R, D * q, f * fh + 0.85, 0.9, 1.45, 0, { trim: trimW, L: null, shut: shut ? shutC : null, nosill: f === 0 && R() < 0.3 }); });
  // 屋根
  const top = H, rf = S.roof;
  if (rf === 'gx') { gable(m, R, W, D, top, D * (S.pitch ?? 0.42), o); if (S.dormer) for (const q of cols > 2 ? [0.27, 0.73] : [0.5]) dormer(m, R, W * q, top + 0.35, -0.95, 1.5, o); }
  else if (rf === 'gz') { m.sub(W, 0, 0, -Math.PI / 2, () => gable(m, R, D, W, top, W * (S.pitch ?? 0.5), { ...o, ox: 0.5 })); const gy = top + 0.35; win(m, R, W / 2, gy, 0.95, 1.05, 0, { trim: trimW, arch: 0.3, L: null }); if (kind === 'timber') { const T = M(ID.wood, 0x3b2419, 0.3, 0, 0.3); for (const s of [-1, 1]) m.bar([W / 2 + s * 0.8, top, 0.03], [W / 2 + s * 0.8, top + W * 0.5 - 0.85 * (S.pitch ?? 0.5) * 2, 0.03], 0.08, T); } }
  else if (rf === 'hip') { hip(m, R, W, D, top, Math.min(W, D) * 0.36, o); if (S.dormer) dormer(m, R, W / 2, top + 0.2, -0.55, 1.6, o); }
  else if (rf === 'man') { m.box(-0.2, W + 0.2, top, top + 0.22, -D - 0.2, 0.24, trim, 'flrtu'); m.loft([[-0.12, W + 0.12, -D - 0.12, 0.14, top + 0.22], [0.42, W - 0.42, -D + 0.42, -0.42, top + 2.35], [0.34, W - 0.34, -D + 0.34, -0.34, top + 2.45]], { ...tile, s: 90 }, true); m.cap(0.36, W - 0.36, -D + 0.36, -0.36, top + 2.45, 0.34); m.cap(-0.16, W + 0.16, -0.10, 0.22, top + 0.22, 0.10); for (let i = 0; i < cols; i++) { const x = cx(i); m.box(x - 0.58, x + 0.58, top + 0.3, top + 1.75, -0.9, 0.06, trim, 'flrt'); win(m, R, x, top + 0.52, 0.72, 0.92, 0.06, { trim: trimW, L: null, nh: 2, arch: 0.18, b: 0.05 }); m.cap(x - 0.64, x + 0.64, -0.85, 0.14, top + 1.75, 0.18); } }
  else { m.box(-0.24, W + 0.24, top - 0.05, top + 0.20, -D, 0.30, trim, 'flrtu'); for (let x = 0; x < W; x += 0.62) m.box(x + 0.1, x + 0.34, top - 0.28, top - 0.05, 0, 0.20, trim, 'flru'); m.box(0, W, top + 0.2, top + 0.85, -D, 0.04, wall, 'flrb'); m.box(-0.06, W + 0.06, top + 0.85, top + 0.97, -0.34, 0.10, trim, 'flrtub'); m.cap(-0.05, W + 0.05, -0.33, 0.09, top + 0.97, 0.18); m.cap(-0.22, W + 0.22, 0.05, 0.28, top + 0.20, 0.10); m.box(0.2, W - 0.2, top + 0.3, top + 0.42, -D + 0.2, -0.3, SNOW, 't'); }
  const rt = rf === 'gx' ? D * (S.pitch ?? 0.42) : rf === 'gz' ? W * (S.pitch ?? 0.5) : rf === 'hip' ? Math.min(W, D) * 0.36 : 2.2; chimney(m, W * (di ? 0.80 : 0.2), -D * 0.62, top, top + rt * 0.9 + 1.1, 0.34, M(ID.brick, pick(R, COL.brick)), S.smoke);
  if (S.turret) { const r = 1.45, x = S.turret > 0 ? W - 0.5 : 0.5; turret(m, R, x, -0.35, r, gm, H + 1.5, { ...o, f0: 0, fh, lit: undefined }); }
}
// 遠くの家。壁の窓は塗り。1軒 10 面ほど
export function farHouse(m, R, W, D, H, rise, o = {}) {
  const w = M(ID.far, pick(R, [0x8d8274, 0x7c6a5c, 0x99907e, 0x6d5348, 0x70777a, 0x84604c]), R(), o.lit ?? 0.42 + 0.3 * R(), 0), nx = Math.max(2, Math.round(W / 2.2)), nz = Math.max(2, Math.round(D / 2.4)), ny = Math.max(1, Math.round(H / 2.8)), b = -5, W2 = (x0, z0, x1, z1, n) => { m.q([x0, 0, z0], [x1, 0, z1], [x1, H, z1], [x0, H, z0], w, [[0, 0], [n, 0], [n, ny], [0, ny]]); m.q([x0, b, z0], [x1, b, z1], [x1, 0, z1], [x0, 0, z0], M(ID.stone, 0x6f6a68)); };
  W2(-W / 2, D / 2, W / 2, D / 2, nx); W2(W / 2, D / 2, W / 2, -D / 2, nz); W2(W / 2, -D / 2, -W / 2, -D / 2, nx); W2(-W / 2, -D / 2, -W / 2, D / 2, nz); const e = 0.4, k = rise / (D / 2), P = M(ID.plain, w.c.reduce((a, c) => a * 256 + (c * 0.8 | 0), 0), 0, 0, 0.3), dk = M(ID.plain, 0x2c2a2e, 0, 0, 0);
  m.tri([W / 2, H, D / 2], [W / 2, H, -D / 2], [W / 2, H + rise, 0], P); m.tri([-W / 2, H, -D / 2], [-W / 2, H, D / 2], [-W / 2, H + rise, 0], P);
  for (const s of [1, -1]) { const z = s * (D / 2 + e), y = H - e * k, a = [-s * (W / 2 + e), y, z], c = [s * (W / 2 + e), y, z], t = 0.34; m.q([a[0], y - 0.14, z], [c[0], y - 0.14, z], c, a, dk); m.q(a, c, [c[0], y + t, z - s * 0.05], [a[0], y + t, z - s * 0.05], SNOW); m.q([a[0], y + t, z - s * 0.05], [c[0], y + t, z - s * 0.05], [c[0], H + rise + t, 0], [a[0], H + rise + t, 0], SNOW); }
  for (const s of [1, -1]) { const x = s * (W / 2 + e), y = H - e * k, t = 0.34, F = [[x, y - 0.1, D / 2 + e], [x, y - 0.1 + (D / 2 + e) * k, 0], [x, H + rise + t, 0], [x, y + t, D / 2 + e]], B = F.map(([a, q, z]) => [a, q, -z]); m.q(...F, SNOW); m.q(...B, SNOW); }
  if (R() < 0.6) { const x = (R() - 0.5) * W * 0.6; m.loft([[x - 0.32, x + 0.32, -0.9, -0.26, H], [x - 0.32, x + 0.32, -0.9, -0.26, H + rise + 1.1]], M(ID.brick, 0x7d4434)); m.cap(x - 0.32, x + 0.32, -0.9, -0.26, H + rise + 1.1, 0.16); }
}
