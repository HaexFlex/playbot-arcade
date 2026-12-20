/**
* Trommelklang Phase 5a/Chunk 5 — Browser UI for the Isospectral Twin Explorer,
* modal audio (Klangwerk Phase 4 modal_synth.mjs) and the preregistered ABX blind test
* (abx_engine.mjs). Lazy-loads ./data/index.json and ./data/pairs/<id>.json.
*/
import {
I18N,
normalizeLang,
fmtNum,
fmtSci,
decodeDrumMask,
decodeDrumModeField,
extractNodalCrossings,
groupTransplantationRules,
formatTransplantationFormula,
computeHitExcitation,
comparePairSpectra,
buildPairCatalog,
catalogEntryName,
describeAbxResult,
mergeNeumannPair,
summarizeWeylComparison,
} from "./explorer_core.mjs";
import { createModalSynth } from "./modal_synth.mjs";
import {
buildWaveBasis,
computeHitCoefficients,
computeWaveExcitationProfile,
evaluateWaveField,
findDefaultHitPoint,
gridToWorld,
} from "./wave_sim.mjs";
import { createAbxSession, PREREGISTRATION } from "./abx_engine.mjs";
import {
INVERSE_I18N,
FAMILY_LABELS,
getCell,
buildMatrix,
summarizeNullFinding,
filterAndSortPolygons,
formatFamilyLabel,
} from "./inverse_lab.mjs";
import {
DRAW_I18N,
DRAW_PRESETS,
solveCustomDrum,
buildDrumFromSolution,
} from "./draw_drum.mjs";
import { pointInPolygon } from "./js_solver_spike.mjs";
import {
ROBIN_PAIR_ORDER,
ROBIN_PAIR_META,
ROBIN_I18N,
formatAlphaLabel,
eigsToModalDrum,
compareRobinRow,
summarizeBellCurve,
comparePerturbRow,
} from "./robin_lab.mjs";

const synth = createModalSynth({ maxVoices: 4, targetRms: 0.12 });

const state = {
lang: normalizeLang(localStorage.getItem("playbot-lang") || "de-CH"),
index: null,
catalog: [],
pairCache: new Map(),
neumannCache: new Map(),
maskCache: new WeakMap(),
bc: "dirichlet",
dirichletPair: null,
pair: null,
lastConfirmedId: null,
obstruction: false,
view: "explorer",
modeIdx: 0, // 0..15 for Chladni
showChladni: true,
showTiles: false,
showHits: true,
selectedHit: { drumIdx: 0, hitIdx: 0 },
selectedTargetTile: null,
mallet: "medium",
muted: false,
volume: 0.5,
audioAvailable: true,
lastStrike: null,
prewarmed: new Set(),
abx: null, // { session, seed, pairId, heardA, heardX, playing, result }
bench: null,
robinData: null,
robin: {
pairId: "7_1",
alphaIdx: 5, // alpha = 5 (peak for 7_1)
metric: "cents", // "cents" | "rel"
perturbMode: "nonuniform", // "nonuniform" | "vertex"
perturbIdx: 2, // d_alpha = 0.5 (20.7 cents)
},
inv: {
subset: "all",
method: "primary",
metric: "C",
selectedN: 200,
selectedSigma: 0,
nKey: "est_200",
family: "all",
sortBy: "absErrC",
},
draw: {
preset: "l_shape",
poly: DRAW_PRESETS.l_shape.map(([x, y]) => [x, y]),
hitPoint: null,
selectedVertex: 0,
draggingVertex: -1,
tool: "edit", // "edit" | "strike"
modeIdx: 0,
solution: null,
errorCode: null,
errorDetail: "",
viewBox: [-0.3, -0.3, 2.3, 2.3],
},
};

const $ = (id) => document.getElementById(id);

function t(key) {
return (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;
}

function getMask(drum) {
if (!state.maskCache.has(drum)) {
state.maskCache.set(drum, decodeDrumMask(drum));
}
return state.maskCache.get(drum);
}

// ---------------------------------------------------------------- audio

/** Must be called synchronously from a user gesture. Creates the AudioContext lazily. */
function unlockAudio() {
if (!state.audioAvailable) return;
try {
synth.unlock();
} catch (err) {
state.audioAvailable = false;
console.warn("Audio unavailable:", err && err.message);
}
}

function strikeDrum(drumIdx, hitIdx, ev) {
if (!state.pair || state.obstruction) return null;
const drum = state.pair.drums[drumIdx];
if (!drum) return null;
unlockAudio();
let res = null;
try {
res = synth.strike(drum, hitIdx, {
mallet: state.mallet,
eventTimeStamp: ev && typeof ev.timeStamp === "number" ? ev.timeStamp : null,
});
} catch (err) {
console.warn("strike failed:", err && err.message);
}
state.lastStrike = { drumIdx, hitIdx, played: !!(res && res.played) };
return res;
}

function prewarmPair(pair) {
const key = pair ? pair.pair_id + ":" + (pair.bc || "dirichlet") : "";
if (!pair || state.prewarmed.has(key)) return;
state.prewarmed.add(key);
const run = () => {
try {
synth.prewarm(pair.drums, { mallet: state.mallet });
} catch (err) {
console.warn("prewarm failed:", err && err.message);
}
};
if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 800 });
else window.setTimeout(run, 30);
}

function renderAudioControls() {
const muteBtn = $("btn-mute");
muteBtn.textContent = state.muted ? t("audioUnmute") : t("audioMute");
muteBtn.setAttribute("aria-pressed", String(state.muted));
$("t-volume").textContent = t("audioVolume");
$("volume-slider").setAttribute("aria-label", t("audioVolume"));
$("t-mallet").textContent = t("malletLabel");
const names = { soft: t("malletSoft"), medium: t("malletMedium"), hard: t("malletHard") };
document.querySelectorAll(".mallet-btn").forEach((b) => {
const on = b.dataset.mallet === state.mallet;
b.textContent = names[b.dataset.mallet];
b.classList.toggle("active", on);
b.setAttribute("aria-checked", String(on));
});
$("btn-strike-a").textContent = t("strikeA");
$("btn-strike-b").textContent = t("strikeB");

let banner;
if (!state.audioAvailable) banner = t("audioUnavailable");
else if (state.muted) banner = t("audioMutedNote");
else if (synth.unlocked) banner = t("audioOn");
else banner = t("audioIdle");
$("audio-banner").textContent = banner;

let status = t("strikeHint");
if (state.lastStrike && state.pair) {
const d = state.pair.drums[state.lastStrike.drumIdx];
const hp = d.hit_points[state.lastStrike.hitIdx];
const drumName = state.lastStrike.drumIdx === 0 ? t("drumA") : t("drumB");
const hpLabel = hp ? (state.lang === "de-CH" ? hp.label_de : hp.label_en) : "";
status = t("lastStrike") + ": " + drumName + " · #" + (state.lastStrike.hitIdx + 1) + (hpLabel ? " (" + hpLabel + ")" : "");
}
$("strike-status").textContent = status;
}

// ---------------------------------------------------------------- i18n / views

function applyI18n() {
document.documentElement.lang = state.lang;
$("t-title").textContent = t("title");
$("t-subtitle").textContent = t("subtitle");
$("t-pair-label").textContent = t("pairLabel");
$("t-bc-label").textContent = t("bcLabel");
$("btn-bc-dirichlet").textContent = t("bcDirichlet");
$("btn-bc-neumann").textContent = t("bcNeumann");
$("t-weyl-title").textContent = t("weylTitle");
$("t-weyl-hint").textContent = t("weylHint");
$("t-mode-label").textContent = t("modeLabel");
$("t-ov-chladni").textContent = t("overlayChladni");
$("t-ov-tiles").textContent = t("overlayTiles");
$("t-ov-hits").textContent = t("overlayHits");
$("t-hit-title").textContent = t("hitTitle");
$("t-hit-hint").textContent = t("hitHint");
$("t-transp-title").textContent = t("transpTitle");
$("t-transp-hint").textContent = t("transpHint");
$("t-spec-title").textContent = t("spectrumTitle");
$("t-no-chladni").textContent = t("noChladni");
$("th-mode").textContent = t("colMode");
$("th-lama").textContent = t("colLamA");
$("th-lamb").textContent = t("colLamB");
$("th-freq").textContent = t("colFreq");
$("th-diff").textContent = t("colRelDiff");
$("btn-de").classList.toggle("active", state.lang === "de-CH");
$("btn-en").classList.toggle("active", state.lang === "en");
$("tab-explorer").textContent = t("viewExplorer");
$("tab-abx").textContent = t("viewAbx");
$("tab-inverse").textContent = ti("tabInverse");
$("tab-draw").textContent = td("tabDraw");
$("tab-robin").textContent = tr("tabRobin");
$("t-audio-label").textContent = state.lang === "de-CH" ? "Klang" : "Sound";
populatePairSelect();
renderAll();
if (state.view === "inverse") renderInverse();
if (state.view === "draw") renderDraw();
if (state.view === "robin") renderRobin();
}

function ti(key) {
return (INVERSE_I18N[state.lang] && INVERSE_I18N[state.lang][key]) || INVERSE_I18N.en[key] || key;
}

function td(key) {
return (DRAW_I18N[state.lang] && DRAW_I18N[state.lang][key]) || DRAW_I18N.en[key] || key;
}

function tr(key) {
return (ROBIN_I18N[state.lang] && ROBIN_I18N[state.lang][key]) || ROBIN_I18N.en[key] || key;
}

async function ensureRobinData() {
if (state.robinData) return state.robinData;
const resp = await fetch("./data/robin_phase6c.json");
if (!resp.ok) throw new Error("HTTP " + resp.status + " loading robin_phase6c.json");
state.robinData = await resp.json();
return state.robinData;
}

async function ensureBenchmarks() {
if (state.bench) return state.bench;
const resp = await fetch("./data/phase3_benchmarks.json");
if (!resp.ok) throw new Error("HTTP " + resp.status + " loading phase3_benchmarks.json");
state.bench = await resp.json();
return state.bench;
}

function setView(view) {
state.view = view === "abx" ? "abx" : view === "inverse" ? "inverse" : view === "draw" ? "draw" : view === "robin" ? "robin" : "explorer";
$("view-explorer").hidden = state.view !== "explorer";
$("view-abx").hidden = state.view !== "abx";
$("view-inverse").hidden = state.view !== "inverse";
$("view-draw").hidden = state.view !== "draw";
$("view-robin").hidden = state.view !== "robin";
const controlsBar = document.querySelector(".controls-bar");
if (controlsBar) controlsBar.hidden = state.view === "inverse" || state.view === "draw" || state.view === "robin";
$("tab-explorer").classList.toggle("active", state.view === "explorer");
$("tab-abx").classList.toggle("active", state.view === "abx");
$("tab-inverse").classList.toggle("active", state.view === "inverse");
$("tab-draw").classList.toggle("active", state.view === "draw");
$("tab-robin").classList.toggle("active", state.view === "robin");
$("tab-explorer").setAttribute("aria-selected", String(state.view === "explorer"));
$("tab-abx").setAttribute("aria-selected", String(state.view === "abx"));
$("tab-inverse").setAttribute("aria-selected", String(state.view === "inverse"));
$("tab-draw").setAttribute("aria-selected", String(state.view === "draw"));
$("tab-robin").setAttribute("aria-selected", String(state.view === "robin"));
document.querySelectorAll(".explorer-only").forEach((el) => { el.hidden = state.view !== "explorer"; });
if (state.view === "abx") {
ensureAbxSession();
renderAbx();
} else if (state.view === "inverse") {
$("inv-title").textContent = ti("loadingBench");
ensureBenchmarks().then(() => renderInverse()).catch((err) => {
console.error(err);
$("inv-title").textContent = "Error: " + err.message;
});
} else if (state.view === "draw") {
if (!state.draw.solution && !state.draw.errorCode) solveDraw();
renderDraw();
} else if (state.view === "robin") {
$("robin-hero-title").textContent = tr("loading");
ensureRobinData().then(() => renderRobin()).catch((err) => {
console.error(err);
$("robin-hero-title").textContent = tr("loadError") + " (" + err.message + ")";
});
} else {
renderAll();
}
}

function sigmaLabel(s) {
if (s === 0) return ti("sigmaClean");
if (s <= 0.002) return ti("sigmaLow");
return ti("sigmaHigh");
}

function renderInverse() {
const b = state.bench;
if (!b) return;
const inv = state.inv;
$("inv-title").textContent = ti("invTitle");
$("inv-subtitle").textContent = ti("invSubtitle");
$("inv-protocol-badge").textContent = ti("invProtocolLabel");
$("inv-protocol-line").textContent = `Holdout: ${b.holdout_count} (${b.in_distribution_count} ${ti("protocolInDist")} + ${b.held_out_families_count} ${ti("protocolHeldOut")}) · Atlas: ${b.training_atlas_count} · SHA-256: ${b.holdout_sha256.slice(0, 16)}…`;

$("inv-subset-label").textContent = ti("invSubsetLabel");
$("inv-method-label").textContent = ti("invMethodLabel");
$("inv-metric-label").textContent = ti("invMetricLabel");
$("inv-sub-all").textContent = ti("subset_all");
$("inv-sub-in").textContent = ti("subset_in_distribution");
$("inv-sub-ho").textContent = ti("subset_held_out_families");
$("inv-meth-primary").textContent = ti("method_primary");
$("inv-meth-baseline").textContent = ti("method_baseline");
$("inv-met-A").textContent = ti("metric_A");
$("inv-met-L").textContent = ti("metric_L");
$("inv-met-C").textContent = ti("metric_C");
$("inv-met-shape").textContent = ti("metric_shape");

document.querySelectorAll("[data-inv-subset]").forEach((btn) => btn.classList.toggle("active", btn.dataset.invSubset === inv.subset));
document.querySelectorAll("[data-inv-method]").forEach((btn) => btn.classList.toggle("active", btn.dataset.invMethod === inv.method));
document.querySelectorAll("[data-inv-metric]").forEach((btn) => btn.classList.toggle("active", btn.dataset.invMetric === inv.metric));
document.querySelectorAll("[data-inv-nkey]").forEach((btn) => btn.classList.toggle("active", btn.dataset.invNkey === inv.nKey));

// Verdict card
const verd = summarizeNullFinding(b, inv.method, inv.subset, state.lang);
const vCard = $("inv-verdict");
vCard.classList.toggle("pass", verd.pass);
$("inv-verdict-headline").textContent = verd.headline;
const vBadge = $("inv-verdict-badge");
vBadge.textContent = verd.pass ? ti("verdictPassBadge") : ti("verdictNullBadge");
vBadge.className = "badge " + (verd.pass ? "pass" : "null");
$("inv-verdict-body").textContent = verd.body;

// 12-cell matrix
$("inv-matrix-title").textContent = ti("matrixTitle");
$("inv-matrix-hint").textContent = ti("matrixHint");
const rows = buildMatrix(b, inv.method, inv.subset, inv.metric);
const sigmas = b.grid_sigma || [0, 1e-3, 1e-2];
const tbl = $("inv-matrix-table");
tbl.innerHTML = "";
const thead = document.createElement("thead");
const hr = document.createElement("tr");
const corner = document.createElement("th");
corner.className = "row-head";
corner.textContent = "N \\ σ";
hr.appendChild(corner);
for (const s of sigmas) {
const th = document.createElement("th");
th.textContent = sigmaLabel(s);
hr.appendChild(th);
}
thead.appendChild(hr);
tbl.appendChild(thead);

const tbody = document.createElement("tbody");
for (const row of rows) {
const tr = document.createElement("tr");
const rth = document.createElement("th");
rth.className = "row-head";
rth.textContent = "N = " + row.N;
tr.appendChild(rth);
for (const c of row.cells) {
const td = document.createElement("td");
const btn = document.createElement("button");
btn.type = "button";
const isSel = c.N === inv.selectedN && Math.abs(c.sigma - inv.selectedSigma) < 1e-12;
btn.className = `inv-cell-btn tone-${c.tone}${isSel ? " selected" : ""}`;
btn.dataset.cellN = String(c.N);
btn.dataset.cellSigma = String(c.sigma);
let mainTxt = "—";
let subTxt = "";
if (c.sub) {
if (inv.metric === "A") {
mainTxt = fmtNum(c.sub.A.mape_pct, 2, state.lang) + " %";
subTxt = "R² " + fmtNum(c.sub.A.r2, 3, state.lang);
} else if (inv.metric === "L") {
mainTxt = fmtNum(c.sub.L.mape_pct, 2, state.lang) + " %";
subTxt = "R² " + fmtNum(c.sub.L.r2, 3, state.lang);
} else if (inv.metric === "C") {
mainTxt = fmtNum(c.sub.C.median_ae, 4, state.lang);
subTxt = "R² " + fmtNum(c.sub.C.r2, 2, state.lang);
} else if (inv.metric === "shape") {
mainTxt = c.sub.shape ? fmtNum(c.sub.shape.mean_iou, 3, state.lang) : "—";
subTxt = c.sub.shape ? Math.round(c.sub.shape.convexity_accuracy * 100) + ti("convShort") : "";
}
}
btn.innerHTML = `<span class="inv-cell-main">${mainTxt}</span><span class="inv-cell-sub">${subTxt}</span>`;
btn.addEventListener("click", () => {
inv.selectedN = c.N;
inv.selectedSigma = c.sigma;
renderInverse();
});
td.appendChild(btn);
tr.appendChild(td);
}
tbody.appendChild(tr);
}
tbl.appendChild(tbody);

// Selected cell detail strip
const selCell = getCell(b, inv.method, inv.selectedN, inv.selectedSigma);
const selSub = selCell ? selCell[inv.subset] : null;
const baseCell = getCell(b, "baseline", inv.selectedN, inv.selectedSigma);
const baseSub = baseCell ? baseCell[inv.subset] : null;
const detail = $("inv-detail");
if (selSub) {
const convTxt = selSub.shape ? fmtNum(selSub.shape.convexity_accuracy * 100, 1, state.lang) + " %" : "—";
const iouTxt = selSub.shape ? fmtNum(selSub.shape.mean_iou, 3, state.lang) : "—";
const hdTxt = selSub.shape ? fmtNum(selSub.shape.mean_hausdorff, 3, state.lang) : "—";
const cStatus = selSub.C.reliably_audible ? ti("audibleYes") : ti("audibleNo");
const cmpLine = baseSub
? `${ti("baselineCmp")} (N = ${inv.selectedN}, σ = ${sigmaLabel(inv.selectedSigma)}): A ${fmtNum(baseSub.A.mape_pct, 2, state.lang)} % · L ${fmtNum(baseSub.L.mape_pct, 2, state.lang)} % · C MedAE ${fmtNum(baseSub.C.median_ae, 4, state.lang)}`
: ti("noShapeBaseline");
detail.innerHTML = `
<div class="inv-detail-item"><span class="stat-label">${ti("statAMape")}</span><strong>${fmtNum(selSub.A.mape_pct, 2, state.lang)} %</strong></div>
<div class="inv-detail-item"><span class="stat-label">${ti("statLMape")}</span><strong>${fmtNum(selSub.L.mape_pct, 2, state.lang)} %</strong></div>
<div class="inv-detail-item"><span class="stat-label">${ti("statCMedAE")}</span><strong>${fmtNum(selSub.C.median_ae, 4, state.lang)} / ${fmtNum(selSub.C.r2, 3, state.lang)}</strong><div class="hint">${cStatus}</div></div>
<div class="inv-detail-item"><span class="stat-label">${ti("statConv")}</span><strong>${convTxt}</strong></div>
<div class="inv-detail-item"><span class="stat-label">${ti("statIoU")}</span><strong>${iouTxt}</strong></div>
<div class="inv-detail-item"><span class="stat-label">${ti("statHausdorff")}</span><strong>${hdTxt}</strong></div>
<div class="inv-detail-cmp">${cmpLine}</div>
`;
}

// Scatter / parity plot
$("inv-scatter-title").textContent = ti("scatterTitle");
$("inv-scatter-hint").textContent = ti("scatterHint");
drawInverseScatter(b);

// Per-polygon inspector
$("inv-poly-title").textContent = ti("polyTitle");
$("inv-poly-family-label").textContent = ti("polyFamilyLabel");
$("inv-poly-sort-label").textContent = ti("polySortLabel");
$("inv-th-id").textContent = ti("colId");
$("inv-th-family").textContent = ti("colFamily");
$("inv-th-group").textContent = ti("colGroup");
$("inv-th-a").textContent = ti("colA");
$("inv-th-l").textContent = ti("colL");
$("inv-th-c").textContent = ti("colC");
$("inv-th-iou").textContent = ti("colIoU");

const famSel = $("inv-family-select");
const fams = Object.keys(FAMILY_LABELS[state.lang] || FAMILY_LABELS.en);
famSel.innerHTML = "";
for (const fk of fams) {
const opt = document.createElement("option");
opt.value = fk;
opt.textContent = formatFamilyLabel(fk, state.lang);
famSel.appendChild(opt);
}
famSel.value = inv.family;

const sortSel = $("inv-sort-select");
const sortKeys = ["absErrC", "relErrA", "relErrL", "iouAsc", "id"];
sortSel.innerHTML = "";
for (const sk of sortKeys) {
const opt = document.createElement("option");
opt.value = sk;
opt.textContent = ti("sort_" + sk);
sortSel.appendChild(opt);
}
sortSel.value = inv.sortBy;

const polyRows = filterAndSortPolygons(b, {
subset: inv.subset,
family: inv.family,
sortBy: inv.sortBy,
nKey: inv.nKey,
});
const pBody = $("inv-poly-body");
pBody.innerHTML = "";
for (const r of polyRows) {
const tr = document.createElement("tr");
const cClass = r.absErrC > 0.15 ? "err-hi" : "err-ok";
const grp = r.is_held_out_family ? ti("groupHeldOut") : ti("groupInDist");
tr.innerHTML = `
<td><strong>${r.id}</strong></td>
<td>${formatFamilyLabel(r.family, state.lang)}</td>
<td>${grp}</td>
<td>${fmtNum(r.true_A, 3, state.lang)} → ${fmtNum(r.est.A, 3, state.lang)} (${fmtNum(r.relErrA, 2, state.lang)}%)</td>
<td>${fmtNum(r.true_L, 2, state.lang)} → ${fmtNum(r.est.L, 2, state.lang)} (${fmtNum(r.relErrL, 2, state.lang)}%)</td>
<td class="${cClass}">${fmtNum(r.true_C, 3, state.lang)} → ${fmtNum(r.est.C, 3, state.lang)} (|Δ|=${fmtNum(r.absErrC, 3, state.lang)})</td>
<td>${fmtNum(r.iou_200, 3, state.lang)}</td>
`;
pBody.appendChild(tr);
}
}

function drawInverseScatter(bench) {
const canvas = $("inv-scatter");
if (!canvas) return;
const ctx = canvas.getContext("2d");
const W = canvas.width;
const H = canvas.height;
ctx.clearRect(0, 0, W, H);
ctx.fillStyle = "#ffffff";
ctx.fillRect(0, 0, W, H);

const inv = state.inv;
const plotMetric = inv.metric === "shape" ? "C" : inv.metric;
const trueKey = "true_" + plotMetric;
const pts = (bench.per_polygon_clean || []).map((p) => {
const estObj = p[inv.nKey] || p.est_200;
return {
id: p.id,
heldOut: p.is_held_out_family,
x: p[trueKey],
y: estObj[plotMetric],
};
});

const pad = { l: 54, r: 20, t: 24, b: 42 };
const pw = W - pad.l - pad.r;
const ph = H - pad.t - pad.b;

const xs = pts.map((p) => p.x);
const ys = pts.map((p) => p.y);
let vmin = Math.min(...xs, ...ys);
let vmax = Math.max(...xs, ...ys);
const span = Math.max(0.1, vmax - vmin);
vmin -= span * 0.08;
vmax += span * 0.08;

const sx = (v) => pad.l + ((v - vmin) / (vmax - vmin)) * pw;
const sy = (v) => pad.t + ph - ((v - vmin) / (vmax - vmin)) * ph;

// Grid & axes
ctx.strokeStyle = "#e7e2d6";
ctx.lineWidth = 1;
for (let i = 0; i <= 4; i++) {
const frac = i / 4;
const gx = pad.l + frac * pw;
const gy = pad.t + frac * ph;
ctx.beginPath(); ctx.moveTo(gx, pad.t); ctx.lineTo(gx, pad.t + ph); ctx.stroke();
ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(pad.l + pw, gy); ctx.stroke();
}

// y = x diagonal
ctx.save();
ctx.strokeStyle = "#7a8290";
ctx.setLineDash([5, 4]);
ctx.lineWidth = 1.5;
ctx.beginPath();
ctx.moveTo(sx(vmin), sy(vmin));
ctx.lineTo(sx(vmax), sy(vmax));
ctx.stroke();
ctx.restore();

// Points
for (const p of pts) {
const cx = sx(p.x);
const cy = sy(p.y);
ctx.beginPath();
ctx.arc(cx, cy, p.heldOut ? 5.2 : 4.5, 0, Math.PI * 2);
ctx.fillStyle = p.heldOut ? "rgba(200, 75, 49, 0.85)" : "rgba(39, 93, 173, 0.85)";
ctx.fill();
ctx.strokeStyle = "#fff";
ctx.lineWidth = 1.2;
ctx.stroke();
}

// Axis labels
ctx.fillStyle = "#5a6475";
ctx.font = "12px -apple-system, BlinkMacSystemFont, sans-serif";
ctx.textAlign = "center";
ctx.fillText(`${ti("scatterAxisTrue")} ${plotMetric}`, pad.l + pw / 2, H - 10);
ctx.save();
ctx.translate(15, pad.t + ph / 2);
ctx.rotate(-Math.PI / 2);
ctx.fillText(`${ti("scatterAxisEst")} ${plotMetric} (${inv.nKey === "est_50" ? "N=50" : "N=200"})`, 0, 0);
ctx.restore();

// Tick min/max
ctx.font = "10px ui-monospace, monospace";
ctx.textAlign = "left";
ctx.fillText(fmtNum(vmin, 2, state.lang), pad.l, H - 24);
ctx.textAlign = "right";
ctx.fillText(fmtNum(vmax, 2, state.lang), pad.l + pw, H - 24);
}

function populatePairSelect() {
if (!state.catalog.length) return;
const sel = $("pair-select");
const prev = sel.value;
sel.innerHTML = "";
for (const p of state.catalog) {
const opt = document.createElement("option");
opt.value = p.pair_id;
opt.textContent = catalogEntryName(p, state.lang);
sel.appendChild(opt);
}
if (prev && state.catalog.some((p) => p.pair_id === prev)) sel.value = prev;
else if (state.obstruction) sel.value = "13_6";
else if (state.pair) sel.value = state.pair.pair_id;
}

async function fetchPair(entry) {
if (!state.pairCache.has(entry.pair_id)) {
const resp = await fetch("./data/" + entry.file);
if (!resp.ok) throw new Error("HTTP " + resp.status + " loading " + entry.file);
state.pairCache.set(entry.pair_id, await resp.json());
}
return state.pairCache.get(entry.pair_id);
}

async function fetchNeumannPair(pairId) {
if (!state.neumannCache.has(pairId)) {
const file = "neumann/" + pairId + ".json";
const resp = await fetch("./data/" + file);
if (!resp.ok) throw new Error("HTTP " + resp.status + " loading " + file);
state.neumannCache.set(pairId, await resp.json());
}
return state.neumannCache.get(pairId);
}

function renderBcToggle() {
document.querySelectorAll(".bc-btn").forEach((b) => {
const on = b.dataset.bc === state.bc;
b.classList.toggle("active", on);
b.setAttribute("aria-checked", String(on));
});
}

async function applyActivePair(dirichletPair, pairChanged) {
let activePair = dirichletPair;
if (state.bc === "neumann") {
const np = await fetchNeumannPair(dirichletPair.pair_id);
activePair = mergeNeumannPair(dirichletPair, np);
}
state.dirichletPair = dirichletPair;
state.pair = activePair;
state.obstruction = false;
state.lastConfirmedId = dirichletPair.pair_id;

const maxChladni = activePair.drums[0].modes.filter((m) => m.chladni).length;
$("mode-slider").max = String(Math.max(1, maxChladni));
if (state.modeIdx >= maxChladni) {
state.modeIdx = Math.max(0, maxChladni - 1);
$("mode-slider").value = String(state.modeIdx + 1);
}
if (pairChanged) {
state.selectedHit = { drumIdx: 0, hitIdx: 0 };
state.lastStrike = null;
}
const rulesMap = groupTransplantationRules(activePair.transplantation);
if (pairChanged || !state.selectedTargetTile || !rulesMap.has(state.selectedTargetTile)) {
state.selectedTargetTile = rulesMap.size > 0 ? [...rulesMap.keys()][0] : null;
}
prewarmPair(activePair);
}

async function setBoundaryCondition(bc) {
const next = bc === "neumann" ? "neumann" : "dirichlet";
if (next === state.bc) return;
state.bc = next;
renderBcToggle();
if (state.dirichletPair && !state.obstruction) {
await applyActivePair(state.dirichletPair, false);
renderAll();
}
}

async function loadPair(pairId) {
const entry = state.catalog.find((p) => p.pair_id === pairId)
|| state.catalog.find((p) => p.confirmed);
if (!entry) return;
$("pair-select").value = entry.pair_id;

if (!entry.confirmed) {
// Honest obstruction entry (13_6): show the explanation card, keep last confirmed pair in memory.
state.obstruction = true;
state.lastStrike = null;
renderAll();
if (state.view === "abx") renderAbx();
return;
}

const dirichletPair = await fetchPair(entry);
const changed = !state.dirichletPair || state.dirichletPair.pair_id !== dirichletPair.pair_id;
await applyActivePair(dirichletPair, changed);
if (changed && state.abx) state.abx = null; // new pair -> fresh blind test session
if (state.view === "abx") ensureAbxSession();
renderAll();
if (state.view === "abx") renderAbx();
}

// ---------------------------------------------------------------- drawing

function makeTransform(bbox, width, height, pad = 28) {
const [xMin, xMax, yMin, yMax] = bbox;
const dx = Math.max(xMax - xMin, 1e-6);
const dy = Math.max(yMax - yMin, 1e-6);
const scale = Math.min((width - 2 * pad) / dx, (height - 2 * pad) / dy);
const ox = (width - dx * scale) / 2 - xMin * scale;
const oy = (height + dy * scale) / 2 + yMin * scale;
return {
toScreen: (x, y) => [ox + x * scale, oy - y * scale],
scale,
};
}

function colorForValue(normVal) {
// Diverging terracotta (+1) <-> cream (0) <-> indigo (-1)
const v = Math.max(-1, Math.min(1, normVal));
if (v >= 0) {
const r = Math.round(251 + (200 - 251) * v);
const g = Math.round(250 + (75 - 250) * v);
const b = Math.round(247 + (49 - 247) * v);
return [r, g, b];
}
const a = -v;
const r = Math.round(251 + (39 - 251) * a);
const g = Math.round(250 + (93 - 250) * a);
const b = Math.round(247 + (173 - 247) * a);
return [r, g, b];
}

function drawDrum(canvas, drum, drumIdx) {
const dpr = Math.min(window.devicePixelRatio || 1, 2);
const rect = canvas.getBoundingClientRect();
const w = Math.max(240, Math.round(rect.width || 420));
const h = Math.max(240, Math.round(rect.height || 420));
if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
canvas.width = Math.round(w * dpr);
canvas.height = Math.round(h * dpr);
}
const ctx = canvas.getContext("2d");
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
ctx.clearRect(0, 0, w, h);

const bbox = drum.chladni_grid.bbox;
const tf = makeTransform(bbox, w, h, 26);

// 1. Chladni heatmap + nodal zero-crossings
if (state.showChladni) {
const field = decodeDrumModeField(drum, state.modeIdx, getMask(drum));
if (field) {
const [xMin, xMax, yMin, yMax] = field.bbox;
const cellW = (xMax - xMin) / (field.nx - 1);
const cellH = (yMax - yMin) / (field.ny - 1);
const pw = Math.ceil(cellW * tf.scale) + 1;
const ph = Math.ceil(cellH * tf.scale) + 1;
ctx.save();
if (drum.polygon && drum.polygon.length >= 3) {
ctx.beginPath();
drum.polygon.forEach(([px, py], k) => {
const [psx, psy] = tf.toScreen(px, py);
if (k === 0) ctx.moveTo(psx, psy);
else ctx.lineTo(psx, psy);
});
ctx.closePath();
ctx.clip();
}
for (let j = 0; j < field.ny; j++) {
const y = yMin + j * cellH;
for (let i = 0; i < field.nx; i++) {
const idx = j * field.nx + i;
if (!field.mask[idx]) continue;
const x = xMin + i * cellW;
const [sx, sy] = tf.toScreen(x, y);
const [r, g, b] = colorForValue(field.values[idx] / field.maxAbs);
ctx.fillStyle = "rgb(" + r + "," + g + "," + b + ")";
ctx.fillRect(sx - pw / 2, sy - ph / 2, pw, ph);
}
}
// Nodal lines (phi = 0)
const segs = extractNodalCrossings(field);
ctx.strokeStyle = "rgba(255,255,255,0.92)";
ctx.lineWidth = 1.8;
ctx.beginPath();
for (const [x0, y0, x1, y1] of segs) {
const [sx0, sy0] = tf.toScreen(xMin + x0 * cellW, yMin + y0 * cellH);
const [sx1, sy1] = tf.toScreen(xMin + x1 * cellW, yMin + y1 * cellH);
ctx.moveTo(sx0, sy0);
ctx.lineTo(sx1, sy1);
}
ctx.stroke();
ctx.restore();
}
}

// 2. Buser transplantation tiles overlay
const transp = state.pair.transplantation;
if (state.showTiles && transp) {
const tiles = drumIdx === 0 ? transp.tiles_source : transp.tiles_target;
const rulesMap = groupTransplantationRules(transp);
const activeTerms = state.selectedTargetTile ? rulesMap.get(state.selectedTargetTile) || [] : [];
const sourceSign = new Map(activeTerms.map((term) => [term.source, term.sign]));

for (const [tileId, verts] of Object.entries(tiles || {})) {
ctx.beginPath();
verts.forEach(([x, y], k) => {
const [sx, sy] = tf.toScreen(x, y);
if (k === 0) ctx.moveTo(sx, sy);
else ctx.lineTo(sx, sy);
});
ctx.closePath();

let fill = "rgba(24,32,44,0.05)";
let stroke = "rgba(24,32,44,0.45)";
let lw = 1.2;
if (drumIdx === 1 && tileId === state.selectedTargetTile) {
fill = "rgba(181,123,40,0.34)";
stroke = "#8c5b14";
lw = 2.4;
} else if (drumIdx === 0 && sourceSign.has(tileId)) {
const s = sourceSign.get(tileId);
fill = s > 0 ? "rgba(31,122,76,0.32)" : "rgba(200,75,49,0.34)";
stroke = s > 0 ? "#145936" : "#9c2f1a";
lw = 2.2;
}
ctx.fillStyle = fill;
ctx.fill();
ctx.strokeStyle = stroke;
ctx.lineWidth = lw;
ctx.stroke();

const cx = verts.reduce((a, v) => a + v[0], 0) / verts.length;
const cy = verts.reduce((a, v) => a + v[1], 0) / verts.length;
const [scx, scy] = tf.toScreen(cx, cy);
ctx.fillStyle = "#18202c";
ctx.font = "700 12px system-ui, sans-serif";
ctx.textAlign = "center";
ctx.textBaseline = "middle";
const prefix = drumIdx === 0 && sourceSign.has(tileId) ? (sourceSign.get(tileId) > 0 ? "+" : "-") : "";
ctx.fillText(prefix + tileId, scx, scy);
}
}

// 3. Outer polygon boundary
ctx.beginPath();
drum.polygon.forEach(([x, y], k) => {
const [sx, sy] = tf.toScreen(x, y);
if (k === 0) ctx.moveTo(sx, sy);
else ctx.lineTo(sx, sy);
});
ctx.closePath();
ctx.strokeStyle = "#18202c";
ctx.lineWidth = 2.4;
ctx.stroke();

// 4. Hit points
canvas._hitTargets = [];
if (state.showHits) {
drum.hit_points.forEach((hp, idx) => {
const [sx, sy] = tf.toScreen(hp.x, hp.y);
const isSel = state.selectedHit.drumIdx === drumIdx && state.selectedHit.hitIdx === idx;
const r = isSel ? 12 : 9;
ctx.beginPath();
ctx.arc(sx, sy, r, 0, Math.PI * 2);
ctx.fillStyle = isSel ? "#b57b28" : "rgba(255,255,255,0.92)";
ctx.fill();
ctx.lineWidth = isSel ? 2.4 : 1.6;
ctx.strokeStyle = "#18202c";
ctx.stroke();
ctx.fillStyle = isSel ? "#fff" : "#18202c";
ctx.font = "700 10px system-ui, sans-serif";
ctx.textAlign = "center";
ctx.textBaseline = "middle";
ctx.fillText(String(idx + 1), sx, sy + 0.5);
canvas._hitTargets.push({ idx, sx, sy, r: Math.max(r, 18) });
});
}
}

function renderStats() {
const p = state.pair;
const dA = p.drums[0];
const { maxRelDiff } = comparePairSpectra(p);
const transpRes = p.transplantation ? p.transplantation.max_residual : NaN;
const gatePass = p.transplantation ? p.transplantation.gate_pass : true;

const items = [
[t("area"), fmtNum(dA.area, 3, state.lang)],
[t("perimeter"), fmtNum(dA.perimeter, 3, state.lang)],
[t("cornerC"), fmtNum(dA.corner_invariant_C, 4, state.lang)],
[t("maxSpecDiff"), fmtSci(maxRelDiff, 2, state.lang), gatePass ? "pass" : ""],
[t("transpRes"), fmtSci(transpRes, 2, state.lang), gatePass ? "pass" : ""],
[t("accuracyRef"), gatePass ? t("gatePass") : t("gateUnconfirmed"), gatePass ? "pass" : ""],
];

$("stats-strip").innerHTML = items
.map(
([lbl, val, cls = ""]) =>
'<div class="stat-item"><span class="stat-label">' + lbl + '</span><span class="stat-value ' + cls + '">' + val + "</span></div>"
)
.join("");
}

function renderHitPanel() {
if (wave.view === "wave" && ensureWaveBases()) {
$("t-hit-hint").textContent = tw("hitHint");
const prof = computeWaveExcitationProfile(
wave.bases[0],
wave.coeffs[0],
wave.bases[1],
wave.coeffs[1],
waveModeCount(0),
waveModeCount(1)
);
wave.excitation = prof;
if (!prof) return;
const focusIdx = wave.activeDrum === 1 ? 1 : 0;
const focusName = focusIdx === 0 ? t("drumA") : t("drumB");
const fh = wave.hits[focusIdx];
const sep = state.lang === "de-CH" ? " %" : "%";
const diffPct = Math.round(prof.meanAbsDiff * 100);
$("hit-status").innerHTML =
'<span class="badge wave-focus-badge">' + tw("hitFocus") + ": " + focusName + " (" + fmtNum(fh.nx, 2, state.lang) + " / " + fmtNum(fh.ny, 2, state.lang) + ")</span>" +
'<span class="badge">' + tw("hitNodal") + ": A " + prof.nodalCountA + " · B " + prof.nodalCountB + "</span>" +
'<span class="badge">' + tw("hitDiff") + ": " + diffPct + sep + "</span>";
const leg =
'<div class="wave-bar-legend">' +
'<span class="wleg-item' + (focusIdx === 0 ? " is-focus" : "") + '"><i class="wleg-dot dot-a"></i>' + tw("hitLegendA") + "</span>" +
'<span class="wleg-item' + (focusIdx === 1 ? " is-focus" : "") + '"><i class="wleg-dot dot-b"></i>' + tw("hitLegendB") + "</span>" +
'<span class="wleg-item"><i class="wleg-dot dot-nodal"></i>' + tw("hitNodalTag") + "</span>" +
"</div>";
const rowsHtml = prof.rows
.map((r) => {
const activeNodal = focusIdx === 0 ? r.nodalA : r.nodalB;
const rowCls = "bar-row wave-bar-row" + (activeNodal ? " is-nodal-active" : "") + (r.nodalA && r.nodalB ? " is-nodal-both" : "");
const nodalMark = activeNodal ? '<span class="nodal-dot" title="' + tw("hitNodalTag") + '">○</span>' : "";
return (
'<div class="' + rowCls + '" data-wave-k="' + r.k + '" data-nodal-a="' + (r.nodalA ? "1" : "0") + '" data-nodal-b="' + (r.nodalB ? "1" : "0") + '">' +
'<span class="wave-bar-k">k=' + r.k + nodalMark + "</span>" +
'<div class="wave-dual-tracks">' +
'<div class="wave-track track-a' + (focusIdx === 0 ? " is-focus" : "") + (r.nodalA ? " is-nodal" : "") + '"><div class="wave-fill fill-a" style="width:' + r.pctA + '%"></div></div>' +
'<div class="wave-track track-b' + (focusIdx === 1 ? " is-focus" : "") + (r.nodalB ? " is-nodal" : "") + '"><div class="wave-fill fill-b" style="width:' + r.pctB + '%"></div></div>' +
"</div>" +
'<span class="wave-bar-nums"><span class="wn-a' + (r.nodalA ? " is-nodal" : "") + '">' + r.pctA + '</span>/<span class="wn-b' + (r.nodalB ? " is-nodal" : "") + '">' + r.pctB + "%</span></span>" +
'<span class="wave-bar-hz">' + fmtNum(r.freqA, 0, state.lang) + " Hz</span>" +
"</div>"
);
})
.join("");
$("hit-bars").innerHTML = leg + rowsHtml;
return;
}

$("t-hit-hint").textContent = t("hitHint");
const drum = state.pair.drums[state.selectedHit.drumIdx];
const hp = drum.hit_points[state.selectedHit.hitIdx] || drum.hit_points[0];
const drumName = state.selectedHit.drumIdx === 0 ? t("drumA") : t("drumB");
const hpLabel = state.lang === "de-CH" ? hp.label_de : hp.label_en;
$("hit-status").innerHTML = '<span class="badge">' + t("hitSelected") + ": " + drumName + " · #" + (state.selectedHit.hitIdx + 1) + " (" + hpLabel + ")</span>";

const profile = computeHitExcitation(drum, state.selectedHit.hitIdx, 16);
$("hit-bars").innerHTML = profile
.map((m, idx) => {
const pct = Math.round(m.norm * 100);
const isCur = idx === state.modeIdx;
return '<div class="bar-row">' +
"<span>k=" + m.k + "</span>" +
'<div class="bar-track"><div class="bar-fill ' + (isCur ? "active" : "") + '" style="width:' + pct + '%"></div></div>' +
"<span>" + fmtNum(m.frequency_hz, 0, state.lang) + " Hz</span>" +
"</div>";
})
.join("");
}

function renderTransplantationPanel() {
const transp = state.pair.transplantation;
const isNeumann = state.bc === "neumann";
$("t-transp-hint").textContent = isNeumann ? t("transpHintNeumann") : t("transpHint");
$("transp-sign-badge").textContent = isNeumann ? t("bcSignsAllPlus") : t("bcSignsSigned");
const rulesMap = groupTransplantationRules(transp);
const chips = $("transp-chips");
chips.innerHTML = "";
for (const targetId of rulesMap.keys()) {
const btn = document.createElement("button");
btn.type = "button";
btn.className = "chip-btn" + (targetId === state.selectedTargetTile ? " active" : "");
btn.textContent = targetId;
btn.addEventListener("click", () => {
state.selectedTargetTile = targetId;
if (!state.showTiles) {
state.showTiles = true;
$("chk-tiles").checked = true;
}
renderAll();
});
chips.appendChild(btn);
}
const terms = state.selectedTargetTile ? rulesMap.get(state.selectedTargetTile) : [];
$("transp-formula").textContent = state.selectedTargetTile
? formatTransplantationFormula(state.selectedTargetTile, terms)
: "—";
}

function renderWeylPanel() {
const card = $("weyl-card");
const isNeumann = state.bc === "neumann" && state.pair && state.pair.weyl_comparison;
card.hidden = !isNeumann;
if (!isNeumann) return;
const f1D = state.dirichletPair?.drums?.[0]?.modes?.[0]?.frequency_hz ?? 110;
const f1N = state.pair.drums[0].modes[0]?.frequency_hz ?? NaN;
const s = summarizeWeylComparison(state.pair.weyl_comparison, f1D, f1N);
$("weyl-badge").textContent = "f₁: " + fmtNum(s.f1Dirichlet, 1, state.lang) + " → " + fmtNum(s.f1Neumann, 1, state.lang) + " Hz (−" + fmtNum(s.dropPct, 1, state.lang) + " %)";
const items = [
[t("weylEmpirical"), "+" + fmtNum(s.deltaEmpirical, 0, state.lang) + " (" + s.nNeumann + " vs " + s.nDirichlet + ")"],
[t("weylTheory"), "+" + fmtNum(s.deltaTheory, 2, state.lang)],
[t("weylRatio"), fmtNum(s.ratio, 3, state.lang)],
[t("weylFundDrop"), fmtNum(s.f1Neumann, 1, state.lang) + " Hz (" + fmtNum(s.f1Ratio, 3, state.lang) + "×)"],
];
$("weyl-stats").innerHTML = items
.map(([lbl, val]) => '<div class="weyl-stat"><span class="stat-label">' + lbl + '</span><span class="stat-value">' + val + "</span></div>")
.join("");
drawWeylChart(s);
}

function drawWeylChart(s) {
const canvas = $("canvas-weyl");
if (!canvas || !s || !s.curve.length) return;
const dpr = Math.min(window.devicePixelRatio || 1, 2);
const cssW = Math.max(280, Math.floor(canvas.parentElement?.clientWidth || 720) - 12);
const cssH = cssW < 440 ? 190 : 210;
canvas.width = Math.round(cssW * dpr);
canvas.height = Math.round(cssH * dpr);
canvas.style.width = cssW + "px";
canvas.style.height = cssH + "px";
const ctx = canvas.getContext("2d");
ctx.scale(dpr, dpr);
ctx.clearRect(0, 0, cssW, cssH);

const pad = { l: 46, r: 16, t: 28, b: 36 };
const pw = cssW - pad.l - pad.r;
const ph = cssH - pad.t - pad.b;
const pts = s.curve;
const maxLam = Math.max(1, s.lambdaMax, ...pts.map((p) => p.lambda));
const maxY = Math.max(5, ...pts.map((p) => Math.max(p.n_n - p.n_d, p.weyl_delta))) * 1.12;
const sx = (lam) => pad.l + (lam / maxLam) * pw;
const sy = (dy) => pad.t + ph - (dy / maxY) * ph;

// Grid & axes
ctx.strokeStyle = "#e6dfd0";
ctx.lineWidth = 1;
for (let i = 0; i <= 4; i++) {
const y = pad.t + (ph * i) / 4;
ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
}
ctx.strokeStyle = "#9aa3b2";
ctx.beginPath();
ctx.moveTo(pad.l, pad.t); ctx.lineTo(pad.l, pad.t + ph); ctx.lineTo(pad.l + pw, pad.t + ph);
ctx.stroke();

// Weyl theory curve (+L/(2pi)*sqrt(lam))
ctx.strokeStyle = "#234c78";
ctx.lineWidth = 2;
ctx.setLineDash([5, 4]);
ctx.beginPath();
pts.forEach((p, idx) => {
const x = sx(p.lambda), y = sy(p.weyl_delta);
if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
});
ctx.stroke();
ctx.setLineDash([]);

// Empirical N_N - N_D curve
ctx.strokeStyle = "#c84b31";
ctx.lineWidth = 2.4;
ctx.beginPath();
pts.forEach((p, idx) => {
const x = sx(p.lambda), y = sy(p.n_n - p.n_d);
if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
});
ctx.stroke();
ctx.fillStyle = "#c84b31";
for (const p of pts) {
ctx.beginPath();
ctx.arc(sx(p.lambda), sy(p.n_n - p.n_d), 2.8, 0, Math.PI * 2);
ctx.fill();
}

// Labels & legend
ctx.fillStyle = "#5a6475";
ctx.font = "11px -apple-system, BlinkMacSystemFont, sans-serif";
ctx.textAlign = "center";
ctx.fillText(t("weylAxisLam") + " (0 .. " + fmtNum(maxLam, 1, state.lang) + ")", pad.l + pw / 2, cssH - 8);
ctx.textAlign = "right";
ctx.fillText(fmtNum(maxY, 0, state.lang), pad.l - 6, pad.t + 8);
ctx.fillText("0", pad.l - 6, pad.t + ph + 3);

// Legend top-left
ctx.textAlign = "left";
ctx.fillStyle = "#c84b31";
ctx.fillRect(pad.l + 6, 10, 12, 3);
ctx.fillStyle = "#18202c";
ctx.fillText(t("weylLegendEmp"), pad.l + 22, 15);
const leg2X = cssW < 460 ? pad.l + 6 : pad.l + Math.min(260, pw * 0.52);
const leg2Y = cssW < 460 ? 24 : 10;
ctx.fillStyle = "#234c78";
ctx.fillRect(leg2X, leg2Y, 12, 3);
ctx.fillStyle = "#18202c";
ctx.fillText(t("weylLegendTheory"), leg2X + 16, leg2Y + 5);
}

function renderSpectrumTable() {
$("t-spec-title").textContent = state.bc === "neumann" ? t("spectrumTitleNeumann") : t("spectrumTitle");
$("t-no-chladni").textContent = state.bc === "neumann" ? t("noChladniNeumann") : t("noChladni");
const { rows } = comparePairSpectra(state.pair);
const tbody = $("spec-tbody");
tbody.innerHTML = rows
.map((r, idx) => {
const cls = [r.hasChladni ? "clickable" : "", idx === state.modeIdx ? "selected" : ""].filter(Boolean).join(" ");
return '<tr class="' + cls + '" data-mode-idx="' + idx + '">' +
"<td>k = " + r.k + "</td>" +
"<td>" + fmtNum(r.lambdaA, 5, state.lang) + "</td>" +
"<td>" + fmtNum(r.lambdaB, 5, state.lang) + "</td>" +
"<td>" + fmtNum(r.frequency_hz, 1, state.lang) + "</td>" +
"<td>" + fmtSci(r.relDiff, 2, state.lang) + "</td>" +
"</tr>";
})
.join("");

tbody.querySelectorAll("tr.clickable").forEach((tr) => {
tr.addEventListener("click", () => {
state.modeIdx = Number(tr.dataset.modeIdx);
$("mode-slider").value = String(state.modeIdx + 1);
renderAll();
});
});
}

function renderObstruction() {
$("obstruction-card").hidden = !state.obstruction;
$("explorer-body").hidden = state.obstruction;
// mode navigation / overlays make no sense for the 13_6 obstruction card
document.querySelectorAll(".explorer-only").forEach((el) => { el.hidden = state.view !== "explorer" || state.obstruction; });
if (!state.obstruction) return;
$("obstruction-title").textContent = t("obstructionTitle");
$("obstruction-badge").textContent = t("obstructionBadge");
$("obstruction-body").textContent = t("obstructionBody");
$("obstruction-algebra").textContent = t("obstructionAlgebra");
$("obstruction-back").textContent = t("obstructionBack");
}

function renderAll() {
renderAudioControls();
renderObstruction();
if (!state.pair || state.obstruction) return;
if (state.view !== "explorer") return;
const dA = state.pair.drums[0];
const dB = state.pair.drums[1];
const mA = dA.modes[state.modeIdx];
const mB = dB.modes[state.modeIdx];

$("mode-readout").textContent = "k = " + mA.k;
renderBcToggle();
$("drum-a-title").textContent = t("drumA") + " (" + (dA.display_id || dA.id) + ")";
$("drum-b-title").textContent = t("drumB") + " (" + (dB.display_id || dB.id) + ")";
$("drum-a-badge").textContent = "λ = " + fmtNum(mA.lambda, 4, state.lang) + " · " + fmtNum(mA.frequency_hz, 1, state.lang) + " Hz";
$("drum-b-badge").textContent = "λ = " + fmtNum(mB.lambda, 4, state.lang) + " · " + fmtNum(mB.frequency_hz, 1, state.lang) + " Hz";
if (wave.view === "wave" && wave.bases[0] && ensureWaveBases()) {
const kk = [0, 1].map((i) => waveModeCount(i));
$("drum-a-badge").textContent = "K = " + kk[0] + " · f₁ = " + fmtNum(wave.bases[0].freq[0], 1, state.lang) + " Hz";
$("drum-b-badge").textContent = "K = " + kk[1] + " · f₁ = " + fmtNum(wave.bases[1].freq[0], 1, state.lang) + " Hz";
}
$("drum-a-meta").textContent = "A = " + fmtNum(dA.area, 3, state.lang) + " · L = " + fmtNum(dA.perimeter, 3, state.lang) + " · C = " + fmtNum(dA.corner_invariant_C, 4, state.lang);
$("drum-b-meta").textContent = "A = " + fmtNum(dB.area, 3, state.lang) + " · L = " + fmtNum(dB.perimeter, 3, state.lang) + " · C = " + fmtNum(dB.corner_invariant_C, 4, state.lang);

renderStats();
renderWaveControls();
if (wave.view === "wave" && ensureWaveBases()) {
drawWaveFrame();
if (wave.playing) startWaveLoop();
} else {
drawDrum($("canvas-a"), dA, 0);
drawDrum($("canvas-b"), dB, 1);
}
renderHitPanel();
renderTransplantationPanel();
renderWeylPanel();
renderSpectrumTable();
}

function bindCanvasClicks(canvas, drumIdx) {
canvas.addEventListener("click", (ev) => {
if (!state.pair || state.obstruction) return;
if (wave.view === "wave" && ensureWaveBases()) {
const nrm = waveClickToNorm(canvas, drumIdx, ev);
if (nrm) {
unlockAudio();
waveStrike(drumIdx, nrm, ev, true);
}
return;
}
const rect = canvas.getBoundingClientRect();
const x = ev.clientX - rect.left;
const y = ev.clientY - rect.top;
const targets = canvas._hitTargets || [];
let best = null;
let bestD = Infinity;
for (const ht of targets) {
const d = Math.hypot(x - ht.sx, y - ht.sy);
if (d <= ht.r && d < bestD) {
best = ht;
bestD = d;
}
}
if (best) {
state.selectedHit = { drumIdx, hitIdx: best.idx };
strikeDrum(drumIdx, best.idx, ev);
renderAll();
}
});
}

// ---------------------------------------------------------------- ABX blind test

function freshSeed() {
const a = new Uint32Array(1);
if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(a);
else a[0] = Math.floor(Math.random() * 0xffffffff);
return a[0] >>> 0;
}

function getAbxPair() {
return state.dirichletPair || state.pair;
}

function newAbxSession(seed = freshSeed()) {
const abxPair = getAbxPair();
if (!abxPair) return;
state.abx = {
session: createAbxSession(abxPair, { seed }),
seed,
pairId: abxPair.pair_id,
heardA: false,
heardX: false,
playing: null,
playToken: 0,
result: null,
};
}

function ensureAbxSession() {
if (!state.pair) return;
if (!state.abx || state.abx.pairId !== state.pair.pair_id) newAbxSession();
}

function abxPlay(which, ev) {
const a = state.abx;
if (!a || a.result || !state.pair) return;
const i = a.session.current;
if (i < 0) return;
const trial = a.session.trials[i];
const loc = which === "A" ? trial.A : trial.X;
unlockAudio();
const abxPair = getAbxPair();
try {
synth.strike(abxPair.drums[loc.drum], loc.hit, {
mallet: state.mallet,
eventTimeStamp: ev && typeof ev.timeStamp === "number" ? ev.timeStamp : null,
});
} catch (err) {
console.warn("ABX playback failed:", err && err.message);
}
if (which === "A") a.heardA = true; else a.heardX = true;
a.playing = which;
const token = ++a.playToken;
window.setTimeout(() => {
if (state.abx === a && a.playToken === token) {
a.playing = null;
renderAbx();
}
}, 1200);
renderAbx();
}

function abxAnswer(resp) {
const a = state.abx;
if (!a || a.result) return;
if (!(a.heardA && a.heardX)) return;
const i = a.session.current;
if (i < 0) return;
a.session.answer(i, resp);
a.heardA = false;
a.heardX = false;
a.playing = null;
a.playToken++;
if (a.session.current < 0) a.result = a.session.evaluate(state.lang);
renderAbx();
}

function renderAbx() {
if (!state.pair) return;
ensureAbxSession();
const a = state.abx;
const entry = state.catalog.find((p) => p.pair_id === state.pair.pair_id);
$("abx-title").textContent = t("abxTitle");
$("abx-intro").textContent = t("abxIntro");
$("abx-pair-badge").textContent = t("abxPairLabel") + ": " + catalogEntryName(entry, state.lang);
$("abx-obstruction-note").hidden = !state.obstruction;
$("abx-obstruction-note").textContent = t("abxObstructionNote");
$("abx-prereg").textContent = t("abxPrereg");
$("abx-question").textContent = t("abxQuestion");
$("abx-play-a").textContent = t("abxPlayA");
$("abx-play-x").textContent = t("abxPlayX");
$("abx-answer-same").textContent = t("abxAnswerSame");
$("abx-answer-twin").textContent = t("abxAnswerTwin");

const done = !!a.result;
$("abx-run").hidden = done;
$("abx-result").hidden = !done;

if (!done) {
const n = PREREGISTRATION.trialsPerSession;
const cur = a.session.current; // 0..11
const answered = a.session.trials.filter((tr) => tr.answer != null).length;
$("abx-progress").textContent = t("abxTrial") + " " + (cur + 1) + " / " + n;
$("abx-seed").textContent = t("abxSeed") + " " + a.seed + " · " + answered + " / " + n + " " + t("abxAnswered");
$("abx-progress-fill").style.width = (answered / n) * 100 + "%";
$("abx-dots").innerHTML = a.session.trials
.map((tr, k) => '<span class="dot' + (tr.answer != null ? " done" : k === cur ? " current" : "") + '"></span>')
.join("");
for (const [id, which, heard] of [["abx-play-a", "A", a.heardA], ["abx-play-x", "X", a.heardX]]) {
const b = $(id);
b.classList.toggle("playing", a.playing === which);
b.classList.toggle("heard", heard && a.playing !== which);
b.setAttribute("aria-pressed", String(heard));
}
const ready = a.heardA && a.heardX;
$("abx-answer-same").disabled = !ready;
$("abx-answer-twin").disabled = !ready;
$("abx-status").textContent = ready ? t("abxAnswerNow") : t("abxListenFirst");
} else {
const d = describeAbxResult(a.result, state.lang);
$("abx-result-title").textContent = t("abxResultTitle");
$("abx-score-label").textContent = t("abxScoreLabel");
$("abx-p-label").textContent = t("abxPLabel");
$("abx-score").textContent = d.score;
$("abx-p").textContent = d.pValueText;
$("abx-head").textContent = d.head;
$("abx-ci").textContent = d.ciLine;
$("abx-interpretation").textContent = d.interpretation;
$("abx-interpretation").dataset.verdict = d.verdict;
$("abx-new").textContent = t("abxNewTest");
$("abx-result").dataset.k = String(a.result.k);
$("abx-result").dataset.pvalue = String(a.result.pValue);
}
}


// ---------------------------------------------------------------- Phase 5b: Draw Your Drum

function computeDrawViewBox(poly) {
let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
for (const [x, y] of poly) {
xmin = Math.min(xmin, x); xmax = Math.max(xmax, x);
ymin = Math.min(ymin, y); ymax = Math.max(ymax, y);
}
const cx = 0.5 * (xmin + xmax), cy = 0.5 * (ymin + ymax);
const span = Math.max(xmax - xmin, ymax - ymin, 0.5) * 1.38;
return [cx - 0.5 * span, cy - 0.5 * span, cx + 0.5 * span, cy + 0.5 * span];
}

function selectDrawPreset(name) {
const pts = DRAW_PRESETS[name] || DRAW_PRESETS.l_shape;
const d = state.draw;
d.preset = name;
d.poly = pts.map(([x, y]) => [x, y]);
d.selectedVertex = 0;
d.hitPoint = null;
d.modeIdx = 0;
d.viewBox = computeDrawViewBox(d.poly);
solveDraw();
renderDraw();
}

function solveDraw() {
const d = state.draw;
const sol = solveCustomDrum(d.poly, {
nx: 44,
k: 15,
shortleyWeller: true,
hitPoint: d.hitPoint,
});
if (sol.ok) {
d.solution = sol;
d.hitPoint = sol.hitPoint;
d.errorCode = null;
d.errorDetail = "";
d.modeIdx = Math.min(d.modeIdx, sol.values.length - 1);
} else {
d.solution = null;
d.errorCode = sol.errorCode;
d.errorDetail = sol.errorDetail || "";
}
}

function strikeCustomDrum() {
const d = state.draw;
if (!d.solution || !d.solution.drum) return;
unlockAudio();
if (!state.audioAvailable) return;
synth.setMuted(state.muted);
synth.setVolume(state.volume);
synth.strike(d.solution.drum, 0, { mallet: state.mallet, maxModes: d.solution.drum.modes.length });
}

function drawCanvasTransform(canvas) {
const [xmin, ymin, xmax, ymax] = state.draw.viewBox;
const w = canvas.width, h = canvas.height;
const pad = 26;
const sx = (w - 2 * pad) / Math.max(xmax - xmin, 1e-6);
const sy = (h - 2 * pad) / Math.max(ymax - ymin, 1e-6);
const scale = Math.min(sx, sy);
const ox = (w - (xmax - xmin) * scale) * 0.5;
const oy = (h - (ymax - ymin) * scale) * 0.5;
return {
scale,
toScreen: (x, y) => [ox + (x - xmin) * scale, h - oy - (y - ymin) * scale],
toWorld: (px, py) => [xmin + (px - ox) / scale, ymin + (h - oy - py) / scale],
};
}

function renderDrawCanvas() {
const canvas = $("draw-canvas");
if (!canvas) return;
const rect = canvas.getBoundingClientRect();
const dpr = Math.min(window.devicePixelRatio || 1, 2);
const cw = Math.max(260, Math.round((rect.width || 520) * dpr));
const ch = Math.max(220, Math.round((rect.height || 440) * dpr));
if (canvas.width !== cw || canvas.height !== ch) {
canvas.width = cw;
canvas.height = ch;
}
const ctx = canvas.getContext("2d");
ctx.clearRect(0, 0, cw, ch);

const d = state.draw;
const tf = drawCanvasTransform(canvas);

// Subtle background grid
ctx.strokeStyle = "#f1ece1";
ctx.lineWidth = 1;
const [vx0, vy0, vx1, vy1] = d.viewBox;
const step = Math.pow(10, Math.floor(Math.log10((vx1 - vx0) / 5)));
for (let gx = Math.ceil(vx0 / step) * step; gx <= vx1; gx += step) {
const [sx] = tf.toScreen(gx, vy0);
ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, ch); ctx.stroke();
}
for (let gy = Math.ceil(vy0 / step) * step; gy <= vy1; gy += step) {
const [, sy] = tf.toScreen(vx0, gy);
ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(cw, sy); ctx.stroke();
}

// 1. Chladni heatmap + zero-crossing nodal contours (when solution valid)
if (d.solution) {
const sol = d.solution;
const { mx, my, h: gh, bbox } = sol.grid;
const [gxmin, gymin] = bbox;
const field = sol.fields[d.modeIdx] || sol.fields[0];
let maxAbs = 0;
for (let i = 0; i < field.length; i++) {
const v = field[i];
if (Number.isFinite(v) && Math.abs(v) > maxAbs) maxAbs = Math.abs(v);
}
const cellW = gh * tf.scale + 0.8;
const cellH = gh * tf.scale + 0.8;
if (maxAbs > 0) {
for (let j = 0; j < my; j++) {
const wy = gymin + j * gh;
for (let i = 0; i < mx; i++) {
const val = field[j * mx + i];
if (!Number.isFinite(val)) continue;
const norm = val / maxAbs;
const a = Math.min(0.88, Math.pow(Math.abs(norm), 0.72) * 0.88);
ctx.fillStyle = norm >= 0 ? `rgba(200,75,49,${a.toFixed(3)})` : `rgba(39,93,173,${a.toFixed(3)})`;
const [sx, sy] = tf.toScreen(gxmin + i * gh, wy);
ctx.fillRect(sx - cellW * 0.5, sy - cellH * 0.5, cellW, cellH);
}
}
// Nodal zero-contours
ctx.strokeStyle = "rgba(24,32,44,0.68)";
ctx.lineWidth = Math.max(1.2, 1.4 * dpr);
ctx.beginPath();
for (let j = 0; j < my - 1; j++) {
const wy = gymin + j * gh;
for (let i = 0; i < mx - 1; i++) {
const v00 = field[j * mx + i];
const v10 = field[j * mx + (i + 1)];
const v01 = field[(j + 1) * mx + i];
if (Number.isFinite(v00) && Number.isFinite(v10) && ((v00 > 0 && v10 <= 0) || (v00 <= 0 && v10 > 0))) {
const frac = v00 / (v00 - v10);
const [sx, sy] = tf.toScreen(gxmin + (i + frac) * gh, wy);
ctx.moveTo(sx, sy - 0.5 * gh * tf.scale);
ctx.lineTo(sx, sy + 0.5 * gh * tf.scale);
}
if (Number.isFinite(v00) && Number.isFinite(v01) && ((v00 > 0 && v01 <= 0) || (v00 <= 0 && v01 > 0))) {
const frac = v00 / (v00 - v01);
const [sx, sy] = tf.toScreen(gxmin + i * gh, wy + frac * gh);
ctx.moveTo(sx - 0.5 * gh * tf.scale, sy);
ctx.lineTo(sx + 0.5 * gh * tf.scale, sy);
}
}
}
ctx.stroke();
}
}

// 2. Polygon outline
const poly = d.poly;
if (poly.length >= 2) {
ctx.beginPath();
poly.forEach(([x, y], i) => {
const [sx, sy] = tf.toScreen(x, y);
if (i === 0) ctx.moveTo(sx, sy);
else ctx.lineTo(sx, sy);
});
ctx.closePath();
if (!d.solution) {
ctx.fillStyle = "rgba(200,75,49,0.12)";
ctx.fill();
}
ctx.strokeStyle = d.errorCode ? "#c84b31" : "#18202c";
ctx.lineWidth = 2.4 * dpr;
ctx.stroke();
}

// 3. Edge midpoint "+" insert handles (edit mode only)
canvas._midTargets = [];
if (d.tool === "edit" && poly.length < 24) {
for (let i = 0; i < poly.length; i++) {
const a = poly[i], b = poly[(i + 1) % poly.length];
const mxw = 0.5 * (a[0] + b[0]), myw = 0.5 * (a[1] + b[1]);
const [sx, sy] = tf.toScreen(mxw, myw);
const r = 9 * dpr;
ctx.beginPath();
ctx.arc(sx, sy, r, 0, Math.PI * 2);
ctx.fillStyle = "rgba(255,255,255,0.92)";
ctx.fill();
ctx.strokeStyle = "#8d8475";
ctx.lineWidth = 1.2 * dpr;
ctx.stroke();
ctx.fillStyle = "#5a6475";
ctx.font = `700 ${Math.round(12 * dpr)}px system-ui, sans-serif`;
ctx.textAlign = "center";
ctx.textBaseline = "middle";
ctx.fillText("+", sx, sy + 0.5);
canvas._midTargets.push({ afterIdx: i, x: mxw, y: myw, sx, sy, r: 20 * dpr });
}
}

// 4. Vertex handles (edit mode prominent, strike mode subtle)
canvas._vertexTargets = [];
poly.forEach(([x, y], i) => {
const [sx, sy] = tf.toScreen(x, y);
const isSel = i === d.selectedVertex;
const r = (d.tool === "edit" ? (isSel ? 9.5 : 7.5) : 4.5) * dpr;
ctx.beginPath();
ctx.arc(sx, sy, r, 0, Math.PI * 2);
ctx.fillStyle = isSel && d.tool === "edit" ? "#c84b31" : "#ffffff";
ctx.fill();
ctx.strokeStyle = "#18202c";
ctx.lineWidth = (isSel ? 2.4 : 1.6) * dpr;
ctx.stroke();
canvas._vertexTargets.push({ idx: i, sx, sy, r: 22 * dpr });
});

// 5. Strike point marker
if (d.hitPoint && d.solution) {
const [sx, sy] = tf.toScreen(d.hitPoint[0], d.hitPoint[1]);
const r = 10 * dpr;
ctx.beginPath();
ctx.arc(sx, sy, r, 0, Math.PI * 2);
ctx.fillStyle = "#b57b28";
ctx.fill();
ctx.strokeStyle = "#18202c";
ctx.lineWidth = 2.2 * dpr;
ctx.stroke();
ctx.fillStyle = "#ffffff";
ctx.font = `700 ${Math.round(10 * dpr)}px system-ui, sans-serif`;
ctx.textAlign = "center";
ctx.textBaseline = "middle";
ctx.fillText("★", sx, sy + 0.5);
}
}

function renderDraw() {
const d = state.draw;
$("draw-title").textContent = td("drawTitle");
$("draw-subtitle").textContent = td("drawSubtitle");
$("draw-accuracy-badge").textContent = td("accuracyBadge");
$("draw-preset-label").textContent = td("presetLabel");
for (const key of Object.keys(DRAW_PRESETS)) {
const btn = $("draw-pre-" + key);
if (btn) {
btn.textContent = td("preset_" + key);
btn.classList.toggle("active", d.preset === key);
}
}
$("draw-tool-label").textContent = td("toolLabel");
$("draw-tool-edit").textContent = td("toolEdit");
$("draw-tool-strike").textContent = td("toolStrike");
$("draw-tool-edit").classList.toggle("active", d.tool === "edit");
$("draw-tool-strike").classList.toggle("active", d.tool === "strike");
$("draw-mode-label").textContent = td("modeLabel");
$("draw-mode-slider").value = String(d.modeIdx + 1);
$("draw-mode-readout").textContent = "k = " + (d.modeIdx + 1);
$("draw-btn-strike").textContent = td("btnStrike");
$("draw-btn-strike").disabled = !d.solution;
$("draw-btn-del").textContent = td("btnDeleteVertex");
$("draw-btn-del").disabled = d.poly.length <= 3;
$("draw-btn-reset").textContent = td("btnReset");
$("draw-canvas-hint").textContent = d.tool === "edit" ? td("hintEdit") : td("hintStrike");
$("draw-spec-title").textContent = td("specTitle");
$("draw-spec-hint").textContent = td("specHint");
$("draw-th-mode").textContent = td("thMode");
$("draw-th-lam").textContent = td("thLambda");
$("draw-th-freq").textContent = td("thFreq");
$("draw-th-ratio").textContent = td("thRatio");
$("draw-th-excite").textContent = td("thExcite");
$("draw-f1-note").textContent = td("f1Note");

const errEl = $("draw-error");
if (d.errorCode) {
errEl.hidden = false;
errEl.textContent = td(d.errorCode) + (d.errorDetail || "");
} else {
errEl.hidden = true;
errEl.textContent = "";
}

renderDrawCanvas();

// Stats strip & spectrum table
if (d.solution) {
const sol = d.solution;
const inv = sol.invariants;
const items = [
[td("statArea"), fmtNum(inv.area, 3, state.lang)],
[td("statPerim"), fmtNum(inv.perimeter, 3, state.lang)],
[td("statCornerC"), fmtNum(inv.cornerC, 4, state.lang)],
[td("statConvex"), inv.isConvex ? td("convexYes") : td("convexNo")],
[td("statSolve"), fmtNum(sol.solveMs, 1, state.lang) + " ms", sol.solveMs < 200 ? "pass" : ""],
[td("statGrid"), `nx=${sol.grid.effNx} · ${sol.grid.ndof} DOF`],
];
$("draw-stats").innerHTML = items
.map(([lbl, val, cls = ""]) =>
'<div class="stat-item"><span class="stat-label">' + lbl + '</span><span class="stat-value ' + cls + '">' + val + "</span></div>"
)
.join("");

const modes = sol.drum.modes;
let maxPhi = 0;
for (const m of modes) maxPhi = Math.max(maxPhi, Math.abs(m.hit_amplitudes[0] || 0));
$("draw-spec-tbody").innerHTML = modes
.map((m, idx) => {
const pct = maxPhi > 0 ? Math.round((Math.abs(m.hit_amplitudes[0] || 0) / maxPhi) * 100) : 0;
const cls = "clickable" + (idx === d.modeIdx ? " selected" : "");
return '<tr class="' + cls + '" data-draw-mode="' + idx + '">' +
"<td>k = " + m.k + "</td>" +
"<td>" + fmtNum(m.lambda, 3, state.lang) + "</td>" +
"<td>" + fmtNum(m.frequency_hz, 1, state.lang) + "</td>" +
"<td>" + fmtNum(m.ratio, 2, state.lang) + "×</td>" +
'<td><div class="draw-excite-cell"><div class="draw-excite-track"><div class="draw-excite-fill" style="width:' + pct + '%"></div></div><span>' + pct + "%</span></div></td>" +
"</tr>";
})
.join("");
$("draw-spec-tbody").querySelectorAll("tr[data-draw-mode]").forEach((tr) => {
tr.addEventListener("click", () => {
state.draw.modeIdx = Number(tr.dataset.drawMode);
renderDraw();
});
});
} else {
$("draw-stats").innerHTML = "";
$("draw-spec-tbody").innerHTML = "";
}
}

function bindDrawCanvas() {
const canvas = $("draw-canvas");
if (!canvas) return;

function getCanvasCoords(ev) {
const rect = canvas.getBoundingClientRect();
const scaleX = canvas.width / Math.max(rect.width, 1);
const scaleY = canvas.height / Math.max(rect.height, 1);
return [(ev.clientX - rect.left) * scaleX, (ev.clientY - rect.top) * scaleY];
}

canvas.addEventListener("pointerdown", (ev) => {
const d = state.draw;
const [px, py] = getCanvasCoords(ev);
const tf = drawCanvasTransform(canvas);

if (d.tool === "strike") {
const [wx, wy] = tf.toWorld(px, py);
if (d.solution && pointInPolygon(wx, wy, d.solution.poly)) {
d.hitPoint = [wx, wy];
d.solution.hitPoint = d.hitPoint;
d.solution.drum = buildDrumFromSolution(d.solution, d.hitPoint);
renderDraw();
strikeCustomDrum();
}
return;
}

// Edit mode: check vertex handles first
for (const v of canvas._vertexTargets || []) {
if (Math.hypot(px - v.sx, py - v.sy) <= v.r) {
d.selectedVertex = v.idx;
d.draggingVertex = v.idx;
try { canvas.setPointerCapture(ev.pointerId); } catch {}
renderDraw();
return;
}
}
// Check edge midpoint "+" insert handles
for (const m of canvas._midTargets || []) {
if (Math.hypot(px - m.sx, py - m.sy) <= m.r) {
d.poly.splice(m.afterIdx + 1, 0, [m.x, m.y]);
d.selectedVertex = m.afterIdx + 1;
d.draggingVertex = m.afterIdx + 1;
try { canvas.setPointerCapture(ev.pointerId); } catch {}
solveDraw();
renderDraw();
return;
}
}
});

canvas.addEventListener("pointermove", (ev) => {
const d = state.draw;
if (d.draggingVertex < 0) return;
const [px, py] = getCanvasCoords(ev);
const tf = drawCanvasTransform(canvas);
const [wx, wy] = tf.toWorld(px, py);
d.poly[d.draggingVertex] = [wx, wy];
renderDrawCanvas();
});

function endDrag(ev) {
const d = state.draw;
if (d.draggingVertex < 0) return;
d.draggingVertex = -1;
try { canvas.releasePointerCapture(ev.pointerId); } catch {}
solveDraw();
renderDraw();
}
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);
}

// ---------------------------------------------------------------- wiring

function setLang(lang) {
state.lang = normalizeLang(lang);
localStorage.setItem("playbot-lang", state.lang);
applyI18n();
if (state.view === "abx") renderAbx();
}


// --------------------------------------------------------------------------------------
// Phase 6d: Robin Homotopy & Isospectrality-Breaking Lab
// --------------------------------------------------------------------------------------
let robinSeqTimer = null;

function strikeRobinDrum(drumObj) {
if (state.muted) {
$("robin-audio-status").textContent = tr("audioMutedNote");
return;
}
$("robin-audio-status").textContent = "";
unlockAudio();
if (!state.audioAvailable) return;
try {
synth.setMuted(state.muted);
synth.setVolume(state.volume);
synth.strike(drumObj, 0, { mallet: state.mallet, maxModes: drumObj.modes.length });
} catch (err) {
console.warn("Robin audio strike failed:", err);
}
}

function playRobinHomotopy(which) {
if (!state.robinData) return;
if (robinSeqTimer) { clearTimeout(robinSeqTimer); robinSeqTimer = null; }
const r = state.robin;
const pairData = state.robinData.pairs[r.pairId];
const row = pairData.rows[r.alphaIdx];
const anchor = state.robinData.anchor_f1_dirichlet_hz || 110;
const drumA = eigsToModalDrum(`rob_${r.pairId}_A_${row.label}`, row.eigs_a, pairData.dirichlet_lam1, anchor);
const drumB = eigsToModalDrum(`rob_${r.pairId}_B_${row.label}`, row.eigs_b, pairData.dirichlet_lam1, anchor);
if (which === "a") strikeRobinDrum(drumA);
else if (which === "b") strikeRobinDrum(drumB);
else if (which === "ab") {
strikeRobinDrum(drumA);
robinSeqTimer = setTimeout(() => strikeRobinDrum(drumB), 560);
} else if (which === "beat") {
strikeRobinDrum(drumA);
strikeRobinDrum(drumB);
}
}

function playRobinPerturb(which) {
if (!state.robinData) return;
if (robinSeqTimer) { clearTimeout(robinSeqTimer); robinSeqTimer = null; }
const r = state.robin;
const isNu = r.perturbMode === "nonuniform";
const src = isNu ? state.robinData.nonuniform_robin_7_1 : state.robinData.vertex_perturbation_7_1;
const row = src.rows[Math.min(r.perturbIdx, src.rows.length - 1)];
const refLam = isNu ? state.robinData.pairs["7_1"].dirichlet_lam1 : src.dirichlet_lam1;
const anchor = state.robinData.anchor_f1_dirichlet_hz || 110;
const drumA = eigsToModalDrum(`pert_${r.perturbMode}_A_${r.perturbIdx}`, row.eigs_a, refLam, anchor);
const drumB = eigsToModalDrum(`pert_${r.perturbMode}_B_${r.perturbIdx}`, row.eigs_b, refLam, anchor);
if (which === "b") strikeRobinDrum(drumB);
else if (which === "a") strikeRobinDrum(drumA);
else if (which === "ab") {
strikeRobinDrum(drumB);
robinSeqTimer = setTimeout(() => strikeRobinDrum(drumA), 560);
} else if (which === "beat") {
strikeRobinDrum(drumB);
strikeRobinDrum(drumA);
}
}

function drawRobinBellCanvas() {
const canvas = $("robin-bell-canvas");
if (!canvas || !state.robinData) return;
const dpr = Math.min(window.devicePixelRatio || 1, 2);
const cssW = Math.max(280, Math.floor(canvas.parentElement?.clientWidth - 22 || 560));
const cssH = 260;
canvas.width = Math.round(cssW * dpr);
canvas.height = Math.round(cssH * dpr);
const ctx = canvas.getContext("2d");
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
ctx.clearRect(0, 0, cssW, cssH);

const pad = { l: 48, r: 18, t: 22, b: 36 };
const pw = cssW - pad.l - pad.r;
const ph = cssH - pad.t - pad.b;
const useCents = state.robin.metric === "cents";

const pairs = state.robinData.pairs;
const refRows = pairs["7_1"].rows;
const nX = refRows.length;
let maxY = useCents ? 46 : 5.2;
for (const pid of ROBIN_PAIR_ORDER) {
for (const row of pairs[pid].rows) {
const v = useCents ? (row.max_cents_30 ?? row.max_cents) : row.max_rel_diff * 100;
if (v > maxY) maxY = v * 1.1;
}
}

const xOf = (i) => pad.l + (i / (nX - 1)) * pw;
const yOf = (v) => pad.t + ph - Math.min(1, Math.max(0, v / maxY)) * ph;

// Grid & axes
ctx.strokeStyle = "#e2dccb";
ctx.lineWidth = 1;
ctx.fillStyle = "#5c6670";
ctx.font = "11px system-ui, sans-serif";
ctx.textAlign = "right";
ctx.textBaseline = "middle";
const yTicks = useCents ? [0, 10, 20, 30, 40] : [0, 1, 2, 3, 4, 5];
for (const yt of yTicks) {
const y = yOf(yt);
ctx.beginPath();
ctx.moveTo(pad.l, y);
ctx.lineTo(cssW - pad.r, y);
ctx.stroke();
ctx.fillText(useCents ? yt + " ¢" : yt + "%", pad.l - 6, y);
}

// 10-cent JND threshold line
if (useCents) {
const yJnd = yOf(10);
ctx.save();
ctx.strokeStyle = "#b6344b";
ctx.setLineDash([5, 4]);
ctx.lineWidth = 1.3;
ctx.beginPath();
ctx.moveTo(pad.l, yJnd);
ctx.lineTo(cssW - pad.r, yJnd);
ctx.stroke();
ctx.fillStyle = "#b6344b";
ctx.textAlign = "left";
ctx.fillText("10 ¢ JND", pad.l + 6, yJnd - 8);
ctx.restore();
}

// Active alpha vertical cursor
const xCur = xOf(state.robin.alphaIdx);
ctx.save();
ctx.strokeStyle = "rgba(24, 32, 44, 0.35)";
ctx.lineWidth = 1.5;
ctx.beginPath();
ctx.moveTo(xCur, pad.t);
ctx.lineTo(xCur, pad.t + ph);
ctx.stroke();
ctx.restore();

// Plot each pair's bell curve
for (const pid of ROBIN_PAIR_ORDER) {
const meta = ROBIN_PAIR_META[pid];
const active = pid === state.robin.pairId;
const rows = pairs[pid].rows;
ctx.save();
ctx.strokeStyle = meta.color;
ctx.globalAlpha = active ? 1 : 0.42;
ctx.lineWidth = active ? 2.8 : 1.5;
ctx.beginPath();
rows.forEach((row, i) => {
const v = useCents ? (row.max_cents_30 ?? row.max_cents) : row.max_rel_diff * 100;
const x = xOf(i);
const y = yOf(v);
if (i === 0) ctx.moveTo(x, y);
else ctx.lineTo(x, y);
});
ctx.stroke();
if (active) {
rows.forEach((row, i) => {
const v = useCents ? (row.max_cents_30 ?? row.max_cents) : row.max_rel_diff * 100;
const x = xOf(i);
const y = yOf(v);
ctx.fillStyle = i === state.robin.alphaIdx ? "#18202c" : meta.color;
ctx.beginPath();
ctx.arc(x, y, i === state.robin.alphaIdx ? 5 : 3, 0, Math.PI * 2);
ctx.fill();
});
}
ctx.restore();
}

// X tick labels
ctx.fillStyle = "#48525c";
ctx.textAlign = "center";
ctx.textBaseline = "top";
refRows.forEach((row, i) => {
const lbl = formatAlphaLabel(row, state.lang);
if (cssW < 380 && i % 2 === 1 && i !== state.robin.alphaIdx) return;
ctx.font = i === state.robin.alphaIdx ? "bold 11px system-ui, sans-serif" : "10.5px system-ui, sans-serif";
ctx.fillText(lbl, xOf(i), pad.t + ph + 8);
});

// Compact legend top-right
let lx = cssW - pad.r;
ctx.textAlign = "right";
ctx.textBaseline = "top";
ctx.font = "11px system-ui, sans-serif";
for (let i = ROBIN_PAIR_ORDER.length - 1; i >= 0; i--) {
const pid = ROBIN_PAIR_ORDER[i];
const meta = ROBIN_PAIR_META[pid];
const lbl = pid.replace("_", "₁").replace("7₁", "7₁").replace("7_2", "7₂");
const shortLbl = pid === "7_1" ? "7₁" : pid === "7_2" ? "7₂" : pid === "13_1" ? "13₁" : "15₁";
ctx.fillStyle = meta.color;
ctx.fillText("● " + shortLbl, lx, 4);
lx -= 38;
}
}

function drawRobinPerturbCanvas() {
const canvas = $("robin-perturb-canvas");
if (!canvas || !state.robinData) return;
const dpr = Math.min(window.devicePixelRatio || 1, 2);
const cssW = Math.max(280, Math.floor(canvas.parentElement?.clientWidth - 22 || 560));
const cssH = 210;
canvas.width = Math.round(cssW * dpr);
canvas.height = Math.round(cssH * dpr);
const ctx = canvas.getContext("2d");
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
ctx.clearRect(0, 0, cssW, cssH);

const isNu = state.robin.perturbMode === "nonuniform";
const src = isNu ? state.robinData.nonuniform_robin_7_1 : state.robinData.vertex_perturbation_7_1;
const rows = src.rows;
const pad = { l: 52, r: 18, t: 18, b: 34 };
const pw = cssW - pad.l - pad.r;
const ph = cssH - pad.t - pad.b;
const maxY = Math.max(22, Math.max(...rows.map((r) => r.max_cents_20)) * 1.12);
const xOf = (i) => pad.l + (i / (rows.length - 1)) * pw;
const yOf = (v) => pad.t + ph - Math.min(1, Math.max(0, v / maxY)) * ph;

// Grid
ctx.strokeStyle = "#e2dccb";
ctx.lineWidth = 1;
ctx.fillStyle = "#5c6670";
ctx.font = "11px system-ui, sans-serif";
ctx.textAlign = "right";
ctx.textBaseline = "middle";
const step = maxY > 100 ? 40 : 5;
for (let yt = 0; yt <= maxY; yt += step) {
const y = yOf(yt);
ctx.beginPath();
ctx.moveTo(pad.l, y);
ctx.lineTo(cssW - pad.r, y);
ctx.stroke();
ctx.fillText(yt + " ¢", pad.l - 6, y);
}

// 10-cent JND line
const yJnd = yOf(10);
ctx.save();
ctx.strokeStyle = "#b6344b";
ctx.setLineDash([5, 4]);
ctx.lineWidth = 1.3;
ctx.beginPath();
ctx.moveTo(pad.l, yJnd);
ctx.lineTo(cssW - pad.r, yJnd);
ctx.stroke();
ctx.fillStyle = "#b6344b";
ctx.textAlign = "left";
ctx.fillText("10 ¢ JND", pad.l + 6, yJnd - 8);
ctx.restore();

// Max cents curve (blue) and Mode 1 cents curve (green)
const plotSeries = (key, color, width) => {
ctx.save();
ctx.strokeStyle = color;
ctx.lineWidth = width;
ctx.beginPath();
rows.forEach((row, i) => {
const x = xOf(i);
const y = yOf(row[key]);
if (i === 0) ctx.moveTo(x, y);
else ctx.lineTo(x, y);
});
ctx.stroke();
rows.forEach((row, i) => {
const x = xOf(i);
const y = yOf(row[key]);
ctx.fillStyle = i === state.robin.perturbIdx ? "#18202c" : color;
ctx.beginPath();
ctx.arc(x, y, i === state.robin.perturbIdx ? 5 : 3, 0, Math.PI * 2);
ctx.fill();
});
ctx.restore();
};
plotSeries("max_cents_20", "#2b59c3", 2.6);
plotSeries("mode1_cents", "#0e8a6d", 1.8);

// X labels
ctx.fillStyle = "#48525c";
ctx.textAlign = "center";
ctx.textBaseline = "top";
rows.forEach((row, i) => {
const val = isNu ? row.delta_alpha : row.eps;
ctx.font = i === state.robin.perturbIdx ? "bold 11px system-ui, sans-serif" : "10.5px system-ui, sans-serif";
ctx.fillText(state.lang === "de-CH" ? String(val).replace(".", ",") : String(val), xOf(i), pad.t + ph + 8);
});
}

function renderRobin() {
if (!state.robinData) return;
const r = state.robin;
const pairData = state.robinData.pairs[r.pairId];
const bell = summarizeBellCurve(pairData);
const row = pairData.rows[r.alphaIdx];
const anchor = state.robinData.anchor_f1_dirichlet_hz || 110;
const cmp = compareRobinRow(row, pairData.dirichlet_lam1, anchor, 10);

$("robin-hero-title").textContent = tr("heroTitle");
$("robin-hero-lead").textContent = tr("heroLead");
$("robin-hero-badge").textContent = tr("heroBadge");
$("robin-homotopy-title").textContent = tr("homotopyTitle");
$("robin-pair-label").textContent = tr("pairLabel");
$("robin-metric-label").textContent = tr("metricLabel");
$("robin-met-cents").textContent = tr("metricCents");
$("robin-met-rel").textContent = tr("metricRel");
$("robin-alpha-label").textContent = tr("alphaLabel");
$("robin-alpha-readout").textContent = "α = " + formatAlphaLabel(row, state.lang);
$("robin-alpha-slider").value = String(r.alphaIdx);
$("robin-jump-neumann").textContent = tr("jumpNeumann");
$("robin-jump-peak").textContent = tr("jumpPeak") + " (" + formatAlphaLabel(bell.peakRow, state.lang) + ")";
$("robin-jump-dirichlet").textContent = tr("jumpDirichlet");
$("robin-play-a").textContent = tr("playA");
$("robin-play-b").textContent = tr("playB");
$("robin-play-ab").textContent = tr("playAB");
$("robin-play-beat").textContent = tr("playBeat");
$("robin-curve-hint").textContent = tr("curveHint");
$("robin-spec-title").textContent = tr("specTitle");
$("robin-th-mode").textContent = tr("thMode");
$("robin-th-fa").textContent = tr("thFA");
$("robin-th-fb").textContent = tr("thFB");
$("robin-th-cents").textContent = tr("thCents");
$("robin-th-rel").textContent = tr("thRel");
$("robin-why-title").textContent = tr("whyTitle");
$("robin-why-body").textContent = tr("whyBody");

document.querySelectorAll("[data-robin-pair]").forEach((b) => b.classList.toggle("active", b.dataset.robinPair === r.pairId));
document.querySelectorAll("[data-robin-metric]").forEach((b) => b.classList.toggle("active", b.dataset.robinMetric === r.metric));

const vBadge = $("robin-verdict-badge");
vBadge.className = "badge " + (cmp.isExactIso ? "pass" : cmp.audibleJnd10 ? "null" : "warn");
vBadge.textContent = cmp.isExactIso ? tr("verdictIso") : cmp.audibleJnd10 ? tr("verdictAudible") : tr("verdictSubtle");

const diffStr = cmp.isExactIso ? fmtSci(cmp.maxRelDiff, state.lang) : fmtNum(cmp.maxRelPct, 2, state.lang) + " %";
const fmtCents = (c) => fmtNum(c, c >= 9.5 && c < 10.5 ? 2 : 1, state.lang) + " ¢";
const centsStr = fmtCents(cmp.maxCents30);
const tnStr = row.alpha === null
? "T_D = 0"
: (cmp.tnRes >= 0.01 ? fmtNum(cmp.tnRes, cmp.tnRes >= 1 ? 2 : 3, state.lang) : fmtSci(cmp.tnRes, state.lang));
const f1Str = fmtNum(cmp.f1A, 1, state.lang) + " / " + fmtNum(cmp.f1B, 1, state.lang) + " Hz";
$("robin-kpi-grid").innerHTML = [
[tr("kpiMaxDiff"), diffStr],
[tr("kpiMaxCents"), centsStr],
[tr("kpiTnRes"), tnStr],
[tr("kpiF1"), f1Str],
].map(([lbl, val]) => `<div class="robin-kpi"><span class="robin-kpi-label">${lbl}</span><span class="robin-kpi-val">${val}</span></div>`).join("");

$("robin-spec-tbody").innerHTML = cmp.modes.map((m) => {
const hot = m.cents >= 10 ? ' class="robin-split-hot"' : "";
return `<tr><td>k=${m.k}</td><td>${fmtNum(m.fA, 1, state.lang)}</td><td>${fmtNum(m.fB, 1, state.lang)}</td><td${hot}>${fmtNum(m.cents, 1, state.lang)} ¢</td><td>${fmtNum(m.relPct, 2, state.lang)} %</td></tr>`;
}).join("");

drawRobinBellCanvas();

// Controlled breaking section
const isNu = r.perturbMode === "nonuniform";
const src = isNu ? state.robinData.nonuniform_robin_7_1 : state.robinData.vertex_perturbation_7_1;
if (r.perturbIdx >= src.rows.length) r.perturbIdx = src.rows.length - 1;
const pRow = src.rows[r.perturbIdx];
const refLam = isNu ? state.robinData.pairs["7_1"].dirichlet_lam1 : src.dirichlet_lam1;
const pCmp = comparePerturbRow(r.perturbMode, pRow, refLam, anchor);

$("robin-perturb-title").textContent = tr("perturbTitle");
$("robin-perturb-mode-label").textContent = tr("perturbModeLabel");
$("robin-pmode-nonuniform").textContent = tr("modeNonuniform");
$("robin-pmode-vertex").textContent = tr("modeVertex");
document.querySelectorAll("[data-robin-pmode]").forEach((b) => b.classList.toggle("active", b.dataset.robinPmode === r.perturbMode));

$("robin-perturb-param-label").textContent = isNu ? tr("perturbParamNonuniform") : tr("perturbParamVertex");
$("robin-perturb-readout").textContent = (isNu ? "Δα = " : "ε = ") + fmtNum(pCmp.paramValue, isNu ? 1 : 3, state.lang);
const pSlider = $("robin-perturb-slider");
pSlider.max = String(src.rows.length - 1);
pSlider.value = String(r.perturbIdx);

$("robin-p-play-b").textContent = tr("perturbPlayA");
$("robin-p-play-a").textContent = tr("perturbPlayB");
$("robin-p-play-ab").textContent = tr("perturbPlayAB");
$("robin-p-play-beat").textContent = tr("perturbPlayBeat");

const pBadge = $("robin-perturb-jnd-badge");
pBadge.className = "badge " + (pCmp.audibleJnd10 ? "null" : "pass");
pBadge.textContent = pCmp.audibleJnd10 ? tr("jndAbove") : tr("jndBelow");

const fourthKpi = isNu
? [tr("perturbKpiBase"), "α₀ = " + fmtNum(src.alpha_base, 1, state.lang)]
: [tr("perturbKpiSlope"), fmtNum(src.hadamard_slope, 3, state.lang) + " (≈ 1)"];

$("robin-perturb-kpis").innerHTML = [
[tr("perturbKpiMaxCents"), fmtCents(pCmp.maxCents20)],
[tr("perturbKpiMode1"), fmtCents(pCmp.mode1Cents)],
[tr("perturbKpiJnd"), pCmp.audibleJnd10 ? tr("jndAbove") : tr("jndBelow")],
fourthKpi,
].map(([lbl, val]) => `<div class="robin-kpi"><span class="robin-kpi-label">${lbl}</span><span class="robin-kpi-val">${val}</span></div>`).join("");

$("robin-perturb-hint").textContent = isNu ? tr("perturbHintNonuniform") : tr("perturbHintVertex");
drawRobinPerturbCanvas();
}

// ---------------------------------------------------------------- Phase 7a: wave propagation

const WAVE_I18N = {
"de-CH": {
viewLabel: "Ansicht",
eigen: "Eigenmode (Chladni)",
wave: "Wellenausbreitung (Zeitlupe)",
strike: "Anschlagen",
play: "Abspielen",
pause: "Pause",
reset: "Reset t = 0",
sound: "Klang beim Anschlagen",
slowmo: "Zeitlupe",
modes: "Moden K",
all: "alle",
time: "t =",
energy: "Restenergie",
kLabel: "Moden",
hint: "Tippe direkt auf Trommel A oder B, um sie genau dort anzuschlagen. Beide Zwillinge starten gleichzeitig bei t = 0.",
hintNeumann: "Neumann (freier Rand): Es sind 8 dekodierte Modenfelder vorhanden, K ist entsprechend begrenzt.",
hitHint: "Live aus dem freien Anschlagpunkt im Wellenmodus: Vergleich A vs. B. Moden unter 8 % liegen auf einer Knotenlinie (unterdrückt).",
hitFocus: "Aktiv",
hitNodal: "Knoten",
hitNodalTag: "Knotenlinie (< 8 %)",
hitLegendA: "A",
hitLegendB: "B",
hitDiff: "Ø |A−B|",
},
en: {
viewLabel: "View",
eigen: "Eigenmode (Chladni)",
wave: "Wave propagation (slow motion)",
strike: "Strike",
play: "Play",
pause: "Pause",
reset: "Reset t = 0",
sound: "Sound on strike",
slowmo: "Slow motion",
modes: "Modes K",
all: "all",
time: "t =",
energy: "Remaining energy",
kLabel: "Modes",
hint: "Tap directly on drum A or B to strike it exactly there. Both twins start together at t = 0.",
hintNeumann: "Neumann (free edge): 8 decoded mode fields are available, so K is limited accordingly.",
hitHint: "Live from the free wave-mode strike point: A vs. B comparison. Modes below 8% sit on a nodal line (suppressed).",
hitFocus: "Active",
hitNodal: "Nodal",
hitNodalTag: "Nodal line (< 8%)",
hitLegendA: "A",
hitLegendB: "B",
hitDiff: "Mean |A−B|",
},
};

function tw(key) {
return (WAVE_I18N[state.lang] && WAVE_I18N[state.lang][key]) || WAVE_I18N.en[key] || key;
}

const wave = {
view: "eigen",
playing: false,
t: 0,
slowmo: 500,
modeSel: "max",
sound: true,
key: null,
bases: [null, null],
hits: [null, null],
coeffs: [null, null],
bufs: [null, null],
e0: [1, 1],
last: [null, null],
raf: 0,
lastTs: 0,
strikes: 0,
activeDrum: 0,
excitation: null,
};

function waveActive() {
return wave.view === "wave" && state.view === "explorer" && !!state.pair && !state.obstruction;
}

function waveKey() {
return state.pair ? state.pair.pair_id + ":" + (state.pair.bc || "dirichlet") : "";
}

function ensureWaveBases() {
if (!state.pair || state.obstruction) return false;
const key = waveKey();
if (wave.key === key && wave.bases[0] && wave.bases[1]) return true;
wave.bases = [buildWaveBasis(state.pair.drums[0]), buildWaveBasis(state.pair.drums[1])];
wave.bufs = wave.bases.map((b) => new Float32Array(b.n));
wave.hits = wave.bases.map((b) => {
const h = findDefaultHitPoint(b);
return { nx: h.nx, ny: h.ny };
});
wave.coeffs = wave.bases.map((b, i) => computeHitCoefficients(b, wave.hits[i].nx, wave.hits[i].ny));
wave.key = key;
wave.t = 0;
computeWaveInitialEnergy();
return true;
}

function waveModeCount(i) {
const b = wave.bases[i];
if (!b) return 0;
if (wave.modeSel === "max") return b.count;
return Math.max(1, Math.min(b.count, Number(wave.modeSel)));
}

function computeWaveInitialEnergy() {
for (let i = 0; i < 2; i++) {
const b = wave.bases[i];
if (!b) continue;
const r = evaluateWaveField(b, wave.coeffs[i].coeffs, 0, wave.bufs[i], waveModeCount(i));
wave.e0[i] = r.energy || 1;
}
}

function strikeWaveDrum(drumIdx, ev) {
const b = wave.bases[drumIdx];
const cObj = wave.coeffs[drumIdx];
const hit = wave.hits[drumIdx];
if (!b || !cObj || !cObj.coeffs || !hit) return null;
const K = waveModeCount(drumIdx);
unlockAudio();
let res = null;
try {
const freqs = b.freq.subarray(0, K);
const coeffs = cObj.coeffs.subarray(0, K);
const decays = b.gamma.subarray(0, K);
const col = Math.round(hit.nx * (b.nx - 1));
const row = Math.round(hit.ny * (b.ny - 1));
const cacheKey = waveKey() + "|d" + drumIdx + "|" + col + "," + row + "|K" + K + "|" + state.mallet;
res = synth.strikeFromCoefficients(freqs, coeffs, {
decays,
mallet: state.mallet,
maxModes: K,
cacheKey,
eventTimeStamp: ev && typeof ev.timeStamp === "number" ? ev.timeStamp : null,
});
} catch (err) {
console.warn("wave strike failed:", err && err.message);
}
const played = !!(res && res.played);
wave.lastAudio = { drumIdx, mode: "coefficients", K, nx: hit.nx, ny: hit.ny, played };
state.lastStrike = { drumIdx, hitIdx: -1, mode: "coefficients", K, played };
return res;
}

/** Schlaegt beide Trommeln an ihren aktuellen Anschlagpunkten an und startet t = 0. */
function waveStrike(drumIdx, hitNorm, ev, withSound) {
if (!ensureWaveBases()) return;
if (drumIdx !== null && hitNorm) {
const c = computeHitCoefficients(wave.bases[drumIdx], hitNorm.nx, hitNorm.ny);
wave.coeffs[drumIdx] = c;
wave.hits[drumIdx] = { nx: c.nx, ny: c.ny };
wave.activeDrum = drumIdx;
}
wave.t = 0;
wave.playing = true;
computeWaveInitialEnergy();
wave.strikes++;
if (withSound && wave.sound) {
const targets = drumIdx === null ? [0, 1] : [drumIdx];
for (const d of targets) strikeWaveDrum(d, ev);
}
startWaveLoop();
renderWaveControls();
renderHitPanel();
drawWaveFrame();
}

function startWaveLoop() {
if (wave.raf) return;
wave.lastTs = 0;
const step = (ts) => {
wave.raf = 0;
if (!waveActive()) { wave.lastTs = 0; return; }
if (wave.lastTs && wave.playing) {
const dt = Math.min(0.1, (ts - wave.lastTs) / 1000);
wave.t += dt / wave.slowmo;
}
wave.lastTs = ts;
drawWaveFrame();
if (wave.playing) wave.raf = requestAnimationFrame(step);
};
wave.raf = requestAnimationFrame(step);
}

function stopWaveLoop() {
if (wave.raf) cancelAnimationFrame(wave.raf);
wave.raf = 0;
wave.lastTs = 0;
}

function drawWaveDrum(canvas, drum, drumIdx) {
const b = wave.bases[drumIdx];
const dpr = Math.min(window.devicePixelRatio || 1, 2);
const rect = canvas.getBoundingClientRect();
const w = Math.max(240, Math.round(rect.width || 420));
const h = Math.max(240, Math.round(rect.height || 420));
if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
canvas.width = Math.round(w * dpr);
canvas.height = Math.round(h * dpr);
}
const ctx = canvas.getContext("2d");
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
ctx.clearRect(0, 0, w, h);
const bbox = drum.chladni_grid.bbox;
const tf = makeTransform(bbox, w, h, 26);
canvas._waveMap = { tf, bbox, w, h };
canvas._hitTargets = [];

const res = evaluateWaveField(b, wave.coeffs[drumIdx].coeffs, wave.t, wave.bufs[drumIdx], waveModeCount(drumIdx));
wave.last[drumIdx] = res;
const scaleRef = Math.sqrt(wave.e0[drumIdx] / Math.max(1, b.nInt)) * 2.2 || 1;

const [xMin, xMax, yMin, yMax] = bbox;
const cellW = (xMax - xMin) / (b.nx - 1);
const cellH = (yMax - yMin) / (b.ny - 1);
const pw = Math.ceil(cellW * tf.scale) + 1;
const ph = Math.ceil(cellH * tf.scale) + 1;
ctx.save();
if (drum.polygon && drum.polygon.length >= 3) {
ctx.beginPath();
drum.polygon.forEach(([px, py], k) => {
const [psx, psy] = tf.toScreen(px, py);
if (k === 0) ctx.moveTo(psx, psy);
else ctx.lineTo(psx, psy);
});
ctx.closePath();
ctx.clip();
}
const buf = res.buffer;
for (let j = 0; j < b.ny; j++) {
const y = yMin + j * cellH;
for (let i = 0; i < b.nx; i++) {
const idx = j * b.nx + i;
if (!b.mask[idx]) continue;
const x = xMin + i * cellW;
const [sx, sy] = tf.toScreen(x, y);
const [r, g, bl] = colorForValue(buf[idx] / scaleRef);
ctx.fillStyle = "rgb(" + r + "," + g + "," + bl + ")";
ctx.fillRect(sx - pw / 2, sy - ph / 2, pw, ph);
}
}
// feine Nulllinien der Momentaufnahme
const segs = extractNodalCrossings({ nx: b.nx, ny: b.ny, mask: b.mask, values: buf });
ctx.strokeStyle = "rgba(255,255,255,0.55)";
ctx.lineWidth = 1;
ctx.beginPath();
for (const [x0, y0, x1, y1] of segs) {
const [sx0, sy0] = tf.toScreen(xMin + x0 * cellW, yMin + y0 * cellH);
const [sx1, sy1] = tf.toScreen(xMin + x1 * cellW, yMin + y1 * cellH);
ctx.moveTo(sx0, sy0);
ctx.lineTo(sx1, sy1);
}
ctx.stroke();
ctx.restore();

// Randmaske / Kontur
ctx.beginPath();
drum.polygon.forEach(([x, y], k) => {
const [sx, sy] = tf.toScreen(x, y);
if (k === 0) ctx.moveTo(sx, sy);
else ctx.lineTo(sx, sy);
});
ctx.closePath();
ctx.strokeStyle = "#18202c";
ctx.lineWidth = 2.4;
ctx.stroke();

// Anschlag-Marker
const hit = wave.hits[drumIdx];
const [wx, wy] = gridToWorld(b, hit.nx * (b.nx - 1), hit.ny * (b.ny - 1));
const [mx, my] = tf.toScreen(wx, wy);
ctx.beginPath();
ctx.arc(mx, my, 6, 0, Math.PI * 2);
ctx.fillStyle = "#f2c14e";
ctx.fill();
ctx.lineWidth = 2;
ctx.strokeStyle = "#18202c";
ctx.stroke();
ctx.beginPath();
ctx.arc(mx, my, 11, 0, Math.PI * 2);
ctx.lineWidth = 1.4;
ctx.strokeStyle = "rgba(24,32,44,0.7)";
ctx.stroke();
}

/** Modale Gesamtenergie (Auslenkung + Geschwindigkeit) relativ zu t = 0: ~ sum c_k^2 exp(-2 gamma_k t). */
function waveModalEnergyRatio(i) {
const b = wave.bases[i];
if (!b) return 1;
const c = wave.coeffs[i].coeffs;
const K = waveModeCount(i);
let e0 = 0;
let e = 0;
for (let k = 0; k < K; k++) {
const ck = c[k] * c[k];
e0 += ck;
e += ck * Math.exp(-2 * b.gamma[k] * wave.t);
}
return e0 > 0 ? e / e0 : 1;
}

function updateWaveLive() {
const lang = state.lang;
$("wave-time").textContent = fmtNum(wave.t * 1000, 3, lang) + " ms";
const parts = [];
for (let i = 0; i < 2; i++) {
const pct = 100 * waveModalEnergyRatio(i);
parts.push((i === 0 ? "A " : "B ") + fmtNum(pct, 1, lang) + " %");
}
$("wave-energy").textContent = parts.join(" · ");
$("wave-k").textContent = "A " + waveModeCount(0) + " · B " + waveModeCount(1);
}

function drawWaveFrame() {
if (!waveActive() || !ensureWaveBases()) return;
drawWaveDrum($("canvas-a"), state.pair.drums[0], 0);
drawWaveDrum($("canvas-b"), state.pair.drums[1], 1);
updateWaveLive();
}

function renderWaveControls() {
const bar = $("wave-bar");
if (!bar) return;
bar.hidden = state.obstruction;
$("wave-view-label").textContent = tw("viewLabel");
$("wave-view-eigen").textContent = tw("eigen");
$("wave-view-wave").textContent = tw("wave");
document.querySelectorAll("[data-wave-view]").forEach((b) => {
const on = b.dataset.waveView === wave.view;
b.classList.toggle("active", on);
b.setAttribute("aria-checked", String(on));
});
const isWave = wave.view === "wave";
$("wave-controls").hidden = !isWave;
document.querySelectorAll(".twins-grid").forEach((el) => el.classList.toggle("wave-mode", isWave));
if (!isWave) return;
$("wave-strike").textContent = tw("strike");
$("wave-play").textContent = wave.playing ? tw("pause") : tw("play");
$("wave-reset").textContent = tw("reset");
$("wave-sound-label").textContent = tw("sound");
$("wave-sound").checked = wave.sound;
$("wave-slowmo-label").textContent = tw("slowmo");
document.querySelectorAll("[data-wave-slowmo]").forEach((b) => {
const v = Number(b.dataset.waveSlowmo);
b.textContent = v + "\u00d7";
const on = v === wave.slowmo;
b.classList.toggle("active", on);
b.setAttribute("aria-checked", String(on));
});
$("wave-modes-label").textContent = tw("modes");
const maxK = wave.bases[0] ? Math.min(wave.bases[0].count, wave.bases[1].count) : 16;
if (wave.modeSel !== "max" && Number(wave.modeSel) >= maxK) wave.modeSel = "max";
document.querySelectorAll("[data-wave-modes]").forEach((b) => {
const sel = b.dataset.waveModes;
const v = sel === "max" ? maxK : Number(sel);
b.textContent = sel === "max" ? tw("all") + " (" + maxK + ")" : String(v);
b.disabled = sel !== "max" && v >= maxK;
const on = sel === wave.modeSel || (wave.modeSel !== "max" && sel !== "max" && Number(wave.modeSel) === v);
b.classList.toggle("active", on && !b.disabled);
b.setAttribute("aria-checked", String(on && !b.disabled));
});
$("wave-time-label").textContent = tw("time");
$("wave-energy-label").textContent = tw("energy");
$("wave-k-label").textContent = tw("kLabel");
$("wave-hint").textContent = tw("hint") + (state.bc === "neumann" ? " " + tw("hintNeumann") : "");
}

function setWaveView(view) {
const next = view === "wave" ? "wave" : "eigen";
if (next === wave.view) return;
wave.view = next;
if (next === "wave") {
if (ensureWaveBases()) {
wave.t = 0;
wave.playing = true;
computeWaveInitialEnergy();
}
renderAll();
startWaveLoop();
} else {
wave.playing = false;
stopWaveLoop();
renderAll();
}
}

/** Liefert normierte Rasterkoordinaten eines Klicks auf das Canvas (oder null ausserhalb). */
function waveClickToNorm(canvas, drumIdx, ev) {
const map = canvas._waveMap;
const b = wave.bases[drumIdx];
if (!map || !b) return null;
const rect = canvas.getBoundingClientRect();
const sx = ev.clientX - rect.left;
const sy = ev.clientY - rect.top;
const { tf, bbox } = map;
// inverse Abbildung von makeTransform
const [xMin, xMax, yMin, yMax] = bbox;
const scale = tf.scale;
const dx = Math.max(xMax - xMin, 1e-6);
const dy = Math.max(yMax - yMin, 1e-6);
const ox = (map.w - dx * scale) / 2 - xMin * scale;
const oy = (map.h + dy * scale) / 2 + yMin * scale;
const wx = (sx - ox) / scale;
const wy = (oy - sy) / scale;
return { nx: (wx - xMin) / dx, ny: (wy - yMin) / dy };
}

function bindWaveControls() {
document.querySelectorAll("[data-wave-view]").forEach((b) => {
b.addEventListener("click", () => setWaveView(b.dataset.waveView));
});
$("wave-strike").addEventListener("click", (ev) => waveStrike(null, null, ev, true));
$("wave-play").addEventListener("click", () => {
wave.playing = !wave.playing;
if (wave.playing) startWaveLoop();
renderWaveControls();
drawWaveFrame();
});
$("wave-reset").addEventListener("click", () => {
wave.t = 0;
drawWaveFrame();
});
$("wave-sound").addEventListener("change", (e) => { wave.sound = e.target.checked; });
document.querySelectorAll("[data-wave-slowmo]").forEach((b) => {
b.addEventListener("click", () => { wave.slowmo = Number(b.dataset.waveSlowmo); renderWaveControls(); });
});
document.querySelectorAll("[data-wave-modes]").forEach((b) => {
b.addEventListener("click", () => {
if (b.disabled) return;
wave.modeSel = b.dataset.waveModes;
computeWaveInitialEnergy();
renderWaveControls();
renderHitPanel();
drawWaveFrame();
});
});
}

window.Trommelklang = {
getState: () => state,
getSynth: () => synth,
getAudioStats: () => synth.getStats(),
loadPair,
setView,
selectDrawPreset,
solveDraw,
newAbxSession: (seed) => { newAbxSession(seed); renderAbx(); },
getWave: () => wave,
setWaveView,
};

async function init() {
$("btn-de").addEventListener("click", () => setLang("de-CH"));
$("btn-en").addEventListener("click", () => setLang("en"));
$("tab-explorer").addEventListener("click", () => setView("explorer"));
$("tab-abx").addEventListener("click", () => setView("abx"));
$("tab-inverse").addEventListener("click", () => setView("inverse"));
$("tab-draw").addEventListener("click", () => setView("draw"));
$("tab-robin").addEventListener("click", () => setView("robin"));
document.querySelectorAll("[data-robin-pair]").forEach((b) => b.addEventListener("click", () => {
state.robin.pairId = b.dataset.robinPair;
renderRobin();
}));
document.querySelectorAll("[data-robin-metric]").forEach((b) => b.addEventListener("click", () => {
state.robin.metric = b.dataset.robinMetric;
renderRobin();
}));
$("robin-alpha-slider").addEventListener("input", (e) => {
state.robin.alphaIdx = Number(e.target.value);
renderRobin();
});
$("robin-jump-neumann").addEventListener("click", () => { state.robin.alphaIdx = 0; renderRobin(); });
$("robin-jump-peak").addEventListener("click", () => {
if (!state.robinData) return;
const bell = summarizeBellCurve(state.robinData.pairs[state.robin.pairId]);
state.robin.alphaIdx = bell.peakIdx;
renderRobin();
});
$("robin-jump-dirichlet").addEventListener("click", () => { state.robin.alphaIdx = 10; renderRobin(); });
$("robin-play-a").addEventListener("click", () => playRobinHomotopy("a"));
$("robin-play-b").addEventListener("click", () => playRobinHomotopy("b"));
$("robin-play-ab").addEventListener("click", () => playRobinHomotopy("ab"));
$("robin-play-beat").addEventListener("click", () => playRobinHomotopy("beat"));
document.querySelectorAll("[data-robin-pmode]").forEach((b) => b.addEventListener("click", () => {
state.robin.perturbMode = b.dataset.robinPmode;
state.robin.perturbIdx = b.dataset.robinPmode === "nonuniform" ? 2 : 5;
renderRobin();
}));
$("robin-perturb-slider").addEventListener("input", (e) => {
state.robin.perturbIdx = Number(e.target.value);
renderRobin();
});
$("robin-p-play-b").addEventListener("click", () => playRobinPerturb("b"));
$("robin-p-play-a").addEventListener("click", () => playRobinPerturb("a"));
$("robin-p-play-ab").addEventListener("click", () => playRobinPerturb("ab"));
$("robin-p-play-beat").addEventListener("click", () => playRobinPerturb("beat"));
document.querySelectorAll("[data-draw-preset]").forEach((b) => b.addEventListener("click", () => selectDrawPreset(b.dataset.drawPreset)));
document.querySelectorAll("[data-draw-tool]").forEach((b) => b.addEventListener("click", () => { state.draw.tool = b.dataset.drawTool; renderDraw(); }));
$("draw-mode-slider").addEventListener("input", (e) => { state.draw.modeIdx = Number(e.target.value) - 1; renderDraw(); });
$("draw-mode-prev").addEventListener("click", () => {
const max = state.draw.solution ? state.draw.solution.values.length : 15;
state.draw.modeIdx = (state.draw.modeIdx - 1 + max) % max;
renderDraw();
});
$("draw-mode-next").addEventListener("click", () => {
const max = state.draw.solution ? state.draw.solution.values.length : 15;
state.draw.modeIdx = (state.draw.modeIdx + 1) % max;
renderDraw();
});
$("draw-btn-strike").addEventListener("click", () => strikeCustomDrum());
$("draw-btn-del").addEventListener("click", () => {
const d = state.draw;
if (d.poly.length <= 3) return;
const idx = Math.max(0, Math.min(d.poly.length - 1, d.selectedVertex));
d.poly.splice(idx, 1);
d.selectedVertex = Math.max(0, idx - 1);
solveDraw();
renderDraw();
});
$("draw-btn-reset").addEventListener("click", () => selectDrawPreset(state.draw.preset));
bindDrawCanvas();
document.querySelectorAll("[data-inv-subset]").forEach((b) => b.addEventListener("click", () => { state.inv.subset = b.dataset.invSubset; renderInverse(); }));
document.querySelectorAll("[data-inv-method]").forEach((b) => b.addEventListener("click", () => { state.inv.method = b.dataset.invMethod; renderInverse(); }));
document.querySelectorAll("[data-inv-metric]").forEach((b) => b.addEventListener("click", () => { state.inv.metric = b.dataset.invMetric; renderInverse(); }));
document.querySelectorAll("[data-inv-nkey]").forEach((b) => b.addEventListener("click", () => { state.inv.nKey = b.dataset.invNkey; renderInverse(); }));
$("inv-family-select").addEventListener("change", (e) => { state.inv.family = e.target.value; renderInverse(); });
$("inv-sort-select").addEventListener("change", (e) => { state.inv.sortBy = e.target.value; renderInverse(); });
$("pair-select").addEventListener("change", (e) => {
loadPair(e.target.value).catch((err) => {
console.error(err);
$("audio-banner").textContent = "Error: " + err.message;
});
});
$("mode-slider").addEventListener("input", (e) => {
state.modeIdx = Number(e.target.value) - 1;
renderAll();
});
$("mode-prev").addEventListener("click", () => {
const max = Number($("mode-slider").max);
state.modeIdx = (state.modeIdx - 1 + max) % max;
$("mode-slider").value = String(state.modeIdx + 1);
renderAll();
});
$("mode-next").addEventListener("click", () => {
const max = Number($("mode-slider").max);
state.modeIdx = (state.modeIdx + 1) % max;
$("mode-slider").value = String(state.modeIdx + 1);
renderAll();
});
$("chk-chladni").addEventListener("change", (e) => { state.showChladni = e.target.checked; renderAll(); });
$("chk-tiles").addEventListener("change", (e) => { state.showTiles = e.target.checked; renderAll(); });
$("chk-hits").addEventListener("change", (e) => { state.showHits = e.target.checked; renderAll(); });

// Boundary condition toggle (Phase 6b)
document.querySelectorAll(".bc-btn").forEach((b) => {
b.addEventListener("click", () => {
setBoundaryCondition(b.dataset.bc).catch((err) => {
console.error(err);
$("audio-banner").textContent = "Error: " + err.message;
});
});
});

// Audio controls
$("btn-mute").addEventListener("click", () => {
state.muted = !state.muted;
synth.setMuted(state.muted);
renderAudioControls();
});
$("volume-slider").addEventListener("input", (e) => {
state.volume = Math.min(1, Math.max(0, Number(e.target.value)));
synth.setVolume(state.volume);
});
document.querySelectorAll(".mallet-btn").forEach((b) => {
b.addEventListener("click", () => {
state.mallet = b.dataset.mallet;
state.prewarmed.clear();
if (state.pair) prewarmPair(state.pair);
renderAudioControls();
});
});
$("btn-strike-a").addEventListener("click", (ev) => {
const hit = state.selectedHit.hitIdx || 0;
strikeDrum(0, hit, ev);
renderAll();
});
$("btn-strike-b").addEventListener("click", (ev) => {
const hit = state.selectedHit.hitIdx || 0;
strikeDrum(1, hit, ev);
renderAll();
});

// ABX
$("abx-play-a").addEventListener("click", (ev) => abxPlay("A", ev));
$("abx-play-x").addEventListener("click", (ev) => abxPlay("X", ev));
$("abx-answer-same").addEventListener("click", () => abxAnswer("same"));
$("abx-answer-twin").addEventListener("click", () => abxAnswer("twin"));
$("abx-new").addEventListener("click", () => { newAbxSession(); renderAbx(); });

bindWaveControls();
bindCanvasClicks($("canvas-a"), 0);
bindCanvasClicks($("canvas-b"), 1);
window.addEventListener("resize", () => { renderAll(); if (state.view === "draw") renderDrawCanvas(); });

const resp = await fetch("./data/index.json");
if (!resp.ok) throw new Error("HTTP " + resp.status + " loading ./data/index.json");
state.index = await resp.json();
state.catalog = buildPairCatalog(state.index);
applyI18n();
const first = state.catalog.find((p) => p.confirmed);
await loadPair(first.pair_id);
setView("explorer");
}

init().catch((err) => {
console.error(err);
$("audio-banner").textContent = "Error: " + err.message;
});
