// Inselkronik v2.2 — Tab 9: Wandel (Institutioneller Wandel & Adaptiver Attraktor)
// Non-invasive over PHASE3_FREEZE; uses sim/evolution_v2.mjs read-only. 0 ideology branches, 0 Eszett.

import { AXIS_NAMES } from "./sim/insel_core.mjs";
import {
  EVO_MODES,
  compareFrozenVsAdaptive,
} from "./sim/evolution_v2.mjs";
import { LINEAGE_META, getNumberLang } from "./i18n.js";

const $ = (id) => document.getElementById(id);

const T95 = [
  0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228,
  2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086,
  2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042,
];

// Identical statistics to runEvolutionEnsemble() in sim/evolution_v2.mjs (paired 95 % t-CI)
function pairedStats(diffs) {
  const n = diffs.length;
  if (n === 0) return { mean: 0, ciLow: 0, ciHigh: 0, sd: 0, pos: 0, neg: 0 };
  let sum = 0, pos = 0, neg = 0;
  for (const d of diffs) {
    sum += d;
    if (d > 1e-6) pos++;
    else if (d < -1e-6) neg++;
  }
  const mean = sum / n;
  let ss = 0;
  for (const d of diffs) ss += (d - mean) * (d - mean);
  const sd = n > 1 ? Math.sqrt(ss / (n - 1)) : 0;
  const tCrit = n > 1 ? (T95[Math.min(30, n - 1)] || 1.96) : 0;
  const half = n > 1 ? tCrit * (sd / Math.sqrt(n)) : 0;
  return {
    mean: +(mean.toFixed(4)),
    ciLow: +((mean - half).toFixed(4)),
    ciHigh: +((mean + half).toFixed(4)),
    sd: +(sd.toFixed(4)),
    pos,
    neg,
  };
}

function tpl(str, vars) {
  return String(str || "").replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ""));
}

function minus(s) {
  return getNumberLang() === "de" ? String(s).replace(/-/g, "\u2212") : String(s);
}

function prepCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(200, Math.round(rect.width || 480));
  const h = Math.max(120, Math.round(rect.height || 240));
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0d1520";
  ctx.fillRect(0, 0, w, h);
  return { ctx, w, h };
}

function niceStep(range, target) {
  const raw = range / Math.max(1, target);
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  const f = m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10;
  return f * p;
}

const MONO = "10.5px ui-monospace, monospace";

export function createEvolution(deps) {
  const {
    T,
    getLang,
    fmtNum,
    fmtPct,
    fmtSigned,
    fmtInt,
    lineageName,
    getPresets,
    getIslandByTopo,
    hasCustomIsland,
    getAppTopo,
    getAppSeed,
  } = deps;

  const state = {
    topo: "continent",
    seed: 2026,
    mode: "pragmatic",
    rate: 0.6,
    interval: 20,
    revThreshold: 0.48,
    kfIdx: 100,
    playing: false,
    acc: 0,
    island: null,
    cmp: null,
    ensemble: null,
    ensRunning: false,
    ensRunId: 0,
    initialized: false,
    dirty: true,
    appTopo: null,
    appSeed: null,
    userTopo: false,
    userSeed: false,
  };

  let convScrubbing = false;

  const pctSigned = (v, dec) => fmtSigned(v * 100, dec) + (getLang() === "de" ? " %" : "%");
  const axisName = (ax) => {
    const t = T();
    return t.axes && t.axes[ax] ? t.axes[ax].name : ax;
  };
  const axisShort = (ax) => {
    const t = T().evolution;
    return (t.axisShort && t.axisShort[ax]) || axisName(ax);
  };

  // ---------------------------------------------------------------- config
  function buildBaseConfig(island) {
    const presets = getPresets();
    const factions = presets.presets.map((idObj, idx) => ({
      id: idx,
      lineageId: idx,
      startProvince: island.startCapitals[idx],
      vector: AXIS_NAMES.map((k) => Number(idObj.vector[k])),
    }));
    return {
      seed: state.seed >>> 0,
      ticks: (presets.simulation && presets.simulation.ticks) || 1000,
      recordKeyframes: false,
      factions,
    };
  }

  function currentEvoConfig() {
    return {
      mode: state.mode,
      rate: state.mode === "frozen" ? 0 : state.rate,
      interval: state.interval,
      revThreshold: state.revThreshold,
      recordTrajectory: true,
    };
  }

  function syncFromApp() {
    const aTopo = getAppTopo ? getAppTopo() : null;
    const aSeed = getAppSeed ? getAppSeed() : null;
    if (aTopo && aTopo !== state.appTopo) {
      state.appTopo = aTopo;
      state.userTopo = false;
      if (aTopo !== state.topo && (aTopo !== "custom" || hasCustomIsland())) {
        state.topo = aTopo;
        state.dirty = true;
      }
    }
    if (aSeed && aSeed !== state.appSeed) {
      state.appSeed = aSeed;
      state.userSeed = false;
      if (aSeed !== state.seed) {
        state.seed = aSeed;
        state.dirty = true;
      }
    }
  }

  function syncTopoOptions() {
    const sel = $("evTopoSelect");
    if (!sel) return;
    const t = T();
    const customOpt = sel.querySelector("option[value=custom]");
    const hasCustom = hasCustomIsland();
    if (hasCustom && !customOpt) {
      const opt = document.createElement("option");
      opt.value = "custom";
      sel.insertBefore(opt, sel.firstChild);
    } else if (!hasCustom && customOpt) {
      if (state.topo === "custom") { state.topo = "continent"; state.dirty = true; }
      customOpt.remove();
    }
    if (state.topo === "custom" && !hasCustom) state.topo = "continent";
    for (const opt of sel.options) {
      if (opt.value === "custom") opt.textContent = t.evolution.customIsland;
      else if (t.topologies && t.topologies[opt.value]) opt.textContent = t.topologies[opt.value];
    }
    sel.value = state.topo;
  }

  function syncControls() {
    const t = T().evolution;
    syncTopoOptions();
    const seedInp = $("evSeedInput");
    if (seedInp && document.activeElement !== seedInp) seedInp.value = String(state.seed);
    const modeSel = $("evModeSelect");
    if (modeSel) {
      for (const opt of modeSel.options) if (t.modes[opt.value]) opt.textContent = t.modes[opt.value];
      modeSel.value = state.mode;
    }
    const rate = $("evRateSlider");
    if (rate) {
      rate.value = String(state.rate);
      rate.disabled = state.mode === "frozen";
    }
    if ($("evRateVal")) $("evRateVal").textContent = fmtNum(state.mode === "frozen" ? 0 : state.rate, 2);
    const iv = $("evIntervalSelect");
    if (iv) {
      for (const opt of iv.options) opt.textContent = tpl(t.intervalOpt, { y: fmtInt(Number(opt.value) * 5) });
      iv.value = String(state.interval);
      iv.disabled = state.mode === "frozen" || state.mode === "revolution";
    }
    if ($("evIntervalWrap")) $("evIntervalWrap").hidden = state.mode === "revolution";
    const th = $("evThresholdSlider");
    if (th) th.value = String(state.revThreshold);
    if ($("evThresholdVal")) $("evThresholdVal").textContent = fmtNum(state.revThreshold, 2);
    if ($("evThresholdWrap")) $("evThresholdWrap").hidden = state.mode !== "revolution";
    if ($("evModeDesc")) $("evModeDesc").textContent = t.modeDesc[state.mode] || "";
  }

  // ---------------------------------------------------------------- compute
  function runSingle() {
    if (!getPresets()) return;
    state.ensRunId++;
    state.ensRunning = false;
    state.ensemble = null;
    updateEnsProgress(0, 0, false);
    const ensRes = $("evEnsResults");
    if (ensRes) ensRes.hidden = true;

    const island = getIslandByTopo(state.topo);
    state.island = island;
    const baseCfg = buildBaseConfig(island);
    state.cmp = compareFrozenVsAdaptive(island, baseCfg, currentEvoConfig());
    const n = state.cmp.adaptive.evolution.vecHistory.length;
    state.kfIdx = Math.max(0, Math.min(n - 1, state.kfIdx));
    state.dirty = false;
    renderAll();
  }

  function nFrames() {
    return state.cmp ? state.cmp.adaptive.evolution.vecHistory.length : 0;
  }
  function yearAt(k) {
    const vh = state.cmp.adaptive.evolution.vecHistory;
    return vh[Math.max(0, Math.min(vh.length - 1, k))].year;
  }

  // ---------------------------------------------------------------- KPIs
  function renderKpis() {
    const cmp = state.cmp;
    if (!cmp) return;
    const t = T().evolution;
    const e = cmp.adaptive.evolution;
    const cs = e.convergenceSeries || [];
    const end = cs.length ? cs[cs.length - 1].ratio : 1;
    let min = Infinity, minYear = 0;
    for (const s of cs) if (s.ratio < min) { min = s.ratio; minYear = s.year; }
    if (!Number.isFinite(min)) min = 1;
    $("evKpiConv").textContent = fmtNum(end, 2);
    $("evKpiConvSub").textContent = tpl(t.kpiConvSub, { min: fmtNum(min, 2), yr: fmtInt(minYear) }) + " · " + (end < 0.98 ? t.convYes : end > 1.02 ? t.divYes : t.stableYes);
    $("evKpiConvSub").className = "s " + (end < 0.98 ? "cf-pos" : end > 1.02 ? "cf-neg" : "");

    const nReform = e.events.filter((x) => x.kind === "reform").length;
    const nImit = e.events.filter((x) => x.kind === "imitation").length;
    if (state.mode === "revolution") {
      $("evKpiEvents").textContent = fmtInt(e.totalRevolutions);
      $("evKpiEventsSub").textContent = tpl(t.kpiRevSub, { n: fmtInt(e.events.length) });
    } else {
      $("evKpiEvents").textContent = fmtInt(e.totalReforms);
      $("evKpiEventsSub").textContent = state.mode === "imitation"
        ? tpl(t.kpiImitSub, { n: fmtInt(nImit) })
        : state.mode === "frozen" || state.rate === 0 ? t.kpiFrozenSub : tpl(t.kpiReformSub, { n: fmtInt(nReform) });
    }

    const s = cmp.summary;
    const nb = (n) => '<span class="ev-nowrap">' + n + '</span>';
    $("evKpiWinner").innerHTML = s.winnerFlipped ? (nb(lineageName(s.winnerFrozen)) + " → " + nb(lineageName(s.winnerAdaptive))) : nb(lineageName(s.winnerAdaptive));
    $("evKpiWinnerSub").textContent = (s.winnerFlipped ? t.flipped : t.unchanged) + " · " + tpl(t.kpiSurvSub, {
      a: fmtInt(s.survivorsFrozen), b: fmtInt(s.survivorsAdaptive),
    });
    $("evKpiWinnerSub").className = "s " + (s.winnerFlipped ? "cf-tag-flip" : "cf-tag-same");

    const wDelta = cmp.lineageDeltas.reduce((a, r) => a + r.wealthDelta, 0) / 4;
    $("evKpiHappy").textContent = fmtSigned(s.islandHappyDelta, 3) + " / " + fmtSigned(wDelta, 2);
    $("evKpiHappySub").textContent = t.kpiHappySub;
  }

  // ---------------------------------------------------------------- PCA canvas
  function project7(pca, v) {
    let x = 0, y = 0;
    for (let k = 0; k < 7; k++) {
      const d = v[k] - pca.mean[k];
      x += d * pca.pc1[k];
      y += d * pca.pc2[k];
    }
    return { x, y };
  }

  function drawPca() {
    const canvas = $("evPcaCanvas");
    if (!canvas || !state.cmp) return;
    const t = T().evolution;
    const pca = state.cmp.adaptive.evolution.pca;
    const { ctx, w, h } = prepCanvas(canvas);
    const narrow = w < 420;

    // bounds over all path points + attractor centroid
    const finalVecs = state.cmp.adaptive.evolution.finalVectors;
    const acc = [0, 0, 0, 0, 0, 0, 0];
    let cnt = 0;
    for (let L = 0; L < 4; L++) if (finalVecs[L]) { cnt++; for (let k = 0; k < 7; k++) acc[k] += finalVecs[L][k]; }
    const centroid7 = cnt ? acc.map((v) => v / cnt) : pca.mean.slice();
    const centroid = project7(pca, centroid7);

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const consider = (p) => {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    };
    for (const path of pca.paths) for (const p of path) consider(p);
    consider(centroid);
    if (!Number.isFinite(minX)) { minX = -0.5; maxX = 0.5; minY = -0.5; maxY = 0.5; }

    const pad = { l: 40, r: 14, t: 14, b: 30 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    // equal scaling on both axes
    const spanX = Math.max(0.05, maxX - minX) * 1.16;
    const spanY = Math.max(0.05, maxY - minY) * 1.16;
    const scale = Math.min(pw / spanX, ph / spanY);
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const X = (x) => pad.l + pw / 2 + (x - cx) * scale;
    const Y = (y) => pad.t + ph / 2 - (y - cy) * scale;

    // grid
    const step = niceStep(Math.max(pw, ph) / scale, 5);
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.fillStyle = "#7f93a8";
    ctx.font = MONO;
    ctx.lineWidth = 1;
    const x0 = cx - pw / 2 / scale, x1 = cx + pw / 2 / scale;
    const y0 = cy - ph / 2 / scale, y1 = cy + ph / 2 / scale;
    ctx.textAlign = "center";
    for (let gx = Math.ceil(x0 / step) * step; gx <= x1 + 1e-9; gx += step) {
      const px = Math.round(X(gx)) + 0.5;
      ctx.beginPath(); ctx.moveTo(px, pad.t); ctx.lineTo(px, pad.t + ph); ctx.stroke();
      if (px > pad.l + 12 && px < pad.l + pw - 12) ctx.fillText(minus(fmtNum(gx, step < 0.1 ? 2 : 1)), px, h - 16);
    }
    ctx.textAlign = "right";
    for (let gy = Math.ceil(y0 / step) * step; gy <= y1 + 1e-9; gy += step) {
      const py = Math.round(Y(gy)) + 0.5;
      ctx.beginPath(); ctx.moveTo(pad.l, py); ctx.lineTo(pad.l + pw, py); ctx.stroke();
      if (py > pad.t + 8 && py < pad.t + ph - 6) ctx.fillText(minus(fmtNum(gy, step < 0.1 ? 2 : 1)), pad.l - 5, py + 3);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.strokeRect(pad.l + 0.5, pad.t + 0.5, pw, ph);

    // axis captions
    ctx.fillStyle = "#c9d6e3";
    ctx.font = "11px Inter, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(t.pc1 + " (" + fmtPct(pca.var1, 0) + ")", pad.l + pw - 4, h - 3);
    ctx.save();
    ctx.translate(11, pad.t + 4);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "right";
    ctx.fillText(t.pc2 + " (" + fmtPct(pca.var2, 0) + ")", 0, 0);
    ctx.restore();

    const curYear = yearAt(state.kfIdx);
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.l, pad.t, pw, ph);
    ctx.clip();
    for (let L = 0; L < 4; L++) {
      const path = pca.paths[L];
      if (!path || !path.length) continue;
      const col = LINEAGE_META[L].color;
      // full path faint
      ctx.beginPath();
      path.forEach((p, i) => (i === 0 ? ctx.moveTo(X(p.x), Y(p.y)) : ctx.lineTo(X(p.x), Y(p.y))));
      ctx.strokeStyle = col + "38";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // trail up to current year
      const upto = path.filter((p) => p.year <= curYear);
      if (upto.length > 1) {
        ctx.beginPath();
        upto.forEach((p, i) => (i === 0 ? ctx.moveTo(X(p.x), Y(p.y)) : ctx.lineTo(X(p.x), Y(p.y))));
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.1;
        ctx.stroke();
      }
      // start circle
      const s = path[0];
      ctx.beginPath();
      ctx.arc(X(s.x), Y(s.y), 6, 0, Math.PI * 2);
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();
      // current position
      if (upto.length) {
        const c = upto[upto.length - 1];
        const alive = c.year === curYear;
        ctx.beginPath();
        ctx.arc(X(c.x), Y(c.y), 4.6, 0, Math.PI * 2);
        ctx.fillStyle = alive ? col : "#0d1520";
        ctx.fill();
        ctx.strokeStyle = alive ? "#fff8e7" : col;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
    // attractor centroid (end of run): diamond
    const dx = X(centroid.x), dy = Y(centroid.y);
    ctx.beginPath();
    ctx.moveTo(dx, dy - 8); ctx.lineTo(dx + 8, dy); ctx.lineTo(dx, dy + 8); ctx.lineTo(dx - 8, dy);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 248, 231, 0.18)";
    ctx.fill();
    ctx.strokeStyle = "#fff8e7";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
    void narrow;
  }

  function renderPcaInfo() {
    const e = state.cmp.adaptive.evolution;
    const pca = e.pca;
    const t = T().evolution;
    $("evPcaVar").textContent = tpl(t.pcaVar, { v1: fmtPct(pca.var1, 1), v2: fmtPct(pca.var2, 1), vt: fmtPct(Math.min(1, pca.var1 + pca.var2), 1) });
    const load = (vec) => {
      const idx = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => Math.abs(vec[b]) - Math.abs(vec[a])).slice(0, 3);
      return idx.map((k) => axisShort(AXIS_NAMES[k]) + " " + fmtSigned(vec[k], 2)).join(" · ");
    };
    $("evPcaLoad1").textContent = t.pc1 + ": " + load(pca.pc1);
    $("evPcaLoad2").textContent = t.pc2 + ": " + load(pca.pc2);
    const leg = $("evPcaLegend");
    if (leg) {
      leg.innerHTML = "";
      for (let L = 0; L < 4; L++) {
        const sp = document.createElement("span");
        sp.className = "ev-leg-chip";
        sp.innerHTML = "<i class=\"ev-sw\" style=\"background:" + LINEAGE_META[L].color + "\"></i>";
        sp.appendChild(document.createTextNode(lineageName(L)));
        leg.appendChild(sp);
      }
      const extra = [["ev-sw-start", t.legStart], ["ev-sw-now", t.legNow], ["ev-sw-attr", t.legAttractor]];
      for (const [cls, label] of extra) {
        const sp = document.createElement("span");
        sp.className = "ev-leg-chip";
        sp.innerHTML = "<i class=\"ev-sw " + cls + "\"></i>";
        sp.appendChild(document.createTextNode(label));
        leg.appendChild(sp);
      }
    }
  }

  // ---------------------------------------------------------------- convergence chart
  function drawConvergence() {
    const canvas = $("evConvCanvas");
    if (!canvas || !state.cmp) return;
    const t = T().evolution;
    const cs = state.cmp.adaptive.evolution.convergenceSeries || [];
    const frozenCs = state.cmp.frozen.evolution.convergenceSeries || [];
    const { ctx, w, h } = prepCanvas(canvas);
    const n = cs.length;
    if (n < 2) return;
    const pad = { l: 42, r: 12, t: 20, b: 24 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    canvas.__evGeom = { padL: pad.l, plotW: pw, w };

    let yMax = 1.2;
    for (const s of cs) yMax = Math.max(yMax, s.ratio);
    for (const s of frozenCs) yMax = Math.max(yMax, s.ratio);
    yMax = Math.ceil(yMax * 10) / 10;
    const X = (k) => pad.l + (k / (n - 1)) * pw;
    const Y = (v) => pad.t + (1 - Math.max(0, v) / yMax) * ph;

    ctx.font = MONO;
    const yStep = niceStep(yMax, 4);
    ctx.textAlign = "right";
    for (let v = 0; v <= yMax + 1e-9; v += yStep) {
      const y = Math.round(Y(v)) + 0.5;
      ctx.strokeStyle = "rgba(255,255,255,0.07)";
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
      ctx.fillStyle = "#7f93a8";
      ctx.fillText(fmtNum(v, 1), pad.l - 5, y + 3);
    }
    ctx.textAlign = "center";
    const xStep = w < 420 ? 2500 : 1000;
    for (let yr = 0; yr <= 5000; yr += xStep) {
      const x = pad.l + (yr / 5000) * pw;
      ctx.fillStyle = "#98abc0";
      ctx.fillText(String(yr), x, h - 6);
    }

    // reference line 1.0
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "rgba(255, 248, 231, 0.7)";
    ctx.lineWidth = 1.3;
    const y1 = Math.round(Y(1)) + 0.5;
    ctx.beginPath(); ctx.moveTo(pad.l, y1); ctx.lineTo(pad.l + pw, y1); ctx.stroke();
    ctx.restore();
    ctx.font = "10px Inter, sans-serif";
    const refTxt = t.refLine + " " + fmtNum(1, 1);
    const refW = ctx.measureText(refTxt).width;
    ctx.fillStyle = "rgba(13, 21, 32, 0.85)";
    ctx.fillRect(pad.l + pw - refW - 8, y1 - 15, refW + 6, 13);
    ctx.fillStyle = "#fff8e7";
    ctx.textAlign = "right";
    ctx.fillText(refTxt, pad.l + pw - 4, y1 - 5);

    // frozen reference (dashed grey) when adaptive
    if (state.mode !== "frozen" && frozenCs.length === n) {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      frozenCs.forEach((s, k) => (k === 0 ? ctx.moveTo(X(k), Y(s.ratio)) : ctx.lineTo(X(k), Y(s.ratio))));
      ctx.strokeStyle = "rgba(152, 171, 192, 0.75)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // convergence series with fill to baseline
    ctx.beginPath();
    ctx.moveTo(X(0), Y(0));
    cs.forEach((s, k) => ctx.lineTo(X(k), Y(s.ratio)));
    ctx.lineTo(X(n - 1), Y(0));
    ctx.closePath();
    ctx.fillStyle = "rgba(92, 200, 224, 0.12)";
    ctx.fill();
    ctx.beginPath();
    cs.forEach((s, k) => (k === 0 ? ctx.moveTo(X(k), Y(s.ratio)) : ctx.lineTo(X(k), Y(s.ratio))));
    ctx.strokeStyle = "#5cc8e0";
    ctx.lineWidth = 2.1;
    ctx.stroke();

    // event ticks along the bottom
    const evs = state.cmp.adaptive.evolution.events;
    ctx.strokeStyle = "rgba(245, 185, 91, 0.55)";
    ctx.lineWidth = 1;
    for (const ev of evs) {
      const x = pad.l + (ev.year / 5000) * pw;
      ctx.beginPath(); ctx.moveTo(x, pad.t + ph - 5); ctx.lineTo(x, pad.t + ph); ctx.stroke();
    }

    // playhead
    const ci = Math.max(0, Math.min(n - 1, state.kfIdx));
    const px = X(ci);
    ctx.strokeStyle = "#fff8e7";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px, pad.t); ctx.lineTo(px, pad.t + ph); ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, Y(cs[ci].ratio), 3.8, 0, Math.PI * 2);
    ctx.fillStyle = "#5cc8e0";
    ctx.fill();
    ctx.strokeStyle = "#0b131d";
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // current value label
    const lbl = t.convLabel + " " + fmtNum(cs[ci].ratio, 2);
    ctx.font = "11px Inter, sans-serif";
    const tw = ctx.measureText(lbl).width;
    ctx.textAlign = "left";
    const lx = px + 8 + tw > pad.l + pw ? px - 8 - tw : px + 8;
    ctx.fillStyle = "#e6f6fb";
    ctx.fillText(lbl, lx, pad.t + 11);
  }

  function convIndexAt(canvas, clientX) {
    const g = canvas.__evGeom;
    const rect = canvas.getBoundingClientRect();
    const n = nFrames();
    if (!g || !rect.width || n < 2) return 0;
    const x = (clientX - rect.left) * (g.w / rect.width);
    const f = Math.max(0, Math.min(1, (x - g.padL) / g.plotW));
    return Math.round(f * (n - 1));
  }

  // ---------------------------------------------------------------- frame (scrubber-synced)
  function renderFrame() {
    if (!state.cmp) return;
    const t = T().evolution;
    const n = nFrames();
    const k = Math.max(0, Math.min(n - 1, state.kfIdx));
    state.kfIdx = k;
    $("evYearLabel").textContent = t.year + " " + fmtInt(yearAt(k));
    const sc = $("evYearScrubber");
    if (sc) { sc.max = String(n - 1); sc.value = String(k); }
    $("evPlayPauseBtn").textContent = state.playing ? t.pause : t.play;
    drawPca();
    drawConvergence();
    renderDrift();
    highlightChronicle();
  }

  // ---------------------------------------------------------------- 7-axis drift
  function renderDrift() {
    const wrap = $("evDriftRows");
    if (!wrap || !state.cmp) return;
    const t = T().evolution;
    const vh = state.cmp.adaptive.evolution.vecHistory;
    const k = state.kfIdx;
    const meanAt = (idx) => {
      const vecs = vh[idx].vectors;
      const acc = [0, 0, 0, 0, 0, 0, 0];
      let c = 0;
      for (let L = 0; L < 4; L++) if (vecs[L]) { c++; for (let a = 0; a < 7; a++) acc[a] += vecs[L][a]; }
      return c ? acc.map((v) => v / c) : null;
    };
    const start = meanAt(0);
    const cur = meanAt(k) || meanAt(0);
    const end = meanAt(vh.length - 1) || cur;
    wrap.innerHTML = "";
    for (let a = 0; a < 7; a++) {
      const row = document.createElement("div");
      row.className = "ev-drift-row";
      const d = cur[a] - start[a];
      const lo = Math.min(start[a], cur[a]) * 100;
      const hi = Math.max(start[a], cur[a]) * 100;
      row.innerHTML =
        "<span class=\"ev-drift-name\">" + axisName(AXIS_NAMES[a]) + "</span>" +
        "<span class=\"ev-drift-track\">" +
        "<i class=\"ev-drift-seg\" style=\"left:" + lo.toFixed(1) + "%;width:" + Math.max(0.6, hi - lo).toFixed(1) + "%\"></i>" +
        "<i class=\"ev-drift-end\" style=\"left:" + (end[a] * 100).toFixed(1) + "%\"></i>" +
        "<i class=\"ev-drift-start\" style=\"left:" + (start[a] * 100).toFixed(1) + "%\"></i>" +
        "<i class=\"ev-drift-now\" style=\"left:" + (cur[a] * 100).toFixed(1) + "%\"></i>" +
        "</span>" +
        "<span class=\"ev-drift-val\">" + fmtNum(start[a], 2) + " → " + fmtNum(cur[a], 2) +
        " <em class=\"" + (d > 0.005 ? "cf-pos" : d < -0.005 ? "cf-neg" : "") + "\">" + fmtSigned(d, 2) + "</em></span>";
      wrap.appendChild(row);
    }
    $("evDriftSub").textContent = tpl(t.driftSub, { yr: fmtInt(yearAt(k)) });
  }

  // ---------------------------------------------------------------- comparison table
  function renderCompareTable() {
    const cmp = state.cmp;
    const tbody = $("evCmpBody");
    if (!cmp || !tbody) return;
    const t = T().evolution;
    tbody.innerHTML = "";
    const surv = (f, a) => {
      if (f && a) return t.survBoth;
      if (!f && a) return t.survSaved;
      if (f && !a) return t.survLost;
      return t.survNone;
    };
    const cls = (v, eps) => (v > eps ? "cf-pos" : v < -eps ? "cf-neg" : "");
    for (const r of cmp.lineageDeltas) {
      const L = r.lineageId;
      const tr = document.createElement("tr");
      const dot = "<span class=\"dot\" style=\"background:" + LINEAGE_META[L].color + "\"></span>";
      const sCls = !r.survivedFrozen && r.survivedAdaptive ? "cf-pos" : r.survivedFrozen && !r.survivedAdaptive ? "cf-neg" : "";
      tr.innerHTML =
        "<td>" + dot + lineageName(L) + "</td>" +
        "<td class=\"num " + cls(r.finalAreaDelta, 0.005) + "\">" + pctSigned(r.finalAreaDelta, 1) + "</td>" +
        "<td class=\"num " + cls(r.meanAreaDelta, 0.005) + "\">" + pctSigned(r.meanAreaDelta, 1) + "</td>" +
        "<td class=\"num " + cls(r.happyDelta, 0.0005) + "\">" + fmtSigned(r.happyDelta, 3) + "</td>" +
        "<td class=\"num " + cls(r.wealthDelta, 0.005) + "\">" + fmtSigned(r.wealthDelta, 2) + "</td>" +
        "<td class=\"num\">" + fmtNum(r.driftL2, 3) + "</td>" +
        "<td class=\"" + sCls + "\">" + surv(r.survivedFrozen, r.survivedAdaptive) + "</td>";
      tbody.appendChild(tr);
    }
  }

  // ---------------------------------------------------------------- constitution chronicle
  function renderChronicle() {
    const ul = $("evChronList");
    if (!ul || !state.cmp) return;
    const t = T().evolution;
    const e = state.cmp.adaptive.evolution;
    ul.innerHTML = "";
    const evs = e.events;
    const total = e.totalReforms + e.totalRevolutions;
    $("evChronCount").textContent = evs.length < total
      ? tpl(t.chronCountCapped, { n: fmtInt(evs.length), total: fmtInt(total) })
      : tpl(t.chronCount, { n: fmtInt(evs.length) });
    if (!evs.length) {
      const li = document.createElement("li");
      li.className = "muted ev-chron-empty";
      li.textContent = state.mode === "frozen" || state.rate === 0 ? t.chronNoneFrozen : t.chronNone;
      ul.appendChild(li);
      return;
    }
    evs.forEach((ev, i) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ev-chron-item ev-kind-" + ev.kind;
      btn.dataset.year = String(ev.year);
      btn.dataset.idx = String(i);
      const L = ev.lineageId;
      const dot = L >= 0 && L < 4 ? "<span class=\"dot\" style=\"background:" + LINEAGE_META[L].color + "\"></span>" : "";
      let who = L >= 0 && L < 4 ? lineageName(L) : "—";
      if (ev.kind === "imitation" && ev.peerLineageId >= 0 && ev.peerLineageId < 4) who += " ← " + lineageName(ev.peerLineageId);
      const kindLbl = t.kinds[ev.kind] || ev.kind;
      const extra = ev.kind === "revolution" && ev.axesChanged ? " · " + tpl(t.axesChanged, { n: fmtInt(ev.axesChanged) }) : "";
      btn.innerHTML =
        "<span class=\"ev-chron-year\">" + t.year + " " + fmtInt(ev.year) + "</span>" +
        "<span class=\"ev-chron-kind\">" + kindLbl + "</span>" +
        "<span class=\"ev-chron-who\">" + dot + who + "</span>" +
        "<span class=\"ev-chron-delta\">" + axisName(ev.axis) + " " + fmtNum(ev.from, 2) + " → " + fmtNum(ev.to, 2) +
        " (" + fmtSigned(ev.delta, 2) + ")" + extra + "</span>";
      btn.title = t.chronJump;
      btn.addEventListener("click", () => {
        state.playing = false;
        state.kfIdx = Math.max(0, Math.min(nFrames() - 1, Math.round(ev.year / 50)));
        renderFrame();
      });
      li.appendChild(btn);
      ul.appendChild(li);
    });
    highlightChronicle();
  }

  function highlightChronicle() {
    const ul = $("evChronList");
    if (!ul) return;
    const yr = yearAt(state.kfIdx);
    let last = null;
    for (const btn of ul.querySelectorAll(".ev-chron-item")) {
      const y = Number(btn.dataset.year);
      const past = y <= yr;
      btn.classList.toggle("ev-future", !past);
      btn.classList.remove("ev-current");
      if (past) last = btn;
    }
    if (last && state.kfIdx < nFrames() - 1) last.classList.add("ev-current");
  }

  // ---------------------------------------------------------------- ensemble
  function updateEnsProgress(done, total, show) {
    const wrap = $("evEnsProgressWrap");
    const bar = $("evEnsProgressBar");
    const txt = $("evEnsProgressText");
    const btn = $("evEnsRunBtn");
    if (wrap) wrap.hidden = !show;
    if (bar) bar.style.width = total > 0 ? (Math.round((done / total) * 100) + "%") : "0%";
    if (txt) txt.textContent = tpl(T().evolution.ensRunning, { done: fmtInt(done), total: fmtInt(total) });
    if (btn) btn.disabled = !!show;
  }

  function runChunkedEnsemble() {
    if (!state.island || !getPresets()) return;
    const nSeeds = Math.max(4, Math.min(24, parseInt($("evEnsSeedsSelect")?.value, 10) || 8));
    const runId = ++state.ensRunId;
    state.ensRunning = true;
    state.ensemble = null;
    const res = $("evEnsResults");
    if (res) res.hidden = true;
    updateEnsProgress(0, nSeeds, true);

    const island = state.island;
    const baseCfg = buildBaseConfig(island);
    const evoCfg = currentEvoConfig();
    const mode = state.mode;
    const rate = evoCfg.rate;
    const baseSeed = state.seed >>> 0;

    const happyDiffs = [], survDiffs = [], convRatios = [];
    let winnerFlips = 0;
    const attractorAcc = [0, 0, 0, 0, 0, 0, 0];
    let attractorSamples = 0;
    const startAcc = [0, 0, 0, 0, 0, 0, 0];
    let startSamples = 0;
    const lineageAreaDiffs = [[], [], [], []];
    let i = 0;

    // Same seed schedule as runEvolutionEnsemble(): baseSeed + i * 137
    function step() {
      if (runId !== state.ensRunId) return;
      const cfg = { ...baseCfg, seed: (baseSeed + i * 137) >>> 0, recordKeyframes: false };
      const cmp = compareFrozenVsAdaptive(island, cfg, evoCfg);
      happyDiffs.push(cmp.summary.islandHappyDelta);
      survDiffs.push(cmp.summary.survivorsDelta);
      convRatios.push(cmp.summary.convergenceRatioEnd);
      if (cmp.summary.winnerFlipped) winnerFlips++;
      for (let L = 0; L < 4; L++) {
        lineageAreaDiffs[L].push(cmp.lineageDeltas[L].meanAreaDelta);
        const fv = cmp.adaptive.evolution.finalVectors[L];
        if (fv) { for (let k = 0; k < 7; k++) attractorAcc[k] += fv[k]; attractorSamples++; }
        const iv = cmp.adaptive.evolution.initialVectors[L];
        if (iv) { for (let k = 0; k < 7; k++) startAcc[k] += iv[k]; startSamples++; }
      }
      i++;
      updateEnsProgress(i, nSeeds, true);
      if (i < nSeeds) {
        setTimeout(step, 0);
        return;
      }
      state.ensemble = {
        nSeeds,
        mode,
        rate,
        winnerFlipRate: +(winnerFlips / Math.max(1, nSeeds)).toFixed(3),
        islandHappyDelta: pairedStats(happyDiffs),
        survivorsDelta: pairedStats(survDiffs),
        convergenceRatio: pairedStats(convRatios),
        attractorCentroid: attractorSamples > 0 ? attractorAcc.map((v) => +(v / attractorSamples).toFixed(4)) : [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
        startMean: startSamples > 0 ? startAcc.map((v) => +(v / startSamples).toFixed(4)) : [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
        attractorSamples,
        lineageMeanAreaDelta: [0, 1, 2, 3].map((L) => ({ lineageId: L, ...pairedStats(lineageAreaDiffs[L]) })),
      };
      state.ensRunning = false;
      updateEnsProgress(nSeeds, nSeeds, false);
      renderEnsemble();
    }
    setTimeout(step, 0);
  }

  const ang0 = (a) => -Math.PI / 2 + (a / 7) * Math.PI * 2;

  function drawRadar() {
    const canvas = $("evRadarCanvas");
    const ens = state.ensemble;
    if (!canvas || !ens) return;
    const t = T().evolution;
    const { ctx, w, h } = prepCanvas(canvas);
    const narrow = w < 400;
    const nameFont = (narrow ? "10px" : "11px") + " Inter, sans-serif";
    const labels = [];
    let leftNeed = 0, rightNeed = 0;
    for (let a = 0; a < 7; a++) {
      const name = narrow ? axisShort(AXIS_NAMES[a]) : axisName(AXIS_NAMES[a]);
      const val = fmtNum(ens.startMean[a], 2) + " → " + fmtNum(ens.attractorCentroid[a], 2);
      ctx.font = nameFont;
      const wn = ctx.measureText(name).width;
      ctx.font = MONO;
      const wv = ctx.measureText(val).width;
      const lw = Math.max(wn, wv);
      const c = ang0(a) !== undefined ? Math.cos(ang0(a)) : 0;
      labels.push({ name, val, lw });
      if (c < -0.3) leftNeed = Math.max(leftNeed, lw);
      else if (c > 0.3) rightNeed = Math.max(rightNeed, lw);
      else { leftNeed = Math.max(leftNeed, lw / 2); rightNeed = Math.max(rightNeed, lw / 2); }
    }
    const mL = leftNeed + 12, mR = rightNeed + 12;
    const cx = mL + Math.max(40, w - mL - mR) / 2, cy = h / 2 + 4;
    const R = Math.max(30, Math.min((w - mL - mR) / 2, h / 2 - 32));
    const ang = (a) => -Math.PI / 2 + (a / 7) * Math.PI * 2;
    const pt = (a, v) => [cx + Math.cos(ang(a)) * R * Math.max(0, Math.min(1, v)), cy + Math.sin(ang(a)) * R * Math.max(0, Math.min(1, v))];

    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1;
    ctx.font = MONO;
    for (const ring of [0.25, 0.5, 0.75, 1]) {
      ctx.beginPath();
      for (let a = 0; a <= 7; a++) {
        const [x, y] = pt(a % 7, ring);
        if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = "#7f93a8";
    ctx.textAlign = "left";
    ctx.fillText(fmtNum(0.5, 1), cx + 3, cy - R * 0.5 + 3);
    ctx.fillText(fmtNum(1, 1), cx + 3, cy - R + 3);

    for (let a = 0; a < 7; a++) {
      const [x, y] = pt(a, 1);
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke();
      const c = Math.cos(ang(a)), s = Math.sin(ang(a));
      const lx = cx + c * (R + 8), ly = cy + s * (R + 8);
      ctx.font = nameFont;
      ctx.fillStyle = "#c9d6e3";
      ctx.textAlign = c > 0.3 ? "left" : c < -0.3 ? "right" : "center";
      const baseY = s < -0.8 ? ly - 2 : s > 0.8 ? ly + 10 : ly + 4;
      ctx.fillText(labels[a].name, lx, baseY - 5);
      ctx.font = MONO;
      ctx.fillStyle = "#9fb3c8";
      ctx.fillText(labels[a].val, lx, baseY + 7);
    }

    const poly = (vals, stroke, fill, dash) => {
      ctx.save();
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      for (let a = 0; a <= 7; a++) {
        const [x, y] = pt(a % 7, vals[a % 7]);
        if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      for (let a = 0; a < 7; a++) {
        const [x, y] = pt(a, vals[a]);
        ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fillStyle = stroke; ctx.fill();
      }
    };
    poly(ens.startMean, "#98abc0", "rgba(152,171,192,0.10)", [5, 3]);
    poly(ens.attractorCentroid, "#f5b95b", "rgba(245,185,91,0.18)", null);
    void t;
  }

  function renderEnsemble() {
    const ens = state.ensemble;
    const resCard = $("evEnsResults");
    if (!resCard) return;
    if (!ens) { resCard.hidden = true; return; }
    resCard.hidden = false;
    const t = T().evolution;
    const conv = ens.convergenceRatio;
    let convKey = "mixed";
    if (conv.ciHigh < 1) convKey = "convergence";
    else if (conv.ciLow > 1) convKey = "divergence";
    const hp = ens.islandHappyDelta;
    let adaptKey = "adaptNeutral";
    if (hp.ciLow > 0) adaptKey = "adaptGain";
    else if (hp.ciHigh < 0) adaptKey = "adaptLoss";
    if (ens.mode === "frozen" || ens.rate === 0) adaptKey = "adaptFrozen";
    const verdEl = $("evEnsVerdict");
    verdEl.textContent = t.verdicts[convKey] + " · " + t.verdicts[adaptKey];
    verdEl.className = "cf-verdict ev-verdict-" + convKey;
    $("evEnsSummary").textContent = tpl(t.ensSummary, {
      n: fmtInt(ens.nSeeds),
      mode: t.modes[ens.mode] || ens.mode,
      rate: fmtNum(ens.rate, 2),
      c: fmtNum(conv.mean, 2),
      clo: fmtNum(conv.ciLow, 2),
      chi: fmtNum(conv.ciHigh, 2),
      wf: fmtPct(ens.winnerFlipRate, 0),
      h: fmtSigned(hp.mean, 3),
      hlo: fmtSigned(hp.ciLow, 3),
      hhi: fmtSigned(hp.ciHigh, 3),
    });
    drawRadar();
    const leg = $("evRadarLegend");
    if (leg) {
      leg.innerHTML = "<span class=\"ev-leg-chip\"><i class=\"ev-sw ev-sw-radar-start\"></i>" + t.radarStart + "</span>" +
        "<span class=\"ev-leg-chip\"><i class=\"ev-sw ev-sw-radar-attr\"></i>" + t.radarAttr + "</span>";
    }

    const tbody = $("evEnsBody");
    tbody.innerHTML = "";
    const sig = (st) => (st.ciLow > 0 && st.ciHigh > 0) || (st.ciLow < 0 && st.ciHigh < 0);
    const rows = [
      { label: t.ensRowConv, st: conv, fmt: (v) => fmtNum(v, 3), sfmt: (v) => fmtNum(v, 3), color: "" },
      { label: t.ensRowHappy, st: hp, fmt: (v) => fmtSigned(v, 3), sfmt: (v) => fmtSigned(v, 3), color: "" },
      { label: t.ensRowSurv, st: ens.survivorsDelta, fmt: (v) => fmtSigned(v, 2), sfmt: (v) => fmtSigned(v, 2), color: "" },
    ];
    for (const r of rows) {
      const tr = document.createElement("tr");
      const c = sig(r.st) ? (r.st.mean > 0 ? "cf-pos" : "cf-neg") : "";
      tr.innerHTML =
        "<td>" + r.label + "</td>" +
        "<td class=\"num " + c + "\">" + r.fmt(r.st.mean) + "</td>" +
        "<td class=\"num\">[" + r.sfmt(r.st.ciLow) + "; " + r.sfmt(r.st.ciHigh) + "]</td>" +
        "<td class=\"num\">" + fmtInt(r.st.pos) + " / " + fmtInt(r.st.neg) + "</td>" +
        "<td>" + (sig(r.st) ? t.sigYes : t.sigNo) + "</td>";
      tbody.appendChild(tr);
    }
    {
      const tr = document.createElement("tr");
      tr.innerHTML =
        "<td>" + t.ensRowFlip + "</td>" +
        "<td class=\"num\">" + fmtPct(ens.winnerFlipRate, 0) + "</td>" +
        "<td class=\"num\">—</td>" +
        "<td class=\"num\">" + fmtInt(Math.round(ens.winnerFlipRate * ens.nSeeds)) + " / " + fmtInt(ens.nSeeds) + "</td>" +
        "<td>—</td>";
      tbody.appendChild(tr);
    }
    const lb = $("evEnsLineageBody");
    if (lb) {
      lb.innerHTML = "";
      for (const lr of ens.lineageMeanAreaDelta) {
        const L = lr.lineageId;
        const tr = document.createElement("tr");
        const dot = "<span class=\"dot\" style=\"background:" + LINEAGE_META[L].color + "\"></span>";
        const c = sig(lr) ? (lr.mean > 0 ? "cf-pos" : "cf-neg") : "";
        tr.innerHTML =
          "<td>" + dot + lineageName(L) + "</td>" +
          "<td class=\"num " + c + "\">" + pctSigned(lr.mean, 1) + "</td>" +
          "<td class=\"num\">[" + pctSigned(lr.ciLow, 1) + "; " + pctSigned(lr.ciHigh, 1) + "]</td>" +
          "<td class=\"num\">" + fmtInt(lr.pos) + " / " + fmtInt(lr.neg) + "</td>";
        lb.appendChild(tr);
      }
    }
  }

  function renderAll() {
    syncControls();
    if (!state.cmp) return;
    renderKpis();
    renderPcaInfo();
    renderFrame();
    renderCompareTable();
    renderChronicle();
    if (state.ensemble) renderEnsemble();
  }

  // ---------------------------------------------------------------- events
  function bindEvents() {
    $("evTopoSelect")?.addEventListener("change", (e) => {
      state.topo = e.target.value;
      state.userTopo = true;
      runSingle();
    });
    $("evSeedInput")?.addEventListener("change", (e) => {
      state.seed = Math.max(1, Math.min(999999, parseInt(e.target.value, 10) || 2026));
      e.target.value = String(state.seed);
      state.userSeed = true;
      runSingle();
    });
    $("evNewSeedBtn")?.addEventListener("click", () => {
      state.seed = 1 + Math.floor(Math.random() * 99999);
      state.userSeed = true;
      const inp = $("evSeedInput");
      if (inp) inp.value = String(state.seed);
      runSingle();
    });
    $("evModeSelect")?.addEventListener("change", (e) => {
      state.mode = EVO_MODES.includes(e.target.value) ? e.target.value : "pragmatic";
      runSingle();
    });
    $("evRateSlider")?.addEventListener("input", (e) => {
      state.rate = Math.max(0, Math.min(1, Number(e.target.value) || 0));
      if ($("evRateVal")) $("evRateVal").textContent = fmtNum(state.rate, 2);
    });
    $("evRateSlider")?.addEventListener("change", () => runSingle());
    $("evIntervalSelect")?.addEventListener("change", (e) => {
      state.interval = Math.max(5, Math.min(100, parseInt(e.target.value, 10) || 20));
      runSingle();
    });
    $("evThresholdSlider")?.addEventListener("input", (e) => {
      state.revThreshold = Math.max(0.25, Math.min(0.65, Number(e.target.value) || 0.48));
      if ($("evThresholdVal")) $("evThresholdVal").textContent = fmtNum(state.revThreshold, 2);
    });
    $("evThresholdSlider")?.addEventListener("change", () => runSingle());
    $("evRunBtn")?.addEventListener("click", () => runSingle());

    $("evPlayPauseBtn")?.addEventListener("click", () => {
      if (!state.cmp) return;
      if (!state.playing && state.kfIdx >= nFrames() - 1) state.kfIdx = 0;
      state.playing = !state.playing;
      state.acc = 0;
      renderFrame();
    });
    $("evResetBtn")?.addEventListener("click", () => {
      state.playing = false;
      state.kfIdx = 0;
      renderFrame();
    });
    $("evYearScrubber")?.addEventListener("input", (e) => {
      if (!state.cmp) return;
      state.playing = false;
      state.kfIdx = Math.max(0, Math.min(nFrames() - 1, parseInt(e.target.value, 10) || 0));
      renderFrame();
    });

    const conv = $("evConvCanvas");
    if (conv) {
      const scrub = (clientX) => {
        if (!state.cmp) return;
        state.playing = false;
        state.kfIdx = convIndexAt(conv, clientX);
        renderFrame();
      };
      conv.addEventListener("pointerdown", (e) => {
        convScrubbing = true;
        try { conv.setPointerCapture(e.pointerId); } catch {}
        scrub(e.clientX);
      });
      conv.addEventListener("pointermove", (e) => { if (convScrubbing) scrub(e.clientX); });
      const stop = () => { convScrubbing = false; };
      conv.addEventListener("pointerup", stop);
      conv.addEventListener("pointercancel", stop);
    }
    $("evEnsRunBtn")?.addEventListener("click", runChunkedEnsemble);
  }

  return {
    init() {
      if (state.initialized) return;
      state.initialized = true;
      bindEvents();
      syncFromApp();
      syncControls();
    },
    onShow() {
      syncFromApp();
      if (state.dirty || !state.cmp) runSingle();
      else renderAll();
    },
    onLangChange() {
      if (!state.initialized) return;
      if (state.cmp && document.getElementById("tab-evolution")?.classList.contains("active")) renderAll();
      else syncControls();
    },
    onResize() {
      if (state.cmp) { drawPca(); drawConvergence(); }
      if (state.ensemble) drawRadar();
    },
    onCustomIslandUpdated() {
      syncTopoOptions();
      if (state.topo === "custom") state.dirty = true;
    },
    stopPlayback() {
      state.playing = false;
    },
    tick(dtSec) {
      if (!state.playing || !state.cmp) return;
      state.acc += dtSec * 10;
      if (state.acc >= 1) {
        const steps = Math.floor(state.acc);
        state.acc -= steps;
        state.kfIdx += steps;
        if (state.kfIdx >= nFrames() - 1) {
          state.kfIdx = nFrames() - 1;
          state.playing = false;
        }
        renderFrame();
      }
    },
    // for tests / debugging
    _state: state,
  };
}
