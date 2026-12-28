// こたつ一式: 畳のそり、天板、布団、竹かご、みかん、湯のみ、むいた皮
import * as THREE from 'three';
import { dyn, U } from './common.js';
import * as T from './textures.js';
import { Futon } from './cloth.js';
import { Cat } from './cat.js';
import { BASKET, MR, N as MN, TABLE } from '../sim/mikan.js';
import { TABLE_Y, TABLE_Z } from '../sim/physics.js';
import { lerp, smooth, noise2, noise3, fbm3, rng, clamp } from '../noise.js';

export const FLOOR = 0.135;                    // 畳の上面
export const LAP = { x: -0.14, y: 0.40, z: 0.60 };
const TH = 0.042;                              // 天板の厚み

export function roundedBox(w, h, d, r, seg = 4) {
  const g = new THREE.BoxGeometry(w, h, d, seg * 2 + 2, seg * 2 + 2, seg * 2 + 2), P = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3();
  const map = (i, n, half) => { const s = Math.sign(i); const a = Math.abs(i) / half; return a; };
  const fix = (x, half) => { // 分割を角に集める
    const k = (x / half + 1) / 2 * (seg * 2 + 2), n = seg * 2 + 2, q = Math.round(k);
    if (q <= seg) return -half + r * (1 - Math.cos(q / seg * Math.PI / 2)); return half - r * (1 - Math.cos((n - q) / seg * Math.PI / 2));
  };
  for (let i = 0; i < P.count; i++) {
    v.set(fix(P.getX(i), w / 2), fix(P.getY(i), h / 2), fix(P.getZ(i), d / 2));
    c.set(clamp(v.x, -w / 2 + r, w / 2 - r), clamp(v.y, -h / 2 + r, h / 2 - r), clamp(v.z, -d / 2 + r, d / 2 - r));
    v.sub(c); if (v.lengthSq() > 1e-12) { v.normalize(); N.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r); } P.setXYZ(i, c.x + v.x, c.y + v.y, c.z + v.z);
  }
  return g;
}
const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

export function mikanGeo() { // 平たい玉 + へた。色は頂点に
  const g = new THREE.SphereGeometry(1, 28, 20), P = g.attributes.position, col = [];
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const r = Math.hypot(x, z), an = Math.atan2(z, x);
    const dim = 0.17 * Math.exp(-r * r * 22) * Math.sign(y) * -1, rib = 1 + 0.012 * Math.cos(an * 9) * smooth(0.1, 0.6, r) * (1 - r * 0.4);
    P.setXYZ(i, x * 1.045 * rib, y * 0.83 + dim, z * 1.045 * rib);
    const k = smooth(0.86, 1.0, y), m = 0.5 + 0.5 * noise3(x * 2, y * 2, z * 2, 4);
    col.push(1.0, lerp(0.215 + 0.05 * m, 0.30, k), lerp(0.004, 0.02, k));
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  // へた（星形）
  const n = 10, vs = [0, 0.71, 0], cs = [0.16, 0.24, 0.05], id = [], uv = [0, 0];
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, r = k & 1 ? 0.10 : 0.215; vs.push(Math.cos(a) * r, 0.70 + (k & 1 ? 0 : 0.055), Math.sin(a) * r); cs.push(0.10, 0.20, 0.04); uv.push(0, 0); id.push(0, 1 + ((k + 1) % n), 1 + k); }
  const m0 = P.count, geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...P.array, ...vs], 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute([...col, ...cs], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([...g.attributes.uv.array, ...uv], 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute([...g.attributes.normal.array, ...Array(n + 1).fill([0, 1, 0]).flat()], 3));
  geo.setIndex([...g.index.array, ...id.map((i) => i + m0)]);
  return geo;
}

export class Kotatsu {
  constructor(env, layers = 9) {
    const G = (this.group = new THREE.Group()); this.body = new THREE.Group(); G.add(this.body);
    const add = (geo, mat, p = [0, 0, 0], cast = true, recv = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.castShadow = cast; m.receiveShadow = recv; this.body.add(m); return m; };
    const S = (o, d) => dyn(new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: 0.55, ...o }), d);
    this.S = S; const aniso = 8;
    // --- そり: 畳2枚と、木の滑走板
    const ta = T.makeTatami(); ta.map.repeat.set(1.05, 1.05); ta.normal.repeat.set(1.05, 1.05);
    const glow = { key: 'glow', vPars: 'varying vec3 vL;\n', vMain: 'vL = position;', fPars: 'varying vec3 vL;\n',
      fEmis: `{ vec2 q=max(abs(vec2(vL.x,vL.z-(${(TABLE_Z).toFixed(3)})))-vec2(0.70,0.50),0.0); float a=1.0-smoothstep(0.0,0.34,length(q)); totalEmissiveRadiance += vec3(1.0,0.085,0.015)*a*a*0.55*step(0.02,vL.y); }` };
    const tm = S({ map: ta.map, normalMap: ta.normal, roughness: 0.78, normalScale: new THREE.Vector2(0.7, 0.7) }, { rim: 0.35, extra: glow });
    for (const s of [-1, 1]) {
      const g = roundedBox(0.985, 0.052, 2.02, 0.008, 2), P = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < P.count; i++) { uv.setXY(i, P.getZ(i), P.getX(i)); P.setXYZ(i, P.getX(i) + s * 0.497, P.getY(i), P.getZ(i) + 0.05); }
      add(g, tm, [0, FLOOR - 0.026, 0]);
      const hg = roundedBox(0.055, 0.056, 2.024, 0.008, 2), hp = hg.attributes.position, hu = hg.attributes.uv; for (let i = 0; i < hp.count; i++) hu.setXY(i, hp.getZ(i) / 0.11, hp.getX(i) / 0.055 + 0.5);
      this.heri = this.heri || S({ map: T.makeHeri(), roughness: 0.6 }, { rim: 0.3 });
      for (const e of [-1, 1]) add(hg, this.heri, [s * 0.497 + e * 0.466, FLOOR - 0.0255, 0.05]);
    }
    const wood = (this.wood = T.makeWood());
    const run = S({ color: 0x7a4424, map: wood.map, roughness: 0.35 }, { rim: 0.4 }), metal = S({ color: 0x9aa0a8, metalness: 0.9, roughness: 0.3 }, { rim: 0.3 });
    for (const s of [-1, 1]) {
      const n = 40, P = [], uv = [], id = [], w = 0.075, hh = 0.016; // 反りのあるスキー板
      for (let i = 0; i <= n; i++) { const t = i / n, z = lerp(1.16, -1.34, t), up = Math.pow(smooth(-0.62, -1.34, z), 1.6) * 0.27 + Math.pow(smooth(1.0, 1.16, z), 2) * 0.03, ww = w * (1 - 0.55 * smooth(-1.20, -1.34, z));
        for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1], [-1, 1]]) { P.push(s * 0.58 + a * ww, 0.022 + up + b * hh, z); uv.push(0.1 + a * 0.1, t * 2); } }
      for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k; id.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); }
      let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); g = g.toNonIndexed(); g.computeVertexNormals(); run.side = THREE.DoubleSide; add(g, run);
      for (const z of [-0.7, 0.1, 0.85]) add(new THREE.CylinderGeometry(0.014, 0.014, 0.06, 10), metal, [s * 0.58, 0.062, z], false);
    }

    // --- 天板
    const top = roundedBox(TABLE.hx * 2 + 0.03, TH, TABLE.hz * 2 + 0.03, 0.013, 4), tp = top.attributes.position, tu = top.attributes.uv, tn = top.attributes.normal;
    for (let i = 0; i < tp.count; i++) { const y = Math.abs(tn.getY(i)); tu.setXY(i, tp.getX(i) / 1.32 + 0.5, (tp.getZ(i) + (y < 0.5 ? tp.getY(i) * 2 : 0)) / 0.93 + 0.5); }
    const tmat = S({ map: wood.map, roughnessMap: wood.rough, roughness: 1, normalMap: wood.normal, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 0.85 }, { rim: 0.25, extra: { key: 'top', vPars: 'varying vec3 vL;\n', vMain: 'vL = position;', fPars: 'varying vec3 vL;\n',
      // かごや湯のみの接地の暗がり
      fColor: `{ float a=0.0; a=max(a,0.75*exp(-pow(max(length(vL.xz-vec2(${BASKET.x},${BASKET.z}))-0.145,0.0)/0.05,1.2)*2.0)); a=max(a,0.6*exp(-pow(max(length(vL.xz-vec2(-0.33,0.31))-0.03,0.0)/0.025,1.2)*2.0)); a=max(a,0.45*exp(-pow(max(length((vL.xz-vec2(-0.14,0.50))*vec2(1.0,1.0))-0.06,0.0)/0.10,1.3))); diffuseColor.rgb*=1.0-a*step(0.0,vL.y); }` } });
    this.table = new THREE.Group(); this.table.position.set(0, TABLE_Y, TABLE_Z); this.body.add(this.table);
    const tmesh = new THREE.Mesh(top, tmat); tmesh.position.y = -TH / 2; tmesh.castShadow = tmesh.receiveShadow = true; this.table.add(tmesh);
    const put = (g, m, x, y, z, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; this.table.add(o); return o; };

    // --- 布団
    const fm = T.makeFutonMap(), qn = T.makeQuilt(); qn.repeat.set(0.95, 0.95); fm.anisotropy = 8;
    this.futon = new Futon({ hx: TABLE.hx, hz: TABLE.hz, cy: TABLE_Y - TH - 0.006, cz: TABLE_Z, floor: FLOOR, lap: LAP });
    const fmat = S({ map: fm, normalMap: qn, normalScale: new THREE.Vector2(0.85, 0.85), roughness: 0.92, side: THREE.DoubleSide, envMapIntensity: 0.5 }, { rim: 0.55, wrap: 0.10, extra: { key: 'futon', vPars: 'attribute float aIn; varying float vIn; varying vec3 vL;\n', vMain: 'vIn = aIn; vL = position;', fPars: 'varying float vIn; varying vec3 vL;\n',
      fColor: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60,0.53,0.44), smoothstep(0.75,1.0,vIn)*0.95); diffuseColor.rgb *= mix(0.55,1.0,smoothstep(0.02,0.16,vL.y-0.10));',
      fEmis: 'totalEmissiveRadiance += vec3(1.0,0.16,0.04)*smoothstep(0.6,1.0,vIn)*0.34*(1.0-smoothstep(0.55,1.0,length((vL.xz-vec2(0.0,-0.12))/vec2(1.05,0.85))));' } });
    this.futonMesh = add(this.futon.geo, fmat); this.futonMesh.frustumCulled = false;
    // 中の赤い明かり（布団のすき間から見える面）
    const inner = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.30, 0.74), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec3 p; void main(){ float h=clamp(p.y/0.30+0.5,0.0,1.0); vec2 q=p.xz/vec2(0.55,0.37); float g=exp(-dot(q,q)*0.9)*0.75+0.25; float leg=1.0-smoothstep(0.02,0.05,length(max(abs(abs(p.xz)-vec2(0.50,0.32))-vec2(0.02),0.0))); vec3 c=mix(vec3(0.05,0.008,0.004),vec3(1.9,0.20,0.035),pow(h,1.7))*g; gl_FragColor=vec4(c*(1.0-0.85*leg),1.0); }' })); inner.position.set(0, FLOOR + 0.17, TABLE_Z); this.body.add(inner);

    // --- 竹かご: 編み目を立体で
    const bam = S({ color: 0x8a5a28, roughness: 0.5, side: THREE.DoubleSide, vertexColors: true }, { rim: 0.4, wrap: 0.06 });
    put(this.basketGeo(), bam, BASKET.x, 0, BASKET.z);
    // --- みかん
    const mg = mikanGeo(), peelN = T.makePeel(); peelN.repeat.set(3, 2);
    this.mmat = S({ vertexColors: true, roughness: 0.36, normalMap: peelN, normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 0.7 }, { rim: 0.5, wrap: 0.32 });
    this.mikans = new THREE.InstancedMesh(mg, this.mmat, MN); this.mikans.castShadow = this.mikans.receiveShadow = true; this.mikans.frustumCulled = false; this.table.add(this.mikans);
    this.loose = new THREE.InstancedMesh(mg, this.mmat, MN); this.loose.castShadow = true; this.loose.receiveShadow = true; this.loose.frustumCulled = false; // 雪の上（世界座標）
    const R = rng(9); this.msc = [...Array(MN)].map(() => 0.95 + R() * 0.1);
    for (let i = 0; i < MN; i++) { const c = new THREE.Color(0.95 + R() * 0.1, 0.88 + R() * 0.24, 1); this.mikans.setColorAt(i, c); this.loose.setColorAt(i, c); }
    // --- 湯のみとお茶
    const cer = S({ color: 0x5f7f86, roughness: 0.3, envMapIntensity: 0.8 }, { rim: 0.4 });
    const cup = put(lathe([[0.0, 0.004], [0.026, 0.004], [0.027, 0.0], [0.031, 0.0], [0.036, 0.012], [0.039, 0.05], [0.040, 0.082], [0.0385, 0.085], [0.0365, 0.082], [0.035, 0.05], [0.03, 0.012], [0, 0.01]], 36), cer, -0.33, 0, 0.31); cer.side = THREE.DoubleSide;
    this.tea = put(new THREE.CircleGeometry(0.036, 28), S({ color: 0x6f7a1e, roughness: 0.06, envMapIntensity: 1.4 }), -0.33, 0.071, 0.31, false); this.tea.rotation.x = -Math.PI / 2;
    // --- むいた皮
    put(this.peelGeo(), S({ color: 0xffffff, vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }, { rim: 0.4, wrap: 0.2 }), -0.17, 0.004, 0.29);
    // --- テレビのリモコンのような細長い箱（畳の部屋の気配）
    const rc = put(roundedBox(0.045, 0.018, 0.16, 0.007, 3), S({ color: 0x15161a, roughness: 0.42 }, { rim: 0.4 }), -0.49, 0.009, 0.355); rc.rotation.y = 1.45;
    const btn = S({ color: 0xb9bcc4, roughness: 0.5 }); for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.003, 0.008), j === 0 && i === 0 ? S({ color: 0xc02a1c, roughness: 0.5 }) : btn); b.position.set((i - 1) * 0.0125, 0.0098, -0.062 + j * 0.017); rc.add(b); }
    // --- 座布団
    const z = roundedBox(0.62, 0.09, 0.58, 0.044, 6), zp = z.attributes.position;
    for (let i = 0; i < zp.count; i++) { const x = zp.getX(i) / 0.31, q = zp.getZ(i) / 0.29, k = (1 - 0.55 * Math.pow(Math.abs(x), 4)) * (1 - 0.55 * Math.pow(Math.abs(q), 4)); zp.setY(i, zp.getY(i) * k); }
    z.computeVertexNormals(); const zmat = S({ color: 0x4b6a3c, normalMap: T.weaveNormal(256, 50, 2.2, 1.4), roughness: 0.9 }, { rim: 0.5, wrap: 0.06 }); zmat.normalMap.repeat.set(2, 2);
    add(z, zmat, [LAP.x, FLOOR + 0.040, 0.70]);
    // --- 猫
    this.cat = new Cat(env, layers); this.cat.group.position.set(0.60, FLOOR + 0.004, 0.80); this.cat.group.rotation.y = 0.12; this.body.add(this.cat.group);
    this.m4 = new THREE.Matrix4(); this.qq = new THREE.Quaternion(); this.p3 = new THREE.Vector3(); this.s3 = new THREE.Vector3();
  }
  basketGeo() {
    const { r0, r1, h } = BASKET, P = [], N = [], C = [], I = [];
    const tube = (pts, rad, col, closed) => { // 平たい竹ひご
      const n = pts.length, b0 = P.length / 3, K = 6;
      for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], p = pts[i]; const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (!closed && i === 0) t.set(b[0] - p[0], b[1] - p[1], b[2] - p[2]); if (!closed && i === n - 1) t.set(p[0] - a[0], p[1] - a[1], p[2] - a[2]); t.normalize();
        const o = new THREE.Vector3(p[0], 0.0001, p[2]).normalize(), s = new THREE.Vector3().crossVectors(t, o).normalize(); o.crossVectors(s, t);
        for (let k = 0; k < K; k++) { const an = k / K * Math.PI * 2, c = Math.cos(an), q = Math.sin(an); P.push(p[0] + s.x * c * rad[0] + o.x * q * rad[1], p[1] + s.y * c * rad[0] + o.y * q * rad[1], p[2] + s.z * c * rad[0] + o.z * q * rad[1]); const nn = new THREE.Vector3().addScaledVector(s, c * rad[1]).addScaledVector(o, q * rad[0]).normalize(); N.push(nn.x, nn.y, nn.z); const v = col * (0.85 + 0.3 * ((i * 7 + b0) % 5) / 5); C.push(v, v * 0.96, v * 0.9); } }
      for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < K; k++) { const a = b0 + i * K + k, b = b0 + i * K + (k + 1) % K, c = b0 + ((i + 1) % n) * K + k, d = b0 + ((i + 1) % n) * K + (k + 1) % K; I.push(a, c, b, b, c, d); }
    };
    const ribs = 36, rows = 8, seg = ribs * 2;
    const rad = (y) => r0 + (r1 - r0) * (y / h) + 0.010;
    for (let r = 0; r < rows; r++) { const y = 0.006 + (r + 0.5) / rows * (h - 0.012), pts = []; for (let k = 0; k < seg; k++) { const a = k / seg * Math.PI * 2, w = ((k >> 0) & 1 ? 0 : ((k >> 1) + r) & 1 ? 1 : -1) * 0.0042; const q = rad(y) + w; pts.push([Math.cos(a) * q, y, Math.sin(a) * q]); } tube(pts, [0.0046, 0.0016], r % 3 === 1 ? 0.72 : 1.0, true); }
    for (let k = 0; k < ribs; k++) { const a = (k / ribs) * Math.PI * 2, pts = []; for (let i = 0; i <= 5; i++) { const y = i / 5 * h; pts.push([Math.cos(a) * rad(y), y, Math.sin(a) * rad(y)]); } tube(pts, [0.0032, 0.0018], 0.85, false); }
    for (const [y, q, w] of [[h + 0.001, 0.0, 0.0075], [h - 0.012, 0.005, 0.004], [0.004, -0.002, 0.006]]) { const pts = []; for (let k = 0; k < 72; k++) { const a = k / 72 * Math.PI * 2, rr = rad(Math.max(0, y)) + q + 0.0012 * Math.sin(k * 3.0); pts.push([Math.cos(a) * rr, y, Math.sin(a) * rr]); } tube(pts, [w, w * 0.8], 0.8, true); }
    // 底
    const b0 = P.length / 3; P.push(0, 0.004, 0); N.push(0, 1, 0); C.push(0.5, 0.45, 0.4); for (let k = 0; k <= 36; k++) { const a = k / 36 * Math.PI * 2; P.push(Math.cos(a) * r0 * 1.05, 0.004, Math.sin(a) * r0 * 1.05); N.push(0, 1, 0); C.push(0.5, 0.45, 0.4); if (k) I.push(b0, b0 + k + 1, b0 + k); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  }
  peelGeo() {
    const P = [], C = [], I = [], n = 5; const O = [1.0, 0.33, 0.02], W = [0.95, 0.80, 0.52];
    for (let k = 0; k < n; k++) { const a0 = k / n * Math.PI * 2, b = P.length / 3, S = 7;
      for (let i = 0; i <= S; i++) { const t = i / S, r = 0.012 + t * 0.062, w = 0.55 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI * 0.86) * 1.35 * (1 + 0.1 * (k & 1)), y = 0.030 * Math.pow(t, 1.8) * (0.7 + 0.5 * ((k * 3) % 4) / 3) - 0.0 + 0.004;
        for (const q of [-1, 0, 1]) { const a = a0 + q * w * 0.62 * (1 - t * 0.25); P.push(Math.cos(a) * r, y + Math.abs(q) * 0.007 * t, Math.sin(a) * r); C.push(...(Math.abs(q) || i === S ? O : W).map((x, j) => lerp(x, W[j], i === S ? 0 : 0.5))); } }
      for (let i = 0; i < S; i++) for (let q = 0; q < 2; q++) { const o = b + i * 3 + q; I.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  sync(sim) {
    const { m4, qq, p3, s3 } = this, R = sim.R, p = sim.p, o = sim.off;
    this.group.matrixAutoUpdate = false;
    this.group.matrix.set(R[0], R[1], R[2], p[0] + o[0], R[3], R[4], R[5], p[1] + o[1], R[6], R[7], R[8], p[2] + o[2], 0, 0, 0, 1); this.group.matrixWorldNeedsUpdate = true;
    this.body.position.y = sim.susp * 0.55 - 0.045;
    for (const m of sim.mikans.list) {
      const k = m.st === 0 ? MR * 1.04 * this.msc[m.i] : 0; qq.set(...m.q); p3.set(...m.p); this.mikans.setMatrixAt(m.i, m4.compose(p3, qq, s3.set(k, k, k)));
    }
    this.mikans.instanceMatrix.needsUpdate = true;
    this.loose.count = sim.loose.length;
    sim.loose.forEach((o, i) => { const k = MR * 1.05; qq.set(...o.q); p3.set(...o.p); this.loose.setMatrixAt(i, m4.compose(p3, qq, s3.set(k, k, k))); });
    this.loose.instanceMatrix.needsUpdate = true;
  }
}
