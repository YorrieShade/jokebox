// 百貨店の塗り。天井の灯は本物の光源ではなく模様で、同じ模様を床や陶器の映りこみにも使う（だから、灯と映りこみの位置が合う）
// 売り場ごとの明るさは uZone（進んだ距離の表）、灯だまりと物の足もとの暗がりは「明かりの地図」uLight で照らす
import * as THREE from 'three';
import { U, inject, AIR } from '../common.js';
import { FLOORS, STAIRS } from '../../sim/depart.js';

export const ID = { plain: 0, wood: 1, wall: 2, marble: 3, cloth: 4, china: 5, metal: 6, shelf: 7, food: 8, ceil: 9, sign: 10, step: 11, far: 12, lamp: 13, snow: 14, curtain: 15, leaf: 16, clock: 17, shutter: 18, mikan: 19, stone: 20, water: 21 };
// 天井の灯の並べ方
const KIND = { 8: 1, 7: 2, 6: 1, 5: 2, 1: 3, B1: 4 };
const f1 = (x) => x.toFixed(2), kindGL = FLOORS.filter((f) => KIND[f.n]).map((f, i, A) => `if(d>${f1(i ? (A[i - 1].d1 + f.d0) / 2 : 60)}&&d<${f1(A[i + 1] ? (f.d1 + A[i + 1].d0) / 2 : 786)}) return ${KIND[f.n]};`).join(' '), stairGL = STAIRS.map((s) => `step(${f1(s.d0)},d)*step(d,${f1(s.d1)})`).join('+');
export const LIT = AIR + /* glsl */`
uniform sampler2D uLight, uSnowTex, uZone; uniform vec4 uLightRect; uniform float uTime;
vec4 lightAt(vec2 xz){ vec2 u=vec2((xz.x-uLightRect.x)/uLightRect.z,(uLightRect.y-xz.y)/uLightRect.w); vec2 k=smoothstep(vec2(0.0),vec2(0.02),u)*smoothstep(vec2(0.0),vec2(0.02),1.0-u); vec4 t=texture2D(uLight,u); return vec4(t.rgb*t.rgb*12.0*k.x*k.y, mix(1.0,t.a,k.x*k.y)); }
vec4 zoneAt(float d){ return texture2D(uZone,vec2((d+60.0)/960.0,0.25)); }   // 明るさ rgb と、天井の高さ
float outAt(float d){ return texture2D(uZone,vec2((d+60.0)/960.0,0.75)).r; }  // 屋外か
int hallKind(float d){ ${kindGL} return 0; }
float stairAt(float d){ return ${stairGL}; }
float h21(vec2 p){ p=fract(p*vec2(0.1031,0.1171)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.31+p.y*3.17); }
float bx(vec2 p, vec2 h, float b){ vec2 s=1.0-smoothstep(h-b,h+b,abs(p)); return s.x*s.y; }
// 天井の灯 0..1。b: ぼけ
float panel(vec2 p, int k, float b){
  if(k==1){ vec2 q=vec2(mod(p.x+1.9,3.8)-1.9,mod(p.y,3.2)-1.6); return bx(q,vec2(1.25,0.17),0.03+b)*(1.0/(1.0+b*3.0)); }
  if(k==2){ vec2 q=mod(p+vec2(1.1,0.0),2.2)-1.1; return (1.0-smoothstep(0.13-0.02,0.15+b,length(q)))/(1.0+b*8.0); }
  if(k==3){ vec2 q=mod(p+3.0,6.0)-3.0; float e=max(abs(q.x),abs(q.y)); return smoothstep(1.55-b,1.70,e)*(1.0-smoothstep(1.86,2.0+b,e))/(1.0+b*3.0)+0.8*(1.0-smoothstep(0.30,0.36+b,length(q)))/(1.0+b*4.0); }
  if(k==4){ vec2 q=vec2(mod(p.x+1.3,2.6)-1.3,mod(p.y,2.4)-1.2); return bx(q,vec2(0.10,1.02),0.03+b)/(1.0+b*4.0); }
  vec2 q=mod(p+vec2(1.7,0.0),3.4)-1.7; return 0.7*(1.0-smoothstep(0.12,0.15+b,length(q)))/(1.0+b*8.0);
}
vec3 nightSky(vec3 r){ float y=max(r.y,0.0); return mix(vec3(0.165,0.120,0.140),vec3(0.020,0.027,0.062),smoothstep(0.0,0.45,y))+vec3(0.34,0.17,0.09)*exp(-y*13.0)*0.55; }
// 映りこみ。G: 足もとの床の高さ、ro: 面の粗さ
vec3 roomEnv(vec3 W, vec3 R, float G, float ro){
  float d=-W.z, o=outAt(d); vec4 z=zoneAt(d); vec3 side=z.rgb*vec3(0.52,0.46,0.39), c=side*(0.75+0.25*R.y);
  if(R.y>0.015){ float t=clamp((G+z.a-W.y)/R.y,0.0,90.0); vec2 p=W.xz+R.xz*t; float s=panel(p,hallKind(-p.y),0.02+ro*(0.35+t*0.10)); vec3 up=z.rgb*0.60+vec3(1.0,0.88,0.70)*s*3.0; c=mix(side,up,exp(-t*0.022)*smoothstep(0.015,0.10,R.y)); }
  return mix(c,nightSky(R),o);
}
// 面にとどく光。hg: 床からの高さ
vec3 storeLight(vec3 W, vec3 N, float hg){
  vec4 z=zoneAt(-W.z), L=lightAt(W.xz+N.xz*0.55); float o=outAt(-W.z), lo=1.0-smoothstep(0.0,1.3,hg), up=exp(-pow(max(hg-2.6,0.0)/3.6,2.0));
  vec3 a=z.rgb*mix(mix(vec3(0.62,0.56,0.50),vec3(0.55,0.62,0.85),o),vec3(1.0),N.y*0.5+0.5); a*=mix(1.0,0.35+0.65*L.a,lo);
  return a+L.rgb*up*(0.42+0.58*max(N.y,0.0));
}
vec3 haze(vec3 c, vec3 vp, vec3 W){ float dist=length(vp), o=outAt(-W.z); vec3 a=mix(vec3(0.60,0.51,0.41),vec3(0.13,0.105,0.135),o); float f=1.0-exp(-pow(dist*mix(0.0021,0.0026,o),1.25)); return mix(c,a,f); }
`;
const VS = /* glsl */`
#ifdef USE_INSTANCING
attribute vec3 aTint;
#endif
attribute vec4 aCol, aM; attribute float aG;
uniform vec3 uKPos; uniform float uShake, uTime;
varying vec3 vW, vN, vV3; varying vec2 vU; varying vec4 vC, vM; varying float vG;
void main(){
  #ifdef USE_INSTANCING
  mat4 mm=modelMatrix*instanceMatrix; vC=vec4(aTint,1.0); vG=mm[3].y-0.6;
  #else
  mat4 mm=modelMatrix; vC=aCol; vG=aG+modelMatrix[3].y;
  #endif
  vec4 w=mm*vec4(position,1.0);
  if(aM.x>4.5&&aM.x<5.5){ float q=uShake*exp(-max(distance(w.xyz,uKPos)-2.0,0.0)*0.35), h=aM.y*0.7; w.xyz+=q*vec3(sin(uTime*71.0+h),abs(sin(uTime*53.0+h*2.0))*1.2,cos(uTime*67.0+h))*0.006; } // うつわが鳴る
  vW=w.xyz; vN=normalize(mat3(mm)*normal); vU=uv; vM=aM; vec4 mv=viewMatrix*w; vV3=mv.xyz; gl_Position=projectionMatrix*mv; }`;
const FS = /* glsl */`
uniform sampler2D uSign;
varying vec3 vW, vN, vV3; varying vec2 vU; varying vec4 vC, vM; varying float vG;
${LIT}
float box(vec2 p, vec2 a, vec2 b, vec2 w){ vec2 s=smoothstep(a-w,a+w,p)*(1.0-smoothstep(b-w,b+w,p)); return s.x*s.y; }
// 棚の品物。k: 0 陶器 1 たたんだ服 2 化粧品 3 菓子の箱 4 本と小物
vec3 goods(vec2 u, float k, float rnd, vec3 back, vec2 w){
  vec2 sc=k<0.5?vec2(2.7,2.2):k<1.5?vec2(2.6,3.6):k<2.5?vec2(6.5,3.4):k<3.5?vec2(4.0,3.6):vec2(9.0,2.8); vec2 g=u*sc, c=floor(g), f=fract(g); float id=h21(c+floor(rnd*50.0)+3.0), a=fract(id*7.3), b=fract(id*17.9); vec2 e=w*sc*1.2+0.02; float x=abs(f.x-0.5), s=0.0; vec3 it=vec3(0.8);
  if(k<0.5){ if(a<0.45){ float r=length((f-vec2(0.5,0.50))/vec2(0.40,0.40)); s=1.0-smoothstep(1.0-e.x*2.0,1.0+e.x*2.0,r); it=mix(vec3(0.90,0.88,0.84),mix(vec3(0.10,0.20,0.48),vec3(0.55,0.22,0.12),step(0.6,b)),smoothstep(0.74,0.80,r)*(1.0-smoothstep(0.86,0.92,r))+0.8*(1.0-smoothstep(0.26,0.32,r))*step(0.5,b)); it*=0.80+0.35*f.y; }
    else if(a<0.75){ float h=0.30+0.30*b; s=(1.0-smoothstep(0.30-e.x,0.30+e.x,x+0.12*(1.0-f.y/h)))*(1.0-smoothstep(h-e.y,h+e.y,f.y)); it=mix(vec3(0.88,0.86,0.80),mix(vec3(0.20,0.33,0.36),vec3(0.62,0.40,0.22),step(0.5,b)),step(0.4,fract(b*9.0)))*(0.7+0.5*smoothstep(0.35,0.0,x)); }
    else { float h=0.72; float ww=0.10+0.16*smoothstep(0.62,0.30,f.y)*smoothstep(-0.05,0.18,f.y); s=(1.0-smoothstep(ww-e.x,ww+e.x,x))*(1.0-smoothstep(h-e.y,h+e.y,f.y)); it=mix(vec3(0.86,0.84,0.80),vec3(0.12,0.24,0.40),step(0.5,b))*(0.7+0.6*smoothstep(0.25,0.0,x)); } }
  else if(k<1.5){ float h=0.78, ly=fract(f.y/h*3.0); s=(1.0-smoothstep(0.42-e.x,0.42+e.x,x))*(1.0-smoothstep(h-e.y,h+e.y,f.y)); it=mix(vec3(0.86,0.85,0.82),mix(vec3(0.42,0.52,0.66),mix(vec3(0.20,0.24,0.34),vec3(0.60,0.42,0.30),step(0.75,a)),step(0.55,a)),step(0.35,a))*(0.62+0.42*smoothstep(0.0,0.35,ly)); }
  else if(k<2.5){ float h=0.34+0.42*b, neck=0.16+0.12*step(f.y,h*0.70); s=(1.0-smoothstep(neck-e.x,neck+e.x,x))*(1.0-smoothstep(h-e.y,h+e.y,f.y)); it=mix(mix(vec3(0.95,0.78,0.74),vec3(0.94,0.90,0.80),step(0.4,a)),vec3(0.62,0.70,0.78),step(0.75,a)); it=mix(it,vec3(0.80,0.62,0.30),step(h*0.70,f.y))*(0.75+0.5*smoothstep(0.2,0.0,x)); }
  else if(k<3.5){ float h=0.40+0.44*b; s=(1.0-smoothstep(0.40-e.x,0.40+e.x,x))*(1.0-smoothstep(h-e.y,h+e.y,f.y)); it=mix(vec3(0.62,0.10,0.09),mix(vec3(0.90,0.80,0.58),mix(vec3(0.16,0.28,0.22),vec3(0.32,0.16,0.26),step(0.8,a)),step(0.6,a)),step(0.3,a)); it=mix(it,vec3(0.93,0.88,0.74),box(f,vec2(0.30,h*0.36),vec2(0.70,h*0.64),e)); }
  else { float h=0.60+0.30*b; s=(1.0-smoothstep(0.46-e.x,0.46+e.x,x))*(1.0-smoothstep(h-e.y,h+e.y,f.y)); it=mix(vec3(0.46,0.14,0.10),mix(vec3(0.16,0.26,0.36),vec3(0.72,0.62,0.44),step(0.66,a)),step(0.33,a)); }
  vec3 o=mix(back*0.55*(0.55+0.45*f.y),it,s); float bd=1.0-smoothstep(0.045,0.055+e.y,f.y); return mix(o,vec3(0.40,0.28,0.18),bd); }
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(cameraPosition-vW); int id=int(vM.x+0.5); float rnd=vM.y/255.0, ex=vM.z/255.0, k=vM.w, dist=length(vV3), hg=vW.y-vG, near=1.0-smoothstep(16.0,45.0,dist);
  vec3 c=pow(max(vC.rgb,0.0),vec3(2.2)), e=vec3(0.0); vec2 u=vU, w=fwidth(u)*0.75+1e-4; float gl=0.0, ro=0.2; vec3 F0=vec3(0.04);
  float big=texture2D(uSnowTex,vec2(u.x+vG,u.y)*0.13).a, fine=texture2D(uSnowTex,u*0.9).b;
  if(id==1){ float g=texture2D(uSnowTex,vec2(u.x*0.22,u.y*2.3)).b, g2=texture2D(uSnowTex,vec2(u.x*0.05,u.y*0.7)+0.3).a; c*=0.62+0.50*g+0.30*(g2-0.5); gl=0.35; ro=0.5; }
  else if(id==2){ // 売り場の壁: 腰板・見切り・縦の目地
    float wd=smoothstep(1.12-w.y,1.12+w.y,hg); vec3 base=c*(0.96+0.08*(big-0.5)); float pn=fract(u.x/1.5), jo=1.0-smoothstep(0.004,0.010+w.x/1.5,min(pn,1.0-pn)); vec2 pq=vec2((pn-0.5)*1.5,hg-0.60); float fr=box(pq,vec2(-0.58,-0.36),vec2(0.58,0.36),w)-box(pq,vec2(-0.54,-0.32),vec2(0.54,0.32),w);
    vec3 woo=vec3(0.115,0.052,0.024)*(0.7+0.6*texture2D(uSnowTex,vec2(u.x*1.9,u.y*0.16)).b); c=mix(woo*(1.0-0.35*fr)*(1.0-0.5*jo),base*(1.0-0.10*jo),wd); float rail=smoothstep(1.05-w.y,1.05+w.y,hg)*(1.0-smoothstep(1.14-w.y,1.14+w.y,hg)); c=mix(c,vec3(0.42,0.27,0.10),rail); gl=mix(0.4,0.0,wd); ro=0.6; }
  else if(id==3){ float v=texture2D(uSnowTex,u*0.21+0.13*texture2D(uSnowTex,u*0.09).rg).b, v2=texture2D(uSnowTex,u*0.07).a; c*=0.90+0.20*v2-0.32*smoothstep(0.045,0.0,abs(v-0.52)); gl=1.0; ro=0.10; }
  else if(id==4){ float g=texture2D(uSnowTex,u*3.1).b; c*=0.80+0.40*g*near+0.20*(1.0-near); c+=c*0.55*pow(clamp(1.0-dot(N,V),0.0,1.0),2.5); }
  else if(id==5){ gl=1.3; ro=0.06; float b=step(0.5,fract(rnd*3.0)); c=mix(c,vec3(0.02,0.07,0.28),ex*smoothstep(0.80,0.86,u.x)*(1.0-smoothstep(0.92,0.97,u.x))*b); }
  else if(id==6){ F0=c; gl=1.0; ro=0.16; c*=0.22; }
  else if(id==7){ c=goods(u,k,rnd,c,w); e=c*ex*1.2; }
  else if(id==8){ // ガラスの棚の中の、菓子と惣菜
    vec2 g=u*vec2(5.0,6.0), q=floor(g), f=fract(g)-0.5; float t=h21(vec2(floor(q.x/4.0),q.y)+floor(rnd*70.0)), t2=fract(t*9.1); vec2 a=abs(f); float s=t<0.5?1.0-smoothstep(0.36,0.40+w.x*5.0,max(a.x,a.y)):1.0-smoothstep(0.38,0.42+w.x*5.0,length(f)); vec3 it=mix(mix(vec3(0.92,0.86,0.76),vec3(0.26,0.11,0.05),step(0.3,t2)),mix(vec3(0.72,0.34,0.10),vec3(0.36,0.46,0.16),step(0.85,t2)),step(0.6,t2)); it=mix(it,mix(vec3(0.75,0.08,0.06),vec3(0.95,0.55,0.12),step(0.5,t2)),(1.0-smoothstep(0.10,0.14+w.x*5.0,length(f-vec2(0.05,0.06))))*step(t,0.62)); c=mix(vec3(0.80,0.78,0.74),it*(0.85+0.3*(0.5-length(f))),s*(1.0-smoothstep(0.5,1.4,w.x*8.0)*0.4)); e=c*0.40; }
  else if(id==9){ // 天井
    float d=-vW.z; int hk=hallKind(d); float s=panel(vW.xz,hk,0.012+dist*0.0010); vec2 t=abs(fract(vW.xz/0.6)-0.5); vec2 tw=fwidth(vW.xz/0.6); float jo=smoothstep(0.485-tw.x,0.495,max(t.x,t.y))*(1.0-smoothstep(0.15,0.5,max(tw.x,tw.y))); c*=1.0-0.16*jo; e=vec3(1.0,0.88,0.70)*s*3.4; if(hk==3){ vec2 q=mod(vW.xz+3.0,6.0)-3.0; float m=max(abs(q.x),abs(q.y)); c*=mix(1.0,0.72,1.0-smoothstep(1.86,1.90,m))*(1.0-0.3*smoothstep(2.62,2.66,m)*(1.0-smoothstep(2.74,2.78,m))); } }
  else if(id==10){ vec4 t=texture2D(uSign,u); if(t.a<0.5) discard; c=t.rgb*c; e=c*ex*1.6; }
  else if(id==11){ // エスカレーターの段。u.y: 斜めにそった長さ、k: 上り 1 / 下り 0
    float s=(u.y+uTime*0.42*(k>0.5?1.0:-1.0))/0.40, f=fract(s), fw=fwidth(s); float cl=abs(fract(u.x/0.055)-0.5), cw=fwidth(u.x/0.055); vec3 st=vec3(0.30,0.30,0.32)*(0.75+0.5*smoothstep(0.10,0.30+cw,cl)*(1.0-smoothstep(0.4,1.0,cw))); st=mix(st,vec3(0.050),smoothstep(0.55-fw,0.60+fw,f)); st=mix(st,vec3(0.75,0.52,0.06),smoothstep(0.50-fw,0.52,f)*(1.0-smoothstep(0.54,0.56+fw,f))); c=mix(st,vec3(0.20),smoothstep(0.4,1.2,fw)); gl=0.35; ro=0.4; }
  else if(id==12){ // 遠くのビル: 窓を塗りで。uv は窓の升目
    vec2 q=floor(u), f=fract(u); float h=h21(q+floor(rnd*255.0+0.5)*vec2(1.7,3.1)), on=step(1.0-ex,h); vec2 fw=fwidth(u); float win=box(f,vec2(0.20,0.24),vec2(0.80,0.78),fw*0.7+0.01); vec3 wc=mix(vec3(1.0,0.56,0.22),mix(vec3(1.0,0.80,0.50),vec3(0.66,0.80,1.0),step(0.8,fract(h*29.0))),fract(h*17.0)); c=mix(c,vec3(0.0),win); e=win*mix(vec3(0.020,0.028,0.055),wc*(0.40+0.75*fract(h*7.0)),on); }
  else if(id==13){ float fl=1.0-0.06*rnd*(0.5+0.5*sin(uTime*(3.0+4.0*rnd)+rnd*40.0)); e=c*ex*5.0*fl; c*=0.25; }
  else if(id==14){ vec4 q=texture2D(uSnowTex,vec2(vW.x+vW.y*0.7,vW.z-vW.y*0.4)*0.16); N=normalize(N+vec3(q.x-0.502,0.0,q.y-0.502)*0.6*near); c=vec3(0.78,0.82,0.90)*(0.92+0.16*(fine-0.5)); }
  else if(id==15){ float f=step(0.5,fract(u.x/(k>0.5?0.9:0.42))); c=mix(c,vec3(0.80,0.77,0.70),f)*(0.72+0.28*sin(u.x*21.0+1.4*sin(u.y*3.0)))*(0.85+0.3*fine); e=c*ex*0.5; }
  else if(id==16){ c*=0.50+1.0*fine; c+=c*0.5*pow(clamp(1.0-dot(N,V),0.0,1.0),2.0); }
  else if(id==17){ vec2 p=u; float r=length(p), a=atan(p.x,p.y), aa=fwidth(r)+0.004; float tk=(1.0-smoothstep(0.018,0.018+aa,abs(fract(a/6.28318*12.0+0.5)-0.5)*r*0.52))*smoothstep(0.74,0.74+aa,r)*(1.0-smoothstep(0.90,0.90+aa,r)); // 八時まえ
    float hm=box(mat2(0.9135,0.4067,-0.4067,0.9135)*p,vec2(-0.022,-0.12),vec2(0.022,0.78),vec2(aa)), hh=box(mat2(-0.4695,0.8829,-0.8829,-0.4695)*p,vec2(-0.036,-0.10),vec2(0.036,0.50),vec2(aa)); c=vec3(0.0); e=vec3(1.0,0.90,0.70)*1.25*(1.0-0.25*r*r)*(1.0-0.94*max(tk,max(hm,hh))); }
  else if(id==18){ float f=fract(u.y/0.11), fw=w.y/0.11; c*=mix(0.45+0.75*smoothstep(0.0,0.35,f)*(1.0-0.55*smoothstep(0.75,1.0,f)),0.85,smoothstep(0.35,1.0,fw)); gl=0.35; ro=0.6; }
  else if(id==19){ float p=texture2D(uSnowTex,(vW.xy+vW.zz)*5.0).b; c*=0.90+0.25*(p-0.5)*near; e=c*vec3(1.0,0.45,0.10)*0.10; gl=0.55; ro=0.35; }
  else if(id==20){ vec2 b=vec2(u.x/0.9,u.y/0.45); float row=floor(b.y); b.x+=0.5*mod(row,2.0); vec2 f=fract(b), bw=w/vec2(0.9,0.45); float mo=smoothstep(0.0,0.02+bw.x,f.x)*smoothstep(0.0,0.02+bw.x,1.0-f.x)*smoothstep(0.0,0.04+bw.y,f.y)*smoothstep(0.0,0.04+bw.y,1.0-f.y); c*=mix((0.60+0.40*mo)*(0.86+0.24*h21(floor(b))),0.92,smoothstep(0.4,1.2,bw.y))*(0.86+0.28*big); }
  float o=outAt(-vW.z); if(o>0.02&&id!=14&&id!=13&&id!=10&&id!=12&&id!=18){ float sn=smoothstep(0.55,0.80,N.y+0.25*(big-0.5))*o*step(0.5,vC.a); c=mix(c,vec3(0.74,0.79,0.88),sn); gl*=1.0-sn; }
  vec3 li=storeLight(vW,N,hg); if(id==9) li*=0.92; vec3 col=c*li+e;
  if(gl>0.0){ vec3 R=reflect(-V,N); float fr=pow(clamp(1.0-dot(N,V),0.0,1.0),5.0); col+=roomEnv(vW,R,vG,ro)*(F0+(1.0-F0)*fr*(1.0-ro*0.8))*gl; }
  gl_FragColor=vec4(haze(col,vV3,vW),1.0);
}`;
export const FOG = 0.0008;
const base = () => ({ uLight: U.uLight, uLightRect: U.uLightRect, uSnowTex: U.uSnowTex, uTime: U.uTime, uZone: U.uZone, uKPos: U.uKPos, uShake: U.uShake });
export const storeMaterial = (sign) => new THREE.ShaderMaterial({ defines: { STORE: 1 }, uniforms: { ...base(), uSign: { value: sign } }, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide });
// ガラス: 映りこみだけを重ねる
export const glassMaterial = () => new THREE.ShaderMaterial({ defines: { STORE: 1 }, transparent: true, depthWrite: false, uniforms: base(), vertexShader: VS, side: THREE.DoubleSide,
  fragmentShader: `varying vec3 vW, vN, vV3; varying vec2 vU; varying vec4 vC, vM; varying float vG; ${LIT} void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(cameraPosition-vW), R=reflect(-V,N); float fr=0.05+0.75*pow(clamp(1.0-dot(N,V),0.0,1.0),4.0); vec3 c=roomEnv(vW,R,vG,0.08)*fr+vC.rgb*zoneAt(-vW.z).rgb*0.035; gl_FragColor=vec4(c,fr*0.55+0.04); }` });
// 人と、灯の柱。色は頂点に。aE: 光る強さ
export function figureMaterial(bones = 0) {
  return new THREE.ShaderMaterial({ defines: bones ? { STORE: 1, BONES: bones } : { STORE: 1 }, uniforms: { ...base(), ...(bones ? { uB: { value: [] } } : {}) }, side: THREE.DoubleSide,
    vertexShader: `
      #ifdef BONES
      attribute float aB; uniform mat4 uB[BONES];
      #endif
      #ifdef FIXG
      attribute float aG;
      #endif
      attribute vec3 color; attribute float aE; varying vec3 vW,vN,vC,vV3; varying float vE,vG; void main(){
      #ifdef USE_INSTANCING
      mat4 mm=modelMatrix*instanceMatrix; vG=mm[3].y;
      #ifdef USE_INSTANCING_COLOR
      vE=aE*instanceColor.r;
      #else
      vE=aE;
      #endif
      #elif defined(BONES)
      mat4 mm=uB[int(aB+0.5)]; vE=aE; vG=uB[0][3].y-0.88;
      #else
      mat4 mm=modelMatrix; vE=aE;
      #ifdef FIXG
      vG=aG;
      #else
      vG=mm[3].y;
      #endif
      #endif
      vec4 w=mm*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(mm)*normal); vC=color; vec4 mv=viewMatrix*w; vV3=mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vW,vN,vC,vV3; varying float vE,vG; ${LIT}
      void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(cameraPosition-vW), c=vC; float rim=pow(clamp(1.0-dot(N,V),0.0,1.0),3.0); vec3 li=storeLight(vW,N,vW.y-vG); vec3 col=c*li*1.02+(0.03+c)*rim*zoneAt(-vW.z).rgb*0.45+c*vec3(1.0,0.86,0.62)*vE*3.6; gl_FragColor=vec4(haze(col,vV3,vW),1.0); }` });
}
// 床。aCo = [通路に直角な横ずれ, 通路にそった距離, 通路の半幅, 種類]。種類: 0 売り場 1 踏み面 2 蹴上げ 3 屋上 4 玄関の前の通り
export function floorMaterial(mode = 'floor') {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), trail = mode === 'trail'; m.defines.STORE = 1; m.fog = false; if (trail) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -6; }
  m.onBeforeCompile = (s) => {
    for (const k of ['uSnowTex', 'uLight', 'uLightRect', 'uTime', 'uKPos', 'uKRight', 'uZone']) s.uniforms[k] = U[k];
    inject(s, {
      vPars: `varying vec3 vW, vWN; ${trail ? 'attribute vec4 aT; attribute vec2 aDir; varying vec4 vT;' : 'attribute vec4 aCo; varying vec4 vCo;'}\n`, vWorld: `vW=(modelMatrix*vec4(transformed,1.0)).xyz; vWN=objectNormal; ${trail ? 'vT=aT;' : 'vCo=aCo;'}`,
      fPars: `varying vec3 vW, vWN; ${trail ? 'varying vec4 vT;' : 'varying vec4 vCo;'} uniform vec3 uKPos; uniform vec2 uKRight;\n` + LIT.replace(AIR, ''),
      fNormal: 'sunMask=0.0;',
      fOut: /* glsl */`{
        vec3 N0=normalize(vWN), N=N0, V=normalize(cameraPosition-vW); float dist=length(vViewPosition), d=-vW.z, o=outAt(d), near=1.0-smoothstep(10.0,46.0,dist), alpha=1.0, gl=0.0, ro=0.1, G=vW.y; vec3 c;
        vec4 s1=texture2D(uSnowTex,vW.xz/3.7), s2=texture2D(uSnowTex,mat2(0.8,0.6,-0.6,0.8)*vW.xz/0.83), s0=texture2D(uSnowTex,vW.xz/31.0);
        ${trail ? /* glsl */`
        float t=vT.x, a=abs(t), br=texture2D(uSnowTex,vec2(t*0.9,vT.y*0.012)).b, g=exp(-((a-0.52)/0.10)*((a-0.52)/0.10)); // 店の中では、溶けた雪のぬれた筋。奥へ行くほど乾く
        float al=clamp(g*0.9+0.4*(1.0-smoothstep(0.70,0.95,a))*(0.4+0.9*br)+vT.z*0.5,0.0,1.0)*(1.0-smoothstep(0.86,1.0,a))*vT.w; c=mix(vec3(0.030,0.027,0.024),vec3(0.10,0.11,0.14),o); alpha=al*mix(0.05+0.22*(1.0-smoothstep(70.0,220.0,d)),0.62,o)*(1.0-0.9*min(1.0,stairAt(d))); gl=1.0-o; ro=0.05;` : /* glsl */`
        float lat=vCo.x, S=vCo.y, hw=vCo.z, kind=vCo.w, a=abs(lat); float aa=fwidth(lat)+0.002;
        if(kind>2.5&&kind<3.5){ // 屋上: 防水の床に、薄く積もった雪。まんなかは人の通った筋
          vec2 q=vec2(lat,S)/1.2, f=abs(fract(q)-0.5), fw=fwidth(q); float jo=smoothstep(0.485-fw.x,0.497,max(f.x,f.y))*(1.0-smoothstep(0.2,0.7,max(fw.x,fw.y))); vec3 co=vec3(0.070,0.095,0.082)*(0.8+0.4*s1.b)*(1.0-0.45*jo);
          float cover=0.70+0.9*(s0.b-0.45)+0.6*(s1.b-0.5)-0.85*exp(-lat*lat/9.0)+0.5*jo*0.4; float sn=smoothstep(0.36,0.62,cover+0.16*(s2.b-0.5)); vec3 sN=normalize(N0+vec3((s1.x-0.502)*0.5+(s2.x-0.502)*0.3*near,0.0,(s1.y-0.502)*0.5+(s2.y-0.502)*0.3*near)); N=normalize(mix(N0,sN,sn)); c=mix(co,vec3(0.72,0.77,0.87)*(0.93+0.18*(s1.b-0.5)),sn); gl=0.7*(1.0-sn); ro=0.25; }
        else if(kind>3.5){ // 玄関の前: ぬれた敷石と雪
          vec2 p=vec2(vW.x,vW.z)/vec2(0.9,0.6); p.x+=0.5*mod(floor(p.y),2.0); vec2 f=abs(fract(p)-0.5), fw=fwidth(p); float jo=smoothstep(0.47-fw.x,0.49,max(f.x,f.y))*(1.0-smoothstep(0.3,0.9,max(fw.x,fw.y))); vec3 co=vec3(0.130,0.122,0.120)*(0.72+0.5*h21(floor(p)))*(1.0-0.5*jo);
          float cover=0.62+0.9*(s0.b-0.45)+0.5*(s1.b-0.5)-0.75*exp(-vW.x*vW.x/60.0)*(1.0-smoothstep(800.0,835.0,d))+0.25*jo; float sn=smoothstep(0.36,0.62,cover+0.16*(s2.b-0.5)); vec3 sN=normalize(N0+vec3((s1.x-0.502)*0.5+(s2.x-0.502)*0.3*near,0.0,(s1.y-0.502)*0.5+(s2.y-0.502)*0.3*near)); N=normalize(mix(N0,sN,sn)); c=mix(co,vec3(0.72,0.77,0.87)*(0.93+0.18*(s1.b-0.5)),sn); gl=0.9*(1.0-sn); ro=0.18; }
        else if(kind>0.5){ // 階段: 石の段に、赤いじゅうたん。段鼻は真ちゅう
          float in1=1.0-smoothstep(hw-1.10-aa,hw-1.10+aa,a), band=in1*smoothstep(hw-1.42-aa,hw-1.42+aa,a); vec3 st=vec3(0.46,0.41,0.34)*(0.86+0.28*s1.b); vec3 ca=vec3(0.235,0.014,0.016)*(0.78+0.44*s2.b); ca=mix(ca,vec3(0.36,0.20,0.055),band*smoothstep(0.35,0.65,0.5+0.5*sin(lat*40.0)*sin(S*17.0))*0.9*near+band*0.45*(1.0-near)); c=mix(st,ca,in1);
          if(kind<1.5){ float f=S; float no=1.0-smoothstep(0.075,0.085,f); c=mix(c,vec3(0.50,0.33,0.10),no*(1.0-in1*0.35)); gl=mix(0.9,0.0,in1)*(1.0-no)+no*0.9; ro=0.2; } else { c*=0.62; } }
        else {
          int hk=hallKind(d); // 通路は、どの階も生成りの石。売り場の床は階ごとに変える
          float ain=1.0-smoothstep(hw-aa,hw+aa,a), bd=ain*smoothstep(hw-0.42-aa,hw-0.42+aa,a), ln=ain*(smoothstep(hw-0.52-aa,hw-0.52+aa,a)-smoothstep(hw-0.48-aa,hw-0.48+aa,a));
          vec2 p=vec2(lat,S)/0.9, f=abs(fract(p)-0.5), fw=fwidth(p); vec2 cc=floor(p); float lod=1.0-smoothstep(0.25,0.8,max(fw.x,fw.y)), jo=smoothstep(0.490-fw.x,0.497,max(f.x,f.y))*lod; float ve=texture2D(uSnowTex,vW.xz*0.23+0.11*s1.rg).b; vec3 mb=vec3(0.60,0.535,0.445)*(0.94+0.10*(h21(cc)-0.5)*lod+0.08*(s0.b-0.5))*(1.0-0.12*smoothstep(0.04,0.0,abs(ve-0.52))); mb*=1.0-0.38*jo; { vec2 e2=0.5-f; vec2 od=floor(p+0.5); float dm=(1.0-smoothstep(0.125,0.135+fw.x+fw.y,e2.x+e2.y))*step(0.5,mod(od.x+od.y,2.0)); mb=mix(mb,vec3(0.125,0.060,0.040)*(0.8+0.4*s1.b),dm*lod); }
          mb=mix(mb,vec3(0.125,0.050,0.026)*(0.8+0.4*s1.b),bd); mb=mix(mb,vec3(0.40,0.26,0.09),clamp(ln,0.0,1.0)); vec3 ar; float ag=0.6, ar2=0.2; vec2 x=vW.xz;
          if(hk==1&&d<250.0){ vec2 q=x/0.9; float ch=mod(floor(q.x)+floor(q.y),2.0); ar=mix(vec3(0.44,0.42,0.37),vec3(0.35,0.36,0.33),ch*lod+0.5*(1.0-lod))*(0.93+0.14*s2.b); ag=0.5; ar2=0.35; }
          else if(d<280.0){ vec2 q=abs(fract(x/1.1)-0.5); float di=1.0-smoothstep(0.10,0.13,q.x+q.y); ar=mix(vec3(0.032,0.046,0.092),vec3(0.20,0.15,0.075),di*0.8*lod)*(0.72+0.56*s2.b); ag=0.0; }
          else if(d<390.0){ vec2 q=vec2(x.x+x.y,x.x-x.y)*0.7071/0.14; float r=floor(q.x), z6=floor((q.y+r*2.0)/7.0); float t=h21(vec2(r,z6)); vec2 g=vec2(fract(q.x),fract((q.y+r*2.0)/7.0)); float l2=1.0-smoothstep(0.3,1.0,fwidth(q.x)); ar=mix(vec3(0.150,0.078,0.036),mix(vec3(0.105,0.050,0.022),vec3(0.205,0.112,0.052),t)*(1.0-0.5*step(g.x,0.06)*l2),l2); ag=0.55; ar2=0.35; }
          else if(d<550.0){ ar=vec3(0.30,0.245,0.185)*(0.68+0.64*s2.b)*(0.92+0.16*s0.b); ag=0.0; }
          else if(d<690.0){ vec2 q=x/1.2, g=fract(q)-0.5; float di=1.0-smoothstep(0.60-0.01,0.60+fwidth(q.x),1.0-(abs(g.x)+abs(g.y))+0.0); float dk=(1.0-smoothstep(0.14,0.145+fwidth(q.x),0.5-max(abs(g.x),abs(g.y))+0.0)); vec2 c2=abs(fract(q+0.5)-0.5); float dm=1.0-smoothstep(0.17,0.175+fwidth(q.x),c2.x+c2.y); ar=mix(vec3(0.56,0.53,0.48),vec3(0.035,0.032,0.034),dm*lod)*(0.92+0.16*(s0.b-0.5))*(1.0-0.20*smoothstep(0.05,0.0,abs(ve-0.52))); ag=1.0; ar2=0.08; }
          else { vec2 q=x/0.6; float ch=mod(floor(q.x)+floor(q.y),2.0), l3=1.0-smoothstep(0.3,0.9,fwidth(q.x)); ar=mix(vec3(0.42,0.38,0.29),vec3(0.17,0.20,0.13),mix(0.5,ch,l3))*(0.93+0.14*s2.b); ag=0.7; ar2=0.2; }
          c=mix(ar,mb,ain); gl=mix(ag,1.0,ain); ro=mix(ar2,0.07,ain); N=normalize(N0+vec3(s1.x-0.502,0.0,s1.y-0.502)*0.0045*gl);
          { float c0=step(143.0,d)*step(d,157.0)+step(353.0,d)*step(d,367.0)+step(497.0,d)*step(d,511.0)+step(641.0,d)*step(d,655.0); float in1=(1.0-smoothstep(hw-1.10-aa,hw-1.10+aa,a))*min(c0,1.0), bn=in1*max(smoothstep(hw-1.42-aa,hw-1.42+aa,a),1.0-smoothstep(0.30,0.34,min(abs(d-143.0),min(abs(d-353.0),min(abs(d-497.0),abs(d-641.0)))))); vec3 ca=vec3(0.235,0.014,0.016)*(0.78+0.44*s2.b); ca=mix(ca,vec3(0.36,0.20,0.055),bn*0.7); c=mix(c,ca,in1); gl*=1.0-in1; } // 大階段の手前は、赤いじゅうたん
        }`}
        float ks=1.0;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        { DirectionalLightShadow q=directionalLightShadows[0]; ks=getShadow(directionalShadowMap[0],q.shadowMapSize,q.shadowIntensity,q.shadowBias,q.shadowRadius,vDirectionalShadowCoord[0]); }
        #endif
        vec3 q=vW-uKPos; vec2 f2=vec2(-uKRight.y,uKRight.x), l=vec2(dot(q.xz,uKRight),dot(q.xz,f2)); float hh=max(0.0,uKPos.y-vW.y); vec2 ee=max(abs(l)-vec2(0.9,1.0),0.0); float oc=exp(-dot(ee,ee)*4.0/(1.0+hh*5.0))/(1.0+hh*0.75);
        vec3 li=storeLight(vW,N,0.0)*mix(1.0,ks,0.42)*(1.0-0.55*oc);
        li+=vec3(1.0,0.16,0.05)*0.22*exp(-dot(ee,ee)*5.0)*(1.0-smoothstep(0.0,0.9,hh));                        // こたつの赤い照り返し
        vec3 col=c*li; if(gl>0.0){ vec3 R=reflect(-V,N); float fr=pow(clamp(1.0-dot(N,V),0.0,1.0),5.0); vec3 en=roomEnv(vW,R,G,ro); if(o>0.02){ vec2 rd=normalize(R.xz+1e-5); en+=(lightAt(vW.xz+rd*1.6).rgb*0.45+lightAt(vW.xz+rd*4.5).rgb*0.40+lightAt(vW.xz+rd*9.0).rgb*0.30)*0.7*o; } col+=en*(0.060+0.80*fr*(1.0-ro))*gl*(1.0-0.75*oc)*mix(1.0,ks,0.3); }
        gl_FragColor=vec4(haze(col,-vViewPosition,vW),alpha); }`,
    });
  };
  m.customProgramCacheKey = () => 'store-' + mode; return m;
}
export function buildSky() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...base() }, defines: { STORE: 1 }, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0); gl_Position=p.xyww; gl_Position.z=p.w*0.99999; }', fragmentShader: `varying vec3 vD; ${LIT} void main(){ vec3 d=normalize(vD); vec3 c=nightSky(d); vec2 q=d.xz/(max(d.y,0.03)+0.16); float n=texture2D(uSnowTex,q*0.09+uTime*0.0006).a, n2=texture2D(uSnowTex,q*0.031+0.4).b; c*=0.80+0.55*smoothstep(0.35,0.75,n*0.6+n2*0.5)*smoothstep(0.0,0.2,d.y)+0.1; gl_FragColor=vec4(c,1.0); }` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); o.frustumCulled = false; o.renderOrder = -10; return o;
}
