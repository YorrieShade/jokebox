// SPDX-License-Identifier: MPL-2.0
// 下の対応表(MATTER)は、MapSynth の solid.wgsl にある材料ごとの分岐を写したもの。
// WebGPU の準備と、MapSynth の材料シェーダーの組み立て。
// vendor/mapsynth/ のファイルは手を加えずに置き、使う材料だけを残す書き換えを、読み込んだあとにここで行う。
// (27 種類を全部入れたまま組み立てると、最初の準備に 30 秒以上かかることがある)

const wood = (kind, coat) => `let w = solid_wood(${kind}, a.seed, a.half_.z, a.px, p);
    if (a.face != SOLID_FINISHED) { return solid_worked(a, p, w); }
    return ${coat};`;

export const MATTER = {
  pine: [0, wood('solid_pine()', 'solid_worked(a, p, w)')],
  osb: [5, 'return solid_osb(a, p);'],
  drywall: [6, 'return solid_drywall(a, p);'],
  brick: [7, 'return solid_brick(a, p);'],
  mortar: [8, 'return solid_mortar(a, p);'],
  concrete: [9, 'return solid_concrete(a, p);'],
  tile: [11, 'return solid_tile(a, p);'],
  batt: [12, 'return solid_batt(a, p);'],
  carpet: [13, 'return solid_carpet(a, p);'],
  granite: [16, 'return solid_granite(a, p);'],
  steel: [22, 'return solid_metal(a, p);'],
  stone: [25, 'return solid_stone(a, p);'],
  floorboard: [26, 'return solid_floorboard(a, p);'],
};

let source;
async function text(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.text();
}

export function loadMatter() {
  source ??= Promise.all(['tools', 'solid'].map((f) => text(new URL(`../vendor/mapsynth/${f}.wgsl`, import.meta.url))));
  return source;
}

function swap(s, from, to) {
  if (!s.includes(from)) throw new Error(`MapSynth の形が変わっています: ${from}`);
  return s.replace(from, to);
}

/** 指定した材料だけが入った WGSL。`mat_look(SolidAt) -> SolidLook` が使える。 */
export async function matterCode(...names) {
  const [tools, solid] = await loadMatter();
  const list = names.map((n) => MATTER[n]);
  let s = swap(solid, 'fn solid_plain(', 'fn solid_plain_all(');
  s = swap(s, 'fn solid_raw(', `fn solid_plain(a: SolidAt, p: vec3f) -> SolidRaw {
  switch a.matter { ${list.slice(1).map(([id, body]) => `case ${id}u: { ${body} }`).join('\n')} default: { ${list[0][1]} } }
}
fn solid_raw(`);
  if (list.length === 1) s = swap(s, 'let m = a.matter;', `let m = ${list[0][0]}u;`);
  // solid_look と同じ計算を、ループで書いたもの。組み立てが半分ほどの時間で済む。
  return `${tools}\n${s}
fn mat_look(a: SolidAt) -> SolidLook {
  let e = max(a.px, 0.00012);
  let t = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(a.n.x) < 0.8);
  let u = normalize(t - a.n * dot(t, a.n));
  let v = cross(a.n, u);
  var c = vec3f(0.0); var r = 0.0; var h = vec3f(0.0);
  for (var i = 0; i < 3; i++) {
    let w = solid_raw(a, a.p + (u * f32(i == 1) + v * f32(i == 2)) * e);
    if (i == 0) { c = w.c; r = w.r; }
    h[i] = w.h;
  }
  return SolidLook(clamp(c, vec3f(0.003), vec3f(0.92)), normalize(a.n - u * (h.y - h.x) / e - v * (h.z - h.x) / e),
    clamp(r, 0.04, 1.0), h.x, solid_metalness(a));
}
`;
}

export class NoGPU extends Error {}

export async function openGPU(canvas) {
  if (!navigator.gpu) throw new NoGPU('WebGPU が無い');
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new NoGPU('使えるグラフィックが見つからない');
  const device = await adapter.requestDevice();
  const context = canvas.getContext('webgpu');
  if (!context) throw new NoGPU('画面を用意できない');
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'opaque' });
  return { device, context, format };
}

export const FULL = `
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export async function pipeline(device, code, formats, layout = 'auto') {
  const module = device.createShaderModule({ code });
  const bad = (await module.getCompilationInfo()).messages.filter((m) => m.type === 'error');
  if (bad.length) throw new Error(bad.map((m) => `${m.lineNum}: ${m.message}`).join('\n'));
  return device.createRenderPipelineAsync({
    layout, vertex: { module }, fragment: { module, targets: formats.map((format) => ({ format })) },
  });
}
