import { t as t26 } from "./phase26_i18n.js";
import { ALL_LAYERS } from "./viewport_adapter.js";
// studio_ui.js — Schema-driven 62-parameter Studio, dockable panels, inspectors, World Generator & Save/Load
import { I18N, saveLang } from "./i18n.js";
import { saveP26State, compressP26State, prepareP26Load, restoreP26State, setP26Mode, supportsP26 } from "./phase26_adapter.js";
import { t as t27 } from "./phase27_i18n.js";
import { identityName, derivedProvinceName, derivedNationName, isGenericNationName } from "./phase29_identity.js";
import { t as t28 } from "./phase28_i18n.js";
import { saveP28State, compressP28State, prepareP28Load, restoreP28State, supportsP28, startP28NewWorld } from "./phase28_adapter.js";
import { createPhase30Configurator } from "./phase30_ui.js";
import { applyStartConfig } from "./phase30_config.js";
import { supportsP30, p30UnavailableMessage, saveP30State, compressP30State, prepareP30Load, attachP30Replay, restoreP30State } from "./phase30_adapter.js";
import { saveP27State, compressP27State, prepareP27Load, restoreP27State, supportsP27, startP27NewWorld } from "./phase27_adapter.js";
import { saveTradeState, validateTradeJournal, restoreTradeState, compressTradeState, compressEpochLedger, decodeTradeState, compressTimeseriesHistory, decodeTimeseriesHistory, decodeEpochLedger, isCompressedEpochLedger, isCompressedTimeseries, scenarioStorageMessage, showScenarioWarning, scenarioSaveError } from "./phase25_adapter.js";
import { initPhase20UI } from "./phase20_ui.js";
import { attachPhase21ToStudio } from "./phase21_ui.js";
import { attachPhase22ToStudio } from "./phase22_ui.js";
import { attachPhase23ToStudio } from "./phase23_studio.js";
import { attachPhase24ToStudio } from "./phase24_studio.js";
import { drawTimeSeries, indexAtPointer } from "./timeseries_chart.js";
import { buildTimeseriesCsv, buildTimeseriesJson, timeseriesFileName } from "./timeseries_export.js";
import { Phase4UI } from "./phase4_ui.js";
import { UiV2Lab } from "./uiv2_lab.js";
import { Phase5Timeline } from "./phase5_timeline.js";
import { Phase6Ledger } from "./phase6_ledger.js";
import { Phase6ScenarioHub } from "./phase6_scenarios.js";
import { Phase6Politics } from "./phase6_politics.js";
import { Phase7World } from "./phase7_world.js";
import { Phase8Economy } from "./phase8_economy.js";
import { Phase9Geopolitics } from "./phase9_geopolitics.js";
import { Phase10CultureEditor } from "./phase10_culture_editor.js";
import { Phase11FinanceTech } from "./phase11_finance_tech.js";
import { Phase12Demographics } from "./phase12_demographics.js";
import { Phase13Energy } from "./phase13_energy.js";
import { Phase14Crisis } from "./phase14_crisis.js";
import { Phase15Intel } from "./phase15_intel.js";
import { Phase16Health } from "./phase16_health.js";
import { Phase17Justice } from "./phase17_justice.js";
import { Phase18Science } from "./phase18_science.js";
import { PROVINCE_METRICS, LAW_CATEGORIES, DIPLOMACY_ACTIONS, DIPLOMACY_ACTION_NAMES, STRATA_KEYS, UNREST_FACTOR_KEYS, DISTRICT_TYPES, districtBuildCost } from "./sim_adapter.js";

export const STUDIO_VERSION = "31.0";
export const STUDIO_UI_VERSION = "UI-v22";

export const PRESETS = {
  classic: {
    "world.topology": "continent", "world.sea_level": 0.42, "world.nation_count": 6,
    "world.province_count": 400, "tech.starting_epoch": "antiquity", "crises.enable_crises": true
  },
  archipelago: {
    "world.topology": "archipelago", "world.sea_level": 0.54, "world.nation_count": 8,
    "trade.sea_transport_cost": 0.25, "trade.enable_sea_trade": true, "trade.ship_capacity_mult": 1.6
  },
  industrial: {
    "world.topology": "river_delta", "tech.starting_epoch": "industrial",
    "tech.research_speed": 1.5, "economy.base_productivity": 1.35, "society.urbanization_rate": 1.4
  },
  crisis: {
    "world.topology": "mountain_ridge", "crises.enable_crises": true,
    "crises.plague_probability": 0.08, "diplomacy.aggressiveness": 1.45, "fiscal.base_tax_rate": 0.24
  },
  golden: {
    "world.topology": "ring_island", "world.resource_richness": 1.5,
    "economy.base_productivity": 1.3, "diplomacy.alliance_tendency": 1.5, "crises.enable_crises": false
  }
};

const LAYOUT_KEY = "inselkronik-studio-layout";

// Chunk 66: konfigurierbare Studio-Layout-Presets
export const LAYOUT_PRESETS = {
  classic: { leftWidth: 300, rightWidth: 300, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, inspectorTab: null },
  mapEconomy: { leftWidth: 300, rightWidth: 380, leftCollapsed: true, rightCollapsed: false, bottomCollapsed: false, inspectorTab: "economy" },
  analytics: { leftWidth: 260, rightWidth: 440, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, inspectorTab: null },
  fullscreen: { leftWidth: 300, rightWidth: 300, leftCollapsed: true, rightCollapsed: true, bottomCollapsed: true, inspectorTab: null },
};
export const LAYOUT_PRESET_IDS = [...Object.keys(LAYOUT_PRESETS), "custom"];
export const GOODS_ORDER = ["food", "wood", "stone", "ore", "iron", "coal", "textiles", "tools", "ships", "luxury", "knowledge", "arms"];
const ROUTES_TABLE_LIMIT = 40;
const SAVED_SCENARIO_KEY = "inselkronik-studio-last-scenario";

export class StudioUI {
  constructor({ schema, sim, viewport, audio = null, starterScenarios = [], initialLang }) {
    this.schema = schema;
    this.sim = sim;
    this.viewport = viewport;
    if (viewport && typeof viewport.bindNameSim === "function") viewport.bindNameSim(sim);
    this.audio = audio;
    this.starterScenarios = Array.isArray(starterScenarios) ? starterScenarios : [];
    this.userAudioEnabled = false;
    this._lastCrisisTotal = 0;
    this._brushStrokeCount = 0;
    this._lastBrushInfo = null;
    this.lang = initialLang;
    this.activeGroup = schema.groups[0].id;
    this.activeInspectorTab = "province";
    this.searchQuery = "";
    this.worldDirty = false;
    this.chronicle = [];
    this.layout = this._loadLayout();
    this.onSpeedChange = null;
    this.onStep = null;
    this.selectedNation = null; // null = Welt gesamt
    this.chartHover = {};
    this.chartSpecs = {};
    this.lastScenarioJson = null;
    this.lastRestoreInfo = null; // Ergebnis des letzten Szenario-Imports (für Tests / Status)
    this.lastTimeseriesExport = null;
    this.restoreBusy = false;
    // Chunk 66: Filter der Handelsrouten (Märkte-Tab) und Chronik-Filter (Welt-Tab)
    this.routeFilter = { good: "all", mode: "all", sort: "value" };
    this.chronicleFilter = "all";
    this._knownCrises = new Set();
    this._knownEpochs = new Set();
    this._milestoneTick = null;
    this._lastWorldLogTick = null;
    // Chunk 67: aktive Nation für Gesetze/Forschung, Diplomatie-Paar
    this.activeNation = 0;
    this.dipA = 0;
    this.dipB = 1;
    this.lastLawChange = null;
    this.lastDiplomacyAction = null;
    // Chunk 69: Schnellsuche, Vergleichsansicht, Shortcuts-Uebersicht
    this.qsOpen = false;
    this.qsResults = [];
    this.qsIndex = 0;
    this.qsLastChoice = null;
    this.shortcutsOpen = false;
    this.compareOpen = false;
    this.compareMode = "nations";
    this.compare = { nations: { a: 0, b: 1 }, provinces: { a: 0, b: 1 } };
  }

  t(key) {
    return I18N[this.lang]?.[key] ?? I18N["de-CH"][key] ?? key;
  }

  _fmtNum(n, d = 0) {
    const val = Number(n);
    const safe = Number.isFinite(val) ? val : 0;
    const factor = 10 ** d;
    const rounded = Math.round(safe * factor) / factor;
    const neg = rounded < 0;
    const abs = Math.abs(rounded);
    const fixed = abs.toFixed(d);
    const [intRaw, frac] = fixed.split(".");
    const sep = this.lang === "en" ? "," : "'";
    const dec = this.lang === "en" ? "." : ",";
    const intPart = intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    return (neg ? "\u2212" : "") + intPart + (d > 0 ? dec + frac : "");
  }

  fmtInt(n) {
    return this._fmtNum(n, 0);
  }

  fmtDec(n, d = 2) {
    return this._fmtNum(n, d);
  }

  fmtParamVal(v, spec) {
    const num = Number(v);
    if (!Number.isFinite(num)) return String(v);
    if (spec?.type === "int") return this.fmtInt(num);
    const stepStr = String(spec?.step ?? "");
    const dec = stepStr.includes(".") ? stepStr.split(".")[1].length : (Number.isInteger(num) ? 0 : 2);
    return this._fmtNum(num, dec);
  }

  _loadLayout() {
    const isMob = typeof window !== "undefined" && window.innerWidth <= 760;
    const def = { leftWidth: 300, rightWidth: 300, leftCollapsed: isMob, rightCollapsed: isMob, bottomCollapsed: false, layoutPreset: "classic" };
    let lay = def;
    try {
      const raw = localStorage.getItem(LAYOUT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        lay = { ...def, ...parsed };
        // Ältere gespeicherte Layouts ohne Preset: Abweichung von «classic» gilt als benutzerdefiniert
        if (!LAYOUT_PRESET_IDS.includes(parsed.layoutPreset)) lay.layoutPreset = this._matchesPreset(lay, "classic") ? "classic" : "custom";
      }
    } catch { /* ignore */ }
    return lay;
  }

  _matchesPreset(lay, id) {
    const p = LAYOUT_PRESETS[id];
    if (!p) return false;
    if (Boolean(lay.leftCollapsed) !== p.leftCollapsed || Boolean(lay.rightCollapsed) !== p.rightCollapsed || Boolean(lay.bottomCollapsed) !== p.bottomCollapsed) return false;
    if (!p.leftCollapsed && Math.round(lay.leftWidth) !== p.leftWidth) return false;
    if (!p.rightCollapsed && Math.round(lay.rightWidth) !== p.rightWidth) return false;
    return true;
  }

  _saveLayout() {
    try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(this.layout)); } catch { /* ignore */ }
  }

  applyLayout() {
    const root = document.documentElement;
    root.style.setProperty("--left-w", this.layout.leftCollapsed ? "0px" : `${this.layout.leftWidth}px`);
    root.style.setProperty("--right-w", this.layout.rightCollapsed ? "0px" : `${this.layout.rightWidth}px`);
    document.getElementById("leftPanel").classList.toggle("collapsed", this.layout.leftCollapsed);
    document.getElementById("rightPanel").classList.toggle("collapsed", this.layout.rightCollapsed);
    document.getElementById("bottomBar").classList.toggle("collapsed", this.layout.bottomCollapsed);
    this._syncLayoutPresetSelect();
    this.viewport.resize();
  }

  _syncLayoutPresetSelect() {
    const sel = document.getElementById("layoutPresetSelect");
    if (!sel) return;
    const id = LAYOUT_PRESET_IDS.includes(this.layout.layoutPreset) ? this.layout.layoutPreset : "custom";
    sel.value = id;
    sel.dataset.preset = id;
  }

  /** Chunk 66: Layout-Preset anwenden ("custom" merkt nur den Zustand als benutzerdefiniert). */
  applyLayoutPreset(id, opts = {}) {
    if (!LAYOUT_PRESET_IDS.includes(id)) return false;
    if (id === "custom") {
      this.layout.layoutPreset = "custom";
    } else {
      const p = LAYOUT_PRESETS[id];
      this.layout = {
        ...this.layout,
        leftWidth: p.leftWidth, rightWidth: p.rightWidth,
        leftCollapsed: p.leftCollapsed, rightCollapsed: p.rightCollapsed, bottomCollapsed: p.bottomCollapsed,
        layoutPreset: id,
      };
      if (p.inspectorTab) this.selectInspectorTab(p.inspectorTab);
    }
    this._saveLayout();
    this.applyLayout();
    if (opts.log) {
      const key = { classic: "layoutClassic", mapEconomy: "layoutMapEconomy", analytics: "layoutAnalytics", fullscreen: "layoutFullscreen", custom: "layoutCustom" }[id];
      this.addLog(`${this.t("layoutLogPrefix")}: ${this.t(key)}`, { kind: "system", msgKey: "chronicleLayoutEntry", msgParams: { presetKey: key } });
    }
    return true;
  }

  /** Manuelle Änderung (Splitter ziehen / Panel umschalten) -> Preset «custom». */
  _markLayoutCustom() {
    if (this.layout.layoutPreset !== "custom") this.layout.layoutPreset = "custom";
    this._syncLayoutPresetSelect();
  }

  addLog(msg, opts = {}) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    const year = this.sim.snapshot ? this.sim.snapshot.year : 0;
    const provId = Number.isInteger(opts.provId) && opts.provId >= 0 ? opts.provId : null;
    const time = `${hh}:${mm}:${ss}`;
    const msgKey = typeof opts.msgKey === "string" ? opts.msgKey : null;
    const msgParams = opts.msgParams && typeof opts.msgParams === "object" ? opts.msgParams : null;
    this.chronicle.unshift({ time, year, msg, msgKey, msgParams, text: `[${time} · ${this.lang === "en" ? "Y" : "J"}${year}] ${msg}`, provId, kind: opts.kind === "world" ? "world" : "system", tick: this.sim.snapshot ? this.sim.snapshot.tick : 0 });
    if (this.chronicle.length > 60) this.chronicle.pop();
    this._syncAudioControls();
    this._syncGraphicsControls();
    this.renderChronicle();
    if (this.activeInspectorTab === "world") this.renderWorldTab();
  }

  /** Kamera auf eine Provinz fokussieren (gemeinsamer Pfad für Routen, Krisen, Einheiten, Chronik). */
  focusProvince(provId, opts = {}) {
    const select = opts.select ?? true;
    const p = this.viewport.focusProvince?.(Number(provId), { select, switchOverlay: opts.switchOverlay ?? null });
    if (!p) return null;
    this.lastFocus = { provId: p.id, select, source: opts.source || null };
    if (select) {
      if (opts.inspect !== false) this.selectInspectorTab("province");
      this.renderProvinceInspector();
    }
    if (opts.toast !== false) this.showToast(`${this.t("focusToast")} #${p.id}`);
    return p;
  }

  _chronicleJumpHtml(provId) {
    if (provId === null || provId === undefined) return "";
    return ` <button class="chron-jump" data-focus-prov="${provId}" data-focus-select="1" title="${this.t("chronicleJumpTip")}">[#${provId}]</button>`;
  }

  _esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  init() {
    this._bindSplitters();
    this._bindTopBar();
    this._bindAudioControls();
    this._bindViewportControls();
    this._bindGraphicsControls();
    this._bindInspectorTabs();
    this._bindTimeseriesExport();
    this._bindWorldGenModal();
    this._bindLayoutPresets();
    this._bindFocusClicks();
    this._bindPowerUx();
    // Chunk 79: Phase-4-Panels
    this.phase4 = new Phase4UI(this);
    this.phase4.mount();
    this.uiv2 = new UiV2Lab(this);
    this.uiv3 = this.uiv2;
    this.uiv2.mount();
    this.phase5 = new Phase5Timeline(this);
    this.phase5.mount();
    this.phase6 = new Phase6Ledger(this);
    this.phase6.mount();
    this.phase6Scenarios = new Phase6ScenarioHub(this);
    this.phase6Scenarios.mount();
    this.phase6Politics = new Phase6Politics(this);
    this.phase7World = new Phase7World(this);
    this.phase8Economy = new Phase8Economy(this);
    this.phase9Geopolitics = new Phase9Geopolitics(this);
    this.phase10CultureEditor = new Phase10CultureEditor(this);
    this.phase10CultureEditor.mountTab();
    this.phase11FinanceTech = new Phase11FinanceTech(this);
    this.phase11FinanceTech.mountTab();
    // Chunk 115: Phase-12-Cockpit «Gesellschaft»
    this.phase12Demographics = new Phase12Demographics(this);
    this.phase12Demographics.mountTab();
    // Chunk 119: Phase-13-Cockpit «Energie»
    this.phase13Energy = new Phase13Energy(this);
    this.phase13Energy.mountTab();
    this.phase14Crisis = new Phase14Crisis(this);
    this.phase14Crisis.mountTab();
    // Chunk 125: Phase-15-Cockpit «Medien & Sicherheit»
    this.phase15Intel = new Phase15Intel(this);
    this.phase15Intel.mountTab();
    this.phase16Health = new Phase16Health(this);
    this.phase16Health.mountTab();
    this.phase17Justice = new Phase17Justice(this);
    this.phase17Justice.mountTab();
    this.phase18Science = new Phase18Science(this);
    this.phase18Science.mountTab();
    // Phase 20 (v20.0 / UI-v16): kompakter Overlay-Waehler & Kartenebenen
    const p20Stage = document.querySelector(".viewport-wrap");
    const p20Bar = document.querySelector(".layer-bar");
    const p20Bottom = document.querySelector(".vp-overlay.bottom-left");
    if (p20Stage && p20Bar && p20Bottom) {
      this.phase20 = initPhase20UI({
        layerBar: p20Bar,
        vpStage: p20Stage,
        bottomLeft: p20Bottom,
        viewport: this.viewport,
        getLang: () => this.lang,
        initialOverlay: this.viewport.overlay,
        getOverlayLabel: (id) => {
          const btn = Array.from(p20Bar.querySelectorAll("button[data-overlay]")).find((b) => b.dataset.overlay === id);
          return btn?.dataset.i18n ? this.t(btn.dataset.i18n) : null;
        },
      });
      this.viewport.onPhase20OverlayChange = (id) => this.phase20?.syncActiveOverlay(id);
    }
    this.applyLayout();
    this.renderStaticText();
    this.renderParamGroups();
    this.renderParamList();
    this.addLog(this.t("chronicleStart"), { msgKey: "chronicleStart" });
    this.updateLiveViews();
    attachPhase21ToStudio(this, this.viewport);
    attachPhase22ToStudio(this, this.viewport);
    attachPhase23ToStudio(this, this.viewport);
    attachPhase24ToStudio(this, this.sim, this.viewport);
  }

  _bindSplitters() {
    const bindDrag = (handleId, side) => {
      const handle = document.getElementById(handleId);
      handle.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        const startX = e.clientX;
        const startW = side === "left" ? this.layout.leftWidth : this.layout.rightWidth;
        let moved = false;
        const onMove = (ev) => {
          const dx = ev.clientX - startX;
          const next = side === "left" ? startW + dx : startW - dx;
          const clamped = Math.max(250, Math.min(520, next));
          if (side === "left") { this.layout.leftWidth = clamped; this.layout.leftCollapsed = false; }
          else { this.layout.rightWidth = clamped; this.layout.rightCollapsed = false; }
          if (Math.abs(clamped - startW) > 0.5 || Math.abs(dx) > 2) { moved = true; this._markLayoutCustom(); }
          this.applyLayout();
        };
        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          if (moved) this.layout.layoutPreset = "custom";
          this._saveLayout();
          this._syncLayoutPresetSelect();
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
    };
    bindDrag("splitLeft", "left");
    bindDrag("splitRight", "right");

    document.getElementById("toggleLeftBtn").addEventListener("click", () => {
      this.layout.leftCollapsed = !this.layout.leftCollapsed;
      this._markLayoutCustom();
      this._saveLayout();
      this.applyLayout();
    });
    document.getElementById("toggleRightBtn").addEventListener("click", () => {
      this.layout.rightCollapsed = !this.layout.rightCollapsed;
      this._markLayoutCustom();
      this._saveLayout();
      this.applyLayout();
    });
    document.getElementById("toggleBottomBtn").addEventListener("click", () => {
      this.layout.bottomCollapsed = !this.layout.bottomCollapsed;
      this._markLayoutCustom();
      this._saveLayout();
      this.applyLayout();
    });
  }

  _bindTopBar() {
    document.getElementById("langToggle").addEventListener("click", () => {
      this.lang = this.lang === "de-CH" ? "en" : "de-CH";
      saveLang(this.lang);
      this.viewport.setLanguage?.(this.lang);
      this.renderStaticText();
      this.renderParamGroups();
      this.renderParamList();
      this.updateLiveViews();
      this._syncPhase19Controls();
    });

    document.getElementById("presetSelect").addEventListener("change", (e) => {
      const key = e.target.value;
      if (!PRESETS[key]) return;
      for (const p of this.schema.parameters) this.sim.setParam(p.key, p.default);
      this.sim.applyParams(PRESETS[key], true);
      this.reloadWorldView();
      const optKey = e.target.options[e.target.selectedIndex]?.dataset?.i18n || null;
      this.addLog(`${this.t("presetsLabel")}: ${e.target.options[e.target.selectedIndex].text}`, { msgKey: "chroniclePresetEntry", msgParams: { labelKey: optKey, label: e.target.options[e.target.selectedIndex].text } });
    });

    document.getElementById("resetParamsBtn").addEventListener("click", () => {
      for (const p of this.schema.parameters) this.sim.setParam(p.key, p.default);
      this.sim.rebuildWorld();
      document.getElementById("presetSelect").value = "classic";
      this.reloadWorldView();
      this.addLog(this.t("resetParamsBtn"), { msgKey: "resetParamsBtn" });
    });

    document.getElementById("resetLayoutBtn").addEventListener("click", () => {
      this.applyLayoutPreset("classic");
    });

    document.getElementById("paramSearch").addEventListener("input", (e) => {
      this.searchQuery = e.target.value.trim().toLowerCase();
      this.renderParamList();
    });

    document.getElementById("rebuildWorldBtn").addEventListener("click", () => {
      this.sim.rebuildWorld();
      this.reloadWorldView();
      this.addLog(`${this.t("rebuiltToast")} (Seed ${this.sim.params["world.seed"]})`, { msgKey: "chronicleRebuildEntry", msgParams: { seed: this.sim.params["world.seed"] } });
      this.showToast(this.t("rebuiltToast"));
    });

    // Save Scenario JSON
    document.getElementById("saveScenarioBtn").addEventListener("click", async () => {
      let payload, storageFailed = false, storageError = null;
      try {
        const pending = this.exportScenarioCompressed();
        pending.catch(() => {});
        const previous = this._scenarioSaveQueue || Promise.resolve();
        const current = previous.catch(() => {}).then(async () => {
          const value = await pending;
          try { localStorage.setItem(SAVED_SCENARIO_KEY, JSON.stringify(value)); }
          catch (e) { return { value, storageFailed: true, storageError: e }; }
          return { value, storageFailed: false, storageError: null };
        });
        this._scenarioSaveQueue = current;
        ({ value: payload, storageFailed, storageError } = await current);
      } catch {
        showScenarioWarning(this, scenarioSaveError(this));
        return;
      }
      let downloaded = false;
      try {
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = payload.meta.name + ".json";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        downloaded = true;
      } catch {
        if (!storageFailed) {
          showScenarioWarning(this, this.lang === "en"
            ? "The scenario was saved in browser storage, but the JSON file could not be downloaded."
            : "Das Szenario wurde im Browserspeicher gespeichert, aber die JSON-Datei konnte nicht heruntergeladen werden.");
          return;
        }
      }
      if (storageFailed) {
        showScenarioWarning(this, scenarioStorageMessage(this.lang, storageError, downloaded));
      } else {
        document.getElementById("scenarioStorageWarning")?.remove();
        this.showToast(this.t("savedToast"));
      }
      this.addLog(this.t("saveLogPrefix") + ": " + payload.meta.name + ".json", { msgKey: "chronicleSaveEntry", msgParams: { fileName: payload.meta.name + ".json" } });
    });

    // Load Scenario JSON
    const fileInput = document.getElementById("scenarioFileInput");
    document.getElementById("loadScenarioBtn").addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        await this.importScenario(JSON.parse(text), file.name);
      } catch {
        this.showToast(this.t("loadErrToast"));
      }
      fileInput.value = "";
    });

    // Speed buttons
    document.querySelectorAll("[data-speed]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sp = Number(btn.dataset.speed);
        this.setActiveSpeedButton(sp);
        this.onSpeedChange?.(sp);
      });
    });
    document.getElementById("stepTickBtn").addEventListener("click", () => { this.audio?.playSfx("click"); this.onStep?.(1); });
    document.getElementById("stepYearBtn").addEventListener("click", () => { this.audio?.playSfx("click");
      const tpy = Number(this.sim.params["simulation.ticks_per_year"]) || 4;
      this.onStep?.(tpy);
    });
  }

  setActiveSpeedButton(sp) {
    document.querySelectorAll("[data-speed]").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.speed) === sp);
    });
  }


  // ------------------------------------------------ Chunk 74: Klangwerk Phase-3 Audio
  _bindAudioControls() {
    const btn = document.getElementById("audioToggleBtn");
    const vol = document.getElementById("audioVolSlider");
    if (btn && this.audio) {
      btn.addEventListener("click", () => {
        const muted = this.audio.toggle();
        this.userAudioEnabled = !muted;
        this._syncAudioControls();
        if (!muted) {
          this.syncAudioFromSim();
          this.audio.playSfx("click");
        }
      });
    }
    if (vol && this.audio) {
      vol.addEventListener("input", (e) => {
        this.audio.setVolume(Number(e.target.value));
      });
    }
    this._syncAudioControls();
  }

  _syncAudioControls() {
    const btn = document.getElementById("audioToggleBtn");
    const vol = document.getElementById("audioVolSlider");
    const muted = this.audio ? this.audio.isMuted() : true;
    if (btn) {
      btn.textContent = muted ? "🔇" : "🔊";
      btn.classList.toggle("unmuted", !muted);
      btn.setAttribute("aria-pressed", String(!muted));
      btn.title = this.t(muted ? "audioMuteTip" : "audioUnmuteTip");
    }
    if (vol) {
      vol.setAttribute("aria-label", this.t("audioVolLabel"));
      vol.title = this.t("audioVolLabel");
    }
  }

  syncAudioFromSim() {
    if (!this.audio) return;
    const s = this.sim.snapshot;
    const m = this.sim.metrics || {};
    if (!s) return;
    const nats = Array.isArray(m.nations_summary) ? m.nations_summary : [];
    const avgTech = nats.length
      ? nats.reduce((a, n) => a + (Number(n.tech_count ?? n.techs ?? n.epoch) || 0), 0) / nats.length
      : 0;
    const sea = this.viewport.getSeason?.() || { season: "spring" };
    const zoom = this.viewport.getCameraZoom?.() ?? 2.35;
    const warCount = Number(m.wars_active) || 0;
    const tradeVolume = s.worldGdp > 0 ? Math.min(1, (Number(s.tradeVol) || 0) / (s.worldGdp * 0.4)) : 0;
    const unrest = Number(s.avgUnrest) || 0;
    const activeCrises = (s.provinces || []).filter((p) => p.hasFamine || p.hasPlague).length;
    const c = m.crises || {};
    const crisisTotal = (Number(c.famine?.total_outbreaks) || 0) + (Number(c.plague?.total_outbreaks) || 0) +
      (Number(c.rebellions?.total) || 0) + (Number(c.naval_battles?.total) || 0) + (Number(c.amphibious_landings?.total) || 0);
    if (this._lastCrisisTotal > 0 && crisisTotal > this._lastCrisisTotal) {
      this.audio.playSfx("crisisAlert");
    }
    this._lastCrisisTotal = crisisTotal;
    const activeFamines = (s.provinces || []).filter((p) => p.hasFamine).length;
    if (this._lastFamine === 0 && activeFamines > 0) {
      this.audio.playSfx("famineAlert");
    }
    this._lastFamine = activeFamines;
    const p5SupplyNats = nats.filter((n) => Number.isFinite(Number(n.supply_health)));
    const supplyStress = p5SupplyNats.length
      ? Math.max(0, Math.min(1, 1 - p5SupplyNats.reduce((a, n) => a + Number(n.supply_health), 0) / p5SupplyNats.length))
      : 0;
    const p5Flows = Array.isArray(m.migration_flows) ? m.migration_flows : [];
    const p5Migrants = p5Flows.reduce((a, f) => a + (Number(f.migrants) || 0), 0);
    const p5WorldPop = Number(s.worldPop) || 0;
    const migrationVolume = p5WorldPop > 0
      ? Math.min(1, p5Migrants / (p5WorldPop * 0.02))
      : Math.min(1, p5Flows.length / 8);
    this.audio.updateFromSim({
      zoom,
      season: sea.season || "spring",
      avgTech,
      warCount,
      tradeVolume,
      unrest,
      crisisCount: activeCrises,
      blockadeCount: Array.isArray(m.blockades) ? m.blockades.length : 0,
      frontlineCount: Array.isArray(m.frontlines) ? m.frontlines.length : 0,
      supplyStress,
      migrationVolume,
    });
  }

  _bindViewportControls() {
    document.querySelectorAll("[data-overlay]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.overlay;
        this.viewport.setOverlay(id);
        this._syncViewportButtons();
        if (this.activeInspectorTab === "justice") this.renderJusticeTab();
        if (this.activeInspectorTab === "science") this.renderScienceTab();
      });
    });
    document.querySelectorAll("[data-epoch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.viewport.setEpoch(btn.dataset.epoch);
        this._syncViewportButtons();
        this._syncPhase19Controls();
        this.renderProvinceInspector();
      });
    });
    document.querySelectorAll("[data-cam]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.viewport.setCameraPreset(btn.dataset.cam);
      });
    });
    // Phase 19 (UI-v15): LOD-Umschalter & Siedlungs-Ausbaustufen-Legende
    document.querySelectorAll("#lodModeBar [data-lod-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.viewport.setSettlementLodMode?.(btn.dataset.lodMode);
        this._syncPhase19Controls();
      });
    });
    const legToggle = document.getElementById("settlementLegendToggle");
    const legPanel = document.getElementById("settlementLegendPanel");
    const legClose = document.getElementById("settlementLegendClose");
    if (legToggle && legPanel) {
      legToggle.addEventListener("click", () => {
        const nextOpen = legPanel.hidden;
        legPanel.hidden = !nextOpen;
        legToggle.setAttribute("aria-expanded", nextOpen ? "true" : "false");
        legToggle.classList.toggle("active", nextOpen);
        if (nextOpen) this._updateSettlementLegend();
      });
    }
    if (legClose && legPanel && legToggle) {
      legClose.addEventListener("click", () => {
        legPanel.hidden = true;
        legToggle.setAttribute("aria-expanded", "false");
        legToggle.classList.remove("active");
      });
    }
    this.viewport.onLodChange?.(() => this._updateSettlementLegend());
    this._syncPhase19Controls();
  }

  _syncPhase19Controls() {
    const mode = this.viewport.getSettlementLodMode ? this.viewport.getSettlementLodMode() : "auto";
    document.querySelectorAll("#lodModeBar [data-lod-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.lodMode === mode);
    });
    this._updateSettlementLegend();
  }

  _updateSettlementLegend() {
    const summary = this.viewport.getSettlementVisualSummary ? this.viewport.getSettlementVisualSummary() : null;
    if (!summary) return;
    const byTier = Array.isArray(summary.byTier) ? summary.byTier : [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const el = document.getElementById("p19CountTier" + i);
      if (el) el.textContent = this.fmtInt(byTier[i] || 0);
    }
    const bandEl = document.getElementById("p19LegendBandBadge");
    if (bandEl) {
      const bKey = summary.lodBand === "closeup" ? "p19BandCloseup" : summary.lodBand === "regional" ? "p19BandRegional" : "p19BandOverview";
      bandEl.textContent = this.t(bKey);
      bandEl.dataset.band = summary.lodBand || "overview";
    }
    const modeEl = document.getElementById("p19LegendModeVal");
    if (modeEl) {
      const mKey = summary.mode === "overview" ? "p19LodOverview" : summary.mode === "detailed" ? "p19LodDetailed" : "p19LodAuto";
      modeEl.textContent = this.t(mKey);
    }
    const instEl = document.getElementById("p19LegendInstVal");
    if (instEl) instEl.textContent = this.fmtInt(summary.activeInstances || 0);
  }

  _p19SettlementCardHtml(pid) {
    const info = this.viewport.getSettlementInfoForProvince ? this.viewport.getSettlementInfoForProvince(pid) : null;
    if (!info) return "";
    const tierKeys = ["p19Tier0", "p19Tier1", "p19Tier2", "p19Tier3"];
    const epochKeys = ["epoch_antiquity", "epoch_medieval", "epoch_industrial", "epoch_modern"];
    const tierName = this.t(tierKeys[info.tier] || "p19Tier0");
    const epochName = this.t(epochKeys[info.epochIdx] || "epoch_antiquity");
    const pct = Math.round((info.progress || 0) * 100);
    let progLine = "";
    if (info.isMaxTier) {
      progLine = `<div class="p19-insp-prog-txt max">${this.t("p19InspMaxReached")}</div>`;
    } else {
      const nextName = this.t(tierKeys[info.nextTier] || "p19Tier3");
      const lbl = this.t("p19InspNextProgress").replace("{next}", nextName);
      progLine = `
        <div class="bar-label"><span>${lbl}</span><span>${pct} % · ${this.fmtInt(info.pop)} / ${this.fmtInt(info.nextThreshold)}</span></div>
        <div class="bar-track"><div class="bar-fill p19-tier-fill t${info.tier}" style="width:${pct}%"></div></div>
      `;
    }
    return `
      <div class="p19-insp-card" data-p19-settlement-card data-tier="${info.tier}">
        <div class="p19-insp-head">
          <span class="p19-insp-heading">${this.t("p19InspHeading")}</span>
          <span class="p19-insp-epoch">${this.t("p19InspEpoch")}: <strong>${epochName}</strong></span>
        </div>
        <div class="p19-insp-tier-row">
          <span class="p19-sym t${info.tier}" aria-hidden="true">${info.tierSymbol}</span>
          <strong class="p19-insp-tier-name">${tierName}</strong>
          ${info.capital ? `<span class="tag ok">${this.t("p19InspCapital")}</span>` : ""}
        </div>
        <div class="p19-insp-prog">${progLine}</div>
      </div>
    `;
  }

  _syncViewportButtons() {
    document.querySelectorAll("[data-overlay]").forEach((b) => b.classList.toggle("active", b.dataset.overlay === this.viewport.overlay));
    document.querySelectorAll("[data-epoch]").forEach((b) => b.classList.toggle("active", b.dataset.epoch === this.viewport.epoch));
    this.phase20?.syncActiveOverlay(this.viewport.overlay);
    this._syncPhase19Controls();
  }

  // ------------------------------------------------------------------ Chunk 68: Grafik- & Atmosphaeren-Steuerung (Kartenwerk Phase 2)
  _bindGraphicsControls() {
    this.gfx = { sunPreset: "epoch", collapsed: false };
    // Standard: eingeklappt (nur Kopfzeile mit aktueller Jahreszeit), damit die Karten-Klickzone frei bleibt
    try { this.gfx.collapsed = localStorage.getItem("iks3-gfx-collapsed") !== "0"; } catch { /* ignore */ }
    const vp = this.viewport;
    document.getElementById("gfxToggleBtn")?.addEventListener("click", () => {
      this.gfx.collapsed = !this.gfx.collapsed;
      try { localStorage.setItem("iks3-gfx-collapsed", this.gfx.collapsed ? "1" : "0"); } catch { /* ignore */ }
      if (!this.gfx.collapsed && window.innerWidth <= 760 && this.phase4 && !this.phase4.toolsCollapsed) {
        this.phase4.toolsCollapsed = true;
        try { localStorage.setItem("inselkronik-studio-p4-tools", "1"); } catch { /* ignore */ }
        document.getElementById("p4ToolsDock")?.classList.add("collapsed");
        document.getElementById("p4ToolsToggle")?.setAttribute("aria-expanded", "false");
      }
      this._syncGraphicsControls();
    });
    document.querySelectorAll("#gfxQualitySeg [data-quality]").forEach((b) => b.addEventListener("click", () => {
      vp.setQualityPreset?.(b.dataset.quality);
      this._syncGraphicsControls();
    }));
    document.getElementById("gfxSeasonSelect")?.addEventListener("change", (e) => {
      vp.setSeason?.(e.target.value);
      this._syncGraphicsControls();
    });
    document.querySelectorAll("#gfxSunSeg [data-sun]").forEach((b) => b.addEventListener("click", () => {
      this.setSunPreset(b.dataset.sun);
    }));
    const onSunSlider = () => {
      const az = Number(document.getElementById("gfxSunAz").value);
      const el = Number(document.getElementById("gfxSunEl").value);
      this.gfx.sunPreset = "custom";
      vp.setSunAngle?.(az, el);
      this._syncGraphicsControls();
    };
    document.getElementById("gfxSunAz")?.addEventListener("input", onSunSlider);
    document.getElementById("gfxSunEl")?.addEventListener("input", onSunSlider);
    document.getElementById("gfxNationChk")?.addEventListener("change", (e) => {
      vp.setNationHighlight?.(e.target.checked);
      this._syncGraphicsControls();
    });
    document.getElementById("gfxCrisisChk")?.addEventListener("change", (e) => {
      vp.setCrisisVisible?.(e.target.checked);
      this._syncGraphicsControls();
    });
    document.querySelectorAll("#gfxTradeSeg [data-trade-pulses]").forEach((b) => b.addEventListener("click", () => {
      vp.setTradePulses?.(b.dataset.tradePulses);
      this._syncGraphicsControls();
    }));
    // Phase-3 Kartenwerk Controls
    document.getElementById("gfxSnowAutoBtn")?.addEventListener("click", () => {
      vp.setSnowline?.(null);
      this.audio?.playSfx("click");
      this._syncGraphicsControls();
    });
    document.getElementById("gfxSnowSlider")?.addEventListener("input", (e) => {
      vp.setSnowline?.(Number(e.target.value));
      this._syncGraphicsControls();
    });
    document.getElementById("gfxCloudsChk")?.addEventListener("change", (e) => {
      vp.setClouds?.(e.target.checked);
      this._syncGraphicsControls();
    });
    document.getElementById("gfxMonumentsChk")?.addEventListener("change", (e) => {
      vp.setMonuments?.(e.target.checked);
      this._syncGraphicsControls();
    });
    // Chunk 97: Praesentations-Orbit (Kartenwerk Phase 7 setAutoOrbit)
    document.getElementById("gfxAutoOrbitChk")?.addEventListener("change", (e) => {
      vp.setAutoOrbit?.(e.target.checked);
      this.audio?.playSfx("click");
      this._syncGraphicsControls();
    });
    document.getElementById("gfxBattlesChk")?.addEventListener("change", (e) => {
      vp.setBattlesVisible?.(e.target.checked);
      this._syncGraphicsControls();
    });
    document.getElementById("gfxMaritimeChk")?.addEventListener("change", (e) => {
      vp.setMaritimeVisible?.(e.target.checked);
      this._syncGraphicsControls();
      this.renderFinanceTab();
    });
    // Chunk 122: 3D-Layer «Krise» (Katastrophenherde, Zivilschutz, Hilfseinsätze)
    document.getElementById("gfxCrisisLayerChk")?.addEventListener("change", (e) => {
      vp.setCrisisLayerVisible?.(e.target.checked);
      this._syncGraphicsControls();
      this.renderCrisisTab();
    });
    // Chunk 125: 3D-Layer «intel» (Relais, Cyber-Schilde, Signalbögen)
    document.getElementById("gfxIntelLayerChk")?.addEventListener("change", (e) => {
      vp.setIntelLayerVisible?.(e.target.checked);
      this._syncGraphicsControls();
      this.renderIntelTab();
    });
    // Chunk 128: 3D-Layer «health» (Kliniken, Labore, Ausbrüche & Kampagnen)
    document.getElementById("gfxHealthChk")?.addEventListener("change", (e) => {
      vp.setHealthLayerVisible?.(e.target.checked);
      this._syncGraphicsControls();
      this.renderHealthTab();
    });
    document.getElementById("gfxJusticeChk")?.addEventListener("change", (e) => {
      vp.setJusticeLayerVisible?.(e.target.checked);
      this._syncGraphicsControls();
      this.renderJusticeTab();
    });
    document.getElementById("gfxScienceChk")?.addEventListener("change", (e) => {
      vp.setScienceLayerVisible?.(e.target.checked);
      this._syncGraphicsControls();
      this.renderScienceTab();
    });
    // Chunk 115: 3D-Layer «Demografie» (Staedte & Migration)
    document.getElementById("gfxDemographicsChk")?.addEventListener("change", (e) => {
      vp.setDemographicsVisible?.(e.target.checked);
      this._syncGraphicsControls();
      this.renderSocietyTab();
    });
    document.getElementById("gfxBrushChk")?.addEventListener("change", (e) => {
      const cur = vp.getBrushMode?.() || {};
      vp.setBrushMode?.({ active: e.target.checked, tool: cur.tool || "raise", radius: cur.radius || 6, applyEdits: true });
      this.audio?.playSfx("click");
      this._syncGraphicsControls();
    });
    document.querySelectorAll("#gfxBrushToolSeg [data-brush-tool]").forEach((b) => b.addEventListener("click", () => {
      const cur = vp.getBrushMode?.() || {};
      vp.setBrushMode?.({ active: !!cur.active, tool: b.dataset.brushTool, radius: cur.radius || 6, applyEdits: true });
      this.audio?.playSfx("click");
      this._syncGraphicsControls();
    }));
    document.getElementById("gfxBrushRadius")?.addEventListener("input", (e) => {
      const cur = vp.getBrushMode?.() || {};
      vp.setBrushMode?.({ active: !!cur.active, tool: cur.tool || "raise", radius: Number(e.target.value), applyEdits: true });
      this._syncGraphicsControls();
    });
    vp.onBrushStroke?.((stroke) => {
      if (!stroke) return;
      if (stroke.phase === "end") this._brushStrokeCount += 1;
      this._lastBrushInfo = { tool: stroke.tool || "raise", provId: stroke.provinceId, applied: Boolean(stroke.applied) };
      this._syncBrushStatus();
    });
    this._applyGraphicsUrlHooks();
    this._syncGraphicsControls();
    this._gfxTimer = setInterval(() => this._syncGraphicsControls(true), 700);
  }

  /** Sonnen-Presets: epoch (Epoche/Auto, Reset), morning, noon, evening. */
  setSunPreset(name) {
    const P = { morning: [95, 14], noon: [180, 68], evening: [262, 12] };
    if (name === "epoch" || name === "auto" || name === "reset") {
      this.gfx.sunPreset = "epoch";
      this.viewport.setSunAngle?.(null);
    } else if (P[name]) {
      this.gfx.sunPreset = name;
      this.viewport.setSunAngle?.(P[name][0], P[name][1]);
    }
    this._syncGraphicsControls();
    return this.viewport.getSunAngle?.();
  }

  /** URL-Hooks: ?quality=&season=&sun=morning|noon|evening|epoch&sunAzimuth=&sunElevation=&nationHighlight=1&crisis=0&tradePulses=&gfx=0 */
  _applyGraphicsUrlHooks() {
    let q;
    try { q = new URLSearchParams(location.search); } catch { return; }
    const vp = this.viewport;
    if (q.has("quality")) vp.setQualityPreset?.(q.get("quality"), { persist: false });
    if (q.has("season")) vp.setSeason?.(q.get("season"));
    if (q.has("sun")) this.setSunPreset(q.get("sun"));
    if (q.has("sunAzimuth") || q.has("sunElevation")) {
      const cur = vp.getSunAngle?.() || { az: 42, el: 46 };
      const az = q.has("sunAzimuth") ? Number(q.get("sunAzimuth")) : cur.az;
      const el = q.has("sunElevation") ? Number(q.get("sunElevation")) : cur.el;
      if (Number.isFinite(az) && Number.isFinite(el)) { this.gfx.sunPreset = "custom"; vp.setSunAngle?.(az, el); }
    }
    if (q.has("nationHighlight")) vp.setNationHighlight?.(q.get("nationHighlight") !== "0");
    if (q.has("crisis")) vp.setCrisisVisible?.(q.get("crisis") !== "0");
    if (q.has("tradePulses")) vp.setTradePulses?.(q.get("tradePulses"));
    if (q.has("gfx")) this.gfx.collapsed = q.get("gfx") === "0";
    if (q.has("orbit")) vp.setAutoOrbit?.(q.get("orbit") !== "0", q.has("orbitSpeed") ? Number(q.get("orbitSpeed")) : undefined);
  }

  _seasonName(id) {
    const names = this.t("seasons") || [];
    const i = ["spring", "summer", "autumn", "winter"].indexOf(id);
    return i >= 0 ? names[i] : String(id ?? "—");
  }

  _syncGraphicsControls(light = false) {
    const dock = document.getElementById("gfxDock");
    if (!dock || !this.gfx) return;
    const vp = this.viewport;
    dock.classList.toggle("collapsed", !!this.gfx.collapsed);
    document.getElementById("gfxToggleBtn")?.setAttribute("aria-expanded", this.gfx.collapsed ? "false" : "true");
    const season = vp.getSeason?.() || { mode: "auto", season: null };
    const cur = this._seasonName(season.season);
    const badge = document.getElementById("gfxSeasonBadge");
    if (badge) badge.textContent = cur;
    const curEl = document.getElementById("gfxSeasonCurrent");
    if (curEl) curEl.textContent = cur;
    dock.dataset.season = season.season || "";
    dock.dataset.seasonMode = season.mode || "auto";
    if (light && document.activeElement && dock.contains(document.activeElement) && document.activeElement.tagName === "INPUT" && document.activeElement.type === "range") return;
    const sel = document.getElementById("gfxSeasonSelect");
    if (sel && sel.value !== season.mode) sel.value = season.mode || "auto";
    const quality = vp.getQualityPreset?.() || "high";
    document.querySelectorAll("#gfxQualitySeg [data-quality]").forEach((b) => b.classList.toggle("active", b.dataset.quality === quality));
    dock.dataset.quality = quality;
    const sun = vp.getSunAngle?.() || { az: 42, el: 46, source: "epoch" };
    if (sun.source !== "manual") this.gfx.sunPreset = "epoch";
    else if (this.gfx.sunPreset === "epoch") this.gfx.sunPreset = "custom";
    document.querySelectorAll("#gfxSunSeg [data-sun]").forEach((b) => b.classList.toggle("active", b.dataset.sun === this.gfx.sunPreset));
    const az = document.getElementById("gfxSunAz"), el = document.getElementById("gfxSunEl");
    if (az && document.activeElement !== az) az.value = String(Math.round(sun.az));
    if (el && document.activeElement !== el) el.value = String(Math.round(sun.el));
    const azV = document.getElementById("gfxSunAzVal"), elV = document.getElementById("gfxSunElVal");
    if (azV) azV.textContent = Math.round(sun.az) + "°";
    if (elV) elV.textContent = Math.round(sun.el) + "°";
    dock.dataset.sunSource = sun.source || "epoch";
    const nat = document.getElementById("gfxNationChk");
    if (nat) nat.checked = !!vp.getNationHighlight?.();
    const cri = document.getElementById("gfxCrisisChk");
    if (cri) cri.checked = vp.getCrisisVisible ? vp.getCrisisVisible() !== false : true;
    const tp = vp.getTradePulses?.() || "subtle";
    document.querySelectorAll("#gfxTradeSeg [data-trade-pulses]").forEach((b) => b.classList.toggle("active", b.dataset.tradePulses === tp));

    // Phase-3 Sync: Schneegrenze, Wolken, Monumente, Schlachten, 3D-Pinsel
    const snow = vp.getSnowline?.() || { height01: 0.66, mode: "auto" };
    const snowAutoBtn = document.getElementById("gfxSnowAutoBtn");
    if (snowAutoBtn) snowAutoBtn.classList.toggle("active", snow.mode === "auto");
    const snowSlider = document.getElementById("gfxSnowSlider");
    if (snowSlider && document.activeElement !== snowSlider) snowSlider.value = Number(snow.height01).toFixed(2);
    const snowVal = document.getElementById("gfxSnowVal");
    if (snowVal) snowVal.textContent = this.fmtDec(snow.height01, 2);
    dock.dataset.snowlineMode = snow.mode || "auto";

    const cloudsChk = document.getElementById("gfxCloudsChk");
    const cloudsWrap = document.getElementById("gfxCloudsWrap");
    const cloudsHint = document.getElementById("gfxCloudsHint");
    const isLow = quality === "low";
    if (cloudsChk) {
      cloudsChk.disabled = isLow;
      cloudsChk.checked = isLow ? false : (vp.getCloudsEnabled ? vp.getCloudsEnabled() : true);
    }
    if (cloudsWrap) cloudsWrap.classList.toggle("disabled-look", isLow);
    if (cloudsHint) cloudsHint.hidden = !isLow;

    const monChk = document.getElementById("gfxMonumentsChk");
    if (monChk) monChk.checked = vp.getMonuments ? vp.getMonuments() : true;

    // Chunk 97: Praesentations-Orbit (Checkbox folgt dem Engine-Zustand "enabled")
    const orbitChk = document.getElementById("gfxAutoOrbitChk");
    if (orbitChk && vp.getAutoOrbit) {
      const orb = vp.getAutoOrbit();
      orbitChk.checked = !!orb.enabled;
      const dockEl = document.getElementById("gfxDock");
      if (dockEl) {
        dockEl.dataset.autoOrbit = orb.enabled ? "1" : "0";
        dockEl.dataset.autoOrbitActive = orb.active ? "1" : "0";
      }
    }

    const batChk = document.getElementById("gfxBattlesChk");
    const batState = vp.getBattles?.();
    if (batChk) batChk.checked = batState ? batState.visible !== false : true;

    const marChk = document.getElementById("gfxMaritimeChk");
    if (marChk) marChk.checked = vp.isMaritimeVisible ? vp.isMaritimeVisible() : true;

    const demoChk = document.getElementById("gfxDemographicsChk");
    if (demoChk) demoChk.checked = vp.isDemographicsVisible ? vp.isDemographicsVisible() : true;

    const energyChk = document.getElementById("gfxEnergyChk");
    if (energyChk) energyChk.checked = vp.isEnergyVisible ? vp.isEnergyVisible() : true;
    const crisisLayerChk = document.getElementById("gfxCrisisLayerChk");
    if (crisisLayerChk) crisisLayerChk.checked = vp.isCrisisLayerVisible ? vp.isCrisisLayerVisible() : true;
    const intelLayerChk = document.getElementById("gfxIntelLayerChk");
    if (intelLayerChk) intelLayerChk.checked = vp.isIntelLayerVisible ? vp.isIntelLayerVisible() : true;
    const healthLayerChk = document.getElementById("gfxHealthChk");
    if (healthLayerChk) healthLayerChk.checked = vp.isHealthLayerVisible ? vp.isHealthLayerVisible() : true;
    const justiceLayerChk = document.getElementById("gfxJusticeChk");
    if (justiceLayerChk) justiceLayerChk.checked = vp.isJusticeLayerVisible ? vp.isJusticeLayerVisible() : true;
    const scienceLayerChk = document.getElementById("gfxScienceChk");
    if (scienceLayerChk) scienceLayerChk.checked = vp.isScienceLayerVisible ? vp.isScienceLayerVisible() : true;

    const brush = vp.getBrushMode?.() || { active: false, tool: "raise", radius: 6, strokes: 0 };
    const brushChk = document.getElementById("gfxBrushChk");
    if (brushChk) brushChk.checked = !!brush.active;
    document.querySelectorAll("#gfxBrushToolSeg [data-brush-tool]").forEach((b) => b.classList.toggle("active", b.dataset.brushTool === (brush.tool || "raise")));
    const brRad = document.getElementById("gfxBrushRadius");
    if (brRad && document.activeElement !== brRad) brRad.value = String(Math.round(brush.radius || 6));
    const brVal = document.getElementById("gfxBrushRadiusVal");
    if (brVal) brVal.textContent = this.fmtInt(Math.round(brush.radius || 6));
    dock.dataset.brushActive = brush.active ? "1" : "0";
    this._syncBrushStatus();
  }

  _syncBrushStatus() {
    const el = document.getElementById("gfxBrushStatus");
    if (!el) return;
    const brush = this.viewport.getBrushMode?.() || { strokes: 0, tool: "raise" };
    const strokes = Math.max(this._brushStrokeCount, Number(brush.strokes) || 0);
    if (!this._lastBrushInfo && strokes === 0) {
      el.textContent = this.t("gfxBrushIdle");
      return;
    }
    const toolMap = { raise: "gfxBrushRaise", lower: "gfxBrushLower", biome: "gfxBrushBiome", owner: "gfxBrushOwner" };
    const toolLbl = this.t(toolMap[this._lastBrushInfo?.tool || brush.tool] || "gfxBrushRaise");
    const provPart = Number.isInteger(this._lastBrushInfo?.provId) && this._lastBrushInfo.provId >= 0 ? ` · #${this._lastBrushInfo.provId}` : "";
    el.textContent = `${toolLbl}${provPart} · ${this.fmtInt(strokes)} ${this.t("gfxBrushStrokes")}`;
  }

  _bindTimeseriesExport() {
    const body = document.querySelector(".inspector-body") || document.body;
    body.addEventListener("click", (e) => {
      const btn = e.target.closest?.("[data-ts-export]");
      if (!btn) return;
      this.exportTimeseries(btn.dataset.tsExportScope, btn.dataset.tsExport);
    });
  }

  _bindInspectorTabs() {
    document.querySelectorAll("[data-itab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (this.compareOpen) this.setCompareOpen(false, { rerender: false });
        this.activeInspectorTab = btn.dataset.itab;
        this.phase21?.notifyActiveTab(btn.dataset.itab);
        document.querySelectorAll("[data-itab]").forEach((b) => b.classList.toggle("active", b.dataset.itab === this.activeInspectorTab));
        document.querySelectorAll(".itab-pane").forEach((p) => p.classList.toggle("active", p.id === `pane-${this.activeInspectorTab}`));
        if (this.activeInspectorTab === "world") this.renderWorldTab();
        if (this.activeInspectorTab === "diplomacy") this.renderDiplomacyTab();
      });
    });
  }

  _bindWorldGenModal() {
    const modal = document.getElementById("worldGenModal");
    const open = () => {
      this._populateWorldGenFields();
      modal.hidden = false;
    };
    const close = () => { modal.hidden = true; this.phase30Config?.discard(); };
    document.getElementById("worldGenBtn").addEventListener("click", open);
    document.getElementById("wgCancelBtn").addEventListener("click", close);
    document.getElementById("wgCloseX").addEventListener("click", close);
    document.getElementById("wgRandomSeedBtn").addEventListener("click", () => {
      const rnd = Math.floor(1000 + Math.random() * 999000);
      document.getElementById("wgSeed").value = String(rnd);
    });
    document.getElementById("wgCreateBtn").addEventListener("click", () => {
      const config30 = this.phase30Config ? this.phase30Config.prepare() : null;
      if (config30 === false) return;
      const updates = {
        "world.seed": Number(document.getElementById("wgSeed").value) || 42001,
        "world.topology": document.getElementById("wgTopology").value,
        "world.sea_level": Number(document.getElementById("wgSeaLevel").value),
        "world.province_count": Number(document.getElementById("wgProvCount").value),
        "world.nation_count": Number(document.getElementById("wgNationCount").value),
        "world.resource_richness": Number(document.getElementById("wgRichness").value),
        "tech.starting_epoch": document.getElementById("wgEpoch").value,
      };
      const modeSelect = document.getElementById("wgP26Mode");
      const mode = modeSelect && modeSelect.value === "0" ? 0 : 1;
      const cultureSelect = document.getElementById("wgP27Mode");
      const cultureMode = cultureSelect && cultureSelect.value === "0" ? 0 : 1;
      const knowledgeSelect = document.getElementById("wgP28Mode");
      const knowledgeMode = knowledgeSelect && knowledgeSelect.value === "0" ? 0 : 1;
      const previousDisable28 = this.sim._p28Disable;
      const previousDisable = this.sim._p27Disable;
      const previousDisable30 = this.sim._p30Disable;
      try {
        if (config30) this.sim._p30Disable = true;
        if (cultureMode === 0 && supportsP27(this.sim)) this.sim._p27Disable = true;
        if (knowledgeMode === 0 && supportsP28(this.sim)) this.sim._p28Disable = true;
        if (supportsP26(this.sim) && mode === 0 && !this.sim._p26Import) {
          // Create the new world directly in the selected legacy model.
          this.sim._p26Import = {journal:[],index:0};
          try { this.sim.applyParams(updates, true); }
          finally { this.sim._p26Import = null; }
        } else {
          this.sim.applyParams(updates, true);
          if (supportsP26(this.sim)) setP26Mode(this.sim, 1);
        }
      } finally {
        this.sim._p27Disable = previousDisable;
        this.sim._p28Disable = previousDisable28;
        this.sim._p30Disable = previousDisable30;
      }
      startP27NewWorld(this.sim, cultureMode);
      startP28NewWorld(this.sim, knowledgeMode);
      if (config30) {
        try { applyStartConfig(this.sim, config30); }
        catch (error) { this.phase30Config.reportError(error); this.reloadWorldView({ epoch: updates["tech.starting_epoch"] }); return; }
        this.phase30Config.finish();
      }
      this.reloadWorldView({ epoch: updates["tech.starting_epoch"] });
      this.phase26?.refresh();
      this.phase27?.refresh();
      this.phase28?.refresh();
      close();
      this.addLog(`${this.t("rebuiltToast")}: ${updates["world.topology"]}, Seed ${updates["world.seed"]}`, { msgKey: "chronicleWorldGenEntry", msgParams: { topology: updates["world.topology"], seed: updates["world.seed"] } });
      this.showToast(this.t("rebuiltToast"));
    });
  }

  _populateWorldGenFields() {
    document.getElementById("wgSeed").value = String(this.sim.params["world.seed"]);
    const topoSel = document.getElementById("wgTopology");
    const topoSpec = this.sim.paramByKey.get("world.topology");
    topoSel.innerHTML = (topoSpec?.options || []).map((o) =>
      `<option value="${o.value}">${this.lang === "en" ? o.label_en : o.label_de}</option>`
    ).join("");
    topoSel.value = String(this.sim.params["world.topology"]);

    const epSel = document.getElementById("wgEpoch");
    const epSpec = this.sim.paramByKey.get("tech.starting_epoch");
    epSel.innerHTML = (epSpec?.options || []).map((o) =>
      `<option value="${o.value}">${this.lang === "en" ? o.label_en : o.label_de}</option>`
    ).join("");
    epSel.value = String(this.sim.params["tech.starting_epoch"]);

    const setRange = (id, key) => {
      const el = document.getElementById(id);
      const spec = this.sim.paramByKey.get(key);
      el.value = String(this.sim.params[key]);
      document.getElementById(id + "Val").textContent = this.fmtParamVal(this.sim.params[key], spec);
      el.oninput = () => { document.getElementById(id + "Val").textContent = this.fmtParamVal(el.value, spec); };
    };
    setRange("wgSeaLevel", "world.sea_level");
    setRange("wgProvCount", "world.province_count");
    setRange("wgNationCount", "world.nation_count");
    setRange("wgRichness", "world.resource_richness");
    this._syncWorldGenPopulation();
    this.renderStarterScenarios();
    this.phase30Config?.begin();
  }

  _syncWorldGenPopulation(reset = true) {
    const host = document.querySelector("#worldGenModal .wg-custom-col");
    if (!host) return;
    let row = document.getElementById("wgP26Row");
    if (!row) {
      row = document.createElement("div");
      row.id = "wgP26Row"; row.className = "wg-row";
      const label = document.createElement("label");
      label.htmlFor = "wgP26Mode";
      const select = document.createElement("select");
      select.id = "wgP26Mode";
      select.append(new Option("", "1"), new Option("", "0"));
      row.append(label, select); host.append(row);
    }
    const select = document.getElementById("wgP26Mode");
    const supported = supportsP26(this.sim);
    row.querySelector("label").textContent = t26(this.lang, "newWorldModel");
    select.options[0].textContent = t26(this.lang, supported ? "newWorldGenerations" : "needs");
    select.options[1].textContent = t26(this.lang, "newWorldLegacy");
    select.options[0].disabled = !supported;
    if (!supported) select.value = "0";
    else if (reset) select.value = "1";

    let cultureRow = document.getElementById("wgP27Row");
    if (!cultureRow) {
      cultureRow = document.createElement("div");
      cultureRow.id = "wgP27Row"; cultureRow.className = "wg-row";
      const label = document.createElement("label");
      label.htmlFor = "wgP27Mode";
      const culture = document.createElement("select");
      culture.id = "wgP27Mode";
      culture.append(new Option("", "1"), new Option("", "0"));
      cultureRow.append(label, culture); row.after(cultureRow);
    }
    const culture = document.getElementById("wgP27Mode");
    const supported27 = supportsP27(this.sim);
    cultureRow.querySelector("label").textContent = t27(this.lang, "newWorldModel");
    culture.options[0].textContent = t27(this.lang, supported27 ? "newWorldDiffusion" : "needs");
    culture.options[1].textContent = t27(this.lang, "newWorldLegacy");
    culture.options[0].disabled = !supported27;
    if (!supported27) culture.value = "0";
    else if (reset) culture.value = "1";

    let knowledgeRow = document.getElementById("wgP28Row");
    if (!knowledgeRow) {
      knowledgeRow = document.createElement("div");
      knowledgeRow.id = "wgP28Row"; knowledgeRow.className = "wg-row";
      const label = document.createElement("label");
      label.htmlFor = "wgP28Mode";
      const knowledge = document.createElement("select");
      knowledge.id = "wgP28Mode";
      knowledge.append(new Option("", "1"), new Option("", "0"));
      knowledgeRow.append(label, knowledge); cultureRow.after(knowledgeRow);
    }
    const knowledge = document.getElementById("wgP28Mode");
    const supported28 = supportsP28(this.sim);
    knowledgeRow.querySelector("label").textContent = t28(this.lang, "title");
    knowledge.options[0].textContent = t28(this.lang, supported28 ? "newWorldKnowledge" : "needs");
    knowledge.options[1].textContent = t28(this.lang, "newWorldLegacy");
    knowledge.options[0].disabled = !supported28;
    if (!supported28) knowledge.value = "0";
    else if (reset) knowledge.value = "1";

    let notice30 = document.getElementById("wgP30Notice");
    if (!supportsP30(this.sim)) {
      if (!notice30) {
        notice30 = document.createElement("div");
        notice30.id = "wgP30Notice"; notice30.className = "wg-row";
        notice30.setAttribute("role", "status");
        knowledgeRow.after(notice30);
      }
      notice30.textContent = p30UnavailableMessage(this.lang);
      notice30.hidden = false;
    } else if (notice30) {
      notice30.hidden = true;
    }
  }

  renderStarterScenarios() {
    const list = document.getElementById("wgScenariosList");
    if (!list) return;
    if (!this.starterScenarios.length) {
      list.innerHTML = "";
      return;
    }
    const isEn = this.lang === "en";
    list.innerHTML = this.starterScenarios.map((item) => {
      const title = isEn ? item.title_en : item.title_de;
      const desc = isEn ? item.desc_en : item.desc_de;
      const tags = (isEn ? item.tags_en : item.tags_de) || [];
      const seed = item.scenario?.seed ?? "";
      return '<div class="wg-scen-card" data-scenario-id="' + this._esc(item.id) + '">' +
        '<div class="wg-scen-head">' +
          '<strong class="wg-scen-title">' + this._esc(title) + '</strong>' +
          '<button type="button" class="btn primary sm wg-scen-btn" data-launch-scenario="' + this._esc(item.id) + '">' + this._esc(this.t("wgLaunchScenario")) + '</button>' +
        '</div>' +
        '<p class="wg-scen-desc">' + this._esc(desc) + '</p>' +
        '<div class="wg-scen-tags">' +
          tags.map((tg) => '<span class="wg-scen-tag">' + this._esc(tg) + '</span>').join("") +
          '<span class="wg-scen-tag wg-scen-seed">' + this._esc(this.t("wgScenarioSeed")) + ' ' + this._esc(String(seed)) + '</span>' +
        '</div>' +
      '</div>';
    }).join("");
    list.querySelectorAll("[data-launch-scenario]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.loadStarterScenario(btn.dataset.launchScenario);
      });
    });
  }

  async loadStarterScenario(id) {
    const item = this.starterScenarios.find((s) => s.id === id);
    if (!item || !item.scenario) return null;
    const modal = document.getElementById("worldGenModal");
    if (modal) modal.hidden = true;
    if (this.audio) this.audio.playSfx("click");
    const title = this.lang === "en" ? item.title_en : item.title_de;
    const payload = {
      ...item.scenario,
      meta: { ...(item.scenario.meta || {}), name: title, title_de: item.title_de, title_en: item.title_en },
    };
    const selected = document.getElementById("wgP26Mode");
    const startGenerations = payload.phase26 === undefined && (!selected || selected.value !== "0");
    const cultureSelect = document.getElementById("wgP27Mode");
    const options = startGenerations ? {startGenerations:true} : {};
    if (payload.phase27 === undefined && cultureSelect && cultureSelect.value === "0") options.preserveLegacyCulture = true;
    const knowledgeSelect = document.getElementById("wgP28Mode");
    if (payload.phase28 === undefined && knowledgeSelect && knowledgeSelect.value === "0") options.preserveLegacyKnowledge = true;
    const info = await this.importScenario(payload, title, options);
    this.updateLiveViews();
    return info;
  }

  /** Szenario gemäss schema/scenario_schema.json (Seed, alle Parameter, Layout, Metadaten). */
  exportScenario() {
    const snap = this.sim.snapshot;
    const payload = {
      schema_version: "3.0.0",
      meta: {
        name: `Inselkronik-${this.sim.params["world.topology"]}-Seed${this.sim.params["world.seed"]}`,
        description: "Inselkronik Studio v31.0 Scenario",
        created_at: new Date().toISOString(),
        lang: this.lang,
      },
      seed: this.sim.currentSeed(),
      params: { ...this.sim.params },
      ui_layout: { ...this.layout, overlay: this.viewport.overlay, epoch: this.viewport.epoch },
      snapshot_meta: snap ? {
        tick: snap.tick,
        year: snap.year,
        world_pop: snap.worldPop,
        world_gdp: snap.worldGdp,
      } : undefined,
      timeseries_history: this.sim.exportTimeseriesHistory(),
    };
    if (this.phase23) payload.phase23 = this.phase23.exportLedger();
    const phase25 = saveTradeState(this.sim);
    if (phase25) payload.phase25 = phase25;
    const phase26 = saveP26State(this.sim);
    const phase27 = saveP27State(this.sim);
    const phase28 = saveP28State(this.sim);
    const phase30 = saveP30State(this.sim);
    if (phase25 && (phase26?.mode === 1 || phase27?.mode === 1 || phase28?.mode === 1 || phase30) && this.sim._tradeJournal?.length) {
      phase25.tradeJournal = this.sim._tradeJournal.map(e => ({ ...e }));
    }
    if (phase26) {
      payload.phase26 = phase26;
      if (phase26.mode === 1) payload.meta.min_studio_version = "27.0";
    }
    if (phase27) {
      payload.phase27 = phase27;
      if (phase27.mode === 1) payload.meta.min_studio_version = "28.0";
    }
    if (phase28) {
      payload.phase28 = phase28;
      if (phase28.mode === 1) payload.meta.min_studio_version = "29.0";
    }
    if (phase30) {
      payload.phase30 = phase30;
      payload.meta.min_studio_version = "31.0";
    }
    this.lastScenarioJson = JSON.stringify(payload, null, 2);
    return payload;
  }

  /** Erfasst den aktuellen Zustand sofort und komprimiert Phase 25 und Zeitreihen anschliessend verlustfrei. */
  async exportScenarioCompressed() {
    const payload = this.exportScenario();
    const history = compressTimeseriesHistory(payload.timeseries_history);
    history.catch(() => {});
    const ledger = compressEpochLedger(payload.phase23);
    ledger.catch(() => {});
    const p26Packed = payload.phase26 ? compressP26State(payload.phase26) : null;
    p26Packed?.catch(() => {});
    const p27Packed = payload.phase27 ? compressP27State(payload.phase27) : null;
    p27Packed?.catch(() => {});
    const p28Packed = payload.phase28 ? compressP28State(payload.phase28) : null;
    p28Packed?.catch(() => {});
    const p30Packed = payload.phase30 ? compressP30State(payload.phase30) : null;
    p30Packed?.catch(() => {});
    if (payload.phase25) payload.phase25 = await compressTradeState(payload.phase25);
    if (p26Packed) payload.phase26 = await p26Packed;
    if (p27Packed) payload.phase27 = await p27Packed;
    if (p28Packed) payload.phase28 = await p28Packed;
    if (p30Packed) payload.phase30 = await p30Packed;
    payload.timeseries_history = await history;
    if (payload.phase23 !== undefined) payload.phase23 = await ledger;
    this.lastScenarioJson = JSON.stringify(payload, null, 2);
    return payload;
  }

  /** Zustand der Checkbox «Fortschritt wiederherstellen» (Standard: aktiviert). */
  restoreProgressEnabled() {
    const chk = document.getElementById("restoreProgressChk");
    return chk ? chk.checked : true;
  }

  /**
   * Lädt ein Szenario: Standardwerte, gespeicherte Parameter, WASM-Rebuild, 3D-Reload.
   * Mit «Fortschritt wiederherstellen» und snapshot_meta.tick > 0 wird die Simulation bis zum
   * gespeicherten Takt vorgespult und die gespeicherte Zeitreihen-Historie übernommen.
   * options.restoreProgress überschreibt die Checkbox.
   */
  async importScenario(data, sourceName = "", options = {}) {
    const info = await this._importScenarioWithPhase30(data, sourceName, options);
    // Loading keeps the saved configuration and never opens the start configurator.
    if (this.phase30Config?.draft) {
      this.phase30Config.discard();
      const modal = document.getElementById("worldGenModal");
      if (modal) modal.hidden = true;
    }
    return info;
  }

  async _importScenarioWithPhase30(data, sourceName = "", options = {}) {
    const restore = options.restoreProgress ?? this.restoreProgressEnabled();
    // Validate and decompress before changing the current world.
    const phase25 = data?.phase25;
    const tradeJournal = validateTradeJournal(data);
    const decoded = await decodeTradeState(phase25);
    if (data && typeof data === "object" && isCompressedTimeseries(data.timeseries_history)) {
      data = { ...data, timeseries_history: await decodeTimeseriesHistory(data.timeseries_history) };
    }
    if (data && typeof data === "object" && isCompressedEpochLedger(data.phase23)) {
      data = { ...data, phase23: await decodeEpochLedger(data.phase23) };
    }
    const plan26 = await prepareP26Load(this.sim, data, Boolean(restore));
    const plan27 = await prepareP27Load(this.sim, data, Boolean(restore));
    const plan28 = await prepareP28Load(this.sim, data, Boolean(restore));
    const plan30 = await prepareP30Load(this.sim, data, Boolean(restore));
    if (plan26 && plan30) {
      const checkPlan = { ...plan26, tradeJournal: restore ? tradeJournal : [], p27: plan27, p28: plan28, p30: plan30 };
      attachP30Replay(checkPlan);
    }
    if (!plan26) {
      const info = await this._importScenarioBeforePhase25(data, sourceName, { ...options, restoreProgress: restore });
      const status = restoreTradeState(this.sim, phase25, Boolean(restore), decoded);
      this.phase25?.refresh();
      return { ...info, phase25: status };
    }
    const sim26 = this.sim;
    if (sim26._p26Import) throw new Error("Phase 26: another scenario is loading");
    if (restore && tradeJournal.length) {
      plan26.tradeJournal = tradeJournal;
      plan26.tradeIndex = 0;
    }
    if (plan27) plan26.p27 = plan27;
    if (plan28) plan26.p28 = plan28;
    if (plan30) plan26.p30 = plan30;
    sim26._p26Import = plan26;
    let info, status, status26, status27, status28, status30;
    try {
      info = await this._importScenarioBeforePhase25(data, sourceName, { ...options, restoreProgress: restore });
      status = restoreTradeState(this.sim, phase25, Boolean(restore), decoded);
      status26 = restoreP26State(this.sim, plan26, Boolean(restore), options);
      status27 = restoreP27State(this.sim, plan27, Boolean(restore), options);
      status28 = restoreP28State(this.sim, plan28, Boolean(restore), options);
      status30 = restoreP30State(this.sim, plan30, Boolean(restore));
    } finally {
      sim26._p26Import = null;
    }
    if (data?.ui_layout?.phase26 && typeof data.ui_layout.phase26 === "object") {
      this.layout.phase26 = { ...data.ui_layout.phase26 };
      this.phase26?.loadPreferences();
    }
    if (data?.ui_layout?.phase27 && typeof data.ui_layout.phase27 === "object") {
      this.layout.phase27 = { ...data.ui_layout.phase27 };
      this.phase27?.loadPreferences();
    }
    if (data?.ui_layout?.phase28 && typeof data.ui_layout.phase28 === "object") {
      this.layout.phase28 = { ...data.ui_layout.phase28 };
      this.phase28?.loadPreferences();
    }
    this.viewport?.loadSnapshot?.(this.sim.snapshot);
    this.phase25?.refresh();
    this.phase26?.refresh();
    this.phase27?.refresh();
    this.phase28?.refresh();
    if (status28 === "migrated") this.phase28?.notify("migrated");
    if (status27 === "migrated") this.phase27?.notify("migrated");
    if (status26 === "migrated") this.phase26?.notify("migrated");
    if (this.sim.phase26LoadStatus?.mismatches > 0) this.phase26?.notify("mismatches");
    return { ...info, phase25: status, phase26: status26, ...(plan27 ? { phase27: status27 } : {}), ...(plan28 ? { phase28: status28 } : {}), ...(plan30 && !plan30.legacy ? { phase30: status30 } : {}) };
  }
  async _importScenarioBeforePhase25(data, sourceName = "", options = {}) {
    const p24 = this.phase24Attachment;
    if (!p24) return this._importScenarioBeforePhase24(data, sourceName, options);
    p24.suspend();
    let loaded = false;
    try {
      const info = await this._importScenarioBeforePhase24(data, sourceName, options);
      loaded = true;
      return info;
    } finally {
      p24.resume(loaded);
    }
  }
  async _importScenarioBeforePhase24(data, sourceName = "", options = {}) {
    const p23 = this.phase23;
    if (!p23) return this._importScenarioBeforePhase23(data, sourceName, options);
    if (!data || typeof data !== "object" || data.schema_version !== "3.0.0" || !data.params || typeof data.params !== "object") {
      throw new Error("bad schema");
    }
    const restore = options.restoreProgress ?? this.restoreProgressEnabled();
    p23.suspend();
    let saved = null;
    try {
      const info = await this._importScenarioBeforePhase23(data, sourceName, options);
      if (restore && Number(data.snapshot_meta?.tick) > 0) saved = data.phase23 || null;
      return info;
    } finally {
      p23.resume(saved);
    }
  }
  async _importScenarioBeforePhase23(data, sourceName = "", options = {}) {
    if (!data || typeof data !== "object" || data.schema_version !== "3.0.0" || !data.params || typeof data.params !== "object") {
      throw new Error("bad schema");
    }
    const restore = options.restoreProgress ?? this.restoreProgressEnabled();
    for (const p of this.schema.parameters) this.sim.setParam(p.key, p.default);
    const incoming = { ...data.params };
    if (data.seed !== undefined && incoming["world.seed"] === undefined) incoming["world.seed"] = Number(data.seed);
    const clean = {};
    for (const [k, v] of Object.entries(incoming)) {
      const spec = this.sim.paramByKey.get(k);
      if (!spec) continue;
      if (spec.type === "bool") clean[k] = Boolean(v);
      else if (spec.type === "enum") clean[k] = v;
      else {
        const num = Number(v);
        if (Number.isFinite(num)) clean[k] = num;
      }
    }
    this.sim.applyParams(clean, true);
    if (data.ui_layout && typeof data.ui_layout === "object") {
      const lay = data.ui_layout;
      for (const k of ["leftWidth", "rightWidth", "leftCollapsed", "rightCollapsed", "bottomCollapsed"]) {
        if (lay[k] !== undefined) this.layout[k] = lay[k];
      }
      this.layout.layoutPreset = LAYOUT_PRESET_IDS.includes(lay.layoutPreset)
        ? lay.layoutPreset
        : (this._matchesPreset(this.layout, "classic") ? "classic" : "custom");
      if (lay.overlay) {
        if (typeof lay.overlay === "string" && ["culture_dominant", "religion_dominant", "ideology_dominant", "cultural_diversity", "identity_tension", "conversion_rate"].includes(lay.overlay) && !supportsP27(this.sim)) {
          this.viewport.setOverlay(ALL_LAYERS.includes("politics") ? "politics" : "terrain");
        } else if (typeof lay.overlay === "string" && ["tech_selected", "knowledge_level", "knowledge_epoch", "knowledge_archive", "knowledge_loss", "knowledge_gap"].includes(lay.overlay) && !supportsP28(this.sim)) {
          this.viewport.setOverlay(ALL_LAYERS.includes("politics") ? "politics" : "terrain");
        } else if ((typeof lay.overlay === "string" && lay.overlay.startsWith("p30_") || typeof lay.overlay === "number" && lay.overlay >= 64 && lay.overlay <= 67) && !supportsP30(this.sim)) {
          this.viewport.setOverlay("politics");
        } else if (typeof lay.overlay === "number" && (!Number.isInteger(lay.overlay) || lay.overlay < 0 || lay.overlay >= ALL_LAYERS.length)) {
          this.viewport.setOverlay("politics");
        } else if (typeof lay.overlay === "string" && !ALL_LAYERS.includes(lay.overlay) && !this.viewport.engine?._p13ResolveOverlay?.(lay.overlay)) {
          this.viewport.setOverlay(ALL_LAYERS.includes("politics") ? "politics" : "terrain");
        } else this.viewport.setOverlay(lay.overlay);
      }
      if (lay.epoch) this.viewport.setEpoch(lay.epoch);
      this.applyLayout();
    }
    document.getElementById("presetSelect").value = "classic";

    const savedTick = Math.max(0, Math.floor(Number(data.snapshot_meta?.tick) || 0));
    const info = { restore: Boolean(restore), savedTick, restoredTick: 0, historyRestored: false, historyRecorded: false, reached: true };
    if (restore && savedTick > 0) {
      const hist = data.timeseries_history;
      const hasHist = Boolean(hist && typeof hist === "object" && Array.isArray(hist.entries) && hist.entries.length);
      this.restoreBusy = true;
      this.showToast(`${this.t("restoreBusy")} ${savedTick}`);
      try {
        // Mit gespeicherter Historie genügt ein blockweises Vorspulen ohne Zwischenaufzeichnung;
        // ohne Historie wird jeder Takt aufgezeichnet, damit die Charts die Zeitachse zeigen.
        const ff = await this.sim.fastForwardTo(savedTick, { record: !hasHist, batch: 8 });
        info.reached = ff.reached;
        if (hasHist) info.historyRestored = this.sim.restoreTimeseriesHistory(hist);
        else info.historyRecorded = Boolean(this.sim.exportTimeseriesHistory?.()?.entries?.length);
      } finally {
        this.restoreBusy = false;
      }
    }
    info.restoredTick = this.sim.snapshot ? this.sim.snapshot.tick : 0;
    this.lastRestoreInfo = info;

    this.reloadWorldView();
    this._syncViewportButtons();
    const name = data.meta?.name || sourceName || "scenario";
    const loadParams = {
      name,
      titleDe: data.meta?.title_de || null,
      titleEn: data.meta?.title_en || null,
      restoredTick: restore && savedTick > 0 ? info.restoredTick : 0,
      historyRestored: info.historyRestored,
      historyRecorded: info.historyRecorded,
    };
    if (restore && savedTick > 0) {
      const msg = `${this.t("restoredToast")} ${info.restoredTick}`;
      const histSuffix = info.historyRestored
        ? " · " + this.t("historyRestoredLog")
        : (info.historyRecorded ? " · " + this.t("historyRecordedLog") : "");
      this.showToast(`${msg}${histSuffix}`);
      this.addLog(`${this.t("loadLogPrefix")}: ${name} · ${msg}${histSuffix}`, { msgKey: "chronicleLoadEntry", msgParams: loadParams });
    } else {
      this.showToast(this.t("loadedToast"));
      this.addLog(`${this.t("loadLogPrefix")}: ${name}`, { msgKey: "chronicleLoadEntry", msgParams: loadParams });
    }
    return info;
  }

  renderStaticText() {
    document.documentElement.lang = this.lang;
    document.title = "Inselkronik Studio v" + STUDIO_VERSION;
    this.phase20?.refreshTexts();
    if (this.phase21) {
      this.phase21.setLang(this.lang === "en" ? "en" : "de");
      this.phase21.refreshProvince();
    }
    if (this.phase22) {
      this.phase22.setLang(this.lang === "en" ? "en" : "de");
    }
    if (this.phase23) {
      this.phase23.setLang(this.lang === "en" ? "en" : "de");
    }
    this.phase24?.setLang(this.lang === "en" ? "en" : "de");
    this.phase25?.setLang(this.lang);
    this.phase26?.setLang(this.lang);
    this.phase27?.setLang(this.lang);
    this.phase28?.setLang(this.lang);
    if (document.getElementById("wgP26Row")) this._syncWorldGenPopulation(false);
    this.phase30Config?.refresh();
    this.phase30Play?.refresh();
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = this.t(el.dataset.i18n);
    });
    // Chunk 101: Tooltips (Legende) der Phase-8-Karten-Layer
    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
      el.setAttribute("title", this.t(el.dataset.i18nTitle));
    });
    document.getElementById("paramSearch").placeholder = this.t("searchParams");
    document.querySelector(".restore-toggle")?.setAttribute("title", this.t("restoreProgress"));
    for (const [id, key] of [["toggleLeftBtn", "toggleLeftPanel"], ["toggleRightBtn", "toggleRightPanel"], ["toggleBottomBtn", "toggleBottomBar"]]) {
      const btn = document.getElementById(id);
      if (btn) { const lbl = this.t(key); btn.setAttribute("title", lbl); btn.setAttribute("aria-label", lbl); }
    }
    document.getElementById("langToggle").textContent = this.lang === "de-CH" ? "DE-CH" : "EN";
    const engineBadge = document.getElementById("engineBadge");
    engineBadge.textContent = this.sim.mode === "wasm" ? this.t("engineWasm") : this.t("engineFallback");
    engineBadge.className = `status-pill ${this.sim.mode === "wasm" ? "ok" : "warn"}`;
    document.getElementById("rendererBadge").textContent =
      this.viewport.rendererMode === "webgl2" ? this.t("rendererWebgl") : this.t("renderer2d");
    this._syncViewportButtons();
    document.getElementById("gfxToggleBtn")?.setAttribute("title", this.t("gfxExpand"));
    document.getElementById("gfxAutoOrbitWrap")?.setAttribute("title", this.t("gfxAutoOrbitTip"));
    document.getElementById("gfxAutoOrbitChk")?.setAttribute("aria-label", this.t("gfxAutoOrbit"));
    // Chunk 69
    document.getElementById("quickSearchBtn")?.setAttribute("title", this.t("qsTriggerTip"));
    document.getElementById("shortcutsBtn")?.setAttribute("title", this.t("scBtnTip"));
    document.getElementById("shortcutsBtn")?.setAttribute("aria-label", this.t("scBtnTip"));
    document.getElementById("shortcutsBtn")?.setAttribute("aria-keyshortcuts", "?");
    document.getElementById("shortcutsCloseX")?.setAttribute("aria-label", this.t("scCloseTip"));
    document.getElementById("shortcutsCloseX")?.setAttribute("title", this.t("scCloseTip"));
    document.getElementById("compareToggleBtn")?.setAttribute("title", this.t("compareToggleTip"));
    document.getElementById("quickSearchInput")?.setAttribute("placeholder", this.t("qsPlaceholder"));
    document.getElementById("quickSearchInput")?.setAttribute("aria-label", this.t("qsTitle"));
    if (this.qsOpen) this._renderQuickSearch();
    if (this.shortcutsOpen) this._renderShortcuts();
    if (this.compareOpen) this.renderComparePane(true);
    this.renderChronicle();
    if (this.activeInspectorTab === "world") this.renderWorldTab();
    this._syncGraphicsControls();
    this.phase4?.renderStaticText();
    this.uiv2?.renderStaticText();
    this.phase5?.renderStaticText();
    this.phase6?.renderStaticText();
    this.phase6Scenarios?.renderStaticText();
  }

  renderParamGroups() {
    const host = document.getElementById("paramGroups");
    host.innerHTML = this.schema.groups.map((g) => {
      const label = this.lang === "en" ? g.label_en : g.label_de;
      const count = this.schema.parameters.filter((p) => p.group === g.id).length;
      return `<button class="group-tab ${g.id === this.activeGroup ? "active" : ""}" data-group="${g.id}">
        <span>${label}</span><span class="grp-cnt">${count}</span>
      </button>`;
    }).join("");
    host.querySelectorAll("[data-group]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.activeGroup = btn.dataset.group;
        this.renderParamGroups();
        this.renderParamList();
      });
    });
  }

  renderParamList() {
    const host = document.getElementById("paramList");
    const q = this.searchQuery;
    const items = this.schema.parameters.filter((p) => {
      if (q) {
        const hay = `${p.key} ${p.label_de} ${p.label_en} ${p.tooltip_de} ${p.tooltip_en}`.toLowerCase();
        return hay.includes(q);
      }
      return p.group === this.activeGroup;
    });

    const modifiedTotal = this.schema.parameters.filter((p) => this.sim.params[p.key] !== p.default).length;
    document.getElementById("modifiedBadge").textContent = `${modifiedTotal} ${this.t("modifiedCount")}`;
    document.getElementById("rebuildBanner").hidden = !this.worldDirty;

    host.innerHTML = items.map((p) => {
      const label = this.lang === "en" ? p.label_en : p.label_de;
      const tip = this.lang === "en" ? p.tooltip_en : p.tooltip_de;
      const val = this.sim.params[p.key];
      const isMod = val !== p.default;
      let ctrl = "";
      if (p.type === "bool") {
        ctrl = `<label class="switch"><input type="checkbox" data-pkey="${p.key}" ${val ? "checked" : ""}><span class="slider"></span></label>`;
      } else if (p.type === "enum") {
        const opts = (p.options || []).map((o) =>
          `<option value="${o.value}" ${o.value === val ? "selected" : ""}>${this.lang === "en" ? o.label_en : o.label_de}</option>`
        ).join("");
        ctrl = `<select class="param-select" data-pkey="${p.key}">${opts}</select>`;
      } else if (p.key === "world.seed") {
        ctrl = `<input class="param-num" type="number" min="${p.min}" max="${p.max}" step="1" value="${val}" data-pkey="${p.key}">`;
      } else {
        ctrl = `<div class="range-row">
          <input type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${val}" data-pkey="${p.key}">
          <span class="range-val" data-pval="${p.key}">${this.fmtParamVal(val, p)}</span>
        </div>`;
      }
      return `<div class="param-card ${isMod ? "modified" : ""}" title="${tip.replace(/"/g, "&quot;")}">
        <div class="param-head">
          <span class="param-name">${label}</span>
          ${isMod ? `<button class="param-reset" data-preset="${p.key}" title="${this.t("resetOne")}">↺</button>` : ""}
        </div>
        ${ctrl}
        <div class="param-tip">${tip}</div>
      </div>`;
    }).join("");

    host.querySelectorAll("[data-pkey]").forEach((el) => {
      const key = el.dataset.pkey;
      const spec = this.sim.paramByKey.get(key);
      const handler = () => {
        let next;
        if (spec.type === "bool") next = el.checked;
        else if (spec.type === "enum") next = el.value;
        else next = Number(el.value);
        const needsRebuild = this.sim.setParam(key, next);
        if (needsRebuild) this.worldDirty = true;
        const valSpan = host.querySelector(`[data-pval="${key}"]`);
        if (valSpan) valSpan.textContent = this.fmtParamVal(next, spec);
        document.getElementById("rebuildBanner").hidden = !this.worldDirty;
        const modCount = this.schema.parameters.filter((p) => this.sim.params[p.key] !== p.default).length;
        document.getElementById("modifiedBadge").textContent = `${modCount} ${this.t("modifiedCount")}`;
        el.closest(".param-card")?.classList.toggle("modified", next !== spec.default);
      };
      el.addEventListener(spec.type === "float" || spec.type === "int" ? "input" : "change", handler);
    });

    host.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.preset;
        const spec = this.sim.paramByKey.get(key);
        const needsRebuild = this.sim.setParam(key, spec.default);
        if (needsRebuild) this.worldDirty = true;
        this.renderParamList();
      });
    });
  }

  /** Gemeinsamer Pfad nach jeder Welt-Neuerzeugung: Auswahl/Inspektor zurücksetzen, 3D-Karte neu laden, Kamera zentrieren. */
  reloadWorldView(opts = {}) {
    if (this.sim) this.sim.phase25LoadStatus = null;
    this.worldDirty = false;
    this.selectedNation = null;
    this.activeNation = 0;
    this.dipA = 0;
    this.dipB = 1;
    this.compare = { nations: { a: 0, b: 1 }, provinces: { a: 0, b: 1 } };
    this._knownCrises = new Set();
    this._knownEpochs = new Set();
    this._milestoneTick = null;
    this.chartHover = {};
    if (opts.epoch) this.viewport.setEpoch(opts.epoch);
    this.viewport.reloadWorld(this.sim.snapshot, { resetSelection: true, centerCamera: true });
    this.viewport.clearHover?.();
    document.getElementById("hoverBadge").textContent = "—";
    const pp = document.getElementById("pane-province");
    // Auswahl ist zurückgesetzt -> Provinz-Inspektor zeigt den Leerzustand (auch falls ein Callback die alte Auswahl erneut gerendert hat)
    this.renderProvinceInspector();
    this.renderParamList();
    this.updateLiveViews();
    this.phase4?.onWorldReloaded();
    this.uiv2?.onWorldReloaded();
    this.phase5?.onWorldReloaded();
    this.phase6?.onWorldReloaded();
    this.phase22?.syncFromStudio?.(true);
    this.phase30Play?.worldChanged();
    this.phase23?.syncFromStudio(true);
    if (this.phase24Attachment) {
      if (this.phase24Attachment.ui.data?.worldRevision !== this.sim.worldRevision) this.phase24Attachment.resetWorld();
      else this.phase24Attachment.sync();
    }
  }

  /** Chunk 96: Klangwerk Phase-7 — Jahreszeit, Wetter & Epoche an das Audio-Modul, Ereignis-Signale per Flankenerkennung. */
  syncPhase7Audio() {
    const audio = this.audio;
    const sim = this.sim;
    if (!audio || !sim || !sim.getClimateSummary) return;
    const climate = sim.getClimateSummary();
    if (typeof audio.setSeason === "function") audio.setSeason(climate.season_index);
    if (typeof audio.setWeather === "function") {
      const events = climate.climate_events || [];
      if (events.length) {
        const primary = events.reduce((best, e) => (Number(e.intensity) > Number(best.intensity) ? e : best), events[0]);
        audio.setWeather(primary.kind, Number(primary.intensity) || 0);
      } else {
        audio.setWeather("none", 0);
      }
    }
    if (typeof audio.setEpoch === "function") {
      let ep = null;
      if (this.viewport && typeof this.viewport.getEpochIndex === "function") ep = this.viewport.getEpochIndex();
      if (!Number.isInteger(ep)) {
        const eps = (sim.snapshot?.nations || []).map((n) => Number(n.epoch) || 0);
        ep = eps.length ? Math.max(...eps) : 0;
      }
      audio.setEpoch(Math.max(0, Math.min(3, ep)));
    }
    const play = (kind) => { if (typeof audio.playEvent === "function") audio.playEvent(kind); };
    // Monument-Fertigstellung: Uebergang completed false -> true
    const mons = sim.getMonuments ? sim.getMonuments() : [];
    const done = new Set(mons.filter((x) => x.completed).map((x) => x.id));
    if (this._p7DoneMonuments) {
      for (const id of done) if (!this._p7DoneMonuments.has(id)) { play("monument_complete"); break; }
    }
    this._p7DoneMonuments = done;
    // Staatsbankrott: neue Nation mit Rating CCC oder neuer sovereign_default-Eintrag in der Historie
    const rows = sim.metrics?.nations_summary || [];
    const bankrupt = new Set(rows.filter((n) => String(n.credit_rating || "") === "CCC").map((n) => Number(n.id)));
    const hist = sim.getHistoryJson ? sim.getHistoryJson() : [];
    const defaults = Array.isArray(hist) ? hist.filter((h) => h && h.major_event === "sovereign_default").length : 0;
    if (this._p7Bankrupt) {
      let fresh = defaults > this._p7Defaults;
      for (const id of bankrupt) if (!this._p7Bankrupt.has(id)) fresh = true;
      if (fresh) play("fiscal_crisis");
    }
    this._p7Bankrupt = bankrupt;
    this._p7Defaults = defaults;
  }

  /**
   * Chunk 102: Klangwerk Phase-8 — Infrastruktur-/Stadt-/Industrie-Klangschichten aus dem echten Phase-8-WASM-Zustand,
   * Zoom-Klangtiefe und Ereignis-Signale (rail_complete, supply_bottleneck, labor_crisis) per Flankenerkennung
   * mit Abklingzeit, damit kein Signal bei jedem Takt erneut ausgeloest wird.
   */
  syncPhase8Audio() {
    const audio = this.audio;
    const sim = this.sim;
    if (!audio || !sim || typeof sim.getInfrastructure !== "function") return null;
    const infra = sim.getInfrastructure();
    const chains = typeof sim.getSupplyChains === "function" ? sim.getSupplyChains() : [];
    const demo = typeof sim.getDemographics === "function" ? sim.getDemographics() : { nations: [] };
    const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
    const tierById = new Map((infra.provinces || []).map((p) => [Number(p.id), Number(p.city_tier) || 0]));
    let urbanPop = 0, totalPop = 0;
    for (const p of sim.snapshot?.provinces || []) {
      const pop = Math.max(0, Number(p.pop) || 0);
      totalPop += pop;
      const tier = tierById.has(Number(p.id)) ? tierById.get(Number(p.id)) : (p.hasCity ? 1 : 0);
      if (tier >= 1) urbanPop += pop;
    }
    const activity = {
      railRatio: clamp01(infra.rail_ratio),
      cityDensity: totalPop > 0 ? clamp01(urbanPop / totalPop) : 0,
      industrialUtilization: chains.length ? clamp01(chains.reduce((a, c) => a + (Number(c.industrial_utilization) || 0), 0) / chains.length) : 0,
    };
    if (typeof audio.setInfrastructureActivity === "function") audio.setInfrastructureActivity(activity);
    this.phase8AudioActivity = activity;
    this.syncPhase8CameraZoom();

    const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const cooldownMs = 6000;
    if (!this._p8AudioCooldown) this._p8AudioCooldown = {};
    if (!this.phase8AudioEvents) this.phase8AudioEvents = [];
    const fire = (kind) => {
      const last = this._p8AudioCooldown[kind];
      if (last !== undefined && now - last < cooldownMs) return false;
      this._p8AudioCooldown[kind] = now;
      if (typeof audio.playEvent === "function") audio.playEvent(kind);
      this.phase8AudioEvents.push({ kind, tick: Number(sim.snapshot?.tick) || 0 });
      if (this.phase8AudioEvents.length > 50) this.phase8AudioEvents.shift();
      return true;
    };

    // Eisenbahn fertig: Provinz erreicht Stufe >= 2 oder Bahn-Trasse (Kante Stufe >= 2) kommt neu hinzu
    const railDone = new Set((infra.provinces || []).filter((p) => Number(p.level) >= 2 && Number(p.progress) >= 0.999).map((p) => Number(p.id)));
    const railEdges = (infra.edges || []).filter((e) => Number(e.level) >= 2).length;
    if (this._p8RailDone) {
      let fresh = railEdges > this._p8RailEdges;
      for (const id of railDone) if (!this._p8RailDone.has(id)) fresh = true;
      if (fresh) fire("rail_complete");
    }
    this._p8RailDone = railDone;
    this._p8RailEdges = railEdges;

    // Lieferengpass: Nation meldet neu ein Engpass-Gut oder faellt neu unter 65 % Liefereffizienz
    const bn = new Set(chains.filter((c) => c.bottleneck_good && c.bottleneck_good !== "none").map((c) => Number(c.nation_id)));
    const lowEff = new Set(chains.filter((c) => Number(c.supply_efficiency) < 0.65).map((c) => Number(c.nation_id)));
    if (this._p8Bottlenecks) {
      let fresh = false;
      for (const id of bn) if (!this._p8Bottlenecks.has(id)) fresh = true;
      for (const id of lowEff) if (!this._p8LowEff.has(id)) fresh = true;
      if (fresh) fire("supply_bottleneck");
    }
    this._p8Bottlenecks = bn;
    this._p8LowEff = lowEff;

    // Arbeitsmarkt-Krise: Nation ueberschreitet neu 18 % Arbeitslosigkeit
    const labor = new Set((demo.nations || []).filter((n) => Number(n.unemployment_rate) >= 0.18).map((n) => Number(n.nation_id)));
    if (this._p8Labor) {
      let fresh = false;
      for (const id of labor) if (!this._p8Labor.has(id)) fresh = true;
      if (fresh) fire("labor_crisis");
    }
    this._p8Labor = labor;
    return activity;
  }

  /** Chunk 102: normierter Kamera-Zoom fuer Klangwerk (0 = nah, 1 = weit); nur bei Aenderung setzen. */
  syncPhase8CameraZoom(force = false) {
    const audio = this.audio;
    if (!audio || typeof audio.setCameraZoom !== "function") return null;
    const z = Number(this.viewport?.getCameraZoom?.() ?? 2.35);
    const minZ = 1.2, maxZ = 12;
    const near = Math.max(0, Math.min(1, ((Number.isFinite(z) ? z : 2.35) - minZ) / (maxZ - minZ)));
    const normZoom = Math.round((1 - near) * 1000) / 1000;
    if (!force && this._p8NormZoom !== undefined && Math.abs(this._p8NormZoom - normZoom) < 0.002) return normZoom;
    this._p8NormZoom = normZoom;
    audio.setCameraZoom(normZoom);
    this.phase8CameraZoom = normZoom;
    return normZoom;
  }

  updateLiveViews() {
    const s = this.sim.snapshot;
    const m = this.sim.metrics;
    if (!s || !m) return;

    const seasons = this.t("seasons");
    const tpy = Math.max(1, Number(this.sim.params["simulation.ticks_per_year"]) || 4);
    const season = seasons[s.tick % seasons.length];
    document.getElementById("clockBadge").textContent =
      `${this.t("year")} ${s.year} · ${season} (${this.t("tick")} ${s.tick})`;

    document.getElementById("perfBadge").textContent =
      `${this.fmtDec(this.sim.lastStepMs, 2)} ms/t · ${s.provCount} P · ${s.cityCount} ${this.t("citiesCount")} · ${s.routeCount} ${this.t("routesActive")}`;

    this._detectWorldMilestones(s);
    this.renderProvinceInspector();
    this.renderNationsTab();
    this.renderEconomyTab();
    this.renderWorldTab();
    this.renderDiplomacyTab();
    this.renderComparePane();
    this.syncAudioFromSim();
    this.syncPhase7Audio();
    this.syncPhase8Audio();
    // Chunk 97: Phase-7-Grafik (auch bei Monument-Auftrag, der keinen neuen Snapshot laedt)
    if (this.viewport && typeof this.viewport.syncPhase7Graphics === "function") this.viewport.syncPhase7Graphics(this.sim);
    // Chunk 101: Phase-8-Grafik (auch nach Infrastruktur-Ausbau ohne neuen Snapshot)
    if (this.viewport && typeof this.viewport.syncPhase8Graphics === "function") this.viewport.syncPhase8Graphics(this.sim);
    // Chunk 105: Phase-9-Grafik & geopolitische Klangspannung (auch nach Reform/Pakt ohne neuen Snapshot)
    if (this.viewport && typeof this.viewport.syncPhase9Graphics === "function") this.viewport.syncPhase9Graphics(this.sim);
    this.syncPhase9Audio();
    if (this.viewport && typeof this.viewport.syncPhase10State === "function") this.viewport.syncPhase10State(this.sim);
    this.syncPhase10Audio();
    this.renderCultureTab();
    if (this.viewport && typeof this.viewport.syncPhase11State === "function") this.viewport.syncPhase11State(this.sim);
    this.syncPhase11Audio();
    this.renderFinanceTab();
    // Chunk 115: Phase-12-Demografie (3D-Staedte, Migration, Overlays 23-25) & demografische Klangschicht
    this.syncPhase12Viewport();
    this.syncPhase12Audio();
    this.renderSocietyTab();
    // Chunk 119: Phase-13-Energie (Kraftwerke, Verbundnetz, Megaprojekte, Overlays 26-28) & Energie-Klangschicht
    this.syncPhase13Viewport();
    this.syncPhase13Audio();
    this.renderEnergyTab();
    // Chunk 122: Phase-14-Krise (Katastrophenherde, Zivilschutz, Hilfseinsätze, Overlays 29-31) & Krisen-Klangschicht
    this.syncPhase14Viewport();
    this.syncPhase14Audio();
    this.renderCrisisTab();
    // Chunk 125: Phase-15-Information (Info-Standorte, Aufklärungs-Bögen, Medien-Pulse, Overlays 32-34) & Informations-Klangschicht
    this.syncPhase15Viewport();
    this.syncPhase15Audio();
    this.renderIntelTab();
    this.syncPhase16Viewport();
    this.syncPhase16Audio();
    this.syncPhase17Viewport();
    this.syncPhase17Audio();
    this.syncPhase18Viewport();
    this.syncPhase18Audio();
    this.renderHealthTab();
    this.renderJusticeTab();
    this.renderScienceTab();
    this.phase4?.update();
    this.uiv2?.update();
    this.phase5?.update();
    this.phase6?.update();
    this.phase21?.syncSelection();
    this.phase23?.syncFromStudio(false);
    this.phase24Attachment?.sync();
  }

  selectInspectorTab(tab) {
    if (this.compareOpen) this.setCompareOpen(false, { rerender: false });
    this.activeInspectorTab = tab;
    this.phase21?.notifyActiveTab(tab);
    document.querySelectorAll("[data-itab]").forEach((b) => b.classList.toggle("active", b.dataset.itab === tab));
    document.querySelectorAll(".itab-pane").forEach((p) => p.classList.toggle("active", p.id === `pane-${tab}`));
    if (tab === "world") this.renderWorldTab();
    if (tab === "diplomacy") this.renderDiplomacyTab();
    if (tab === "culture") this.renderCultureTab();
    if (tab === "finance") this.renderFinanceTab();
    if (tab === "society") this.renderSocietyTab();
    if (tab === "justice") this.renderJusticeTab();
    if (tab === "science") this.renderScienceTab();
    if (tab === "editor") this.phase4?.renderEditor();
    if (tab === "lab") this.uiv2?.renderLabTab();
  }

  renderProvinceInspector() {
    this._renderProvinceInspectorContent();
    this.phase21?.syncSelection();
  }

  _provinceDisplayName(pid) {
    const world = this.viewport?.world;
    const wp = world?.provinces?.find?.((p) => Number(p.id) === Number(pid));
    const sp = this.sim?.snapshot?.provinces?.[pid];
    const custom = typeof sp?.name === "string" && sp.name.trim() ? sp.name.trim() : null;
    const name = custom || wp?.name || derivedProvinceName(this.sim, pid, this.lang) || "";
    return String(this.lang || "").toLowerCase().startsWith("en") ? name : name.replace(/\u00df/g, "ss").replace(/\u1e9e/g, "SS");
  }

  _renderProvinceInspectorContent() {
    const host = document.getElementById("pane-province");
    const s = this.sim.snapshot;
    const pid = this.viewport.selectedProv;
    if (!s || pid === null || !s.provinces[pid]) {
      host.innerHTML = `<div class="empty-note">${this.t("inspEmpty")}</div>`;
      return;
    }
    const p = s.provinces[pid];
    const det = this.sim.getProvinceDetail ? this.sim.getProvinceDetail(pid) : null;
    const nat = s.nations[p.owner];
    const nCol = nat ? `rgb(${nat.color.join(",")})` : "#888";
    const biomes = this.t("biomes");
    const tags = [];
    if (p.isCoastal) tags.push(`<span class="tag ok">${this.t("coastalTag")}</span>`);
    if (p.hasFamine) tags.push(`<span class="tag danger">${this.t("famineTag")}</span>`);
    if (p.hasPlague) tags.push(`<span class="tag danger">${this.t("plagueTag")}</span>`);

    host.innerHTML = `
      <div class="insp-header">
        <div>
          <div class="insp-title">${this.t("provLabel")} #${p.id}${this._provinceDisplayName(p.id) ? " · " + this._esc(this._provinceDisplayName(p.id)) : ""}</div>
          <div class="insp-sub"><span class="swatch" style="background:${nCol}"></span> ${this.t("ownerLabel")} #${p.owner + 1} · ${biomes[p.biome % biomes.length]}</div>
        </div>
        <div class="insp-tier">T${p.cityLevel}</div>
      </div>
      ${tags.length ? `<div class="tag-row">${tags.join("")}</div>` : ""}
      <div class="kv-grid">
        <div class="kv"><span>${this.t("popLabel")}</span><strong>${this.fmtInt(p.pop)}</strong></div>
        <div class="kv"><span>${this.t("gdpLabel")}</span><strong>${this.fmtInt(p.gdp)}</strong></div>
        <div class="kv" data-prov-real-gdp><span>${this.t("realGdpLabel")}</span><strong>${this.fmtInt(det?.real_gdp ?? p.gdp)}</strong></div>
        <div class="kv"><span>${this.t("foodPriceLabel")}</span><strong>${this.fmtDec(p.foodPrice, 2)}</strong></div>
        <div class="kv"><span>${this.t("prosperityLabel")}</span><strong>${this.fmtDec(p.prosperity * 100, 1)} %</strong></div>
        <div class="kv"><span>${this.t("cityLevelLabel")}</span><strong>${p.cityLevel}</strong></div>
        <div class="kv"><span>${this.t("unrestLabel")}</span><strong>${this.fmtDec(p.unrest * 100, 1)} %</strong></div>
      </div>
      ${this._p19SettlementCardHtml(pid)}
      <div class="bar-wrap">
        <div class="bar-label"><span>${this.t("unrestLabel")}</span><span>${this.fmtDec(p.unrest * 100, 1)} %</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, p.unrest * 100)}%;background:${p.unrest > 0.5 ? "#e05252" : "#e3b341"}"></div></div>
      </div>
      ${this.phase6Politics ? this.phase6Politics.provinceEcologyHtml(pid, det) : ""}
      ${this._provinceDetailHtml(pid)}
      ${this._p5BlockadeHtml(pid, p)}
      ${this._provinceTimeseriesHtml(pid)}
    `;
    host.dataset.provId = String(pid);
    if (typeof window !== "undefined" && window.innerWidth <= 760 && pid !== this._lastMobileInspectorProv) {
      this._lastMobileInspectorProv = pid;
      const sidePanelOpen=["p27Panel","p28Panel"].some(id=>{const e=document.getElementById(id);return e&&!e.hidden&&!e.classList.contains("p29-collapsed");});
      if (this.layout.rightCollapsed && !sidePanelOpen) {
        this.layout.rightCollapsed = false;
        document.getElementById("rightPanel")?.classList.remove("collapsed");
      }
    }
    this._bindP5Blockade(host, pid);
    host.querySelectorAll("button.district-btn[data-build-district]").forEach((b) => {
      b.addEventListener("click", () => this.buildProvinceDistrict(pid, Number(b.dataset.buildDistrict)));
    });
    this._bindChartHover(host);
    this._drawCharts(host);
  }

  // ------------------------------------------------------------------ Chunk 85: Phase 5 Seeblockade im Provinz-Inspektor
  /** Blockade-Aktion nur fuer fremde Kuestenprovinzen (besessen, Kuestenprovinz). */
  _p5BlockadeHtml(pid, p) {
    const owner = Number(p.owner);
    const coastal = Boolean(p.isCoastal);
    const all = Array.isArray(this.sim.metrics?.blockades) ? this.sim.metrics.blockades : [];
    const here = all.filter((b) => Number(b.target_province) === pid);
    const foreign = coastal && owner !== 65535 && owner >= 0;
    if (!foreign && !here.length) return "";
    const natLabel = (n) => this.t("nationCol") + " #" + (Number(n) + 1);
    const rows = here.map((b) =>
      '<div class="p5-blk-row" data-p5-blockade-row="' + Number(b.attacker_nation) + '">' +
        '<span class="swatch" style="background:' + this._nationColor(Number(b.attacker_nation)) + '"></span>' +
        '<span class="p5-blk-att">' + natLabel(b.attacker_nation) + '</span>' +
        '<span>' + this.t("p5Intensity") + ': <b data-p5-blk-intensity>' + this.fmtDec(Number(b.intensity) * 100, 1) + ' %</b></span>' +
        '<span>' + this.t("p5CutVolume") + ': <b data-p5-blk-cut>' + this.fmtDec(Number(b.cut_volume), 2) + '</b></span>' +
        '<span>' + this.t("p5ActiveTicks") + ': <b data-p5-blk-ticks>' + this.fmtInt(Number(b.active_ticks)) + '</b></span>' +
      '</div>').join("");
    let action = "";
    if (foreign) {
      const nCount = (this.sim.snapshot?.nations || []).length || (this.sim.metrics?.nations_summary || []).length;
      const cands = [];
      for (let n = 0; n < nCount; n++) if (n !== owner) cands.push(n);
      let att = this._p5BlockadeAttacker;
      if (!cands.includes(att)) {
        att = (this.selectedNation !== null && cands.includes(this.selectedNation)) ? this.selectedNation : cands[0];
      }
      const active = here.some((b) => Number(b.attacker_nation) === att);
      action = '<div class="p5-blk-action">' +
        '<label class="p5-blk-lbl">' + this.t("p5BlockadeAttacker") +
          '<select id="p5BlockadeAttackerSel" class="p4-select">' +
            cands.map((n) => '<option value="' + n + '"' + (n === att ? " selected" : "") + '>' + natLabel(n) + '</option>').join("") +
          '</select></label>' +
        '<button type="button" class="btn sm ' + (active ? "" : "primary") + '" id="p5BlockadeBtn" data-p5-blockade-active="' + (active ? "1" : "0") + '" data-p5-attacker="' + att + '">' +
          (active ? this.t("p5BlockadeLift") : this.t("p5BlockadeImpose")) + '</button>' +
      '</div>';
    }
    return '<div class="p5-blockade" id="p5BlockadeBox" data-p5-coastal="' + (coastal ? "1" : "0") + '">' +
      '<div class="sec-head">' + this.t("p5BlockadeTitle") + ' <span class="p4-badge" id="p5BlockadeCount">' + here.length + '</span></div>' +
      (here.length ? '<div class="p5-blk-list">' + rows + '</div>' : '<div class="p5-empty">' + this.t("p5NoBlockade") + '</div>') +
      action +
      '<div class="p5-blk-status" id="p5BlockadeStatus" role="status"></div>' +
    '</div>';
  }

  _bindP5Blockade(host, pid) {
    host.querySelector("#p5BlockadeAttackerSel")?.addEventListener("change", (e) => {
      this._p5BlockadeAttacker = Number(e.target.value);
      this.renderProvinceInspector();
    });
    host.querySelector("#p5BlockadeBtn")?.addEventListener("click", (e) => {
      const btn = e.currentTarget;
      const att = Number(btn.dataset.p5Attacker);
      const active = btn.dataset.p5BlockadeActive === "1";
      this.setProvinceBlockade(att, pid, !active);
    });
  }

  /** Verhaengt/hebt eine Seeblockade via sim_set_blockade und aktualisiert Karte & Inspektoren. */
  setProvinceBlockade(attackerNation, provinceId, active) {
    const rc = this.sim.setBlockade ? this.sim.setBlockade(attackerNation, provinceId, active) : -1;
    this.lastBlockadeAction = { attackerNation, provinceId, active: Boolean(active), rc, tick: this.sim.snapshot?.tick };
    if (rc === 0) {
      this.audio?.playSfx(active ? "blockadeImposed" : "blockadeLifted");
      this.viewport.loadSnapshot(this.sim.snapshot);
      this.viewport.syncBattlesFromMetrics(this.sim.metrics, this.sim.snapshot);
      this.updateLiveViews();
      const msg = (active ? this.t("p5BlockadeImposed") : this.t("p5BlockadeLifted")) + ": " +
        this.t("nationCol") + " #" + (Number(attackerNation) + 1) + " → " + this.t("provLabel") + " #" + provinceId;
      this.showToast(msg);
      this.addLog(msg, { provId: provinceId, kind: "world" });
    } else {
      this.renderProvinceInspector();
      const st = document.getElementById("p5BlockadeStatus");
      if (st) st.textContent = this.t("p5BlockadeErr") + " (" + rc + ")";
    }
    return rc;
  }

  // ------------------------------------------------------------------ Chunk 85: Phase 5 Nachschub, Kriegsmudigkeit, Demografie
  _p5NationsHtml() {
    const m = this.sim.metrics;
    if (!m) return "";
    const rows = [...(m.nations_summary || [])].sort((a, b) => a.id - b.id);
    const pct = (v) => this.fmtDec(Number(v ?? 0) * 100, 1) + " %";
    const signed = (v) => { const n = Number(v ?? 0); return (n > 0 ? "+" : "") + this.fmtDec(n, 2); };
    const natLabel = (n) => "#" + (Number(n) + 1);
    const blk = Array.isArray(m.blockades) ? m.blockades : [];
    const fr = Array.isArray(m.frontlines) ? m.frontlines : [];
    const mig = Array.isArray(m.migration_flows) ? m.migration_flows : [];
    const causes = { famine: "p5CauseFamine", war: "p5CauseWar", unrest: "p5CauseUnrest", boom: "p5CauseBoom" };
    const listOr = (items, emptyKey) => items.length ? '<div class="p5-mini-list">' + items.join("") + '</div>' : '<div class="p5-empty">' + this.t(emptyKey) + '</div>';
    return '<div class="p5-nations" id="p5NationsPanel">' +
      '<div class="sec-head">' + this.t("p5NationsTitle") + '</div>' +
      '<table class="data-table p5-nat-table" id="p5NationTable"><thead><tr>' +
        '<th>' + this.t("nationCol") + '</th><th title="' + this.t("p5SupplyHealth") + '">' + this.t("p5SupplyShort") + '</th>' +
        '<th title="' + this.t("p5WarExhaustion") + '">' + this.t("p5WarExShort") + '</th>' +
        '<th title="' + this.t("p5NetMigration") + '">' + this.t("p5NetMigShort") + '</th>' +
        '<th title="' + this.t("p5SkilledShare") + '">' + this.t("p5SkilledShort") + '</th>' +
      '</tr></thead><tbody>' +
      rows.map((n) => '<tr data-p5-nation="' + n.id + '">' +
        '<td><span class="swatch" style="background:' + this._nationColor(n.id) + '"></span>' + natLabel(n.id) + '</td>' +
        '<td data-p5-supply>' + pct(n.supply_health) + '</td>' +
        '<td data-p5-warex>' + pct(n.war_exhaustion) + '</td>' +
        '<td data-p5-netmig>' + signed(n.net_migration) + '</td>' +
        '<td data-p5-skilled>' + pct(n.skilled_share) + '</td>' +
      '</tr>').join("") +
      '</tbody></table>' +
      '<div class="p5-overview" id="p5BlockadesOverview"><div class="p5-ov-head">' + this.t("p5BlockadesList") + ' <span class="p4-badge">' + blk.length + '</span></div>' +
        listOr(blk.slice(0, 8).map((b) => '<div class="p5-mini-row" data-p5-blk="' + b.target_province + '">' + natLabel(b.attacker_nation) + ' → ' + this.t("provLabel") + ' #' + b.target_province + ' (' + natLabel(b.target_nation) + ') · ' +
          this.fmtDec(Number(b.intensity) * 100, 0) + ' % · ' + this.t("p5CutVolume") + ' ' + this.fmtDec(Number(b.cut_volume), 1) + ' · ' + this.fmtInt(Number(b.active_ticks)) + ' T</div>'), "p5NoBlockades") +
      '</div>' +
      '<div class="p5-overview" id="p5FrontlinesOverview"><div class="p5-ov-head">' + this.t("p5FrontlinesList") + ' <span class="p4-badge">' + fr.length + '</span></div>' +
        listOr(fr.slice(0, 8).map((f) => '<div class="p5-mini-row" data-p5-front="' + f.from_prov + '-' + f.to_prov + '">#' + f.from_prov + ' ↔ #' + f.to_prov + ' · ' + natLabel(f.nation_a) + ' / ' + natLabel(f.nation_b) + ' · ' +
          this.fmtDec(Number(f.intensity) * 100, 0) + ' % · ' + this.t("p5SupplyShort") + ' ' + this.fmtDec(Number(f.supply_a) * 100, 0) + ' % / ' + this.fmtDec(Number(f.supply_b) * 100, 0) + ' %</div>'), "p5NoFrontlines") +
      '</div>' +
      '<div class="p5-overview" id="p5MigrationOverview"><div class="p5-ov-head">' + this.t("p5MigrationList") + ' <span class="p4-badge">' + mig.length + '</span></div>' +
        listOr(mig.slice(0, 8).map((f) => '<div class="p5-mini-row" data-p5-mig="' + f.from_prov + '-' + f.to_prov + '">#' + f.from_prov + ' → #' + f.to_prov + ' · ' +
          this.fmtDec(Number(f.migrants), 2) + ' · ' + this.t(causes[f.cause] || "p5CauseUnrest") + '</div>'), "p5NoMigration") +
      '</div>' +
    '</div>';
  }

  /** Baut/erweitert einen Stadtbezirk in der Provinz (Phase 3 WASM sim_build_district). */
  buildProvinceDistrict(provinceId, districtType) {
    const pid = Number(provinceId), dt = Number(districtType);
    const rc = this.sim.buildDistrict(pid, dt);
    this.lastDistrictBuild = { provinceId: pid, districtType: dt, rc, tick: this.sim.snapshot?.tick };
    const spec = DISTRICT_TYPES[dt];
    if (rc === 0) {
      this.audio?.playSfx("districtBuilt");
      this.viewport.loadSnapshot(this.sim.snapshot);
      this.viewport.syncBattlesFromMetrics(this.sim.metrics, this.sim.snapshot);
      this.updateLiveViews();
      const det = this.sim.lastProvinceDetail || this.sim.getProvinceDetail(pid);
      const newLvl = det?.districts?.[spec.key] ?? 1;
      const dName = (this.t("districtNames") || {})[spec.key] || spec.key;
      const toastMsg = `${this.t("districtBuiltToast")}: ${dName} (${this.t("pdDistrictLevel")} ${newLvl}) · #${pid}`;
      this.showToast(toastMsg);
      this.addLog(toastMsg, {
        msgKey: "chronDistrictBuilt",
        msgParams: { prov: pid, districtKey: spec.key, level: newLvl },
        provId: pid,
        kind: "world",
      });
    } else if (rc === -4) {
      this.showToast(this.t("districtErrTreasury"));
    } else if (rc === -5) {
      this.showToast(this.t("districtErrLimit"));
    } else if (rc === -6) {
      this.showToast(this.t("districtErrCoastal"));
    } else {
      this.showToast(`${this.t("districtErrGeneric")} (${rc})`);
    }
    return rc;
  }

  _provinceTimeseriesHtml(pid) {
    const ph = this.sim.getProvinceHistory(pid);
    const n = ph.ticks.length;
    const pct = (v) => this.fmtDec(v * 100, 1) + " %";
    this.chartSpecs.pPop = { series: [{ label: this.t("popLabel"), color: "#5cc8ff", values: ph.pop }], ticks: ph.ticks, histLen: n };
    this.chartSpecs.pGdp = { series: [{ label: this.t("gdpLabel"), color: "#f5c542", values: ph.gdp }], ticks: ph.ticks, histLen: n };
    this.chartSpecs.pFood = { series: [{ label: this.t("foodPriceLabel"), color: "#8ee08e", values: ph.foodPrice }], ticks: ph.ticks, histLen: n, formatY: (v) => this.fmtDec(v, 2) };
    this.chartSpecs.pUnrest = { series: [
      { label: this.t("unrestLabel"), short: this.t("unrestLabel"), color: "#ff7b7b", values: ph.unrest },
      { label: this.t("prosperityLabel"), short: this.t("prosperityLabel"), color: "#c9a0ff", values: ph.prosperity, dash: [4, 3] },
    ], ticks: ph.ticks, histLen: n, formatY: pct };
    return '<div class="sec-head ts-sec">' + this.t("tsProvinceHeader") + '</div>' +
      '<div class="ts-scope" data-ts-scope="province">' + this.t("provLabel") + ' #' + pid + ' · ' + this.t("tsPoints") + ': <strong data-ts-count="province">' + n + '</strong> · ' + this.t("tsWindow") + '</div>' +
      this._exportBarHtml("province") +
      this._chartCard("pPop", this.t("popLabel"), [{ label: this.t("popLabel"), color: "#5cc8ff" }]) +
      this._chartCard("pGdp", this.t("gdpLabel"), [{ label: this.t("gdpLabel"), color: "#f5c542" }]) +
      this._chartCard("pFood", this.t("foodPriceLabel"), [{ label: this.t("foodPriceLabel"), color: "#8ee08e" }]) +
      this._chartCard("pUnrest", this.t("unrestLabel") + " & " + this.t("prosperityLabel"), [{ label: this.t("unrestLabel"), color: "#ff7b7b" }, { label: this.t("prosperityLabel"), color: "#c9a0ff", dash: true }]);
  }

  _exportBarHtml(scope) {
    return '<div class="ts-export" data-ts-export-bar="' + scope + '">' +
      '<span class="ts-export-label">' + this.t("tsExportLabel") + '</span>' +
      '<button class="btn sm" data-ts-export="csv" data-ts-export-scope="' + scope + '" title="' + this.t("tsExportCsvTip") + '">' + this.t("tsExportCsv") + '</button>' +
      '<button class="btn sm" data-ts-export="json" data-ts-export-scope="' + scope + '" title="' + this.t("tsExportJsonTip") + '">' + this.t("tsExportJson") + '</button>' +
      '</div>';
  }

  /** Aktuell angezeigte Zeitreihe eines Inspektor-Tabs als Export-Dokument. */
  timeseriesExportDoc(scope) {
    const hist = this.sim.history;
    const s = this.sim.snapshot;
    const base = { seed: this.sim.currentSeed(), tick: s ? s.tick : 0, year: s ? s.year : 0, history_capacity: 240 };
    if (scope === "nations") {
      const sel = this.selectedNation;
      if (sel === null) {
        return { scope, meta: { ...base, view: "world" }, columns: [
          { key: "pop", label: this.t("kpiPop") }, { key: "gdp", label: this.t("kpiGdp") }, { key: "gini", label: this.t("kpiGini") },
          { key: "unrest", label: this.t("unrestLabel") }, { key: "foodPrice", label: this.t("tsFoodPrice") }, { key: "trade", label: this.t("kpiTrade") },
        ], rows: hist.map((h) => ({ tick: h.tick, year: h.year, pop: h.pop, gdp: h.gdp, gini: h.gini, unrest: h.unrest, foodPrice: h.foodPrice, trade: h.trade })) };
      }
      const g = (h, f) => h.nations?.[sel]?.[f];
      return { scope, meta: { ...base, view: "nation", nation_id: sel, nation_label: "#" + (sel + 1) }, columns: [
        { key: "pop", label: this.t("popLabel") }, { key: "gdp", label: this.t("gdpLabel") }, { key: "gini", label: this.t("kpiGini") },
        { key: "inflation", label: this.t("inflCol") }, { key: "unrest", label: this.t("unrestLabel") }, { key: "foodPrice", label: this.t("foodPriceLabel") }, { key: "trade", label: this.t("kpiTrade") },
      ], rows: hist.map((h) => ({ tick: h.tick, year: h.year, pop: g(h, "pop"), gdp: g(h, "gdp"), gini: g(h, "gini"), inflation: g(h, "inflation"), unrest: g(h, "unrest"), foodPrice: g(h, "foodPrice"), trade: g(h, "trade") })) };
    }
    if (scope === "province") {
      const pid = this.viewport.selectedProv;
      if (pid === null || pid === undefined || !s?.provinces?.[pid]) return { scope, meta: { ...base, province_id: null }, columns: PROVINCE_METRICS.map((m) => ({ key: m })), rows: [] };
      const ph = this.sim.getProvinceHistory(pid);
      return { scope, meta: { ...base, province_id: pid, owner_id: s.provinces[pid].owner }, columns: [
        { key: "pop", label: this.t("popLabel") }, { key: "gdp", label: this.t("gdpLabel") }, { key: "foodPrice", label: this.t("foodPriceLabel") },
        { key: "prosperity", label: this.t("prosperityLabel") }, { key: "unrest", label: this.t("unrestLabel") },
      ], rows: ph.ticks.map((tk, i) => ({ tick: tk, year: ph.years[i], pop: ph.pop[i], gdp: ph.gdp[i], foodPrice: ph.foodPrice[i], prosperity: ph.prosperity[i], unrest: ph.unrest[i] })) };
    }
    return { scope: "markets", meta: { ...base, view: "world" }, columns: [
      { key: "pop", label: this.t("kpiPop") }, { key: "gdp", label: this.t("kpiGdp") }, { key: "trade", label: this.t("kpiTrade") },
      { key: "foodPrice", label: this.t("tsFoodPrice") }, { key: "priceIndex", label: this.t("tsPriceIndex") },
      { key: "gini", label: this.t("kpiGini") }, { key: "unrest", label: this.t("kpiUnrest") },
    ], rows: hist.map((h) => ({ tick: h.tick, year: h.year, pop: h.pop, gdp: h.gdp, trade: h.trade, foodPrice: h.foodPrice, priceIndex: h.priceIndex, gini: h.gini, unrest: h.unrest })) };
  }

  /** Baut den Export (ohne Download) — für Tests. */
  buildTimeseriesExport(scope, format) {
    const doc = this.timeseriesExportDoc(scope);
    const text = format === "csv" ? buildTimeseriesCsv(doc) : buildTimeseriesJson(doc);
    let extra = "t" + (doc.meta.tick ?? 0);
    if (scope === "nations") extra = (doc.meta.view === "nation" ? "nation" + (doc.meta.nation_id + 1) : "world") + "_" + extra;
    if (scope === "province" && doc.meta.province_id !== null) extra = "p" + doc.meta.province_id + "_" + extra;
    return { text, filename: timeseriesFileName(scope, format === "csv" ? "csv" : "json", extra), rows: doc.rows.length, scope, format };
  }

  exportTimeseries(scope, format) {
    const res = this.buildTimeseriesExport(scope, format);
    const blob = new Blob([res.text], { type: format === "csv" ? "text/csv;charset=utf-8" : "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = res.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.lastTimeseriesExport = res;
    this.showToast(`${this.t("tsExportedToast")} ${res.filename}`);
    return res;
  }

  // ------------------------------------------------ Live-Zeitreihen (Chunk 64)
  _chartCard(id, title, legend) {
    const legendHtml = legend.map((l) => '<span class="ts-legend-item"><i style="background:' + l.color + (l.dash ? ';opacity:.75' : '') + '"></i>' + l.label + '</span>').join("");
    return '<div class="ts-card" data-ts-card="' + id + '">' +
      '<div class="ts-head"><span class="ts-title">' + title + '</span><span class="ts-now" data-ts-now="' + id + '"></span></div>' +
      '<canvas class="ts-chart" data-ts-chart="' + id + '" height="112"></canvas>' +
      '<div class="ts-legend">' + legendHtml + '</div>' +
      '</div>';
  }

  _fmtCompact(v) {
    const a = Math.abs(v);
    if (a >= 1e6) return this.fmtDec(v / 1e6, 2) + " M";
    if (a >= 1e4) return this.fmtDec(v / 1e3, 1) + " k";
    if (a >= 100) return this.fmtInt(v);
    return this.fmtDec(v, a >= 10 ? 1 : 2);
  }

  _bindChartHover(host) {
    host.querySelectorAll("canvas[data-ts-chart]").forEach((cv) => {
      cv.addEventListener("mousemove", (e) => {
        const rect = cv.getBoundingClientRect();
        const idx = indexAtPointer(cv, e.clientX - rect.left);
        if (this.chartHover[cv.dataset.tsChart] !== idx) {
          this.chartHover[cv.dataset.tsChart] = idx;
          this._drawCharts(host);
        }
      });
      cv.addEventListener("mouseleave", () => {
        delete this.chartHover[cv.dataset.tsChart];
        this._drawCharts(host);
      });
    });
    host.querySelectorAll("[data-nation]").forEach((el) => {
      el.addEventListener("click", () => {
        const v = el.dataset.nation;
        this.selectedNation = v === "world" ? null : Number(v);
        if (v !== "world" && el.classList.contains("nation-row")) this.activeNation = Number(v);
        // Chunk 79: Klick auf eine Nation hebt ihre Handelsfluss-Boegen hervor
        this.phase4?.setHighlightNation(v === "world" ? null : Number(v));
        this.renderNationsTab();
        this.renderEconomyTab();
      });
    });
  }

  _drawCharts(host) {
    const hist = this.sim.history;
    const ticks = hist.map((h) => h.tick);
    host.querySelectorAll("canvas[data-ts-chart]").forEach((cv) => {
      const id = cv.dataset.tsChart;
      const spec = this.chartSpecs[id];
      if (!spec) return;
      const hi = this.chartHover[id];
      const specTicks = spec.ticks || ticks;
      const specLen = spec.ticks ? spec.histLen : hist.length;
      drawTimeSeries(cv, {
        series: spec.series,
        ticks: specTicks,
        hoverIndex: Number.isInteger(hi) ? hi : -1,
        emptyText: this.t("tsEmpty"),
        formatY: spec.formatY || ((v) => this._fmtCompact(v)),
        formatX: (t) => String(t),
        xLabel: this.t("tick"),
      });
      const nowEl = host.querySelector('[data-ts-now="' + id + '"]');
      if (nowEl) {
        const idx = Number.isInteger(hi) && hi >= 0 && hi < specLen ? hi : specLen - 1;
        nowEl.textContent = idx >= 0
          ? spec.series.map((sr) => (spec.series.length > 1 ? (sr.short || sr.label) + " " : "") + (spec.formatY || ((v) => this._fmtCompact(v)))(sr.values[idx])).join(" · ") +
            "  (" + this.t("tick") + " " + specTicks[idx] + ")"
          : "";
      }
    });
  }

  _brighten(rgb) {
    const m = /rgb\((\d+),(\d+),(\d+)\)/.exec(rgb);
    if (!m) return "#f5c542";
    let [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 150) { const k = 150 / Math.max(1, lum); r = Math.min(255, r * k + 30); g = Math.min(255, g * k + 30); b = Math.min(255, b * k + 30); }
    return "rgb(" + Math.round(r) + "," + Math.round(g) + "," + Math.round(b) + ")";
  }

  _nationColor(id) {
    const nat = this.sim.snapshot?.nations?.[id];
    return nat ? "rgb(" + nat.color.join(",") + ")" : "#999";
  }

  renderNationsTab() {
    const host = document.getElementById("pane-nations");
    const s = this.sim.snapshot;
    const m = this.sim.metrics;
    if (!s || !m) return;
    const rows = [...(m.nations_summary || [])].sort((a, b) => b.gdp - a.gdp);
    if (this.selectedNation !== null && !rows.some((n) => n.id === this.selectedNation)) this.selectedNation = null;
    const hist = this.sim.history;
    const sel = this.selectedNation;
    const natSeries = (field) => hist.map((h) => (sel === null ? NaN : (h.nations?.[sel]?.[field] ?? NaN)));
    const worldSeries = (field) => hist.map((h) => h[field]);
    const selLabel = sel === null ? this.t("tsWorld") : this.t("nationCol") + " #" + (sel + 1);
    const selColor = sel === null ? "#f5c542" : this._nationColor(sel);

    // Nations- und Weltwerte liegen auf sehr unterschiedlichen Skalen -> getrennte Ansicht statt Überlagerung
    const mk = (field) => sel === null
      ? [{ label: this.t("tsWorld"), short: this.t("tsWorld"), color: "#f5c542", values: worldSeries(field) }]
      : [{ label: selLabel, short: selLabel, color: this._brighten(selColor), values: natSeries(field), width: 2.2 }];
    const legendFor = (field) => mk(field).map((x) => ({ label: x.label, color: x.color, dash: x.dash }));
    this.chartSpecs.nGdp = { series: mk("gdp") };
    this.chartSpecs.nPop = { series: mk("pop") };
    this.chartSpecs.nGini = { series: mk("gini"), formatY: (v) => this.fmtDec(v, 3) };
    this.chartSpecs.nUnrest = { series: mk("unrest"), formatY: (v) => this.fmtDec(v * 100, 1) + " %" };

    const chips = ['<button class="ts-chip ' + (sel === null ? "active" : "") + '" data-nation="world">' + this.t("tsWorld") + '</button>']
      .concat([...rows].sort((a, b) => a.id - b.id).map((n) =>
        '<button class="ts-chip ' + (sel === n.id ? "active" : "") + '" data-nation="' + n.id + '"><span class="swatch" style="background:' + this._nationColor(n.id) + '"></span>#' + (n.id + 1) + '</button>')).join("");

    host.innerHTML =
      '<div class="war-banner">' + (m.wars_active > 0 ? m.wars_active + " " + this.t("warsActive") : this.t("noWars")) + " · " + s.armyCount + " " + this.t("armiesCount") + " · " + s.fleetCount + " " + this.t("fleetsCount") + '</div>' +
      '<table class="data-table"><thead><tr>' +
        '<th>' + this.t("nationCol") + '</th><th>' + this.t("provCol") + '</th><th>' + this.t("popCol") + '</th><th>' + this.t("gdpCol") + '</th><th>' + this.t("inflCol") + '</th>' +
      '</tr></thead><tbody>' +
      rows.map((n) => '<tr class="nation-row ' + (sel === n.id ? "selected" : "") + '" data-nation="' + n.id + '" title="' + this.t("tsSelectNation") + '">' +
          '<td><span class="swatch" style="background:' + this._nationColor(n.id) + '"></span>#' + (n.id + 1) + '</td>' +
          '<td>' + n.provinces + '</td>' +
          '<td>' + this.fmtInt(n.pop) + '</td>' +
          '<td>' + this.fmtInt(n.gdp) + '</td>' +
          '<td>' + this.fmtDec(n.inflation * 100, 1) + '%</td>' +
        '</tr>').join("") +
      '</tbody></table>' +
      '<div class="sec-head ts-sec">' + this.t("tsNationsHeader") + '</div>' +
      '<div class="ts-chips">' + chips + '</div>' +
      this._exportBarHtml("nations") +
      '<div class="ts-scope" data-ts-scope="nations">' + this.t("tsScope") + ": <strong>" + selLabel + "</strong> · " + this.t("tsPoints") + ': <strong data-ts-count="nations">' + hist.length + '</strong></div>' +
      this._chartCard("nGdp", this.t("kpiGdp"), legendFor("gdp")) +
      this._chartCard("nPop", this.t("kpiPop"), legendFor("pop")) +
      this._chartCard("nGini", this.t("kpiGini"), legendFor("gini")) +
      this._chartCard("nUnrest", this.t("unrestLabel"), legendFor("unrest")) +
      this._activeNationPanelHtml() +
      (this.phase6Politics ? this.phase6Politics.nationsPoliticsHtml() : "") +
      (this.phase7World ? this.phase7World.nationsHtml() : "") +
      (this.phase4 ? this.phase4.nationsInspectorHtml() : "") +
      this._p5NationsHtml();
    this.phase4?.bindTradeInspector(host);
    this._bindChartHover(host);
    this._drawCharts(host);
    this._bindActiveNationPanel(host);
    this.phase6Politics?.bindNationsPolitics(host);
    this.phase7World?.bindNations(host);
  }

  renderEconomyTab() {
    const host = document.getElementById("pane-economy");
    const s = this.sim.snapshot;
    const m = this.sim.metrics;
    if (!s || !m) return;

    const hist = this.sim.history;
    const col = (field) => hist.map((h) => h[field]);

    this.chartSpecs.eGdp = { series: [{ label: this.t("kpiGdp"), color: "#f5c542", values: col("gdp") }] };
    this.chartSpecs.ePop = { series: [{ label: this.t("kpiPop"), color: "#5cc8ff", values: col("pop") }] };
    this.chartSpecs.eFood = { series: [
      { label: this.t("tsFoodPrice"), short: this.t("tsFoodPrice"), color: "#8ee08e", values: col("foodPrice") },
      { label: this.t("tsPriceIndex"), short: this.t("tsPriceIndex"), color: "#d59cff", values: col("priceIndex"), dash: [4, 3] },
    ], formatY: (v) => this.fmtDec(v, 2) };
    this.chartSpecs.eTrade = { series: [{ label: this.t("kpiTrade"), color: "#ffb25c", values: col("trade") }] };
    this.chartSpecs.eGini = { series: [
      { label: this.t("kpiGini"), short: "Gini", color: "#ff7b7b", values: col("gini") },
      { label: this.t("kpiUnrest"), short: this.t("unrestLabel"), color: "#c9a0ff", values: col("unrest"), dash: [4, 3] },
    ], formatY: (v) => this.fmtDec(v, 2) };

    host.innerHTML =
      '<div class="kpi-grid">' +
        '<div class="kpi"><span>' + this.t("kpiPop") + '</span><strong>' + this.fmtInt(s.worldPop) + '</strong></div>' +
        '<div class="kpi"><span>' + this.t("kpiGdp") + '</span><strong>' + this.fmtInt(s.worldGdp) + '</strong></div>' +
        '<div class="kpi" data-kpi="real_gdp"><span>' + this.t("kpiRealGdp") + '</span><strong>' + this.fmtInt(m.real_gdp ?? s.worldGdp) + '</strong></div>' +
        '<div class="kpi"><span>' + this.t("kpiTrade") + '</span><strong>' + this.fmtInt(s.tradeVol) + '</strong></div>' +
        '<div class="kpi"><span>' + this.t("kpiGini") + '</span><strong>' + this.fmtDec(s.gini, 3) + '</strong></div>' +
        '<div class="kpi"><span>' + this.t("kpiInfl") + '</span><strong>' + this.fmtDec(s.inflation * 100, 2) + ' %</strong></div>' +
        '<div class="kpi"><span>' + this.t("kpiUnrest") + '</span><strong>' + this.fmtDec(s.avgUnrest * 100, 1) + ' %</strong></div>' +
      '</div>' +
      '<div class="sec-head">' + this.t("tsMarketsHeader") + '</div>' +
      this._exportBarHtml("markets") +
      '<div class="ts-scope" data-ts-scope="markets">' + this.t("tsPoints") + ': <strong data-ts-count="markets">' + hist.length + '</strong> · ' + this.t("tsWindow") + ' · ' + this.t("tsHoverHint") + '</div>' +
      this._chartCard("eGdp", this.t("kpiGdp"), [{ label: this.t("kpiGdp"), color: "#f5c542" }]) +
      this._chartCard("ePop", this.t("kpiPop"), [{ label: this.t("kpiPop"), color: "#5cc8ff" }]) +
      this._chartCard("eFood", this.t("tsFoodPrice"), [{ label: this.t("tsFoodPrice"), color: "#8ee08e" }, { label: this.t("tsPriceIndex"), color: "#d59cff", dash: true }]) +
      this._chartCard("eTrade", this.t("kpiTrade"), [{ label: this.t("kpiTrade"), color: "#ffb25c" }]) +
      this._chartCard("eGini", this.t("kpiGini") + " & " + this.t("kpiUnrest"), [{ label: this.t("kpiGini"), color: "#ff7b7b" }, { label: this.t("kpiUnrest"), color: "#c9a0ff", dash: true }]) +
      this._marketsHtml(s) +
      (this.phase4 ? this.phase4.tradeInspectorHtml() : "") +
      (this.phase6Politics ? this.phase6Politics.worldEcologyHtml() : "") +
      (this.phase8Economy ? this.phase8Economy.economyHtml() : "");
    this.phase4?.bindTradeInspector(host);
    this.phase8Economy?.bind(host);
    this._bindChartHover(host);
    this._drawCharts(host);
    this.phase6Politics?.bindWorldEcology(host);
    this._bindMarketsControls(host);
  }

  _chronicleLine(e) {
    const yrPrefix = this.lang === "en" ? "Y" : "J";
    const p = e.msgParams || {};
    let body;
    switch (e.msgKey) {
      case "chronicleCrisisEntry": {
        const kinds = (p.crisisKinds || []).map((k) => this.t(k === "famine" ? "famineTag" : "plagueTag"));
        body = `${this.t("chronicleCrisisNew")}: ${kinds.join(" & ")} — ${this.t("provLabel")} #${p.prov}`;
        break;
      }
      case "chronicleEpochEntry": {
        const epochs = this.t("epochNames") || [];
        const epName = epochs[Math.min(Number(p.epoch) || 0, epochs.length - 1)] || String(p.epoch ?? "");
        const ids = (p.nationIds || []).map((i) => "#" + (i + 1)).join(", ");
        body = `${this.t("chronicleEpochMilestone")}: ${epName} (${ids})`;
        break;
      }
      case "chronicleLawEntry": {
        const catLabel = (this.t("lawCategories") || {})[p.catKey] || p.catKey;
        const valLabel = (this.t("lawValues") || {})[p.valKey] || p.valKey;
        body = `${this.t("lawChangedToast")}: ${this.t("nationCol")} #${Number(p.nationId) + 1} · ${catLabel} → ${valLabel}`;
        break;
      }
      case "chronicleDipEntry": {
        const actLabel = (this.t("dipActions") || {})[p.actionName] || p.actionName;
        body = `${this.t("dipActionDoneToast")}: #${Number(p.nationA) + 1} ↔ #${Number(p.nationB) + 1} · ${actLabel}`;
        break;
      }
      case "chronicleP4Edit": {
        const fk = { elevation: "p4Elevation", biome: "p4Biome", owner: "p4Owner", population: "p4Population", fertility: "p4Fertility", unrest: "p4Unrest" }[p.field] || p.field;
        body = `${this.t("p4LogEdit")}: ${this.t(fk)} · ${p.count} × ${this.t("p4EditorSel")}${p.count === 1 && p.prov !== null && p.prov !== undefined ? " #" + p.prov : ""}`;
        break;
      }
      case "chronicleP4Event": {
        const ek = { bumper_harvest: "p4EvHarvest", plague_outbreak: "p4EvPlague", trade_boom: "p4EvBoom", financial_panic: "p4EvPanic", tech_breakthrough: "p4EvTech" }[p.event] || p.event;
        const tgt = p.targetKind === "nation" ? `${this.t("nationCol")} #${Number(p.target) + 1}` : `${this.t("p4EditorSel")} #${p.target}`;
        body = `${this.t("p4LogEvent")}: ${this.t(ek)} → ${tgt}`;
        break;
      }
      case "chronicleP4Bookmark": {
        body = `${this.t("p4LogBookmark")} ${p.n}`;
        break;
      }
      case "chronicleLayoutEntry": {
        body = `${this.t("layoutLogPrefix")}: ${this.t(p.presetKey)}`;
        break;
      }
      case "chroniclePresetEntry": {
        const lbl = p.labelKey ? this.t(p.labelKey) : (p.label || "");
        body = `${this.t("presetsLabel")}: ${lbl}`;
        break;
      }
      case "chronicleRebuildEntry": {
        body = `${this.t("rebuiltToast")} (Seed ${p.seed})`;
        break;
      }
      case "chronicleWorldGenEntry": {
        body = `${this.t("rebuiltToast")}: ${p.topology}, Seed ${p.seed}`;
        break;
      }
      case "chronicleSaveEntry": {
        body = `${this.t("saveLogPrefix")}: ${p.fileName}`;
        break;
      }
      case "chronicleLoadEntry": {
        const scName = this.lang === "en" ? (p.titleEn || p.name) : (p.titleDe || p.name);
        if (p.restoredTick > 0) {
          const histSuffix = p.historyRestored
            ? " · " + this.t("historyRestoredLog")
            : (p.historyRecorded ? " · " + this.t("historyRecordedLog") : "");
          body = `${this.t("loadLogPrefix")}: ${scName} · ${this.t("restoredToast")} ${p.restoredTick}${histSuffix}`;
        } else {
          body = `${this.t("loadLogPrefix")}: ${scName}`;
        }
        break;
      }
      default: {
        body = e.msgKey ? this.t(e.msgKey) : (e.msg ?? "");
        if (e.msgKey && e.msgParams) {
          const dName = p.districtKey ? ((this.t("districtNames") || {})[p.districtKey] || p.districtKey) : "";
          body = body
            .replace("{district}", dName)
            .replace("{level}", String(p.level ?? ""))
            .replace("{prov}", String(p.prov ?? ""));
        }
        break;
      }
    }
    return e.time ? `[${e.time} · ${yrPrefix}${e.year ?? 0}] ${body}` : e.text;
  }

  renderChronicle() {
    const el = document.getElementById("chronicleList");
    if (!el) return;
    el.innerHTML = this.chronicle.map((e) => {
      const prov = e.provId !== null && e.provId !== undefined;
      return `<div class="log-line${prov ? " has-prov" : ""}" data-chron-kind="${e.kind}"${prov ? ` data-focus-prov="${e.provId}" data-focus-select="0" title="${this.t("chronicleJumpTip")}"` : ""}>${this._esc(this._chronicleLine(e))}${this._chronicleJumpHtml(e.provId)}</div>`;
    }).join("");
  }
  // ------------------------------------------------ Chunk 66: Layout-Presets & Fokus-Klicks
  _bindLayoutPresets() {
    const sel = document.getElementById("layoutPresetSelect");
    if (!sel) return;
    sel.addEventListener("change", () => this.applyLayoutPreset(sel.value, { log: true }));
    this._syncLayoutPresetSelect();
  }

  /** Delegierte Klicks auf Elemente mit data-focus-prov (Chronik unten, Welt-Tab, Handelsrouten). */
  _bindFocusClicks() {
    document.body.addEventListener("click", (e) => {
      const el = e.target.closest?.("[data-focus-prov]");
      if (!el) return;
      const pid = Number(el.dataset.focusProv);
      const select = el.dataset.focusSelect === "1";
      this.focusProvince(pid, { select, source: el.dataset.focusSource || "chronicle" });
    });
  }

  // ------------------------------------------------ Chunk 66: Krisen- & Epochen-Meilensteine in der Chronik
  _detectWorldMilestones(s) {
    if (!s) return;
    if (this._lastWorldLogTick !== null && s.tick < this._lastWorldLogTick) {
      // Simulation zurückgesetzt (neue Welt / Szenario ohne Fortschritt)
      this._knownCrises = new Set();
      this._knownEpochs = new Set();
    }
    this._lastWorldLogTick = s.tick;
    const epochs = this.t("epochNames");
    const crises = (s.provinces || []).filter((p) => p.hasFamine || p.hasPlague);
    const current = new Set(crises.map((p) => p.id));
    for (const p of crises) {
      if (this._knownCrises.has(p.id)) continue;
      const crisisKinds = [];
      const kinds = [];
      if (p.hasFamine) { crisisKinds.push("famine"); kinds.push(this.t("famineTag")); }
      if (p.hasPlague) { crisisKinds.push("plague"); kinds.push(this.t("plagueTag")); }
      this.addLog(`${this.t("chronicleCrisisNew")}: ${kinds.join(" & ")} — ${this.t("provLabel")} #${p.id}`, { provId: p.id, kind: "world", msgKey: "chronicleCrisisEntry", msgParams: { crisisKinds, prov: p.id } });
    }
    this._knownCrises = current;
    const byEpoch = new Map();
    for (const n of s.nations || []) {
      const ep = Number(n.epoch) || 0;
      if (!byEpoch.has(ep)) byEpoch.set(ep, []);
      byEpoch.get(ep).push(n.id);
    }
    for (const [ep, ids] of [...byEpoch.entries()].sort((a, b) => a[0] - b[0])) {
      if (ep <= 0 || this._knownEpochs.has(ep)) continue;
      this._knownEpochs.add(ep);
      if (this._milestoneTick === null) continue; // Ausgangszustand nur merken, nicht melden
      const name = epochs[Math.min(ep, epochs.length - 1)] || String(ep);
      this.addLog(`${this.t("chronicleEpochMilestone")}: ${name} (${ids.map((i) => "#" + (i + 1)).join(", ")})`, { kind: "world", msgKey: "chronicleEpochEntry", msgParams: { epoch: ep, nationIds: ids } });
    }
    if (this._milestoneTick === null) this._milestoneTick = s.tick;
  }

  _goodsKeys() {
    const keys = Object.keys(this.sim.metrics?.avg_prices || {});
    return keys.length === 12 ? keys : GOODS_ORDER;
  }

  _goodName(key) {
    const labels = this.t("goods") || {};
    return labels[key] || key;
  }

  /** Aggregation je Gut aus den aktiven Handelsrouten des Snapshots. */
  _goodsStats(s) {
    const keys = this._goodsKeys();
    const prices = this.sim.metrics?.avg_prices || {};
    const stats = keys.map((k) => ({ key: k, price: Number(prices[k]) || 0, routes: 0, volume: 0, value: 0 }));
    for (const r of s.routes || []) {
      const st = stats[r.goodId];
      if (!st) continue;
      st.routes += 1;
      st.volume += Number(r.volume) || 0;
      st.value += Number(r.value) || 0;
    }
    return stats;
  }

  _filteredRoutes(s) {
    const f = this.routeFilter;
    const keys = this._goodsKeys();
    let list = (s.routes || []).map((r, i) => ({ ...r, idx: i }));
    if (f.good !== "all") {
      const gi = keys.indexOf(f.good);
      list = list.filter((r) => r.goodId === gi);
    }
    if (f.mode === "land") list = list.filter((r) => !r.isSea);
    else if (f.mode === "sea") list = list.filter((r) => r.isSea);
    const field = f.sort === "volume" ? "volume" : "value";
    list.sort((a, b) => (b[field] - a[field]) || (a.idx - b.idx));
    return list;
  }

  _marketsHtml(s) {
    const keys = this._goodsKeys();
    const stats = this._goodsStats(s);
    const f = this.routeFilter;
    const maxP = Math.max(1e-9, ...stats.map((g) => g.price));
    const goodsRows = stats.map((g, i) => {
      const pct = Math.min(100, (g.price / maxP) * 100);
      const active = f.good === g.key;
      return '<tr class="good-row good-tr' + (active ? " active" : "") + '" data-good-filter="' + g.key + '" data-good-id="' + i + '" title="' + this._esc(this.t("goodsFilterHint")) + '">' +
        '<td class="good-name"><span class="good-dot" style="opacity:' + (0.35 + 0.65 * pct / 100).toFixed(2) + '"></span>' + this._esc(this._goodName(g.key)) +
          '</td>' +
        '<td class="good-val">' + this.fmtDec(g.price, 2) + '</td>' +
        '<td>' + g.routes + '</td>' +
        '<td>' + this.fmtInt(g.volume) + '</td>' +
        '<td>' + this.fmtInt(g.value) + '</td>' +
      '</tr>';
    }).join("");

    const all = this._filteredRoutes(s);
    const shown = all.slice(0, ROUTES_TABLE_LIMIT);
    const goodOpts = ['<option value="all"' + (f.good === "all" ? " selected" : "") + '>' + this.t("routesAllGoods") + '</option>']
      .concat(keys.map((k) => '<option value="' + k + '"' + (f.good === k ? " selected" : "") + '>' + this._esc(this._goodName(k)) + '</option>')).join("");
    const pill = (mode, key) => '<button class="mode-pill' + (f.mode === mode ? " active" : "") + '" data-route-mode="' + mode + '">' + this.t(key) + '</button>';
    const rows = shown.map((r) => {
      const gk = keys[r.goodId] || String(r.goodId);
      return '<tr class="route-row" data-route-idx="' + r.idx + '" data-route-from="' + r.fromProv + '" data-route-to="' + r.toProv + '" data-route-good="' + r.goodId + '" data-route-sea="' + (r.isSea ? 1 : 0) + '" title="' + this._esc(this.t("routeRowTip")) + '">' +
        '<td class="route-from">#' + r.fromProv + '</td>' +
        '<td class="route-arrow">→ #' + r.toProv + '</td>' +
        '<td><span class="good-badge">' + this._esc(this._goodName(gk)) + '</span></td>' +
        '<td class="route-mode" title="' + this._esc(this.t(r.isSea ? "routeSea" : "routeLand")) + '">' + (r.isSea ? "⛵" : '<span class="land-ico" aria-hidden="true"></span>') + '</td>' +
        '<td>' + this.fmtDec(r.volume, 1) + '</td>' +
        '<td>' + this.fmtInt(r.value) + '</td>' +
      '</tr>';
    }).join("");

    return '<div class="sec-head goods-head">' + this.t("goodsTableHeader") + '</div>' +
      '<table class="data-table goods-table" id="goodsTable"><thead><tr>' +
        '<th>' + this.t("goodColName") + '</th><th>' + this.t("goodColPrice") + '</th><th>' + this.t("goodColRoutes") + '</th><th>' + this.t("goodColVolume") + '</th><th>' + this.t("goodColValue") + '</th>' +
      '</tr></thead><tbody>' + goodsRows + '</tbody></table>' +
      this._goodsBalanceHtml() +
      '<div class="sec-head routes-head">' + this.t("routesHeader") + ' <span class="count-badge" id="routesMatchBadge" data-match-count="' + all.length + '">' + shown.length + ' ' + this.t("routesShown") + ' / ' + all.length + '</span></div>' +
      '<div class="route-filters" id="routeFilters">' +
        '<label class="rf-field"><span>' + this.t("routesFilterGood") + '</span><select id="routeGoodFilter" class="rf-select">' + goodOpts + '</select></label>' +
        '<div class="mode-pills" id="routeModePills">' + pill("all", "routesModeAll") + pill("land", "routesModeLand") + pill("sea", "routesModeSea") + '</div>' +
        '<label class="rf-field"><span>' + this.t("routesSortLabel") + '</span><select id="routeSortSelect" class="rf-select">' +
          '<option value="value"' + (f.sort === "value" ? " selected" : "") + '>' + this.t("routesSortValue") + '</option>' +
          '<option value="volume"' + (f.sort === "volume" ? " selected" : "") + '>' + this.t("routesSortVolume") + '</option>' +
        '</select></label>' +
      '</div>' +
      (shown.length
        ? '<div class="routes-scroll"><table class="data-table routes-table" id="routesTable"><thead><tr>' +
            '<th>' + this.t("routeColFrom") + '</th><th>' + this.t("routeColTo") + '</th><th>' + this.t("routeColGood") + '</th><th>' + this.t("routeColMode") + '</th><th>' + this.t("routeColVolume") + '</th><th>' + this.t("routeColValue") + '</th>' +
          '</tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty-note sm" id="routesEmpty">' + this.t("routesNone") + '</div>');
  }

  _bindMarketsControls(host) {
    const rerender = () => this.renderEconomyTab();
    host.querySelectorAll("[data-good-filter]").forEach((tr) => {
      tr.addEventListener("click", () => {
        const k = tr.dataset.goodFilter;
        this.routeFilter.good = this.routeFilter.good === k ? "all" : k;
        rerender();
      });
    });
    host.querySelector("#routeGoodFilter")?.addEventListener("change", (e) => { this.routeFilter.good = e.target.value; rerender(); });
    host.querySelector("#routeSortSelect")?.addEventListener("change", (e) => { this.routeFilter.sort = e.target.value === "volume" ? "volume" : "value"; rerender(); });
    host.querySelectorAll("[data-route-mode]").forEach((b) => {
      b.addEventListener("click", () => { this.routeFilter.mode = b.dataset.routeMode; rerender(); });
    });
    host.querySelectorAll("tr.route-row").forEach((tr) => {
      tr.addEventListener("click", () => {
        const from = Number(tr.dataset.routeFrom);
        const keepTab = this.activeInspectorTab;
        const p = this.focusProvince(from, { select: false, source: "route" });
        if (p) {
          this.lastRouteFocus = { fromProv: from, toProv: Number(tr.dataset.routeTo), goodId: Number(tr.dataset.routeGood) };
          host.querySelectorAll("tr.route-row.focused").forEach((x) => x.classList.remove("focused"));
          tr.classList.add("focused");
          if (this.activeInspectorTab !== keepTab) this.selectInspectorTab(keepTab);
        }
      });
    });
  }

  // ------------------------------------------------ Chunk 66: Welt-Tab (Welt & Epochen, Krisen, Militär, Chronik)
  renderWorldTab() {
    const host = document.getElementById("pane-world");
    const s = this.sim.snapshot;
    if (!host || !s) return;
    const m = this.sim.metrics || {};
    const epochNames = this.t("epochNames");
    const nations = s.nations || [];
    const activeNations = nations.filter((n) => (s.provinces || []).some((p) => p.owner === n.id)).length || nations.length;
    const crises = (s.provinces || []).filter((p) => p.hasFamine || p.hasPlague);
    const epochCounts = [0, 0, 0, 0];
    for (const n of nations) epochCounts[Math.min(3, Math.max(0, Number(n.epoch) || 0))] += 1;
    const epochChips = epochCounts.map((c, i) => '<span class="epoch-chip' + (c ? " has" : "") + '" data-epoch-count="' + i + '">' + this._esc(epochNames[i]) + ': <strong>' + c + '</strong></span>').join("");

    const crisisRows = crises.slice(0, 40).map((p) => {
      const tags = [];
      if (p.hasFamine) tags.push('<span class="tag danger">' + this.t("famineTag") + '</span>');
      if (p.hasPlague) tags.push('<span class="tag danger plague">' + this.t("plagueTag") + '</span>');
      return '<div class="crisis-row" data-crisis-prov="' + p.id + '" data-focus-prov="' + p.id + '" data-focus-select="1" data-focus-source="crisis" title="' + this._esc(this.t("crisisRowTip")) + '">' +
        '<span class="cr-prov">' + this.t("provLabel") + ' #' + p.id + '</span>' +
        '<span class="cr-owner"><span class="swatch" style="background:' + this._nationColor(p.owner) + '"></span>#' + (p.owner + 1) + '</span>' +
        '<span class="cr-tags">' + tags.join("") + '</span>' +
        '<span class="cr-pop">' + this.fmtInt(p.pop) + '</span>' +
      '</div>';
    }).join("");

    const units = [];
    for (const a of s.armies || []) units.push({ kind: "army", id: a.id, owner: a.owner, provId: a.provId, strength: a.strength, supply: a.supplyPct });
    for (const fl of s.fleets || []) units.push({ kind: "fleet", id: fl.id, owner: fl.owner, provId: fl.provId, strength: fl.ships, supply: fl.supplyPct });
    const unitRows = units.map((u) => '<tr class="unit-row" data-unit-kind="' + u.kind + '" data-unit-id="' + u.id + '" data-focus-prov="' + u.provId + '" data-focus-select="1" data-focus-source="unit" title="' + this._esc(this.t("unitRowTip")) + '">' +
        '<td>' + (u.kind === "army" ? "⚔ " : "⛵ ") + this.t(u.kind === "army" ? "unitArmy" : "unitFleet") + ' ' + u.id + '</td>' +
        '<td><span class="realm-badge" style="border-color:' + this._nationColor(u.owner) + '"><span class="swatch" style="background:' + this._nationColor(u.owner) + '"></span>#' + (u.owner + 1) + '</span></td>' +
        '<td>#' + u.provId + '</td>' +
        '<td>' + this.fmtInt(u.strength) + '</td>' +
        '<td><span class="supply' + (u.supply < 50 ? " low" : "") + '">' + Math.round(u.supply) + ' %</span></td>' +
      '</tr>').join("");

    const cf = this.chronicleFilter;
    const entries = this.chronicle.filter((e) => cf === "all" || e.kind === cf);
    const chronRows = entries.map((e) => '<div class="chron-entry" data-chron-kind="' + e.kind + '">' +
        '<span class="chron-kind ' + e.kind + '">' + this.t(e.kind === "world" ? "chronicleFilterWorld" : "chronicleFilterSystem") + '</span>' +
        '<span class="chron-text">' + this._esc(this._chronicleLine(e)) + '</span>' + this._chronicleJumpHtml(e.provId) +
      '</div>').join("");
    const cbtn = (id, key) => '<button class="mode-pill' + (cf === id ? " active" : "") + '" data-chron-filter="' + id + '">' + this.t(key) + '</button>';

    host.innerHTML =
      '<div class="sec-head" id="worldSummaryHead">' + this.t("worldSummaryHeader") + '</div>' +
      '<div class="kpi-grid world-kpis" id="worldKpis">' +
        '<div class="kpi" data-world-kpi="nations"><span>' + this.t("worldNations") + '</span><strong>' + activeNations + '</strong></div>' +
        '<div class="kpi" data-world-kpi="cities"><span>' + this.t("worldCities") + '</span><strong>' + s.cityCount + '</strong></div>' +
        '<div class="kpi" data-world-kpi="armies"><span>' + this.t("worldArmies") + '</span><strong>' + (s.armies || []).length + '</strong></div>' +
        '<div class="kpi" data-world-kpi="fleets"><span>' + this.t("worldFleets") + '</span><strong>' + (s.fleets || []).length + '</strong></div>' +
        '<div class="kpi' + (crises.length ? " alert" : "") + '" data-world-kpi="crises"><span>' + this.t("worldCrisisProvinces") + '</span><strong>' + crises.length + '</strong></div>' +
        '<div class="kpi" data-world-kpi="routes"><span>' + this.t("worldRoutes") + '</span><strong>' + s.routeCount + '</strong></div>' +
      '</div>' +
      '<div class="epoch-breakdown" id="worldEpochs"><span class="epoch-label">' + this.t("worldEpochHeader") + '</span>' + epochChips + '</div>' +
      (m.wars_active > 0 ? '<div class="war-banner">' + m.wars_active + ' ' + this.t("warsActive") + '</div>' : '') +
      '<div class="sec-head">' + this.t("worldCrisesHeader") + ' <span class="count-badge" id="crisisCountBadge">' + crises.length + '</span></div>' +
      '<div class="crisis-list" id="crisisList">' + (crisisRows || '<div class="empty-note sm">' + this.t("worldNoCrises") + '</div>') + '</div>' +
      '<div class="sec-head">' + this.t("worldPhase3CrisesHeader") + '</div>' +
      '<div class="p3-crises-grid" id="phase3CrisesStats">' +
        '<div class="p3-crisis-row" data-p3-crisis="rebellions"><span>' + this.t("worldRebellions") + '</span><span class="p3-crisis-vals">' + this.t("worldCrisisDecade") + ': <strong>' + this.fmtInt(m.crises?.rebellions?.decade ?? 0) + '</strong> · ' + this.t("worldCrisisTotal") + ': <strong>' + this.fmtInt(m.crises?.rebellions?.total ?? 0) + '</strong></span></div>' +
        '<div class="p3-crisis-row" data-p3-crisis="naval_battles"><span>' + this.t("worldNavalBattles") + '</span><span class="p3-crisis-vals">' + this.t("worldCrisisDecade") + ': <strong>' + this.fmtInt(m.crises?.naval_battles?.decade ?? 0) + '</strong> · ' + this.t("worldCrisisTotal") + ': <strong>' + this.fmtInt(m.crises?.naval_battles?.total ?? 0) + '</strong></span></div>' +
        '<div class="p3-crisis-row" data-p3-crisis="amphibious_landings"><span>' + this.t("worldAmphibious") + '</span><span class="p3-crisis-vals">' + this.t("worldCrisisDecade") + ': <strong>' + this.fmtInt(m.crises?.amphibious_landings?.decade ?? 0) + '</strong> · ' + this.t("worldCrisisTotal") + ': <strong>' + this.fmtInt(m.crises?.amphibious_landings?.total ?? 0) + '</strong></span></div>' +
      '</div>' +
      '<div class="sec-head">' + this.t("worldMilitaryHeader") + ' <span class="count-badge" id="unitCountBadge">' + units.length + '</span></div>' +
      (units.length
        ? '<div class="units-scroll"><table class="data-table units-table" id="unitsTable"><thead><tr>' +
            '<th>' + this.t("unitColType") + '</th><th>' + this.t("unitColRealm") + '</th><th>' + this.t("unitColProv") + '</th><th>' + this.t("unitColStrength") + '</th><th>' + this.t("unitColSupply") + '</th>' +
          '</tr></thead><tbody>' + unitRows + '</tbody></table></div>'
        : '<div class="empty-note sm">' + this.t("worldNoUnits") + '</div>') +
      '<div class="sec-head">' + this.t("chronicleHeader") + '</div>' +
      '<div class="mode-pills chron-filters" id="chronicleFilters">' + cbtn("all", "chronicleFilterAll") + cbtn("world", "chronicleFilterWorld") + cbtn("system", "chronicleFilterSystem") + '</div>' +
      '<div class="chron-entries" id="worldChronicle">' + (chronRows || '<div class="empty-note sm">' + this.t("chronicleNone") + '</div>') + '</div>' +
      (this.phase7World ? this.phase7World.climateHtml() : "");

    host.querySelectorAll("[data-chron-filter]").forEach((b) => {
      b.addEventListener("click", () => { this.chronicleFilter = b.dataset.chronFilter; this.renderWorldTab(); });
    });
    this.phase7World?.bindClimate(host);
  }

  // ================================================================ Chunk 67: Phase-2 (Provinz-Details, Gesetze, Forschung, Diplomatie, Güterbilanz)
  _balanceInfo(supply, demand) {
    const s = Number(supply) || 0, d = Number(demand) || 0;
    if (s === 0 && d === 0) return { cls: "bal", txt: "±0 %", ratio: 1 };
    const r = d > 0 ? s / d : (s > 0 ? 2 : 1);
    const pct = (r - 1) * 100;
    const cls = r > 1.05 ? "surplus" : r < 0.95 ? "deficit" : "bal";
    const txt = (pct > 0 ? "+" : pct < 0 ? "−" : "±") + this.fmtDec(Math.min(999, Math.abs(pct)), 0) + " %";
    return { cls, txt, ratio: r };
  }

  _signed(v, d = 4) {
    const n = Number(v) || 0;
    return (n > 0 ? "+" : n < 0 ? "−" : "±") + this.fmtDec(Math.abs(n), d);
  }

  _provinceDetailHtml(pid) {
    const det = this.sim.getProvinceDetail ? this.sim.getProvinceDetail(pid) : null;
    if (!det) return '<div class="empty-note sm" id="provDetailEmpty">' + this.t("pdNoDetail") + '</div>';
    const strataL = this.t("strata") || {};
    const st = det.strata || {};
    const stRows = STRATA_KEYS.map((k) => {
      const x = st[k] || {};
      const share = Math.max(0, Math.min(1, Number(x.share) || 0));
      const sat = Math.max(0, Math.min(1, Number(x.satisfaction) || 0));
      return '<tr class="stratum-row" data-stratum="' + k + '">' +
        '<td class="stratum-name">' + this._esc(strataL[k] || k) + '</td>' +
        '<td class="stratum-share"><span class="share-track"><span class="share-fill stratum-' + k + '" style="width:' + (share * 100).toFixed(1) + '%"></span></span><span class="share-pct">' + this.fmtDec(share * 100, 1) + ' %</span></td>' +
        '<td>' + this.fmtInt(x.pop) + '</td>' +
        '<td class="stratum-inc-wlth" title="' + this._esc(this.t("pdIncomeCol") + " / " + this.t("pdWealthCol")) + '">' + this.fmtDec(x.income, 2) + '<span class="stratum-wealth" data-stratum-wealth="' + k + '">' + this.fmtDec(x.wealth ?? 0, 2) + '</span></td>' +
        '<td class="sat ' + (sat >= 0.7 ? "good" : sat >= 0.45 ? "mid" : "bad") + '">' + this.fmtDec(sat * 100, 0) + ' %</td>' +
      '</tr>';
    }).join("");

    const pills = (list, labelKey, cls) => {
      const arr = Array.isArray(list) ? [...list].sort((a, b) => (b.share || 0) - (a.share || 0)) : [];
      if (!arr.length) return '<span class="empty-note sm">—</span>';
      return arr.map((c) => {
        const sh = Math.max(0, Math.min(1, Number(c.share) || 0));
        const named = cls === "culture" || cls === "religion";
        const name = named ? identityName(this.sim, cls, c.id, { lang: this.lang }) : this.t(labelKey) + " #" + (Number(c.id) + 1);
        const tip = named ? name + " (" + this.t(labelKey) + " #" + (Number(c.id) + 1) + ")" : this.t(labelKey) + " #" + Number(c.id);
        return '<span class="share-pill ' + cls + '" data-' + cls + '-id="' + Number(c.id) + '" title="' + this._esc(tip) + '">' +
          '<span class="pill-name">' + this._esc(name) + '</span>' +
          '<span class="pill-bar"><span style="width:' + (sh * 100).toFixed(1) + '%"></span></span>' +
          '<span class="pill-pct">' + this.fmtDec(sh * 100, 1) + ' %</span></span>';
      }).join("");
    };

    const uf = det.unrest_factors || {};
    const ufL = this.t("unrestFactors") || {};
    const maxAbs = Math.max(1e-6, ...UNREST_FACTOR_KEYS.map((k) => Math.abs(Number(uf[k]) || 0)));
    let net = 0;
    const ufRows = UNREST_FACTOR_KEYS.map((k) => {
      const v = Number(uf[k]) || 0;
      net += v;
      const w = (Math.abs(v) / maxAbs) * 50;
      const cls = v > 1e-9 ? "pos" : v < -1e-9 ? "neg" : "zero";
      const bar = cls === "pos"
        ? '<span class="uf-bar pos" style="left:50%;width:' + w.toFixed(1) + '%"></span>'
        : cls === "neg"
          ? '<span class="uf-bar neg" style="right:50%;width:' + w.toFixed(1) + '%"></span>'
          : "";
      return '<div class="uf-row" data-unrest-factor="' + k + '" data-value="' + v + '">' +
        '<span class="uf-name">' + this._esc(ufL[k] || k) + '</span>' +
        '<span class="uf-track"><span class="uf-mid"></span>' + bar + '</span>' +
        '<span class="uf-val ' + cls + '">' + this._signed(v, 4) + '</span></div>';
    }).join("");

    const goods = det.goods || {};
    const gRows = GOODS_ORDER.map((k) => {
      const g = goods[k] || {};
      const b = this._balanceInfo(g.supply, g.demand);
      return '<tr data-local-good="' + k + '">' +
        '<td class="good-name">' + this._esc(this._goodName(k)) + '</td>' +
        '<td>' + this.fmtDec(g.price, 2) + '</td>' +
        '<td>' + this.fmtDec(g.production, 1) + '</td>' +
        '<td>' + this.fmtDec(g.consumption, 1) + '</td>' +
        '<td>' + this.fmtInt(g.stockpile) + '</td>' +
        '<td>' + this.fmtDec(g.supply, 1) + '</td>' +
        '<td>' + this.fmtDec(g.demand, 1) + '</td>' +
        '<td class="bal-cell ' + b.cls + '">' + b.txt + '</td>' +
      '</tr>';
    }).join("");


    const dist = det.districts || { granary: 0, harbor: 0, manufactory: 0, marketplace: 0, fortress: 0, academy: 0, total: 0, max_slots: Math.min(12, 4 + (det.city_level || 0)) };
    const distTotal = Number(dist.total) || 0;
    const distMaxSlots = Number(dist.max_slots) || Math.min(12, 4 + (det.city_level || 0));
    const ownerSummary = this._nationSummary(det.owner);
    const ownerTreasury = Number(ownerSummary?.treasury ?? this.sim.snapshot?.nations?.[det.owner]?.treasury ?? 0);
    const dNames = this.t("districtNames") || {};
    const dBonuses = this.t("districtBonuses") || {};
    const districtRows = DISTRICT_TYPES.map((spec) => {
      const lvl = Math.max(0, Math.min(spec.maxLevel, Number(dist[spec.key]) || 0));
      const cost = districtBuildCost(spec, lvl);
      const isCoastalErr = spec.coastalOnly && !det.is_coastal;
      const isMaxLvl = lvl >= spec.maxLevel;
      const isSlotsFull = distTotal >= distMaxSlots;
      const isPoor = ownerTreasury < cost;
      const disabled = isCoastalErr || isMaxLvl || isSlotsFull || isPoor;
      let tip = "";
      if (isCoastalErr) tip = this.t("districtTipCoastal");
      else if (isMaxLvl) tip = this.t("districtTipMaxLevel");
      else if (isSlotsFull) tip = this.t("districtTipSlotsFull");
      else if (isPoor) tip = this.t("districtTipTreasury");
      const btnLabel = isMaxLvl ? this.t("pdDistrictMax") : (lvl === 0 ? this.t("pdDistrictBuild") : this.t("pdDistrictUpgrade"));
      const costHtml = isMaxLvl ? "" : '<span class="district-cost">' + this.t("pdDistrictCost") + ': ' + this.fmtInt(cost) + '</span>';
      return '<div class="district-row" data-district-key="' + spec.key + '" data-district-level="' + lvl + '">' +
        '<div class="district-info">' +
          '<div class="district-head"><span>' + this._esc(dNames[spec.key] || spec.key) + '</span><span class="district-lvl">' + this.t("pdDistrictLevel") + ' ' + lvl + '/' + spec.maxLevel + '</span></div>' +
          '<div class="district-bonus">' + this._esc(dBonuses[spec.key] || "") + '</div>' +
        '</div>' +
        '<div class="district-act">' + costHtml +
          '<button type="button" class="btn sm district-btn" data-build-district="' + spec.id + '" data-prov-id="' + pid + '"' +
            (disabled ? ' disabled' : '') + (tip ? ' title="' + this._esc(tip) + '"' : '') + '>' + this._esc(btnLabel) + '</button>' +
        '</div>' +
      '</div>';
    }).join("");
    const districtsHtml =
      '<div class="sec-head">' + this.t("pdDistrictsHeader") + ' <span class="count-badge" id="provDistrictSlots">' + this.t("pdDistrictSlots") + ' ' + distTotal + ' / ' + distMaxSlots + '</span></div>' +
      '<div class="districts-list" id="provDistricts">' + districtRows + '</div>';

    return '<div class="prov-detail" id="provDetail" data-prov-id="' + pid + '">' + districtsHtml +
      '<div class="sec-head">' + this.t("pdStrataHeader") + ' <span class="count-badge" id="strataCount">' + STRATA_KEYS.filter((k) => st[k]).length + '</span></div>' +
      '<table class="data-table strata-table" id="strataTable"><thead><tr>' +
        '<th>' + this.t("pdStratumCol") + '</th><th>' + this.t("pdShareCol") + '</th><th>' + this.t("pdPopCol") + '</th><th><span title="' + this._esc(this.t("pdIncomeCol") + " / " + this.t("pdWealthCol")) + '">' + this.t("pdIncomeCol") + ' / ' + this.t("pdWealthShort") + '</span></th><th>' + '<span title="' + this._esc(this.t("pdSatisfactionCol")) + '">' + this.t("pdSatisfactionShort") + '</span></th>' +
      '</tr></thead><tbody>' + stRows + '</tbody></table>' +
      '<div class="cr-grid">' +
        '<div class="cr-block" id="provCultures"><div class="cr-label">' + this.t("pdCulturesHeader") + '</div><div class="pill-row">' + pills(det.cultures, "pdCultureLabel", "culture") + '</div></div>' +
        '<div class="cr-block" id="provReligions"><div class="cr-label">' + this.t("pdReligionsHeader") + '</div><div class="pill-row">' + pills(det.religions, "pdReligionLabel", "religion") + '</div></div>' +
      '</div>' +
      '<div class="sec-head">' + this.t("pdUnrestHeader") + ' <span class="count-badge">' + this.t("pdUnrestNet") + ' <span id="unrestNetVal" class="' + (net > 1e-9 ? "uf-pos" : net < -1e-9 ? "uf-neg" : "") + '">' + this._signed(net, 4) + '</span></span></div>' +
      '<div class="uf-list" id="unrestFactors">' + ufRows + '</div>' +
      '<div class="sec-head">' + this.t("pdGoodsHeader") + '</div>' +
      '<div class="hscroll"><table class="data-table local-goods-table" id="localGoodsTable"><thead><tr>' +
        '<th>' + this.t("pdGoodCol") + '</th><th>' + this.t("pdPriceCol") + '</th><th>' + this.t("pdProdCol") + '</th><th>' + this.t("pdConsCol") + '</th><th>' + this.t("pdStockCol") + '</th><th>' + '<span title="' + this._esc(this.t("pdSupplyCol")) + '">' + this.t("pdSupplyShort") + '</span></th><th>' + '<span title="' + this._esc(this.t("pdDemandCol")) + '">' + this.t("pdDemandShort") + '</span></th><th><span title="' + this._esc(this.t("pdBalanceCol")) + '">' + this.t("pdBalanceShort") + '</span></th>' +
      '</tr></thead><tbody>' + gRows + '</tbody></table></div>' +
    '</div>';
  }

  _nationSummary(id) {
    return (this.sim.metrics?.nations_summary || []).find((n) => n.id === id) || null;
  }

  _nationLabel(id) {
    return '<span class="swatch" style="background:' + this._nationColor(id) + '"></span>#' + (id + 1);
  }

  _nationOptions(selected, exclude = null) {
    const ids = (this.sim.snapshot?.nations || []).map((n) => n.id);
    return ids.map((id) => '<option value="' + id + '"' + (id === selected ? " selected" : "") + (id === exclude ? " disabled" : "") + '>#' + (id + 1) + '</option>').join("");
  }

  _activeNationPanelHtml() {
    const nations = this.sim.snapshot?.nations || [];
    if (!nations.length) return "";
    if (!nations.some((n) => n.id === this.activeNation)) this.activeNation = nations[0].id;
    const id = this.activeNation;
    const ns = this._nationSummary(id) || {};
    const laws = ns.laws || {};
    const cds = ns.law_cooldowns || {};
    const catL = this.t("lawCategories") || {};
    const valL = this.t("lawValues") || {};
    const lawRows = LAW_CATEGORIES.map((c) => {
      const cur = laws[c.key] || {};
      const curVal = Number.isFinite(Number(cur.value)) ? Number(cur.value) : -1;
      const cd = Math.max(0, Math.round(Number(cds[c.key]) || 0));
      const btns = c.values.map((v) =>
        '<button class="law-opt' + (v.code === curVal ? " active" : "") + '" data-law-cat="' + c.id + '" data-law-val="' + v.code + '" data-law-key="' + v.key + '" aria-pressed="' + (v.code === curVal) + '">' +
          this._esc(valL[v.key] || v.key) + '</button>').join("");
      return '<div class="law-row" data-law-category="' + c.key + '" data-law-current="' + curVal + '" data-law-cooldown="' + cd + '">' +
        '<div class="law-head"><span class="law-name">' + this._esc(catL[c.key] || c.key) + '</span>' +
          '<span class="law-cur">' + this.t("lawCurrent") + ': <strong>' + this._esc(valL[cur.code] || cur.code || "—") + '</strong></span>' +
          (cd > 0
            ? '<span class="cooldown-badge active" title="' + this._esc(this.t("lawCooldownTip")) + '">' + this.t("lawCooldownBadge") + ' ' + cd + '</span>'
            : '<span class="cooldown-badge" title="' + this._esc(this.t("lawCooldownTip")) + '">' + this.t("lawReady") + '</span>') +
        '</div>' +
        '<div class="law-opts">' + btns + '</div>' +
      '</div>';
    }).join("");

    // Forschung & Technologiebaum
    const catalog = Array.isArray(this.sim.metrics?.tech_catalog) ? this.sim.metrics.tech_catalog : [];
    const unlocked = new Set(Array.isArray(ns.unlocked_techs) ? ns.unlocked_techs.map(Number) : []);
    const mask = Number(ns.tech_mask) >>> 0;
    const cr = ns.current_research && typeof ns.current_research === "object" ? ns.current_research : null;
    const techL = this.t("techNames") || {};
    const epochs5 = this.t("techEpochs5") || [];
    const techName = (key, tid) => techL[key] || key || ("#" + tid);
    let researchHtml;
    if (cr && Number(cr.tech_id) >= 0 && cr.key) {
      const pct = Math.max(0, Math.min(100, Number(cr.pct) || 0));
      researchHtml = '<div class="research-card" id="currentResearch" data-tech-id="' + Number(cr.tech_id) + '">' +
        '<div class="bar-label"><span>' + this.t("researchCurrent") + ': <strong>' + this._esc(techName(cr.key, cr.tech_id)) + '</strong></span>' +
        '<span>' + this.fmtDec(cr.progress, 1) + ' / ' + this.fmtDec(cr.cost, 0) + ' · ' + this.fmtDec(pct, 1) + ' %</span></div>' +
        '<div class="bar-track"><div class="bar-fill research-fill" style="width:' + pct.toFixed(1) + '%"></div></div></div>';
    } else {
      researchHtml = '<div class="empty-note sm" id="currentResearch">' + this.t("researchNone") + '</div>';
    }
    const byEpoch = new Map();
    for (const tnode of catalog) {
      const ep = Number(tnode.epoch) || 0;
      if (!byEpoch.has(ep)) byEpoch.set(ep, []);
      byEpoch.get(ep).push(tnode);
    }
    const grid = [...byEpoch.entries()].sort((a, b) => a[0] - b[0]).map(([ep, list]) =>
      '<div class="tech-epoch" data-tech-epoch="' + ep + '"><div class="tech-epoch-label">' + this._esc(epochs5[ep] || String(ep)) + '</div>' +
      '<div class="tech-epoch-nodes">' + list.sort((a, b) => a.id - b.id).map((tn) => {
        const tid = Number(tn.id);
        const isUnlocked = unlocked.has(tid) || ((mask >>> tid) & 1) === 1;
        const isResearching = !isUnlocked && cr && Number(cr.tech_id) === tid;
        const state = isUnlocked ? "unlocked" : isResearching ? "researching" : "locked";
        const stateL = this.t(state === "unlocked" ? "techStateUnlocked" : state === "researching" ? "techStateResearching" : "techStateLocked");
        const prog = isResearching ? ' <span class="tech-pct">' + this.fmtDec(Math.max(0, Math.min(100, Number(cr.pct) || 0)), 0) + '%</span>' : "";
        return '<div class="tech-node ' + state + '" data-tech-id="' + tid + '" data-tech-state="' + state + '" title="' + this._esc(techName(tn.key, tid) + " · " + stateL + " · " + this.fmtDec(tn.cost, 0)) + '">' +
          '<span class="tech-ico">' + (isUnlocked ? "✔" : isResearching ? "◐" : "○") + '</span>' +
          '<span class="tech-name">' + this._esc(techName(tn.key, tid)) + '</span>' + prog + '</div>';
      }).join("") + '</div></div>').join("");
    const unlockedCount = catalog.filter((tn) => unlocked.has(Number(tn.id)) || ((mask >>> Number(tn.id)) & 1) === 1).length;

    return '<div class="active-nation-panel" id="activeNationPanel" data-active-nation="' + id + '">' +
      '<div class="sec-head an-head">' + this.t("activeNationLabel") + '</div>' +
      '<div class="an-select-row"><span class="an-swatch" >' + this._nationLabel(id) + '</span>' +
        '<select id="activeNationSelect" class="rf-select" aria-label="' + this._esc(this.t("activeNationLabel")) + '">' + this._nationOptions(id) + '</select></div>' +
      '<div class="sec-head">' + this.t("nationFiscalHeader") + '</div>' +
      '<div class="fiscal-grid" id="nationFiscalGrid">' +
        '<div class="kv" data-nation-kpi="real_gdp"><span>' + this.t("nationRealGdp") + '</span><strong>' + this.fmtInt(ns.real_gdp ?? ns.gdp ?? 0) + '</strong></div>' +
        '<div class="kv" data-nation-kpi="debt_to_gdp"><span>' + this.t("nationDebtToGdp") + '</span><strong>' + this.fmtDec((Number(ns.debt_to_gdp) || 0) * 100, 1) + ' %</strong></div>' +
        '<div class="kv" data-nation-kpi="fiscal_upkeep"><span>' + this.t("nationFiscalUpkeep") + '</span><strong>' + this.fmtDec(ns.fiscal_upkeep ?? 0, 1) + '</strong></div>' +
        '<div class="kv" data-nation-kpi="debt_interest"><span>' + this.t("nationDebtInterest") + '</span><strong>' + this.fmtDec(ns.debt_interest ?? 0, 1) + '</strong></div>' +
      '</div>' +
      '<div class="sec-head">' + this.t("lawsHeader") + ' <span class="count-badge">' + LAW_CATEGORIES.length + '</span></div>' +
      '<div class="laws-list" id="nationLaws">' + lawRows + '</div>' +
      '<div class="sec-head">' + this.t("researchHeader") + ' <span class="count-badge" id="techUnlockedBadge">' + this.t("researchUnlocked") + ' ' + unlockedCount + ' / ' + catalog.length + '</span></div>' +
      researchHtml +
      '<div class="tech-grid" id="techGrid" data-tech-count="' + catalog.length + '">' + (grid || '<div class="empty-note sm">—</div>') + '</div>' +
    '</div>';
  }

  _bindActiveNationPanel(host) {
    host.querySelector("#activeNationSelect")?.addEventListener("change", (e) => {
      this.activeNation = Number(e.target.value) || 0;
      this.renderNationsTab();
    });
    host.querySelectorAll("button.law-opt").forEach((b) => {
      b.addEventListener("click", () => this.applyNationLaw(this.activeNation, Number(b.dataset.lawCat), Number(b.dataset.lawVal)));
    });
  }

  /** Live-Gesetzeswechsel aus der UI: WASM aktualisieren, Snapshot/Viewport/UI neu zeichnen, Toast. */
  applyNationLaw(nationId, lawCategory, lawValue) {
    const rc = this.sim.setNationLaw(nationId, lawCategory, lawValue);
    this.lastLawChange = { nationId, lawCategory, lawValue, rc, tick: this.sim.snapshot?.tick };
    const cat = LAW_CATEGORIES[lawCategory];
    const valKey = cat?.values?.[lawValue]?.key;
    if (rc === 0) {
      this.audio?.playSfx("lawEnacted");
      this.viewport.loadSnapshot(this.sim.snapshot);
      this.updateLiveViews();
      const msg = this.t("lawChangedToast") + ": " + this.t("nationCol") + " #" + (nationId + 1) + " · " +
        ((this.t("lawCategories") || {})[cat.key] || cat.key) + " → " + ((this.t("lawValues") || {})[valKey] || valKey);
      this.showToast(msg);
      this.addLog(msg, { msgKey: "chronicleLawEntry", msgParams: { nationId, catKey: cat.key, valKey } });
    } else if (rc === -5) {
      this.showToast(this.t("lawCooldownErrToast"));
    } else {
      this.showToast(this.t("lawFailedToast") + " (" + rc + ")");
    }
    return rc;
  }

  // ---------------------------------------------------------------- Diplomatie
  _pairMatch(p, a, b) {
    return (p.nation_a === a && p.nation_b === b) || (p.nation_a === b && p.nation_b === a);
  }

  _pairStatus(dip, a, b) {
    const out = [];
    if ((dip.wars || []).some((p) => this._pairMatch(p, a, b))) out.push("war");
    if ((dip.alliances || []).some((p) => this._pairMatch(p, a, b))) out.push("alliance");
    if ((dip.trade_pacts || []).some((p) => this._pairMatch(p, a, b))) out.push("trade_pact");
    if ((dip.non_aggression_pacts || []).some((p) => this._pairMatch(p, a, b))) out.push("nap");
    if ((dip.embargoes || []).some((p) => this._pairMatch(p, a, b))) out.push("embargo");
    return out;
  }

  _treatyBadges(types, short = false) {
    const tl = this.t(short ? "treatyShort" : "treatyTypes") || {};
    const full = this.t("treatyTypes") || {};
    return types.map((k) => '<span class="treaty-badge ' + k + '" data-treaty="' + k + '" title="' + this._esc(full[k] || k) + '">' + this._esc(tl[k] || k) + '</span>').join("");
  }

  _relationColor(v) {
    const x = Math.max(-100, Math.min(100, Number(v) || 0)) / 100;
    if (x >= 0) return "rgba(" + Math.round(40 + 10 * (1 - x)) + "," + Math.round(90 + 110 * x) + "," + Math.round(60 + 30 * x) + "," + (0.25 + 0.6 * x).toFixed(2) + ")";
    const y = -x;
    return "rgba(" + Math.round(120 + 110 * y) + "," + Math.round(70 - 20 * y) + "," + Math.round(70 - 20 * y) + "," + (0.25 + 0.6 * y).toFixed(2) + ")";
  }

  renderDiplomacyTab() {
    const host = document.getElementById("pane-diplomacy");
    const s = this.sim.snapshot;
    const m = this.sim.metrics;
    if (!host || !s || !m) return;
    const dip = m.diplomacy;
    const nations = s.nations || [];
    const ids = nations.map((n) => n.id);
    if (!dip || !Array.isArray(dip.relations)) {
      host.innerHTML = '<div class="empty-note">' + this.t("dipNoData") + '</div>';
      return;
    }
    if (!ids.includes(this.dipA)) this.dipA = ids[0] ?? 0;
    if (!ids.includes(this.dipB) || this.dipB === this.dipA) this.dipB = ids.find((i) => i !== this.dipA) ?? this.dipA;
    const A = this.dipA, B = this.dipB;

    const head = '<tr><th class="mx-corner"></th>' + ids.map((j) => '<th class="mx-h" title="' + this.t("nationCol") + ' #' + (j + 1) + '"><span class="swatch" style="background:' + this._nationColor(j) + '"></span>' + (j + 1) + '</th>').join("") + '</tr>';
    const body = ids.map((i, ri) => '<tr><th class="mx-h mx-row"><span class="swatch" style="background:' + this._nationColor(i) + '"></span>' + (i + 1) + '</th>' +
      ids.map((j, ci) => {
        const v = Number(dip.relations[ri]?.[ci]) || 0;
        if (i === j) return '<td class="mx-cell diag" data-mx-a="' + i + '" data-mx-b="' + j + '">—</td>';
        const st = this._pairStatus(dip, i, j);
        const sel = (i === A && j === B) || (i === B && j === A);
        return '<td class="mx-cell' + (sel ? " selected" : "") + (st.includes("war") ? " at-war" : "") + '" data-mx-a="' + i + '" data-mx-b="' + j + '" data-mx-value="' + v + '" data-mx-status="' + st.join(",") + '" ' +
          'style="background:' + this._relationColor(v) + '" title="#' + (i + 1) + ' ↔ #' + (j + 1) + ': ' + this.fmtDec(v, 1) + (st.length ? " · " + st.map((k) => (this.t("treatyTypes") || {})[k]).join(", ") : "") + '">' +
          '<span class="mx-val">' + this.fmtDec(v, 0) + '</span>' + (st.length ? '<span class="mx-badges">' + this._treatyBadges(st, true) + '</span>' : "") + '</td>';
      }).join("") + '</tr>').join("");

    const rel = Number(dip.relations[ids.indexOf(A)]?.[ids.indexOf(B)]) || 0;
    const status = A !== B ? this._pairStatus(dip, A, B) : [];
    const nap = (dip.non_aggression_pacts || []).find((p) => this._pairMatch(p, A, B));
    const DA = DIPLOMACY_ACTIONS;
    const al = this.t("dipActions") || {};
    const btn = (code, name, enabled, cls) => '<button class="btn sm dip-btn ' + cls + '" data-dip-action="' + code + '" data-dip-name="' + name + '"' + (enabled ? "" : " disabled") + '>' + this._esc(al[name] || name) + '</button>';
    const valid = A !== B;
    const atWar = status.includes("war");
    const actions = '<div class="dip-actions" id="dipActions">' +
      btn(DA.DECLARE_WAR, "DECLARE_WAR", valid && !atWar, "danger") + btn(DA.MAKE_PEACE, "MAKE_PEACE", valid && atWar, "peace") +
      btn(DA.FORM_ALLIANCE, "FORM_ALLIANCE", valid && !status.includes("alliance"), "") + btn(DA.BREAK_ALLIANCE, "BREAK_ALLIANCE", valid && status.includes("alliance"), "") +
      btn(DA.SIGN_TRADE_PACT, "SIGN_TRADE_PACT", valid && !status.includes("trade_pact"), "") + btn(DA.CANCEL_TRADE_PACT, "CANCEL_TRADE_PACT", valid && status.includes("trade_pact"), "") +
      btn(DA.SIGN_NAP, "SIGN_NAP", valid && !atWar, "") + btn(DA.CANCEL_NAP, "CANCEL_NAP", valid && status.includes("nap"), "") +
      btn(DA.IMPOSE_EMBARGO, "IMPOSE_EMBARGO", valid && !status.includes("embargo"), "danger") + btn(DA.LIFT_EMBARGO, "LIFT_EMBARGO", valid && status.includes("embargo"), "") +
    '</div>';

    const wars = dip.wars || [];
    const warRows = wars.map((w, i) => {
      const ws = Math.max(-100, Math.min(100, Number(w.warscore) || 0));
      // Kriegsstand aus Sicht von A/B der Aktionsleiste, falls das Paar gewählt ist
      const flip = w.nation_a === B && w.nation_b === A;
      const left = w.nation_a, right = w.nation_b;
      return '<div class="war-card" data-war-idx="' + i + '" data-war-a="' + left + '" data-war-b="' + right + '" data-warscore="' + ws + '">' +
        '<div class="war-head"><span>' + this._nationLabel(left) + ' <span class="war-vs">⚔</span> ' + this._nationLabel(right) + '</span>' +
          '<span class="war-dur">' + this.t("dipDuration") + ': ' + this.fmtInt(w.duration_ticks) + ' ' + this.t("dipTicks") + '</span>' +
          '<button class="btn sm dip-peace" data-peace-a="' + left + '" data-peace-b="' + right + '">' + this.t("dipQuickPeace") + '</button></div>' +
        '<div class="ws-track" title="' + this.t("dipWarscore") + ' ' + this._signed(ws, 1) + '"><span class="ws-mid"></span>' +
          '<span class="ws-fill ' + (ws >= 0 ? "pos" : "neg") + '" style="' + (ws >= 0 ? "left:50%;" : "right:50%;") + 'width:' + (Math.abs(ws) / 2).toFixed(1) + '%"></span></div>' +
        '<div class="war-meta"><span>' + this.t("dipWarscore") + ' <strong class="' + (ws > 0 ? "uf-neg-inv" : "") + '">' + this._signed(ws, 1) + '</strong> (#' + (left + 1) + ')</span>' +
          '<span>' + this.t("dipExhaustion") + ' #' + (left + 1) + ': ' + this.fmtDec((Number(w.war_exhaustion_a) || 0) * 100, 1) + ' % · #' + (right + 1) + ': ' + this.fmtDec((Number(w.war_exhaustion_b) || 0) * 100, 1) + ' %</span></div>' +
      '</div>';
    }).join("");

    const treatyList = (list, kind, extra) => (list || []).map((p) =>
      '<div class="treaty-row" data-treaty-kind="' + kind + '" data-treaty-a="' + p.nation_a + '" data-treaty-b="' + p.nation_b + '">' +
        this._treatyBadges([kind]) + '<span>' + this._nationLabel(p.nation_a) + ' ↔ ' + this._nationLabel(p.nation_b) + '</span>' + (extra ? extra(p) : "") + '</div>').join("");
    const treaties = treatyList(dip.alliances, "alliance") + treatyList(dip.trade_pacts, "trade_pact") +
      treatyList(dip.non_aggression_pacts, "nap", (p) => '<span class="treaty-rem">' + this.t("dipRemaining") + ': ' + this.fmtInt(p.remaining_ticks) + ' ' + this.t("dipTicks") + '</span>') +
      treatyList(dip.embargoes, "embargo");
    const treatyCount = (dip.alliances || []).length + (dip.trade_pacts || []).length + (dip.non_aggression_pacts || []).length + (dip.embargoes || []).length;

    host.innerHTML =
      '<div class="sec-head">' + this.t("dipMatrixHeader") + ' <span class="count-badge">' + ids.length + '×' + ids.length + '</span></div>' +
      '<div class="mx-hint">' + this.t("dipMatrixHint") + '</div>' +
      '<div class="hscroll"><table class="rel-matrix" id="relMatrix" data-n="' + ids.length + '"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
      '<div class="sec-head">' + this.t("dipActionBarHeader") + '</div>' +
      '<div class="dip-bar" id="dipActionBar" data-dip-a="' + A + '" data-dip-b="' + B + '">' +
        '<label class="rf-field"><span>' + this.t("dipNationA") + '</span><select id="dipNationA" class="rf-select">' + this._nationOptions(A) + '</select></label>' +
        '<button class="btn sm icon" id="dipSwapBtn" title="' + this._esc(this.t("dipSwap")) + '">⇄</button>' +
        '<label class="rf-field"><span>' + this.t("dipNationB") + '</span><select id="dipNationB" class="rf-select">' + this._nationOptions(B) + '</select></label>' +
      '</div>' +
      (valid
        ? '<div class="dip-summary" id="dipSummary" data-relation="' + rel + '" data-status="' + status.join(",") + '">' +
            '<span>' + this.t("dipRelation") + ' <strong class="dip-rel" style="color:' + (rel >= 0 ? "#8ee08e" : "#ff8a8a") + '">' + this._signed(rel, 1) + '</strong></span>' +
            '<span>' + this.t("dipStatus") + ': ' + (status.length ? this._treatyBadges(status) : '<span class="treaty-badge neutral">' + this.t("dipNeutral") + '</span>') +
            (nap ? ' <span class="treaty-rem">(' + this.fmtInt(nap.remaining_ticks) + ' ' + this.t("dipTicks") + ')</span>' : "") + '</span>' +
          '</div>'
        : '<div class="empty-note sm" id="dipSummary">' + this.t("dipSameNation") + '</div>') +
      actions +
      '<div class="sec-head">' + this.t("dipWarsHeader") + ' <span class="count-badge" id="dipWarCount">' + wars.length + '</span></div>' +
      '<div class="war-list" id="dipWars">' + (warRows || '<div class="empty-note sm">' + this.t("dipNoWars") + '</div>') + '</div>' +
      '<div class="sec-head">' + this.t("dipTreatiesHeader") + ' <span class="count-badge" id="dipTreatyCount">' + treatyCount + '</span></div>' +
      '<div class="treaty-list" id="dipTreaties">' + (treaties || '<div class="empty-note sm">—</div>') + '</div>' +
      (this.phase9Geopolitics ? this.phase9Geopolitics.geopoliticsHtml() : "");
    this.phase9Geopolitics?.bind(host);

    host.querySelectorAll("td.mx-cell:not(.diag)").forEach((td) => {
      td.addEventListener("click", () => {
        this.dipA = Number(td.dataset.mxA);
        this.dipB = Number(td.dataset.mxB);
        this.renderDiplomacyTab();
      });
    });
    host.querySelector("#dipNationA")?.addEventListener("change", (e) => { this.dipA = Number(e.target.value); this.renderDiplomacyTab(); });
    host.querySelector("#dipNationB")?.addEventListener("change", (e) => { this.dipB = Number(e.target.value); this.renderDiplomacyTab(); });
    host.querySelector("#dipSwapBtn")?.addEventListener("click", () => { const t = this.dipA; this.dipA = this.dipB; this.dipB = t; this.renderDiplomacyTab(); });
    host.querySelectorAll("button.dip-btn").forEach((b) => {
      b.addEventListener("click", () => this.applyDiplomacy(this.dipA, this.dipB, Number(b.dataset.dipAction)));
    });
    host.querySelectorAll("button.dip-peace").forEach((b) => {
      b.addEventListener("click", () => {
        this.dipA = Number(b.dataset.peaceA);
        this.dipB = Number(b.dataset.peaceB);
        this.applyDiplomacy(this.dipA, this.dipB, DIPLOMACY_ACTIONS.MAKE_PEACE);
      });
    });
  }

  /** Live-Diplomatieaktion aus der UI. */
  applyDiplomacy(nationA, nationB, actionCode) {
    const rc = this.sim.setDiplomacy(nationA, nationB, actionCode);
    this.lastDiplomacyAction = { nationA, nationB, actionCode, rc, tick: this.sim.snapshot?.tick };
    const name = DIPLOMACY_ACTION_NAMES[actionCode] || String(actionCode);
    if (rc === 0) {
      const sfx = actionCode === DIPLOMACY_ACTIONS.DECLARE_WAR ? "warDeclared" : (actionCode === DIPLOMACY_ACTIONS.MAKE_PEACE ? "peaceTreaty" : "diplomacy");
      this.audio?.playSfx(sfx);
      this.viewport.loadSnapshot(this.sim.snapshot);
      this.updateLiveViews();
      const msg = this.t("dipActionDoneToast") + ": #" + (nationA + 1) + " ↔ #" + (nationB + 1) + " · " + ((this.t("dipActions") || {})[name] || name);
      this.showToast(msg);
      this.addLog(msg, { msgKey: "chronicleDipEntry", msgParams: { nationA, nationB, actionName: name } });
    } else {
      this.showToast(this.t("dipActionFailedToast") + " (" + rc + ")");
    }
    return rc;
  }

  // ---------------------------------------------------------------- Märkte: Güterbilanz
  _goodsBalanceHtml() {
    const gb = this.sim.metrics?.goods_balance;
    if (!gb || typeof gb !== "object") return "";
    const keys = GOODS_ORDER.filter((k) => gb[k]);
    if (!keys.length) return "";
    const rows = keys.map((k) => {
      const g = gb[k] || {};
      const b = this._balanceInfo(g.supply, g.demand);
      const label = this.t(b.cls === "surplus" ? "gbSurplus" : b.cls === "deficit" ? "gbDeficit" : "gbBalanced");
      return '<tr class="gb-row" data-gb-good="' + k + '" data-gb-balance="' + b.cls + '">' +
        '<td class="good-name">' + this._esc(this._goodName(k)) + '</td>' +
        '<td class="gb-price">' + this.fmtDec(g.avg_price, 2) + '</td>' +
        '<td class="gb-band">' + this.fmtDec(g.min_price, 2) + '–' + this.fmtDec(g.max_price, 2) + '</td>' +
        '<td>' + this.fmtInt(g.supply) + '</td>' +
        '<td>' + this.fmtInt(g.demand) + '</td>' +
        '<td>' + this.fmtInt(g.production) + '</td>' +
        '<td>' + this.fmtInt(g.consumption) + '</td>' +
        '<td>' + this.fmtInt(g.stockpile) + '</td>' +
        '<td>' + this.fmtInt(g.trade_volume) + '</td>' +
        '<td class="bal-cell ' + b.cls + '" title="' + this._esc(label) + '"><span class="bal-dot"></span>' + b.txt + '</td>' +
      '</tr>';
    }).join("");
    return '<div class="sec-head gb-head">' + this.t("gbHeader") + ' <span class="count-badge">' + keys.length + '</span></div>' +
      '<div class="hscroll"><table class="data-table gb-table" id="goodsBalanceTable"><thead><tr>' +
        '<th>' + this.t("goodColName") + '</th><th>' + this.t("gbAvgPrice") + '</th><th>' + this.t("gbBand") + '</th><th>' + this.t("gbSupply") + '</th><th>' + this.t("gbDemand") + '</th>' +
        '<th>' + this.t("gbProduction") + '</th><th>' + this.t("gbConsumption") + '</th><th>' + this.t("gbStockpile") + '</th><th>' + this.t("gbTradeVolume") + '</th><th>' + this.t("gbBalance") + '</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
  // ================================================================ Chunk 69: Schnellsuche, Vergleichsansicht, Shortcuts-Uebersicht
  _bindPowerUx() {
    document.getElementById("quickSearchBtn")?.addEventListener("click", () => this.openQuickSearch());
    document.getElementById("quickSearchClose")?.addEventListener("click", () => this.closeQuickSearch());
    document.getElementById("quickSearchOverlay")?.addEventListener("mousedown", (e) => {
      if (e.target === e.currentTarget) this.closeQuickSearch();
    });
    const input = document.getElementById("quickSearchInput");
    input?.addEventListener("input", () => { this.qsIndex = 0; this._renderQuickSearch(); });
    document.getElementById("quickSearchResults")?.addEventListener("click", (e) => {
      const row = e.target.closest("[data-qs-idx]");
      if (row) this.activateQuickSearchResult(Number(row.dataset.qsIdx));
    });
    document.getElementById("quickSearchResults")?.addEventListener("mousemove", (e) => {
      const row = e.target.closest("[data-qs-idx]");
      if (row && Number(row.dataset.qsIdx) !== this.qsIndex) { this.qsIndex = Number(row.dataset.qsIdx); this._syncQuickSearchActive(false); }
    });
    document.getElementById("shortcutsBtn")?.addEventListener("click", () => this.toggleShortcuts());
    document.getElementById("shortcutsCloseBtn")?.addEventListener("click", () => this.closeShortcuts());
    document.getElementById("shortcutsCloseX")?.addEventListener("click", () => this.closeShortcuts());
    document.getElementById("shortcutsOverlay")?.addEventListener("mousedown", (e) => {
      if (e.target === e.currentTarget) this.closeShortcuts();
    });
    document.getElementById("compareToggleBtn")?.addEventListener("click", () => this.toggleCompare());
    // Capture-Phase: Ctrl+K / Cmd+K auch aus Eingabefeldern, Overlay-Tasten vor der globalen Layer-Steuerung
    window.addEventListener("keydown", (e) => this._onPowerKey(e), true);
  }

  _isEditableTarget(t) {
    if (!t || !t.tagName) return false;
    if (["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName)) return true;
    return Boolean(t.isContentEditable);
  }

  _onPowerKey(e) {
    // UI-v22: the existing listener delegates search and palette keys to one unified dialog.
    if (this.unifiedSearch && !this.qsOpen && this.unifiedSearch.handleKey(e)) return;
    const k = e.key;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey && (k === "k" || k === "K")) {
      e.preventDefault();
      e.stopPropagation();
      if (this.qsOpen) this.closeQuickSearch(); else this.openQuickSearch();
      return;
    }
    if (this.qsOpen) {
      if (k === "Escape") { e.preventDefault(); e.stopPropagation(); this.closeQuickSearch(); }
      else if (k === "ArrowDown") { e.preventDefault(); e.stopPropagation(); this.moveQuickSearch(1); }
      else if (k === "ArrowUp") { e.preventDefault(); e.stopPropagation(); this.moveQuickSearch(-1); }
      else if (k === "Enter") { e.preventDefault(); e.stopPropagation(); this.activateQuickSearchResult(this.qsIndex); }
      return;
    }
    if (this.shortcutsOpen) {
      if (k === "Escape" || k === "?") { e.preventDefault(); e.stopPropagation(); this.closeShortcuts(); }
      else if (k === "Tab") this._trapShortcutsFocus(e);
      return;
    }
    if (k === "Escape") {
      // Chunk 94: Escape im Inline-Umbenennen bricht nur die Bearbeitung ab (Modal bleibt offen).
      const tgt = e.target;
      if (tgt && typeof tgt.hasAttribute === "function" && tgt.hasAttribute("data-p6-rename-input")) return;
      const wg = document.getElementById("worldGenModal");
      if (wg && !wg.hidden) { e.preventDefault(); wg.hidden = true; }
      return;
    }
    if (this._isEditableTarget(e.target) || mod || e.altKey) return;
    if (k === "?") { e.preventDefault(); e.stopPropagation(); this.openShortcuts(); }
    else if (k === "/") { e.preventDefault(); e.stopPropagation(); this.openQuickSearch(); }
    else if (k === "o" || k === "O") {
      // Chunk 97: Praesentations-Orbit umschalten (Taste O)
      if (this.viewport && typeof this.viewport.toggleAutoOrbit === "function") {
        e.preventDefault();
        this.viewport.toggleAutoOrbit();
        this._syncGraphicsControls();
      }
    }
  }

  // ---------------------------------------------------------------- Schnellsuche
  _fold(s) {
    return String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  _ideologyName(i) {
    const list = this.t("ideologies");
    const n = ((Number(i) || 0) % 5 + 5) % 5;
    return Array.isArray(list) ? list[n] : "";
  }

  nationName(id) {
    const r = this.viewport.world?.realms?.[id];
    if (r && r.name && !isGenericNationName(r.name)) return r.name;
    const generated = derivedNationName(this.sim, id, this.lang);
    if (generated) return generated;
    return r && r.name ? r.name : "#" + (Number(id) + 1);
  }

  /** Suchindex: Nationen, Staedte/Siedlungen, Provinzen (Namen aus der Kartenwelt, Werte aus dem Snapshot). */
  buildQuickSearchIndex() {
    const s = this.sim.snapshot;
    const w = this.viewport.world;
    if (!s) return [];
    const biomes = this.t("biomes") || [];
    const out = [];
    const cities = w?.cities || [];
    const cityByProv = new Map();
    for (const c of cities) if (!cityByProv.has(c.province)) cityByProv.set(c.province, c);
    (s.nations || []).forEach((n) => {
      const name = this.nationName(n.id);
      const ideo = this._ideologyName(w?.realms?.[n.id]?.ideology ?? (n.id % 5));
      const nProvinces = (this._nationSummary(n.id) || {}).provinces;
      out.push({
        kind: "nation", id: n.id, label: name,
        sub: this.t("qsKindNation") + " #" + (n.id + 1) + " · " + ideo + (Number.isFinite(Number(nProvinces)) ? " · " + nProvinces + " " + this.t("cmpProvinces") : ""),
        color: n.color ? "rgb(" + n.color.join(",") + ")" : null,
        keys: [name, "#" + (n.id + 1), "nation " + (n.id + 1), ideo],
        exact: [String(n.id + 1), "#" + (n.id + 1)],
      });
    });
    for (const c of cities) {
      const p = s.provinces[c.province];
      if (!p) continue;
      const nat = this.nationName(c.realm);
      out.push({
        kind: "city", id: c.province, cityId: c.id, label: c.name, capital: Boolean(c.capital),
        sub: this.t("qsKindCity") + " · " + this.t("qsProvincePrefix") + " #" + c.province + " · " + nat + (c.capital ? " · " + this.t("qsCapital") : ""),
        color: s.nations[c.realm]?.color ? "rgb(" + s.nations[c.realm].color.join(",") + ")" : null,
        keys: [c.name, nat, this.t("qsKindCity"), "#" + c.province],
        exact: [],
      });
    }
    (s.provinces || []).forEach((p) => {
      const nat = this.nationName(p.owner);
      const biome = biomes[p.biome % biomes.length] || "";
      const city = cityByProv.get(p.id);
      const provinceLabel = this._provinceDisplayName(p.id);
      const label = this.t("qsProvincePrefix") + " #" + p.id + (city ? " · " + city.name : (provinceLabel ? " · " + provinceLabel : ""));
      out.push({
        kind: "province", id: p.id, label,
        sub: nat + " · " + biome + " · " + this.t("popLabel") + " " + this.fmtInt(p.pop),
        color: s.nations[p.owner]?.color ? "rgb(" + s.nations[p.owner].color.join(",") + ")" : null,
        keys: [this.t("qsProvincePrefix") + " " + p.id, this.t("qsProvincePrefix") + " #" + p.id, "province " + p.id, "prov " + p.id, "#" + p.id, nat, biome, city ? city.name : "", provinceLabel],
        exact: [String(p.id), "#" + p.id],
      });
    });
    return out;
  }

  searchQuick(query, limit = 40) {
    const q = this._fold(query).trim();
    const idx = this.buildQuickSearchIndex();
    const order = { nation: 0, city: 1, province: 2 };
    if (!q) {
      const nations = idx.filter((e) => e.kind === "nation");
      const cities = idx.filter((e) => e.kind === "city").sort((a, b) => (b.capital ? 1 : 0) - (a.capital ? 1 : 0)).slice(0, 8);
      const provs = idx.filter((e) => e.kind === "province").slice(0, 6);
      return [...nations, ...cities, ...provs].slice(0, limit);
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    const scored = [];
    for (const e of idx) {
      const hay = e.keys.map((x) => this._fold(x));
      if (!tokens.every((tk) => hay.some((h) => h.includes(tk)) || e.exact.includes(tk))) continue;
      let score = 30 + order[e.kind] * 4;
      if (e.exact.includes(q)) score = e.kind === "province" ? 0 : 1;
      else if (hay.some((h) => h === q)) score = 2 + order[e.kind];
      else if (hay.some((h) => h.startsWith(q))) score = 8 + order[e.kind];
      else if (hay.some((h) => h.split(/[\s-]+/).some((wd) => wd.startsWith(q)))) score = 14 + order[e.kind];
      scored.push({ e, score });
    }
    scored.sort((a, b) => a.score - b.score || order[a.e.kind] - order[b.e.kind] || a.e.id - b.e.id);
    return scored.slice(0, limit).map((x) => x.e);
  }

  openQuickSearch(query = "") {
    if (this.unifiedSearch) return this.unifiedSearch.openPalette(null, typeof query === "string" ? query : "");
    const ov = document.getElementById("quickSearchOverlay");
    if (!ov) return false;
    if (this.shortcutsOpen) this.closeShortcuts();
    ov.hidden = false;
    this.qsOpen = true;
    const input = document.getElementById("quickSearchInput");
    input.value = typeof query === "string" ? query : "";
    this.qsIndex = 0;
    this._renderQuickSearch();
    input.focus();
    input.select();
    return true;
  }

  closeQuickSearch() {
    if (this.unifiedSearch?.isOpen()) { this.unifiedSearch.closePalette(); return true; }
    const ov = document.getElementById("quickSearchOverlay");
    if (!ov) return false;
    ov.hidden = true;
    this.qsOpen = false;
    const inp = document.getElementById("quickSearchInput");
    if (inp && document.activeElement === inp) inp.blur();
    return true;
  }

  setQuickSearchQuery(query) {
    const inp = document.getElementById("quickSearchInput");
    if (inp) inp.value = String(query ?? "");
    this.qsIndex = 0;
    this._renderQuickSearch();
    return this.qsResults.map((r) => ({ kind: r.kind, id: r.id, label: r.label }));
  }

  _renderQuickSearch() {
    const host = document.getElementById("quickSearchResults");
    if (!host) return;
    const q = document.getElementById("quickSearchInput")?.value || "";
    this.qsResults = this.searchQuick(q);
    if (this.qsIndex >= this.qsResults.length) this.qsIndex = Math.max(0, this.qsResults.length - 1);
    const kindLabel = { nation: this.t("qsKindNation"), city: this.t("qsKindCity"), province: this.t("qsKindProvince") };
    if (!this.qsResults.length) {
      host.innerHTML = '<div class="qs-empty">' + this._esc(this.t("qsNoResults")) + '</div>';
    } else {
      let lastKind = null;
      host.innerHTML = this.qsResults.map((r, i) => {
        let head = "";
        if (r.kind !== lastKind) {
          lastKind = r.kind;
          head = '<div class="qs-group" role="presentation">' + this._esc(this.t({ nation: "qsGroupNations", city: "qsGroupCities", province: "qsGroupProvinces" }[r.kind])) + '</div>';
        }
        return head + '<div class="qs-item' + (i === this.qsIndex ? " active" : "") + '" role="option" data-qs-idx="' + i + '" data-qs-kind="' + r.kind + '" data-qs-id="' + r.id + '" aria-selected="' + (i === this.qsIndex) + '">' +
          '<span class="qs-kind qs-kind-' + r.kind + '">' + (r.color ? '<span class="swatch" style="background:' + r.color + '"></span>' : "") + this._esc(kindLabel[r.kind]) + '</span>' +
          '<span class="qs-label">' + this._esc(r.label) + (r.capital ? ' <span class="qs-cap" title="' + this._esc(this.t("qsCapital")) + '">★</span>' : "") + '</span>' +
          '<span class="qs-sub">' + this._esc(r.sub) + '</span></div>';
      }).join("");
    }
    const cnt = document.getElementById("quickSearchCount");
    if (cnt) cnt.textContent = this.qsResults.length + " " + this.t("qsResults");
  }

  _syncQuickSearchActive(scroll = true) {
    const host = document.getElementById("quickSearchResults");
    if (!host) return;
    host.querySelectorAll("[data-qs-idx]").forEach((el) => {
      const on = Number(el.dataset.qsIdx) === this.qsIndex;
      el.classList.toggle("active", on);
      el.setAttribute("aria-selected", String(on));
      if (on && scroll) el.scrollIntoView({ block: "nearest" });
    });
  }

  moveQuickSearch(delta) {
    const n = this.qsResults.length;
    if (!n) return 0;
    this.qsIndex = (this.qsIndex + delta + n) % n;
    this._syncQuickSearchActive(true);
    return this.qsIndex;
  }

  /** Hauptstadt (groesste Stadt) einer Nation, sonst groesste Provinz nach Bevoelkerung. */
  nationHomeProvince(nationId) {
    const s = this.sim.snapshot;
    if (!s) return null;
    const nid = Number(nationId);
    const cities = (this.viewport.world?.cities || []).filter((c) => c.realm === nid && s.provinces[c.province]);
    const cap = cities.find((c) => c.capital) || [...cities].sort((a, b) => b.population - a.population)[0];
    if (cap) return cap.province;
    const provs = (s.provinces || []).filter((p) => p.owner === nid).sort((a, b) => b.pop - a.pop);
    return provs.length ? provs[0].id : null;
  }

  selectNationInInspector(nationId) {
    const nid = Number(nationId);
    if (this.compareOpen) this.setCompareOpen(false, { rerender: false });
    this.selectedNation = nid;
    this.activeNation = nid;
    this.selectInspectorTab("nations");
    this.renderNationsTab();
    return nid;
  }

  activateQuickSearchResult(index = this.qsIndex) {
    const r = this.qsResults[index];
    if (!r) return null;
    this.closeQuickSearch();
    let focus = null;
    if (r.kind === "nation") {
      const home = this.nationHomeProvince(r.id);
      if (home !== null) focus = this.focusProvince(home, { inspect: false, source: "quickSearch" });
      this.selectNationInInspector(r.id);
    } else {
      focus = this.focusProvince(r.id, { source: "quickSearch" });
      this.selectInspectorTab("province");
      this.renderProvinceInspector();
    }
    this.qsLastChoice = { kind: r.kind, id: r.id, label: r.label, focusProv: focus ? focus.id : null };
    return this.qsLastChoice;
  }

  // ---------------------------------------------------------------- Shortcuts-Uebersicht
  /** Nur echte, funktionierende Shortcuts/Steuerungen (siehe main.js, studio_ui.js, map_engine.js). */
  shortcutCatalog() {
    return [
      { group: "scGroupGeneral", items: [
        { keys: ["Ctrl", "K"], alt: ["Cmd", "K"], label: "scSearchOpen", id: "search" },
        { keys: ["/"], label: "scSearchSlash", id: "searchSlash" },
        { keys: ["?"], label: "scHelp", id: "help" },
        { keys: ["Esc"], label: "scEscDialogs", id: "esc" },
      ] },
      { group: "scGroupPanels", items: [
        { keys: ["L"], label: "scLedger", id: "ledger" },
        { keys: ["E"], label: "p23_ledgerTitle", id: "p23Ledger" },
        { keys: ["V"], label: "p23_compareTitle", id: "p23Compare" },
        { keys: ["P"], label: "p23_postcardTitle", id: "p23Postcard" },
        { keys: ["M"], label: "p24_market", id: "p24Market" },
      ] },
      { group: "scGroupSearch", items: [
        { keys: ["↑"], alt: ["↓"], label: "scSearchNav", id: "nav" },
        { keys: ["Enter"], label: "scSearchEnter", id: "enter" },
        { keys: ["Esc"], label: "scSearchEsc", id: "searchEsc" },
      ] },
      { group: "scGroupTime", items: [
        { keys: [this.lang === "en" ? "Space" : "Leertaste"], label: "scPlayPause", id: "space" },
      ] },
      { group: "scGroupMap", items: [
        { keys: ["1–9"], alt: ["0"], alt2: ["-"], label: "scLayers", id: "layers" },
        { keys: ["R"], label: "scResetCam", id: "reset" },
        { keys: ["O"], label: "scAutoOrbit", id: "autoOrbit" },
        { keys: [this.t("scMouseDrag")], label: "scPan", id: "pan", mouse: true },
        { keys: [this.t("scMouseRight")], label: "scOrbit", id: "orbit", mouse: true },
        { keys: [this.t("scMouseWheel")], label: "scZoom", id: "zoom", mouse: true },
        { keys: [this.t("scMouseClick")], label: "scPick", id: "pick", mouse: true },
      ] },
    ];
  }

  _renderShortcuts() {
    const host = document.getElementById("shortcutsBody");
    if (!host) return;
    const kb = (arr, mouse) => arr.map((x) => "<kbd" + (mouse ? ' class="mouse"' : "") + ">" + this._esc(x) + "</kbd>").join("");
    host.innerHTML = this.shortcutCatalog().map((g) => '<section class="sc-group" data-sc-group="' + g.group + '"><h3>' + this._esc(this.t(g.group)) + '</h3>' +
      g.items.map((it) => '<div class="sc-row" data-shortcut="' + it.id + '"><span class="sc-keys">' + kb(it.keys, it.mouse) +
        (it.alt ? '<span class="sc-or">/</span>' + kb(it.alt, it.mouse) : "") + (it.alt2 ? '<span class="sc-or">/</span>' + kb(it.alt2, it.mouse) : "") +
        '</span><span class="sc-label">' + this._esc(this.t(it.label)) + '</span></div>').join("") + '</section>').join("");
  }

  openShortcuts() {
    const ov = document.getElementById("shortcutsOverlay");
    if (!ov) return false;
    if (this.qsOpen) this.closeQuickSearch();
    this._renderShortcuts();
    const active = document.activeElement;
    this._shortcutsReturnFocus = active && active !== document.body && typeof active.focus === "function" ? active : document.getElementById("shortcutsBtn");
    ov.hidden = false;
    this.shortcutsOpen = true;
    document.getElementById("shortcutsBtn")?.setAttribute("aria-expanded", "true");
    document.getElementById("shortcutsCloseBtn")?.focus({ preventScroll: true });
    return true;
  }

  /** Chunk 106: Fokus bleibt im modalen Shortcuts-Dialog (Tab / Shift+Tab zyklisch). */
  _trapShortcutsFocus(e) {
    const card = document.querySelector("#shortcutsOverlay .shortcuts-card");
    if (!card) return;
    const f = [...card.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled && el.getClientRects().length > 0);
    if (!f.length) { e.preventDefault(); card.focus({ preventScroll: true }); return; }
    const first = f[0], last = f[f.length - 1];
    const cur = document.activeElement;
    if (!card.contains(cur)) { e.preventDefault(); (e.shiftKey ? last : first).focus({ preventScroll: true }); }
    else if (e.shiftKey && cur === first) { e.preventDefault(); last.focus({ preventScroll: true }); }
    else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus({ preventScroll: true }); }
  }

  closeShortcuts() {
    const ov = document.getElementById("shortcutsOverlay");
    if (!ov) return false;
    const wasOpen = this.shortcutsOpen;
    ov.hidden = true;
    this.shortcutsOpen = false;
    document.getElementById("shortcutsBtn")?.setAttribute("aria-expanded", "false");
    // Fokus zurueck zum ausloesenden Element (Topbar-Knopf ? oder vorher fokussiertes Element)
    const back = this._shortcutsReturnFocus;
    this._shortcutsReturnFocus = null;
    if (wasOpen && back && back.isConnected && typeof back.focus === "function" && back.getClientRects().length > 0) back.focus({ preventScroll: true });
    else if (ov.contains(document.activeElement)) document.activeElement.blur();
    return true;
  }

  toggleShortcuts() {
    return this.shortcutsOpen ? this.closeShortcuts() : this.openShortcuts();
  }

  // ---------------------------------------------------------------- Vergleichsansicht
  setCompareOpen(open, opts = {}) {
    const on = Boolean(open);
    this.compareOpen = on;
    const pane = document.getElementById("pane-compare");
    const btn = document.getElementById("compareToggleBtn");
    btn?.classList.toggle("active", on);
    btn?.setAttribute("aria-pressed", String(on));
    if (on) {
      document.querySelectorAll(".itab-pane").forEach((p) => p.classList.toggle("active", p === pane));
      document.querySelectorAll("[data-itab]").forEach((b) => b.classList.remove("active"));
      this.renderComparePane(true);
    } else if (opts.rerender !== false) {
      document.querySelectorAll(".itab-pane").forEach((p) => p.classList.toggle("active", p.id === "pane-" + this.activeInspectorTab));
      document.querySelectorAll("[data-itab]").forEach((b) => b.classList.toggle("active", b.dataset.itab === this.activeInspectorTab));
    } else {
      pane?.classList.remove("active");
    }
    return this.compareOpen;
  }

  toggleCompare() {
    return this.setCompareOpen(!this.compareOpen);
  }

  setCompareMode(mode) {
    if (mode !== "nations" && mode !== "provinces") return this.compareMode;
    this.compareMode = mode;
    this.renderComparePane(true);
    return mode;
  }

  setCompareSlot(slot, id, mode = this.compareMode) {
    const s = this.sim.snapshot;
    if (!s || (slot !== "a" && slot !== "b") || !this.compare[mode]) return false;
    const n = Number(id);
    const max = mode === "nations" ? (s.nations || []).length : (s.provinces || []).length;
    if (!Number.isInteger(n) || n < 0 || n >= max) return false;
    this.compare[mode][slot] = n;
    this.renderComparePane(true);
    return true;
  }

  swapCompare() {
    const c = this.compare[this.compareMode];
    [c.a, c.b] = [c.b, c.a];
    this.renderComparePane(true);
    return { ...c };
  }

  /** Aktuelle Auswahl: Nationen-Modus = gewaehlte Nation bzw. Besitzer der gewaehlten Provinz; Provinz-Modus = gewaehlte Provinz. */
  currentCompareSelection(mode = this.compareMode) {
    if (mode === "provinces") {
      const p = this.viewport.selectedProv;
      return p === null || p === undefined ? null : Number(p);
    }
    if (this.selectedNation !== null && this.selectedNation !== undefined) return Number(this.selectedNation);
    const p = this.viewport.selectedProv;
    const prov = p === null || p === undefined ? null : this.sim.snapshot?.provinces?.[p];
    return prov ? Number(prov.owner) : null;
  }

  useCurrentSelectionForCompare(slot) {
    const id = this.currentCompareSelection();
    if (id === null) { this.showToast(this.t("compareNoSelection")); return false; }
    const okSet = this.setCompareSlot(slot, id);
    if (okSet) this.showToast(this.t(slot === "a" ? "compareTakenA" : "compareTakenB"));
    return okSet;
  }

  _weightedSatisfaction(det, fallbackProv) {
    const st = det && det.strata;
    if (st) {
      let sum = 0, w = 0;
      for (const k of STRATA_KEYS) {
        const x = st[k];
        if (!x) continue;
        const pop = Math.max(0, Number(x.pop) || 0);
        sum += pop * (Number(x.satisfaction) || 0);
        w += pop;
      }
      if (w > 0) return sum / w;
    }
    return fallbackProv ? Math.max(0, 1 - (Number(fallbackProv.unrest) || 0)) : NaN;
  }

  nationCompareData(id) {
    const s = this.sim.snapshot;
    const n = s?.nations?.[id];
    if (!n) return null;
    const ns = this._nationSummary(id) || {};
    const provs = (s.provinces || []).filter((p) => p.owner === id);
    let unrest = 0, prosp = 0, satSum = 0, satW = 0;
    for (const p of provs) {
      unrest += Number(p.unrest) || 0;
      prosp += Number(p.prosperity) || 0;
      const sat = this._weightedSatisfaction(this.sim.getProvinceDetail ? this.sim.getProvinceDetail(p.id) : null, p);
      const pw = Number(p.pop) || 0;
      if (Number.isFinite(sat) && pw > 0) { satSum += sat * pw; satW += pw; }
    }
    const owned = new Set(provs.map((p) => p.id));
    let trade = 0;
    for (const r of s.routes || []) if (owned.has(r.fromProv) || owned.has(r.toProv)) trade += Number(r.volume) || 0;
    const tech = Number.isFinite(Number(ns.tech_count)) ? Number(ns.tech_count) : Number.isFinite(Number(ns.techs)) ? Number(ns.techs) : Number(n.techCount) || 0;
    return {
      id, pop: Number(n.pop) || 0, gdp: Number(n.gdp) || 0,
      satisfaction: satW > 0 ? satSum / satW : NaN,
      unrest: provs.length ? unrest / provs.length : 0,
      prosperity: provs.length ? prosp / provs.length : 0,
      tech, provinces: provs.length,
      cities: (s.cities || []).filter((c) => c.owner === id).length,
      trade, treasury: Number.isFinite(Number(ns.treasury)) ? Number(ns.treasury) : Number(n.treasury) || 0,
      debt: Number.isFinite(Number(ns.debt)) ? Number(ns.debt) : Number(n.debt) || 0,
      inflation: Number(n.inflation) || 0, gini: Number(n.gini) || 0, epoch: Number(n.epoch) || 0,
    };
  }

  provinceCompareData(id) {
    const s = this.sim.snapshot;
    const p = s?.provinces?.[id];
    if (!p) return null;
    const det = this.sim.getProvinceDetail ? this.sim.getProvinceDetail(id) : null;
    const goods = {};
    for (const k of GOODS_ORDER) {
      const g = det?.goods?.[k] || {};
      goods[k] = { supply: Number(g.supply) || 0, demand: Number(g.demand) || 0, balance: (Number(g.supply) || 0) - (Number(g.demand) || 0) };
    }
    return {
      id, owner: p.owner, pop: Number(p.pop) || 0, gdp: Number(p.gdp) || 0,
      satisfaction: this._weightedSatisfaction(det, p),
      unrest: Number(p.unrest) || 0,
      infrastructure: Number(det?.infrastructure) || 0,
      cityLevel: Number(p.cityLevel) || 0,
      prosperity: Number(p.prosperity) || 0,
      foodPrice: Number(p.foodPrice) || 0,
      goods,
    };
  }

  _cmpFmt(v, kind) {
    if (!Number.isFinite(v)) return "—";
    if (kind === "int") return this.fmtInt(v);
    if (kind === "pct") return this.fmtDec(v * 100, 1) + " %";
    if (kind === "dec2") return this.fmtDec(v, 2);
    if (kind === "num1") return this.fmtDec(v, 1);
    return String(v);
  }

  _cmpDeltaHtml(a, b, kind, better) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return '<span class="cmp-delta neutral">—</span>';
    const d = a - b;
    const eps = kind === "pct" ? 0.0005 : 0.005;
    let cls = "neutral";
    if (Math.abs(d) > eps) cls = (d > 0) === (better > 0) ? "good" : "bad";
    const sign = d > eps ? "+" : d < -eps ? "−" : "±";
    let txt;
    if (kind === "pct") txt = sign + this.fmtDec(Math.abs(d) * 100, 1) + " pp";
    else txt = sign + (kind === "int" ? this.fmtInt(Math.abs(d)) : this.fmtDec(Math.abs(d), kind === "num1" ? 1 : 2));
    let pct = "";
    if (kind !== "pct" && Math.abs(b) > 1e-9) {
      const p = (d / Math.abs(b)) * 100;
      pct = '<span class="cmp-pct">' + (p > 0 ? "+" : p < 0 ? "−" : "±") + this.fmtDec(Math.min(9999, Math.abs(p)), 0) + " %</span>";
    }
    return '<span class="cmp-delta ' + cls + '" data-delta="' + d + '">' + txt + pct + '</span>';
  }

  _compareOptions(mode, selected) {
    const s = this.sim.snapshot;
    if (!s) return "";
    if (mode === "nations") {
      return (s.nations || []).map((n) => '<option value="' + n.id + '"' + (n.id === selected ? " selected" : "") + '>#' + (n.id + 1) + " " + this._esc(this.nationName(n.id)) + '</option>').join("");
    }
    const cities = new Map();
    for (const c of this.viewport.world?.cities || []) if (!cities.has(c.province)) cities.set(c.province, c.name);
    return (s.provinces || []).map((p) => '<option value="' + p.id + '"' + (p.id === selected ? " selected" : "") + '>#' + p.id + (cities.has(p.id) ? " " + this._esc(cities.get(p.id)) : "") + " · " + this._esc(this.nationName(p.owner)) + '</option>').join("");
  }

  _compareHeadHtml(mode, id, slot) {
    const s = this.sim.snapshot;
    if (mode === "nations") {
      const n = s.nations[id];
      const col = n?.color ? "rgb(" + n.color.join(",") + ")" : "#888";
      return '<div class="cmp-head" data-cmp-head="' + slot + '"><span class="cmp-slot">' + slot.toUpperCase() + '</span><span class="swatch" style="background:' + col + '"></span><span class="cmp-name" title="' + this._esc(this.nationName(id)) + '">' + this._esc(this.nationName(id)) + '</span></div>';
    }
    const p = s.provinces[id];
    const n = p ? s.nations[p.owner] : null;
    const col = n?.color ? "rgb(" + n.color.join(",") + ")" : "#888";
    return '<div class="cmp-head" data-cmp-head="' + slot + '"><span class="cmp-slot">' + slot.toUpperCase() + '</span><span class="swatch" style="background:' + col + '"></span><span class="cmp-name">' + this.t("qsProvincePrefix") + " #" + id + '</span></div>';
  }

  renderComparePane(force = false) {
    const host = document.getElementById("pane-compare");
    const s = this.sim.snapshot;
    if (!host || !s || !this.compareOpen) return;
    const mode = this.compareMode;
    const c = this.compare[mode];
    const list = mode === "nations" ? s.nations : s.provinces;
    if (!list || !list.length) return;
    c.a = Math.max(0, Math.min(list.length - 1, Number(c.a) || 0));
    c.b = Math.max(0, Math.min(list.length - 1, Number(c.b) || 0));
    // Struktur nur bei Modus-/Sprachwechsel neu bauen; Werte sonst live aktualisieren (Dropdown-Fokus bleibt erhalten)
    const sig = mode + "|" + this.lang + "|" + list.length;
    if (force || host.dataset.sig !== sig) {
      host.dataset.sig = sig;
      host.innerHTML = '<div class="cmp-top"><span class="cmp-title">' + this._esc(this.t("compareTitle")) + '</span><span class="cmp-live" id="compareLive"></span></div>' +
        '<div class="cmp-modes seg-bar" id="compareModes" role="group">' +
          '<button type="button" class="seg-btn" data-cmp-mode="nations">' + this._esc(this.t("compareModeNations")) + '</button>' +
          '<button type="button" class="seg-btn" data-cmp-mode="provinces">' + this._esc(this.t("compareModeProvinces")) + '</button></div>' +
        '<div class="cmp-selects">' +
          '<label class="cmp-sel"><span class="cmp-slot">A</span><select id="compareSelectA"></select></label>' +
          '<label class="cmp-sel"><span class="cmp-slot">B</span><select id="compareSelectB"></select></label>' +
        '</div>' +
        '<div class="cmp-actions">' +
          '<button type="button" class="btn sm" id="compareUseA" title="' + this._esc(this.t("compareUseTip")) + '">' + this._esc(this.t("compareUseA")) + '</button>' +
          '<button type="button" class="btn sm" id="compareUseB" title="' + this._esc(this.t("compareUseTip")) + '">' + this._esc(this.t("compareUseB")) + '</button>' +
          '<button type="button" class="btn sm" id="compareSwapBtn">' + this._esc(this.t("compareSwap")) + '</button>' +
        '</div>' +
        '<div class="cmp-heads" id="compareHeads"></div>' +
        '<table class="data-table cmp-table" id="compareTable"><thead><tr><th>' + this._esc(this.t("compareMetric")) + '</th><th class="cmp-col-a">A</th><th class="cmp-col-b">B</th><th>' + this._esc(this.t("compareDelta")) + '</th></tr></thead><tbody id="compareBody"></tbody></table>' +
        '<div id="compareGoodsWrap"></div>';
      host.querySelectorAll("[data-cmp-mode]").forEach((b) => b.addEventListener("click", () => this.setCompareMode(b.dataset.cmpMode)));
      host.querySelector("#compareSelectA").addEventListener("change", (e) => this.setCompareSlot("a", Number(e.target.value)));
      host.querySelector("#compareSelectB").addEventListener("change", (e) => this.setCompareSlot("b", Number(e.target.value)));
      host.querySelector("#compareUseA").addEventListener("click", () => this.useCurrentSelectionForCompare("a"));
      host.querySelector("#compareUseB").addEventListener("click", () => this.useCurrentSelectionForCompare("b"));
      host.querySelector("#compareSwapBtn").addEventListener("click", () => this.swapCompare());
    }
    host.dataset.mode = mode;
    host.dataset.a = String(c.a);
    host.dataset.b = String(c.b);
    host.dataset.tick = String(s.tick);
    host.querySelectorAll("[data-cmp-mode]").forEach((b) => b.classList.toggle("active", b.dataset.cmpMode === mode));
    const selA = host.querySelector("#compareSelectA"), selB = host.querySelector("#compareSelectB");
    const optsSig = mode + "|" + this.lang + "|" + list.length + "|" + (s.nations || []).length;
    if (selA.dataset.opts !== optsSig) {
      selA.innerHTML = this._compareOptions(mode, c.a);
      selB.innerHTML = this._compareOptions(mode, c.b);
      selA.dataset.opts = optsSig;
      selB.dataset.opts = optsSig;
    }
    if (document.activeElement !== selA) selA.value = String(c.a);
    if (document.activeElement !== selB) selB.value = String(c.b);
    host.querySelector("#compareLive").textContent = this.t("compareLive") + " " + s.tick;
    host.querySelector("#compareHeads").innerHTML = this._compareHeadHtml(mode, c.a, "a") + this._compareHeadHtml(mode, c.b, "b");

    const A = mode === "nations" ? this.nationCompareData(c.a) : this.provinceCompareData(c.a);
    const B = mode === "nations" ? this.nationCompareData(c.b) : this.provinceCompareData(c.b);
    if (!A || !B) return;
    const rows = mode === "nations" ? [
      ["pop", "popLabel", "int", 1], ["gdp", "gdpLabel", "int", 1], ["satisfaction", "cmpSatisfaction", "pct", 1],
      ["unrest", "unrestLabel", "pct", -1], ["prosperity", "cmpProsperity", "pct", 1], ["tech", "cmpTech", "int", 1],
      ["provinces", "cmpProvinces", "int", 1], ["cities", "cmpCities", "int", 1], ["trade", "cmpTrade", "int", 1],
      ["treasury", "cmpTreasury", "int", 1], ["debt", "cmpDebt", "int", -1], ["inflation", "cmpInflation", "pct", -1], ["gini", "cmpGini", "dec2", -1],
    ] : [
      ["pop", "popLabel", "int", 1], ["gdp", "gdpLabel", "int", 1], ["satisfaction", "cmpSatisfaction", "pct", 1],
      ["unrest", "unrestLabel", "pct", -1], ["infrastructure", "cmpInfra", "pct", 1], ["cityLevel", "cmpUrban", "int", 1],
      ["prosperity", "cmpProsperity", "pct", 1], ["foodPrice", "cmpFoodPrice", "dec2", -1],
    ];
    host.querySelector("#compareBody").innerHTML = rows.map(([key, label, kind, better]) =>
      '<tr data-cmp-metric="' + key + '" data-a="' + A[key] + '" data-b="' + B[key] + '"><td class="cmp-metric" title="' + this._esc(this.t(better < 0 ? "cmpLowerBetter" : "cmpHigherBetter")) + '">' + this._esc(this.t(label)) + '</td>' +
      '<td class="cmp-a">' + this._cmpFmt(A[key], kind) + '</td><td class="cmp-b">' + this._cmpFmt(B[key], kind) + '</td>' +
      '<td class="cmp-d">' + this._cmpDeltaHtml(A[key], B[key], kind, better) + '</td></tr>').join("");

    const gw = host.querySelector("#compareGoodsWrap");
    if (mode === "provinces") {
      const score = (k) => Math.abs(A.goods[k].balance) + Math.abs(B.goods[k].balance) + 0.001 * (A.goods[k].supply + A.goods[k].demand + B.goods[k].supply + B.goods[k].demand);
      const top = [...GOODS_ORDER].sort((x, y) => score(y) - score(x)).slice(0, 6);
      gw.innerHTML = '<div class="sec-head cmp-goods-head">' + this._esc(this.t("cmpTopGoods")) + '</div>' +
        '<table class="data-table cmp-table cmp-goods" id="compareGoodsTable"><thead><tr><th>' + this._esc(this.t("pdGoodCol")) + '</th><th>A</th><th>B</th><th>' + this._esc(this.t("compareDelta")) + '</th></tr></thead><tbody>' +
        top.map((k) => {
          const a = A.goods[k].balance, b = B.goods[k].balance;
          const cell = (g) => '<span class="bal-cell ' + this._balanceInfo(g.supply, g.demand).cls + '" title="' + this._esc(this.t("pdSupplyCol")) + " " + this.fmtDec(g.supply, 1) + " / " + this._esc(this.t("pdDemandCol")) + " " + this.fmtDec(g.demand, 1) + '">' + this._signed(g.balance, 1) + '</span>';
          return '<tr data-cmp-good="' + k + '" data-a="' + a + '" data-b="' + b + '"><td class="cmp-metric">' + this._esc(this._goodName(k)) + '</td><td>' + cell(A.goods[k]) + '</td><td>' + cell(B.goods[k]) + '</td><td class="cmp-d">' + this._cmpDeltaHtml(a, b, "num1", 1) + '</td></tr>';
        }).join("") + '</tbody></table>';
    } else {
      gw.innerHTML = "";
    }
    // Chunk 102: Side-by-Side Provinz-Vergleich (Phase-8-Kennzahlen) im Vergleichsmodus
    if (this.phase8Economy && typeof this.phase8Economy.compareHtml === "function") {
      let mount = host.querySelector("#p8CompareMount");
      if (!mount) {
        mount = document.createElement("div");
        mount.id = "p8CompareMount";
        mount.className = "p8-cockpit p8cmp-mount";
        host.appendChild(mount);
      }
      mount.innerHTML = this.phase8Economy.compareHtml("cmp_");
      this.phase8Economy.bindCompare(mount);
    }
  }

  // ------------------------------------------------------------------ Chunk 105: Phase 9 geopolitisch-reaktives Audio
  /**
   * Geopolitische Spannung aus der Simulation:
   * warIntensity = max(aktive Kriege / Nationenpaare, max. Frontdruck),
   * allianceDensity = aktive Pakte / Nationenpaare,
   * institutionStability = mittlere institution_quality.
   */
  computeGeopoliticalTension() {
    const sim = this.sim;
    const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
    if (!sim || typeof sim.getPhase9Metrics !== "function") return null;
    const p9 = sim.getPhase9Metrics();
    const n = Math.max(0, (p9.nations || []).length);
    const pairs = Math.max(1, (n * (n - 1)) / 2);
    const wars = Array.isArray(sim.metrics?.diplomacy?.wars) ? sim.metrics.diplomacy.wars.length : (Number(sim.metrics?.wars_active) || 0);
    let maxFront = 0;
    for (const p of p9.provinces || []) maxFront = Math.max(maxFront, Number(p.frontline_pressure) || 0);
    const pacts = (p9.diplomatic_pacts || []).length;
    const stab = n ? (p9.nations.reduce((a, x) => a + (Number(x.institution_quality) || 0), 0) / n) : 0;
    return {
      warIntensity: clamp01(Math.max(wars / pairs, maxFront)),
      allianceDensity: clamp01(pacts / pairs),
      institutionStability: clamp01(stab),
      maxFront,
      wars,
      pacts,
    };
  }

  syncPhase9Audio() {
    const audio = this.audio;
    const geo = this.computeGeopoliticalTension();
    if (!geo) return null;
    if (audio && typeof audio.setGeopoliticalTension === "function") {
      audio.setGeopoliticalTension({ warIntensity: geo.warIntensity, allianceDensity: geo.allianceDensity, institutionStability: geo.institutionStability });
    }
    this.phase9AudioTension = geo;

    // Frontdurchbruch: Provinz ueberschreitet neu 0,6 Frontdruck oder der Hoechstdruck springt um >= 0,25 (Abklingzeit 8 s)
    const provs = this.sim.getPhase9Metrics().provinces || [];
    const hot = new Set(provs.filter((p) => (Number(p.frontline_pressure) || 0) >= 0.6).map((p) => Number(p.id)));
    const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (this._p9HotFronts) {
      let spike = false;
      for (const id of hot) if (!this._p9HotFronts.has(id)) spike = true;
      if (geo.maxFront - (this._p9PrevMaxFront || 0) >= 0.25) spike = true;
      if (spike && now - (this._p9BreakthroughAt ?? -1e9) >= 8000) {
        this._p9BreakthroughAt = now;
        this.onPhase9Event("frontline_breakthrough");
      }
    }
    this._p9HotFronts = hot;
    this._p9PrevMaxFront = geo.maxFront;
    return geo;
  }

  /** Phase-9-Ereignissignal abspielen und fuer Testhooks protokollieren. */
  onPhase9Event(kind, intensity) {
    if (!this.phase9AudioEvents) this.phase9AudioEvents = [];
    this.phase9AudioEvents.push({ kind, intensity: intensity ?? null, tick: Number(this.sim?.snapshot?.tick) || 0 });
    if (this.phase9AudioEvents.length > 50) this.phase9AudioEvents.shift();
    const audio = this.audio;
    if (!audio || typeof audio.playEvent !== "function") return false;
    if (intensity === undefined) audio.playEvent(kind);
    else audio.playEvent(kind, intensity);
    return true;
  }

  renderCultureTab() {
    this.phase10CultureEditor?.render();
  }

  /** Berechnet Klangwerk-Phase-10-Kulturstimmung (0..1) aus metrics.phase10. */
  computePhase10AudioMood() {
    const sim = this.sim;
    if (!sim || typeof sim.getPhase10 !== "function") return null;
    const p10 = sim.getPhase10();
    const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    const n = p10.nations.length;
    const p = p10.provinces.length;
    const literacy = n ? p10.nations.reduce((s, x) => s + (Number(x.literacy_rate) || 0), 0) / n : 0;
    const ecoHealth = p ? p10.provinces.reduce((s, x) => {
      const f = clamp01(Number(x.forest_cover) || 0);
      const so = clamp01(Number(x.soil_fertility) || 0);
      const po = clamp01(Number(x.pollution_index) || 0);
      return s + (0.45 * f + 0.35 * so + 0.2 * (1 - po));
    }, 0) / p : 0.5;
    const maxGold = n ? Math.max(...p10.nations.map((x) => Number(x.golden_age_ticks) || 0)) : 0;
    const goldenAgeIntensity = clamp01(maxGold / 20);
    return {
      literacy: clamp01(literacy),
      ecologyHealth: clamp01(ecoHealth),
      goldenAgeIntensity,
      climateAnomaly: Number(p10.climate_anomaly) || 0,
    };
  }

  /** Phase-10-Kultur-Leitmotiv & Ereignis-Signale (mit Cooldown) an StudioAudio uebertragen. */
  syncPhase10Audio() {
    const mood = this.computePhase10AudioMood();
    if (!mood) return null;
    const audio = this.audio;
    if (audio && typeof audio.setCulturalMood === "function") {
      audio.setCulturalMood({
        literacy: mood.literacy,
        ecologyHealth: mood.ecologyHealth,
        goldenAgeIntensity: mood.goldenAgeIntensity,
      });
    }
    this.phase10AudioMood = mood;

    const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (!this._p10EventCooldowns) this._p10EventCooldowns = {};
    const canFire = (k) => now - (this._p10EventCooldowns[k] ?? -1e9) >= 6000;
    const prev = this._p10PrevMood;
    if (prev) {
      if (mood.goldenAgeIntensity > 0 && prev.goldenAgeIntensity === 0 && canFire("golden_age")) {
        this._p10EventCooldowns.golden_age = now;
        this.onPhase10Event("golden_age", 0.9);
      } else if (Math.abs(mood.climateAnomaly - prev.climateAnomaly) >= 0.15 && canFire("climate_event")) {
        this._p10EventCooldowns.climate_event = now;
        this.onPhase10Event("climate_event", 0.8);
      } else if (mood.literacy - prev.literacy >= 0.08 && canFire("cultural_renaissance")) {
        this._p10EventCooldowns.cultural_renaissance = now;
        this.onPhase10Event("cultural_renaissance", 0.85);
      }
    }
    this._p10PrevMood = mood;
    return mood;
  }

  /** Phase-10-Ereignissignal (golden_age | climate_event | cultural_renaissance) abspielen & protokollieren. */
  onPhase10Event(kind, intensity) {
    if (!this.phase10AudioEvents) this.phase10AudioEvents = [];
    this.phase10AudioEvents.push({ kind, intensity: intensity ?? null, tick: Number(this.sim?.snapshot?.tick) || 0 });
    if (this.phase10AudioEvents.length > 50) this.phase10AudioEvents.shift();
    const audio = this.audio;
    if (!audio || typeof audio.playEvent !== "function") return false;
    if (intensity === undefined) audio.playEvent(kind);
    else audio.playEvent(kind, intensity);
    return true;
  }

  renderFinanceTab() {
    this.phase11FinanceTech?.render();
  }

  /** Berechnet Klangwerk-Phase-11-Finanz-/Seehandelsstimmung (0..1) aus metrics.phase11. */
  computePhase11AudioMood() {
    const sim = this.sim;
    if (!sim || typeof sim.getPhase11 !== "function") return null;
    const p11 = sim.getPhase11();
    if (!p11 || !p11.nations.length) return null;
    const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    const n = p11.nations.length;
    const maritimeActivity = clamp01((Number(p11.global?.total_maritime_trade) || 0) / 400);
    const bankStress = clamp01(p11.nations.reduce((s, x) => s + (Number(x.bank_stress) || 0), 0) / n);
    const techProgress = clamp01((Number(p11.global?.total_techs_unlocked) || 0) / Math.max(1, n * 12));
    return {
      maritimeActivity,
      bankStress,
      techProgress,
      activeCrises: Number(p11.global?.active_crises) || 0,
      totalTechs: Number(p11.global?.total_techs_unlocked) || 0,
      portCount: p11.ports.filter((pt) => (Number(pt.port_level) || 0) >= 1).length,
    };
  }

  /** Phase-11-Finanz-/Seehandels-Klangschicht & Ereignissignale an StudioAudio uebertragen. */
  syncPhase11Audio() {
    const mood = this.computePhase11AudioMood();
    if (!mood) return null;
    const audio = this.audio;
    if (audio && typeof audio.setFinanceMaritimeMood === "function") {
      audio.setFinanceMaritimeMood({
        maritimeActivity: mood.maritimeActivity,
        bankStress: mood.bankStress,
        techProgress: mood.techProgress,
      });
    }
    this.phase11AudioMood = mood;

    const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (!this._p11EventCooldowns) this._p11EventCooldowns = {};
    const canFire = (k) => now - (this._p11EventCooldowns[k] ?? -1e9) >= 6000;
    const prev = this._p11PrevMood;
    if (prev) {
      if (mood.totalTechs > prev.totalTechs && canFire("tech_breakthrough")) {
        this._p11EventCooldowns.tech_breakthrough = now;
        this.onPhase11Event("tech_breakthrough", 0.9);
      } else if (mood.activeCrises > prev.activeCrises && canFire("financial_crisis")) {
        this._p11EventCooldowns.financial_crisis = now;
        this.onPhase11Event("financial_crisis", 0.85);
      } else if (mood.portCount > prev.portCount && canFire("port_opened")) {
        this._p11EventCooldowns.port_opened = now;
        this.onPhase11Event("port_opened", 0.85);
      }
    }
    this._p11PrevMood = mood;
    return mood;
  }

  /** Phase-11-Ereignissignal (tech_breakthrough | financial_crisis | port_opened) abspielen & protokollieren. */
  onPhase11Event(kind, intensity) {
    if (!this.phase11AudioEvents) this.phase11AudioEvents = [];
    this.phase11AudioEvents.push({ kind, intensity: intensity ?? null, tick: Number(this.sim?.snapshot?.tick) || 0 });
    if (this.phase11AudioEvents.length > 50) this.phase11AudioEvents.shift();
    const audio = this.audio;
    if (!audio || typeof audio.playEvent !== "function") return false;
    if (intensity === undefined) audio.playEvent(kind);
    else audio.playEvent(kind, intensity);
    return true;
  }


  renderSocietyTab() {
    this.phase12Demographics?.render();
  }

  /** Speist Phase-12-Demografie (Staedte, Migrationsstroeme, Overlays 23-25) in den Viewport. */
  syncPhase12Viewport(metrics) {
    const vp = this.viewport;
    if (!vp || typeof vp.syncPhase12State !== "function") return null;
    const sim = this.sim;
    if (metrics && typeof metrics === "object" && metrics.phase12 && typeof sim?.getPhase12 !== "function") return vp.syncPhase12State(metrics.phase12);
    return vp.syncPhase12State(sim);
  }

  /** Berechnet Klangwerk-Phase-12-Demografiestimmung (0..1) aus metrics.phase12. */
  computePhase12AudioMood() {
    const sim = this.sim;
    if (!sim || typeof sim.getPhase12 !== "function") return null;
    const p12 = sim.getPhase12();
    if (!p12 || !p12.has_phase12 || !p12.nations.length) return null;
    const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    const g = p12.global || {};
    const pop = Math.max(1, Number(sim.metrics?.world_pop) || 1);
    return {
      urbanization: clamp01(Number(g.avg_urbanization) || 0),
      socialTension: clamp01(Number(g.avg_social_tension) || 0),
      // Migrationsvolumen relativ zur Weltbevoelkerung (Promille-Skala, 4 Promille = volle Intensitaet)
      migrationIntensity: clamp01(((Number(g.total_migration_volume) || 0) / pop) * 250),
      metropolises: Number(g.total_metropolises) || 0,
      strikes: Number(g.active_strikes) || 0,
      migrationVolume: Number(g.total_migration_volume) || 0,
    };
  }

  /** Phase-12-Demografie-Klangschicht & Ereignissignale (ohne Dauerfeuer: Schwellen-Uebergaenge + 6 s Sperre). */
  syncPhase12Audio(metrics) {
    const mood = this.computePhase12AudioMood();
    if (!mood) return null;
    const audio = this.audio;
    if (audio && typeof audio.setDemographicMood === "function") {
      audio.setDemographicMood({
        urbanization: mood.urbanization,
        socialTension: mood.socialTension,
        migrationIntensity: mood.migrationIntensity,
      });
    }
    this.phase12AudioMood = mood;
    const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (!this._p12EventCooldowns) this._p12EventCooldowns = {};
    const canFire = (k) => now - (this._p12EventCooldowns[k] ?? -1e9) >= 6000;
    const prev = this._p12PrevMood;
    if (prev) {
      if (mood.metropolises > prev.metropolises && canFire("metropolis_born")) {
        this._p12EventCooldowns.metropolis_born = now;
        this.onPhase12Event("metropolis_born", 0.85);
      }
      if (mood.strikes > prev.strikes && canFire("labor_strike")) {
        this._p12EventCooldowns.labor_strike = now;
        this.onPhase12Event("labor_strike", Math.max(0.4, Math.min(1, (mood.strikes - prev.strikes) / 5)));
      }
      const jump = mood.migrationVolume - prev.migrationVolume;
      if (prev.migrationVolume > 0 && jump > Math.max(8, prev.migrationVolume * 0.35) && canFire("migration_wave")) {
        this._p12EventCooldowns.migration_wave = now;
        this.onPhase12Event("migration_wave", 0.8);
      }
    }
    this._p12PrevMood = mood;
    return mood;
  }

  /** Phase-12-Ereignissignal (metropolis_born | labor_strike | migration_wave) abspielen & protokollieren. */
  onPhase12Event(kind, intensity) {
    if (!this.phase12AudioEvents) this.phase12AudioEvents = [];
    this.phase12AudioEvents.push({ kind, intensity: intensity ?? null, tick: Number(this.sim?.snapshot?.tick) || 0 });
    if (this.phase12AudioEvents.length > 50) this.phase12AudioEvents.shift();
    const audio = this.audio;
    if (!audio || typeof audio.playEvent !== "function") return false;
    if (intensity === undefined) audio.playEvent(kind);
    else audio.playEvent(kind, intensity);
    return true;
  }


  /** Hilfsmethode zum Umschalten des Karten-Overlays inkl. Button-Sync. */
  setOverlay(id) {
    this.viewport?.setOverlay?.(id);
    this._syncViewportButtons?.();
    if (this.activeInspectorTab === "justice") this.renderJusticeTab();
    if (this.activeInspectorTab === "science") this.renderScienceTab();
    return this.viewport?.overlay;
  }

  renderEnergyTab() {
    this.phase13Energy?.render();
  }

  /** Speist Phase-13-Energie (Kraftwerke, Verbundnetz, Megaprojekte, Overlays 26-28) in den Viewport. */
  syncPhase13Viewport(metrics) {
    const vp = this.viewport;
    if (!vp || typeof vp.syncPhase13State !== "function") return null;
    const sim = this.sim;
    if (metrics && typeof metrics === "object" && metrics.phase13 && typeof sim?.getPhase13 !== "function") return vp.syncPhase13State(metrics.phase13);
    return vp.syncPhase13State(sim);
  }

  /** Berechnet Klangwerk-Phase-13-Energiestimmung (0..1) aus metrics.phase13. */
  computePhase13AudioMood() {
    const sim = this.sim;
    if (!sim || typeof sim.getPhase13 !== "function") return null;
    const p13 = sim.getPhase13();
    if (!p13 || !p13.has_phase13 || !p13.nations.length) return null;
    const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    const g = p13.global || {};
    const supply = Math.max(1, Number(g.total_supply_mw) || 0);
    const demand = Math.max(0, Number(g.total_demand_mw) || 0);
    const maxBlackout = p13.nations.reduce((mx, n) => Math.max(mx, Number(n.blackout_risk) || 0), 0);
    const avgStress = (p13.grid_lines || []).length
      ? (p13.grid_lines.reduce((s, l) => s + (Number(l.stress) || 0), 0) / p13.grid_lines.length)
      : 0;
    return {
      gridLoad: clamp01(Math.max(demand / supply, avgStress)),
      cleanShare: clamp01(Number(g.clean_share) || 0),
      blackoutRisk: clamp01(maxBlackout),
      blackoutProvinces: Math.max(0, Math.round(Number(g.blackout_provinces) || 0)),
      completedMegaprojects: Math.max(0, Math.round(Number(g.completed_megaprojects) || 0)),
    };
  }

  /** Phase-13-Energie-Klangschicht & Ereignissignale (ohne Dauerfeuer: Schwellen-Uebergaenge + 6 s Sperre). */
  syncPhase13Audio(metrics) {
    const mood = this.computePhase13AudioMood();
    if (!mood) return null;
    const audio = this.audio;
    if (audio && typeof audio.setEnergyMood === "function") {
      audio.setEnergyMood({
        gridLoad: mood.gridLoad,
        cleanShare: mood.cleanShare,
        blackoutRisk: mood.blackoutRisk,
      });
    }
    const prev = this.phase13AudioMood;
    this.phase13AudioMood = mood;
    const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (!this._p13EventCooldowns) this._p13EventCooldowns = {};
    const canFire = (k) => (now - (this._p13EventCooldowns[k] || 0)) >= 6000;
    if (prev) {
      if (mood.completedMegaprojects > prev.completedMegaprojects && canFire("megaproject_complete")) {
        this._p13EventCooldowns.megaproject_complete = now;
        this.onPhase13Event("megaproject_complete", 0.9);
      }
      if ((mood.blackoutProvinces > prev.blackoutProvinces || (mood.blackoutRisk >= 0.55 && prev.blackoutRisk < 0.55)) && canFire("grid_blackout")) {
        this._p13EventCooldowns.grid_blackout = now;
        this.onPhase13Event("grid_blackout", Math.max(0.5, mood.blackoutRisk));
      }
      if (mood.cleanShare >= 0.65 && prev.cleanShare < 0.65 && canFire("clean_transition")) {
        this._p13EventCooldowns.clean_transition = now;
        this.onPhase13Event("clean_transition", 0.85);
      }
    }
    return mood;
  }

  /** Phase-13-Ereignissignal (megaproject_complete | grid_blackout | clean_transition) abspielen & protokollieren. */
  onPhase13Event(kind, intensity) {
    if (!this.phase13AudioEvents) this.phase13AudioEvents = [];
    this.phase13AudioEvents.push({ kind, intensity: intensity ?? null, tick: Number(this.sim?.snapshot?.tick) || 0 });
    if (this.phase13AudioEvents.length > 50) this.phase13AudioEvents.shift();
    const audio = this.audio;
    if (!audio || typeof audio.playEvent !== "function") return false;
    return audio.playEvent(kind, intensity);
  }

  renderCrisisTab() {
    this.phase14Crisis?.render();
  }

  /** Speist Phase-14-Krise (Katastrophenherde, Zivilschutz-Standorte, Hilfseinsätze, Overlays 29-31) in den Viewport. */
  syncPhase14Viewport(metrics) {
    const vp = this.viewport;
    if (!vp || typeof vp.syncPhase14State !== "function") return null;
    const sim = this.sim;
    if (metrics && typeof metrics === "object" && metrics.phase14 && typeof sim?.getPhase14 !== "function") return vp.syncPhase14State(metrics.phase14);
    return vp.syncPhase14State(sim);
  }

  /** Berechnet Klangwerk-Phase-14-Krisenstimmung (0..1) aus metrics.phase14. */
  computePhase14AudioMood() {
    const sim = this.sim;
    if (!sim || typeof sim.getPhase14 !== "function") return null;
    const p14 = sim.getPhase14();
    if (!p14 || !p14.has_phase14 || !p14.nations.length) return null;
    const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    const g = p14.global || {};
    const hz = p14.hazards || [];
    const stormKinds = new Set(["cyclone", "flood"]);
    const stormSev = hz.filter((h) => stormKinds.has(h.kind)).reduce((mx, h) => Math.max(mx, Number(h.severity) || 0), 0);
    const maxSev = hz.reduce((mx, h) => Math.max(mx, Number(h.severity) || 0), 0);
    const active = Math.max(0, Number(g.active_disasters) || 0);
    const clim = Number(g.climate_hazard_multiplier) || 1;
    const ops = p14.relief_ops || [];
    const opsProgress = ops.length ? ops.reduce((s, o) => s + (Number(o.progress) || 0), 0) / ops.length / 100 : 0;
    return {
      stormIntensity: clamp01(Math.max(stormSev, (clim - 1) * 1.5, hz.some((h) => stormKinds.has(h.kind)) ? 0.3 : 0)),
      hazardAlert: clamp01(Math.max(maxSev, (Number(g.mean_hazard_risk) || 0) * 0.8 + Math.min(active, 6) * 0.05)),
      recoveryMomentum: clamp01(Math.max(ops.length ? 0.35 + 0.5 * opsProgress : 0, (Number(g.mean_resilience) || 0) * 0.6)),
      activeDisasters: active,
      totalSeen: Math.max(0, Math.round(Number(g.total_disasters_seen) || 0)),
    };
  }

  /** Phase-14-Krisen-Klangschicht & Ereignissignale (disaster_strike, emergency_mobilized, reconstruction_complete). */
  syncPhase14Audio(metrics) {
    const mood = this.computePhase14AudioMood();
    if (!mood) return null;
    const vp = this.viewport;
    if (vp && typeof vp.bindPhase14Audio === "function" && this.audio) vp.bindPhase14Audio(this.audio);
    if (vp && typeof vp.setCrisisMood === "function" && vp._phase14Audio) {
      vp.setCrisisMood({ stormIntensity: mood.stormIntensity, hazardAlert: mood.hazardAlert, recoveryMomentum: mood.recoveryMomentum });
    } else if (this.audio && typeof this.audio.setCrisisMood === "function") {
      this.audio.setCrisisMood({ stormIntensity: mood.stormIntensity, hazardAlert: mood.hazardAlert, recoveryMomentum: mood.recoveryMomentum });
    }
    this.phase14AudioMood = mood;
    const sim = this.sim;
    const events = sim && typeof sim.detectPhase14Events === "function" ? sim.detectPhase14Events() : [];
    const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (!this._p14EventCooldowns) this._p14EventCooldowns = {};
    const fired = new Set();
    for (const ev of events) {
      if (fired.has(ev.type)) continue;
      if (now - (this._p14EventCooldowns[ev.type] || 0) < 4000) continue;
      fired.add(ev.type);
      this._p14EventCooldowns[ev.type] = now;
      this.onPhase14Event(ev.type, ev.intensity);
    }
    return mood;
  }

  /** Phase-14-Ereignissignal (disaster_strike | emergency_mobilized | reconstruction_complete) abspielen & protokollieren. */
  onPhase14Event(kind, intensity) {
    if (!this.phase14AudioEvents) this.phase14AudioEvents = [];
    this.phase14AudioEvents.push({ kind, intensity: intensity ?? null, tick: Number(this.sim?.snapshot?.tick) || 0 });
    if (this.phase14AudioEvents.length > 50) this.phase14AudioEvents.shift();
    const vp = this.viewport;
    if (vp && typeof vp.playPhase14Sfx === "function" && (vp._phase14Audio || vp.audio)) return vp.playPhase14Sfx(kind, intensity);
    const audio = this.audio;
    if (!audio) return false;
    const play = audio.playEventSfx || audio.playEvent;
    if (typeof play !== "function") return false;
    return play.call(audio, kind, intensity);
  }


  renderIntelTab() {
    this.phase15Intel?.render();
  }

  /** Speist Phase-15-Information (Info-Standorte, Aufklärungs-Bögen, Medien-Pulse, Overlays 32-34) in den Viewport. */
  syncPhase15Viewport(metrics) {
    const vp = this.viewport;
    if (!vp || typeof vp.syncPhase15State !== "function") return null;
    const sim = this.sim;
    if (metrics && typeof metrics === "object" && metrics.phase15 && typeof sim?.getPhase15 !== "function") return vp.syncPhase15State(metrics.phase15);
    return vp.syncPhase15State(sim);
  }

  /** Berechnet Klangwerk-Phase-15-Informationsstimmung (0..1) aus metrics.phase15. */
  computePhase15AudioMood() {
    const sim = this.sim;
    if (!sim || typeof sim.getPhase15 !== "function") return null;
    const p15 = sim.getPhase15();
    if (!p15 || !p15.has_phase15 || !p15.nations.length) return null;
    const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    const sm = p15.summary || {};
    const ops = p15.active_ops || [];
    const detected = ops.filter((o) => o.detected).length;
    const cyberOps = ops.filter((o) => o.kind === "cyber_disruption").length;
    const hostile = ops.filter((o) => o.kind === "tech_espionage" || o.kind === "cyber_disruption").length;
    return {
      signalDensity: clamp01((Number(sm.avg_media_reach) || 0) * 0.75 + Math.min(ops.length, 6) * 0.04 + Math.min(Number(sm.infra_total) || 0, 40) * 0.003),
      cyberTension: clamp01((1 - (Number(sm.avg_info_security) || 0)) * 0.45 + (Number(sm.avg_disinfo) || 0) * 0.35 + Math.min(detected + cyberOps, 4) * 0.08 + Math.min(hostile, 4) * 0.03),
      civicHarmony: clamp01((Number(sm.avg_public_trust) || 0) * 0.65 + (Number(sm.press_freedom_avg) || 0) * 0.35 - (Number(sm.avg_disinfo) || 0) * 0.25),
      activeOps: ops.length,
      cyberIncidents: Math.max(0, Math.round(Number(sm.cyber_incidents_total) || 0)),
    };
  }

  /** Phase-15-Informations-Klangschicht & Ereignissignale (intel_op_launched, cyber_alert, trust_milestone). */
  syncPhase15Audio(metrics) {
    const mood = this.computePhase15AudioMood();
    if (!mood) return null;
    const vp = this.viewport;
    if (vp && typeof vp.bindPhase15Audio === "function" && this.audio) vp.bindPhase15Audio(this.audio);
    if (vp && typeof vp.setInfoMood === "function" && vp._phase15Audio) {
      vp.setInfoMood({ signalDensity: mood.signalDensity, cyberTension: mood.cyberTension, civicHarmony: mood.civicHarmony });
    } else if (this.audio && typeof this.audio.setInfoMood === "function") {
      this.audio.setInfoMood({ signalDensity: mood.signalDensity, cyberTension: mood.cyberTension, civicHarmony: mood.civicHarmony });
    }
    this.phase15AudioMood = mood;
    const sim = this.sim;
    const events = sim && typeof sim.detectPhase15Events === "function" ? sim.detectPhase15Events() : [];
    const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (!this._p15EventCooldowns) this._p15EventCooldowns = {};
    const fired = new Set();
    for (const ev of events) {
      if (fired.has(ev.type)) continue;
      if (now - (this._p15EventCooldowns[ev.type] || 0) < 4000) continue;
      fired.add(ev.type);
      this._p15EventCooldowns[ev.type] = now;
      this.onPhase15Event(ev.type, ev.intensity);
    }
    return mood;
  }

  /** Phase-15-Ereignissignal (intel_op_launched | cyber_alert | trust_milestone) abspielen & protokollieren. */
  onPhase15Event(kind, intensity) {
    if (!this.phase15AudioEvents) this.phase15AudioEvents = [];
    this.phase15AudioEvents.push({ kind, intensity: intensity ?? null, tick: Number(this.sim?.snapshot?.tick) || 0 });
    if (this.phase15AudioEvents.length > 50) this.phase15AudioEvents.shift();
    const vp = this.viewport;
    if (vp && typeof vp.playPhase15Sfx === "function" && (vp._phase15Audio || vp.audio)) return vp.playPhase15Sfx(kind, intensity);
    const audio = this.audio;
    if (!audio) return false;
    const play = audio.playEventSfx || audio.playEvent;
    if (typeof play !== "function") return false;
    return play.call(audio, kind, intensity);
  }


  renderHealthTab() {
    this.phase16Health?.render();
  }

  /** Speist Phase-16-Gesundheitswesen (Standorte, Ausbrüche, Kampagnen, Overlays 35-37) in den Viewport. */
  syncPhase16Viewport(metrics) {
    const vp = this.viewport;
    if (!vp || typeof vp.syncPhase16State !== "function") return null;
    const sim = this.sim;
    if (metrics && typeof metrics === "object" && metrics.phase16 && typeof sim?.getPhase16 !== "function") return vp.syncPhase16State(metrics.phase16);
    return vp.syncPhase16State(sim);
  }

  /** Berechnet Klangwerk-Phase-16-Gesundheitsstimmung (0..1) aus metrics.phase16. */
  computePhase16AudioMood() {
    const sim = this.sim;
    if (!sim || typeof sim.getPhase16 !== "function") return null;
    const p16 = sim.getPhase16();
    if (!p16 || !p16.has_phase16 || !p16.nations.length) return null;
    const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    const sm = p16.summary || {};
    const outbreaks = p16.active_outbreaks || [];
    const maxSev = outbreaks.reduce((m, o) => Math.max(m, Number(o.severity) || 0), 0);
    return {
      vitality: clamp01((Number(sm.avg_health_index) || 0) * 0.65 + (Number(sm.avg_sanitation) || 0) * 0.25 + (Number(sm.global_vaccination_rate) || 0) * 0.1),
      outbreakTension: clamp01((Number(sm.avg_epidemic_risk) || 0) * 0.55 + Math.min(outbreaks.length, 5) * 0.07 + maxSev * 0.25),
      careResilience: clamp01((Number(sm.avg_care_capacity) || 0) * 0.6 + (Number(sm.global_vaccination_rate) || 0) * 0.25 + Math.min(Number(sm.active_campaigns_count) || 0, 6) * 0.025),
      activeOutbreaks: outbreaks.length,
      activeCampaigns: Math.max(0, Math.round(Number(sm.active_campaigns_count) || 0)),
    };
  }

  /** Phase-16-Gesundheits-Klangschicht & Ereignissignale (outbreak_alert, vaccine_breakthrough, health_milestone). */
  syncPhase16Audio(metrics, explicitEvents) {
    const mood = this.computePhase16AudioMood();
    if (!mood) return null;
    const vp = this.viewport;
    if (vp && typeof vp.bindPhase16Audio === "function" && this.audio) vp.bindPhase16Audio(this.audio);
    if (vp && typeof vp.setHealthMood === "function" && vp._phase16Audio) {
      vp.setHealthMood({ vitality: mood.vitality, outbreakTension: mood.outbreakTension, careResilience: mood.careResilience });
    } else if (this.audio && typeof this.audio.setHealthMood === "function") {
      this.audio.setHealthMood({ vitality: mood.vitality, outbreakTension: mood.outbreakTension, careResilience: mood.careResilience });
    }
    this.phase16AudioMood = mood;
    const sim = this.sim;
    const events = Array.isArray(explicitEvents)
      ? explicitEvents
      : (sim && typeof sim.detectPhase16Events === "function" ? sim.detectPhase16Events() : []);
    const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (!this._p16EventCooldowns) this._p16EventCooldowns = {};
    const fired = new Set();
    for (const ev of events) {
      if (fired.has(ev.type)) continue;
      if (now - (this._p16EventCooldowns[ev.type] || 0) < 4000) continue;
      fired.add(ev.type);
      this._p16EventCooldowns[ev.type] = now;
      this.triggerPhase16Sfx(ev.type, ev.intensity);
    }
    return mood;
  }

  /** Phase-16-Ereignissignal (outbreak_alert | vaccine_breakthrough | health_milestone) abspielen & protokollieren. */
  triggerPhase16Sfx(kind, intensity) {
    if (!this.phase16AudioEvents) this.phase16AudioEvents = [];
    this.phase16AudioEvents.push({ kind, intensity: intensity ?? null, tick: Number(this.sim?.snapshot?.tick) || 0 });
    if (this.phase16AudioEvents.length > 50) this.phase16AudioEvents.shift();
    const vp = this.viewport;
    if (vp && typeof vp.playPhase16Sfx === "function" && (vp._phase16Audio || vp.audio)) return vp.playPhase16Sfx(kind, intensity);
    const audio = this.audio;
    if (!audio) return false;
    const play = audio.playEventSfx || audio.playEvent;
    if (typeof play !== "function") return false;
    return play.call(audio, kind, intensity);
  }

  renderJusticeTab() {
    this.phase17Justice?.render();
  }

  syncPhase17Viewport(metrics) {
    const vp = this.viewport;
    if (!vp || typeof vp.syncPhase17State !== "function") return null;
    const sim = this.sim;
    if (metrics && typeof metrics === "object" && metrics.phase17 && typeof sim?.getPhase17 !== "function") {
      return vp.syncPhase17State(metrics.phase17);
    }
    return vp.syncPhase17State(sim);
  }

  computePhase17AudioMood() {
    const sim = this.sim;
    if (!sim || typeof sim.getPhase17 !== "function") return null;
    const p17 = sim.getPhase17();
    if (!p17 || !p17.has_phase17 || !p17.nations.length) return null;
    const sm = p17.summary || {};
    const c01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
    return {
      ruleOfLaw: c01(sm.avg_rule_of_law),
      crimeRate: c01(sm.avg_crime_rate),
      corruptionIndex: c01(sm.avg_corruption_index),
      scandalActive: (Number(sm.active_scandals_count) || 0) > 0,
    };
  }

  syncPhase17Audio(metrics, explicitEvents) {
    const mood = this.computePhase17AudioMood();
    const vp = this.viewport;
    if (vp && typeof vp.bindPhase17Audio === "function" && this.audio) vp.bindPhase17Audio(this.audio);
    if (mood && vp && typeof vp.setJusticeMood === "function" && vp._phase17Audio) {
      vp.setJusticeMood(mood);
    }
    this.phase17AudioMood = mood;
    const sim = this.sim;
    const evs = Array.isArray(explicitEvents)
      ? explicitEvents
      : (sim && typeof sim.detectPhase17Events === "function" ? sim.detectPhase17Events() : []);
    for (const ev of evs) {
      this.triggerPhase17Sfx(ev.type, ev.intensity);
    }
    return mood;
  }

  triggerPhase17Sfx(kind, intensity) {
    if (!this.phase17AudioEvents) this.phase17AudioEvents = [];
    this.phase17AudioEvents.push({ kind, intensity: intensity ?? null, tick: Number(this.sim?.snapshot?.tick) || 0 });
    if (this.phase17AudioEvents.length > 50) this.phase17AudioEvents.shift();
    const vp = this.viewport;
    if (vp && typeof vp.playPhase17Sfx === "function" && (vp._phase17Audio || vp.audio)) return vp.playPhase17Sfx(kind, intensity);
    const audio = this.audio;
    if (!audio) return false;
    const play = audio.playEventSfx || audio.playEvent;
    if (typeof play !== "function") return false;
    return play.call(audio, kind, intensity);
  }

  renderScienceTab() {
    this.phase18Science?.render();
  }

  syncPhase18Viewport(metrics) {
    const vp = this.viewport;
    if (!vp || typeof vp.syncPhase18State !== "function") return null;
    const sim = this.sim;
    if (metrics && typeof metrics === "object" && metrics.phase18 && typeof sim?.getPhase18 !== "function") {
      return vp.syncPhase18State(metrics.phase18);
    }
    return vp.syncPhase18State(sim);
  }

  computePhase18AudioMood() {
    const sim = this.sim;
    if (!sim || typeof sim.getPhase18 !== "function") return null;
    const p18 = sim.getPhase18();
    if (!p18 || !p18.has_phase18 || !p18.nations.length) return null;
    const sm = p18.summary || {};
    const c01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
    return {
      humanCapital: c01(sm.avg_human_capital),
      researchOutput: c01(sm.avg_research_output),
      orbitalActive: Boolean((Number(sm.orbital_satellites_total) || 0) > 0 || c01(sm.avg_orbital_coverage) >= 0.25),
      brainDrain: c01(sm.avg_brain_drain),
    };
  }

  syncPhase18Audio(metrics, explicitEvents) {
    const mood = this.computePhase18AudioMood();
    const vp = this.viewport;
    if (vp && typeof vp.bindPhase18Audio === "function" && this.audio) vp.bindPhase18Audio(this.audio);
    if (mood && vp && typeof vp.setScienceMood === "function" && vp._phase18Audio) {
      vp.setScienceMood(mood);
    }
    this.phase18AudioMood = mood;
    const sim = this.sim;
    const evs = Array.isArray(explicitEvents)
      ? explicitEvents
      : (sim && typeof sim.detectPhase18Events === "function" ? sim.detectPhase18Events() : []);
    for (const ev of evs) {
      this.triggerPhase18Sfx(ev.type, ev.intensity);
    }
    return mood;
  }

  triggerPhase18Sfx(kind, intensity) {
    if (!this.phase18AudioEvents) this.phase18AudioEvents = [];
    this.phase18AudioEvents.push({ kind, intensity: intensity ?? null, tick: Number(this.sim?.snapshot?.tick) || 0 });
    if (this.phase18AudioEvents.length > 50) this.phase18AudioEvents.shift();
    const vp = this.viewport;
    if (vp && typeof vp.playPhase18Sfx === "function" && (vp._phase18Audio || vp.audio)) return vp.playPhase18Sfx(kind, intensity);
    const audio = this.audio;
    if (!audio) return false;
    const play = audio.playEventSfx || audio.playEvent || audio.playSfx;
    if (typeof play !== "function") return false;
    return play.call(audio, kind, intensity);
  }
}
