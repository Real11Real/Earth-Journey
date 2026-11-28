import { STAGES, EONS, formatYears, timeAt } from './data/stages.js';
import { Globe } from './globe/Globe.js';
import { Era } from './era/Era.js';
import { Ambience } from './audio/Ambience.js';
import { formatVital, VITAL_KEYS } from './ui/vitals.js';

const gsap = window.gsap;
const $ = (s) => document.querySelector(s);
const N = STAGES.length;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = {
  u: 0,
  stage: -1,
  mode: 'loading', // loading | intro | globe | era
  playing: false,
  speed: 1,
  journey: null,
  travel: null,
  lastU: 0,
  eventFlags: {},
  scrubbing: false,
};
window.__earth = state; // handy for debugging and automated tests

let markers = [];
const track = $('#tl-track'), scroller = $('#tl-scroller'), playhead = $('#tl-playhead'), fill = $('#tl-fill'), tip = $('#tl-tip'), clockEl = $('#clock');
let dragMoved = false;

// ───────────────────────── boot ─────────────────────────
let globe;
const audio = new Ambience();
try {
  globe = new Globe($('#globe'), { onReady: () => loaded.texture = true });
} catch (err) {
  console.error(err);
  $('#loader').hidden = true;
  $('#fallback').hidden = false;
  throw err;
}
const loaded = { texture: false, fonts: false };
const fontTimeout = new Promise((r) => setTimeout(r, 2500));
Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), fontTimeout]).then(() => (loaded.fonts = true));

const era = new Era({
  onClose: () => closeEra(),
  onNavigate: (i) => {
    state.u = i;
    setStage(i, true);
    syncHash(i);
  },
});
globe.onClick = () => { if (state.mode === 'globe') openEra(Math.round(state.u)); };

buildTimeline();
bindUI();

// loader progress
const prog = { v: 0 };
const loaderTween = gsap.to(prog, {
  v: 0.9, duration: 2.2, ease: 'power2.out',
  onUpdate: () => ($('#loader-pct').textContent = `${Math.round(prog.v * 100)}%`),
});
(function waitAssets() {
  if (loaded.texture && loaded.fonts) {
    loaderTween.kill();
    gsap.to(prog, {
      v: 1, duration: 0.4,
      onUpdate: () => ($('#loader-pct').textContent = `${Math.round(prog.v * 100)}%`),
      onComplete: start,
    });
  } else setTimeout(waitAssets, 60);
})();

function start() {
  gsap.to('#loader', { autoAlpha: 0, duration: 0.9, ease: 'power2.out', onComplete: () => ($('#loader').hidden = true) });
  const deep = STAGES.findIndex((s) => `#${s.id}` === location.hash);
  if (deep >= 0) {
    state.mode = 'globe';
    state.u = deep;
    showHud(true);
    setStage(deep, true);
    setTimeout(() => openEra(deep), 300);
    return;
  }
  showIntro();
}

// ───────────────────────── intro ─────────────────────────
function showIntro() {
  state.mode = 'intro';
  state.u = 0;
  const intro = $('#intro');
  intro.hidden = false;
  const title = $('#intro-title');
  title.innerHTML = [...'EARTH'].map((c) => `<span class="ch" aria-hidden="true">${c}</span>`).join('');
  const tl = gsap.timeline({ delay: 0.3 });
  tl.from('.intro__kicker', { autoAlpha: 0, y: 12, duration: 1.2, ease: 'power3.out' })
    .from('.intro__title .ch', { yPercent: 60, autoAlpha: 0, filter: 'blur(14px)', duration: 1.6, stagger: 0.09, ease: 'expo.out' }, '-=0.8')
    .from('.intro__sub', { autoAlpha: 0, y: 16, duration: 1.2, ease: 'power3.out' }, '-=1.0')
    .from('.intro__actions .btn', { autoAlpha: 0, y: 16, duration: 1, stagger: 0.12, ease: 'power3.out' }, '-=0.8')
    .from('.intro__hint', { autoAlpha: 0, duration: 1.2 }, '-=0.6');
}

function leaveIntro(play) {
  if (state.mode !== 'intro') return;
  audio.start();
  state.mode = 'globe';
  gsap.to('#intro', {
    autoAlpha: 0, scale: 1.04, duration: 1.1, ease: 'power2.inOut',
    onComplete: () => { $('#intro').hidden = true; },
  });
  showHud();
  if (play) {
    setStage(0, true);
    setTimeout(() => startJourney(true), 700);
  } else {
    travelTo(STAGES.findIndex((s) => s.id === 'today'), { duration: 4.2 });
  }
}

function showHud(instant) {
  const hud = $('#hud');
  hud.hidden = false;
  if (instant) return;
  gsap.from('.topbar', { autoAlpha: 0, y: -16, duration: 1.2, ease: 'power3.out', delay: 0.4 });
  gsap.from('.vitals', { autoAlpha: 0, x: -24, duration: 1.2, ease: 'power3.out', delay: 0.55 });
  gsap.from('.stagecard', { autoAlpha: 0, y: 24, duration: 1.2, ease: 'power3.out', delay: 0.7 });
  gsap.from('.timeline', { autoAlpha: 0, y: 40, duration: 1.2, ease: 'power3.out', delay: 0.5 });
}

// ───────────────────────── journey / travel ─────────────────────────
// "Time-warp" easing: lingers at each era, sweeps quickly between them.
const WARP = 0.82;
const warpU = (p) => p - (WARP * Math.sin(2 * Math.PI * p)) / (2 * Math.PI);
function invWarpU(u) { // numeric inverse (monotonic), a few Newton steps
  let p = u;
  for (let k = 0; k < 6; k++) p -= (warpU(p) - u) / (1 - WARP * Math.cos(2 * Math.PI * p));
  return p;
}

function startJourney(fromStart) {
  stopTravel();
  if (fromStart || state.u >= N - 1.01) state.u = 0;
  const p0 = invWarpU(state.u);
  const proxy = { p: p0 };
  const perStage = reducedMotion ? 9 : 6.2;
  state.playing = true;
  $('#play-btn').classList.add('is-playing');
  $('#play-btn').setAttribute('aria-label', 'Pause the journey');
  state.journey = gsap.to(proxy, {
    p: N - 1, duration: (N - 1 - p0) * perStage, ease: 'none',
    onUpdate: () => { state.u = warpU(proxy.p); },
    onComplete: () => { stopJourney(); finale(); },
  });
  state.journey.timeScale(state.speed);
}
function stopJourney() {
  if (state.journey) state.journey.kill();
  state.journey = null;
  state.playing = false;
  $('#play-btn').classList.remove('is-playing');
  $('#play-btn').setAttribute('aria-label', 'Play the journey');
}
function stopTravel() {
  if (state.travel) state.travel.kill();
  state.travel = null;
}
function travelTo(i, { duration } = {}) {
  stopJourney();
  stopTravel();
  globe.resetView(1.4);
  const d = Math.abs(i - state.u);
  return new Promise((resolve) => {
    if (d < 0.001) { state.u = i; resolve(); return; }
    state.travel = gsap.to(state, {
      u: i, duration: duration ?? clamp(0.9 + d * 0.16, 1.1, 3.6), ease: d > 3 ? 'power3.inOut' : 'power2.inOut',
      onComplete: () => { state.travel = null; resolve(); },
    });
  });
}
function finale() {
  const card = $('.stagecard');
  gsap.fromTo(card, { autoAlpha: 0.4 }, { autoAlpha: 1, duration: 1.2 });
}

// ───────────────────────── era scenes ─────────────────────────
async function openEra(i) {
  if (state.mode === 'era' || state.opening) return;
  state.opening = true;
  stopJourney();
  await travelTo(i);
  state.mode = 'era';
  state.opening = false;
  audio.whoosh();
  era.open(i);
  syncHash(i);
}
function closeEra() {
  state.mode = 'globe';
  globe.resetView(0.01);
  syncHash(null);
  setStage(Math.round(state.u), true);
  audio.whoosh(true);
}
function syncHash(i) {
  try {
    const h = i == null ? '' : `#${STAGES[i].id}`;
    history.replaceState(null, '', h || location.pathname + location.search);
  } catch (e) { /* sandboxed frames may refuse history changes */ }
}

// ───────────────────────── HUD updates ─────────────────────────
const sc = {
  index: $('#sc-index'), eyebrow: $('#sc-eyebrow'), title: $('#sc-title'), when: $('#sc-when'), caption: $('#sc-caption'),
};
let cardTl = null;
function setStage(i, instant) {
  if (i === state.stage && !instant) return;
  const prev = state.stage;
  state.stage = i;
  const s = STAGES[i];
  audio.setStage(i);
  markers.forEach((m, k) => {
    m.classList.toggle('is-active', k === i);
    m.classList.toggle('is-past', k < i);
    m.setAttribute('aria-current', k === i ? 'step' : 'false');
  });
  updateVitals(i, instant || prev < 0);
  const apply = () => {
    sc.index.textContent = String(i + 1).padStart(2, '0');
    sc.eyebrow.textContent = s.eyebrow;
    sc.title.textContent = s.name;
    sc.when.textContent = s.when;
    sc.caption.innerHTML = s.caption.split(' ').map((w) => `<span class="word">${w}</span>`).join(' ');
  };
  if (cardTl) cardTl.kill();
  if (instant || reducedMotion) {
    apply();
    gsap.set(['#sc-title', '#sc-when', '.stagecard__eyebrow', '#sc-caption'], { clearProps: 'opacity,visibility,transform' });
    return;
  }
  cardTl = gsap.timeline();
  cardTl.to(['.stagecard__eyebrow', '#sc-title', '#sc-when', '#sc-caption'], { autoAlpha: 0, y: -10, duration: 0.22, stagger: 0.03, ease: 'power2.in' })
    .add(apply)
    .set('#sc-caption', { autoAlpha: 1, y: 0 })
    .fromTo(['.stagecard__eyebrow', '#sc-title', '#sc-when'], { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.06, ease: 'power3.out' })
    .add(() => {
      const words = sc.caption.querySelectorAll('.word');
      if (words.length) cardTl.add(gsap.fromTo(words, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.012, ease: 'power2.out' }), '<');
    }, '-=0.5');
}

const vitalEls = Object.fromEntries(VITAL_KEYS.map((k) => [k, $(`#v-${k}`)]));
const vitalVals = {};
function updateVitals(i, instant) {
  const s = STAGES[i];
  for (const k of VITAL_KEYS) {
    const el = vitalEls[k];
    const to = s.vitals[k];
    const from = vitalVals[k];
    gsap.killTweensOf(vitalVals, k);
    if (to == null || from == null || instant || reducedMotion) {
      vitalVals[k] = to;
      el.textContent = formatVital(k, to, s);
      continue;
    }
    gsap.to(vitalVals, {
      [k]: to, duration: 0.9, ease: 'power2.out',
      onUpdate: () => (el.textContent = formatVital(k, vitalVals[k], s)),
    });
  }
  $('#v-life').textContent = s.life;
}

let lastClock = '';
function updateHud() {
  const f = state.u / (N - 1);
  playhead.style.left = `${f * 100}%`;
  fill.style.width = `${f * 100}%`;
  const near = Math.round(state.u);
  const atAnchor = Math.abs(state.u - near) < 0.02;
  const txt = atAnchor ? STAGES[near].when : formatYears(timeAt(state.u));
  if (txt !== lastClock) { clockEl.textContent = txt; lastClock = txt; }
  if (near !== state.stage && state.mode !== 'era') setStage(near);
  // keep the playhead in view on narrow screens
  if (scroller.scrollWidth > scroller.clientWidth + 4 && !state.scrubbing) {
    const x = f * track.clientWidth - scroller.clientWidth / 2;
    scroller.scrollLeft += (x - scroller.scrollLeft) * 0.1;
  }
}

const EVENTS = [
  { name: 'theia', at: 2, enter: 0.42, exit: 0.75 },
  { name: 'chicxulub', at: 17, enter: 0.32, exit: 0.75 },
];
function checkEvents() {
  for (const ev of EVENTS) {
    const d = Math.abs(state.u - ev.at);
    if (d < ev.enter && !state.eventFlags[ev.name]) {
      state.eventFlags[ev.name] = true;
      globe.playEvent(ev.name);
      audio.boom(ev.name === 'theia' ? 3.2 : 2.4);
    } else if (d > ev.exit) state.eventFlags[ev.name] = false;
  }
}

// ───────────────────────── timeline ─────────────────────────
function buildTimeline() {
  const bands = $('#tl-bands');
  for (const e of EONS) {
    const a = Math.max(0, (e.from - 0.5) / (N - 1)), b = Math.min(1, (e.to + 0.5) / (N - 1));
    const el = document.createElement('div');
    el.className = `band${e.id === 'future' ? ' band--future' : ''}`;
    el.style.left = `calc(${a * 100}% + 1px)`;
    el.style.width = `calc(${(b - a) * 100}% - 2px)`;
    el.style.background = e.color;
    el.textContent = e.name;
    bands.appendChild(el);
  }
  const mk = $('#tl-markers');
  markers = STAGES.map((s, i) => {
    const b = document.createElement('button');
    const eon = EONS.find((e) => i >= e.from && i <= e.to);
    b.type = 'button';
    b.className = `marker${s.id === 'today' ? ' marker--today' : ''}`;
    b.style.left = `${(i / (N - 1)) * 100}%`;
    b.style.setProperty('--c', eon.color);
    b.setAttribute('aria-label', `${s.name}, ${s.when}. Open this era.`);
    // keyboard activation (Enter/Space); pointer clicks are resolved in the track's pointerup
    b.addEventListener('click', (e) => { e.stopPropagation(); if (e.detail === 0) openEra(i); });
    b.addEventListener('pointerenter', () => showTip(i));
    b.addEventListener('pointerleave', hideTip);
    b.addEventListener('focus', () => showTip(i));
    b.addEventListener('blur', hideTip);
    mk.appendChild(b);
    return b;
  });
}
function showTip(i) {
  tip.querySelector('strong').textContent = STAGES[i].name;
  tip.querySelector('em').textContent = STAGES[i].when;
  const x = (i / (N - 1)) * track.clientWidth;
  const half = tip.offsetWidth / 2 || 90;
  tip.style.left = `${clamp(x, half - 6, track.clientWidth - half + 6)}px`;
  tip.classList.add('is-on');
}
function hideTip() { tip.classList.remove('is-on'); }

function bindScrub() {
  let down = false, sx = 0, downMarker = -1;
  const uFromX = (clientX) => {
    const r = track.getBoundingClientRect();
    return clamp((clientX - r.left) / r.width, 0, 1) * (N - 1);
  };
  const quick = gsap.quickTo(state, 'u', { duration: 0.45, ease: 'power3.out' });
  track.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'globe') return;
    down = true; dragMoved = false; sx = e.clientX;
    downMarker = markers.indexOf(e.target.closest('.marker'));
    state.scrubbing = true;
    stopJourney(); stopTravel();
    track.setPointerCapture(e.pointerId);
  });
  track.addEventListener('pointermove', (e) => {
    if (!down) return;
    if (Math.abs(e.clientX - sx) > 4) dragMoved = true;
    if (dragMoved) quick(uFromX(e.clientX));
  });
  const up = (e) => {
    if (!down) return;
    down = false; state.scrubbing = false;
    if (!dragMoved) {
      // pointer capture routes the click to the track, so resolve marker clicks here
      if (downMarker >= 0) openEra(downMarker);
      else travelTo(Math.round(uFromX(e.clientX)));
    } else {
      // settle on the nearest era so the card and globe match
      gsap.to(state, { u: Math.round(uFromX(e.clientX)), duration: 0.6, ease: 'power2.out', overwrite: true });
    }
    setTimeout(() => (dragMoved = false), 0);
  };
  track.addEventListener('pointerup', up);
  track.addEventListener('pointercancel', up);
}

// ───────────────────────── UI wiring ─────────────────────────
function bindUI() {
  $('#begin').addEventListener('click', () => leaveIntro(true));
  $('#explore').addEventListener('click', () => leaveIntro(false));
  $('#step-in').addEventListener('click', () => openEra(Math.round(state.u)));
  $('#play-btn').addEventListener('click', () => {
    audio.start();
    if (state.playing) stopJourney(); else startJourney(state.u >= N - 1.01);
  });
  document.querySelectorAll('.speed button').forEach((b) => b.addEventListener('click', () => {
    state.speed = Number(b.dataset.speed);
    document.querySelectorAll('.speed button').forEach((x) => x.classList.toggle('is-on', x === b));
    if (state.journey) state.journey.timeScale(state.speed);
  }));
  const soundBtn = $('#sound-btn');
  const setSoundUi = () => {
    soundBtn.setAttribute('aria-pressed', String(!audio.muted));
    soundBtn.setAttribute('aria-label', audio.muted ? 'Sound off' : 'Sound on');
  };
  setSoundUi();
  soundBtn.addEventListener('click', () => { audio.start(); audio.setMuted(!audio.muted); setSoundUi(); });
  const about = $('#about');
  $('#about-btn').addEventListener('click', () => { stopJourney(); about.showModal(); });
  about.addEventListener('click', (e) => { if (e.target === about) about.close(); });
  $('#brand').addEventListener('click', (e) => { e.preventDefault(); if (state.mode === 'globe') travelTo(0); });
  bindScrub();

  window.addEventListener('resize', () => { globe.resize(); era.resize(); });
  window.addEventListener('keydown', (e) => {
    if (about.open || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (state.mode === 'intro') { if (e.key === 'Enter') leaveIntro(true); return; }
    if (e.key === 'm' || e.key === 'M') { audio.start(); audio.setMuted(!audio.muted); setSoundUi(); return; }
    if (state.mode === 'era') {
      if (e.key === 'Escape') { e.preventDefault(); era.close(); }
      else if (e.key === 'ArrowRight') era.go(1);
      else if (e.key === 'ArrowLeft') era.go(-1);
      return;
    }
    if (state.mode !== 'globe') return;
    if (e.key === ' ' && tag !== 'button') { e.preventDefault(); $('#play-btn').click(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); travelTo(clamp(Math.round(state.u) + 1, 0, N - 1)); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); travelTo(clamp(Math.round(state.u) - 1, 0, N - 1)); }
    else if (e.key === 'Enter' && tag !== 'button') openEra(Math.round(state.u));
  });
  document.addEventListener('visibilitychange', () => audio.setHidden(document.hidden));
}

// ───────────────────────── render loop ─────────────────────────
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const speed = Math.abs(state.u - state.lastU) / Math.max(dt, 1e-3);
  state.lastU = state.u;
  globe.warp += (clamp((speed - 2.2) / 6, 0, 0.85) - globe.warp) * 0.12;
  if (!era.covering) {
    globe.setU(state.u);
    globe.update(dt);
  }
  if (era.isOpen) era.update(dt);
  if (state.mode === 'globe' || state.mode === 'intro') {
    updateHud();
    checkEvents();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
