// 畳の隅で丸くなって寝ている猫。形は距離関数を溶かし合わせて作り、毛は薄い層を重ねる
import * as THREE from 'three';
import { dyn } from './common.js';
import { dataTex } from './textures.js';
import { clamp, lerp, smooth, noise2, noise3, fbm3, rng } from '../noise.js';

const TA = 0.62, TB = 6.05, RR = 0.112;                                  // 体の弧（角度のはじめと終わり）と半径
export const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };
export const ell = (x, y, z, a, b, c) => { const k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / a / a, y / b / b, z / c / c); return k0 * (k0 - 1) / (k1 + 1e-9); };
export const cap = (px, py, pz, a, b, ra, rb) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], x = px - a[0], y = py - a[1], z = pz - a[2], h = clamp((x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz), 0, 1); return Math.hypot(x - bx * h, y - by * h, z - bz * h) - lerp(ra, rb, h); };
const HEAD = [0.022, 0.094, 0.142], HS = 1.17;
export const pol = (x, z) => { let t = Math.atan2(z, x); if (t < 0) t += Math.PI * 2; return t; };
const hl = (x, y, z) => { // 頭の座標（右ほお を下にして、少しこちらを向く）
  x = (x - HEAD[0]) / HS; y = (y - HEAD[1]) / HS; z = (z - HEAD[2]) / HS; const a = 0.10, c = Math.cos(a), s = Math.sin(a), b = 0.32, cb = Math.cos(b), sb = Math.sin(b);
  const x1 = x * c - z * s, z1 = x * s + z * c; const x2 = x1 * cb + y * sb, y2 = -x1 * sb + y * cb; const e = -0.20, ce = Math.cos(e), se = Math.sin(e); return [x2, y2 * ce + z1 * se, -y2 * se + z1 * ce]; };
const HM = (() => { const m = new THREE.Matrix4(), o = hl(...HEAD), u = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => hl(HEAD[0] + e[0], HEAD[1] + e[1], HEAD[2] + e[2])); m.set(u[0][0], u[1][0], u[2][0], 0, u[0][1], u[1][1], u[2][1], 0, u[0][2], u[1][2], u[2][2], 0, 0, 0, 0, 1).invert(); m.setPosition(...HEAD); return m; })();
function sdf(x, y, z) {
  let t = pol(x, z); const t0 = t < TA - 0.3 ? t + Math.PI * 2 : t, tc = clamp(t0, TA, TB), u = (tc - TA) / (TB - TA);
  const r = lerp(lerp(0.074, 0.092, smooth(0, 0.28, u)), lerp(0.090, 0.056, smooth(0.55, 1, u)), smooth(0.25, 0.7, u));
  const cx = Math.cos(tc) * RR, cz = Math.sin(tc) * RR, cy = r * 0.86;
  let d = Math.hypot(x - cx, (y - cy) * 1.10, z - cz) - r;
  d = smin(d, ell(x, y - 0.052, z, 0.10, 0.056, 0.10), 0.03);
  d = smin(d, ell(x - 0.128, y - 0.062, z - 0.040, 0.062, 0.062, 0.075), 0.022);           // もも
  d = smin(d, cap(x, y, z, [-0.055, 0.022, 0.135], [0.045, 0.020, 0.178], 0.022, 0.019), 0.012); // 前足
  const h = hl(x, y, z);
  let q = ell(h[0], h[1], h[2], 0.061, 0.050, 0.054); q = smin(q, ell(h[0], h[1] + 0.017, h[2] - 0.043, 0.030, 0.020, 0.024), 0.014);
  for (const s of [-1, 1]) { const ex = h[0] - s * 0.036, ey = h[1] - 0.046, ez = h[2] + 0.002; const e = Math.max(cap(ex, ey, ez, [0, -0.02, 0], [s * 0.012, 0.046, -0.004], 0.027, 0.003), ez - 0.006, -(ez + 0.011)); q = smin(q, e, 0.005); }
  d = smin(d, q * HS, 0.007);
  // しっぽ: 外側を回って鼻先へ
  const tt = clamp(t < 0.2 ? t + Math.PI * 2 : t, 0.35, 1.95), rt = 0.205 - 0.012 * smooth(1.0, 1.9, tt); d = smin(d, Math.hypot(x - Math.cos(tt) * rt, y - 0.024, z - Math.sin(tt) * rt) - lerp(0.026, 0.017, smooth(0.8, 1.95, tt)), 0.010);
  return Math.max(d, 0.002 - y);
}
// サーフェスネット
export function mesh(f, lo, hi, h) {
  const n = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / h) + 1), id = (i, j, k) => (k * n[1] + j) * n[0] + i, F = new Float32Array(n[0] * n[1] * n[2]), V = new Int32Array(F.length).fill(-1), P = [], I = [];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) F[id(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0; const g = (a, b, e) => F[id(i + a, j + b, k + e)];
    for (let e = 0; e < 12; e++) { const ax = e >> 2, u = e & 1, v = (e >> 1) & 1, A = ax === 0 ? [0, u, v] : ax === 1 ? [u, 0, v] : [u, v, 0], B = [...A]; B[ax] = 1; const p = g(...A), q = g(...B); if (p < 0 === q < 0) continue; const t = p / (p - q); x += A[0] + (B[0] - A[0]) * t; y += A[1] + (B[1] - A[1]) * t; z += A[2] + (B[2] - A[2]) * t; c++; }
    if (c) { V[id(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / c) * h, lo[1] + (j + y / c) * h, lo[2] + (k + z / c) * h); }
  }
  const quad = (a, b, c, d, s) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; s ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) { const p = F[id(i, j, k)] < 0;
    if (p !== F[id(i + 1, j, k)] < 0) quad(V[id(i, j - 1, k - 1)], V[id(i, j, k - 1)], V[id(i, j, k)], V[id(i, j - 1, k)], p);
    if (p !== F[id(i, j + 1, k)] < 0) quad(V[id(i - 1, j, k - 1)], V[id(i - 1, j, k)], V[id(i, j, k)], V[id(i, j, k - 1)], p);
    if (p !== F[id(i, j, k + 1)] < 0) quad(V[id(i - 1, j - 1, k)], V[id(i, j - 1, k)], V[id(i, j, k)], V[id(i - 1, j, k)], p); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const N = new Float32Array(P.length), e = 0.004; for (let i = 0; i < P.length; i += 3) { const [x, y, z] = [P[i], P[i + 1], P[i + 2]]; const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = 1 / (Math.hypot(a, b, c) + 1e-9); N[i] = a * l; N[i + 1] = b * l; N[i + 2] = c * l; }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g;
}
export class Cat {
  constructor(env, layers = 9) {
    const G = (this.group = new THREE.Group()), g = mesh(sdf, [-0.25, -0.006, -0.25], [0.26, 0.20, 0.26], 0.0066), P = g.attributes.position, C = [], FL = [];
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), h = hl(x, y, z), hd = Math.hypot(h[0] / 0.066, h[1] / 0.066, h[2] / 0.066) < 1.12, t = pol(x, z), w = noise3(x * 22, y * 22, z * 22, 5);
      let s; if (hd) s = Math.max(0, Math.sin(h[0] * 260 + w * 0.8)) * smooth(0.012, 0.034, h[1]) * 0.9 + Math.max(0, Math.sin(h[1] * 190 + w)) * smooth(0.034, 0.05, Math.abs(h[0])) * 0.5;
      else s = smooth(-0.1, 0.65, Math.sin(t * 15 + y * 16 + w * 1.5)) * smooth(0.02, 0.06, y);
      const m = 0.9 + 0.2 * noise3(x * 60, y * 60, z * 60, 8); let c = [lerp(0.74, 0.40, s) * m, lerp(0.37, 0.135, s) * m, lerp(0.125, 0.028, s) * m];
      const ear = hd && h[1] > 0.046 ? 1 : 0; FL.push(ear ? 0.16 : hd ? 0.45 : y < 0.03 ? 0.6 : 1);
      const wh = hd ? smooth(0.004, -0.012, h[1] + 0.35 * Math.abs(h[0]) - 0.004) * smooth(0.0, 0.03, h[2]) : Math.max(smooth(0.030, 0.012, y) * 0.8, cap(x, y, z, [-0.055, 0.022, 0.135], [0.045, 0.020, 0.178], 0.022, 0.019) < 0.006 && y < 0.045 ? 1 : 0);
      c = c.map((q, k) => lerp(q, [0.86, 0.80, 0.70][k], wh)); const near = hd ? 1 : smooth(0.95, 1.55, Math.hypot(h[0] / 0.066, h[1] / 0.066, h[2] / 0.066)); if (ear && h[2] > 0.0 && Math.abs(Math.abs(h[0]) - 0.040) < 0.013 && h[1] < 0.082) c = [0.72, 0.36, 0.27];
      const ao = (0.45 + 0.55 * smooth(0.0, 0.05, y)) * (0.42 + 0.58 * near); C.push(...c.map((q) => q * ao));
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(FL, 1));
    // 毛: 同じ形を少しずつふくらませ、点々だけを残す
    const n = 128, d = new Uint8Array(n * n * 4), R = rng(4); for (let i = 0; i < n * n; i++) { const v = R(); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v * 255; d[i * 4 + 3] = 255; } const tx = dataTex(d, n, n); tx.magFilter = THREE.LinearFilter;
    const base = new THREE.Mesh(g, dyn(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMap: env, envMapIntensity: 0.4 }), { rim: 0.5, wrap: 0.16 })); base.castShadow = base.receiveShadow = true; G.add(base);
    const fm = dyn(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMap: env, envMapIntensity: 0.45, transparent: false }), { rim: 1.3, wrap: 0.24, extra: { key: 'fur', vPars: 'attribute float aL, aF; varying float vLy; varying vec3 vO; varying vec3 vON;\n', vMain: 'vLy=aL; vO=position; vON=normal; vec3 cm=normalize(vec3(-position.z,0.0,position.x)+1e-4); transformed += (normal + (cm*0.75-vec3(0.0,0.35,0.0))*aL)*aL*0.0125*aF;',
      fPars: 'uniform sampler2D uFur; varying float vLy; varying vec3 vO; varying vec3 vON;\n', fColor: `{ vec3 a=abs(vON); vec2 q=a.y>max(a.x,a.z)?vO.xz:(a.x>a.z?vO.zy:vO.xy); float f=texture2D(uFur,q*2.9).r*0.62+texture2D(uFur,q*1.31+0.4).r*0.38; if(f<0.34+vLy*0.42) discard; diffuseColor.rgb*=0.62+0.62*vLy; }` } });
    const ob = fm.onBeforeCompile; fm.onBeforeCompile = (s) => { s.uniforms.uFur = { value: tx }; ob(s); };
    const ig = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'color', 'aF']) ig.setAttribute(k, g.attributes[k]); ig.setIndex(g.index); ig.setAttribute('aL', new THREE.InstancedBufferAttribute(new Float32Array([...Array(layers)].map((_, i) => (i + 1) / layers)), 1)); ig.instanceCount = layers;
    const fur = new THREE.Mesh(ig, fm); fur.frustumCulled = false; fur.receiveShadow = true; G.add(fur);
    // 閉じた目・鼻・ひげ
    const H = new THREE.Group(); H.applyMatrix4(HM); G.add(H); const dk = new THREE.MeshStandardMaterial({ color: 0x1a0d08, roughness: 0.7 });
    const surf = (x, y) => { let a = 0.02, b = 0.09; for (let i = 0; i < 22; i++) { const m = (a + b) / 2, v = new THREE.Vector3(x, y, m).applyMatrix4(HM); sdf(v.x, v.y, v.z) < 0 ? (a = m) : (b = m); } return a; };
    for (const s of [-1, 1]) { const pts = [...Array(7)].map((_, i) => { const u = i / 6 * 2 - 1, x = s * 0.026 + u * 0.0125, y = 0.004 - 0.0055 * (1 - u * u) + s * u * 0.002; return new THREE.Vector3(x, y, surf(x, y) + 0.0045); }); H.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.0018, 5), dk)); }
    const ny = -0.011, nz = surf(0, ny), nose = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc4675a, roughness: 0.5 })); nose.scale.set(0.0062, 0.0042, 0.005); nose.position.set(0, ny, nz + 0.003); H.add(nose);
    const wm = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.6 }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const a = new THREE.Vector3(s * 0.016, -0.018 - i * 0.003, 0.060), b = new THREE.Vector3(s * 0.066, -0.014 - i * 0.010, 0.070), c = a.clone().lerp(b, 0.5); c.y += 0.005; H.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, c, b), 6, 0.00045, 3), wm)); }
    this.t = 0;
  }
  step(dt, jolt) { this.t += dt; const b = Math.sin(this.t * 1.5); this.group.scale.set(1 + b * 0.006, 1 + b * 0.022 + jolt * 0.03, 1 + b * 0.006); }
}
