// 旗門・ゴール・山小屋・防護ネット・リフト
import * as THREE from 'three';
import { U, dyn, SUN, v3, inject } from './common.js';
import { snowMaterial } from './snow.js';
import { canvasTex, makeWood } from './textures.js';
import { FINISH, TORII } from '../sim/course.js';
import { roundedBox } from './kotatsu.js';
import { rng, noise2 } from '../noise.js';

const FONT = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP","Noto Serif CJK JP",serif', GO = '"Hiragino Kaku Gothic ProN","Yu Gothic Medium","Yu Gothic","Noto Sans JP","Noto Sans CJK JP",sans-serif';
const roundedBoxLong = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d, 24, 3, 3), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i) / d * 2; if (P.getY(i) > 0) P.setY(i, P.getY(i) * (1 - 0.55 * z * z)); } return g; };
export class Props {
  constructor(course) {
    this.c = course; this.group = new THREE.Group(); const G = this.group; this.shadowGeos = [];
    // 旗門: しなるポール2本と、風を受ける旗
    this.poles = new THREE.InstancedMesh((() => { const g = new THREE.CylinderGeometry(0.016, 0.018, 1.9, 8, 6); g.translate(0, 0.95, 0); return g; })(), this.lit({ roughness: 0.4 }), course.gates.length * 4);
    const fg = new THREE.PlaneGeometry(0.75, 0.62, 10, 6); fg.translate(0, 1.42, 0);
    const fm = this.lit({ roughness: 0.75, side: THREE.DoubleSide }, 'flag', 'transformed.z += sin(position.x*7.0-uTime*9.0+instanceMatrix[3].x)*0.035*(1.0-pow(abs(position.x)/0.375,2.0)) + 0.07*(1.0-pow(abs(position.x)/0.375,2.0));', 0.5);
    this.flags = new THREE.InstancedMesh(fg, fm, course.gates.length * 2);
    const col = [new THREE.Color(0.78, 0.035, 0.03), new THREE.Color(0.03, 0.10, 0.62)]; let k = 0, f = 0;
    for (const g of course.gates) for (const p of g.poles) { for (let j = 0; j < 2; j++) this.poles.setColorAt(k++, col[g.color]); this.flags.setColorAt(f++, col[g.color]); }
    for (const m of [this.poles, this.flags]) { m.frustumCulled = false; m.castShadow = true; G.add(m); }
    this.poseGates(0, true);
    this.finish(); this.torii(); this.hut(); this.nets(); this.lift();
  }
  lit(o, key = 'lit', vMain = '', wrap = 0.12) {
    const m = new THREE.MeshStandardMaterial({ ...o }); m.onBeforeCompile = (s) => { s.uniforms.uTime = U.uTime; inject(s, { vPars: 'uniform float uTime;\n', vMain, fEmis: `{ vec3 Ls=normalize((viewMatrix*vec4(${v3(SUN)},0.0)).xyz); totalEmissiveRadiance += diffuseColor.rgb*vec3(1.0,0.55,0.28)*${wrap.toFixed(2)}*2.0*saturate(0.6+0.4*abs(dot(normal,Ls))); }` }); }; m.customProgramCacheKey = () => 'p' + key + wrap; return m;
  }
  poseGates(t, force) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), ax = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), p3 = new THREE.Vector3(), off = new THREE.Vector3(); let k = 0, f = 0, ch = force;
    for (const g of this.c.gates) for (const p of g.poles) {
      let a = 0; if (p.hit !== undefined) { const e = t - p.hit; if (e >= 0 && e < 5) { a = 1.35 * Math.exp(-e * 1.5) * Math.cos(e * 8.5) * Math.min(1, e * 14 + 0.2); ch = true; } }
      const l = Math.hypot(p.dx || 0, p.dz || 1) || 1; ax.set((p.dz || 0) / l, 0, -(p.dx || 0) / l); q.setFromAxisAngle(ax, a);
      for (const s of [-1, 1]) { off.set(s * 0.375, 0, 0); this.poles.setMatrixAt(k++, m.compose(p3.set(p.x + off.x, this.c.height(p.x + off.x, p.z) - 0.1, p.z), q, one)); }
      this.flags.setMatrixAt(f++, m.compose(p3.set(p.x, p.y - 0.1, p.z), q, one));
    }
    if (ch) this.poles.instanceMatrix.needsUpdate = this.flags.instanceMatrix.needsUpdate = true;
  }
  finish() {
    const c = this.c, d = FINISH, cx = c.cx(d), w = 11.5, G = new THREE.Group(); G.position.set(cx, 0, -d); this.group.add(G);
    const wd = this.lit({ color: 0x5d3a22, roughness: 0.8 }, 'w'), y0 = c.height(cx - w, -d), y1 = c.height(cx + w, -d), top = Math.max(y0, y1) + 5.0;
    for (const [s, y] of [[-1, y0], [1, y1]]) for (const o of [0, 0.7]) { const h = top - y + 0.5, m = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, h, 12), wd); m.position.set(s * (w + o), y + h / 2 - 0.5, 0); m.castShadow = true; G.add(m); }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, w * 2 + 2.6, 12), wd); beam.rotation.z = Math.PI / 2; beam.position.y = top - 0.15; G.add(beam);
    const sm = snowMaterial('generic'), cap = new THREE.Mesh(roundedBox(w * 2 + 2.4, 0.16, 0.24, 0.08, 4), sm); cap.position.y = top; G.add(cap);
    const tex = canvasTex(2048, 192, (g, W, H) => { g.fillStyle = '#efe9dc'; g.fillRect(0, 0, W, H); g.fillStyle = '#9d1c20'; g.fillRect(0, 0, W, 12); g.fillRect(0, H - 12, W, 12); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1b1b22'; g.font = `700 118px ${FONT}`; g.fillText('ゴ ー ル', W / 2, H / 2 + 4); g.font = `600 52px ${GO}`; for (const x of [0.17, 0.83]) { g.fillText('みかん山スキー場', W * x, H / 2 + 2); } }, { repeat: false });
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.75, 1.62, 60, 6), this.lit({ map: tex, roughness: 0.8, side: THREE.DoubleSide }, 'ban', 'transformed.z += (sin(position.x*1.3-uTime*2.4)*0.09+sin(position.x*3.7+uTime*3.9)*0.03)*(0.3+0.7*(0.5-uv.y));', 0.35)); ban.position.set(0, top - 1.15, 0.02);
    const b2 = ban.clone(); b2.rotation.y = Math.PI; b2.position.z = -0.03; ban.material.side = THREE.FrontSide; G.add(ban, b2);
    this.finishTop = top;
  }
  torii() { // 朱い鳥居の並ぶ道。低い日ざしが縞になる
    const c = this.c, red = this.lit({ color: 0xc23a18, roughness: 0.62 }, 'tr', '', 0.10), blk = this.lit({ color: 0x17120f, roughness: 0.7 }, 'tb'), sm = snowMaterial('generic'), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const parts = []; const w = TORII[0].half, H = TORII[0].h, put = (g, m, x, y, z = 0, rz = 0) => { g.rotateZ(rz); g.translate(x, y, z); parts.push([g, m]); };
    for (const s of [-1, 1]) { put(new THREE.CylinderGeometry(0.17, 0.20, H + 0.7, 14), red, s * (w - 0.10), H / 2 - 0.35, 0, s * 0.035); put(new THREE.CylinderGeometry(0.225, 0.24, 0.75, 14), blk, s * w, 0.2); }
    put(new THREE.BoxGeometry(w * 2 + 0.5, 0.26, 0.17), red, 0, H * 0.79); put(new THREE.BoxGeometry(0.26, 0.55, 0.12), red, 0, H * 0.89);
    const bow = (g) => { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i); P.setY(i, P.getY(i) + 0.010 * x * x); } g.computeVertexNormals(); return g; };
    put(bow(new THREE.BoxGeometry(w * 2 + 1.9, 0.26, 0.28, 24)), red, 0, H); put(bow(new THREE.BoxGeometry(w * 2 + 2.3, 0.17, 0.40, 24)), blk, 0, H + 0.21); put(bow(roundedBoxLong(w * 2 + 2.2, 0.17, 0.42)), sm, 0, H + 0.36);
    for (const [g, m] of parts) { const im = new THREE.InstancedMesh(g, m, TORII.length); TORII.forEach((t, i) => { const x = c.cx(t.d) + t.off, a = Math.atan2(c.cx(t.d + 2) - c.cx(t.d - 2), 4), y = Math.min(c.height(x - w, -t.d), c.height(x + w, -t.d)); M.compose(new THREE.Vector3(x, y, -t.d), q.setFromEuler(e.set(0, -a, 0)), new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, M); if (m !== sm) this.shadowGeos.push({ geo: g, matrix: M.clone() }); }); im.computeBoundingSphere(); this.group.add(im); }
  }
  hut() { // ゴール先の山小屋。窓に明かり
    const c = this.c, d = 872, off = 24, x = c.cx(d) + off, y = c.height(x, -d) + 0.1, G = new THREE.Group(); G.position.set(x, y, -d); G.rotation.y = -0.42; this.group.add(G);
    const wood = makeWood(512, 256); wood.map.wrapS = wood.map.wrapT = THREE.RepeatWrapping; wood.map.repeat.set(1.2, 2.2);
    const wall = this.lit({ map: wood.map, color: 0x8a6a50, roughness: 0.85 }, 'wall'), dk = this.lit({ color: 0x2c1c12, roughness: 0.9 }, 'w'), sm = snowMaterial('generic');
    const add = (g, m, X, Y, Z, p = G) => { const o = new THREE.Mesh(g, m); o.position.set(X, Y, Z); p.add(o); return o; };
    add(new THREE.BoxGeometry(8, 3.2, 5.6), wall, 0, 1.4, 0);
    const gable = new THREE.Shape([new THREE.Vector2(-2.8, 0), new THREE.Vector2(2.8, 0), new THREE.Vector2(0, 2.5)]), gg = new THREE.ExtrudeGeometry(gable, { depth: 7.9, bevelEnabled: false }); gg.rotateY(Math.PI / 2); gg.translate(-3.95, 0, 0); add(gg, wall, 0, 3.0, 0);
    for (const s of [-1, 1]) { const r = add(roundedBox(9.4, 0.14, 4.35, 0.05, 2), dk, 0, 4.18, s * 1.72); r.rotation.x = s * 0.73; const sn = add(roundedBox(9.5, 0.62, 4.45, 0.28, 6), sm, 0, 4.52, s * 1.80); sn.rotation.x = s * 0.73; }
    const win = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.55, 0.5) });
    for (const [X, Z, r] of [[-2.4, 2.83, 0], [0.4, 2.83, 0], [-4.03, 0.4, -Math.PI / 2]]) { const w = new THREE.Group(); w.position.set(X, 1.75, Z); w.rotation.y = r; G.add(w); add(new THREE.PlaneGeometry(1.35, 1.05), win, 0, 0, 0, w); for (const q of [-0.68, 0, 0.68]) add(new THREE.BoxGeometry(0.07, 1.15, 0.07), dk, q, 0, 0.02, w); for (const q of [-0.54, 0, 0.54]) add(new THREE.BoxGeometry(1.42, 0.07, 0.07), dk, 0, q, 0.02, w); add(roundedBox(1.6, 0.14, 0.2, 0.06, 3), sm, 0, -0.56, 0.08, w); }
    add(new THREE.BoxGeometry(1.0, 2.1, 0.12), dk, 2.8, 0.95, 2.82); add(new THREE.BoxGeometry(0.62, 1.5, 0.62), this.lit({ color: 0x6b625c, roughness: 0.95 }, 'st'), 2.1, 6.1, -0.9); add(roundedBox(0.76, 0.2, 0.76, 0.08, 3), sm, 2.1, 6.9, -0.9);
    this.chimney = new THREE.Vector3(2.1, 7.1, -0.9).applyEuler(G.rotation).add(G.position);
    G.updateMatrixWorld(true); const b = new THREE.BoxGeometry(8.6, 4.2, 5.8); b.translate(0, 2.1, 0); this.shadowGeos.push({ geo: b, matrix: G.matrixWorld.clone() }, { geo: gg, matrix: G.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(0, 3.0, 0)) });
  }
  nets() { // オレンジの防護ネット
    const tex = canvasTex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#e2521c'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); }, { aniso: 4 });
    const m = this.lit({ map: tex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8 }, 'net', '', 0.4), pm = this.lit({ color: 0xc8481c, roughness: 0.6 }, 'np', '', 0.3), posts = []; const c = this.c;
    for (const [d0, d1, s] of [[92, 152, 1], [178, 232, -1], [336, 430, 1], [520, 590, -1]]) {
      const P = [], UV = [], I = []; let n = 0; for (let d = d0; d <= d1; d += 1.5) { const off = s * (c.width(d) + 2.6 + 0.4 * Math.sin(d * 0.2)), x = c.cx(d) + off, y = c.height(x, -d); const sag = 0.06 * Math.sin((d - d0) / 6 * Math.PI) ** 2; P.push(x, y - 0.1, -d, x + 0.02 * s, y + 1.55 - sag, -d); UV.push((d - d0) / 0.24, 0, (d - d0) / 0.24, 1.65 / 0.24); if (n) I.push(n * 2 - 2, n * 2, n * 2 - 1, n * 2 - 1, n * 2, n * 2 + 1); if (n % 4 === 0) posts.push([x, y, -d]); n++; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); this.group.add(new THREE.Mesh(g, m));
    }
    const pg = new THREE.CylinderGeometry(0.022, 0.022, 1.85, 6); pg.translate(0, 0.85, 0); const im = new THREE.InstancedMesh(pg, pm, posts.length), M = new THREE.Matrix4(); posts.forEach((p, i) => im.setMatrixAt(i, M.makeTranslation(...p))); im.computeBoundingSphere(); this.group.add(im);
  }
  lift() { // 左の斜面を登るリフト（いまは止まっている）
    const c = this.c, st = this.lit({ color: 0x6d757c, roughness: 0.6, metalness: 0.3 }, 'steel'), seat = this.lit({ color: 0x7d2a20, roughness: 0.6 }, 'seat', '', 0.2), sm = snowMaterial('generic'), tops = [], R = rng(8);
    const offAt = (d) => -(23 + 6 * Math.sin(d * 0.004)); const cyl = (r, h) => new THREE.CylinderGeometry(r, r, h, 10);
    for (let d = 30; d <= 830; d += 72) { const x = c.cx(0) + offAt(d) + c.cx(d) * 0.3, y = c.height(x, -d), G = new THREE.Group(), H = 8.5; G.position.set(x, y, -d); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, H, 12), st); p.position.y = H / 2 - 0.3; const a = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.26, 0.26), st); a.position.y = H - 0.4; const s = new THREE.Mesh(roundedBox(4.7, 0.16, 0.32, 0.07, 3), sm); s.position.y = H - 0.2; G.add(p, a, s); for (const q of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 1.5), st); w.position.set(q * 2.1, H - 0.1, 0); G.add(w); } this.group.add(G); tops.push(new THREE.Vector3(x, y + H + 0.05, -d)); }
    const P = [], chairs = []; const w = 0.018;
    for (const s of [-1, 1]) for (let i = 0; i < tops.length - 1; i++) { const a = tops[i], b = tops[i + 1]; let last = null; for (let k = 0; k <= 12; k++) { const t = k / 12, p = a.clone().lerp(b, t); p.y -= 1.5 * 4 * t * (1 - t); p.x += s * 2.1; if (last) for (const [u, v] of [[last, 1], [last, -1], [p, 1], [last, -1], [p, -1], [p, 1]]) P.push(u.x, u.y + v * w, u.z); last = p; if (k % 3 === 1 && R() < 0.95) chairs.push(p.clone()); } }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); cg.computeVertexNormals(); this.group.add(new THREE.Mesh(cg, this.lit({ color: 0x23262b, roughness: 0.6, side: THREE.DoubleSide }, 'cb')));
    const parts = [[new THREE.BoxGeometry(0.045, 2.0, 0.045), 0, -1.0, 0], [new THREE.BoxGeometry(1.15, 0.06, 0.45), 0, -2.0, 0.05], [new THREE.BoxGeometry(1.15, 0.45, 0.05), 0, -1.7, 0.28]], snow = [[roundedBox(1.12, 0.13, 0.42, 0.06, 3), 0, -1.91, 0.03]];
    const M = new THREE.Matrix4(); for (const [L, m] of [[parts, seat], [snow, sm]]) for (const [g, x, y, z] of L) { g.translate(x, y, z); const im = new THREE.InstancedMesh(g, m, chairs.length); chairs.forEach((p, i) => im.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z))); im.computeBoundingSphere(); this.group.add(im); }
    this.liftX = (d) => c.cx(0) + offAt(d) + c.cx(d) * 0.3;
  }
}
