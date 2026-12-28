// こたつ布団。天板のへりから垂れて、敷板の上に広がる布を毎コマ解く（ベルレ法）
import * as THREE from 'three';
import { clamp, lerp, smooth, noise2 } from '../noise.js';

const V = 9;                       // 天板側から裾まで
const SX = 15, SZ = 11, CN = 8;    // 辺と角の分割
export const NU = 2 * SX + 2 * SZ + 4 * CN;

export class Futon {
  constructor({ hx, hz, cy, cz, floor, lap }) {
    this.o = { hx, hz, cy, cz, floor, lap };
    const n = NU * (V + 1);
    this.x = new Float32Array(n * 3); this.px = new Float32Array(n * 3); this.w = new Float32Array(n); this.uv0 = new Float32Array(n * 2);
    this.f = new Float32Array(n * 3);
    const flat = []; const ihx = hx - 0.012, ihz = hz - 0.012, L0 = 0.55;
    const pts = [];
    const arc = (cx, cz0, a0, sx, sz) => { for (let k = 0; k < CN; k++) { const a = a0 + (k + 0.5) / CN * Math.PI / 2; pts.push([cx + Math.cos(a) * 0.03, cz0 + Math.sin(a) * 0.03, Math.cos(a), Math.sin(a), 1]); } };
    const side = (x0, z0, x1, z1, nx, nz, m) => { for (let k = 0; k < m; k++) { const t = (k + 0.5) / m; pts.push([lerp(x0, x1, t), lerp(z0, z1, t), nx, nz, 0]); } };
    const c = 0.03;
    side(ihx, -ihz + c, ihx, ihz - c, 1, 0, SZ); arc(ihx - c, ihz - c, 0); side(ihx - c, ihz, -ihx + c, ihz, 0, 1, SX); arc(-ihx + c, ihz - c, Math.PI / 2);
    side(-ihx, ihz - c, -ihx, -ihz + c, -1, 0, SZ); arc(-ihx + c, -ihz + c, Math.PI); side(-ihx + c, -ihz, ihx - c, -ihz, 0, -1, SX); arc(ihx - c, -ihz + c, Math.PI * 1.5);
    this.pin = new Float32Array(n * 3); this.pinK = new Float32Array(n);
    for (let u = 0; u < NU; u++) {
      const [ex, ez, nx, nz, cor] = pts[u];
      // 人の入っている所は短く、ひざの上へ持ち上がる
      const lapk = nz > 0.9 ? 1 - smooth(0.20, 0.50, Math.abs(ex - lap.x)) : 0;
      const L = lerp(cor ? L0 * (1 + 0.20 * Math.pow(Math.abs(Math.sin(2 * Math.atan2(nz, nx))), 2)) : L0, 0.27, lapk);
      for (let v = 0; v <= V; v++) {
        const i = u * (V + 1) + v, t = v / V, s = L * t;
        flat[i] = [ex + nx * s, ez + nz * s]; this.uv0[i * 2] = flat[i][0]; this.uv0[i * 2 + 1] = flat[i][1];
        const drop = Math.min(s, cy - floor - 0.02), o = 0.02 + s * 0.22 + Math.max(0, s - drop) * 0.85;
        this.x[i * 3] = ex + nx * o; this.x[i * 3 + 1] = cy - drop * 0.97; this.x[i * 3 + 2] = cz + ez + nz * o;
        this.w[i] = v === 0 ? 0 : 1;
        if (lapk > 0) { // 腹のまわりにゆるく止める
          const an = (ex - lap.x) / 0.3; const tz = lap.z - 0.15 * Math.cos(clamp(an, -1.4, 1.4)) + 0.02;
          this.pin[i * 3] = ex + (ex - lap.x) * 0.15; this.pin[i * 3 + 1] = lerp(cy, lap.y, t) + Math.sin(t * Math.PI) * 0.03; this.pin[i * 3 + 2] = lerp(cz + ez, tz, t);
          this.pinK[i] = lapk * smooth(0, 0.5, t) * 0.5;
        }
      }
    }
    this.px.set(this.x);
    const C = []; const con = (a, b, k) => C.push(a, b, Math.hypot(flat[a][0] - flat[b][0], flat[a][1] - flat[b][1]), k);
    for (let u = 0; u < NU; u++) for (let v = 0; v <= V; v++) {
      const i = u * (V + 1) + v, r = ((u + 1) % NU) * (V + 1) + v;
      if (v < V) con(i, i + 1, 1); if (v > 0) con(i, r, 0.9); if (v < V) { con(i, r + 1, 0.35); con(i + 1, r, 0.35); } if (v < V - 1) con(i, i + 2, 0.25);
      const r2 = ((u + 2) % NU) * (V + 1) + v; if (v > 1) con(i, r2, 0.22);
      if (v > 3) { con(i, ((u + 5) % NU) * (V + 1) + v, 0.24); C[C.length - 2] *= 0.74; }                 // 裾が輪に丸まらないように
      if (v < V - 3) { con(i, i + 4, 0.24); C[C.length - 2] *= 0.8; }
    }
    this.nc = C.length / 4; this.ca = new Uint16Array(this.nc); this.cb = new Uint16Array(this.nc); this.cl = new Float32Array(this.nc); this.ck = new Float32Array(this.nc);
    for (let k = 0; k < this.nc; k++) { this.ca[k] = C[k * 4]; this.cb[k] = C[k * 4 + 1]; this.cl[k] = C[k * 4 + 2]; this.ck[k] = C[k * 4 + 3]; }
    this.t = 0; this.buildMesh();
    for (let i = 0; i < 200; i++) this.step(1 / 60, [0, -9.8, 0], [0, 0, 0], 0);
    this.x0 = this.x.slice(); this.update();
  }
  reset() { this.x.set(this.x0); this.px.set(this.x0); this.top = 9; }
  // w: 縦回転の速さ（中心の高さ py・奥行き cz から外へ遠心力）。hold: 回っている間は、すそを天板より上へめくらせない
  step(dt, g, wind, gust, w2 = 0, py = 0, hold = false) {
    const { x, px, w, f } = this, { floor, cy, cz, hx, hz } = this.o, n = w.length, W = V + 1;
    this.t += dt; const h = dt / 2, t = this.t; this.top = hold ? Math.max(cy + 0.03, Math.min(this.top ?? 9, cy + 0.6) - 5 * dt) : (this.top ?? 9) + 2 * dt; const top = this.top; w2 *= w2;
    const w0 = Math.hypot(...wind), kk = Math.min(1, w0 / 9), ws = w0 * kk; wind = wind.map((q) => q * kk);
    // 風: 面にあたる分だけ押す
    f.fill(0);
    if (ws > 0.2) for (let u = 0; u < NU; u++) for (let v = 1; v <= V; v++) {
      const i = (u * W + v) * 3, a = (((u + 1) % NU) * W + v) * 3, b = (((u + NU - 1) % NU) * W + v) * 3, c = i - 3;
      const ax = x[a] - x[b], ay = x[a + 1] - x[b + 1], az = x[a + 2] - x[b + 2], bx = x[i] - x[c], by = x[i + 1] - x[c + 1], bz = x[i + 2] - x[c + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = 1 / (Math.hypot(nx, ny, nz) + 1e-6); nx *= l; ny *= l; nz *= l;
      const X = x[i], Z = x[i + 2];
      const tb = noise2(X * 1.9 + 7, Z * 1.6 - t * 5.2, 3) + 0.7 * noise2(X * 4.2, Z * 3.4 - t * 11.0 + 9, 4);
      const lee = Z > 0.25 ? 0.30 : 1;                               // 人と天板のかげは弱い
      const dot = wind[0] * nx + wind[1] * ny + wind[2] * nz, k = v / V;
      const hi = 1 - smooth(floor + 0.16, cy + 0.02, x[i + 1]), p = (dot * 1.15 * lee + tb * ws * (1.15 + gust * 0.6) * (Z > 0.25 ? 0.7 : 1)) * k, lift = ws * k * k * (0.30 + 0.85 * tb) * (Z > 0.2 ? 0.22 : Math.abs(X) > hx - 0.1 ? 1 : 0.15) * hi - (1 - hi) * 7 * k - (Z > 0.2 && Math.abs(X) > 0.42 ? 9 * k * k : 0);   // 後ろの角は重く。めくれたままにならない
      f[i] = nx * p + wind[0] * 0.55 * k * lee; f[i + 1] = ny * p + lift; f[i + 2] = nz * p + wind[2] * 0.55 * k * lee;
    }
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i < n; i++) {
        if (w[i] === 0) continue; const k = i * 3, onF = x[k + 1] < floor + 0.035;
        const d = onF ? 0.80 : 0.975;
        for (let q = 0; q < 3; q++) { const o = x[k + q], vv = clamp((o - px[k + q]) * d, -0.05, 0.05); px[k + q] = o; x[k + q] = o + vv + (g[q] + f[k + q]) * h * h; }
        if (w2 > 0) { x[k + 1] += w2 * (x[k + 1] - py) * h * h; x[k + 2] += w2 * (x[k + 2] - cz) * h * h; }
        const pk = this.pinK[i]; if (pk > 0) for (let q = 0; q < 3; q++) x[k + q] += (this.pin[k + q] - x[k + q]) * pk;
      }
      for (let it = 0; it < 5; it++) {
        const { ca, cb, cl, ck } = this;
        for (let c = 0; c < this.nc; c++) {
          const a = ca[c], b = cb[c], A = a * 3, B = b * 3, wa = w[a], wb = w[b], sum = wa + wb; if (sum === 0) continue;
          const dx = x[B] - x[A], dy = x[B + 1] - x[A + 1], dz = x[B + 2] - x[A + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9;
          let e = (l - cl[c]) / l * ck[c] / sum; if (ck[c] < 0.3 && l > cl[c]) continue;    // 曲げは縮むときだけ
          x[A] += dx * e * wa; x[A + 1] += dy * e * wa; x[A + 2] += dz * e * wa; x[B] -= dx * e * wb; x[B + 1] -= dy * e * wb; x[B + 2] -= dz * e * wb;
        }
      }
      // 床・こたつの骨組み・ひざ
      for (let i = 0; i < n; i++) {
        if (w[i] === 0) continue; const k = i * 3; const X = x[k], Z = x[k + 2];
        const fl = Math.abs(X) < 1.0 && Z > -0.97 && Z < 1.07 ? floor + 0.022 : -0.02; if (x[k + 1] < fl) { x[k + 1] = fl; } else if (x[k + 1] > top) x[k + 1] = top;
        const ox = hx - 0.03 - Math.abs(X), oz = hz - 0.03 - Math.abs(Z - cz);
        if (ox > 0 && oz > 0 && x[k + 1] < cy - 0.01) { if (ox < oz) x[k] += Math.sign(X || 1) * ox; else x[k + 2] += Math.sign(Z - cz || 1) * oz; }
      }
    }
  }
  buildMesh() {
    // 表 = (V*2+1) 列、裾の丸み 3 列、裏 5 列
    this.su = 2; this.sv = 2; const MU = NU * this.su, MV = V * this.sv + 1, EX = 7, W = MV + EX;
    this.MU = MU; this.MV = MV; this.EX = EX; this.W = W;
    const n = (MU + 1) * W, g = (this.geo = new THREE.BufferGeometry());
    this.P = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.N = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.P.setUsage(THREE.DynamicDrawUsage); this.N.setUsage(THREE.DynamicDrawUsage);
    const UV = new Float32Array(n * 2), IN = new Float32Array(n); const idx = [];
    for (let u = 0; u <= MU; u++) for (let v = 0; v < W; v++) {
      const i = u * W + v, vv = Math.min(v, MV - 1) / this.sv, u0 = (u / this.su) % NU, ua = Math.floor(u0), ub = (ua + 1) % NU, fu = u0 - ua, va = Math.min(V - 1, Math.floor(vv)), fv = vv - va, S = V + 1;
      const q = (k) => lerp(lerp(this.uv0[(ua * S + va) * 2 + k], this.uv0[(ub * S + va) * 2 + k], fu), lerp(this.uv0[(ua * S + va + 1) * 2 + k], this.uv0[(ub * S + va + 1) * 2 + k], fu), fv);
      UV[i * 2] = q(0) / 0.62 + 0.5; UV[i * 2 + 1] = q(1) / 0.62 + 0.36; IN[i] = v < MV ? 0 : clamp((v - MV + 1) / 3, 0, 1);
      if (u < MU && v < W - 1) { const a = i, b = i + W; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    g.setAttribute('position', this.P); g.setAttribute('normal', this.N); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('aIn', new THREE.BufferAttribute(IN, 1)); g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.4, 0), 3);
    this.tmp = new Float32Array((MU + 1) * MV * 3);
  }
  update() {
    const { MU, MV, EX, W, su, sv, x, tmp } = this, S = V + 1, P = this.P.array, N = this.N.array;
    const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    // なめらかに細分化
    for (let u = 0; u <= MU; u++) { const uu = (u % MU) / su, a = Math.floor(uu), t = uu - a, u0 = ((a + NU - 1) % NU) * S, u1 = a * S, u2 = ((a + 1) % NU) * S, u3 = ((a + 2) % NU) * S;
      for (let v = 0; v < MV; v++) { const vv = v / sv, b = Math.min(V - 1, Math.floor(vv)), s = vv - b, v0 = Math.max(0, b - 1), v1 = b, v2 = b + 1, v3 = Math.min(V, b + 2);
        for (let k = 0; k < 3; k++) {
          const q = (vi) => cr(x[(u0 + vi) * 3 + k], x[(u1 + vi) * 3 + k], x[(u2 + vi) * 3 + k], x[(u3 + vi) * 3 + k], t);
          tmp[(u * MV + v) * 3 + k] = s === 0 ? q(v1) : cr(q(v0), q(v1), q(v2), q(v3), s);
        } } }
    const T = 0.030; // 厚みの半分
    for (let u = 0; u <= MU; u++) { const ua = ((u + 1) % MU) * MV, ub = ((u + MU - 1) % MU) * MV, uc = (u % MU) * MV;
      for (let v = 0; v < MV; v++) {
        const v1 = Math.min(MV - 1, v + 1), v0 = Math.max(0, v - 1);
        const ax = tmp[(ua + v) * 3] - tmp[(ub + v) * 3], ay = tmp[(ua + v) * 3 + 1] - tmp[(ub + v) * 3 + 1], az = tmp[(ua + v) * 3 + 2] - tmp[(ub + v) * 3 + 2];
        const bx = tmp[(uc + v1) * 3] - tmp[(uc + v0) * 3], by = tmp[(uc + v1) * 3 + 1] - tmp[(uc + v0) * 3 + 1], bz = tmp[(uc + v1) * 3 + 2] - tmp[(uc + v0) * 3 + 2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = 1 / (Math.hypot(nx, ny, nz) + 1e-9); nx *= l; ny *= l; nz *= l;
        const i = (u * W + v) * 3, th = T * smooth(0, 4, v + 0.6), c = (uc + v) * 3;
        P[i] = tmp[c] + nx * th; P[i + 1] = tmp[c + 1] + ny * th; P[i + 2] = tmp[c + 2] + nz * th; N[i] = nx; N[i + 1] = ny; N[i + 2] = nz;
        if (v === MV - 1) { // 裾の丸みと裏
          const bl = 1 / (Math.hypot(bx, by, bz) + 1e-9), tx = bx * bl, ty = by * bl, tz = bz * bl;
          for (let e = 1; e <= 3; e++) { const a = e / 3 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), j = i + e * 3; const qx = nx * ca + tx * sa, qy = ny * ca + ty * sa, qz = nz * ca + tz * sa; P[j] = tmp[c] + qx * T; P[j + 1] = tmp[c + 1] + qy * T; P[j + 2] = tmp[c + 2] + qz * T; N[j] = qx; N[j + 1] = qy; N[j + 2] = qz; }
        } }
      for (let e = 4; e <= EX; e++) { const v = MV - 1 - (e - 3) * 3, c = (uc + v) * 3, i = (u * W + v) * 3, j = (u * W + MV - 1 + e) * 3; for (let k = 0; k < 3; k++) { P[j + k] = tmp[c + k] - N[i + k] * T * 0.8; N[j + k] = -N[i + k]; } }
    }
    this.P.needsUpdate = true; this.N.needsUpdate = true;
  }
}

// マフラーのたれ・細い布: 点の列にリボンを張る
export class Ribbon {
  constructor(n, len, width, thick) {
    this.n = n; this.seg = len / (n - 1); this.wd = width; this.th = thick;
    this.p = [...Array(n)].map((_, i) => new THREE.Vector3(0, 0, i * this.seg)); this.q = this.p.map((v) => v.clone()); this.t = Math.random() * 9;
    const RN = 8, g = (this.geo = new THREE.BufferGeometry()); this.RN = RN;
    this.P = new THREE.BufferAttribute(new Float32Array(n * (RN + 1) * 3), 3); this.N = new THREE.BufferAttribute(new Float32Array(n * (RN + 1) * 3), 3); const uv = [], idx = [];
    for (let i = 0; i < n; i++) for (let k = 0; k <= RN; k++) { uv.push(k / RN * width * 2 / 0.12, i * this.seg / 0.12); if (i < n - 1 && k < RN) { const a = i * (RN + 1) + k, b = a + RN + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } }
    g.setAttribute('position', this.P); g.setAttribute('normal', this.N); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0.5), 3);
    this.side = new THREE.Vector3(1, 0, 0);
  }
  // root, dir は同じローカル座標。body: [中心, 半径] の球の列
  step(dt, root, g, wind, balls) {
    this.t += dt; const h = dt / 2, ws = Math.hypot(...wind), t = this.t, v = new THREE.Vector3();
    for (let s = 0; s < 2; s++) {
      for (let i = 1; i < this.n; i++) {
        const p = this.p[i], q = this.q[i], k = i / this.n;
        v.subVectors(p, q).multiplyScalar(0.965).clampLength(0, 0.06); q.copy(p);
        const fl = Math.sin(t * 13 - i * 0.95) * 1.0 + noise2(t * 3.1, i * 0.35, 5) * 1.8, fy = Math.cos(t * 10.3 - i * 0.8) * 0.9 + noise2(t * 2.7, i * 0.4, 6) * 1.6;
        p.add(v); p.x += (g[0] + wind[0] * 2.2 + fl * ws * 1.5 * k) * h * h; p.y += (g[1] + wind[1] * 2.2 + (0.35 + fy) * ws * 1.0 * k) * h * h; p.z += (g[2] + wind[2] * 2.2) * h * h;
      }
      this.p[0].copy(root);
      for (let it = 0; it < 6; it++) { for (let i = 1; i < this.n; i++) { const a = this.p[i - 1], b = this.p[i]; v.subVectors(b, a); const l = v.length() + 1e-9, e = (l - this.seg) / l; if (i === 1) b.addScaledVector(v, -e); else { a.addScaledVector(v, e * 0.5); b.addScaledVector(v, -e * 0.5); } }
        for (const [c, r] of balls) for (let i = 2; i < this.n; i++) { v.subVectors(this.p[i], c); const l = v.length(); if (l < r) this.p[i].addScaledVector(v, (r - l) / (l + 1e-6)); } }
    }
    this.update();
  }
  update() {
    const { n, RN } = this, T = new THREE.Vector3(), S = this.side, U = new THREE.Vector3(), prev = new THREE.Vector3(1, 0, 0), P = this.P.array, N = this.N.array;
    for (let i = 0; i < n; i++) {
      T.subVectors(this.p[Math.min(n - 1, i + 1)], this.p[Math.max(0, i - 1)]).normalize(); S.copy(prev).addScaledVector(T, -prev.dot(T)).normalize(); prev.copy(S); U.crossVectors(S, T);
      const end = i === n - 1 ? 0.55 : 1;
      for (let k = 0; k <= RN; k++) { const a = k / RN * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = Math.sign(c) * Math.pow(Math.abs(c), 0.6) * this.wd * 0.5, y = Math.sign(s) * Math.pow(Math.abs(s), 0.8) * this.th * 0.5 * end, j = (i * (RN + 1) + k) * 3;
        P[j] = this.p[i].x + S.x * x + U.x * y; P[j + 1] = this.p[i].y + S.y * x + U.y * y; P[j + 2] = this.p[i].z + S.z * x + U.z * y;
        const nx = c * 0.25, ny = s; N[j] = S.x * nx + U.x * ny; N[j + 1] = S.y * nx + U.y * ny; N[j + 2] = S.z * nx + U.z * ny; }
    }
    this.P.needsUpdate = this.N.needsUpdate = true;
  }
}
