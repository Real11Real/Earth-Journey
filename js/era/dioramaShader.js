import { NOISE } from '../globe/glsl.js';

// Full-screen procedural landscape for the era scenes. Works in the SVG viewBox space
// (1600 × 900, y down, anchored like preserveAspectRatio="xMidYMax slice") so the
// shader's horizon and the SVG creatures always line up.
export const DEFAULTS = {
  uMode: 0, // 0 surface · 1 underwater · 2 space
  uSkyTop: '#0b1830', uSkyHor: '#7aa3c8', uSunPos: [1150, 300], uSunR: 30, uSunCol: '#fff2d6', uSunGlow: 1,
  uMoonPos: [400, 200], uMoonR: 0, uMoonCol: '#d8d4cc', uStars: 0, uAurora: 0, uGalaxy: 0,
  uCloud: 0.3, uCloudCol: '#ffffff', uCloudShade: '#6a7a90', uCloudY: 260, uCloudH: 220, uStorm: 0,
  uHaze: 0.3, uHazeCol: '#a8c0d8',
  uHorizon: 610, uFarCol: '#4a6a8a', uMidCol: '#2a3a4a', uFarAmp: 90, uMidAmp: 160, uRough: 0.5, uSnow: 0, uBands: 0,
  uVolc: [0, 0, 0, 0], // x1, x2, activity, height
  uPlane: 1, // 0 ground · 1 water · 2 lava · 3 ice · 4 salt flats
  uWaterCol: '#2d5a78', uWaterDeep: '#0a2238', uGroundCol: '#3a2e24',
  uRain: 0, uSnowfall: 0, uEmbers: 0, uAsh: 0, uDust: 0, uBubbles: 0, uMeteors: 0, uLightning: 0, uHeat: 0, uRays: 0,
  uFlash: 0, uFireball: [0, 0, 0, 0], uShock: 0,
  uNebA: '#3a1a5a', uNebB: '#1a3a6a', uDisk: 0, uPlanetA: [0, 0, 0, 0], uPlanetB: [0, 0, 0, 0], uRing: 0, uDebris: 0, uRocks: 0,
  uVent: [0, 0], uVentAmt: 0,
  uGrade: '#ffffff', uVig: 0.6,
};

export const dioramaFrag = /* glsl */ `
precision highp float;
uniform vec2 uRes;
uniform float uScale;
uniform vec2 uOff;
uniform float uTime;
uniform float uMode;
uniform vec3 uSkyTop, uSkyHor, uSunCol, uMoonCol, uCloudCol, uCloudShade, uHazeCol, uFarCol, uMidCol, uWaterCol, uWaterDeep, uGroundCol, uNebA, uNebB, uGrade;
uniform vec2 uSunPos, uMoonPos, uVent;
uniform float uSunR, uSunGlow, uMoonR, uStars, uAurora, uGalaxy, uCloud, uCloudY, uCloudH, uStorm, uHaze;
uniform float uHorizon, uFarAmp, uMidAmp, uRough, uSnow, uBands, uPlane;
uniform vec4 uVolc, uFireball, uPlanetA, uPlanetB;
uniform float uRain, uSnowfall, uEmbers, uAsh, uDust, uBubbles, uMeteors, uLightning, uHeat, uRays, uFlash, uShock;
uniform float uDisk, uRing, uDebris, uRocks, uVentAmt, uVig;
varying vec2 vUv;
${NOISE}
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float n1(float x, float s) { return snoise(vec3(x, s, s * 0.37)); }
float fbm1(float x, float s) { float a = 0.5, r = 0.0; for (int i = 0; i < 5; i++) { r += a * n1(x, s); x *= 2.1; s += 1.7; a *= 0.5; } return r; }
float fbm2(vec2 p) { float a = 0.5, r = 0.0; for (int i = 0; i < 4; i++) { r += a * snoise(vec3(p, 0.5)); p = p * 2.05 + vec2(3.1, 1.7); a *= 0.5; } return r; }

// lightning flash timing
float boltT() { float k = floor(uTime * 1.3); float h = hash12(vec2(k, 3.1)); return step(0.82, h) * smoothstep(0.25, 0.0, fract(uTime * 1.3)) * uLightning; }

// ── particles: a grid of moving sprites
float particles(vec2 vb, vec2 vel, float cell, float size, float seed, float stretch) {
  vec2 p = vb + vel * uTime;
  vec2 id = floor(p / cell);
  vec2 f = fract(p / cell) - 0.5;
  vec2 o = hash22(id + seed) - 0.5;
  float exists = step(0.35, hash12(id + seed * 1.3));
  vec2 d = (f - o * 0.7) * cell;
  if (stretch > 0.0) { vec2 dir = normalize(vel); float along = dot(d, dir); float across = dot(d, vec2(-dir.y, dir.x)); d = vec2(across, along / stretch); }
  return exists * smoothstep(size, size * 0.3, length(d));
}

// ── sky
vec3 skyColor(vec2 vb) {
  float t = clamp(vb.y / max(uHorizon, 1.0), 0.0, 1.0);
  vec3 c = mix(uSkyTop, uSkyHor, pow(t, 1.5));
  // stars
  if (uStars > 0.0) {
    vec2 g = floor(vb / 3.0);
    float h = hash12(g);
    float tw = 0.6 + 0.4 * sin(uTime * (1.0 + h * 3.0) + h * 30.0);
    c += vec3(0.9, 0.95, 1.0) * step(0.9965, h) * tw * uStars * (1.0 - t * 0.85);
  }
  // galaxy band / Andromeda
  if (uGalaxy > 0.0) {
    vec2 q = vb - vec2(520.0, 230.0);
    q = mat2(0.86, 0.5, -0.5, 0.86) * q;
    q.y /= 0.32;
    float r = length(q) / 420.0;
    float ang = atan(q.y, q.x);
    float arms = 0.5 + 0.5 * sin(ang * 2.0 - log(r + 0.03) * 5.0);
    float g = exp(-r * 3.0) * (0.4 + 0.6 * arms * (fbm2(q * 0.01) * 0.5 + 0.5)) + exp(-r * r * 90.0) * 1.2;
    c += vec3(0.75, 0.78, 1.0) * g * uGalaxy * 0.6 + vec3(1.0, 0.85, 0.6) * exp(-r * r * 200.0) * uGalaxy;
  }
  // aurora
  if (uAurora > 0.0) {
    float x = vb.x * 0.004 + uTime * 0.05;
    float curtain = fbm1(x, 7.0) * 60.0 + 180.0;
    float band = smoothstep(curtain - 120.0, curtain, vb.y) * (1.0 - smoothstep(curtain, curtain + 30.0, vb.y));
    float rays = 0.6 + 0.4 * sin(vb.x * 0.09 + fbm1(x * 3.0, 2.0) * 6.0);
    c += mix(vec3(0.1, 1.0, 0.55), vec3(0.6, 0.3, 1.0), smoothstep(curtain, curtain - 140.0, vb.y)) * band * rays * uAurora * 0.55;
  }
  // sun
  float d = length(vb - uSunPos);
  float disk = 1.0 - smoothstep(uSunR - 1.5, uSunR + 1.0, d);
  float glow = exp(-max(d - uSunR, 0.0) / (uSunR * 1.2 + 30.0)) * 0.55 + exp(-max(d - uSunR, 0.0) / (uSunR * 4.0 + 160.0)) * 0.35;
  vec3 sunC = uSunCol;
  if (uSunR > 200.0) { // giant: convective surface
    float cells = fbm2((vb - uSunPos) * 0.012 + uTime * 0.03) * 0.5 + 0.5;
    float limb = sqrt(max(0.0, 1.0 - pow(d / uSunR, 2.0)));
    sunC = uSunCol * (0.55 + 0.6 * cells) * (0.55 + 0.45 * limb);
  }
  c = mix(c, sunC * 1.6, disk);
  c += uSunCol * glow * uSunGlow * (1.0 - disk);
  // moon
  if (uMoonR > 0.0) {
    vec2 m = (vb - uMoonPos) / uMoonR;
    float md = length(m);
    if (md < 1.0) {
      vec3 nrm = vec3(m, sqrt(1.0 - md * md));
      vec3 ld = normalize(vec3((uSunPos - uMoonPos) / 900.0, 0.35));
      float cr = fbm2(m * 3.0 + 4.0) * 0.5 + 0.5;
      float lit = max(dot(nrm, ld), 0.0) * 0.9 + 0.1;
      vec3 mc = uMoonCol * (0.7 + 0.35 * cr) * lit;
      c = mix(c, mc, smoothstep(1.0, 0.98, md));
    }
    c += uMoonCol * exp(-max(md - 1.0, 0.0) * 3.0) * 0.08 * step(1.0, md);
  }
  // clouds
  if (uCloud > 0.0) {
    float band = exp(-pow((vb.y - uCloudY) / uCloudH, 2.0));
    vec2 q = vec2(vb.x * 0.0028 + uTime * 0.012, vb.y * 0.009);
    float n = fbm2(q + vec2(fbm2(q * 0.6) * 0.6, 0.0)) * 0.5 + 0.5;
    float dens = smoothstep(1.0 - uCloud, 1.0 - uCloud + 0.25, n * band + band * uStorm * 0.25);
    float lightSide = 1.0 - smoothstep(0.0, 900.0, length(vb - uSunPos));
    vec3 cc = mix(uCloudShade, uCloudCol, clamp(0.35 + 0.65 * (1.0 - (vb.y - uCloudY + uCloudH) / (2.0 * uCloudH)) + lightSide * 0.4 - uStorm * 0.5, 0.0, 1.0));
    float bolt = boltT();
    cc += vec3(0.8, 0.85, 1.0) * bolt * 1.4 * (n * 0.8 + 0.2);
    c = mix(c, cc, dens * 0.95);
  }
  return c;
}

// mountain ridge heights (in viewBox units above the horizon)
float farRidge(float x) { return uFarAmp * (0.55 + 0.45 * fbm1(x * 0.0021 + 3.0, 1.3)) + uRough * 18.0 * n1(x * 0.02, 4.0); }
float midRidge(float x) {
  float h = uMidAmp * (0.35 + 0.5 * (fbm1(x * 0.0032 + 9.0, 5.1) * 0.5 + 0.5)) + uRough * 26.0 * n1(x * 0.018, 8.0);
  if (uVolc.w > 0.0) {
    for (int i = 0; i < 2; i++) {
      float vx = i == 0 ? uVolc.x : uVolc.y;
      if (vx <= 0.0) continue;
      float k = max(0.0, 1.0 - abs(x - vx) / 230.0);
      float cone = pow(k, 1.25) * uVolc.w;
      float crater = smoothstep(18.0, 0.0, abs(x - vx)) * 16.0 * step(0.0, uVolc.w);
      h = max(h, cone - crater + 40.0 * k);
    }
  }
  return h;
}

vec3 scenery(vec2 vb, out float isSky) {
  isSky = 1.0;
  vec3 c = skyColor(vb);
  float fr = uHorizon - farRidge(vb.x);
  if (vb.y > fr && uFarAmp > 0.0) {
    isSky = 0.0;
    float k = clamp((vb.y - fr) / max(uFarAmp, 1.0), 0.0, 1.0);
    vec3 m = mix(uFarCol * 1.12, uFarCol * 0.82, k);
    if (uBands > 0.0) m *= 1.0 + uBands * 0.25 * sin(vb.y * 0.35 + n1(vb.x * 0.01, 2.0) * 3.0);
    float snowLine = fr + uFarAmp * (1.0 - uSnow) * 0.9;
    m = mix(m, mix(vec3(0.92, 0.95, 1.0), uSkyHor, 0.25), step(vb.y, snowLine) * step(0.01, uSnow) * smoothstep(-6.0, 0.0, fbm1(vb.x * 0.05, 3.0) * 10.0 + (snowLine - vb.y) * 0.4));
    c = mix(m, uHazeCol, uHaze * 0.85);
  }
  float mr = uHorizon - midRidge(vb.x);
  if (vb.y > mr && uMidAmp > 0.0) {
    isSky = 0.0;
    float k = clamp((vb.y - mr) / max(uMidAmp, 1.0), 0.0, 1.0);
    float sh = 0.85 + 0.25 * fbm2(vb * vec2(0.01, 0.004));
    vec3 m = mix(uMidCol * 1.15, uMidCol * 0.7, k) * sh;
    if (uBands > 0.0) m *= 1.0 + uBands * 0.35 * sin(vb.y * 0.22 + n1(vb.x * 0.008, 6.0) * 2.0);
    float snowLine = mr + uMidAmp * (1.0 - uSnow) * 0.7;
    m = mix(m, vec3(0.9, 0.93, 0.98) * (0.75 + 0.25 * sh), step(vb.y, snowLine) * step(0.01, uSnow));
    // volcano glow and lava streams
    if (uVolc.z > 0.0) {
      for (int i = 0; i < 2; i++) {
        float vx = i == 0 ? uVolc.x : uVolc.y;
        if (vx <= 0.0) continue;
        float top = uHorizon - midRidge(vx);
        float dx = vb.x - vx + n1(vb.y * 0.012, float(i) * 3.0) * 6.0;
        float sw = 3.0 + (vb.y - top) * 0.03;
        float stream = smoothstep(sw, 0.0, abs(dx + (vb.y - top) * 0.22 * sin(float(i) * 2.0 + 1.0))) * step(top, vb.y) * smoothstep(top + 200.0, top, vb.y);
        m += vec3(1.0, 0.35, 0.05) * stream * uVolc.z * 2.5;
        m += vec3(1.0, 0.3, 0.05) * exp(-length(vb - vec2(vx, top + 6.0)) / 30.0) * uVolc.z * 1.5;
      }
    }
    c = mix(m, uHazeCol, uHaze * 0.35);
  }
  // volcanic plumes
  if (uVolc.z > 0.0) {
    for (int i = 0; i < 2; i++) {
      float vx = i == 0 ? uVolc.x : uVolc.y;
      if (vx <= 0.0) continue;
      float top = uHorizon - midRidge(vx);
      float up = top - vb.y;
      if (up > 0.0) {
        float w = 26.0 + up * 0.42;
        float drift = up * 0.18 + sin(up * 0.008 + uTime * 0.3) * 20.0;
        float px = (vb.x - vx - drift) / w;
        float n = fbm2(vec2(px * 1.5, (up - uTime * 40.0) * 0.012)) * 0.5 + 0.5;
        float plume = smoothstep(1.0, 0.2, abs(px)) * smoothstep(0.35, 0.7, n) * smoothstep(700.0, 100.0, up) * uVolc.z;
        vec3 pc = mix(vec3(0.95, 0.4, 0.12) * 1.2, vec3(0.13, 0.11, 0.11), smoothstep(0.0, 120.0, up));
        c = mix(c, pc, plume * 0.9);
      }
    }
  }
  return c;
}

vec3 plane(vec2 vb, vec3 above) {
  float depth = max(vb.y - uHorizon, 0.5);
  float z = 140.0 / depth;              // pseudo perspective distance
  vec2 w = vec2((vb.x - 800.0) * z * 0.01, z * 3.0);
  vec3 c;
  if (uPlane < 0.5) { // ground
    float n = fbm2(w * vec2(1.0, 0.6)) * 0.5 + 0.5;
    c = uGroundCol * (0.7 + 0.5 * n);
    c = mix(c, uHazeCol, uHaze * smoothstep(80.0, 0.0, depth) * 0.6);
  } else if (uPlane < 1.5) { // water with reflections
    float wave = snoise(vec3(w.x * 2.0, w.y * 3.0 - uTime * 0.6, uTime * 0.2)) * 0.5 + snoise(vec3(w * 6.0, uTime * 0.5)) * 0.25;
    float calm = smoothstep(0.0, 160.0, depth);
    float ry = 2.0 * uHorizon - vb.y + wave * depth * 0.12;
    float dummy;
    vec3 refl = scenery(vec2(vb.x + wave * 3.0 * calm, ry), dummy);
    refl = mix(refl, mix(uSkyHor, uWaterCol, 0.3), 0.25);
    float fres = mix(0.8, 0.3, smoothstep(0.0, 260.0, depth));
    c = mix(mix(uWaterCol, uWaterDeep, smoothstep(0.0, 260.0, depth)), refl, fres);
    // sun glitter
    float gx = abs(vb.x - uSunPos.x) / (30.0 + depth * 0.9);
    float glit = smoothstep(0.55, 1.0, snoise(vec3(w.x * 14.0, w.y * 10.0, uTime * 1.6))) * smoothstep(1.0, 0.0, gx);
    c += uSunCol * glit * 1.4 * uSunGlow * step(uSunPos.y, uHorizon);
    // foam lines near the shore
    c += vec3(0.8) * smoothstep(0.75, 0.95, snoise(vec3(w.x * 3.0, w.y * 0.8 - uTime * 0.4, 1.0))) * smoothstep(120.0, 260.0, depth) * 0.12;
  } else if (uPlane < 2.5) { // lava sea
    float n = fbm2(w * vec2(1.4, 0.9) + vec2(0.0, uTime * 0.05));
    float cracks = 1.0 - smoothstep(0.0, 0.08, abs(snoise(vec3(w * 3.0, uTime * 0.05)) + n * 0.3));
    float crust = smoothstep(-0.22, 0.05, n);
    vec3 hot = mix(vec3(1.0, 0.25, 0.03), vec3(1.0, 0.75, 0.3), smoothstep(0.0, 0.6, -n));
    c = mix(hot * 1.1, vec3(0.05, 0.03, 0.025), crust) + hot * cracks * crust * 1.3;
    c = mix(c, uHazeCol * 0.8, smoothstep(60.0, 0.0, depth) * 0.6);
  } else if (uPlane < 3.5) { // sea ice
    float cell = cellF1(vec3(w * 2.0, 1.0));
    float crack = 1.0 - smoothstep(0.03, 0.09, cell);
    float n = fbm2(w * 0.8) * 0.5 + 0.5;
    c = mix(vec3(0.78, 0.86, 0.95), vec3(0.95, 0.97, 1.0), n) * mix(1.0, 0.7, crack);
    float dummy;
    c = mix(c, scenery(vec2(vb.x, 2.0 * uHorizon - vb.y), dummy), 0.12);
    c = mix(c, uHazeCol, uHaze * smoothstep(60.0, 0.0, depth) * 0.5);
  } else { // salt flats
    float cell = cellF1(vec3(w * 3.0, 2.0));
    float crack = 1.0 - smoothstep(0.02, 0.07, cell);
    float n = fbm2(w * 0.7) * 0.5 + 0.5;
    c = mix(vec3(0.85, 0.8, 0.72), vec3(0.97, 0.95, 0.9), n) * mix(1.0, 0.72, crack);
    c = mix(c, uHazeCol, uHaze * smoothstep(80.0, 0.0, depth) * 0.7);
  }
  return c;
}

vec3 surface(vec2 vb) {
  // heat shimmer
  if (uHeat > 0.0) vb.x += sin(vb.y * 0.09 + uTime * 5.0 + snoise(vec3(vb * 0.02, uTime))) * uHeat * 2.5 * smoothstep(uHorizon - 300.0, uHorizon + 100.0, vb.y);
  float isSky;
  vec3 c = vb.y < uHorizon ? scenery(vb, isSky) : plane(vb, vec3(0.0));
  // horizon haze
  c = mix(c, uHazeCol, uHaze * exp(-abs(vb.y - uHorizon) / 70.0) * 0.6);
  // crepuscular rays from the sun
  if (uRays > 0.0) {
    vec2 dir = vb - uSunPos;
    float a = atan(dir.y, dir.x);
    float r = length(dir);
    float rays = pow(snoise(vec3(a * 6.0, uTime * 0.05, 1.0)) * 0.5 + 0.5, 3.0);
    c += uSunCol * rays * uRays * exp(-r / 700.0) * 0.35;
  }
  // meteors
  if (uMeteors > 0.0) {
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float period = 2.2 + hash12(vec2(fi, 1.0)) * 2.5;
      float k = floor((uTime + fi * 1.7) / period);
      float ph = fract((uTime + fi * 1.7) / period);
      vec2 r = hash22(vec2(k, fi));
      vec2 p0 = vec2(r.x * 1700.0 - 50.0, -40.0);
      vec2 dir = normalize(vec2(-0.45 + r.y * 0.9, 1.0));
      vec2 head = p0 + dir * ph * 900.0;
      if (head.y > uHorizon) continue;
      vec2 v = vb - head;
      float along = dot(v, -dir);
      float across = abs(dot(v, vec2(-dir.y, dir.x)));
      float tail = smoothstep(260.0, 0.0, along) * step(0.0, along) * smoothstep(3.0, 0.0, across);
      float hd = exp(-length(v) / 6.0);
      c += vec3(1.0, 0.7, 0.4) * (tail * 0.9 + hd * 2.0) * uMeteors * smoothstep(0.0, 0.1, ph);
      // impact flash on the horizon
      float fl = smoothstep(0.92, 1.0, ph) * exp(-abs(vb.y - uHorizon) / 50.0) * exp(-abs(vb.x - (p0.x + dir.x * (uHorizon - p0.y) / dir.y)) / 120.0);
      c += vec3(1.0, 0.6, 0.3) * fl * uMeteors * 1.5;
    }
  }
  // fireball (Chicxulub)
  if (uFireball.w > 0.0) {
    vec2 p0 = vec2(-150.0, -60.0), p1 = vec2(uFireball.x, uHorizon);
    vec2 head = mix(p0, p1, uFireball.z);
    vec2 dir = normalize(p1 - p0);
    vec2 v = vb - head;
    float along = dot(v, -dir);
    float across = abs(dot(v, vec2(-dir.y, dir.x)));
    float w = 8.0 + along * 0.05;
    float tail = smoothstep(900.0, 0.0, along) * step(0.0, along) * smoothstep(w, 0.0, across);
    float hd = exp(-length(v) / (14.0 + uFireball.y));
    c += vec3(1.0, 0.55, 0.2) * tail * 1.4 * uFireball.w + vec3(1.0, 0.9, 0.75) * hd * 3.0 * uFireball.w;
  }
  if (uShock > 0.0) {
    vec2 ip = vec2(uFireball.x, uHorizon);
    float r = length((vb - ip) * vec2(1.0, 1.4));
    float R = uShock * 1200.0;
    float dome = smoothstep(R, R * 0.6, r) * step(vb.y, uHorizon + 20.0);
    c = mix(c, mix(vec3(1.0, 0.55, 0.25), vec3(0.25, 0.12, 0.08), uShock), dome * (1.0 - uShock * 0.4));
    c += vec3(1.0, 0.6, 0.3) * exp(-abs(r - R) / 18.0) * (1.0 - uShock) * 1.5;
  }
  // weather & particles
  if (uRain > 0.0) {
    float r1 = particles(vb, vec2(-180.0, 1400.0), 26.0, 1.4, 1.0, 9.0);
    float r2 = particles(vb, vec2(-120.0, 1000.0), 40.0, 1.8, 7.0, 10.0);
    c = mix(c, vec3(0.7, 0.75, 0.85), (r1 * 0.18 + r2 * 0.28) * uRain);
  }
  if (uSnowfall > 0.0) {
    vec2 sway = vec2(sin(uTime * 0.7 + vb.y * 0.01) * 20.0, 0.0);
    float s1 = particles(vb + sway, vec2(-40.0, 60.0), 30.0, 1.6, 2.0, 0.0);
    float s2 = particles(vb + sway * 1.5, vec2(-90.0, 110.0), 55.0, 2.8, 9.0, 0.0);
    c = mix(c, vec3(1.0), (s1 * 0.6 + s2 * 0.85) * uSnowfall);
  }
  if (uEmbers > 0.0) {
    vec2 sway = vec2(sin(uTime * 1.3 + vb.y * 0.02) * 16.0, 0.0);
    float e1 = particles(vb + sway, vec2(30.0, -90.0), 70.0, 2.4, 3.0, 0.0);
    float e2 = particles(vb + sway, vec2(-20.0, -150.0), 110.0, 3.4, 11.0, 0.0);
    float fl = 0.6 + 0.4 * sin(uTime * 9.0 + vb.x);
    float low = 0.35 + 0.65 * smoothstep(200.0, 800.0, vb.y);
    c += vec3(1.0, 0.38, 0.06) * (e1 + e2) * uEmbers * fl * low * 1.3;
  }
  if (uAsh > 0.0) {
    vec2 sway = vec2(sin(uTime * 0.5 + vb.y * 0.008) * 30.0, 0.0);
    float a1 = particles(vb + sway, vec2(-30.0, 45.0), 24.0, 1.4, 5.0, 0.0);
    float a2 = particles(vb + sway, vec2(-50.0, 70.0), 48.0, 2.4, 13.0, 0.0);
    c = mix(c, vec3(0.35, 0.33, 0.32), (a1 * 0.7 + a2) * uAsh);
  }
  if (uDust > 0.0) {
    float d1 = particles(vb, vec2(-60.0, -6.0), 34.0, 1.2, 17.0, 0.0);
    c += uSunCol * d1 * uDust * 0.5;
  }
  float bolt = boltT();
  if (bolt > 0.0) {
    float bx = 300.0 + hash12(vec2(floor(uTime * 1.3), 9.0)) * 1000.0;
    float x = bx + fbm1(vb.y * 0.02 + floor(uTime * 1.3), 4.0) * 60.0;
    float line = smoothstep(2.5, 0.0, abs(vb.x - x)) * step(uCloudY, vb.y) * step(vb.y, uHorizon);
    c += vec3(0.85, 0.9, 1.0) * (line * 3.0 + exp(-abs(vb.x - x) / 120.0) * 0.12) * bolt;
  }
  return c;
}

vec3 underwater(vec2 vb) {
  float t = clamp(vb.y / 900.0, 0.0, 1.0);
  vec3 c = mix(uSkyTop, uSkyHor, pow(t, 0.8));
  // surface shimmer
  float shim = fbm2(vec2(vb.x * 0.01 + uTime * 0.1, uTime * 0.2)) * 0.5 + 0.5;
  c += uSunCol * smoothstep(80.0, 0.0, vb.y) * (0.3 + 0.7 * shim) * 0.6;
  // god rays
  float ray = pow(snoise(vec3(vb.x * 0.0045 + vb.y * 0.0018, uTime * 0.06, 2.0)) * 0.5 + 0.5, 2.5);
  c += uSunCol * ray * uRays * (1.0 - t) * 0.55;
  // distant seafloor ridges
  float fr = uHorizon - farRidge(vb.x);
  if (vb.y > fr && uFarAmp > 0.0) c = mix(c, mix(uFarCol, uSkyHor, 0.45), 0.85);
  float mr = uHorizon - midRidge(vb.x);
  if (vb.y > mr && uMidAmp > 0.0) c = mix(c, uMidCol, 0.9);
  // floor with caustics
  if (vb.y > uHorizon) {
    float depth = vb.y - uHorizon;
    float z = 140.0 / max(depth, 0.5);
    vec2 w = vec2((vb.x - 800.0) * z * 0.01, z * 3.0);
    float n = fbm2(w) * 0.5 + 0.5;
    vec3 g = uGroundCol * (0.7 + 0.5 * n);
    float caus = cellF1(vec3(w * 2.5, uTime * 0.35));
    g += uSunCol * pow(smoothstep(0.3, 0.05, caus), 2.0) * 0.35;
    c = mix(mix(g, uSkyHor, 0.25), uSkyHor, smoothstep(60.0, 0.0, depth) * 0.6);
  }
  // hydrothermal vents
  if (uVentAmt > 0.0) {
    for (int i = 0; i < 2; i++) {
      float vx = i == 0 ? uVent.x : uVent.y;
      if (vx <= 0.0) continue;
      float top = 900.0 - 250.0 - float(i) * 40.0;
      float up = top - vb.y;
      if (up > -10.0) {
        float w = 14.0 + max(up, 0.0) * 0.35;
        float px = (vb.x - vx - sin(up * 0.01 + uTime) * 10.0) / w;
        float n = fbm2(vec2(px * 1.2, (up - uTime * 60.0) * 0.015)) * 0.5 + 0.5;
        float plume = smoothstep(1.0, 0.1, abs(px)) * smoothstep(0.3, 0.6, n) * smoothstep(600.0, 50.0, up) * uVentAmt;
        c = mix(c, vec3(0.03, 0.03, 0.035), plume * 0.9);
        c += vec3(1.0, 0.4, 0.1) * exp(-length(vb - vec2(vx, top)) / 18.0) * uVentAmt * 0.9;
      }
    }
  }
  // drifting particles (marine snow) and bubbles
  float m1 = particles(vb + vec2(sin(uTime * 0.3 + vb.y * 0.01) * 8.0, 0.0), vec2(-8.0, 14.0), 46.0, 1.1, 4.0, 0.0);
  float m2 = particles(vb, vec2(-14.0, 22.0), 90.0, 1.6, 8.0, 0.0);
  c += vec3(0.75, 0.9, 1.0) * (m1 * 0.12 + m2 * 0.16) * (0.4 + 0.6 * (1.0 - t));
  if (uBubbles > 0.0) {
    vec2 sw = vec2(sin(uTime * 2.0 + vb.y * 0.05) * 4.0, 0.0);
    float b1 = particles(vb + sw, vec2(0.0, -120.0), 60.0, 4.5, 6.0, 0.0);
    float b2 = particles(vb + sw, vec2(0.0, -80.0), 36.0, 2.6, 12.0, 0.0);
    c += vec3(0.8, 0.95, 1.0) * (b1 + b2) * uBubbles * 0.45;
  }
  // glowing microbes
  if (uEmbers > 0.0) {
    float g1 = particles(vb + vec2(sin(uTime + vb.y * 0.02) * 10.0, 0.0), vec2(10.0, -12.0), 64.0, 2.2, 21.0, 0.0);
    c += vec3(0.3, 1.0, 0.8) * g1 * uEmbers * 0.55 * (0.6 + 0.4 * sin(uTime * 3.0 + vb.x));
  }
  return c;
}

// ── space
vec3 sphereShade(vec2 vb, vec4 pl, vec2 lightPos, float molten, inout float mask) {
  vec2 m = (vb - pl.xy) / pl.z;
  float d = length(m);
  if (d >= 1.0) return vec3(0.0);
  mask = smoothstep(1.0, 0.985, d);
  vec3 n = vec3(m.x, -m.y, sqrt(1.0 - d * d));
  vec2 lp = lightPos - pl.xy;
  vec3 ld = normalize(vec3(lp.x, -lp.y, 300.0));
  float lit = max(dot(n, ld), 0.0);
  vec3 p = n * 3.0 + vec3(pl.xy * 0.001, 0.0);
  float noise = fbm2(n.xy * 4.0 + pl.xy * 0.01) * 0.5 + 0.5;
  vec3 rock = mix(vec3(0.3, 0.22, 0.18), vec3(0.55, 0.45, 0.38), noise);
  vec3 c = rock * (lit * 1.1 + 0.03);
  float cracks = 1.0 - smoothstep(0.0, 0.08, abs(snoise(vec3(n.xy * 5.0, uTime * 0.05 + pl.x * 0.01))));
  vec3 hot = mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.75, 0.35), noise);
  c = mix(c, vec3(0.08, 0.04, 0.03) + hot * cracks * 1.5 + hot * smoothstep(0.55, 0.9, noise) * 0.8, molten);
  c += vec3(1.0, 0.5, 0.2) * pow(1.0 - n.z, 3.0) * molten * 0.8;
  return c;
}

vec3 space(vec2 vb) {
  vec3 c = mix(uSkyTop, uSkyHor, vb.y / 900.0);
  // nebula clouds
  float n = fbm2(vb * 0.0025 + vec2(uTime * 0.004, 0.0)) * 0.5 + 0.5;
  float n2 = fbm2(vb * 0.004 + 7.0) * 0.5 + 0.5;
  c += uNebA * smoothstep(0.45, 0.85, n) * 0.9 + uNebB * smoothstep(0.5, 0.9, n2) * 0.8;
  // stars
  vec2 g = floor(vb / 2.5);
  float h = hash12(g);
  float tw = 0.65 + 0.35 * sin(uTime * (1.0 + h * 4.0) + h * 40.0);
  c += vec3(0.9, 0.95, 1.0) * step(0.996, h) * tw * (0.6 + uStars);
  float h2 = hash12(floor(vb / 9.0) + 3.0);
  c += vec3(1.0, 0.9, 0.8) * step(0.9985, h2) * smoothstep(3.0, 0.0, length(fract(vb / 9.0) - 0.5) * 9.0) * 0.8;
  // protoplanetary disk around the young Sun
  if (uDisk > 0.0) {
    vec2 q = vb - uSunPos;
    q = mat2(0.97, -0.24, 0.24, 0.97) * q;
    vec2 dq = vec2(q.x, q.y / 0.26);
    float r = length(dq);
    float a = atan(dq.y, dq.x) + uTime * 0.25 * pow(max(r, 30.0) / 200.0, -1.5);
    float arms = 0.5 + 0.5 * sin(a * 2.0 - log(r + 1.0) * 5.0);
    float nn = fbm2(vec2(cos(a), sin(a)) * r * 0.012 + 3.0) * 0.5 + 0.5;
    float prof = smoothstep(30.0, 90.0, r) * (1.0 - smoothstep(380.0, 720.0, r));
    float gaps = 1.0 - 0.7 * exp(-pow((r - 190.0) / 14.0, 2.0)) - 0.6 * exp(-pow((r - 330.0) / 16.0, 2.0));
    float dens = prof * gaps * (0.4 + 0.6 * nn) * (0.6 + 0.4 * arms);
    float tt = clamp(r / 650.0, 0.0, 1.0);
    vec3 dc = mix(vec3(1.0, 0.8, 0.5), vec3(0.85, 0.35, 0.15), smoothstep(0.05, 0.5, tt));
    dc = mix(dc, vec3(0.35, 0.16, 0.14), smoothstep(0.5, 1.0, tt));
    c += dc * dens * uDisk * 1.3;
    // jets
    float jet = exp(-abs(q.x) / (3.0 + abs(q.y) * 0.03)) * smoothstep(420.0, 0.0, abs(q.y)) * smoothstep(10.0, 40.0, abs(q.y));
    float knots = 0.6 + 0.4 * sin(abs(q.y) * 0.08 - uTime * 6.0);
    c += vec3(0.55, 0.75, 1.0) * jet * knots * uDisk * 0.9;
  }
  // the star (Sun, protostar or white dwarf)
  float d = length(vb - uSunPos);
  c += uSunCol * (exp(-d / max(uSunR, 1.0)) * 2.2 + exp(-d / (uSunR * 6.0 + 40.0)) * 0.6) * uSunGlow;
  c = mix(c, uSunCol * 2.5, smoothstep(uSunR * 0.5, uSunR * 0.3, d));
  // planetary nebula
  if (uRing > 0.0) {
    vec2 q = (vb - uSunPos) * vec2(1.0, 1.25);
    float r = length(q);
    float fil = fbm2(normalize(q + 0.001) * 3.0 + r * 0.004 + uTime * 0.01);
    float shell = exp(-pow((r - 250.0 - fil * 30.0) / 55.0, 2.0));
    float outer = exp(-pow((r - 370.0 - fil * 50.0) / 80.0, 2.0)) * 0.5;
    float inner = exp(-r * r / 22000.0) * 0.6;
    float nn = fbm2(q * 0.01) * 0.5 + 0.5;
    c += vec3(0.25, 0.7, 1.0) * inner * (0.6 + 0.4 * nn) * uRing;
    c += mix(vec3(0.2, 0.95, 0.75), vec3(1.0, 0.35, 0.25), smoothstep(200.0, 320.0, r)) * shell * (0.55 + 0.6 * nn) * uRing * 1.2;
    c += vec3(1.0, 0.3, 0.4) * outer * (0.4 + 0.8 * nn) * uRing;
  }
  // planetesimals orbiting the young Earth
  if (uRocks > 0.0) {
    for (int i = 0; i < 46; i++) {
      float fi = float(i);
      float r0 = uPlanetA.z * 1.25 + hash12(vec2(fi, 2.0)) * 520.0;
      float ang = hash12(vec2(fi, 5.0)) * 6.283 + uTime * 0.6 * pow(r0 / 200.0, -1.5);
      vec2 p = uPlanetA.xy + vec2(cos(ang), sin(ang) * 0.3) * r0;
      float sz = 2.0 + pow(hash12(vec2(fi, 9.0)), 3.0) * 14.0;
      float behind = step(sin(ang), 0.0) * step(length(p - uPlanetA.xy), uPlanetA.z);
      float dd = length(vb - p);
      float body = smoothstep(sz, sz * 0.7, dd) * (1.0 - behind);
      vec2 l = normalize(uSunPos - p);
      float shade = 0.35 + 0.65 * clamp(dot(normalize(vb - p + 0.001), l) * 0.8 + 0.4, 0.0, 1.0);
      c = mix(c, vec3(0.5, 0.38, 0.3) * shade, body * uRocks);
    }
  }
  float mA = 0.0, mB = 0.0;
  if (uPlanetB.z > 0.0) {
    vec3 pb = sphereShade(vb, uPlanetB, uSunPos, 0.25 + uFlash * 0.5, mB);
    c = mix(c, pb, mB);
  }
  if (uPlanetA.z > 0.0) {
    vec3 pa = sphereShade(vb, uPlanetA, uSunPos, uPlanetA.w, mA);
    c = mix(c, pa, mA);
    float dA = length(vb - uPlanetA.xy) / uPlanetA.z;
    c += vec3(1.0, 0.45, 0.15) * exp(-max(dA - 1.0, 0.0) * 6.0) * step(1.0, dA) * uPlanetA.w * 0.5;
  }
  // impact debris ring
  if (uDebris > 0.0) {
    vec2 q = vb - uPlanetA.xy;
    vec2 dq = vec2(q.x, q.y / 0.28);
    float r = length(dq) / uPlanetA.z;
    float a = atan(dq.y, dq.x) + uTime * 0.4;
    float nn = fbm2(vec2(a * 3.0, r * 4.0)) * 0.5 + 0.5;
    float ring = exp(-pow((r - 2.1) / 0.45, 2.0)) * (0.3 + 0.9 * smoothstep(0.4, 0.8, nn));
    float hidden = step(0.0, -q.y) * step(length(q), uPlanetA.z);
    c += vec3(1.0, 0.55, 0.25) * ring * uDebris * (1.0 - hidden) * 1.3;
  }
  return c;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 vb = vec2((frag.x - uOff.x) / uScale, 900.0 - frag.y / uScale);
  vec3 c;
  if (uMode < 0.5) c = surface(vb);
  else if (uMode < 1.5) c = underwater(vb);
  else c = space(vb);
  c *= uGrade;
  c += uFlash * vec3(1.0, 0.9, 0.75);
  vec2 sc = frag / uRes - 0.5;
  c *= 1.0 - dot(sc, sc) * uVig * 1.2;
  c += (hash12(frag + fract(uTime * 13.0) * 100.0) - 0.5) * 0.016;
  // filmic curve
  c = max(c, 0.0);
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(c, vec3(1.0 / 2.2));
  gl_FragColor = vec4(c, 1.0);
}`;
