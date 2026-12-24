// 乗っている人（上半身だけ）。胴と袖は背骨・腕の線にそって毎コマ張り直す
import * as THREE from 'three';
import { dyn } from './common.js';
import * as T from './textures.js';
import { Ribbon } from './cloth.js';
import { lerp, smooth, clamp, noise3, noise2, fbm3, damp, rng } from '../noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HIP = V(-0.14, 0.27, 0.63);

// 輪切りをつないだ筒。frames[i] = {p, q}、sec(t, a) = [x, z, 膨らみ]
class Loft {
  constructor(nr, na, mat, uvf, closeTop = false) {
    this.nr = nr; this.na = na; const g = (this.geo = new THREE.BufferGeometry()), n = nr * (na + 1);
    this.P = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.N = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.P.setUsage(THREE.DynamicDrawUsage); this.N.setUsage(THREE.DynamicDrawUsage);
    const uv = [], idx = []; for (let i = 0; i < nr; i++) for (let k = 0; k <= na; k++) { uv.push(...uvf(i / (nr - 1), k / na)); if (i < nr - 1 && k < na) { const a = i * (na + 1) + k, b = a + na + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } }
    g.setAttribute('position', this.P); g.setAttribute('normal', this.N); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(V(0, 0.6, 0.4), 1.6);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = this.mesh.receiveShadow = true;
  }
  set(i, k, x, y, z) { this.P.setXYZ(i * (this.na + 1) + k, x, y, z); }
  normals() {
    const { nr, na } = this, P = this.P.array, N = this.N.array, W = na + 1;
    for (let i = 0; i < nr; i++) for (let k = 0; k <= na; k++) {
      const a = (i * W + (k === na ? 1 : k + 1)) * 3, b = (i * W + (k === 0 ? na - 1 : k - 1)) * 3, c = (Math.min(nr - 1, i + 1) * W + k) * 3, d = (Math.max(0, i - 1) * W + k) * 3;
      const ax = P[a] - P[b], ay = P[a + 1] - P[b + 1], az = P[a + 2] - P[b + 2], cx = P[c] - P[d], cy = P[c + 1] - P[d + 1], cz = P[c + 2] - P[d + 2];
      let x = cy * az - cz * ay, y = cz * ax - cx * az, z = cx * ay - cy * ax; const l = 1 / (Math.hypot(x, y, z) + 1e-9), j = (i * W + k) * 3; N[j] = x * l; N[j + 1] = y * l; N[j + 2] = z * l;
    }
    this.P.needsUpdate = this.N.needsUpdate = true;
  }
}
const se = (a, n) => { const c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.pow(Math.abs(c), 2 / n), Math.sign(s) * Math.pow(Math.abs(s), 2 / n)]; };
const key = (K, t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], f = smooth(a[0], b[0], t); return a.map((x, j) => lerp(x, b[j], f)); };

// 胴の輪切り: 高さ t, 半幅, 半奥行き, 角ばり, 前後のずれ
const BODY = [[0, 0.285, 0.235, 2.6, 0.02], [0.10, 0.272, 0.222, 2.6, 0.01], [0.28, 0.232, 0.185, 2.5, 0], [0.50, 0.232, 0.172, 2.6, 0.005], [0.70, 0.240, 0.160, 2.7, 0.012], [0.80, 0.226, 0.146, 2.6, 0.014], [0.87, 0.185, 0.124, 2.3, 0.010], [0.93, 0.130, 0.104, 2.1, 0.0], [1.0, 0.088, 0.088, 2, -0.004]];
const HTOP = 0.565;  // 裾（-0.06）から首もとまで

export class Rider {
  constructor(env) {
    this.group = new THREE.Group(); const G = this.group;
    const S = (o, d) => dyn(new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: 0.5, ...o }), d);
    const cloth = T.makeHanten(), wv = T.weaveNormal(512, 90, 2.6, 1.5), mon = T.makeMon();
    const hm = S({ map: cloth, normalMap: wv, normalScale: new THREE.Vector2(0.75, 0.75), roughness: 0.92 }, { rim: 0.8, wrap: 0.10, extra: { key: 'han', fPars: 'uniform sampler2D uMon;\n' } });
    // 背中の紋は胴だけ
    const bm = S({ map: cloth, normalMap: wv, normalScale: new THREE.Vector2(0.75, 0.75), roughness: 0.92 }, { rim: 0.8, wrap: 0.10, extra: { key: 'body', fPars: 'uniform sampler2D uMon;\n',
      fColor: `{ vec2 q=(vMapUv-vec2(1.75,1.70))/vec2(1.05,0.86)+0.5; if(q.x>0.0&&q.x<1.0&&q.y>0.0&&q.y<1.0){ vec4 m=texture2D(uMon,q); vec2 c=q-0.5; float back=smoothstep(0.52,0.505,length(c)); diffuseColor.rgb=mix(diffuseColor.rgb, vec3(0.012,0.022,0.075), back); diffuseColor.rgb=mix(diffuseColor.rgb, vec3(0.80,0.78,0.72)*(0.9), m.a); }
        float sm = 1.0-smoothstep(0.004,0.014,abs(vMapUv.x-1.75)); diffuseColor.rgb*=1.0-0.35*sm*step(0.5,vMapUv.y); }` } });
    const obc = bm.onBeforeCompile; bm.onBeforeCompile = (s) => { s.uniforms.uMon = { value: mon }; obc(s); };
    // uv.x: 一周で 7 目盛り。背中の中心（a=0.25周）が 1.75
    this.body = new Loft(34, 56, bm, (t, a) => [a * 7, t * 2.6]); G.add(this.body.mesh);
    this.sleeves = [-1, 1].map(() => { const l = new Loft(30, 30, hm, (t, a) => [a * 2.5 + 0.2, t * 2.8]); G.add(l.mesh); return l; });
    this.cuffs = [-1, 1].map(() => { const l = new Loft(5, 30, S({ color: 0x0e1016, roughness: 0.95, side: THREE.DoubleSide }), (t, a) => [a, t]); G.add(l.mesh); return l; });
    // 黒いえり
    const eri = S({ side: THREE.DoubleSide, color: 0x0c0d12, roughness: 0.55, normalMap: wv, normalScale: new THREE.Vector2(0.3, 0.3) }, { rim: 0.8 });
    this.collar = new Loft(44, 8, eri, (t, a) => [t * 3, a]); G.add(this.collar.mesh);
    // 毛糸の手ぶくろ
    const kn = T.makeKnit(256, 12); const knit = (c, r = 1, rim = 0.8, wrap = 0.16) => { const m = S({ color: c, map: kn.map.clone(), normalMap: kn.normal.clone(), roughness: 0.95, normalScale: new THREE.Vector2(0.9, 0.9) }, { rim, wrap }); m.map.repeat.set(r, r); m.normalMap.repeat.set(r, r); return m; };
    this.hands = [-1, 1].map((s) => { const h = this.mitten(s, knit(0xb3261e, 1)); G.add(h); return h; });
    // 頭
    this.head = new THREE.Group(); G.add(this.head); this.buildHead(S, knit);
    // マフラー
    const sm = knit(0xd99a1c, 1); this.scarfMat = sm;
    this.wrap = new THREE.Group(); G.add(this.wrap);
    const ring = (R, r, y, tilt, ph, z) => { const g = new THREE.TorusGeometry(R, r, 14, 56), P = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < P.count; i++) { let x = P.getX(i), yy = P.getY(i), zz = P.getZ(i); const a = Math.atan2(yy, x), f = 1 + 0.13 * noise2(Math.cos(a) * 2 + ph, Math.sin(a) * 2 + ph, 3); const rr = Math.hypot(x, yy); const d = rr - R; P.setXYZ(i, Math.cos(a) * (R + d * f) * 1.06, -zz * 1.35 * f + 0.010 * Math.sin(a * 2 + ph), Math.sin(a) * (R + d * f) * 1.0); uv.setXY(i, uv.getX(i) * 7.5, uv.getY(i) * 2.2); } g.computeVertexNormals(); const m = new THREE.Mesh(g, sm); m.position.set(0, y, z); m.rotation.set(tilt, 0, 0.06 * Math.sin(ph)); m.castShadow = m.receiveShadow = true; this.wrap.add(m); };
    ring(0.094, 0.038, 0.004, 0.16, 0.4, 0.002); ring(0.086, 0.034, 0.050, 0.10, 2.2, -0.004);
    this.tails = [0, 1].map((i) => { const r = new Ribbon(15, i ? 0.34 : 0.56, 0.115, 0.028); const m = new THREE.Mesh(r.geo, sm); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; G.add(m); return r; });
    this.st = { lean: 0.2, lv: 0, roll: 0, rv: 0, yaw: 0, hy: 0, hp: 0, hr: 0, hv: 0, br: 0 };
    this.hl = [V(), V()]; this.t = 0; this.breath = 0;
    this.f = []; for (let i = 0; i < 34; i++) this.f.push({ p: V(), q: new THREE.Quaternion() });
  }
  mitten(s, mat) {
    const g = new THREE.Group();
    // 掌: つぶした袋形。-z が指先
    const mk = (n, fn) => { const geo = new THREE.SphereGeometry(1, 26, 20), P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const r = fn(P.getX(i), P.getY(i), P.getZ(i)); P.setXYZ(i, ...r); } geo.computeVertexNormals(); const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    mk(0, (x, y, z) => { const w = 0.046 * (1 - 0.16 * smooth(0, 1, z)), curl = -0.016 * Math.pow(Math.max(0, -z), 2); return [x * w, y * 0.026 + curl + 0.003 * noise3(x * 2, y * 2, z * 3, 5), z * 0.078 - 0.055]; });
    const th = mk(0, (x, y, z) => [x * 0.019, y * 0.018, z * 0.040]); th.position.set(-s * 0.046, -0.004, -0.030); th.rotation.y = s * 0.62;
    const cf = new THREE.CylinderGeometry(0.043, 0.040, 0.05, 26, 4, true); cf.rotateX(Math.PI / 2); const P = cf.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), a = Math.atan2(y, x), k = 1 + 0.05 * Math.sin(a * 22); P.setXY(i, x * k, y * k * 0.86); } cf.computeVertexNormals(); const c = new THREE.Mesh(cf, mat); c.position.z = 0.028; c.castShadow = true; g.add(c);
    return g;
  }
  buildHead(S, knit) {
    const H = this.head, add = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; H.add(o); return o; };
    const skin = S({ color: 0xc98a68, roughness: 0.6 }, { rim: 0.6, wrap: 0.25 });
    const f = new THREE.SphereGeometry(1, 36, 28), P = f.attributes.position;
    for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const jaw = 1 - 0.22 * smooth(0, -1, y), nose = 0.022 * Math.exp(-((x / 0.2) ** 2) - ((y + 0.12) / 0.2) ** 2) * (z < 0 ? 1 : 0); P.setXYZ(i, x * 0.079 * jaw, y * 0.112, z * 0.095 * (z < 0 ? 1 - 0.05 * smooth(0, -1, y) : 1) - nose); }
    f.computeVertexNormals(); add(f, skin);
    // えり足の髪
    const hr = S({ color: 0x14100e, roughness: 0.55 }, { rim: 0.8 });
    const hg = new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0.9, 1.35), hp = hg.attributes.position; for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i), a = Math.atan2(z, x), k = 1 + 0.03 * Math.sin(a * 46) + 0.02 * Math.sin(a * 17); const front = z < -0.25 ? 0.93 : 1; hp.setXYZ(i, x * 0.086 * k * front, y * 0.108 - (y < -0.4 ? 0.006 * Math.sin(a * 23) : 0), z * 0.104 * k * front + 0.004); } hg.computeVertexNormals(); add(hg, hr);
    // ニット帽: うね編みの本体 + 折り返し + ぼんぼり
    const cream = knit(0xe9dcc2, 1, 0.9, 0.14), hat = (prof, rib, amp, slouch) => { const na = rib * 4, g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), na), Q = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), k = 1 + amp * Math.sin(a * rib) * smooth(0.0, 0.05, r) + 0.03 * noise3(x * 14, y * 14, z * 14, 8); Q.setXYZ(i, x * k * 0.93, y + slouch * 0.008 * noise3(x * 16, y * 16, z * 16, 3), z * k * 1.10 + slouch * Math.max(0, y - 0.09) * 0.32); uv.setXY(i, uv.getX(i) * 5.5, y / 0.12); } g.computeVertexNormals(); return g; };
    add(hat([[0.101, 0.02], [0.107, 0.05], [0.108, 0.08], [0.102, 0.11], [0.090, 0.138], [0.070, 0.160], [0.046, 0.174], [0.02, 0.181], [0, 0.183]], 30, 0.035, 1), cream);
    const band = knit(0x23386e, 1, 0.9, 0.12);
    add(hat([[0.100, 0.000], [0.112, -0.004], [0.117, 0.010], [0.118, 0.034], [0.115, 0.056], [0.107, 0.064], [0.100, 0.060]], 30, 0.045, 0), band);
    const R = rng(3), pm = [], pn = [], pc = []; const cc = V(0, 0.213, 0.038);
    for (let i = 0; i < 1500; i++) { const u = R() * 2 - 1, a = R() * 6.283, s = Math.sqrt(1 - u * u), d = V(s * Math.cos(a), u, s * Math.sin(a)), l = 0.044 * (0.86 + R() * 0.24), t = V(R() - 0.5, R() - 0.5, R() - 0.5).cross(d).normalize(), w = 0.0034; const b = d.clone().multiplyScalar(0.012), e = d.clone().multiplyScalar(l).add(V((R() - 0.5) * 0.008, (R() - 0.5) * 0.008 - 0.002, (R() - 0.5) * 0.008)); for (const q of [b.clone().addScaledVector(t, w), b.clone().addScaledVector(t, -w), e.clone().addScaledVector(t, -w * 0.8), b.clone().addScaledVector(t, w), e.clone().addScaledVector(t, -w * 0.8), e.clone().addScaledVector(t, w * 0.8)]) { pm.push(q.x, q.y, q.z); pn.push(d.x, d.y, d.z); } const c0 = 0.45, c1 = 0.92 + R() * 0.08; pc.push(...[c0, c0, c1, c0, c1, c1].flatMap((v) => [v, v * 0.95, v * 0.85])); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pm, 3)); pg.setAttribute('normal', new THREE.Float32BufferAttribute(pn, 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3));
    add(new THREE.SphereGeometry(0.030, 14, 10), cream, cc.x, cc.y, cc.z);
    this.pom = add(pg, S({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }, { rim: 0.9, wrap: 0.2 }), cc.x, cc.y, cc.z); this.pomV = V(); this.pomP = V();
    // ゴーグル
    const n = 26, pr = (R0, y0, y1, a0, bulge, m, tk) => { const p = [], id = [], uv = []; const J = 8; for (let j = 0; j <= J; j++) for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, a = t * a0, v = j / J * 2 - 1, k = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t), 6))), nz = (1 - Math.exp(-((t / 0.16) ** 2)) * 0.35 * (v < 0 ? 1 : 0)); const y = (y0 + y1) / 2 + (y1 - y0) / 2 * v * (0.25 + 0.75 * k) * (v < 0 ? nz : 1), rr = R0 + bulge * (1 - v * v) * k; p.push(Math.sin(a) * rr * 0.92, y, -Math.cos(a) * rr * 1.04); uv.push(t, v); } for (let j = 0; j < J; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; id.push(a, a + 1, b, a + 1, b + 1, b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals(); return add(g, m); };
    const fr = S({ color: 0x16181d, roughness: 0.5, side: THREE.DoubleSide }), lens = S({ color: 0xd8742a, metalness: 0.95, roughness: 0.07, envMapIntensity: 1.5, side: THREE.DoubleSide }, { rim: 0.2 });
    pr(0.106, -0.048, 0.034, 1.12, 0.010, fr); pr(0.111, -0.040, 0.027, 1.02, 0.012, lens);
    const st = new THREE.CylinderGeometry(0.1205, 0.1205, 0.032, 60, 1, true, 0, Math.PI * 2); const Q = st.attributes.position; for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), z = Q.getZ(i); Q.setXYZ(i, x * 0.955, Q.getY(i) + 0.026 - 0.030 * smooth(0.02, -0.12, z), z * 1.12); } st.computeVertexNormals();
    add(st, S({ color: 0xd8d9dc, roughness: 0.7, side: THREE.DoubleSide, map: T.canvasTex(256, 32, (g) => { g.fillStyle = '#1a1c22'; g.fillRect(0, 0, 256, 32); g.fillStyle = '#d2432a'; g.fillRect(0, 12, 256, 8); g.fillStyle = '#e8e8ea'; g.fillRect(0, 9, 256, 2); g.fillRect(0, 21, 256, 2); }) }, { rim: 0.6 }));
  }

  // pose: シムの状態から、姿勢をばねで追いかける
  step(dt, sim, o = {}) {
    const s = this.st, g = sim.gLocal || [0, -9.8, 0]; this.t += dt;
    const inert = clamp(g[0] * 0.022, -0.22, 0.22), fb = clamp(g[2] * 0.012, -0.12, 0.12), comp = clamp(-sim.susp * 2.2, -0.2, 0.35);
    const brace = sim.state === 'finish' ? 0.35 : sim.brace;
    const tl = lerp(lerp(0.24, 0.80, sim.tuck), 0.52, brace) - sim.brakeAmt * 0.16 + comp + fb + (sim.air ? 0.06 : 0);
    const tr = sim.steer * 0.27 - inert * 0.8 + sim.roll * -0.25;
    s.lv += ((tl - s.lean) * 130 - s.lv * 15) * dt; s.lean += s.lv * dt; s.rv += ((tr - s.roll) * 95 - s.rv * 12) * dt; s.roll += s.rv * dt;
    s.yaw = damp(s.yaw, sim.steer * 0.20 - 0.10 * brace, 7, dt);
    // 頭は体より少し遅れて、行く先を見る
    const hp = s.lean * 0.80 - brace * 0.16 * (sim.state === 'run' ? 1 : 0) + (o.look || 0) - clamp(sim.pitch, -0.6, 0.4) * 0.30, hr = s.roll * 0.65 + sim.roll * 0.35;
    s.hv += ((hp - s.hp) * 90 - s.hv * 13) * dt; s.hp += s.hv * dt; s.hr = damp(s.hr, hr, 8, dt); s.hy = damp(s.hy, sim.steer * 0.42 + (o.turn || 0), 7, dt);
    s.breath = Math.sin(this.t * 1.9) * 0.5 + 0.5; s.idle = noise2(this.t * 0.35, 3, 7) * 0.02;

    // 背骨
    const e = new THREE.Euler(), n = 34, M = this.f, q0 = new THREE.Quaternion().setFromEuler(e.set(-s.lean * 0.12, 0, -s.roll * 0.15, 'YXZ')), q1 = new THREE.Quaternion().setFromEuler(e.set(-s.lean + s.idle, -s.yaw, -s.roll, 'YXZ'));
    const p = V().copy(HIP).add(V(0, -0.075, 0.01)), up = V();
    for (let i = 0; i < n; i++) { const t = i / (n - 1); M[i].q.slerpQuaternions(q0, q1, smooth(0.0, 0.62, t)); M[i].p.copy(p); up.set(0, 1, 0).applyQuaternion(M[i].q); p.addScaledVector(up, HTOP / (n - 1)); }
    this.loftBody(s);
    const chest = M[Math.round(0.72 * (n - 1))], neck = M[n - 1];
    // 手の置き場所: かごの手前と、天板の左。踏んばるとかごを抱え、伏せるとひじまで天板につける
    const ty = 0.525, bx = 0.27, bz = -0.12, j = sim.jolt * 0.02;
    const L = V(-0.37, ty + 0.034, -0.02).lerp(V(-0.26, ty + 0.032, -0.20), sim.tuck).lerp(V(bx - 0.225, ty + 0.085, bz + 0.03), brace);
    const Rr = V(0.17, ty + 0.034, 0.13).lerp(V(0.03, ty + 0.032, -0.16), sim.tuck).lerp(V(bx + 0.20, ty + 0.095, bz + 0.06), brace);
    L.x += sim.steer * 0.03; Rr.x += sim.steer * 0.02; L.y += Math.abs(noise2(this.t * 9, 1, 4)) * j; Rr.y += Math.abs(noise2(this.t * 9, 7, 4)) * j;
    if (sim.air) { const k = Math.min(1, sim.airT * 3) * (1 - brace); L.y += 0.05 * k; Rr.y += 0.03 * k; }
    this.tuckIn = damp(this.tuckIn || 0, o.warm ? 1 : 0, 2.6, dt); if (this.tuckIn > 0.001) { const k = smooth(0, 1, this.tuckIn); L.lerp(V(-0.27, 0.455, 0.40), k); Rr.lerp(V(-0.01, 0.455, 0.40), k); } // 天板をあけて、手は布団の中へ
    [L, Rr].forEach((h, i) => { const sd = i ? 1 : -1; this.hl[i].lerp(h, this.init ? 1 - Math.exp(-13 * dt) : 1); this.arm(i, sd, chest, this.hl[i], brace, sim.tuck); });
    this.init = true;
    // 頭
    const hq = new THREE.Quaternion().setFromEuler(e.set(s.hp * 1.0, -s.hy, s.hr * 1.0, 'YXZ')); this.head.quaternion.copy(neck.q).multiply(hq);
    this.head.position.copy(neck.p).add(V(0, 0.142, -0.012).applyQuaternion(new THREE.Quaternion().slerpQuaternions(neck.q, this.head.quaternion, 0.5)));
    this.wrap.position.copy(neck.p).add(V(0, -0.004, 0).applyQuaternion(neck.q)); this.wrap.quaternion.slerpQuaternions(neck.q, this.head.quaternion, 0.3);
    // ぼんぼりは遅れて揺れる
    const pa = V(g[0], g[1] + 9.8, g[2]).multiplyScalar(0.00022); this.pomV.addScaledVector(this.pomP, -170 * dt).multiplyScalar(Math.exp(-7 * dt)).add(pa); this.pomP.addScaledVector(this.pomV, dt).clampLength(0, 0.022); this.pom.position.set(0, 0.213, 0.038).add(this.pomP);
    // マフラー
    const wq = this.wrap.quaternion, c = this.wrap.position, balls = [[c.clone().add(V(0, -0.10, 0.02)), 0.17], [this.head.position, 0.125], [M[18].p, 0.215]];
    this.tails.forEach((r, i) => r.step(dt, V(i ? -0.120 : -0.128, i ? 0.045 : 0.0, i ? 0.045 : 0.015).applyQuaternion(wq).add(c), g, o.wind || [0, 0, 0], balls));
  }
  loftBody(s) {
    const L = this.body, n = L.nr, na = L.na, v = V(), br = s.breath * 0.004;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), f = this.f[i], [, wx, wz, ex, oz] = key(BODY, t), sq = 1 + Math.max(0, s.lean - 0.3) * 0.12 * smooth(0.2, 0.5, t) * (1 - smooth(0.6, 0.8, t));
      for (let k = 0; k <= na; k++) {
        const a = k / na * Math.PI * 2, [c, d] = se(a, ex);
        // 綿入れのふくらみと、腰・わきのしわ
        const cx = Math.cos(a), cz = Math.sin(a);
        let r = 1 + 0.020 * Math.sin(t * 34 + 1.3 * noise2(cx * 2, cz * 2, 5)) * smooth(0.04, 0.14, t) * (1 - smooth(0.74, 0.86, t)) + 0.055 * noise3(cx * 1.6 + 4, t * 5.5, cz * 1.6, 6) * (1 - 0.6 * smooth(0.8, 1, t));
        r += 0.035 * Math.max(0, Math.sin(a)) * Math.sin(t * 16 + cx * 2.2) * smooth(0.12, 0.25, t) * (1 - smooth(0.36, 0.5, t)); // 背中の下のたるみ
        v.set(c * (wx + br) * r * sq, 0, d * (wz + br) * r * sq + oz); if (i === 0) v.multiplyScalar(0.97);
        v.applyQuaternion(f.q).add(f.p); L.set(i, k, v.x, v.y, v.z);
      }
    }
    L.normals();
    // えり: 首の後ろから、前で合わさって帯のように下りる
    const C = this.collar, m = C.nr;
    for (let i = 0; i < m; i++) {
      const t = i / (m - 1) * 2 - 1, u = Math.abs(t), side = Math.sign(t) || 1; const round = smooth(0, 0.42, u), hgt = lerp(1.0, 0.16, smooth(0.36, 1, u) * 0.999), fi = clamp(hgt * (n - 1), 0, n - 1), i0 = Math.floor(fi), f = this.f[i0], [, wx, wz, ex, oz] = key(BODY, fi / (n - 1));
      const an = Math.PI / 2 - side * lerp(0, Math.PI * 0.93, smooth(0, 0.40, u)) + side * smooth(0.4, 1, u) * 0.12, [c, d] = se(an, ex);
      const lift = (1 - smooth(0.25, 0.5, u)) * 0.022, th = 0.013, hw = 0.030;
      const ox = c * wx, ozz = d * wz + oz, nl = Math.hypot(c, d) || 1;
      for (let k = 0; k <= C.na; k++) { const a = k / C.na * Math.PI * 2, x = Math.cos(a) * hw, y = Math.sin(a) * th + th * 0.6; // x=帯の幅方向
        const vert = 1 - smooth(0.38, 0.6, u); v.set(ox + (c / nl) * y + (1 - vert) * x * 1.0, lift + x * vert, ozz + (d / nl) * y).applyQuaternion(f.q).add(f.p); C.set(i, k, v.x, v.y, v.z); }
    }
    C.normals();
  }
  arm(i, sd, chest, hand, brace, tuck) {
    const U1 = 0.275, U2 = 0.255, sh = V(sd * 0.205, 0.022, 0.0).applyQuaternion(chest.q).add(chest.p), up = V(0, 1, 0).applyQuaternion(chest.q);
    // 手首: 指先は前（かごを抱えるときは内側）へ
    const fw = V(sd * lerp(-0.25, -0.75, brace), lerp(-0.10, -0.30, brace), -1).normalize(), wr = hand.clone().addScaledVector(fw, -0.062).add(V(0, 0.012, 0));
    const d = V().subVectors(wr, sh); let l = d.length(); const mx = (U1 + U2) * 0.985; if (l > mx) { // 届かないときは肩を出す
      const ex = l - mx; sh.addScaledVector(d, Math.min(ex, 0.10) / l); d.subVectors(wr, sh); l = d.length(); }
    l = clamp(l, 0.12, mx); d.normalize();
    const ca = clamp((U1 * U1 + l * l - U2 * U2) / (2 * U1 * l), -1, 1), pole = V(sd * 0.85, -0.55, 0.45); pole.addScaledVector(d, -pole.dot(d)).normalize();
    const el = sh.clone().addScaledVector(d, U1 * ca).addScaledVector(pole, U1 * Math.sqrt(1 - ca * ca));
    if (this.tuckIn < 0.4 && el.y < 0.585) el.y = lerp(el.y, 0.585, el.z < 0.28 ? 1 : 0.3);
    const wrist = sh.clone().addScaledVector(d, l);
    // 袖: 肩の内側 → 肩 → ひじ → 手首 をなめらかな線で
    const s0 = V(sd * 0.105, 0.030, 0.0).applyQuaternion(chest.q).add(chest.p), cu = wrist.clone().lerp(el, 0.10);
    const pts = [s0, sh.clone().addScaledVector(up, 0.004), sh.clone().lerp(el, 0.55), el.clone().lerp(sh.clone().add(wrist).multiplyScalar(0.5), 0.10), el.clone().lerp(cu, 0.5), cu], cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const L = this.sleeves[i], n = L.nr, na = L.na, T0 = V(), S = V(), B = V(), P = V(), ref = V(0, 1, 0.2).applyQuaternion(chest.q).normalize(), v = V(); let last = null;
    const bend = 1 - ca, C = this.cuffs[i];
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1); cv.getPoint(t, P); cv.getTangent(t, T0).normalize();
      if (!last) { S.copy(ref).addScaledVector(T0, -ref.dot(T0)).normalize(); } else { S.addScaledVector(T0, -S.dot(T0)).normalize(); } last = 1; B.crossVectors(S, T0);
      const r0 = lerp(lerp(0.108, 0.094, smooth(0, 0.35, t)), lerp(0.082, 0.074, smooth(0.6, 1, t)), smooth(0.3, 0.7, t));
      for (let a = 0; a <= na; a++) {
        const an = a / na * Math.PI * 2, c = Math.cos(an), s = Math.sin(an);
        const inn = Math.max(0, -(S.x * c + B.x * s) * sd * 0.6 - (S.y * c + B.y * s) * -0.5);
        let r = 1 + 0.045 * Math.sin(t * 42 + 2 * noise2(c * 1.5 + i * 5, s * 1.5, 5)) * smooth(0.12, 0.3, t) * (0.5 + inn) + 0.07 * noise3(c * 1.4 + i * 9, t * 6, s * 1.4, 9) + 0.05 * Math.exp(-(((t - 0.58) / 0.1) ** 2));
        const g = 0.010 * smooth(0.45, 1, t); // 袖の下がり
        v.copy(P).addScaledVector(S, c * r0 * r).addScaledVector(B, s * r0 * r); v.y -= g * (1 + (S.y * c + B.y * s < 0 ? 1.4 : 0)); L.set(k, a, v.x, v.y, v.z);
        if (k === n - 1) for (let q = 0; q < C.nr; q++) if (a % 1 === 0) { const aa = Math.round(a / na * C.na); const w = [1, 0.93, 0.86, 0.80, 0.5][q], bk = [0, 0.0, -0.02, -0.05, -0.05][q]; C.set(q, aa, P.x + (v.x - P.x) * w + T0.x * bk, P.y + (v.y - P.y) * w + T0.y * bk, P.z + (v.z - P.z) * w + T0.z * bk); }
      }
    }
    L.normals(); C.normals();
    const h = this.hands[i], z = V().copy(fw).negate(), x = V().crossVectors(V(sd * -0.15 * brace, 1, 0), z).normalize(), y = V().crossVectors(z, x);
    if (brace > 0) { const tilt = new THREE.Quaternion().setFromAxisAngle(z, sd * -0.95 * brace); x.applyQuaternion(tilt); y.applyQuaternion(tilt); }
    h.matrixAutoUpdate = true; h.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); h.position.copy(wrist);
  }
}
