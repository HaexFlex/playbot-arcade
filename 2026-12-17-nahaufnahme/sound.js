/* Nahaufnahme-Sound: optionale Klangebene N10 fuer «Wildwechsel Nahaufnahme».
   Reines ES-Modul, nur Web Audio, alles synthetisiert, keine DOM-Abhaengigkeit. Klangwerk, 2026-12-18.
   API: createNahaufnahmeSound(options?) -> { unlock, setMuted, isMuted, setVolume, updateAmbient, trigger, dispose }
   options: { audioContext?: AudioContext|OfflineAudioContext, master?: number, now?: () => ms } */
'use strict';

const CUES = ['stalk', 'sprint', 'catch', 'rest_start', 'birth', 'starve', 'ui_click'];
/* Mindestabstand pro Typ in ms Wanduhrzeit (speed < 8) */
const GAP = { stalk: 1500, sprint: 1000, catch: 1200, rest_start: 1500, birth: 1000, starve: 2500, ui_click: 80 };
/* grobe Dauer eines Einzelklangs in s, fuer die Polyphonie-Zaehlung */
const DUR = { stalk: 1.6, sprint: 0.7, catch: 1.3, rest_start: 1.9, birth: 1.0, starve: 1.6, ui_click: 0.12 };
const PHASES = { day: 1, dusk: 0.5, night: 0, dawn: 0.5 };

const num = (v) => typeof v === 'number' && isFinite(v);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createNahaufnahmeSound(options) {
  const opt = options && typeof options === 'object' ? options : {};
  const G = typeof globalThis !== 'undefined' ? globalThis : {};
  const wall = typeof opt.now === 'function' ? opt.now
    : () => { try { if (G.performance && typeof G.performance.now === 'function') return G.performance.now(); } catch (e) {} return Date.now(); };
  const MASTER = num(opt.master) && opt.master >= 0 ? opt.master : 0.15;

  let ctx = null, ownCtx = false, offline = false, built = false, disposed = false;
  let muted = true, volume = 0.7, suspendTimer = 0;
  let masterG, gateG, cueBus, ambBus, ambLp, noiseBuf, analyserTap = null;
  let windG, windLp, leafG, padG, padLp, tensG, tensLp;
  const sources = [];
  const st = { daylight: 1, phase: 'day', hunting: 0, resting: 0, eating: 0, predators: 0, prey: 0, speed: 4,
    paused: false, replaying: false, hidden: false, tick: null };
  let lastApply = -1e9, applyTimer = 0;
  let lastTick = null, lastTickWall = 0, scrubUntil = -1e9;
  const lastCue = {}, recent = [], ends = [];
  const nextBird = { t: 0 }, nextCricket = { t: 0 };

  const now = () => ctx.currentTime;
  const silent = () => st.paused || st.hidden;

  /* ---------- Aufbau ---------- */
  function makeNoise() {
    const n = Math.floor(ctx.sampleRate * 3), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let s = 0;
    for (let i = 0; i < n; i++) { s = s * 0.96 + (Math.random() * 2 - 1) * 0.04; d[i] = s * 5; } /* braeunlich, weich */
    /* Schleifennaht glaetten */
    const k = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < k; i++) { const a = i / k; d[i] = d[i] * a + d[n - k + i] * (1 - a); }
    return b;
  }
  function makeIR() {
    const len = Math.floor(ctx.sampleRate * 1.8), b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let s = 0;
      for (let i = 0; i < len; i++) { s = s * 0.7 + (Math.random() * 2 - 1) * 0.3; d[i] = s * Math.pow(1 - i / len, 3); }
    }
    return b;
  }
  function noise(loop) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = !!loop; return s; }
  function filt(type, f, q) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  function gain(v) { const g = ctx.createGain(); g.gain.value = v; return g; }
  function lfo(rate, depth, param) { const o = ctx.createOscillator(); o.frequency.value = rate; const g = gain(depth); o.connect(g); g.connect(param); o.start(); sources.push(o); return o; }
  function keep(s) { sources.push(s); s.start(0, Math.random() * 2); return s; }

  function build() {
    const topLp = filt('lowpass', 4000, 0.5);             /* keine scharfen Hoehen */
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 24; comp.ratio.value = 8; comp.attack.value = 0.01; comp.release.value = 0.3;
    const lim = ctx.createDynamicsCompressor();             /* Limiter */
    lim.threshold.value = -8; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.1;
    const ceil = filt('lowpass', 6000, 0.5);               /* faengt Kompressor-Kanten ab */
    gateG = gain(1); masterG = gain(0);
    topLp.connect(comp); comp.connect(lim); lim.connect(ceil); ceil.connect(gateG); gateG.connect(masterG); masterG.connect(ctx.destination);

    const dry = gain(1); dry.connect(topLp);
    const conv = ctx.createConvolver(); conv.buffer = makeIR();
    const wet = gain(0.3); wet.connect(conv); conv.connect(topLp);
    const send = (n) => { n.connect(dry); n.connect(wet); };
    noiseBuf = makeNoise();

    cueBus = gain(1); send(cueBus);
    ambBus = gain(1);
    ambLp = filt('lowpass', 4000, 0.4); ambBus.connect(ambLp); send(ambLp);

    /* Wind: gefiltertes Rauschen, langsam atmend */
    const wn = noise(true);
    windLp = filt('lowpass', 700, 0.5);
    windG = gain(0); wn.connect(windLp); windLp.connect(windG); windG.connect(ambBus); keep(wn);
    lfo(0.06, 0.02, windG.gain);
    lfo(0.043, 160, windLp.frequency);

    /* Blaetterrascheln: sehr leise, etwas hoeher, unregelmaessig */
    const ln = noise(true);
    const leafBp = filt('bandpass', 1700, 0.6);
    leafG = gain(0); ln.connect(leafBp); leafBp.connect(leafG); leafG.connect(ambBus); keep(ln);
    lfo(0.11, 0.006, leafG.gain);

    /* Nacht-Pad: warme Quinte, leise */
    padG = gain(0); padLp = filt('lowpass', 420, 0.4); padG.connect(padLp); padLp.connect(ambBus);
    [[110, 0.5, 0], [110.6, 0.3, -4], [164.81, 0.28, 3], [220.4, 0.1, 5]].forEach(([f, a, det]) => {
      const o = ctx.createOscillator(); o.type = f > 200 ? 'sine' : 'triangle'; o.frequency.value = f; o.detune.value = det;
      const g = gain(a); o.connect(g); g.connect(padG); o.start(); sources.push(o);
    });
    lfo(0.037, 0.02, padG.gain);

    /* Jagd-Spannung: tiefer Ton mit sehr langsamer Schwebung (kein Beat) */
    tensG = gain(0); tensLp = filt('lowpass', 260, 0.5); tensG.connect(tensLp); tensLp.connect(ambBus);
    [[73.42, 0.6], [77.78, 0.4], [110, 0.15]].forEach(([f, a]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = gain(a); o.connect(g); g.connect(tensG); o.start(); sources.push(o);
    });
    lfo(0.09, 0.02, tensG.gain);

    nextBird.t = now() + 1.5 + Math.random() * 3;
    nextCricket.t = now() + 2 + Math.random() * 3;
    built = true;
    applyAmbient(true);
    applyGate(true);
    applyMaster(true);
  }

  /* ---------- Huellkurven ---------- */
  function env(g, t, peak, attack, dur, hold) {
    const p = Math.max(peak, 0.0002), a = Math.max(attack, 0.004);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(p, t + a);
    if (hold) g.gain.setValueAtTime(p, t + a + hold);
    const end = t + dur;
    g.gain.exponentialRampToValueAtTime(0.0002, Math.max(end - 0.01, t + a + (hold || 0) + 0.005));
    g.gain.linearRampToValueAtTime(0, end);
  }
  function cleanup(src, nodes) {
    src.onended = () => { try { src.disconnect(); nodes.forEach((n) => n.disconnect()); } catch (e) {} };
  }
  /* Ton: Sinus/Dreieck mit Tiefpass */
  function tone(t, f, dur, vel, o) {
    o = o || {};
    const os = ctx.createOscillator(); os.type = o.type || 'sine'; os.frequency.setValueAtTime(f, t);
    if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t + dur * (o.toAt || 0.9));
    const g = gain(0), lp = filt('lowpass', o.lp || 1800, 0.4);
    env(g, t, vel, o.attack || 0.03, dur, o.hold);
    os.connect(g); g.connect(lp); lp.connect(o.bus || cueBus);
    os.start(t); os.stop(t + dur + 0.05);
    cleanup(os, [g, lp]);
  }
  /* Hauch: gefiltertes Rauschen, optional mit wandernder Filterfrequenz */
  function breath(t, dur, fc, vel, o) {
    o = o || {};
    const n = noise(true);
    const bp = o.hp ? filt('highpass', fc, 0.5) : filt('bandpass', fc, o.q || 0.8);
    if (o.to) bp.frequency.exponentialRampToValueAtTime(o.to, t + dur * 0.8);
    const lp = filt('lowpass', o.lp || 3000, 0.4);
    const g = gain(0);
    env(g, t, vel, o.attack != null ? o.attack : dur * 0.4, dur, o.hold);
    n.connect(bp); bp.connect(lp); lp.connect(g); g.connect(o.bus || cueBus);
    n.start(t, Math.random() * 2.5); n.stop(t + dur + 0.05);
    cleanup(n, [bp, lp, g]);
  }

  /* ---------- Einzelklaenge ---------- */
  const SOUNDS = {
    stalk(t, v) { /* tiefes, leises Anschwellen + Rascheln */
      breath(t, 1.5, 260, 0.16 * v, { attack: 0.7, q: 1.1 });
      tone(t, 98, 1.5, 0.07 * v, { attack: 0.75, lp: 300 });
    },
    sprint(t, v) { /* weicher Windstoss, leicht ansteigend */
      breath(t, 0.6, 380, 0.2 * v, { to: 1100, attack: 0.22, q: 0.7, lp: 2400 });
    },
    catch(t, v) { /* gedaempfter tiefer Aufschlag + kurzes Ausatmen */
      tone(t, 120, 0.45, 0.26 * v, { to: 62, attack: 0.008, lp: 260 });
      breath(t + 0.08, 1.1, 900, 0.08 * v, { to: 400, attack: 0.12, q: 0.6, lp: 1800 });
    },
    rest_start(t, v) { /* warmes, absteigendes Ausklingen */
      tone(t, 196, 1.8, 0.1 * v, { to: 146.83, attack: 0.25, lp: 700, type: 'triangle' });
      tone(t + 0.05, 293.66, 1.5, 0.035 * v, { to: 220, attack: 0.3, lp: 900 });
    },
    birth(t, v, d) { /* sanfter, kurzer Oberton; Beute leiser */
      const k = d && d.kind === 0 ? 0.55 : 1;
      tone(t, 1174.66, 0.9, 0.05 * v * k, { attack: 0.025, lp: 2600 });
      tone(t, 587.33, 0.7, 0.03 * v * k, { attack: 0.03, lp: 2000 });
    },
    starve(t, v) { /* leiser, fallender Ton */
      tone(t, 220, 1.5, 0.07 * v, { to: 164.81, attack: 0.2, lp: 650, type: 'triangle' });
    },
    ui_click(t, v) { /* kaum hoerbares, weiches Tippen */
      breath(t, 0.07, 1200, 0.05 * v, { attack: 0.006, q: 1.2, lp: 2200 });
    },
  };

  /* ---------- Vogel-/Grillen-Andeutungen (Teil der Umgebung) ---------- */
  function bird(t, dl) {
    const f = 2100 + Math.random() * 900, n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const tt = t + i * (0.13 + Math.random() * 0.08);
      tone(tt, f * (0.95 + Math.random() * 0.1), 0.11, 0.018 * dl, { to: f * 1.25, toAt: 0.5, attack: 0.025, lp: 3400, bus: ambBus });
    }
  }
  function cricket(t, ngt) {
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) breath(t + i * 0.055, 0.035, 3300, 0.012 * ngt, { attack: 0.008, q: 4, lp: 3800, bus: ambBus });
  }
  function scheduleLife(t) {
    const dl = st.daylight, ngt = 1 - dl;
    if (t >= nextBird.t) {
      if (dl > 0.35 && !silent()) bird(t + 0.02, dl);
      nextBird.t = t + 3.5 + Math.random() * 6;
    } else if (nextBird.t > t + 12) nextBird.t = t + 4;
    if (t >= nextCricket.t) {
      if (ngt > 0.5 && !silent()) cricket(t + 0.02, ngt);
      nextCricket.t = t + 2.5 + Math.random() * 4;
    } else if (nextCricket.t > t + 8) nextCricket.t = t + 3;
  }

  /* ---------- Zustand anwenden ---------- */
  function tgt(p, v, t, tc) { if (isFinite(v)) p.setTargetAtTime(v, t, tc); }
  function applyAmbient(force) {
    if (!built || disposed) return;
    const w = wall();
    if (!force && !offline && w - lastApply < 100) {
      if (!applyTimer) applyTimer = setTimeout(() => { applyTimer = 0; try { applyAmbient(true); } catch (e) {} }, 110);
      return;
    }
    lastApply = w;
    const t = now(), dl = st.daylight, ngt = 1 - dl;
    const hunt = clamp(st.hunting / 4, 0, 1), rest = st.hunting === 0 ? clamp(st.resting / 4, 0, 1) : 0;
    const calm = 1 - 0.35 * hunt;
    tgt(windG.gain, (0.05 + 0.07 * dl) * calm * (1 - 0.15 * rest), t, 1.6);
    tgt(windLp.frequency, 320 + 520 * dl - 80 * hunt, t, 1.8);
    tgt(leafG.gain, 0.018 * dl * calm, t, 1.6);
    tgt(padG.gain, (0.015 + 0.075 * Math.pow(ngt, 1.3)) * (1 + 0.3 * rest), t, 2.2);
    tgt(padLp.frequency, 380 + 80 * rest, t, 2.2);
    tgt(tensG.gain, 0.07 * hunt, t, 1.2);
    tgt(ambLp.frequency, st.replaying ? 1100 : 4000, t, 0.8);
    tgt(ambBus.gain, st.replaying ? 0.7 : 1, t, 0.8);
    scheduleLife(t);
  }
  function applyGate(immediate) {
    if (!built || disposed) return;
    const t = now(), s = silent();
    gateG.gain.cancelScheduledValues(t); gateG.gain.setTargetAtTime(s ? 0 : 1, t, immediate ? 0.01 : s ? 0.09 : 0.25);
  }
  function masterTarget() { return muted ? 0 : MASTER * volume; }
  function applyMaster(immediate) {
    if (!built || disposed) return;
    const t = now();
    masterG.gain.cancelScheduledValues(t);
    masterG.gain.setTargetAtTime(masterTarget(), t, immediate ? 0.01 : muted ? 0.12 : 0.3);
  }
  function resume() {
    if (offline || !ctx || typeof ctx.resume !== 'function') return;
    try { if (ctx.state === 'suspended') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } } catch (e) {}
  }

  function readState(s) {
    if (!s || typeof s !== 'object') return false;
    if (num(s.daylight)) st.daylight = clamp(s.daylight, 0, 1);
    else if (typeof s.phase === 'string' && s.phase in PHASES && !('daylight' in s)) st.daylight = PHASES[s.phase];
    if (typeof s.phase === 'string' && s.phase in PHASES) st.phase = s.phase;
    ['hunting', 'resting', 'eating', 'predators', 'prey'].forEach((k) => { if (num(s[k])) st[k] = Math.max(0, s[k]); });
    if (num(s.speed)) st.speed = Math.max(1, s.speed);
    ['paused', 'replaying', 'hidden'].forEach((k) => { if (typeof s[k] === 'boolean') st[k] = s[k]; });
    if (num(s.tick)) {
      const w = wall();
      if (lastTick !== null) {
        const dt = s.tick - lastTick, el = Math.max(0, (w - lastTickWall) / 1000);
        const expected = el * 60 * st.speed; /* 600 Ticks = 10 s bei 1x */
        if (dt < 0 || dt > expected * 2.5 + 150) scrubUntil = w + 600;
      }
      lastTick = s.tick; lastTickWall = w; st.tick = s.tick;
    }
    return true;
  }

  /* ---------- API ---------- */
  const api = {
    unlock() {
      if (disposed) return false;
      try {
        if (!ctx) {
          if (opt.audioContext) { ctx = opt.audioContext; ownCtx = false; }
          else {
            const AC = G.AudioContext || G.webkitAudioContext;
            if (!AC) return false;
            ctx = new AC(); ownCtx = true;
          }
          offline = typeof ctx.startRendering === 'function';
        }
        if (!built) build();
        if (muted && !offline) { /* stumm bleiben, nach kurzer Zeit schlafen legen */ clearTimeout(suspendTimer); suspendTimer = setTimeout(() => { try { if (muted && !disposed && ctx && ctx.state === 'running') ctx.suspend(); } catch (e) {} }, 700); }
        else resume();
        return true;
      } catch (e) { return false; }
    },
    setMuted(m) {
      if (disposed) return;
      try {
        muted = !!m;
        if (!built) return;
        clearTimeout(suspendTimer);
        if (!muted) resume();
        applyMaster(false);
        if (muted && !offline && typeof ctx.suspend === 'function') {
          suspendTimer = setTimeout(() => { try { if (muted && !disposed && ctx && ctx.state === 'running') ctx.suspend(); } catch (e) {} }, 700);
        }
      } catch (e) {}
    },
    isMuted() { return muted; },
    setVolume(v) {
      if (disposed || !num(v)) return;
      try { volume = clamp(v, 0, 1); applyMaster(false); } catch (e) {}
    },
    updateAmbient(s) {
      if (disposed) return;
      try {
        const wasSilent = silent();
        if (!readState(s)) return;
        if (!built) return;
        if (silent() !== wasSilent) applyGate(false);
        applyAmbient(false);
      } catch (e) {}
    },
    trigger(type, detail) {
      if (disposed || !built || muted || silent()) return false;
      try {
        if (typeof type !== 'string' || CUES.indexOf(type) < 0) return false;
        const d = detail && typeof detail === 'object' ? detail : null;
        if (st.replaying && type !== 'ui_click' && !(d && d.replay === false)) return false;
        if (!offline && ctx.state && ctx.state !== 'running' && ctx.state !== 'suspended') return false;
        if (!offline && ctx.state === "suspended") resume();
        const w = wall();
        if (w < scrubUntil && type !== 'ui_click') return false;
        const spd = d && num(d.speed) ? Math.max(1, d.speed) : st.speed;
        const fast = spd >= 8 ? Math.min(2.5, 1 + Math.log2(spd / 4) * 0.5) : 1;
        if (lastCue[type] != null && w - lastCue[type] < GAP[type] * fast) return false;
        while (recent.length && w - recent[0] > 1000) recent.shift();
        if (type !== 'ui_click' && recent.length >= 3) return false;
        const t = now() + 0.015;
        while (ends.length && ends[0] <= t) ends.shift();
        if (ends.length >= 6) return false;
        let v = spd >= 8 ? 0.75 : 1;
        if (st.replaying) v *= 0.7;
        SOUNDS[type](t, v, d);
        lastCue[type] = w; ends.push(t + DUR[type]);
        if (type !== 'ui_click') recent.push(w);
        return true;
      } catch (e) { return false; }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearTimeout(suspendTimer); clearTimeout(applyTimer);
      if (!built) { ctx = null; return; }
      try {
        const t = now();
        masterG.gain.cancelScheduledValues(t); masterG.gain.setTargetAtTime(0, t, 0.05);
        setTimeout(() => {
          sources.forEach((s) => { try { s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} });
          try { masterG.disconnect(); } catch (e) {}
          if (ownCtx && ctx && typeof ctx.close === 'function') { try { const p = ctx.close(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
        }, offline ? 0 : 350);
      } catch (e) {}
    },
  };
  return api;
}
