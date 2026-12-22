// Inselkronik v2.4 — Tab 11: Turnier / Pareto (4-Ziel-Pareto-Front, 4x4-Turnier, ESS & Zyklen)
// Non-invasive over PHASE3_FREEZE; uses sim/pareto_tournament_v2.mjs read-only. 0 ideology branches, 0 Eszett.
import { AXIS_NAMES } from "./sim/insel_core.mjs";
import { createRng } from "./sim/prng.mjs";
import {
  OBJECTIVE_KEYS,
  haltonPoint,
  dominates,
  computeParetoLayers,
  computeUtopiaChampion,
  computeCorrelationMatrix,
  evaluateCandidate,
  normalizeParetoConfig,
  runParetoScan,
  runTournamentMatrix,
} from "./sim/pareto_tournament_v2.mjs";
import { LINEAGE_META } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const tpl = (s, vars) => String(s || "").replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ""));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// Kandidaten-Stufen: [nHalton, nEvolve] -> Total = 4 Klassiker + Halton + Evolution
const CAND_STEPS = { 16: [8, 4], 24: [12, 8], 36: [20, 12], 48: [28, 16] };
const TOPOS = ["continent", "twin_islands", "ring_atoll", "resource_bottleneck", "sym_continent"];
const FRONT_COLOR = "#f5d27a";
const UTOPIA_COLOR = "#ffffff";
const HALTON_COLOR = "#5cc8e0";
const EVOLVED_COLOR = "#c58cf0";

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

function vecToArr(v) {
  if (Array.isArray(v)) return v.slice(0, 7).map((x) => clamp(Number(x), 0, 1));
  return AXIS_NAMES.map((ax) => clamp(Number(v[ax] ?? 0.5), 0, 1));
}

// Schrittweiser Pareto-Scan: identische Reihenfolge & RNG wie runParetoScan (Chunking fuer fluessige UI).
export function createScanStepper(island, baseFactions, rawCfg) {
  const cfg = normalizeParetoConfig(rawCfg);
  const candidates = [];
  let done = 0;
  let phase = "presets";
  let evoRng = null;
  const total = 4 + cfg.nHalton + cfg.nEvolve;

  function step() {
    if (done < 4) {
      const p = done;
      const f = baseFactions[p];
      candidates.push(evaluateCandidate(island, baseFactions, vecToArr(f.vector), cfg, {
        id: "preset_" + p,
        label: f.name_en || f.id || "Preset " + p,
        source: "preset",
        presetIndex: p,
      }));
      done++;
      phase = "presets";
      if (done === 4) computeParetoLayers(candidates, OBJECTIVE_KEYS);
      return;
    }
    if (done < 4 + cfg.nHalton) {
      const h = done - 4 + 1;
      candidates.push(evaluateCandidate(island, baseFactions, haltonPoint(h, 7, 0.03), cfg, {
        id: "halton_" + h,
        label: "H-" + h,
        source: "halton",
      }));
      done++;
      phase = "halton";
      if (done === 4 + cfg.nHalton) computeParetoLayers(candidates, OBJECTIVE_KEYS);
      return;
    }
    if (done < total) {
      if (!evoRng) evoRng = createRng((cfg.baseSeed ^ 0x9e3779b9) >>> 0);
      const e = done - 4 - cfg.nHalton;
      const elites = candidates
        .filter((c) => c.paretoRank === 0)
        .sort((a, b) => {
          const da = Number.isFinite(a.crowdingDistance) ? a.crowdingDistance : 1e9;
          const db = Number.isFinite(b.crowdingDistance) ? b.crowdingDistance : 1e9;
          return db - da;
        });
      const parentA = elites[e % elites.length];
      const parentB = elites.length > 1 ? elites[(e + 1 + evoRng.int(elites.length - 1)) % elites.length] : parentA;
      const childVec = new Array(7);
      for (let d = 0; d < 7; d++) {
        const alpha = 0.25 + 0.5 * evoRng.next();
        const base = alpha * parentA.vector[d] + (1 - alpha) * parentB.vector[d];
        const noise = ((evoRng.next() + evoRng.next() + evoRng.next()) / 3 - 0.5) * 2 * cfg.mutationSigma;
        childVec[d] = clamp(base + noise, 0, 1);
      }
      candidates.push(evaluateCandidate(island, baseFactions, childVec, cfg, {
        id: "evolved_" + (e + 1),
        label: "E-" + (e + 1),
        source: "evolved",
      }));
      if ((e + 1) % 4 === 0 || e === cfg.nEvolve - 1) computeParetoLayers(candidates, OBJECTIVE_KEYS);
      done++;
      phase = "evolve";
    }
  }

  function finalize() {
    const layers = computeParetoLayers(candidates, OBJECTIVE_KEYS);
    const utopiaChampion = computeUtopiaChampion(candidates, OBJECTIVE_KEYS);
    const correlations = computeCorrelationMatrix(candidates, OBJECTIVE_KEYS);
    const champions = {};
    for (const k of OBJECTIVE_KEYS) {
      let best = candidates[0];
      for (let i = 1; i < candidates.length; i++) if (candidates[i].objectives[k] > best.objectives[k]) best = candidates[i];
      champions[k] = best.id;
    }
    const presetAudit = [];
    for (let p = 0; p < 4; p++) {
      const pc = candidates[p];
      const doms = candidates.filter((c) => c.id !== pc.id && dominates(c.objectives, pc.objectives, OBJECTIVE_KEYS));
      presetAudit.push({
        presetIndex: p, id: pc.id, paretoRank: pc.paretoRank, isParetoOptimal: pc.paretoRank === 0,
        dominatedByCount: doms.length, topDominatorId: doms.length ? doms[0].id : null, objectives: pc.objectives,
      });
    }
    return {
      config: cfg, objectiveKeys: OBJECTIVE_KEYS, candidates,
      frontIds: layers.fronts[0].map((idx) => candidates[idx].id),
      frontSize: layers.fronts[0].length,
      utopiaChampionId: utopiaChampion ? utopiaChampion.id : null,
      champions, correlations, presetAudit,
    };
  }

  return {
    cfg, total,
    get done() { return done; },
    get phase() { return phase; },
    get finished() { return done >= total; },
    step, finalize,
  };
}

export function createPareto(deps) {
  const {
    T, fmtNum, fmtPct, fmtInt, lineageName, getPresets, getIslandByTopo, getAppTopo, getAppSeed, loadInLab,
  } = deps;

  const state = {
    inited: false,
    dirty: true,
    topo: "continent",
    ticks: 300,
    seeds: 2,
    cands: 24,
    baseSeed: 2026,
    axisX: "share",
    axisY: "happiness",
    mode: "duel",
    pareto: null,
    tour: null,
    selectedId: null,
    jobId: 0,
    running: false,
    plotPts: [],
    lastMs: 0,
    lastTopo: "continent",
  };

  const P = () => T().pareto || {};

  function objLabel(k) {
    const p = P();
    return { share: p.objShare, happiness: p.objHappiness, wealth: p.objWealth, equality: p.objEquality }[k] || k;
  }
  function fmtObj(k, v) {
    if (k === "share") return fmtPct(v, 1);
    if (k === "wealth") return fmtNum(v, 2);
    return fmtNum(v, 3);
  }
  function axisLabel(ax) {
    const a = T().axes && T().axes[ax];
    return typeof a === "string" ? a : (a && a.name) || ax;
  }
  function candName(c) {
    if (!c) return "—";
    if (c.source === "preset" && c.presetIndex !== null) return lineageName(c.presetIndex);
    return c.label;
  }
  function srcLabel(c) {
    const p = P();
    return c.source === "preset" ? p.srcPreset : c.source === "halton" ? p.srcHalton : p.srcEvolved;
  }
  function findCand(id) {
    return state.pareto ? state.pareto.candidates.find((c) => c.id === id) || null : null;
  }
  function topoName(topo) {
    return (T().topologies && T().topologies[topo]) || topo;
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
    const p = P();
    for (const [id, cur] of [["ptAxisX", state.axisX], ["ptAxisY", state.axisY]]) {
      const sel = $(id);
      if (!sel) continue;
      sel.innerHTML = "";
      for (const k of OBJECTIVE_KEYS) {
        const o = document.createElement("option");
        o.value = k;
        o.textContent = objLabel(k);
        sel.appendChild(o);
      }
      sel.value = cur;
    }
    const topoSel = $("ptTopo");
    if (topoSel) {
      for (const o of topoSel.querySelectorAll("option")) o.textContent = topoName(o.value);
      topoSel.value = state.topo;
    }
    const ySel = $("ptYears");
    if (ySel) {
      for (const o of ySel.querySelectorAll("option")) o.textContent = tpl(p.years, { y: fmtInt(Number(o.value) * 5) });
      ySel.value = String(state.ticks);
    }
    const cSel = $("ptCands");
    if (cSel) {
      for (const o of cSel.querySelectorAll("option")) {
        const st = CAND_STEPS[o.value] || [12, 8];
        o.textContent = tpl(p.candOpt, { n: o.value, h: st[0], e: st[1] });
      }
      cSel.value = String(state.cands);
    }
    if ($("ptSeeds")) $("ptSeeds").value = String(state.seeds);
    if ($("ptBaseSeed")) $("ptBaseSeed").value = String(state.baseSeed);
  }

  function setProgress(active, done, total, label) {
    const box = $("ptProgress");
    if (!box) return;
    box.hidden = !active;
    if ($("ptProgressFill")) $("ptProgressFill").style.width = (total > 0 ? Math.round((done / total) * 100) : 0) + "%";
    if ($("ptProgressText")) $("ptProgressText").textContent = active ? label + " " + done + " / " + total : "";
  }

  function startRun() {
    const jobId = ++state.jobId;
    state.dirty = false;
    state.running = true;
    const t0 = performance.now();
    const topo = TOPOS.includes(state.topo) ? state.topo : "continent";
    const island = getIslandByTopo(topo);
    const baseFactions = buildBaseFactions(island);
    const [nHalton, nEvolve] = CAND_STEPS[state.cands] || CAND_STEPS[24];
    const stepper = createScanStepper(island, baseFactions, {
      nHalton, nEvolve, seedsPerCand: state.seeds, baseSeed: state.baseSeed, ticks: state.ticks,
    });
    const tourSteps = 18;
    const totalAll = stepper.total + tourSteps;
    const p = P();
    const phaseLabel = () => (stepper.phase === "presets" ? p.progressPresets : stepper.phase === "halton" ? p.progressHalton : p.progressEvolve);
    setProgress(true, 0, totalAll, p.progressPresets || "");
    if ($("ptRunBtn")) $("ptRunBtn").disabled = true;
    const sec = $("tab-pareto");
    if (sec) sec.dataset.ptDone = "0";

    const finish = () => {
      const pareto = stepper.finalize();
      setProgress(true, stepper.total, totalAll, p.progressTournament || "");
      setTimeout(() => {
        if (jobId !== state.jobId) return;
        const tour = runTournamentMatrix(island, baseFactions, { seedsPerMatch: state.seeds, baseSeed: state.baseSeed, ticks: state.ticks });
        state.pareto = pareto;
        state.tour = tour;
        state.lastMs = performance.now() - t0;
        state.lastTopo = topo;
        state.running = false;
        state.selectedId = pareto.utopiaChampionId || (pareto.candidates[0] && pareto.candidates[0].id);
        setProgress(false, 0, 1, "");
        if ($("ptRunBtn")) $("ptRunBtn").disabled = false;
        renderAll();
        if (sec) sec.dataset.ptDone = "1";
      }, 0);
    };

    const pump = () => {
      if (jobId !== state.jobId) return;
      const sliceEnd = performance.now() + 40;
      while (!stepper.finished && performance.now() < sliceEnd) stepper.step();
      setProgress(true, stepper.done, totalAll, phaseLabel() || "");
      if (!stepper.finished) {
        setTimeout(pump, 0);
        return;
      }
      finish();
    };
    setTimeout(pump, 0);
  }

  // ---------- Rendering ----------
  function renderKpis() {
    const p = P();
    const r = state.pareto;
    const t = state.tour;
    if (!r || !t) return;
    const n = r.candidates.length;
    $("ptKpiFront").textContent = r.frontSize + " / " + n;
    $("ptKpiFrontSub").textContent = tpl(p.kpiFrontSub, { d: n - r.frontSize });
    const classicsFront = r.presetAudit.filter((a) => a.isParetoOptimal);
    $("ptKpiClassics").textContent = classicsFront.length + " / 4";
    $("ptKpiClassicsSub").textContent = classicsFront.length
      ? classicsFront.map((a) => lineageName(a.presetIndex)).join(", ")
      : p.kpiClassicsNone;
    const u = findCand(r.utopiaChampionId);
    $("ptKpiUtopia").textContent = u ? candName(u) : "—";
    $("ptKpiUtopiaSub").textContent = u ? tpl(p.kpiUtopiaSub, {
      a: fmtObj("share", u.objectives.share), h: fmtObj("happiness", u.objectives.happiness),
      w: fmtObj("wealth", u.objectives.wealth), e: fmtObj("equality", u.objectives.equality),
    }) : "";
    const ess = t.essStatus.filter((e) => e.isESS);
    $("ptKpiEss").textContent = (t.cycles.length === 1 ? tpl(p.kpiEssValOne, { e: ess.length }) : tpl(p.kpiEssVal, { e: ess.length, c: t.cycles.length }));
    $("ptKpiEssSub").textContent = ess.length ? tpl(p.kpiEssSub, { names: ess.map((e) => lineageName(e.resident)).join(", ") }) : p.kpiEssNone;
    if ($("ptRunInfo")) {
      $("ptRunInfo").textContent = tpl(p.runInfo, {
        topo: topoName(state.lastTopo), y: fmtInt(r.config.ticks * 5), s: r.config.seedsPerCand,
        n, ms: fmtInt(state.lastMs),
      });
    }
  }

  function drawStar(ctx, x, y, rOut, rIn) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? rOut : rIn;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawPresetShape(ctx, idx, x, y, s) {
    ctx.beginPath();
    if (idx === 0) { ctx.rect(x - s, y - s, 2 * s, 2 * s); }
    else if (idx === 1) { ctx.moveTo(x, y - s * 1.2); ctx.lineTo(x + s * 1.2, y + s); ctx.lineTo(x - s * 1.2, y + s); ctx.closePath(); }
    else if (idx === 2) { ctx.moveTo(x, y - s * 1.3); ctx.lineTo(x + s * 1.3, y); ctx.lineTo(x, y + s * 1.3); ctx.lineTo(x - s * 1.3, y); ctx.closePath(); }
    else { ctx.arc(x, y, s * 1.1, 0, Math.PI * 2); }
  }

  function drawPlot() {
    const cv = $("ptPlotCanvas");
    const r = state.pareto;
    if (!cv || !r) return;
    const narrow = (cv.parentElement ? cv.parentElement.clientWidth : 480) < 480;
    const { ctx, w, h } = setupCanvas(cv, narrow ? 320 : 400);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0c141f";
    ctx.fillRect(0, 0, w, h);
    const padL = 52, padR = 24, padT = 16, padB = 40;
    const kx = state.axisX, ky = state.axisY;
    const cands = r.candidates;
    const ext = (k) => {
      let lo = Infinity, hi = -Infinity;
      for (const c of cands) { lo = Math.min(lo, c.objectives[k]); hi = Math.max(hi, c.objectives[k]); }
      if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
      const span = hi - lo || Math.abs(hi) * 0.1 || 0.1;
      return [lo - span * 0.08, hi + span * 0.08];
    };
    const [x0, x1] = ext(kx);
    const [y0, y1] = ext(ky);
    const X = (v) => padL + ((v - x0) / (x1 - x0)) * (w - padL - padR);
    const Y = (v) => h - padB - ((v - y0) / (y1 - y0)) * (h - padT - padB);

    ctx.font = "11px ui-monospace, Menlo, Consolas, monospace";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const vx = x0 + ((x1 - x0) * i) / 4;
      const vy = y0 + ((y1 - y0) * i) / 4;
      ctx.strokeStyle = "rgba(255,255,255,0.07)";
      ctx.beginPath(); ctx.moveTo(X(vx), padT); ctx.lineTo(X(vx), h - padB); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(padL, Y(vy)); ctx.lineTo(w - padR, Y(vy)); ctx.stroke();
      ctx.fillStyle = "#8fa3b8";
      ctx.textAlign = i === 0 ? "left" : i === 4 ? "right" : "center";
      ctx.fillText(fmtObj(kx, vx), X(vx), h - padB + 15);
      ctx.textAlign = "right";
      ctx.fillText(fmtObj(ky, vy), padL - 6, Y(vy) + 4);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, h - padB); ctx.lineTo(w - padR, h - padB); ctx.stroke();
    ctx.fillStyle = "#d8e2ec";
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(objLabel(kx) + " →", (padL + w - padR) / 2, h - 6);
    ctx.save();
    ctx.translate(13, (padT + h - padB) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(objLabel(ky) + " →", 0, 0);
    ctx.restore();

    // Front-Verbindungslinie (sortiert nach X)
    const front = cands.filter((c) => c.paretoRank === 0).slice().sort((a, b) => a.objectives[kx] - b.objectives[kx] || a.objectives[ky] - b.objectives[ky]);
    if (front.length > 1) {
      ctx.strokeStyle = "rgba(245, 210, 122, 0.75)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      front.forEach((c, i) => { const x = X(c.objectives[kx]), y = Y(c.objectives[ky]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke();
    }

    state.plotPts = [];
    const drawOrder = cands.slice().sort((a, b) => (a.paretoRank === 0 ? 1 : 0) - (b.paretoRank === 0 ? 1 : 0));
    for (const c of drawOrder) {
      const x = X(c.objectives[kx]), y = Y(c.objectives[ky]);
      state.plotPts.push({ id: c.id, x, y });
      const onFront = c.paretoRank === 0;
      if (c.source === "preset") {
        const meta = LINEAGE_META[c.presetIndex] || { color: "#ccc" };
        drawPresetShape(ctx, c.presetIndex, x, y, 6.5);
        ctx.fillStyle = meta.color;
        ctx.globalAlpha = onFront ? 1 : 0.55;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.lineWidth = onFront ? 2.2 : 1;
        ctx.strokeStyle = onFront ? FRONT_COLOR : "rgba(255,255,255,0.5)";
        ctx.stroke();
      } else if (onFront) {
        ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = c.source === "halton" ? HALTON_COLOR : EVOLVED_COLOR;
        ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = FRONT_COLOR; ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = c.source === "halton" ? "rgba(92,200,224,0.35)" : "rgba(197,140,240,0.35)";
        ctx.fill();
      }
    }
    // Utopia-Champion: Stern
    const u = findCand(r.utopiaChampionId);
    if (u) {
      const x = X(u.objectives[kx]), y = Y(u.objectives[ky]);
      drawStar(ctx, x, y, 11, 4.8);
      ctx.fillStyle = UTOPIA_COLOR;
      ctx.fill();
      ctx.lineWidth = 1.4; ctx.strokeStyle = "#0c141f"; ctx.stroke();
    }
    // Auswahl
    const sel = findCand(state.selectedId);
    if (sel) {
      const x = X(sel.objectives[kx]), y = Y(sel.objectives[ky]);
      ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.lineWidth = 2; ctx.strokeStyle = "#ff7ab8"; ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]);
    }
    // Beschriftung der Klassiker (kollisionsfrei innerhalb des Plot-Bereichs)
    ctx.font = narrow ? "10px system-ui, sans-serif" : "10.5px system-ui, sans-serif";
    ctx.textAlign = "left";
    const presetCands = cands
      .filter((c) => c.source === "preset")
      .map((c) => ({ c, x: X(c.objectives[kx]), y: Y(c.objectives[ky]), name: lineageName(c.presetIndex) }))
      .sort((a, b) => a.y - b.y || a.x - b.x);
    const placedBoxes = [];
    const bh = 14;
    const minX = padL + 3, maxX = w - padR - 3, minY = padT + 3, maxY = h - padB - 3;
    const boxOverlap = (a, b, gap) => {
      const ox = Math.max(0, Math.min(a.x + a.w + gap, b.x + b.w + gap) - Math.max(a.x - gap, b.x - gap));
      const oy = Math.max(0, Math.min(a.y + a.h + gap, b.y + b.h + gap) - Math.max(a.y - gap, b.y - gap));
      return ox * oy;
    };
    const offsets = [
      [10, -18], [-10, -18], [10, 6], [-10, 6],
      [0, -24], [0, 12], [14, -34], [-14, -34], [14, 22], [-14, 22],
      [0, -42], [0, 30], [20, -52], [-20, -52], [20, 40], [-20, 40],
      [0, -60], [0, 48], [0, -76], [0, 64],
    ];
    for (const item of presetCands) {
      const tw = ctx.measureText(item.name).width;
      const bw = tw + 6;
      let best = null;
      let bestScore = Infinity;
      for (const [dx, dy] of offsets) {
        const rawX = dx < 0 ? item.x + dx - bw : dx === 0 ? item.x - bw / 2 : item.x + dx;
        const rawY = item.y + dy;
        const bx = clamp(rawX, minX, Math.max(minX, maxX - bw));
        const by = clamp(rawY, minY, Math.max(minY, maxY - bh));
        const box = { x: bx, y: by, w: bw, h: bh };
        let score = 0;
        for (const prev of placedBoxes) score += boxOverlap(box, prev, 2) * 10000;
        for (const other of presetCands) {
          const mBox = { x: other.x - 8, y: other.y - 8, w: 16, h: 16 };
          score += boxOverlap(box, mBox, 1) * 500;
        }
        const cx = bx + bw / 2, cy = by + bh / 2;
        score += Math.hypot(cx - item.x, cy - item.y) * 0.5;
        if (score < bestScore) { bestScore = score; best = box; }
      }
      placedBoxes.push(best);
      const nearX = clamp(item.x, best.x, best.x + best.w);
      const nearY = clamp(item.y, best.y, best.y + best.h);
      if (Math.hypot(nearX - item.x, nearY - item.y) > 10) {
        ctx.strokeStyle = "rgba(255,255,255,0.38)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(item.x, item.y); ctx.lineTo(nearX, nearY); ctx.stroke();
      }
      ctx.fillStyle = "rgba(12,20,31,0.85)";
      ctx.fillRect(best.x, best.y, best.w, best.h);
      ctx.fillStyle = (LINEAGE_META[item.c.presetIndex] || {}).light || "#fff";
      ctx.fillText(item.name, best.x + 3, best.y + 10.5);
    }
  }

  function renderLegend() {
    const p = P();
    const el = $("ptLegend");
    if (!el) return;
    const items = [];
    items.push('<span class="pt-leg"><span class="pt-leg-line"></span>' + esc(p.legFront) + "</span>");
    for (let i = 0; i < 4; i++) {
      const shape = ["sq", "tri", "dia", "circ"][i];
      items.push('<span class="pt-leg"><span class="pt-leg-shape pt-shape-' + shape + '" style="background:' + LINEAGE_META[i].color + '"></span>' + esc(lineageName(i)) + "</span>");
    }
    items.push('<span class="pt-leg"><span class="pt-leg-dot" style="background:' + HALTON_COLOR + '"></span>' + esc(p.legHalton) + "</span>");
    items.push('<span class="pt-leg"><span class="pt-leg-dot" style="background:' + EVOLVED_COLOR + '"></span>' + esc(p.legEvolved) + "</span>");
    items.push('<span class="pt-leg"><span class="pt-leg-star">★</span>' + esc(p.legUtopia) + "</span>");
    items.push('<span class="pt-leg"><span class="pt-leg-dot pt-leg-faded"></span>' + esc(p.legDominated) + "</span>");
    el.innerHTML = items.join("");
  }

  function loadButton(id, extraCls) {
    return '<button type="button" class="btn pt-lab-btn ' + (extraCls || "") + '" data-cand="' + esc(id) + '">' + esc(P().loadLab) + "</button>";
  }

  function renderInspector() {
    const el = $("ptInspector");
    if (!el) return;
    const p = P();
    const c = findCand(state.selectedId);
    if (!c || !state.pareto) {
      el.innerHTML = '<p class="muted">' + esc(p.inspectorEmpty) + "</p>";
      return;
    }
    const doms = state.pareto.candidates.filter((o) => o.id !== c.id && dominates(o.objectives, c.objectives, OBJECTIVE_KEYS));
    let domTxt;
    if (!doms.length) domTxt = esc(p.dominatedByNone);
    else {
      const shown = doms.slice(0, 4).map((d) => '<button type="button" class="pt-link-btn" data-cand="' + esc(d.id) + '">' + esc(candName(d)) + "</button>");
      domTxt = shown.join(", ") + (doms.length > 4 ? " " + esc(tpl(p.dominatedByMore, { n: doms.length - 4 })) : "");
    }
    const isU = c.id === state.pareto.utopiaChampionId;
    let html = '<div class="pt-insp-head"><span class="pt-insp-name">' + esc(candName(c)) + "</span>" +
      '<span class="pt-badge pt-badge-src">' + esc(srcLabel(c)) + "</span>" +
      (isU ? '<span class="pt-badge pt-badge-utopia">★ ' + esc(p.legUtopia) + "</span>" : "") + "</div>";
    html += '<div class="pt-insp-rank"><span class="pt-badge ' + (c.paretoRank === 0 ? "pt-badge-front" : "pt-badge-dom") + '">' +
      esc(c.paretoRank === 0 ? p.rank0 : tpl(p.rankN, { r: c.paretoRank })) + "</span></div>";
    html += '<div class="pt-insp-sub">' + esc(p.objectivesTitle) + "</div><div class=\"pt-obj-grid\">";
    for (const k of OBJECTIVE_KEYS) {
      html += '<div class="pt-obj"><span class="k">' + esc(objLabel(k)) + '</span><span class="v mono">' + esc(fmtObj(k, c.objectives[k])) + "</span></div>";
    }
    html += "</div>";
    html += '<div class="pt-insp-sub">' + esc(p.axesTitle) + "</div><div class=\"pt-axes\">";
    AXIS_NAMES.forEach((ax, i) => {
      const v = c.vector[i];
      html += '<div class="pt-axis-row"><span class="pt-axis-name">' + esc(axisLabel(ax)) + '</span><span class="pt-axis-bar"><span style="width:' + (v * 100).toFixed(1) + '%"></span></span><span class="mono pt-axis-val">' + esc(fmtNum(v, 2)) + "</span></div>";
    });
    html += "</div>";
    html += '<dl class="pt-insp-meta"><dt>' + esc(p.dominatedBy) + "</dt><dd>" + domTxt + "</dd>";
    if (c.utopiaDistance !== null && c.utopiaDistance !== undefined && Number.isFinite(c.utopiaDistance)) {
      html += "<dt>" + esc(p.utopiaDist) + '</dt><dd class="mono">' + esc(fmtNum(c.utopiaDistance, 3)) + "</dd>";
    }
    html += "</dl>";
    if (c.details) {
      html += '<p class="muted pt-desc-sm">' + esc(tpl(p.details, { s: fmtPct(c.details.survivalRate, 0), m: fmtPct(c.details.meanShare, 1) })) + "</p>";
    }
    html += '<div class="pt-insp-actions">' + loadButton(c.id, "primary") + "</div>";
    el.innerHTML = html;
  }

  function corrColor(v) {
    const t = clamp(Math.abs(v), 0, 1);
    if (v >= 0) return "rgba(230, 169, 56, " + (0.12 + 0.75 * t).toFixed(3) + ")";
    return "rgba(75, 143, 226, " + (0.12 + 0.75 * t).toFixed(3) + ")";
  }

  function renderCorr() {
    const tb = $("ptCorrTable");
    const r = state.pareto;
    if (!tb || !r) return;
    let html = "<thead><tr><th></th>" + OBJECTIVE_KEYS.map((k) => "<th>" + esc(objLabel(k)) + "</th>").join("") + "</tr></thead><tbody>";
    for (const a of OBJECTIVE_KEYS) {
      html += '<tr><th scope="row">' + esc(objLabel(a)) + "</th>";
      for (const b of OBJECTIVE_KEYS) {
        const v = r.correlations[a][b];
        html += '<td class="mono" style="background:' + corrColor(v) + '">' + esc(fmtNum(v, 2)) + "</td>";
      }
      html += "</tr>";
    }
    tb.innerHTML = html + "</tbody>";
  }

  function divColor(v, mid, span) {
    const d = clamp((v - mid) / span, -1, 1);
    const t = Math.abs(d);
    if (d >= 0) return "rgba(92, 200, 160, " + (0.08 + 0.8 * t).toFixed(3) + ")";
    return "rgba(214, 90, 79, " + (0.08 + 0.8 * t).toFixed(3) + ")";
  }

  function renderTournament() {
    const t = state.tour;
    const tb = $("ptTourTable");
    if (!t || !tb) return;
    const p = P();
    const duel = state.mode === "duel";
    document.querySelectorAll(".pt-mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === state.mode));
    if ($("ptTourDesc")) $("ptTourDesc").textContent = duel ? p.duelDesc : p.invasionDesc;
    const M = duel ? t.duelShare : t.invasionShare;
    let html = '<thead><tr><th class="pt-corner">' + esc(duel ? p.rowDuel : p.rowInvasion) + "</th>";
    for (let j = 0; j < 4; j++) html += '<th><span class="pt-dot" style="background:' + LINEAGE_META[j].color + '"></span>' + esc(lineageName(j)) + "</th>";
    html += "</tr></thead><tbody>";
    for (let i = 0; i < 4; i++) {
      html += '<tr><th scope="row"><span class="pt-dot" style="background:' + LINEAGE_META[i].color + '"></span>' + esc(lineageName(i)) + "</th>";
      for (let j = 0; j < 4; j++) {
        const v = M[i][j];
        let bg;
        if (i === j) bg = "rgba(255,255,255,0.06)";
        else if (duel) bg = divColor(v, 0.5, 0.3);
        else bg = divColor(v, 0.25, 0.15);
        const essMark = !duel && i !== j && v > 0.27 ? " pt-cell-invade" : "";
        html += '<td class="mono' + essMark + '" style="background:' + bg + '">' + esc(fmtPct(v, 1)) + "</td>";
      }
      html += "</tr>";
    }
    tb.innerHTML = html + "</tbody>";

    const badges = $("ptEssBadges");
    if (badges) {
      badges.innerHTML = t.essStatus.map((e) => {
        const cls = e.isESS ? "pt-badge-front" : "pt-badge-dom";
        const extra = e.isESS || e.bestInvader < 0 ? "" : " · " + tpl(p.essBy, { name: lineageName(e.bestInvader), v: fmtPct(e.maxInvaderShare, 1) });
        return '<span class="pt-badge ' + cls + '"><span class="pt-dot" style="background:' + LINEAGE_META[e.resident].color + '"></span>' +
          esc(lineageName(e.resident)) + ": " + esc(e.isESS ? p.essBadge : p.notEss) + esc(extra) + "</span>";
      }).join("");
    }
    const cy = $("ptCycles");
    if (cy) {
      if (!t.cycles.length) cy.textContent = p.noCycles || "";
      else {
        cy.textContent = tpl(p.cyclesFound, {
          list: t.cycles.map((c) => {
            const seq = c.cycle.concat([c.cycle[0]]).map((i) => lineageName(i));
            return seq.join(" → ");
          }).join(" | "),
        });
      }
      cy.classList.toggle("pt-cycle-hit", t.cycles.length > 0);
    }
  }

  function statusBadge(c) {
    const p = P();
    return '<span class="pt-badge ' + (c.paretoRank === 0 ? "pt-badge-front" : "pt-badge-dom") + '">' +
      esc(c.paretoRank === 0 ? p.statusFront : tpl(p.statusDom, { r: c.paretoRank })) + "</span>";
  }

  function renderAudit() {
    const body = $("ptAuditBody");
    const r = state.pareto;
    if (!body || !r) return;
    const p = P();
    const rows = [];
    for (let i = 0; i < 4; i++) rows.push({ c: r.candidates[i], role: p.roleClassic });
    const u = findCand(r.utopiaChampionId);
    if (u) rows.push({ c: u, role: p.roleUtopia });
    for (const k of OBJECTIVE_KEYS) {
      const c = findCand(r.champions[k]);
      if (!c) continue;
      const role = tpl(p.roleBest, { obj: objLabel(k) });
      const ex = rows.find((x) => x.c.id === c.id && x.c.source !== "preset");
      if (ex && ex.c.source !== "preset") { ex.role += " · " + role; continue; }
      rows.push({ c, role });
    }
    body.innerHTML = rows.map(({ c, role }) => {
      const o = c.objectives;
      const dot = c.source === "preset" ? '<span class="pt-dot" style="background:' + LINEAGE_META[c.presetIndex].color + '"></span>' : "";
      const dl = (lbl) => ' data-label="' + esc(lbl || "") + '"';
      return '<tr data-cand="' + esc(c.id) + '"' + (c.id === state.selectedId ? ' class="pt-row-sel"' : "") + ">" +
        '<td' + dl(p.colName) + '><button type="button" class="pt-link-btn pt-inspect-btn" data-cand="' + esc(c.id) + '">' + dot + esc(candName(c)) + "</button></td>" +
        "<td" + dl(p.colRole) + ">" + esc(role) + "</td>" +
        "<td" + dl(p.colStatus) + ">" + statusBadge(c) + "</td>" +
        '<td class="num mono"' + dl(objLabel("share")) + ">" + esc(fmtObj("share", o.share)) + "</td>" +
        '<td class="num mono"' + dl(objLabel("happiness")) + ">" + esc(fmtObj("happiness", o.happiness)) + "</td>" +
        '<td class="num mono"' + dl(objLabel("wealth")) + ">" + esc(fmtObj("wealth", o.wealth)) + "</td>" +
        '<td class="num mono"' + dl(objLabel("equality")) + ">" + esc(fmtObj("equality", o.equality)) + "</td>" +
        "<td" + dl(p.colAction) + ">" + loadButton(c.id) + "</td></tr>";
    }).join("");
  }

  function renderAll() {
    if (!state.pareto) return;
    renderKpis();
    drawPlot();
    renderLegend();
    renderInspector();
    renderCorr();
    renderTournament();
    renderAudit();
  }

  function selectCand(id, scroll) {
    if (!findCand(id)) return;
    state.selectedId = id;
    drawPlot();
    renderInspector();
    renderAudit();
    if (scroll) $("ptInspector")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function bindEvents() {
    $("ptTopo")?.addEventListener("change", (e) => { state.topo = e.target.value; startRun(); });
    $("ptYears")?.addEventListener("change", (e) => { state.ticks = parseInt(e.target.value, 10) || 300; startRun(); });
    $("ptSeeds")?.addEventListener("change", (e) => { state.seeds = parseInt(e.target.value, 10) || 2; startRun(); });
    $("ptCands")?.addEventListener("change", (e) => { state.cands = parseInt(e.target.value, 10) || 24; startRun(); });
    $("ptBaseSeed")?.addEventListener("change", (e) => {
      state.baseSeed = clamp(parseInt(e.target.value, 10) || 2026, 1, 999999);
      e.target.value = String(state.baseSeed);
      startRun();
    });
    $("ptRunBtn")?.addEventListener("click", startRun);
    $("ptAxisX")?.addEventListener("change", (e) => { state.axisX = e.target.value; drawPlot(); });
    $("ptAxisY")?.addEventListener("change", (e) => { state.axisY = e.target.value; drawPlot(); });
    document.querySelectorAll(".pt-mode-btn").forEach((b) => b.addEventListener("click", () => {
      state.mode = b.dataset.mode === "invasion" ? "invasion" : "duel";
      renderTournament();
    }));
    $("ptPlotCanvas")?.addEventListener("click", (e) => {
      const cv = $("ptPlotCanvas");
      const rect = cv.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      let best = null, bd = 22 * 22;
      for (const pt of state.plotPts) {
        const d = (pt.x - x) ** 2 + (pt.y - y) ** 2;
        if (d < bd) { bd = d; best = pt; }
      }
      if (best) selectCand(best.id, window.innerWidth < 900);
    });
    $("tab-pareto")?.addEventListener("click", (e) => {
      const lab = e.target.closest(".pt-lab-btn");
      if (lab) {
        const c = findCand(lab.dataset.cand);
        if (c && loadInLab) loadInLab(c.vector.slice(), candName(c));
        return;
      }
      const link = e.target.closest(".pt-link-btn");
      if (link) selectCand(link.dataset.cand, link.classList.contains("pt-inspect-btn"));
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
      if (state.dirty || !state.pareto) startRun();
      else renderAll();
    },
    onLangChange() {
      populateSelects();
      renderAll();
    },
    onResize() {
      if ($("tab-pareto")?.classList.contains("active")) drawPlot();
    },
    // Test-Helfer: Referenzlauf ohne Chunking (fuer Determinismus-Vergleich)
    _reference: runParetoScan,
  };
}
