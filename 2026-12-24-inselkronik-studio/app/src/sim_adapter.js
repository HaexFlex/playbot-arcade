// sim_adapter.js — Connects Inselkronik Studio to Weltarchitekt's Rust/WASM core (with deterministic fallback)
import { parseIKS3 } from "./iks3_parser.js";
import { rememberOriginCultures } from "./phase29_identity.js";
import { captureP26Rebuild, applyP26Rebuild, applyP26Replay, p26StepLimit } from "./phase26_adapter.js";
import { captureP27Rebuild, applyP27Rebuild, applyP27Replay, p27StepLimit } from "./phase27_adapter.js";
import { captureP28Rebuild, applyP28Rebuild, applyP28Replay, p28StepLimit } from "./phase28_adapter.js";
import { applyTradeReplay, tradeStepLimit } from "./phase25_adapter.js";
import { captureP30Rebuild, applyP30Rebuild, usesMixedReplay, applyMixedReplay, mixedStepLimit, trackJournalWasm, resetP30Order } from "./phase30_adapter.js";

export function paramValueToF64(paramSpec, value) {
  if (paramSpec.type === "bool") return value ? 1 : 0;
  if (paramSpec.type === "enum") {
    if (typeof value === "number") return value;
    const opt = (paramSpec.options || []).find((o) => o.value === value);
    return opt ? opt.index : 0;
  }
  return Number(value);
}

export const HISTORY_CAP = 240;
/** Pro-Provinz-Metriken im kompakten Ringpuffer (Chunk 65). */
export const PROVINCE_METRICS = ["pop", "gdp", "foodPrice", "prosperity", "unrest"];
/** Obergrenze für das Vorspulen beim Wiederherstellen eines Szenarios (Schutz gegen Endlosschleifen). */
export const FAST_FORWARD_MAX_TICKS = 20000;


// ------------------------------------------------ Chunk 67: Phase-2 Gesetze, Diplomatie, Provinz-Details
/** Fünf Staatsgesetze (law_category 0..4) mit je drei Werten (law_value 0..2). */
export const LAW_CATEGORIES = [
  { id: 0, key: "tax_regime", values: [{ code: 0, key: "low" }, { code: 1, key: "balanced" }, { code: 2, key: "high" }] },
  { id: 1, key: "trade_policy", values: [{ code: 0, key: "free_trade" }, { code: 1, key: "moderate" }, { code: 2, key: "protectionist" }] },
  { id: 2, key: "land_guild_law", values: [{ code: 0, key: "feudal_estates" }, { code: 1, key: "free_guilds" }, { code: 2, key: "open_charters" }] },
  { id: 3, key: "conscription", values: [{ code: 0, key: "professional" }, { code: 1, key: "militia" }, { code: 2, key: "conscription" }] },
  { id: 4, key: "religious_academic_freedom", values: [{ code: 0, key: "orthodoxy" }, { code: 1, key: "guild_schools" }, { code: 2, key: "open_academies" }] },
];
/** Diplomatie-Aktionen (action_code 0..9) für sim_set_diplomacy. */
export const DIPLOMACY_ACTIONS = {
  DECLARE_WAR: 0, MAKE_PEACE: 1, FORM_ALLIANCE: 2, BREAK_ALLIANCE: 3, SIGN_TRADE_PACT: 4,
  CANCEL_TRADE_PACT: 5, SIGN_NAP: 6, CANCEL_NAP: 7, IMPOSE_EMBARGO: 8, LIFT_EMBARGO: 9,
};
export const DIPLOMACY_ACTION_NAMES = Object.keys(DIPLOMACY_ACTIONS);
export const STRATA_KEYS = ["peasants", "artisans", "merchants", "scholars", "soldiers", "elite"];
export const UNREST_FACTOR_KEYS = ["food_shortage", "tax_burden", "war_exhaustion", "cultural_friction", "religious_friction", "crisis_impact", "law_reform", "prosperity_relief"];
export const GOODS_KEYS_12 = ["food", "wood", "stone", "ore", "iron", "coal", "textiles", "tools", "ships", "luxury", "knowledge", "arms"];
/** Reform-Abklingzeit nach einem manuellen Gesetzeswechsel (Takte). */
export const LAW_REFORM_COOLDOWN = 16;
/** Stadtbezirks-Typen (Phase 3, district_type 0..5, +35 % Kosten pro vorhandener Stufe, Maximalstufe 3). */
export const DISTRICT_MAX_LEVEL = 3;
export const DISTRICT_TYPES = [
  { id: 0, key: "granary", baseCost: 60, maskBit: 1, coastalOnly: false, maxLevel: 3, costStep: 0.35 },
  { id: 1, key: "harbor", baseCost: 85, maskBit: 4, coastalOnly: true, maxLevel: 3, costStep: 0.35 },
  { id: 2, key: "manufactory", baseCost: 95, maskBit: 2, coastalOnly: false, maxLevel: 3, costStep: 0.35 },
  { id: 3, key: "marketplace", baseCost: 80, maskBit: 8, coastalOnly: false, maxLevel: 3, costStep: 0.35 },
  { id: 4, key: "fortress", baseCost: 100, maskBit: 32, coastalOnly: false, maxLevel: 3, costStep: 0.35 },
  { id: 5, key: "academy", baseCost: 110, maskBit: 16, coastalOnly: false, maxLevel: 3, costStep: 0.35 },
];
export function districtBuildCost(districtType, currentLevel = 0) {
  const spec = typeof districtType === "object" ? districtType : DISTRICT_TYPES[Number(districtType)];
  if (!spec) return 0;
  const lvl = Math.max(0, Math.floor(Number(currentLevel) || 0));
  return Math.round(spec.baseCost * (1 + (spec.costStep ?? 0.35) * lvl));
}


// Chunk 68: Krisen-Kennzeichnung je Provinz fuer die 3D-Welt (Kartenwerk Phase 2).
// hasFamine / hasPlague bleiben erhalten; crisis = 0 (keine), 1 (Hunger), 2 (Seuche; hat Vorrang, falls beides).
export function annotateProvinceCrises(snap) {
  if (!snap || !Array.isArray(snap.provinces)) return snap;
  for (const p of snap.provinces) {
    if (!p || typeof p !== "object") continue;
    const famine = Boolean(p.hasFamine ?? p.famine ?? false);
    const plague = Boolean(p.hasPlague ?? p.plague ?? false);
    p.hasFamine = famine;
    p.hasPlague = plague;
    p.crisis = plague ? 2 : (famine || p.crisis === true || p.crisis === 1 ? 1 : 0);
  }
  return snap;
}


// Chunk 79 (Phase 4): Welt-Editor-Felder fuer sim_edit_province und Sandbox-Ereignisse fuer sim_trigger_event.
export const EDIT_PROVINCE_FIELDS = Object.freeze({ elevation: 0, biome: 1, owner: 2, population: 3, fertility: 4, unrest: 5 });
export const EDIT_PROVINCE_FIELD_KEYS = Object.freeze(["elevation", "biome", "owner", "population", "fertility", "unrest"]);
export const SANDBOX_EVENTS = Object.freeze({ bumper_harvest: 0, plague_outbreak: 1, trade_boom: 2, financial_panic: 3, tech_breakthrough: 4 });
export const SANDBOX_EVENT_KEYS = Object.freeze(["bumper_harvest", "plague_outbreak", "trade_boom", "financial_panic", "tech_breakthrough"]);
/** Ereignisse 0..1 zielen auf eine Provinz, 2..4 auf eine Nation. */
export const SANDBOX_EVENT_TARGET = Object.freeze({ 0: "province", 1: "province", 2: "nation", 3: "nation", 4: "nation" });
export const FISCAL_KEYS = Object.freeze(["tax_income", "tariff_income", "army_upkeep", "admin_upkeep", "infra_upkeep", "debt_interest", "net_balance"]);
export const FACTION_KEYS = Object.freeze(["agrarian", "mercantile", "military", "scholars"]);
export const FACTION_ACTIONS = Object.freeze({ subsidize: 0, charter: 1, crackdown: 2 });
// ------------------------------------------------------------- Chunk 96: Phase 7 Jahreszeiten, Klima, Handelspolitik & Monumente
export const SEASON_KEYS = Object.freeze(["spring", "summer", "autumn", "winter"]);
export const SEASON_EFFECTS = Object.freeze([
  Object.freeze({ agriculture: 1.0, sea_trade: 1.0 }),
  Object.freeze({ agriculture: 1.05, sea_trade: 1.0 }),
  Object.freeze({ agriculture: 1.12, sea_trade: 1.0 }),
  Object.freeze({ agriculture: 0.86, sea_trade: 0.85 }),
]);
export const CLIMATE_EVENT_KEYS = Object.freeze(["drought", "storm_surge", "cold_snap", "bumper_harvest"]);
export const TRADE_POLICY_KEYS = Object.freeze(["standard", "free_trade", "embargo"]);
export const MONUMENT_KEYS = Object.freeze(["grand_library", "great_harbor", "citadel", "power_works"]);
export const MONUMENT_COSTS = Object.freeze({ grand_library: 480, great_harbor: 520, citadel: 560, power_works: 620 });
export const MONUMENT_BUILD_TICKS = 10;
export const MONUMENT_MAX_PER_NATION = 4;

const fin = (v, d = 0) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : d);

/**
 * Phase-4-Metriken mit sicheren Fallbacks normalisieren (rein additiv, bestehende Felder bleiben):
 * trade_flows[] (max. 32), je Nation exports_value/imports_value/trade_balance/top_shortages/fiscal{7 Felder}.
 */
export function normalizePhase4Metrics(metrics) {
  if (!metrics || typeof metrics !== "object") return metrics;
  const rawFlows = Array.isArray(metrics.trade_flows) ? metrics.trade_flows : [];
  metrics.trade_flows = rawFlows.filter((f) => f && typeof f === "object").map((f) => ({
    ...f,
    from_nation: Math.trunc(fin(f.from_nation, -1)),
    to_nation: Math.trunc(fin(f.to_nation, -1)),
    from_prov: Math.trunc(fin(f.from_prov, -1)),
    to_prov: Math.trunc(fin(f.to_prov, -1)),
    good_id: Math.trunc(fin(f.good_id, 0)),
    volume: fin(f.volume),
    value: fin(f.value),
    tariff_revenue: fin(f.tariff_revenue),
    sea_route: Boolean(f.sea_route),
  }));
  metrics.phase4 = Boolean(Array.isArray(rawFlows));
  if (Array.isArray(metrics.nations_summary)) {
    for (const n of metrics.nations_summary) {
      if (!n || typeof n !== "object") continue;
      n.exports_value = fin(n.exports_value);
      n.imports_value = fin(n.imports_value);
      n.trade_balance = n.trade_balance !== undefined && n.trade_balance !== null && Number.isFinite(Number(n.trade_balance))
        ? Number(n.trade_balance) : n.exports_value - n.imports_value;
      n.top_shortages = Array.isArray(n.top_shortages)
        ? n.top_shortages.map((g) => Math.trunc(Number(g))).filter((g) => Number.isInteger(g) && g >= 0 && g < 12).slice(0, 3)
        : [];
      const f = n.fiscal && typeof n.fiscal === "object" ? n.fiscal : {};
      const fiscal = {};
      for (const k of FISCAL_KEYS) fiscal[k] = fin(f[k]);
      if (!Number.isFinite(Number(f.net_balance))) {
        fiscal.net_balance = fiscal.tax_income + fiscal.tariff_income - fiscal.army_upkeep - fiscal.admin_upkeep - fiscal.infra_upkeep - fiscal.debt_interest;
      }
      n.fiscal = fiscal;
    }
  }
  return metrics;
}

export class SimAdapter {
  get wasm() { return this._wasmExports ?? null; }
  set wasm(value) { this._wasmExports = value ? trackJournalWasm(this, value) : value; }

  constructor(schema) {
    this.schema = schema;
    this.paramByKey = new Map(schema.parameters.map((p) => [p.key, p]));
    this.params = {};
    for (const p of schema.parameters) {
      this.params[p.key] = p.default;
    }
    this.mode = "uninitialized";
    this.wasm = null;
    this.handle = 0;
    this.lastStepMs = 0;
    this.history = [];
    this.worldRevision = 0; // zählt Welt-Neuerzeugungen (WASM-Rebuild / Seed-Wechsel)
    this.seedInUse = null;
    this.provHistory = null; // kompakter Ringpuffer: Float32Array je Metrik, Layout [slot * provCount + provId]
    this.recording = true;  // false während des Vorspulens ohne Aufzeichnung
    this.snapshot = null;
    this.metrics = null;
    this.lastProvinceDetail = null;
    this._listeners = new Set();
  }

  /** Registriert einen Listener für Zustandsänderungen (Rückgabe = Abmeldefunktion). */
  onChange(cb) {
    if (typeof cb !== "function") return () => {};
    this._listeners.add(cb);
    return () => this._listeners.delete(cb);
  }

  _notify(event) {
    for (const cb of this._listeners) {
      try { cb(event, this); } catch { /* Listener-Fehler isolieren */ }
    }
  }

  async init(wasmUrl = "../wasm/inselkronik_sim.wasm") {
    try {
      const resp = await fetch(wasmUrl);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const bytes = await resp.arrayBuffer();
      const module = await WebAssembly.compile(bytes);
      this._wasmModule = module;
      this._wasmUrl = wasmUrl;
      const instance = await WebAssembly.instantiate(module, {});
      this.wasm = instance.exports;
      this.mode = "wasm";
      const seed = BigInt(Math.max(1, Math.round(Number(this.params["world.seed"]) || 42001)));
      this.handle = this.wasm.sim_create(seed);
      this.seedInUse = Number(seed);
      this._pushAllParams();
      this.wasm.sim_rebuild_world(this.handle);
      this._readState();
      this._recordHistory();
      return this.mode;
    } catch (err) {
      console.warn("WASM unavailable, falling back to built-in JS preview engine:", err);
      this.mode = "fallback";
      this._initFallback();
      return this.mode;
    }
  }

  _pushAllParams() {
    if (this.mode !== "wasm") return;
    for (const p of this.schema.parameters) {
      const val = paramValueToF64(p, this.params[p.key]);
      this.wasm.sim_set_param_f64(this.handle, p.id, val);
    }
  }

  setParam(key, value) {
    const spec = this.paramByKey.get(key);
    if (!spec) return false;
    this.params[key] = value;
    if (this.mode === "wasm") {
      const f64 = paramValueToF64(spec, value);
      this.wasm.sim_set_param_f64(this.handle, spec.id, f64);
    }
    return spec.group === "world";
  }

  applyParams(paramMap, rebuild = true) {
    for (const [k, v] of Object.entries(paramMap)) {
      if (this.paramByKey.has(k)) {
        this.setParam(k, v);
      }
    }
    if (rebuild) this.rebuildWorld();
  }

  currentSeed() {
    return Math.max(1, Math.round(Number(this.params["world.seed"]) || 42001));
  }

  /**
   * Erzeugt die Welt neu. Bei geändertem Seed wird die WASM-Instanz sauber neu erzeugt
   * (sim_destroy + sim_create), damit der Seed garantiert deterministisch greift;
   * ansonsten wird sim_rebuild_world auf dem bestehenden Handle verwendet.
   */
  rebuildWorld() {
    this.history = [];
    this.provHistory = null;
    this._tradeJournal = [];
    this.worldRevision += 1;
    if (this.mode === "wasm") {
      const t0 = performance.now();
      const p26 = captureP26Rebuild(this);
      const p27 = captureP27Rebuild(this);
      const p28 = captureP28Rebuild(this);
      const p30 = captureP30Rebuild(this);
      resetP30Order(this);
      const seed = this.currentSeed();
      if (this.seedInUse !== null && seed !== this.seedInUse && this.handle) {
        this.wasm.sim_destroy(this.handle);
        this.handle = this.wasm.sim_create(BigInt(seed));
      }
      this.seedInUse = seed;
      this._pushAllParams();
      this.wasm.sim_rebuild_world(this.handle);
      applyP26Rebuild(this, p26);
      applyP27Rebuild(this, p27);
      applyP28Rebuild(this, p28);
      applyP30Rebuild(this, p30);
      this.lastStepMs = performance.now() - t0;
      this._readState();
      if (this._p26Import) { if (!applyMixedReplay(this)) { applyP26Replay(this); applyTradeReplay(this); applyP27Replay(this); applyP28Replay(this); } this._readState(); }
      this._recordHistory();
    } else {
      this._initFallback();
    }
    return this.snapshot;
  }

  step(ticks = 1) {
    const t0 = performance.now();
    if (this.mode === "wasm") {
      if (usesMixedReplay(this)) {
        let left = ticks;
        while (left > 0) {
          const n = mixedStepLimit(this, left);
          this.wasm.sim_step(this.handle, n);
          this._readState();
          applyMixedReplay(this);
          left -= n;
        }
        if (ticks === 0) applyMixedReplay(this);
        this._readState();
      } else if (this._p26Import && (this._p26Import.journal.length || this._p26Import.tradeJournal?.length || this._p26Import.p27?.journal.length || this._p26Import.p28?.journal.length)) {
        let left = ticks;
        while (left > 0) {
          const n = p28StepLimit(this, p27StepLimit(this, tradeStepLimit(this, p26StepLimit(this, left))));
          this.wasm.sim_step(this.handle, n);
          this._readState();
          applyP26Replay(this);
          applyP27Replay(this);
          applyP28Replay(this);
          applyTradeReplay(this);
          left -= n;
        }
        this._readState();
      } else {
        this.wasm.sim_step(this.handle, ticks);
        this._readState();
      }
    } else {
      this._stepFallback(ticks);
    }
    this.lastStepMs = (performance.now() - t0) / Math.max(1, ticks);
    this._recordHistory();
    return this.snapshot;
  }

  // ------------------------------------------------ Pro-Provinz-Zeitreihen (Chunk 65)
  _ensureProvHistory(provCount) {
    const ph = this.provHistory;
    if (ph && ph.provCount === provCount) return ph;
    const cols = {};
    for (const m of PROVINCE_METRICS) cols[m] = new Float32Array(provCount * HISTORY_CAP);
    this.provHistory = { provCount, cols, ticks: new Int32Array(HISTORY_CAP), years: new Int32Array(HISTORY_CAP), start: 0, count: 0 };
    return this.provHistory;
  }

  _recordProvinceHistory() {
    const s = this.snapshot;
    const provs = s.provinces || [];
    if (!provs.length) return;
    const ph = this._ensureProvHistory(provs.length);
    if (ph.count > 0) {
      const lastSlot = (ph.start + ph.count - 1) % HISTORY_CAP;
      if (ph.ticks[lastSlot] === s.tick) return;
    }
    let slot;
    if (ph.count < HISTORY_CAP) {
      slot = (ph.start + ph.count) % HISTORY_CAP;
      ph.count++;
    } else {
      slot = ph.start;
      ph.start = (ph.start + 1) % HISTORY_CAP;
    }
    ph.ticks[slot] = s.tick;
    ph.years[slot] = s.year;
    const base = slot * ph.provCount;
    for (let i = 0; i < provs.length; i++) {
      const p = provs[i];
      for (const m of PROVINCE_METRICS) ph.cols[m][base + i] = Number(p[m]) || 0;
    }
  }

  _provSlots() {
    const ph = this.provHistory;
    if (!ph) return [];
    const out = [];
    for (let k = 0; k < ph.count; k++) out.push((ph.start + k) % HISTORY_CAP);
    return out;
  }

  /** Zeitreihe einer Provinz: { ticks, years, pop, gdp, foodPrice, prosperity, unrest }. */
  getProvinceHistory(provId) {
    const ph = this.provHistory;
    const out = { ticks: [], years: [] };
    for (const m of PROVINCE_METRICS) out[m] = [];
    if (!ph || !(provId >= 0) || provId >= ph.provCount) return out;
    for (const slot of this._provSlots()) {
      out.ticks.push(ph.ticks[slot]);
      out.years.push(ph.years[slot]);
      for (const m of PROVINCE_METRICS) out[m].push(ph.cols[m][slot * ph.provCount + provId]);
    }
    return out;
  }

  provinceHistoryLength() {
    return this.provHistory ? this.provHistory.count : 0;
  }

  /** Serialisierbare Zeitreihen-Historie für den Szenario-Export. */
  exportTimeseriesHistory() {
    const round = (v, d = 6) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : 0);
    const entries = this.history.map((h) => ({
      tick: h.tick, year: h.year,
      pop: round(h.pop, 2), gdp: round(h.gdp, 2), trade: round(h.trade, 2),
      gini: round(h.gini), unrest: round(h.unrest), foodPrice: round(h.foodPrice), priceIndex: round(h.priceIndex),
      nations: Object.fromEntries(Object.entries(h.nations || {}).map(([id, n]) => [id, {
        pop: round(n.pop, 2), gdp: round(n.gdp, 2), gini: round(n.gini), inflation: round(n.inflation),
        unrest: round(n.unrest), foodPrice: round(n.foodPrice), trade: round(n.trade, 2),
      }])),
    }));
    const ph = this.provHistory;
    const slots = this._provSlots();
    const provinces = ph ? {
      prov_count: ph.provCount,
      metrics: [...PROVINCE_METRICS],
      ticks: slots.map((sl) => ph.ticks[sl]),
      years: slots.map((sl) => ph.years[sl]),
      // values[metric][sample][provId] — kompakt gerundet
      values: Object.fromEntries(PROVINCE_METRICS.map((m) => [m, slots.map((sl) => {
        const base = sl * ph.provCount;
        const row = new Array(ph.provCount);
        for (let i = 0; i < ph.provCount; i++) row[i] = round(ph.cols[m][base + i], m === "pop" || m === "gdp" ? 1 : 4);
        return row;
      })])),
    } : null;
    return {
      version: 1,
      capacity: HISTORY_CAP,
      world_revision: this.worldRevision,
      tick: this.snapshot ? this.snapshot.tick : 0,
      entries,
      provinces,
    };
  }

  /**
   * Übernimmt eine exportierte Zeitreihen-Historie. Liefert true, wenn mindestens die Welt-/Nationen-
   * Einträge übernommen wurden. Provinzdaten werden nur übernommen, wenn die Provinzzahl passt.
   */
  restoreTimeseriesHistory(data) {
    if (!data || typeof data !== "object" || !Array.isArray(data.entries)) return false;
    const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const entries = data.entries
      .filter((h) => h && Number.isFinite(Number(h.tick)))
      .map((h) => {
        const nations = {};
        for (const [id, n] of Object.entries(h.nations || {})) {
          if (!n || typeof n !== "object") continue;
          nations[id] = { pop: num(n.pop), gdp: num(n.gdp), gini: num(n.gini), inflation: num(n.inflation), unrest: num(n.unrest), foodPrice: num(n.foodPrice), trade: num(n.trade) };
        }
        return {
          tick: num(h.tick), year: num(h.year), pop: num(h.pop), gdp: num(h.gdp), trade: num(h.trade),
          gini: num(h.gini), unrest: num(h.unrest), foodPrice: num(h.foodPrice), priceIndex: num(h.priceIndex), nations,
        };
      })
      .sort((a, b) => a.tick - b.tick);
    // Doppelte Takte entfernen
    const dedup = [];
    for (const e of entries) { if (!dedup.length || dedup[dedup.length - 1].tick !== e.tick) dedup.push(e); }
    if (!dedup.length) return false;
    this.history = dedup.slice(-HISTORY_CAP);

    const pr = data.provinces;
    const provCount = this.snapshot?.provinces?.length || 0;
    if (pr && Array.isArray(pr.ticks) && pr.values && Number(pr.prov_count) === provCount && provCount > 0) {
      this.provHistory = null;
      const ph = this._ensureProvHistory(provCount);
      const n = Math.min(pr.ticks.length, HISTORY_CAP);
      const off = pr.ticks.length - n;
      for (let k = 0; k < n; k++) {
        ph.ticks[k] = num(pr.ticks[off + k]);
        ph.years[k] = num(pr.years?.[off + k]);
        for (const m of PROVINCE_METRICS) {
          const row = pr.values[m]?.[off + k];
          if (!Array.isArray(row)) continue;
          const base = k * provCount;
          for (let i = 0; i < provCount; i++) ph.cols[m][base + i] = num(row[i]);
        }
      }
      ph.start = 0;
      ph.count = n;
    }
    return true;
  }

  /**
   * Spult die Simulation bis zum Zieltakt vor (in Blöcken, mit Schutzlimit).
   * opts: { record: bool, batch: number, budgetMs: number, maxTicks: number }
   * Ohne Aufzeichnung wird nur der Endzustand erfasst. Liefert Promise<{ tick, reached, steps }> .
   */
  async fastForwardTo(targetTick, opts = {}) {
    const record = opts.record ?? true;
    const batch = Math.max(1, opts.batch ?? 4);
    const budgetMs = opts.budgetMs ?? 12;
    const maxTicks = opts.maxTicks ?? FAST_FORWARD_MAX_TICKS;
    const target = Math.max(0, Math.floor(Number(targetTick) || 0));
    const startTick = this.snapshot ? this.snapshot.tick : 0;
    const limit = Math.min(target, startTick + maxTicks);
    let steps = 0;
    const prevRecording = this.recording;
    this.recording = record;
    try {
      let sliceStart = performance.now();
      while (this.snapshot && this.snapshot.tick < limit) {
        const remaining = limit - this.snapshot.tick;
        const n = record ? 1 : Math.min(batch, remaining);
        const before = this.snapshot.tick;
        this.step(n);
        steps += n;
        if (this.snapshot.tick <= before) break; // kein Fortschritt -> Abbruch
        if (performance.now() - sliceStart > budgetMs) {
          await new Promise((r) => setTimeout(r, 0));
          sliceStart = performance.now();
        }
      }
    } finally {
      this.recording = prevRecording;
    }
    if (!record) this._recordHistory();
    const tick = this.snapshot ? this.snapshot.tick : 0;
    return { tick, reached: tick >= target, steps };
  }


  // ------------------------------------------------ Chunk 67: Phase-2 Eingriffe (Gesetze, Diplomatie) & Provinz-Details
  _nationCount() {
    return this.snapshot?.nations?.length || this.metrics?.nations_summary?.length || 0;
  }

  _ensureFallbackPhase2() {
    if (this._fb2 && this._fb2.revision === this.worldRevision) return this._fb2;
    const n = this._nationCount();
    const laws = [];
    for (let i = 0; i < n; i++) {
      const l = {}, cd = {};
      for (const c of LAW_CATEGORIES) { l[c.key] = { value: 1, code: c.values[1].key }; cd[c.key] = 0; }
      laws.push({ laws: l, law_cooldowns: cd });
    }
    const relations = Array.from({ length: n }, () => new Array(n).fill(0));
    this._fb2 = { revision: this.worldRevision, laws, diplomacy: { relations, alliances: [], wars: [], trade_pacts: [], non_aggression_pacts: [], embargoes: [] }, lastTick: this.snapshot?.tick ?? 0 };
    this._augmentFallbackMetrics();
    return this._fb2;
  }

  _fbTickCooldowns() {
    const fb = this._fb2;
    if (!fb) return;
    const tick = this.snapshot?.tick ?? 0;
    const dt = Math.max(0, tick - fb.lastTick);
    fb.lastTick = tick;
    if (!dt) return;
    for (const l of fb.laws) for (const k of Object.keys(l.law_cooldowns)) l.law_cooldowns[k] = Math.max(0, l.law_cooldowns[k] - dt);
    for (const p of fb.diplomacy.non_aggression_pacts) p.remaining_ticks = Math.max(0, p.remaining_ticks - dt);
    fb.diplomacy.non_aggression_pacts = fb.diplomacy.non_aggression_pacts.filter((p) => p.remaining_ticks > 0);
  }

  /** Ergänzt die Fallback-Metriken um Phase-2-Felder (nur im Fallback-Modus). */
  _augmentFallbackMetrics() {
    if (this.mode !== "fallback" || !this.metrics || !this._fb2) return;
    this._fbTickCooldowns();
    const fb = this._fb2;
    const m = this.metrics;
    m.nations_summary = (m.nations_summary || []).map((n, i) => ({ ...n, ...(fb.laws[n.id ?? i] || {}) , tech_count: 0, tech_mask: 0, unlocked_techs: [], current_research: { tech_id: 0, key: "agriculture", progress: 0, cost: 60, pct: 0 } }));
    const gb = {};
    for (const g of GOODS_KEYS_12) { const p = Number(m.avg_prices?.[g]) || 1; gb[g] = { supply: 0, demand: 0, production: 0, consumption: 0, stockpile: 0, avg_price: p, min_price: p, max_price: p, trade_volume: 0 }; }
    m.goods_balance = gb;
    m.diplomacy = JSON.parse(JSON.stringify(fb.diplomacy));
    m.tech_catalog = [];
  }

  _hasPhase2Export(name) {
    return this.mode === "wasm" && this.wasm && typeof this.wasm[name] === "function";
  }

  /**
   * Setzt ein Staatsgesetz einer Nation. Rückgabe wie die WASM-ABI:
   * 0 = OK, -1 = ungültiges Handle/Export, -2 = ungültige Nation, -3 = ungültige Kategorie, -4 = ungültiger Wert, -5 = Abklingzeit aktiv.
   */
  setNationLaw(nationId, lawCategory, lawValue) {
    const nid = Number(nationId), cat = Number(lawCategory), val = Number(lawValue);
    if (this.mode === "wasm") {
      if (!this._hasPhase2Export("sim_set_nation_law") || !this.handle) return -1;
      let rc;
      try { rc = this.wasm.sim_set_nation_law(this.handle, nid >>> 0, cat >>> 0, val >>> 0); } catch { return -1; }
      if (rc === 0) {
        this._readState();
        this._notify({ type: "law", nationId: nid, lawCategory: cat, lawValue: val });
      }
      return rc;
    }
    if (this.mode !== "fallback") return -1;
    const fb = this._ensureFallbackPhase2();
    if (!Number.isInteger(nid) || nid < 0 || nid >= this._nationCount()) return -2;
    if (!Number.isInteger(cat) || cat < 0 || cat >= LAW_CATEGORIES.length) return -3;
    if (!Number.isInteger(val) || val < 0 || val > 2) return -4;
    const c = LAW_CATEGORIES[cat];
    this._fbTickCooldowns();
    if ((fb.laws[nid].law_cooldowns[c.key] || 0) > 0) return -5;
    fb.laws[nid].laws[c.key] = { value: val, code: c.values[val].key };
    fb.laws[nid].law_cooldowns[c.key] = LAW_REFORM_COOLDOWN;
    this._augmentFallbackMetrics();
    this._notify({ type: "law", nationId: nid, lawCategory: cat, lawValue: val });
    return 0;
  }

  /**
   * Baut oder erweitert einen Stadtbezirk in einer Provinz (Phase 3 WASM-ABI sim_build_district).
   * Rückgabe: 0 = OK, -1 = ungültiges Handle/Export, -2 = ungültige Provinz, -3 = ungültiger Typ,
   * -4 = Schatzkammer zu niedrig, -5 = Maximalstufe/Slotlimit erreicht, -6 = Hafen erfordert Küstenprovinz.
   */
  buildDistrict(provinceId, districtType) {
    const pid = Number(provinceId), dt = Number(districtType);
    if (this.mode === "wasm") {
      if (!this._hasPhase2Export("sim_build_district") || !this.handle) return -1;
      let rc;
      try { rc = this.wasm.sim_build_district(this.handle, pid >>> 0, dt >>> 0); } catch { return -1; }
      if (rc === 0) {
        this._readState();
        const detail = this.getProvinceDetail(pid);
        this.lastProvinceDetail = detail;
        this._notify({ type: "district", provinceId: pid, districtType: dt, detail });
      }
      return rc;
    }
    if (this.mode !== "fallback") return -1;
    const provs = this.snapshot?.provinces || [];
    if (!Number.isInteger(pid) || pid < 0 || pid >= provs.length) return -2;
    const spec = DISTRICT_TYPES[dt];
    if (!Number.isInteger(dt) || !spec) return -3;
    const p = provs[pid];
    const owner = Number(p.owner);
    const ns = (this.metrics?.nations_summary || []).find((n) => n.id === owner);
    const snapNat = (this.snapshot?.nations || []).find((n) => n.id === owner);
    if (!ns && !snapNat) return -2;
    if (spec.coastalOnly && !p.isCoastal) return -6;
    const fb = this._ensureFallbackPhase2();
    if (!fb.districts) fb.districts = {};
    if (!fb.districts[pid]) {
      fb.districts[pid] = { granary: 0, harbor: 0, manufactory: 0, marketplace: 0, fortress: 0, academy: 0 };
    }
    const d = fb.districts[pid];
    const curLvl = d[spec.key] || 0;
    const total = DISTRICT_TYPES.reduce((a, t) => a + (d[t.key] || 0), 0);
    const maxSlots = Math.min(12, 4 + (p.cityLevel || 0));
    if (curLvl >= spec.maxLevel || total >= maxSlots) return -5;
    const cost = districtBuildCost(spec, curLvl);
    const treasury = Number(ns ? ns.treasury : snapNat.treasury) || 0;
    if (treasury < cost) return -4;
    if (ns) ns.treasury = treasury - cost;
    if (snapNat) snapNat.treasury = treasury - cost;
    d[spec.key] = curLvl + 1;
    const detail = this.getProvinceDetail(pid);
    this.lastProvinceDetail = detail;
    this._notify({ type: "district", provinceId: pid, districtType: dt, detail });
    return 0;
  }

  /**
   * Führt eine diplomatische Aktion zwischen zwei Nationen aus (action_code 0..9).
   * Rückgabe: 0 = OK, -1 = ungültiges Handle/Export, -2 = ungültiges Nationenpaar, -3 = ungültiger Code.
   */
  setDiplomacy(nationA, nationB, actionCode) {
    const a = Number(nationA), b = Number(nationB), act = Number(actionCode);
    if (this.mode === "wasm") {
      if (!this._hasPhase2Export("sim_set_diplomacy") || !this.handle) return -1;
      let rc;
      try { rc = this.wasm.sim_set_diplomacy(this.handle, a >>> 0, b >>> 0, act >>> 0); } catch { return -1; }
      if (rc === 0) this._readState();
      return rc;
    }
    if (this.mode !== "fallback") return -1;
    const fb = this._ensureFallbackPhase2();
    const n = this._nationCount();
    if (![a, b].every((x) => Number.isInteger(x) && x >= 0 && x < n) || a === b) return -2;
    if (!Number.isInteger(act) || act < 0 || act > 9) return -3;
    const d = fb.diplomacy;
    const same = (p) => (p.nation_a === a && p.nation_b === b) || (p.nation_a === b && p.nation_b === a);
    const has = (list) => list.some(same);
    const drop = (list) => list.filter((p) => !same(p));
    const pair = { nation_a: Math.min(a, b), nation_b: Math.max(a, b) };
    const rel = (v) => { d.relations[a][b] = v; d.relations[b][a] = v; };
    switch (act) {
      case 0: d.alliances = drop(d.alliances); d.trade_pacts = drop(d.trade_pacts); d.non_aggression_pacts = drop(d.non_aggression_pacts); if (!has(d.wars)) d.wars.push({ nation_a: a, nation_b: b, warscore: 0, war_exhaustion_a: 0, war_exhaustion_b: 0, duration_ticks: 0 }); rel(-40); break;
      case 1: d.wars = drop(d.wars); rel(-10); break;
      case 2: d.wars = drop(d.wars); d.embargoes = drop(d.embargoes); if (!has(d.alliances)) d.alliances.push({ ...pair }); rel(55); break;
      case 3: d.alliances = drop(d.alliances); break;
      case 4: d.embargoes = drop(d.embargoes); if (!has(d.trade_pacts)) d.trade_pacts.push({ ...pair }); break;
      case 5: d.trade_pacts = drop(d.trade_pacts); break;
      case 6: d.non_aggression_pacts = drop(d.non_aggression_pacts); d.non_aggression_pacts.push({ ...pair, remaining_ticks: 40 }); break;
      case 7: d.non_aggression_pacts = drop(d.non_aggression_pacts); break;
      case 8: d.trade_pacts = drop(d.trade_pacts); d.alliances = drop(d.alliances); if (!has(d.embargoes)) d.embargoes.push({ ...pair }); rel(-35); break;
      case 9: d.embargoes = drop(d.embargoes); break;
    }
    this._augmentFallbackMetrics();
    return 0;
  }

  /**
   * Provinz-Detail (Schichten, Kulturen, Religionen, Unruhe-Treiber, lokale Gütermärkte) als Objekt.
   * Liefert null bei ungültiger ID; im Fallback-Modus ein synthetisches Detailobjekt.
   */
  getProvinceDetail(provinceId) {
    const pid = Number(provinceId);
    const provs = this.snapshot?.provinces || [];
    if (!Number.isInteger(pid) || pid < 0 || pid >= provs.length) return null;
    if (this.mode === "wasm") {
      if (!this._hasPhase2Export("sim_get_province_detail_json_ptr") || !this._hasPhase2Export("sim_get_province_detail_json_len")) return null;
      try {
        const ptr = this.wasm.sim_get_province_detail_json_ptr(this.handle, pid >>> 0) >>> 0;
        const len = this.wasm.sim_get_province_detail_json_len(this.handle, pid >>> 0) >>> 0;
        if (!ptr || !len) return null;
        // Speicheransicht erst nach den Aufrufen erzeugen (Speicher könnte gewachsen sein)
        const bytes = new Uint8Array(this.wasm.memory.buffer, ptr, len);
        const obj = JSON.parse(new TextDecoder("utf-8").decode(bytes));
        return obj && typeof obj === "object" ? obj : null;
      } catch {
        return null;
      }
    }
    if (this.mode !== "fallback") return null;
    return this._syntheticProvinceDetail(pid);
  }

  _syntheticProvinceDetail(pid) {
    const p = this.snapshot.provinces[pid];
    const pop = Number(p.pop) || 0;
    const shares = [0.58, 0.15, 0.09, 0.05, 0.07, 0.06];
    const strata = {};
    STRATA_KEYS.forEach((k, i) => { strata[k] = { pop: pop * shares[i], share: shares[i], income: 0.5 + i * 0.2, wealth: 0.4 + i * 0.35, satisfaction: Math.max(0, 1 - (Number(p.unrest) || 0)) }; });
    const unrest = Number(p.unrest) || 0;
    const uf = {};
    for (const k of UNREST_FACTOR_KEYS) uf[k] = 0;
    uf.prosperity_relief = -(Number(p.prosperity) || 0) * 0.01;
    const goods = {};
    for (const g of GOODS_KEYS_12) goods[g] = { price: g === "food" ? Number(p.foodPrice) || 1 : Number(this.metrics?.avg_prices?.[g]) || 1, supply: 0, demand: 0, production: 0, consumption: 0, stockpile: 0 };
    return {
      id: pid, owner: p.owner, biome: p.biome, is_coastal: Boolean(p.isCoastal), is_city: Boolean(p.hasCity), city_level: p.cityLevel || 0,
      districts_mask: 0, pop, gdp: Number(p.gdp) || 0, real_gdp: Number(p.gdp) || 0, prosperity: Number(p.prosperity) || 0, unrest, famine: Boolean(p.hasFamine), plague: Boolean(p.hasPlague),
      districts: (() => {
        const d = this._fb2?.districts?.[pid] || { granary: 0, harbor: 0, manufactory: 0, marketplace: 0, fortress: 0, academy: 0 };
        const total = DISTRICT_TYPES.reduce((a, t) => a + (d[t.key] || 0), 0);
        const mask = DISTRICT_TYPES.reduce((a, t) => a | ((d[t.key] || 0) > 0 ? t.maskBit : 0), 0);
        return {
          ...d, total, max_slots: Math.min(12, 4 + (p.cityLevel || 0)), mask,
          bonuses: {
            food_prod: 1 + 0.14 * d.granary, ship_prod: 1 + 0.85 * d.harbor, industry_prod: 1 + 0.15 * d.manufactory,
            trade_tax: 1 + 0.16 * d.marketplace, defense: 1 + 0.30 * d.fortress, research: 1 + 0.25 * d.academy,
          },
        };
      })(),
      famine_ticks: 0, plague_ticks: 0, infrastructure: 0, soil_health: 0.85, forest_cover: 0.55, strata,
      cultures: [{ id: Number(p.cultureId) || 0, share: 1 }], religions: [{ id: p.owner, share: 1 }], unrest_factors: uf, goods, synthetic: true,
    };
  }


  // ------------------------------------------------------------- Chunk 79: Phase 4 Welt-Editor & Sandbox-Ereignisse
  hasPhase4() {
    return this._hasPhase2Export("sim_edit_province") && this._hasPhase2Export("sim_trigger_event");
  }

  /**
   * Bearbeitet eine Provinz im laufenden Zustand (Phase-4-ABI sim_edit_province).
   * field: 0..5 oder "elevation" | "biome" | "owner" | "population" | "fertility" | "unrest".
   * owner: -1 = unbesessen, sonst 0..nations-1. Bei Erfolg werden Snapshot und Metriken neu gelesen.
   * Rueckgabe: 0 = OK, -1 = ungueltiges Handle/Export, -2 = ungueltige Provinz, -3 = ungueltiges Feld, -4 = ungueltiger Wert.
   */
  editProvince(provinceId, field, value) {
    const pid = Number(provinceId);
    const f = typeof field === "string" && field in EDIT_PROVINCE_FIELDS ? EDIT_PROVINCE_FIELDS[field] : Number(field);
    const v = typeof value === "boolean" ? Number(value) : Number(value);
    if (!Number.isInteger(f) || f < 0 || f > 5) return -3;
    if (this.mode === "wasm") {
      if (!this._hasPhase2Export("sim_edit_province") || !this.handle) return -1;
      if (!Number.isInteger(pid) || pid < 0) return -2;
      if (!Number.isFinite(v)) return -4;
      let rc;
      try { rc = this.wasm.sim_edit_province(this.handle, pid >>> 0, f >>> 0, v); } catch { return -1; }
      if (rc === 0) {
        this._readState();
        const detail = this.getProvinceDetail(pid);
        this.lastProvinceDetail = detail;
        this._notify({ type: "edit", provinceId: pid, field: f, fieldKey: EDIT_PROVINCE_FIELD_KEYS[f], value: v, detail });
      }
      return rc;
    }
    if (this.mode !== "fallback") return -1;
    const provs = this.snapshot?.provinces || [];
    if (!Number.isInteger(pid) || pid < 0 || pid >= provs.length) return -2;
    if (!Number.isFinite(v)) return -4;
    const p = provs[pid];
    const clamp01 = (x) => Math.min(1, Math.max(0, x));
    switch (f) {
      case 0: p.elevation = clamp01(v); break;
      case 1: if (!Number.isInteger(v) || v < 0 || v > 10) return -4; p.biome = v; break;
      case 2: {
        const n = this._nationCount();
        if (!Number.isInteger(v) || v < -1 || v >= n) return -4;
        p.owner = v < 0 ? 65535 : v; break;
      }
      case 3: if (v < 0) return -4; p.pop = Math.min(1e9, v); break;
      case 4: p.fertility = clamp01(v); break;
      case 5: p.unrest = clamp01(v); break;
    }
    this._fbEdits = this._fbEdits || {};
    this._fbEdits[pid] = { ...(this._fbEdits[pid] || {}), elevation: p.elevation, fertility: p.fertility };
    this._notify({ type: "edit", provinceId: pid, field: f, fieldKey: EDIT_PROVINCE_FIELD_KEYS[f], value: v });
    return 0;
  }

  /**
   * Loest ein deterministisches Sandbox-Ereignis aus (Phase-4-ABI sim_trigger_event).
   * eventType: 0..4 oder "bumper_harvest" | "plague_outbreak" | "trade_boom" | "financial_panic" | "tech_breakthrough".
   * targetId: Provinz (0, 1) bzw. Nation (2, 3, 4).
   * Rueckgabe: 0 = OK, -1 = ungueltiges Handle/Export, -2 = ungueltiger Ereignistyp, -3 = ungueltiges Ziel.
   */
  triggerEvent(eventType, targetId) {
    const et = typeof eventType === "string" && eventType in SANDBOX_EVENTS ? SANDBOX_EVENTS[eventType] : Number(eventType);
    const tid = Number(targetId);
    if (!Number.isInteger(et) || et < 0 || et > 4) return -2;
    if (this.mode === "wasm") {
      if (!this._hasPhase2Export("sim_trigger_event") || !this.handle) return -1;
      if (!Number.isInteger(tid) || tid < 0) return -3;
      let rc;
      try { rc = this.wasm.sim_trigger_event(this.handle, et >>> 0, tid >>> 0); } catch { return -1; }
      if (rc === 0) {
        this._readState();
        this._notify({ type: "sandbox_event", eventType: et, eventKey: SANDBOX_EVENT_KEYS[et], targetId: tid });
      }
      return rc;
    }
    if (this.mode !== "fallback") return -1;
    const limit = SANDBOX_EVENT_TARGET[et] === "province" ? (this.snapshot?.provinces || []).length : this._nationCount();
    if (!Number.isInteger(tid) || tid < 0 || tid >= limit) return -3;
    this._notify({ type: "sandbox_event", eventType: et, eventKey: SANDBOX_EVENT_KEYS[et], targetId: tid });
    return 0;
  }

  /** Alle 6 Editor-Felder einer Provinz: Snapshot + province_detail (elevation, fertility). */
  getProvinceEditState(provinceId) {
    const pid = Number(provinceId);
    const p = this.snapshot?.provinces?.[pid];
    if (!p) return null;
    const d = this.getProvinceDetail(pid) || {};
    const owner = Number(p.owner);
    return {
      id: pid,
      elevation: Number.isFinite(Number(d.elevation)) ? Number(d.elevation) : (Number.isFinite(p.elevation) ? p.elevation : null),
      biome: Number(d.biome ?? p.biome),
      owner: owner === 65535 ? -1 : owner,
      population: Number(d.pop ?? p.pop) || 0,
      fertility: Number.isFinite(Number(d.fertility)) ? Number(d.fertility) : (Number.isFinite(p.fertility) ? p.fertility : null),
      unrest: Number(d.unrest ?? p.unrest) || 0,
    };
  }

  // ------------------------------------------------------------- Chunk 85: Phase 5 Seeblockaden & deterministischer Replay-Zeitstrahl
  hasPhase5() {
    return this._hasPhase2Export("sim_set_blockade")
      && this._hasPhase2Export("sim_get_history_json_ptr")
      && this._hasPhase2Export("sim_get_history_json_len");
  }

  /**
   * Verhaengt (active = true) oder hebt (active = false) eine Seeblockade der Nation attackerNation
   * gegen die Kuestenprovinz targetProvince auf (Phase-5-ABI sim_set_blockade).
   * Bei Erfolg (code === 0) werden Snapshot und Metriken neu gelesen.
   * Rueckgabe: 0 = OK, -1 = ungueltiges Handle/Export, -2 = ungueltige Nation,
   * -3 = ungueltige Provinz oder keine Kuestenprovinz, -4 = eigene/unbesessene Provinz.
   */
  setBlockade(attackerNation, targetProvince, active) {
    const a = Number(attackerNation), p = Number(targetProvince);
    const on = active === true || active === 1 || active === "1" || active === "true";
    if (this.mode !== "wasm") return -1;
    if (!this._hasPhase2Export("sim_set_blockade") || !this.handle) return -1;
    if (!Number.isInteger(a) || a < 0) return -2;
    if (!Number.isInteger(p) || p < 0) return -3;
    let rc;
    try { rc = this.wasm.sim_set_blockade(this.handle, a >>> 0, p >>> 0, on ? 1 : 0); } catch { return -1; }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "blockade", attackerNation: a, targetProvince: p, active: on });
    }
    return rc;
  }

  /** Aktive Seeblockaden (Kopie von metrics.blockades, max. 32). */
  getBlockades() {
    return (Array.isArray(this.metrics?.blockades) ? this.metrics.blockades : []).map((b) => ({ ...b }));
  }

  /**
   * Deterministische WASM-Schluesselbilder (Phase-5-ABI sim_get_history_json_ptr/len, Ringpuffer bis 256).
   * Rueckgabe: geparstes Array; leeres Array bei len === 0, ungueltigem Handle oder ohne Phase-5-Export.
   */
  getHistoryJson() {
    if (this.mode !== "wasm" || !this.handle) return [];
    if (!this._hasPhase2Export("sim_get_history_json_ptr") || !this._hasPhase2Export("sim_get_history_json_len")) return [];
    try {
      const len = this.wasm.sim_get_history_json_len(this.handle) >>> 0;
      if (len === 0) return [];
      const ptr = this.wasm.sim_get_history_json_ptr(this.handle) >>> 0;
      if (ptr === 0) return [];
      const bytes = new Uint8Array(this.wasm.memory.buffer, ptr, len).slice();
      const parsed = JSON.parse(new TextDecoder("utf-8").decode(bytes));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /** Bilaterale Handelsfluesse des letzten Takts (Kopie, max. 32). */
  getTradeFlows() {
    return (this.metrics?.trade_flows || []).map((f) => ({ ...f }));
  }

  // ------------------------------------------------------------- Chunk 91: Phase 6 Innenpolitik, Kreditmarkt & Oekologie
  hasPhase6() {
    return this._hasPhase2Export("sim_appease_faction") && this._hasPhase2Export("sim_issue_bond");
  }

  /**
   * Innenpolitische Fraktions-Aktion (Phase-6-ABI sim_appease_faction).
   * factionId: 0..3 oder "agrarian"|"mercantile"|"military"|"scholars".
   * actionKind: 0..2 oder "subsidize"|"charter"|"crackdown".
   * Rueckgabe: 0 = OK, -1 = ungueltiges Handle/Export, -2 = ungueltige Nation,
   * -3 = ungueltige Fraktion, -4 = ungueltige Aktion oder unzureichender Schatz.
   */
  appeaseFaction(nationId, factionId, actionKind) {
    const nid = Number(nationId);
    const fid = typeof factionId === "string" ? FACTION_KEYS.indexOf(factionId) : Number(factionId);
    const act = typeof actionKind === "string" ? (FACTION_ACTIONS[actionKind] ?? -1) : Number(actionKind);
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_appease_faction")) return -1;
    if (!Number.isInteger(nid) || nid < 0) return -2;
    if (!Number.isInteger(fid) || fid < 0 || fid > 3) return -3;
    if (!Number.isInteger(act) || act < 0 || act > 2) return -4;
    let rc;
    try { rc = this.wasm.sim_appease_faction(this.handle, nid >>> 0, fid >>> 0, act >>> 0); } catch { return -1; }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "faction", nationId: nid, factionId: fid, actionKind: act });
    }
    return rc;
  }

  /**
   * Staatsanleihe ausgeben (amount > 0) oder Schulden tilgen (amount < 0) (Phase-6-ABI sim_issue_bond).
   * Rueckgabe: 0 = OK, -1 = ungueltiges Handle/Export, -2 = ungueltige Nation,
   * -3 = ungueltiger Betrag (NaN/Inf/0), -4 = Kreditlimit, Schatz oder Schuld ueberschritten.
   */
  issueBond(nationId, amount) {
    const nid = Number(nationId);
    const amt = Number(amount);
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_issue_bond")) return -1;
    if (!Number.isInteger(nid) || nid < 0) return -2;
    if (!Number.isFinite(amt) || amt === 0) return -3;
    let rc;
    try { rc = this.wasm.sim_issue_bond(this.handle, nid >>> 0, amt); } catch { return -1; }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "bond", nationId: nid, amount: amt });
    }
    return rc;
  }

  /** Oekologie-Zusammenfassung aus metrics.ecology (Kopie). */
  getEcologySummary() {
    const eco = this.metrics?.ecology;
    if (!eco || typeof eco !== "object") {
      return { avg_soil_health: 1, avg_forest_cover: 1, depleted_provinces: 0, top_depleted: [] };
    }
    return {
      avg_soil_health: Number(eco.avg_soil_health) || 0,
      avg_forest_cover: Number(eco.avg_forest_cover) || 0,
      depleted_provinces: Number(eco.depleted_provinces) || 0,
      top_depleted: Array.isArray(eco.top_depleted) ? eco.top_depleted.map((d) => ({ ...d })) : [],
    };
  }

  // ------------------------------------------------------------- Chunk 96: Phase 7 (Weltarchitekt WASM)
  hasPhase7() {
    return this._hasPhase2Export("sim_set_trade_policy") && this._hasPhase2Export("sim_commission_monument");
  }

  _nationCountP7() {
    const rows = this.metrics?.nations_summary;
    if (Array.isArray(rows) && rows.length) return rows.length;
    return Array.isArray(this.snapshot?.nations) ? this.snapshot.nations.length : 0;
  }

  /**
   * Bilaterale Handelspolitik setzen (Phase-7-ABI sim_set_trade_policy).
   * policyKind: 0..2 oder "standard" | "free_trade" | "embargo".
   * Rueckgabe: { ok, code, nationA, nationB, policyKind, policy }
   * code: 0 = OK, -1 = ungueltiges Handle/Export, -2 = ungueltige oder identische Nation, -3 = ungueltige policy_kind.
   */
  setTradePolicy(nationA, nationB, policyKind) {
    const a = Number(nationA);
    const b = Number(nationB);
    const k = typeof policyKind === "string" ? TRADE_POLICY_KEYS.indexOf(policyKind) : Number(policyKind);
    const result = (code) => ({
      ok: code === 0, code, nationA: a, nationB: b, policyKind: k,
      policy: TRADE_POLICY_KEYS[k] || null,
    });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_set_trade_policy")) return result(-1);
    const n = this._nationCountP7();
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a === b || (n > 0 && (a >= n || b >= n))) return result(-2);
    if (!Number.isInteger(k) || k < 0 || k > 2) return result(-3);
    let rc;
    try { rc = this.wasm.sim_set_trade_policy(this.handle, a >>> 0, b >>> 0, k >>> 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "trade_policy", nationA: a, nationB: b, policyKind: k });
    }
    return result(rc);
  }

  /**
   * Monument in einer eigenen Provinz in Auftrag geben (Phase-7-ABI sim_commission_monument).
   * monumentKind: 0..3 oder "grand_library" | "great_harbor" | "citadel" | "power_works".
   * Rueckgabe: { ok, code, nationId, provinceId, monumentKind, kind, cost }
   * code: 0 = OK, -1 = ungueltiges Handle/Export, -2 = ungueltige Nation/Provinz oder fremde Provinz,
   * -3 = ungueltige monument_kind, -4 = Provinz belegt, Typ bereits vorhanden, Nationslimit oder zu wenig Schatz.
   */
  commissionMonument(nationId, provinceId, monumentKind) {
    const nid = Number(nationId);
    const pid = Number(provinceId);
    const k = typeof monumentKind === "string" ? MONUMENT_KEYS.indexOf(monumentKind) : Number(monumentKind);
    const result = (code) => ({
      ok: code === 0, code, nationId: nid, provinceId: pid, monumentKind: k,
      kind: MONUMENT_KEYS[k] || null,
      cost: MONUMENT_KEYS[k] ? MONUMENT_COSTS[MONUMENT_KEYS[k]] : null,
    });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_commission_monument")) return result(-1);
    const n = this._nationCountP7();
    const provCount = Array.isArray(this.snapshot?.provinces) ? this.snapshot.provinces.length : 0;
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-2);
    if (!Number.isInteger(pid) || pid < 0 || (provCount > 0 && pid >= provCount)) return result(-2);
    if (provCount > 0 && this.snapshot.provinces[pid].owner !== nid) return result(-2);
    if (!Number.isInteger(k) || k < 0 || k > 3) return result(-3);
    let rc;
    try { rc = this.wasm.sim_commission_monument(this.handle, nid >>> 0, pid >>> 0, k >>> 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "monument", nationId: nid, provinceId: pid, monumentKind: k });
    }
    return result(rc);
  }

  /** Jahreszeit & aktive Naturereignisse (metrics.season_index / season_name / climate_events). */
  getClimateSummary() {
    const m = this.metrics || {};
    const tick = Number(this.snapshot?.tick ?? m.tick ?? 0) || 0;
    let idx = Number(m.season_index);
    if (!Number.isInteger(idx) || idx < 0 || idx > 3) {
      const byName = SEASON_KEYS.indexOf(String(m.season_name || ""));
      idx = byName >= 0 ? byName : ((tick % 4) + 4) % 4;
    }
    const events = Array.isArray(m.climate_events) ? m.climate_events : [];
    const climate_events = events.filter((e) => e && typeof e === "object").map((e) => ({
      id: Number(e.id) || 0,
      kind: CLIMATE_EVENT_KEYS.includes(e.kind) ? e.kind : String(e.kind || ""),
      province_ids: Array.isArray(e.province_ids) ? e.province_ids.map((x) => Number(x)).filter((x) => Number.isInteger(x) && x >= 0) : [],
      intensity: Number.isFinite(Number(e.intensity)) ? Number(e.intensity) : 0,
      ticks_remaining: Number(e.ticks_remaining) || 0,
    }));
    const eff = SEASON_EFFECTS[idx];
    return {
      phase7: this.hasPhase7(),
      season_index: idx,
      season: SEASON_KEYS[idx],
      agriculture: eff.agriculture,
      sea_trade: eff.sea_trade,
      climate_events,
    };
  }

  /** Aktive bilaterale Handelsvertraege/Embargos (nur nicht-standard Eintraege). */
  getTradeAgreements() {
    const list = Array.isArray(this.metrics?.trade_agreements) ? this.metrics.trade_agreements : [];
    return list.filter((t) => t && typeof t === "object").map((t) => ({
      nation_a: Number(t.nation_a), nation_b: Number(t.nation_b), policy: String(t.policy || "standard"),
    }));
  }

  /** Handelspolitik zwischen zwei Nationen ("standard", falls kein Eintrag). */
  getTradePolicy(nationA, nationB) {
    const a = Math.min(Number(nationA), Number(nationB));
    const b = Math.max(Number(nationA), Number(nationB));
    const hit = this.getTradeAgreements().find((t) => t.nation_a === a && t.nation_b === b);
    return hit ? hit.policy : "standard";
  }

  /** Monumente (im Bau und fertig), optional nach Nation gefiltert. */
  getMonuments(nationId = null) {
    const list = Array.isArray(this.metrics?.monuments) ? this.metrics.monuments : [];
    return list.filter((x) => x && typeof x === "object")
      .filter((x) => nationId === null || nationId === undefined || Number(x.nation_id) === Number(nationId))
      .map((x) => ({
        id: Number(x.id) || 0,
        nation_id: Number(x.nation_id),
        province_id: Number(x.province_id),
        kind: String(x.kind || ""),
        progress: Math.max(0, Math.min(1, Number(x.progress) || 0)),
        completed: Boolean(x.completed),
      }));
  }

  /** Phase-7-Nationswerte aus metrics_json.nations_summary (Fallbacks fuer aeltere WASM). */
  getNationPhase7Stats(nationId) {
    const rows = Array.isArray(this.metrics?.nations_summary) ? this.metrics.nations_summary : [];
    const row = rows.find((n) => Number(n.id) === Number(nationId)) || null;
    const num = (v, fb) => (v !== undefined && v !== null && Number.isFinite(Number(v)) ? Number(v) : fb);
    return {
      nation_id: Number(nationId),
      currency_strength: num(row?.currency_strength, 1),
      inflation_rate: num(row?.inflation_rate, num(row?.inflation, 0)),
      literacy_rate: num(row?.literacy_rate, 0),
      cultural_pull: num(row?.cultural_pull, 0),
      treasury: num(row?.treasury, 0),
      credit_rating: row?.credit_rating ? String(row.credit_rating) : "",
    };
  }

  /**
   * Phase-7-Provinzwerte. province_detail_json fuehrt keine eigenen Phase-7-Felder;
   * literacy_rate / cultural_pull / currency_strength / inflation_rate stammen daher von der Besitzernation,
   * ergaenzt um das Monument der Provinz (falls vorhanden).
   */
  getProvincePhase7Stats(provinceId) {
    const pid = Number(provinceId);
    const detail = this.getProvinceDetail ? this.getProvinceDetail(pid) : null;
    const owner = detail && detail.owner !== undefined ? Number(detail.owner) : Number(this.snapshot?.provinces?.[pid]?.owner ?? -1);
    const nat = this.getNationPhase7Stats(owner);
    const monument = this.getMonuments().find((x) => x.province_id === pid) || null;
    const pick = (key) => (detail && detail[key] !== undefined && Number.isFinite(Number(detail[key])) ? Number(detail[key]) : nat[key]);
    return {
      province_id: pid,
      owner,
      literacy_rate: pick("literacy_rate"),
      cultural_pull: pick("cultural_pull"),
      currency_strength: pick("currency_strength"),
      inflation_rate: pick("inflation_rate"),
      monument,
    };
  }

  _readState() {
    const mem = this.wasm.memory.buffer;
    const snapPtr = this.wasm.sim_get_snapshot_ptr(this.handle) >>> 0;
    const snapLen = this.wasm.sim_get_snapshot_len(this.handle) >>> 0;
    this.snapshot = annotateProvinceCrises(parseIKS3(mem, snapPtr, snapLen));
    if (this.snapshot.tick === 0) rememberOriginCultures(this, this.snapshot);

    const jsonPtr = this.wasm.sim_get_metrics_json_ptr(this.handle) >>> 0;
    const jsonLen = this.wasm.sim_get_metrics_json_len(this.handle) >>> 0;
    const jsonBytes = new Uint8Array(mem, jsonPtr, jsonLen);
    this.metrics = normalizePhase4Metrics(JSON.parse(new TextDecoder("utf-8").decode(jsonBytes)));
  }

  _recordHistory() {
    if (!this.snapshot || !this.recording) return;
    this._recordProvinceHistory();
    const s = this.snapshot;
    const last = this.history[this.history.length - 1];
    if (last && last.tick === s.tick) return;
    const prices = this.metrics?.avg_prices || {};
    const priceVals = Object.values(prices).map(Number).filter((v) => Number.isFinite(v) && v > 0);
    const priceIndex = priceVals.length ? priceVals.reduce((a, b) => a + b, 0) / priceVals.length : 0;
    let foodSum = 0, foodCnt = 0;
    const nAgg = new Map();
    for (const p of s.provinces || []) {
      if (Number.isFinite(p.foodPrice)) { foodSum += p.foodPrice; foodCnt++; }
      let a = nAgg.get(p.owner);
      if (!a) { a = { unrest: 0, food: 0, n: 0, trade: 0 }; nAgg.set(p.owner, a); }
      a.unrest += p.unrest || 0;
      a.food += p.foodPrice || 0;
      a.n += 1;
    }
    const provOwner = (pid) => (s.provinces && s.provinces[pid] ? s.provinces[pid].owner : -1);
    for (const r of s.routes || []) {
      const oa = provOwner(r.fromProv), ob = provOwner(r.toProv);
      const vol = Number(r.volume) || 0;
      if (nAgg.has(oa)) nAgg.get(oa).trade += vol;
      if (ob !== oa && nAgg.has(ob)) nAgg.get(ob).trade += vol;
    }
    const nations = {};
    for (const n of s.nations || []) {
      const a = nAgg.get(n.id) || { unrest: 0, food: 0, n: 0, trade: 0 };
      nations[n.id] = {
        pop: n.pop, gdp: n.gdp, gini: n.gini, inflation: n.inflation,
        unrest: a.n ? a.unrest / a.n : 0,
        foodPrice: a.n ? a.food / a.n : 0,
        trade: a.trade,
      };
    }
    this.history.push({
      tick: s.tick,
      year: s.year,
      pop: s.worldPop,
      gdp: s.worldGdp,
      trade: s.tradeVol,
      gini: s.gini,
      unrest: s.avgUnrest,
      foodPrice: Number.isFinite(prices.food) ? Number(prices.food) : (foodCnt ? foodSum / foodCnt : 0),
      priceIndex,
      nations,
    });
    if (this.history.length > HISTORY_CAP) this.history.shift();
  }

  /** JSON-taugliche Kopie der Zeitreihen (für Tests / Export). */
  getHistory() {
    return this.history.map((h) => ({ ...h }));
  }

  /**
   * Chunk 80 (UI-v2 A/B-Politik-Labor): Erzeugt eine vollständig isolierte
   * Simulations-Instanz (eigene WebAssembly.Instance + eigener Speicher) vom
   * aktuellen Seed und den aktuellen Parametern plus optionalen Overrides,
   * ohne die laufende Live-Simulation zu beeinflussen.
   */
  async createIsolatedClone(paramOverrides = {}) {
    const clone = new SimAdapter(this.schema);
    clone.params = { ...this.params };
    for (const [k, v] of Object.entries(paramOverrides || {})) {
      if (clone.paramByKey.has(k)) clone.params[k] = v;
    }
    clone.recording = false;
    if (this.mode === "wasm") {
      let mod = this._wasmModule;
      if (!mod && this._wasmUrl) {
        const resp = await fetch(this._wasmUrl);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        mod = await WebAssembly.compile(await resp.arrayBuffer());
        this._wasmModule = mod;
      }
      if (mod) {
        const instance = await WebAssembly.instantiate(mod, {});
        clone._wasmModule = mod;
        clone._wasmUrl = this._wasmUrl;
        clone.wasm = instance.exports;
        clone.mode = "wasm";
        const seed = BigInt(clone.currentSeed());
        clone.handle = clone.wasm.sim_create(seed);
        clone.seedInUse = Number(seed);
        clone._pushAllParams();
        clone.wasm.sim_rebuild_world(clone.handle);
        applyP26Rebuild(clone, captureP26Rebuild(this));
        applyP27Rebuild(clone, captureP27Rebuild(this));
        applyP28Rebuild(clone, captureP28Rebuild(this));
        applyP30Rebuild(clone, captureP30Rebuild(this));
        clone._readState();
        return clone;
      }
    }
    clone.mode = "fallback";
    clone._initFallback();
    return clone;
  }

  destroy() {
    if (this.mode === "wasm" && this.handle) {
      this.wasm.sim_destroy(this.handle);
      this.handle = 0;
    }
  }

  // Deterministic lightweight fallback when running without WASM (e.g., file://)
  _initFallback() {
    const W = 256, H = 256, N = W * H;
    const seed = Number(this.params["world.seed"]) || 42001;
    let s = seed >>> 0;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const heightmap = new Uint8Array(N);
    const biomemap = new Uint8Array(N);
    const provinceIdMap = new Uint16Array(N);
    const borderMask = new Uint8Array(N);
    const provCount = Math.min(200, Math.max(24, Number(this.params["world.province_count"]) || 80));
    const nationCount = Math.min(12, Math.max(2, Number(this.params["world.nation_count"]) || 6));
    const seeds = [];
    for (let i = 0; i < provCount; i++) {
      const a = rand() * Math.PI * 2;
      const r = 18 + rand() * 82;
      seeds.push({ x: Math.round(128 + Math.cos(a) * r), y: Math.round(128 + Math.sin(a) * r) });
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dx = (x - 128) / 110, dy = (y - 128) / 110;
        const d = Math.hypot(dx, dy);
        const wave = 0.14 * Math.sin(x * 0.06 + seed) * Math.cos(y * 0.05) + 0.08 * Math.sin((x + y) * 0.03);
        const h = Math.max(0, Math.min(1, 0.92 - d * 0.85 + wave));
        const idx = y * W + x;
        heightmap[idx] = Math.round(h * 255);
        if (h < 0.36) {
          biomemap[idx] = h < 0.28 ? 0 : 1;
          provinceIdMap[idx] = 0xFFFF;
        } else {
          biomemap[idx] = h > 0.78 ? 5 : h > 0.64 ? 4 : h > 0.50 ? 3 : 2;
          let best = 0, bestD = 1e9;
          for (let p = 0; p < provCount; p++) {
            const pd = (x - seeds[p].x) ** 2 + (y - seeds[p].y) ** 2;
            if (pd < bestD) { bestD = pd; best = p; }
          }
          provinceIdMap[idx] = best;
        }
      }
    }
    const palette = [[200,69,58],[59,120,194],[217,168,58],[62,158,108],[148,88,184],[214,122,56],[72,172,176],[184,82,128]];
    const nations = Array.from({ length: nationCount }, (_, i) => ({
      id: i, color: palette[i % palette.length], epoch: 0, techCount: 2, crisisMask: 0,
      pop: 0, gdp: 0, treasury: 1200, debt: 0, inflation: 0.015, gini: 0.32
    }));
    const provinces = seeds.map((pt, i) => {
      const owner = i % nationCount;
      const pop = 1800 + rand() * 5200;
      const gdp = pop * (0.45 + rand() * 0.4);
      nations[owner].pop += pop;
      nations[owner].gdp += gdp;
      return {
        id: i, owner, cx: pt.x, cy: pt.y, biome: 2 + (i % 4), flags: i % 5 === 0 ? 3 : 0,
        isCoastal: i % 5 === 0, hasCity: i % 5 === 0, hasFamine: false, hasPlague: false,
        cityLevel: i % 5 === 0 ? 1 + (i % 3) : 0, cultureId: owner,
        pop, gdp, unrest: 0.08 + rand() * 0.16, foodPrice: 1.0 + rand() * 0.3, prosperity: 0.55 + rand() * 0.3
      };
    });
    const worldPop = provinces.reduce((a, p) => a + p.pop, 0);
    const worldGdp = provinces.reduce((a, p) => a + p.gdp, 0);
    this.snapshot = {
      magic: "IKS3", version: 1, deterministic: true, tick: 0, year: 0,
      mapW: W, mapH: H, provCount, nationCount, cityCount: provinces.filter(p => p.hasCity).length,
      routeCount: 0, armyCount: 0, fleetCount: 0,
      worldPop, worldGdp, tradeVol: worldGdp * 0.12, gini: 0.32, inflation: 0.015, avgUnrest: 0.14,
      heightmap, biomemap, provinceIdMap, borderMask, provinces,
      cities: provinces.filter(p => p.hasCity).map(p => ({ provId: p.id, owner: p.owner, cx: p.cx, cy: p.cy, level: p.cityLevel, districtsMask: 1, epoch: 0, pop: p.pop })),
      routes: [], armies: [], fleets: [], nations, byteLength: 0
    };
    this.metrics = {
      tick: 0, year: 0, provinces: provCount, nations: nationCount,
      world_pop: worldPop, world_gdp: worldGdp, trade_volume: worldGdp * 0.12, trade_value: worldGdp * 0.15,
      active_routes: 0, gini: 0.32, inflation: 0.015, avg_unrest: 0.14, wars_active: 0,
      non_finite_count: 0,
      avg_prices: { food: 1.0, timber: 1.1, stone: 1.0, iron: 1.5, coal: 1.3, tools: 2.2, textiles: 1.6, luxuries: 3.1, ships: 4.5, weapons: 2.8, knowledge: 2.4, services: 1.4 },
      nations_summary: nations.map(n => ({ id: n.id, provinces: Math.floor(provCount / nationCount), pop: n.pop, gdp: n.gdp, treasury: n.treasury, debt: 0, inflation: n.inflation, gini: n.gini, epoch: 0, techs: 2 }))
    };
    annotateProvinceCrises(this.snapshot);
    rememberOriginCultures(this, this.snapshot);
    this._recordHistory();
  }

  _stepFallback(ticks) {
    const s = this.snapshot;
    s.tick += ticks;
    s.year = Math.floor(s.tick / Math.max(1, Number(this.params["simulation.ticks_per_year"]) || 4));
    for (const p of s.provinces) {
      p.pop *= Math.pow(1.002, ticks);
      p.gdp *= Math.pow(1.003, ticks);
    }
    s.worldPop = s.provinces.reduce((a, p) => a + p.pop, 0);
    s.worldGdp = s.provinces.reduce((a, p) => a + p.gdp, 0);
    this.metrics.tick = s.tick;
    this._recordHistory();
    this.metrics.year = s.year;
    this.metrics.world_pop = s.worldPop;
    this.metrics.world_gdp = s.worldGdp;
  }

  // ------------------------------------------------------------- Chunk 101: Phase 8 Infrastruktur, Sektorpolitik, Lieferketten & Demografie
  hasPhase8() {
    return this._hasPhase2Export("sim_build_infrastructure") && this._hasPhase2Export("sim_set_sector_policy");
  }

  /**
   * Infrastruktur einer Provinz ausbauen (Phase-8-ABI sim_build_infrastructure).
   * targetLevel: 1 = Pflasterstrasse (180), 2 = Eisenbahn (420, Epoche >= 3 oder Dampf/Eisenbahn), 3 = Hochleistungsnetz (780, Epoche >= 4).
   * Rueckgabe: { ok, code, provinceId, targetLevel }
   * code: 0 = OK (Snapshot & Metriken sofort neu gelesen), -1 = ungueltiges Handle/Export, -2 = ungueltige Provinz,
   * -3 = ungueltige Stufe oder bereits erreicht/im Bau, -4 = Epoche/Technologie fehlt, -5 = Schatzkammer zu knapp.
   */
  buildInfrastructure(provinceId, targetLevel) {
    const pid = Number(provinceId);
    const lvl = Number(targetLevel);
    const result = (code) => ({ ok: code === 0, code, provinceId: pid, targetLevel: lvl });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_build_infrastructure")) return result(-1);
    const provCount = Array.isArray(this.snapshot?.provinces) ? this.snapshot.provinces.length : 0;
    if (!Number.isInteger(pid) || pid < 0 || (provCount > 0 && pid >= provCount)) return result(-2);
    if (!Number.isInteger(lvl) || lvl < 0 || lvl > 255) return result(-3);
    let rc;
    try { rc = this.wasm.sim_build_infrastructure(this.handle, pid >>> 0, lvl >>> 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "infrastructure", provinceId: pid, targetLevel: lvl });
    }
    return result(rc);
  }

  /**
   * Sektorpolitik einer Nation setzen (Phase-8-ABI sim_set_sector_policy).
   * sectorId: 0 = Landwirtschaft, 1 = Bergbau, 2 = Industrie, 3 = Dienstleistungen.
   * subsidyBps wird von der Simulation auf -500..2500 geklemmt, tariffBps auf 0..4000.
   * Rueckgabe: { ok, code, nationId, sectorId, subsidyBps, tariffBps }
   * code: 0 = OK (Snapshot & Metriken sofort neu gelesen), -1 = ungueltiges Handle/Export, -2 = ungueltige Nation, -3 = ungueltiger Sektor.
   */
  setSectorPolicy(nationId, sectorId, subsidyBps, tariffBps) {
    const nid = Number(nationId);
    const sid = Number(sectorId);
    const sub = Math.round(Number(subsidyBps));
    const tar = Math.round(Number(tariffBps));
    const result = (code) => ({ ok: code === 0, code, nationId: nid, sectorId: sid, subsidyBps: sub, tariffBps: tar });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_set_sector_policy")) return result(-1);
    const n = this._nationCountP7();
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-2);
    if (!Number.isInteger(sid) || sid < 0 || sid > 3) return result(-3);
    if (!Number.isFinite(sub) || !Number.isFinite(tar)) return result(-3);
    let rc;
    try { rc = this.wasm.sim_set_sector_policy(this.handle, nid >>> 0, sid >>> 0, sub | 0, tar | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "sector_policy", nationId: nid, sectorId: sid, subsidyBps: sub, tariffBps: tar });
    }
    return result(rc);
  }

  /** Infrastruktur-Netz aus metrics_json.infrastructure (Kopie). */
  getInfrastructure() {
    const inf = this.metrics?.infrastructure;
    const num = (v, fb = 0) => (v !== undefined && v !== null && Number.isFinite(Number(v)) ? Number(v) : fb);
    if (!inf || typeof inf !== "object") return { phase8: this.hasPhase8(), avg_level: 0, rail_ratio: 0, provinces: [], edges: [] };
    return {
      phase8: this.hasPhase8(),
      avg_level: num(inf.avg_level),
      rail_ratio: num(inf.rail_ratio),
      provinces: Array.isArray(inf.provinces) ? inf.provinces.filter((p) => p && typeof p === "object").map((p) => ({
        id: num(p.id), level: num(p.level), target: num(p.target), progress: num(p.progress, 1), city_tier: num(p.city_tier),
      })) : [],
      edges: Array.isArray(inf.edges) ? inf.edges.filter((e) => e && typeof e === "object").map((e) => ({
        a: num(e.a), b: num(e.b), level: num(e.level), traffic: num(e.traffic),
      })) : [],
    };
  }

  /** Infrastruktur-Werte einer Provinz (province_detail_json, Fallback metrics.infrastructure.provinces). */
  getProvinceInfrastructure(provinceId) {
    const pid = Number(provinceId);
    const detail = this.getProvinceDetail ? this.getProvinceDetail(pid) : null;
    const row = this.getInfrastructure().provinces.find((p) => p.id === pid) || null;
    const pick = (k, fb) => {
      if (detail && detail[k] !== undefined && Number.isFinite(Number(detail[k]))) return Number(detail[k]);
      if (row && Number.isFinite(Number(row[k === "infra_level" ? "level" : k === "infra_target" ? "target" : k === "infra_progress" ? "progress" : k]))) {
        return Number(row[k === "infra_level" ? "level" : k === "infra_target" ? "target" : k === "infra_progress" ? "progress" : k]);
      }
      return fb;
    };
    const owner = detail && detail.owner !== undefined ? Number(detail.owner) : Number(this.snapshot?.provinces?.[pid]?.owner ?? -1);
    return {
      province_id: pid,
      owner,
      infra_level: pick("infra_level", 0),
      infra_target: pick("infra_target", 0),
      infra_progress: pick("infra_progress", 1),
      city_tier: pick("city_tier", 0),
    };
  }

  /** Lieferketten je Nation aus metrics_json.supply_chains (Kopie). */
  getSupplyChains() {
    const list = Array.isArray(this.metrics?.supply_chains) ? this.metrics.supply_chains : [];
    return list.filter((x) => x && typeof x === "object").map((x) => ({
      nation_id: Number(x.nation_id),
      industrial_utilization: Number(x.industrial_utilization) || 0,
      supply_efficiency: Number(x.supply_efficiency) || 0,
      firm_profit_margin: Number.isFinite(Number(x.firm_profit_margin)) ? Number(x.firm_profit_margin) : 0,
      bottleneck_good: String(x.bottleneck_good || "none"),
      sector_shares: Array.isArray(x.sector_shares) ? [0, 1, 2, 3].map((i) => Number(x.sector_shares[i]) || 0) : [0, 0, 0, 0],
    }));
  }

  /** Sektorpolitik je Nation aus metrics_json.sector_policies (Kopie). */
  getSectorPolicies() {
    const list = Array.isArray(this.metrics?.sector_policies) ? this.metrics.sector_policies : [];
    return list.filter((x) => x && typeof x === "object").map((x) => ({
      nation_id: Number(x.nation_id),
      sectors: Array.isArray(x.sectors) ? x.sectors.filter((s) => s && typeof s === "object").map((s) => ({
        sector_id: Number(s.sector_id),
        subsidy_bps: Number(s.subsidy_bps) || 0,
        tariff_bps: Number(s.tariff_bps) || 0,
      })) : [],
    }));
  }

  /** Demografie & Arbeitsmarkt aus metrics_json.demographics (Kopie). */
  getDemographics() {
    const d = this.metrics?.demographics;
    const norm = (x) => ({
      youth_share: Number(x?.youth_share) || 0,
      working_share: Number(x?.working_share) || 0,
      elderly_share: Number(x?.elderly_share) || 0,
      unemployment_rate: Number(x?.unemployment_rate) || 0,
      real_wage_index: Number(x?.real_wage_index) || 0,
      labor_participation: Number(x?.labor_participation) || 0,
    });
    if (!d || typeof d !== "object") return { phase8: this.hasPhase8(), world: norm(null), nations: [] };
    return {
      phase8: this.hasPhase8(),
      world: norm(d.world),
      nations: Array.isArray(d.nations) ? d.nations.filter((x) => x && typeof x === "object").map((x) => ({ nation_id: Number(x.nation_id), ...norm(x) })) : [],
    };
  }

  // ------------------------------------------------------------- Chunk 105: Phase 9 Verfassung & Institutionen, Paktwerk, Militaer-Logistik
  hasPhase9() {
    return this._hasPhase2Export("sim_set_institution") && this._hasPhase2Export("sim_diplomacy_pact")
      && Boolean(this.metrics?.phase9 && typeof this.metrics.phase9 === "object");
  }

  /**
   * Institution einer Nation reformieren (Phase-9-ABI sim_set_institution).
   * instSlot: 0 = Wahlrecht/Legitimation, 1 = Zentralbank-Unabhaengigkeit, 2 = Justiz/Korruptionsbekaempfung, 3 = Wehrverfassung.
   * mode: 0..3. Kosten 220 Staatskasse, danach 12 Takte Cooldown.
   * Rueckgabe: { ok, code, nationId, instSlot, mode }
   * code: 0 = OK (Snapshot & Metriken sofort neu gelesen), -1 = ungueltiges Handle/Export, -2 = ungueltige Nation/Slot/Stufe,
   * -3 = Staatskasse < 220, -4 = Reform-Cooldown aktiv, -5 = Stufe bereits aktiv.
   */
  setInstitution(nationId, instSlot, mode) {
    const nid = Number(nationId);
    const slot = Number(instSlot);
    const md = Number(mode);
    const result = (code) => ({ ok: code === 0, code, nationId: nid, instSlot: slot, mode: md });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_set_institution")) return result(-1);
    const n = this._nationCountP7();
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-2);
    if (!Number.isInteger(slot) || slot < 0 || slot > 3 || !Number.isInteger(md) || md < 0 || md > 3) return result(-2);
    let rc;
    try { rc = this.wasm.sim_set_institution(this.handle, nid | 0, slot | 0, md | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "institution", nationId: nid, instSlot: slot, mode: md });
    }
    return result(rc);
  }

  /**
   * Diplomatie-Pakt setzen oder aufloesen (Phase-9-ABI sim_diplomacy_pact).
   * pactType: 0 = aufloesen, 1 = Verteidigungsbuendnis, 2 = Zollunion, 3 = Tribut/Vasall (a = Suzeraen, b = Vasall), 4 = Waffenstillstand/Frieden.
   * Rueckgabe: { ok, code, nationA, nationB, pactType }
   * code: 0 = OK (Snapshot & Metriken sofort neu gelesen), -1 = ungueltiges Handle/Export, -2 = ungueltige Nationen oder Pakttyp,
   * -3 = unvereinbarer Zustand (Krieg, Gegen-Tribut, Aufloesen ohne Pakt), -4 = gleicher Pakt bereits aktiv.
   */
  setDiplomaticPact(nationA, nationB, pactType) {
    const a = Number(nationA);
    const b = Number(nationB);
    const pt = Number(pactType);
    const result = (code) => ({ ok: code === 0, code, nationA: a, nationB: b, pactType: pt });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_diplomacy_pact")) return result(-1);
    const n = this._nationCountP7();
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a === b || (n > 0 && (a >= n || b >= n))) return result(-2);
    if (!Number.isInteger(pt) || pt < 0 || pt > 4) return result(-2);
    let rc;
    try { rc = this.wasm.sim_diplomacy_pact(this.handle, a | 0, b | 0, pt | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "diplomatic_pact", nationA: a, nationB: b, pactType: pt });
    }
    return result(rc);
  }

  /** Phase-9-Block aus metrics_json (Kopie): Nationen-Institutionen, diplomatische Pakte, Provinz-Militaerlogistik. */
  getPhase9Metrics() {
    const p9 = this.metrics?.phase9;
    const num = (v, fb = 0) => (v !== undefined && v !== null && Number.isFinite(Number(v)) ? Number(v) : fb);
    if (!p9 || typeof p9 !== "object") return { phase9: false, has_phase9: false, nations: [], diplomatic_pacts: [], provinces: [] };
    return {
      phase9: this.hasPhase9(),
      has_phase9: p9.has_phase9 !== false,
      nations: Array.isArray(p9.nations) ? p9.nations.filter((x) => x && typeof x === "object").map((x) => ({
        nation_id: num(x.nation_id),
        institutions: [0, 1, 2, 3].map((i) => Math.max(0, Math.min(3, Math.round(num(Array.isArray(x.institutions) ? x.institutions[i] : 0))))),
        corruption_index: num(x.corruption_index),
        institution_quality: num(x.institution_quality),
        institution_reform_cooldown: num(x.institution_reform_cooldown),
      })) : [],
      diplomatic_pacts: Array.isArray(p9.diplomatic_pacts) ? p9.diplomatic_pacts.filter((x) => x && typeof x === "object").map((x) => ({
        nation_a: num(x.nation_a),
        nation_b: num(x.nation_b),
        pact_type: num(x.pact_type),
        age_ticks: num(x.age_ticks),
        tribute_flow: num(x.tribute_flow),
      })) : [],
      provinces: Array.isArray(p9.provinces) ? p9.provinces.filter((x) => x && typeof x === "object").map((x) => ({
        id: num(x.id),
        garrison_strength: num(x.garrison_strength),
        supply_line_health: num(x.supply_line_health),
        frontline_pressure: num(x.frontline_pressure),
      })) : [],
    };
  }

  getInstitutionNations() { return this.getPhase9Metrics().nations; }
  getDiplomaticPactsList() { return this.getPhase9Metrics().diplomatic_pacts; }
  getProvinceLogistics() { return this.getPhase9Metrics().provinces; }

  /** Militaer-Logistik einer Provinz (province_detail_json, Fallback metrics.phase9.provinces). */
  getProvincePhase9(provinceId) {
    const pid = Number(provinceId);
    const detail = this.getProvinceDetail ? this.getProvinceDetail(pid) : null;
    const row = this.getPhase9Metrics().provinces.find((p) => p.id === pid) || null;
    const pick = (k, fb) => {
      if (detail && detail[k] !== undefined && Number.isFinite(Number(detail[k]))) return Number(detail[k]);
      if (row && Number.isFinite(Number(row[k]))) return Number(row[k]);
      return fb;
    };
    const owner = detail && detail.owner !== undefined ? Number(detail.owner) : Number(this.snapshot?.provinces?.[pid]?.owner ?? -1);
    return {
      province_id: pid,
      owner,
      garrison_strength: pick("garrison_strength", 0),
      supply_line_health: pick("supply_line_health", 0),
      frontline_pressure: pick("frontline_pressure", 0),
    };
  }

  // ================================================================
  // Chunk 109 (Phase 10 — v10.0): Kulturpolitik, Oekologie & Szenario-Editor
  // ================================================================

  /** Prueft, ob das geladene WASM-Modul die Phase-10-Exporte bereitstellt. */
  hasPhase10() {
    return this.mode === "wasm" && Boolean(this.handle) &&
      this._hasPhase2Export("sim_set_culture_policy") &&
      this._hasPhase2Export("sim_edit_province_owner") &&
      this._hasPhase2Export("sim_trigger_scenario_event");
  }

  /**
   * Kulturpolitik einer Nation aendern (Phase-10-ABI sim_set_culture_policy).
   * policySlot: 0 = Bildungsoffensive, 1 = Maezenatentum, 2 = Pressefreiheit, 3 = Kulturelle Integration.
   * mode: 0..3. Kosten 180 Staatskasse, danach Cooldown.
   * Rueckgabe: { ok, code, nationId, policySlot, mode, phase10 }
   * code: 0 = OK, -1 = Handle/Export, -2 = ungueltige Argumente, -3 = Staatskasse < 180, -4 = Cooldown, -5 = unveraendert.
   */
  setCulturePolicy(nationId, policySlot, mode) {
    const nid = Number(nationId);
    const slot = Number(policySlot);
    const md = Number(mode);
    const result = (code) => ({ ok: code === 0, code, nationId: nid, policySlot: slot, mode: md, phase10: this.getPhase10() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_set_culture_policy")) return result(-1);
    const n = this._nationCountP7();
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-2);
    if (!Number.isInteger(slot) || slot < 0 || slot > 3 || !Number.isInteger(md) || md < 0 || md > 3) return result(-2);
    let rc;
    try { rc = this.wasm.sim_set_culture_policy(this.handle, nid | 0, slot | 0, md | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "culture_policy", nationId: nid, policySlot: slot, mode: md });
    }
    return result(rc);
  }

  /**
   * Live-Provinz-Besitzwechsel fuer den Szenario- & Karten-Editor (Phase-10-ABI sim_edit_province_owner).
   * Rueckgabe: { ok, code, provId, nationId }
   */
  editProvinceOwner(provId, nationId) {
    const pid = Number(provId);
    const nid = Number(nationId);
    const result = (code) => ({ ok: code === 0, code, provId: pid, nationId: nid });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_edit_province_owner")) return result(-1);
    const provCount = this.snapshot?.provinces?.length ?? 0;
    const n = this._nationCountP7();
    if (!Number.isInteger(pid) || pid < 0 || (provCount > 0 && pid >= provCount)) return result(-2);
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-2);
    let rc;
    try { rc = this.wasm.sim_edit_province_owner(this.handle, pid | 0, nid | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "edit_province_owner", provId: pid, nationId: nid });
    }
    return result(rc);
  }

  /**
   * Szenario-Ereignis direkt ausloesen (Phase-10-ABI sim_trigger_scenario_event).
   * eventCode: 1 = Goldene Epoche (nation_id), 2 = Klimaschock (prov_id|-1), 3 = Kulturelle Renaissance (nation_id), 4 = Aufforstung (prov_id|-1).
   * Rueckgabe: { ok, code, eventCode, targetId }
   */
  triggerScenarioEvent(eventCode, targetId = -1) {
    const ev = Number(eventCode);
    const tid = Number(targetId);
    const result = (code) => ({ ok: code === 0, code, eventCode: ev, targetId: tid });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_trigger_scenario_event")) return result(-1);
    if (!Number.isInteger(ev) || ev < 1 || ev > 4 || !Number.isInteger(tid)) return result(-2);
    let rc;
    try { rc = this.wasm.sim_trigger_scenario_event(this.handle, ev | 0, tid | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "scenario_event", eventCode: ev, targetId: tid });
    }
    return result(rc);
  }

  /** Phase-10-Block aus metrics_json (Kopie): Klimaanomalie, Nationen-Kultur, Provinz-Oekologie. */
  getPhase10() {
    const p10 = this.metrics?.phase10;
    const num = (v, fb = 0) => (v !== undefined && v !== null && Number.isFinite(Number(v)) ? Number(v) : fb);
    if (!p10 || typeof p10 !== "object") {
      return { phase10: this.hasPhase10(), has_phase10: false, climate_anomaly: 0, nations: [], provinces: [] };
    }
    return {
      phase10: this.hasPhase10(),
      has_phase10: p10.has_phase10 !== false,
      climate_anomaly: num(p10.climate_anomaly, 0),
      nations: Array.isArray(p10.nations) ? p10.nations.filter((x) => x && typeof x === "object").map((x) => ({
        nation_id: num(x.nation_id),
        culture_policies: [0, 1, 2, 3].map((i) => Math.max(0, Math.min(3, Math.round(num(Array.isArray(x.culture_policies) ? x.culture_policies[i] : 0))))),
        culture_reform_cooldown: num(x.culture_reform_cooldown, 0),
        literacy_rate: num(x.literacy_rate, 0),
        cultural_influence: num(x.cultural_influence, 0),
        innovation_index: num(x.innovation_index, 0),
        golden_age_ticks: num(x.golden_age_ticks, 0),
      })) : [],
      provinces: Array.isArray(p10.provinces) ? p10.provinces.filter((x) => x && typeof x === "object").map((x) => ({
        id: num(x.id),
        forest_cover: num(x.forest_cover, 0.5),
        soil_fertility: num(x.soil_fertility, 0.5),
        pollution_index: num(x.pollution_index, 0),
        literacy_rate: num(x.literacy_rate, 0),
        cultural_influence: num(x.cultural_influence, 0),
      })) : [],
    };
  }

  /** Kultur- & Innovationsdaten einer Nation aus metrics.phase10.nations. */
  getNationCulture(nationId) {
    const nid = Number(nationId);
    if (!Number.isInteger(nid) || nid < 0) return null;
    return this.getPhase10().nations.find((x) => x.nation_id === nid) || null;
  }

  /** Oekologie- & Kulturdaten einer Provinz aus metrics.phase10.provinces. */
  getProvinceEcology(provId) {
    const pid = Number(provId);
    if (!Number.isInteger(pid) || pid < 0) return null;
    return this.getPhase10().provinces.find((x) => x.id === pid) || null;
  }

  // ================================================================
  // Chunk 112 (Phase 11 — v11.0): Finanzsystem, Seehandel & Technologiebaum
  // ================================================================

  /** Prueft, ob das geladene WASM-Modul die Phase-11-Exporte bereitstellt. */
  hasPhase11() {
    return this.mode === "wasm" && Boolean(this.handle) &&
      this._hasPhase2Export("sim_set_monetary_policy") &&
      this._hasPhase2Export("sim_upgrade_port") &&
      this._hasPhase2Export("sim_set_research_focus");
  }

  /**
   * Geld- & Finanzpolitik einer Nation aendern (Phase-11-ABI sim_set_monetary_policy).
   * policySlot: 0 = Leitzins-Regime, 1 = Schuldenpolitik, 2 = Bankenaufsicht, 3 = Zoll-/Waehrungsregime.
   * mode: 0..3. Kosten 140 Staatskasse, 8 Takte Cooldown.
   * Rueckgabe: { ok, code, nationId, policySlot, mode, phase11 }
   */
  setMonetaryPolicy(nationId, policySlot, mode) {
    const nid = Number(nationId);
    const slot = Number(policySlot);
    const md = Number(mode);
    const result = (code) => ({ ok: code === 0, code, nationId: nid, policySlot: slot, mode: md, phase11: this.getPhase11() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_set_monetary_policy")) return result(-1);
    const n = this._nationCountP7();
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-2);
    if (!Number.isInteger(slot) || slot < 0 || slot > 3 || !Number.isInteger(md) || md < 0 || md > 3) return result(-2);
    let rc;
    try { rc = this.wasm.sim_set_monetary_policy(this.handle, nid | 0, slot | 0, md | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "monetary_policy", nationId: nid, policySlot: slot, mode: md });
    }
    return result(rc);
  }

  /**
   * Hafen in einer Kuestenprovinz bauen oder ausbauen (Phase-11-ABI sim_upgrade_port).
   * port_level: 0 -> 1 (160), 1 -> 2 (320), 2 -> 3 (540).
   * Rueckgabe: { ok, code, provId, phase11 }
   */
  upgradePort(provId) {
    const pid = Number(provId);
    const result = (code) => ({ ok: code === 0, code, provId: pid, phase11: this.getPhase11() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_upgrade_port")) return result(-1);
    const provCount = this.snapshot?.provinces?.length ?? 0;
    if (!Number.isInteger(pid) || pid < 0 || (provCount > 0 && pid >= provCount)) return result(-2);
    let rc;
    try { rc = this.wasm.sim_upgrade_port(this.handle, pid | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "upgrade_port", provId: pid });
    }
    return result(rc);
  }

  /**
   * Forschungsfokus im 3x4-Technologiebaum setzen (Phase-11-ABI sim_set_research_focus).
   * branch: 0 = Industrie & Infrastruktur, 1 = Staat & Finanzen, 2 = Wissenschaft & Oekologie, 3 = Ausgewogen.
   * Rueckgabe: { ok, code, nationId, branch, phase11 }
   */
  setResearchFocus(nationId, branch) {
    const nid = Number(nationId);
    const br = Number(branch);
    const result = (code) => ({ ok: code === 0, code, nationId: nid, branch: br, phase11: this.getPhase11() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_set_research_focus")) return result(-1);
    const n = this._nationCountP7();
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-2);
    if (!Number.isInteger(br) || br < 0 || br > 3) return result(-2);
    let rc;
    try { rc = this.wasm.sim_set_research_focus(this.handle, nid | 0, br | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "research_focus", nationId: nid, branch: br });
    }
    return result(rc);
  }

  /** Liefert den Phase-11-Block aus metrics.phase11 (Finanzen, Haefen, Seehandelsrouten, Tech-Baum). */
  getPhase11() {
    const p11 = this.metrics?.phase11;
    if (!p11 || typeof p11 !== "object") {
      return {
        phase11: this.hasPhase11(),
        has_phase11: false,
        nations: [],
        ports: [],
        routes: [],
        global: { avg_inflation: 0, avg_debt_to_gdp: 0, active_crises: 0, total_maritime_trade: 0, total_techs_unlocked: 0 },
      };
    }
    const g = p11.global && typeof p11.global === "object" ? p11.global : {};
    return {
      phase11: this.hasPhase11(),
      has_phase11: p11.has_phase11 !== false,
      nations: Array.isArray(p11.nations) ? p11.nations.map((n) => ({
        nation_id: Number(n.nation_id) || 0,
        central_bank_rate: Number(n.central_bank_rate) || 0,
        inflation_rate: Number(n.inflation_rate) || 0,
        sovereign_debt: Number(n.sovereign_debt) || 0,
        debt_to_gdp: Number(n.debt_to_gdp) || 0,
        credit_rating: Number(n.credit_rating) || 0,
        bank_stress: Number(n.bank_stress) || 0,
        financial_crisis_ticks: Number(n.financial_crisis_ticks) || 0,
        monetary_policies: Array.isArray(n.monetary_policies) ? n.monetary_policies.map((x) => Number(x) || 0) : [1, 1, 1, 1],
        monetary_policy_cooldown: Number(n.monetary_policy_cooldown) || 0,
        research_focus: Number.isFinite(Number(n.research_focus)) ? Number(n.research_focus) : 3,
        branch_levels: Array.isArray(n.branch_levels) ? n.branch_levels.map((x) => Number(x) || 0) : [0, 0, 0],
        research_progress: Array.isArray(n.research_progress) ? n.research_progress.map((x) => Number(x) || 0) : [0, 0, 0],
        tech_mask: Number(n.tech_mask) || 0,
        tech_count: Number(n.tech_count) || 0,
        maritime_trade_total: Number(n.maritime_trade_total) || 0,
      })) : [],
      ports: Array.isArray(p11.ports) ? p11.ports.map((pt) => ({
        prov_id: Number(pt.prov_id) || 0,
        nation_id: Number(pt.nation_id) || 0,
        port_level: Number(pt.port_level) || 0,
        maritime_trade_volume: Number(pt.maritime_trade_volume) || 0,
        blockaded: Boolean(pt.blockaded),
      })) : [],
      routes: Array.isArray(p11.routes) ? p11.routes.map((rt) => ({
        from_prov: Number(rt.from_prov) || 0,
        to_prov: Number(rt.to_prov) || 0,
        from_nation: Number(rt.from_nation) || 0,
        to_nation: Number(rt.to_nation) || 0,
        volume: Number(rt.volume) || 0,
        blockaded: Boolean(rt.blockaded),
      })) : [],
      global: {
        avg_inflation: Number(g.avg_inflation) || 0,
        avg_debt_to_gdp: Number(g.avg_debt_to_gdp) || 0,
        active_crises: Number(g.active_crises) || 0,
        total_maritime_trade: Number(g.total_maritime_trade) || 0,
        total_techs_unlocked: Number(g.total_techs_unlocked) || 0,
      },
    };
  }

  /** Finanz- & Forschungsdaten einer Nation aus metrics.phase11.nations. */
  getNationFinance(nationId) {
    const nid = Number(nationId);
    if (!Number.isInteger(nid) || nid < 0) return null;
    return this.getPhase11().nations.find((x) => x.nation_id === nid) || null;
  }

  /** Hafendaten einer Provinz aus metrics.phase11.ports. */
  getProvincePort(provId) {
    const pid = Number(provId);
    if (!Number.isInteger(pid) || pid < 0) return null;
    return this.getPhase11().ports.find((x) => x.prov_id === pid) || null;
  }


  // ================================================================
  // Chunk 115 (Phase 12 — v12.0): Demografie, 5 soziale Klassen, Urbanisierung & Migration
  // ================================================================

  /** Prueft, ob das geladene WASM-Modul die Phase-12-Exporte bereitstellt. */
  hasPhase12() {
    return this.mode === "wasm" && Boolean(this.handle) &&
      this._hasPhase2Export("sim_set_social_policy") &&
      this._hasPhase2Export("sim_fund_urban_project");
  }

  /**
   * Sozialpolitik einer Nation aendern (Phase-12-ABI sim_set_social_policy).
   * policySlot: 0 = Arbeitsrecht, 1 = Sozialwesen, 2 = Migrationspolitik, 3 = Staedtebau. mode: 0..3.
   * Kosten 150 Staatskasse, 8 Takte Cooldown.
   * Rueckgabe: { ok, code, nationId, policySlot, mode, phase12 }
   */
  setSocialPolicy(nationId, policySlot, mode) {
    const nid = Number(nationId);
    const slot = Number(policySlot);
    const md = Number(mode);
    const result = (code) => ({ ok: code === 0, code, nationId: nid, policySlot: slot, mode: md, phase12: this.getPhase12() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_set_social_policy")) return result(-1);
    const n = this._nationCountP7();
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-2);
    if (!Number.isInteger(slot) || slot < 0 || slot > 3 || !Number.isInteger(md) || md < 0 || md > 3) return result(-2);
    let rc;
    try { rc = this.wasm.sim_set_social_policy(this.handle, nid | 0, slot | 0, md | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "social_policy", nationId: nid, policySlot: slot, mode: md });
    }
    return result(rc);
  }

  /**
   * Stadtprojekt in einer Provinz finanzieren (Phase-12-ABI sim_fund_urban_project).
   * projectKind: 0 = Wohnviertel (180), 1 = Kanalisation & Spital (220), 2 = Gewerbeschule & Universitaet (260).
   * Provinz-Cooldown 10 Takte.
   * Rueckgabe: { ok, code, provId, projectKind, phase12 }
   */
  fundUrbanProject(provId, projectKind) {
    const pid = Number(provId);
    const kind = Number(projectKind);
    const result = (code) => ({ ok: code === 0, code, provId: pid, projectKind: kind, phase12: this.getPhase12() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_fund_urban_project")) return result(-1);
    const provCount = this.snapshot?.provinces?.length ?? 0;
    if (!Number.isInteger(pid) || pid < 0 || (provCount > 0 && pid >= provCount)) return result(-2);
    if (!Number.isInteger(kind) || kind < 0 || kind > 2) return result(-2);
    let rc;
    try { rc = this.wasm.sim_fund_urban_project(this.handle, pid | 0, kind | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "urban_project", provId: pid, projectKind: kind });
    }
    return result(rc);
  }

  /** Liefert den Phase-12-Block aus metrics.phase12 (global, Nationen mit 5 Klassen, Provinzen, Migrationsstroeme). */
  getPhase12() {
    const p12 = this.metrics?.phase12;
    const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
    const emptyGlobal = { avg_urbanization: 0, total_metropolises: 0, total_migration_volume: 0, avg_social_tension: 0, avg_life_expectancy: 0, active_strikes: 0 };
    if (!p12 || typeof p12 !== "object") {
      return { phase12: this.hasPhase12(), has_phase12: false, global: emptyGlobal, nations: [], provinces: [], migration_flows: [] };
    }
    const g = p12.global && typeof p12.global === "object" ? p12.global : {};
    const classKeys = ["peasants", "artisans", "workers", "merchants", "elites"];
    const normClass = (c) => {
      const o = c && typeof c === "object" ? c : {};
      return { share: num(o.share), satisfaction: num(o.satisfaction), income: num(o.income), clout: num(o.clout) };
    };
    return {
      phase12: this.hasPhase12(),
      has_phase12: p12.has_phase12 !== false,
      global: {
        avg_urbanization: num(g.avg_urbanization),
        total_metropolises: num(g.total_metropolises),
        total_migration_volume: num(g.total_migration_volume),
        avg_social_tension: num(g.avg_social_tension),
        avg_life_expectancy: num(g.avg_life_expectancy),
        active_strikes: num(g.active_strikes),
      },
      nations: Array.isArray(p12.nations) ? p12.nations.map((n) => {
        const classes = {};
        for (const k of classKeys) classes[k] = normClass(n?.classes?.[k]);
        const pol = Array.isArray(n?.social_policies) ? n.social_policies.map((x) => num(x)) : [1, 1, 1, 1];
        while (pol.length < 4) pol.push(1);
        return {
          nation_id: num(n?.nation_id),
          urban_share: num(n?.urban_share),
          avg_life_expectancy: num(n?.avg_life_expectancy),
          net_migration: num(n?.net_migration),
          diaspora_share: num(n?.diaspora_share),
          social_tension: num(n?.social_tension),
          active_strikes: num(n?.active_strikes),
          metropolis_count: num(n?.metropolis_count),
          social_policies: pol.slice(0, 4),
          policy_cooldown: num(n?.policy_cooldown),
          classes,
        };
      }) : [],
      provinces: Array.isArray(p12.provinces) ? p12.provinces.map((p, i) => ({
        prov_id: Number.isInteger(Number(p?.prov_id)) ? Number(p.prov_id) : i,
        nation_id: num(p?.nation_id),
        urbanization_rate: num(p?.urbanization_rate),
        city_tier: num(p?.city_tier),
        housing_stress: num(p?.housing_stress),
        life_expectancy: num(p?.life_expectancy),
        birth_rate: num(p?.birth_rate),
        death_rate: num(p?.death_rate),
        net_migration: num(p?.net_migration),
        social_tension: num(p?.social_tension),
        strike_active: Boolean(p?.strike_active),
        project_cooldown: num(p?.project_cooldown),
      })) : [],
      migration_flows: Array.isArray(p12.migration_flows) ? p12.migration_flows.map((f) => ({
        from_prov: num(f?.from_prov),
        to_prov: num(f?.to_prov),
        volume: num(f?.volume),
        kind: ["economic", "refugee", "urban_pull"].includes(f?.kind) ? f.kind : "economic",
        cross_border: Boolean(f?.cross_border),
      })) : [],
    };
  }

  /** Demografie einer Nation aus metrics.phase12.nations. */
  getNationDemographics(nationId) {
    const nid = Number(nationId);
    if (!Number.isInteger(nid) || nid < 0) return null;
    return this.getPhase12().nations.find((x) => x.nation_id === nid) || null;
  }

  /**
   * Demografie einer Provinz: metrics.phase12.provinces plus additive province_detail-Felder
   * (urban_city_tier 0..4, urbanization_rate, housing_stress, life_expectancy, birth_rate, death_rate,
   * social_tension, strike_active, project_cooldown). Liefert null bei ungueltiger ID.
   */
  getProvinceDemographics(provId) {
    const pid = Number(provId);
    const provCount = this.snapshot?.provinces?.length ?? 0;
    if (!Number.isInteger(pid) || pid < 0 || pid >= provCount) return null;
    const base = this.getPhase12().provinces.find((x) => x.prov_id === pid) || null;
    const det = typeof this.getProvinceDetail === "function" ? this.getProvinceDetail(pid) : null;
    if (!base && !det) return null;
    const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
    const pick = (k, d) => (det && det[k] !== undefined && det[k] !== null ? det[k] : d);
    const out = {
      prov_id: pid,
      nation_id: base ? base.nation_id : num(det?.owner),
      urbanization_rate: num(pick("urbanization_rate", base?.urbanization_rate)),
      urban_city_tier: num(pick("urban_city_tier", base?.city_tier)),
      city_tier: num(pick("urban_city_tier", base?.city_tier)),
      legacy_city_tier: num(det?.city_tier),
      housing_stress: num(pick("housing_stress", base?.housing_stress)),
      life_expectancy: num(pick("life_expectancy", base?.life_expectancy)),
      birth_rate: num(pick("birth_rate", base?.birth_rate)),
      death_rate: num(pick("death_rate", base?.death_rate)),
      net_migration: num(base?.net_migration),
      social_tension: num(pick("social_tension", base?.social_tension)),
      strike_active: Boolean(pick("strike_active", base?.strike_active)),
      project_cooldown: num(pick("project_cooldown", base?.project_cooldown)),
    };
    return out;
  }


  // ================================================================
  // Chunk 119 (Phase 13 — v13.0): Energie, Verbundnetze, Megaprojekte & Klimawende
  // ================================================================

  /** Prueft, ob das geladene WASM-Modul die Phase-13-Exporte bereitstellt. */
  hasPhase13() {
    return this.mode === "wasm" && Boolean(this.handle) &&
      this._hasPhase2Export("sim_build_power_plant") &&
      this._hasPhase2Export("sim_start_megaproject") &&
      this._hasPhase2Export("sim_set_energy_policy");
  }

  /**
   * Kraftwerk in einer Provinz bauen (Phase-13-ABI sim_build_power_plant).
   * plantKind: 0 = Kohle (120), 1 = Wasserkraft (190), 2 = Wind/Solar (160), 3 = Oel/Gas (150), 4 = Kernkraft (360, Tech >= 2).
   * Rueckgabe: { ok, code, count, provId, plantKind, phase13 }
   */
  buildPowerPlant(provId, plantKind) {
    const pid = Number(provId);
    const kind = Number(plantKind);
    const result = (code) => ({ ok: code >= 1, code, count: code >= 1 ? code : 0, provId: pid, plantKind: kind, phase13: this.getPhase13() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_build_power_plant")) return result(-1);
    const provCount = this.snapshot?.provinces?.length ?? 0;
    if (!Number.isInteger(pid) || pid < 0 || (provCount > 0 && pid >= provCount)) return result(-2);
    if (!Number.isInteger(kind) || kind < 0 || kind > 4) return result(-2);
    let rc;
    try { rc = this.wasm.sim_build_power_plant(this.handle, pid | 0, kind | 0); } catch { return result(-1); }
    if (rc >= 1) {
      this._readState();
      this._notify({ type: "power_plant", provId: pid, plantKind: kind, count: rc });
    }
    return result(rc);
  }

  /**
   * Megaprojekt fuer eine Nation in einer Provinz starten (Phase-13-ABI sim_start_megaproject).
   * projectKind: 0 = national_grid (360), 1 = mega_dam (400), 2 = deepwater_hub (420), 3 = fusion_lab (480).
   * Rueckgabe: { ok, code, id, nationId, provId, projectKind, phase13 }
   */
  startMegaproject(nationId, provId, projectKind) {
    const nid = Number(nationId);
    const pid = Number(provId);
    const kind = Number(projectKind);
    const result = (code) => ({ ok: code >= 0, code, id: code >= 0 ? code : -1, nationId: nid, provId: pid, projectKind: kind, phase13: this.getPhase13() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_start_megaproject")) return result(-1);
    const n = this._nationCountP7();
    const provCount = this.snapshot?.provinces?.length ?? 0;
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-2);
    if (!Number.isInteger(pid) || pid < 0 || (provCount > 0 && pid >= provCount)) return result(-2);
    if (!Number.isInteger(kind) || kind < 0 || kind > 3) return result(-2);
    let rc;
    try { rc = this.wasm.sim_start_megaproject(this.handle, nid | 0, pid | 0, kind | 0); } catch { return result(-1); }
    if (rc >= 0) {
      this._readState();
      this._notify({ type: "megaproject", nationId: nid, provId: pid, projectKind: kind, id: rc });
    }
    return result(rc);
  }

  /**
   * Energiepolitik einer Nation aendern (Phase-13-ABI sim_set_energy_policy).
   * policySlot: 0 = Energiemix, 1 = Netztarife, 2 = Reserven, 3 = Umweltauflagen. mode: 0..3.
   * Kosten 150 Staatskasse, 8 Takte Cooldown.
   * Rueckgabe: { ok, code, nationId, policySlot, mode, phase13 }
   */
  setEnergyPolicy(nationId, policySlot, mode) {
    const nid = Number(nationId);
    const slot = Number(policySlot);
    const md = Number(mode);
    const result = (code) => ({ ok: code === 0, code, nationId: nid, policySlot: slot, mode: md, phase13: this.getPhase13() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_set_energy_policy")) return result(-1);
    const n = this._nationCountP7();
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-2);
    if (!Number.isInteger(slot) || slot < 0 || slot > 3 || !Number.isInteger(md) || md < 0 || md > 3) return result(-2);
    let rc;
    try { rc = this.wasm.sim_set_energy_policy(this.handle, nid | 0, slot | 0, md | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "energy_policy", nationId: nid, policySlot: slot, mode: md });
    }
    return result(rc);
  }

  /** Liefert den Phase-13-Block aus metrics.phase13 (global, Nationen, Provinzen, Verbundlinien, Megaprojekte). */
  getPhase13() {
    const p13 = this.metrics?.phase13;
    const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
    const emptyGlobal = {
      total_supply_mw: 0, total_demand_mw: 0, grid_balance_mw: 0,
      clean_share: 0, total_emissions_mt: 0, blackout_provinces: 0,
      active_megaprojects: 0, completed_megaprojects: 0,
    };
    if (!p13 || typeof p13 !== "object") {
      return { phase13: this.hasPhase13(), has_phase13: false, global: emptyGlobal, nations: [], provinces: [], grid_lines: [], megaprojects: [] };
    }
    const g = p13.global || {};
    const normPlants = (pl) => ({
      coal: Math.max(0, Math.round(num(pl?.coal))),
      hydro: Math.max(0, Math.round(num(pl?.hydro))),
      wind_solar: Math.max(0, Math.round(num(pl?.wind_solar))),
      oil_gas: Math.max(0, Math.round(num(pl?.oil_gas))),
      nuclear: Math.max(0, Math.round(num(pl?.nuclear))),
    });
    const nations = Array.isArray(p13.nations) ? p13.nations.map((n) => ({
      nation_id: Math.round(num(n.nation_id)),
      energy_supply_mw: num(n.energy_supply_mw),
      energy_demand_mw: num(n.energy_demand_mw),
      grid_balance_mw: num(n.grid_balance_mw),
      clean_share: num(n.clean_share),
      emissions_mt: num(n.emissions_mt),
      blackout_risk: num(n.blackout_risk),
      policies: Array.isArray(n.policies) && n.policies.length >= 4 ? n.policies.slice(0, 4).map((x) => Math.max(0, Math.min(3, Math.round(num(x, 1))))) : [1, 1, 1, 1],
      policy_cooldown: Math.max(0, Math.round(num(n.policy_cooldown))),
      plants: normPlants(n.plants),
      active_megaproject: n.active_megaproject && typeof n.active_megaproject === "object" ? { ...n.active_megaproject } : null,
      completed_megaprojects: Math.max(0, Math.round(num(n.completed_megaprojects))),
    })) : [];
    const provinces = Array.isArray(p13.provinces) ? p13.provinces.map((p) => ({
      prov_id: Math.round(num(p.prov_id)),
      nation_id: Math.round(num(p.nation_id)),
      energy_supply_mw: num(p.energy_supply_mw),
      energy_demand_mw: num(p.energy_demand_mw),
      grid_balance_mw: num(p.grid_balance_mw),
      clean_share: num(p.clean_share),
      emissions_mt: num(p.emissions_mt),
      blackout_risk: num(p.blackout_risk),
      dominant_plant: String(p.dominant_plant || "coal"),
      plant_cooldown: Math.max(0, Math.round(num(p.plant_cooldown))),
      plants: normPlants(p.plants),
    })) : [];
    const grid_lines = Array.isArray(p13.grid_lines) ? p13.grid_lines.map((gl) => ({
      from_prov: Math.round(num(gl.from_prov)),
      to_prov: Math.round(num(gl.to_prov)),
      nation_id: Math.round(num(gl.nation_id)),
      flow_mw: num(gl.flow_mw),
      stress: num(gl.stress),
    })) : [];
    const megaprojects = Array.isArray(p13.megaprojects) ? p13.megaprojects.map((mp) => ({
      id: Math.round(num(mp.id)),
      nation_id: Math.round(num(mp.nation_id)),
      prov_id: Math.round(num(mp.prov_id)),
      kind: String(mp.kind || "national_grid"),
      status: String(mp.status || "building"),
      progress: num(mp.progress),
    })) : [];
    return {
      phase13: this.hasPhase13(),
      has_phase13: Boolean(p13.has_phase13 ?? (nations.length > 0 || provinces.length > 0)),
      global: {
        total_supply_mw: num(g.total_supply_mw),
        total_demand_mw: num(g.total_demand_mw),
        grid_balance_mw: num(g.grid_balance_mw),
        clean_share: num(g.clean_share),
        total_emissions_mt: num(g.total_emissions_mt),
        blackout_provinces: Math.max(0, Math.round(num(g.blackout_provinces))),
        active_megaprojects: Math.max(0, Math.round(num(g.active_megaprojects))),
        completed_megaprojects: Math.max(0, Math.round(num(g.completed_megaprojects))),
      },
      nations,
      provinces,
      grid_lines,
      megaprojects,
    };
  }

  /** Liefert den Phase-13-Energiezustand einer einzelnen Nation (oder null). */
  getNationEnergy(nationId) {
    const nid = Number(nationId);
    return this.getPhase13().nations.find((n) => n.nation_id === nid) || null;
  }

  /** Liefert den Phase-13-Energiezustand einer einzelnen Provinz (oder null). */
  getProvinceEnergy(provId) {
    const pid = Number(provId);
    return this.getPhase13().provinces.find((p) => p.prov_id === pid) || null;
  }

  // ================================================================
  // Chunk 122 (Phase 14 — v14.0): Naturkatastrophen, Wetterextreme, Zivilschutz & Klimaanpassung
  // ================================================================

  /** Prueft, ob das geladene WASM-Modul die Phase-14-Exporte bereitstellt. */
  hasPhase14() {
    return this.mode === "wasm" && Boolean(this.handle) &&
      this._hasPhase2Export("sim_build_resilience") &&
      this._hasPhase2Export("sim_dispatch_relief") &&
      this._hasPhase2Export("sim_set_crisis_policy");
  }

  /**
   * Zivilschutz-Infrastruktur in einer Provinz ausbauen (Phase-14-ABI sim_build_resilience).
   * infraKind: 0 = levee (140), 1 = radar (125), 2 = shelter (160), 3 = reservoir (150). Stufen 0..3, Provinz-Cooldown 6.
   * Rueckgabecodes: >= 1 neue Stufe, -1 Handle, -2 Provinz/Typ, -3 Staatskasse, -4 Cooldown, -5 Maximalstufe 3.
   * Rueckgabe: { ok, code, level, provId, infraKind, phase14 }
   */
  buildResilience(provId, infraKind) {
    const pid = Number(provId);
    const kind = Number(infraKind);
    const result = (code) => ({ ok: code >= 1, code, level: code >= 1 ? code : 0, provId: pid, infraKind: kind, phase14: this.getPhase14() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_build_resilience")) return result(-1);
    const provCount = this.snapshot?.provinces?.length ?? 0;
    if (!Number.isInteger(pid) || pid < 0 || (provCount > 0 && pid >= provCount)) return result(-2);
    if (!Number.isInteger(kind) || kind < 0 || kind > 3) return result(-2);
    let rc;
    try { rc = this.wasm.sim_build_resilience(this.handle, pid | 0, kind | 0); } catch { return result(-1); }
    if (rc >= 1) {
      this._readState();
      this._notify({ type: "resilience_built", provId: pid, infraKind: kind, level: rc });
    }
    return result(rc);
  }

  /**
   * Sofort-Einsatz / Wiederaufbau entsenden (Phase-14-ABI sim_dispatch_relief).
   * reliefKind: 0 = emergency_rescue (120, 5 Takte, eigene Provinz), 1 = reconstruction (180, 8 Takte, eigene Provinz),
   * 2 = pact_convoy (140, 6 Takte, eigene oder fremde Provinz). Nation-Cooldown 6.
   * Rueckgabecodes: >= 0 Einsatz-id, -1 Handle, -2 Nation/Provinz/Eigentuemer/Typ, -3 Staatskasse, -4 Cooldown.
   * Rueckgabe: { ok, code, id, nationId, provId, reliefKind, phase14 }
   */
  dispatchRelief(nationId, provId, reliefKind) {
    const nid = Number(nationId);
    const pid = Number(provId);
    const kind = Number(reliefKind);
    const result = (code) => ({ ok: code >= 0, code, id: code >= 0 ? code : -1, nationId: nid, provId: pid, reliefKind: kind, phase14: this.getPhase14() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_dispatch_relief")) return result(-1);
    const n = this._nationCountP7();
    const provCount = this.snapshot?.provinces?.length ?? 0;
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-2);
    if (!Number.isInteger(pid) || pid < 0 || (provCount > 0 && pid >= provCount)) return result(-2);
    if (!Number.isInteger(kind) || kind < 0 || kind > 2) return result(-2);
    let rc;
    try { rc = this.wasm.sim_dispatch_relief(this.handle, nid | 0, pid | 0, kind | 0); } catch { return result(-1); }
    if (rc >= 0) {
      this._readState();
      this._notify({ type: "relief_dispatched", nationId: nid, provId: pid, reliefKind: kind, id: rc });
    }
    return result(rc);
  }

  /**
   * Zivilschutz- & Katastrophenpolitik einer Nation aendern (Phase-14-ABI sim_set_crisis_policy).
   * policySlot: 0 = Katastrophenfonds, 1 = Bauvorschriften, 2 = Frühwarnung & Evakuierung, 3 = Internationale Krisenhilfe. mode: 0..3.
   * Kosten 150 Staatskasse, 8 Takte Cooldown.
   * Rueckgabecodes: 0 Erfolg, -1 Handle, -2 Nation/Slot/Mode, -3 Staatskasse, -4 Cooldown, -5 Modus bereits aktiv.
   * Rueckgabe: { ok, code, nationId, policySlot, mode, phase14 }
   */
  setCrisisPolicy(nationId, policySlot, mode) {
    const nid = Number(nationId);
    const slot = Number(policySlot);
    const md = Number(mode);
    const result = (code) => ({ ok: code === 0, code, nationId: nid, policySlot: slot, mode: md, phase14: this.getPhase14() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_set_crisis_policy")) return result(-1);
    const n = this._nationCountP7();
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-2);
    if (!Number.isInteger(slot) || slot < 0 || slot > 3 || !Number.isInteger(md) || md < 0 || md > 3) return result(-2);
    let rc;
    try { rc = this.wasm.sim_set_crisis_policy(this.handle, nid | 0, slot | 0, md | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "crisis_policy", nationId: nid, policySlot: slot, mode: md });
    }
    return result(rc);
  }

  /** Liefert den Phase-14-Block aus metrics.phase14 (global, Nationen, Provinzen, Katastrophenherde, Einsätze). */
  getPhase14() {
    const p14 = this.metrics?.phase14;
    const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
    const HAZARDS = ["cyclone", "drought", "wildfire", "quake", "flood"];
    const RELIEFS = ["emergency_rescue", "reconstruction", "pact_convoy"];
    const emptyGlobal = {
      active_disasters: 0, total_disasters_seen: 0, mean_hazard_risk: 0, mean_damage: 0,
      mean_resilience: 0, active_relief_ops: 0, climate_hazard_multiplier: 1,
    };
    if (!p14 || typeof p14 !== "object") {
      return { phase14: this.hasPhase14(), has_phase14: false, global: emptyGlobal, nations: [], provinces: [], hazards: [], relief_ops: [] };
    }
    const g = p14.global || {};
    const normInfra = (inf) => ({
      levee: Math.max(0, Math.round(num(inf?.levee))),
      radar: Math.max(0, Math.round(num(inf?.radar))),
      shelter: Math.max(0, Math.round(num(inf?.shelter))),
      reservoir: Math.max(0, Math.round(num(inf?.reservoir))),
    });
    const nations = Array.isArray(p14.nations) ? p14.nations.map((n) => ({
      nation_id: Math.round(num(n.nation_id)),
      active_disasters: Math.max(0, Math.round(num(n.active_disasters))),
      mean_hazard_risk: num(n.mean_hazard_risk),
      mean_damage: num(n.mean_damage),
      resilience_index: num(n.resilience_index),
      relief_fund_spend: num(n.relief_fund_spend),
      policies: Array.isArray(n.policies) && n.policies.length >= 4 ? n.policies.slice(0, 4).map((x) => Math.max(0, Math.min(3, Math.round(num(x, 1))))) : [1, 1, 1, 1],
      policy_cooldown: Math.max(0, Math.round(num(n.policy_cooldown))),
      relief_cooldown: Math.max(0, Math.round(num(n.relief_cooldown))),
      infra: normInfra(n.infra),
    })) : [];
    const provinces = Array.isArray(p14.provinces) ? p14.provinces.map((p) => {
      const ad = String(p.active_disaster || "none");
      return {
        prov_id: Math.round(num(p.prov_id)),
        nation_id: Math.round(num(p.nation_id)),
        hazard_risk: num(p.hazard_risk),
        disaster_damage: num(p.disaster_damage),
        resilience_index: num(p.resilience_index),
        active_disaster: HAZARDS.includes(ad) ? ad : "none",
        active_severity: num(p.active_severity),
        infra: normInfra(p.infra),
      };
    }) : [];
    const hazards = Array.isArray(p14.hazards) ? p14.hazards.map((h) => ({
      id: Math.round(num(h.id)),
      prov_id: Math.round(num(h.prov_id)),
      nation_id: Math.round(num(h.nation_id)),
      kind: HAZARDS.includes(String(h.kind)) ? String(h.kind) : "cyclone",
      severity: num(h.severity),
      ticks_left: Math.max(0, Math.round(num(h.ticks_left))),
      damage_dealt: num(h.damage_dealt),
    })) : [];
    const relief_ops = Array.isArray(p14.relief_ops) ? p14.relief_ops.map((o) => ({
      id: Math.round(num(o.id)),
      nation_id: Math.round(num(o.nation_id)),
      prov_id: Math.round(num(o.prov_id)),
      kind: RELIEFS.includes(String(o.kind)) ? String(o.kind) : "emergency_rescue",
      progress: num(o.progress),
      ticks_left: Math.max(0, Math.round(num(o.ticks_left))),
    })) : [];
    return {
      phase14: this.hasPhase14(),
      has_phase14: Boolean(p14.has_phase14 ?? (nations.length > 0 || provinces.length > 0)),
      global: {
        active_disasters: Math.max(0, Math.round(num(g.active_disasters))),
        total_disasters_seen: Math.max(0, Math.round(num(g.total_disasters_seen))),
        mean_hazard_risk: num(g.mean_hazard_risk),
        mean_damage: num(g.mean_damage),
        mean_resilience: num(g.mean_resilience),
        active_relief_ops: Math.max(0, Math.round(num(g.active_relief_ops))),
        climate_hazard_multiplier: num(g.climate_hazard_multiplier, 1),
      },
      nations,
      provinces,
      hazards,
      relief_ops,
    };
  }

  /** Liefert den Phase-14-Krisenzustand einer einzelnen Nation (oder null). */
  getNationCrisis(nationId) {
    const nid = Number(nationId);
    return this.getPhase14().nations.find((n) => n.nation_id === nid) || null;
  }

  /** Liefert den Phase-14-Krisenzustand einer einzelnen Provinz (oder null). */
  getProvinceCrisis(provId) {
    const pid = Number(provId);
    return this.getPhase14().provinces.find((p) => p.prov_id === pid) || null;
  }

  /**
   * Phase-14-Ereigniserkennung für Audio-SFX (Vergleich mit dem vorherigen Aufruf):
   * - disaster_strike: neuer Katastrophenherd (id) oder total_disasters_seen gestiegen
   * - emergency_mobilized: neuer Einsatz (id) in relief_ops
   * - reconstruction_complete: Wiederaufbau-Einsatz verschwunden, nachdem er >= 75 % bzw. <= 1 Resttakt erreicht hatte
   * Rueckgabe: [{ type, provId, nationId, kind, intensity, tick }]
   */
  detectPhase14Events() {
    const p14 = this.getPhase14();
    const tick = Number(this.snapshot?.tick ?? this.metrics?.tick) || 0;
    const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    const cur = {
      tick,
      hazardIds: new Set(p14.hazards.map((h) => h.id)),
      seen: p14.global.total_disasters_seen,
      ops: new Map(p14.relief_ops.map((o) => [o.id, o])),
    };
    const prev = this._p14EventPrev;
    const events = [];
    if (prev && p14.has_phase14 && tick !== prev.tick) {
      let fresh = 0;
      for (const h of p14.hazards) {
        if (!prev.hazardIds.has(h.id)) {
          fresh++;
          events.push({ type: "disaster_strike", provId: h.prov_id, nationId: h.nation_id, kind: h.kind, intensity: clamp01(Math.max(0.35, h.severity)), tick });
        }
      }
      if (!fresh && cur.seen > prev.seen) {
        events.push({ type: "disaster_strike", provId: -1, nationId: -1, kind: "unknown", intensity: 0.6, tick });
      }
      for (const o of p14.relief_ops) {
        if (!prev.ops.has(o.id)) {
          events.push({ type: "emergency_mobilized", provId: o.prov_id, nationId: o.nation_id, kind: o.kind, intensity: 0.8, tick });
        }
      }
      for (const [id, o] of prev.ops) {
        if (!cur.ops.has(id) && o.kind === "reconstruction" && (o.progress >= 75 || o.ticks_left <= 1)) {
          events.push({ type: "reconstruction_complete", provId: o.prov_id, nationId: o.nation_id, kind: o.kind, intensity: 0.9, tick });
        }
      }
    }
    if (!prev || tick !== prev.tick) this._p14EventPrev = cur;
    return events;
  }

  /** Setzt die Phase-14-Ereigniserkennung zurueck (z. B. nach Welt-Neuaufbau). */
  resetPhase14Events() {
    this._p14EventPrev = null;
  }

  // ================================================================
  // Chunk 125 (Phase 15 — v15.0): Medien, Öffentliche Meinung, Cybersicherheit & Aufklärung
  // ================================================================

  /** Prueft, ob das geladene WASM-Modul die Phase-15-Exporte bereitstellt. */
  hasPhase15() {
    return this.mode === "wasm" && Boolean(this.handle) &&
      this._hasPhase2Export("sim_build_info_infra") &&
      this._hasPhase2Export("sim_launch_intel_op") &&
      this._hasPhase2Export("sim_set_info_policy");
  }

  /**
   * Informations-Infrastruktur in einer Provinz ausbauen (Phase-15-ABI sim_build_info_infra).
   * infraKind: 0 = broadcast_tower (120), 1 = fact_center (135), 2 = cyber_shield (155), 3 = intel_station (165). Stufen 0..3, Provinz-Cooldown 6.
   * Rueckgabecodes: 0 Erfolg, -1 Handle/Provinz, -2 Typ, -3 Budget, -4 Cooldown, -5 Maximalstufe 3.
   * Rueckgabe: { ok, code, provId, infraKind, level, phase15 }
   */
  buildInfoInfra(provId, infraKind) {
    const pid = Number(provId);
    const kind = Number(infraKind);
    const result = (code) => {
      const lv = code === 0 ? (this.getProvinceInfo(pid)?.infra?.[kind] ?? 0) : 0;
      return { ok: code === 0, code, provId: pid, infraKind: kind, level: lv, phase15: this.getPhase15() };
    };
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_build_info_infra")) return result(-1);
    const provCount = this.snapshot?.provinces?.length ?? 0;
    if (!Number.isInteger(pid) || pid < 0 || (provCount > 0 && pid >= provCount)) return result(-1);
    if (!Number.isInteger(kind) || kind < 0 || kind > 3) return result(-2);
    let rc;
    try { rc = this.wasm.sim_build_info_infra(this.handle, pid | 0, kind | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "info_infra_built", provId: pid, infraKind: kind });
    }
    return result(rc);
  }

  /**
   * Aufklärungs- oder Medien-Operation starten (Phase-15-ABI sim_launch_intel_op).
   * opKind: 0 = counter_intel (110, 8 Takte, Selbstziel erlaubt), 1 = tech_espionage (160, 10 Takte),
   * 2 = media_diplomacy (130, 8 Takte), 3 = cyber_disruption (180, 8 Takte); 1..3 nur gegen fremde Nation. Nation-Cooldown 6.
   * Rueckgabecodes: 0 Erfolg, -1 Handle/Nation/Ziel, -2 Typ oder unzulaessiges Selbstziel, -3 Budget, -4 Cooldown.
   * Rueckgabe: { ok, code, nationId, targetNationId, opKind, phase15 }
   */
  launchIntelOp(nationId, targetNationId, opKind) {
    const nid = Number(nationId);
    const tid = Number(targetNationId);
    const kind = Number(opKind);
    const result = (code) => ({ ok: code === 0, code, nationId: nid, targetNationId: tid, opKind: kind, phase15: this.getPhase15() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_launch_intel_op")) return result(-1);
    const n = this._nationCountP7();
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-1);
    if (!Number.isInteger(tid) || tid < 0 || (n > 0 && tid >= n)) return result(-1);
    if (!Number.isInteger(kind) || kind < 0 || kind > 3) return result(-2);
    if (kind >= 1 && nid === tid) return result(-2);
    let rc;
    try { rc = this.wasm.sim_launch_intel_op(this.handle, nid | 0, tid | 0, kind | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "intel_op_launched", nationId: nid, targetNationId: tid, opKind: kind });
    }
    return result(rc);
  }

  /**
   * Medien- & Informationspolitik einer Nation setzen (Phase-15-ABI sim_set_info_policy).
   * policySlot: 0 = Medienordnung, 1 = Cybersicherheit, 2 = Aufklärungsdoktrin, 3 = Transparenz & Open Data. mode: 0..3.
   * Rueckgabecodes: 0 Erfolg, -1 Handle/Nation, -2 Slot/Mode.
   * Rueckgabe: { ok, code, nationId, policySlot, mode, phase15 }
   */
  setInfoPolicy(nationId, policySlot, mode) {
    const nid = Number(nationId);
    const slot = Number(policySlot);
    const md = Number(mode);
    const result = (code) => ({ ok: code === 0, code, nationId: nid, policySlot: slot, mode: md, phase15: this.getPhase15() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_set_info_policy")) return result(-1);
    const n = this._nationCountP7();
    if (!Number.isInteger(nid) || nid < 0 || (n > 0 && nid >= n)) return result(-1);
    if (!Number.isInteger(slot) || slot < 0 || slot > 3 || !Number.isInteger(md) || md < 0 || md > 3) return result(-2);
    let rc;
    try { rc = this.wasm.sim_set_info_policy(this.handle, nid | 0, slot | 0, md | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify({ type: "info_policy", nationId: nid, policySlot: slot, mode: md });
    }
    return result(rc);
  }

  /** Liefert den Phase-15-Block aus metrics.phase15 (summary, Provinzen, Nationen, aktive Operationen, jüngste Ereignisse). */
  getPhase15() {
    const p15 = this.metrics?.phase15;
    const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
    const c01 = (v) => Math.max(0, Math.min(1, num(v)));
    const OPS = ["counter_intel", "tech_espionage", "media_diplomacy", "cyber_disruption"];
    const opKind = (k) => {
      if (typeof k === "number" || (typeof k === "string" && /^\d+$/.test(k))) return OPS[Math.round(Number(k))] || "counter_intel";
      return OPS.includes(String(k)) ? String(k) : "counter_intel";
    };
    const emptySummary = {
      avg_public_trust: 0, avg_info_security: 0, avg_media_reach: 0, avg_disinfo: 0, press_freedom_avg: 0,
      active_ops: 0, cyber_incidents_total: 0, detected_ops_total: 0, infra_total: 0,
    };
    if (!p15 || typeof p15 !== "object") {
      return { phase15: this.hasPhase15(), has_phase15: false, summary: emptySummary, provinces: [], nations: [], active_ops: [], recent_events: [] };
    }
    const sm = p15.summary || {};
    const normInfra = (inf) => {
      if (Array.isArray(inf)) return [0, 1, 2, 3].map((i) => Math.max(0, Math.min(3, Math.round(num(inf[i])))));
      if (inf && typeof inf === "object") return ["broadcast_tower", "fact_center", "cyber_shield", "intel_station"].map((k) => Math.max(0, Math.min(3, Math.round(num(inf[k])))));
      return [0, 0, 0, 0];
    };
    const provinces = Array.isArray(p15.provinces) ? p15.provinces.map((p) => ({
      prov_id: Math.round(num(p.prov_id)),
      nation_id: Math.round(num(p.nation_id)),
      public_trust: c01(p.public_trust),
      info_security: c01(p.info_security),
      media_reach: c01(p.media_reach),
      disinfo_pressure: c01(p.disinfo_pressure),
      infra: normInfra(p.infra),
      build_cooldown: Math.max(0, Math.round(num(p.build_cooldown))),
    })) : [];
    const nations = Array.isArray(p15.nations) ? p15.nations.map((n) => ({
      nation_id: Math.round(num(n.nation_id)),
      press_freedom: c01(n.press_freedom),
      avg_public_trust: c01(n.avg_public_trust),
      avg_info_security: c01(n.avg_info_security),
      avg_media_reach: c01(n.avg_media_reach),
      avg_disinfo: c01(n.avg_disinfo),
      intel_budget_spent: num(n.intel_budget_spent),
      op_cooldown: Math.max(0, Math.round(num(n.op_cooldown))),
      active_ops_count: Math.max(0, Math.round(num(n.active_ops_count))),
      detected_ops_count: Math.max(0, Math.round(num(n.detected_ops_count))),
      cyber_incidents_count: Math.max(0, Math.round(num(n.cyber_incidents_count))),
      policies: Array.isArray(n.policies) && n.policies.length >= 4 ? n.policies.slice(0, 4).map((x) => Math.max(0, Math.min(3, Math.round(num(x, 1))))) : [1, 1, 1, 1],
    })) : [];
    const active_ops = Array.isArray(p15.active_ops) ? p15.active_ops.map((o) => ({
      id: Math.round(num(o.id)),
      nation_id: Math.round(num(o.nation_id)),
      target_nation_id: Math.round(num(o.target_nation_id)),
      kind: opKind(o.kind),
      ticks_left: Math.max(0, Math.round(num(o.ticks_left))),
      intensity: c01(o.intensity),
      detected: Boolean(o.detected),
    })) : [];
    const recent_events = Array.isArray(p15.recent_events) ? p15.recent_events.map((e) => ({
      tick: Math.max(0, Math.round(num(e.tick))),
      nation_id: Math.round(num(e.nation_id)),
      target_nation_id: Math.round(num(e.target_nation_id)),
      kind: opKind(e.kind),
      outcome: String(e.outcome ?? ""),
      summary: String(e.summary ?? ""),
    })) : [];
    return {
      phase15: this.hasPhase15(),
      has_phase15: Boolean(p15.has_phase15 ?? (nations.length > 0 || provinces.length > 0)),
      summary: {
        avg_public_trust: c01(sm.avg_public_trust),
        avg_info_security: c01(sm.avg_info_security),
        avg_media_reach: c01(sm.avg_media_reach),
        avg_disinfo: c01(sm.avg_disinfo),
        press_freedom_avg: c01(sm.press_freedom_avg),
        active_ops: Math.max(0, Math.round(num(sm.active_ops, active_ops.length))),
        cyber_incidents_total: Math.max(0, Math.round(num(sm.cyber_incidents_total))),
        detected_ops_total: Math.max(0, Math.round(num(sm.detected_ops_total))),
        infra_total: Math.max(0, Math.round(num(sm.infra_total))),
      },
      provinces,
      nations,
      active_ops,
      recent_events,
    };
  }

  /** Liefert den Phase-15-Informationszustand einer einzelnen Nation (oder null). */
  getNationInfo(nationId) {
    const nid = Number(nationId);
    return this.getPhase15().nations.find((n) => n.nation_id === nid) || null;
  }

  /** Liefert den Phase-15-Informationszustand einer einzelnen Provinz (oder null). */
  getProvinceInfo(provId) {
    const pid = Number(provId);
    return this.getPhase15().provinces.find((p) => p.prov_id === pid) || null;
  }

  /**
   * Phase-15-Ereigniserkennung für Audio-SFX (Vergleich mit dem vorherigen Aufruf):
   * - intel_op_launched: neue aktive Operation (id) oder neues Ereignis mit outcome "launched"
   * - cyber_alert: cyber_incidents_total gestiegen, detected_ops_total gestiegen oder Operation neu als entdeckt markiert
   * - trust_milestone: avg_public_trust überquert 0,80 von unten
   * Rueckgabe: [{ type, nationId, targetNationId, kind, intensity, tick }]
   */
  detectPhase15Events() {
    const p15 = this.getPhase15();
    const tick = Number(this.snapshot?.tick ?? this.metrics?.tick) || 0;
    const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    const cur = {
      tick,
      opIds: new Set(p15.active_ops.map((o) => o.id)),
      detectedIds: new Set(p15.active_ops.filter((o) => o.detected).map((o) => o.id)),
      launched: new Set(p15.recent_events.filter((e) => e.outcome === "launched").map((e) => e.tick + ":" + e.nation_id + ":" + e.target_nation_id + ":" + e.kind)),
      cyber: p15.summary.cyber_incidents_total,
      detected: p15.summary.detected_ops_total,
      trust: p15.summary.avg_public_trust,
    };
    const prev = this._p15EventPrev;
    const events = [];
    if (prev && p15.has_phase15 && tick !== prev.tick) {
      let launched = false;
      for (const o of p15.active_ops) {
        if (!prev.opIds.has(o.id)) {
          launched = true;
          events.push({ type: "intel_op_launched", nationId: o.nation_id, targetNationId: o.target_nation_id, kind: o.kind, intensity: clamp01(Math.max(0.4, o.intensity)), tick });
        }
      }
      if (!launched) {
        for (const key of cur.launched) {
          if (!prev.launched.has(key)) {
            const [, nid, tid, kind] = key.split(":");
            events.push({ type: "intel_op_launched", nationId: Number(nid), targetNationId: Number(tid), kind, intensity: 0.7, tick });
            break;
          }
        }
      }
      const newlyDetected = [...cur.detectedIds].some((id) => !prev.detectedIds.has(id));
      if (cur.cyber > prev.cyber || cur.detected > prev.detected || newlyDetected) {
        events.push({ type: "cyber_alert", nationId: -1, targetNationId: -1, kind: cur.cyber > prev.cyber ? "cyber_incident" : "detected_op", intensity: 0.85, tick });
      }
      if (prev.trust < 0.8 && cur.trust >= 0.8) {
        events.push({ type: "trust_milestone", nationId: -1, targetNationId: -1, kind: "public_trust", intensity: clamp01(cur.trust), tick });
      }
    }
    if (!prev || tick !== prev.tick) this._p15EventPrev = cur;
    return events;
  }

  /** Setzt die Phase-15-Ereigniserkennung zurueck (z. B. nach Welt-Neuaufbau). */
  resetPhase15Events() {
    this._p15EventPrev = null;
  }

  // ================================================================
  // Chunk 128 (Phase 16 — v16.0): Gesundheitswesen, Epidemiologie, Biotech & Lebensqualität
  // ================================================================

  /** Prüft, ob das geladene WASM-Modul die Phase-16-Exporte bereitstellt. */
  hasPhase16() {
    return this.mode === "wasm" && Boolean(this.handle) &&
      this._hasPhase2Export("sim_build_health_infra") &&
      this._hasPhase2Export("sim_launch_health_campaign") &&
      this._hasPhase2Export("sim_set_health_policy");
  }

  /**
   * Gesundheits-Infrastruktur in einer Provinz errichten (Phase-16-ABI sim_build_health_infra).
   * infraKind: 0 = clinic (110), 1 = research_hospital (170), 2 = water_sanitation (130), 3 = biotech_lab (190).
   * Bitmaske health_infra_mask (1<<0 .. 1<<3), Provinz-Cooldown 4 Takte.
   * Rückgabecodes: 0 Erfolg, -1 Handle, -2 prov_id, -3 infra_kind, -4 Budget/Cooldown/Bit gesetzt.
   */
  buildHealthInfra(provId, infraKind) {
    const pid = Number(provId);
    const kind = Number(infraKind);
    const result = (code) => {
      const p16 = this.getPhase16();
      const pr = p16.provinces.find((p) => p.prov_id === pid);
      return { ok: code === 0, code, provId: pid, infraKind: kind, infraMask: pr ? pr.infra_mask : 0, phase16: p16 };
    };
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_build_health_infra")) return result(-1);
    const provCount = this.snapshot?.provinces?.length ?? 0;
    if (!Number.isInteger(pid) || pid < 0 || (provCount > 0 && pid >= provCount)) return result(-2);
    if (!Number.isInteger(kind) || kind < 0 || kind > 3) return result(-3);
    let rc;
    try { rc = this.wasm.sim_build_health_infra(this.handle, pid | 0, kind | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify?.({ type: "health_infra_built", provId: pid, infraKind: kind });
    }
    return result(rc);
  }

  /**
   * Nationale oder provinzielle Gesundheitskampagne starten (Phase-16-ABI sim_launch_health_campaign).
   * campaignKind: 0 = vaccination_drive (120, 10t), 1 = quarantine_protocol (100, 8t),
   * 2 = medical_aid (140, 8t), 3 = biotech_grant (180, 12t). Nation-Cooldown 5, Cap 6.
   * targetProvId: >= 0 (Provinz) oder -1 (national).
   * Rückgabecodes: 0 Erfolg, -1 Handle, -2 nation_id/target_prov_id, -3 campaign_kind, -4 Budget/Cooldown/Cap.
   */
  launchHealthCampaign(nationId, campaignKind, targetProvId = -1) {
    const nid = Number(nationId);
    const kind = Number(campaignKind);
    const tpid = targetProvId === null || targetProvId === undefined ? -1 : Number(targetProvId);
    const result = (code) => ({ ok: code === 0, code, nationId: nid, campaignKind: kind, targetProvId: tpid, phase16: this.getPhase16() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_launch_health_campaign")) return result(-1);
    if (!Number.isInteger(nid) || nid < 0) return result(-2);
    if (!Number.isInteger(tpid) || tpid < -1) return result(-2);
    if (!Number.isInteger(kind) || kind < 0 || kind > 3) return result(-3);
    let rc;
    try { rc = this.wasm.sim_launch_health_campaign(this.handle, nid | 0, kind | 0, tpid | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify?.();
    }
    return result(rc);
  }

  /**
   * 4x4 Gesundheitspolitik einer Nation setzen (Phase-16-ABI sim_set_health_policy).
   * policySlot 0..3: 0=Versorgungssystem, 1=Epidemie-Protokoll, 2=Prävention & Umweltmedizin, 3=Biotech-Strategie.
   * mode 0..3. Rückgabecodes: 0 Erfolg, -1 Handle, -2 nation_id, -3 policy_slot/mode.
   */
  setHealthPolicy(nationId, policySlot, mode) {
    const nid = Number(nationId);
    const slot = Number(policySlot);
    const m = Number(mode);
    const result = (code) => ({ ok: code === 0, code, nationId: nid, policySlot: slot, mode: m, phase16: this.getPhase16() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_set_health_policy")) return result(-1);
    if (!Number.isInteger(nid) || nid < 0) return result(-2);
    if (!Number.isInteger(slot) || slot < 0 || slot > 3 || !Number.isInteger(m) || m < 0 || m > 3) return result(-3);
    let rc;
    try { rc = this.wasm.sim_set_health_policy(this.handle, nid | 0, slot | 0, m | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify?.();
    }
    return result(rc);
  }

  /** Normalisierter Zugriff auf metrics.phase16 (Gesundheitswesen, Epidemiologie, Biotech & Lebensqualität). */
  getPhase16() {
    const p16 = this.metrics && this.metrics.phase16;
    const num = (v, fb = 0) => (Number.isFinite(Number(v)) ? Number(v) : fb);
    const c01 = (v, fb = 0) => Math.max(0, Math.min(1, num(v, fb)));
    const OB_KINDS = ["respiratory", "waterborne", "vector", "zoonotic"];
    const CP_KINDS = ["vaccination_drive", "quarantine_protocol", "medical_aid", "biotech_grant"];
    const obKind = (k) => (typeof k === "number" ? (OB_KINDS[k] || "respiratory") : String(k || "respiratory"));
    const cpKind = (k) => (typeof k === "number" ? (CP_KINDS[k] || "vaccination_drive") : String(k || "vaccination_drive"));
    const emptySummary = {
      avg_health_index: 0, avg_epidemic_risk: 0, avg_care_capacity: 0, avg_sanitation: 0,
      avg_life_expectancy: 0, active_outbreaks_count: 0, active_campaigns_count: 0,
      total_infra_count: 0, global_vaccination_rate: 0,
    };
    if (!p16 || typeof p16 !== "object") {
      return { phase16: this.hasPhase16(), has_phase16: false, summary: emptySummary, provinces: [], nations: [], active_outbreaks: [], active_campaigns: [], health_events: [] };
    }
    const sm = p16.summary || {};
    const provinces = Array.isArray(p16.provinces) ? p16.provinces.map((p) => {
      const pid = Math.round(num(p.id ?? p.prov_id));
      const mask = Math.max(0, Math.min(15, Math.round(num(p.infra_mask))));
      return {
        id: pid,
        prov_id: pid,
        nation_id: Math.round(num(p.nation_id)),
        health_index: c01(p.health_index),
        epidemic_risk: c01(p.epidemic_risk),
        care_capacity: c01(p.care_capacity),
        sanitation: c01(p.sanitation),
        outbreak_severity: c01(p.outbreak_severity),
        life_expectancy: Math.max(0, num(p.life_expectancy)),
        infra_mask: mask,
      };
    }) : [];
    const nations = Array.isArray(p16.nations) ? p16.nations.map((n) => {
      const nid = Math.round(num(n.id ?? n.nation_id));
      return {
        id: nid,
        nation_id: nid,
        avg_health_index: c01(n.avg_health_index),
        avg_epidemic_risk: c01(n.avg_epidemic_risk),
        care_coverage: c01(n.care_coverage),
        vaccination_rate: c01(n.vaccination_rate),
        health_spending: num(n.health_spending),
        biotech_progress: c01(n.biotech_progress),
        outbreak_count: Math.max(0, Math.round(num(n.outbreak_count))),
        policies: Array.isArray(n.policies) && n.policies.length >= 4 ? n.policies.slice(0, 4).map((x) => Math.max(0, Math.min(3, Math.round(num(x, 1))))) : [1, 1, 1, 1],
      };
    }) : [];
    const active_outbreaks = Array.isArray(p16.active_outbreaks) ? p16.active_outbreaks.map((o) => ({
      id: Math.round(num(o.id)),
      prov_id: Math.round(num(o.prov_id)),
      nation_id: Math.round(num(o.nation_id)),
      kind: obKind(o.kind),
      severity: c01(o.severity),
      ticks_remaining: Math.max(0, Math.round(num(o.ticks_remaining))),
      spread_count: Math.max(0, Math.round(num(o.spread_count))),
    })) : [];
    const active_campaigns = Array.isArray(p16.active_campaigns) ? p16.active_campaigns.map((c) => ({
      id: Math.round(num(c.id)),
      nation_id: Math.round(num(c.nation_id)),
      target_prov_id: Math.round(num(c.target_prov_id, -1)),
      kind: cpKind(c.kind),
      progress: c01(c.progress),
      ticks_remaining: Math.max(0, Math.round(num(c.ticks_remaining))),
      effectiveness: c01(c.effectiveness),
    })) : [];
    const health_events = Array.isArray(p16.health_events) ? p16.health_events.map((e) => ({
      tick: Math.max(0, Math.round(num(e.tick))),
      kind: String(e.kind ?? ""),
      nation_id: Math.round(num(e.nation_id, -1)),
      prov_id: Math.round(num(e.prov_id, -1)),
      label: String(e.label ?? ""),
    })) : [];
    return {
      phase16: this.hasPhase16(),
      has_phase16: Boolean(p16.has_phase16 ?? (nations.length > 0 || provinces.length > 0)),
      summary: {
        avg_health_index: c01(sm.avg_health_index),
        avg_epidemic_risk: c01(sm.avg_epidemic_risk),
        avg_care_capacity: c01(sm.avg_care_capacity),
        avg_sanitation: c01(sm.avg_sanitation),
        avg_life_expectancy: Math.max(0, num(sm.avg_life_expectancy)),
        active_outbreaks_count: Math.max(0, Math.round(num(sm.active_outbreaks_count, active_outbreaks.length))),
        active_campaigns_count: Math.max(0, Math.round(num(sm.active_campaigns_count, active_campaigns.length))),
        total_infra_count: Math.max(0, Math.round(num(sm.total_infra_count))),
        global_vaccination_rate: c01(sm.global_vaccination_rate),
      },
      provinces,
      nations,
      active_outbreaks,
      active_campaigns,
      health_events,
    };
  }

  /** Liefert den Phase-16-Gesundheitszustand einer einzelnen Nation (oder null). */
  getNationHealth(nationId) {
    const nid = Number(nationId);
    return this.getPhase16().nations.find((n) => n.nation_id === nid) || null;
  }

  /**
   * Phase-16-Ereigniserkennung für Audio-SFX (Vergleich mit dem vorherigen Aufruf):
   * - outbreak_alert: neuer aktiver Ausbruch (id) oder active_outbreaks_count gestiegen
   * - vaccine_breakthrough: maximale nations.biotech_progress überquert 0.50 / 0.75 / 0.95 oder global_vaccination_rate überquert 0.75
   * - health_milestone: avg_health_index überquert 0.75 oder avg_life_expectancy überquert 78.0
   * Rückgabe: [{ type, nationId, provId, kind, intensity, tick }]
   */
  detectPhase16Events() {
    const p16 = this.getPhase16();
    const tick = Number(this.snapshot?.tick ?? this.metrics?.tick) || 0;
    const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
    const maxBiotech = p16.nations.reduce((m, n) => Math.max(m, n.biotech_progress || 0), 0);
    const cur = {
      tick,
      outbreakIds: new Set(p16.active_outbreaks.map((o) => o.id)),
      outbreakCount: p16.summary.active_outbreaks_count,
      maxBiotech,
      vacc: p16.summary.global_vaccination_rate,
      health: p16.summary.avg_health_index,
      lifeExp: p16.summary.avg_life_expectancy,
    };
    const prev = this._p16EventPrev;
    const events = [];
    if (prev && p16.has_phase16 && tick !== prev.tick) {
      let triggeredOutbreak = false;
      for (const o of p16.active_outbreaks) {
        if (!prev.outbreakIds.has(o.id)) {
          triggeredOutbreak = true;
          events.push({ type: "outbreak_alert", nationId: o.nation_id, provId: o.prov_id, kind: o.kind, intensity: clamp01(Math.max(0.45, o.severity)), tick });
        }
      }
      if (!triggeredOutbreak && cur.outbreakCount > prev.outbreakCount) {
        events.push({ type: "outbreak_alert", nationId: -1, provId: -1, kind: "outbreak", intensity: 0.75, tick });
      }
      const bioStep = (v) => (v >= 0.95 ? 3 : v >= 0.75 ? 2 : v >= 0.5 ? 1 : 0);
      if (bioStep(cur.maxBiotech) > bioStep(prev.maxBiotech) || (prev.vacc < 0.75 && cur.vacc >= 0.75)) {
        events.push({ type: "vaccine_breakthrough", nationId: -1, provId: -1, kind: "biotech", intensity: clamp01(Math.max(cur.maxBiotech, cur.vacc)), tick });
      }
      if ((prev.health < 0.75 && cur.health >= 0.75) || (prev.lifeExp < 78.0 && cur.lifeExp >= 78.0)) {
        events.push({ type: "health_milestone", nationId: -1, provId: -1, kind: "health_index", intensity: clamp01(cur.health), tick });
      }
    }
    if (!prev || tick !== prev.tick) this._p16EventPrev = cur;
    return events;
  }

  /** Setzt die Phase-16-Ereigniserkennung zurück (z. B. nach Welt-Neuaufbau). */
  resetPhase16Events() {
    this._p16EventPrev = null;
  }

  // ================================================================
  // Phase 17 (v17.0): Rechtsstaat, Justiz, Kriminalität & Korruption
  // ================================================================

  hasPhase17() {
    return this.mode === "wasm" && Boolean(this.handle) &&
      this._hasPhase2Export("sim_build_justice_infra") &&
      this._hasPhase2Export("sim_launch_justice_op") &&
      this._hasPhase2Export("sim_set_justice_policy") &&
      this._hasPhase2Export("sim_get_justice_json");
  }

  buildJusticeInfra(provId, infraKind) {
    const pid = Number(provId);
    const kind = Number(infraKind);
    const result = (code) => {
      const p17 = this.getPhase17();
      const pr = p17.provinces.find((p) => p.prov_id === pid);
      return { ok: code === 0, code, provId: pid, infraKind: kind, infraMask: pr ? pr.infra_mask : 0, phase17: p17 };
    };
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_build_justice_infra")) return result(-1);
    const provCount = this.snapshot?.provinces?.length ?? 0;
    if (!Number.isInteger(pid) || pid < 0 || (provCount > 0 && pid >= provCount)) return result(-2);
    if (!Number.isInteger(kind) || kind < 0 || kind > 3) return result(-3);
    let rc;
    try { rc = this.wasm.sim_build_justice_infra(this.handle, pid | 0, kind | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify?.({ type: "justice_infra_built", provId: pid, infraKind: kind });
    }
    return result(rc);
  }

  launchJusticeOp(a, b, c) {
    const twoArg = arguments.length <= 2;
    const nid = twoArg ? 0 : Number(a);
    const kind = twoArg ? Number(b) : Number(b);
    const tpid = twoArg ? Number(a) : Number(c ?? -1);
    const result = (code) => ({ ok: code === 0, code, nationId: nid, opKind: kind, targetProvId: tpid, phase17: this.getPhase17() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_launch_justice_op")) return result(-1);
    if (!Number.isInteger(nid) || nid < 0) return result(-2);
    if (!Number.isInteger(kind) || kind < 0 || kind > 3) return result(-3);
    let rc;
    try { rc = this.wasm.sim_launch_justice_op(this.handle, Number.isInteger(tpid) ? tpid | 0 : -1, kind | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify?.({ type: "justice_op_launched", nationId: nid, opKind: kind, targetProvId: tpid });
    }
    return result(rc);
  }

  setJusticePolicy(a, b, c) {
    const twoArg = arguments.length <= 2;
    const nid = twoArg ? 0 : Number(a);
    const slot = twoArg ? Number(a) : Number(b);
    const m = twoArg ? Number(b) : Number(c);
    const result = (code) => ({ ok: code === 0, code, nationId: nid, policySlot: slot, mode: m, phase17: this.getPhase17() });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_set_justice_policy")) return result(-1);
    if (!Number.isInteger(nid) || nid < 0) return result(-2);
    if (!Number.isInteger(slot) || slot < 0 || slot > 3) return result(-3);
    if (!Number.isInteger(m) || m < 0 || m > 3) return result(-4);
    let rc;
    try { rc = this.wasm.sim_set_justice_policy(this.handle, slot | 0, m | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify?.({ type: "justice_policy_changed", nationId: nid, policySlot: slot, mode: m });
    }
    return result(rc);
  }

  getPhase17() {
    const c01 = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0; };
    const emptySummary = {
      avg_rule_of_law: 0, avg_crime_rate: 0, avg_corruption_index: 0,
      avg_judicial_capacity: 0, avg_civic_order: 0, fiscal_leakage_pct: 0,
      active_ops_count: 0, active_scandals_count: 0,
    };
    if (!this.hasPhase17()) {
      return { phase17: false, has_phase17: false, summary: emptySummary, provinces: [], nations: [], active_ops: [], scandals: [], active_scandals: [], justice_events: [] };
    }
    let raw = (this.metrics && this.metrics.phase17 && typeof this.metrics.phase17 === "object") ? this.metrics.phase17 : null;
    if (!raw) {
      try {
        const ptr = this.wasm.sim_get_justice_json(this.handle) >>> 0;
        const len = typeof this.wasm.sim_get_justice_json_len === "function" ? (this.wasm.sim_get_justice_json_len(this.handle) >>> 0) : 0;
        if (ptr && len && this.wasm.memory) {
          const jsonStr = new TextDecoder("utf-8").decode(new Uint8Array(this.wasm.memory.buffer, ptr, len));
          if (jsonStr) raw = JSON.parse(jsonStr);
        }
      } catch { raw = null; }
    }
    if (!raw || typeof raw !== "object") {
      return { phase17: true, has_phase17: false, summary: emptySummary, provinces: [], nations: [], active_ops: [], scandals: [], active_scandals: [], justice_events: [] };
    }
    const provinces = (Array.isArray(raw.provinces) ? raw.provinces : []).map((p) => ({
      prov_id: Number(p.prov_id ?? p.id ?? 0) | 0,
      nation_id: Number(p.nation_id ?? p.owner ?? 0) | 0,
      rule_of_law: c01(p.rule_of_law),
      crime_rate: c01(p.crime_rate),
      corruption_index: c01(p.corruption_index),
      judicial_capacity: c01(p.judicial_capacity),
      civic_order: c01(p.civic_order),
      infra_mask: Number(p.infra_mask ?? p.justice_infra_mask ?? 0) & 0x0f,
      cooldown: Math.max(0, Number(p.cooldown ?? 0) | 0),
    }));
    const nations = (Array.isArray(raw.nations) ? raw.nations : []).map((n) => ({
      nation_id: Number(n.nation_id ?? n.id ?? 0) | 0,
      avg_rule_of_law: c01(n.avg_rule_of_law ?? n.rule_of_law),
      avg_crime_rate: c01(n.avg_crime_rate ?? n.crime_rate),
      avg_corruption_index: c01(n.avg_corruption_index ?? n.corruption_index),
      avg_judicial_capacity: c01(n.avg_judicial_capacity ?? n.judicial_capacity),
      avg_civic_order: c01(n.avg_civic_order ?? n.civic_order),
      fiscal_leakage_pct: Math.max(0, (Number(n.fiscal_leakage_pct) || 0) <= 1 ? (Number(n.fiscal_leakage_pct) || 0) * 100 : (Number(n.fiscal_leakage_pct) || 0)),
      policies: Array.isArray(n.policies) ? n.policies.slice(0, 4).map((x) => Math.max(0, Math.min(3, Number(x) | 0))) : [1, 1, 1, 1],
      op_cooldown: Math.max(0, Number(n.op_cooldown ?? 0) | 0),
    }));
    const active_ops = Array.isArray(raw.active_ops) ? raw.active_ops.slice(0, 6) : [];
    const scandals = Array.isArray(raw.scandals ?? raw.active_scandals) ? (raw.scandals ?? raw.active_scandals).slice(0, 4) : [];
    const justice_events = Array.isArray(raw.justice_events ?? raw.events) ? (raw.justice_events ?? raw.events).slice(-16) : [];
    const sm = raw.summary && typeof raw.summary === "object" ? raw.summary : {};
    const avgOf = (arr, k) => (arr.length ? arr.reduce((a, x) => a + (Number(x[k]) || 0), 0) / arr.length : 0);
    return {
      phase17: true,
      has_phase17: true,
      summary: {
        avg_rule_of_law: c01(sm.avg_rule_of_law ?? avgOf(provinces, "rule_of_law")),
        avg_crime_rate: c01(sm.avg_crime_rate ?? avgOf(provinces, "crime_rate")),
        avg_corruption_index: c01(sm.avg_corruption_index ?? avgOf(provinces, "corruption_index")),
        avg_judicial_capacity: c01(sm.avg_judicial_capacity ?? avgOf(provinces, "judicial_capacity")),
        avg_civic_order: c01(sm.avg_civic_order ?? avgOf(provinces, "civic_order")),
        fiscal_leakage_pct: Math.max(0, (() => { const v = Number(sm.fiscal_leakage_pct ?? raw.fiscal_leakage_pct ?? avgOf(nations, "fiscal_leakage_pct")) || 0; return v <= 1 ? v * 100 : v; })()),
        active_ops_count: active_ops.length,
        active_scandals_count: scandals.length,
      },
      provinces, nations, active_ops, scandals, active_scandals: scandals, justice_events,
    };
  }

  getNationJustice(nationId) {
    const nid = Number(nationId);
    return this.getPhase17().nations.find((n) => n.nation_id === nid) || null;
  }

  detectPhase17Events() {
    const p17 = this.getPhase17();
    const tick = Number(this.snapshot?.tick) || 0;
    const events = [];
    if (!p17.has_phase17) return events;
    const cur = {
      tick,
      scandals: p17.scandals.length,
      ops: p17.active_ops.length,
      rol: p17.summary.avg_rule_of_law,
      corr: p17.summary.avg_corruption_index,
    };
    const prev = this._p17EventPrev;
    if (prev && tick !== prev.tick) {
      if (cur.scandals > prev.scandals) {
        events.push({ type: "corruption_scandal", nationId: -1, provId: -1, kind: "scandal", intensity: Math.max(0.4, cur.corr), tick });
      }
      if (cur.ops > prev.ops) {
        events.push({ type: "court_verdict", nationId: -1, provId: -1, kind: "op", intensity: 0.6, tick });
      }
      if (prev.rol < 0.78 && cur.rol >= 0.78) {
        events.push({ type: "justice_milestone", nationId: -1, provId: -1, kind: "rule_of_law", intensity: cur.rol, tick });
      }
    }
    if (!prev || tick !== prev.tick) this._p17EventPrev = cur;
    return events;
  }

  resetPhase17Events() {
    this._p17EventPrev = null;
  }

  // ================================================================
  // Phase 18 (v18.0): Bildung, Wissenschaft, Universitäten & Raumfahrt
  // ================================================================

  hasPhase18() {
    return this.mode === "wasm" && Boolean(this.handle) &&
      this._hasPhase2Export("sim_build_science_infra") &&
      this._hasPhase2Export("sim_launch_science_mission") &&
      this._hasPhase2Export("sim_set_science_policy") &&
      this._hasPhase2Export("sim_get_science_json");
  }

  buildScienceInfra(provId, infraKind) {
    const pid = Number(provId);
    const kind = Number(infraKind);
    const result = (code) => {
      const p18 = this.getPhase18();
      const pr = p18.provinces.find((p) => p.prov_id === pid);
      return {
        ok: code === 0,
        code,
        provId: pid,
        infraKind: kind,
        infraMask: pr ? pr.science_infra_mask : 0,
        phase18: p18,
      };
    };
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_build_science_infra")) return result(-1);
    const provCount = this.snapshot?.provinces?.length ?? 0;
    if (!Number.isInteger(pid) || pid < 0 || (provCount > 0 && pid >= provCount)) return result(-2);
    if (!Number.isInteger(kind) || kind < 0 || kind > 3) return result(-3);
    let rc;
    try { rc = this.wasm.sim_build_science_infra(this.handle, pid | 0, kind | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify?.({ type: "science_infra_built", provId: pid, infraKind: kind });
    }
    return result(rc);
  }

  launchScienceMission(nationId, missionKind, targetProvId = -1) {
    const nid = Number(nationId);
    const kind = Number(missionKind);
    const tpid = Number.isInteger(Number(targetProvId)) ? Number(targetProvId) : -1;
    const result = (code) => ({
      ok: code === 0,
      code,
      nationId: nid,
      missionKind: kind,
      targetProvId: tpid,
      phase18: this.getPhase18(),
    });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_launch_science_mission")) return result(-1);
    if (!Number.isInteger(nid) || nid < 0) return result(-2);
    if (!Number.isInteger(kind) || kind < 0 || kind > 3) return result(-3);
    let rc;
    try { rc = this.wasm.sim_launch_science_mission(this.handle, nid | 0, kind | 0, tpid | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify?.({ type: "science_mission_launched", nationId: nid, missionKind: kind, targetProvId: tpid });
    }
    return result(rc);
  }

  setSciencePolicy(nationId, policySlot, mode) {
    const nid = Number(nationId);
    const slot = Number(policySlot);
    const m = Number(mode);
    const result = (code) => ({
      ok: code === 0,
      code,
      nationId: nid,
      policySlot: slot,
      mode: m,
      phase18: this.getPhase18(),
    });
    if (this.mode !== "wasm" || !this.handle || !this._hasPhase2Export("sim_set_science_policy")) return result(-1);
    if (!Number.isInteger(nid) || nid < 0) return result(-2);
    if (!Number.isInteger(slot) || slot < 0 || slot > 3) return result(-3);
    if (!Number.isInteger(m) || m < 0 || m > 3) return result(-3);
    let rc;
    try { rc = this.wasm.sim_set_science_policy(this.handle, nid | 0, slot | 0, m | 0); } catch { return result(-1); }
    if (rc === 0) {
      this._readState();
      this._notify?.({ type: "science_policy_changed", nationId: nid, policySlot: slot, mode: m });
    }
    return result(rc);
  }

  getPhase18() {
    const c01 = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0; };
    const emptySummary = {
      avg_literacy_rate: 0,
      avg_human_capital: 0,
      avg_research_output: 0,
      avg_orbital_coverage: 0,
      avg_brain_drain: 0,
      orbital_satellites_total: 0,
      tech_multiplier: 1,
      active_missions_count: 0,
      active_breakthroughs_count: 0,
      total_infra_count: 0,
      infra_counts: { school_campus: 0, university: 0, research_lab: 0, spaceport: 0 },
    };
    if (!this.hasPhase18()) {
      return {
        phase18: false, has_phase18: false, summary: emptySummary,
        provinces: [], nations: [], policies: [1, 1, 1, 1],
        active_missions: [], active_breakthroughs: [], science_events: [],
      };
    }
    let raw = (this.metrics && this.metrics.phase18 && typeof this.metrics.phase18 === "object") ? this.metrics.phase18 : null;
    if (!raw) {
      try {
        const ptr = this.wasm.sim_get_science_json(this.handle) >>> 0;
        const len = typeof this.wasm.sim_get_science_json_len === "function" ? (this.wasm.sim_get_science_json_len(this.handle) >>> 0) : 0;
        if (ptr && len && this.wasm.memory) {
          const jsonStr = new TextDecoder("utf-8").decode(new Uint8Array(this.wasm.memory.buffer, ptr, len));
          if (jsonStr) raw = JSON.parse(jsonStr);
        }
      } catch { raw = null; }
    }
    if (!raw || typeof raw !== "object") {
      return {
        phase18: true, has_phase18: false, summary: emptySummary,
        provinces: [], nations: [], policies: [1, 1, 1, 1],
        active_missions: [], active_breakthroughs: [], science_events: [],
      };
    }
    const provinces = (Array.isArray(raw.provinces) ? raw.provinces : []).map((p, idx) => {
      const mask = Number(p.science_infra_mask ?? p.infra_mask ?? 0) & 0x0f;
      return {
        prov_id: Number(p.id ?? p.prov_id ?? p.province_idx ?? idx) | 0,
        nation_id: Number(p.nation_id ?? p.owner ?? 0) | 0,
        literacy_rate: c01(p.literacy_rate),
        human_capital: c01(p.human_capital),
        research_output: c01(p.research_output),
        orbital_coverage: c01(p.orbital_coverage),
        brain_drain: c01(p.brain_drain),
        science_infra_mask: mask,
        infra_mask: mask,
        science_build_cooldown: Math.max(0, Number(p.science_build_cooldown ?? 0) | 0),
      };
    });
    const nations = (Array.isArray(raw.nations) ? raw.nations : []).map((n, idx) => ({
      nation_id: Number(n.id ?? n.nation_id ?? idx) | 0,
      avg_literacy_rate: c01(n.avg_literacy_rate ?? n.literacy_rate),
      avg_human_capital: c01(n.avg_human_capital ?? n.human_capital),
      avg_research_output: c01(n.avg_research_output ?? n.research_output),
      avg_orbital_coverage: c01(n.avg_orbital_coverage ?? n.orbital_coverage),
      avg_brain_drain: c01(n.avg_brain_drain ?? n.brain_drain),
      orbital_satellites: Math.max(0, Number(n.orbital_satellites ?? 0) | 0),
      deep_space_probes: Math.max(0, Number(n.deep_space_probes ?? 0) | 0),
      prestige: Number(n.prestige ?? 0) || 0,
      tech_multiplier: Math.max(1, Math.min(2.2, Number(n.tech_multiplier ?? 1) || 1)),
      policies: Array.isArray(n.policies) ? n.policies.slice(0, 4).map((x) => Math.max(0, Math.min(3, Number(x) | 0))) : [1, 1, 1, 1],
      mission_cooldown: Math.max(0, Number(n.mission_cooldown ?? 0) | 0),
    }));
    const active_missions = (Array.isArray(raw.active_missions) ? raw.active_missions : []).slice(0, 6).map((m) => ({
      id: Number(m.id ?? 0) | 0,
      nation_id: Number(m.nation_id ?? 0) | 0,
      target_prov_id: Number(m.target_province ?? m.target_prov_id ?? -1) | 0,
      target_province: Number(m.target_province ?? m.target_prov_id ?? -1) | 0,
      kind: m.kind ?? m.kind_id ?? 0,
      kind_id: Number(m.kind_id ?? 0) | 0,
      progress: c01(m.progress),
      duration: Math.max(1, Number(m.duration ?? 8) | 0),
      ticks_remaining: Math.max(0, Number(m.ticks_remaining ?? m.remaining_ticks ?? 0) | 0),
      effectiveness: Number(m.effectiveness ?? 1) || 1,
    }));
    const active_breakthroughs = (Array.isArray(raw.active_breakthroughs) ? raw.active_breakthroughs : []).slice(0, 4).map((b) => ({
      id: Number(b.id ?? 0) | 0,
      nation_id: Number(b.nation_id ?? 0) | 0,
      prov_id: Number(b.province_idx ?? b.prov_id ?? 0) | 0,
      kind: String(b.kind ?? "space_science"),
      label: b.label ? String(b.label) : String(b.kind ?? ""),
      intensity: c01(b.intensity),
      ticks_remaining: Math.max(0, Number(b.remaining_ticks ?? b.ticks_remaining ?? 0) | 0),
    }));
    const science_events = (Array.isArray(raw.science_events) ? raw.science_events : []).slice(-16);
    const nat = (raw.national && typeof raw.national === "object") ? raw.national : ((raw.summary && typeof raw.summary === "object") ? raw.summary : {});
    const avgOf = (arr, k) => (arr.length ? arr.reduce((a, x) => a + (Number(x[k]) || 0), 0) / arr.length : 0);
    const policiesArr = Array.isArray(raw.policies)
      ? raw.policies.slice(0, 4).map((x) => Math.max(0, Math.min(3, Number(x) | 0)))
      : (raw.policies && Array.isArray(raw.policies.modes)
          ? raw.policies.modes.slice(0, 4).map((x) => Math.max(0, Math.min(3, Number(x) | 0)))
          : (nations[0]?.policies ? nations[0].policies.slice(0, 4) : [1, 1, 1, 1]));
    const ic = nat.infra_counts && typeof nat.infra_counts === "object" ? nat.infra_counts : {
      school_campus: provinces.filter((p) => (p.science_infra_mask & 1) !== 0).length,
      university: provinces.filter((p) => (p.science_infra_mask & 2) !== 0).length,
      research_lab: provinces.filter((p) => (p.science_infra_mask & 4) !== 0).length,
      spaceport: provinces.filter((p) => (p.science_infra_mask & 8) !== 0).length,
    };
    return {
      phase18: true,
      has_phase18: true,
      summary: {
        avg_literacy_rate: c01(nat.avg_literacy_rate ?? avgOf(provinces, "literacy_rate")),
        avg_human_capital: c01(nat.avg_human_capital ?? avgOf(provinces, "human_capital")),
        avg_research_output: c01(nat.avg_research_output ?? avgOf(provinces, "research_output")),
        avg_orbital_coverage: c01(nat.avg_orbital_coverage ?? avgOf(provinces, "orbital_coverage")),
        avg_brain_drain: c01(nat.avg_brain_drain ?? avgOf(provinces, "brain_drain")),
        orbital_satellites_total: Math.max(0, Number(raw.orbital_satellites_total ?? nat.orbital_satellites_total ?? 0) | 0),
        tech_multiplier: Math.max(1, Math.min(2.2, Number(raw.tech_multiplier ?? nat.tech_multiplier ?? 1) || 1)),
        active_missions_count: active_missions.length,
        active_breakthroughs_count: active_breakthroughs.length,
        total_infra_count: Number(nat.total_infra_count ?? (ic.school_campus + ic.university + ic.research_lab + ic.spaceport)) | 0,
        infra_counts: ic,
      },
      provinces,
      nations,
      policies: policiesArr,
      active_missions,
      active_breakthroughs,
      science_events,
    };
  }

  getNationScience(nationId) {
    const nid = Number(nationId);
    return this.getPhase18().nations.find((n) => n.nation_id === nid) || null;
  }

  detectPhase18Events() {
    const p18 = this.getPhase18();
    const tick = Number(this.snapshot?.tick) || 0;
    const events = [];
    if (!p18.has_phase18) return events;
    const cur = {
      tick,
      breakthroughs: p18.active_breakthroughs.length,
      satellites: p18.summary.orbital_satellites_total,
      brainDrain: p18.summary.avg_brain_drain,
      eventCount: p18.science_events.length,
    };
    const prev = this._p18EventPrev;
    if (prev && tick !== prev.tick) {
      if (cur.breakthroughs > prev.breakthroughs) {
        events.push({ type: "research_breakthrough", nationId: -1, provId: -1, kind: "breakthrough", intensity: Math.max(0.5, p18.summary.avg_research_output), tick });
      }
      if (cur.satellites > prev.satellites) {
        events.push({ type: "rocket_launch", nationId: -1, provId: -1, kind: "satellite", intensity: 0.85, tick });
      }
      if (prev.brainDrain < 0.42 && cur.brainDrain >= 0.42) {
        events.push({ type: "brain_drain_alert", nationId: -1, provId: -1, kind: "brain_drain", intensity: cur.brainDrain, tick });
      }
    }
    if (!prev || tick !== prev.tick) this._p18EventPrev = cur;
    return events;
  }

  resetPhase18Events() {
    this._p18EventPrev = null;
  }
}
