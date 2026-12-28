// 雪のマテリアル（地面・樹氷・岩・滑った跡で共用）と、地面のメッシュ
import * as THREE from 'three';
import { U, SUN, v3, inject } from './common.js';
import { clamp } from '../noise.js';
import { D0, DZ, ROWS, FINISH, KICKERS } from '../sim/course.js';

const PARS = /* glsl */`
uniform sampler2D uSnowTex, uBake; uniform vec4 uBakeRect; uniform float uSparkle, uTime; uniform vec3 uKPos; uniform vec2 uKRight;
varying vec3 vW; varying vec3 vWN;
uint hsh(uvec2 q){ q = q*uvec2(1597334677u,3812015801u); uint n=(q.x^q.y)*1597334677u; n^=n>>15; n*=2246822519u; n^=n>>13; return n; }
float spark(vec2 p, float c, vec3 H){
  vec2 q=p/c, i=floor(q), f=fract(q)-0.5; uint n=hsh(uvec2(ivec2(i))); 
  float a=float(n&1023u)/1023., b=float((n>>10)&1023u)/1023., e=float((n>>20)&1023u)/1023.;
  float t=fract(a*7.0+dot(H,vec3(3.1,1.7,2.9))*(6.0+9.0*b));
  return smoothstep(0.988,1.0,t)*smoothstep(0.34,0.08,length(f-0.3*(vec2(b,e)-0.5)));
}`;
const V_PARS = 'varying vec3 vW; varying vec3 vWN;\n';
const V_WORLD = `
{ vec4 wq = vec4(transformed,1.0); vec3 wn = objectNormal;
#ifdef USE_INSTANCING
 wq = instanceMatrix*wq; wn = mat3(instanceMatrix)*wn;
#endif
 vW = (modelMatrix*wq).xyz; vWN = normalize(mat3(modelMatrix)*wn); }`;

export function snowMaterial(mode = 'generic') {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0 });
  const terrain = mode === 'terrain', trail = mode === 'trail', rock = mode === 'rock', flat = terrain || trail;
  if (trail) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -6; }
  m.onBeforeCompile = (s) => {
    for (const k of ['uSnowTex', 'uBake', 'uBakeRect', 'uSparkle', 'uTime', 'uKPos', 'uKRight']) s.uniforms[k] = U[k];
    inject(s, {
      vPars: V_PARS + (terrain ? 'attribute vec3 aCo; varying vec3 vCo;\n' : '') + (trail ? 'attribute vec4 aT; attribute vec2 aDir; varying vec4 vT; varying vec2 vDir;\n' : ''),
      vWorld: V_WORLD + (terrain ? 'vCo = aCo;' : '') + (trail ? 'vT = aT; vDir = aDir;' : ''),
      fPars: PARS + (terrain ? 'varying vec3 vCo;\n' : '') + (trail ? 'varying vec4 vT; varying vec2 vDir;\n' : '') + 'float snowAO = 1.0; float glintK = 1.0; vec2 sp2;\n',
      fNormal: /* glsl */`
      {
        ${mode === 'juhyo' ? 'float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))); if(length(vViewPosition)<2.5+1.9*ig) discard;' : ''}
        vec3 Nw = normalize(vWN); float dist = length(vViewPosition);
        vec3 an = abs(Nw); vec2 p2 = vW.xz; ${flat ? '' : 'float sideways = step(an.y,0.62); p2 = sideways>0.5 ? (an.x>an.z ? vW.zy : vW.xy) : vW.xz;'}
        sp2 = p2;
        vec4 s1 = texture2D(uSnowTex, p2/3.7), s2 = texture2D(uSnowTex, mat2(0.8,0.6,-0.6,0.8)*p2/0.83), s0 = texture2D(uSnowTex, p2/37.0);
        float nearF = 1.0-smoothstep(12.0,90.0,dist);
        float tone = 0.90+0.20*(s0.a-0.5)+0.08*(s1.b-0.5);
        vec3 alb = vec3(0.90,0.925,0.965)*tone;
        float piste = 0.0;
        ${terrain ? /* glsl */`
        piste = (1.0-smoothstep(vCo.z-3.2, vCo.z+0.4, abs(vCo.x)+2.0*(s0.b-0.5)))*step(6.0,vCo.y)*(1.0-smoothstep(862.0,872.0,vCo.y));` : ''}
        vec2 dd = ((s1.xy-0.502)*mix(0.35,1.0,nearF)*0.62 + (s0.xy-0.502)*0.5)*mix(1.0,0.30,piste) + (s2.xy-0.502)*0.42*(1.0-smoothstep(3.0,20.0,dist));
        ${terrain ? /* glsl */`
        { // 圧雪車のあと: 細い畝と、車幅ごとの継ぎ目
          float fw = fwidth(vCo.x); float k = piste*smoothstep(0.35,0.55,s0.a+0.25*s1.a);
          dd.x += cos(vCo.x*6.2832/0.13)*0.135*k*(0.6+0.8*s1.a)*(1.0-smoothstep(0.012,0.045,fw));
          float seam = abs(fract(vCo.x/4.6+0.03*sin(vCo.y*0.05))-0.5)*4.6; float sm = (1.0-smoothstep(0.05,0.16,seam))*piste;
          dd.x += sm*0.35*(1.0-smoothstep(0.03,0.12,fw)); alb *= 1.0-0.06*sm;
          // コースを示す青い染料（本物の滑降コースと同じ）
          float br = smoothstep(0.30,0.62,s1.b+0.5*(s2.b-0.5));
          float e = abs(abs(vCo.x)-(vCo.z-1.4)); float ln = (1.0-smoothstep(0.10,0.22,e))*step(12.0,vCo.y)*step(vCo.y,${FINISH.toFixed(1)});
          ${KICKERS.map((k) => `{ float a = 1.0-smoothstep(${(k.w - 0.3).toFixed(2)},${(k.w - 0.1).toFixed(2)},abs(vCo.x)); float q = ${k.d.toFixed(2)}-vCo.y;
            ln = max(ln, a*max(1.0-smoothstep(0.12,0.22,abs(q-0.5)), 1.0-smoothstep(0.10,0.2,abs(q-6.0)))); }`).join('\n')}
          alb = mix(alb, vec3(0.05,0.16,0.62), ln*0.78*br);
          float fl = (1.0-smoothstep(0.28,0.36,abs(vCo.y-${FINISH.toFixed(1)})))*step(abs(vCo.x),vCo.z-1.0);
          alb = mix(alb, vec3(0.70,0.05,0.04), fl*0.85*br);
        }` : ''}
        ${trail ? /* glsl */`
        { float t = vT.x, a = abs(t), slip = vT.z;
          float g = (a-0.52)/0.075, b = (a-0.93)/0.07;
          float dh = sign(t)*( 0.050*2.0*g*exp(-g*g)/0.075 - (0.03+0.05*slip)*2.0*b*exp(-b*b)/0.07 );   // 溝と、両わきに寄せた雪
          float st = texture2D(uSnowTex, vec2(t*0.9, vT.y*0.012)).x-0.502, st2 = texture2D(uSnowTex, vec2(t*0.31+0.3, vT.y*0.03)).y-0.502;
          vec2 q = (s2.xy-0.502)*0.5 + (s1.xy-0.502)*0.3;
          dd = q + vDir*(-dh*0.42 + (st*1.5+st2*0.9)*(0.35+slip));
          alb *= 0.97; snowAO = 1.0-0.34*exp(-g*g)-0.08*(1.0-smoothstep(0.7,0.95,a)); glintK = 0.4;
          diffuseColor.a = (1.0-smoothstep(0.86,1.0,a+0.12*(s2.b-0.5)))*vT.w; }` : ''}
        vec3 Np = Nw + ${flat ? 'vec3(dd.x,0.0,dd.y)' : '(sideways>0.5 ? (an.x>an.z ? vec3(0.0,dd.y,dd.x) : vec3(dd.x,dd.y,0.0)) : vec3(dd.x,0.0,dd.y))*0.9'};
        normal = normalize((viewMatrix*vec4(normalize(Np),0.0)).xyz);
        ${rock ? /* glsl */`
        float cap = smoothstep(0.42,0.62,Nw.y+0.5*(s1.b-0.5)+0.35*(s2.b-0.5));
        alb = mix(vec3(0.115,0.105,0.10)*(0.6+0.9*s1.b)*(0.6+0.8*s2.b), alb, cap); glintK = cap;` : ''}
        diffuseColor.rgb = alb;
        vec2 bu = vec2((vW.x-uBakeRect.x)/uBakeRect.z, (uBakeRect.y-vW.z)/uBakeRect.w);
        vec2 inb = smoothstep(vec2(0.0),vec2(0.03,0.005),bu)*smoothstep(vec2(0.0),vec2(0.03,0.005),1.0-bu);
        vec2 bk = mix(vec2(1.0), texture2D(uBake, bu).rg, inb.x*inb.y);
        ${flat ? 'sunMask = bk.x; snowAO *= mix(0.42,1.0,bk.y);' : 'sunMask = mix(1.0, bk.x, 0.45);'}
        ${terrain || trail ? /* glsl */`
        { // こたつの真下のやわらかい影と、赤い明かりの照り返し
          vec3 q = vW-uKPos; vec2 f2 = vec2(-uKRight.y, uKRight.x); vec2 l = vec2(dot(q.xz,uKRight), dot(q.xz,f2));
          float h = max(0.0, uKPos.y-vW.y); vec2 e = max(abs(l)-vec2(0.9,1.0),0.0);
          float o = exp(-dot(e,e)*7.0/(1.0+h*5.0))/(1.0+h*0.75); snowAO *= 1.0-0.62*o;
        }` : ''}
        diffuseColor.rgb *= snowAO;
      }`,
      fEmis: /* glsl */`
      {
        vec3 V = normalize(vViewPosition), Ls = normalize((viewMatrix*vec4(${v3(SUN)},0.0)).xyz);
        float nl = dot(normal,Ls), nv = saturate(dot(normal,V));
        float sss = saturate((nl+0.5)/1.5)-saturate(nl);
        vec3 sc = vec3(1.0,0.45,0.24);
        totalEmissiveRadiance += sc*sss*0.85*(0.06+0.94*sunMask)*diffuseColor.rgb*glintK;
        float fwd = pow(saturate(dot(-V,Ls)),7.0);
        totalEmissiveRadiance += vec3(1.0,0.62,0.34)*fwd*(1.0-nv)*(1.0-nv)*1.1*sunMask*snowAO*glintK;
        vec3 Hw = normalize(((vec4(normalize(V+Ls),0.0))*viewMatrix).xyz);
        float d = length(vViewPosition), lod = log2(max(d,1.5)*0.75), l0 = floor(lod), c = 0.011*exp2(l0);
        float sp = mix(spark(sp2,c,Hw), spark(sp2+3.7,c*2.0,Hw), lod-l0);
        totalEmissiveRadiance += vec3(1.0,0.80,0.58)*sp*(5.0+16.0*fwd)*saturate(nl*4.0)*sunMask*uSparkle*glintK*(1.0-smoothstep(40.0,120.0,d));
      }`,
    });
  };
  m.customProgramCacheKey = () => 'snow-' + mode;
  return m;
}

export function buildTerrain(course, mat = snowMaterial('terrain')) {
  const g = new THREE.Group(), OFFS = course.offs, COLS = course.cols, n = ROWS * COLS;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), H = course.grid;
  for (let r = 0; r < ROWS; r++) {
    const d = D0 + r * DZ, cx = course.cxA[r], w = course.wA[r];
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c, k = i * 3, x = cx + OFFS[c];
      P[k] = x; P[k + 1] = H[i]; P[k + 2] = -d; C[k] = OFFS[c]; C[k + 1] = d; C[k + 2] = w;
      const e = Math.max(0.7, c > 0 ? (OFFS[Math.min(c + 1, COLS - 1)] - OFFS[c - 1]) * 0.5 : 1);
      const nx = course.heightDO(d, OFFS[c] - e) - course.heightDO(d, OFFS[c] + e);
      const o1 = x - course.cx(d + e), o0 = x - course.cx(d - e);
      const nz = (course.heightDO(d + e, o1) - course.heightDO(d - e, o0));
      const l = 1 / Math.hypot(nx, 2 * e, nz); N[k] = nx * l; N[k + 1] = 2 * e * l; N[k + 2] = nz * l;
    }
  }
  const pa = new THREE.BufferAttribute(P, 3), na = new THREE.BufferAttribute(N, 3), ca = new THREE.BufferAttribute(C, 3);
  const step = 64;
  for (let r0 = 0; r0 < ROWS - 1; r0 += step) {
    const r1 = Math.min(ROWS - 1, r0 + step), idx = [];
    for (let r = r0; r < r1; r++) for (let c = 0; c < COLS - 1; c++) {
      const a = r * COLS + c, b = a + 1, e = a + COLS, f = e + 1;
      idx.push(a, b, e, b, f, e);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', pa); geo.setAttribute('normal', na); geo.setAttribute('aCo', ca);
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    let ymin = 1e9, ymax = -1e9; for (let i = r0 * COLS; i < (r1 + 1) * COLS; i++) { ymin = Math.min(ymin, H[i]); ymax = Math.max(ymax, H[i]); }
    const zc = -(D0 + (r0 + r1) / 2 * DZ);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (ymin + ymax) / 2, zc), Math.hypot(345, (ymax - ymin) / 2, step * DZ / 2));
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(-345, ymin, -(D0 + r1 * DZ)), new THREE.Vector3(345, ymax, -(D0 + r0 * DZ)));
    const id2 = []; // 遠くは行を1つおきに（区切りの行はそのままなので、すき間は出ない）
    for (let r = r0; r < r1; r += 2) { const r2 = Math.min(r + 2, r1); for (let c = 0; c < COLS - 1; c++) { const a = r * COLS + c, b = a + 1, e = r2 * COLS + c, f = e + 1; id2.push(a, b, e, b, f, e); } }
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m); m.userData = { z: zc, hi: geo.index, lo: new THREE.BufferAttribute(new Uint32Array(id2), 1) };
  }
  g.material = mat;
  g.lod = (z) => { for (const m of g.children) { const u = m.userData, i = Math.abs(u.z - z) > 110 ? u.lo : u.hi; if (m.geometry.index !== i) m.geometry.setIndex(i); } };
  return g;
}

// 滑った跡（シュプール）。地面にはりつく帯。本人の跡と、先に滑った人たちの跡
const TW = [-1, -0.93, -0.78, -0.52, -0.25, 0, 0.25, 0.52, 0.78, 0.93, 1];
export class Trail {
  constructor(course, max = 2600, half = 1.12, mat = snowMaterial('trail')) {
    this.c = course; this.max = max; this.half = half; this.n = 0; this.W = TW.length;
    const g = (this.geo = new THREE.BufferGeometry()), k = max * this.W;
    const A = (n, name) => { const a = new THREE.BufferAttribute(new Float32Array(k * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.P = A(3, 'position'); this.N = A(3, 'normal'); this.T = A(4, 'aT'); this.D = A(2, 'aDir');
    const idx = new Uint32Array((max - 1) * (this.W - 1) * 6); let q = 0;
    for (let r = 0; r < max - 1; r++) for (let c = 0; c < this.W - 1; c++) { const a = r * this.W + c, b = a + 1, e = a + this.W, f = e + 1; idx.set([a, b, e, b, f, e], q); q += 6; }
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 1;
    this.nn = [0, 1, 0]; this.s = 0; this.last = null;
  }
  // 見える範囲だけ描く
  window(r0, r1) { const k = (this.W - 1) * 6, a = clamp(r0 | 0, 0, Math.max(0, this.n - 1)), b = clamp(r1 | 0, a, Math.max(0, this.n - 1)); this.geo.setDrawRange(a * k, (b - a) * k); }
  reset() { this.n = 0; this.last = null; this.s = 0; this.geo.setDrawRange(0, 0); }
  add(x, z, rx, rz, slip, alpha) {
    if (this.n >= this.max) return;
    const r = this.n, W = this.W, w = this.half * (1 + slip * 0.35);
    if (this.last) this.s += Math.hypot(x - this.last[0], z - this.last[1]);
    this.last = [x, z];
    for (let c = 0; c < W; c++) {
      const i = r * W + c, t = TW[c], px = x + rx * t * w, pz = z + rz * t * w;
      const a = Math.abs(t), up = 0.022 + (a > 0.9 && a < 0.97 ? 0.03 + slip * 0.05 : 0);
      this.P.setXYZ(i, px, this.c.height(px, pz) + up, pz);
      this.c.normal(px, pz, this.nn); this.N.setXYZ(i, ...this.nn);
      this.T.setXYZW(i, t, this.s, slip, alpha); this.D.setXY(i, rx, rz);
    }
    for (const a of [this.P, this.N, this.T, this.D]) { a.addUpdateRange(r * W * a.itemSize, W * a.itemSize); a.needsUpdate = true; }
    this.n++;
    this.geo.setDrawRange(0, Math.max(0, this.n - 1) * (W - 1) * 6);
  }
}
