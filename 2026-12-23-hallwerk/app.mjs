/**
 * Hallwerk — 2D-FDTD Room Acoustics Browser Lab (Phase 3b)
 * Pure ESM, Web Worker FDTD, Klangwerk Convolution Audio (Default Muted), EN & de-CH.
 */

import { MAT_AIR, MAT_RIGID, MAT_ABS, MAT_PML, alphaToZeta } from "./sim/fdtd_core.mjs";
import { MANDATORY_PRESETS, PRESETS_BY_ID } from "./sim/presets.mjs";
import { METAMATERIAL_PRESETS } from "./sim/presets_meta.mjs";
import { FdtdWorkerClient } from "./fdtd_client.mjs";
import { DRY_SOURCES, createHallwerkAudioEngine } from "./audio.mjs";
import { STRINGS, detectLang, saveLang, fmtNum } from "./i18n.mjs";
import { loadModeAtlas, drawModeMap } from "./mode_atlas.mjs";
import { createUndoStack, createAbSnapshot, computeMetricDeltas, formatDelta } from "./ab_compare.mjs";
import { loadInverseDesign, buildInverseLabGrid, drawInverseGeometry, drawOptimizationTrace, fmtVal, fmtSigned } from "./inverse_design.mjs";
import { parsePermalinkHash, buildPermalinkHash, buildRirWavExport, buildIso3382Report, buildExportFilename } from "./export_permalink.mjs";
import { LAYER_META, sampleFieldCell, renderFieldMapCanvas, renderFieldColorbar, renderPolarDirectivityCanvas } from "./field_view.mjs";
import { renderTrWavefield, renderTrTrace } from "./time_reversal_view.mjs";

const C_SOUND = 343.0;

// ---- State ----
let lang = detectLang();
let currentPresetId = "concert_shoebox";
let currentGrid = null;
let currentSource = { x: 20, y: 20 };
let currentReceiver = { x: 80, y: 50 };
let currentListeners = [];
let currentMeta = {};
let currentPmlWidth = 0;
let currentF0 = 300.0;
let currentCustomScene = null;
let viewMode = "wave"; // "wave" | "energy" | "rays"
let editTool = "move"; // "move" | "stone" | "wood" | "velvet" | "pillar" | "air"
let brushRadius = 2;

let liveRunning = false;
let liveStepping = false;
let liveStepCount = 0;
let lastPressure = null;
let lastEnergy = null;
let lastEnergyMax = 0;
let lastRirResult = null;
let activeRirJob = null;
let modeAtlas = null;
let selectedModeIdx = 0;
let inverseData = null;
let selectedInverseProblem = "seat_uniformity";
let refSnapshotA = null;
// K2: structured status state so applyLanguage() can re-render the status line in the new language
let statusState = { kind: "key", key: "statusReady" };
let activeAudioSlot = "B";
let activeTab = "metrics";
// Phase 5b: Tab 6 — Spatial Field Map & Phased-Array Beamforming
let fieldSourceMode = "single"; // "single" | "array"
let fieldLayer = "spl"; // "spl" | "c80" | "d50"
let fieldArrElements = 7;
let fieldArrAxis = 0;
let fieldArrWindow = "uniform"; // "uniform" | "hann"
let fieldSteerDeg = 0;
let fieldResult = null;
let fieldStale = false;
let fieldBusy = false;
let fieldHoverCell = null;
// Phase 6b: Tab 7 — Acoustic Time-Reversal Mirror (TRM)
let trSceneId = "obstructed_chamber";
let trMode = "full"; // "full" | "one_bit" | "compare_das"
let trMirrorCount = 16;
let trDualFocus = false;
let trResult = null;
let trBusy = false;
let trFrameIdx = 0;
let trPlaying = false;
let trPlayTimer = null;
let trShowBaseline = false;
let copyLinkFeedback = false;
let copyLinkTimer = null;
const undoStack = createUndoStack(20);

// Phase 4b: metamaterial presets + their reference baselines (sim/presets_meta.mjs)
const META_BY_ID = Object.fromEntries(METAMATERIAL_PRESETS.map((p) => [p.id, p]));
const ALL_PRESETS_BY_ID = { ...PRESETS_BY_ID, ...META_BY_ID };
const META_DUR_VALUE = { qrd_diffuser: "0.09", helmholtz_chamber: "0.30", phononic_crystal: "0.22" };
let metaCompareBusy = false;
let lastRirKey = null; // identifies which scene/listener/duration the current B result belongs to

const workerClient = new FdtdWorkerClient(new URL("./fdtd_worker.mjs", import.meta.url));
const audioEngine = createHallwerkAudioEngine({ wetMix: 0.75, volume: 0.8 });

let offCanvas = document.createElement("canvas");
let offCtx = offCanvas.getContext("2d");

// ---- DOM refs ----
const $ = (id) => document.getElementById(id);
const simCanvas = $("simCanvas");
const simCtx = simCanvas.getContext("2d");
const presetSelect = $("presetSelect");
const listenerSelect = $("listenerSelect");
const durSelect = $("durSelect");
const presetSub = $("presetSub");
const gridMeta = $("gridMeta");
const btnPulse = $("btnPulse");
const btnReset = $("btnReset");
const btnUndo = $("btnUndo");
const btnSaveRefA = $("btnSaveRefA");
const metaCompareRow = $("metaCompareRow");
const btnMetaRefCompare = $("btnMetaRefCompare");
const abRefBadge = $("abRefBadge");
const btnClearRefA = $("btnClearRefA");
const btnCopyLink = $("btnCopyLink");
const btnExportWav = $("btnExportWav");
const btnExportJson = $("btnExportJson");
const abAudioRow = $("abAudioRow");
const btnAudioSlotA = $("btnAudioSlotA");
const btnAudioSlotB = $("btnAudioSlotB");
const btnComputeRir = $("btnComputeRir");
const btnCancel = $("btnCancel");
const progressWrap = $("progressWrap");
const progressFill = $("progressFill");
const statusLine = $("statusLine");
const metricsGrid = $("metricsGrid");
const schroederCanvas = $("schroederCanvas");
const rirCanvas = $("rirCanvas");
const fftCanvas = $("fftCanvas");
const rayRefList = $("rayRefList");
const btnAudioMute = $("btnAudioMute");
const btnAudioStop = $("btnAudioStop");
const audioIrStatus = $("audioIrStatus");
const wetSlider = $("wetSlider");
const wetVal = $("wetVal");
const volSlider = $("volSlider");
const volVal = $("volVal");
const audioSourcesEl = $("audioSources");
const modeCanvas = $("modeCanvas");
const modeInfoBar = $("modeInfoBar");
const modeChipsEl = $("modeChips");
const atlasSabineBox = $("atlasSabineBox");
const atlasListenersTable = $("atlasListenersTable");
const inverseGeoCanvas = $("inverseGeoCanvas");
const inverseTraceCanvas = $("inverseTraceCanvas");
const inverseKpis = $("inverseKpis");
const inverseProof = $("inverseProof");
const inverseTableTitle = $("inverseTableTitle");
const inverseTable = $("inverseTable");
const btnInvLoadBase = $("btnInvLoadBase");
const btnInvLoadOpt = $("btnInvLoadOpt");
const invProblemToggle = $("invProblemToggle");

function t(key) {
  return STRINGS[lang][key] ?? STRINGS.de[key] ?? key;
}

// ---- Language & UI text ----
function applyLanguage() {
  document.documentElement.lang = lang === "de" ? "de-CH" : "en";
  $("langDe").classList.toggle("active", lang === "de");
  $("langEn").classList.toggle("active", lang === "en");

  for (const el of document.querySelectorAll("[data-i18n]")) {
    const key = el.getAttribute("data-i18n");
    if (key === "btnPulse") {
      el.textContent = liveRunning ? t("btnPause") : t("btnPulse");
    } else if (key === "audioMuted") {
      el.textContent = audioEngine.isMuted() ? t("audioMuted") : t("audioUnmuted");
    } else {
      el.textContent = t(key);
    }
  }

  for (const opt of durSelect.options) {
    const v = parseFloat(opt.value);
    opt.textContent = fmtNum(v, 2, lang) + " s";
  }

  populatePresetSelect();
  populateListenerSelect();
  updatePresetSub();
  updateGridMeta();
  renderMetrics();
  renderRayRefList();
  renderAudioSources();
  updateAudioIrStatus();
  renderPlots();
  renderModeAtlas();
  renderInverseDesign();
  renderFieldTab();
  renderTrTab();
  renderStatus();
  renderAbUi();
  if (btnCopyLink) btnCopyLink.textContent = t(copyLinkFeedback ? "btnCopyLinkDone" : "btnCopyLink");
}

function populatePresetSelect() {
  const prev = currentPresetId;
  presetSelect.innerHTML = "";
  const roomGroup = document.createElement("optgroup");
  roomGroup.id = "roomOptgroup";
  roomGroup.label = t("presetGroupRooms");
  const metaGroup = document.createElement("optgroup");
  metaGroup.id = "metaOptgroup";
  metaGroup.label = t("presetGroupMeta");
  const addOpt = (p, group) => {
    const opt = document.createElement("option");
    opt.value = p.id;
    const pStr = STRINGS[lang].presets[p.id];
    opt.textContent = pStr ? pStr.name : (p.name[lang] || p.name.en);
    if (p.id === prev) opt.selected = true;
    group.appendChild(opt);
  };
  for (const p of MANDATORY_PRESETS) addOpt(p, roomGroup);
  for (const p of METAMATERIAL_PRESETS) addOpt(p, metaGroup);
  presetSelect.appendChild(roomGroup);
  presetSelect.appendChild(metaGroup);
  presetSelect.value = prev;
}

function populateListenerSelect() {
  const prevIdx = listenerSelect.selectedIndex >= 0 ? listenerSelect.selectedIndex : 0;
  listenerSelect.innerHTML = "";
  currentListeners.forEach((l, idx) => {
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = (l.label && (l.label[lang] || l.label.en)) || l.id;
    if (idx === prevIdx) opt.selected = true;
    listenerSelect.appendChild(opt);
  });
}

function updatePresetSub() {
  if (currentCustomScene && currentCustomScene.title) {
    presetSub.textContent = currentCustomScene.title[lang] || currentCustomScene.title.en;
    return;
  }
  const pStr = STRINGS[lang].presets[currentPresetId];
  presetSub.textContent = pStr ? pStr.sub : "";
}

// ---- Load Preset ----
function loadPreset(presetId) {
  stopLive();
  cancelRir();
  currentPresetId = presetId;
  const preset = ALL_PRESETS_BY_ID[presetId] || MANDATORY_PRESETS[0];
  currentPresetId = preset.id;
  const built = preset.buildGrid(preset.dx);
  currentGrid = built.grid;
  currentSource = { x: built.source.x, y: built.source.y };
  currentListeners = built.listeners || [];
  currentMeta = built.meta || {};
  currentPmlWidth = preset.pmlWidth || 0;
  currentF0 = preset.f0 || 300.0;
  currentCustomScene = null;
  if (fieldResult) fieldStale = true;
  fieldHoverCell = null;
  if (currentListeners.length > 0) {
    currentReceiver = { x: currentListeners[0].x, y: currentListeners[0].y };
  } else {
    currentReceiver = { x: Math.floor(currentGrid.nx * 0.7), y: Math.floor(currentGrid.ny * 0.5) };
  }

  const targetDur = META_DUR_VALUE[preset.id]
    ? META_DUR_VALUE[preset.id]
    : (preset.durationS <= 0.1 ? "0.06" : (preset.durationS >= 1.3 ? "1.2" : "0.8"));
  durSelect.value = targetDur;

  lastPressure = null;
  lastEnergy = null;
  lastEnergyMax = 0;
  lastRirResult = null;
  lastRirKey = null;
  liveStepCount = 0;
  selectedModeIdx = 0;
  activeAudioSlot = "B";
  undoStack.clear();
  updateUndoBtn();

  populateListenerSelect();
  listenerSelect.value = "0"; // Phase 4b: new preset starts at its first listener (receiver set above)
  updatePresetSub();
  updateGridMeta();
  renderMetrics();
  renderPlots();
  renderModeAtlas();
  renderFieldTab();
  renderAbUi();
  updateAudioIrStatus();
  setStatus({ kind: "key", key: "statusReady" });
  drawFloorplan();
  syncPermalinkHash();
}

function updateGridMeta() {
  if (!currentGrid) return;
  const wM = currentGrid.nx * currentGrid.dx;
  const hM = currentGrid.ny * currentGrid.dx;
  const fMax = C_SOUND / (10 * currentGrid.dx);
  gridMeta.textContent =
    fmtNum(wM, 1, lang) + "×" + fmtNum(hM, 1, lang) + " m · " +
    currentGrid.nx + "×" + currentGrid.ny + " · dx=" + fmtNum(currentGrid.dx, 2, lang) +
    " m · 10-PPW ≤ " + Math.round(fMax) + " Hz";
}

function setStatus(state) {
  statusState = state;
  renderStatus();
}

function renderStatus() {
  statusLine.textContent = formatStatus(statusState);
}

function formatStatus(st) {
  if (!st) return "";
  switch (st.kind) {
    case "key":
      return t(st.key);
    case "live":
      return t("statusLive") + " · t = " + fmtNum(st.timeMs, 1, lang) +
        " ms · " + fmtNum(st.stepMs, 1, lang) + " ms/frame";
    case "progress":
      return t("statusComputing") + " " + st.pct + " % (" + fmtNum(st.mcellsPerSec, 1, lang) + " Mcells/s)";
    case "done":
      return t("statusDone") + " · " + st.steps + " " + t("statusSteps") + " · " + fmtNum(st.elapsedMs, 0, lang) +
        " ms · " + fmtNum(st.mcellsPerSec, 1, lang) + " Mcells/s · fs=" + Math.round(st.fs) + " Hz";
    case "metaAb": {
      const refs = STRINGS[lang].metaRefs || {};
      return t("metaAbDone") + " · A: " + (refs[st.presetId] || st.presetId) +
        " · " + st.stepsB + " + " + st.stepsA + " " + t("statusSteps");
    }
    case "exportWav":
      return t("statusExportWav") + " · " + st.sampleRate + " Hz · " +
        fmtNum(st.durationS, 2, lang) + " s · " + fmtNum(st.sizeKb, 1, lang) + " KB";
    case "exportJson":
      return t("statusExportJson") + " · " + fmtNum(st.sizeKb, 1, lang) + " KB";
    case "fieldProgress":
      return t("fieldComputing") + " " + st.pct + " %";
    case "fieldDone":
      return t("fieldStatusDone") + " · " + fmtNum(st.elapsedMs / 1000, 2, lang) + " s · " + st.validAirCells + " " + t("fieldStatusCells");
    case "trProgress":
      return t("trRunning") + " " + st.pct + " %";
    case "trDone":
      return t("trStatusDone") + " · " + fmtNum(st.elapsedMs / 1000, 2, lang) + " s · " + t("trStatusGain") + " +" + fmtNum(st.gainDb, 1, lang) + " dB";
    case "error":
      return t("statusError") + ": " + st.message;
    default:
      return "";
  }
}

function serializeGridSpec() {
  return {
    nx: currentGrid.nx,
    ny: currentGrid.ny,
    dx: currentGrid.dx,
    courant: currentGrid.courant,
    mat: new Uint8Array(currentGrid.mat),
    zeta: new Float64Array(currentGrid.zeta),
    pmlWidth: currentPmlWidth,
    // Phase 4b: copy pre-baked damping so left/right-only PML (waveguide presets) survives the worker
    dampP: new Float64Array(currentGrid.dampP),
    dampU: new Float64Array(currentGrid.dampU),
    dampV: new Float64Array(currentGrid.dampV),
  };
}

function currentRirKey() {
  return [
    currentPresetId,
    currentCustomScene ? currentCustomScene.problemKey + ":" + currentCustomScene.variant : "",
    currentSource.x, currentSource.y,
    currentReceiver.x, currentReceiver.y,
    parseFloat(durSelect.value) || 0.8,
    undoStack.size(),
  ].join("|");
}

// ---- Live Wavefield ----
async function startLive() {
  if (!currentGrid || activeRirJob) return;
  liveRunning = true;
  btnPulse.textContent = t("btnPause");
  setStatus({ kind: "key", key: "statusLive" });

  if (liveStepCount === 0) {
    await workerClient.initLive({
      spec: serializeGridSpec(),
      src: currentSource,
      receiver: currentReceiver,
      f0: currentF0,
    });
  }
  requestAnimationFrame(tickLive);
}

function stopLive() {
  liveRunning = false;
  btnPulse.textContent = t("btnPulse");
}

async function tickLive() {
  if (!liveRunning || liveStepping) return;
  liveStepping = true;
  try {
    const res = await workerClient.stepLive({
      stepsPerChunk: 5,
      includeEnergy: viewMode === "energy" || viewMode === "rays",
    });
    if (!liveRunning) return;
    liveStepCount = res.step;
    lastPressure = res.pPreview;
    if (res.energyPreview) {
      lastEnergy = res.energyPreview;
      lastEnergyMax = res.energyMax;
    }
    drawFloorplan();
    setStatus({ kind: "live", timeMs: res.timeSec * 1000, stepMs: res.stepMs });
    if (liveStepCount < 1600 && liveRunning) {
      requestAnimationFrame(tickLive);
    } else if (liveStepCount >= 1600) {
      stopLive();
    }
  } catch (err) {
    stopLive();
    setStatus({ kind: "error", message: (err && err.message ? err.message : String(err)) });
  } finally {
    liveStepping = false;
  }
}

function resetLive() {
  stopLive();
  liveStepCount = 0;
  lastPressure = null;
  drawFloorplan();
  setStatus({ kind: "key", key: "statusReady" });
}

// ---- Full RIR Computation ----
async function computeFullRir() {
  if (!currentGrid) return;
  stopLive();
  cancelRir();

  const durationSec = parseFloat(durSelect.value) || 0.8;

  btnComputeRir.disabled = true;
  btnCancel.style.display = "inline-block";
  progressWrap.classList.add("visible");
  progressFill.style.width = "0%";
  setStatus({ kind: "key", key: "statusComputing" });

  const job = workerClient.runRir(
    {
      spec: serializeGridSpec(),
      src: currentSource,
      receiver: currentReceiver,
      f0: currentF0,
      durationSec,
      progressInterval: 100,
      computeEnergyMap: true,
      computeMetrics: true,
    },
    {
      onProgress(p) {
        const pct = Math.min(100, Math.round(p.progress * 100));
        progressFill.style.width = pct + "%";
        setStatus({ kind: "progress", pct, mcellsPerSec: p.mcellsPerSec });
      },
    }
  );
  activeRirJob = job;

  try {
    const res = await job.promise;
    activeRirJob = null;
    btnComputeRir.disabled = false;
    btnCancel.style.display = "none";
    progressWrap.classList.remove("visible");

    if (res.cancelled) {
      setStatus({ kind: "key", key: "statusCancelled" });
      return;
    }

    lastRirResult = res;
    lastRirKey = currentRirKey();
    if (res.energyMap) {
      lastEnergy = res.energyMap;
      lastEnergyMax = res.energyMax;
    }

    activeAudioSlot = "B";
    const irInfo = audioEngine.loadRir(res.rir, res.fs);
    renderAbUi();
    updateAudioIrStatus(irInfo);

    setStatus({ kind: "done", steps: res.steps, elapsedMs: res.elapsedMs, mcellsPerSec: res.mcellsPerSec, fs: res.fs });

    renderMetrics();
    renderPlots();
    drawFloorplan();
  } catch (err) {
    activeRirJob = null;
    btnComputeRir.disabled = false;
    btnCancel.style.display = "none";
    progressWrap.classList.remove("visible");
    setStatus({ kind: "error", message: (err && err.message ? err.message : String(err)) });
  }
}

function cancelRir() {
  if (activeRirJob) {
    activeRirJob.cancel();
    activeRirJob = null;
  }
}

// ---- Canvas Rendering ----
function materialColor(mat, zeta) {
  if (mat === MAT_RIGID) return [186, 200, 220];
  if (mat === MAT_PML) return [18, 25, 39];
  if (mat === MAT_ABS) {
    if (zeta > 25) return [116, 134, 158];
    if (zeta > 12) return [154, 107, 62];
    return [136, 66, 114];
  }
  return [7, 11, 20];
}

function drawFloorplan() {
  if (!currentGrid) return;
  const { nx, ny, mat, zeta } = currentGrid;

  if (offCanvas.width !== nx || offCanvas.height !== ny) {
    offCanvas.width = nx;
    offCanvas.height = ny;
  }

  const img = offCtx.createImageData(nx, ny);
  const d = img.data;

  let pScale = 0.12;
  if (lastPressure) {
    let mx = 0;
    for (let k = 0; k < lastPressure.length; k++) {
      const av = Math.abs(lastPressure[k]);
      if (av > mx) mx = av;
    }
    if (mx > 1e-6) pScale = Math.max(mx * 0.55, 0.02);
  }
  const logEMax = lastEnergyMax > 0 ? Math.log10(lastEnergyMax) : 0;

  for (let k = 0; k < nx * ny; k++) {
    const o = k * 4;
    const m = mat[k];
    if (m !== MAT_AIR) {
      const [r, g, b] = materialColor(m, zeta[k]);
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      continue;
    }

    if ((viewMode === "energy" || (viewMode === "rays" && lastEnergy && !lastPressure)) && lastEnergy && lastEnergyMax > 0) {
      const e = lastEnergy[k];
      const db = e > 0 ? 10 * (Math.log10(e) - logEMax) : -60;
      const norm = Math.max(0, Math.min(1, (db + 40) / 40));
      const r = Math.round(Math.min(255, norm < 0.5 ? norm * 100 : 50 + (norm - 0.5) * 410));
      const g = Math.round(Math.min(255, norm < 0.35 ? norm * 140 : 49 + (norm - 0.35) * 310));
      const b = Math.round(Math.min(255, norm < 0.5 ? 24 + norm * 280 : 164 - (norm - 0.5) * 180));
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    } else if (lastPressure) {
      const v = Math.max(-1, Math.min(1, lastPressure[k] / pScale));
      const mag = Math.pow(Math.abs(v), 0.72);
      if (v >= 0) {
        d[o] = Math.round(7 + mag * 248);
        d[o + 1] = Math.round(11 + mag * 168);
        d[o + 2] = Math.round(20 + mag * 32);
      } else {
        d[o] = Math.round(7 + mag * 42);
        d[o + 1] = Math.round(11 + mag * 186);
        d[o + 2] = Math.round(20 + mag * 235);
      }
      d[o + 3] = 255;
    } else {
      d[o] = 7; d[o + 1] = 11; d[o + 2] = 20; d[o + 3] = 255;
    }
  }

  offCtx.putImageData(img, 0, 0);

  const targetW = 800;
  const targetH = Math.round((targetW * ny) / nx);
  if (simCanvas.width !== targetW || simCanvas.height !== targetH) {
    simCanvas.width = targetW;
    simCanvas.height = targetH;
    simCanvas.style.aspectRatio = nx + " / " + ny;
  }

  simCtx.imageSmoothingEnabled = false;
  simCtx.drawImage(offCanvas, 0, 0, simCanvas.width, simCanvas.height);

  const sx = simCanvas.width / nx;
  const sy = simCanvas.height / ny;

  if (viewMode === "rays") {
    drawRayOverlay(sx, sy);
  }

  drawMarker(currentSource.x * sx, currentSource.y * sy, "#f59e0b", "S");
  drawMarker(currentReceiver.x * sx, currentReceiver.y * sy, "#34d399", "R");
}

function drawRayOverlay(sx, sy) {
  simCtx.save();
  simCtx.lineWidth = 1.5;
  const sX = currentSource.x * sx;
  const sY = currentSource.y * sy;
  const rX = currentReceiver.x * sx;
  const rY = currentReceiver.y * sy;

  simCtx.strokeStyle = "rgba(56, 189, 248, 0.85)";
  simCtx.setLineDash([6, 4]);
  simCtx.beginPath();
  simCtx.moveTo(sX, sY);
  simCtx.lineTo(rX, rY);
  simCtx.stroke();

  if (currentPresetId.startsWith("concert_") || currentPresetId === "cathedral_pillars") {
    simCtx.strokeStyle = "rgba(250, 204, 21, 0.55)";
    simCtx.setLineDash([3, 4]);
    const W = simCanvas.width;
    const H = simCanvas.height;
    const mirrors = [
      { ix: sX, iy: -sY },
      { ix: sX, iy: 2 * H - sY },
      { ix: -sX, iy: sY },
      { ix: 2 * W - sX, iy: sY },
    ];
    for (const m of mirrors) {
      let bx = sX, by = sY;
      if (m.iy < 0) { const t = (0 - m.iy) / (rY - m.iy); bx = m.ix + t * (rX - m.ix); by = 2; }
      else if (m.iy > H) { const t = (H - m.iy) / (rY - m.iy); bx = m.ix + t * (rX - m.ix); by = H - 2; }
      else if (m.ix < 0) { const t = (0 - m.ix) / (rX - m.ix); bx = 2; by = m.iy + t * (rY - m.iy); }
      else { const t = (W - m.ix) / (rX - m.ix); bx = W - 2; by = m.iy + t * (rY - m.iy); }
      simCtx.beginPath();
      simCtx.moveTo(sX, sY);
      simCtx.lineTo(bx, by);
      simCtx.lineTo(rX, rY);
      simCtx.stroke();
    }
  } else if (currentPresetId === "whispering_gallery") {
    simCtx.strokeStyle = "rgba(250, 204, 21, 0.65)";
    simCtx.setLineDash([3, 4]);
    const cx = simCanvas.width * 0.5;
    const cy = simCanvas.height * 0.5;
    const rx = simCanvas.width * 0.42;
    const ry = simCanvas.height * 0.36;
    for (let a = 0; a < 12; a++) {
      const th = (a / 12) * Math.PI * 2;
      const wx = cx + Math.cos(th) * rx;
      const wy = cy + Math.sin(th) * ry;
      simCtx.beginPath();
      simCtx.moveTo(sX, sY);
      simCtx.lineTo(wx, wy);
      simCtx.lineTo(rX, rY);
      simCtx.stroke();
    }
  } else if (currentPresetId === "parabolic_mirror" && currentMeta.x0M) {
    simCtx.strokeStyle = "rgba(250, 204, 21, 0.7)";
    simCtx.setLineDash([4, 3]);
    const dx = currentGrid.dx;
    for (const dyM of [-1.6, -0.8, 0, 0.8, 1.6]) {
      const yM = currentMeta.ycM + dyM;
      const xM = currentMeta.x0M + (dyM * dyM) / (4 * currentMeta.fM);
      const px = (xM / dx) * sx;
      const py = (yM / dx) * sy;
      simCtx.beginPath();
      simCtx.moveTo(sX, sY);
      simCtx.lineTo(px, py);
      simCtx.lineTo(simCanvas.width * 0.9, py);
      simCtx.stroke();
    }
  }
  simCtx.restore();
}

function drawMarker(x, y, color, label) {
  simCtx.save();
  simCtx.beginPath();
  simCtx.arc(x, y, 10, 0, Math.PI * 2);
  simCtx.fillStyle = color;
  simCtx.fill();
  simCtx.lineWidth = 2;
  simCtx.strokeStyle = "#060910";
  simCtx.stroke();

  simCtx.fillStyle = "#060910";
  simCtx.font = "bold 11px system-ui, sans-serif";
  simCtx.textAlign = "center";
  simCtx.textBaseline = "middle";
  simCtx.fillText(label, x, y + 0.5);
  simCtx.restore();
}

// ---- Pointer Editing on Canvas ----
let draggingTarget = null;

function canvasToGrid(ev) {
  const rect = simCanvas.getBoundingClientRect();
  const gx = Math.floor(((ev.clientX - rect.left) / rect.width) * currentGrid.nx);
  const gy = Math.floor(((ev.clientY - rect.top) / rect.height) * currentGrid.ny);
  return {
    x: Math.max(1, Math.min(currentGrid.nx - 2, gx)),
    y: Math.max(1, Math.min(currentGrid.ny - 2, gy)),
  };
}

function paintAt(gx, gy) {
  const { nx, ny, mat, zeta } = currentGrid;
  let mType = MAT_AIR;
  let zVal = 1e9;
  if (editTool === "stone") { mType = MAT_ABS; zVal = alphaToZeta(0.08); }
  else if (editTool === "wood") { mType = MAT_ABS; zVal = alphaToZeta(0.18); }
  else if (editTool === "velvet") { mType = MAT_ABS; zVal = alphaToZeta(0.55); }
  else if (editTool === "pillar") { mType = MAT_RIGID; zVal = 1e9; }

  const r = brushRadius;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const x = gx + dx;
      const y = gy + dy;
      if (x <= 0 || x >= nx - 1 || y <= 0 || y >= ny - 1) continue;
      if (mat[y * nx + x] === MAT_PML) continue;
      mat[y * nx + x] = mType;
      zeta[y * nx + x] = zVal;
    }
  }
  liveStepCount = 0;
  if (fieldResult && !fieldStale) {
    fieldStale = true;
    fieldHoverCell = null;
    renderFieldTab();
  }
  drawFloorplan();
}

simCanvas.addEventListener("pointerdown", (ev) => {
  if (!currentGrid) return;
  simCanvas.setPointerCapture(ev.pointerId);
  const pt = canvasToGrid(ev);

  if (editTool === "move") {
    const dS = Math.hypot(pt.x - currentSource.x, pt.y - currentSource.y);
    const dR = Math.hypot(pt.x - currentReceiver.x, pt.y - currentReceiver.y);
    const hitR = Math.max(8, currentGrid.nx * 0.05);
    if (dS <= hitR && dS <= dR) { undoStack.push(currentGrid, currentSource, currentReceiver); updateUndoBtn(); draggingTarget = "S"; }
    else if (dR <= hitR) { undoStack.push(currentGrid, currentSource, currentReceiver); updateUndoBtn(); draggingTarget = "R"; }
    else draggingTarget = null;
  } else {
    stopLive();
    undoStack.push(currentGrid, currentSource, currentReceiver);
    updateUndoBtn();
    draggingTarget = "paint";
    paintAt(pt.x, pt.y);
  }
});

simCanvas.addEventListener("pointermove", (ev) => {
  if (!draggingTarget || !currentGrid) return;
  const pt = canvasToGrid(ev);
  if (draggingTarget === "S") {
    if (currentGrid.mat[pt.y * currentGrid.nx + pt.x] === MAT_AIR) {
      currentSource = pt;
      liveStepCount = 0;
      if (fieldResult && !fieldStale) {
        fieldStale = true;
        fieldHoverCell = null;
        renderFieldTab();
      }
      drawFloorplan();
    }
  } else if (draggingTarget === "R") {
    if (currentGrid.mat[pt.y * currentGrid.nx + pt.x] === MAT_AIR) {
      currentReceiver = pt;
      drawFloorplan();
    }
  } else if (draggingTarget === "paint") {
    paintAt(pt.x, pt.y);
  }
});

simCanvas.addEventListener("pointerup", () => { draggingTarget = null; });
simCanvas.addEventListener("pointercancel", () => { draggingTarget = null; });

// ---- Metrics & Plots ----
function renderMetrics() {
  if (!lastRirResult || !lastRirResult.iso3382) {
    metricsGrid.innerHTML = "<div class=\"metric-card\" style=\"grid-column:1/-1;\"><div class=\"metric-k\">" + t("metricNoData") + "</div></div>";
    return;
  }
  const m = lastRirResult.iso3382;
  const se = lastRirResult.sabineEyring;
  const deltas = refSnapshotA ? computeMetricDeltas(refSnapshotA, lastRirResult) : null;
  const cards = [
    { k: "EDT (2D)", v: m.edt != null ? fmtNum(m.edt, 2, lang) + " s" : "—", s: "0 … −10 dB", d: deltas ? formatDelta(deltas.edt, 2, "s", lang) : null },
    { k: "T20 (2D)", v: m.t20 != null ? fmtNum(m.t20, 2, lang) + " s" : "—", s: "−5 … −25 dB", d: deltas ? formatDelta(deltas.t20, 2, "s", lang) : null },
    { k: "T30 (2D)", v: m.t30 != null ? fmtNum(m.t30, 2, lang) + " s" : "—", s: "−5 … −35 dB", d: deltas ? formatDelta(deltas.t30, 2, "s", lang) : null },
    { k: "C80 (2D)", v: m.c80 != null ? fmtNum(m.c80, 1, lang) + " dB" : "—", s: t("c80Sub"), d: deltas ? formatDelta(deltas.c80, 1, "dB", lang) : null },
    { k: "C50 / D50", v: m.c50 != null ? fmtNum(m.c50, 1, lang) + " dB" : "—", s: m.d50 != null ? "D50 " + fmtNum(m.d50, 1, lang) + " %" : "", d: deltas ? formatDelta(deltas.c50, 1, "dB", lang) : null },
    {
      k: t("sabineLabel"),
      v: se ? fmtNum(se.sabine2D, 2, lang) + " / " + fmtNum(se.eyring2D, 2, lang) + " s" : "—",
      s: lastRirResult.geometry ? "A=" + fmtNum(lastRirResult.geometry.areaM2, 0, lang) + " m²" : "",
      d: null,
    },
  ];
  metricsGrid.innerHTML = cards
    .map((c) => "<div class=\"metric-card\"><div class=\"metric-k\">" + c.k + "</div><div class=\"metric-v\">" + c.v + "</div>" + (c.d ? "<div class=\"metric-delta " + c.d.cls + "\">" + c.d.text + "</div>" : "") + "<div class=\"metric-sub\">" + c.s + "</div></div>")
    .join("");
}

function renderPlots() {
  drawSchroederPlot();
  drawRirPlot();
  drawFftPlot();
}

function clearPlot(canvas, msg) {
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#080c14";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (msg) {
    ctx.fillStyle = "#64748b";
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(msg, canvas.width / 2, canvas.height / 2);
  }
  return ctx;
}

function drawSchroederPlot() {
  const curve = lastRirResult && lastRirResult.iso3382 && lastRirResult.iso3382.curve;
  if (!curve || !curve.edcDb || curve.edcDb.length < 2) {
    clearPlot(schroederCanvas, t("metricNoData"));
    return;
  }
  const ctx = clearPlot(schroederCanvas);
  const db = curve.edcDb;
  const W = schroederCanvas.width;
  const H = schroederCanvas.height;
  const padL = 42, padR = 12, padT = 14, padB = 24;
  const pw = W - padL - padR;
  const ph = H - padT - padB;
  const durB = curve.tMs && curve.tMs.length ? curve.tMs[curve.tMs.length - 1] / 1000 : lastRirResult.steps / lastRirResult.fs;
  const curveA = refSnapshotA && refSnapshotA.iso3382 && refSnapshotA.iso3382.curve;
  const durA = curveA && curveA.tMs && curveA.tMs.length ? curveA.tMs[curveA.tMs.length - 1] / 1000 : (refSnapshotA ? refSnapshotA.steps / refSnapshotA.fs : 0);
  const durS = Math.max(durB, durA || 0);

  ctx.font = "10px ui-monospace, monospace";
  ctx.textAlign = "right";
  for (const level of [0, -5, -25, -35, -60]) {
    const y = padT + ((-level) / 60) * ph;
    ctx.strokeStyle = level === -5 || level === -35 ? "rgba(245,158,11,0.3)" : "rgba(148,163,184,0.16)";
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(fmtNum(level, 0, lang) + " dB", padL - 5, y + 3);
  }

  if (curveA && curveA.edcDb && curveA.edcDb.length >= 2) {
    const dbA = curveA.edcDb;
    ctx.save();
    ctx.strokeStyle = "#c084fc";
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    const strideA = Math.max(1, Math.floor(dbA.length / pw));
    const scaleA = durS > 0 ? durA / durS : 1;
    for (let i = 0; i < dbA.length; i += strideA) {
      const x = padL + (i / (dbA.length - 1)) * pw * scaleA;
      const v = Math.max(-60, Math.min(0, dbA[i]));
      const y = padT + ((-v) / 60) * ph;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  const stride = Math.max(1, Math.floor(db.length / pw));
  const scaleB = durS > 0 ? durB / durS : 1;
  for (let i = 0; i < db.length; i += stride) {
    const x = padL + (i / (db.length - 1)) * pw * scaleB;
    const v = Math.max(-60, Math.min(0, db[i]));
    const y = padT + ((-v) / 60) * ph;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  if (curveA && curveA.edcDb) {
    ctx.font = "10px ui-monospace, monospace";
    ctx.textAlign = "right";
    ctx.fillStyle = "#c084fc";
    ctx.fillText("— — " + t("abLegendA"), W - padR, padT + 11);
    ctx.fillStyle = "#38bdf8";
    ctx.fillText("━━ " + t("abLegendB"), W - padR, padT + 23);
  }

  ctx.fillStyle = "#94a3b8";
  ctx.textAlign = "right";
  ctx.fillText(fmtNum(durS, 2, lang) + " s", W - padR, H - 6);
  ctx.textAlign = "left";
  ctx.fillText("0 s", padL, H - 6);
}

function drawRirPlot() {
  if (!lastRirResult || !lastRirResult.rir) {
    clearPlot(rirCanvas, t("metricNoData"));
    return;
  }
  const ctx = clearPlot(rirCanvas);
  const rir = lastRirResult.rir;
  const W = rirCanvas.width;
  const H = rirCanvas.height;
  const mid = H / 2;
  let mx = 0;
  for (let i = 0; i < rir.length; i++) {
    const av = Math.abs(rir[i]);
    if (av > mx) mx = av;
  }
  if (mx < 1e-12) mx = 1;

  ctx.strokeStyle = "rgba(148,163,184,0.2)";
  ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(W, mid); ctx.stroke();

  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  const step = Math.max(1, Math.floor(rir.length / W));
  for (let x = 0; x < W; x++) {
    const i0 = Math.floor((x / W) * rir.length);
    let lo = 0, hi = 0;
    for (let j = i0; j < Math.min(rir.length, i0 + step); j++) {
      if (rir[j] < lo) lo = rir[j];
      if (rir[j] > hi) hi = rir[j];
    }
    ctx.moveTo(x, mid - (hi / mx) * (H * 0.44));
    ctx.lineTo(x, mid - (lo / mx) * (H * 0.44));
  }
  ctx.stroke();
}

function fftMagDb(signal, fs) {
  let N = 1;
  while (N < Math.min(signal.length, 4096)) N <<= 1;
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const len = Math.min(N, signal.length);
  for (let i = 0; i < len; i++) {
    const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (len - 1 || 1)));
    re[i] = signal[i] * w;
  }
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1;
    const ang = (-2 * Math.PI) / size;
    const wR = Math.cos(ang), wI = Math.sin(ang);
    for (let i = 0; i < N; i += size) {
      let cR = 1, cI = 0;
      for (let j = 0; j < half; j++) {
        const uR = re[i + j], uI = im[i + j];
        const vR = re[i + j + half] * cR - im[i + j + half] * cI;
        const vI = re[i + j + half] * cI + im[i + j + half] * cR;
        re[i + j] = uR + vR; im[i + j] = uI + vI;
        re[i + j + half] = uR - vR; im[i + j + half] = uI - vI;
        const nR = cR * wR - cI * wI;
        cI = cR * wI + cI * wR;
        cR = nR;
      }
    }
  }
  const bins = N >> 1;
  const freqs = new Float64Array(bins);
  const magDb = new Float64Array(bins);
  let peak = 1e-12;
  for (let k = 0; k < bins; k++) {
    const m = Math.hypot(re[k], im[k]);
    if (m > peak) peak = m;
    magDb[k] = m;
    freqs[k] = (k * fs) / N;
  }
  for (let k = 0; k < bins; k++) {
    magDb[k] = 20 * Math.log10(Math.max(magDb[k] / peak, 1e-4));
  }
  return { freqs, magDb };
}

function drawFftPlot() {
  if (!lastRirResult || !lastRirResult.rir) {
    clearPlot(fftCanvas, t("metricNoData"));
    return;
  }
  const ctx = clearPlot(fftCanvas);
  const { freqs, magDb } = fftMagDb(lastRirResult.rir, lastRirResult.fs);
  const W = fftCanvas.width;
  const H = fftCanvas.height;
  const padL = 42, padR = 12, padT = 18, padB = 24;
  const pw = W - padL - padR;
  const ph = H - padT - padB;
  const fSafe = C_SOUND / (10 * lastRirResult.dx);
  const fMaxPlot = Math.min(lastRirResult.fs * 0.45, Math.max(1200, fSafe * 2.2));

  const xSafe = padL + Math.min(1, fSafe / fMaxPlot) * pw;
  ctx.fillStyle = "rgba(52, 211, 153, 0.10)";
  ctx.fillRect(padL, padT, xSafe - padL, ph);
  ctx.strokeStyle = "rgba(52, 211, 153, 0.55)";
  ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(xSafe, padT); ctx.lineTo(xSafe, padT + ph); ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#34d399";
  ctx.font = "10px ui-monospace, monospace";
  ctx.textAlign = "left";
  ctx.fillText(t("fftSafeZone") + " (" + Math.round(fSafe) + " Hz)", padL + 4, padT + 11);

  if (refSnapshotA && refSnapshotA.rir) {
    const fftA = fftMagDb(refSnapshotA.rir, refSnapshotA.fs);
    ctx.save();
    ctx.strokeStyle = "rgba(192, 132, 252, 0.85)";
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    let startedA = false;
    for (let k = 1; k < fftA.freqs.length; k++) {
      if (fftA.freqs[k] > fMaxPlot) break;
      const x = padL + (fftA.freqs[k] / fMaxPlot) * pw;
      const v = Math.max(-60, Math.min(0, fftA.magDb[k]));
      const y = padT + ((-v) / 60) * ph;
      if (!startedA) { ctx.moveTo(x, y); startedA = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  let started = false;
  for (let k = 1; k < freqs.length; k++) {
    if (freqs[k] > fMaxPlot) break;
    const x = padL + (freqs[k] / fMaxPlot) * pw;
    const v = Math.max(-60, Math.min(0, magDb[k]));
    const y = padT + ((-v) / 60) * ph;
    if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
  }
  ctx.stroke();

  if (refSnapshotA && refSnapshotA.rir) {
    ctx.font = "10px ui-monospace, monospace";
    ctx.textAlign = "right";
    ctx.fillStyle = "#c084fc";
    ctx.fillText("— — " + t("abLegendA"), W - padR, padT + 11);
    ctx.fillStyle = "#38bdf8";
    ctx.fillText("━━ " + t("abLegendB"), W - padR, padT + 23);
  }

  ctx.fillStyle = "#94a3b8";
  ctx.textAlign = "left";
  ctx.fillText("0 Hz", padL, H - 6);
  ctx.textAlign = "right";
  ctx.fillText(Math.round(fMaxPlot) + " Hz", W - padR, H - 6);
  ctx.fillText("0 dB", padL - 4, padT + 4);
  ctx.fillText(fmtNum(-60, 0, lang), padL - 4, padT + ph);
}

function renderRayRefList() {
  const items = [
    { label: t("rayRectLabel"), val: t("rayRectVal") },
    { label: t("rayCathLabel"), val: t("rayCathVal") },
    { label: t("rayDispLabel"), val: t("rayDispVal") },
  ];
  rayRefList.innerHTML = items
    .map((it) => "<div class=\"ref-item\"><strong>" + it.label + "</strong><span>" + it.val + "</span></div>")
    .join("");
}

// ---- Audio Controls (Klangwerk) ----
function renderAudioSources() {
  const muted = audioEngine.isMuted();
  audioSourcesEl.innerHTML = "";
  for (const src of DRY_SOURCES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "source-btn";
    btn.disabled = muted;
    const name = src[lang] || src.en || src.id;
    const desc = (src.description && (src.description[lang] || src.description.en)) || "";
    btn.innerHTML = "<span class=\"s-name\">▶ " + name + "</span><span class=\"s-desc\">" + desc + "</span>";
    btn.addEventListener("click", () => {
      if (audioEngine.isMuted()) return;
      audioEngine.playSource(src.id);
    });
    audioSourcesEl.appendChild(btn);
  }
}

function updateAudioIrStatus(info = null) {
  const st = audioEngine.getStatus();
  const ir = info || st.irInfo;
  if (!st.hasIr || !ir) {
    audioIrStatus.textContent = t("audioNoIr");
  } else {
    const slotTag = refSnapshotA ? "[" + activeAudioSlot + "] " : "";
    audioIrStatus.textContent =
      slotTag + t("audioIrReady") + " · " + fmtNum(ir.durationSec, 2, lang) +
      " s · Peak " + fmtNum(ir.peak, 3, lang) + " (≤ −1 dBFS) · " + ir.sampleRate + " Hz";
  }
}

function setWetPreset(pct) {
  wetSlider.value = String(pct);
  wetVal.textContent = pct + " %";
  audioEngine.setWetMix(pct / 100);
  $("btnMixDry").classList.toggle("active", pct === 0);
  $("btnMixBal").classList.toggle("active", pct === 75);
  $("btnMixWet").classList.toggle("active", pct === 100);
}

// ---- Event Wiring ----
$("langDe").addEventListener("click", () => { lang = "de"; saveLang(lang); applyLanguage(); });
$("langEn").addEventListener("click", () => { lang = "en"; saveLang(lang); applyLanguage(); });

presetSelect.addEventListener("change", () => loadPreset(presetSelect.value));
listenerSelect.addEventListener("change", () => {
  const idx = parseInt(listenerSelect.value, 10);
  if (currentListeners[idx]) {
    currentReceiver = { x: currentListeners[idx].x, y: currentListeners[idx].y };
    drawFloorplan();
    syncPermalinkHash();
  }
});

for (const btn of document.querySelectorAll("[data-mode]")) {
  btn.addEventListener("click", () => {
    viewMode = btn.getAttribute("data-mode");
    for (const b of document.querySelectorAll("[data-mode]")) {
      b.classList.toggle("active", b === btn);
    }
    drawFloorplan();
    renderModeAtlas();
  });
}

for (const btn of document.querySelectorAll("[data-tool]")) {
  btn.addEventListener("click", () => {
    editTool = btn.getAttribute("data-tool");
    for (const b of document.querySelectorAll("[data-tool]")) {
      b.classList.toggle("active", b === btn);
    }
  });
}

function selectTab(tab, opts = { syncHash: true }) {
  const target = document.querySelector('[data-tab="' + tab + '"]');
  if (!target) return;
  activeTab = tab;
  for (const b of document.querySelectorAll("[data-tab]")) b.classList.toggle("active", b === target);
  for (const p of document.querySelectorAll(".tab-panel")) p.classList.toggle("active", p.id === "tab-" + tab);
  if (tab === "metrics" || tab === "spectrum") renderPlots();
  if (tab === "modes") renderModeAtlas();
  if (tab === "field") renderFieldTab();
  if (tab === "timereversal") renderTrTab(); else stopTrPlayback();
  if (opts && opts.syncHash !== false) syncPermalinkHash();
}

for (const btn of document.querySelectorAll("[data-tab]")) {
  btn.addEventListener("click", () => {
    selectTab(btn.getAttribute("data-tab"));
  });
}

btnPulse.addEventListener("click", () => {
  if (liveRunning) stopLive(); else startLive();
});
btnReset.addEventListener("click", resetLive);
btnComputeRir.addEventListener("click", computeFullRir);
btnCancel.addEventListener("click", cancelRir);

btnAudioMute.addEventListener("click", async () => {
  const nextMuted = !audioEngine.isMuted();
  await audioEngine.setMuted(nextMuted);
  btnAudioMute.textContent = audioEngine.isMuted() ? t("audioMuted") : t("audioUnmuted");
  renderAudioSources();
  updateAudioIrStatus();
});
btnAudioStop.addEventListener("click", () => audioEngine.stop());

wetSlider.addEventListener("input", () => {
  const pct = parseInt(wetSlider.value, 10);
  setWetPreset(pct);
});
$("btnMixDry").addEventListener("click", () => setWetPreset(0));
$("btnMixBal").addEventListener("click", () => setWetPreset(75));
$("btnMixWet").addEventListener("click", () => setWetPreset(100));

volSlider.addEventListener("input", () => {
  const pct = parseInt(volSlider.value, 10);
  volVal.textContent = pct + " %";
  audioEngine.setVolume(pct / 100);
});



// ---- Undo & A/B Room Comparison (Phase 3d) ----
function updateUndoBtn() {
  if (btnUndo) btnUndo.disabled = !undoStack.canUndo();
}

function undoEdit() {
  const prev = undoStack.pop();
  if (!prev || !currentGrid) return;
  stopLive();
  if (prev.nx === currentGrid.nx && prev.ny === currentGrid.ny) {
    currentGrid.mat.set(prev.mat);
    currentGrid.zeta.set(prev.zeta);
    currentSource = { x: prev.source.x, y: prev.source.y };
    currentReceiver = { x: prev.receiver.x, y: prev.receiver.y };
    liveStepCount = 0;
    lastPressure = null;
    if (fieldResult && !fieldStale) {
      fieldStale = true;
      fieldHoverCell = null;
      renderFieldTab();
    }
    drawFloorplan();
  }
  updateUndoBtn();
}

// K2: Reference A label resolved in the current language from structured metadata
function refALabel(snap) {
  if (!snap) return "";
  const meta = snap.labelMeta;
  if (meta) {
    if (meta.metaRef) {
      const refs = STRINGS[lang].metaRefs || {};
      if (refs[meta.metaRef]) return refs[meta.metaRef];
    }
    if (meta.custom && meta.custom.title) {
      const ti = meta.custom.title;
      return ti[lang] || ti.en || snap.label;
    }
    if (meta.presetId) {
      const pInfo = STRINGS[lang].presets[meta.presetId];
      if (pInfo && pInfo.name) return pInfo.name;
      const p = PRESETS_BY_ID[meta.presetId];
      if (p && p.name) return p.name[lang] || p.name.en || snap.label;
    }
  }
  return snap.label;
}

function renderAbUi() {
  if (btnSaveRefA) btnSaveRefA.disabled = !lastRirResult;
  renderMetaCompareUi();
  renderExportUi();
  const hasA = Boolean(refSnapshotA);
  if (abRefBadge) {
    abRefBadge.style.display = hasA ? "inline-flex" : "none";
    if (hasA) abRefBadge.textContent = "A: " + refALabel(refSnapshotA);
  }
  if (btnClearRefA) btnClearRefA.style.display = hasA ? "inline-block" : "none";
  const showAudioAb = hasA && Boolean(lastRirResult);
  if (abAudioRow) abAudioRow.style.display = showAudioAb ? "flex" : "none";
  if (btnAudioSlotA) btnAudioSlotA.classList.toggle("active", activeAudioSlot === "A");
  if (btnAudioSlotB) btnAudioSlotB.classList.toggle("active", activeAudioSlot === "B");
}

function saveRefA() {
  if (!lastRirResult) return;
  const pInfo = STRINGS[lang].presets[currentPresetId];
  const label = currentCustomScene && currentCustomScene.title
    ? (currentCustomScene.title[lang] || currentCustomScene.title.en)
    : (pInfo ? pInfo.name : currentPresetId);
  refSnapshotA = createAbSnapshot(lastRirResult, { label, presetId: currentPresetId });
  refSnapshotA.labelMeta = currentCustomScene
    ? { custom: { problemKey: currentCustomScene.problemKey, variant: currentCustomScene.variant, title: currentCustomScene.title } }
    : { presetId: currentPresetId };
  activeAudioSlot = "B";
  renderAbUi();
  renderMetrics();
  renderPlots();
  updateAudioIrStatus();
  setStatus({ kind: "key", key: "abSavedStatus" });
}

function clearRefA() {
  refSnapshotA = null;
  if (activeAudioSlot === "A" && lastRirResult) {
    activeAudioSlot = "B";
    const info = audioEngine.loadRir(lastRirResult.rir, lastRirResult.fs);
    updateAudioIrStatus(info);
  } else {
    activeAudioSlot = "B";
    updateAudioIrStatus();
  }
  renderAbUi();
  renderMetrics();
  renderPlots();
}

function selectAudioSlot(slot) {
  if (slot === "A" && refSnapshotA) {
    activeAudioSlot = "A";
    const info = audioEngine.loadRir(refSnapshotA.rir, refSnapshotA.fs);
    renderAbUi();
    updateAudioIrStatus(info);
  } else if (slot === "B" && lastRirResult) {
    activeAudioSlot = "B";
    const info = audioEngine.loadRir(lastRirResult.rir, lastRirResult.fs);
    renderAbUi();
    updateAudioIrStatus(info);
  }
}

// ---- Phase 4b: Metamaterial 1-Click Reference Comparison ----
function isMetaPresetActive() {
  return Boolean(META_BY_ID[currentPresetId]) && !currentCustomScene;
}

function renderMetaCompareUi() {
  const active = isMetaPresetActive();
  if (metaCompareRow) metaCompareRow.style.display = active ? "flex" : "none";
  if (btnMetaRefCompare && active) {
    const labels = STRINGS[lang].metaCompareBtn || {};
    btnMetaRefCompare.textContent = labels[currentPresetId] || t("presetGroupMeta");
    btnMetaRefCompare.disabled = metaCompareBusy || Boolean(activeRirJob);
  }
}

function runWorkerJob(params, onProgress) {
  const job = workerClient.runRir(params, { onProgress });
  activeRirJob = job;
  return job.promise;
}

/**
 * 1-click: reference baseline (flat wall / sealed cavity / empty duct) -> Reference A,
 * active metamaterial scene -> current B (reused if already computed for the same
 * scene, listener and duration). Both runs use the preset's dx, source, f0 and the
 * selected RIR duration, at the same listener position.
 */
async function runMetaReferenceCompare() {
  if (!isMetaPresetActive() || !currentGrid || metaCompareBusy || activeRirJob) return;
  const preset = META_BY_ID[currentPresetId];
  stopLive();
  metaCompareBusy = true;
  const presetId = preset.id;
  const durationSec = parseFloat(durSelect.value) || preset.durationS;
  const keyNow = currentRirKey();

  btnComputeRir.disabled = true;
  btnCancel.style.display = "inline-block";
  progressWrap.classList.add("visible");
  progressFill.style.width = "0%";
  setStatus({ kind: "key", key: "metaAbComputing" });
  renderMetaCompareUi();

  const progressFor = (offset) => (p) => {
    const pct = Math.min(100, Math.round((offset + p.progress * 0.5) * 100));
    progressFill.style.width = pct + "%";
    setStatus({ kind: "progress", pct, mcellsPerSec: p.mcellsPerSec });
  };

  try {
    // B: active metamaterial (reuse if already computed for exactly this state)
    let bRes = lastRirResult && lastRirKey === keyNow ? lastRirResult : null;
    const reuseB = Boolean(bRes);
    if (!bRes) {
      const specB = serializeGridSpec();
      bRes = await runWorkerJob({
        spec: specB,
        src: { x: currentSource.x, y: currentSource.y },
        receiver: { x: currentReceiver.x, y: currentReceiver.y },
        f0: currentF0,
        durationSec,
        progressInterval: 100,
        computeEnergyMap: true,
        computeMetrics: true,
      }, progressFor(0));
      activeRirJob = null;
      if (bRes.cancelled) {
        setStatus({ kind: "key", key: "statusCancelled" });
        return;
      }
    }

    // Listener index of the current receiver (falls back to nearest preset listener)
    let li = currentListeners.findIndex((l) => l.x === currentReceiver.x && l.y === currentReceiver.y);

    // A: reference baseline built inside the worker from sim/presets_meta.mjs
    const refBuilt = preset.buildGrid(preset.dx, {});
    let refReceiver;
    if (li >= 0) {
      const refListeners = preset.buildGrid(preset.dx,
        presetId === "qrd_diffuser" ? { flatWall: true }
          : presetId === "helmholtz_chamber" ? { sealCavity: true } : { emptyWaveguide: true }).listeners;
      refReceiver = { x: refListeners[li].x, y: refListeners[li].y };
    } else {
      refReceiver = { x: currentReceiver.x, y: currentReceiver.y };
    }
    const aRes = await runWorkerJob({
      metaPreset: presetId,
      metaReference: true,
      src: { x: currentSource.x === refBuilt.source.x ? refBuilt.source.x : currentSource.x, y: currentSource.y === refBuilt.source.y ? refBuilt.source.y : currentSource.y },
      receiver: refReceiver,
      f0: preset.f0,
      durationSec: bRes.steps * bRes.dt,
      steps: bRes.steps,
      progressInterval: 100,
      computeEnergyMap: false,
      computeMetrics: true,
    }, progressFor(0.5));
    activeRirJob = null;
    if (aRes.cancelled) {
      setStatus({ kind: "key", key: "statusCancelled" });
      return;
    }

    if (!reuseB || lastRirResult !== bRes) {
      lastRirResult = bRes;
      lastRirKey = keyNow;
      if (bRes.energyMap) {
        lastEnergy = bRes.energyMap;
        lastEnergyMax = bRes.energyMax;
      }
    }
    lastRirResult = bRes;
    lastRirKey = keyNow;

    const refs = STRINGS[lang].metaRefs || {};
    refSnapshotA = createAbSnapshot(aRes, { label: refs[presetId] || presetId, presetId });
    if (refSnapshotA) {
      refSnapshotA.presetId = presetId;
      refSnapshotA.labelMeta = { metaRef: presetId };
      refSnapshotA.metaReference = true;
    }
    activeAudioSlot = "B";
    const irInfo = audioEngine.loadRir(bRes.rir, bRes.fs);
    updateAudioIrStatus(irInfo);
    setStatus({ kind: "metaAb", presetId, stepsB: bRes.steps, stepsA: aRes.steps });
    renderMetrics();
    renderPlots();
    drawFloorplan();
  } catch (err) {
    activeRirJob = null;
    setStatus({ kind: "error", message: (err && err.message ? err.message : String(err)) });
  } finally {
    metaCompareBusy = false;
    activeRirJob = null;
    btnComputeRir.disabled = false;
    btnCancel.style.display = "none";
    progressWrap.classList.remove("visible");
    renderAbUi();
  }
}

if (btnMetaRefCompare) btnMetaRefCompare.addEventListener("click", runMetaReferenceCompare);

if (btnUndo) btnUndo.addEventListener("click", undoEdit);
if (btnSaveRefA) btnSaveRefA.addEventListener("click", saveRefA);
if (btnClearRefA) btnClearRefA.addEventListener("click", clearRefA);
if (btnAudioSlotA) btnAudioSlotA.addEventListener("click", () => selectAudioSlot("A"));
if (btnAudioSlotB) btnAudioSlotB.addEventListener("click", () => selectAudioSlot("B"));

// ---- Phase 4c: Permalinks & WAV/JSON Export ----
function currentListenerIdx() {
  const idx = parseInt(listenerSelect.value, 10);
  return Number.isInteger(idx) && idx >= 0 && idx < currentListeners.length ? idx : 0;
}

function syncPermalinkHash() {
  const hash = buildPermalinkHash({
    preset: currentPresetId,
    listener: currentListenerIdx(),
    tab: activeTab,
  });
  if (!hash) return;
  try {
    if (window.location.hash !== hash) {
      window.history.replaceState(null, "", hash);
    }
  } catch (_) {}
}

function applyPermalinkFromLocation() {
  const parsed = parsePermalinkHash(window.location.hash, {
    validPresetIds: Object.keys(ALL_PRESETS_BY_ID),
    listenersForPreset: (pid) => {
      const p = ALL_PRESETS_BY_ID[pid];
      return p ? (p.buildGrid(p.dx).listeners || []) : [];
    },
  });
  const targetPreset = parsed.preset || "concert_shoebox";
  loadPreset(targetPreset);
  if (presetSelect) presetSelect.value = currentPresetId;
  if (parsed.listener != null && currentListeners[parsed.listener]) {
    listenerSelect.value = String(parsed.listener);
    currentReceiver = { x: currentListeners[parsed.listener].x, y: currentListeners[parsed.listener].y };
    drawFloorplan();
  }
  if (parsed.tab) {
    selectTab(parsed.tab, { syncHash: false });
  }
  syncPermalinkHash();
}

function renderExportUi() {
  const ready = Boolean(lastRirResult && lastRirResult.rir && lastRirResult.rir.length);
  if (btnExportWav) btnExportWav.disabled = !ready;
  if (btnExportJson) btnExportJson.disabled = !ready;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 500);
}

async function copyPermalink() {
  syncPermalinkHash();
  const href = window.location.href;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(href);
    } else {
      throw new Error("no clipboard API");
    }
  } catch (_) {
    try {
      const ta = document.createElement("textarea");
      ta.value = href;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    } catch (__) {}
  }
  copyLinkFeedback = true;
  if (btnCopyLink) {
    btnCopyLink.classList.add("copied");
    btnCopyLink.textContent = t("btnCopyLinkDone");
  }
  setStatus({ kind: "key", key: "statusLinkCopied" });
  if (copyLinkTimer) clearTimeout(copyLinkTimer);
  copyLinkTimer = setTimeout(() => {
    copyLinkFeedback = false;
    if (btnCopyLink) {
      btnCopyLink.classList.remove("copied");
      btnCopyLink.textContent = t("btnCopyLink");
    }
  }, 1800);
}

function exportRirWav() {
  if (!lastRirResult || !lastRirResult.rir || !lastRirResult.rir.length) return;
  const wav = buildRirWavExport(lastRirResult.rir, lastRirResult.fs, { targetSampleRate: 48000 });
  const lIdx = currentListenerIdx();
  const filename = buildExportFilename("hallwerk", currentPresetId, lIdx, "48kHz.wav");
  triggerBlobDownload(new Blob([wav.bytes], { type: "audio/wav" }), filename);
  setStatus({
    kind: "exportWav",
    sampleRate: wav.sampleRate,
    durationS: wav.durationS,
    sizeKb: wav.bytes.length / 1024,
  });
}

function exportIso3382Json() {
  if (!lastRirResult) return;
  const lIdx = currentListenerIdx();
  const listenerObj = currentListeners[lIdx] || null;
  const pStr = STRINGS[lang].presets[currentPresetId];
  const presetName = currentCustomScene && currentCustomScene.title
    ? (currentCustomScene.title[lang] || currentCustomScene.title.en)
    : (pStr ? pStr.name : currentPresetId);

  const refA = refSnapshotA
    ? {
        label: refALabel(refSnapshotA),
        presetId: refSnapshotA.presetId,
        iso3382: refSnapshotA.iso3382,
        deltas: lastRirResult.iso3382 ? computeMetricDeltas(refSnapshotA, lastRirResult) : null,
      }
    : null;

  const report = buildIso3382Report({
    preset: {
      id: currentPresetId,
      name: presetName,
      isMetamaterial: isMetaPresetActive(),
      customScene: currentCustomScene ? (currentCustomScene.problemKey + ":" + currentCustomScene.variant) : null,
    },
    grid: {
      nx: currentGrid ? currentGrid.nx : lastRirResult.nx,
      ny: currentGrid ? currentGrid.ny : lastRirResult.ny,
      dx: currentGrid ? currentGrid.dx : lastRirResult.dx,
      pmlWidth: currentPmlWidth,
    },
    source: currentSource,
    receiver: currentReceiver,
    listenerIndex: lIdx,
    listenerId: listenerObj ? listenerObj.id : null,
    simulation: {
      durationS: parseFloat(durSelect.value) || null,
      steps: lastRirResult.steps,
      dt: lastRirResult.dt,
      fs: lastRirResult.fs,
      f0: currentF0,
      elapsedMs: lastRirResult.elapsedMs,
      mcellsPerSec: lastRirResult.mcellsPerSec,
    },
    iso3382: lastRirResult.iso3382,
    geometry: lastRirResult.geometry,
    sabineEyring: lastRirResult.sabineEyring,
    referenceA: refA,
  });

  const jsonStr = JSON.stringify(report, null, 2) + "\n";
  const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
  const filename = buildExportFilename("hallwerk", currentPresetId, lIdx, "iso3382.json");
  triggerBlobDownload(blob, filename);
  setStatus({ kind: "exportJson", sizeKb: blob.size / 1024 });
}

if (btnCopyLink) btnCopyLink.addEventListener("click", copyPermalink);
if (btnExportWav) btnExportWav.addEventListener("click", exportRirWav);
if (btnExportJson) btnExportJson.addEventListener("click", exportIso3382Json);
window.addEventListener("hashchange", () => {
  const parsed = parsePermalinkHash(window.location.hash, {
    validPresetIds: Object.keys(ALL_PRESETS_BY_ID),
  });
  if (parsed.preset && parsed.preset !== currentPresetId) {
    loadPreset(parsed.preset);
    if (presetSelect) presetSelect.value = currentPresetId;
  }
  if (parsed.listener != null && currentListeners[parsed.listener] && parsed.listener !== currentListenerIdx()) {
    listenerSelect.value = String(parsed.listener);
    currentReceiver = { x: currentListeners[parsed.listener].x, y: currentListeners[parsed.listener].y };
    drawFloorplan();
  }
  if (parsed.tab && parsed.tab !== activeTab) {
    selectTab(parsed.tab, { syncHash: false });
  }
});

// ---- 2D Eigenmode Atlas (Phase 3c) ----
function getActiveListenerId() {
  const idx = parseInt(listenerSelect.value, 10);
  return currentListeners[idx] ? currentListeners[idx].id : null;
}

function renderModeAtlas() {
  if (!modeCanvas || !modeInfoBar || !modeChipsEl) return;
  if (!modeAtlas) {
    drawModeMap(modeCanvas, null, 0, { emptyText: t("modesLoading") });
    modeInfoBar.textContent = t("modesLoading");
    modeChipsEl.innerHTML = "";
    atlasSabineBox.innerHTML = "";
    atlasListenersTable.innerHTML = "";
    return;
  }

  const pAtlas = modeAtlas.byId[currentPresetId];
  if (!pAtlas || !pAtlas.modes || pAtlas.modes.length === 0) {
    drawModeMap(modeCanvas, null, 0, { emptyText: t("metricNoData") });
    return;
  }

  if (selectedModeIdx >= pAtlas.modes.length) selectedModeIdx = 0;
  const mode = pAtlas.modes[selectedModeIdx];
  const activeListenerId = getActiveListenerId();

  drawModeMap(modeCanvas, pAtlas, selectedModeIdx, { activeListenerId });

  // Mode metadata bar
  const parts = [
    "<span class=\"mi-badge\">#" + mode.k + " · " + fmtNum(mode.fHz, 2, lang) + " Hz</span>",
    "<span>" + t("modesProminence") + ": " + fmtNum(mode.peakProminenceDb, 1, lang) + " dB</span>",
    "<span>" + t("modesProbes") + ": " + mode.probesDetecting + "</span>",
  ];
  if (mode.analytical) {
    const errStr = (mode.analytical.relErrPct >= 0 ? "+" : "") + fmtNum(mode.analytical.relErrPct, 3, lang) + " %";
    parts.push(
      "<span class=\"mi-ok\">" + t("modesAnalytical") + " " + mode.analytical.mode + " = " +
      fmtNum(mode.analytical.fHz, 2, lang) + " Hz (" + errStr + ")</span>"
    );
  }
  modeInfoBar.innerHTML = parts.join("");

  // 12 mode chips
  modeChipsEl.innerHTML = pAtlas.modes.map((m, idx) => {
    const sub = m.analytical ? m.analytical.mode : ("#" + m.k);
    return "<button type=\"button\" class=\"mode-chip" + (idx === selectedModeIdx ? " active" : "") +
      "\" data-mode-idx=\"" + idx + "\">" + fmtNum(m.fHz, 1, lang) + " Hz<span class=\"mc-sub\">" + sub + "</span></button>";
  }).join("");

  for (const chip of modeChipsEl.querySelectorAll("[data-mode-idx]")) {
    chip.addEventListener("click", () => {
      selectedModeIdx = parseInt(chip.getAttribute("data-mode-idx"), 10) || 0;
      renderModeAtlas();
    });
  }

  // 2D Sabine / Eyring vs FDTD comparison
  const se = pAtlas.sabineEyring2D;
  if (se && se.applicable) {
    const cards = [
      { k: "2D-Sabine / Eyring", v: fmtNum(se.t60Sabine2DS, 2, lang) + " / " + fmtNum(se.t60Eyring2DS, 2, lang) + " s", s: "ᾱ=" + fmtNum(se.alphaMean, 3, lang) + " · l=" + fmtNum(se.meanFreePathM, 1, lang) + " m" },
      { k: t("atlasFdtdT30"), v: fmtNum(se.fdtdT30MedianS, 2, lang) + " s", s: "T20 " + fmtNum(se.fdtdT20MedianS, 2, lang) + " s" },
      { k: t("atlasRatio"), v: fmtNum(se.ratioT30ToEyring2D, 2, lang) + "×", s: t("atlasSchroeder") + " " + Math.round(se.schroeder2DHz) + " Hz" },
    ];
    atlasSabineBox.innerHTML = cards.map((c) =>
      "<div class=\"metric-card\"><div class=\"metric-k\">" + c.k + "</div><div class=\"metric-v\">" + c.v + "</div><div class=\"metric-sub\">" + c.s + "</div></div>"
    ).join("");
  } else if (se) {
    atlasSabineBox.innerHTML =
      "<div class=\"metric-card\" style=\"grid-column:1/-1;\"><div class=\"metric-k\">" + t("atlasFdtdT30") + ": " +
      (se.fdtdT30MedianS != null ? fmtNum(se.fdtdT30MedianS, 2, lang) + " s" : "—") +
      "</div><div class=\"metric-sub\">" + t("atlasSabineNa") + "</div></div>";
  }

  // Multi-listener 2D-ISO-3382 table
  const rows = (pAtlas.iso3382_2D && pAtlas.iso3382_2D.perListener) || [];
  const head = "<thead><tr><th>" + t("atlasColPos") + "</th><th>" + t("atlasColEdt") + "</th><th>" + t("atlasColT30") + "</th><th>" + t("atlasColC80") + "</th><th>" + t("atlasColD50") + "</th></tr></thead>";
  const body = "<tbody>" + rows.map((r) => {
    const match = currentListeners.find((l) => l.id === r.id);
    const label = match && match.label ? (match.label[lang] || match.label.en) : r.id;
    const cls = r.id === activeListenerId ? " class=\"active-listener\"" : "";
    return "<tr" + cls + " data-listener-id=\"" + r.id + "\"><td>" + label + "</td><td>" +
      fmtNum(r.edt, 2, lang) + " s</td><td>" + fmtNum(r.t30, 2, lang) + " s</td><td>" +
      fmtNum(r.c80, 1, lang) + " dB</td><td>" + fmtNum(r.d50, 1, lang) + " %</td></tr>";
  }).join("") + "</tbody>";
  atlasListenersTable.innerHTML = head + body;

  for (const tr of atlasListenersTable.querySelectorAll("tr[data-listener-id]")) {
    tr.addEventListener("click", () => {
      const lid = tr.getAttribute("data-listener-id");
      const idx = currentListeners.findIndex((l) => l.id === lid);
      if (idx >= 0) {
        listenerSelect.value = String(idx);
        currentReceiver = { x: currentListeners[idx].x, y: currentListeners[idx].y };
        drawFloorplan();
        renderModeAtlas();
      }
    });
  }
}

loadModeAtlas("./data/mode_atlas.json")
  .then((loaded) => {
    modeAtlas = loaded;
    renderModeAtlas();
  })
  .catch(() => {
    modeAtlas = null;
  });


// ---- Inverse Acoustics Design (Phase 2) ----
function renderInverseDesign() {
  if (!inverseGeoCanvas || !inverseTraceCanvas || !inverseKpis || !inverseProof || !inverseTable) return;

  if (invProblemToggle) {
    for (const btn of invProblemToggle.querySelectorAll("[data-inv-prob]")) {
      btn.classList.toggle("active", btn.getAttribute("data-inv-prob") === selectedInverseProblem);
    }
  }

  if (!inverseData) {
    drawInverseGeometry(inverseGeoCanvas, null, selectedInverseProblem, { emptyText: t("invLoading"), lang });
    inverseKpis.innerHTML = "";
    inverseProof.textContent = t("invLoading");
    inverseTable.innerHTML = "";
    return;
  }

  const labels = {
    baseline: t("invLegendBase"),
    optimized: t("invLegendOpt"),
    quietZone: t("invQuietZone"),
    selected: t("invSelected"),
    suTraceX: t("invSuTraceX"),
    qzTraceX: t("invQzTraceX"),
  };

  drawInverseGeometry(inverseGeoCanvas, inverseData, selectedInverseProblem, { lang, labels });
  drawOptimizationTrace(inverseTraceCanvas, inverseData, selectedInverseProblem, { lang, labels });

  if (selectedInverseProblem === "seat_uniformity") {
    const su = inverseData.seat_uniformity;
    const imp = su.improvement;
    const gate = su.anti_artifact_gate;
    const con = su.constraints.best;

    const kpis = [
      {
        k: "σ(C80) · dx = " + fmtVal(0.08, 2, lang) + " m",
        v: fmtSigned(imp["reduction_pct_dx0.08"], 2, lang) + " %",
        s: fmtVal(imp["sigma_baseline_dx0.08"], 2, lang) + " → " + fmtVal(imp["sigma_best_dx0.08"], 2, lang) + " dB",
      },
      {
        k: "σ(C80) · dx/2 = " + fmtVal(0.04, 2, lang) + " m",
        v: fmtSigned(imp["reduction_pct_dx0.04"], 2, lang) + " %",
        s: fmtVal(imp["sigma_baseline_dx0.04"], 2, lang) + " → " + fmtVal(imp["sigma_best_dx0.04"], 2, lang) + " dB",
      },
      {
        k: "Ø C80 (dx / dx/2)",
        v: fmtVal(gate["mean_c80_best_dx0.08"], 2, lang) + " / " + fmtVal(gate["mean_c80_best_dx0.04"], 2, lang) + " dB",
        s: "Δ " + fmtVal(gate.mean_c80_abs_diff_db, 3, lang) + " dB (≤ " + fmtVal(1.0, 1, lang) + " dB)",
      },
      {
        k: lang === "de" ? "Fläche / max. Hub" : "Area / Max Deflection",
        v: fmtVal(con.area_m2, 1, lang) + " m²",
        s: fmtSigned(con.area_change_pct, 2, lang) + " % · " + fmtVal(con.max_abs_deflection_m, 2, lang) + " m",
      },
    ];
    inverseKpis.innerHTML = kpis.map((c) =>
      "<div class=\"metric-card\"><div class=\"metric-k\">" + c.k + "</div><div class=\"metric-v\">" + c.v + "</div><div class=\"metric-sub\">" + c.s + "</div></div>"
    ).join("");

    const proofConstraints = [
      (lang === "de" ? "Fläche: " : "Area: ") + fmtSigned(con.area_change_pct, 2, lang) + " % (≤ ±5 %)",
      (lang === "de" ? "Segment: " : "Segment: ") + fmtVal(con.min_segment_width_m, 2, lang) + " m (≥ " + fmtVal(con.min_segment_width_required_m, 2, lang) + " m)",
      (lang === "de" ? "Hub: " : "Defl.: ") + fmtVal(con.max_abs_deflection_m, 2, lang) + " m (≤ " + fmtVal(con.max_deflection_allowed_m, 1, lang) + " m)",
      "σ-Diff dx/2: " + fmtVal(gate.sigma_best_rel_diff_pct, 1, lang) + " % (≤ 15 %)",
    ];
    inverseProof.innerHTML =
      "<div class=\"inv-proof-head\"><span class=\"inv-pass-badge\">✓ " + t("invGatePass") + "</span><span>" +
      (lang === "de" ? "2391 FDTD-Läufe · geschlossener Raum (α = 0,12 / 0,30)" : "2,391 FDTD runs · closed hall (α = 0.12 / 0.30)") +
      "</span></div><div class=\"inv-constraints-list\">" +
      proofConstraints.map((x) => "<span>" + x + "</span>").join("") +
      "</div>";

    inverseTableTitle.textContent = t("invTableSeatTitle");
    const head = "<thead><tr><th>" + t("invColPoint") + "</th><th>" + t("invColBase") + " 0,08</th><th>" + t("invColOpt") + " 0,08</th><th>" + t("invColBase") + " 0,04</th><th>" + t("invColOpt") + " 0,04</th></tr></thead>";
    const headLoc = lang === "en" ? head.replaceAll(",", ".") : head;
    const body = "<tbody>" + su.per_seat.map((s) =>
      "<tr><td>" + s.id + "</td><td>" + fmtVal(s["c80_base_dx0.08"], 2, lang) + "</td><td>" +
      fmtVal(s["c80_best_dx0.08"], 2, lang) + "</td><td>" +
      fmtVal(s["c80_base_dx0.04"], 2, lang) + "</td><td>" +
      fmtVal(s["c80_best_dx0.04"], 2, lang) + "</td></tr>"
    ).join("") + "</tbody>";
    inverseTable.innerHTML = headLoc + body;
  } else {
    const qz = inverseData.quiet_zone;
    const gate = qz.anti_artifact_gate;
    const con = qz.constraints;

    const kpis = [
      {
        k: "ΔL_eq · dx = " + fmtVal(0.08, 2, lang) + " m",
        v: fmtSigned(qz.delta_leq["dx0.08_pml10"], 2, lang) + " dB",
        s: "IL " + fmtVal(qz.best.insertion_loss_vs_free_db["dx0.08_pml10"], 2, lang) + " vs. " + fmtVal(qz.baseline.insertion_loss_vs_free_db["dx0.08_pml10"], 2, lang) + " dB",
      },
      {
        k: "ΔL_eq · dx/2 = " + fmtVal(0.04, 2, lang) + " m",
        v: fmtSigned(qz.delta_leq["dx0.04_pml20"], 2, lang) + " dB",
        s: "Δ " + fmtVal(gate.fine_dx_half.abs_diff_to_coarse_db, 2, lang) + " dB (" + fmtVal(gate.fine_dx_half.rel_diff_to_coarse_pct, 2, lang) + " %)",
      },
      {
        k: "ΔL_eq · 2× PML (20)",
        v: fmtSigned(qz.delta_leq["dx0.08_pml20"], 2, lang) + " dB",
        s: "Δ " + fmtVal(gate.double_pml.abs_diff_to_coarse_db, 2, lang) + " dB (" + fmtVal(gate.double_pml.rel_diff_to_coarse_pct, 2, lang) + " %)",
      },
      {
        k: lang === "de" ? "Material / Dicke" : "Length / Thickness",
        v: fmtVal(con.material_length_m, 2, lang) + " m / " + fmtVal(con.thickness_m, 2, lang) + " m",
        s: lang === "de" ? "U-Schirm (schallhart)" : "U-barrier (rigid)",
      },
    ];
    inverseKpis.innerHTML = kpis.map((c) =>
      "<div class=\"metric-card\"><div class=\"metric-k\">" + c.k + "</div><div class=\"metric-v\">" + c.v + "</div><div class=\"metric-sub\">" + c.s + "</div></div>"
    ).join("");

    const proofConstraints = [
      (lang === "de" ? "Budget: " : "Budget: ") + fmtVal(con.material_length_m, 2, lang) + " m ≤ " + fmtVal(con.material_budget_m, 2, lang) + " m",
      (lang === "de" ? "Dicke: " : "Thickness: ") + fmtVal(con.thickness_m, 2, lang) + " m ≥ " + fmtVal(con.min_thickness_m, 2, lang) + " m",
      "Gate: ≥ +3,0 dB".replace(",", lang === "de" ? "," : "."),
      "dx/2 & 2× PML: ≤ 15 %",
    ];
    inverseProof.innerHTML =
      "<div class=\"inv-proof-head\"><span class=\"inv-pass-badge\">✓ " + t("invGatePass") + "</span><span>" +
      (lang === "de" ? "314 FDTD-Läufe · offene PML-Szene (12×8 m)" : "314 FDTD runs · open PML scene (12×8 m)") +
      "</span></div><div class=\"inv-constraints-list\">" +
      proofConstraints.map((x) => "<span>" + x + "</span>").join("") +
      "</div>";

    inverseTableTitle.textContent = t("invTableQuietTitle");
    const head = "<thead><tr><th>" + t("invColPoint") + "</th><th>0,08</th><th>0,04</th><th>2×PML</th><th>IL Opt</th></tr></thead>";
    const headLoc = lang === "en" ? head.replaceAll(",", ".") : head;
    const body = "<tbody>" + qz.per_point.map((pt) =>
      "<tr><td>" + pt.id + "</td><td>" + fmtSigned(pt["delta_leq_db_dx0.08_pml10"], 2, lang) + "</td><td>" +
      fmtSigned(pt["delta_leq_db_dx0.04_pml20"], 2, lang) + "</td><td>" +
      fmtSigned(pt["delta_leq_db_dx0.08_pml20"], 2, lang) + "</td><td>" +
      fmtVal(pt["il_best_vs_free_db_dx0.08_pml10"], 2, lang) + "</td></tr>"
    ).join("") + "</tbody>";
    inverseTable.innerHTML = headLoc + body;
  }
}

function loadInverseDesignIntoLab(problemKey, variant) {
  if (!inverseData) return;
  stopLive();
  cancelRir();

  const built = buildInverseLabGrid(inverseData, problemKey, variant);
  currentGrid = built.grid;
  currentSource = { x: built.source.x, y: built.source.y };
  currentListeners = built.listeners;
  currentReceiver = currentListeners.length > 0
    ? { x: currentListeners[0].x, y: currentListeners[0].y }
    : { x: Math.floor(currentGrid.nx * 0.7), y: Math.floor(currentGrid.ny * 0.5) };
  currentPmlWidth = built.pmlWidth;
  currentF0 = built.f0;
  currentCustomScene = {
    problemKey,
    variant,
    title: built.title,
  };

  durSelect.value = problemKey === "quiet_zone" ? "0.4" : "0.8";

  lastPressure = null;
  lastEnergy = null;
  lastEnergyMax = 0;
  lastRirResult = null;
  liveStepCount = 0;
  activeAudioSlot = "B";
  undoStack.clear();
  updateUndoBtn();

  populateListenerSelect();
  updatePresetSub();
  updateGridMeta();
  if (fieldResult) fieldStale = true;
  fieldHoverCell = null;
  renderMetrics();
  renderPlots();
  renderFieldTab();
  renderAbUi();
  updateAudioIrStatus();
  drawFloorplan();
  setStatus({ kind: "key", key: "invLoadedStatus" });
  computeFullRir();
}

if (invProblemToggle) {
  for (const btn of invProblemToggle.querySelectorAll("[data-inv-prob]")) {
    btn.addEventListener("click", () => {
      selectedInverseProblem = btn.getAttribute("data-inv-prob") || "seat_uniformity";
      renderInverseDesign();
    });
  }
}
if (btnInvLoadBase) {
  btnInvLoadBase.addEventListener("click", () => loadInverseDesignIntoLab(selectedInverseProblem, "baseline"));
}
if (btnInvLoadOpt) {
  btnInvLoadOpt.addEventListener("click", () => loadInverseDesignIntoLab(selectedInverseProblem, "best"));
}

loadInverseDesign("./data/inverse_design.json")
  .then((loaded) => {
    inverseData = loaded;
    renderInverseDesign();
  })
  .catch(() => {
    inverseData = null;
  });


// ---- Phase 5b: Tab 6 — 2D Spatial Field Map & Phased-Array Beamforming ----
const btnComputeField = $("btnComputeField");
const fieldArrayPanel = $("fieldArrayPanel");
const fieldArrElementsEl = $("fieldArrElements");
const fieldArrAxisEl = $("fieldArrAxis");
const fieldArrWindowEl = $("fieldArrWindow");
const fieldSteerSlider = $("fieldSteerSlider");
const fieldSteerVal = $("fieldSteerVal");
const fieldCanvas = $("fieldCanvas");
const fieldColorbar = $("fieldColorbar");
const fieldCbMin = $("fieldCbMin");
const fieldCbMax = $("fieldCbMax");
const fieldHoverBar = $("fieldHoverBar");
const fieldKpis = $("fieldKpis");
const fieldPolarSection = $("fieldPolarSection");
const polarCanvas = $("polarCanvas");
const fieldPolarKpis = $("fieldPolarKpis");

function formatDegSigned(deg) {
  if (deg > 0) return "+" + deg + "\u00b0";
  if (deg < 0) return "\u2212" + Math.abs(deg) + "\u00b0";
  return "0\u00b0";
}

function updateFieldHoverBar() {
  if (!fieldHoverBar) return;
  if (!fieldResult) {
    fieldHoverBar.textContent = t("fieldEmptyHint");
    return;
  }
  if (fieldHoverCell) {
    if (!fieldHoverCell.isAir) {
      fieldHoverBar.textContent =
        "x=" + fmtNum(fieldHoverCell.xMeters, 2, lang) + " m, y=" + fmtNum(fieldHoverCell.yMeters, 2, lang) + " m — " + t("fieldHoverWall");
      return;
    }
    fieldHoverBar.textContent =
      "x=" + fmtNum(fieldHoverCell.xMeters, 2, lang) + " m, y=" + fmtNum(fieldHoverCell.yMeters, 2, lang) + " m | " +
      "Lp " + fmtNum(fieldHoverCell.splDb, 1, lang) + " dB | " +
      "C80 " + fmtNum(fieldHoverCell.c80Db, 1, lang) + " dB | " +
      "D50 " + fmtNum(fieldHoverCell.d50Pct, 0, lang) + " %";
    return;
  }
  fieldHoverBar.textContent = fieldStale ? t("fieldStaleHint") : t("fieldHoverHint");
}

function renderFieldPolar() {
  if (!polarCanvas) return;
  const polarFreq = Math.max(300, Math.min(750, currentF0 || 400));
  const matchesCurrent = Boolean(
    fieldResult &&
    fieldResult.polar &&
    fieldResult.arrayCfg &&
    fieldResult.arrayCfg.numElements === fieldArrElements &&
    fieldResult.arrayCfg.steerDeg === fieldSteerDeg &&
    fieldResult.arrayCfg.window === fieldArrWindow
  );
  const polarResult = matchesCurrent ? fieldResult.polar : null;
  renderPolarDirectivityCanvas(polarCanvas, {
    numElements: fieldArrElements,
    spacingMeters: 0.24,
    steerDeg: fieldSteerDeg,
    window: fieldArrWindow,
    freqHz: polarResult ? polarResult.freqHz : polarFreq,
    polarResult,
    labelAnalytical: t("fieldPolarAnalytical"),
    labelFdtd: t("fieldPolarFdtd"),
  });

  if (fieldPolarKpis) {
    if (polarResult) {
      const sllVal = polarResult.maxSidelobeDb == null || !Number.isFinite(polarResult.maxSidelobeDb)
        ? t("fieldPolarSllNone")
        : fmtNum(polarResult.maxSidelobeDb, 1, lang) + " dB";
      fieldPolarKpis.innerHTML =
        '<div class="metric-card"><div class="metric-label">' + t("fieldPolarPeak") + '</div><div class="metric-value">' + fmtNum(polarResult.measuredPeakDeg, 1, lang) + '°</div></div>' +
        '<div class="metric-card"><div class="metric-label">' + t("fieldPolarBw") + '</div><div class="metric-value">' + fmtNum(polarResult.beamwidth3dBDeg, 1, lang) + '°</div></div>' +
        '<div class="metric-card"><div class="metric-label">' + t("fieldPolarSll") + '</div><div class="metric-value">' + sllVal + '</div></div>' +
        '<div class="metric-card"><div class="metric-label">' + t("fieldPolarCorr") + '</div><div class="metric-value">' + fmtNum(polarResult.correlationR, 3, lang) + '</div></div>';
    } else {
      fieldPolarKpis.innerHTML = "";
    }
  }
}

function renderFieldTab() {
  if (!fieldCanvas) return;
  const isArr = fieldSourceMode === "array";
  if (fieldArrayPanel) fieldArrayPanel.style.display = isArr ? "block" : "none";
  if (fieldPolarSection) fieldPolarSection.style.display = isArr ? "block" : "none";
  if (fieldSteerVal) fieldSteerVal.textContent = formatDegSigned(fieldSteerDeg);
  if (btnComputeField) {
    btnComputeField.disabled = fieldBusy;
    btnComputeField.textContent = fieldBusy ? t("fieldComputing") : t("fieldComputeBtn");
  }

  // Update toggle pills
  for (const b of document.querySelectorAll("[data-field-src]")) {
    b.classList.toggle("active", b.getAttribute("data-field-src") === fieldSourceMode);
  }
  for (const b of document.querySelectorAll("[data-field-layer]")) {
    b.classList.toggle("active", b.getAttribute("data-field-layer") === fieldLayer);
  }

  // Colorbar
  const meta = LAYER_META[fieldLayer] || LAYER_META.spl;
  renderFieldColorbar(fieldColorbar, fieldLayer);
  if (fieldCbMin) fieldCbMin.textContent = fmtNum(meta.min, 0, lang) + " " + meta.unit;
  if (fieldCbMax) fieldCbMax.textContent = (meta.max > 0 && fieldLayer !== "d50" ? "+" : "") + fmtNum(meta.max, 0, lang) + " " + meta.unit;

  // Map canvas
  if (fieldResult) {
    const mat = currentGrid && currentGrid.nx === fieldResult.nx && currentGrid.ny === fieldResult.ny ? currentGrid.mat : null;
    renderFieldMapCanvas(fieldCanvas, fieldResult, {
      layer: fieldLayer,
      mat,
      listener: currentReceiver,
      arrayCfg: fieldResult.arrayCfg,
      hoverCell: fieldHoverCell,
      lang,
    });
    const u = fieldResult.uniformity;
    if (fieldKpis && u) {
      fieldKpis.innerHTML =
        '<div class="metric-card"><div class="metric-label">' + t("fieldKpiSplRange") + '</div><div class="metric-value">' + fmtNum(u.spl.rangeP90P10, 1, lang) + ' dB</div><div class="metric-sub">σ = ' + fmtNum(u.spl.std, 1, lang) + ' dB</div></div>' +
        '<div class="metric-card"><div class="metric-label">' + t("fieldKpiC80Band") + '</div><div class="metric-value">' + fmtNum(u.c80OptimalSharePct, 0, lang) + ' %</div><div class="metric-sub">Med ' + fmtNum(u.c80.median, 1, lang) + ' dB</div></div>' +
        '<div class="metric-card"><div class="metric-label">' + t("fieldKpiD50Band") + '</div><div class="metric-value">' + fmtNum(u.d50SpeechSharePct, 0, lang) + ' %</div><div class="metric-sub">Med ' + fmtNum(u.d50.median, 0, lang) + ' %</div></div>' +
        '<div class="metric-card"><div class="metric-label">' + t("fieldKpiGridTime") + '</div><div class="metric-value">' + fmtNum(fieldResult.elapsedMs / 1000, 2, lang) + ' s</div><div class="metric-sub">' + fieldResult.validAirCells + ' · dx=' + fmtNum(fieldResult.dx, 2, lang) + ' m</div></div>';
    }
  } else {
    const ctx = fieldCanvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#0b1120";
      ctx.fillRect(0, 0, fieldCanvas.width, fieldCanvas.height);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "13px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t("fieldEmptyHint"), fieldCanvas.width * 0.5, fieldCanvas.height * 0.5);
    }
    if (fieldKpis) fieldKpis.innerHTML = "";
  }

  updateFieldHoverBar();
  if (isArr) renderFieldPolar();
}

async function computeFieldMap() {
  if (!currentGrid || fieldBusy) return;
  stopLive();
  fieldBusy = true;
  fieldHoverCell = null;
  setStatus({ kind: "fieldProgress", pct: 0 });
  renderFieldTab();

  // Keep field map responsive (0.35 s covers direct + early 80 ms + room decay in 2D)
  const durationSec = 0.35;
  const f0 = Math.max(250, Math.min(600, currentF0 || 320));
  const arrayOpts = fieldSourceMode === "array" ? {
    numElements: fieldArrElements,
    spacingMeters: 0.24,
    steerDeg: fieldSteerDeg,
    axisAngleDeg: fieldArrAxis,
    window: fieldArrWindow,
  } : null;

  try {
    const job = workerClient.runFieldMap(
      {
        spec: serializeGridSpec(),
        sourceMode: fieldSourceMode,
        src: currentSource,
        arrayOpts,
        durationSec,
        f0,
        waveform: "ricker",
        computePolar: fieldSourceMode === "array",
      },
      {
        onProgress(p) {
          const pct = Math.min(100, Math.round((p.progress || 0) * 100));
          setStatus({ kind: "fieldProgress", pct });
          if (btnComputeField) {
            btnComputeField.textContent = t("fieldComputing") + " " + pct + " %";
          }
        },
      }
    );
    const res = await job.promise;
    fieldResult = res;
    fieldStale = false;
    setStatus({ kind: "fieldDone", elapsedMs: res.elapsedMs, validAirCells: res.validAirCells });
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    if (fieldHoverBar) fieldHoverBar.textContent = "Error: " + msg;
    setStatus({ kind: "error", message: msg });
  } finally {
    fieldBusy = false;
    renderFieldTab();
  }
}

for (const b of document.querySelectorAll("[data-field-src]")) {
  b.addEventListener("click", () => {
    fieldSourceMode = b.getAttribute("data-field-src");
    renderFieldTab();
  });
}
for (const b of document.querySelectorAll("[data-field-layer]")) {
  b.addEventListener("click", () => {
    fieldLayer = b.getAttribute("data-field-layer");
    renderFieldTab();
  });
}
if (btnComputeField) {
  btnComputeField.addEventListener("click", computeFieldMap);
}
if (fieldArrElementsEl) {
  fieldArrElementsEl.addEventListener("change", () => {
    fieldArrElements = parseInt(fieldArrElementsEl.value, 10) || 7;
    renderFieldTab();
  });
}
if (fieldArrAxisEl) {
  fieldArrAxisEl.addEventListener("change", () => {
    fieldArrAxis = parseInt(fieldArrAxisEl.value, 10) || 0;
    renderFieldTab();
  });
}
if (fieldArrWindowEl) {
  fieldArrWindowEl.addEventListener("change", () => {
    fieldArrWindow = fieldArrWindowEl.value === "hann" ? "hann" : "uniform";
    renderFieldTab();
  });
}
if (fieldSteerSlider) {
  fieldSteerSlider.addEventListener("input", () => {
    fieldSteerDeg = parseInt(fieldSteerSlider.value, 10) || 0;
    renderFieldTab();
  });
}
if (fieldCanvas) {
  const handleFieldPointer = (ev) => {
    if (!fieldResult || !fieldCanvas._fieldLayout) return;
    const rect = fieldCanvas.getBoundingClientRect();
    const cx = ((ev.clientX - rect.left) / rect.width) * fieldCanvas.width;
    const cy = ((ev.clientY - rect.top) / rect.height) * fieldCanvas.height;
    const { ox, oy, scale, nx, ny } = fieldCanvas._fieldLayout;
    const i = Math.floor((cx - ox) / scale);
    const j = Math.floor((cy - oy) / scale);
    if (i >= 0 && i < nx && j >= 0 && j < ny) {
      fieldHoverCell = sampleFieldCell(fieldResult, i, j);
      renderFieldTab();
    }
  };
  fieldCanvas.addEventListener("mousemove", handleFieldPointer);
  fieldCanvas.addEventListener("click", handleFieldPointer);
  fieldCanvas.addEventListener("mouseleave", () => {
    if (fieldHoverCell) {
      fieldHoverCell = null;
      renderFieldTab();
    }
  });
}


// ---- Phase 6b: Tab 7 — Acoustic Time-Reversal Mirror (TRM) ----
const trSceneSelect = $("trSceneSelect");
const trMirrorSelect = $("trMirrorSelect");
const trDualFocusEl = $("trDualFocus");
const trDualLabel = $("trDualLabel");
const btnRunTr = $("btnRunTr");
const trCanvas = $("trCanvas");
const trTraceCanvas = $("trTraceCanvas");
const btnTrPlay = $("btnTrPlay");
const btnTrFocus = $("btnTrFocus");
const trPhaseBadge = $("trPhaseBadge");
const trViewToggle = $("trViewToggle");
const trScrubber = $("trScrubber");
const trFrameLabel = $("trFrameLabel");
const trKpis = $("trKpis");

function fmtSignedDb(val, digits = 1) {
  if (val == null || !Number.isFinite(val)) return "—";
  const prefix = val > 0 ? "+" : "";
  return prefix + fmtNum(val, digits, lang) + " dB";
}

function stopTrPlayback() {
  if (trPlayTimer !== null) {
    clearInterval(trPlayTimer);
    trPlayTimer = null;
  }
  trPlaying = false;
  if (btnTrPlay) btnTrPlay.textContent = t("trPlayBtn");
}

function startTrPlayback() {
  if (!trResult || !trResult.frames || trResult.frames.length === 0) return;
  trShowBaseline = false;
  if (trFrameIdx >= trResult.frames.length - 1) trFrameIdx = 0;
  trPlaying = true;
  if (btnTrPlay) btnTrPlay.textContent = t("trPauseBtn");
  if (trPlayTimer !== null) clearInterval(trPlayTimer);
  trPlayTimer = setInterval(() => {
    if (!trResult || !trResult.frames || trResult.frames.length === 0) {
      stopTrPlayback();
      return;
    }
    trFrameIdx++;
    if (trFrameIdx >= trResult.frames.length) {
      trFrameIdx = trResult.focusFrameIndex >= 0 ? trResult.focusFrameIndex : trResult.frames.length - 1;
      stopTrPlayback();
    }
    renderTrTab();
  }, 150);
  renderTrTab();
}

function renderTrTab() {
  if (!trCanvas) return;

  // Update mode pills & controls
  for (const b of document.querySelectorAll("[data-tr-mode]")) {
    b.classList.toggle("active", b.getAttribute("data-tr-mode") === trMode);
  }
  const dualDisabled = trMode === "compare_das";
  if (trDualFocusEl) {
    trDualFocusEl.disabled = dualDisabled;
    trDualFocusEl.checked = !dualDisabled && trDualFocus;
  }
  if (trDualLabel) trDualLabel.classList.toggle("disabled", dualDisabled);
  if (btnRunTr) {
    btnRunTr.disabled = trBusy;
    btnRunTr.textContent = trBusy ? t("trRunning") : t("trRunBtn");
  }

  const hasRes = Boolean(trResult && trResult.frames && trResult.frames.length > 0);
  const hasBase = Boolean(trResult && trResult.baseline);
  if (btnTrPlay) {
    btnTrPlay.disabled = !hasRes || trBusy;
    btnTrPlay.textContent = trPlaying ? t("trPauseBtn") : t("trPlayBtn");
  }
  if (btnTrFocus) btnTrFocus.disabled = !hasRes || trBusy;
  if (trViewToggle) {
    trViewToggle.style.display = hasBase ? "inline-flex" : "none";
    for (const b of trViewToggle.querySelectorAll("[data-tr-view]")) {
      const wantDas = b.getAttribute("data-tr-view") === "das";
      b.classList.toggle("active", wantDas === trShowBaseline);
    }
  }

  if (hasRes) {
    const nFrames = trResult.frames.length;
    trFrameIdx = Math.max(0, Math.min(nFrames - 1, trFrameIdx));
    if (trScrubber) {
      trScrubber.disabled = false;
      trScrubber.min = "0";
      trScrubber.max = String(nFrames - 1);
      trScrubber.value = String(trFrameIdx);
    }
    if (trFrameLabel) trFrameLabel.textContent = (trFrameIdx + 1) + " / " + nFrames;

    const activeFrame = trResult.frames[trFrameIdx];
    const showDas = trShowBaseline && hasBase;

    if (trPhaseBadge) {
      if (showDas) {
        trPhaseBadge.textContent = t("trPhaseDas") + " · " + fmtNum(trResult.baseline.focalTimeSec * 1000, 1, lang) + " ms";
      } else {
        const phKey = activeFrame.phase === "forward" ? "trPhaseForward" : activeFrame.phase === "focus" ? "trPhaseFocus" : "trPhaseBackward";
        trPhaseBadge.textContent = t(phKey) + " · " + fmtNum(activeFrame.timeSec * 1000, 1, lang) + " ms";
      }
    }

    renderTrWavefield(trCanvas, trResult, {
      frameIndex: trFrameIdx,
      showBaseline: showDas,
      lang,
    });

    const traceTimeSec = showDas
      ? trResult.baseline.focalTimeSec
      : (activeFrame.phase === "forward" ? null : activeFrame.timeSec);
    renderTrTrace(trTraceCanvas, trResult, {
      activeTimeSec: traceTimeSec,
      showBaseline: showDas,
      lang,
    });

    // KPIs
    if (trKpis && trResult.metrics) {
      const m = showDas ? trResult.baseline.metrics : trResult.metrics;
      const trM = trResult.metrics;
      let html =
        '<div class="metric-card"><div class="metric-label">' + t("trKpiGain") + '</div><div class="metric-value">' + fmtSignedDb(m.focalGainVsMedianDb, 1) + '</div><div class="metric-sub">' + (showDas ? "Delay-and-Sum" : (trResult.mode === "one_bit" ? "1-Bit TRM" : "TRM")) + '</div></div>' +
        '<div class="metric-card"><div class="metric-label">' + t("trKpiPsr") + '</div><div class="metric-value">' + fmtSignedDb(m.peakToSidelobeDb, 1) + '</div><div class="metric-sub">M = ' + trResult.mirror.length + ' · ' + Math.round(trResult.freqHz) + ' Hz</div></div>' +
        '<div class="metric-card"><div class="metric-label">' + t("trKpiFwhm") + '</div><div class="metric-value">' + fmtNum(m.fwhmLambda, 2, lang) + ' λ</div><div class="metric-sub">' + fmtNum(m.fwhmMeanMeters, 2, lang) + ' m (λ=' + fmtNum(m.lambdaMeters, 2, lang) + ' m)</div></div>' +
        '<div class="metric-card"><div class="metric-label">' + t("trKpiTempComp") + '</div><div class="metric-value">' + fmtSignedDb(m.temporalCompressionDb, 1) + '</div><div class="metric-sub">t_focus = ' + fmtNum((showDas ? trResult.baseline.focalTimeSec : trResult.focalTimeSec) * 1000, 1, lang) + ' ms</div></div>' +
        '<div class="metric-card"><div class="metric-label">' + t("trKpiError") + '</div><div class="metric-value">' + fmtNum(m.maxCell.distMeters, 2, lang) + ' m</div><div class="metric-sub">' + fmtNum(m.maxCell.distCells, 1, lang) + ' ' + t("trUnitCells") + '</div></div>';

      if (hasBase) {
        const dGain = trM.focalGainVsMedianDb - trResult.baseline.metrics.focalGainVsMedianDb;
        const dPsr = trM.peakToSidelobeDb - trResult.baseline.metrics.peakToSidelobeDb;
        html +=
          '<div class="metric-card"><div class="metric-label">' + t("trKpiDeltaDas") + '</div><div class="metric-value">' + fmtSignedDb(dGain, 1) + '</div><div class="metric-sub">ΔPSR ' + fmtSignedDb(dPsr, 1) + '</div></div>';
      }
      trKpis.innerHTML = html;
    }
  } else {
    if (trScrubber) {
      trScrubber.disabled = true;
      trScrubber.max = "0";
      trScrubber.value = "0";
    }
    if (trFrameLabel) trFrameLabel.textContent = "0 / 0";
    if (trPhaseBadge) trPhaseBadge.textContent = "—";
    const ctx = trCanvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#0b1120";
      ctx.fillRect(0, 0, trCanvas.width, trCanvas.height);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "13px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t("trEmptyHint"), trCanvas.width * 0.5, trCanvas.height * 0.5);
    }
    if (trTraceCanvas) {
      const tctx = trTraceCanvas.getContext("2d");
      if (tctx) {
        tctx.fillStyle = "#0b1120";
        tctx.fillRect(0, 0, trTraceCanvas.width, trTraceCanvas.height);
      }
    }
    if (trKpis) trKpis.innerHTML = "";
  }
}

async function runTimeReversal() {
  if (trBusy) return;
  stopLive();
  stopTrPlayback();
  trBusy = true;
  trShowBaseline = false;
  setStatus({ kind: "trProgress", pct: 0 });
  renderTrTab();

  const params = {
    sceneId: trSceneId,
    mode: trMode,
    dualFocus: trDualFocus && trMode !== "compare_das",
    mirrorCount: trMirrorCount,
    freqHz: 900.0,
    durationSec: 0.055,
  };
  if (trSceneId === "current_room" && currentGrid) {
    params.spec = serializeGridSpec();
    params.target = currentReceiver;
  }

  try {
    const job = workerClient.runTimeReversal(params, {
      onProgress(p) {
        const pct = Math.min(100, Math.round(p.pct || 0));
        setStatus({ kind: "trProgress", pct });
        if (btnRunTr) btnRunTr.textContent = t("trRunning") + " " + pct + " %";
      },
    });
    const res = await job.promise;
    trResult = res;
    trFrameIdx = res.focusFrameIndex >= 0 ? res.focusFrameIndex : Math.max(0, (res.frames ? res.frames.length : 1) - 1);
    setStatus({
      kind: "trDone",
      elapsedMs: res.elapsedMs,
      gainDb: res.metrics ? res.metrics.focalGainVsMedianDb : 0,
    });
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    setStatus({ kind: "error", message: msg });
  } finally {
    trBusy = false;
    renderTrTab();
  }
}

if (trSceneSelect) {
  trSceneSelect.addEventListener("change", () => {
    trSceneId = trSceneSelect.value;
    renderTrTab();
  });
}
if (trMirrorSelect) {
  trMirrorSelect.addEventListener("change", () => {
    trMirrorCount = parseInt(trMirrorSelect.value, 10) || 16;
    renderTrTab();
  });
}
for (const b of document.querySelectorAll("[data-tr-mode]")) {
  b.addEventListener("click", () => {
    trMode = b.getAttribute("data-tr-mode");
    renderTrTab();
  });
}
if (trDualFocusEl) {
  trDualFocusEl.addEventListener("change", () => {
    trDualFocus = Boolean(trDualFocusEl.checked);
    renderTrTab();
  });
}
if (btnRunTr) {
  btnRunTr.addEventListener("click", runTimeReversal);
}
if (btnTrPlay) {
  btnTrPlay.addEventListener("click", () => {
    if (trPlaying) stopTrPlayback();
    else startTrPlayback();
  });
}
if (btnTrFocus) {
  btnTrFocus.addEventListener("click", () => {
    if (!trResult) return;
    stopTrPlayback();
    trShowBaseline = false;
    trFrameIdx = trResult.focusFrameIndex >= 0 ? trResult.focusFrameIndex : trResult.frames.length - 1;
    renderTrTab();
  });
}
if (trScrubber) {
  trScrubber.addEventListener("input", () => {
    stopTrPlayback();
    trShowBaseline = false;
    trFrameIdx = parseInt(trScrubber.value, 10) || 0;
    renderTrTab();
  });
}
if (trViewToggle) {
  for (const b of trViewToggle.querySelectorAll("[data-tr-view]")) {
    b.addEventListener("click", () => {
      stopTrPlayback();
      trShowBaseline = b.getAttribute("data-tr-view") === "das";
      renderTrTab();
    });
  }
}

window.__HALLWERK__ = {
  getState: () => ({
    lang,
    presetId: currentPresetId,
    viewMode,
    editTool,
    liveRunning,
    liveStepCount,
    hasRir: Boolean(lastRirResult),
    iso3382: lastRirResult ? lastRirResult.iso3382 : null,
    audioStatus: audioEngine.getStatus(),
    modeAtlasLoaded: Boolean(modeAtlas),
    selectedModeIdx,
    modeCount: modeAtlas && modeAtlas.byId[currentPresetId] ? modeAtlas.byId[currentPresetId].modes.length : 0,
    hasRefA: Boolean(refSnapshotA),
    refALabel: refSnapshotA ? refALabel(refSnapshotA) : null,
    statusKind: statusState ? statusState.kind : null,
    activeAudioSlot,
    isMetaPreset: isMetaPresetActive(),
    metaCompareBusy,
    refAMetaRef: refSnapshotA && refSnapshotA.labelMeta ? (refSnapshotA.labelMeta.metaRef || null) : null,
    rirSteps: lastRirResult ? lastRirResult.steps : null,
    rirDx: lastRirResult ? lastRirResult.dx : null,
    refASteps: refSnapshotA ? refSnapshotA.steps : null,
    gridDx: currentGrid ? currentGrid.dx : null,
    undoDepth: undoStack.size(),
    inverseLoaded: Boolean(inverseData),
    selectedInverseProblem,
    activeCustomScene: currentCustomScene ? (currentCustomScene.problemKey + ":" + currentCustomScene.variant) : null,
    activeTab,
    listenerIndex: currentListenerIdx(),
    permalinkHash: window.location.hash,
    canExport: Boolean(lastRirResult && lastRirResult.rir && lastRirResult.rir.length),
    hasFieldMap: Boolean(fieldResult),
    fieldBusy,
    fieldStale,
    fieldLayer,
    fieldSourceMode,
    fieldSteerDeg,
    fieldElements: fieldArrElements,
    fieldWindow: fieldArrWindow,
    fieldUniformity: fieldResult ? fieldResult.uniformity : null,
    fieldPolar: fieldResult ? fieldResult.polar : null,
    hasTrResult: Boolean(trResult),
    trBusy,
    trSceneId,
    trMode,
    trMirrorCount,
    trDualFocus,
    trShowBaseline,
    trFrameIdx,
    trFrameCount: trResult && trResult.frames ? trResult.frames.length : 0,
    trFocusFrameIdx: trResult ? trResult.focusFrameIndex : -1,
    trMetrics: trResult ? trResult.metrics : null,
    trBaselineMetrics: trResult && trResult.baseline ? trResult.baseline.metrics : null,
  }),
};

// Boot
applyLanguage();
applyPermalinkFromLocation();
