// Generative ambient soundtrack built entirely with the Web Audio API (no audio files).
// Each era sets a mood: a slowly breathing pad chord plus rumble, wind and surf layers.
import { STAGES } from '../data/stages.js';

const MOODS = {
  nebula: { chord: [55, 82.4, 110, 164.8], rumble: 0.05, wind: 0.22, surf: 0, air: 0.5 },
  birth: { chord: [55, 82.4, 103.8, 164.8], rumble: 0.55, wind: 0.12, surf: 0, air: 0.3 },
  theia: { chord: [51.9, 77.8, 103.8, 155.6], rumble: 0.8, wind: 0.15, surf: 0, air: 0.25 },
  magma: { chord: [51.9, 77.8, 98, 155.6], rumble: 0.9, wind: 0.25, surf: 0, air: 0.2 },
  oceans: { chord: [55, 82.4, 110, 130.8], rumble: 0.25, wind: 0.55, surf: 0.65, air: 0.3 },
  bombardment: { chord: [55, 82.4, 103.8, 155.6], rumble: 0.45, wind: 0.2, surf: 0.3, air: 0.3 },
  life: { chord: [65.4, 98, 130.8, 196], rumble: 0.3, wind: 0, surf: 0.25, air: 0.15 },
  stromatolites: { chord: [65.4, 98, 130.8, 164.8], rumble: 0.05, wind: 0.25, surf: 0.55, air: 0.4 },
  goe: { chord: [73.4, 110, 146.8, 185], rumble: 0.05, wind: 0.45, surf: 0.3, air: 0.5 },
  boring: { chord: [65.4, 98, 130.8, 164.8], rumble: 0.02, wind: 0.2, surf: 0.5, air: 0.45 },
  snowball: { chord: [61.7, 92.5, 123.5, 185], rumble: 0.02, wind: 0.85, surf: 0, air: 0.7 },
  ediacaran: { chord: [73.4, 110, 146.8, 220], rumble: 0.2, wind: 0, surf: 0.25, air: 0.2 },
  cambrian: { chord: [73.4, 110, 138.6, 220], rumble: 0.2, wind: 0, surf: 0.3, air: 0.25 },
  greening: { chord: [65.4, 98, 130.8, 196], rumble: 0.02, wind: 0.35, surf: 0.35, air: 0.55 },
  carboniferous: { chord: [61.7, 92.5, 123.5, 155.6], rumble: 0.05, wind: 0.2, surf: 0.25, air: 0.5 },
  dying: { chord: [55, 77.8, 110, 155.6], rumble: 0.7, wind: 0.45, surf: 0, air: 0.25 },
  dinosaurs: { chord: [73.4, 110, 146.8, 185], rumble: 0.05, wind: 0.3, surf: 0.15, air: 0.6 },
  chicxulub: { chord: [55, 82.4, 103.8, 146.8], rumble: 0.55, wind: 0.45, surf: 0, air: 0.3 },
  mammals: { chord: [65.4, 98, 130.8, 164.8], rumble: 0.02, wind: 0.4, surf: 0, air: 0.65 },
  iceage: { chord: [61.7, 92.5, 123.5, 146.8], rumble: 0.02, wind: 0.75, surf: 0, air: 0.6 },
  today: { chord: [65.4, 98, 130.8, 164.8, 196], rumble: 0.02, wind: 0.15, surf: 0.2, air: 0.7 },
  future50: { chord: [69.3, 103.8, 138.6, 207.7], rumble: 0.02, wind: 0.3, surf: 0.3, air: 0.6 },
  ultima: { chord: [65.4, 92.5, 130.8, 185], rumble: 0.1, wind: 0.6, surf: 0, air: 0.45 },
  lastforests: { chord: [61.7, 87.3, 123.5, 174.6], rumble: 0.05, wind: 0.5, surf: 0, air: 0.4 },
  oceansgone: { chord: [58.3, 87.3, 116.5, 174.6], rumble: 0.1, wind: 0.5, surf: 0, air: 0.35 },
  venus: { chord: [55, 77.8, 110, 164.8], rumble: 0.5, wind: 0.6, surf: 0, air: 0.25 },
  redgiant: { chord: [41.2, 61.7, 82.4, 123.5], rumble: 0.9, wind: 0.3, surf: 0, air: 0.2 },
  stardust: { chord: [55, 82.4, 110, 164.8, 220], rumble: 0, wind: 0.12, surf: 0, air: 0.6 },
};

const PREF_KEY = 'earth-journey-muted';

export class Ambience {
  constructor() {
    this.started = false;
    this.muted = false;
    try { this.muted = localStorage.getItem(PREF_KEY) === '1'; } catch (e) { /* storage unavailable */ }
    this.stageIndex = 0;
  }

  start() {
    if (this.started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    this.started = true;
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);

    // reverb-ish tail: a short feedback delay network
    this.wet = ctx.createGain(); this.wet.gain.value = 0.35;
    const d1 = ctx.createDelay(1), d2 = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter();
    d1.delayTime.value = 0.37; d2.delayTime.value = 0.53; fb.gain.value = 0.42; lp.type = 'lowpass'; lp.frequency.value = 2200;
    this.wet.connect(d1); d1.connect(d2); d2.connect(lp); lp.connect(fb); fb.connect(d1); lp.connect(this.master);

    // pad
    this.padBus = ctx.createBiquadFilter();
    this.padBus.type = 'lowpass'; this.padBus.frequency.value = 900; this.padBus.Q.value = 0.6;
    this.padGain = ctx.createGain(); this.padGain.gain.value = 0.14;
    this.padBus.connect(this.padGain); this.padGain.connect(this.master); this.padGain.connect(this.wet);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05;
    const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 380;
    lfo.connect(lfoAmt).connect(this.padBus.frequency); lfo.start();
    this.voices = [];
    for (let i = 0; i < 5; i++) {
      const g = ctx.createGain(); g.gain.value = 0;
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
      o1.type = 'sine'; o2.type = 'triangle';
      o2.detune.value = 7 + i * 2;
      o1.connect(g); o2.connect(g); g.connect(this.padBus);
      o1.start(); o2.start();
      this.voices.push({ g, o1, o2 });
    }

    // noise layers
    const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < data.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; data[i] = b * 3.5 * 0.6 + w * 0.4; }
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true; noise.start();
    this.noiseBuf = buf;

    const mk = (type, freq, q) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };
    this.rumble = ctx.createGain(); this.rumble.gain.value = 0;
    noise.connect(mk('lowpass', 110, 0.9)).connect(this.rumble).connect(this.master);
    this.wind = ctx.createGain(); this.wind.gain.value = 0;
    const windF = mk('bandpass', 520, 0.8);
    noise.connect(windF).connect(this.wind); this.wind.connect(this.master); this.wind.connect(this.wet);
    const wl = ctx.createOscillator(); wl.frequency.value = 0.09; const wla = ctx.createGain(); wla.gain.value = 260;
    wl.connect(wla).connect(windF.frequency); wl.start();
    this.surf = ctx.createGain(); this.surf.gain.value = 0;
    const surfAmp = ctx.createGain(); surfAmp.gain.value = 0.5;
    noise.connect(mk('lowpass', 750, 0.5)).connect(surfAmp).connect(this.surf).connect(this.master);
    const sl = ctx.createOscillator(); sl.frequency.value = 0.11; const sla = ctx.createGain(); sla.gain.value = 0.45;
    sl.connect(sla).connect(surfAmp.gain); sl.start();
    this.air = ctx.createGain(); this.air.gain.value = 0;
    noise.connect(mk('highpass', 5200, 0.4)).connect(this.air).connect(this.master);

    this.setStage(this.stageIndex, true);
    this.setMuted(this.muted);
  }

  setStage(i, instant) {
    this.stageIndex = i;
    if (!this.started) return;
    const m = MOODS[STAGES[i].id] || MOODS.today;
    const t = this.ctx.currentTime, k = instant ? 0.3 : 2.5;
    this.voices.forEach((v, idx) => {
      const f = m.chord[idx];
      if (f) {
        v.o1.frequency.setTargetAtTime(f, t, k * 0.6);
        v.o2.frequency.setTargetAtTime(f * (idx === 0 ? 2 : 1), t, k * 0.6);
        v.g.gain.setTargetAtTime(idx === 0 ? 0.32 : 0.2, t, k);
      } else v.g.gain.setTargetAtTime(0, t, k);
    });
    this.rumble.gain.setTargetAtTime(m.rumble * 0.55, t, k);
    this.wind.gain.setTargetAtTime(m.wind * 0.22, t, k);
    this.surf.gain.setTargetAtTime(m.surf * 0.5, t, k);
    this.air.gain.setTargetAtTime(m.air * 0.012, t, k);
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem(PREF_KEY, m ? '1' : '0'); } catch (e) { /* ignore */ }
    if (!this.started) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.6);
  }

  setHidden(hidden) {
    if (!this.started) return;
    if (hidden) this.ctx.suspend(); else this.ctx.resume();
  }

  _burst(dur, f0, f1, gain, type = 'bandpass') {
    if (!this.started || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = 1.2;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g); g.connect(this.master); g.connect(this.wet);
    src.start(t, Math.random() * 2); src.stop(t + dur + 0.1);
  }

  whoosh(reverse) { this._burst(1.6, reverse ? 2400 : 300, reverse ? 300 : 2400, 0.5); }

  boom(delay = 0) {
    if (!this.started || this.muted) return;
    setTimeout(() => {
      if (!this.started || this.muted) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 2.5);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 3);
      o.connect(g).connect(this.master); o.start(t); o.stop(t + 3.1);
      this._burst(3.5, 1800, 80, 0.9, 'lowpass');
    }, delay * 1000);
  }
}
