// phase22_i18n.js — Inselkronik Studio Phase 22 (v22.0 / UI-v18)
// Zweisprachige Texte: de (de-CH, konsequent ss, 0 Eszett) & en.

export const PHASE22_I18N = {
  de: {
    // Topbar / Buttons
    chronicleBtn: "Chronik",
    chronicleBtnTip: "Lebendige Inselchronik oeffnen (C)",
    nationBtn: "Reich",
    nationBtnTip: "Reichs-Steckbrief oeffnen (N)",
    bookmarksBtn: "Lesezeichen",
    bookmarksBtnTip: "Atlas-Lesezeichen oeffnen (B)",
    close: "Schliessen",

    // Chronicle Drawer
    chronicleTitle: "Inselchronik",
    chronicleSubtitle: "Meilensteine & Wendepunkte",
    chronicleEmpty: "Noch keine Meilensteine verzeichnet. Lass die Zeit laufen, um die Geschichte der Insel zu erleben.",
    chronicleExport: "Als Markdown exportieren",
    chronicleExportDone: "Chronik exportiert",
    chronicleCount: "{n} Eintraege",
    chronicleJumpTip: "Auf Karte zeigen",
    yearShort: "J.{y}",
    tickShort: "Takt {t}",

    // Chronicle Categories
    catAll: "Alle",
    catSettlement: "Siedlungen",
    catEconomy: "Wirtschaft",
    catDiplomacy: "Diplomatie",
    catCrisis: "Krisen",

    // Settlement tiers
    tierHamlet: "Weiler",
    tierTown: "Kleinstadt",
    tierCity: "Stadt",
    tierMetropolis: "Metropole",

    // Chronicle templates
    evUpgradeTitle: "{prov} wird zur {tier}",
    evUpgradeBody: "{prov} ({nation}) waechst von {fromTier} auf {tier} mit {pop} Einwohnern.",
    evPopMilestoneTitle: "{nation}: {milestone} Einwohner",
    evPopMilestoneBody: "Die Bevoelkerung von {nation} ueberschreitet die Marke von {milestone} Einwohnern.",
    evGdpRecordTitle: "Wirtschaftshoch in {nation}",
    evGdpRecordBody: "Das BIP von {nation} erreicht ein neues Hoch von {gdp} ({delta}).",
    evBoomTitle: "Aufschwung in {nation}",
    evBoomBody: "Starker Wirtschaftsaufschwung in {nation}: BIP-Wachstum {delta}.",
    evRecessionTitle: "Abschwung in {nation}",
    evRecessionBody: "Konjunkturrueckgang in {nation}: BIP veraendert sich um {delta}.",
    evAllianceTitle: "Buendnis: {a} & {b}",
    evAllianceBody: "{a} und {b} schliessen ein formelles Buendnis.",
    evTradeTitle: "Handelspakt: {a} & {b}",
    evTradeBody: "{a} und {b} vertiefen ihren Seehandel.",
    evWarTitle: "Krieg zwischen {a} & {b}",
    evWarBody: "Die Spannungen zwischen {a} und {b} eskalieren zum offenen Krieg.",
    evPeaceTitle: "Friedensschluss: {a} & {b}",
    evPeaceBody: "{a} und {b} unterzeichnen einen Friedensvertrag.",
    evLawTitle: "Reform in {nation}: {law}",
    evLawBody: "{nation} setzt das Gesetz «{law}» in Kraft.",
    evCrisisStartTitle: "Krise in {nation}: {crisis}",
    evCrisisStartBody: "Eine neue Krise («{crisis}») trifft {nation}.",
    evCrisisEndTitle: "Krise ueberwunden: {nation}",
    evCrisisEndBody: "{nation} ueberwindet die Krise «{crisis}».",

    // Markdown Export
    mdTitle: "# Inselchronik — {world}",
    mdGenerated: "Exportiert im Jahr {year} (Takt {tick})",
    mdEmpty: "_Noch keine Meilensteine aufgezeichnet._",

    // Nation Dossier Card
    nationTitle: "Reichs-Steckbrief",
    nationCapital: "Hauptstadt",
    nationPop: "Bevoelkerung",
    nationGdp: "Gesamt-BIP",
    nationProvinces: "Provinzen",
    nationStability: "Stabilitaet",
    nationMix: "Siedlungs-Mix",
    nationRelations: "Beziehungen",
    nationNoRelations: "Keine aktiven Vertraege oder Rivalitaeten",
    relAlly: "Verbuendet",
    relTrade: "Handel",
    relRival: "Rivale",
    relWar: "Krieg",
    nationZoomCapital: "Hauptstadt zeigen",
    nationOpenInspector: "Im Inspektor oeffnen",

    // Bookmarks Popover
    bookmarksTitle: "Atlas-Lesezeichen",
    bookmarksQuick: "Schnellansichten",
    bookmarksOverview: "Insel-Uebersicht",
    bookmarksMetropolis: "Groesste Metropole",
    bookmarksSaved: "Gespeicherte Ansichten ({n}/{max})",
    bookmarksEmpty: "Noch keine Lesezeichen gespeichert.",
    bookmarksSaveCurrent: "Aktuelle Ansicht speichern",
    bookmarksPlaceholder: "Name der Ansicht…",
    bookmarksFull: "Alle {max} Plaetze belegt",
    bookmarksJump: "Anfliegen",
    bookmarksRename: "Umbenennen",
    bookmarksDelete: "Loeschen",
    bookmarksDefaultName: "Ansicht {n}",
  },
  en: {
    // Topbar / Buttons
    chronicleBtn: "Chronicle",
    chronicleBtnTip: "Open living island chronicle (C)",
    nationBtn: "Nation",
    nationBtnTip: "Open nation dossier (N)",
    bookmarksBtn: "Bookmarks",
    bookmarksBtnTip: "Open atlas bookmarks (B)",
    close: "Close",

    // Chronicle Drawer
    chronicleTitle: "Island Chronicle",
    chronicleSubtitle: "Milestones & turning points",
    chronicleEmpty: "No milestones recorded yet. Advance time to watch the island's story unfold.",
    chronicleExport: "Export as Markdown",
    chronicleExportDone: "Chronicle exported",
    chronicleCount: "{n} entries",
    chronicleJumpTip: "Show on map",
    yearShort: "Y.{y}",
    tickShort: "Tick {t}",

    // Chronicle Categories
    catAll: "All",
    catSettlement: "Settlements",
    catEconomy: "Economy",
    catDiplomacy: "Diplomacy",
    catCrisis: "Crises",

    // Settlement tiers
    tierHamlet: "Hamlet",
    tierTown: "Town",
    tierCity: "City",
    tierMetropolis: "Metropolis",

    // Chronicle templates
    evUpgradeTitle: "{prov} grows into a {tier}",
    evUpgradeBody: "{prov} ({nation}) advances from {fromTier} to {tier} with {pop} inhabitants.",
    evPopMilestoneTitle: "{nation}: {milestone} inhabitants",
    evPopMilestoneBody: "The population of {nation} crosses {milestone} inhabitants.",
    evGdpRecordTitle: "Economic peak in {nation}",
    evGdpRecordBody: "GDP in {nation} reaches a new record of {gdp} ({delta}).",
    evBoomTitle: "Economic boom in {nation}",
    evBoomBody: "Strong expansion in {nation}: GDP growth {delta}.",
    evRecessionTitle: "Downturn in {nation}",
    evRecessionBody: "Economic contraction in {nation}: GDP shifts by {delta}.",
    evAllianceTitle: "Alliance: {a} & {b}",
    evAllianceBody: "{a} and {b} sign a formal alliance.",
    evTradeTitle: "Trade pact: {a} & {b}",
    evTradeBody: "{a} and {b} deepen maritime trade.",
    evWarTitle: "War between {a} & {b}",
    evWarBody: "Tensions between {a} and {b} escalate into open war.",
    evPeaceTitle: "Peace treaty: {a} & {b}",
    evPeaceBody: "{a} and {b} sign a peace treaty.",
    evLawTitle: "Reform in {nation}: {law}",
    evLawBody: "{nation} enacts the law “{law}”.",
    evCrisisStartTitle: "Crisis in {nation}: {crisis}",
    evCrisisStartBody: "A new crisis (“{crisis}”) strikes {nation}.",
    evCrisisEndTitle: "Crisis resolved: {nation}",
    evCrisisEndBody: "{nation} overcomes the crisis “{crisis}”.",

    // Markdown Export
    mdTitle: "# Island Chronicle — {world}",
    mdGenerated: "Exported in Year {year} (Tick {tick})",
    mdEmpty: "_No milestones recorded yet._",

    // Nation Dossier Card
    nationTitle: "Nation Dossier",
    nationCapital: "Capital",
    nationPop: "Population",
    nationGdp: "Total GDP",
    nationProvinces: "Provinces",
    nationStability: "Stability",
    nationMix: "Settlement mix",
    nationRelations: "Relations",
    nationNoRelations: "No active treaties or rivalries",
    relAlly: "Allied",
    relTrade: "Trade",
    relRival: "Rival",
    relWar: "War",
    nationZoomCapital: "Zoom to capital",
    nationOpenInspector: "Open in inspector",

    // Bookmarks Popover
    bookmarksTitle: "Atlas Bookmarks",
    bookmarksQuick: "Quick views",
    bookmarksOverview: "Island overview",
    bookmarksMetropolis: "Largest metropolis",
    bookmarksSaved: "Saved views ({n}/{max})",
    bookmarksEmpty: "No saved bookmarks yet.",
    bookmarksSaveCurrent: "Save current view",
    bookmarksPlaceholder: "View name…",
    bookmarksFull: "All {max} slots used",
    bookmarksJump: "Jump",
    bookmarksRename: "Rename",
    bookmarksDelete: "Delete",
    bookmarksDefaultName: "View {n}",
  },
};

// Umlaut-saubere Schweizer Schreibung fuer sichtbare UI-Strings (0 Eszett)
PHASE22_I18N.de.chronicleBtnTip = "Lebendige Inselchronik öffnen (C)";
PHASE22_I18N.de.bookmarksBtnTip = "Atlas-Lesezeichen öffnen (B)";
PHASE22_I18N.de.nationBtnTip = "Reichs-Steckbrief öffnen (N)";
PHASE22_I18N.de.chronicleCount = "{n} Einträge";
PHASE22_I18N.de.tierTown = "Kleinstadt";
PHASE22_I18N.de.evUpgradeBody = "{prov} ({nation}) wächst von {fromTier} auf {tier} mit {pop} Einwohnern.";
PHASE22_I18N.de.evPopMilestoneBody = "Die Bevölkerung von {nation} überschreitet die Marke von {milestone} Einwohnern.";
PHASE22_I18N.de.evRecessionBody = "Konjunkturrückgang in {nation}: BIP verändert sich um {delta}.";
PHASE22_I18N.de.evAllianceTitle = "Bündnis: {a} & {b}";
PHASE22_I18N.de.evAllianceBody = "{a} und {b} schliessen ein formelles Bündnis.";
PHASE22_I18N.de.evCrisisEndTitle = "Krise überwunden: {nation}";
PHASE22_I18N.de.evCrisisEndBody = "{nation} überwindet die Krise «{crisis}».";
PHASE22_I18N.de.nationPop = "Bevölkerung";
PHASE22_I18N.de.nationStability = "Stabilität";
PHASE22_I18N.de.nationNoRelations = "Keine aktiven Verträge oder Rivalitäten";
PHASE22_I18N.de.relAlly = "Verbündet";
PHASE22_I18N.de.nationOpenInspector = "Im Inspektor öffnen";
PHASE22_I18N.de.bookmarksOverview = "Insel-Übersicht";
PHASE22_I18N.de.bookmarksMetropolis = "Grösste Metropole";
PHASE22_I18N.de.bookmarksFull = "Alle {max} Plätze belegt";
PHASE22_I18N.de.bookmarksDelete = "Löschen";

// Krisenarten: de-CH und EN
export const CRISIS_ALIASES22 = {"plague_outbreak":"plague","epidemic":"plague","pandemic":"plague","disease":"plague","hunger":"famine","starvation":"famine","rebellion":"revolt","rebellions":"revolt","rebel":"revolt","uprising":"revolt","revolution":"revolt","unrest":"revolt","civilwar":"civil_war","storm":"cyclone","hurricane":"cyclone","earthquake":"quake","fire":"wildfire","floods":"flood","panic":"financial_panic","financial_crisis":"financial_panic","schisms":"schism","naval_blockade":"blockade"};
export const CRISIS_TYPES22 = ["plague","famine","revolt","civil_war","cyclone","drought","wildfire","quake","flood","storm_surge","cold_snap","financial_panic","outbreak","respiratory","waterborne","vector","zoonotic","schism","blockade","unknown"];
const CRISIS_LABELS22 = {"plague":["Seuche","Plague"],"famine":["Hungersnot","Famine"],"revolt":["Aufstand","Revolt"],"civil_war":["Bürgerkrieg","Civil war"],"cyclone":["Zyklon","Cyclone"],"drought":["Dürre","Drought"],"wildfire":["Waldbrand","Wildfire"],"quake":["Erdbeben","Earthquake"],"flood":["Überschwemmung","Flood"],"storm_surge":["Sturmflut","Storm surge"],"cold_snap":["Kältewelle","Cold snap"],"financial_panic":["Finanzpanik","Financial panic"],"outbreak":["Krankheitsausbruch","Disease outbreak"],"respiratory":["Atemwegs-Ausbruch","Respiratory outbreak"],"waterborne":["Wasserbürtiger Ausbruch","Waterborne outbreak"],"vector":["Vektor-Ausbruch","Vector-borne outbreak"],"zoonotic":["Zoonose","Zoonotic outbreak"],"schism":["Schisma","Schism"],"blockade":["Seeblockade","Naval blockade"],"unknown":["Unbekannte Krise","Unknown crisis"]};
for (const [kind, labels] of Object.entries(CRISIS_LABELS22)) {
  PHASE22_I18N.de["crisis_" + kind] = labels[0];
  PHASE22_I18N.en["crisis_" + kind] = labels[1];
}

export function normalizeCrisis22(value) {
  if (value == null || value === false || value === 0 || value === "") return null;
  if (value === 1) return "famine";
  if (value === 2) return "plague";
  if (value === true) return "unknown";
  if (typeof value === "object") {
    if (value.active === false) return null;
    const inner = value.type ?? value.kind ?? value.crisis ?? value.name;
    if (inner != null && inner !== value) return normalizeCrisis22(inner);
    if (value.hasPlague || value.plague) return "plague";
    if (value.hasFamine || value.famine) return "famine";
    return "unknown";
  }
  const key = String(value).trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!key || key === "none" || key === "0" || key === "false") return null;
  if (key === "1") return "famine";
  if (key === "2") return "plague";
  if (Object.prototype.hasOwnProperty.call(CRISIS_ALIASES22, key)) return CRISIS_ALIASES22[key];
  return key;
}

export function crisisLabel22(lang, value) {
  const kind = normalizeCrisis22(value);
  if (!kind) return "";
  const dict = PHASE22_I18N[lang === "en" ? "en" : "de"];
  if (Object.prototype.hasOwnProperty.call(CRISIS_LABELS22, kind)) return dict["crisis_" + kind];
  for (const [k, labels] of Object.entries(CRISIS_LABELS22)) {
    if (labels.some((l) => l.toLowerCase() === kind)) return dict["crisis_" + k];
  }
  return dict.crisis_unknown;
}

export function t22(lang, key, vars = null) {
  const dict = PHASE22_I18N[lang === "en" ? "en" : "de"];
  let str = dict[key] ?? PHASE22_I18N.de[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll("{" + k + "}", String(v));
    }
  }
  return str;
}

export function formatInt22(value, lang = "de") {
  const n = Math.round(Number(value) || 0);
  const neg = n < 0;
  const absStr = String(Math.abs(n));
  const sep = lang === "en" ? "," : "'";
  const grouped = absStr.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return (neg ? "\u2212" : "") + grouped;
}

export function formatDec22(value, decimals = 1, lang = "de") {
  const num = Number(value) || 0;
  const neg = num < 0;
  const fixed = Math.abs(num).toFixed(decimals);
  const [intPart, fracPart] = fixed.split(".");
  const sep = lang === "en" ? "," : "'";
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  const decSep = lang === "en" ? "." : ",";
  const out = fracPart !== undefined ? grouped + decSep + fracPart : grouped;
  return (neg ? "\u2212" : "") + out;
}

export function formatPctDelta22(pct, lang = "de") {
  const num = Number(pct) || 0;
  const sign = num > 0 ? "+" : num < 0 ? "\u2212" : "";
  const fixed = Math.abs(num).toFixed(1);
  const formatted = lang === "en" ? fixed : fixed.replace(".", ",");
  return sign + formatted + (lang === "en" ? "%" : " %");
}
