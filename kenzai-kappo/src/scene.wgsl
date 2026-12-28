// まな板とお皿の上の世界。形はすべて箱と楕円体で、食材の見た目だけ MapSynth の mat_look に任せる。
struct Prim {
  a: vec4f, b: vec4f, c: vec4f, // 世界 -> 部品の座標(3 行)
  s: vec4f,                     // 半分の大きさ、種類
  o: vec4f,                     // 元のかたまりの中での位置、切り口の種類
};
struct U {
  eye: vec4f,    // 位置、絞り
  right: vec4f,  // 向き、ピント距離
  up: vec4f,     // 向き、1 画素の角度
  fwd: vec4f,    // 向き、焦点距離
  size: vec4f,   // 幅、高さ、コマ数
  lamp: vec4f,   // 位置、半径
  glow: vec4f,   // 炎の位置、強さ
  tint: vec4f,   // 食材の色、種
  whole: vec4f,  // かたまりの半分の大きさ、粗さの倍率
  state: vec4f,  // 焦げ、濡れ、年季、部品の数
  field: vec4f,  // 焦げと濡れの地図の範囲
  misc: vec4f,   // 台の高さ、食材の右端、包丁の真下(どちらも -9 で無し)、材料の番号
  prims: array<Prim, 18>,
};
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(2) var spots: texture_2d<f32>;
@group(0) @binding(3) var planks: texture_2d_array<f32>;
@group(0) @binding(4) var smooth_: sampler;

const FOOD = 0.0; const BLADE = 1.0; const HANDLE = 2.0; const BOARD = 3.0; const PLATE = 4.0; const PASTE = 5.0; const LEAF = 6.0;

var<private> dice: vec2f;
var<private> turn: f32;
fn roll() -> vec2f { // 画素ごとにずれ、コマごとに散らばる 2 つの乱数
  turn += 1.0;
  return fract(dice + vec2f(0.75487766, 0.56984029) * (turn * 7.0 + u.size.z));
}

struct Hit { t: f32, i: i32, n: vec3f, l: vec3f };

fn local(k: Prim, p: vec3f, w: f32) -> vec3f {
  let q = vec4f(p, w);
  return vec3f(dot(k.a, q), dot(k.b, q), dot(k.c, q));
}
fn leaf(l: vec3f, s: vec3f) -> bool { // 大葉の輪郭
  let x = l.x / s.x;
  let w = 0.92 * pow(max(1.0 - x * x, 0.0), 0.7) * (1.0 - 0.28 * x);
  return abs(l.y / s.y) < w * (0.93 + 0.09 * abs(fract(x * 9.0) - 0.5) * 2.0);
}
fn touch(k: Prim, ro: vec3f, rd: vec3f) -> vec4f { // 近い側の距離と向き。当たらなければ負
  let o = local(k, ro, 1.0);
  let d = local(k, rd, 0.0);
  if (k.s.w == PASTE) {
    let q = o / k.s.xyz; let e = d / k.s.xyz;
    let a = dot(e, e); let b = dot(q, e); let c = dot(q, q) - 1.0;
    let h = b * b - a * c;
    if (h < 0.0) { return vec4f(-1.0); }
    let t = (-b - sqrt(h)) / a;
    if (t < 1e-5) { return vec4f(-1.0); }
    return vec4f(t, normalize((o + d * t) / (k.s.xyz * k.s.xyz)));
  }
  let inv = 1.0 / select(d, vec3f(1e-7), abs(d) < vec3f(1e-7));
  let n = -o * inv; let w = abs(inv) * k.s.xyz;
  let lo = n - w; let hi = n + w;
  let t = max(lo.x, max(lo.y, lo.z)); let f = min(hi.x, min(hi.y, hi.z));
  if (t > f || t < 1e-5) { return vec4f(-1.0); }
  if (k.s.w == LEAF && !leaf(o + d * t, k.s.xyz)) { return vec4f(-1.0); }
  var m = vec3f(0.0);
  if (t == lo.x) { m.x = -sign(d.x); } else if (t == lo.y) { m.y = -sign(d.y); } else { m.z = -sign(d.z); }
  return vec4f(t, m);
}
fn probe(ro: vec3f, rd: vec3f) -> Hit {
  var h = Hit(1e9, -1, vec3f(0.0), vec3f(0.0));
  let n = i32(u.state.w);
  for (var i = 0; i < n; i++) {
    let k = touch(u.prims[i], ro, rd);
    if (k.x > 0.0 && k.x < h.t) { h.t = k.x; h.i = i; h.n = k.yzw; }
  }
  if (h.i >= 0) { h.l = local(u.prims[h.i], ro + rd * h.t, 1.0); }
  return h;
}
fn blocked(ro: vec3f, rd: vec3f, far: f32) -> bool {
  let n = i32(u.state.w);
  for (var i = 0; i < n; i++) {
    let k = touch(u.prims[i], ro, rd);
    if (k.x > 0.0 && k.x < far) { return true; }
  }
  return false;
}
fn world(k: Prim, n: vec3f) -> vec3f { return k.a.xyz * n.x + k.b.xyz * n.y + k.c.xyz * n.z; }

fn room(d: vec3f) -> vec3f { // 店の中の明かり。包丁や釉薬に映る
  var c = mix(vec3f(0.012, 0.010, 0.011), vec3f(0.085, 0.062, 0.042), smoothstep(-0.3, 0.9, d.z));
  let to = normalize(u.lamp.xyz);
  c += vec3f(5.0, 4.2, 3.2) * smoothstep(0.90, 0.985, dot(d, to));
  let around = atan2(d.x, d.y);
  let paper = smoothstep(0.02, 0.06, d.z) * smoothstep(0.42, 0.36, d.z) * smoothstep(1.5, 1.2, abs(around));
  let bar = smoothstep(0.03, 0.06, abs(fract(around * 3.2) - 0.5)) * smoothstep(0.02, 0.05, abs(fract(d.z * 7.0) - 0.5));
  c += vec3f(0.95, 0.66, 0.38) * paper * mix(0.25, 1.0, bar) * 0.8;
  c += vec3f(0.34, 0.27, 0.20) * smoothstep(0.1, 0.9, -d.y) * smoothstep(-0.25, 0.35, d.z); // 客席の側の、ぼんやりした明るさ
  return c;
}
fn around(n: vec3f) -> mat3x3f {
  let s = select(-1.0, 1.0, n.z >= 0.0);
  let a = -1.0 / (s + n.z); let b = n.x * n.y * a;
  return mat3x3f(vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3f(b, s + n.y * n.y * a, -n.y), n);
}
fn mean(kind: f32) -> vec3f { // 照り返しに使う、ざっくりした色
  if (kind == FOOD) { return u.tint.rgb * 0.8; }
  if (kind == BOARD) { return vec3f(0.42, 0.28, 0.15); }
  if (kind == BLADE) { return vec3f(0.25); }
  if (kind == PASTE || kind == LEAF) { return vec3f(0.10, 0.18, 0.05); }
  return vec3f(0.02);
}

fn temper(x: f32) -> vec3f { // 鋼を焼いたときの色。金、紫、青の順に変わる
  let a = array<vec3f, 7>(vec3f(1.0), vec3f(1.0, 0.86, 0.52), vec3f(0.95, 0.56, 0.18), vec3f(0.55, 0.22, 0.48), vec3f(0.13, 0.27, 0.85), vec3f(0.38, 0.60, 0.78), vec3f(0.10, 0.10, 0.11));
  let q = clamp(x / 0.60, 0.0, 1.0) * 6.0; let i = min(i32(q), 5);
  return mix(a[i], a[i + 1], smoothstep(0.0, 1.0, q - f32(i)));
}
struct Skin { c: vec3f, n: vec3f, r: f32, m: f32 };

// まな板の焼き目。食材の右端から 5 ミリきざみで、10 ミリごとに長く、一・二・三の字が入る。
fn scorch(p: vec2f, px: f32) -> f32 {
  let x = u.misc.y - p.x; let y = -0.0395 - p.y; // x: 右端からの厚み、y: 食材の手前の側から、手前へ
  if (u.misc.y < -1.0 || x < -0.002 || x > 0.043 || y < 0.0 || y > 0.040) { return 0.0; }
  let e = max(px * 0.8, 0.00012); let i = round(x / 0.005); let long = i32(i) % 2 == 0;
  let rough = 0.00010 * sin(p.y * 1900.0 + i * 5.0) + 0.00008 * sin(p.y * 5300.0);
  let tick = abs(x - i * 0.005) + rough - select(0.00030, 0.00042, long); let end = y - select(0.0085, 0.0165, long);
  var d = max(tick, end);
  let n = i32(round(x / 0.010)); // 字は、横棒の数がそのまま数になる
  if (n >= 1 && n <= 3) {
    let q = vec2f(x - f32(n) * 0.010, y - 0.0235);
    for (var k = 0; k < n; k++) {
      let row = (f32(k) - 0.5 * f32(n - 1)) * 0.0030; let half_ = select(0.0030, 0.0022, k < n - 1);
      d = min(d, max(abs(q.x) - half_, abs(q.y - row - 0.06 * q.x) - 0.00048 - 0.00012 * smoothstep(0.5, 1.0, abs(q.x) / half_)));
    }
  }
  return smoothstep(e, -e, d) + 0.35 * smoothstep(0.0012, 0.0, d); // まわりが、うっすら焦げる
}
fn inkline(c: vec3f, p: vec3f, px: f32) -> vec3f { // 包丁の真下に落ちる、墨の線。黒い材料には白で引く
  let k = smoothstep(0.00030 + px, 0.00030, abs(p.x - u.misc.z) + 0.00008 * sin(p.y * 2300.0));
  return mix(c, select(vec3f(0.62, 0.60, 0.55), vec3f(0.030, 0.025, 0.028), dot(c, vec3f(0.3, 0.6, 0.1)) > 0.13), k * 0.78);
}

fn soft(k: Prim, h: Hit, r: f32) -> vec3f { // 箱の角をほんの少し丸める
  let e = smoothstep(k.s.xyz - r, k.s.xyz, abs(h.l)) * sign(h.l);
  return normalize(h.n + e * 0.7 * (1.0 - abs(h.n)));
}

@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let g = 52.9829189 * fract(dot(at.xy, vec2f(0.06711056, 0.00583715)));
  dice = fract(vec2f(g, g * 1.618 + 0.37 * at.y * 0.618));
  let j = roll() - 0.5;
  let uv = (at.xy + j - 0.5 * u.size.xy) / u.size.y * vec2f(2.0, -2.0);
  var ro = u.eye.xyz;
  var rd = normalize(u.fwd.xyz * u.fwd.w + u.right.xyz * uv.x + u.up.xyz * uv.y);
  if (u.eye.w > 0.0) {
    let f = ro + rd * u.right.w / dot(rd, u.fwd.xyz);
    let q = roll(); let a = q.x * 6.2831853; let r = sqrt(q.y) * u.eye.w;
    ro += (u.right.xyz * cos(a) + u.up.xyz * sin(a)) * r;
    rd = normalize(f - ro);
  }

  var h = probe(ro, rd);
  let floor_ = (u.misc.x - ro.z) / rd.z;
  var kind = -1.0;
  var s = Skin(vec3f(0.0), vec3f(0.0, 0.0, 1.0), 0.6, 0.0);
  var flat_ = vec3f(0.0, 0.0, 1.0);
  var k = u.prims[0];
  if (h.i >= 0 && (floor_ < 0.0 || h.t < floor_)) {
    k = u.prims[h.i]; kind = k.s.w; flat_ = world(k, h.n);
  } else { h.t = floor_; }
  if (h.t < 0.0) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  let p = ro + rd * h.t;
  let px = h.t * u.up.w;

  // 食材。ここだけが重いので、呼ぶ場所を 1 つにしておく。
  if (kind == FOOD) {
    var a: SolidAt;
    a.p = h.l + k.o.xyz; a.n = h.n; a.half_ = u.whole.xyz; a.tint = u.tint.rgb;
    a.matter = u32(u.misc.w); a.seed = u32(u.tint.w);
    a.face = select(SOLID_FINISHED, u32(k.o.w), abs(h.n.x) > 0.5);
    a.px = px * u.whole.w;
    let m = textureSampleLevel(spots, smooth_, (p.xy - u.field.xy) * u.field.zw, 0.0).rg;
    let steel = a.matter == SOLID_MILL_STEEL;
    let heat = clamp(u.state.x + m.x * 1.3 * exp(-(k.s.z - h.l.z) / select(0.011, 0.024, steel)), 0.0, 1.0);
    a.burn = select(heat, 0.0, steel);
    a.wet = clamp(u.state.y + m.y, 0.0, 1.0);
    a.wear = u.state.z;
    let l = mat_look(a);
    s = Skin(l.albedo, world(k, normalize(l.normal + soft(k, h, 0.0008) - h.n)), l.rough, l.metal);
    s.r = mix(s.r, 0.10, a.wet * 0.75);
    s.c *= 1.0 - 0.18 * a.wet;
    if (steel) { // 黒い皮の下の、金属の色が出てくる
      s.c = mix(s.c, vec3f(0.42), select(0.0, 0.75 * smoothstep(0.04, 0.2, heat) * s.m, a.face == SOLID_FINISHED)) * mix(vec3f(1.0), temper(heat + 0.02 * sin(a.p.y * 160.0 + a.p.x * 90.0) * heat), max(s.m, 0.3));
    }
    if (a.face != SOLID_FINISHED) { s.c *= mix(vec3f(1.0), vec3f(0.36, 0.21, 0.11), u.state.z); } // 年季は切り口にも出る
    s.c = inkline(s.c, p, px); if (abs(p.x - u.misc.z) < 0.0003) { s.m = 0.0; }
  } else if (kind == BLADE) {
    let wave = 0.004 * sin(h.l.y * 210.0) + 0.002 * sin(h.l.y * 610.0 + 1.0);
    let edge = smoothstep(-0.001, 0.001, -h.l.z - k.s.z * 0.45 + wave);
    s = Skin(mix(vec3f(0.42, 0.43, 0.45), vec3f(0.70, 0.70, 0.69), edge), flat_, mix(0.16, 0.26, edge), 1.0);
  } else if (kind == HANDLE) {
    let g2 = sin(h.l.y * 90.0 + sin(h.l.x * 700.0 + h.l.y * 30.0) * 1.5);
    s = Skin(vec3f(0.36, 0.23, 0.13) * (1.0 + 0.08 * g2), world(k, soft(k, h, 0.004)), 0.5, 0.0);
  } else if (kind == BOARD) {
    let t = textureSampleLevel(planks, smooth_, p.xy * vec2f(1.6, 3.2) + vec2f(0.5, 0.5 + p.z * 3.2), 0, clamp(log2(px * 1.6 * 1024.0), 0.0, 8.0));
    s = Skin(t.rgb, world(k, soft(k, h, 0.003)), 0.62, 0.0);
    if (flat_.z > 0.5) {
      if (p.y < -0.03 && p.y > -0.079) { s.c = inkline(s.c, p, px); }
      s.c *= mix(vec3f(1.0), vec3f(0.13, 0.075, 0.05), min(scorch(p.xy, px), 1.0));
    }
  } else if (kind == PLATE) {
    let drip = sin(p.x * 130.0 + 2.0 * sin(p.y * 90.0)) * sin(p.y * 160.0 + sin(p.x * 70.0));
    s = Skin(vec3f(0.016, 0.015, 0.018) + vec3f(0.010, 0.007, 0.004) * max(drip, 0.0), normalize(world(k, soft(k, h, 0.004)) + 0.012 * vec3f(drip, sin(p.x * 77.0), 0.0)), 0.13, 0.0);
  } else if (kind == PASTE) {
    let q = h.l * 900.0;
    let b = vec3f(sin(q.x + 1.7 * sin(q.y * 1.3)), sin(q.y + 1.9 * sin(q.z * 1.1)), sin(q.z + 1.5 * sin(q.x * 1.2)));
    s = Skin(vec3f(0.30, 0.40, 0.13) * (1.0 + 0.10 * b.x * b.y), normalize(flat_ + 0.32 * b), 0.62, 0.0);
  } else if (kind == LEAF) {
    let x = h.l.x / k.s.x; let y = abs(h.l.y) / k.s.y;
    let vein = smoothstep(0.05, 0.0, abs(fract((x + y * 0.55) * 4.5) - 0.5)) + smoothstep(0.05, 0.0, y);
    s = Skin(mix(vec3f(0.045, 0.13, 0.025), vec3f(0.13, 0.24, 0.07), min(vein, 1.0) * 0.6), normalize(flat_ + vec3f(0.12 * sin(x * 28.0 + y * 9.0), 0.1 * sin(y * 20.0), 0.0)), 0.42, 0.0);
  } else {
    let t = textureSampleLevel(planks, smooth_, p.xy * vec2f(0.9, 1.8), 1, clamp(log2(px * 0.9 * 1024.0), 0.0, 8.0));
    s = Skin(t.rgb, vec3f(0.0, 0.0, 1.0), 0.30, 0.0);
  }

  let start = p + flat_ * 0.00025;
  let v = -rd;
  if (dot(s.n, v) < 0.02) { s.n = normalize(s.n + v * (0.02 - dot(s.n, v) + 0.02)); }
  let f0 = mix(vec3f(0.04), s.c, s.m);
  let dif = s.c * (1.0 - s.m);
  let a2 = pow(max(s.r, 0.06), 4.0);
  var c = vec3f(0.0);

  // 天井の明かり。半径のある丸い灯なので、影の縁がやわらかい。
  for (var i = 0; i < 3; i++) {
    let q = roll(); let a = q.x * 6.2831853; let r = sqrt(q.y) * u.lamp.w;
    let to = u.lamp.xyz + vec3f(cos(a) * r, sin(a) * r, 0.0) - p;
    let d = length(to); let l = to / d;
    let nl = dot(s.n, l);
    if (nl <= 0.0 || dot(flat_, l) <= 0.0) { continue; }
    if (blocked(start, l, d)) { continue; }
    let hh = normalize(l + v); let nh = max(dot(s.n, hh), 0.0); let nv = max(dot(s.n, v), 0.02);
    let den = nh * nh * (a2 - 1.0) + 1.0;
    let gg = 0.25 / mix(nl * nv, 1.0, 0.35 + 0.5 * s.r);
    let fr = f0 + (1.0 - f0) * pow(1.0 - max(dot(hh, v), 0.0), 5.0);
    let e = vec3f(1.0, 0.84, 0.66) * (0.52 / (d * d)) / 3.0;
    c += e * nl * (dif / 3.1416 * 3.0 + fr * min(a2 / (3.1416 * den * den) * gg, 6.0));
  }
  // バーナーの炎
  if (u.glow.w > 0.0) {
    let to = u.glow.xyz - p; let d2 = dot(to, to) + 0.0004;
    c += (dif + 0.3 * f0) * vec3f(1.0, 0.52, 0.22) * u.glow.w * 0.0016 / d2 * (0.35 + 0.65 * max(dot(s.n, normalize(to)), 0.0));
  }
  // まわりからの光
  let base = around(s.n);
  for (var i = 0; i < 2; i++) {
    let q = roll(); let a = q.x * 6.2831853; let r = sqrt(q.y);
    let d = base * vec3f(cos(a) * r, sin(a) * r, sqrt(1.0 - q.y));
    if (dot(d, flat_) <= 0.0) { continue; }
    let o = probe(start, d);
    var li = min(room(d), vec3f(1.6)) * 1.5;
    if (o.i >= 0) { li = mean(u.prims[o.i].s.w) * 0.32; }
    else if (d.z < 0.0) { li = vec3f(0.10, 0.06, 0.035) * 0.35; }
    c += dif * li * 0.5;
  }
  // 映り込み
  {
    let q = roll(); let a = q.x * 6.2831853;
    let ct = sqrt((1.0 - q.y) / (1.0 + (a2 - 1.0) * q.y)); let st = sqrt(max(1.0 - ct * ct, 0.0));
    let hh = base * vec3f(cos(a) * st, sin(a) * st, ct);
    let d = reflect(rd, hh);
    if (dot(d, flat_) > 0.0) {
      let o = probe(start, d);
      var li = room(d);
      li += s.m * vec3f(0.42, 0.40, 0.38) * smoothstep(-0.2, 0.9, d.z);
      if (kind == FOOD || kind == HANDLE || kind == BOARD) { li = min(li, vec3f(1.5)); }
      if (o.i >= 0) { li = mean(u.prims[o.i].s.w) * 0.55; }
      else if (d.z < 0.0) { li = vec3f(0.10, 0.06, 0.035) * 0.5; }
      let fr = f0 + (max(vec3f(1.0 - s.r), f0) - f0) * pow(1.0 - max(dot(s.n, v), 0.0), 5.0);
      c += fr * li;
    }
  }
  c *= smoothstep(0.62, 0.10, length(p.xy * vec2f(0.75, 1.0))) * 0.95 + 0.05;
  c = min(c, vec3f(8.0));
  return vec4f(c, 1.0);
}
