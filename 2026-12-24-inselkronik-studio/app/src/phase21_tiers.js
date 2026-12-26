// phase21_tiers.js — Inselkronik Studio Phase 21 (v21.0 / UI-v17):
// Reines Zustandsmodul fuer die 3 Ansichts-Tiefen (Entdecker / Stratege / Vollstudio)
// ueber alle 16 echten Inspektor-Tabs (data-itab). DOM- und Headless-testbar.

export const ALL_INSPECTOR_TABS = Object.freeze([
  "province",
  "nations",
  "economy",
  "world",
  "diplomacy",
  "society",
  "energy",
  "crisis",
  "finance",
  "culture",
  "intel",
  "health",
  "justice",
  "science",
  "editor",
  "lab",
]);

export const TIER_ORDER = Object.freeze(["explorer", "strategist", "studio"]);

export const TIER_TABS = Object.freeze({
  explorer: Object.freeze(["province", "nations", "economy", "world", "diplomacy"]),
  strategist: Object.freeze([
    "province",
    "nations",
    "economy",
    "world",
    "diplomacy",
    "society",
    "energy",
    "crisis",
    "finance",
    "culture",
  ]),
  studio: ALL_INSPECTOR_TABS,
});

export function normalizeTier(tier) {
  return TIER_ORDER.includes(tier) ? tier : "explorer";
}

export function getVisibleTabsForTier(tier, activeTab = null) {
  const norm = normalizeTier(tier);
  const visible = new Set(TIER_TABS[norm]);
  // Rueckwaertskompatibilitaet: ein aktiv angesteuerter Tab bleibt immer sichtbar.
  if (activeTab && ALL_INSPECTOR_TABS.includes(activeTab)) {
    visible.add(activeTab);
  }
  return ALL_INSPECTOR_TABS.filter((id) => visible.has(id));
}

export function getHiddenTabCount(tier, activeTab = null) {
  const visible = getVisibleTabsForTier(tier, activeTab);
  return Math.max(0, ALL_INSPECTOR_TABS.length - visible.length);
}

export function getNextTier(tier) {
  const norm = normalizeTier(tier);
  const idx = TIER_ORDER.indexOf(norm);
  return TIER_ORDER[(idx + 1) % TIER_ORDER.length];
}

export function minTierForTab(tabId) {
  for (const tier of TIER_ORDER) {
    if (TIER_TABS[tier].includes(tabId)) return tier;
  }
  return "studio";
}
