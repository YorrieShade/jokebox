// 自動操作（Node だけで動く。描画なし）
export const BOTS = {
  careful(s, m) { // 旗門の線を追い、ジャンプとこぶの前で踏んばる
    const d = -s.p[2], look = 7 + s.speed * 0.55, tx = s.c.line(d + look, m && m.lane), a = Math.atan2(tx - s.p[0], look) - s.psi;
    s.input.steer = Math.max(-1, Math.min(1, a * 2.6));
    s.input.tuck = false;
    const near = (x, b, f) => d > x - b && d < x + f;
    const Z = s.c.brakeAt; // 街はコースの側に、踏んばる場所の表がある
    s.input.brake = Z ? s.air || Z.some(([a, b]) => d > a && d < b) || s.speed > 22 || (Math.abs(a) > 0.3 && s.speed > 16) : near(262, 6, 0) || near(672, 6, 0) || s.air || near(0, 0, 0) || (d > 440 && d < 500 && s.speed > 17) || (s.speed > 25 && d < 780);
  },
  racer(s, m) { BOTS.careful(s, m); s.input.brake = s.air; s.input.tuck = Math.abs(s.input.steer) < 0.35 && !s.air; },
  plain(s, m) { BOTS.careful(s, m); s.input.brake = false; },
  rough(s, m) { m.t = (m.t || 0) - 1 / 120; if (m.t < 0) { m.t = 0.25 + m.R() * 0.9; m.s = m.R() < 0.5 ? -1 : 1; } s.input.steer = m.s; s.input.tuck = true; s.input.brake = false; },
  none(s) { s.input.steer = 0; s.input.tuck = false; s.input.brake = false; },
  tuckOnly(s) { s.input.steer = 0; s.input.tuck = true; s.input.brake = false; },
  left(s) { s.input.steer = -1; s.input.tuck = false; s.input.brake = false; },
  right(s) { s.input.steer = 1; s.input.tuck = false; s.input.brake = false; },
  brakeOnly(s) { s.input.steer = 0; s.input.tuck = false; s.input.brake = true; },
  human(s, m) { // 反応の遅れと、押す・離すだけの操作（キーボードの人に近い）
    m.k = (m.k || 0) + 1; m.nx = m.nx || 10; if (m.k >= m.nx) { m.nx = m.k + 10 + m.R() * 16 | 0; const h = { input: {}, p: s.p, psi: s.psi, speed: s.speed, c: s.c, air: s.air }; BOTS.careful(h, m); h.input.steer += (m.R() - 0.5) * 0.35; if (m.R() < 0.12) h.input.brake = false; m.q = m.q || []; m.q.push(h.input); if (m.q.length > 2) m.q.shift(); }
    const q = m.q && m.q[0]; if (!q) return; s.input.steer = Math.abs(q.steer) > 0.28 ? Math.sign(q.steer) : 0; s.input.brake = q.brake; s.input.tuck = false;
  },
};
// 下手な人: 反応が遅い・押しすぎる・踏んばりを忘れる・ときどき逆に押す。空中では適当に押す
BOTS.novice = function novice(s, m) {
  m.k = (m.k || 0) + 1; m.nx = m.nx || 40;
  if (m.k >= m.nx) { const d = -s.p[2], look = 6 + s.speed * 0.5, a = Math.atan2(s.c.line(d + look, m.lane) - s.p[0], look) - s.psi + (m.R() - 0.5) * 0.34; m.nx = m.k + 26 + m.R() * 40 | 0;
    m.q = m.q || []; m.q.push(Math.abs(a) > 0.10 ? (m.R() < 0.06 ? -1 : 1) * Math.sign(a) : 0); if (m.q.length > 2) m.q.shift(); m.b = m.R() < 0.06; }
  if (s.air) { if (!m.a) { m.a = 1; m.sp = m.R() < 0.5 ? (m.R() < 0.5 ? -1 : 1) : 0; m.at = m.R() * 0.5; m.al = 0.2 + m.R() * 1.4; } } else m.a = 0;
  s.input.tuck = false; s.input.brake = !!m.b; s.input.steer = s.air ? (s.airT > m.at && s.airT < m.at + m.al ? m.sp : 0) : m.q ? m.q[0] : 0;
};
// 街の小路（近道）をねらう
BOTS.alley = function alley(s, m) { const d = -s.p[2]; m.lane = d > 440 && d < 572 ? 1 : 0; BOTS.careful(s, m); };
BOTS.spinner = function spinner(s, m) { BOTS.careful(s, m); s.input.tuck = false; if (s.air) { s.input.brake = false; s.input.steer = s.airT < (m.hold ?? 1.0) ? 1 : 0; } };
// 縦回転。押す長さ（hold）で回数が変わる。dir: 1 = 前、-1 = 後ろ。turn: ひねりも同時に
BOTS.flipper = function flipper(s, m) { BOTS.careful(s, m); s.input.tuck = false; s.input.flip = 0; if (s.air) { s.input.brake = false; s.input.steer = m.turn && s.airT < 0.9 ? 1 : 0; s.input.flip = s.airT < (m.hold ?? 0.3) ? m.dir ?? 1 : 0; } };
BOTS.backflip = function backflip(s, m) { m.dir = -1; BOTS.flipper(s, m); };
