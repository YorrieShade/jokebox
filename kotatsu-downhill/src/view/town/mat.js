// 街の塗り。動かない物は1つの材質で塗り分ける（描画回数を増やさない）。明かりは本物の光源ではなく、窓は光る面、
// 地面と壁は「明かりの地図」（uLight）で照らす。窓の中は、奥行きのある部屋を1枚の面の上で計算して見せる
import * as THREE from 'three';
import { U, inject, AIR } from '../common.js';

export const LIT = AIR + /* glsl */`
uniform sampler2D uLight, uSnowTex; uniform vec4 uLightRect; uniform float uTime;
vec4 lightAt(vec2 xz){ vec2 u=vec2((xz.x-uLightRect.x)/uLightRect.z,(uLightRect.y-xz.y)/uLightRect.w); vec2 k=smoothstep(vec2(0.0),vec2(0.02),u)*smoothstep(vec2(0.0),vec2(0.02),1.0-u); vec4 t=texture2D(uLight,u); return vec4(t.rgb*t.rgb*12.0*k.x*k.y, mix(1.0,t.a,k.x*k.y)); }
vec3 townAmb(vec3 N){ vec3 c=mix(vec3(0.055,0.052,0.085),vec3(0.155,0.205,0.420),N.y*0.5+0.5); float a=dot(N,SUN_DIR)*0.6+0.4; return c+vec3(0.50,0.21,0.17)*max(a,0.0)*max(a,0.0)*0.62; }
float h21(vec2 p){ p=fract(p*vec2(0.1031,0.1171)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.31+p.y*3.17); }
`;
const VS = /* glsl */`
attribute vec4 aCol, aM; attribute float aG;
varying vec3 vW, vN, vAirV; varying vec2 vU; varying vec4 vC, vM; varying float vG;
void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vU=uv; vC=aCol; vM=aM; vG=aG; vec4 mv=viewMatrix*w; vAirV=mv.xyz; gl_Position=projectionMatrix*mv; }`;
const FS = /* glsl */`
uniform sampler2D uSign; uniform float fogDensity;
varying vec3 vW, vN, vAirV; varying vec2 vU; varying vec4 vC, vM; varying float vG;
${LIT}
float box(vec2 p, vec2 a, vec2 b, vec2 w){ vec2 s=smoothstep(a-w,a+w,p)*(1.0-smoothstep(b-w,b+w,p)); return s.x*s.y; }
// 棚の品物: 瓶・箱・丸パン・皿。段ごとに棚板
vec3 goods(vec2 q, float r, vec3 wall, vec2 w){
  vec2 g=q*vec2(3.4,2.6); vec2 k=floor(g), f=fract(g); float id=h21(k+floor(r*50.0)+3.0), a=fract(id*7.3), b=fract(id*17.9); vec2 e=w*2.8+0.03; float x=abs(f.x-0.5), s;
  if(a<0.34) s=(1.0-smoothstep(0.17-e.x,0.17+e.x,x-0.09*smoothstep(0.42,0.60,f.y)*-1.0*step(f.y,0.0)-0.0+0.10*smoothstep(0.42,0.58,f.y)))*(1.0-smoothstep(0.80-e.y,0.80+e.y,f.y));   // 瓶
  else if(a<0.62) s=1.0-smoothstep(1.0-e.x*3.0,1.0+e.x*3.0,length((f-vec2(0.5,0.22))/vec2(0.34,0.20)));                                // 丸パン・鉢
  else if(a<0.88) s=(1.0-smoothstep(0.30-e.x,0.30+e.x,x))*(1.0-smoothstep(0.34+0.34*b-e.y,0.34+0.34*b+e.y,f.y)); else s=0.0;              // 箱
  vec3 it=a<0.34?mix(vec3(0.16,0.26,0.17),vec3(0.55,0.24,0.08),step(0.5,b)):a<0.62?mix(vec3(0.78,0.44,0.16),vec3(0.86,0.76,0.58),step(0.6,b)):mix(vec3(0.62,0.20,0.12),mix(vec3(0.84,0.70,0.44),vec3(0.24,0.33,0.38),step(0.66,b)),step(0.3,b));
  vec3 c=mix(wall*0.42,it*(0.75+0.35*f.y),s); return mix(c,vec3(0.30,0.17,0.08),1.0-smoothstep(0.045,0.075+w.y*2.6,f.y)); }
// 窓の中の部屋。p: 窓の左下からの位置(m)、sz: 窓の大きさ、d: 目線の向き（x 右, y 上, z 奥）
vec3 room(vec2 p, vec2 sz, vec3 d, float r, float shop, float lit, vec2 w){
  float r2=fract(r*7.13), r3=fract(r*13.7), r4=fract(r*31.3);
  vec3 lo=vec3(-0.7,-0.75,0.0), hi=vec3(sz.x+0.7,sz.y+(shop>0.5?0.5:0.75),shop>0.5?3.4:2.7); vec3 o=vec3(p,0.0);
  vec3 iv=1.0/(d+vec3(1e-4)); vec3 t=max((lo-o)*iv,(hi-o)*iv); float m=min(t.x,min(t.y,t.z)); vec3 q=o+d*m, u=(q-lo)/(hi-lo);
  vec3 warm=mix(vec3(1.0,0.56,0.20),vec3(1.0,0.74,0.42),r2);
  vec3 wall=mix(mix(vec3(0.62,0.40,0.24),vec3(0.70,0.58,0.40),r3),vec3(0.40,0.50,0.42),step(0.78,r4));
  vec3 c; float depthK=1.0;
  if(m==t.z){ c=wall*(0.88+0.12*step(0.5,fract(u.x*(hi.x-lo.x)*3.0))); // 奥の壁
    if(shop>0.5) c=goods(q.xy,r,c,w);
    else { vec2 a=vec2(mix(0.15,0.6,r3)*(hi.x-lo.x)+lo.x,0.62*sz.y); float fr=box(q.xy,a,a+vec2(0.55,0.45),w); c=mix(c,vec3(0.18,0.10,0.06),fr); c=mix(c,mix(vec3(0.6,0.5,0.3),vec3(0.25,0.35,0.45),r4),box(q.xy,a+0.05,a+vec2(0.50,0.40),w)); }
  } else if(m==t.y){ c=d.y>0.0?vec3(0.78,0.68,0.52):vec3(0.26,0.13,0.07); } else c=shop>0.5?goods(q.zy,r+0.3,wall,w)*0.9:wall*0.82;
  vec3 L=vec3(mix(lo.x,hi.x,0.5),hi.y-0.55,hi.z*0.55); float fall=1.0/(0.55+0.42*dot(q-L,q-L)); c*=warm*fall*2.1;
  // つり下げ灯と、窓ぎわの物の影絵
  float tl=L.z/max(d.z,0.02); vec2 pl=o.xy+d.xy*tl-L.xy; c+=warm*3.4*exp(-dot(pl,pl)*46.0)+warm*0.42*exp(-dot(pl,pl)*5.0);
  float ts=0.28/max(d.z,0.05); vec2 ps=o.xy+d.xy*ts; float sil=0.0;
  if(r3<0.24&&shop<0.5){ vec2 k=(ps-vec2(sz.x*0.5,0.0))/vec2(0.20,0.46); float a=atan(k.x,k.y); sil=1.0-smoothstep(0.7,0.8,length(k-vec2(0.0,0.75))*(1.0+0.35*sin(a*7.0+r*20.0))); sil=max(sil,box(ps,vec2(sz.x*0.5-0.10,0.0),vec2(sz.x*0.5+0.10,0.17),w)); }    // 鉢植え
  else if(r3<0.31&&shop<0.5){ vec2 k=ps-vec2(sz.x*0.42,0.12); sil=1.0-smoothstep(0.95,1.05,length(k/vec2(0.20,0.14))); sil=max(sil,1.0-smoothstep(0.95,1.05,length((k-vec2(0.13,0.17))/vec2(0.085,0.08)))); sil=max(sil,box(k-vec2(0.13,0.17),vec2(-0.075,0.04),vec2(-0.03,0.125),w)); sil=max(sil,box(k-vec2(0.13,0.17),vec2(0.03,0.04),vec2(0.075,0.125),w)); } // 猫
  c=mix(c,c*0.10,sil);
  // 下がったカーテン
  if(shop<0.5){ float cw=mix(0.10,0.30,r4)*sz.x, wob=0.02*sin(p.y*5.0+r*9.0), fo=0.72+0.28*sin(p.x*46.0+2.0*sin(p.y*3.0)); float e=min(p.x,sz.x-p.x)+wob; float cu=(1.0-smoothstep(cw-0.02,cw+0.02,e)); vec3 cc=mix(mix(vec3(0.92,0.70,0.42),vec3(0.86,0.36,0.20),step(0.55,r2)),vec3(0.70,0.68,0.44),step(0.85,r2)); c=mix(c,cc*warm*fo*0.72,cu*0.90); c=mix(c,vec3(1.0,0.86,0.62)*warm*0.62*(0.8+0.2*fo),(1.0-smoothstep(0.0,0.02,sz.y*0.42*step(0.5,r3)-p.y))*0.55*(1.0-cu)); }
  return c*lit;
}
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(cameraPosition-vW); int id=int(vM.x+0.5); float rnd=vM.y/255.0, ex=vM.z/255.0; float dist=length(vAirV);
  vec3 c=pow(vC.rgb,vec3(2.2)), e=vec3(0.0); vec2 u=vU, w=fwidth(u)*0.75+1e-4; float near=1.0-smoothstep(18.0,55.0,dist), snowOK=vC.a, spec=0.0, ao=1.0;
  float big=texture2D(uSnowTex,vec2(u.x+vG,u.y)*0.11).a, fine=texture2D(uSnowTex,u*0.9).b;
  if(id==1){ vec2 b=vec2(u.x/0.24,u.y/0.080); float row=floor(b.y); b.x+=0.5*mod(row,2.0); vec2 f=fract(b), k=floor(b); vec2 bw=w/vec2(0.24,0.080); float mo=smoothstep(0.02,0.05+bw.x,f.x)*smoothstep(0.02,0.05+bw.x,1.0-f.x)*smoothstep(0.05,0.12+bw.y,f.y)*smoothstep(0.05,0.12+bw.y,1.0-f.y); float t=h21(k); vec3 bc=c*(0.62+0.72*t)*mix(vec3(1.0),vec3(1.12,0.92,0.86),step(0.8,fract(t*7.0))); float fa=smoothstep(0.35,1.1,bw.y); c=mix(mix(vec3(0.34,0.30,0.29)*0.62,bc,mo),c*0.90,fa); c*=0.78+0.44*big; }
  else if(id==2){ c*=(0.80+0.30*big)*(0.94+0.12*fine); c*=0.86+0.14*smoothstep(0.0,1.6,vW.y-vG); }
  else if(id==3){ float f=fract(u.y/0.17), bw=w.y/0.17; float sh=smoothstep(0.0,0.10+bw,f)*(1.0-0.55*(1.0-smoothstep(0.0,0.20+bw,1.0-f))); c*=mix(0.46+0.60*sh,0.88,smoothstep(0.4,1.2,bw))*(0.88+0.2*big)*(0.96+0.08*h21(vec2(floor(u.y/0.17),floor(u.x/3.1+h21(vec2(floor(u.y/0.17),3.0))*3.0)))); }
  else if(id==4){ vec2 b=vec2(u.x/0.62,u.y/0.31); float row=floor(b.y); b.x+=0.5*mod(row,2.0); vec2 f=fract(b), k=floor(b), bw=w/vec2(0.62,0.31); float mo=smoothstep(0.0,0.045+bw.x,f.x)*smoothstep(0.0,0.045+bw.x,1.0-f.x)*smoothstep(0.0,0.08+bw.y,f.y)*smoothstep(0.0,0.08+bw.y,1.0-f.y); c*=mix((0.52+0.48*mo)*(0.74+0.46*h21(k)),0.86,smoothstep(0.4,1.2,bw.y))*(0.80+0.36*big); }
  else if(id==5){ vec2 b=vec2(u.x/0.27,u.y/0.22); float row=floor(b.y); b.x+=0.5*mod(row,2.0); vec2 f=fract(b); c*=(0.55+0.45*smoothstep(0.0,0.25,f.y))*(0.7+0.5*h21(floor(b)))*(0.8+0.2*smoothstep(0.0,0.1,f.x)); }
  else if(id==6||id==7){
    vec2 sz=vC.xy*vec2(8.0,8.0); vec3 T=normalize(cross(vec3(0.0,1.0,0.0),N)); vec3 d=-V; d=vec3(dot(d,T),d.y,-dot(d,N)); d.z=max(d.z,0.06); float r=fract(rnd+0.137);
    vec3 R=reflect(-V,N); float fr=0.04+0.60*pow(clamp(1.0-dot(N,V),0.0,1.0),4.0); vec3 sky=mix(vec3(0.05,0.075,0.17),vec3(0.30,0.16,0.18),pow(max(dot(R,SUN_DIR),0.0),2.0));
    float glassLit=ex; vec3 rm=room(u,sz,normalize(d),r,id==7?1.0:0.0,glassLit*2.1,w); vec3 avg=vec3(1.0,0.60,0.27)*glassLit*0.82*(0.8+0.4*rnd); rm=mix(rm,avg,smoothstep(70.0,190.0,dist)*0.8);
    float edge=min(min(u.x,sz.x-u.x),min(u.y,sz.y-u.y)); rm*=0.62+0.38*smoothstep(0.0,0.10,edge); float frost=smoothstep(0.42,0.0,length(min(u,sz-u)))*0.5*(0.5+0.8*fine); // すみの霜
    c=vec3(0.0); e=mix(rm+vec3(0.012,0.016,0.034),(townAmb(N)*0.5+rm*0.5),frost*(1.0-0.4*glassLit)); e=mix(e,sky,fr*(1.0-0.55*glassLit)); snowOK=0.0; }
  else if(id==8){ spec=0.35; c*=0.9+0.2*fine; }
  else if(id==9){ float g=texture2D(uSnowTex,vec2(u.x*1.9,u.y*0.10)).b; c*=0.66+0.62*g; float f=fract(u.x/0.16); c*=mix(1.0,0.72+0.28*smoothstep(0.0,0.08,f)*smoothstep(0.0,0.08,1.0-f),ex*near); }
  else if(id==10){ vec4 t=texture2D(uSign,u); if(t.a<0.5) discard; c=t.rgb*vC.rgb; e=c*ex*1.7; snowOK=0.0; }
  else if(id==11){ float f=fract(u.y/0.075), bw=w.y/0.075; c*=mix(0.42+0.72*smoothstep(0.0,0.45,f),0.80,smoothstep(0.35,1.0,bw)); }
  else if(id==12){ // 遠い家の壁: 窓を塗りで。uv は窓の升目
    vec2 k=floor(u), f=fract(u); float h=h21(k+floor(rnd*255.0+0.5)*vec2(1.7,3.1)), on=step(1.0-ex,h); float win=box(f,vec2(0.27,0.24),vec2(0.73,0.78),fwidth(u)*0.7+0.01), fr=box(f,vec2(0.21,0.18),vec2(0.79,0.84),fwidth(u)*0.7+0.01); float cr=max(1.0-smoothstep(0.02,0.03+fwidth(u.x),abs(f.x-0.5)),1.0-smoothstep(0.02,0.03+fwidth(u.y),abs(f.y-0.56))); c*=0.8+0.35*big; c=mix(c,c*1.5+0.02,fr*(1.0-win));
    vec3 wc=mix(vec3(1.0,0.50,0.17),vec3(1.0,0.72,0.38),fract(h*17.0)); c=mix(c,vec3(0.0),win); e=win*mix(vec3(0.030,0.045,0.095),wc*(0.75+0.9*fract(h*7.0))*(0.75+0.5*f.y)*(1.0-0.55*cr*(1.0-smoothstep(0.1,0.35,fwidth(u.x)))),on); snowOK=0.0; }
  else if(id==13){ float f=0.75+0.25*sin(uTime*(2.0+3.0*rnd)+rnd*40.0)*0.3; e=mix(vec3(1.0,0.60,0.24),c,0.35)*ex*4.6*f; c*=0.2; snowOK=0.0; }
  else if(id==14){ snowOK=1.0; vec4 q=texture2D(uSnowTex,vec2(vW.x+vW.y*0.7,vW.z-vW.y*0.4)*0.16); N=normalize(N+vec3(q.x-0.502,0.0,q.y-0.502)*0.62*near); }
  else if(id==15){ float f=step(0.5,fract(u.x/0.42)); c=mix(c,vec3(0.70,0.64,0.54),f)*(0.9+0.2*fine); snowOK*=0.75; e=c*ex*0.5; }
  else if(id==16){ c*=0.55+0.9*fine; }
  else if(id==17){ vec2 p=u; float r=length(p); float a=atan(p.x,p.y); float tick=(1.0-smoothstep(0.02,0.04,abs(fract(a/6.28318*12.0+0.5)-0.5)*r))*smoothstep(0.74,0.76,r)*(1.0-smoothstep(0.90,0.92,r)); vec2 q=mat2(cos(2.62),-sin(2.62),sin(2.62),cos(2.62))*p; float ha=box(p,vec2(-0.03,-0.1),vec2(0.03,0.74),vec2(0.01)); float hb=box(mat2(-0.866,-0.5,0.5,-0.866)*p,vec2(-0.045,-0.1),vec2(0.045,0.48),vec2(0.01)); c=vec3(0.0); e=vec3(1.0,0.80,0.50)*1.45*(1.0-0.3*r*r)*(1.0-0.92*max(tick,max(ha,hb))); snowOK=0.0; }
  // 上を向いた面には雪
  float sn=smoothstep(0.50,0.72,N.y+0.30*(big-0.5)+0.12*(fine-0.5))*snowOK; float cling=smoothstep(0.80,0.92,fine*0.5+big*0.62)*0.55*snowOK*near*step(N.y,0.5); sn=max(sn,cling);
  vec3 snow=vec3(0.80,0.84,0.90)*(0.90+0.16*(fine-0.5)+0.10*(big-0.5)); c=mix(c,snow,sn);
  float hg=vW.y-vG; vec4 L=lightAt(vW.xz+N.xz*1.15); float up=exp(-pow(max(hg-3.2,0.0)/3.6,2.0))*mix(0.55,1.0,smoothstep(-0.2,1.0,hg)); up*=mix(1.0,0.62,smoothstep(0.4,1.0,N.y)*smoothstep(3.0,5.0,hg));
  vec3 li=townAmb(N)*mix(0.72,1.0,smoothstep(-0.2,2.6,hg))+L.rgb*up*0.62;
  vec3 col=c*li+e; if(spec>0.0){ vec3 H=reflect(-V,N); col+=spec*(lightAt(vW.xz+H.xz*3.0).rgb*up*0.12+vec3(0.10,0.10,0.18)*pow(clamp(1.0-dot(N,V),0.0,1.0),3.0)); }
  col+=snow*sn*vec3(0.42,0.20,0.17)*pow(max(dot(-V,SUN_DIR),0.0),6.0)*pow(clamp(1.0-dot(N,V),0.0,1.0),2.0);
  gl_FragColor=vec4(applyAir(col,vAirV,viewMatrix,fogDensity),1.0);
}`;
export const FOG = 0.0017;
const base = () => ({ uLight: U.uLight, uLightRect: U.uLightRect, uSnowTex: U.uSnowTex, uTime: U.uTime, fogDensity: { value: FOG } });
export function townMaterial(sign) { return new THREE.ShaderMaterial({ defines: { TOWN: 1 }, uniforms: { ...base(), uSign: { value: sign } }, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide }); }
// 人・旗門の提灯など、動く小物。色は頂点に。aE: 光る強さ
export function figureMaterial(bones = 0) { // bones: 1人ぶんの部品を1回で描く（部品ごとの行列を uB に）
  return new THREE.ShaderMaterial({ defines: bones ? { TOWN: 1, BONES: bones } : { TOWN: 1 }, uniforms: { ...base(), uGlow: { value: 1 }, ...(bones ? { uB: { value: [] } } : {}) },
    vertexShader: `
      #ifdef BONES
      attribute float aB; uniform mat4 uB[BONES];
      #endif
      attribute vec3 color; attribute float aE; uniform float uGlow; varying vec3 vW,vN,vC,vAirV; varying float vE,vH; void main(){
      #ifdef USE_INSTANCING
      mat4 mm=modelMatrix*instanceMatrix;
      #ifdef USE_INSTANCING_COLOR
      vE=aE*instanceColor.r;
      #else
      vE=aE*uGlow;
      #endif
      #elif defined(BONES)
      mat4 mm=uB[int(aB+0.5)]; vE=aE;
      #else
      mat4 mm=modelMatrix; vE=aE*uGlow;
      #endif
      vec4 w=mm*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(mm)*normal); vC=color; vH=1.0; vec4 mv=viewMatrix*w; vAirV=mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float fogDensity; varying vec3 vW,vN,vC,vAirV; varying float vE,vH; ${LIT}
      void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(cameraPosition-vW), c=vC; vec3 L=lightAt(vW.xz+N.xz*0.5).rgb; float rim=pow(clamp(1.0-dot(N,V),0.0,1.0),3.0);
        vec3 li=townAmb(N)*1.05+L*(0.42+0.34*max(N.y,0.0)+0.24*max(dot(N,normalize(vec3(V.x,0.4,V.z))),0.0)); vec3 col=c*li+(c*vec3(1.0,0.66,0.36)*2.4+vec3(1.0,0.30,0.075)*c.r)*vE*2.2; col+=(0.03+c)*rim*(L*0.45+vec3(0.16,0.13,0.22)); gl_FragColor=vec4(applyAir(col,vAirV,viewMatrix,fogDensity),1.0); }`, side: THREE.DoubleSide });
}

// 地面。kind: road 石だたみ / walk 歩道と裏手の雪 / alley 小路 / stair 石段
// aCo = [道に直角な横ずれ, 道にそった距離, 縁石までの半幅, 種類]。こたつの影だけは three.js の影の地図を読む
export function groundMaterial(mode = 'ground') {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), trail = mode === 'trail'; m.defines.TOWN = 1; if (trail) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -6; }
  m.onBeforeCompile = (s) => {
    for (const k of ['uSnowTex', 'uLight', 'uLightRect', 'uTime', 'uKPos', 'uKRight', 'uLamp']) s.uniforms[k] = U[k];
    inject(s, {
      vPars: `varying vec3 vW, vWN; ${trail ? 'attribute vec4 aT; attribute vec2 aDir; varying vec4 vT;' : 'attribute vec4 aCo; varying vec4 vCo;'}\n`, vWorld: `vW=(modelMatrix*vec4(transformed,1.0)).xyz; vWN=objectNormal; ${trail ? 'vT=aT;' : 'vCo=aCo;'}`,
      fPars: `varying vec3 vW, vWN; ${trail ? 'varying vec4 vT;' : 'varying vec4 vCo;'} uniform vec3 uKPos, uLamp; uniform vec2 uKRight;\n` + LIT.replace(AIR, ''),
      fNormal: 'sunMask=0.0;',
      fOut: /* glsl */`{
        vec3 N0=normalize(vWN), V=normalize(cameraPosition-vW); float dist=length(vViewPosition), near=1.0-smoothstep(10.0,46.0,dist), mid=1.0-smoothstep(40.0,130.0,dist);
        vec4 s1=texture2D(uSnowTex,vW.xz/3.7), s2=texture2D(uSnowTex,mat2(0.8,0.6,-0.6,0.8)*vW.xz/0.83), s0=texture2D(uSnowTex,vW.xz/31.0);
        ${trail ? /* glsl */`
        float t=vT.x, a=abs(t), g=exp(-((a-0.52)/0.085)*((a-0.52)/0.085)), slip=vT.z, br=texture2D(uSnowTex,vec2(t*0.9,vT.y*0.012)).b;
        float al=clamp(g*0.95+0.34*(1.0-smoothstep(0.70,0.95,a))*(0.5+0.9*br)+slip*0.5*(1.0-smoothstep(0.8,1.0,a)),0.0,1.0)*(1.0-smoothstep(0.86,1.0,a))*vT.w;
        vec3 c=vec3(0.052,0.055,0.066); vec3 N=normalize(N0+vec3(s2.x-0.5,0.0,s2.y-0.5)*0.25); float wet=0.9, sn=0.0; float alpha=al*0.80;` : /* glsl */`
        float lat=vCo.x, S=vCo.y, hw=vCo.z, kind=vCo.w, a=abs(lat);
        vec3 N=N0; float wet=0.0, sn=1.0, alpha=1.0; vec3 stone=vec3(0.10);
        float road=(1.0-smoothstep(hw-0.05,hw+0.10,a)); float yard=smoothstep(1.4,1.6,kind);
        { // 石だたみ: 道を横切る列、石の頭は丸い。歩道は大きな板石
          float rowH=0.128, L0=0.175; vec2 q=vec2(lat/L0,S/rowH); q.y+=0.55*sin(lat*0.5)*0.6; float row=floor(q.y); q.x+=0.5*mod(row,2.0)+0.25*h21(vec2(row,7.0)); vec2 k=floor(q), f=fract(q)-0.5; float r=h21(k);
          vec2 fw=fwidth(vec2(lat/L0,S/rowH)); float fade=smoothstep(0.26,0.80,max(fw.x,fw.y)); vec2 g=vec2(f.x*L0,f.y*rowH)/vec2(L0*0.5,rowH*0.5); float ed=max(abs(g.x),abs(g.y)); float top=1.0-smoothstep(0.66,0.97,ed+0.10*(s2.b-0.5));
          vec3 co=mix(vec3(0.120,0.112,0.118),vec3(0.205,0.180,0.165),r)*(0.72+0.5*fract(r*9.7)); co=mix(co,vec3(0.150,0.105,0.095),step(0.86,fract(r*5.3))*0.6);
          top=mix(top,0.74,fade); float joint=(1.0-top)*(1.0-fade); float r2=h21(floor(vec2(lat/0.525+0.5*mod(floor(S/0.384),2.0),S/0.384))+9.0), f2=1.0-smoothstep(0.35,1.0,max(fwidth(lat)/0.525,fwidth(S)/0.384)); // 遠くでは、石3つぶんのむらで見せる
          stone=mix(co*(0.55+0.45*top),vec3(0.135,0.126,0.128)*(1.0+(r2-0.5)*0.9*f2),fade);
          vec2 tilt=(vec2(fract(r*13.1),fract(r*29.3))-0.5)*0.34+g*0.30*smoothstep(0.3,0.95,ed);
          vec2 gx=vec2(dFdx(lat),dFdy(lat)), px=vec2(dFdx(vW.x),dFdy(vW.x)), pz=vec2(dFdx(vW.z),dFdy(vW.z)); float det=px.x*pz.y-px.y*pz.x; vec2 dl=abs(det)>1e-9?vec2((gx.x*pz.y-gx.y*pz.x),(gx.y*px.x-gx.x*px.y))/det:vec2(1.0,0.0); dl=normalize(dl+1e-5); vec2 ds=vec2(dl.y,-dl.x);
          N=normalize(N0+vec3(dl.x*tilt.x+ds.x*tilt.y,0.0,dl.y*tilt.x+ds.y*tilt.y)*(1.0-fade)*0.9);
          // 薄い雪: 目地・端・まだらに残る。車輪と人の通った筋は石が出ている
          stone*=0.80+0.42*s1.b; float ruts=exp(-((a-0.95)/0.42)*((a-0.95)/0.42)); float cover=0.38+0.95*(s0.a-0.42)+0.55*(s1.b-0.45)+0.55*smoothstep(hw-1.9,hw-0.1,a)-0.30*ruts;
          sn=smoothstep(0.42,0.66,cover+0.34*joint-0.10*top+0.16*(s2.b-0.5)+0.30*(r2-0.5)*f2*fade); sn=max(sn,joint*0.55*smoothstep(0.10,0.40,cover)); wet=(1.0-sn)*top;
          if(a>hw+0.02||kind>0.5){ // 歩道・小路・広場
            vec2 p=vec2(lat,S)/vec2(0.62,0.55); p.x+=0.5*mod(floor(p.y),2.0); vec2 f2=abs(fract(p)-0.5); vec2 w2=fwidth(p); float j2=smoothstep(0.47-w2.x,0.49,max(f2.x,f2.y))*(1.0-smoothstep(0.3,0.9,max(w2.x,w2.y))); vec3 c2=vec3(0.165,0.155,0.155)*(0.75+0.5*h21(floor(p)));
            float side=kind>0.5&&kind<1.5?1.0:smoothstep(hw+0.02,hw+0.10,a); stone=mix(stone,c2*(1.0-0.45*j2),side); N=mix(N,N0,side); float c3=0.62+0.8*(s0.b-0.45)+0.4*(s1.b-0.5)-0.42*exp(-((a-hw-1.35)/0.5)*((a-hw-1.35)/0.5))*(1.0-step(0.5,kind))-0.35*step(0.5,kind)*exp(-lat*lat*0.6);
            sn=mix(sn,smoothstep(0.34,0.62,c3+0.2*j2),side); wet=mix(wet,(1.0-sn)*0.6,side); }
          if(kind>1.1&&kind<1.4){ // 石段: 踏み面の奥に雪、段鼻はすり減った石
            float f=S+0.10*(s1.b-0.5)+0.05*(s2.b-0.5); vec2 p=vec2(lat/0.95+floor(vW.y*3.7)*0.37,0.0); float j=smoothstep(0.012+fwidth(p.x),0.0,abs(fract(p.x)-0.5)); stone=vec3(0.215,0.200,0.190)*(0.72+0.5*h21(vec2(floor(p.x+0.5),floor(vW.y*3.7))))*(1.0-0.5*j)*(0.85+0.3*s2.b); float midw=exp(-lat*lat*0.10); sn=(1.0-smoothstep(0.50,0.66,f))*smoothstep(0.02,0.30,0.9-0.55*midw+0.8*(s1.b-0.5)-f*0.35); sn=clamp(sn,0.0,1.0); wet=(1.0-sn)*0.6; N=N0; }
          sn=max(sn*mix(0.12,1.0,smoothstep(0.25,0.6,N0.y)),yard);
        }
        vec3 sN=normalize(N0+vec3((s1.x-0.502)*0.55+(s2.x-0.502)*0.38*near,0.0,(s1.y-0.502)*0.55+(s2.y-0.502)*0.38*near)); N=normalize(mix(N,sN,sn));
        vec3 c=mix(stone,vec3(0.74,0.79,0.87)*(0.93+0.18*(s1.b-0.5)),sn);`}
        vec4 L=lightAt(vW.xz); float ks=1.0;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        { DirectionalLightShadow q=directionalLightShadows[0]; ks=getShadow(directionalShadowMap[0],q.shadowMapSize,q.shadowIntensity,q.shadowBias,q.shadowRadius,vDirectionalShadowCoord[0]); }
        #endif
        vec3 q=vW-uKPos; vec2 f2=vec2(-uKRight.y,uKRight.x), l=vec2(dot(q.xz,uKRight),dot(q.xz,f2)); float hh=max(0.0,uKPos.y-vW.y); vec2 ee=max(abs(l)-vec2(0.9,1.0),0.0); float oc=exp(-dot(ee,ee)*5.0/(1.0+hh*5.0))/(1.0+hh*0.75);
        vec3 li=townAmb(N)*L.a*(1.0-0.70*oc)+L.rgb*(0.72+0.28*N.y)*mix(1.0,ks,0.80)*(1.0-0.35*oc);
        li+=vec3(1.0,0.16,0.05)*0.16*exp(-dot(ee,ee)*5.0)*(1.0-smoothstep(0.0,0.9,hh));                        // こたつの赤い照り返し
        vec3 col=c*li;
        // 濡れた石に、先の明かりが伸びて映る
        vec3 R=reflect(-V,normalize(mix(N0,N,0.55))); float fr=0.05+0.95*pow(clamp(1.0-dot(N,V),0.0,1.0),4.0); vec2 rd=normalize(R.xz+1e-5); vec3 rf=(lightAt(vW.xz+rd*1.6).rgb*0.45+lightAt(vW.xz+rd*4.5).rgb*0.40+lightAt(vW.xz+rd*9.0).rgb*0.30); vec3 sk=airColor(normalize(vec3(R.x,max(R.y,0.02),R.z)))*2.2; col+=(rf*0.62+sk*0.65)*fr*(wet*0.85+sn*0.10)*mix(0.35,1.0,ks);
        gl_FragColor=vec4(col,alpha); }`,
    });
  };
  m.customProgramCacheKey = () => 'town-' + mode; return m;
}
