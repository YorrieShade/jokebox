// 旗門: 岸から岸へ張った綱に、緑と白の竿が 2 本下がる（激流を下る競技の門）。くぐると、竿についた霜がこぼれる
import * as THREE from 'three';
import { paint, merge } from '../town/gates.js';
import { thingMaterial } from './mat.js';
import { U } from '../common.js';
import { damp } from '../../noise.js';

const C = (a, b, l, n = 8) => new THREE.CylinderGeometry(a, b, l, n), B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
export const TOP = 3.75; // 綱の、水面からの高さ
export class Gates {
  constructor(c, plate) {
    this.c = c; this.group = new THREE.Group(); const P = (this.P = c.gates.flatMap((g) => g.poles.map((p, i) => ({ p, g, side: i ? 1 : -1, sw: 0, sv: 0, f: 1 })))); const S = []; const LEN = 2.55; // 竿: つり元が原点
    for (let i = 0; i < 5; i++) S.push(paint(C(0.048, 0.048, LEN / 5, 10).translate(0, -0.62 - LEN / 5 * (i + 0.5), 0), i & 1 ? 0xf2f4ee : 0x0f8a4c, -1)); S.push(paint(new THREE.SphereGeometry(0.049, 10, 6).translate(0, -0.62 - LEN, 0), 0x0f8a4c, -1), paint(C(0.007, 0.007, 0.62, 4).translate(0, -0.31, 0), 0x2a2c2e, -1));
    const mat = (this.mat = thingMaterial()); this.pole = new THREE.InstancedMesh(merge(S), mat, P.length); this.pole.frustumCulled = false; for (let i = 0; i < P.length; i++) this.pole.setColorAt(i, new THREE.Color(1, 0, 0)); this.group.add(this.pole);
    // 綱と、岸の柱
    const L = [], bar = (a, b, r, col, e = -1) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), l = D.length(); L.push(paint(C(r, r, l, 5).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize())).translate(...a), col, e)); };
    for (const g of c.gates) { const hw = c.hw(g.d), y = c.water(g.d) + TOP, E = [-1, 1].map((s) => { const lat = s * (hw + 1.5), p = c.pos(g.d, lat), gy = Math.min(c.ground(p[0], p[2]), y); if (y - gy > 0.4) bar([p[0], gy - 0.4, p[2]], [p[0], y + 0.22, p[2]], 0.065, 0x4a3526, 0); return [p[0], y + 0.10, p[2]]; }); let q = E[0]; for (let i = 1; i <= 10; i++) { const t = i / 10, n = [0, 1, 2].map((k) => E[0][k] + (E[1][k] - E[0][k]) * t); n[1] -= 0.40 * t * (1 - t) - 0.0; bar(q, n, 0.014, 0x33302c); q = n; } }
    const rope = new THREE.Mesh(merge(L), mat); rope.frustumCulled = false; this.group.add(rope); if (plate) this.group.add(plate);
    this.M = new THREE.Matrix4(); this.reset();
  }
  reset() { this.lit = new Set(); for (const o of this.P) { o.sw = o.sv = 0; o.f = 1; o.p.hit = undefined; } this.pose(); }
  light(i) { this.lit.add(i); for (const o of this.P) if (o.g.i === i) { o.sv += 2.2 * o.side; this.spray?.frost(o.p.x, o.p.y + TOP - 0.5, o.p.z, 60, 0.35, 2.4); } }
  pose() { const q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), t = U.uTime.value, c = new THREE.Color(); this.P.forEach((o, i) => { q.setFromEuler(e.set(o.sw * 0.9 + 0.02 * Math.sin(t * 1.1 + i), -this.c.th(o.g.d), o.sw * 0.5 * o.side + 0.025 * Math.sin(t * 0.9 + i * 2), 'YXZ')); this.pole.setMatrixAt(i, this.M.compose(v.set(o.p.x, this.c.water(o.g.d) + TOP, o.p.z), q, one)); this.pole.setColorAt(i, c.setRGB(o.f, 0, 0)); }); this.pole.instanceMatrix.needsUpdate = this.pole.instanceColor.needsUpdate = true; }
  update(dt, sim) {
    for (const o of this.P) { const on = this.lit.has(o.g.i); o.f = damp(o.f, on ? 0 : 0.85, on ? 6 : 2, dt); const d = Math.hypot(o.p.x - sim.p[0], o.p.z - sim.p[2]); if (d < 4 && sim.speed > 3) o.sv -= sim.speed * 0.6 * (1 - d / 4) * dt; const h = o.p.hit === undefined ? 99 : sim.clock - o.p.hit; if (h < 0.05 && !o.hot) { o.sv -= 9; o.hot = 1; } else if (h > 1) o.hot = 0; o.sv += (-7.5 * o.sw - 0.9 * o.sv) * dt; o.sw += o.sv * dt; } this.pose();
  }
}
