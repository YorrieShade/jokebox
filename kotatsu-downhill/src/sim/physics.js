// こたつの滑り。1/120 秒の一定の刻みで進める。three.js には依存しない（Node だけで検査できる）
import { clamp, damp, lerp, smooth } from '../noise.js';
import { Mikans, N as MIKAN_N, MR, turn } from './mikan.js';

export const DT = 1 / 120;
export const TABLE_Y = 0.525, TABLE_Z = -0.12;    // こたつ座標での天板の位置
const G = 9.81;
const BODY = [[0.72, 0.62], [-0.35, 0.80]];       // 当たり判定の円 [前への距離, 半径]
export const PIVOT = 0.72;                        // 縦回転の中心の高さ。天板より上なので、遠心力がみかんを天板へ押しつける
const HULL = [[0, 1.16], [0, -1.06], [0.29, -1.34], [0.56, -0.60], [0.62, 0.34], [1.18, 0.30], [1.02, 0.86], [0.55, 1.10]]; // 横から見た外形 [高さ, 後ろ]。逆さで着いても地面にもぐらないように

// 難しさ。normal = 標準（アクションが苦手でも気持ちよく滑れる）、hard = 本気
export const LEVELS = {
  normal: { turn: [1.55, 0.86, 4, 21], relax: 1.9, rel: [0.42, 0.85], steerIn: 7.5, steerOut: 12, avoid: 1.15, grip: 9.5, lateral: 0.34, vertical: 0.62, solid: 0.62, body: 0.86, soft: 1, bump: 0.30, drag: 0.0037, lift: 1.5, gAir: 8.3, airBrace: 0.62, auto: 0.9, spin: 6.6, hold: true, okErr: 1.25, snap: 1.5, spill: 0.50, flip: [5.0, 8.2], flipErr: 1.0, flipBrace: 0.92, fallBrace: 0.25 },
  hard: { turn: [1.7, 0.95, 4, 21], relax: 1, rel: [0.6, 1.1], steerIn: 6.5, steerOut: 9, avoid: 0, grip: 11.5, lateral: 0.62, vertical: 0.8, solid: 1, body: 1, soft: 0, bump: 1, drag: 0.0033, lift: 0.5, gAir: 9.81, airBrace: 0, auto: 0, spin: 6.2, hold: false, okErr: 0.85, snap: 0.8, spill: 1, flip: [6.3, 6.3], flipErr: 0.7, flipBrace: 0.4, fallBrace: 0 },
};
const TAU = Math.PI * 2, wrap = (a) => a - TAU * Math.round(a / TAU);
export const TRICK = (n) => (n <= 0 ? 0 : [0, 1000, 2500, 4500][Math.min(n, 3)] + Math.max(0, n - 3) * 2000);
export const FLIP = (n) => (n <= 0 ? 0 : [0, 1500, 3500, 6000][Math.min(n, 3)] + Math.max(0, n - 3) * 2500); // 縦回転
const CROSS = 500;                                // ひねりと縦回転を同時に決めたときの上乗せ（回数の積 × 500）

export class Sim {
  constructor(course, level = 'normal') {
    this.c = course; this.level = level; this.o = LEVELS[level];
    this.mikans = new Mikans();
    this.input = { steer: 0, tuck: false, brake: false, flip: 0 };   // flip: 1 = 前まわり、-1 = 後ろまわり（空中で新しく押したときだけ、呼ぶ側が立てる）
    this.events = [];
    this.n = [0, 1, 0];
    this.reset();
  }
  reset() {
    const c = this.c; this.lane = 0; this.rum = 0; this.rph = 0; this.scrape = 0; this.ice = c.iceAt ? c.iceAt(c.cx(0), 0) : 0; this.wet = 0; this.wallCool = 0; this.walls = 0; this.far = 0; this.farT = 0; // lane 1 = 街の小路。ice: 川の、足もとの氷ぐあい（0 = 水、1 = 氷）。wet: 海の上（0..1）
    this.state = 'ready';           // ready → run → finish → stop
    this.t = 0; this.clock = 0; this.countdown = 0;
    this.p = [c.cx(0), 0, 0]; this.p[1] = c.height(this.p[0], 0);
    this.v = [0, 0, 0]; this.psi = 0; this.yawRate = 0;
    this.pitch = 0; this.roll = 0; this.pv = 0; this.rv = 0;
    this.pitch = this.groundPitch(); this.roll = 0;
    this.steer = 0; this.brace = 0; this.tuck = 0; this.bank = 0;
    this.air = false; this.airT = 0; this.maxAir = 0; this.airTotal = 0;
    this.slip = 0; this.speed = 0; this.vmax = 0; this.brakeAmt = 0;
    this.susp = 0; this.sv = 0; this.acc = [0, 0, 0]; this.jolt = 0;
    this.hits = 0; this.hitCool = 0; this.stuck = 0; this.ghost = 0;
    this.gate = 0; this.gatesPassed = 0; this.splits = [];
    this.mikans.reset();
    this.loose = [];
    this.result = null; this.vgap = 0; this.o = LEVELS[this.level];
    this.spin = 0; this.spinV = 0; this.tricks = []; this.trickScore = 0; this.nears = 0; this.nearCool = 0; this.wob = 0; this.eta = 0; this.etaT = 0; this.stumbles = 0; this.passed = new Set();
    this.flip = 0; this.flipV = 0; this.flipDir = 0; this.flipTo = 0; this.off = [0, 0, 0];   // 縦回転: いまの角度（+ = 後ろまわり）、速さ、向き、何回転めまで回るか、中心を変えたぶんのずれ
    this.events.length = 0;
    this.R = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    this.basis();
  }
  // いま走っている道の中心と幅（街の小路に入ると、そちらに切り替わる）
  cx(d) { return this.lane ? this.c.laneX(d) : this.c.cx(d); }
  wd(d) { return this.lane ? this.c.laneW(d) : this.c.width(d); }
  heading(d) { const [a, b] = this.c.ahead; return Math.atan2(this.cx(d + a) - this.cx(d - b), a + b); }
  emit(type, data) { this.events.push({ type, t: this.clock, ...data }); }
  start() { if (this.state === 'ready') { this.state = 'run'; this.v[2] = -3.4; this.emit('start'); } }

  // 行列（列 = 右・上・後ろ）。前は -z
  basis() {
    const pit = this.pitch + this.flip, yaw = this.psi + this.spin, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), cr = Math.cos(this.roll), sr = Math.sin(this.roll);
    // R = Ry(-psi) * Rx(pitch) * Rz(-roll)
    const R = this.R;
    const a = [cr, sr, 0, -sr, cr, 0, 0, 0, 1];                       // Rz(-roll) 行優先
    const b = [1, 0, 0, 0, cp, -sp, 0, sp, cp];                       // Rx
    const c = [cy, 0, -sy, 0, 1, 0, sy, 0, cy];                       // Ry(-psi)
    const m = (A, B) => { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return o; };
    const o = m(m(c, b), a); for (let i = 0; i < 9; i++) R[i] = o[i];
    const q = this.off; if (!this.flip) { q[0] = q[1] = q[2] = 0; return; }
    // 縦に回っている間は、底ではなく PIVOT の高さ・天板の真ん中を中心に回す
    const c0 = Math.cos(this.pitch), s0 = Math.sin(this.pitch), y0 = c0 * cr * PIVOT - s0 * TABLE_Z, z0 = s0 * cr * PIVOT + c0 * TABLE_Z, x0 = sr * PIVOT;
    q[0] = cy * x0 - sy * z0; q[1] = y0; q[2] = sy * x0 + cy * z0; for (let i = 0; i < 3; i++) q[i] -= R[i * 3 + 1] * PIVOT + R[i * 3 + 2] * TABLE_Z;
    // 地面の近くでは、いちばん低い角が地面に乗るまで持ち上げる（箱がごろんと転がるのと同じ）
    const N = this.n, p = this.p, gap = p[1] - this.c.height(p[0], p[2]); if (gap > 3) return; let low = 0;
    for (const [y, z] of HULL) low = Math.min(low, gap + ((q[0] + R[1] * y + R[2] * z) * N[0] + (q[1] + R[4] * y + R[5] * z) * N[1] + (q[2] + R[7] * y + R[8] * z) * N[2]) / N[1]);
    q[1] -= low;
  }
  toWorld(l, out) {
    const R = this.R, p = this.p, q = this.off, y = l[1] + this.susp;
    out[0] = p[0] + q[0] + R[0] * l[0] + R[1] * y + R[2] * l[2];
    out[1] = p[1] + q[1] + R[3] * l[0] + R[4] * y + R[5] * l[2];
    out[2] = p[2] + q[2] + R[6] * l[0] + R[7] * y + R[8] * l[2];
    return out;
  }
  contactNormal(out) {
    const [x, , z] = this.p, h = this.c, v = this.v, l = Math.hypot(v[0], v[2]) || 1, fx = v[0] / l, fz = l > 0.3 ? v[2] / l : -1, e = 0.8;
    const y0 = h.height(x, z), yb = h.height(x - fx * e, z - fz * e);
    const r1 = h.height(x - fz * e, z + fx * e), l1 = h.height(x + fz * e, z - fx * e);
    const s = (y0 - yb) / e, t = (r1 - l1) / (2 * e);           // 進む向きと右向きの傾き
    const nx = -(fx * s - fz * t), nz = -(fz * s + fx * t), k = 1 / Math.hypot(nx, 1, nz);
    out[0] = nx * k; out[1] = k; out[2] = nz * k;
  }
  groundPitch() {
    const [x, , z] = this.p, s = Math.sin(this.psi), c = Math.cos(this.psi), e = 0.95, h = this.c;
    return Math.atan2(h.height(x + s * e, z - c * e) - h.height(x - s * e, z + c * e), 2 * e);
  }
  groundRoll() {
    const [x, , z] = this.p, s = Math.sin(this.psi), c = Math.cos(this.psi), e = 0.9, h = this.c;
    return Math.atan2(h.height(x - c * e, z - s * e) - h.height(x + c * e, z + s * e), 2 * e);
  }

  step(dt = DT) {
    this.clock += dt;
    const c = this.c, p = this.p, v = this.v, inp = this.input, O = this.o;
    if (this.state === 'ready' || this.state === 'stop') {
      this.brace = damp(this.brace, 0, 5, dt); this.tuck = damp(this.tuck, 0, 5, dt); this.steer = damp(this.steer, 0, 6, dt);
      this.v.fill(0); this.speed = 0; this.slip = 0; this.yawRate = 0; this.brakeAmt = 0;
      this.attitude(dt); this.stepMikan(dt); this.stepLoose(dt); return;
    }
    const run = this.state === 'run';
    if (run) this.t += dt;
    const want = run ? clamp(inp.steer, -1, 1) : 0;
    this.steer = damp(this.steer, want, Math.abs(want) > Math.abs(this.steer) ? O.steerIn : O.steerOut, dt);
    this.brace = damp(this.brace, run && inp.brake ? 1 : run ? (this.flip ? (this.flipDir ? Math.max(O.flipBrace, O.airBrace) : O.fallBrace) : this.air && this.airT > 0.1 ? O.airBrace : 0) : 0.8, 11, dt);
    this.tuck = damp(this.tuck, run && inp.tuck && !inp.brake ? 1 : 0, 6, dt);
    const d = -p[2]; if (c.iceAt) this.ice = damp(this.ice, c.iceAt(p[0], d), 16, dt); if (c.wet) this.wet = damp(this.wet, c.wet(p[0], d), 16, dt);
    let sp = Math.hypot(v[0], v[1], v[2]);

    // 向き
    if (c.laneOf) this.lane = c.laneOf(p[0], d, this.lane);
    const cd = this.heading(d);                                // コースの向き
    this.contactNormal(this.n);
    const n = this.n;
    let fall = Math.atan2(n[0], Math.max(0.05, -n[2]));        // いちばん急な下りの向き
    fall = clamp(fall, cd - 0.7, cd + 0.7);
    const off = p[0] - this.cx(d), w = this.wd(d);
    if (this.state === 'run') {
      const agility = lerp(O.turn[0], O.turn[1], smooth(O.turn[2], O.turn[3], sp)) * (this.air ? 0 : 1) * (1 - 0.35 * this.tuck);
      let rate = this.steer * agility;
      const rel = this.psi - cd;
      if (rel * rate > 0) rate *= 1 - smooth(O.rel[0], O.rel[1], Math.abs(rel));
      const edge = smooth(w - 1.5, w + 3.5, Math.abs(off));
      if (rate * off > 0) rate *= 1 - edge;
      if (!this.air) {
        const vd = Math.atan2(v[0], -v[2]);
        rate += clamp(vd - this.psi, -0.8, 0.8) * O.relax * (1 - Math.abs(this.steer));
        rate += (lerp(cd, fall, 0.6) - this.psi) * 0.75 * O.relax * (1 - Math.abs(this.steer)) * smooth(1, 6, sp);
        if (O.soft && c.guide) rate += clamp(cd - this.psi, -0.6, 0.6) * c.guide * (1 - Math.abs(this.steer)); // 街: 手をはなすと道なりに
        if (O.avoid) rate += this.dodge(sp) * O.avoid;
        if (rel * off > -0.35 * Math.abs(off)) rate -= Math.sign(off) * edge * 2.2;      // 外へ出たら内へ
      }
      this.yawRate = damp(this.yawRate, rate, 9, dt);
    } else {
      // ゴール後: 横向きにして雪をけり上げて止まる
      this.yawRate = damp(this.yawRate, (this.stopDir * 1.15 - this.psi) * 2.6, 7, dt);
    }
    this.psi += this.yawRate * dt;

    const vx0 = v[0], vy0 = v[1], vz0 = v[2];
    const f = [Math.sin(this.psi), 0, -Math.cos(this.psi)];
    if (!this.air) {
      // 斜面にそった重力（面を押す分は下の接地でまとめて扱う）
      v[0] += G * n[1] * n[0] * dt; v[1] += (-G + G * n[1] * n[1]) * dt; v[2] += G * n[1] * n[2] * dt;
      const up = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
      // 前と横
      const fn = f[0] * n[0] + f[2] * n[2];
      let F = [f[0] - n[0] * fn, -n[1] * fn, f[2] - n[2] * fn]; const fl = 1 / Math.hypot(...F); F = F.map((x) => x * fl);
      const S = [F[1] * n[2] - F[2] * n[1], F[2] * n[0] - F[0] * n[2], F[0] * n[1] - F[1] * n[0]];
      let vf = v[0] * F[0] + v[1] * F[1] + v[2] * F[2], vs = v[0] * S[0] + v[1] * S[1] + v[2] * S[2];
      this.slip = vs;
      const ig = c.iceAt ? lerp(1, 0.40, this.ice) : 1, grip = (run ? 5.2 : 1.6) * ig;                                    // 川: 氷の上では、横に流れやすい
      const dvs = clamp(-vs * grip * dt, -O.grip * ig * dt, O.grip * ig * dt);
      const e0 = vf * vf + vs * vs;
      vs += dvs;
      if (vf > 0 && run) vf = Math.sqrt(Math.max(0, lerp(vf * vf, e0 - vs * vs, c.keep ?? 0.62)));   // 曲がっても勢いを残す
      const soft = c.limits ? 0 : smooth(w - 1, w + 5, Math.abs(off));
      const mu = (c.iceAt ? lerp(0.048, 0.014, this.ice) : c.mu ?? 0.035) + 0.12 * soft + 0.012 * Math.abs(vs) * 0.3;
      let dec = mu * G * n[1] + lerp(O.drag, 0.0019, this.tuck) * vf * vf;
      if (soft > 0) dec += 0.0045 * soft * vf * vf; if (c.iceAt) dec += 0.0005 * (1 - this.ice) * vf * vf;                 // 水は重く、氷は軽い
      if (this.wet) dec += this.wet * (0.25 + 0.0012 * vf * vf);                                                                  // 海: 浅い水を切って、少し重い
      this.brakeAmt = damp(this.brakeAmt, run && inp.brake ? 1 : 0, 9, dt);
      dec += this.brakeAmt * (0.9 + 0.115 * Math.abs(vf));
      if (!run) dec = Math.max(this.c.glide ? 0 : dec, this.stopA || 6) + Math.max(0, -n[2]) * G * 0.9;
      vf -= Math.sign(vf) * Math.min(Math.abs(vf), dec * dt);
      if (!run) vs -= Math.sign(vs) * Math.min(Math.abs(vs), dec * dt);
      if (run && vf < 4) vf += 3.2 * dt * (1 - vf / 4);
      if (run && c.push && !inp.brake && vf < c.push) vf += (c.shove ?? 3.0) * dt * (1 - vf / c.push) * (O.soft ? 1.25 : 1);      // 街: 遅くなりすぎたら、坂がそっと押す
      v[0] = F[0] * vf + S[0] * vs + n[0] * up; v[1] = F[1] * vf + S[1] * vs + n[1] * up; v[2] = F[2] * vf + S[2] * vs + n[2] * up;
    } else {
      this.slip = 0;
      v[1] -= O.gAir * dt;
      const k = 1 - lerp(0.0028, 0.0017, this.tuck) * sp * dt;
      v[0] *= k; v[2] *= k;
      v[0] += Math.cos(this.psi) * this.steer * 0.8 * dt;
      if (run) this.twist(dt, want);
      if (run && inp.flip || this.flipDir) this.somersault(dt, run ? inp.flip : 0);
      this.airT += dt; this.airTotal += dt;
    }
    p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;

    // 最後の壁（ここまでは来ないはず）
    const lim = w + 24, o2 = p[0] - this.cx(-p[2]);
    if (Math.abs(o2) > lim) { p[0] = this.cx(-p[2]) + Math.sign(o2) * lim; if (v[0] * o2 > 0) v[0] *= -0.3; }
    if (p[2] > 20) { p[2] = 20; if (v[2] > 0) v[2] = 0; }

    if (c.limits) this.wall(dt, run);
    this.collide(dt, run);
    if (!this.air && this.spin) { // 着地で残った向きは、すべりながら戻す
      this.spinV = 0; this.spin = Math.abs(this.spin) < 0.004 ? 0 : damp(this.spin, 0, 5.5, dt);
    }
    if (this.flip && !(this.air && this.flipDir)) { // 着地で残った傾きは、ごろんと起き上がって戻す
      const a = Math.abs(this.flip); this.flipV = -Math.sign(this.flip) * Math.min(7.2, a * 9); this.flip = a < 0.006 ? 0 : this.flip + this.flipV * dt; if (!this.flip) this.flipV = 0;
    }
    this.wob = Math.max(0, this.wob - dt);

    // 地面。通ってきた側の傾きを使う（ジャンプ台のふちで下を向かないように）
    const gy = c.height(p[0], p[2]);
    this.contactNormal(n);
    const vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
    const gap = p[1] - gy;
    if (this.air) {
      if (gap <= 0) {
        this.air = false; p[1] = gy;
        const imp = -vn;
        if (this.airT > 0.12 && imp > 0.5) { this.emit('land', { v: imp, air: this.airT }); this.sv -= Math.min(imp, 9) * 0.42; this.jolt = Math.max(this.jolt, Math.min(1, imp / 9)); }
        this.maxAir = Math.max(this.maxAir, this.airT);
        if (run && (this.airT > 0.3 || this.flipDir)) this.judge(); else this.upright();
        if (vn < 0) { v[0] -= n[0] * vn; v[1] -= n[1] * vn; v[2] -= n[2] * vn; }
      }
    } else if (gap > 0.045) {
      this.air = true; this.airT = 0; this.spin = 0; this.spinV = 0; this.etaT = 0; this.pv = Math.min(this.pv * 0.35, 0.35);
      const lip = c.kickers.findIndex((k) => Math.abs(-p[2] - k.d) < 2.5 && Math.abs(p[0] - c.cx(k.d)) < k.w + 1.5);
      if (lip >= 0) v[1] += O.lift;
      this.eta = this.landIn(); this.emit('takeoff', { v: vn, lip, eta: this.eta });
    } else {
      p[1] = gy;
      // 押されていれば面にそわせ、浮きかけていれば重力と雪のねばりの分だけ引き戻す
      const k = vn < 0 ? vn : Math.min(vn, (G * n[1] + 5) * dt);
      v[0] -= n[0] * k; v[1] -= n[1] * k; v[2] -= n[2] * k;
    }

    this.attitude(dt);

    sp = Math.hypot(v[0], v[1], v[2]);
    this.speed = sp; this.vmax = Math.max(this.vmax, run ? sp : 0);
    // 立ち往生の救済
    this.ghost = Math.max(0, this.ghost - dt); this.hitCool = Math.max(0, this.hitCool - dt);
    if (run) {
      this.stuck = sp < 2.2 && this.t > 2 ? this.stuck + dt : 0;
      if (c.limits) { if (d > (this.far || 0) + 2 || this.t < this.farT) { this.far = d; this.farT = this.t; } else if (this.t - this.farT > 2.5) { this.stuck = 2; this.farT = this.t; } } // 街: 2.5 秒で 2 m も進めなければ、助ける
      if (this.stuck > 1.0) { this.ghost = 1.6; this.stuck = 0; this.psi = cd; v[0] += Math.sin(cd) * 3.5; v[2] -= 3.5; }
    }

    // 天板にかかる見かけの重力
    const tau = 1 - Math.exp(-dt / 0.045);
    const ax = clamp((v[0] - vx0) / dt, -70, 70), ay = clamp((v[1] - vy0) / dt, -70, 70), az = clamp((v[2] - vz0) / dt, -70, 70);
    this.acc[0] += (ax - this.acc[0]) * tau; this.acc[1] += (ay - this.acc[1]) * tau; this.acc[2] += (az - this.acc[2]) * tau;
    if (c.rough) this.rumble(dt, d, sp);
    this.stepMikan(dt);
    this.stepLoose(dt);
    this.progress();
  }

  // 空中のひねり。押している間まわり、はなすと近い正面へ収まる
  twist(dt, want) {
    const O = this.o; this.etaT -= dt; if (this.etaT <= 0) { this.eta = this.landIn(); this.etaT = 0.1; } else this.eta -= dt;
    let hold = Math.abs(want) > 0.3 && this.airT > 0.08;
    if (hold && O.hold) { // 標準: もう一周まわる時間がなければ、正面で止める
      const a = Math.abs(this.spin), left = TAU * Math.ceil((a - 0.35) / TAU) - a, need = (TAU + Math.max(0, left)) / O.spin;
      if (a > 3.6 && left < 1.9 && this.eta < need + 0.12) hold = false;
    }
    if (hold) this.spinV += (want * O.spin - this.spinV) * (1 - Math.exp(-11 * dt));
    else {
      let e = wrap(this.spin); // まわってきた向きへ進んで収まる（戻るより自然）
      const dir = Math.sign(this.spinV) || 1; if (Math.abs(this.spin) > 3.2 && e * dir < -0.2 && Math.abs(e) < 2.6) e = -dir * Math.abs(e);
      if (Math.abs(e) < O.snap + (O.hold ? 0.5 : 0)) this.spinV += (-60 * e - 14 * this.spinV) * dt; else this.spinV *= Math.exp(-2.2 * dt);
    }
    this.spinV = clamp(this.spinV, -O.spin * 1.15, O.spin * 1.15); this.spin += this.spinV * dt;
  }
  // 空中の縦回転。一度押すと 1 回転ぶん決まり、押し続けると続けて回る。want: 1 = 前、-1 = 後ろ
  somersault(dt, want) {
    const [w0, w1] = this.o.flip, soft = this.o.hold, eta = this.eta, need = (a, w) => a / w + 0.10;
    if (!this.flipDir) { // 標準: 回りきれない低いジャンプでは、回りはじめない
      if (!want || this.airT < 0.06 || Math.abs(this.flip) > 0.3 || (soft && eta < need(TAU - this.o.flipErr * 0.6, w1))) return;
      this.flipDir = want; this.flipTo = 1; this.emit('flip', { dir: want });
    }
    const s = -this.flipDir; let left = TAU * this.flipTo - this.flip * s;   // 前まわりは、前が下がる向き（-）
    if (left < 1.3 && want === this.flipDir && (!soft || eta > need(TAU + left, w1 * 0.88))) { this.flipTo++; left += TAU; }
    // 標準: 残りの時間に合わせて、回る速さを加減する
    const w = soft ? clamp((left - 0.25) / Math.max(0.06, eta - 0.10), w0, w1) : w0, v = this.flipV * s;
    const a = left < 0.13 * v ? 210 * left - 27 * v : (w - v) * 13;
    this.flipV = s * clamp(v + a * dt, 0, w1); this.flip += this.flipV * dt;
  }
  // 縦の角度を、いちばん近い（大きく逆さなら、回ってきた向きの先の）正面からのずれに直す
  upright() { let e = wrap(this.flip); const s = -this.flipDir; if (this.flipDir && e * s > 1.75) e -= s * TAU; this.flip = Math.abs(e) < 1e-6 ? 0 : e; this.flipDir = this.flipTo = 0; return e; }
  // このまま飛ぶと何秒後に着くか
  landIn() { const p = this.p, v = this.v, g = this.o.gAir; for (let t = 0.05; t < 5; t += 0.05) if (p[1] + v[1] * t - g * t * t / 2 <= this.c.height(p[0] + v[0] * t, p[2] + v[2] * t)) return t; return 5; }
  judge() {
    const n = Math.round(Math.abs(this.spin) / TAU), e = Math.abs(wrap(this.spin)), O = this.o, dir = Math.sign(this.spin);
    this.spin = wrap(this.spin);
    const fd = this.flipDir, m = fd ? Math.round(Math.abs(this.flip) / TAU) : 0, fe = Math.abs(this.upright()), okF = !fd || fe <= O.flipErr;
    if (e <= O.okErr && okF) { if (n > 0 || m > 0) { const pts = TRICK(n) + FLIP(m) + n * m * CROSS; this.tricks.push({ n, pts, m }); this.trickScore += pts; this.emit('trick', { n, dir, pts, deg: n * 360, m, fd }); } else if (this.airT > 0.9) this.emit('clean', { air: this.airT }); return; }
    // 半端な向き: よろけて、みかんがこぼれる
    this.stumbles++; this.wob = 1.1; this.jolt = 1; const k = okF ? 0.88 : 0.88 - 0.05 * Math.min(fe, 3); for (let i = 0; i < 3; i++) this.v[i] *= k; this.rv += dir * 3.4; this.pv -= 1.6; this.sv -= 1.6;
    this.toss(this.gLocal ? [dir * 1, 0, -0.6] : [0, 0, 0], 2.0 * O.spill, 0.95); this.emit('stumble', { deg: Math.round(Math.abs(this.spin) * 57.3), n, flip: okF ? 0 : Math.round(fe * 57.3) });
  }
  // かごの中身を [x,z] へはじく（天板の座標）
  toss(d, k, up = 0.42) { for (const m of this.mikans.list) if (m.st === 0 && !m.a) { const s = 0.55 + 0.9 * ((m.i * 7) % 12) / 12; m.v[0] += d[0] * k * s; m.v[1] += k * up * s; m.v[2] += d[2] * k * s; } }
  // 標準: まっすぐ先に木や岩があれば、そっと外へ向ける
  dodge(sp) {
    if (this.ghost > 0 || sp < 5) return 0; const S = this.c.solid, p = this.p, d = -p[2], vx = this.v[0] / sp, vz = this.v[2] / sp, far = 5 + sp * 0.95; let out = 0, best = 1e9;
    for (let i = this.first(d - 1); i < S.length && S[i].d < d + far + 1; i++) { const o = S[i], x = o.x - p[0], z = o.z - p[2], t = x * vx + z * vz; if (t < 0.5 || t > far || t > best) continue; const s = -x * vz + z * vx, w = this.o.solid * o.r + 1.5; if (Math.abs(s) < w) { best = t; out = -(Math.sign(s) || (p[0] > this.cx(d) ? 1 : -1)) * (1 - Math.abs(s) / w) * smooth(far, far * 0.35, t); } }
    return out;
  }
  first(d) { const S = this.c.solid; let lo = 0, hi = S.length; while (lo < hi) { const m = (lo + hi) >> 1; if (S[m].d < d) lo = m + 1; else hi = m; } return lo; }
  attitude(dt) {
    const run = this.state === 'run';
    if (!this.air) {
      const wp = 15, z = 0.5;
      const lean = clamp(this.yawRate * this.speed * 0.0145, -0.3, 0.3);
      this.bank = damp(this.bank, lean, 9, dt);
      let tp = this.groundPitch() + (run ? this.brakeAmt * 0.05 : 0), tr = this.groundRoll() + this.bank;
      if (this.c.iceAt) { const w = (1 - this.ice) * (0.55 + 0.9 * this.c.rapid(-this.p[2])), t = this.clock; tp += w * (0.026 * Math.sin(t * 5.3) + 0.018 * Math.sin(t * 8.9 + 1)); tr += w * (0.034 * Math.sin(t * 3.7 + 2) + 0.014 * Math.sin(t * 7.1)); this.sv += w * 1.5 * Math.sin(t * 6.1 + 0.5) * dt * 10 * 0.35; } // 川: 浮いているので、ゆったり揺れる
      if (this.wet) { const w = this.wet * 0.5, t = this.clock; tp += w * (0.022 * Math.sin(t * 4.1) + 0.012 * Math.sin(t * 7.3 + 1)); tr += w * (0.028 * Math.sin(t * 3.1 + 2) + 0.010 * Math.sin(t * 6.3)); }
      this.pv += (wp * wp * (tp - this.pitch) - 2 * z * wp * this.pv) * dt;
      this.rv += (wp * wp * (tr - this.roll) - 2 * z * wp * this.rv) * dt;
    } else {
      // 空中: 進む向きへ、ゆっくり頭を下げる
      const tp = Math.min(0.10, Math.atan2(this.v[1], Math.hypot(this.v[0], this.v[2])) * 0.8);
      this.pv += (7 * (tp - this.pitch) - 2.6 * this.pv) * dt;
      this.rv += (5 * (this.steer * 0.16 - this.roll) - 3.2 * this.rv) * dt;
    }
    this.pv = clamp(this.pv, -4, 4); this.rv = clamp(this.rv, -4, 4);
    if (this.wob > 0) this.rv += Math.sin(this.wob * 15) * this.wob * 11 * dt;
    this.pitch = clamp(this.pitch + this.pv * dt, -1.0, 0.8); this.roll = clamp(this.roll + this.rv * dt, -0.7, 0.7);
    // 沈みこみ（着地で縮んで戻る）
    this.sv += (-420 * this.susp - 22 * this.sv) * dt;
    this.susp = clamp(this.susp + this.sv * dt, -0.16, 0.1);
    this.jolt = Math.max(0, this.jolt - dt * 2.4);
    this.basis();
  }

  // 街の縁石と塀。止めずに、面にそって流す
  wall(dt, run) {
    const p = this.p, v = this.v, O = this.o, L = this.lim || (this.lim = [0, 0, 0, 0]); this.wallCool = Math.max(0, this.wallCool - dt); let touch = 0;
    for (const [k, r0] of BODY) {
      const ex = p[0] + Math.sin(this.psi) * k, d = -p[2] + Math.cos(this.psi) * k, r = r0 * O.body; this.c.limits(d, this.lane, L);
      for (const s of [-1, 1]) {                                          // 左の壁、右の壁
        const x = s < 0 ? L[0] : L[1], t = s < 0 ? L[2] : L[3], n = 1 / Math.hypot(1, t), gap = (s < 0 ? ex - x : x - ex) * n - r; if (gap >= 0) continue;
        const nx = -s * n, nz = -s * t * n, q = Math.min(-gap, 0.02 + 9 * dt); p[0] += nx * q; p[2] += nz * q;   // 大きくはみ出していても、少しずつ戻す
        const vn = v[0] * nx + v[2] * nz, wa = Math.atan2(t, 1); touch = s;
        const e = wrap(wa - this.psi); if (e * s < 0) this.psi += clamp(e, -0.6, 0.6) * (1 - Math.exp(-7 * dt));     // 前を、壁にそう向きへ
        if (vn >= 0) continue;
        const sp0 = Math.hypot(v[0], v[2]), imp = -vn; v[0] -= nx * vn * 1.12; v[2] -= nz * vn * 1.12;
        const sp1 = Math.hypot(v[0], v[2]) || 1, keep = Math.max(sp1, sp0 * Math.max(0.5, 1 - (O.soft ? 0.016 : 0.032) * Math.max(0, imp - 0.15))); v[0] *= keep / sp1; v[2] *= keep / sp1;
        if (imp > 2.4 && this.wallCool <= 0 && run) {
          const kk = Math.min(imp, 9) * (O.soft ? 0.12 : 0.15) * O.bump * (1 - 0.7 * this.brace), M = this.R, wx = -nx * kk, wz = -nz * kk;
          for (const m of this.mikans.list) if (m.st === 0 && !m.a) { const s2 = 0.75 + 0.5 * ((m.i * 7) % 12) / 12; m.v[0] += (M[0] * wx + M[6] * wz) * s2; m.v[1] += kk * 0.4 * s2; m.v[2] += (M[2] * wx + M[8] * wz) * s2; }
          this.wallCool = 0.6; this.jolt = Math.max(this.jolt, Math.min(0.8, 0.15 + imp / 16)); this.rv -= s * Math.min(1.6, imp * 0.16); this.walls = (this.walls || 0) + 1;
          this.emit('wall', { v: imp, side: s, x: ex - nx * r, y: p[1] + 0.2, z: -d - nz * r });
        }
      }
    }
    this.scrape = damp(this.scrape, touch && !this.air ? 1 : 0, touch ? 20 : 6, dt); this.side = touch || this.side;
  }
  // 石だたみの細かいゆれと、階段のガタガタ。rum: 強さ、rph: 何個めの石（段）か
  rumble(dt, d, sp) {
    const q = this.c.rough(d, this.lane, this.ice), on = this.air || this.state !== 'run' && this.state !== 'finish' ? 0 : q[0] * smooth(1.5, 13, sp), a = this.rph;
    this.rum = damp(this.rum, on, 16, dt); this.rph += sp * dt / q[1];
    if (q[2] && on > 0.2 && Math.floor(this.rph) !== Math.floor(a)) { const k = Math.floor(this.rph) & 1 ? 1 : -1, O2 = this.o.soft; this.sv -= 0.34 * on; this.pv += 0.20 * k * on; this.rv += 0.13 * on * (Math.floor(this.rph / 2) & 1 ? 1 : -1); this.jolt = Math.max(this.jolt, 0.22 * on); for (const m of this.mikans.list) if (m.st === 0 && !m.a) { const e = (O2 ? 0.30 : 0.18) * on * (1 - 0.8 * this.brace) * this.c.clatter, h = (m.i * 5 + Math.floor(this.rph) * 3) % 7 / 3 - 1; m.v[0] += h * e; m.v[1] += e * 1.4; m.v[2] += (1 - Math.abs(h)) * e * 0.8; }
      this.emit('step', { v: sp, k: on }); }
  }
  collide(dt, run) {
    if (this.ghost > 0) return;
    const S = this.c.solid, p = this.p, v = this.v, d = -p[2];
    const O = this.o; this.nearCool = Math.max(0, this.nearCool - dt);
    for (let i = this.first(d - 3.5); i < S.length && S[i].d < d + 3.5; i++) {
      // 前と後ろの2つの円で当たりを見る（細長いので）
      const o = S[i], fx = Math.sin(this.psi), fz = -Math.cos(this.psi), or = o.r * O.solid; let dx = 0, dz = 0, R = 0, d2 = 1e9, q = -1;
      for (const [k, r0] of BODY) { const r = r0 * O.body; const ex = p[0] + fx * k - o.x, ez = p[2] + fz * k - o.z, e2 = ex * ex + ez * ez, m = Math.sqrt(e2) - r; if (!R || m < q) { q = m; dx = ex; dz = ez; R = or + r; d2 = e2; } }
      // 間一髪: 当たらずに、すぐわきを速く抜けた
      if (run && d2 > R * R && q < or + 0.95 && Math.abs(o.d - d) < 0.7 && this.speed > 13 && !this.passed.has(o)) { this.passed.add(o); if (o.type !== 'torii' && o.type !== 'rib' && this.nearCool <= 0 && this.hitCool <= 0) { this.nears++; this.nearCool = 0.5; this.emit('near', { side: dx > 0 ? -1 : 1, v: this.speed }); } }
      if (d2 > R * R) continue; this.passed.add(o);
      if (o.type === 'rock' && p[1] > o.y + o.s * 0.95) continue; if (o.h && p[1] > o.y + o.h) continue;
      const l = Math.sqrt(d2) || 0.01; let nx = dx / l, nz = dz / l, push = R - l;
      if (this.c.limits && !o.mid) { // 街: 道ばたの物は、いつも道のまんなかの側へ逃がす（縁石とのあいだに挟まらない）
        const t = this.heading(d), s = o.x > this.cx(o.d) ? -1 : 1, tx = s * Math.cos(t), tz = s * Math.sin(t); if (nx * tx + nz * tz < 0.4) { nx = tx; nz = tz; push = Math.min(R, 0.02 + 8 * dt); }
      }
      p[0] += nx * push; p[2] += nz * push;
      const vn = v[0] * nx + v[2] * nz;
      if (vn >= 0) continue;
      const imp = -vn;
      const rs = O.soft ? 1.08 : 1.35, sp0 = Math.hypot(v[0], v[2]); v[0] -= nx * vn * rs; v[2] -= nz * vn * rs;
      const side = Math.abs(nx) > 0.12 ? Math.sign(nx) : (p[0] > this.cx(d) ? -1 : 1);
      if (imp > 1.2) { // 横へ逃がす
        if (O.soft) { // 標準: かすめて流れる。勢いは半分以上のこす
          const cd = this.heading(d), keep = Math.max(0.58 * sp0, 4), a = cd + side * 0.42; v[0] = Math.sin(a) * keep; v[2] = -Math.cos(a) * keep; this.ghost = 0.45;
        } else { v[0] = v[0] * 0.8 + side * Math.min(4.5, 1.5 + imp * 0.22); v[2] *= 0.8; }
        this.yawRate = side * 1.6; this.psi += side * 0.15;
        this.sv -= Math.min(6, imp) * 0.25; this.rv += side * Math.min(3, imp * 0.22); this.pv -= Math.min(2.5, imp * 0.16);
      }
      if (this.hitCool <= 0 && imp > 1.5) {
        // かごの中身は、それまでの勢いのまま前へ飛び出そうとする
        const kk = Math.min(imp, 11) * 0.21 * O.bump * (1 - 0.7 * this.brace), wx = nx * -kk, wz = nz * -kk, M = this.R;
        for (const m of this.mikans.list) if (m.st === 0 && !m.a) { const s = 0.75 + 0.5 * ((m.i * 7) % 12) / 12; m.v[0] += (M[0] * wx + M[6] * wz) * s; m.v[1] += kk * 0.42 * s; m.v[2] += (M[2] * wx + M[8] * wz) * s; }
        this.hits++; this.hitCool = 0.35; this.jolt = Math.min(1, 0.3 + imp / 16);
        this.emit('hit', { v: imp, what: o.type, id: o.id, x: o.x + nx * o.r, y: p[1] + 0.5, z: o.z + nz * o.r, obj: o });
      }
    }
    // 旗のポール（たおれるだけ。少しゆれる）
    if (run) for (let k = Math.max(0, this.gate - 1); k <= this.gate && k < this.c.gates.length; k++) {
      const g = this.c.gates[k];
      for (const q of g.poles) {
        if (q.hit > this.clock - 1.5) continue;
        if (Math.abs(p[0] - q.x) < 0.95 && Math.abs(p[2] - q.z) < 0.95 && p[1] < q.y + 1.8) {
          q.hit = this.clock; q.dx = v[0]; q.dz = v[2];
          v[0] *= 0.97; v[2] *= 0.97; this.jolt = Math.max(this.jolt, 0.18); this.emit('pole', { x: q.x, y: q.y + 0.7, z: q.z, v: this.speed });
          this.acc[0] += (p[0] < q.x ? -1 : 1) * 9 * O.bump;
        }
      }
    }
  }

  progress() {
    const d = -this.p[2], g = this.c.gates;
    while (this.gate < g.length && d >= g[this.gate].d) {
      const k = g[this.gate], ok = this.lane && k.alt ? Math.abs(this.p[0] - k.alt.x) < k.alt.half + 0.35 : Math.abs(this.p[0] - k.x) < k.half + 0.35;
      if (ok) this.gatesPassed++;
      this.emit('gate', { i: this.gate, ok, lane: this.lane });
      if (this.c.splits.includes(this.gate)) { this.splits.push(this.t); this.emit('split', { n: this.splits.length, t: this.t, v: this.speed, left: this.mikans.left }); }
      this.gate++;
    }
    if (this.state === 'run' && d >= this.c.finish && !(this.c.touch && this.air)) {   // touch: 跳んだままでは、ゴールにしない（着いてから）
      this.state = 'finish'; this.stopDir = this.p[0] - this.cx(d) > 0 ? -1 : 1;
      this.stopA = (this.speed * this.speed) / (2 * (this.c.glide ?? 40));
      this.left = this.mikans.left;
      this.result = { time: this.t, left: this.left, vmax: this.vmax, gates: this.gatesPassed, nGates: g.length, hits: this.hits, air: this.maxAir };
      Object.assign(this.result, { tricks: this.tricks.slice(), trickScore: this.trickScore, nears: this.nears, level: this.level });
      this.result.score = Math.round(this.left * 1000 + this.gatesPassed * 200 + Math.max(0, this.c.par - this.t) * 100 + this.trickScore + this.nears * 100);
      this.result.foxes = FOXES(this.result.score);
      this.emit('finish', this.result);
    }
    if (this.state === 'finish' && this.speed < 0.35 && !this.air) { this.state = 'stop'; this.emit('stop', this.result); }
  }

  stepMikan(dt) {
    const R = this.R, a = this.acc;
    if (this.state === 'ready' || this.state === 'stop') { a.fill(0); this.rum = 0; }
    // 横の力は少しやさしくする（かごに布が敷いてある想定）
    const O = this.o, wx = -a[0] * O.lateral, wy = -G - a[1] * O.vertical - (this.rum ? Math.sin(this.rph * TAU) * this.rum * this.c.shake : 0), wz = -a[2] * O.lateral;
    const g = [R[0] * wx + R[3] * wy + R[6] * wz, R[1] * wx + R[4] * wy + R[7] * wz, R[2] * wx + R[5] * wy + R[8] * wz];
    if (this.flipDir) g[1] -= this.flipV * this.flipV * (PIVOT - TABLE_Y);   // バケツを振り回すのと同じ。空中で回っている間は、逆さでも天板へ押しつけられる
    this.gLocal = g;
    const brace = this.state === 'finish' ? 1 : this.brace;
    this.mikans.auto = this.state === 'run' && !this.air && this.wob <= 0 && Math.hypot(g[0], g[2]) < 3.4 ? O.auto : 0;
    this.mikans.step(dt, g, brace, (m) => this.release(m));
    if (this.mikans.sounds > 0) { this.emit('knock', { v: this.mikans.sounds }); this.mikans.sounds = 0; }
  }
  // 天板から落ちたみかんは雪の上へ
  release(m) {
    const w = this.toWorld([m.p[0], m.p[1] + TABLE_Y, m.p[2] + TABLE_Z], [0, 0, 0]), R = this.R, u = m.v;
    const h = m.p[1] + TABLE_Y - PIVOT, W = this.flipV;                    // 縦に回っていれば、その勢いも持って離れる
    const v = [0, 1, 2].map((k) => this.v[k] + R[k * 3] * u[0] + R[k * 3 + 1] * (u[1] - W * m.p[2]) + R[k * 3 + 2] * (u[2] + W * h));
    this.loose.push({ m, p: w, v, q: m.q.slice(), w: [m.w[0], m.w[1], m.w[2]], rest: false });
    this.emit('lost', { x: w[0], y: w[1], z: w[2], left: this.mikans.left });
  }
  stepLoose(dt) {
    const n = [0, 1, 0];
    for (const o of this.loose) {
      if (o.rest) continue;
      const { p, v } = o;
      v[1] -= G * dt; p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
      const g = this.c.height(p[0], p[2]) + MR * 0.55, fl = this.c.flow ? this.c.flow(p[0], -p[2]) : 0;
      if (fl && p[1] < g) { // 川: 水に落ちたみかんは、浮いて流れていく
        if (v[1] < -1.2) this.emit('plop', { x: p[0], y: p[1], z: p[2], v: -v[1] }); const a = this.c.th(-p[2]), k = 1 - Math.exp(-2.6 * dt); p[1] = g - 0.012; v[1] = Math.max(0, v[1]) * 0.2; v[0] += (Math.sin(a) * fl - v[0]) * k; v[2] += (-Math.cos(a) * fl - v[2]) * k; o.w[0] = Math.sin(this.clock * 1.3 + o.m.i) * 1.2; o.w[2] = Math.cos(this.clock * 1.1 + o.m.i) * 1.2; turn(o.q, o.w, dt); continue;
      }
      if (p[1] < g) {
        this.c.normal(p[0], p[2], n);
        const vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
        p[1] = g;
        if (vn < 0) for (let k = 0; k < 3; k++) v[k] -= n[k] * vn * (vn < -1 ? 1.32 : 1);
        if (vn < -1.2) this.emit('plop', { x: p[0], y: p[1], z: p[2], v: -vn });
        const s = Math.hypot(...v), dec = (3.4 + 0.02 * s * s) * dt;
        if (s < dec + 0.05) { o.rest = true; continue; }
        const k = 1 - dec / s; v[0] *= k; v[1] *= k; v[2] *= k;
        o.w[0] = v[2] / MR * 0.7; o.w[2] = -v[0] / MR * 0.7;
      }
      turn(o.q, o.w, dt);
    }
  }
}
// 得点で集まるキツネの数
export const FOX0 = 4500, FOXSTEP = 2150, FOXMAX = 8;
export const FOXES = (s) => clamp(Math.floor((s - FOX0) / FOXSTEP) + 1, 0, FOXMAX);
export { MIKAN_N };
