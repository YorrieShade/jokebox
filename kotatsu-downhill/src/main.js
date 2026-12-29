// こたつダウンヒル: 組み立てと進行
import * as THREE from 'three';
import { U, SUN, SUN_COL, RSUN, MOON, setPlace } from './view/common.js';
import { makeSnow, makeCloudNoise } from './view/textures.js';
import { buildTerrain, Trail, snowMaterial } from './view/snow.js';
import { buildSky, buildMountains, buildCloudSea } from './view/sky.js';
import { Forest } from './view/trees.js';
import { Kotatsu } from './view/kotatsu.js';
import { Rider } from './view/rider.js';
import { Fx } from './view/fx.js';
import { Props } from './view/props.js';
import { Post } from './view/post.js';
import { Cam } from './view/camera.js';
import { Course } from './sim/course.js';
import { Sim, DT, TABLE_Y, TABLE_Z, PIVOT, FOX0, FOXSTEP, FOXMAX } from './sim/physics.js';
import { Foxes } from './view/fox.js';
import { TEXT, flipName } from './words.js';
import { Town } from './sim/town.js';
import { TownView, FOG } from './view/town/index.js';
import { Depart } from './sim/depart.js';
import { DepartView, FOG as SFOG } from './view/depart/index.js';
import { River } from './sim/river.js';
import { RiverView, FOG as RFOG } from './view/river/index.js';
import { Fest } from './sim/fest.js';
import { FestView, FOG as NFOG } from './view/fest/index.js';
import { N as MIKANS } from './sim/mikan.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { clamp, damp, noise2, lerp, rng, smooth } from './noise.js';

const Q = new URLSearchParams(location.search), manual = Q.get('manual') === '1', debug = Q.get('debug') === '1';
const touch = matchMedia('(pointer:coarse)').matches || Q.get('touch') === '1'; if (touch) document.body.classList.add('touch');
const store = { get(k, d = 0) { try { return localStorage.getItem('kotatsu-downhill:' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('kotatsu-downhill:' + k, v); } catch {} } };

const PLACES = ['snow', 'town', 'depart', 'river', 'fest'];                   // C キーで回る順
const BEST = { snow: 'best-', town: 'best-town-', depart: 'best-depart-', river: 'best-river-', fest: 'best-fest-' };   // 記録の置き場所。雪山は、コースが1つだったころの名前のまま
const FLICK = 44, FLICK_T = 0.26;                                         // 縦回転のはじき: 指の動き（px）と、かけてよい時間（秒）
class Game {
  constructor() {
    this.q = Q.has('q') ? clamp(+Q.get('q'), 0, 3) | 0 : touch ? 1 : 2;
    const r = (this.r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: false, powerPreference: 'high-performance', stencil: false, depth: false }));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
    r.debug.checkShaderErrors = debug || manual;
    this.ui = new UI(MIKANS); this.snd = new Sound(); this.scale = 1;
    this.cid = Q.get('course') || store.get('course', 'snow'); if (!PLACES.includes(this.cid)) this.cid = 'snow'; this.level = Q.get('level') || store.get('level', 'normal'); if (this.level !== 'hard') this.level = 'normal'; this.ui.level(this.level); this.runs = 0; this.phase = 'title';
    this.build(); this.bind(); this.resize(); addEventListener('resize', () => this.resize());
    this.acc = 0; this.freeze = 0; this.slow = 1; this.last = 0; this.wind = [0, 0, 0]; this.gust = 0; this.vis = 1; this.ft = []; this.trailAt = null;
    this.settle();
  }
  settle() { this.cam.snap(); for (let i = 0; i < 40; i++) this.visual(1 / 60); }
  // 全コースで使い回す物（光・こたつ・おじさん・キツネ・雪けむり・カメラ・仕上げ）
  build() {
    const s = (this.scene = new THREE.Scene()), r = this.r;
    s.fog = new THREE.FogExp2(0x8899bb, 0.00070);
    U.uSnowTex.value = makeSnow(this.q ? 512 : 256); this.cloud = makeCloudNoise(this.q ? 512 : 256);
    const sun = (this.sun = new THREE.DirectionalLight(SUN_COL, 7.4)); sun.castShadow = true; const n = [768, 1024, 1536, 2048][this.q]; sun.shadow.mapSize.set(n, n); const k = sun.shadow.camera; k.left = -2.5; k.right = 2.5; k.top = 2.1; k.bottom = -1.7; k.near = 1; k.far = 60; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; sun.shadow.radius = 2.2;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.10); s.add(sun, sun.target, this.hemi);
    // カメラ側からのごく弱い光（雪原の照り返し）。背中がつぶれないように
    const fill = (this.fill = new THREE.DirectionalLight(new THREE.Color(0.72, 0.80, 1.0), 0.42)); fill.position.set(-0.35, 0.55, 1); s.add(fill, fill.target);
    this.world(this.cid, () => {
      this.k = new Kotatsu(this.env, [4, 6, 9, 11][this.q]); s.add(this.k.group, this.k.loose); this.rider = new Rider(this.env); this.k.body.add(this.rider.group);
      this.fox = new Foxes(this.env, [3, 4, 5, 6][this.q], FOXMAX); this.k.body.add(this.fox.group);
      this.fx = new Fx(this.course, this.q); s.add(this.fx.group); this.cam = new Cam(this.course); this.post = new Post(r, this.q);
    });
  }
  // コースを1つだけ作る。前のコースの物は、作る前に捨てる
  world(id, first) {
    const s = this.scene, r = this.r, town = id === 'town', shop = id === 'depart', river = id === 'river', fest = id === 'fest', snow = id === 'snow'; if (this.stage) { s.remove(this.stage); this.drop(); }
    this.cid = id; const c = (this.course = town ? new Town() : shop ? new Depart() : river ? new River() : fest ? new Fest() : new Course(7)); this.sim = new Sim(c, this.level); const G = (this.stage = new THREE.Group()); s.add(G); this.forest = this.props = this.terrain = this.old = this.town = null; const cl = this.cloud; // this.town: 街と百貨店の絵（同じ口を持つ）
    s.fog.density = town ? FOG : shop ? SFOG : river ? RFOG : fest ? NFOG : 0.00070;
    if (town) { this.sun.color.setRGB(1.0, 0.60, 0.30); this.hemi.color.setRGB(0.22, 0.32, 0.66); this.hemi.groundColor.setRGB(0.24, 0.17, 0.18); this.hemi.intensity = 0.95; this.fill.color.setRGB(0.70, 0.66, 0.92); this.fill.intensity = 0.34; }
    else if (shop) { this.sun.color.setRGB(1.0, 0.80, 0.58); this.fill.color.setRGB(1.0, 0.86, 0.70); this.fill.intensity = 0.36; }
    else if (river) { this.sun.color.setRGB(1.0, 0.80, 0.56); this.sun.intensity = 7.2; this.hemi.color.setRGB(0.36, 0.56, 1.0); this.hemi.groundColor.setRGB(0.40, 0.46, 0.52); this.hemi.intensity = 1.25; this.fill.color.setRGB(0.70, 0.84, 1.0); this.fill.intensity = 0.55; }
    else if (fest) { this.hemi.color.setRGB(0.26, 0.38, 0.58); this.hemi.groundColor.setRGB(0.20, 0.15, 0.13); this.hemi.intensity = 0.62; this.fill.color.setRGB(0.80, 0.72, 0.70); this.fill.intensity = 0.30; }
    else { this.sun.color.copy(SUN_COL); this.sun.intensity = 7.4; this.hemi.color.setRGB(0.30, 0.50, 1.0); this.hemi.groundColor.setRGB(0.46, 0.42, 0.52); this.hemi.intensity = 1.10; this.fill.color.setRGB(0.72, 0.80, 1.0); this.fill.intensity = 0.42; }
    this.town = town ? new TownView(c, cl, this.q) : shop ? new DepartView(c, this.q) : river ? new RiverView(c, cl, this.q, r, s) : fest ? new FestView(c, cl, this.q) : null; this.sky = this.town ? this.town.sky : buildSky(cl);
    // 映りこみ用の空
    const own = !!this.town?.envScene, es = own ? this.town.envScene() : new THREE.Scene(), sk = snow ? buildSky(cl) : new THREE.Mesh(this.sky.geometry, this.sky.material); if (snow) sk.material.uniforms.uDisc.value = 0; if (!own) es.add(sk); const gnd = new THREE.Mesh(new THREE.CircleGeometry(60, 24), new THREE.MeshBasicMaterial({ color: town ? new THREE.Color(0.20, 0.13, 0.11) : new THREE.Color(0.62, 0.56, 0.66) })); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -3; if (!own) es.add(gnd);
    const pm = new THREE.PMREMGenerator(r); this.envRT = pm.fromScene(es, 0.01, 0.1, 100); this.env = this.envRT.texture; pm.dispose(); gnd.geometry.dispose(); gnd.material.dispose(); if (snow) { sk.geometry.dispose(); sk.material.dispose(); } if (own) es.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    if (this.town) { G.add(this.town.group); this.trail = this.town.trail; }
    else {
      G.add(this.sky); this.mount = buildMountains([0.5, 0.65, 0.8, 1][this.q], cl); G.add(this.mount, buildCloudSea(cl));
      G.add((this.terrain = buildTerrain(c)));
      this.props = new Props(c); G.add(this.props.group);
      this.forest = new Forest(c, r, s, this.q); G.add(this.forest.group); this.forest.bakeShadows(r, this.props.shadowGeos);
      const tm = snowMaterial('trail');
      // 先に滑った人たちの細い跡
      const old = [], R = rng(31); for (let i = 0; i < 5; i++) { const t = new Trail(c, 1300, 0.17, tm); const ph = R() * 9, am = 1.5 + R() * 4, wl = 26 + R() * 30, o = (R() - 0.5) * 9; for (let d = 8; d < 790; d += 0.7) { const f = (q) => c.cx(q) + o * 0.7 + Math.sin(q / wl * 6.283 + ph) * am * (0.5 + 0.5 * noise2(q * 0.01, i * 7, 5)); const x = f(d), dx = f(d + 0.5) - x, l = Math.hypot(dx, 0.5); t.add(x, -d, 0.5 / l, dx / l, 0.1, 0.42); } G.add(t.mesh); old.push(t); } this.old = old;
      this.trail = new Trail(c, 2600, 1.06, tm); G.add(this.trail.mesh);
    }
    if (first) first(); else { this.fx.c = this.cam.c = c; this.fx.reset(); this.k.group.traverse((o) => { for (const m of o.material ? [].concat(o.material) : []) if (m.envMap) m.envMap = this.env; }); this.k.loose.traverse((o) => { if (o.material?.envMap) o.material.envMap = this.env; }); }
    for (const o of [this.k.group, this.k.loose, this.fx.group]) setPlace(o, id);
    this.post.rays = snow || river; this.post.sun = river ? RSUN : fest ? MOON : SUN; this.fx.cold = river; this.snd.river = river; this.snd.fest = fest; this.snd.town = town; this.snd.shop = shop; this.fx.out = 1; this.fx.flakeM.uniforms.uAmt.value = this.flakes = 1; this.ui.course(id, TEXT[id], c.finish); this.vis = 1; this.tx = TEXT[id];
  }
  // 前のコースの絵を、GPU の側からも消す
  drop() {
    const keep = new Set([this.cloud, U.uSnowTex.value]), seen = new Set(), kill = (x) => { if (x?.dispose && !keep.has(x) && !seen.has(x)) { seen.add(x); x.dispose(); } };
    this.stage.traverse((o) => { kill(o.geometry); if (o.isInstancedMesh) o.dispose(); for (const m of o.material ? [].concat(o.material) : []) { for (const k of ['map', 'normalMap', 'roughnessMap', 'alphaMap']) kill(m[k]); if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u.value?.isTexture) kill(u.value); kill(m); } });
    if (this.forest) { kill(this.forest.impRT); kill(this.forest.bakeRT); kill(this.forest.branch); for (const g of [...this.forest.firG, ...this.forest.juG, ...this.forest.juL, ...this.forest.roG]) kill(g); U.uBake.value = null; } if (this.town) this.town.dispose(); kill(this.envRT); this.r.renderLists.dispose();
  }
  setCourse(id) {
    if (id === this.cid || !(this.phase === 'title' || this.phase === 'result')) return; this.phase = 'load'; this.ui.loading(TEXT[id].load); this.ui.mode('load'); store.set('course', id);
    const go = () => { this.fox.reset(); this.world(id); this.k.futon.reset(); this.ui.clear(); this.trailAt = null; this.lostL = null; this.quiet = 0; this.acc = 0; this.last = 0; this.warm = 0; this.ft.length = 0; this.phase = 'title'; this.cam.mode = 'x'; this.cam.setMode('title'); this.cam.yaw0 = undefined; this.settle(); this.draw(); this.last = 0; this.ui.mode('title'); }; if (manual) go(); else setTimeout(go, 60);
  }
  resize() {
    const w = innerWidth || 1, h = innerHeight || 1, cap = [0.75e6, 1.15e6, 2.1e6, 3.7e6][this.q]; let pr = Math.min(devicePixelRatio || 1, 2); pr = Math.min(pr, Math.sqrt(cap / (w * h))) * this.scale; if (Q.has('pr')) pr = +Q.get('pr');
    this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.post.setSize(Math.max(2, Math.round(w * pr)), Math.max(2, Math.round(h * pr))); this.asp = w / h;
  }
  bind() {
    const K = (this.keys = {}), T = (this.touches = new Map()), go = () => { this.snd.init(); if (this.phase === 'title' || this.phase === 'result') this.ready(); };
    const map = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', Space: 'b', ArrowDown: 'd', KeyS: 'd' };
    addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = map[e.code]; if (k) { K[k] = 1; e.preventDefault(); } if (e.repeat) return; if (k === 'u' || k === 'd') this.flipOn(k === 'u' ? 1 : -1, k); this.snd.init(); if (e.code === 'KeyR') this.ready(); else if (e.code === 'KeyM') this.mute(); else if (e.code === 'Digit1' || e.code === 'Digit2') this.setLevel(e.code === 'Digit1' ? 'normal' : 'hard'); else if (e.code === 'KeyC') this.setCourse(PLACES[(PLACES.indexOf(this.cid) + 1) % PLACES.length]); else if ((e.code === 'Space' || e.code === 'Enter') && (this.phase === 'title' || (this.phase === 'result' && this.resT > 0.8))) { e.preventDefault(); go(); } });
    addEventListener('keyup', (e) => { const k = map[e.code]; if (k) { K[k] = 0; this.flipOff(k); } }); addEventListener('blur', () => { for (const k in K) K[k] = 0; T.clear(); this.fp = null; });
    for (const id of ['go', 'again']) document.getElementById(id).addEventListener('click', go);
    for (const b of document.querySelectorAll('[data-level]')) b.addEventListener('click', () => { this.setLevel(b.dataset.level); b.blur(); });
    for (const b of document.querySelectorAll('[data-course]')) b.addEventListener('click', () => { this.setCourse(b.dataset.course); b.blur(); });
    document.getElementById('snd').addEventListener('click', (e) => { this.snd.init(); this.mute(); e.currentTarget.blur(); });
    const cv = document.body, tk = document.getElementById('tuck');
    cv.addEventListener('pointerdown', (e) => { this.snd.init(); if (e.target.closest('button')) { if (e.target === tk) { T.set(e.pointerId, 'u'); this.flipOn(1, e.pointerId); tk.classList.add('on'); tk.setPointerCapture?.(e.pointerId); } return; } if (this.phase === 'run' || this.phase === 'ready') { T.set(e.pointerId, e.clientX < innerWidth / 2 ? 'l' : 'r'); A.set(e.pointerId, [e.clientY, performance.now()]); } });
    // 押した指を上へはじくと前まわり、下なら後ろまわり。はじいた指は、離すまで曲がる操作には使わない
    const A = new Map(); cv.addEventListener('pointermove', (e) => {
      const k = T.get(e.pointerId); if (!k || k === 'u' || k === 'f') return; const a = A.get(e.pointerId), t = performance.now(); if (a && t - a[1] > FLICK_T * 1000) { a[0] = e.clientY; a[1] = t; }
      const dy = a ? e.clientY - a[0] : 0; if (Math.abs(dy) > FLICK && this.flipReady()) { T.set(e.pointerId, 'f'); this.flipOn(dy < 0 ? 1 : -1, e.pointerId); return; }
      T.set(e.pointerId, e.clientX < innerWidth / 2 ? 'l' : 'r'); });
    const up = (e) => { if (T.get(e.pointerId) === 'u') tk.classList.remove('on'); T.delete(e.pointerId); A.delete(e.pointerId); this.flipOff(e.pointerId); }; for (const n of ['pointerup', 'pointercancel']) addEventListener(n, up);
    addEventListener('contextmenu', (e) => e.preventDefault()); document.addEventListener('visibilitychange', () => { this.last = 0; if (this.snd.x) document.hidden ? this.snd.x.suspend?.() : this.snd.x.resume?.(); });
  }
  setLevel(l) { if (this.phase !== 'title' && this.phase !== 'result') return; this.level = l; store.set('level', l); this.ui.level(l); }
  mute() { this.snd.mute(this.snd.on); document.getElementById('snd').classList.toggle('off', !this.snd.on); }
  // 縦回転の操作。空中で新しく押したときだけ回る（離陸の直前 0.2 秒からは受け付ける）。前から押し続けている「伏せる」では回らない
  flipOn(d, key) { if (this.phase === 'run') this.fp = { d, key, t: this.sim.clock, held: true }; }
  flipOff(key) { if (this.fp?.key === key) this.fp.held = false; }
  flipReady() { const s = this.sim; return s.state === 'run' && (s.air || this.course.kickers.some((k) => k.d + s.p[2] > -3 && k.d + s.p[2] < s.speed * 0.2 + 1)); }
  readFlip() { const f = this.fp, s = this.sim; if (!f) return 0; if (!s.air) { if (s.clock - f.t > 0.2) f.dead = true; return 0; } if (!f.ok) { f.ok = !f.dead && f.t >= s.clock - s.airT - 0.2; if (!f.ok) f.dead = true; } return f.ok && !f.dead && (f.held || s.clock - f.t < 0.35) ? f.d : 0; }
  readInput() {
    if (this.bot) { this.bot(this.sim, this.botM); return; }
    const K = this.keys, t = [...this.touches.values()], l = K.l || t.includes('l'), r = K.r || t.includes('r'), both = t.includes('l') && t.includes('r'), i = this.sim.input;
    i.steer = both ? 0 : (r ? 1 : 0) - (l ? 1 : 0); i.brake = !!K.b || !!K.d || both; i.tuck = !!K.u || t.includes('u'); i.flip = this.readFlip();
  }
  ready() {
    if (this.phase === 'load') return;
    const first = this.phase === 'title'; this.sim.level = this.level; this.sim.reset(); this.fox.reset(); this.ui.clear(); this.runs++; this.sayT = 0; this.lostL = null; this.slow = 1; this.bigT = 0; this.fp = null; this.trail.reset(); this.trailAt = null; this.fx.reset(); this.town?.spray?.reset(); this.k.futon.reset(); for (const g of this.course.gates) for (const p of g.poles) p.hit = undefined; if (this.town) { this.town.gates.reset(); this.town.people.reset(); } else this.props.poseGates(0, true);
    const cut = this.phase !== 'title'; this.phase = 'ready'; this.cd = first ? 4.9 : 2.75; this.introT = first ? 2.35 : 0; document.body.classList.toggle('intro', first); this.beepN = 4; this.freeze = 0; this.slow = 1; this.ui.mode('ready'); this.ui.count(0); this.cam.mode = 'x'; this.cam.setMode(first ? 'intro' : 'run'); if (cut) this.cam.snap(); this.cam.yaw0 = undefined; if (this.forest) this.forest.key = null;
  }
  // 時間を進める。物理は一定の刻み、見た目はコマごと
  advance(dt) {
    U.uTime.value += dt;
    if (this.phase === 'ready') { this.cd -= dt; if (this.introT > 0 && (this.introT -= dt) <= 0) { document.body.classList.remove('intro'); this.cam.setMode('run'); } const n = Math.ceil(this.cd / 0.75); if (n !== this.beepN && n <= 3) { this.beepN = n; if (n > 0) { this.snd.beep(false); this.ui.count(n); } else { this.snd.beep(true); this.ui.count(0); this.phase = 'run'; this.ui.mode('run'); this.sim.start(); } } }
    // 最後の大きなジャンプだけ、ふっと時間がのびる
    const S0 = this.sim, big = this.bigJ && S0.air && S0.state === 'run'; if (!S0.air) this.bigJ = false; this.slow = damp(this.slow, big && S0.airT > 0.18 && S0.eta > 0.55 ? 0.58 : 1, 7, dt);
    let sdt = dt * this.slow; if (this.freeze > 0) { this.freeze -= dt; sdt = dt * 0.04; }
    this.acc += sdt; let g = 0; while (this.acc >= DT - 1e-9 && g++ < 12) { this.acc -= DT; this.readInput(); this.sim.step(DT); this.events(); } if (g > 12) this.acc = 0;
    if (this.quiet > 0 && this.phase === 'result' && (this.quiet -= dt) <= 0) this.say('nofox', true);
    this.ui.tick(dt); if (this.phase === 'result') this.resT += dt;
    this.visual(sdt);
  }
  events() {
    const s = this.sim; for (const e of s.events) {
      this.snd.event(e); const v = s.v;
      this.react(e); if (this.town?.on) this.town.on(e, s, this.fx);
      if (e.type === 'land') { const k = clamp(e.v / 10, 0, 1); this.cam.kick(0.25 + k * 0.6); this.fx.skirt(s, k); if (e.v > 5) this.freeze = 0.035; }
      else if (e.type === 'hit') { const k = clamp(e.v / 14, 0, 1); this.cam.kick(0.35 + k * 0.65); this.freeze = 0.05 + 0.05 * k; this.fx.burst(e.x, e.y, e.z, 1.5 + 2.5 * k, Math.round((18 + 34 * k) * (this.cid === 'fest' ? 0.45 : 1))); if (e.what !== 'rock' && this.cid !== 'fest') for (let i = 0; i < 26 * k + 8; i++) this.fx.spawn(e.x + (Math.random() - 0.5) * 2.2, e.y + 1.2 + Math.random() * 3.2, e.z + (Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 1.5, -0.5 - Math.random(), (Math.random() - 0.5) * 1.5, 0.12 + Math.random() * 0.25, 0.5, 1.0 + Math.random(), 0.5); }
      else if (e.type === 'pole') { this.cam.kick(0.10); this.fx.burst(e.x, e.y - 0.6, e.z, 0.8, 6); }
      else if (e.type === 'plop') this.fx.burst(e.x, e.y, e.z, 0.35, 3);
      else if (e.type === 'wall') { const k = clamp(e.v / 9, 0, 1); this.cam.kick(0.10 + k * 0.35); this.fx.burst(e.x, e.y, e.z, 1.0 + 1.8 * k, Math.round(8 + 18 * k)); }
      else if (e.type === 'step') this.cam.shake = Math.max(this.cam.shake, 0.10 * e.k);
      else if (e.type === 'gate' && this.town && e.ok) { this.town.gates.light(e.i, e.lane); this.snd.event({ type: 'lamp', n: e.i }); }
      else if (e.type === 'split') this.ui.split(e);
      else if (e.type === 'takeoff') { this.fx.skirt(s, 0.15); }
      else if (e.type === 'stumble' && e.flip > 60) { this.cam.kick(0.5); for (let i = 0; i < 2; i++) this.fx.skirt(s, 0.8); }
      else if (e.type === 'finish') { this.cam.fy = this.cam.yaw; this.cam.yaw0 = this.cam.yaw; this.cam.dirF = s.stopDir > 0 ? -1 : 1; this.cam.setMode('finish'); this.phase = 'finish'; }
      else if (e.type === 'stop') { const bk = BEST[this.cid] + this.level, b = +store.get(bk), nb = e.score > b; if (nb) store.set(bk, e.score); this.fox.start(e.foxes, this.kmat(), (x, z) => this.course.height(x, z), e.left, this.cam.fy + Math.PI * 0.80 * this.cam.dirF - this.sim.psi - this.sim.spin); this.foxTot = e.foxes; this.ui.foxes(0, e.foxes || 1, 0); if (!e.foxes) { this.ui.foxes(0, 0, this.nextFox(e)); this.quiet = 1.4; } this.result = e; this.ui.result(e, Math.max(b, e.score), nb); this.ui.mode('result'); this.phase = 'result'; this.resT = 0; }
    } s.events.length = 0;
  }
  nextFox(r) { return r.foxes >= FOXMAX ? 0 : FOX0 + r.foxes * FOXSTEP - r.score; }
  kmat() { const R = this.sim.R, p = this.sim.p, o = this.sim.off; return new THREE.Matrix4().set(R[0], R[1], R[2], p[0] + o[0], R[3], R[4], R[5], p[1] + o[1] - 0.045, R[6], R[7], R[8], p[2] + o[2], 0, 0, 0, 1); }
  // おじさんのつぶやき。声は続けて鳴らさない
  say(kind, force) {
    const t = U.uTime.value, S = this.tx.say[kind]; if (!S || (!force && t - (this.sayT || -9) < 3.2)) return; this.sayT = t; const i = (this.sayI = this.sayI || {}); i[kind] = ((i[kind] ?? (Math.random() * S.t.length | 0) - 1) + 1) % S.t.length; this.ui.sub(S.t[i[kind]], S.ms || 2500); if (S.v) this.snd.voice(S.v[(Math.random() * S.v.length) | 0]);
  }
  react(e) {
    const s = this.sim, ui = this.ui, run = s.state === 'run';
    if (e.type === 'lost') { const t = s.clock, L = this.lostL; if (L && t - L.t < 0.55 && !L.o.dead) { L.n++; L.t = t; L.o.t = Math.min(L.o.t, 0.3); L.o.set(L.n, e.left); } else this.lostL = { t, n: 1, o: ui.lost(1, e.left, s.loose[s.loose.length - 1].p) }; this.say(e.left === 0 ? 'empty' : this.lostL.n > 2 ? 'many' : 'lost', e.left === 0); }
    else if (e.type === 'hit' && e.v > 2.2) this.say(this.tx.say[e.what] ? e.what : 'hit', true);
    else if (e.type === 'wall' && e.v > 3.4) this.say('wall');
    else if (e.type === 'takeoff') { this.bigJ = e.lip === this.course.big; if (e.eta > 1.75 && run) this.say('big'); }
    else if (e.type === 'trick') { const pts = `着地も決まりました　+${e.pts.toLocaleString('ja-JP')}`; if (e.m) ui.call(flipName(e), pts); else ui.call(`こたつ ${e.deg}`, `${e.dir > 0 ? '右' : '左'}回り。${pts}`); this.cam.pulse(1); if (Math.random() < (e.m ? 0.7 : 0.5)) this.say(e.m ? 'flip' : 'trick'); }
    else if (e.type === 'stumble') { ui.call('着地、乱れました', e.flip > 110 ? '天板が下です' : e.flip ? '回転が半端です' : e.deg > 150 ? '後ろ向き' : '回転が半端です', 'bad'); this.cam.kick(0.5); this.say(e.flip > 60 ? 'flop' : 'stumble', true); }
    else if (e.type === 'near') { ui.call('間一髪　+100', '', 'mini'); this.cam.pulse(0.9); this.cam.kick(0.05); }
  }
  hints() {
    const s = this.sim, d = -s.p[2]; let h = ''; if (this.level === 'normal' && this.runs <= 3 && s.state === 'run' && !s.air && !(this.town && this.ui.T?.call > 0)) for (const q of this.tx.hints) if (d > q.d0 && d < q.d1 && (!q.if || q.if(s))) h = touch ? q.touch : q.key; this.ui.hint(h);
  }
  visual(dt) {
    const s = this.sim, t = U.uTime.value, R = s.R, p = s.p;
    if (dt <= 0) return;
    this.gust = 0.5 + 0.5 * noise2(t * 0.35, 5, 77);
    // 風は「そよ風 − 自分の速度」。布に効く強さは頭打ちにする
    const wv = [-s.v[0] + 1.4 + this.gust * 1.6, -s.v[1] * 0.6 + 0.1, -s.v[2] + 0.8 + this.gust], l = Math.hypot(...wv), k = Math.min(1, 10.5 / l) * (l > 10.5 ? 1 + Math.min(0.35, (l - 10.5) * 0.02) : 1), w = wv.map((x) => x * k);
    const lw = (this.wind = [R[0] * w[0] + R[3] * w[1] + R[6] * w[2], R[1] * w[0] + R[4] * w[1] + R[7] * w[2], R[2] * w[0] + R[5] * w[1] + R[8] * w[2]]), g = (s.gLocal || [0, -9.8, 0]).map((x) => clamp(x, -26, 26));
    const n = Math.max(1, Math.round(dt / (1 / 60))), h = Math.min(dt / n, 1 / 60);
    // 縦回転のあいだ、布にあたる風は「回っていないときの向き」へ寄せる（下から吹き上げて、頭にかぶさらないように）
    const fl = s.flip, a = fl * smooth(0, 0.5, Math.abs(fl)), ca = Math.cos(a), sa = Math.sin(a), fw = fl ? [lw[0], ca * lw[1] - sa * lw[2], sa * lw[1] + ca * lw[2]] : lw;
    for (let i = 0; i < n; i++) this.k.futon.step(h, g, fw, this.gust, s.flipV, PIVOT, !!fl); this.k.futon.update();
    const res = this.phase === 'result', look = this.phase === 'title' ? 0.03 : res ? 0.10 : 0;
    if (res && this.fox.on) { const n = this.fox.step(dt); if (n) { const k = this.fox.landed; for (let i = 0; i < n; i++) this.snd.event({ type: 'fox' }); this.ui.foxes(k, this.foxTot, this.nextFox(this.result)); if (k === 1) this.say('fox', true); else if (k === FOXMAX) this.say('full', true); } }
    for (let i = 0; i < n; i++) this.rider.step(h, s, { wind: lw, look, warm: res && this.foxTot > 0 && this.resT > 1.2, turn: res && this.fox.on ? 0.22 * Math.sin(t * 0.7) : 0 });
    this.k.cat.step(dt, s.jolt);
    // 雪けむり
    const cup = s.toWorld([-0.33, TABLE_Y + 0.10, TABLE_Z + 0.31], [0, 0, 0]), hd = this.rider.head.position, m0 = s.toWorld([hd.x, hd.y - 0.06, hd.z - 0.13], [0, 0, 0]); m0.push(-R[2], -R[5], -R[8]);
    this.fx.step(dt, s, cup, m0);
    // 跡
    if (s.state !== 'ready') { const a = s.air ? 0 : 1; const L = this.trailAt; if (!L || Math.hypot(p[0] - L[0], p[2] - L[1]) > 0.42 || (a !== L[2])) { if (s.speed > 0.4) { this.trail.add(p[0], p[2], Math.cos(s.psi), Math.sin(s.psi), clamp((Math.abs(s.slip) - 0.8) / 6 + s.brakeAmt * 0.3, 0, 1), a); this.trailAt = [p[0], p[2], a]; } } }
    this.vis = this.town ? (this.town.vis ? damp(this.vis, this.town.vis(p), 14, dt) : 1) : damp(this.vis, this.forest.sunAt(p[0], p[1] + 0.5, p[2]), 22, dt); U.uSunVis.value = this.vis;
    if (this.props) this.props.poseGates(s.clock);
    // 街と店の人は、縦長の画面では横が狭いので早めに振り向く
    this.cam.update(dt, s, this.asp); if (this.town) { this.town.people.early = this.asp < 0.85 ? 1.25 : this.asp < 1.4 ? 0.5 : 0; this.town.update(dt, p, this.sun, this.cam.cam.position, s, this.hemi, this.fx); if (this.town.out !== undefined) { this.fx.out = this.town.out; this.fx.flakeM.uniforms.uAmt.value = (this.town.flk ?? this.town.out) * this.flakes; } } this.ui.hud(s); this.hints();
    const cm = this.cam.cam, W = innerWidth, H = innerHeight, pv = this.pv3 || (this.pv3 = new THREE.Vector3()); this.ui.track(dt / Math.max(this.slow, 0.3), (at) => { pv.set(...at).applyMatrix4(cm.matrixWorldInverse); const beh = pv.z > -0.4; pv.applyMatrix4(cm.projectionMatrix); const x = beh ? W * 0.5 : (pv.x * 0.5 + 0.5) * W, y = beh ? H * 0.8 : (0.5 - pv.y * 0.5) * H; return [clamp(x, 60, W - 60), clamp(y, 120, H * 0.80)]; });
    if (this.snd.x) { this.snd.update(s, this.gust); const q = this.town?.people?.cries | 0; if (q > (this.cryN | 0)) this.snd.event({ type: 'duck' }); this.cryN = q; }
    if (this.town?.cues?.length) for (const q of this.town.cues.splice(0)) this.snd.event(q); // 花火の音は、遅れて届く
    this.post.speed = damp(this.post.speed, s.state === 'run' ? clamp((s.speed - 14) / 18, 0, 1) : 0, 4, dt);
  }
  draw() {
    const s = this.sim, p = s.p, e = s.state === 'run' || s.state === 'finish' ? this.acc : 0, o = [...p]; for (let i = 0; i < 3; i++) p[i] += s.v[i] * e;
    this.k.sync(s); p[0] = o[0]; p[1] = o[1]; p[2] = o[2];
    const c = this.cam.cam; c.position.x += s.v[0] * e; c.position.y += s.v[1] * e; c.position.z += s.v[2] * e; c.updateMatrixWorld();
    const t = this.sun.target.position.set(p[0], p[1] + 0.35, p[2]); (this.town ? this.town.sunDir(this.sun.position) : this.sun.position.copy(SUN)).multiplyScalar(14).add(t);
    U.uKPos.value.set(p[0], p[1] + 0.05, p[2]); U.uKRight.value.set(Math.cos(s.psi), Math.sin(s.psi));
    if (this.town) { if (this.town.beforeDraw) this.town.beforeDraw(c.position, c.getWorldDirection(this.dir || (this.dir = new THREE.Vector3()))); this.trail.window(this.trail.n - 420, this.trail.n); this.r.info.reset(); this.post.render(this.scene, c, U.uTime.value); return; }
    const d = c.getWorldDirection(this.dir || (this.dir = new THREE.Vector3())); if (this.forest) this.forest.update(c.position, d);
    const dd = -c.position.z, back = d.z > -0.2; for (const t of this.old) t.window((dd - (back ? 160 : 14) - 8) / 0.7, (dd + (back ? 14 : 170) - 8) / 0.7); this.trail.window(this.trail.n - 420, this.trail.n); this.terrain.lod(c.position.z);
    this.r.info.reset(); this.post.render(this.scene, c, U.uTime.value);
  }
  frame(now) {
    const raw = this.last ? (now - this.last) / 1000 : 1 / 60; this.last = now; const dt = Math.min(raw, 0.05);
    if (this.phase === 'load') return; this.advance(dt); this.adapt(raw); this.draw(); // 解像度を変えると画面が消えるので、描く前に変える
  }
  // 遅ければ、解像度 → 木の距離 の順に落とす
  adapt(raw) {
    if (raw > 1.5) return;                                          // 別の画面へ行っていた間は数えない
    if ((this.warm = (this.warm || 0) + raw) < 1.2) return;         // 立ち上がりの引っかかりも数えない
    const f = this.ft; f.push(raw); this.fs = (this.fs || 0) + raw; if (f.length < 45 && !(f.length >= 6 && this.fs > 1.3)) return; this.fs = 0; const a = [...f].sort((x, y) => x - y), md = a[f.length >> 1], hi = a[(f.length * 0.85) | 0]; f.length = 0;
    this.fps = 1 / md; const auto = !Q.has('pr');
    if (auto && (md > 1 / 54 || hi > 1 / 42)) { this.good = 0; if (this.scale > 0.52) { this.scale = Math.max(0.5, this.scale * (md > 1 / 38 ? 0.76 : 0.88)); this.resize(); this.lastDrop = performance.now(); } else if (!this.forest || this.forest.q > 0) { if (this.forest) { this.forest.q--; this.forest.key = null; } const A = this.fx.flakeM.uniforms.uAmt; this.flakes = 0.8; A.value = Math.min(A.value, 0.8); } }
    else if (auto && this.scale < 1) { this.good = (this.good || 0) + 1; if (this.good > 14 && !(this.raised > 1)) { this.raised = (this.raised || 0) + 1; this.good = 0; this.scale = Math.min(1, this.scale * 1.12); this.resize(); } }
    if (debug) { const i = this.r.info.render, e = document.getElementById('dbg'); e.style.display = 'block'; e.textContent = `${this.fps.toFixed(0)} fps  (85% ${(hi * 1000).toFixed(1)} ms)\n${this.post.w}×${this.post.h}  q${this.q} ×${this.scale.toFixed(2)}\n${i.calls} draws  ${(i.triangles / 1000).toFixed(0)}k tris\nd ${(-this.sim.p[2]).toFixed(0)}  ${this.sim.speed.toFixed(1)} m/s`; }
  }
}

function boot() {
  let g; try { g = new Game(); } catch (e) { console.error(e); document.querySelector('#load span').textContent = 'この端末では WebGL2 を使えないため、表示できません'; return; }
  g.draw(); g.ui.mode('title');
  window.__game = { game: g, get sim() { return g.sim; }, step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) g.advance(dt); }, simStep(n) { for (let i = 0; i < n; i++) { g.readInput(); g.sim.step(DT); g.sim.events.length = 0; } }, render() { g.draw(); }, Sound, ready: () => g.ready(), course: (id) => g.setCourse(id), SUN };
  if (!manual) { const f = (t) => { g.frame(t); requestAnimationFrame(f); }; requestAnimationFrame(f); }
}
setTimeout(boot, 30);
