// node test/sim.mjs 本数 [town|depart|river|fest] [only=名前,名前] [-v]
import { Course } from '../src/sim/course.js';
import { Town } from '../src/sim/town.js';
import { Depart } from '../src/sim/depart.js';
import { River } from '../src/sim/river.js';
import { Fest } from '../src/sim/fest.js';
import { Sim, DT } from '../src/sim/physics.js';
import { rng } from '../src/noise.js';
import { BOTS } from './bots.mjs';
const town = process.argv.includes('town'), depart = process.argv.includes('depart'), river = process.argv.includes('river'), fest = process.argv.includes('fest'), only = (process.argv.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const t0 = performance.now(), course = town ? new Town() : depart ? new Depart() : river ? new River() : fest ? new Fest() : new Course(7), tc = performance.now() - t0;
if (depart) console.log('百貨店 course ms', tc.toFixed(0), 'objects', course.objects.length, 'drop', (course.height(0, 0) - course.height(0, -830)).toFixed(1), '道のり', course.arc(course.finish).toFixed(0));
else if (river) console.log('川下り course ms', tc.toFixed(0), 'objects', course.objects.length, 'drop', (course.height(0, 0) - course.water(830)).toFixed(1), '道のり', course.arc(course.finish).toFixed(0));
else if (fest) console.log('海辺の坂 course ms', tc.toFixed(0), 'objects', course.objects.length, 'drop', (course.height(0, 0) - course.sea).toFixed(1), '道のり', course.arc(course.finish).toFixed(0));
else if (!town) console.log('course ms', tc.toFixed(0), 'objects', course.objects.length, 'drop', (course.HA[Math.round(90 / 0.75)] - course.HA[Math.round(890 / 0.75)]).toFixed(1));
else console.log('坂の街 course ms', tc.toFixed(0), 'objects', course.objects.length, 'drop', (course.height(0, 0) - course.height(course.cx(790), -790)).toFixed(1), '道のり', course.arc(course.finish).toFixed(0));
const runs = +process.argv[2] || 3; const verbose = process.argv.includes('-v');
let bad = 0;
for (const level of ['normal', 'hard']) { console.log('==', level === 'normal' ? '標準' : '本気');
for (const name of Object.keys(BOTS)) {
  if (name === 'alley' && !town || only.length && !only.includes(name)) continue;
  const A = [];
  for (let k = 0; k < (['rough', 'human', 'novice'].includes(name) ? runs : 1); k++) {
    let out = 0, far = 0, slow = 0, slowMax = 0, al = 0; const L = [0, 0, 0, 0];
    const s = new Sim(course, level), m = { R: rng(k * 77 + 5) }; s.start();
    let minGap = 1e9, steps = 0; const log = [];
    while (s.state !== 'stop' && steps < 120 * 240) {
      BOTS[name](s, m); s.step(DT); steps++;
      const gap = s.p[1] - course.height(s.p[0], s.p[2]); minGap = Math.min(minGap, gap);
      if (town || depart || river || fest) { // 縁石・塀（百貨店は売り場の台、川は岸、海辺の坂は道のふちと桟橋の縁）からのはみ出し、同じ場所にとどまった時間、小路を通ったか
        if (town && s.lane && s.p[2] < -500 && s.p[2] > -530) al = 1; course.limits(-s.p[2], s.lane, L); if (s.state === 'run') { out = Math.max(out, L[0] - s.p[0], s.p[0] - L[1]); if (-s.p[2] > far + 2) { far = -s.p[2]; slow = 0; } else slow += DT; slowMax = Math.max(slowMax, slow); } }
      for (const a of [s.p, s.v, [s.psi, s.pitch, s.roll, s.susp], ...s.mikans.list.flatMap((q) => [q.p, q.q])]) for (const x of a) if (!Number.isFinite(x)) { bad++; console.log('NaN', name, k); steps = 1e9; break; }
      for (const e of s.events) if (verbose && ['land', 'hit', 'wall', 'lost', 'takeoff', 'trick', 'stumble', 'near'].includes(e.type)) log.push(`${e.type}${e.what||''}@${(-s.p[2]).toFixed(0)}${e.v ? ':' + e.v.toFixed(1) : ''}${e.air ? '/' + e.air.toFixed(2) : ''}`);
      s.events.length = 0;
    }
    if (s.state !== 'stop') { bad++; console.log('DID NOT FINISH', name, k, s.p, s.speed); }
    A.push({ t: s.t, left: s.left, vmax: s.vmax * 3.6, g: s.gatesPassed, hits: s.hits, air: s.maxAir, gap: minGap, stop: -s.p[2], score: s.result?.score, fox: s.result?.foxes, tr: s.tricks.length, st: s.stumbles, nr: s.nears, out, slowMax, al, walls: s.walls || 0 });
    if (verbose) console.log('  ', name, k, log.join(' '));
  }
  const av = (f) => A.reduce((a, b) => a + f(b), 0) / A.length, r = (f) => `${Math.min(...A.map(f)).toFixed(1)}..${Math.max(...A.map(f)).toFixed(1)}`;
  console.log(name.padEnd(10), `time ${av((a) => a.t).toFixed(1)} (${r((a) => a.t)}) みかん ${av((a) => a.left).toFixed(1)} (${r((a) => a.left)}) 最高 ${av((a) => a.vmax).toFixed(0)}km/h 旗門 ${av((a) => a.g).toFixed(1)} 衝突 ${av((a) => a.hits).toFixed(1)} 滞空 ${av((a) => a.air).toFixed(2)} めりこみ ${Math.min(...A.map((a) => a.gap)).toFixed(3)} 停止 ${r((a) => a.stop)} 得点 ${av((a) => a.score).toFixed(0)} 狐 ${av((a) => a.fox).toFixed(1)} (${r((a) => a.fox)}) 技 ${av((a) => a.tr).toFixed(1)} よろけ ${av((a) => a.st).toFixed(1)} 間一髪 ${av((a) => a.nr).toFixed(1)} 半分以上 ${A.filter((a) => a.left >= 6).length}/${A.length}` + (town || depart || river || fest ? ` 縁石 ${av((a) => a.walls).toFixed(1)} はみ出し ${Math.max(...A.map((a) => a.out)).toFixed(2)}m 2m進むのに最長 ${Math.max(...A.map((a) => a.slowMax)).toFixed(1)}s 小路 ${A.filter((a) => a.al).length}` : ''));
}
}
console.log('異常', bad);
// ひねり: 押す長さを変える
if (!only.length)
for (const level of ['normal', 'hard']) for (const hold of [0.1, 0.3, 0.5, 0.7, 0.9, 1.0, 1.1, 1.3, 1.6, 3]) { const s = new Sim(course, level), m = { R: rng(1), hold }, o = []; s.start(); let n = 0; while (s.state !== 'stop' && n++ < 20000) { BOTS.spinner(s, m); s.step(DT); for (const e of s.events) if (e.type === 'trick') o.push('○' + e.deg); else if (e.type === 'stumble') o.push('×' + e.deg); else if (e.type === 'clean') o.push('-'); s.events.length = 0; } console.log(level, '押す', hold, o.join(' '), 'みかん', s.left, '得点', s.result.score, '狐', s.result.foxes); }
