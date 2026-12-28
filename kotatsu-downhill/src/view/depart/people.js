// 店員とお客。街の人と同じ体と二度見で、お辞儀とエスカレーターを足す。飾りの人形は、二度見しない
import * as THREE from 'three';
import { Person, BONES, T3 } from '../town/people.js';
import { figureMaterial } from './mat.js';
import { STAIRS } from '../../sim/depart.js';
import { merge } from '../town/gates.js';
import { clamp, damp, lerp, smooth, rng } from '../../noise.js';

const NAVY = 0x26324d, WHITE = 0xf0ece0, girl = { coat: NAVY, trim: WHITE, len: 0.46, flare: 1.02, pants: 0xcfa088, boot: 0x1a1412, glove: 0xf4f0e6, button: WHITE }, man = { coat: 0x23252e, trim: WHITE, len: 0.72, flare: 0.86, pants: 0x23252e, boot: 0x14100e, glove: 0xd9a07c }, happi = { coat: 0xb5291f, trim: WHITE, len: 0.62, flare: 1.0, pants: 0x2a3148, boot: 0xe8e4da, glove: 0xd9a07c };
// s: 通路の左右、o: 縁からの離れ。f: 体の向き（0 = 進む先、+ が右回り）。通路を向くなら -90 * s
const E = (d, s, o, k) => ({ d, s, o, f: -90 * s, lead: 2.9, ...k });
export const CAST = [
  // 屋上
  E(20, 1, 4.6, { f: -40, item: 'balloon', size: 0.70, coat: 0x34608a, len: 0.44, hat: 'knit', hatc: 0xe9dcc0, scarf: 0xc2452e, lead: 3.4, name: '風船の子' }), E(21, 1, 5.5, { f: -70, coat: 0x8c3440, len: 0.36, flare: 1.12, hat: 'cloche', hatc: 0x4a2430, scarf: 0xe6d9bd, long: true, lead: 3.4, delay: 0.3, name: '子の母' }), E(33, -1, 1.5, { ...man, f: 60, item: 'broom', bend: 0.12, act: (t) => Math.sin(t * 2.6), coat: 0x3f4a5a, hat: 'beret', hatc: 0x23283a, lead: 2.8, name: '屋上の掃除の人' }),
  // 八階 みかん市
  E(94, -1, 1.55, { ...happi, bun: true, name: 'みかん市の売り子' }), E(111, 1, 0.7, { item: 'bag', coat: 0xd8c7a8, len: 0.34, flare: 1.15, hat: 'cloche', hatc: 0x7a5a3c, scarf: 0x35607a, long: true, f: 110, name: 'みかんを選ぶ人' }), E(121, 1, 1.6, { ...happi, hair: 0x5a5048, name: 'みかん市の親方' }), E(138, -1, 0.75, { f: -100, item: 'cane', coat: 0x3d4450, len: 0.42, hat: 'bowler', hatc: 0x1f1d20, scarf: 0x7a2f2a, beard: 0xd9d4ca, hair: 0xcfc9be, name: '老紳士' }),
  // 七階 食器
  E(214, -1, 0.7, { f: -80, nod: 0.25, coat: 0x5a4a6a, len: 0.34, flare: 1.12, bun: true, hair: 0x8a8278, item: 'arm', name: '茶碗を見る人' }), E(223, 1, 1.6, { ...girl, bun: true, name: '食器の店員' }), E(243, -1, 1.6, { ...girl, long: true, hair: 0x3a2016, name: '食器の店員（若い）' }),
  // 六階 洋服。人形の列に、本物の店員がひとり
  E(312, 1, 0.7, { f: 95, item: 'arm', coat: 0x74563a, len: 0.40, hat: 'fedora', hatc: 0x3c2e24, scarf: 0x9aa6ae, name: '背広を選ぶ人' }), E(330, -1, 0.75, { ...man, f: 40, item: 'pose', lead: 2.2, name: '人形にまざった店員' }), E(352, 1, 1.6, { ...man, beard: 0x3a2a20, name: '仕立て係' }),
  // 五階 家具。展示のこたつに入ってしまった客
  E(441, 1, 3.28, { up: -0.74, coat: 0x6a5844, len: 0.8, flare: 0.7, hat: 'knit', hatc: 0xb3402a, beard: 0x3a2a20, lead: 3.0, item: 'arm', name: 'こたつの客' }), E(442.15, 1, 2.35, { f: 175, up: -0.74, coat: 0x9a3b4a, len: 0.8, flare: 0.7, long: true, lead: 3.0, delay: 0.35, name: 'こたつの客（連れ）' }), E(458, 1, 1.0, { ...man, name: '家具の店員' }), E(471.5, -1, 3.35, { up: -0.74, coat: 0x4c6a5c, len: 0.8, flare: 0.7, hair: 0xcfc9be, bun: true, lead: 3.0, name: 'こたつのおばあさん' }), E(490, 1, 0.8, { f: 150, item: 'news', coat: 0x5c4636, len: 0.42, hat: 'fedora', hatc: 0x4a3c30, nod: 0.24, name: '新聞を読む人' }),
  // 吹き抜けの回廊（lv: 階）
  ...[[538, 1, 0, 0x8c3440], [541, 1, 0, 0x35506a], [532, -1, 0, 0x6a5844], [555, -1, 1, 0xc2a05a], [558, -1, 1, 0x4c6a5c], [563, 1, 1, 0x26324d], [572, 1, 2, 0xb8452c], [570, -1, 2, 0x5a6a7a], [580, 1, 3, 0x74563a]].map(([d, s, lv, coat], i) => ({ d, s, lv, f: -90 * s - 20 * s, coat, len: 0.36 + 0.05 * (i % 3), flare: 1.0 + 0.1 * (i & 1), hat: ['cloche', 'fedora', null, 'beret', 'knit'][i % 5], hatc: [0x4a2430, 0x2a2c34, 0, 0x23283a, 0xd9b45a][i % 5], scarf: 0xe6d9bd, long: i % 3 === 0, lead: 2.6 + (i % 3) * 0.2, delay: (i % 4) * 0.12, bend: 0.10, name: '回廊の客' })),
  // 一階
  { desk: true, ...girl, coat: 0x7a2430, hat: 'beret', hatc: 0x7a2430, bun: true, lead: 3.0, name: '案内係' }, E(603, 1, 1.65, { ...girl, coat: WHITE, trim: NAVY, long: true, name: '化粧品の店員' }), E(634, -1, 0.7, { f: -60, item: 'bag', coat: 0x46586e, len: 0.36, hat: 'cloche', hatc: 0x34405a, scarf: 0xd9b45a, long: true, name: '香水の客' }), E(646, 1, 1.65, { ...girl, coat: WHITE, trim: NAVY, bun: true, name: '化粧品の店員（奥）' }),
  // 地階
  E(713, -1, 1.7, { ...girl, coat: WHITE, apron: 0x33502f, hat: 'beret', hatc: WHITE, name: '和菓子の店員' }), E(722, 1, 0.7, { f: 100, item: 'suit', coat: 0x3a3f48, len: 0.40, hat: 'fedora', hatc: 0x23252e, name: 'お弁当の客' }), E(738, 1, 1.7, { ...man, coat: WHITE, apron: 0x7a2418, hat: 'beret', hatc: WHITE, name: '惣菜の店員' }), E(748, -1, 0.7, { f: -85, item: 'bag', coat: 0x9a3b4a, len: 0.34, flare: 1.15, hat: 'knit', hatc: 0xe9dcc0, scarf: 0xe9dcc0, name: '閉店まぎわの客' }),
  // 玄関のお見送り。新人だけ、顔を上げてしまう
  ...[765.5, 769, 772.5, 776, 779.5].flatMap((d, i) => [-1, 1].map((s) => (i === 3 && s > 0 ? { d, s, o: -1.9, f: -75, ...girl, long: true, hair: 0x5a3420, lead: 2.3, name: '新人' } : { d, s, o: -1.9, f: -90 * s, ...(i % 2 === (s > 0 ? 0 : 1) ? girl : man), bun: i % 2 === 0, bow: true, end: true, delay: 1.2 + i * 0.12 + (s > 0 ? 0.2 : 0), name: 'お見送りの店員' }))),
  // 前の通り
  { d: 801, lat: -7.4, f: 70, end: true, item: 'umb', umb: 0x7a2f4a, coat: 0x46586e, len: 0.36, hat: 'knit', hatc: 0xd9b45a, scarf: 0xd9b45a, name: '通りの人' }, { d: 803, lat: 8.0, f: -60, end: true, delay: 0.5, item: 'suit', coat: 0x5c4636, len: 0.42, hat: 'bowler', hatc: 0x201c1c, scarf: 0x7a2f2a, beard: 0x8a8278, name: '通りの紳士' }, { d: 790.4, lat: 12.6, f: -80, end: true, delay: 1.0, coat: 0x9a3b4a, len: 0.34, flare: 1.15, hat: 'cloche', hatc: 0x4a2430, scarf: 0xe6d9bd, long: true, leash: true, dogSide: -0.5, name: '通りの犬の人' },
  // エスカレーター（ride: [階段の番号, 左右, 0 上り / 1 下り]）
  ...[[1, 1, 0, 174, 0x35607a, 'cloche'], [1, -1, 0, 184, 0x5a4632, 'fedora'], [2, 1, 0, 276, 0x8c3440, 'cloche'], [2, 1, 0, 282, 0x4c6a5c, 'knit'], [2, -1, 1, 270, 0x3a3f48, 'bowler'], [3, -1, 0, 388, 0xc2a05a, 'beret'], [3, 1, 0, 397, 0x23283a, 'fedora'], [4, 1, 0, 536, 0xb8452c, 'knit'], [4, -1, 0, 548, 0x5a6a7a, 'cloche'], [4, 1, 0, 560, 0x34405a, 'fedora'], [5, -1, 0, 674, 0x9a3b4a, 'cloche'], [5, 1, 0, 682, 0x74563a, 'bowler']].map(([i, s, j, d, coat, hat], k) => ({ ride: [i, s, j], d, s, f: j ? 0 : 180, coat, len: 0.36 + 0.04 * (k % 3), flare: 1 + 0.12 * (k & 1), hat, hatc: 0x2a2420, scarf: 0xe6d9bd, item: k % 4 === 0 ? 'bag' : k % 4 === 2 ? 'suit' : undefined, long: hat === 'cloche', lead: 2.4, name: 'エスカレーターの客' })),
];
// 台を置かずに空けておく所 [左右, d, 横ずれ]
export const GAPS = (c) => CAST.filter((o) => o.o !== undefined).map((o) => [o.s, o.d, c.hw(o.d) + o.o]);

class Guest extends Person {
  constructor(m, o) { super(m, o); this.k = 0; }
  reset() { super.reset(); this.k = 0; }
  step(dt, sim, c, time, early) {
    super.step(dt, sim, c, time, early); const o = this.o; if (!o.bow) return;
    const ahead = this.d + sim.p[2], near = sim.state === 'run' || sim.state === 'finish' || sim.state === 'stop', on = near && ahead < 52 && this.t < T3 - 0.25; this.k = damp(this.k, on ? 1 : 0, on ? 3.4 : 7, dt); const k = smooth(0, 1, this.k), T = this.torso.rotation, H = this.head.rotation; T.x = lerp(T.x, 0.98, k); T.y *= 1 - k; T.z *= 1 - k; H.x = lerp(H.x, 0.34, k); H.y *= 1 - k; for (let i = 0; i < 2; i++) { const a = this.arm[i]; a.a.rotation.x = lerp(a.a.rotation.x, -0.98, k); a.a.rotation.z = lerp(a.a.rotation.z, (i ? -1 : 1) * 0.16, k); a.f.rotation.x = lerp(a.f.rotation.x, -0.22, k); } this.root.position.z = -0.10 * k;
  }
}
export class People {
  constructor(course, S) {
    this.c = course; this.group = new THREE.Group(); const m = (this.mat = figureMaterial(BONES)); this.t = 0;
    this.list = CAST.map((q) => { const o = { ...q }; let c = course; if (o.desk) { const [d, lat, s] = S.desk; Object.assign(o, { d, lat, f: -90 * s }); } else if (o.lv !== undefined) { const lat = o.s * 12.72, d = Math.max(o.d, S.ds[o.lv] + 1); Object.assign(o, { d, lat: lat - course.cx(d), up: S.levels[o.lv] - course.floor(d) }); } else if (o.ride) { const [i, s, j] = o.ride, st = STAIRS[i], off = (d) => s * (course.hw(d) + 0.30 + (j ? 2.12 : 0.62) + 0.575), y = (d) => course.at(course.HA, d) + 0.34; c = { th: () => 0, pos: (d) => [course.cx(d) + off(d), 0, -d], height: (x, z) => y(-z) }; o.span = [st.d0 + 1.2, st.d1 - 1.0]; o.v = j ? 0.38 : -0.38; } else if (o.s) o.lat = o.s * (course.hw(o.d) + o.o); const p = new Guest(m, o); p.cc = c; this.group.add(p.g); if (p.dog) this.group.add(p.dog.g, p.dog.lead); p.bake(this.group, m); p.place(c); return p; });
  }
  reset() { for (const p of this.list) { p.reset(); p.place(p.cc); } }
  update(dt, sim, cam, back) {
    this.t += dt; for (const p of this.list) {
      const o = p.o; if (o.ride) { const [a, b] = o.span, L = b - a; p.s += o.v * dt; const x = (((o.d + p.s - a) % L) + L) % L + a; p.s = x - o.d; p.place(p.cc); }
      const z = p.g.position.z - cam.z, v = z < (back ? 60 : 9) && z > -88; p.g.visible = p.mesh.visible = v; if (p.dog) p.dog.g.visible = p.dog.lead.visible = v; if (v || p.t >= 0) p.step(dt, sim, p.cc, this.t, this.early || 0);
    }
  }
}
// 動かない人形を、まとめて1つの形に
export function buildDummies(list, key) {
  const R = rng(9), G = new THREE.Group(), mat = figureMaterial(); mat.defines.FIXG = 1; const bag = new Map(), sk = 0xddd2c0, C = [0x23283a, 0x8c3440, 0x3a3f48, 0xd8c7a8, 0x5a4632, 0x35607a, 0x2d3d34, 0xb98a4a, 0x1f2024, 0x5a4a6a], hats = ['fedora', 'cloche', 'bowler', 'cloche', null, 'beret'];
  for (const u of list) { const i = u.i, lady = i & 1, p = new Person(mat, { coat: C[i % 10], trim: lady ? 0xe6d9bd : 0x16161a, len: lady ? 0.34 : 0.46, flare: lady ? 1.16 : 0.92, hat: hats[i % 6], hatc: C[(i + 4) % 10], scarf: 0xe6d9bd, skin: sk, hair: sk, glove: sk, pants: lady ? sk : 0x23252e, boot: 0x1a1412 }); p.eye.visible = p.brow.visible = false; const a = [[[-0.10, 0.12, -0.25], [0.08, -0.14, -0.18]], [[0.05, 0.42, -1.55], [0.02, -0.12, -0.10]], [[-0.35, 0.16, -0.65], [0.15, -0.30, -0.20]]][i % 3]; p.arm.forEach((q, k) => { q.a.rotation.set(a[k][0], 0, -a[k][1]); q.f.rotation.x = a[k][2]; }); p.head.rotation.set(-0.06, (R() - 0.5) * 0.7, 0); p.torso.rotation.y = (R() - 0.5) * 0.2; p.g.position.set(u.x, u.y, u.z); p.g.rotation.y = u.yaw; p.g.updateMatrixWorld(true);
    const L = []; p.g.traverse((o) => { if (o.isMesh && o.visible) { const g = o.geometry.clone().applyMatrix4(o.matrixWorld); g.setAttribute('aG', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(u.y), 1)); L.push(g); } }); const k = u.st ? 'st' : key(-u.z); if (!bag.has(k)) bag.set(k, []); bag.get(k).push(...L); }
  for (const [k, L] of bag) { const m = new THREE.Mesh(merge(L), mat); m.userData.k = k; G.add(m); } return G;
}
