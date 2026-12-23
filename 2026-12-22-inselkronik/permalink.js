// Inselkronik v1.1 - teilbare URL-Permalinks (#tab=...&topo=...&seed=...&rot=...&layer=...)
// Reine Encode/Decode-Logik ohne DOM, damit sie auch in Node-Tests laeuft.
// Ungueltige oder unbekannte Werte werden ignoriert (Default bleibt bestehen).

export const PERMALINK_TABS = ["live", "lab", "atlas", "sensitivity", "replicator", "compare", "sculptor", "counterfactual", "evolution", "phases", "pareto", "resilience", "invasion", "ews", "topology", "cycles"];
export const PERMALINK_TOPOS = ["custom", "continent", "twin_islands", "ring_atoll", "resource_bottleneck", "sym_continent"];
export const PERMALINK_LAYERS = ["ideology", "wealth", "unrest", "resources"];
export const PERMALINK_CMODES = ["topology", "rotation", "counterfactual"];
export const PERMALINK_IV_AXES = ["tax", "coll", "cent", "open", "mil", "trad", "exp"];
export const PERMALINK_IV_MODES = ["fast", "deep"];
export const PERMALINK_IV_TARGETS = ["market_republic", "feudal_monarchy", "planned_collective", "free_communes", "workshop"];
export const PERMALINK_TOPO_LAYERS = ["flips", "betweenness"];
export const PERMALINK_EWS_OVERLAYS = ["ar1", "variance", "skewness", "moran", "border", "composite"];
// v2.9 Tab 16 Zyklen & Rhythmen: eigene Topologie-Liste (archipelago, mountain_spine sind keine globalen Topos)
export const PERMALINK_CYC_TOPOS = ["continent", "archipelago", "ring_atoll", "mountain_spine"];
export const PERMALINK_CYC_SERIES = ["dominantShare", "flipRate", "population", "meanWealth", "wealthGini", "unrest", "elitePressure", "lineageEntropy", "activeFactions"];
export const PERMALINK_CYC_PAIRS = ["elitePressure->flipRate", "dominantShare->elitePressure", "dominantShare->unrest", "unrest->flipRate", "wealthGini->unrest", "elitePressure->dominantShare", "wealthGini->dominantShare", "unrest->dominantShare", "dominantShare->flipRate"];
export const SEED_MIN = 1;
export const SEED_MAX = 999999;

function parseSeed(v) {
  if (v === undefined || v === null || !/^\d{1,7}$/.test(String(v))) return null;
  const n = parseInt(v, 10);
  return n >= SEED_MIN && n <= SEED_MAX ? n : null;
}

function parseRot(v) {
  if (v === undefined || v === null) return null;
  const s = String(v).replace(/\u00b0/g, "").trim();
  if (/^[0-3]$/.test(s)) return parseInt(s, 10);
  if (s === "90") return 1;
  if (s === "180") return 2;
  if (s === "270") return 3;
  return null;
}

function parseSlot(v) {
  if (v === undefined || v === null || !/^[0-3]$/.test(String(v))) return null;
  return parseInt(v, 10);
}

function parseAxes(v) {
  if (typeof v !== "string") return null;
  const parts = v.split(",");
  if (parts.length !== 7) return null;
  const out = [];
  for (const p of parts) {
    if (!/^\d(\.\d+)?$/.test(p.trim())) return null;
    const x = Number(p.trim());
    if (!(x >= 0 && x <= 1)) return null;
    out.push(Math.round(x * 100) / 100);
  }
  return out;
}

// v1.2 Insel-Formerei: ci=<Base64URL> (v2: 778 Bytes -> 1038 Zeichen inkl. CRC-8; v1: 524 Zeichen rueckwaertskompatibel).
// Nur Zeichensatz/Laenge werden hier geprueft; Version, Laenge & Pruefsumme prueft decodeCustomIsland. Ungueltig -> ciInvalid.
export const CI_PATTERN = /^[A-Za-z0-9_-]{500,1100}$/;

function pick(v, list) {
  return list.includes(v) ? v : null;
}

/**
 * Liest einen Hash ("#a=1&b=2"), einen Query-String ("?a=1") oder location-artige Strings.
 * Liefert ein Objekt nur mit den gueltig erkannten Feldern.
 */
export function decodePermalink(raw) {
  const out = {};
  if (typeof raw !== "string") return out;
  let s = raw.trim();
  const hi = s.indexOf("#");
  if (hi >= 0) s = s.slice(hi + 1);
  else {
    const qi = s.indexOf("?");
    if (qi >= 0) s = s.slice(qi + 1);
    else if (/^https?:/i.test(s)) s = "";
  }
  if (!s) return out;
  let params;
  try { params = new URLSearchParams(s); } catch (_e) { return out; }
  const g = (k) => (params.has(k) ? params.get(k) : undefined);

  const tab = pick(g("tab"), PERMALINK_TABS); if (tab) out.tab = tab;
  const topo = pick(g("topo"), PERMALINK_TOPOS); if (topo) out.topo = topo;
  const seed = parseSeed(g("seed")); if (seed !== null) out.seed = seed;
  const rot = parseRot(g("rot")); if (rot !== null) out.rot = rot;
  const layer = pick(g("layer"), PERMALINK_LAYERS); if (layer) out.layer = layer;

  const cmode = pick(g("cmode"), PERMALINK_CMODES); if (cmode) out.cmode = cmode;
  const topoA = pick(g("topoA"), PERMALINK_TOPOS); if (topoA) out.topoA = topoA;
  const topoB = pick(g("topoB"), PERMALINK_TOPOS); if (topoB) out.topoB = topoB;
  const rotA = parseRot(g("rotA")); if (rotA !== null) out.rotA = rotA;
  const rotB = parseRot(g("rotB")); if (rotB !== null) out.rotB = rotB;
  const cseed = parseSeed(g("cseed")); if (cseed !== null) out.cseed = cseed;

  // v2.6 Tab 13 Invasion & ESS: ivaxis (PIP-Achse), ivmode (fast|deep), ivtarget (Audit-Ziel)
  const ivaxis = pick(g("ivaxis"), PERMALINK_IV_AXES); if (ivaxis) out.ivaxis = ivaxis;
  const ivmode = pick(g("ivmode"), PERMALINK_IV_MODES); if (ivmode) out.ivmode = ivmode;
  const ivtarget = pick(g("ivtarget"), PERMALINK_IV_TARGETS); if (ivtarget) out.ivtarget = ivtarget;

  // v2.7 Tab 14 Kipppunkte & EWS: ewsmode (fast|deep), ewsoverlay
  const ewsmode = pick(g("ewsmode"), PERMALINK_IV_MODES); if (ewsmode) out.ewsmode = ewsmode;
  const ewsoverlay = pick(g("ewsoverlay"), PERMALINK_EWS_OVERLAYS); if (ewsoverlay) out.ewsoverlay = ewsoverlay;

  // v2.8 Tab 15 Netzwerk & Grenzen: topomode (fast|deep), topolayer (flips|betweenness)
  const topomode = pick(g("topomode"), PERMALINK_IV_MODES); if (topomode) out.topomode = topomode;
  const topolayer = pick(g("topolayer"), PERMALINK_TOPO_LAYERS); if (topolayer) out.topolayer = topolayer;

  // v2.9 Tab 16 Zyklen & Rhythmen: cyctopo, cycmode, cycseries, cycpair, cycdet
  const cyctopo = pick(g("cyctopo"), PERMALINK_CYC_TOPOS); if (cyctopo) out.cyctopo = cyctopo;
  const cycmode = pick(g("cycmode"), PERMALINK_IV_MODES); if (cycmode) out.cycmode = cycmode;
  const cycseries = pick(g("cycseries"), PERMALINK_CYC_SERIES); if (cycseries) out.cycseries = cycseries;
  const cycpair = pick(g("cycpair"), PERMALINK_CYC_PAIRS); if (cycpair) out.cycpair = cycpair;
  if (g("cycdet") === "1") out.cycdet = 1;
  else if (g("cycdet") === "0") out.cycdet = 0;

  const slot = parseSlot(g("slot")); if (slot !== null) out.slot = slot;
  const ax = parseAxes(g("ax")); if (ax) out.ax = ax;
  if (g("custom") === "1") out.custom = true;
  if (params.has("ci")) {
    const ci = g("ci");
    if (typeof ci === "string" && CI_PATTERN.test(ci)) out.ci = ci;
    else out.ciInvalid = true;
  }
  return out;
}

/** Baut den Hash inklusive fuehrendem "#". */
export function encodePermalink(state) {
  const st = state || {};
  const parts = [];
  const add = (k, v) => { if (v !== undefined && v !== null && v !== "") parts.push(k + "=" + v); };
  const tab = pick(st.tab, PERMALINK_TABS) || "live";
  add("tab", tab);
  add("topo", pick(st.topo, PERMALINK_TOPOS) || "continent");
  add("seed", parseSeed(st.seed) ?? 2026);
  add("rot", parseRot(st.rot) ?? 0);
  add("layer", pick(st.layer, PERMALINK_LAYERS) || "ideology");
  if (tab === "invasion") {
    if (st.ivaxis !== undefined && pick(st.ivaxis, PERMALINK_IV_AXES) && st.ivaxis !== "tax") add("ivaxis", st.ivaxis);
    if (st.ivmode === "deep") add("ivmode", "deep");
    if (st.ivtarget !== undefined && pick(st.ivtarget, PERMALINK_IV_TARGETS) && st.ivtarget !== "market_republic") add("ivtarget", st.ivtarget);
  }
  if (tab === "ews") {
    if (st.ewsmode === "deep") add("ewsmode", "deep");
    if (st.ewsoverlay !== undefined && pick(st.ewsoverlay, PERMALINK_EWS_OVERLAYS) && st.ewsoverlay !== "ar1") add("ewsoverlay", st.ewsoverlay);
  }
  if (tab === "topology") {
    if (st.topomode === "deep") add("topomode", "deep");
    if (st.topolayer !== undefined && pick(st.topolayer, PERMALINK_TOPO_LAYERS) && st.topolayer !== "flips") add("topolayer", st.topolayer);
  }
  if (tab === "cycles") {
    if (st.cyctopo !== undefined && pick(st.cyctopo, PERMALINK_CYC_TOPOS) && st.cyctopo !== "continent") add("cyctopo", st.cyctopo);
    if (st.cycmode === "deep") add("cycmode", "deep");
    if (st.cycseries !== undefined && pick(st.cycseries, PERMALINK_CYC_SERIES) && st.cycseries !== "dominantShare") add("cycseries", st.cycseries);
    if (st.cycpair !== undefined && pick(st.cycpair, PERMALINK_CYC_PAIRS) && st.cycpair !== "elitePressure->flipRate") add("cycpair", st.cycpair);
    if (st.cycdet === 1) add("cycdet", "1");
  }
  if (tab === "compare") {
    add("cmode", pick(st.cmode, PERMALINK_CMODES) || "topology");
    if (st.topoA !== undefined) add("topoA", pick(st.topoA, PERMALINK_TOPOS));
    add("topoB", pick(st.topoB, PERMALINK_TOPOS) || "twin_islands");
    if (st.rotA !== undefined) add("rotA", parseRot(st.rotA));
    add("rotB", parseRot(st.rotB) ?? 2);
    add("cseed", parseSeed(st.cseed) ?? 2026);
  }
  const ax = Array.isArray(st.ax) && st.ax.length === 7 ? st.ax : null;
  if (ax) {
    add("slot", parseSlot(st.slot) ?? 0);
    add("ax", ax.map((x) => Math.max(0, Math.min(1, Number(x) || 0)).toFixed(2)).join(","));
    if (st.custom) add("custom", "1");
  }
  // v1.2: eigene Insel als ci=...; topo=custom nur, wenn eine eigene Insel mitgeliefert wird
  if (typeof st.ci === "string" && CI_PATTERN.test(st.ci)) add("ci", st.ci);
  return "#" + parts.join("&");
}
