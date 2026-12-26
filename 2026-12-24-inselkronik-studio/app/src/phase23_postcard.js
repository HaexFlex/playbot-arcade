// phase23_postcard.js — eigenstaendige Offline-Atlas-Postkarte (1200 x 675)
import {
  t23, localized23, cleanText23, escapeXml23 as esc, normalizeLang23,
  formatInt23, formatDec23, formatPct23,
} from "./phase23_i18n.js";
import {
  arr23, num23, yearOf23, eraOf23, eraLabel23, summarizeSnapshot23,
  nationStats23, TIERS23, TIER_KEYS23, TIER_COLORS23,
} from "./phase23_ledger.js";
import { buildRealmCrestSvg } from "./phase23_compare.js";

function truncate(value, max) {
  const chars = Array.from(cleanText23(value).replace(/\s+/g, " ").trim());
  return chars.length > max ? chars.slice(0, Math.max(0, max - 1)).join("").trimEnd() + "…" : chars.join("");
}

function wrap(value, maxChars, maxLines) {
  const words = cleanText23(value).replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines = [];
  let line = "";
  for (let word of words) {
    while (Array.from(word).length > maxChars) {
      if (line) { lines.push(line); line = ""; }
      const chars = Array.from(word);
      lines.push(chars.slice(0, maxChars).join(""));
      word = chars.slice(maxChars).join("");
    }
    if (!word) continue;
    if (!line) line = word;
    else if (Array.from(line + " " + word).length <= maxChars) line += " " + word;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = truncate(kept[maxLines - 1] + "…", maxChars);
    if (!kept[maxLines - 1].endsWith("…")) {
      kept[maxLines - 1] = Array.from(kept[maxLines - 1]).slice(0, maxChars - 1).join("") + "…";
    }
    return kept;
  }
  return lines;
}

function text(x, y, value, size = 16, fill = "#e2e8f0", extra = "") {
  return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" fill="' + fill + '"' + extra + ">" + esc(value) + "</text>";
}

function rect(x, y, w, h, fill = "#131d2e", extra = "") {
  return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="10" fill="' + fill + '" stroke="#d4b886" stroke-opacity="0.22"' + extra + "/>";
}

function chronicleText(entry, lang) {
  if (entry === null || entry === undefined) return "";
  if (typeof entry === "string") return cleanText23(entry);
  if (typeof entry !== "object") return cleanText23(entry);
  if (entry[lang] !== undefined && (typeof entry[lang] === "string" || typeof entry[lang] === "object")) {
    const v = entry[lang];
    if (typeof v === "string") return cleanText23(v);
    return [localized23(v.title, lang), localized23(v.body, lang)].filter(Boolean).join(" — ");
  }
  const title = localized23(entry.title, lang);
  const body = localized23(entry.body ?? entry.text ?? entry.description, lang);
  if (title || body) return [title, body].filter(Boolean).join(" — ");

  // Rohdaten der Phase-22-Chronik
  const d = entry.data || {};
  const de = lang !== "en";
  const v = (x) => localized23(x ?? "", lang);
  switch (entry.kind) {
    case "upgrade": return v(d.prov) + (de ? " wird zur Siedlungsstufe " : " advances to settlement tier ") + t23(lang, TIER_KEYS23[d.tier] || "tierHamlet");
    case "popMilestone": return v(d.nation) + (de ? " erreicht " : " reaches ") + formatInt23(d.milestone, lang) + (de ? " Einwohner." : " inhabitants.");
    case "gdpRecord": return v(d.nation) + (de ? " erreicht ein neues Wirtschaftshoch." : " reaches a new economic high.");
    case "boom": return (de ? "Wirtschaftsaufschwung in " : "Economic boom in ") + v(d.nation) + ".";
    case "recession": return (de ? "Konjunkturrückgang in " : "Economic decline in ") + v(d.nation) + ".";
    case "alliance": return v(d.a) + (de ? " und " : " and ") + v(d.b) + (de ? " schliessen ein Bündnis." : " form an alliance.");
    case "trade": return v(d.a) + (de ? " und " : " and ") + v(d.b) + (de ? " schliessen einen Handelspakt." : " sign a trade pact.");
    case "war": return (de ? "Krieg zwischen " : "War between ") + v(d.a) + (de ? " und " : " and ") + v(d.b) + ".";
    case "peace": return (de ? "Friedensschluss zwischen " : "Peace treaty between ") + v(d.a) + (de ? " und " : " and ") + v(d.b) + ".";
    case "law": return v(d.nation) + (de ? " führt ein neues Gesetz ein: " : " introduces a new law: ") + v(d.law);
    case "crisisStart": return (de ? "Krise in " : "Crisis in ") + v(d.nation) + ": " + v(d.crisis);
    case "crisisEnd": return (de ? "Krise überwunden in " : "Crisis overcome in ") + v(d.nation) + ": " + v(d.crisis);
    default: return "";
  }
}

export function latestChronicle23(snapshot, options = {}) {
  if (options.chronicleHighlight != null) return options.chronicleHighlight;
  const source = options.chronicle ?? snapshot?.chronicle ?? [];
  if (!Array.isArray(source)) return source;
  if (!source.length) return null;
  const stamp = (e) => {
    if (!e || typeof e !== "object") return -Infinity;
    if (e.year !== undefined) return num23(e.year) * 100000 + Math.min(99999, Math.max(0, num23(e.tick)));
    if (e.tick !== undefined) return num23(e.tick);
    return -Infinity;
  };
  const first = source[0], last = source[source.length - 1];
  const descending = source.length > 1 && (
    stamp(first) > stamp(last) ||
    (first && last && typeof first === "object" && typeof last === "object" &&
      /^chr-\d+$/.test(String(first.id || "")) && /^chr-\d+$/.test(String(last.id || "")) &&
      Number(String(first.id).slice(4)) > Number(String(last.id).slice(4)))
  );
  let best = descending ? first : last;
  let bestIndex = descending ? 0 : source.length - 1;
  for (let i = 0; i < source.length; i++) {
    const e = source[i];
    const s = stamp(e), bs = stamp(best);
    if (s > bs || (s === bs && (descending ? i < bestIndex : i > bestIndex))) {
      best = e; bestIndex = i;
    }
  }
  return best;
}

export function buildAtlasPostcardSvg(snapshot = {}, options = {}) {
  const s = snapshot || {};
  const o = options || {};
  const lang = normalizeLang23(o.lang || "de");
  const T = (k, v) => t23(lang, k, v);
  const title = localized23(o.worldName || s.worldName || s.name || "Inselkronik", lang);
  const year = yearOf23(s);
  const era = eraLabel23(eraOf23(s), lang);
  const sum = summarizeSnapshot23(s);
  const note = localized23(o.note ?? o.caption ?? "", lang).trim();
  const highlight = latestChronicle23(s, o);
  const highlightText = chronicleText(highlight, lang) || T("noChronicle");
  const highlightYear = highlight && typeof highlight === "object" && highlight.year !== undefined
    ? " · " + T("year", { y: num23(highlight.year) }) : "";

  const nations = arr23(s.nations).map((n) => ({ n, stats: nationStats23(n, s) }))
    .sort((a, b) => b.stats.pop - a.stats.pop || String(a.n.id).localeCompare(String(b.n.id), "en"))
    .slice(0, 3);

  const out = [];
  out.push('<svg xmlns="' + ["http:", "", "www.w3.org", "2000", "svg"].join("/") + '" width="1200" height="675" viewBox="0 0 1200 675" role="img" aria-labelledby="p23-postcard-title p23-postcard-desc" lang="' + (lang === "en" ? "en" : "de-CH") + '" font-family="system-ui, -apple-system, Segoe UI, sans-serif">');
  out.push('<title id="p23-postcard-title">' + esc(title + " — " + T("year", { y: year })) + "</title>");
  out.push('<desc id="p23-postcard-desc">' + esc(T("postcardTitle") + " · " + era + " · " + highlightText + (note ? " · " + note : "")) + "</desc>");
  out.push('<defs><linearGradient id="p23-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b3045"/><stop offset="0.55" stop-color="#0d1b2a"/><stop offset="1" stop-color="#07101c"/></linearGradient></defs>');
  out.push('<rect width="1200" height="675" fill="url(#p23-bg)"/>');
  let grid = "";
  for (let x = 60; x < 1200; x += 60) grid += "M" + x + " 20 V655 ";
  for (let y = 60; y < 675; y += 60) grid += "M20 " + y + " H1180 ";
  out.push('<path d="' + grid.trim() + '" stroke="#d4b886" stroke-opacity="0.055" fill="none"/>');
  out.push('<rect x="16" y="16" width="1168" height="643" rx="16" fill="none" stroke="#d4b886" stroke-opacity="0.55" stroke-width="2"/>');
  out.push('<rect x="23" y="23" width="1154" height="629" rx="12" fill="none" stroke="#d4b886" stroke-opacity="0.18"/>');

  // Kompass als dekoratives Atlas-Element
  out.push('<g transform="translate(65 76)" fill="none" stroke="#d4b886" stroke-opacity="0.8"><circle r="23"/><path d="M0 -30 L7 -7 L30 0 L7 7 L0 30 L-7 7 L-30 0 L-7 -7 Z" fill="#d4b886" fill-opacity="0.25"/><circle r="3" fill="#f6e7c6"/></g>');
  out.push(text(108, 53, "INSELKRONIK · " + T("postcardTitle").toUpperCase(), 13, "#d4b886", ' letter-spacing="2.4" font-weight="600"'));
  out.push(text(106, 99, truncate(title, 30), 43, "#f6e7c6", ' font-family="Georgia, serif" font-weight="700"'));

  out.push(rect(850, 43, 306, 70, "#1b293b"));
  out.push(text(1003, 72, T("year", { y: year }), 25, "#f6e7c6", ' text-anchor="middle" font-weight="700"'));
  out.push(text(1003, 97, truncate(era, 34), 15, "#cbd5e1", ' text-anchor="middle"'));

  const kpis = [
    [T("pop"), formatInt23(sum.pop, lang)],
    [T("gdp"), formatDec23(sum.gdp, 1, lang)],
    [T("stability"), formatPct23(sum.stability, lang)],
    [T("territory"), formatInt23(sum.settlements, lang) + " / " + formatInt23(sum.provinces, lang)],
  ];
  kpis.forEach(([label, value], i) => {
    const x = 44 + i * 282;
    out.push('<g data-postcard-kpi="' + i + '">');
    out.push(rect(x, 137, 266, 88));
    out.push(text(x + 18, 163, label, 14, "#a8b5c5"));
    out.push(text(x + 18, 204, truncate(value, 18), 32, "#f8fafc", ' font-weight="700"'));
    out.push("</g>");
  });

  out.push(text(44, 257, T("mix").toUpperCase(), 13, "#d4b886", ' letter-spacing="1.5" font-weight="600"'));
  const total = TIERS23.reduce((acc, k) => acc + sum.mix[k], 0);
  out.push('<rect x="44" y="270" width="1112" height="18" rx="4" fill="#263449"/>');
  let offset = 44;
  if (total > 0) {
    for (const tier of TIERS23) {
      const w = 1112 * sum.mix[tier] / total;
      if (w > 0) out.push('<rect data-tier="' + tier + '" x="' + offset.toFixed(2) + '" y="270" width="' + w.toFixed(2) + '" height="18" fill="' + TIER_COLORS23[tier] + '"/>');
      offset += w;
    }
  }
  TIERS23.forEach((tier, i) => {
    const x = 44 + i * 282;
    out.push('<circle cx="' + (x + 6) + '" cy="309" r="5" fill="' + TIER_COLORS23[tier] + '"/>');
    out.push(text(x + 19, 314, T(TIER_KEYS23[tier]) + " · " + formatInt23(sum.mix[tier], lang), 14, "#cbd5e1"));
  });

  out.push(text(44, 351, T("topNations").toUpperCase(), 13, "#d4b886", ' letter-spacing="1.5" font-weight="600"'));
  if (!nations.length) {
    out.push(rect(44, 365, 1112, 116));
    out.push(text(64, 428, T("noData"), 17, "#94a3b8"));
  }
  nations.forEach(({ n, stats }, i) => {
    const x = 44 + i * 376;
    out.push('<g data-postcard-nation="' + esc(n.id) + '">');
    out.push(rect(x, 365, 360, 116));
    const crest = buildRealmCrestSvg(n, lang).replace("<svg ", '<svg x="' + (x + 16) + '" y="389" ');
    out.push(crest.replace('width="36" height="40"', 'width="54" height="60"'));
    out.push(text(x + 86, 399, (i + 1) + ". " + truncate(localized23(n.name || String(n.id), lang), 22), 21, "#f6e7c6", ' font-weight="700"'));
    out.push(text(x + 86, 427, T("pop") + ": " + formatInt23(stats.pop, lang), 15, "#e2e8f0"));
    out.push(text(x + 86, 452, T("gdp") + ": " + formatDec23(stats.gdp, 1, lang) + " · " + T("provinces") + ": " + formatInt23(stats.provinces, lang), 14, "#a8b5c5"));
    out.push("</g>");
  });

  out.push(rect(44, 501, 1112, 112, "#182333"));
  out.push('<path d="M64 519 V595" stroke="#d4b886" stroke-width="3" stroke-linecap="round"/>');
  out.push(text(80, 527, (T("latestChronicle") + highlightYear).toUpperCase(), 12, "#d4b886", ' letter-spacing="1.3" font-weight="600"'));
  const chronicleWidth = note ? 64 : 112;
  const chronicleLines = wrap(highlightText, chronicleWidth, 2);
  chronicleLines.forEach((line, i) => out.push(text(80, 558 + i * 27, line, 18, "#f1f5f9", ' font-family="Georgia, serif"')));
  if (note) {
    out.push('<path d="M716 519 V595" stroke="#d4b886" stroke-opacity="0.25"/>');
    const noteLines = wrap(note, 43, 3);
    noteLines.forEach((line, i) => out.push(text(738, 537 + i * 25, line, 16, "#e9d5a8", ' font-style="italic"')));
  }
  out.push(text(44, 638, "Inselkronik Studio", 12, "#94a3b8"));
  out.push(text(1156, 638, T("nations") + ": " + formatInt23(sum.nations, lang), 12, "#94a3b8", ' text-anchor="end"'));
  out.push("</svg>");
  return out.join("");
}
