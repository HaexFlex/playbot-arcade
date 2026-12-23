// Inselkronik v2.8 - Tab 15: Netzwerk & Grenzen (Network & Borders)
// Non-invasive over PHASE3_FREEZE; uses sim/topology_percolation_v2.mjs and sim/island_gen.mjs read-only.
// 0 ideology branches, 0 Eszett.
import {
  TOPOLOGY_PRESETS,
  analyzeTopologyRun,
  pearsonCorr,
  spearmanCorr,
} from "./sim/topology_percolation_v2.mjs";
import { generateIsland } from "./sim/island_gen.mjs";
import { LINEAGE_META } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const tpl = (s, vars) => String(s || "").replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ""));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const TOPOS = ["continent", "twin_islands", "ring_atoll", "resource_bottleneck", "sym_continent"];
const SEED_STRIDE = 1009; // identical to sim/topology_percolation_v2.mjs
const SPAN_THRESHOLD = 0.78; // identical to sim/topology_percolation_v2.mjs
export const TOPO_DEFAULT_SEED = 42;
const LAYERS = ["flips", "betweenness"];
const TS_METRICS = ["giant", "components", "span"];

const COL = {
  grid: "rgba(255,255,255,0.07)",
  axis: "#9fb0c2",
  bg: "#0c141f",
  collapse: "#ff7a6b",
  spanThr: "rgba(255,255,255,0.45)",
  choke: "#5cc8e0",
  sel: "#ffffff",
};
const FONT = "system-ui, sans-serif";

// Sequential colour ramps (low -> high)
const RAMP_FLIPS = [[18, 28, 48], [52, 58, 120], [128, 62, 140], [206, 84, 96], [246, 160, 70], [255, 236, 150]];
const RAMP_BETW = [[16, 30, 46], [24, 70, 100], [30, 120, 140], [70, 180, 170], [170, 225, 190], [245, 250, 220]];

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function ramp(stops, t) {
  const u = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(u));
  const f = u - i;
  const a = stops[i], b = stops[i + 1];
  return [Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f)];
}
const rgb = (c) => "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")";

function hexRgb(hex) {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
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

// Distinct tick labels: increase decimals until all labels differ.
function distinctLabels(vals, fmt, startDec = 1) {
  for (let d = startDec; d <= 6; d++) {
    const out = vals.map((v) => fmt(v, d));
    if (new Set(out).size === out.length) return out;
  }
  return vals.map((v) => fmt(v, 6));
}

export function createTopology(deps) {
  const { T, fmtNum, fmtPct, fmtInt, fmtSigned, lineageName, getPresets } = deps;

  const state = {
    inited: false,
    dirty: true,
    topo: "continent",
    seed: TOPO_DEFAULT_SEED,
    mode: "fast",
    layer: "flips",
    tsMetric: "giant",
    run: null,
    island: null,
    raster: null,
    runMs: 0,
    hoverProv: -1,
    selProv: -1,
    ens: null,
    ensMs: 0,
    ensRunning: false,
    ensProgress: 0,
    jobRun: 0,
    jobEns: 0,
  };

  const E = () => T().topoNet || {};
  const isDe = () => document.documentElement.lang === "de-CH";
  const sec = () => $("tab-topology");
  function topoName(topo) {
    return (T().topologies && T().topologies[topo]) || topo;
  }
  function linColor(L) {
    return LINEAGE_META[L] ? LINEAGE_META[L].color : "#8795a6";
  }
  function linName(L) {
    return lineageName(L);
  }
  function modeName(m) {
    const p = E();
    return m === "deep" ? (p.modeDeep || "Deep (N=24)") : (p.modeFast || "Fast (N=12)");
  }
  function layerName(l) {
    const p = E();
    return l === "betweenness" ? (p.layerBetweenness || "Betweenness centrality") : (p.layerFlips || "Flip-count shatterbelt");
  }
  function presets() {
    const pd = getPresets();
    return pd && pd.presets ? pd.presets : pd;
  }
  function vectors() {
    return presets().slice(0, 4).map((p) => p.vector);
  }

  // ---------------- selects ----------------
  function populateSelects() {
    const p = E();
    const topoSel = $("topoTopo");
    if (topoSel) {
      for (const o of topoSel.querySelectorAll("option")) o.textContent = topoName(o.value);
      topoSel.value = state.topo;
    }
    const modeSel = $("topoMode");
    if (modeSel) {
      for (const o of modeSel.querySelectorAll("option")) o.textContent = o.value === "deep" ? p.modeDeep : p.modeFast;
      modeSel.value = state.mode;
    }
    const laySel = $("topoLayer");
    if (laySel) {
      for (const o of laySel.querySelectorAll("option")) o.textContent = layerName(o.value);
      laySel.value = state.layer;
    }
    const tsSel = $("topoTsMetric");
    if (tsSel) {
      for (const o of tsSel.querySelectorAll("option")) {
        o.textContent = ({ giant: p.tsGiant, components: p.tsComponents, span: p.tsSpan })[o.value] || o.value;
      }
      tsSel.value = state.tsMetric;
    }
    if ($("topoSeed")) $("topoSeed").value = String(state.seed);
  }

  // ================= Single run =================
  function buildRaster(island) {
    const R = island.rasterSize;
    const own = island.ownerRaster;
    const provAt = new Int16Array(R * R);
    for (let y = 0; y < R; y++) {
      for (let x = 0; x < R; x++) {
        const i = y * R + x;
        provAt[i] = own[i];
      }
    }
    const border = new Uint8Array(R * R);
    const coast = new Uint8Array(R * R);
    for (let y = 0; y < R; y++) {
      for (let x = 0; x < R; x++) {
        const i = y * R + x;
        const p = provAt[i];
        if (p < 0) continue;
        const nb = [x > 0 ? provAt[i - 1] : -1, x < R - 1 ? provAt[i + 1] : -1, y > 0 ? provAt[i - R] : -1, y < R - 1 ? provAt[i + R] : -1];
        if (nb.some((q) => q < 0)) coast[i] = 1;
        else if (nb.some((q) => q !== p)) border[i] = 1;
      }
    }
    return { R, provAt, border, coast };
  }

  function runSingle() {
    const jobId = ++state.jobRun;
    const s = sec();
    if (s) s.dataset.topoRunDone = "0";
    if ($("topoStatus")) $("topoStatus").textContent = E().statusRunning || "Computing ...";
    setTimeout(() => {
      if (jobId !== state.jobRun) return;
      const t0 = performance.now();
      const island = generateIsland(state.topo, state.seed);
      const run = analyzeTopologyRun({ topology: state.topo, seed: state.seed, presetVectors: vectors(), island });
      state.runMs = performance.now() - t0;
      state.island = island;
      state.raster = buildRaster(island);
      state.run = run;
      state.hoverProv = -1;
      state.selProv = -1;
      renderSingle();
      if (s) s.dataset.topoRunDone = "1";
      if ($("topoStatus")) $("topoStatus").textContent = tpl(E().statusRun, { topo: topoName(state.topo), seed: fmtInt(state.seed), ms: fmtInt(state.runMs) });
    }, 0);
  }

  // ================= Multi-seed ensemble (chunked per seed, mirrors runTopologyEnsemble exactly) =================
  function runEnsemble() {
    const jobId = ++state.jobEns;
    const s = sec();
    if (s) s.dataset.topoEnsDone = "0";
    state.ensRunning = true;
    state.ensProgress = 0;
    const mode = state.mode === "deep" ? "deep" : "fast";
    const nSeeds = TOPOLOGY_PRESETS[mode].ensembleSeeds;
    const baseSeed = state.seed;
    const topology = state.topo;
    const pv = vectors();
    const sumInterface = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    const sumGiant = [0, 0, 0, 0], sumComp = [0, 0, 0, 0], sumCompact = [0, 0, 0, 0], sumSpanFrac = [0, 0, 0, 0];
    const everSpanCount = [0, 0, 0, 0], wins = [0, 0, 0, 0];
    const earlyChokePairs = [], finalSharePairs = [];
    const meanFlipCorr = { betweenness: 0, closeness: 0, elevation: 0, coast: 0, fertility: 0, ore: 0 };
    let totalShatterEvents = 0, shatteredCount = 0, lostSpanCount = 0, sumPeakFrag = 0;
    let sumBaselineFrag = 0, sumMeanFlips = 0, sumZeroFlipFrac = 0, sumBorderFrac = 0;
    const perSeed = [];
    const t0 = performance.now();
    let i = 0;
    renderEnsProgress();
    const r4 = (v) => (Number.isFinite(v) ? Number(v.toFixed(4)) : 0);
    const step = () => {
      if (jobId !== state.jobEns) return;
      if (i < nSeeds) {
        const seed = baseSeed + i * SEED_STRIDE;
        const run = analyzeTopologyRun({ topology, seed, presetVectors: pv });
        if (run.winnerLineage >= 0 && run.winnerLineage < 4) wins[run.winnerLineage]++;
        for (let a = 0; a < 4; a++) {
          const ls = run.lineageSummary[a];
          sumGiant[a] += ls.meanGiantShare;
          sumComp[a] += ls.meanComponents;
          sumCompact[a] += ls.meanCompactness;
          sumSpanFrac[a] += ls.spanFraction;
          if (ls.everSpanned) everSpanCount[a]++;
          earlyChokePairs.push(ls.earlyChokeShare);
          finalSharePairs.push(ls.finalShare);
          for (let b = 0; b < 4; b++) sumInterface[a][b] += run.avgInterfaceMatrix[a][b];
        }
        for (const k of Object.keys(meanFlipCorr)) meanFlipCorr[k] += run.flipCorrelations[k];
        sumMeanFlips += run.flipStats.meanFlips;
        sumZeroFlipFrac += run.flipStats.zeroFlipFraction;
        let bfSum = 0, fragSum = 0;
        for (let f = 0; f < run.borderFraction.length; f++) {
          bfSum += run.borderFraction[f];
          fragSum += run.fragmentationIndex[f];
        }
        sumBorderFrac += bfSum / Math.max(1, run.borderFraction.length);
        sumBaselineFrag += fragSum / Math.max(1, run.fragmentationIndex.length);
        for (const ev of run.shatterEvents) {
          totalShatterEvents++;
          if (ev.shattered) shatteredCount++;
          if (ev.lostSpanning) lostSpanCount++;
          sumPeakFrag += ev.peakFragmentation;
        }
        perSeed.push({ seed, winner: run.winnerLineage, events: run.shatterEvents.length });
        i++;
        state.ensProgress = i / nSeeds;
        renderEnsProgress();
        setTimeout(step, 0);
        return;
      }
      const meanInterfaceMatrix = sumInterface.map((row) => row.map((v) => r4(v / Math.max(1, nSeeds))));
      for (const k of Object.keys(meanFlipCorr)) meanFlipCorr[k] = r4(meanFlipCorr[k] / Math.max(1, nSeeds));
      const lineageStats = Array.from({ length: 4 }, (_, L) => ({
        lineage: L,
        winRate: r4(wins[L] / Math.max(1, nSeeds)),
        meanGiantShare: r4(sumGiant[L] / Math.max(1, nSeeds)),
        meanComponents: r4(sumComp[L] / Math.max(1, nSeeds)),
        meanCompactness: r4(sumCompact[L] / Math.max(1, nSeeds)),
        spanningRunRate: r4(everSpanCount[L] / Math.max(1, nSeeds)),
        meanSpanFraction: r4(sumSpanFrac[L] / Math.max(1, nSeeds)),
      }));
      state.ens = {
        topology, baseSeed, nSeeds, mode, perSeed, lineageStats, meanInterfaceMatrix,
        chokepointVictory: {
          pearsonR: r4(pearsonCorr(earlyChokePairs, finalSharePairs)),
          spearmanRho: r4(spearmanCorr(earlyChokePairs, finalSharePairs)),
          sampleSize: earlyChokePairs.length,
        },
        flipCorrelations: meanFlipCorr,
        globalStats: {
          meanFlipsPerProvince: r4(sumMeanFlips / Math.max(1, nSeeds)),
          meanZeroFlipFraction: r4(sumZeroFlipFrac / Math.max(1, nSeeds)),
          meanBorderFraction: r4(sumBorderFrac / Math.max(1, nSeeds)),
          meanBaselineFragmentation: r4(sumBaselineFrag / Math.max(1, nSeeds)),
        },
        collapseStats: {
          totalEvents: totalShatterEvents,
          eventsPerRun: r4(totalShatterEvents / Math.max(1, nSeeds)),
          shatteredFraction: r4(totalShatterEvents > 0 ? shatteredCount / totalShatterEvents : 0),
          lostSpanningFraction: r4(totalShatterEvents > 0 ? lostSpanCount / totalShatterEvents : 0),
          meanPeakFragmentation: r4(totalShatterEvents > 0 ? sumPeakFrag / totalShatterEvents : 0),
        },
      };
      state.ensMs = performance.now() - t0;
      state.ensRunning = false;
      renderEns();
      if (s) s.dataset.topoEnsDone = "1";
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

  // Truncate a label with ellipsis so it fits maxW.
  function fitText(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let s = text;
    while (s.length > 1 && ctx.measureText(s + "\u2026").width > maxW) s = s.slice(0, -1);
    return s + "\u2026";
  }

  // ================= Panel A: map =================
  function layerValue(run, i) {
    return state.layer === "betweenness" ? run.betweenness[i] : run.flipCount[i];
  }
  function layerMax(run) {
    if (state.layer === "betweenness") {
      let m = 0;
      for (const v of run.betweenness) if (v > m) m = v;
      return m > 0 ? m : 1;
    }
    return run.flipStats.maxFlips > 0 ? run.flipStats.maxFlips : 1;
  }
  function layerRamp() {
    return state.layer === "betweenness" ? RAMP_BETW : RAMP_FLIPS;
  }

  function drawMap() {
    const cv = $("topoMapCanvas");
    const run = state.run, ras = state.raster, isl = state.island;
    if (!cv || !run || !ras || !isl) return;
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 440;
    const { ctx, w, h, dpr } = setupCanvas(cv, narrow ? 340 : 460);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COL.bg;
    ctx.fillRect(0, 0, w, h);
    const legendH = 40;
    const side = Math.min(w - 8, h - legendH - 8);
    const ox = (w - side) / 2, oy = 4;
    const R = ras.R;
    // Render Voronoi raster into an offscreen 128x128 image, then scale with smoothing off.
    const off = document.createElement("canvas");
    off.width = R; off.height = R;
    const octx = off.getContext("2d");
    const img = octx.createImageData(R, R);
    const d = img.data;
    const mx = layerMax(run);
    const stops = layerRamp();
    const choke = new Uint8Array(run.nProvinces);
    for (const c of run.chokepointIndices) choke[c] = 1;
    const colors = [];
    for (let p = 0; p < run.nProvinces; p++) {
      const t = layerValue(run, p) / mx;
      // sqrt stretch makes low values distinguishable
      colors.push(ramp(stops, Math.sqrt(clamp(t, 0, 1))));
    }
    for (let y = 0; y < R; y++) {
      for (let x = 0; x < R; x++) {
        const i = y * R + x;
        const o4 = i * 4;
        const p = ras.provAt[i];
        if (p < 0) {
          d[o4] = 9; d[o4 + 1] = 22; d[o4 + 2] = 38; d[o4 + 3] = 255;
          continue;
        }
        let c = colors[p];
        if (ras.coast[i]) c = [Math.round(c[0] * 0.4 + 6), Math.round(c[1] * 0.4 + 10), Math.round(c[2] * 0.4 + 16)];
        else if (ras.border[i]) c = [Math.round(c[0] * 0.55), Math.round(c[1] * 0.55), Math.round(c[2] * 0.55)];
        d[o4] = c[0]; d[o4 + 1] = c[1]; d[o4 + 2] = c[2]; d[o4 + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, ox, oy, side, side);
    ctx.restore();

    // World coordinates span [-1, 1] across the raster (see sim/island_gen.mjs).
    const X = (px) => ox + ((isl.x[px] + 1) / 2) * side;
    const Y = (py) => oy + ((isl.y[py] + 1) / 2) * side;
    // Chokepoint rings (top 15 % betweenness)
    ctx.save();
    ctx.strokeStyle = state.layer === "betweenness" ? "rgba(255,122,107,0.95)" : "rgba(92,200,224,0.95)";
    ctx.lineWidth = narrow ? 1.2 : 1.6;
    const rr = narrow ? 3 : 4.2;
    for (const c of run.chokepointIndices) {
      ctx.beginPath();
      ctx.arc(X(c), Y(c), rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    // Selected / hovered province
    const mark = state.hoverProv >= 0 ? state.hoverProv : state.selProv;
    if (state.selProv >= 0) {
      ctx.save();
      ctx.strokeStyle = COL.sel;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(X(state.selProv), Y(state.selProv), rr + 3.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (mark >= 0 && mark !== state.selProv) {
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(X(mark), Y(mark), rr + 3.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Legend gradient bar
    const fs = narrow ? 10 : 11;
    const ly = oy + side + 8;
    const lw = Math.min(side, narrow ? side : 300);
    const lx = ox;
    const grad = ctx.createLinearGradient(lx, 0, lx + lw, 0);
    for (let k = 0; k <= 10; k++) grad.addColorStop(k / 10, rgb(ramp(stops, Math.sqrt(k / 10))));
    ctx.fillStyle = grad;
    ctx.fillRect(lx, ly, lw, 9);
    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.strokeRect(lx + 0.5, ly + 0.5, lw, 9);
    ctx.font = fs + "px " + FONT;
    ctx.fillStyle = COL.axis;
    ctx.textBaseline = "middle";
    const lo = state.layer === "betweenness" ? fmtNum(0, 2) : fmtInt(0);
    const hi = state.layer === "betweenness" ? fmtNum(mx, 3) : fmtInt(mx);
    ctx.textAlign = "left";
    ctx.fillText(lo, lx, ly + 20);
    ctx.textAlign = "right";
    ctx.fillText(hi, lx + lw, ly + 20);
    ctx.textAlign = "center";
    const midLab = layerName(state.layer);
    ctx.fillText(fitText(ctx, midLab, Math.max(20, lw - ctx.measureText(lo).width - ctx.measureText(hi).width - 16)), lx + lw / 2, ly + 20);
    void dpr;
    cv.dataset.side = String(side);
    cv.dataset.ox = String(ox);
    cv.dataset.oy = String(oy);
  }

  function provinceAtEvent(ev) {
    const cv = $("topoMapCanvas");
    const ras = state.raster;
    if (!cv || !ras) return -1;
    const rect = cv.getBoundingClientRect();
    const side = parseFloat(cv.dataset.side || "0"), ox = parseFloat(cv.dataset.ox || "0"), oy = parseFloat(cv.dataset.oy || "0");
    if (!(side > 0)) return -1;
    const px = ev.clientX - rect.left, py = ev.clientY - rect.top;
    const nx = (px - ox) / side, ny = (py - oy) / side;
    if (nx < 0 || nx >= 1 || ny < 0 || ny >= 1) return -1;
    const R = ras.R;
    return ras.provAt[Math.floor(ny * R) * R + Math.floor(nx * R)];
  }

  function renderInspect() {
    const run = state.run, isl = state.island;
    const box = $("topoInspect");
    if (!box || !run || !isl) return;
    const p = E();
    const i = state.hoverProv >= 0 ? state.hoverProv : state.selProv;
    if (i < 0) {
      box.innerHTML = '<span class="muted">' + esc(p.inspectHint || "Hover or tap a province to inspect it.") + "</span>";
      return;
    }
    const flips = run.flipCount[i];
    const rank = run.flipCount.filter((v) => v > flips).length + 1;
    const bRank = run.betweenness.filter((v) => v > run.betweenness[i]).length + 1;
    const choke = run.chokepointIndices.includes(i);
    const rows = [
      [p.insProvince || "Province", "#" + (i + 1)],
      [p.insFlips || "Owner changes", fmtInt(flips) + " · " + tpl(p.insRank || "rank {r} of {n}", { r: fmtInt(rank), n: fmtInt(run.nProvinces) })],
      [p.insBetweenness || "Betweenness", fmtNum(run.betweenness[i], 4) + " · " + tpl(p.insRank || "rank {r} of {n}", { r: fmtInt(bRank), n: fmtInt(run.nProvinces) })],
      [p.insCloseness || "Closeness", fmtNum(run.closeness[i], 3)],
      [p.insCoast || "Coast", fmtNum(isl.coast[i], 2)],
      [p.insElevation || "Elevation", fmtNum(isl.elevation[i], 2)],
      [p.insRole || "Role", flips === 0 ? (p.roleFortress || "core fortress (never changed owner)") : choke ? (p.roleChoke || "chokepoint (top 15 % betweenness)") : flips >= Math.max(2, run.flipStats.maxFlips * 0.6) ? (p.roleShatter || "shatterbelt") : (p.roleNormal || "ordinary province")],
    ];
    box.innerHTML = rows.map(([k, v]) => '<div class="topo-ins-row"><span class="muted">' + esc(k) + '</span><span class="topo-ins-val">' + esc(v) + "</span></div>").join("");
  }

  function renderMapLegend() {
    const el = $("topoMapLegend");
    if (!el) return;
    const p = E();
    const ring = state.layer === "betweenness" ? "rgba(255,122,107,0.95)" : COL.choke;
    el.innerHTML =
      '<span class="legend-item"><span class="topo-leg-ring" style="border-color:' + ring + '"></span>' + esc(p.legChoke || "Chokepoint (top 15 % betweenness)") + "</span>" +
      '<span class="legend-item"><span class="topo-leg-ring topo-leg-sel"></span>' + esc(p.legSelected || "Selected province") + "</span>" +
      '<span class="legend-item"><span class="muted">' + esc(state.layer === "betweenness" ? (p.legBetwScale || "Colour: low to high betweenness") : (p.legFlipScale || "Colour: 0 flips (fortress) to most flips (shatterbelt)")) + "</span></span>";
  }

  function renderKpis() {
    const run = state.run;
    if (!run) return;
    const p = E();
    const N = run.nProvinces;
    $("topoKpiFlips").textContent = fmtNum(run.flipStats.meanFlips, 2);
    $("topoKpiFlipsSub").textContent = tpl(p.kpiFlipsSub || "on average per province · maximum {max}", { max: fmtInt(run.flipStats.maxFlips) });
    const z = run.flipStats.zeroFlipProvinces;
    $("topoKpiFortress").textContent = fmtInt(z);
    $("topoKpiFortressSub").textContent = tpl(z === 1 ? (p.kpiFortressOne || "province never changed owner · of {n}") : (p.kpiFortressMany || "provinces never changed owner · of {n}"), { n: fmtInt(N) }) + " (" + fmtPct(run.flipStats.zeroFlipFraction, 1) + ")";
    const nc = run.chokepointIndices.length;
    $("topoKpiChoke").textContent = fmtInt(nc);
    $("topoKpiChokeSub").textContent = tpl(nc === 1 ? (p.kpiChokeOne || "chokepoint province · top 15 % of {n}") : (p.kpiChokeMany || "chokepoint provinces · top 15 % of {n}"), { n: fmtInt(N) });
    $("topoKpiCorr").textContent = fmtSigned(run.flipCorrelations.betweenness, 3);
    $("topoKpiCorrSub").textContent = tpl(p.kpiCorrSub || "coast r = {coast} · elevation r = {elev}", { coast: fmtSigned(run.flipCorrelations.coast, 3), elev: fmtSigned(run.flipCorrelations.elevation, 3) });
  }

  function renderShatterTable() {
    const run = state.run;
    const body = $("topoShatterBody");
    if (!run || !body) return;
    const p = E();
    body.innerHTML = run.topShatterbelts.map((t, k) => {
      const choke = run.chokepointIndices.includes(t.province);
      return '<tr data-prov="' + t.province + '"' + (t.province === state.selProv ? ' class="topo-row-sel"' : "") + ' tabindex="0">' +
        '<td class="num" data-label="' + esc(p.colRank || "Rank") + '">' + fmtInt(k + 1) + "</td>" +
        '<td data-label="' + esc(p.insProvince || "Province") + '">#' + (t.province + 1) + (choke ? ' <span class="topo-chip">' + esc(p.chipChoke || "chokepoint") + "</span>" : "") + "</td>" +
        '<td class="num" data-label="' + esc(p.colFlips || "Owner changes") + '">' + fmtInt(t.flips) + "</td>" +
        '<td class="num" data-label="' + esc(p.insBetweenness || "Betweenness") + '">' + fmtNum(t.betweenness, 4) + "</td>" +
        '<td class="num" data-label="' + esc(p.insCoast || "Coast") + '">' + fmtNum(t.coast, 2) + "</td>" +
        "</tr>";
    }).join("");
  }

  // ================= Panel B: time series =================
  function tsSeries(run, L) {
    const s = run.lineageSeries[L];
    if (state.tsMetric === "components") return s.components;
    if (state.tsMetric === "span") return s.spanRatio;
    return s.giantShare;
  }

  function drawSeries(ctx, xs, ys, shares, X, Y, color) {
    // Lines are faded where the ideology holds no province (metric undefined there).
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    for (let i = 1; i < ys.length; i++) {
      const alive = shares[i] > 0 && shares[i - 1] > 0;
      ctx.globalAlpha = alive ? 1 : 0.22;
      ctx.beginPath();
      ctx.moveTo(X(xs[i - 1]), Y(ys[i - 1]));
      ctx.lineTo(X(xs[i]), Y(ys[i]));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTimeSeries() {
    const cv = $("topoTsCanvas");
    const run = state.run;
    if (!cv || !run) return;
    const p = E();
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 440;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 300 : 360);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COL.bg;
    ctx.fillRect(0, 0, w, h);
    const fs = narrow ? 10 : 11;
    ctx.font = fs + "px " + FONT;
    ctx.textBaseline = "middle";
    const years = run.years;
    let hi = 1, integer = false;
    if (state.tsMetric === "components") {
      integer = true;
      hi = 1;
      for (let L = 0; L < 4; L++) for (const v of run.lineageSeries[L].components) if (v > hi) hi = v;
      hi = hi + 1; // headroom for the collapse labels above the plot
      if (hi < 4) hi = 4;
    } else {
      hi = 1.12; // headroom above 1.0 so lines and labels do not touch the frame
    }
    const lo = 0; // non-negative metrics: lower bound 0
    let tickVals;
    if (integer) {
      const stepI = Math.max(1, Math.ceil(hi / 5));
      tickVals = [];
      for (let v = 0; v <= hi; v += stepI) tickVals.push(v);
      hi = tickVals[tickVals.length - 1] < hi ? hi : tickVals[tickVals.length - 1];
    } else {
      tickVals = [0, 0.25, 0.5, 0.75, 1];
    }
    const labels = integer ? tickVals.map((v) => fmtInt(v)) : distinctLabels(tickVals, fmtNum, 2);
    const maxLW = Math.max(...labels.map((s) => ctx.measureText(s).width));
    const padL = Math.ceil(6 + fs + 6 + maxLW + 6);
    const lastTickW = ctx.measureText(fmtInt(years[years.length - 1])).width;
    const padR = Math.ceil(lastTickW / 2 + 8);
    const padT = 26;
    const padB = Math.ceil(fs + 8 + fs + 8);
    const ox = padL, oy = padT, pw = Math.max(40, w - padL - padR), ph = Math.max(40, h - padT - padB);
    const y0 = years[0], y1 = years[years.length - 1];
    const X = (yr) => ox + ((yr - y0) / (y1 - y0 || 1)) * pw;
    const Y = (v) => oy + ph - ((clamp(v, lo, hi) - lo) / (hi - lo || 1)) * ph;
    tickVals.forEach((v, i) => {
      const y = Y(v);
      ctx.strokeStyle = COL.grid;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + pw, y); ctx.stroke();
      ctx.fillStyle = COL.axis;
      ctx.textAlign = "right";
      ctx.fillText(labels[i], ox - 5, y);
    });
    const xt = narrow ? [0, 2500, 5000] : [0, 1000, 2000, 3000, 4000, 5000];
    ctx.textAlign = "center";
    ctx.fillStyle = COL.axis;
    for (const yr of xt) ctx.fillText(fmtInt(yr), X(yr), oy + ph + fs / 2 + 5);
    ctx.fillText(p.axisYear || "Year", ox + pw / 2, h - fs / 2 - 3);
    const yTitle = ({ giant: p.axisGiant, components: p.axisComponents, span: p.axisSpan })[state.tsMetric] || "";
    axisTitle(ctx, yTitle, fs / 2 + 2, oy + ph / 2);

    if (state.tsMetric === "span") {
      ctx.save();
      ctx.strokeStyle = COL.spanThr;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(ox, Y(SPAN_THRESHOLD)); ctx.lineTo(ox + pw, Y(SPAN_THRESHOLD)); ctx.stroke();
      ctx.restore();
      const lab = tpl(p.spanThreshold || "spanning threshold {v}", { v: fmtNum(SPAN_THRESHOLD, 2) });
      ctx.fillStyle = COL.axis;
      ctx.textAlign = "right";
      ctx.fillText(lab, ox + pw - 4, Y(SPAN_THRESHOLD) - fs / 2 - 3);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy - 2, pw, ph + 4);
    ctx.clip();
    for (let L = 0; L < 4; L++) drawSeries(ctx, years, tsSeries(run, L), run.lineageSeries[L].share, X, Y, linColor(L));
    ctx.restore();

    // collapse markers (hegemony collapse events), labels on two rows
    ctx.font = "bold " + fs + "px " + FONT;
    const placed = [];
    run.shatterEvents.forEach((ev, idx) => {
      const x = X(ev.peakYear);
      ctx.save();
      ctx.strokeStyle = COL.collapse;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x, oy); ctx.lineTo(x, oy + ph); ctx.stroke();
      ctx.restore();
      const lab = "Z" + (idx + 1);
      const lw = ctx.measureText(lab).width;
      const lx = clamp(x, ox + lw / 2, ox + pw - lw / 2);
      let row = 0;
      while (placed.some((q) => q.row === row && Math.abs(q.x - lx) < (q.w + lw) / 2 + 4) && row < 1) row++;
      placed.push({ x: lx, w: lw, row });
      ctx.fillStyle = COL.collapse;
      ctx.textAlign = "center";
      ctx.fillText(lab, lx, row === 0 ? 8 : 8 + fs + 1);
    });
    ctx.strokeStyle = "rgba(255,255,255,0.15)";
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + 0.5, oy + 0.5, pw, ph);
  }

  function renderTsLegend() {
    const el = $("topoTsLegend");
    if (!el || !state.run) return;
    const p = E();
    let html = "";
    for (let L = 0; L < 4; L++) html += '<span class="legend-item"><span class="topo-leg" style="--c:' + linColor(L) + '"></span>' + esc(linName(L)) + "</span>";
    const n = state.run.shatterEvents.length;
    html += '<span class="legend-item"><span class="topo-leg-vline" style="--c:' + COL.collapse + '"></span>' + esc(tpl(n === 1 ? (p.legCollapseOne || "Hegemony collapse (1 event)") : (p.legCollapseMany || "Hegemony collapse ({n} events)"), { n: fmtInt(n) })) + "</span>";
    html += '<span class="legend-item"><span class="topo-leg topo-leg-faded"></span>' + esc(p.legExtinct || "faded: ideology holds no province") + "</span>";
    if (state.tsMetric === "span") html += '<span class="legend-item"><span class="topo-leg topo-leg-dash" style="--c:' + COL.spanThr + '"></span>' + esc(tpl(p.spanThreshold || "spanning threshold {v}", { v: fmtNum(SPAN_THRESHOLD, 2) })) + "</span>";
    el.innerHTML = html;
  }

  function renderTsSummary() {
    const run = state.run;
    const el = $("topoTsSummary");
    if (!run || !el) return;
    const p = E();
    const w = run.winnerLineage;
    const ls = run.lineageSummary[w];
    const n = run.shatterEvents.length;
    const shattered = run.shatterEvents.filter((e) => e.shattered).length;
    const evTxt = n === 0 ? (p.tsNoCollapse || "no hegemony collapse") : tpl(n === 1 ? (p.tsCollapseOne || "1 hegemony collapse, {s} of them fragmented into several components") : (p.tsCollapseMany || "{n} hegemony collapses, {s} of them fragmented into several components"), { n: fmtInt(n), s: fmtInt(shattered) });
    el.textContent = tpl(p.tsSummary || "{topo} · seed {seed}: winner {win} with final share {share}; its mean giant-component share {giant}, mean {comp} components; {events}.", {
      topo: topoName(state.topo), seed: fmtInt(state.seed), win: linName(w), share: fmtPct(ls.finalShare, 1),
      giant: fmtPct(ls.meanGiantShare, 1), comp: fmtNum(ls.meanComponents, 2), events: evTxt,
    });
  }

  function renderCollapseTable() {
    const run = state.run;
    const body = $("topoCollapseBody");
    if (!run || !body) return;
    const p = E();
    if (!run.shatterEvents.length) {
      body.innerHTML = '<tr><td colspan="6" class="muted">' + esc(p.noCollapse || "No hegemony collapse detected in this run.") + "</td></tr>";
      return;
    }
    body.innerHTML = run.shatterEvents.map((ev, k) => {
      return "<tr>" +
        '<td data-label="' + esc(p.colEvent || "Event") + '"><span class="topo-tip-dot" style="background:' + COL.collapse + '"></span>Z' + (k + 1) + " · " + esc(linName(ev.lineage)) + "</td>" +
        '<td class="num" data-label="' + esc(p.colPeak || "Peak year") + '">' + fmtInt(ev.peakYear) + "</td>" +
        '<td class="num" data-label="' + esc(p.colDrop || "Share drop") + '">' + fmtPct(ev.peakShare, 1) + " → " + fmtPct(ev.troughShare, 1) + "</td>" +
        '<td class="num" data-label="' + esc(p.colMaxComp || "Max. components") + '">' + fmtInt(ev.maxComponents) + "</td>" +
        '<td class="num" data-label="' + esc(p.colMinGiant || "Min. giant share") + '">' + fmtPct(ev.minGiantShare, 1) + "</td>" +
        '<td data-label="' + esc(p.colMode || "Collapse mode") + '">' + esc(ev.shattered ? (p.modeShattered || "fragmented into enclaves") : (p.modeCompact || "compact retreat")) + (ev.lostSpanning ? " · " + esc(p.lostSpan || "lost spanning") : "") + "</td>" +
        "</tr>";
    }).join("");
  }

  // ================= Panel C: matrix + ensemble =================
  function matrixSource() {
    if (state.ens && state.ens.topology === state.topo && state.ens.baseSeed === state.seed) return { m: state.ens.meanInterfaceMatrix, ens: true };
    return state.run ? { m: state.run.avgInterfaceMatrix, ens: false } : null;
  }

  function drawMatrix() {
    const cv = $("topoMatrixCanvas");
    const src = matrixSource();
    if (!cv || !src) return;
    const p = E();
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 440;
    const fs = narrow ? 10 : 11.5;
    const names = [0, 1, 2, 3].map((L) => linName(L));
    const m = src.m;
    let mx = 0;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) if (a !== b && m[a][b] > mx) mx = m[a][b];
    if (mx <= 0) mx = 1;
    // measure with a temporary context first to size the canvas
    const probe = cv.getContext("2d");
    probe.font = fs + "px " + FONT;
    const maxNameW = Math.max(...names.map((s) => probe.measureText(s).width));
    const dotW = 12;
    const availGuess = Math.max(220, Math.floor(cv.parentElement ? cv.parentElement.clientWidth : 480));
    // Left labels horizontal when they fit into ~42 % of the width, otherwise rotated.
    const horizontal = dotW + maxNameW + 10 < availGuess * 0.42;
    const cssH = (horizontal ? 0 : Math.ceil(maxNameW) + 14) + 0; // top labels are rotated anyway
    const cellGuess = Math.max(44, Math.floor((availGuess - (horizontal ? dotW + maxNameW + 12 : fs + 10)) / 4));
    const { ctx, w, h } = setupCanvas(cv, Math.min(narrow ? 330 : 380, Math.ceil((horizontal ? 0 : maxNameW + 14) + fs + 8 + cellGuess * 4 + 30) + cssH * 0));
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COL.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.font = fs + "px " + FONT;
    ctx.textBaseline = "middle";
    const padL = horizontal ? Math.ceil(dotW + maxNameW + 12) : Math.ceil(fs + 12);
    const padT = Math.ceil(maxNameW + 16);
    const padR = 6, padB = 26;
    const cell = Math.max(24, Math.floor(Math.min((w - padL - padR) / 4, (h - padT - padB) / 4)));
    const gridW = cell * 4;
    const ox = padL + Math.max(0, Math.floor((w - padL - padR - gridW) / 2));
    const oy = padT;
    // column labels (top), rotated -45 degrees, anchored at the bottom-left so they rise to the right
    for (let b = 0; b < 4; b++) {
      const cx = ox + b * cell + cell / 2;
      ctx.save();
      ctx.translate(cx - cell * 0.25, oy - 6);
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = linColor(b);
      ctx.textAlign = "left";
      const lab = fitText(ctx, names[b], (oy - 8) / Math.sin(Math.PI / 4) + cell * 0.6);
      ctx.fillText(lab, 0, 0);
      ctx.restore();
    }
    // row labels (left)
    for (let a = 0; a < 4; a++) {
      const cy = oy + a * cell + cell / 2;
      if (horizontal) {
        ctx.fillStyle = linColor(a);
        ctx.beginPath();
        ctx.arc(6, cy, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#d6e0ea";
        ctx.textAlign = "left";
        ctx.fillText(names[a], 6 + dotW - 2, cy);
      } else {
        ctx.save();
        ctx.translate(fs / 2 + 3, cy);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = linColor(a);
        ctx.textAlign = "center";
        ctx.fillText(fitText(ctx, names[a], cell * 1.6), 0, 0);
        ctx.restore();
      }
    }
    for (let a = 0; a < 4; a++) {
      for (let b = 0; b < 4; b++) {
        const x = ox + b * cell, y = oy + a * cell;
        if (a === b) {
          ctx.fillStyle = "rgba(255,255,255,0.04)";
          ctx.fillRect(x, y, cell, cell);
          ctx.fillStyle = COL.axis;
          ctx.textAlign = "center";
          ctx.font = fs + "px " + FONT;
          ctx.fillText("–", x + cell / 2, y + cell / 2);
        } else {
          const t = clamp(m[a][b] / mx, 0, 1);
          const c = ramp([[24, 40, 62], [40, 90, 130], [70, 160, 170], [220, 190, 90], [250, 140, 80]], t);
          ctx.fillStyle = rgb(c);
          ctx.fillRect(x, y, cell, cell);
          const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
          ctx.fillStyle = lum > 140 ? "#0c141f" : "#eef3f8";
          ctx.font = "600 " + (cell < 50 ? fs - 1 : fs + 1) + "px " + FONT;
          ctx.textAlign = "center";
          ctx.fillText(fmtNum(m[a][b], cell < 50 ? 1 : 2), x + cell / 2, y + cell / 2);
        }
        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, cell, cell);
      }
    }
    ctx.font = fs + "px " + FONT;
    ctx.fillStyle = COL.axis;
    ctx.textAlign = "center";
    const cap = src.ens ? tpl(p.matrixCaptionEns || "mean shared border edges · ensemble of {n} seeds", { n: fmtInt(state.ens.nSeeds) }) : (p.matrixCaptionRun || "mean shared border edges · this seed");
    const capText = fitText(ctx, cap, w - 8);
    const capW = ctx.measureText(capText).width;
    const capCx = clamp(ox + gridW / 2, capW / 2 + 4, w - capW / 2 - 4);
    ctx.fillText(capText, capCx, h - 12);
  }

  function renderEnsProgress() {
    const wrap = $("topoEnsProgress");
    if (!wrap) return;
    wrap.hidden = !state.ensRunning;
    const pct = Math.round(state.ensProgress * 100);
    if ($("topoEnsProgressFill")) $("topoEnsProgressFill").style.width = pct + "%";
    if ($("topoEnsProgressText")) $("topoEnsProgressText").textContent = tpl(E().ensProgress || "Ensemble running: {pct}", { pct: fmtPct(state.ensProgress, 0) });
  }

  function renderEns() {
    renderEnsProgress();
    const e = state.ens;
    const p = E();
    drawMatrix();
    if (!e) return;
    const rEl = $("topoEnsR");
    if (rEl) {
      rEl.textContent = fmtSigned(e.chokepointVictory.pearsonR, 3);
      $("topoEnsRSub").textContent = tpl(p.ensRSub || "Spearman rho = {rho} · {n} pairs ({seeds} seeds x 4 ideologies)", { rho: fmtSigned(e.chokepointVictory.spearmanRho, 3), n: fmtInt(e.chokepointVictory.sampleSize), seeds: fmtInt(e.nSeeds) });
    }
    const body = $("topoEnsBody");
    if (body) {
      body.innerHTML = e.lineageStats.map((s) => "<tr>" +
        '<td data-label="' + esc(p.colLineage || "Ideology") + '"><span class="topo-tip-dot" style="background:' + linColor(s.lineage) + '"></span>' + esc(linName(s.lineage)) + "</td>" +
        '<td class="num" data-label="' + esc(p.colWin || "Win rate") + '">' + fmtPct(s.winRate, 1) + "</td>" +
        '<td class="num" data-label="' + esc(p.colMeanGiant || "Mean giant share") + '">' + fmtPct(s.meanGiantShare, 1) + "</td>" +
        '<td class="num" data-label="' + esc(p.colMeanComp || "Mean components") + '">' + fmtNum(s.meanComponents, 2) + "</td>" +
        '<td class="num" data-label="' + esc(p.colSpanRate || "Runs spanning") + '">' + fmtPct(s.spanningRunRate, 1) + "</td>" +
        '<td class="num" data-label="' + esc(p.colSpanFrac || "Time spanning") + '">' + fmtPct(s.meanSpanFraction, 1) + "</td>" +
        "</tr>").join("");
    }
    const c = e.collapseStats;
    const cs = $("topoCollapseStats");
    if (cs) {
      const n = c.totalEvents;
      const rows = [
        [p.csEvents || "Hegemony collapses", fmtInt(n) + " · " + tpl(p.csPerRun || "{v} per run", { v: fmtNum(c.eventsPerRun, 2) })],
        [p.csShattered || "Fragmented into several components", n > 0 ? fmtPct(c.shatteredFraction, 1) : "–"],
        [p.csLostSpan || "Lost spanning reach", n > 0 ? fmtPct(c.lostSpanningFraction, 1) : "–"],
        [p.csPeakFrag || "Mean peak fragmentation (1 − giant share)", n > 0 ? fmtNum(c.meanPeakFragmentation, 3) : "–"],
        [p.csBaseline || "Baseline fragmentation (all frames)", fmtNum(e.globalStats.meanBaselineFragmentation, 3)],
        [p.csBorder || "Mean border share of edges", fmtPct(e.globalStats.meanBorderFraction, 1)],
        [p.csFlipBetw || "Flips vs. betweenness (mean r)", fmtSigned(e.flipCorrelations.betweenness, 3)],
      ];
      cs.innerHTML = rows.map(([k, v]) => '<div class="topo-ins-row"><span class="muted">' + esc(k) + '</span><span class="topo-ins-val">' + esc(v) + "</span></div>").join("");
    }
    const v = $("topoEnsVerdict");
    if (v) {
      const r = e.chokepointVictory.pearsonR;
      const key = e.chokepointVictory.sampleSize < 8 ? "verdictNone" : r >= 0.3 ? "verdictPos" : r <= -0.3 ? "verdictNeg" : "verdictWeak";
      const frag = c.totalEvents === 0 ? (p.fragNone || "No hegemony collapse occurred in this ensemble.") : tpl(c.shatteredFraction >= 0.5 ? (p.fragShatter || "Collapses are mostly fragmentation: {sh} of {n} collapses split the hegemon into several components.") : (p.fragCompact || "Collapses are mostly compact retreats: only {sh} of {n} collapses split the hegemon into several components."), { sh: fmtPct(c.shatteredFraction, 0), n: fmtInt(c.totalEvents) });
      v.textContent = tpl(p[key] || "{topo}, {n} seeds: bottleneck control at year 1,000 vs. final share at year 5,000 gives r = {r}.", { topo: topoName(e.topology), n: fmtInt(e.nSeeds), r: fmtSigned(r, 3), mode: modeName(e.mode) }) + " " + frag;
    }
    if ($("topoEnsInfo")) $("topoEnsInfo").textContent = tpl(p.ensInfo || "{topo} · {mode} · base seed {seed} · computed in {ms} ms", { topo: topoName(e.topology), mode: modeName(e.mode), seed: fmtInt(e.baseSeed), ms: fmtInt(state.ensMs) });
  }

  // ================= exports =================
  function exportJson() {
    if (!state.run) return;
    const payload = { version: "2.8", tab: "topology", single: state.run, ensemble: state.ens };
    const ok = download("inselkronik-topology-" + state.topo + "-" + state.seed + ".json", JSON.stringify(payload, null, 2), "application/json");
    if ($("topoExportStatus")) $("topoExportStatus").textContent = ok ? (E().exportDoneJson || "JSON exported.") : "";
  }
  function exportCsv() {
    const run = state.run;
    if (!run) return;
    const head = ["year"];
    for (let L = 0; L < 4; L++) head.push("share_" + L, "components_" + L, "giant_share_" + L, "span_ratio_" + L);
    head.push("border_fraction", "fragmentation_index");
    const lines = [head.join(",")];
    run.years.forEach((yr, f) => {
      const row = [yr];
      for (let L = 0; L < 4; L++) {
        const s = run.lineageSeries[L];
        row.push(s.share[f], s.components[f], s.giantShare[f], s.spanRatio[f]);
      }
      row.push(run.borderFraction[f], run.fragmentationIndex[f]);
      lines.push(row.join(","));
    });
    const ok = download("inselkronik-topology-" + state.topo + "-" + state.seed + ".csv", lines.join("\n") + "\n", "text/csv");
    if ($("topoExportStatus")) $("topoExportStatus").textContent = ok ? (E().exportDoneCsv || "CSV exported.") : "";
  }

  // ================= render orchestration =================
  function renderSingle() {
    populateSelects();
    if (!state.run) return;
    renderKpis();
    drawMap();
    renderMapLegend();
    renderInspect();
    renderShatterTable();
    drawTimeSeries();
    renderTsLegend();
    renderTsSummary();
    renderCollapseTable();
    drawMatrix();
  }
  function renderAll() {
    populateSelects();
    renderSingle();
    renderEns();
    if (state.run && $("topoStatus")) $("topoStatus").textContent = tpl(E().statusRun, { topo: topoName(state.topo), seed: fmtInt(state.seed), ms: fmtInt(state.runMs) });
    if ($("topoExportStatus")) $("topoExportStatus").textContent = "";
  }

  function setSeed(v) {
    const n = Math.max(1, Math.min(999999, parseInt(v, 10) || TOPO_DEFAULT_SEED));
    state.seed = n;
    if ($("topoSeed")) $("topoSeed").value = String(n);
  }

  function bindEvents() {
    $("topoTopo")?.addEventListener("change", (e) => {
      state.topo = TOPOS.includes(e.target.value) ? e.target.value : "continent";
      runAll();
    });
    $("topoSeed")?.addEventListener("change", (e) => { setSeed(e.target.value); runAll(); });
    $("topoRandomBtn")?.addEventListener("click", () => { setSeed(1 + Math.floor(Math.random() * 99999)); runAll(); });
    $("topoAnalyzeBtn")?.addEventListener("click", () => { setSeed($("topoSeed") ? $("topoSeed").value : state.seed); runAll(); });
    $("topoMode")?.addEventListener("change", (e) => {
      state.mode = e.target.value === "deep" ? "deep" : "fast";
      runEnsemble();
    });
    $("topoEnsRun")?.addEventListener("click", () => runEnsemble());
    $("topoLayer")?.addEventListener("change", (e) => {
      state.layer = LAYERS.includes(e.target.value) ? e.target.value : "flips";
      drawMap(); renderMapLegend();
    });
    for (const btn of document.querySelectorAll("#tab-topology [data-topo-layer]")) {
      btn.addEventListener("click", () => {
        state.layer = LAYERS.includes(btn.dataset.topoLayer) ? btn.dataset.topoLayer : "flips";
        if ($("topoLayer")) $("topoLayer").value = state.layer;
        drawMap(); renderMapLegend();
      });
    }
    $("topoTsMetric")?.addEventListener("change", (e) => {
      state.tsMetric = TS_METRICS.includes(e.target.value) ? e.target.value : "giant";
      drawTimeSeries(); renderTsLegend();
    });
    const cv = $("topoMapCanvas");
    if (cv) {
      cv.addEventListener("pointermove", (ev) => {
        if (ev.pointerType === "touch") return;
        const p = provinceAtEvent(ev);
        if (p !== state.hoverProv) { state.hoverProv = p; drawMap(); renderInspect(); }
      });
      cv.addEventListener("pointerleave", () => {
        if (state.hoverProv !== -1) { state.hoverProv = -1; drawMap(); renderInspect(); }
      });
      cv.addEventListener("pointerdown", (ev) => {
        const p = provinceAtEvent(ev);
        state.selProv = p >= 0 ? p : -1;
        state.hoverProv = -1;
        drawMap(); renderInspect(); renderShatterTable();
      });
    }
    $("topoShatterBody")?.addEventListener("click", (ev) => {
      const tr = ev.target.closest("tr[data-prov]");
      if (!tr) return;
      state.selProv = parseInt(tr.dataset.prov, 10);
      state.hoverProv = -1;
      drawMap(); renderInspect(); renderShatterTable();
    });
    $("topoExportJson")?.addEventListener("click", exportJson);
    $("topoExportCsv")?.addEventListener("click", exportCsv);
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
    // v2.8 Permalink: topomode (fast|deep), topolayer (flips|betweenness); topo/seed from the global parameters
    applyPermalink(pl) {
      if (!pl) return false;
      let changed = false;
      if (pl.topo && TOPOS.includes(pl.topo) && pl.topo !== state.topo && pl.tab === "topology") { state.topo = pl.topo; changed = true; }
      if (pl.seed !== undefined && pl.tab === "topology" && pl.seed !== state.seed) { state.seed = pl.seed; changed = true; }
      if ((pl.topomode === "fast" || pl.topomode === "deep") && pl.topomode !== state.mode) { state.mode = pl.topomode; changed = true; }
      if (pl.topolayer && LAYERS.includes(pl.topolayer) && pl.topolayer !== state.layer) { state.layer = pl.topolayer; changed = true; }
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
      if (sec()?.classList.contains("active")) { drawMap(); drawTimeSeries(); drawMatrix(); }
    },
    _state: state,
  };
}
