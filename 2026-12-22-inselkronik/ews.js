// Inselkronik v2.7 - Tab 14: Tipping Points & EWS (Kipppunkte & EWS)
// Non-invasive over PHASE3_FREEZE; uses sim/ews_entropy_v2.mjs read-only. 0 ideology branches, 0 Eszett.
import {
  EWS_PRESETS,
  runSingleSeedEws,
  computeRocAuc,
  kendallTauTrend,
} from "./sim/ews_entropy_v2.mjs";
import { LINEAGE_META } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const tpl = (s, vars) => String(s || "").replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ""));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const TOPOS = ["continent", "twin_islands", "ring_atoll", "resource_bottleneck", "sym_continent"];
const SEED_STRIDE = 1009; // identical to sim/ews_entropy_v2.mjs
export const EWS_DEFAULT_SEED = 21; // continent seed with 3 clear tipping points
const SHOWCASE_SEEDS = [21, 7, 5, 38];

const OVERLAYS = ["ar1", "variance", "skewness", "moran", "border", "composite"];
const PREDICTORS = ["tauVar", "tauComposite", "tauMoran", "tauAr1", "tauBorder"];
const PRED_COLOR = {
  tauVar: "#e6a938",
  tauComposite: "#5cc8e0",
  tauMoran: "#b98be6",
  tauAr1: "#3cb878",
  tauBorder: "#ee8b81",
};
const COL = {
  share: "#e6a938",
  unrest: "#d65a4f",
  composite: "#5cc8e0",
  overlay: "#b98be6",
  tip: "#ff7a6b",
  window: "rgba(255, 170, 90, 0.13)",
  moranU: "#5cc8e0",
  moranW: "#3cb878",
  entropy: "#e6a938",
  cond: "#ee8b81",
  mi: "#b98be6",
  grid: "rgba(255,255,255,0.07)",
  axis: "#9fb0c2",
  bg: "#0c141f",
};
const FONT = "system-ui, sans-serif";

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function setupCanvas(canvas, cssHeight) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const parentW = canvas.parentElement ? canvas.parentElement.clientWidth : 480;
  const w = Math.max(240, Math.floor(parentW));
  const h = cssHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function niceRange(vals, padFrac = 0.08) {
  let lo = Infinity, hi = -Infinity;
  for (const v of vals) {
    if (v === null || v === undefined || !Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!Number.isFinite(lo)) return { lo: 0, hi: 1 };
  if (hi - lo < 1e-9) { lo -= 0.5; hi += 0.5; }
  const pad = (hi - lo) * padFrac;
  return { lo: lo - pad, hi: hi + pad };
}

function ticks(lo, hi, n) {
  const out = [];
  for (let i = 0; i <= n; i++) out.push(lo + ((hi - lo) * i) / n);
  return out;
}

function download(name, text, mime) {
  try {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
    return true;
  } catch (_e) {
    return false;
  }
}

export function createEws(deps) {
  const { T, fmtNum, fmtPct, fmtInt, fmtSigned, lineageName, getPresets } = deps;
  void fmtPct;

  const state = {
    inited: false,
    dirty: true,
    topo: "continent",
    seed: EWS_DEFAULT_SEED,
    mode: "fast",
    overlay: "ar1",
    single: null,
    singleMs: 0,
    selectedTip: -1,
    bench: null,
    benchMs: 0,
    benchRunning: false,
    benchProgress: 0,
    jobSingle: 0,
    jobBench: 0,
    showcaseIdx: 0,
    lastExport: "",
  };

  const E = () => T().ews || {};
  const isDe = () => document.documentElement.lang === "de-CH";
  function topoName(topo) {
    return (T().topologies && T().topologies[topo]) || topo;
  }
  function modeName(m) {
    const p = E();
    return m === "deep" ? (p.modeDeep || "Deep (N=32)") : (p.modeFast || "Fast (N=16)");
  }
  function overlayName(k) {
    const p = E();
    return ({
      ar1: p.indAr1, variance: p.indVar, skewness: p.indSkew, moran: p.indMoran, border: p.indBorder, composite: p.indComposite,
    })[k] || k;
  }
  function predName(k) {
    const p = E();
    return ({
      tauVar: p.predVar, tauComposite: p.predComposite, tauMoran: p.predMoran, tauAr1: p.predAr1, tauBorder: p.predBorder,
    })[k] || k;
  }
  function tipTypeName(tp) {
    const p = E();
    if (tp.type === "hegemony_collapse") return p.typeHegemony || "Hegemony collapse";
    if (tp.type === "extinction") return p.typeExtinction || "Extinction";
    return p.typeCrash || "Dominance crash";
  }
  function tipLineage(tp) {
    if (tp.lineageId >= 0 && tp.lineageId < LINEAGE_META.length) return lineageName(tp.lineageId);
    return "–";
  }
  const sec = () => $("tab-ews");

  // ---------------- selects ----------------
  function populateSelects() {
    const p = E();
    const topoSel = $("ewsTopo");
    if (topoSel) {
      for (const o of topoSel.querySelectorAll("option")) o.textContent = topoName(o.value);
      topoSel.value = state.topo;
    }
    const modeSel = $("ewsMode");
    if (modeSel) {
      for (const o of modeSel.querySelectorAll("option")) o.textContent = o.value === "deep" ? p.modeDeep : p.modeFast;
      modeSel.value = state.mode;
    }
    const ovSel = $("ewsOverlay");
    if (ovSel) {
      for (const o of ovSel.querySelectorAll("option")) o.textContent = overlayName(o.value);
      ovSel.value = state.overlay;
    }
    if ($("ewsSeed")) $("ewsSeed").value = String(state.seed);
  }

  function presets() {
    const pd = getPresets();
    return pd && pd.presets ? pd.presets : pd;
  }

  // ================= Single seed =================
  function runSingle() {
    const jobId = ++state.jobSingle;
    const s = sec();
    if (s) s.dataset.ewsSingleDone = "0";
    if ($("ewsStatus")) $("ewsStatus").textContent = E().statusRunning || "Computing ...";
    setTimeout(() => {
      if (jobId !== state.jobSingle) return;
      const pre = EWS_PRESETS[state.mode] || EWS_PRESETS.fast;
      const t0 = performance.now();
      state.single = runSingleSeedEws(state.topo, presets(), {
        seed: state.seed,
        windowFrames: pre.windowFrames,
        preTipFrames: pre.preTipFrames,
        indicator: "unrest",
      });
      state.singleMs = performance.now() - t0;
      const prim = state.single.primaryTip;
      state.selectedTip = prim ? state.single.tippingPoints.indexOf(prim) : state.single.tippingPoints.findIndex((t) => t.evaluable);
      renderSingle();
      if (s) s.dataset.ewsSingleDone = "1";
      if ($("ewsStatus")) $("ewsStatus").textContent = tpl(E().statusSingle, { topo: topoName(state.topo), seed: fmtInt(state.seed), ms: fmtInt(state.singleMs) });
    }, 0);
  }

  // ================= Multi-seed ROC (chunked, mirrors runEwsRocBenchmark exactly) =================
  function runBench() {
    const jobId = ++state.jobBench;
    const s = sec();
    if (s) { s.dataset.ewsRocDone = "0"; }
    state.benchRunning = true;
    state.benchProgress = 0;
    const mode = state.mode === "deep" ? "deep" : "fast";
    const pre = EWS_PRESETS[mode];
    const nSeeds = pre.rocSeeds;
    const windowFrames = pre.windowFrames;
    const preTipFrames = pre.preTipFrames;
    const baseSeed = state.seed;
    const topology = state.topo;
    const buckets = { tauAr1: [], tauVar: [], tauMoran: [], tauBorder: [], tauComposite: [] };
    let totalTips = 0, totalCalm = 0, seedsWithTips = 0;
    const t0 = performance.now();
    let i = 0;
    renderBenchProgress();
    const step = () => {
      if (jobId !== state.jobBench) return;
      if (i < nSeeds) {
        const seed = baseSeed + i * SEED_STRIDE;
        const res = runSingleSeedEws(topology, presets(), { seed, windowFrames, preTipFrames, indicator: "unrest" });
        const evalTips = res.tippingPoints.filter((e) => e.evaluable);
        if (evalTips.length > 0) seedsWithTips++;
        const tipFrames = res.tippingPoints.map((e) => e.frameIdx);
        for (const tp of evalTips) {
          buckets.tauAr1.push({ score: tp.tauAr1.tau, label: 1 });
          buckets.tauVar.push({ score: tp.tauVar.tau, label: 1 });
          buckets.tauMoran.push({ score: tp.tauMoran.tau, label: 1 });
          buckets.tauBorder.push({ score: tp.tauBorder.tau, label: 1 });
          buckets.tauComposite.push({ score: tp.tauComposite.tau, label: 1 });
          totalTips++;
        }
        const minEnd = windowFrames - 1 + preTipFrames - 1;
        const maxEnd = res.nFrames - 1;
        let calmTaken = 0;
        const calmTarget = Math.max(2, evalTips.length);
        for (let endIdx = minEnd; endIdx <= maxEnd && calmTaken < calmTarget; endIdx += preTipFrames) {
          const startIdx = endIdx - preTipFrames + 1;
          let tooClose = false;
          for (const tf of tipFrames) {
            if (tf >= startIdx - 4 && tf <= endIdx + preTipFrames) { tooClose = true; break; }
          }
          if (tooClose) continue;
          const ar1Slice = res.ews.rollingAr1.slice(startIdx, endIdx + 1);
          if (ar1Slice.some((v) => v === null)) continue;
          buckets.tauAr1.push({ score: kendallTauTrend(ar1Slice).tau, label: 0 });
          buckets.tauVar.push({ score: kendallTauTrend(res.ews.rollingVar.slice(startIdx, endIdx + 1)).tau, label: 0 });
          buckets.tauMoran.push({ score: kendallTauTrend(res.series.moranUnrest.slice(startIdx, endIdx + 1)).tau, label: 0 });
          buckets.tauBorder.push({ score: kendallTauTrend(res.series.borderFrac.slice(startIdx, endIdx + 1)).tau, label: 0 });
          buckets.tauComposite.push({ score: kendallTauTrend(res.ews.compositeEws.slice(startIdx, endIdx + 1)).tau, label: 0 });
          calmTaken++;
          totalCalm++;
        }
        i++;
        state.benchProgress = i / nSeeds;
        renderBenchProgress();
        setTimeout(step, 0);
        return;
      }
      const predictors = {};
      let bestKey = "tauComposite";
      let bestAuc = -1;
      for (const key of Object.keys(buckets)) {
        const roc = computeRocAuc(buckets[key]);
        predictors[key] = roc;
        if (roc.auc > bestAuc) { bestAuc = roc.auc; bestKey = key; }
      }
      state.bench = {
        topology, mode, indicator: "unrest", nSeeds, baseSeed, windowFrames, preTipFrames,
        seedsWithTips, totalTips, totalCalm, bestPredictor: bestKey, bestAuc: Number(bestAuc.toFixed(4)), predictors,
      };
      state.benchMs = performance.now() - t0;
      state.benchRunning = false;
      renderBench();
      if (s) s.dataset.ewsRocDone = "1";
    };
    setTimeout(step, 0);
  }

  function runAll() {
    state.dirty = false;
    runSingle();
    runBench();
  }

  // ================= drawing helpers =================
  function drawSeries(ctx, xs, ys, X, Y, color, width, dash) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash || []);
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < ys.length; i++) {
      const v = ys[i];
      if (v === null || v === undefined || !Number.isFinite(v)) { started = false; continue; }
      const x = X(xs[i]), y = Y(v);
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Rotated axis title centred vertically in the plot.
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

  function overlaySeries(a) {
    switch (state.overlay) {
      case "variance": return a.ews.rollingVar;
      case "skewness": return a.ews.rollingSkew;
      case "moran": return a.series.moranUnrest;
      case "border": return a.series.borderFrac;
      case "composite": return a.ews.compositeEws;
      default: return a.ews.rollingAr1;
    }
  }
  function fmtExp(v, digits) {
    if (!Number.isFinite(v)) return "–";
    if (Math.abs(v) < 1e-12) return "0";
    const s = v.toExponential(digits);
    return isDe() ? s.replace(".", ",").replace(/-/g, "\u2212") : s;
  }
  function fmtAxisTicks(vals, isVar) {
    if (!vals.length) return [];
    const maxAbs = Math.max(...vals.map((v) => (Number.isFinite(v) ? Math.abs(v) : 0)));
    const step = vals.length > 1 ? Math.abs(vals[vals.length - 1] - vals[0]) / (vals.length - 1) : maxAbs;
    if (isVar && maxAbs > 0 && maxAbs < 0.001) {
      for (let d = 1; d <= 3; d++) {
        const out = vals.map((v) => fmtExp(v, d));
        if (new Set(out).size === out.length) return out;
      }
      return vals.map((v) => fmtExp(v, 3));
    }
    let dec = isVar ? Math.max(3, step > 0 ? Math.ceil(-Math.log10(step)) : 3) : 2;
    dec = Math.min(6, Math.max(2, dec));
    for (; dec <= 6; dec++) {
      const out = vals.map((v) => fmtNum(v, dec));
      if (new Set(out).size === out.length) return out;
    }
    return vals.map((v) => fmtNum(v, 6));
  }

  // ================= Panel 1: trajectory =================
  function drawTrajectory() {
    const cv = $("ewsTrajCanvas");
    const a = state.single;
    if (!cv || !a) return;
    const p = E();
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 440;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 300 : 360);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COL.bg;
    ctx.fillRect(0, 0, w, h);
    const fs = narrow ? 10 : 11;
    ctx.font = fs + "px " + FONT;
    ctx.textBaseline = "middle";

    const ov = overlaySeries(a);
    const L = { lo: 0, hi: 1 };
    const R = niceRange(state.overlay === "composite" ? a.ews.compositeEws.concat(ov) : ov);
    if (state.overlay === "composite") {
      const rr = niceRange(a.ews.compositeEws);
      R.lo = rr.lo; R.hi = rr.hi;
    }
    if (state.overlay === "variance") {
      R.lo = Math.max(0, R.lo);
      if (R.hi <= R.lo) R.hi = R.lo + 1e-4;
    }
    const lt = ticks(L.lo, L.hi, 4).map((v) => fmtNum(v, 2));
    const rt = fmtAxisTicks(ticks(R.lo, R.hi, 4), state.overlay === "variance");
    const maxLW = Math.max(...lt.map((s) => ctx.measureText(s).width));
    const maxRW = Math.max(...rt.map((s) => ctx.measureText(s).width));
    const titleW = fs + 6;
    const padL = Math.ceil(6 + titleW + maxLW + 6);
    const padR = Math.ceil(6 + titleW + maxRW + 6);
    const padT = 22;
    const padB = Math.ceil(fs + 8 + fs + 8);
    const ox = padL, oy = padT, pw = Math.max(40, w - padL - padR), ph = Math.max(40, h - padT - padB);
    const years = a.years;
    const y0 = years[0], y1 = years[years.length - 1];
    const X = (yr) => ox + ((yr - y0) / (y1 - y0 || 1)) * pw;
    const YL = (v) => oy + ph - ((v - L.lo) / (L.hi - L.lo)) * ph;
    const YR = (v) => oy + ph - ((v - R.lo) / (R.hi - R.lo || 1)) * ph;

    // pre-tipping windows
    for (const tp of a.tippingPoints) {
      if (!tp.evaluable) continue;
      const x1 = X(tp.windowStartYear), x2 = X(tp.year);
      ctx.fillStyle = COL.window;
      ctx.fillRect(x1, oy, Math.max(1, x2 - x1), ph);
    }

    // grid + left ticks
    ctx.font = fs + "px " + FONT;
    for (let i = 0; i <= 4; i++) {
      const v = L.lo + ((L.hi - L.lo) * i) / 4;
      const y = YL(v);
      ctx.strokeStyle = COL.grid;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + pw, y); ctx.stroke();
      ctx.fillStyle = COL.axis;
      ctx.textAlign = "right";
      ctx.fillText(lt[i], ox - 5, y);
      const rv = R.lo + ((R.hi - R.lo) * i) / 4;
      ctx.textAlign = "left";
      ctx.fillText(rt[i], ox + pw + 5, y);
    }
    // x ticks
    const xt = narrow ? [0, 2500, 5000] : [0, 1000, 2000, 3000, 4000, 5000];
    ctx.textAlign = "center";
    ctx.fillStyle = COL.axis;
    for (const yr of xt) {
      const x = X(yr);
      ctx.fillText(fmtInt(yr), x, oy + ph + fs / 2 + 5);
    }
    ctx.fillText(p.axisYear || "Year", ox + pw / 2, h - fs / 2 - 3);
    axisTitle(ctx, p.axisLeft || "Share / unrest", fs / 2 + 2, oy + ph / 2);
    axisTitle(ctx, overlayName(state.overlay), w - fs / 2 - 4, oy + ph / 2);

    // clip plot area for lines
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy - 2, pw, ph + 4);
    ctx.clip();
    drawSeries(ctx, years, a.series.dominantShare, X, YL, COL.share, 2);
    drawSeries(ctx, years, a.series.unrest, X, YL, COL.unrest, 1.6);
    if (state.overlay !== "composite") drawSeries(ctx, years, a.ews.compositeEws, X, YR, COL.composite, 1.6);
    drawSeries(ctx, years, ov, X, YR, state.overlay === "composite" ? COL.composite : COL.overlay, 1.8, state.overlay === "composite" ? [] : [5, 3]);
    ctx.restore();

    // tipping markers with non-overlapping labels on two rows
    ctx.font = "bold " + (fs) + "px " + FONT;
    const placed = [];
    a.tippingPoints.forEach((tp, idx) => {
      const x = X(tp.year);
      ctx.save();
      ctx.strokeStyle = COL.tip;
      ctx.lineWidth = tp === a.primaryTip ? 2 : 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x, oy); ctx.lineTo(x, oy + ph); ctx.stroke();
      ctx.restore();
      const lab = "K" + (idx + 1);
      const lw = ctx.measureText(lab).width;
      let lx = clamp(x, ox + lw / 2, ox + pw - lw / 2);
      let row = 0;
      while (placed.some((q) => q.row === row && Math.abs(q.x - lx) < (q.w + lw) / 2 + 4) && row < 1) row++;
      placed.push({ x: lx, w: lw, row });
      ctx.fillStyle = COL.tip;
      ctx.textAlign = "center";
      ctx.fillText(lab, lx, row === 0 ? 8 : 8 + fs + 2);
    });
    // frame
    ctx.strokeStyle = "rgba(255,255,255,0.15)";
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + 0.5, oy + 0.5, pw, ph);
  }

  function trendBadge(t) {
    const p = E();
    if (!t) return "";
    const sig = t.pValue < 0.05;
    if (t.tau >= 0.3) return '<span class="ews-badge ' + (sig ? "ews-b-up" : "ews-b-soft") + '">' + esc(sig ? p.trendUpSig : p.trendUp) + "</span>";
    if (t.tau <= -0.3) return '<span class="ews-badge ' + (sig ? "ews-b-down" : "ews-b-soft") + '">' + esc(sig ? p.trendDownSig : p.trendDown) + "</span>";
    return '<span class="ews-badge ews-b-flat">' + esc(p.trendFlat || "no clear trend") + "</span>";
  }

  function renderKpis() {
    const a = state.single;
    const p = E();
    if (!a) return;
    const n = a.tippingPoints.length;
    $("ewsKpiTips").textContent = fmtInt(n);
    $("ewsKpiTipsSub").textContent = n === 1 ? (p.tipOne || "tipping point detected") : (p.tipMany || "tipping points detected");
    const evals = a.tippingPoints.filter((t) => t.evaluable);
    const keys = [["tauAr1", "indAr1"], ["tauVar", "indVar"], ["tauMoran", "indMoran"], ["tauBorder", "indBorder"], ["tauComposite", "indComposite"]];
    let best = null;
    for (const t of evals) for (const [k, lab] of keys) {
      if (!best || t[k].tau > best.t.tau) best = { t: t[k], lab, year: t.year };
    }
    if (best) {
      $("ewsKpiTau").textContent = fmtSigned(best.t.tau, 3);
      $("ewsKpiTauSub").textContent = tpl(p.kpiTauSub || "{ind} before year {year} · p = {p}", { ind: p[best.lab] || best.lab, year: fmtInt(best.year), p: fmtNum(best.t.pValue, 3) });
    } else {
      $("ewsKpiTau").textContent = "–";
      $("ewsKpiTauSub").textContent = p.kpiNoEval || "no evaluable pre-tipping window";
    }
    const prim = a.primaryTip;
    if (prim) {
      $("ewsKpiComp").textContent = fmtSigned(prim.tauComposite.tau, 3);
      $("ewsKpiCompSub").textContent = tpl(p.kpiCompSub || "p = {p} · primary tipping point year {year}", { p: fmtNum(prim.tauComposite.pValue, 3), year: fmtInt(prim.year) });
    } else {
      $("ewsKpiComp").textContent = "–";
      $("ewsKpiCompSub").textContent = p.kpiNoEval || "";
    }
    $("ewsKpiMoran").textContent = fmtNum(a.summary.peakMoranUnrest, 3);
    const mi = a.series.moranUnrest.indexOf(Math.max(...a.series.moranUnrest));
    $("ewsKpiMoranSub").textContent = tpl(p.kpiMoranSub || "year {year} · mean {mean}", { year: fmtInt(a.years[Math.max(0, mi)]), mean: fmtNum(a.summary.meanMoranUnrest, 3) });
  }

  function renderTipList() {
    const a = state.single;
    const p = E();
    if (!a) return;
    const body = $("ewsTipsBody");
    if (!a.tippingPoints.length) {
      body.innerHTML = '<tr><td colspan="4" class="muted">' + esc(p.noTips || "No tipping point detected in this run.") + "</td></tr>";
    } else {
      body.innerHTML = a.tippingPoints.map((tp, i) => {
        const sel = i === state.selectedTip ? ' class="ews-row-sel"' : "";
        const col = tp.lineageId >= 0 && tp.lineageId < LINEAGE_META.length ? LINEAGE_META[tp.lineageId].color : "#8795a6";
        return '<tr data-tip="' + i + '"' + sel + ' tabindex="0">' +
          '<td data-label="' + esc(p.colTip || "Tipping point") + '"><span class="ews-tip-dot" style="background:' + COL.tip + '"></span>K' + (i + 1) + " · " + esc(tipTypeName(tp)) + "</td>" +
          '<td class="num" data-label="' + esc(p.colYear || "Year") + '">' + fmtInt(tp.year) + "</td>" +
          '<td data-label="' + esc(p.colLineage || "Ideology") + '"><span class="ews-tip-dot" style="background:' + col + '"></span>' + esc(tipLineage(tp)) + "</td>" +
          '<td class="num" data-label="' + esc(p.colWindow || "Pre-tipping window") + '">' + (tp.evaluable ? fmtInt(tp.windowStartYear) + "–" + fmtInt(tp.windowEndYear) : esc(p.notEvaluable || "not evaluable")) + "</td>" +
          "</tr>";
      }).join("");
    }
    const tp = state.selectedTip >= 0 ? a.tippingPoints[state.selectedTip] : null;
    const kb = $("ewsTauBody");
    if (!tp || !tp.evaluable) {
      kb.innerHTML = '<tr><td colspan="4" class="muted">' + esc(a.tippingPoints.length ? (p.notEvaluableLong || "The selected tipping point lies too early for a pre-tipping window.") : (p.noTipsTau || "No tipping point: Kendall's tau cannot be evaluated.")) + "</td></tr>";
      $("ewsTauTitle").textContent = p.tauTitle || "Kendall's tau-b in the pre-tipping window";
      return;
    }
    $("ewsTauTitle").textContent = tpl(p.tauTitleSel || "Kendall's tau-b before K{k} (year {year})", { k: state.selectedTip + 1, year: fmtInt(tp.year) });
    const rows = [["tauAr1", "indAr1"], ["tauVar", "indVar"], ["tauMoran", "indMoran"], ["tauBorder", "indBorder"], ["tauComposite", "indComposite"]];
    kb.innerHTML = rows.map(([k, lab]) => {
      const t = tp[k];
      return "<tr>" +
        '<td data-label="' + esc(p.colIndicator || "Indicator") + '">' + esc(p[lab] || lab) + "</td>" +
        '<td class="num" data-label="tau-b">' + fmtSigned(t.tau, 3) + "</td>" +
        '<td class="num" data-label="' + esc(p.colP || "p-value") + '">' + fmtNum(t.pValue, 3) + "</td>" +
        '<td data-label="' + esc(p.colTrend || "Trend") + '">' + trendBadge(t) + "</td>" +
        "</tr>";
    }).join("");
  }

  function renderLegendTraj() {
    const p = E();
    const items = [
      ["line", COL.share, p.legShare || "Dominant share"],
      ["line", COL.unrest, p.legUnrest || "Mean unrest"],
    ];
    if (state.overlay !== "composite") items.push(["line", COL.composite, p.indComposite || "Composite EWS"]);
    items.push([state.overlay === "composite" ? "line" : "dash", state.overlay === "composite" ? COL.composite : COL.overlay, tpl(p.legOverlay || "Overlay (right axis): {ind}", { ind: overlayName(state.overlay) })]);
    items.push(["box", "rgba(255, 170, 90, 0.45)", p.legWindow || "Pre-tipping window"]);
    items.push(["vline", COL.tip, p.legTip || "Tipping point"]);
    $("ewsTrajLegend").innerHTML = items.map(([kind, c, t]) =>
      '<span class="legend-item"><span class="ews-leg ews-leg-' + kind + '" style="--c:' + c + '"></span>' + esc(t) + "</span>").join("");
  }

  // ================= Panel 2: spatial entropy =================
  function drawEntropy() {
    const cv = $("ewsEntropyCanvas");
    const a = state.single;
    if (!cv || !a) return;
    const p = E();
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 440;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 290 : 340);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COL.bg;
    ctx.fillRect(0, 0, w, h);
    const fs = narrow ? 10 : 11;
    ctx.font = fs + "px " + FONT;
    ctx.textBaseline = "middle";
    const s = a.series;
    const Lm = niceRange(s.moranUnrest.concat(s.moranWealth), 0.1);
    Lm.lo = Math.max(-1, Lm.lo); Lm.hi = Math.min(1, Lm.hi);
    const Rb = { lo: 0, hi: 2 };
    const lt = ticks(Lm.lo, Lm.hi, 4).map((v) => fmtNum(v, 2));
    const rt = ticks(0, 2, 4).map((v) => fmtNum(v, 1));
    const maxLW = Math.max(...lt.map((t) => ctx.measureText(t).width));
    const maxRW = Math.max(...rt.map((t) => ctx.measureText(t).width));
    const titleW = fs + 6;
    const padL = Math.ceil(6 + titleW + maxLW + 6);
    const padR = Math.ceil(6 + titleW + maxRW + 6);
    const padT = 12;
    const padB = Math.ceil(fs + 8 + fs + 8);
    const ox = padL, oy = padT, pw = Math.max(40, w - padL - padR), ph = Math.max(40, h - padT - padB);
    const years = a.years;
    const y0 = years[0], y1 = years[years.length - 1];
    const X = (yr) => ox + ((yr - y0) / (y1 - y0 || 1)) * pw;
    const YL = (v) => oy + ph - ((v - Lm.lo) / (Lm.hi - Lm.lo || 1)) * ph;
    const YR = (v) => oy + ph - ((v - Rb.lo) / (Rb.hi - Rb.lo)) * ph;
    for (let i = 0; i <= 4; i++) {
      const v = Lm.lo + ((Lm.hi - Lm.lo) * i) / 4;
      const y = YL(v);
      ctx.strokeStyle = COL.grid;
      ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + pw, y); ctx.stroke();
      ctx.fillStyle = COL.axis;
      ctx.textAlign = "right";
      ctx.fillText(lt[i], ox - 5, y);
    }
    for (let i = 0; i <= 4; i++) {
      const v = (2 * i) / 4;
      ctx.fillStyle = COL.axis;
      ctx.textAlign = "left";
      ctx.fillText(rt[i], ox + pw + 5, YR(v));
    }
    const xt = narrow ? [0, 2500, 5000] : [0, 1000, 2000, 3000, 4000, 5000];
    ctx.textAlign = "center";
    ctx.fillStyle = COL.axis;
    for (const yr of xt) ctx.fillText(fmtInt(yr), X(yr), oy + ph + fs / 2 + 5);
    ctx.fillText(p.axisYear || "Year", ox + pw / 2, h - fs / 2 - 3);
    axisTitle(ctx, p.axisMoran || "Moran's I", fs / 2 + 2, oy + ph / 2);
    axisTitle(ctx, p.axisBits || "Bits", w - fs / 2 - 4, oy + ph / 2);

    for (const tp of a.tippingPoints) {
      const x = X(tp.year);
      ctx.save();
      ctx.strokeStyle = "rgba(255, 122, 107, 0.55)";
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x, oy); ctx.lineTo(x, oy + ph); ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy - 2, pw, ph + 4); ctx.clip();
    drawSeries(ctx, years, s.moranUnrest, X, YL, COL.moranU, 1.8);
    drawSeries(ctx, years, s.moranWealth, X, YL, COL.moranW, 1.6, [6, 3]);
    drawSeries(ctx, years, s.entropy, X, YR, COL.entropy, 1.8);
    drawSeries(ctx, years, s.conditionalEntropy, X, YR, COL.cond, 1.6);
    drawSeries(ctx, years, s.mutualInformation, X, YR, COL.mi, 1.8);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.15)";
    ctx.strokeRect(ox + 0.5, oy + 0.5, pw, ph);
  }

  function renderEntropyLegend() {
    const p = E();
    const items = [
      ["line", COL.moranU, p.legMoranU || "Moran's I unrest (left)"],
      ["dash", COL.moranW, p.legMoranW || "Moran's I prosperity (left)"],
      ["line", COL.entropy, p.legEntropy || "Shannon entropy H(t) (right)"],
      ["line", COL.cond, p.legCond || "Conditional entropy H(N|S) (right)"],
      ["line", COL.mi, p.legMi || "Mutual information I(S;N) (right)"],
      ["vline", "rgba(255, 122, 107, 0.8)", p.legTip || "Tipping point"],
    ];
    $("ewsEntropyLegend").innerHTML = items.map(([kind, c, t]) =>
      '<span class="legend-item"><span class="ews-leg ews-leg-' + kind + '" style="--c:' + c + '"></span>' + esc(t) + "</span>").join("");
    const a = state.single;
    if (a) $("ewsEntropySummary").textContent = tpl(p.entropySummary || "Mean Shannon entropy {h} bit, mean mutual information {mi} bit, mean border fragmentation {b}, mean Moran's I (unrest) {m}.", {
      h: fmtNum(a.summary.meanEntropy, 3), mi: fmtNum(a.summary.meanMutualInfo, 3), b: fmtNum(a.summary.meanBorderFrac, 3), m: fmtNum(a.summary.meanMoranUnrest, 3),
    });
  }

  function renderSingle() {
    if (!state.single) return;
    drawTrajectory();
    renderLegendTraj();
    renderKpis();
    renderTipList();
    drawEntropy();
    renderEntropyLegend();
    const p = E();
    if ($("ewsTrajInfo")) $("ewsTrajInfo").textContent = tpl(p.runInfo || "{topo} · seed {seed} · window {win} frames · computed in {ms} ms", {
      topo: topoName(state.single.topology), seed: fmtInt(state.single.seed), win: fmtInt(state.single.windowFrames), ms: fmtInt(state.singleMs),
    });
  }

  // ================= Panel 3: ROC =================
  function renderBenchProgress() {
    const p = E();
    const pctDone = Math.round(state.benchProgress * 100);
    if ($("ewsRocProgress")) {
      $("ewsRocProgress").hidden = !state.benchRunning;
      $("ewsRocProgress").textContent = tpl(p.benchProgress || "Benchmark running: {pct}", { pct: fmtPct(pctDone / 100, 0) });
    }
    if ($("ewsBenchRun")) $("ewsBenchRun").disabled = state.benchRunning;
  }

  function drawRoc() {
    const cv = $("ewsRocCanvas");
    const b = state.bench;
    if (!cv || !b) return;
    const p = E();
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 440;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 300 : 380);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COL.bg;
    ctx.fillRect(0, 0, w, h);
    const fs = narrow ? 10 : 11;
    ctx.font = fs + "px " + FONT;
    ctx.textBaseline = "middle";
    const lt = ticks(0, 1, 5).map((v) => fmtNum(v, 1));
    const maxLW = Math.max(...lt.map((t) => ctx.measureText(t).width));
    const padL = Math.ceil(6 + fs + 6 + maxLW + 6);
    const padR = 14;
    const padT = 12;
    const padB = Math.ceil(fs + 8 + fs + 8);
    // square plot, centred
    const side = Math.max(60, Math.min(w - padL - padR, h - padT - padB));
    const ox = padL + Math.max(0, (w - padL - padR - side) / 2), oy = padT, pw = side, ph = side;
    const X = (v) => ox + v * pw;
    const Y = (v) => oy + ph - v * ph;
    for (let i = 0; i <= 5; i++) {
      const v = i / 5;
      ctx.strokeStyle = COL.grid;
      ctx.beginPath(); ctx.moveTo(ox, Y(v)); ctx.lineTo(ox + pw, Y(v)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(v), oy); ctx.lineTo(X(v), oy + ph); ctx.stroke();
      ctx.fillStyle = COL.axis;
      ctx.textAlign = "right";
      ctx.fillText(lt[i], ox - 5, Y(v));
      ctx.textAlign = "center";
      ctx.fillText(lt[i], X(v), oy + ph + fs / 2 + 5);
    }
    ctx.fillStyle = COL.axis;
    ctx.textAlign = "center";
    ctx.fillText(p.rocX || "False positive rate (calm windows)", ox + pw / 2, h - fs / 2 - 3);
    axisTitle(ctx, p.rocY || "True positive rate (pre-tipping)", fs / 2 + 2, oy + ph / 2);
    // chance diagonal
    ctx.save();
    ctx.strokeStyle = "rgba(200,210,220,0.55)";
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(1), Y(1)); ctx.stroke();
    ctx.restore();
    // chance label placed along the diagonal where it does not collide: upper-left triangle near (0.18, 0.32)
    const chance = p.rocChance || "Chance (AUC = 0.50)";
    ctx.font = fs + "px " + FONT;
    ctx.fillStyle = "rgba(200,210,220,0.8)";
    ctx.textAlign = "left";
    const cw = ctx.measureText(chance).width;
    const cx = clamp(X(0.08), ox + 4, ox + pw - cw - 4);
    ctx.fillText(chance, cx, Y(0.3));

    // curves
    for (const k of PREDICTORS) {
      const roc = b.predictors[k];
      if (!roc) continue;
      ctx.strokeStyle = PRED_COLOR[k];
      ctx.lineWidth = k === b.bestPredictor ? 2.6 : 1.6;
      ctx.beginPath();
      roc.curve.forEach((pt, i) => { const x = X(pt.fpr), y = Y(pt.tpr); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.15)";
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + 0.5, oy + 0.5, pw, ph);
  }

  function rankedPredictors(b) {
    return PREDICTORS.filter((k) => b.predictors[k]).sort((x, y) => b.predictors[y].auc - b.predictors[x].auc);
  }

  function verdictText(b) {
    const p = E();
    const ranked = rankedPredictors(b);
    const best = ranked[0];
    const r = b.predictors[best];
    const worst = ranked[ranked.length - 1];
    const rw = b.predictors[worst];
    const clearly = r.auc - 1.96 * r.se > 0.5;
    const vars = {
      n: fmtInt(b.nSeeds), topo: topoName(b.topology), pos: fmtInt(b.totalTips), neg: fmtInt(b.totalCalm),
      best: predName(best), auc: fmtNum(r.auc, 3), se: fmtNum(r.se, 3),
      worst: predName(worst), wauc: fmtNum(rw.auc, 3),
    };
    let txt;
    if (b.totalTips === 0 || b.totalCalm === 0) txt = p.verdictNone;
    else if (clearly) txt = p.verdictClear;
    else if (r.auc > 0.5) txt = p.verdictWeak;
    else txt = p.verdictNull;
    return tpl(txt || "", vars);
  }

  function renderBench() {
    renderBenchProgress();
    const b = state.bench;
    const p = E();
    if (!b) return;
    drawRoc();
    const ranked = rankedPredictors(b);
    $("ewsRocLegend").innerHTML = ranked.map((k) =>
      '<span class="legend-item"><span class="ews-leg ews-leg-line" style="--c:' + PRED_COLOR[k] + '"></span>' + esc(predName(k)) + " · AUC " + fmtNum(b.predictors[k].auc, 3) + "</span>").join("") +
      '<span class="legend-item"><span class="ews-leg ews-leg-dash" style="--c:rgba(200,210,220,0.7)"></span>' + esc(p.rocChance || "Chance (AUC = 0.50)") + "</span>";
    $("ewsRocBody").innerHTML = ranked.map((k, i) => {
      const r = b.predictors[k];
      const lo = r.auc - 1.96 * r.se;
      const skill = lo > 0.5 ? (p.skillClear || "above chance") : r.auc > 0.5 ? (p.skillWeak || "not clearly above chance") : (p.skillNone || "at or below chance");
      return "<tr" + (i === 0 ? ' class="ews-row-sel"' : "") + ">" +
        '<td class="num" data-label="' + esc(p.colRank || "Rank") + '">' + (i + 1) + "</td>" +
        '<td data-label="' + esc(p.colIndicator || "Indicator") + '"><span class="ews-tip-dot" style="background:' + PRED_COLOR[k] + '"></span>' + esc(predName(k)) + "</td>" +
        '<td class="num" data-label="AUC ± SE">' + fmtNum(r.auc, 3) + " ± " + fmtNum(r.se, 3) + "</td>" +
        '<td class="num" data-label="' + esc(p.colSamples || "Positive / negative") + '">' + fmtInt(r.nPos) + " / " + fmtInt(r.nNeg) + "</td>" +
        '<td data-label="' + esc(p.colSkill || "Assessment") + '">' + esc(skill) + "</td>" +
        "</tr>";
    }).join("");
    $("ewsVerdict").textContent = verdictText(b);
    $("ewsRocInfo").textContent = tpl(p.benchInfo || "{topo} · {mode} · base seed {seed} · {seeds} seeds with tipping points · {ms} ms", {
      topo: topoName(b.topology), mode: modeName(b.mode), seed: fmtInt(b.baseSeed), seeds: fmtInt(b.seedsWithTips), ms: fmtInt(state.benchMs),
    });
  }

  // ================= export =================
  function exportJson() {
    const payload = {
      app: "Inselkronik", version: "2.7", tab: "ews",
      topology: state.topo, seed: state.seed, mode: state.mode, overlay: state.overlay,
      singleSeed: state.single, rocBenchmark: state.bench,
    };
    const ok = download("inselkronik-ews-" + state.topo + "-" + state.seed + ".json", JSON.stringify(payload, null, 2), "application/json");
    state.lastExport = ok ? "json" : "failed";
    if ($("ewsExportStatus")) $("ewsExportStatus").textContent = ok ? (E().exportDoneJson || "JSON exported.") : "";
  }
  function exportCsv() {
    const a = state.single;
    if (!a) return;
    const lines = ["year,dominant_share,unrest,elite_pressure,moran_unrest,moran_wealth,border_frac,entropy,conditional_entropy,mutual_information,ar1,variance,skewness,composite_ews,tipping_point"];
    const tipAt = new Map();
    a.tippingPoints.forEach((t) => tipAt.set(t.frameIdx, t.type));
    for (let i = 0; i < a.nFrames; i++) {
      const c = (v) => (v === null || v === undefined ? "" : String(v));
      lines.push([a.years[i], a.series.dominantShare[i], a.series.unrest[i], a.series.elitePressure[i], a.series.moranUnrest[i], a.series.moranWealth[i],
        a.series.borderFrac[i], a.series.entropy[i], a.series.conditionalEntropy[i], a.series.mutualInformation[i],
        c(a.ews.rollingAr1[i]), c(a.ews.rollingVar[i]), c(a.ews.rollingSkew[i]), c(a.ews.compositeEws[i]), tipAt.get(i) || ""].join(","));
    }
    if (state.bench) {
      lines.push("");
      lines.push("predictor,auc,se,n_pos,n_neg");
      for (const k of rankedPredictors(state.bench)) {
        const r = state.bench.predictors[k];
        lines.push([k, r.auc, r.se, r.nPos, r.nNeg].join(","));
      }
    }
    const ok = download("inselkronik-ews-" + state.topo + "-" + state.seed + ".csv", lines.join("\n") + "\n", "text/csv");
    state.lastExport = ok ? "csv" : "failed";
    if ($("ewsExportStatus")) $("ewsExportStatus").textContent = ok ? (E().exportDoneCsv || "CSV exported.") : "";
  }

  // ---------------- events ----------------
  function readSeed(v) {
    return clamp(parseInt(v, 10) || EWS_DEFAULT_SEED, 1, 999999);
  }
  function bindEvents() {
    $("ewsTopo")?.addEventListener("change", (e) => { state.topo = TOPOS.includes(e.target.value) ? e.target.value : "continent"; runAll(); });
    $("ewsMode")?.addEventListener("change", (e) => { state.mode = e.target.value === "deep" ? "deep" : "fast"; runAll(); });
    $("ewsSeed")?.addEventListener("change", (e) => { state.seed = readSeed(e.target.value); e.target.value = String(state.seed); runAll(); });
    $("ewsRandomBtn")?.addEventListener("click", () => {
      state.seed = 1 + Math.floor(Math.random() * 999999);
      if ($("ewsSeed")) $("ewsSeed").value = String(state.seed);
      runAll();
    });
    $("ewsPresetBtn")?.addEventListener("click", () => {
      state.seed = SHOWCASE_SEEDS[state.showcaseIdx % SHOWCASE_SEEDS.length];
      state.showcaseIdx++;
      if (state.seed === 7) state.topo = "sym_continent";
      else if (state.seed === 5 || state.seed === 38) state.topo = state.seed === 5 ? "ring_atoll" : "twin_islands";
      else state.topo = "continent";
      populateSelects();
      runAll();
    });
    $("ewsAnalyzeBtn")?.addEventListener("click", runSingle);
    $("ewsBenchRun")?.addEventListener("click", runBench);
    $("ewsOverlay")?.addEventListener("change", (e) => {
      state.overlay = OVERLAYS.includes(e.target.value) ? e.target.value : "ar1";
      drawTrajectory();
      renderLegendTraj();
    });
    $("ewsExportJson")?.addEventListener("click", exportJson);
    $("ewsExportCsv")?.addEventListener("click", exportCsv);
    $("ewsTipsBody")?.addEventListener("click", (ev) => {
      const tr = ev.target.closest("tr[data-tip]");
      if (!tr) return;
      state.selectedTip = parseInt(tr.dataset.tip, 10);
      renderTipList();
    });
  }

  function renderAll() {
    populateSelects();
    renderSingle();
    renderBench();
  }

  return {
    init() {
      if (state.inited) return;
      state.inited = true;
      populateSelects();
      bindEvents();
    },
    onShow() {
      if (state.dirty || !state.single) runAll();
      else renderAll();
    },
    // v2.7 Permalink: ewsmode (fast|deep), ewsoverlay; topo/seed kommen aus den globalen Parametern
    applyPermalink(pl) {
      if (!pl) return false;
      let changed = false;
      if (pl.topo && TOPOS.includes(pl.topo) && pl.topo !== state.topo && pl.tab === "ews") { state.topo = pl.topo; changed = true; }
      if (pl.seed !== undefined && pl.tab === "ews" && pl.seed !== state.seed) { state.seed = pl.seed; changed = true; }
      if ((pl.ewsmode === "fast" || pl.ewsmode === "deep") && pl.ewsmode !== state.mode) { state.mode = pl.ewsmode; changed = true; }
      if (pl.ewsoverlay && OVERLAYS.includes(pl.ewsoverlay) && pl.ewsoverlay !== state.overlay) { state.overlay = pl.ewsoverlay; changed = true; }
      if (changed) {
        state.dirty = true;
        populateSelects();
        if (sec()?.classList.contains("active") && state.single) runAll();
      }
      return changed;
    },
    onLangChange() {
      renderAll();
    },
    onResize() {
      if (sec()?.classList.contains("active")) { drawTrajectory(); drawEntropy(); drawRoc(); }
    },
    _state: state,
  };
}
