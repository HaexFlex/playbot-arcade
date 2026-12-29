// phase22_nation_card.js — Reichs-Steckbrief & Offline-SVG-Wappen (reines Modul)

import { t22, formatInt22, formatDec22 } from "./phase22_i18n.js";
import { settlementTierFromPop } from "./phase22_chronicle.js";

export function buildNationCrestSvg(nation) {
  const color = /^#[0-9a-fA-F]{3,8}$/.test(nation?.color || "") ? nation.color : "#d4b886";
  const initial = (String(nation?.name || "I").trim().charAt(0) || "I").toUpperCase().replace(/[<>&"']/g, "");
  return (
    `<svg class="p22-crest" viewBox="0 0 36 40" width="32" height="36" aria-hidden="true">` +
    `<path d="M18 2 L33 7 V20 C33 29.5 25.8 35.5 18 38 C10.2 35.5 3 29.5 3 20 V7 Z" fill="${color}" fill-opacity="0.24" stroke="${color}" stroke-width="2"/>` +
    `<path d="M18 6 L29 10 V19.5 C29 26.8 23.6 31.6 18 33.7 C12.4 31.6 7 26.8 7 19.5 V10 Z" fill="none" stroke="rgba(246,231,198,0.45)" stroke-width="1"/>` +
    `<text x="18" y="23.5" text-anchor="middle" fill="#f8fafc" font-size="14" font-weight="700" font-family="system-ui, sans-serif">${initial}</text>` +
    `</svg>`
  );
}

export function buildNationDossier(nation, snapshot, lang = "de") {
  if (!nation) return null;
  const provinces = (Array.isArray(snapshot?.provinces) ? snapshot.provinces : []).filter(
    (p) => String(p.nationId) === String(nation.id)
  );
  const nations = Array.isArray(snapshot?.nations) ? snapshot.nations : [];
  const relations = Array.isArray(snapshot?.relations) ? snapshot.relations : [];
  const nationById = new Map(nations.map((n) => [String(n.id), n]));

  const mix = { metropolis: 0, city: 0, town: 0, hamlet: 0 };
  let popSum = 0;
  let gdpSum = 0;
  let stabSum = 0;
  for (const p of provinces) {
    const tier = p.tier || settlementTierFromPop(p.pop);
    if (mix[tier] !== undefined) mix[tier] += 1;
    popSum += Number(p.pop) || 0;
    gdpSum += Number(p.gdp) || 0;
    stabSum += Number(p.stability ?? nation.stability ?? 70);
  }

  const totalPop = Number(nation.pop) || popSum;
  const totalGdp = Number(nation.gdp) || gdpSum;
  const meanStab = provinces.length > 0 ? stabSum / provinces.length : Number(nation.stability ?? 0);
  const capital = provinces.find((p) => String(p.id) === String(nation.capitalId)) || provinces[0] || null;

  const mixParts = [];
  if (mix.metropolis) mixParts.push(`${mix.metropolis} ${t22(lang, "tierMetropolis")}`);
  if (mix.city) mixParts.push(`${mix.city} ${t22(lang, "tierCity")}`);
  if (mix.town) mixParts.push(`${mix.town} ${t22(lang, "tierTown")}`);
  if (mix.hamlet) mixParts.push(`${mix.hamlet} ${t22(lang, "tierHamlet")}`);

  const relItems = [];
  for (const r of relations) {
    if (String(r.a) !== String(nation.id) && String(r.b) !== String(nation.id)) continue;
    const status = String(r.status || "neutral");
    if (status === "neutral" || status === "peace") continue;
    const otherId = String(r.a) === String(nation.id) ? String(r.b) : String(r.a);
    const other = nationById.get(otherId);
    const labelKey =
      status === "ally" ? "relAlly" :
      status === "trade" ? "relTrade" :
      status === "war" ? "relWar" : "relRival";
    relItems.push({
      otherId,
      otherName: other?.name || otherId,
      otherColor: other?.color || "#94a3b8",
      status,
      statusLabel: t22(lang, labelKey),
    });
  }

  return {
    id: nation.id,
    name: nation.name || String(nation.id),
    color: nation.color || "#d4b886",
    regime: nation.regime || "",
    capitalId: capital?.id ?? nation.capitalId ?? null,
    capitalName: capital?.name || "—",
    crestSvg: buildNationCrestSvg(nation),
    metrics: {
      pop: formatInt22(totalPop, lang),
      gdp: formatDec22(totalGdp, 1, lang),
      provinces: formatInt22(provinces.length, lang),
      stability: formatDec22(meanStab, 1, lang) + (lang === "en" ? "%" : " %"),
    },
    mix,
    mixText: mixParts.length ? mixParts.join(" · ") : "—",
    relations: relItems,
    ...(snapshot?.p30?.nations ? { p30: (() => {
      const n = snapshot.p30.nations.find(x => String(x.id) === String(nation.id));
      return n && Array.isArray(n.traits) ? { enabled: Boolean(snapshot.p30.traits_enabled), values: n.traits.slice(0, 9) } : null;
    })() } : {}),
  };
}
