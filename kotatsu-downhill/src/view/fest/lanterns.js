// 提灯。通りの上に渡した列、軒先、桟橋の柱、海に浮かぶ灯籠。どれも「道のりごとの灯りぐあい」（uLit）を読んで光る
// 門をくぐると、そこから次の門までの提灯に、手前から順に灯が入る
import * as THREE from 'three';
import { U } from '../common.js';
import { canvasTex, dataTex } from '../textures.js';
import { FLIT, base, FU, LIT0, LIT1, figureMaterial } from './mat.js';
import { paint, merge } from '../town/gates.js';
import { clamp, smooth } from '../../noise.js';

const MIN = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP","Noto Serif CJK JP",serif', NLIT = 512;
// 提灯の紙: 赤に墨の「祭」 / 白に「御神燈」 / 白に朱の「祭」（門の高張） / 灯籠
export const makePaper = () => canvasTex(1024, 256, (g) => {
  const bg = ['#a8180e', '#efe3cc', '#f4ead6', '#f0dcb8']; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 0; k < 4; k++) { const x = k * 256; g.fillStyle = bg[k]; g.fillRect(x, 0, 256, 256); if (k === 1 || k === 2) { g.fillStyle = '#b51f12'; g.fillRect(x, 0, 256, k === 2 ? 34 : 24); g.fillRect(x, 256 - (k === 2 ? 34 : 24), 256, 40); }
    for (const c of [64, 192]) { g.save(); g.translate(x + c, 128); g.scale(k === 1 ? 0.62 : 0.72, 1); g.fillStyle = k === 0 ? '#1c0705' : k === 1 ? '#1a1410' : '#a3170c'; if (k === 1) { g.font = `800 58px ${MIN}`; ['御', '神', '燈'].forEach((s, i) => g.fillText(s, 0, (i - 1) * 62)); } else if (k !== 3) { g.font = `800 ${k === 2 ? 132 : 122}px ${MIN}`; g.fillText('祭', 0, 4); } g.restore(); } if (k === 3) { g.strokeStyle = 'rgba(120,70,30,.35)'; g.lineWidth = 3; for (const c of [0, 64, 128, 192]) { g.beginPath(); g.moveTo(x + c + 20, 210); g.quadraticCurveTo(x + c + 32, 120, x + c + 46, 80); g.stroke(); } } }
}, { aniso: 8, repeat: false });

// 灯りぐあい。門ごとの時刻から、道のりごとの明るさを出す
export class Lit {
  constructor(c) { this.c = c; this.a = new Uint8Array(NLIT * 4); this.v = new Float32Array(NLIT); this.tex = dataTex(this.a, NLIT, 1, { repeat: false, aniso: 1 }); this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter; this.T = c.gates.map(() => -1); this.t = 0; this.tex.needsUpdate = true; U.uLit.value = this.tex; this.g = Array.from({ length: NLIT }, (_, i) => { const d = LIT0 + (i + 0.5) / NLIT * (LIT1 - LIT0); let k = -1; c.gates.forEach((g, j) => { if (d >= g.d - 5) k = j; }); return [d, k]; }); this.step(0); }
  reset() { this.T.fill(-1); this.v.fill(0); this.step(0); }
  on(i) { if (this.T[i] < 0) this.T[i] = this.t; }
  off(i) { this.T[i] = -1; }
  step(dt) { this.t += dt; const e = 1 - Math.exp(-3 * dt); for (let i = 0; i < NLIT; i++) { const [d, k] = this.g[i]; let w = 0.62; if (k >= 0) { const T = this.T[k]; if (T < 0) w = 0; else { const q = this.t - T - Math.max(0, d - this.c.gates[k].d) / 78; w = q < 0 ? 0 : smooth(0, 0.16, q) * (1 + 0.42 * Math.exp(-q * 3.2)); } } const v = (this.v[i] = w >= this.v[i] || dt === 0 ? w : this.v[i] + (w - this.v[i]) * Math.max(e, w > 0.5 ? 1 : 0)); this.a[i * 4] = Math.min(255, v / 1.5 * 255); } this.tex.needsUpdate = true; }
  at(d) { return this.v[clamp((d - LIT0) / (LIT1 - LIT0) * NLIT, 0, NLIT - 1) | 0]; }
}

const DIM = /* glsl */`
float dying(float ph, float t){ float h=fract(ph*7.31), b=smoothstep(-0.3,0.7,sin(t*(1.2+5.0*fract(ph*3.7))+ph*40.0)+0.6*sin(t*(7.0+9.0*fract(ph*5.1))+ph*9.0)); return 0.016+step(h,0.45)*(0.07+0.11*fract(ph*11.7))*(0.30+0.70*b); }`;
// 形: 竹ひごの段のついた、たる形の玉。上下は黒い輪
function lanternGeo(nr = 10) {
  const P = [], R = [], prof = [[0.075, 0.335, 1], [0.105, 0.33, 1], [0.105, 0.285, 1], [0.112, 0.283, 0], [0.190, 0.215, 0], [0.228, 0.10, 0], [0.238, 0, 0], [0.228, -0.10, 0], [0.190, -0.215, 0], [0.112, -0.283, 0], [0.105, -0.285, 1], [0.105, -0.33, 1], [0.0, -0.33, 1]], N = [], UV = [], I = [];
  prof.forEach(([r, y, k], i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], dy = a[1] - b[1], dr = b[0] - a[0], l = Math.hypot(dy, dr) || 1; for (let j = 0; j <= nr; j++) { const t = j / nr * 6.28319; P.push(Math.cos(t) * r, y, -Math.sin(t) * r); N.push(Math.cos(t) * dy / l, dr / l * 1, -Math.sin(t) * dy / l); UV.push(j / nr, (y + 0.283) / 0.566); R.push(k); } });
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < nr; j++) { const a = i * (nr + 1) + j, b = a + nr + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } return { P, N, UV, R, I };
}
// 灯籠: 四角い紙の囲いと、木の皿
function floatGeo() {
  const P = [], N = [], UV = [], R = [], I = [], q = (a, b, c, d, n, k, u) => { const o = P.length / 3; for (const [i, p] of [a, b, c, d].entries()) { P.push(...p); N.push(...n); UV.push(...(u ? [[0, 0], [0.25, 0], [0.25, 1], [0, 1]][i].map((x, j) => (j ? x : x + u - 0.25)) : [0, 0])); R.push(k); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const s = 0.16, h0 = -0.18, h1 = 0.26; [[1, 0], [0, -1], [-1, 0], [0, 1]].forEach(([nx, nz], i) => { const tx = -nz, tz = nx, p = (e, y, w = s) => [nx * w + tx * e * w, y, nz * w + tz * e * w]; q(p(1, h0), p(-1, h0), p(-1, h1), p(1, h1), [nx, 0, nz], 0, 0.25 * (i + 1)); const b = 0.24; q(p(1, h0 - 0.10, b), p(-1, h0 - 0.10, b), p(-1, h0, b), p(1, h0, b), [nx, 0, nz], 1); }); { const b = 0.24, y = h0; q([-b, y, b], [b, y, b], [b, y, -b], [-b, y, -b], [0, 1, 0], 1); } return { P, N, UV, R, I };
}
const inst = (G, L) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(G.UV, 2)); g.setAttribute('aR', new THREE.Float32BufferAttribute(G.R, 1)); g.setIndex(G.I); const a = new Float32Array(L.length * 4), b = new Float32Array(L.length * 4); L.forEach((o, i) => { a.set([o.x, o.y, o.z, o.s], i * 4); b.set([o.yaw || 0, o.ph, o.type, o.d], i * 4); }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = L.length;
  const bx = new THREE.Box3(); for (const o of L) bx.expandByPoint(new THREE.Vector3(o.x, o.y, o.z)); g.boundingSphere = bx.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 1.5; return g; };
const NEXT = { uNext: { value: new THREE.Vector2(-999, 0) } };
export const lanternMaterial = (float) => new THREE.ShaderMaterial({ defines: { FEST: 1, ...(float ? { FLOAT: 1 } : {}) }, uniforms: { ...base(), ...NEXT, uPaper: FU.uPaper, uKPos: U.uKPos, uGust: FU.uGust || (FU.uGust = { value: 0 }) }, vertexShader: `
    attribute vec4 aP,aQ; attribute float aR; uniform sampler2D uLit; uniform float uTime,uGust; uniform vec3 uKPos; uniform vec2 uNext; varying vec3 vW,vN,vV; varying vec2 vU; varying vec4 vQ; varying float vR,vK,vL; ${DIM}
    void main(){ float ph=aQ.y, t=uTime; vec3 p=position*aP.w; vec3 n=normal; float c=cos(aQ.x), s=sin(aQ.x); p.xz=mat2(c,s,-s,c)*p.xz; n.xz=mat2(c,s,-s,c)*n.xz; float sw, sz;
      #ifdef FLOAT
      sw=0.07*sin(t*1.1+ph*20.0); sz=0.06*sin(t*0.9+ph*33.0); float dy=0.035*sin(t*1.3+ph*15.0);
      #else
      vec3 q=aP.xyz-uKPos; float g=uGust*exp(-dot(q.xz,q.xz)*0.045-0.02*q.y*q.y); sw=0.045*sin(t*1.25+ph*20.0)+g*0.55*sin(t*7.0+ph*9.0)+0.35*g; sz=0.05*sin(t*1.05+ph*31.0)+g*0.35*sin(t*8.3+ph*5.0); p.y-=0.40*aP.w; float dy=0.40*aP.w;
      #endif
      float cx=cos(sw), sx=sin(sw), cz=cos(sz), s2=sin(sz); p.yz=mat2(cx,sx,-sx,cx)*p.yz; p.xy=mat2(cz,s2,-s2,cz)*p.xy; n.yz=mat2(cx,sx,-sx,cx)*n.yz; n.xy=mat2(cz,s2,-s2,cz)*n.xy; p.y+=dy;
      vec4 w=vec4(aP.xyz+p,1.0); vW=w.xyz; vN=n; vU=uv; vQ=aQ; vR=aR; vL=texture2D(uLit,vec2((aQ.w-(${LIT0.toFixed(1)}))/${(LIT1 - LIT0).toFixed(1)},0.5)).r*1.5; vK=max(vL*(0.95+0.05*sin(t*6.0+ph*50.0)),dying(ph,t)); if(abs(aQ.w-uNext.x)<0.02) vK=max(vK,uNext.y); vec4 mv=viewMatrix*w; vV=mv.xyz; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform float fogDensity; uniform sampler2D uPaper; varying vec3 vW,vN,vV; varying vec2 vU; varying vec4 vQ; varying float vR,vK,vL; ${FLIT}
    void main(){ vec3 N=normalize(vN), V=normalize(cameraPosition-vW); if(!gl_FrontFacing) N=-N; float nv=max(dot(N,V),0.0), dist=length(vV); vec3 col; vec3 li=festAmb(N)*0.9+lightAt(vW.xz).rgb*0.10;
      if(vR>0.5) col=vec3(0.010,0.008,0.007)*(li*2.0+vK*0.5); else { vec2 u=vec2(clamp(vU.x,0.004,0.996),clamp(vU.y,0.01,0.99)); vec3 p=texture2D(uPaper,vec2((vQ.z+u.x)*0.25,u.y)).rgb;
        #ifdef FLOAT
        float rib=1.0, core=0.65+0.75*exp(-pow(abs(vU.y-0.32)*2.6,2.0));
        #else
        float r0=abs(fract(vU.y*13.0)-0.5), rib=mix(1.0,0.62+0.38*smoothstep(0.06,0.22,0.5-r0),1.0-smoothstep(6.0,26.0,dist)), core=(0.42+0.95*nv*nv)*(0.72+0.5*exp(-pow(abs(vU.y-0.42)*2.4,2.0)));
        #endif
        vec3 warm=mix(vec3(1.0,0.36,0.10),vec3(1.0,0.60,0.27),clamp(vK*1.3,0.0,1.0)); col=p*li*rib+p*warm*core*rib*vK*2.9+vec3(1.0,0.32,0.08)*p.r*core*vK*0.30; }
      gl_FragColor=vec4(applyAir(col,vV,viewMatrix,fogDensity),1.0); }` });
// にじみ
const haloMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uLit: U.uLit, uTime: U.uTime, ...NEXT }, vertexShader: `attribute vec4 aP,aQ; uniform sampler2D uLit; uniform float uTime; uniform vec2 uNext; varying vec2 v; varying float k; varying float vT; ${DIM}
    void main(){ v=position.xy; vT=aQ.z; vec4 mv=viewMatrix*vec4(aP.xyz-vec3(0.0,0.40*aP.w*step(aQ.z,2.5),0.0),1.0); float d=-mv.z, l=max(texture2D(uLit,vec2((aQ.w-(${LIT0.toFixed(1)}))/${(LIT1 - LIT0).toFixed(1)},0.5)).r*1.5,dying(aQ.y,uTime)); if(abs(aQ.w-uNext.x)<0.02) l=max(l,uNext.y); k=l*exp(-d*0.0022)*smoothstep(0.8,4.0,d); float s=aP.w*(0.92+d*0.0115); mv.xy+=position.xy*s; gl_Position=projectionMatrix*mv; if(k<0.03||d<0.5) gl_Position=vec4(2.0,2.0,2.0,1.0); }`,
  fragmentShader: 'varying vec2 v; varying float k,vT; void main(){ float r=length(v); if(r>1.0) discard; float a=pow(1.0-r,2.6)*0.36+exp(-r*r*60.0)*0.55; gl_FragColor=vec4(mix(vec3(1.0,0.26,0.075),vec3(1.0,0.48,0.18),step(0.5,vT))*a*k,1.0); }' });
const quad = (L) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = L; return g; };
export function buildHalos(L) { const g = quad(L.length), a = new Float32Array(L.length * 4), b = new Float32Array(L.length * 4); L.forEach((o, i) => { a.set([o.x, o.y, o.z, o.s], i * 4); b.set([0, o.ph, o.type, o.d], i * 4); }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(b, 4)); const m = new THREE.Mesh(g, haloMaterial()); m.frustumCulled = false; m.renderOrder = 12; return m; }
// 海に映る灯の柱。水面の上に寝かせた細い板で、波に切れて伸びる。L: [x, y, z, 強さ, d（uLit を読む。-999 ならいつも灯る）, 色 0 橙 / 1 白緑]
export function buildStreaks(L, sea, cloud) {
  const g = quad(L.length), a = new Float32Array(L.length * 4), b = new Float32Array(L.length * 2); L.forEach((o, i) => { a.set(o.slice(0, 4), i * 4); b.set([o[4], o[5] || 0], i * 2); }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(b, 2));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { uLit: U.uLit, uTime: U.uTime, uCloud: { value: cloud } }, vertexShader: `attribute vec4 aP; attribute vec2 aQ; uniform sampler2D uLit; varying vec2 v; varying float k,vC,vD; varying vec3 vP;
      void main(){ v=position.xy; vC=aQ.y; vec2 D=aP.xz-cameraPosition.xz; float l=length(D), H=max(cameraPosition.y-(${sea.toFixed(3)}),0.2), h=max(aP.y-(${sea.toFixed(3)}),0.02); vec2 n=D/max(l,0.01); float t0=l*H/(H+h), t=mix(t0*0.62,min(t0*1.42+0.5,l*1.02),position.y*0.5+0.5); vD=t0; float w=0.13+t0*0.0085*(1.0+aQ.y*0.4); vec2 q=cameraPosition.xz+n*t+vec2(-n.y,n.x)*position.x*w; vP=vec3(q.x,${(sea + 0.035).toFixed(3)},q.y); k=aP.w*(aQ.x<-900.0?1.0:texture2D(uLit,vec2((aQ.x-(${LIT0.toFixed(1)}))/${(LIT1 - LIT0).toFixed(1)},0.5)).r*1.5+0.02)*smoothstep(1.0,5.0,t0)*exp(-t0*0.0004); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); if(k<0.015) gl_Position=vec4(2.0,2.0,2.0,1.0); }`,
    fragmentShader: 'uniform sampler2D uCloud; uniform float uTime; varying vec2 v; varying float k,vC,vD; varying vec3 vP; void main(){ float f=1.0/(1.0+vD*0.012); vec4 a=texture2D(uCloud,vP.xz*vec2(0.10,0.21)*f+uTime*vec2(0.011,0.026)), b=texture2D(uCloud,vP.zx*vec2(0.34,0.19)*f-uTime*vec2(0.031,0.017)); float wob=(a.r-0.5)*1.5, c=smoothstep(0.36,0.60,a.b*0.45+b.r*0.62), e=exp(-pow(abs(v.x+wob)*1.7,2.0))*(1.0-smoothstep(0.35,1.0,abs(v.y))); gl_FragColor=vec4(mix(vec3(1.0,0.42,0.14),vec3(0.72,1.0,0.90),vC)*e*(0.10+1.1*c)*k,1.0); }' }));
  m.frustumCulled = false; m.renderOrder = 11; return m;
}

export class Lanterns {
  constructor(list, floats) {
    this.group = new THREE.Group(); const m = lanternMaterial(false), geo = lanternGeo(10), cut = [-100, 60, 146, 210, 270, 330, 400, 470, 530, 580, 640, 695, 740, 1200];
    for (let i = 0; i < cut.length - 1; i++) { const L = list.filter((o) => o.d >= cut[i] && o.d < cut[i + 1]); if (L.length) this.group.add(new THREE.Mesh(inst(geo, L), m)); }
    if (floats.length) this.group.add(new THREE.Mesh(inst(floatGeo(), floats), lanternMaterial(true))); this.group.add(buildHalos([...list, ...floats]));
  }
}
// 門: 高張提灯の対。長い竿の先に、白地に朱の大きな提灯
export class Gates {
  constructor(c, lit) {
    this.c = c; this.lit = lit; this.group = new THREE.Group(); const P = (this.P = c.gates.flatMap((g) => g.poles.map((p, i) => ({ p, g, side: i ? 1 : -1, tilt: 0 })))), C = (a, b, l, n = 8) => new THREE.CylinderGeometry(a, b, l, n), B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
    // 竿・腕木・小さな屋根・足もとの台
    const G = [paint(C(0.034, 0.045, 3.35).translate(0, 1.62, 0), 0x4a3222), paint(B(0.50, 0.045, 0.045).translate(0.20, 3.12, 0), 0x3a2618), paint(B(0.42, 0.035, 0.035).translate(0.18, 2.02, 0), 0x3a2618), paint(B(0.66, 0.030, 0.34).rotateX(0.32).translate(0.26, 3.30, 0.13), 0x2a201a), paint(B(0.66, 0.030, 0.34).rotateX(-0.32).translate(0.26, 3.30, -0.13), 0x2a201a), paint(C(0.13, 0.17, 0.16, 10).translate(0, 0.06, 0), 0x6b6660)]; for (const y of [0.55, 0.95, 1.35]) G.push(paint(C(0.043, 0.044, 0.18).translate(0, y, 0), 0xc9c2b2), paint(C(0.0435, 0.0445, 0.06).translate(0, y + 0.10, 0), 0xa3170c));
    this.pole = new THREE.InstancedMesh(merge(G), figureMaterial(), P.length); this.pole.frustumCulled = false; this.group.add(this.pole);
    this.L = P.map((o, i) => ({ x: 0, y: 0, z: 0, s: 1.62, ph: 0.93 + i * 0.13, type: 2, d: o.g.d, yaw: 0 })); this.lan = new THREE.Mesh(inst(lanternGeo(16), this.L), lanternMaterial(false)); this.lan.frustumCulled = false; this.halo = buildHalos(this.L); this.group.add(this.lan, this.halo); this.M = new THREE.Matrix4(); this.pose();
  }
  reset() { for (const o of this.P) { o.tilt = 0; o.p.hit = undefined; } this.lit.reset(); this.done = new Set(); this.soon = -1; this.pose(); }
  light(i) { (this.done ||= new Set()).add(i); this.lit.on(i); }
  pose() {
    const q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), a = new THREE.Vector3(), A = this.lan.geometry.attributes.aP, Q = this.lan.geometry.attributes.aQ, H = this.halo.geometry.attributes.aP; this.P.forEach((o, i) => { const th = this.c.th(o.g.d), yaw = -th + (o.side > 0 ? 0 : Math.PI); q.setFromEuler(e.set(-o.tilt * 1.0, yaw, 0, 'YXZ')); this.pole.setMatrixAt(i, this.M.compose(v.set(o.p.x, o.p.y - 0.04, o.p.z), q, one)); a.set(0.26, 3.10, 0).applyQuaternion(q).add(v); A.setXYZW(i, a.x, a.y, a.z, 1.62); H.setXYZW(i, a.x, a.y, a.z, 1.62); Q.setX(i, -th + Math.PI / 2); }); this.pole.instanceMatrix.needsUpdate = A.needsUpdate = Q.needsUpdate = H.needsUpdate = true;
  }
  update(dt, sim) {
    const G = this.c.gates, i = sim.gate, g = G[i], t = U.uTime.value; let k = 0; NEXT.uNext.value.set(-999, 0); if (g && (sim.state === 'run' || sim.state === 'ready')) { NEXT.uNext.value.set(g.d, 0.30 + 0.13 * Math.sin(t * 5)); const nd = g.d + sim.p[2]; if (sim.state === 'run' && nd < 9 && nd > 0 && Math.abs(sim.p[0] + sim.v[0] / Math.max(3, -sim.v[2]) * nd - g.x) < g.half * 0.92) { if (this.soon !== i) this.cue?.(i); this.lit.on(i); this.soon = i; } } // くぐる少し手前で灯りはじめる（得点は、くぐった時）
    if (this.soon >= 0 && i > this.soon) { if (!this.done?.has(this.soon)) this.lit.off(this.soon); this.soon = -1; }
    this.lit.step(dt); for (const o of this.P) { const h = o.p.hit === undefined ? 99 : sim.clock - o.p.hit, w = h >= 0 && h < 4 ? 0.55 * Math.exp(-h * 1.6) * Math.cos(h * 7) * Math.min(1, h * 14 + 0.2) : 0; if (w !== o.tilt) { o.tilt = w; k = 1; } } if (k) this.pose();
  }
}
