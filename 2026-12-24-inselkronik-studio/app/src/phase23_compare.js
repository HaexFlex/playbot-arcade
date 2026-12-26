// phase23_compare.js — Reichs-Vergleich & deterministische Offline-SVG-Wappen
import {
  t23, localized23, escapeXml23, formatInt23, formatDec23,
  formatSignedInt23, formatSignedDec23, formatPctDelta23, formatPct23,
} from "./phase23_i18n.js";
import { arr23, num23, nationStats23 } from "./phase23_ledger.js";

export function safeColor23(color) {
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(color || "")
    ? color : "#d4b886";
}

export function buildRealmCrestSvg(nation, lang = "de") {
  const color = safeColor23(nation?.color);
  const name = localized23(nation?.name || "I", lang).trim() || "I";
  const initial = escapeXml23((Array.from(name)[0] || "I").toUpperCase());
  const seed = String(nation?.id ?? name);
  let hash = 2166136261;
  for (const ch of seed) {
    hash ^= ch.codePointAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const marks = [
    '<circle cx="18" cy="29" r="1.5"/>',
    '<path d="M14 29 H22" stroke="' + color + '" stroke-width="1.5"/>',
    '<path d="M18 27 L20 29 L18 31 L16 29 Z"/>',
    '<circle cx="15.5" cy="29" r="1"/><circle cx="20.5" cy="29" r="1"/>',
  ];
  return '<svg class="p23-crest" xmlns="' + ["http:", "", "www.w3.org", "2000", "svg"].join("/") + '" viewBox="0 0 36 40" width="36" height="40" aria-hidden="true">' +
    '<path d="M18 2 L33 7 V20 C33 29.5 25.8 35.5 18 38 C10.2 35.5 3 29.5 3 20 V7 Z" fill="' + color + '" fill-opacity="0.24" stroke="' + color + '" stroke-width="2"/>' +
    '<path d="M18 6 L29 10 V19.5 C29 26.8 23.6 31.6 18 33.7 C12.4 31.6 7 26.8 7 19.5 V10 Z" fill="none" stroke="#f6e7c6" stroke-opacity="0.45" stroke-width="1"/>' +
    '<text x="18" y="22.5" text-anchor="middle" fill="#f8fafc" font-size="14" font-weight="700" font-family="system-ui, sans-serif">' + initial + "</text>" +
    '<g fill="' + color + '">' + marks[hash % marks.length] + "</g></svg>";
}

const STANCES = {
  war: { key: "relWar", score: 0 },
  rival: { key: "relRival", score: 25 },
  neutral: { key: "relNeutral", score: 50 },
  peace: { key: "relPeace", score: 60 },
  trade: { key: "relTrade", score: 75 },
  ally: { key: "relAlly", score: 100 },
};

export function bilateralStance23(snapshot, nationIdA, nationIdB, lang = "de") {
  const a = String(nationIdA), b = String(nationIdB);
  if (a === b) {
    return { status: "self", label: t23(lang, "relSelf"), score: 100 };
  }
  const matches = arr23(snapshot?.relations).filter((r) =>
    (String(r.a) === a && String(r.b) === b) || (String(r.a) === b && String(r.b) === a)
  );
  // Bei widerspruechlichen Duplikaten hat die konfliktreichere Haltung Vorrang.
  let status = "neutral";
  if (matches.length) {
    const statuses = matches.map((r) => {
      const s = String(r.status || r.stance || "neutral");
      if (s === "alliance" || s === "allied") return "ally";
      if (s === "rivalry") return "rival";
      return Object.prototype.hasOwnProperty.call(STANCES, s) ? s : "neutral";
    });
    statuses.sort((x, y) => STANCES[x].score - STANCES[y].score);
    status = statuses[0];
  }
  return { status, label: t23(lang, STANCES[status].key), score: STANCES[status].score };
}

export function buildRealmComparison(snapshot, nationIdA, nationIdB, lang = "de") {
  const nations = arr23(snapshot?.nations);
  const na = nations.find((n) => String(n.id) === String(nationIdA));
  const nb = nations.find((n) => String(n.id) === String(nationIdB));
  if (!na || !nb) return null;

  const describe = (n) => {
    const stats = nationStats23(n, snapshot);
    return {
      id: n.id,
      name: localized23(n.name || String(n.id), lang),
      color: safeColor23(n.color),
      capitalId: stats.capitalId,
      capitalName: stats.capitalName ? localized23(stats.capitalName, lang) : "—",
      crestSvg: buildRealmCrestSvg(n, lang),
      stats,
    };
  };
  const a = describe(na), b = describe(nb);
  const diplomacy = bilateralStance23(snapshot, na.id, nb.id, lang);
  const capitaDecimals = Math.max(Math.abs(a.stats.gdpCapita), Math.abs(b.stats.gdpCapita)) < 0.1 ? 4 : 2;

  const format = (key, value, signed = false) => {
    if (key === "gdp") return signed ? formatSignedDec23(value, 1, lang) : formatDec23(value, 1, lang);
    if (key === "gdpCapita") return signed ? formatSignedDec23(value, capitaDecimals, lang) : formatDec23(value, capitaDecimals, lang);
    if (key === "stability") return signed
      ? formatSignedDec23(value, 1, lang) + " " + t23(lang, "points")
      : formatPct23(value, lang);
    return signed ? formatSignedInt23(value, lang) : formatInt23(value, lang);
  };

  const metrics = ["pop", "gdp", "gdpCapita", "stability", "territory", "diplomacy"].map((key) => {
    const isDip = key === "diplomacy";
    const va = isDip ? diplomacy.score : key === "territory" ? a.stats.provinces : a.stats[key];
    const vb = isDip ? diplomacy.score : key === "territory" ? b.stats.provinces : b.stats[key];
    const max = Math.max(0, va, vb);
    const bounded = key === "stability" || isDip;
    const denominator = bounded ? Math.max(100, max) : max;
    const ratio = (v) => denominator > 0 ? Math.max(0, Math.min(1, v / denominator)) : 0;
    const delta = va - vb;
    const pct = vb !== 0 ? (delta / Math.abs(vb)) * 100 : (va === 0 ? 0 : null);
    const fa = isDip ? diplomacy.label : key === "territory"
      ? formatInt23(a.stats.settlements, lang) + " / " + formatInt23(a.stats.provinces, lang)
      : format(key, va);
    const fb = isDip ? diplomacy.label : key === "territory"
      ? formatInt23(b.stats.settlements, lang) + " / " + formatInt23(b.stats.provinces, lang)
      : format(key, vb);
    return {
      key,
      label: t23(lang, key),
      a: va, b: vb,
      ratioA: ratio(va), ratioB: ratio(vb),
      delta, deltaPct: pct,
      leader: delta > 0 ? "a" : delta < 0 ? "b" : "equal",
      formattedA: fa, formattedB: fb,
      formattedDelta: isDip ? diplomacy.label : key === "territory"
        ? formatSignedInt23(a.stats.settlements - b.stats.settlements, lang) + " / " + formatSignedInt23(delta, lang)
        : format(key, delta, true),
      formattedPct: isDip ? "—" : pct === null ? "—" : formatPctDelta23(pct, lang),
    };
  });

  return { a, b, diplomacy, metrics };
}
