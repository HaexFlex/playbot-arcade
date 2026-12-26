// phase21_spotlight.js — Inselkronik Studio Phase 21 (v21.0 / UI-v17):
// Reines Daten- und Formatierungsmodul fuer den Provinz-Fokus-Steckbrief.
// de-CH Zahlenformat (Hochkomma Tausender, Komma Dezimal, U+2212 Minus, 0 Eszett).

import { translatePhase21 } from "./phase21_i18n.js";

const MINUS = "\u2212";

export function classifySettlementTier(pop, explicitTier = null) {
  if (Number.isInteger(explicitTier) && explicitTier >= 0 && explicitTier <= 3) {
    return explicitTier;
  }
  const p = Number(pop) || 0;
  if (p >= 250000) return 3;
  if (p >= 60000) return 2;
  if (p >= 12000) return 1;
  return 0;
}

export function formatNumberLocale(value, lang = "de", decimals = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0";
  const abs = Math.abs(n);
  const neg = n < 0 && Number(abs.toFixed(decimals)) !== 0;
  const fixed = abs.toFixed(decimals);
  const [intPart, decPart] = fixed.split(".");
  const sep = lang === "en" ? "," : "'";
  const decSep = lang === "en" ? "." : ",";
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  const out = decPart !== undefined ? grouped + decSep + decPart : grouped;
  return neg ? MINUS + out : out;
}

export function formatPercentLocale(value, lang = "de", decimals = 1, signed = false) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0 %";
  const sign = signed && n > 0 ? "+" : "";
  const formatted = formatNumberLocale(n, lang, decimals);
  return lang === "en" ? sign + formatted + "%" : sign + formatted + " %";
}

export function classifyTrend(deltaPct) {
  const d = Number(deltaPct) || 0;
  if (d >= 0.4) return { dir: "up", glyph: "↑", cls: "trend-up" };
  if (d <= -0.4) return { dir: "down", glyph: "↓", cls: "trend-down" };
  return { dir: "flat", glyph: "→", cls: "trend-flat" };
}

export function buildProvinceSpotlightModel(raw, lang = "de") {
  if (!raw || typeof raw !== "object") return null;
  const id = raw.id ?? raw.provinceId ?? 0;
  const name = String(raw.name || `Provinz #${id}`).trim();
  const nationName = raw.nationName
    ? String(raw.nationName).trim()
    : translatePhase21("p21_spot_independent", lang);
  const nationColor = typeof raw.nationColor === "string" && raw.nationColor.trim()
    ? raw.nationColor.trim()
    : "#6a8ba8";

  const pop = Number(raw.population ?? raw.pop ?? 0);
  const gdp = Number(raw.gdp ?? 0);
  const stability = Math.max(0, Math.min(100, Number(raw.stability ?? raw.happiness ?? 50)));
  const growthPct = Number(raw.growthPct ?? raw.gdpGrowthPct ?? 0);
  const tier = classifySettlementTier(pop, raw.settlementTier);
  const trend = classifyTrend(growthPct);
  const leadSector = raw.leadSector ? String(raw.leadSector).trim() : "—";

  return {
    id,
    name,
    nationName,
    nationColor,
    tier,
    tierLabel: translatePhase21("p21_spot_tier_" + tier, lang),
    popFormatted: formatNumberLocale(Math.round(pop), lang, 0),
    gdpFormatted: formatNumberLocale(gdp, lang, 1),
    stabilityFormatted: formatPercentLocale(stability, lang, 0, false),
    trendDir: trend.dir,
    trendGlyph: trend.glyph,
    trendCls: trend.cls,
    trendLabel: translatePhase21("p21_spot_trend_" + trend.dir, lang),
    trendFormatted: trend.glyph + " " + formatPercentLocale(growthPct, lang, 1, true),
    leadSector,
    coords: raw.coords || null,
  };
}
