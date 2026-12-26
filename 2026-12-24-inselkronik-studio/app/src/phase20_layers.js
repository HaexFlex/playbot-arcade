// phase20_layers.js — Inselkronik Studio Phase 20 (v20.0 / UI-v16):
// Zustandslogik fuer Kartenebenen & Atlas-Presets (reines Modul, DOM- und Headless-testbar).

export const MAP_VISUAL_PRESETS = {
  atlas: {
    settlements: true,
    armies: true,
    tradeRoutes: true,
    borders: true,
    thematicProps: "auto",
    bars: false,
  },
  detailed: {
    settlements: true,
    armies: true,
    tradeRoutes: true,
    borders: true,
    thematicProps: "on",
    bars: true,
  },
};

export const OVERLAY_TO_THEMATIC_PHASE = {
  finance: 11,
  maritime_trade: 11,
  tech_level: 11,
  urbanization: 12,
  social_unrest: 12,
  migration: 12,
  energy_balance: 13,
  emissions: 13,
  grid_stress: 13,
  hazard_risk: 14,
  disaster_damage: 14,
  resilience_index: 14,
  public_trust: 15,
  info_security: 15,
  media_reach: 15,
  health_index: 16,
  epidemic_risk: 16,
  care_capacity: 16,
  rule_of_law: 17,
  crime_rate: 17,
  corruption_index: 17,
  human_capital: 18,
  research_output: 18,
  orbital_coverage: 18,
};

export function createLayerVisibilityState(initialPreset = "atlas") {
  const base = MAP_VISUAL_PRESETS[initialPreset] || MAP_VISUAL_PRESETS.atlas;
  return { ...base };
}

export function normalizeLayerVisibility(current, partial = {}) {
  const next = { ...current };
  for (const key of ["settlements", "armies", "tradeRoutes", "borders", "bars"]) {
    if (typeof partial[key] === "boolean") next[key] = partial[key];
  }
  if (partial.thematicProps === "auto" || partial.thematicProps === "on" || partial.thematicProps === "off") {
    next.thematicProps = partial.thematicProps;
  }
  return next;
}

export function resolveVisibleThematicPhases(visibility, activeOverlay) {
  const mode = visibility?.thematicProps || "auto";
  if (mode === "off") return [];
  if (mode === "on") return [11, 12, 13, 14, 15, 16, 17, 18];
  const matched = OVERLAY_TO_THEMATIC_PHASE[activeOverlay];
  return matched ? [matched] : [];
}

export function detectPresetName(visibility) {
  for (const [name, preset] of Object.entries(MAP_VISUAL_PRESETS)) {
    const same = Object.keys(preset).every((k) => visibility[k] === preset[k]);
    if (same) return name;
  }
  return "custom";
}
