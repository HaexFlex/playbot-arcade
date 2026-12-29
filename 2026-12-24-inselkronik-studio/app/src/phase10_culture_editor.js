import { compressP26State } from "./phase26_adapter.js";
import { compressP27State } from "./phase27_adapter.js";
import { compressP28State } from "./phase28_adapter.js";
import { compressP30State } from "./phase30_adapter.js";
// phase10_culture_editor.js — Chunk 109 (Phase 10, v10.0): Kulturpolitik, Oekologie, Szenario-Editor, Kamera-Kino & Epochen-Report (0 Eszett)

import { compressTradeState, compressEpochLedger, compressTimeseriesHistory, showScenarioWarning, scenarioSaveError } from "./phase25_adapter.js";

const BOOKMARKS_STORAGE_KEY = "iks3-camera-bookmarks-v10";

const POLICY_SLOTS = [
  { slot: 0, labelKey: "p10SlotEducation", modeKeys: ["p10Edu0", "p10Edu1", "p10Edu2", "p10Edu3"] },
  { slot: 1, labelKey: "p10SlotPatronage", modeKeys: ["p10Pat0", "p10Pat1", "p10Pat2", "p10Pat3"] },
  { slot: 2, labelKey: "p10SlotPress", modeKeys: ["p10Prs0", "p10Prs1", "p10Prs2", "p10Prs3"] },
  { slot: 3, labelKey: "p10SlotIntegration", modeKeys: ["p10Int0", "p10Int1", "p10Int2", "p10Int3"] },
];

const EVENT_CODES = [
  { code: 1, labelKey: "p10EvtGoldenAge", targetKind: "nation", audioEvent: "golden_age" },
  { code: 2, labelKey: "p10EvtClimateShock", targetKind: "provinceOrGlobal", audioEvent: "climate_event" },
  { code: 3, labelKey: "p10EvtRenaissance", targetKind: "nation", audioEvent: "cultural_renaissance" },
  { code: 4, labelKey: "p10EvtReforestation", targetKind: "provinceOrGlobal", audioEvent: "climate_event" },
];

const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(Number(v)) ? Number(v) : 0));

export class Phase10CultureEditor {
  constructor(ui) {
    this.ui = ui;
    this.selectedNationId = 0;
    this.selectedEditProvId = null;
    this.selectedEditNationId = 0;
    this.selectedEventCode = 1;
    this.selectedEventTarget = 0;
    this.lastStatus = null;
    this.lastEditorStatus = null;
    this.lastCameraStatus = null;
    this.lastReportStatus = null;
    this.lastScenarioExport = null;
    this.lastReportJson = null;
    this.lastReportCsv = null;
    this.lastReportHtml = null;
    this.bookmarks = this._loadBookmarks();
  }

  _t(key, vars) {
    let s = this.ui.t(key);
    if (vars && typeof vars === "object") {
      for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v));
    }
    return s;
  }
  _esc(s) { return this.ui._esc(s); }
  _pct(v) { return Math.round(clamp01(v) * 100) + "%"; }

  /**
   * Chunk 110 (UI-v6): Zahl im Studio-Format — de-CH mit Dezimalkomma und Apostroph-Tausender,
   * EN mit Dezimalpunkt. signed setzt bei positiven Werten ein «+» davor.
   */
  _fmtNum(v, decimals = 2, signed = false, lang = this.ui.lang || "de-CH") {
    const n = Number(v);
    const safe = Number.isFinite(n) ? n : 0;
    const f = 10 ** decimals;
    const r = Math.round(safe * f) / f;
    const en = lang === "en";
    const [intRaw, frac] = Math.abs(r).toFixed(decimals).split(".");
    const intPart = intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, en ? "," : "'");
    const sign = r < 0 ? "\u2212" : (signed ? "+" : "");
    return sign + intPart + (decimals > 0 ? (en ? "." : ",") + frac : "");
  }

  /** Klimaanomalie mit Vorzeichen und Einheit, z. B. de-CH «+0,42 °C» bzw. EN «+0.42 °C». */
  _fmtAnomaly(v, lang) {
    return this._fmtNum(v, 2, true, lang) + " °C";
  }

  _loadBookmarks() {
    try {
      const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter((b) => b && typeof b === "object") : [];
    } catch (_) { return []; }
  }

  _saveBookmarks() {
    try { localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(this.bookmarks)); } catch (_) {}
  }

  /** Fuegt den Inspektor-Tab "Kultur & Editor" (#pane-culture) dynamisch ein (kompatibel mit bestehenden 5 Basis-Tabs). */
  mountTab() {
    const tabs = document.querySelector(".inspector-tabs");
    const body = document.querySelector(".inspector-body");
    if (tabs && !document.querySelector('[data-itab="culture"]')) {
      const btn = document.createElement("button");
      btn.className = "itab";
      btn.dataset.itab = "culture";
      btn.dataset.tab = "culture";
      btn.dataset.i18n = "tabCulture";
      btn.textContent = this._t("tabCulture");
      tabs.appendChild(btn);
      btn.addEventListener("click", () => this.ui.selectInspectorTab("culture"));
    }
    if (body && !document.getElementById("pane-culture")) {
      const pane = document.createElement("div");
      pane.id = "pane-culture";
      pane.className = "itab-pane";
      body.appendChild(pane);
    }
    // Chunk 110: Ein gespeichertes Workstation-Preset «Kultur & Editor» wird vor dem Einhaengen dieses Tabs angewandt —
    // danach den Kultur-Tab aktivieren, damit das Cockpit nach dem Neuladen sichtbar bleibt.
    if (this.ui.activeInspectorTab === "culture") this.ui.selectInspectorTab("culture");
    if (this.bookmarks.length && this.ui.viewport && typeof this.ui.viewport.setCameraBookmarks === "function") {
      this.ui.viewport.setCameraBookmarks(this.bookmarks);
    }
  }

  _nationName(nid) {
    if (this.ui && typeof this.ui.nationName === "function") return this.ui.nationName(nid);
    if (this.ui.viewport && typeof this.ui.viewport.nationName === "function") return this.ui.viewport.nationName(nid);
    const snap = this.ui.sim?.snapshot;
    const n = snap?.nations?.[nid];
    if (n && n.name) return n.name;
    return this._t("p10NationFallback", { id: nid });
  }

  _policyCodeMessage(code) {
    if (code === 0) return this._t("p10PolicyOk");
    if (code === -3) return this._t("p10PolicyErrTreasury");
    if (code === -4) return this._t("p10PolicyErrCooldown");
    if (code === -5) return this._t("p10PolicyErrUnchanged");
    return this._t("p10PolicyErrGeneric", { code });
  }

  /** Kulturpolitik setzen & UI/Grafik/Audio synchronisieren. */
  applyCulturePolicy(nationId, slot, mode) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.setCulturePolicy !== "function") return { ok: false, code: -1 };
    const res = sim.setCulturePolicy(nationId, slot, mode);
    this.lastStatus = { ok: res.ok, code: res.code, text: this._policyCodeMessage(res.code) };
    if (res.ok) {
      this.ui.viewport?.syncPhase10State?.(sim);
      this.ui.syncPhase10Audio?.();
      this.ui.updateLiveViews?.();
    } else {
      this.render();
    }
    return res;
  }

  /** Provinz-Besitzwechsel im Szenario-Editor ausfuehren. */
  applyProvinceOwner(provId, nationId) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.editProvinceOwner !== "function") return { ok: false, code: -1 };
    const res = sim.editProvinceOwner(provId, nationId);
    this.lastEditorStatus = {
      ok: res.ok,
      code: res.code,
      text: res.ok
        ? this._t("p10OwnerOk", { prov: provId, nation: this._nationName(nationId) })
        : (res.code === -5 ? this._t("p10OwnerUnchanged") : this._t("p10EditorErr", { code: res.code })),
    };
    if (res.ok) {
      if (this.ui.viewport && sim.snapshot) {
        this.ui.viewport.loadSnapshot(sim.snapshot);
        this.ui.viewport.syncPhase10State?.(sim);
      }
      this.ui.updateLiveViews?.();
    } else {
      this.render();
    }
    return res;
  }

  /** Szenario-Ereignis (1..4) ausloesen & Klangsignal melden. */
  triggerEvent(eventCode, targetId) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.triggerScenarioEvent !== "function") return { ok: false, code: -1 };
    const evDef = EVENT_CODES.find((e) => e.code === Number(eventCode));
    const res = sim.triggerScenarioEvent(Number(eventCode), Number(targetId));
    this.lastEditorStatus = {
      ok: res.ok,
      code: res.code,
      text: res.ok
        ? this._t("p10EventOk", { event: evDef ? this._t(evDef.labelKey) : String(eventCode) })
        : this._t("p10EditorErr", { code: res.code }),
    };
    if (res.ok) {
      this.ui.viewport?.syncPhase10State?.(sim);
      if (evDef?.audioEvent) this.ui.onPhase10Event?.(evDef.audioEvent, 0.9);
      this.ui.syncPhase10Audio?.();
      this.ui.updateLiveViews?.();
    } else {
      this.render();
    }
    return res;
  }

  /** Aktuelle Kamera-Pose als Bookmark speichern. */
  saveCurrentBookmark(customName) {
    const vp = this.ui.viewport;
    if (!vp || typeof vp.getCameraPose !== "function") return null;
    const pose = vp.getCameraPose();
    const id = "bm-" + Date.now() + "-" + (this.bookmarks.length + 1);
    const name = (customName && String(customName).trim()) || this._t("p10BookmarkDefault", { n: this.bookmarks.length + 1 });
    const bm = { id, name, ...pose };
    this.bookmarks = [...this.bookmarks, bm];
    this._saveBookmarks();
    vp.setCameraBookmarks(this.bookmarks);
    this.lastCameraStatus = { ok: true, text: this._t("p10BookmarkSaved", { name }) };
    this.render();
    return bm;
  }

  deleteBookmark(id) {
    this.bookmarks = this.bookmarks.filter((b) => String(b.id) !== String(id));
    this._saveBookmarks();
    this.ui.viewport?.setCameraBookmarks?.(this.bookmarks);
    this.render();
  }

  flyToBookmark(idOrIndex, durationMs = 900) {
    const vp = this.ui.viewport;
    if (!vp || typeof vp.flyToBookmark !== "function") return null;
    const res = vp.flyToBookmark(idOrIndex, durationMs);
    this.lastCameraStatus = { ok: true, text: this._t("p10BookmarkFlying") };
    this.render();
    return res;
  }

  toggleCameraTour(forceState) {
    const vp = this.ui.viewport;
    if (!vp || typeof vp.playCameraTour !== "function") return { active: false };
    const cur = vp.getCameraTour ? vp.getCameraTour() : { active: false };
    const next = typeof forceState === "boolean" ? forceState : !cur.active;
    if (next && !this.bookmarks.length) {
      this.saveCurrentBookmark(this._t("p10BookmarkDefault", { n: 1 }));
    }
    vp.setCameraBookmarks(this.bookmarks);
    const tour = vp.playCameraTour(next, { segmentMs: 2400, holdMs: 800, loop: true });
    this.lastCameraStatus = { ok: true, text: next ? this._t("p10TourRunning") : this._t("p10TourStopped") };
    this.render();
    return tour;
  }

  /** Szenario-JSON (Studio-kompatibel + Phase-10-Zustand) erzeugen und optional herunterladen. */
  exportScenarioJson(download = true) {
    const base = this.ui.exportScenario ? this.ui.exportScenario() : { schema_version: "3.0.0", params: {} };
    const p10 = this.ui.sim?.getPhase10 ? this.ui.sim.getPhase10() : null;
    const payload = {
      ...base,
      meta: {
        ...(base.meta || {}),
        description: "Inselkronik Studio v10.0 Scenario",
        studio_version: "10.0",
      },
      phase10_state: p10 ? {
        climate_anomaly: p10.climate_anomaly,
        nations: p10.nations,
        camera_bookmarks: this.bookmarks,
      } : undefined,
    };
    const json = JSON.stringify(payload, null, 2);
    this.lastScenarioExport = json;
    if (download) this._downloadText(json, "inselkronik-scenario-v10.0.json", "application/json;charset=utf-8");
    this.lastEditorStatus = { ok: true, text: this._t("p10ScenarioExported") };
    this.render();
    return { payload, json };
  }

  async exportCompressedScenarioJson() {
    let result;
    try {
      result = this.exportScenarioJson(false);
      const history = compressTimeseriesHistory(result.payload.timeseries_history);
      history.catch(() => {});
      const ledger = compressEpochLedger(result.payload.phase23);
      ledger.catch(() => {});
      if (result.payload.phase25) result.payload.phase25 = await compressTradeState(result.payload.phase25);
      if (result.payload.phase26 !== undefined) result.payload.phase26 = await compressP26State(result.payload.phase26);
      if (result.payload.phase27 !== undefined) result.payload.phase27 = await compressP27State(result.payload.phase27);
      if (result.payload.phase28 !== undefined) result.payload.phase28 = await compressP28State(result.payload.phase28);
      if (result.payload.phase30 !== undefined) result.payload.phase30 = await compressP30State(result.payload.phase30);
      if (result.payload.timeseries_history !== undefined) result.payload.timeseries_history = await history;
      if (result.payload.phase23 !== undefined) result.payload.phase23 = await ledger;
    } catch {
      showScenarioWarning(this.ui, scenarioSaveError(this.ui));
      return null;
    }
    const json = JSON.stringify(result.payload, null, 2);
    this.lastScenarioExport = json;
    this._downloadText(json, "inselkronik-scenario-v10.0.json", "application/json;charset=utf-8");
    return { payload: result.payload, json };
  }

  /** Strukturierter Epochen-Zusammenfassungs-Report für JSON, CSV & eigenständiges HTML (0 CDN, inkl. Phase-12-Demografie). */
  buildEpochReport() {
    const sim = this.ui.sim;
    const snap = sim?.snapshot;
    const p10 = sim?.getPhase10 ? sim.getPhase10() : { climate_anomaly: 0, nations: [], provinces: [] };
    const p12 = sim?.getPhase12 ? sim.getPhase12() : { has_phase12: false, global: {}, nations: [], provinces: [], migration_flows: [] };
    const p13 = sim?.getPhase13 ? sim.getPhase13() : { has_phase13: false, global: {}, nations: [], provinces: [], grid_lines: [], megaprojects: [] };
    const g13 = p13.global || {};
    const p14 = sim?.getPhase14 ? sim.getPhase14() : { has_phase14: false, global: {}, nations: [], provinces: [], hazards: [], relief_ops: [] };
    const p15 = sim?.getPhase15 ? sim.getPhase15() : { has_phase15: false, summary: {}, nations: [], provinces: [], active_ops: [], recent_events: [] };
    const p16 = sim?.getPhase16 ? sim.getPhase16() : { has_phase16: false, summary: {}, nations: [], provinces: [], active_outbreaks: [], active_campaigns: [], health_events: [] };
    const s16 = p16.summary || {};
    const p17 = sim?.getPhase17 ? sim.getPhase17() : { has_phase17: false, summary: {}, nations: [], provinces: [], active_ops: [], active_scandals: [], justice_events: [] };
    const p18 = (sim && typeof sim.getPhase18 === "function") ? sim.getPhase18() : { has_phase18: false, summary: {}, nations: [], provinces: [], active_missions: [], active_breakthroughs: [], science_events: [] };
    const s17 = p17.summary || {};
    const s15 = p15.summary || {};
    const f4 = (v) => Number((Number(v) || 0).toFixed(4));
    const p15Nations = (p15.nations || []).map((n) => ({
      nation_id: n.nation_id,
      name: this._nationName(n.nation_id),
      press_freedom: f4(n.press_freedom),
      avg_public_trust: f4(n.avg_public_trust),
      avg_info_security: f4(n.avg_info_security),
      avg_media_reach: f4(n.avg_media_reach),
      avg_disinfo: f4(n.avg_disinfo),
      intel_budget_spent: Number((Number(n.intel_budget_spent) || 0).toFixed(2)),
      active_ops_count: Number(n.active_ops_count) || 0,
      detected_ops_count: Number(n.detected_ops_count) || 0,
      cyber_incidents_count: Number(n.cyber_incidents_count) || 0,
      policies: Array.isArray(n.policies) ? n.policies.slice(0, 4) : [1, 1, 1, 1],
    }));
    const p16Nations = (p16.nations || []).map((n) => ({
      nation_id: n.nation_id,
      name: this._nationName(n.nation_id),
      avg_health_index: f4(n.avg_health_index),
      avg_epidemic_risk: f4(n.avg_epidemic_risk),
      care_coverage: f4(n.care_coverage),
      vaccination_rate: f4(n.vaccination_rate),
      health_spending: Number((Number(n.health_spending) || 0).toFixed(2)),
      biotech_progress: f4(n.biotech_progress),
      outbreak_count: Number(n.outbreak_count) || 0,
      policies: Array.isArray(n.policies) ? n.policies.slice(0, 4) : [1, 1, 1, 1],
    }));
    const g14 = p14.global || {};
    const p14Nations = (p14.nations || []).map((n) => ({
      nation_id: n.nation_id,
      name: this._nationName(n.nation_id),
      active_disasters: Number(n.active_disasters) || 0,
      mean_hazard_risk: Number((Number(n.mean_hazard_risk) || 0).toFixed(4)),
      mean_damage: Number((Number(n.mean_damage) || 0).toFixed(4)),
      resilience_index: Number((Number(n.resilience_index) || 0).toFixed(4)),
      relief_fund_spend: Number((Number(n.relief_fund_spend) || 0).toFixed(2)),
      policies: Array.isArray(n.policies) ? n.policies.slice(0, 4) : [1, 1, 1, 1],
      infra: { ...(n.infra || {}) },
    }));
    const p13Nations = (p13.nations || []).map((n) => ({
      nation_id: n.nation_id,
      name: this._nationName(n.nation_id),
      energy_supply_mw: Number((Number(n.energy_supply_mw) || 0).toFixed(1)),
      energy_demand_mw: Number((Number(n.energy_demand_mw) || 0).toFixed(1)),
      grid_balance_mw: Number((Number(n.grid_balance_mw) || 0).toFixed(1)),
      clean_share: Number((Number(n.clean_share) || 0).toFixed(4)),
      emissions_mt: Number((Number(n.emissions_mt) || 0).toFixed(2)),
      blackout_risk: Number((Number(n.blackout_risk) || 0).toFixed(4)),
      policies: Array.isArray(n.policies) ? n.policies.slice(0, 4) : [1, 1, 1, 1],
      completed_megaprojects: Number(n.completed_megaprojects) || 0,
      active_megaproject: n.active_megaproject || null,
    }));
    const provs = p10.provinces || [];
    const avg = (arr, fn) => arr.length ? arr.reduce((s, x) => s + fn(x), 0) / arr.length : 0;
    const avgForest = avg(provs, (p) => Number(p.forest_cover) || 0);
    const avgSoil = avg(provs, (p) => Number(p.soil_fertility) || 0);
    const avgPoll = avg(provs, (p) => Number(p.pollution_index) || 0);
    const avgLit = avg(p10.nations || [], (n) => Number(n.literacy_rate) || 0);
    const avgCult = avg(p10.nations || [], (n) => Number(n.cultural_influence) || 0);
    const avgInnov = avg(p10.nations || [], (n) => Number(n.innovation_index) || 0);
    const worldPop = Number(sim?.metrics?.world_pop ?? snap?.worldPop ?? 0) || 0;
    const g12 = p12.global || {};
    const classKeys = ["peasants", "artisans", "workers", "merchants", "elites"];
    const normClasses = (cls) => {
      const out = {};
      for (const k of classKeys) {
        const c = cls?.[k] || {};
        out[k] = {
          share: Number((Number(c.share) || 0).toFixed(4)),
          satisfaction: Number((Number(c.satisfaction) || 0).toFixed(4)),
          income: Number((Number(c.income) || 0).toFixed(3)),
          clout: Number((Number(c.clout) || 0).toFixed(4)),
        };
      }
      return out;
    };
    const p12Nations = (p12.nations || []).map((n) => ({
      nation_id: n.nation_id,
      name: this._nationName(n.nation_id),
      urban_share: Number((Number(n.urban_share) || 0).toFixed(4)),
      avg_life_expectancy: Number((Number(n.avg_life_expectancy) || 0).toFixed(2)),
      net_migration: Number((Number(n.net_migration) || 0).toFixed(2)),
      diaspora_share: Number((Number(n.diaspora_share) || 0).toFixed(4)),
      social_tension: Number((Number(n.social_tension) || 0).toFixed(4)),
      active_strikes: Number(n.active_strikes) || 0,
      metropolis_count: Number(n.metropolis_count) || 0,
      social_policies: Array.isArray(n.social_policies) ? n.social_policies.slice(0, 4).map((v) => Number(v) || 0) : [1, 1, 1, 1],
      classes: normClasses(n.classes),
    }));
    const topFlows = (p12.migration_flows || [])
      .slice()
      .sort((a, b) => (Number(b.volume) || 0) - (Number(a.volume) || 0) || (Number(a.from_prov) || 0) - (Number(b.from_prov) || 0))
      .slice(0, 8)
      .map((f) => ({
        from_prov: Number(f.from_prov) || 0,
        to_prov: Number(f.to_prov) || 0,
        volume: Number((Number(f.volume) || 0).toFixed(2)),
        kind: String(f.kind || "economic"),
        cross_border: Boolean(f.cross_border),
      }));
    return {
      studio_version: "31.0",
      generated_at: new Date().toISOString(),
      lang: this.ui.lang || "de-CH",
      seed: sim?.currentSeed ? sim.currentSeed() : 0,
      tick: snap?.tick ?? 0,
      year: snap?.year ?? 0,
      epoch: this.ui.viewport?.getEpoch ? this.ui.viewport.getEpoch() : "antiquity",
      world_pop: worldPop,
      world_gdp: snap?.worldGdp ?? 0,
      climate_anomaly: Number(p10.climate_anomaly || 0),
      averages: {
        forest_cover: Number(avgForest.toFixed(4)),
        soil_fertility: Number(avgSoil.toFixed(4)),
        pollution_index: Number(avgPoll.toFixed(4)),
        literacy_rate: Number(avgLit.toFixed(4)),
        cultural_influence: Number(avgCult.toFixed(4)),
        innovation_index: Number(avgInnov.toFixed(4)),
      },
      nations: (p10.nations || []).map((n) => ({
        nation_id: n.nation_id,
        name: this._nationName(n.nation_id),
        literacy_rate: Number((n.literacy_rate || 0).toFixed(4)),
        cultural_influence: Number((n.cultural_influence || 0).toFixed(4)),
        innovation_index: Number((n.innovation_index || 0).toFixed(4)),
        golden_age_ticks: n.golden_age_ticks || 0,
        culture_policies: n.culture_policies || [0, 0, 0, 0],
      })),
      phase12_demographics: {
        has_phase12: Boolean(p12.has_phase12 || p12Nations.length > 0),
        global: {
          world_pop: worldPop,
          avg_urbanization: Number((Number(g12.avg_urbanization) || 0).toFixed(4)),
          avg_life_expectancy: Number((Number(g12.avg_life_expectancy) || 0).toFixed(2)),
          avg_social_tension: Number((Number(g12.avg_social_tension) || 0).toFixed(4)),
          active_strikes: Number(g12.active_strikes) || 0,
          total_metropolises: Number(g12.total_metropolises) || 0,
          total_migration_volume: Number((Number(g12.total_migration_volume) || 0).toFixed(2)),
        },
        nations: p12Nations,
        top_migration_flows: topFlows,
      },
      phase13_energy: {
        has_phase13: Boolean(p13.has_phase13 || p13Nations.length > 0),
        global: {
          total_supply_mw: Number((Number(g13.total_supply_mw) || 0).toFixed(1)),
          total_demand_mw: Number((Number(g13.total_demand_mw) || 0).toFixed(1)),
          grid_balance_mw: Number((Number(g13.grid_balance_mw) || 0).toFixed(1)),
          clean_share: Number((Number(g13.clean_share) || 0).toFixed(4)),
          total_emissions_mt: Number((Number(g13.total_emissions_mt) || 0).toFixed(2)),
          blackout_provinces: Number(g13.blackout_provinces) || 0,
          active_megaprojects: Number(g13.active_megaprojects) || 0,
          completed_megaprojects: Number(g13.completed_megaprojects) || 0,
        },
        nations: p13Nations,
        megaprojects: (p13.megaprojects || []).slice(0, 32),
      },
      phase14_crisis: {
        has_phase14: Boolean(p14.has_phase14 || p14Nations.length > 0),
        global: {
          active_disasters: Number(g14.active_disasters) || 0,
          total_disasters_seen: Number(g14.total_disasters_seen) || 0,
          mean_hazard_risk: Number((Number(g14.mean_hazard_risk) || 0).toFixed(4)),
          mean_damage: Number((Number(g14.mean_damage) || 0).toFixed(4)),
          mean_resilience: Number((Number(g14.mean_resilience) || 0).toFixed(4)),
          active_relief_ops: Number(g14.active_relief_ops) || 0,
          climate_hazard_multiplier: Number((Number(g14.climate_hazard_multiplier) || 1).toFixed(4)),
        },
        nations: p14Nations,
        hazards: (p14.hazards || []).slice(0, 24),
        relief_ops: (p14.relief_ops || []).slice(0, 16),
      },
      phase15_intel: {
        has_phase15: Boolean(p15.has_phase15 || p15Nations.length > 0),
        summary: {
          avg_public_trust: f4(s15.avg_public_trust),
          avg_info_security: f4(s15.avg_info_security),
          avg_media_reach: f4(s15.avg_media_reach),
          avg_disinfo: f4(s15.avg_disinfo),
          press_freedom_avg: f4(s15.press_freedom_avg),
          active_ops: Number(s15.active_ops) || 0,
          cyber_incidents_total: Number(s15.cyber_incidents_total) || 0,
          detected_ops_total: Number(s15.detected_ops_total) || 0,
          infra_total: Number(s15.infra_total) || 0,
        },
        nations: p15Nations,
        active_ops: (p15.active_ops || []).slice(0, 24),
        recent_events: (p15.recent_events || []).slice(0, 12),
      },
      phase16_health: {
        has_phase16: Boolean(p16.has_phase16 || p16Nations.length > 0),
        summary: {
          avg_health_index: f4(s16.avg_health_index),
          avg_epidemic_risk: f4(s16.avg_epidemic_risk),
          avg_care_capacity: f4(s16.avg_care_capacity),
          avg_sanitation: f4(s16.avg_sanitation),
          avg_life_expectancy: Number((Number(s16.avg_life_expectancy) || 0).toFixed(2)),
          active_outbreaks_count: Number(s16.active_outbreaks_count) || 0,
          active_campaigns_count: Number(s16.active_campaigns_count) || 0,
          total_infra_count: Number(s16.total_infra_count) || 0,
          global_vaccination_rate: f4(s16.global_vaccination_rate),
        },
        nations: p16Nations,
        active_outbreaks: (p16.active_outbreaks || []).slice(0, 24),
        active_campaigns: (p16.active_campaigns || []).slice(0, 12),
        health_events: (p16.health_events || []).slice(0, 16),
      },
      phase17_justice: {
        has_phase17: Boolean(p17.has_phase17 || (p17.nations && p17.nations.length > 0)),
        summary: {
          avg_rule_of_law: f4(s17.avg_rule_of_law),
          avg_crime_rate: f4(s17.avg_crime_rate),
          avg_corruption_index: f4(s17.avg_corruption_index),
          avg_judicial_capacity: f4(s17.avg_judicial_capacity),
          avg_civic_order: f4(s17.avg_civic_order),
          fiscal_leakage_pct: Number((Number(s17.fiscal_leakage_pct) || 0).toFixed(2)),
          active_ops_count: Number(s17.active_ops_count) || 0,
          active_scandals_count: Number(s17.active_scandals_count) || 0,
        },
        nations: (p17.nations || []).map((n) => ({
          nation_id: n.nation_id,
          name: this._nationName(n.nation_id),
          avg_rule_of_law: f4(n.avg_rule_of_law),
          avg_crime_rate: f4(n.avg_crime_rate),
          avg_corruption_index: f4(n.avg_corruption_index),
          avg_judicial_capacity: f4(n.avg_judicial_capacity),
          avg_civic_order: f4(n.avg_civic_order),
          fiscal_leakage_pct: Number((Number(n.fiscal_leakage_pct) || 0).toFixed(2)),
          policies: Array.isArray(n.policies) ? n.policies.slice(0, 4) : [1, 1, 1, 1],
        })),
        active_ops: (p17.active_ops || []).slice(0, 6),
        active_scandals: (p17.active_scandals || []).slice(0, 4),
        justice_events: (p17.justice_events || []).slice(0, 16),
      },
      phase18_science: {
        has_phase18: Boolean(p18.has_phase18 || (p18.nations && p18.nations.length > 0)),
        summary: {
          avg_literacy_rate: ((v) => Math.round((Number(v) || 0) * 1000) / 1000)(p18.summary?.avg_literacy_rate),
          avg_human_capital: ((v) => Math.round((Number(v) || 0) * 1000) / 1000)(p18.summary?.avg_human_capital),
          avg_research_output: ((v) => Math.round((Number(v) || 0) * 1000) / 1000)(p18.summary?.avg_research_output),
          avg_orbital_coverage: ((v) => Math.round((Number(v) || 0) * 1000) / 1000)(p18.summary?.avg_orbital_coverage),
          avg_brain_drain: ((v) => Math.round((Number(v) || 0) * 1000) / 1000)(p18.summary?.avg_brain_drain),
          orbital_satellites_total: Number(p18.summary?.orbital_satellites_total) || 0,
          tech_multiplier: ((v) => Math.round((Number(v) || 0) * 1000) / 1000)(p18.summary?.tech_multiplier ?? 1),
          active_missions_count: Number(p18.summary?.active_missions_count) || 0,
          active_breakthroughs_count: Number(p18.summary?.active_breakthroughs_count) || 0,
          total_infra_count: Number(p18.summary?.total_infra_count) || 0,
        },
        nations: (p18.nations || []).map((n) => ({
          nation_id: n.nation_id,
          avg_literacy_rate: ((v) => Math.round((Number(v) || 0) * 1000) / 1000)(n.avg_literacy_rate),
          avg_human_capital: ((v) => Math.round((Number(v) || 0) * 1000) / 1000)(n.avg_human_capital),
          avg_research_output: ((v) => Math.round((Number(v) || 0) * 1000) / 1000)(n.avg_research_output),
          avg_orbital_coverage: ((v) => Math.round((Number(v) || 0) * 1000) / 1000)(n.avg_orbital_coverage),
          avg_brain_drain: ((v) => Math.round((Number(v) || 0) * 1000) / 1000)(n.avg_brain_drain),
          orbital_satellites: Number(n.orbital_satellites) || 0,
          deep_space_probes: Number(n.deep_space_probes) || 0,
          tech_multiplier: ((v) => Math.round((Number(v) || 0) * 1000) / 1000)(n.tech_multiplier ?? 1),
          policies: Array.isArray(n.policies) ? n.policies.slice(0, 4) : [1, 1, 1, 1],
        })),
        active_missions: (p18.active_missions || []).slice(0, 6),
        active_breakthroughs: (p18.active_breakthroughs || []).slice(0, 4),
        science_events: (p18.science_events || []).slice(0, 16),
      },
      camera_bookmarks_count: this.bookmarks.length,
    };
  }

  exportEpochReport(format = "json", download = true) {
    const rep = this.buildEpochReport();
    const demo = rep.phase12_demographics || { global: {}, nations: [], top_migration_flows: [] };
    const demoByNation = new Map((demo.nations || []).map((n) => [n.nation_id, n]));
    const energy = rep.phase13_energy || { global: {}, nations: [], megaprojects: [] };
    const energyByNation = new Map((energy.nations || []).map((n) => [n.nation_id, n]));
    const crisis = rep.phase14_crisis || { global: {}, nations: [], hazards: [], relief_ops: [] };
    const crisisByNation = new Map((crisis.nations || []).map((n) => [n.nation_id, n]));
    const info = rep.phase15_intel || { summary: {}, nations: [], active_ops: [], recent_events: [] };
    const infoByNation = new Map((info.nations || []).map((n) => [n.nation_id, n]));
    const health = rep.phase16_health || { summary: {}, nations: [], active_outbreaks: [], active_campaigns: [] };
    const justice = rep.phase17_justice || { summary: {}, nations: [], active_ops: [], active_scandals: [] };
    const science = rep.phase18_science || { summary: {}, nations: [], active_missions: [], active_breakthroughs: [] };
    const healthByNation = new Map((health.nations || []).map((n) => [n.nation_id, n]));
    let content = "";
    let filename = "inselkronik-epoch-report-v31.0.json";
    let mime = "application/json;charset=utf-8";
    if (format === "csv") {
      const header = [
        "nation_id", "name", "literacy_rate", "cultural_influence", "innovation_index", "golden_age_ticks", "policies",
        "urban_share", "avg_life_expectancy", "net_migration", "social_tension", "active_strikes", "metropolis_count",
        "social_policies", "peasants_share", "artisans_share", "workers_share", "merchants_share", "elites_share",
        "energy_supply_mw", "energy_demand_mw", "grid_balance_mw", "clean_share", "emissions_mt", "blackout_risk", "completed_megaprojects", "energy_policies",
        "crisis_active_disasters", "hazard_risk", "disaster_damage", "resilience_index", "relief_fund_spend", "crisis_policies",
        "public_trust", "info_security", "media_reach", "disinfo_pressure", "press_freedom", "intel_budget_spent", "info_policies",
        "health_index", "epidemic_risk", "care_coverage", "vaccination_rate", "biotech_progress", "health_policies",
      ].join(",");
      const rows = rep.nations.map((n) => {
        const d = demoByNation.get(n.nation_id);
        const e13 = energyByNation.get(n.nation_id);
        const cls = d?.classes || {};
        return [
          n.nation_id,
          '"' + String(n.name).replace(/"/g, '""') + '"',
          n.literacy_rate,
          n.cultural_influence,
          n.innovation_index,
          n.golden_age_ticks,
          '"' + n.culture_policies.join(";") + '"',
          d ? d.urban_share : 0,
          d ? d.avg_life_expectancy : 0,
          d ? d.net_migration : 0,
          d ? d.social_tension : 0,
          d ? d.active_strikes : 0,
          d ? d.metropolis_count : 0,
          '"' + (d?.social_policies || [1, 1, 1, 1]).join(";") + '"',
          cls.peasants?.share ?? 0,
          cls.artisans?.share ?? 0,
          cls.workers?.share ?? 0,
          cls.merchants?.share ?? 0,
          cls.elites?.share ?? 0,
          e13 ? e13.energy_supply_mw : 0,
          e13 ? e13.energy_demand_mw : 0,
          e13 ? e13.grid_balance_mw : 0,
          e13 ? e13.clean_share : 0,
          e13 ? e13.emissions_mt : 0,
          e13 ? e13.blackout_risk : 0,
          e13 ? e13.completed_megaprojects : 0,
          '"' + (e13?.policies || [1, 1, 1, 1]).join(";") + '"',
          (() => { const c14 = crisisByNation.get(n.nation_id); return c14 ? c14.active_disasters : 0; })(),
          (() => { const c14 = crisisByNation.get(n.nation_id); return c14 ? c14.mean_hazard_risk : 0; })(),
          (() => { const c14 = crisisByNation.get(n.nation_id); return c14 ? c14.mean_damage : 0; })(),
          (() => { const c14 = crisisByNation.get(n.nation_id); return c14 ? c14.resilience_index : 0; })(),
          (() => { const c14 = crisisByNation.get(n.nation_id); return c14 ? c14.relief_fund_spend : 0; })(),
          '"' + ((crisisByNation.get(n.nation_id)?.policies) || [1, 1, 1, 1]).join(";") + '"',
          (() => { const i15 = infoByNation.get(n.nation_id); return i15 ? i15.avg_public_trust : 0; })(),
          (() => { const i15 = infoByNation.get(n.nation_id); return i15 ? i15.avg_info_security : 0; })(),
          (() => { const i15 = infoByNation.get(n.nation_id); return i15 ? i15.avg_media_reach : 0; })(),
          (() => { const i15 = infoByNation.get(n.nation_id); return i15 ? i15.avg_disinfo : 0; })(),
          (() => { const i15 = infoByNation.get(n.nation_id); return i15 ? i15.press_freedom : 0; })(),
          (() => { const i15 = infoByNation.get(n.nation_id); return i15 ? i15.intel_budget_spent : 0; })(),
          '"' + ((infoByNation.get(n.nation_id)?.policies) || [1, 1, 1, 1]).join(";") + '"',
          (() => { const h16 = healthByNation.get(n.nation_id); return h16 ? h16.avg_health_index : 0; })(),
          (() => { const h16 = healthByNation.get(n.nation_id); return h16 ? h16.avg_epidemic_risk : 0; })(),
          (() => { const h16 = healthByNation.get(n.nation_id); return h16 ? h16.care_coverage : 0; })(),
          (() => { const h16 = healthByNation.get(n.nation_id); return h16 ? h16.vaccination_rate : 0; })(),
          (() => { const h16 = healthByNation.get(n.nation_id); return h16 ? h16.biotech_progress : 0; })(),
          '"' + ((healthByNation.get(n.nation_id)?.policies) || [1, 1, 1, 1]).join(";") + '"',
        ].join(",");
      });
      const dg = demo.global || {};
      content = [
        "# Inselkronik Studio v31.0 Epoch Report",
        "# year=" + rep.year + ",tick=" + rep.tick + ",epoch=" + rep.epoch + ",climate_anomaly=" + rep.climate_anomaly + ",world_pop=" + rep.world_pop,
        "# phase12_demographics: avg_urbanization=" + (dg.avg_urbanization ?? 0) + ",total_metropolises=" + (dg.total_metropolises ?? 0) + ",avg_social_tension=" + (dg.avg_social_tension ?? 0) + ",active_strikes=" + (dg.active_strikes ?? 0) + ",total_migration_volume=" + (dg.total_migration_volume ?? 0),
        "# phase13_energy: total_supply_mw=" + (energy.global?.total_supply_mw ?? 0) + ",total_demand_mw=" + (energy.global?.total_demand_mw ?? 0) + ",clean_share=" + (energy.global?.clean_share ?? 0) + ",total_emissions_mt=" + (energy.global?.total_emissions_mt ?? 0) + ",completed_megaprojects=" + (energy.global?.completed_megaprojects ?? 0),
        "# phase14_crisis: active_disasters=" + (crisis.global?.active_disasters ?? 0) + ",total_disasters_seen=" + (crisis.global?.total_disasters_seen ?? 0) + ",mean_hazard_risk=" + (crisis.global?.mean_hazard_risk ?? 0) + ",mean_damage=" + (crisis.global?.mean_damage ?? 0) + ",mean_resilience=" + (crisis.global?.mean_resilience ?? 0) + ",climate_hazard_multiplier=" + (crisis.global?.climate_hazard_multiplier ?? 1),
        "# phase15_intel: avg_public_trust=" + (info.summary?.avg_public_trust ?? 0) + ",avg_info_security=" + (info.summary?.avg_info_security ?? 0) + ",avg_media_reach=" + (info.summary?.avg_media_reach ?? 0) + ",avg_disinfo=" + (info.summary?.avg_disinfo ?? 0) + ",press_freedom_avg=" + (info.summary?.press_freedom_avg ?? 0) + ",active_ops=" + (info.summary?.active_ops ?? 0) + ",cyber_incidents_total=" + (info.summary?.cyber_incidents_total ?? 0),
        "# phase16_health: avg_health_index=" + (health.summary?.avg_health_index ?? 0) + ",avg_epidemic_risk=" + (health.summary?.avg_epidemic_risk ?? 0) + ",avg_care_capacity=" + (health.summary?.avg_care_capacity ?? 0) + ",avg_life_expectancy=" + (health.summary?.avg_life_expectancy ?? 0) + ",global_vaccination_rate=" + (health.summary?.global_vaccination_rate ?? 0) + ",active_outbreaks_count=" + (health.summary?.active_outbreaks_count ?? 0) + ",active_campaigns_count=" + (health.summary?.active_campaigns_count ?? 0),
        "# phase17_justice: avg_rule_of_law=" + (justice.summary?.avg_rule_of_law ?? 0) + ",avg_crime_rate=" + (justice.summary?.avg_crime_rate ?? 0) + ",avg_corruption_index=" + (justice.summary?.avg_corruption_index ?? 0) + ",avg_judicial_capacity=" + (justice.summary?.avg_judicial_capacity ?? 0) + ",avg_civic_order=" + (justice.summary?.avg_civic_order ?? 0) + ",fiscal_leakage_pct=" + (justice.summary?.fiscal_leakage_pct ?? 0) + ",active_ops_count=" + (justice.summary?.active_ops_count ?? 0) + ",active_scandals_count=" + (justice.summary?.active_scandals_count ?? 0),
        "# phase18_science: avg_human_capital=" + (science.summary?.avg_human_capital ?? 0) + ",avg_literacy_rate=" + (science.summary?.avg_literacy_rate ?? 0) + ",avg_research_output=" + (science.summary?.avg_research_output ?? 0) + ",avg_orbital_coverage=" + (science.summary?.avg_orbital_coverage ?? 0) + ",avg_brain_drain=" + (science.summary?.avg_brain_drain ?? 0) + ",tech_multiplier=" + (science.summary?.tech_multiplier ?? 1) + ",orbital_satellites_total=" + (science.summary?.orbital_satellites_total ?? 0) + ",active_missions_count=" + (science.summary?.active_missions_count ?? 0) + ",active_breakthroughs_count=" + (science.summary?.active_breakthroughs_count ?? 0),
        header,
        ...rows,
      ].join("\n");
      this.lastReportCsv = content;
      filename = "inselkronik-epoch-report-v31.0.csv";
      mime = "text/csv;charset=utf-8";
    } else if (format === "html") {
      const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const rows = rep.nations.map((n) =>
        "<tr><td>" + esc(n.name) + "</td><td>" + Math.round(n.literacy_rate * 100) + "%</td><td>" + Math.round(n.cultural_influence * 100) + "%</td><td>" + Math.round(n.innovation_index * 100) + "%</td><td>" + n.golden_age_ticks + "</td></tr>"
      ).join("");
      const clsLabels = [
        ["peasants", this._t("p12ClassPeasants")],
        ["artisans", this._t("p12ClassArtisans")],
        ["workers", this._t("p12ClassWorkers")],
        ["merchants", this._t("p12ClassMerchants")],
        ["elites", this._t("p12ClassElites")],
      ];
      const slotModeKeys = [
        ["p12Labor0", "p12Labor1", "p12Labor2", "p12Labor3"],
        ["p12Welfare0", "p12Welfare1", "p12Welfare2", "p12Welfare3"],
        ["p12MigPol0", "p12MigPol1", "p12MigPol2", "p12MigPol3"],
        ["p12UrbanPol0", "p12UrbanPol1", "p12UrbanPol2", "p12UrbanPol3"],
      ];
      const demoRows = (demo.nations || []).map((d) => {
        const clsSummary = clsLabels.map(([k, lbl]) => lbl + " " + Math.round((d.classes?.[k]?.share || 0) * 100) + "%").join(" · ");
        const polSummary = (d.social_policies || [1, 1, 1, 1]).map((m, idx) => this._t(slotModeKeys[idx]?.[m] || slotModeKeys[idx]?.[1])).join(" / ");
        const migSign = d.net_migration > 0 ? "+" : "";
        return "<tr><td>" + esc(d.name) + "</td><td>" + Math.round(d.urban_share * 100) + "% (" + d.metropolis_count + ")</td><td>" + esc(clsSummary) + "</td><td>" + migSign + d.net_migration.toFixed(1) + " / " + Math.round(d.social_tension * 100) + "% (" + d.active_strikes + ")</td><td>" + esc(polSummary) + "</td></tr>";
      }).join("");
      const dg = demo.global || {};
      const eg = energy.global || {};
      const energyRows = (energy.nations || []).map((e13) => {
        const balSign = e13.grid_balance_mw > 0 ? "+" : "";
        return "<tr><td>" + esc(e13.name) + "</td><td>" + e13.energy_supply_mw.toFixed(0) + " / " + e13.energy_demand_mw.toFixed(0) + " MW (" + balSign + e13.grid_balance_mw.toFixed(0) + ")</td><td>" + Math.round(e13.clean_share * 100) + "% / " + e13.emissions_mt.toFixed(1) + " Mt / " + Math.round(e13.blackout_risk * 100) + "%</td><td>" + e13.completed_megaprojects + "</td><td>" + esc((e13.policies || [1, 1, 1, 1]).join(" / ")) + "</td></tr>";
      }).join("");
      const healthRows = (health.nations || []).map((h16) =>
        "<tr><td>" + esc(h16.name) + "</td><td>" + Math.round(h16.avg_health_index * 100) + "% / " + Math.round(h16.avg_epidemic_risk * 100) + "%</td><td>" + Math.round(h16.care_coverage * 100) + "% / " + Math.round(h16.vaccination_rate * 100) + "%</td><td>" + Math.round(h16.biotech_progress * 100) + "% (" + h16.outbreak_count + ")</td><td>" + esc((h16.policies || [1, 1, 1, 1]).join(" / ")) + "</td></tr>"
      ).join("");
      const infoRows = (info.nations || []).map((i15) =>
        "<tr><td>" + esc(i15.name) + "</td><td>" + Math.round(i15.avg_public_trust * 100) + "% / " + Math.round(i15.avg_info_security * 100) + "% / " + Math.round(i15.avg_media_reach * 100) + "%</td><td>" + Math.round(i15.avg_disinfo * 100) + "% / " + Math.round(i15.press_freedom * 100) + "%</td><td>" + i15.active_ops_count + " / " + i15.detected_ops_count + " / " + i15.cyber_incidents_count + "</td><td>" + esc((i15.policies || [1, 1, 1, 1]).join(" / ")) + "</td></tr>"
      ).join("");
      const crisisRows = (crisis.nations || []).map((c14) =>
        "<tr><td>" + esc(c14.name) + "</td><td>" + c14.active_disasters + "</td><td>" + Math.round(c14.mean_hazard_risk * 100) + "% / " + Math.round(c14.mean_damage * 100) + "% / " + Math.round(c14.resilience_index * 100) + "%</td><td>" + c14.relief_fund_spend.toFixed(0) + "</td><td>" + esc((c14.policies || [1, 1, 1, 1]).join(" / ")) + "</td></tr>"
      ).join("");
      const anomTxt = this._fmtAnomaly(rep.climate_anomaly, rep.lang);
      content = [
        "<!doctype html>",
        '<html lang="' + esc(rep.lang) + '">',
        "<head><meta charset=\"utf-8\"><title>Inselkronik Studio v31.0 — " + esc(this._t("p10ReportTitle")) + "</title>",
        "<style>body{font-family:system-ui,-apple-system,sans-serif;background:#0d1420;color:#e6edf3;margin:24px;}h1,h2,h3{margin:18px 0 10px;}h1{margin-top:0;}.meta{color:#8b949e;margin-bottom:16px;font-size:13px;}.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:18px;}.kpi{background:#161f2e;border:1px solid #2b384d;border-radius:8px;padding:10px 12px;}.kpi span{display:block;color:#8b949e;font-size:12px;}.kpi b{font-size:18px;}table{width:100%;border-collapse:collapse;background:#161f2e;border:1px solid #2b384d;margin-bottom:18px;}th,td{padding:8px 10px;border-bottom:1px solid #2b384d;text-align:left;font-size:13px;}th{background:#1b273a;color:#9fb3c8;}</style></head><body>",
        "<h1>Inselkronik Studio v31.0 — " + esc(this._t("p10ReportTitle")) + "</h1>",
        '<div class="meta">' + esc(this._t("p10ReportMeta", { year: rep.year, tick: rep.tick, epoch: rep.epoch })) + "</div>",
        '<div class="kpis">',
        '<div class="kpi"><span>' + esc(this._t("p10ClimateAnomaly")) + "</span><b>" + anomTxt + "</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p10AvgForest")) + "</span><b>" + Math.round(rep.averages.forest_cover * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p10AvgSoil")) + "</span><b>" + Math.round(rep.averages.soil_fertility * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p10AvgPollution")) + "</span><b>" + Math.round(rep.averages.pollution_index * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p10KpiLiteracy")) + "</span><b>" + Math.round(rep.averages.literacy_rate * 100) + "%</b></div>",
        "</div>",
        "<h2>" + esc(this._t("p10ReportNations")) + "</h2>",
        "<table><thead><tr><th>" + esc(this._t("p10ColNation")) + "</th><th>" + esc(this._t("p10KpiLiteracy")) + "</th><th>" + esc(this._t("p10KpiInfluence")) + "</th><th>" + esc(this._t("p10KpiInnovation")) + "</th><th>" + esc(this._t("p10KpiGoldenAge")) + "</th></tr></thead><tbody>" + rows + "</tbody></table>",
        "<h2>" + esc(this._t("p10ReportDemoTitle")) + "</h2>",
        '<div class="kpis">',
        '<div class="kpi"><span>' + esc(this._t("p12KpiWorldPop")) + "</span><b>" + Math.round(dg.world_pop || 0) + "</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p12KpiUrbanGlobal")) + "</span><b>" + Math.round((dg.avg_urbanization || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p12KpiMetros")) + "</span><b>" + (dg.total_metropolises || 0) + "</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p12GlobalTension")) + "</span><b>" + Math.round((dg.avg_social_tension || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p12KpiStrikes")) + "</span><b>" + (dg.active_strikes || 0) + "</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p12KpiMigVolume")) + "</span><b>" + (dg.total_migration_volume || 0).toFixed(1) + "</b></div>",
        "</div>",
        "<h3>" + esc(this._t("p10ReportDemoNations")) + "</h3>",
        "<table><thead><tr><th>" + esc(this._t("p10ColNation")) + "</th><th>" + esc(this._t("p10ReportColUrban")) + "</th><th>" + esc(this._t("p10ReportColClasses")) + "</th><th>" + esc(this._t("p10ReportColMigUnrest")) + "</th><th>" + esc(this._t("p10ReportColSocialPol")) + "</th></tr></thead><tbody>" + demoRows + "</tbody></table>",
        "<h2>" + esc(this._t("p10ReportEnergyTitle")) + "</h2>",
        '<div class="kpis">',
        '<div class="kpi"><span>' + esc(this._t("p13KpiGlobalSupply")) + "</span><b>" + Math.round(eg.total_supply_mw || 0) + " MW</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p13KpiDemand")) + "</span><b>" + Math.round(eg.total_demand_mw || 0) + " MW</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p13KpiGlobalClean")) + "</span><b>" + Math.round((eg.clean_share || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p13KpiEmissions")) + "</span><b>" + (eg.total_emissions_mt || 0).toFixed(1) + " Mt</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p13KpiBlackoutProvs")) + "</span><b>" + (eg.blackout_provinces || 0) + "</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p13KpiMegaprojects")) + "</span><b>" + (eg.completed_megaprojects || 0) + "</b></div>",
        "</div>",
        "<h3>" + esc(this._t("p10ReportEnergyNations")) + "</h3>",
        "<table><thead><tr><th>" + esc(this._t("p10ColNation")) + "</th><th>" + esc(this._t("p10ReportColEnergy")) + "</th><th>" + esc(this._t("p10ReportColCleanCo2")) + "</th><th>" + esc(this._t("p10ReportColMegaprojects")) + "</th><th>" + esc(this._t("p10ReportColEnergyPol")) + "</th></tr></thead><tbody>" + energyRows + "</tbody></table>",
        "<h2>" + esc(this._t("p10ReportCrisisTitle")) + "</h2>",
        '<div class="kpis">',
        '<div class="kpi"><span>' + esc(this._t("p14KpiActive")) + "</span><b>" + (crisis.global?.active_disasters || 0) + "</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p14KpiSeen")) + "</span><b>" + (crisis.global?.total_disasters_seen || 0) + "</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p14KpiClimate")) + "</span><b>x" + (Number(crisis.global?.climate_hazard_multiplier) || 1).toFixed(2) + "</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p14KpiGlobalRisk")) + "</span><b>" + Math.round((crisis.global?.mean_hazard_risk || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p14KpiGlobalDamage")) + "</span><b>" + Math.round((crisis.global?.mean_damage || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p14KpiGlobalResilience")) + "</span><b>" + Math.round((crisis.global?.mean_resilience || 0) * 100) + "%</b></div>",
        "</div>",
        "<h3>" + esc(this._t("p10ReportCrisisNations")) + "</h3>",
        "<table><thead><tr><th>" + esc(this._t("p10ColNation")) + "</th><th>" + esc(this._t("p10ReportColCrisisActive")) + "</th><th>" + esc(this._t("p10ReportColCrisisRisk")) + "</th><th>" + esc(this._t("p10ReportColCrisisFund")) + "</th><th>" + esc(this._t("p10ReportColCrisisPol")) + "</th></tr></thead><tbody>" + crisisRows + "</tbody></table>",
        "<h2>" + esc(this._t("p10ReportIntelTitle")) + "</h2>",
        '<div class="kpis">',
        '<div class="kpi"><span>' + esc(this._t("p15KpiTrust")) + "</span><b>" + Math.round((info.summary?.avg_public_trust || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p15KpiSecurity")) + "</span><b>" + Math.round((info.summary?.avg_info_security || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p15KpiReach")) + "</span><b>" + Math.round((info.summary?.avg_media_reach || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p15KpiDisinfo")) + "</span><b>" + Math.round((info.summary?.avg_disinfo || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p15KpiPress")) + "</span><b>" + Math.round((info.summary?.press_freedom_avg || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p15KpiActiveOps")) + "</span><b>" + (info.summary?.active_ops || 0) + "</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p15KpiCyber")) + "</span><b>" + (info.summary?.cyber_incidents_total || 0) + "</b></div>",
        "</div>",
        "<h3>" + esc(this._t("p10ReportIntelNations")) + "</h3>",
        "<table><thead><tr><th>" + esc(this._t("p10ColNation")) + "</th><th>" + esc(this._t("p10ReportColIntelTrust")) + "</th><th>" + esc(this._t("p10ReportColIntelDisinfo")) + "</th><th>" + esc(this._t("p10ReportColIntelOps")) + "</th><th>" + esc(this._t("p10ReportColIntelPol")) + "</th></tr></thead><tbody>" + infoRows + "</tbody></table>",
        "<h2>" + esc(this._t("p10ReportHealthTitle")) + "</h2>",
        '<div class="kpis">',
        '<div class="kpi"><span>' + esc(this._t("p16KpiHealth")) + "</span><b>" + Math.round((health.summary?.avg_health_index || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p16KpiRisk")) + "</span><b>" + Math.round((health.summary?.avg_epidemic_risk || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p16KpiCare")) + "</span><b>" + Math.round((health.summary?.avg_care_capacity || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p16KpiLifeExp")) + "</span><b>" + (health.summary?.avg_life_expectancy || 0).toFixed(1) + "</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p16KpiVacc")) + "</span><b>" + Math.round((health.summary?.global_vaccination_rate || 0) * 100) + "%</b></div>",
        "</div>",
        "<h3>" + esc(this._t("p10ReportHealthNations")) + "</h3>",
        "<table><thead><tr><th>" + esc(this._t("p10ColNation")) + "</th><th>" + esc(this._t("p10ReportColHealthIdx")) + "</th><th>" + esc(this._t("p10ReportColHealthCare")) + "</th><th>" + esc(this._t("p10ReportColHealthBio")) + "</th><th>" + esc(this._t("p10ReportColHealthPol")) + "</th></tr></thead><tbody>" + healthRows + "</tbody></table>",
        "<h2>Phase 17: " + esc(this._t("p10ReportJusticeTitle")) + "</h2>",
        '<div class="kpis">',
        '<div class="kpi"><span>' + esc(this._t("p17KpiRuleOfLaw")) + "</span><b>" + Math.round((justice.summary?.avg_rule_of_law || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p17KpiCrime")) + "</span><b>" + Math.round((justice.summary?.avg_crime_rate || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p17KpiCorruption")) + "</span><b>" + Math.round((justice.summary?.avg_corruption_index || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p17KpiLeakage")) + "</span><b>" + (justice.summary?.fiscal_leakage_pct || 0).toFixed(1) + "%</b></div>",
        "</div>",
        "<h2>Phase 18: " + esc(this._t("p10ReportScienceTitle")) + "</h2>",
        '<div class="kpis">',
        '<div class="kpi"><span>' + esc(this._t("p18KpiHumanCapital")) + "</span><b>" + Math.round((science.summary?.avg_human_capital || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p18KpiResearch")) + "</span><b>" + Math.round((science.summary?.avg_research_output || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p18KpiOrbital")) + "</span><b>" + Math.round((science.summary?.avg_orbital_coverage || 0) * 100) + "%</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p18KpiTechMult")) + "</span><b>" + Number(science.summary?.tech_multiplier || 1).toFixed(2) + "x</b></div>",
        '<div class="kpi"><span>' + esc(this._t("p18KpiSatellites")) + "</span><b>" + (science.summary?.orbital_satellites_total || 0) + "</b></div>",
        "</div>",
        "</body></html>",
      ].join("\n");
      this.lastReportHtml = content;
      filename = "inselkronik-epoch-report-v31.0.html";
      mime = "text/html;charset=utf-8";
    } else {
      content = JSON.stringify(rep, null, 2);
      this.lastReportJson = content;
    }
    if (download) this._downloadText(content, filename, mime);
    this.lastReportStatus = { ok: true, text: this._t("p10ReportExported", { fmt: format.toUpperCase() }) };
    this.render();
    return { report: rep, content, filename };
  }

  _downloadText(text, filename, mime) {
    try {
      const blob = new Blob([text], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (_) {}
  }

  render() {
    const host = document.getElementById("pane-culture");
    if (!host) return;
    const sim = this.ui.sim;
    const vp = this.ui.viewport;
    const snap = sim?.snapshot;
    const p10 = sim?.getPhase10 ? sim.getPhase10() : { has_phase10: false, climate_anomaly: 0, nations: [], provinces: [] };
    if (!snap || !p10.nations.length) {
      host.innerHTML = '<div class="empty-note">' + this._esc(this._t("p10Unavailable")) + "</div>";
      return;
    }

    if (this.selectedNationId >= p10.nations.length) this.selectedNationId = 0;
    const curNat = p10.nations[this.selectedNationId] || p10.nations[0];
    const selectedProv = vp?.selectedProv !== null && vp?.selectedProv !== undefined && vp.selectedProv >= 0
      ? vp.selectedProv
      : (this.selectedEditProvId ?? 0);
    const editProvId = this.selectedEditProvId !== null ? this.selectedEditProvId : selectedProv;
    const provEco = sim.getProvinceEcology ? sim.getProvinceEcology(selectedProv) : null;
    const provs = p10.provinces || [];
    const avg = (fn) => provs.length ? provs.reduce((s, x) => s + fn(x), 0) / provs.length : 0;
    const avgForest = avg((p) => Number(p.forest_cover) || 0);
    const avgSoil = avg((p) => Number(p.soil_fertility) || 0);
    const avgPoll = avg((p) => Number(p.pollution_index) || 0);
    const ecoFxOn = vp?.isEcologyFXVisible ? vp.isEcologyFXVisible() : true;
    const tour = vp?.getCameraTour ? vp.getCameraTour() : { active: false };
    const curOv = vp?.overlay || "";

    const nationOpts = p10.nations.map((n) =>
      '<option value="' + n.nation_id + '"' + (n.nation_id === curNat.nation_id ? " selected" : "") + ">" + this._esc(this._nationName(n.nation_id)) + "</option>"
    ).join("");

    const editNationOpts = p10.nations.map((n) =>
      '<option value="' + n.nation_id + '"' + (n.nation_id === this.selectedEditNationId ? " selected" : "") + ">" + this._esc(this._nationName(n.nation_id)) + "</option>"
    ).join("");

    const provLimit = Math.min(snap.provinces.length, 400);
    const editProvOpts = [];
    for (let i = 0; i < provLimit; i++) {
      const pr = snap.provinces[i];
      editProvOpts.push('<option value="' + i + '"' + (i === editProvId ? " selected" : "") + ">#" + i + " (" + this._esc(this._nationName(pr.owner)) + ")</option>");
    }

    const slotsHtml = POLICY_SLOTS.map((s) => {
      const curMode = curNat.culture_policies?.[s.slot] ?? 0;
      const btns = s.modeKeys.map((mk, m) =>
        '<button type="button" class="p10-mode ' + (curMode === m ? "current" : "") + '" data-p10-slot="' + s.slot + '" data-p10-mode="' + m + '">' + this._esc(this._t(mk)) + "</button>"
      ).join("");
      return '<div class="p10-slot"><div class="p10-slot-label"><span>' + this._esc(this._t(s.labelKey)) + '</span><span class="p10-slot-cur">' + this._esc(this._t(s.modeKeys[curMode])) + '</span></div><div class="p10-modes">' + btns + "</div></div>";
    }).join("");

    const evDef = EVENT_CODES.find((e) => e.code === this.selectedEventCode) || EVENT_CODES[0];
    const eventOpts = EVENT_CODES.map((e) =>
      '<option value="' + e.code + '"' + (e.code === this.selectedEventCode ? " selected" : "") + ">" + this._esc(this._t(e.labelKey)) + "</option>"
    ).join("");
    let targetOpts = "";
    if (evDef.targetKind === "nation") {
      targetOpts = p10.nations.map((n) =>
        '<option value="' + n.nation_id + '"' + (n.nation_id === this.selectedEventTarget ? " selected" : "") + ">" + this._esc(this._nationName(n.nation_id)) + "</option>"
      ).join("");
    } else {
      targetOpts = '<option value="-1"' + (this.selectedEventTarget === -1 ? " selected" : "") + ">" + this._esc(this._t("p10TargetGlobal")) + "</option>" +
        '<option value="' + selectedProv + '"' + (this.selectedEventTarget === selectedProv ? " selected" : "") + ">" + this._esc(this._t("p10TargetProv", { id: selectedProv })) + "</option>";
    }

    const bmRows = this.bookmarks.length
      ? this.bookmarks.map((b, i) =>
        '<div class="p10-bm-row"><button type="button" class="p10-bm-fly" data-p10-fly="' + this._esc(String(b.id)) + '" title="' + this._esc(this._t("p10FlyHint")) + '">' + (i + 1) + ". " + this._esc(b.name) + '</button><button type="button" class="btn sm ghost p10-bm-del" data-p10-del="' + this._esc(String(b.id)) + '" title="' + this._esc(this._t("p10DelBookmark")) + '">✕</button></div>'
      ).join("")
      : '<div class="p10-note">' + this._esc(this._t("p10NoBookmarks")) + "</div>";

    const anom = Number(p10.climate_anomaly || 0);
    const anomStr = this._fmtAnomaly(anom);

    host.innerHTML = [
      '<div class="p10-cockpit" id="p10Cockpit">',
      '<div class="sec-head p10-sec-head">' + this._esc(this._t("p10Title")) + "</div>",
      '<div class="uiv2-card p10-card" id="p10CultureCard">',
      '<div class="p10-card-head"><strong>' + this._esc(this._t("p10CultureHeader")) + '</strong><select id="p10NationSel" class="tb-select p10-sel">' + nationOpts + "</select></div>",
      '<div class="p10-badges">',
      '<span class="p10-badge lit"><span>' + this._esc(this._t("p10KpiLiteracy")) + "</span><b>" + this._pct(curNat.literacy_rate) + "</b></span>",
      '<span class="p10-badge cult"><span>' + this._esc(this._t("p10KpiInfluence")) + "</span><b>" + this._pct(curNat.cultural_influence) + "</b></span>",
      '<span class="p10-badge innov"><span>' + this._esc(this._t("p10KpiInnovation")) + "</span><b>" + this._pct(curNat.innovation_index) + "</b></span>",
      '<span class="p10-badge gold ' + (curNat.golden_age_ticks > 0 ? "active" : "") + '"><span>' + this._esc(this._t("p10KpiGoldenAge")) + "</span><b>" + curNat.golden_age_ticks + "</b></span>",
      '<span class="p10-badge cool ' + (curNat.culture_reform_cooldown > 0 ? "active" : "") + '"><span>' + this._esc(this._t("p10Cooldown")) + "</span><b>" + curNat.culture_reform_cooldown + "</b></span>",
      "</div>",
      '<div class="p10-note">' + this._esc(this._t("p10ReformCostHint")) + "</div>",
      '<div class="p10-slots">' + slotsHtml + "</div>",
      this.lastStatus ? '<div class="p10-status ' + (this.lastStatus.ok ? "ok" : "err") + '" id="p10CultureStatus">' + this._esc(this.lastStatus.text) + "</div>" : "",
      "</div>",
      '<div class="uiv2-card p10-card" id="p10EcologyCard">',
      '<div class="p10-card-head"><strong>' + this._esc(this._t("p10EcologyHeader")) + '</strong><label class="p10-fx-toggle"><input type="checkbox" id="p10EcoFxToggle"' + (ecoFxOn ? " checked" : "") + "><span>" + this._esc(this._t("p10EcoFxLabel")) + "</span></label></div>",
      '<div class="p10-badges">',
      '<span class="p10-badge clim"><span>' + this._esc(this._t("p10ClimateAnomaly")) + "</span><b>" + anomStr + "</b></span>",
      '<span class="p10-badge eco"><span>' + this._esc(this._t("p10AvgForest")) + "</span><b>" + this._pct(avgForest) + "</b></span>",
      '<span class="p10-badge eco"><span>' + this._esc(this._t("p10AvgSoil")) + "</span><b>" + this._pct(avgSoil) + "</b></span>",
      '<span class="p10-badge poll"><span>' + this._esc(this._t("p10AvgPollution")) + "</span><b>" + this._pct(avgPoll) + "</b></span>",
      "</div>",
      provEco ? '<div class="p10-note">' + this._esc(this._t("p10ProvEcoLine", { id: selectedProv, forest: this._pct(provEco.forest_cover), soil: this._pct(provEco.soil_fertility), poll: this._pct(provEco.pollution_index) })) + "</div>" : "",
      '<div class="p10-btn-row">',
      '<button type="button" class="btn sm p10-ov-btn ' + (curOv === "cultural_influence" ? "active" : "") + '" data-p10-ov="cultural_influence">' + this._esc(this._t("layer_cultural_influence")) + "</button>",
      '<button type="button" class="btn sm p10-ov-btn ' + (curOv === "literacy" ? "active" : "") + '" data-p10-ov="literacy">' + this._esc(this._t("layer_literacy")) + "</button>",
      '<button type="button" class="btn sm p10-ov-btn ' + (curOv === "ecology" ? "active" : "") + '" data-p10-ov="ecology">' + this._esc(this._t("layer_ecology")) + "</button>",
      "</div>",
      '<div class="p10-btn-row">',
      '<button type="button" class="btn sm" id="p10QuickReforestGlobal">' + this._esc(this._t("p10QuickReforestGlobal")) + "</button>",
      '<button type="button" class="btn sm" id="p10QuickClimateGlobal">' + this._esc(this._t("p10QuickClimateGlobal")) + "</button>",
      "</div>",
      "</div>",
      '<div class="uiv2-card p10-card" id="p10EditorCard">',
      '<div class="p10-card-head"><strong>' + this._esc(this._t("p10EditorHeader")) + "</strong></div>",
      '<div class="p10-form-grid">',
      '<label class="rf-field"><span>' + this._esc(this._t("p10EditProvLabel")) + '</span><select id="p10EditProvSel" class="tb-select">' + editProvOpts.join("") + "</select></label>",
      '<label class="rf-field"><span>' + this._esc(this._t("p10EditNationLabel")) + '</span><select id="p10EditNationSel" class="tb-select">' + editNationOpts + "</select></label>",
      "</div>",
      '<div class="p10-btn-row"><button type="button" class="btn sm primary" id="p10EditOwnerBtn">' + this._esc(this._t("p10EditOwnerBtn")) + "</button></div>",
      '<div class="p10-form-grid">',
      '<label class="rf-field"><span>' + this._esc(this._t("p10EventLabel")) + '</span><select id="p10EventCodeSel" class="tb-select">' + eventOpts + "</select></label>",
      '<label class="rf-field"><span>' + this._esc(this._t("p10EventTargetLabel")) + '</span><select id="p10EventTargetSel" class="tb-select">' + targetOpts + "</select></label>",
      "</div>",
      '<div class="p10-btn-row"><button type="button" class="btn sm" id="p10TriggerEventBtn">' + this._esc(this._t("p10TriggerEventBtn")) + '</button><button type="button" class="btn sm" id="p10ExportScenarioBtn">' + this._esc(this._t("p10ExportScenarioBtn")) + "</button></div>",
      this.lastEditorStatus ? '<div class="p10-status ' + (this.lastEditorStatus.ok ? "ok" : "err") + '" id="p10EditorStatus">' + this._esc(this.lastEditorStatus.text) + "</div>" : "",
      "</div>",
      '<div class="uiv2-card p10-card" id="p10CameraCard">',
      '<div class="p10-card-head"><strong>' + this._esc(this._t("p10CameraHeader")) + '</strong><button type="button" class="btn sm ' + (tour.active ? "primary" : "") + '" id="p10TourToggleBtn">' + this._esc(this._t(tour.active ? "p10TourStop" : "p10TourStart")) + "</button></div>",
      '<div class="p10-bm-add"><input type="text" id="p10BookmarkName" class="p10-input" placeholder="' + this._esc(this._t("p10BookmarkPlaceholder")) + '"><button type="button" class="btn sm" id="p10SaveBookmarkBtn">' + this._esc(this._t("p10SaveBookmarkBtn")) + "</button></div>",
      '<div class="p10-bm-list" id="p10BookmarkList">' + bmRows + "</div>",
      this.lastCameraStatus ? '<div class="p10-status ok" id="p10CameraStatus">' + this._esc(this.lastCameraStatus.text) + "</div>" : "",
      "</div>",
      '<div class="uiv2-card p10-card" id="p10ReportCard">',
      '<div class="p10-card-head"><strong>' + this._esc(this._t("p10ReportTitle")) + "</strong></div>",
      '<div class="p10-note">' + this._esc(this._t("p10ReportHint")) + "</div>",
      '<div class="p10-btn-row"><button type="button" class="btn sm" id="p10ExportReportJsonBtn">JSON</button><button type="button" class="btn sm" id="p10ExportReportCsvBtn">CSV</button><button type="button" class="btn sm primary" id="p10ExportReportHtmlBtn">HTML</button></div>',
      this.lastReportStatus ? '<div class="p10-status ok" id="p10ReportStatus">' + this._esc(this.lastReportStatus.text) + "</div>" : "",
      "</div>",
      "</div>",
    ].join("");

    this._bind(host, selectedProv);
  }

  _bind(host, selectedProv) {
    host.querySelector("#p10NationSel")?.addEventListener("change", (e) => {
      this.selectedNationId = Number(e.target.value) || 0;
      this.render();
    });
    host.querySelectorAll("[data-p10-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.applyCulturePolicy(this.selectedNationId, Number(btn.dataset.p10Slot), Number(btn.dataset.p10Mode));
      });
    });
    host.querySelector("#p10EcoFxToggle")?.addEventListener("change", (e) => {
      this.ui.viewport?.setEcologyFXVisible?.(Boolean(e.target.checked));
    });
    host.querySelectorAll("[data-p10-ov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.ui.viewport?.setOverlay?.(btn.dataset.p10Ov);
        this.ui._syncViewportButtons?.();
        this.render();
      });
    });
    host.querySelector("#p10QuickReforestGlobal")?.addEventListener("click", () => this.triggerEvent(4, -1));
    host.querySelector("#p10QuickClimateGlobal")?.addEventListener("click", () => this.triggerEvent(2, -1));

    host.querySelector("#p10EditProvSel")?.addEventListener("change", (e) => {
      this.selectedEditProvId = Number(e.target.value) || 0;
    });
    host.querySelector("#p10EditNationSel")?.addEventListener("change", (e) => {
      this.selectedEditNationId = Number(e.target.value) || 0;
    });
    host.querySelector("#p10EditOwnerBtn")?.addEventListener("click", () => {
      const pid = Number(host.querySelector("#p10EditProvSel")?.value ?? selectedProv);
      const nid = Number(host.querySelector("#p10EditNationSel")?.value ?? this.selectedEditNationId);
      this.selectedEditProvId = pid;
      this.selectedEditNationId = nid;
      this.applyProvinceOwner(pid, nid);
    });

    host.querySelector("#p10EventCodeSel")?.addEventListener("change", (e) => {
      this.selectedEventCode = Number(e.target.value) || 1;
      const evDef = EVENT_CODES.find((x) => x.code === this.selectedEventCode);
      this.selectedEventTarget = evDef?.targetKind === "nation" ? this.selectedNationId : -1;
      this.render();
    });
    host.querySelector("#p10EventTargetSel")?.addEventListener("change", (e) => {
      this.selectedEventTarget = Number(e.target.value);
    });
    host.querySelector("#p10TriggerEventBtn")?.addEventListener("click", () => {
      const code = Number(host.querySelector("#p10EventCodeSel")?.value ?? this.selectedEventCode);
      const target = Number(host.querySelector("#p10EventTargetSel")?.value ?? this.selectedEventTarget);
      this.triggerEvent(code, target);
    });
    host.querySelector("#p10ExportScenarioBtn")?.addEventListener("click", () => this.exportCompressedScenarioJson());

    host.querySelector("#p10SaveBookmarkBtn")?.addEventListener("click", () => {
      const inp = host.querySelector("#p10BookmarkName");
      this.saveCurrentBookmark(inp?.value || "");
    });
    host.querySelectorAll("[data-p10-fly]").forEach((btn) => {
      btn.addEventListener("click", () => this.flyToBookmark(btn.dataset.p10Fly, 900));
    });
    host.querySelectorAll("[data-p10-del]").forEach((btn) => {
      btn.addEventListener("click", () => this.deleteBookmark(btn.dataset.p10Del));
    });
    host.querySelector("#p10TourToggleBtn")?.addEventListener("click", () => this.toggleCameraTour());

    host.querySelector("#p10ExportReportJsonBtn")?.addEventListener("click", () => this.exportEpochReport("json", true));
    host.querySelector("#p10ExportReportCsvBtn")?.addEventListener("click", () => this.exportEpochReport("csv", true));
    host.querySelector("#p10ExportReportHtmlBtn")?.addEventListener("click", () => this.exportEpochReport("html", true));
  }
}
