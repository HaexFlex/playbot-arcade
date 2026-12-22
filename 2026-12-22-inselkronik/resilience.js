// Inselkronik v2.5 — Tab 12: Hebel & Resilienz (Morris-Screening, Sobol-Jansen-Varianzzerlegung, Resilienz-Scorecard)
// Non-invasive over PHASE3_FREEZE; uses sim/sensitivity_resilience_v2.mjs read-only. 0 ideology branches, 0 Eszett.
import { AXIS_NAMES } from "./sim/insel_core.mjs";
import { generateIsland } from "./sim/island_gen.mjs";
import {
  OBJECTIVE_KEYS,
  SENSITIVITY_PRESETS,
  runMorrisScreening,
  runSobolAnalysis,
  runResilienceAudit,
} from "./sim/sensitivity_resilience_v2.mjs";
import { LINEAGE_META } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const tpl = (s, vars) => String(s || "").replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ""));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const TOPOS = ["continent", "twin_islands", "ring_atoll", "resource_bottleneck", "sym_continent"];
const STRESS_TOPO = "resource_bottleneck";
const AXIS_COLORS = ["#f5d27a", "#5cc8e0", "#c58cf0", "#7fd6a0", "#ff9f6b", "#ff7ab8", "#9fb4ff"];
const S1_COLOR = "#5cc8e0";
const INT_COLOR = "#f5b95b";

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

// «Nice» Obergrenze fuer Achsen (1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 x 10^k)
function niceMax(v) {
  if (!(v > 0) || !Number.isFinite(v)) return 1;
  const e = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / e;
  const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  for (const s of steps) if (f <= s + 1e-9) return s * e;
  return 10 * e;
}

export function createResilience(deps) {
  const {
    T, fmtNum, fmtPct, fmtInt, fmtSigned, lineageName, getPresets, getIslandByTopo, getAppTopo, getAppSeed, getLabVec, loadInLab,
  } = deps;

  const state = {
    inited: false,
    dirty: true,
    topo: "continent",
    preset: "fast",
    objective: "share",
    baseSeed: 2026,
    morris: null,
    sobol: null,
    resil: null,
    runLabVec: null,
    jobId: 0,
    running: false,
    lastMs: 0,
    lastTopo: "continent",
    lastPreset: "fast",
    lastStageMs: { morris: 0, sobol: 0, resil: 0 },
  };

  const R = () => T().resilience || {};

  function objLabel(k) {
    const p = R();
    return { share: p.objShare, happiness: p.objHappiness, wealth: p.objWealth, equality: p.objEquality }[k] || k;
  }
  function fmtObj(k, v) {
    if (!Number.isFinite(v)) return "—";
    if (k === "share") return fmtPct(v, 1);
    if (k === "wealth") return fmtNum(v, 2);
    return fmtNum(v, 3);
  }
  function axisLabel(ax) {
    const a = T().axes && T().axes[ax];
    return typeof a === "string" ? a : (a && a.name) || ax;
  }
  function topoName(topo) {
    return (T().topologies && T().topologies[topo]) || topo;
  }
  function targetName(t) {
    if (t.id === "workshop") return R().workshopOrder || t.label;
    if (t.presetIndex !== null && t.presetIndex !== undefined) return lineageName(t.presetIndex);
    return t.label;
  }
  function targetColor(t) {
    if (t.id === "workshop") return "#ff7ab8";
    return (t.presetIndex !== null && LINEAGE_META[t.presetIndex]) ? LINEAGE_META[t.presetIndex].color : "#ccc";
  }

  function buildBaseFactions(island) {
    const presets = getPresets();
    return presets.presets.map((p, i) => ({
      id: p.id,
      name_en: p.name_en,
      name_de: p.name_de,
      lineageId: i,
      startProvince: island.startCapitals[i],
      vector: AXIS_NAMES.map((a) => p.vector[a]),
    }));
  }

  function populateSelects() {
    const p = R();
    const objSel = $("rsObjective");
    if (objSel) {
      objSel.innerHTML = "";
      for (const k of OBJECTIVE_KEYS) {
        const o = document.createElement("option");
        o.value = k;
        o.textContent = objLabel(k);
        objSel.appendChild(o);
      }
      objSel.value = state.objective;
    }
    const topoSel = $("rsTopo");
    if (topoSel) {
      for (const o of topoSel.querySelectorAll("option")) o.textContent = topoName(o.value);
      topoSel.value = state.topo;
    }
    const preSel = $("rsPreset");
    if (preSel) {
      for (const o of preSel.querySelectorAll("option")) o.textContent = o.value === "deep" ? p.presetDeep : p.presetFast;
      preSel.value = state.preset;
    }
    if ($("rsBaseSeed")) $("rsBaseSeed").value = String(state.baseSeed);
  }

  function setProgress(active, done, total, label) {
    const box = $("rsProgress");
    if (!box) return;
    box.hidden = !active;
    if ($("rsProgressFill")) $("rsProgressFill").style.width = (total > 0 ? Math.round((done / total) * 100) : 0) + "%";
    if ($("rsProgressText")) $("rsProgressText").textContent = active ? label + (total > 1 ? " " + done + " / " + total : "") : "";
  }

  // Drei Stufen nacheinander, je in einem eigenen Makrotask (UI bleibt bedienbar, Fortschritt sichtbar).
  function startRun() {
    const jobId = ++state.jobId;
    state.dirty = false;
    state.running = true;
    const t0 = performance.now();
    const topo = TOPOS.includes(state.topo) ? state.topo : "continent";
    const preset = state.preset === "deep" ? "deep" : "fast";
    const island = getIslandByTopo(topo);
    const baseFactions = buildBaseFactions(island);
    const labVec = getLabVec ? AXIS_NAMES.map((_, i) => clamp(Number(getLabVec()[i]) || 0, 0, 1)) : null;
    // Korrekte Stress-Topologie explizit uebergeben (das Modul baut sie sonst mit vertauschter Argumentreihenfolge).
    const stressSeed = ((state.baseSeed ^ 0x67656f31) >>> 0) || 1;
    const stressIsland = generateIsland(STRESS_TOPO, stressSeed);
    const sec = $("tab-resilience");
    if (sec) sec.dataset.rsDone = "0";
    if ($("rsRunBtn")) $("rsRunBtn").disabled = true;
    const p = R();
    setProgress(true, 0, 3, p.progressMorris || "");

    const common = { preset, baseSeed: state.baseSeed };
    const stages = [
      ["morris", () => runMorrisScreening(island, baseFactions, common), p.progressSobol],
      ["sobol", () => runSobolAnalysis(island, baseFactions, common), p.progressResil],
      ["resil", () => runResilienceAudit(island, baseFactions, {
        ...common, stressIsland, customVector: labVec || undefined, customId: "workshop", customLabel: "Workshop",
      }), ""],
    ];
    const results = {};
    const runStage = (i) => {
      if (jobId !== state.jobId) return;
      const [key, fn, nextLabel] = stages[i];
      const ts = performance.now();
      results[key] = fn();
      state.lastStageMs[key] = performance.now() - ts;
      if (i + 1 < stages.length) {
        setProgress(true, i + 1, 3, nextLabel || "");
        setTimeout(() => runStage(i + 1), 0);
        return;
      }
      state.morris = results.morris;
      state.sobol = results.sobol;
      state.resil = results.resil;
      state.runLabVec = labVec;
      state.lastMs = performance.now() - t0;
      state.lastTopo = topo;
      state.lastPreset = preset;
      state.running = false;
      setProgress(false, 0, 1, "");
      if ($("rsRunBtn")) $("rsRunBtn").disabled = false;
      renderAll();
      if (sec) sec.dataset.rsDone = "1";
    };
    setTimeout(() => runStage(0), 0);
  }

  // ---------- Klassifikation Morris ----------
  function morrisClass(a, maxMuStar) {
    if (!(a.muStar > 1e-9) || a.muStar < 0.1 * maxMuStar) return "negligible";
    return a.nonlinearityRatio >= 1 ? "nonlinear" : "monotone";
  }
  function classLabel(c) {
    const p = R();
    return c === "negligible" ? p.clsNegligible : c === "nonlinear" ? p.clsNonlinear : p.clsMonotone;
  }

  function renderKpis() {
    const p = R();
    const k = state.objective;
    const m = state.morris && state.morris.objectives[k];
    const s = state.sobol && state.sobol.objectives[k];
    if (!m || !s || !state.resil) return;
    const top = m.ranking[0];
    $("rsKpiLever").textContent = top ? axisLabel(top.axis) : "—";
    $("rsKpiLeverSub").textContent = top ? tpl(p.kpiLeverSub, { m: fmtNum(top.muStar, 3), s: fmtNum(top.normalizedImportance * 100, 0) }) : "";
    const topSt = s.ranking[0];
    $("rsKpiSobol").textContent = topSt ? axisLabel(topSt.axis) : "—";
    $("rsKpiSobolSub").textContent = topSt ? tpl(p.kpiSobolSub, { t: fmtNum(topSt.ST, 2), f: fmtNum(topSt.S1, 2) }) : "";
    $("rsKpiInter").textContent = fmtNum(s.totalInteractionShare, 2);
    $("rsKpiInterSub").textContent = s.topInteractionAxis
      ? tpl(p.kpiInterSub, { a: axisLabel(s.topInteractionAxis.axis), v: fmtNum(s.topInteractionAxis.interaction, 2) }) : "";
    const rk = state.resil.ranking[0];
    const best = rk ? state.resil.targets.find((t) => t.id === rk.id) : null;
    $("rsKpiResil").textContent = best ? targetName(best) : "—";
    $("rsKpiResilSub").textContent = rk ? tpl(p.kpiResilSub, { v: fmtNum(rk.resilienceScore, 2) }) : "";
    if ($("rsRunInfo")) {
      const mc = state.morris.config, sc = state.sobol.config, rc = state.resil.config;
      $("rsRunInfo").textContent = tpl(p.runInfo, {
        topo: topoName(state.lastTopo), preset: state.lastPreset === "deep" ? p.presetDeep : p.presetFast,
        y: fmtInt(mc.ticks * 5), runs: fmtInt(mc.totalSimRuns + sc.totalSimRuns + rc.totalSimRuns), ms: fmtInt(state.lastMs),
      });
    }
  }

  // ---------- Sektion A: Morris ----------
  function drawMorris() {
    const cv = $("rsMorrisCanvas");
    if (!cv || !state.morris) return;
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 480;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 320 : 380);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0c141f";
    ctx.fillRect(0, 0, w, h);
    const padL = 68, padR = 28, padT = 18, padB = 42;
    const m = state.morris.objectives[state.objective];
    const pts = m.axes.map((a, i) => ({ a, i, x: Math.max(0, a.muStar), y: Math.max(0, a.sigma) }));
    const xMax = niceMax(Math.max(1e-6, ...pts.map((q) => q.x)) * 1.12);
    let yMax = niceMax(Math.max(1e-6, ...pts.map((q) => q.y), 0.5 * xMax) * 1.12);
    const X = (v) => padL + (v / xMax) * (w - padL - padR);
    const Y = (v) => h - padB - (v / yMax) * (h - padT - padB);

    ctx.font = "11px ui-monospace, Menlo, Consolas, monospace";
    ctx.lineWidth = 1;
    const N = 4;
    for (let i = 0; i <= N; i++) {
      const vx = (xMax * i) / N, vy = (yMax * i) / N;
      ctx.strokeStyle = "rgba(255,255,255,0.07)";
      ctx.beginPath(); ctx.moveTo(X(vx), padT); ctx.lineTo(X(vx), h - padB); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(padL, Y(vy)); ctx.lineTo(w - padR, Y(vy)); ctx.stroke();
      ctx.fillStyle = "#8fa3b8";
      ctx.textAlign = i === 0 ? "left" : i === N ? "right" : "center";
      ctx.fillText(fmtNum(vx, xMax < 0.5 ? 3 : xMax < 5 ? 2 : 1), X(vx), h - padB + 15);
      ctx.textAlign = "right";
      ctx.fillText(fmtNum(vy, yMax < 0.5 ? 3 : yMax < 5 ? 2 : 1), padL - 6, Y(vy) + 4);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, h - padB); ctx.lineTo(w - padR, h - padB); ctx.stroke();

    // Diagonal-Referenzlinien sigma = k * mu*
    const refs = [[0.5, "σ/μ* = 0,5"], [1.0, "σ/μ* = 1"]];
    if ((document.documentElement.lang || "").startsWith("en")) { refs[0][1] = "σ/μ* = 0.5"; refs[1][1] = "σ/μ* = 1"; }
    const refSegs = [];
    for (const [k, lbl] of refs) {
      const xe = Math.min(xMax, yMax / k);
      const ye = k * xe;
      ctx.save();
      ctx.strokeStyle = k === 1 ? "rgba(245, 185, 91, 0.6)" : "rgba(160, 180, 200, 0.45)";
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(xe), Y(ye)); ctx.stroke();
      ctx.restore();
      refSegs.push({ x0: X(0), y0: Y(0), x1: X(xe), y1: Y(ye), lbl });
    }

    ctx.fillStyle = "#d8e2ec";
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(R().morrisX || "μ* →", (padL + w - padR) / 2, h - 6);
    ctx.save();
    ctx.translate(13, (padT + h - padB) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(R().morrisY || "σ →", 0, 0);
    ctx.restore();

    // Punkte
    for (const q of pts) {
      const x = X(q.x), y = Y(q.y);
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fillStyle = AXIS_COLORS[q.i % AXIS_COLORS.length];
      ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = "#0c141f"; ctx.stroke();
    }

    // 2D-Label-Kollisionsvermeidung (Beschriftungen + Referenzlinien-Labels)
    ctx.font = narrow ? "10px system-ui, sans-serif" : "10.5px system-ui, sans-serif";
    const bh = 14;
    const minX = padL + 8, maxX = w - padR + 20, minY = padT + 2, maxY = h - padB - 10;
    const boxOverlap = (a, b, gap) => {
      const ox = Math.max(0, Math.min(a.x + a.w + gap, b.x + b.w + gap) - Math.max(a.x - gap, b.x - gap));
      const oy = Math.max(0, Math.min(a.y + a.h + gap, b.y + b.h + gap) - Math.max(a.y - gap, b.y - gap));
      return ox * oy;
    };
    const placed = [];
    // Referenzlinien-Beschriftung nahe dem Linienende platzieren (feste Kandidaten entlang der Linie)
    for (const seg of refSegs) {
      const tw = ctx.measureText(seg.lbl).width + 6;
      let best = null, bs = Infinity;
      for (const f of [0.97, 0.9, 0.83, 0.76, 0.68]) {
        for (const side of [-1, 1]) {
          const cx = seg.x0 + (seg.x1 - seg.x0) * f, cy = seg.y0 + (seg.y1 - seg.y0) * f;
          const bx = clamp(side < 0 ? cx - tw - 6 : cx + 6, minX, Math.max(minX, maxX - tw));
          const by = clamp(cy - bh / 2 + (side < 0 ? -8 : 8), minY, Math.max(minY, maxY - bh));
          const box = { x: bx, y: by, w: tw, h: bh };
          let score = 0;
          for (const q of pts) score += boxOverlap(box, { x: X(q.x) - 8, y: Y(q.y) - 8, w: 16, h: 16 }, 1) * 500;
          if (score < bs) { bs = score; best = box; }
        }
      }
      placed.push(best);
      ctx.fillStyle = "rgba(200, 210, 220, 0.85)";
      ctx.textAlign = "left";
      ctx.fillText(seg.lbl, best.x + 3, best.y + 10.5);
    }

    const offsets = [
      [10, -17], [10, 5], [-10, -17], [-10, 5],
      [0, -24], [0, 12],
    ];
    for (const r of [24, 38, 54, 74, 98, 126]) {
      for (let k = 0; k < 16; k++) {
        const ang = (k * Math.PI) / 8;
        offsets.push([Math.round(Math.cos(ang) * r), Math.round(Math.sin(ang) * r)]);
      }
    }
    const order = pts.slice().sort((a, b) => b.x - a.x || a.y - b.y);
    ctx.textAlign = "left";
    for (const q of order) {
      const name = axisLabel(q.a.axis);
      const bw = ctx.measureText(name).width + 6;
      const px = X(q.x), py = Y(q.y);
      let best = null, bs = Infinity;
      for (const [dx, dy] of offsets) {
        const rawX = dx < 0 ? px + dx - bw : dx === 0 ? px - bw / 2 : px + dx;
        const rawY = py + dy;
        const bx = clamp(rawX, minX, Math.max(minX, w - 4 - bw));
        const by = clamp(rawY, minY, Math.max(minY, maxY - bh));
        const box = { x: bx, y: by, w: bw, h: bh };
        let score = 0;
        for (const prev of placed) score += boxOverlap(box, prev, 3) * 50000;
        for (const o of pts) score += boxOverlap(box, { x: X(o.x) - 9, y: Y(o.y) - 9, w: 18, h: 18 }, 2) * 5000;
        if (by + bh > h - padB - 12) score += 120;
        score += Math.hypot(bx + bw / 2 - px, by + bh / 2 - py) * 0.5;
        if (score < bs) { bs = score; best = box; }
      }
      placed.push(best);
      const nearX = clamp(px, best.x, best.x + best.w);
      const nearY = clamp(py, best.y, best.y + best.h);
      if (Math.hypot(nearX - px, nearY - py) > 10) {
        ctx.strokeStyle = "rgba(255,255,255,0.38)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(nearX, nearY); ctx.stroke();
      }
      ctx.fillStyle = "rgba(12,20,31,0.85)";
      ctx.fillRect(best.x, best.y, best.w, best.h);
      ctx.fillStyle = AXIS_COLORS[q.i % AXIS_COLORS.length];
      ctx.fillText(name, best.x + 3, best.y + 10.5);
    }
  }

  function renderMorrisLegend() {
    const el = $("rsMorrisLegend");
    if (!el) return;
    const p = R();
    const items = AXIS_NAMES.map((ax, i) => '<span class="pt-leg"><span class="pt-leg-dot" style="background:' + AXIS_COLORS[i] + '"></span>' + esc(axisLabel(ax)) + "</span>");
    items.push('<span class="pt-leg"><span class="rs-leg-dash"></span>' + esc(p.legRef05) + "</span>");
    items.push('<span class="pt-leg"><span class="rs-leg-dash rs-leg-dash-1"></span>' + esc(p.legRef1) + "</span>");
    el.innerHTML = items.join("");
  }

  function renderMorrisTable() {
    const body = $("rsMorrisBody");
    if (!body || !state.morris) return;
    const p = R();
    const m = state.morris.objectives[state.objective];
    const maxMu = Math.max(...m.axes.map((a) => a.muStar));
    const dl = (lbl) => ' data-label="' + esc(lbl || "") + '"';
    body.innerHTML = m.ranking.map((r) => {
      const a = m.axes[r.axisIndex];
      const c = morrisClass(a, maxMu);
      const dir = a.mu > 0.02 * Math.max(maxMu, 1e-9) ? "↑" : a.mu < -0.02 * Math.max(maxMu, 1e-9) ? "↓" : "·";
      return '<tr data-axis="' + esc(a.axis) + '">' +
        '<td class="num mono"' + dl("#") + ">" + r.rank + "</td>" +
        '<td' + dl(p.colAxis) + '><span class="pt-dot" style="background:' + AXIS_COLORS[a.axisIndex] + '"></span>' + esc(axisLabel(a.axis)) + "</td>" +
        '<td class="num mono"' + dl("μ*") + ">" + esc(fmtNum(a.muStar, 3)) + "</td>" +
        '<td class="num mono"' + dl("μ") + ">" + esc(fmtSigned(a.mu, 3)) + ' <span class="rs-dir">' + dir + "</span></td>" +
        '<td class="num mono"' + dl("σ") + ">" + esc(fmtNum(a.sigma, 3)) + "</td>" +
        '<td class="num mono"' + dl("σ/μ*") + ">" + esc(fmtNum(a.nonlinearityRatio, 2)) + "</td>" +
        '<td class="num mono"' + dl(p.colShare) + ">" + esc(fmtPct(a.normalizedImportance, 0)) + "</td>" +
        '<td' + dl(p.colClass) + '><span class="pt-badge rs-cls-' + c + '">' + esc(classLabel(c)) + "</span></td></tr>";
    }).join("");
  }

  // ---------- Sektion B: Sobol ----------
  function drawSobol() {
    const cv = $("rsSobolCanvas");
    if (!cv || !state.sobol) return;
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 480;
    const s = state.sobol.objectives[state.objective];
    const rows = s.ranking.map((r) => s.axes[r.axisIndex]);
    const rowH = narrow ? 34 : 38;
    const padL = narrow ? 104 : 128, padR = 48, padT = 22, padB = 34;
    const { ctx, w, h } = setupCanvas(cv, padT + padB + rows.length * rowH);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0c141f";
    ctx.fillRect(0, 0, w, h);
    const rawLo = Math.min(0, ...rows.map((a) => a.S1));
    const rawHi = Math.max(0.2, ...rows.map((a) => Math.max(a.S1, a.ST)));
    const plotW = Math.max(40, w - padL - padR);
    ctx.font = (narrow ? "10.5px" : "11px") + " ui-monospace, Menlo, Consolas, monospace";
    const maxTicks = plotW < 260 ? 5 : 7;
    const minGap = 12;
    const steps = [0.05, 0.1, 0.2, 0.25, 0.4, 0.5, 1.0, 2.0];
    let lo = 0, hi = 1, ticks = [0, 1];
    for (const st of steps) {
      const cLo = rawLo < 0 ? -Math.ceil((-rawLo * 1.05) / st) * st : 0;
      const cHi = Math.max(st, Math.ceil((rawHi * 1.05) / st) * st);
      const count = Math.round((cHi - cLo) / st) + 1;
      if (count > maxTicks) continue;
      const cTicks = [];
      for (let i = 0; i < count; i++) {
        const v = Math.round((cLo + i * st) * 1e6) / 1e6;
        cTicks.push(Object.is(v, -0) ? 0 : v);
      }
      const cX = (v) => padL + ((v - cLo) / (cHi - cLo)) * plotW;
      let fits = true;
      let prevRight = -Infinity;
      for (let i = 0; i < cTicks.length; i++) {
        const lbl = fmtNum(cTicks[i], 2);
        const tw = ctx.measureText(lbl).width;
        const x = cX(cTicks[i]);
        const left = i === 0 ? x : i === cTicks.length - 1 ? x - tw : x - tw / 2;
        const right = left + tw;
        if (left - prevRight < minGap) { fits = false; break; }
        prevRight = right;
      }
      if (fits) { lo = cLo; hi = cHi; ticks = cTicks; break; }
    }
    const X = (v) => padL + ((v - lo) / (hi - lo)) * plotW;

    // Ticks (alle mit garantierter Mindestluecke >= 12 px)
    ticks.forEach((v, i) => {
      ctx.strokeStyle = Math.abs(v) < 1e-9 ? "rgba(255,255,255,0.32)" : "rgba(255,255,255,0.07)";
      ctx.beginPath(); ctx.moveTo(X(v), padT - 4); ctx.lineTo(X(v), h - padB); ctx.stroke();
      ctx.fillStyle = "#8fa3b8";
      ctx.textAlign = i === 0 ? "left" : i === ticks.length - 1 ? "right" : "center";
      ctx.fillText(fmtNum(v, 2), X(v), h - padB + 15);
    });
    if (lo <= 0 && hi >= 0 && !ticks.some((v) => Math.abs(v) < 1e-9)) {
      ctx.strokeStyle = "rgba(255,255,255,0.32)";
      ctx.beginPath(); ctx.moveTo(X(0), padT - 4); ctx.lineTo(X(0), h - padB); ctx.stroke();
    }
    ctx.fillStyle = "#d8e2ec";
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(R().sobolX || "S →", (padL + w - padR) / 2, h - 5);

    rows.forEach((a, idx) => {
      const yMid = padT + idx * rowH + rowH / 2;
      const bh = Math.min(18, rowH - 14);
      ctx.font = (narrow ? "10.5px" : "12px") + " system-ui, sans-serif";
      ctx.fillStyle = AXIS_COLORS[a.axisIndex];
      ctx.textAlign = "right";
      ctx.fillText(axisLabel(a.axis), padL - 8, yMid + 4);
      const s1 = a.S1, st = a.ST;
      // Erstordnung S1 (solid)
      if (s1 >= 0) {
        ctx.fillStyle = S1_COLOR;
        ctx.fillRect(X(0), yMid - bh / 2, Math.max(0, X(s1) - X(0)), bh);
      } else {
        ctx.fillStyle = "rgba(92, 200, 224, 0.35)";
        ctx.fillRect(X(s1), yMid - bh / 2, Math.max(0, X(0) - X(s1)), bh);
        ctx.strokeStyle = S1_COLOR; ctx.lineWidth = 1;
        ctx.strokeRect(X(s1), yMid - bh / 2, Math.max(0, X(0) - X(s1)), bh);
      }
      // Interaktions-Anteil: Verlaengerung von max(0, S1) bis ST
      const from = Math.max(0, s1);
      if (st > from) {
        const x0 = X(from), x1 = X(st);
        ctx.fillStyle = "rgba(245, 185, 91, 0.55)";
        ctx.fillRect(x0, yMid - bh / 2, x1 - x0, bh);
        ctx.save();
        ctx.beginPath(); ctx.rect(x0, yMid - bh / 2, x1 - x0, bh); ctx.clip();
        ctx.strokeStyle = "rgba(12, 20, 31, 0.55)"; ctx.lineWidth = 1;
        for (let xx = x0 - bh; xx < x1 + bh; xx += 6) {
          ctx.beginPath(); ctx.moveTo(xx, yMid + bh / 2); ctx.lineTo(xx + bh, yMid - bh / 2); ctx.stroke();
        }
        ctx.restore();
      }
      // ST-Marker
      ctx.strokeStyle = "#f8e6b0"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(X(st), yMid - bh / 2 - 3); ctx.lineTo(X(st), yMid + bh / 2 + 3); ctx.stroke();
      // Werte rechts vom Balken (bzw. innerhalb, falls kein Platz)
      const endV = Math.max(st, s1, 0);
      const lbl = fmtNum(st, 2);
      ctx.font = "11px ui-monospace, Menlo, Consolas, monospace";
      ctx.fillStyle = "#f4f7fa";
      const lw = ctx.measureText(lbl).width;
      if (X(endV) + 6 + lw <= w - 2) { ctx.textAlign = "left"; ctx.fillText(lbl, X(endV) + 6, yMid + 4); }
      else { ctx.textAlign = "right"; ctx.fillStyle = "#0c141f"; ctx.fillText(lbl, X(endV) - 5, yMid + 4); }
    });
  }

  function renderSobolLegend() {
    const el = $("rsSobolLegend");
    if (!el) return;
    const p = R();
    el.innerHTML = '<span class="pt-leg"><span class="rs-leg-box" style="background:' + S1_COLOR + '"></span>' + esc(p.legS1) + "</span>" +
      '<span class="pt-leg"><span class="rs-leg-box rs-leg-int"></span>' + esc(p.legInt) + "</span>" +
      '<span class="pt-leg"><span class="rs-leg-tick"></span>' + esc(p.legST) + "</span>";
  }

  function renderSobolSummary() {
    const el = $("rsSobolSummary");
    if (!el || !state.sobol) return;
    const p = R();
    const s = state.sobol.objectives[state.objective];
    const cards = [
      [p.sumV, fmtNum(s.totalVariance, s.totalVariance < 0.01 ? 5 : 4), tpl(p.sumVN, { n: s.n })],
      [p.sumS1, fmtNum(s.sumS1, 2), p.sumS1Sub],
      [p.sumST, fmtNum(s.sumST, 2), p.sumSTSub],
      [p.sumInt, fmtNum(s.totalInteractionShare, 2), p.sumIntSub],
    ];
    el.innerHTML = cards.map(([k, v, sub]) => '<div class="rs-sum-card"><div class="k">' + esc(k) + '</div><div class="v mono">' + esc(v) + '</div><div class="s muted">' + esc(sub) + "</div></div>").join("");
    const dg = $("rsSobolDiag");
    if (dg) {
      const ti = s.topInteractionAxis;
      const shareInt = s.sumST > 1e-9 ? clamp(s.totalInteractionShare / s.sumST, 0, 1) : 0;
      let txt = ti ? tpl(p.diag, {
        obj: objLabel(state.objective), a: axisLabel(ti.axis), v: fmtNum(ti.interaction, 2), f: fmtNum(ti.S1, 2), t: fmtNum(ti.ST, 2),
        p: fmtPct(shareInt, 0),
      }) : "";
      if (s.n <= 4) txt += " " + (p.diagSmallN || "");
      dg.textContent = txt;
    }
  }

  // ---------- Sektion C: Resilienz ----------
  function leverText(l) {
    if (!l) return "—";
    return axisLabel(l.axis) + " (" + fmtSigned(l.slope, 2) + ")";
  }

  function renderScorecard() {
    const body = $("rsScoreBody");
    if (!body || !state.resil) return;
    const p = R();
    const k = state.objective;
    const dl = (lbl) => ' data-label="' + esc(lbl || "") + '"';
    const byId = new Map(state.resil.targets.map((t) => [t.id, t]));
    body.innerHTML = state.resil.ranking.map((rk) => {
      const t = byId.get(rk.id);
      const dm = t.drift.metrics[k];
      const lv = t.gradient ? t.gradient.levers[k] : null;
      const pos = lv && lv.topPositive.slope > 1e-9 ? leverText(lv.topPositive) : p.leverNone;
      const neg = lv && lv.topNegative.slope < -1e-9 ? leverText(lv.topNegative) : p.leverNone;
      return '<tr data-target="' + esc(t.id) + '">' +
        '<td class="num mono"' + dl(p.colRank) + ">" + rk.rank + "</td>" +
        '<td' + dl(p.colOrder) + '><span class="pt-dot" style="background:' + targetColor(t) + '"></span>' + esc(targetName(t)) + "</td>" +
        '<td class="num mono"' + dl(tpl(p.colBaselineObj, { obj: objLabel(k) })) + ">" + esc(fmtObj(k, t.baseline.objectives[k])) + "</td>" +
        '<td class="num mono"' + dl(p.colDrift) + ">" + esc(fmtNum(t.drift.driftRobustnessScore, 2)) + "</td>" +
        '<td class="num mono"' + dl(p.colHostile) + ">" + esc(t.hostileStress ? fmtNum(t.hostileStress.hostileRobustnessScore, 2) : "—") + "</td>" +
        '<td class="num mono"' + dl(p.colGeo) + ">" + esc(t.geographyStress ? fmtNum(t.geographyStress.geoRobustnessScore, 2) : "—") + "</td>" +
        '<td class="num mono"' + dl(p.colWorst) + ">" + esc(fmtObj(k, dm.worst10)) + "</td>" +
        '<td class="num mono rs-score"' + dl(p.colScore) + ">" + esc(fmtNum(t.resilienceScore, 3)) + "</td>" +
        '<td class="rs-lever-pos"' + dl(p.colPosLever) + ">" + esc(pos) + "</td>" +
        '<td class="rs-lever-neg"' + dl(p.colNegLever) + ">" + esc(neg) + "</td>" +
        '<td' + dl(p.colAction) + '><button type="button" class="btn rs-lab-btn" data-target="' + esc(t.id) + '">' + esc(p.loadLab) + "</button></td></tr>";
    }).join("");
    const note = $("rsScoreNote");
    if (note) {
      const rc = state.resil.config;
      note.textContent = tpl(p.scoreNote, { d: fmtNum(rc.driftDelta, 2), n: rc.nDrift, g: fmtNum(rc.gradStep, 2), topo: topoName(rc.stressTopology || STRESS_TOPO) });
    }
  }

  function renderGradients() {
    const el = $("rsGradients");
    if (!el || !state.resil) return;
    const p = R();
    const k = state.objective;
    let maxAbs = 1e-9;
    for (const t of state.resil.targets) if (t.gradient) for (const g of t.gradient.byObjective[k]) maxAbs = Math.max(maxAbs, g.absSlope);
    el.innerHTML = state.resil.targets.map((t) => {
      if (!t.gradient) return "";
      const rows = t.gradient.byObjective[k].map((g) => {
        const wpc = (Math.abs(g.slope) / maxAbs) * 50;
        const left = g.slope >= 0 ? 50 : 50 - wpc;
        const col = g.slope >= 0 ? "rgba(92, 200, 160, 0.85)" : "rgba(214, 90, 79, 0.85)";
        return '<div class="rs-grad-row"><span class="rs-grad-name">' + esc(axisLabel(g.axis)) + '</span><span class="rs-grad-track"><span class="rs-grad-zero"></span><span class="rs-grad-bar" style="left:' + left.toFixed(2) + "%;width:" + wpc.toFixed(2) + "%;background:" + col + '"></span></span><span class="mono rs-grad-val">' + esc(fmtSigned(g.slope, 2)) + "</span></div>";
      }).join("");
      return '<div class="rs-grad-card" data-target="' + esc(t.id) + '"><div class="rs-grad-head"><span class="pt-dot" style="background:' + targetColor(t) + '"></span>' + esc(targetName(t)) + "</div>" + rows + "</div>";
    }).join("");
    if ($("rsGradTitle")) $("rsGradTitle").textContent = tpl(p.gradTitleObj, { obj: objLabel(k) });
  }

  function renderAll() {
    if (!state.morris || !state.sobol || !state.resil) return;
    renderKpis();
    drawMorris();
    renderMorrisLegend();
    renderMorrisTable();
    drawSobol();
    renderSobolLegend();
    renderSobolSummary();
    renderScorecard();
    renderGradients();
  }

  function bindEvents() {
    $("rsTopo")?.addEventListener("change", (e) => { state.topo = e.target.value; startRun(); });
    $("rsPreset")?.addEventListener("change", (e) => { state.preset = e.target.value === "deep" ? "deep" : "fast"; startRun(); });
    $("rsBaseSeed")?.addEventListener("change", (e) => {
      state.baseSeed = clamp(parseInt(e.target.value, 10) || 2026, 1, 999999);
      e.target.value = String(state.baseSeed);
      startRun();
    });
    $("rsRunBtn")?.addEventListener("click", startRun);
    $("rsObjective")?.addEventListener("change", (e) => {
      state.objective = OBJECTIVE_KEYS.includes(e.target.value) ? e.target.value : "share";
      renderAll();
    });
    $("tab-resilience")?.addEventListener("click", (e) => {
      const b = e.target.closest(".rs-lab-btn");
      if (!b || !state.resil || !loadInLab) return;
      const t = state.resil.targets.find((x) => x.id === b.dataset.target);
      if (t) loadInLab(t.vector.slice(), targetName(t));
    });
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
      const lab = getLabVec ? getLabVec() : null;
      const labChanged = lab && state.runLabVec && lab.some((v, i) => Math.abs(Number(v) - state.runLabVec[i]) > 1e-9);
      if (state.dirty || !state.morris) startRun();
      else if (labChanged && !state.running) startRun();
      else renderAll();
    },
    onLangChange() {
      populateSelects();
      renderAll();
    },
    onResize() {
      if ($("tab-resilience")?.classList.contains("active")) { drawMorris(); drawSobol(); }
    },
    _state: state,
  };
}
