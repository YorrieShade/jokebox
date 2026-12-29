// 祭りの帰りの人たち。街の人と同じ体で、同じように二度見する。浴衣、法被、うちわ、金魚の袋
import * as THREE from 'three';
import { Person, BONES } from '../town/people.js';
import { paint, merge } from '../town/gates.js';
import { figureMaterial } from './mat.js';

const S = (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h), C = (a, b, l, n = 8) => new THREE.CylinderGeometry(a, b, l, n), B = (x, y, z) => new THREE.BoxGeometry(x, y, z), sweep = (t) => Math.sin(t * 2.6), ring = (P, n = 16) => new THREE.LatheGeometry(P.map(([x, y]) => new THREE.Vector2(x, y)), n);
class Reveler extends Person {
  item(k) {
    const H = [this.arm[0].f, this.arm[1].f], { add, o } = this;
    if (o.obi) add(this.torso, merge([paint(ring([[0.178, -0.02], [0.196, 0.0], [0.198, 0.15], [0.182, 0.17]]).scale(1.01, 1, 0.79), o.obi), paint(B(0.20, 0.15, 0.07).translate(0, 0.09, -0.165), o.obi), paint(B(0.07, 0.05, 0.085).translate(0, 0.09, -0.17), o.obi2 ?? 0xe8d9b8)]));
    if (o.band) add(this.head, paint(new THREE.TorusGeometry(0.103, 0.014, 6, 18).rotateX(Math.PI / 2 - 0.12).scale(0.94, 1, 1.0).translate(0, 0.195, 0.004), o.band));
    if (o.mask) add(this.head, merge([paint(S(0.088, 12, 9).scale(0.9, 1.05, 0.35).translate(0.055, 0.245, 0.045), 0xf2ead8), paint(new THREE.ConeGeometry(0.026, 0.06, 5).translate(0.005, 0.34, 0.045), 0xf2ead8), paint(new THREE.ConeGeometry(0.026, 0.06, 5).translate(0.105, 0.34, 0.045), 0xf2ead8), paint(B(0.04, 0.008, 0.01).translate(0.055, 0.245, 0.077), 0xb3180f)]));
    if (k === 'fan') { this.it = add(H[1], merge([paint(C(0.007, 0.009, 0.20, 5).translate(0, 0.06, 0), 0xc9a45a), paint(C(0.115, 0.115, 0.008, 16).rotateX(Math.PI / 2).translate(0, 0.25, 0), o.fan ?? 0xe6dcc4), paint(C(0.045, 0.045, 0.010, 12).rotateX(Math.PI / 2).translate(0, 0.25, 0), 0xb3180f)]), 0, -0.28, 0.02); this.it.rotation.x = 1.0; this.pose = { l: [0.04, 0.09, -0.20], r: [-0.62, 0.22, -1.35] }; }
    else if (k === 'fish') { this.it = add(H[1], merge([paint(C(0.003, 0.003, 0.20, 4).translate(0, -0.08, 0), 0xd23a2a), paint(S(0.085, 12, 9).scale(1, 1.15, 0.8).translate(0, -0.27, 0), 0x9fd0d6, 0.05), paint(S(0.026, 8, 6).scale(1.5, 0.8, 0.6).translate(0.02, -0.25, 0.06), 0xf0481a, 0.12), paint(S(0.022, 8, 6).scale(1.5, 0.8, 0.6).translate(-0.03, -0.29, 0.058), 0xf0481a, 0.12)]), 0, -0.28, 0.02); this.it.rotation.x = 1.25; this.pose = { l: [0.04, 0.09, -0.20], r: [-0.35, -0.16, -0.90] }; }
    else if (k === 'candy') { this.it = add(H[1], merge([paint(C(0.006, 0.006, 0.34, 5).translate(0, 0.10, 0), 0xe0c890), paint(S(0.12, 12, 9).scale(1, 1.15, 1).translate(0, 0.33, 0), 0xf2c4d2), paint(S(0.07, 10, 8).translate(0.06, 0.42, 0.02), 0xf2d2dc)]), 0, -0.28, 0.02); this.it.rotation.x = 1.5; this.pose = { l: [0.04, 0.10, -0.2], r: [-0.70, -0.05, -1.35] }; }
    else if (k === 'box') { this.it = add(this.torso, merge([paint(B(0.52, 0.30, 0.34), 0x9a7a4c), paint(B(0.54, 0.05, 0.36).translate(0, 0.10, 0), 0x7a5c3a), paint(B(0.46, 0.02, 0.28).translate(0, 0.15, 0), 0x5a4028)]), 0, 0.16, 0.34); this.pose = { l: [-0.62, -0.10, -0.92], r: [-0.62, 0.10, -0.92] }; }
    else if (k === 'bachi') { for (const h of H) add(h, paint(C(0.013, 0.016, 0.40, 6).translate(0, -0.12, 0.04).rotateX(-0.9), 0xd8b880), 0, -0.27, 0.0); this.pose = { l: [-1.25, -0.15, -0.75], r: [-1.25, 0.15, -0.75] }; }
    else if (k === 'rod') { this.it = add(H[1], merge([paint(C(0.005, 0.013, 2.9, 5).translate(0, 1.15, 0), 0x3a2a1e), paint(C(0.0015, 0.0015, 1.6, 3).translate(0, 1.8, 0.0), 0x9aa6ae)]), 0, -0.27, 0.0); this.it.rotation.x = 2.05; this.pose = { l: [-0.55, -0.20, -0.95], r: [-0.60, -0.02, -0.90] }; }
    else if (k === 'dance') this.pose = { l: [-2.2, 0.35, -0.7], r: [-1.5, -0.30, -0.9] };
    else super.item(k);
  }
  step(dt, sim, c, time, early) {
    super.step(dt, sim, c, time, early); const o = this.o, q = this.t < 0 ? 1 : Math.max(0, 1 - this.t * 5);
    if (o.sit) { this.root.position.y = -0.64; for (const l of this.legs) l.rotation.x = -1.46; }
    if (o.item === 'dance') { const t = time * 1.9 + (o.ph ?? 0), a = Math.sin(t) * q; this.arm[0].a.rotation.x += 0.55 * a; this.arm[1].a.rotation.x -= 0.55 * a; this.root.position.x = 0.10 * Math.sin(t * 0.5) * q; this.root.rotation.y += 0.25 * Math.sin(t * 0.5) * q; this.legs[0].rotation.x = -0.35 * Math.max(0, a); this.legs[1].rotation.x = -0.35 * Math.max(0, -a); }
    if (o.item === 'bachi') { const t = time * 3.1; this.arm[0].a.rotation.x += (0.5 * Math.max(0, Math.sin(t)) ** 2 - 0.5) * q; this.arm[1].a.rotation.x += (0.5 * Math.max(0, -Math.sin(t)) ** 2 - 0.5) * q; }
    if (o.item === 'fan' && this.it) this.it.rotation.z = 0.45 * Math.sin(time * 5.2 + o.d) * q;
  }
}
const SK = [0xd9a07c, 0xc98f68, 0xe0ae8c], yu = (coat, obi, k = {}) => ({ coat, trim: k.trim ?? 0xeee4d0, button: coat, len: 0.13, flare: 0.80, obi, glove: SK[0], pants: SK[0], boot: 0x3a2418, hair: 0x1c1412, bun: true, ...k }), ha = (coat, k = {}) => ({ coat, trim: 0xe9e2d0, button: coat, len: 0.62, flare: 0.98, glove: SK[1], skin: SK[1], pants: 0xd9d4c6, boot: 0x2a2a30, hair: 0x1c1412, band: 0xeee8da, ...k });
const at = (x, y, z, th = 0) => ({ th: () => th, pos: () => [x, 0, z], height: () => y });
const CAST = (c, st) => { const l = (d, o) => -(c.hw(d) + o), r = (d, o) => c.hw(d) + o, Y = st.yag, a = st.yagR; return [
  { d: 21, lat: r(21, 1.9), f: -70, item: 'broom', act: sweep, bend: 0.10, coat: 0xe9e6dc, trim: 0xe9e6dc, button: 0xe9e6dc, len: 0.70, pants: 0x4a7a9a, glove: SK[0], boot: 0xe0dccf, hair: 0x9a948a, lead: 7, name: '社の人' },
  { d: 66, lat: l(66, 1.7), f: 62, item: 'fan', ...yu(0x6a7a8a, 0x3a3f4a, { hair: 0xb8b2a8 }), nod: 0.10, lead: 3.0, name: '帰る祖母' }, { d: 67.2, lat: l(67, 2.3), f: 50, item: 'fish', size: 0.66, ...yu(0xd8c07a, 0xc8402a, { bun: false, mask: true }), lead: 3.0, delay: 0.3, name: '金魚の子' },
  { d: 128, lat: r(128, 1.6), f: -64, walk: 0.7, ...yu(0x2f3a5a, 0x9a8a5a, { bun: false }), lead: 2.9, name: '石段を下りる人' },
  { d: 226, lat: l(226, 0.75), f: 62, item: 'fan', ...yu(0x1f3f7a, 0xd9a02c), lead: 2.9, name: '浴衣の人' },
  { d: 272, lat: r(272, 0.9), f: -70, item: 'box', ...ha(0x1f4a7a), lead: 2.8, name: '荷をはこぶ人' }, { d: 273.6, lat: r(273, 2.0), f: -95, bend: 0.4, ...ha(0x8a2a1e, { hair: 0xcfc9be }), lead: 2.9, delay: 0.35, name: 'たたむ人' },
  { d: 296, lat: l(296, 0.8), f: 55, item: 'candy', size: 0.68, ...yu(0xe08a9a, 0xf0d060, { bun: true }), lead: 2.9, name: 'わたあめの子' }, { d: 297.2, lat: l(297, 1.5), f: 48, item: 'fan', ...yu(0x4a3a6a, 0xc8b070), lead: 2.9, delay: 0.3, name: '子の母' },
  { d: 366, lat: r(366, 1.6), f: -58, item: 'fish', ...yu(0x35607a, 0xe8d9b8, { bun: false, hat: undefined }), lead: 2.8, name: '橋のたもとの人' },
  { d: 412, lat: l(412, 0.9), f: 118, item: 'dance', ph: 0, ...yu(0x274a86, 0xc8402a), lead: 2.9, name: '踊りつづける人' }, { d: 414.4, lat: l(414, 1.2), f: 104, item: 'dance', ph: 0.5, ...yu(0xa83a4a, 0x2a3a5a), lead: 2.9, delay: 0.2, name: '踊りつづける人' }, { d: 416.8, lat: l(416, 1.3), f: 92, item: 'dance', ph: 1.0, ...yu(0xe6dcc4, 0x2a4a7a, { trim: 0x2a4a7a, bun: false, hair: 0x9a948a }), lead: 2.9, delay: 0.45, name: '踊りつづける人' },
  { d: 427, lat: 0, f: 160, item: 'bachi', ...ha(0x9a1f16), lead: 3.0, cc: at(Y[0] - 0.75 * Math.sin(a) - 0.05, Y[1], Y[2] - 0.75), name: '太鼓の人' },
  { d: 446, lat: r(446, 0.9), f: -66, item: 'box', ...ha(0x2a5a3a), lead: 2.8, name: 'ラムネを運ぶ人' },
  { d: 486, lat: l(486, 0.9), f: 60, item: 'arm', ...yu(0x3a3f44, 0x8a8478, { bun: false, hair: 0xc9c4ba, beard: 0xd9d4ca }), lead: 2.8, name: '一杯やった人' },
  { d: 520, lat: r(520, 1.2), f: -60, item: 'broom', act: sweep, bend: 0.12, ...ha(0x1f4a7a), lead: 2.8, name: '通りを掃く人' },
  { d: 552, lat: l(552, 1.0), f: 58, item: 'box', ...ha(0xb8862a), lead: 2.7, name: '最後の荷' },
  { d: 640.6, lat: l(640, 2.3), f: 30, item: 'fan', ...yu(0xd8d2c0, 0x2f5a8a, { trim: 0x2f5a8a, bun: false }), lead: 2.7, name: '自動販売機の人' },
  { d: 668, lat: r(668, 1.7), f: -85, bend: 0.32, item: 'arm', coat: 0x4a5a6a, len: 0.66, glove: SK[1], skin: SK[1], pants: 0x2a3a4a, boot: 0x1f2a34, band: 0xe8e2d2, hair: 0x8a847a, lead: 2.7, name: '網をつくろう人' },
  { d: 713.6, lat: r(713, 0.22), f: 90, sit: 1, up: 0.0, item: 'rod', coat: 0x5a6a4a, len: 0.62, glove: SK[1], skin: SK[1], pants: 0x3a3a34, boot: 0x2a2a2a, hat: 'beret', hatc: 0x3a4a3a, nod: 0.2, lead: 2.4, name: '夜釣りの人' }, { d: 741, lat: l(741, 0.22), f: -90, sit: 1, item: 'rod', coat: 0x7a4a3a, len: 0.62, glove: SK[0], pants: 0x3a3a44, boot: 0x2a2a2a, hat: 'fedora', hatc: 0xc2a466, beard: 0xcfc9be, hair: 0xcfc9be, nod: 0.2, lead: 2.4, name: '夜釣りの老人' },
  ...[[870, -9.5, 60, 'fan', yu(0x274a86, 0xe8c060), 0], [871.4, -8.2, 45, 'fish', { ...yu(0xc8402a, 0xf0d890, { mask: true }), size: 0.66 }, 0.35], [879, 9.2, 200, 'candy', yu(0x8a4a7a, 0xe8d9b8), 0.6], [885, -6.4, 150, 'arm', yu(0x4a5a4a, 0x2a2a2a, { bun: false, hair: 0xc9c4ba, beard: 0xd9d4ca }), 0.2], [888, 5.6, 205, undefined, ha(0x1f4a7a), 0.45]].map(([d, e, f, item, k, delay], i) => ({ ...k, d, lat: e, f, item, end: true, delay, up: -0.27, len: Math.max(k.len, 0.40), name: '灯籠を流す人' + i })),
]; };
export class People {
  constructor(c, st) { this.c = c; this.group = new THREE.Group(); this.t = 0; const m = (this.mat = figureMaterial(BONES)); this.list = CAST(c, st).map((o) => { const p = new Reveler(m, o); p.cc = o.cc || c; this.group.add(p.g); p.bake(this.group, m); p.place(p.cc); return p; }); this.drum = this.list.find((p) => p.o.item === 'bachi'); }
  reset() { for (const p of this.list) { p.reset(); p.place(p.cc); } }
  update(dt, sim, cam, back) { const n0 = Math.floor(this.t * 3.1 / Math.PI + 0.5); this.t += dt; this.don = Math.floor(this.t * 3.1 / Math.PI + 0.5) !== n0 && this.drum.t < 0 ? (n0 % 4 === 3 ? 0.6 : 1) : 0; // 太鼓の人が打った（こたつに気づくと、手が止まる）
    for (const p of this.list) { const z = p.g.position.z - cam.z, v = z < 14 && z > (p.o.end ? -210 : -130) || back && Math.abs(z) < 60; p.g.visible = p.mesh.visible = v; if (v || p.t >= 0) p.step(dt, sim, p.cc, this.t, this.early || 0); } }
}
