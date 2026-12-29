// 撮影班。滑走中は後ろのやや右から、ゴールでは前へ回り込む
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, noise2 } from '../noise.js';

export class Cam {
  constructor(course) {
    this.c = course; this.cam = new THREE.PerspectiveCamera(50, 1, 0.12, 14000);
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.shake = 0; this.t = 0; this.mode = 'title'; this.mt = 0; this.yaw = 0; this.sy = 0; this.side = 0.6; this.fov = 50; this.lag = 0; this.up = 0; this.gy = 0; this.pk = 0;
    this.a = { p: new THREE.Vector3(), l: new THREE.Vector3() }; this.b = { p: new THREE.Vector3(), l: new THREE.Vector3() }; this.mix = 1;
  }
  setMode(m) { if (m === this.mode) return; this.a.p.copy(this.pos); this.a.l.copy(this.look); this.mode = m; this.mt = 0; this.mix = 0; }
  kick(k) { this.shake = Math.min(1, this.shake + k); this.pk += k; }
  pulse(k) { this.pl = Math.max(this.pl || 0, k); }
  snap() { this.mix = 1; this.first = true; }
  // 縦長の画面では、横の見える幅を守るために引く
  baseFov(asp) { const h = 74 * Math.PI / 180; return asp >= 1.5 ? 50 : clamp(2 * Math.atan(Math.tan(h / 2) / Math.max(asp, 0.8) * 0.66) * 180 / Math.PI, 50, 66); }
  update(dt, sim, asp) {
    this.t += dt; this.mt += dt; const p = sim.p, sp = sim.speed, c = this.c, T = this.b, tall = asp < 0.85;
    const vy = sp > 2 ? Math.atan2(sim.v[0], -sim.v[2]) : sim.psi;
    let want = sim.state === 'run' ? lerp(sim.psi, vy, 0.55) : this.yaw0 ?? sim.psi;
    if (this.first) this.sy = 0; if (c.camLimits && sim.state === 'run') { const d = -p[2], a = Math.atan2(sim.cx(d + 24) - sim.cx(d + 6), 18); want += clamp(a - want, -0.7, 0.7) * 0.42 * (sim.air ? 0.4 : 1); } // 街: 曲がり角の先を、少し早めに向く
    if (this.first) { this.yaw = want; this.sy = 0; this.gy = p[1]; }
    this.yaw = damp(this.yaw, want, 4.6, dt);
    // 高さは少し遅れて追う（跳ぶと、こたつが画面の中で持ち上がる）
    this.gy = damp(this.gy, p[1], sim.air ? 5.2 : 11, dt); if (Math.abs(this.gy - p[1]) > 1.5) this.gy = p[1] + Math.sign(this.gy - p[1]) * 1.5;
    const slope = sp > 1.5 ? clamp(sim.v[1] / Math.max(sp, 3), -0.62, 0.25) : Math.tan(sim.groundPitch()) * 0.7;
    this.sy = damp(this.sy, slope, sim.air ? 1.3 : 3.2, dt);
    // 縦回転のあいだは少し引いて、横へ大きく回りこむ（真後ろからだと、畳の裏しか見えない）。残り 1/3 周ほどで戻りはじめ、着地には後ろへ帰っている
    const left = 6.2832 * sim.flipTo - Math.abs(sim.flip), on = this.mode === 'run' && sim.state === 'run' && sim.flipDir && left > 2.0; this.fv = damp(this.fv || 0, on ? 1 : 0, on ? 9 : 6, dt); this.fa = damp(this.fa || 0, this.fv, on ? 9 : 6, dt);
    const fa = this.fa, yw = this.yaw - fa * (c.camLimits ? 0.85 : 1.12);
    const f = new THREE.Vector3(Math.sin(yw), 0, -Math.cos(yw)), r = new THREE.Vector3(Math.cos(yw), 0, Math.sin(yw));
    let fov = this.baseFov(asp);
    if (this.mode === 'run') {
      const sa = this.sa = damp(this.sa || 0, sim.air && Math.abs(sim.spin) > 0.4 ? 1 : 0, 4, dt), k = smooth(5, 30, sp), dist = (lerp(3.3, 3.45, k) + 0.75 * sa * (1 - fa) + 0.9 * fa) * (tall ? 1.22 : 1), h = lerp(1.62, 1.72, k) * (tall ? 1.14 : 1) - 0.95 * (this.ak = damp(this.ak || 0, sim.air && sim.airT > 0.12 ? 1 : 0, sim.air ? 2.6 : 4.5, dt));
      this.side = damp(this.side, 0.62 - sim.steer * 0.55, 2.6, dt);
      T.p.set(p[0], this.gy, p[2]).addScaledVector(f, -dist).addScaledVector(r, this.side * (tall ? 0.6 : 1)); T.p.y += h - this.sy * dist * 0.80;
      T.l.set(p[0], this.gy, p[2]).addScaledVector(f, 5.0).addScaledVector(r, 0.18); { // こたつがいつも画面の下から三分の一あたりに来るように、見上げる角度を決める。跳ぶと少し上がる
        this.ph = damp(this.ph ?? 0.17, sim.air ? 0.145 : 0.185, 2.4, dt); const ly = lerp(this.gy, p[1], 0.7) + 0.48; T.l.y = T.p.y + (dist + 5) * Math.tan(Math.atan2(ly - T.p.y, dist) + this.ph); }
      this.pl = (this.pl || 0) * Math.exp(-4.5 * dt); fov += k * 17 + (sim.tuck || 0) * 6 + this.pl * 5;
    } else if (this.mode === 'intro') { // 始まる前に、かごのみかんへ寄る
      const e = smooth(0, 2.2, this.mt), y = sim.psi + 0.30 - 0.10 * e, d = (tall ? 2.35 : 1.75) - 0.18 * e, bx = 0.27, bz = -0.12;
      const cx = p[0] + Math.cos(sim.psi) * bx - Math.sin(sim.psi) * -bz, cz = p[2] + Math.sin(sim.psi) * bx + Math.cos(sim.psi) * bz; T.p.set(cx + Math.sin(y) * d, p[1] + 1.22, cz + Math.cos(y) * d); T.l.set(cx, p[1] + (tall ? 0.72 : 0.66), cz); fov = tall ? 50 : 40;
    } else if (this.mode === 'title') {
      const tv = c.titleView?.[tall ? 1 : 0], a = this.mt * 0.055, y = sim.psi + (tv ? tv[0] : tall ? 0.62 : 0.94) + 0.09 * Math.sin(a), d = (tall ? 4.7 : 3.9);
      T.p.set(p[0] - Math.sin(y) * d, p[1] + (tv ? tv[2] : tall ? 1.72 : 1.34) + 0.10 * Math.sin(a * 1.7), p[2] + Math.cos(y) * d);
      const s2 = tall ? 0 : -0.52; T.l.set(p[0] + Math.sin(y) * 2.2 + Math.cos(y) * s2, p[1] + (tv ? tv[1] : tall ? 1.15 : 0.92), p[2] - Math.cos(y) * 2.2 + Math.sin(y) * s2);
      fov = tall ? 58 : 40;
    } else { // ゴール: 前の横へ回り込み、夕日を受けた顔と、かごを見る。finishView の 4 つめは、どちらに止まっても同じ背景に向ける角度
      const fv = c.finishView?.[tall ? 1 : 0], e = smooth(0, 3.6, this.mt), ya = lerp(this.fy ?? this.yaw, (this.fy ?? this.yaw) + (fv?.[3] ? Math.PI * (this.dirF < 0 ? fv[3] - 2 : fv[3]) : Math.PI * 0.80 * (this.dirF || 1)), e) + 0.05 * Math.sin(this.mt * 0.25), d = lerp(4.0, tall ? 4.0 : 3.25, e) - (tall ? 0.35 : 0.62) * smooth(4, 13, this.mt);
      T.p.set(p[0] - Math.sin(ya) * d, p[1] + lerp(1.8, fv ? fv[0] : tall ? 1.62 : 1.52, e), p[2] + Math.cos(ya) * d); const s2 = tall ? 0 : 0.62 * e;
      T.l.set(p[0] - Math.cos(ya) * s2, p[1] + lerp(0.8, fv ? fv[1] : tall ? 0.30 : 0.60, e), p[2] - Math.sin(ya) * s2); fov = tall ? 56 : lerp(56, fv ? fv[2] : 44, e);
    }
    const K = this.mode === 'run' ? 1.1 : this.mode === 'intro' ? 0.9 : 1.6;
    this.mix = Math.min(1, this.mix + dt / K); const m = this.first ? 1 : smooth(0, 1, this.mix);
    this.pos.lerpVectors(this.a.p, T.p, m); this.look.lerpVectors(this.a.l, T.l, m);
    if (m < 1) { this.a.p.addScaledVector(new THREE.Vector3(...sim.v), dt); this.a.l.addScaledVector(new THREE.Vector3(...sim.v), dt); }
    this.fov = this.first ? fov : damp(this.fov, fov, 3.2, dt); this.first = false;
    if (c.camLimits && (this.mode === 'run' || this.mode === 'finish')) { const L = c.camLimits(-this.pos.z, sim.lane, this.L || (this.L = [0, 0])); this.pos.x = clamp(this.pos.x, L[0], L[1]); } // 建物や塀の中へ入らない
    const g = c.height(this.pos.x, this.pos.z) + 0.55; if (this.pos.y < g) this.pos.y = g;
    // ゆれ: 手持ちのわずかな動き + 路面 + 衝撃
    this.shake *= Math.exp(-5.5 * dt); this.pk *= Math.exp(-12 * dt);
    const t = this.t, run = sim.state === 'run' && !sim.air ? smooth(8, 32, sp) : 0, A = 0.003 + run * 0.011 + this.shake * 0.085, w = 3 + run * 9 + this.shake * 13;
    const cam = this.cam; cam.position.copy(this.pos); cam.position.y += noise2(t * w, 3, 1) * A - this.pk * 0.10; cam.position.x += noise2(t * w, 9, 2) * A * 0.8;
    cam.up.set(0, 1, 0); cam.lookAt(this.look.x, this.look.y - this.pk * 0.05, this.look.z);
    if (this.mode === 'run') this.lag = damp(this.lag, -sim.steer * 0.045 * smooth(4, 20, sp) - sim.yawRate * 0.02, 4, dt); else this.lag = damp(this.lag, 0, 3, dt);
    cam.rotateZ(this.lag + noise2(t * w * 0.7, 21, 3) * A * 0.22);
    if (Math.abs(cam.fov - this.fov) > 0.01 || cam.aspect !== asp) { cam.fov = this.fov; cam.aspect = asp; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
}
