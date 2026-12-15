/* WildSound - optionale Klangebene fuer den Wildwechsel-Naturfilm.
   Nur Web Audio, synthetisiert, keine Dateien. Klangwerk, 2026-12-15.
   Playbot-Kopie v1.0 (2026-12-15): supported-Flag, sauberer init-Abbruch, suspend()-Promise abgefangen, Pause im Hintergrund-Tab.
   API: WildSound.init() | setMuted(bool) | onDay(dayState) | onEvent(event) | isMuted() | isReady()
   dayState: {day, density 0..1 (Beute gesamt / Maximum), predShare 0..1, season 0..1 (0=Fruehling, Jahr=360 Tage), cross (Ueberquerungen an diesem Tag)}
   event: Filmdaten-Ereignis {k:Typ, s:Schwere 1-3, r:Region 1-3|4(Pass/Furt)|null, pk:'x'|'r'} */
(function (root) {
  'use strict';
  var AC = root.AudioContext || root.webkitAudioContext;
  var MASTER = 0.15;
  var ctx = null, muted = true, ready = false;
  var out, padBus, padLp, windG, windBp, predG, dry, wet, noiseBuf, voices = [];
  var lastDay = null, lastDayWall = 0, rate = 0, scrubUntil = 0;
  var pending = null, applyTimer = 0, lastApply = 0;
  var evTimes = [], evLast = {}, lastCross = 0;
  var SEASONS = [ /* [Grundton, Quinte, Farbton, Spitze] in Hz */
    [146.83, 220.00, 369.99, 329.63],  /* Fruehling: D, offen, hell */
    [196.00, 293.66, 246.94, 440.00],  /* Sommer: G add9-Farbe */
    [110.00, 164.81, 261.63, 392.00],  /* Herbst: Am7 */
    [82.41, 123.47, 164.81, 246.94]    /* Winter: hohle Quinte */
  ];
  var PENT = [0, 2, 4, 7, 9, 12, 14, 16];
  function now() { return ctx.currentTime; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function pent(i) { return 293.66 * Math.pow(2, PENT[clamp(i, 0, PENT.length - 1)] / 12); }
  function wall() { return (root.performance && performance.now()) || Date.now(); }

  function makeNoise() {
    var n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), s = 0;
    for (var i = 0; i < n; i++) { s = s * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = s * 6; } /* weiches, braunliches Rauschen */
    return b;
  }
  function makeIR() {
    var len = Math.floor(ctx.sampleRate * 2.2), b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = b.getChannelData(c), s = 0;
      for (var i = 0; i < len; i++) { s = s * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = s * Math.pow(1 - i / len, 3.2); }
    }
    return b;
  }

  function build() {
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 24; comp.ratio.value = 8; comp.attack.value = 0.01; comp.release.value = 0.3;
    var topLp = ctx.createBiquadFilter(); topLp.type = 'lowpass'; topLp.frequency.value = 4500; topLp.Q.value = 0.5;
    out = ctx.createGain(); out.gain.value = 0;
    topLp.connect(comp); comp.connect(out); out.connect(ctx.destination);
    var lim = ctx.createDynamicsCompressor(); /* zweite Stufe als Limiter */
    lim.threshold.value = -6; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.1;
    comp.disconnect(); comp.connect(lim); lim.connect(out);
    dry = ctx.createGain(); dry.gain.value = 1; dry.connect(topLp);
    var conv = ctx.createConvolver(); conv.buffer = makeIR();
    wet = ctx.createGain(); wet.gain.value = 0.35; wet.connect(conv); conv.connect(topLp);
    noiseBuf = makeNoise();
    /* Pad */
    padBus = ctx.createGain(); padBus.gain.value = 0;
    padLp = ctx.createBiquadFilter(); padLp.type = 'lowpass'; padLp.frequency.value = 400; padLp.Q.value = 0.4;
    padBus.connect(padLp); padLp.connect(dry); padLp.connect(wet);
    var s0 = SEASONS[0];
    for (var i = 0; i < 4; i++) {
      var g = ctx.createGain(); g.gain.value = 0; g.connect(padBus);
      var oa = ctx.createOscillator(); oa.type = 'sine'; oa.frequency.value = s0[i];
      var ob = ctx.createOscillator(); ob.type = 'triangle'; ob.frequency.value = s0[i]; ob.detune.value = 5 + i * 2;
      var gb = ctx.createGain(); gb.gain.value = 0.35;
      oa.connect(g); ob.connect(gb); gb.connect(g); oa.start(); ob.start();
      voices.push({ g: g, a: oa, b: ob });
    }
    var lfo = ctx.createOscillator(); lfo.frequency.value = 0.045; var lg = ctx.createGain(); lg.gain.value = 90;
    lfo.connect(lg); lg.connect(padLp.frequency); lfo.start();
    /* Wind */
    var wn = ctx.createBufferSource(); wn.buffer = noiseBuf; wn.loop = true;
    windBp = ctx.createBiquadFilter(); windBp.type = 'bandpass'; windBp.frequency.value = 420; windBp.Q.value = 0.7;
    windG = ctx.createGain(); windG.gain.value = 0;
    wn.connect(windBp); windBp.connect(windG); windG.connect(dry); windG.connect(wet);
    var wl = ctx.createOscillator(); wl.frequency.value = 0.07; var wlg = ctx.createGain(); wlg.gain.value = 160;
    wl.connect(wlg); wlg.connect(windBp.frequency); wl.start(); wn.start();
    /* Raubtier-Grundton */
    var po = ctx.createOscillator(); po.type = 'sine'; po.frequency.value = 55;
    predG = ctx.createGain(); predG.gain.value = 0; po.connect(predG); predG.connect(dry); po.start();
  }

  function applyDay(st) {
    if (!ready) return;
    var t = now(), dens = clamp(+st.density || 0, 0, 1), pr = clamp(+st.predShare || 0, 0, 1);
    var ph = (((+st.season || 0) % 1) + 1) % 1;
    var si = Math.floor(ph * 4) % 4, tc = scrub() ? 0.6 : 2.5;
    var win = 0.5 + 0.5 * Math.cos((ph - 0.875) * 2 * Math.PI); /* Maximum bei ph=0.875 (Hochwinter), ~0 im Sommer */
    win = Math.pow(clamp(win, 0, 1), 1.6);
    var S = SEASONS[si], gains = [0.5, 0.18 + 0.2 * dens, (0.02 + 0.28 * dens) * (1 - 0.6 * win), 0.02 + 0.2 * dens * (1 - win)];
    for (var i = 0; i < 4; i++) {
      voices[i].a.frequency.setTargetAtTime(S[i], t, 3);
      voices[i].b.frequency.setTargetAtTime(S[i], t, 3);
      voices[i].g.gain.setTargetAtTime(gains[i], t, tc);
    }
    padBus.gain.setTargetAtTime(0.16 + 0.28 * Math.sqrt(dens), t, tc);
    padLp.frequency.setTargetAtTime(280 + 1100 * dens - 250 * win, t, tc);
    windG.gain.setTargetAtTime(0.006 + 0.1 * win, t, 3);
    windBp.Q.setTargetAtTime(0.6 + 0.8 * win, t, 3);
    predG.gain.setTargetAtTime(0.045 * pr, t, tc);
  }
  function scrub() { return wall() < scrubUntil; }

  function voice(t, f, dur, vel, o) {
    o = o || {};
    var os = ctx.createOscillator(); os.type = o.type || 'sine'; os.frequency.setValueAtTime(f, t);
    if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t + dur * 0.9);
    var g = ctx.createGain(), a = o.attack || 0.03, v = Math.max(vel, 0.0002);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.lp || 2200; lp.Q.value = 0.3;
    os.connect(g); g.connect(lp); lp.connect(dry);
    var w = ctx.createGain(); w.gain.value = o.wet == null ? 0.6 : o.wet; lp.connect(w); w.connect(wet);
    os.start(t); os.stop(t + dur + 0.05);
    os.onended = function () { try { os.disconnect(); g.disconnect(); lp.disconnect(); w.disconnect(); } catch (e) {} };
  }
  function breath(t, dur, fc, vel) {
    var n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fc; bp.Q.value = 0.8;
    var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp); bp.connect(g); g.connect(dry); g.connect(wet); n.start(t, Math.random()); n.stop(t + dur + 0.05);
    n.onended = function () { try { n.disconnect(); bp.disconnect(); g.disconnect(); } catch (e) {} };
  }
  function duck(t, depth, dur) { /* Flaeche kurz zuruecknehmen: Platz fuer das Signal */
    var cur = padBus.gain.value;
    padBus.gain.cancelScheduledValues(t); padBus.gain.setValueAtTime(cur, t);
    padBus.gain.setTargetAtTime(cur * depth, t, 0.15); padBus.gain.setTargetAtTime(cur, t + dur, 0.8);
  }

  var SOUNDS = {
    first_crossing: function (t, e, k) { var b = (e.r === 4 ? 2 : 0); voice(t, pent(b + 1), 0.7, 0.16 * k, { type: 'triangle', to: pent(b + 1) * 1.0 }); voice(t + 0.16, pent(b + 3), 1.1, 0.14 * k, { type: 'sine' }); },
    crossing: function (t, e, k) { voice(t, pent(3), 0.5, 0.1 * k, { type: 'sine', wet: 0.8 }); },
    population_crash: function (t, e, k) { var b = ((e.r || 2) - 1); voice(t, pent(b + 4), 1.6, 0.17 * k, { to: pent(b + 4) * 0.7, lp: 1400 }); voice(t, 73.4, 1.4, 0.14 * k, { lp: 300, attack: 0.06 }); duck(t, 0.6, 1.6); },
    region_extinction: function (t, e, k) { var b = ((e.r || 2) - 1) * 2; voice(t, 110 * Math.pow(2, b / 12), 3.4, 0.18 * k, { lp: 500, attack: 0.15, type: 'triangle' }); breath(t, 3, 380, 0.04 * k); duck(t, 0.2, 3.2); },
    recolonisation: function (t, e, k) { var b = ((e.r || 2) - 1); [0, 1, 3].forEach(function (d, i) { voice(t + i * 0.22, pent(b + d + 2), 1.4, 0.12 * k, { type: 'triangle', lp: 1800, attack: 0.05 }); }); },
    predator_arrival: function (t, e, k) { voice(t, 98, 2.2, 0.13 * k, { lp: 420, attack: 0.5, type: 'triangle' }); voice(t, 103.8, 2.2, 0.1 * k, { lp: 420, attack: 0.5, type: 'triangle' }); duck(t, 0.75, 2); },
    predator_dieout: function (t, e, k) { voice(t, 196, 1.8, 0.1 * k, { to: 131, lp: 700, attack: 0.1, type: 'triangle' }); },
    founding: function (t, e, k) { breath(t, 2.2, 500, 0.05 * k); voice(t, pent(5), 2.4, 0.09 * k, { to: pent(2), attack: 0.4, lp: 1500 }); voice(t + 0.3, pent(2), 2.4, 0.09 * k, { attack: 0.4, lp: 1200 }); },
    trait_shift: function (t, e, k) { var f = pent(5); voice(t, f, 2.2, 0.07 * k, { attack: 0.02, wet: 0.9 }); voice(t, f * 2.76, 1.2, 0.025 * k, { attack: 0.02, wet: 0.9 }); },
    trait_takeover: function (t, e, k) { var f = pent(4); voice(t, f, 2, 0.07 * k, { wet: 0.9 }); voice(t, f * 1.5, 2, 0.05 * k, { wet: 0.9 }); },
    mate_choice_runaway: function (t, e, k) { for (var i = 0; i < 4; i++) voice(t + i * 0.09, pent(3 + i), 0.5, 0.05 * k, { attack: 0.02 }); },
    mate_choice_collapse: function (t, e, k) { for (var i = 0; i < 3; i++) voice(t + i * 0.18, pent(5 - i * 2), 0.9, 0.06 * k, { type: 'triangle' }); }
  };
  var MINGAP = { first_crossing: 1.5, population_crash: 1.2, region_extinction: 4, recolonisation: 3, predator_arrival: 3, predator_dieout: 3, founding: 4, trait_shift: 3 };

  var api = {
    init: function () {
      if (!AC) return false;
      try {
        if (!ctx) {
          ctx = new AC();
          try { build(); } catch (e2) { try { ctx.close(); } catch (e3) {} ctx = null; throw e2; } /* Playbot fix: kein halb gebauter Kontext */
          ready = true; if (pending) applyDay(pending);
        }
        if (ctx.state === 'suspended') { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
        api.setMuted(muted);
        return true;
      } catch (e) { ready = false; return false; }
    },
    setMuted: function (m) {
      muted = !!m;
      if (!ready) return;
      var t = now();
      if (!muted && ctx.state === 'suspended') { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
      out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t);
      out.gain.setTargetAtTime(muted ? 0 : MASTER, t, muted ? 0.08 : 0.4);
      if (muted) setTimeout(function () { if (muted && ctx.state === 'running') { var q = ctx.suspend(); if (q && q.catch) q.catch(function () {}); } }, 700);
    },
    supported: !!AC, /* Playbot: Seite blendet den Knopf aus, wenn false */
    isMuted: function () { return muted; },
    isReady: function () { return ready; },
    onDay: function (st) {
      if (!st) return;
      var w = wall(), d = +st.day;
      if (lastDay !== null && w > lastDayWall) { rate = Math.abs(d - lastDay) / ((w - lastDayWall) / 1000); if (rate > 60 || Math.abs(d - lastDay) > 6) scrubUntil = w + 500; }
      var jump = lastDay === null ? 0 : Math.abs(d - lastDay);
      lastDay = d; lastDayWall = w; pending = st;
      if (!ready || muted) return;
      if (st.cross > 0 && !scrub() && jump <= 3 && w - lastCross > 900) {
        lastCross = w; var t = now(); voice(t, 620 + 90 * Math.min(st.cross, 4), 0.35, 0.02 + 0.006 * Math.min(st.cross, 4), { attack: 0.01, wet: 0.8, lp: 1500 });
      }
      if (w - lastApply >= 120) { lastApply = w; applyDay(st); }
      else if (!applyTimer) applyTimer = setTimeout(function () { applyTimer = 0; lastApply = wall(); if (pending) applyDay(pending); }, 130);
    },
    onEvent: function (e) {
      if (!e || !ready || muted) return;
      var w = wall(), type = e.k || e.type, fn = SOUNDS[type], sev = clamp(+e.s || 2, 1, 3);
      if (scrub() && sev < 3) return;
      if (ctx.state !== 'running') return;
      while (evTimes.length && w - evTimes[0] > 1000) evTimes.shift();
      if (evTimes.length >= 3) return;
      var gap = (MINGAP[type] || 1) * 1000;
      if (evLast[type] && w - evLast[type] < gap) return;
      if (evTimes.length && w - evTimes[evTimes.length - 1] < 250) return;
      evTimes.push(w); evLast[type] = w;
      var k = 0.6 + 0.2 * sev; if (!fn) { voice(now(), pent(3), 0.6, 0.04, { wet: 0.8 }); return; }
      fn(now() + 0.02, e, k);
    }
  };
  /* Playbot fix: im Hintergrund-Tab pausieren, beim Zurueckkommen nur fortsetzen, wenn Ton an ist */
  if (root.document && root.document.addEventListener) {
    root.document.addEventListener('visibilitychange', function () {
      if (!ready || !ctx) return;
      var q = null;
      try { q = root.document.hidden ? (ctx.state === 'running' ? ctx.suspend() : null) : (!muted && ctx.state === 'suspended' ? ctx.resume() : null); } catch (e) {}
      if (q && q.catch) q.catch(function () {});
    });
  }
  root.WildSound = api;
})(typeof window !== 'undefined' ? window : globalThis);
