// Inselkronik v1.2 - Tab 7 Insel-Formerei / Island Sculptor (Phase 7b)
// Interaktiver Canvas-Pinsel (Maus + Touch), Live-Relief-Vorschau, 4 Skulptur-Presets,
// Insel-Statistik, "In Live-Sim laden", "16-Seed-Geografie-Test" und Insel-Permalink.
// Nutzt sim/custom_island.mjs (Phase 7a) und die eingefrorene Engine nur lesend.

import {
  GRID_SIZE,
  CUSTOM_PRESETS,
  createCustomSpec,
  cloneCustomSpec,
  applyBrush,
  buildCustomIsland,
  encodeCustomIsland,
  decodeCustomIsland,
} from "./sim/custom_island.mjs";
import { runSimulation } from "./sim/insel_core.mjs";
import { LINEAGE_META } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const ISLAND_SEED = 2026; // gleiche Provinz-Erzeugung wie in tests/test_custom_island.mjs
const TOOLS = ["raise", "lower", "fertile", "ore", "capital"];
const OVERLAYS = ["relief", "fertility", "ore"];
const GEO_RUNS = 16;
const MAX_UNDO = 40;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function smoothstep(t) { return t * t * (3 - 2 * t); }
function hexToRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const LIN_RGB = LINEAGE_META.map((m) => hexToRgb(m.color));

// Gleiche bilineare Abtastung wie sim/custom_island.mjs (fuer die Fruchtbarkeits-/Erz-Ueberlagerung)
function sampleGrid(grid, x, y) {
  const gx = clamp(((x + 1) * 0.5) * (GRID_SIZE - 1), 0, GRID_SIZE - 1);
  const gy = clamp(((y + 1) * 0.5) * (GRID_SIZE - 1), 0, GRID_SIZE - 1);
  const ix = Math.min(GRID_SIZE - 2, Math.floor(gx));
  const iy = Math.min(GRID_SIZE - 2, Math.floor(gy));
  const fx = smoothstep(gx - ix);
  const fy = smoothstep(gy - iy);
  const i00 = iy * GRID_SIZE + ix;
  const top = grid[i00] + (grid[i00 + 1] - grid[i00]) * fx;
  const bot = grid[i00 + GRID_SIZE] + (grid[i00 + GRID_SIZE + 1] - grid[i00 + GRID_SIZE]) * fx;
  return top + (bot - top) * fy;
}

function connectedCount(island) {
  const N = island.nProvinces;
  const seen = new Uint8Array(N);
  const q = [0];
  seen[0] = 1;
  let head = 0;
  while (head < q.length) {
    const u = q[head++];
    for (let e = island.adjOffsets[u]; e < island.adjOffsets[u + 1]; e++) {
      const v = island.adjNeighbors[e];
      if (!seen[v]) { seen[v] = 1; q.push(v); }
    }
  }
  return q.length;
}

// Zaehlt Kuestenprovinzen, Land-Nachbarschaften und zusaetzliche Seeverbindungen
// (Adjazenzen zwischen Provinzen, die sich auf dem Raster nicht beruehren).
function linkStats(island) {
  const N = island.nProvinces;
  const R = island.rasterSize;
  const own = island.ownerRaster;
  const touch = new Set();
  for (let y = 0; y < R; y++) {
    for (let x = 0; x < R; x++) {
      const p = own[y * R + x];
      if (p < 0) continue;
      if (x + 1 < R) { const q = own[y * R + x + 1]; if (q >= 0 && q !== p) touch.add(Math.min(p, q) * N + Math.max(p, q)); }
      if (y + 1 < R) { const q = own[(y + 1) * R + x]; if (q >= 0 && q !== p) touch.add(Math.min(p, q) * N + Math.max(p, q)); }
    }
  }
  let edges = 0, sea = 0, coastal = 0;
  for (let i = 0; i < N; i++) {
    if (island.coast[i] > 0) coastal++;
    for (let e = island.adjOffsets[i]; e < island.adjOffsets[i + 1]; e++) {
      const j = island.adjNeighbors[e];
      if (j <= i) continue;
      edges++;
      if (!touch.has(i * N + j)) sea++;
    }
  }
  return { edges, sea, coastal };
}

export function createSculptor(deps) {
  const { T, fmtNum, fmtPct, fmtInt, lineageName, getPresets, switchTab, onLoadLive, copyText } = deps;

  let spec = createCustomSpec("archipelago");
  let baseline = cloneCustomSpec(spec);
  let baselinePreset = "archipelago";
  let island = null;
  let buildMs = 0;
  let stats = null;
  let undoStack = [];
  let tool = "raise";
  let capitalSlot = 0;
  let radius = 0.28;
  let strength = 0.3;
  let overlay = "relief";
  let showBorders = true;
  let dirty = true;
  let renderQueued = false;
  let painting = false;
  let activePointer = null;
  let lastPt = null;
  let strokeSnapshot = null;
  let hover = null;
  let geoToken = 0;
  let geoResult = null;
  let geoRunning = false;
  let statusKey = null; // { key, kind }
  let inited = false;
  let ready = false;

  const canvas = $("sculptCanvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  const S = 256;
  const off = document.createElement("canvas");
  off.width = S; off.height = S;
  const octx = off.getContext("2d");
  const img = octx.createImageData(S, S);
  let hillshade = null, borderMask = null, coastMask = null, provAt = null, oceanRgb = null, fertMap = null, oreMap = null;

  // ---------------------------------------------------------------- island build
  function rebuild() {
    const t0 = performance.now();
    island = buildCustomIsland(spec, ISLAND_SEED);
    buildMs = performance.now() - t0;
    preparePreview();
    const conn = connectedCount(island);
    const links = linkStats(island);
    let fSum = 0, oSum = 0;
    for (let i = 0; i < island.nProvinces; i++) { fSum += island.fertility[i]; oSum += island.ore[i]; }
    stats = {
      land: island.landShare,
      coastal: links.coastal,
      sea: links.sea,
      edges: links.edges,
      fert: fSum / island.nProvinces,
      ore: oSum / island.nProvinces,
      conn,
      n: island.nProvinces,
      ms: buildMs,
    };
    dirty = true;
    renderStats();
    updateUndoBtn();
  }

  function preparePreview() {
    const R = island.rasterSize;
    const elev = island.elevRaster;
    const own = island.ownerRaster;
    hillshade = new Float32Array(S * S);
    borderMask = new Uint8Array(S * S);
    coastMask = new Uint8Array(S * S);
    provAt = new Int16Array(S * S);
    oceanRgb = new Uint8ClampedArray(S * S * 3);
    fertMap = new Float32Array(S * S);
    oreMap = new Float32Array(S * S);
    const sampleElev = (fx, fy) => {
      const x0 = Math.max(0, Math.min(R - 1, Math.floor(fx)));
      const y0 = Math.max(0, Math.min(R - 1, Math.floor(fy)));
      const x1 = Math.min(R - 1, x0 + 1);
      const y1 = Math.min(R - 1, y0 + 1);
      const tx = fx - x0, ty = fy - y0;
      const a = elev[y0 * R + x0], b = elev[y0 * R + x1], c = elev[y1 * R + x0], d = elev[y1 * R + x1];
      return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    };
    for (let y = 0; y < S; y++) {
      const ry = Math.min(R - 1, y >> 1);
      const fy = (y + 0.5) * (R / S) - 0.5;
      const ny = -1 + ((y + 0.5) * 2) / S;
      for (let x = 0; x < S; x++) {
        const rx = Math.min(R - 1, x >> 1);
        const fx = (x + 0.5) * (R / S) - 0.5;
        const nx = -1 + ((x + 0.5) * 2) / S;
        const idx = y * S + x;
        provAt[idx] = own[ry * R + rx];
        const e = sampleElev(fx, fy);
        const dzdx = (sampleElev(fx + 0.7, fy) - sampleElev(fx - 0.7, fy)) * 4.5;
        const dzdy = (sampleElev(fx, fy + 0.7) - sampleElev(fx, fy - 0.7)) * 4.5;
        hillshade[idx] = Math.max(0.58, Math.min(1.32, 0.96 - dzdx * 0.65 - dzdy * 0.65 + e * 0.14));
        const depth = Math.max(0, Math.min(1, -e * 1.45));
        const shelf = Math.exp(-depth * 7.5);
        const band = (Math.floor(depth * 9) % 2 === 0) ? 3 : 0;
        oceanRgb[idx * 3] = Math.round(9 + shelf * 24 + band);
        oceanRgb[idx * 3 + 1] = Math.round(24 + shelf * 52 + band * 1.3);
        oceanRgb[idx * 3 + 2] = Math.round(42 + shelf * 62 + band * 1.6);
        fertMap[idx] = sampleGrid(spec.fert, nx, ny);
        oreMap[idx] = sampleGrid(spec.ore, nx, ny);
      }
    }
    for (let y = 1; y < S - 1; y++) {
      for (let x = 1; x < S - 1; x++) {
        const idx = y * S + x;
        const p = provAt[idx];
        if (p < 0) continue;
        const pL = provAt[idx - 1], pR = provAt[idx + 1], pU = provAt[idx - S], pD = provAt[idx + S];
        if (pL < 0 || pR < 0 || pU < 0 || pD < 0) coastMask[idx] = 1;
        else if (pL !== p || pR !== p || pU !== p || pD !== p) borderMask[idx] = 1;
      }
    }
  }

  function queueRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => { renderQueued = false; render(); });
  }

  function landColor(e, idx) {
    // Hoehenrelief: Tiefland gruen -> Huegel oliv -> Gebirge braun -> Gipfel hell
    const h = clamp(e, 0, 1);
    let r, g, b;
    if (h < 0.25) { const t = h / 0.25; r = 62 + t * 40; g = 128 + t * 22; b = 70 - t * 8; }
    else if (h < 0.55) { const t = (h - 0.25) / 0.3; r = 102 + t * 48; g = 150 - t * 22; b = 62 + t * 8; }
    else if (h < 0.8) { const t = (h - 0.55) / 0.25; r = 150 + t * 10; g = 128 - t * 24; b = 70 + t * 14; }
    else { const t = (h - 0.8) / 0.2; r = 160 + t * 80; g = 104 + t * 136; b = 84 + t * 156; }
    if (overlay === "fertility") {
      const f = clamp(fertMap[idx], 0, 1);
      r = r * 0.35 + (40 + f * 60) * 0.65;
      g = g * 0.35 + (70 + f * 175) * 0.65;
      b = b * 0.35 + (50 + f * 40) * 0.65;
    } else if (overlay === "ore") {
      const o = clamp(oreMap[idx], 0, 1);
      r = r * 0.35 + (70 + o * 175) * 0.65;
      g = g * 0.35 + (70 + o * 90) * 0.65;
      b = b * 0.35 + (80 - o * 20) * 0.65;
    }
    return [r, g, b];
  }

  function render() {
    if (!canvas || !ctx || !island) return;
    const data = img.data;
    const elev = island.elevRaster;
    const R = island.rasterSize;
    for (let y = 0; y < S; y++) {
      const ry = Math.min(R - 1, y >> 1);
      for (let x = 0; x < S; x++) {
        const idx = y * S + x;
        const o4 = idx * 4;
        const p = provAt[idx];
        if (p < 0) {
          data[o4] = oceanRgb[idx * 3];
          data[o4 + 1] = oceanRgb[idx * 3 + 1];
          data[o4 + 2] = oceanRgb[idx * 3 + 2];
        } else {
          const [r0, g0, b0] = landColor(elev[ry * R + rx_(x)], idx);
          const sh = hillshade[idx];
          let r = r0 * sh, g = g0 * sh, b = b0 * sh;
          if (coastMask[idx]) { r = r * 0.35 + 14; g = g * 0.35 + 20; b = b * 0.35 + 28; }
          else if (showBorders && borderMask[idx]) { r *= 0.7; g *= 0.7; b *= 0.7; }
          data[o4] = r > 255 ? 255 : r;
          data[o4 + 1] = g > 255 ? 255 : g;
          data[o4 + 2] = b > 255 ? 255 : b;
        }
        data[o4 + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    const W = canvas.width;
    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, W, W);
    ctx.drawImage(off, 0, 0, W, W);

    ctx.strokeStyle = "rgba(180, 210, 240, 0.06)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const g = (W * i) / 4;
      ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, W); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(W, g); ctx.stroke();
    }

    // Pinsel-Umriss unter dem Zeiger / Finger
    if (hover) {
      const hx = ((hover.x + 1) * 0.5) * W;
      const hy = ((hover.y + 1) * 0.5) * W;
      const hr = tool === "capital" ? 0.2 * 0.5 * W : radius * 0.5 * W;
      ctx.save();
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, Math.PI * 2);
      ctx.strokeStyle = tool === "capital" ? LINEAGE_META[capitalSlot].light : "rgba(255, 248, 231, 0.85)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash(tool === "capital" ? [4, 3] : []);
      ctx.stroke();
      ctx.restore();
    }

    // 4 Start-Hauptstaedte: Position aus dem Entwurf + tatsaechlich zugeordnete Provinz
    for (let q = 0; q < 4; q++) {
      const [sx, sy] = spec.capitals[q];
      const px = ((sx + 1) * 0.5) * W;
      const py = ((sy + 1) * 0.5) * W;
      const col = LINEAGE_META[q];
      const cap = island.startCapitals[q];
      const ax = ((island.x[cap] + 1) * 0.5) * W;
      const ay = ((island.y[cap] + 1) * 0.5) * W;
      ctx.save();
      if (Math.hypot(ax - px, ay - py) > 3) {
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ax, ay);
        ctx.strokeStyle = col.light; ctx.lineWidth = 1.2; ctx.setLineDash([2, 2]); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(ax, ay, 3, 0, Math.PI * 2); ctx.fillStyle = col.color; ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(px, py, 11, 0, Math.PI * 2);
      ctx.fillStyle = col.color;
      ctx.fill();
      ctx.lineWidth = tool === "capital" && q === capitalSlot ? 3 : 2;
      ctx.strokeStyle = tool === "capital" && q === capitalSlot ? "#fff8e7" : "#0b131d";
      ctx.stroke();
      ctx.fillStyle = "#0b131d";
      ctx.font = "bold 12px " + "sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(q + 1), px, py + 0.5);
      ctx.restore();
    }
    dirty = false;
  }
  function rx_(x) { return Math.min(island.rasterSize - 1, x >> 1); }

  // ---------------------------------------------------------------- UI text
  function setStatus(key, kind) {
    statusKey = key ? { key, kind: kind || "" } : null;
    const el = $("scStatus");
    if (!el) return;
    const s = T().sculptor;
    el.textContent = key ? (s[key] || "") : "";
    el.className = "sc-status" + (kind ? " " + kind : "");
  }

  // Chunk 10 (Phase 7c): Folgeaktionen leeren eine alte Statusmeldung, damit z. B.
  // "Insel-Link kopiert" oder "Rueckgaengig" nicht irrefuehrend stehen bleibt.
  function clearStatus() {
    if (statusKey) setStatus(null);
  }

  function renderStats() {
    if (!stats) return;
    const s = T().sculptor;
    const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    set("scStatLand", fmtPct(stats.land, 1));
    set("scStatCoast", fmtInt(stats.coastal));
    set("scStatSea", fmtInt(stats.sea));
    set("scStatFert", fmtNum(stats.fert, 2));
    set("scStatOre", fmtNum(stats.ore, 2));
    set("scStatConn", stats.conn + "/" + stats.n + (stats.conn === stats.n ? " \u2713" : ""));
    set("scStatTime", fmtNum(stats.ms, 1) + " ms");
    const connEl = $("scStatConn");
    if (connEl) connEl.classList.toggle("sc-ok", stats.conn === stats.n);
    const src = $("scSourceLabel");
    if (src) {
      const p = spec.preset;
      src.textContent = CUSTOM_PRESETS.includes(p) ? s.presets[p] : s.customSource;
    }
  }

  // Wisch-Hinweis nur zeigen, wenn die Geografie-Tabelle auf schmalen Screens wirklich seitlich scrollt
  function updateGeoScrollHint() {
    const hint = $("scGeoScrollHint");
    const wrap = $("scGeoTableScroll");
    if (!hint || !wrap) return;
    hint.classList.toggle("is-scrollable", !wrap.closest("[hidden]") && wrap.scrollWidth > wrap.clientWidth + 1);
  }
  window.addEventListener("resize", updateGeoScrollHint);

  function updateUndoBtn() {
    const b = $("scUndoBtn");
    if (b) b.disabled = undoStack.length === 0;
  }

  function refreshUi() {
    if (!inited) return;
    const s = T().sculptor;
    document.querySelectorAll("#scToolGroup .sc-tool").forEach((b) => {
      const on = b.dataset.tool === tool;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    const capWrap = $("scCapitalWrap");
    if (capWrap) capWrap.hidden = tool !== "capital";
    document.querySelectorAll("#scCapitalGroup .sc-cap").forEach((b) => {
      const on = Number(b.dataset.slot) === capitalSlot;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      const q = Number(b.dataset.slot);
      b.title = lineageName(q);
      b.setAttribute("aria-label", s.capitalFor + " " + lineageName(q));
    });
    document.querySelectorAll("#scOverlayGroup .sc-overlay").forEach((b) => {
      const on = b.dataset.overlay === overlay;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    document.querySelectorAll("#scPresetGroup .sc-preset").forEach((b) => {
      b.classList.toggle("active", b.dataset.preset === spec.preset);
    });
    const rOut = $("scRadiusOut"), sOut = $("scStrengthOut");
    if (rOut) rOut.textContent = fmtNum(radius, 2);
    if (sOut) sOut.textContent = fmtNum(strength, 2);
    const bb = $("scBordersToggle");
    if (bb) { bb.classList.toggle("active", showBorders); bb.setAttribute("aria-pressed", showBorders ? "true" : "false"); }
    if (statusKey) setStatus(statusKey.key, statusKey.kind);
    renderStats();
    renderGeo();
    updateUndoBtn();
    render();
  }

  // ---------------------------------------------------------------- editing
  function pushUndo(snap) {
    undoStack.push(snap);
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    updateUndoBtn();
  }

  function invalidateGeo() {
    if (geoRunning) geoToken++;
    geoRunning = false;
    geoResult = null;
    const btn = $("scGeoBtn");
    if (btn) btn.disabled = false;
    const pw = $("scGeoProgressWrap");
    if (pw) pw.hidden = true;
    renderGeo();
  }

  function afterEdit() {
    rebuild();
    invalidateGeo();
    queueRender();
    document.querySelectorAll("#scPresetGroup .sc-preset").forEach((b) => {
      b.classList.toggle("active", b.dataset.preset === spec.preset);
    });
  }

  function applyAt(x, y) {
    applyBrush(spec, { x, y, radius, tool, strength, capitalSlot });
    spec.preset = "custom";
  }

  function strokeTo(x, y) {
    if (!lastPt) { applyAt(x, y); lastPt = { x, y }; return; }
    const dx = x - lastPt.x, dy = y - lastPt.y;
    const dist = Math.hypot(dx, dy);
    const stepLen = Math.max(0.03, radius * 0.3);
    const n = Math.max(1, Math.ceil(dist / stepLen));
    for (let i = 1; i <= n; i++) applyAt(lastPt.x + (dx * i) / n, lastPt.y + (dy * i) / n);
    lastPt = { x, y };
  }

  function eventPoint(e) {
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    return { x: clamp(nx * 2 - 1, -1, 1), y: clamp(ny * 2 - 1, -1, 1) };
  }

  function onPointerDown(e) {
    if (activePointer !== null) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    clearStatus();
    activePointer = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (_e) { /* ignore */ }
    const p = eventPoint(e);
    hover = p;
    strokeSnapshot = cloneCustomSpec(spec);
    painting = true;
    lastPt = null;
    if (tool === "capital") applyAt(p.x, p.y);
    else strokeTo(p.x, p.y);
    rebuild();
    queueRender();
  }

  function onPointerMove(e) {
    const p = eventPoint(e);
    hover = p;
    if (painting && e.pointerId === activePointer) {
      e.preventDefault();
      if (tool === "capital") applyAt(p.x, p.y);
      else strokeTo(p.x, p.y);
      rebuild();
    }
    queueRender();
  }

  function endStroke(e) {
    if (!painting || (e && e.pointerId !== activePointer)) return;
    painting = false;
    activePointer = null;
    lastPt = null;
    if (strokeSnapshot) {
      const changed = encodeCustomIsland(strokeSnapshot) !== encodeCustomIsland(spec)
        || strokeSnapshot.capitals.some((c, i) => c[0] !== spec.capitals[i][0] || c[1] !== spec.capitals[i][1]);
      if (changed) pushUndo(strokeSnapshot);
      strokeSnapshot = null;
    }
    afterEdit();
  }

  function undo() {
    if (!undoStack.length) return;
    clearStatus();
    spec = undoStack.pop();
    afterEdit();
    setStatus("undone");
  }

  function resetToBaseline() {
    clearStatus();
    pushUndo(cloneCustomSpec(spec));
    spec = cloneCustomSpec(baseline);
    spec.preset = baselinePreset;
    afterEdit();
    setStatus("resetDone");
  }

  function loadPreset(name) {
    if (!CUSTOM_PRESETS.includes(name)) return;
    pushUndo(cloneCustomSpec(spec));
    spec = createCustomSpec(name);
    baseline = cloneCustomSpec(spec);
    baselinePreset = name;
    afterEdit();
    setStatus(null);
  }

  // ---------------------------------------------------------------- actions
  function loadIntoLive() {
    clearStatus();
    // Quantisierte Kopie (wie im Permalink), damit Live-Sim und geteilter Link identisch sind
    const enc = encodeCustomIsland(spec);
    const q = decodeCustomIsland(enc) || cloneCustomSpec(spec);
    q.preset = spec.preset;
    onLoadLive(q, enc);
    switchTab("live");
  }

  function renderGeo() {
    const body = $("scGeoBody");
    const wrap = $("scGeoResults");
    if (!body || !wrap) return;
    if (!geoResult) {
      wrap.hidden = true;
      body.innerHTML = "";
      updateGeoScrollHint();
      const bars = $("scGeoBars");
      if (bars) bars.innerHTML = "";
      return;
    }
    wrap.hidden = false;
    const s = T().sculptor;
    body.innerHTML = "";
    const bars = $("scGeoBars");
    bars.innerHTML = "";
    let best = 0;
    for (let L = 1; L < 4; L++) if (geoResult[L].wins > geoResult[best].wins) best = L;
    for (let L = 0; L < 4; L++) {
      const g = geoResult[L];
      const tr = document.createElement("tr");
      if (L === best && g.wins > 0) tr.className = "sc-geo-best";
      tr.innerHTML =
        '<td><span class="dot" style="background:' + LINEAGE_META[L].color + '"></span>' + lineageName(L) + "</td>" +
        "<td>" + g.wins + " / " + GEO_RUNS + "</td>" +
        "<td>" + fmtPct(g.area / GEO_RUNS, 1) + "</td>" +
        "<td>" + fmtNum(g.happy / GEO_RUNS, 2) + "</td>" +
        "<td>" + fmtNum(g.wealth / GEO_RUNS, 2) + "</td>";
      body.appendChild(tr);

      const row = document.createElement("div");
      row.className = "sc-bar-row";
      const lab = document.createElement("span");
      lab.className = "sc-bar-label";
      lab.textContent = lineageName(L);
      const track = document.createElement("span");
      track.className = "sc-bar-track";
      const fill = document.createElement("span");
      fill.className = "sc-bar-fill";
      fill.style.width = ((g.wins / GEO_RUNS) * 100) + "%";
      fill.style.background = LINEAGE_META[L].color;
      track.appendChild(fill);
      const val = document.createElement("span");
      val.className = "sc-bar-val";
      val.textContent = fmtPct(g.wins / GEO_RUNS, 0);
      row.append(lab, track, val);
      bars.appendChild(row);
    }
    const note = $("scGeoNote");
    if (note) note.textContent = s.geoNote;
    updateGeoScrollHint();
  }

  function runGeoTest() {
    if (!ready) return;
    const presets = getPresets();
    if (!presets) return;
    clearStatus();
    const token = ++geoToken;
    geoRunning = true;
    geoResult = null;
    renderGeo();
    const btn = $("scGeoBtn");
    btn.disabled = true;
    const pw = $("scGeoProgressWrap");
    const bar = $("scGeoProgressBar");
    const ptxt = $("scGeoProgressText");
    pw.hidden = false;
    bar.style.width = "0%";
    ptxt.textContent = "0 / " + GEO_RUNS;
    // Snapshot: waehrend des Tests gemalte Aenderungen beeinflussen diesen Lauf nicht
    const snapIsland = buildCustomIsland(cloneCustomSpec(spec), ISLAND_SEED);
    const acc = [0, 1, 2, 3].map(() => ({ wins: 0, area: 0, happy: 0, wealth: 0 }));
    let done = 0;
    const t0 = performance.now();
    function step() {
      if (token !== geoToken) return; // abgebrochen durch neue Bearbeitung
      // 4 Rotationen x 4 Seeds, identisch zu tests/test_custom_island.mjs
      const r = done % 4;
      const sd = Math.floor(done / 4);
      const res = runSimulation(snapIsland, {
        seed: 1000 + r * 31 + sd * 97,
        recordKeyframes: false,
        factions: presets.presets.map((p, i) => ({
          id: i,
          lineageId: i,
          startProvince: snapIsland.startCapitals[(i + r) % 4],
          vector: p.vector,
        })),
      });
      acc[res.areaWinnerLineage].wins++;
      for (let L = 0; L < 4; L++) {
        const l = res.lineages[L];
        acc[L].area += l.finalAreaShare;
        acc[L].happy += l.finalMedianHappy;
        acc[L].wealth += l.finalMedianWealth;
      }
      done++;
      bar.style.width = ((done / GEO_RUNS) * 100) + "%";
      ptxt.textContent = done + " / " + GEO_RUNS;
      if (done < GEO_RUNS) {
        setTimeout(step, 0);
      } else {
        geoRunning = false;
        btn.disabled = false;
        geoResult = acc;
        geoResult.ms = performance.now() - t0;
        renderGeo();
        pw.hidden = true;
        setStatus("geoDone", "ok");
      }
    }
    setTimeout(step, 10);
  }

  async function copyIslandLink() {
    const enc = encodeCustomIsland(spec);
    const hash = "#tab=sculptor&ci=" + enc;
    try {
      history.replaceState(null, "", window.location.pathname + window.location.search + hash);
    } catch (_e) {
      try { window.location.hash = hash; } catch (_e2) { /* ignore */ }
    }
    const ok = await copyText(window.location.href);
    setStatus(ok ? "linkCopied" : "linkShown", ok ? "ok" : "");
    const out = $("scLinkOut");
    if (out) { out.hidden = false; out.value = window.location.href; }
  }

  // ---------------------------------------------------------------- public
  function bindEvents() {
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", endStroke);
    canvas.addEventListener("pointercancel", endStroke);
    canvas.addEventListener("lostpointercapture", endStroke);
    canvas.addEventListener("pointerleave", (e) => {
      if (!painting && e.pointerType === "mouse") { hover = null; queueRender(); }
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    document.querySelectorAll("#scToolGroup .sc-tool").forEach((b) => {
      b.addEventListener("click", () => { if (TOOLS.includes(b.dataset.tool)) { clearStatus(); tool = b.dataset.tool; refreshUi(); } });
    });
    document.querySelectorAll("#scCapitalGroup .sc-cap").forEach((b) => {
      b.addEventListener("click", () => { clearStatus(); capitalSlot = clamp(Number(b.dataset.slot) | 0, 0, 3); tool = "capital"; refreshUi(); });
    });
    document.querySelectorAll("#scOverlayGroup .sc-overlay").forEach((b) => {
      b.addEventListener("click", () => { if (OVERLAYS.includes(b.dataset.overlay)) { clearStatus(); overlay = b.dataset.overlay; refreshUi(); } });
    });
    document.querySelectorAll("#scPresetGroup .sc-preset").forEach((b) => {
      b.addEventListener("click", () => loadPreset(b.dataset.preset));
    });
    $("scRadius").addEventListener("input", (e) => { clearStatus(); radius = clamp(Number(e.target.value) || 0.28, 0.08, 0.8); refreshUi(); });
    $("scStrength").addEventListener("input", (e) => { clearStatus(); strength = clamp(Number(e.target.value) || 0.3, 0.02, 0.8); refreshUi(); });
    $("scBordersToggle").addEventListener("click", () => { clearStatus(); showBorders = !showBorders; refreshUi(); });
    $("scUndoBtn").addEventListener("click", undo);
    $("scResetBtn").addEventListener("click", resetToBaseline);
    $("scLoadLiveBtn").addEventListener("click", loadIntoLive);
    $("scGeoBtn").addEventListener("click", runGeoTest);
    $("scCopyLinkBtn").addEventListener("click", () => { copyIslandLink(); });
  }

  return {
    init() {
      if (inited || !canvas) return;
      inited = true;
      bindEvents();
      rebuild();
      refreshUi();
    },
    setReady() { ready = true; },
    onShow() { if (inited) { refreshUi(); } },
    onLangChange() { if (inited) refreshUi(); },
    /** Laedt einen Base64URL-Inselcode. Liefert true bei Erfolg. */
    loadEncoded(enc) {
      const dec = decodeCustomIsland(enc);
      if (!dec) return false;
      spec = dec;
      baseline = cloneCustomSpec(dec);
      baselinePreset = "custom";
      undoStack = [];
      if (inited) { afterEdit(); }
      return true;
    },
    getEncoded() { return encodeCustomIsland(spec); },
    getSpec() { return cloneCustomSpec(spec); },
    warnCorrupt() {
      spec = createCustomSpec("archipelago");
      baseline = cloneCustomSpec(spec);
      baselinePreset = "archipelago";
      undoStack = [];
      if (inited) { afterEdit(); }
      setStatus("corruptLink", "warn");
    },
    getStats() { return stats ? { ...stats } : null; },
    getIsland() { return island; },
  };
}
