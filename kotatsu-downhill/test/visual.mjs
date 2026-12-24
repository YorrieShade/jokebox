// 描画なしで見た目の計算まで全部回し、布・腕・カメラの異常を探す: node test/visual.mjs ボット名,... [snow|town]
import { createRequire } from 'node:module'; import { BOTS } from './bots.mjs'; const { chromium } = createRequire('/opt/npm-tools/')('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), pg = await b.newPage({ viewport: { width: 320, height: 200 } }); let errs = 0;
pg.on('pageerror', (e) => { errs++; console.log(e.stack); }); pg.on('console', (m) => { if (m.type() === 'error') { errs++; console.log(m.text()); } }); pg.setDefaultTimeout(900000);
await pg.goto('file://' + new URL('../index.html', import.meta.url).pathname + '?manual=1&q=0&course=' + (process.argv[3] || 'snow')); await pg.waitForFunction('window.__game');
for (const name of (process.argv[2] || 'careful,racer,rough,none,novice,spinner').split(',')) console.log(name, await pg.evaluate(({ src, car }) => {
  const G = __game, g = G.game, S = G.sim; let r = 7; g.bot = (0, eval)(('(function ' + src + ')').replace('function function', 'function')); window.BC = (0, eval)('(function ' + car + ')'); g.botM = { R: () => (r = (r * 16807) % 2147483647) / 2147483647 }; G.ready();
  const f = g.k.futon, o = { nan: 0, clothR: 0, stretch: 0, jump: 0, clothAvgHemY: 0, handOff: 0, pitchMax: 0, camUnder: 9, camDist: [99, 0], offscreen: 0, headYawMax: 0 }; let n = 0, prev = f.x.slice();
  while (g.phase !== 'result' && n < 60 * 200) { G.step(1 / 60, 1); n++;
    for (let i = 0; i < f.x.length; i += 3) { const R = Math.hypot(f.x[i], f.x[i + 1], f.x[i + 2]); if (!(R < 1e6)) o.nan++; o.clothR = Math.max(o.clothR, R); o.jump = Math.max(o.jump, Math.abs(f.x[i + 1] - prev[i + 1])); } prev.set(f.x);
    for (let c = 0; c < f.nc; c++) if (f.ck[c] >= 0.9) { const A = f.ca[c] * 3, B = f.cb[c] * 3; o.stretch = Math.max(o.stretch, Math.hypot(f.x[A] - f.x[B], f.x[A + 1] - f.x[B + 1], f.x[A + 2] - f.x[B + 2]) / f.cl[c]); }
    o.pitchMax = Math.max(o.pitchMax, S.pitch); const h = g.rider.hands; for (let i = 0; i < 2; i++) o.handOff = Math.max(o.handOff, h[i].position.distanceTo(g.rider.hl[i]));
    const c = g.cam.cam; o.camUnder = Math.min(o.camUnder, c.position.y - g.course.height(c.position.x, c.position.z)); const p = S.p, d = Math.hypot(c.position.x - p[0], c.position.y - p[1], c.position.z - p[2]); o.camDist[0] = Math.min(o.camDist[0], d); o.camDist[1] = Math.max(o.camDist[1], d);
    if (g.town) { const B = g.town.st.L.boxes, q = c.position; for (const b of B) { const dx = q.x - b.x, dz = q.z - b.z; if (dx * dx + dz * dz > 500) continue; const dy = q.y - b.y, x = dx * b.tx + dz * b.tz, z = dx * b.nx + dz * b.nz, e = b.b; o.camInWall = Math.max(o.camInWall || 0, Math.min(x - e[0], e[1] - x, dy - e[2], e[3] - dy, z - e[4], e[5] - z)); } }
    const v = c.position.clone().set(p[0], p[1] + 0.5, p[2]).project(c); if (g.phase === 'run' && (Math.abs(v.x) > 0.8 || Math.abs(v.y) > 0.92 || v.z > 1)) o.offscreen++; }
  o.frames = n; o.fox = g.foxTot; o.left = S.left; o.trail = g.trail.n; for (const k in o) if (typeof o[k] === 'number') o[k] = +o[k].toFixed(3); return JSON.stringify(o);
}, { src: BOTS[name].toString().replace(/BOTS\.careful/g, 'window.BC'), car: BOTS.careful.toString() }).catch((e) => String(e)));
console.log('errors', errs); await b.close();
