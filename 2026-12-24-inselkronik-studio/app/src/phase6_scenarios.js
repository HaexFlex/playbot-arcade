import { compressP26State } from "./phase26_adapter.js";
import { compressP27State } from "./phase27_adapter.js";
import { compressP28State } from "./phase28_adapter.js";
import { compressP30State } from "./phase30_adapter.js";
// Phase 6 (Chunk 90): Erweiterte Szenario-Bibliothek & Live-Validator direkt im Weltgenerator.
// Reines ES-Modul (0 externe Abhängigkeiten, de-CH & EN, 0 Eszett).

import { compressTradeState, compressEpochLedger, compressTimeseriesHistory, isCompressedTimeseries, scenarioStorageMessage, showScenarioWarning, scenarioSaveError } from "./phase25_adapter.js";

export const CUSTOM_SCENARIOS_KEY = "inselkronik-studio-custom-scenarios";
export const MAX_CUSTOM_SCENARIOS = 24;

/** Formatiert Ganzzahlen oder Dezimalzahlen konsistent in de-CH (Komma, U+2212) oder EN. */
export function fmtScenNum(val, decimals = 0, lang = "de-CH") {
  const n = Number(val);
  if (!Number.isFinite(n)) return lang === "en" ? "0" : "0";
  const isEn = lang === "en";
  const neg = n < 0;
  const fixed = Math.abs(n).toFixed(decimals);
  const [intPart, decPart] = fixed.split(".");
  const sep = isEn ? "," : "\u2019";
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  const body = decPart !== undefined ? grouped + (isEn ? "." : ",") + decPart : grouped;
  return (neg ? (isEn ? "-" : "\u2212") : "") + body;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Validiert ein Szenario-JSON gegen das Studio-Konfigurationsschema.
 * Gibt strukturierte Fehler, Warnungen und eine kompakte Zusammenfassung zurück.
 */
export function validateScenarioPayload(data, schema) {
  const errors = [];
  const warnings = [];
  const summary = {
    name: "",
    seed: null,
    topology: null,
    epoch: null,
    provinceCount: null,
    nationCount: null,
    savedTick: 0,
    historyCount: 0,
    paramCount: 0,
  };

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    errors.push({ code: "not_object", key: "root" });
    return { valid: false, errors, warnings, summary };
  }

  if (data.schema_version !== "3.0.0") {
    errors.push({ code: "bad_schema_version", key: "schema_version", actual: String(data.schema_version ?? "") });
  }

  if (!data.params || typeof data.params !== "object" || Array.isArray(data.params)) {
    errors.push({ code: "missing_params", key: "params" });
    return { valid: false, errors, warnings, summary };
  }

  if (!data.meta || typeof data.meta !== "object") {
    warnings.push({ code: "missing_meta", key: "meta" });
  } else {
    summary.name = String(data.meta.name || data.meta.title_de || data.meta.title_en || "").trim();
  }

  const rawSeed = data.seed !== undefined ? data.seed : data.params["world.seed"];
  const seedNum = Number(rawSeed);
  if (!Number.isFinite(seedNum) || !Number.isInteger(seedNum) || seedNum < 1 || seedNum > 2147483647) {
    errors.push({ code: "bad_seed", key: "seed", actual: String(rawSeed ?? "") });
  } else {
    summary.seed = seedNum;
  }

  const paramMap = new Map();
  if (schema && Array.isArray(schema.parameters)) {
    for (const p of schema.parameters) paramMap.set(p.key, p);
  }

  const entries = Object.entries(data.params);
  summary.paramCount = entries.length;
  if (entries.length === 0) {
    warnings.push({ code: "empty_params", key: "params" });
  }

  for (const [k, v] of entries) {
    const spec = paramMap.get(k);
    if (!spec) {
      warnings.push({ code: "unknown_param", key: k });
      continue;
    }
    if (spec.type === "bool") {
      if (typeof v !== "boolean") {
        warnings.push({ code: "coerced_bool", key: k });
      }
    } else if (spec.type === "enum") {
      const allowed = Array.isArray(spec.options)
        ? spec.options.map((o) => (typeof o === "object" && o !== null ? o.value : o))
        : [];
      if (allowed.length && !allowed.includes(v)) {
        errors.push({ code: "invalid_enum", key: k, actual: String(v) });
      }
    } else {
      const num = Number(v);
      if (!Number.isFinite(num)) {
        errors.push({ code: "non_finite_param", key: k, actual: String(v) });
      } else {
        if (spec.min !== undefined && num < spec.min) {
          errors.push({ code: "param_below_min", key: k, min: spec.min, actual: num });
        }
        if (spec.max !== undefined && num > spec.max) {
          errors.push({ code: "param_above_max", key: k, max: spec.max, actual: num });
        }
      }
    }
  }

  summary.topology = data.params["world.topology"] ?? null;
  summary.epoch = data.params["world.start_epoch"] ?? data.ui_layout?.epoch ?? null;
  summary.provinceCount = Number.isFinite(Number(data.params["world.province_count"]))
    ? Number(data.params["world.province_count"])
    : null;
  summary.nationCount = Number.isFinite(Number(data.params["world.nation_count"]))
    ? Number(data.params["world.nation_count"])
    : null;

  if (data.snapshot_meta !== undefined) {
    if (!data.snapshot_meta || typeof data.snapshot_meta !== "object") {
      errors.push({ code: "bad_snapshot_meta", key: "snapshot_meta" });
    } else if (data.snapshot_meta.tick !== undefined) {
      const tk = Number(data.snapshot_meta.tick);
      if (!Number.isFinite(tk) || tk < 0 || !Number.isInteger(tk)) {
        errors.push({ code: "bad_tick", key: "snapshot_meta.tick", actual: String(data.snapshot_meta.tick) });
      } else {
        summary.savedTick = tk;
      }
    }
  }

  if (data.timeseries_history !== undefined) {
    const h = data.timeseries_history;
    if (isCompressedTimeseries(h)) {
      if ((h.version !== 2 && !(h.version === 3 && h.transform === "province-delta-v1")) || (h.version === 2 && h.transform !== undefined) || h.encoding !== "gzip+base64" || !Number.isSafeInteger(h.rawLength) || h.rawLength <= 0 ||
          h.rawLength > 128 * 1024 * 1024 || !Number.isSafeInteger(h.entryCount) || h.entryCount < 0 ||
          typeof h.data !== "string" || !h.data.length || h.data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(h.data)) {
        errors.push({ code: "bad_history", key: "timeseries_history" });
      } else {
        summary.historyCount = h.entryCount;
      }
    } else if (!h || typeof h !== "object" || !Array.isArray(h.entries)) {
      warnings.push({ code: "bad_history", key: "timeseries_history" });
    } else {
      summary.historyCount = h.entries.length;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary,
  };
}

export function loadCustomScenarios(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(CUSTOM_SCENARIOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x) => x && typeof x === "object" && x.id && x.scenario && typeof x.scenario === "object");
  } catch {
    return [];
  }
}

let customScenarioStorageError = null;

export function saveCustomScenarios(items, storage = globalThis.localStorage) {
  customScenarioStorageError = null;
  try {
    const trimmed = Array.isArray(items) ? items.slice(0, MAX_CUSTOM_SCENARIOS) : [];
    storage?.setItem(CUSTOM_SCENARIOS_KEY, JSON.stringify(trimmed));
    return trimmed;
  } catch (error) {
    customScenarioStorageError = { error };
    return [];
  }
}


export const MAX_SCENARIO_NAME_LEN = 64;

/**
 * Chunk 94: Reine Umbenennungs-Logik fuer ein gespeichertes eigenes Szenario.
 * Gibt eine neue Liste zurueck (Original bleibt unveraendert). Leerer Name oder unbekannte ID => ok:false.
 */
export function renameCustomScenarioEntry(items, id, newName, now = new Date().toISOString()) {
  const list = Array.isArray(items) ? items : [];
  const name = String(newName ?? "").trim().slice(0, MAX_SCENARIO_NAME_LEN);
  if (!name) return { ok: false, reason: "empty", items: list, name: "" };
  const idx = list.findIndex((x) => x && x.id === id);
  if (idx < 0) return { ok: false, reason: "not_found", items: list, name };
  const prev = list[idx];
  const scenario = prev.scenario && typeof prev.scenario === "object" ? { ...prev.scenario } : {};
  const meta = scenario.meta && typeof scenario.meta === "object" && !Array.isArray(scenario.meta) ? { ...scenario.meta } : {};
  meta.name = name;
  scenario.meta = meta;
  const next = list.slice();
  next[idx] = { ...prev, title: name, name, scenario, updatedAt: now };
  return { ok: true, reason: "", items: next, name, item: next[idx] };
}

export class Phase6ScenarioHub {
  constructor(ui) {
    this.ui = ui;
    this.activeTab = "custom"; // "custom" | "validator"
    this.customScenarios = loadCustomScenarios();
    this.lastParsed = null;
    this.lastValidation = null;
    this.rootEl = null;
    this.renamingId = null; // Chunk 94: ID des Szenarios im Inline-Umbenennen-Modus
    this.renameDraft = null;
  }

  t(key) {
    return this.ui.t(key);
  }

  mount() {
    const col = document.querySelector(".wg-scenarios-col");
    if (!col || document.getElementById("p6ScenarioHub")) return;

    const wrap = document.createElement("div");
    wrap.id = "p6ScenarioHub";
    wrap.className = "p6-scen-hub";
    wrap.innerHTML =
      '<div class="p6-scen-tabs" role="tablist">' +
        '<button type="button" class="p6-scen-tab active" data-p6-scen-tab="custom" role="tab"></button>' +
        '<button type="button" class="p6-scen-tab" data-p6-scen-tab="validator" role="tab"></button>' +
      '</div>' +
      '<div class="p6-scen-pane" data-p6-scen-pane="custom">' +
        '<div class="p6-scen-save-row">' +
          '<input id="p6ScenNameInput" type="text" maxlength="64" class="p6-scen-input" />' +
          '<button type="button" id="p6ScenSaveCurBtn" class="btn primary sm"></button>' +
        '</div>' +
        '<div id="p6CustomScenList" class="p6-custom-list"></div>' +
      '</div>' +
      '<div class="p6-scen-pane" data-p6-scen-pane="validator" hidden>' +
        '<div class="p6-val-toolbar">' +
          '<button type="button" id="p6ValLoadCurrentBtn" class="btn sm"></button>' +
          '<button type="button" id="p6ValPickFileBtn" class="btn sm"></button>' +
          '<button type="button" id="p6ValClearBtn" class="btn sm"></button>' +
          '<input type="file" id="p6ValFileInput" accept=".json,application/json" hidden />' +
        '</div>' +
        '<textarea id="p6ValTextarea" class="p6-val-textarea" rows="6" spellcheck="false"></textarea>' +
        '<div id="p6ValStatus" class="p6-val-status" data-state="idle"></div>' +
        '<div id="p6ValSummary" class="p6-val-summary"></div>' +
        '<ul id="p6ValMessages" class="p6-val-messages"></ul>' +
        '<div class="p6-val-actions">' +
          '<button type="button" id="p6ValImportBtn" class="btn primary sm" disabled></button>' +
          '<button type="button" id="p6ValSaveLibBtn" class="btn sm" disabled></button>' +
        '</div>' +
      '</div>';

    col.appendChild(wrap);
    this.rootEl = wrap;

    wrap.querySelectorAll("[data-p6-scen-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.setTab(btn.dataset.p6ScenTab);
      });
    });

    document.getElementById("p6ScenSaveCurBtn")?.addEventListener("click", () => this.saveCurrentWorld());
    document.getElementById("p6ValLoadCurrentBtn")?.addEventListener("click", () => this.loadCurrentIntoValidator());
    document.getElementById("p6ValClearBtn")?.addEventListener("click", () => {
      const ta = document.getElementById("p6ValTextarea");
      if (ta) ta.value = "";
      this.runLiveValidation("");
    });
    const fileInput = document.getElementById("p6ValFileInput");
    document.getElementById("p6ValPickFileBtn")?.addEventListener("click", () => fileInput?.click());
    fileInput?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const ta = document.getElementById("p6ValTextarea");
        if (ta) ta.value = text;
        this.runLiveValidation(text);
      } finally {
        fileInput.value = "";
      }
    });
    document.getElementById("p6ValTextarea")?.addEventListener("input", (e) => {
      this.runLiveValidation(e.target.value);
    });
    document.getElementById("p6ValImportBtn")?.addEventListener("click", () => this.importValidated());
    document.getElementById("p6ValSaveLibBtn")?.addEventListener("click", () => this.saveValidatedToLibrary());

    this.renderStaticText();
  }

  setTab(tab) {
    this.activeTab = tab === "validator" ? "validator" : "custom";
    if (!this.rootEl) return;
    this.rootEl.querySelectorAll("[data-p6-scen-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.p6ScenTab === this.activeTab);
    });
    this.rootEl.querySelectorAll("[data-p6-scen-pane]").forEach((p) => {
      p.hidden = p.dataset.p6ScenPane !== this.activeTab;
    });
  }

  renderStaticText() {
    if (!this.rootEl) return;
    const customTab = this.rootEl.querySelector('[data-p6-scen-tab="custom"]');
    const valTab = this.rootEl.querySelector('[data-p6-scen-tab="validator"]');
    if (customTab) {
      customTab.textContent = this.t("p6ScenCustomTab") + " (" + fmtScenNum(this.customScenarios.length, 0, this.ui.lang) + ")";
    }
    if (valTab) valTab.textContent = this.t("p6ScenValidatorTab");

    const nameIn = document.getElementById("p6ScenNameInput");
    if (nameIn) nameIn.placeholder = this.t("p6ScenNamePlaceholder");
    const saveBtn = document.getElementById("p6ScenSaveCurBtn");
    if (saveBtn) saveBtn.textContent = this.t("p6ScenSaveCurrent");

    const loadCur = document.getElementById("p6ValLoadCurrentBtn");
    if (loadCur) loadCur.textContent = this.t("p6ValLoadCurrent");
    const pickFile = document.getElementById("p6ValPickFileBtn");
    if (pickFile) pickFile.textContent = this.t("p6ValPickFile");
    const clearBtn = document.getElementById("p6ValClearBtn");
    if (clearBtn) clearBtn.textContent = this.t("p6ValClear");
    const ta = document.getElementById("p6ValTextarea");
    if (ta) ta.placeholder = this.t("p6ValPlaceholder");
    const impBtn = document.getElementById("p6ValImportBtn");
    if (impBtn) impBtn.textContent = this.t("p6ValImportLaunch");
    const saveLibBtn = document.getElementById("p6ValSaveLibBtn");
    if (saveLibBtn) saveLibBtn.textContent = this.t("p6ValSaveToLib");

    this.renderCustomList();
    this.renderValidationOutput();
  }

  _libraryWriteFailed() {
    if (!customScenarioStorageError) return false;
    showScenarioWarning(this.ui, scenarioStorageMessage(this.ui.lang, customScenarioStorageError.error));
    return true;
  }

  async saveCurrentWorld() {
    const input = document.getElementById("p6ScenNameInput");
    const entered = (input?.value || "").trim();
    let payload, compacted;
    try {
      const pending = this.ui.exportScenarioCompressed();
      pending.catch(() => {});
      const previous = this._librarySaveQueue || Promise.resolve();
      const current = previous.catch(() => {}).then(() => pending);
      this._librarySaveQueue = current;
      payload = await current;
      compacted = await this._prepareLibraryCompression();
    } catch {
      showScenarioWarning(this.ui, scenarioSaveError(this.ui));
      return false;
    }
    const customName = entered || payload.meta?.name || ("Seed " + payload.seed);
    payload.meta = { ...(payload.meta || {}), name: customName };
    if (!this._addToLibrary(customName, payload, compacted)) return false;
    if (input && (input.value || "").trim() === entered) input.value = "";
    if (this.ui.audio) this.ui.audio.playSfx("bookmarkSaved");
    this.ui.showToast(this.t("p6ScenSavedToast") + ": " + customName);
    return true;
  }

  /** Bereitet ältere Bibliothekseinträge verlustfrei komprimiert vor; geschrieben wird erst mit dem neuen Speicherstand. */
  async _prepareLibraryCompression() {
    const compacted = new Map();
    for (const item of this.customScenarios || []) {
      const original = item?.scenario;
      if (!original || typeof original !== "object" || Array.isArray(original)) continue;
      let scenario = original;
      const migrate = async (key, compress) => {
        const value = original[key];
        if (!value || typeof value !== "object" || Array.isArray(value)) return;
        try {
          const packed = await compress(value);
          if (packed !== value && (key === "phase23" || JSON.stringify(packed).length < JSON.stringify(value).length)) {
            scenario = { ...scenario, [key]: packed };
          }
        } catch { /* Älteren Block unverändert behalten. */ }
      };
      const ledger = original.phase23;
      if (ledger && typeof ledger === "object" && !Array.isArray(ledger) && Array.isArray(ledger.entries)) {
        await migrate("phase23", compressEpochLedger);
      }
      const history = original.timeseries_history;
      if (history && (Array.isArray(history.entries) || history.version === 2)) {
        await migrate("timeseries_history", (value) => compressTimeseriesHistory(value, { upgrade: true }));
      }
      for (const [key, compress] of [["phase25", compressTradeState], ["phase26", compressP26State], ["phase27", compressP27State], ["phase28", compressP28State], ["phase30", compressP30State]]) {
        const value = original[key];
        if (value && value.version === 1 && value.encoding === "base64") await migrate(key, compress);
      }
      if (scenario !== original) compacted.set(item, { ...item, scenario });
    }
    return compacted;
  }

  _addToLibrary(title, scenario, compacted = null) {
    const entry = {
      id: "custom-" + Date.now() + "-" + Math.floor(Math.random() * 10000),
      title: String(title).slice(0, 64),
      savedAt: new Date().toISOString(),
      scenario,
    };
    const existing = compacted?.size ? this.customScenarios.map((item) => compacted.get(item) || item) : this.customScenarios;
    const stored = saveCustomScenarios([entry, ...existing]);
    if (this._libraryWriteFailed()) return false;
    this.customScenarios = stored;
    this.renderStaticText();
    return true;
  }

  renderCustomList() {
    const list = document.getElementById("p6CustomScenList");
    if (!list) return;
    if (!this.customScenarios.length) {
      list.innerHTML = '<p class="p6-custom-empty">' + escapeHtml(this.t("p6ScenEmpty")) + "</p>";
      return;
    }
    const lang = this.ui.lang;
    list.innerHTML = this.customScenarios.map((item) => {
      const sc = item.scenario || {};
      const seed = sc.seed ?? sc.params?.["world.seed"] ?? 0;
      const tick = sc.snapshot_meta?.tick ?? 0;
      const topo = sc.params?.["world.topology"] || "continent";
      return '<div class="wg-scen-card p6-custom-card" data-custom-id="' + escapeHtml(item.id) + '">' +
        '<div class="wg-scen-head">' +
          '<strong class="wg-scen-title">' + escapeHtml(item.title) + "</strong>" +
          '<div class="p6-custom-actions">' +
            '<button type="button" class="btn primary sm" data-p6-launch="' + escapeHtml(item.id) + '">' + escapeHtml(this.t("wgLaunchScenario")) + "</button>" +
            '<button type="button" class="btn sm" data-p6-inspect="' + escapeHtml(item.id) + '">' + escapeHtml(this.t("p6ScenInspectBtn")) + "</button>" +
            '<button type="button" class="btn sm" data-p6-export="' + escapeHtml(item.id) + '">JSON</button>' +
            '<button type="button" class="btn sm" data-p6-rename="' + escapeHtml(item.id) + '" aria-expanded="' + (this.renamingId === item.id ? "true" : "false") + '">' + escapeHtml(this.t("p6ScenRenameBtn")) + "</button>" +
            '<button type="button" class="btn sm danger" data-p6-delete="' + escapeHtml(item.id) + '" title="' + escapeHtml(this.t("p6ScenDeleteBtn")) + '">✕</button>' +
          "</div>" +
        "</div>" +
        (this.renamingId === item.id
          ? '<div class="p6-rename-row" data-p6-rename-row="' + escapeHtml(item.id) + '">' +
              '<input type="text" class="p6-scen-input p6-rename-input" maxlength="64" data-p6-rename-input="' + escapeHtml(item.id) + '" value="' + escapeHtml(this.renameDraft !== null ? this.renameDraft : (item.title ?? item.name ?? "")) + '" aria-label="' + escapeHtml(this.t("p6ScenRenameBtn")) + '" />' +
              '<button type="button" class="btn primary sm" data-p6-rename-save="' + escapeHtml(item.id) + '">' + escapeHtml(this.t("p6ScenRenameSave")) + "</button>" +
              '<button type="button" class="btn sm" data-p6-rename-cancel="' + escapeHtml(item.id) + '">' + escapeHtml(this.t("p6ScenRenameCancel")) + "</button>" +
              '<span class="p6-rename-feedback" data-p6-rename-feedback="' + escapeHtml(item.id) + '" role="status" hidden></span>' +
            "</div>"
          : "") +
        '<div class="wg-scen-tags">' +
          '<span class="wg-scen-tag">' + escapeHtml(String(topo)) + "</span>" +
          '<span class="wg-scen-tag wg-scen-seed">' + escapeHtml(this.t("wgScenarioSeed")) + " " + escapeHtml(String(seed)) + "</span>" +
          '<span class="wg-scen-tag">' + escapeHtml(this.t("p6ValTick")) + " " + escapeHtml(fmtScenNum(tick, 0, lang)) + "</span>" +
        "</div>" +
      "</div>";
    }).join("");

    list.querySelectorAll("[data-p6-launch]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const found = this.customScenarios.find((x) => x.id === btn.dataset.p6Launch);
        if (!found) return;
        const modal = document.getElementById("worldGenModal");
        if (modal) modal.hidden = true;
        if (this.ui.audio) this.ui.audio.playSfx("click");
        await this.ui.importScenario(found.scenario, found.title);
        this.ui.updateLiveViews();
      });
    });

    list.querySelectorAll("[data-p6-inspect]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = this.customScenarios.find((x) => x.id === btn.dataset.p6Inspect);
        if (!found) return;
        const json = JSON.stringify(found.scenario, null, 2);
        const ta = document.getElementById("p6ValTextarea");
        if (ta) ta.value = json;
        this.setTab("validator");
        this.runLiveValidation(json);
      });
    });

    list.querySelectorAll("[data-p6-export]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = this.customScenarios.find((x) => x.id === btn.dataset.p6Export);
        if (!found) return;
        const blob = new Blob([JSON.stringify(found.scenario, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = (found.title || "scenario").replace(/[^a-zA-Z0-9_-]+/g, "_") + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      });
    });

    list.querySelectorAll("[data-p6-rename]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.p6Rename;
        if (this.renamingId === id) this.cancelRename();
        else this.startRename(id);
      });
    });

    list.querySelectorAll("[data-p6-rename-save]").forEach((btn) => {
      btn.addEventListener("click", () => this._submitRename(btn.dataset.p6RenameSave));
    });
    list.querySelectorAll("[data-p6-rename-cancel]").forEach((btn) => {
      btn.addEventListener("click", () => this.cancelRename());
    });
    list.querySelectorAll("[data-p6-rename-input]").forEach((inp) => {
      inp.addEventListener("input", () => { this.renameDraft = inp.value; });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          this._submitRename(inp.dataset.p6RenameInput);
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          this.cancelRename();
        }
      });
    });

    if (this.renamingId) {
      const inp = list.querySelector("[data-p6-rename-input]");
      if (inp && this._focusRename) {
        this._focusRename = false;
        inp.focus();
        inp.select();
      }
    }

    list.querySelectorAll("[data-p6-delete]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (this.renamingId === btn.dataset.p6Delete) { this.renamingId = null; this.renameDraft = null; }
        const stored = saveCustomScenarios(this.customScenarios.filter((x) => x.id !== btn.dataset.p6Delete));
        if (this._libraryWriteFailed()) return;
        this.customScenarios = stored;
        this.renderStaticText();
      });
    });
  }

  _renameInput(id) {
    if (typeof document === "undefined") return null;
    const list = document.getElementById("p6CustomScenList");
    if (!list) return null;
    return Array.from(list.querySelectorAll("[data-p6-rename-input]")).find((el) => el.dataset.p6RenameInput === id) || null;
  }

  startRename(id) {
    const found = this.customScenarios.find((x) => x.id === id);
    if (!found) return false;
    this.renamingId = id;
    this.renameDraft = String(found.title ?? found.name ?? "");
    this._focusRename = true;
    this.renderCustomList();
    return true;
  }

  cancelRename() {
    const id = this.renamingId;
    this.renamingId = null;
    this.renameDraft = null;
    this.renderCustomList();
    if (id) {
      const list = document.getElementById("p6CustomScenList");
      const btn = list && Array.from(list.querySelectorAll("[data-p6-rename]")).find((b) => b.dataset.p6Rename === id);
      btn?.focus();
    }
  }

  _submitRename(id) {
    const inp = this._renameInput(id);
    const value = inp ? inp.value : (this.renameDraft ?? "");
    return this.renameCustomScenario(id, value);
  }

  /**
   * Chunk 94: Benennt ein eigenes Szenario um (item.title/item.name + scenario.meta.name, updatedAt).
   * Leerer Name: kein Ueberschreiben, kurzer Hinweis, Eingabe bleibt fokussiert.
   */
  renameCustomScenario(id, newName) {
    const res = renameCustomScenarioEntry(this.customScenarios, id, newName);
    if (!res.ok) {
      if (res.reason === "empty") {
        const inp = this._renameInput(id);
        if (inp) {
          inp.focus();
          const list = document.getElementById("p6CustomScenList");
          const fb = list && Array.from(list.querySelectorAll("[data-p6-rename-feedback]")).find((el) => el.dataset.p6RenameFeedback === id);
          if (fb) {
            fb.textContent = this.t("p6ScenRenameEmpty");
            fb.hidden = false;
          }
        }
      }
      return false;
    }
    const stored = saveCustomScenarios(res.items);
    if (this._libraryWriteFailed()) return false;
    this.customScenarios = stored;
    this.renamingId = null;
    this.renameDraft = null;
    this.renderStaticText();
    if (this.ui.audio) this.ui.audio.playSfx("bookmarkSaved");
    this.ui.showToast(this.t("p6ScenRenamedToast") + ": " + res.name);
    return true;
  }

  async loadCurrentIntoValidator() {
    let payload;
    try { payload = await this.ui.exportScenarioCompressed(); }
    catch { showScenarioWarning(this.ui, scenarioSaveError(this.ui)); return; }
    const json = JSON.stringify(payload, null, 2);
    const ta = document.getElementById("p6ValTextarea");
    if (ta) ta.value = json;
    this.runLiveValidation(json);
  }

  runLiveValidation(rawText) {
    const text = String(rawText ?? "").trim();
    if (!text) {
      this.lastParsed = null;
      this.lastValidation = null;
      this.renderValidationOutput();
      return null;
    }
    try {
      const parsed = JSON.parse(text);
      this.lastParsed = parsed;
      this.lastValidation = validateScenarioPayload(parsed, this.ui.schema);
    } catch (err) {
      this.lastParsed = null;
      this.lastValidation = {
        valid: false,
        errors: [{ code: "json_syntax", key: "json", detail: err?.message || "JSON parse error" }],
        warnings: [],
        summary: null,
      };
    }
    this.renderValidationOutput();
    return this.lastValidation;
  }

  _formatIssue(issue) {
    const key = issue.key || "";
    switch (issue.code) {
      case "json_syntax": return this.t("p6ValErrJson");
      case "not_object": return this.t("p6ValErrNotObject");
      case "bad_schema_version": return this.t("p6ValErrSchema") + " (" + issue.actual + ")";
      case "missing_params": return this.t("p6ValErrNoParams");
      case "bad_seed": return this.t("p6ValErrSeed") + " (" + issue.actual + ")";
      case "invalid_enum": return key + ": " + this.t("p6ValErrEnum") + " (" + issue.actual + ")";
      case "non_finite_param": return key + ": " + this.t("p6ValErrFinite");
      case "param_below_min": return key + " < " + fmtScenNum(issue.min, 2, this.ui.lang);
      case "param_above_max": return key + " > " + fmtScenNum(issue.max, 2, this.ui.lang);
      case "bad_snapshot_meta":
      case "bad_tick": return this.t("p6ValErrTick");
      case "missing_meta": return this.t("p6ValWarnMeta");
      case "empty_params": return this.t("p6ValWarnEmptyParams");
      case "unknown_param": return this.t("p6ValWarnUnknown") + ": " + key;
      case "coerced_bool": return key + ": " + this.t("p6ValWarnBool");
      case "bad_history": return this.t("p6ValWarnHistory");
      default: return issue.code + (key ? " (" + key + ")" : "");
    }
  }

  renderValidationOutput() {
    const statusEl = document.getElementById("p6ValStatus");
    const sumEl = document.getElementById("p6ValSummary");
    const msgEl = document.getElementById("p6ValMessages");
    const impBtn = document.getElementById("p6ValImportBtn");
    const saveLibBtn = document.getElementById("p6ValSaveLibBtn");
    if (!statusEl || !sumEl || !msgEl) return;

    const v = this.lastValidation;
    if (!v) {
      statusEl.dataset.state = "idle";
      statusEl.textContent = this.t("p6ValIdle");
      sumEl.innerHTML = "";
      msgEl.innerHTML = "";
      if (impBtn) impBtn.disabled = true;
      if (saveLibBtn) saveLibBtn.disabled = true;
      return;
    }

    const state = !v.valid ? "invalid" : (v.warnings.length ? "warn" : "valid");
    statusEl.dataset.state = state;
    statusEl.textContent = !v.valid
      ? this.t("p6ValInvalid") + " (" + fmtScenNum(v.errors.length, 0, this.ui.lang) + ")"
      : (v.warnings.length
        ? this.t("p6ValValidWarn") + " (" + fmtScenNum(v.warnings.length, 0, this.ui.lang) + ")"
        : this.t("p6ValValid"));

    if (impBtn) impBtn.disabled = !v.valid;
    if (saveLibBtn) saveLibBtn.disabled = !v.valid;

    if (v.summary && v.summary.seed !== null) {
      const s = v.summary;
      const lang = this.ui.lang;
      const badges = [
        this.t("wgScenarioSeed") + " " + String(s.seed),
        s.topology ? String(s.topology) : null,
        s.provinceCount !== null ? fmtScenNum(s.provinceCount, 0, lang) + " " + this.t("p6ColProvs") : null,
        s.nationCount !== null ? fmtScenNum(s.nationCount, 0, lang) + " " + this.t("p6ValNations") : null,
        this.t("p6ValTick") + " " + fmtScenNum(s.savedTick, 0, lang),
        fmtScenNum(s.paramCount, 0, lang) + " " + this.t("p6ValParams"),
      ].filter(Boolean);
      sumEl.innerHTML = badges.map((b) => '<span class="wg-scen-tag">' + escapeHtml(b) + "</span>").join("");
    } else {
      sumEl.innerHTML = "";
    }

    const items = [
      ...v.errors.map((e) => '<li class="p6-val-err">' + escapeHtml(this._formatIssue(e)) + "</li>"),
      ...v.warnings.map((w) => '<li class="p6-val-warn">' + escapeHtml(this._formatIssue(w)) + "</li>"),
    ];
    msgEl.innerHTML = items.join("");
  }

  async importValidated() {
    if (!this.lastValidation?.valid || !this.lastParsed) return;
    const modal = document.getElementById("worldGenModal");
    if (modal) modal.hidden = true;
    if (this.ui.audio) this.ui.audio.playSfx("click");
    const name = this.lastValidation.summary?.name || ("Seed " + this.lastValidation.summary?.seed);
    await this.ui.importScenario(this.lastParsed, name);
    this.ui.updateLiveViews();
  }

  async saveValidatedToLibrary() {
    if (!this.lastValidation?.valid || !this.lastParsed) return;
    const title = this.lastValidation.summary?.name || ("Seed " + this.lastValidation.summary?.seed);
    let scenario = this.lastParsed, compacted;
    try {
      if (scenario.phase25) scenario = { ...scenario, phase25: await compressTradeState(scenario.phase25) };
      if (scenario.phase26 !== undefined) scenario = { ...scenario, phase26: await compressP26State(scenario.phase26) };
      if (scenario.phase27 !== undefined) scenario = { ...scenario, phase27: await compressP27State(scenario.phase27) };
      if (scenario.phase28 !== undefined) scenario = { ...scenario, phase28: await compressP28State(scenario.phase28) };
      if (scenario.phase30 !== undefined) scenario = { ...scenario, phase30: await compressP30State(scenario.phase30) };
      if (scenario.timeseries_history !== undefined) scenario = { ...scenario, timeseries_history: await compressTimeseriesHistory(scenario.timeseries_history, { upgrade: true }) };
      if (scenario.phase23 !== undefined) scenario = { ...scenario, phase23: await compressEpochLedger(scenario.phase23) };
      compacted = await this._prepareLibraryCompression();
    } catch {
      showScenarioWarning(this.ui, scenarioSaveError(this.ui));
      return false;
    }
    if (!this._addToLibrary(title, scenario, compacted)) return false;
    this.setTab("custom");
    if (this.ui.audio) this.ui.audio.playSfx("bookmarkSaved");
    this.ui.showToast(this.t("p6ScenSavedToast") + ": " + title);
  }
}
