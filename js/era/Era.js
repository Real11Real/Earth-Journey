import * as THREE from 'three';
import { STAGES } from '../data/stages.js';
import { formatVital, VITAL_KEYS, VITAL_LABELS } from '../ui/vitals.js';
import { DEFAULTS, dioramaFrag } from './dioramaShader.js';
import { SCENES } from './scenes.js';
import * as C from './creatures.js';

const gsap = window.gsap;
const $ = (s) => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── colour helpers
function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (p, s) => (p >> s) & 255;
  const m = (s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t);
  return `#${((1 << 24) + (m(16) << 16) + (m(8) << 8) + m(0)).toString(16).slice(1)}`;
}

// ── figure factory: kind → [markup builder, default animation]
const Q = {
  sauropod: { L: 140, H: 60, legH: 46, legW: 17, frontW: 1.05, neck: { len: 118, ang: -58, w0: 28, w1: 10 }, head: { rx: 11, ry: 6.5, snout: 7 }, tail: { len: 140, ang: -6, w: 24 }, hump: { x: 0.1, rx: 0.32, ry: 0.42 } },
  mammoth: { L: 92, H: 62, legH: 40, legW: 15, neck: { len: 14, ang: -20, w0: 34, w1: 30 }, head: { rx: 18, ry: 20, rot: -10 }, hump: { x: 0.22, rx: 0.3, ry: 0.5 }, tail: { len: 20, ang: -60, w: 4 }, extras: ['trunk', 'tusks', 'fur'] },
  horse: { L: 64, H: 26, legH: 44, legW: 6, neck: { len: 38, ang: -52, w0: 16, w1: 10 }, head: { rx: 12, ry: 5.5, rot: 40 }, tail: { len: 30, ang: -65, w: 7 } },
  triceratops: { L: 92, H: 42, legH: 30, legW: 14, neck: { len: 16, ang: 10, w0: 24, w1: 22 }, head: { rx: 22, ry: 13, rot: 10, snout: 10, snoutDrop: 4 }, tail: { len: 60, ang: -10, w: 16 }, extras: ['frill'] },
  lystrosaurus: { L: 52, H: 24, legH: 12, legW: 9, neck: { len: 8, ang: 0, w0: 16, w1: 14 }, head: { rx: 10, ry: 8, snout: 4, snoutDrop: 4 }, tail: { len: 10, ang: -20, w: 6 }, extras: ['beakTusk'] },
  deinotherium: { L: 100, H: 64, legH: 56, legW: 15, neck: { len: 10, ang: -10, w0: 36, w1: 32 }, head: { rx: 18, ry: 18 }, tail: { len: 22, ang: -60, w: 4 }, extras: ['trunk', 'downTusks'] },
};
const KINDS = {
  sauropod: [() => C.quadruped(Q.sauropod), 'none'],
  mammoth: [() => C.quadruped(Q.mammoth), 'none'],
  horse: [() => C.quadruped(Q.horse), 'none'],
  triceratops: [() => C.quadruped(Q.triceratops), 'none'],
  lystrosaurus: [() => C.quadruped(Q.lystrosaurus), 'none'],
  deinotherium: [() => C.quadruped(Q.deinotherium), 'none'],
  trex: [() => C.theropod(), 'idle'],
  human: [(it) => C.human(it), 'none'],
  bird: [() => C.bird(), 'fly'],
  pterosaur: [() => C.pterosaur(), 'fly'],
  dragonfly: [() => C.dragonfly(), 'fly'],
  trilobite: [() => C.trilobite(), 'crawl'],
  anomalocaris: [() => C.anomalocaris(), 'swim'],
  fish: [() => C.fish(), 'swim'],
  jelly: [() => C.jellyfish(), 'float'],
  charnia: [(it, r) => C.charnia(80 + r() * 40), 'sway'],
  dickinsonia: [() => C.dickinsonia(), 'none'],
  sponge: [(it, r) => C.sponge(0.7 + r() * 0.7), 'sway'],
  stromatolite: [(it, r) => C.stromatolite(r), 'none'],
  chimney: [(it) => C.chimney(it.h || 120), 'none'],
  tiktaalik: [() => C.tiktaalik(), 'crawl'],
  arthropleura: [() => C.arthropleura(), 'crawl'],
  deadtree: [(it, r) => C.branchTree(r, { h: 150, depth: 4, spread: 0.7, w: 9 }), 'none'],
  acacia: [(it, r) => C.branchTree(r, { h: 170, depth: 3, spread: 0.9, w: 10, crown: 'flat' }), 'sway'],
  roundtree: [(it, r) => C.branchTree(r, { h: 120, depth: 3, spread: 0.6, w: 9, leaves: true }), 'sway'],
  conifer: [(it, r) => C.conifer(160, r), 'sway'],
  snowpine: [(it, r) => C.snowPine(150, r), 'sway'],
  araucaria: [(it, r) => C.araucaria(210, r), 'sway'],
  palm: [(it, r) => C.palm(170, r), 'sway'],
  treefern: [(it, r) => C.treeFern(110, r), 'sway'],
  lepido: [(it, r) => C.lepidodendron(300, r), 'sway'],
  archaeopteris: [(it, r) => C.archaeopteris(200, r), 'sway'],
  cycad: [(it, r) => C.cycad(40, r), 'sway'],
  fern: [(it, r) => C.fern(36, r), 'sway'],
  cooksonia: [(it, r) => C.cooksonia(r), 'sway'],
  grass: [(it, r) => C.grass(r), 'sway'],
  shrub: [(it, r) => C.shrub(r), 'sway'],
  succulent: [(it, r) => C.succulent(r), 'sway'],
  algae: [(it, r) => C.algae(r), 'sway'],
  mat: [(it, r) => `<ellipse cx="0" cy="-2" rx="${40 + r() * 30}" ry="5"/>`, 'none'],
  rock: [(it, r) => C.rock(r, 50 + r() * 40, 18 + r() * 22), 'none'],
  crust: [(it, r) => C.crustRock(r, 140, 50), 'pulse'],
  ice: [(it, r) => C.iceBlock(r), 'none'],
  campfire: [() => C.campfire(), 'flicker'],
  city: [(it, r) => C.city(r, 1500), 'twinkle'],
  turbine: [() => C.turbine(150), 'rotor'],
  airplane: [() => C.airplane(), 'fly'],
};

export class Era {
  constructor({ onClose, onNavigate }) {
    this.onClose = onClose;
    this.onNavigate = onNavigate;
    this.isOpen = false;
    this.covering = false;
    this.index = 0;
    this.el = $('#era');
    this.svg = $('#era-svg');
    this.tweens = [];
    this.pointer = { x: 0, y: 0 };
    this._initGL();
    this._bind();
  }

  _initGL() {
    const canvas = $('#era-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.pr = Math.min(window.devicePixelRatio || 1, 1.25);
    this.renderer.setPixelRatio(this.pr);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.U = { uRes: { value: new THREE.Vector2() }, uScale: { value: 1 }, uOff: { value: new THREE.Vector2() }, uTime: { value: 0 } };
    for (const [k, v] of Object.entries(DEFAULTS)) this.U[k] = { value: this._toUniform(v) };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.U,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: dioramaFrag,
      depthTest: false, depthWrite: false,
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
    this.resize();
  }

  _toUniform(v) {
    if (typeof v === 'string') return new THREE.Color(v);
    if (Array.isArray(v)) return v.length === 2 ? new THREE.Vector2(...v) : new THREE.Vector4(...v);
    return v;
  }

  _setUniforms(u) {
    for (const [k, def] of Object.entries(DEFAULTS)) {
      const v = k in u ? u[k] : def;
      const cur = this.U[k].value;
      if (typeof v === 'string') cur.set(v);
      else if (Array.isArray(v)) cur.set(...v);
      else this.U[k].value = v;
    }
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    const W = w * this.pr, H = h * this.pr;
    const scale = Math.max(W / 1600, H / 900);
    this.U.uRes.value.set(W, H);
    this.U.uScale.value = scale;
    this.U.uOff.value.set((W - 1600 * scale) / 2, 0);
  }

  _bind() {
    $('#era-close').addEventListener('click', () => this.close());
    $('#era-prev').addEventListener('click', () => this.go(-1));
    $('#era-next').addEventListener('click', () => this.go(1));
    this.el.addEventListener('pointermove', (e) => {
      this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      if (this.parallax) this.parallax.forEach((p) => { p.qx(-this.pointer.x * p.depth * 16); p.qy(-this.pointer.y * p.depth * 6); });
    });
    // swipe between eras on touch screens
    let sx = null, sy = null;
    this.el.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    this.el.addEventListener('touchend', (e) => {
      if (sx == null || e.target.closest('.era__panel')) return;
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) this.go(dx < 0 ? 1 : -1);
      sx = null;
    }, { passive: true });
  }

  // ───────── open / close / navigate
  open(i) {
    this.index = i;
    this.isOpen = true;
    this.covering = false;
    this.el.hidden = false;
    this._build(i);
    this._fillText(i);
    gsap.killTweensOf(this.el);
    const tl = gsap.timeline({ onComplete: () => { this.covering = true; } });
    tl.fromTo(this.el, { clipPath: 'circle(0% at 50% 46%)' }, { clipPath: 'circle(140% at 50% 46%)', duration: reducedMotion ? 0.4 : 1.35, ease: 'expo.inOut' });
    tl.fromTo('#era-canvas', { scale: 1.18 }, { scale: 1, duration: 2.2, ease: 'power3.out' }, 0);
    tl.add(this._textIn(), 0.55);
    tl.fromTo('.era__top, .era__nav', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8 }, 0.9);
    $('#era-panel').scrollTop = 0;
    setTimeout(() => $('#era-close').focus({ preventScroll: true }), 50);
  }

  close() {
    if (!this.isOpen || this.closing) return;
    this.closing = true;
    this.covering = false;
    gsap.to(this.el, {
      clipPath: 'circle(0% at 50% 46%)', duration: reducedMotion ? 0.3 : 0.95, ease: 'expo.inOut',
      onComplete: () => {
        this.el.hidden = true;
        this.isOpen = false;
        this.closing = false;
        this._clear();
      },
    });
    this.onClose();
  }

  go(d) {
    const j = this.index + d;
    if (j < 0 || j >= STAGES.length || this.navigating) return;
    this.navigating = true;
    const dir = Math.sign(d);
    const tl = gsap.timeline({ onComplete: () => { this.navigating = false; } });
    tl.to(['#era-canvas', '#era-svg'], { autoAlpha: 0, duration: 0.4, ease: 'power2.in' })
      .to(['.era__headline', '#era-panel'], { autoAlpha: 0, x: -24 * dir, duration: 0.35, ease: 'power2.in' }, 0)
      .add(() => {
        this.index = j;
        this._build(j);
        this._fillText(j);
        this.onNavigate(j);
        gsap.set(['.era__headline', '#era-panel'], { x: 0, autoAlpha: 1 });
        $('#era-panel').scrollTop = 0;
      })
      .fromTo(['#era-canvas', '#era-svg'], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.7, ease: 'power2.out' })
      .fromTo('#era-canvas', { scale: 1.06 }, { scale: 1, duration: 1.4, ease: 'power3.out' }, '<')
      .add(() => { this._textIn(); }, '<0.05');
  }

  // ───────── text
  _fillText(i) {
    const s = STAGES[i];
    $('#era-index').textContent = String(i + 1).padStart(2, '0');
    $('#era-total').textContent = String(STAGES.length);
    $('#era-eyebrow').textContent = s.eyebrow;
    const title = $('#era-title');
    title.innerHTML = s.name.split(' ').map((w) => `<span class="word">${[...w].map((c) => `<span class="ch">${c}</span>`).join('')}</span>`).join(' ');
    title.setAttribute('aria-label', s.name);
    $('#era-when').textContent = s.when;
    $('#era-lead').textContent = s.lead;
    $('#era-facts').innerHTML = s.facts.map((f) => `<li>${f}</li>`).join('');
    const vit = VITAL_KEYS.map((k) => `<div><dt>${VITAL_LABELS[k]}</dt><dd>${formatVital(k, s.vitals[k], s)}</dd></div>`).join('');
    $('#era-vitals').innerHTML = `${vit}<div class="wide"><dt>Life</dt><dd>${s.life}</dd></div>`;
    $('#era-evidence').textContent = s.evidence;
    const conf = $('#era-confidence');
    conf.hidden = !s.confidence;
    if (s.confidence) conf.innerHTML = `<strong>Prediction confidence</strong>${s.confidence}`;
    const prev = STAGES[i - 1], next = STAGES[i + 1];
    $('#era-prev').disabled = !prev;
    $('#era-next').disabled = !next;
    $('#era-prev-label').textContent = prev ? prev.name : '';
    $('#era-next-label').textContent = next ? next.name : '';
    $('#era-prev').setAttribute('aria-label', prev ? `Previous era: ${prev.name}` : 'No previous era');
    $('#era-next').setAttribute('aria-label', next ? `Next era: ${next.name}` : 'No next era');
  }

  _textIn() {
    const tl = gsap.timeline();
    if (reducedMotion) { tl.fromTo(['.era__headline', '#era-panel'], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }); return tl; }
    tl.fromTo('#era-eyebrow', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power3.out' })
      .fromTo('#era-title .ch', { yPercent: 110, autoAlpha: 0, rotate: 6 }, { yPercent: 0, autoAlpha: 1, rotate: 0, duration: 1.0, stagger: 0.022, ease: 'expo.out' }, '<0.1')
      .fromTo('#era-when', { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power3.out' }, '<0.3')
      .fromTo('#era-panel', { autoAlpha: 0, x: 36 }, { autoAlpha: 1, x: 0, duration: 1.0, ease: 'power3.out' }, '<-0.2')
      .fromTo('#era-facts li', { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.07, ease: 'power2.out' }, '<0.3');
    return tl;
  }

  // ───────── scene build
  _clear() {
    this.tweens.forEach((t) => t.kill());
    this.tweens = [];
    if (this.script) { this.script.kill(); this.script = null; }
    this.parallax = null;
    this.svg.innerHTML = '';
  }

  _build(i) {
    this._clear();
    const stage = STAGES[i];
    const sc = SCENES[stage.id];
    this._setUniforms(sc.u);
    this.U.uTime.value = 0;
    const r = C.rng(1000 + i * 7919);
    const ink = sc.ink || '#0a0a0a', haze = sc.haze || '#444444';

    // defs
    let defs = `<defs>
      <radialGradient id="fireGlow"><stop offset="0" stop-color="#ffb060" stop-opacity="0.55"/><stop offset="1" stop-color="#ff7a2a" stop-opacity="0"/></radialGradient>
      <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
    if (sc.ground) defs += `<linearGradient id="gnd${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sc.ground.top}"/><stop offset="1" stop-color="${sc.ground.bottom}"/></linearGradient>`;
    defs += '</defs>';

    // expand scattered items and sort far → near
    const items = [];
    for (const it of sc.items || []) {
      if (it.n) {
        for (let k = 0; k < it.n; k++) {
          const x = it.x[0] + r() * (it.x[1] - it.x[0]);
          const y = it.y[0] + r() * (it.y[1] - it.y[0]);
          const s = it.s[0] + r() * (it.s[1] - it.s[0]);
          items.push({ ...it, x, y, s, n: 0, flip: it.flip ?? (r() < 0.5 && !['walk', 'swim', 'fly', 'crawl'].includes(it.anim)), idx: k });
        }
      } else items.push({ ...it });
    }
    items.sort((a, b) => (a.depth - b.depth) || (a.y - b.y));

    const mk = (cls) => { const g = document.createElementNS(NS, 'g'); g.setAttribute('class', cls); return g; };
    const back = mk('layer-back'), mid = mk('layer-mid'), near = mk('layer-near');
    this.svg.innerHTML = defs;
    this.svg.append(back, mid, near);
    this.svg.style.setProperty('--rim', `${mixHex(ink, '#ffffff', 0.28)}`);
    const groundY = sc.ground ? sc.ground.y : 9999;
    if (sc.ground) {
      const g = document.createElementNS(NS, 'path');
      g.setAttribute('d', C.groundPath(r, sc.ground));
      g.setAttribute('fill', `url(#gnd${i})`);
      near.appendChild(g);
    }

    const nodes = [];
    for (const it of items) {
      const kind = KINDS[it.k];
      if (!kind) continue;
      const depth = it.depth ?? 1;
      const color = it.color || mixHex(ink, haze, Math.max(0, 1 - depth) * 0.8);
      // placement uses static attributes; GSAP only translates `mover` and animates parts of `inner`
      const outer = document.createElementNS(NS, 'g');
      outer.setAttribute('class', `item item--${it.k}`);
      outer.setAttribute('fill', color);
      outer.setAttribute('color', color);
      outer.setAttribute('transform', `translate(${it.x.toFixed(1)} ${it.y.toFixed(1)})`);
      const mover = document.createElementNS(NS, 'g');
      const scaler = document.createElementNS(NS, 'g');
      scaler.setAttribute('transform', `scale(${(it.flip ? -it.s : it.s).toFixed(3)} ${it.s.toFixed(3)})`);
      const inner = document.createElementNS(NS, 'g');
      inner.setAttribute('class', 'inner');
      inner.innerHTML = kind[0](it, r);
      scaler.appendChild(inner);
      mover.appendChild(scaler);
      outer.appendChild(mover);
      (depth < 0.5 ? back : it.y < groundY - 40 ? mid : near).appendChild(outer);
      nodes.push({ it, outer: mover, inner, anim: it.anim || kind[1] });
    }

    for (const n of nodes) this._animate(n, r);

    // entrance
    if (!reducedMotion) {
      this.tweens.push(gsap.from(near, { y: 40, duration: 1.8, ease: 'power3.out' }));
      this.tweens.push(gsap.from(mid, { y: 24, duration: 2.0, ease: 'power3.out' }));
      this.tweens.push(gsap.from(back, { y: 14, duration: 2.2, ease: 'power3.out' }));
    }
    this.parallax = [{ el: back, depth: 0.35 }, { el: mid, depth: 0.65 }, { el: near, depth: 1 }].map((p) => ({
      ...p,
      qx: gsap.quickTo(p.el, 'x', { duration: 1.2, ease: 'power3.out' }),
      qy: gsap.quickTo(p.el, 'y', { duration: 1.2, ease: 'power3.out' }),
    }));
    this._runScript(sc.script);
  }

  _animate({ it, outer, inner, anim }, r) {
    const T = (t) => { this.tweens.push(t); return t; };
    if (reducedMotion && anim !== 'rotor') return;
    const legs = (cls) => inner.querySelectorAll(cls);
    const stride = 0.55 + (it.s > 1 ? 0.25 : 0);
    const walkLegs = (period) => {
      const a = [...legs('.lf1'), ...legs('.lb2')], b = [...legs('.lf2'), ...legs('.lb1')];
      if (a.length) T(gsap.fromTo(a, { rotation: -16 }, { rotation: 16, transformOrigin: '50% 0%', duration: period, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
      if (b.length) T(gsap.fromTo(b, { rotation: 16 }, { rotation: -16, transformOrigin: '50% 0%', duration: period, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
      const body = inner.querySelector('.body');
      if (body) T(gsap.to(body, { y: -1.6, duration: period / 2, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
      const head = inner.querySelector('.head');
      if (head) T(gsap.to(head, { rotation: 2.5, transformOrigin: '0% 100%', duration: period, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
    };
    const across = (dur, range, extra = {}) => {
      const [x0, x1] = range;
      const t = T(gsap.fromTo(outer, { x: x0 - it.x }, { x: x1 - it.x, duration: dur, ease: 'none', repeat: -1, ...extra }));
      t.progress(it.start ?? (it.herd || it.school || it.flock ? Math.min(0.98, 0.25 + (it.idx || 0) * 0.035 + r() * 0.02) : r() * 0.8));
      return t;
    };
    switch (anim) {
      case 'sway': {
        const target = inner.querySelector('.sway') || inner;
        T(gsap.fromTo(target, { rotation: -1.4 - r() }, { rotation: 1.4 + r(), transformOrigin: '50% 100%', duration: 2.5 + r() * 2.5, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: -r() * 4 }));
        break;
      }
      case 'walk': {
        walkLegs(stride * (it.k === 'sauropod' || it.k === 'mammoth' || it.k === 'deinotherium' ? 1.6 : it.k === 'horse' ? 0.7 : 1));
        if (it.range) across(it.dur || 60, it.range);
        break;
      }
      case 'crawl': {
        const segs = inner.querySelectorAll('.seg');
        if (segs.length) T(gsap.to(segs, { y: -1.4, duration: 0.35, ease: 'sine.inOut', stagger: { each: 0.06, repeat: -1, yoyo: true } }));
        walkLegs(0.6);
        const range = it.range || [it.x - 60, it.x + 60];
        if (it.range) across(it.dur || 60, range);
        else T(gsap.fromTo(outer, { x: range[0] - it.x }, { x: range[1] - it.x, duration: 14 + r() * 10, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: -r() * 10 }));
        break;
      }
      case 'swim': {
        const range = it.range || [-200, 1800];
        across((it.dur || 30) * (it.school ? 1 : 1), it.flip ? [range[0], range[1]] : range);
        T(gsap.to(inner, { y: 10 + r() * 10, duration: 2 + r() * 2, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: -r() * 3 }));
        const tail = inner.querySelectorAll('.tailfin');
        if (tail.length) T(gsap.fromTo(tail, { rotation: -14 }, { rotation: 14, transformOrigin: '100% 50%', duration: 0.35, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
        const flaps = inner.querySelectorAll('.flap');
        if (flaps.length) T(gsap.fromTo(flaps, { scaleY: 0.5 }, { scaleY: 1.2, transformOrigin: '50% 50%', duration: 0.5, ease: 'sine.inOut', stagger: { each: 0.06, repeat: -1, yoyo: true } }));
        if (it.school) gsap.set(outer, { y: (r() - 0.5) * 40 });
        break;
      }
      case 'fly': {
        const range = it.range || (it.flip ? [1800, -200] : [-200, 1800]);
        across(it.dur || 30, range);
        T(gsap.to(inner, { y: -20 - r() * 20, duration: 2.5 + r() * 2, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: -r() * 3 }));
        const wings = inner.querySelectorAll('.wings');
        if (wings.length) {
          const fast = it.k === 'dragonfly';
          T(gsap.fromTo(wings, { scaleY: fast ? 1 : 1 }, { scaleY: fast ? -0.5 : -0.45, transformOrigin: fast ? '50% 100%' : '50% 60%', duration: fast ? 0.07 : it.k === 'pterosaur' ? 0.6 : 0.24, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: -r() }));
        }
        const blink = inner.querySelectorAll('.blink');
        if (blink.length) T(gsap.to(blink, { opacity: 0.1, duration: 0.5, repeat: -1, yoyo: true, ease: 'steps(1)' }));
        break;
      }
      case 'float': {
        T(gsap.to(outer, { y: -60 - r() * 40, duration: 6 + r() * 4, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: -r() * 5 }));
        T(gsap.fromTo(inner, { scaleY: 1, scaleX: 1 }, { scaleY: 0.86, scaleX: 1.08, transformOrigin: '50% 0%', duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
        break;
      }
      case 'idle': {
        const head = inner.querySelector('.head');
        if (head) T(gsap.to(head, { rotation: -5, transformOrigin: '20% 100%', duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
        T(gsap.to(inner, { scaleY: 1.012, transformOrigin: '50% 100%', duration: 1.6, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
        break;
      }
      case 'flicker': {
        const fl = inner.querySelector('.flame'), glow = inner.querySelector('.fireglow');
        if (fl) T(gsap.to(fl, { scaleY: 'random(0.8, 1.3)', scaleX: 'random(0.88, 1.06)', transformOrigin: '50% 100%', duration: 0.11, repeat: -1, repeatRefresh: true, ease: 'sine.inOut' }));
        if (glow) T(gsap.to(glow, { opacity: 0.65, duration: 0.18, repeat: -1, yoyo: true, ease: 'sine.inOut' }));
        break;
      }
      case 'rotor': {
        const rot = inner.querySelector('.rotor');
        if (rot) T(gsap.to(rot, { rotation: 360, svgOrigin: '0 -150', duration: 5 + r() * 3, repeat: -1, ease: 'none' }));
        break;
      }
      case 'pulse': {
        const lines = inner.querySelectorAll('.glowline');
        if (lines.length) T(gsap.to(lines, { opacity: 0.45, duration: 1.2 + r(), yoyo: true, repeat: -1, ease: 'sine.inOut', stagger: 0.3 }));
        break;
      }
      case 'twinkle': {
        const wins = [...inner.querySelectorAll('.win')];
        for (let k = 0; k < Math.min(40, wins.length); k++) {
          const w = wins[Math.floor(r() * wins.length)];
          T(gsap.to(w, { opacity: 0.05, duration: 0.2, delay: 2 + r() * 12, repeat: -1, repeatDelay: 6 + r() * 10, yoyo: true }));
        }
        const blink = inner.querySelectorAll('.blink');
        if (blink.length) T(gsap.to(blink, { opacity: 0.1, duration: 0.6, repeat: -1, yoyo: true, ease: 'steps(1)', stagger: 0.2 }));
        break;
      }
      default:
    }
  }

  // ───────── per-scene timelines
  _runScript(name) {
    const U = this.U;
    if (!name || reducedMotion) return;
    if (name === 'pulse') {
      this.script = gsap.to(U.uSunGlow, { value: U.uSunGlow.value * 1.25, duration: 2.4, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    }
    if (name === 'birth') {
      this.script = gsap.to(U.uPlanetA.value, { w: 1, duration: 1.8, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    }
    if (name === 'theia') {
      const A = U.uPlanetA.value, B = U.uPlanetB.value;
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.5 });
      tl.set(B, { x: -80, y: 180, z: 78, w: 0 })
        .set(A, { w: 0.6 })
        .set(U.uDebris, { value: 0 })
        .to(B, { x: A.x - 150, y: A.y - 70, duration: 4.2, ease: 'power2.in' })
        .add(() => { B.z = 0; })
        .to(U.uFlash, { value: 1.1, duration: 0.08 })
        .to(U.uFlash, { value: 0, duration: 1.6, ease: 'power2.out' })
        .to(A, { w: 1, duration: 0.4 }, '<')
        .to(U.uDebris, { value: 1, duration: 2.5, ease: 'power2.out' }, '<')
        .to({}, { duration: 4 })
        .to(U.uDebris, { value: 0.35, duration: 2 });
      this.script = tl;
    }
    if (name === 'chicxulub') {
      const F = U.uFireball.value;
      const sky = { top: U.uSkyTop.value.clone(), hor: U.uSkyHor.value.clone() };
      const dark = { top: new THREE.Color('#0a0606'), hor: new THREE.Color('#5a2a1a') };
      const k = { v: 0 };
      const applySky = () => { U.uSkyTop.value.copy(sky.top).lerp(dark.top, k.v); U.uSkyHor.value.copy(sky.hor).lerp(dark.hor, k.v); };
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.6 });
      tl.set(F, { z: 0, w: 0, y: 0 }).set(U.uShock, { value: 0 }).set(k, { v: 0, onComplete: applySky })
        .to({}, { duration: 1.2 })
        .to(F, { w: 1, duration: 0.4 })
        .to(F, { z: 1, y: 14, duration: 2.6, ease: 'power1.in' }, '<')
        .set(F, { w: 0 })
        .to(U.uFlash, { value: 1.4, duration: 0.06 })
        .to(U.uFlash, { value: 0, duration: 2.2, ease: 'power2.out' })
        .to(U.uShock, { value: 1, duration: 5.5, ease: 'power2.out' }, '<')
        .to(k, { v: 1, duration: 4, ease: 'power2.inOut', onUpdate: applySky }, '<0.8')
        .to({}, { duration: 2 })
        .to(k, { v: 0, duration: 1.5, onUpdate: applySky });
      this.script = tl;
    }
  }

  update(dt) {
    if (!this.isOpen) return;
    this.U.uTime.value += Math.min(dt, 0.05);
    this.renderer.render(this.scene, this.camera);
  }
}
