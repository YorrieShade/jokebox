// 海辺の坂の塗り。蒸し暑い夏の夜。明かりは 2 枚の地図で照らす: uLight = いつもついている灯（屋台の電球、窓、自動販売機）、uLight2 = 提灯。
// 提灯がどこまで灯ったかは、道のり d ごとの帯（uLit）に入れておき、地面も壁も提灯も海も、同じ帯を読む
import * as THREE from 'three';
import { U, inject, AIR } from '../common.js';

export const FOG = 0.00125, LIT0 = -90, LIT1 = 1110, WARM = [1.0, 0.50, 0.19];
export const FU = { uSign: { value: null }, uPaper: { value: null }, uHead: { value: 0 }, uCloud: { value: null } };
export const base = () => ({ uLight: U.uLight, uLight2: U.uLight2, uLit: U.uLit, uLightRect: U.uLightRect, uSnowTex: U.uSnowTex, uTime: U.uTime, uFlash: U.uFlash, fogDensity: { value: FOG } });
export const FLIT = AIR + /* glsl */`
uniform sampler2D uLight, uLight2, uLit, uSnowTex; uniform vec4 uLightRect; uniform float uTime, uFlash;
float litAt(float d){ return texture2D(uLit,vec2((d-(${LIT0.toFixed(1)}))/${(LIT1 - LIT0).toFixed(1)},0.5)).r*1.5; }
// rgb = 明かり、a = 建物ぎわの暗がり
vec4 lightAt(vec2 xz){ vec2 u=vec2((xz.x-uLightRect.x)/uLightRect.z,(uLightRect.y-xz.y)/uLightRect.w); vec2 k=smoothstep(vec2(0.0),vec2(0.02),u)*smoothstep(vec2(0.0),vec2(0.02),1.0-u); vec4 t=texture2D(uLight,u); float p=texture2D(uLight2,u).r; float kk=k.x*k.y;
  return vec4((t.rgb*t.rgb*12.0+vec3(${WARM.map((v) => v.toFixed(2)).join(',')})*p*p*12.0*(0.055+litAt(-xz.y)))*kk, mix(1.0,t.a,kk)); }
vec3 festAmb(vec3 N){ float m=max(dot(N,SUN_DIR)*0.75+0.25,0.0); return mix(vec3(0.034,0.036,0.046),vec3(0.070,0.104,0.160),N.y*0.5+0.5)+vec3(0.105,0.135,0.165)*m*m+uFlash*vec3(0.50,0.36,0.20)*max(N.z*0.0+0.4+0.6*N.y,0.0); }
float h21(vec2 p){ p=fract(p*vec2(0.1031,0.1171)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.31+p.y*3.17); }
`;
const VS = /* glsl */`
attribute vec4 aCol, aM; attribute float aG;
varying vec3 vW, vN, vAirV; varying vec2 vU; varying vec4 vC, vM; varying float vG;
void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vU=uv; vC=aCol; vM=aM; vG=aG; vec4 mv=viewMatrix*w; vAirV=mv.xyz; gl_Position=projectionMatrix*mv; }`;
const FS = /* glsl */`
uniform sampler2D uSign; uniform float fogDensity;
varying vec3 vW, vN, vAirV; varying vec2 vU; varying vec4 vC, vM; varying float vG;
${FLIT}
float box(vec2 p, vec2 a, vec2 b, vec2 w){ vec2 s=smoothstep(a-w,a+w,p)*(1.0-smoothstep(b-w,b+w,p)); return s.x*s.y; }
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(cameraPosition-vW); int id=int(vM.x+0.5); float rnd=vM.y/255.0, ex=vM.z/255.0, dist=length(vAirV);
  vec3 c=pow(vC.rgb,vec3(2.2)), e=vec3(0.0); vec2 u=vU, w=fwidth(u)*0.75+1e-4; float near=1.0-smoothstep(18.0,60.0,dist), spec=0.0, thru=0.0;
  float big=texture2D(uSnowTex,vec2(u.x+vG,u.y)*0.11).a, fine=texture2D(uSnowTex,u*0.9).b;
  if(id==2){ c*=(0.78+0.34*big)*(0.94+0.12*fine); float hg=vW.y-vG; c*=0.80+0.20*smoothstep(0.0,1.4,hg); }                                      // 漆喰
  else if(id==3){ float f=fract(u.x/0.19), k=floor(u.x/0.19), bw=w.x/0.19; float sh=smoothstep(0.0,0.07+bw,f)*smoothstep(0.0,0.07+bw,1.0-f); float g=texture2D(uSnowTex,vec2(u.x*2.3,u.y*0.12)).b; c*=mix(0.35+0.65*sh,0.86,smoothstep(0.4,1.2,bw))*(0.70+0.55*h21(vec2(k,3.0)))*(0.70+0.55*g); } // 縦の板壁
  else if(id==4){ vec2 b=vec2(u.x/0.74,u.y/0.36); float row=floor(b.y); b.x+=0.5*mod(row,2.0)+0.3*h21(vec2(row,5.0)); vec2 f=fract(b), k=floor(b), bw=w/vec2(0.74,0.36); float mo=smoothstep(0.0,0.045+bw.x,f.x)*smoothstep(0.0,0.045+bw.x,1.0-f.x)*smoothstep(0.0,0.08+bw.y,f.y)*smoothstep(0.0,0.08+bw.y,1.0-f.y); c*=mix((0.50+0.50*mo)*(0.74+0.46*h21(k)),0.86,smoothstep(0.4,1.2,bw.y))*(0.72+0.44*big); c=mix(c,vec3(0.030,0.045,0.022),0.45*smoothstep(0.52,0.70,big)*(0.5+0.5*fine)); }
  else if(id==5){ vec2 b=vec2(u.x/0.27,u.y/0.24); float bx=w.x/0.27, f=fract(b.x), v=fract(b.y); float fa=smoothstep(0.35,1.1,bx); float r=0.42+0.58*sin(f*3.1416); c*=mix(r*(0.60+0.40*smoothstep(0.0,0.22,v))*(0.80+0.36*h21(floor(b))),0.72,fa); spec=0.30*(1.0-fa*0.6); N=normalize(N+vec3(cos(f*3.1416),0.0,0.0)*0.0); } // 瓦
  else if(id==6){ // 障子の窓。vC.xy = 大きさ、ex = 灯り
    vec2 sz=vC.xy*vec2(8.0,8.0), g=fract(u/vec2(0.30,0.42)), bw=w/vec2(0.30,0.42); float mu=1.0-smoothstep(0.055,0.07+bw.x,abs(g.x-0.5)*-1.0+0.5)*smoothstep(0.045,0.06+bw.y,abs(g.y-0.5)*-1.0+0.5); mu*=1.0-smoothstep(0.35,1.0,bw.x); float ed=min(min(u.x,sz.x-u.x),min(u.y,sz.y-u.y)); mu=max(mu,1.0-smoothstep(0.035,0.05+w.x,ed));
    float gl=0.55+0.45*exp(-dot((u-sz*vec2(0.5,0.62))/sz*2.4,(u-sz*vec2(0.5,0.62))/sz*2.4)); vec3 pap=vec3(1.0,0.66,0.33)*gl*ex*1.15; float fr=0.04+0.5*pow(clamp(1.0-dot(N,V),0.0,1.0),4.0);
    c=mix(vec3(0.16,0.155,0.14)*(1.0-0.75*step(ex,0.01)),vec3(0.018,0.012,0.008),mu); e=pap*(1.0-mu)+vec3(0.05,0.07,0.10)*fr*step(ex,0.01); }
  else if(id==8){ spec=0.30; c*=0.9+0.2*fine; }
  else if(id==9){ float g=texture2D(uSnowTex,vec2(u.x*1.9,u.y*0.10)).b; c*=0.62+0.68*g; }
  else if(id==10){ vec4 t=texture2D(uSign,u); if(t.a<0.5) discard; c=t.rgb*vC.rgb; e=c*ex*1.6; thru=0.35; }
  else if(id==11){ float f=fract(u.x/0.085), bw=w.x/0.085; float s=smoothstep(0.30-bw,0.42+bw,abs(f-0.5)*-1.0+0.5); c=mix(c*0.10+vec3(0.9,0.48,0.18)*ex*0.55,c,mix(s,0.45,smoothstep(0.3,0.9,bw))); }                                                         // 格子。奥の灯りがもれる
  else if(id==12){ vec2 k=floor(u), f=fract(u); float h=h21(k+floor(rnd*255.0+0.5)*vec2(1.7,3.1)), on=step(1.0-ex,h); float win=box(f,vec2(0.22,0.26),vec2(0.78,0.76),fwidth(u)*0.7+0.01); c*=0.8+0.35*big; c=mix(c,vec3(0.004),win); e=win*mix(vec3(0.010,0.016,0.026),mix(vec3(1.0,0.55,0.22),vec3(0.92,0.86,0.66),step(0.8,fract(h*17.0)))*(0.45+0.6*fract(h*7.0)),on); }
  else if(id==13){ float f=0.94+0.06*sin(uTime*(3.0+5.0*rnd)+rnd*40.0); e=c*ex*5.0*f; c*=0.2; }
  else if(id==15){ float f=fract(u.x/0.62), bw=w.x/0.62; c=mix(c,vec3(0.72,0.69,0.62),smoothstep(0.5-bw,0.5+bw,f)*(1.0-smoothstep(1.0-bw,1.0,f)))*(0.86+0.24*big)*(0.94+0.12*fine); thru=0.55; }                                                // 屋台の幕。灯りがすける
  else if(id==16){ c*=0.45+1.0*fine; c*=0.75+0.5*h21(floor(vW.xz*3.0)); }
  else if(id==17){ thru=0.5; c*=0.88+0.24*big; }                                                                                                                                                                             // 布
  else if(id==14){ spec=0.7; thru=0.45; c*=0.90+0.15*fine; }                                                                                                                                                              // ポリ容器
  float hg=vW.y-vG; vec4 L=lightAt(vW.xz+N.xz*0.9); float up=exp(-pow(max(hg-3.8,0.0)/3.4,2.0))*mix(0.60,1.0,smoothstep(-0.2,1.2,hg)); up*=mix(1.0,0.45,smoothstep(0.4,1.0,N.y)*smoothstep(3.6,5.2,hg));
  vec3 li=festAmb(N)*mix(0.66,1.0,smoothstep(-0.2,2.6,hg))+L.rgb*up*mix(0.58,0.80,thru); if(thru>0.0) li+=lightAt(vW.xz-N.xz*0.6).rgb*thru*0.55*up;
  vec3 col=c*li+e; if(spec>0.0){ vec3 H=reflect(-V,N); float f5=pow(clamp(1.0-dot(N,V),0.0,1.0),3.0); col+=spec*(lightAt(vW.xz+H.xz*2.4).rgb*up*(0.06+0.22*f5)+vec3(0.05,0.07,0.09)*f5+vec3(0.34,0.44,0.52)*pow(max(dot(H,SUN_DIR),0.0),24.0)*0.8); }
  gl_FragColor=vec4(applyAir(col,vAirV,viewMatrix,fogDensity),1.0);
}`;
export const festMaterial = () => new THREE.ShaderMaterial({ defines: { FEST: 1 }, uniforms: { ...base(), uSign: FU.uSign }, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide });

// 人・ポリタンクなど、動く小物。色は頂点に。aE: 光る強さ
export function figureMaterial(bones = 0) {
  return new THREE.ShaderMaterial({ defines: bones ? { FEST: 1, BONES: bones } : { FEST: 1 }, uniforms: { ...base(), ...(bones ? { uB: { value: [] } } : {}) },
    vertexShader: `
      #ifdef BONES
      attribute float aB; uniform mat4 uB[BONES];
      #endif
      attribute vec3 color; attribute float aE; varying vec3 vW,vN,vC,vAirV; varying float vE; void main(){ vC=color; vE=aE;
      #ifdef USE_INSTANCING
      mat4 mm=modelMatrix*instanceMatrix;
      #ifdef USE_INSTANCING_COLOR
      vC*=instanceColor;
      #endif
      #elif defined(BONES)
      mat4 mm=uB[int(aB+0.5)];
      #else
      mat4 mm=modelMatrix;
      #endif
      vec4 w=mm*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(mm)*normal); vec4 mv=viewMatrix*w; vAirV=mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float fogDensity; varying vec3 vW,vN,vC,vAirV; varying float vE; ${FLIT}
      void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(cameraPosition-vW), c=vC; vec3 L=lightAt(vW.xz+N.xz*0.5).rgb; float rim=pow(clamp(1.0-dot(N,V),0.0,1.0),3.0);
        vec3 li=festAmb(N)*1.15+L*(0.42+0.30*max(N.y,0.0)+0.22*max(dot(N,normalize(vec3(V.x,0.4,V.z))),0.0)); vec3 col=c*li+c*vE*4.0; col+=(0.03+c)*rim*(L*0.36+vec3(0.10,0.13,0.16)); gl_FragColor=vec4(applyAir(col,vAirV,viewMatrix,fogDensity),1.0); }`, side: THREE.DoubleSide });
}

// 地面。aCo = [道に直角な横ずれ, 道のり, 道の半幅, 桟橋の床か]、aK = 土・草・砂・石段の割合（残りは石だたみ）
export function groundMaterial(mode = 'ground') {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), trail = mode === 'trail'; m.defines.FEST = 1; if (trail) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -6; }
  m.onBeforeCompile = (s) => {
    for (const k of ['uSnowTex', 'uLight', 'uLight2', 'uLit', 'uLightRect', 'uTime', 'uFlash', 'uKPos', 'uKRight']) s.uniforms[k] = U[k]; s.uniforms.uHead = FU.uHead;
    inject(s, {
      vPars: `varying vec3 vW, vWN; ${trail ? 'attribute vec4 aT; attribute vec2 aDir; attribute float aI; uniform float uHead; varying vec4 vT; varying float vI, vAge;' : 'attribute vec4 aCo, aK; varying vec4 vCo, vK;'}\n`,
      vMain: trail ? '{ vAge=max(0.0,uHead-aT.y); transformed.xz+=aDir*aT.x*aI*min(3.4,vAge*0.10); }' : '', vWorld: `vW=(modelMatrix*vec4(transformed,1.0)).xyz; vWN=objectNormal; ${trail ? 'vT=aT; vI=aI;' : 'vCo=aCo; vK=aK;'}`,
      fPars: `varying vec3 vW, vWN; ${trail ? 'varying vec4 vT; varying float vI, vAge;' : 'varying vec4 vCo, vK;'} uniform vec3 uKPos; uniform vec2 uKRight;\n` + FLIT.replace(AIR, ''),
      fNormal: 'sunMask=0.0;',
      fOut: /* glsl */`{
        vec3 N0=normalize(vWN), V=normalize(cameraPosition-vW); float dist=length(vViewPosition), near=1.0-smoothstep(10.0,46.0,dist);
        vec4 s1=texture2D(uSnowTex,vW.xz/3.7), s2=texture2D(uSnowTex,mat2(0.8,0.6,-0.6,0.8)*vW.xz/0.83), s0=texture2D(uSnowTex,vW.xz/31.0); vec3 N=N0; float wet=0.0, alpha=1.0; vec3 c;
        ${trail ? /* glsl */`
        float t=vT.x, a=abs(t), br=texture2D(uSnowTex,vec2(t*0.9,vT.y*0.012)).b;
        if(vI<0.5){ float g=exp(-((a-0.52)/0.085)*((a-0.52)/0.085)), slip=vT.z; alpha=clamp(g*0.75+0.25*(1.0-smoothstep(0.70,0.95,a))*(0.4+0.9*br)+slip*0.5*(1.0-smoothstep(0.8,1.0,a)),0.0,1.0)*(1.0-smoothstep(0.86,1.0,a))*vT.w*0.55; c=vec3(0.030,0.027,0.026); wet=0.5; }
        else { float wd=0.25+0.55*smoothstep(0.0,8.0,vAge), n=texture2D(uSnowTex,vec2(t*1.1,vT.y*0.16)).b*0.6+s2.b*0.5; float edge=exp(-pow(abs(a-wd)/0.16,2.0)), mid=(1.0-smoothstep(0.2,wd,a))*exp(-vAge*0.16); alpha=clamp((edge*0.95+mid*0.9)*smoothstep(0.30,0.72,n+0.22*exp(-vAge*0.10)),0.0,1.0)*(1.0-smoothstep(0.88,1.0,a))*exp(-vAge*0.018)*vT.w*0.85; c=vec3(0.62,0.72,0.76); }` : /* glsl */`
        float lat=vCo.x, S=vCo.y, hw=vCo.z, a=abs(lat); float side=smoothstep(hw+0.02,hw+0.10,a);
        // 石だたみ。まんなかは大きな敷石の列
        vec2 cell=mix(vec2(0.46,0.30),vec2(0.95,0.62),step(a,1.45)*step(vCo.y,210.0)); vec2 p=vec2(lat,S)/cell; p.x+=0.5*mod(floor(p.y),2.0)+0.35*h21(vec2(floor(p.y),7.0)); vec2 f=abs(fract(p)-0.5), k=floor(p), fw=fwidth(vec2(lat,S)/cell); float fade=smoothstep(0.25,0.85,max(fw.x,fw.y)), r=h21(k);
        float jt=max(smoothstep(0.445-fw.x,0.49,f.x),smoothstep(0.425-fw.y,0.49,f.y))*(1.0-fade); c=mix(vec3(0.150,0.146,0.142),vec3(0.255,0.236,0.212),mix(r,0.5,fade))*(0.80+0.42*fract(r*9.7)*(1.0-fade)+0.18*fade)*(0.72+0.55*s1.b); c=mix(c,vec3(0.040,0.040,0.034),jt*0.85); c=mix(c,vec3(0.060,0.075,0.034),smoothstep(0.55,0.72,s0.a+0.25*(s2.b-0.5))*0.35*(0.4+jt));
        N=normalize(N0+vec3(fract(r*13.1)-0.5,0.0,fract(r*29.3)-0.5)*0.10*(1.0-fade)*(1.0-jt)); wet=(1.0-jt)*smoothstep(0.38,0.68,s0.b*0.6+s1.b*0.4+0.22*(r-0.5)+0.12*(s2.b-0.5));                                                                                        // 打ち水のあと
        c=mix(c,c*0.86,side); 
        float n=(s2.b-0.5)*0.5+(s1.b-0.5)*0.5; vec4 kk=smoothstep(vec4(0.34),vec4(0.66),vK+n*0.55*step(0.01,vK)*step(vK,vec4(0.99)));
        vec3 dirt=mix(vec3(0.128,0.112,0.094),vec3(0.186,0.164,0.140),s1.b)*(0.80+0.4*s2.b); c=mix(c,dirt,kk.x); wet*=1.0-0.8*kk.x;
        vec3 gr=mix(vec3(0.022,0.034,0.014),vec3(0.070,0.090,0.034),s2.b*0.8+0.4*(s0.a-0.5))*(0.7+0.7*s1.b); c=mix(c,gr,kk.y); wet*=1.0-kk.y;
        float rip=texture2D(uSnowTex,vW.xz*vec2(0.10,0.42)).b; vec3 sand=mix(vec3(0.235,0.205,0.160),vec3(0.330,0.292,0.232),s1.b)*(0.80+0.30*rip+0.12*s2.b); float shore=smoothstep(1.3,0.35,vCo.w); sand*=mix(1.0,0.48,shore); c=mix(c,sand,kk.z); wet=mix(wet,shore*0.85,kk.z); N=normalize(mix(N,N0+vec3(s1.x-0.502,0.0,s1.y-0.502)*0.5*near+vec3(0.0,0.0,rip-0.5)*0.12,max(kk.z,max(kk.x,kk.y))));
        if(vK.w>0.5){ float j=smoothstep(0.012+fwidth(lat),0.0,abs(fract(lat/0.95+floor(vW.y*3.7)*0.37)-0.5)); c=vec3(0.215,0.205,0.192)*(0.62+0.6*h21(vec2(floor(lat/0.95+floor(vW.y*3.7)*0.37+0.5),floor(vW.y*3.7))))*(1.0-0.5*j)*(0.80+0.4*s2.b); c=mix(c,vec3(0.040,0.060,0.024),0.5*smoothstep(0.50,0.66,s1.b+0.10*a-0.2)); wet=0.35; N=N0; }
        if(vCo.w<-0.5){ float z=S/0.235, f1=fract(z), id=floor(z), fz=fwidth(z); float jo=(1.0-smoothstep(0.035,0.06+fz,min(f1,1.0-f1)))*(1.0-smoothstep(0.35,1.0,fz)); float g=texture2D(uSnowTex,vec2(lat*0.12+id*0.37,S*1.9)).b, h=h21(vec2(id,3.0)); c=mix(vec3(0.105,0.082,0.062),vec3(0.230,0.196,0.158),mix(h,0.5,smoothstep(0.4,1.2,fz)))*(0.62+0.7*g); c*=1.0-0.85*jo; float nl=smoothstep(0.03,0.018,length(vec2(fract(lat/1.6+0.5)-0.5,(f1-0.5)*0.147)*vec2(1.6,1.6)))*near; c=mix(c,vec3(0.02),nl); N=normalize(N0+vec3(0.0,0.0,(h-0.5)*0.10)); wet=0.20+0.26*smoothstep(0.40,0.66,s0.b)*(0.45+0.9*g); }`}
        vec4 L=lightAt(vW.xz); float ks=1.0;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        { DirectionalLightShadow q=directionalLightShadows[0]; ks=getShadow(directionalShadowMap[0],q.shadowMapSize,q.shadowIntensity,q.shadowBias,q.shadowRadius,vDirectionalShadowCoord[0]); }
        #endif
        vec3 q=vW-uKPos; vec2 f2=vec2(-uKRight.y,uKRight.x), l=vec2(dot(q.xz,uKRight),dot(q.xz,f2)); float hh=max(0.0,uKPos.y-vW.y); vec2 ee=max(abs(l)-vec2(0.9,1.0),0.0); float oc=exp(-dot(ee,ee)*5.0/(1.0+hh*5.0))/(1.0+hh*0.75);
        vec3 li=festAmb(N)*L.a*(1.0-0.70*oc)+L.rgb*(0.72+0.28*N.y)*mix(1.0,ks,0.80)*(1.0-0.35*oc);
        li+=vec3(1.0,0.16,0.05)*0.16*exp(-dot(ee,ee)*5.0)*(1.0-smoothstep(0.0,0.9,hh));                        // こたつの赤い照り返し
        vec3 col=c*li;
        ${trail ? '' : /* glsl */`if(wet>0.01){ vec3 R=reflect(-V,normalize(mix(N0,N,0.6))); float fr=0.05+0.95*pow(clamp(1.0-dot(N,V),0.0,1.0),4.0); vec2 rd=normalize(R.xz+1e-5); vec3 rf=lightAt(vW.xz+rd*1.6).rgb*0.45+lightAt(vW.xz+rd*4.5).rgb*0.40+lightAt(vW.xz+rd*9.0).rgb*0.30; col+=(rf*0.62+airColor(normalize(vec3(R.x,max(R.y,0.02),R.z)))*1.6+vec3(0.55,0.68,0.78)*pow(max(dot(R,SUN_DIR),0.0),60.0))*fr*wet*0.9*mix(0.35,1.0,ks); }`}
        gl_FragColor=vec4(col,alpha); }`,
    });
  };
  m.customProgramCacheKey = () => 'fest-' + mode; return m;
}
