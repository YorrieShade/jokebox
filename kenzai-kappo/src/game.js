// 割烹 建材 — 進行役。
import { View, KIND, LAMP, RAKE } from './view.js';
import { NoGPU } from './gpu.js';
import { Fx } from './fx.js';
import * as audio from './audio.js';
import { FACES } from './faces.js';
import { COURSE, PEOPLE, NEAR, YEARS, RANKS, AWARD, PANTRY } from './words.js';

const $ = (id) => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);
const store = { get: (k) => { try { return localStorage.getItem(`kenzai-kappo:${k}`); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(`kenzai-kappo:${k}`, v); } catch { /* 保存できなくても遊べる */ } } };

// ---- 時間 ----
let clock = 0; let tasks = []; let tick = null; let view; let fx; let run = 0;
const each = (fn) => new Promise((r) => tasks.push([fn, r])); // fn(dt) が true を返すまで、毎コマ呼ぶ
const sleep = (s) => { let t = s; return each((dt) => (t -= dt) <= 0); };
const tween = (s, fn) => { let t = 0; return each((dt) => { t = Math.min(1, t + dt / s); fn(ease(t)); return t >= 1; }); };
/** 材料の準備を待つ。待つあいだに店を出ていたら、続きは二度と始まらない。 */
const prep = (matter) => { const mine = run; return view.ready(matter).then((p) => (mine === run ? p : new Promise(() => {}))); };
function step(dt, now) {
  clock += dt;
  const go = tasks; tasks = [];
  for (const [fn, done] of go) { if (fn(dt)) done(); else tasks.push([fn, done]); }
  tick?.(dt);
  fx.step(dt);
  view.render(now);
  fx.draw(clock);
  audio.music(playing);
  hand.dy = 0; hand.dx = 0; hand.up = 0;
}

// ---- 手 ----
const hand = { x: 0.5, y: 0.4, dx: 0, dy: 0, up: 0, down: false, touch: false };
const keys = new Set(); let taps = []; let playing = false;
const tap = () => new Promise((r) => taps.push(r));
const poke = () => { const t = taps; taps = []; t.forEach((r) => r()); return t.length > 0; };
function listen() {
  const at = (e) => { const x = e.clientX / innerWidth; const y = e.clientY / innerHeight; hand.dx += x - hand.x; hand.dy += y - hand.y; hand.up += Math.abs(y - hand.y); hand.x = x; hand.y = y; };
  addEventListener('pointermove', at);
  addEventListener('pointerdown', (e) => {
    hand.touch = e.pointerType !== 'mouse';
    if (hand.touch) { hand.x = e.clientX / innerWidth; hand.y = e.clientY / innerHeight; } else at(e);
    if (e.target.closest('button')) return;
    if (!e.target.closest('#paper, #shelf')) hand.down = true;
    poke();
  });
  for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, () => { hand.down = false; });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyM' && !e.repeat) $('sound').click();
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) { if (e.target.tagName !== 'BUTTON') e.preventDefault(); }
    keys.add(e.code);
    if (!e.repeat && (e.code === 'Space' || e.code === 'Enter') && e.target.tagName !== 'BUTTON') { if (!poke() && e.code === 'Enter') $('tools').querySelector('button:last-child')?.click(); }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('contextmenu', (e) => e.preventDefault());
}

// ---- 画面の部品 ----
const show = (id, on = true) => { $(id).classList.toggle('show', on); if (id === 'tools') document.body.classList.toggle('busy', on); };
const hint = (t) => { if (t) $('hint').textContent = t; show('hint', !!t); };
function buttons(list) { // [文字, 値, 見た目] を並べ、押されたものを返す
  const box = $('tools'); box.replaceChildren();
  show('tools', list.length > 0);
  return new Promise((r) => list.forEach(([label, value, cls]) => {
    const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls;
    b.onclick = () => { audio.tick(); r(value); }; box.append(b);
  }));
}
const noButtons = () => { $('tools').replaceChildren(); show('tools', false); };
async function dark(during) {
  $('dark').classList.remove('off'); await sleep(0.5);
  await during?.(); await sleep(0.12);
  $('dark').classList.add('off');
}
async function say(who, text) {
  const box = $('talk'); const p = box.querySelector('p');
  box.querySelector('.face').innerHTML = FACES[who]; box.querySelector('b').textContent = PEOPLE[who];
  p.textContent = ''; box.classList.remove('done'); show('talk');
  let n = 0; let skip = false; tap().then(() => { skip = true; });
  await each((dt) => {
    const was = Math.floor(n); n = skip ? text.length : n + dt * 26;
    const k = Math.min(text.length, Math.floor(n));
    if (k !== was) { p.textContent = text.slice(0, k); if (k % 2 === 0 && !/[。、…\s]/.test(text[k - 1])) audio.blip(who === 'beast' ? 95 : who === 'termite' ? 520 : who === 'agent' ? 210 : 330); }
    return k >= text.length;
  });
  p.textContent = text; box.classList.add('done');
  await tap();
}
const hush = () => show('talk', false);

// ---- 盛りつけと置き方 ----
const HALF = [0.075, 0.035, 0.02];
const X0 = 0.02; const LEAN = 0.62;
const CAM = {
  board: { eye: [0.115, -0.33, 0.29], at: [0.018, 0.002, 0.004], fov: 32, open: 0 },
  plate: { eye: [-0.10, -0.26, 0.215], at: [0.002, -0.002, 0.012], fov: 31, open: 0 },
};
const board = { kind: KIND.board, pos: [0.035, 0.005, -0.015], half: [0.20, 0.10, 0.015] };
const leanZ = (th, a) => 0.02 * Math.cos(a) + th / 2 * Math.sin(a);
function sliceAt(s, x, lean = LEAN, y = 0) {
  return { kind: KIND.food, pos: [x, y, leanZ(s.th, lean)], half: [s.th / 2, 0.035, 0.02], lean, off: [s.off, 0, 0] };
}
function onPlate(slices, dish) {
  view.edge = view.knife = -9;
  const gap = Math.max(0.021, ...slices.map((s) => s.th + 0.0065)); const n = slices.length;
  const list = slices.map((_, i) => sliceAt(slices[n - 1 - i], (i - (n - 1) / 2) * gap + 0.002, LEAN, ((i % 2) - 0.5) * 0.004));
  const wide = Math.max(0.115, (n - 1) / 2 * gap + 0.055);
  list.push({ kind: KIND.plate, pos: [0, 0, -0.006], half: [wide, 0.06, 0.006] });
  if (!['yokan', 'niji'].includes(dish.id)) list.push({ kind: KIND.leaf, pos: [-wide + 0.036, 0.020, 0.010], half: [0.034, 0.023, 0.0004], lean: -0.28, turn: 2.2 });
  if (dish.id !== 'yokan') list.push({ kind: KIND.paste, pos: [wide - 0.02, -0.034, 0.006], half: [0.010, 0.010, 0.0085] });
  return list;
}
const setCam = (c) => { view.cam = { ...c, eye: [...c.eye], at: [...c.at] }; view.lamp = [...LAMP]; };
const rake = (k) => { view.lamp = LAMP.map((v, i) => lerp(v, RAKE[i], k)); };
function glide(sec, to, side = 0) {
  const a = view.cam; const l = [...view.lamp]; const m = LAMP.map((v, i) => lerp(v, RAKE[i], side)); const f = (c) => c.focus ?? Math.hypot(...c.at.map((v, i) => v - c.eye[i]));
  return tween(sec, (k) => { view.lamp = l.map((v, i) => lerp(v, m[i], k)); view.cam = { eye: a.eye.map((v, i) => lerp(v, to.eye[i], k)), at: a.at.map((v, i) => lerp(v, to.at[i], k)), fov: lerp(a.fov, to.fov, k), open: lerp(a.open, to.open, k), focus: lerp(f(a), f(to), k) }; });
}
/** 左端のひと切れに、距離 d まで顔を近づける。 */
function near(d, up = 0.004, side = 0) {
  const s = view.prims[0]; const c = Math.cos(LEAN); const n = Math.sin(LEAN);
  const f = [s.pos[0] - c * s.half[0] + n * up, s.pos[1] + side, s.pos[2] + n * s.half[0] + c * up];
  const dir = [-c * 0.92 - 0.05, -0.40, n * 0.95]; const l = Math.hypot(...dir);
  return { eye: f.map((v, i) => v + dir[i] / l * d), at: f, fov: 31, open: d * 0.011, focus: d };
}
function dress(dish) {
  Object.assign(view.look, { matter: dish.matter, tint: [...dish.tint], seed: dish.seed, whole: [...HALF], burn: 0, wet: 0, wear: 0, coarse: 1, exposure: 1, cut: dish.cut ?? 1 });
  view.clearSpots(); view.glow = [0, 0, 0, 0];
}

// ---- 切る ----
const howto = () => `${hand.touch ? '横になぞって厚さを決め、縦に往復して切る' : '左右で厚さを決め、押したまま上下に往復して切る(スペースでも切れる)'}\nまな板の焼き目は 5 ミリきざみ、「一」が 10 ミリ`;
const DUST = { chalk: 'dust', fluff: 'fluff', steel: 'spark', stone: 'dust', wood: 'chip' };
function worked(dish) { return { left: HALF[0], slices: [], dish }; }
function layBoard(w, k = null, press = 0, sway = 0, slide = 0) {
  view.edge = X0; view.knife = k !== null && !press ? k : -9;
  const len = w.left + HALF[0]; const n = w.slices.length;
  const list = [{ kind: KIND.food, pos: [X0 - len / 2 - slide, 0, 0.02], half: [len / 2, 0.035, 0.02], off: [(w.left - HALF[0]) / 2, 0, 0] }];
  let x = X0 + 0.030;
  for (let i = n - 1; i >= 0; i--) {
    const s = w.slices[i];
    if (s.fall < 1) list.push({ ...sliceAt(s, lerp(X0 - slide + s.th / 2 + 0.0005, x, ease(s.fall)), LEAN * ease(s.fall)) });
    else list.push(sliceAt(s, x, LEAN));
    x += Math.max(0.018, s.th + 0.006);
  }
  list.push(board);
  if (k !== null) {
    const z = lerp(0.047, 0.0006, press) + 0.021;
    list.push({ kind: KIND.blade, pos: [k, 0.022 + sway, z], half: [0.0008, 0.085, 0.021] }, { kind: KIND.handle, pos: [k, -0.108 + sway, z + 0.009], half: [0.0075, 0.046, 0.0095] });
  }
  view.prims = list;
}
async function cutOne(w, stop) { // 1 枚切る。stop() が真になったら null を返す
  const { dish } = w; let k = X0 - 0.014; let press = 0; let phase = 0; let held = 0; let locked = false; let rub = 0; let climb = 0;
  let gone = false;
  await each((dt) => {
    if (stop?.()) { gone = true; return true; }
    const auto = keys.has('Space');
    if (!locked) {
      if (hand.touch) { if (hand.down) k += hand.dx * 0.075; } else if (hand.dx || hand.dy) k = view.toPlane(hand.x, hand.y, 0.04)[0];
      if (keys.has('ArrowLeft')) k -= dt * 0.012;
      if (keys.has('ArrowRight')) k += dt * 0.012;
      k = clamp(k, Math.max(X0 - 0.045, X0 - (w.left + HALF[0]) + 0.004), X0 - 0.0018);
      if (hand.down) { climb += hand.up - Math.abs(hand.dx) * 0.6; held += dt; } else { climb = 0; held = 0; }
      if (auto || climb > 0.012 || (!hand.touch && held > 0.3)) { locked = true; audio.tick(); }
    } else {
      const pull = hand.down ? hand.up : 0; // 行きも帰りも、切れた分に数える
      const work = (pull * 1.5 + (auto ? dt * 0.75 : hand.down ? dt * 0.16 : 0)) / dish.hard;
      press = Math.min(1, press + work);
      phase += pull * 22 + (auto ? dt * 9 : 0);
      const fast = clamp(work / dt * dish.hard * 0.7);
      audio.saw(dish.grit, fast); rub += fast * dt * 60;
      while (rub > 1.2) {
        rub -= 1.2;
        const y = -0.036 + Math.random() * 0.03; const kind = DUST[dish.grit];
        fx.add(kind, [k, y, lerp(0.04, 0.001, press)], kind === 'spark' ? 4 : kind === 'fluff' ? 1 : 2);
      }
    }
    layBoard(w, k, locked ? press : 0, locked ? Math.sin(phase) * 0.02 : 0);
    return press >= 1;
  });
  audio.quiet();
  if (gone) return null;
  const th = X0 - k; const s = { th, off: w.left - th / 2, fall: 0 };
  w.left -= th; w.slices.push(s);
  audio.thunk();
  tween(0.42, (q) => { s.fall = q; }).then(() => { s.fall = 1; });
  await tween(0.55, (q) => layBoard(w, k - 0.004 * q, 1 - q, 0, th * (1 - ease(clamp(q * 1.6 - 0.6)))));
  return th;
}
const grade = (e) => (e < 0.07 ? 'ぴったり' : e < 0.16 ? 'おしい' : null);
function tag(th, mm) {
  const [x, y] = view.toScreen([X0 + 0.03, 0, 0.055]); const box = $('mm');
  const e = mm ? Math.abs(th * 1000 - mm) / mm : 0;
  box.innerHTML = `${(th * 1000).toFixed(1)} ミリ<small></small>`;
  box.querySelector('small').textContent = mm ? grade(e) ?? (th * 1000 > mm ? '厚い' : '薄い') : '';
  box.style.left = `${clamp(x, 0.12, 0.88) * 100}%`; box.style.top = `${clamp(y, 0.2, 0.9) * 100}%`;
  box.classList.remove('show'); void box.offsetWidth; box.classList.add('show');
  if (mm && e < 0.07) audio.bell();
}

// ---- 仕上げ ----
const spotOf = (p, x, y, z) => { const c = Math.cos(p.lean); const s = Math.sin(p.lean); return [p.pos[0] + x * c + z * s, p.pos[1] + y]; };
const foods = () => view.prims.filter((p) => p.kind === KIND.food);
function seared() { // 皮目の焼け具合を、点で調べる
  const out = [];
  for (const p of foods()) for (let i = -3; i <= 3; i++) for (const q of [-0.6, 0, 0.6]) out.push(Math.min(1, view.sample(view.burnt, ...spotOf(p, q * p.half[0], i * 0.0095, 0.019)) * 1.3));
  return out;
}
function soaked() {
  const out = [];
  for (const p of foods()) for (let i = -3; i <= 3; i++) for (const z of [-0.012, 0.002, 0.016]) out.push(view.sample(view.soaked, ...spotOf(p, -p.half[0], i * 0.0095, z)));
  return out;
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
function gauge(name, cls, lo, hi) {
  $('gauge').className = `show ${cls}`; $('gauge').querySelector('span').textContent = name;
  const z = $('gauge').querySelector('.zone'); z.style.left = `${lo * 100}%`; z.style.width = `${(hi - lo) * 100}%`;
}
const needle = (v) => { $('gauge').querySelector('.now').style.left = `${clamp(v) * 100}%`; };
const FLAME = 0.62; // 目盛りの右端にあたる焦げ具合
function useTorch(slow = 1) {
  let last = null;
  tick = (dt) => {
    const p = aim(0.040); const on = hand.down || keys.has('Space');
    if (on) {
      const n = last ? Math.max(1, Math.ceil(Math.hypot(p[0] - last[0], p[1] - last[1]) / 0.006)) : 1;
      for (let i = 1; i <= n; i++) view.dab(view.burnt, last ? lerp(last[0], p[0], i / n) : p[0], last ? lerp(last[1], p[1], i / n) : p[1], 0.0125, dt * 0.42 * slow / n);
      if (Math.random() < dt * 14) fx.add('smoke', [p[0], p[1], 0.045]);
    }
    last = p;
    view.glow = on ? [p[0], p[1], 0.055, 1 + 0.15 * Math.sin(clock * 37)] : [0, 0, 0, 0];
    audio.torch(on);
    fx.tools = [{ kind: 'torch', p, on }];
    needle(mean(seared()) / FLAME);
  };
}
function useBrush() {
  let last = null; let tilt = 0;
  tick = (dt) => {
    const p = aim(0.034); const on = hand.down || keys.has('Space');
    const far = last ? Math.hypot(p[0] - last[0], p[1] - last[1]) : 0;
    if (on) {
      const n = Math.max(1, Math.ceil(far / 0.005));
      for (let i = 1; i <= n; i++) view.dab(view.soaked, last ? lerp(last[0], p[0], i / n) : p[0], last ? lerp(last[1], p[1], i / n) : p[1], 0.0085, (dt * 1.6 + far * 9) / n);
    }
    tilt = lerp(tilt, clamp((last ? p[1] - last[1] : 0) * 60, -0.4, 0.4), 0.2);
    audio.brush(on ? clamp(far / dt * 6) : 0);
    last = p;
    fx.tools = [{ kind: 'brush', p, tilt }];
    needle(soaked().filter((v) => v > 0.45).length / soaked().length);
  };
}
const pen = [0, 0];
function aim(z) { // 道具の先。矢印キーでも動かせる
  const dx = keys.has('ArrowRight') - keys.has('ArrowLeft'); const dy = keys.has('ArrowUp') - keys.has('ArrowDown');
  if (dx || dy) { pen[0] += dx * 0.0014; pen[1] += dy * 0.0014; } else if (hand.dx || hand.dy || hand.down) { const p = view.toPlane(hand.x, hand.y - (hand.touch ? 0.06 : 0), z); pen[0] = p[0]; pen[1] = p[1]; }
  pen[0] = clamp(pen[0], -0.11, 0.11); pen[1] = clamp(pen[1], -0.07, 0.07);
  return [pen[0], pen[1], z];
}
function putDown() { tick = null; fx.tools = []; view.glow = [0, 0, 0, 0]; audio.quiet(); $('gauge').className = ''; }
async function finish(f, dish) {
  if (f.tool === 'torch') {
    hint(`押しているあいだ、炎が出る。${f.aim}`);
    gauge(f.name, dish.matter === 'steel' ? 'steel' : '', f.lo / FLAME, f.hi / FLAME);
    useTorch(f.slow);
  } else {
    hint(`押しながらなぞって、水を塗る。${f.aim}`);
    gauge(f.name, 'water', 0.88, 1);
    useBrush();
  }
  await buttons([['仕上がり', 1]]);
  const v = f.tool === 'torch' ? seared() : soaked();
  putDown(); noButtons(); hint();
  if (f.tool === 'brush') { const k = v.filter((x) => x > 0.45).length / v.length; return { name: f.name, text: `塗れたところ ${Math.round(k * 100)}%`, k: clamp((k - 0.2) / 0.7) }; }
  const k = mean(v.map((x) => (x < f.lo ? x / f.lo : x > f.hi ? clamp(1 - (x - f.hi) / (f.hi * 0.9)) : 1)));
  const m = mean(v);
  return { name: f.name, text: m < f.lo * 0.7 ? 'まだ、冷たい' : m > f.hi * 1.25 ? '焦げている' : k > 0.72 ? '見事な火入れ' : '焼きムラがある', k: clamp((k - 0.15) / 0.7) };
}

// ---- 年月 ----
const OLD = [[1.0, 0.92, 0.80], [0.62, 0.48, 0.36], [0.34, 0.27, 0.22]];
function setAge(y) {
  const k = clamp(y / 90); const [a, b] = k < 0.4 ? [OLD[0], OLD[1]] : [OLD[1], OLD[2]]; const q = k < 0.4 ? k / 0.4 : (k - 0.4) / 0.6;
  view.look.tint = a.map((v, i) => lerp(v, b[i], q)); view.look.wear = clamp(y / 60);
}
async function ripen(target) {
  let y = 0; const box = $('years'); const n = box.querySelector('b'); const line = box.querySelector('p');
  const set = () => { n.textContent = Math.floor(y); line.textContent = YEARS.findLast((q) => q[0] <= y)[1]; setAge(y); };
  set(); show('years');
  $('tools').replaceChildren(); show('tools');
  const hold = document.createElement('button'); hold.textContent = '寝かせる(押しつづける)';
  const out = document.createElement('button'); out.textContent = '蔵から出す'; out.className = 'sub';
  let on = false; let done = false; let was = 0;
  hold.onpointerdown = (e) => { on = true; hold.setPointerCapture?.(e.pointerId); }; hold.onpointerup = hold.onpointercancel = () => { on = false; };
  hold.onkeydown = (e) => { if (e.code === 'Space' || e.code === 'Enter') on = true; }; hold.onkeyup = () => { on = false; };
  out.onclick = () => { done = true; };
  $('tools').append(hold, out);
  await each((dt) => {
    const go = on || (keys.has('Space') && document.activeElement !== hold);
    if (go && y < 99) { y = Math.min(99, y + dt * 5.2); set(); if (Math.floor(y) !== was) { was = Math.floor(y); audio.tick(); } }
    // 昼と夜が、めまぐるしく過ぎる
    view.look.exposure = lerp(view.look.exposure, go ? 0.92 + 0.42 * Math.sin(clock * 9) : 1, 0.25);
    return done;
  });
  view.look.exposure = 1; noButtons(); show('years', false);
  return target ? { name: '熟成', text: `${Math.floor(y)} 年(注文 ${target} 年)`, k: clamp(1.12 - Math.abs(Math.floor(y) - target) / 14) } : y;
}

// ---- ひと皿 ----
const starText = (n) => (n ? `F${'☆'.repeat(n)}` : '規格外');
function judge(dish, cuts, extra) {
  const off = cuts.map((t) => Math.abs(t * 1000 - dish.mm) / dish.mm);
  const avg = mean(cuts) * 1000; const spread = (Math.max(...cuts) - Math.min(...cuts)) * 1000;
  const rows = [
    { name: '厚み', text: `平均 ${avg.toFixed(1)} ミリ(注文 ${dish.mm})`, k: mean(off.map((e) => clamp(1 - (e - 0.05) / 0.45))) },
    { name: 'そろい', text: `差 ${spread.toFixed(1)} ミリ`, k: clamp(1 - (spread / dish.mm - 0.08) / 0.7) },
    ...extra,
  ];
  const k = mean(rows.map((r) => r.k));
  return { rows, k, stars: k >= 0.84 ? 4 : k >= 0.62 ? 3 : k >= 0.36 ? 2 : 0 };
}
const mark = (k) => (k >= 0.84 ? '◎' : k >= 0.55 ? '○' : k >= 0.25 ? '△' : '✕');
async function admire(dish, talk = true) { // お客さんが、どんどん顔を近づける
  show('slip', false);
  const far = $('far'); const at = () => { const d = view.cam.focus ?? 0.3; far.innerHTML = `お客さんの顔まで <b>${(d * 100).toFixed(1)}</b> センチ`; };
  show('far'); const steps = dish.close ?? [0.17, 0.085, 0.040];
  for (let i = 0; i < 3; i++) {
    hush();
    const task = glide(i ? 1.1 : 1.5, near(steps[i], lerp(0, dish.up, (i + 1) / 3)), [0.35, 0.8, 1][i]);
    const watch = each(() => { at(); return view.cam.focus <= steps[i] + 1e-5; });
    await task; await watch;
    audio.focus();
    await tween(0.7, (k) => { view.look.coarse = lerp(14, 1, Math.sqrt(k)); });
    if (talk) await say(dish.who, dish.see[i]);
  }
  if (talk) await say('master', dish.near ?? NEAR);
  hush(); show('far', false);
}
async function eat(dish) {
  const b = $('bite'); b.textContent = dish.bite; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  audio.crunch(dish.crunch);
  await sleep(0.3);
  view.prims = view.prims.slice(1); setCam(CAM.plate); // ひと切れ、減っている
  await sleep(1.05);
}
async function serve(dish, i) {
  await dark(async () => {
    await prep(dish.matter);
    dress(dish); view.table = -0.03; setCam(CAM.board); layBoard(worked(dish)); audio.kakon();
  });
  for (const line of dish.order) await say(dish.who, line);
  hush();
  const s = $('slip'); s.querySelector('b').textContent = dish.part; s.querySelector('strong').textContent = dish.name; s.querySelector('span').textContent = dish.note; show('slip');
  const extra = [];
  const w = worked(dish);
  if (dish.before) { hint(dish.before.aim); extra.push(await ripen(dish.before.years)); hint(); }
  hint(howto());
  const cuts = [];
  for (let n = 0; n < dish.n; n++) { cuts.push(await cutOne(w)); tag(cuts.at(-1), dish.mm); if (n === 0 && i === 0) hint('その調子。注文の厚さに、そろえていく'); }
  hint(); await sleep(0.9);
  await dark(async () => { view.table = -0.012; view.prims = onPlate(w.slices, dish); setCam(CAM.plate); audio.kakon(); });
  for (const f of dish.finish ?? []) extra.push(await finish(f, dish));
  await sleep(0.5);
  await admire(dish);
  await eat(dish);
  const r = judge(dish, cuts, extra);
  const word = r.stars === 4 ? dish.good : r.stars >= 2 ? dish.ok : dish.bad;
  await sheet(`<h2><small></small><span></span></h2><table>${r.rows.map(() => '<tr><td></td><td></td><td></td></tr>').join('')}</table><div class="stars">${starText(r.stars)}</div><div class="quote">${FACES[dish.who]}<span></span></div>`, (el) => {
    el.querySelector('small').textContent = dish.part; el.querySelector('h2 span').textContent = dish.name; el.querySelector('.quote span').textContent = word;
    r.rows.forEach((q, j) => { const c = el.querySelectorAll('tr')[j].children; c[0].textContent = q.name; c[1].textContent = q.text; c[2].textContent = mark(q.k); });
    sleep(0.56).then(() => audio.stamp());
  }, [[i === COURSE.length - 1 ? '……？' : `次のお客さんへ(あと ${COURSE.length - 1 - i} 品)`, 1]]);
  if (dish.after && r.stars === 4) { await say('master', dish.after); hush(); }
  return r.stars;
}
function sheet(html, fill, acts, cls = '') {
  const p = $('paper'); p.innerHTML = `<div class="sheet ${cls}">${html}<div class="acts"></div></div>`; const el = p.firstElementChild; fill?.(el); show('paper'); p.scrollTop = 0;
  return new Promise((r) => acts.forEach(([label, v], i) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { audio.tick(); show('paper', false); r(v); }; el.querySelector('.acts').append(b); if (!i) b.focus({ preventScroll: true }); }));
}
async function course() {
  const stars = [];
  for (let i = 0; i < COURSE.length; i++) {
    if (COURSE[i + 1]) view.ready(COURSE[i].matter).then(() => view.ready(COURSE[i + 1].matter)).catch(broken);
    stars.push(await serve(COURSE[i], i));
  }
  await say('agent', '……ごちそうさま。'); await say('agent', '申し遅れました。わたくし、格付けの調査員です。'); await say('master', '(……知ってた)'); hush();
  const sum = stars.reduce((a, b) => a + b, 0); const best = Math.max(sum, Number(store.get('best') ?? 0)); store.set('best', best);
  const [, rank, note] = RANKS.find((r) => sum >= r[0]); const all = Math.round(sum / COURSE.length);
  const shop = all >= 2 ? all : 0;
  audio.bell();
  const again = await sheet(`<h2><small>認定証</small>割烹 建材 殿</h2><div class="stars">${starText(shop)}</div><div class="rank"></div><p class="note"></p><ol>${COURSE.map(() => '<li><span></span><b></b></li>').join('')}</ol><p class="a"></p><p class="b"></p>`, (el) => {
    el.querySelector('.rank').textContent = rank; el.querySelector('.note').textContent = note;
    COURSE.forEach((d, i) => { const li = el.querySelectorAll('li')[i]; li.children[0].textContent = d.name; li.children[1].textContent = starText(stars[i]); });
    el.querySelector('.a').textContent = AWARD[0]; el.querySelector('.b').textContent = AWARD[1];
    sleep(0.56).then(() => audio.stamp());
  }, [['のれんをしまう', 0], ['もう一度、店を開ける', 1]], 'award');
  return again;
}

// ---- まかない ----
async function pantry() {
  for (;;) {
    const box = $('shelf'); box.innerHTML = '<h2>まかない</h2>';
    const pick = await new Promise((r) => {
      for (const d of PANTRY) { const b = document.createElement('button'); b.textContent = d.name; b.onclick = () => r(d); box.append(b); }
      const b = document.createElement('button'); b.textContent = '店じまい'; b.className = 'sub'; b.onclick = () => r(null); box.append(b);
      show('shelf');
    });
    audio.tick(); show('shelf', false);
    if (!pick) return;
    if (await freely(pick)) return;
  }
}
async function freely(dish) {
  await dark(async () => { hint(view.ready(dish.matter).done ? '' : '仕込み中……'); await prep(dish.matter); hint(); dress(dish); view.table = -0.03; setCam(CAM.board); layBoard(worked(dish)); audio.kakon(); });
  const w = worked(dish); let plate = false;
  hint(howto());
  while (w.slices.length < 6 && !plate && w.left > -0.045) {
    if (w.slices.length) buttons([['盛りつける', 1]]).then(() => { plate = true; });
    const th = await cutOne(w, () => plate); if (th) tag(th);
  }
  noButtons(); hint(); await sleep(0.5);
  await dark(async () => { view.table = -0.012; view.prims = onPlate(w.slices, dish); setCam(CAM.plate); audio.kakon(); });
  let tool = 'look'; let d = 0.33; let age = 0;
  for (;;) {
    putDown(); show('far', tool === 'look');
    if (tool === 'torch') { hint('押しているあいだ、炎が出る'); await glide(0.4, { ...CAM.plate, focus: 0.33 }); d = 0.33; useTorch(); }
    if (tool === 'brush') { hint('押しながらなぞって、水を塗る'); await glide(0.4, { ...CAM.plate, focus: 0.33 }); d = 0.33; useBrush(); }
    if (tool === 'look') {
      hint(hand.touch ? '縦になぞると、顔が近づく' : 'ホイールか、上下にドラッグで、顔が近づく');
      let side = 0; let up = 0.004;
      tick = (dt) => {
        if (hand.down) { d *= Math.exp(-hand.dy * -3.2); side = clamp(side - hand.dx * d * 0.7, -0.03, 0.03); }
        if (keys.has('ArrowUp')) d *= Math.exp(-dt); if (keys.has('ArrowDown')) d *= Math.exp(dt);
        d = clamp(d * Math.exp(wheel * 0.0012), 0.024, 0.36); wheel = 0;
        const t = near(d, up, side); const k = 1 - Math.exp(-dt * 9); const far = clamp((d - 0.2) / 0.16); const c = view.cam; // 引くと、皿の全体が見える
        const go = (a, b) => (Math.abs(a - b) < 2e-5 ? b : lerp(a, b, k));
        view.cam = { eye: c.eye.map((v, i) => go(v, lerp(t.eye[i], CAM.plate.eye[i], far))), at: c.at.map((v, i) => go(v, lerp(t.at[i], CAM.plate.at[i], far))), fov: 31, open: go(c.open, t.open * (1 - far)), focus: go(c.focus ?? 0.33, d) };
        rake(Math.round((1 - clamp((d - 0.04) / 0.2)) * 50) / 50);
        $('far').innerHTML = `顔まで <b>${(d * 100).toFixed(1)}</b> センチ${d < 0.03 ? '　近いです' : ''}`;
      };
    }
    if (tool === 'age') { hint('押しているあいだ、年月が過ぎる'); age = clamp(age + 10, 0, 90); const from = age - 10; await tween(1.2, (k) => { const y = lerp(from, age, k); if (dish.matter === 'floorboard') setAge(y); else view.look.wear = clamp(y / 60); }); hint(`${age} 年もの`); tool = 'look'; await sleep(0.5); continue; }
    const pick = await buttons([['寄る', 'look', tool === 'look' ? 'on' : 'sub'], ['炙る', 'torch', tool === 'torch' ? 'on' : 'sub'], ['塗る', 'brush', tool === 'brush' ? 'on' : 'sub'], ['十年寝かせる', 'age', 'sub'], ['食べる', 'eat']]);
    if (pick !== 'eat') { tool = pick; continue; }
    putDown(); noButtons(); hint(); show('far', false);
    await eat(dish);
    const next = await buttons(foods().length ? [['ほかの材料', 'shelf', 'sub'], ['もうひと口', 'more']] : [['ほかの材料', 'shelf']]);
    noButtons();
    if (next === 'shelf') return false;
    tool = 'look'; d = 0.33;
  }
}
let wheel = 0;

// ---- 途中で帰る ----
let leave = null; // 遊んでいるあいだだけ入っている
/** 進行を丸ごと手放して、店を片づける。待ちごとは tasks と taps と prep だけなので、ここで捨てれば先へは進まない。 */
function sweep() {
  run++; tasks = []; taps = []; wheel = 0; hand.down = false; keys.clear();
  putDown(); noButtons(); hush(); hint();
  for (const id of ['slip', 'far', 'years', 'bite', 'mm', 'paper', 'shelf', 'quit']) show(id, false);
  Object.assign(view.look, { exposure: 1, coarse: 1 });
}
function quitButton(ask) { // おまかせの途中は、押しまちがいで全部消えないように、もう一度だけ聞く
  const b = $('quit'); let timer = 0;
  const calm = () => { clearTimeout(timer); b.classList.remove('sure'); b.textContent = 'タイトルへ'; };
  calm(); show('quit');
  b.onclick = () => {
    audio.tick();
    if (ask && !b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'もう一度押すと、戻る'; timer = setTimeout(calm, 3500); return; }
    calm(); leave?.();
  };
}

// ---- はじまり ----
function broken(e) {
  console.error(e);
  const s = $('sorry'); s.hidden = false; $('dark').classList.add('off');
  s.querySelector('p').textContent = e instanceof NoGPU ? 'このブラウザでは、のれんを出せませんでした。新しい Chrome か Edge でお越しください(WebGPU という仕組みを使っています)。' : '厨房で、なにかが壊れました。読み込みなおすと、直ることがあります。';
  s.querySelector('small').textContent = String(e.message ?? e).slice(0, 200);
}
async function title() {
  playing = false; show('title'); hint();
  const best = Number(store.get('best') ?? 0);
  $('best').textContent = best ? `これまでの最高: ${RANKS.find((r) => best >= r[0])[1]}` : '';
  const dish = COURSE[1]; dress(dish);
  view.table = -0.012; view.prims = onPlate([0.015, 0.015, 0.015, 0.015].map((th, i) => ({ th, off: 0.0675 - i * 0.0155 })), dish);
  for (let i = -3; i <= 3; i++) view.dab(view.burnt, 0.012 + i * 0.013, 0.004 * Math.sin(i * 2), 0.012, 0.22);
  setCam({ ...CAM.plate, eye: [-0.085, -0.25, 0.17], at: [0.006, 0, 0.004] });
  $('dark').classList.add('off');
  return new Promise((r) => { $('go').onclick = () => r(course); $('free').onclick = () => r(pantry); });
}
async function main() {
  listen();
  addEventListener('wheel', (e) => { wheel += e.deltaY * (e.deltaMode ? 30 : 1); }, { passive: true });
  for (const id of ['sound', 'quit']) $(id).addEventListener('click', (e) => { if (e.detail) $(id).blur(); }); // 残ると、スペースキーで切るつもりが、もう一度押してしまう
  const muted = store.get('mute') === '1'; $('sound').classList.toggle('off', muted);
  $('sound').onclick = () => { const m = !$('sound').classList.contains('off'); $('sound').classList.toggle('off', m); store.set('mute', m ? '1' : '0'); audio.mute(m); };
  try {
    view = await View.open($('stage')); view.onlost = (m) => broken(new Error(m));
    fx = new Fx($('fx'), view);
    if (new URLSearchParams(location.search).has('test')) window.T = { step, view, fx, hand, keys, poke, taps: () => taps.length, get clock() { return clock; }, manual: false };
    let last = performance.now();
    requestAnimationFrame(function frame(now) { requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!window.T?.manual) step(dt, now); });
    view.ready('batt').then(() => { $('wait').hidden = true; $('menu').hidden = false; view.ready('drywall').catch(broken); }).catch(broken);
    for (let again = null; ;) {
      const go = again ?? await title();
      audio.open($('sound').classList.contains('off')); playing = true;
      show('title', false); again = null;
      quitButton(go === course);
      const out = await Promise.race([go(), new Promise((r) => { leave = () => { sweep(); r(0); }; })]);
      leave = null; show('quit', false);
      if (out) again = course;
      await dark();
    }
  } catch (e) { broken(e); }
}
main();
