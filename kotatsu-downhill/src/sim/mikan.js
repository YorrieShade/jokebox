// 天板の上のみかん。天板に固定した座標で、「見かけの重力」を受けて転がる玉として解く
import { clamp } from '../noise.js';

export const N = 12, MR = 0.043;
export const TABLE = { hx: 0.63, hz: 0.43 };            // 天板の半分の大きさ
export const BASKET = { x: 0.27, z: 0.0, r0: 0.142, r1: 0.196, h: 0.082 }; // 竹かご
const RIDER = { x: -0.14, z: 0.62, r: 0.27 };          // 乗っている人の腹（後ろのへりの壁）
const SLOPE = (BASKET.r1 - BASKET.r0) / BASKET.h;
const WN = 1 / Math.hypot(1, SLOPE);

export class Mikans {
  constructor() {
    this.list = [];
    for (let i = 0; i < N; i++) this.list.push({ i, p: [0, 0, 0], v: [0, 0, 0], q: [0, 0, 0, 1], w: [0, 0, 0], st: 0, grab: 0, a: null, contact: false });
    this.reset();
  }
  reset() {
    const B = BASKET;
    const put = (i, x, y, z) => {
      const m = this.list[i];
      m.p[0] = B.x + x; m.p[1] = y; m.p[2] = B.z + z; m.v.fill(0); m.w.fill(0); m.st = 0; m.grab = 0; m.a = null; m.age = 0;
      const a = i * 2.4, s = Math.sin(0.25 + (i % 3) * 0.12);
      m.q[0] = Math.cos(a) * s; m.q[1] = 0; m.q[2] = Math.sin(a) * s; m.q[3] = Math.sqrt(1 - s * s);
    };
    put(0, 0, MR, 0);
    for (let k = 0; k < 6; k++) put(1 + k, Math.cos((k * Math.PI) / 3) * MR * 2.06, MR + 0.002, Math.sin((k * Math.PI) / 3) * MR * 2.06);
    for (let k = 0; k < 4; k++) put(7 + k, Math.cos(k * Math.PI / 2 + 0.5) * MR * 1.5, MR * 2.55, Math.sin(k * Math.PI / 2 + 0.5) * MR * 1.5);
    put(11, 0, MR * 4.0, 0);
    this.sounds = 0; this.lost = 0;
  }
  get left() { let n = 0; for (const m of this.list) if (m.st === 0) n++; return n; }
  get inBasket() { let n = 0; for (const m of this.list) if (m.st === 0 && this.inside(m)) n++; return n; }
  inside(m) { return m.p[1] < BASKET.h + MR * 5 && Math.hypot(m.p[0] - BASKET.x, m.p[2] - BASKET.z) < BASKET.r1 + 0.01; }

  // g: 天板座標での見かけの重力 [x,y,z]、brace: 腕でかばう強さ 0..1、drop(m): 天板から落ちたとき
  step(dt, g, brace, drop) {
    const n = 3, h = dt / n, B = BASKET;
    for (let s = 0; s < n; s++) {
      for (const m of this.list) {
        if (m.st !== 0) continue;
        if (m.a) { // 腕で拾って、かごへ戻す途中
          m.a.t += h / 0.32;
          const t = clamp(m.a.t, 0, 1), e = t * t * (3 - 2 * t);
          m.p[0] = m.a.x + (B.x - m.a.x) * e; m.p[2] = m.a.z + (B.z - m.a.z) * e;
          m.p[1] = m.a.y + (MR * 3.6 - m.a.y) * e + Math.sin(e * Math.PI) * 0.12;
          m.v.fill(0);
          if (t >= 1) m.a = null;
          continue;
        }
        const dx = B.x - m.p[0], dz = B.z - m.p[2], rho = Math.hypot(dx, dz);
        const ins = this.inside(m);
        let ax = g[0], ay = g[1], az = g[2];
        if (brace > 0.05 && ins) { // 腕とあごで押さえる
          ax += dx * 130 * brace; az += dz * 130 * brace;
          ay -= (6 + Math.max(0, m.p[1] - MR * 2.6) * 260) * brace;
          const c = Math.exp(-7 * brace * h);
          m.v[0] *= c; m.v[1] *= c; m.v[2] *= c;
        }
        const lazy = !(brace > 0.5) && this.auto > 0;                       // 標準: 落ち着いた所では、手がひとりでに拾う
        if ((brace > 0.5 || lazy) && !ins && m.p[1] < 0.2) {
          m.grab += h;
          if (m.grab > (lazy ? this.auto : 0.22)) { m.a = { t: 0, x: m.p[0], y: m.p[1], z: m.p[2] }; m.grab = 0; this.saved = (this.saved || 0) + 1; }
        } else m.grab = 0;
        m.v[0] += ax * h; m.v[1] += ay * h; m.v[2] += az * h;
        m.p[0] += m.v[0] * h; m.p[1] += m.v[1] * h; m.p[2] += m.v[2] * h;
        m.contact = false;
      }
      for (let it = 0; it < 3; it++) this.solve(h);
      for (const m of this.list) if (m.st === 0 && !m.a) this.spin(m, h);
    }
    for (const m of this.list) {
      if (m.st !== 0 || m.a) continue;
      const out = Math.abs(m.p[0]) > TABLE.hx + 0.02 || Math.abs(m.p[2]) > TABLE.hz + 0.02;
      if (out && m.p[1] < -0.05 || m.p[1] > 2.5) { m.st = 1; this.lost++; drop(m); }
    }
  }
  solve(h) {
    const L = this.list, B = BASKET;
    for (let i = 0; i < N; i++) {
      const a = L[i]; if (a.st !== 0 || a.a) continue;
      for (let j = i + 1; j < N; j++) {
        const b = L[j]; if (b.st !== 0 || b.a) continue;
        const x = b.p[0] - a.p[0], y = b.p[1] - a.p[1], z = b.p[2] - a.p[2];
        const d2 = x * x + y * y + z * z;
        if (d2 < 4 * MR * MR && d2 > 1e-9) {
          const d = Math.sqrt(d2), k = (2 * MR - d) / d * 0.5;
          a.p[0] -= x * k; a.p[1] -= y * k; a.p[2] -= z * k; b.p[0] += x * k; b.p[1] += y * k; b.p[2] += z * k;
          const vn = ((b.v[0] - a.v[0]) * x + (b.v[1] - a.v[1]) * y + (b.v[2] - a.v[2]) * z) / d;
          if (vn < 0) {
            const e = vn < -0.35 ? 0.62 : 0.5, jx = x / d * vn * e, jy = y / d * vn * e, jz = z / d * vn * e;
            a.v[0] += jx; a.v[1] += jy; a.v[2] += jz; b.v[0] -= jx; b.v[1] -= jy; b.v[2] -= jz;
            if (vn < -0.5) this.sounds = Math.max(this.sounds, -vn);
          }
        }
      }
      // 天板
      if (a.p[1] < MR && a.p[1] > -0.03 && Math.abs(a.p[0]) < TABLE.hx && Math.abs(a.p[2]) < TABLE.hz) this.push(a, 0, 1, 0, MR - a.p[1], 0.3, 0);
      // かごの壁（円すい）とふち（輪）
      const dx = a.p[0] - B.x, dz = a.p[2] - B.z, rho = Math.hypot(dx, dz) || 1e-6, ux = dx / rho, uz = dz / rho;
      if (a.p[1] < B.h) {
        const wall = B.r0 + SLOPE * a.p[1], s = (rho - wall) * WN; // 正 = 外側
        if (s < 0 && s > -MR) this.push(a, -ux * WN, SLOPE * WN, -uz * WN, MR + s, 0.2, 1);
        else if (s >= 0 && s < MR + 0.008) this.push(a, ux * WN, -SLOPE * WN * 0.2, uz * WN, MR + 0.008 - s, 0.3, 0);
      } else {
        const ex = rho - B.r1, ey = a.p[1] - B.h, d = Math.hypot(ex, ey);
        if (d < MR + 0.009 && d > 1e-6) this.push(a, ux * ex / d, ey / d, uz * ex / d, MR + 0.009 - d, 0.2, 1);
      }
      // 乗っている人の体
      const rx = a.p[0] - RIDER.x, rz = a.p[2] - RIDER.z, rd = Math.hypot(rx, rz);
      if (rd < RIDER.r + MR && a.p[1] < 0.5) this.push(a, rx / rd, 0, rz / rd, RIDER.r + MR - rd, 0.1, 0);
    }
  }
  push(m, nx, ny, nz, pen, e, soft) {
    m.p[0] += nx * pen; m.p[1] += ny * pen; m.p[2] += nz * pen;
    const vn = m.v[0] * nx + m.v[1] * ny + m.v[2] * nz;
    if (vn < 0) {
      const k = -vn * (1 + (vn < -0.4 ? e : 0));
      m.v[0] += nx * k; m.v[1] += ny * k; m.v[2] += nz * k;
      if (vn < -0.45) this.sounds = Math.max(this.sounds, -vn);
    }
    if (soft) { m.v[0] *= 0.985; m.v[1] *= 0.985; m.v[2] *= 0.985; } else { m.v[0] *= 0.998; m.v[2] *= 0.998; }
    m.contact = true; m.n = [nx, ny, nz];
  }
  spin(m, h) {
    if (m.contact && m.p[1] < MR * 1.3) { const k = 1 - Math.exp(-14 * h); m.w[0] += (m.v[2] / MR - m.w[0]) * k; m.w[2] += (-m.v[0] / MR - m.w[2]) * k; m.w[1] *= 0.995; }
    turn(m.q, m.w, h);
  }
}
export function turn(q, w, h) {
  const [x, y, z, s] = q, a = w[0] * h * 0.5, b = w[1] * h * 0.5, c = w[2] * h * 0.5;
  q[0] = x + a * s + b * z - c * y; q[1] = y + b * s + c * x - a * z; q[2] = z + c * s + a * y - b * x; q[3] = s - a * x - b * y - c * z;
  const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l;
}
