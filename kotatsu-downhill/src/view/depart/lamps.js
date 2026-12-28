// 灯の門: 真ちゅうの柱に、ガラスの玉。あいだを通ると、ふわりとともる（形と塗り以外は、街の提灯と同じ約束）
import * as THREE from 'three';
import { figureMaterial } from './mat.js';
import { paint, merge } from '../town/gates.js';
import { U } from '../common.js';
import { damp } from '../../noise.js';

export class Lamps {
  constructor(course) {
    this.c = course; this.group = new THREE.Group(); const P = (this.P = course.gates.flatMap((g) => g.poles.map((p) => ({ p, g, k: 0, sw: 0, sv: 0 })))), n = P.length, cy = (a, b, h, y, s = 14) => new THREE.CylinderGeometry(a, b, h, s).translate(0, y, 0), B = 0x9a6f2c;
    const post = merge([paint(cy(0.17, 0.20, 0.05, 0.025), 0x4a2c1a), paint(cy(0.10, 0.15, 0.07, 0.08), B), paint(cy(0.022, 0.026, 1.42, 0.78, 8), B), paint(new THREE.SphereGeometry(0.045, 10, 8).translate(0, 0.62, 0), B), paint(cy(0.085, 0.03, 0.09, 1.50), B), paint(cy(0.092, 0.092, 0.02, 1.55), B)]), ball = merge([paint(new THREE.SphereGeometry(0.165, 20, 14).translate(0, 1.70, 0), 0xf2dcb4, 1), paint(cy(0.012, 0.05, 0.07, 1.89, 8), B)]);
    const mat = (this.mat = figureMaterial()); this.post = new THREE.InstancedMesh(post, mat, n); this.ball = new THREE.InstancedMesh(ball, mat, n); this.group.add(this.post, this.ball); this.col = new THREE.Color(0, 0, 0); for (const m of [this.post, this.ball]) { m.frustumCulled = false; for (let i = 0; i < n; i++) m.setColorAt(i, this.col); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.H = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aP', this.H); g.instanceCount = n;
    this.halo = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 aP; varying vec2 v; varying float k; void main(){ v=position.xy; vec4 mv=viewMatrix*vec4(aP.xyz,1.0); float d=-mv.z; k=aP.w*exp(-d*0.012)*smoothstep(0.8,3.0,d); mv.xy+=position.xy*(1.1+d*0.010); gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying vec2 v; varying float k; void main(){ float r=length(v); gl_FragColor=vec4(vec3(1.0,0.66,0.30)*pow(max(0.0,1.0-r),2.4)*0.42*k,1.0); }' })); this.halo.frustumCulled = false; this.halo.renderOrder = 12; this.group.add(this.halo);
    this.M = new THREE.Matrix4(); this.lit = new Set(); this.pose();
  }
  reset() { for (const q of this.P) { q.k = 0; q.sw = q.sv = 0; q.p.hit = undefined; } this.lit = new Set(); this.pose(); }
  light(i) { this.lit.add(i); }
  pose() {
    const M = this.M, q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), a = new THREE.Vector3(), H = this.H.array;
    this.P.forEach((o, i) => { q.setFromEuler(e.set(-(o.tilt || 0) * 1.1 + o.sw * 0.10, -this.c.th(o.g.d), (o.tilt || 0) * 0.25 * (i & 1 ? 1 : -1), 'YXZ')); M.compose(v.set(o.p.x, o.p.y, o.p.z), q, one); this.post.setMatrixAt(i, M); this.ball.setMatrixAt(i, M); a.set(0, 1.70, 0).applyQuaternion(q).add(v); H.set([a.x, a.y, a.z, 0.02 + o.k * 1.1], i * 4); this.ball.setColorAt(i, this.col.setRGB(o.glow ?? 0.04, 0, 0)); });
    this.post.instanceMatrix.needsUpdate = this.ball.instanceMatrix.needsUpdate = this.ball.instanceColor.needsUpdate = this.H.needsUpdate = true;
  }
  update(dt, sim) {
    const t = U.uTime.value; for (const o of this.P) {
      const nd = o.g.d + sim.p[2], next = o.g.i === sim.gate, ng = next && nd < 13 && nd > 0 && sim.state === 'run', soon = ng && Math.abs(sim.p[0] + sim.v[0] / Math.max(3, -sim.v[2]) * nd - o.g.x) < o.g.half; // くぐる少し手前で、ともりはじめる
      const on = soon || this.lit.has(o.g.i); o.k = damp(o.k, on ? 1 : 0, on ? 8 : 3, dt); o.glow = 0.05 + (!on && next ? 0.10 + 0.06 * Math.sin(t * 5) : 0) + o.k * 0.80;
      const d = Math.hypot(o.p.x - sim.p[0], o.p.z - sim.p[2]); if (d < 3 && sim.speed > 3) o.sv += sim.speed * 0.6 * (1 - d / 3) * dt; o.sv += (-60 * o.sw - 3 * o.sv) * dt; o.sw += o.sv * dt; const h = o.p.hit === undefined ? 99 : sim.clock - o.p.hit; o.tilt = h >= 0 && h < 4 ? 0.9 * Math.exp(-h * 1.7) * Math.cos(h * 8) * Math.min(1, h * 14 + 0.2) : 0;
    } this.pose();
  }
}
