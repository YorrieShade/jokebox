// 街の空・海・対岸・裏山、明かりのにじみ
import * as THREE from 'three';
import { AIR, U, TSUN } from '../common.js';
import { LIT } from './mat.js';
import { lerp, smooth, ridge2, noise2, rng } from '../../noise.js';

const SKY = AIR + /* glsl */`
uniform sampler2D uCloud; uniform float uTime;
float h2(vec2 p){ p=fract(p*vec2(0.1031,0.1171)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.31+p.y*3.17); }
vec3 skyColor(vec3 d){
  float s=max(dot(d,SUN_DIR),0.0), y=d.y, side=clamp(dot(normalize(d.xz+1e-5),normalize(SUN_DIR.xz))*0.5+0.5,0.0,1.0), gy=(y-0.15)/0.11; // clamp: 太陽の真反対で、丸めのせいでごくわずかに負になる GPU がある（負の pow は NaN）
  vec3 zen=vec3(0.014,0.034,0.112), mid=vec3(0.048,0.082,0.235); vec3 c=mix(mid,zen,smoothstep(0.06,0.70,y));
  vec3 hor=mix(vec3(0.115,0.110,0.215),vec3(0.80,0.300,0.150),pow(side,3.2)); float k=exp(-max(y,0.0)*mix(10.0,8.2,side)); c=mix(c,hor,k);
  c+=vec3(0.30,0.12,0.18)*exp(-gy*gy)*pow(side,2.0)*0.55; c+=vec3(1.0,0.42,0.14)*0.55*pow(s,26.0);
  float yy=max(y,0.02)+0.12; vec2 uv=d.xz/yy; float ci=texture2D(uCloud,mat2(0.80,0.6,-0.6,0.80)*uv*vec2(0.05,0.16)+vec2(uTime*0.0005,0.31)).r, c2=texture2D(uCloud,uv*0.15+vec2(0.1,uTime*0.0008)).b;
  float cl=smoothstep(0.47,0.82,ci+0.18*(c2-0.5))*smoothstep(0.02,0.12,y)*(1.0-0.6*smoothstep(0.45,0.9,y)); vec3 lit=mix(vec3(0.085,0.090,0.190),vec3(0.95,0.33,0.20),pow(side,4.0)*exp(-max(y,0.0)*3.0)); c=mix(c,lit,cl*0.72);
  // 星。空の高い所から見えはじめる
  vec3 a=abs(d); vec2 q=a.x>a.z?vec2(d.z,d.y)/d.x:vec2(d.x,d.y)/(a.z>1e-5?d.z:1e-5); q*=46.0; vec2 g=floor(q); float h=h2(g+(a.x>a.z?17.0:3.0)*sign(a.x>a.z?d.x:d.z)); vec2 o=vec2(fract(h*37.0),fract(h*91.0))*0.7+0.15; float st=(1.0-smoothstep(0.0,0.045+0.05*fract(h*13.0),length(fract(q)-o)))*step(0.80,h)*smoothstep(0.16,0.60,y)*(1.0-cl)*(1.0-0.9*pow(side,6.0)); c+=vec3(0.75,0.85,1.1)*st*(0.35+0.9*fract(h*7.0))*(0.8+0.2*sin(uTime*2.0+h*80.0));
  // 三日月
  vec3 M=normalize(vec3(0.62,0.40,-0.78)); vec3 X=normalize(cross(M,vec3(0.0,1.0,0.0))), Y=cross(X,M); vec2 m=vec2(dot(d,X),dot(d,Y))/0.017; if(dot(d,M)>0.0){ float r=length(m), r2=length(m-vec2(-0.42,0.20)); c=mix(c,c*0.92+0.012,1.0-smoothstep(0.96,1.02,r)); c+=vec3(1.25,1.12,0.86)*(1.0-smoothstep(0.95,1.02,r))*smoothstep(0.94,1.04,r2)*1.5; c+=vec3(0.20,0.20,0.26)*exp(-r*0.55)*0.30; }
  return mix(c,airColor(d)*1.9,1.0-smoothstep(-0.06,0.012,y));
}`;
export function buildSky(cloud) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, defines: { TOWN: 1 }, uniforms: { uCloud: { value: cloud }, uTime: U.uTime }, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0); gl_Position=p.xyww; gl_Position.z=p.w*0.99999; }', fragmentShader: `varying vec3 vD; ${SKY} void main(){ gl_FragColor=vec4(clamp(skyColor(normalize(vD)),0.0,64.0),1.0); }` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(10, 40, 24), m); o.frustumCulled = false; o.renderOrder = -10; return o;
}
// 対岸の灯: 方位で決まる点の並び。海の映りこみでも同じ物を使う
const SHORE = /* glsl */`
float hh(float x){ return fract(sin(x*127.1)*43758.5453); }
vec3 shoreLights(float az, float el, float w){ vec3 c=vec3(0.0); for(int k=0;k<3;k++){ float n=k==0?520.0:k==1?860.0:1300.0; float x=az*n, i=floor(x), h=hh(i+float(k)*71.0); float cl=0.35+0.65*smoothstep(0.35,0.7,hh(floor(az*22.0)+3.0)); if(h<0.52*cl){ float y=float(k)*0.0030+0.0045*hh(i*3.1+float(k)); vec2 p=vec2((fract(x)-0.5-0.5*(hh(i*7.7)-0.5))/n,el-y); float r=length(p*vec2(1.0,1.0)); vec3 q=mix(vec3(1.0,0.50,0.18),mix(vec3(1.0,0.82,0.55),vec3(0.75,0.88,1.0),step(0.85,hh(i*5.3))),step(0.55,hh(i*2.3))); c+=q*exp(-r*r/(w*w))*(0.6+1.3*hh(i*9.1)); } } return c; }`;
export function buildSea(c, cloud) {
  const A = 96, Rn = 26, P = [], I = []; for (let j = 0; j <= Rn; j++) for (let i = 0; i <= A; i++) { const r = 20 + 9000 * Math.pow(j / Rn, 2.6), a = (i / A - 0.5) * Math.PI * 1.06; P.push(Math.sin(a) * r, 0, -Math.cos(a) * r); } for (let j = 0; j < Rn; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + 1, q = a + A + 1, w = q + 1; I.push(a, b, q, b, w, q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ defines: { TOWN: 1 }, side: THREE.DoubleSide, uniforms: { uCloud: { value: cloud }, uTime: U.uTime, uSea: { value: c.sea } }, vertexShader: 'varying vec3 vP,vV; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; vec4 mv=viewMatrix*w; vV=mv.xyz; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `varying vec3 vP,vV; ${SKY} ${SHORE}
      void main(){ vec3 V=normalize(vP-cameraPosition); float dist=length(vV); vec2 p=vP.xz; float fa=1.0/(1.0+dist*0.0035);
        vec4 a=texture2D(uCloud,p/23.0+uTime*vec2(0.011,0.006)), b=texture2D(uCloud,p.yx/8.3-uTime*vec2(0.016,0.010)), e=texture2D(uCloud,p/140.0+uTime*0.003); vec2 n=(vec2(a.r,a.b)-0.42)*0.30+(vec2(b.b,b.r)-0.42)*0.22; n*=0.25+0.75*fa; vec3 N=normalize(vec3(n.x,1.0,n.y)); vec3 R=reflect(V,N); R.y=abs(R.y);
        float fr=0.03+0.97*pow(clamp(1.0-dot(-V,N),0.0,1.0),4.2); vec3 c=mix(vec3(0.012,0.022,0.050),skyColor(normalize(vec3(R.x,R.y+0.02,R.z)))*0.92,fr);
        float az=atan(V.x,-V.z), el=-V.y; float br=0.35+0.9*smoothstep(0.40,0.62,a.r*0.6+b.b*0.5); vec3 s=vec3(0.0); // 灯の映りこみは縦に伸びて、波で切れる
        for(int k=0;k<3;k++){ float n0=k==0?520.0:k==1?860.0:1300.0; float x=az*n0+n.x*2.2, i=floor(x), h=hh(i+float(k)*71.0), cl=0.35+0.65*smoothstep(0.35,0.7,hh(floor(az*22.0)+3.0)); if(h<0.52*cl){ float u=fract(x)-0.5; vec3 q=mix(vec3(1.0,0.50,0.18),vec3(1.0,0.82,0.55),step(0.55,hh(i*2.3))); s+=q*exp(-u*u*26.0)*exp(-el*(26.0+60.0*hh(i*4.4)))*smoothstep(0.30,0.75,texture2D(uCloud,vec2(i*0.137,el*9.0+uTime*0.02)).r*0.9+n.y*1.2); } } c+=s*0.60*br*smoothstep(300.0,1400.0,dist);
        c+=vec3(1.0,0.36,0.14)*pow(max(dot(normalize(vec3(R.x,R.y*0.35,R.z)),SUN_DIR),0.0),40.0)*0.55*br;
        // 港の灯
        vec2 hq=p-vec2(${c.cx(800).toFixed(1)},-829.0); float hd=length(hq*vec2(0.55,1.0)); c+=vec3(1.0,0.52,0.20)*0.55*exp(-hd/26.0)*br*(0.5+0.5*fr);
        c=mix(c,airColor(normalize(vec3(V.x,0.0,V.z)))*1.35,1.0-exp(-pow(dist*0.00016,1.1))); gl_FragColor=vec4(c,1.0); }` });
  const o = new THREE.Mesh(g, m); o.position.set(c.cx(800), c.sea, -(829 - 24)); o.frustumCulled = false; o.renderOrder = -3; return o;
}
// 対岸の山と、街の裏山。光る灯は塗り
export function buildHills(c, q) {
  const G = new THREE.Group(), A = [220, 320, 420, 520][q]; const mk = (r0, h, a0, a1, y0, cols, lights) => { const P = [], C = [], I = [], n = A; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n), x = Math.sin(a), z = -Math.cos(a), e = h(a), k = (r) => [x * r, r]; for (const [f, r, v] of [[0, 1, 0], [0.45, 1.05, 0.4], [1, 1.14, 1]]) { P.push(x * r0 * r, y0 + e * f, z * r0 * r); C.push(a, v, e); } } for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const o = i * 3 + k; I.push(o, o + 3, o + 1, o + 1, o + 3, o + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); const m = new THREE.ShaderMaterial({ defines: { TOWN: 1 }, side: THREE.DoubleSide, uniforms: { uTime: U.uTime }, vertexShader: 'attribute vec3 aH; varying vec3 vH,vV; void main(){ vH=aH; vec4 w=modelMatrix*vec4(position,1.0); vV=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `${AIR} ${SHORE} uniform float uTime; varying vec3 vH,vV; void main(){ vec3 V=normalize(vV); vec3 c=mix(${cols[0]},${cols[1]},vH.y); vec3 ac=airColor(normalize(vec3(V.x,0.02,V.z)))*1.5; c=mix(c,ac,${cols[2]}*(1.0-0.55*vH.y)); ${lights} gl_FragColor=vec4(c,1.0); }` }); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = -5; o.position.set(c.cx(800), 0, -805); G.add(o); return o; };
  const H1 = (a) => 40 + 560 * Math.pow(ridge2(a * 2.3 + 5, 1.3, 5, 77), 1.5) * (0.65 + 0.5 * noise2(a * 2.2, 3, 5)) * smooth(0, 0.35, 1.75 - Math.abs(a)), H2 = (a) => 30 + 300 * Math.pow(ridge2(a * 3.7 + 1, 4.3, 5, 31), 1.35);
  mk(8200, (a) => H1(a) * 1.75, -1.75, 1.75, c.sea - 4, ['vec3(0.050,0.056,0.120)', 'vec3(0.075,0.080,0.150)', '0.80'], ''); mk(6000, H2, -1.7, 1.7, c.sea - 4, ['vec3(0.022,0.028,0.062)', 'vec3(0.040,0.050,0.100)', '0.62'], 'float el=vV.y/length(vV.xz)-(-4.0)/6000.0; float e0=(cameraPosition.y-(' + c.sea.toFixed(2) + '))/6000.0; c+=shoreLights(atan(V.x,-V.z),V.y/length(V.xz)+e0,0.00042)*1.15;');
  // 裏山: 坂の上の、雪をかぶった林の山
  const b = mk(1500, (a) => (210 + 330 * Math.pow(ridge2(a * 2.1 + 9, 7.7, 5, 13), 1.3)) * smooth(1.35, 2.3, a) * smooth(2 * Math.PI - 1.35, 2 * Math.PI - 2.3, a), 1.35, 2 * Math.PI - 1.35, -120, ['vec3(0.040,0.050,0.105)', 'vec3(0.070,0.085,0.165)', '0.42'], ''); b.position.set(0, 0, -260);
  return G;
}
// 明かりのまわりの、ぼんやりした光。一度に描く板
export function buildHalos(list) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new Float32Array(list.length * 4), b = new Float32Array(list.length); list.forEach((p, i) => { a.set(p.slice(0, 4), i * 4); b[i] = p[4] ?? 1; }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(b, 1)); g.instanceCount = list.length;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime }, vertexShader: 'attribute vec4 aP; attribute float aK; varying vec2 vU; varying float vK; void main(){ vU=position.xy; vec4 mv=viewMatrix*vec4(aP.xyz,1.0); float d=-mv.z; vK=aK*exp(-d*0.0042)*smoothstep(1.0,5.0,d); float s=aP.w*(1.0+d*0.012); mv.xyz*=1.0-0.35/max(d,1.0); mv.xy+=position.xy*s; gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying vec2 vU; varying float vK; void main(){ float r=length(vU); float a=pow(max(0.0,1.0-r),2.6)*0.30+exp(-r*r*70.0)*0.55; gl_FragColor=vec4(vec3(1.0,0.56,0.22)*a*vK,1.0); }' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 12; return o;
}
// 小さな電球（綱・もみの木・船）
export function buildBulbs(list) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new Float32Array(list.length * 4), b = new Float32Array(list.length); list.forEach((p, i) => { a.set(p.slice(0, 4), i * 4); b[i] = p[4]; }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(b, 1)); g.instanceCount = list.length;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime }, vertexShader: 'attribute vec4 aP; attribute float aK; uniform float uTime; varying vec2 vU; varying float vK; void main(){ vU=position.xy; vec4 mv=viewMatrix*vec4(aP.xyz,1.0); float d=-mv.z; float s=max(aP.w,d*0.0011); vK=min(1.0,pow(aP.w/s,1.2)*1.6)*(0.85+0.15*sin(uTime*1.7+aK*40.0)); mv.xy+=position.xy*s*3.2; gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying vec2 vU; varying float vK; void main(){ float r=length(vU)*3.2; float a=(1.0-smoothstep(0.75,1.1,r))*3.6+pow(max(0.0,1.0-r/3.2),3.0)*0.55; gl_FragColor=vec4(vec3(1.0,0.66,0.32)*a*vK,1.0); }' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 11; return o;
}
