// 樹氷・針葉樹・岩。近くは立体、遠くは焼いた板。影は最初に一度だけ地面の地図へ焼く
import * as THREE from 'three';
import { U, SUN, v3, inject, SUN_COL } from './common.js';
import { snowMaterial } from './snow.js';
import { makeBranch } from './textures.js';
import { rng, lerp, fbm3, noise3, clamp, smooth } from '../noise.js';

class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  v(p, n, u, v, c) { this.p.push(...p); this.n.push(...n); this.uv.push(u, v); this.c.push(c, c, c); return this.p.length / 3 - 1; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
}
export const FIR_H = 8.2;
function firGeo(seed) {
  const R = rng(seed), g = new Geo(), H = FIR_H * (0.92 + R() * 0.16), W = 1.75 + R() * 0.35;
  // 幹
  for (let k = 0; k <= 4; k++) for (let a = 0; a <= 6; a++) { const t = k / 4, an = a / 6 * Math.PI * 2, r = 0.15 * (1 - t * 0.93); g.v([Math.cos(an) * r, t * H * 0.97, Math.sin(an) * r], [Math.cos(an), 0, Math.sin(an)], 0.012, 0.5, 0.35); }
  for (let k = 0; k < 4; k++) for (let a = 0; a < 6; a++) { const o = k * 7 + a; g.i.push(o, o + 7, o + 1, o + 1, o + 7, o + 8); }
  const tiers = 17;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1), y = lerp(0.62, H - 0.42, Math.pow(f, 0.92)), rad = (W * Math.pow(1 - f, 0.82) + 0.20) * (0.88 + R() * 0.24);
    const n = Math.round(lerp(8, 4, f)), a0 = R() * 6.28;
    for (let b = 0; b < n; b++) {
      const an = a0 + (b + (R() - 0.5) * 0.5) / n * Math.PI * 2, len = rad * (0.8 + R() * 0.35), wd = len * lerp(0.42, 0.55, f) * (0.9 + R() * 0.25) + 0.05;
      const ca = Math.cos(an), sa = Math.sin(an), jy = (R() - 0.5) * 0.34 * (1 - f * 0.6), up = lerp(-0.16, 0.42, f) + (R() - 0.5) * 0.26, droop = lerp(0.42, 0.25, f);
      const S = 3, base = g.p.length / 3;
      for (let s = 0; s <= S; s++) {
        const u = s / S, r = len * u, yy = y + jy + up * r - droop * len * u * u * 0.8;
        for (const q of [-1, 0, 1]) {
          const w = q * wd * (0.45 + 0.55 * Math.sin(Math.min(1, u * 1.15 + 0.22) * Math.PI * 0.62)), dy = -Math.abs(w) * 0.62;
          const px = ca * r - sa * w, pz = sa * r + ca * w;
          const nn = [ca * 0.55 * (0.4 + u) - sa * q * 0.32, 0.72, sa * 0.55 * (0.4 + u) + ca * q * 0.32], l = Math.hypot(...nn);
          g.v([px, yy + dy, pz], nn.map((x) => x / l), lerp(0.03, 0.995, u), 0.5 + q * 0.49, clamp((0.30 + 0.70 * u) * (0.72 + 0.28 * f), 0, 1));
        }
      }
      for (let s = 0; s < S; s++) for (let q = 0; q < 2; q++) { const o = base + s * 3 + q; g.i.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); }
    }
  }
  return g.build();
}
// 樹氷: 雪と氷でふくれた柱
function juhyoGeo(seed, na, nh) {
  const R = rng(seed), g = new Geo(), H = 4.3 + R() * 0.8, lean = 0.2 + R() * 0.25, sx = R() * 90;
  const lob = [...Array(9)].map(() => ({ y: 0.12 + R() * 0.8, a: R() * 6.28, r: 0.25 + R() * 0.35, s: 0.10 + R() * 0.12 }));
  for (let k = 0; k <= nh; k++) for (let a = 0; a <= na; a++) {
    const t = k / nh, an = a / na * Math.PI * 2;
    let r = 1.42 * Math.pow(Math.max(0, 1 - t), 0.72) * (1 + 0.20 * Math.sin(t * 19 + sx + Math.sin(an + sx) * 1.6) * (1 - t)) + 0.05 * (1 - t);
    for (const l of lob) { let da = Math.abs(an - l.a); da = Math.min(da, Math.PI * 2 - da); r += l.r * 1.05 * Math.exp(-((t - l.y) ** 2) / (l.s * l.s) - da * da * 1.6) * (1 - t * 0.35); }
    const c = Math.cos(an), s = Math.sin(an), top = 1 - smooth(0.86, 1, t);
    r *= 1 + top * (0.62 * fbm3(c * 1.9 + sx, t * 6.2, s * 1.9, 4, seed) + 0.17 * noise3(c * 4.5 + sx, t * 15, s * 4.5, 7));
    if (t < 0.08) r *= 1.12 - t;
    const bend = lean * t * t;
    g.v([c * r + bend, t * H - 0.15, s * r + bend * 0.4], [0, 1, 0], a / na, t, 1);
  }
  for (let k = 0; k < nh; k++) for (let a = 0; a < na; a++) { const o = k * (na + 1) + a; g.i.push(o, o + na + 1, o + 1, o + 1, o + na + 1, o + na + 2); }
  const b = g.build(); b.computeVertexNormals();
  const N = b.attributes.normal; for (let k = 0; k <= nh; k++) { const i = k * (na + 1), j = i + na, x = N.getX(i) + N.getX(j), y = N.getY(i) + N.getY(j), z = N.getZ(i) + N.getZ(j), l = Math.hypot(x, y, z) || 1; N.setXYZ(i, x / l, y / l, z / l); N.setXYZ(j, x / l, y / l, z / l); }
  return b;
}
export function rockGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 5), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    let r = 1 + 0.5 * fbm3(x * 1.1 + seed, y * 1.1, z * 1.1, 4, seed) - 0.22 * Math.abs(noise3(x * 2.3, y * 2.3 + seed, z * 2.3, seed));
    P.setXYZ(i, x * r * 1.05, y * r * 0.86 + 0.12, z * r * 0.95);
  }
  g.computeVertexNormals(); return g;
}

function firMaterial(map, sun = SUN, back = 'vec3(1.0,0.50,0.25)') {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.85, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uBake = U.uBake;
    inject(s, {
      vPars: 'varying vec3 vNo; varying float vHg;', vMain: 'vNo = normal; vHg = position.y;',
      fPars: 'varying vec3 vNo; varying float vHg;\n',
      // 両面とも同じ法線を使い、ひとかたまりの木として陰影をつける
      fColor: '{ float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))); if(length(vViewPosition)<2.5+1.9*ig) discard; }\n',   // カメラの目の前の枝は透かす
      fNormal: 'normal = normalize(vNormal);',
      fEmis: `{ vec3 V = normalize(vViewPosition), Ls = normalize((viewMatrix*vec4(${v3(sun)},0.0)).xyz);
        float sn = smoothstep(0.35,0.75,diffuseColor.b); float w = saturate((dot(normal,Ls)+0.5)/1.5);
        float bk = pow(saturate(dot(-V,Ls)),4.0);
        totalEmissiveRadiance += ${back}*diffuseColor.rgb*(w*0.5*sn + bk*(0.35+1.5*sn)*vColor.r*vColor.r); }`,
    });
  };
  m.customProgramCacheKey = () => 'fir' + (sun === SUN ? '' : v3(sun));
  return m;
}

export class Forest {
  constructor(course, renderer, scene, quality, { sun = SUN, back, place } = {}) { // sun, back: 日の向きと、葉を透ける光の色
    this.sun = sun; this.c = course; this.group = new THREE.Group(); this.q = quality;
    const bt = (this.branch = makeBranch());
    this.firG = [11, 22, 33].map(firGeo); this.firM = firMaterial(bt, sun, back); if (place) this.firM.defines[place] = 1;
    this.juG = [4, 5, 6].map((s) => juhyoGeo(s, 30, 40)); this.juL = [4, 5, 6].map((s) => juhyoGeo(s, 12, 14)); this.juM = snowMaterial('juhyo');
    this.roG = [1, 2, 3].map(rockGeo); this.roM = snowMaterial('rock');
    this.objs = course.objects;
    const I = (g, m, n, cast) => { const x = new THREE.InstancedMesh(g, m, n); x.count = 0; x.frustumCulled = false; x.castShadow = !!cast; x.receiveShadow = false; this.group.add(x); return x; };
    this.fir = this.firG.map((g) => I(g, this.firM, 420)); this.ju = this.juG.map((g) => I(g, this.juM, 260)); this.jl = this.juL.map((g) => I(g, this.juM, 700)); this.ro = this.roG.map((g) => I(g, this.roM, 80));
    this.mats = this.objs.map((o) => {
      const k = o.type === 'rock' ? o.s * 1.0 : o.s, m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.type === 'juhyo' ? (o.rot - Math.PI) * 0.25 : o.rot);
      return m.compose(new THREE.Vector3(o.x, o.y - (o.type === 'fir' ? 0.25 : 0.15) * k, o.z), q, new THREE.Vector3(k, k, k));
    });
    this.bakeImpostor(renderer, scene);
    this.imp = I(this.impG, this.impM, 2200);
    this.key = null;
  }
  // 遠くの木: 立体を一度だけ描いて板にする
  bakeImpostor(renderer, scene) {
    const W = 192, H = 384, rt = new THREE.WebGLRenderTarget(W * 3, H, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
    const cam = new THREE.OrthographicCamera(-2.4, 2.4, 9.3, -0.3, 0.1, 40); cam.position.set(0, 0, 14); cam.lookAt(0, 0, 0);
    const s = new THREE.Scene(); for (const l of scene.children.filter((o) => o.isLight)) { const c = l.clone(); c.castShadow = false; s.add(c); if (c.target) s.add(c.target); }
    const old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(); renderer.setClearColor(0x2a3036, 0);
    renderer.setRenderTarget(rt); renderer.clear(); const ac = renderer.autoClear; renderer.autoClear = false;
    this.firG.forEach((g, i) => { const m = new THREE.Mesh(g, this.firM); m.rotation.y = i; s.add(m); rt.viewport.set(i * W, 0, W, H); rt.scissor.set(i * W, 0, W, H); renderer.setRenderTarget(rt); renderer.render(s, cam); s.remove(m); });
    rt.viewport.set(0, 0, W * 3, H); rt.scissor.set(0, 0, W * 3, H); renderer.setRenderTarget(null); renderer.autoClear = ac; renderer.setClearColor(old, oa);
    this.impRT = rt;
    const g = (this.impG = new THREE.PlaneGeometry(4.8, 9.6)); g.translate(0, 4.5, 0);
    this.impM = new THREE.ShaderMaterial({
      defines: { ...this.firM.defines },
      fog: true, alphaToCoverage: true, side: THREE.DoubleSide,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), t: { value: rt.texture } },
      vertexShader: `#include <common>\n#include <fog_pars_vertex>\nvarying vec2 vUv; void main(){ vec3 o=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float s=length(instanceMatrix[1].xyz); float id=instanceMatrix[3].w; 
        vec3 r=normalize(vec3(viewMatrix[0][0],0.0,viewMatrix[2][0])); float k=floor(fract(o.x*7.31+o.z*3.17)*3.0); float fl=fract(o.x*3.7)>0.5?1.0:-1.0;
        vUv=vec2((uv.x+k)/3.0,uv.y); vec3 p=o+r*position.x*s*fl*(0.9+0.25*fract(o.z*5.3))+vec3(0.,position.y*s,0.); vec4 mvPosition=viewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
      fragmentShader: `#include <common>\n#include <fog_pars_fragment>\nuniform sampler2D t; varying vec2 vUv; void main(){ vec4 c=texture2D(t,vUv); float a=c.a; if(a<0.22) discard; c.rgb/=max(a,0.001); gl_FragColor=vec4(c.rgb, smoothstep(0.22,0.6,a));\n#include <fog_fragment>\n}`,
    });
  }
  // 影の地図: 太陽の向きに、木を地面へつぶして描く
  bakeShadows(renderer, extra = [], base) { // base: 地形そのものの影（R 日なた、G 暗がり）。川の谷で使う
    const SUN = this.sun, rc = U.uBakeRect.value, W = 1024, H = this.q >= 2 ? 4096 : 2048;
    const mk = () => new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
    const a = mk(), b = mk(), cam = new THREE.OrthographicCamera(rc.x, rc.x + rc.z, rc.w - rc.y, -rc.y, -10, 10);
    const mat = (tex, off) => new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true,
      uniforms: { t: { value: tex }, uT: { value: tex ? 1 : 0 } },
      vertexShader: `attribute vec3 aN; varying vec2 vUv; varying float vH; uniform float uT;
        void main(){ vUv=uv; vec3 b=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz; vec3 p=(instanceMatrix*vec4(position,1.0)).xyz; vec3 L=normalize(${v3(SUN)}+vec3(${off[0]},${off[1]},0.0));
        float h=dot(p-b,aN)-0.12; float t=max(h,0.0)/max(dot(L,aN),0.13); vec3 q=p-L*t; vH=t; gl_Position=projectionMatrix*viewMatrix*vec4(q.x,-q.z,0.0,1.0); }`,
      fragmentShader: `uniform sampler2D t; uniform float uT; varying vec2 vUv; varying float vH; void main(){ if(uT>0.5 && texture2D(t,vUv).a<0.4) discard; float d=mix(0.66,0.86,smoothstep(3.0,30.0,vH)); gl_FragColor=vec4(d,1.0,1.0,1.0); }`,
    });
    const near = this.objs.map((o, i) => [o, i]).filter(([o]) => o.type !== 'torii' && o.x > rc.x - 20 && o.x < rc.x + rc.z + 20);
    const s = new THREE.Scene(), nn = [0, 1, 0];
    const passes = this.q >= 2 ? [[0, 0], [0.012, 0.006], [-0.012, -0.004]] : [[0, 0], [0.01, 0]];
    for (const off of passes) {
      const mf = mat(this.branch, off), ms = mat(null, off);
      const put = (type, geos, m) => geos.forEach((g, v) => {
        const L = near.filter(([o]) => o.type === type && o.v === v); if (!L.length) return;
        const gg = g.clone(), x = new THREE.InstancedMesh(gg, m, L.length), an = new Float32Array(L.length * 3);
        L.forEach(([o, i], k) => { x.setMatrixAt(k, this.mats[i]); this.c.normal(o.x - SUN.x * 6, o.z - SUN.z * 6, nn, 5); an.set(nn, k * 3); });
        gg.setAttribute('aN', new THREE.InstancedBufferAttribute(an, 3)); x.frustumCulled = false; s.add(x);
      });
      put('fir', this.firG, mf); put('juhyo', this.juL, ms); put('rock', this.roG, ms);
      for (const e of extra) { const gg = e.geo.clone(), x = new THREE.InstancedMesh(gg, ms, 1); x.setMatrixAt(0, e.matrix); this.c.normal(e.matrix.elements[12], e.matrix.elements[14], nn, 3); gg.setAttribute('aN', new THREE.InstancedBufferAttribute(new Float32Array(nn), 3)); x.frustumCulled = false; s.add(x); }
    }
    // 木の根もとの暗がり
    const qg = new THREE.PlaneGeometry(2, 2), am = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv*2.-1.; vec3 b=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float s=length(instanceMatrix[0].xyz); gl_Position=projectionMatrix*viewMatrix*vec4(b.x+position.x*s*2.4,-b.z+position.y*s*2.4,0.,1.); }',
      fragmentShader: 'varying vec2 vUv; void main(){ float r=length(vUv); gl_FragColor=vec4(1.0,1.0-0.62*pow(max(0.0,1.0-r),1.4),1.0,1.0); }' });
    const x = new THREE.InstancedMesh(qg, am, near.length); near.forEach(([, i], k) => x.setMatrixAt(k, this.mats[i])); x.frustumCulled = false; s.add(x);
    const old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha();
    if (base) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, uniforms: { t: { value: base } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; void main(){ gl_FragColor=vec4(texture2D(t,v).rg,1.0,1.0); }' })); m.frustumCulled = false; m.renderOrder = -1; s.add(m); }
    renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(a); renderer.clear(); renderer.render(s, cam);
    // ぼかし
    const fs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: a.texture } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t; void main(){ vec2 e=vec2(1.0/${W}.0,1.0/${H}.0); vec4 c=texture2D(t,v)*0.28; for(int i=0;i<6;i++){ float a=float(i)*1.0472; c+=texture2D(t,v+e*vec2(cos(a),sin(a))*1.3)*0.12; } gl_FragColor=vec4(c.rgb,1.0); }` }));
    const s2 = new THREE.Scene(); s2.add(fs); renderer.setRenderTarget(b); renderer.render(s2, cam); renderer.setRenderTarget(null); renderer.setClearColor(old, oa);
    for (const q of [s, s2]) q.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); }); // 焼くためだけに作った形は捨てる（コースを切り替えても増えないように）
    a.dispose(); U.uBake.value = b.texture; this.bakeRT = b;
  }
  // 見えるぶんだけ並べ直す
  update(cam, dir, force) {
    const key = Math.round(cam.x / 6) + ',' + Math.round(cam.z / 6) + ',' + Math.round(Math.atan2(dir.x, dir.z) * 5);
    if (key === this.key && !force) return; this.key = key;
    const nf = [38, 58, 78, 95][this.q], nj = [30, 50, 75, 110][this.q], farMax = [330, 480, 700, 900][this.q];
    const L = [...this.fir, ...this.ju, ...this.jl, ...this.ro, this.imp]; for (const m of L) m.count = 0;
    const dl = Math.hypot(dir.x, dir.z) || 1, dx = dir.x / dl, dz = dir.z / dl;
    for (let i = 0; i < this.objs.length; i++) {
      const o = this.objs[i], x = o.x - cam.x, z = o.z - cam.z, r = Math.hypot(x, z);
      if (r > farMax) continue;
      const f = x * dx + z * dz; if (f < -9 || (r > 30 && f < r * 0.34)) continue;
      if (o.type === 'torii') continue;
      const m = o.type === 'rock' ? this.ro[o.v] : o.type === 'juhyo' ? (r < nj ? this.ju[o.v] : this.jl[o.v]) : r < nf ? this.fir[o.v] : this.imp;
      if (m.count < m.instanceMatrix.count) m.setMatrixAt(m.count++, this.mats[i]);
    }
    for (const m of L) m.instanceMatrix.needsUpdate = true;
  }
  // こたつの位置に日が当たっているか（木を円すいと見なす）
  sunAt(x, y, z) {
    const S = this.c.solid, d = -z; let vis = 1;
    const sl = Math.hypot(SUN.x, SUN.z), ux = SUN.x / sl, uz = SUN.z / sl, el = SUN.y / sl;
    let i = this.si || 0; while (i > 0 && S[i - 1].d > d - 6) i--; while (i < S.length && S[i].d < d - 6) i++; this.si = i;
    for (; i < S.length && S[i].d < d + 48; i++) {
      const o = S[i], ax = o.x - x, az = o.z - z, t = ax * ux + az * uz; if (t < 0.3 || t > 46) continue;
      const side = Math.abs(ax * uz - az * ux), h = y + t * el - o.y, H = (o.type === 'fir' ? 8 : o.type === 'juhyo' ? 4.4 : o.type === 'torii' ? 5 : 0.9) * o.s; if (h > H) continue;
      const w = (o.type === 'fir' ? 1.7 * (1 - h / H) + 0.15 : o.type === 'juhyo' ? 1.05 : o.type === 'torii' ? 0.2 : 0.9) * o.s;
      vis *= 1 - 0.88 * (1 - smooth(w - 0.35, w + 0.45, side));
    }
    return vis;
  }
}
