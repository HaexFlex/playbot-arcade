// Inselkronik v2.9 - Tab 16: Zyklen & Rhythmen (Cycles & Rhythms)
// Non-invasive over PHASE3_FREEZE; uses sim/secular_cycles_v2.mjs read-only.
// 0 ideology branches, 0 Eszett.
import {
  SECULAR_TOPOLOGIES,
  SECULAR_PRESETS,
  TOPOLOGY_SOURCES,
  MACRO_SERIES,
  PHASE_NAMES,
  analyzeSecularCyclesRun,
  computePeriodogramAndRedNoise,
  computeLeadLagCrossCorrelation,
  computePhaseLoopCurl,
  linearDetrend,
} from "./sim/secular_cycles_v2.mjs";

const $ = (id) => document.getElementById(id);
const tpl = (s, vars) => String(s || "").replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ""));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const TOPOS = SECULAR_TOPOLOGIES.slice();
const SEED_STRIDE = 1009; // identical to sim/secular_cycles_v2.mjs
const MAX_LAG = 10; // lags in keyframes (50 J.) -> -500..+500 Jahre
export const CYC_DEFAULT_SEED = 42;

// Leit-Folge-Paare (x, y): corr(lag) = corr(x[t], y[t+lag]); lag > 0 heisst x fuehrt y an.
export const CYC_PAIRS = Object.freeze([
  ["elitePressure", "flipRate"],
  ["dominantShare", "elitePressure"],
  ["dominantShare", "unrest"],
  ["unrest", "flipRate"],
  ["wealthGini", "unrest"],
  ["elitePressure", "dominantShare"],
  ["wealthGini", "dominantShare"],
  ["unrest", "dominantShare"],
  ["dominantShare", "flipRate"],
]);
const pairKey = (p) => p[0] + "->" + p[1];
const PAIR_KEYS = CYC_PAIRS.map(pairKey);

const COL = {
  grid: "rgba(255,255,255,0.07)",
  axis: "#9fb0c2",
  bg: "#0c141f",
  power: "#f5b95b",
  red: "#5cc8e0",
  thr: "#ff7a6b",
  peak: "#ffffff",
  bar: "#6f8fd6",
  barBest: "#f5b95b",
  dom: "#f5b95b",
  flip: "#ff7a6b",
  crisis: "#ffffff",
  start: "#7be0a4",
  end: "#ff9f6b",
};
const PHASE_COL = {
  expansion: "#3f8f6a",
  hegemony: "#c9a13b",
  crisis: "#c8503f",
  fragmentation: "#5a6f9a",
};
const TIME_RAMP = [[70, 110, 200], [80, 180, 200], [120, 210, 150], [240, 210, 90], [240, 130, 70]];
const FONT = "system-ui, sans-serif";

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function ramp(stops, t) {
  const u = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(u));
  const f = u - i;
  const a = stops[i], b = stops[i + 1];
  return "rgb(" + Math.round(a[0] + (b[0] - a[0]) * f) + "," + Math.round(a[1] + (b[1] - a[1]) * f) + "," + Math.round(a[2] + (b[2] - a[2]) * f) + ")";
}

function setupCanvas(canvas, cssHeight) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const parentW = canvas.parentElement ? canvas.parentElement.clientWidth : 480;
  const w = Math.max(220, Math.floor(parentW));
  const h = cssHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h, dpr };
}

function distinctLabels(vals, fmt, startDec = 1) {
  for (let d = startDec; d <= 6; d++) {
    const out = vals.map((v) => fmt(v, d));
    if (new Set(out).size === out.length) return out;
  }
  return vals.map((v) => fmt(v, 6));
}

function niceStep(range, target) {
  const raw = range / Math.max(1, target);
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-12))));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

function mean(a) {
  let s = 0;
  for (const v of a) s += v;
  return a.length ? s / a.length : 0;
}
function median(a) {
  if (!a.length) return 0;
  const v = a.slice().sort((x, y) => x - y);
  const m = v.length >> 1;
  return v.length & 1 ? v[m] : 0.5 * (v[m - 1] + v[m]);
}
function stdPop(a) {
  const m = mean(a);
  return a.length ? Math.sqrt(mean(a.map((v) => (v - m) * (v - m)))) : 0;
}

// Kanonischer Anteil: Vorwaerts-Uebergaenge expansion->hegemony->crisis->fragmentation->expansion
// geteilt durch alle Phasenwechsel (ohne Verweilen).
function canonicalShare(counts) {
  let fwd = 0, changes = 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    if (i === j) continue;
    changes += counts[i][j];
    if ((j - i + 4) % 4 === 1) fwd += counts[i][j];
  }
  return { share: changes ? fwd / changes : 0, forward: fwd, changes };
}

// Verdichtet einen Einzellauf auf die fuer das Ensemble benoetigten Kennzahlen.
function summarizeRun(run, dt) {
  const s0 = run.analysisStartFrame;
  const spec = {}, specDet = {};
  for (const key of MACRO_SERIES) {
    const seg = run.series[key].slice(s0);
    const a = computePeriodogramAndRedNoise(seg, dt);
    const b = computePeriodogramAndRedNoise(seg, dt, { detrend: true });
    spec[key] = { peak: a.peakToRedNoise, exceeds: a.peakExceeds95, domPeriod: a.dominantPeriodYears, ratio: a.ratio };
    specDet[key] = { peak: b.peakToRedNoise, exceeds: b.peakExceeds95, domPeriod: b.dominantPeriodYears, ratio: b.ratio };
  }
  const ll = {};
  for (const p of CYC_PAIRS) {
    const k = pairKey(p);
    const x = linearDetrend(run.series[p[0]].slice(s0));
    const y = linearDetrend(run.series[p[1]].slice(s0));
    const c = computeLeadLagCrossCorrelation(x, y, MAX_LAG);
    const curl = computePhaseLoopCurl(x, y);
    ll[k] = { lags: c.lags, correlations: c.correlations, bestLag: c.bestLag, bestCorr: c.bestCorr, curl: curl.normalizedCurl };
  }
  return {
    seed: run.seed,
    spec,
    specDet,
    ll,
    periodsYears: run.periodsYears,
    counts: run.phases.transitionCounts,
    waits: run.phases.interCrisisWaits,
    crisisCount: run.phases.crisisCount,
  };
}

function aggregateTopology(topology, runs, mode, baseSeed) {
  const S = runs.length;
  const periodsYears = runs[0].periodsYears;
  const nBins = periodsYears.length;
  const aggSpec = (field) => {
    const out = {};
    for (const key of MACRO_SERIES) {
      const mr = new Array(nBins).fill(0);
      let exceed = 0, peakSum = 0;
      const doms = [];
      for (const r of runs) {
        const sp = r[field][key];
        for (let j = 0; j < nBins; j++) mr[j] += sp.ratio[j] / S;
        if (sp.exceeds) exceed++;
        peakSum += sp.peak;
        doms.push(sp.domPeriod);
      }
      let bi = 0;
      for (let j = 1; j < nBins; j++) if (mr[j] > mr[bi]) bi = j;
      out[key] = {
        ensemblePeakPeriodYears: periodsYears[bi],
        ensemblePeakRatio: mr[bi],
        meanRunPeak: peakSum / S,
        runsExceeding95: exceed,
        exceedFraction: exceed / S,
        medianRunDominantPeriodYears: median(doms),
      };
    }
    return out;
  };
  const ll = {};
  for (const k of PAIR_KEYS) {
    const lags = runs[0].ll[k].lags;
    const curve = new Array(lags.length).fill(0);
    let curlSum = 0, cw = 0;
    const best = [];
    for (const r of runs) {
      r.ll[k].correlations.forEach((c, i) => (curve[i] += c / S));
      curlSum += r.ll[k].curl;
      if (r.ll[k].curl < 0) cw++;
      best.push(r.ll[k].bestLag);
    }
    let bi = 0;
    for (let i = 1; i < curve.length; i++) if (curve[i] > curve[bi]) bi = i;
    ll[k] = {
      lags,
      meanCurve: curve,
      bestLag: lags[bi],
      bestCorr: curve[bi],
      medianSeedBestLag: median(best),
      meanCurl: curlSum / S,
      cwFraction: cw / S,
    };
  }
  const counts = PHASE_NAMES.map(() => PHASE_NAMES.map(() => 0));
  const waits = [];
  let crises = 0;
  for (const r of runs) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) counts[i][j] += r.counts[i][j];
    for (const wv of r.waits) waits.push(wv);
    crises += r.crisisCount;
  }
  const wm = mean(waits);
  return {
    topology,
    topologySource: TOPOLOGY_SOURCES[topology] || "island_gen:" + topology,
    mode,
    baseSeed,
    nSeeds: S,
    seeds: runs.map((r) => r.seed),
    spec: aggSpec("spec"),
    specDet: aggSpec("specDet"),
    ll,
    counts,
    canonical: canonicalShare(counts),
    waits,
    crisisPerRun: crises / S,
    interCrisis: { count: waits.length, meanYears: wm, medianYears: median(waits), cv: waits.length >= 2 && wm > 0 ? stdPop(waits) / wm : 0 },
  };
}

export function createCycles(deps) {
  const { T, fmtNum, fmtPct, fmtInt, fmtSigned, getPresets } = deps;

  const state = {
    inited: false,
    dirty: true,
    topo: "continent",
    seed: CYC_DEFAULT_SEED,
    mode: "fast",
    series: "dominantShare",
    detrend: false,
    pair: PAIR_KEYS[0],
    run: null,
    runMs: 0,
    ens: null, // { mode, baseSeed, byTopo: {topo: agg}, ms }
    ensMs: 0,
    ensRunning: false,
    ensProgress: 0,
    jobRun: 0,
    jobEns: 0,
  };

  const E = () => T().cycles || {};
  const sec = () => $("tab-cycles");
  function topoName(topo) {
    const p = E();
    return ({ continent: p.topoContinent, archipelago: p.topoArchipelago, ring_atoll: p.topoRingAtoll, mountain_spine: p.topoMountainSpine })[topo] || topo;
  }
  const SER_KEY = {
    dominantShare: "serDominantShare", flipRate: "serFlipRate", population: "serPopulation", meanWealth: "serMeanWealth",
    wealthGini: "serWealthGini", unrest: "serUnrest", elitePressure: "serElitePressure", lineageEntropy: "serLineageEntropy",
    activeFactions: "serActiveFactions",
  };
  function serName(k) {
    return E()[SER_KEY[k]] || k;
  }
  function pairName(k) {
    const [a, b] = k.split("->");
    return serName(a) + " \u2192 " + serName(b);
  }
  function phaseName(ph) {
    const p = E();
    return ({ expansion: p.phaseExpansion, hegemony: p.phaseHegemony, crisis: p.phaseCrisis, fragmentation: p.phaseFragmentation })[ph] || ph;
  }
  function modeName(m) {
    const p = E();
    return m === "deep" ? (p.modeDeep || "Deep (N=24)") : (p.modeFast || "Fast (N=12)");
  }
  function regimeName(cv, count) {
    const p = E();
    if (count < 3) return p.regimeFew || "too few intervals";
    if (cv < 0.9) return p.regimeQuasi || "quasi-periodic";
    if (cv <= 1.1) return p.regimePoisson || "Poisson-like";
    return p.regimeClustered || "clustered";
  }
  function dirName(curl) {
    const p = E();
    return curl > 1e-9 ? (p.dirCcw || "counter-clockwise") : curl < -1e-9 ? (p.dirCw || "clockwise") : (p.dirNone || "no rotation");
  }
  function presets() {
    const pd = getPresets();
    return pd && pd.presets ? pd.presets : pd;
  }
  function vectors() {
    return presets().slice(0, 4).map((p) => p.vector);
  }
  const years = (frames) => frames * 50;

  // ---------------- selects ----------------
  function populateSelects() {
    const p = E();
    const fill = (id, labelFn, val) => {
      const el = $(id);
      if (!el) return;
      for (const o of el.querySelectorAll("option")) o.textContent = labelFn(o.value);
      el.value = val;
    };
    fill("cycTopo", topoName, state.topo);
    fill("cycMode", modeName, state.mode);
    fill("cycSeries", serName, state.series);
    fill("cycPair", pairName, state.pair);
    if ($("cycSeed")) $("cycSeed").value = String(state.seed);
    for (const b of document.querySelectorAll("#tab-cycles [data-cyc-detrend]")) {
      const on = (b.dataset.cycDetrend === "1") === state.detrend;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.textContent = b.dataset.cycDetrend === "1" ? (p.detrendLinear || "Linear detrended") : (p.detrendMean || "Mean-centred");
    }
  }

  // ================= Single run =================
  function runSingle() {
    const jobId = ++state.jobRun;
    const s = sec();
    if (s) s.dataset.cycRunDone = "0";
    if ($("cycStatus")) $("cycStatus").textContent = E().statusRunning || "Computing ...";
    setTimeout(() => {
      if (jobId !== state.jobRun) return;
      const t0 = performance.now();
      const run = analyzeSecularCyclesRun({ topology: state.topo, seed: state.seed, presetVectors: vectors(), maxLag: MAX_LAG });
      // Volle Spektren (Power, Red-Noise) fuer beide Varianten aus den Reihen neu berechnen
      const s0 = run.analysisStartFrame;
      run.fullSpec = {};
      run.fullSpecDet = {};
      run.pairs = {};
      for (const key of MACRO_SERIES) {
        const seg = run.series[key].slice(s0);
        run.fullSpec[key] = computePeriodogramAndRedNoise(seg, run.dt);
        run.fullSpecDet[key] = computePeriodogramAndRedNoise(seg, run.dt, { detrend: true });
      }
      for (const pr of CYC_PAIRS) {
        const x = linearDetrend(run.series[pr[0]].slice(s0));
        const y = linearDetrend(run.series[pr[1]].slice(s0));
        run.pairs[pairKey(pr)] = {
          x, y,
          years: run.series.years.slice(s0),
          ll: computeLeadLagCrossCorrelation(x, y, MAX_LAG),
          curl: computePhaseLoopCurl(x, y),
        };
      }
      state.runMs = performance.now() - t0;
      state.run = run;
      renderSingle();
      if (s) s.dataset.cycRunDone = "1";
      if ($("cycStatus")) $("cycStatus").textContent = tpl(E().statusRun, { topo: topoName(state.topo), seed: fmtInt(state.seed), src: run.topologySource, ms: fmtInt(state.runMs) });
    }, 0);
  }

  // ================= Multi-seed ensemble over all 4 topologies (chunked per seed) =================
  function runEnsemble() {
    const jobId = ++state.jobEns;
    const s = sec();
    if (s) s.dataset.cycEnsDone = "0";
    state.ensRunning = true;
    state.ensProgress = 0;
    const mode = state.mode === "deep" ? "deep" : "fast";
    const nSeeds = SECULAR_PRESETS[mode].ensembleSeeds;
    const baseSeed = state.seed;
    const pv = vectors();
    const jobs = [];
    for (const topo of TOPOS) for (let i = 0; i < nSeeds; i++) jobs.push([topo, baseSeed + i * SEED_STRIDE]);
    const byTopo = {};
    for (const topo of TOPOS) byTopo[topo] = [];
    const t0 = performance.now();
    let j = 0;
    renderEnsProgress();
    const step = () => {
      if (jobId !== state.jobEns) return;
      if (j < jobs.length) {
        const [topo, seed] = jobs[j];
        const run = analyzeSecularCyclesRun({ topology: topo, seed, presetVectors: pv, maxLag: MAX_LAG });
        byTopo[topo].push(summarizeRun(run, run.dt));
        j++;
        state.ensProgress = j / jobs.length;
        renderEnsProgress();
        setTimeout(step, 0);
        return;
      }
      const agg = {};
      for (const topo of TOPOS) agg[topo] = aggregateTopology(topo, byTopo[topo], mode, baseSeed);
      state.ens = { mode, baseSeed, nSeeds, byTopo: agg };
      state.ensMs = performance.now() - t0;
      state.ensRunning = false;
      renderEns();
      if (s) s.dataset.cycEnsDone = "1";
    };
    setTimeout(step, 0);
  }

  function runAll() {
    state.dirty = false;
    runSingle();
    runEnsemble();
  }

  // ================= drawing helpers =================
  function axisTitle(ctx, text, x, cy, color) {
    ctx.save();
    ctx.translate(x, cy);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = color || COL.axis;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  function fitText(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let s = text;
    while (s.length > 1 && ctx.measureText(s + "\u2026").width > maxW) s = s.slice(0, -1);
    return s + "\u2026";
  }
  function clearBg(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COL.bg;
    ctx.fillRect(0, 0, w, h);
  }

  // ================= KPI strip =================
  function renderKpis() {
    const run = state.run;
    if (!run) return;
    const p = E();
    const sp = (state.detrend ? run.fullSpecDet : run.fullSpec)[state.series];
    const set = (id, v) => { if ($(id)) $(id).textContent = v; };
    set("cycKpiPeriod", fmtInt(sp.dominantPeriodYears) + " " + (p.yearsUnit || "yr"));
    set("cycKpiPeriodSub", tpl(p.kpiPeriodSub || "{series} \u00b7 refined {ref} yr", { series: serName(state.series), ref: fmtInt(sp.dominantPeriodYearsRefined) }));
    set("cycKpiPeak", fmtNum(sp.peakToRedNoise, 2));
    set("cycKpiPeakSub", tpl(sp.peakExceeds95 ? (p.kpiPeakSig || "above 95% threshold {thr}: significant periodicity") : (p.kpiPeakRed || "below 95% threshold {thr}: consistent with AR(1) red noise"), { thr: fmtNum(sp.significanceThreshold95, 2) }));
    if ($("cycKpiPeakSub")) $("cycKpiPeakSub").className = "s " + (sp.peakExceeds95 ? "cyc-sig" : "cyc-nonsig");
    set("cycKpiPhi", fmtNum(sp.phi, 3));
    set("cycKpiPhiSub", tpl(p.kpiPhiSub || "spectral entropy {h} \u00b7 {mode}", { h: fmtNum(sp.spectralEntropy, 3), mode: state.detrend ? (p.detrendLinear || "Linear detrended") : (p.detrendMean || "Mean-centred") }));
    const pr = run.pairs[state.pair];
    const lagY = years(pr.ll.bestLag);
    set("cycKpiLag", fmtSigned(lagY, 0).replace(/[.,]0$/, "") + " " + (p.yearsUnit || "yr"));
    set("cycKpiLagSub", tpl(p.kpiLagSub || "r = {r} \u00b7 {lead}", { r: fmtSigned(pr.ll.bestCorr, 3), lead: leadText(pr.ll.bestLag) }));
    set("cycKpiCurl", fmtSigned(pr.curl.normalizedCurl, 2));
    set("cycKpiCurlSub", dirName(pr.curl.normalizedCurl) + " \u00b7 " + pairName(state.pair));
    const ph = run.phases;
    set("cycKpiCrisis", fmtInt(ph.crisisCount));
    set("cycKpiCrisisSub", ph.interCrisis.count >= 1
      ? tpl(p.kpiCrisisSub || "mean wait {m} yr \u00b7 CV {cv} ({regime})", { m: fmtInt(ph.interCrisis.meanYears), cv: fmtNum(ph.interCrisis.cv, 2), regime: regimeName(ph.interCrisis.cv, ph.interCrisis.count) })
      : (p.kpiCrisisNone || "fewer than 2 crises: no wait times"));
    const cs = canonicalShare(ph.transitionCounts);
    set("cycKpiCanon", fmtPct(cs.share, 1));
    set("cycKpiCanonSub", tpl(p.kpiCanonSub || "{f} of {n} phase changes follow the canonical cycle \u00b7 index {idx}", { f: fmtInt(cs.forward), n: fmtInt(cs.changes), idx: fmtSigned(ph.canonicalFlow.directionIndex, 2) }));
  }

  function leadText(bestLag) {
    const p = E();
    const [a, b] = state.pair.split("->");
    if (bestLag > 0) return tpl(p.leadX || "{x} leads {y}", { x: serName(a), y: serName(b) });
    if (bestLag < 0) return tpl(p.leadY || "{y} leads {x}", { x: serName(a), y: serName(b) });
    return p.leadSync || "synchronous (lag 0)";
  }

  // ================= Panel A: periodogram =================
  function drawPeriodogram() {
    const cv = $("cycSpecCanvas");
    const run = state.run;
    if (!cv || !run) return;
    const p = E();
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 440;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 300 : 380);
    clearBg(ctx, w, h);
    const fs = narrow ? 10 : 11;
    ctx.font = fs + "px " + FONT;
    ctx.textBaseline = "middle";
    const sp = (state.detrend ? run.fullSpecDet : run.fullSpec)[state.series];
    const periods = sp.periodsYears, power = sp.power, red = sp.redNoise;
    const n = periods.length;
    if (!n) return;
    const eps = 1e-12;
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < n; j++) {
      for (const v of [power[j], red[j], red[j] * sp.significanceThreshold95]) {
        const l = Math.log10(Math.max(v, eps));
        if (l < lo) lo = l;
        if (l > hi) hi = l;
      }
    }
    lo = Math.floor(lo - 0.1);
    hi = Math.ceil(hi + 0.35);
    const pMin = Math.log10(periods[n - 1]), pMax = Math.log10(periods[0]);
    const tickCands = [100, 200, 500, 1000, 2000, 5000].filter((v) => Math.log10(v) >= pMin - 1e-9 && Math.log10(v) <= pMax + 1e-9);
    const xt = narrow ? tickCands.filter((v) => v !== 200 && v !== 2000) : tickCands;
    const yTicks = [];
    for (let e = lo; e <= hi; e++) yTicks.push(e);
    const yLabels = yTicks.map((e) => "10" + supNum(e));
    const maxLW = Math.max(...yLabels.map((s) => ctx.measureText(s).width));
    const padL = Math.ceil(6 + fs + 6 + maxLW + 6);
    const padR = Math.ceil(ctx.measureText(fmtInt(periods[0])).width / 2 + 10);
    const padT = 24;
    const padB = Math.ceil(fs + 8 + fs + 8);
    const ox = padL, oy = padT, pw = Math.max(40, w - padL - padR), ph = Math.max(40, h - padT - padB);
    const X = (per) => ox + ((Math.log10(per) - pMin) / (pMax - pMin || 1)) * pw;
    const Y = (v) => oy + ph - ((clamp(Math.log10(Math.max(v, eps)), lo, hi) - lo) / (hi - lo || 1)) * ph;
    yTicks.forEach((e, i) => {
      const y = oy + ph - ((e - lo) / (hi - lo || 1)) * ph;
      ctx.strokeStyle = COL.grid;
      ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + pw, y); ctx.stroke();
      ctx.fillStyle = COL.axis;
      ctx.textAlign = "right";
      ctx.fillText(yLabels[i], ox - 5, y);
    });
    ctx.textAlign = "center";
    ctx.fillStyle = COL.axis;
    for (const v of xt) ctx.fillText(fmtInt(v), X(v), oy + ph + fs / 2 + 5);
    ctx.fillText(p.axisPeriod || "Period (years, log scale)", ox + pw / 2, h - fs / 2 - 3);
    axisTitle(ctx, p.axisPower || "Spectral power (log scale)", fs / 2 + 2, oy + ph / 2);

    const line = (arr, color, width, dash) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      for (let j = n - 1; j >= 0; j--) {
        const x = X(periods[j]), y = Y(arr[j]);
        if (j === n - 1) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    };
    // 95%-Schwelle fuer das Peak-Maximum = Red-Noise * Schwelle
    line(red.map((v) => v * sp.significanceThreshold95), COL.thr, 1.4, [6, 4]);
    line(red, COL.red, 2);
    // Periodogramm als Balken + Linie
    ctx.save();
    ctx.strokeStyle = "rgba(245,185,91,0.35)";
    ctx.lineWidth = 1;
    for (let j = 0; j < n; j++) {
      const x = X(periods[j]);
      ctx.beginPath(); ctx.moveTo(x, oy + ph); ctx.lineTo(x, Y(power[j])); ctx.stroke();
    }
    ctx.restore();
    line(power, COL.power, 2);

    // Peak-Markierung (groesstes Verhaeltnis Power / Red-Noise)
    const bi = sp.dominantIndex;
    if (bi >= 0) {
      const x = X(periods[bi]), y = Y(power[bi]);
      ctx.save();
      ctx.fillStyle = COL.peak;
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = COL.thr;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, 7.5, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      const lab = tpl(p.peakCallout || "peak {per} yr \u00b7 ratio {r}", { per: fmtInt(sp.dominantPeriodYears), r: fmtNum(sp.peakToRedNoise, 2) });
      ctx.font = "600 " + fs + "px " + FONT;
      const tw = ctx.measureText(lab).width;
      let lx = x + 10, align = "left";
      if (lx + tw > ox + pw - 2) { lx = x - 10; align = "right"; }
      let ly = y - 14;
      if (ly < oy + fs) ly = y + 16;
      ctx.textAlign = align;
      ctx.fillStyle = COL.peak;
      ctx.fillText(lab, lx, ly);
      ctx.font = fs + "px " + FONT;
    }
    // Variante oben rechts
    ctx.fillStyle = COL.axis;
    ctx.textAlign = "right";
    ctx.fillText(state.detrend ? (p.detrendLinear || "Linear detrended") : (p.detrendMean || "Mean-centred"), ox + pw - 2, oy - 12);
  }

  function supNum(e) {
    const map = { "-": "\u207b", 0: "\u2070", 1: "\u00b9", 2: "\u00b2", 3: "\u00b3", 4: "\u2074", 5: "\u2075", 6: "\u2076", 7: "\u2077", 8: "\u2078", 9: "\u2079" };
    return String(e).split("").map((c) => map[c] || c).join("");
  }

  function renderSpecLegend() {
    const el = $("cycSpecLegend");
    if (!el) return;
    const p = E();
    const run = state.run;
    const thr = run ? (state.detrend ? run.fullSpecDet : run.fullSpec)[state.series].significanceThreshold95 : 0;
    el.innerHTML =
      '<span class="legend-item"><i class="cyc-leg" style="--c:' + COL.power + '"></i>' + esc(tpl(p.legPeriodogram || "Periodogram: {series}", { series: serName(state.series) })) + "</span>" +
      '<span class="legend-item"><i class="cyc-leg" style="--c:' + COL.red + '"></i>' + esc(p.legRedNoise || "AR(1) red-noise spectrum") + "</span>" +
      '<span class="legend-item"><i class="cyc-leg cyc-leg-dash" style="--c:' + COL.thr + '"></i>' + esc(tpl(p.legThreshold || "95% peak-maximum threshold (\u00d7{thr})", { thr: fmtNum(thr, 2) })) + "</span>" +
      '<span class="legend-item"><i class="cyc-leg-dot"></i>' + esc(p.legPeak || "dominant peak (largest power / red-noise ratio)") + "</span>";
  }

  function renderSpecSummary() {
    const el = $("cycSpecSummary");
    const run = state.run;
    if (!el || !run) return;
    const p = E();
    const a = run.fullSpec[state.series], b = run.fullSpecDet[state.series];
    const verdict = (sp) => (sp.peakExceeds95 ? (p.verdictSig || "significant") : (p.verdictRed || "red noise"));
    el.textContent = tpl(p.specSummary || "{series}: mean-centred peak {pa} yr, ratio {ra} ({va}); linear detrended peak {pb} yr, ratio {rb} ({vb}); 95% threshold {thr}. A single ratio above 3 is normal for red noise across ~{bins} bins; only the peak maximum is tested.", {
      series: serName(state.series),
      pa: fmtInt(a.dominantPeriodYears), ra: fmtNum(a.peakToRedNoise, 2), va: verdict(a),
      pb: fmtInt(b.dominantPeriodYears), rb: fmtNum(b.peakToRedNoise, 2), vb: verdict(b),
      thr: fmtNum(a.significanceThreshold95, 2), bins: fmtInt(a.periodsYears.length),
    });
  }

  // ================= Panel B: lead-lag & phase space =================
  function drawLeadLag() {
    const cv = $("cycLagCanvas");
    const run = state.run;
    if (!cv || !run) return;
    const p = E();
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 440;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 270 : 330);
    clearBg(ctx, w, h);
    const fs = narrow ? 10 : 11;
    ctx.font = fs + "px " + FONT;
    ctx.textBaseline = "middle";
    const ll = run.pairs[state.pair].ll;
    const lags = ll.lags.map(years), corr = ll.correlations;
    let lo = Math.min(0, ...corr), hi = Math.max(0, ...corr);
    const span = Math.max(0.2, hi - lo);
    lo -= span * 0.12; hi += span * 0.18;
    lo = Math.max(-1, lo); hi = Math.min(1, hi);
    const step = niceStep(hi - lo, 5);
    const ticks = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(Math.abs(v) < 1e-9 ? 0 : v);
    const labels = distinctLabels(ticks, (v, d) => (v < 0 ? "\u2212" : "") + fmtNum(Math.abs(v), d), 1);
    const maxLW = Math.max(...labels.map((s) => ctx.measureText(s).width));
    const padL = Math.ceil(6 + fs + 6 + maxLW + 6);
    const padR = 12;
    const padT = 22;
    const padB = Math.ceil(fs + 8 + fs + 8);
    const ox = padL, oy = padT, pw = Math.max(40, w - padL - padR), ph = Math.max(40, h - padT - padB);
    const L = lags.length;
    const bw = pw / L;
    const X = (i) => ox + (i + 0.5) * bw;
    const Y = (v) => oy + ph - ((clamp(v, lo, hi) - lo) / (hi - lo || 1)) * ph;
    ticks.forEach((v, i) => {
      const y = Y(v);
      ctx.strokeStyle = COL.grid;
      ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + pw, y); ctx.stroke();
      ctx.fillStyle = COL.axis;
      ctx.textAlign = "right";
      ctx.fillText(labels[i], ox - 5, y);
    });
    const bestIdx = lags.indexOf(years(ll.bestLag));
    corr.forEach((c, i) => {
      const x0 = ox + i * bw + bw * 0.15, x1 = ox + (i + 1) * bw - bw * 0.15;
      ctx.fillStyle = i === bestIdx ? COL.barBest : COL.bar;
      const y0 = Y(0), y1 = Y(c);
      ctx.fillRect(x0, Math.min(y0, y1), Math.max(1, x1 - x0), Math.abs(y1 - y0));
    });
    // Nulllinie
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(ox, Y(0)); ctx.lineTo(ox + pw, Y(0)); ctx.stroke();
    // Lag 0 senkrecht
    const zi = lags.indexOf(0);
    if (zi >= 0) {
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(X(zi), oy); ctx.lineTo(X(zi), oy + ph); ctx.stroke();
      ctx.restore();
    }
    // Best-Lag-Marker
    if (bestIdx >= 0) {
      const x = X(bestIdx);
      ctx.save();
      ctx.strokeStyle = COL.barBest;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(x, oy); ctx.lineTo(x, oy + ph); ctx.stroke();
      ctx.restore();
      const lab = tpl(p.bestLagCallout || "best lag {lag} yr \u00b7 r {r}", { lag: fmtSigned(lags[bestIdx], 0), r: fmtSigned(corr[bestIdx], 2) });
      ctx.font = "600 " + fs + "px " + FONT;
      const tw = ctx.measureText(lab).width;
      let lx = clamp(x, ox + tw / 2 + 2, ox + pw - tw / 2 - 2);
      ctx.textAlign = "center";
      ctx.fillStyle = COL.barBest;
      ctx.fillText(lab, lx, oy + 8);
      ctx.font = fs + "px " + FONT;
    }
    ctx.textAlign = "center";
    ctx.fillStyle = COL.axis;
    const xt = narrow ? [-500, -250, 0, 250, 500] : [-500, -400, -300, -200, -100, 0, 100, 200, 300, 400, 500];
    for (const v of xt) {
      const i = lags.indexOf(v);
      if (i < 0) continue;
      ctx.fillText((v < 0 ? "\u2212" : v > 0 ? "+" : "") + fmtInt(Math.abs(v)), X(i), oy + ph + fs / 2 + 5);
    }
    ctx.fillText(fitText(ctx, p.axisLag || "Lag (years): positive = first series leads", pw), ox + pw / 2, h - fs / 2 - 3);
    axisTitle(ctx, p.axisCorr || "Cross-correlation r", fs / 2 + 2, oy + ph / 2);
  }

  function drawPhaseSpace() {
    const cv = $("cycPhaseCanvas");
    const run = state.run;
    if (!cv || !run) return;
    const p = E();
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 440;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 290 : 330);
    clearBg(ctx, w, h);
    const fs = narrow ? 10 : 11;
    ctx.font = fs + "px " + FONT;
    ctx.textBaseline = "middle";
    const pr = run.pairs[state.pair];
    const xs = pr.x, ys = pr.y, yrs = pr.years;
    const n = Math.min(xs.length, ys.length);
    const [xk, yk] = state.pair.split("->");
    let xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys);
    const dx = Math.max(1e-9, xmax - xmin), dy = Math.max(1e-9, ymax - ymin);
    xmin -= dx * 0.1; xmax += dx * 0.1; ymin -= dy * 0.12; ymax += dy * 0.16;
    const xt = [], yt = [];
    const sx = niceStep(xmax - xmin, 4), sy = niceStep(ymax - ymin, 4);
    for (let v = Math.ceil(xmin / sx) * sx; v <= xmax + 1e-12; v += sx) xt.push(Math.abs(v) < 1e-12 ? 0 : v);
    for (let v = Math.ceil(ymin / sy) * sy; v <= ymax + 1e-12; v += sy) yt.push(Math.abs(v) < 1e-12 ? 0 : v);
    const fx = (v, d) => (v < 0 ? "\u2212" : "") + fmtNum(Math.abs(v), d);
    const yl = distinctLabels(yt, fx, 2);
    const maxLW = Math.max(...yl.map((s) => ctx.measureText(s).width));
    const padL = Math.ceil(6 + fs + 6 + maxLW + 6);
    const padR = 12;
    const padT = 22;
    const padB = Math.ceil(fs + 8 + fs + 8);
    const ox = padL, oy = padT, pw = Math.max(40, w - padL - padR), ph = Math.max(40, h - padT - padB);
    const X = (v) => ox + ((v - xmin) / (xmax - xmin || 1)) * pw;
    const Y = (v) => oy + ph - ((v - ymin) / (ymax - ymin || 1)) * ph;
    yt.forEach((v, i) => {
      const y = Y(v);
      ctx.strokeStyle = Math.abs(v) < 1e-12 ? "rgba(255,255,255,0.22)" : COL.grid;
      ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + pw, y); ctx.stroke();
      ctx.fillStyle = COL.axis;
      ctx.textAlign = "right";
      ctx.fillText(yl[i], ox - 5, y);
    });
    ctx.textAlign = "center";
    const xl = distinctLabels(xt, fx, 2);
    xt.forEach((v, i) => {
      const x = X(v);
      ctx.strokeStyle = Math.abs(v) < 1e-12 ? "rgba(255,255,255,0.22)" : COL.grid;
      ctx.beginPath(); ctx.moveTo(x, oy); ctx.lineTo(x, oy + ph); ctx.stroke();
      ctx.fillStyle = COL.axis;
      ctx.fillText(xl[i], x, oy + ph + fs / 2 + 5);
    });
    ctx.fillStyle = COL.axis;
    ctx.fillText(fitText(ctx, tpl(p.axisPhaseX || "{x} (detrended)", { x: serName(xk) }), pw), ox + pw / 2, h - fs / 2 - 3);
    axisTitle(ctx, fitText(ctx, tpl(p.axisPhaseY || "{y} (detrended)", { y: serName(yk) }), ph), fs / 2 + 2, oy + ph / 2);

    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy, pw, ph); ctx.clip();
    // Trajektorie farbcodiert nach Jahr
    for (let i = 1; i < n; i++) {
      const t = (i - 0.5) / Math.max(1, n - 1);
      ctx.strokeStyle = ramp(TIME_RAMP, t);
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(X(xs[i - 1]), Y(ys[i - 1])); ctx.lineTo(X(xs[i]), Y(ys[i])); ctx.stroke();
    }
    // Richtungspfeile
    const every = Math.max(6, Math.round(n / 11));
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = every; i < n; i += every) {
      const x0 = X(xs[i - 1]), y0 = Y(ys[i - 1]), x1 = X(xs[i]), y1 = Y(ys[i]);
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      if (Math.hypot(x1 - x0, y1 - y0) < 3) continue;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(-3.5, 3.5); ctx.lineTo(-3.5, -3.5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // Start / Ende
    ctx.fillStyle = COL.start;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(X(xs[0]), Y(ys[0]), 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COL.end;
    ctx.fillRect(X(xs[n - 1]) - 5, Y(ys[n - 1]) - 5, 10, 10);
    ctx.strokeRect(X(xs[n - 1]) - 5, Y(ys[n - 1]) - 5, 10, 10);
    ctx.restore();
    // Curl-Badge
    const curl = pr.curl.normalizedCurl;
    const badge = tpl(p.curlBadge || "curl {c} \u00b7 {dir}", { c: fmtSigned(curl, 2), dir: dirName(curl) });
    ctx.font = "600 " + fs + "px " + FONT;
    const bw = ctx.measureText(badge).width + 12;
    ctx.fillStyle = "rgba(12,20,31,0.85)";
    ctx.fillRect(ox + pw - bw - 4, oy + 4, bw, fs + 8);
    ctx.strokeStyle = curl < 0 ? COL.thr : COL.start;
    ctx.strokeRect(ox + pw - bw - 4, oy + 4, bw, fs + 8);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.fillText(badge, ox + pw - bw + 2, oy + 8 + fs / 2);
    ctx.font = fs + "px " + FONT;
    void yrs;
  }

  function renderPairLegend() {
    const el = $("cycPhaseLegend");
    if (!el) return;
    const p = E();
    el.innerHTML =
      '<span class="legend-item"><i class="cyc-leg-grad"></i>' + esc(p.legTime || "colour: year 400 (blue) to year 5,000 (orange)") + "</span>" +
      '<span class="legend-item"><i class="cyc-leg-dot" style="background:' + COL.start + '"></i>' + esc(p.legStart || "start (year 400)") + "</span>" +
      '<span class="legend-item"><i class="cyc-leg-sq" style="background:' + COL.end + '"></i>' + esc(p.legEnd || "end (year 5,000)") + "</span>" +
      '<span class="legend-item">' + esc(p.legArrows || "arrowheads: direction of time") + "</span>";
  }

  function renderPairSummary() {
    const el = $("cycPairSummary");
    const run = state.run;
    if (!el || !run) return;
    const p = E();
    const pr = run.pairs[state.pair];
    el.textContent = tpl(p.pairSummary || "{pair}: strongest correlation r = {r} at lag {lag} yr ({lead}); phase-space curl {c}, {dir}. Both series linearly detrended, years {y0}\u2013{y1}.", {
      pair: pairName(state.pair), r: fmtSigned(pr.ll.bestCorr, 3), lag: fmtSigned(years(pr.ll.bestLag), 0), lead: leadText(pr.ll.bestLag),
      c: fmtSigned(pr.curl.normalizedCurl, 2), dir: dirName(pr.curl.normalizedCurl),
      y0: fmtInt(run.analysisStartYear), y1: fmtInt(run.series.years[run.series.years.length - 1]),
    });
  }

  // ================= Panel C: phase timeline, matrix, waits, ensemble =================
  function drawTimeline() {
    const cv = $("cycTimelineCanvas");
    const run = state.run;
    if (!cv || !run) return;
    const p = E();
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 440;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 280 : 330);
    clearBg(ctx, w, h);
    const fs = narrow ? 10 : 11;
    ctx.font = fs + "px " + FONT;
    ctx.textBaseline = "middle";
    const yrs = run.series.years;
    const dom = run.series.dominantShare, flip = run.series.flipRate;
    const phases = run.phases.phases;
    const F = yrs.length;
    let fmax = 0;
    for (const v of flip) if (v > fmax) fmax = v;
    fmax = Math.max(fmax, 1e-6) * 1.15;
    const bandH = narrow ? 22 : 26;
    const padL = Math.ceil(6 + fs + 6 + ctx.measureText("1.00").width + 6);
    const padR = Math.ceil(8 + fs + 8 + ctx.measureText(fmtNum(fmax, 2)).width + 6);
    const padT = 14 + bandH + 16;
    const padB = Math.ceil(fs + 8 + fs + 8);
    const ox = padL, oy = padT, pw = Math.max(40, w - padL - padR), ph = Math.max(40, h - padT - padB);
    const y1 = yrs[F - 1];
    const dt = run.dt;
    const X = (yr) => ox + (yr / (y1 || 1)) * pw;
    const Yd = (v) => oy + ph - clamp(v, 0, 1) * ph;
    const Yf = (v) => oy + ph - (clamp(v, 0, fmax) / fmax) * ph;
    // Phasenband
    const by = 10;
    for (let f = 0; f < F; f++) {
      const xa = X(Math.max(0, yrs[f] - dt / 2)), xb = X(Math.min(y1, yrs[f] + dt / 2));
      ctx.fillStyle = PHASE_COL[phases[f]] || "#444";
      ctx.fillRect(xa, by, Math.max(0.5, xb - xa + 0.3), bandH);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.strokeRect(ox, by, pw, bandH);
    // Krisen-Marker im Band
    for (const ev of run.phases.crisisEvents) {
      const x = X(ev.year);
      ctx.fillStyle = COL.crisis;
      ctx.beginPath(); ctx.moveTo(x - 4, by - 1); ctx.lineTo(x + 4, by - 1); ctx.lineTo(x, by + 6); ctx.closePath(); ctx.fill();
    }
    // Gitter + Achsen
    [0, 0.25, 0.5, 0.75, 1].forEach((v) => {
      const y = Yd(v);
      ctx.strokeStyle = COL.grid;
      ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + pw, y); ctx.stroke();
      ctx.fillStyle = COL.axis;
      ctx.textAlign = "right";
      ctx.fillText(fmtNum(v, 2), ox - 5, y);
      ctx.textAlign = "left";
      ctx.fillText(fmtNum(v * fmax, 2), ox + pw + 5, y);
    });
    const xt = narrow ? [0, 2500, 5000] : [0, 1000, 2000, 3000, 4000, 5000];
    ctx.textAlign = "center";
    ctx.fillStyle = COL.axis;
    for (const yr of xt) ctx.fillText(fmtInt(yr), X(yr), oy + ph + fs / 2 + 5);
    ctx.fillText(p.axisYear || "Year", ox + pw / 2, h - fs / 2 - 3);
    axisTitle(ctx, p.axisDomShare || "Dominant share", fs / 2 + 2, oy + ph / 2);
    axisTitle(ctx, p.axisFlipRate || "Flip rate", w - fs / 2 - 5, oy + ph / 2);
    // Besiedlungs-Transiente
    if (run.phases.startFrame > 0) {
      const xs = X(yrs[run.phases.startFrame]);
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fillRect(ox, oy, xs - ox, ph);
      ctx.restore();
    }
    // Krisen-Marker als Linien
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.setLineDash([3, 3]);
    for (const ev of run.phases.crisisEvents) {
      const x = X(ev.year);
      ctx.beginPath(); ctx.moveTo(x, oy); ctx.lineTo(x, oy + ph); ctx.stroke();
    }
    ctx.restore();
    // Kurven
    const curve = (arr, Y, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let f = 0; f < F; f++) { const x = X(yrs[f]), y = Y(arr[f]); if (f === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.stroke();
    };
    curve(flip, Yf, COL.flip);
    curve(dom, Yd, COL.dom);
  }

  function renderPhaseLegend() {
    const el = $("cycTimelineLegend");
    if (!el) return;
    const p = E();
    el.innerHTML =
      PHASE_NAMES.map((ph) => '<span class="legend-item"><i class="cyc-leg-box" style="background:' + PHASE_COL[ph] + '"></i>' + esc(phaseName(ph)) + "</span>").join("") +
      '<span class="legend-item"><i class="cyc-leg-tri"></i>' + esc(p.legCrisisMarker || "crisis onset") + "</span>" +
      '<span class="legend-item"><i class="cyc-leg" style="--c:' + COL.dom + '"></i>' + esc(p.legDomCurve || "dominant share (left axis)") + "</span>" +
      '<span class="legend-item"><i class="cyc-leg" style="--c:' + COL.flip + '"></i>' + esc(p.legFlipCurve || "flip rate (right axis)") + "</span>";
  }

  function renderMatrix() {
    const run = state.run;
    const tbl = $("cycMatrixTable");
    if (!run || !tbl) return;
    const p = E();
    const counts = run.phases.transitionCounts;
    const m = run.phases.transitionMatrix;
    let mx = 0;
    for (const row of m) for (const v of row) if (v > mx) mx = v;
    let html = "<thead><tr><th>" + esc(p.matrixFromTo || "from \\ to") + "</th>" + PHASE_NAMES.map((ph) => "<th class=\"num\">" + esc(phaseName(ph)) + "</th>").join("") + "</tr></thead><tbody>";
    for (let i = 0; i < 4; i++) {
      html += "<tr><th>" + esc(phaseName(PHASE_NAMES[i])) + "</th>";
      for (let j = 0; j < 4; j++) {
        const canon = (j - i + 4) % 4 === 1;
        const a = mx > 0 ? 0.08 + 0.55 * (m[i][j] / mx) : 0.08;
        html += '<td class="num' + (canon ? " cyc-canon" : "") + '" data-label="' + esc(phaseName(PHASE_NAMES[j])) + '" style="background:rgba(92,200,224,' + a.toFixed(3) + ')" title="' + esc(fmtInt(counts[i][j])) + '">' +
          fmtPct(m[i][j], 0) + ' <span class="cyc-cnt muted">(' + fmtInt(counts[i][j]) + ")</span></td>";
      }
      html += "</tr>";
    }
    html += "</tbody>";
    tbl.innerHTML = html;
    const cs = canonicalShare(counts);
    if ($("cycMatrixNote")) $("cycMatrixNote").textContent = tpl(p.matrixNote || "Row-normalised transition probabilities between consecutive 50-year frames (counts in brackets). Outlined cells: canonical cycle expansion \u2192 hegemony \u2192 crisis \u2192 fragmentation \u2192 expansion ({f} of {n} phase changes).", { f: fmtInt(cs.forward), n: fmtInt(cs.changes) });
  }

  function drawWaitHist() {
    const cv = $("cycWaitCanvas");
    const run = state.run;
    if (!cv || !run) return;
    const p = E();
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 440;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 230 : 270);
    clearBg(ctx, w, h);
    const fs = narrow ? 10 : 11;
    ctx.font = fs + "px " + FONT;
    ctx.textBaseline = "middle";
    const waits = run.phases.interCrisisWaits;
    const binW = 200;
    const maxW = Math.max(binW * 4, ...waits, 0);
    const nb = Math.ceil(maxW / binW);
    const bins = new Array(nb).fill(0);
    for (const wv of waits) bins[Math.min(nb - 1, Math.floor(wv / binW))]++;
    const hi = Math.max(1, ...bins) + (Math.max(1, ...bins) >= 4 ? 1 : 0.5);
    const yStep = Math.max(1, Math.ceil(hi / 4));
    const yt = [];
    for (let v = 0; v <= hi; v += yStep) yt.push(v);
    const padL = Math.ceil(6 + fs + 6 + ctx.measureText(fmtInt(yt[yt.length - 1])).width + 6);
    const lastLabW = ctx.measureText(fmtInt(nb * binW)).width;
    const padR = Math.ceil(lastLabW / 2 + 8), padT = 24;
    const padB = Math.ceil(fs + 8 + fs + 8);
    const ox = padL, oy = padT, pw = Math.max(40, w - padL - padR), ph = Math.max(40, h - padT - padB);
    const top = Math.max(hi, yt[yt.length - 1]);
    const Y = (v) => oy + ph - (v / top) * ph;
    for (const v of yt) {
      ctx.strokeStyle = COL.grid;
      ctx.beginPath(); ctx.moveTo(ox, Y(v)); ctx.lineTo(ox + pw, Y(v)); ctx.stroke();
      ctx.fillStyle = COL.axis;
      ctx.textAlign = "right";
      ctx.fillText(fmtInt(v), ox - 5, Y(v));
    }
    const bw = pw / nb;
    bins.forEach((c, i) => {
      ctx.fillStyle = COL.bar;
      ctx.fillRect(ox + i * bw + bw * 0.12, Y(c), bw * 0.76, oy + ph - Y(c));
    });
    ctx.textAlign = "center";
    ctx.fillStyle = COL.axis;
    const labStep = narrow ? 2 : 1;
    for (let i = 0; i <= nb; i += labStep) ctx.fillText(fmtInt(i * binW), ox + i * bw, oy + ph + fs / 2 + 5);
    ctx.fillText(p.axisWait || "Wait between crises (years)", ox + pw / 2, h - fs / 2 - 3);
    axisTitle(ctx, p.axisCount || "Count", fs / 2 + 2, oy + ph / 2);
    const ic = run.phases.interCrisis;
    const badge = waits.length ? tpl(p.cvBadge || "CV {cv} \u00b7 {regime}", { cv: fmtNum(ic.cv, 2), regime: regimeName(ic.cv, ic.count) }) : (p.cvBadgeNone || "no wait times");
    ctx.font = "600 " + fs + "px " + FONT;
    const bwid = ctx.measureText(badge).width + 12;
    ctx.fillStyle = "rgba(12,20,31,0.85)";
    ctx.fillRect(ox + pw - bwid - 4, oy + 2, bwid, fs + 8);
    ctx.strokeStyle = COL.barBest;
    ctx.strokeRect(ox + pw - bwid - 4, oy + 2, bwid, fs + 8);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.fillText(badge, ox + pw - bwid + 2, oy + 6 + fs / 2);
    ctx.font = fs + "px " + FONT;
    if ($("cycWaitNote")) {
      $("cycWaitNote").textContent = waits.length
        ? tpl(p.waitNote || "{c} crises, {n} intervals: mean {m} yr, median {md} yr, CV {cv} ({regime}). CV < 0.9 quasi-periodic, 0.9\u20131.1 Poisson-like, > 1.1 clustered.", { c: fmtInt(run.phases.crisisCount), n: fmtInt(ic.count), m: fmtInt(ic.meanYears), md: fmtInt(ic.medianYears), cv: fmtNum(ic.cv, 2), regime: regimeName(ic.cv, ic.count) })
        : tpl(p.waitNoteNone || "{c} crises: fewer than 2 crises, so no inter-crisis intervals.", { c: fmtInt(run.phases.crisisCount) });
    }
  }

  function renderEnsProgress() {
    const wrap = $("cycEnsProgress");
    if (!wrap) return;
    wrap.hidden = !state.ensRunning;
    const pct = Math.round(state.ensProgress * 100);
    if ($("cycEnsProgressFill")) $("cycEnsProgressFill").style.width = pct + "%";
    if ($("cycEnsProgressText")) $("cycEnsProgressText").textContent = tpl(E().ensProgress || "Ensemble running: {pct}", { pct: fmtPct(state.ensProgress, 0) });
  }

  function renderEns() {
    renderEnsProgress();
    populateSelects();
    const body = $("cycEnsBody");
    const ens = state.ens;
    if (!body) return;
    const p = E();
    if (!ens) { body.innerHTML = ""; return; }
    const field = state.detrend ? "specDet" : "spec";
    body.innerHTML = TOPOS.map((topo) => {
      const a = ens.byTopo[topo];
      const sp = a[field][state.series];
      const ll = a.ll[state.pair];
      const sel = topo === state.topo ? ' class="cyc-row-sel"' : "";
      const cell = (label, v, cls) => '<td class="num' + (cls ? " " + cls : "") + '" data-label="' + esc(label) + '">' + v + "</td>";
      return "<tr" + sel + ' data-topo="' + topo + '">' +
        '<td data-label="' + esc(p.colTopology || "Topology") + '">' + esc(topoName(topo)) + "</td>" +
        '<td class="mono cyc-src" data-label="' + esc(p.colSource || "Topology source") + '">' + esc(a.topologySource) + "</td>" +
        cell(p.colPeak || "Ensemble peak / red noise", fmtNum(sp.ensemblePeakRatio, 2) + ' <span class="muted">@ ' + fmtInt(sp.ensemblePeakPeriodYears) + " " + esc(p.yearsUnit || "yr") + "</span>") +
        cell(p.colExceed || "Runs > 95% threshold", fmtInt(sp.runsExceeding95) + "/" + fmtInt(a.nSeeds) + ' <span class="muted">(' + fmtPct(sp.exceedFraction, 0) + ")</span>") +
        cell(p.colLag || "Lead-lag (best lag, r)", fmtSigned(years(ll.bestLag), 0) + " " + esc(p.yearsUnit || "yr") + ' <span class="muted">r ' + fmtSigned(ll.bestCorr, 2) + "</span>") +
        cell(p.colCw || "Clockwise share", fmtPct(ll.cwFraction, 0)) +
        cell(p.colWait || "Crisis wait & CV", fmtInt(a.interCrisis.meanYears) + " " + esc(p.yearsUnit || "yr") + ' <span class="muted">CV ' + fmtNum(a.interCrisis.cv, 2) + "</span>") +
        cell(p.colCanon || "Canonical transitions", fmtPct(a.canonical.share, 1)) +
        "</tr>";
    }).join("");
    const cur = ens.byTopo[state.topo];
    const sp = cur[field][state.series];
    if ($("cycEnsVerdict")) {
      const sigTopos = TOPOS.filter((t) => ens.byTopo[t][field][state.series].exceedFraction >= 0.5);
      $("cycEnsVerdict").textContent = tpl(p.ensVerdict || "{mode}, {n} seeds per topology, {series}: {topo} has {k} of {n} runs above the 95% peak-maximum threshold ({pct}). Topologies with at least half of runs significant: {list}.", {
        mode: modeName(ens.mode), n: fmtInt(ens.nSeeds), series: serName(state.series), topo: topoName(state.topo),
        k: fmtInt(sp.runsExceeding95), pct: fmtPct(sp.exceedFraction, 0),
        list: sigTopos.length ? sigTopos.map(topoName).join(", ") : (p.none || "none"),
      });
    }
    if ($("cycEnsInfo")) $("cycEnsInfo").textContent = tpl(p.ensInfo || "{mode} \u00b7 base seed {seed} \u00b7 {n} seeds \u00d7 4 topologies \u00b7 computed in {ms} ms \u00b7 pair {pair}", { mode: modeName(ens.mode), seed: fmtInt(ens.baseSeed), n: fmtInt(ens.nSeeds), ms: fmtInt(state.ensMs), pair: pairName(state.pair) });
  }

  function renderSingle() {
    populateSelects();
    renderKpis();
    drawPeriodogram(); renderSpecLegend(); renderSpecSummary();
    drawLeadLag(); drawPhaseSpace(); renderPairLegend(); renderPairSummary();
    drawTimeline(); renderPhaseLegend(); renderMatrix(); drawWaitHist();
  }

  function renderAll() {
    populateSelects();
    if (state.run) {
      renderSingle();
      if ($("cycStatus")) $("cycStatus").textContent = tpl(E().statusRun, { topo: topoName(state.topo), seed: fmtInt(state.seed), src: state.run.topologySource, ms: fmtInt(state.runMs) });
    }
    renderEns();
  }

  function setSeed(v) {
    const n = Math.max(1, Math.min(999999, parseInt(v, 10) || CYC_DEFAULT_SEED));
    state.seed = n;
    if ($("cycSeed")) $("cycSeed").value = String(n);
  }

  function redrawSpectral() {
    renderKpis();
    drawPeriodogram(); renderSpecLegend(); renderSpecSummary();
    renderEns();
  }
  function redrawPair() {
    renderKpis();
    drawLeadLag(); drawPhaseSpace(); renderPairLegend(); renderPairSummary();
    renderEns();
  }

  function bindEvents() {
    $("cycTopo")?.addEventListener("change", (e) => {
      state.topo = TOPOS.includes(e.target.value) ? e.target.value : "continent";
      runAll();
    });
    $("cycSeed")?.addEventListener("change", (e) => { setSeed(e.target.value); runAll(); });
    $("cycRandomBtn")?.addEventListener("click", () => { setSeed(1 + Math.floor(Math.random() * 99999)); runAll(); });
    $("cycAnalyzeBtn")?.addEventListener("click", () => { setSeed($("cycSeed") ? $("cycSeed").value : state.seed); runAll(); });
    $("cycMode")?.addEventListener("change", (e) => {
      state.mode = e.target.value === "deep" ? "deep" : "fast";
      runEnsemble();
    });
    $("cycEnsRun")?.addEventListener("click", () => runEnsemble());
    $("cycSeries")?.addEventListener("change", (e) => {
      state.series = MACRO_SERIES.includes(e.target.value) ? e.target.value : "dominantShare";
      redrawSpectral();
    });
    $("cycPair")?.addEventListener("change", (e) => {
      state.pair = PAIR_KEYS.includes(e.target.value) ? e.target.value : PAIR_KEYS[0];
      redrawPair();
    });
    for (const b of document.querySelectorAll("#tab-cycles [data-cyc-detrend]")) {
      b.addEventListener("click", () => {
        state.detrend = b.dataset.cycDetrend === "1";
        populateSelects();
        redrawSpectral();
      });
    }
    $("cycEnsBody")?.addEventListener("click", (ev) => {
      const tr = ev.target.closest("tr[data-topo]");
      if (!tr || !TOPOS.includes(tr.dataset.topo)) return;
      state.topo = tr.dataset.topo;
      if ($("cycTopo")) $("cycTopo").value = state.topo;
      runAll();
    });
  }

  return {
    init() {
      if (state.inited) return;
      state.inited = true;
      populateSelects();
      bindEvents();
    },
    onShow() {
      if (state.dirty || !state.run) runAll();
      else renderAll();
    },
    // v2.9 Permalink: cyctopo, cycmode (fast|deep), cycseries, cycpair, cycdet (0|1); seed from the global seed
    applyPermalink(pl) {
      if (!pl || pl.tab !== "cycles") return false;
      let changed = false;
      if (pl.cyctopo && TOPOS.includes(pl.cyctopo) && pl.cyctopo !== state.topo) { state.topo = pl.cyctopo; changed = true; }
      if (pl.seed !== undefined && pl.seed !== state.seed) { state.seed = pl.seed; changed = true; }
      if ((pl.cycmode === "fast" || pl.cycmode === "deep") && pl.cycmode !== state.mode) { state.mode = pl.cycmode; changed = true; }
      if (pl.cycseries && MACRO_SERIES.includes(pl.cycseries) && pl.cycseries !== state.series) { state.series = pl.cycseries; changed = true; }
      if (pl.cycpair && PAIR_KEYS.includes(pl.cycpair) && pl.cycpair !== state.pair) { state.pair = pl.cycpair; changed = true; }
      if ((pl.cycdet === 0 || pl.cycdet === 1) && (pl.cycdet === 1) !== state.detrend) { state.detrend = pl.cycdet === 1; changed = true; }
      if (changed) {
        state.dirty = true;
        populateSelects();
        if (sec()?.classList.contains("active") && state.run) runAll();
      }
      return changed;
    },
    onLangChange() {
      renderAll();
    },
    onResize() {
      if (!sec()?.classList.contains("active") || !state.run) return;
      drawPeriodogram(); drawLeadLag(); drawPhaseSpace(); drawTimeline(); drawWaitHist();
    },
    _state: state,
  };
}
