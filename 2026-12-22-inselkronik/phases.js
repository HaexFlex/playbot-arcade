// Inselkronik v2.3 — Tab 10: Kipppunkte & Phasendiagramm (2D-Regelraum & 1D-Schnitt)
// Non-invasive over PHASE3_FREEZE; uses sim/phase_diagram_v2.mjs read-only. 0 ideology branches, 0 Eszett.
import { AXIS_NAMES } from "./sim/insel_core.mjs";
import {
  createPhaseGridRunner,
  createTransectRunner,
  normalizePhaseConfig,
} from "./sim/phase_diagram_v2.mjs";
import { LINEAGE_META } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const tpl = (s, vars) => String(s || "").replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ""));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lerpColor(c1, c2, t) {
  const u = clamp(t, 0, 1);
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * u),
    Math.round(c1[1] + (c2[1] - c1[1]) * u),
    Math.round(c1[2] + (c2[2] - c1[2]) * u),
  ];
}
function multiRamp(stops, t) {
  const u = clamp(t, 0, 1);
  const seg = u * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(seg));
  return lerpColor(stops[idx], stops[idx + 1], seg - idx);
}
function rgbStr(rgb, a = 1) {
  return a >= 1 ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})` : `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

const SHARE_RAMP = [[16, 28, 46], [36, 78, 126], [84, 152, 168], [230, 169, 56], [250, 236, 184]];
const GRAD_RAMP = [[18, 26, 40], [72, 36, 98], [178, 56, 108], [236, 128, 62], [253, 231, 122]];
const SUSC_RAMP = [[16, 30, 42], [22, 86, 110], [44, 166, 178], [146, 224, 148], [252, 236, 124]];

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

export function createPhases(deps) {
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
    inited: false,
    dirty: true,
    scope: "single",
    targetLineage: 0,
    axisX: "tax",
    axisY: "cent",
    topo: "continent",
    gridSize: 7,
    seedsPerCell: 2,
    baseSeed: 2026,
    layer: "dominance",
    result: null,
    partialCells: null,
    partialCfg: null,
    selectedCell: null,
    transectP0: null,
    transectP1: null,
    transectSteps: 13,
    transectSeeds: 4,
    transect: null,
    pickMode: false,
    pickFirst: null,
    gridJobId: 0,
    transectJobId: 0,
    mapPlot: null,
  };

  function axisLabel(key) {
    const t = T();
    const a = t.axes && t.axes[key];
    return typeof a === "string" ? a : (a && a.name) || key;
  }

  function buildBaseFactions(island) {
    const presets = getPresets();
    return presets.presets.map((p, i) => ({
      id: i,
      lineageId: i,
      startProvince: island.startCapitals[i],
      vector: AXIS_NAMES.map((a) => p.vector[a]),
    }));
  }

  function populateSelects() {
    const t = T();
    const axisXSel = $("phAxisX");
    const axisYSel = $("phAxisY");
    if (axisXSel && axisYSel) {
      for (const sel of [axisXSel, axisYSel]) {
        const cur = sel === axisXSel ? state.axisX : state.axisY;
        sel.innerHTML = "";
        for (const a of AXIS_NAMES) {
          const opt = document.createElement("option");
          opt.value = a;
          opt.textContent = axisLabel(a);
          sel.appendChild(opt);
        }
        sel.value = cur;
      }
    }
    const linSel = $("phLineage");
    if (linSel) {
      linSel.innerHTML = "";
      for (let i = 0; i < 4; i++) {
        const opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent = lineageName(i);
        linSel.appendChild(opt);
      }
      linSel.value = String(state.targetLineage);
    }
    const scopeSel = $("phScope");
    if (scopeSel) {
      const opts = scopeSel.querySelectorAll("option");
      if (opts[0]) opts[0].textContent = t.phases.scopeSingle;
      if (opts[1]) opts[1].textContent = t.phases.scopeWorld;
      scopeSel.value = state.scope;
    }
    syncTopoOptions();
  }

  function syncTopoOptions() {
    const sel = $("phTopo");
    if (!sel) return;
    const t = T();
    const hasC = hasCustomIsland();
    let cOpt = sel.querySelector('option[value="custom"]');
    if (hasC && !cOpt) {
      cOpt = document.createElement("option");
      cOpt.value = "custom";
      sel.insertBefore(cOpt, sel.firstChild);
    } else if (!hasC && cOpt) {
      if (sel.value === "custom") {
        sel.value = "continent";
        state.topo = "continent";
      }
      cOpt.remove();
    }
    for (const opt of sel.querySelectorAll("option")) {
      if (t.topologies && t.topologies[opt.value]) opt.textContent = t.topologies[opt.value];
    }
    if (state.topo === "custom" && !hasC) state.topo = "continent";
    sel.value = state.topo;
  }

  function setProgress(boxId, fillId, textId, active, done, total, labelKey) {
    const box = $(boxId);
    const fill = $(fillId);
    const txt = $(textId);
    if (!box) return;
    box.hidden = !active;
    if (active) {
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      if (fill) fill.style.width = pct + "%";
      if (txt) txt.textContent = tpl(T().phases[labelKey], { done: fmtInt(done), total: fmtInt(total) });
    }
  }

  function getCurrentConfig() {
    return normalizePhaseConfig({
      axisX: state.axisX,
      axisY: state.axisY,
      scope: state.scope,
      targetLineage: state.targetLineage,
      gridSize: state.gridSize,
      seedsPerCell: state.seedsPerCell,
      baseSeed: state.baseSeed,
    });
  }

  function startGridRun() {
    const jobId = ++state.gridJobId;
    state.transectJobId++;
    state.dirty = false;
    state.pickMode = false;
    state.pickFirst = null;
    updatePickButton();

    const island = getIslandByTopo(state.topo);
    const baseFactions = buildBaseFactions(island);
    const runner = createPhaseGridRunner(island, baseFactions, getCurrentConfig());
    state.partialCfg = runner.config;
    state.partialCells = new Array(runner.total).fill(null);
    state.result = null;
    state.transect = null;
    state.selectedCell = null;

    setProgress("phProgress", "phProgressFill", "phProgressText", true, 0, runner.total, "gridRunning");
    const runBtn = $("phRunBtn");
    if (runBtn) runBtn.disabled = true;

    const batchSize = state.gridSize >= 9 ? 2 : 3;
    function pump() {
      if (state.gridJobId !== jobId) return;
      let stepRes = null;
      for (let i = 0; i < batchSize; i++) {
        stepRes = runner.step();
        if (stepRes.cell) {
          state.partialCells[stepRes.completed - 1] = stepRes.cell;
        }
        if (stepRes.done) break;
      }
      setProgress("phProgress", "phProgressFill", "phProgressText", true, stepRes.completed, stepRes.total, "gridRunning");
      drawPhaseMap();

      if (!stepRes.done) {
        setTimeout(pump, 0);
        return;
      }
      const res = runner.finalize();
      if (state.gridJobId !== jobId) return;
      state.result = res;
      state.partialCells = null;
      state.transectP0 = { ...res.suggestedTransect.p0 };
      state.transectP1 = { ...res.suggestedTransect.p1 };
      state.selectedCell = res.tippingPoints.length > 0
        ? findNearestCell(res, res.tippingPoints[0].xVal, res.tippingPoints[0].yVal)
        : res.cells[Math.floor(res.cells.length / 2)];
      setProgress("phProgress", "phProgressFill", "phProgressText", false, res.cells.length, res.cells.length, "gridRunning");
      if (runBtn) runBtn.disabled = false;
      renderAll();
      startTransectRun();
    }
    setTimeout(pump, 0);
  }

  function startTransectRun() {
    if (!state.result || !state.transectP0 || !state.transectP1) return;
    const jobId = ++state.transectJobId;
    const island = getIslandByTopo(state.topo);
    const baseFactions = buildBaseFactions(island);
    const runner = createTransectRunner(
      island,
      baseFactions,
      state.result.config,
      state.transectP0,
      state.transectP1,
      { steps: state.transectSteps, seeds: state.transectSeeds },
    );

    setProgress("phTrProgress", "phTrProgressFill", "phTrProgressText", true, 0, runner.total, "transectRunning");
    const trBtn = $("phRunTransectBtn");
    if (trBtn) trBtn.disabled = true;

    function pump() {
      if (state.transectJobId !== jobId) return;
      let stepRes = null;
      for (let i = 0; i < 2; i++) {
        stepRes = runner.step();
        if (stepRes.done) break;
      }
      setProgress("phTrProgress", "phTrProgressFill", "phTrProgressText", true, stepRes.completed, stepRes.total, "transectRunning");
      if (!stepRes.done) {
        setTimeout(pump, 0);
        return;
      }
      const tr = runner.finalize();
      if (state.transectJobId !== jobId) return;
      state.transect = tr;
      setProgress("phTrProgress", "phTrProgressFill", "phTrProgressText", false, tr.steps, tr.steps, "transectRunning");
      if (trBtn) trBtn.disabled = false;
      drawPhaseMap();
      drawTransectChart();
      renderTransectSummary();
    }
    setTimeout(pump, 0);
  }

  function findNearestCell(res, xVal, yVal) {
    let best = res.cells[0];
    let bestD = Infinity;
    for (const c of res.cells) {
      const d = Math.hypot(c.xVal - xVal, c.yVal - yVal);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  function fmtCoord(v, cfg) {
    return cfg.scope === "world" ? fmtSigned(v, 2) : fmtNum(v, 2);
  }

  function renderKpis() {
    const t = T().phases;
    const res = state.result;
    if (!res) {
      if ($("phKpiRegimes")) $("phKpiRegimes").textContent = "—";
      if ($("phKpiBoundaries")) $("phKpiBoundaries").textContent = "—";
      if ($("phKpiMaxGrad")) $("phKpiMaxGrad").textContent = "—";
      if ($("phKpiMaxSusc")) $("phKpiMaxSusc").textContent = "—";
      return;
    }
    let topL = 0;
    for (let L = 1; L < 4; L++) {
      if (res.regimeCounts[L] > res.regimeCounts[topL]) topL = L;
    }
    $("phKpiRegimes").textContent = res.distinctRegimes + " / 4";
    $("phKpiRegimesSub").textContent = tpl(t.kpiRegimesSub, {
      name: lineageName(topL),
      pct: fmtPct(res.regimeFractions[topL], 0),
    });
    $("phKpiBoundaries").textContent = fmtInt(res.boundaryCount);
    $("phKpiBoundariesSub").textContent = tpl(t.kpiBoundariesSub, {
      n: fmtInt(res.tippingPoints.length),
    });
    $("phKpiMaxGrad").textContent = fmtNum(res.maxGrad, 2);
    $("phKpiMaxGradSub").textContent = t.kpiMaxGradSub;
    $("phKpiMaxSusc").textContent = fmtNum(res.maxSusceptibility, 4);
    $("phKpiMaxSuscSub").textContent = tpl(t.kpiMaxSuscSub, { h: fmtNum(res.meanEntropy, 2) });
  }

  function renderLegend() {
    const el = $("phLegend");
    if (!el) return;
    const t = T().phases;
    el.innerHTML = "";
    if (state.layer === "dominance") {
      for (let i = 0; i < 4; i++) {
        const span = document.createElement("span");
        span.className = "legend-item";
        span.innerHTML = `<span class="swatch" style="background:${LINEAGE_META[i].color}"></span>${lineageName(i)}`;
        el.appendChild(span);
      }
      const bSpan = document.createElement("span");
      bSpan.className = "legend-item";
      bSpan.innerHTML = `<span class="ph-swatch-line"></span>${t.legendBoundary}`;
      el.appendChild(bSpan);
    } else {
      const ramp = state.layer === "share" ? SHARE_RAMP : state.layer === "gradient" ? GRAD_RAMP : SUSC_RAMP;
      const gradCss = `linear-gradient(90deg, ${ramp.map((c) => rgbStr(c)).join(", ")})`;
      const lo = state.layer === "share" ? "0 %" : "0";
      const hi = state.layer === "share"
        ? "100 %"
        : state.layer === "gradient"
          ? (state.result ? fmtNum(state.result.maxGrad, 2) : "max")
          : (state.result ? fmtNum(state.result.maxSusceptibility, 3) : "max");
      const label = state.layer === "share" ? t.legendShare : state.layer === "gradient" ? t.legendGrad : t.legendSusc;
      el.innerHTML = `<span class="legend-item">${label}: <strong>${lo}</strong><span class="ph-swatch-ramp" style="background:${gradCss}"></span><strong>${hi}</strong></span>`;
    }
    const baseSpan = document.createElement("span");
    baseSpan.className = "legend-item";
    baseSpan.innerHTML = `<span class="ph-swatch-base"></span>${t.legendBaseline}`;
    el.appendChild(baseSpan);
    const cutSpan = document.createElement("span");
    cutSpan.className = "legend-item";
    cutSpan.innerHTML = `<span class="ph-swatch-cut"></span>${t.legendTransect}`;
    el.appendChild(cutSpan);
  }

  function renderCellInspector() {
    const el = $("phCellInfo");
    if (!el) return;
    const t = T().phases;
    const res = state.result;
    const c = state.selectedCell;
    if (!res || !c) {
      el.textContent = t.cellPrompt;
      return;
    }
    const cfg = res.config;
    el.textContent = tpl(t.cellInfoFmt, {
      ax: axisLabel(cfg.axisX),
      x: fmtCoord(c.xVal, cfg),
      ay: axisLabel(cfg.axisY),
      y: fmtCoord(c.yVal, cfg),
      win: lineageName(c.winner),
      phi: fmtPct(c.targetShare, 1),
      grad: fmtNum(c.gradMag ?? 0, 2),
      susc: fmtNum(c.susceptibility, 4),
      happy: fmtNum(c.meanHappy, 3),
    });
  }

  function drawPhaseMap() {
    const canvas = $("phMapCanvas");
    if (!canvas) return;
    const isNarrow = window.innerWidth < 520;
    const { ctx, w, h } = setupCanvas(canvas, isNarrow ? 310 : 380);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0c141f";
    ctx.fillRect(0, 0, w, h);

    const res = state.result;
    const cfg = res ? res.config : state.partialCfg;
    const cells = res ? res.cells : state.partialCells;
    if (!cfg || !cells) return;

    const G = cfg.gridSize;
    const padL = isNarrow ? 44 : 54;
    const padR = 16;
    const padT = 18;
    const padB = 42;
    const side = Math.max(120, Math.min(w - padL - padR, h - padT - padB));
    const plotX = Math.round(padL + (w - padL - padR - side) / 2);
    const plotY = padT;
    const cellW = side / G;
    const cellH = side / G;
    state.mapPlot = { plotX, plotY, side, cellW, cellH, G, cfg };

    const maxGrad = res ? Math.max(1e-6, res.maxGrad) : 1;
    const maxSusc = res ? Math.max(1e-6, res.maxSusceptibility) : 0.05;

    // Draw cells (iy = 0 at bottom, iy = G - 1 at top)
    for (let iy = 0; iy < G; iy++) {
      for (let ix = 0; ix < G; ix++) {
        const c = cells[iy * G + ix];
        const rx = plotX + ix * cellW;
        const ry = plotY + (G - 1 - iy) * cellH;
        if (!c) {
          ctx.fillStyle = "rgba(255,255,255,0.04)";
          ctx.fillRect(rx + 0.5, ry + 0.5, cellW - 1, cellH - 1);
          continue;
        }
        let rgb;
        if (state.layer === "dominance") {
          const base = hexToRgb(LINEAGE_META[c.winner].color);
          const conf = clamp((c.winnerShare - 0.25) / 0.75, 0.15, 1);
          rgb = lerpColor([20, 30, 44], base, 0.35 + 0.65 * conf);
        } else if (state.layer === "share") {
          rgb = multiRamp(SHARE_RAMP, c.targetShare);
        } else if (state.layer === "gradient") {
          rgb = multiRamp(GRAD_RAMP, (c.gradMag || 0) / maxGrad);
        } else {
          rgb = multiRamp(SUSC_RAMP, c.susceptibility / maxSusc);
        }
        ctx.fillStyle = rgbStr(rgb);
        ctx.fillRect(rx, ry, Math.ceil(cellW), Math.ceil(cellH));

        // Subtle grid line
        ctx.strokeStyle = "rgba(10,16,26,0.35)";
        ctx.lineWidth = 1;
        ctx.strokeRect(rx + 0.5, ry + 0.5, cellW - 1, cellH - 1);
      }
    }

    // Phase boundary edges between cells with different winners
    if (res && res.boundaries.length > 0 && (state.layer === "dominance" || state.layer === "share")) {
      ctx.save();
      ctx.strokeStyle = "#fff8e7";
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 3]);
      for (const b of res.boundaries) {
        ctx.beginPath();
        if (b.orientation === "vertical") {
          const bx = plotX + (b.ixA + 1) * cellW;
          const by0 = plotY + (G - 1 - b.iyA) * cellH;
          ctx.moveTo(bx, by0);
          ctx.lineTo(bx, by0 + cellH);
        } else {
          const bx0 = plotX + b.ixA * cellW;
          const by = plotY + (G - 1 - b.iyA) * cellH;
          ctx.moveTo(bx0, by);
          ctx.lineTo(bx0 + cellW, by);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    const valToPx = (xv, yv) => {
      const ux = (xv - cfg.rangeMin) / (cfg.rangeMax - cfg.rangeMin);
      const uy = (yv - cfg.rangeMin) / (cfg.rangeMax - cfg.rangeMin);
      return {
        x: plotX + (0.5 + ux * (G - 1)) * cellW,
        y: plotY + (G - 0.5 - uy * (G - 1)) * cellH,
      };
    };

    // Baseline preset marker
    if (res && res.baselinePoint) {
      const bp = valToPx(res.baselinePoint.x, res.baselinePoint.y);
      ctx.save();
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(12,20,31,0.75)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#f6ca6e";
      ctx.stroke();
      ctx.restore();
    }

    // Selected cell highlight
    if (state.selectedCell) {
      const rx = plotX + state.selectedCell.ix * cellW;
      const ry = plotY + (G - 1 - state.selectedCell.iy) * cellH;
      ctx.save();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.strokeRect(rx + 1.5, ry + 1.5, cellW - 3, cellH - 3);
      ctx.restore();
    }

    // Top-5 Tipping Point diamonds
    if (res && res.tippingPoints.length > 0) {
      ctx.save();
      res.tippingPoints.forEach((tp, idx) => {
        const p = valToPx(tp.xVal, tp.yVal);
        const r = 7;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - r);
        ctx.lineTo(p.x + r, p.y);
        ctx.lineTo(p.x, p.y + r);
        ctx.lineTo(p.x - r, p.y);
        ctx.closePath();
        ctx.fillStyle = "#ff5b6e";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#fff8e7";
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 9px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(idx + 1), p.x, p.y + 0.5);
      });
      ctx.restore();
    }

    // Active 1D Transect line A -> B
    if (state.transectP0 && state.transectP1) {
      const a = valToPx(state.transectP0.x, state.transectP0.y);
      const b = valToPx(state.transectP1.x, state.transectP1.y);
      ctx.save();
      ctx.strokeStyle = "#5cc8e0";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      for (const [pt, lbl] of [[a, "A"], [b, "B"]]) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = "#0c141f";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#5cc8e0";
        ctx.stroke();
        ctx.fillStyle = "#5cc8e0";
        ctx.font = "bold 9px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(lbl, pt.x, pt.y + 0.5);
      }
      ctx.restore();
    }

    // Pick-mode first point preview
    if (state.pickMode && state.pickFirst) {
      const a = valToPx(state.pickFirst.x, state.pickFirst.y);
      ctx.save();
      ctx.beginPath();
      ctx.arc(a.x, a.y, 9, 0, Math.PI * 2);
      ctx.strokeStyle = "#7ef0b5";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // Frame & Axis ticks / labels
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1;
    ctx.strokeRect(plotX + 0.5, plotY + 0.5, side - 1, side - 1);

    ctx.fillStyle = "#98abc0";
    ctx.font = "11px ui-monospace, SFMono-Regular, monospace";
    const ticks = [0, 0.5, 1];
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (const u of ticks) {
      const v = cfg.rangeMin + u * (cfg.rangeMax - cfg.rangeMin);
      const tx = plotX + (0.5 + u * (G - 1)) * cellW;
      ctx.fillText(fmtCoord(v, cfg), tx, plotY + side + 5);
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (const u of ticks) {
      const v = cfg.rangeMin + u * (cfg.rangeMax - cfg.rangeMin);
      const ty = plotY + (G - 0.5 - u * (G - 1)) * cellH;
      ctx.fillText(fmtCoord(v, cfg), plotX - 6, ty);
    }

    // Axis titles
    ctx.fillStyle = "#dce6f2";
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    const xTitle = cfg.scope === "world" ? "Δ " + axisLabel(cfg.axisX) : axisLabel(cfg.axisX);
    const yTitle = cfg.scope === "world" ? "Δ " + axisLabel(cfg.axisY) : axisLabel(cfg.axisY);
    ctx.fillText(xTitle, plotX + side / 2, h - 2);

    ctx.save();
    ctx.translate(13, plotY + side / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(yTitle, 0, 0);
    ctx.restore();
  }

  function drawTransectChart() {
    const canvas = $("phTransectCanvas");
    if (!canvas) return;
    const isNarrow = window.innerWidth < 520;
    const { ctx, w, h } = setupCanvas(canvas, isNarrow ? 250 : 280);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0c141f";
    ctx.fillRect(0, 0, w, h);

    const tr = state.transect;
    if (!tr || !tr.points || tr.points.length < 2) {
      ctx.fillStyle = "#98abc0";
      ctx.font = "12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(T().phases.transectEmpty, w / 2, h / 2);
      return;
    }

    const padL = 44;
    const padR = 16;
    const padT = 24;
    const padB = 38;
    const pw = Math.max(80, w - padL - padR);
    const ph = Math.max(80, h - padT - padB);
    const n = tr.points.length;

    const sx = (s) => padL + clamp(s, 0, 1) * pw;
    const sy = (v) => padT + (1 - clamp(v, 0, 1)) * ph;

    // Background winner regime bands
    for (let i = 0; i < n; i++) {
      const p = tr.points[i];
      const s0 = i === 0 ? 0 : 0.5 * (tr.points[i - 1].s + p.s);
      const s1 = i === n - 1 ? 1 : 0.5 * (p.s + tr.points[i + 1].s);
      const rgb = hexToRgb(LINEAGE_META[p.winner].color);
      ctx.fillStyle = rgbStr(rgb, 0.14);
      ctx.fillRect(sx(s0), padT, Math.max(1, sx(s1) - sx(s0)), ph);
    }

    // Horizontal grid lines (0%, 25%, 50%, 75%, 100%)
    ctx.strokeStyle = "rgba(255,255,255,0.09)";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#98abc0";
    ctx.font = "10.5px ui-monospace, SFMono-Regular, monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      const y = sy(v);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + pw, y);
      ctx.stroke();
      ctx.fillText(Math.round(v * 100) + "%", padL - 6, y);
    }

    // 95% Student-t CI band for targetShare
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = tr.points[i];
      const hi = clamp(p.targetShareStats.ciHigh, 0, 1);
      if (i === 0) ctx.moveTo(sx(p.s), sy(hi));
      else ctx.lineTo(sx(p.s), sy(hi));
    }
    for (let i = n - 1; i >= 0; i--) {
      const p = tr.points[i];
      const lo = clamp(p.targetShareStats.ciLow, 0, 1);
      ctx.lineTo(sx(p.s), sy(lo));
    }
    ctx.closePath();
    const tColor = hexToRgb(LINEAGE_META[tr.config.targetLineage].color);
    ctx.fillStyle = rgbStr(tColor, 0.28);
    ctx.fill();

    // Regime flip vertical markers
    for (const fl of tr.flips) {
      const x = sx(fl.sMid);
      ctx.save();
      ctx.strokeStyle = "rgba(255,248,231,0.55)";
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + ph);
      ctx.stroke();
      ctx.restore();
    }

    // Critical point vertical cliff line
    if (tr.criticalPoint) {
      const xc = sx(tr.criticalPoint.s);
      ctx.save();
      ctx.strokeStyle = "#ff5b6e";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(xc, padT);
      ctx.lineTo(xc, padT + ph);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#ff8a98";
      ctx.font = "600 10.5px ui-monospace, SFMono-Regular, monospace";
      ctx.textAlign = xc > padL + pw * 0.72 ? "right" : "left";
      ctx.textBaseline = "top";
      ctx.fillText("x_c", xc + (xc > padL + pw * 0.72 ? -4 : 4), padT + 4);
      ctx.restore();
    }

    // Mean happiness curve (secondary dotted)
    ctx.save();
    ctx.strokeStyle = "#7ef0b5";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = tr.points[i];
      if (i === 0) ctx.moveTo(sx(p.s), sy(p.meanHappy));
      else ctx.lineTo(sx(p.s), sy(p.meanHappy));
    }
    ctx.stroke();
    ctx.restore();

    // Target share φ(s) curve
    ctx.strokeStyle = LINEAGE_META[tr.config.targetLineage].color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = tr.points[i];
      if (i === 0) ctx.moveTo(sx(p.s), sy(p.targetShare));
      else ctx.lineTo(sx(p.s), sy(p.targetShare));
    }
    ctx.stroke();

    // Data point dots
    for (const p of tr.points) {
      ctx.beginPath();
      ctx.arc(sx(p.s), sy(p.targetShare), 3, 0, Math.PI * 2);
      ctx.fillStyle = LINEAGE_META[p.winner].color;
      ctx.fill();
      ctx.strokeStyle = "#0c141f";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // X-axis A -> B labels
    const cfg = tr.config;
    ctx.fillStyle = "#98abc0";
    ctx.font = "10.5px ui-monospace, SFMono-Regular, monospace";
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillText(`A (${fmtCoord(tr.p0.x, cfg)}, ${fmtCoord(tr.p0.y, cfg)})`, padL, padT + ph + 8);
    ctx.textAlign = "right";
    ctx.fillText(`B (${fmtCoord(tr.p1.x, cfg)}, ${fmtCoord(tr.p1.y, cfg)})`, padL + pw, padT + ph + 8);

    // Compact legend top-left
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = "10.5px system-ui, sans-serif";
    ctx.fillStyle = LINEAGE_META[tr.config.targetLineage].color;
    ctx.fillText("— φ (" + lineageName(tr.config.targetLineage) + ") ±95% " + (getLang() === "de" ? "KI" : "CI"), padL + 4, 5);
    ctx.fillStyle = "#7ef0b5";
    ctx.textAlign = "right";
    ctx.fillText("⋯ " + T().phases.transectHappy, padL + pw - 2, 5);
  }

  function renderTransectSummary() {
    const el = $("phTransectSummary");
    if (!el) return;
    const t = T().phases;
    const tr = state.transect;
    if (!tr) {
      el.textContent = "";
      return;
    }
    const cfg = tr.config;
    const cp = tr.criticalPoint;
    el.textContent = tpl(t.transectSummaryFmt, {
      xc: fmtCoord(cp.xVal, cfg),
      yc: fmtCoord(cp.yVal, cfg),
      slope: fmtNum(cp.maxSlope, 2),
      flips: fmtInt(tr.flipCount),
      susc: fmtNum(tr.peakSusceptibilityPoint.susceptibility, 4),
    });
  }

  function renderTippingTable() {
    const tbody = $("phTippingBody");
    if (!tbody) return;
    tbody.innerHTML = "";
    const t = T().phases;
    const res = state.result;
    if (!res || res.tippingPoints.length === 0) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td colspan="6" class="muted">${t.noTipping}</td>`;
      tbody.appendChild(tr);
      return;
    }
    const cfg = res.config;
    res.tippingPoints.forEach((tp, idx) => {
      const tr = document.createElement("tr");
      const trans = tp.fromWinner !== tp.toWinner
        ? `<span class="ph-dot" style="background:${LINEAGE_META[tp.fromWinner].color}"></span>${lineageName(tp.fromWinner)} → <span class="ph-dot" style="background:${LINEAGE_META[tp.toWinner].color}"></span>${lineageName(tp.toWinner)}`
        : `<span class="ph-dot" style="background:${LINEAGE_META[tp.fromWinner].color}"></span>${lineageName(tp.fromWinner)} (${t.cliffOnly})`;
      tr.innerHTML = `
        <td class="num">#${idx + 1}</td>
        <td><button type="button" class="btn ph-cut-btn" data-tp-idx="${idx}">${t.cutAction}</button></td>
        <td class="mono">(${fmtCoord(tp.xVal, cfg)}, ${fmtCoord(tp.yVal, cfg)})</td>
        <td>${trans}</td>
        <td class="num mono">${fmtNum(tp.gradMag, 2)}</td>
        <td class="num mono">${fmtNum(tp.susceptibility, 4)}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  function updatePickButton() {
    const btn = $("phPickModeBtn");
    if (!btn) return;
    const t = T().phases;
    btn.classList.toggle("active", state.pickMode);
    btn.textContent = state.pickMode
      ? (state.pickFirst ? t.pickSecond : t.pickFirst)
      : t.pickBtn;
  }

  function renderAll() {
    renderKpis();
    renderLegend();
    renderCellInspector();
    drawPhaseMap();
    drawTransectChart();
    renderTransectSummary();
    renderTippingTable();
    updatePickButton();
  }

  function setPresetTransect(kind) {
    const res = state.result;
    if (!res) return;
    const cfg = res.config;
    const mid = 0.5 * (cfg.rangeMin + cfg.rangeMax);
    if (kind === "sharpest") {
      state.transectP0 = { ...res.suggestedTransect.p0 };
      state.transectP1 = { ...res.suggestedTransect.p1 };
    } else if (kind === "horiz") {
      const y = state.selectedCell ? state.selectedCell.yVal : mid;
      state.transectP0 = { x: cfg.rangeMin, y };
      state.transectP1 = { x: cfg.rangeMax, y };
    } else if (kind === "vert") {
      const x = state.selectedCell ? state.selectedCell.xVal : mid;
      state.transectP0 = { x, y: cfg.rangeMin };
      state.transectP1 = { x, y: cfg.rangeMax };
    } else if (kind === "diag") {
      state.transectP0 = { x: cfg.rangeMin, y: cfg.rangeMin };
      state.transectP1 = { x: cfg.rangeMax, y: cfg.rangeMax };
    }
    drawPhaseMap();
    startTransectRun();
  }

  function handleMapClick(ev) {
    const res = state.result;
    const mp = state.mapPlot;
    if (!res || !mp) return;
    const rect = $("phMapCanvas").getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const ix = Math.floor((px - mp.plotX) / mp.cellW);
    const iy = mp.G - 1 - Math.floor((py - mp.plotY) / mp.cellH);
    if (ix < 0 || ix >= mp.G || iy < 0 || iy >= mp.G) return;
    const cell = res.cells[iy * mp.G + ix];
    if (!cell) return;

    state.selectedCell = cell;
    renderCellInspector();

    if (state.pickMode) {
      if (!state.pickFirst) {
        state.pickFirst = { x: cell.xVal, y: cell.yVal };
        updatePickButton();
        drawPhaseMap();
      } else {
        state.transectP0 = { ...state.pickFirst };
        state.transectP1 = { x: cell.xVal, y: cell.yVal };
        state.pickMode = false;
        state.pickFirst = null;
        updatePickButton();
        drawPhaseMap();
        startTransectRun();
      }
    } else {
      drawPhaseMap();
    }
  }

  function bindEvents() {
    $("phScope")?.addEventListener("change", (e) => {
      state.scope = e.target.value === "world" ? "world" : "single";
      startGridRun();
    });
    $("phLineage")?.addEventListener("change", (e) => {
      state.targetLineage = clamp(parseInt(e.target.value, 10) || 0, 0, 3);
      startGridRun();
    });
    $("phAxisX")?.addEventListener("change", (e) => {
      const next = e.target.value;
      if (next === state.axisY) {
        state.axisY = state.axisX;
        if ($("phAxisY")) $("phAxisY").value = state.axisY;
      }
      state.axisX = next;
      startGridRun();
    });
    $("phAxisY")?.addEventListener("change", (e) => {
      const next = e.target.value;
      if (next === state.axisX) {
        state.axisX = state.axisY;
        if ($("phAxisX")) $("phAxisX").value = state.axisX;
      }
      state.axisY = next;
      startGridRun();
    });
    $("phTopo")?.addEventListener("change", (e) => {
      state.topo = e.target.value;
      startGridRun();
    });
    $("phGrid")?.addEventListener("change", (e) => {
      state.gridSize = clamp(parseInt(e.target.value, 10) || 7, 3, 13);
      startGridRun();
    });
    $("phSeeds")?.addEventListener("change", (e) => {
      state.seedsPerCell = clamp(parseInt(e.target.value, 10) || 2, 1, 16);
      startGridRun();
    });
    $("phBaseSeed")?.addEventListener("change", (e) => {
      state.baseSeed = Math.max(1, Math.min(999999, parseInt(e.target.value, 10) || 2026));
      startGridRun();
    });
    $("phRunBtn")?.addEventListener("click", startGridRun);

    document.querySelectorAll(".ph-layer-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".ph-layer-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.layer = btn.dataset.layer || "dominance";
        renderLegend();
        drawPhaseMap();
      });
    });

    $("phMapCanvas")?.addEventListener("click", handleMapClick);
    $("phPickModeBtn")?.addEventListener("click", () => {
      state.pickMode = !state.pickMode;
      state.pickFirst = null;
      updatePickButton();
      drawPhaseMap();
    });

    $("phCutSharpest")?.addEventListener("click", () => setPresetTransect("sharpest"));
    $("phCutHoriz")?.addEventListener("click", () => setPresetTransect("horiz"));
    $("phCutVert")?.addEventListener("click", () => setPresetTransect("vert"));
    $("phCutDiag")?.addEventListener("click", () => setPresetTransect("diag"));
    $("phTrSteps")?.addEventListener("change", (e) => {
      state.transectSteps = clamp(parseInt(e.target.value, 10) || 13, 5, 31);
      startTransectRun();
    });
    $("phRunTransectBtn")?.addEventListener("click", startTransectRun);

    $("phTippingBody")?.addEventListener("click", (e) => {
      const btn = e.target.closest(".ph-cut-btn");
      if (!btn || !state.result) return;
      const idx = parseInt(btn.dataset.tpIdx, 10);
      const tp = state.result.tippingPoints[idx];
      if (!tp) return;
      const cfg = state.result.config;
      const dirX = tp.p1.x - tp.p0.x;
      const dirY = tp.p1.y - tp.p0.y;
      if (Math.abs(dirX) >= Math.abs(dirY)) {
        state.transectP0 = { x: cfg.rangeMin, y: tp.yVal };
        state.transectP1 = { x: cfg.rangeMax, y: tp.yVal };
      } else {
        state.transectP0 = { x: tp.xVal, y: cfg.rangeMin };
        state.transectP1 = { x: tp.xVal, y: cfg.rangeMax };
      }
      state.selectedCell = findNearestCell(state.result, tp.xVal, tp.yVal);
      renderCellInspector();
      drawPhaseMap();
      startTransectRun();
    });
  }

  return {
    init() {
      if (state.inited) return;
      state.inited = true;
      state.topo = getAppTopo ? getAppTopo() : "continent";
      state.baseSeed = getAppSeed ? getAppSeed() : 2026;
      if ($("phBaseSeed")) $("phBaseSeed").value = String(state.baseSeed);
      populateSelects();
      bindEvents();
    },
    onShow() {
      syncTopoOptions();
      if (state.dirty || !state.result) {
        startGridRun();
      } else {
        renderAll();
      }
    },
    onLangChange() {
      populateSelects();
      renderAll();
    },
    onCustomIslandUpdated() {
      syncTopoOptions();
      if (state.topo === "custom") state.dirty = true;
    },
    onResize() {
      if (document.getElementById("tab-phases")?.classList.contains("active")) {
        drawPhaseMap();
        drawTransectChart();
      }
    },
  };
}
