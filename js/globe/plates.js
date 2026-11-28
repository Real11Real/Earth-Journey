// Simplified plate-tectonic reconstruction.
// Each plate gets a finite rotation that carries it from its present position to its
// position in Pangaea (~200 million years ago), with Africa held fixed. Scaling the
// rotation angle by a factor f animates drift: f = 0 today, f = 1 Pangaea, f < 0 the future.
// Euler poles for the Atlantic fit follow classic reconstructions (Bullard et al. 1965;
// Klitgord & Schouten 1986); the Gondwana fragments are placed by fitting their coastlines.
// Coordinate convention (shared with the shaders): dir(lat, lon) = (cos lat·sin lon, sin lat, cos lat·cos lon).

const D2R = Math.PI / 180;

export function dir(lat, lon) {
  const a = lat * D2R, b = lon * D2R;
  return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)];
}
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// quaternion [x, y, z, w]
export function qAxisAngle(axis, deg) {
  const h = (deg * D2R) / 2, s = Math.sin(h), a = norm(axis);
  return [a[0] * s, a[1] * s, a[2] * s, Math.cos(h)];
}
export function qMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}
function qFromTo(a, b) {
  const c = cross(a, b), d = dot(a, b);
  return normQ([c[0], c[1], c[2], 1 + d]);
}
const normQ = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
export function qToAxisAngle(q) {
  let [x, y, z, w] = normQ(q);
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.sqrt(Math.max(0, 1 - w * w));
  const angle = (2 * Math.acos(Math.min(1, w))) / D2R;
  return s < 1e-6 ? { axis: [0, 1, 0], angle: 0 } : { axis: [x / s, y / s, z / s], angle };
}
// rotate vector by quaternion
export function qRotate(q, v) {
  const [x, y, z, w] = q;
  const ix = w * v[0] + y * v[2] - z * v[1];
  const iy = w * v[1] + z * v[0] - x * v[2];
  const iz = w * v[2] + x * v[1] - y * v[0];
  const iw = -x * v[0] - y * v[1] - z * v[2];
  return [
    ix * w + iw * -x + iy * -z - iz * -y,
    iy * w + iw * -y + iz * -x - ix * -z,
    iz * w + iw * -z + ix * -y - iy * -x,
  ];
}

const euler = (lat, lon, deg) => qAxisAngle(dir(lat, lon), deg);
// Move a plate so the point `from` lands on `to`, after spinning it `spin` degrees about `from`.
const place = (from, to, spin = 0) => qMul(qFromTo(dir(...from), dir(...to)), qAxisAngle(dir(...from), spin));

const NA = euler(66.95, -12.02, 75.55);
const ANT = place([-78, 40], [-39, 53], -50);

export const PLATES = [
  { name: 'Africa', q: [0, 0, 0, 1] },
  { name: 'South America', q: euler(44.0, -30.6, 57.0) },
  { name: 'North America', q: NA },
  { name: 'Eurasia', q: qMul(NA, euler(88.5, 27.7, -38.0)) },
  { name: 'India', q: place([22, 79], [-18.5, 57.5], -20) },
  { name: 'Arabia', q: place([23, 46], [21, 43.5], -7) },
  { name: 'Antarctica', q: ANT },
  { name: 'Australia', q: qMul(ANT, place([-25, 134], [-55, 118], -20)) },
  { name: 'Madagascar', q: place([-19, 46.7], [-9, 43.6], 18) },
  { name: 'Pacific', q: [0, 0, 0, 1] },
].map((p) => ({ ...p, ...qToAxisAngle(p.q) }));

// Inverse rotation (Pangaea-time direction → present-day direction) for drift factor f,
// returned as a column-major 3×3 matrix (Three.js Matrix3.fromArray order).
export function inverseMatrices(f) {
  return PLATES.map((p) => {
    const q = qAxisAngle(p.axis, -p.angle * f);
    const c0 = qRotate(q, [1, 0, 0]), c1 = qRotate(q, [0, 1, 0]), c2 = qRotate(q, [0, 0, 1]);
    return [...c0, ...c1, ...c2];
  });
}
