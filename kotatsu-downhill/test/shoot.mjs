// 使い方: node test/shoot.mjs 出力先 幅x高さ ボット名 "title,start,d60,d262+0.6,finish+2,result" [追加クエリ]
import { createRequire } from 'node:module'; import { BOTS } from './bots.mjs';
const { chromium } = createRequire('/opt/npm-tools/')('playwright');
const [, , out, size, bot, list, extra = ''] = process.argv, [w, h] = size.split('x').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
const pg = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); let errs = 0; const reqs = [];
pg.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { if (!/GPU stall/.test(m.text())) console.log('[' + m.type() + ']', m.text().slice(0, 1500)); } }); pg.on('pageerror', (e) => { errs++; console.log('[pageerror]', e.stack.slice(0, 900)); }); pg.on('request', (r) => reqs.push(r.url()));
pg.setDefaultTimeout(600000); let t0 = Date.now();
await pg.goto('file://' + new URL('../index.html', import.meta.url).pathname + '?manual=1' + extra);
await pg.waitForFunction('window.__game'); console.log('load', Date.now() - t0, 'ms');
await pg.evaluate((src) => { const BOTS = {}; for (const [k, f] of Object.entries(src)) BOTS[k] = (0, eval)('(' + f + ')'); window.BOTS = BOTS; }, Object.fromEntries(Object.entries(BOTS).map(([k, f]) => { let s = f.toString(); if (!/^(\(|function|\w+\s*=>)/.test(s)) s = 'function ' + s; return [k, s]; })));
let started = false;
for (const raw of list.split(',')) {
  const [nm, plus] = raw.split('+'); t0 = Date.now();
  const info = await pg.evaluate(({ nm, plus, bot, started }) => {
    const G = window.__game, g = G.game, S = G.sim; let r = 1; const RR = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    if (nm === 'title') G.step(1 / 60, 60); else {
      if (!started) { g.bot = BOTS[bot]; g.botM = { R: RR }; G.ready(); }
      const go = (f, m = 9000) => { let n = 0; while (!f() && n++ < m) G.step(1 / 60, 1); };
      if (nm === 'start') G.step(1 / 60, 75); else if (nm === 'result') go(() => g.phase === 'result'); else if (nm === 'finish') go(() => S.state !== 'run' && S.state !== 'ready'); else if (nm === 'air') go(() => S.air && S.airT > 0.05); else if (nm === 'spin') go(() => S.air && Math.abs(S.spin) > 2); else if (['trick','stumble','lost','near'].includes(nm)) { const key = { trick: () => S.trickScore, stumble: () => S.stumbles, lost: () => S.loose.length, near: () => S.nears }[nm], v = key(); go(() => key() > v); } else if (nm === 'land') { go(() => S.air && S.airT > 0.5); go(() => !S.air); } else if (nm === 'hit') { const h = S.hits; go(() => S.hits > h); } else if (nm.startsWith('d')) go(() => -S.p[2] >= +nm.slice(1) || S.state === 'stop');
      if (plus) G.step(1 / 60, Math.round(+plus * 60));
    }
    document.querySelectorAll('*').forEach(() => {}); G.render(); const gl = g.r.getContext(); gl.finish();
    return { d: -S.p[2], v: S.speed, left: S.mikans.left, phase: g.phase, air: S.air, calls: g.r.info.render.calls, tris: g.r.info.render.triangles };
  }, { nm, plus, bot, started }); if (nm !== 'title') started = true;
  await pg.addStyleTag({ content: '*{transition:none!important}' }); const f = `${out}/${raw.replace('+', '_')}_${size}.png`; await pg.evaluate(() => new Promise((r) => { window.__game.render(); requestAnimationFrame(() => r()); })); await pg.screenshot({ path: f }); console.log(f, Date.now() - t0, 'ms', JSON.stringify(info));
}
console.log('errors', errs, 'requests', reqs.length, reqs.filter((u) => !u.startsWith('file:')).length); await b.close();
