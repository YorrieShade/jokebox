// 灯の門: 道の両わきに立つ一対の提灯。あいだを通ると、ふわりと火が入る
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { figureMaterial } from './mat.js';
import { U } from '../common.js';
import { damp } from '../../noise.js';

// 色と光る強さを付けて、まとめる
export const paint = (g, col, e = 0) => { const n = g.attributes.position.count, c = new Float32Array(n * 3), q = new THREE.Color(col); for (let i = 0; i < n; i++) c.set([q.r, q.g, q.b], i * 3); const o = g.index ? g : g; o.setAttribute('color', new THREE.BufferAttribute(c, 3)); o.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n).fill(e), 1)); if (o.attributes.uv) o.deleteAttribute('uv'); return o; };
export const merge = (L) => mergeGeometries(L.map((g) => (g.index ? g : (() => { g.setIndex([...Array(g.attributes.position.count).keys()]); return g; })())));

export class Gates {
  constructor(course) {
    this.c = course; this.group = new THREE.Group(); const P = (this.P = course.gates.flatMap((g) => g.poles.map((p, i) => ({ p, g, alt: i > 1, k: 0, sw: 0, sv: 0 })))), n = P.length;
    const post = merge([paint(new THREE.CylinderGeometry(0.032, 0.042, 2.75, 8).translate(0, 1.275, 0), 0x2a1c14), paint(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6).rotateZ(Math.PI / 2).translate(0.27, 2.52, 0), 0x2a1c14), paint(new THREE.CylinderGeometry(0.10, 0.13, 0.12, 10).translate(0, 0.05, 0), 0x55504c), paint(new THREE.SphereGeometry(0.075, 10, 6, 0, 6.3, 0, 1.6).scale(1, 0.7, 1).translate(0, 2.64, 0), 0xe6ecf6)]);
    // 提灯: 竹ひごの段のついた、つぶれた玉
    const prof = []; for (let i = 0; i <= 26; i++) { const t = i / 26, a = (t - 0.5) * Math.PI * 0.86; prof.push(new THREE.Vector2(0.235 * Math.cos(a) * (1 + 0.022 * Math.cos(i * Math.PI)), 0.30 * Math.sin(a) / Math.sin(Math.PI * 0.43))); }
    const lan = merge([paint(new THREE.LatheGeometry(prof, 20), 0xa8281a, 1), paint(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 12).translate(0, 0.315, 0), 0x120d0b), paint(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 12).translate(0, -0.315, 0), 0x120d0b), paint(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 4).translate(0, 0.40, 0), 0x120d0b), paint(new THREE.CylinderGeometry(0.004, 0.022, 0.16, 6).translate(0, -0.42, 0), 0xb08a3a)]);
    { const g = lan.attributes, c = g.color, y = g.position; for (let i = 0; i < c.count; i++) if (g.aE.getX(i) > 0 && Math.abs(y.getY(i)) < 0.062) c.setXYZ(i, 0.95, 0.72, 0.42); }  // まんなかの白い帯
    const mat = (this.mat = figureMaterial()); this.post = new THREE.InstancedMesh(post, mat, n); this.lan = new THREE.InstancedMesh(lan, mat, n); this.group.add(this.post, this.lan); for (const m of [this.post, this.lan]) m.frustumCulled = false;
    this.col = new THREE.Color(0.1, 0, 0); for (let i = 0; i < n; i++) { this.lan.setColorAt(i, this.col); this.post.setColorAt(i, this.col); }
    // にじみ
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.H = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aP', this.H); g.instanceCount = n;
    this.halo = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 aP; varying vec2 v; varying float k; void main(){ v=position.xy; vec4 mv=viewMatrix*vec4(aP.xyz,1.0); float d=-mv.z; k=aP.w*exp(-d*0.004)*smoothstep(0.8,3.0,d); mv.xy+=position.xy*(1.5+d*0.012); gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying vec2 v; varying float k; void main(){ float r=length(v); gl_FragColor=vec4(vec3(1.0,0.36,0.14)*pow(max(0.0,1.0-r),2.4)*0.52*k,1.0); }' })); this.halo.frustumCulled = false; this.halo.renderOrder = 12; this.group.add(this.halo);
    this.M = new THREE.Matrix4(); this.pose(true);
  }
  reset() { for (const q of this.P) { q.k = 0; q.sw = q.sv = 0; q.p.hit = undefined; } this.lit = new Set(); this.pose(true); }
  light(i, lane) { (this.lit || (this.lit = new Set())).add(i + (lane && this.c.gates[i].alt ? 'a' : '')); }
  pose() {
    const M = this.M, q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), H = this.H.array, t = U.uTime.value;
    this.P.forEach((o, i) => { const s = i, c = this.c, th = o.alt ? 0 : c.th(o.g.d), side = Math.sign((o.p.x - (o.alt ? c.ax : o.g.x)) || 1); const tilt = o.tilt || 0; q.setFromEuler(e.set(-tilt * 1.1, -th + (side > 0 ? Math.PI : 0), tilt * 0.25 * side, 'YXZ')); M.compose(v.set(o.p.x, o.p.y - 0.06, o.p.z), q, one); this.post.setMatrixAt(i, M);
      const a = new THREE.Vector3(0.52, 2.07, 0).applyQuaternion(q).add(v); q2.setFromEuler(e.set(o.sw * 0.8, -th, o.sw * 0.5 + 0.05 * Math.sin(t * 1.3 + i * 1.7), 'YXZ')); M.compose(a, q2, one); this.lan.setMatrixAt(i, M); H.set([a.x, a.y, a.z, 0.03 + o.k * 1.15], s * 4); this.lan.setColorAt(i, this.col.setRGB(o.glow ?? 0.12, 0, 0)); });
    this.post.instanceMatrix.needsUpdate = this.lan.instanceMatrix.needsUpdate = this.lan.instanceColor.needsUpdate = this.H.needsUpdate = true;
  }
  update(dt, sim) {
    const L = this.lit || new Set(), t = U.uTime.value; for (const o of this.P) {
      const nd = o.g.d + sim.p[2], ng = o.g.i === sim.gate && nd < 13 && nd > 0 && sim.state === 'run' && (o.alt ? sim.lane : !sim.lane || !o.g.alt); const gx = ng ? (o.alt ? o.g.alt : o.g) : 0, soon = ng && Math.abs(sim.p[0] + sim.v[0] / Math.max(3, -sim.v[2]) * nd - gx.x) < gx.half; // くぐる少し手前で、火が入りはじめる（得点は、くぐった時）
      const on = soon || L.has(o.g.i + (o.alt ? 'a' : '')); o.k = damp(o.k, on ? 1 : 0, on ? 7 : 3, dt); const nx = !on && o.g.i === sim.gate ? 0.10 + 0.07 * Math.sin(t * 5) : 0; o.glow = 0.02 + nx + o.k * 0.62 * (0.94 + 0.06 * Math.sin(t * 7 + o.g.i));
      const d = Math.hypot(o.p.x - sim.p[0], o.p.z - sim.p[2]); if (d < 4 && sim.speed > 3) o.sv += (sim.speed * 0.9 * (1 - d / 4)) * dt; o.sv += (-38 * o.sw - 2.2 * o.sv) * dt; o.sw += o.sv * dt; const h = o.p.hit === undefined ? 99 : sim.clock - o.p.hit; o.tilt = h >= 0 && h < 4 ? 0.9 * Math.exp(-h * 1.7) * Math.cos(h * 8) * Math.min(1, h * 14 + 0.2) : 0;
    } this.pose();
  }
}
