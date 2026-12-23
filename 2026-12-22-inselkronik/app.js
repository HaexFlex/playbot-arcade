// Inselkronik — Interactive Phase 4 Application + v1.1 Compare & Permalinks
import { generateIsland } from "./sim/island_gen.mjs";
import { runSimulation, AXIS_NAMES } from "./sim/insel_core.mjs";
import { analyzeKeyframeFlows, analyzeTimelineFlows } from "./sim/flows_v2.mjs";
import { STRINGS, LINEAGE_META, getInitialLang, setStoredLang, setNumberLang, fmtNum, fmtPct, fmtPctPoints, fmtSigned, fmtInt } from "./i18n.js";
import { IslandMapRenderer } from "./map_renderer.js";
import {
  drawTimelineChart,
  drawAtlasWinBars,
  drawMultiLineSeries,
  drawMorrisScatter,
  drawOatCurve,
  drawHeatmap4x4,
  drawDivergenceChart,
  divergenceIndexAt,
  drawFlowsChart,
  flowsIndexAt,
} from "./charts.js";
import { encodePermalink, decodePermalink, PERMALINK_CMODES } from "./permalink.js";
import { InselAudio } from "./audio.js";
import { buildCustomIsland, decodeCustomIsland } from "./sim/custom_island.mjs";
import { createSculptor } from "./sculptor.js";
import { createCounterfactual } from "./counterfactual.js";
import { createEvolution } from "./evolution.js";
import { createPhases } from "./phases.js";
import { createPareto } from "./pareto.js";
import { createResilience } from "./resilience.js";
import { createInvasion } from "./invasion.js";
import { createEws } from "./ews.js";
import { createTopology } from "./topology.js";
import { createCycles } from "./cycles.js";

const $ = (id) => document.getElementById(id);

let lang = getInitialLang();
let presetsData = null;
let atlasData = null;
let sensData = null;
let repData = null;

// Live simulation state
const islandCache = new Map();
let currentIsland = null;
let currentSim = null;
let currentKfIdx = 0;
let playing = false;
let speed = 1;
let lastFrameTs = 0;
let animAcc = 0;
let selectedProv = -1;
let hoverProv = -1;
let customOverride = null; // { slot: number, vector: number[] } | null
let currentFactions = null;
let currentFlowTimeline = null;
let currentFlowFrames = [];
const flowOverlays = { trade: true, migration: true, diplomacy: true };
let flowsScrubbing = false;

// Lab state
const labVec = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];

const mapRenderer = new IslandMapRenderer($("islandCanvas"));

// ---------------------------------------------------------------------------
// Chronik-Sonifikation (Klangwerk audio.js). Stumm per Default; der AudioContext
// entsteht erst beim Klick auf den Ton-Schalter. Alle Aufrufe defensiv gekapselt:
// ohne Web Audio oder bei Fehlern laeuft die App unveraendert stumm weiter.
// ---------------------------------------------------------------------------
const AUDIO_EVENTS = new Set([
  "epoch_2", "epoch_3", "epoch_4", "turchin_crisis",
  "schism", "hegemony", "hegemony_collapse", "extinction",
]);
let audio = null;
let audioUnavailable = false;
let audioCursorYear = 0; // letztes Jahr, bis zu dem Chronik-Ereignisse vertont wurden
try {
  audio = new InselAudio();
} catch (_e) {
  audio = null;
  audioUnavailable = true;
}

function audioEnabled() {
  try { return !!(audio && audio.isEnabled()); } catch (_e) { return false; }
}

function updateAudioToggleUi() {
  const btn = $("audioToggle");
  if (!btn) return;
  const t = T().audio;
  const on = audioEnabled();
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  btn.disabled = audioUnavailable || !audio;
  const label = audioUnavailable || !audio ? t.unavailable : (on ? t.on : t.off);
  $("audioToggleLabel").textContent = label;
  btn.title = audioUnavailable || !audio ? t.unavailable : (on ? t.titleOn : t.titleOff);
  btn.setAttribute("aria-label", btn.title);
}

async function onAudioToggle() {
  if (!audio || audioUnavailable) return;
  try {
    await audio.toggle();
  } catch (_e) {
    audioUnavailable = true;
  }
  syncAudioState();
  updateAudioToggleUi();
}

// Zustand des aktuell angezeigten Keyframes an audio.js geben (auch bei Pause/Scrub,
// damit Epochen-Klangbett und Ideologie-Stimmen beim Weiterspielen stimmen).
function syncAudioState(metrics) {
  if (!audio || !currentSim) return;
  try {
    const kf = currentSim.keyframes[currentKfIdx];
    const m = metrics || computeKeyframeMetrics(kf);
    audio.updateState({
      epoch: m.maxEpoch,
      areas: m.rows.map((r) => r.area),
      happys: m.rows.map((r) => r.happy),
      playing: !!playing,
    });
  } catch (_e) { /* stumm weiter */ }
}

// Chronik-Cursor ohne Vertonung setzen (Sprung, Scrub, Reset, neuer Lauf).
function resetAudioCursor() {
  audioCursorYear = currentSim ? currentSim.keyframes[currentKfIdx].year : 0;
}

// Nur bei laufender Wiedergabe: Ereignisse im Intervall (cursor, aktuelles Jahr] vertonen.
function emitLiveAudioEvents() {
  if (!currentSim) return;
  const year = currentSim.keyframes[currentKfIdx].year;
  const from = audioCursorYear;
  audioCursorYear = year;
  if (!playing || !audioEnabled() || year <= from) return;
  try {
    for (const ev of currentSim.chronicle) {
      if (ev.year > from && ev.year <= year && AUDIO_EVENTS.has(ev.type)) {
        audio.triggerEvent(ev.type, ev.lineageId);
      }
    }
  } catch (_e) { /* stumm weiter */ }
}

function T() { return STRINGS[lang]; }

function getPath(obj, path) {
  return path.split(".").reduce((a, k) => (a && a[k] !== undefined ? a[k] : ""), obj);
}

function lineageName(idx) {
  const meta = LINEAGE_META[idx];
  if (customOverride && customOverride.slot === idx) return T().ideologies.custom;
  return meta ? T().ideologies[meta.id] : "?";
}

function shortLineageName(idx) {
  const meta = LINEAGE_META[idx];
  if (customOverride && customOverride.slot === idx) return T().shortIdeologies.custom;
  return meta ? T().shortIdeologies[meta.id] : "?";
}

function getFlowFrame(idx) {
  if (!currentIsland || !currentSim || !currentFactions) return null;
  const k = Math.max(0, Math.min(currentSim.keyframes.length - 1, idx | 0));
  if (!currentFlowFrames[k]) {
    currentFlowFrames[k] = analyzeKeyframeFlows(currentIsland, currentSim.keyframes[k], currentFactions);
  }
  return currentFlowFrames[k];
}

function applyI18n() {
  const t = T();
  document.documentElement.lang = lang === "de" ? "de-CH" : "en";
  setNumberLang(lang);
  // Statische Option mit Dezimalzahl sprachabhaengig setzen
  const neutralOpt = $("labBaseSelect")?.querySelector('option[value="neutral"]');
  if (neutralOpt) neutralOpt.textContent = "Neutral (" + fmtNum(0.5, 1) + "^7)";
  $("langDe").classList.toggle("active", lang === "de");
  $("langEn").classList.toggle("active", lang === "en");

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const val = getPath(t, el.dataset.i18n);
    if (typeof val === "string" && val) el.textContent = val;
  });

  // Populate select option labels
  const setOpts = (selId, map) => {
    const sel = $(selId);
    if (!sel) return;
    for (const opt of sel.options) {
      if (map[opt.value]) opt.textContent = map[opt.value];
    }
  };
  setOpts("topoSelect", t.topologies);
  setOpts("atlasTopoSelect", t.topologies);
  setOpts("layerSelect", t.layers);
  setOpts("sensMetricSelect", t.sensitivity.metrics);

  // Lab slot & base selects
  const slotSel = $("labSlotSelect");
  for (let i = 0; i < 4; i++) {
    slotSel.options[i].textContent = t.ideologies[LINEAGE_META[i].id];
  }
  const baseSel = $("labBaseSelect");
  for (const opt of baseSel.options) {
    if (t.ideologies[opt.value]) opt.textContent = t.ideologies[opt.value];
  }

  // OAT axis select
  const oatSel = $("oatAxisSelect");
  const prevOat = oatSel.value || "tax";
  oatSel.innerHTML = "";
  for (const ax of AXIS_NAMES) {
    const o = document.createElement("option");
    o.value = ax;
    o.textContent = t.axes[ax].name;
    oatSel.appendChild(o);
  }
  oatSel.value = prevOat;

  // ODE variant select
  const odeSel = $("odeVariantSelect");
  odeSel.options[0].textContent = t.replicator.kappaFast;
  odeSel.options[1].textContent = t.replicator.kappa5000;

  // v1.1 Compare selects + share button
  setOpts("cmpATopoSelect", t.topologies);
  setOpts("cmpBTopoSelect", t.topologies);
  setOpts("cmpLayerSelect", t.layers);
  const modeSel = $("cmpModeSelect");
  for (const opt of modeSel.options) opt.textContent = t.compare.modes[opt.value] || opt.value;
  const cmpSlotSel = $("cmpSlotSelect");
  for (let i = 0; i < 4; i++) cmpSlotSel.options[i].textContent = t.ideologies[LINEAGE_META[i].id];
  const shareBtn = $("shareLinkBtn");
  if (shareBtn) {
    shareBtn.title = t.share.title;
    shareBtn.setAttribute("aria-label", t.share.title);
    if (!shareBtn.classList.contains("copied")) $("shareLinkLabel").textContent = t.share.copy;
  }

  // Play/Pause button
  $("playPauseBtn").textContent = playing ? t.controls.pause : t.controls.play;
  updateAudioToggleUi();

  buildLabSliders();
  renderLiveFrame();
  renderChronicle();
  renderActiveSciTab();
  if (cmp.A && cmp.B && document.querySelector(".tab-btn.active")?.dataset.tab === "compare") renderCompareFrame();
  const cOpt = $("topoSelect").querySelector('option[value="custom"]');
  if (cOpt) cOpt.textContent = t.topologies.custom;
  if (sculptor) sculptor.onLangChange();
  if (counterfactual) counterfactual.onLangChange();
  if (evolution) evolution.onLangChange();
  if (phases) phases.onLangChange();
  if (pareto) pareto.onLangChange();
  if (resilience) resilience.onLangChange();
  if (invasion) invasion.onLangChange();
  if (ews) ews.onLangChange();
  if (topology) topology.onLangChange();
  if (cycles) cycles.onLangChange();
}

// v1.2 Eigene Insel (Formerei): { spec, encoded, island } | null
let customLive = null;
let sculptor = null;
let counterfactual = null;
let evolution = null;
let phases = null;
let pareto = null;
let resilience = null;
let invasion = null;
let ews = null;
let topology = null;
let cycles = null;

function ensureCustomTopoOption(on) {
  const sel = $("topoSelect");
  let opt = sel.querySelector('option[value="custom"]');
  if (on && !opt) {
    opt = document.createElement("option");
    opt.value = "custom";
    sel.insertBefore(opt, sel.firstChild);
  }
  if (opt) {
    opt.textContent = T().topologies.custom;
    if (!on) {
      if (sel.value === "custom") sel.value = "continent";
      opt.remove();
    }
  }
}

function updateCustomBadge() {
  const badge = $("customIslandBadge");
  if (!badge) return;
  const active = !!customLive && $("topoSelect").value === "custom";
  badge.hidden = !active;
}

function setCustomLiveIsland(spec, encoded) {
  const island = buildCustomIsland(spec, 2026);
  customLive = { spec, encoded, island };
  ensureCustomTopoOption(true);
  $("topoSelect").value = "custom";
  runLiveSim();
  currentKfIdx = 0;
  $("yearScrubber").value = "0";
  playing = true;
  $("playPauseBtn").textContent = T().controls.pause;
  resetAudioCursor();
  renderLiveFrame();
}

function getIsland(topology) {
  if (topology === "custom" && customLive) return customLive.island;
  const islandSeed = topology === "sym_continent" ? 1 : 101;
  const key = topology + ":" + islandSeed;
  if (!islandCache.has(key)) {
    islandCache.set(key, generateIsland(topology, islandSeed));
  }
  return islandCache.get(key);
}

function buildFactions(island, rotation) {
  return presetsData.presets.map((p, idx) => {
    const vec = customOverride && customOverride.slot === idx
      ? customOverride.vector
      : p.vector;
    return {
      id: idx,
      lineageId: idx,
      startProvince: island.startCapitals[(idx + rotation) % 4],
      vector: vec,
    };
  });
}

function runLiveSim() {
  const topology = $("topoSelect").value;
  const seed = Math.max(1, parseInt($("seedInput").value, 10) || 2026);
  const rotation = parseInt($("rotSelect").value, 10) || 0;

  currentIsland = getIsland(topology === "custom" && !customLive ? "continent" : topology);
  mapRenderer.setIsland(currentIsland);
  updateCustomBadge();
  if (counterfactual) counterfactual.onCustomIslandUpdated();
  if (evolution) evolution.onCustomIslandUpdated();
  if (phases) phases.onCustomIslandUpdated();

  const factions = buildFactions(currentIsland, rotation);
  currentFactions = factions;
  currentSim = runSimulation(currentIsland, {
    seed,
    recordKeyframes: true,
    factions,
  });
  currentFlowTimeline = analyzeTimelineFlows(currentIsland, currentSim.keyframes, factions);
  currentFlowFrames = new Array(currentSim.keyframes.length).fill(null);

  currentKfIdx = currentSim.keyframes.length - 1;
  $("yearScrubber").max = String(currentSim.keyframes.length - 1);
  $("yearScrubber").value = String(currentKfIdx);
  selectedProv = -1;
  renderLiveFrame();
  renderChronicle();
  resetAudioCursor();
}

function computeGini(arr) {
  const n = arr.length;
  if (n <= 1) return 0;
  arr.sort((a, b) => a - b);
  let sum = 0, w = 0;
  for (let i = 0; i < n; i++) {
    sum += arr[i];
    w += (i + 1) * arr[i];
  }
  if (sum <= 1e-9) return 0;
  return Math.max(0, Math.min(1, (2 * w) / (n * sum) - (n + 1) / n));
}

function computeKeyframeMetrics(kf) {
  const N = kf.owner.length;
  const provCount = [0, 0, 0, 0];
  const wealthArrs = [[], [], [], []];
  const popSum = [0, 0, 0, 0];
  const unrestSum = [0, 0, 0, 0];
  const maxTech = [0, 0, 0, 0];

  for (let p = 0; p < N; p++) {
    const f = kf.owner[p];
    if (f < 0) continue;
    const L = kf.lineage[f];
    if (L < 0 || L > 3) continue;
    provCount[L]++;
    wealthArrs[L].push(kf.wealth[p]);
    popSum[L] += kf.pop[p];
    unrestSum[L] += kf.unrest[p] * kf.pop[p];
    if (kf.tech[f] > maxTech[L]) maxTech[L] = kf.tech[f];
  }

  let bestArea = -1, leader = 0;
  for (let L = 0; L < 4; L++) {
    if (provCount[L] > bestArea) { bestArea = provCount[L]; leader = L; }
  }

  return {
    leader,
    maxEpoch: Math.max(...maxTech.map(t => Math.min(4, 1 + Math.floor(t * 4)))),
    rows: [0, 1, 2, 3].map((L) => {
      const cnt = provCount[L];
      const wArr = wealthArrs[L];
      const meanW = cnt ? wArr.reduce((a, b) => a + b, 0) / cnt : 0;
      const meanUnrest = popSum[L] > 0 ? unrestSum[L] / popSum[L] : 1;
      const approxHappy = cnt ? Math.max(0, Math.min(1, 1 - meanUnrest)) : 0;
      // On final keyframe, use exact engine scoreboard metrics
      if (currentKfIdx === currentSim.keyframes.length - 1 && currentSim.lineages[L]) {
        const s = currentSim.lineages[L];
        return {
          L,
          alive: s.survived,
          area: s.finalAreaShare,
          happy: s.finalMedianHappy,
          wealth: s.finalMedianWealth,
          gini: s.finalGini,
          epoch: s.epochReached,
        };
      }
      return {
        L,
        alive: cnt > 0,
        area: cnt / N,
        happy: approxHappy,
        wealth: meanW,
        gini: computeGini(wArr),
        epoch: Math.min(4, 1 + Math.floor(maxTech[L] * 4)),
      };
    }),
  };
}

function renderLiveFrame() {
  if (!currentSim || !currentIsland) return;
  const kf = currentSim.keyframes[currentKfIdx];
  const t = T();

  const flowFrame = getFlowFrame(currentKfIdx);
  mapRenderer.render(kf, {
    layer: $("layerSelect").value,
    selectedProv,
    hoverProv,
    showCapitals: true,
    flows: flowFrame,
    flowOverlays,
  });

  const m = computeKeyframeMetrics(kf);
  $("hudYear").textContent = `${t.controls.year} ${kf.year}`;
  $("hudEpoch").textContent = t.epochs[m.maxEpoch] || t.epochs[1];
  $("yearScrubber").value = String(currentKfIdx);

  // Scoreboard
  const tbody = $("scoreboardBody");
  tbody.innerHTML = "";
  for (const row of m.rows) {
    const tr = document.createElement("tr");
    if (!row.alive) tr.className = "extinct-row";
    const isWin = row.alive && row.L === m.leader;
    const winTag = isWin ? `<span class="winner-pill">${t.scoreboard.winner}</span>` : "";
    tr.innerHTML = `
      <td><span class="dot" style="background:${LINEAGE_META[row.L].color}"></span>${lineageName(row.L)}${winTag}</td>
      <td>${fmtPct(row.area, 1)}</td>
      <td>${row.alive ? fmtNum(row.happy, 2) : "—"}</td>
      <td>${row.alive ? fmtNum(row.wealth, 2) : "—"}</td>
      <td>${row.alive ? fmtNum(row.gini, 3) : "—"}</td>
      <td>${row.alive ? row.epoch : t.scoreboard.extinct}</td>
    `;
    tbody.appendChild(tr);
  }

  drawTimelineChart($("timelineCanvas"), currentSim.keyframes, currentKfIdx);
  renderFlowsPanel(flowFrame);
  renderInspector(kf);
  highlightChronicleYear(kf.year);
  syncAudioState(m);
}

function renderFlowsPanel(flowFrame) {
  const tf = T().flows;
  const kpiEl = $("flowsKpiStrip");
  const dipEl = $("diplomacyGrid");
  const hegEl = $("flowsHegemonBadge");
  const fc = $("flowsTimelineCanvas");
  if (!kpiEl || !dipEl || !fc) return;

  if (currentFlowTimeline) {
    drawFlowsChart(fc, currentFlowTimeline, currentKfIdx, {
      tradeAxisLabel: tf.tradeAxis,
      migAxisLabel: tf.migAxis,
    });
  }

  if (!flowFrame) {
    kpiEl.innerHTML = "";
    dipEl.innerHTML = "";
    if (hegEl) hegEl.hidden = true;
    return;
  }

  const tot = flowFrame.totals;
  kpiEl.innerHTML = `
    <div class="kpi"><div class="k">${tf.kpiLand}</div><div class="v">${fmtNum(tot.totalLandTrade, 2)}</div></div>
    <div class="kpi"><div class="k">${tf.kpiSea}</div><div class="v">${fmtNum(tot.totalSeaTrade, 2)}</div></div>
    <div class="kpi"><div class="k">${tf.kpiMig}</div><div class="v">${fmtNum(tot.totalMigration, 2)}</div></div>
    <div class="kpi"><div class="k">${tf.kpiDip}</div><div class="v">${tot.activePacts} / ${tot.activeCoalitions} / ${tot.activeRivalries}</div></div>
  `;

  if (hegEl) {
    if (flowFrame.hegemonLineage >= 0) {
      const hL = flowFrame.hegemonLineage;
      hegEl.hidden = false;
      hegEl.innerHTML = `<span class="dot" style="background:${LINEAGE_META[hL].color}"></span><span>${tf.hegemonActive.replace("{name}", lineageName(hL))}</span>`;
    } else {
      hegEl.hidden = true;
      hegEl.textContent = "";
    }
  }

  dipEl.innerHTML = "";
  if (!flowFrame.diplomacy || !flowFrame.diplomacy.length) {
    dipEl.innerHTML = `<div class="muted">${tf.noPairs}</div>`;
    return;
  }

  const order = { coalition: 0, trade_pact: 1, rivalry: 2, neutral: 3 };
  const pairs = [...flowFrame.diplomacy].sort((u, v) => {
    const d = (order[u.stance] ?? 9) - (order[v.stance] ?? 9);
    return d !== 0 ? d : v.tradeVolume - u.tradeVolume;
  });

  for (const d of pairs) {
    const card = document.createElement("div");
    card.className = "dip-card st-" + d.stance;
    const nameA = shortLineageName(d.a);
    const nameB = shortLineageName(d.b);
    const stLabel = tf.stances[d.stance] || d.stance;
    const extraTarget = d.stance === "coalition" && d.hegemonTarget >= 0
      ? " · " + tf.vsHegemon.replace("{name}", shortLineageName(d.hegemonTarget))
      : "";
    let migText = tf.balanced;
    if (Math.abs(d.netMigration) > 0.015) {
      const arrow = d.netMigration > 0 ? "→" : "←";
      migText = arrow + " " + fmtNum(Math.abs(d.netMigration), 2);
    }
    card.innerHTML = `
      <div class="dip-top">
        <div class="dip-pair">
          <span class="dot" style="background:${LINEAGE_META[d.a].color}"></span>${nameA}
          <span class="dip-sep">↔</span>
          <span class="dot" style="background:${LINEAGE_META[d.b].color}"></span>${nameB}
        </div>
        <span class="stance-badge stance-${d.stance}">${stLabel}${extraTarget}</span>
      </div>
      <div class="dip-metrics">
        <div class="dip-m"><div class="k">${tf.tradeVol}</div><div class="v">${fmtNum(d.tradeVolume, 2)}</div></div>
        <div class="dip-m"><div class="k">${tf.migDir}</div><div class="v">${migText}</div></div>
        <div class="dip-m"><div class="k">${tf.ruleDist}</div><div class="v">${fmtNum(d.ideoDistance, 2)}</div></div>
      </div>
    `;
    dipEl.appendChild(card);
  }
}

function renderInspector(kf) {
  const el = $("inspectorBody");
  const t = T().inspector;
  if (selectedProv < 0 || !currentIsland) {
    el.className = "muted";
    el.textContent = t.hint;
    return;
  }
  const p = selectedProv;
  const fac = kf.owner[p];
  const lin = fac >= 0 ? kf.lineage[fac] : -1;
  const ownerLabel = lin >= 0
    ? `<span class="dot" style="background:${LINEAGE_META[lin].color}"></span>${lineageName(lin)}${fac >= 4 ? ` (${t.splinter})` : ""}`
    : "—";

  el.className = "";
  el.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px">
      <strong>${t.province} #${p}</strong>
      <span>${ownerLabel}</span>
    </div>
    <div class="insp-grid">
      <div class="insp-cell"><div class="k">${t.pop}</div><div class="v">${fmtNum(kf.pop[p], 2)}</div></div>
      <div class="insp-cell"><div class="k">${t.wealth}</div><div class="v">${fmtNum(kf.wealth[p], 2)}</div></div>
      <div class="insp-cell"><div class="k">${t.unrest}</div><div class="v">${fmtPct(kf.unrest[p], 0)}</div></div>
      <div class="insp-cell"><div class="k">${t.coast}</div><div class="v">${currentIsland.coast[p] ? t.yes : t.no}</div></div>
      <div class="insp-cell"><div class="k">${t.elev}</div><div class="v">${fmtNum(currentIsland.elevation[p], 2)}</div></div>
      <div class="insp-cell"><div class="k">${t.fert}</div><div class="v">${fmtNum(currentIsland.fertility[p], 2)}</div></div>
      <div class="insp-cell"><div class="k">${t.ore}</div><div class="v">${fmtNum(currentIsland.ore[p], 2)}</div></div>
      <div class="insp-cell"><div class="k">Elite</div><div class="v">${fac >= 0 ? fmtNum(kf.elitePressure[fac], 2) : "—"}</div></div>
    </div>
  `;
}

function formatEventText(ev) {
  const tmpl = T().chronicle.events[ev.type] || ev.type;
  const name = lineageName(ev.lineageId);
  const pct = ev.detail?.areaShare !== undefined ? fmtInt(Math.round(ev.detail.areaShare * 100)) : "";
  const n = ev.detail?.provinces ?? "";
  return tmpl.replace("{name}", name).replace("{pct}", pct).replace("{n}", n);
}

function renderChronicle() {
  const list = $("chronicleList");
  list.innerHTML = "";
  if (!currentSim || !currentSim.chronicle.length) {
    list.innerHTML = `<div class="muted">${T().chronicle.empty}</div>`;
    return;
  }
  for (const ev of currentSim.chronicle) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chron-item";
    btn.dataset.year = String(ev.year);
    btn.style.borderLeftColor = LINEAGE_META[ev.lineageId]?.color || "#e6a938";
    btn.innerHTML = `<span class="chron-yr">${ev.year}</span><span>${formatEventText(ev)}</span>`;
    btn.addEventListener("click", () => {
      playing = false;
      $("playPauseBtn").textContent = T().controls.play;
      const idx = Math.min(currentSim.keyframes.length - 1, Math.round(ev.year / 50));
      currentKfIdx = idx;
      renderLiveFrame();
      resetAudioCursor();
      syncAudioState();
    });
    list.appendChild(btn);
  }
}

function highlightChronicleYear(year) {
  const items = $("chronicleList").querySelectorAll(".chron-item");
  items.forEach((it) => {
    const y = parseInt(it.dataset.year, 10);
    it.classList.toggle("active-yr", Math.abs(y - year) <= 25);
  });
}

// Animation loop
function tickLoop(ts) {
  if (playing && currentSim) {
    if (!lastFrameTs) lastFrameTs = ts;
    const dt = Math.min(120, ts - lastFrameTs);
    lastFrameTs = ts;
    animAcc += dt * speed;
    const stepMs = 140;
    let reachedEnd = false;
    while (animAcc >= stepMs) {
      animAcc -= stepMs;
      if (currentKfIdx < currentSim.keyframes.length - 1) {
        currentKfIdx++;
      } else {
        reachedEnd = true;
        break;
      }
    }
    // Erst vertonen (playing noch true, damit auch Ereignisse im letzten Keyframe klingen),
    // dann ggf. am Ende pausieren.
    emitLiveAudioEvents();
    if (reachedEnd) {
      playing = false;
      $("playPauseBtn").textContent = T().controls.play;
    }
    renderLiveFrame();
  } else {
    lastFrameTs = 0;
  }
  tickCompare(ts);
  if (evolution) evolution.tick(Math.min(0.12, lastFrameTs ? (ts - lastFrameTs) / 1000 : 0.016));
  if (counterfactual) counterfactual.tick(Math.min(0.12, lastFrameTs ? (ts - lastFrameTs) / 1000 : 0.016));
  requestAnimationFrame(tickLoop);
}

// LAB TAB
function buildLabSliders() {
  const wrap = $("labSliders");
  const t = T().axes;
  wrap.innerHTML = "";
  AXIS_NAMES.forEach((ax, i) => {
    const row = document.createElement("div");
    row.className = "slider-row";
    row.innerHTML = `
      <label for="sl_${ax}">${t[ax].name}</label>
      <input id="sl_${ax}" type="range" min="0" max="1" step="0.01" value="${labVec[i].toFixed(2)}" />
      <span class="val" id="slv_${ax}">${fmtNum(labVec[i], 2)}</span>
      <div class="slider-ends"><span>${t[ax].lo}</span><span>${t[ax].hi}</span></div>
    `;
    const inp = row.querySelector("input");
    inp.addEventListener("input", () => {
      labVec[i] = parseFloat(inp.value);
      $("slv_" + ax).textContent = fmtNum(labVec[i], 2);
    });
    wrap.appendChild(row);
  });
}

function runLabEnsemble() {
  const slot = parseInt($("labSlotSelect").value, 10) || 0;
  const topology = $("topoSelect").value;
  const island = getIsland(topology);
  const btn = $("labRunEnsBtn");
  btn.disabled = true;
  $("labStatus").textContent = T().lab.running;

  const stats = [0, 1, 2, 3].map(() => ({ wins: 0, surv: 0, area: 0, happy: 0, wealth: 0, gini: 0 }));
  const totalRuns = 16;
  let done = 0;

  function step() {
    const batch = 2;
    for (let b = 0; b < batch && done < totalRuns; b++, done++) {
      const rot = done % 4;
      const seed = 7001 + done;
      const factions = presetsData.presets.map((p, idx) => ({
        id: idx,
        lineageId: idx,
        startProvince: island.startCapitals[(idx + rot) % 4],
        vector: idx === slot ? [...labVec] : p.vector,
      }));
      const res = runSimulation(island, { seed, recordKeyframes: false, factions });
      stats[res.areaWinnerLineage].wins++;
      for (let L = 0; L < 4; L++) {
        const s = res.lineages[L];
        if (s.survived) stats[L].surv++;
        stats[L].area += s.finalAreaShare;
        stats[L].happy += s.finalMedianHappy;
        stats[L].wealth += s.finalMedianWealth;
        stats[L].gini += s.finalGini;
      }
    }
    $("labStatus").textContent = `${done} / ${totalRuns} (${T().topologies[topology]})`;
    if (done < totalRuns) {
      setTimeout(step, 0);
    } else {
      btn.disabled = false;
      const tbody = $("labResultsBody");
      tbody.innerHTML = "";
      for (let L = 0; L < 4; L++) {
        const s = stats[L];
        const name = L === slot ? T().ideologies.custom : T().ideologies[LINEAGE_META[L].id];
        const tr = document.createElement("tr");
        if (L === slot) tr.style.background = "rgba(230, 169, 56, 0.12)";
        tr.innerHTML = `
          <td><span class="dot" style="background:${LINEAGE_META[L].color}"></span>${name}</td>
          <td>${fmtPct(s.wins / totalRuns, 1)}</td>
          <td>${fmtPct(s.surv / totalRuns, 0)}</td>
          <td>${fmtPct(s.area / totalRuns, 1)}</td>
          <td>${fmtNum(s.happy / totalRuns, 2)}</td>
          <td>${fmtNum(s.wealth / totalRuns, 2)}</td>
          <td>${fmtNum(s.gini / totalRuns, 3)}</td>
        `;
        tbody.appendChild(tr);
      }
    }
  }
  setTimeout(step, 10);
}

// SCIENTIFIC TABS (Atlas, Sensitivity, Replicator)
function renderAtlasTab() {
  if (!atlasData) return;
  const topo = $("atlasTopoSelect").value;
  const d = atlasData.topologies[topo];
  const t = T();

  const dyn = d.dynamics;
  const coex = fmtPct(1 - dyn.extinctionRunShare, 1);
  const hegPct = fmtPct(dyn.hegemonyCollapseRate, 1);
  $("atlasKpis").innerHTML = `
    <div class="kpi"><div class="k">${t.atlas.coexistence}</div><div class="v">${coex}</div></div>
    <div class="kpi"><div class="k">${t.atlas.firstExt}</div><div class="v">${fmtInt(dyn.firstExtinctionYearMeanConditional)} ${t.atlas.yearUnit}</div></div>
    <div class="kpi"><div class="k">${t.atlas.hegCollapse}</div><div class="v">${hegPct} (${dyn.hegemonyCollapses}/${dyn.hegemonyEpisodes})</div></div>
    <div class="kpi"><div class="k">${t.atlas.schisms}</div><div class="v">${fmtNum(dyn.schismsPerRun, 1)}</div></div>
    <div class="kpi"><div class="k">${t.atlas.chronMed}</div><div class="v">${fmtInt(dyn.chronicleMedian)}</div></div>
  `;

  drawAtlasWinBars($("atlasWinCanvas"), d, t.ideologies);

  const ts = d.timeSeries;
  const series = LINEAGE_META.map((m) => ({
    color: m.color,
    values: ts[m.id],
  }));
  drawMultiLineSeries($("atlasSeriesCanvas"), ts.years, series, 0.42);

  $("atlasLegend").innerHTML = LINEAGE_META.map(
    (m) => `<span><span class="dot" style="background:${m.color}"></span>${t.ideologies[m.id]}</span>`
  ).join("");
}

function renderSensitivityTab() {
  if (!sensData) return;
  const metric = $("sensMetricSelect").value;
  const axis = $("oatAxisSelect").value || "tax";
  const pairKey = $("interPairSelect").value;
  const t = T();

  drawMorrisScatter($("morrisCanvas"), sensData.morris.axes, metric, t.axes);
  drawOatCurve($("oatCanvas"), sensData.oat.design.levels, sensData.oat.axes[axis][metric]);

  const inter = sensData.interactions.pairs[pairKey][metric];
  const [a1, a2] = pairKey.split("_x_");
  const lvls = [0, 0.33, 0.67, 1].map((v) => fmtNum(v, v === 0 || v === 1 ? 1 : 2));
  const rowLabels = lvls.map(v => `${a1}=${v}`);
  const colLabels = lvls.map(v => `${a2}=${v}`);
  drawHeatmap4x4($("interCanvas"), inter.grid, rowLabels, colLabels, {
    leftPad: 76,
    pct: metric === "finalArea" || metric === "survival",
  });

  const sig = inter.cornerContrastSignificant;
  const cc = fmtSigned(inter.cornerContrast, 3);
  $("interBadge").textContent = `${sig ? t.sensitivity.sigYes : t.sensitivity.sigNo} (${t.sensitivity.contrastLabel} ${cc} ± ${fmtNum(inter.cornerContrastSE, 3)})`;
}

function renderReplicatorTab() {
  if (!repData) return;
  const t = T();
  const shortLabels = LINEAGE_META.map(m => t.shortIdeologies[m.id]);
  drawHeatmap4x4($("duelMatrixCanvas"), repData.dominance.pooled.A, shortLabels, shortLabels, {
    leftPad: 74,
    center05: true,
    pct: false,
  });

  const variantKey = $("odeVariantSelect").value;
  const odeVar = repData.ode.variants.pooledAreaShare[variantKey];
  const sp = repData.spatialEnsemble.continent;
  const years = sp.years;

  const series = [];
  for (let i = 0; i < 4; i++) {
    // Spatial ensemble (solid)
    series.push({
      color: LINEAGE_META[i].color,
      width: 2.5,
      values: sp.share.map(row => row[i]),
    });
    // ODE (dashed)
    series.push({
      color: LINEAGE_META[i].light,
      width: 1.8,
      dashed: true,
      values: odeVar.trajectory.map(row => row[i]),
    });
  }
  const yMax = variantKey === "kappa_1_per_year" ? 1.0 : 0.45;
  drawMultiLineSeries($("odeCompareCanvas"), years, series, yMax);

  const comp = repData.comparison.pooledAreaShare[variantKey]?.continent;
  const l1 = comp ? fmtNum(comp.L1Final, 3) : "—";
  $("odeMetaRow").innerHTML = `
    <span><strong>${t.replicator.l1Label}:</strong> ${l1}</span>
    <span>— ${t.replicator.verdict}</span>
  `;
}

function renderActiveSciTab() {
  const active = document.querySelector(".tab-btn.active")?.dataset.tab;
  if (active === "compare") { renderCompareTab(true); return; }
  if (active === "atlas") renderAtlasTab();
  else if (active === "sensitivity") renderSensitivityTab();
  else if (active === "replicator") renderReplicatorTab();
}


// ---------------------------------------------------------------------------
// v1.1 Tab 6: Vergleich / Compare (kontrafaktisches Vergleichs-Labor)
// Beide Laeufe nutzen die eingefrorene v1.0-Engine; nur Topologie, Rotation oder
// die Ideologie eines Platzes unterscheidet Szenario A von Szenario B.
// ---------------------------------------------------------------------------
const cmp = {
  mode: "topology",
  seed: 2026,
  topoA: "continent",
  topoB: "twin_islands",
  rotA: 0,
  rotB: 2,
  layer: "ideology",
  idx: 100,
  playing: false,
  speed: 1,
  acc: 0,
  lastTs: 0,
  A: null, // { island, sim, topo, rot, shares, metrics }
  B: null,
  dirty: true,
  slot: 0,
  vec: null, // Snapshot der Werkstatt-Achsen fuer B im Kontrafaktik-Modus
};
let cmpRendererA = null;
let cmpRendererB = null;
let cmpScrubbing = false;

function cmpRotLabel(r) { return (r * 90) + "\u00b0"; }

function areaSharesOf(kf) {
  const N = kf.owner.length;
  const c = [0, 0, 0, 0];
  for (let p = 0; p < N; p++) {
    const f = kf.owner[p];
    if (f >= 0) {
      const L = kf.lineage[f];
      if (L >= 0 && L <= 3) c[L]++;
    }
  }
  return c.map((v) => v / N);
}

// Metriken eines Laufs am Keyframe k (analog Live-Scoreboard: Endzustand exakt aus der Engine).
function cmpMetricsAt(run, k) {
  const sim = run.sim;
  const kf = sim.keyframes[k];
  const N = kf.owner.length;
  const last = k === sim.keyframes.length - 1;
  const cnt = [0, 0, 0, 0];
  const wArr = [[], [], [], []];
  const popSum = [0, 0, 0, 0];
  const unrSum = [0, 0, 0, 0];
  const maxTech = [0, 0, 0, 0];
  for (let p = 0; p < N; p++) {
    const f = kf.owner[p];
    if (f < 0) continue;
    const L = kf.lineage[f];
    if (L < 0 || L > 3) continue;
    cnt[L]++;
    wArr[L].push(kf.wealth[p]);
    popSum[L] += kf.pop[p];
    unrSum[L] += kf.unrest[p] * kf.pop[p];
    if (kf.tech[f] > maxTech[L]) maxTech[L] = kf.tech[f];
  }
  let best = -1, leader = 0;
  for (let L = 0; L < 4; L++) if (cnt[L] > best) { best = cnt[L]; leader = L; }
  const rows = [0, 1, 2, 3].map((L) => {
    if (last && sim.lineages[L]) {
      const s = sim.lineages[L];
      return { alive: s.survived, area: s.finalAreaShare, happy: s.finalMedianHappy, gini: s.finalGini };
    }
    const c = cnt[L];
    const meanUnrest = popSum[L] > 0 ? unrSum[L] / popSum[L] : 1;
    return {
      alive: c > 0,
      area: c / N,
      happy: c ? Math.max(0, Math.min(1, 1 - meanUnrest)) : 0,
      gini: computeGini(wArr[L]),
    };
  });
  return {
    rows,
    leader,
    maxEpoch: Math.max(...maxTech.map((t) => Math.min(4, 1 + Math.floor(t * 4)))),
  };
}

function cmpRun(topo, rot, custom) {
  const island = getIsland(topo);
  const factions = presetsData.presets.map((p, idx) => ({
    id: idx,
    lineageId: idx,
    startProvince: island.startCapitals[(idx + rot) % 4],
    vector: custom && custom.slot === idx ? [...custom.vector] : p.vector,
  }));
  const sim = runSimulation(island, { seed: cmp.seed, recordKeyframes: true, factions });
  return {
    island, sim, topo, rot,
    shares: sim.keyframes.map(areaSharesOf),
    metrics: sim.keyframes.map(() => null),
  };
}

function cmpMetrics(run, k) {
  if (!run.metrics[k]) run.metrics[k] = cmpMetricsAt(run, k);
  return run.metrics[k];
}

function cmpLineageName(L, side) {
  if (side === "B" && cmp.mode === "counterfactual" && cmp.slot === L) return T().ideologies.custom;
  return T().ideologies[LINEAGE_META[L].id];
}

function cmpScenarioTitle(side) {
  const t = T();
  const run = side === "A" ? cmp.A : cmp.B;
  if (!run) return "";
  const tag = side === "A" ? t.compare.scenarioA : t.compare.scenarioB;
  let what;
  if (cmp.mode === "counterfactual") {
    const slotName = T().ideologies[LINEAGE_META[cmp.slot].id];
    what = t.topologies[run.topo] + " · " + cmpRotLabel(run.rot) + " · " +
      (side === "A" ? t.compare.classics : t.compare.customOn + " " + (cmp.slot + 1) + " (" + slotName + ")");
  } else {
    what = t.topologies[run.topo] + " · " + cmpRotLabel(run.rot);
  }
  return tag + ": " + what + " · " + t.compare.seedShort + " " + cmp.seed;
}

function syncCmpControlsFromState() {
  $("cmpModeSelect").value = cmp.mode;
  $("cmpSeedInput").value = String(cmp.seed);
  $("cmpATopoSelect").value = cmp.topoA;
  $("cmpBTopoSelect").value = cmp.topoB;
  $("cmpARotSelect").value = String(cmp.rotA);
  $("cmpBRotSelect").value = String(cmp.rotB);
  $("cmpSlotSelect").value = String(cmp.slot);
  $("cmpLayerSelect").value = cmp.layer;
  updateCmpModeVisibility();
}

function updateCmpModeVisibility() {
  const m = cmp.mode;
  const show = (id, on) => { const el = $(id); if (el) el.hidden = !on; };
  // Topologie-Duell: Topologien A/B. Rotation: Rotationen A/B. Kontrafaktik: nichts davon, dafuer Platz.
  show("cmpATopoWrap", m === "topology");
  show("cmpBTopoWrap", m === "topology");
  show("cmpARotWrap", m === "rotation");
  show("cmpBRotWrap", m === "rotation");
  show("cmpSlotWrap", m === "counterfactual");
  $("cmpCfBanner").hidden = m !== "counterfactual";
}

function renderCmpBanner() {
  if (cmp.mode !== "counterfactual") return;
  const t = T().compare;
  const slotName = T().ideologies[LINEAGE_META[cmp.slot].id];
  const vec = cmp.vec || labVec;
  const axes = AXIS_NAMES.map((ax, i) => T().axes[ax].name + " " + fmtNum(vec[i], 2)).join(" · ");
  const box = $("cmpCfText");
  box.innerHTML = "";
  const s1 = document.createElement("span");
  s1.textContent = t.cfBanner.replace("{slot}", String(cmp.slot + 1)).replace("{name}", slotName) + " ";
  const s2 = document.createElement("span");
  s2.className = "cmp-axes";
  s2.textContent = t.axesLabel + ": " + axes;
  box.appendChild(s1);
  box.appendChild(s2);
}

function runCompareSims() {
  if (!presetsData) return;
  if (cmp.mode === "topology") {
    cmp.A = cmpRun(cmp.topoA, cmp.rotA, null);
    cmp.B = cmpRun(cmp.topoB, cmp.rotA, null);
  } else if (cmp.mode === "rotation") {
    cmp.A = cmpRun(cmp.topoA, cmp.rotA, null);
    cmp.B = cmpRun(cmp.topoA, cmp.rotB, null);
  } else {
    cmp.vec = [...labVec];
    const custom = { slot: cmp.slot, vector: cmp.vec };
    cmp.A = cmpRun(cmp.topoA, cmp.rotA, null);
    cmp.B = cmpRun(cmp.topoA, cmp.rotA, custom);
  }
  if (!cmpRendererA) cmpRendererA = new IslandMapRenderer($("cmpCanvasA"));
  if (!cmpRendererB) cmpRendererB = new IslandMapRenderer($("cmpCanvasB"));
  cmpRendererA.setIsland(cmp.A.island);
  cmpRendererB.setIsland(cmp.B.island);
  const n = cmp.A.sim.keyframes.length;
  $("cmpYearScrubber").max = String(n - 1);
  cmp.idx = Math.max(0, Math.min(n - 1, cmp.idx));
  cmp.dirty = false;
}

function renderCompareFrame() {
  if (!cmp.A || !cmp.B || !cmpRendererA || !cmpRendererB) return;
  const t = T();
  const k = cmp.idx;
  const kfA = cmp.A.sim.keyframes[k];
  const kfB = cmp.B.sim.keyframes[k];
  cmpRendererA.render(kfA, { layer: cmp.layer, showCapitals: true });
  cmpRendererB.render(kfB, { layer: cmp.layer, showCapitals: true });
  const mA = cmpMetrics(cmp.A, k);
  const mB = cmpMetrics(cmp.B, k);
  $("cmpTitleA").textContent = cmpScenarioTitle("A");
  $("cmpTitleB").textContent = cmpScenarioTitle("B");
  $("cmpHudYearA").textContent = t.controls.year + " " + kfA.year;
  $("cmpHudYearB").textContent = t.controls.year + " " + kfB.year;
  $("cmpHudEpochA").textContent = t.epochs[mA.maxEpoch] || t.epochs[1];
  $("cmpHudEpochB").textContent = t.epochs[mB.maxEpoch] || t.epochs[1];
  $("cmpYearScrubber").value = String(k);
  $("cmpYearLabel").textContent = t.controls.year + " " + fmtInt(kfA.year);
  $("cmpPlayPauseBtn").textContent = cmp.playing ? t.controls.pause : t.controls.play;
  $("cmpSpeedBtn").textContent = cmp.speed + "\u00d7";

  // Divergenz-Zeitleiste
  const years = cmp.A.sim.keyframes.map((kf) => kf.year);
  drawDivergenceChart($("cmpDiffCanvas"), years, cmp.A.shares, cmp.B.shares, k);
  $("cmpDiffLegend").innerHTML = LINEAGE_META.map((m, L) =>
    '<span><span class="dot" style="background:' + m.color + '"></span>' + cmpLineageName(L, "B") + "</span>").join("");

  // Scoreboard aktueller Zeitpunkt
  const tbody = $("cmpScoreBody");
  tbody.innerHTML = "";
  for (let L = 0; L < 4; L++) {
    const a = mA.rows[L], b = mB.rows[L];
    const d = b.area - a.area;
    const cls = Math.abs(d * 100) < 0.05 ? "" : (d > 0 ? "cmp-delta-pos" : "cmp-delta-neg");
    const nameA = cmpLineageName(L, "A"), nameB = cmpLineageName(L, "B");
    const nm = nameA === nameB ? nameA : nameA + " \u2192 " + nameB;
    const tr = document.createElement("tr");
    tr.innerHTML =
      '<td><span class="dot" style="background:' + LINEAGE_META[L].color + '"></span>' + nm + "</td>" +
      "<td>" + fmtPct(a.area, 1) + "</td>" +
      "<td>" + fmtPct(b.area, 1) + "</td>" +
      '<td class="' + cls + '">' + fmtSigned(d * 100, 1) + "</td>" +
      "<td>" + (a.alive ? fmtNum(a.happy, 2) : "\u2014") + " / " + (b.alive ? fmtNum(b.happy, 2) : "\u2014") + "</td>" +
      "<td>" + (a.alive ? fmtNum(a.gini, 3) : "\u2014") + " / " + (b.alive ? fmtNum(b.gini, 3) : "\u2014") + "</td>";
    tbody.appendChild(tr);
  }

  // Kurzbilanz Jahr 5'000
  const winA = cmp.A.sim.areaWinnerLineage, winB = cmp.B.sim.areaWinnerLineage;
  const ext = (sim) => sim.lineages.filter((l) => !l.survived).length;
  const sch = (sim) => sim.totalSchisms ?? sim.chronicle.filter((e) => e.type === "schism").length;
  const identical = cmp.A.shares.every((row, i) => row.every((v, L) => Math.abs(v - cmp.B.shares[i][L]) < 1e-12));
  const dot = (L) => '<span class="dot" style="background:' + LINEAGE_META[L].color + '"></span>';
  $("cmpSummary").innerHTML =
    '<div class="cmp-summary-title">' + t.compare.finalTitle + (identical ? " · " + t.compare.identical : "") + "</div>" +
    '<div class="kpi"><div class="k">' + t.compare.winnerAB + '</div><div class="v">' + dot(winA) + cmpLineageName(winA, "A") + " / " + dot(winB) + cmpLineageName(winB, "B") + "</div></div>" +
    '<div class="kpi"><div class="k">' + t.compare.schismsAB + '</div><div class="v">' + fmtInt(sch(cmp.A.sim)) + " / " + fmtInt(sch(cmp.B.sim)) + "</div></div>" +
    '<div class="kpi"><div class="k">' + t.compare.extinctionsAB + '</div><div class="v">' + fmtInt(ext(cmp.A.sim)) + " / " + fmtInt(ext(cmp.B.sim)) + "</div></div>";
  renderCmpBanner();
}

function renderCompareTab(force) {
  const active = document.querySelector(".tab-btn.active")?.dataset.tab;
  if (active !== "compare" && !force) return;
  syncCmpControlsFromState();
  // Kontrafaktik: Werkstatt-Achsen koennen sich seit dem letzten Lauf geaendert haben
  if (cmp.mode === "counterfactual" && cmp.vec && cmp.vec.some((v, i) => Math.abs(v - labVec[i]) > 1e-9)) cmp.dirty = true;
  if (cmp.dirty || !cmp.A || !cmp.B) runCompareSims();
  renderCompareFrame();
}

function cmpMarkDirty() {
  cmp.dirty = true;
  cmp.playing = false;
  renderCompareTab(true);
}

// v2.4/v2.5: 7 Achsen aus Tab 11 (Turnier / Pareto) bzw. Tab 12 (Hebel & Resilienz) in die Werkstatt laden
function loadVectorIntoLab(vec) {
  if (!Array.isArray(vec) || vec.length !== 7) return;
  for (let i = 0; i < 7; i++) labVec[i] = Math.max(0, Math.min(1, Number(vec[i]) || 0));
  const base = $("labBaseSelect");
  if (base) base.value = "neutral";
  buildLabSliders();
  AXIS_NAMES.forEach((ax, i) => {
    const inp = $("sl_" + ax);
    if (inp) inp.value = String(labVec[i]);
    const v = $("slv_" + ax);
    if (v) v.textContent = fmtNum(labVec[i], 2);
  });
  switchTab("lab");
}

// v2.5: aktiven Tab in der (desktop horizontal scrollbaren) Tableiste sichtbar halten
function revealActiveTab(btn) {
  const bar = btn && btn.closest(".tabbar");
  if (!bar || bar.scrollWidth <= bar.clientWidth) return;
  const br = bar.getBoundingClientRect(), r = btn.getBoundingClientRect();
  if (r.left < br.left) bar.scrollLeft -= br.left - r.left + 4;
  else if (r.right > br.right) bar.scrollLeft += r.right - br.right + 4;
}

function switchTab(tab) {
  const btn = document.querySelector('.tab-btn[data-tab="' + tab + '"]');
  if (!btn) return;
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
  btn.classList.add("active");
  $("tab-" + tab).classList.add("active");
  // v2.5: aktiven Tab in der (desktop horizontal scrollbaren) Tableiste sichtbar halten, z. B. bei Permalink #tab=resilience
  revealActiveTab(btn);
  if (tab !== "compare") cmp.playing = false;
  if (tab === "live") renderLiveFrame();
  else if (tab === "compare") renderCompareTab(true);
  else renderActiveSciTab();
  if (tab !== "counterfactual" && counterfactual) counterfactual.stopPlayback();
  if (tab !== "evolution" && evolution) evolution.stopPlayback();
  if (tab === "sculptor" && sculptor) sculptor.onShow();
  if (tab === "counterfactual" && counterfactual) counterfactual.onShow();
  if (tab === "evolution" && evolution) evolution.onShow();
  if (tab === "phases" && phases) phases.onShow();
  if (tab === "pareto" && pareto) pareto.onShow();
  if (tab === "resilience" && resilience) resilience.onShow();
  if (tab === "invasion" && invasion) invasion.onShow();
  if (tab === "ews" && ews) ews.onShow();
  if (tab === "topology" && topology) topology.onShow();
  if (tab === "cycles" && cycles) cycles.onShow();
}

function bindCompareEvents() {
  $("cmpModeSelect").addEventListener("change", (e) => {
    cmp.mode = PERMALINK_CMODES.includes(e.target.value) ? e.target.value : "topology";
    if (cmp.mode === "counterfactual") cmp.slot = parseInt($("labSlotSelect").value, 10) || 0;
    cmpMarkDirty();
  });
  $("cmpSeedInput").addEventListener("change", (e) => {
    cmp.seed = Math.max(1, Math.min(999999, parseInt(e.target.value, 10) || 2026));
    cmpMarkDirty();
  });
  $("cmpNewSeedBtn").addEventListener("click", () => {
    cmp.seed = 1 + Math.floor(Math.random() * 99999);
    cmpMarkDirty();
  });
  $("cmpATopoSelect").addEventListener("change", (e) => { cmp.topoA = e.target.value; cmpMarkDirty(); });
  $("cmpBTopoSelect").addEventListener("change", (e) => { cmp.topoB = e.target.value; cmpMarkDirty(); });
  $("cmpARotSelect").addEventListener("change", (e) => { cmp.rotA = parseInt(e.target.value, 10) || 0; cmpMarkDirty(); });
  $("cmpBRotSelect").addEventListener("change", (e) => { cmp.rotB = parseInt(e.target.value, 10) || 0; cmpMarkDirty(); });
  $("cmpSlotSelect").addEventListener("change", (e) => {
    cmp.slot = parseInt(e.target.value, 10) || 0;
    $("labSlotSelect").value = String(cmp.slot);
    cmpMarkDirty();
  });
  $("labSlotSelect").addEventListener("change", (e) => {
    cmp.slot = parseInt(e.target.value, 10) || 0;
    if (cmp.mode === "counterfactual") cmp.dirty = true;
  });
  $("cmpLayerSelect").addEventListener("change", (e) => { cmp.layer = e.target.value; renderCompareFrame(); });

  $("cmpPlayPauseBtn").addEventListener("click", () => {
    if (!cmp.A) return;
    const n = cmp.A.sim.keyframes.length;
    if (!cmp.playing && cmp.idx >= n - 1) cmp.idx = 0;
    cmp.playing = !cmp.playing;
    cmp.acc = 0;
    renderCompareFrame();
  });
  $("cmpSpeedBtn").addEventListener("click", () => {
    const speeds = [1, 2, 4];
    cmp.speed = speeds[(speeds.indexOf(cmp.speed) + 1) % speeds.length];
    renderCompareFrame();
  });
  $("cmpResetBtn").addEventListener("click", () => {
    cmp.playing = false;
    cmp.idx = 0;
    renderCompareFrame();
  });
  $("cmpYearScrubber").addEventListener("input", (e) => {
    if (!cmp.A) return;
    cmp.idx = Math.max(0, Math.min(cmp.A.sim.keyframes.length - 1, parseInt(e.target.value, 10) || 0));
    renderCompareFrame();
  });
  $("cmpToLabBtn").addEventListener("click", () => {
    cmp.playing = false;
    switchTab("lab");
  });

  const dc = $("cmpDiffCanvas");
  const scrubTo = (clientX) => {
    if (!cmp.A) return;
    cmp.idx = divergenceIndexAt(dc, clientX, cmp.A.sim.keyframes.length);
    renderCompareFrame();
  };
  dc.addEventListener("pointerdown", (e) => {
    cmpScrubbing = true;
    cmp.playing = false;
    try { dc.setPointerCapture(e.pointerId); } catch (_e) { /* optional */ }
    scrubTo(e.clientX);
    e.preventDefault();
  });
  dc.addEventListener("pointermove", (e) => { if (cmpScrubbing) scrubTo(e.clientX); });
  const endScrub = () => { cmpScrubbing = false; };
  dc.addEventListener("pointerup", endScrub);
  dc.addEventListener("pointercancel", endScrub);
}

function tickCompare(ts) {
  if (!cmp.playing || !cmp.A) { cmp.lastTs = 0; return; }
  if (document.querySelector(".tab-btn.active")?.dataset.tab !== "compare") { cmp.playing = false; cmp.lastTs = 0; return; }
  if (!cmp.lastTs) cmp.lastTs = ts;
  const dt = Math.min(120, ts - cmp.lastTs);
  cmp.lastTs = ts;
  cmp.acc += dt * cmp.speed;
  const stepMs = 140;
  const n = cmp.A.sim.keyframes.length;
  let changed = false;
  while (cmp.acc >= stepMs) {
    cmp.acc -= stepMs;
    if (cmp.idx < n - 1) { cmp.idx++; changed = true; } else { cmp.playing = false; changed = true; break; }
  }
  if (changed) renderCompareFrame();
}

// ---------------------------------------------------------------------------
// v1.1 Teilbare URL-Permalinks
// ---------------------------------------------------------------------------
function currentPermalinkState() {
  const tab = document.querySelector(".tab-btn.active")?.dataset.tab || "live";
  const st = {
    tab,
    topo: $("topoSelect").value,
    seed: Math.max(1, parseInt($("seedInput").value, 10) || 2026),
    rot: parseInt($("rotSelect").value, 10) || 0,
    layer: $("layerSelect").value,
  };
  if (tab === "compare") {
    st.cmode = cmp.mode;
    st.topoA = cmp.topoA;
    st.topoB = cmp.topoB;
    st.rotA = cmp.rotA;
    st.rotB = cmp.rotB;
    st.cseed = cmp.seed;
  }
  // Werkstatt-Achsen: bei aktiver Eigenideologie, im Kontrafaktik-Vergleich oder bei abweichenden Achsen
  const cf = tab === "compare" && cmp.mode === "counterfactual";
  const labChanged = labVec.some((v) => Math.abs(v - 0.5) > 1e-9);
  if (customOverride || labChanged || cf || tab === "lab") {
    if (customOverride && !cf) {
      st.ax = [...customOverride.vector];
      st.slot = customOverride.slot;
    } else {
      st.ax = [...labVec];
      st.slot = cf ? cmp.slot : (parseInt($("labSlotSelect").value, 10) || 0);
    }
    st.custom = !!customOverride;
  }
  // v2.6 Tab 13: PIP-Achse, Tempo und Audit-Ziel mitschicken
  if (tab === "invasion" && invasion && invasion._state) {
    st.ivaxis = invasion._state.pipAxis;
    st.ivmode = invasion._state.preset;
    st.ivtarget = invasion._state.auditTarget;
  }
  // v2.7 Tab 14: Topologie, Seed, Umfang und Ueberlagerung des EWS-Tabs mitschicken
  if (tab === "ews" && ews && ews._state) {
    st.topo = ews._state.topo;
    st.seed = ews._state.seed;
    st.ewsmode = ews._state.mode;
    st.ewsoverlay = ews._state.overlay;
  }
  // v2.8 Tab 15: Topologie, Seed, Umfang und Kartenebene des Netzwerk-Tabs mitschicken
  if (tab === "topology" && topology && topology._state) {
    st.topo = topology._state.topo;
    st.seed = topology._state.seed;
    st.topomode = topology._state.mode;
    st.topolayer = topology._state.layer;
  }
  // v2.9 Tab 16: Topologie, Seed, Umfang, Reihe, Paar und Trendbereinigung des Zyklen-Tabs mitschicken
  if (tab === "cycles" && cycles && cycles._state) {
    st.seed = cycles._state.seed;
    st.cyctopo = cycles._state.topo;
    st.cycmode = cycles._state.mode;
    st.cycseries = cycles._state.series;
    st.cycpair = cycles._state.pair;
    st.cycdet = cycles._state.detrend ? 1 : 0;
  }
  // v1.2: eigene Insel mitschicken, wenn sie in der Live-Sim aktiv ist oder die Formerei offen ist
  if (customLive && (st.topo === "custom" || tab === "sculptor")) st.ci = customLive.encoded;
  else if (tab === "sculptor" && sculptor) st.ci = sculptor.getEncoded();
  if (st.topo === "custom" && !st.ci) st.topo = "continent";
  return st;
}

function currentPermalinkHash() {
  return encodePermalink(currentPermalinkState());
}

function readLocationPermalink() {
  const h = window.location.hash || "";
  if (h.length > 1 && h.includes("=")) return decodePermalink(h);
  const q = window.location.search || "";
  if (q.length > 1) return decodePermalink(q);
  return {};
}

function applyPermalink(p) {
  if (!p || !Object.keys(p).length) return;
  // v1.2 eigene Insel aus ci=...
  let ciLoaded = false;
  if (p.ci && sculptor) {
    const spec = decodeCustomIsland(p.ci);
    if (spec && sculptor.loadEncoded(p.ci)) {
      ciLoaded = true;
      const wantLive = p.tab === "live" || p.topo === "custom";
      if (wantLive) {
        customLive = { spec, encoded: p.ci, island: buildCustomIsland(spec, 2026) };
        ensureCustomTopoOption(true);
      }
    } else {
      customLive = null;
      ensureCustomTopoOption(false);
      sculptor.warnCorrupt();
    }
  } else if (p.ciInvalid && sculptor) {
    customLive = null;
    ensureCustomTopoOption(false);
    sculptor.warnCorrupt();
  }
  if (p.topo === "custom") {
    if (customLive) { ensureCustomTopoOption(true); $("topoSelect").value = "custom"; }
  } else if (p.topo) {
    $("topoSelect").value = p.topo;
  } else if (ciLoaded && p.tab === "live" && customLive) {
    $("topoSelect").value = "custom";
  }
  if ($("topoSelect").value === "custom" && !customLive) $("topoSelect").value = "continent";
  if (p.seed !== undefined) $("seedInput").value = String(p.seed);
  if (p.rot !== undefined) $("rotSelect").value = String(p.rot);
  if (p.layer) $("layerSelect").value = p.layer;
  if (p.ax) for (let i = 0; i < 7; i++) labVec[i] = p.ax[i];
  if (p.slot !== undefined) {
    $("labSlotSelect").value = String(p.slot);
    cmp.slot = p.slot;
  }
  if (p.ax && p.custom) customOverride = { slot: p.slot ?? 0, vector: [...p.ax] };

  cmp.mode = p.cmode || "topology";
  cmp.seed = p.cseed !== undefined ? p.cseed : (p.seed !== undefined ? p.seed : 2026);
  cmp.topoA = p.topoA || p.topo || "continent";
  cmp.topoB = p.topoB || "twin_islands";
  cmp.rotA = p.rotA !== undefined ? p.rotA : (p.rot !== undefined ? p.rot : 0);
  cmp.rotB = p.rotB !== undefined ? p.rotB : 2;
  cmp.layer = p.layer || "ideology";
  cmp.dirty = true;
  // v2.6 Tab 13: ivaxis / ivmode / ivtarget vor dem Tab-Wechsel uebernehmen
  if (invasion && invasion.applyPermalink && (p.ivaxis || p.ivmode || p.ivtarget)) invasion.applyPermalink(p);
  // v2.7 Tab 14: ews initialisieren, damit Topo/Seed aus dem Permalink uebernommen werden
  if (ews && ews.applyPermalink && p.tab === "ews") ews.applyPermalink(p);
  // v2.8 Tab 15: topology initialisieren, damit Topo/Seed/Umfang/Ebene aus dem Permalink uebernommen werden
  if (topology && topology.applyPermalink && p.tab === "topology") topology.applyPermalink(p);
  // v2.9 Tab 16: cycles initialisieren, damit Topologie/Seed/Umfang/Reihe/Paar/Trend aus dem Permalink uebernommen werden
  if (cycles && cycles.applyPermalink && p.tab === "cycles") cycles.applyPermalink(p);
  switchTab(p.tab || "live");
}

async function copyTextToClipboard(text) {
  let ok = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch (_e) { ok = false; }
  if (!ok) ok = fallbackCopy(text);
  return ok;
}

let shareResetTimer = 0;
function setShareLabel(key) {
  const t = T().share;
  $("shareLinkLabel").textContent = t[key];
  $("shareLinkBtn").classList.toggle("copied", key === "copied");
}

function fallbackCopy(text) {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch (_e) { return false; }
}

async function onShareLink() {
  const hash = currentPermalinkHash();
  try {
    history.replaceState(null, "", window.location.pathname + window.location.search + hash);
  } catch (_e) {
    try { window.location.hash = hash; } catch (_e2) { /* ignore */ }
  }
  const url = window.location.href;
  let ok = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(url);
      ok = true;
    }
  } catch (_e) { ok = false; }
  if (!ok) ok = fallbackCopy(url);
  setShareLabel(ok ? "copied" : "failed");
  clearTimeout(shareResetTimer);
  shareResetTimer = setTimeout(() => setShareLabel("copy"), 1800);
}

// Wire events
function bindEvents() {
  const audioBtn = $("audioToggle");
  if (audioBtn) audioBtn.addEventListener("click", () => { onAudioToggle(); });
  updateAudioToggleUi();

  $("langDe").addEventListener("click", () => { lang = "de"; setStoredLang("de"); applyI18n(); });
  $("langEn").addEventListener("click", () => { lang = "en"; setStoredLang("en"); applyI18n(); });

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  bindCompareEvents();
  const shareBtnEl = $("shareLinkBtn");
  if (shareBtnEl) shareBtnEl.addEventListener("click", () => { onShareLink(); });
  window.addEventListener("hashchange", () => {
    const p = readLocationPermalink();
    if (!Object.keys(p).length) return;
    applyPermalink(p);
    buildLabSliders();
    runLiveSim();
    applyI18n();
  });

  $("topoSelect").addEventListener("change", runLiveSim);
  const editBtn = $("customIslandEditBtn");
  if (editBtn) editBtn.addEventListener("click", () => switchTab("sculptor"));
  $("seedInput").addEventListener("change", runLiveSim);
  $("rotSelect").addEventListener("change", runLiveSim);
  $("layerSelect").addEventListener("change", renderLiveFrame);
  $("newSeedBtn").addEventListener("click", () => {
    $("seedInput").value = String(1 + Math.floor(Math.random() * 99999));
    runLiveSim();
  });

  $("playPauseBtn").addEventListener("click", () => {
    if (!currentSim) return;
    if (!playing && currentKfIdx >= currentSim.keyframes.length - 1) currentKfIdx = 0;
    playing = !playing;
    $("playPauseBtn").textContent = playing ? T().controls.pause : T().controls.play;
    resetAudioCursor();
    renderLiveFrame();
  });

  $("speedBtn").addEventListener("click", () => {
    const speeds = [1, 2, 4, 8];
    speed = speeds[(speeds.indexOf(speed) + 1) % speeds.length];
    $("speedBtn").textContent = speed + "x";
  });

  $("resetBtn").addEventListener("click", () => {
    if (!currentSim) return;
    playing = false;
    currentKfIdx = 0;
    $("playPauseBtn").textContent = T().controls.play;
    resetAudioCursor();
    renderLiveFrame();
  });

  $("yearScrubber").addEventListener("input", (e) => {
    if (!currentSim) return;
    currentKfIdx = Math.max(0, Math.min(currentSim.keyframes.length - 1, parseInt(e.target.value, 10) || 0));
    resetAudioCursor();
    renderLiveFrame();
  });

  const canvas = $("islandCanvas");
  canvas.addEventListener("mousemove", (e) => {
    const p = mapRenderer.provinceAtCanvasPoint(e.clientX, e.clientY);
    if (p !== hoverProv) {
      hoverProv = p;
      renderLiveFrame();
    }
  });
  canvas.addEventListener("mouseleave", () => {
    if (hoverProv !== -1) {
      hoverProv = -1;
      renderLiveFrame();
    }
  });
  canvas.addEventListener("click", (e) => {
    const p = mapRenderer.provinceAtCanvasPoint(e.clientX, e.clientY);
    if (p >= 0) {
      selectedProv = p;
      renderLiveFrame();
    }
  });

  // v2.0 Flow overlay toggles
  for (const [btnId, key] of [["ovTradeBtn", "trade"], ["ovMigBtn", "migration"], ["ovDipBtn", "diplomacy"]]) {
    const b = $(btnId);
    if (!b) continue;
    b.addEventListener("click", () => {
      flowOverlays[key] = !flowOverlays[key];
      b.classList.toggle("active", flowOverlays[key]);
      b.setAttribute("aria-pressed", flowOverlays[key] ? "true" : "false");
      renderLiveFrame();
    });
  }

  // v2.0 Flow timeline chart click/drag scrubbing
  const fc = $("flowsTimelineCanvas");
  if (fc) {
    const scrubFlow = (clientX) => {
      if (!currentSim) return;
      currentKfIdx = flowsIndexAt(fc, clientX, currentSim.keyframes.length);
      renderLiveFrame();
      resetAudioCursor();
      syncAudioState();
    };
    fc.addEventListener("pointerdown", (e) => {
      flowsScrubbing = true;
      playing = false;
      $("playPauseBtn").textContent = T().controls.play;
      try { fc.setPointerCapture(e.pointerId); } catch (_e) { /* optional */ }
      scrubFlow(e.clientX);
      e.preventDefault();
    });
    fc.addEventListener("pointermove", (e) => { if (flowsScrubbing) scrubFlow(e.clientX); });
    const endFlowScrub = () => { flowsScrubbing = false; };
    fc.addEventListener("pointerup", endFlowScrub);
    fc.addEventListener("pointercancel", endFlowScrub);
  }

  $("labBaseSelect").addEventListener("change", (e) => {
    const val = e.target.value;
    if (val === "neutral") {
      for (let i = 0; i < AXIS_NAMES.length; i++) labVec[i] = 0.5;
    } else if (presetsData) {
      const preset = presetsData.presets.find((p) => p.id === val);
      if (preset) {
        AXIS_NAMES.forEach((ax, i) => {
          labVec[i] = Array.isArray(preset.vector) ? preset.vector[i] : preset.vector[ax];
        });
      }
    }
    buildLabSliders();
  });

  $("labRunLiveBtn").addEventListener("click", () => {
    const slot = parseInt($("labSlotSelect").value, 10) || 0;
    customOverride = { slot, vector: [...labVec] };
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    const liveBtn = document.querySelector('.tab-btn[data-tab="live"]');
    if (liveBtn) liveBtn.classList.add("active");
    $("tab-live").classList.add("active");
    runLiveSim();
    currentKfIdx = 0;
    playing = true;
    $("playPauseBtn").textContent = T().controls.pause;
    resetAudioCursor();
    renderLiveFrame();
  });

  $("labRunEnsBtn").addEventListener("click", runLabEnsemble);

  $("atlasTopoSelect").addEventListener("change", renderAtlasTab);
  $("sensMetricSelect").addEventListener("change", renderSensitivityTab);
  $("oatAxisSelect").addEventListener("change", renderSensitivityTab);
  $("interPairSelect").addEventListener("change", renderSensitivityTab);
  $("odeVariantSelect").addEventListener("change", renderReplicatorTab);

  window.addEventListener("resize", () => {
    const active = document.querySelector(".tab-btn.active")?.dataset.tab;
    if (active === "live") renderLiveFrame();
    else if (active === "compare") renderCompareFrame();
    else if (active === "counterfactual" && counterfactual) counterfactual.onResize();
    else if (active === "evolution" && evolution) evolution.onResize();
    else if (active === "phases" && phases) phases.onResize();
    else if (active === "pareto" && pareto) pareto.onResize();
    else if (active === "resilience" && resilience) resilience.onResize();
    else if (active === "invasion" && invasion) invasion.onResize();
    else if (active === "ews" && ews) ews.onResize();
    else if (active === "topology" && topology) topology.onResize();
    else if (active === "cycles" && cycles) cycles.onResize();
    else renderActiveSciTab();
  });
}

async function init() {
  const [pRes, aRes, sRes, rRes] = await Promise.all([
    fetch("./PRESETS.json"),
    fetch("./data/atlas_summary.json"),
    fetch("./data/sensitivity_report.json"),
    fetch("./data/replicator_comparison.json"),
  ]);
  [presetsData, atlasData, sensData, repData] = await Promise.all([
    pRes.json(),
    aRes.json(),
    sRes.json(),
    rRes.json(),
  ]);

  sculptor = createSculptor({
    T,
    fmtNum,
    fmtPct,
    fmtInt,
    lineageName: (i) => (LINEAGE_META[i] ? T().ideologies[LINEAGE_META[i].id] : "?"),
    getPresets: () => presetsData,
    switchTab,
    onLoadLive: (spec, encoded) => setCustomLiveIsland(spec, encoded),
    copyText: copyTextToClipboard,
  });
  sculptor.init();
  sculptor.setReady();

  counterfactual = createCounterfactual({
    T,
    getLang: () => lang,
    fmtNum,
    fmtPct,
    fmtSigned,
    fmtInt,
    lineageName: (i) => (LINEAGE_META[i] ? T().ideologies[LINEAGE_META[i].id] : "?"),
    getPresets: () => presetsData,
    getIslandByTopo: (topo) => getIsland(topo === "custom" && !customLive ? "continent" : topo),
    hasCustomIsland: () => !!customLive,
  });
  counterfactual.init();

  evolution = createEvolution({
    T,
    getLang: () => lang,
    fmtNum,
    fmtPct,
    fmtSigned,
    fmtInt,
    lineageName: (i) => (LINEAGE_META[i] ? T().ideologies[LINEAGE_META[i].id] : "?"),
    getPresets: () => presetsData,
    getIslandByTopo: (topo) => getIsland(topo === "custom" && !customLive ? "continent" : topo),
    hasCustomIsland: () => !!customLive,
    getAppTopo: () => $("topoSelect").value,
    getAppSeed: () => Math.max(1, parseInt($("seedInput").value, 10) || 2026),
  });
  evolution.init();

  phases = createPhases({
    T,
    getLang: () => lang,
    fmtNum,
    fmtPct,
    fmtSigned,
    fmtInt,
    lineageName: (i) => (LINEAGE_META[i] ? T().ideologies[LINEAGE_META[i].id] : "?"),
    getPresets: () => presetsData,
    getIslandByTopo: (topo) => getIsland(topo === "custom" && !customLive ? "continent" : topo),
    hasCustomIsland: () => !!customLive,
    getAppTopo: () => $("topoSelect").value,
    getAppSeed: () => Math.max(1, parseInt($("seedInput").value, 10) || 2026),
  });
  phases.init();

  pareto = createPareto({
    T,
    fmtNum,
    fmtPct,
    fmtInt,
    lineageName: (i) => (LINEAGE_META[i] ? T().ideologies[LINEAGE_META[i].id] : "?"),
    getPresets: () => presetsData,
    getIslandByTopo: (topo) => getIsland(topo === "custom" && !customLive ? "continent" : topo),
    getAppTopo: () => $("topoSelect").value,
    getAppSeed: () => Math.max(1, parseInt($("seedInput").value, 10) || 2026),
    loadInLab: loadVectorIntoLab,
  });
  pareto.init();

  resilience = createResilience({
    T,
    fmtNum,
    fmtPct,
    fmtInt,
    fmtSigned,
    lineageName: (i) => (LINEAGE_META[i] ? T().ideologies[LINEAGE_META[i].id] : "?"),
    getPresets: () => presetsData,
    getIslandByTopo: (topo) => getIsland(topo === "custom" && !customLive ? "continent" : topo),
    getAppTopo: () => $("topoSelect").value,
    getAppSeed: () => Math.max(1, parseInt($("seedInput").value, 10) || 2026),
    getLabVec: () => labVec.slice(),
    loadInLab: loadVectorIntoLab,
  });
  resilience.init();

  invasion = createInvasion({
    T,
    fmtNum,
    fmtPct,
    fmtInt,
    fmtSigned,
    lineageName: (i) => (LINEAGE_META[i] ? T().ideologies[LINEAGE_META[i].id] : "?"),
    getPresets: () => presetsData,
    getIslandByTopo: (topo) => getIsland(topo === "custom" && !customLive ? "continent" : topo),
    getAppTopo: () => $("topoSelect").value,
    getAppSeed: () => Math.max(1, parseInt($("seedInput").value, 10) || 2026),
    getLabVec: () => labVec.slice(),
    loadInLab: loadVectorIntoLab,
  });
  invasion.init();

  ews = createEws({
    T,
    fmtNum,
    fmtPct,
    fmtInt,
    fmtSigned,
    lineageName: (i) => (LINEAGE_META[i] ? T().ideologies[LINEAGE_META[i].id] : "?"),
    getPresets: () => presetsData,
  });
  ews.init();

  topology = createTopology({
    T,
    fmtNum,
    fmtPct,
    fmtInt,
    fmtSigned,
    lineageName: (i) => (LINEAGE_META[i] ? T().ideologies[LINEAGE_META[i].id] : "?"),
    getPresets: () => presetsData,
  });
  topology.init();

  cycles = createCycles({
    T,
    fmtNum,
    fmtPct,
    fmtInt,
    fmtSigned,
    getPresets: () => presetsData,
  });
  cycles.init();

  bindEvents();
  const permalink = readLocationPermalink();
  applyPermalink(permalink);
  applyI18n();
  revealActiveTab(document.querySelector(".tab-btn.active"));
  runLiveSim();
  if ((permalink.tab || "live") === "compare") renderCompareTab(true);
  if ((permalink.tab || "live") === "counterfactual" && counterfactual) counterfactual.onShow();
  if ((permalink.tab || "live") === "evolution" && evolution) evolution.onShow();
  if ((permalink.tab || "live") === "phases" && phases) phases.onShow();
  if ((permalink.tab || "live") === "pareto" && pareto) pareto.onShow();
  if ((permalink.tab || "live") === "resilience" && resilience) resilience.onShow();
  if ((permalink.tab || "live") === "invasion" && invasion) invasion.onShow();
  if ((permalink.tab || "live") === "ews" && ews) ews.onShow();
  if ((permalink.tab || "live") === "topology" && topology) topology.onShow();
  if ((permalink.tab || "live") === "cycles" && cycles) cycles.onShow();
  requestAnimationFrame(tickLoop);
}

init().catch((err) => {
  console.error("Inselkronik init failed:", err);
});

