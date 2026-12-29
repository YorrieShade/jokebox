// 夏祭りの終わった海辺の坂の絵、ひとそろい。ほかのコースと同じ口を持つ
import * as THREE from 'three';
import { U, MOON } from '../common.js';
import { dataTex } from '../textures.js';
import { Trail } from '../snow.js';
import { Spray } from '../spray.js';
import { festMaterial, figureMaterial, groundMaterial, FU, FOG } from './mat.js';
import { Street, Things, buildTrees } from './street.js';
import { buildGround } from './ground.js';
import { buildSky, buildSea, buildHills, buildFarLights, farLights, Firework } from './sea.js';
import { Lit, Lanterns, Gates, buildHalos, buildStreaks, makePaper } from './lanterns.js';
import { People } from './people.js';
import { damp, clamp, rng } from '../../noise.js';

class FestTrail extends Trail { // aI: 海の上なら 1（航跡の泡になる）
  constructor(c, mat) { super(c, 2600, 1.06, mat); const a = (this.I = new THREE.BufferAttribute(new Float32Array(this.max * this.W), 1)); a.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('aI', a); }
  add(x, z, rx, rz, slip, alpha) { const r = this.n; super.add(x, z, rx, rz, slip, alpha); if (this.n === r) return; const v = this.c.wet(x, -z); for (let k = 0; k < this.W; k++) this.I.setX(r * this.W + k, v); this.I.addUpdateRange(r * this.W, this.W); this.I.needsUpdate = true; FU.uHead.value = this.s; }
}
export class FestView {
  constructor(course, cloud, q) {
    const c = (this.c = course), G = (this.group = new THREE.Group()), S = (this.st = new Street(course, q)); this.q = q; this.cloud = cloud; FU.uHead.value = 0; this.rect0 = U.uLightRect.value.clone();
    this.lt = [S.pix, S.pix2].map((p) => dataTex(p, S.lw, S.lh, { repeat: false, aniso: 4 })); S.pix = S.pix2 = null; U.uLight.value = this.lt[0]; U.uLight2.value = this.lt[1]; U.uLightRect.value.set(...S.rect); FU.uSign.value = S.signs.tex; FU.uPaper.value = this.paper = makePaper();
    this.lit = new Lit(c); this.sky = buildSky(cloud); G.add(this.sky, buildHills(c, q)); this.sea = buildSea(c, cloud, q); G.add(this.sea);
    const mat = (this.mat = festMaterial()), fig = figureMaterial(); this.near = []; for (const [k, b] of S.bags) { if (!b.n) continue; const g = b.geometry(); b.P = b.N = null; const m = new THREE.Mesh(g, mat); m.name = k; G.add(m); this.near.push(m); } S.bags = null;
    this.ground = buildGround(c); G.add(this.ground, buildTrees(S.trees, fig)); this.things = new Things(S.small, S.signs, mat); G.add(this.things.group);
    this.lan = new Lanterns(S.lan, S.floats); G.add(this.lan.group, buildHalos(S.halo)); const far = farLights(c); G.add(buildFarLights(far), buildStreaks([...S.streak, ...far.filter((_, i) => i % 4 === 1).map((p) => [p[0], p[1], p[2], 0.8, -999, 1])], c.sea, cloud));
    this.gates = new Gates(c, this.lit); this.gates.cue = (i) => this.cues.push({ type: 'wave', n: i }); G.add(this.gates.group); this.people = new People(c, S); G.add(this.people.group);
    this.spray = new Spray(q, 'FEST', 'vec3(0.34,0.44,0.52)'); G.add(this.spray.group); this.fire = new Firework([c.px + 62, c.sea + 210, -30], q); G.add(this.fire.mesh);
    this.trail = new FestTrail(c, groundMaterial('trail')); G.add(this.trail.mesh); this.gr = (x, z) => c.height(x, z); this.cues = []; this.lamp = [0, 0, 0]; this.dir = new THREE.Vector3().copy(MOON); this.out = 0.4; this.flk = 0; this.gust = 0; this.done = 0;
    { const g = new THREE.BufferGeometry(), at = { position: 3, normal: 3, aT: 4, aDir: 2, aI: 1 }; for (const k in at) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(at[k] * 3), at[k])); const m = new THREE.Mesh(g, this.trail.mesh.material); m.frustumCulled = false; m.receiveShadow = true; G.add(m); } // 跡の塗りの支度を、滑り出す前にすませる
  }
  on(e, sim, fx) { if (e.type === 'hit' && e.obj) this.things.hit(e.obj, e.v, sim); const x = e.x ?? sim.p[0], z = e.z ?? sim.p[2]; if (this.c.wet(x, -z)) this.spray.on(e, sim, 0, 0, fx); }
  update(dt, p, sun, cam, sim, hemi, fx) {
    for (const m of this.near) { const g = m.geometry, s = g.boundingSphere, far = Math.hypot(s.center.x - cam.x, s.center.z - cam.z) - s.radius > 40; if (far !== m.userData.far) { m.userData.far = far; g.setDrawRange(0, far ? g.userData.main : Infinity); } }
    const d = -p[2], back = sim.state === 'finish' || sim.state === 'stop' || sim.state === 'ready', v = this.lamp, l = this.st.sample(p[0], p[2], this.lit.at(d)), up = Math.max(0, p[1] - this.c.height(p[0], p[2])), hk = Math.exp(-up * 0.10); for (let i = 0; i < 3; i++) v[i] = damp(v[i], l[i] * hk, 9, dt);
    U.uLamp.value.set(0.15 + v[0] * 0.30, 0.15 + v[1] * 0.30, 0.17 + v[2] * 0.30); const w = clamp(v[0] / 1.1, 0, 1), a = 1 - Math.exp(-5 * dt);
    this.dir.x += (MOON.x * (1 - w) + 0.18 * w - this.dir.x) * a; this.dir.y += (Math.max(0.42, MOON.y) * (1 - w) + 0.95 * w - this.dir.y) * a; this.dir.z += (MOON.z * (1 - w) + 0.30 * w - this.dir.z) * a; sun.color.setRGB(0.50 + 0.50 * w, 0.66 - 0.08 * w, 0.88 - 0.60 * w); sun.intensity = 1.1 + 2.0 * Math.min(1.5, v[0]);
    const g = this.gates; FU.uGust.value = damp(FU.uGust.value, clamp((sim.speed - 5) / 16, 0, 1) * (sim.state === 'run' ? 1 : 0), 5, dt);
    this.spray.step(dt, sim, 0, sim.wet > 0.5 ? this.gr : false, fx); g.update(dt, sim); this.things.step(dt); this.people.update(dt, sim, cam, back);
    if (sim.state === 'stop') { const t0 = this.done; this.done += dt; if (t0 < 2.2 && this.done >= 2.2) this.fire.start(); } else if (this.done) { this.done = 0; this.fire.reset(); this.things.reset(); } const q = this.fire.step(dt); if (q) this.cues.push({ type: q }); if (this.people.don) this.cues.push({ type: 'taiko', v: this.people.don * Math.exp(-(((d - 427) / 130) ** 2)) });
  }
  sunDir(o) { return o.copy(this.dir).normalize(); }
  envScene() { const s = new THREE.Scene(), k = buildSky(this.cloud); s.add(k); const add = (g, r, gg, b, x, y, z) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(r, gg, b) })); m.position.set(x, y, z); s.add(m); return m; }; add(new THREE.CircleGeometry(60, 24), 0.085, 0.060, 0.045, 0, -3, 0).rotation.x = -Math.PI / 2; const R = rng(4); for (let i = 0; i < 26; i++) { const a = R() * 6.283, h = 1.5 + R() * 5; add(new THREE.SphereGeometry(0.55, 8, 6), 3.2, 1.15, 0.34, Math.cos(a) * 9, h, Math.sin(a) * 9); } return s; }
  dispose() { const seen = new Set(), kill = (x) => { if (x && x.dispose && !seen.has(x)) { seen.add(x); x.dispose(); } }; this.group.traverse((o) => { kill(o.geometry); for (const m of o.material ? [].concat(o.material) : []) kill(m); if (o.isInstancedMesh) o.dispose(); }); for (const t of [...this.lt, this.st.signs.tex, this.paper, this.lit.tex]) kill(t); for (const k of ['uSign', 'uPaper']) FU[k].value = null; U.uLight.value = U.uLight2.value = U.uLit.value = null; U.uFlash.value = 0; U.uLightRect.value.copy(this.rect0); }
}
export { FOG };
