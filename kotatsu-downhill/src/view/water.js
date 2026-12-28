// 水の塗り。川と、これから作る海とで使い回す（GLSL の部品だけ。光の向きは common.js の SUN_DIR）
// 模様は uSnowTex（RG = 傾き、B・A = むら）を、流れにそってずらしながら 2 枚重ねて作る
export const WATER = /* glsl */`
// 流れる模様: 位置 q(m) を、流れの速さ sp(m/s) で q.y の向きへ運ぶ。伸びきる前に、ずらした 2 枚を入れ替える
void flowPhase(float t, float T, out vec3 f){ float a=fract(t/T), b=fract(t/T+0.5); f=vec3((a-0.5)*T,(b-0.5)*T,abs(2.0*a-1.0)); }
vec4 flowTex(sampler2D tx, vec2 q, float sp, vec3 f, vec2 sc){ return mix(texture2D(tx,(q-vec2(0.0,sp*f.x))*sc),texture2D(tx,(q-vec2(0.0,sp*f.y))*sc+vec2(0.37,0.61)),f.z); }
// 同じ物。if の中でも使えるように、q の勾配 dx, dy を渡す
vec4 flowTexG(sampler2D tx, vec2 q, float sp, vec3 f, vec2 sc, vec2 dx, vec2 dy){ return mix(textureGrad(tx,(q-vec2(0.0,sp*f.x))*sc,dx*sc,dy*sc),textureGrad(tx,(q-vec2(0.0,sp*f.y))*sc+vec2(0.37,0.61),dx*sc,dy*sc),f.z); }
// 水の中の色: 底の色が、深いほど青緑に沈む
vec3 waterBody(vec3 bed, float depth, vec3 deep){ vec3 k=exp(-depth*vec3(1.55,0.52,0.44)*2.2); return bed*k+deep*(1.0-k); }
float fresnelW(float nv){ return 0.020+0.93*pow(clamp(1.0-nv,0.0,1.0),4.6); }
// 泡: ft 模様(0..1)、a 量(0..1)
float foamCut(float ft, float a){ return smoothstep(1.02-a,1.30-a*0.92,ft); }
`;
