// Inselkronik v2.6 - Tab 13: Invasion & ESS (Adaptive Dynamics)
// Non-invasive over PHASE3_FREEZE; uses sim/invasion_ess_v2.mjs read-only. 0 ideology branches, 0 Eszett.
import { AXIS_NAMES } from "./sim/insel_core.mjs";
import {
  INVASION_PRESETS,
  runClassicInvasionMatrix,
  runPairwiseInvasionPlot,
  runMutantInvasionAudit,
} from "./sim/invasion_ess_v2.mjs";
import { LINEAGE_META } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const tpl = (s, vars) => String(s || "").replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ""));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const TOPOS = ["continent", "twin_islands", "ring_atoll", "resource_bottleneck", "sym_continent"];
const NEG_COLOR = "#d65a4f";
const POS_COLOR = "#3cb878";
const NEU_COLOR = "#6b7788";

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

// Diverging colour for an invasion fitness value (green positive, red negative).
function fitnessColor(f, scale) {
  const t = clamp(Math.abs(f) / scale, 0, 1);
  if (f > 0.0005) {
    const a = 0.18 + 0.62 * t;
    return "rgba(60, 184, 120, " + a.toFixed(3) + ")";
  }
  if (f < -0.0005) {
    const a = 0.18 + 0.62 * t;
    return "rgba(214, 90, 79, " + a.toFixed(3) + ")";
  }
  return "rgba(107, 119, 136, 0.25)";
}

export function createInvasion(deps) {
  const {
    T, fmtNum, fmtPct, fmtInt, fmtSigned, lineageName, getPresets, getIslandByTopo, getAppTopo, getAppSeed, getLabVec, loadInLab,
  } = deps;

  const state = {
    inited: false,
    dirty: true,
    topo: "continent",
    preset: "fast",
    baseSeed: 2026,
    pipAxis: "tax",
    auditTarget: "market_republic",
    matrix: null,
    pip: null,
    audit: null,
    runLabVec: null,
    jobMatrix: 0,
    jobPip: 0,
    jobAudit: 0,
  };

  const I = () => T().invasion || {};

  function axisLabel(ax) {
    const a = T().axes && T().axes[ax];
    return typeof a === "string" ? a : (a && a.name) || ax;
  }
  function axisShort(ax) {
    // axisShort liegt unter T().evolution (wie in evolution.js)
    const ev = T().evolution || {};
    const s = (ev.axisShort && ev.axisShort[ax]) || (T().axisShort && T().axisShort[ax]);
    return s || ax;
  }
  function topoName(topo) {
    return (T().topologies && T().topologies[topo]) || topo;
  }
  function presetMeta(idx) {
    return LINEAGE_META[idx] || { color: "#ccc" };
  }
  function presetName(id) {
    const presets = getPresets().presets;
    const idx = presets.findIndex((p) => p.id === id);
    return idx >= 0 ? lineageName(idx) : id;
  }

  function buildBaseFactions(island) {
    const presets = getPresets();
    return presets.presets.map((p, i) => ({
      id: p.id,
      name_en: p.name_en,
      name_de: p.name_de,
      label: p.name_en || p.id,
      lineageId: i,
      startProvince: island.startCapitals[i],
      vector: AXIS_NAMES.map((a) => p.vector[a]),
    }));
  }

  // ---------------- selects ----------------
  function populateSelects() {
    const p = I();
    const topoSel = $("ivTopo");
    if (topoSel) {
      for (const o of topoSel.querySelectorAll("option")) o.textContent = topoName(o.value);
      topoSel.value = state.topo;
    }
    const preSel = $("ivMode");
    if (preSel) {
      for (const o of preSel.querySelectorAll("option")) o.textContent = o.value === "deep" ? p.modeDeep : p.modeFast;
      preSel.value = state.preset;
    }
    const axSel = $("ivPipAxis");
    if (axSel) {
      axSel.innerHTML = "";
      for (const ax of AXIS_NAMES) {
        const o = document.createElement("option");
        o.value = ax;
        o.textContent = axisLabel(ax);
        axSel.appendChild(o);
      }
      axSel.value = state.pipAxis;
    }
    const tgtSel = $("ivAuditTarget");
    if (tgtSel) {
      tgtSel.innerHTML = "";
      for (const pr of getPresets().presets) {
        const o = document.createElement("option");
        o.value = pr.id;
        o.textContent = presetName(pr.id);
        tgtSel.appendChild(o);
      }
      const ow = document.createElement("option");
      ow.value = "workshop";
      ow.textContent = p.auditWorkshop || "Workshop";
      tgtSel.appendChild(ow);
      tgtSel.value = state.auditTarget;
    }
    if ($("ivBaseSeed")) $("ivBaseSeed").value = String(state.baseSeed);
  }

  function island() {
    const topo = TOPOS.includes(state.topo) ? state.topo : "continent";
    return getIslandByTopo(topo);
  }
  function opts() {
    return { preset: state.preset === "deep" ? "deep" : "fast", baseSeed: state.baseSeed };
  }

  function targetVector() {
    if (state.auditTarget === "workshop") {
      const lab = getLabVec ? getLabVec() : null;
      return lab ? lab.map((v) => clamp(Number(v) || 0, 0, 1)) : [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
    }
    const pr = getPresets().presets.find((x) => x.id === state.auditTarget);
    return pr ? AXIS_NAMES.map((a) => pr.vector[a]) : [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
  }

  // ================= Module A: 4x4 matrix =================
  function runMatrix() {
    const jobId = ++state.jobMatrix;
    const btn = $("ivMatrixRun");
    if (btn) btn.disabled = true;
    const sec = $("tab-invasion");
    if (sec) sec.dataset.ivMatrixDone = "0";
    setTimeout(() => {
      if (jobId !== state.jobMatrix) return;
      const isl = island();
      const bf = buildBaseFactions(isl);
      const t0 = performance.now();
      state.matrix = runClassicInvasionMatrix(isl, bf, opts());
      state.matrix._ms = performance.now() - t0;
      if (btn) btn.disabled = false;
      renderMatrix();
      if (sec) sec.dataset.ivMatrixDone = "1";
    }, 0);
  }

  function drawMatrix() {
    const cv = $("ivMatrixCanvas");
    if (!cv || !state.matrix) return;
    const m = state.matrix;
    const N = m.matrix.length;
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 420;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 300 : 360);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0c141f";
    ctx.fillRect(0, 0, w, h);
    ctx.textBaseline = "middle";
    ctx.font = (narrow ? 10 : 11) + "px system-ui, sans-serif";
    let maxRowW = 0;
    for (let i = 0; i < N; i++) maxRowW = Math.max(maxRowW, ctx.measureText(axisShort4(i)).width);
    const axisCaptionX = narrow ? 10 : 12;
    const axisClear = narrow ? 20 : 24;
    const padL = Math.max(narrow ? 58 : 74, Math.ceil(axisClear + maxRowW + 8));
    const padT = narrow ? 42 : 48, padR = 14, padB = 16;
    const gw = w - padL - padR, gh = h - padT - padB;
    const cell = Math.min(gw / N, gh / N);
    const ox = padL, oy = padT;
    let scale = 0.02;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) scale = Math.max(scale, Math.abs(m.matrix[i][j]));
    // column headers (invader y)
    ctx.save();
    ctx.textAlign = "center";
    for (let j = 0; j < N; j++) {
      ctx.fillStyle = presetMeta(j).color;
      ctx.fillText(axisShort4(j), ox + j * cell + cell / 2, oy - (narrow ? 14 : 16));
    }
    ctx.restore();
    // cells + row headers (resident x)
    for (let i = 0; i < N; i++) {
      ctx.save();
      ctx.textAlign = "right";
      ctx.fillStyle = presetMeta(i).color;
      ctx.fillText(axisShort4(i), ox - 6, oy + i * cell + cell / 2);
      ctx.restore();
      for (let j = 0; j < N; j++) {
        const x = ox + j * cell, y = oy + i * cell;
        const f = m.matrix[i][j];
        ctx.fillStyle = i === j ? "rgba(255,255,255,0.05)" : fitnessColor(f, scale);
        ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.strokeRect(x + 1, y + 1, cell - 2, cell - 2);
        ctx.fillStyle = i === j ? "#8795a6" : (Math.abs(f) / scale > 0.55 ? "#0c141f" : "#eef4fb");
        ctx.textAlign = "center";
        ctx.fillText(fmtNum(f, 3), x + cell / 2, y + cell / 2);
      }
    }
    // axis captions
    ctx.fillStyle = "#9fb0c2";
    ctx.textAlign = "center";
    ctx.font = (narrow ? 9 : 10) + "px system-ui, sans-serif";
    ctx.fillText(I().matrixColAxis || "Invader y", ox + (N * cell) / 2, 10);
    ctx.save();
    ctx.translate(axisCaptionX, oy + (N * cell) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(I().matrixRowAxis || "Resident x", 0, 0);
    ctx.restore();
  }
  function axisShort4(idx) {
    const name = presetName(getPresets().presets[idx].id);
    return name.length > 10 ? name.slice(0, 9) + "." : name;
  }

  function renderMatrix() {
    if (!state.matrix) return;
    const p = I();
    const a = state.matrix.analysis;
    drawMatrix();
    // badges
    const badges = [];
    const essTxt = a.essLabels.length ? a.essLabels.map((id) => presetName(id)).join(", ") : (p.badgeNoEss || "none");
    badges.push(badge(a.essLabels.length ? "iv-b-ess" : "iv-b-neutral", (p.badgeEss || "ESS") + ": " + essTxt));
    badges.push(badge(a.condorcetLabels.length ? "iv-b-ess" : "iv-b-neutral", (p.badgeCondorcet || "Condorcet") + ": " + (a.condorcetLabels.length ? a.condorcetLabels.map((id) => presetName(id)).join(", ") : (p.badgeNone || "-"))));
    badges.push(badge(a.coexistenceCount ? "iv-b-coex" : "iv-b-neutral", (p.badgeCoex || "Coexistence") + ": " + a.coexistenceCount));
    badges.push(badge(a.bistableCount ? "iv-b-bist" : "iv-b-neutral", (p.badgeBist || "Bistability") + ": " + a.bistableCount));
    badges.push(badge(a.hasIntransitiveCycle ? "iv-b-rps" : "iv-b-neutral", (p.badgeRps || "RPS cycle") + ": " + a.cycles.length));
    $("ivMatrixBadges").innerHTML = badges.join("");
    // summary
    let summary;
    if (a.essLabels.length) summary = tpl(p.matrixSumEss, { labels: a.essLabels.map((id) => presetName(id)).join(", ") });
    else if (a.hasIntransitiveCycle) summary = p.matrixSumRps;
    else if (a.coexistenceCount) summary = p.matrixSumCoex;
    else if (a.bistableCount) summary = p.matrixSumBist;
    else summary = p.matrixSumMixed;
    $("ivMatrixSummary").textContent = summary || "";
    if ($("ivMatrixInfo")) $("ivMatrixInfo").textContent = tpl(p.runInfoShort, { topo: topoName(state.matrix.topology), preset: state.preset === "deep" ? p.modeDeep : p.modeFast, ms: fmtInt(state.matrix._ms || 0) });
  }
  function badge(cls, text) {
    return '<span class="pt-badge iv-badge ' + cls + '">' + esc(text) + "</span>";
  }

  // ================= Module B: PIP =================
  function runPip() {
    const jobId = ++state.jobPip;
    const btn = $("ivPipRun");
    if (btn) btn.disabled = true;
    const sec = $("tab-invasion");
    if (sec) sec.dataset.ivPipDone = "0";
    setTimeout(() => {
      if (jobId !== state.jobPip) return;
      const isl = island();
      const bf = buildBaseFactions(isl);
      const t0 = performance.now();
      state.pip = runPairwiseInvasionPlot(isl, bf, { ...opts(), axis: state.pipAxis });
      state.pip._ms = performance.now() - t0;
      if (btn) btn.disabled = false;
      renderPip();
      if (sec) sec.dataset.ivPipDone = "1";
    }, 0);
  }

  function drawPip() {
    const cv = $("ivPipCanvas");
    if (!cv || !state.pip) return;
    const pip = state.pip;
    const G = pip.gridValues.length;
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 420;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 300 : 380);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0c141f";
    ctx.fillRect(0, 0, w, h);
    const padL = narrow ? 48 : 58, padT = 16, padR = 16, padB = narrow ? 40 : 44;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    const ox = padL, oy = padT;
    const gv = pip.gridValues;
    const lo = gv[0], hi = gv[G - 1], span = hi - lo || 1;
    const X = (v) => ox + ((v - lo) / span) * plotW;
    const Y = (v) => oy + plotH - ((v - lo) / span) * plotH;
    let scale = 0.02;
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) scale = Math.max(scale, Math.abs(pip.fitnessGrid[i][j]));
    // coloured patches: resident x (horizontal) vs invader y (vertical)
    const cw = plotW / G, ch = plotH / G;
    for (let i = 0; i < G; i++) {
      for (let j = 0; j < G; j++) {
        if (i === j) continue;
        const f = pip.fitnessGrid[i][j];
        ctx.fillStyle = fitnessColor(f, scale);
        const x = ox + (i / G) * plotW;
        const y = oy + plotH - ((j + 1) / G) * plotH;
        ctx.fillRect(x, y, cw + 0.6, ch + 0.6);
      }
    }
    // diagonal
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(X(lo), Y(lo));
    ctx.lineTo(X(hi), Y(hi));
    ctx.stroke();
    // selection gradient arrows along diagonal
    ctx.lineWidth = 1.2;
    for (let i = 0; i < G; i++) {
      const g = pip.analysis.gradient[i];
      if (!Number.isFinite(g) || Math.abs(g) < 1e-4) continue;
      const cx = X(gv[i]), cy = Y(gv[i]);
      const dir = g > 0 ? 1 : -1;
      const len = clamp(Math.abs(g) * 40, 5, 16);
      const dx = (dir * len) / Math.SQRT2;
      ctx.strokeStyle = dir > 0 ? "rgba(122,215,160,0.9)" : "rgba(242,179,172,0.9)";
      ctx.beginPath();
      ctx.moveTo(cx - dx * 0.5, cy + dx * 0.5);
      ctx.lineTo(cx + dx * 0.5, cy - dx * 0.5);
      ctx.stroke();
      const hx = cx + dx * 0.5, hy = cy - dx * 0.5;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx - dir * 4, hy + dir * 1.5);
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx - dir * 1.5, hy + dir * 4);
      ctx.stroke();
    }
    // singular points
    for (const sp of pip.analysis.singularPoints) {
      const cx = X(sp.xStar), cy = Y(sp.xStar);
      const col = sp.kind === "CSS" ? "#7fd6a0" : sp.kind === "EBP" ? "#f5b95b" : sp.kind === "Repeller" ? "#d65a4f" : "#c58cf0";
      ctx.fillStyle = col;
      ctx.strokeStyle = "#0c141f";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // axes ticks with measureText spacing
    ctx.fillStyle = "#9fb0c2";
    ctx.font = (narrow ? 9 : 10) + "px system-ui, sans-serif";
    ctx.textBaseline = "top";
    ctx.textAlign = "center";
    const ticks = [lo, lo + span * 0.25, lo + span * 0.5, lo + span * 0.75, hi];
    let lastRight = -Infinity;
    for (const tv of ticks) {
      const label = fmtNum(tv, 2);
      const tw = ctx.measureText(label).width;
      const px = X(tv);
      if (px - tw / 2 < lastRight + 12) continue;
      ctx.fillText(label, px, oy + plotH + 4);
      lastRight = px + tw / 2;
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.moveTo(px, oy + plotH);
      ctx.lineTo(px, oy + plotH + 3);
      ctx.stroke();
    }
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";
    let lastBottom = Infinity;
    for (const tv of ticks) {
      const label = fmtNum(tv, 2);
      const py = Y(tv);
      if (lastBottom - py < 12) continue;
      ctx.fillText(label, ox - 4, py);
      lastBottom = py;
    }
    // captions
    ctx.fillStyle = "#9fb0c2";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(tpl(I().pipXaxis, { axis: axisLabel(pip.axis) }), ox + plotW / 2, h - 2);
    ctx.save();
    ctx.translate(narrow ? 10 : 12, oy + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textBaseline = "top";
    ctx.fillText(tpl(I().pipYaxis, { axis: axisLabel(pip.axis) }), 0, 0);
    ctx.restore();
  }

  function renderPip() {
    if (!state.pip) return;
    const p = I();
    const pip = state.pip;
    drawPip();
    $("ivPipLegend").innerHTML =
      legItem(POS_COLOR, p.pipLegInvade || "Invasion s_x(y) > 0") +
      legItem(NEG_COLOR, p.pipLegDefend || "Defence s_x(y) < 0") +
      legDot("#7fd6a0", "CSS") + legDot("#f5b95b", "EBP") + legDot("#d65a4f", "Repeller") + legDot("#c58cf0", "GardenOfEden");
    // table of singular points
    const rows = pip.analysis.singularPoints.map((sp) => {
      return "<tr><td data-label='" + esc(p.pipColKind || "Type") + "'>" + sp.kind + "</td>" +
        "<td class='num' data-label='x*'>" + fmtNum(sp.xStar, 3) + "</td>" +
        "<td data-label='" + esc(p.pipColConv || "Convergence") + "'>" + (sp.convergenceStable ? (p.pipYes || "stable") : (p.pipNo || "unstable")) + "</td>" +
        "<td data-label='ESS'>" + (sp.isESS ? (p.pipYes || "yes") : (p.pipNo || "no")) + "</td></tr>";
    }).join("");
    $("ivPipBody").innerHTML = rows || "<tr><td colspan='4' class='muted'>" + esc(p.pipNoSing || "No interior singular strategies; boundary attractor: ") + (pip.analysis.boundaryAttractor === "high" ? (p.pipBoundHigh || "high") : pip.analysis.boundaryAttractor === "low" ? (p.pipBoundLow || "low") : (pip.analysis.boundaryAttractor || "-")) + "</td></tr>";
    const nSing = pip.analysis.singularPoints.length;
    $("ivPipSummary").textContent = tpl(p.pipSummary, {
      axis: axisLabel(pip.axis),
      n: nSing,
      strat: nSing === 1 ? (p.pipSingOne || "singular strategy") : (p.pipSingMany || "singular strategies"),
      coex: fmtPct(pip.analysis.mutualInvasibleFraction, 0),
      bist: fmtPct(pip.analysis.bistableFraction, 0),
    });
    if ($("ivPipInfo")) $("ivPipInfo").textContent = tpl(p.runInfoShort, { topo: topoName(pip.topology), preset: state.preset === "deep" ? p.modeDeep : p.modeFast, ms: fmtInt(pip._ms || 0) });
  }
  function legItem(color, text) {
    return '<span class="legend-item"><span class="iv-leg-box" style="background:' + color + '"></span>' + esc(text) + "</span>";
  }
  function legDot(color, text) {
    return '<span class="legend-item"><span class="iv-leg-dot" style="background:' + color + '"></span>' + esc(text) + "</span>";
  }

  // ================= Module C: 7D audit =================
  function runAudit() {
    const jobId = ++state.jobAudit;
    const btn = $("ivAuditRun");
    if (btn) btn.disabled = true;
    const sec = $("tab-invasion");
    if (sec) sec.dataset.ivAuditDone = "0";
    setTimeout(() => {
      if (jobId !== state.jobAudit) return;
      const isl = island();
      const bf = buildBaseFactions(isl);
      const tv = targetVector();
      const t0 = performance.now();
      state.audit = runMutantInvasionAudit(isl, bf, tv, opts());
      state.audit._ms = performance.now() - t0;
      state.audit._targetId = state.auditTarget;
      state.runLabVec = state.auditTarget === "workshop" ? tv.slice() : null;
      if (btn) btn.disabled = false;
      renderAudit();
      if (sec) sec.dataset.ivAuditDone = "1";
    }, 0);
  }

  function auditBars() {
    const au = state.audit;
    const bars = [];
    for (const r of au.axialResults) {
      bars.push({ label: axisShort(r.axis) + " -", fitness: r.minusFitness, src: "axial" });
      bars.push({ label: axisShort(r.axis) + " +", fitness: r.plusFitness, src: "axial" });
    }
    for (const c of au.vsClassics) {
      bars.push({ label: presetName(c.id), fitness: c.classicInvadesTarget, src: "classic" });
    }
    return bars;
  }

  function drawAudit() {
    const cv = $("ivAuditCanvas");
    if (!cv || !state.audit) return;
    const bars = auditBars();
    const eps = state.audit.config.eps;
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 420;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 360 : 420);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0c141f";
    ctx.fillRect(0, 0, w, h);
    ctx.font = (narrow ? 9 : 10) + "px system-ui, sans-serif";
    let maxLab = 0;
    for (const b of bars) maxLab = Math.max(maxLab, ctx.measureText(b.label).width);
    let maxValW = 0;
    for (const b of bars) maxValW = Math.max(maxValW, ctx.measureText(fmtSigned(b.fitness, 3)).width);
    const valPad = Math.ceil(maxValW) + 8;
    const padL = Math.round(Math.min(w * 0.38, Math.max(narrow ? 52 : 64, maxLab + 10))), padT = 14, padR = 10, padB = 26;
    const plotL = padL + valPad;
    const plotW = Math.max(60, w - plotL - padR - valPad), plotH = h - padT - padB;
    const n = bars.length;
    const rowH = plotH / n;
    let mx = eps * 2;
    for (const b of bars) mx = Math.max(mx, Math.abs(b.fitness));
    mx = mx * 1.05;
    const X = (v) => plotL + ((v + mx) / (2 * mx)) * plotW;
    // zero line + eps band
    ctx.fillStyle = "rgba(245,185,91,0.08)";
    ctx.fillRect(X(-eps), padT, X(eps) - X(-eps), plotH);
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(0), padT); ctx.lineTo(X(0), padT + plotH); ctx.stroke();
    ctx.font = (narrow ? 9 : 10) + "px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    for (let i = 0; i < n; i++) {
      const b = bars[i];
      const y = padT + i * rowH;
      const canInvade = b.fitness > eps;
      ctx.fillStyle = canInvade ? NEG_COLOR : (b.fitness < -eps ? POS_COLOR : NEU_COLOR);
      const x0 = X(0), x1 = X(b.fitness);
      ctx.fillRect(Math.min(x0, x1), y + rowH * 0.18, Math.abs(x1 - x0), rowH * 0.64);
      ctx.fillStyle = b.src === "classic" ? "#f5d27a" : "#c3d0dd";
      ctx.textAlign = "right";
      ctx.fillText(b.label, padL - 5, y + rowH / 2);
      ctx.fillStyle = "#9fb0c2";
      const isPos = b.fitness > 0;
      ctx.textAlign = isPos ? "left" : "right";
      const vx = isPos ? x1 + 4 : x1 - 4;
      ctx.fillText(fmtSigned(b.fitness, 3), vx, y + rowH / 2);
    }
    ctx.fillStyle = "#9fb0c2";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(I().auditXaxis || "Invasion fitness s_u(mutant) (red = can invade u*)", padL + plotW / 2, h - 2);
  }

  function invaderLabel(label) {
    const p = I();
    const m = /^(\w+) ([+-])$/.exec(String(label || ""));
    if (m && AXIS_NAMES.includes(m[1])) return axisLabel(m[1]) + " " + (m[2] === "+" ? "+" : "−") + " " + (p.auditMutant || "mutant");
    if (getPresets().presets.some((x) => x.id === label)) return presetName(label);
    return String(label || "");
  }

  function renderAudit() {
    if (!state.audit) return;
    const p = I();
    const au = state.audit;
    drawAudit();
    const s = au.summary;
    const verdict = s.isLocallyESS ? (p.auditVerdictEss || "Locally ESS (all axial mutants repelled)") : (p.auditVerdictNoEss || "Not locally ESS");
    const badges = [];
    badges.push(badge(s.isLocallyESS ? "iv-b-ess" : "iv-b-rps", verdict));
    badges.push(badge("iv-b-neutral", (p.auditScore || "ESS score") + ": " + fmtNum(s.essScore, 2) + " (" + (s.repelledAxial + s.repelledClassics) + "/" + (s.totalAxialMutants + s.totalClassics) + ")"));
    $("ivAuditBadges").innerHTML = badges.join("");
    // strongest invader + action
    const si = s.strongestInvader;
    const actionWrap = $("ivAuditAction");
    if (si) {
      $("ivAuditStrongest").textContent = tpl(p.auditStrongest, { label: invaderLabel(si.label), f: fmtNum(si.fitness, 3) });
      if (si.fitness > au.config.eps && loadInLab) {
        actionWrap.hidden = false;
        $("ivAuditOpenBtn").textContent = p.auditOpenWorkshop || "Open strongest attacker in Lab";
        $("ivAuditOpenBtn").dataset.vec = AXIS_NAMES.map((a) => si.vector[a]).join(",");
      } else {
        actionWrap.hidden = true;
      }
    } else {
      $("ivAuditStrongest").textContent = p.auditNoInvader || "No invader beats u*.";
      actionWrap.hidden = true;
    }
    // local evolution direction (strongest positive axial gradient toward improvement)
    let best = null;
    for (const r of au.axialResults) {
      const g = r.gradient;
      if (!best || Math.abs(g) > Math.abs(best.gradient)) best = r;
    }
    $("ivAuditDirection").textContent = best
      ? tpl(p.auditDirection, { axis: axisLabel(best.axis), dir: best.gradient > 0 ? (p.auditUp || "upward") : (p.auditDown || "downward"), g: fmtSigned(best.gradient, 3) })
      : "";
    if ($("ivAuditInfo")) $("ivAuditInfo").textContent = tpl(p.runInfoShort, { topo: topoName(au.topology), preset: state.preset === "deep" ? p.modeDeep : p.modeFast, ms: fmtInt(au._ms || 0) });
  }

  // ---------------- events ----------------
  function bindEvents() {
    $("ivTopo")?.addEventListener("change", (e) => { state.topo = e.target.value; markDirtyAll(); runAll(); });
    $("ivMode")?.addEventListener("change", (e) => { state.preset = e.target.value === "deep" ? "deep" : "fast"; markDirtyAll(); runAll(); });
    $("ivBaseSeed")?.addEventListener("change", (e) => {
      state.baseSeed = clamp(parseInt(e.target.value, 10) || 2026, 1, 999999);
      e.target.value = String(state.baseSeed);
      markDirtyAll(); runAll();
    });
    $("ivMatrixRun")?.addEventListener("click", runMatrix);
    $("ivPipRun")?.addEventListener("click", runPip);
    $("ivPipAxis")?.addEventListener("change", (e) => { state.pipAxis = AXIS_NAMES.includes(e.target.value) ? e.target.value : "tax"; runPip(); });
    $("ivAuditRun")?.addEventListener("click", runAudit);
    $("ivAuditTarget")?.addEventListener("change", (e) => { state.auditTarget = e.target.value; runAudit(); });
    $("ivAuditOpenBtn")?.addEventListener("click", (e) => {
      const vec = (e.target.dataset.vec || "").split(",").map(Number);
      if (vec.length === 7 && loadInLab) loadInLab(vec, I().auditStrongestShort || "Strongest invader");
    });
  }

  function markDirtyAll() { state.dirty = true; }
  function runAll() {
    runMatrix();
    runPip();
    runAudit();
  }

  function renderAll() {
    renderMatrix();
    renderPip();
    renderAudit();
  }

  return {
    init() {
      if (state.inited) return;
      state.inited = true;
      const appTopo = getAppTopo ? getAppTopo() : "continent";
      state.topo = TOPOS.includes(appTopo) ? appTopo : "continent";
      state.baseSeed = getAppSeed ? getAppSeed() : 2026;
      populateSelects();
      bindEvents();
    },
    onShow() {
      if (state.dirty || !state.matrix) {
        state.dirty = false;
        // yield to let the tab paint before the (sub-second) fast run
        requestAnimationFrame(() => runAll());
      } else {
        const lab = getLabVec ? getLabVec() : null;
        if (state.auditTarget === "workshop" && lab && state.runLabVec && lab.some((v, i) => Math.abs(Number(v) - state.runLabVec[i]) > 1e-9)) runAudit();
        else renderAll();
      }
    },
    // v2.6 Permalink: ivaxis, ivmode, ivtarget (nur vor dem ersten Lauf bzw. mit Neuberechnung)
    applyPermalink(pl) {
      if (!pl) return false;
      let changed = false;
      if (pl.ivaxis && AXIS_NAMES.includes(pl.ivaxis) && pl.ivaxis !== state.pipAxis) { state.pipAxis = pl.ivaxis; changed = true; }
      if ((pl.ivmode === "fast" || pl.ivmode === "deep") && pl.ivmode !== state.preset) { state.preset = pl.ivmode; changed = true; }
      if (pl.ivtarget && pl.ivtarget !== state.auditTarget && (pl.ivtarget === "workshop" || getPresets().presets.some((x) => x.id === pl.ivtarget))) { state.auditTarget = pl.ivtarget; changed = true; }
      if (changed) {
        state.dirty = true;
        populateSelects();
        if ($("tab-invasion")?.classList.contains("active") && state.matrix) { state.dirty = false; runAll(); }
      }
      return changed;
    },
    onLangChange() {
      populateSelects();
      renderAll();
    },
    onResize() {
      if ($("tab-invasion")?.classList.contains("active")) { drawMatrix(); drawPip(); drawAudit(); }
    },
    _state: state,
  };
}
