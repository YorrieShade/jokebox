// ゴールに集まるキツネ。歩く姿（部品を動かす）と、丸くなった姿（1つの形）の2つを持つ
import * as THREE from 'three';
import { dyn } from './common.js';
import { dataTex } from './textures.js';
import { smin, ell, cap, pol, mesh } from './cat.js';
import { clamp, lerp, smooth, noise3, rng } from '../noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const RUST = [0.70, 0.175, 0.022], DEEP = [0.36, 0.075, 0.012], WHITE = [0.90, 0.84, 0.74], SOCK = [0.055, 0.032, 0.026];
const mix = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));

// 頭（+z が鼻先）。とがった大きな耳、細い口もと、白いほお
function headSdf(x, y, z) {
  let d = ell(x, y, z, 0.050, 0.043, 0.050);
  d = smin(d, ell(Math.abs(x) - 0.030, y + 0.014, z - 0.004, 0.027, 0.023, 0.034), 0.014);
  d = smin(d, cap(x, y, z, [0, -0.010, 0.030], [0, -0.019, 0.089], 0.027, 0.0105), 0.017);
  const ex = Math.abs(x) - 0.031, ey = y - 0.030, ez = z + 0.010;
  const ear = Math.max(cap(ex, ey, ez, [0, -0.012, 0], [0.013, 0.066, -0.006], 0.027, 0.0025), ez - 0.005, -(ez + 0.012));
  return smin(d, ear, 0.005);
}
function headCol(x, y, z) {
  const ax = Math.abs(x);
  if (y > 0.043) { const inner = z > -0.007 && Math.abs(ax - 0.037 - (y - 0.04) * 0.16) < 0.017 * (1 - (y - 0.043) / 0.075); return [inner ? [0.80, 0.70, 0.60] : mix(DEEP, SOCK, smooth(0.052, 0.066, y)), 0.25]; }
  const cheek = smooth(-0.002, -0.013, y - 0.10 * Math.max(0, ax - 0.02) - 0.004) * smooth(-0.028, 0.0, z), muz = smooth(0.040, 0.060, z) * smooth(-0.006, -0.015, y + 0.10 * (z - 0.05));
  return [mix(mix(RUST, DEEP, 0.35 * smooth(0.02, 0, ax) * smooth(0.0, 0.02, y)), WHITE, Math.max(cheek, muz)), z > 0.045 ? 0.12 : 0.42];
}
// 頭の向き（丸くなった姿）
const HP = V(-0.030, 0.076, 0.122), HE = new THREE.Euler(0.16, 0.42, 0.16, 'YXZ'), HMI = new THREE.Matrix4().compose(HP, new THREE.Quaternion().setFromEuler(HE), V(1, 1, 1)), HI = HMI.clone().invert().elements;
const toHead = (x, y, z) => [HI[0] * x + HI[4] * y + HI[8] * z + HI[12], HI[1] * x + HI[5] * y + HI[9] * z + HI[13], HI[2] * x + HI[6] * y + HI[10] * z + HI[14]];
const TA = 1.15, TB = 5.55, RR = 0.080;
// しっぽ: 腰から前を回り、鼻先へ。太く、先だけ白い
const tailT = (t) => (t < 0.0 ? t + Math.PI * 2 : t), T0 = 0.15, T1 = 2.02;
const tailD = (x, y, z) => { let t = Math.atan2(z, x); if (t < -1.2) t += Math.PI * 2; const c = clamp(t, T0, T1), u = (c - T0) / (T1 - T0), R = 0.142 + 0.010 * Math.sin(u * 3), r = lerp(0.024, 0.040, smooth(0, 0.45, u)) * (1 - 0.60 * smooth(0.80, 1.0, u)); return [Math.hypot(x - Math.cos(c) * R, (y - r * 0.80) * 1.12, z - Math.sin(c) * R) - r, u]; };
function curlSdf(x, y, z) {
  const t = pol(x, z), t0 = t < TA - 0.6 ? t + Math.PI * 2 : t, tc = clamp(t0, TA - 0.5, TB), u = (tc - TA) / (TB - TA), r = lerp(lerp(0.054, 0.064, smooth(0, 0.3, u)), 0.046, smooth(0.55, 1, u));
  let d = Math.hypot(x - Math.cos(tc) * RR, (y - r * 0.88) * 1.08, z - Math.sin(tc) * RR) - r;
  d = smin(d, ell(x + 0.006, y - 0.050, z + 0.014, 0.096, 0.062, 0.088), 0.03);
  d = smin(d, tailD(x, y, z)[0], 0.006);
  const h = toHead(x, y, z); d = smin(d, headSdf(...h), 0.005);
  return Math.max(d, 0.001 - y);
}
function paint(g, f) { const P = g.attributes.position, C = [], F = []; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), [c, l] = f(x, y, z), m = 0.88 + 0.24 * noise3(x * 55, y * 55, z * 55, 8); C.push(...c.map((q) => q * m)); F.push(l); } g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(F, 1)); return g; }

export class Foxes {
  constructor(env, layers = 5, max = 8) {
    this.max = max; this.group = new THREE.Group(); const D = (o, d) => dyn(new THREE.MeshStandardMaterial({ roughness: 0.92, envMap: env, envMapIntensity: 0.45, ...o }), d);
    this.base = D({ vertexColors: true }, { rim: 0.5, wrap: 0.10 }); this.dark = D({ color: 0x0b0706, roughness: 0.35 }, { rim: 0.3 });
    const n = 128, dt = new Uint8Array(n * n * 4), R = rng(14); for (let i = 0; i < n * n; i++) { dt[i * 4] = dt[i * 4 + 1] = dt[i * 4 + 2] = R() * 255; dt[i * 4 + 3] = 255; } const tx = dataTex(dt, n, n);
    const fm = D({ vertexColors: true }, { rim: 0.8, wrap: 0.12, extra: { key: 'ffur', vPars: 'attribute float aL, aF; varying float vLy; varying vec3 vO; varying vec3 vON;\n', vMain: 'vLy=aL; vO=position; vON=normal; vec3 cm=normalize(vec3(-position.z,0.0,position.x)+1e-4); transformed += (normal + (cm*0.7-vec3(0.0,0.35,0.0))*aL)*aL*0.0155*aF;', fPars: 'uniform sampler2D uFur; varying float vLy; varying vec3 vO; varying vec3 vON;\n', fColor: '{ vec3 a=abs(vON); vec2 q=a.y>max(a.x,a.z)?vO.xz:(a.x>a.z?vO.zy:vO.xy); float f=texture2D(uFur,q*3.4).r*0.62+texture2D(uFur,q*1.5+0.4).r*0.38; if(f<0.34+vLy*0.40) discard; diffuseColor.rgb*=0.64+0.60*vLy; }' } });
    const ob = fm.onBeforeCompile; fm.onBeforeCompile = (s) => { s.uniforms.uFur = { value: tx }; ob(s); }; this.fur = fm; this.L = new THREE.InstancedBufferAttribute(new Float32Array([...Array(layers)].map((_, i) => (i + 1) / layers)), 1); this.nl = layers;
    // 丸くなった姿
    this.gCurl = paint(mesh(curlSdf, [-0.21, -0.004, -0.17], [0.21, 0.175, 0.215], 0.0062), (x, y, z) => {
      const h = toHead(x, y, z), hd = headSdf(...h), [td, tu] = tailD(x, y, z), ao = 0.42 + 0.58 * smooth(0, 0.04, y);
      if (hd < td && hd < 0.004) { const [c, l] = headCol(...h); return [c.map((q) => q * (0.7 + 0.3 * ao)), l]; }
      if (td < 0.006) { const w = smooth(0.50, 0.57, tu + 0.05 * noise3(x * 60, y * 60, z * 60, 3)), k = 0.55 + 0.45 * smooth(0.0, 0.02, hd); return [mix(mix(RUST, DEEP, 0.35), WHITE, w).map((q) => q * ao * k), 1.35]; }
      const back = smooth(0.075, 0.115, y), k = 0.45 + 0.55 * smooth(0.004, 0.030, Math.min(td, hd)); return [mix(RUST, DEEP, back * 0.55).map((q) => q * ao * k), 0.95];
    });
    // 歩く姿の部品（前は -z）
    const S = (f, lo, hi, h, p) => paint(mesh(f, lo, hi, h), p);
    this.gBody = S((x, y, z) => { let d = cap(x, y, z, [0, 0.0, 0.115], [0, 0.004, -0.090], 0.047, 0.050); d = smin(d, ell(x, y + 0.008, z + 0.080, 0.050, 0.060, 0.056), 0.02); d = smin(d, cap(x, y, z, [0, 0.012, -0.105], [0, 0.062, -0.165], 0.040, 0.032), 0.02); return smin(d, ell(x, y - 0.004, z - 0.105, 0.049, 0.052, 0.055), 0.02); }, [-0.08, -0.085, -0.215], [0.08, 0.11, 0.185], 0.0085,
      (x, y, z) => [mix(mix(RUST, DEEP, 0.5 * smooth(0.02, 0.05, y)), WHITE, Math.max(smooth(-0.020, -0.042, y) * 0.9, smooth(-0.105, -0.150, z) * smooth(0.055, 0.005, y))), 0.7]);
    this.gHead = S(headSdf, [-0.085, -0.055, -0.065], [0.085, 0.115, 0.108], 0.0058, (x, y, z) => headCol(x, y, z));
    this.gTail = S((x, y, z) => { const t = clamp(z / 0.25, 0, 1), r = lerp(0.018, 0.047, smooth(0, 0.5, t)) * (1 - 0.80 * smooth(0.62, 1, t)); return Math.hypot(x, y + 0.03 * Math.sin(t * 2.6), z - t * 0.25) - r; }, [-0.065, -0.095, -0.03], [0.065, 0.06, 0.275], 0.0085, (x, y, z) => [mix(mix(RUST, DEEP, 0.4), WHITE, smooth(0.178, 0.196, z + 0.008 * noise3(x * 70, y * 70, z * 70, 2))), 1.25]);
    const leg = (h, r) => S((x, y, z) => smin(cap(x, y, z, [0, 0.01, 0], [0, -h * 0.5, 0.006 * r], 0.026 * r, 0.0155), smin(cap(x, y, z, [0, -h * 0.5, 0.006 * r], [0, -h + 0.012, 0], 0.0145, 0.0115), ell(x, y + h - 0.010, z + 0.010, 0.0145, 0.010, 0.021), 0.008), 0.010), [-0.04, -h - 0.006, -0.045], [0.04, 0.045, 0.045], 0.0065, (x, y) => [mix(RUST, SOCK, smooth(-h * 0.42, -h * 0.55, y)), 0.28]);
    this.gLeg = leg(0.150, 1); this.gLegB = leg(0.150, 1.3);
    this.f = []; for (let i = 0; i < max; i++) { const f = this.make(i); this.f.push(f); this.group.add(f.root); }
  }
  part(g, parent, x = 0, y = 0, z = 0) {
    const G = new THREE.Group(); G.position.set(x, y, z); parent.add(G); const m = new THREE.Mesh(g, this.base); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; G.add(m);
    let ig = this['i' + g.uuid]; if (!ig) { ig = this['i' + g.uuid] = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'color', 'aF']) ig.setAttribute(k, g.attributes[k]); ig.setIndex(g.index); ig.setAttribute('aL', this.L); ig.instanceCount = this.nl; }
    const s = new THREE.Mesh(ig, this.fur); s.frustumCulled = false; s.receiveShadow = true; G.add(s); return G;
  }
  face(H, open) { // 鼻と目
    const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(this.gb ||= new THREE.SphereGeometry(1, 12, 9), this.dark); m.scale.set(r * sx, r * sy, r * sz); m.position.set(x, y, z); H.add(m); };
    ball(0.0092, 0, -0.0145, 0.1005, 1, 0.85, 0.9);
    for (const s of [-1, 1]) if (open) ball(0.0072, s * 0.0245, 0.0045, 0.0505, 0.9, 1.05, 0.7); else { const pts = [...Array(6)].map((_, i) => { const u = i / 5 * 2 - 1; return V(s * 0.0265 + u * 0.0115, 0.005 - 0.0045 * (1 - u * u) + s * u * 0.0045, 0.0575 - 0.012 * Math.abs(s * 0.0265 + u * 0.0115 - s * 0.012) / 0.02); }); const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0025, 5), this.dark); H.add(m); }
  }
  make(i) {
    const root = new THREE.Group(), walk = new THREE.Group(), curl = new THREE.Group(); root.add(walk, curl); root.visible = false;
    const body = this.part(this.gBody, walk, 0, 0.195, 0), head = this.part(this.gHead, body, 0, 0.086, -0.172); head.rotation.order = 'YXZ'; this.face(head, true); const tail = this.part(this.gTail, body, 0, 0.012, 0.145);
    const legs = [[-0.027, -0.085, 0], [0.027, -0.085, 0], [-0.029, 0.110, 1], [0.029, 0.110, 1]].map(([x, z, b]) => this.part(b ? this.gLegB : this.gLeg, walk, x, 0.158, z));
    this.part(this.gCurl, curl); const H = new THREE.Group(); H.applyMatrix4(HMI); curl.add(H); this.face(H, false);
    return { root, walk, curl, body, head, tail, legs, i, st: 0 };
  }
  reset() { for (const f of this.f) { f.root.visible = false; f.st = 0; } this.n = this.landed = 0; this.on = false; }
  // K: こたつの行列（置き場所はこたつ座標）、ground(x,z)、top: 天板の高さ、left: 残ったみかん
  // view: 撮影する側の角度（こたつ座標）。顔をそちらへ向ける
  start(n, K, ground, left, view = 0) {
    this.reset(); this.n = Math.min(n, this.max); this.on = true; this.t = 0; this.landed = 0; this.K = K; this.Ki = K.clone().invert(); this.ground = ground;
    // 天板の上の寝床。[x, z, 向き, どの辺から乗るか]。最後の1匹はかご
    const Z = -0.12, top = 0.525, S = [[-0.21, -0.285, 0.4, 'f'], [0.47, -0.285, -0.3, 'r'], [-0.485, -0.17, -0.7, 'l'], [0.115, -0.30, 0.1, 'f'], [-0.485, 0.135, 0.9, 'l'], [0.475, 0.285, 2.6, 'r'], [-0.195, 0.03, 0.3, 'l']], bas = [0.27, 0.0, 0.2, 'r'];
    const order = [...Array(this.n)].map((_, i) => (i === this.n - 1 && this.n >= this.max ? bas : S[i]));
    const R = rng(77);
    order.forEach((s, i) => {
      const f = this.f[i], isB = s === bas, ed = s[3], hx = 0.64, hz = 0.44; const at = V(s[0], top + (isB ? 0.028 + Math.min(12, left) * 0.0062 : 0.0), s[1] + Z);
      const off = ed === 'f' ? [s[0] * 1.0, -hz - 0.85] : ed === 'l' ? [-hx - 0.85, s[1]] : [hx + 0.85, s[1]]; const base = V(off[0], 0, off[1] + Z);
      const futon = i === 1 || i === 4; // 布団の中から出てくる組
      const far = 5.5 + R() * 2.5, a = ed === 'f' ? -0.55 + R() * 0.5 : ed === 'l' ? (R() - 0.2) * 0.8 : (R() - 0.5) * 0.7; const dir = ed === 'f' ? V(Math.sin(a), 0, -Math.cos(a)) : V((ed === 'l' ? -1 : 1) * Math.cos(a), 0, Math.sin(a));
      const from = futon ? V(ed === 'f' ? s[0] : (ed === 'l' ? -0.62 : 0.62), 0, ed === 'f' ? -0.40 : s[1] + Z) : base.clone().addScaledVector(dir, far);
      Object.assign(f, { at, base, from, futon, rot: -view - 0.12 + ((i * 5) % 7 - 3) * 0.13, t0: 0.9 + i * 1.05 + R() * 0.25, run: futon ? 1.15 : from.distanceTo(base) / 3.0, sc: (isB ? 0.94 : 0.96) + R() * 0.07, ph: R() * 6, basket: isB, done: false, st: 1, yaw: 0 }); f.root.rotation.order = 'YXZ';
    });
  }
  gy(p) { const w = p.clone().applyMatrix4(this.K); if (Math.abs(p.x) < 0.98 && p.z > -0.98 && p.z < 1.05) return p.y = 0.098; w.y = this.ground(w.x, w.z); return (p.y = w.applyMatrix4(this.Ki).y); }
  // 戻り値: この時間に乗った数
  step(dt) {
    if (!this.on) return 0; this.t += dt; let ev = 0;
    for (let i = 0; i < this.n; i++) {
      const f = this.f[i], t = this.t - f.t0; if (t < 0) continue; f.root.visible = true;
      const { walk, curl } = f, JT = 0.52, CT = 0.75, tr = f.run, P = f.root.position; let gait = 0, cu = 0, crouch = 0, pitch = 0, air = 0, look = 0;
      if (t < tr) { // 小走りで来る。最後に速さを落とす
        const u = t / tr, e = u < 0.82 ? u * 1.08 : lerp(0.8856, 1, 1 - (1 - (u - 0.82) / 0.18) ** 1.6); P.lerpVectors(f.from, f.base, e); this.gy(P); f.yaw = Math.atan2(-(f.base.x - f.from.x), -(f.base.z - f.from.z)); gait = 1 - 0.7 * smooth(0.85, 1, u); f.ph += dt * 15 * (0.4 + 0.6 * gait); if (f.futon) f.root.scale.setScalar(f.sc * (0.55 + 0.45 * smooth(0, 0.35, u))); else f.root.scale.setScalar(f.sc);
        const p2 = f.base.clone(), face = Math.atan2(-(f.at.x - p2.x), -(f.at.z - p2.z)); let dy = face - f.yaw; dy -= Math.PI * 2 * Math.round(dy / (Math.PI * 2)); f.yaw += dy * smooth(0.78, 1, u); f.y2 = f.yaw; f.face = face;
      } else if (t < tr + 0.22) { crouch = Math.sin((t - tr) / 0.22 * Math.PI * 0.5); P.copy(f.base); this.gy(P); f.yaw = f.face; look = 0.5; }                                 // しゃがんで
      else if (t < tr + 0.22 + JT) { const u = (t - tr - 0.22) / JT, b = f.base.clone(); this.gy(b); P.lerpVectors(b, f.at, u); P.y = lerp(b.y, f.at.y, u) + 4 * u * (1 - u) * 0.33; pitch = lerp(0.75, -0.45, u); air = 1; f.yaw = f.face; } // 跳ぶ
      else { // 天板の上で一回りして、丸くなる
        if (!f.done) { f.done = true; ev++; this.landed++; } const u = clamp((t - tr - 0.22 - JT) / 1.15, 0, 1); P.copy(f.at); let dy = f.rot - f.face; dy -= Math.PI * 2 * Math.round(dy / (Math.PI * 2)); if (dy > 0) dy -= Math.PI * 2; f.yaw = f.face + dy * smooth(0, 1, u); gait = 0.4 * Math.sin(u * Math.PI); f.ph += dt * 9; crouch = 0.75 * smooth(0.0, 0.16, u) * smooth(0.36, 0.14, u) + smooth(0.55, 1, u);
        cu = clamp((t - tr - 0.22 - JT - 0.92) / 0.42, 0, 1); }
      f.root.rotation.y = f.yaw; const c1 = smooth(0, 0.62, cu), c2 = smooth(0.25, 1, cu);
      walk.visible = cu < 0.7; curl.visible = cu > 0.22; walk.scale.set(1 - 0.25 * c1, 1 - 0.55 * c1, 1 - 0.55 * c1); const br = Math.sin(this.t * 1.7 + i * 1.9); curl.scale.set(0.72 + 0.28 * c2, (0.60 + 0.40 * c2) * (1 + br * 0.018), 0.72 + 0.28 * c2);
      // 足なみ: 対角の足をそろえる（だく足）
      const s = Math.sin(f.ph), bob = Math.abs(Math.cos(f.ph)) * 0.012 * gait; walk.position.y = -0.055 * crouch + bob; walk.rotation.x = pitch;
      f.legs.forEach((l, k) => { const o = k === 0 || k === 3 ? 1 : -1; l.rotation.x = air ? (k < 2 ? 0.9 : -0.9) * (pitch > 0 ? 1 : 0.6) : s * o * 0.62 * gait; l.position.y = 0.158 + Math.max(0, Math.cos(f.ph) * o) * 0.022 * gait; l.scale.y = 1 - 0.36 * crouch; });
      f.body.rotation.x = -0.05 * gait; f.head.rotation.set(0.05 - pitch * 0.5 + (look ? 0.35 : 0) + 0.05 * Math.sin(f.ph * 2) * gait, Math.PI + 0.12 * Math.sin(this.t * 1.3 + i), 0); f.tail.rotation.set(-0.22 - 0.12 * Math.sin(f.ph * 2 + 1) * gait - pitch * 0.4 + 0.2 * crouch, 0.25 * Math.sin(f.ph + 0.8) * gait + 0.10 * Math.sin(this.t * 2 + i), 0);
    }
    return ev;
  }
}
