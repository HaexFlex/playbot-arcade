// studio_audio.js — Inselkronik Studio Phase 5: prozedurale Epochen-Soundscape & UI-SFX
// Baut auf Phase 3 auf (rueckwaertskompatibel) und ergaenzt Blockade-, Frontlinien- und Migrations-Stems
// sowie 5 neue SFX (blockadeImposed, blockadeLifted, famineAlert, epochAdvance, bookmarkSaved).
// Reines Vanilla-ES-Modul, 100 % Web Audio API, keine externen Dateien.
// Startet stumm; der AudioContext entsteht erst bei unlock() / setMuted(false).

const SFX_TYPES_P3 = ["click", "selectProvince", "lawEnacted", "diplomacy", "warDeclared", "peaceTreaty", "districtBuilt", "crisisAlert"];
const SFX_TYPES_P5 = ["blockadeImposed", "blockadeLifted", "famineAlert", "epochAdvance", "bookmarkSaved"];
const SFX_TYPES = SFX_TYPES_P3.concat(SFX_TYPES_P5);
const SEASON_NAMES = { spring: 0, summer: 1, autumn: 2, fall: 2, winter: 3, fruehling: 0, sommer: 1, herbst: 2 };
// Pentatonik D (D, E, G, A, B) ueber zwei Oktaven, sparsame Holz-/Streicher-Impulse
const PENTA = [293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99];
const LIMIT_CEIL = 0.8; // harte Obergrenze der Saettigung (< 0.891)

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fin = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);

function seasonIndex(v) {
  if (typeof v === "number" && Number.isFinite(v)) return ((Math.round(v) % 4) + 4) % 4;
  if (typeof v === "string") {
    const k = v.trim().toLowerCase();
    if (k in SEASON_NAMES) return SEASON_NAMES[k];
    const n = parseFloat(k);
    if (Number.isFinite(n)) return ((Math.round(n) % 4) + 4) % 4;
  }
  return 0;
}

// 0..1 fuer Anteile; Werte > 1 werden als Prozent (0..100) gelesen
function unit(v, d) {
  v = fin(v, d);
  if (v > 1) v = v / 100;
  return clamp(v, 0, 1);
}

export class StudioAudio {
  constructor(opts = {}) {
    opts = opts || {};
    this._muted = true;
    this._volume = clamp(fin(opts.volume, 0.5), 0, 1);
    this._master = clamp(fin(opts.master, 0.22), 0, 1);
    this._extCtx = opts.audioContext || null;
    this.ctx = null;
    this._offline = false;
    this._unlocked = false;
    this._disposed = false;
    this._suspendTimer = null;
    this._nodes = null;
    this._voices = 0;
    this._lastSfx = -1e9;
    this._lastByType = {};
    this._lastUpdate = -1e9;
    this._pending = null;
    this._sim = { zoom: 2.35, season: 0, avgTech: 0.1, warCount: 0, tradeVolume: 0.1, unrest: 0.1, crisisCount: 0, far: 0.89, blockadeCount: 0, frontlineCount: 0, supplyStress: 0, migrationVolume: 0 };
    this._sched = null;
    this._schedTime = 0;
    this._step = 0;
    this._seed = 12345;
    this._tension = 0;
    this._era = 0.1;
    this._createdContexts = 0;
  }

  // ---------- Steuerung ----------
  isMuted() { return this._muted; }

  unlock() {
    if (this._disposed) return false;
    const ctx = this._ensureContext();
    if (!ctx) return false;
    if (!this._offline && ctx.state === "suspended" && !this._muted) { try { ctx.resume(); } catch (e) {} }
    return true;
  }

  setMuted(m) {
    if (this._disposed) return this._muted;
    m = !!m;
    if (!m) {
      const ctx = this._ensureContext();
      if (!ctx) { this._muted = true; return true; }
      this._muted = false;
      this._clearSuspend();
      if (!this._offline && ctx.state === "suspended") { try { ctx.resume(); } catch (e) {} }
      this._applyMaster(0.08);
      this._startScheduler();
    } else {
      this._muted = true;
      if (this.ctx) {
        this._applyMaster(0.06);
        if (!this._offline) {
          this._clearSuspend();
          this._suspendTimer = setTimeout(() => {
            this._suspendTimer = null;
            if (this._muted && this.ctx && !this._disposed) {
              this._stopScheduler();
              try { const p = this.ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
            }
          }, 450);
        } else {
          this._stopScheduler();
        }
      }
    }
    return this._muted;
  }

  toggle() { this.setMuted(!this._muted); return this._muted; }

  setVolume(v) {
    if (typeof v !== "number" || !Number.isFinite(v)) return this._volume;
    this._volume = clamp(v, 0, 1);
    if (this.ctx && !this._muted) this._applyMaster(0.05);
    return this._volume;
  }

  getState() {
    return {
      muted: this._muted,
      volume: this._volume,
      master: this._master,
      unlocked: this._unlocked,
      disposed: this._disposed,
      hasContext: !!this.ctx,
      contextState: this.ctx ? this.ctx.state : "none",
      offline: this._offline,
      activeSfx: this._voices,
      sim: { ...this._sim },
    };
  }

  dispose() {
    this._disposed = true;
    this._muted = true;
    this._clearSuspend();
    this._stopScheduler();
    const n = this._nodes;
    if (n) {
      for (const s of n.sources) { try { s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} }
      for (const x of n.all) { try { x.disconnect(); } catch (e) {} }
    }
    if (this.ctx && !this._extCtx && typeof this.ctx.close === "function") {
      try { const p = this.ctx.close(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    }
    this._nodes = null;
    this.ctx = null;
    this._unlocked = false;
    this._voices = 0;
  }

  // ---------- Graph ----------
  _ensureContext() {
    if (this._disposed) return null;
    if (this.ctx) return this.ctx;
    let ctx = this._extCtx;
    if (!ctx) {
      const AC = typeof globalThis !== "undefined" ? (globalThis.AudioContext || globalThis.webkitAudioContext) : null;
      if (!AC) return null;
      try { ctx = new AC(); this._createdContexts++; } catch (e) { return null; }
    }
    this.ctx = ctx;
    this._offline = (typeof globalThis.OfflineAudioContext !== "undefined" && ctx instanceof globalThis.OfflineAudioContext) || typeof ctx.startRendering === "function";
    this._buildGraph();
    this._unlocked = true;
    return ctx;
  }

  _buildGraph() {
    const ctx = this.ctx, all = [], sources = [];
    const mk = (x) => { all.push(x); return x; };
    const bus = mk(ctx.createGain()); bus.gain.value = 1;
    const ambBus = mk(ctx.createGain()); ambBus.gain.value = 0.9;
    const sfxBus = mk(ctx.createGain()); sfxBus.gain.value = 0.9;
    ambBus.connect(bus); sfxBus.connect(bus);

    const lp = mk(ctx.createBiquadFilter()); lp.type = "lowpass"; lp.frequency.value = 4800; lp.Q.value = 0.6;
    const comp = mk(ctx.createDynamicsCompressor());
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.2;
    const shaper = mk(ctx.createWaveShaper());
    const N = 4097, curve = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const x = (i / (N - 1)) * 2 - 1;
      curve[i] = LIMIT_CEIL * Math.tanh(x / LIMIT_CEIL);
    }
    shaper.curve = curve; shaper.oversample = "none";
    const master = mk(ctx.createGain()); master.gain.value = 0;
    bus.connect(lp); lp.connect(comp); comp.connect(shaper); shaper.connect(master); master.connect(ctx.destination);

    // Rausch-Buffer (einmal synthetisiert, 4 s, deterministisch)
    const sr = ctx.sampleRate, len = Math.floor(sr * 4);
    const buf = ctx.createBuffer(2, len, sr);
    let seed = 777;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let b = 0;
      for (let i = 0; i < len; i++) { const w = rnd(); b = 0.985 * b + 0.15 * w; d[i] = 0.55 * w * 0.4 + b * 1.2; }
      // Kreuzblende Anfang/Ende fuer nahtlose Schleife
      const xf = Math.floor(sr * 0.25);
      for (let i = 0; i < xf; i++) { const t = i / xf; d[i] = d[i] * t + d[len - xf + i] * (1 - t); }
    }
    const noise = (filterType, freq, q) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      const f = mk(ctx.createBiquadFilter()); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
      const g = mk(ctx.createGain()); g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(ambBus);
      try { s.start(0); } catch (e) {}
      sources.push(s);
      return { s, f, g };
    };
    // Ozean: tiefes, atmendes Rauschen
    const ocean = noise("lowpass", 420, 0.7);
    // Wind: hoeheres Bandrauschen
    const wind = noise("bandpass", 900, 0.8);
    const lfo = (rate, depth, target, base) => {
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = rate;
      const g = mk(ctx.createGain()); g.gain.value = depth;
      o.connect(g); g.connect(target);
      try { o.start(0); } catch (e) {}
      sources.push(o);
      return o;
    };
    // Atmen des Ozeans ~0.08 Hz, Wind ~0.05 Hz (Modulation auf Gain, Basis wird per setTarget gesetzt)
    lfo(0.08, 0.05, ocean.g.gain);
    lfo(0.05, 0.03, wind.g.gain);
    lfo(0.03, 180, ocean.f.frequency);
    lfo(0.041, 250, wind.f.frequency);

    // Zivilisations-Bett: Bordun D2/A2/D3 (Dreieck, warm gefiltert) + Quint-Streicher D3/A3
    const bedFilter = mk(ctx.createBiquadFilter()); bedFilter.type = "lowpass"; bedFilter.frequency.value = 500; bedFilter.Q.value = 0.5;
    const bedGain = mk(ctx.createGain()); bedGain.gain.value = 0;
    bedFilter.connect(bedGain); bedGain.connect(ambBus);
    const drone = (freq, type, level, detune) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune || 0;
      const g = mk(ctx.createGain()); g.gain.value = level;
      o.connect(g); g.connect(bedFilter);
      try { o.start(0); } catch (e) {}
      sources.push(o);
      return o;
    };
    drone(73.42, "triangle", 0.55, 0);
    drone(110.0, "sine", 0.35, 3);
    drone(146.83, "triangle", 0.22, -3);
    drone(220.0, "sine", 0.12, 4);
    lfo(0.06, 0.02, bedGain.gain);
    // Markt-/Industrie-Puls: leises, tiefpassgefiltertes Saegezahn-Schimmern (A4/E5), per LFO pulsierend
    const pulseFilter = mk(ctx.createBiquadFilter()); pulseFilter.type = "lowpass"; pulseFilter.frequency.value = 1400; pulseFilter.Q.value = 0.8;
    const pulseGain = mk(ctx.createGain()); pulseGain.gain.value = 0;
    pulseFilter.connect(pulseGain); pulseGain.connect(ambBus);
    const p1 = ctx.createOscillator(); p1.type = "sawtooth"; p1.frequency.value = 440;
    const p2 = ctx.createOscillator(); p2.type = "sawtooth"; p2.frequency.value = 659.25; p2.detune.value = 5;
    const pg2 = mk(ctx.createGain()); pg2.gain.value = 0.3;
    p1.connect(pulseFilter); p2.connect(pg2); pg2.connect(pulseFilter);
    const plfo = ctx.createOscillator(); plfo.type = "sine"; plfo.frequency.value = 1.6;
    const plfoG = mk(ctx.createGain()); plfoG.gain.value = 0;
    plfo.connect(plfoG); plfoG.connect(pulseGain.gain);
    for (const o of [p1, p2, plfo]) { try { o.start(0); } catch (e) {} sources.push(o); }
    lfo(0.02, 0.25, plfo.frequency);

    // Spannung: tiefes Grollen (55 Hz + 58.3 Hz Schwebung, leicht verzerrt durch Tiefpass) + Unterton
    const rumbleGain = mk(ctx.createGain()); rumbleGain.gain.value = 0;
    const rumbleF = mk(ctx.createBiquadFilter()); rumbleF.type = "lowpass"; rumbleF.frequency.value = 160; rumbleF.Q.value = 1.2;
    rumbleF.connect(rumbleGain); rumbleGain.connect(ambBus);
    const r1 = ctx.createOscillator(); r1.type = "sawtooth"; r1.frequency.value = 55;
    const r2 = ctx.createOscillator(); r2.type = "sine"; r2.frequency.value = 58.27;
    const r3 = ctx.createOscillator(); r3.type = "sine"; r3.frequency.value = 36.71;
    const rg3 = mk(ctx.createGain()); rg3.gain.value = 0.8;
    r1.connect(rumbleF); r2.connect(rumbleF); r3.connect(rg3); rg3.connect(rumbleF);
    const rlfo = ctx.createOscillator(); rlfo.type = "sine"; rlfo.frequency.value = 0.23;
    const rlfoG = mk(ctx.createGain()); rlfoG.gain.value = 0;
    rlfo.connect(rlfoG); rlfoG.connect(rumbleGain.gain);
    for (const o of [r1, r2, r3, rlfo]) { try { o.start(0); } catch (e) {} sources.push(o); }

    // ---- Phase 5 ----
    // Blockade: Hafen-/Nebelhorn-Unterbett, metallisch-dumpf (Quinte D2/A2 + inharmonischer Teilton, tiefpassgefiltert), langsames An-/Abschwellen
    const hornFilter = mk(ctx.createBiquadFilter()); hornFilter.type = "lowpass"; hornFilter.frequency.value = 320; hornFilter.Q.value = 0.9;
    const hornGain = mk(ctx.createGain()); hornGain.gain.value = 0;
    hornFilter.connect(hornGain); hornGain.connect(ambBus);
    const horn = (freq, type, level, detune) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune || 0;
      const g = mk(ctx.createGain()); g.gain.value = level;
      o.connect(g); g.connect(hornFilter);
      try { o.start(0); } catch (e) {}
      sources.push(o);
    };
    horn(73.42, "sawtooth", 0.35, -4);
    horn(110.0, "triangle", 0.3, 5);
    horn(202.7, "sine", 0.06, 0); // inharmonischer Teilton (~2.76 x D2) fuer metallischen Beiklang
    const hornSwell = ctx.createOscillator(); hornSwell.type = "sine"; hornSwell.frequency.value = 0.09;
    const hornSwellG = mk(ctx.createGain()); hornSwellG.gain.value = 0;
    hornSwell.connect(hornSwellG); hornSwellG.connect(hornGain.gain);
    try { hornSwell.start(0); } catch (e) {} sources.push(hornSwell);

    // Frontlinien / Nachschub: gedaempfte rhythmische Spannung, langsamer Puls (~0.8 Hz) auf tiefem, dumpfem Ton
    const frontFilter = mk(ctx.createBiquadFilter()); frontFilter.type = "lowpass"; frontFilter.frequency.value = 220; frontFilter.Q.value = 0.8;
    const frontGain = mk(ctx.createGain()); frontGain.gain.value = 0;
    frontFilter.connect(frontGain); frontGain.connect(ambBus);
    const fr1 = ctx.createOscillator(); fr1.type = "triangle"; fr1.frequency.value = 61.74; // B1
    const fr2 = ctx.createOscillator(); fr2.type = "sine"; fr2.frequency.value = 92.5; fr2.detune.value = -6; // F#2, kleiner Tritonus-Schatten
    const frg2 = mk(ctx.createGain()); frg2.gain.value = 0.25;
    fr1.connect(frontFilter); fr2.connect(frg2); frg2.connect(frontFilter);
    const frontPulse = ctx.createOscillator(); frontPulse.type = "sine"; frontPulse.frequency.value = 0.8;
    const frontPulseG = mk(ctx.createGain()); frontPulseG.gain.value = 0;
    frontPulse.connect(frontPulseG); frontPulseG.connect(frontGain.gain);
    for (const o of [fr1, fr2, frontPulse]) { try { o.start(0); } catch (e) {} sources.push(o); }

    // Migration: weiches, luftiges Streicher-/Wind-Motiv (Streicher A3/D4/E4 leicht verstimmt + Bandrauschen "Wind")
    const migFilter = mk(ctx.createBiquadFilter()); migFilter.type = "lowpass"; migFilter.frequency.value = 1200; migFilter.Q.value = 0.6;
    const migGain = mk(ctx.createGain()); migGain.gain.value = 0;
    migFilter.connect(migGain); migGain.connect(ambBus);
    const mig = (freq, detune, level) => {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = freq; o.detune.value = detune;
      const g = mk(ctx.createGain()); g.gain.value = level;
      o.connect(g); g.connect(migFilter);
      try { o.start(0); } catch (e) {} sources.push(o);
    };
    mig(220.0, -7, 0.3); mig(293.66, 6, 0.25); mig(329.63, -3, 0.18);
    const migWind = ctx.createBufferSource(); migWind.buffer = buf; migWind.loop = true;
    const migWindF = mk(ctx.createBiquadFilter()); migWindF.type = "bandpass"; migWindF.frequency.value = 1500; migWindF.Q.value = 0.7;
    const migWindG = mk(ctx.createGain()); migWindG.gain.value = 0.5;
    migWind.connect(migWindF); migWindF.connect(migWindG); migWindG.connect(migGain);
    try { migWind.start(0); } catch (e) {} sources.push(migWind);
    lfo(0.045, 0.015, migGain.gain);
    lfo(0.037, 400, migWindF.frequency);

    this._nodes = { all, sources, bus, ambBus, sfxBus, lp, comp, shaper, master, ocean, wind, bedFilter, bedGain, pulseGain, plfoG, rumbleGain, rlfoG,
      hornGain, hornSwellG, frontGain, frontPulse, frontPulseG, migGain };
    this._applyAmbience(true);
  }

  _applyMaster(tc) {
    if (!this._nodes || !this.ctx) return;
    const t = this.ctx.currentTime;
    const target = this._muted ? 0 : this._volume * this._master;
    const g = this._nodes.master.gain;
    try { g.cancelScheduledValues(t); g.setTargetAtTime(target, t, tc); } catch (e) {}
  }

  _clearSuspend() { if (this._suspendTimer) { clearTimeout(this._suspendTimer); this._suspendTimer = null; } }

  // ---------- Ambience ----------
  updateFromSim(s) {
    if (this._disposed) return this.getState().sim;
    s = s && typeof s === "object" ? s : {};
    const p = this._sim;
    const zoom = fin(s.zoom, p.zoom);
    // Studio-Zoom 1.2 (weit) .. 12 (nah); Werte 0..1 werden als normalisierter Zoom gelesen (0 = weit)
    const far = zoom <= 1 ? 1 - clamp(zoom, 0, 1) : 1 - clamp((zoom - 1.2) / (12 - 1.2), 0, 1);
    let tech = fin(s.avgTech, p.avgTech);
    if (tech > 1) tech = tech > 4 ? tech / 24 : tech / 4; // techCount (u8) bzw. Epoche 0..4
    const next = {
      zoom,
      far,
      season: s.season === undefined || s.season === null ? p.season : seasonIndex(s.season),
      avgTech: clamp(tech, 0, 1),
      warCount: clamp(fin(s.warCount, p.warCount), 0, 50),
      tradeVolume: s.tradeVolume === undefined ? p.tradeVolume : (fin(s.tradeVolume, p.tradeVolume) > 1 ? clamp(fin(s.tradeVolume, 0) / 100, 0, 1) : clamp(fin(s.tradeVolume, p.tradeVolume), 0, 1)),
      unrest: s.unrest === undefined ? p.unrest : unit(s.unrest, p.unrest),
      crisisCount: clamp(fin(s.crisisCount, p.crisisCount), 0, 50),
      // Phase 5: optional, fehlend = letzter Wert (Start 0), NaN/falscher Typ = letzter Wert
      blockadeCount: s.blockadeCount === undefined ? p.blockadeCount : clamp(fin(s.blockadeCount, p.blockadeCount), 0, 50),
      frontlineCount: s.frontlineCount === undefined ? p.frontlineCount : clamp(fin(s.frontlineCount, p.frontlineCount), 0, 100),
      supplyStress: s.supplyStress === undefined ? p.supplyStress : unit(s.supplyStress, p.supplyStress),
      migrationVolume: s.migrationVolume === undefined ? p.migrationVolume : unit(s.migrationVolume, p.migrationVolume),
    };
    this._sim = next;
    if (!this.ctx || !this._nodes) return { ...next };
    // intern gedrosselt: hoechstens alle 100 ms Audiozeit anwenden, letzte Werte gewinnen
    const now = this.ctx.currentTime;
    if (now - this._lastUpdate < 0.1 && !this._offline) {
      if (!this._pending) this._pending = setTimeout(() => { this._pending = null; this._lastUpdate = this.ctx ? this.ctx.currentTime : 0; this._applyAmbience(false); }, 100);
      return { ...next };
    }
    this._lastUpdate = now;
    this._applyAmbience(false);
    return { ...next };
  }

  _applyAmbience(initial) {
    const n = this._nodes;
    if (!n || !this.ctx) return;
    const s = this._sim, t = this.ctx.currentTime, tc = initial ? 0.01 : 0.8;
    const set = (param, v, c = tc) => { try { param.setTargetAtTime(v, t, c); } catch (e) {} };
    const winter = s.season === 3 ? 1 : s.season === 2 ? 0.45 : s.season === 0 ? 0.25 : 0.1;
    const sea = 0.10 + 0.16 * s.far + 0.07 * winter;
    const wnd = 0.02 + 0.05 * s.far + 0.09 * winter;
    set(n.ocean.g.gain, sea);
    set(n.wind.g.gain, wnd);
    set(n.wind.f.frequency, 700 + 600 * winter);
    // Zivilisation: fruehe Epochen = warmes, dumpfes Bett; spaeter heller
    const era = s.avgTech;
    this._era = era;
    const civ = (0.07 + 0.05 * (1 - s.far * 0.5)) * (1 - 0.25 * winter);
    set(n.bedGain.gain, civ);
    set(n.bedFilter.frequency, 380 + 900 * era);
    // Markt-/Industrie-Puls bei hoeherem Tech & Handel
    const market = clamp(0.6 * era + 0.4 * s.tradeVolume, 0, 1);
    const pulse = 0.035 * market * market;
    set(n.pulseGain.gain, pulse);
    set(n.plfoG.gain, pulse * 0.8);
    // Spannung
    const war = clamp(s.warCount / 3, 0, 1);
    const cri = clamp(s.crisisCount / 3, 0, 1);
    const unr = clamp((s.unrest - 0.35) / 0.65, 0, 1);
    const ten = clamp(0.55 * war + 0.35 * cri + 0.35 * unr, 0, 1);
    this._tension = ten;
    set(n.rumbleGain.gain, 0.07 * ten);
    set(n.rlfoG.gain, 0.025 * ten);
    // ---- Phase 5 ----
    const blk = clamp(s.blockadeCount / 3, 0, 1);
    const hornLvl = s.blockadeCount > 0 ? 0.04 + 0.05 * blk : 0;
    set(n.hornGain.gain, hornLvl, initial ? 0.01 : 1.2);
    set(n.hornSwellG.gain, hornLvl * 0.6, initial ? 0.01 : 1.2);
    const front = clamp(s.frontlineCount / 6, 0, 1);
    const stress = clamp(0.6 * front + 0.6 * s.supplyStress, 0, 1);
    set(n.frontGain.gain, 0.055 * stress, initial ? 0.01 : 1.0);
    set(n.frontPulseG.gain, 0.035 * stress, initial ? 0.01 : 1.0);
    set(n.frontPulse.frequency, 0.7 + 0.3 * s.supplyStress);
    const migv = s.migrationVolume;
    set(n.migGain.gain, 0.08 * Math.sqrt(migv), initial ? 0.01 : 1.5);
  }

  _rand() { this._seed = (this._seed * 1664525 + 1013904223) >>> 0; return this._seed / 4294967296; }

  _startScheduler() {
    if (this._sched || !this.ctx || this._disposed) return;
    this._schedTime = this.ctx.currentTime + 0.3;
    const tick = () => {
      if (!this.ctx || !this._nodes || this._muted || this._disposed) return;
      const horizon = this.ctx.currentTime + 0.6;
      let guard = 0;
      while (this._schedTime < horizon && guard++ < 64) {
        this._scheduleStep(this._schedTime);
        this._schedTime += 1.5; // ein Schritt = 1.5 s
        this._step++;
      }
    };
    if (this._offline) { // Offline: grosszuegig vorplanen (bis 10 min)
      const end = this.ctx.currentTime + 600;
      let guard = 0;
      while (this._schedTime < end && guard++ < 1000) { this._scheduleStep(this._schedTime); this._schedTime += 1.5; this._step++; }
      return;
    }
    tick();
    this._sched = setInterval(tick, 200);
  }

  _stopScheduler() {
    if (this._sched) { clearInterval(this._sched); this._sched = null; }
    if (this._pending) { clearTimeout(this._pending); this._pending = null; }
  }

  _scheduleStep(t) {
    const n = this._nodes;
    if (!n) return;
    const era = this._era, s = this._sim;
    // Fruehe Epochen: sparsame pentatonische Holz-Impulse (etwa alle 6-9 s)
    const early = 1 - era;
    if (this._rand() < 0.22 * (0.35 + 0.65 * early)) {
      const f = PENTA[Math.floor(this._rand() * PENTA.length)];
      this._pluck(f, t + this._rand() * 0.8, 0.05 + 0.03 * early, 1.6 + this._rand());
    }
    // Handel/Hafen: leiser Glocken-/Uhrwerk-Tick bei hohem Tech & Handel
    const market = clamp(0.6 * era + 0.4 * s.tradeVolume, 0, 1);
    if (market > 0.25 && this._step % 2 === 0 && this._rand() < 0.5 * market) {
      this._tick(t + this._rand() * 0.5, 0.025 * market);
    }
    // Krieg: gedaempftes Trommel-Motiv (tief, zwei Schlaege) etwa alle 3-6 s
    if (this._tension > 0.15 && this._step % 2 === 1 && this._rand() < 0.35 + 0.5 * this._tension) {
      const a = 0.10 * this._tension;
      this._drum(t, a);
      this._drum(t + 0.42, a * 0.6);
    }
    // Migration: gelegentliches weiches Streicher-Motiv (zwei aufsteigende Toene), etwa alle 6-12 s bei viel Migration
    const migv = s.migrationVolume || 0;
    if (migv > 0.05 && this._step % 4 === 2 && this._rand() < 0.4 + 0.5 * migv) {
      const i = Math.floor(this._rand() * 3);
      const a = 0.05 * Math.sqrt(migv);
      this._stringSwell(PENTA[i + 1], t, a);
      this._stringSwell(PENTA[i + 3], t + 1.1, a * 0.8);
    }
  }

  _stringSwell(f, t, peak) {
    const ctx = this.ctx, n = this._nodes;
    const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = 4;
    const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 1400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.7);
    g.gain.linearRampToValueAtTime(0, t + 2.6);
    o.connect(fl); fl.connect(g); g.connect(n.ambBus);
    o.start(t); const end = t + 2.7; o.stop(end);
    o.onended = () => { for (const x of [o, fl, g]) { try { x.disconnect(); } catch (e) {} } };
  }

  _env(g, t, peak, attack, dur) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setTargetAtTime(0, t + attack, dur / 4);
    g.gain.linearRampToValueAtTime(0, t + attack + dur);
  }

  _pluck(f, t, peak, dur) {
    const ctx = this.ctx, n = this._nodes;
    const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.value = f * 2;
    const h = ctx.createGain(); h.gain.value = 0.18;
    const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 1800;
    const g = ctx.createGain();
    this._env(g, t, peak, 0.03, dur);
    o.connect(fl); o2.connect(h); h.connect(fl); fl.connect(g); g.connect(n.ambBus);
    o.start(t); o2.start(t);
    const end = t + dur + 0.05;
    o.stop(end); o2.stop(end);
    o.onended = () => { for (const x of [o, o2, h, fl, g]) { try { x.disconnect(); } catch (e) {} } };
  }

  _tick(t, peak) {
    const ctx = this.ctx, n = this._nodes;
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(2100, t); o.frequency.exponentialRampToValueAtTime(1500, t + 0.05);
    const g = ctx.createGain();
    this._env(g, t, peak, 0.003, 0.12);
    o.connect(g); g.connect(n.ambBus);
    o.start(t); const end = t + 0.15; o.stop(end);
    o.onended = () => { for (const x of [o, g]) { try { x.disconnect(); } catch (e) {} } };
  }

  _drum(t, peak) {
    const ctx = this.ctx, n = this._nodes;
    const o = ctx.createOscillator(); o.type = "sine";
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.25);
    const g = ctx.createGain();
    this._env(g, t, peak, 0.012, 0.7);
    o.connect(g); g.connect(n.ambBus);
    o.start(t); const end = t + 0.8; o.stop(end);
    o.onended = () => { for (const x of [o, g]) { try { x.disconnect(); } catch (e) {} } };
  }

  // ---------- SFX ----------
  playSfx(type) {
    if (this._disposed || this._muted || !this._unlocked || !this.ctx || !this._nodes) return false;
    if (typeof type !== "string" || !SFX_TYPES.includes(type)) return false;
    const now = this.ctx.currentTime;
    // Rate-Limit: global >= 60 ms, pro Typ >= 150 ms; Polyphonie max. 6
    if (now - this._lastSfx < 0.06) return false;
    if (this._lastByType[type] !== undefined && now - this._lastByType[type] < 0.15) return false;
    if (this._voices >= 6) return false;
    this._lastSfx = now;
    this._lastByType[type] = now;
    this._voices++;
    const done = () => { this._voices = Math.max(0, this._voices - 1); };
    try { this["_sfx_" + type](now + 0.005, done); } catch (e) { done(); return false; }
    return true;
  }

  // Hilfsbausteine fuer SFX
  _tone(t, o) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || o.dur));
    let head = osc;
    const parts = [osc];
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.lp; head.connect(f); head = f; parts.push(f); }
    const g = ctx.createGain();
    this._env(g, t, o.peak, o.attack || 0.01, o.dur);
    head.connect(g); g.connect(o.out || this._nodes.sfxBus); parts.push(g);
    osc.start(t);
    return { osc, parts, end: t + (o.attack || 0.01) + o.dur + 0.02 };
  }

  _noiseHit(t, o) {
    const ctx = this.ctx, n = this._nodes;
    const s = ctx.createBufferSource(); s.buffer = n.ocean.s.buffer;
    const f = ctx.createBiquadFilter(); f.type = o.type || "bandpass"; f.frequency.value = o.f; f.Q.value = o.q || 1;
    const g = ctx.createGain();
    this._env(g, t, o.peak, o.attack || 0.005, o.dur);
    s.connect(f); f.connect(g); g.connect(n.sfxBus);
    s.start(t, (t * 0.37) % 3);
    return { osc: s, parts: [s, f, g], end: t + (o.attack || 0.005) + o.dur + 0.02 };
  }

  _finish(voices, done) {
    let end = 0, lead = voices[0].osc;
    for (const v of voices) { end = Math.max(end, v.end); try { v.osc.stop(v.end); } catch (e) {} }
    let fired = false;
    const clean = () => {
      if (fired) return; fired = true;
      for (const v of voices) for (const x of v.parts) { try { x.disconnect(); } catch (e) {} }
      done();
    };
    lead.onended = clean;
  }

  _sfx_click(t, done) {
    this._finish([this._tone(t, { f: 1200, f2: 900, dur: 0.05, peak: 0.10, attack: 0.004 })], done);
  }
  _sfx_selectProvince(t, done) {
    this._finish([
      this._tone(t, { f: 587.33, dur: 0.22, peak: 0.12, attack: 0.012 }),
      this._tone(t, { f: 880.0, dur: 0.18, peak: 0.05, attack: 0.012 }),
    ], done);
  }
  _sfx_lawEnacted(t, done) {
    this._finish([
      this._tone(t, { f: 392.0, dur: 0.5, peak: 0.11, attack: 0.02, type: "triangle", lp: 2200 }),
      this._tone(t + 0.12, { f: 587.33, dur: 0.55, peak: 0.10, attack: 0.02, type: "triangle", lp: 2200 }),
      this._tone(t + 0.24, { f: 783.99, dur: 0.7, peak: 0.08, attack: 0.02, type: "triangle", lp: 2400 }),
    ], done);
  }
  _sfx_diplomacy(t, done) {
    this._finish([
      this._tone(t, { f: 440.0, dur: 0.35, peak: 0.10, attack: 0.03 }),
      this._tone(t + 0.18, { f: 659.25, dur: 0.45, peak: 0.09, attack: 0.03 }),
    ], done);
  }
  _sfx_warDeclared(t, done) {
    this._finish([
      this._tone(t, { f: 110, f2: 55, dur: 0.9, peak: 0.28, attack: 0.015, glide: 0.4 }),
      this._tone(t, { f: 116.54, dur: 0.8, peak: 0.10, attack: 0.02, type: "triangle", lp: 400 }),
      this._noiseHit(t, { f: 300, q: 0.8, dur: 0.25, peak: 0.25, type: "lowpass" }),
    ], done);
  }
  _sfx_peaceTreaty(t, done) {
    this._finish([
      this._tone(t, { f: 659.25, dur: 0.6, peak: 0.09, attack: 0.04 }),
      this._tone(t + 0.2, { f: 587.33, dur: 0.6, peak: 0.09, attack: 0.04 }),
      this._tone(t + 0.4, { f: 440.0, dur: 0.9, peak: 0.10, attack: 0.05 }),
    ], done);
  }
  _sfx_districtBuilt(t, done) {
    this._finish([
      this._noiseHit(t, { f: 1400, q: 2, dur: 0.08, peak: 0.22 }),
      this._noiseHit(t + 0.11, { f: 1100, q: 2, dur: 0.08, peak: 0.18 }),
      this._tone(t + 0.2, { f: 493.88, dur: 0.35, peak: 0.09, attack: 0.015, type: "triangle", lp: 2000 }),
    ], done);
  }
  // ---- Phase 5 ----
  _sfx_blockadeImposed(t, done) {
    // Nebelhorn: tiefer, metallisch-dumpfer Ruf, leicht fallend
    this._finish([
      this._tone(t, { f: 98.0, f2: 92.5, dur: 1.3, peak: 0.16, attack: 0.18, type: "sawtooth", lp: 420, glide: 1.1 }),
      this._tone(t, { f: 146.83, f2: 138.6, dur: 1.25, peak: 0.09, attack: 0.2, type: "triangle", lp: 500, glide: 1.1 }),
      this._tone(t + 0.05, { f: 270.5, dur: 1.0, peak: 0.02, attack: 0.25 }),
    ], done);
  }
  _sfx_blockadeLifted(t, done) {
    // Horn oeffnet sich nach oben, danach heller Quint-Klang
    this._finish([
      this._tone(t, { f: 92.5, f2: 110.0, dur: 0.9, peak: 0.13, attack: 0.15, type: "triangle", lp: 600, glide: 0.8 }),
      this._tone(t + 0.55, { f: 587.33, dur: 0.7, peak: 0.08, attack: 0.04, type: "triangle", lp: 2400 }),
      this._tone(t + 0.7, { f: 880.0, dur: 0.8, peak: 0.05, attack: 0.05 }),
    ], done);
  }
  _sfx_famineAlert(t, done) {
    // hohler, fallender Ruf (kleine Terz abwaerts), trocken
    this._finish([
      this._tone(t, { f: 349.23, dur: 0.45, peak: 0.10, attack: 0.05, type: "triangle", lp: 1200 }),
      this._tone(t + 0.32, { f: 293.66, dur: 0.8, peak: 0.11, attack: 0.05, type: "triangle", lp: 1100 }),
      this._tone(t + 0.32, { f: 146.83, dur: 0.9, peak: 0.06, attack: 0.08 }),
    ], done);
  }
  _sfx_epochAdvance(t, done) {
    // aufsteigender Quint-/Oktav-Bogen mit leisem Glockenschimmer
    this._finish([
      this._tone(t, { f: 293.66, dur: 0.6, peak: 0.10, attack: 0.03, type: "triangle", lp: 2200 }),
      this._tone(t + 0.18, { f: 440.0, dur: 0.6, peak: 0.09, attack: 0.03, type: "triangle", lp: 2400 }),
      this._tone(t + 0.36, { f: 587.33, dur: 0.9, peak: 0.09, attack: 0.03, type: "triangle", lp: 2600 }),
      this._tone(t + 0.54, { f: 1174.66, dur: 1.2, peak: 0.035, attack: 0.02 }),
    ], done);
  }
  _sfx_bookmarkSaved(t, done) {
    // kurzer, leiser Doppel-Tick mit kleinem Glockenton
    this._finish([
      this._tone(t, { f: 1568.0, dur: 0.05, peak: 0.06, attack: 0.003 }),
      this._tone(t + 0.07, { f: 2093.0, dur: 0.18, peak: 0.05, attack: 0.003 }),
    ], done);
  }

  _sfx_crisisAlert(t, done) {
    this._finish([
      this._tone(t, { f: 466.16, dur: 0.35, peak: 0.10, attack: 0.03, type: "triangle", lp: 1600 }),
      this._tone(t + 0.28, { f: 440.0, dur: 0.5, peak: 0.10, attack: 0.03, type: "triangle", lp: 1600 }),
    ], done);
  }
}

StudioAudio.SFX_TYPES = SFX_TYPES.slice();
export { SFX_TYPES, SFX_TYPES_P3, SFX_TYPES_P5 };
export default StudioAudio;
