// 川下りの絵、ひとそろい。街・百貨店と同じ口に、しぶき（spray）と日当たり（vis）を足した物
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { U, RSUN } from '../common.js';
import { makePuff } from '../textures.js';
import { Forest, rockGeo } from '../trees.js';
import { Trail } from '../snow.js';
import { Spray } from '../spray.js';
import { surfaceMaterial, thingMaterial, RU, FOG } from './mat.js';
import { buildLand, buildSurface, riverMaps, Shade, curtain, icicles } from './land.js';
import { buildSky, buildPeaks, buildMist } from './air.js';
import { buildThings, buildWheel } from './things.js';
import { Gates } from './gates.js';
import { People } from './people.js';
import { clamp, damp, lerp, smooth, noise2, rng } from '../../noise.js';

class RiverTrail extends Trail { // aI: その場所が氷か
  constructor(c, mat) { super(c, 2600, 1.06, mat); const a = (this.I = new THREE.BufferAttribute(new Float32Array(this.max * this.W), 1)); a.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('aI', a); }
  add(x, z, rx, rz, slip, alpha) { const r = this.n; super.add(x, z, rx, rz, slip, alpha * smooth(20, 30, -z)); if (this.n === r) return; const v = this.c.iceAt(x, -z); for (let k = 0; k < this.W; k++) this.I.setX(r * this.W + k, v); this.I.addUpdateRange(r * this.W, this.W); this.I.needsUpdate = true; RU.uHead.value = this.s; }
}
const RECT = [-95, 90, 200, 1170];
export class RiverView {
  constructor(course, cloud, q, renderer, scene) {
    const c = (this.c = course), G = (this.group = new THREE.Group()); this.q = q; this.cloud = cloud; this.rect0 = U.uBakeRect.value.clone(); U.uBakeRect.value.set(...RECT); RU.uHead.value = 0; const R = rng(5);
    this.sky = buildSky(cloud); this.puff = makePuff(); G.add(this.sky, buildPeaks(c, q, cloud));
    // 岩: 川の中の物と、岸のかざり
    const rk = c.objects.filter((o) => o.type === 'rock' || o.type === 'ice').map((o) => ({ ...o, r: o.type === 'ice' ? o.r : o.r * 1.0 })), deco = []; for (let d = -20; d < 800; d += 2.3 + R() * 2.4) for (const s of [-1, 1]) { if (R() < 0.35) continue; const hw = c.hw(d), lat = s * (hw + 0.15 + R() * R() * 3.2), e = 0.30 + R() * R() * 1.1; if (d < 30 && Math.abs(lat) < hw + 1.8) continue; const p = c.pos(d, lat); if (Math.abs(c.ground(p[0] + 0.6, p[2]) - c.ground(p[0] - 0.6, p[2])) > 0.85) continue; deco.push({ x: p[0], y: Math.max(c.ground(p[0], p[2]), c.water(d) - 0.1) - e * 0.15, z: p[2], d, lat, s: e, r: e * 0.95, rot: R() * 6, v: R() * 3 | 0 }); }
    const maps = (this.maps = riverMaps(c, [...rk, ...deco.filter((o) => Math.abs(o.lat) < c.hw(o.d) + 0.9)])); RU.uRiver.value = maps[0]; RU.uRiver2.value = maps[1];
    this.land = buildLand(c, surfaceMaterial('land')); this.water = buildSurface(c, surfaceMaterial('river')); this.land.traverse((o) => { o.renderOrder = 2; }); this.water.traverse((o) => { o.renderOrder = 3; }); G.add(this.land, this.water);
    const mat = (this.mat = thingMaterial()), ice = thingMaterial({ kind: 'ice' }), rock = thingMaterial({ kind: 'rock' }), sg = thingMaterial({ sign: true });
    { const X = new THREE.Matrix4(), geo = [1, 2, 3].map((s) => { const g = rockGeo(s); g.deleteAttribute('uv'); g.deleteAttribute('normal'); const m = mergeVertices(g, 1e-3); m.computeVertexNormals(); g.dispose(); return m; }), L = [...rk.filter((o) => o.type === 'rock'), ...deco], cut = [-90, 90, 200, 300, 440, 560, 700, 1100]; for (let k = 0; k < cut.length - 1; k++) for (let v = 0; v < 3; v++) { const M = L.filter((o) => o.v % 3 === v && o.d >= cut[k] && o.d < cut[k + 1]); if (!M.length) continue; const m = new THREE.InstancedMesh(geo[v], rock, M.length); M.forEach((o, i) => m.setMatrixAt(i, X.compose(new THREE.Vector3(o.x, o.y - (o.mid !== undefined ? 0.10 : 0) * o.s, o.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, o.rot, 0)), new THREE.Vector3(o.s, o.s * 1.02, o.s)))); m.computeBoundingSphere(); G.add(m); }
      const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 + 0.28 * noise2(p.getX(i) * 2, p.getY(i) * 2 + p.getZ(i) * 3, 5); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } g.computeVertexNormals(); g.deleteAttribute('uv'); const n = p.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 ? 0 : 0.35)), 3)); g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n), 1)); const I = []; for (const o of rk) if (o.type === 'ice') for (let k = 0; k < 4; k++) { const a = o.rot + k * 1.7, s = o.r * (k ? 0.45 + 0.25 * R() : 0.95), r = k ? o.r * 0.85 : 0; I.push([o.x + Math.cos(a) * r, o.y + s * 0.35, o.z + Math.sin(a) * r, s, a]); } const m = new THREE.InstancedMesh(g, ice, I.length); I.forEach((o, i) => m.setMatrixAt(i, X.compose(new THREE.Vector3(o[0], o[1], o[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(o[4], o[4] * 2, 0.4)), new THREE.Vector3(o[3], o[3] * 1.15, o[3])))); m.computeBoundingSphere(); G.add(m); }
    // 氷瀑と、氷の回廊
    const cv = (seed, k, f) => (S, h, H) => clamp((0.55 + 1.5 * noise2(S * 0.075, seed, 21) + 0.35 * noise2(S * 0.25, h * 0.08, 22 + seed)) * k * f(S), 0, 1.15), a = (d) => c.arc(d), env = (d0, d1, e = 6) => { const s0 = a(d0), s1 = a(d1); return (S) => smooth(s0, s0 + e, S) * (1 - smooth(s1 - e, s1, S)); };
    let falls; for (const [s, d0, d1, k, sd] of [[1, 206, 284, 1.55, 1], [-1, 443, 538, 1.45, 2], [1, 443, 538, 1.55, 3], [1, 60, 130, 0.75, 4], [1, 312, 344, 0.9, 5], [-1, 552, 580, 0.9, 6], [1, 552, 578, 0.8, 7]]) { const g = curtain(c, s, d0, d1, cv(sd, k, env(d0, d1)), sd); falls = falls || g; G.add(new THREE.Mesh(g, ice)); }
    const T = (this.things = buildThings(c, mat, sg)); RU.uSign.value = T.tex; sg.uniforms.uSign = { value: T.tex }; G.add(T.group); this.wheel = buildWheel(T.wheel, mat); G.add(this.wheel);
    { const m = new THREE.Mesh(T.pool, new THREE.ShaderMaterial({ defines: { RIVER: 1 }, uniforms: { uTime: U.uTime, uSnowTex: U.uSnowTex }, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform sampler2D uSnowTex; uniform float uTime; varying vec3 vW; void main(){ vec3 V=normalize(cameraPosition-vW); vec4 a=texture2D(uSnowTex,vW.xz/1.9+uTime*0.02), b=texture2D(uSnowTex,vW.zx/0.8-uTime*0.03); vec3 N=normalize(vec3(a.x+b.x-1.0,2.6,a.y+b.y-1.0)); float f=0.03+0.9*pow(1.0-max(dot(N,V),0.0),4.0); gl_FragColor=vec4(mix(vec3(0.16,0.33,0.32)*(0.8+0.5*a.b),vec3(0.75,0.72,0.72),f),1.0); }' })); G.add(m); }
    // つらら
    const D = T.drip; for (let k = 0; k < 8; k++) { const L = D.filter((p) => { const d = -p[2]; return d >= k * 115 - 60 && d < k * 115 + 55; }); if (L.length) G.add(icicles(L, ice)); }
    // 木
    const objs = [], bad = (d, o, s) => d < 34 && o < (s > 0 ? 13 : 7) || s < 0 && d > 382 && d < 424 && o < 15 || s < 0 && d > 638 && d < 668 && o < 13 || s > 0 && d > 580 && d < 603 && o < 6 || d > 406 && d < 422 && o < 14 || d > 795 && d < 808 && o < 12, lake = (d) => (d > 812 ? 6 : 0); const N = [700, 950, 1300, 1600][q]; for (let i = 0; i < N * 3 && objs.length < N; i++) { const d = -80 + R() * 1130, s = R() < 0.5 ? -1 : 1, o = 2.2 + 120 * R() ** 1.7 + lake(d), hw = c.hw(d), lat = s * (hw + o); if (bad(d, o, s)) continue; const p = c.pos(d, lat), y = c.ground(p[0], p[2]), gx = (c.ground(p[0] + 1, p[2]) - c.ground(p[0] - 1, p[2])) / 2; if (Math.abs(gx) > 0.95 || y < c.water(d) + 0.5 || noise2(p[0] * 0.03, d * 0.03, 61) < -0.28) continue; objs.push({ type: 'fir', x: p[0], y, z: p[2], d, s: (0.62 + R() * 0.75) * (o < 6 ? 0.72 : 1), rot: R() * 6.28, v: R() * 3 | 0 }); }
    const solid = objs.slice().sort((x, y) => x.d - y.d), wood = { objects: objs, solid, normal: (x, z, o, e = 1) => { const nx = c.ground(x - e, z) - c.ground(x + e, z), nz = c.ground(x, z - e) - c.ground(x, z + e), l = 1 / Math.hypot(nx, 2 * e, nz); o[0] = nx * l; o[1] = 2 * e * l; o[2] = nz * l; return o; } };
    this.shade = new Shade(c, RECT); this.forest = new Forest(wood, renderer, scene, q, { sun: RSUN, back: 'vec3(1.0,0.72,0.42)', place: 'RIVER' }); G.add(this.forest.group); this.forest.bakeShadows(renderer, [], this.shade.tex);
    // 朝もや
    const M = []; for (let i = 0, n = [40, 70, 110, 140][q]; i < n; i++) { const d = 34 + R() * 800, hw = c.hw(d), g = c.iceAt(c.cx(d), d); if (g > 0.5 && R() < 0.6) continue; const p = c.pos(d, (R() * 2 - 1) * hw), z = 1.8 + R() * 2.6; M.push([p[0], c.water(d) + 0.35 + R() * 0.5, p[2], z, 0.13 + R() * 0.11, 0]); } for (const [d, n] of [[204, 10], [361, 9], [616, 16], [772, 8]]) for (let i = 0; i < n; i++) { const e = d + (R() - 0.6) * 16, p = c.pos(e, (R() * 2 - 1) * c.hw(e) * 0.9); M.push([p[0], c.water(e) + 0.3, p[2], 1.3 + R() * 1.6, 0.20, 0.9]); }
    G.add(buildMist([...M, ...T.mist], this.puff));
    this.spray = new Spray(q, 'RIVER'); G.add(this.spray.group); this.gates = new Gates(c); this.gates.spray = this.spray; G.add(this.gates.group); T.falls = falls.attributes.position; this.people = new People(c, T, mat); this.people.spray = this.spray; G.add(this.people.group);
    this.trail = new RiverTrail(c, surfaceMaterial('trail')); G.add(this.trail.mesh); this.out = 1; this.flk = 0.6; this.gr = (x, z) => c.height(x, z); this.sunV = 1;
    { const g = new THREE.BufferGeometry(), at = { position: 3, normal: 3, aT: 4, aDir: 2, aI: 1 }; for (const k in at) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(at[k] * 3), at[k])); const m = new THREE.Mesh(g, this.trail.mesh.material); m.frustumCulled = false; m.receiveShadow = true; G.add(m); } // 跡の塗りの支度を、滑り出す前にすませる
  }
  slope(d) { return (this.c.water(d + 0.6) - this.c.water(d - 0.6)) / 1.2; }
  on(e, sim, fx) { const d = -sim.p[2]; if (d < 24) return; this.spray.on(e, sim, this.c.iceAt(e.x ?? sim.p[0], -(e.z ?? sim.p[2])), -this.slope(d), fx); }
  vis(p) { return this.shade.at(p[0], p[2]) * this.forest.sunAt(p[0], p[1] + 0.5, p[2]); }
  update(dt, p, sun, cam, sim, hemi, fx) {
    const d = -p[2], back = sim.state === 'finish' || sim.state === 'stop' || sim.state === 'ready'; this.out = 1 - smooth(18, 27, d); const c = this.c;
    this.spray.step(dt, sim, sim.ice ?? 0, d < 25 ? false : this.gr, fx); this.wheel.rotation.x -= dt * 0.75; this.gates.update(dt, sim); this.people.update(dt, sim, cam, back); this.land.lod(cam.z, true); void c;
    this.lastCam = cam;
  }
  beforeDraw(cam, dir) { this.forest.update(cam, dir); }
  sunDir(o) { return o.copy(RSUN); }
  envScene() { const s = new THREE.Scene(), k = buildSky(this.cloud); k.material.uniforms.uDisc.value = 0; s.add(k); const g = new THREE.Mesh(new THREE.CircleGeometry(60, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.34, 0.46, 0.54) })); g.rotation.x = -Math.PI / 2; g.position.y = -3; s.add(g); return s; }
  dispose() { const seen = new Set(), kill = (x) => { if (x && x.dispose && !seen.has(x)) { seen.add(x); x.dispose(); } }; this.group.traverse((o) => { kill(o.geometry); for (const m of o.material ? [].concat(o.material) : []) kill(m); if (o.isInstancedMesh) o.dispose(); }); for (const t of [...this.maps, this.shade.tex, this.puff, this.things.tex, this.forest.impRT, this.forest.bakeRT, this.forest.branch]) kill(t); for (const g of [...this.forest.firG, ...this.forest.juG, ...this.forest.juL, ...this.forest.roG]) kill(g); for (const k of ['uRiver', 'uRiver2', 'uSign']) RU[k].value = null; U.uBake.value = null; U.uBakeRect.value.copy(this.rect0); }
}
export { FOG };
