// 百貨店の絵、ひとそろい。街（town/index.js）と同じ口: group, sky, trail, gates, people, update, sunDir, dispose
import * as THREE from 'three';
import { U } from '../common.js';
import { dataTex } from '../textures.js';
import { Store, buildFloor } from './store.js';
import { storeMaterial, glassMaterial, floorMaterial, buildSky, ID, FOG } from './mat.js';
import { Mesher, M } from '../town/mesher.js';
import { buildHalos, buildBulbs } from '../town/air.js';
import { Lamps } from './lamps.js';
import { People, buildDummies, GAPS } from './people.js';
import { Trail } from '../snow.js';
import { clamp, damp, lerp, smooth, rng } from '../../noise.js';

export class DepartView {
  constructor(course, q) {
    this.c = course; const G = (this.group = new THREE.Group()), S = (this.st = new Store(course, q, GAPS(course)));
    this.lt = dataTex(S.pix, S.lw, S.lh, { repeat: false, aniso: 4 }); S.pix = null; U.uLight.value = this.lt; U.uLightRect.value.set(...S.rect);
    { const h = new Uint16Array(S.zone.length); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(S.zone[i]); const t = (this.zt = new THREE.DataTexture(h, 960, 2, THREE.RGBAFormat, THREE.HalfFloatType)); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; U.uZone.value = t; }
    this.sky = buildSky(); G.add(this.sky); this.mat = storeMaterial(S.sg.tex); this.gm = glassMaterial(); this.parts = []; const put = (m, k) => { m.userData.k = k; G.add(m); this.parts.push(m); return m; };
    for (const [k, b] of S.bags) if (b.n) { put(new THREE.Mesh(b.geometry(), this.mat), k); b.P = b.N = null; } for (const [k, b] of S.gl) if (b.n) { const m = put(new THREE.Mesh(b.geometry(), this.gm), k); m.renderOrder = 5; b.P = b.N = null; } S.bags = S.gl = null;
    { const g = new THREE.BufferGeometry(); for (const [n, k] of Object.entries((this.parts.find((m) => m.material === this.gm) || this.parts[0]).geometry.attributes)) g.setAttribute(n, new THREE.BufferAttribute(new k.array.constructor(k.itemSize * 3), k.itemSize, k.normalized)); const m = new THREE.Mesh(g, this.gm); m.frustumCulled = false; G.add(m); } // 見えない小さなガラス（下のみかんも）。塗りの支度を、滑り出す前にすませる
    // みかん
    const O = new Mesher(); O.frame(0, 0, 0, 1, 0, 0); O.lathe(0, 0, [[0.01, -0.80], [0.80, -0.50], [0.98, 0.05], [0.68, 0.64], [0, 0.80]], q > 1 ? 9 : 7, M(ID.mikan, 0xffffff)); const og = O.geometry(), R = rng(5), X = new THREE.Matrix4(); for (const [k, a] of S.fruit) { const n = a.length / 4, g = new THREE.BufferGeometry(); g.setIndex(og.index); for (const s in og.attributes) g.setAttribute(s, og.attributes[s].clone()); const T = new Float32Array(n * 3), m = new THREE.InstancedMesh(g, this.mat, n); for (let i = 0; i < n; i++) { X.makeRotationFromEuler(new THREE.Euler(R() * 0.5, R() * 6, R() * 0.5)).scale(new THREE.Vector3().setScalar(a[i * 4 + 3] * (0.92 + 0.14 * R()))).setPosition(a[i * 4], a[i * 4 + 1], a[i * 4 + 2]); m.setMatrixAt(i, X); const t = R(); T.set([0.94 + 0.05 * t, 0.50 + 0.10 * t, 0.10 + 0.04 * t], i * 3); } g.setAttribute('aTint', new THREE.InstancedBufferAttribute(T, 3)); m.computeBoundingSphere(); put(m, -a[2] > 786 ? 'st' : k); } { const m = new THREE.InstancedMesh(this.parts[this.parts.length - 1].geometry, this.mat, 1); m.setMatrixAt(0, X.makeScale(0, 0, 0)); m.frustumCulled = false; G.add(m); } og.dispose();
    // 観覧車
    { const w = (this.wheel = new THREE.Group()), z = S.hub; w.position.set(...z); w.add(new THREE.Mesh(S.wheel.geometry(), this.mat)); G.add(w); w.userData.k = 1; this.parts.push(w); this.cars = S.cars.map((o) => { const m = new THREE.Mesh(o.m.geometry(), this.mat); m.userData.a = o.a; return put(m, 1); }); this.RR = S.RR; S.wheel = S.cars = null; this.turn = 0; }
    for (const m of buildDummies(S.dummies, (d) => Math.floor((d + 60) / 40)).children.slice()) put(m, m.userData.k);
    this.floor = buildFloor(course, floorMaterial('floor')); G.add(this.floor); for (const h of [S.halo, S.bulbs]) { const L = h === S.halo ? buildHalos(h) : buildBulbs(h); G.add(L); }
    this.gates = new Lamps(course); G.add(this.gates.group); this.people = new People(course, S); G.add(this.people.group);
    this.trail = new Trail(course, 2600, 1.06, floorMaterial('trail')); G.add(this.trail.mesh);
    this.lamp = [0, 0, 0]; this.dir = new THREE.Vector3(0.28, 1, 0.42); this.out = 1; this.zc = [0.1, 0.1, 0.2];
  }
  // 袋 k の、見えはじめる所と見えなくなる所
  see(k, d, back) { if (k === 'sky') return d < 47; if (k === 'st') return d > 690; const a = k * 40 - 60, b = a + 40; return a < d + (d < 40 ? 62 : d > 380 && d < 560 ? 175 : 128) && b > d - (back ? 130 : 9) && !(d > 60 && b < 50); }
  update(dt, p, sun, cam, sim, hemi) {
    const d = -cam.z, back = sim.state === 'finish' || sim.state === 'stop', S = this.st; for (const m of this.parts) { m.visible = this.see(m.userData.k, d, back); if (m.visible && m.geometry?.userData.main && !m.isInstancedMesh) { const s = m.geometry.boundingSphere, far = Math.hypot(s.center.x - cam.x, s.center.z - cam.z) - s.radius > 34; if (far !== m.userData.far) { m.userData.far = far; m.geometry.setDrawRange(0, far ? m.geometry.userData.main : Infinity); } } } for (const m of this.floor.children) { const [a, b] = m.userData.d; m.visible = a < d + 175 && b > d - (back ? 130 : 9); }
    const kd = -p[2], Z = S.zone, i = clamp(kd + 59.5, 0, 958) | 0; this.sky.visible = d < 60 || d > 700; this.out = Z[(960 + i) * 4]; const l = S.sample(p[0], p[2]), v = this.lamp, zc = this.zc; for (let q = 0; q < 3; q++) { v[q] = damp(v[q], l[q], 9, dt); zc[q] = damp(zc[q], Z[i * 4 + q], 6, dt); }
    const o = this.out; U.uLamp.value.set(zc[0] * 0.30 + v[0] * 0.26, zc[1] * 0.30 + v[1] * 0.27, zc[2] * 0.31 + v[2] * 0.28); sun.intensity = damp(sun.intensity, 0.7 + zc[0] * 3.0 + Math.min(1.6, v[0]) * 1.2, 6, dt); hemi.intensity = damp(hemi.intensity, lerp(0.35 + zc[0] * 0.95, 0.75, o), 6, dt); hemi.color.setRGB(lerp(0.92, 0.30, o), lerp(0.80, 0.40, o), lerp(0.62, 0.78, o)); hemi.groundColor.setRGB(lerp(0.50, 0.26, o), lerp(0.38, 0.22, o), lerp(0.28, 0.24, o));
    if (this.wheel.visible) { this.turn += dt * 0.10; this.wheel.rotation.z = this.turn; const h = this.st.hub; for (const m of this.cars) { const a = m.userData.a + this.turn; m.position.set(h[0] + Math.cos(a) * this.RR, h[1] + Math.sin(a) * this.RR, h[2]); } }
    U.uShake.value = damp(U.uShake.value, sim.state === 'run' && !sim.air ? smooth(4, 18, sim.speed) : 0, 6, dt); this.gates.update(dt, sim); this.people.update(dt, sim, cam, back);
  }
  sunDir(o) { return o.copy(this.dir).normalize(); }
  // こたつと畳への映りこみ用の、小さな部屋
  envScene() {
    const s = new THREE.Scene(), add = (g, r, gg, b, x, y, z) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(r, gg, b), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); return m; }; add(new THREE.SphereGeometry(40, 24, 16), 0.20, 0.155, 0.11, 0, 0, 0); add(new THREE.PlaneGeometry(60, 60), 0.18, 0.12, 0.08, 0, -2, 0).rotation.x = Math.PI / 2; add(new THREE.PlaneGeometry(60, 60), 0.26, 0.21, 0.15, 0, 6, 0).rotation.x = Math.PI / 2; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) add(new THREE.PlaneGeometry(2.6, 0.8), 3.4, 2.7, 1.9, i * 5, 5.9, j * 5).rotation.x = Math.PI / 2; return s;
  }
  dispose() { const seen = new Set(), kill = (x) => { if (x && x.dispose && !seen.has(x)) { seen.add(x); x.dispose(); } }; this.group.traverse((o) => { kill(o.geometry); for (const m of o.material ? [].concat(o.material) : []) kill(m); if (o.isInstancedMesh) o.dispose(); }); kill(this.lt); kill(this.zt); kill(this.st.sg.tex); U.uLight.value = U.uZone.value = null; }
}
export { FOG };
