// Builds assets/earth-plates.png from Natural Earth (public domain) country outlines.
//   R = land mask (anti-aliased)      G = blurred land mask (continental shelf / inland depth)
//   B = tectonic plate id, (id + 1) * 20, dilated a few pixels into the sea (0 = open ocean)
// The globe shader rotates each plate back in time to reassemble Pangaea.
// Run: npm run build:maps   (uses Playwright's Chromium for canvas rendering)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); // dev-only tool: npm i -D playwright if not installed globally
const W = 2048, H = 1024;

const topo = JSON.parse(readFileSync(join(root, 'node_modules/world-atlas/countries-50m.json'), 'utf8'));

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas id="c"></canvas>');
await page.addScriptTag({ path: require.resolve('topojson-client/dist/topojson-client.min.js') });

const result = await page.evaluate(({ topo, W, H }) => {
  const PLATES = ['Africa', 'South America', 'North America', 'Eurasia', 'India', 'Arabia', 'Antarctica', 'Australia', 'Madagascar', 'Pacific'];
  const IND = new Set(['India', 'Pakistan', 'Bangladesh', 'Nepal', 'Bhutan', 'Sri Lanka', 'Siachen Glacier', 'Maldives', 'Br. Indian Ocean Ter.']);
  const ARB = new Set(['Saudi Arabia', 'Yemen', 'Oman', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Bahrain', 'Jordan', 'Iraq', 'Israel', 'Palestine', 'Lebanon', 'Syria']);
  const AUS = new Set(['Australia', 'Papua New Guinea', 'New Zealand', 'Solomon Is.', 'Vanuatu', 'New Caledonia', 'Fiji', 'Norfolk Island', 'Ashmore and Cartier Is.', 'Indian Ocean Ter.', 'Timor-Leste']);
  const CENTRAL_AM = new Set(['Nicaragua', 'Costa Rica', 'Panama', 'Honduras', 'El Salvador', 'Guatemala', 'Belize']);
  const EU_SOUTH = new Set(['Greece', 'Cyprus', 'N. Cyprus', 'Malta', 'Italy', 'Turkey', 'Spain', 'Portugal']);
  const MAD = new Set(['Madagascar', 'Comoros', 'Mauritius', 'Seychelles']);

  function plateOf(name, lon, lat) {
    if (name === 'Antarctica' || lat < -58) return 6;
    if (lat < -45 && !(lon > -80 && lon < -30) && !AUS.has(name)) return 6; // Kerguelen, Heard
    if (name === 'Greenland' || name === 'Iceland') return 2;
    if (MAD.has(name)) return 8;
    if (IND.has(name)) return 4;
    if (ARB.has(name)) return 5;
    if (AUS.has(name) || (name === 'Indonesia' && lon > 130.8)) return 7;
    if (name === 'United States of America' || name === 'Canada' || name === 'Mexico') return 2;
    if (name === 'Russia') return 3;
    if (lon > -170 && lon < -25) {
      if (CENTRAL_AM.has(name)) return 2;
      return lat > 13 ? 2 : 1;
    }
    if (lon <= -130 || lon >= 160) return 9; // scattered Pacific islands
    if (EU_SOUTH.has(name)) return 3;
    if (lon > -26 && lon < 52 && lat > -36 && lat < 37.8) return 0;
    return 3;
  }

  const fc = topojson.feature(topo, topo.objects.countries);
  const X = (lon) => ((lon + 180) / 360) * W;
  const Y = (lat) => ((90 - lat) / 180) * H;

  const land = document.createElement('canvas'); land.width = W; land.height = H;
  const lctx = land.getContext('2d');
  lctx.fillStyle = '#000'; lctx.fillRect(0, 0, W, H);
  const layers = PLATES.map(() => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; });

  const counts = {};
  // Unwrap longitudes so rings that cross the date line stay continuous, then draw the
  // polygon at -360/0/+360 so both halves land on the map.
  function drawPoly(ctx, poly) {
    const rings = poly.map((ring) => {
      let prev = ring[0][0], off = 0;
      return ring.map(([lon, lat]) => {
        if (lon - prev > 180) off -= 360; else if (prev - lon > 180) off += 360;
        prev = lon;
        return [lon + off, lat];
      });
    });
    for (const shift of [-360, 0, 360]) {
      ctx.beginPath();
      for (const ring of rings) {
        ring.forEach(([lon, lat], i) => (i ? ctx.lineTo(X(lon + shift), Y(lat)) : ctx.moveTo(X(lon + shift), Y(lat))));
        ctx.closePath();
      }
      ctx.fill('evenodd');
    }
  }
  for (const f of fc.features) {
    const g = f.geometry; if (!g) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    for (const poly of polys) {
      let sx = 0, sy = 0, n = 0;
      for (const [lon, lat] of poly[0]) { sx += lon; sy += lat; n++; }
      const p = plateOf(f.properties.name, sx / n, sy / n);
      counts[PLATES[p]] = (counts[PLATES[p]] || 0) + 1;
      lctx.fillStyle = '#fff'; drawPoly(lctx, poly);
      const pc = layers[p].getContext('2d'); pc.fillStyle = '#fff'; drawPoly(pc, poly);
    }
  }

  // seal the south pole cap (the source ring stops just short of -90°)
  for (const ctx of [lctx, layers[6].getContext('2d')]) { ctx.fillStyle = '#fff'; ctx.fillRect(0, Y(-82), W, H - Y(-82)); }

  const N = W * H;
  const L = lctx.getImageData(0, 0, W, H).data;
  const mask = new Float32Array(N);
  for (let i = 0; i < N; i++) mask[i] = L[i * 4] / 255;

  // plate ids: pixel belongs to the plate whose layer covers it most
  const id = new Int16Array(N).fill(-1);
  const best = new Float32Array(N);
  layers.forEach((c, p) => {
    const d = c.getContext('2d').getImageData(0, 0, W, H).data;
    for (let i = 0; i < N; i++) { const a = d[i * 4] / 255; if (a > 0.25 && a > best[i]) { best[i] = a; id[i] = p; } }
  });
  // multi-source BFS dilation (wraps across the date line) so smooth coastlines always find a plate
  let frontier = [];
  for (let i = 0; i < N; i++) if (id[i] >= 0) frontier.push(i);
  for (let step = 0; step < 7; step++) {
    const next = [];
    for (const i of frontier) {
      const x = i % W, y = (i / W) | 0;
      const nb = [y * W + ((x + 1) % W), y * W + ((x - 1 + W) % W), y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
      for (const j of nb) if (j >= 0 && id[j] < 0) { id[j] = id[i]; next.push(j); }
    }
    frontier = next;
  }

  // separable box blur x3 (≈ gaussian), wrapping horizontally
  function blur(src, r) {
    let a = Float32Array.from(src), b = new Float32Array(N);
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < H; y++) {
        let s = 0; for (let k = -r; k <= r; k++) s += a[y * W + ((k + W) % W)];
        for (let x = 0; x < W; x++) {
          b[y * W + x] = s / (2 * r + 1);
          s += a[y * W + ((x + r + 1) % W)] - a[y * W + ((x - r + W) % W)];
        }
      }
      for (let x = 0; x < W; x++) {
        let s = 0; for (let k = -r; k <= r; k++) s += a[0] * 0 + b[Math.min(H - 1, Math.max(0, k)) * W + x];
        for (let y = 0; y < H; y++) {
          a[y * W + x] = s / (2 * r + 1);
          s += b[Math.min(H - 1, y + r + 1) * W + x] - b[Math.max(0, y - r) * W + x];
        }
      }
    }
    return a;
  }
  const soft = blur(mask, 1);
  const shelf = blur(mask, 9);

  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const octx = out.getContext('2d');
  const img = octx.createImageData(W, H);
  for (let i = 0; i < N; i++) {
    img.data[i * 4] = Math.round(Math.min(1, soft[i]) * 255);
    img.data[i * 4 + 1] = Math.round(Math.min(1, shelf[i]) * 255);
    img.data[i * 4 + 2] = id[i] >= 0 ? (id[i] + 1) * 20 : 0;
    img.data[i * 4 + 3] = 255;
  }
  octx.putImageData(img, 0, 0);

  // debug preview: plates coloured
  const dbg = document.createElement('canvas'); dbg.width = W / 2; dbg.height = H / 2;
  const dctx = dbg.getContext('2d'); const dimg = dctx.createImageData(W / 2, H / 2);
  const pal = [[230,150,60],[90,200,90],[70,140,240],[200,80,80],[240,220,60],[180,90,220],[230,230,240],[60,210,210],[250,120,170],[140,140,140]];
  for (let y = 0; y < H / 2; y++) for (let x = 0; x < W / 2; x++) {
    const i = (y * 2) * W + x * 2, o = (y * (W / 2) + x) * 4, p = id[i];
    const m = soft[i];
    const c = p >= 0 ? pal[p] : [10, 20, 40];
    dimg.data[o] = 10 + (c[0] - 10) * m; dimg.data[o + 1] = 20 + (c[1] - 20) * m; dimg.data[o + 2] = 40 + (c[2] - 40) * m;
    if (p >= 0 && m < 0.5) { dimg.data[o] = c[0] * 0.25 + 10; dimg.data[o + 1] = c[1] * 0.25 + 20; dimg.data[o + 2] = c[2] * 0.25 + 40; }
    dimg.data[o + 3] = 255;
  }
  dctx.putImageData(dimg, 0, 0);

  return { png: out.toDataURL('image/png'), debug: dbg.toDataURL('image/png'), counts };
}, { topo, W, H });

await browser.close();
const save = (dataUrl, file) => writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
save(result.png, join(root, 'assets/earth-plates.png'));
if (process.argv.includes('--debug')) save(result.debug, process.argv[process.argv.indexOf('--debug') + 1]);
console.log('polygons per plate:', result.counts);
console.log('wrote assets/earth-plates.png');
