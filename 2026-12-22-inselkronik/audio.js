// Inselkronik Phase 4b - Chronik-Sonifikation. Reines ES-Modul, nur Web Audio, keine Dateien.
// Standardmaessig stumm; AudioContext entsteht erst bei setEnabled(true) / toggle() nach Nutzergeste.
const EVENT_GAP_MS = 250;    // Rate-Limit fuer Chronik-Impulse
const MASTER = 0.6;          // Grundpegel des Ausgangs
// Epochen-Klangbett: Bordun (D2 + A2, Quinte) plus Faerbungs-Teiltoene je Epoche
const EPOCHS = {
  1: { layers: [0.22,  0.0,    0.0,    0.0],    cutoff: 420 },   // Agrarzeit
  2: { layers: [0.18,  0.045,  0.0,    0.0],    cutoff: 900 },   // Metallurgie & Reiche
  3: { layers: [0.17,  0.0,    0.05,   0.0],    cutoff: 1400 },  // Seehandel
  4: { layers: [0.14,  0.0,    0.015,  0.04],   cutoff: 2600 },  // Innovationszeitalter
};
// Faerbung: [Metall (inharmonisch), Luft (Sext/Non), Schimmer (hohe Obertone)]
const COLORS = [
  [440, 440 * 2.76, 440 * 5.4], [369.99, 659.25], [1174.66, 1760, 2349.32], // Metall, Sext/Non, Schimmer
];
// Ideologie-Stimmen 0..3: Markt-Republik, Feudal-Monarchie, Plan-Kollektiv, Freie Kommunen
const VOICES = [
  { f: 293.66, type: 'triangle' },  // D4
  { f: 220.0, type: 'sine' },       // A3
  { f: 246.94, type: 'triangle' },  // H3
  { f: 329.63, type: 'sine' },      // E4
];
const VOICE_MAX = 0.09;
const EVENTS = new Set(['epoch_2', 'epoch_3', 'epoch_4', 'turchin_crisis', 'schism',
  'hegemony', 'hegemony_collapse', 'extinction']);
export class InselAudio {
  constructor() {
    this._enabled = false;
    this._volume = 0.35;
    this._ctx = null;
    this._disposed = false;
    this._playing = true;
    this._epoch = 1;
    this._areas = [0, 0, 0, 0];
    this._happys = [0.5, 0.5, 0.5, 0.5];
    this._sources = [];
    this._lastEvent = -Infinity;
    this._suspendTimer = null;
    this._gen = 0;
  }
  isEnabled() { return this._enabled; }
  async setEnabled(on) {
    if (this._disposed) return false;
    on = !!on;
    try {
      if (on) {
        if (!this._ensure()) return false;
        if (this._ctx.state === 'suspended') await this._ctx.resume();
        if (this._disposed) return false;
        this._gen++;
        if (this._suspendTimer) { clearTimeout(this._suspendTimer); this._suspendTimer = null; }
        this._enabled = true;
        this._applyMaster();
        this._applyState();
      } else {
        this._enabled = false;
        if (this._ctx) {
          this._applyMaster();
          const gen = ++this._gen;
          this._suspendTimer = setTimeout(() => {
            this._suspendTimer = null;
            if (gen === this._gen && !this._enabled && this._ctx && this._ctx.state === 'running') {
              try { this._ctx.suspend(); } catch (_) {}
            }
          }, 500);
        }
      }
    } catch (_) {
      this._enabled = false;
      return false;
    }
    return this._enabled;
  }
  toggle() { return this.setEnabled(!this._enabled); }
  setVolume(v) {
    v = Number(v);
    if (Number.isNaN(v)) return;
    this._volume = Math.min(1, Math.max(0, v));
    this._applyMaster();
  }
  updateState(s = {}) {
    if (!s || typeof s !== 'object') return;
    const e = Math.round(Number(s.epoch));
    if (e >= 1 && e <= 4) this._epoch = e;
    if (Array.isArray(s.areas)) this._areas = [0, 1, 2, 3].map(i => Math.max(0, Number(s.areas[i]) || 0));
    if (Array.isArray(s.happys)) this._happys = [0, 1, 2, 3].map(i => {
      const h = Number(s.happys[i]); return Number.isFinite(h) ? Math.min(1, Math.max(0, h)) : 0.5;
    });
    if (typeof s.playing === 'boolean') this._playing = s.playing;
    this._applyState();
  }
  triggerEvent(type, lineageId) {
    if (this._disposed || !this._enabled || !this._ctx || !this._playing || !EVENTS.has(type)) return false;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (now - this._lastEvent < EVENT_GAP_MS) return false;
    this._lastEvent = now;
    const id = Number.isInteger(lineageId) && lineageId >= 0 && lineageId < 4 ? lineageId : -1;
    const shift = id < 0 ? 1 : [1, 0.8909, 1.1225, 1.1892][id]; // Grundton je Linie leicht verschoben
    try { this._event(type, shift); } catch (_) { return false; }
    return true;
  }
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._enabled = false;
    this._gen++;
    if (this._suspendTimer) { clearTimeout(this._suspendTimer); this._suspendTimer = null; }
    for (const s of this._sources) { try { s.stop(); } catch (_) {} try { s.disconnect(); } catch (_) {} }
    this._sources = [];
    if (this._ctx) {
      try { this._master.disconnect(); } catch (_) {}
      try { const p = this._ctx.close(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
    }
    this._ctx = null;
  }
  _ensure() {
    if (this._ctx) return true;
    const AC = typeof globalThis !== 'undefined' && (globalThis.AudioContext || globalThis.webkitAudioContext);
    if (!AC) return false;
    const ctx = this._ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 4;
    comp.attack.value = 0.01; comp.release.value = 0.25;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 5200; lp.Q.value = 0.5;
    this._master = ctx.createGain();
    this._master.gain.value = 0;
    lp.connect(comp); comp.connect(this._master); this._master.connect(ctx.destination);
    this._bus = lp;
    this._bedGain = ctx.createGain(); this._bedGain.gain.value = 1; this._bedGain.connect(lp);
    this._breath = ctx.createGain(); this._breath.connect(this._bedGain); // Atmen getrennt vom Ausblenden
    this._bedFilter = ctx.createBiquadFilter();
    this._bedFilter.type = 'lowpass'; this._bedFilter.frequency.value = 420; this._bedFilter.Q.value = 0.7;
    this._bedFilter.connect(this._breath);
    const drone = ctx.createGain(); drone.gain.value = 0; drone.connect(this._bedFilter);
    this._drone = drone;
    this._osc(73.42, 'triangle', drone, 0.6, 0);
    this._osc(110.0, 'sine', drone, 0.45, 4);
    this._osc(146.83, 'sine', drone, 0.12, -3);
    this._layers = [drone];
    for (const freqs of COLORS) {
      const g = ctx.createGain(); g.gain.value = 0; g.connect(this._breath);
      for (const f of freqs) this._osc(f, 'sine', g, 1 / freqs.length, 0);
      this._layers.push(g);
    }
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.12;
    lfo.connect(lfoG); lfoG.connect(this._breath.gain); lfo.start(); this._sources.push(lfo);
    this._voices = VOICES.map((v, i) => {
      const g = ctx.createGain(); g.gain.value = 0; g.connect(lp);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200; f.Q.value = 0.8;
      f.connect(g);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { pan.pan.value = [-0.45, -0.15, 0.15, 0.45][i]; g.disconnect(); g.connect(pan); pan.connect(lp); }
      const o = this._osc(v.f, v.type, f, 1, 0);
      this._osc(v.f * 2, 'sine', f, 0.25, 2);
      return { gain: g, filter: f, osc: o };
    });
    this._applyState();
    return true;
  }
  _osc(freq, type, dest, level, detune) {
    const o = this._ctx.createOscillator();
    o.type = type; o.frequency.value = freq; o.detune.value = detune || 0;
    const g = this._ctx.createGain(); g.gain.value = level;
    o.connect(g); g.connect(dest); o.start();
    this._sources.push(o);
    return o;
  }
  _applyMaster() {
    if (!this._ctx) return;
    const t = this._ctx.currentTime;
    const target = this._enabled ? this._volume * MASTER : 0;
    this._master.gain.setTargetAtTime(target, t, this._enabled ? 0.15 : 0.1);
  }
  _applyState() {
    if (!this._ctx) return;
    const t = this._ctx.currentTime;
    const ep = EPOCHS[this._epoch];
    this._layers.forEach((g, i) => g.gain.setTargetAtTime(ep.layers[i], t, 1.2));
    this._bedFilter.frequency.setTargetAtTime(ep.cutoff, t, 1.2);
    this._bedGain.gain.setTargetAtTime(this._playing ? 1 : 0, t, this._playing ? 0.8 : 0.25);
    const sum = this._areas.reduce((a, b) => a + b, 0);
    const norm = sum > 1 ? sum : 1;
    this._voices.forEach((v, i) => {
      const share = this._areas[i] / norm;
      const h = this._happys[i];
      const lvl = this._playing ? VOICE_MAX * Math.pow(share, 0.8) : 0;
      v.gain.gain.setTargetAtTime(lvl, t, this._playing ? 0.9 : 0.25);
      v.filter.frequency.setTargetAtTime(500 + 2200 * h, t, 0.8);       // Unruhe = dumpfer
      v.osc.detune.setTargetAtTime((h - 0.5) * -14, t, 0.8);            // Unruhe = leicht verstimmt
    });
  }
  _tone(f, t0, dur, peak, o = {}) {
    const ctx = this._ctx;
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f * (o.from || 1), t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(f * o.to, t0 + dur);
    if (o.detune) osc.detune.value = o.detune;
    let head = osc;
    if (o.cutoff) {
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.cutoff; fl.Q.value = 0.7;
      osc.connect(fl); head = fl;
    }
    const g = ctx.createGain();
    const atk = o.attack || 0.02;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + atk);
    g.gain.setTargetAtTime(0, t0 + atk, Math.max(0.04, (dur - atk) / 4));
    g.gain.linearRampToValueAtTime(0, t0 + dur);
    head.connect(g); g.connect(this._bus);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
    osc.onended = () => { try { osc.disconnect(); head.disconnect(); g.disconnect(); } catch (_) {} };
  }
  _event(type, k) {
    const t = this._ctx.currentTime + 0.01;
    const T = (f, t0, d, p, o) => this._tone(f * k, t0, d, p, o);
    switch (type) {
      case 'epoch_2': case 'epoch_3': case 'epoch_4': {
        const n = Number(type.slice(-1));
        const chord = n === 2 ? [146.83, 220, 293.66] : n === 3 ? [146.83, 185, 246.94, 329.63]
          : [146.83, 220, 369.99, 440, 587.33];
        chord.forEach((f, i) => T(f, t + i * 0.22, 2.2, 0.09, { type: 'triangle', attack: 0.08, cutoff: 1800 }));
        break;
      }
      case 'turchin_crisis':
        T(70, t, 0.7, 0.22, { from: 1.9, to: 0.8, attack: 0.006 });
        T(140, t, 0.25, 0.06, { type: 'triangle', from: 1.4, to: 0.9, attack: 0.004, cutoff: 500 });
        break;
      case 'schism':
        T(440, t, 1.1, 0.07, { attack: 0.03 });
        T(440, t, 0.35, 0.06, { attack: 0.03, detune: 9 });
        T(466.16, t + 0.3, 1.0, 0.06, { attack: 0.05 });   // springt auf den Halbton
        break;
      case 'hegemony':
        T(146.83, t, 1.6, 0.1, { type: 'sawtooth', attack: 0.18, cutoff: 900 });
        T(195.99, t + 0.05, 1.6, 0.08, { type: 'sawtooth', attack: 0.2, cutoff: 900 }); // Quarte
        break;
      case 'hegemony_collapse':
        T(293.66, t, 1.8, 0.09, { type: 'triangle', to: 0.5, attack: 0.04, cutoff: 1100 });
        T(220, t + 0.25, 1.6, 0.06, { to: 0.5, attack: 0.06 });
        break;
      case 'extinction':
        T(73.42, t, 4.5, 0.08, { attack: 0.15 });
        T(110, t, 3.5, 0.025, { attack: 0.3 });
        break;
    }
  }
}
