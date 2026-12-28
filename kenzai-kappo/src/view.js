// 絵を出すところ。動いているあいだは軽く、止まると重ね描きして、だんだん綺麗になる。
import { openGPU, matterCode, pipeline, FULL, MATTER } from './gpu.js';

const MAX = 18;
const HEAD = 12 * 4;
const FIELD = 96;
export const KIND = { food: 0, blade: 1, handle: 2, board: 3, plate: 4, paste: 5, leaf: 6 };
export const LAMP = [-0.27, -0.06, 0.44]; // いつもの明かり
export const RAKE = [-0.13, 0.35, 0.27]; // 顔を近づけるときの、横からの明かり。きめが見える
export const DISH = { x: -0.12, y: -0.08, w: 0.24, h: 0.16 }; // 焦げと濡れの地図が覆う範囲(m)

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// 1 コマごとのざらつきを、前のコマと混ぜてならす。動いたところは、まわりの色に収めて残像を防ぐ。
const BLEND = `
@group(0) @binding(0) var cur: texture_2d<f32>;
@group(0) @binding(1) var past: texture_2d<f32>;
@group(0) @binding(2) var<uniform> k: vec4f; // 混ぜる割合、収める幅(0 なら収めない)
${FULL}
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let p = vec2i(at.xy); let c = textureLoad(cur, p, 0).rgb; var old = textureLoad(past, p, 0).rgb;
  if (k.y > 0.0) {
    var m = vec3f(0.0); var s = vec3f(0.0); let top = vec2i(textureDimensions(cur)) - 1;
    for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
      let q = min(textureLoad(cur, clamp(p + vec2i(x, y), vec2i(0), top), 0).rgb, vec3f(3.0)); m += q; s += q * q;
    } }
    m /= 25.0; let d = sqrt(max(s / 25.0 - m * m, vec3f(0.0))) * k.y + 0.004;
    old = clamp(old, m - d, m + d);
  }
  return vec4f(mix(old, c, k.x), 1.0);
}`;

const PRESENT = `
@group(0) @binding(0) var img: texture_2d<f32>;
@group(0) @binding(1) var smooth_: sampler;
@group(0) @binding(2) var<uniform> k: vec4f; // 幅、高さ、露出、時刻
${FULL}
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let uv = at.xy / k.xy;
  var c = textureSampleLevel(img, smooth_, uv, 0.0).rgb;
  let near = 2.2 / vec2f(textureDimensions(img));
  var glow = vec3f(0.0);
  for (var i = 0; i < 8; i++) { let a = f32(i) * 0.785; glow += max(textureSampleLevel(img, smooth_, uv + vec2f(cos(a), sin(a)) * near * 2.5, 0.0).rgb - 0.9, vec3f(0.0)); }
  c = (c + glow * 0.02) * k.z;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2));
  let q = uv - 0.5;
  c *= 1.0 - 0.55 * dot(q, q);
  let n = fract(sin(dot(at.xy + k.w, vec2f(12.9898, 78.233))) * 43758.5453) - 0.5;
  return vec4f(c + n * 0.012, 1.0);
}`;

const BAKE = `
struct K { size: vec4f, tint: vec4f };
@group(0) @binding(0) var<uniform> k: K;
${FULL}
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  var a: SolidAt;
  let uv = at.xy / k.size.xy;
  let plank = floor(uv.y * k.size.w);
  a.half_ = vec3f(1.0, 0.07, 0.015);
  a.p = vec3f((uv.x - 0.5) * k.size.z, (fract(uv.y * k.size.w) - 0.5) * 0.14, 0.015);
  a.n = vec3f(0.0, 0.0, 1.0); a.seed = u32(k.tint.w) + u32(plank); a.px = k.size.z / k.size.x; a.tint = vec3f(1.0);
  let l = mat_look(a);
  let gap = smoothstep(0.0, 0.004, min(fract(uv.y * k.size.w), 1.0 - fract(uv.y * k.size.w)));
  return vec4f(l.albedo * k.tint.rgb * mix(0.55, 1.0, gap), 1.0);
}`;
const SHRINK = `
@group(0) @binding(0) var img: texture_2d<f32>;
@group(0) @binding(1) var smooth_: sampler;
${FULL}
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  return textureSampleLevel(img, smooth_, at.xy * 2.0 / vec2f(textureDimensions(img)), 0.0);
}`;

export class View {
  static async open(canvas) {
    const v = new View();
    v.canvas = canvas;
    Object.assign(v, await openGPU(canvas));
    const { device } = v;
    device.lost.then((e) => { if (e.reason !== 'destroyed') v.onlost?.(e.message); });
    v.scene = await (await fetch(new URL('./scene.wgsl', import.meta.url))).text();
    v.data = new Float32Array(HEAD + MAX * 20);
    v.uniform = device.createBuffer({ size: v.data.byteLength, usage: 0x48 });
    v.blendBuf = device.createBuffer({ size: 16, usage: 0x48 });
    v.endBuf = device.createBuffer({ size: 16, usage: 0x48 });
    v.linear = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'mirror-repeat', addressModeV: 'mirror-repeat' });
    v.clamp = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    v.spots = device.createTexture({ size: [FIELD, FIELD], format: 'rg8unorm', usage: 0x06 });
    v.spotBytes = new Uint8Array(FIELD * FIELD * 2);
    v.burnt = new Float32Array(FIELD * FIELD);
    v.soaked = new Float32Array(FIELD * FIELD);
    v.planks = device.createTexture({ size: [1024, 512, 2], format: 'rgba8unorm-srgb', usage: 0x16, mipLevelCount: 9 });
    v.layout = device.createBindGroupLayout({ entries: [
      { binding: 0, visibility: 3, buffer: {} },
      { binding: 2, visibility: 2, texture: {} },
      { binding: 3, visibility: 2, texture: { viewDimension: '2d-array' } },
      { binding: 4, visibility: 2, sampler: {} },
    ] });
    v.pipes = new Map();
    [v.present, v.blend] = await Promise.all([pipeline(device, PRESENT, [v.format]), pipeline(device, BLEND, ['rgba16float'])]);
    v.scale = 1; v.still = 0; v.frame = 0; v.slow = 0;
    v.prims = [];
    v.cam = { eye: [0, -0.3, 0.26], at: [0, 0, 0.01], fov: 32, open: 0 };
    v.look = { matter: 'drywall', tint: [0.72, 0.69, 0.63], seed: 5, whole: [0.075, 0.035, 0.02], burn: 0, wet: 0, wear: 0, coarse: 1, exposure: 1 };
    v.glow = [0, 0, 0, 0];
    v.table = -0.03; v.lamp = [...LAMP];
    v.edge = -9; v.knife = -9; // まな板の焼き目の起点と、包丁の真下の線。-9 なら描かない
    v.bake();
    return v;
  }

  /** 材料の準備。1 種類 1〜4 秒かかるので、使う前に呼んでおく。 */
  ready(name) {
    if (!this.pipes.has(name)) {
      const job = matterCode(name).then((m) => pipeline(this.device, `${m}\n${FULL}\n${this.scene}`, ['rgba16float'],
        this.device.createPipelineLayout({ bindGroupLayouts: [this.layout] }))).then((p) => { job.done = p; return p; });
      this.pipes.set(name, job);
    }
    return this.pipes.get(name);
  }

  // まな板と台の木目を、一度だけ絵にしておく。
  async bake() {
    const { device } = this;
    const [wood, shrink] = await Promise.all([
      matterCode('pine').then((m) => pipeline(device, `${m}\n${BAKE}`, ['rgba8unorm-srgb'])),
      pipeline(device, SHRINK, ['rgba8unorm-srgb']),
    ]);
    const e = device.createCommandEncoder();
    const draw = (pipe, layer, level, entries) => {
      const pass = e.beginRenderPass({ colorAttachments: [{ view: this.planks.createView({ dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1, baseMipLevel: level, mipLevelCount: 1 }), loadOp: 'clear', storeOp: 'store' }] });
      pass.setPipeline(pipe);
      pass.setBindGroup(0, device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries }));
      pass.draw(3); pass.end();
    };
    [[1024, 512, 0.62, 2, 0.80, 0.71, 0.60, 41], [1024, 512, 1.1, 4, 0.17, 0.115, 0.085, 11]].forEach((k, layer) => {
      const buffer = device.createBuffer({ size: 32, usage: 0x48 });
      device.queue.writeBuffer(buffer, 0, new Float32Array(k));
      draw(wood, layer, 0, [{ binding: 0, resource: { buffer } }]);
      for (let m = 1; m < 9; m++) {
        draw(shrink, layer, m, [{ binding: 0, resource: this.planks.createView({ dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1, baseMipLevel: m - 1, mipLevelCount: 1 }) }, { binding: 1, resource: this.clamp }]);
      }
    });
    device.queue.submit([e.finish()]);
    this.still = 0;
  }

  // ---- 焦げと濡れの地図 ----
  clearSpots() { this.burnt.fill(0); this.soaked.fill(0); this.sendSpots(); }
  dab(map, x, y, r, amount, max = 1) {
    const cx = (x - DISH.x) / DISH.w * FIELD; const cy = (y - DISH.y) / DISH.h * FIELD;
    const rx = r / DISH.w * FIELD; const ry = r / DISH.h * FIELD;
    for (let j = Math.max(0, Math.floor(cy - 2.5 * ry)); j < Math.min(FIELD, cy + 2.5 * ry); j++) {
      for (let i = Math.max(0, Math.floor(cx - 2.5 * rx)); i < Math.min(FIELD, cx + 2.5 * rx); i++) {
        const d = ((i + 0.5 - cx) / rx) ** 2 + ((j + 0.5 - cy) / ry) ** 2;
        const k = j * FIELD + i;
        map[k] = Math.min(max, map[k] + amount * Math.exp(-d));
      }
    }
    this.sendSpots();
  }
  sample(map, x, y) {
    const i = Math.floor((x - DISH.x) / DISH.w * FIELD); const j = Math.floor((y - DISH.y) / DISH.h * FIELD);
    return i < 0 || j < 0 || i >= FIELD || j >= FIELD ? 0 : map[j * FIELD + i];
  }
  sendSpots() {
    for (let i = 0; i < FIELD * FIELD; i++) { this.spotBytes[i * 2] = this.burnt[i] * 255; this.spotBytes[i * 2 + 1] = this.soaked[i] * 255; }
    this.device.queue.writeTexture({ texture: this.spots }, this.spotBytes, { bytesPerRow: FIELD * 2 }, [FIELD, FIELD]);
    this.still = 0;
  }

  // ---- カメラ ----
  basis() {
    const { eye, at, fov } = this.cam;
    const fwd = norm(sub(at, eye)); const right = norm(cross(fwd, [0, 0, 1])); const up = cross(right, fwd);
    const aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
    let focal = 1 / Math.tan(fov * Math.PI / 360);
    if (aspect < 1.25) focal *= Math.max(0.42, aspect / 1.25); // 縦長の画面では引く
    return { fwd, right, up, focal, aspect };
  }
  /** 画面の点(0..1)から、高さ z の面の上の点へ。 */
  toPlane(sx, sy, z) {
    const b = this.basis(); const { eye } = this.cam;
    const x = (sx * 2 - 1) * b.aspect; const y = 1 - sy * 2;
    const d = [0, 1, 2].map((i) => b.fwd[i] * b.focal + b.right[i] * x + b.up[i] * y);
    const t = (z - eye[2]) / d[2];
    return [eye[0] + d[0] * t, eye[1] + d[1] * t, z];
  }
  /** 世界の点から、画面の点(0..1)へ。 */
  toScreen(p) {
    const b = this.basis(); const q = sub(p, this.cam.eye); const w = dot(q, b.fwd);
    return [(dot(q, b.right) / w * b.focal / b.aspect + 1) / 2, (1 - dot(q, b.up) / w * b.focal) / 2, 1 / w];
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr)); const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    const k = Math.min(1, Math.sqrt(2.3e6 / (w * h))) * this.scale;
    const sw = Math.max(2, Math.round(w * k)); const sh = Math.max(2, Math.round(h * k));
    if (this.tw === sw && this.th === sh) return;
    this.tw = sw; this.th = sh; this.still = 0; this.fresh = true;
    this.bufs?.forEach((t) => t.destroy());
    this.bufs = [0, 1, 2].map(() => this.device.createTexture({ size: [sw, sh], format: 'rgba16float', usage: 0x14 })); // 今のコマ、ならした絵 2 枚
    this.group = this.device.createBindGroup({ layout: this.layout, entries: [
      { binding: 0, resource: { buffer: this.uniform } },
      { binding: 2, resource: this.spots.createView() },
      { binding: 3, resource: this.planks.createView({ dimension: '2d-array' }) },
      { binding: 4, resource: this.linear },
    ] });
    this.blends = [1, 2].map((i) => this.device.createBindGroup({ layout: this.blend.getBindGroupLayout(0), entries: [
      { binding: 0, resource: this.bufs[0].createView() }, { binding: 1, resource: this.bufs[i].createView() }, { binding: 2, resource: { buffer: this.blendBuf } },
    ] }));
    this.ends = this.bufs.slice(1).map((t) => this.device.createBindGroup({ layout: this.present.getBindGroupLayout(0), entries: [
      { binding: 0, resource: t.createView() }, { binding: 1, resource: this.clamp }, { binding: 2, resource: { buffer: this.endBuf } },
    ] }));
  }

  /** 1 コマ描く。何も変わらず十分に綺麗になったら、描くのを休む。 */
  render(now) {
    const pipe = this.ready(this.look.matter).done;
    if (!pipe) return false;
    this.resize();
    const { data: d, cam, look } = this;
    const b = this.basis();
    const n = Math.min(MAX, this.prims.length);
    const old = this.key; const id = MATTER[look.matter][0];
    d.set([...cam.eye, cam.open], 0);
    d.set([...b.right, cam.focus ?? Math.hypot(...sub(cam.at, cam.eye))], 4);
    d.set([...b.up, 2 / b.focal / this.th], 8);
    d.set([...b.fwd, b.focal], 12);
    d.set([this.tw, this.th, 0, 0], 16);
    d.set([...this.lamp, 0.05], 20);
    d.set(this.glow, 24);
    d.set([...look.tint, look.seed], 28);
    d.set([...look.whole, look.coarse], 32);
    d.set([look.burn, look.wet, look.wear, n], 36);
    d.set([DISH.x, DISH.y, 1 / DISH.w, 1 / DISH.h], 40);
    d.set([this.table, this.edge, this.knife, id], 44);
    this.prims.slice(0, n).forEach((p, i) => this.pack(d, HEAD + i * 20, p));
    this.key = d.slice(0, HEAD + n * 20);
    const same = old && old.length === this.key.length && old.every((x, i) => x === this.key[i]);
    // カメラが動いたら残像を短く、物だけ動くときは長めに。
    const moved = !old || [0, 1, 2, 4, 5, 6, 12, 13, 14].some((i) => Math.abs(old[i] - this.key[i]) > 1e-6);
    this.still = same ? this.still + 1 : 0;
    if (this.still > 90) return true;
    this.frame++;
    const mix = this.fresh ? 1 : this.still ? Math.max(1 / (this.still + 8), 1 / 90) : moved ? 0.30 : 0.09;
    this.fresh = false;
    d[18] = this.frame % 4096;
    const { queue } = this.device;
    queue.writeBuffer(this.uniform, 0, d, 0, HEAD + n * 20);
    queue.writeBuffer(this.blendBuf, 0, new Float32Array([mix, this.still > 3 ? 0 : moved ? 0.9 : 1.3, 0, 0]));
    queue.writeBuffer(this.endBuf, 0, new Float32Array([this.canvas.width, this.canvas.height, look.exposure, (now ?? 0) % 1000]));
    const to = this.frame % 2; const e = this.device.createCommandEncoder();
    const pass = (target, pipe_, group) => {
      const q = e.beginRenderPass({ colorAttachments: [{ view: target.createView(), loadOp: 'clear', storeOp: 'store' }] });
      q.setPipeline(pipe_); q.setBindGroup(0, group); q.draw(3); q.end();
    };
    pass(this.bufs[0], pipe, this.group);
    pass(this.bufs[1 + to], this.blend, this.blends[1 - to]);
    pass(this.context.getCurrentTexture(), this.present, this.ends[to]);
    queue.submit([e.finish()]);
    this.pace();
    return true;
  }

  // 重い PC では、描く細かさを下げて速さを保つ。
  pace() {
    if (this.timing) return;
    this.timing = true;
    const t = performance.now();
    this.device.queue.onSubmittedWorkDone().then(() => {
      this.timing = false;
      const ms = performance.now() - t;
      this.ms = (this.ms ?? ms) * 0.9 + ms * 0.1;
      if (document.hidden) return;
      this.slow = this.ms > 19 ? this.slow + 1 : this.ms < 6 ? this.slow - 0.25 : this.slow * 0.98;
      if (this.slow > 24 && this.scale > 0.4) { this.scale = Math.max(0.4, this.scale * 0.8); this.slow = 0; }
      if (this.slow < -60 && this.scale < 1) { this.scale = Math.min(1, this.scale * 1.12); this.slow = 0; }
    });
  }

  pack(d, o, p) {
    // rot: x(左右の倒れ)は y 軸まわり、turn は z 軸まわり、tip は x 軸まわり
    const [cl, sl] = [Math.cos(p.lean ?? 0), Math.sin(p.lean ?? 0)];
    const [ct, st] = [Math.cos(p.turn ?? 0), Math.sin(p.turn ?? 0)];
    const [cp, sp] = [Math.cos(p.tip ?? 0), Math.sin(p.tip ?? 0)];
    // 部品の軸を世界で表したもの
    const spin = (v) => { const [x, y, z] = v; const y1 = y * cp - z * sp; const z1 = y * sp + z * cp; const x2 = x * cl + z1 * sl; const z2 = -x * sl + z1 * cl; return [x2 * ct - y1 * st, x2 * st + y1 * ct, z2]; };
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((ax, i) => { const a = spin(ax); d.set([...a, -dot(a, p.pos)], o + i * 4); });
    d.set([...p.half, p.kind], o + 12);
    d.set([...(p.off ?? [0, 0, 0]), p.kind === KIND.food ? this.look.cut ?? 1 : 1], o + 16);
  }
}
