// phase20_overlays.js — Inselkronik Studio Phase 20 (v20.0 / UI-v16):
// Kategorisierter, kompakter Overlay-Waehler fuer alle 44 Overlays (0..43), 100% rueckwaertskompatibel.

export const QUICK_OVERLAY_IDS = [
  "terrain",
  "politics",
  "economy",
  "trade",
  "population",
  "military",
];

export const OVERLAY_CATEGORIES = [
  {
    id: "atlas",
    i18nKey: "p20_cat_atlas",
    overlays: ["terrain", "politics", "fertility", "ecology", "urbanization", "infrastructure"],
  },
  {
    id: "economy",
    i18nKey: "p20_cat_economy",
    overlays: ["economy", "trade", "prices", "maritime_trade", "finance", "unemployment", "supply_bottleneck", "energy_balance", "unmet_demand", "regional_price_index", "trade_throughput"],
  },
  {
    id: "society",
    i18nKey: "p20_cat_society",
    overlays: ["population", "culture", "cultural_influence", "literacy", "migration", "health_index", "care_capacity", "human_capital", "age_youth", "age_elderly", "natural_growth", "net_migration_cohorts", "labor_availability", "culture_dominant", "religion_dominant", "ideology_dominant", "cultural_diversity", "identity_tension", "conversion_rate"],
  },
  {
    id: "state",
    i18nKey: "p20_cat_state",
    overlays: ["institutions", "ideology", "public_trust", "rule_of_law", "corruption", "corruption_index", "crime_rate", "media_reach"],
  },
  {
    id: "security",
    i18nKey: "p20_cat_security",
    overlays: ["military", "supply_lines", "unrest", "social_unrest", "info_security", "epidemic_risk", "p30_cultural_pull", "p30_transfers", "p30_economic_pressure", "p30_treaties"],
  },
  {
    id: "science",
    i18nKey: "p20_cat_science",
    overlays: ["tech_level", "research_output", "orbital_coverage", "emissions", "grid_stress", "hazard_risk", "disaster_damage", "resilience_index", "tech_selected", "knowledge_level", "knowledge_epoch", "knowledge_archive", "knowledge_loss", "knowledge_gap"],
  },
];

export const ALL_44_OVERLAYS = OVERLAY_CATEGORIES.flatMap((c) => c.overlays);

export function findOverlayCategory(overlayId) {
  for (const cat of OVERLAY_CATEGORIES) {
    if (cat.overlays.includes(overlayId)) return cat.id;
  }
  return null;
}

const PHASE26_PICKER_LAYERS = ["age_youth", "age_elderly", "natural_growth", "net_migration_cohorts", "labor_availability"];
let phase26PickerAvailable = true;
export function setPhase26PickerAvailable(available) {
  phase26PickerAvailable = Boolean(available);
}
const PHASE27_PICKER_LAYERS = ["culture_dominant", "religion_dominant", "ideology_dominant", "cultural_diversity", "identity_tension", "conversion_rate"];
let phase27PickerAvailable = true;
export function setPhase27PickerAvailable(available) {
  phase27PickerAvailable = Boolean(available);
}
export function isPhase27PickerAvailable() { return phase27PickerAvailable; }
const PHASE28_PICKER_LAYERS = ["tech_selected", "knowledge_level", "knowledge_epoch", "knowledge_archive", "knowledge_loss", "knowledge_gap"];
let phase28PickerAvailable = true;
export function setPhase28PickerAvailable(available) {
  phase28PickerAvailable = Boolean(available);
}
export function isPhase28PickerAvailable() { return phase28PickerAvailable; }
const PHASE30_PICKER_LAYERS = ["p30_cultural_pull", "p30_transfers", "p30_economic_pressure", "p30_treaties"];
let phase30PickerAvailable = true;
export function setPhase30PickerAvailable(available) {
  phase30PickerAvailable = Boolean(available);
}
export function isPhase30PickerAvailable() { return phase30PickerAvailable; }
function pickerVisible(id) {
  if (!phase30PickerAvailable && PHASE30_PICKER_LAYERS.includes(id)) return false;
  return (phase26PickerAvailable || !PHASE26_PICKER_LAYERS.includes(id)) && (phase27PickerAvailable || !PHASE27_PICKER_LAYERS.includes(id)) && (phase28PickerAvailable || !PHASE28_PICKER_LAYERS.includes(id));
}
export function availableOverlayCount() {
  return ALL_44_OVERLAYS.filter(pickerVisible).length;
}

export function filterOverlayCategories(query, labelFn) {
  const categories = OVERLAY_CATEGORIES.map(c => ({...c, overlays:c.overlays.filter(pickerVisible)}));
  const q = String(query || "").trim().toLowerCase();
  if (!q) return categories;
  const out = [];
  for (const cat of categories) {
    const matched = cat.overlays.filter((id) => {
      const lbl = String(labelFn ? labelFn(id) : id).toLowerCase();
      return id.toLowerCase().includes(q) || lbl.includes(q);
    });
    if (matched.length > 0) out.push({ ...cat, overlays: matched });
  }
  return out;
}

export function computeCompactVisibleIds(activeOverlay) {
  const set = new Set(QUICK_OVERLAY_IDS);
  if (activeOverlay && ALL_44_OVERLAYS.includes(activeOverlay)) {
    set.add(activeOverlay);
  }
  return [...set];
}
