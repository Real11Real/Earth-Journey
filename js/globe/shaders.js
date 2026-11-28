import { NOISE } from './glsl.js';

// ───────────────────────────── Planet surface ─────────────────────────────
export const planetVert = /* glsl */ `
varying vec3 vObj;
varying vec3 vNrm;
varying vec3 vWorld;
void main() {
  vObj = normalize(position);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNrm = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const planetFrag = /* glsl */ `
precision highp float;
uniform float uTime;
uniform sampler2D uMap;
uniform mat3 uPlateRot[10];
uniform float uReal, uSeed, uSuper, uLandBias, uSea, uWater;
uniform float uLava, uCrust, uGlow, uChar, uIce, uVeg, uDesert, uLights, uCraters, uDust, uHazeAmt, uAtmoAmt, uSunPower, uFlashGlow;
uniform vec3 uSuperDir, uVegColor, uRock, uDeep, uShallow, uHaze, uAtmo, uSunDir, uSunColor;
uniform vec4 uImpacts[8];
uniform vec4 uShock;
varying vec3 vObj;
varying vec3 vNrm;
varying vec3 vWorld;
${NOISE}
const float PI = 3.14159265359;
vec2 dir2uv(vec3 q) { return vec2(atan(q.x, q.z) / (2.0 * PI) + 0.5, asin(clamp(q.y, -1.0, 1.0)) / PI + 0.5); }

float realLand(vec3 p, out float shelf) {
  float land = 0.0; shelf = 0.0;
  for (int i = 0; i < 10; i++) {
    vec3 q = uPlateRot[i] * p;
    vec2 uv = dir2uv(q);
    ivec2 ic = ivec2(clamp(uv, vec2(0.0), vec2(0.99999)) * vec2(2048.0, 1024.0));
    float id = texelFetch(uMap, ic, 0).b * 255.0;
    if (abs(id - float(i + 1) * 20.0) < 6.0) {
      vec4 m = textureLod(uMap, uv, 0.0);
      land = max(land, m.r);
      shelf = max(shelf, m.g);
    }
  }
  return land;
}

float heightAt(vec3 p, float detail, out float shelf) {
  shelf = 0.0;
  float hr = -1.0, hp = -1.0;
  if (uReal > 0.001) {
    float land = realLand(p, shelf);
    hr = (land - 0.5) * 0.35 + (shelf - 0.5) * 0.65 + detail * 0.07;
  }
  if (uReal < 0.999) {
    vec3 sp = p * 1.25 + vec3(uSeed * 0.31, -uSeed * 0.17, uSeed * 0.23);
    float w = fbm3(sp * 1.3);
    float n = fbm(sp + w * 0.7);
    float ang = acos(clamp(dot(p, uSuperDir), -1.0, 1.0));
    float sup = exp(-ang * ang * 1.6);
    hp = n * 0.9 + uLandBias + uSuper * (sup * 0.75 - 0.32) + detail * 0.05;
    shelf = mix(clamp(hp * 1.6 + 0.55, 0.0, 1.0), shelf, uReal);
  }
  return mix(hp, hr, uReal) - uSea;
}

void main() {
  vec3 p = normalize(vObj);
  float detail = fbm(p * 4.0 + 3.7);
  float shelf;
  float h = heightAt(p, detail, shelf);
  float lat = abs(p.y);
  float landF = smoothstep(-0.004, 0.004, h);

  // ── land colour
  float moist = fbm3(p * 3.0 + 7.0) * 0.5 + 0.5;
  float band = smoothstep(0.12, 0.3, lat) * (1.0 - smoothstep(0.42, 0.62, lat));
  float dryness = clamp(band * 1.1 + smoothstep(0.88, 1.0, shelf) * 0.35 - moist * 0.7 + 0.22, 0.0, 1.0) * uDesert;
  vec3 sand = vec3(0.74, 0.58, 0.38) * (0.85 + 0.3 * moist);
  vec3 rock = uRock * (0.75 + 0.5 * (detail * 0.5 + 0.5));
  vec3 landCol = mix(rock, sand, dryness * 0.85);
  float veg = uVeg * (1.0 - dryness) * (1.0 - smoothstep(0.7, 0.88, lat)) * smoothstep(0.25, 0.65, moist + 0.25);
  landCol = mix(landCol, uVegColor * (0.65 + 0.7 * moist), clamp(veg, 0.0, 1.0));
  float mountain = smoothstep(0.3, 0.5, h + detail * 0.12);
  landCol = mix(landCol, rock * 1.15, mountain * 0.55);

  // ── oceans (or dried basins)
  float depth = clamp(-h * 3.0, 0.0, 1.0);
  vec3 oceanCol = mix(uShallow, uDeep, smoothstep(0.0, 0.55, depth));
  float wet = uWater >= 0.999 ? 1.0 : smoothstep(1.0 - uWater - 0.04, 1.0 - uWater + 0.04, depth);
  vec3 basin = mix(vec3(0.86, 0.83, 0.76), uRock * 0.8, smoothstep(0.2, 1.0, depth) * 0.6) * (0.9 + 0.2 * detail);
  vec3 seaCol = mix(basin, oceanCol, wet);
  float waterMask = (1.0 - landF) * wet;

  // ── ice
  float iceLine = 1.0 - uIce * 1.06;
  float ice = smoothstep(iceLine - 0.02, iceLine + 0.02, lat + fbm3(p * 5.0) * 0.07);
  ice = max(ice, landF * smoothstep(0.46, 0.56, h + detail * 0.1) * smoothstep(0.0, 0.35, uIce + lat * 0.4));
  ice *= step(0.001, uIce);
  vec3 surf = mix(seaCol, landCol, landF);
  surf = mix(surf, vec3(0.9, 0.94, 0.99) * (0.92 + 0.08 * detail), ice);
  waterMask *= 1.0 - ice;

  vec3 emission = vec3(0.0);

  // ── craters
  if (uCraters > 0.001) {
    float c1 = cellF1(p * 9.0);
    float rim = smoothstep(0.24, 0.31, c1) * (1.0 - smoothstep(0.31, 0.42, c1));
    float bowl = 1.0 - smoothstep(0.0, 0.27, c1);
    surf *= 1.0 - uCraters * (bowl * 0.28 - rim * 0.18) * (1.0 - waterMask * 0.8);
  }

  // ── lava / magma ocean
  float cn = fbm3(p * 4.0 + vec3(uTime * 0.012));
  float crackLine = 1.0 - smoothstep(0.0, 0.07, abs(snoise(p * 9.0 + cn * 1.3)));
  if (uLava > 0.001 || uGlow > 0.001) {
    float hot = fbm3(p * 2.0 + 13.0) * 0.5 + 0.5;
    float lavaMask = uLava >= 0.999 ? 1.0 : smoothstep(1.0 - uLava * 1.25 - 0.03, 1.0 - uLava * 1.25 + 0.03, hot);
    float flow = fbm3(p * 3.0 + vec3(0.0, uTime * 0.02, 0.0));
    float crust = smoothstep(0.52 - uCrust * 0.85, 0.6 - uCrust * 0.85, cn * 0.5 + 0.5);
    vec3 hotCol = mix(vec3(1.0, 0.22, 0.02), vec3(1.0, 0.72, 0.28), smoothstep(-0.3, 0.6, flow));
    vec3 lavaEmit = hotCol * ((1.0 - crust) * 2.4 + crackLine * crust * 1.4);
    vec3 lavaAlb = mix(vec3(0.1, 0.04, 0.025), vec3(0.045, 0.038, 0.036), crust);
    surf = mix(surf, lavaAlb, lavaMask);
    waterMask *= 1.0 - lavaMask;
    emission += lavaEmit * lavaMask * (0.8 + 0.2 * sin(uTime * 0.8 + flow * 8.0));
  }

  // ── scorched future
  if (uChar > 0.001) {
    surf = mix(surf, vec3(0.07, 0.045, 0.035) * (0.8 + 0.4 * detail), uChar);
    waterMask *= 1.0 - uChar;
  }
  emission += vec3(1.0, 0.28, 0.05) * crackLine * uGlow * 1.6 * (0.65 + 0.35 * sin(uTime * 0.7 + cn * 6.0));

  // ── lighting
  vec3 N = normalize(vNrm);
  // bump relief from height (screen-space derivative bump mapping)
  float bh = (shelf * 0.6 + detail * 0.1) * smoothstep(-0.04, 0.2, h) * 0.03;
  vec3 sx = dFdx(vWorld), sy = dFdy(vWorld);
  vec3 r1 = cross(sy, N), r2 = cross(N, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(bh) * r1 + dFdy(bh) * r2);
  vec3 Nb = normalize(abs(det) * N - grad);

  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorld);
  float ndl = dot(Nb, L);
  float ndlS = dot(N, L);
  float diff = clamp(ndl * 0.92 + 0.08, 0.0, 1.0);
  float day = smoothstep(-0.15, 0.25, ndlS);
  vec3 col = surf * uSunColor * uSunPower * diff * 1.25;
  col += surf * vec3(1.0, 0.42, 0.18) * smoothstep(-0.18, 0.0, ndlS) * (1.0 - smoothstep(0.0, 0.22, ndlS)) * 0.18 * uSunPower;
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 260.0) * 0.8 + pow(max(dot(N, H), 0.0), 18.0) * 0.05;
  col += uSunColor * spec * waterMask * uSunPower * step(0.0, ndlS);
  col += surf * 0.01;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6);
  col += uAtmo * fres * uAtmoAmt * (0.06 + 0.94 * day) * 0.6 * uSunPower;
  col = mix(col, uHaze * (0.06 + 0.94 * day) * uSunPower * 0.9, uHazeAmt * (0.55 + 0.45 * fres));
  col = mix(col, vec3(0.13, 0.115, 0.105) * (0.08 + 0.92 * day), uDust * 0.78);

  // ── city lights on the night side
  if (uLights > 0.001) {
    float c1 = snoise(p * 70.0) * 0.5 + 0.5;
    float c2 = snoise(p * 13.0 + 5.0) * 0.5 + 0.5;
    float coast = 1.0 - smoothstep(0.62, 0.95, shelf);
    float c3 = snoise(p * 5.0 + 11.0) * 0.5 + 0.5;
    float pop = landF * (1.0 - ice) * (1.0 - dryness) * smoothstep(0.55, 0.92, c1) * smoothstep(0.5, 0.85, c2 * 0.6 + c3 * 0.4 + coast * 0.3);
    float night = 1.0 - smoothstep(-0.08, 0.1, ndlS);
    emission += vec3(1.0, 0.66, 0.32) * pop * night * uLights * 2.2;
  }

  // ── impacts and shockwave
  for (int i = 0; i < 8; i++) {
    vec4 im = uImpacts[i];
    if (im.w < 0.0) continue;
    float d = acos(clamp(dot(p, normalize(im.xyz)), -1.0, 1.0));
    float age = im.w;
    float g = 1.0 - age;
    emission += vec3(1.0, 0.45, 0.12) * 7.0 * g * g * (1.0 - smoothstep(0.0, 0.05 + age * 0.12, d));
    col *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.05, d)) * smoothstep(0.35, 1.0, age);
  }
  if (uShock.w >= 0.0) {
    float d = acos(clamp(dot(p, normalize(uShock.xyz)), -1.0, 1.0));
    float R = uShock.w * 1.5;
    float ring = exp(-pow((d - R) / 0.035, 2.0)) * (1.0 - uShock.w);
    emission += vec3(1.0, 0.55, 0.2) * ring * 5.0;
    col = mix(col, vec3(0.06, 0.05, 0.05), (1.0 - smoothstep(R - 0.05, R, d)) * 0.6 * (1.0 - uShock.w * 0.5));
    emission += vec3(1.0, 0.35, 0.08) * (1.0 - smoothstep(0.0, 0.08, d)) * 4.0 * (1.0 - uShock.w);
  }
  emission *= 1.0 + uFlashGlow * 1.5;
  gl_FragColor = vec4(col + emission, 1.0);
}`;

// ───────────────────────────── Clouds ─────────────────────────────
export const cloudFrag = /* glsl */ `
precision highp float;
uniform float uTime, uClouds, uSunPower, uSeed;
uniform vec3 uCloudColor, uSunDir, uSunColor;
varying vec3 vObj;
varying vec3 vNrm;
varying vec3 vWorld;
${NOISE}
void main() {
  vec3 p = normalize(vObj);
  float t = uTime * 0.006;
  float lat = p.y;
  // zonal flow: bands drift at different speeds
  float shear = sin(lat * 6.0) * 0.35;
  vec3 q = vec3(p.x * cos(shear) - p.z * sin(shear), p.y, p.x * sin(shear) + p.z * cos(shear));
  q = q * 3.2 + vec3(t, uSeed, -t * 0.6);
  float warp = fbm3(q * 0.7);
  float c = fbm(q + vec3(warp * 0.45, 0.0, warp * 0.3)) * 0.5 + 0.5;
  float fine = fbm3(q * 4.0 + 9.0) * 0.5 + 0.5;
  c = c * 0.82 + fine * 0.18;
  // climate belts: wet equator and storm tracks, dry subtropics
  float belts = 0.09 * exp(-lat * lat * 40.0) + 0.08 * exp(-pow(abs(lat) - 0.75, 2.0) * 30.0) - 0.07 * exp(-pow(abs(lat) - 0.42, 2.0) * 40.0);
  c += belts * (1.0 - smoothstep(0.85, 1.0, uClouds));
  float thr = 1.0 - uClouds * 0.86;
  float cov = smoothstep(thr, thr + 0.09, c);
  cov = mix(cov, 0.85 + 0.15 * c, smoothstep(0.85, 1.0, uClouds));
  float ndl = dot(normalize(vNrm), normalize(uSunDir));
  float light = clamp(ndl * 0.95 + 0.05, 0.0, 1.0);
  vec3 col = uCloudColor * uSunColor * uSunPower * light * 1.2;
  col *= mix(vec3(1.0, 0.55, 0.35), vec3(1.0), smoothstep(-0.05, 0.3, ndl));
  col *= 0.78 + 0.22 * smoothstep(thr, thr + 0.35, c);
  gl_FragColor = vec4(col, cov * 0.94);
}`;

// ───────────────────────────── Atmosphere halo ─────────────────────────────
export const atmoVert = /* glsl */ `
varying vec3 vNrmW;
varying vec3 vWorld;
uniform vec3 uCenter;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNrmW = normalize(w.xyz - uCenter);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const atmoFrag = /* glsl */ `
precision highp float;
uniform vec3 uAtmo, uSunDir;
uniform float uAtmoAmt, uSunPower;
varying vec3 vNrmW;
varying vec3 vWorld;
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  float rim = -dot(vNrmW, V); // 0 at outer silhouette, grows toward the planet limb
  float i = pow(smoothstep(0.0, 0.42, rim), 2.2) * (1.0 - smoothstep(0.42, 0.7, rim) * 0.65);
  float sun = smoothstep(-0.45, 0.6, dot(vNrmW, normalize(uSunDir)));
  vec3 col = uAtmo * i * (0.05 + 1.25 * sun) * uAtmoAmt * uSunPower;
  gl_FragColor = vec4(col, 1.0);
}`;

// ───────────────────────────── Sun billboard ─────────────────────────────
export const sunVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const sunFrag = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uTime, uIntensity, uGiant;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 c = vUv * 2.0 - 1.0;
  float d = length(c);
  float r = 0.25;
  float disk = 1.0 - smoothstep(r * 0.985, r, d);
  float mu = sqrt(max(0.0, 1.0 - (d / r) * (d / r)));
  float cells = snoise(vec3(c * mix(26.0, 9.0, uGiant), uTime * 0.05)) * 0.5 + 0.5;
  vec3 surface = uColor * (0.45 + 0.55 * pow(mu, 0.5)) * (0.85 + 0.3 * cells);
  float out_ = max(d - r, 0.0);
  float glow = exp(-out_ * 10.0) * 0.55 + exp(-out_ * 3.2) * 0.22;
  float ang = atan(c.y, c.x);
  float rays = (0.6 + 0.4 * sin(ang * 14.0 + uTime * 0.05) * sin(ang * 5.0 - uTime * 0.03)) * exp(-out_ * 4.5) * 0.18;
  float corona = (snoise(vec3(normalize(c) * 3.0, uTime * 0.08)) * 0.5 + 0.5) * exp(-out_ * 7.0) * 0.25;
  vec3 col = surface * disk * uIntensity * mix(5.0, 1.6, uGiant)
           + uColor * (glow + rays + corona) * uIntensity * (1.0 - disk) * mix(1.0, 0.7, uGiant);
  gl_FragColor = vec4(col, 1.0);
}`;

// ───────────────────────────── Moon ─────────────────────────────
export const moonFrag = /* glsl */ `
precision highp float;
uniform vec3 uSunDir, uSunColor;
uniform float uSunPower, uGlow, uTime;
varying vec3 vObj;
varying vec3 vNrm;
varying vec3 vWorld;
${NOISE}
void main() {
  vec3 p = normalize(vObj);
  float c = cellF1(p * 6.0);
  float c2 = cellF1(p * 15.0 + 3.0);
  float maria = smoothstep(0.1, 0.4, fbm3(p * 1.6 + 2.0));
  float alb = 0.5 + 0.12 * fbm3(p * 8.0) - maria * 0.2;
  alb *= 1.0 - (1.0 - smoothstep(0.0, 0.3, c)) * 0.18 + smoothstep(0.3, 0.36, c) * (1.0 - smoothstep(0.36, 0.45, c)) * 0.12;
  alb *= 1.0 - (1.0 - smoothstep(0.0, 0.25, c2)) * 0.1;
  vec3 N = normalize(vNrm);
  float ndl = max(dot(N, normalize(uSunDir)), 0.0);
  vec3 col = vec3(alb) * uSunColor * uSunPower * ndl * 1.3 + vec3(alb) * 0.012;
  float crack = 1.0 - smoothstep(0.0, 0.08, abs(snoise(p * 7.0 + uTime * 0.02)));
  col = mix(col, vec3(0.06, 0.03, 0.02), uGlow * 0.8);
  col += vec3(1.0, 0.35, 0.06) * (crack * 1.6 + 0.25) * uGlow;
  gl_FragColor = vec4(col, 1.0);
}`;

// ───────────────────────────── Theia (impactor) ─────────────────────────────
export const theiaFrag = /* glsl */ `
precision highp float;
uniform vec3 uSunDir, uSunColor;
uniform float uTime, uHeat;
varying vec3 vObj;
varying vec3 vNrm;
varying vec3 vWorld;
${NOISE}
void main() {
  vec3 p = normalize(vObj);
  float n = fbm(p * 3.0);
  vec3 alb = mix(vec3(0.35, 0.22, 0.16), vec3(0.55, 0.42, 0.32), n * 0.5 + 0.5);
  float ndl = max(dot(normalize(vNrm), normalize(uSunDir)), 0.0);
  vec3 col = alb * uSunColor * ndl * 1.2 + alb * 0.02;
  float crack = 1.0 - smoothstep(0.0, 0.1, abs(snoise(p * 6.0 + uTime * 0.1)));
  col += vec3(1.0, 0.4, 0.08) * (crack * 1.2 + 0.1) * uHeat;
  gl_FragColor = vec4(col, 1.0);
}`;

// ───────────────────────────── Stars & Milky Way ─────────────────────────────
export const starsVert = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
attribute float aPhase;
uniform float uTime, uPixelRatio, uStars;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.75 + 0.25 * sin(uTime * (0.6 + aPhase * 1.7) + aPhase * 40.0);
  gl_PointSize = aSize * uPixelRatio * (0.85 + 0.3 * tw);
  vColor = aColor;
  vAlpha = tw * uStars;
}`;
export const starsFrag = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float d = dot(c, c);
  float a = exp(-d * 5.0) + exp(-d * 40.0);
  gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
}`;

export const skyVert = /* glsl */ `
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const skyFrag = /* glsl */ `
precision highp float;
uniform float uStars, uTime;
uniform vec3 uBandNormal;
varying vec3 vDir;
${NOISE}
void main() {
  vec3 d = normalize(vDir);
  float b = dot(d, normalize(uBandNormal));
  float band = exp(-b * b * 22.0);
  float n = fbm3(d * 4.0) * 0.5 + 0.5;
  float n2 = fbm(d * 9.0 + 2.0);
  float dust = smoothstep(0.1, 0.5, n2) * exp(-b * b * 120.0);
  vec3 col = mix(vec3(0.035, 0.045, 0.09), vec3(0.09, 0.085, 0.1), n) * band * (0.5 + 0.6 * n) * (1.0 - dust * 0.8);
  float neb = smoothstep(0.4, 0.85, fbm3(d * 2.3 + 11.0) * 0.5 + 0.5);
  col += vec3(0.05, 0.02, 0.07) * neb * 0.3 + vec3(0.01, 0.03, 0.06) * smoothstep(0.45, 0.9, n) * 0.35;
  gl_FragColor = vec4(col * uStars * 0.7, 1.0);
}`;

// ───────────────────────────── Galaxy billboard (Andromeda) ─────────────────────────────
export const galaxyFrag = /* glsl */ `
precision highp float;
uniform float uAmount, uTime;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 c = vUv * 2.0 - 1.0;
  float tilt = 0.38;
  vec2 q = vec2(c.x, c.y / tilt);
  float r = length(q);
  float ang = atan(q.y, q.x);
  float arms = 0.5 + 0.5 * sin(ang * 2.0 - log(r + 0.02) * 5.0);
  float n = fbm3(vec3(q * 4.0, 1.0)) * 0.5 + 0.5;
  float disk = exp(-r * 3.2) * (0.35 + 0.65 * arms * n);
  float core = exp(-r * r * 60.0) * 1.6;
  vec3 col = vec3(0.75, 0.8, 1.0) * disk * 0.9 + vec3(1.0, 0.85, 0.65) * core;
  col *= smoothstep(1.0, 0.7, r);
  gl_FragColor = vec4(col * uAmount * 0.9, 1.0);
}`;

// ───────────────────────────── Planetary nebula ─────────────────────────────
export const nebulaFrag = /* glsl */ `
precision highp float;
uniform float uAmount, uTime;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 c = vUv * 2.0 - 1.0;
  vec2 q = vec2(c.x, c.y * 1.25);
  float r = length(q);
  float ang = atan(q.y, q.x);
  float n = fbm(vec3(q * 3.0, uTime * 0.01)) * 0.5 + 0.5;
  float fil = fbm3(vec3(normalize(q + 0.0001) * 6.0, r * 3.0 + uTime * 0.005));
  float shell = exp(-pow((r - 0.48 - fil * 0.06) / 0.11, 2.0));
  float outer = exp(-pow((r - 0.7 - fil * 0.1) / 0.16, 2.0)) * 0.45;
  float inner = exp(-r * r * 9.0) * 0.55;
  vec3 col = vec3(0.25, 0.75, 1.0) * inner * (0.6 + 0.4 * n)
           + mix(vec3(0.2, 0.9, 0.75), vec3(1.0, 0.35, 0.25), smoothstep(0.38, 0.62, r)) * shell * (0.55 + 0.6 * n)
           + vec3(1.0, 0.3, 0.35) * outer * (0.4 + 0.8 * n);
  col *= 1.0 - smoothstep(0.85, 1.0, r);
  gl_FragColor = vec4(col * uAmount * 1.25, 1.0);
}`;

// ───────────────────────────── Protoplanetary disk (gas) ─────────────────────────────
export const diskGasVert = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const diskGasFrag = /* glsl */ `
precision highp float;
uniform float uTime, uAmount;
varying vec2 vP;
${NOISE}
void main() {
  float r = length(vP);
  float a = atan(vP.y, vP.x);
  float spin = uTime * 2.2 * pow(max(r, 40.0) / 300.0, -1.5) * 0.05;
  float sa = a + spin;
  vec2 pp = vec2(cos(sa), sin(sa)) * r;
  float n = fbm3(vec3(pp * 0.004, uTime * 0.01)) * 0.5 + 0.5;
  float arms = 0.5 + 0.5 * sin(sa * 2.0 - log(r + 1.0) * 6.0 + n * 2.0);
  float prof = smoothstep(40.0, 140.0, r) * (1.0 - smoothstep(620.0, 1120.0, r));
  float gaps = 1.0 - 0.75 * exp(-pow((r - 260.0) / 22.0, 2.0)) - 0.65 * exp(-pow((r - 470.0) / 20.0, 2.0)) - 0.6 * exp(-pow((r - 760.0) / 30.0, 2.0));
  float dens = prof * gaps * (0.45 + 0.55 * n) * (0.65 + 0.35 * arms);
  float t = clamp(r / 1000.0, 0.0, 1.0);
  vec3 col = mix(vec3(1.0, 0.82, 0.55), vec3(0.95, 0.45, 0.18), smoothstep(0.05, 0.45, t));
  col = mix(col, vec3(0.45, 0.2, 0.16), smoothstep(0.45, 0.9, t));
  col += vec3(1.0, 0.9, 0.7) * exp(-r / 70.0) * 2.0;
  gl_FragColor = vec4(col * dens * uAmount * 0.55, 1.0);
}`;

// ───────────────────────────── Particles (disk, swarm, debris, ash) ─────────────────────────────
export const diskVert = /* glsl */ `
attribute float aRadius;
attribute float aAngle;
attribute float aHeight;
attribute float aSize;
attribute vec3 aColor;
uniform float uTime, uPixelRatio, uAmount, uSpin, uCollapse, uScale;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float r = aRadius * mix(1.0, 0.25 + 0.75 * fract(aSize * 7.31), uCollapse);
  float w = uSpin * pow(max(aRadius, 0.05), -1.5);
  float a = aAngle + uTime * w;
  vec3 pos = vec3(cos(a) * r, aHeight * (1.0 + aRadius * 0.08) * (1.0 - uCollapse * 0.7), sin(a) * r);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * uScale * uPixelRatio / -mv.z, 0.0, 64.0);
  vColor = aColor;
  vAlpha = uAmount;
}`;
export const pointFrag = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float d = dot(c, c);
  if (d > 1.0) discard;
  float a = exp(-d * 3.5);
  gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
}`;

export const debrisVert = /* glsl */ `
attribute vec3 aVel;
attribute float aRing;
attribute float aAngle;
attribute float aSize;
attribute vec3 aColor;
uniform float uTime, uPixelRatio, uK, uCoalesce, uAmount, uScale;
uniform vec3 uOrigin, uMoonPos;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float k = uK;
  vec3 burst = uOrigin + aVel * (1.0 - exp(-k * 3.5)) * 3.2;
  float a = aAngle + uTime * 0.35 / pow(aRing, 1.5) * 2.0;
  vec3 ring = vec3(cos(a) * aRing, sin(a * 3.0 + aRing) * 0.06, sin(a) * aRing);
  vec3 pos = mix(burst, ring, smoothstep(0.25, 0.95, k));
  pos = mix(pos, uMoonPos + (pos - uMoonPos) * 0.08, smoothstep(0.0, 1.0, uCoalesce));
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * uScale * uPixelRatio / -mv.z, 0.0, 48.0);
  vColor = mix(vec3(1.0, 0.85, 0.5), aColor, smoothstep(0.0, 0.6, k));
  vAlpha = uAmount * (1.0 - smoothstep(0.6, 1.0, uCoalesce));
}`;

export const ashVert = /* glsl */ `
attribute vec3 aDir;
attribute float aSeed;
attribute float aSize;
uniform float uTime, uPixelRatio, uAmount, uScale;
uniform vec3 uAway;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float ph = fract(uTime * (0.05 + aSeed * 0.08) + aSeed * 17.0);
  vec3 side = normalize(aDir - uAway * dot(aDir, uAway));
  vec3 pos = aDir * 1.02 + uAway * ph * (4.0 + aSeed * 6.0) + side * ph * ph * 1.5;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * uScale * uPixelRatio / -mv.z, 0.0, 40.0);
  vColor = mix(vec3(1.0, 0.7, 0.3), vec3(0.6, 0.15, 0.05), ph);
  vAlpha = uAmount * (1.0 - ph) * smoothstep(0.0, 0.05, ph);
}`;

// ───────────────────────────── Additive sprite (flashes, meteors) ─────────────────────────────
export const flashFrag = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uIntensity;
varying vec2 vUv;
void main() {
  vec2 c = vUv * 2.0 - 1.0;
  float d = length(c);
  float a = exp(-d * d * 6.0) + exp(-d * 18.0) * 0.8;
  a *= 1.0 - smoothstep(0.85, 1.0, d);
  gl_FragColor = vec4(uColor * a * uIntensity, 1.0);
}`;

export const meteorFrag = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uIntensity;
varying vec2 vUv;
void main() {
  // vUv.y = 1 at the head, 0 at the tail end
  float x = abs(vUv.x * 2.0 - 1.0);
  float w = mix(0.08, 1.0, pow(vUv.y, 3.0));
  float core = 1.0 - smoothstep(0.0, w, x);
  float head = exp(-pow((1.0 - vUv.y) * 14.0, 2.0));
  vec3 col = mix(uColor, vec3(1.0, 0.95, 0.85), head) * (core * pow(vUv.y, 1.6) * 1.6 + head * 3.0);
  gl_FragColor = vec4(col * uIntensity, 1.0);
}`;

// ───────────────────────────── Final cinematic pass ─────────────────────────────
export const finalPass = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uWarp: { value: 0 },
    uVignette: { value: 0.9 },
    uFlash: { value: 0 },
    uRes: { value: [1, 1] },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform float uTime, uWarp, uVignette, uFlash;
uniform vec2 uRes;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 c = vUv - 0.5;
  float r = length(c);
  float ca = 0.0005 + uWarp * 0.012;
  vec2 dir = c * ca * (1.0 + r * 2.0);
  vec3 col;
  col.r = texture2D(tDiffuse, vUv - dir).r;
  col.g = texture2D(tDiffuse, vUv).g;
  col.b = texture2D(tDiffuse, vUv + dir).b;
  if (uWarp > 0.01) {
    vec3 acc = col; float wsum = 1.0;
    for (int i = 1; i < 8; i++) {
      float s = 1.0 - float(i) * 0.022 * uWarp;
      acc += texture2D(tDiffuse, 0.5 + c * s).rgb * (1.0 - float(i) / 8.0);
      wsum += 1.0 - float(i) / 8.0;
    }
    col = mix(col, acc / wsum, min(uWarp, 1.0));
  }
  col *= 1.0 - smoothstep(0.35, 0.95, r) * 0.55 * uVignette;
  col += uFlash * vec3(1.0, 0.85, 0.7);
  float g = hash(vUv * uRes + fract(uTime * 37.0)) - 0.5;
  col += g * 0.018;
  gl_FragColor = vec4(col, 1.0);
}`,
};
