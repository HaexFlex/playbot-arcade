import { compressP26State } from "./phase26_adapter.js";
import { compressP27State } from "./phase27_adapter.js";
import { compressP28State } from "./phase28_adapter.js";
import { compressP30State } from "./phase30_adapter.js";
// phase4_ui.js — Chunk 79: Phase-4-Panels (3D-Handelsfluss-Boegen, Lichtstimmung, Kamera-Lesezeichen,
// Live-Minimap, Welt- & Szenario-Editor mit Sandbox-Ereignissen, bilaterale Handelsfluesse & Fiskal-Inspektor).
import { compressTradeState, compressEpochLedger, compressTimeseriesHistory, showScenarioWarning, scenarioSaveError } from "./phase25_adapter.js";
import { EDIT_PROVINCE_FIELDS, EDIT_PROVINCE_FIELD_KEYS, SANDBOX_EVENTS, SANDBOX_EVENT_KEYS, SANDBOX_EVENT_TARGET } from "./sim_adapter.js";

export const P4_MOODS = ["day", "golden", "dusk", "atlas", "presentation"];
const MOOD_KEYS = { day: "p4MoodDay", golden: "p4MoodGolden", dusk: "p4MoodDusk", atlas: "p4MoodAtlas", presentation: "p5MoodPresentation" };
// Chunk 85 (Phase 5): Strategie-Overlays (Standard: alle AUS)
export const P5_OVERLAYS = Object.freeze([
  { id: "blockades", chk: "p5BlockadesChk", cnt: "p5BlockadesCount", key: "p5OvBlockades", show: "setShowBlockades", get: "getShowBlockades", data: "getBlockades", list: "zones" },
  { id: "frontlines", chk: "p5FrontlinesChk", cnt: "p5FrontlinesCount", key: "p5OvFrontlines", show: "setShowFrontlines", get: "getShowFrontlines", data: "getFrontlines", list: "segments" },
  { id: "migration", chk: "p5MigrationChk", cnt: "p5MigrationCount", key: "p5OvMigration", show: "setShowMigrationFlows", get: "getShowMigrationFlows", data: "getMigrationFlows", list: "ribbons" },
]);
const FIELD_KEYS = { elevation: "p4Elevation", biome: "p4Biome", owner: "p4Owner", population: "p4Population", fertility: "p4Fertility", unrest: "p4Unrest" };
const EVENT_LABEL_KEYS = { bumper_harvest: "p4EvHarvest", plague_outbreak: "p4EvPlague", trade_boom: "p4EvBoom", financial_panic: "p4EvPanic", tech_breakthrough: "p4EvTech" };
const LS_MOOD = "inselkronik-studio-p4-mood";
const LS_FLOWS = "inselkronik-studio-p4-flows";
const LS_CONVOYS = "inselkronik-studio-p6-convoys";
export const P6_EXPORT_PRESETS = Object.freeze([
  { id: "1920x1080", w: 1920, h: 1080, key: "p6ExportResFhd" },
  { id: "2560x1440", w: 2560, h: 1440, key: "p6ExportResQhd" },
  { id: "3840x2160", w: 3840, h: 2160, key: "p6ExportResUhd" },
]);
const LS_BOOKMARKS = "inselkronik-studio-p4-bookmarks";
const LS_MINIMAP = "inselkronik-studio-p4-minimap";
const LS_TOOLS = "inselkronik-studio-p4-tools";
const MINIMAP_W = 220, MINIMAP_H = 140;

const lsGet = (k, d = null) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export class Phase4UI {
  constructor(ui) {
    this.ui = ui;
    this.sim = ui.sim;
    this.viewport = ui.viewport;
    const storedMood = lsGet(LS_MOOD, "day");
    this.mood = P4_MOODS.includes(storedMood) ? storedMood : "day";
    this.flowsVisible = lsGet(LS_FLOWS, "1") !== "0";
    this.convoysVisible = lsGet(LS_CONVOYS, "1") !== "0";
    this.lastHighResExport = null;
    this.p5Overlays = { blockades: false, frontlines: false, migration: false };
    this.highlightNation = null;
    this.bookmarks = this._loadBookmarks();
    let mm = null;
    try { mm = JSON.parse(lsGet(LS_MINIMAP, "null")); } catch { mm = null; }
    const mobile = typeof window !== "undefined" && window.innerWidth <= 760;
    this.minimap = { mode: mm?.mode === "terrain" ? "terrain" : "politics", collapsed: mm?.collapsed !== undefined ? Boolean(mm.collapsed) : mobile };
    this.toolsCollapsed = lsGet(LS_TOOLS, "1") !== "0";
    this.editor = { field: "unrest", paint: false, radius: 6, values: { elevation: 0.6, biome: 5, owner: 0, population: 5000, fertility: 0.7, unrest: 0.8 } };
    this.editorStatus = null; // { ok, rc, kind, field, count, prov, event, target }
    this.editCount = 0;
    this.editLog = []; // Szenario-Export: applied edits & events
    this.eventLog = [];
    this.lastExport = null;
    this.lastExportStatus = null; // Chunk 94: null | {kind:'busy'} | {kind:'ok', width, height, bytes, capped} | {kind:'err'}
    this._strokeSeen = new Map();
    this._lastFlowSig = "";
    this._minimapTimer = null;
    this._mounted = false;
  }

  t(key) { return this.ui.t(key); }

  // ------------------------------------------------------------------ DOM
  mount() {
    if (this._mounted) return;
    this._mounted = true;
    const vp = document.querySelector(".viewport-wrap");
    if (!vp) return;

    // Analyse & Licht (links, unter der Layer-Leiste)
    const tools = document.createElement("div");
    tools.className = "vp-overlay p4-tools-overlay";
    tools.id = "p4ToolsOverlay";
    tools.innerHTML = '<div class="p4-dock' + (this.toolsCollapsed ? " collapsed" : "") + '" id="p4ToolsDock">' +
      '<button type="button" class="p4-dock-toggle" id="p4ToolsToggle" aria-controls="p4ToolsBody"><span class="p4-ico" aria-hidden="true">&#10022;</span><span data-p4-i18n="p4ToolsTitle"></span><span class="p4-caret" aria-hidden="true">&#9662;</span></button>' +
      '<div class="p4-dock-body" id="p4ToolsBody">' +
        '<div class="p4-row"><label class="p4-check" title=""><input type="checkbox" id="p4FlowsChk"><span data-p4-i18n="p4Flows"></span></label><span class="p4-badge" id="p4FlowsCount">0</span></div>' +
        '<div class="p4-row" id="p6ConvoysRow"><label class="p4-check" title=""><input type="checkbox" id="p6ConvoysChk"><span data-p4-i18n="p6Convoys"></span></label><span class="p4-badge" id="p6ConvoysCount">0</span></div>' +
        '<div class="p4-row"><span class="p4-label" data-p4-i18n="p4Highlight"></span><select id="p4HighlightSel" class="p4-select"></select></div>' +
        '<div class="p4-row p4-col p5-overlays" id="p5OverlayRows"><span class="p4-label" data-p4-i18n="p5OverlaysTitle"></span>' +
          P5_OVERLAYS.map((o) => '<div class="p4-row p5-ov-row"><label class="p4-check"><input type="checkbox" id="' + o.chk + '" data-p5-overlay="' + o.id + '"><span data-p4-i18n="' + o.key + '"></span></label><span class="p4-badge" id="' + o.cnt + '">0</span></div>').join("") +
        '</div>' +
        '<div class="p4-row p4-col"><span class="p4-label" data-p4-i18n="p4Mood"></span><div class="p4-seg p4-wrap" id="p4MoodSeg" role="group">' +
          P4_MOODS.map((m) => '<button type="button" class="p4-btn" data-mood="' + m + '" data-p4-i18n="' + MOOD_KEYS[m] + '"></button>').join("") +
        '</div></div>' +
        '<div class="p4-row p4-col p6-export-box" id="p6ExportBox">' +
          '<span class="p4-label" data-p4-i18n="p6ExportTitle"></span>' +
          '<div class="p6-export-row">' +
            '<select id="p6ExportResSel" class="p4-select p6-export-sel" aria-label="Export resolution">' +
              P6_EXPORT_PRESETS.map((p) => '<option value="' + p.id + '"' + (p.id === "2560x1440" ? " selected" : "") + ' data-p4-i18n="' + p.key + '"></option>').join("") +
            '</select>' +
            '<select id="p6ExportMoodSel" class="p4-select p6-export-sel" aria-label="Export mood"></select>' +
          '</div>' +
          '<button type="button" class="p4-btn p4-accent p6-export-btn" id="p6ExportPngBtn" data-p4-i18n="p6ExportBtn"></button>' +
          '<div class="p6-export-status" id="p6ExportStatus" aria-live="polite"></div>' +
        '</div>' +
        '<div class="p4-row p4-bm-head"><span class="p4-label" data-p4-i18n="p4Bookmarks"></span><button type="button" class="p4-btn p4-accent" id="p4BookmarkSaveBtn" data-p4-i18n="p4BookmarkSave"></button></div>' +
        '<div class="p4-bookmarks" id="p4BookmarkList"></div>' +
      '</div></div>';
    vp.appendChild(tools);

    // Live-Minimap (unten rechts)
    const mm = document.createElement("div");
    mm.className = "vp-overlay p4-minimap-overlay";
    mm.id = "p4MinimapOverlay";
    mm.innerHTML = '<div class="p4-minimap' + (this.minimap.collapsed ? " collapsed" : "") + '" id="p4Minimap">' +
      '<div class="p4-mm-head"><button type="button" class="p4-mm-toggle" id="p4MinimapToggle" aria-controls="p4MinimapBody"><span aria-hidden="true">&#9638;</span> <span data-p4-i18n="p4Minimap"></span><span class="p4-caret" aria-hidden="true">&#9662;</span></button>' +
      '<div class="p4-seg p4-mm-modes" id="p4MinimapModes"><button type="button" class="p4-btn" data-mm-mode="terrain" data-p4-i18n="p4MinimapTerrain"></button><button type="button" class="p4-btn" data-mm-mode="politics" data-p4-i18n="p4MinimapPolitics"></button></div></div>' +
      '<div class="p4-mm-body" id="p4MinimapBody"><canvas id="p4MinimapCanvas" width="' + MINIMAP_W * 2 + '" height="' + MINIMAP_H * 2 + '"></canvas></div>' +
      '</div>';
    vp.appendChild(mm);

    // Welt-Editor als eigener Inspektor-Tab
    const tabs = document.querySelector(".inspector-tabs");
    if (tabs && !document.querySelector('[data-itab="editor"]')) {
      const b = document.createElement("button");
      b.className = "itab";
      b.dataset.itab = "editor";
      b.dataset.tab = "editor";
      b.dataset.p4I18n = "p4EditorTitle";
      tabs.appendChild(b);
      const pane = document.createElement("div");
      pane.id = "pane-editor";
      pane.className = "itab-pane";
      document.querySelector(".inspector-body")?.appendChild(pane);
      b.addEventListener("click", () => this.ui.selectInspectorTab("editor"));
    }

    this._bindTools();
    this._bindMinimap();
    this._bindBrush();
    this.viewport.setLightingMood?.(this.mood);
    this.viewport.setShowTradeFlows?.(this.flowsVisible);
    this.viewport.setShowConvoys?.(this.convoysVisible);
    for (const o of P5_OVERLAYS) this.viewport[o.show]?.(false);
    this.renderStaticText();
    this.syncPhase5Overlays();
    this.syncTradeFlows(true);
    this.syncConvoys();
    this._startMinimapLoop();
  }

  _bindTools() {
    document.getElementById("p4ToolsToggle")?.addEventListener("click", () => {
      this.toolsCollapsed = !this.toolsCollapsed;
      lsSet(LS_TOOLS, this.toolsCollapsed ? "1" : "0");
      document.getElementById("p4ToolsDock")?.classList.toggle("collapsed", this.toolsCollapsed);
      document.getElementById("p4ToolsToggle")?.setAttribute("aria-expanded", String(!this.toolsCollapsed));
      if (!this.toolsCollapsed && window.innerWidth <= 760 && this.ui?.gfx && !this.ui.gfx.collapsed) {
        this.ui.gfx.collapsed = true;
        try { localStorage.setItem("iks3-gfx-collapsed", "1"); } catch {}
        this.ui._syncGraphicsControls?.();
      }
    });
    document.getElementById("p4FlowsChk")?.addEventListener("change", (e) => this.setFlowsVisible(e.target.checked));
    document.getElementById("p6ConvoysChk")?.addEventListener("change", (e) => this.setConvoysVisible(e.target.checked));
    document.getElementById("p6ExportPngBtn")?.addEventListener("click", () => { this.exportHighResMap(); });
    document.getElementById("p4HighlightSel")?.addEventListener("change", (e) => {
      const v = e.target.value;
      this.setHighlightNation(v === "" ? null : Number(v));
    });
    document.querySelectorAll("#p4MoodSeg [data-mood]").forEach((b) => b.addEventListener("click", () => this.setMood(b.dataset.mood)));
    document.querySelectorAll("#p5OverlayRows [data-p5-overlay]").forEach((c) => c.addEventListener("change", (e) => this.setPhase5Overlay(c.dataset.p5Overlay, e.target.checked)));
    document.getElementById("p4BookmarkSaveBtn")?.addEventListener("click", () => this.saveBookmark());
    document.getElementById("p4BookmarkList")?.addEventListener("click", (e) => {
      const fly = e.target.closest("[data-bm-fly]");
      const del = e.target.closest("[data-bm-del]");
      if (fly) this.flyToBookmark(Number(fly.dataset.bmFly));
      else if (del) this.deleteBookmark(Number(del.dataset.bmDel));
    });
  }

  _bindMinimap() {
    document.getElementById("p4MinimapToggle")?.addEventListener("click", () => this.setMinimapCollapsed(!this.minimap.collapsed));
    document.querySelectorAll("#p4MinimapModes [data-mm-mode]").forEach((b) => b.addEventListener("click", () => {
      this.minimap.mode = b.dataset.mmMode;
      this._saveMinimap();
      this.renderMinimap();
      this._syncMinimapControls();
    }));
    const cv = document.getElementById("p4MinimapCanvas");
    cv?.addEventListener("click", (e) => {
      const rect = cv.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const u = (e.clientX - rect.left) / rect.width;
      const v = (e.clientY - rect.top) / rect.height;
      this.minimapFlyTo(u, v);
    });
  }

  _bindBrush() {
    this.viewport.onBrushStroke?.((stroke) => this._onBrushStroke(stroke));
  }

  // ------------------------------------------------------------------ Handelsfluss-Boegen
  _flowPayload() {
    return (this.sim.metrics?.trade_flows || []).map((f) => ({
      fromProv: f.from_prov, toProv: f.to_prov, value: f.value, goodId: f.good_id, seaRoute: Boolean(f.sea_route),
      fromNation: f.from_nation, toNation: f.to_nation,
    }));
  }

  syncTradeFlows(force = false) {
    const flows = this._flowPayload();
    const sig = JSON.stringify(flows) + "|" + this.highlightNation + "|" + this.flowsVisible;
    if (!force && sig === this._lastFlowSig) return;
    this._lastFlowSig = sig;
    this.viewport.setTradeFlows?.(flows, { highlightNationId: this.highlightNation });
    this.viewport.setShowTradeFlows?.(this.flowsVisible);
    const cnt = document.getElementById("p4FlowsCount");
    if (cnt) cnt.textContent = this.ui.fmtInt(this.viewport.getTradeFlows?.().arcs ?? flows.length);
    this.syncConvoys();
  }

  // ------------------------------------------------------------------ Chunk 92: Phase-6 Konvois & High-Res-PNG-Export
  setConvoysVisible(v) {
    this.convoysVisible = Boolean(v);
    lsSet(LS_CONVOYS, this.convoysVisible ? "1" : "0");
    this.viewport.setShowConvoys?.(this.convoysVisible);
    this.syncConvoys();
    return this.convoysVisible;
  }

  syncConvoys() {
    const chk = document.getElementById("p6ConvoysChk");
    const on = Boolean(this.viewport.getShowConvoys?.() ?? this.convoysVisible);
    if (chk) chk.checked = on;
    const st = this.viewport.getConvoyStats?.() || { convoys: 0, convoyShips: 0, patrols: 0, visible: on };
    const cnt = document.getElementById("p6ConvoysCount");
    if (cnt) {
      const total = (st.convoyShips || 0) + (st.patrols || 0);
      cnt.textContent = this.ui.fmtInt(total);
      cnt.title = this.t("p6ConvoysTip")
        .replace("{convoys}", this.ui.fmtInt(st.convoys || 0))
        .replace("{ships}", this.ui.fmtInt(st.convoyShips || 0))
        .replace("{patrols}", this.ui.fmtInt(st.patrols || 0));
    }
    return st;
  }

  _syncExportMoodOptions() {
    const sel = document.getElementById("p6ExportMoodSel");
    if (!sel) return;
    const prev = sel.value;
    const sig = this.ui.lang;
    if (sel.dataset.sig === sig) return;
    sel.dataset.sig = sig;
    sel.innerHTML =
      '<option value="">' + esc(this.t("p6ExportCurrentMood")) + "</option>" +
      '<option value="presentation">' + esc(this.t("p5MoodPresentation")) + "</option>" +
      '<option value="day">' + esc(this.t("p4MoodDay")) + "</option>" +
      '<option value="golden">' + esc(this.t("p4MoodGolden")) + "</option>" +
      '<option value="dusk">' + esc(this.t("p4MoodDusk")) + "</option>" +
      '<option value="atlas">' + esc(this.t("p4MoodAtlas")) + "</option>";
    sel.value = prev || "presentation";
  }

  async exportHighResMap(opts = {}) {
    const btn = document.getElementById("p6ExportPngBtn");
    const status = document.getElementById("p6ExportStatus");
    const resSel = document.getElementById("p6ExportResSel");
    const moodSel = document.getElementById("p6ExportMoodSel");
    const preset = P6_EXPORT_PRESETS.find((p) => p.id === (opts.preset || resSel?.value)) || P6_EXPORT_PRESETS[1];
    const width = Number(opts.width) || preset.w;
    const height = Number(opts.height) || preset.h;
    const moodVal = opts.mood !== undefined ? opts.mood : (moodSel?.value || null);
    const mood = moodVal ? moodVal : null;
    if (btn) btn.disabled = true;
    this.lastExportStatus = { kind: "busy" };
    this.renderExportStatus();
    try {
      const res = await this.viewport.exportHighResPng?.({ width, height, mood, mimeType: "image/png" });
      this.lastHighResExport = res || null;
      if (!res || !res.dataUrl || !res.bytes) {
        this.lastExportStatus = { kind: "err" };
        this.renderExportStatus();
        return res || null;
      }
      if (opts.download !== false && typeof document !== "undefined") {
        const tick = this.sim.snapshot?.tick ?? 0;
        const a = document.createElement("a");
        a.href = res.dataUrl;
        a.download = "inselkronik-studio-t" + tick + "-" + res.width + "x" + res.height + ".png";
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      this.lastExportStatus = { kind: "ok", width: res.width, height: res.height, bytes: res.bytes, capped: Boolean(res.capped) };
      this.renderExportStatus();
      return res;
    } catch (err) {
      this.lastExportStatus = { kind: "err" };
      this.renderExportStatus();
      return null;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /** Chunk 94: Rendert #p6ExportStatus aus dem strukturierten Zustand in der aktuellen Sprache. */
  renderExportStatus() {
    const status = document.getElementById("p6ExportStatus");
    if (!status) return;
    const st = this.lastExportStatus;
    if (!st) {
      status.textContent = "";
      status.className = "p6-export-status";
      return;
    }
    if (st.kind === "busy") {
      status.textContent = this.t("p6ExportBusy");
      status.className = "p6-export-status busy";
      return;
    }
    if (st.kind === "err") {
      status.textContent = this.t("p6ExportFailed");
      status.className = "p6-export-status err";
      return;
    }
    const mb = (Number(st.bytes) / (1024 * 1024)).toFixed(2);
    const mbFmt = this.ui.lang === "de-CH" ? mb.replace(".", ",") : mb;
    const baseMsg = this.t("p6ExportDone")
      .replace("{w}", String(st.width))
      .replace("{h}", String(st.height))
      .replace("{mb}", mbFmt);
    status.textContent = st.capped ? baseMsg + " (" + this.t("p6ExportCapped") + ")" : baseMsg;
    status.className = "p6-export-status ok";
  }

  setFlowsVisible(v) {
    this.flowsVisible = Boolean(v);
    lsSet(LS_FLOWS, this.flowsVisible ? "1" : "0");
    this.viewport.setShowTradeFlows?.(this.flowsVisible);
    this.syncTradeFlows(true);
    this._syncToolsControls();
    this.renderMinimap();
    return this.flowsVisible;
  }

  setHighlightNation(n) {
    const nn = n === null || n === undefined || n === "" || !Number.isFinite(Number(n)) || Number(n) < 0 ? null : Math.trunc(Number(n));
    this.highlightNation = nn;
    this.syncTradeFlows(true);
    this._syncToolsControls();
    this._syncTradeRows();
    this.renderMinimap();
    return nn;
  }

  // ------------------------------------------------------------------ Chunk 85: Phase-5 Strategie-Overlays
  setPhase5Overlay(id, visible) {
    const o = P5_OVERLAYS.find((x) => x.id === id);
    if (!o) return null;
    this.p5Overlays[id] = Boolean(visible);
    this.viewport[o.show]?.(this.p5Overlays[id]);
    this.syncPhase5Overlays();
    return this.p5Overlays[id];
  }

  syncPhase5Overlays() {
    for (const o of P5_OVERLAYS) {
      const chk = document.getElementById(o.chk);
      const on = Boolean(this.viewport[o.get]?.() ?? this.p5Overlays[o.id]);
      if (chk) chk.checked = on;
      const cnt = document.getElementById(o.cnt);
      if (cnt) {
        const d = this.viewport[o.data]?.();
        const n = Array.isArray(d?.[o.list]) ? d[o.list].length : 0;
        cnt.textContent = this.ui.fmtInt(n);
      }
    }
    this.syncConvoys();
  }

  // ------------------------------------------------------------------ Lichtstimmung
  setMood(mood) {
    const m = P4_MOODS.includes(mood) ? mood : "day";
    this.mood = m;
    lsSet(LS_MOOD, m);
    this.viewport.setLightingMood?.(m);
    this._syncToolsControls();
    return this.viewport.getLightingMood?.() ?? m;
  }

  // ------------------------------------------------------------------ Kamera-Lesezeichen
  _loadBookmarks() {
    try {
      const arr = JSON.parse(lsGet(LS_BOOKMARKS, "[]"));
      return Array.isArray(arr) ? arr.filter((b) => b && b.state && typeof b.state === "object") : [];
    } catch { return []; }
  }

  _saveBookmarks() { lsSet(LS_BOOKMARKS, JSON.stringify(this.bookmarks)); }

  saveBookmark(name) {
    const state = this.viewport.getCameraState?.();
    if (!state) return null;
    const bm = { id: Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), n: this.bookmarks.length + 1, name: name || null, state };
    // Laufende Nummer: kleinste freie
    const used = new Set(this.bookmarks.map((b) => b.n));
    let n = 1; while (used.has(n)) n++;
    bm.n = n;
    this.bookmarks.push(bm);
    this.bookmarks.sort((a, b) => a.n - b.n);
    this._saveBookmarks();
    this.renderBookmarks();
    this.ui.addLog(this.t("p4LogBookmark") + " " + n, { msgKey: "chronicleP4Bookmark", msgParams: { n } });
    return bm;
  }

  flyToBookmark(index, durationMs = 700) {
    const bm = this.bookmarks[index];
    if (!bm) return false;
    this.viewport.setCameraState?.(bm.state, durationMs);
    this.lastFlyTo = { index, state: bm.state };
    return true;
  }

  deleteBookmark(index) {
    if (index < 0 || index >= this.bookmarks.length) return false;
    this.bookmarks.splice(index, 1);
    this._saveBookmarks();
    this.renderBookmarks();
    return true;
  }

  renderBookmarks() {
    const host = document.getElementById("p4BookmarkList");
    if (!host) return;
    if (!this.bookmarks.length) {
      host.innerHTML = '<div class="p4-empty">' + esc(this.t("p4BookmarkEmpty")) + "</div>";
      return;
    }
    host.innerHTML = this.bookmarks.map((b, i) => {
      const s = b.state || {};
      const label = b.name || (this.t("p4BookmarkName") + " " + b.n);
      const tip = "d=" + Math.round(Number(s.distance) || 0) + " · yaw " + Math.round(Number(s.yaw) || 0) + "° · pitch " + Math.round(Number(s.pitch) || 0) + "°";
      return '<div class="p4-bm" data-bm-index="' + i + '"><button type="button" class="p4-bm-fly" data-bm-fly="' + i + '" title="' + esc(this.t("p4BookmarkFly") + " · " + tip) + '">&#10148; ' + esc(label) + '</button>' +
        '<button type="button" class="p4-bm-del" data-bm-del="' + i + '" title="' + esc(this.t("p4BookmarkDelete")) + '" aria-label="' + esc(this.t("p4BookmarkDelete")) + '">&#10005;</button></div>';
    }).join("");
  }

  // ------------------------------------------------------------------ Minimap
  _saveMinimap() { lsSet(LS_MINIMAP, JSON.stringify(this.minimap)); }

  setMinimapCollapsed(c) {
    this.minimap.collapsed = Boolean(c);
    this._saveMinimap();
    document.getElementById("p4Minimap")?.classList.toggle("collapsed", this.minimap.collapsed);
    document.getElementById("p4MinimapToggle")?.setAttribute("aria-expanded", String(!this.minimap.collapsed));
    if (!this.minimap.collapsed) this.renderMinimap();
  }

  renderMinimap() {
    if (this.minimap.collapsed) return null;
    const cv = document.getElementById("p4MinimapCanvas");
    if (!cv || !this.viewport.renderOverviewCanvas) return null;
    try {
      return this.viewport.renderOverviewCanvas(cv, { mode: this.minimap.mode, tradeFlows: this.flowsVisible, viewport: true, cities: true, borders: true });
    } catch (err) {
      return null;
    }
  }

  _startMinimapLoop() {
    const tick = () => { this.renderMinimap(); this._minimapTimer = setTimeout(tick, 220); };
    tick();
  }

  minimapFlyTo(u, v) {
    const cv = document.getElementById("p4MinimapCanvas");
    const opts = cv ? { width: cv.width, height: cv.height } : {};
    const w = this.viewport.overviewToWorld?.(u, v, opts);
    if (!w || !Number.isFinite(w.x) || !Number.isFinite(w.z)) return null;
    const x = Math.max(-128, Math.min(128, w.x));
    const z = Math.max(-128, Math.min(128, w.z));
    this.viewport.setCameraState?.({ target: [x, 0, z] }, 650);
    this.lastMinimapTarget = { u, v, x, z };
    return this.lastMinimapTarget;
  }

  _syncMinimapControls() {
    document.querySelectorAll("#p4MinimapModes [data-mm-mode]").forEach((b) => b.classList.toggle("active", b.dataset.mmMode === this.minimap.mode));
    document.getElementById("p4Minimap")?.classList.toggle("collapsed", this.minimap.collapsed);
  }

  // ------------------------------------------------------------------ Welt-Editor
  selectedProvince() {
    const pid = this.viewport.selectedProv;
    return Number.isInteger(pid) && pid >= 0 && this.sim.snapshot?.provinces?.[pid] ? pid : null;
  }

  setEditorField(field) {
    if (EDIT_PROVINCE_FIELD_KEYS.includes(field)) this.editor.field = field;
    this.renderEditor();
  }

  setEditorValue(field, value) {
    if (field in this.editor.values) this.editor.values[field] = Number(value);
  }

  setPaint(active) {
    this.editor.paint = Boolean(active);
    if (this.editor.paint) {
      // Phase-3-Grafikpinsel deaktivieren, damit nur der Welt-Editor malt
      const gfxChk = document.getElementById("gfxBrushChk");
      if (gfxChk && gfxChk.checked) { gfxChk.checked = false; }
      this.viewport.setBrushMode?.({ active: true, applyEdits: false, radius: this.editor.radius });
    } else {
      this.viewport.setBrushMode?.({ active: false });
    }
    this.renderEditor();
  }

  setBrushRadius(r) {
    this.editor.radius = Math.max(1, Math.min(30, Number(r) || 6));
    if (this.editor.paint) this.viewport.setBrushMode?.({ active: true, applyEdits: false, radius: this.editor.radius });
  }

  _refreshAfterSimChange() {
    this.viewport.loadSnapshot(this.sim.snapshot);
    this.viewport.syncBattlesFromMetrics?.(this.sim.metrics, this.sim.snapshot);
    this.ui.updateLiveViews();
  }

  /** Wendet das aktuelle Editor-Feld mit dem eingestellten Wert auf eine Liste von Provinzen an. */
  applyEditToProvinces(pids, field = this.editor.field, value = this.editor.values[field]) {
    const ids = [...new Set((pids || []).map(Number).filter((p) => Number.isInteger(p) && p >= 0))];
    let ok = 0, lastRc = 0;
    for (const pid of ids) {
      const rc = this.sim.editProvince(pid, field, value);
      if (rc === 0) { ok++; this.editLog.push({ tick: this.sim.snapshot?.tick ?? 0, province_id: pid, field, value: Number(value) }); }
      else lastRc = rc;
    }
    if (this.editLog.length > 2000) this.editLog.splice(0, this.editLog.length - 2000);
    this.editCount += ok;
    this.editorStatus = { kind: "edit", ok: ok > 0, rc: ok > 0 ? 0 : lastRc, field, count: ok, prov: ids[0] ?? null, value: Number(value) };
    if (ok > 0) {
      this._refreshAfterSimChange();
      if (ids.length === 1 || !this._strokeLogSuppress) {
        this.ui.addLog("", { msgKey: "chronicleP4Edit", msgParams: { field, count: ok, prov: ids[0] ?? null }, provId: ids.length === 1 ? ids[0] : null });
      }
    } else {
      this.renderEditor();
    }
    return { ok, rc: ok > 0 ? 0 : lastRc };
  }

  applyEditToSelection() {
    const pid = this.selectedProvince();
    if (pid === null) { this.editorStatus = { kind: "nosel" }; this.renderEditor(); return { ok: 0, rc: -2 }; }
    return this.applyEditToProvinces([pid]);
  }

  _onBrushStroke(stroke) {
    if (!this.editor.paint || !stroke) return;
    const gfxApply = this.viewport.getBrushMode?.()?.applyEdits;
    if (gfxApply) return; // Phase-3-Pinsel aktiv: nicht eingreifen
    let seen = this._strokeSeen.get(stroke.strokeId);
    if (!seen) { seen = new Set(); this._strokeSeen.set(stroke.strokeId, seen); if (this._strokeSeen.size > 20) this._strokeSeen.delete(this._strokeSeen.keys().next().value); }
    let ids = Array.isArray(stroke.provinceIds) && stroke.provinceIds.length ? stroke.provinceIds : [];
    if (!ids.length && Number.isInteger(stroke.provinceId) && stroke.provinceId >= 0) ids = [stroke.provinceId];
    const fresh = ids.filter((p) => !seen.has(p));
    fresh.forEach((p) => seen.add(p));
    if (!fresh.length) return;
    if (Number.isInteger(stroke.provinceId) && stroke.provinceId >= 0 && stroke.phase === "start") {
      this.viewport.selectedProv = stroke.provinceId;
      this.viewport.engine?.selectProvince?.(stroke.provinceId, false);
    }
    this._strokeLogSuppress = stroke.phase !== "start";
    this.applyEditToProvinces(fresh);
    this._strokeLogSuppress = false;
  }

  triggerSandboxEvent(eventKey) {
    const et = typeof eventKey === "string" ? SANDBOX_EVENTS[eventKey] : Number(eventKey);
    if (!Number.isInteger(et) || et < 0 || et > 4) return -2;
    const pid = this.selectedProvince();
    if (pid === null) { this.editorStatus = { kind: "nosel" }; this.renderEditor(); return -3; }
    const prov = this.sim.snapshot.provinces[pid];
    let target = pid;
    if (SANDBOX_EVENT_TARGET[et] === "nation") {
      const owner = Number(prov.owner);
      if (owner === 65535 || owner < 0) { this.editorStatus = { kind: "event", ok: false, rc: -3, event: SANDBOX_EVENT_KEYS[et] }; this.renderEditor(); return -3; }
      target = owner;
    }
    const rc = this.sim.triggerEvent(et, target);
    this.editorStatus = { kind: "event", ok: rc === 0, rc, event: SANDBOX_EVENT_KEYS[et], target, targetKind: SANDBOX_EVENT_TARGET[et], prov: pid };
    if (rc === 0) {
      this.eventLog.push({ tick: this.sim.snapshot?.tick ?? 0, event: SANDBOX_EVENT_KEYS[et], target_id: target });
      this._refreshAfterSimChange();
      this.ui.addLog("", { msgKey: "chronicleP4Event", msgParams: { event: SANDBOX_EVENT_KEYS[et], target, targetKind: SANDBOX_EVENT_TARGET[et] }, provId: SANDBOX_EVENT_TARGET[et] === "province" ? target : null });
    } else this.renderEditor();
    return rc;
  }

  /** Aktuelle Welt + Parameter als gueltiges Szenario (schema_version 3.0.0) inkl. Provinz-Zustand. */
  buildScenarioExport() {
    const payload = this.ui.exportScenario();
    const snap = this.sim.snapshot;
    const provs = snap?.provinces || [];
    const r3 = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 1000) / 1000 : null);
    payload.meta = { ...payload.meta, name: payload.meta.name + "-edited", description: "Inselkronik Studio v31.0 world editor export (Phase 4)" };
    payload.world_state = {
      tick: snap?.tick ?? 0,
      year: snap?.year ?? 0,
      province_count: provs.length,
      nation_count: (snap?.nations || []).length,
      provinces: provs.map((p) => {
        const st = this.sim.getProvinceEditState(p.id) || {};
        return { id: p.id, owner: st.owner ?? (p.owner === 65535 ? -1 : p.owner), biome: p.biome, elevation: r3(st.elevation), fertility: r3(st.fertility), population: r3(p.pop), unrest: r3(p.unrest) };
      }),
      nations: (this.sim.metrics?.nations_summary || []).map((n) => ({ id: n.id, treasury: r3(n.treasury), debt: r3(n.debt), exports_value: r3(n.exports_value), imports_value: r3(n.imports_value) })),
    };
    payload.editor_log = { edits: this.editLog.slice(-500), events: this.eventLog.slice(-200) };
    payload.view = { lighting_mood: this.mood, trade_flows_visible: this.flowsVisible, camera: this.viewport.getCameraState?.() ?? null };
    return payload;
  }

  async exportScenarioFile() {
    const payload = this.buildScenarioExport();
    try {
      const history = compressTimeseriesHistory(payload.timeseries_history);
      history.catch(() => {});
      const ledger = compressEpochLedger(payload.phase23);
      ledger.catch(() => {});
      if (payload.phase25) payload.phase25 = await compressTradeState(payload.phase25);
      if (payload.phase26 !== undefined) payload.phase26 = await compressP26State(payload.phase26);
      if (payload.phase27 !== undefined) payload.phase27 = await compressP27State(payload.phase27);
      if (payload.phase28 !== undefined) payload.phase28 = await compressP28State(payload.phase28);
      if (payload.phase30 !== undefined) payload.phase30 = await compressP30State(payload.phase30);
      if (payload.timeseries_history !== undefined) payload.timeseries_history = await history;
      if (payload.phase23 !== undefined) payload.phase23 = await ledger;
    } catch {
      showScenarioWarning(this.ui, scenarioSaveError(this.ui));
      return null;
    }
    const json = JSON.stringify(payload, null, 2);
    this.lastExport = json;
    try {
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = payload.meta.name + ".json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch { /* Download optional (Tests lesen lastExport) */ }
    this.ui.showToast(this.t("p4ExportOk"));
    return payload;
  }

  _nationOptionsHtml(selected, includeUnowned = true) {
    const nations = this.sim.snapshot?.nations || [];
    let html = includeUnowned ? '<option value="-1"' + (Number(selected) === -1 ? " selected" : "") + ">" + esc(this.t("p4Unowned")) + "</option>" : "";
    for (const n of nations) html += '<option value="' + n.id + '"' + (Number(selected) === n.id ? " selected" : "") + ">#" + (n.id + 1) + " " + esc(this.ui.nationName ? this.ui.nationName(n.id) : "") + "</option>";
    return html;
  }

  renderEditor() {
    const host = document.getElementById("pane-editor");
    if (!host) return;
    const ed = this.editor;
    const pid = this.selectedProvince();
    const st = pid === null ? null : this.sim.getProvinceEditState(pid);
    const biomes = this.t("p4Biomes11") || [];
    const fieldBtns = EDIT_PROVINCE_FIELD_KEYS.map((f) => '<button type="button" class="p4-btn' + (ed.field === f ? " active" : "") + '" data-ed-field="' + f + '">' + esc(this.t(FIELD_KEYS[f])) + "</button>").join("");
    let valueCtrl = "";
    const v = ed.values[ed.field];
    if (ed.field === "biome") {
      valueCtrl = '<select id="p4EdValue" class="p4-select">' + biomes.map((b, i) => '<option value="' + i + '"' + (Number(v) === i ? " selected" : "") + ">" + i + " · " + esc(b) + "</option>").join("") + "</select>";
    } else if (ed.field === "owner") {
      valueCtrl = '<select id="p4EdValue" class="p4-select">' + this._nationOptionsHtml(v, true) + "</select>";
    } else if (ed.field === "population") {
      valueCtrl = '<input id="p4EdValue" class="p4-input" type="number" min="0" max="1000000000" step="100" value="' + Number(v) + '">';
    } else {
      valueCtrl = '<input id="p4EdValue" class="p4-range" type="range" min="0" max="1" step="0.01" value="' + Number(v) + '"><output id="p4EdValueOut" class="p4-out">' + this.ui.fmtDec(Number(v), 2) + "</output>";
    }
    const curRows = st ? EDIT_PROVINCE_FIELD_KEYS.map((f) => {
      let val;
      if (f === "owner") val = st.owner < 0 ? esc(this.t("p4Unowned")) : "#" + (st.owner + 1);
      else if (f === "biome") val = st.biome + " · " + esc(biomes[st.biome] ?? "");
      else if (f === "population") val = this.ui.fmtInt(st.population);
      else val = st[f] === null || st[f] === undefined ? "—" : this.ui.fmtDec(st[f], 3);
      return '<div class="p4-cur' + (ed.field === f ? " active" : "") + '" data-cur-field="' + f + '"><span>' + esc(this.t(FIELD_KEYS[f])) + "</span><strong>" + val + "</strong></div>";
    }).join("") : '<div class="p4-empty">' + esc(this.t("p4EditorNoSel")) + "</div>";

    let status = esc(this.t("p4EditorIdle"));
    const s = this.editorStatus;
    if (s) {
      if (s.kind === "nosel") status = esc(this.t("p4EditorNoSel"));
      else if (s.kind === "edit") status = s.ok ? esc(this.t("p4EditorOk") + ": " + this.t(FIELD_KEYS[s.field]) + " · " + s.count + " × " + this.t("p4EditorSel")) : esc(this.t("p4EditorErr") + " " + s.rc + ")");
      else if (s.kind === "event") status = s.ok ? esc(this.t("p4EventOk") + ": " + this.t(EVENT_LABEL_KEYS[s.event]) + " → " + (s.targetKind === "nation" ? "#" + (s.target + 1) : this.t("p4EditorSel") + " #" + s.target)) : esc(this.t("p4EditorErr") + " " + s.rc + ")");
    }
    status += " · " + this.ui.fmtInt(this.editCount) + " " + esc(this.t("p4Edits"));

    const evBtns = SANDBOX_EVENT_KEYS.map((k, i) => '<button type="button" class="p4-btn p4-ev" data-ed-event="' + k + '" title="' + esc(this.t(i < 2 ? "p4EvTargetProv" : "p4EvTargetNation")) + '">' + esc(this.t(EVENT_LABEL_KEYS[k])) + "</button>").join("");

    host.innerHTML =
      '<div class="p4-editor" id="p4Editor">' +
      '<div class="sec-head">' + esc(this.t("p4EditorTitle")) + "</div>" +
      '<div class="p4-ed-sel" id="p4EdSelection">' + (pid === null ? esc(this.t("p4EditorNoSel")) : esc(this.t("p4EditorSel")) + " <strong>#" + pid + "</strong>") + "</div>" +
      '<div class="p4-cur-grid" id="p4EdCurrent">' + curRows + "</div>" +
      '<div class="p4-ed-label">' + esc(this.t("p4Field")) + '</div><div class="p4-seg p4-wrap" id="p4EdFieldSeg">' + fieldBtns + "</div>" +
      '<div class="p4-ed-label">' + esc(this.t("p4Value")) + " · " + esc(this.t(FIELD_KEYS[ed.field])) + '</div><div class="p4-row" id="p4EdValueRow">' + valueCtrl + "</div>" +
      '<div class="p4-row"><label class="p4-check" title="' + esc(this.t("p4EditorPaintTip")) + '"><input type="checkbox" id="p4EdPaintChk"' + (ed.paint ? " checked" : "") + "><span>" + esc(this.t("p4EditorPaint")) + "</span></label>" +
        '<label class="p4-slider"><span>' + esc(this.t("p4Radius")) + '</span><input id="p4EdRadius" type="range" min="1" max="30" step="1" value="' + ed.radius + '"><output id="p4EdRadiusOut">' + ed.radius + "</output></label></div>" +
      '<div class="p4-row"><button type="button" class="btn primary sm" id="p4EdApplyBtn"' + (pid === null ? " disabled" : "") + ">" + esc(this.t("p4Apply")) + "</button></div>" +
      '<div class="p4-status" id="p4EdStatus" data-ok="' + (s && s.ok === false ? "0" : "1") + '">' + status + "</div>" +
      '<div class="sec-head">' + esc(this.t("p4Events")) + '</div><div class="p4-events" id="p4EdEvents">' + evBtns + "</div>" +
      '<div class="p4-row p4-export-row"><button type="button" class="btn sm" id="p4ExportScenarioBtn" title="' + esc(this.t("p4ExportTip")) + '">&#8681; ' + esc(this.t("p4ExportScenario")) + "</button></div>" +
      "</div>";

    host.querySelectorAll("[data-ed-field]").forEach((b) => b.addEventListener("click", () => this.setEditorField(b.dataset.edField)));
    const val = host.querySelector("#p4EdValue");
    val?.addEventListener("input", (e) => {
      this.setEditorValue(ed.field, e.target.value);
      const out = host.querySelector("#p4EdValueOut");
      if (out) out.textContent = this.ui.fmtDec(Number(e.target.value), 2);
    });
    val?.addEventListener("change", (e) => this.setEditorValue(ed.field, e.target.value));
    host.querySelector("#p4EdPaintChk")?.addEventListener("change", (e) => this.setPaint(e.target.checked));
    host.querySelector("#p4EdRadius")?.addEventListener("input", (e) => {
      this.setBrushRadius(e.target.value);
      const out = host.querySelector("#p4EdRadiusOut");
      if (out) out.textContent = String(this.editor.radius);
    });
    host.querySelector("#p4EdApplyBtn")?.addEventListener("click", () => this.applyEditToSelection());
    host.querySelectorAll("[data-ed-event]").forEach((b) => b.addEventListener("click", () => this.triggerSandboxEvent(b.dataset.edEvent)));
    host.querySelector("#p4ExportScenarioBtn")?.addEventListener("click", () => this.exportScenarioFile());
  }

  // ------------------------------------------------------------------ Handel & Fiskal
  _goodName(goodId) {
    const keys = ["food", "wood", "stone", "ore", "iron", "coal", "textiles", "tools", "ships", "luxury", "knowledge", "arms"];
    return this.ui._goodName ? this.ui._goodName(keys[goodId] || String(goodId)) : String(goodId);
  }

  _natChip(id) {
    if (id === null || id === undefined || id < 0) return '<span class="p4-nat">' + esc(this.t("p4Unowned")) + "</span>";
    return '<span class="p4-nat"><span class="swatch" style="background:' + this.ui._nationColor(id) + '"></span>#' + (id + 1) + "</span>";
  }

  tradeInspectorHtml() {
    const m = this.sim.metrics || {};
    const flows = m.trade_flows || [];
    const nations = [...(m.nations_summary || [])].sort((a, b) => a.id - b.id);
    const hl = this.highlightNation;
    const rows = flows.map((f, i) => {
      const active = hl !== null && (f.from_nation === hl || f.to_nation === hl);
      const internal = f.from_nation === f.to_nation;
      return '<tr class="p4-flow-row' + (active ? " hl" : "") + '" data-flow-index="' + i + '" data-flow-from="' + f.from_nation + '" data-flow-to="' + f.to_nation + '" title="' + esc(this.t("p4TradeTip")) + '">' +
        "<td>" + this._natChip(f.from_nation) + " <span class=\"p4-prov\">#" + f.from_prov + "</span></td>" +
        "<td>" + (internal ? '<span class="p4-internal">' + esc(this.t("p4Internal")) + "</span> " : "") + this._natChip(f.to_nation) + " <span class=\"p4-prov\">#" + f.to_prov + "</span></td>" +
        "<td>" + esc(this._goodName(f.good_id)) + "</td>" +
        '<td class="num">' + this.ui.fmtDec(f.volume, 1) + "</td>" +
        '<td class="num">' + this.ui.fmtDec(f.value, 1) + "</td>" +
        '<td class="num">' + this.ui.fmtDec(f.tariff_revenue, 1) + "</td>" +
        '<td><span class="p4-mode ' + (f.sea_route ? "sea" : "land") + '">' + esc(this.t(f.sea_route ? "p4Sea" : "p4Land")) + "</span></td></tr>";
    }).join("");
    const shortRows = nations.map((n) => {
      const sh = (n.top_shortages || []).map((g) => '<span class="p4-shortage" data-good="' + g + '">' + esc(this._goodName(g)) + "</span>").join("") || '<span class="p4-empty-inline">' + esc(this.t("p4NoShortages")) + "</span>";
      const bal = Number(n.trade_balance) || 0;
      return '<tr class="p4-short-row' + (hl === n.id ? " hl" : "") + '" data-short-nation="' + n.id + '" title="' + esc(this.t("p4HighlightTip")) + '"><td>' + this._natChip(n.id) + "</td>" +
        '<td class="num">' + this.ui.fmtDec(n.exports_value, 1) + '</td><td class="num">' + this.ui.fmtDec(n.imports_value, 1) + '</td>' +
        '<td class="num ' + (bal < 0 ? "neg" : "pos") + '">' + (bal > 0 ? "+" : "") + this.ui.fmtDec(bal, 1) + "</td>" +
        '<td class="p4-shortages">' + sh + "</td></tr>";
    }).join("");

    const fid = this._fiscalNationId(nations);
    const fn = nations.find((n) => n.id === fid) || nations[0];
    const f = fn?.fiscal || {};
    const items = [
      ["tax_income", "p4TaxIncome", 1], ["tariff_income", "p4TariffIncome", 1], ["army_upkeep", "p4ArmyUpkeep", -1],
      ["admin_upkeep", "p4AdminUpkeep", -1], ["infra_upkeep", "p4InfraUpkeep", -1], ["debt_interest", "p4DebtInterest", -1], ["net_balance", "p4NetBalance", 0],
    ];
    const maxAbs = Math.max(1, ...items.map(([k]) => Math.abs(Number(f[k]) || 0)));
    const fiscalHtml = fn ? '<div class="p4-fiscal" id="p4Fiscal" data-fiscal-nation="' + fn.id + '">' +
      '<div class="p4-row"><span class="p4-label">' + esc(this.t("p4FiscalNation")) + '</span><select id="p4FiscalNationSel" class="p4-select">' + this._nationOptionsHtml(fn.id, false) + "</select></div>" +
      items.map(([k, lk, sign]) => {
        const val = Number(f[k]) || 0;
        const cls = k === "net_balance" ? (val < 0 ? "net neg" : "net pos") : sign > 0 ? "income" : "expense";
        return '<div class="p4-fis-row ' + cls + '" data-fiscal-key="' + k + '"><span class="p4-fis-label">' + (sign < 0 ? "− " : sign > 0 ? "+ " : "= ") + esc(this.t(lk)) + '</span>' +
          '<span class="p4-fis-bar"><i style="width:' + (Math.abs(val) / maxAbs * 100).toFixed(1) + '%"></i></span>' +
          '<strong class="p4-fis-val">' + this.ui.fmtDec(val, 1) + "</strong></div>";
      }).join("") + "</div>" : "";

    return '<div class="p4-trade-inspector" id="p4TradeInspector">' +
      '<div class="sec-head" id="p4TradeHead">' + esc(this.t("p4TradeTitle")) + ' <span class="p4-badge">' + flows.length + "</span>" +
        (hl !== null ? ' <button type="button" class="p4-btn p4-clear-hl" id="p4ClearHighlightBtn" title="' + esc(this.t("p4HighlightClear")) + '">&#10005; #' + (hl + 1) + "</button>" : "") + "</div>" +
      (flows.length ? '<div class="p4-table-wrap"><table class="data-table p4-flow-table"><thead><tr><th>' + esc(this.t("p4From")) + "</th><th>" + esc(this.t("p4To")) + "</th><th>" + esc(this.t("p4Good")) + "</th><th>" + esc(this.t("p4Volume")) + "</th><th>" + esc(this.t("p4ValueCol")) + "</th><th>" + esc(this.t("p4Tariff")) + "</th><th></th></tr></thead><tbody>" + rows + "</tbody></table></div>"
        : '<div class="p4-empty">' + esc(this.t("p4NoFlows")) + "</div>") +
      '<div class="sec-head">' + esc(this.t("p4ShortagesTitle")) + '</div><div class="p4-table-wrap"><table class="data-table p4-short-table"><thead><tr><th>' + esc(this.t("nationCol")) + "</th><th>" + esc(this.t("p4Exports")) + "</th><th>" + esc(this.t("p4Imports")) + "</th><th>" + esc(this.t("p4Balance")) + "</th><th>" + esc(this.t("p4Shortages")) + "</th></tr></thead><tbody>" + shortRows + "</tbody></table></div>" +
      '<div class="sec-head">' + esc(this.t("p4FiscalTitle")) + "</div>" + fiscalHtml +
      "</div>";
  }

  _fiscalNationId(nations) {
    if (Number.isInteger(this.fiscalNation) && nations.some((n) => n.id === this.fiscalNation)) return this.fiscalNation;
    if (this.highlightNation !== null && nations.some((n) => n.id === this.highlightNation)) return this.highlightNation;
    if (Number.isInteger(this.ui.selectedNation) && nations.some((n) => n.id === this.ui.selectedNation)) return this.ui.selectedNation;
    return nations.length ? nations[0].id : 0;
  }

  nationsInspectorHtml() {
    // Kompakte Fiskal-/Engpass-Sicht im Nationen-Tab (gleiche Daten)
    return this.tradeInspectorHtml().replace('id="p4TradeInspector"', 'id="p4TradeInspectorNations"').replace('id="p4Fiscal"', 'id="p4FiscalNations"').replace('id="p4FiscalNationSel"', 'id="p4FiscalNationSelNations"').replace('id="p4ClearHighlightBtn"', 'id="p4ClearHighlightBtnNations"').replace('id="p4TradeHead"', 'id="p4TradeHeadNations"');
  }

  bindTradeInspector(host) {
    if (!host) return;
    host.querySelectorAll(".p4-flow-row").forEach((tr) => tr.addEventListener("click", () => {
      const a = Number(tr.dataset.flowFrom), b = Number(tr.dataset.flowTo);
      const pick = this.highlightNation === b && a !== b ? a : b;
      this.setHighlightNation(this.highlightNation === pick ? null : pick);
      this.ui.renderEconomyTab();
      this.ui.renderNationsTab();
    }));
    host.querySelectorAll(".p4-short-row").forEach((tr) => tr.addEventListener("click", () => {
      const n = Number(tr.dataset.shortNation);
      this.fiscalNation = n;
      this.setHighlightNation(this.highlightNation === n ? null : n);
      this.ui.renderEconomyTab();
      this.ui.renderNationsTab();
    }));
    host.querySelectorAll(".p4-clear-hl").forEach((b) => b.addEventListener("click", () => {
      this.setHighlightNation(null);
      this.ui.renderEconomyTab();
      this.ui.renderNationsTab();
    }));
    host.querySelectorAll('[id^="p4FiscalNationSel"]').forEach((sel) => sel.addEventListener("change", (e) => {
      this.fiscalNation = Number(e.target.value);
      this.ui.renderEconomyTab();
      this.ui.renderNationsTab();
    }));
  }

  _syncTradeRows() {
    document.querySelectorAll(".p4-flow-row").forEach((tr) => {
      const a = Number(tr.dataset.flowFrom), b = Number(tr.dataset.flowTo);
      tr.classList.toggle("hl", this.highlightNation !== null && (a === this.highlightNation || b === this.highlightNation));
    });
  }

  // ------------------------------------------------------------------ Sync / Sprache
  _syncToolsControls() {
    const chk = document.getElementById("p4FlowsChk");
    if (chk) chk.checked = this.flowsVisible;
    document.querySelectorAll("#p4MoodSeg [data-mood]").forEach((b) => b.classList.toggle("active", b.dataset.mood === this.mood));
    const sel = document.getElementById("p4HighlightSel");
    if (sel) {
      const nations = this.sim.snapshot?.nations || [];
      const sig = this.ui.lang + "|" + nations.length;
      if (sel.dataset.sig !== sig) {
        sel.innerHTML = '<option value="">' + esc(this.t("p4HighlightAll")) + "</option>" + this._nationOptionsHtml(null, false);
        sel.dataset.sig = sig;
      }
      sel.value = this.highlightNation === null ? "" : String(this.highlightNation);
      sel.title = this.t("p4HighlightTip");
    }
    document.getElementById("p4ToolsDock")?.classList.toggle("collapsed", this.toolsCollapsed);
  }

  renderStaticText() {
    document.querySelectorAll("[data-p4-i18n]").forEach((el) => { el.textContent = this.t(el.dataset.p4I18n); });
    const flowsLbl = document.querySelector("#p4FlowsChk")?.closest("label");
    flowsLbl?.setAttribute("title", this.t("p4FlowsTip"));
    const cv = document.getElementById("p4MinimapCanvas");
    cv?.setAttribute("title", this.t("p4MinimapTip"));
    cv?.setAttribute("aria-label", this.t("p4Minimap"));
    document.getElementById("p4MinimapToggle")?.setAttribute("title", this.t("p4MinimapCollapse"));
    document.getElementById("p4BookmarkSaveBtn")?.setAttribute("title", this.t("p4BookmarkSave"));
    const sel = document.getElementById("p4HighlightSel");
    if (sel) sel.dataset.sig = "";
    const moodSel = document.getElementById("p6ExportMoodSel");
    if (moodSel) moodSel.dataset.sig = "";
    this._syncExportMoodOptions();
    this.renderExportStatus();
    this.syncConvoys();
    this._syncToolsControls();
    this._syncMinimapControls();
    this.renderBookmarks();
    this.renderEditor();
  }

  /** Nach jedem Simulationsschritt / Laden / Weltwechsel. */
  update() {
    if (!this._mounted) return;
    this.syncTradeFlows();
    this.syncPhase5Overlays();
    this.syncConvoys();
    this._syncToolsControls();
    this.renderEditor();
    this.renderMinimap();
  }

  onWorldReloaded() {
    this.editLog = [];
    this.eventLog = [];
    this.highlightNation = null;
    this.fiscalNation = null;
    this.editor.paint = false;
    this.viewport.setBrushMode?.({ active: false });
    this.viewport.setLightingMood?.(this.mood);
    this.viewport.setShowConvoys?.(this.convoysVisible);
    this.syncTradeFlows(true);
    this.syncConvoys();
    this.update();
  }
}
