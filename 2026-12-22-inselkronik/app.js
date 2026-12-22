// Inselkronik — Interactive Phase 4 Application
import { generateIsland } from "./sim/island_gen.mjs";
import { runSimulation, AXIS_NAMES } from "./sim/insel_core.mjs";
import { STRINGS, LINEAGE_META, getInitialLang, setStoredLang, setNumberLang, fmtNum, fmtPct, fmtPctPoints, fmtSigned, fmtInt } from "./i18n.js";
import { IslandMapRenderer } from "./map_renderer.js";
import {
  drawTimelineChart,
  drawAtlasWinBars,
  drawMultiLineSeries,
  drawMorrisScatter,
  drawOatCurve,
  drawHeatmap4x4,
} from "./charts.js";
import { InselAudio } from "./audio.js";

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

  // Play/Pause button
  $("playPauseBtn").textContent = playing ? t.controls.pause : t.controls.play;
  updateAudioToggleUi();

  buildLabSliders();
  renderLiveFrame();
  renderChronicle();
  renderActiveSciTab();
}

function getIsland(topology) {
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

  currentIsland = getIsland(topology);
  mapRenderer.setIsland(currentIsland);

  const factions = buildFactions(currentIsland, rotation);
  currentSim = runSimulation(currentIsland, {
    seed,
    recordKeyframes: true,
    factions,
  });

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

  mapRenderer.render(kf, {
    layer: $("layerSelect").value,
    selectedProv,
    hoverProv,
    showCapitals: true,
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
  renderInspector(kf);
  highlightChronicleYear(kf.year);
  syncAudioState(m);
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
      <input id="sl_${ax}" type="range" min="0" max="1" step="0.05" value="${labVec[i].toFixed(2)}" />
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
  if (active === "atlas") renderAtlasTab();
  else if (active === "sensitivity") renderSensitivityTab();
  else if (active === "replicator") renderReplicatorTab();
}

// Wire events
function bindEvents() {
  const audioBtn = $("audioToggle");
  if (audioBtn) audioBtn.addEventListener("click", () => { onAudioToggle(); });
  updateAudioToggleUi();

  $("langDe").addEventListener("click", () => { lang = "de"; setStoredLang("de"); applyI18n(); });
  $("langEn").addEventListener("click", () => { lang = "en"; setStoredLang("en"); applyI18n(); });

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      $("tab-" + btn.dataset.tab).classList.add("active");
      if (btn.dataset.tab === "live") renderLiveFrame();
      else renderActiveSciTab();
    });
  });

  $("topoSelect").addEventListener("change", runLiveSim);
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

  bindEvents();
  applyI18n();
  runLiveSim();
  requestAnimationFrame(tickLoop);
}

init().catch((err) => {
  console.error("Inselkronik init failed:", err);
});
