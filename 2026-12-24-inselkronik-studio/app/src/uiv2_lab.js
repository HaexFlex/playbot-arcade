// uiv2_lab.js — Chunk 80/98: Inselkronik Studio v10.0 UI-v2/UI-v3 & Deterministisches A/B-Politik-Batch-Labor
// Module:
//   1) Benutzer-Workspace-Presets (localStorage: speichern, anwenden, umbenennen, löschen)
//   2) UI-Dichte (compact / normal / spacious) & Schriftgrösse (90 / 100 / 110 / 115 %)
//   3) Konfigurierbare Top-KPI-Leiste (ein-/ausblenden, sortieren, Standard)
//   4) Deterministisches A/B-Politik-Batch-Labor auf isolierten WASM-Instanzen + SVG-Vergleich + Übernehmen

export const UIV2_DENSITIES = ["compact", "normal", "spacious"];

export const PANEL_CATALOG = [
  { id: "leftPanel", labelKey: "uiv3PanelParams" },
  { id: "viewport", labelKey: "uiv3PanelViewport" },
  { id: "rightPanel", labelKey: "uiv3PanelInspectors" },
];

export const ACCENT_THEME_PRESETS = [
  { id: "amber", labelKey: "uiv3ThemeAmber", hex: "#e7b94c" },
  { id: "terracotta", labelKey: "uiv3ThemeTerracotta", hex: "#e07a5f" },
  { id: "ocean", labelKey: "uiv3ThemeOcean", hex: "#4da6ff" },
  { id: "emerald", labelKey: "uiv3ThemeEmerald", hex: "#38b87c" },
  { id: "slate", labelKey: "uiv3ThemeSlate", hex: "#9aa8c2" },
];
export const UIV2_FONT_SCALES = ["90", "100", "110", "115"];
export const AB_HORIZONS = [20, 40, 80];

export const KPI_CATALOG = [
  { id: "pop", labelKey: "uiv2KpiPop", shortKey: "uiv2KpiPopShort", fmt: "int", defaultOn: true },
  { id: "real_gdp", labelKey: "uiv2KpiRealGdp", shortKey: "uiv2KpiRealGdpShort", fmt: "int", defaultOn: true },
  { id: "treasury", labelKey: "uiv2KpiTreasury", shortKey: "uiv2KpiTreasuryShort", fmt: "int", defaultOn: true },
  { id: "inflation", labelKey: "uiv2KpiInflation", shortKey: "uiv2KpiInflationShort", fmt: "pct2", defaultOn: true },
  { id: "gini", labelKey: "uiv2KpiGini", shortKey: "uiv2KpiGiniShort", fmt: "dec3", defaultOn: true },
  { id: "trade", labelKey: "uiv2KpiTrade", shortKey: "uiv2KpiTradeShort", fmt: "int", defaultOn: true },
  { id: "unrest", labelKey: "uiv2KpiUnrest", shortKey: "uiv2KpiUnrestShort", fmt: "pct1", defaultOn: false },
  { id: "gdp", labelKey: "uiv2KpiGdp", shortKey: "uiv2KpiGdpShort", fmt: "int", defaultOn: false },
];

export const AB_POLICY_PARAM_KEYS = [
  "fiscal.base_tax_rate",
  "trade.base_tariff_rate",
  "society.unrest_decay_rate",
  "tech.research_speed",
  "military.recruitment_rate",
  "economy.capital_reinvest_rate",
];

export const AB_METRICS = [
  { id: "real_gdp", labelKey: "uiv2KpiRealGdp", fmt: "int", higherBetter: 1 },
  { id: "pop", labelKey: "uiv2KpiPop", fmt: "int", higherBetter: 1 },
  { id: "treasury", labelKey: "uiv2KpiTreasury", fmt: "int", higherBetter: 1 },
  { id: "trade", labelKey: "uiv2KpiTrade", fmt: "int", higherBetter: 1 },
  { id: "inflation", labelKey: "uiv2KpiInflation", fmt: "pct2", higherBetter: -1 },
  { id: "gini", labelKey: "uiv2KpiGini", fmt: "dec3", higherBetter: -1 },
  { id: "unrest", labelKey: "uiv2KpiUnrest", fmt: "pct1", higherBetter: -1 },
];

const LS_APPEARANCE = "inselkronik-studio-uiv2-appearance";
const LS_KPIS = "inselkronik-studio-uiv2-kpis";
const LS_PRESETS = "inselkronik-studio-uiv2-presets";
const LS_PANEL_ORDER = "inselkronik-studio-uiv3-panel-order";
const LS_THEME = "inselkronik-studio-uiv3-theme";
const LS_WORKSTATION = "inselkronik-studio-uiv4-workstation-preset";

// Chunk 102 (UI-v4): Workstation-Layout-Presets
export const WORKSTATION_PRESETS = {
  economist: { leftWidth: 240, rightWidth: 440, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, timelineOpen: true, inspectorTab: "economy", minimapCollapsed: null, kpiVisible: true },
  geographer: { leftWidth: 300, rightWidth: 320, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, timelineOpen: true, inspectorTab: "province", minimapCollapsed: false, kpiVisible: true },
  cinema: { leftWidth: 300, rightWidth: 300, leftCollapsed: true, rightCollapsed: true, bottomCollapsed: true, timelineOpen: false, inspectorTab: null, minimapCollapsed: null, kpiVisible: false },
  full: { leftWidth: 300, rightWidth: 340, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, timelineOpen: true, inspectorTab: null, minimapCollapsed: false, kpiVisible: true },
  // Chunk 106 (UI-v5): Geopolitik-Workstation — Diplomatie-Tab mit Phase-9-Cockpit, Overlay Institutionen, Layer Militaer & Pakte
  geopolitics: { leftWidth: 260, rightWidth: 420, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, timelineOpen: true, inspectorTab: "diplomacy", minimapCollapsed: null, kpiVisible: true, overlay: "institutions", layers: { military: true, pacts: true }, geopoliticsCockpit: true },
  // Chunk 110 (UI-v6): Kultur-&-Editor-Workstation — Tab «Kultur & Editor» mit Phase-10-Panels (Kulturpolitik, Oekologie, Szenario-Editor, Kamera-Kino), Overlay kulturelle Ausstrahlung
  culture: { leftWidth: 260, rightWidth: 440, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, timelineOpen: true, inspectorTab: "culture", minimapCollapsed: null, kpiVisible: true, overlay: "cultural_influence", cultureCockpit: true },
  // Chunk 113 (UI-v7): Finanzen-&-Tech-Workstation — Inspektor-Tab «Finanzen» mit Phase-11-Cockpit (Zentralbank 4x4, Seehandel/Haefen/Blockaden, 12-Knoten-Technologiebaum), Overlay Finanzen, Layer maritime aktiv
  finance: { leftWidth: 260, rightWidth: 440, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, timelineOpen: true, inspectorTab: "finance", minimapCollapsed: null, kpiVisible: true, overlay: "finance", maritimeLayer: true, financeCockpit: true },
  // Chunk 115 (Phase 12): Gesellschaft-&-Staedte-Workstation — Inspektor-Tab «Gesellschaft» mit Phase-12-Cockpit (Demografie, 5 Klassen, 4x4 Sozialpolitik, Stadtprojekte, Migration), Overlay Urbanisierung, Layer demographics aktiv
  society: { leftWidth: 260, rightWidth: 440, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, timelineOpen: true, inspectorTab: "society", minimapCollapsed: null, kpiVisible: true, overlay: "urbanization", demographicsLayer: true, societyCockpit: true },
  // Chunk 119 (Phase 13): Energie-&-Megaprojekte-Workstation — Tab «Energie», Overlay Energiebilanz, 3D-Layer energy aktiv
  energy: { leftWidth: 260, rightWidth: 440, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, timelineOpen: true, inspectorTab: "energy", minimapCollapsed: null, kpiVisible: true, overlay: "energy_balance", energyLayer: true, energyCockpit: true },
  // Chunk 122 (Phase 14): Zivilschutz-&-Klima-Workstation — Tab «Zivilschutz», Overlay Gefahrenrisiko, 3D-Layer crisis aktiv
  crisis: { leftWidth: 260, rightWidth: 440, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, timelineOpen: true, inspectorTab: "crisis", minimapCollapsed: null, kpiVisible: true, overlay: "hazard_risk", crisisLayer: true, crisisCockpit: true },
  // Chunk 125 (Phase 15): Medien-&-Sicherheit-Workstation — Tab «Medien & Sicherheit», Overlay Öffentliches Vertrauen, 3D-Layer intel aktiv
  intel: { leftWidth: 260, rightWidth: 440, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, timelineOpen: true, inspectorTab: "intel", minimapCollapsed: null, kpiVisible: true, overlay: "public_trust", intelLayer: true, intelCockpit: true },
  // Chunk 128 (Phase 16): Gesundheit-&-Biotech-Workstation — Tab «Gesundheit & Biotech», Overlay Gesundheitsindex, 3D-Layer health aktiv
  health: { leftWidth: 260, rightWidth: 440, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, timelineOpen: true, inspectorTab: "health", minimapCollapsed: null, kpiVisible: true, overlay: "health_index", healthLayer: true, healthCockpit: true },
  // Phase 17 (UI-v13): Rechtsstaat-&-Justiz-Workstation — Tab «Justiz», Overlay Rechtsstaat, 3D-Layer justice aktiv
  justice: { leftWidth: 260, rightWidth: 440, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, timelineOpen: true, inspectorTab: "justice", minimapCollapsed: null, kpiVisible: true, overlay: "rule_of_law", justiceLayer: true, justiceCockpit: true },
  // Phase 18 (UI-v14): Bildung-&-Raumfahrt-Workstation — Tab «Wissenschaft», Overlay Humankapital, 3D-Layer science aktiv
  science: { leftWidth: 260, rightWidth: 440, leftCollapsed: false, rightCollapsed: false, bottomCollapsed: false, timelineOpen: true, inspectorTab: "science", minimapCollapsed: null, kpiVisible: true, overlay: "human_capital", scienceLayer: true, scienceCockpit: true },
};
export const WORKSTATION_PRESET_IDS = Object.keys(WORKSTATION_PRESETS);

const lsGet = (k, d = null) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function defaultKpiState() {
  const order = KPI_CATALOG.map((k) => k.id);
  const visible = {};
  for (const k of KPI_CATALOG) visible[k.id] = k.defaultOn;
  return { order, visible };
}

function defaultPanelOrder() {
  return PANEL_CATALOG.map((p) => p.id);
}

function defaultThemeState() {
  return { preset: "amber", customAccent: "#e7b94c" };
}

function normalizeHex(hex) {
  const s = String(hex || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return ("#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
  }
  return null;
}

function hexToRgb(hex) {
  const h = normalizeHex(hex) || "#e7b94c";
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
}

function extractMetricsFromSim(sim) {
  const s = sim.snapshot || {};
  const m = sim.metrics || {};
  let treasury = 0;
  if (Array.isArray(m.nations_summary) && m.nations_summary.length) {
    for (const n of m.nations_summary) treasury += Number(n?.treasury) || 0;
  } else if (Array.isArray(s.nations)) {
    for (const n of s.nations) treasury += Number(n?.treasury) || 0;
  }
  return {
    tick: Number(s.tick) || 0,
    year: Number(s.year) || 0,
    pop: Number(s.worldPop) || 0,
    gdp: Number(s.worldGdp) || 0,
    real_gdp: Number(m.real_gdp ?? s.worldGdp) || 0,
    treasury,
    inflation: (Number(s.inflation) || 0) * 100,
    gini: Number(s.gini) || 0,
    trade: Number(s.tradeVol) || 0,
    unrest: (Number(s.avgUnrest) || 0) * 100,
  };
}

export class UiV2Lab {
  constructor(ui) {
    this.ui = ui;
    this.sim = ui.sim;
    this.appearance = this._loadAppearance();
    this.kpiConfig = this._loadKpiConfig();
    this.panelOrder = this._loadPanelOrder();
    this.theme = this._loadTheme();
    this.userPresets = this._loadUserPresets();
    this.configOpen = false;
    this.renamingPresetId = null;
    this.workspaceStatus = null;
    this.workstationPreset = this._loadWorkstationPreset();

    this.ab = {
      horizon: 40,
      chartMetric: "real_gdp",
      running: false,
      bParams: this._defaultBParams(),
      result: null,
    };
    this._mounted = false;
  }

  t(key) { return this.ui.t(key); }

  _defaultBParams() {
    const out = {};
    for (const k of AB_POLICY_PARAM_KEYS) {
      if (this.sim.paramByKey?.has(k)) out[k] = this.sim.params[k];
    }
    // Sinnvoller Startvorschlag fuer sofort sichtbaren Experiment-Kontrast, falls Nutzer direkt startet:
    // Bleibt zunaechst synchron zur Live-Welt; Nutzer oder Preset kann frei verstellen.
    return out;
  }

  // ------------------------------------------------------------------ Persistence
  _loadAppearance() {
    const def = { density: "normal", fontScale: "100" };
    try {
      const p = JSON.parse(lsGet(LS_APPEARANCE, "null"));
      if (p && typeof p === "object") {
        const density = UIV2_DENSITIES.includes(p.density) ? p.density : "normal";
        const fontScale = UIV2_FONT_SCALES.includes(String(p.fontScale)) ? String(p.fontScale) : "100";
        return { density, fontScale };
      }
    } catch { /* ignore */ }
    return def;
  }

  _saveAppearance() {
    lsSet(LS_APPEARANCE, JSON.stringify(this.appearance));
  }

  _loadKpiConfig() {
    const def = defaultKpiState();
    try {
      const p = JSON.parse(lsGet(LS_KPIS, "null"));
      if (p && Array.isArray(p.order) && p.visible && typeof p.visible === "object") {
        const known = new Set(KPI_CATALOG.map((k) => k.id));
        const order = p.order.filter((id) => known.has(id));
        for (const k of KPI_CATALOG) if (!order.includes(k.id)) order.push(k.id);
        const visible = {};
        for (const k of KPI_CATALOG) visible[k.id] = p.visible[k.id] !== undefined ? Boolean(p.visible[k.id]) : k.defaultOn;
        return { order, visible };
      }
    } catch { /* ignore */ }
    return def;
  }

  _saveKpiConfig() {
    lsSet(LS_KPIS, JSON.stringify(this.kpiConfig));
  }

  _loadUserPresets() {
    try {
      const arr = JSON.parse(lsGet(LS_PRESETS, "[]"));
      if (Array.isArray(arr)) {
        return arr.filter((x) => x && typeof x.id === "string" && typeof x.name === "string" && x.state && typeof x.state === "object");
      }
    } catch { /* ignore */ }
    return [];
  }

  _saveUserPresets() {
    lsSet(LS_PRESETS, JSON.stringify(this.userPresets));
  }

  _loadPanelOrder() {
    const def = defaultPanelOrder();
    try {
      const p = JSON.parse(lsGet(LS_PANEL_ORDER, "null"));
      if (Array.isArray(p)) {
        const known = new Set(def);
        const order = p.filter((id) => known.has(id));
        for (const id of def) if (!order.includes(id)) order.push(id);
        return order;
      }
    } catch { /* ignore */ }
    return def;
  }

  _savePanelOrder() {
    lsSet(LS_PANEL_ORDER, JSON.stringify(this.panelOrder));
  }

  _loadTheme() {
    const def = defaultThemeState();
    try {
      const p = JSON.parse(lsGet(LS_THEME, "null"));
      if (p && typeof p === "object") {
        const validPreset = p.preset === "custom" || ACCENT_THEME_PRESETS.some((x) => x.id === p.preset);
        const preset = validPreset ? p.preset : def.preset;
        const customAccent = normalizeHex(p.customAccent) || def.customAccent;
        return { preset, customAccent };
      }
    } catch { /* ignore */ }
    return def;
  }

  _saveTheme() {
    lsSet(LS_THEME, JSON.stringify(this.theme));
  }

  _loadWorkstationPreset() {
    const v = lsGet(LS_WORKSTATION, null);
    return WORKSTATION_PRESET_IDS.includes(v) ? v : null;
  }

  // ------------------------------------------------------------------ Formatting
  fmtMetricValue(val, fmt) {
    const n = Number(val) || 0;
    if (fmt === "int") return this.ui.fmtInt(n);
    if (fmt === "dec3") return this.ui.fmtDec(n, 3);
    if (fmt === "pct1") return this.ui.fmtDec(n, 1) + " %";
    if (fmt === "pct2") return this.ui.fmtDec(n, 2) + " %";
    return this.ui.fmtDec(n, 2);
  }

  fmtDeltaAbs(val, fmt) {
    const n = Number(val) || 0;
    const prefix = n > 0 ? "+" : "";
    return prefix + this.fmtMetricValue(n, fmt);
  }

  fmtDeltaPct(baseVal, expVal) {
    const a = Number(baseVal) || 0;
    const b = Number(expVal) || 0;
    if (Math.abs(a) < 1e-9) {
      if (Math.abs(b) < 1e-9) return this.ui.fmtDec(0, 1) + " %";
      return "—";
    }
    const pct = ((b - a) / Math.abs(a)) * 100;
    const prefix = pct > 0 ? "+" : "";
    return prefix + this.ui.fmtDec(pct, 1) + " %";
  }

  // ------------------------------------------------------------------ Mount DOM
  mount() {
    if (this._mounted) return;
    this._mounted = true;

    this.applyAppearance();
    this.applyTheme();
    this.applyPanelOrder();

    // 1. Konfigurierbare Top-KPI-Leiste direkt unter .topbar
    const topbar = document.querySelector(".topbar");
    const ws = document.querySelector(".workspace");
    if (topbar && ws && !document.getElementById("topKpiBar")) {
      const bar = document.createElement("div");
      bar.id = "topKpiBar";
      bar.className = "top-kpi-bar";
      bar.setAttribute("role", "region");
      bar.innerHTML =
        '<div id="topKpiItems" class="top-kpi-items"></div>' +
        '<button id="uiv2KpiConfigBtn" class="btn ghost sm top-kpi-cfg-btn" type="button" aria-haspopup="dialog" aria-controls="uiv2ConfigModal"><span aria-hidden="true">&#9881;</span> <span data-uiv2-i18n="uiv2KpiConfigBtn"></span></button>';
      topbar.insertAdjacentElement("afterend", bar);
      bar.querySelector("#uiv2KpiConfigBtn")?.addEventListener("click", () => this.openConfigModal());
    }

    // 2. Topbar Workspace-Config Button (#uiv2ConfigBtn)
    const rightTools = document.querySelector(".topbar .right-tools");
    if (rightTools && !document.getElementById("uiv2ConfigBtn")) {
      const btn = document.createElement("button");
      btn.id = "uiv2ConfigBtn";
      btn.type = "button";
      btn.className = "btn icon uiv2-cfg-btn";
      btn.setAttribute("aria-haspopup", "dialog");
      btn.setAttribute("aria-controls", "uiv2ConfigModal");
      btn.innerHTML = "&#9881;";
      const resetLayoutBtn = document.getElementById("resetLayoutBtn");
      if (resetLayoutBtn && resetLayoutBtn.parentElement === rightTools) {
        resetLayoutBtn.insertAdjacentElement("afterend", btn);
      } else {
        rightTools.appendChild(btn);
      }
      btn.addEventListener("click", () => this.openConfigModal());
    }

    // 3. A/B-Politik-Labor als eigener Inspektor-Tab ("lab")
    const tabs = document.querySelector(".inspector-tabs");
    if (tabs && !document.querySelector('[data-itab="lab"]')) {
      const b = document.createElement("button");
      b.className = "itab";
      b.dataset.itab = "lab";
      b.dataset.tab = "lab";
      b.dataset.uiv2I18n = "uiv2TabLab";
      tabs.appendChild(b);
      const pane = document.createElement("div");
      pane.id = "pane-lab";
      pane.className = "itab-pane";
      document.querySelector(".inspector-body")?.appendChild(pane);
      b.addEventListener("click", () => this.ui.selectInspectorTab("lab"));
    }

    // 4. Workspace & UI-v2 Config Modal (#uiv2ConfigModal)
    if (!document.getElementById("uiv2ConfigModal")) {
      const modal = document.createElement("div");
      modal.id = "uiv2ConfigModal";
      modal.className = "modal-backdrop uiv2-modal-backdrop";
      modal.hidden = true;
      modal.innerHTML =
        '<div class="modal-card modal-wide uiv2-modal-card" role="dialog" aria-modal="true" aria-labelledby="uiv2ModalTitle">' +
          '<div class="modal-head">' +
            '<div>' +
              '<h2 id="uiv2ModalTitle" data-uiv2-i18n="uiv2ModalTitle"></h2>' +
              '<p data-uiv2-i18n="uiv2ModalSubtitle"></p>' +
            '</div>' +
            '<button id="uiv2ModalCloseX" class="btn icon" type="button">&#10005;</button>' +
          '</div>' +
          '<div class="modal-body uiv2-modal-grid" id="uiv2ModalBody"></div>' +
          '<div class="modal-foot">' +
            '<button id="uiv2ModalCloseBtn" class="btn primary" type="button" data-uiv2-i18n="scClose"></button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(modal);
      modal.addEventListener("click", (e) => { if (e.target === modal) this.closeConfigModal(); });
      modal.querySelector("#uiv2ModalCloseX")?.addEventListener("click", () => this.closeConfigModal());
      modal.querySelector("#uiv2ModalCloseBtn")?.addEventListener("click", () => this.closeConfigModal());
      window.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this.configOpen) this.closeConfigModal();
      });
    }

    // 5. UI-v4: Workstation-Layout-Preset Schnellwahl in der Topbar
    this._mountWorkstationSelect();

    this.renderStaticText();
    this.renderTopKpiBar();
    this.renderLabTab();
    if (this.workstationPreset) this.applyWorkstationPreset(this.workstationPreset, { persist: false, silent: true });
  }

  // ------------------------------------------------------------------ UI-v4: Workstation-Layout-Presets
  _mountWorkstationSelect() {
    const rightTools = document.querySelector(".topbar .right-tools");
    if (!rightTools || document.getElementById("workstationPresetSelect")) return;
    const sel = document.createElement("select");
    sel.id = "workstationPresetSelect";
    sel.className = "tb-select layout-select workstation-select";
    sel.innerHTML = '<option value="" data-uiv4-ws="uiv4WsNone"></option>' +
      WORKSTATION_PRESET_IDS.map((id) => '<option value="' + id + '" data-uiv4-ws="uiv4Ws_' + id + '"></option>').join("");
    const anchor = document.getElementById("layoutPresetSelect");
    if (anchor && anchor.parentElement === rightTools) anchor.insertAdjacentElement("afterend", sel);
    else rightTools.appendChild(sel);
    sel.addEventListener("change", () => {
      if (sel.value) this.applyWorkstationPreset(sel.value);
      else { this.workstationPreset = null; lsSet(LS_WORKSTATION, ""); this._syncWorkstationControls(); }
    });
  }

  _syncWorkstationControls() {
    const id = this.workstationPreset || "";
    const sel = document.getElementById("workstationPresetSelect");
    if (sel) { sel.value = id; sel.dataset.preset = id || "none"; }
    document.querySelectorAll("[data-uiv4-preset]").forEach((b) => {
      const on = b.dataset.uiv4Preset === id;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    document.documentElement.dataset.workstation = id || "none";
  }

  getWorkstationPreset() { return this.workstationPreset; }

  applyWorkstationPreset(id, opts = {}) {
    const p = WORKSTATION_PRESETS[id];
    if (!p) return false;
    const ui = this.ui;
    ui.layout = {
      ...ui.layout,
      leftWidth: p.leftWidth, rightWidth: p.rightWidth,
      leftCollapsed: p.leftCollapsed, rightCollapsed: p.rightCollapsed, bottomCollapsed: p.bottomCollapsed,
      layoutPreset: "custom",
    };
    // Chunk 106: Auf schmalen Bildschirmen (< 760 px) wuerde das linke Panel das Geopolitik-Cockpit aus dem Sichtbereich schieben
    if ((p.geopoliticsCockpit || p.cultureCockpit || p.financeCockpit || p.societyCockpit || p.energyCockpit || p.crisisCockpit || p.intelCockpit || p.healthCockpit) && typeof window !== "undefined" && window.innerWidth <= 760) ui.layout.leftCollapsed = true;
    ui._saveLayout?.();
    ui.applyLayout?.();
    if (p.inspectorTab) ui.selectInspectorTab?.(p.inspectorTab);
    if (p.overlay) {
      ui.viewport?.setOverlay?.(p.overlay);
      ui._syncViewportButtons?.();
    }
    if (p.layers && ui.viewport && typeof ui.viewport.setLayerVisibility === "function") {
      for (const [k, v] of Object.entries(p.layers)) ui.viewport.setLayerVisibility(k, v);
    }
    // Cockpit zuletzt oeffnen, damit spaetere Neu-Renderings den Scroll-Stand nicht zuruecksetzen
    if (p.geopoliticsCockpit) this._openGeopoliticsCockpit();
    if (p.cultureCockpit) this._openCultureCockpit();
    if (p.financeCockpit) this._openFinanceCockpit();
    if (p.societyCockpit) this._openSocietyCockpit();
    if (p.energyCockpit) this._openEnergyCockpit();
    if (p.crisisCockpit) this._openCrisisCockpit();
    if (p.intelCockpit) this._openIntelCockpit();
    if (p.healthCockpit) this._openHealthCockpit();
    if (p.justiceCockpit) this._openJusticeCockpit();
    if (p.scienceCockpit) this._openScienceCockpit();
    if (ui.phase5 && typeof ui.phase5.setOpen === "function") ui.phase5.setOpen(p.timelineOpen);
    if (p.minimapCollapsed !== null && ui.phase4 && typeof ui.phase4.setMinimapCollapsed === "function") ui.phase4.setMinimapCollapsed(p.minimapCollapsed);
    const kpi = document.getElementById("topKpiBar");
    if (kpi) kpi.hidden = !p.kpiVisible;
    this.workstationPreset = id;
    if (opts.persist !== false) lsSet(LS_WORKSTATION, id);
    this._syncWorkstationControls();
    ui.viewport?.resize?.();
    if (!opts.silent) ui.showToast?.(this.t("uiv4WsApplied").replace("{name}", this.t("uiv4Ws_" + id)));
    if (this.configOpen && !opts.silent) this.renderConfigModal();
    return true;
  }

  /** Chunk 106: Phase-9-Geopolitik-Cockpit im Diplomatie-Tab sichtbar machen (alle 3 Karten offen, Cockpit in den sichtbaren Bereich scrollen). */
  _openGeopoliticsCockpit() {
    const ui = this.ui;
    if (ui.activeInspectorTab !== "diplomacy") ui.selectInspectorTab?.("diplomacy");
    const p9 = ui.phase9Geopolitics;
    if (p9 && p9.open) { p9.open.inst = true; p9.open.pact = true; p9.open.mil = true; }
    ui.renderDiplomacyTab?.();
    const cockpit = document.getElementById("p9Cockpit");
    if (!cockpit) return;
    cockpit.querySelectorAll("details[data-p9-card]").forEach((d) => { d.open = true; });
    cockpit.dataset.p9Preset = "geopolitics";
    const pane = document.getElementById("pane-diplomacy");
    const scroller = pane && pane.scrollHeight > pane.clientHeight ? pane : (cockpit.closest(".inspector-body") || pane);
    if (scroller && typeof scroller.scrollTo === "function") {
      const top = cockpit.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      scroller.scrollTo({ top: Math.max(0, top - 4), behavior: "auto" });
    } else {
      cockpit.scrollIntoView?.({ block: "start" });
    }
  }

  /** Chunk 110: Phase-10-Cockpit «Kultur & Editor» im rechten Inspektor sichtbar machen (Kultur-Tab aktiv, Cockpit an den Anfang scrollen). */
  _openCultureCockpit() {
    const ui = this.ui;
    ui.phase10CultureEditor?.mountTab?.();
    if (ui.activeInspectorTab !== "culture") ui.selectInspectorTab?.("culture");
    ui.phase10CultureEditor?.render?.();
    const cockpit = document.getElementById("p10Cockpit");
    const pane = document.getElementById("pane-culture");
    if (pane) pane.dataset.p10Preset = "culture";
    if (!cockpit) return;
    const scroller = pane && pane.scrollHeight > pane.clientHeight ? pane : (cockpit.closest(".inspector-body") || pane);
    if (scroller && typeof scroller.scrollTo === "function") {
      const top = cockpit.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      scroller.scrollTo({ top: Math.max(0, top - 4), behavior: "auto" });
    } else {
      cockpit.scrollIntoView?.({ block: "start" });
    }
  }

  /** Chunk 113: Phase-11-Cockpit «Finanzen & Tech» im rechten Inspektor sichtbar machen (Tab Finanzen aktiv, Overlay finance, Layer maritime aktiv, Cockpit an den Anfang scrollen). */
  _openFinanceCockpit() {
    const ui = this.ui;
    ui.phase11FinanceTech?.mountTab?.();
    if (ui.activeInspectorTab !== "finance") ui.selectInspectorTab?.("finance");
    if (ui.viewport && typeof ui.viewport.setMaritimeVisible === "function") ui.viewport.setMaritimeVisible(true);
    const gfxChk = document.getElementById("gfxMaritimeChk");
    if (gfxChk) gfxChk.checked = true;
    ui.renderFinanceTab?.();
    const cockpit = document.getElementById("p11Cockpit");
    const pane = document.getElementById("pane-finance");
    if (pane) pane.dataset.p11Preset = "finance";
    if (!cockpit) return;
    const scroller = pane && pane.scrollHeight > pane.clientHeight ? pane : (cockpit.closest(".inspector-body") || pane);
    if (scroller && typeof scroller.scrollTo === "function") {
      const top = cockpit.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      scroller.scrollTo({ top: Math.max(0, top - 4), behavior: "auto" });
    } else {
      cockpit.scrollIntoView?.({ block: "start" });
    }
  }


  /** Chunk 128: Phase-16-Cockpit «Gesundheit & Biotech» im rechten Inspektor sichtbar machen (Tab health aktiv, Layer health aktiv). */
  _openHealthCockpit() {
    const ui = this.ui;
    ui.phase16Health?.mountTab?.();
    if (ui.activeInspectorTab !== "health") ui.selectInspectorTab?.("health");
    if (ui.viewport && typeof ui.viewport.setHealthLayerVisible === "function") ui.viewport.setHealthLayerVisible(true);
    const gfxChk = document.getElementById("gfxHealthChk");
    if (gfxChk) gfxChk.checked = true;
    ui.renderHealthTab?.();
    const pane = document.getElementById("pane-health");
    if (pane) {
      pane.dataset.p16Preset = "health";
      if (typeof pane.scrollTo === "function") pane.scrollTo({ top: 0, behavior: "auto" });
    }
  }

  _openScienceCockpit() {
    const ui = this.ui;
    ui.phase18Science?.mountTab?.();
    if (ui.activeInspectorTab !== "science") ui.selectInspectorTab?.("science");
    if (ui.viewport && typeof ui.viewport.setScienceLayerVisible === "function") ui.viewport.setScienceLayerVisible(true);
    const gfxChk = document.getElementById("gfxScienceChk");
    if (gfxChk) gfxChk.checked = true;
    ui.renderScienceTab?.();
    const pane = document.getElementById("pane-science");
    if (pane) {
      pane.dataset.p18Preset = "science";
      if (typeof pane.scrollTo === "function") pane.scrollTo({ top: 0, behavior: "auto" });
    }
  }

  _openJusticeCockpit() {
    const ui = this.ui;
    ui.phase17Justice?.mountTab?.();
    if (ui.activeInspectorTab !== "justice") ui.selectInspectorTab?.("justice");
    if (ui.viewport && typeof ui.viewport.setJusticeLayerVisible === "function") ui.viewport.setJusticeLayerVisible(true);
    const gfxChk = document.getElementById("gfxJusticeChk");
    if (gfxChk) gfxChk.checked = true;
    ui.renderJusticeTab?.();
    const pane = document.getElementById("pane-justice");
    if (pane) {
      pane.dataset.p17Preset = "justice";
      if (typeof pane.scrollTo === "function") pane.scrollTo({ top: 0, behavior: "auto" });
    }
  }

  /** Chunk 125: Phase-15-Cockpit «Medien & Sicherheit» im rechten Inspektor sichtbar machen (Tab intel aktiv, Layer intel aktiv). */
  _openIntelCockpit() {
    const ui = this.ui;
    ui.phase15Intel?.mountTab?.();
    if (ui.activeInspectorTab !== "intel") ui.selectInspectorTab?.("intel");
    if (ui.viewport && typeof ui.viewport.setIntelLayerVisible === "function") ui.viewport.setIntelLayerVisible(true);
    const gfxChk = document.getElementById("gfxIntelLayerChk");
    if (gfxChk) gfxChk.checked = true;
    ui.renderIntelTab?.();
    const pane = document.getElementById("pane-intel");
    if (pane) {
      pane.dataset.p15Preset = "intel";
      if (typeof pane.scrollTo === "function") pane.scrollTo({ top: 0, behavior: "auto" });
    }
  }

  /** Chunk 122: Phase-14-Cockpit «Zivilschutz» im rechten Inspektor sichtbar machen (Tab Zivilschutz aktiv, Layer crisis aktiv). */
  _openCrisisCockpit() {
    const ui = this.ui;
    ui.phase14Crisis?.mountTab?.();
    if (ui.activeInspectorTab !== "crisis") ui.selectInspectorTab?.("crisis");
    if (ui.viewport && typeof ui.viewport.setCrisisLayerVisible === "function") ui.viewport.setCrisisLayerVisible(true);
    const gfxChk = document.getElementById("gfxCrisisLayerChk");
    if (gfxChk) gfxChk.checked = true;
    ui.renderCrisisTab?.();
    const pane = document.getElementById("pane-crisis");
    if (pane) {
      pane.dataset.p14Preset = "crisis";
      if (typeof pane.scrollTo === "function") pane.scrollTo({ top: 0, behavior: "auto" });
    }
  }

  /** Chunk 119: Phase-13-Cockpit «Energie» im rechten Inspektor sichtbar machen (Tab Energie aktiv, Layer energy aktiv). */
  _openEnergyCockpit() {
    const ui = this.ui;
    ui.phase13Energy?.mountTab?.();
    if (ui.activeInspectorTab !== "energy") ui.selectInspectorTab?.("energy");
    if (ui.viewport && typeof ui.viewport.setEnergyVisible === "function") ui.viewport.setEnergyVisible(true);
    const gfxChk = document.getElementById("gfxEnergyChk");
    if (gfxChk) gfxChk.checked = true;
    ui.renderEnergyTab?.();
    const pane = document.getElementById("pane-energy");
    if (pane) {
      pane.dataset.p13Preset = "energy";
      if (typeof pane.scrollTo === "function") pane.scrollTo({ top: 0, behavior: "auto" });
    }
  }

  /** Chunk 115: Phase-12-Cockpit «Gesellschaft» im rechten Inspektor sichtbar machen (Tab Gesellschaft aktiv, Layer demographics aktiv, Cockpit an den Anfang scrollen). */
  _openSocietyCockpit() {
    const ui = this.ui;
    ui.phase12Demographics?.mountTab?.();
    if (ui.activeInspectorTab !== "society") ui.selectInspectorTab?.("society");
    if (ui.viewport && typeof ui.viewport.setDemographicsVisible === "function") ui.viewport.setDemographicsVisible(true);
    const gfxChk = document.getElementById("gfxDemographicsChk");
    if (gfxChk) gfxChk.checked = true;
    ui.renderSocietyTab?.();
    const cockpit = document.getElementById("p12Cockpit");
    const pane = document.getElementById("pane-society");
    if (pane) pane.dataset.p12Preset = "society";
    if (!cockpit) return;
    const scroller = pane && pane.scrollHeight > pane.clientHeight ? pane : (cockpit.closest(".inspector-body") || pane);
    if (scroller && typeof scroller.scrollTo === "function") {
      const top = cockpit.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      scroller.scrollTo({ top: Math.max(0, top - 4), behavior: "auto" });
    } else {
      cockpit.scrollIntoView?.({ block: "start" });
    }
  }

  // ------------------------------------------------------------------ Appearance
  applyAppearance() {
    const root = document.documentElement;
    root.dataset.density = this.appearance.density;
    root.dataset.fontScale = this.appearance.fontScale;
    const scaleNum = Number(this.appearance.fontScale) / 100 || 1;
    root.style.setProperty("--ui-font-scale", String(scaleNum));
  }

  setDensity(density) {
    if (!UIV2_DENSITIES.includes(density)) return false;
    this.appearance.density = density;
    this._saveAppearance();
    this.applyAppearance();
    if (this.configOpen) this.renderConfigModal();
    this.ui.viewport?.resize?.();
    return true;
  }

  setFontScale(scale) {
    const s = String(scale);
    if (!UIV2_FONT_SCALES.includes(s)) return false;
    this.appearance.fontScale = s;
    this._saveAppearance();
    this.applyAppearance();
    if (this.configOpen) this.renderConfigModal();
    this.ui.viewport?.resize?.();
    return true;
  }

  // ------------------------------------------------------------------ Top KPI Bar
  setKpiVisible(id, on) {
    if (!KPI_CATALOG.some((k) => k.id === id)) return false;
    const want = Boolean(on);
    if (!want && this.kpiConfig.visible[id]) {
      const activeCount = this.kpiConfig.order.filter((k) => this.kpiConfig.visible[k]).length;
      if (activeCount <= 1) {
        this.ui.showToast?.(this.t("uiv3KpiMinOne"));
        if (this.configOpen) this.renderConfigModal();
        return false;
      }
    }
    this.kpiConfig.visible[id] = want;
    this._saveKpiConfig();
    this.renderTopKpiBar();
    if (this.configOpen) this.renderConfigModal();
    return true;
  }

  // ------------------------------------------------------------------ UI-v3: Panel Order
  applyPanelOrder() {
    const ws = document.querySelector(".workspace");
    if (!ws) return;
    const els = {
      leftPanel: document.getElementById("leftPanel"),
      viewport: ws.querySelector(".viewport-wrap"),
      rightPanel: document.getElementById("rightPanel"),
    };
    const splitLeft = document.getElementById("splitLeft");
    const splitRight = document.getElementById("splitRight");
    if (!els.leftPanel || !els.viewport || !els.rightPanel) return;

    const ordered = this.panelOrder.map((id) => els[id]).filter(Boolean);
    if (ordered.length === 3) {
      ws.appendChild(ordered[0]);
      if (splitLeft) ws.appendChild(splitLeft);
      ws.appendChild(ordered[1]);
      if (splitRight) ws.appendChild(splitRight);
      ws.appendChild(ordered[2]);
      ws.dataset.panelOrder = this.panelOrder.join(",");
      requestAnimationFrame(() => this.ui.viewport?.resize?.());
    }
  }

  movePanel(id, delta) {
    const idx = this.panelOrder.indexOf(id);
    if (idx < 0) return false;
    const next = idx + delta;
    if (next < 0 || next >= this.panelOrder.length) return false;
    const arr = [...this.panelOrder];
    const [item] = arr.splice(idx, 1);
    arr.splice(next, 0, item);
    this.panelOrder = arr;
    this._savePanelOrder();
    this.applyPanelOrder();
    if (this.configOpen) this.renderConfigModal();
    return true;
  }

  resetPanelOrder() {
    this.panelOrder = defaultPanelOrder();
    this._savePanelOrder();
    this.applyPanelOrder();
    if (this.configOpen) this.renderConfigModal();
    return true;
  }

  // ------------------------------------------------------------------ UI-v3: Custom Accent Themes
  getEffectiveAccentHex() {
    if (this.theme.preset !== "custom") {
      const p = ACCENT_THEME_PRESETS.find((x) => x.id === this.theme.preset);
      if (p) return p.hex;
    }
    return normalizeHex(this.theme.customAccent) || "#e7b94c";
  }

  applyTheme() {
    const hex = this.getEffectiveAccentHex();
    const [r, g, b] = hexToRgb(hex);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const contrast = lum > 0.55 ? "#111824" : "#f8fafc";
    const root = document.documentElement;
    root.style.setProperty("--accent", hex);
    root.style.setProperty("--accent-dim", `rgba(${r}, ${g}, ${b}, 0.16)`);
    root.style.setProperty("--accent-border", `rgba(${r}, ${g}, ${b}, 0.55)`);
    root.style.setProperty("--accent-glow", `rgba(${r}, ${g}, ${b}, 0.28)`);
    root.style.setProperty("--accent-contrast", contrast);
    root.dataset.accentTheme = this.theme.preset;
    root.dataset.accentHex = hex;
  }

  setThemePreset(presetId) {
    const p = ACCENT_THEME_PRESETS.find((x) => x.id === presetId);
    if (!p) return false;
    this.theme = { preset: p.id, customAccent: p.hex };
    this._saveTheme();
    this.applyTheme();
    if (this.configOpen) this.renderConfigModal();
    return true;
  }

  setCustomAccent(hex) {
    const norm = normalizeHex(hex);
    if (!norm) return false;
    this.theme = { preset: "custom", customAccent: norm };
    this._saveTheme();
    this.applyTheme();
    const hexEl = document.getElementById("uiv3CustomAccentHex");
    if (hexEl) hexEl.textContent = norm.toUpperCase();
    document.querySelectorAll("[data-theme-preset]").forEach((b) => b.classList.remove("active"));
    document.getElementById("uiv3CustomAccentWrap")?.classList.add("active");
    return true;
  }

  // ------------------------------------------------------------------ UI-v3: Workspace JSON Export / Import / Reset
  exportWorkspaceConfig() {
    const kpiHidden = this.kpiConfig.order.filter((id) => !this.kpiConfig.visible[id]);
    return {
      schema: "inselkronik-workspace-v3",
      version: "18.0",
      exportedAt: new Date().toISOString(),
      kpiOrder: [...this.kpiConfig.order],
      kpiHidden,
      panelOrder: [...this.panelOrder],
      themePreset: this.theme.preset,
      customAccent: this.getEffectiveAccentHex(),
      density: this.appearance.density,
      fontScale: this.appearance.fontScale,
      layout: {
        leftWidth: this.ui.layout.leftWidth,
        rightWidth: this.ui.layout.rightWidth,
        leftCollapsed: Boolean(this.ui.layout.leftCollapsed),
        rightCollapsed: Boolean(this.ui.layout.rightCollapsed),
        bottomCollapsed: Boolean(this.ui.layout.bottomCollapsed),
        layoutPreset: this.ui.layout.layoutPreset || "custom",
      },
      workstationPreset: this.workstationPreset || null,
    };
  }

  downloadWorkspaceConfig() {
    const payload = this.exportWorkspaceConfig();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "inselkronik-workspace-v18.0.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.workspaceStatus = { key: "uiv3StatusExported", kind: "ok" };
    this._updateWorkspaceStatusDom();
    this.ui.showToast?.(this.t("uiv3StatusExported"));
    return payload;
  }

  importWorkspaceConfig(raw) {
    let data = raw;
    if (typeof raw === "string") {
      try { data = JSON.parse(raw); } catch {
        this.workspaceStatus = { key: "uiv3StatusImportError", kind: "err" };
        this._updateWorkspaceStatusDom();
        return { ok: false, error: "invalid_json" };
      }
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      this.workspaceStatus = { key: "uiv3StatusImportError", kind: "err" };
      this._updateWorkspaceStatusDom();
      return { ok: false, error: "invalid_object" };
    }
    const hasKnownField = ["kpiOrder", "kpiHidden", "panelOrder", "themePreset", "customAccent", "density", "fontScale", "layout"].some((k) => k in data);
    if (!hasKnownField) {
      this.workspaceStatus = { key: "uiv3StatusImportError", kind: "err" };
      this._updateWorkspaceStatusDom();
      return { ok: false, error: "no_workspace_fields" };
    }

    // KPIs
    if (Array.isArray(data.kpiOrder) || Array.isArray(data.kpiHidden)) {
      const known = new Set(KPI_CATALOG.map((k) => k.id));
      const order = Array.isArray(data.kpiOrder) ? data.kpiOrder.filter((id) => known.has(id)) : [...this.kpiConfig.order];
      for (const k of KPI_CATALOG) if (!order.includes(k.id)) order.push(k.id);
      const hiddenSet = new Set(Array.isArray(data.kpiHidden) ? data.kpiHidden.filter((id) => known.has(id)) : []);
      const visible = {};
      for (const k of KPI_CATALOG) {
        visible[k.id] = Array.isArray(data.kpiHidden) ? !hiddenSet.has(k.id) : Boolean(this.kpiConfig.visible[k.id]);
      }
      if (!order.some((id) => visible[id])) visible[order[0]] = true;
      this.kpiConfig = { order, visible };
      this._saveKpiConfig();
      this.renderTopKpiBar();
    }

    // Panel Order
    if (Array.isArray(data.panelOrder)) {
      const def = defaultPanelOrder();
      const known = new Set(def);
      const order = data.panelOrder.filter((id) => known.has(id));
      for (const id of def) if (!order.includes(id)) order.push(id);
      this.panelOrder = order;
      this._savePanelOrder();
      this.applyPanelOrder();
    }

    // Theme
    if (typeof data.themePreset === "string" || typeof data.customAccent === "string") {
      const validPreset = data.themePreset === "custom" || ACCENT_THEME_PRESETS.some((x) => x.id === data.themePreset);
      const preset = validPreset ? data.themePreset : (normalizeHex(data.customAccent) ? "custom" : this.theme.preset);
      const customAccent = normalizeHex(data.customAccent) || this.theme.customAccent;
      this.theme = { preset, customAccent };
      this._saveTheme();
      this.applyTheme();
    }

    // Density & Font Scale
    if (UIV2_DENSITIES.includes(data.density)) this.appearance.density = data.density;
    if (UIV2_FONT_SCALES.includes(String(data.fontScale))) this.appearance.fontScale = String(data.fontScale);
    this._saveAppearance();
    this.applyAppearance();

    // Layout
    if (data.layout && typeof data.layout === "object") {
      this.ui.layout = {
        ...this.ui.layout,
        leftWidth: Number(data.layout.leftWidth) || this.ui.layout.leftWidth,
        rightWidth: Number(data.layout.rightWidth) || this.ui.layout.rightWidth,
        leftCollapsed: data.layout.leftCollapsed !== undefined ? Boolean(data.layout.leftCollapsed) : this.ui.layout.leftCollapsed,
        rightCollapsed: data.layout.rightCollapsed !== undefined ? Boolean(data.layout.rightCollapsed) : this.ui.layout.rightCollapsed,
        bottomCollapsed: data.layout.bottomCollapsed !== undefined ? Boolean(data.layout.bottomCollapsed) : this.ui.layout.bottomCollapsed,
        layoutPreset: data.layout.layoutPreset || this.ui.layout.layoutPreset || "custom",
      };
      this.ui._saveLayout?.();
      this.ui.applyLayout?.();
    }

    // UI-v4: Workstation-Layout-Preset
    const wsIn = data.workstationPreset !== undefined ? data.workstationPreset : data.layout?.workstationPreset;
    if (WORKSTATION_PRESET_IDS.includes(wsIn)) {
      this.applyWorkstationPreset(wsIn, { silent: true });
    } else if (wsIn === null) {
      this.workstationPreset = null;
      lsSet(LS_WORKSTATION, "");
      this._syncWorkstationControls();
    }

    this.workspaceStatus = { key: "uiv3StatusImported", kind: "ok" };
    if (this.configOpen) this.renderConfigModal();
    this.ui.showToast?.(this.t("uiv3StatusImported"));
    return { ok: true };
  }

  resetWorkspace() {
    this.kpiConfig = defaultKpiState();
    this._saveKpiConfig();
    this.panelOrder = defaultPanelOrder();
    this._savePanelOrder();
    this.theme = defaultThemeState();
    this._saveTheme();
    this.appearance = { density: "normal", fontScale: "100" };
    this._saveAppearance();
    this.applyAppearance();
    this.applyTheme();
    this.applyPanelOrder();
    this.renderTopKpiBar();
    this.ui.applyLayoutPreset?.("classic");
    this.workstationPreset = null;
    lsSet(LS_WORKSTATION, "");
    const kpiBar = document.getElementById("topKpiBar");
    if (kpiBar) kpiBar.hidden = false;
    this._syncWorkstationControls();
    this.workspaceStatus = { key: "uiv3StatusReset", kind: "ok" };
    if (this.configOpen) this.renderConfigModal();
    this.ui.showToast?.(this.t("uiv3StatusReset"));
    return true;
  }

  _updateWorkspaceStatusDom() {
    const el = document.getElementById("uiv3WorkspaceStatus");
    if (!el) return;
    if (!this.workspaceStatus) {
      el.textContent = "";
      el.className = "uiv3-status";
      return;
    }
    el.textContent = this.t(this.workspaceStatus.key);
    el.className = "uiv3-status " + this.workspaceStatus.kind;
  }

  moveKpi(id, delta) {
    const idx = this.kpiConfig.order.indexOf(id);
    if (idx < 0) return false;
    const next = idx + delta;
    if (next < 0 || next >= this.kpiConfig.order.length) return false;
    const arr = [...this.kpiConfig.order];
    const [item] = arr.splice(idx, 1);
    arr.splice(next, 0, item);
    this.kpiConfig.order = arr;
    this._saveKpiConfig();
    this.renderTopKpiBar();
    if (this.configOpen) this.renderConfigModal();
    return true;
  }

  resetKpis() {
    this.kpiConfig = defaultKpiState();
    this._saveKpiConfig();
    this.renderTopKpiBar();
    if (this.configOpen) this.renderConfigModal();
    return true;
  }

  renderTopKpiBar() {
    const host = document.getElementById("topKpiItems");
    if (!host || !this.sim.snapshot) return;
    const vals = extractMetricsFromSim(this.sim);
    const activeIds = this.kpiConfig.order.filter((id) => this.kpiConfig.visible[id]);
    if (!activeIds.length) {
      host.innerHTML = '<span class="top-kpi-empty">' + esc(this.t("uiv2KpiEmpty")) + "</span>";
      return;
    }
    const byId = new Map(KPI_CATALOG.map((k) => [k.id, k]));
    host.innerHTML = activeIds.map((id) => {
      const spec = byId.get(id);
      if (!spec) return "";
      const vStr = this.fmtMetricValue(vals[id], spec.fmt);
      const alertCls = (id === "unrest" && vals.unrest >= 45) || (id === "inflation" && vals.inflation >= 8) ? " alert" : "";
      return '<div class="top-kpi-pill' + alertCls + '" data-top-kpi="' + id + '" title="' + esc(this.t(spec.labelKey)) + '">' +
        '<span class="top-kpi-lbl">' + esc(this.t(spec.shortKey)) + '</span>' +
        '<strong class="top-kpi-val">' + esc(vStr) + '</strong>' +
      '</div>';
    }).join("");
  }

  // ------------------------------------------------------------------ User Workspace Presets
  captureWorkspaceState() {
    return {
      layout: {
        leftWidth: this.ui.layout.leftWidth,
        rightWidth: this.ui.layout.rightWidth,
        leftCollapsed: Boolean(this.ui.layout.leftCollapsed),
        rightCollapsed: Boolean(this.ui.layout.rightCollapsed),
        bottomCollapsed: Boolean(this.ui.layout.bottomCollapsed),
        layoutPreset: this.ui.layout.layoutPreset || "custom",
      },
      activeInspectorTab: this.ui.activeInspectorTab || "province",
      activeParamGroup: this.ui.activeGroup || "world",
      density: this.appearance.density,
      fontScale: this.appearance.fontScale,
      kpiOrder: [...this.kpiConfig.order],
      kpiVisible: { ...this.kpiConfig.visible },
      panelOrder: [...this.panelOrder],
      themePreset: this.theme.preset,
      customAccent: this.getEffectiveAccentHex(),
      mood: this.ui.phase4?.mood || "day",
      flowsVisible: Boolean(this.ui.phase4?.flowsVisible ?? true),
      minimapCollapsed: Boolean(this.ui.phase4?.minimap?.collapsed ?? false),
    };
  }

  saveUserPreset(name) {
    const clean = String(name || "").trim();
    if (!clean) return null;
    const preset = {
      id: "up-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
      name: clean.slice(0, 48),
      createdAt: new Date().toISOString(),
      state: this.captureWorkspaceState(),
    };
    this.userPresets.unshift(preset);
    if (this.userPresets.length > 24) this.userPresets.length = 24;
    this._saveUserPresets();
    this.ui.showToast(this.t("uiv2PresetSaved") + ": " + preset.name);
    if (this.configOpen) this.renderConfigModal();
    return preset;
  }

  applyUserPreset(id) {
    const preset = this.userPresets.find((p) => p.id === id);
    if (!preset) return false;
    const st = preset.state || {};
    if (st.layout) {
      this.ui.layout = {
        ...this.ui.layout,
        leftWidth: Number(st.layout.leftWidth) || 300,
        rightWidth: Number(st.layout.rightWidth) || 300,
        leftCollapsed: Boolean(st.layout.leftCollapsed),
        rightCollapsed: Boolean(st.layout.rightCollapsed),
        bottomCollapsed: Boolean(st.layout.bottomCollapsed),
        layoutPreset: st.layout.layoutPreset || "custom",
      };
      this.ui._saveLayout();
      this.ui.applyLayout();
    }
    if (st.activeInspectorTab) this.ui.selectInspectorTab(st.activeInspectorTab);
    if (st.activeParamGroup && this.ui.schema?.groups?.some((g) => g.id === st.activeParamGroup)) {
      this.ui.activeGroup = st.activeParamGroup;
      this.ui.renderParamGroups();
      this.ui.renderParamList();
    }
    if (UIV2_DENSITIES.includes(st.density)) this.appearance.density = st.density;
    if (UIV2_FONT_SCALES.includes(String(st.fontScale))) this.appearance.fontScale = String(st.fontScale);
    this._saveAppearance();
    this.applyAppearance();

    if (Array.isArray(st.kpiOrder) && st.kpiVisible && typeof st.kpiVisible === "object") {
      const known = new Set(KPI_CATALOG.map((k) => k.id));
      const order = st.kpiOrder.filter((k) => known.has(k));
      for (const k of KPI_CATALOG) if (!order.includes(k.id)) order.push(k.id);
      const visible = {};
      for (const k of KPI_CATALOG) visible[k.id] = st.kpiVisible[k.id] !== undefined ? Boolean(st.kpiVisible[k.id]) : k.defaultOn;
      this.kpiConfig = { order, visible };
      this._saveKpiConfig();
      this.renderTopKpiBar();
    }

    if (Array.isArray(st.panelOrder)) {
      const def = defaultPanelOrder();
      const known = new Set(def);
      const order = st.panelOrder.filter((k) => known.has(k));
      for (const k of def) if (!order.includes(k)) order.push(k);
      this.panelOrder = order;
      this._savePanelOrder();
      this.applyPanelOrder();
    }
    if (st.themePreset || st.customAccent) {
      const validPreset = st.themePreset === "custom" || ACCENT_THEME_PRESETS.some((x) => x.id === st.themePreset);
      this.theme = {
        preset: validPreset ? st.themePreset : "custom",
        customAccent: normalizeHex(st.customAccent) || this.theme.customAccent,
      };
      this._saveTheme();
      this.applyTheme();
    }
    if (this.ui.phase4) {
      if (st.mood) this.ui.phase4.setMood(st.mood);
      if (st.flowsVisible !== undefined) this.ui.phase4.setFlowsVisible(Boolean(st.flowsVisible));
      if (st.minimapCollapsed !== undefined) this.ui.phase4.setMinimapCollapsed(Boolean(st.minimapCollapsed));
    }

    this.ui.showToast(this.t("uiv2PresetApplied") + ": " + preset.name);
    if (this.configOpen) this.renderConfigModal();
    return true;
  }

  renameUserPreset(id, newName) {
    const clean = String(newName || "").trim();
    if (!clean) return false;
    const preset = this.userPresets.find((p) => p.id === id);
    if (!preset) return false;
    preset.name = clean.slice(0, 48);
    this.renamingPresetId = null;
    this._saveUserPresets();
    this.ui.showToast(this.t("uiv2PresetRenamed") + ": " + preset.name);
    if (this.configOpen) this.renderConfigModal();
    return true;
  }

  deleteUserPreset(id) {
    const idx = this.userPresets.findIndex((p) => p.id === id);
    if (idx < 0) return false;
    const [removed] = this.userPresets.splice(idx, 1);
    if (this.renamingPresetId === id) this.renamingPresetId = null;
    this._saveUserPresets();
    this.ui.showToast(this.t("uiv2PresetDeleted") + ": " + removed.name);
    if (this.configOpen) this.renderConfigModal();
    return true;
  }

  // ------------------------------------------------------------------ Config Modal
  openConfigModal() {
    this.configOpen = true;
    const modal = document.getElementById("uiv2ConfigModal");
    if (modal) modal.hidden = false;
    this.renderConfigModal();
  }

  closeConfigModal() {
    this.configOpen = false;
    this.renamingPresetId = null;
    const modal = document.getElementById("uiv2ConfigModal");
    if (modal) modal.hidden = true;
  }

  renderConfigModal() {
    const host = document.getElementById("uiv2ModalBody");
    if (!host) return;
    const byId = new Map(KPI_CATALOG.map((k) => [k.id, k]));

    const presetsHtml = this.userPresets.length
      ? this.userPresets.map((p) => {
          const isRenaming = this.renamingPresetId === p.id;
          const metaParts = [
            this.t("uiv2Density_" + (p.state?.density || "normal")),
            (p.state?.fontScale || "100") + " %",
            p.state?.mood ? this.t("p4Mood" + p.state.mood[0].toUpperCase() + p.state.mood.slice(1)) : "",
          ].filter(Boolean).join(" · ");
          if (isRenaming) {
            return '<div class="uiv2-preset-row renaming" data-preset-id="' + esc(p.id) + '">' +
              '<input type="text" class="uiv2-input uiv2-rename-input" value="' + esc(p.name) + '" maxlength="48">' +
              '<button type="button" class="btn primary sm" data-preset-rename-save="' + esc(p.id) + '">' + esc(this.t("uiv2Save")) + '</button>' +
              '<button type="button" class="btn ghost sm" data-preset-rename-cancel="' + esc(p.id) + '">' + esc(this.t("wgCancel")) + '</button>' +
            '</div>';
          }
          return '<div class="uiv2-preset-row" data-preset-id="' + esc(p.id) + '">' +
            '<div class="uiv2-preset-info">' +
              '<strong class="uiv2-preset-name">' + esc(p.name) + '</strong>' +
              '<span class="uiv2-preset-meta">' + esc(metaParts) + '</span>' +
            '</div>' +
            '<div class="uiv2-preset-actions">' +
              '<button type="button" class="btn primary sm" data-preset-apply="' + esc(p.id) + '">' + esc(this.t("uiv2Apply")) + '</button>' +
              '<button type="button" class="btn sm" data-preset-rename="' + esc(p.id) + '">' + esc(this.t("uiv2Rename")) + '</button>' +
              '<button type="button" class="btn ghost sm uiv2-danger" data-preset-del="' + esc(p.id) + '">' + esc(this.t("uiv2Delete")) + '</button>' +
            '</div>' +
          '</div>';
        }).join("")
      : '<div class="uiv2-empty">' + esc(this.t("uiv2PresetsEmpty")) + '</div>';

    const kpiRowsHtml = this.kpiConfig.order.map((id, idx) => {
      const spec = byId.get(id);
      if (!spec) return "";
      const checked = this.kpiConfig.visible[id] ? " checked" : "";
      const disUp = idx === 0 ? " disabled" : "";
      const disDown = idx === this.kpiConfig.order.length - 1 ? " disabled" : "";
      return '<div class="uiv2-kpi-row" data-kpi-cfg-id="' + id + '">' +
        '<label class="uiv2-check"><input type="checkbox" data-kpi-toggle="' + id + '"' + checked + '><span>' + esc(this.t(spec.labelKey)) + '</span></label>' +
        '<div class="uiv2-kpi-move">' +
          '<button type="button" class="btn icon sm" data-kpi-up="' + id + '"' + disUp + ' title="' + esc(this.t("uiv2MoveUp")) + '">&uarr;</button>' +
          '<button type="button" class="btn icon sm" data-kpi-down="' + id + '"' + disDown + ' title="' + esc(this.t("uiv2MoveDown")) + '">&darr;</button>' +
        '</div>' +
      '</div>';
    }).join("");

    host.innerHTML =
      // Spalte 1: Eigene Benutzer-Workspace-Presets
      '<section class="uiv2-card">' +
        '<h3 class="uiv2-card-title">' + esc(this.t("uiv2PresetsTitle")) + '</h3>' +
        '<p class="uiv2-card-hint">' + esc(this.t("uiv2PresetsHint")) + '</p>' +
        '<div class="uiv2-preset-create">' +
          '<input id="uiv2PresetNameInput" type="text" class="uiv2-input" maxlength="48" placeholder="' + esc(this.t("uiv2PresetPlaceholder")) + '">' +
          '<button id="uiv2PresetSaveBtn" type="button" class="btn primary sm">' + esc(this.t("uiv2Save")) + '</button>' +
        '</div>' +
        '<div id="uiv2PresetList" class="uiv2-preset-list">' + presetsHtml + '</div>' +
      '</section>' +
      // Spalte 2: Darstellung (Dichte & Schriftgrösse)
      '<section class="uiv2-card">' +
        '<h3 class="uiv2-card-title">' + esc(this.t("uiv2AppearanceTitle")) + '</h3>' +
        '<p class="uiv2-card-hint">' + esc(this.t("uiv2AppearanceHint")) + '</p>' +
        '<div class="uiv2-field">' +
          '<span class="uiv2-field-lbl">' + esc(this.t("uiv2DensityLabel")) + '</span>' +
          '<div class="uiv2-seg" id="uiv2DensitySeg">' +
            UIV2_DENSITIES.map((d) => '<button type="button" class="btn sm' + (this.appearance.density === d ? " active" : "") + '" data-set-density="' + d + '">' + esc(this.t("uiv2Density_" + d)) + '</button>').join("") +
          '</div>' +
        '</div>' +
        '<div class="uiv2-field">' +
          '<span class="uiv2-field-lbl">' + esc(this.t("uiv2FontScaleLabel")) + '</span>' +
          '<div class="uiv2-seg" id="uiv2FontScaleSeg">' +
            UIV2_FONT_SCALES.map((s) => '<button type="button" class="btn sm' + (this.appearance.fontScale === s ? " active" : "") + '" data-set-font="' + s + '">' + s + ' %</button>').join("") +
          '</div>' +
        '</div>' +
        '<div class="uiv2-preview-box">' +
          '<span class="uiv2-preview-lbl">' + esc(this.t("uiv2LivePreview")) + '</span>' +
          '<div class="uiv2-preview-sample">' + esc(this.t("uiv2PreviewText")) + '</div>' +
        '</div>' +
      '</section>' +
      // Spalte 3: Konfigurierbare Top-KPI-Leiste
      '<section class="uiv2-card">' +
        '<div class="uiv2-card-head">' +
          '<h3 class="uiv2-card-title">' + esc(this.t("uiv2KpiTitle")) + '</h3>' +
          '<button id="uiv2KpiResetBtn" type="button" class="btn ghost sm">' + esc(this.t("uiv2ResetDefault")) + '</button>' +
        '</div>' +
        '<p class="uiv2-card-hint">' + esc(this.t("uiv2KpiHint")) + '</p>' +
        '<div id="uiv2KpiConfigList" class="uiv2-kpi-list">' + kpiRowsHtml + '</div>' +
      '</section>' +
      // Spalte 4 (UI-v3): Panel-Reihenfolge
      '<section class="uiv2-card" id="uiv3PanelOrderSection">' +
        '<div class="uiv2-card-head">' +
          '<h3 class="uiv2-card-title">' + esc(this.t("uiv3PanelTitle")) + '</h3>' +
          '<button id="uiv3PanelResetBtn" type="button" class="btn ghost sm">' + esc(this.t("uiv2ResetDefault")) + '</button>' +
        '</div>' +
        '<p class="uiv2-card-hint">' + esc(this.t("uiv3PanelHint")) + '</p>' +
        '<div id="uiv3PanelOrderList" class="uiv2-kpi-list uiv3-panel-list">' +
          this.panelOrder.map((id, idx) => {
            const spec = PANEL_CATALOG.find((p) => p.id === id);
            if (!spec) return "";
            const disUp = idx === 0 ? " disabled" : "";
            const disDown = idx === this.panelOrder.length - 1 ? " disabled" : "";
            return '<div class="uiv2-kpi-row" data-panel-cfg-id="' + id + '">' +
              '<span class="uiv3-panel-name">' + (idx + 1) + '. ' + esc(this.t(spec.labelKey)) + '</span>' +
              '<div class="uiv2-kpi-move">' +
                '<button type="button" class="btn icon sm" data-panel-up="' + id + '"' + disUp + ' title="' + esc(this.t("uiv2MoveUp")) + '">&uarr;</button>' +
                '<button type="button" class="btn icon sm" data-panel-down="' + id + '"' + disDown + ' title="' + esc(this.t("uiv2MoveDown")) + '">&darr;</button>' +
              '</div>' +
            '</div>';
          }).join("") +
        '</div>' +
      '</section>' +
      // Spalte 5 (UI-v3): Akzent-Farbthema
      '<section class="uiv2-card" id="uiv3ThemeSection">' +
        '<h3 class="uiv2-card-title">' + esc(this.t("uiv3ThemeTitle")) + '</h3>' +
        '<p class="uiv2-card-hint">' + esc(this.t("uiv3ThemeHint")) + '</p>' +
        '<div class="uiv3-theme-grid" id="uiv3ThemePresets">' +
          ACCENT_THEME_PRESETS.map((p) =>
            '<button type="button" class="btn sm uiv3-theme-btn' + (this.theme.preset === p.id ? " active" : "") + '" data-theme-preset="' + p.id + '">' +
              '<span class="uiv3-swatch" style="background:' + p.hex + '"></span>' +
              '<span>' + esc(this.t(p.labelKey)) + '</span>' +
            '</button>'
          ).join("") +
        '</div>' +
        '<label class="uiv3-custom-color' + (this.theme.preset === "custom" ? " active" : "") + '" id="uiv3CustomAccentWrap">' +
          '<span>' + esc(this.t("uiv3ThemeCustom")) + '</span>' +
          '<input id="uiv3CustomAccentInput" type="color" value="' + esc(this.getEffectiveAccentHex()) + '">' +
          '<code id="uiv3CustomAccentHex">' + esc(this.getEffectiveAccentHex().toUpperCase()) + '</code>' +
        '</label>' +
      '</section>' +
      // Spalte 7 (UI-v4): Workstation-Layout-Presets
      '<section class="uiv2-card" id="uiv4WorkstationSection">' +
        '<h3 class="uiv2-card-title">' + esc(this.t("uiv4WsTitle")) + '</h3>' +
        '<p class="uiv2-card-hint">' + esc(this.t("uiv4WsHint")) + '</p>' +
        '<div class="uiv4-ws-grid" id="uiv4WorkstationPresets">' +
          WORKSTATION_PRESET_IDS.map((id) =>
            '<button type="button" class="btn sm uiv4-ws-btn' + (this.workstationPreset === id ? " active" : "") + '" data-uiv4-preset="' + id + '" aria-pressed="' + (this.workstationPreset === id) + '">' +
              '<span class="uiv4-ws-name">' + esc(this.t("uiv4Ws_" + id)) + '</span>' +
              '<span class="uiv4-ws-desc">' + esc(this.t("uiv4WsDesc_" + id)) + '</span>' +
            '</button>'
          ).join("") +
        '</div>' +
      '</section>' +
      // Spalte 6 (UI-v3): Workspace JSON Import / Export & Reset
      '<section class="uiv2-card" id="uiv3WorkspaceIoSection">' +
        '<h3 class="uiv2-card-title">' + esc(this.t("uiv3WorkspaceIoTitle")) + '</h3>' +
        '<p class="uiv2-card-hint">' + esc(this.t("uiv3WorkspaceIoHint")) + '</p>' +
        '<div class="uiv3-io-actions">' +
          '<button id="uiv3ExportWorkspaceBtn" type="button" class="btn primary sm">' + esc(this.t("uiv3ExportBtn")) + '</button>' +
          '<button id="uiv3ImportWorkspaceBtn" type="button" class="btn sm">' + esc(this.t("uiv3ImportBtn")) + '</button>' +
          '<input id="uiv3ImportWorkspaceInput" type="file" accept=".json,application/json" hidden>' +
          '<button id="uiv3ResetWorkspaceBtn" type="button" class="btn ghost sm uiv2-danger">' + esc(this.t("uiv3ResetWorkspaceBtn")) + '</button>' +
        '</div>' +
        '<div id="uiv3WorkspaceStatus" class="uiv3-status' + (this.workspaceStatus ? " " + this.workspaceStatus.kind : "") + '" role="status">' +
          (this.workspaceStatus ? esc(this.t(this.workspaceStatus.key)) : "") +
        '</div>' +
      '</section>';

    // Bind events
    const nameInput = host.querySelector("#uiv2PresetNameInput");
    const doSave = () => {
      const v = nameInput?.value?.trim();
      if (!v) return;
      this.saveUserPreset(v);
    };
    host.querySelector("#uiv2PresetSaveBtn")?.addEventListener("click", doSave);
    nameInput?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doSave(); } });

    host.querySelectorAll("[data-preset-apply]").forEach((b) =>
      b.addEventListener("click", () => this.applyUserPreset(b.dataset.presetApply)));
    host.querySelectorAll("[data-preset-rename]").forEach((b) =>
      b.addEventListener("click", () => { this.renamingPresetId = b.dataset.presetRename; this.renderConfigModal(); }));
    host.querySelectorAll("[data-preset-rename-save]").forEach((b) =>
      b.addEventListener("click", () => {
        const row = b.closest(".uiv2-preset-row");
        const inp = row?.querySelector(".uiv2-rename-input");
        this.renameUserPreset(b.dataset.presetRenameSave, inp?.value || "");
      }));
    host.querySelectorAll("[data-preset-rename-cancel]").forEach((b) =>
      b.addEventListener("click", () => { this.renamingPresetId = null; this.renderConfigModal(); }));
    host.querySelectorAll(".uiv2-rename-input").forEach((inp) =>
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const id = inp.closest(".uiv2-preset-row")?.dataset.presetId;
          if (id) this.renameUserPreset(id, inp.value);
        } else if (e.key === "Escape") {
          this.renamingPresetId = null;
          this.renderConfigModal();
        }
      }));
    host.querySelectorAll("[data-preset-del]").forEach((b) =>
      b.addEventListener("click", () => this.deleteUserPreset(b.dataset.presetDel)));

    host.querySelectorAll("[data-set-density]").forEach((b) =>
      b.addEventListener("click", () => this.setDensity(b.dataset.setDensity)));
    host.querySelectorAll("[data-set-font]").forEach((b) =>
      b.addEventListener("click", () => this.setFontScale(b.dataset.setFont)));

    host.querySelectorAll("[data-kpi-toggle]").forEach((chk) =>
      chk.addEventListener("change", () => this.setKpiVisible(chk.dataset.kpiToggle, chk.checked)));
    host.querySelectorAll("[data-kpi-up]").forEach((b) =>
      b.addEventListener("click", () => this.moveKpi(b.dataset.kpiUp, -1)));
    host.querySelectorAll("[data-kpi-down]").forEach((b) =>
      b.addEventListener("click", () => this.moveKpi(b.dataset.kpiDown, 1)));
    host.querySelector("#uiv2KpiResetBtn")?.addEventListener("click", () => this.resetKpis());

    // UI-v3: Panel Order
    host.querySelectorAll("[data-panel-up]").forEach((b) =>
      b.addEventListener("click", () => this.movePanel(b.dataset.panelUp, -1)));
    host.querySelectorAll("[data-panel-down]").forEach((b) =>
      b.addEventListener("click", () => this.movePanel(b.dataset.panelDown, 1)));
    host.querySelector("#uiv3PanelResetBtn")?.addEventListener("click", () => this.resetPanelOrder());

    // UI-v3: Accent Theme Presets & Custom Color Picker
    host.querySelectorAll("[data-theme-preset]").forEach((b) =>
      b.addEventListener("click", () => this.setThemePreset(b.dataset.themePreset)));
    const colorInp = host.querySelector("#uiv3CustomAccentInput");
    colorInp?.addEventListener("input", () => this.setCustomAccent(colorInp.value));
    colorInp?.addEventListener("change", () => this.setCustomAccent(colorInp.value));

    host.querySelectorAll("[data-uiv4-preset]").forEach((b) => b.addEventListener("click", () => this.applyWorkstationPreset(b.dataset.uiv4Preset)));

    // UI-v3: Workspace JSON Export / Import / Reset
    host.querySelector("#uiv3ExportWorkspaceBtn")?.addEventListener("click", () => this.downloadWorkspaceConfig());
    const impInput = host.querySelector("#uiv3ImportWorkspaceInput");
    host.querySelector("#uiv3ImportWorkspaceBtn")?.addEventListener("click", () => impInput?.click());
    impInput?.addEventListener("change", async () => {
      const f = impInput.files?.[0];
      if (!f) return;
      try {
        const text = await f.text();
        this.importWorkspaceConfig(text);
      } catch {
        this.workspaceStatus = { key: "uiv3StatusImportError", kind: "err" };
        this._updateWorkspaceStatusDom();
      } finally {
        impInput.value = "";
      }
    });
    host.querySelector("#uiv3ResetWorkspaceBtn")?.addEventListener("click", () => this.resetWorkspace());
  }

  // ------------------------------------------------------------------ A/B Policy Batch Lab
  setAbParam(key, value) {
    const spec = this.sim.paramByKey?.get(key);
    if (!spec) return false;
    const num = Number(value);
    if (!Number.isFinite(num)) return false;
    this.ab.bParams[key] = num;
    const out = document.querySelector('[data-ab-val="' + key + '"]');
    if (out) out.textContent = "B: " + this.ui.fmtParamVal(num, spec);
    const inp = document.querySelector('[data-ab-param="' + key + '"]');
    if (inp) inp.value = String(num);
    return true;
  }

  resetAbParamsToLive() {
    this.ab.bParams = this._defaultBParams();
    this.renderLabTab();
  }

  async runAbBatch(opts = {}) {
    if (this.ab.running) return null;
    const horizon = AB_HORIZONS.includes(Number(opts.horizon)) ? Number(opts.horizon) : this.ab.horizon;
    this.ab.horizon = horizon;
    this.ab.running = true;
    this.renderLabTab();

    const t0 = performance.now();
    let simA = null;
    let simB = null;
    try {
      const bOverrides = { ...this.ab.bParams };
      [simA, simB] = await Promise.all([
        this.sim.createIsolatedClone({}),
        this.sim.createIsolatedClone(bOverrides),
      ]);
      const stride = horizon >= 40 ? 2 : 1;
      const seriesA = [extractMetricsFromSim(simA)];
      const seriesB = [extractMetricsFromSim(simB)];
      let done = 0;
      while (done < horizon) {
        const stepN = Math.min(stride, horizon - done);
        simA.step(stepN);
        simB.step(stepN);
        done += stepN;
        seriesA.push(extractMetricsFromSim(simA));
        seriesB.push(extractMetricsFromSim(simB));
      }
      const finalA = seriesA[seriesA.length - 1];
      const finalB = seriesB[seriesB.length - 1];
      const deltas = {};
      for (const m of AB_METRICS) {
        const a = finalA[m.id];
        const b = finalB[m.id];
        const abs = b - a;
        const pct = Math.abs(a) > 1e-9 ? ((b - a) / Math.abs(a)) * 100 : 0;
        deltas[m.id] = { a, b, abs, pct };
      }
      this.ab.result = {
        seed: this.sim.currentSeed(),
        horizon,
        elapsedMs: performance.now() - t0,
        mode: simA.mode,
        isolated: simA !== this.sim && simB !== this.sim && simA.wasm !== this.sim.wasm && simB.wasm !== this.sim.wasm,
        bParams: { ...bOverrides },
        seriesA,
        seriesB,
        finalA,
        finalB,
        deltas,
      };
      return this.ab.result;
    } finally {
      try { simA?.destroy(); } catch { /* ignore */ }
      try { simB?.destroy(); } catch { /* ignore */ }
      this.ab.running = false;
      this.renderLabTab();
    }
  }

  applyVariantB() {
    const src = this.ab.result?.bParams || this.ab.bParams;
    let changed = 0;
    for (const [k, v] of Object.entries(src)) {
      if (this.sim.paramByKey?.has(k) && this.sim.params[k] !== v) {
        this.sim.setParam(k, v);
        changed += 1;
      }
    }
    this.ui.renderParamList?.();
    this.ui.updateModifiedBadge?.();
    this.ui.updateLiveViews?.();
    this.ui.addLog?.(this.t("uiv2AbAppliedLog") + " (" + changed + ")", { kind: "system" });
    this.ui.showToast(this.t("uiv2AbAppliedToast") + " (" + changed + ")");
    this.renderLabTab();
    return changed;
  }

  _renderAbChartSvg(res) {
    const metricSpec = AB_METRICS.find((m) => m.id === this.ab.chartMetric) || AB_METRICS[0];
    const sA = res.seriesA || [];
    const sB = res.seriesB || [];
    if (sA.length < 2 || sB.length < 2) return "";
    const W = 310, H = 132, padL = 46, padR = 10, padT = 12, padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const valsA = sA.map((p) => Number(p[metricSpec.id]) || 0);
    const valsB = sB.map((p) => Number(p[metricSpec.id]) || 0);
    let minV = Math.min(...valsA, ...valsB);
    let maxV = Math.max(...valsA, ...valsB);
    if (Math.abs(maxV - minV) < 1e-6) {
      minV -= 1;
      maxV += 1;
    } else {
      const pad = (maxV - minV) * 0.08;
      minV -= pad;
      maxV += pad;
    }
    const xOf = (i, len) => padL + (i / Math.max(1, len - 1)) * plotW;
    const yOf = (v) => padT + (1 - (v - minV) / (maxV - minV)) * plotH;
    const ptsA = valsA.map((v, i) => xOf(i, valsA.length).toFixed(1) + "," + yOf(v).toFixed(1)).join(" ");
    const ptsB = valsB.map((v, i) => xOf(i, valsB.length).toFixed(1) + "," + yOf(v).toFixed(1)).join(" ");
    const midV = (minV + maxV) / 2;
    const yTicks = [maxV, midV, minV];
    const gridHtml = yTicks.map((tv) => {
      const y = yOf(tv).toFixed(1);
      const lbl = this.fmtMetricValue(tv, metricSpec.fmt);
      return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="rgba(142,161,184,0.16)" stroke-width="1"/>' +
        '<text x="' + (padL - 4) + '" y="' + (Number(y) + 3).toFixed(1) + '" text-anchor="end" fill="#8ea1b8" font-size="8.5">' + esc(lbl) + '</text>';
    }).join("");
    const lastAX = xOf(valsA.length - 1, valsA.length).toFixed(1);
    const lastAY = yOf(valsA[valsA.length - 1]).toFixed(1);
    const lastBX = xOf(valsB.length - 1, valsB.length).toFixed(1);
    const lastBY = yOf(valsB[valsB.length - 1]).toFixed(1);
    return '<svg id="abChartSvg" class="uiv2-ab-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(this.t(metricSpec.labelKey)) + '">' +
      gridHtml +
      '<polyline fill="none" stroke="#5cc8ff" stroke-width="1.8" stroke-dasharray="4 3" points="' + ptsA + '"/>' +
      '<polyline fill="none" stroke="#e7b94c" stroke-width="2.2" points="' + ptsB + '"/>' +
      '<circle cx="' + lastAX + '" cy="' + lastAY + '" r="3" fill="#5cc8ff"/>' +
      '<circle cx="' + lastBX + '" cy="' + lastBY + '" r="3.2" fill="#e7b94c"/>' +
      '<text x="' + padL + '" y="' + (H - 5) + '" fill="#8ea1b8" font-size="8.5">T0</text>' +
      '<text x="' + (padL + plotW / 2).toFixed(1) + '" y="' + (H - 5) + '" text-anchor="middle" fill="#8ea1b8" font-size="8.5">T' + Math.round(res.horizon / 2) + '</text>' +
      '<text x="' + (W - padR) + '" y="' + (H - 5) + '" text-anchor="end" fill="#8ea1b8" font-size="8.5">T' + res.horizon + '</text>' +
    '</svg>';
  }

  renderLabTab() {
    const host = document.getElementById("pane-lab");
    if (!host) return;
    const seed = this.sim.currentSeed();
    const controlsHtml = AB_POLICY_PARAM_KEYS.map((key) => {
      const spec = this.sim.paramByKey?.get(key);
      if (!spec) return "";
      const label = this.ui.lang === "en" ? spec.label_en : spec.label_de;
      const baseVal = this.sim.params[key];
      const expVal = this.ab.bParams[key] !== undefined ? this.ab.bParams[key] : baseVal;
      const diffCls = Math.abs(Number(expVal) - Number(baseVal)) > 1e-9 ? " modified" : "";
      return '<div class="uiv2-ab-param' + diffCls + '">' +
        '<div class="uiv2-ab-param-head">' +
          '<span class="uiv2-ab-param-lbl">' + esc(label) + '</span>' +
          '<span class="uiv2-ab-param-vals">' +
            '<span class="uiv2-ab-base" title="A">A: ' + esc(this.ui.fmtParamVal(baseVal, spec)) + '</span>' +
            '<strong class="uiv2-ab-exp" data-ab-val="' + key + '">B: ' + esc(this.ui.fmtParamVal(expVal, spec)) + '</strong>' +
          '</span>' +
        '</div>' +
        '<input type="range" class="uiv2-ab-slider" data-ab-param="' + key + '" min="' + spec.min + '" max="' + spec.max + '" step="' + spec.step + '" value="' + expVal + '">' +
      '</div>';
    }).join("");

    let resultHtml = '<div class="uiv2-empty">' + esc(this.t("uiv2AbEmpty")) + '</div>';
    const res = this.ab.result;
    if (res) {
      const rowsHtml = AB_METRICS.map((m) => {
        const d = res.deltas[m.id];
        const goodSign = d.abs * m.higherBetter;
        const cls = Math.abs(d.abs) < 1e-9 ? "" : (goodSign > 0 ? " pos" : " neg");
        return '<tr data-ab-metric-row="' + m.id + '">' +
          '<td>' + esc(this.t(m.labelKey)) + '</td>' +
          '<td class="num">' + esc(this.fmtMetricValue(d.a, m.fmt)) + '</td>' +
          '<td class="num">' + esc(this.fmtMetricValue(d.b, m.fmt)) + '</td>' +
          '<td class="num' + cls + '">' + esc(this.fmtDeltaAbs(d.abs, m.fmt)) + '</td>' +
          '<td class="num' + cls + '">' + esc(this.fmtDeltaPct(d.a, d.b)) + '</td>' +
        '</tr>';
      }).join("");

      const metricOpts = AB_METRICS.map((m) =>
        '<option value="' + m.id + '"' + (this.ab.chartMetric === m.id ? " selected" : "") + '>' + esc(this.t(m.labelKey)) + '</option>'
      ).join("");

      resultHtml =
        '<div class="uiv2-ab-meta">' +
          '<span>Seed ' + res.seed + ' · ' + res.horizon + ' ' + esc(this.t("uiv2AbTicks")) + '</span>' +
          '<span>' + esc(this.ui.fmtDec(res.elapsedMs, 0)) + ' ms · ' + (res.mode === "wasm" ? "WASM" : "JS") + '</span>' +
        '</div>' +
        '<div class="uiv2-ab-table-wrap"><table class="uiv2-ab-table" id="abResultTable">' +
          '<thead><tr><th>' + esc(this.t("uiv2AbColMetric")) + '</th><th>A</th><th>B</th><th>&Delta;</th><th>&Delta; %</th></tr></thead>' +
          '<tbody>' + rowsHtml + '</tbody>' +
        '</table></div>' +
        '<div class="uiv2-ab-chart-card">' +
          '<div class="uiv2-ab-chart-head">' +
            '<span class="uiv2-ab-legend"><i class="leg-a"></i>A &nbsp;<i class="leg-b"></i>B</span>' +
            '<select id="abChartMetricSel" class="tb-select uiv2-ab-select">' + metricOpts + '</select>' +
          '</div>' +
          this._renderAbChartSvg(res) +
        '</div>' +
        '<div class="uiv2-ab-apply-row">' +
          '<button id="abApplyBBtn" type="button" class="btn primary uiv2-full">' + esc(this.t("uiv2AbApplyB")) + '</button>' +
        '</div>';
    }

    host.innerHTML =
      '<div class="uiv2-lab-wrap">' +
        '<div class="uiv2-lab-head">' +
          '<div><strong>' + esc(this.t("uiv2AbTitle")) + '</strong><div class="uiv2-lab-sub">' + esc(this.t("uiv2AbSubtitle")) + ' (Seed ' + seed + ')</div></div>' +
        '</div>' +
        '<div class="uiv2-ab-horizon-row">' +
          '<span class="uiv2-field-lbl">' + esc(this.t("uiv2AbHorizon")) + '</span>' +
          '<div class="uiv2-seg" id="abHorizonSeg">' +
            AB_HORIZONS.map((h) => '<button type="button" class="btn sm' + (this.ab.horizon === h ? " active" : "") + '" data-ab-horizon="' + h + '">' + h + ' ' + esc(this.t("uiv2AbTicksShort")) + '</button>').join("") +
          '</div>' +
        '</div>' +
        '<div class="uiv2-ab-params">' + controlsHtml + '</div>' +
        '<div class="uiv2-ab-actions">' +
          '<button id="abRunBtn" type="button" class="btn primary"' + (this.ab.running ? " disabled" : "") + '>' + esc(this.ab.running ? this.t("uiv2AbRunning") : this.t("uiv2AbRun")) + '</button>' +
          '<button id="abResetBtn" type="button" class="btn ghost sm">' + esc(this.t("uiv2AbReset")) + '</button>' +
        '</div>' +
        '<div id="abResultArea" class="uiv2-ab-results">' + resultHtml + '</div>' +
      '</div>';

    host.querySelectorAll("[data-ab-horizon]").forEach((b) =>
      b.addEventListener("click", () => { this.ab.horizon = Number(b.dataset.abHorizon); this.renderLabTab(); }));
    host.querySelectorAll("[data-ab-param]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const key = inp.dataset.abParam;
        const spec = this.sim.paramByKey?.get(key);
        const val = Number(inp.value);
        this.ab.bParams[key] = val;
        const out = host.querySelector('[data-ab-val="' + key + '"]');
        if (out && spec) out.textContent = "B: " + this.ui.fmtParamVal(val, spec);
        const row = inp.closest(".uiv2-ab-param");
        if (row) row.classList.toggle("modified", Math.abs(val - Number(this.sim.params[key])) > 1e-9);
      });
    });
    host.querySelector("#abRunBtn")?.addEventListener("click", () => this.runAbBatch());
    host.querySelector("#abResetBtn")?.addEventListener("click", () => this.resetAbParamsToLive());
    host.querySelector("#abChartMetricSel")?.addEventListener("change", (e) => {
      this.ab.chartMetric = e.target.value;
      this.renderLabTab();
    });
    host.querySelector("#abApplyBBtn")?.addEventListener("click", () => this.applyVariantB());
  }

  // ------------------------------------------------------------------ Lifecycle Hooks
  renderStaticText() {
    document.querySelectorAll("[data-uiv2-i18n]").forEach((el) => {
      el.textContent = this.t(el.dataset.uiv2I18n);
    });
    const cfgBtn = document.getElementById("uiv2ConfigBtn");
    if (cfgBtn) cfgBtn.title = this.t("uiv2ConfigBtnTip");
    const bar = document.getElementById("topKpiBar");
    if (bar) bar.setAttribute("aria-label", this.t("uiv2KpiTitle"));
    document.querySelectorAll("[data-uiv4-ws]").forEach((o) => { o.textContent = this.t(o.dataset.uiv4Ws); });
    const wsSel = document.getElementById("workstationPresetSelect");
    if (wsSel) { wsSel.title = this.t("uiv4WsTitle"); wsSel.setAttribute("aria-label", this.t("uiv4WsTitle")); }
    this._syncWorkstationControls();
    this.renderTopKpiBar();
    if (this.configOpen) this.renderConfigModal();
    if (this.ui.activeInspectorTab === "lab") this.renderLabTab();
  }

  update() {
    if (!this._mounted) return;
    this.renderTopKpiBar();
  }

  onWorldReloaded() {
    this.ab.bParams = this._defaultBParams();
    this.ab.result = null;
    this.renderTopKpiBar();
    if (this.ui.activeInspectorTab === "lab") this.renderLabTab();
  }
}
