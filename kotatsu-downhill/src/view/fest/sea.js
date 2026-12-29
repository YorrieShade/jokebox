// 夏の夜の空と、海。おぼろ月、沖の漁火、寄せて返す波、対岸の町、残りの花火
import * as THREE from 'three';
import { AIR, U } from '../common.js';
import { base, FLIT } from './mat.js';
import { lerp, smooth, ridge2, noise2, rng } from '../../noise.js';

const SKY = /* glsl */`
uniform sampler2D uCloud;
vec3 skyF(vec3 d, float det){
  float s=max(dot(d,SUN_DIR),0.0), y=max(d.y,0.0); vec3 c=mix(vec3(0.026,0.050,0.088),vec3(0.0065,0.0125,0.032),smoothstep(0.0,0.75,y)); c=mix(c,airColor(vec3(d.x,0.0,d.z))*1.25,exp(-y*9.0));
  vec2 uv=d.xz/(max(d.y,0.02)+0.14); float a=texture2D(uCloud,mat2(0.86,0.5,-0.5,0.86)*uv*vec2(0.045,0.12)+vec2(uTime*0.0007,0.3)).r, b=texture2D(uCloud,uv*0.17+vec2(0.2,uTime*0.0011)).b; float cl=smoothstep(0.42,0.80,a+0.20*(b-0.5))*smoothstep(0.01,0.13,d.y);
  c+=(vec3(0.030,0.040,0.052)+vec3(0.46,0.50,0.47)*(0.55*pow(s,30.0)+0.18*pow(s,6.0)))*cl; c+=vec3(0.50,0.54,0.50)*(0.42*pow(s,90.0)+0.115*pow(s,12.0));
  if(det>0.5){ vec3 ab=abs(d); vec2 q=ab.x>ab.z?vec2(d.z,d.y)/d.x:vec2(d.x,d.y)/(ab.z>1e-5?d.z:1e-5); q*=52.0; vec2 g=floor(q); float h=h21(g+(ab.x>ab.z?17.0:3.0)*sign(ab.x>ab.z?d.x:d.z)); vec2 o=vec2(fract(h*37.0),fract(h*91.0))*0.7+0.15; float st=(1.0-smoothstep(0.0,0.05+0.05*fract(h*13.0),length(fract(q)-o)))*step(0.74,h)*smoothstep(0.14,0.60,d.y)*(1.0-cl)*(1.0-pow(s,3.0)); c+=vec3(0.70,0.82,1.0)*st*(0.16+0.6*fract(h*7.0))*(0.7+0.3*sin(uTime*2.4+h*80.0));
    vec3 X=normalize(cross(SUN_DIR,vec3(0.0,1.0,0.0))), Y=cross(X,SUN_DIR); vec2 m=vec2(dot(d,X),dot(d,Y))/0.0235; float r=length(m); if(r<1.3&&dot(d,SUN_DIR)>0.0){ float mare=texture2D(uCloud,m*0.09+0.4).r; c=mix(c,vec3(1.55,1.42,1.10)*(0.74+0.42*smoothstep(0.36,0.62,mare))*(1.0-0.32*cl),1.0-smoothstep(0.90,1.10,r)); } }
  return c; }`;
export function buildSky(cloud) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, defines: { FEST: 1 }, uniforms: { ...base(), uCloud: { value: cloud } }, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0); gl_Position=p.xyww; gl_Position.z=p.w*0.99999; }', fragmentShader: `varying vec3 vD; ${FLIT}${SKY} void main(){ vec3 d=normalize(vD); vec3 c=skyF(d,1.0); c=mix(airColor(vec3(d.x,0.0,d.z))*1.25,c,smoothstep(-0.05,0.004,d.y))+uFlash*vec3(0.030,0.021,0.013); gl_FragColor=vec4(clamp(c,0.0,64.0),1.0); }` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(10, 40, 24), m); o.frustumCulled = false; o.renderOrder = 8; return o;
}
// 海。aS = [深さ, 岸からの離れ, 浅瀬ぐあい]。岸ぎわは寄せて返す。桟橋の先の浅瀬は、底の砂が透ける
export function buildSea(c, cloud, q) {
  const X = [], step = [4, 3, 2.4, 2][q]; for (let x = 0; x < 90; x += step) X.push(x); for (let x = 90, s = step; x < 9000; ) { X.push(x); s *= 1.22; x += s; } const xs = [...X.slice(1).reverse().map((v) => -v), ...X], ds = []; for (let d = 676; d < 1000; d += step * 0.85) ds.push(d); for (let d = 1000, s = step; d < 11000; ) { ds.push(d); s *= 1.22; d += s; }
  const W = xs.length, P = new Float32Array(W * ds.length * 3), S = new Float32Array(W * ds.length * 3), I = []; ds.forEach((d, j) => xs.forEach((e, i) => { const k = (j * W + i) * 3, x = c.px + e, sh = Math.abs(e) < 90 && d > 760 ? c.shoal(x, d) : 0, off = x - c.cx(d), qd = d - c.coast(x), dep = qd > 240 ? 8 : c.sea - c.land(d, off); P.set([x, c.sea, -d], k); S.set([lerp(dep, 0.16 + 0.10 * noise2(x * 0.06, d * 0.06, 58), sh), qd, sh], k); if (i && j) { const n = j * W + i; if (Math.max(S[k], S[k - 3], S[k - W * 3], S[k - W * 3 - 3]) > -0.35) I.push(n - W - 1, n - W, n - 1, n - W, n, n - 1); } }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 3)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ defines: { FEST: 1 }, side: THREE.DoubleSide, uniforms: { ...base(), uCloud: { value: cloud }, uKPos: U.uKPos }, vertexShader: `attribute vec3 aS; uniform float uTime; varying vec3 vP,vV,vS; varying float vR;
      void main(){ vS=aS; vec4 w=modelMatrix*vec4(position,1.0); float nb=1.0-smoothstep(0.2,1.6,aS.x), ph=uTime*0.62+sin(w.x*0.028)*1.6; vR=sin(ph); w.y+=nb*(1.0-aS.z)*(0.115*vR-0.03)+(1.0-nb)*(1.0-aS.z)*0.05*sin(aS.y*0.30+uTime*0.9+sin(w.x*0.05)); vP=w.xyz; vec4 mv=viewMatrix*w; vV=mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vP,vV,vS; varying float vR; uniform float fogDensity; uniform vec3 uKPos; ${FLIT}${SKY}
      void main(){ vec3 V=normalize(vP-cameraPosition); float dist=length(vV), fa=1.0/(1.0+dist*0.0045); vec2 p=vP.xz; vec4 a=texture2D(uCloud,p/21.0+uTime*vec2(0.009,0.013)), b=texture2D(uCloud,p.yx/7.7-uTime*vec2(0.019,0.012)), e=texture2D(uSnowTex,p/2.9+uTime*vec2(0.016,0.035)), e2=texture2D(uSnowTex,p/1.1-uTime*vec2(0.03,0.02)); float near=1.0-smoothstep(12.0,60.0,dist);
        vec2 n=(vec2(a.r,a.b)-0.44)*0.26+(vec2(b.b,b.r)-0.44)*0.20+(e.xy-0.502)*0.34*near+(e2.xy-0.502)*0.16*near; n*=(0.22+0.78*fa)*(1.0-0.35*vS.z); vec3 N=normalize(vec3(n.x,1.0,n.y)), R=reflect(V,N); R.y=abs(R.y);
        float fr=0.022+0.93*pow(clamp(1.0-dot(-V,N),0.0,1.0),4.4); vec3 up=festAmb(vec3(0.0,1.0,0.0)); vec4 L=lightAt(p+n*1.5); vec3 lit=up*0.9+L.rgb*0.55;
        // 浅い所は、底の砂の波もようが透ける
        float dep=max(vS.x,0.0); vec2 sp=p+V.xz*dep*0.8+n*dep*2.0; float rp=texture2D(uSnowTex,sp*vec2(0.11,0.46)).b, ca=smoothstep(0.60,0.92,texture2D(uCloud,sp/3.3+n*0.6+uTime*0.012).b); vec3 bed=vec3(0.27,0.245,0.195)*(0.62+0.62*rp)*lit+(vec3(0.10,0.14,0.16)+L.rgb*0.16)*ca*exp(-dep*2.0);
        vec3 k=exp(-dep*vec3(2.6,1.05,0.95)); vec3 c=mix(vec3(0.0045,0.014,0.020)+L.rgb*vec3(0.010,0.020,0.020),bed,k); c=mix(c,skyF(normalize(vec3(R.x,R.y+0.015,R.z)),0.0),fr);
        // 月の道
        float az=dot(normalize(R.xz+1e-5),normalize(SUN_DIR.xz)), sp1=pow(max(dot(normalize(vec3(R.x,mix(R.y,SUN_DIR.y,0.72),R.z)),SUN_DIR),0.0),340.0); c+=vec3(1.05,0.98,0.78)*sp1*(0.30+1.4*smoothstep(0.45,0.68,a.b*0.5+b.r*0.6))*step(0.0,az)*0.95;
        // 波: 沖から来る白い筋と、波打ちぎわの泡
        float q=vS.y, wb=(a.r-0.5)*9.0+(b.r-0.5)*3.0, tb=uTime*1.55, fo=0.0; float ft=e.b*0.62+e2.b*0.48;
        { float z=(q-wb+tb)/13.0, f=fract(z), amp=smoothstep(66.0,40.0,q)*smoothstep(2.0,12.0,q)*(0.45+0.75*h21(vec2(floor(z),3.0)))*(0.35+1.1*smoothstep(0.40,0.62,texture2D(uCloud,vec2(p.x*0.011+floor(z)*0.37,0.2)).r)); fo=max(fo,amp*smoothstep(0.0,0.05,f)*exp(-f*5.5)); }
        fo=max(fo,(1.0-smoothstep(0.02,0.20+0.10*vR,vS.x+0.02*sin(uTime)))*(0.75+0.25*vR)*(1.0-vS.z)); fo=max(fo,0.55*exp(-pow(abs(vS.x-0.30-0.12*vR)/0.07,2.0))*(1.0-vS.z)); fo+=0.16*vS.z*smoothstep(0.52,0.66,a.r);
        float fm=smoothstep(0.98-fo,1.22-fo*0.85,ft+0.30); c=mix(c,vec3(0.80,0.88,0.90)*(up*1.6+vec3(0.10,0.13,0.15)+L.rgb*0.5),fm*0.92);
        c+=uFlash*vec3(0.10,0.07,0.04)*fr*4.0; gl_FragColor=vec4(applyAir(c,vV,viewMatrix,fogDensity*0.62),1.0); }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; return o;
}
// 山と岬の影。灯は点で塗る
const DOTS = /* glsl */`
float hh(float x){ return fract(sin(x*127.1)*43758.5453); }
vec3 dots(float az, float h, float n){ float x=az*n, i=floor(x), y=h*0.30, j=floor(y), r=hh(i*3.7+j*17.3); vec2 f=vec2(fract(x),fract(y))-0.5-0.5*(vec2(hh(i+j*5.0),hh(i*2.0+j))-0.5); float d=max(fwidth(x),fwidth(y)); float cl=smoothstep(0.42,0.75,hh(floor(az*13.0)+2.0)); return mix(vec3(1.0,0.58,0.25),vec3(0.85,0.95,1.0),step(0.80,hh(i+j*9.0)))*step(1.0-0.30*cl,r)*exp(-dot(f,f)*40.0)*(0.5+r); }`;
export function buildHills(c, q) {
  const G = new THREE.Group(), A = [220, 320, 420, 520][q], mk = (r0, h, a0, a1, y0, col, haze, li) => { const P = [], C = [], I = []; for (let i = 0; i <= A; i++) { const a = lerp(a0, a1, i / A), x = Math.sin(a), z = -Math.cos(a), e = h(a); for (const [f, r] of [[0, 1], [0.5, 1.06], [1, 1.16]]) { P.push(x * r0 * r, y0 + e * f, z * r0 * r); C.push(a, f, e * f); } } for (let i = 0; i < A; i++) for (let k = 0; k < 2; k++) { const o = i * 3 + k; I.push(o, o + 3, o + 1, o + 1, o + 3, o + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: { FEST: 1 }, side: THREE.DoubleSide, vertexShader: 'attribute vec3 aH; varying vec3 vH,vV; void main(){ vH=aH; vec4 w=modelMatrix*vec4(position,1.0); vV=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `${AIR}${DOTS} varying vec3 vH,vV; void main(){ vec3 c=mix(${col}*0.7,${col},vH.y), ac=airColor(normalize(vec3(vV.x,0.02,vV.z)))*1.2; c=mix(c,ac,${haze}*(1.0-0.45*vH.y)); ${li ? `c+=dots(vH.x,vH.z,${li})*(1.0-smoothstep(20.0,60.0,vH.z))*0.9;` : ''} gl_FragColor=vec4(c,1.0); }` })); o.position.set(c.px, 0, -760); o.frustumCulled = false; o.renderOrder = 7; G.add(o); };
  const cape = (a, m, w) => Math.exp(-(((Math.abs(a) - m) / w) ** 2));
  mk(5200, (a) => 14 + 260 * Math.pow(ridge2(a * 2.6 + 5, 1.3, 5, 77), 1.4) * smooth(0.42, 1.0, Math.abs(a)), -1.75, 1.75, c.sea - 3, 'vec3(0.020,0.034,0.052)', '0.72', '900.0'); // 湾の両わきへ張り出す、遠い岬
  mk(2300, (a) => -20 + 220 * cape(a, 1.30, 0.30) * (0.55 + 0.75 * ridge2(a * 4.7 + 1, 4.3, 5, 31)), -1.75, 1.75, c.sea - 3, 'vec3(0.011,0.020,0.028)', '0.42', '420.0');
  mk(1750, (a) => 120 + (170 + 330 * Math.pow(ridge2(a * 2.1 + 9, 7.7, 5, 13), 1.25)) * smooth(1.15, 2.2, a) * smooth(2 * Math.PI - 1.15, 2 * Math.PI - 2.2, a), 1.15, 2 * Math.PI - 1.15, c.sea - 3, 'vec3(0.012,0.021,0.027)', '0.36', '');   // 裏山
  return G;
}
// 沖の漁火（いかを釣る舟の、白くまぶしい灯）と、対岸の灯台。[x, y, z, 大きさ, 種]
export function farLights(c) { const R = rng(77), L = []; for (const [a, r] of [[-0.52, 2600], [-0.44, 3300], [-0.21, 2900], [-0.06, 3700], [0.34, 3100], [0.43, 2500], [0.62, 3500], [0.71, 3000]]) for (let k = 0; k < 4; k++) L.push([c.px + Math.sin(a) * r + (k - 1.5) * 9, c.sea + 7, -760 - Math.cos(a) * r, 5.5, R()]); return L; }
export function buildFarLights(L) {
  const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(L.length * 4), b = new Float32Array(L.length); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); L.forEach((p, i) => { a.set(p.slice(0, 4), i * 4); b[i] = p[4]; }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(b, 1)); g.instanceCount = L.length;
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime }, vertexShader: 'attribute vec4 aP; attribute float aK; uniform float uTime; varying vec2 v; varying float k; void main(){ v=position.xy; vec4 mv=viewMatrix*vec4(aP.xyz,1.0); float d=-mv.z; k=(0.85+0.15*sin(uTime*1.6+aK*30.0))*0.75; mv.xy+=position.xy*max(aP.w,d*0.0052); gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying vec2 v; varying float k; void main(){ float r=length(v); if(r>1.0) discard; gl_FragColor=vec4(vec3(0.66,1.0,0.88)*(exp(-r*r*70.0)*3.0+pow(1.0-r,3.0)*0.30)*k,1.0); }' })); o.frustumCulled = false; o.renderOrder = 13; return o;
}
// 残りの花火を一発。止まってから、坂の上の社のあたりに上がる。青から金へ、しだれて消える
export class Firework {
  constructor(at, q) {
    const n = (this.n = [260, 420, 640, 820][q]), R = rng(9), g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), t = i * 2.39996 + R() * 0.15, k = i % 5 ? 1 : 0.55; a.set([Math.cos(t) * r * k, y * k, Math.sin(t) * r * k, R()], i * 4); } g.setAttribute('aD', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.u = { uT: { value: -9 }, uAt: { value: new THREE.Vector3(...at) } }; this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u, vertexShader: `attribute vec4 aD; uniform float uT; uniform vec3 uAt; varying vec2 v; varying float k,h; vec3 at(float t){ float e=1.0-exp(-t*1.55); return uAt+aD.xyz*78.0*e*(0.96+0.08*aD.w)+vec3(3.0*t,-3.4*t*t*0.62-4.0*t*(1.0-exp(-t)),0.0); }
        void main(){ v=vec2(position.x,position.y); float t=uT; vec3 p,o; float w=0.9; h=0.0; if(t<0.0){ float s=float(aD.w<0.10); float u=clamp(1.0+t/1.7,0.0,1.0)-aD.w*0.5; p=uAt-vec3(sin(u*9.0)*1.5,170.0*pow(1.0-u,1.7),0.0); o=p-vec3(0.0,5.0,0.0); k=s*step(0.0,u)*(1.0-aD.w*8.0)*0.7*step(-1.7,t); h=1.0; } else { p=at(t); o=at(max(0.0,t-0.10-0.22*smoothstep(0.3,2.2,t))); float life=2.7+1.2*aD.w; k=(1.0-smoothstep(life*0.45,life,t))*(1.0+0.9*step(0.72,fract(aD.w*31.0+t*7.0))*smoothstep(1.2,2.2,t)); h=smoothstep(0.25,1.0,t); w=0.95+0.5*exp(-t*3.0); }
          vec4 A=viewMatrix*vec4(p,1.0), B=viewMatrix*vec4(o,1.0); vec2 d=A.xy-B.xy; float l=length(d); vec2 x=l>1e-3?d/l:vec2(0.0,1.0); vec4 m=mix(B,A,position.y); m.xy+=vec2(-x.y,x.x)*position.x*w+x*(position.y*2.0-1.0)*w; gl_Position=projectionMatrix*m; if(k<=0.002) gl_Position=vec4(2.0,2.0,2.0,1.0); }`,
      fragmentShader: 'varying vec2 v; varying float k,h; void main(){ float a=(1.0-smoothstep(0.15,1.0,abs(v.x)))*mix(0.10,1.0,v.y*v.y); gl_FragColor=vec4(mix(vec3(0.55,0.80,1.15),vec3(1.25,0.66,0.24),h)*a*k*2.6,1.0); }' })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 14; this.t = -9;
  }
  start() { this.t = -3.0; this.up = this.bang = false; }
  reset() { this.t = -9; this.mesh.visible = false; U.uFlash.value = 0; }
  // 'up' = 上がった、'bang' = 開いた（音は、遠いので遅れて届く）
  step(dt) { if (this.t < -8 || this.t > 6) { U.uFlash.value = 0; this.mesh.visible = false; return ''; } this.t += dt; this.mesh.visible = this.t > -1.7; this.u.uT.value = this.t; U.uFlash.value = this.t > 0 ? 0.34 * Math.exp(-this.t * 1.5) * (1 - Math.exp(-this.t * 30)) : 0; if (!this.up && this.t > -1.7) { this.up = true; return 'up'; } if (!this.bang && this.t > 0.55) { this.bang = true; return 'bang'; } return ''; }
}
