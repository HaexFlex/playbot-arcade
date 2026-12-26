// phase23_ledger.js — Epochen-Bilanz (reines ES-Modul, kein DOM)
import {
  t23, cleanText23, localized23, escapeXml23, formatInt23, formatDec23,
  formatSignedInt23, formatSignedDec23, formatPctDelta23, formatPct23,
} from "./phase23_i18n.js";

export const MAX_LEDGER_ENTRIES = 60;
export const TIERS23 = ["hamlet", "town", "city", "metropolis"];
export const TIER_KEYS23 = {
  hamlet: "tierHamlet", town: "tierTown", city: "tierCity", metropolis: "tierMetropolis",
};
export const TIER_COLORS23 = {
  hamlet: "#8fa68a", town: "#d4b886", city: "#38bdf8", metropolis: "#c4a7e7",
};

export function num23(v, fallback = 0) {
  if (v === null || v === undefined || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function arr23(v) {
  return Array.isArray(v) ? v : [];
}

export function settlementTier23(pop) {
  const p = num23(pop);
  if (p >= 60000) return "metropolis";
  if (p >= 20000) return "city";
  if (p >= 5000) return "town";
  return "hamlet";
}

export function yearOf23(snapshot) {
  if (snapshot?.year !== undefined && snapshot?.year !== null && Number.isFinite(Number(snapshot.year))) {
    return Math.trunc(Number(snapshot.year));
  }
  return Math.floor(num23(snapshot?.tick) / 4) + 1;
}

export function eraOf23(snapshot) {
  const explicit = snapshot?.era ?? snapshot?.epoch;
  if (explicit !== undefined && explicit !== null && explicit !== "") {
    if (typeof explicit === "object" && !Array.isArray(explicit)) {
      if (explicit.name !== undefined || explicit.id !== undefined) {
        const name = explicit.name ?? explicit.id;
        return { id: String(explicit.id ?? JSON.stringify(name)), name };
      }
      return { id: JSON.stringify(explicit), name: explicit };
    }
    return { id: String(explicit), name: explicit };
  }
  const y = yearOf23(snapshot);
  const key = y < 50 ? "eraFounding" : y < 100 ? "eraSails" : y < 200 ? "eraCities" : "eraRealms";
  return { id: key, key };
}

export function eraLabel23(era, lang = "de") {
  if (!era) return "";
  return era.key ? t23(lang, era.key) : localized23(era.name, lang);
}

export function nationStats23(nation, snapshot) {
  const provinces = arr23(snapshot?.provinces).filter((p) => String(p.nationId) === String(nation?.id));
  const hasProvinces = Array.isArray(snapshot?.provinces);
  const pop = hasProvinces
    ? provinces.reduce((s, p) => s + num23(p.pop), 0)
    : num23(nation?.pop);
  const gdp = hasProvinces
    ? provinces.reduce((s, p) => s + num23(p.gdp), 0)
    : num23(nation?.gdp);
  const stability = provinces.length
    ? provinces.reduce((s, p) => s + num23(p.stability, num23(nation?.stability, 70)), 0) / provinces.length
    : num23(nation?.stability);
  const settlements = provinces.length
    ? provinces.reduce((s, p) => s + (p.settlements !== undefined ? Math.max(0, num23(p.settlements)) : 1), 0)
    : num23(nation?.settlements, num23(nation?.provinces));
  const provinceCount = hasProvinces ? provinces.length : num23(nation?.provinces);
  const capital = provinces.find((p) => String(p.id) === String(nation?.capitalId)) || provinces[0] || null;
  return {
    pop, gdp, gdpCapita: pop > 0 ? gdp / pop : 0, stability,
    settlements, provinces: provinceCount,
    capitalId: capital?.id ?? nation?.capitalId ?? null,
    capitalName: capital?.name ?? null,
  };
}

export function summarizeSnapshot23(snapshot = {}) {
  const s = snapshot || {};
  const provinces = arr23(s.provinces);
  const nations = arr23(s.nations);
  const mix = { hamlet: 0, town: 0, city: 0, metropolis: 0 };
  for (const p of provinces) {
    const tier = TIERS23.includes(p.tier) ? p.tier : settlementTier23(p.pop);
    mix[tier] += 1;
  }
  const source = Array.isArray(s.provinces) ? provinces : nations;
  const pop = source.reduce((sum, x) => sum + num23(x.pop), 0);
  const gdp = source.reduce((sum, x) => sum + num23(x.gdp), 0);
  const stability = source.length
    ? source.reduce((sum, x) => sum + num23(x.stability, 70), 0) / source.length
    : 0;
  return {
    pop, gdp, gdpCapita: pop > 0 ? gdp / pop : 0, stability,
    settlements: Array.isArray(s.provinces)
      ? provinces.reduce((sum, p) => sum + (p.settlements !== undefined ? Math.max(0, num23(p.settlements)) : 1), 0)
      : nations.reduce((sum, n) => sum + num23(n.settlements, num23(n.provinces)), 0),
    provinces: Array.isArray(s.provinces) ? provinces.length : nations.reduce((sum, n) => sum + num23(n.provinces), 0),
    nations: nations.length,
    mix,
  };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function deltaOf(before, after) {
  const delta = after - before;
  return {
    before, after, delta,
    pct: before !== 0 ? (delta / Math.abs(before)) * 100 : (after === 0 ? 0 : null),
  };
}

export function formatKpi23(key, value, lang = "de") {
  if (key === "gdp") return formatDec23(value, 1, lang);
  if (key === "gdpCapita") return formatDec23(value, Math.abs(value) > 0 && Math.abs(value) < 0.1 ? 4 : 2, lang);
  if (key === "stability") return formatPct23(value, lang);
  return formatInt23(value, lang);
}

export function formatKpiDelta23(key, value, lang = "de") {
  if (key === "gdp") return formatSignedDec23(value, 1, lang);
  if (key === "gdpCapita") return formatSignedDec23(value, Math.abs(value) > 0 && Math.abs(value) < 0.1 ? 4 : 2, lang);
  if (key === "stability") return formatSignedDec23(value, 1, lang) + " " + t23(lang, "points");
  return formatSignedInt23(value, lang);
}

export function buildSparkline23(values, options = {}) {
  const data = arr23(values).map((v) => num23(v));
  const width = Math.max(20, num23(options.width, 160));
  const height = Math.max(12, num23(options.height, 36));
  const color = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(options.color || "")
    ? options.color : "#d4b886";
  const label = escapeXml23(options.label || "");
  const pad = 4;
  let body = "";
  if (data.length) {
    const min = Math.min(...data);
    const max = Math.max(...data);
    const pts = data.map((v, i) => {
      const x = data.length === 1 ? width / 2 : pad + (i * (width - 2 * pad)) / (data.length - 1);
      const y = max === min ? height / 2 : height - pad - ((v - min) / (max - min)) * (height - 2 * pad);
      return [Number(x.toFixed(2)), Number(y.toFixed(2))];
    });
    const line = pts.map((p) => p.join(",")).join(" ");
    const last = pts[pts.length - 1];
    if (pts.length > 1) {
      body += '<polygon points="' + pts[0][0] + "," + (height - pad) + " " + line + " " + last[0] + "," + (height - pad) + '" fill="' + color + '" fill-opacity="0.13"/>';
      body += '<polyline points="' + line + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    }
    body += '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="2.6" fill="' + color + '"/>';
  }
  return '<svg class="p23-sparkline" xmlns="' + ["http:", "", "www.w3.org", "2000", "svg"].join("/") + '" viewBox="0 0 ' + width + " " + height +
    '" width="' + width + '" height="' + height + '" role="img" aria-label="' + label + '"><title>' + label + "</title>" + body + "</svg>";
}

function md(value) {
  return cleanText23(value)
    .replace(/[\r\n]+/g, " ")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replace(/([\\|_*\[\]`#])/g, "\\$1");
}

export class EpochLedger {
  constructor(options = {}) {
    this.maxEntries = Math.max(2, Math.floor(num23(options.maxEntries, MAX_LEDGER_ENTRIES)));
    this.decadeLength = Math.max(1, Math.floor(num23(options.decadeLength, 10)));
    this.entries = [];
    this.current = null;
  }

  reset() {
    this.entries = [];
    this.current = null;
  }

  list() {
    return this.entries.map((e) => clone(e));
  }

  get(year) {
    const e = this.entries.find((x) => x.year === Number(year));
    return e ? clone(e) : null;
  }

  _make(snapshot, reason) {
    return {
      year: yearOf23(snapshot),
      tick: num23(snapshot.tick),
      reasons: [reason],
      pinned: reason === "manual",
      era: eraOf23(snapshot),
      summary: summarizeSnapshot23(snapshot),
      snapshot: clone(snapshot),
    };
  }

  _trim() {
    while (this.entries.length > this.maxEntries) {
      const newest = this.entries[this.entries.length - 1];
      const candidates = this.entries
        .map((e, i) => ({ e, i }))
        .filter(({ e, i }) => i !== 0 && e !== newest);
      // Zuerst Jahrzehnte, dann Epochenwechsel, zuletzt manuelle Markierungen entfernen.
      const priority = (e) => e.pinned ? 2 : e.reasons.includes("epoch") ? 1 : 0;
      candidates.sort((a, b) => priority(a.e) - priority(b.e) || a.i - b.i);
      if (!candidates.length) {
        this.entries.splice(1, 1);
      } else {
        this.entries.splice(candidates[0].i, 1);
      }
    }
  }

  _store(entry) {
    const idx = this.entries.findIndex((e) => e.year === entry.year);
    if (idx >= 0) this.entries[idx] = entry;
    else {
      this.entries.push(entry);
      this.entries.sort((a, b) => a.year - b.year);
    }
    this._trim();
    return this.entries.some((e) => e === entry);
  }

  ingestSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
      return { recorded: false, reason: "invalid" };
    }
    const prev = this.current;
    const year = yearOf23(snapshot);
    this.current = clone(snapshot);
    const reasons = [];
    if (!prev) reasons.push("initial");
    else {
      const prevYear = yearOf23(prev);
      if (Math.floor(year / this.decadeLength) !== Math.floor(prevYear / this.decadeLength)) reasons.push("decade");
      if (eraOf23(snapshot).id !== eraOf23(prev).id) reasons.push("epoch");
    }
    if (!reasons.length) return { recorded: false, reason: "unchanged" };

    const existing = this.entries.find((e) => e.year === year);
    if (existing) {
      for (const r of reasons) if (!existing.reasons.includes(r)) existing.reasons.push(r);
      return { recorded: false, reason: "duplicate", year };
    }
    const entry = this._make(snapshot, reasons[0]);
    entry.reasons = reasons;
    const stored = this._store(entry);
    return { recorded: stored, reason: reasons[0], year };
  }

  pin(snapshot = this.current) {
    if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
      return { ok: false, reason: "invalid" };
    }
    const year = yearOf23(snapshot);
    const existing = this.entries.find((e) => e.year === year);
    if (!existing && this.entries.length >= this.maxEntries) {
      const removable = this.entries.slice(1, -1).some((e) => !e.pinned);
      if (!removable) return { ok: false, reason: "full", year };
    }
    const entry = this._make(snapshot, "manual");
    if (existing) {
      entry.reasons = [...existing.reasons.filter((r) => r !== "manual"), "manual"];
    }
    const stored = this._store(entry);
    return { ok: stored, updated: Boolean(existing), year, reason: stored ? "manual" : "full" };
  }

  _resolve(ref) {
    if (ref === "current") {
      if (!this.current) return null;
      return this._make(this.current, "current");
    }
    if (ref === null || ref === undefined || ref === "") return null;
    return this.entries.find((e) => e.year === Number(ref)) || null;
  }

  compare(fromYear, toYear, limit = 3) {
    const a = this._resolve(fromYear);
    const b = this._resolve(toYear);
    if (!a || !b) return null;
    const kpis = {};
    for (const key of ["pop", "gdp", "gdpCapita", "stability", "settlements", "provinces", "nations"]) {
      kpis[key] = deltaOf(a.summary[key], b.summary[key]);
    }
    const mix = {};
    for (const tier of TIERS23) mix[tier] = deltaOf(a.summary.mix[tier], b.summary.mix[tier]);

    const before = new Map(arr23(a.snapshot.provinces).map((p) => [String(p.id), p]));
    const after = new Map(arr23(b.snapshot.provinces).map((p) => [String(p.id), p]));
    const ids = new Set([...before.keys(), ...after.keys()]);
    const provinces = [];
    for (const id of ids) {
      const p0 = before.get(id);
      const p1 = after.get(id);
      const p = p1 || p0;
      const d = deltaOf(num23(p0?.pop), num23(p1?.pop));
      provinces.push({
        id: p.id,
        name: p.name || "#" + id,
        nationId: p.nationId ?? null,
        ...d,
        gdpDelta: num23(p1?.gdp) - num23(p0?.gdp),
      });
    }
    const tie = (x, y) => String(x.id).localeCompare(String(y.id), "en");
    const n = Math.max(0, Math.floor(num23(limit, 3)));
    const rising = provinces.filter((p) => p.delta > 0).sort((x, y) => y.delta - x.delta || tie(x, y)).slice(0, n);
    const falling = provinces.filter((p) => p.delta < 0).sort((x, y) => x.delta - y.delta || tie(x, y)).slice(0, n);

    const lo = Math.min(a.year, b.year);
    const hi = Math.max(a.year, b.year);
    const timeline = this.entries.filter((e) => e.year >= lo && e.year <= hi).map((e) => ({ year: e.year, summary: e.summary }));
    for (const endpoint of [a, b]) {
      if (endpoint.reasons[0] === "current") {
        const idx = timeline.findIndex((e) => e.year === endpoint.year);
        const point = { year: endpoint.year, summary: endpoint.summary };
        if (idx >= 0) timeline[idx] = point;
        else timeline.push(point);
      }
    }
    timeline.sort((x, y) => x.year - y.year);
    const series = {};
    for (const key of Object.keys(kpis)) series[key] = timeline.map((e) => e.summary[key]);

    return {
      fromYear: a.year, toYear: b.year,
      fromEra: clone(a.era), toEra: clone(b.era),
      kpis, mix, rising, falling, series,
      years: timeline.map((e) => e.year),
    };
  }

  sparkline(key, fromYear, toYear, options = {}) {
    const c = this.compare(fromYear, toYear);
    return buildSparkline23(c ? c.series[key] || [] : [], options);
  }

  toMarkdown(lang = "de", worldName = "Inselkronik", fromYear, toYear) {
    const T = (k, v) => t23(lang, k, v);
    const lines = ["# " + T("mdTitle") + " — " + md(worldName), ""];
    if (!this.entries.length) {
      lines.push("_" + T("mdEmpty") + "_");
      return lines.join("\n") + "\n";
    }
    const from = fromYear ?? this.entries[0].year;
    const to = toYear ?? this.entries[this.entries.length - 1].year;
    const c = this.compare(from, to);
    if (!c) {
      lines.push("_" + T("mdEmpty") + "_");
      return lines.join("\n") + "\n";
    }
    lines.push(T("mdRange", { from: c.fromYear, to: c.toYear }), "");
    lines.push("| " + [T("metric"), T("before"), T("after"), T("delta"), "%"].map(md).join(" | ") + " |");
    lines.push("| --- | ---: | ---: | ---: | ---: |");
    for (const [key, d] of Object.entries(c.kpis)) {
      lines.push("| " + [
        T(key), formatKpi23(key, d.before, lang), formatKpi23(key, d.after, lang),
        formatKpiDelta23(key, d.delta, lang), d.pct === null ? "—" : formatPctDelta23(d.pct, lang),
      ].join(" | ") + " |");
    }
    lines.push("", "## " + T("mix"), "");
    lines.push("| " + [T("metric"), T("before"), T("after"), T("delta")].join(" | ") + " |");
    lines.push("| --- | ---: | ---: | ---: |");
    for (const tier of TIERS23) {
      const d = c.mix[tier];
      lines.push("| " + [T(TIER_KEYS23[tier]), formatInt23(d.before, lang), formatInt23(d.after, lang), formatSignedInt23(d.delta, lang)].join(" | ") + " |");
    }
    for (const [key, empty] of [["rising", "noRising"], ["falling", "noFalling"]]) {
      lines.push("", "## " + T(key), "");
      if (!c[key].length) lines.push("_" + T(empty) + "_");
      else for (const p of c[key]) {
        lines.push("- " + md(p.name) + ": " + formatInt23(p.before, lang) + " → " + formatInt23(p.after, lang) + " (" + formatSignedInt23(p.delta, lang) + ")");
      }
    }
    lines.push("", "## " + T("mdTimeline"), "");
    lines.push("| " + [T("mdYear"), T("mdReason"), T("pop"), T("gdp")].join(" | ") + " |");
    lines.push("| ---: | --- | ---: | ---: |");
    const reasonKeys = { initial: "reasonInitial", decade: "reasonDecade", epoch: "reasonEpoch", manual: "reasonManual" };
    for (const e of this.entries) {
      lines.push("| " + [
        String(e.year), e.reasons.map((r) => T(reasonKeys[r])).join(", "),
        formatInt23(e.summary.pop, lang), formatDec23(e.summary.gdp, 1, lang),
      ].join(" | ") + " |");
    }
    return lines.join("\n") + "\n";
  }

  toJSON() {
    return { version: 1, maxEntries: this.maxEntries, decadeLength: this.decadeLength, entries: clone(this.entries), current: this.current ? clone(this.current) : null };
  }

  static fromJSON(data) {
    const ledger = new EpochLedger({ maxEntries: data?.maxEntries, decadeLength: data?.decadeLength });
    const seen = new Set();
    for (const e of arr23(data?.entries)) {
      if (!e?.snapshot || typeof e.snapshot !== "object") continue;
      const year = yearOf23(e.snapshot);
      if (seen.has(year)) continue;
      seen.add(year);
      const reasons = arr23(e.reasons).filter((r) => ["initial", "decade", "epoch", "manual"].includes(r));
      const entry = ledger._make(e.snapshot, reasons[0] || "manual");
      entry.reasons = reasons.length ? reasons : ["manual"];
      entry.pinned = Boolean(e.pinned);
      ledger.entries.push(entry);
    }
    ledger.entries.sort((a, b) => a.year - b.year);
    ledger._trim();
    ledger.current = data?.current ? clone(data.current) : (ledger.entries.length ? clone(ledger.entries[ledger.entries.length - 1].snapshot) : null);
    return ledger;
  }
}
