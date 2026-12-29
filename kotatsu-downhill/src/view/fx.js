// 雪けむり・舞う雪・湯気・白い息
import * as THREE from 'three';
import { U, LIGHT } from './common.js';
import { makePuff } from './textures.js';

const MAXP = 900;
export class Fx {
  constructor(course, q) {
    this.c = course; this.group = new THREE.Group(); this.tex = makePuff();
    this.max = [320, 520, 760, MAXP][q];
    // 粒: 位置・速度・大きさ・寿命
    this.p = []; for (let i = 0; i < this.max; i++) this.p.push({ a: 0, l: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, g: 0, r: 0, k: 0, o: 0, c: 0 });
    this.i = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.A.setUsage(THREE.DynamicDrawUsage); this.B.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', this.A); g.setAttribute('aB', this.B);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: this.tex }, uSunVis: U.uSunVis, uLamp: U.uLamp },
      vertexShader: `attribute vec4 aA, aB; varying vec2 vUv; varying vec4 vB; varying vec3 vV;
        void main(){ vec4 mv=viewMatrix*vec4(aA.xyz,1.0); float c=cos(aB.y),s=sin(aB.y); vUv=position.xy*0.5+0.5; vB=aB; mv.xy+=mat2(c,s,-s,c)*position.xy*aA.w; vV=mv.xyz; gl_Position=projectionMatrix*mv; if(aB.x<=0.0) gl_Position=vec4(2.0,2.0,2.0,1.0); }`,
      fragmentShader: `${LIGHT}uniform sampler2D t; uniform float uSunVis; uniform vec3 uLamp; varying vec2 vUv; varying vec4 vB; varying vec3 vV;
        void main(){ vec4 c=texture2D(t,vUv); vec3 d=(vec4(normalize(vV),0.0)*viewMatrix).xyz; float s=max(dot(d,SUN_DIR),0.0);
          float grain = vB.w; float a=c.a*vB.x*smoothstep(0.6,2.2,-vV.z);
          vec3 amb=vec3(0.44,0.52,0.74)*(0.75+0.5*c.r); vec3 sun=vec3(1.0,0.58,0.30)*(0.75+0.5*c.r)*(0.75+2.6*pow(s,3.0)+5.0*pow(s,14.0));
          #ifdef TOWN
          amb=(vec3(0.17,0.22,0.42)+uLamp*0.55)*(0.75+0.5*c.r); sun=vec3(0.50,0.24,0.20)*pow(s,3.0);
          gl_FragColor=vec4(mix(amb+sun, vec3(0.42,0.44,0.52), vB.z), a);
          #elif defined(STORE)
          gl_FragColor=vec4(mix((vec3(0.10,0.11,0.15)+uLamp*1.5)*(0.75+0.5*c.r), vec3(0.62,0.58,0.54), vB.z), a);
          #elif defined(RIVER)
          gl_FragColor=vec4(mix(vec3(0.40,0.52,0.66)*(0.75+0.5*c.r)+vec3(1.0,0.80,0.56)*(0.75+0.5*c.r)*(0.35+2.0*pow(s,3.0)+3.6*pow(s,14.0))*mix(0.30,1.0,uSunVis), vec3(0.82,0.88,0.95), vB.z), a);
          #elif defined(FEST)
          gl_FragColor=vec4(mix((vec3(0.075,0.090,0.110)+uLamp*0.75)*vec3(1.0,0.90,0.78)*(0.75+0.5*c.r)+vec3(0.20,0.25,0.28)*pow(s,6.0), vec3(0.30,0.31,0.32), vB.z), a);
          #else
          gl_FragColor=vec4(mix(amb+sun*mix(0.35,1.0,uSunVis), vec3(0.8,0.85,0.95), vB.z), a);
          #endif
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.group.add(this.mesh);

    // 空気中に舞う細かい雪。速いほど線になる
    const N = [500, 900, 1500, 2000][q], fg = new THREE.InstancedBufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); fg.setIndex([0, 1, 2, 0, 2, 3]);
    const sd = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) sd[i] = Math.random(); fg.setAttribute('aS', new THREE.InstancedBufferAttribute(sd, 4)); fg.instanceCount = N;
    this.flakeM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: U.uTime, uVel: { value: new THREE.Vector3() }, uAmt: { value: 1 } },
      vertexShader: `attribute vec4 aS; uniform float uTime,uAmt; uniform vec3 uVel; varying float vA; varying vec2 vQ; varying vec3 vV;
        void main(){ vec3 B=vec3(26.0,13.0,30.0); vec3 drift=vec3(sin(uTime*0.7+aS.w*40.0)*0.35-uTime*0.5, -uTime*(0.35+0.5*aS.w), cos(uTime*0.6+aS.x*30.0)*0.3);
          vec3 p=aS.xyz*B+drift; vec3 c=cameraPosition+vec4(vec4(0.0,0.0,-11.0,0.0)*viewMatrix).xyz; p=c+mod(p-c,B)-0.5*B;
          vec3 q=p-uVel*0.016; vec4 a=viewMatrix*vec4(p,1.0), b=viewMatrix*vec4(q,1.0); vec2 dir=a.xy/-a.z-b.xy/-b.z; float l=length(dir); vec2 n=l>1e-5?vec2(-dir.y,dir.x)/l:vec2(1.0,0.0); vec2 al=l>1e-5?dir/l:vec2(0.0,1.0);
          float r=0.0042*(0.6+aS.w*1.3); vec4 m=mix(b,a,position.y); m.xy+=n*position.x*r+al*(position.y*2.0-1.0)*r; vQ=vec2(position.x,position.y*2.0-1.0); vV=m.xyz;
          vA=smoothstep(0.5,2.0,-m.z)*(1.0-smoothstep(13.0,24.0,-m.z))*uAmt*(1.0+min(l*30.0,1.4))/(1.0+l*22.0); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `${LIGHT}varying float vA; varying vec2 vQ; varying vec3 vV; void main(){ vec3 d=(vec4(normalize(vV),0.0)*viewMatrix).xyz; float s=max(dot(d,SUN_DIR),0.0); float a=(1.0-smoothstep(0.2,1.0,abs(vQ.x)))*(1.0-smoothstep(0.6,1.0,abs(vQ.y))); 
        #ifdef TOWN
        gl_FragColor=vec4((vec3(0.24,0.28,0.42)+vec3(0.8,0.4,0.25)*pow(s,8.0))*a*vA,1.0);
        #elif defined(STORE)
        gl_FragColor=vec4(vec3(0.42,0.42,0.50)*a*vA,1.0);
        #elif defined(RIVER)
        gl_FragColor=vec4((vec3(0.20,0.27,0.36)+vec3(1.0,0.84,0.60)*(0.5+7.0*pow(s,6.0)))*a*vA,1.0);
        #elif defined(FEST)
        gl_FragColor=vec4(vec3(0.10,0.12,0.13)*a*vA,1.0);
        #else
        gl_FragColor=vec4((vec3(0.35,0.42,0.6)+vec3(1.0,0.6,0.3)*(0.8+9.0*pow(s,6.0)))*a*vA,1.0);
        #endif
      }` });
    const fl = new THREE.Mesh(fg, this.flakeM); fl.frustumCulled = false; fl.renderOrder = 21; this.group.add(fl);
    this.acc = 0; this.st = 0; this.w = [0, 0, 0]; this.out = 1; this.cold = false; // out: 雪の上か（建物の中では、雪けむりが立たない）。cold: 雪けむりは無くても、息は白い
  }
  reset() { for (const q of this.p) q.a = 0; }
  spawn(x, y, z, vx, vy, vz, size, grow, life, op, col = 0, grav = 1) {
    const q = this.p[this.i]; this.i = (this.i + 1) % this.max;
    q.a = 1; q.l = life; q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.s = size; q.g = grow; q.r = Math.random() * 6.28; q.k = (Math.random() - 0.5) * 2; q.o = op; q.c = col; q.gv = grav;
  }
  burst(x, y, z, v, n, vel = [0, 0, 0]) {
    n *= 0.25 + 0.75 * this.out;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = v * (0.25 + Math.random()); this.spawn(x + Math.cos(a) * 0.4, y + 0.1, z + Math.sin(a) * 0.4, vel[0] * 0.45 + Math.cos(a) * s, 0.6 + Math.random() * v * 0.8, vel[2] * 0.45 + Math.sin(a) * s, 0.16 + Math.random() * 0.24, 1.0 + Math.random() * 1.2, 0.7 + Math.random() * 0.9, 0.5); }
  }
  // 着地: 畳のふちから外へ低く広がる。こたつの上にはかぶせない
  skirt(sim, k) {
    const n = Math.round((14 + 40 * k) * this.max / MAXP * (0.3 + 0.7 * this.out)), v = sim.v, w = this.w;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, c = Math.cos(a), s = Math.sin(a), q = 1 / Math.max(Math.abs(c) / 1.05, Math.abs(s) / 1.15); sim.toWorld([c * q, 0.02, s * q], w); const R = sim.R, o = 1.6 + Math.random() * (1.5 + 3.5 * k), ox = (R[0] * c + R[2] * s) * o, oz = (R[6] * c + R[8] * s) * o, h = 0.70 + Math.random() * 0.22;
      this.spawn(w[0], w[1], w[2], v[0] * h + ox, v[1] * h + 0.4 + Math.random() * 1.5 * k, v[2] * h + oz, 0.10 + Math.random() * 0.14, 0.9 + Math.random() * 0.8, 0.5 + Math.random() * 0.6, 0.42); }
  }
  step(dt, sim, cup, mouth) {
    const v = sim.v, sp = sim.speed, w = this.w, R = Math.random;
    if (!sim.air && sp > 2) { // すべり: 両わきと後ろから
      const slip = Math.abs(sim.slip), rate = this.out * Math.min(640, sp * 12.0 + slip * 62 + sim.brakeAmt * sp * 7 + (sim.state === 'finish' ? sp * 14 : 0)) * (this.max / MAXP);
      this.acc += rate * dt;
      while (this.acc > 1) {
        this.acc--; const side = slip > 1.2 && R() < 0.75 ? Math.sign(sim.slip) : R() < 0.5 ? -1 : 1, zz = -0.9 + Math.sqrt(R()) * 2.05;
        sim.toWorld([side * (0.85 + R() * 0.2), 0.02, zz], w);
        const rx = Math.cos(sim.psi) * side, rz = Math.sin(sim.psi) * side, out = 0.5 + R() * (0.8 + slip * 0.55), k = 0.30 + R() * 0.42;
        const big = R() < 0.35 + slip * 0.05;
        this.spawn(w[0], w[1] + 0.02, w[2], v[0] * k + rx * out, v[1] * k + 0.5 + R() * (0.7 + sp * 0.03 + slip * 0.34 + sim.brakeAmt * 1.3), v[2] * k + rz * out, big ? 0.12 + R() * 0.12 : 0.05 + R() * 0.05, big ? 0.9 + slip * 0.12 + R() * 0.8 : 0.5, 0.45 + R() * 0.75, Math.min(0.72, 0.16 + sp * 0.010 + slip * 0.055 + sim.brakeAmt * 0.14) * (big ? 0.8 : 1.2));
      }
    }
    // 湯気と白い息
    this.st += dt;
    if (cup && this.st > 0.09) { this.st = 0; if (sp < 9) this.spawn(cup[0], cup[1], cup[2], v[0] * 0.95 + (R() - 0.5) * 0.05, v[1] * 0.95 + 0.16, v[2] * 0.95, 0.022, 0.09, 1.3, 0.13, 0.35, -0.02);
      const b = (U.uTime.value * 0.30) % 1; if (mouth && (this.out > 0.5 || this.cold) && b < 0.26 && sp < 14) this.spawn(mouth[0], mouth[1], mouth[2], v[0] * 0.92 + mouth[3] * 0.4, v[1] * 0.92 + 0.05, v[2] * 0.92 + mouth[5] * 0.4, 0.03, 0.30, 1.2, 0.16, 0.3, -0.01); }
    const A = this.A.array, B = this.B.array;
    for (let i = 0; i < this.max; i++) {
      const q = this.p[i], j = i * 4; if (q.a <= 0) { B[j] = 0; continue; }
      q.a -= dt / q.l; const dr = Math.exp(-1.9 * dt); q.vx *= dr; q.vz *= dr; q.vy = q.vy * dr - 2.6 * q.gv * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.s += q.g * dt; q.r += q.k * dt;
      const a = Math.max(0, q.a); A[j] = q.x; A[j + 1] = q.y; A[j + 2] = q.z; A[j + 3] = q.s; B[j] = q.o * a * a * Math.min(1, (1 - a) * 9 + 0.25); B[j + 1] = q.r; B[j + 2] = q.c; B[j + 3] = 0;
    }
    this.A.needsUpdate = this.B.needsUpdate = true; this.flakeM.uniforms.uVel.value.set(...v);
  }
}
