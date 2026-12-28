// 後処理: 明るい所のにじみ・光の筋・色の仕上げ。1/4 の大きさで軽く
import * as THREE from 'three';
import { SUN } from './common.js';
const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.0,1.0); }';
const sh = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: 'varying vec2 v;\n' + f, depthTest: false, depthWrite: false, toneMapped: false });
export class Post {
  constructor(r, q) {
    this.r = r; this.q = q; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const T = (s = 0) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: s, depthBuffer: s > 0 || s === -1 });
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q >= 3 ? 4 : q >= 1 ? 2 : 0, depthBuffer: true });
    this.d = [T(), T(), T(), T()]; this.u = [T(), T(), T()]; this.ray = T(); this.ray2 = T();
    this.mDown = sh({ t: { value: null }, e: { value: new THREE.Vector2() }, th: { value: 0 } }, `uniform sampler2D t; uniform vec2 e; uniform float th; void main(){ vec3 c=vec3(0.0); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.0:1.0, (i==0||i==2)?-1.0:1.0); vec3 s=min(texture2D(t,v+o*e).rgb,vec3(24.0)); if(th>0.0){ float l=max(s.r,max(s.g,s.b)); s*=smoothstep(th,th*2.6,l); s/=1.0+l*0.05; } c+=s; } gl_FragColor=vec4(c*0.25,1.0); }`);
    this.mUp = sh({ t: { value: null }, b: { value: null }, e: { value: new THREE.Vector2() }, k: { value: 0.8 } }, `uniform sampler2D t,b; uniform vec2 e; uniform float k; void main(){ vec3 c=texture2D(t,v).rgb*4.0; c+=(texture2D(t,v+vec2(e.x,0.0)).rgb+texture2D(t,v-vec2(e.x,0.0)).rgb+texture2D(t,v+vec2(0.0,e.y)).rgb+texture2D(t,v-vec2(0.0,e.y)).rgb)*2.0; c+=texture2D(t,v+e).rgb+texture2D(t,v-e).rgb+texture2D(t,v+vec2(e.x,-e.y)).rgb+texture2D(t,v+vec2(-e.x,e.y)).rgb; gl_FragColor=vec4(texture2D(b,v).rgb+c/16.0*k,1.0); }`);
    this.mRay = sh({ t: { value: null }, s: { value: new THREE.Vector2() }, st: { value: 0.12 }, k: { value: 1 } }, `uniform sampler2D t; uniform vec2 s; uniform float st,k; void main(){ vec2 d=(s-v)*st; vec3 c=vec3(0.0); float w=1.0,a=0.0; vec2 p=v; for(int i=0;i<8;i++){ c+=min(texture2D(t,p).rgb,vec3(6.0))*w; a+=w; w*=0.9; p+=d; } gl_FragColor=vec4(c/a*k,1.0); }`);
    this.mOut = sh({ t: { value: null }, b: { value: null }, r: { value: null }, s: { value: new THREE.Vector3() }, asp: { value: 1 }, time: { value: 0 }, speed: { value: 0 }, fade: { value: 0 }, exp: { value: 1 }, px: { value: new THREE.Vector2() } }, /* glsl */`
      uniform sampler2D t,b,r; uniform vec3 s; uniform float asp,time,speed,fade,exp; uniform vec2 px;
      vec3 agx(vec3 c){ // AgX（やわらかい白とび）
        const mat3 A=mat3(0.842479062253094,0.0423282422610123,0.0423756549057051,0.0784335999999992,0.878468636469772,0.0784336,0.0792237451477643,0.0791661274605434,0.879142973793104);
        c=A*c; c=clamp(log2(max(c,1e-10)),-12.47393,4.026069); c=(c+12.47393)/16.5; vec3 x2=c*c,x4=x2*x2;
        return 15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+0.4298*x2+0.1191*c-0.00232; }
      vec3 agxInv(vec3 c){ const mat3 B=mat3(1.19687900512017,-0.0528968517574562,-0.0529716355144438,-0.0980208811401368,1.15190312990417,-0.0980434501171241,-0.0990297440797205,-0.0989611768448433,1.15107367264116); return B*c; }
      void main(){
        vec2 q=v-0.5; float r2=dot(q*vec2(min(asp,1.6),1.0),q*vec2(min(asp,1.6),1.0));
        vec3 c;
        if(speed>0.01){ // 周辺だけ、進む向きに流れる
          float k=speed*smoothstep(0.14,0.62,r2)*0.026; c=texture2D(t,v).rgb*0.4+texture2D(t,v-q*k*0.35).rgb*0.25+texture2D(t,v-q*k*0.7).rgb*0.2+texture2D(t,v-q*k).rgb*0.15; }
        else c=texture2D(t,v).rgb;
        vec3 bl=texture2D(b,v).rgb; c=mix(c,bl*0.30,0.07)+bl*0.040; c+=texture2D(r,v).rgb*vec3(1.0,0.72,0.46)*s.z;
        c*=exp*(1.0-0.62*smoothstep(0.12,0.95,r2)); c=agx(c);
        // 仕上げ: 影は少し青く、光は金色に。こくを足す
        float l=dot(c,vec3(0.2126,0.7152,0.0722)); c=pow(max(c,0.0),vec3(1.34)); c=mix(vec3(dot(c,vec3(0.2126,0.7152,0.0722))),c,1.42); c*=mix(vec3(0.95,0.985,1.06),vec3(1.04,1.0,0.955),smoothstep(0.2,0.8,l));
        c=agxInv(c); c=clamp(c,0.0,1.0); c=pow(c,vec3(2.2)); c=mix(c*12.92,1.055*pow(max(c,0.0),vec3(0.41666))-0.055,step(0.0031308,c));
        float g=fract(sin(dot(gl_FragCoord.xy+mod(time*60.0,97.0)*vec2(3.7,1.9),vec2(12.9898,78.233)))*43758.5453)-0.5; c+=g*0.016;
        gl_FragColor=vec4(c*(1.0-fade),1.0); }`);
    this.sp = new THREE.Vector3(); this.sun = SUN; this.speed = 0; this.fade = 0; this.exposure = 1.22;
  }
  setSize(w, h) { this.w = w; this.h = h; this.main.setSize(w, h); let a = Math.max(2, w >> 1), b = Math.max(2, h >> 1); for (let i = 0; i < 4; i++) { this.d[i].setSize(a, b); if (i < 3) this.u[i].setSize(a, b); if (i === 1) { this.ray.setSize(a, b); this.ray2.setSize(a, b); } a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); } }
  pass(m, dst) { this.quad.material = m; this.r.setRenderTarget(dst); this.r.render(this.scene, this.cam); }
  render(scene, cam, time) {
    const r = this.r; r.setRenderTarget(this.main); r.clear(); r.render(scene, cam);
    const D = this.mDown.uniforms; let src = this.main;
    for (let i = 0; i < 4; i++) { D.t.value = src.texture; D.e.value.set(0.5 / src.width, 0.5 / src.height); D.th.value = i === 0 ? 1.15 : 0; this.pass(this.mDown, this.d[i]); src = this.d[i]; }
    const P = this.mUp.uniforms; let up = this.d[3]; for (let i = 2; i >= 0; i--) { P.t.value = up.texture; P.b.value = this.d[i].texture; P.e.value.set(1 / up.width, 1 / up.height); P.k.value = 0.95; this.pass(this.mUp, this.u[i]); up = this.u[i]; }
    // 太陽から伸びる光の筋
    const s = this.sp.copy(this.sun).multiplyScalar(1000).add(cam.position).project(cam), vis = s.z < 1 && this.rays ? Math.max(0, 1 - Math.max(0, Math.max(Math.abs(s.x), Math.abs(s.y)) - 1) / 0.7) : 0;
    if (vis > 0) { const R = this.mRay.uniforms; R.s.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5); R.t.value = this.d[1].texture; R.st.value = 0.095; R.k.value = 1; this.pass(this.mRay, this.ray); R.t.value = this.ray.texture; R.st.value = 0.013; this.pass(this.mRay, this.ray2); }
    const O = this.mOut.uniforms; O.t.value = this.main.texture; O.b.value = this.u[0].texture; O.r.value = this.ray2.texture; O.s.value.set(0, 0, vis * 0.16); O.asp.value = this.w / this.h; O.time.value = time; O.speed.value = this.speed; O.fade.value = this.fade; O.exp.value = this.exposure; O.px.value.set(1 / this.w, 1 / this.h);
    this.pass(this.mOut, null);
  }
}
