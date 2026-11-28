// Silhouette library for the era scenes. Every builder returns SVG markup for a figure
// standing on y = 0 (or centred on 0,0 for swimmers and flyers), facing right.
// Animated parts carry class names that Era.js drives with GSAP.

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (n) => Math.round(n * 10) / 10;
const pts = (arr) => arr.map((p) => `${f(p[0])},${f(p[1])}`).join(' ');

// tapered limb/neck polygon between two points
function taper(x0, y0, x1, y1, w0, w1) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l, ny = dx / l;
  return `<polygon points="${pts([[x0 + nx * w0 / 2, y0 + ny * w0 / 2], [x1 + nx * w1 / 2, y1 + ny * w1 / 2], [x1 - nx * w1 / 2, y1 - ny * w1 / 2], [x0 - nx * w0 / 2, y0 - ny * w0 / 2]])}"/>`;
}
const D2R = Math.PI / 180;

// ─────────────── animals ───────────────
export function quadruped(o) {
  const { L, H, legH, legW = 10, neck, head, tail, extras = [] } = o;
  const cy = -(legH + H / 2);
  const top = cy - H / 2;
  let s = '';
  const leg = (x, cls, w = legW, extra = 0) => {
    const y0 = cy + H * 0.15;
    return `<g class="leg ${cls}"><path d="M${f(x - w / 2)} ${f(y0)} L${f(x + w / 2)} ${f(y0)} L${f(x + w * 0.38)} ${f(-2)} Q${f(x + w * 0.45)} 0 ${f(x + w * 0.2)} 0 L${f(x - w * 0.55)} 0 Q${f(x - w * 0.55)} -2 ${f(x - w * 0.42)} ${f(-4 - extra)} Z"/></g>`;
  };
  // far legs (drawn first, slightly lighter)
  s += `<g class="far" opacity="0.82">${leg(L * 0.3, 'lf2', legW * (o.frontW || 1))}${leg(-L * 0.28, 'lb2')}</g>`;
  // tail
  if (tail) {
    const tx = -L / 2 + 4, ty = cy - H * 0.12;
    const ex = tx - Math.cos(tail.ang * D2R) * tail.len, ey = ty - Math.sin(tail.ang * D2R) * tail.len;
    s += `<g class="tail">${taper(tx, ty, ex, ey, tail.w, 2)}</g>`;
  }
  // body
  s += `<ellipse cx="0" cy="${f(cy)}" rx="${f(L / 2)}" ry="${f(H / 2)}"/>`;
  if (o.hump) s += `<ellipse cx="${f(L * o.hump.x)}" cy="${f(top + H * 0.32)}" rx="${f(L * o.hump.rx)}" ry="${f(H * o.hump.ry)}"/>`;
  // neck & head
  let hx = L / 2, hy = cy - H * 0.2;
  if (neck) {
    const nx0 = L * 0.38, ny0 = cy - H * 0.18;
    hx = nx0 + Math.cos(neck.ang * D2R) * neck.len;
    hy = ny0 + Math.sin(neck.ang * D2R) * neck.len;
    s += `<g class="neck">${taper(nx0, ny0, hx, hy, neck.w0, neck.w1)}</g>`;
  }
  let hs = '';
  if (head) {
    hs += `<ellipse cx="${f(hx + head.rx * 0.4)}" cy="${f(hy)}" rx="${f(head.rx)}" ry="${f(head.ry)}" transform="rotate(${head.rot || 0} ${f(hx)} ${f(hy)})"/>`;
    if (head.snout) hs += taper(hx + head.rx * 0.6, hy + head.ry * 0.1, hx + head.rx * 0.6 + head.snout, hy + head.ry * 0.35 + (head.snoutDrop || 0), head.ry * 1.3, head.ry * 0.7);
  }
  for (const e of extras) {
    if (e === 'trunk') hs += `<path d="M${f(hx + head.rx * 1.1)} ${f(hy)} C${f(hx + head.rx * 1.6)} ${f(hy + 20)} ${f(hx + head.rx * 1.4)} ${f(hy + 40)} ${f(hx + head.rx * 1.05)} ${f(hy + 52)} L${f(hx + head.rx * 0.9)} ${f(hy + 48)} C${f(hx + head.rx * 1.1)} ${f(hy + 34)} ${f(hx + head.rx * 1.0)} ${f(hy + 18)} ${f(hx + head.rx * 0.6)} ${f(hy + 8)} Z"/>`;
    if (e === 'tusks') hs += `<path d="M${f(hx + head.rx * 0.9)} ${f(hy + head.ry * 0.5)} C${f(hx + head.rx * 2.2)} ${f(hy + 34)} ${f(hx + head.rx * 2.6)} ${f(hy + 6)} ${f(hx + head.rx * 2.1)} ${f(hy - 6)}" fill="none" stroke="var(--tusk, #e8dcc4)" stroke-width="4" stroke-linecap="round"/>`;
    if (e === 'downTusks') hs += `<path d="M${f(hx + head.rx * 0.7)} ${f(hy + head.ry)} q 4 14 -6 22" fill="none" stroke="var(--tusk, #d8ccb4)" stroke-width="3" stroke-linecap="round"/>`;
    if (e === 'frill') hs = `<ellipse cx="${f(hx - head.rx * 0.2)}" cy="${f(hy - head.ry * 0.6)}" rx="${f(head.rx * 0.8)}" ry="${f(head.ry * 1.6)}" transform="rotate(-25 ${f(hx)} ${f(hy)})"/>` + hs
      + `<polygon points="${pts([[hx + head.rx * 0.5, hy - head.ry * 0.6], [hx + head.rx * 2.2, hy - head.ry * 1.8], [hx + head.rx * 0.9, hy - head.ry * 0.2]])}"/>`
      + `<polygon points="${pts([[hx + head.rx * 1.2, hy - head.ry * 0.2], [hx + head.rx * 2.0, hy - head.ry * 0.9], [hx + head.rx * 1.4, hy + head.ry * 0.1]])}"/>`;
    if (e === 'beakTusk') hs += `<path d="M${f(hx + head.rx * 0.8)} ${f(hy + head.ry * 0.6)} l 2 7" stroke="var(--tusk,#d8ccb4)" stroke-width="2.4" stroke-linecap="round"/>`;
  }
  s += `<g class="head">${hs}</g>`;
  if (extras.includes('fur')) {
    const n = 14; const p = [];
    for (let i = 0; i <= n; i++) { const x = -L / 2 + (L * i) / n; p.push([x, cy + H * 0.42 + (i % 2 ? 12 : 4)]); }
    s += `<polygon points="${pts([[-L / 2, cy], ...p, [L / 2, cy]])}"/>`;
  }
  if (extras.includes('plates')) {
    for (let i = 0; i < 7; i++) { const x = -L * 0.35 + i * L * 0.11; const yy = top + 4; s += `<polygon points="${pts([[x - 6, yy + 4], [x, yy - 14 - (i % 2) * 4], [x + 6, yy + 4]])}"/>`; }
  }
  // near legs
  s += `${leg(L * 0.33, 'lf1', legW * (o.frontW || 1))}${leg(-L * 0.25, 'lb1')}`;
  return `<g class="body">${s}</g>`;
}

export function theropod(o = {}) {
  const k = o.k || 1;
  let s = '';
  // far leg
  s += `<g class="far" opacity="0.8"><g class="leg lb2"><path d="M-6 -78 L8 -78 L4 -40 L10 -6 L22 -2 L22 0 L-2 0 L-4 -8 L-10 -44 Z"/></g></g>`;
  // tail + body
  s += `<path d="M-130 -82 C-90 -96 -40 -104 -6 -104 C20 -104 40 -100 52 -92 L60 -80 C40 -70 10 -64 -10 -66 C-50 -70 -100 -76 -130 -82 Z"/>`;
  // neck and head
  s += `<g class="head"><path d="M40 -98 C48 -112 56 -124 70 -128 C86 -132 106 -128 112 -118 L114 -104 C104 -100 92 -100 82 -100 L84 -94 C76 -92 66 -90 58 -86 Z"/>`;
  s += `<path d="M84 -100 L112 -104 L110 -98 L86 -96 Z" opacity="0.6"/></g>`;
  // tiny arm
  s += `<path d="M50 -84 L58 -74 L62 -76 L56 -70 L52 -72 Z"/>`;
  // near leg
  s += `<g class="leg lb1"><path d="M-14 -86 C0 -96 18 -92 16 -74 L6 -42 L14 -6 L28 -2 L28 0 L4 0 L0 -8 L-12 -44 Z"/></g>`;
  return `<g class="body" transform="scale(${k})">${s}</g>`;
}

export function human(o = {}) {
  const pose = o.pose || 'stand';
  let s = '';
  if (pose === 'sit') {
    s += `<circle cx="2" cy="-40" r="5.5"/><path d="M-6 -34 Q2 -38 8 -33 L10 -18 L18 -14 L20 0 L14 0 L12 -8 L-2 -8 L-8 0 L-12 -2 Z"/>`;
    s += `<path d="M6 -30 L18 -22 L16 -20 L5 -26 Z"/>`;
    return `<g class="body">${s}</g>`;
  }
  s += `<circle cx="0" cy="-66" r="5.4"/>`;
  s += `<path d="M-7 -60 L7 -60 L9 -36 L4 -34 L-4 -34 L-9 -36 Z"/>`; // torso with fur cloak
  s += `<g class="leg lb1"><path d="M-5 -36 L0 -36 L-2 0 L-8 0 Z"/></g><g class="leg lf1"><path d="M0 -36 L5 -36 L7 0 L1 0 Z"/></g>`;
  if (o.spear) s += `<path d="M5 -56 L12 -44 L10 -42 L3 -52 Z"/><line x1="16" y1="-98" x2="9" y2="4" stroke="currentColor" stroke-width="1.6"/><polygon points="16,-104 18,-96 14,-96"/>`;
  else s += `<path d="M-6 -58 L-10 -40 L-7 -40 L-3 -54 Z"/><path d="M6 -58 L10 -40 L7 -40 L3 -54 Z"/>`;
  return `<g class="body">${s}</g>`;
}

export const bird = () => `<g class="wings"><path d="M-16 -3 Q-8 -9 0 0 Q8 -9 16 -3 Q8 -5 0 3 Q-8 -5 -16 -3 Z"/></g>`;

export function pterosaur() {
  return `<g class="wings"><path d="M-4 0 Q-30 -26 -82 -14 Q-50 -6 -6 6 Z"/><path d="M4 0 Q30 -26 82 -14 Q50 -6 6 6 Z"/></g>
    <ellipse cx="0" cy="2" rx="7" ry="10"/><path d="M-3 -6 L0 -14 L3 -6 Z"/><path d="M-2 -10 L0 -30 L2 -10 Z"/><path d="M-1 -12 L-10 -20 L-1 -16 Z"/>`;
}

export function dragonfly() {
  // side view: long abdomen, two pairs of glassy wings raised above the thorax
  return `<g class="wings" opacity="0.6" fill="var(--wing, rgba(220,235,225,.55))"><ellipse cx="8" cy="-15" rx="4.2" ry="16" transform="rotate(-18 8 -2)"/><ellipse cx="-1" cy="-14" rx="3.8" ry="15" transform="rotate(16 -1 -2)"/></g>
    <rect x="-36" y="-1.6" width="50" height="3.2" rx="1.6"/><ellipse cx="9" cy="0" rx="7" ry="3.4"/><circle cx="18" cy="-0.5" r="3.6"/>`;
}

export function trilobite() {
  let s = `<path d="M-25 0 C-27 -6 -20 -12 -6 -13 C8 -14 20 -12 24 -6 C26 -3 26 0 26 0 Z"/>`;
  for (const x of [-15, -8, -1, 6]) s += `<path d="M${x} -1 Q${x + 2} -7 ${x} -12.5" fill="none" stroke="var(--rim, rgba(255,255,255,.22))" stroke-width="1"/>`;
  s += `<circle cx="17" cy="-10" r="2.2" fill="var(--rim, rgba(255,255,255,.35))"/>`;
  s += `<path d="M24 -2 L34 -1 L24 0 Z"/><path d="M-25 -1 L-34 0 L-25 0 Z"/>`;
  return `<g class="body">${s}</g>`;
}

export function anomalocaris() {
  let flaps = '';
  for (let i = 0; i < 9; i++) {
    const x = -38 + i * 9;
    flaps += `<ellipse class="flap" cx="${x}" cy="-9" rx="6" ry="4"/><ellipse class="flap flap--b" cx="${x}" cy="9" rx="6" ry="4"/>`;
  }
  return `<g class="body">${flaps}<path d="M-50 0 C-30 -10 20 -12 40 -6 C48 -4 50 0 48 3 C40 8 -30 10 -50 0 Z"/>
    <path d="M-50 0 L-70 -12 L-64 0 L-70 12 Z"/>
    <path d="M44 0 C58 4 62 14 54 22 C52 18 54 12 46 6 Z"/><path d="M44 -2 C60 0 66 10 60 20 C58 15 58 10 46 3 Z" opacity="0.8"/>
    <circle cx="40" cy="-11" r="3"/><line x1="38" y1="-6" x2="40" y2="-10" stroke="currentColor" stroke-width="2"/></g>`;
}

export const fish = () => `<g class="body"><path d="M-12 0 C-6 -4.5 6 -4.5 13 0 C6 4.5 -6 4.5 -12 0 Z"/><path class="tailfin" d="M-11 0 L-19 -5 L-17 0 L-19 5 Z"/></g>`;

export function jellyfish() {
  let s = `<path d="M-16 0 C-16 -20 16 -20 16 0 C10 -3 -10 -3 -16 0 Z" fill="var(--glow, rgba(200,230,255,.5))"/>`;
  for (let i = 0; i < 6; i++) { const x = -12 + i * 4.8; s += `<path class="tent" d="M${x} -1 q 4 8 0 14 t 0 16" fill="none" stroke="var(--glow, rgba(200,230,255,.45))" stroke-width="1.2"/>`; }
  return `<g class="body">${s}</g>`;
}

export function charnia(h = 100) {
  let ribs = '';
  for (let i = 0; i < 11; i++) { const y = -14 - i * (h * 0.075); const w = 7 * Math.sin(((i + 1) / 12) * Math.PI) + 1; ribs += `<path d="M0 ${f(y)} L${f(-w)} ${f(y - 5)} M0 ${f(y)} L${f(w)} ${f(y - 5)}" stroke="var(--rim, rgba(255,255,255,.25))" stroke-width="1" fill="none"/>`; }
  return `<g class="sway"><ellipse cx="0" cy="0" rx="7" ry="2.4"/><rect x="-1.2" y="-12" width="2.4" height="12"/>
    <path d="M0 -10 C-11 ${f(-h * 0.3)} -10 ${f(-h * 0.72)} 0 ${f(-h * 0.97)} C10 ${f(-h * 0.72)} 11 ${f(-h * 0.3)} 0 -10 Z"/>${ribs}</g>`;
}

export function dickinsonia() {
  let seg = '';
  for (let i = -9; i <= 9; i++) seg += `<line x1="${i * 2.4}" y1="-1" x2="${i * 2.4}" y2="${f(-4.8 * Math.sqrt(Math.max(0, 1 - (i / 10) ** 2)))}" stroke="var(--rim, rgba(255,255,255,.2))" stroke-width="0.8"/>`;
  return `<g class="body"><ellipse cx="0" cy="-2.5" rx="25" ry="5"/>${seg}</g>`;
}

export function sponge(k = 1) {
  return `<g class="sway"><path d="M-6 0 L-10 ${-40 * k} C-10 ${-46 * k} -4 ${-47 * k} -3 ${-42 * k} L-2 ${-12 * k} L2 ${-12 * k} L3 ${-42 * k} C4 ${-47 * k} 10 ${-46 * k} 10 ${-40 * k} L6 0 Z"/></g>`;
}

export function stromatolite(r) {
  const n = 3 + Math.floor(r() * 3);
  let s = '';
  let x = -30;
  for (let i = 0; i < n; i++) {
    const w = 16 + r() * 22, h = 14 + r() * 26;
    s += `<path d="M${f(x)} 0 C${f(x)} ${f(-h)} ${f(x + w)} ${f(-h)} ${f(x + w)} 0 Z"/>`;
    for (let k = 1; k < 4; k++) s += `<path d="M${f(x + w * 0.12 * k)} ${f(-1)} C${f(x + w * 0.12 * k)} ${f(-h + h * 0.22 * k)} ${f(x + w - w * 0.12 * k)} ${f(-h + h * 0.22 * k)} ${f(x + w - w * 0.12 * k)} -1" fill="none" stroke="var(--rim, rgba(255,255,255,.14))" stroke-width="1"/>`;
    x += w * 0.7;
  }
  return `<g class="body">${s}</g>`;
}

export function chimney(h = 120) {
  return `<g class="body"><path d="M-12 0 L-9 ${-h * 0.25} L-13 ${-h * 0.42} L-7 ${-h * 0.62} L-10 ${-h * 0.82} L-4 ${-h} L4 ${-h} L8 ${-h * 0.8} L5 ${-h * 0.62} L11 ${-h * 0.44} L7 ${-h * 0.24} L14 0 Z"/>
    <ellipse cx="0" cy="${-h}" rx="5" ry="2" fill="#ff7a2a" opacity="0.7"/></g>`;
}

export function tiktaalik() {
  return `<g class="body"><path d="M-46 0 C-40 -8 -10 -12 15 -11 C30 -10 42 -7 48 -3 C50 -1 50 0 48 1 C30 2 -20 2 -46 0 Z"/>
    <path d="M-46 0 L-60 -7 L-57 2 Z"/><circle cx="30" cy="-11" r="2.4"/>
    <g class="leg lf1"><path d="M18 -2 L26 6 L22 7 L14 0 Z"/></g><g class="leg lb1"><path d="M-14 -1 L-8 5 L-12 6 L-18 0 Z"/></g></g>`;
}

export function arthropleura() {
  let s = '';
  for (let i = 0; i < 16; i++) {
    const x = -70 + i * 9;
    s += `<g class="seg"><rect x="${x}" y="-11" width="8.4" height="10" rx="3"/><line x1="${x + 3}" y1="-2" x2="${x + 1}" y2="2" stroke="currentColor" stroke-width="1.6"/><line x1="${x + 6}" y1="-2" x2="${x + 7}" y2="2" stroke="currentColor" stroke-width="1.6"/></g>`;
  }
  s += `<ellipse cx="78" cy="-5" rx="7" ry="5"/><line x1="82" y1="-8" x2="94" y2="-16" stroke="currentColor" stroke-width="1.4"/>`;
  return `<g class="body">${s}</g>`;
}

// ─────────────── plants ───────────────
export function branchTree(r, o = {}) {
  const { h = 140, depth = 5, spread = 0.55, w = 9, leaves = false, crown = 'none' } = o;
  let s = '';
  const branch = (x, y, len, ang, wd, d) => {
    const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
    s += taper(x, y, x2, y2, wd, wd * 0.62);
    if (d <= 0) {
      if (leaves) s += `<circle cx="${f(x2)}" cy="${f(y2)}" r="${f(8 + r() * 10)}"/>`;
      return;
    }
    const n = 2 + (r() < 0.35 ? 1 : 0);
    for (let i = 0; i < n; i++) branch(x2, y2, len * (0.62 + r() * 0.18), ang + (i - (n - 1) / 2) * spread + (r() - 0.5) * 0.4, wd * 0.62, d - 1);
  };
  branch(0, 0, h * 0.36, -Math.PI / 2 + (r() - 0.5) * 0.15, w, depth);
  if (crown === 'flat') s += `<ellipse cx="0" cy="${f(-h * 0.92)}" rx="${f(h * 0.62)}" ry="${f(h * 0.12)}"/>`;
  return `<g class="sway">${s}</g>`;
}

export function conifer(h = 160, r) {
  let s = `<rect x="-3" y="${-h * 0.25}" width="6" height="${h * 0.25}"/>`;
  const tiers = 6;
  for (let i = 0; i < tiers; i++) {
    const y = -h * 0.15 - i * (h * 0.8 / tiers);
    const w = (h * 0.32) * (1 - i / (tiers + 1)) * (0.9 + r() * 0.2);
    s += `<polygon points="${pts([[-w, y], [0, y - h * 0.24], [w, y]])}"/>`;
  }
  return `<g class="sway">${s}</g>`;
}

export function snowPine(h = 150, r) {
  return conifer(h, r).replace(/<polygon points="([^"]+)"\/>/g, (m, p) => {
    const a = p.split(' ').map((q) => q.split(',').map(Number));
    const snow = [[a[0][0] * 0.55, a[0][1] - (a[0][1] - a[1][1]) * 0.45], a[1], [a[2][0] * 0.55, a[2][1] - (a[2][1] - a[1][1]) * 0.45]];
    return `${m}<polygon points="${pts(snow)}" fill="var(--snow, #eef4fb)" opacity="0.85"/>`;
  });
}

export function araucaria(h = 200, r) {
  let s = `<path d="M-4.5 0 L-2.5 ${-h * 0.9} L2.5 ${-h * 0.9} L4.5 0 Z"/>`;
  for (let i = 0; i < 4; i++) {
    const y = -h * 0.55 - i * h * 0.08, dir = i % 2 ? 1 : -1, len = 16 + r() * 14;
    s += taper(0, y, dir * len, y - 14, 3.2, 1.4) + `<ellipse cx="${f(dir * len)}" cy="${f(y - 16)}" rx="9" ry="5"/>`;
  }
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    s += `<ellipse cx="${f((t - 0.5) * h * 0.5 + (r() - 0.5) * 6)}" cy="${f(-h * 0.88 - Math.sin(t * Math.PI) * h * 0.09)}" rx="${f(h * 0.1)}" ry="${f(h * 0.055)}"/>`;
  }
  return `<g class="sway">${s}</g>`;
}

export function palm(h = 170, r) {
  const lean = (r() - 0.5) * 40;
  let s = `<path d="M-5 0 Q${f(lean * 0.3)} ${f(-h * 0.5)} ${f(lean - 2)} ${f(-h)} L${f(lean + 3)} ${f(-h)} Q${f(lean * 0.3 + 6)} ${f(-h * 0.5)} 5 0 Z"/>`;
  const cx = lean, cy = -h;
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI + (i / 7) * Math.PI + (r() - 0.5) * 0.3;
    const len = 50 + r() * 25;
    const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len * 0.5 + len * 0.45;
    s += `<path class="frond" d="M${f(cx)} ${f(cy)} Q${f(cx + Math.cos(a) * len * 0.6)} ${f(cy + Math.sin(a) * len * 0.6 - 18)} ${f(ex)} ${f(ey)} Q${f(cx + Math.cos(a) * len * 0.5)} ${f(cy + Math.sin(a) * len * 0.5 - 6)} ${f(cx)} ${f(cy + 4)} Z"/>`;
  }
  return `<g class="sway">${s}</g>`;
}

export function treeFern(h = 120, r) {
  let s = `<path d="M-4 0 L-3 ${-h} L3 ${-h} L4 0 Z"/>`;
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI + (i / 8) * Math.PI;
    const len = 46 + r() * 20;
    const ex = Math.cos(a) * len, ey = -h + Math.sin(a) * len * 0.4 + len * 0.55;
    s += `<path d="M0 ${-h} Q${f(Math.cos(a) * len * 0.55)} ${f(-h + Math.sin(a) * len * 0.7 - 12)} ${f(ex)} ${f(ey)}" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>`;
  }
  return `<g class="sway">${s}</g>`;
}

export function lepidodendron(h = 300, r) {
  let s = `<path d="M-7 0 L-5 ${-h * 0.85} L5 ${-h * 0.85} L7 0 Z"/>`;
  for (let y = -12; y > -h * 0.82; y -= 12) s += `<path d="M-5 ${y} l5 -6 l5 6" fill="none" stroke="var(--rim, rgba(255,255,255,.12))" stroke-width="1"/>`;
  const cx = 0, cy = -h * 0.85;
  const fork = (x, y, ang, len, d) => {
    const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
    s += taper(x, y, x2, y2, 3 + d * 1.6, 2 + d);
    if (d === 0) { s += `<ellipse cx="${f(x2)}" cy="${f(y2 - 6)}" rx="5" ry="12"/>`; return; }
    fork(x2, y2, ang - 0.45, len * 0.8, d - 1);
    fork(x2, y2, ang + 0.45, len * 0.8, d - 1);
  };
  fork(cx, cy, -Math.PI / 2, 26 + r() * 6, 2);
  return `<g class="sway">${s}</g>`;
}

export function archaeopteris(h = 200, r) {
  let s = `<path d="M-6 0 L-3 ${-h} L3 ${-h} L6 0 Z"/>`;
  for (let i = 0; i < 6; i++) {
    const y = -h * 0.4 - i * h * 0.11;
    const w = 50 - i * 6 + r() * 10;
    s += `<ellipse cx="${f((r() - 0.5) * 10)}" cy="${f(y)}" rx="${f(w)}" ry="${f(9 + r() * 4)}"/>`;
  }
  return `<g class="sway">${s}</g>`;
}

export function cycad(h = 50, r) {
  let s = `<path d="M-9 0 L-7 ${-h} L7 ${-h} L9 0 Z"/>`;
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI + (i / 9) * Math.PI;
    s += `<path d="M0 ${-h} Q${f(Math.cos(a) * 30)} ${f(-h - 30 + Math.abs(Math.cos(a)) * 10)} ${f(Math.cos(a) * 52)} ${f(-h + Math.sin(a) * 10 + 10)}" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="2 1"/>`;
  }
  return `<g class="sway">${s}</g>`;
}

export function fern(h = 40, r) {
  let s = '';
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.32 + (r() - 0.5) * 0.15;
    const len = h * (0.7 + r() * 0.4);
    s += `<path d="M0 0 Q${f(Math.cos(a) * len * 0.5)} ${f(Math.sin(a) * len * 0.9)} ${f(Math.cos(a) * len * 1.1)} ${f(Math.sin(a) * len * 0.6)}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="2 1.2"/>`;
  }
  return `<g class="sway">${s}</g>`;
}

export function cooksonia(r) {
  let s = '';
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 5 + (r() - 0.5) * 3, h = 16 + r() * 14;
    s += `<path d="M${x} 0 L${x} ${-h} L${x - 4} ${-h - 7} M${x} ${-h} L${x + 4} ${-h - 7}" stroke="currentColor" stroke-width="1.3" fill="none"/>`;
    s += `<circle cx="${x - 4}" cy="${-h - 8}" r="1.8"/><circle cx="${x + 4}" cy="${-h - 8}" r="1.8"/>`;
  }
  return `<g class="sway">${s}</g>`;
}

export function grass(r, n = 9, h = 26) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = (i - n / 2) * 3 + (r() - 0.5) * 4, hh = h * (0.5 + r() * 0.6), lean = (r() - 0.5) * 14;
    s += `<path d="M${f(x - 1.5)} 0 Q${f(x + lean * 0.4)} ${f(-hh * 0.6)} ${f(x + lean)} ${f(-hh)} Q${f(x + lean * 0.3 + 1)} ${f(-hh * 0.5)} ${f(x + 1.5)} 0 Z"/>`;
  }
  return `<g class="sway">${s}</g>`;
}

export function shrub(r, w = 40) {
  let s = '';
  for (let i = 0; i < 6; i++) s += `<circle cx="${f((r() - 0.5) * w)}" cy="${f(-8 - r() * w * 0.35)}" r="${f(6 + r() * w * 0.22)}"/>`;
  return `<g class="sway">${s}</g>`;
}

export function succulent(r, h = 34) {
  let s = '';
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.28;
    const len = h * (0.6 + r() * 0.5);
    s += `<polygon points="${pts([[-3, 0], [Math.cos(a) * len, Math.sin(a) * len], [3, 0]])}"/>`;
  }
  return `<g class="sway">${s}</g>`;
}

export function rock(r, w = 60, h = 30) {
  const n = 7, p = [[-w / 2, 0]];
  for (let i = 1; i < n; i++) p.push([-w / 2 + (w * i) / n + (r() - 0.5) * 8, -h * Math.sin((i / n) * Math.PI) * (0.7 + r() * 0.5)]);
  p.push([w / 2, 0]);
  return `<polygon points="${pts(p)}"/>`;
}

export function crustRock(r, w = 120, h = 40) {
  const base = rock(r, w, h);
  let cracks = '';
  for (let i = 0; i < 3; i++) {
    const x = (r() - 0.5) * w * 0.6;
    cracks += `<path class="glowline" d="M${f(x)} 0 L${f(x + (r() - 0.5) * 16)} ${f(-h * 0.4)} L${f(x + (r() - 0.5) * 20)} ${f(-h * 0.8)}" fill="none" stroke="#ff7a24" stroke-width="2" stroke-linecap="round"/>`;
  }
  return `${base}${cracks}`;
}

export function iceBlock(r, w = 70, h = 60) {
  const p = [[-w / 2, 0], [-w * 0.42, -h * 0.7], [-w * 0.1, -h], [w * 0.2, -h * 0.82], [w * 0.45, -h * 0.4], [w / 2, 0]].map(([x, y]) => [x + (r() - 0.5) * 6, y]);
  return `<polygon points="${pts(p)}" fill="var(--ice, #cfe2f3)"/><polygon points="${pts([p[1], p[2], [p[2][0] + 6, p[2][1] + h * 0.5], [p[1][0] + 6, -4]])}" fill="#ffffff" opacity="0.35"/>`;
}

export function campfire() {
  return `<ellipse class="fireglow" cx="0" cy="-12" rx="90" ry="60" fill="url(#fireGlow)"/>
    <rect x="-16" y="-5" width="32" height="5" rx="2" transform="rotate(12)"/><rect x="-16" y="-5" width="32" height="5" rx="2" transform="rotate(-12)"/>
    <g class="flame"><path d="M-10 -2 C-14 -16 -4 -22 -2 -34 C2 -24 12 -18 10 -2 Z" fill="#ff8a2a"/><path d="M-5 -2 C-7 -12 0 -16 1 -24 C4 -16 8 -12 6 -2 Z" fill="#ffd46a"/></g>`;
}

export function city(r, w = 1600) {
  let s = '', lights = '';
  let x = -w / 2;
  while (x < w / 2) {
    const bw = 24 + r() * 46, bh = 40 + Math.pow(r(), 2) * 220;
    s += `<rect x="${f(x)}" y="${f(-bh)}" width="${f(bw)}" height="${f(bh)}"/>`;
    if (r() < 0.25) s += `<rect x="${f(x + bw / 2 - 1)}" y="${f(-bh - 24)}" width="2" height="24"/><circle class="blink" cx="${f(x + bw / 2)}" cy="${f(-bh - 25)}" r="2.2" fill="#ff4a3a"/>`;
    for (let wy = -bh + 8; wy < -6; wy += 10) {
      for (let wx = x + 5; wx < x + bw - 6; wx += 8) {
        if (r() < 0.42) lights += `<rect class="win" x="${f(wx)}" y="${f(wy)}" width="3.6" height="4.4" fill="#ffd690" opacity="${f(0.35 + r() * 0.65)}"/>`;
      }
    }
    x += bw + 2 + r() * 8;
  }
  return `<g>${s}</g><g class="windows">${lights}</g>`;
}

export function turbine(h = 150) {
  return `<polygon points="-3,0 -1.4,${-h} 1.4,${-h} 3,0"/><g class="rotor" style="transform-origin: 0px ${-h}px">
    <circle cx="0" cy="${-h}" r="3.4"/>
    <path d="M0 ${-h} L-3 ${-h - 4} L-1 ${-h - 62} L1.4 ${-h - 4} Z"/>
    <path d="M0 ${-h} L-3 ${-h - 4} L-1 ${-h - 62} L1.4 ${-h - 4} Z" transform="rotate(120 0 ${-h})"/>
    <path d="M0 ${-h} L-3 ${-h - 4} L-1 ${-h - 62} L1.4 ${-h - 4} Z" transform="rotate(240 0 ${-h})"/></g>`;
}

export const airplane = () => `<path d="M-18 0 L14 -1 L20 0 L14 1 Z"/><path d="M-2 0 L-8 -9 L-4 -9 L6 0 Z"/><path d="M-16 0 L-20 -6 L-17 -6 L-12 0 Z"/><circle class="blink" cx="20" cy="0" r="1.8" fill="#ff5a4a"/>`;

export function algae(r, h = 60) {
  let s = '';
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 6, hh = h * (0.6 + r() * 0.5);
    s += `<path d="M${x} 0 q 8 ${f(-hh * 0.25)} 0 ${f(-hh * 0.5)} t 0 ${f(-hh * 0.5)}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`;
  }
  return `<g class="sway">${s}</g>`;
}

// ground silhouette across the full width
export function groundPath(r, { y = 780, amp = 18, rough = 6, step = 20, w = 1600 } = {}) {
  const p = [[-40, 900], [-40, y]];
  const ph1 = r() * 10, ph2 = r() * 10;
  for (let x = -40; x <= w + 40; x += step) {
    const yy = y - amp * (0.5 + 0.5 * Math.sin(x * 0.004 + ph1)) * (0.6 + 0.4 * Math.sin(x * 0.011 + ph2)) - (r() - 0.5) * rough;
    p.push([x, yy]);
  }
  p.push([w + 40, 900]);
  return `M${p.map((q) => `${f(q[0])} ${f(q[1])}`).join(' L')} Z`;
}
