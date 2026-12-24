// 乱数とノイズ（すべて種つき。毎回同じ雪山になる）
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// 目標へなめらかに近づける（dt に依存しない）
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);

function h2(x, y, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function h3(x, y, z, s) {
  return h2((x + Math.imul(z, 7919)) | 0, (y ^ Math.imul(z, 104729)) | 0, s);
}
const q = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const GX = [], GY = [];
for (let i = 0; i < 64; i++) { GX.push(Math.cos((i / 64) * Math.PI * 2)); GY.push(Math.sin((i / 64) * Math.PI * 2)); }
// 2D 勾配ノイズ（-1〜1くらい）。px, py を渡すとその周期でつながる
export function noise2(x, y, s = 0, px = 0, py = px) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const g = (ix, iy, dx, dy) => {
    if (px) { ix = ((ix % px) + px) % px; iy = ((iy % py) + py) % py; }
    const k = (h2(ix, iy, s) * 64) | 0;
    return GX[k] * dx + GY[k] * dy;
  };
  const u = q(xf), v = q(yf);
  return 1.5 * lerp(
    lerp(g(xi, yi, xf, yf), g(xi + 1, yi, xf - 1, yf), u),
    lerp(g(xi, yi + 1, xf, yf - 1), g(xi + 1, yi + 1, xf - 1, yf - 1), u), v);
}
export function fbm2(x, y, oct = 5, s = 0, p = 0) {
  let a = 0.5, r = 0;
  for (let i = 0; i < oct; i++) { r += a * noise2(x, y, s + i, p); x *= 2; y *= 2; p *= 2; a *= 0.5; }
  return r;
}
export function ridge2(x, y, oct = 6, s = 0) {
  let a = 0.5, r = 0, w = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(noise2(x, y, s + i));
    n *= n * w; w = clamp(n * 1.6, 0, 1);
    r += n * a; x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; a *= 0.5;
  }
  return r;
}
// 3D 値ノイズ（-1〜1）
export function noise3(x, y, z, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = q(x - xi), v = q(y - yi), w = q(z - zi);
  const c = (i, j, k) => h3(xi + i, yi + j, zi + k, s);
  return 2 * lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w) - 1;
}
export function fbm3(x, y, z, oct = 4, s = 0) {
  let a = 0.5, r = 0;
  for (let i = 0; i < oct; i++) { r += a * noise3(x, y, z, s + i); x *= 2.02; y *= 2.02; z *= 2.02; a *= 0.5; }
  return r;
}
