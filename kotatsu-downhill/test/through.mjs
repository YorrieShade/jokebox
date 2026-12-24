// 完成した index.html を file:// で開き、本物のキーだけで最初から結果画面まで通す（1つめは既定の画質で開始の確認、2つめは低画質で通し）
import { createRequire } from 'node:module'; const { chromium } = createRequire('/opt/npm-tools/')('playwright'); const file = process.argv[2] ? 'file://' + process.argv[2] : 'file://' + new URL('../index.html', import.meta.url).pathname;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let e = 0, n = 0;
for (const [q, w, h] of [['?q=0&pr=0.25', 640, 360], ['', 480, 270]]) { const p = await b.newPage({ viewport: { width: w, height: h } }); p.setDefaultTimeout(1200000); p.on('pageerror', (x) => { e++; console.log(x.stack); }); p.on('console', (m) => { if (m.type() === 'error') { e++; console.log(m.text()); } }); p.on('request', (r) => { if (!r.url().startsWith('file:')) n++; });
  await p.goto(file + q); await p.waitForFunction('window.__game'); await p.keyboard.press('Enter'); await p.waitForFunction('-__game.sim.p[2] > 12');
  if (q) { let k = 0; while (await p.evaluate(() => __game.sim.state === 'run')) { // 遅い人: ときどき見て、旗の方へ押す。跳んだら右を押し続ける
      const c = await p.evaluate(() => { const s = __game.sim, l = 14, a = Math.atan2(s.c.line(-s.p[2] + l) - s.p[0], l) - s.psi; return s.air ? 9 : Math.abs(a) < 0.12 ? 0 : Math.sign(a); }); if (c !== k) { for (const x of ['ArrowLeft', 'ArrowRight']) await p.keyboard.up(x); if (c) await p.keyboard.down(c < 0 ? 'ArrowLeft' : 'ArrowRight'); k = c; } await p.waitForTimeout(120); }
    await p.waitForFunction('__game.game.phase === "result" && __game.game.fox.landed >= __game.game.foxTot'); console.log('通し', await p.evaluate(() => document.getElementById('result').innerText.replace(/\s+/g, ' '))); }
  else console.log('既定の画質', await p.evaluate(() => JSON.stringify([__game.game.phase, __game.game.scale, __game.game.forest.q]))); await p.close(); }
console.log('エラー', e, '通信', n); await b.close();
