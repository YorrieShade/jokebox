// 空・遠くの山なみ・雲海
import * as THREE from 'three';
import { SUN, U, v3, AIR } from './common.js';
import { ridge2, fbm2, noise2, smooth, clamp, lerp } from '../noise.js';

export const SKY_GLSL = /* glsl */`
uniform sampler2D uCloud; uniform float uTime;
${AIR}
vec3 skyColor(vec3 d, bool disc){
  float s = max(dot(d, ${v3(SUN)}), 0.0), y = d.y;
  vec3 zen = vec3(0.085,0.165,0.40), mid = vec3(0.30,0.40,0.64);
  vec3 c = mix(mid, zen, smoothstep(0.08,0.75,y));
  float side = smoothstep(-0.6,1.0,dot(normalize(d.xz+1e-5), normalize(${v3(SUN)}.xz)));
  vec3 hor = mix(vec3(0.44,0.40,0.56), vec3(1.12,0.60,0.33), side*side);
  c = mix(c, hor, exp(-max(y,0.0)*mix(7.0,4.4,side)));
  c += vec3(1.0,0.46,0.16)*(0.42*pow(s,5.0)+0.8*pow(s,32.0)) + vec3(1.0,0.66,0.34)*2.6*pow(s,420.0);
  // うすい巻雲
  float yy = max(y,0.015)+0.10; vec2 uv = d.xz/yy;
  float ci = texture2D(uCloud, mat2(0.86,0.5,-0.5,0.86)*uv*vec2(0.055,0.13)+vec2(uTime*0.0006,0.1)).r;
  float ci2 = texture2D(uCloud, uv*0.17+vec2(0.3,uTime*0.0009)).b;
  float cl = smoothstep(0.50,0.86,ci+0.16*(ci2-0.5))*smoothstep(0.03,0.16,y)*(1.0-smoothstep(0.75,1.0,y)*0.5);
  vec3 lit = mix(vec3(0.72,0.50,0.54), vec3(1.7,0.92,0.52), pow(s,1.6)) + vec3(2.2,1.2,0.6)*pow(s,14.0);
  c = mix(c, lit, cl*0.62);
  c = mix(c, airColor(d), 1.0-smoothstep(-0.05,0.045,y));
  if(disc) c += vec3(1.0,0.72,0.42)*70.0*smoothstep(0.99988,0.99996,dot(d,${v3(SUN)}));
  return c;
}`;

export function buildSky(cloudTex) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
    uniforms: { uCloud: { value: cloudTex }, uTime: U.uTime, uDisc: { value: 1 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position,1.0); gl_Position = p.xyww; gl_Position.z = p.w*0.99999; }',
    fragmentShader: `varying vec3 vD; uniform float uDisc;\n${SKY_GLSL}\nvoid main(){ gl_FragColor = vec4(skyColor(normalize(vD), uDisc>0.5),1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), m);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

// 山なみ: 極座標の高さ場。陰影は頂点に焼く
export function buildMountains(q = 1, tex) {
  const A = Math.round(760 * q), R = Math.round(84 * q), base = -330;
  const r0 = 1500, r1 = 9000, a0 = -2.2, a1 = 2.2, sunAz = Math.atan2(SUN.x, -SUN.z);
  const hgt = (x, z) => {
    const r = Math.hypot(x, z), az = Math.atan2(x, -z);
    const near = smooth(1500, 2700, r) * (1 - smooth(3000, 4200, r)) * 0.46 * smooth(0.10, 0.5, Math.abs(az - sunAz + 0.12)) , far = smooth(3700, 6200, r) * (1 - 0.35 * smooth(7600, 9000, r));
    const n = ridge2(x * 0.00042 + 3.1, z * 0.00042 + 1.7, 7, 301), big = 0.5 + 0.5 * noise2(x * 0.00023, z * 0.00023, 77);
    const gap = 1 - 0.42 * Math.exp(-Math.pow((az - sunAz) / 0.2, 2));
    return base - 60 + (1 - smooth(1.75, 2.15, Math.abs(az))) * (near + far * gap) * (Math.pow(n, 1.45) * 1500 * (0.62 + 0.55 * big));
  };
  const P = new Float32Array((A + 1) * (R + 1) * 3), Cc = new Float32Array(P.length), H = new Float32Array((A + 1) * (R + 1));
  for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
    const t = j / R, r = lerp(r0, r1, Math.pow(t, 1.25)), a = lerp(a0, a1, i / A), x = Math.sin(a) * r, z = -Math.cos(a) * r, k = (j * (A + 1) + i);
    H[k] = hgt(x, z); P[k * 3] = x; P[k * 3 + 1] = H[k]; P[k * 3 + 2] = z;
  }
  const idx = [];
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + 1, c = a + A + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal.array;
  for (let k = 0; k < H.length; k++) {
    const nx = N[k * 3], ny = N[k * 3 + 1], nz = N[k * 3 + 2], x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2];
    let vis = 1; // 山どうしの影
    for (let s = 1; s <= 7 && vis > 0; s++) { const t = s * s * 26 + 60; const h = hgt(x + SUN.x * t, z + SUN.z * t); vis = Math.min(vis, clamp((y + SUN.y * t - h) / (t * 0.05) + 1, 0, 1)); }
    const nl = clamp(nx * SUN.x + ny * SUN.y + nz * SUN.z, 0, 1) * vis;
    const rock = 1 - smooth(0.52, 0.74, ny + 0.12 * noise2(x * 0.006, z * 0.006, 8) + 0.1 * noise2(x * 0.02, y * 0.02, 9));
    const al = [lerp(0.86, 0.17, rock), lerp(0.89, 0.16, rock), lerp(0.95, 0.17, rock)];
    const amb = 0.55 + 0.45 * ny;
    Cc[k * 3] = al[0] * (amb * 0.24 + nl * 4.2); Cc[k * 3 + 1] = al[1] * (amb * 0.33 + nl * 2.2); Cc[k * 3 + 2] = al[2] * (amb * 0.60 + nl * 1.1);
  }
  g.setAttribute('color', new THREE.BufferAttribute(Cc, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => { s.uniforms.uCl = { value: tex }; // 近い山の岩肌と雪ひだ
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMp = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMp; uniform sampler2D uCl;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = vec2(vMp.x+vMp.z*0.6, vMp.y*1.6); float a = texture2D(uCl, q/900.0).r, b = texture2D(uCl, vMp.xz/330.0+vMp.y/500.0).b, c2 = texture2D(uCl, q/210.0+0.3).r;
        float rk = smoothstep(0.50,0.66, a*0.55+b*0.30+c2*0.30); diffuseColor.rgb *= mix(1.12, 0.40, rk*0.8); diffuseColor.rgb *= 0.86+0.32*c2; }`); };
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false; m.renderOrder = -5;
  return m;
}

// 雲海
export function buildCloudSea(cloudTex) {
  const A = 160, R = 60, P = [], idx = [];
  for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
    const r = 120 + 8600 * Math.pow(j / R, 2.1), a = i / A * Math.PI * 2, x = Math.sin(a) * r, z = -Math.cos(a) * r;
    P.push(x, 0, z);
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + 1, c = a + A + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { uCloud: { value: cloudTex }, uTime: U.uTime }, side: THREE.DoubleSide,
    vertexShader: `uniform sampler2D uCloud; uniform float uTime; varying vec3 vP; varying vec3 vV; varying float vH;
      float hh(vec2 p){ return texture2D(uCloud,p/2600.0+uTime*0.00006).r*95.0+texture2D(uCloud,p/820.0).r*34.0; }
      void main(){ vec3 p=(modelMatrix*vec4(position,1.0)).xyz; vH=hh(p.xz); p.y+=vH; vP=p; vec4 mv=viewMatrix*vec4(p,1.0); vV=mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D uCloud; uniform float uTime; varying vec3 vP; varying vec3 vV; varying float vH; ${AIR}
      float hh(vec2 p){ return texture2D(uCloud,p/2600.0+uTime*0.00006).r*95.0+texture2D(uCloud,p/820.0).r*34.0+texture2D(uCloud,p/210.0).r*12.0; }
      void main(){ float e=9.0; float h=hh(vP.xz); vec3 n=normalize(vec3(h-hh(vP.xz+vec2(e,0.0)),e*0.8,h-hh(vP.xz+vec2(0.0,e))));
        vec3 L=${v3(SUN)}; float nl=dot(n,L); vec3 V=normalize((vec4(vV,0.0)*viewMatrix).xyz);
        vec3 c=vec3(0.36,0.42,0.62)*(0.62+0.38*n.y)+vec3(1.0,0.56,0.30)*(1.9*max(nl,0.0)+0.55*max((nl+0.6)/1.6,0.0));
        c+=vec3(1.0,0.55,0.25)*pow(max(dot(V,L),0.0),8.0)*0.9*smoothstep(40.0,110.0,h);
        gl_FragColor=vec4(applyAir(c,vV,viewMatrix,0.00016),1.0); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.position.set(0, -372, -500); mesh.frustumCulled = false; mesh.renderOrder = -4;
  return mesh;
}
