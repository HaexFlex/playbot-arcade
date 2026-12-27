import { availableOverlayCount } from "./phase20_overlays.js";
// phase21_i18n.js — Inselkronik Studio Phase 21 (v21.0 / UI-v17):
// Ansichts-Tiefe, Provinz-Fokus-Steckbrief & 4-Schritt-Atlas-Rundgang.
// Zweisprachig de-CH (konsequent ss, 0 Eszett) & en.

export const PHASE21_I18N = {
  de: {
    p21_tier_label: "Ansichts-Tiefe",
    p21_tier_explorer: "Entdecker",
    p21_tier_strategist: "Stratege",
    p21_tier_studio: "Vollstudio",
    p21_tier_explorer_tip: "5 Kerntabs für den ruhigen Einstieg",
    p21_tier_strategist_tip: "10 Tabs inkl. Gesellschaft, Energie, Krisen & Finanzen",
    p21_tier_studio_tip: "Alle 16 Fach-Tabs inkl. Wissenschaft, Justiz, Editor & Labor",
    p21_tier_more_tpl: "+{n} weitere",
    p21_tier_all_shown: "Alle 16 aktiv",

    p21_spot_label: "Provinz-Steckbrief",
    p21_spot_close: "Steckbrief schliessen",
    p21_spot_tier_0: "Weiler",
    p21_spot_tier_1: "Städtchen",
    p21_spot_tier_2: "Stadt",
    p21_spot_tier_3: "Metropole",
    p21_spot_pop: "Bevölkerung",
    p21_spot_gdp: "BIP",
    p21_spot_stability: "Stabilität",
    p21_spot_trend: "Trend",
    p21_spot_sector: "Leitsektor",
    p21_spot_zoom: "Heranzoomen",
    p21_spot_inspect: "Im Inspektor",
    p21_spot_trend_up: "Wachsend",
    p21_spot_trend_flat: "Stabil",
    p21_spot_trend_down: "Rückläufig",
    p21_spot_independent: "Unabhängig",

    p21_tour_btn: "Rundgang",
    p21_tour_btn_tip: "Kurzer 4-Schritt-Atlas-Rundgang",
    p21_tour_step_of: "Schritt {cur} von {total}",
    p21_tour_prev: "Zurück",
    p21_tour_next: "Weiter",
    p21_tour_done: "Fertig",
    p21_tour_close: "Rundgang schliessen",

    p21_tour_1_title: "3D-Insel & Zoom-Stufen",
    p21_tour_1_body: "Drehe und zoome die Insel frei. Von weit oben siehst du Grenzen und Relief, beim Heranzoomen erwachen Weiler, Städte und Metropolen zum Leben.",
    p21_tour_2_title: "Zeit & Simulation steuern",
    p21_tour_2_body: "Starte die Simulation mit der Leertaste oder springe gezielt um +1 Takt oder +1 Jahr weiter. Alle Zahlen und Siedlungen entwickeln sich live.",
    p21_tour_3_title: "Provinz anklicken & Steckbrief",
    p21_tour_3_body: "Klicke auf eine Siedlung oder Provinz für den kompakten Atlas-Steckbrief mit Ausbaustufe, Bevölkerung, BIP und Direkt-Zoom.",
    p21_tour_4_title: "Ebenen, Overlays & Ansichts-Tiefe",
    p21_tour_4_body: "Starte ruhig im Modus «Entdecker» mit 5 Kerntabs. Über «Ebenen», «Alle 47 Overlays» und «Stratege / Vollstudio» schaltest du jederzeit die volle Tiefe frei.",
  },
  en: {
    p21_tier_label: "View Depth",
    p21_tier_explorer: "Explorer",
    p21_tier_strategist: "Strategist",
    p21_tier_studio: "Full Studio",
    p21_tier_explorer_tip: "5 core tabs for a calm first look",
    p21_tier_strategist_tip: "10 tabs including society, energy, crises & finance",
    p21_tier_studio_tip: "All 16 specialist tabs including science, justice, editor & lab",
    p21_tier_more_tpl: "+{n} more",
    p21_tier_all_shown: "All 16 active",

    p21_spot_label: "Province spotlight",
    p21_spot_close: "Close spotlight",
    p21_spot_tier_0: "Hamlet",
    p21_spot_tier_1: "Town",
    p21_spot_tier_2: "City",
    p21_spot_tier_3: "Metropolis",
    p21_spot_pop: "Population",
    p21_spot_gdp: "GDP",
    p21_spot_stability: "Stability",
    p21_spot_trend: "Trend",
    p21_spot_sector: "Lead Sector",
    p21_spot_zoom: "Zoom in",
    p21_spot_inspect: "Open Inspector",
    p21_spot_trend_up: "Growing",
    p21_spot_trend_flat: "Steady",
    p21_spot_trend_down: "Declining",
    p21_spot_independent: "Independent",

    p21_tour_btn: "Tour",
    p21_tour_btn_tip: "Quick 4-step atlas tour",
    p21_tour_step_of: "Step {cur} of {total}",
    p21_tour_prev: "Back",
    p21_tour_next: "Next",
    p21_tour_done: "Done",
    p21_tour_close: "Close tour",

    p21_tour_1_title: "3D Island & Zoom LOD",
    p21_tour_1_body: "Orbit and zoom the island freely. From afar you read relief and borders; zoom in to watch hamlets, cities and metropolises come alive.",
    p21_tour_2_title: "Time & Simulation Controls",
    p21_tour_2_body: "Press Space to run or pause, or step forward by +1 tick or +1 year. Every settlement, market and border evolves live.",
    p21_tour_3_title: "Click a Province for Spotlight",
    p21_tour_3_body: "Click any settlement or province to open its compact atlas card with tier, population, GDP, trend and one-click zoom.",
    p21_tour_4_title: "Layers, Overlays & View Depth",
    p21_tour_4_body: "Begin calmly in Explorer mode with 5 core tabs. Unlock all 47 overlays, map layers, and Strategist or Full Studio tabs whenever you want more depth.",
  },
};

export function translatePhase21(key, lang = "de", vars = null) {
  const dict = PHASE21_I18N[lang === "en" ? "en" : "de"] || PHASE21_I18N.de;
  let text = dict[key] ?? PHASE21_I18N.de[key] ?? key;
  if (key === "p21_tour_4_body") text = text.replace(/\b47\b/, String(availableOverlayCount()));
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll("{" + k + "}", String(v));
    }
  }
  return text;
}
