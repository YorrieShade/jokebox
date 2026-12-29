// 縦回転の検査: node test/flip.mjs [snow,town,depart,river,fest]
// 全コースの全ジャンプで、前・後ろ・ひねり付きを、軽く押す（0.12 秒）と押し続ける（3 秒）で試す。○ = 成功、× = 失敗（数字はずれ）、- = 回らず着地。( ) は滞空の見込み
// 合格の条件: 全部ゴールまで行く。値が壊れない。「標準」では 1 回も失敗しない
import { Course } from '../src/sim/course.js'; import { Town } from '../src/sim/town.js'; import { Depart } from '../src/sim/depart.js'; import { River } from '../src/sim/river.js'; import { Fest } from '../src/sim/fest.js'; import { Sim, DT } from '../src/sim/physics.js'; import { rng } from '../src/noise.js'; import { BOTS } from './bots.mjs';
const C = { snow: () => new Course(7), town: () => new Town(), depart: () => new Depart(), river: () => new River(), fest: () => new Fest() }, want = process.argv[2] ? process.argv[2].split(',') : Object.keys(C); let ng = 0;
for (const id of want) { const course = C[id]();
  for (const level of ['normal', 'hard']) for (const turn of [0, 1]) for (const dir of [1, -1]) for (const hold of [0.12, 3]) {
    const s = new Sim(course, level), m = { R: rng(1), hold, dir, turn }, o = []; s.start(); let n = 0, eta = 0, bad = 0, miss = 0;
    while (s.state !== 'stop' && n++ < 24000) { BOTS.flipper(s, m); s.step(DT); if (![s.p, s.R, s.off].every((a) => a.every(Number.isFinite))) { bad++; break; }
      for (const e of s.events) { if (e.type === 'takeoff') eta = e.eta; else if (e.type === 'trick') o.push(`○${e.m ? (e.fd > 0 ? '前' : '後') + e.m : ''}${e.n ? 'ひ' + e.n : ''}(${eta.toFixed(1)})`); else if (e.type === 'stumble') { miss++; o.push(`×${e.flip ? '縦' + e.flip : '横' + e.deg}(${eta.toFixed(1)})`); } else if (e.type === 'clean') o.push(`-(${eta.toFixed(1)})`); } s.events.length = 0; }
    const f = bad || s.state !== 'stop' || (level === 'normal' && miss); if (f) ng++; console.log(f ? 'NG' : 'ok', id, level, dir > 0 ? '前' : '後', turn ? '＋ひねり' : '', '押す', hold, o.join(' '), 'みかん', s.mikans.left, bad ? '値が壊れた' : '', s.state !== 'stop' ? 'ゴールしない' : ''); } }
console.log(ng ? `不合格 ${ng}` : '合格'); process.exit(ng ? 1 : 0);
