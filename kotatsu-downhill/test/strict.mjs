// 使い方: node test/strict.mjs [出力先の頭 [town,snow]]
// 実機の GPU の厳しい条件をまねる: 負の数の pow は NaN、normalize は丸めで長さが 1 をわずかに超える。壊れた画素（NaN・無限大）が 0 なら合格
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/npm-tools/')('playwright');
const [,, out='/tmp/strict', courses='town,snow'] = process.argv, html = new URL('../index.html', import.meta.url).pathname, strict = '1';
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-proxy-server'] });
for (const c of courses.split(',')) {
const pg = await b.newPage({ viewport: { width: 800, height: 450 } }); pg.setDefaultTimeout(500000); pg.on('pageerror',e=>console.log('ERR',e.message.slice(0,600))); pg.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,900))});
if (strict==='1') await pg.addInitScript(()=>{ const P=WebGL2RenderingContext.prototype,o=P.shaderSource; P.shaderSource=function(s,src){ const L=src.split('\n'); let i=0; L.forEach((l,k)=>{if(/^\s*#(version|extension)/.test(l))i=k+1}); const T=['float','vec2','vec3','vec4']; let h='precision highp float; precision highp int;\n'; for(const t of T){ const n=t==='float'?1:+t[3]; h+=n===1?'float npow_(float a,float b){ return a<0.0?uintBitsToFloat(0x7fc00000u):pow(a,b); }\n':`${t} npow_(${t} a,${t} b){ return ${t}(${'xyzw'.slice(0,n).split('').map(q=>`npow_(a.${q},b.${q})`).join(',')}); }\n`; if(n>1)h+=`${t} nnorm_(${t} v){ return normalize(v)*1.0000003; }\n`; } h+='#define pow npow_\n#define normalize nnorm_\n'; L.splice(i,0,h); return o.call(this,s,L.join('\n')); }; });
await pg.goto('file://'+html+'?manual=1&q=1&course='+c); await pg.waitForFunction('window.__game');
await pg.evaluate(()=>{ const G=window.__game; G.step(1/60,30); G.render(); });
await pg.screenshot({path:`${out}_${c}.png`}); 
// 走行中も、画面そのもの（仕上げ前）の壊れた画素を数える
const m = await pg.evaluate(()=>{ const G=window.__game,g=G.game; const D=[]; const cnt=()=>{ const gl=g.r.getContext(); G.render(); const q=g.post.main,w=q.width,h=q.height,b=new Uint16Array(w*h*4); { const tx=g.r.properties.get(q.texture).__webglTexture, nf=gl.createFramebuffer(); g.r.setRenderTarget(null); gl.bindFramebuffer(gl.FRAMEBUFFER,nf); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tx,0); gl.readPixels(0,0,w,h,gl.RGBA,gl.HALF_FLOAT,b); gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.deleteFramebuffer(nf); g.r.resetState(); } let bad=0; for(let i=0;i<b.length;i+=4) if([0,1,2].some(k=>(b[i+k]&0x7c00)===0x7c00)) bad++; return bad; }; D.push(['title',cnt()]); G.ready(); G.step(1/60,330); D.push(['run',cnt()]); for(const n of [400,500,600,600,600]){ G.step(1/60,n); D.push([Math.round(-G.sim.p[2])+'m',cnt()]); } let k=0; while(g.phase!=='result'&&k++<6000)G.step(1/60,1); G.step(1/60,120); D.push(['result',cnt()]); return D; });
console.log(c, JSON.stringify(m)); await pg.close(); }
await b.close();
