import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { STAGES } from '../data/stages.js';
import { inverseMatrices, dir } from './plates.js';
import * as S from './shaders.js';

const gsap = window.gsap;
const D2R = Math.PI / 180;
const SUN_DIST = 600;
const SUN_BASE_R = 3.4;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Pre-convert stage keyframes (colours → THREE.Color in linear space).
const COLOR_KEYS = new Set(['deep', 'shallow', 'rock', 'vegColor', 'cloudColor', 'atmo', 'haze', 'sunColor']);
const KEYS = Object.keys(STAGES[0].globe);
const FRAMES = STAGES.map((s) => {
  const f = {};
  for (const k of KEYS) f[k] = COLOR_KEYS.has(k) ? new THREE.Color(s.globe[k]) : s.globe[k];
  return f;
});

function moonDisplayDist(km) {
  if (km <= 384400) return 2.35 + 7.4 * Math.pow(Math.max(0, km - 25000) / (384400 - 25000), 0.72);
  return 9.75 + ((km - 384400) / 384400) * 5;
}

export class Globe {
  constructor(canvas, { onReady } = {}) {
    this.canvas = canvas;
    this.u = 0;
    this.time = 0;
    this.params = {};
    for (const k of KEYS) this.params[k] = COLOR_KEYS.has(k) ? new THREE.Color() : 0;
    this.user = { azim: 0, elev: 0, zoom: 1, vAzim: 0, vElev: 0 };
    this.pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    this.shake = 0;
    this.warp = 0;
    this.events = { theia: null, chicxulub: null };
    this.impacts = [];
    this.flashGlow = 0;
    this.dustBoost = 0;
    this.quality = Math.min(window.devicePixelRatio || 1, 1.75);
    this.frameTimes = [];
    this._init(onReady);
  }

  _init(onReady) {
    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' }));
    renderer.setPixelRatio(this.quality);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(0x020308, 1);

    const scene = (this.scene = new THREE.Scene());
    const camera = (this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.05, 9000));
    camera.position.set(0, 0, 5);

    this.sunDir = new THREE.Vector3(...dir(4, -72)).normalize();
    this.sunPos = this.sunDir.clone().multiplyScalar(SUN_DIST);

    // ── sky (Milky Way) + stars follow the camera
    this.skyGroup = new THREE.Group();
    scene.add(this.skyGroup);
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: S.skyVert, fragmentShader: S.skyFrag, side: THREE.BackSide, depthWrite: false,
      uniforms: { uStars: { value: 1 }, uTime: { value: 0 }, uBandNormal: { value: new THREE.Vector3(0.35, 0.85, -0.4).normalize() } },
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 32), this.skyMat);
    sky.renderOrder = -10;
    this.skyGroup.add(sky);
    this._makeStars();
    this._makeGalaxy();

    // ── planet
    const map = new THREE.TextureLoader().load('assets/earth-plates.png', () => { this.mapReady = true; onReady && onReady(); });
    map.colorSpace = THREE.NoColorSpace;
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    this.plateMats = Array.from({ length: 10 }, () => new THREE.Matrix3());

    this.planetUniforms = {
      uTime: { value: 0 }, uMap: { value: map }, uPlateRot: { value: this.plateMats },
      uReal: { value: 1 }, uSeed: { value: 0 }, uSuper: { value: 0 }, uLandBias: { value: 0 }, uSea: { value: 0 }, uWater: { value: 1 },
      uLava: { value: 0 }, uCrust: { value: 0.5 }, uGlow: { value: 0 }, uChar: { value: 0 }, uIce: { value: 0 }, uVeg: { value: 0 },
      uDesert: { value: 0 }, uLights: { value: 0 }, uCraters: { value: 0 }, uDust: { value: 0 }, uHazeAmt: { value: 0 }, uAtmoAmt: { value: 1 },
      uSunPower: { value: 1 }, uFlashGlow: { value: 0 },
      uSuperDir: { value: new THREE.Vector3(...dir(10, 20)) }, uVegColor: { value: new THREE.Color() }, uRock: { value: new THREE.Color() },
      uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uAtmo: { value: new THREE.Color() },
      uSunDir: { value: this.sunDir }, uSunColor: { value: new THREE.Color() },
      uImpacts: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 1, -1)) },
      uShock: { value: new THREE.Vector4(0, 0, 1, -1) },
    };
    this.planetGroup = new THREE.Group();
    scene.add(this.planetGroup);
    this.planetSpin = new THREE.Group();
    this.planetGroup.add(this.planetSpin);
    this.planetSpin.rotation.z = 23.4 * D2R * 0.4; // a gentle axial tilt for composition
    this.planet = new THREE.Mesh(
      new THREE.SphereGeometry(1, 192, 128),
      new THREE.ShaderMaterial({ vertexShader: S.planetVert, fragmentShader: S.planetFrag, uniforms: this.planetUniforms })
    );
    this.planetSpin.add(this.planet);

    this.cloudUniforms = {
      uTime: { value: 0 }, uClouds: { value: 0.5 }, uSunPower: { value: 1 }, uSeed: { value: 0 },
      uCloudColor: { value: new THREE.Color() }, uSunDir: { value: this.sunDir }, uSunColor: { value: this.planetUniforms.uSunColor.value },
    };
    this.clouds = new THREE.Mesh(
      new THREE.SphereGeometry(1.012, 128, 96),
      new THREE.ShaderMaterial({ vertexShader: S.planetVert, fragmentShader: S.cloudFrag, uniforms: this.cloudUniforms, transparent: true, depthWrite: false })
    );
    this.planetSpin.add(this.clouds);

    this.atmoUniforms = {
      uAtmo: { value: this.planetUniforms.uAtmo.value }, uSunDir: { value: this.sunDir }, uAtmoAmt: { value: 1 }, uSunPower: { value: 1 },
      uCenter: { value: new THREE.Vector3() },
    };
    this.atmo = new THREE.Mesh(
      new THREE.SphereGeometry(1.085, 96, 64),
      new THREE.ShaderMaterial({
        vertexShader: S.atmoVert, fragmentShader: S.atmoFrag, uniforms: this.atmoUniforms,
        side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.planetGroup.add(this.atmo);

    // ── sun
    this.sunUniforms = { uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uIntensity: { value: 1 }, uGiant: { value: 0 } };
    this.sun = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({ vertexShader: S.sunVert, fragmentShader: S.sunFrag, uniforms: this.sunUniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.sun.position.copy(this.sunPos);
    this.sun.renderOrder = -5;
    scene.add(this.sun);

    // ── moon
    this.moonUniforms = { uSunDir: { value: this.sunDir }, uSunColor: { value: this.planetUniforms.uSunColor.value }, uSunPower: { value: 1 }, uGlow: { value: 0 }, uTime: { value: 0 } };
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(0.27, 64, 48), new THREE.ShaderMaterial({ vertexShader: S.planetVert, fragmentShader: S.moonFrag, uniforms: this.moonUniforms }));
    scene.add(this.moon);
    this.moonAngle = 2.2;

    this._makeDisk();
    this._makeSwarm();
    this._makeTheia();
    this._makeMeteors();
    this._makeNebula();
    this._makeAsh();

    // ── post-processing
    const composer = (this.composer = new EffectComposer(renderer));
    composer.setPixelRatio(this.quality);
    composer.setSize(window.innerWidth, window.innerHeight);
    composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.85, 0.6, 0.78);
    composer.addPass(this.bloom);
    composer.addPass(new OutputPass());
    this.finalPass = new ShaderPass(S.finalPass);
    composer.addPass(this.finalPass);

    this._bindInput();
    this.resize();
  }

  _makeStars() {
    const N = 7000;
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), phase = new Float32Array(N);
    const band = new THREE.Vector3(0.35, 0.85, -0.4).normalize();
    const v = new THREE.Vector3();
    const tints = [[0.75, 0.85, 1.0], [1.0, 0.97, 0.94], [0.9, 0.93, 1.0], [1.0, 0.88, 0.72], [0.85, 0.9, 1.0], [1.0, 1.0, 1.0]];
    for (let i = 0; i < N; i++) {
      do { v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1); } while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
      v.normalize();
      if (i < N * 0.45) { // concentrate a share of stars toward the galactic band
        const d = v.dot(band);
        v.addScaledVector(band, -d * 0.85).normalize();
      }
      v.multiplyScalar(3500);
      pos.set([v.x, v.y, v.z], i * 3);
      const t = tints[(Math.random() * tints.length) | 0];
      const b = 0.25 + Math.pow(Math.random(), 4) * 1.4;
      col.set([t[0] * b, t[1] * b, t[2] * b], i * 3);
      size[i] = 0.9 + Math.pow(Math.random(), 6) * 3.2;
      phase[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    this.starUniforms = { uTime: { value: 0 }, uPixelRatio: { value: this.quality }, uStars: { value: 1 } };
    const stars = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: S.starsVert, fragmentShader: S.starsFrag, uniforms: this.starUniforms,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    stars.renderOrder = -9;
    this.skyGroup.add(stars);
  }

  _makeGalaxy() {
    this.galaxyUniforms = { uAmount: { value: 0 }, uTime: { value: 0 } };
    this.galaxy = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: S.sunVert, fragmentShader: S.galaxyFrag, uniforms: this.galaxyUniforms,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.galaxyDir = new THREE.Vector3(...dir(28, 32)).normalize();
    this.galaxy.renderOrder = -8;
    this.skyGroup.add(this.galaxy);
  }

  _makeDisk() {
    const N = 42000;
    const r = new Float32Array(N), a = new Float32Array(N), h = new Float32Array(N), s = new Float32Array(N), c = new Float32Array(N * 3), p = new Float32Array(N * 3);
    const gaps = [[260, 30], [470, 26], [760, 40]];
    for (let i = 0; i < N; i++) {
      let rad;
      for (;;) {
        rad = 70 + Math.pow(Math.random(), 0.75) * 980;
        const inGap = gaps.some(([g, w]) => Math.abs(rad - g) < w * Math.random());
        if (!inGap) break;
      }
      const arm = Math.random() < 0.35 ? Math.sin(Math.log(rad) * 6 + Math.random() * 0.6) * 0.4 : 0;
      r[i] = rad;
      a[i] = Math.random() * Math.PI * 2 + arm;
      h[i] = (Math.random() - 0.5) * (Math.random() < 0.85 ? 10 : 40);
      s[i] = 7000 + Math.pow(Math.random(), 4) * 42000;
      const t = Math.min(1, rad / 900);
      const hot = new THREE.Color().setHSL(0.11 - t * 0.08, 0.85 - t * 0.2, 0.62 - t * 0.32);
      if (Math.random() < 0.12) hot.setHSL(0.6, 0.5, 0.35);
      const b = 0.35 + Math.random() * 0.65;
      c.set([hot.r * b, hot.g * b, hot.b * b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('aRadius', new THREE.BufferAttribute(r, 1));
    geo.setAttribute('aAngle', new THREE.BufferAttribute(a, 1));
    geo.setAttribute('aHeight', new THREE.BufferAttribute(h, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(s, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(c, 3));
    this.diskUniforms = { uTime: { value: 0 }, uPixelRatio: { value: this.quality }, uAmount: { value: 0 }, uSpin: { value: 260 }, uCollapse: { value: 0 }, uScale: { value: 1 } };
    this.disk = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: S.diskVert, fragmentShader: S.pointFrag, uniforms: this.diskUniforms,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.disk.frustumCulled = false;
    this.disk.position.copy(this.sunPos);
    this.disk.rotation.set(0.08, 0, 0.05);
    this.scene.add(this.disk);
    this.diskGasUniforms = { uTime: { value: 0 }, uAmount: { value: 0 } };
    const gas = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.ShaderMaterial({
      vertexShader: S.diskGasVert, fragmentShader: S.diskGasFrag, uniforms: this.diskGasUniforms,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    gas.rotation.x = -Math.PI / 2;
    gas.renderOrder = -4;
    this.disk.add(gas);

    // bipolar jets from the protostar
    const J = 1800, jp = new Float32Array(J * 3), jr = new Float32Array(J), ja = new Float32Array(J), jh = new Float32Array(J), js = new Float32Array(J), jc = new Float32Array(J * 3);
    for (let i = 0; i < J; i++) {
      const up = i % 2 ? 1 : -1;
      jr[i] = 0.0001; ja[i] = 0;
      jh[i] = up * (20 + Math.random() * 520);
      js[i] = 9000 + Math.random() * 16000;
      jc.set([0.5, 0.7, 1.0].map((x) => x * (0.4 + Math.random() * 0.6)), i * 3);
      jp.set([(Math.random() - 0.5) * (8 + Math.abs(jh[i]) * 0.06), 0, (Math.random() - 0.5) * (8 + Math.abs(jh[i]) * 0.06)], i * 3);
    }
    const jgeo = new THREE.BufferGeometry();
    jgeo.setAttribute('position', new THREE.BufferAttribute(jp, 3));
    jgeo.setAttribute('aRadius', new THREE.BufferAttribute(jr, 1));
    jgeo.setAttribute('aAngle', new THREE.BufferAttribute(ja, 1));
    jgeo.setAttribute('aHeight', new THREE.BufferAttribute(jh, 1));
    jgeo.setAttribute('aSize', new THREE.BufferAttribute(js, 1));
    jgeo.setAttribute('aColor', new THREE.BufferAttribute(jc, 3));
    this.jetUniforms = { uTime: { value: 0 }, uPixelRatio: { value: this.quality }, uAmount: { value: 0 }, uSpin: { value: 0 }, uCollapse: { value: 0 }, uScale: { value: 1 } };
    const jetMat = new THREE.ShaderMaterial({
      vertexShader: S.diskVert.replace('vec3 pos = vec3(cos(a) * r', 'vec3 pos = position + vec3(cos(a) * r'),
      fragmentShader: S.pointFrag, uniforms: this.jetUniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.jets = new THREE.Points(jgeo, jetMat);
    this.jets.frustumCulled = false;
    this.disk.add(this.jets);
  }

  _makeSwarm() {
    // dust ring around the growing proto-Earth
    const N = 9000;
    const r = new Float32Array(N), a = new Float32Array(N), h = new Float32Array(N), s = new Float32Array(N), c = new Float32Array(N * 3), p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      r[i] = 1.25 + Math.pow(Math.random(), 1.6) * 7.5;
      a[i] = Math.random() * Math.PI * 2;
      h[i] = (Math.random() - 0.5) * 0.25;
      s[i] = 6 + Math.pow(Math.random(), 4) * 40;
      const col = new THREE.Color().setHSL(0.07 + Math.random() * 0.05, 0.6, 0.35 + Math.random() * 0.3);
      c.set([col.r, col.g, col.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('aRadius', new THREE.BufferAttribute(r, 1));
    geo.setAttribute('aAngle', new THREE.BufferAttribute(a, 1));
    geo.setAttribute('aHeight', new THREE.BufferAttribute(h, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(s, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(c, 3));
    this.swarmUniforms = { uTime: { value: 0 }, uPixelRatio: { value: this.quality }, uAmount: { value: 0 }, uSpin: { value: 1.6 }, uCollapse: { value: 0 }, uScale: { value: 1 } };
    this.swarm = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: S.diskVert, fragmentShader: S.pointFrag, uniforms: this.swarmUniforms,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.swarm.frustumCulled = false;
    this.swarm.rotation.set(0.32, 0, 0.12);
    this.scene.add(this.swarm);

    // planetesimals: rocky chunks spiralling in and striking the young planet
    const rockGeo = new THREE.IcosahedronGeometry(1, 1);
    const pa = rockGeo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(pa, i);
      v.multiplyScalar(0.75 + Math.random() * 0.45);
      pa.setXYZ(i, v.x, v.y, v.z);
    }
    rockGeo.computeVertexNormals();
    this.rockMat = new THREE.MeshStandardMaterial({ color: 0x6b5446, roughness: 0.95, emissive: 0x2a0d04, emissiveIntensity: 1, transparent: true, opacity: 1 });
    this.rocks = new THREE.InstancedMesh(rockGeo, this.rockMat, 46);
    this.rockData = Array.from({ length: 46 }, () => ({
      r0: 1.8 + Math.random() * 5, a0: Math.random() * Math.PI * 2, y: (Math.random() - 0.5) * 0.6,
      rate: 0.03 + Math.random() * 0.06, seed: Math.random(), size: 0.025 + Math.pow(Math.random(), 2) * 0.09, last: 0,
      rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0),
    }));
    this.rocks.frustumCulled = false;
    this.swarm.add(this.rocks);
    this.sunLight = new THREE.DirectionalLight(0xfff1dd, 2.5);
    this.sunLight.position.copy(this.sunDir).multiplyScalar(10);
    this.scene.add(this.sunLight);
    this.scene.add(new THREE.AmbientLight(0x404050, 0.25));
  }

  _makeTheia() {
    this.theiaUniforms = { uSunDir: { value: this.sunDir }, uSunColor: { value: this.planetUniforms.uSunColor.value }, uTime: { value: 0 }, uHeat: { value: 0.2 } };
    this.theia = new THREE.Mesh(new THREE.SphereGeometry(0.52, 64, 48), new THREE.ShaderMaterial({ vertexShader: S.planetVert, fragmentShader: S.theiaFrag, uniforms: this.theiaUniforms }));
    this.theia.visible = false;
    this.scene.add(this.theia);

    const N = 5000;
    const vel = new Float32Array(N * 3), ring = new Float32Array(N), ang = new Float32Array(N), size = new Float32Array(N), col = new Float32Array(N * 3), p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5).normalize().multiplyScalar(0.4 + Math.random());
      vel.set([v.x, v.y, v.z], i * 3);
      ring[i] = 1.6 + Math.pow(Math.random(), 1.5) * 2.6;
      ang[i] = Math.random() * Math.PI * 2;
      size[i] = 5 + Math.pow(Math.random(), 3) * 30;
      const c = new THREE.Color().setHSL(0.04 + Math.random() * 0.06, 0.85, 0.3 + Math.random() * 0.35);
      col.set([c.r, c.g, c.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
    geo.setAttribute('aRing', new THREE.BufferAttribute(ring, 1));
    geo.setAttribute('aAngle', new THREE.BufferAttribute(ang, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    this.debrisUniforms = {
      uTime: { value: 0 }, uPixelRatio: { value: this.quality }, uK: { value: 0 }, uCoalesce: { value: 0 }, uAmount: { value: 0 }, uScale: { value: 1 },
      uOrigin: { value: new THREE.Vector3() }, uMoonPos: { value: new THREE.Vector3() },
    };
    this.debris = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: S.debrisVert, fragmentShader: S.pointFrag, uniforms: this.debrisUniforms,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.debris.frustumCulled = false;
    this.debris.rotation.set(0.25, 0, 0.1);
    this.scene.add(this.debris);

    this.flashUniforms = { uColor: { value: new THREE.Color(1, 0.75, 0.45) }, uIntensity: { value: 0 } };
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: S.sunVert, fragmentShader: S.flashFrag, uniforms: this.flashUniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
    }));
    this.flash.renderOrder = 10;
    this.scene.add(this.flash);
  }

  _makeMeteors() {
    this.meteors = [];
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0, -0.5, 0); // head at the origin, tail along -y
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: S.sunVert, fragmentShader: S.meteorFrag,
        uniforms: { uColor: { value: new THREE.Color(1, 0.55, 0.2) }, uIntensity: { value: 1 } },
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this.meteors.push({ mesh: m, active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), big: false });
    }
    this.meteorAcc = 0;
  }

  _makeNebula() {
    this.nebulaUniforms = { uAmount: { value: 0 }, uTime: { value: 0 } };
    this.nebula = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: S.sunVert, fragmentShader: S.nebulaFrag, uniforms: this.nebulaUniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.nebula.position.copy(this.sunPos);
    this.nebula.scale.setScalar(520);
    this.nebula.renderOrder = -6;
    this.scene.add(this.nebula);
  }

  _makeAsh() {
    const N = 4000;
    const d = new Float32Array(N * 3), seed = new Float32Array(N), size = new Float32Array(N), p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      d.set([v.x, v.y, v.z], i * 3);
      seed[i] = Math.random();
      size[i] = 4 + Math.random() * 18;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('aDir', new THREE.BufferAttribute(d, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    this.ashUniforms = { uTime: { value: 0 }, uPixelRatio: { value: this.quality }, uAmount: { value: 0 }, uScale: { value: 1 }, uAway: { value: this.sunDir.clone().negate() } };
    this.ash = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: S.ashVert, fragmentShader: S.pointFrag, uniforms: this.ashUniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.ash.frustumCulled = false;
    this.scene.add(this.ash);
  }

  _bindInput() {
    const el = this.canvas;
    let dragging = false, lx = 0, ly = 0, moved = 0;
    el.addEventListener('pointerdown', (e) => { dragging = true; moved = 0; lx = e.clientX; ly = e.clientY; el.setPointerCapture(e.pointerId); el.classList.add('is-dragging'); });
    el.addEventListener('pointermove', (e) => {
      this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      if (!dragging) return;
      const dx = e.clientX - lx, dy = e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      this.user.vAzim = -dx * 0.0045;
      this.user.vElev = dy * 0.0035;
      this.user.azim += this.user.vAzim;
      this.user.elev = Math.max(-1.0, Math.min(1.0, this.user.elev + this.user.vElev));
    });
    const end = (e) => {
      if (!dragging) return;
      dragging = false; el.classList.remove('is-dragging');
      if (moved < 6 && this.onClick) this.onClick(e);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.user.zoom = Math.max(0.62, Math.min(1.8, this.user.zoom * Math.exp(e.deltaY * 0.001)));
    }, { passive: false });
    this.dragging = () => dragging;
  }

  resetView(duration = 1.2) {
    gsap.to(this.user, { azim: 0, elev: 0, zoom: 1, vAzim: 0, vElev: 0, duration, ease: 'power3.inOut' });
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 54 : 38;
    // frame the planet a little above centre, clear of the stage card and timeline
    this.camera.setViewOffset(w, h, 0, h * (w / h < 0.8 ? 0.11 : 0.045), w, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.setSize(w, h);
    this.finalPass.uniforms.uRes.value = [w, h];
    this.pointScale = h / 1000;
  }

  setQuality(q) {
    this.quality = q;
    this.renderer.setPixelRatio(q);
    this.composer.setPixelRatio(q);
    for (const u of [this.starUniforms, this.diskUniforms, this.jetUniforms, this.swarmUniforms, this.debrisUniforms, this.ashUniforms]) u.uPixelRatio.value = q;
    this.resize();
  }

  // ── keyframe sampling
  _sample(u) {
    const n = STAGES.length;
    const i = Math.max(0, Math.min(n - 1, Math.floor(u)));
    const j = Math.min(n - 1, i + 1);
    const f = Math.max(0, Math.min(1, u - i));
    const e = f * f * (3 - 2 * f);
    const A = FRAMES[i], B = FRAMES[j], P = this.params;
    for (const k of KEYS) {
      if (COLOR_KEYS.has(k)) P[k].copy(A[k]).lerp(B[k], e);
      else if (k === 'camDist') P[k] = Math.exp(lerp(Math.log(A[k]), Math.log(B[k]), e));
      else if (k === 'moonKm') P[k] = lerp(moonDisplayDist(A[k]), moonDisplayDist(B[k]), e);
      else if (k === 'sunScale') P[k] = Math.exp(lerp(Math.log(A[k]), Math.log(B[k]), e));
      else if (k === 'plates' || k === 'seed') P[k] = lerp(A[k], B[k], f);
      else P[k] = lerp(A[k], B[k], e);
    }
    return P;
  }

  setU(u) { this.u = u; }

  // ── events
  playEvent(name) {
    if (name === 'theia') this._playTheia();
    if (name === 'chicxulub') this._playChicxulub();
  }

  _impactAt(worldDir, big = false) {
    // convert a world direction into planet object space so the scar rotates with the planet
    const inv = new THREE.Quaternion();
    this.planet.getWorldQuaternion(inv).invert();
    const d = worldDir.clone().normalize().applyQuaternion(inv);
    let slot = this.impacts.findIndex((x) => !x);
    if (slot < 0) slot = this.impacts.length < 8 ? this.impacts.length : this.impacts.findIndex((x) => x.age > 0.5);
    const imp = { dir: d, age: 0, life: big ? 9 : 2.6 + Math.random() * 2, u: this.u };
    if (slot >= 0 && slot < 8) this.impacts[slot] = imp;
    const facing = worldDir.clone().normalize().dot(this.camera.position.clone().normalize());
    if (big || facing > 0.15) {
      this._flashAt(worldDir.clone().normalize().multiplyScalar(this.planetGroup.scale.x * 1.01), big ? 2.4 : 0.45, big ? 6 : 1.6, big ? 2.2 : 0.7);
    }
  }

  _flashAt(pos, size, intensity, duration) {
    const f = this.flash;
    f.position.copy(pos);
    gsap.killTweensOf(this.flashUniforms.uIntensity);
    gsap.killTweensOf(f.scale);
    f.scale.setScalar(size * 0.3);
    this.flashUniforms.uIntensity.value = intensity;
    gsap.to(f.scale, { x: size, y: size, z: size, duration: duration * 0.6, ease: 'expo.out' });
    gsap.to(this.flashUniforms.uIntensity, { value: 0, duration, ease: 'power2.out' });
  }

  _playTheia() {
    if (this.events.theia) this.events.theia.kill();
    const th = this.theia, du = this.debrisUniforms;
    const hit = new THREE.Vector3(-0.72, 0.42, 0.55).normalize();
    const start = new THREE.Vector3(-4.6, 2.4, 0.6);
    const contact = hit.clone().multiplyScalar(1.35);
    const st = { k: 0 };
    th.visible = true; th.scale.setScalar(1); th.position.copy(start);
    this.theiaUniforms.uHeat.value = 0.15;
    du.uK.value = 0; du.uCoalesce.value = 0; du.uAmount.value = 0;
    this.moonEvent = 0;
    const tl = gsap.timeline({ onComplete: () => { this.events.theia = null; this.moonEvent = 1; } });
    tl.to(st, {
      k: 1, duration: 3.2, ease: 'power2.in',
      onUpdate: () => {
        const p = start.clone().lerp(contact, st.k);
        p.y += Math.sin(st.k * Math.PI) * 0.35;
        th.position.copy(p);
        this.theiaUniforms.uHeat.value = 0.15 + st.k * st.k * 0.8;
      },
    });
    tl.add(() => {
      th.visible = false;
      this._impactAt(hit, true);
      this.shake = 1;
      this.flashGlow = 1;
      gsap.to(this, { flashGlow: 0, duration: 4, ease: 'power2.out' });
      du.uOrigin.value.copy(hit).multiplyScalar(1.05).applyQuaternion(this.debris.quaternion.clone().invert());
      du.uAmount.value = 1.4;
    });
    tl.to(du.uK, { value: 1, duration: 4.5, ease: 'power2.out' });
    tl.to(du.uAmount, { value: 0.9, duration: 2 }, '<');
    tl.to(du.uCoalesce, { value: 1, duration: 3.5, ease: 'power2.inOut' }, '-=1.2');
    tl.to(this, { moonEvent: 1, duration: 2.6, ease: 'power2.out' }, '<0.6');
    this.moonEvent = 0;
    this.events.theia = tl;
  }

  _playChicxulub() {
    if (this.events.chicxulub) this.events.chicxulub.kill();
    const m = this.meteors[0];
    const cam = this.camera.position.clone().normalize();
    const side = new THREE.Vector3().crossVectors(cam, new THREE.Vector3(0, 1, 0)).normalize();
    const target = cam.clone().multiplyScalar(0.88).addScaledVector(side, -0.32).add(new THREE.Vector3(0, 0.34, 0)).normalize();
    const start = target.clone().multiplyScalar(1.0).addScaledVector(side, 5.5).addScaledVector(new THREE.Vector3(0, 1, 0), 3.2).addScaledVector(cam, 1.5);
    const st = { k: 0 };
    m.active = false; m.big = true; m.mesh.visible = true;
    const tl = gsap.timeline({ onComplete: () => { this.events.chicxulub = null; } });
    tl.to(st, {
      k: 1, duration: 2.4, ease: 'power1.in',
      onUpdate: () => {
        const p = start.clone().lerp(target.clone().multiplyScalar(this.planetGroup.scale.x), st.k);
        const v = target.clone().sub(start).normalize();
        this._orientMeteor(m.mesh, p, v, 0.9 + st.k * 1.2, 0.07);
        m.mesh.material.uniforms.uIntensity.value = 1.5;
      },
    });
    tl.add(() => {
      m.mesh.visible = false; m.big = false;
      this._impactAt(target, true);
      this.shake = 0.8;
      const inv = new THREE.Quaternion();
      this.planet.getWorldQuaternion(inv).invert();
      const d = target.clone().applyQuaternion(inv);
      this.planetUniforms.uShock.value.set(d.x, d.y, d.z, 0);
      gsap.to(this.planetUniforms.uShock.value, { w: 1, duration: 5, ease: 'power2.out', onComplete: () => { this.planetUniforms.uShock.value.w = -1; } });
      this.dustBoost = 0;
      gsap.to(this, { dustBoost: 0.55, duration: 4, ease: 'power2.inOut' });
      gsap.to(this, { dustBoost: 0, duration: 6, delay: 7, ease: 'power2.inOut' });
    });
    this.events.chicxulub = tl;
  }

  _orientMeteor(mesh, pos, vel, len, width) {
    mesh.position.copy(pos);
    // align the quad's +y with the velocity, facing the camera as much as possible
    const y = vel.clone().normalize();
    const toCam = this.camera.position.clone().sub(pos).normalize();
    const x = new THREE.Vector3().crossVectors(y, toCam).normalize();
    const z = new THREE.Vector3().crossVectors(x, y).normalize();
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    mesh.scale.set(width, len, 1);
  }

  _updateMeteors(dt, rate) {
    this.meteorAcc += dt * rate * 3.2;
    const cam = this.camera.position.clone().normalize();
    while (this.meteorAcc > 1) {
      this.meteorAcc -= 1;
      const m = this.meteors.find((x, i) => i > 0 && !x.active);
      if (!m) break;
      // aim at the camera-facing hemisphere so impacts are visible
      const target = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      target.addScaledVector(cam, 1.1).normalize();
      const tangent = new THREE.Vector3().crossVectors(target, new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)).normalize();
      const start = target.clone().multiplyScalar(5 + Math.random() * 3).addScaledVector(tangent, 2 + Math.random() * 3);
      m.pos.copy(start);
      m.target = target;
      m.vel.copy(target).sub(start).normalize().multiplyScalar(3.5 + Math.random() * 3);
      m.active = true;
      m.mesh.visible = true;
    }
    const R = this.planetGroup.scale.x;
    for (let i = 1; i < this.meteors.length; i++) {
      const m = this.meteors[i];
      if (!m.active) continue;
      m.pos.addScaledVector(m.vel, dt);
      this._orientMeteor(m.mesh, m.pos, m.vel, 0.55, 0.035);
      m.mesh.material.uniforms.uIntensity.value = 1;
      if (m.pos.length() <= R * 1.01) {
        m.active = false; m.mesh.visible = false;
        if (R > 0.2) this._impactAt(m.pos.clone().normalize(), false);
      }
    }
  }

  // ── per-frame update
  update(dt) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    const t = this.time;
    const P = this._sample(this.u);
    const u = this.u;

    // planet scale: forms at the birth stage, disintegrates after the red giant
    const ablate = smooth(26.15, 26.85, u);
    const scale = Math.max(0.0001, P.scale * (1 - ablate));
    this.planetGroup.scale.setScalar(scale);
    this.planetGroup.visible = scale > 0.01;
    this.planetSpin.rotation.y += dt * 0.07 * P.spin;
    this.clouds.rotation.y += dt * 0.004;

    // plates
    const mats = inverseMatrices(P.plates);
    for (let i = 0; i < 10; i++) this.plateMats[i].fromArray(mats[i]);

    const U = this.planetUniforms;
    U.uTime.value = t;
    U.uReal.value = P.real; U.uSeed.value = P.seed; U.uSuper.value = P.superc; U.uLandBias.value = P.landBias;
    U.uSea.value = P.sea; U.uWater.value = P.water; U.uLava.value = Math.max(P.lava, ablate); U.uCrust.value = P.crust;
    U.uGlow.value = Math.max(P.glow, ablate); U.uChar.value = P.char; U.uIce.value = P.ice; U.uVeg.value = P.veg; U.uDesert.value = P.desert;
    U.uLights.value = P.lights; U.uCraters.value = P.craters; U.uDust.value = Math.min(1, P.dust + this.dustBoost);
    U.uHazeAmt.value = P.hazeAmt; U.uAtmoAmt.value = P.atmoAmt; U.uSunPower.value = P.sunPower; U.uFlashGlow.value = this.flashGlow;
    U.uVegColor.value.copy(P.vegColor); U.uRock.value.copy(P.rock); U.uDeep.value.copy(P.deep); U.uShallow.value.copy(P.shallow);
    U.uHaze.value.copy(P.haze); U.uAtmo.value.copy(P.atmo); U.uSunColor.value.copy(P.sunColor);
    for (let i = 0; i < 8; i++) {
      const imp = this.impacts[i];
      const v = U.uImpacts.value[i];
      if (imp) { imp.age += dt / imp.life + (Math.abs(this.u - imp.u) > 0.6 ? dt * 2 : 0); if (imp.age >= 1) { this.impacts[i] = null; v.w = -1; } else v.set(imp.dir.x, imp.dir.y, imp.dir.z, imp.age); }
      else v.w = -1;
    }

    const C = this.cloudUniforms;
    C.uTime.value = t; C.uClouds.value = P.clouds; C.uSunPower.value = P.sunPower; C.uSeed.value = P.seed * 0.3; C.uCloudColor.value.copy(P.cloudColor);
    this.clouds.visible = P.clouds > 0.01;
    this.atmoUniforms.uAtmoAmt.value = P.atmoAmt; this.atmoUniforms.uSunPower.value = P.sunPower;
    this.atmo.visible = P.atmoAmt > 0.01;

    // sun
    const giant = smooth(1.5, 40, P.sunScale);
    this.sunUniforms.uColor.value.copy(P.sunColor);
    this.sunUniforms.uTime.value = t;
    this.sunUniforms.uGiant.value = giant;
    this.sunUniforms.uIntensity.value = lerp(1, 0.75, giant) * (P.sunPower > 0 ? 1 : 0) * (0.9 + 0.1 * P.sunPower);
    this.sun.scale.setScalar(SUN_BASE_R * 4 * P.sunScale);
    this.sun.quaternion.copy(this.camera.quaternion);
    this.sunLight.color.copy(P.sunColor);

    // moon
    const moonVis = P.moon * (this.events.theia ? this.moonEvent : 1) * (1 - ablate);
    this.moonAngle += dt * 0.045;
    const md = P.moonKm;
    const mp = new THREE.Vector3(Math.cos(this.moonAngle) * md, Math.sin(this.moonAngle * 1.0) * md * 0.16, Math.sin(this.moonAngle) * md);
    mp.applyEuler(new THREE.Euler(0.22, 0.9, 0));
    this.moon.position.copy(mp);
    this.moon.scale.setScalar(Math.max(0.0001, moonVis));
    this.moon.visible = moonVis > 0.01;
    this.moon.rotation.y = this.moonAngle;
    this.moonUniforms.uSunPower.value = P.sunPower; this.moonUniforms.uGlow.value = Math.max(P.moonGlow, this.events.theia ? 1 : 0); this.moonUniforms.uTime.value = t;
    this.debrisUniforms.uMoonPos.value.copy(mp).applyQuaternion(this.debris.quaternion.clone().invert());
    this.debrisUniforms.uTime.value = t;
    this.theiaUniforms.uTime.value = t;

    // protoplanetary disk, swarm, rocks
    const diskAmt = P.disk;
    this.diskUniforms.uAmount.value = diskAmt * 0.7; this.diskUniforms.uTime.value = t;
    this.diskGasUniforms.uAmount.value = diskAmt; this.diskGasUniforms.uTime.value = t;
    this.diskUniforms.uCollapse.value = 0;
    this.disk.visible = diskAmt > 0.01;
    this.jetUniforms.uAmount.value = diskAmt * 0.8; this.jetUniforms.uTime.value = t;
    const jetPos = this.jets.geometry.attributes.aHeight;
    if (this.disk.visible) { // stream the jets outward
      const arr = jetPos.array;
      for (let i = 0; i < arr.length; i++) { const s = Math.sign(arr[i]); let a = Math.abs(arr[i]) + dt * 90; if (a > 560) a = 20; arr[i] = s * a; }
      jetPos.needsUpdate = true;
    }
    const sw = P.swarm;
    this.swarmUniforms.uAmount.value = sw * 1.1; this.swarmUniforms.uTime.value = t;
    this.swarmUniforms.uCollapse.value = smooth(1.0, 1.9, u) * 0.6;
    this.swarm.visible = sw > 0.01;
    if (this.swarm.visible) this._updateRocks(t, sw);

    // particle size scaling
    for (const un of [this.diskUniforms, this.jetUniforms]) un.uScale.value = this.pointScale * 0.5;
    for (const un of [this.swarmUniforms, this.debrisUniforms, this.ashUniforms]) un.uScale.value = this.pointScale;

    // nebula, galaxy, ash
    this.nebulaUniforms.uAmount.value = P.nebula; this.nebulaUniforms.uTime.value = t;
    this.nebula.visible = P.nebula > 0.01;
    this.nebula.quaternion.copy(this.camera.quaternion);
    this.galaxyUniforms.uAmount.value = P.andromeda; this.galaxyUniforms.uTime.value = t;
    this.galaxy.visible = P.andromeda > 0.01;
    this.ashUniforms.uAmount.value = smooth(25.6, 26.2, u) * (1 - smooth(26.9, 27, u)) * 1.2 + ablate * 0.8 * (1 - smooth(26.7, 27, u));
    this.ashUniforms.uTime.value = t;
    this.ash.visible = this.ashUniforms.uAmount.value > 0.01;

    // stars & sky dim when a bright giant sun fills the sky
    const starAmt = P.stars * (1 - giant * 0.6);
    this.starUniforms.uStars.value = starAmt; this.starUniforms.uTime.value = t; this.skyMat.uniforms.uStars.value = starAmt;

    // meteors
    this._updateMeteors(dt, P.meteors);

    // ── camera
    this.user.azim += this.user.vAzim * 0.9 * (this.dragging() ? 0 : 1);
    this.user.vAzim *= 0.92; this.user.vElev *= 0.9;
    this.pointer.sx += (this.pointer.x - this.pointer.sx) * 0.04;
    this.pointer.sy += (this.pointer.y - this.pointer.sy) * 0.04;
    const target = new THREE.Vector3().lerpVectors(new THREE.Vector3(), this.sunPos, P.camTarget);
    const dist = P.camDist * this.user.zoom;
    const az = (P.camAzim * D2R) + this.user.azim + this.pointer.sx * 0.05;
    const el = Math.max(-1.3, Math.min(1.3, P.camElev * D2R + this.user.elev - this.pointer.sy * 0.035));
    const cp = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(target);
    if (this.shake > 0.001) {
      cp.x += (Math.random() - 0.5) * this.shake * 0.08 * dist * 0.2;
      cp.y += (Math.random() - 0.5) * this.shake * 0.08 * dist * 0.2;
      this.shake *= Math.pow(0.08, dt);
    }
    this.camera.position.copy(cp);
    this.camera.lookAt(target);
    this.camera.near = Math.max(0.02, dist * 0.004);
    this.camera.far = Math.max(9000, dist * 8);
    this.camera.updateProjectionMatrix();

    this.skyGroup.position.copy(this.camera.position);
    this.galaxy.position.copy(this.galaxyDir).multiplyScalar(3000);
    this.galaxy.quaternion.copy(this.camera.quaternion);
    this.galaxy.scale.setScalar(260 + 900 * P.andromeda);

    this.ash.position.set(0, 0, 0);
    this.ash.scale.setScalar(1);

    // post
    this.finalPass.uniforms.uTime.value = t;
    this.finalPass.uniforms.uWarp.value = this.warp;
    this.bloom.strength = 0.8 + giant * 0.25;

    this.composer.render(dt);
    this._adaptQuality(dt);
  }

  _updateRocks(t, amount) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const R = this.planetGroup.scale.x;
    this.rockMat.opacity = Math.min(1, amount * 1.3);
    for (let i = 0; i < this.rockData.length; i++) {
      const d = this.rockData[i];
      const ph = (t * d.rate + d.seed) % 1;
      const r = lerp(d.r0, R * 0.98, Math.pow(ph, 5));
      const a = d.a0 + t * 1.6 * Math.pow(r, -1.5);
      p.set(Math.cos(a) * r, d.y * (1 - Math.pow(ph, 5)), Math.sin(a) * r);
      d.rot.x += 0.01; d.rot.y += 0.013;
      q.setFromEuler(d.rot);
      s.setScalar(d.size * amount);
      m.compose(p, q, s);
      this.rocks.setMatrixAt(i, m);
      if (ph < d.last && amount > 0.5) {
        // wrapped around → it just hit the planet
        const w = p.clone().applyEuler(this.swarm.rotation).normalize();
        this._impactAt(w, false);
      }
      d.last = ph;
    }
    this.rocks.instanceMatrix.needsUpdate = true;
  }

  _adaptQuality(dt) {
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    if (avg > 1 / 38 && this.quality > 0.8) this.setQuality(Math.max(0.75, this.quality - 0.25));
  }
}
