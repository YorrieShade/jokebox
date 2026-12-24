// 坂の街の絵、ひとそろい。雪山の build() と入れ替わりで作り、離れるときは全部捨てる
import * as THREE from 'three';
import { U, TSUN } from '../common.js';
import { dataTex } from '../textures.js';
import { Street } from './street.js';
import { buildGround } from './ground.js';
import { townMaterial, groundMaterial, FOG } from './mat.js';
import { buildSky, buildSea, buildHills, buildHalos, buildBulbs } from './air.js';
import { Gates } from './gates.js';
import { People } from './people.js';
import { Trail } from '../snow.js';
import { damp, rng, noise2 } from '../../noise.js';

export class TownView {
  constructor(course, cloud, q) {
    this.c = course; const G = (this.group = new THREE.Group()), S = (this.st = new Street(course, q));
    const lt = (this.lt = dataTex(S.pix, S.lw, S.lh, { repeat: false, aniso: 4 })); S.pix = null; U.uLight.value = lt; U.uLightRect.value.set(...S.rect);
    this.sky = buildSky(cloud); G.add(this.sky, buildHills(course, q), buildSea(course, cloud));
    this.mat = townMaterial(S.signs.tex); this.near = []; for (const [k, b] of S.bags) { if (!b.n) continue; const g = b.geometry(); b.P = b.N = null; const m = new THREE.Mesh(g, this.mat); m.name = k; G.add(m); if (k[0] !== 'f') this.near.push(m); } S.bags = null;
    this.ground = buildGround(course); G.add(this.ground);
    G.add(buildHalos([...S.lamps.map((l) => [l.x, l.y, l.z, 1.5, 1]), ...S.L.halo]), buildBulbs(S.bulbs));
    this.gates = new Gates(course); G.add(this.gates.group); this.people = new People(course, S); G.add(this.people.group);
    // 先に通った車輪と足の跡
    const tm = (this.tm = groundMaterial('trail')); this.trail = new Trail(course, 2600, 1.06, tm); G.add(this.trail.mesh);
    this.lamp = [0, 0, 0]; this.dir = new THREE.Vector3(0.2, 1, 0.4); this.beam();
  }
  // 灯台の光。ゆっくり回る
  beam() { const b = this.st.beacon; const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=position.xy; vec4 mv=modelViewMatrix*vec4(0.0,0.0,0.0,1.0); mv.xy+=position.xy*vec2(26.0,26.0); gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying vec2 v; uniform float k; void main(){ float r=length(v*2.0); gl_FragColor=vec4(vec3(1.0,0.86,0.60)*(exp(-r*r*30.0)*2.0+pow(max(0.0,1.0-r),3.0)*0.5)*k,1.0); }' }); const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); o.position.set(...b); o.frustumCulled = false; o.renderOrder = 13; this.group.add(o); this.bk = m.uniforms.k; }
  // こたつに当たる明かり: 強さは地図から、向きは近くの街灯から
  update(dt, p, sun, cam, sim) {
    for (const m of this.near) { const g = m.geometry, s = g.boundingSphere, far = Math.hypot(s.center.x - cam.x, s.center.z - cam.z) - s.radius > 45; if (far !== m.userData.far) { m.userData.far = far; g.setDrawRange(0, far ? g.userData.main : Infinity); } } // 遠い家は、桟や棚の細工をはぶく
    const S = this.st, l = S.sample(p[0], p[2]), v = this.lamp; for (let i = 0; i < 3; i++) v[i] = damp(v[i], l[i], 9, dt);
    U.uLamp.value.set(0.30 + v[0] * 0.30, 0.20 + v[1] * 0.30, 0.17 + v[2] * 0.32);
    let x = 0, y = 0, z = 0, w = 0; for (const q of S.lamps) { const dz = q.z - p[2]; if (dz > 14 || dz < -14) continue; const dx = q.x - p[0], r2 = dx * dx + dz * dz; if (r2 > 200) continue; const k = 1 / (2 + r2 * r2 * 0.02); x += dx * k; y += (q.y - p[1] - 0.6) * k; z += dz * k; w += k; }
    if (w > 0) { const n = Math.hypot(x, y, z) || 1, a = 1 - Math.exp(-6 * dt); this.dir.x += (x / n - this.dir.x) * a; this.dir.y += (Math.max(0.5, y / n) - this.dir.y) * a; this.dir.z += (z / n - this.dir.z) * a; }
    sun.intensity = 0.7 + 2.3 * Math.min(1.6, v[0]);
    const t = U.uTime.value * 0.9 % 6.283; this.bk.value = Math.pow(Math.max(0, Math.cos(t)), 40) * 1.6 + 0.12;
    this.gates.update(dt, sim); this.people.update(dt, sim, cam);
  }
  sunDir(o) { return o.copy(this.dir).normalize(); }
  dispose() { const seen = new Set(), kill = (x) => { if (x && x.dispose && !seen.has(x)) { seen.add(x); x.dispose(); } }; this.group.traverse((o) => { kill(o.geometry); for (const m of o.material ? [].concat(o.material) : []) kill(m); if (o.isInstancedMesh) o.dispose(); }); kill(this.lt); kill(this.st.signs.tex); U.uLight.value = null; }
}
export { FOG };
