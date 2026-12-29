// 光・空気・共有の uniform。太陽は低く、進む先のやや右（逆光）
import * as THREE from 'three';

const AZ = 27 * Math.PI / 180, EL = 10.5 * Math.PI / 180;
export const SUN = new THREE.Vector3(Math.sin(AZ) * Math.cos(EL), Math.sin(EL), -Math.cos(AZ) * Math.cos(EL)).normalize();
export const SUN_COL = new THREE.Color(1.0, 0.64, 0.35);
// 街は日の沈んだ直後。残照は海の上（進む先のやや右）、低く赤い
export const TSUN = new THREE.Vector3(Math.sin(0.33) * Math.cos(0.10), Math.sin(0.10), -Math.cos(0.33) * Math.cos(0.10)).normalize();
// 百貨店は、天井の明かり。真上から、少し手前へ
export const CEIL = new THREE.Vector3(0.28, 1, 0.42).normalize();
// 川は冬の朝。日は、進む先のやや左から低く差す
export const RSUN = new THREE.Vector3(Math.sin(-0.47) * Math.cos(0.285), Math.sin(0.285), -Math.cos(-0.47) * Math.cos(0.285)).normalize();
// 海辺の坂は、蒸し暑い夏の夜。おぼろ月が、沖のやや右に低く出ている
export const MOON = new THREE.Vector3(Math.sin(0.17) * Math.cos(0.225), Math.sin(0.225), -Math.cos(0.17) * Math.cos(0.225)).normalize();
export const U = {
  uLamp: { value: new THREE.Vector3() },                       // こたつの所にとどく、街の明かり
  uLight: { value: null }, uLightRect: { value: new THREE.Vector4(-80, 60, 150, 910) }, // 街の明かりを地面に焼いた地図: x0, z0(手前), 幅, 奥行き
  uZone: { value: null }, uShake: { value: 0 },                 // 百貨店: 場所ごとの明るさと、うつわの鳴りぐあい
  uTime: { value: 0 },
  uSunVis: { value: 1 },       // こたつに日が当たっているか（木かげで下がる）
  uSnowTex: { value: null },
  uBake: { value: null },      // 木の影を焼いた地図
  uBakeRect: { value: new THREE.Vector4(-95, 90, 200, 1140) }, // x0, z0(手前), 幅, 奥行き
  uKPos: { value: new THREE.Vector3() }, uKRight: { value: new THREE.Vector2(1, 0) },
  uSparkle: { value: 1 },
  uLight2: { value: null }, uLit: { value: null }, uFlash: { value: 0 }, // 海辺の坂: 提灯の明かりの地図、距離ごとの灯りぐあい、花火の照り返し
};
export const v3 = (v) => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;

// こたつ・人・雪けむりは全コースで使い回す。街なら TOWN、百貨店なら STORE、川なら RIVER、海辺の坂なら FEST を材質に立てて、光の向きと色を切り替える
export const LIGHT = `
#ifndef SUN_DIR
#ifdef TOWN
#define SUN_DIR ${v3(TSUN)}
#define SUN_RGB vec3(0.62,0.34,0.36)
#elif defined(STORE)
#define SUN_DIR ${v3(CEIL)}
#define SUN_RGB vec3(0.34,0.28,0.21)
#elif defined(RIVER)
#define SUN_DIR ${v3(RSUN)}
#define SUN_RGB vec3(1.0,0.80,0.56)
#elif defined(FEST)
#define SUN_DIR ${v3(MOON)}
#define SUN_RGB vec3(0.40,0.50,0.60)
#else
#define SUN_DIR ${v3(SUN)}
#define SUN_RGB ${v3(new THREE.Vector3(SUN_COL.r, SUN_COL.g, SUN_COL.b))}
#endif
#endif
`;
const FLAG = { town: 'TOWN', depart: 'STORE', river: 'RIVER', fest: 'FEST' };
export const setPlace = (root, id) => root.traverse((o) => { for (const m of o.material ? [].concat(o.material) : []) { const f = FLAG[id], h = Object.values(FLAG).find((x) => m.defines?.[x]); if (h === f) continue; m.defines = { ...(m.defines || {}) }; if (h) delete m.defines[h]; if (f) m.defines[f] = 1; m.needsUpdate = true; } });

// 空気のかすみ: 太陽の方向ほど金色に、反対側ほど青く
export const AIR = LIGHT + /* glsl */`
#ifdef TOWN
vec3 airColor(vec3 dir){
  float s = max(dot(dir, SUN_DIR), 0.0);
  vec3 c = mix(vec3(0.050,0.072,0.170), vec3(0.150,0.115,0.185), smoothstep(0.0,0.98,s));
  c += vec3(0.62,0.235,0.115)*0.42*pow(s,9.0);
  return c*(1.0-0.3*smoothstep(0.0,0.5,dir.y));
}
vec3 applyAir(vec3 col, vec3 vp, mat4 vm, float dens){
  float dist = length(vp); vec3 dir = (vec4(vp/dist,0.0)*vm).xyz;
  float f = 1.0-exp(-pow(dist*dens,1.15));
  return mix(col, airColor(dir), f*0.93);
}
#elif defined(STORE)
vec3 airColor(vec3 dir){ return vec3(0.40,0.32,0.24); }
vec3 applyAir(vec3 col, vec3 vp, mat4 vm, float dens){ return mix(col, airColor(vp), 1.0-exp(-pow(length(vp)*0.0024,1.25))); }
#elif defined(RIVER)
vec3 airColor(vec3 dir){ // 朝もや: 日の方は白い金色、反対側は青い
  float s = max(dot(dir, SUN_DIR), 0.0);
  vec3 c = mix(vec3(0.30,0.42,0.60), vec3(0.56,0.60,0.66), smoothstep(-0.3,0.95,s));
  c += vec3(1.0,0.76,0.46)*(0.40*pow(s,5.0)+0.75*pow(s,34.0));
  return c*(1.0-0.22*smoothstep(0.0,0.5,dir.y));
}
vec3 applyAir(vec3 col, vec3 vp, mat4 vm, float dens){
  float dist = length(vp); vec3 dir = (vec4(vp/dist,0.0)*vm).xyz; float s = max(dot(dir, SUN_DIR), 0.0);
  float f = 1.0-exp(-pow(dist*dens*(1.0+0.8*pow(s,6.0)),1.05));
  return mix(col, airColor(dir), f*0.94);
}
#elif defined(FEST)
vec3 airColor(vec3 dir){ // 湿った夜気: 月の方は白くぼやけ、足もとは青緑
  float s = max(dot(dir, SUN_DIR), 0.0);
  vec3 c = mix(vec3(0.020,0.037,0.062), vec3(0.052,0.080,0.108), smoothstep(-0.3,1.0,s));
  c += vec3(0.30,0.33,0.32)*0.34*pow(s,14.0);
  return c*(1.0-0.35*smoothstep(0.0,0.5,dir.y));
}
vec3 applyAir(vec3 col, vec3 vp, mat4 vm, float dens){
  float dist = length(vp); vec3 dir = (vec4(vp/dist,0.0)*vm).xyz;
  return mix(col, airColor(dir), (1.0-exp(-pow(dist*dens,1.12)))*0.92);
}
#else
vec3 airColor(vec3 dir){
  float s = max(dot(dir, ${v3(SUN)}), 0.0);
  float up = clamp(dir.y, -1.0, 1.0);
  vec3 c = mix(vec3(0.24,0.33,0.56), vec3(0.50,0.42,0.50), smoothstep(-0.2,0.95,s));
  c += vec3(1.0,0.48,0.18)*(0.60*pow(s,6.0)+1.0*pow(s,40.0));
  return c*(1.0-0.25*smoothstep(0.0,0.5,up));
}
vec3 applyAir(vec3 col, vec3 vp, mat4 vm, float dens){
  float dist = length(vp);
  vec3 dir = (vec4(vp/dist,0.0)*vm).xyz;
  float s = max(dot(dir, ${v3(SUN)}), 0.0);
  float f = 1.0-exp(-pow(dist*dens*(1.0+0.9*pow(s,8.0)),0.92));
  return mix(col, airColor(dir), f*0.97);
}
#endif
`;
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG\nvarying vec3 vAirV;\n#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG\nvAirV = mvPosition.xyz;\n#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nuniform vec3 fogColor;uniform float fogDensity;varying vec3 vAirV;\n${AIR}\n#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG\ngl_FragColor.rgb = applyAir(gl_FragColor.rgb, vAirV, viewMatrix, fogDensity);\n#endif`;
// 太陽（0番目の平行光）だけに、自前の影 sunMask をかけられるようにする
const LFB = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight );\n#if UNROLLED_LOOP_INDEX == 0\n directLight.color *= sunMask;\n#endif');
export function inject(shader, { vPars = '', vMain = '', vWorld = '', fPars = '', fColor = '', fNormal = '', fEmis = '', fOut = '' }) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', () => '#include <common>\n' + vPars)
    .replace('#include <begin_vertex>', () => '#include <begin_vertex>\n' + vMain)
    .replace('#include <fog_vertex>', () => '#include <fog_vertex>\n' + vWorld);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', () => '#include <common>\nfloat sunMask = 1.0;\n' + LIGHT + fPars)
    .replace('#include <color_fragment>', () => '#include <color_fragment>\n' + fColor)
    .replace('#include <normal_fragment_maps>', () => '#include <normal_fragment_maps>\n' + fNormal)
    .replace('#include <emissivemap_fragment>', () => '#include <emissivemap_fragment>\n' + fEmis)
    .replace('#include <lights_fragment_begin>', () => LFB)
    .replace('#include <opaque_fragment>', () => '#include <opaque_fragment>\n' + fOut);
}

// 動く物（こたつ・人）用: 木かげと、逆光のふち光り
export function dyn(mat, { rim = 0.5, wrap = 0.0, extra = null, tint = null } = {}) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uSunVis = U.uSunVis; s.uniforms.uTime = U.uTime; s.uniforms.uLamp = U.uLamp;
    const col = tint ? v3(new THREE.Vector3(...tint)) : 'diffuseColor.rgb';
    inject(s, {
      fPars: 'uniform float uSunVis; uniform float uTime; uniform vec3 uLamp;\n' + (extra?.fPars || ''),
      vPars: extra?.vPars || '', vMain: extra?.vMain || '',
      fColor: extra?.fColor || '',
      fNormal: 'sunMask = uSunVis;\n' + (extra?.fNormal || ''),
      fEmis: `{ vec3 V = normalize(vViewPosition); vec3 Ls = normalize((viewMatrix*vec4(SUN_DIR,0.0)).xyz);
        float fr = pow(1.0-saturate(dot(normal,V)),3.0);
        float back = saturate(dot(-V,Ls)*0.6+0.4);
        totalEmissiveRadiance += SUN_RGB*fr*back*saturate(dot(normal,Ls)*0.7+0.5)*uSunVis*${rim.toFixed(2)}*(0.25+${col});
        ${wrap > 0 ? `totalEmissiveRadiance += ${col}*vec3(1.0,0.55,0.25)*saturate((dot(normal,Ls)+0.55)/1.55)*uSunVis*${wrap.toFixed(2)};` : ''}
        #if defined(TOWN) || defined(STORE) || defined(FEST)
        totalEmissiveRadiance += ${col}*uLamp*(0.55+0.45*(vec4(normal,0.0)*viewMatrix).y);
        #endif
      }\n` + (extra?.fEmis || ''),
    });
  };
  mat.customProgramCacheKey = () => 'dyn' + rim + wrap + (tint || '') + (extra ? extra.key : '');
  return mat;
}
