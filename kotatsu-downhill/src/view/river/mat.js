// 川の塗り。冬の朝、日は進む先の左から低く差す。木と崖の影は、はじめに一度だけ地図（uBake）へ焼いておく
import * as THREE from 'three';
import { AIR, U, inject } from '../common.js';
import { WATER } from '../water.js';
import { IU, FINISH, KICKERS } from '../../sim/river.js';

export const FOG = 0.0021;
export const RU = { uRiver: { value: null }, uRiver2: { value: null }, uSign: { value: null }, uHead: { value: 0 }, uCloud: { value: null } };
const base = () => ({ uSnowTex: U.uSnowTex, uBake: U.uBake, uBakeRect: U.uBakeRect, uTime: U.uTime, fogDensity: { value: FOG } });

export const RLIT = AIR + /* glsl */`
uniform sampler2D uSnowTex, uBake; uniform vec4 uBakeRect; uniform float uTime;
const vec3 SUNC=vec3(2.55,2.02,1.40);
float h21(vec2 p){ p=fract(p*vec2(0.1031,0.1171)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.31+p.y*3.17); }
vec2 h22(vec2 p){ float h=h21(p); return vec2(h,fract(h*57.31)); }
vec2 bakeAt(vec2 xz){ vec2 b=vec2((xz.x-uBakeRect.x)/uBakeRect.z,(uBakeRect.y-xz.y)/uBakeRect.w); vec2 k=smoothstep(vec2(0.0),vec2(0.04,0.006),b)*smoothstep(vec2(0.0),vec2(0.04,0.006),1.0-b); return mix(vec2(0.85,1.0),texture2D(uBake,b).rg,k.x*k.y); }
vec3 ambR(vec3 N){ float s=dot(N,SUN_DIR)*0.5+0.5; return mix(vec3(0.20,0.24,0.32),vec3(0.22,0.35,0.60),clamp(N.y*0.5+0.5,0.0,1.0))+vec3(0.24,0.16,0.085)*s*s; }
// 空（雲なし）。映りこみにも使う
vec3 skyBase(vec3 d){
  float s=max(dot(d,SUN_DIR),0.0), y=max(d.y,0.0), side=clamp(dot(normalize(d.xz+1e-5),normalize(SUN_DIR.xz))*0.5+0.5,0.0,1.0);
  vec3 c=mix(vec3(0.36,0.55,0.84),vec3(0.075,0.20,0.50),smoothstep(0.0,0.70,y)); vec3 hor=mix(vec3(0.42,0.50,0.70),vec3(1.10,0.86,0.62),side*side*side); c=mix(c,hor,exp(-y*mix(7.0,4.2,side)));
  return c+vec3(1.0,0.70,0.38)*(0.34*pow(s,6.0)+0.75*pow(s,40.0))+vec3(1.0,0.86,0.62)*2.6*pow(s,480.0);
}
// 雪: 影は青く、日なたは白い金色。粒のきらめき少し
vec3 snowLit(vec3 alb, vec3 N, vec3 V, vec2 bk, vec2 p, float dist){
  float nl=dot(N,SUN_DIR), w=clamp((nl+0.45)/1.45,0.0,1.0)-max(nl,0.0); vec3 c=alb*(ambR(N)*bk.y*1.12+SUNC*max(nl,0.0)*bk.x+vec3(1.0,0.52,0.30)*w*0.42*bk.x);
  float fw=pow(max(dot(-V,SUN_DIR),0.0),6.0), nv=max(dot(N,V),0.0); c+=vec3(1.0,0.78,0.50)*fw*(1.0-nv)*(1.0-nv)*0.8*bk.x*bk.y;
  if(dist<34.0){ vec2 q=p/0.021, i=floor(q); float h=h21(i); float t=fract(h*17.0+dot(normalize(V+SUN_DIR),vec3(3.1,1.7,2.9))*(5.0+6.0*h)); c+=vec3(1.0,0.90,0.72)*smoothstep(0.985,1.0,t)*smoothstep(0.42,0.12,length(fract(q)-0.5))*(3.0+9.0*fw)*max(nl*3.0,0.0)*bk.x*(1.0-smoothstep(8.0,34.0,dist)); }
  return c;
}
// ひび割れ: いちばん近い境目までの距離
float crackD(vec2 p){ vec2 n=floor(p), f=fract(p); float a=8.0, b=8.0; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 o=h22(n+g)*0.9+0.05; vec2 r=g+o-f; float d=dot(r,r); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return sqrt(b)-sqrt(a); }
`;
const VW = 'varying vec3 vW, vWN;';
const uniforms = (s) => { for (const [k, v] of Object.entries(base())) s.uniforms[k] = v; for (const k of ['uKPos', 'uKRight', 'uSunVis']) s.uniforms[k] = U[k]; for (const k in RU) s.uniforms[k] = RU[k]; };
// こたつの影（three.js の影の地図）と、真下の暗がり、赤い照り返し
const KSH = /* glsl */`
  float ks=1.0;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  { DirectionalLightShadow q=directionalLightShadows[0]; ks=getShadow(directionalShadowMap[0],q.shadowMapSize,q.shadowIntensity,q.shadowBias,q.shadowRadius,vDirectionalShadowCoord[0]); }
  #endif
  vec3 kq=vW-uKPos; vec2 f2=vec2(-uKRight.y,uKRight.x), kl=vec2(dot(kq.xz,uKRight),dot(kq.xz,f2)); float hh=max(0.0,uKPos.y-vW.y); vec2 ee=max(abs(kl)-vec2(0.9,1.0),0.0); float oc=exp(-dot(ee,ee)*5.0/(1.0+hh*5.0))/(1.0+hh*0.75);
  vec3 glow=vec3(1.0,0.30,0.10)*0.085*exp(-dot(ee,ee)*7.0)*(1.0-smoothstep(0.0,0.9,hh));`;
const N0 = /* glsl */`vec4 s1=texture2D(uSnowTex,vW.xz/3.7), s2=texture2D(uSnowTex,mat2(0.8,0.6,-0.6,0.8)*vW.xz/0.83), s0=texture2D(uSnowTex,vW.xz/31.0);`;
const TILE = /* glsl */`
vec2 rmUV(float u, float d){ return vec2(clamp((u/${IU.toFixed(2)}+1.0)*0.5,0.004,0.996),(d+90.0)/1170.0); }
// 川の面の上下（見た目だけ）。物理の高さより上へは出さない
float waveY(vec2 q, float rp, float sp, float t){ return rp*(0.105*sin(q.y*1.05-t*1.6+2.1*sin(q.x*0.62+q.y*0.13))+0.060*sin(q.x*1.75+q.y*0.62-t*2.3)+0.035*sin(q.y*2.9+q.x*0.8-t*4.1))+(1.0-rp)*0.012*sin(q.y*1.3+q.x*0.9-t*1.4); }`;

// 川の面と、岸の地面。形は land.js が作る
export function surfaceMaterial(mode) { // river: 水・氷 / land: 岸 / trail: 滑った跡
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), trail = mode === 'trail', river = mode === 'river'; m.defines.RIVER = 1; m.fog = false;
  if (trail) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -6; }
  m.onBeforeCompile = (s) => {
    uniforms(s);
    inject(s, {
      vPars: VW + (river ? `attribute vec4 aCo, aR; varying vec4 vCo, vR; varying vec2 vG; uniform sampler2D uRiver; uniform float uTime; uniform vec3 uKPos;${TILE}` : trail ? 'attribute vec4 aT; attribute vec2 aDir; attribute float aI; uniform float uHead; varying vec4 vT; varying float vI, vAge;' : 'attribute vec4 aCo; varying vec4 vCo;') + '\n',
      vMain: river ? /* glsl */`
        { float ic=smoothstep(0.36,0.64,texture2D(uRiver,rmUV(aR.y,-position.z)).r), k=1.0-ic, rp=aR.x, sp=aR.z; vec2 q=aCo.xy; float t=uTime*(0.6+0.12*sp);
          float w=waveY(q,rp,sp,t), e=0.25; vG=vec2(waveY(q+vec2(e,0.0),rp,sp,t)-w,waveY(q+vec2(0.0,e),rp,sp,t)-w)/e*k; float A=0.05+0.20*rp+0.012, nk=smoothstep(0.9,3.4,length(position.xz-uKPos.xz))*smoothstep(0.2,2.6,aCo.z-abs(aCo.x)); transformed.y+=k*(w-A)*mix(0.12,1.0,nk); }` : trail ? /* glsl */`
        { vAge=max(0.0,uHead-aT.y); transformed.xz+=aDir*aT.x*(1.0-aI)*min(2.2,vAge*0.085); }` : '',
      vWorld: 'vW=(modelMatrix*vec4(transformed,1.0)).xyz; vWN=objectNormal;' + (river ? 'vCo=aCo; vR=aR;' : trail ? 'vT=aT; vI=aI;' : 'vCo=aCo;'),
      fPars: VW + (river ? 'varying vec4 vCo, vR; varying vec2 vG; uniform sampler2D uRiver, uRiver2;' : trail ? 'varying vec4 vT; varying float vI, vAge;' : 'varying vec4 vCo;') + 'uniform vec3 uKPos; uniform vec2 uKRight; uniform float fogDensity;\n' + RLIT + WATER + (river ? TILE : ''),
      fNormal: 'sunMask=0.0;',
      fOut: river ? RIVER_F : trail ? TRAIL_F : LAND_F,
    });
  };
  m.customProgramCacheKey = () => 'river-' + mode; return m;
}

const LAND_F = /* glsl */`{ // vCo = [岸からの離れ, 道のり, 水面からの高さ, 左右]
  vec3 N=normalize(vWN), V=normalize(cameraPosition-vW); float dist=length(vViewPosition), near=1.0-smoothstep(12.0,70.0,dist); vec2 bk=bakeAt(vW.xz); ${N0}
  float o=vCo.x, S=vCo.y, up=vCo.z; float steep=1.0-smoothstep(0.50,0.74,N.y+0.22*(s1.b-0.5)+0.10*(s2.b-0.5));
  vec3 sN=normalize(N+vec3((s1.x-0.502)*0.55*mix(0.4,1.0,near)+(s0.x-0.502)*0.55+(s2.x-0.502)*0.35*near,0.0,(s1.y-0.502)*0.55*mix(0.4,1.0,near)+(s0.y-0.502)*0.55+(s2.y-0.502)*0.35*near));
  vec3 alb=vec3(0.88,0.915,0.965)*(0.93+0.16*(s0.a-0.5)+0.07*(s1.b-0.5)); vec3 cs=snowLit(alb,sN,V,bk,vW.xz,dist);
  // 岩: 水平の層と、縦の割れ目。崖の所だけ計算する
  float ledgeSnow=1.0; vec3 cr3=cs; vec2 rp=vec2(S+vW.x*0.3,vW.y), gx=dFdx(rp), gy=dFdy(rp);
  if(steep>0.004){ vec4 r1=textureGrad(uSnowTex,rp/vec2(5.2,2.1),gx/vec2(5.2,2.1),gy/vec2(5.2,2.1)), r2=textureGrad(uSnowTex,rp.yx/vec2(1.7,0.9),gx.yx/vec2(1.7,0.9),gy.yx/vec2(1.7,0.9)), r3=textureGrad(uSnowTex,rp/vec2(0.7,0.35),gx/vec2(0.7,0.35),gy/vec2(0.7,0.35)); vec4 r0=textureGrad(uSnowTex,rp/vec2(17.0,8.0),gx/vec2(17.0,8.0),gy/vec2(17.0,8.0)), r4=textureGrad(uSnowTex,rp/vec2(43.0,19.0),gx/vec2(43.0,19.0),gy/vec2(43.0,19.0)); float lay=rp.y*0.50+0.75*(r4.a-0.5)+0.22*(r1.b-0.5)+0.035*S, fl=fract(lay), led=smoothstep(0.0,0.10,fl); float cr=smoothstep(0.035,0.0,abs(r0.b-0.5))*0.55+smoothstep(0.03,0.0,abs(textureGrad(uSnowTex,rp.yx/vec2(9.0,2.6),gx.yx/vec2(9.0,2.6),gy.yx/vec2(9.0,2.6)).b-0.5))*0.35;
  vec3 rock=mix(vec3(0.060,0.064,0.074),vec3(0.165,0.152,0.140),r0.b*0.55+r1.b*0.35+0.35*(h21(vec2(floor(lay),3.0))-0.4))*(0.66+0.62*r2.b)*(0.80+0.40*r3.b)*(1.0-0.40*(1.0-led))*(1.0-cr); rock=mix(rock,rock*vec3(0.55,0.60,0.68),1.0-smoothstep(0.3,1.6,up+1.2*(s1.b-0.5)));
  float lw=0.34*smoothstep(0.40,0.72,r0.b*0.65+r1.b*0.45+0.25*(N.y-0.1)+0.12*(h21(vec2(floor(lay),7.0))-0.5)); ledgeSnow=(1.0-smoothstep(lw*0.72,lw+0.03,fl+0.10*(r3.b-0.5)))*smoothstep(0.02,0.07,lw)+0.8*smoothstep(0.50,0.66,N.y*0.9+0.35*(r1.b-0.5)+0.2*(r3.b-0.5)); ledgeSnow=clamp(ledgeSnow,0.0,0.94);
  float ice=smoothstep(0.62,0.80,r1.a*0.55+r2.a*0.5+0.22*(1.0-smoothstep(1.0,5.0,up)))*0.55;                 // しみ出した水の氷
  vec3 rN=normalize(N+vec3((r2.x-0.502)*0.9,(r1.y-0.502)*1.1,(r3.x-0.502)*0.7));
  vec3 ra=mix(rock,vec3(0.30,0.44,0.52)*(0.7+0.5*r2.b),ice); cr3=ra*(ambR(rN)*bk.y*1.05+SUNC*max(dot(rN,SUN_DIR),0.0)*bk.x); { vec3 H=normalize(V+SUN_DIR); cr3+=vec3(1.0,0.86,0.62)*(pow(max(dot(rN,H),0.0),30.0)*(0.25+1.8*ice)*bk.x); cr3+=skyBase(reflect(-V,rN))*(0.02+0.35*pow(1.0-max(dot(rN,V),0.0),4.0))*(0.25+ice); } }
  vec3 col=mix(cs,cr3,steep*(1.0-ledgeSnow));
  { float sh=(-0.05+0.62*max(0.0,texture2D(uSnowTex,vec2(S/11.0,0.37)).b*0.7+s1.b*0.3-0.40)*1.6)*smoothstep(26.0,38.0,-vW.z)*(0.4+0.6*near); vec3 st=mix(vec3(0.090,0.092,0.090),vec3(0.23,0.215,0.195),s2.b)*(ambR(N)+SUNC*max(dot(N,SUN_DIR),0.0)*bk.x)*0.8; col=mix(st,col,smoothstep(sh,sh+0.09,up)); }   // 水ぎわは、ぬれた砂利
  ${KSH} col*=mix(1.0,ks,0.55); gl_FragColor=vec4(applyAir(col,-vViewPosition,viewMatrix,fogDensity),1.0); }`;

const RIVER_F = /* glsl */`{ // vCo = [横, 道のり, 半幅, 角度]  vR = [荒れ, u, 流れの速さ, -]
  vec3 Ng=normalize(vWN), V=normalize(cameraPosition-vW); float dist=length(vViewPosition), d=-vW.z, near=1.0-smoothstep(8.0,45.0,dist), mid=1.0-smoothstep(40.0,150.0,dist); vec2 bk=bakeAt(vW.xz); ${N0}
  vec4 rm=texture2D(uRiver,rmUV(vR.y,d)), rb=texture2D(uRiver2,rmUV(vR.y,d)); float rp=vR.x, sp=vR.z, lat=vCo.x, S=vCo.y; vec2 q=vec2(lat,S); vec2 ax=vec2(cos(vCo.w),sin(vCo.w)), ay=vec2(ax.y,-ax.x);   // 横と、下流の向き（xz）
  ${KSH}
  // ── 氷か、水か
  float ie=rm.r+(s1.b-0.5)*0.12+(s2.b-0.5)*0.07*near, aw=fwidth(ie)*0.8+0.006, ice=smoothstep(0.5-aw,0.5+aw,ie), rim=smoothstep(0.62,0.51,ie)*ice; float slip=1.0-smoothstep(22.0,31.0,d+2.0*(s1.b-0.5));
  // 蓮葉氷: 角の取れた丸い板。ゆっくり流れながら、ふちどうしが当たってめくれている
  float pk=rb.g*(1.0-ice); vec3 pan=vec3(0.0); if(pk>0.02){ vec2 p=(q-vec2(0.0,uTime*0.55))/1.15, n=floor(p), f=fract(p); float a=9.0; vec2 id=vec2(0.0); float a2=9.0; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)), o=h22(n+g)*0.62+0.19, r=g+o-f; float rr=length(r)/(0.36+0.17*h21(n+g+7.0)); if(rr<a){ a2=a; a=rr; id=n+g; } else a2=min(a2,rr); } a+=0.10*(s2.b-0.5); float on=step(1.0-pk*1.05,h21(id+3.0)); float fw=fwidth(a)+0.02; pan=vec3((1.0-smoothstep(0.97-fw,0.97+fw,a))*on,smoothstep(0.66,0.90,a)*on,h21(id+11.0)); }
  // ── 水。氷の下になる所は計算しない
  vec2 qx=dFdx(q), qy=dFdy(q), wx=dFdx(vW.xz), wy=dFdy(vW.xz); vec3 cw=vec3(0.0), ci=vec3(0.0), bankC=vec3(0.10,0.13,0.17); float bkE=0.0; float fo=0.0, lodR=clamp(log2(dist/14.0),0.0,6.0);
  if(ice<0.996){ vec3 fp; flowPhase(uTime,1.7,fp); vec4 w1=flowTexG(uSnowTex,q,sp*0.75,fp,vec2(1.0/3.1,1.0/6.4),qx,qy), w2=flowTexG(uSnowTex,q,sp,fp,vec2(1.0/1.05,1.0/1.9),qx,qy), w3=flowTexG(uSnowTex,q,sp*0.6,fp,vec2(1.0/11.0,1.0/17.0),qx,qy); float am=0.16+0.75*rp;
  vec2 g=vG*1.5+(w3.xy-0.502)*(0.35+0.4*rp)*mid+(w1.xy-0.502)*am*mix(0.35,1.0,mid)+(w2.xy-0.502)*am*0.7*near; vec3 N=normalize(Ng-vec3(ax.x*g.x+ay.x*g.y,0.0,ax.y*g.x+ay.y*g.y)*vec3(1.0,1.0,1.0));
  float nv=max(dot(N,V),0.0); vec3 R=reflect(-V,N); R.y=abs(R.y)+0.004; R=normalize(R);
  // 岸の映りこみ: 向きごとの、岸と木の高さ
  float lr=dot(R.xz,ax), hl=length(R.xz)+1e-4, HL=rb.r*40.0, HR=rb.a*40.0; float dl=min((vCo.z+2.0+(lr>0.0?-lat:lat))/(abs(lr)+1e-3),70.0), hb=mix(lr>0.0?HR:HL,9.0,smoothstep(25.0,70.0,dl)), ry=R.y*dl; float tn=textureLod(uSnowTex,vec2((S+R.z*dl)*0.045,0.31),0.0).b; bkE=1.0-smoothstep(hb*(0.55+0.5*tn),hb*(0.75+0.7*tn),ry); vec4 bt=textureLod(uSnowTex,vec2((S-R.z*dl)*0.06,ry*0.10),lodR);
  bankC=mix(vec3(0.050,0.070,0.085),vec3(0.42,0.50,0.62),smoothstep(0.42,0.62,bt.b+0.25*(1.0-smoothstep(0.0,3.0,ry)))*0.75); bankC*=lr>0.0?vec3(1.45,1.22,0.98):vec3(0.72,0.82,1.0); vec3 env=mix(skyBase(R),bankC,bkE);
  float depth=rm.b*2.0*(0.8+0.4*s1.b); vec2 rf=vW.xz-V.xz*depth*0.35+g*0.18; vec4 b1=textureGrad(uSnowTex,rf/1.9,wx/1.9,wy/1.9), b2=textureGrad(uSnowTex,rf/0.62,wx/0.62,wy/0.62); float cd=0.3, ca=0.0; if(near>0.01&&ice<0.99&&pan.x<0.99){ cd=crackD(rf*2.6); ca=pow(1.0-smoothstep(0.0,0.30,crackD(rf*1.4+vec2(uTime*0.35,-uTime*0.5)+w1.xy)),2.0); } vec3 bed=mix(vec3(0.070,0.066,0.050),vec3(0.270,0.235,0.170),b1.b*0.5+b2.b*0.5)*(0.55+0.9*smoothstep(0.0,0.35,cd));
  vec3 liW=ambR(vec3(0.0,1.0,0.0))*bk.y+SUNC*0.42*bk.x; vec3 body=waterBody(bed*(1.0+1.6*ca*bk.x*(1.0-depth*0.5)),depth,vec3(0.018,0.105,0.112))*liW*1.25; body+=vec3(0.02,0.16,0.15)*rp*0.35*liW;
  float fr=fresnelW(nv)*mix(1.0,0.62,rp); cw=mix(body,env,fr); { float gl=max(dot(R,SUN_DIR),0.0); cw+=vec3(1.0,0.84,0.58)*(pow(gl,260.0)*26.0+pow(gl,38.0)*0.75)*bk.x*(0.25+0.75*ks); }
  // 泡: 流れにそった筋と、砕けた白
  float fa=clamp(rm.g*mix(1.05,0.50,clamp(sp*0.20-0.35,0.0,1.0))+rp*0.17,0.0,1.0); float stp=clamp(sp*0.20-0.35,0.0,1.0); vec4 f1=vec4(0.0), f2_=near>0.0?flowTexG(uSnowTex,q,sp*0.9,fp,vec2(1.0/0.55,1.0/1.3),qx,qy):vec4(0.502); if(stp<1.0) f1=flowTexG(uSnowTex,q,sp,fp,vec2(1.0/1.7,1.0/5.5),qx,qy); if(stp>0.0) f1=mix(f1,flowTexG(uSnowTex,q+0.35*(s1.xy-0.5),sp,fp,vec2(1.0/2.3,1.0/21.0),qx,qy),stp); float ft=f1.b*0.62+f2_.b*0.42*near+f1.a*0.20*(1.0-near)+0.10; fo=foamCut(ft,fa)*0.96; fo=max(fo,smoothstep(0.42,0.49,ie)*(1.0-ice)*0.30); 
  vec3 fN=normalize(N+vec3(f2_.x-0.502,0.0,f2_.y-0.502)*0.9); vec3 cf=mix(vec3(0.62,0.80,0.86),vec3(0.88,0.94,0.97),smoothstep(0.35,0.85,ft))*(ambR(fN)*bk.y*1.05+SUNC*clamp(dot(fN,SUN_DIR)*0.75+0.18,0.0,1.0)*bk.x)*(0.42+0.72*ft); cf+=vec3(1.0,0.78,0.5)*0.35*pow(max(dot(-V,SUN_DIR),0.0),5.0)*bk.x; cw=mix(cw,cf,fo);
  { vec3 pn=normalize(Ng+vec3(s2.x-0.502,0.0,s2.y-0.502)*0.5); vec3 pc=mix(vec3(0.40,0.56,0.64),vec3(0.80,0.86,0.92),clamp(0.35*pan.z+pan.y*0.9+0.5*(s2.b-0.4),0.0,1.0)); cw=mix(cw*(1.0-0.35*pan.y*(1.0-pan.x)),snowLit(pc,pn,V,bk,vW.xz,dist),pan.x); } }
  // ── 氷: 透きとおった青黒い所、白くにごった所、吹きよせの雪
  if(ice>0.004){ if(ice>=0.996){ vec3 R0=reflect(-V,Ng); float lr=dot(R0.xz,ax), HL=rb.r*40.0, HR=rb.a*40.0, dl=min((vCo.z+2.0+(lr>0.0?-lat:lat))/(abs(lr)+1e-3),70.0), hb=mix(lr>0.0?HR:HL,9.0,smoothstep(25.0,70.0,dl)), ry=(abs(R0.y)+0.004)*dl, tn=textureLod(uSnowTex,vec2((S+R0.z*dl)*0.045,0.31),0.0).b; vec4 bt=textureLod(uSnowTex,vec2((S-R0.z*dl)*0.06,ry*0.10),lodR); bkE=1.0-smoothstep(hb*(0.55+0.5*tn),hb*(0.75+0.7*tn),ry); bankC=mix(vec3(0.050,0.070,0.085),vec3(0.42,0.50,0.62),smoothstep(0.42,0.62,bt.b+0.25*(1.0-smoothstep(0.0,3.0,ry)))*0.75)*(lr>0.0?vec3(1.45,1.22,0.98):vec3(0.72,0.82,1.0)); }
  float nvi=max(dot(Ng,V),0.02); vec2 par=V.xz/max(V.y,0.18); float ml=smoothstep(0.34,0.66,s0.b*0.62+s1.b*0.42+0.10), lip=0.0;
  ${KICKERS.map((k) => `lip=max(lip,smoothstep(${(k.d - 4.5).toFixed(1)},${(k.d - 0.6).toFixed(1)},d)*(1.0-smoothstep(${(k.d + 0.4).toFixed(1)},${(k.d + 2.2).toFixed(1)},d)));`).join(' ')}
  float c1=crackD(q/2.9+0.12*(s1.xy-0.5)), c2=1.0, c3=crackD((q-par*0.22)/4.6+9.1+0.10*(s1.xy-0.5)); if(near>0.01) c2=crackD((q-par*0.10)/1.05+3.7+0.10*(s2.xy-0.5)); float ck=exp(-c1*38.0)*0.95+exp(-c2*30.0)*0.45*near+exp(-c3*18.0)*0.40;
  vec2 bq=(q-par*0.16)/0.33; vec2 bi=floor(bq); vec2 bo=h22(bi); float bub=(1.0-smoothstep(0.05,0.17*bo.x+0.05,length(fract(bq)-0.3-0.4*bo)))*step(0.62,bo.y)*near;
  float swp=smoothstep(0.35,0.7,textureGrad(uSnowTex,q*vec2(1.0/1.4,1.0/9.0),qx*vec2(1.0/1.4,1.0/9.0),qy*vec2(1.0/1.4,1.0/9.0)).b); float sn=smoothstep(0.53,0.63,s0.b*0.50+textureGrad(uSnowTex,q*vec2(1.0/5.0,1.0/13.0),qx*vec2(1.0/5.0,1.0/13.0),qy*vec2(1.0/5.0,1.0/13.0)).b*0.42+0.10*s2.b-0.03+0.16*smoothstep(806.0,840.0,d)*(1.0-smoothstep(9.0,20.0,abs(lat))*0.0)-0.30*lip); sn*=1.0-0.4*rim;
  vec3 dp=mix(vec3(0.012,0.070,0.092),vec3(0.30,0.50,0.60),ml*0.80); dp=mix(dp,vec3(0.22,0.58,0.72),lip*0.55); dp=mix(dp,vec3(0.72,0.86,0.94),clamp(ck*(0.55+0.4*ml)+bub*0.55+swp*0.10,0.0,0.9)); dp=mix(dp,vec3(0.86,0.93,0.97),clamp(rim*0.85+lip*lip*0.55*smoothstep(0.35,0.6,s1.b+0.2),0.0,0.95));
  vec3 iN=normalize(Ng+vec3((s1.x-0.502)*0.10+(s2.x-0.502)*0.13*near,0.0,(s1.y-0.502)*0.10+(s2.y-0.502)*0.13*near)+vec3(ax.x,0.0,ax.y)*(rim*0.35*sign(lat))); ci=dp*(ambR(iN)*bk.y*1.15+SUNC*(max(dot(iN,SUN_DIR),0.0)*0.85+0.10)*bk.x); ci+=vec3(0.03,0.16,0.20)*lip*(0.4+0.8*bk.x);
  { vec3 Ri=reflect(-V,iN); Ri.y=abs(Ri.y); float fi=0.03+0.80*pow(1.0-max(dot(iN,V),0.0),4.6); vec3 en2=mix(skyBase(normalize(Ri+vec3(0.0,0.03,0.0))),bankC,bkE*0.8); ci=mix(ci,en2,fi*(1.0-0.55*ml)*(1.0-ck*0.6)); float gl=max(dot(normalize(Ri),SUN_DIR),0.0); ci+=vec3(1.0,0.86,0.62)*(pow(gl,150.0)*13.0+pow(gl,22.0)*0.40)*bk.x*(0.25+0.75*ks)*(1.0-0.6*ck); }
  vec3 sN=normalize(Ng+vec3((s1.x-0.502)*0.4+(s2.x-0.502)*0.35*near,0.0,(s1.y-0.502)*0.4+(s2.y-0.502)*0.35*near)); vec3 cs=snowLit(vec3(0.86,0.90,0.955),sN,V,bk,vW.xz,dist); ci=mix(ci,cs,sn*0.93);
  // 舟を下ろす斜路: ころ丸太の上に、踏みかためた雪
  if(slip>0.0){ float lg=abs(fract(d/1.15)-0.5)*1.15, a=abs(lat); float ln=(1.0-smoothstep(0.10,0.13,lg))*(1.0-smoothstep(2.5,2.6,a)); float cov=smoothstep(0.30,0.56,s1.b*0.55+s2.b*0.35+0.12+0.35*smoothstep(1.6,2.6,a)); vec3 wd=mix(vec3(0.070,0.045,0.028),vec3(0.165,0.112,0.070),textureLod(uSnowTex,vec2(lat*0.16,d*3.1),lodR).b)*(1.0-0.5*smoothstep(0.05,0.12,lg)); vec3 wc=wd*(ambR(Ng)*bk.y+SUNC*max(dot(Ng,SUN_DIR),0.0)*bk.x); ci=mix(ci,mix(cs,wc,ln*(1.0-cov*0.75)),slip); } }
  vec3 col=mix(cw*(1.0-0.45*smoothstep(0.36,0.49,ie)*(1.0-ice)*(1.0-fo)),ci,ice);
  col*=mix(1.0,ks,mix(0.30,0.55,max(ice,fo)))*(1.0-mix(0.45,0.60,ice)*oc); col+=glow*mix(0.5,1.0,ice);
  gl_FragColor=vec4(applyAir(col,-vViewPosition,viewMatrix,fogDensity),1.0); }`;

const TRAIL_F = /* glsl */`{ // vT = [横 t, 道のり, 横すべり, 濃さ]  vI: 氷なら 1
  vec3 Ng=normalize(vWN), V=normalize(cameraPosition-vW); float dist=length(vViewPosition), t=vT.x, a=abs(t); vec2 bk=bakeAt(vW.xz); vec4 s2=texture2D(uSnowTex,vW.xz/0.83), s1=texture2D(uSnowTex,vW.xz/2.3); ${KSH}
  // 水: 両わきへ開いて消える航跡と、まんなかの泡
  float ag=vAge, br=texture2D(uSnowTex,vec2(t*0.55,vT.y*0.085-uTime*0.10)).b, wk=exp(-pow((a-0.80)/0.13,2.0))*(0.55+0.9*br)+(1.0-smoothstep(0.55,0.95,a))*smoothstep(0.34,0.62,br+0.22*s2.b-0.03)*0.85; wk*=(0.55+0.7*vT.z)*exp(-ag*0.075)*(1.0-smoothstep(0.88,1.0,a)); vec3 cw=vec3(0.84,0.91,0.95)*(ambR(Ng)*bk.y*1.05+SUNC*0.46*bk.x);
  // 氷: 白い引っかき傷と、わきへ寄せた氷の粉
  float g1=exp(-pow((a-0.52)/0.055,2.0)), sc=texture2D(uSnowTex,vec2(t*1.3,vT.y*0.010)).b, sl=smoothstep(0.50,0.62,texture2D(uSnowTex,vec2(t*0.42+0.2,vT.y*0.03)).b); float fk=g1*0.95+smoothstep(0.52,0.66,sc)*0.55*(1.0-smoothstep(0.7,0.95,a))+sl*vT.z*0.9*(1.0-smoothstep(0.8,1.0,a))+smoothstep(0.80,0.93,a)*smoothstep(0.42,0.60,s2.b+0.35*vT.z)*0.8; fk*=1.0-smoothstep(0.93,1.0,a); vec3 ci=snowLit(vec3(0.86,0.92,0.97),normalize(Ng+vec3(s2.x-0.502,0.0,s2.y-0.502)*0.8),V,bk,vW.xz,dist);
  float al=mix(clamp(wk,0.0,0.92),clamp(fk,0.0,0.90),vI)*vT.w; vec3 col=mix(cw,ci,vI)*mix(1.0,ks,0.5)*(1.0-0.5*oc); gl_FragColor=vec4(applyAir(col,-vViewPosition,viewMatrix,fogDensity),al); }`;

// 色を頂点に持つ物（建物、橋、旗、人、岩、氷）。aE: 0..1 光る強さ、負なら、上を向いた面に雪をのせない
// ice: 氷瀑とつらら / rock: 川の岩
export function thingMaterial({ bones = 0, kind = '', sign = false } = {}) {
  const def = { RIVER: 1 }; if (bones) def.BONES = bones; if (kind) def[kind.toUpperCase()] = 1; if (sign) def.SIGN = 1;
  return new THREE.ShaderMaterial({ defines: def, side: THREE.DoubleSide, uniforms: { ...base(), ...(bones ? { uB: { value: [] } } : {}), ...(sign ? { uSign: RU.uSign } : {}) },
    vertexShader: `
      #ifdef BONES
      attribute float aB; uniform mat4 uB[BONES];
      #endif
      #ifdef SIGN
      varying vec2 vUv;
      #endif
      #if !defined(ROCK)
      attribute vec3 color; attribute float aE;
      #else
      const float aE=0.0;
      #endif
      varying vec3 vW,vN,vC,vL; varying float vE,vF; void main(){
      #if defined(USE_INSTANCING)
      mat4 mm=modelMatrix*instanceMatrix;
      #elif defined(BONES)
      mat4 mm=uB[int(aB+0.5)];
      #else
      mat4 mm=modelMatrix;
      #endif
      #ifdef SIGN
      vUv=uv;
      #endif
      #if defined(ROCK)
      vC=vec3(1.0);
      #else
      vC=color;
      #endif
      #ifdef USE_INSTANCING_COLOR
      vF=instanceColor.r;
      #else
      vF=0.0;
      #endif
      vE=aE; vec4 w=mm*vec4(position,1.0); vW=w.xyz; vL=position; vN=normalize(mat3(mm)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float fogDensity; varying vec3 vW,vN,vC,vL; varying float vE,vF; ${RLIT}
      #ifdef SIGN
      uniform sampler2D uSign; varying vec2 vUv;
      #endif
      void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(cameraPosition-vW), H=normalize(V+SUN_DIR); float dist=length(cameraPosition-vW); vec2 bk=bakeAt(vW.xz); float nl=max(dot(N,SUN_DIR),0.0), nv=max(dot(N,V),0.0), rim=pow(1.0-nv,3.0), back=pow(max(dot(-V,SUN_DIR),0.0),4.0); vec3 c=vC, col;
      #if defined(ICE)
        { // 氷: 縦すじ、にごり、日が透ける。vC.r = 厚み、vC.g = 雪
          vec2 p=vec2(vW.x+vW.z,vW.y); vec4 a=texture2D(uSnowTex,p/vec2(1.3,6.5)), b=texture2D(uSnowTex,p/vec2(0.35,2.4)); N=normalize(N+vec3((a.x-0.502)*0.9+(b.x-0.502)*0.6,(a.y-0.502)*0.15,(a.x-0.502)*0.5)); nl=max(dot(N,SUN_DIR),0.0); nv=max(dot(N,V),0.0); float mlk=clamp(0.25+0.8*(a.b-0.35)+0.45*(b.b-0.5),0.0,1.0); vec3 body=mix(vec3(0.050,0.250,0.340),vec3(0.62,0.80,0.90),mlk*mix(1.0,0.55,vC.r)); 
          col=body*(ambR(N)*1.15*mix(0.75,1.0,bk.y)+SUNC*(nl*0.9+0.16)*bk.x); col+=vec3(0.18,0.62,0.74)*(1.0-mlk)*(0.10+0.55*back*bk.x)*(1.0-0.5*vC.r); vec3 R=reflect(-V,N); col=mix(col,skyBase(normalize(vec3(R.x,abs(R.y),R.z))),(0.04+0.6*pow(1.0-nv,4.0))*0.8); col+=vec3(1.0,0.88,0.66)*(pow(max(dot(N,H),0.0),70.0)*3.2+0.35*rim*back)*bk.x;
          float sn=smoothstep(0.45,0.75,N.y+vC.g); col=mix(col,snowLit(vec3(0.88,0.92,0.97),N,V,bk,vW.xz,dist),sn); }
      #elif defined(ROCK)
        { vec4 s1=texture2D(uSnowTex,vW.xz/2.3), s2=texture2D(uSnowTex,vW.zy/0.9), s3=texture2D(uSnowTex,(vW.xy+vW.z)/1.7); vec3 Nr=normalize(N+vec3(s2.x-0.502,0.0,s3.y-0.502)*0.7); float hy=vL.y; vec3 rk=mix(vec3(0.060,0.062,0.066),vec3(0.175,0.160,0.142),s3.b)*(0.6+0.8*s2.b); float cap=smoothstep(0.40,0.60,N.y+0.35*(s1.b-0.5)+0.25*(s2.b-0.5))*smoothstep(0.15,0.45,hy), gz=(1.0-smoothstep(0.10,0.42,hy+0.35*(s2.b-0.5)));
          rk=mix(rk,vec3(0.34,0.48,0.56),gz*0.75); col=rk*(ambR(Nr)*bk.y+SUNC*max(dot(Nr,SUN_DIR),0.0)*bk.x)+skyBase(reflect(-V,Nr))*(0.03+0.4*pow(1.0-max(dot(Nr,V),0.0),4.0))*(0.35+0.6*gz)+vec3(1.0,0.86,0.62)*pow(max(dot(Nr,H),0.0),40.0)*(0.3+2.0*gz)*bk.x; col=mix(col,snowLit(vec3(0.88,0.92,0.97),N,V,bk,vW.xz,dist),cap); }
      #else
        #ifdef SIGN
        vec4 tx=texture2D(uSign,vUv); c=tx.rgb; if(tx.a<0.5) discard;
        #endif
        #ifndef BONES
        { vec4 g=texture2D(uSnowTex,abs(N.y)>0.6?vW.xz/vec2(0.9,2.3):vec2(vW.x+vW.z,vW.y)/vec2(0.7,2.1)); c*=0.80+0.42*g.b; }
        #endif
        vec3 li=ambR(N)*mix(0.80,1.0,bk.y)*1.10+SUNC*(nl*0.92+0.05)*bk.x; col=c*li+(c*vec3(1.0,0.66,0.36)*2.4+vec3(1.0,0.30,0.075)*c.r)*max(vE,0.0)*2.2+(0.03+c)*rim*(vec3(0.10,0.13,0.18)+vec3(1.0,0.78,0.5)*(0.25+1.3*back)*bk.x);
        #if !defined(BONES) && !defined(SIGN)
        if(vE>-0.5&&vE<0.01){ vec4 s=texture2D(uSnowTex,vW.xz/1.7); float sn=smoothstep(0.52,0.72,N.y+0.30*(s.b-0.5)); col=mix(col,snowLit(vec3(0.88,0.92,0.97),N,V,bk,vW.xz,dist),sn); }
        #ifdef USE_INSTANCING_COLOR
        { vec4 s=texture2D(uSnowTex,vec2(vL.x*2.0,vL.y)*0.9); col=mix(col,vec3(0.80,0.87,0.94)*li,vF*smoothstep(0.30,0.60,s.b)*0.75); }   // 霜
        #endif
        #endif
      #endif
      gl_FragColor=vec4(applyAir(col,(viewMatrix*vec4(vW,1.0)).xyz,viewMatrix,fogDensity),1.0); }` });
}
