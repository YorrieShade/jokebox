// 道ゆく人。気づく → 目で追う → いちど前を向く → もう一度、ばっと見る。誰も騒がない
import * as THREE from 'three';
import { figureMaterial } from './mat.js';
import { paint, merge } from './gates.js';
import { clamp, damp, lerp, smooth, noise2 } from '../../noise.js';

const S = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h), C = (a, b, l, n = 10) => new THREE.CylinderGeometry(a, b, l, n), B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const lathe = (P, n = 18) => new THREE.LatheGeometry(P.map(([x, y]) => new THREE.Vector2(x, y)), n), TAU = Math.PI * 2, wrap = (a) => a - TAU * Math.round(a / TAU);
const dark = (h, k) => new THREE.Color(h).multiplyScalar(k).getHex();
const limb = (r0, r1, l) => { const g = lathe([[0, -l - r1], [r1 * 0.7, -l - r1 * 0.7], [r1, -l], [r0 * 1.02, -l * 0.35], [r0, 0], [r0 * 0.7, r0 * 0.7], [0, r0]], 10); return g; };
const WAIST = 0.94, NECK = 1.43, SH = 1.335;

// 服の部品
function parts(o) {
  const c = o.coat, tr = o.trim ?? dark(c, 0.55), len = o.len ?? 0.50, fl = o.flare ?? 1, L = {}; const z = 0.76;
  L.low = merge([paint(lathe([[0, len + 0.03], [0.225 * fl, len], [0.262 * fl, len + 0.02], [0.255 * fl, len + 0.10], [0.205, 0.80], [0.172, WAIST + 0.04]]).scale(1, 1, z), c), paint(B(0.012, WAIST - len - 0.04, 0.012).translate(0.03, (WAIST + len) / 2, 0.172 + 0.02 * fl), tr)]);
  const up = [paint(lathe([[0.172, WAIST - 0.02], [0.180, WAIST + 0.08], [0.203, 1.14], [0.212, 1.25], [0.190, 1.34], [0.120, 1.405], [0.068, 1.435], [0, 1.44]]).scale(1, 1, z), c), paint(lathe([[0.176, WAIST - 0.03], [0.186, WAIST - 0.01], [0.186, WAIST + 0.03], [0.176, WAIST + 0.05]]).scale(1.01, 1, z * 1.03), tr)];
  for (const s of [-1, 1]) up.push(paint(S(0.082, 12, 8).scale(1, 0.95, 0.9).translate(s * 0.172, SH - 0.012, 0), c)); for (let i = 0; i < 3; i++) up.push(paint(S(0.013, 6, 5).translate(0.05, 1.04 + i * 0.10, 0.150 + i * 0.004), o.button ?? 0xc9a35a)); for (const s of [-1, 1]) up.push(paint(B(0.085, 0.17, 0.018).rotateZ(s * 0.42).translate(s * 0.062, 1.325, 0.118), tr));
  if (o.scarf) { up.push(paint(new THREE.TorusGeometry(0.083, 0.040, 8, 18).rotateX(Math.PI / 2).scale(1, 1.15, 0.95).translate(0, 1.425, 0.006), o.scarf), paint(B(0.082, 0.34, 0.03).rotateZ(0.08).translate(0.075, 1.24, 0.168), o.scarf), paint(B(0.075, 0.26, 0.03).rotateZ(-0.12).translate(0.02, 1.28, 0.172), dark(o.scarf, 0.8))); }
  if (o.apron) up.push(paint(lathe([[0.215, 0.94], [0.222, 1.24]], 12).scale(1, 1, z * 1.02), o.apron)); if (o.apron) L.low = merge([L.low, paint(new THREE.CylinderGeometry(0.195, 0.285, 0.46, 12, 1, true, -1.2, 2.4).scale(1, 1, z * 1.03).translate(0, 0.73, 0.005), o.apron)]);
  L.up = merge(up);
  L.leg = merge([paint(limb(0.078, 0.058, 0.66).translate(0, 0, 0), o.pants ?? 0x2a2a30), paint(S(0.075, 12, 8).scale(0.82, 0.62, 1.55).translate(0, -0.755, 0.045), o.boot ?? 0x1d1512), paint(C(0.066, 0.070, 0.17).translate(0, -0.66, 0), o.boot ?? 0x1d1512)]);
  L.arm = paint(limb(0.071, 0.056, 0.25), c); L.fore = merge([paint(limb(0.056, 0.047, 0.21), c), paint(C(0.052, 0.050, 0.04).translate(0, -0.205, 0), tr), paint(S(0.046, 10, 8).scale(0.85, 1.25, 0.72).translate(0, -0.27, 0), o.glove ?? 0x3a2a22), paint(S(0.019, 6, 5).scale(1, 1.6, 1).translate(0.032, -0.25, 0.02), o.glove ?? 0x3a2a22)]);
  // 頭（首の付け根が原点、+z が前）
  const sk = o.skin ?? 0xd9a07c, hr = o.hair ?? 0x2a1c16, H = [paint(C(0.045, 0.05, 0.10).translate(0, 0.01, 0), sk), paint(S(0.103, 18, 14).scale(0.90, 1.12, 0.96).translate(0, 0.135, 0.008), sk), paint(S(0.018, 8, 6).scale(0.8, 1.1, 1.1).translate(0, 0.122, 0.112), dark(sk, 0.92)), paint(S(0.111, 16, 12, 0, TAU, 0, 1.9).rotateX(-0.55).scale(0.93, 1.10, 0.98).translate(0, 0.146, -0.006), hr)];
  for (const s of [-1, 1]) H.push(paint(S(0.021, 7, 6).scale(0.45, 1, 0.8).translate(s * 0.093, 0.13, 0.0), dark(sk, 0.9)), paint(S(0.020, 8, 6).scale(1, 0.7, 0.35).translate(s * 0.052, 0.105, 0.092), 0xcf7f66)); H.push(paint(S(0.013, 8, 5).scale(1.5, 0.42, 0.5).translate(0, 0.076, 0.098), 0x9a4a3a));
  if (o.beard) H.push(paint(S(0.05, 10, 7).scale(1.15, 0.36, 0.5).translate(0, 0.092, 0.092), o.beard)); if (o.long) H.push(paint(lathe([[0, -0.07], [0.09, -0.06], [0.112, 0.05], [0.105, 0.16]], 14).scale(0.98, 1, 0.70).translate(0, 0.02, -0.040), hr)); if (o.bun) H.push(paint(S(0.05, 10, 8).translate(0, 0.17, -0.115), hr));
  const hat = { bowler: () => [[0, 0.315], [0.06, 0.308], [0.105, 0.265], [0.112, 0.200], [0.112, 0.192], [0.160, 0.196], [0.172, 0.206], [0.158, 0.188], [0, 0.186]], fedora: () => [[0, 0.292], [0.07, 0.300], [0.098, 0.275], [0.112, 0.200], [0.112, 0.190], [0.178, 0.182], [0.190, 0.190], [0.175, 0.174], [0, 0.174]], cloche: () => [[0, 0.300], [0.07, 0.290], [0.112, 0.235], [0.122, 0.160], [0.142, 0.115], [0.146, 0.118], [0.125, 0.145], [0, 0.15]], knit: () => [[0, 0.300], [0.06, 0.290], [0.105, 0.235], [0.114, 0.175], [0.123, 0.172], [0.123, 0.128], [0.112, 0.126], [0, 0.14]], kasa: () => [[0, 0.335], [0.04, 0.326], [0.30, 0.186], [0.302, 0.176], [0.12, 0.215], [0, 0.22]], beret: () => [[0, 0.275], [0.09, 0.268], [0.142, 0.235], [0.140, 0.210], [0.108, 0.190], [0, 0.19]] }[o.hat];
  if (hat) { const P = hat().reverse(); H.push(paint(lathe(P, 20).rotateX(o.hat === 'beret' ? -0.18 : -0.10).translate(0, 0.012, o.hat === 'beret' ? -0.02 : 0.0), o.hatc ?? 0x2a2420)); if (o.hat === 'bowler' || o.hat === 'fedora') H.push(paint(C(0.1145, 0.1145, 0.03, 18).rotateX(-0.10).translate(0, 0.222, 0), dark(o.hatc ?? 0x2a2420, 0.5))); if (o.hat === 'knit') H.push(paint(S(0.040, 10, 8).translate(0, 0.325, -0.035), o.scarf ?? 0xe8e4da)); if (o.hat === 'cloche') H.push(paint(S(0.03, 8, 6).scale(1, 1, 0.5).translate(0.112, 0.20, 0.03), o.scarf ?? 0xb3261e)); }
  L.head = merge(H); const E = []; for (const s of [-1, 1]) E.push(paint(S(0.0205, 10, 8).scale(1, 1.05, 0.42).translate(s * 0.038, 0, 0.0), 0xf4efe6), paint(S(0.0135, 8, 7).scale(1, 1.05, 0.5).translate(s * 0.038, 0, 0.0065), 0x0d0a09)); L.eye = merge(E); L.brow = merge([-1, 1].map((s) => paint(B(0.040, 0.0085, 0.012).rotateZ(s * -0.12).translate(s * 0.039, 0, 0), dark(hr, 0.8)))); return L;
}
// 二度見の時間割（秒）。[気づく, 前へ戻る, 待ち, もう一度]
export const T1 = 0.24, T2 = 0.84, T3 = 1.12, T4 = 1.52, SNAP = 0.13;
export function look(t) { // t: 気づいてからの秒。h 頭 b 体 w 足もと l 前のめり e 目 a ためこみ
  if (t < 0) return { h: 0, b: 0, w: 0, l: 0, e: 0, n: 0, s: 0 }; const o = { h: 0, b: 0, w: 0, l: 0, e: 0, n: 0, s: 0 };
  if (t < T4 - 0.10) { const i = 1 - Math.pow(1 - clamp(t / T1, 0, 1), 3), k = 1 - smooth(T2, T3, t); o.h = i * k; o.b = 0.55 * smooth(0.05, 0.40, t) * k; o.n = 0.05 * smooth(T3 - 0.1, T3 + 0.1, t); return o; }           // 1回め: 何気なく。前へ戻って、すまし顔
  if (t < T4) { const k = (t - T4 + 0.10) / 0.10; o.h = -0.12 * Math.sin(k * Math.PI / 2); o.n = 0.05 + 0.10 * k; o.e = 0.2 * k; return o; }                                                                        // ためこみ
  const q = t - T4, sp = (x, d) => { const u = clamp((q - d) / x, 0, 9); return u < 1 ? u * u * (3 - 2 * u) * 1.10 : 1 + 0.10 * Math.exp(-(u - 1) * 1.3) * Math.cos((u - 1) * 2.4); }; o.h = lerp(-0.12, 1, 1) * sp(SNAP, 0); o.b = sp(SNAP * 1.5, 0.045); o.w = sp(SNAP * 2.6, 0.10); o.l = sp(SNAP * 1.7, 0.05); o.e = 1; o.n = -0.05; o.s = sp(0.2, 0.06); return o; // 2回め: ばっ
}

export const BONES = 20;
export class Person {
  constructor(mat, o) {
    this.o = o; const G = (this.g = new THREE.Group()), add = (p, geo, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); p.add(m); return m; }, grp = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }; this.add = add; this.grp = grp;
    const L = parts(o), k = (o.size ?? 1) * 1.10; G.scale.setScalar(k); this.root = grp(G, 0, 0, 0); this.legs = [-1, 1].map((s) => add(this.root, L.leg, s * 0.085, 0.80, 0)); add(this.root, L.low); this.torso = grp(this.root, 0, WAIST, 0); add(this.torso, L.up, 0, -WAIST, 0);
    this.arm = [-1, 1].map((s) => { const a = grp(this.torso, s * 0.205, SH - WAIST - 0.02, 0); add(a, L.arm); const f = grp(a, 0, -0.25, 0); add(f, L.fore); return { a, f }; });
    this.head = grp(this.torso, 0, NECK - WAIST, 0); add(this.head, L.head).scale.setScalar(1.10); this.eye = add(this.head, L.eye, 0, 0.152, 0.108); this.brow = add(this.head, L.brow, 0, 0.190, 0.106); if (o.hat === 'cloche') this.brow.visible = false;
    this.item(o.item); this.t = -1; this.walk = 0; this.ph = Math.random() * 6; this.reset();
  }
  item(k) {
    const { add, grp } = this, H = [this.arm[0].f, this.arm[1].f]; const kraft = 0xb78a55;
    if (k === 'bag') { const g = [paint(B(0.27, 0.34, 0.17), kraft), paint(B(0.275, 0.02, 0.175).translate(0, 0.17, 0), dark(kraft, 0.7))]; for (const [x, r, c, l] of [[-0.07, 0.16, 0xc98a45, 0.52], [0.0, -0.08, 0xc98a45, 0.46]]) g.push(paint(new THREE.CapsuleGeometry(0.030, l, 4, 8).rotateZ(r).translate(x, 0.30, 0), c)); g.push(paint(C(0.016, 0.018, 0.40).rotateZ(-0.25).translate(0.09, 0.28, 0.02), 0xe6eadb), paint(B(0.05, 0.22, 0.012).rotateZ(-0.35).translate(0.17, 0.47, 0.02), 0x3f6b3a)); for (let i = 0; i < 3; i++) g.push(paint(S(0.042, 10, 8).translate(-0.02 + i * 0.05, 0.185, 0.06 - i * 0.02), 0xf08a1c)); this.it = add(this.torso, merge(g), 0.02, 0.22, 0.30); this.pose = { l: [-0.72, -0.34, -1.10], r: [-0.72, 0.34, -1.10] }; }
    else if (k === 'news') { const g = []; for (const s of [-1, 1]) g.push(paint(B(0.29, 0.40, 0.006).translate(s * 0.145, 0, 0).rotateY(s * -0.22), 0xd8d2c2), paint(B(0.22, 0.05, 0.008).translate(s * 0.145, 0.14, 0).rotateY(s * -0.22), 0x4a4640), paint(B(0.23, 0.20, 0.0075).translate(s * 0.145, -0.04, 0).rotateY(s * -0.22), 0xa39d90)); this.it = add(this.torso, merge(g), 0, 0.40, 0.42); this.pose = { l: [-0.80, 0.06, -0.95], r: [-0.80, -0.06, -0.95] }; }
    else if (k === 'cane') { this.it = add(H[1], merge([paint(C(0.013, 0.011, 0.84).translate(0, -0.42, 0), 0x3a2214), paint(new THREE.TorusGeometry(0.05, 0.013, 6, 12, Math.PI).translate(-0.05, 0, 0), 0x3a2214)]), 0, -0.28, 0.02); this.pose = { l: [0.05, 0.08, -0.15], r: [-0.42, -0.10, -0.42] }; this.it.rotation.x = 0.84; }
    else if (k === 'shovel') { this.it = add(H[1], merge([paint(C(0.016, 0.016, 1.15).translate(0, -0.30, 0), 0x9a6a3c), paint(B(0.34, 0.36, 0.03).rotateX(0.2).translate(0, -1.00, 0.03), 0x8a3426), paint(B(0.30, 0.13, 0.12).translate(0, -0.95, 0.08), 0xe6ecf6)]), 0, -0.26, 0.02); this.pose = { l: [-0.95, -0.42, -0.30], r: [-0.55, -0.02, -0.55] }; }
    else if (k === 'broom') { this.it = add(H[1], merge([paint(C(0.014, 0.014, 1.2).translate(0, -0.25, 0), 0x9a6a3c), paint(C(0.05, 0.15, 0.32, 9).translate(0, -0.98, 0), 0xa8813f)]), 0, -0.26, 0.02); this.pose = { l: [-0.90, -0.42, -0.45], r: [-0.55, 0.0, -0.55] }; }
    else if (k === 'suit') { this.it = add(H[1], merge([paint(B(0.13, 0.34, 0.48).translate(0, -0.22, 0), 0x6a3f22), paint(B(0.135, 0.345, 0.03).translate(0, -0.22, 0.14), 0x3a2010), paint(B(0.135, 0.345, 0.03).translate(0, -0.22, -0.14), 0x3a2010)]), 0, -0.30, 0); this.pose = { l: [0.02, 0.08, -0.18], r: [0.02, -0.10, -0.06] }; }
    else if (k === 'umb') { const g = [paint(C(0.010, 0.010, 0.86).translate(0, 0.28, 0), 0x2a1c14)]; const P = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * 1.12; P.push([Math.sin(a) * 0.62, 0.70 - (1 - Math.cos(a)) * 0.62]); } g.push(paint(lathe(P.reverse(), 10), o2(this.o.umb ?? 0x7a2f4a)), paint(lathe(P.map(([x, y]) => [x * 0.86, y + 0.045 * (1 - x / 0.62)]), 10), 0xdfe6f2)); this.it = add(H[1], merge(g), 0, -0.27, 0.0); this.it.rotation.x = 1.75; this.pose = { l: [0.03, 0.08, -0.15], r: [-0.55, -0.10, -1.35] }; }
    else if (k === 'photo') { const g = [paint(B(0.24, 0.24, 0.13), 0x4a2c1a), paint(B(0.16, 0.16, 0.16).translate(0, 0, 0.13), 0x141313), paint(C(0.045, 0.05, 0.10, 14).rotateX(Math.PI / 2).translate(0, 0, 0.25), 0xb8913c), paint(B(0.26, 0.10, 0.26).translate(0, 0.13, -0.08), 0x16161a)]; for (const a of [0.5, 2.6, 4.7]) g.push(paint(C(0.014, 0.012, 1.34).translate(0, -0.70, 0).rotateX(0.24).rotateY(a).translate(0, -0.05, 0), 0x6b4526)); this.it = add(this.g, merge(g), 0, 1.33, 0.62); this.pose = { l: [-1.18, -0.10, -0.42], r: [-1.18, 0.10, -0.42] }; }
    else if (k === 'pole') { this.it = add(H[1], merge([paint(C(0.012, 0.014, 1.5).translate(0, 0.55, 0), 0x5a3a22), paint(S(0.03, 8, 6).scale(1, 1.6, 1).translate(0, 1.34, 0), 0xffb050, 1)]), 0, -0.27, 0); this.it.rotation.x = 1.4; this.pose = { l: [0.03, 0.10, -0.2], r: [-2.05, -0.12, -0.35] }; }
    else if (k === 'pose') this.pose = { l: [0.06, 0.55, -1.75], r: [0.04, -0.10, -0.15] }; else if (k === 'arm') this.pose = { l: [0.05, 0.08, -0.18], r: [-0.25, -0.42, -1.45] };
    else if (k === 'balloon') { this.it = add(H[1], merge([paint(C(0.003, 0.003, 0.95, 4).translate(0, 0.45, 0), 0xe8e4da), paint(S(0.15, 16, 12).scale(1, 1.18, 1).translate(0, 1.10, 0), 0xd9482a, 0.10)]), 0, -0.27, 0); this.pose = { l: [0.04, 0.10, -0.2], r: [-0.65, -0.18, -1.25] }; }
    else this.pose = { l: [0.04, 0.09, -0.20], r: [0.04, -0.09, -0.20] };
    if (this.o.leash) { this.pose = { l: [0.04, 0.09, -0.20], r: [-0.45, -0.10, -0.62] }; this.dog = new Dog(this.g.children.length && this.root.children[0].material); }
  }
  // 部品をまとめて、1回の描画にする。動きは部品の行列だけで伝える
  bake(group, mat) {
    const L = []; for (const r of [this.g, ...(this.dog ? [this.dog.g, this.dog.lead] : [])]) r.traverse((o) => { if (o.isMesh && o.visible) L.push(o); }); const B = L.map((o) => o.matrixWorld);
    const geo = merge(L.map((o, i) => { const g = o.geometry.clone(); g.setAttribute('aB', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(i), 1)); return g; })); for (const o of L) o.layers.disableAll(); while (B.length < BONES) B.push(B[0]);
    const m = (this.mesh = new THREE.Mesh(geo, mat)); m.frustumCulled = false; m.onBeforeRender = () => { mat.uniforms.uB.value = B; mat.uniformsNeedUpdate = true; }; group.add(m);
  }
  reset() { this.t = -1; this.trig = false; this.s = 0; this.cur = { hip: 0, tor: 0, head: 0, pit: 0, lean: 0, e: 0 }; this.on = 0; if (this.dog) this.dog.reset(); }
  place(c) { // 足もとを道に合わせる
    const o = this.o, d = o.d + this.s * (o.dir ?? 1), p = o.ax !== undefined ? [o.ax, 0, -d] : c.pos(d, o.lat); this.g.position.set(p[0], c.height(p[0], p[2]) + (o.up ?? 0), p[2]); this.yaw = Math.PI - (c.th(d) + o.f * Math.PI / 180); this.d = -p[2]; this.g.rotation.y = this.yaw;
  }
  step(dt, sim, c, time, early = 0) {
    const o = this.o, C2 = this.cur, k = [sim.p[0], sim.p[1] + 0.85, sim.p[2]], me = this.g.position, dd = me.z - k[2], v = Math.max(3, -sim.v[2]), run = sim.state === 'run' || sim.state === 'finish';
    if (!this.trig && (run || o.end && sim.state === 'stop') && (o.end ? sim.state === 'stop' || sim.state === 'finish' && sim.speed < 14 : -dd > -1 && (-dd / v < o.lead + (o.early ?? 1) * early || -dd < 9) && !sim.lane)) { this.trig = true; this.t = -(o.delay || 0); } if (this.trig) this.t += dt;
    const near = Math.abs(dd) < 90, w = look(this.t), past = dd > 42; if (past) this.gone = Math.min(1, (this.gone || 0) + dt * 0.7); else this.gone = 0; const kp = 1 - smooth(0, 1, this.gone);
    // 歩く人は、二度見で足が止まる
    const go = o.walk && near && run ? (this.t < 0 ? 1 : this.t < T4 ? 1 - 0.35 * smooth(0, 0.4, this.t) : Math.max(0, 1 - (this.t - T4) * 7)) : 0; this.walk = damp(this.walk, go, 14, dt); if (o.walk && this.walk > 0.01) { this.s += o.walk * this.walk * dt; this.ph += dt * 6.4 * (o.walk > 0.5 ? 1 : 0.8) * this.walk; this.place(c); }
    const a = wrap(Math.atan2(k[0] - me.x, k[2] - me.z) - this.yaw), dist = Math.hypot(k[0] - me.x, k[2] - me.z), py = Math.atan2(k[1] - me.y - 1.55, dist), h = w.h * kp, id = noise2(time * 0.5, this.ph, 4);
    const hip = clamp(a * 0.42, -0.75, 0.75) * w.w * kp, tor = clamp(a * 0.42, -0.95, 0.95) * w.b * kp, hd = clamp(a * Math.min(1, Math.abs(h)) * Math.sign(h) - (h > 0 ? (hip + tor) : 0), -1.30, 1.30);
    const q = this.t >= T4 ? 1 : 1; C2.hip = hip * q; C2.tor = damp(C2.tor, tor, 40, dt); C2.head = damp(C2.head, hd + (1 - Math.abs(h)) * id * 0.12, 45, dt); C2.pit = damp(C2.pit, -py * Math.max(0, h) * 0.8 + w.n + (o.nod ?? 0) * (1 - Math.abs(h)), 22, dt); C2.lean = damp(C2.lean, w.l * kp, 30, dt); C2.e = damp(C2.e, w.e * kp, 30, dt);
    const sw = Math.sin(this.ph) * 0.42 * this.walk, br = Math.sin(time * 1.6 + this.ph) * 0.5 + 0.5; this.root.rotation.y = C2.hip; this.legs[0].rotation.x = sw; this.legs[1].rotation.x = -sw; this.root.position.y = Math.abs(Math.cos(this.ph)) * 0.022 * this.walk - 0.02 * C2.lean;
    const toward = clamp(a - C2.hip - C2.tor, -1, 1); this.torso.rotation.set((o.bend ?? 0) * (1 - C2.lean) + 0.20 * C2.lean * Math.cos(toward) + 0.03 * this.walk, C2.tor, -0.10 * C2.lean * Math.sin(toward) + 0.012 * id, 'YXZ'); this.head.rotation.set(C2.pit - (o.bend ?? 0) * 0.5 * (1 - C2.lean), C2.head, 0.10 * Math.sin(clamp(a, -1, 1)) * C2.lean, 'YXZ');
    this.eye.scale.set(1 + 0.20 * C2.e, 1 + 0.55 * C2.e, 1); this.brow.position.y = 0.190 + 0.020 * C2.e; const P = this.pose, wk = o.act ? o.act(time, this) : 0, lo = C2.lean;
    const set = (A, [x, z, e], s) => { const drop = o.item === 'news' || o.item === 'bag' ? 0.42 * lo : o.item === 'photo' ? 0.75 * lo : o.item === 'pole' ? 0.35 * lo : 0; A.a.rotation.set(x + drop + (P === this.pose && !o.item && this.walk ? sw * s * 0.8 : 0) + wk * 0.22 + 0.015 * br, 0, z * -1 + s * -0.05 * lo); A.f.rotation.x = e - drop * 0.35 + wk * 0.10; }; set(this.arm[0], P.l, 1); set(this.arm[1], P.r, -1);
    if (this.it && (o.item === 'news' || o.item === 'bag')) { const b = o.item === 'news'; this.it.position.y = (b ? 0.40 : 0.22) - (b ? 0.16 : 0.07) * lo; this.it.rotation.x = (b ? 0.45 : -0.18) * lo; }
    if (this.it && o.item === 'umb') this.it.rotation.z = -1.45 * lo;   // 傘をわきへかたむけて、顔を出す
    if (this.dog) this.dog.step(dt, this, sim, c, time, kp);
  }
}
const o2 = (h) => h;
// 犬。主人より少し遅れて、同じことをする
class Dog {
  constructor(mat) {
    const G = (this.g = new THREE.Group()), t = 0xc07a3a, w = 0xeadfcb, add = (p, g, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); p.add(m); return m; };
    add(G, merge([paint(S(0.125, 16, 12).scale(0.86, 0.92, 1.0).translate(0, 0.40, 0.15), t), paint(S(0.115, 16, 12).scale(0.84, 0.88, 1.5).translate(0, 0.39, -0.03), t), paint(S(0.11, 14, 10).scale(0.86, 0.9, 1).translate(0, 0.40, -0.18), t), paint(S(0.09, 12, 9).scale(0.85, 1.0, 0.7).translate(0, 0.375, 0.215), w), paint(new THREE.TorusGeometry(0.045, 0.030, 8, 14, 4.6).rotateY(Math.PI / 2).rotateX(-0.6).translate(0, 0.54, -0.27), t), paint(new THREE.TorusGeometry(0.078, 0.016, 6, 16).rotateX(1.05).translate(0, 0.485, 0.215), 0xa8261c)]));
    this.legs = [[-0.06, 0.16], [0.06, 0.16], [-0.06, -0.19], [0.06, -0.19]].map(([x, z]) => add(G, merge([paint(limb(0.040, 0.026, 0.26), t), paint(S(0.032, 8, 6).scale(0.9, 0.7, 1.35).translate(0, -0.285, 0.012), w)]), x, 0.315, z));
    this.head = new THREE.Group(); this.head.position.set(0, 0.505, 0.235); G.add(this.head); const E = []; for (const s of [-1, 1]) E.push(paint(new THREE.ConeGeometry(0.036, 0.085, 5).scale(1, 1, 0.55).rotateZ(s * -0.18).translate(s * 0.056, 0.135, -0.005), t), paint(S(0.0125, 8, 6).translate(s * 0.036, 0.052, 0.082), 0x0b0808), paint(S(0.032, 8, 6).scale(1, 0.8, 0.6).translate(s * 0.045, 0.018, 0.062), w));
    add(this.head, merge([...E, paint(S(0.088, 14, 11).scale(0.98, 0.92, 0.95).translate(0, 0.045, 0.008), t), paint(S(0.046, 12, 9).scale(0.85, 0.75, 1.45).translate(0, 0.012, 0.100), w), paint(S(0.016, 8, 6).translate(0, 0.030, 0.160), 0x0b0808)]));
    this.lead = add(new THREE.Group(), paint(C(0.007, 0.007, 1, 5).translate(0, 0.5, 0), 0x7a1f18)); this.y = 0;
  }
  reset() { this.y = 0; }
  step(dt, P, sim, c, time, kp) { const g = this.g, h = P.yaw, side = P.o.dogSide ?? 0.55, x = P.g.position.x + Math.sin(h) * 0.85 + Math.cos(h) * side, z = P.g.position.z + Math.cos(h) * 0.85 - Math.sin(h) * side; g.position.set(x, c.height(x, z), z); const e = 0.3, sl = Math.atan2(c.height(x + Math.sin(h) * e, z + Math.cos(h) * e) - c.height(x - Math.sin(h) * e, z - Math.cos(h) * e), 2 * e), w = look(P.t < 0 ? -1 : P.t - 0.14), a = wrap(Math.atan2(sim.p[0] - x, sim.p[2] - z) - h) * kp; const tr = clamp(a * 0.4, -0.7, 0.7) * w.w; g.rotation.set(-sl, h + tr, 0, 'YXZ'); this.y = damp(this.y, clamp(a * w.h - tr, -1.5, 1.5), 40, dt); this.head.rotation.set(-0.12 * w.s + 0.05 * Math.sin(time * 2), this.y, 0.28 * w.s * Math.sin(clamp(a, -1, 1)), 'YXZ'); this.legs.forEach((l, i) => (l.rotation.x = Math.sin(P.ph * 1.5 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5 * P.walk));
    P.g.updateMatrixWorld(true); const A = new THREE.Vector3(0, -0.27, 0).applyMatrix4(P.arm[1].f.matrixWorld), B2 = new THREE.Vector3(0, 0.49, 0.2).applyEuler(g.rotation).add(g.position); this.lead.position.copy(A); this.lead.scale.set(1, A.distanceTo(B2), 1); this.lead.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B2.sub(A).normalize()); }
}

const sweep = (t) => Math.sin(t * 2.6);
// どこに、誰が。f: 体の向き（0 = 坂の下、+ が右回り、度）。lead: すれ違う何秒前に気づくか
export const CAST = (c) => [
  { d: 25, lat: 7.9, f: 58, item: 'cane', coat: 0x3d4450, len: 0.42, hat: 'bowler', hatc: 0x1f1d20, scarf: 0x7a2f2a, beard: 0xd9d4ca, hair: 0xcfc9be, lead: 9, pants: 0x34302e, name: '海を見る老紳士' },
  { d: 74, lat: -(c.hw(82) + 1.3), f: 8, walk: 0.85, leash: true, dogSide: 0.5, coat: 0x4c6a5c, len: 0.55, hat: 'knit', hatc: 0xc9a44a, scarf: 0xd9b45a, hair: 0x4a2c1a, lead: 2.9, name: '犬の散歩' },
  { d: 128, lat: c.hw(128) + 1.5, f: 52, item: 'bag', coat: 0x8c3440, len: 0.36, flare: 1.12, hat: 'cloche', hatc: 0x5a2430, scarf: 0xe6d9bd, long: true, hair: 0x3a2016, lead: 3.0, name: '買い物帰り' },
  { d: 257, lat: c.hw(257) + 1.25, f: -84, item: 'news', coat: 0x6a5844, len: 0.40, hat: 'fedora', hatc: 0x4a3c30, scarf: 0x35506a, beard: 0x3a2a20, nod: 0.24, lead: 3.0, name: '新聞を読む人' },
  { d: 285, lat: c.hw(285) + 1.5, f: -76, item: 'umb', umb: 0x35607a, coat: 0xd8c7a8, len: 0.34, flare: 1.15, hat: 'cloche', hatc: 0x7a5a3c, scarf: 0x35607a, bun: true, hair: 0x2a1812, lead: 3.0, name: '傘の婦人' },
  { d: 386, lat: -(c.hw(386) + 1.35), f: 66, item: 'shovel', bend: 0.34, act: sweep, coat: 0x35506a, len: 0.62, hat: 'knit', hatc: 0xb3402a, scarf: 0xb3402a, lead: 2.75, name: '雪かき' },
  { d: 443, lat: c.hw(443) + 1.3, f: -20, item: 'pole', coat: 0x24262e, len: 0.44, hat: 'beret', hatc: 0x24262e, scarf: 0xcfc6b2, lead: 2.9, nod: -0.35, name: '点灯夫' },
  { d: 505.5, lat: c.hw(505) + 0.85, f: 28, item: 'photo', bend: 0.30, coat: 0x4a3a2c, len: 0.56, hat: 'beret', hatc: 0x6a2a22, scarf: 0xd8cdb2, lead: 3.1, early: 0.1, name: '記念写真を撮る人' },
  { d: 510.0, lat: c.hw(509) + 1.75, f: 208, item: 'pose', coat: 0xc2a05a, len: 0.34, flare: 1.15, hat: 'cloche', hatc: 0x3f5a4c, scarf: 0x3f5a4c, long: true, hair: 0x5a3420, lead: 3.1, early: 0.1, delay: 0.16, name: '撮られる人' },
  { d: 510.8, lat: c.hw(509) + 1.05, f: 206, item: 'arm', coat: 0x2f3a52, len: 0.42, hat: 'fedora', hatc: 0x2a2c34, scarf: 0x8c3440, lead: 3.1, early: 0.1, delay: 0.32, name: '撮られる人（連れ）' },
  { d: 608, lat: -(c.hw(608) + 1.2), f: 64, item: 'balloon', size: 0.70, coat: 0xb8452c, len: 0.44, flare: 1.1, hat: 'knit', hatc: 0xe9dcc0, scarf: 0xe9dcc0, pants: 0x34405a, lead: 3.0, name: '風船の子' },
  { d: 609, lat: -(c.hw(608) + 1.85), f: 50, coat: 0x5a6a7a, len: 0.34, flare: 1.12, hat: 'cloche', hatc: 0x34405a, scarf: 0xd9a08a, bun: true, lead: 3.0, delay: 0.30, name: '子の母' },
  { d: 681, lat: -(c.hw(681) + 1.3), f: 62, item: 'broom', act: sweep, bend: 0.12, coat: 0xe6ddcb, len: 0.60, apron: 0x8c3c2a, hat: 'beret', hatc: 0xf1ece0, scarf: 0x4d6a4a, lead: 2.9, name: '店先を掃くパン屋' },
  { d: 716, lat: c.hw(716) + 1.4, f: 4, walk: 0.8, item: 'suit', coat: 0x74563a, len: 0.40, hat: 'fedora', hatc: 0x3c2e24, scarf: 0x9aa6ae, lead: 2.8, name: '旅行鞄の人' },
  { d: 777, lat: -8.2, f: 70, end: true, item: 'bag', coat: 0x46586e, len: 0.36, hat: 'knit', hatc: 0xd9b45a, scarf: 0xd9b45a, name: '広場の人' }, { d: 779, lat: 8.8, f: -58, end: true, delay: 0.5, item: 'news', coat: 0x5c4636, len: 0.42, hat: 'bowler', hatc: 0x201c1c, scarf: 0x7a2f2a, beard: 0x8a8278, nod: 0.24, name: '広場の紳士' },
  { d: 772, lat: 10.6, f: -30, end: true, delay: 1.1, coat: 0x9a3b4a, len: 0.34, flare: 1.15, hat: 'cloche', hatc: 0x4a2430, scarf: 0xe6d9bd, long: true, leash: true, dogSide: -0.5, name: '広場の犬の人' },
];
export class People {
  constructor(course) { this.c = course; this.group = new THREE.Group(); const m = (this.mat = figureMaterial(BONES)); this.list = CAST(course).map((o) => { const p = new Person(m, o); this.group.add(p.g); if (p.dog) this.group.add(p.dog.g, p.dog.lead); p.bake(this.group, m); p.place(course); return p; }); this.t = 0; }
  reset() { for (const p of this.list) { p.reset(); p.place(this.c); } }
  update(dt, sim, cam) { this.t += dt; for (const p of this.list) { const z = p.g.position.z - cam.z, v = z < 14 && z > -130; p.g.visible = p.mesh.visible = v; if (p.dog) p.dog.g.visible = p.dog.lead.visible = v; if (v || p.t >= 0) { p.step(dt, sim, this.c, this.t, this.early || 0); } } }
}
