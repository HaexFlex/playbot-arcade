// timeseries_export.js — Reine, testbare Builder für Zeitreihen-Exporte (CSV / JSON), ohne DOM-Abhängigkeit.
// de-CH / EN, 0 Eszett.

export const TIMESERIES_EXPORT_FORMAT = "inselkronik-studio-timeseries";
export const TIMESERIES_EXPORT_VERSION = 1;

function csvCell(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "";
    return String(Math.round(v * 1e6) / 1e6);
  }
  const s = String(v);
  return /[",\r\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/**
 * doc: {
 *   scope: "markets" | "nations" | "province",
 *   columns: [{ key, label? }],          // ohne "tick"/"year" (werden vorangestellt)
 *   rows: [{ tick, year?, [key]: number }]
 * }
 * Liefert CSV mit Kopfzeile "tick,year,<columns...>" und einer Zeile pro Takt (CRLF, RFC-4180-Quoting).
 */
export function buildTimeseriesCsv(doc) {
  const cols = (doc.columns || []).map((c) => (typeof c === "string" ? { key: c } : c));
  const header = ["tick", "year", ...cols.map((c) => c.key)];
  const lines = [header.map(csvCell).join(",")];
  for (const r of doc.rows || []) {
    lines.push([r.tick, r.year ?? "", ...cols.map((c) => r[c.key])].map(csvCell).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

/**
 * Liefert JSON-Text: { format, version, scope, exported_at, meta, columns, row_count, tick_range, series }.
 */
export function buildTimeseriesJson(doc) {
  const cols = (doc.columns || []).map((c) => (typeof c === "string" ? { key: c } : c));
  const rows = (doc.rows || []).map((r) => {
    const o = { tick: r.tick, year: r.year ?? null };
    for (const c of cols) {
      const v = r[c.key];
      o[c.key] = typeof v === "number" && !Number.isFinite(v) ? null : (v ?? null);
    }
    return o;
  });
  const out = {
    format: TIMESERIES_EXPORT_FORMAT,
    version: TIMESERIES_EXPORT_VERSION,
    scope: doc.scope || "markets",
    exported_at: doc.exportedAt || new Date().toISOString(),
    meta: { ...(doc.meta || {}) },
    columns: [
      { key: "tick", label: "tick" },
      { key: "year", label: "year" },
      ...cols.map((c) => ({ key: c.key, label: c.label || c.key })),
    ],
    row_count: rows.length,
    tick_range: rows.length ? [rows[0].tick, rows[rows.length - 1].tick] : null,
    series: rows,
  };
  return JSON.stringify(out, null, 2);
}

/** Sicherer Dateiname ohne Sonderzeichen. */
export function timeseriesFileName(scope, ext, extra = "") {
  const clean = (s) => String(s).replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  return ["inselkronik", clean(scope) || "timeseries", clean(extra)].filter(Boolean).join("_") + "." + ext;
}
