// 画面の文字。スポーツ中継の顔つきで、控えめに
const $ = (id) => document.getElementById(id);
export const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m ? `${m}:${s.toFixed(2).padStart(5, '0')}` : s.toFixed(2); };
export class UI {
  constructor(n) { this.n = n; const r = $('mk'); r.innerHTML = ''; this.dots = []; for (let i = 0; i < n; i++) { const e = document.createElement('i'); r.appendChild(e); this.dots.push(e); } this.last = {}; }
  // コースごとの文字
  course(id, T, fin) {
    this.alt = T.alt; this.fin = fin; this.words = T.words; this.last = {}; for (const b of document.querySelectorAll('[data-course]')) b.setAttribute('aria-pressed', b.dataset.course === id); document.body.dataset.course = id;
    document.querySelector('.tl b').textContent = T.run; document.querySelector('#title .lead').textContent = T.lead; $('goalword').textContent = T.goal; $('rule').innerHTML = T.rule; $('gateword').textContent = T.gate;
  }
  loading(t) { document.querySelector('#load span').textContent = t; }
  mode(m) { document.body.dataset.mode = m; }
  put(id, v) { if (this.last[id] !== v) { this.last[id] = v; $(id).textContent = v; } }
  hud(sim) {
    const D = (a) => (sim.air && Math.abs(a) > 0.7 ? Math.round(Math.abs(a) * 57.296 / 10) * 10 : 0), deg = D(sim.spin), fl = sim.flipDir ? D(sim.flip) : 0; this.put('deg', fl ? `縦 ${fl}°${deg ? `　横 ${deg}°` : ''}` : deg ? deg + '°' : ''); $('deg').classList.toggle('on', deg + fl > 0); if (deg + fl) $('deg').classList.toggle('v', fl > 0);
    this.put('time', fmt(sim.t)); this.put('spd', String(Math.round(sim.speed * 3.6))); this.put('alt', String(Math.max(0, Math.round(this.alt + sim.p[1]))));
    const l = sim.state === 'run' || sim.state === 'ready' ? sim.mikans.left : sim.left; this.put('left', String(l));
    if (this.last.l !== l) { this.last.l = l; this.dots.forEach((e, i) => e.classList.toggle('off', i >= l)); if (sim.state === 'run') { const c = document.querySelector('.cnt'); c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit'); } }
    const p = Math.max(0, Math.min(1, -sim.p[2] / this.fin)); $('bar').style.transform = `scaleY(${p.toFixed(3)})`;
  }
  split(e) { $('split').innerHTML = `<b>中間計時 ${e.n}</b><span>${fmt(e.t)}</span><em>${Math.round(e.v * 3.6)} km/h　みかん ${e.left}</em>`; this.flash('split', 2600); }
  flash(id, ms) { const e = $(id); e.classList.add('on'); (this.T = this.T || {})[id] = ms / 1000; }
  tick(dt) { for (const k in this.T) if ((this.T[k] -= dt) <= 0) { $(k).classList.remove('on'); delete this.T[k]; } }
  // 大まじめな実況の文字。上の中央
  call(big, small, cls = '') { const e = $('call'); e.className = cls; e.innerHTML = `<b>${big}</b>${small ? `<span>${small}</span>` : ''}`; void e.offsetWidth; this.flash('call', cls === 'mini' ? 900 : 2100); }
  // おじさんのつぶやき（字幕）
  sub(t, ms = 2400) { $('sub').textContent = t; this.flash('sub', ms); }
  hint(h) { if (this.last.h === h) return; this.last.h = h; const e = $('hint'); if (h) e.innerHTML = h; e.classList.toggle('on', !!h); }
  // 落ちた所に出す「−1」。世界の位置を追う
  lost(n, left, at) { const e = document.createElement('div'); e.className = 'lost'; e.innerHTML = `<b>−${n}</b><span>${left ? `残り ${left}` : 'かごは空'}</span>`; $('losts').appendChild(e); this.L = this.L || []; const o = { e, at, t: 0, n, set: (k, l) => { o.n = k; e.firstChild.textContent = '−' + k; e.lastChild.textContent = l ? `残り ${l}` : 'かごは空'; } }; this.L.push(o); return o; }
  track(dt, proj) { for (const o of this.L || []) { o.t += dt; const [x, y] = proj(o.at); const p = Math.min(1, o.t / 0.16), out = Math.max(0, (o.t - 1.25) / 0.4); o.e.style.transform = `translate(${x.toFixed(1)}px,${(y - 34 - 14 * p).toFixed(1)}px) translate(-50%,-100%) scale(${(1.35 - 0.35 * p).toFixed(3)})`; o.e.style.opacity = Math.max(0, p * (1 - out)).toFixed(2); if (out >= 1) { o.e.remove(); o.dead = true; } } if (this.L) this.L = this.L.filter((o) => !o.dead); }
  clear() { for (const o of this.L || []) o.e.remove(); this.L = []; this.hint(''); for (const k of ['call', 'sub', 'split']) $(k).classList.remove('on'); }
  foxes(n, tot, next) { $('r-fox').textContent = n; $('r-next').textContent = n < tot ? '' : next > 0 ? `あと ${next.toLocaleString('ja-JP')} 点で、もう1匹` : '満員です'; }
  level(l) { for (const b of document.querySelectorAll('[data-level]')) b.setAttribute('aria-pressed', b.dataset.level === l); }
  count(n) { this.put('count', n > 0 ? String(n) : ''); $('count').classList.toggle('on', n > 0); }
  result(r, best, isBest) {
    $('r-time').textContent = fmt(r.time); $('r-left').innerHTML = `${r.left}<small> / ${this.n}</small>`; $('r-vmax').innerHTML = `${Math.round(r.vmax * 3.6)}<small> km/h</small>`; $('r-gate').innerHTML = `${r.gates}<small> / ${r.nGates}</small>`; const fl = r.tricks.reduce((a, t) => a + (t.m || 0), 0); $('r-trick').innerHTML = r.tricks.length ? `${r.tricks.length}<small> 回${fl ? `・宙返り${fl}` : r.tricks.some((t) => t.n > 1) ? `・最高${Math.max(...r.tricks.map((t) => t.n)) * 360}` : ''}</small>` : '0<small> 回</small>'; $('r-score').textContent = r.score.toLocaleString('ja-JP');
    $('r-word').innerHTML = this.words.find(([k]) => r.left >= k)[1].replace('。', () => '。<br>'); $('r-best').textContent = isBest ? '自己最高' : `自己最高 ${best.toLocaleString('ja-JP')}`; $('r-best').classList.toggle('new', isBest);
  }
}
