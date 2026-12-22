// Inselkronik v2.1 — Tab 8: Gabelung & Kausal-Labor (Counterfactual Engine UI)
// Non-invasive over PHASE3_FREEZE; pure 7-axis equations, 0 ideology branches, 0 Eszett.

import { AXIS_NAMES, runSimulation } from "./sim/insel_core.mjs";
import { applyIntervention, classifyRegime, compareCounterfactual } from "./sim/counterfactual_v2.mjs";
import { LINEAGE_META } from "./i18n.js";
import { IslandMapRenderer } from "./map_renderer.js";
import {
  drawCounterfactualDivergenceChart,
  counterfactualIndexAt,
  drawCausalEnsembleChart,
} from "./charts.js";

const $ = (id) => document.getElementById(id);

const T95 = [
  0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228,
  2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086,
  2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042,
];

function pairedStats(diffs) {
  const n = diffs.length;
  if (n === 0) return { mean: 0, sd: 0, lo95: 0, hi95: 0, cohenD: 0, posCount: 0, negCount: 0, tieCount: 0, significant: false };
  let sum = 0, posCount = 0, negCount = 0, tieCount = 0;
  for (let i = 0; i < n; i++) {
    const v = diffs[i];
    sum += v;
    if (v > 1e-9) posCount++;
    else if (v < -1e-9) negCount++;
    else tieCount++;
  }
  const mean = sum / n;
  let sq = 0;
  for (let i = 0; i < n; i++) { const d = diffs[i] - mean; sq += d * d; }
  const sd = n > 1 ? Math.sqrt(sq / (n - 1)) : 0;
  const se = n > 1 ? sd / Math.sqrt(n) : 0;
  const df = Math.max(1, n - 1);
  const tCrit = df < T95.length ? T95[df] : 1.96;
  const lo95 = mean - tCrit * se;
  const hi95 = mean + tCrit * se;
  const cohenD = sd > 1e-9 ? mean / sd : (Math.abs(mean) > 1e-9 ? Math.sign(mean) * 99 : 0);
  const significant = n >= 3 && ((lo95 > 0 && hi95 > 0) || (lo95 < 0 && hi95 < 0));
  return { mean, sd, lo95, hi95, cohenD, posCount, negCount, tieCount, significant };
}

function fmtSignedPct(v, dec, deps) {
  const lang = deps.getLang();
  const s = deps.fmtSigned(v * 100, dec);
  return s + (lang === "de" ? " %" : "%");
}

function tpl(str, vars) {
  return String(str || "").replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ""));
}

export function createCounterfactual(deps) {
  const {
    T,
    getLang,
    fmtPct,
    fmtSigned,
    fmtInt,
    lineageName,
    getPresets,
    getIslandByTopo,
    hasCustomIsland,
  } = deps;

  const state = {
    topo: "continent",
    seed: 2026,
    mode: "rule_delta",
    target: 0,
    rotShift: 1,
    seedDelta: 100003,
    deltas: [0, 0, 0, 0.25, 0, 0, 0],
    kfIdx: 100,
    playing: false,
    acc: 0,
    selectedProv: -1,
    hoverProv: -1,
    island: null,
    cmp: null,
    ensemble: null,
    ensRunning: false,
    ensRunId: 0,
    initialized: false,
    dirty: true,
  };

  let mapRenderer = null;
  let divScrubbing = false;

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
      recordKeyframes: true,
      factions,
    };
  }

  function currentIntervention() {
    if (state.mode === "quadrant_rotate") {
      return { type: "quadrant_rotate", shift: state.rotShift, targetLineage: state.target };
    }
    if (state.mode === "butterfly_seed") {
      return { type: "butterfly_seed", seedDelta: state.seedDelta, targetLineage: state.target };
    }
    return { type: "rule_delta", targetLineage: state.target, deltas: state.deltas.slice() };
  }

  function syncTopoOptions() {
    const sel = $("cfTopoSelect");
    if (!sel) return;
    const t = T();
    const customOpt = sel.querySelector("option[value=custom]");
    const hasCustom = hasCustomIsland();
    if (hasCustom && !customOpt) {
      const opt = document.createElement("option");
      opt.value = "custom";
      sel.insertBefore(opt, sel.firstChild);
    } else if (!hasCustom && customOpt) {
      if (state.topo === "custom") state.topo = "continent";
      customOpt.remove();
    }
    for (const opt of sel.options) {
      if (opt.value === "custom") opt.textContent = t.counterfactual.customIsland;
      else if (t.topologies && t.topologies[opt.value]) opt.textContent = t.topologies[opt.value];
    }
    sel.value = state.topo;
  }

  function syncModeOptions() {
    const t = T().counterfactual;
    const modeSel = $("cfModeSelect");
    if (modeSel) {
      for (const opt of modeSel.options) {
        if (t.modes[opt.value]) opt.textContent = t.modes[opt.value];
      }
      modeSel.value = state.mode;
    }
    const targSel = $("cfTargetSelect");
    if (targSel) {
      for (let i = 0; i < 4; i++) {
        if (targSel.options[i]) targSel.options[i].textContent = lineageName(i);
      }
      targSel.value = String(state.target);
    }
    const targLbl = $("cfTargetLabel");
    if (targLbl) {
      targLbl.textContent = state.mode === "rule_delta" ? t.target : t.focusLineage;
    }
    const rotSel = $("cfRotSelect");
    if (rotSel) {
      if (rotSel.options[0]) rotSel.options[0].textContent = t.rot90;
      if (rotSel.options[1]) rotSel.options[1].textContent = t.rot180;
      if (rotSel.options[2]) rotSel.options[2].textContent = t.rot270;
      rotSel.value = String(state.rotShift);
    }
    const rulePanel = $("cfRulePanel");
    const rotWrap = $("cfRotWrap");
    const seedDeltaWrap = $("cfSeedDeltaWrap");
    if (rulePanel) rulePanel.hidden = state.mode !== "rule_delta";
    if (rotWrap) rotWrap.hidden = state.mode !== "quadrant_rotate";
    if (seedDeltaWrap) seedDeltaWrap.hidden = state.mode !== "butterfly_seed";
  }

  function buildAxisSliders() {
    const wrap = $("cfSliders");
    if (!wrap) return;
    const t = T();
    wrap.innerHTML = "";
    AXIS_NAMES.forEach((ax, idx) => {
      const row = document.createElement("label");
      row.className = "cf-slider-row";
      const name = document.createElement("span");
      name.className = "cf-slider-name";
      name.textContent = (t.axes && t.axes[ax] ? (typeof t.axes[ax] === "string" ? t.axes[ax] : t.axes[ax].name) : ax);
      const inp = document.createElement("input");
      inp.type = "range";
      inp.min = "-0.50";
      inp.max = "0.50";
      inp.step = "0.05";
      inp.value = String(state.deltas[idx]);
      inp.dataset.axisIdx = String(idx);
      const out = document.createElement("output");
      out.className = "cf-slider-val";
      out.textContent = fmtSigned(state.deltas[idx], 2);
      inp.addEventListener("input", () => {
        const v = Number(inp.value);
        state.deltas[idx] = Math.round(v * 100) / 100;
        out.textContent = fmtSigned(state.deltas[idx], 2);
      });
      inp.addEventListener("change", () => {
        runSingle();
      });
      row.append(name, inp, out);
      wrap.appendChild(row);
    });
  }

  function refreshSliderLabels() {
    const wrap = $("cfSliders");
    if (!wrap) return;
    const t = T();
    const rows = wrap.querySelectorAll(".cf-slider-row");
    rows.forEach((row, idx) => {
      const ax = AXIS_NAMES[idx];
      const nameEl = row.querySelector(".cf-slider-name");
      const inp = row.querySelector("input");
      const out = row.querySelector("output");
      if (nameEl) nameEl.textContent = (t.axes && t.axes[ax] ? (typeof t.axes[ax] === "string" ? t.axes[ax] : t.axes[ax].name) : ax);
      if (inp) inp.value = String(state.deltas[idx]);
      if (out) out.textContent = fmtSigned(state.deltas[idx], 2);
    });
  }

  function runSingle() {
    if (!getPresets()) return;
    state.ensRunId++;
    state.ensRunning = false;
    state.ensemble = null;
    updateEnsProgress(0, 0, false);
    const ensRes = $("cfEnsResults");
    if (ensRes) ensRes.hidden = true;

    const island = getIslandByTopo(state.topo);
    state.island = island;
    const baseCfg = buildBaseConfig(island);
    const iv = currentIntervention();
    const altCfg = applyIntervention(baseCfg, iv);
    state.cmp = compareCounterfactual(island, baseCfg, altCfg);
    state.kfIdx = Math.min(state.kfIdx, state.cmp.keyframeCount - 1);
    state.selectedProv = -1;
    state.dirty = false;

    if (mapRenderer) mapRenderer.setIsland(island);
    renderAll();
  }

  function renderKpis() {
    const cmp = state.cmp;
    if (!cmp) return;
    const t = T().counterfactual;
    const ms = cmp.milestones;

    $("cfKpiDiv").textContent = fmtPct(ms.finalDivergence, 1);
    $("cfKpiDivSub").textContent = tpl(t.kpiPeak, {
      val: fmtPct(ms.peakDivergence, 1),
      yr: fmtInt(ms.peakYear),
    });

    const wA = lineageName(cmp.winnerA);
    const wB = lineageName(cmp.winnerB);
    $("cfKpiWinner").textContent = cmp.winnerFlipped ? (wA + " → " + wB) : wA;
    $("cfKpiWinnerSub").textContent = cmp.winnerFlipped ? t.flipped : t.unchanged;
    $("cfKpiWinnerSub").className = "s " + (cmp.winnerFlipped ? "cf-tag-flip" : "cf-tag-same");

    const rA = t.regimes[cmp.regimeA] || cmp.regimeA;
    const rB = t.regimes[cmp.regimeB] || cmp.regimeB;
    $("cfKpiRegime").textContent = cmp.regimeFlipped ? (rA + " → " + rB) : rA;
    $("cfKpiRegimeSub").textContent = cmp.regimeFlipped ? t.flipped : t.unchanged;
    $("cfKpiRegimeSub").className = "s " + (cmp.regimeFlipped ? "cf-tag-flip" : "cf-tag-same");

    const fYr = (y) => (y >= 0 ? fmtInt(y) : "—");
    $("cfKpiMilestones").textContent = fYr(ms.t10Year) + " / " + fYr(ms.t25Year) + " / " + fYr(ms.t50Year);
  }

  function renderFrame() {
    const cmp = state.cmp;
    if (!cmp || !mapRenderer) return;
    const t = T().counterfactual;
    const k = Math.max(0, Math.min(cmp.keyframeCount - 1, state.kfIdx));
    const diff = cmp.computeProvinceDiff(k, state.target);
    const kfA = cmp.simA.keyframes[k];
    const kfB = cmp.simB.keyframes[k];

    mapRenderer.renderDiff(diff.states, kfA, kfB, {
      selectedProv: state.selectedProv,
      hoverProv: state.hoverProv,
      showCapitals: true,
    });

    $("cfYearLabel").textContent = t.year + " " + fmtInt(diff.year);
    const sc = $("cfYearScrubber");
    if (sc) {
      sc.max = String(cmp.keyframeCount - 1);
      sc.value = String(k);
    }
    $("cfPlayPauseBtn").textContent = state.playing ? t.pause : t.play;

    $("cfCntSame").textContent = t.legSame + ": " + fmtInt(diff.counts.same);
    $("cfCntGained").textContent = t.legGained + ": " + fmtInt(diff.counts.gained);
    $("cfCntLost").textContent = t.legLost + ": " + fmtInt(diff.counts.lost);
    $("cfCntOther").textContent = t.legOther + ": " + fmtInt(diff.counts.otherSwap);

    const pIdx = state.hoverProv >= 0 ? state.hoverProv : state.selectedProv;
    const insp = $("cfProvInfo");
    if (insp) {
      if (pIdx >= 0 && pIdx < state.island.nProvinces) {
        const fA = kfA.owner[pIdx], fB = kfB.owner[pIdx];
        const lA = fA >= 0 ? kfA.lineage[fA] : -1;
        const lB = fB >= 0 ? kfB.lineage[fB] : -1;
        const dw = (kfB.wealth[pIdx] || 0) - (kfA.wealth[pIdx] || 0);
        const du = (kfB.unrest[pIdx] || 0) - (kfA.unrest[pIdx] || 0);
        insp.textContent = tpl(t.provInfo, {
          id: fmtInt(pIdx),
          a: lA >= 0 ? lineageName(lA) : "—",
          b: lB >= 0 ? lineageName(lB) : "—",
          w: fmtSigned(dw, 2),
          u: fmtSigned(du, 2),
        });
      } else {
        insp.textContent = t.provHint;
      }
    }

    const divCanvas = $("cfDivCanvas");
    if (divCanvas) {
      drawCounterfactualDivergenceChart(
        divCanvas,
        cmp.years,
        cmp.terrDivergence,
        cmp.areaDelta[state.target],
        cmp.milestones,
        k,
        { divLabel: t.divAxisLabel, deltaLabel: t.deltaAxisLabel }
      );
    }
  }

  function renderDeltaTable() {
    const cmp = state.cmp;
    const tbody = $("cfDeltaBody");
    if (!cmp || !tbody) return;
    const t = T().counterfactual;
    tbody.innerHTML = "";
    for (const row of cmp.lineageDeltas) {
      const L = row.lineageId;
      const tr = document.createElement("tr");
      if (L === state.target) tr.className = "cf-target-row";
      const dot = "<span class=\"dot\" style=\"background:" + LINEAGE_META[L].color + "\"></span>";
      const survTxt = row.survivalFlip === "saved" ? t.survSaved : row.survivalFlip === "lost" ? t.survLost : t.survSame;
      const survCls = row.survivalFlip === "saved" ? "cf-pos" : row.survivalFlip === "lost" ? "cf-neg" : "";
      const cCls = (v) => (v > 0.005 ? "cf-pos" : v < -0.005 ? "cf-neg" : "");
      tr.innerHTML =
        "<td>" + dot + lineageName(L) + "</td>" +
        "<td class=\"num " + cCls(row.finalAreaDelta) + "\">" + fmtSignedPct(row.finalAreaDelta, 1, deps) + "</td>" +
        "<td class=\"num " + cCls(row.meanAreaDelta) + "\">" + fmtSignedPct(row.meanAreaDelta, 1, deps) + "</td>" +
        "<td class=\"num " + cCls(row.meanHappyDelta) + "\">" + fmtSigned(row.meanHappyDelta, 3) + "</td>" +
        "<td class=\"num " + cCls(row.meanWealthDelta) + "\">" + fmtSigned(row.meanWealthDelta, 2) + "</td>" +
        "<td class=\"" + survCls + "\">" + survTxt + "</td>";
      tbody.appendChild(tr);
    }
  }

  function formatChronEvent(ev) {
    const t = T();
    const yr = fmtInt(ev.year);
    const name = ev.lineage >= 0 && ev.lineage < 4 ? lineageName(ev.lineage) : "";
    const evMap = {
      hegemony: getLang() === "de" ? "Hegemonie" : "Hegemony",
      hegemony_collapse: getLang() === "de" ? "Hegemonie-Zerfall" : "Hegemony collapse",
      extinction: getLang() === "de" ? "Auslöschung" : "Extinction",
      schism: getLang() === "de" ? "Schisma" : "Schism",
      epoch_3: (t.epochs && t.epochs[3]) || "Epoch 3",
      epoch_4: (t.epochs && t.epochs[4]) || "Epoch 4",
    };
    const label = evMap[ev.type] || ev.type;
    return name ? (yr + ": " + label + " (" + name + ")") : (yr + ": " + label);
  }

  function renderChronicleDiff() {
    const cmp = state.cmp;
    if (!cmp) return;
    const t = T().counterfactual;
    const cd = cmp.chronicleDiff;
    $("cfChronShared").textContent = tpl(t.chronShared, { n: fmtInt(cd.sharedCount) });

    const fillList = (elId, items) => {
      const ul = $(elId);
      if (!ul) return;
      ul.innerHTML = "";
      if (!items.length) {
        const li = document.createElement("li");
        li.className = "muted";
        li.textContent = t.chronNone;
        ul.appendChild(li);
        return;
      }
      for (const ev of items.slice(0, 10)) {
        const li = document.createElement("li");
        li.textContent = formatChronEvent(ev);
        ul.appendChild(li);
      }
    };
    fillList("cfChronAverted", cd.averted);
    fillList("cfChronEmerged", cd.emerged);
  }

  function updateEnsProgress(done, total, show) {
    const wrap = $("cfEnsProgressWrap");
    const bar = $("cfEnsProgressBar");
    const txt = $("cfEnsProgressText");
    const btn = $("cfEnsRunBtn");
    if (wrap) wrap.hidden = !show;
    if (bar) bar.style.width = total > 0 ? (Math.round((done / total) * 100) + "%") : "0%";
    if (txt) txt.textContent = tpl(T().counterfactual.ensRunning, { done: fmtInt(done), total: fmtInt(total) });
    if (btn) btn.disabled = !!show;
  }

  function renderEnsemble() {
    const ens = state.ensemble;
    const resCard = $("cfEnsResults");
    if (!resCard) return;
    if (!ens) { resCard.hidden = true; return; }
    resCard.hidden = false;

    const t = T().counterfactual;
    const verdEl = $("cfEnsVerdict");
    if (verdEl) {
      verdEl.textContent = t.verdicts[ens.verdict] || ens.verdict;
      verdEl.className = "cf-verdict cf-verdict-" + ens.verdict;
    }

    const tStat = ens.lineages[ens.targetLineage].meanAreaDelta;
    const sumEl = $("cfEnsSummary");
    if (sumEl) {
      sumEl.textContent = tpl(t.ensSummary, {
        wf: fmtPct(ens.winnerFlipRate, 0),
        cwf: ens.chaosControl ? fmtPct(ens.chaosControl.winnerFlipRate, 0) : "—",
        rf: fmtPct(ens.regimeFlipRate, 0),
        d: fmtSignedPct(tStat.mean, 1, deps),
        lo: fmtSignedPct(tStat.lo95, 1, deps),
        hi: fmtSignedPct(tStat.hi95, 1, deps),
        cd: fmtSigned(tStat.cohenD, 2),
      });
    }

    const ensCanvas = $("cfEnsCanvas");
    if (ensCanvas) {
      drawCausalEnsembleChart(ensCanvas, ens, {
        title: t.ensPlotTitle,
        chaosLabel: t.ensChaosRow,
        lineageNames: [0, 1, 2, 3].map((i) => lineageName(i)),
      });
    }

    const tbody = $("cfEnsBody");
    if (tbody) {
      tbody.innerHTML = "";
      for (const lr of ens.lineages) {
        const L = lr.lineageId;
        const st = lr.meanAreaDelta;
        const tr = document.createElement("tr");
        if (L === ens.targetLineage) tr.className = "cf-target-row";
        const dot = "<span class=\"dot\" style=\"background:" + LINEAGE_META[L].color + "\"></span>";
        const cls = st.significant ? (st.mean > 0 ? "cf-pos" : "cf-neg") : "";
        tr.innerHTML =
          "<td>" + dot + lineageName(L) + "</td>" +
          "<td class=\"num\">" + fmtPct(lr.winRateA, 0) + " → " + fmtPct(lr.winRateB, 0) + "</td>" +
          "<td class=\"num " + cls + "\">" + fmtSignedPct(st.mean, 1, deps) + "</td>" +
          "<td class=\"num\">[" + fmtSignedPct(st.lo95, 1, deps) + ", " + fmtSignedPct(st.hi95, 1, deps) + "]</td>" +
          "<td class=\"num\">" + fmtSigned(st.cohenD, 2) + "</td>" +
          "<td class=\"num\">" + fmtInt(st.posCount) + " / " + fmtInt(st.negCount) + "</td>";
        tbody.appendChild(tr);
      }
      if (ens.chaosControl) {
        const st = ens.chaosControl.targetMeanAreaDelta;
        const tr = document.createElement("tr");
        tr.className = "cf-chaos-row";
        tr.innerHTML =
          "<td>" + t.ensChaosRow + "</td>" +
          "<td class=\"num\">" + fmtPct(ens.chaosControl.winnerFlipRate, 0) + "</td>" +
          "<td class=\"num\">" + fmtSignedPct(st.mean, 1, deps) + "</td>" +
          "<td class=\"num\">[" + fmtSignedPct(st.lo95, 1, deps) + ", " + fmtSignedPct(st.hi95, 1, deps) + "]</td>" +
          "<td class=\"num\">" + fmtSigned(st.cohenD, 2) + "</td>" +
          "<td class=\"num\">" + fmtInt(st.posCount) + " / " + fmtInt(st.negCount) + "</td>";
        tbody.appendChild(tr);
      }
    }
  }

  function runChunkedEnsemble() {
    if (!state.island || !getPresets()) return;
    const nSeeds = Math.max(4, Math.min(24, parseInt($("cfEnsSeedsSelect")?.value, 10) || 12));
    const runId = ++state.ensRunId;
    state.ensRunning = true;
    state.ensemble = null;
    updateEnsProgress(0, nSeeds, true);

    const island = state.island;
    const baseCfg = buildBaseConfig(island);
    const iv = currentIntervention();
    const targetLineage = state.target;
    const baseSeed = state.seed >>> 0;
    const seedStride = 7919;

    const finalAreaDiffs = Array.from({ length: 4 }, () => new Float64Array(nSeeds));
    const meanAreaDiffs = Array.from({ length: 4 }, () => new Float64Array(nSeeds));
    const winDiffs = Array.from({ length: 4 }, () => new Float64Array(nSeeds));
    const chaosAreaDiffs = new Float64Array(nSeeds);
    const winsA = [0, 0, 0, 0];
    const winsB = [0, 0, 0, 0];
    let winnerFlips = 0, regimeFlips = 0, chaosWinnerFlips = 0, chaosRegimeFlips = 0;
    let i = 0;

    function step() {
      if (runId !== state.ensRunId) return;
      const s = ((baseSeed + i * seedStride) >>> 0) || 1;
      const cfgA = { ...baseCfg, seed: s, recordKeyframes: false };
      const cfgB = applyIntervention(cfgA, iv);
      cfgB.recordKeyframes = false;
      const cfgC = applyIntervention(cfgA, { type: "butterfly_seed", seedDelta: 100003 });
      cfgC.recordKeyframes = false;

      const resA = runSimulation(island, cfgA);
      const resB = runSimulation(island, cfgB);
      const resC = runSimulation(island, cfgC);

      winsA[resA.areaWinnerLineage]++;
      winsB[resB.areaWinnerLineage]++;
      if (resA.areaWinnerLineage !== resB.areaWinnerLineage) winnerFlips++;
      if (classifyRegime(resA) !== classifyRegime(resB)) regimeFlips++;

      if (resA.areaWinnerLineage !== resC.areaWinnerLineage) chaosWinnerFlips++;
      if (classifyRegime(resA) !== classifyRegime(resC)) chaosRegimeFlips++;
      chaosAreaDiffs[i] = resC.lineages[targetLineage].meanAreaShare - resA.lineages[targetLineage].meanAreaShare;

      for (let L = 0; L < 4; L++) {
        finalAreaDiffs[L][i] = resB.lineages[L].finalAreaShare - resA.lineages[L].finalAreaShare;
        meanAreaDiffs[L][i] = resB.lineages[L].meanAreaShare - resA.lineages[L].meanAreaShare;
        winDiffs[L][i] = (resB.areaWinnerLineage === L ? 1 : 0) - (resA.areaWinnerLineage === L ? 1 : 0);
      }

      i++;
      updateEnsProgress(i, nSeeds, true);

      if (i < nSeeds) {
        setTimeout(step, 0);
      } else {
        const lineages = [];
        for (let L = 0; L < 4; L++) {
          lineages.push({
            lineageId: L,
            winRateA: winsA[L] / nSeeds,
            winRateB: winsB[L] / nSeeds,
            winRateDelta: pairedStats(winDiffs[L]),
            finalAreaDelta: pairedStats(finalAreaDiffs[L]),
            meanAreaDelta: pairedStats(meanAreaDiffs[L]),
          });
        }
        const tStat = lineages[targetLineage].meanAreaDelta;
        let verdict = "neutral";
        if (tStat.significant && tStat.mean > 0.005) verdict = "robust_gain";
        else if (tStat.significant && tStat.mean < -0.005) verdict = "robust_loss";
        else if (winnerFlips / nSeeds >= 0.25) verdict = "chaotic_noise";

        state.ensemble = {
          nSeeds,
          targetLineage,
          intervention: iv,
          winnerFlipRate: winnerFlips / nSeeds,
          regimeFlipRate: regimeFlips / nSeeds,
          lineages,
          verdict,
          chaosControl: {
            winnerFlipRate: chaosWinnerFlips / nSeeds,
            regimeFlipRate: chaosRegimeFlips / nSeeds,
            targetMeanAreaDelta: pairedStats(chaosAreaDiffs),
          },
        };
        state.ensRunning = false;
        updateEnsProgress(nSeeds, nSeeds, false);
        renderEnsemble();
      }
    }

    setTimeout(step, 0);
  }

  function renderAll() {
    syncTopoOptions();
    syncModeOptions();
    refreshSliderLabels();
    if (state.cmp) {
      renderKpis();
      renderFrame();
      renderDeltaTable();
      renderChronicleDiff();
    }
    if (state.ensemble) renderEnsemble();
  }

  function bindEvents() {
    $("cfTopoSelect")?.addEventListener("change", (e) => {
      state.topo = e.target.value;
      runSingle();
    });
    $("cfSeedInput")?.addEventListener("change", (e) => {
      state.seed = Math.max(1, Math.min(999999, parseInt(e.target.value, 10) || 2026));
      e.target.value = String(state.seed);
      runSingle();
    });
    $("cfNewSeedBtn")?.addEventListener("click", () => {
      state.seed = 1 + Math.floor(Math.random() * 99999);
      const inp = $("cfSeedInput");
      if (inp) inp.value = String(state.seed);
      runSingle();
    });
    $("cfModeSelect")?.addEventListener("change", (e) => {
      state.mode = e.target.value;
      syncModeOptions();
      runSingle();
    });
    $("cfTargetSelect")?.addEventListener("change", (e) => {
      state.target = Math.max(0, Math.min(3, parseInt(e.target.value, 10) || 0));
      runSingle();
    });
    $("cfRotSelect")?.addEventListener("change", (e) => {
      state.rotShift = Math.max(1, Math.min(3, parseInt(e.target.value, 10) || 1));
      runSingle();
    });
    $("cfSeedDeltaInput")?.addEventListener("change", (e) => {
      state.seedDelta = parseInt(e.target.value, 10) || 100003;
      e.target.value = String(state.seedDelta);
      runSingle();
    });
    $("cfRunBtn")?.addEventListener("click", () => runSingle());

    const applyPreset = (arr) => {
      state.deltas = arr.slice();
      refreshSliderLabels();
      runSingle();
    };
    $("cfPresetOpen")?.addEventListener("click", () => applyPreset([0, 0, 0, 0.25, 0, 0, 0]));
    $("cfPresetMil")?.addEventListener("click", () => applyPreset([0, 0, 0, 0, 0.25, 0, 0]));
    $("cfPresetTaxCut")?.addEventListener("click", () => applyPreset([-0.25, 0, 0, 0, 0, 0, 0]));
    $("cfPresetCentral")?.addEventListener("click", () => applyPreset([0, 0, 0.25, 0, 0, 0, 0]));
    $("cfPresetReset")?.addEventListener("click", () => applyPreset([0, 0, 0, 0, 0, 0, 0]));

    $("cfPlayPauseBtn")?.addEventListener("click", () => {
      if (!state.cmp) return;
      if (!state.playing && state.kfIdx >= state.cmp.keyframeCount - 1) state.kfIdx = 0;
      state.playing = !state.playing;
      state.acc = 0;
      renderFrame();
    });
    $("cfResetBtn")?.addEventListener("click", () => {
      state.playing = false;
      state.kfIdx = 0;
      renderFrame();
    });
    $("cfYearScrubber")?.addEventListener("input", (e) => {
      if (!state.cmp) return;
      state.playing = false;
      state.kfIdx = Math.max(0, Math.min(state.cmp.keyframeCount - 1, parseInt(e.target.value, 10) || 0));
      renderFrame();
    });

    const mapCanvas = $("cfDiffCanvas");
    if (mapCanvas) {
      mapCanvas.addEventListener("mousemove", (e) => {
        if (!mapRenderer) return;
        const p = mapRenderer.provinceAtCanvasPoint(e.clientX, e.clientY);
        if (p !== state.hoverProv) {
          state.hoverProv = p;
          renderFrame();
        }
      });
      mapCanvas.addEventListener("mouseleave", () => {
        if (state.hoverProv !== -1) {
          state.hoverProv = -1;
          renderFrame();
        }
      });
      mapCanvas.addEventListener("click", (e) => {
        if (!mapRenderer) return;
        const p = mapRenderer.provinceAtCanvasPoint(e.clientX, e.clientY);
        state.selectedProv = p === state.selectedProv ? -1 : p;
        renderFrame();
      });
    }

    const divCanvas = $("cfDivCanvas");
    if (divCanvas) {
      const scrub = (clientX) => {
        if (!state.cmp) return;
        state.playing = false;
        state.kfIdx = counterfactualIndexAt(divCanvas, clientX, state.cmp.keyframeCount);
        renderFrame();
      };
      divCanvas.addEventListener("pointerdown", (e) => {
        divScrubbing = true;
        try { divCanvas.setPointerCapture(e.pointerId); } catch {}
        scrub(e.clientX);
      });
      divCanvas.addEventListener("pointermove", (e) => {
        if (divScrubbing) scrub(e.clientX);
      });
      const stopScrub = () => { divScrubbing = false; };
      divCanvas.addEventListener("pointerup", stopScrub);
      divCanvas.addEventListener("pointercancel", stopScrub);
    }

    $("cfEnsRunBtn")?.addEventListener("click", runChunkedEnsemble);
  }

  return {
    init() {
      if (state.initialized) return;
      state.initialized = true;
      const c = $("cfDiffCanvas");
      if (c) mapRenderer = new IslandMapRenderer(c);
      buildAxisSliders();
      bindEvents();
      syncTopoOptions();
      syncModeOptions();
    },
    onShow() {
      syncTopoOptions();
      syncModeOptions();
      if (state.dirty || !state.cmp) runSingle();
      else renderAll();
    },
    onLangChange() {
      if (!state.initialized) return;
      renderAll();
    },
    onResize() {
      if (state.cmp) renderFrame();
      if (state.ensemble) renderEnsemble();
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
      state.acc += dtSec * 8;
      if (state.acc >= 1) {
        const steps = Math.floor(state.acc);
        state.acc -= steps;
        state.kfIdx += steps;
        if (state.kfIdx >= state.cmp.keyframeCount - 1) {
          state.kfIdx = state.cmp.keyframeCount - 1;
          state.playing = false;
        }
        renderFrame();
      }
    },
  };
}
