// map_engine.js — WebGL2 3D MapEngine für Inselkronik Studio (adaptiert aus Kartenwerk, 11 Layer, 400+ Provinzen, 0 Eszett)
import { TERRAIN_VS, TERRAIN_FS, OCEAN_VS, OCEAN_FS, RIBBON_VS, RIBBON_FS, INST_VS, INST_FS, CLOUD_VS, CLOUD_FS, CLOUD_LAYER_FS, FX_VS, FX_FS, FLOW_VS, FLOW_FS, STRAT_VS, STRAT_FS, P9_VS, P9_FS, P11_VS, P11_FS, P12_CITY_VS, P12_CITY_FS, P12_ARC_VS, P12_ARC_FS, P13_OBJ_VS, P13_OBJ_FS, P13_LINE_VS, P13_LINE_FS, P14_OBJ_VS, P14_OBJ_FS, P14_ARC_VS, P14_ARC_FS, P15_OBJ_VS, P15_OBJ_FS, P15_ARC_VS, P15_ARC_FS, P16_OBJ_VS, P16_OBJ_FS, P16_ARC_VS, P16_ARC_FS, P17_OBJ_VS, P17_OBJ_FS, P17_ARC_VS, P17_ARC_FS, P18_OBJ_VS, P18_OBJ_FS, P18_ARC_VS, P18_ARC_FS, P19_SETTLEMENT_VS, P19_SETTLEMENT_FS } from "./shaders.js";
import { OrbitalCamera, raymarchHeight, rayPlane, projectPoint } from "./camera.js";

const N = 256;
const VSCALE = 1.65;
const SEA_Y = 0.0;
const LAND_TRADE_LIFT = 1.35; // Welt-Einheiten über dem Relief (vorher 0.45)
const PROV_TEX_W = 512;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Phase 2: Grafik-Qualitätsstufen
export const QUALITY_PRESETS = {
  low:    { dprCap: 1.0,  waterDetail: 0.15, cloudShadow: 0.0, ao: 0.45, pulseDetail: 0.25, tradeBase: 0.55, cityDensity: 0.45, armyDetail: 0.5,  wakeScale: 0.7 },
  medium: { dprCap: 1.25, waterDetail: 0.55, cloudShadow: 0.5, ao: 0.8,  pulseDetail: 0.6,  tradeBase: 0.7,  cityDensity: 0.72, armyDetail: 0.75, wakeScale: 0.85 },
  high:   { dprCap: 1.5,  waterDetail: 0.85, cloudShadow: 1.0, ao: 1.0,  pulseDetail: 1.0,  tradeBase: 0.85, cityDensity: 1.0,  armyDetail: 1.0,  wakeScale: 1.0 },
  ultra:  { dprCap: 2.0,  waterDetail: 1.0,  cloudShadow: 1.0, ao: 1.15, pulseDetail: 1.0,  tradeBase: 0.9,  cityDensity: 1.2,  armyDetail: 1.0,  wakeScale: 1.25 },
};
// Phase 3: Wolkenschicht, Monumente und Effekt-Partikel je Qualitaetsstufe
export const QUALITY_PHASE3 = {
  low:    { cloudLayer: 0.0,  monuments: 0.6, fxParticles: 0.4 },
  medium: { cloudLayer: 0.7,  monuments: 0.85, fxParticles: 0.7 },
  high:   { cloudLayer: 0.9,  monuments: 1.0, fxParticles: 1.0 },
  ultra:  { cloudLayer: 1.0,  monuments: 1.0, fxParticles: 1.0 },
};
export const BRUSH_TOOLS = ["raise", "lower", "biome", "owner"];
export const BRUSH_COLORS = { raise: [0.45, 0.95, 0.55], lower: [1.0, 0.55, 0.30], biome: [0.40, 0.85, 1.0], owner: [0.95, 0.45, 0.95] };
// Phase 3: Schneegrenze. height01 0..1 bildet linear auf 0..SNOW_REF Hoeheneinheiten ab.
const SNOW_REF = 20.0;
const SNOWLINE_SEASON = [0.66, 0.76, 0.62, 0.55]; // Fruehling, Sommer, Herbst, Winter (Winter = Default 0.55)
const FX_MAX = 12;
const h_isSea = (w, k) => w.heightmap[k] <= 0.0;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const SEASONS = ["spring", "summer", "autumn", "winter"];
const SEASON_ALIASES = { spring: 0, summer: 1, autumn: 2, fall: 2, winter: 3, fruehling: 0, sommer: 1, herbst: 2 };
export function seasonIndex(v) {
  if (v === null || v === undefined || v === "auto") return -1;
  if (typeof v === "number" && isFinite(v)) return ((Math.round(v) % 4) + 4) % 4;
  const k = String(v).toLowerCase();
  if (k in SEASON_ALIASES) return SEASON_ALIASES[k];
  const n = parseInt(k, 10);
  return isFinite(n) ? ((n % 4) + 4) % 4 : -1;
}
function crisisCode(v) {
  if (v === null || v === undefined || v === false || v === 0 || v === "none") return 0;
  if (v === 2 || v === "plague" || v === "seuche") return 2;
  if (typeof v === "object") return v.plague || v.hasPlague ? 2 : (v.famine || v.hasFamine || v.crisis ? 1 : 0);
  return 1;
}
function provinceCrisis(pr) {
  if (!pr) return 0;
  if (pr.hasPlague || pr.plague) return 2;
  if (pr.hasFamine || pr.famine) return 1;
  return crisisCode(pr.crisis);
}

export const OVERLAYS = [
  "terrain",
  "politics",
  "economy",
  "trade",
  "prices",
  "population",
  "culture",
  "unrest",
  "military",
  "ideology",
  "fertility",
  "infrastructure",
  "unemployment",
  "supply_bottleneck",
  "institutions",
  "corruption",
  "supply_lines",
  "cultural_influence",
  "literacy",
  "ecology",
  "finance",
  "maritime_trade",
  "tech_level",
  "urbanization",
  "social_unrest",
  "migration",
  "energy_balance",
  "emissions",
  "grid_stress",
  "hazard_risk",
  "disaster_damage",
  "resilience_index",
  "public_trust",
  "info_security",
  "media_reach",
  "health_index",
  "epidemic_risk",
  "care_capacity",
  "rule_of_law",
  "crime_rate",
  "corruption_index",
  "human_capital",
  "research_output",
  "orbital_coverage",
];

// Phase 18: Aliase
export const OVERLAY_ALIASES_P18 = {
  humanCapital: "human_capital",
  researchOutput: "research_output",
  orbitalCoverage: "orbital_coverage",
};

// Phase 17: Aliase
export const OVERLAY_ALIASES_P17 = {
  ruleOfLaw: "rule_of_law",
  crimeRate: "crime_rate",
  corruptionIndex: "corruption_index",
};

// Phase 16: Overlay-Modi (Alias der Overlay-Liste, Indizes 0..37)
export const OVERLAY_MODES = OVERLAYS;
// Phase 20: Karten-Presets
const P20_PRESETS = {
  atlas: { settlements: true, armies: true, tradeRoutes: true, borders: true, thematicProps: "auto", bars: false },
  detailed: { settlements: true, armies: true, tradeRoutes: true, borders: true, thematicProps: "on", bars: true },
};

// Phase 16: Aliase
export const OVERLAY_ALIASES_P16 = {
  healthIndex: "health_index",
  epidemicRisk: "epidemic_risk",
  outbreak_risk: "epidemic_risk",
  careCapacity: "care_capacity",
};

// Phase 15: Aliase
export const OVERLAY_ALIASES_P15 = {
  publicTrust: "public_trust",
  institutional_trust: "public_trust",
  infoSecurity: "info_security",
  cybersecurity: "info_security",
  mediaReach: "media_reach",
  media_connectivity: "media_reach",
};

// Phase 14: Aliase
export const OVERLAY_ALIASES_P14 = {
  hazardRisk: "hazard_risk",
  disasterDamage: "disaster_damage",
  resilienceIndex: "resilience_index",
};

// Phase 13: Aliase
export const OVERLAY_ALIASES_P13 = {
  energyBalance: "energy_balance",
  grid_balance: "energy_balance",
  gridBalance: "energy_balance",
  emissions_mt: "emissions",
  co2: "emissions",
  co2_emissions: "emissions",
  gridStress: "grid_stress",
  blackout_risk: "grid_stress",
  blackoutRisk: "grid_stress",
};

// Phase 12: Aliase. "unrest" bleibt das bestehende Overlay (Index 7) und wird daher NICHT umgeleitet.
export const OVERLAY_ALIASES_P12 = {
  urban: "urbanization",
  urbanisation: "urbanization",
  urbanization_rate: "urbanization",
  urbanizationRate: "urbanization",
  socialUnrest: "social_unrest",
  social_tension: "social_unrest",
  net_migration: "migration",
  netMigration: "migration",
};

// Phase 11: Aliase. "tech" war in den Indizes 0..19 nicht belegt und zeigt daher auf tech_level.
export const OVERLAY_ALIASES_P11 = {
  maritime: "maritime_trade",
  maritimeTrade: "maritime_trade",
  maritime_trade_volume: "maritime_trade",
  techLevel: "tech_level",
  tech: "tech_level",
  technology: "tech_level",
  finance_stability: "finance",
  financialStability: "finance",
};

// Phase 10: Aliase fuer das Kultur-Ausstrahlungs-Overlay (das bestehende "culture" bleibt das kategoriale Kultur/Religion-Overlay)
export const OVERLAY_ALIASES_P10 = {
  culture_influence: "cultural_influence",
  cultureInfluence: "cultural_influence",
  culturalInfluence: "cultural_influence",
  literacy_rate: "literacy",
  ecology_health: "ecology",
};

export const EPOCHS = {
  antiquity: {
    sunAz: 42, sunEl: 46,
    sun: [1.14, 1.00, 0.80], sky: [0.66, 0.78, 0.90], ground: [0.40, 0.34, 0.25],
    fog: [0.76, 0.83, 0.89], fogDensity: 0.00058, tint: [1.03, 1.00, 0.94],
    clouds: 0.28, deep: [0.05, 0.16, 0.27], shallow: [0.16, 0.56, 0.58],
    wall: [0.92, 0.88, 0.80], roof: [0.78, 0.42, 0.26], accent: [0.85, 0.72, 0.42],
  },
  medieval: {
    sunAz: 52, sunEl: 38,
    sun: [1.06, 0.98, 0.88], sky: [0.60, 0.72, 0.85], ground: [0.32, 0.32, 0.26],
    fog: [0.68, 0.75, 0.83], fogDensity: 0.00068, tint: [0.99, 1.00, 1.00],
    clouds: 0.46, deep: [0.04, 0.13, 0.22], shallow: [0.14, 0.46, 0.48],
    wall: [0.82, 0.78, 0.70], roof: [0.58, 0.32, 0.22], accent: [0.52, 0.50, 0.46],
  },
  industrial: {
    sunAz: 62, sunEl: 32,
    sun: [1.00, 0.91, 0.78], sky: [0.56, 0.63, 0.70], ground: [0.30, 0.27, 0.23],
    fog: [0.64, 0.66, 0.68], fogDensity: 0.00084, tint: [0.98, 0.96, 0.92],
    clouds: 0.60, deep: [0.04, 0.11, 0.18], shallow: [0.14, 0.38, 0.40],
    wall: [0.66, 0.44, 0.36], roof: [0.28, 0.30, 0.34], accent: [0.26, 0.26, 0.28],
  },
  modern: {
    sunAz: 36, sunEl: 54,
    sun: [1.08, 1.06, 1.04], sky: [0.64, 0.80, 0.96], ground: [0.34, 0.36, 0.38],
    fog: [0.74, 0.84, 0.94], fogDensity: 0.00050, tint: [1.00, 1.01, 1.03],
    clouds: 0.26, deep: [0.04, 0.14, 0.24], shallow: [0.12, 0.50, 0.56],
    wall: [0.78, 0.82, 0.86], roof: [0.34, 0.40, 0.46], accent: [0.46, 0.66, 0.82],
  },
};

function rgbArrToFloat(rgb) {
  if (Array.isArray(rgb)) {
    return rgb[0] > 1 || rgb[1] > 1 || rgb[2] > 1
      ? [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255]
      : [rgb[0], rgb[1], rgb[2]];
  }
  if (typeof rgb === "string" && rgb.startsWith("#")) {
    const n = parseInt(rgb.slice(1), 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  return [0.55, 0.55, 0.55];
}

// ------------------------------------------------------------------ Mesh-Baukasten
class MeshBuilder {
  constructor() { this.v = []; this.i = []; }
  vert(p, n, part) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], part); return this.v.length / 7 - 1; }
  quad(a, b, c, d, n, part) {
    const i0 = this.vert(a, n, part), i1 = this.vert(b, n, part), i2 = this.vert(c, n, part), i3 = this.vert(d, n, part);
    this.i.push(i0, i1, i2, i0, i2, i3);
  }
  tri(a, b, c, n, part) { const i0 = this.vert(a, n, part), i1 = this.vert(b, n, part), i2 = this.vert(c, n, part); this.i.push(i0, i1, i2); }
  box(x0, y0, z0, x1, y1, z1, part, top = true, bottom = false) {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], part);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], part);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], part);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], part);
    if (top) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], part);
    if (bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], part);
  }
  gableRoof(x0, x1, z0, z1, y, rh, part, gablePart = 0) {
    const zm = (z0 + z1) * 0.5, hz = (z1 - z0) * 0.5;
    const nl = Math.hypot(hz, rh);
    const n1 = [0, hz / nl, rh / nl], n2 = [0, hz / nl, -rh / nl];
    this.quad([x0, y, z1], [x1, y, z1], [x1, y + rh, zm], [x0, y + rh, zm], n1, part);
    this.quad([x1, y, z0], [x0, y, z0], [x0, y + rh, zm], [x1, y + rh, zm], n2, part);
    this.tri([x0, y, z0], [x0, y, z1], [x0, y + rh, zm], [-1, 0, 0], gablePart);
    this.tri([x1, y, z1], [x1, y, z0], [x1, y + rh, zm], [1, 0, 0], gablePart);
  }
  pyramid(x0, x1, z0, z1, y, rh, part) {
    const xm = (x0 + x1) * 0.5, zm = (z0 + z1) * 0.5;
    const apex = [xm, y + rh, zm];
    const face = (a, b) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = apex[0] - a[0], vy = apex[1] - a[1], vz = apex[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      this.tri(a, b, apex, [nx / l, ny / l, nz / l], part);
    };
    face([x0, y, z1], [x1, y, z1]); face([x1, y, z1], [x1, y, z0]);
    face([x1, y, z0], [x0, y, z0]); face([x0, y, z0], [x0, y, z1]);
  }
  cylinder(cx, cz, r, y0, y1, seg, part, topPart = part) {
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
      const am = (a0 + a1) * 0.5;
      const n = [Math.cos(am), 0, Math.sin(am)];
      const x0 = cx + Math.cos(a0) * r, z0 = cz + Math.sin(a0) * r;
      const x1 = cx + Math.cos(a1) * r, z1 = cz + Math.sin(a1) * r;
      this.quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], n, part);
      this.tri([cx, y1, cz], [x0, y1, z0], [x1, y1, z1], [0, 1, 0], topPart);
    }
  }
  data() { return { vertices: new Float32Array(this.v), indices: new Uint16Array(this.i) }; }
}

function meshHouse() { const m = new MeshBuilder(); m.box(-0.5, 0, -0.4, 0.5, 0.62, 0.4, 0); m.gableRoof(-0.5, 0.5, -0.4, 0.4, 0.62, 0.42, 1); return m.data(); }
function meshTownhouse() { const m = new MeshBuilder(); m.box(-0.42, 0, -0.38, 0.42, 1.15, 0.38, 0); m.gableRoof(-0.42, 0.42, -0.38, 0.38, 1.15, 0.36, 1); m.box(0.18, 1.1, -0.2, 0.30, 1.62, -0.08, 2); return m.data(); }
function meshTower() {
  const m = new MeshBuilder();
  m.box(-0.36, 0, -0.36, 0.36, 1.75, 0.36, 5);
  m.box(-0.44, 1.65, -0.44, 0.44, 1.85, 0.44, 5);
  m.pyramid(-0.42, 0.42, -0.42, 0.42, 1.85, 0.85, 1);
  return m.data();
}
function meshKeep() {
  const m = new MeshBuilder();
  m.box(-0.85, 0, -0.75, 0.85, 1.25, 0.75, 5);
  for (const [sx, sz] of [[-0.8, -0.7], [0.8, -0.7], [-0.8, 0.7], [0.8, 0.7]]) {
    m.box(sx - 0.24, 0, sz - 0.24, sx + 0.24, 1.75, sz + 0.24, 5);
    m.pyramid(sx - 0.28, sx + 0.28, sz - 0.28, sz + 0.28, 1.75, 0.55, 1);
  }
  m.box(-0.42, 1.25, -0.42, 0.42, 2.25, 0.42, 5);
  m.pyramid(-0.46, 0.46, -0.46, 0.46, 2.25, 0.75, 1);
  return m.data();
}
function meshModern() { const m = new MeshBuilder(); m.box(-0.4, 0, -0.4, 0.4, 2.2, 0.4, 0); m.box(-0.42, 2.2, -0.42, 0.42, 2.3, 0.42, 2); m.box(-0.15, 2.3, -0.15, 0.15, 2.55, 0.15, 2); return m.data(); }
function meshIndustrial() { const m = new MeshBuilder(); m.box(-0.7, 0, -0.45, 0.7, 0.8, 0.45, 0); m.gableRoof(-0.7, 0.7, -0.45, 0.45, 0.8, 0.3, 1); m.box(0.35, 0.8, -0.25, 0.52, 2.1, -0.08, 2); return m.data(); }
function meshTemple() {
  const m = new MeshBuilder();
  m.box(-0.85, 0, -0.58, 0.85, 0.22, 0.58, 5);
  m.box(-0.62, 0.22, -0.36, 0.62, 0.95, 0.36, 0);
  for (let i = -3; i <= 3; i++) {
    m.box(i * 0.24 - 0.05, 0.22, 0.46, i * 0.24 + 0.05, 0.98, 0.54, 0);
    m.box(i * 0.24 - 0.05, 0.22, -0.54, i * 0.24 + 0.05, 0.98, -0.46, 0);
  }
  m.gableRoof(-0.86, 0.86, -0.58, 0.58, 0.98, 0.42, 1);
  return m.data();
}
// Phase 3: epochenspezifische Monumente
function meshAmphitheater() {
  const m = new MeshBuilder();
  const seg = 14;
  for (let k = 0; k < seg; k++) {
    const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
    const tier = (r0, r1, y0, y1, part) => {
      const p = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r * 0.82];
      const n = [Math.cos((a0 + a1) / 2), 0.2, Math.sin((a0 + a1) / 2)];
      m.quad(p(r1, a0, y0), p(r1, a1, y0), p(r1, a1, y1), p(r1, a0, y1), n, part);
      m.quad(p(r0, a1, y1), p(r1, a1, y1), p(r1, a0, y1), p(r0, a0, y1), [0, 1, 0], part);
      m.quad(p(r0, a0, y0), p(r0, a1, y0), p(r0, a1, y1), p(r0, a0, y1), [-n[0], 0.2, -n[2]], part);
    };
    tier(0.42, 0.62, 0, 0.22, 5);
    tier(0.62, 0.84, 0, 0.44, 0);
    tier(0.84, 1.05, 0, 0.66, 5);
  }
  // Heller Arenaboden (Faerbung wie Segeltuch), damit die Arena nicht als schwarzes Loch wirkt
  m.cylinder(0, 0, 0.44, 0, 0.06, seg, 0, 4);
  return m.data();
}
function meshColumn() {
  const m = new MeshBuilder();
  m.box(-0.2, 0, -0.2, 0.2, 0.1, 0.2, 5);
  m.cylinder(0, 0, 0.11, 0.1, 1.45, 7, 0);
  m.box(-0.2, 1.45, -0.2, 0.2, 1.58, 0.2, 5);
  return m.data();
}
function meshCathedral() {
  const m = new MeshBuilder();
  m.box(-0.45, 0, -1.0, 0.45, 1.05, 0.55, 5);
  m.gableRoof(-0.45, 0.45, -1.0, 0.55, 1.05, 0.5, 1, 5);
  m.box(-1.0, 0, -0.2, 1.0, 0.85, 0.25, 5);
  m.gableRoof(-1.0, 1.0, -0.2, 0.25, 0.85, 0.4, 1, 5);
  for (const sx of [-0.3, 0.3]) {
    m.box(sx - 0.2, 0, 0.55, sx + 0.2, 1.9, 0.95, 5);
    m.pyramid(sx - 0.24, sx + 0.24, 0.51, 0.99, 1.9, 0.85, 1);
  }
  m.box(-0.08, 1.5, -0.3, 0.08, 2.1, -0.14, 2);
  return m.data();
}
function meshWall() {
  // Gerades Mauerstueck entlang x, Laenge 1, mit Zinnen
  const m = new MeshBuilder();
  m.box(-0.5, 0, -0.09, 0.5, 0.62, 0.09, 5);
  for (let k = 0; k < 4; k++) { const x = -0.5 + k * 0.25 + 0.06; m.box(x, 0.62, -0.09, x + 0.12, 0.78, 0.09, 5); }
  return m.data();
}
function meshFactory() {
  const m = new MeshBuilder();
  m.box(-0.9, 0, -0.5, 0.9, 0.75, 0.5, 0);
  // Sheddach (Saegedach)
  for (let k = 0; k < 3; k++) {
    const z0 = -0.5 + k * 0.333, z1 = z0 + 0.333;
    m.quad([-0.9, 0.75, z1], [0.9, 0.75, z1], [0.9, 1.05, z0 + 0.08], [-0.9, 1.05, z0 + 0.08], [0, 0.7, 0.7], 1);
    m.quad([-0.9, 0.75, z0], [-0.9, 1.05, z0 + 0.08], [0.9, 1.05, z0 + 0.08], [0.9, 0.75, z0], [0, 0.3, -0.9], 2);
  }
  m.cylinder(-0.62, -0.28, 0.11, 0.7, 2.35, 7, 2);
  m.cylinder(-0.36, -0.30, 0.09, 0.7, 1.95, 7, 2);
  return m.data();
}
function meshSkyscraper() {
  const m = new MeshBuilder();
  m.box(-0.36, 0, -0.36, 0.36, 2.6, 0.36, 0);
  m.box(-0.26, 2.6, -0.26, 0.26, 3.6, 0.26, 2);
  m.box(-0.15, 3.6, -0.15, 0.15, 4.3, 0.15, 0);
  m.box(-0.03, 4.3, -0.03, 0.03, 5.0, 0.03, 2);
  return m.data();
}
function meshPier() {
  const m = new MeshBuilder();
  m.box(-0.32, 0.15, 0, 0.32, 0.28, 1.0, 3);
  for (const z of [0.15, 0.5, 0.85]) for (const x of [-0.26, 0.26]) m.box(x - 0.05, -0.6, z - 0.05, x + 0.05, 0.34, z + 0.05, 3);
  return m.data();
}
function meshWarehouse() { const m = new MeshBuilder(); m.box(-0.5, 0, -0.35, 0.5, 0.55, 0.35, 3); m.gableRoof(-0.5, 0.5, -0.35, 0.35, 0.55, 0.3, 1, 3); return m.data(); }
function meshShip() {
  const m = new MeshBuilder();
  m.box(-0.32, 0.0, -0.82, 0.32, 0.38, 0.62, 3);
  m.quad([-0.32, 0.0, 0.62], [0, 0.12, 1.18], [0, 0.44, 1.15], [-0.32, 0.38, 0.62], [-0.7, 0.1, 0.7], 3);
  m.quad([0.32, 0.0, 0.62], [0.32, 0.38, 0.62], [0, 0.44, 1.15], [0, 0.12, 1.18], [0.7, 0.1, 0.7], 3);
  m.tri([-0.32, 0.38, 0.62], [0.32, 0.38, 0.62], [0, 0.44, 1.15], [0, 1, 0], 3);
  m.box(-0.30, 0.38, -0.82, 0.30, 0.62, -0.36, 3);
  m.box(-0.04, 0.38, -0.02, 0.04, 1.92, 0.06, 3);
  m.box(-0.58, 1.62, 0.04, 0.58, 1.68, 0.10, 3);
  m.quad([-0.55, 0.66, 0.09], [0.55, 0.66, 0.09], [0.55, 1.62, 0.09], [-0.55, 1.62, 0.09], [0, 0, 1], 4);
  m.quad([0.55, 0.66, 0.06], [-0.55, 0.66, 0.06], [-0.55, 1.62, 0.06], [0.55, 1.62, 0.06], [0, 0, -1], 4);
  m.quad([0, 1.72, 0.02], [0.52, 1.78, 0.02], [0.52, 1.92, 0.02], [0, 1.92, 0.02], [0, 0, 1], 6);
  return m.data();
}
function meshCart() {
  const m = new MeshBuilder();
  m.box(-0.24, 0.16, -0.38, 0.24, 0.40, 0.38, 3);
  m.box(-0.22, 0.40, -0.34, 0.22, 0.68, 0.34, 4);
  for (const sx of [-0.27, 0.27]) for (const sz of [-0.24, 0.24]) m.box(sx - 0.04, 0, sz - 0.12, sx + 0.04, 0.24, sz + 0.12, 3);
  return m.data();
}
function meshSoldier() {
  const m = new MeshBuilder();
  m.box(-0.14, 0, -0.10, 0.14, 0.42, 0.10, 6);
  m.box(-0.10, 0.42, -0.09, 0.10, 0.60, 0.09, 0);
  m.box(0.14, 0.12, -0.02, 0.19, 1.08, 0.03, 3);
  return m.data();
}
function meshBanner() {
  const m = new MeshBuilder();
  // Phase 2: höheres Feldzeichen mit Wimpelspitze und Querholz, damit Armeen auf Distanz lesbar sind
  m.box(-0.035, 0, -0.035, 0.035, 2.6, 0.035, 3);
  m.box(-0.05, 2.5, -0.05, 0.42, 2.58, 0.05, 3);
  m.quad([0.035, 1.62, 0], [1.25, 1.70, 0], [1.25, 2.50, 0], [0.035, 2.56, 0], [0, 0, 1], 6);
  m.quad([1.25, 1.70, -0.01], [0.035, 1.62, -0.01], [0.035, 2.56, -0.01], [1.25, 2.50, -0.01], [0, 0, -1], 6);
  m.tri([1.25, 1.70, 0], [1.62, 2.10, 0], [1.25, 2.50, 0], [0, 0, 1], 6);
  m.tri([1.62, 2.10, -0.01], [1.25, 1.70, -0.01], [1.25, 2.50, -0.01], [0, 0, -1], 6);
  return m.data();
}


// ============================ Phase 6: Epochen-Haefen, Konvois, High-Res-Export ============================
export const EPOCH_IDS = ["antiquity", "medieval", "industrial", "modern"];
const EPOCH_ALIASES = { antiquity: 0, antike: 0, medieval: 1, mittelalter: 1, industrial: 2, industrie: 2, modern: 3, moderne: 3 };
/** Epoche normalisieren: 0..3, "0".."3" oder String-ID. Liefert Index oder -1. */
export function epochIndexOf(v) {
  if (v === null || v === undefined || typeof v === "boolean") return -1;
  if (typeof v === "number") return isFinite(v) && v >= 0 ? Math.min(3, Math.round(v)) : -1;
  const k = String(v).trim().toLowerCase();
  if (/^[0-3]$/.test(k)) return +k;
  return k in EPOCH_ALIASES ? EPOCH_ALIASES[k] : -1;
}
// Epochen-Faerbung der Konvoi-Schiffe (Rumpf/Segel ueber Instanzfarbe mit Alpha > 0.5)
const CONVOY_TINT = {
  antiquity: [0.62, 0.40, 0.22],
  medieval: [0.46, 0.31, 0.19],
  industrial: [0.24, 0.24, 0.26],
  modern: [0.62, 0.66, 0.70],
};

function meshStoneQuay() {
  // Antike: steinerner Kai mit Kantensteinen entlang +z (Laenge 1)
  const m = new MeshBuilder();
  m.box(-0.62, -0.35, 0, 0.62, 0.26, 1.0, 5);
  m.box(-0.62, 0.26, 0.0, -0.46, 0.40, 1.0, 5);
  m.box(0.46, 0.26, 0.0, 0.62, 0.40, 1.0, 5);
  return m.data();
}
function meshPharos() {
  // Antiker Leuchtturm: gestufte Kalkstein-Tuerme mit Feuerkorb
  const m = new MeshBuilder();
  m.box(-0.46, -0.2, -0.46, 0.46, 0.28, 0.46, 5);
  m.box(-0.34, 0.28, -0.34, 0.34, 1.35, 0.34, 0);
  m.box(-0.25, 1.35, -0.25, 0.25, 2.25, 0.25, 0);
  m.cylinder(0, 0, 0.17, 2.25, 2.85, 8, 0);
  m.cylinder(0, 0, 0.12, 2.85, 3.1, 6, 2);
  m.pyramid(-0.22, 0.22, -0.22, 0.22, 3.1, 0.3, 1);
  return m.data();
}
function meshHarborTower() {
  // Mittelalter: befestigter Hafenturm mit Zinnenkranz
  const m = new MeshBuilder();
  m.box(-0.42, -0.3, -0.42, 0.42, 2.0, 0.42, 5);
  m.box(-0.52, 1.9, -0.52, 0.52, 2.15, 0.52, 5);
  for (const [x, z] of [[-0.52, -0.52], [0.32, -0.52], [-0.52, 0.32], [0.32, 0.32], [-0.1, -0.52], [-0.1, 0.42], [-0.52, -0.1], [0.42, -0.1]]) {
    m.box(x, 2.15, z, x + 0.2, 2.38, z + 0.1 + (Math.abs(x) > 0.4 && Math.abs(z) > 0.4 ? 0.1 : 0), 5);
  }
  m.pyramid(-0.5, 0.5, -0.5, 0.5, 2.15, 0.55, 1);
  return m.data();
}
function meshHarborCrane() {
  // Holz-/Eisen-Kran: Mast mit schraegem Ausleger und Seil (Holz in Mittelalter, Eisen in Industrie per Faerbung)
  const m = new MeshBuilder();
  m.box(-0.22, -0.1, -0.22, 0.22, 0.18, 0.22, 3);
  m.box(-0.07, 0.18, -0.07, 0.07, 1.9, 0.07, 3);
  // Ausleger schraeg nach +z oben
  m.box(-0.06, 1.72, -0.35, 0.06, 1.86, 0.1, 3);
  m.quad([-0.05, 1.55, 0], [0.05, 1.55, 0], [0.05, 2.25, 1.35], [-0.05, 2.25, 1.35], [0, 0.9, -0.4], 3);
  m.quad([0.05, 1.45, 0], [-0.05, 1.45, 0], [-0.05, 2.15, 1.35], [0.05, 2.15, 1.35], [0, -0.9, 0.4], 3);
  m.box(-0.015, 1.35, 1.2, 0.015, 2.22, 1.23, 3);
  m.box(-0.12, 1.18, 1.08, 0.12, 1.36, 1.34, 3);
  // Stuetzstrebe
  m.box(-0.04, 1.0, -0.55, 0.04, 1.9, -0.45, 3);
  return m.data();
}
function meshDockWarehouse() {
  // Industrie: Backstein-Lagerhalle am Kai mit Sheddach
  const m = new MeshBuilder();
  m.box(-0.55, 0, -0.85, 0.55, 0.72, 0.85, 0);
  for (let k = 0; k < 3; k++) {
    const z0 = -0.85 + k * 0.567, z1 = z0 + 0.567;
    m.quad([-0.55, 0.72, z1], [0.55, 0.72, z1], [0.55, 0.98, z0 + 0.1], [-0.55, 0.98, z0 + 0.1], [0, 0.7, 0.7], 1);
    m.quad([-0.55, 0.72, z0], [-0.55, 0.98, z0 + 0.1], [0.55, 0.98, z0 + 0.1], [0.55, 0.72, z0], [0, 0.3, -0.9], 2);
  }
  return m.data();
}
function meshDockChimney() {
  const m = new MeshBuilder();
  m.box(-0.2, 0, -0.2, 0.2, 0.3, 0.2, 0);
  m.cylinder(0, 0, 0.14, 0.3, 2.3, 8, 0);
  m.cylinder(0, 0, 0.17, 2.3, 2.45, 8, 2);
  // Rauchfahne
  m.box(-0.16, 2.5, -0.16, 0.18, 2.78, 0.16, 4);
  m.box(-0.1, 2.8, -0.24, 0.3, 3.05, 0.2, 4);
  return m.data();
}
function meshSteelDock() {
  // Moderne: breiter Stahlkai mit Pollern
  const m = new MeshBuilder();
  m.box(-1.25, -0.4, 0, 1.25, 0.2, 1.0, 3);
  m.box(-1.25, 0.2, 0, 1.25, 0.23, 1.0, 2);
  for (const z of [0.2, 0.55, 0.9]) for (const x of [-1.12, 1.12]) m.box(x - 0.05, 0.23, z - 0.05, x + 0.05, 0.36, z + 0.05, 2);
  return m.data();
}
function meshGantry() {
  // Moderne: Container-Portalkran ueber dem Kai (Beine links/rechts, Quertraeger, Ausleger)
  const m = new MeshBuilder();
  for (const x of [-1.0, 1.0]) for (const z of [-0.28, 0.28]) m.box(x - 0.07, -0.1, z - 0.07, x + 0.07, 2.0, z + 0.07, 2);
  for (const x of [-1.0, 1.0]) m.box(x - 0.08, 0.6, -0.3, x + 0.08, 0.7, 0.3, 2);
  m.box(-1.15, 2.0, -0.36, 1.15, 2.2, 0.36, 2);
  m.box(-0.12, 2.2, -1.6, 0.12, 2.36, 1.1, 2);
  m.box(-0.16, 1.75, -0.9, 0.16, 2.2, -0.66, 3);
  m.box(-0.2, 2.36, -0.3, 0.2, 2.62, 0.05, 0);
  return m.data();
}
function meshContainerStack() {
  const m = new MeshBuilder();
  const cols = [[0.72, 0.30, 0.22], [0.22, 0.42, 0.62], [0.30, 0.55, 0.36]];
  let k = 0;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
    const x0 = -0.62 + i * 0.64, z0 = -0.95 + j * 0.64;
    const lv = (i + j) % 3 === 0 ? 3 : 2;
    for (let l = 0; l < lv; l++) m.box(x0, l * 0.27, z0, x0 + 0.56, l * 0.27 + 0.25, z0 + 0.27, l === lv - 1 && k % 2 ? 2 : 3);
    k++;
  }
  void cols;
  return m.data();
}

// ------------------------------------------------------------------ GL-Helfer
function compile(gl, type, src, name) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error("Shader " + name + ": " + log);
  }
  return sh;
}

function program(gl, vs, fs, name) {
  const p = gl.createProgram();
  const s1 = compile(gl, gl.VERTEX_SHADER, vs, name + " VS");
  const s2 = compile(gl, gl.FRAGMENT_SHADER, fs, name + " FS");
  gl.attachShader(p, s1); gl.attachShader(p, s2); gl.linkProgram(p);
  gl.deleteShader(s1); gl.deleteShader(s2);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("Link " + name + ": " + gl.getProgramInfoLog(p));
  const u = {};
  const cnt = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < cnt; i++) {
    const info = gl.getActiveUniform(p, i);
    u[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}

function prepPolyline(pts) {
  if (!pts || pts.length < 2) return { pts: pts || [[0, 0], [0, 0]], cum: [0, 0], length: 0.001 };
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, length: cum[cum.length - 1] || 0.001 };
}

function samplePolyline(pl, s) {
  s = clamp(s, 0, pl.length);
  const c = pl.cum, pts = pl.pts;
  let lo = 0, hi = c.length - 2;
  while (lo < hi) { const m = (lo + hi) >> 1; if (c[m + 1] < s) lo = m + 1; else hi = m; }
  const seg = c[lo + 1] - c[lo] || 1e-6;
  const t = (s - c[lo]) / seg;
  const a = pts[lo], b = pts[lo + 1];
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  return { x: a[0] + dx * t, z: a[1] + dz * t, tx: dx / l, tz: dz / l };
}

// ------------------------------------------------------------------ MapEngine
// ================================================================ Phase 4
export const LIGHTING_MOODS = ["day", "golden", "dusk", "atlas", "presentation"];
const MOOD_ALIASES = { day: "day", tag: "day", golden: "golden", gold: "golden", dusk: "dusk", daemmerung: "dusk", atlas: "atlas", presentation: "presentation", praesentation: "presentation" };
// Faktoren relativ zur Epochen-Beleuchtung; "day" = Identitaet (Phase-3-Bild unveraendert)
const MOOD_CFG = {
  golden: { elMul: 0.42, elAdd: -4, azAdd: -14, sunMul: [1.16, 0.84, 0.52], skyMul: [1.04, 0.88, 0.70], groundMul: [1.10, 0.92, 0.72], fogMul: [1.08, 0.86, 0.66], fogDen: 1.25, tintMul: [1.06, 0.97, 0.84], deepMul: [1.05, 0.95, 0.80], shallowMul: [1.08, 0.92, 0.74], sat: 1.08, glow: 0.10 },
  dusk:   { elMul: 0.20, elAdd: -2, azAdd: -26, sunMul: [1.05, 0.52, 0.34], skyMul: [0.52, 0.46, 0.70], groundMul: [0.55, 0.46, 0.52], fogMul: [0.62, 0.42, 0.50], fogDen: 1.6, tintMul: [0.92, 0.80, 0.86], deepMul: [0.55, 0.52, 0.78], shallowMul: [0.62, 0.56, 0.80], sat: 0.92, glow: 1.0 },
  // Phase 5: kontrastreiche, reflexionsarme Analyse-/Praesentations-Ausleuchtung (neutral-kuehl)
  presentation: { elSet: 66, sunSet: [1.0, 1.0, 1.0], skySet: [0.92, 0.93, 0.95], groundSet: [0.60, 0.61, 0.63], fogSet: [0.80, 0.83, 0.87], fogDen: 0.22, tintSet: [1.0, 1.0, 1.0], sat: 1.22, glow: 0.0 },
  atlas:  { elSet: 72, sunSet: [1.0, 1.0, 1.0], skySet: [0.86, 0.88, 0.90], groundSet: [0.62, 0.62, 0.60], fogSet: [0.90, 0.91, 0.92], fogDen: 0.35, tintSet: [1.0, 1.0, 1.0], sat: 0.55, glow: 0.0 },
};
const mul3 = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const FLOW_MAX = 400;

// Phase 5: Migrationsstrom-Farben je Ursache (boom, war, famine, unrest)
export const MIGRATION_CAUSES = ["boom", "war", "famine", "unrest"];
export const MIGRATION_COLORS = {
  boom:   [0.16, 0.86, 0.46], // Smaragd
  war:    [0.66, 0.32, 0.98], // Violett
  famine: [0.95, 0.16, 0.42], // Karmin
  unrest: [1.00, 0.66, 0.12], // Bernstein
};
const MIGRATION_ALIASES = { boom: "boom", growth: "boom", prosperity: "boom", war: "war", krieg: "war", famine: "famine", hunger: "famine", hungersnot: "famine", unrest: "unrest", unruhe: "unrest" };
function migrationCause(c) {
  if (typeof c === "number") return MIGRATION_CAUSES[((c | 0) % 4 + 4) % 4];
  return MIGRATION_ALIASES[String(c ?? "boom").toLowerCase()] || "unrest";
}

export class MapEngine {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.options = options;
    this.gl = canvas.getContext("webgl2", {
      antialias: true,
      alpha: false,
      depth: true,
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? true,
      powerPreference: "high-performance",
    });
    if (!this.gl) throw new Error("WebGL2 nicht verfügbar");
    this.gl.getExtension("EXT_color_buffer_float");

    this.camera = new OrbitalCamera(options.camera);
    this.overlay = options.overlay ?? "politics";
    this.epoch = options.epoch ?? "antiquity";
    this.time = 0;
    this.animTime = 0;
    this.speed = 1;
    this.paused = false;
    this.hoverProv = -1;
    this.selProv = -1;
    // Phase 2
    this.quality = QUALITY_PRESETS[options.quality] ? options.quality : "high";
    this.seasonMode = "auto";
    this.seasonAuto = 0;
    this.seasonValue = 0;
    this.seasonTarget = 0;
    this.tick = null;
    this.sunOverride = null;
    this.nationHighlight = !!options.nationHighlight;
    this.crisisEnabled = options.crises !== false;
    this.tradePulses = options.tradePulses ?? "subtle"; // 'off' | 'subtle' | 'full'
    this.crisisOverride = null;
    // Phase 3
    this.snowlineOverride = null;           // height01 oder null = saisonale Automatik
    this.cloudsEnabled = options.clouds !== false;
    // Phase 4
    this.tradeFlows = [];
    this.tradeFlowArcs = [];
    this.tradeFlowHighlight = null;
    this.showTradeFlows = true;
    this._tradeFlowsAutoShow = true;
    this.flowRibbon = null;
    this.lightingMood = MOOD_ALIASES[String(options.lightingMood ?? "day").toLowerCase()] || "day";
    this._fly = null;
    // Phase 5
    this.blockades = [];
    this.blockadeZones = [];
    this.showBlockades = options.showBlockades !== false;
    this.frontlines = [];
    this.frontlineSegments = [];
    this.showFrontlines = options.showFrontlines !== false;
    this.migrationFlows = [];
    this.migrationRibbons = [];
    this.showMigrationFlows = !!options.showMigrationFlows; // Standard: aus
    this.strat = {};
    this._p5 = null;
    // Phase 6
    this.showConvoys = options.showConvoys !== false;
    this._p6 = null;
    // Phase 7
    this.weatherEffects = [];
    this._weatherDirty = true;
    this.monumentsP7 = [];
    this.monumentP7Counts = null;
    this._p7 = null;
    this.p7Meshes = {};
    this._p7Built = null;
    this.autoOrbitEnabled = !!options.autoOrbit;
    this.autoOrbitSpeed = isFinite(+options.autoOrbitSpeed) && options.autoOrbitSpeed !== undefined ? +options.autoOrbitSpeed : 0.18;
    this.autoOrbitPaused = false;
    if (options.epoch !== undefined) { const ei = epochIndexOf(options.epoch); if (ei >= 0) this.epoch = EPOCH_IDS[ei]; }
    this._ovCache = null;
    this.sieges = [];
    this.navalBattles = [];
    this.battlesVisible = true;
    this.monumentsEnabled = options.monuments !== false;
    this.brush = { active: false, tool: "raise", radius: 6, applyEdits: false, strength: 0.35, biome: null, realm: null };
    this.brushHit = null;
    this._brushStroke = null;
    this._brushStrokeId = 0;
    this.brushStrokeCount = 0;
    this.lastBrushStroke = null;
    this._fxData = new Float32Array(8 * 600);
    this._fxN = 0;
    this.hoverInfo = null;
    this.world = null;
    this.frame = null;
    this.keys = {};
    this.stats = {
      rendererMode: "webgl2",
      fps: 0,
      frameMs: 0,
      cpuMs: 0,
      drawCalls: 0,
      triangles: 0,
      instances: 0,
      frames: 0,
    };
    this._frameTimes = [];
    this.onHover = options.onHover || null;
    this.onSelect = options.onSelect || null;
    this.onStats = options.onStats || null;
    this.onFrame = options.onFrame || null;
    this.onOverlayChange = options.onOverlayChange || null;
    this.onBrushStroke = options.onBrushStroke || null;
    this._brushListeners = [];
    this.resources = [];
    this.contextLost = false;
    this._hoverPending = null;
    this._drag = null;

    this._initGL();
    this._bindInput();
    this.resize();
    this._startLoop();
  }

  _initGL() {
    const gl = this.gl;
    this._p19 = null; // Phase 19: nach Kontextverlust neu anlegen
    this.prog = {
      terrain: program(gl, TERRAIN_VS, TERRAIN_FS, "terrain"),
      ocean: program(gl, OCEAN_VS, OCEAN_FS, "ocean"),
      ribbon: program(gl, RIBBON_VS, RIBBON_FS, "ribbon"),
      inst: program(gl, INST_VS, INST_FS, "inst"),
      cloud: program(gl, CLOUD_VS, CLOUD_FS, "cloud"),
      cloudLayer: program(gl, CLOUD_VS, CLOUD_LAYER_FS, "cloudLayer"),
      fx: program(gl, FX_VS, FX_FS, "fx"),
      flow: program(gl, FLOW_VS, FLOW_FS, "flow"),
      strat: program(gl, STRAT_VS, STRAT_FS, "strat"),
      p9: program(gl, P9_VS, P9_FS, "p9"),
      p11: program(gl, P11_VS, P11_FS, "p11"),
      p12city: program(gl, P12_CITY_VS, P12_CITY_FS, "p12city"),
      p12arc: program(gl, P12_ARC_VS, P12_ARC_FS, "p12arc"),
      p13obj: program(gl, P13_OBJ_VS, P13_OBJ_FS, "p13obj"),
      p13line: program(gl, P13_LINE_VS, P13_LINE_FS, "p13line"),
      p14obj: program(gl, P14_OBJ_VS, P14_OBJ_FS, "p14obj"),
      p14arc: program(gl, P14_ARC_VS, P14_ARC_FS, "p14arc"),
      p15obj: program(gl, P15_OBJ_VS, P15_OBJ_FS, "p15obj"),
      p15arc: program(gl, P15_ARC_VS, P15_ARC_FS, "p15arc"),
      p16obj: program(gl, P16_OBJ_VS, P16_OBJ_FS, "p16obj"),
      p16arc: program(gl, P16_ARC_VS, P16_ARC_FS, "p16arc"),
      p17obj: program(gl, P17_OBJ_VS, P17_OBJ_FS, "p17obj"),
      p17arc: program(gl, P17_ARC_VS, P17_ARC_FS, "p17arc"),
      p18obj: program(gl, P18_OBJ_VS, P18_OBJ_FS, "p18obj"),
      p18arc: program(gl, P18_ARC_VS, P18_ARC_FS, "p18arc"),
    };
    this.flowRibbon = null;
    this._initFxBuffers();

    // Terrain 256x256 Gitter
    const verts = new Float32Array(N * N * 2);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = (y * N + x) * 2;
      verts[k] = x; verts[k + 1] = y;
    }
    const idx = new Uint32Array((N - 1) * (N - 1) * 6);
    let p = 0;
    for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) {
      const a = y * N + x, b = a + 1, c = a + N, d = c + 1;
      idx[p++] = a; idx[p++] = c; idx[p++] = b;
      idx[p++] = b; idx[p++] = c; idx[p++] = d;
    }
    this.terrainVAO = gl.createVertexArray();
    gl.bindVertexArray(this.terrainVAO);
    this._buffer(gl.ARRAY_BUFFER, verts);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this._buffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    this.terrainIndexCount = idx.length;

    const makePlane = (size) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      this._buffer(gl.ARRAY_BUFFER, new Float32Array([-size, -size, size, -size, -size, size, size, size]));
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      return vao;
    };
    this.oceanVAO = makePlane(980);
    this.cloudVAO = makePlane(980);
    gl.bindVertexArray(null);

    this.meshes = {};
    const defs = {
      house: meshHouse(), townhouse: meshTownhouse(), tower: meshTower(), keep: meshKeep(),
      modern: meshModern(), industrial: meshIndustrial(), temple: meshTemple(),
      pier: meshPier(), warehouse: meshWarehouse(), ship: meshShip(),
      amphitheater: meshAmphitheater(), column: meshColumn(), cathedral: meshCathedral(), wall: meshWall(),
      factory: meshFactory(), skyscraper: meshSkyscraper(),
      cart: meshCart(), soldier: meshSoldier(), banner: meshBanner(),
    };
    for (const [k, d] of Object.entries(defs)) this.meshes[k] = this._createInstancedMesh(d);
    this.ribbons = { roads: null, tradeSea: null, tradeLand: null, wakes: null };
    this.strat = {};
    this._p6 = null; this.p6Meshes = {}; this.p6Wakes = null; // Phase 6: nach Context-Restore neu anlegen
    this._p7 = null; this.p7Meshes = {}; this._p7Built = null; // Phase 7
    this._p8 = null; this.p8Meshes = {}; this.p8Ribbons = {}; this._p8InfraBuilt = null; this._p8CityBuilt = null; // Phase 8
    gl.polygonOffset(-1, -1);
  }

  _buffer(target, data, usage = this.gl.STATIC_DRAW) {
    const gl = this.gl;
    const b = gl.createBuffer();
    this.resources.push({ type: "buffer", obj: b });
    gl.bindBuffer(target, b);
    gl.bufferData(target, data, usage);
    return b;
  }

  _createInstancedMesh(d) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    this._buffer(gl.ARRAY_BUFFER, d.vertices);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
    this._buffer(gl.ELEMENT_ARRAY_BUFFER, d.indices);
    const inst = gl.createBuffer();
    this.resources.push({ type: "buffer", obj: inst });
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    gl.bufferData(gl.ARRAY_BUFFER, 48, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 3; k++) {
      gl.enableVertexAttribArray(3 + k);
      gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, 48, k * 16);
      gl.vertexAttribDivisor(3 + k, 1);
    }
    gl.bindVertexArray(null);
    return { vao, inst, count: d.indices.length, triangles: d.indices.length / 3, instances: 0, cap: 1 };
  }

  _uploadInstances(mesh, data) {
    const gl = this.gl;
    mesh.instances = data.length / 12;
    if (!mesh.instances) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.inst);
    if (mesh.instances > mesh.cap) {
      mesh.cap = Math.max(mesh.instances, mesh.cap * 2);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.cap * 48, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
  }

  // ------------------------------------------------ Welt laden & inkrementell aktualisieren
  loadWorld(world, geometryChanged = true) {
    if (this._p19) this._p19.dirty = true;
    if (this._p17Ready) { this._p17Built = null; this._p17TexDirty = true; }
    if (this._p18Ready) { this._p18Built = null; this._p18TexDirty = true; }
    this.world = world;
    this.roadLines = (world.roads || []).map((r) => prepPolyline(r.points));
    this.seaLines = (world.seaRoutes || []).map((r) => prepPolyline(r.points));
    this.landTradeLines = (world.landRoutes || world.roads || []).map((r) => prepPolyline(r.points));
    this._ovCache = null;
    this._p5WorldDirty = true;
    this._harborBuilt = null;
    if (geometryChanged || !this.tex || !this.tex.height) {
      this._epochBuilt = null;
      this._uploadWorld();
      if (this.selProv >= world.provinces.length) this.selProv = -1;
      if (this.hoverProv >= world.provinces.length) this.hoverProv = -1;
      if (this.tradeFlows.length) this._buildTradeFlowArcs();
    } else {
      this._updateProvData();
      this._buildTradeRibbons();
      if (this.tradeFlows.length) this._buildTradeFlowArcs();
      if (this._cityCountBuilt !== world.cities.length) {
        this._epochBuilt = null;
      }
    }
    return this;
  }

  _uploadWorld() {
    const gl = this.gl, w = this.world;
    if (!w) return;
    if (!this.tex) this.tex = {};
    const mk = (key) => {
      if (this.tex[key]) gl.deleteTexture(this.tex[key]);
      const t = gl.createTexture();
      this.tex[key] = t;
      return t;
    };

    // Heightmap R32F
    let t = mk("height");
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, N, N, 0, gl.RED, gl.FLOAT, w.heightmap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const toU8 = (arr) => {
      const o = new Uint8Array(arr.length);
      for (let i = 0; i < arr.length; i++) o[i] = Math.round(clamp(arr[i], 0, 1) * 255);
      return o;
    };
    for (const [key, src] of [["moist", w.moisture], ["river", w.riverMask]]) {
      t = mk(key);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, N, N, 0, gl.RED, gl.UNSIGNED_BYTE, toU8(src));
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    // Provinz-IDs R16UI
    t = mk("prov");
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16UI, N, N, 0, gl.RED_INTEGER, gl.UNSIGNED_SHORT, w.provinceIds);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

    // Provinzdaten 512x4 RGBA32F
    t = mk("provData");
    gl.bindTexture(gl.TEXTURE_2D, t);
    this.provData = new Float32Array(PROV_TEX_W * 6 * 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, PROV_TEX_W, 6, 0, gl.RGBA, gl.FLOAT, this.provData);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

    this._updateProvData();
    this._buildRoads();
    this._buildTradeRibbons();
    this._buildStaticInstances();
    this._epochBuilt = null;
  }

  _updateProvData() {
    if (this._p10Ready) this._p10EcoDirty = true; // Phase 10
    const w = this.world, d = this.provData;
    if (!w || !d) return;
    const P = Math.min(w.provinces.length, PROV_TEX_W);
    const normField = (fn) => {
      let mn = Infinity, mx = -Infinity;
      const vals = new Float32Array(P);
      for (let i = 0; i < P; i++) {
        const v = fn(w.provinces[i]);
        vals[i] = v;
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      }
      const span = mx - mn;
      for (let i = 0; i < P; i++) vals[i] = span > 1e-6 ? (vals[i] - mn) / span : 0.5;
      return vals;
    };

    const gdpN = normField((p) => p.gdp);
    const popN = normField((p) => p.population);
    const tradeN = normField((p) => p.trade);
    const priceN = normField((p) => p.price);
    const milN = normField((p) => p.military ?? p.garrison ?? 0);

    for (let p = 0; p < P; p++) {
      const pr = w.provinces[p];
      const realm = w.realms[pr.realm];
      const c = realm ? rgbArrToFloat(realm.color) : [0.5, 0.5, 0.5];
      // Row 0: realmR, realmG, realmB, realmId
      const r0 = p * 4;
      d[r0] = c[0]; d[r0 + 1] = c[1]; d[r0 + 2] = c[2]; d[r0 + 3] = pr.realm;
      // Row 1: gdpNorm, popNorm, unrestNorm, tradeNorm
      const r1 = (PROV_TEX_W + p) * 4;
      d[r1] = Math.pow(gdpN[p], 0.65);
      d[r1 + 1] = Math.pow(popN[p], 0.65);
      d[r1 + 2] = clamp(pr.unrest, 0, 1);
      d[r1 + 3] = tradeN[p];
      // Row 2: priceNorm, fertilityNorm, militaryNorm, supplyNorm
      const r2 = (PROV_TEX_W * 2 + p) * 4;
      d[r2] = priceN[p];
      d[r2 + 1] = clamp(pr.fertility, 0, 1);
      d[r2 + 2] = Math.pow(milN[p], 0.55);
      d[r2 + 3] = clamp(pr.supply, 0, 1);
      // Row 3: cultureId, ideologyId, crisisFlags, prosperityNorm
      const r3 = (PROV_TEX_W * 3 + p) * 4;
      d[r3] = typeof pr.culture === "number" ? pr.culture : (pr.realm ?? 0);
      d[r3 + 1] = typeof pr.ideology === "number" ? pr.ideology : (pr.realm ?? 0) % 5;
      d[r3 + 2] = this.crisisOverride && this.crisisOverride[p] !== undefined ? this.crisisOverride[p] : provinceCrisis(pr);
      d[r3 + 3] = clamp(pr.prosperity ?? 0.5, 0, 1);
    }

    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex.provData);
    // Phase 8: Zeile 4 = Infrastruktur, Arbeitslosigkeit, Lieferengpass, Reserve
    const p8i = this._p8OverlayValues("infrastructure"), p8u = this._p8OverlayValues("unemployment"), p8s = this._p8OverlayValues("supply_bottleneck");
    for (let p = 0; p < P; p++) {
      const r4 = (PROV_TEX_W * 4 + p) * 4;
      d[r4] = p8i[p]; d[r4 + 1] = p8u[p]; d[r4 + 2] = p8s[p];
    }
    // Phase 9: Zeile 4.a = Institutionen, Zeile 5 = Korruption, Nachschublinien, Reserve, Reserve
    const p9i = this._p9OverlayValues("institutions"), p9c = this._p9OverlayValues("corruption"), p9s = this._p9OverlayValues("supply_lines");
    for (let p = 0; p < P; p++) {
      d[(PROV_TEX_W * 4 + p) * 4 + 3] = p9i[p];
      const r5 = (PROV_TEX_W * 5 + p) * 4;
      d[r5] = p9c[p]; d[r5 + 1] = p9s[p]; d[r5 + 2] = 0; d[r5 + 3] = 0;
    }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PROV_TEX_W, 6, gl.RGBA, gl.FLOAT, d);
  }

  heightAt(x, z) {
    if (!this.world) return 0;
    const h = this.world.heightmap;
    const fx = clamp(x + 127.5, 0, N - 1.001), fz = clamp(z + 127.5, 0, N - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const a = h[j * N + i], b = h[j * N + i + 1], c = h[(j + 1) * N + i], d = h[(j + 1) * N + i + 1];
    return ((a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz) * VSCALE;
  }

  provinceAt(x, z) {
    if (!this.world) return -1;
    const i = Math.round(x + 127.5), j = Math.round(z + 127.5);
    if (i < 0 || j < 0 || i >= N || j >= N) return -1;
    const p = this.world.provinceIds[j * N + i];
    return p === 0xffff || p >= this.world.provinces.length ? -1 : p;
  }

  // ------------------------------------------------ Bänder
  _createRibbon(verts, prev) {
    const gl = this.gl;
    if (prev && prev.buf) {
      gl.bindBuffer(gl.ARRAY_BUFFER, prev.buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      prev.count = verts.length / 6;
      return prev;
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = this._buffer(gl.ARRAY_BUFFER, verts);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null);
    return { vao, buf, count: verts.length / 6 };
  }

  _ribbonVertices(lines) {
    const out = [];
    for (const L of lines) {
      const pl = L.pl;
      if (!pl || pl.length < 0.1) continue;
      const step = L.step ?? 1.2;
      const n = Math.max(2, Math.min(80, Math.ceil(pl.length / step) + 1));
      const rows = [];
      for (let k = 0; k < n; k++) {
        const s = (k / (n - 1)) * pl.length;
        const p = samplePolyline(pl, s);
        const nx = -p.tz, nz = p.tx;
        const hw = (typeof L.width === "function" ? L.width(s / pl.length, s) : L.width) * 0.5;
        const lx = p.x + nx * hw, lz = p.z + nz * hw, rx = p.x - nx * hw, rz = p.z - nz * hw;
        rows.push([lx, L.yFn(lx, lz, s / pl.length), lz, -1, s, L.param ?? 0, rx, L.yFn(rx, rz, s / pl.length), rz, 1, s, L.param ?? 0]);
      }
      for (let k = 0; k < rows.length - 1; k++) {
        const a = rows[k], b = rows[k + 1];
        out.push(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], b[0], b[1], b[2], b[3], b[4], b[5]);
        out.push(a[6], a[7], a[8], a[9], a[10], a[11], b[6], b[7], b[8], b[9], b[10], b[11], b[0], b[1], b[2], b[3], b[4], b[5]);
      }
    }
    return new Float32Array(out);
  }

  _buildRoads() {
    const yFn = (x, z) => Math.max(this.heightAt(x, z), SEA_Y) + 0.08;
    const verts = this._ribbonVertices(this.roadLines.map((pl) => ({ pl, width: 0.58, yFn })));
    this.ribbons.roads = this._createRibbon(verts, this.ribbons.roads);
  }

  _buildTradeRibbons() {
    const w = this.world;
    // Polish (c): kräftigere, gut sichtbare Handelsrouten-Bänder mit sanften See-Bögen
    const sea = this.seaLines.map((pl, k) => {
      const vol = w.seaRoutes[k]?.volume ?? 1;
      const width = clamp(0.85 + Math.log1p(vol) * 0.35, 0.85, 2.1) * 0.6; // Phase 20: ~40 % schlanker
      return {
        pl,
        param: k * 0.37,
        width,
        yFn: (x, z, t) => 0.38 + Math.sin(t * Math.PI) * Math.min(7.5, pl.length * 0.055),
      };
    });
    this.ribbons.tradeSea = this._createRibbon(this._ribbonVertices(sea), this.ribbons.tradeSea);

    const land = this.landTradeLines.map((pl, k) => {
      const vol = (w.landRoutes?.[k]?.volume) ?? 1;
      const width = clamp(0.75 + Math.log1p(vol) * 0.28, 0.75, 1.75) * 0.6; // Phase 20: ~40 % schlanker
      return {
        pl,
        param: k * 0.53,
        width,
        // Polish (Chunk 64): höherer Relief-Offset + Nachbarschafts-Maximum, damit die
        // Binnen-Handelsbänder (cyan) nicht mehr vom Terrain geclippt werden.
        yFn: (x, z) => Math.max(
          this.heightAt(x, z),
          this.heightAt(x + 0.7, z), this.heightAt(x - 0.7, z),
          this.heightAt(x, z + 0.7), this.heightAt(x, z - 0.7),
          SEA_Y,
        ) + LAND_TRADE_LIFT,
      };
    });
    this.ribbons.tradeLand = this._createRibbon(this._ribbonVertices(land), this.ribbons.tradeLand);
  }

  // ------------------------------------------------ Gebäude / Instanzen
  _rngFactory(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  _buildStaticInstances() {
    const w = this.world;
    const piers = [], whs = [];
    for (const p of w.ports || []) {
      const rot = Math.atan2(p.dx, p.dz);
      const y = 0.22;
      piers.push([p.x, y, p.z, rot, 1.4, 1, p.length, 0, 0.5, 0.5, 0.5, 0]);
      const c = w.cities[p.city];
      if (c) {
        if (c.capital) {
          const ox = -p.dz * 2.6, oz = p.dx * 2.6;
          piers.push([p.x + ox, y, p.z + oz, rot, 1.1, 1, p.length * 0.75, 0, 0.5, 0.5, 0.5, 0]);
        }
        const bx = c.x - p.dz * 2.0, bz = c.z + p.dx * 2.0;
        const by = this.heightAt(bx, bz);
        if (by > 0) whs.push([bx, by - 0.05, bz, rot, 1.35, 1.35, 1.35, 0, 0.6, 0.5, 0.4, 0]);
      }
    }
    this._uploadInstances(this.meshes.pier, new Float32Array(piers.flat()));
    this._uploadInstances(this.meshes.warehouse, new Float32Array(whs.flat()));
  }

  _buildCityInstances() {
    const w = this.world;
    if (!w) return;
    // Phase 19: alle Siedlungen werden ausschliesslich durch _drawSettlementsP19 gezeichnet.
    for (const k of ["house", "townhouse", "tower", "keep", "modern", "industrial", "temple",
      "amphitheater", "column", "cathedral", "wall", "factory", "skyscraper"]) {
      if (this.meshes[k]) this._uploadInstances(this.meshes[k], new Float32Array(0));
    }
    if (this._p19) this._p19.dirty = true;
    this._buildHarborEpoch(); // Phase 6
    this._epochBuilt = this.epoch;
    this._cityCountBuilt = (w.cities || []).length;
  }

  // Phase 3: epochenspezifische Monumente, skaliert mit Bevoelkerung/Stufe und Hauptstadt-Status
  _placeMonuments(c, epoch, lists, placed, radius, baseRot, rng, cs, realmCol) {
    const monQ = QUALITY_PHASE3[this.quality].monuments;
    const pop = Math.max(200, c.population || 600);
    const big = c.capital ? 1.25 : 1.0;
    const grow = clamp(0.8 + Math.sqrt(pop) / 420 + (c.level || 1) * 0.06, 0.85, 1.6) * big;
    const spot = (dist, ang, minY = 0.12) => {
      for (let k = 0; k < 10; k++) {
        const a = ang + k * 0.63;
        const x = c.x + Math.cos(a) * dist, z = c.z + Math.sin(a) * dist;
        if (this.heightAt(x, z) > minY) return [x, z, a];
      }
      return null;
    };
    const put = (kind, x, z, rot, sx, sy, sz, col = realmCol) => {
      const y = this.heightAt(x, z);
      if (y < 0.08) return false;
      lists[kind].push([x, y - 0.05, z, rot, sx, sy, sz, 0, col[0], col[1], col[2], 0]);
      this.monumentCounts[epoch] = (this.monumentCounts[epoch] || 0) + 1;
      return true;
    };
    const count = (n) => Math.max(1, Math.round(n * monQ));
    if (epoch === "antiquity") {
      const s = spot(radius * 0.95 + 1.2, baseRot + 2.2);
      if (s && (c.capital || pop > 6000)) put("amphitheater", s[0], s[1], s[2], 1.5 * grow, 1.3 * grow, 1.5 * grow);
      const ncol = count(c.capital ? 6 : 3);
      for (let k = 0; k < ncol; k++) {
        const a = baseRot + 0.4 + (k - (ncol - 1) / 2) * 0.32;
        const x = c.x + Math.cos(a) * 2.3, z = c.z + Math.sin(a) * 2.3;
        put("column", x, z, 0, 1.1 * grow, 1.15 * grow, 1.1 * grow);
      }
    } else if (epoch === "medieval") {
      const s = spot(radius * 0.8 + 1.0, baseRot - 1.9);
      if (s) put("cathedral", s[0], s[1], s[2] + Math.PI / 2, 1.25 * grow, 1.3 * grow, 1.25 * grow);
      // Stadtmauer als Ring aus Mauerstuecken mit Tuermen
      const R = radius + 1.3;
      const nseg = count(c.capital ? 16 : 11);
      const segLen = (2 * Math.PI * R) / nseg;
      for (let k = 0; k < nseg; k++) {
        const a = baseRot + (k + 0.5) / nseg * Math.PI * 2;
        const x = c.x + Math.cos(a) * R, z = c.z + Math.sin(a) * R;
        if (this.heightAt(x, z) < 0.15) continue;
        put("wall", x, z, -a - Math.PI / 2, segLen * 1.04, 1.0 * big, 1.0 * big);
        if (k % 3 === 0) put("tower", x, z, a, 0.55 * big, 0.62 * big, 0.55 * big);
      }
    } else if (epoch === "industrial") {
      const nf = count(c.capital ? 3 : (pop > 5000 ? 2 : 1));
      for (let k = 0; k < nf; k++) {
        const s = spot(radius * 0.9 + 1.4, baseRot + 1.2 + k * 2.1);
        if (s) put("factory", s[0], s[1], s[2] + Math.PI / 2, 1.25 * grow, 1.2 * grow, 1.25 * grow, [0.5, 0.5, 0.5]);
      }
      const s2 = spot(radius * 0.7 + 1.0, baseRot + 3.6);
      if (s2) put("factory", s2[0], s2[1], s2[2] + Math.PI / 2, 0.95 * grow, 0.8 * grow, 1.1 * grow, [0.5, 0.45, 0.4]); // Lagerhalle mit Sheddach
    } else if (epoch === "modern") {
      const nt = count(c.capital ? 5 : (pop > 5000 ? 3 : 2));
      for (let k = 0; k < nt; k++) {
        const a = baseRot + k * 2.4;
        const d = 1.6 + (k % 2) * 0.9;
        const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
        const hh = (0.8 + rng() * 0.5) * grow * (k === 0 && c.capital ? 1.35 : 1.0);
        put("skyscraper", x, z, baseRot, 1.0 * grow, hh, 1.0 * grow, [rng(), rng(), 0.5]);
      }
    }
  }

  _updateActors() {
    const w = this.world;
    if (!w) return;
    const t = this.time;
    const realmCol = (r) => {
      const rm = w.realms[r];
      return rm ? rgbArrToFloat(rm.color) : [0.8, 0.8, 0.8];
    };
    const pingpong = (u) => { const f = u - Math.floor(u / 2) * 2; return f <= 1 ? [f, 1] : [2 - f, -1]; };

    // Schiffe (Flotten + aktive Seehandels-Schiffe)
    const ships = [], wakes = [];
    for (let k = 0; k < (w.ships || []).length; k++) {
      const s = w.ships[k];
      let px, pz, tx, tz;
      if (s.route >= 0 && this.seaLines[s.route]) {
        const pl = this.seaLines[s.route];
        const r = pingpong(s.offset * 2 + s.speed * t * 2);
        const p = samplePolyline(pl, r[0] * pl.length);
        px = p.x; pz = p.z; tx = p.tx * r[1]; tz = p.tz * r[1];
      } else {
        // Flotte patrouilliert vor der Küste
        const ang = t * 0.45 + s.offset * 6.28;
        const rad = 2.2;
        px = s.x + Math.cos(ang) * rad;
        pz = s.z + Math.sin(ang) * rad;
        tx = -Math.sin(ang);
        tz = Math.cos(ang);
      }
      const heading = Math.atan2(tx, tz);
      const bob = Math.sin(this.animTime * 1.8 + k) * 0.05;
      const sc = s.kind === "warship" ? 1.35 : 1.05;
      const col = realmCol(s.realm);
      ships.push([px, 0.03 + bob, pz, heading, sc, sc, sc, 0, col[0], col[1], col[2], 0]);
      wakes.push({ x: px, z: pz, tx, tz, sc });
    }
    this._uploadInstances(this.meshes.ship, new Float32Array(ships.flat()));

    // Kielwasser
    const wv = [];
    for (const wk of wakes) {
      const len = 4.8 * wk.sc * QUALITY_PRESETS[this.quality].wakeScale * (1.0 + 0.08 * Math.sin(this.animTime * 2.3 + wk.x));
      wk.phase = wk.x * 0.37 + wk.z * 0.11;
      const rows = [];
      for (let q = 0; q <= 6; q++) {
        const f = q / 6;
        const bx = wk.x - wk.tx * (0.7 + f * len), bz = wk.z - wk.tz * (0.7 + f * len);
        const nx = -wk.tz, nz = wk.tx;
        const hw = 0.22 + f * 1.15;
        rows.push([bx + nx * hw, 0.06, bz + nz * hw, -1, f, wk.phase, bx - nx * hw, 0.06, bz - nz * hw, 1, f, wk.phase]);
      }
      for (let q = 0; q < 6; q++) {
        const a = rows[q], b = rows[q + 1];
        wv.push(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], b[0], b[1], b[2], b[3], b[4], b[5]);
        wv.push(a[6], a[7], a[8], a[9], a[10], a[11], b[6], b[7], b[8], b[9], b[10], b[11], b[0], b[1], b[2], b[3], b[4], b[5]);
      }
    }
    const gl = this.gl;
    if (!this.ribbons.wakes || !this.ribbons.wakes.vao) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = gl.createBuffer();
      this.resources.push({ type: "buffer", obj: buf });
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      gl.bindVertexArray(null);
      this.ribbons.wakes = { vao, buf, count: 0, cap: 0 };
    }
    const arr = new Float32Array(wv);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbons.wakes.buf);
    if (arr.length > this.ribbons.wakes.cap) {
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      this.ribbons.wakes.cap = arr.length;
    } else if (arr.length > 0) {
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr);
    }
    this.ribbons.wakes.count = arr.length / 6;

    // Karawanen auf Landhandelsrouten
    const carts = [];
    for (let k = 0; k < (w.caravans || []).length; k++) {
      const cv = w.caravans[k];
      const pl = this.landTradeLines[cv.road] || this.roadLines[cv.road];
      if (!pl) continue;
      const r = pingpong(cv.offset * 2 + cv.speed * t * 2);
      const p = samplePolyline(pl, r[0] * pl.length);
      const heading = Math.atan2(p.tx * r[1], p.tz * r[1]);
      const y = Math.max(this.heightAt(p.x, p.z), 0) + 0.06;
      const bob = Math.abs(Math.sin(this.animTime * 6 + k)) * 0.03;
      carts.push([p.x, y + bob, p.z, heading, 0.95, 0.95, 0.95, 0, 0.5, 0.5, 0.5, 0]);
    }
    this._uploadInstances(this.meshes.cart, new Float32Array(carts.flat()));

    // Armeen (reale WASM-Armeen mit Soldaten-Formation + Banner)
    const soldiers = [], banners = [];
    const bases = [];
    const armyDetail = QUALITY_PRESETS[this.quality].armyDetail;
    for (let k = 0; k < (w.armies || []).length; k++) {
      const ar = w.armies[k];
      const col = realmCol(ar.realm);
      let px = ar.x, pz = ar.z, tx = 0, tz = 1;
      if (px === undefined && ar.road !== undefined && this.roadLines[ar.road]) {
        // Demo-Welt: Armee marschiert entlang einer Strasse (Phase-1-Format)
        const pl = this.roadLines[ar.road];
        const r = pingpong((ar.offset || 0) * 2 + (ar.speed || 0.005) * t * 2);
        const p = samplePolyline(pl, r[0] * pl.length);
        px = p.x; pz = p.z; tx = p.tx * r[1]; tz = p.tz * r[1];
      }
      if (px === undefined) continue;
      if (ar.targetX !== undefined && (Math.hypot(ar.targetX - ar.x, ar.targetZ - ar.z) > 1.0)) {
        const dx = ar.targetX - ar.x, dz = ar.targetZ - ar.z;
        const l = Math.hypot(dx, dz) || 1;
        tx = dx / l; tz = dz / l;
        const step = (Math.sin(this.animTime * 0.8 + k) * 0.5 + 0.5) * Math.min(2.0, l * 0.25);
        px += tx * step; pz += tz * step;
      }
      const nx = -tz, nz = tx;
      const heading = Math.atan2(tx, tz);
      const count = Math.max(2, Math.round(clamp(3 + (ar.strength || (ar.size ? ar.size * 120 : 200)) / 90, 3, 9) * armyDetail));
      const rows = Math.ceil(count / 3);
      let idx = 0;
      for (let rr = 0; rr < rows; rr++) {
        for (let cc = 0; cc < 3 && idx < count; cc++, idx++) {
          const back = rr * 0.55, side = (cc - 1) * 0.52;
          const x = px - tx * back + nx * side, z = pz - tz * back + nz * side;
          const y = Math.max(this.heightAt(x, z), 0) + 0.05;
          const march = Math.abs(Math.sin(this.animTime * 6 + idx + k)) * 0.035;
          soldiers.push([x, y + march, z, heading, 1.45, 1.45, 1.45, 0, col[0], col[1], col[2], 0]);
        }
      }
      const bx = px - tx * 0.2 + nx * 0.85, bz = pz - tz * 0.2 + nz * 0.85;
      const bob = Math.sin(this.animTime * 2.4 + k * 1.3) * 0.06;
      const bs = this._p20BannerScale(); // Phase 20: ~60 % kleiner, Hoehe zusaetzlich gedaempft
      banners.push([bx, Math.max(this.heightAt(bx, bz), 0) + 0.05 + bob, bz, heading + Math.sin(this.animTime * 1.1 + k) * 0.12, bs, bs * 0.92, bs, 0, col[0], col[1], col[2], 0]);
      bases.push({ x: px - tx * 0.4, z: pz - tz * 0.4, col, k });
    }
    this._buildArmyBases(bases);
    this._uploadInstances(this.meshes.soldier, new Float32Array(soldiers.flat()));
    this._uploadInstances(this.meshes.banner, new Float32Array(banners.flat()));
    this.actorPositions = { ships: wakes.length, carts: carts.length, soldiers: soldiers.length, armies: banners.length };
  }

  // Phase 2: flache Formationsscheiben unter den Armee-Bannern (Ribbon-Modus 4, pro Scheibe eigene Farbe via Textur nicht möglich -> Farbe im Vertex z)
  _buildArmyBases(bases) {
    const gl = this.gl;
    const v = [];
    const seg = 20;
    for (const b of bases) {
      const R = 1.15; // Phase 20: kleinere Formationsscheibe
      const y0 = Math.max(this.heightAt(b.x, b.z), 0);
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
        const p0 = [b.x + Math.cos(a0) * R, b.z + Math.sin(a0) * R], p1 = [b.x + Math.cos(a1) * R, b.z + Math.sin(a1) * R];
        const yA = Math.max(this.heightAt(p0[0], p0[1]), 0) + 0.12, yB = Math.max(this.heightAt(p1[0], p1[1]), 0) + 0.12;
        v.push(b.x, y0 + 0.12, b.z, 0, 0, b.k, p0[0], yA, p0[1], 1, 0, b.k, p1[0], yB, p1[1], 1, 0, b.k);
      }
    }
    if (!this.ribbons.armyBase || !this.ribbons.armyBase.vao) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = gl.createBuffer();
      this.resources.push({ type: "buffer", obj: buf });
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      gl.bindVertexArray(null);
      this.ribbons.armyBase = { vao, buf, count: 0, cap: 0 };
    }
    const arr = new Float32Array(v);
    const rb = this.ribbons.armyBase;
    gl.bindBuffer(gl.ARRAY_BUFFER, rb.buf);
    if (arr.length > rb.cap) { gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW); rb.cap = arr.length; }
    else if (arr.length > 0) gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr);
    rb.count = arr.length / 6;
    this.armyBaseColors = bases.map((b) => b.col);
  }

  // ------------------------------------------------ API
  // ------------------------------------------------ Phase 2 API
  /** Simulationsframe: time, tick (Jahreszeit = tick % 4), epoch, provinces{...}, crises, season, weather. */
  updateFrame(frame = {}) {
    this.frame = frame;
    if (frame.time !== undefined) this.time = frame.time;
    if (frame.epoch !== undefined) { const ei6 = epochIndexOf(frame.epoch); if (ei6 >= 0 && EPOCH_IDS[ei6] !== this.epoch) this.setEpoch(ei6); }
    if (frame.showConvoys !== undefined) this.setShowConvoys(frame.showConvoys); // Phase 6
    if (frame.tick !== undefined && isFinite(frame.tick)) {
      this.tick = frame.tick;
      this.seasonAuto = ((Math.floor(frame.tick) % 4) + 4) % 4;
    }
    if (frame.season !== undefined) this.setSeason(frame.season);
    // Phase 7
    if (frame.weatherEffects !== undefined) this.setWeatherEffects(frame.weatherEffects);
    else if (frame.weather_effects !== undefined) this.setWeatherEffects(frame.weather_effects);
    if (frame.monuments !== undefined) this.setMonuments(frame.monuments);
    if (frame.autoOrbit !== undefined) this.setAutoOrbit(frame.autoOrbit, frame.autoOrbitSpeed);
    if (frame.crises !== undefined) this.setProvinceCrises(frame.crises);
    if (frame.provinces && this.world) {
      const fp = frame.provinces;
      const P = this.world.provinces;
      for (let i = 0; i < P.length; i++) {
        if (fp.gdp && fp.gdp[i] !== undefined) P[i].gdp = fp.gdp[i];
        if (fp.population && fp.population[i] !== undefined) P[i].population = fp.population[i];
        if (fp.unrest && fp.unrest[i] !== undefined) P[i].unrest = fp.unrest[i];
      }
      if (fp.crisis && this.crisisOverride === null) this.setProvinceCrises(fp.crisis, true);
      this._updateProvData();
    }
    if (frame.weather) this.weather = frame.weather;
    // Phase 3
    if (frame.snowline !== undefined) this.setSnowline(frame.snowline);
    if (frame.clouds !== undefined) this.setClouds(frame.clouds);
    if (frame.sieges !== undefined || frame.navalBattles !== undefined || frame.battles !== undefined) {
      const b = frame.battles && typeof frame.battles === "object" && !Array.isArray(frame.battles) ? frame.battles : {};
      this.setBattles({ sieges: frame.sieges ?? b.sieges, navalBattles: frame.navalBattles ?? b.navalBattles ?? b.naval });
    }
    // Phase 4
    if (frame.tradeFlows !== undefined) this.setTradeFlows(frame.tradeFlows, frame.tradeFlowOptions ?? (frame.highlightNationId !== undefined ? { highlightNationId: frame.highlightNationId } : undefined));
    if (frame.showTradeFlows !== undefined) this.setShowTradeFlows(frame.showTradeFlows);
    if (frame.lightingMood !== undefined) this.setLightingMood(frame.lightingMood);
    // Phase 5
    if (frame.blockades !== undefined) this.setBlockades(frame.blockades);
    if (frame.showBlockades !== undefined) this.setShowBlockades(frame.showBlockades);
    if (frame.frontlines !== undefined) this.setFrontlines(frame.frontlines);
    if (frame.showFrontlines !== undefined) this.setShowFrontlines(frame.showFrontlines);
    if (frame.migrationFlows !== undefined) this.setMigrationFlows(frame.migrationFlows);
    if (frame.showMigrationFlows !== undefined) this.setShowMigrationFlows(frame.showMigrationFlows);
    // Phase 8
    const f8 = frame;
    const isNumList = (v) => ArrayBuffer.isView(v) || (Array.isArray(v) && (v.length === 0 || typeof v[0] === "number"));
    const edges8 = f8.infrastructureEdges ?? f8.infrastructure_edges ?? (Array.isArray(f8.infrastructure) && !isNumList(f8.infrastructure) ? f8.infrastructure : undefined);
    const hubs8 = f8.infrastructureHubs ?? f8.infrastructure_hubs ?? f8.hubs;
    if (edges8 !== undefined || hubs8 !== undefined) this.setInfrastructure(edges8 !== undefined ? edges8 : this.infraEdges, hubs8 !== undefined ? hubs8 : this.infraHubs);
    if (f8.infrastructureVisible !== undefined) this.setInfrastructureVisible(f8.infrastructureVisible);
    if (f8.cityTiers !== undefined) this.setCityTiers(f8.cityTiers);
    else if (f8.city_tiers !== undefined) this.setCityTiers(f8.city_tiers);
    let ov8 = false;
    const inf8 = isNumList(f8.infrastructure) ? f8.infrastructure : (f8.provinces && isNumList(f8.provinces.infrastructure) ? f8.provinces.infrastructure : undefined);
    if (inf8 !== undefined) { this._p8SetOverlayData("infrastructure", inf8); ov8 = true; }
    const un8 = f8.unemployment ?? (f8.provinces && f8.provinces.unemployment);
    if (isNumList(un8)) { this._p8SetOverlayData("unemployment", un8); ov8 = true; }
    const sb8 = f8.supply_bottleneck ?? f8.supplyBottleneck ?? (f8.provinces && (f8.provinces.supply_bottleneck ?? f8.provinces.supplyBottleneck));
    if (isNumList(sb8)) { this._p8SetOverlayData("supply_bottleneck", sb8); ov8 = true; }
    if (ov8 && this.world) this._updateProvData();
    // Phase 9
    this._p9State();
    const mil9 = f8.military ?? f8.militaryState ?? f8.military_state;
    const gar9 = f8.garrisons ?? (mil9 && !Array.isArray(mil9) && typeof mil9 === "object" ? (mil9.garrisons ?? []) : (Array.isArray(mil9) ? mil9 : undefined));
    const fr9 = f8.fronts ?? (mil9 && !Array.isArray(mil9) && typeof mil9 === "object" ? mil9.fronts : undefined);
    if (gar9 !== undefined || fr9 !== undefined) this.setMilitaryState(gar9 !== undefined ? gar9 : this.garrisons9, fr9 !== undefined ? fr9 : this.fronts9);
    const pk9 = f8.diplomaticPacts ?? f8.diplomatic_pacts ?? f8.pacts;
    if (pk9 !== undefined) this.setDiplomaticPacts(pk9);
    if (f8.layerVisibility !== undefined) this.setLayerVisibility(f8.layerVisibility);
    if (f8.atlasMode !== undefined) this.setAtlasMode(f8.atlasMode);
    else if (f8.atlas_mode !== undefined) this.setAtlasMode(f8.atlas_mode);
    let ov9 = false;
    const in9 = f8.institutions ?? (f8.provinces && f8.provinces.institutions);
    if (isNumList(in9)) { this._p9SetOverlayData("institutions", in9); ov9 = true; }
    const co9 = f8.corruption ?? (f8.provinces && f8.provinces.corruption);
    if (isNumList(co9)) { this._p9SetOverlayData("corruption", co9); ov9 = true; }
    const sl9 = f8.supply_lines ?? f8.supplyLines ?? (f8.provinces && (f8.provinces.supply_lines ?? f8.provinces.supplyLines));
    if (isNumList(sl9)) { this._p9SetOverlayData("supply_lines", sl9); ov9 = true; }
    if (ov9 && this.world) this._updateProvData();
    // Phase 10
    this._p10State();
    const isNumList10 = isNumList;
    const cu10 = f8.culturalInfluence ?? f8.cultural_influence ?? f8.cultureInfluence ?? f8.culture_influence ?? (isNumList10(f8.culture) ? f8.culture : undefined)
      ?? (f8.provinces && (f8.provinces.culturalInfluence ?? f8.provinces.cultural_influence ?? (isNumList10(f8.provinces.culture) ? f8.provinces.culture : undefined)));
    if (isNumList10(cu10) || cu10 === null) this._p10SetOverlayData("culture", cu10);
    const li10 = f8.literacy ?? f8.literacy_rate ?? f8.literacyRate ?? (f8.provinces && (f8.provinces.literacy ?? f8.provinces.literacy_rate ?? f8.provinces.literacyRate));
    if (isNumList10(li10) || li10 === null) this._p10SetOverlayData("literacy", li10);
    const ec10 = isNumList10(f8.ecology) ? f8.ecology : (f8.ecologyHealth ?? f8.ecology_health ?? (f8.provinces && (isNumList10(f8.provinces.ecology) ? f8.provinces.ecology : (f8.provinces.ecologyHealth ?? f8.provinces.ecology_health))));
    if (isNumList10(ec10) || ec10 === null) this._p10SetOverlayData("ecology", ec10);
    const es10 = f8.ecologyState !== undefined ? f8.ecologyState : f8.ecology_state !== undefined ? f8.ecology_state : (Array.isArray(f8.ecology) && !isNumList10(f8.ecology) ? f8.ecology : undefined)
      ?? (f8.provinces && Array.isArray(f8.provinces.ecologyState) ? f8.provinces.ecologyState : undefined);
    if (es10 !== undefined) this.setEcologyState(es10);
    if (f8.ecologyFX !== undefined) this.setLayerVisibility("ecologyFX", f8.ecologyFX);
    if (f8.cameraBookmarks !== undefined) this.setCameraBookmarks(f8.cameraBookmarks);
    // Phase 11
    this._p11State();
    const fi11 = f8.finance ?? (f8.provinces && f8.provinces.finance);
    if (isNumList(fi11) || fi11 === null) this._p11SetOverlayData("finance", fi11);
    const mt11 = f8.maritime_trade ?? f8.maritimeTrade ?? (f8.provinces && (f8.provinces.maritime_trade ?? f8.provinces.maritimeTrade));
    if (isNumList(mt11) || mt11 === null) this._p11SetOverlayData("maritime_trade", mt11);
    const tl11 = f8.tech_level ?? f8.techLevel ?? (f8.provinces && (f8.provinces.tech_level ?? f8.provinces.techLevel));
    if (isNumList(tl11) || tl11 === null) this._p11SetOverlayData("tech_level", tl11);
    const mr11 = f8.maritimeRoutes !== undefined ? f8.maritimeRoutes : f8.maritime_routes;
    const mp11 = f8.maritimePorts !== undefined ? f8.maritimePorts : f8.maritime_ports;
    if (mr11 !== undefined || mp11 !== undefined) {
      if (mr11 !== undefined && mr11 !== null && !Array.isArray(mr11) && typeof mr11 === "object") this.setMaritimeRoutes(mr11, mp11);
      else this.setMaritimeRoutes(mr11 !== undefined ? mr11 : this.maritimeRoutes11, mp11 !== undefined ? mp11 : this.maritimePorts11);
    }
    if (f8.maritimeVisible !== undefined) this.setLayerVisibility("maritime", f8.maritimeVisible);
    // Phase 12
    this._p12State();
    const p12 = f8.phase12 && typeof f8.phase12 === "object" ? f8.phase12 : {};
    const dc12 = f8.demographicCities ?? f8.demographic_cities ?? p12.cities ?? p12.demographicCities ?? p12.demographic_cities;
    // frame.migrationFlows bleibt Phase 5; Phase-12-Stroeme nur ueber demographicMigrationFlows oder phase12.*
    const df12 = f8.demographicMigrationFlows ?? f8.demographic_migration_flows ?? p12.migrationFlows ?? p12.migration_flows ?? p12.demographicMigrationFlows;
    if (dc12 !== undefined || df12 !== undefined) {
      if (dc12 !== undefined && dc12 !== null && !Array.isArray(dc12) && typeof dc12 === "object") this.setDemographicState(dc12, df12);
      else this.setDemographicState(dc12 !== undefined ? dc12 : this.demographicCities12, df12);
    }
    const dov12 = f8.demographicOverlayData ?? f8.demographic_overlay_data ?? p12.overlayData ?? p12.overlay_data;
    if (dov12 !== undefined) this.setDemographicOverlayData(dov12);
    let ov12 = false;
    const src12 = [f8, p12, f8.provinces || {}];
    const pick12 = (...keys) => { for (const s of src12) for (const k of keys) if (s && s[k] !== undefined && (s[k] === null || isNumList(s[k]))) return s[k]; return undefined; };
    const ur12 = pick12("urbanization", "urbanization_rate", "urbanizationRate");
    if (ur12 !== undefined) { this.setDemographicOverlayData({ urbanization: ur12 }); ov12 = true; }
    const su12 = pick12("socialUnrest", "social_unrest");
    if (su12 !== undefined) { this.setDemographicOverlayData({ socialUnrest: su12 }); ov12 = true; }
    const nm12 = pick12("netMigration", "net_migration");
    if (nm12 !== undefined) { this.setDemographicOverlayData({ migration: nm12 }); ov12 = true; }
    if (ov12) this._p12TexDirty = true;
    const dv12 = f8.demographicsVisible ?? f8.demographics_visible ?? p12.visible ?? p12.demographicsVisible;
    if (dv12 !== undefined) this.setLayerVisibility("demographics", dv12);
    // Phase 13
    this._p13State();
    const p13 = f8.phase13 && typeof f8.phase13 === "object" ? f8.phase13 : {};
    const ep13 = f8.energyPlants ?? f8.energy_plants ?? f8.powerPlants ?? f8.power_plants ?? p13.plants ?? p13.energyPlants ?? p13.energy_plants;
    const gl13 = f8.energyGridLines ?? f8.energy_grid_lines ?? f8.gridLines ?? f8.grid_lines ?? p13.gridLines ?? p13.grid_lines;
    const mp13 = f8.megaprojects ?? f8.mega_projects ?? f8.megaProjects ?? p13.megaprojects ?? p13.mega_projects;
    if (ep13 !== undefined || gl13 !== undefined || mp13 !== undefined) {
      if (ep13 !== undefined && ep13 !== null && !Array.isArray(ep13) && typeof ep13 === "object") this.setEnergyGridState(ep13, gl13, mp13);
      else this.setEnergyGridState(ep13 !== undefined ? ep13 : this.energyPlants13, gl13, mp13);
    }
    const eov13 = f8.energyOverlayData ?? f8.energy_overlay_data ?? p13.overlayData ?? p13.overlay_data;
    if (eov13 !== undefined) this.setEnergyOverlayData(eov13);
    const pov13 = f8.provinceOverlayValues ?? f8.province_overlay_values;
    if (pov13 !== undefined) this.setProvinceOverlayValues(pov13);
    const src13 = [f8, p13, f8.provinces || {}];
    const pick13 = (...keys) => { for (const s of src13) for (const k of keys) if (s && s[k] !== undefined && (s[k] === null || isNumList(s[k]))) return s[k]; return undefined; };
    const eb13 = pick13("energyBalance", "energy_balance");
    if (eb13 !== undefined) this.setEnergyOverlayData({ energyBalance: eb13 });
    const em13 = pick13("emissions", "emissions_mt");
    if (em13 !== undefined) this.setEnergyOverlayData({ emissions: em13 });
    const gs13 = pick13("gridStress", "grid_stress");
    if (gs13 !== undefined) this.setEnergyOverlayData({ gridStress: gs13 });
    const ev13 = f8.energyVisible ?? f8.energy_visible ?? p13.visible ?? p13.energyVisible;
    if (ev13 !== undefined) this.setLayerVisibility("energy", ev13);
    // Phase 14
    this._p14State();
    const p14 = f8.phase14 && typeof f8.phase14 === "object" ? f8.phase14 : {};
    const hz14 = f8.crisisHazards ?? f8.crisis_hazards ?? f8.hazards ?? p14.hazards ?? p14.crisisHazards ?? p14.crisis_hazards;
    const rs14 = f8.resilienceSites ?? f8.resilience_sites ?? p14.resilienceSites ?? p14.resilience_sites ?? p14.sites;
    const ro14 = f8.reliefOps ?? f8.relief_ops ?? p14.reliefOps ?? p14.relief_ops ?? p14.ops;
    if (hz14 !== undefined || rs14 !== undefined || ro14 !== undefined) {
      this.setCrisisState(hz14 !== undefined ? hz14 : this.crisisHazards14, rs14, ro14);
    } else if (f8.crisisState && typeof f8.crisisState === "object") {
      this.setCrisisState(f8.crisisState);
    } else if (f8.crisis_state && typeof f8.crisis_state === "object") {
      this.setCrisisState(f8.crisis_state);
    }
    const cov14 = f8.crisisOverlayData ?? f8.crisis_overlay_data ?? p14.overlayData ?? p14.overlay_data;
    if (cov14 !== undefined) this.setCrisisOverlayData(cov14);
    const src14 = [f8, p14, f8.provinces || {}];
    const pick14 = (...keys) => { for (const s of src14) for (const k of keys) if (s && s[k] !== undefined && (s[k] === null || isNumList(s[k]))) return s[k]; return undefined; };
    const hr14 = pick14("hazardRisk", "hazard_risk");
    if (hr14 !== undefined) this.setCrisisOverlayData({ hazardRisk: hr14 });
    const dd14 = pick14("disasterDamage", "disaster_damage");
    if (dd14 !== undefined) this.setCrisisOverlayData({ disasterDamage: dd14 });
    const ri14 = pick14("resilienceIndex", "resilience_index");
    if (ri14 !== undefined) this.setCrisisOverlayData({ resilienceIndex: ri14 });
    const cv14 = f8.crisisVisible ?? f8.crisis_visible ?? p14.visible ?? p14.crisisVisible;
    if (cv14 !== undefined) this.setLayerVisibility("crisis", cv14);
    // Phase 15
    this._p15State();
    const p15 = f8.phase15 && typeof f8.phase15 === "object" ? f8.phase15 : {};
    const is15 = f8.infoSites ?? f8.info_sites ?? p15.infoSites ?? p15.info_sites ?? p15.sites;
    const io15 = f8.intelOps ?? f8.intel_ops ?? p15.intelOps ?? p15.intel_ops ?? p15.ops;
    const mp15 = f8.mediaPulses ?? f8.media_pulses ?? p15.mediaPulses ?? p15.media_pulses ?? p15.pulses;
    if (is15 !== undefined || io15 !== undefined || mp15 !== undefined) {
      this.setInfoState(is15 !== undefined ? is15 : this.infoSites15, io15, mp15);
    } else if (f8.infoState && typeof f8.infoState === "object") {
      this.setInfoState(f8.infoState);
    } else if (f8.info_state && typeof f8.info_state === "object") {
      this.setInfoState(f8.info_state);
    }
    const iov15 = f8.infoOverlayData ?? f8.info_overlay_data ?? p15.overlayData ?? p15.overlay_data;
    if (iov15 !== undefined) this.setInfoOverlayData(iov15);
    const src15 = [f8, p15, f8.provinces || {}];
    const pick15 = (...keys) => { for (const s of src15) for (const k of keys) if (s && s[k] !== undefined && (s[k] === null || isNumList(s[k]))) return s[k]; return undefined; };
    const pt15 = pick15("publicTrust", "public_trust");
    if (pt15 !== undefined) this.setInfoOverlayData({ publicTrust: pt15 });
    const isc15 = pick15("infoSecurity", "info_security");
    if (isc15 !== undefined) this.setInfoOverlayData({ infoSecurity: isc15 });
    const mr15 = pick15("mediaReach", "media_reach");
    if (mr15 !== undefined) this.setInfoOverlayData({ mediaReach: mr15 });
    const iv15 = f8.intelVisible ?? f8.intel_visible ?? p15.visible ?? p15.intelVisible;
    if (iv15 !== undefined) this.setLayerVisibility("intel", iv15);
    // Phase 16
    this._p16State();
    const p16 = f8.phase16 && typeof f8.phase16 === "object" ? f8.phase16 : {};
    const hs16 = f8.healthSites ?? f8.health_sites ?? p16.healthSites ?? p16.health_sites ?? p16.sites;
    const ob16 = f8.outbreaks ?? p16.outbreaks;
    const cp16 = f8.healthCampaigns ?? f8.health_campaigns ?? p16.campaigns ?? p16.healthCampaigns ?? p16.health_campaigns;
    if (hs16 !== undefined || ob16 !== undefined || cp16 !== undefined) {
      this.setHealthState(hs16 !== undefined ? hs16 : this.healthSites16, ob16, cp16);
    } else if (f8.healthState && typeof f8.healthState === "object") {
      this.setHealthState(f8.healthState);
    } else if (f8.health_state && typeof f8.health_state === "object") {
      this.setHealthState(f8.health_state);
    }
    const hov16 = f8.healthOverlayData ?? f8.health_overlay_data ?? p16.overlayData ?? p16.overlay_data;
    if (hov16 !== undefined) this.setHealthOverlayData(hov16);
    const src16 = [f8, p16, f8.provinces || {}];
    const pick16 = (...keys) => { for (const q of src16) for (const k of keys) if (q && q[k] !== undefined && (q[k] === null || isNumList(q[k]))) return q[k]; return undefined; };
    const hi16 = pick16("healthIndex", "health_index");
    if (hi16 !== undefined) this.setHealthOverlayData({ healthIndex: hi16 });
    const er16 = pick16("epidemicRisk", "epidemic_risk");
    if (er16 !== undefined) this.setHealthOverlayData({ epidemicRisk: er16 });
    const cc16 = pick16("careCapacity", "care_capacity");
    if (cc16 !== undefined) this.setHealthOverlayData({ careCapacity: cc16 });
    const hv16 = f8.healthVisible ?? f8.health_visible ?? p16.visible ?? p16.healthVisible;
    if (hv16 !== undefined) this.setLayerVisibility("health", hv16);
    // Phase 17
    const p17 = f8.justiceData ?? f8.justice_data ?? f8.phase17;
    if (p17 !== undefined) this.setJusticeData(p17);
    const jov17 = f8.justiceOverlayData ?? f8.justice_overlay_data;
    if (jov17 !== undefined) this.setJusticeOverlayData(jov17);
    const jv17 = f8.justiceVisible ?? f8.justice_visible;
    if (jv17 !== undefined) this.setLayerVisibility("justice", jv17);
    // Phase 18
    const p18 = f8.scienceData ?? f8.science_data ?? f8.phase18;
    if (p18 !== undefined) this.setScienceData(p18);
    const sov18 = f8.scienceOverlayData ?? f8.science_overlay_data;
    if (sov18 !== undefined) this.setScienceOverlayData(sov18);
    const sv18 = f8.scienceVisible ?? f8.science_visible;
    if (sv18 !== undefined) this.setLayerVisibility("science", sv18);
    return this;
  }

  // ------------------------------------------------ Phase 3 API
  /** Schneegrenze: height01 in 0..1 (linear auf 0..20 Hoeheneinheiten), null = saisonale Automatik (Winter 0.55). */
  setSnowline(height01) {
    if (height01 === null || height01 === undefined || height01 === "auto") this.snowlineOverride = null;
    else if (isFinite(+height01)) this.snowlineOverride = clamp(+height01, 0, 1);
    return this;
  }
  _seasonWeights() {
    const sv = this.seasonValue;
    return [0, 1, 2, 3].map((k) => { let d = Math.abs(((sv - k + 2) % 4 + 4) % 4 - 2); return smooth(1.0, 0.0, d); });
  }
  _autoSnowline01() {
    const w = this._seasonWeights();
    const sum = w.reduce((a, b) => a + b, 0) || 1;
    return w.reduce((a, b, k) => a + b * SNOWLINE_SEASON[k], 0) / sum;
  }
  _winterWeight() { return this._seasonWeights()[3]; }
  getSnowline() {
    const auto = this._autoSnowline01();
    const v = this.snowlineOverride ?? auto;
    return { height01: v, height: v * SNOW_REF, mode: this.snowlineOverride === null ? "auto" : "manual", autoHeight01: auto, winter: this._winterWeight() };
  }

  setClouds(enabled) { this.cloudsEnabled = !!enabled; return this; }
  /** true nur wenn eingeschaltet UND Qualitaet nicht 'low'. */
  getClouds() { return this.cloudsEnabled && QUALITY_PHASE3[this.quality].cloudLayer > 0; }
  getCloudsEnabled() { return this.cloudsEnabled; }

  // setMonuments: Boolean = Phase-3-Stadtmonumente ein/aus; Array = Phase-7-3D-Monumente (siehe Phase 7 API)

  /**
   * Schlachten setzen. setBattles({ sieges, navalBattles }) oder setBattles(null) zum Loeschen.
   * Belagerung: Provinz-Id, Stadt-Id-Objekt { city }, { province }, { x, z }.
   * Seeschlacht: { x, z } (Weltkoordinaten).
   * Optional: intensity (0..1.5), id.
   */
  setBattles(battles) {
    if (battles === null) { this.sieges = []; this.navalBattles = []; return this; }
    if (!battles || typeof battles !== "object") return this;
    if (battles.sieges !== undefined) this.sieges = this._normSieges(battles.sieges);
    const nb = battles.navalBattles ?? battles.naval;
    if (nb !== undefined) this.navalBattles = this._normNaval(nb);
    return this;
  }
  getBattles() { return { sieges: this.sieges.map((s) => ({ ...s })), navalBattles: this.navalBattles.map((s) => ({ ...s })), visible: this.battlesVisible }; }
  setBattlesVisible(on) { this.battlesVisible = !!on; return this; }
  _normSieges(list) {
    const out = [];
    if (!this.world || list === null || list === undefined) return out;
    const arr = Array.isArray(list) || ArrayBuffer.isView(list) ? Array.from(list) : Object.keys(list).map((k) => ({ province: +k, intensity: list[k] }));
    const w = this.world;
    for (const e of arr) {
      let x, z, province = -1, city = null;
      if (typeof e === "number") {
        province = e;
      } else if (e && typeof e === "object") {
        if (e.x !== undefined && e.z !== undefined) { x = +e.x; z = +e.z; province = e.province ?? -1; }
        else if (e.city !== undefined) { city = w.cities[e.city]; if (city) province = city.province; }
        else province = e.province ?? e.provId ?? e.id ?? -1;
      }
      if (x === undefined) {
        if (!city && province >= 0) city = (w.cities || []).find((c) => c.province === province) || null;
        if (city) { x = city.x; z = city.z; }
        else if (w.provinces[province]) { const p = w.provinces[province]; x = p.centroid ? p.centroid[0] : p.cx - 127.5; z = p.centroid ? p.centroid[1] : p.cy - 127.5; }
        else continue;
      }
      if (province < 0) province = this.provinceAt(x, z);
      const inten = e && typeof e === "object" && e.intensity !== undefined ? +e.intensity : 1;
      if (inten <= 0) continue;
      out.push({ x, z, province, intensity: clamp(inten, 0, 1.5), id: e && typeof e === "object" ? e.id ?? null : null });
    }
    return out;
  }
  _normNaval(list) {
    const out = [];
    if (!list) return out;
    for (const e of Array.from(list)) {
      if (!e) continue;
      const x = Array.isArray(e) ? +e[0] : +e.x, z = Array.isArray(e) ? +e[1] : +e.z;
      if (!isFinite(x) || !isFinite(z)) continue;
      const inten = !Array.isArray(e) && e.intensity !== undefined ? +e.intensity : 1;
      if (inten <= 0) continue;
      out.push({ x, z, intensity: clamp(inten, 0, 1.5), id: Array.isArray(e) ? null : e.id ?? null });
    }
    return out;
  }

  /** Pinsel: { active, tool: 'raise'|'lower'|'biome'|'owner', radius (Welt-Einheiten), applyEdits, strength, biome, realm } */
  setBrushMode(opts = {}) {
    if (typeof opts === "boolean") opts = { active: opts };
    const b = this.brush;
    if (opts.active !== undefined) b.active = !!opts.active;
    if (opts.tool !== undefined && BRUSH_TOOLS.includes(opts.tool)) b.tool = opts.tool;
    if (opts.radius !== undefined && isFinite(+opts.radius)) b.radius = clamp(+opts.radius, 0.5, 60);
    if (opts.applyEdits !== undefined) b.applyEdits = !!opts.applyEdits;
    if (opts.strength !== undefined && isFinite(+opts.strength)) b.strength = clamp(+opts.strength, 0.01, 3);
    if (opts.biome !== undefined) b.biome = opts.biome;
    if (opts.realm !== undefined) b.realm = opts.realm;
    if (!b.active) { this._brushStroke = null; this.brushHit = null; }
    if (this.canvas) this.canvas.style.cursor = b.active ? "crosshair" : "grab";
    return this;
  }
  getBrushMode() { return { ...this.brush, hover: this.brushHit ? { ...this.brushHit } : null, strokes: this.brushStrokeCount }; }
  /** Callback registrieren; Rueckgabe = Abmeldefunktion. Alternativ engine.onBrushStroke setzen. */
  onBrushStrokeEvent(cb) {
    if (typeof cb !== "function") return () => {};
    this._brushListeners.push(cb);
    return () => { this._brushListeners = this._brushListeners.filter((f) => f !== cb); };
  }

  _brushInfo(sx, sy, phase, extra = {}) {
    const hit = this.pick(sx, sy);
    if (!hit) return null;
    const i = Math.round(hit.x + 127.5), j = Math.round(hit.z + 127.5);
    const cell = [clamp(i, 0, N - 1), clamp(j, 0, N - 1)];
    const r = this.brush.radius;
    const provs = new Set();
    const ids = this.world.provinceIds;
    const rc = Math.ceil(r);
    for (let dj = -rc; dj <= rc; dj++) for (let di = -rc; di <= rc; di++) {
      if (di * di + dj * dj > r * r) continue;
      const ci = cell[0] + di, cj = cell[1] + dj;
      if (ci < 0 || cj < 0 || ci >= N || cj >= N) continue;
      const p = ids[cj * N + ci];
      if (p !== 0xffff && p < this.world.provinces.length) provs.add(p);
    }
    return {
      phase, tool: this.brush.tool, radius: r,
      worldPos: { x: hit.x, y: hit.y, z: hit.z }, x: hit.x, y: hit.y, z: hit.z,
      cell, cellIndex: cell[1] * N + cell[0], heightmapCell: { i: cell[0], j: cell[1], index: cell[1] * N + cell[0] },
      provinceId: hit.province, provinceIds: Array.from(provs).sort((a, b) => a - b),
      surface: hit.surface, screen: { x: sx, y: sy }, strokeId: this._brushStrokeId, applied: false,
      ...extra,
    };
  }

  _emitBrush(info) {
    if (!info) return;
    if (this.brush.applyEdits) info.applied = this.applyBrushStroke(info);
    this.brushStrokeCount++;
    this.lastBrushStroke = info;
    if (this.onBrushStroke) { try { this.onBrushStroke(info); } catch (e) { console.error("onBrushStroke:", e); } }
    for (const cb of this._brushListeners) { try { cb(info); } catch (e) { console.error("onBrushStroke:", e); } }
  }

  /**
   * Terrain-/Provinz-Mutation fuer einen Pinselstrich (wird bei applyEdits automatisch aufgerufen).
   * raise/lower: Heightmap; biome: 'forest'|'grass'|'dry' oder Feuchte 0..1; owner: Realm-Id (Standard: Realm der gewaehlten Provinz).
   * Aktualisiert die GPU-Texturen per Teil-Upload. Liefert true, wenn etwas geaendert wurde.
   */
  applyBrushStroke(stroke, opts = {}) {
    const w = this.world;
    if (!w || !stroke) return false;
    const tool = opts.tool ?? stroke.tool;
    const r = opts.radius ?? stroke.radius ?? this.brush.radius;
    const cx = stroke.worldPos ? stroke.worldPos.x : stroke.x, cz = stroke.worldPos ? stroke.worldPos.z : stroke.z;
    const ci = Math.round(cx + 127.5), cj = Math.round(cz + 127.5);
    const rc = Math.ceil(r);
    const i0 = clamp(ci - rc - 1, 0, N - 1), i1 = clamp(ci + rc + 1, 0, N - 1);
    const j0 = clamp(cj - rc - 1, 0, N - 1), j1 = clamp(cj + rc + 1, 0, N - 1);
    const strength = opts.strength ?? this.brush.strength;
    let changed = false;
    const gl = this.gl;
    if (tool === "raise" || tool === "lower") {
      const h = w.heightmap, sgn = tool === "raise" ? 1 : -1;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(i - (cx + 127.5), j - (cz + 127.5));
        if (d > r) continue;
        const f = 0.5 + 0.5 * Math.cos(Math.PI * d / r);
        const k = j * N + i;
        h[k] = clamp(h[k] + sgn * strength * f, -14, 24);
        changed = true;
      }
      if (changed) this._uploadRegion("height", w.heightmap, i0, j0, i1, j1, gl.R32F, gl.RED, gl.FLOAT);
    } else if (tool === "biome") {
      const m = w.moisture;
      let target = opts.biome ?? this.brush.biome ?? 0.85;
      if (typeof target === "string") target = { forest: 0.9, wald: 0.9, grass: 0.45, grassland: 0.45, dry: 0.12 }[target] ?? 0.85;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(i - (cx + 127.5), j - (cz + 127.5));
        if (d > r || h_isSea(w, j * N + i)) continue;
        const f = 0.5 + 0.5 * Math.cos(Math.PI * d / r);
        const k = j * N + i;
        m[k] = m[k] + (target - m[k]) * Math.min(1, f * 0.9);
        changed = true;
      }
      if (changed) {
        const u8 = new Uint8Array(N * N);
        for (let k = 0; k < N * N; k++) u8[k] = Math.round(clamp(m[k], 0, 1) * 255);
        this._uploadRegion("moist", u8, i0, j0, i1, j1, gl.R8, gl.RED, gl.UNSIGNED_BYTE, 1);
      }
    } else if (tool === "owner") {
      let realm = opts.realm ?? this.brush.realm;
      if (realm === null || realm === undefined) realm = this.selProv >= 0 && w.provinces[this.selProv] ? w.provinces[this.selProv].realm : null;
      if (realm === null || realm === undefined || !w.realms[realm]) return false;
      for (const p of stroke.provinceIds || []) {
        if (w.provinces[p] && w.provinces[p].realm !== realm) { w.provinces[p].realm = realm; changed = true; }
      }
      if (changed) this._updateProvData();
    }
    return changed;
  }

  _uploadRegion(key, data, i0, j0, i1, j1, internal, format, type, align = 4) {
    const gl = this.gl;
    const wdt = i1 - i0 + 1, hgt = j1 - j0 + 1;
    const bytes = type === gl.FLOAT ? 4 : type === gl.UNSIGNED_SHORT ? 2 : 1;
    const sub = new data.constructor(wdt * hgt);
    for (let j = 0; j < hgt; j++) for (let i = 0; i < wdt; i++) sub[j * wdt + i] = data[(j0 + j) * N + i0 + i];
    gl.bindTexture(gl.TEXTURE_2D, this.tex[key]);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, align);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, i0, j0, wdt, hgt, format, type, sub);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }

  // Effekt-Sprites (Belagerung / Seeschlacht)
  _initFxBuffers() {
    const gl = this.gl;
    this.fxVAO = gl.createVertexArray();
    gl.bindVertexArray(this.fxVAO);
    this._buffer(gl.ARRAY_BUFFER, new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1]));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.fxInst = gl.createBuffer();
    this.resources.push({ type: "buffer", obj: this.fxInst });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxInst);
    gl.bufferData(gl.ARRAY_BUFFER, this._fxData.byteLength, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 2; k++) {
      gl.enableVertexAttribArray(1 + k);
      gl.vertexAttribPointer(1 + k, 4, gl.FLOAT, false, 32, k * 16);
      gl.vertexAttribDivisor(1 + k, 1);
    }
    gl.bindVertexArray(null);
    this.fxCap = this._fxData.length / 8;
  }
  _fxPush(x, y, z, size, type, age, seed, alpha) {
    if (this._fxN >= this.fxCap) return;
    const d = this._fxData, o = this._fxN * 8;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size;
    d[o + 4] = type; d[o + 5] = age; d[o + 6] = seed; d[o + 7] = alpha;
    this._fxN++;
  }
  _buildFx() {
    this._fxN = 0;
    if (!this.battlesVisible) return;
    const t = this.animTime;
    const pq = QUALITY_PHASE3[this.quality].fxParticles;
    const nS = Math.max(3, Math.round(9 * pq)), nF = Math.max(2, Math.round(5 * pq));
    this.sieges.forEach((sg, si) => {
      const gy = Math.max(0.1, this.heightAt(sg.x, sg.z));
      for (let k = 0; k < nS; k++) {
        const seed = si * 3.1 + k * 0.77;
        const age = (t * 0.32 + k / nS + si * 0.37) % 1;
        const a = seed * 2.4 + t * 0.15;
        const rr = 0.6 + (k % 3) * 0.7;
        const drift = age * 1.6;
        this._fxPush(sg.x + Math.cos(a) * rr + drift * 0.6, gy + 0.6 + age * 7.5, sg.z + Math.sin(a) * rr + drift * 0.3, 2.2 + age * 1.5, 0, age, seed, sg.intensity);
      }
      for (let k = 0; k < nF; k++) {
        const seed = si * 1.7 + k * 1.31;
        const age = (t * 0.9 + k / nF) % 1;
        const a = seed * 3.3;
        const rr = 0.4 + (k % 3) * 0.8;
        this._fxPush(sg.x + Math.cos(a) * rr, gy + 0.2 + age * 2.2, sg.z + Math.sin(a) * rr, 1.6, 1, age, seed, sg.intensity);
      }
    });
    this.navalBattles.forEach((nb, bi) => {
      const nP = Math.max(3, Math.round(7 * pq));
      for (let k = 0; k < nP; k++) {
        const seed = bi * 2.3 + k * 0.91;
        const age = (t * 0.7 + k / nP) % 1;
        const a = seed * 2.9;
        const rr = 1.0 + (k % 3) * 1.1;
        // Gischt
        this._fxPush(nb.x + Math.cos(a) * rr, 0.0, nb.z + Math.sin(a) * rr, 1.4 + age * 2.2, 3, age, seed, nb.intensity);
        // Muendungsfeuer
        const fa = (t * 1.3 + k / nP + seed) % 1;
        if (fa < 0.35) this._fxPush(nb.x + Math.cos(a + 1.3) * (rr + 1.2), 0.5, nb.z + Math.sin(a + 1.3) * (rr + 1.2), 2.0, 2, fa / 0.35, seed, nb.intensity);
      }
      for (let k = 0; k < nS; k++) {
        const seed = bi * 4.1 + k * 0.63;
        const age = (t * 0.28 + k / nS) % 1;
        const a = seed * 2.1;
        this._fxPush(nb.x + Math.cos(a) * 1.5 + age * 2.2, 0.4 + age * 6.5, nb.z + Math.sin(a) * 1.5, 2.0 + age * 1.6, 0, age, seed, nb.intensity * 0.9);
      }
    });
  }

  /** Krisen pro Provinz: Array/TypedArray (0/1/2 oder 'famine'/'plague'), Map oder Objekt {provId: wert}, oder Liste [{province|id, type|crisis}]. null = zurück auf Provinzdaten. */
  setProvinceCrises(crises, keepIfEmpty = false) {
    if (!this.world) return this;
    if (crises === null) { this.crisisOverride = null; this._updateProvData(); return this; }
    const n = this.world.provinces.length;
    const out = new Uint8Array(n);
    if (Array.isArray(crises) || ArrayBuffer.isView(crises)) {
      for (let i = 0; i < crises.length; i++) {
        const e = crises[i];
        if (e && typeof e === "object") {
          const id = e.province ?? e.provId ?? e.id;
          if (id >= 0 && id < n) out[id] = crisisCode(e.type ?? e.crisis ?? 1);
        } else if (i < n) out[i] = crisisCode(e);
      }
    } else if (crises instanceof Map) {
      for (const [id, v] of crises) if (id >= 0 && id < n) out[id] = crisisCode(v);
    } else if (typeof crises === "object") {
      for (const [id, v] of Object.entries(crises)) if (id >= 0 && id < n) out[id] = crisisCode(v);
    }
    this.crisisOverride = out;
    this._updateProvData();
    return this;
  }
  getProvinceCrisis(id) {
    if (!this.world || id < 0 || !this.world.provinces[id]) return 0;
    return this.crisisOverride && this.crisisOverride[id] !== undefined ? this.crisisOverride[id] : provinceCrisis(this.world.provinces[id]);
  }
  setCrisisVisible(on) { this.crisisEnabled = !!on; return this; }

  /** 'auto' | 'spring' | 'summer' | 'autumn' | 'winter' | 0..3 */
  setSeason(season) {
    if (!this._p7SeasonValid(season)) return this; // Phase 7: ungueltige Werte ignorieren
    const idx = seasonIndex(season);
    this.seasonMode = idx < 0 ? "auto" : SEASONS[idx];
    return this;
  }
  getSeason() {
    const i = this._seasonTarget();
    return { mode: this.seasonMode, season: SEASONS[i], index: i, value: this.seasonValue, autoIndex: this.seasonAuto, tick: this.tick };
  }
  _seasonTarget() {
    if (this.seasonMode !== "auto") return SEASONS.indexOf(this.seasonMode);
    if (this.tick !== null) return this.seasonAuto;
    return ((Math.floor(this.time / 6) % 4) + 4) % 4; // ohne Takt: 6 s pro Jahreszeit
  }

  /** Sonnenstand in Grad; null, null = Epochen-Standard. */
  setSunAngle(azimuthDeg, elevationDeg) {
    if (azimuthDeg === null || azimuthDeg === undefined) { this.sunOverride = null; return this; }
    const ep = EPOCHS[this.epoch] || EPOCHS.antiquity;
    this.sunOverride = { az: +azimuthDeg, el: clamp(elevationDeg ?? ep.sunEl, 4, 88) };
    return this;
  }
  getSunAngle() {
    const ep = EPOCHS[this.epoch] || EPOCHS.antiquity;
    return this.sunOverride ? { ...this.sunOverride, source: "manual" } : { az: ep.sunAz, el: ep.sunEl, source: "epoch" };
  }

  setNationHighlight(enabled) { this.nationHighlight = !!enabled; return this; }
  setTradePulses(mode) { if (["off", "subtle", "full"].includes(mode)) this.tradePulses = mode; return this; }

  setQualityPreset(preset) {
    const k = String(preset || "").toLowerCase();
    if (!QUALITY_PRESETS[k]) return this;
    if (k !== this.quality) {
      this.quality = k;
      this._epochBuilt = null;
      this.resize();
    }
    return this;
  }
  getQualityPreset() { return this.quality; }

  setCamera(state, immediate = false) {
    if (immediate && typeof immediate === "object") {
      const d = immediate.durationMs ?? 350;
      if (d > 0) this.camera.animateTo(state, d); else this.camera.setState(state, true);
      return this;
    }
    this.camera.anim = null;
    this.camera.setState(state, immediate === true);
    return this;
  }

  /** Sanfter Kamera-Fokus auf eine Provinz (kubisches Ease-out, Standard 350 ms; durationMs: 0 = sofort). */
  focusProvince(provinceId, opts = {}) {
    // Phase 8: Zahl = Dauer in ms, weiche Ease-in-out-Fahrt auf Zielpunkt und Zoom (Standard 700 ms bei fehlendem Wert nur fuer Objekt-Aufrufe unveraendert)
    if (typeof opts === "number") return this._focusProvinceP8(provinceId, opts);
    const p = this.world && this.world.provinces[provinceId];
    if (!p) return this;
    const city = (this.world.cities || []).find((c) => c.province === provinceId);
    const cx = p.centroid ? p.centroid[0] : (p.cx !== undefined ? p.cx - 127.5 : 0);
    const cz = p.centroid ? p.centroid[1] : (p.cy !== undefined ? p.cy - 127.5 : 0);
    const tx = city ? city.x : cx, tz = city ? city.z : cz;
    const st = { targetX: tx, targetZ: tz, distance: opts.distance ?? 42, pitch: opts.pitch ?? 42 };
    if (opts.yaw !== undefined) st.yaw = opts.yaw;
    const dur = opts.immediate ? 0 : (opts.durationMs ?? 350);
    if (dur > 0) this.camera.animateTo(st, dur); else { this.camera.anim = null; this.camera.setState(st, true); }
    if (opts.select !== false) this.selectProvince(provinceId, opts.notify ?? false);
    return this;
  }

  describeProvince(id) {
    if (!this.world || id === null || id === undefined || id < 0) return null;
    const p = this.world.provinces[id];
    if (!p) return null;
    const cities = (this.world.cities || []).filter((c) => c.province === id);
    const realm = this.world.realms[p.realm] || {};
    return { ...p, realmName: realm.name, realmColor: realm.color, cityNames: cities.map((c) => c.name), isCapital: cities.some((c) => c.capital), crisisType: this.getProvinceCrisis(id) };
  }

  /** Phase 13: Overlay-Schluessel aufloesen (numerisch 0..28, numerischer String, ID oder Alias). Unbekannt -> null. */
  _p13ResolveOverlay(layerId) {
    if (typeof layerId === "number" || (typeof layerId === "string" && /^\s*\d+\s*$/.test(layerId))) {
      const i = Math.round(+layerId);
      return Number.isInteger(i) && i >= 0 && i < OVERLAYS.length && Math.abs(+layerId - i) < 1e-6 ? OVERLAYS[i] : null;
    }
    if (typeof layerId !== "string") return null;
    let id = layerId;
    if (OVERLAY_ALIASES_P10[id]) id = OVERLAY_ALIASES_P10[id];
    if (OVERLAY_ALIASES_P11[id]) id = OVERLAY_ALIASES_P11[id];
    if (OVERLAY_ALIASES_P12[id]) id = OVERLAY_ALIASES_P12[id];
    if (OVERLAY_ALIASES_P13[id]) id = OVERLAY_ALIASES_P13[id];
    if (OVERLAY_ALIASES_P14[id]) id = OVERLAY_ALIASES_P14[id];
    if (OVERLAY_ALIASES_P15[id]) id = OVERLAY_ALIASES_P15[id];
    if (OVERLAY_ALIASES_P16[id]) id = OVERLAY_ALIASES_P16[id];
    if (Object.prototype.hasOwnProperty.call(OVERLAY_ALIASES_P17, id)) id = OVERLAY_ALIASES_P17[id];
    if (Object.prototype.hasOwnProperty.call(OVERLAY_ALIASES_P18, id)) id = OVERLAY_ALIASES_P18[id];
    return OVERLAYS.includes(id) ? id : null;
  }

  /** Phase 13: Alias fuer setOverlay (numerisch und String). */
  setOverlayMode(mode) { return this.setOverlay(mode); }

  /** Phase 16: aktueller Overlay-Schluessel. */
  getOverlayMode() { return this.overlay; }

  setOverlay(layerId) {
    if (typeof layerId === "number" || (typeof layerId === "string" && /^\s*\d+\s*$/.test(layerId))) {
      const rid = this._p13ResolveOverlay(layerId);
      if (!rid) return this;
      layerId = rid;
    }
    if (typeof layerId === "string" && OVERLAY_ALIASES_P13[layerId]) layerId = OVERLAY_ALIASES_P13[layerId];
    if (typeof layerId === "string" && OVERLAY_ALIASES_P14[layerId]) layerId = OVERLAY_ALIASES_P14[layerId];
    if (typeof layerId === "string" && OVERLAY_ALIASES_P15[layerId]) layerId = OVERLAY_ALIASES_P15[layerId];
    if (typeof layerId === "string" && OVERLAY_ALIASES_P10[layerId]) layerId = OVERLAY_ALIASES_P10[layerId];
    if (typeof layerId === "string" && OVERLAY_ALIASES_P11[layerId]) layerId = OVERLAY_ALIASES_P11[layerId];
    if (typeof layerId === "string" && OVERLAY_ALIASES_P12[layerId]) layerId = OVERLAY_ALIASES_P12[layerId];
    if (typeof layerId === "string" && OVERLAY_ALIASES_P16[layerId]) layerId = OVERLAY_ALIASES_P16[layerId];
    if (typeof layerId === "string" && Object.prototype.hasOwnProperty.call(OVERLAY_ALIASES_P17, layerId)) layerId = OVERLAY_ALIASES_P17[layerId];
    if (typeof layerId === "string" && Object.prototype.hasOwnProperty.call(OVERLAY_ALIASES_P18, layerId)) layerId = OVERLAY_ALIASES_P18[layerId];
    if (!OVERLAYS.includes(layerId)) return this;
    this.overlay = layerId;
    if (this.onOverlayChange) this.onOverlayChange(layerId);
    return this;
  }

  // setEpoch: siehe Phase 6 API (akzeptiert 0..3 und String-IDs)

  getCamera() { return this.camera.getState(); }

  /** Hover-Zustand vollständig löschen (inkl. ausstehender Hover-Abfrage), damit nach Welt-Reload kein alter Hover zurückkehrt. */
  clearHover(notify = true) {
    const had = this.hoverProv >= 0;
    this.hoverProv = -1;
    this.hoverInfo = null;
    this._hoverPending = null;
    if (this.canvas) this.canvas.style.cursor = "grab";
    if (notify && had && this.onHover) this.onHover(null);
    return this;
  }

  selectProvince(id, notify = true) {
    if (notify && typeof notify === "object") {
      if (notify.highlightNation !== undefined) this.nationHighlight = !!notify.highlightNation;
      notify = notify.notify ?? true;
    }
    this.selProv = id === null || id === undefined ? -1 : id;
    if (notify && this.onSelect) this.onSelect(this.selProv >= 0 ? this.selProv : null);
  }

  getStats() {
    return {
      ...this.stats,
      rendererMode: "webgl2",
      activeLayer: this.overlay,
      overlay: this.overlay,
      epoch: this.epoch,
      selectedProvinceId: this.selProv >= 0 ? this.selProv : null,
      hoveredProvinceId: this.hoverProv >= 0 ? this.hoverProv : null,
      frameCount: this.stats.frames,
      dpr: this.dpr,
      width: this.canvas.width,
      height: this.canvas.height,
      camera: this.camera.getState(),
      actors: this.actorPositions,
      quality: this.quality,
      qualityConfig: { ...QUALITY_PRESETS[this.quality] },
      season: this.getSeason(),
      sun: this.getSunAngle(),
      nationHighlight: this.nationHighlight,
      selectedRealmId: this._selRealm(),
      crisisProvinces: this.world ? this.world.provinces.map((_, i) => this.getProvinceCrisis(i)).filter((c) => c > 0).length : 0,
      cameraAnimating: !!this.camera.anim,
      snowline: this.getSnowline(),
      clouds: this.getClouds(),
      cloudsEnabled: this.cloudsEnabled,
      battles: { sieges: this.sieges.length, navalBattles: this.navalBattles.length, particles: this._fxN },
      monuments: this.monumentCounts ? { ...this.monumentCounts } : null,
      brush: { active: this.brush.active, tool: this.brush.tool, radius: this.brush.radius, applyEdits: this.brush.applyEdits, strokes: this.brushStrokeCount },
    };
  }

  _selRealm() {
    if (!this.world || this.selProv < 0 || !this.world.provinces[this.selProv]) return -1;
    return this.world.provinces[this.selProv].realm ?? -1;
  }

  pick(sx, sy) {
    if (!this.world || !this.cssW || !this.cssH) return null;
    const nx = (sx / this.cssW) * 2 - 1;
    const ny = 1 - (sy / this.cssH) * 2;
    const ray = this.camera.rayFromNdc(nx, ny);
    let hit = raymarchHeight(ray, (x, z) => this.heightAt(x, z), { maxH: 40 * VSCALE, step: 0.5 });
    const sea = rayPlane(ray, SEA_Y);
    let kind = "terrain";
    if (sea && (!hit || sea.t < hit.t)) { hit = sea; kind = "sea"; }
    if (!hit) return null;

    let entity = null;
    const scale = clamp(260 / this.camera.dist, 0.6, 3.0);
    for (const c of this.world.cities || []) {
      const sp = projectPoint(this.camera.viewProj, [c.x, this.heightAt(c.x, c.z) + 1.5, c.z]);
      if (!sp) continue;
      const px = (sp[0] * 0.5 + 0.5) * this.cssW, py = (1 - (sp[1] * 0.5 + 0.5)) * this.cssH;
      const d = Math.hypot(px - sx, py - sy);
      if (d < 12 * scale && (!entity || d < entity.d)) entity = { type: "city", ref: c, d };
    }

    const prov = this.provinceAt(hit.x, hit.z);
    const province = entity ? entity.ref.province : prov;
    return { x: hit.x, y: hit.y, z: hit.z, surface: kind, province, city: entity ? entity.ref : null };
  }

  project(x, y, z) {
    const sp = projectPoint(this.camera.viewProj, [x, y, z]);
    if (!sp) return null;
    return [(sp[0] * 0.5 + 0.5) * this.cssW, (1 - (sp[1] * 0.5 + 0.5)) * this.cssH, sp[2]];
  }

  // ------------------------------------------------ Eingabe (nur am Canvas)
  _bindInput() {
    const c = this.canvas;
    const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener("contextmenu", (e) => e.preventDefault());
    c.addEventListener("pointerdown", (e) => {
      this._pauseAutoOrbit(); // Phase 7: manuelle Interaktion pausiert den Praesentations-Orbit
      this._cancelFocus8(); // Phase 8
      this._p10UserInterrupt(); // Phase 10
      if (e.button !== 0 && e.button !== 2) return;
      this._cancelFly();
      c.setPointerCapture(e.pointerId);
      const [x, y] = pos(e);
      // Phase 3: Pinselmodus faengt die linke Taste ab (ohne Shift); Rechtsklick/Shift bleiben Kamera
      if (this.brush.active && e.button === 0 && !e.shiftKey) {
        this._brushStrokeId++;
        this._brushStroke = { id: e.pointerId, x, y, lastX: x, lastY: y };
        try { c.setPointerCapture(e.pointerId); } catch {}
        this._emitBrush(this._brushInfo(x, y, "start"));
        return;
      }
      const mode = e.button === 2 || e.shiftKey ? "orbit" : "pan";
      this._drag = { mode, x, y, sx: x, sy: y, moved: 0, id: e.pointerId };
    });
    c.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") { this._pauseAutoOrbit(); this._p10UserInterrupt(); } // Phase 7 / 10
      const [x, y] = pos(e);
      if (this.brush.active) this._hoverPending = [x, y];
      if (this._brushStroke && this._brushStroke.id === e.pointerId) {
        const bs = this._brushStroke;
        if (Math.hypot(x - bs.lastX, y - bs.lastY) >= 3) {
          bs.lastX = x; bs.lastY = y;
          this._emitBrush(this._brushInfo(x, y, "move"));
        }
        return;
      }
      if (this._drag && this._drag.id === e.pointerId) {
        const dx = x - this._drag.x, dy = y - this._drag.y;
        this._drag.x = x; this._drag.y = y;
        this._drag.moved += Math.hypot(dx, dy);
        if (this._drag.mode === "pan") this.camera.pan(dx, dy, this.cssH);
        else this.camera.rotate(dx, dy);
      } else {
        this._hoverPending = [x, y];
      }
    });
    c.addEventListener("pointerup", (e) => {
      if (this._brushStroke && this._brushStroke.id === e.pointerId) {
        this._brushStroke = null;
        try { c.releasePointerCapture(e.pointerId); } catch {}
        const [x, y] = pos(e);
        this._emitBrush(this._brushInfo(x, y, "end"));
        return;
      }
      if (!this._drag || this._drag.id !== e.pointerId) return;
      const d = this._drag;
      this._drag = null;
      try { c.releasePointerCapture(e.pointerId); } catch {}
      if (d.moved < 5 && e.button === 0) {
        const [x, y] = pos(e);
        const hit = this.pick(x, y);
        const pid = hit && hit.province >= 0 ? hit.province : -1;
        this.selectProvince(pid, true);
      }
    });
    c.addEventListener("pointercancel", () => { this._drag = null; this._brushStroke = null; });
    c.addEventListener("pointerleave", () => { if (this.brush.active && !this._brushStroke) this.brushHit = null; });
    c.addEventListener("wheel", (e) => {
      this._pauseAutoOrbit(); // Phase 7
      this._cancelFocus8(); // Phase 8
      this._p10UserInterrupt(); // Phase 10
      e.preventDefault();
      this._cancelFly();
      this.camera.zoom(Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) * 0.0024);
    }, { passive: false });
    c.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.contextLost = true; });
    c.addEventListener("webglcontextrestored", () => { this.contextLost = false; this._initGL(); if (this.world) this._uploadWorld(); });
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, QUALITY_PRESETS[this.quality].dprCap);
    const rect = this.canvas.getBoundingClientRect();
    this.cssW = Math.max(300, Math.round(rect.width || this.canvas.clientWidth || 800));
    this.cssH = Math.max(240, Math.round(rect.height || this.canvas.clientHeight || 600));
    const w = Math.round(this.cssW * this.dpr), h = Math.round(this.cssH * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  _startLoop() {
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.renderFrame(dt);
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  renderFrame(dt) {
    if (this.contextLost || !this.world) return;
    this._p20Count = { settlement: 0, banners: 0, thematic: 0, nonSettlement: 0, bars: 0, layers: [] }; // Phase 20
    const gl = this.gl;
    const t0 = performance.now();
    if (!this.paused) {
      this.animTime += dt;
      this.time += dt * this.speed;
    }
    if (this._epochBuilt !== this.epoch) this._buildCityInstances();
    this._updateActors();
    this._updateConvoys(); // Phase 6

    this._updateFly();
    this._updateFocus8(); // Phase 8
    if (this._fly && this.keys && (this.keys.KeyW || this.keys.KeyA || this.keys.KeyS || this.keys.KeyD || this.keys.ArrowUp || this.keys.ArrowDown || this.keys.ArrowLeft || this.keys.ArrowRight)) this._cancelFly();
    if (this.keys && (this.keys.KeyQ || this.keys.KeyE)) this._pauseAutoOrbit();
    if (this._focus8 && this.keys && (this.keys.KeyW || this.keys.KeyA || this.keys.KeyS || this.keys.KeyD || this.keys.ArrowUp || this.keys.ArrowDown || this.keys.ArrowLeft || this.keys.ArrowRight)) this._cancelFocus8();
    if (this._p10Ready && (this.tour10 || this.camera.flight10) && this.keys && (this.keys.KeyW || keys0(this.keys))) this._p10UserInterrupt();
    this._updateTour10(); // Phase 10
    this._updateAutoOrbit(dt); // Phase 7
    this.camera.update(dt, this.keys, this.cssH);
    const groundY = Math.max(0, this.heightAt(this.camera.target.x, this.camera.target.z)) * 0.75;
    this.camera.updateMatrices(this.cssW / this.cssH, groundY);

    if (this._hoverPending && !this._drag) {
      const [sx, sy] = this._hoverPending;
      this._hoverPending = null;
      const hit = this.pick(sx, sy);
      const hp = hit ? hit.province : -1;
      this.hoverInfo = hit;
      if (hp !== this.hoverProv) {
        this.hoverProv = hp;
        if (this.onHover) this.onHover(hp >= 0 ? hp : null);
      }
      this.canvas.style.cursor = this.brush.active ? "crosshair" : hp >= 0 ? "pointer" : "grab";
      if (this.brush.active) {
        this.brushHit = hit ? { x: hit.x, y: hit.y, z: hit.z, province: hit.province, surface: hit.surface } : null;
      }
    }

    const ep = EPOCHS[this.epoch] || EPOCHS.antiquity;
    const sunCfg = this.sunOverride || { az: ep.sunAz, el: ep.sunEl };
    const L = this._moodLighting(ep, sunCfg); // Phase 4: Lichtstimmung
    const az = sunCfg.az * Math.PI / 180, el = sunCfg.el * Math.PI / 180;
    // Phase 2: Jahreszeit weich nachführen (kürzester Weg im Zyklus)
    const sTarget = this._seasonTarget();
    let sDiff = sTarget - this.seasonValue;
    sDiff = ((sDiff + 2) % 4 + 4) % 4 - 2;
    if (this._seasonSnap) { this.seasonValue = sTarget; this._seasonSnap = false; }
    else this.seasonValue = (this.seasonValue + sDiff * (1 - Math.exp(-dt * 2.2)) + 4) % 4;
    const Q = QUALITY_PRESETS[this.quality];
    const sunDir = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
    const overlayIdx = Math.max(0, OVERLAYS.indexOf(this.overlay));

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(L.fog[0], L.fog[1], L.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);

    let draws = 0, tris = 0, inst = 0;
    const cloudScale = 0.018, cloudWind = [0.012, 0.006];
    const bindTex = (unit, tex, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); };

    // 1. Terrain
    let pr = this.prog.terrain;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uViewProj, false, this.camera.viewProj);
    bindTex(0, this.tex.height, pr.u.uHeight);
    bindTex(1, this.tex.moist, pr.u.uMoist);
    bindTex(2, this.tex.river, pr.u.uRiver);
    bindTex(3, this.tex.prov, pr.u.uProv);
    bindTex(4, this.tex.provData, pr.u.uProvData);
    this._p10BindTerrain(pr); // Phase 10
    this._p11BindTerrain(pr); // Phase 11
    this._p12BindTerrain(pr); // Phase 12
    this._p13BindTerrain(pr); // Phase 13
    this._p14BindTerrain(pr); // Phase 14
    this._p15BindTerrain(pr); // Phase 15
    this._p16BindTerrain(pr); // Phase 16
    this._p17BindTerrain(pr); // Phase 17
    this._p18BindTerrain(pr); // Phase 18
    gl.uniform1f(pr.u.uVScale, VSCALE);
    gl.uniform3fv(pr.u.uSunDir, sunDir);
    gl.uniform3fv(pr.u.uSunColor, L.sun);
    gl.uniform3fv(pr.u.uSkyColor, L.sky);
    gl.uniform3fv(pr.u.uGroundColor, L.ground);
    gl.uniform3fv(pr.u.uFogColor, L.fog);
    gl.uniform1f(pr.u.uFogDensity, L.fogDensity);
    gl.uniform3fv(pr.u.uCamPos, this.camera.eye);
    gl.uniform1f(pr.u.uTime, this.animTime);
    gl.uniform1i(pr.u.uOverlay, overlayIdx);
    gl.uniform1i(pr.u.uHoverProv, this.hoverProv);
    gl.uniform1i(pr.u.uSelProv, this.selProv);
    gl.uniform1f(pr.u.uCloudAmount, L.clouds);
    gl.uniform1f(pr.u.uCloudScale, cloudScale);
    gl.uniform2fv(pr.u.uCloudWind, cloudWind);
    gl.uniform3fv(pr.u.uTint, L.tint);
    gl.uniform1f(pr.u.uBorderStrength, (this.lightingMood === "presentation" ? 1.5 : 1.0) * (this._p20Vis().borders ? 1.0 : 0.0)); // Phase 20
    gl.uniform1f(pr.u.uAtlasMode, this.atlasMode ? 1.0 : 0.0); // Phase 9
    gl.uniform1f(pr.u.uSeaLevel, SEA_Y);
    gl.uniform1f(pr.u.uSeason, this.seasonValue);
    gl.uniform1f(pr.u.uCloudShadowStrength, Q.cloudShadow);
    gl.uniform1f(pr.u.uAOStrength, Q.ao);
    gl.uniform1i(pr.u.uSelRealm, this._selRealm());
    gl.uniform1i(pr.u.uNationHighlight, this.nationHighlight ? 1 : 0);
    gl.uniform1i(pr.u.uCrisisEnabled, this.crisisEnabled ? 1 : 0);
    this._bindWeather(pr); // Phase 7
    // Phase 3
    const sl = this.getSnowline();
    const winterW = sl.winter;
    const cloudLayer = this.cloudsEnabled ? QUALITY_PHASE3[this.quality].cloudLayer : 0;
    gl.uniform1f(pr.u.uSnowlineH, sl.height);
    gl.uniform1f(pr.u.uWinterSnow, winterW);
    gl.uniform1f(pr.u.uSnowCover, overlayIdx === 0 ? 1.0 : 0.85);
    gl.uniform1f(pr.u.uLayerCloud, cloudLayer * 0.8);
    this._buildFx();
    const fxList = [];
    if (this.battlesVisible) {
      for (const sg of this.sieges) { if (fxList.length < FX_MAX) fxList.push([sg.x, sg.z, 0, sg.intensity]); }
      for (const nb of this.navalBattles) { if (fxList.length < FX_MAX) fxList.push([nb.x, nb.z, 1, nb.intensity]); }
    }
    gl.uniform1i(pr.u.uFxCount, fxList.length);
    if (fxList.length) gl.uniform4fv(pr.u.uFx, new Float32Array(fxList.flat()));
    gl.uniform1f(pr.u.uFxScale, 1.0);
    const brushOn = this.brush.active && this.brushHit;
    gl.uniform1i(pr.u.uBrushActive, brushOn ? 1 : 0);
    if (brushOn) {
      gl.uniform3f(pr.u.uBrush, this.brushHit.x, this.brushHit.z, this.brush.radius);
      gl.uniform3fv(pr.u.uBrushColor, BRUSH_COLORS[this.brush.tool] || BRUSH_COLORS.raise);
    }
    gl.uniform1f(pr.u.uMoodSat, L.sat ?? 1.0);
    gl.uniform1f(pr.u.uSkirtDepth, -16.0);
    gl.uniform3fv(pr.u.uDeepColor, L.deep);
    gl.bindVertexArray(this.terrainVAO);
    gl.drawElements(gl.TRIANGLES, this.terrainIndexCount, gl.UNSIGNED_INT, 0);
    draws++; tris += this.terrainIndexCount / 3;

    // 2. Strassen
    const rp0 = (g, prog, pd) => { g.useProgram(prog.p); g.uniform1f(prog.u.uPulseDetail, pd); g.uniform1f(prog.u.uPulseGain, 1.0); };
    const drawRibbon = (rb, mode, color, opacity) => {
      if (!rb || !rb.count) return;
      const rp = this.prog.ribbon;
      gl.useProgram(rp.p);
      gl.uniformMatrix4fv(rp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform1i(rp.u.uMode, mode);
      gl.uniform1f(rp.u.uTime, this.animTime);
      gl.uniform3fv(rp.u.uColor, color);
      gl.uniform1f(rp.u.uOpacity, opacity);
      gl.uniform3fv(rp.u.uFogColor, L.fog);
      gl.uniform3fv(rp.u.uCamPos, this.camera.eye);
      gl.uniform1f(rp.u.uFogDensity, L.fogDensity);
      gl.bindVertexArray(rb.vao);
      gl.drawArrays(gl.TRIANGLES, 0, rb.count);
      draws++; tris += rb.count / 3;
    };
    const roadOpacity = this.overlay === "trade" ? 0.30 : 0.90;
    gl.enable(gl.POLYGON_OFFSET_FILL);
    drawRibbon(this.ribbons.roads, 0, this.epoch === "modern" ? [0.30, 0.30, 0.32] : [0.56, 0.45, 0.31], roadOpacity);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    { const r8 = this._drawInfrastructureP8(L); draws += r8.draws; tris += r8.tris; } // Phase 8

    // 3. Instanzen (Land)
    const ip = this.prog.inst;
    gl.useProgram(ip.p);
    gl.uniformMatrix4fv(ip.u.uViewProj, false, this.camera.viewProj);
    gl.uniform1f(ip.u.uTime, this.animTime);
    gl.uniform3fv(ip.u.uSunDir, sunDir);
    gl.uniform3fv(ip.u.uSunColor, L.sun);
    gl.uniform3fv(ip.u.uSkyColor, L.sky);
    gl.uniform3fv(ip.u.uGroundColor, L.ground);
    gl.uniform3fv(ip.u.uFogColor, L.fog);
    gl.uniform1f(ip.u.uFogDensity, L.fogDensity);
    gl.uniform3fv(ip.u.uCamPos, this.camera.eye);
    gl.uniform3fv(ip.u.uWallColor, L.wall);
    gl.uniform3fv(ip.u.uRoofColor, L.roof);
    gl.uniform3fv(ip.u.uAccentColor, L.accent);
    gl.uniform1f(ip.u.uCityGlow, L.glow);
    gl.uniform1i(ip.u.uOverlay, overlayIdx);
    const drawMesh6 = (name) => {
      const m = this.p6Meshes[name];
      if (!m || !m.instances) return;
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, m.instances);
      draws++; tris += m.triangles * m.instances; inst += m.instances;
      this._p20Count.nonSettlement += m.instances;
    };
    const drawMesh = (name) => {
      const m = this.meshes[name];
      if (!m || !m.instances) return;
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, m.instances);
      draws++; tris += m.triangles * m.instances; inst += m.instances;
      if (name !== "soldier" && name !== "banner") this._p20Count.nonSettlement += m.instances;
    };
    if (this._p20Vis().settlements) { const r19 = this._drawSettlementsP19(L, sunDir, overlayIdx); draws += r19.draws; tris += r19.tris; inst += r19.inst; this._p20Count.settlement += r19.inst; } // Phase 19
    for (const n of ["warehouse", "cart"]) drawMesh(n);
    if (this._p20Vis().armies) {
      for (const n of ["soldier", "banner"]) drawMesh(n);
      this._p20Count.banners += (this.meshes.banner && this.meshes.banner.instances) || 0;
      this._p20Count.nonSettlement += ((this.meshes.banner && this.meshes.banner.instances) || 0) + ((this.meshes.soldier && this.meshes.soldier.instances) || 0);
    }
    this._p6Init();
    for (const n of ["dockWarehouse", "dockChimney", "containerStack"]) drawMesh6(n);
    { const r7 = this._drawMonumentsP7(ip); draws += r7.draws; tris += r7.tris; inst += r7.inst; this._p20Count.nonSettlement += r7.inst; } // Phase 7
    { const r8 = this._drawPhase8Instances(ip, L, sunDir); draws += r8.draws; tris += r8.tris; inst += r8.inst; this._p20Count.nonSettlement += r8.inst; } // Phase 8
    { const r9 = this._drawGarrisonsP9(ip); draws += r9.draws; tris += r9.tris; inst += r9.inst; } // Phase 9

    // 3b. Armee-Formationssockel (Phase 2)
    if (this.ribbons.armyBase && this.ribbons.armyBase.count && this._p20Vis().armies) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      drawRibbon(this.ribbons.armyBase, 4, [0.95, 0.72, 0.30], 0.42); // Phase 20: dezentere Opazitaet
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.disable(gl.BLEND);
    }

    // 4. Meer
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    pr = this.prog.ocean;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uViewProj, false, this.camera.viewProj);
    gl.uniform1f(pr.u.uPlaneY, SEA_Y);
    bindTex(0, this.tex.height, pr.u.uHeight);
    gl.uniform3fv(pr.u.uSunDir, sunDir);
    gl.uniform3fv(pr.u.uSunColor, L.sun);
    gl.uniform3fv(pr.u.uSkyColor, L.sky);
    gl.uniform3fv(pr.u.uFogColor, L.fog);
    gl.uniform1f(pr.u.uFogDensity, L.fogDensity);
    gl.uniform3fv(pr.u.uCamPos, this.camera.eye);
    gl.uniform1f(pr.u.uTime, this.animTime);
    gl.uniform1i(pr.u.uOverlay, overlayIdx);
    gl.uniform1f(pr.u.uCloudAmount, L.clouds);
    gl.uniform1f(pr.u.uCloudScale, cloudScale);
    gl.uniform2fv(pr.u.uCloudWind, cloudWind);
    gl.uniform3fv(pr.u.uTint, L.tint);
    gl.uniform3fv(pr.u.uDeepColor, L.deep);
    gl.uniform3fv(pr.u.uShallowColor, L.shallow);
    gl.uniform1f(pr.u.uWaterDetail, this.lightingMood === "presentation" ? Q.waterDetail * 0.3 : Q.waterDetail);
    gl.uniform1f(pr.u.uCloudShadowStrength, Q.cloudShadow);
    gl.uniform1f(pr.u.uSeason, this.seasonValue);
    this._bindWeather(pr); // Phase 7
    gl.uniform1f(pr.u.uMoodSat, L.sat ?? 1.0);
    gl.bindVertexArray(this.oceanVAO);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    draws++; tris += 2;
    gl.depthMask(true);

    // 5. Stege + Schiffe + Kielwasser
    gl.depthMask(false);
    rp0(gl, this.prog.ribbon, Q.pulseDetail);
    drawRibbon(this.ribbons.wakes, 2, [1, 1, 1], 0.85);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(ip.p);
    drawMesh("pier");
    for (const n of ["stoneQuay", "steelDock", "pharos", "harborTower", "harborCrane", "gantry"]) drawMesh6(n);
    drawMesh("ship");
    drawMesh6("convoy");
    if (this.p6Wakes && this.p6Wakes.count) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      rp0(gl, this.prog.ribbon, Q.pulseDetail);
      drawRibbon(this.p6Wakes, 2, [1, 1, 1], 0.85);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 6. Handelsrouten (Polish c: starker additiver Glow im Trade-Layer; Phase 2: auch in anderen Layern dezent sichtbar)
    const tradeFull = this.overlay === "trade" || this.tradePulses === "full";
    if ((this.tradePulses !== "off" || this.overlay === "trade") && this._p20Vis().tradeRoutes) {
      const rp = this.prog.ribbon;
      gl.useProgram(rp.p);
      gl.uniform1f(rp.u.uPulseDetail, Q.pulseDetail);
      gl.uniform1f(rp.u.uPulseGain, tradeFull ? 1.0 : 0.8);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      // In der Nähe (Stadt-/Hafenebene) werden die Bänder sehr breit: dezente Pulse dort weiter zurücknehmen
      const nearFade = tradeFull ? 1.0 : Math.min(1.0, Math.max(0.28, this.camera.dist / 260));
      const overviewDamp20 = (!tradeFull && this.camera.dist >= 135) ? 0.55 : 1.0; // Phase 20: im Ueberblick sanft abgedaempft
      const base = (tradeFull ? 1.0 : Q.tradeBase * 0.62 * nearFade) * overviewDamp20;
      const landBase = (tradeFull ? 0.96 : Q.tradeBase * 0.58 * nearFade) * overviewDamp20;
      drawRibbon(this.ribbons.tradeSea, 1, tradeFull ? [1.0, 0.76, 0.28] : [1.0, 0.80, 0.42], base);
      drawRibbon(this.ribbons.tradeLand, 3, tradeFull ? [0.42, 0.90, 1.0] : [1.0, 0.66, 0.24], landBase);
      gl.depthMask(true);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.BLEND);
    }

    { if (this._p20ThematicVisible(11)) {  const m11 = this._drawPhase11(L); draws += m11.draws; tris += m11.tris; inst += m11.inst;  this._p20Count.thematic += m11.inst; this._p20Count.nonSettlement += m11.inst; this._p20Count.layers.push('phase11'); } } // Phase 11: Seehandelsrouten & Haefen
    { if (this._p20ThematicVisible(12)) {  this._p12SunDir = sunDir; const m12 = this._drawPhase12(L); draws += m12.draws; tris += m12.tris; inst += m12.inst;  this._p20Count.thematic += m12.inst; this._p20Count.nonSettlement += m12.inst; this._p20Count.layers.push('phase12'); } } // Phase 12: Demografie
    { if (this._p20ThematicVisible(13)) {  this._p13SunDir = sunDir; const m13 = this._drawPhase13(L); draws += m13.draws; tris += m13.tris; inst += m13.inst;  this._p20Count.thematic += m13.inst; this._p20Count.nonSettlement += m13.inst; this._p20Count.layers.push('phase13'); } } // Phase 13: Energie
    { if (this._p20ThematicVisible(14)) {  const m14 = this._drawPhase14(L); draws += m14.draws; tris += m14.tris; inst += m14.inst;  this._p20Count.thematic += m14.inst; this._p20Count.nonSettlement += m14.inst; this._p20Count.layers.push('phase14'); } } // Phase 14: Krise
    { if (this._p20ThematicVisible(15)) {  const m15 = this._drawPhase15(L); draws += m15.draws; tris += m15.tris; inst += m15.inst;  this._p20Count.thematic += m15.inst; this._p20Count.nonSettlement += m15.inst; this._p20Count.layers.push('phase15'); } } // Phase 15: Intel
    { if (this._p20ThematicVisible(16)) {  const m16 = this._drawPhase16(L); draws += m16.draws; tris += m16.tris; inst += m16.inst;  this._p20Count.thematic += m16.inst; this._p20Count.nonSettlement += m16.inst; this._p20Count.layers.push('phase16'); } } // Phase 16: Gesundheit
    { if (this._p20ThematicVisible(17)) {  const m17 = this._drawPhase17(L); draws += m17.draws; tris += m17.tris; inst += m17.inst;  this._p20Count.thematic += m17.inst; this._p20Count.nonSettlement += m17.inst; this._p20Count.layers.push('phase17'); } } // Phase 17: Justiz
    { if (this._p20ThematicVisible(18)) {  const m18 = this._drawPhase18(L); draws += m18.draws; tris += m18.tris; inst += m18.inst;  this._p20Count.thematic += m18.inst; this._p20Count.nonSettlement += m18.inst; this._p20Count.layers.push('phase18'); } } // Phase 18: Wissenschaft

    // 6a. Phase 4: animierte 3D-Handelsfluss-Boegen
    {
      const fd = this._p20Vis().tradeRoutes ? this._drawTradeFlowArcs(L, Q) : 0;
      if (fd) { draws += fd; tris += this.flowRibbon.count / 3; }
    }
    { const p9 = this._drawPhase9Ribbons(L, 1); draws += p9.draws; tris += p9.tris; } // Phase 9: Pakt-Boegen

    // 6b. Phase 3: Effekt-Sprites fuer Belagerung und Seeschlacht
    if (this._fxN > 0) {
      const fp = this.prog.fx;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(fp.p);
      gl.uniformMatrix4fv(fp.u.uViewProj, false, this.camera.viewProj);
      const eye = this.camera.eye, tg = this.camera.target;
      let rx = -(eye[2] - tg.z), rz = eye[0] - tg.x;
      const rl = Math.hypot(rx, rz) || 1;
      gl.uniform3f(fp.u.uCamRight, rx / rl, 0, rz / rl);
      gl.uniform1f(fp.u.uTime, this.animTime);
      gl.bindVertexArray(this.fxVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.fxInst);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this._fxData.subarray(0, this._fxN * 8));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this._fxN);
      draws++; tris += 2 * this._fxN; inst += this._fxN;
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 6c. Phase 3: driftende Wolkenschicht ueber der Insel
    if (cloudLayer > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      pr = this.prog.cloudLayer;
      gl.useProgram(pr.p);
      gl.uniformMatrix4fv(pr.u.uViewProj, false, this.camera.viewProj);
      gl.uniform1f(pr.u.uPlaneY, 36.0);
      gl.uniform1f(pr.u.uTime, this.animTime);
      gl.uniform1f(pr.u.uStrength, cloudLayer);
      gl.uniform3fv(pr.u.uSunColor, L.sun);
      gl.uniform3fv(pr.u.uSunDir, sunDir);
      gl.uniform3fv(pr.u.uCamPos, this.camera.eye);
      gl.uniform3fv(pr.u.uFogColor, L.fog);
      gl.bindVertexArray(this.cloudVAO);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      draws++; tris += 2;
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 7. Hohe Wolkenschicht am Horizont
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    pr = this.prog.cloud;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uViewProj, false, this.camera.viewProj);
    gl.uniform1f(pr.u.uPlaneY, 34.0);
    gl.uniform1f(pr.u.uTime, this.animTime);
    gl.uniform1f(pr.u.uCloudAmount, L.clouds);
    gl.uniform1f(pr.u.uCloudScale, cloudScale);
    gl.uniform2fv(pr.u.uCloudWind, cloudWind);
    gl.uniform3fv(pr.u.uSunColor, L.sun);
    gl.bindVertexArray(this.cloudVAO);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    draws++; tris += 2;
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);

    // 8. Phase 5: Blockade-Sperrzonen, Frontlinien/Nachschub, Migrationsstrom-Pfeile (ueber allem, damit klar lesbar)
    if (this._p5WorldDirty) { this._p5WorldDirty = false; this._rebuildPhase5(); }
    {
      const sd = this._drawPhase5(L);
      draws += sd[0]; tris += sd[1];
    }
    { const f9 = this._drawPhase9Ribbons(L, 0); draws += f9.draws; tris += f9.tris; } // Phase 9: Kriegsfronten

    const cpuMs = performance.now() - t0;
    this._frameTimes.push(dt * 1000);
    if (this._frameTimes.length > 60) this._frameTimes.shift();
    const avg = this._frameTimes.reduce((a, b) => a + b, 0) / this._frameTimes.length;
    this.stats.frameMs = avg;
    this.stats.fps = avg > 0 ? 1000 / avg : 0;
    this.stats.cpuMs = cpuMs;
    this.stats.drawCalls = draws;
    this.stats.triangles = tris;
    this.stats.instances = inst;
    this.stats.frames++;
    if (this.onStats && this.stats.frames % 15 === 0) this.onStats(this.getStats());
    if (this.onFrame) this.onFrame(this);
  }

  checkErrors() {
    const gl = this.gl;
    const errs = [];
    let e;
    while ((e = gl.getError()) !== gl.NO_ERROR) errs.push(e);
    return errs;
  }


  // ------------------------------------------------ Phase 4 API
  /** 3D-Handelsfluss-Boegen setzen. flows: [{ fromProv, toProv, value, goodId, seaRoute, fromNation?, toNation? }], opts: { highlightNationId } */
  setTradeFlows(flows, opts = {}) {
    if (flows === null || flows === undefined) flows = [];
    if (!Array.isArray(flows)) flows = [];
    this.tradeFlows = flows.slice(0, FLOW_MAX).map((f) => ({ ...f }));
    if (opts && opts.highlightNationId !== undefined) {
      const h = opts.highlightNationId;
      this.tradeFlowHighlight = h === null || h === undefined || h === "" ? null : +h;
    }
    if (this.tradeFlows.length && this._tradeFlowsAutoShow) this.showTradeFlows = true;
    this._tradeFlowsAutoShow = false;
    this._buildTradeFlowArcs();
    return this;
  }

  getTradeFlows() {
    return { flows: this.tradeFlows.map((f) => ({ ...f })), highlightNationId: this.tradeFlowHighlight, visible: this.showTradeFlows, arcs: this.tradeFlowArcs.length };
  }

  setShowTradeFlows(enabled) {
    this.showTradeFlows = !!enabled;
    this._tradeFlowsAutoShow = false;
    return this;
  }

  getShowTradeFlows() { return this.showTradeFlows; }

  _provAnchor(id) {
    const w = this.world;
    if (!w || id === null || id === undefined) return null;
    id = +id;
    const p = w.provinces[id];
    if (!p) return null;
    const city = (w.cities || []).find((c) => c.province === id);
    if (city) return { x: city.x, z: city.z, realm: p.realm };
    const x = p.centroid ? p.centroid[0] : (p.cx !== undefined ? p.cx - 127.5 : 0);
    const z = p.centroid ? p.centroid[1] : (p.cy !== undefined ? p.cy - 127.5 : 0);
    return { x, z, realm: p.realm };
  }

  _buildTradeFlowArcs() {
    const gl = this.gl;
    this.tradeFlowArcs = [];
    const out = [];
    const w = this.world;
    if (w && this.tradeFlows.length) {
      const vals = this.tradeFlows.map((f) => Math.max(0, +f.value || 0));
      const vmax = Math.max(1e-6, ...vals);
      const hlN = this.tradeFlowHighlight;
      this.tradeFlows.forEach((f, fi) => {
        const a = this._provAnchor(f.fromProv ?? f.from), b = this._provAnchor(f.toProv ?? f.to);
        if (!a || !b) return;
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.5) return;
        const sea = !!(f.seaRoute === true || f.seaRoute === 1 || f.seaRoute === "sea");
        const vn = Math.sqrt(Math.min(1, vals[fi] / vmax));
        const width = (sea ? 0.9 : 0.75) + vn * (sea ? 1.9 : 1.6);
        const fromN = f.fromNation !== undefined ? +f.fromNation : a.realm;
        const toN = f.toNation !== undefined ? +f.toNation : b.realm;
        const hl = hlN === null ? 0 : (fromN === hlN || toN === hlN ? 1 : -1);
        const apex = clamp(len * (sea ? 0.20 : 0.16), 3.0, sea ? 26 : 20) * (0.85 + 0.3 * vn);
        const y0 = Math.max(SEA_Y, this.heightAt(a.x, a.z)) + 0.9;
        const y1 = Math.max(SEA_Y, this.heightAt(b.x, b.z)) + 0.9;
        const n = Math.max(10, Math.min(48, Math.ceil(len / 2.2)));
        const nx = -dz / len, nz = dx / len;
        const rows = [];
        for (let k = 0; k <= n; k++) {
          const t = k / n;
          const x = a.x + dx * t, z = a.z + dz * t;
          let y = y0 + (y1 - y0) * t + 4 * apex * t * (1 - t);
          if (!sea) y = Math.max(y, this.heightAt(x, z) + 1.1);
          else y = Math.max(y, SEA_Y + 0.5);
          const hw = width * 0.5 * (0.75 + 0.25 * Math.sin(t * Math.PI));
          rows.push([x + nx * hw, y, z + nz * hw, -1, x - nx * hw, y, z - nz * hw, 1]);
        }
        const kind = sea ? 1 : 0;
        for (let k = 0; k < n; k++) {
          const t0 = k / n, t1 = (k + 1) / n;
          const r0 = rows[k], r1 = rows[k + 1];
          const L0 = [r0[0], r0[1], r0[2], r0[3], t0, kind, hl], R0 = [r0[4], r0[5], r0[6], r0[7], t0, kind, hl];
          const L1 = [r1[0], r1[1], r1[2], r1[3], t1, kind, hl], R1 = [r1[4], r1[5], r1[6], r1[7], t1, kind, hl];
          out.push(...L0, ...R0, ...L1, ...R0, ...R1, ...L1);
        }
        this.tradeFlowArcs.push({ index: fi, fromProv: f.fromProv ?? f.from, toProv: f.toProv ?? f.to, sea, value: vals[fi], width, apex, highlight: hl, from: [a.x, y0, a.z], to: [b.x, y1, b.z] });
      });
    }
    const verts = new Float32Array(out);
    if (!this.flowRibbon) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = this._buffer(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
      gl.bindVertexArray(null);
      this.flowRibbon = { vao, buf, count: 0 };
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.flowRibbon.buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    }
    this.flowRibbon.count = verts.length / 7;
  }

  _drawTradeFlowArcs(L, Q) {
    const rb = this.flowRibbon;
    if (!this.showTradeFlows || !rb || !rb.count) return 0;
    const gl = this.gl, fp = this.prog.flow;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.useProgram(fp.p);
    gl.uniformMatrix4fv(fp.u.uViewProj, false, this.camera.viewProj);
    gl.uniform1f(fp.u.uTime, this.animTime);
    gl.uniform1f(fp.u.uOpacity, 0.55 + 0.45 * Q.pulseDetail);
    gl.uniform3fv(fp.u.uFogColor, L.fog);
    gl.uniform3fv(fp.u.uCamPos, this.camera.eye);
    gl.uniform1f(fp.u.uFogDensity, L.fogDensity);
    gl.bindVertexArray(rb.vao);
    gl.drawArrays(gl.TRIANGLES, 0, rb.count);
    gl.depthMask(true);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.BLEND);
    return 1;
  }

  /** Lichtstimmung: 'day' (Standard, unveraendert) | 'golden' | 'dusk' | 'atlas' */
  setLightingMood(mood) {
    const k = mood === null || mood === undefined ? "day" : String(mood).toLowerCase();
    this.lightingMood = MOOD_ALIASES[k] || "day";
    return this;
  }

  getLightingMood() { return this.lightingMood; }

  /** Effektive Beleuchtung = Epoche x Lichtstimmung (day liefert exakt die Epochenwerte). */
  _moodLighting(ep, sunCfg) {
    const m = this.lightingMood;
    const L = {
      sunAz: sunCfg.az, sunEl: sunCfg.el, sun: ep.sun, sky: ep.sky, ground: ep.ground, fog: ep.fog, fogDensity: ep.fogDensity,
      tint: ep.tint, clouds: ep.clouds, deep: ep.deep, shallow: ep.shallow, wall: ep.wall, roof: ep.roof, accent: ep.accent, glow: 0,
    };
    const c = MOOD_CFG[m];
    if (!c) return L;
    if (c.elSet !== undefined) L.sunEl = this.sunOverride ? sunCfg.el : c.elSet;
    else L.sunEl = clamp(sunCfg.el * c.elMul + c.elAdd, 5, 88);
    if (c.azAdd && !this.sunOverride) L.sunAz = sunCfg.az + c.azAdd;
    if (c.sunSet) {
      L.sun = c.sunSet; L.sky = c.skySet; L.ground = c.groundSet; L.fog = c.fogSet; L.tint = c.tintSet;
      if (m === "presentation") { L.deep = [0.05, 0.12, 0.22]; L.shallow = [0.12, 0.40, 0.50]; L.clouds = ep.clouds * 0.35; }
      else { L.deep = mul3(ep.deep, [1.3, 1.3, 1.3]); L.shallow = mul3(ep.shallow, [1.15, 1.15, 1.15]); }
    } else {
      L.sun = mul3(ep.sun, c.sunMul); L.sky = mul3(ep.sky, c.skyMul); L.ground = mul3(ep.ground, c.groundMul);
      L.fog = mul3(ep.fog, c.fogMul); L.tint = mul3(ep.tint, c.tintMul);
      L.deep = mul3(ep.deep, c.deepMul); L.shallow = mul3(ep.shallow, c.shallowMul);
    }
    L.fogDensity = ep.fogDensity * c.fogDen;
    if (m === "dusk") { L.accent = [1.0, 0.78, 0.42]; }
    L.glow = c.glow;
    L.sat = c.sat;
    return L;
  }

  /** Kamera-Lesezeichen (plain JSON): { target: [x, y, z], yaw, pitch, distance } (yaw/pitch in Grad). */
  getCameraState() {
    const c = this.camera;
    const r = (v) => Math.round(v * 1000) / 1000;
    return { target: [r(c.target.x), r(c.targetY), r(c.target.z)], yaw: r(c.yaw * 180 / Math.PI), pitch: r(c.pitch * 180 / Math.PI), distance: r(c.dist) };
  }

  /**
   * Fly-To zu einem Lesezeichen. durationOrOpts: Zahl (ms, Standard 450) oder { durationMs, immediate }.
   * durationMs 0 oder immediate true = sofort. Bricht bei Nutzer-Eingabe (Ziehen, Rad, WASD) ab.
   */
  setCameraState(state, durationOrOpts = 450) {
    if (!state || typeof state !== "object") return this;
    let dur = 450, immediate = false;
    if (typeof durationOrOpts === "number") dur = durationOrOpts;
    else if (durationOrOpts && typeof durationOrOpts === "object") {
      if (durationOrOpts.durationMs !== undefined) dur = +durationOrOpts.durationMs;
      immediate = !!durationOrOpts.immediate;
    }
    if (!(dur > 0)) immediate = true;
    const cam = this.camera;
    const st = {};
    if (Array.isArray(state.target)) { st.targetX = +state.target[0]; st.targetZ = +state.target[2]; }
    if (state.targetX !== undefined) st.targetX = +state.targetX;
    if (state.targetZ !== undefined) st.targetZ = +state.targetZ;
    if (state.distance !== undefined) st.distance = +state.distance;
    if (state.yaw !== undefined) st.yaw = +state.yaw;
    if (state.pitch !== undefined) st.pitch = +state.pitch;
    for (const k of Object.keys(st)) if (!isFinite(st[k])) delete st[k];
    cam.anim = null;
    this._fly = null;
    if (immediate) { cam.setState(st, true); return this; }
    const from = { x: cam.target.x, z: cam.target.z, dist: cam.dist, yaw: cam.yaw, pitch: cam.pitch };
    cam.setState(st, false);
    const g = cam.goal;
    let dyaw = g.yaw - from.yaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    this._fly = { from, to: { x: g.x, z: g.z, dist: g.dist, yaw: from.yaw + dyaw, pitch: g.pitch }, t0: performance.now(), dur };
    cam.goal.x = from.x; cam.goal.z = from.z; cam.goal.dist = from.dist; cam.goal.yaw = from.yaw; cam.goal.pitch = from.pitch;
    return this;
  }

  isCameraFlying() { return !!this._fly; }

  _cancelFly() {
    if (!this._fly) return;
    this._fly = null;
    const c = this.camera;
    c.goal.x = c.target.x; c.goal.z = c.target.z; c.goal.dist = c.dist; c.goal.yaw = c.yaw; c.goal.pitch = c.pitch;
  }

  _updateFly() {
    const F = this._fly;
    if (!F) return;
    const c = this.camera;
    const u = Math.min(1, (performance.now() - F.t0) / F.dur);
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; // ease-in-out kubisch
    c.target.x = F.from.x + (F.to.x - F.from.x) * e;
    c.target.z = F.from.z + (F.to.z - F.from.z) * e;
    c.dist = Math.exp(Math.log(F.from.dist) + (Math.log(F.to.dist) - Math.log(F.from.dist)) * e);
    c.yaw = F.from.yaw + (F.to.yaw - F.from.yaw) * e;
    c.pitch = F.from.pitch + (F.to.pitch - F.from.pitch) * e;
    c.goal.x = c.target.x; c.goal.z = c.target.z; c.goal.dist = c.dist; c.goal.yaw = c.yaw; c.goal.pitch = c.pitch;
    if (u >= 1) {
      this._fly = null;
      c.goal.x = F.to.x; c.goal.z = F.to.z; c.goal.dist = F.to.dist; c.goal.yaw = F.to.yaw; c.goal.pitch = F.to.pitch;
    }
  }

  /** Abbildung Welt (x, z) -> normierte Uebersicht (u, v) fuer eine Flaeche W x H (seitenverhaeltnis-treu, zentriert). */
  _overviewTransform(W, H, pad = 4) {
    const ext = 128;
    const s = Math.min((W - 2 * pad) / (2 * ext), (H - 2 * pad) / (2 * ext));
    const ox = W / 2, oy = H / 2;
    return { s, ox, oy, ext };
  }

  /** Normierte Minimap-Koordinate (u, v je 0..1) -> Welt { x, z }. */
  overviewToWorld(u, v, opts = {}) {
    const W = opts.width ?? this._ovSize?.w ?? 1, H = opts.height ?? this._ovSize?.h ?? 1;
    const T = this._overviewTransform(W, H, opts.padding ?? 4);
    return { x: (u * W - T.ox) / T.s, z: (v * H - T.oy) / T.s };
  }

  worldToOverview(x, z, opts = {}) {
    const W = opts.width ?? this._ovSize?.w ?? 1, H = opts.height ?? this._ovSize?.h ?? 1;
    const T = this._overviewTransform(W, H, opts.padding ?? 4);
    return { u: (T.ox + x * T.s) / W, v: (T.oy + z * T.s) / H };
  }

  /** Bodenpunkt unter einem NDC-Strahl (Relief-Raymarch, sonst Meeresebene). */
  _groundHitNdc(nx, ny) {
    const ray = this.camera.rayFromNdc(nx, ny);
    let hit = raymarchHeight(ray, (x, z) => Math.max(SEA_Y, this.heightAt(x, z)), { maxT: 4000 });
    if (!hit) hit = rayPlane(ray, SEA_Y);
    return hit;
  }

  /** Sichtbare Bodenflaeche der Kamera als Polygon [[x, z], ...] (Ecken: unten links, unten rechts, oben rechts, oben links). */
  getCameraFootprint() {
    if (!this.world) return [];
    const pts = [];
    for (const [nx, ny] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const h = this._groundHitNdc(nx, ny);
      if (h) pts.push([h.x ?? h[0], h.z ?? h[2]]);
      else {
        // Strahl trifft den Himmel: weit entfernten Punkt auf der Strahlrichtung in XZ verwenden
        const ray = this.camera.rayFromNdc(nx, ny);
        const d = ray.dir;
        const o = ray.origin;
        const l = Math.hypot(d[0], d[2]) || 1;
        pts.push([o[0] + d[0] / l * 260, o[2] + d[2] / l * 260]);
      }
    }
    return pts;
  }

  /**
   * Zeichnet die 2D-Uebersicht in ein <canvas> (oder 2D-Kontext). Kein zweiter WebGL-Kontext.
   * opts: { mode: 'auto'|'politics'|'terrain', colors, cities = true, tradeFlows = true, viewport = true, borders = true, padding = 4 }
   */
  renderOverviewCanvas(canvasOrCtx, opts = {}) {
    if (!canvasOrCtx || !this.world) return null;
    const isCtx = typeof canvasOrCtx.getImageData === "function" && !!canvasOrCtx.canvas;
    const cv = isCtx ? canvasOrCtx.canvas : canvasOrCtx;
    const ctx = isCtx ? canvasOrCtx : cv.getContext("2d");
    if (!ctx) return null;
    const W = cv.width, H = cv.height;
    this._ovSize = { w: W, h: H };
    const w = this.world;
    const pad = opts.padding ?? 4;
    const T = this._overviewTransform(W, H, pad);
    const mode = opts.mode && opts.mode !== "auto" ? opts.mode : (this.overlay === "terrain" ? "terrain" : "politics");
    // Basisbild in Kartenaufloesung (1 Pixel = 1 Heightmap-Zelle), gecacht bis sich Welt/Besitz/Modus aendern
    const key = mode + "|" + (this._provRevision || 0);
    if (!this._ovCache || this._ovCache.world !== w || this._ovCache.key !== key || this._ovCache.hm !== w.heightmap) {
      const off = (typeof OffscreenCanvas !== "undefined") ? new OffscreenCanvas(N, N) : Object.assign(document.createElement("canvas"), { width: N, height: N });
      const octx = off.getContext("2d");
      const img = octx.createImageData(N, N);
      const d = img.data;
      const hm = w.heightmap, ids = w.provinceIds;
      const realmCols = (w.realms || []).map((r) => rgbArrToFloat(r.color));
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const k = j * N + i, o = k * 4;
        const h = hm[k];
        if (h <= 0) {
          const depth = clamp(-h / 14, 0, 1);
          d[o] = 18 - depth * 10; d[o + 1] = 52 - depth * 30; d[o + 2] = 84 - depth * 44;
        } else {
          const pid = ids[k];
          const p = pid !== 0xffff ? w.provinces[pid] : null;
          let r, g, b;
          if (mode === "terrain" || !p) {
            const m = w.moisture ? w.moisture[k] : 0.5;
            if (h < 0.6) { r = 214; g = 196; b = 140; }
            else if (h > 13) { r = 236; g = 236; b = 238; }
            else if (h > 8) { r = 140; g = 128; b = 112; }
            else { r = 96 + (1 - m) * 70; g = 140 + m * 20; b = 70 + (1 - m) * 20; }
          } else {
            const c = realmCols[p.realm] || [0.5, 0.5, 0.5];
            const shade = 0.72 + 0.28 * clamp(h / 12, 0, 1);
            r = c[0] * 255 * shade; g = c[1] * 255 * shade; b = c[2] * 255 * shade;
          }
          // Schummerung aus dem Hoehengradienten
          const hl = hm[j * N + Math.max(0, i - 1)], hr = hm[j * N + Math.min(N - 1, i + 1)];
          const hu = hm[Math.max(0, j - 1) * N + i], hd = hm[Math.min(N - 1, j + 1) * N + i];
          const sh = clamp(1 + ((hl - hr) + (hu - hd)) * 0.08, 0.62, 1.35);
          r *= sh; g *= sh; b *= sh;
          if (opts.borders !== false && p) {
            const nb = [ids[j * N + Math.min(N - 1, i + 1)], ids[Math.min(N - 1, j + 1) * N + i]];
            if (nb.some((q) => q !== pid && q !== 0xffff && w.provinces[q] && w.provinces[q].realm !== p.realm)) { r *= 0.45; g *= 0.45; b *= 0.45; }
            else if (nb.some((q) => q !== pid)) { r *= 0.8; g *= 0.8; b *= 0.8; }
          }
          d[o] = r; d[o + 1] = g; d[o + 2] = b;
        }
        d[o + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      this._ovCache = { world: w, key, hm, canvas: off };
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#07111d";
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const size = 2 * T.ext * T.s;
    ctx.drawImage(this._ovCache.canvas, T.ox - T.ext * T.s, T.oy - T.ext * T.s, size, size);
    const px = (x) => T.ox + x * T.s, py = (z) => T.oy + z * T.s;
    // Handelsfluss-Boegen (2D-Projektion, gleiche Farbcodierung wie 3D)
    if (opts.tradeFlows !== false && this.showTradeFlows && this.tradeFlowArcs.length) {
      ctx.lineWidth = 1.2;
      for (const a of this.tradeFlowArcs) {
        const col = a.sea ? "90,220,255" : "255,196,80";
        ctx.strokeStyle = `rgba(${col},${a.highlight < 0 ? 0.18 : 0.85})`;
        ctx.beginPath();
        ctx.moveTo(px(a.from[0]), py(a.from[2]));
        const mx = (a.from[0] + a.to[0]) / 2, mz = (a.from[2] + a.to[2]) / 2;
        const dx = a.to[0] - a.from[0], dz = a.to[2] - a.from[2];
        ctx.quadraticCurveTo(px(mx - dz * 0.18), py(mz + dx * 0.18), px(a.to[0]), py(a.to[2]));
        ctx.stroke();
      }
    }
    if (opts.cities !== false) {
      for (const c of w.cities || []) {
        const rr = c.capital ? 2.6 : 1.6;
        ctx.beginPath();
        ctx.arc(px(c.x), py(c.z), rr, 0, Math.PI * 2);
        ctx.fillStyle = c.capital ? "#ffe6a0" : "#f4efe2";
        ctx.fill();
        ctx.lineWidth = 0.8; ctx.strokeStyle = "rgba(10,14,20,0.85)"; ctx.stroke();
      }
    }
    let footprint = null;
    if (opts.viewport !== false) {
      footprint = this.getCameraFootprint();
      if (footprint.length >= 3) {
        ctx.beginPath();
        footprint.forEach(([x, z], k) => { if (k === 0) ctx.moveTo(px(x), py(z)); else ctx.lineTo(px(x), py(z)); });
        ctx.closePath();
        ctx.fillStyle = "rgba(255, 214, 120, 0.12)";
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = "rgba(255, 214, 120, 0.95)";
        ctx.stroke();
      }
      const tx = px(this.camera.target.x), ty = py(this.camera.target.z);
      ctx.strokeStyle = "rgba(255, 240, 200, 0.95)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(tx - 4, ty); ctx.lineTo(tx + 4, ty); ctx.moveTo(tx, ty - 4); ctx.lineTo(tx, ty + 4); ctx.stroke();
    }
    ctx.restore();
    return { width: W, height: H, mode, scale: T.s, footprint };
  }

  // ------------------------------------------------ Phase 5 API
  /** Provinz-Zellen, Nachbarschaft und Kuestenrichtung einmal je Welt cachen. */
  _p5Cache() {
    const w = this.world;
    if (!w) return null;
    if (this._p5 && this._p5.world === w && this._p5.ids === w.provinceIds) return this._p5;
    const ids = w.provinceIds, P = w.provinces.length;
    const cells = Array.from({ length: P }, () => []);
    for (let k = 0; k < N * N; k++) { const p = ids[k]; if (p !== 0xffff && p < P) cells[p].push(k); }
    this._p5 = { world: w, ids, cells, coast: new Map(), border: new Map() };
    return this._p5;
  }

  _p5Coast(id) {
    const c = this._p5Cache();
    if (!c || !c.cells[id]) return null;
    if (c.coast.has(id)) return c.coast.get(id);
    const ids = c.ids;
    let sx = 0, sz = 0, nx = 0, nz = 0, n = 0, mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
    for (const k of c.cells[id]) {
      const i = k % N, j = (k / N) | 0;
      if (i < mnx) mnx = i; if (i > mxx) mxx = i; if (j < mnz) mnz = j; if (j > mxz) mxz = j;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj;
        const sea = ii < 0 || jj < 0 || ii >= N || jj >= N || ids[jj * N + ii] === 0xffff;
        if (!sea) continue;
        sx += i + 0.5 + di * 0.5; sz += j + 0.5 + dj * 0.5; nx += di; nz += dj; n++;
      }
    }
    let res = null;
    if (n > 0) {
      const cx = sx / n - 128, cz = sz / n - 128;
      let l = Math.hypot(nx, nz);
      if (l < 1e-3) { const a = this._provAnchor(id); nx = a ? cx - a.x : 0; nz = a ? cz - a.z : -1; l = Math.hypot(nx, nz) || 1; }
      nx /= l; nz /= l;
      const ext = Math.max(mxx - mnx, mxz - mnz) + 1;
      res = { coastal: true, coastX: cx, coastZ: cz, nx, nz, coastLen: n, radius: clamp(4.5 + ext * 0.28, 6.0, 13.0) };
    } else {
      const a = this._provAnchor(id);
      res = a ? { coastal: false, coastX: a.x, coastZ: a.z, nx: 0, nz: 0, coastLen: 0, radius: 6 } : null;
    }
    c.coast.set(id, res);
    return res;
  }

  /** Grenzkanten zwischen zwei Provinzen als Segmente [x0, z0, x1, z1] (Weltkoordinaten). */
  _p5Border(a, b) {
    const c = this._p5Cache();
    if (!c || !c.cells[a]) return [];
    const key = a + ":" + b;
    if (c.border.has(key)) return c.border.get(key);
    const ids = c.ids, segs = [];
    for (const k of c.cells[a]) {
      const i = k % N, j = (k / N) | 0;
      if (i + 1 < N && ids[k + 1] === b) segs.push([i + 1 - 128, j - 128, i + 1 - 128, j + 1 - 128]);
      if (i - 1 >= 0 && ids[k - 1] === b) segs.push([i - 128, j - 128, i - 128, j + 1 - 128]);
      if (j + 1 < N && ids[k + N] === b) segs.push([i - 128, j + 1 - 128, i + 1 - 128, j + 1 - 128]);
      if (j - 1 >= 0 && ids[k - N] === b) segs.push([i - 128, j - 128, i + 1 - 128, j - 128]);
    }
    c.border.set(key, segs);
    return segs;
  }

  _p5Upload(key, verts) {
    const gl = this.gl;
    let rb = this.strat[key];
    if (!rb) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = this._buffer(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 44, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 44, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 44, 28);
      gl.bindVertexArray(null);
      rb = this.strat[key] = { vao, buf, count: 0 };
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, rb.buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    }
    rb.count = verts.length / 11;
  }

  _p5Quad(out, p, uv, info) {
    // p: 4 Eckpunkte [x,y,z], uv: 4 x [u,v,c0,c1]
    const idx = [0, 1, 2, 0, 2, 3];
    for (const k of idx) out.push(p[k][0], p[k][1], p[k][2], uv[k][0], uv[k][1], uv[k][2], uv[k][3], info[0], info[1], info[2], info[3]);
  }

  _p5ValidProv(id) {
    if (id === null || id === undefined || id === "") return -1;
    id = +id;
    return this.world && Number.isInteger(id) && id >= 0 && id < this.world.provinces.length ? id : -1;
  }

  /** Blockaden setzen: [{ targetProv, attackerNation, intensity }]. Leeres Array raeumt auf. */
  setBlockades(blockades) {
    const list = Array.isArray(blockades) ? blockades : [];
    this.blockades = list.slice(0, 200).filter((b) => b && typeof b === "object").map((b) => ({ ...b }));
    this._buildBlockades();
    return this;
  }
  getBlockades() { return { blockades: this.blockades.map((b) => ({ ...b })), visible: this.showBlockades, zones: this.blockadeZones.map((z) => ({ ...z })) }; }
  setShowBlockades(enabled) { this.showBlockades = !!enabled; return this; }
  getShowBlockades() { return this.showBlockades; }

  _buildBlockades() {
    const out = [];
    this.blockadeZones = [];
    if (this.world) {
      const perTarget = new Map();
      for (const b of this.blockades) {
        const tp = this._p5ValidProv(b.targetProv ?? b.province ?? b.prov ?? b.target);
        if (tp < 0) continue;
        const co = this._p5Coast(tp);
        if (!co) continue;
        const k = perTarget.get(tp) || 0; perTarget.set(tp, k + 1);
        const inten = clamp(b.intensity === undefined || b.intensity === null || !isFinite(+b.intensity) ? 0.7 : +b.intensity, 0, 1);
        const R = co.radius * (0.85 + 0.3 * inten) * (co.coastal ? 1 : 0.8);
        const off = (co.coastal ? R * 0.62 + 1.5 : 0) + k * R * 1.2;
        // seitlicher Versatz entlang der Kueste bei Mehrfach-Blockade derselben Provinz
        const tx = -co.nz, tz = co.nx;
        const cx = co.coastX + co.nx * off + tx * k * R * 0.9, cz = co.coastZ + co.nz * off + tz * k * R * 0.9;
        const y = SEA_Y + 0.22;
        const q = R * 1.02;
        const p = [[cx - q, y, cz - q], [cx + q, y, cz - q], [cx + q, y, cz + q], [cx - q, y, cz + q]];
        const uv = [[-q, -q, 0, 0], [q, -q, 0, 0], [q, q, 0, 0], [-q, q, 0, 0]];
        this._p5Quad(out, p, uv, [0, R, inten, this.blockadeZones.length * 1.7]);
        this.blockadeZones.push({ targetProv: tp, attackerNation: b.attackerNation ?? null, intensity: inten, coastal: co.coastal, x: cx, z: cz, radius: R });
      }
    }
    this._p5Upload("blockades", new Float32Array(out));
  }

  /** Frontlinien setzen: [{ fromProv, toProv, nationA, nationB, intensity, supplyA?, supplyB? }]. */
  setFrontlines(frontlines) {
    const list = Array.isArray(frontlines) ? frontlines : [];
    this.frontlines = list.slice(0, 400).filter((f) => f && typeof f === "object").map((f) => ({ ...f }));
    this._buildFrontlines();
    return this;
  }
  getFrontlines() { return { frontlines: this.frontlines.map((f) => ({ ...f })), visible: this.showFrontlines, segments: this.frontlineSegments.map((s) => ({ ...s })) }; }
  setShowFrontlines(enabled) { this.showFrontlines = !!enabled; return this; }
  getShowFrontlines() { return this.showFrontlines; }

  _p5Supply(v) {
    if (v === undefined || v === null || v === "" || !isFinite(+v)) return null;
    let s = +v;
    if (s > 1) s = s / 100; // Prozentangaben 0..100 tolerieren
    return clamp(s, 0, 1);
  }

  _buildFrontlines() {
    const out = [];
    this.frontlineSegments = [];
    if (this.world) {
      for (const f of this.frontlines) {
        const a = this._p5ValidProv(f.fromProv ?? f.provA ?? f.a), b = this._p5ValidProv(f.toProv ?? f.provB ?? f.b);
        if (a < 0 || b < 0 || a === b) continue;
        const inten = clamp(f.intensity === undefined || !isFinite(+f.intensity) ? 0.7 : +f.intensity, 0, 1);
        const sA = this._p5Supply(f.supplyA), sB = this._p5Supply(f.supplyB);
        const warnA = sA !== null && sA < 0.5, warnB = sB !== null && sB < 0.5;
        const warn = warnA || warnB;
        let segs = this._p5Border(a, b);
        let fallback = false;
        if (!segs.length) {
          const pa = this._provAnchor(a), pb = this._provAnchor(b);
          if (!pa || !pb) continue;
          const mx = (pa.x + pb.x) / 2, mz = (pa.z + pb.z) / 2;
          let dx = pb.x - pa.x, dz = pb.z - pa.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
          const half = clamp(l * 0.22, 3, 8);
          segs = [[mx + dz * half, mz - dx * half, mx - dz * half, mz + dx * half]];
          fallback = true;
        }
        const hw = (warn ? 3.3 : 2.8) + inten * 0.8;
        const yFn = (x, z) => Math.max(this.heightAt(x, z), SEA_Y) + 1.3;
        let vAcc = 0, len = 0;
        for (const s of segs) {
          let dx = s[2] - s[0], dz = s[3] - s[1];
          const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
          const ex = dx * 0.55, ez = dz * 0.55; // Enden ueberlappen, damit Ecken geschlossen sind
          const x0 = s[0] - ex, z0 = s[1] - ez, x1 = s[2] + ex, z1 = s[3] + ez;
          const nx = -dz, nz = dx;
          const L0 = [x0 + nx * hw, z0 + nz * hw], R0 = [x0 - nx * hw, z0 - nz * hw];
          const L1 = [x1 + nx * hw, z1 + nz * hw], R1 = [x1 - nx * hw, z1 - nz * hw];
          const e = l + 1.1;
          const p = [[L0[0], yFn(L0[0], L0[1]), L0[1]], [R0[0], yFn(R0[0], R0[1]), R0[1]], [R1[0], yFn(R1[0], R1[1]), R1[1]], [L1[0], yFn(L1[0], L1[1]), L1[1]]];
          const uv = [[hw, vAcc, 0, 0], [-hw, vAcc, 0, 0], [-hw, vAcc + e, 0, 0], [hw, vAcc + e, 0, 0]];
          this._p5Quad(out, p, uv, [1, hw, inten, warn ? 1 : 0]);
          vAcc += l; len += l;
        }
        this.frontlineSegments.push({ fromProv: a, toProv: b, nationA: f.nationA ?? null, nationB: f.nationB ?? null, intensity: inten, supplyA: sA, supplyB: sB, warnA, warnB, supplyWarning: warn, edges: segs.length, length: len, fallback });
      }
    }
    this._p5Upload("frontlines", new Float32Array(out));
  }

  /** Migrationsstroeme setzen: [{ fromProv, toProv, migrants, cause }], cause: boom | war | famine | unrest. */
  setMigrationFlows(flows) {
    const list = Array.isArray(flows) ? flows : [];
    this.migrationFlows = list.slice(0, 400).filter((f) => f && typeof f === "object").map((f) => ({ ...f }));
    this._buildMigrationFlows();
    return this;
  }
  getMigrationFlows() { return { flows: this.migrationFlows.map((f) => ({ ...f })), visible: this.showMigrationFlows, ribbons: this.migrationRibbons.map((r) => ({ ...r })) }; }
  setShowMigrationFlows(enabled) { this.showMigrationFlows = !!enabled; return this; }
  getShowMigrationFlows() { return this.showMigrationFlows; }

  _buildMigrationFlows() {
    const out = [];
    this.migrationRibbons = [];
    if (this.world && this.migrationFlows.length) {
      const mvals = this.migrationFlows.map((f) => Math.max(0, +(f.migrants ?? f.count ?? f.value) || 0));
      const mmax = Math.max(1e-6, ...mvals);
      this.migrationFlows.forEach((f, fi) => {
        const aId = this._p5ValidProv(f.fromProv ?? f.from), bId = this._p5ValidProv(f.toProv ?? f.to);
        if (aId < 0 || bId < 0 || aId === bId) return;
        const a = this._provAnchor(aId), b = this._provAnchor(bId);
        if (!a || !b) return;
        const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
        if (len < 1) return;
        const cause = migrationCause(f.cause);
        const col = MIGRATION_COLORS[cause];
        const mn = Math.sqrt(Math.min(1, mvals[fi] / mmax));
        const hw = 1.25 + mn * 1.55;
        const nx = -dz / len, nz = dx / len;
        const yAt = (x, z) => Math.max(this.heightAt(x, z), this.heightAt(x + 0.8, z), this.heightAt(x - 0.8, z), this.heightAt(x, z + 0.8), this.heightAt(x, z - 0.8), SEA_Y) + 0.75;
        const headLen = Math.min(hw * 3.2, len * 0.35);
        const shaftLen = len - headLen;
        const n = Math.max(6, Math.min(64, Math.ceil(shaftLen / 1.6)));
        const rows = [];
        for (let k = 0; k <= n; k++) {
          const s = (k / n) * shaftLen, t = s / len;
          const x = a.x + dx * t, z = a.z + dz * t;
          rows.push({ x, z, y: yAt(x, z), s });
        }
        const info = [2, hw, col[2], 0];
        const tri = (p0, u0, p1, u1, p2, u2) => out.push(...p0, ...u0, ...info, ...p1, ...u1, ...info, ...p2, ...u2, ...info);
        const P3 = (x, y, z) => [x, y, z];
        for (let k = 0; k < n; k++) {
          const r0 = rows[k], r1 = rows[k + 1];
          const L0 = P3(r0.x + nx * hw, r0.y, r0.z + nz * hw), R0 = P3(r0.x - nx * hw, r0.y, r0.z - nz * hw);
          const L1 = P3(r1.x + nx * hw, r1.y, r1.z + nz * hw), R1 = P3(r1.x - nx * hw, r1.y, r1.z - nz * hw);
          const uL0 = [hw, r0.s, col[0], col[1]], uR0 = [-hw, r0.s, col[0], col[1]];
          const uL1 = [hw, r1.s, col[0], col[1]], uR1 = [-hw, r1.s, col[0], col[1]];
          tri(L0, uL0, R0, uR0, L1, uL1);
          tri(R0, uR0, R1, uR1, L1, uL1);
        }
        // Pfeilspitze
        const hb = rows[n];
        const tipX = b.x, tipZ = b.z, tipY = yAt(tipX, tipZ);
        const hh = hw * 2.5;
        const HL = P3(hb.x + nx * hh, hb.y, hb.z + nz * hh), HR = P3(hb.x - nx * hh, hb.y, hb.z - nz * hh), TP = P3(tipX, tipY, tipZ);
        tri(HL, [hh, shaftLen, col[0], col[1]], HR, [-hh, shaftLen, col[0], col[1]], TP, [0, len, col[0], col[1]]);
        this.migrationRibbons.push({ index: fi, fromProv: aId, toProv: bId, migrants: mvals[fi], cause, halfWidth: hw, from: [a.x, a.z], to: [b.x, b.z] });
      });
    }
    this._p5Upload("migration", new Float32Array(out));
  }

  _rebuildPhase5() {
    this._p5 = null;
    if (!this.strat) return;
    this._buildBlockades();
    this._buildFrontlines();
    this._buildMigrationFlows();
  }

  _drawPhase5(L) {
    const gl = this.gl;
    const list = [
      [this.strat.blockades, this.showBlockades],
      [this.strat.frontlines, this.showFrontlines],
      [this.strat.migration, this.showMigrationFlows],
    ];
    let d = 0, t = 0;
    if (!list.some(([rb, on]) => on && rb && rb.count)) return [0, 0];
    const sp = this.prog.strat;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.DEPTH_TEST); // Strategie-Layer bleiben ueber Relief und Staedten lesbar
    gl.useProgram(sp.p);
    gl.uniformMatrix4fv(sp.u.uViewProj, false, this.camera.viewProj);
    gl.uniform1f(sp.u.uTime, this.animTime);
    gl.uniform1f(sp.u.uOpacity, 1.0);
    gl.uniform1f(sp.u.uWarnBlink, QUALITY_PRESETS[this.quality].pulseDetail < 0.5 ? 0.5 : 1.0);
    gl.uniform3fv(sp.u.uFogColor, L.fog);
    gl.uniform3fv(sp.u.uCamPos, this.camera.eye);
    gl.uniform1f(sp.u.uFogDensity, L.fogDensity);
    for (const [rb, on] of list) {
      if (!on || !rb || !rb.count) continue;
      gl.bindVertexArray(rb.vao);
      gl.drawArrays(gl.TRIANGLES, 0, rb.count);
      d++; t += rb.count / 3;
    }
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    return [d, t];
  }


  // ================================================================ Phase 6 API
  _p6Init() {
    if (this._p6) return;
    const gl = this.gl;
    this._p6 = { vaos: [] };
    const defs = {
      stoneQuay: meshStoneQuay(), pharos: meshPharos(), harborTower: meshHarborTower(), harborCrane: meshHarborCrane(),
      dockWarehouse: meshDockWarehouse(), dockChimney: meshDockChimney(), steelDock: meshSteelDock(), gantry: meshGantry(),
      containerStack: meshContainerStack(), convoy: meshShip(),
    };
    this.p6Meshes = {};
    for (const [k, d] of Object.entries(defs)) { const m = this._createInstancedMesh(d); this.p6Meshes[k] = m; }
    // Kielwasser der Konvois/Patrouillen (eigenes Band, gleiches Layout wie ribbons.wakes)
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    this.resources.push({ type: "buffer", obj: buf });
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null);
    this.p6Wakes = { vao, buf, count: 0, cap: 0 };
    this._p6.vaos.push(vao);
    this.harborCounts = {};
    this._harborBuilt = null;
    this.convoyStats = { convoys: 0, convoyShips: 0, patrols: 0 };
  }

  /** Epoche setzen: 0..3 oder 'antiquity' | 'medieval' | 'industrial' | 'modern' (auch '0'..'3'). */
  setEpoch(epochId) {
    const idx = epochIndexOf(epochId);
    if (idx < 0) return this;
    const id = EPOCH_IDS[idx];
    if (id !== this.epoch) { this.epoch = id; this._epochBuilt = null; }
    return this;
  }
  getEpoch() { return this.epoch; }
  getEpochIndex() { return Math.max(0, EPOCH_IDS.indexOf(this.epoch)); }

  /** Epochen-Hafensilhouetten zusaetzlich zu den Phase-1-Stegen. */
  _buildHarborEpoch() {
    this._p6Init();
    const w = this.world;
    const epoch = this.epoch;
    const L = { stoneQuay: [], pharos: [], harborTower: [], harborCrane: [], dockWarehouse: [], dockChimney: [], steelDock: [], gantry: [], containerStack: [] };
    const rng = this._rngFactory(6060);
    for (const p of (w && w.ports) || []) {
      const rot = Math.atan2(p.dx, p.dz);
      const c = w.cities[p.city];
      const cap = !!(c && c.capital);
      const sx = -p.dz, sz = p.dx; // seitlich (lokale +x-Achse)
      const at = (along, side) => [p.x + p.dx * along + sx * side, p.z + p.dz * along + sz * side];
      const land = (x, z) => Math.max(0.05, this.heightAt(x, z));
      const rc = c && w.realms[c.realm] ? rgbArrToFloat(w.realms[c.realm].color) : [0.7, 0.7, 0.7];
      const len = p.length;
      if (epoch === "antiquity") {
        L.stoneQuay.push([p.x, 0.08, p.z, rot, 1.35, 1, len * 0.92, 0, 0.5, 0.5, 0.5, 0]);
        if (cap) { const [qx, qz] = at(0, -3.0); L.stoneQuay.push([qx, 0.08, qz, rot, 1.05, 1, len * 0.7, 0, 0.5, 0.5, 0.5, 0]); }
        const [lx, lz] = at(len * 0.98, 1.15);
        L.pharos.push([lx, 0.1, lz, rot, cap ? 1.15 : 0.9, cap ? 1.2 : 0.95, cap ? 1.15 : 0.9, 0, 0.5, 0.5, 0.5, 0]);
      } else if (epoch === "medieval") {
        const [tx, tz] = at(len * 0.12, 2.1);
        L.harborTower.push([tx, 0.0, tz, rot, cap ? 1.25 : 1.0, cap ? 1.3 : 1.05, cap ? 1.25 : 1.0, 0, rc[0], rc[1], rc[2], 0]);
        const [kx, kz] = at(len * 0.55, -1.25);
        L.harborCrane.push([kx, 0.2, kz, rot + Math.PI / 2, 1.25, 1.25, 1.25, 0, 0.40, 0.28, 0.17, 1]);
        if (cap) { const [k2x, k2z] = at(len * 0.8, 1.25); L.harborCrane.push([k2x, 0.2, k2z, rot - Math.PI / 2, 1.1, 1.1, 1.1, 0, 0.40, 0.28, 0.17, 1]); }
      } else if (epoch === "industrial") {
        const nwh = cap ? 2 : 1;
        for (let k = 0; k < nwh; k++) {
          const [bx, bz] = at(-1.2 - k * 0.2, 3.4 + k * 2.6);
          L.dockWarehouse.push([bx, land(bx, bz) - 0.05, bz, rot, 1.45, 1.45, 1.45, 0, 0.62, 0.30, 0.22, 0.2]);
        }
        const [cx, cz] = at(-2.2, -3.2);
        L.dockChimney.push([cx, land(cx, cz) - 0.05, cz, rot, 1.3, 1.35, 1.3, 0, 0.55, 0.28, 0.22, 0.2]);
        for (const [along, side, flip] of [[len * 0.35, -1.35, 1], [len * 0.7, 1.35, -1]]) {
          if (flip < 0 && !cap) continue;
          const [kx, kz] = at(along, side);
          L.harborCrane.push([kx, 0.2, kz, rot + flip * Math.PI / 2, 1.55, 1.6, 1.55, 0, 0.20, 0.20, 0.22, 1]);
        }
      } else if (epoch === "modern") {
        L.steelDock.push([p.x, 0.06, p.z, rot, 1.35, 1, len * 1.0, 0, 0.40, 0.42, 0.45, 1]);
        const ng = cap ? 2 : 1;
        for (let k = 0; k < ng; k++) {
          const [gx, gz] = at(len * (0.4 + k * 0.34), 0);
          L.gantry.push([gx, 0.1, gz, rot, 1.25, 1.3, 1.25, 0, 0.85, 0.42, 0.16, 0.2]);
        }
        const [sx0, sz0] = at(len * 0.3, 3.6);
        L.containerStack.push([sx0, land(sx0, sz0) - 0.05, sz0, rot, 1.35, 1.35, 1.35, 0, 0.30, 0.45, 0.62, 1]);
        if (cap) { const [s2x, s2z] = at(len * 0.3, -3.9); L.containerStack.push([s2x, land(s2x, s2z) - 0.05, s2z, rot, 1.2, 1.2, 1.2, 0, 0.66, 0.32, 0.24, 1]); }
      }
      void rng;
    }
    this.harborCounts = {};
    for (const k of Object.keys(L)) { this._uploadInstances(this.p6Meshes[k], new Float32Array(L[k].flat())); this.harborCounts[k] = L[k].length; }
    this._harborBuilt = epoch;
  }

  /** Seehandelsrouten fuer Konvois bestimmen (aus setTradeFlows, seaRoute = true). */
  _p6ConvoyRoutes() {
    const w = this.world;
    const routes = [];
    if (!w) return routes;
    const ports = w.ports || [];
    const provOfPort = (p) => { const c = p && w.cities[p.city]; return c ? c.province : -1; };
    this.tradeFlows.forEach((f, fi) => {
      const sea = !!(f.seaRoute === true || f.seaRoute === 1 || f.seaRoute === "sea");
      if (!sea) return;
      if (f.value !== undefined && !(+f.value > 0)) return;
      const fp = +(f.fromProv ?? f.from), tp = +(f.toProv ?? f.to);
      let pl = null;
      if (Array.isArray(f.points) && f.points.length >= 2) pl = prepPolyline(f.points.map((q) => [q[0], q[1]]));
      if (!pl) {
        for (let r = 0; r < (w.seaRoutes || []).length; r++) {
          const rt = w.seaRoutes[r];
          const a = provOfPort(ports[rt.a]), b = provOfPort(ports[rt.b]);
          if ((a === fp && b === tp) || (a === tp && b === fp)) { pl = this.seaLines[r]; break; }
        }
      }
      if (!pl) {
        const a = this._provAnchor(fp), b = this._provAnchor(tp);
        if (!a || !b) return;
        // Gerade zwischen den Provinzen: nur nutzen, wenn die Mitte ueber Wasser liegt
        const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
        if (this.heightAt(mx, mz) > 0) return;
        pl = prepPolyline([[a.x, a.z], [b.x, b.z]]);
      }
      if (pl.length < 4) return;
      routes.push({ fi, pl, value: Math.max(0, +f.value || 0) });
    });
    return routes;
  }

  _updateConvoys() {
    this._p6Init();
    const ships = [], wakes = [];
    const stats = { convoys: 0, convoyShips: 0, patrols: 0 };
    if (this.showConvoys && this.world) {
      const tint = CONVOY_TINT[this.epoch] || CONVOY_TINT.antiquity;
      const dens = QUALITY_PRESETS[this.quality].cityDensity;
      const t = this.time;
      const routes = this._p6ConvoyRoutes();
      routes.forEach((r, ri) => {
        const n = Math.max(2, Math.round((r.value > 0 ? 3 : 3) * (dens < 0.5 ? 0.75 : 1)));
        stats.convoys++;
        const base = (t * 0.018 + ri * 0.371) % 1;
        const pingpong = (u) => { const f = u - Math.floor(u / 2) * 2; return f <= 1 ? [f, 1] : [2 - f, -1]; };
        for (let i = 0; i < n; i++) {
          // Formation: LeitSchiff vorne, Folgeschiffe gestaffelt dahinter mit seitlichem Versatz
          const [u, dir] = pingpong((base - i * 0.035) * 2);
          const p = samplePolyline(r.pl, u * r.pl.length);
          const lat = i === 0 ? 0 : (i % 2 ? 0.75 : -0.75);
          const x = p.x - p.tz * lat * dir, z = p.z + p.tx * lat * dir;
          const tx = p.tx * dir, tz = p.tz * dir;
          const heading = Math.atan2(tx, tz);
          const bob = Math.sin(this.animTime * 1.8 + i + ri) * 0.05;
          const sc = (i === 0 ? 1.25 : 1.0) * (this.epoch === "modern" ? 1.15 : 1.0);
          ships.push([x, 0.03 + bob, z, heading, sc, sc, sc, 0, tint[0], tint[1], tint[2], 1]);
          wakes.push({ x, z, tx, tz, sc: sc * 0.8 });
          stats.convoyShips++;
        }
      });
      // Blockade-Patrouillen: kreisen um aktive Sperrzonen
      this.blockadeZones.forEach((zn, zi) => {
        const n = zn.intensity >= 0.8 ? 3 : 2;
        const rad = zn.radius * 1.02;
        for (let i = 0; i < n; i++) {
          const dirSign = zi % 2 ? -1 : 1;
          const ang = dirSign * t * 0.32 + (i / n) * Math.PI * 2 + zi * 0.9;
          const x = zn.x + Math.cos(ang) * rad, z = zn.z + Math.sin(ang) * rad;
          if (this.heightAt(x, z) > 0.05) continue;
          const tx = -Math.sin(ang) * dirSign, tz = Math.cos(ang) * dirSign;
          const heading = Math.atan2(tx, tz);
          const bob = Math.sin(this.animTime * 1.8 + i) * 0.05;
          const sc = 1.3;
          ships.push([x, 0.03 + bob, z, heading, sc, sc, sc, 0, 0.30, 0.27, 0.26, 1]);
          wakes.push({ x, z, tx, tz, sc: 0.9 });
          stats.patrols++;
        }
      });
    }
    this.convoyStats = stats;
    this._uploadInstances(this.p6Meshes.convoy, new Float32Array(ships.flat()));
    // Kielwasser-Band
    const gl = this.gl, wv = [];
    for (const wk of wakes) {
      const len = 4.2 * wk.sc * QUALITY_PRESETS[this.quality].wakeScale;
      wk.phase = wk.x * 0.37 + wk.z * 0.11;
      const rows = [];
      for (let q = 0; q <= 6; q++) {
        const f = q / 6;
        const bx = wk.x - wk.tx * (0.7 + f * len), bz = wk.z - wk.tz * (0.7 + f * len);
        const nx = -wk.tz, nz = wk.tx;
        const hw = 0.2 + f * 1.0;
        rows.push([bx + nx * hw, 0.06, bz + nz * hw, -1, f, wk.phase, bx - nx * hw, 0.06, bz - nz * hw, 1, f, wk.phase]);
      }
      for (let q = 0; q < 6; q++) {
        const a = rows[q], b = rows[q + 1];
        wv.push(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], b[0], b[1], b[2], b[3], b[4], b[5]);
        wv.push(a[6], a[7], a[8], a[9], a[10], a[11], b[6], b[7], b[8], b[9], b[10], b[11], b[0], b[1], b[2], b[3], b[4], b[5]);
      }
    }
    const arr = new Float32Array(wv);
    const rb = this.p6Wakes;
    gl.bindBuffer(gl.ARRAY_BUFFER, rb.buf);
    if (arr.length > rb.cap) { rb.cap = Math.max(arr.length, rb.cap * 2, 1024); gl.bufferData(gl.ARRAY_BUFFER, rb.cap * 4, gl.DYNAMIC_DRAW); }
    if (arr.length) gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr);
    rb.count = arr.length / 6;
  }

  setShowConvoys(enabled) { this.showConvoys = !!enabled; return this; }
  getShowConvoys() { return this.showConvoys; }
  getConvoyStats() { return { ...this.convoyStats, visible: this.showConvoys, routes: this._p6ConvoyRoutes().length, blockadeZones: this.blockadeZones.length }; }

  /**
   * Hochaufloesendes PNG des aktuellen Kartenbilds.
   * options: { width = 2560, height = 1440, mood = null, mimeType = 'image/png' }
   * Liefert Promise<{ dataUrl, width, height, bytes, capped, maxSize }>.
   */
  async exportHighResPng(options = {}) {
    const gl = this.gl;
    const o = options || {};
    let W = Math.round(+o.width) || 2560, H = Math.round(+o.height) || 1440;
    W = Math.max(16, W); H = Math.max(16, H);
    const mime = typeof o.mimeType === "string" && o.mimeType ? o.mimeType : "image/png";
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
    const maxRb = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096;
    const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS) || [4096, 4096];
    const maxSize = Math.min(maxTex, maxRb, vp[0], vp[1]);
    let capped = false;
    if (W > maxSize || H > maxSize) { const s = maxSize / Math.max(W, H); W = Math.max(16, Math.floor(W * s)); H = Math.max(16, Math.floor(H * s)); capped = true; }
    if (this.contextLost || !this.world) return { dataUrl: "", width: 0, height: 0, bytes: 0, capped, maxSize };

    const canvas = this.canvas;
    const saved = {
      cw: canvas.width, ch: canvas.height, cssW: this.cssW, cssH: this.cssH,
      mood: this.lightingMood, paused: this.paused, fly: this._fly,
    };
    const moodIdx = o.mood === null || o.mood === undefined ? null : MOOD_ALIASES[String(o.mood).toLowerCase()];
    let dataUrl = "";
    this._exporting = true;
    try {
      // Temporaer: Canvas in Exportgroesse, Seitenverhaeltnis = Exportformat
      canvas.width = W; canvas.height = H;
      this.cssW = W; this.cssH = H;
      if (moodIdx) this.lightingMood = moodIdx;
      this.paused = true;
      this._fly = null;
      this.renderFrame(0);
      dataUrl = canvas.toDataURL(mime);
      // Falls der Treiber die Groesse nicht tragen konnte (Context-Verlust), kleiner erneut versuchen
      if (gl.isContextLost()) { dataUrl = ""; }
    } finally {
      canvas.width = saved.cw; canvas.height = saved.ch;
      this.cssW = saved.cssW; this.cssH = saved.cssH;
      this.lightingMood = saved.mood;
      this.paused = saved.paused;
      this._fly = saved.fly;
      this._exporting = false;
      if (!gl.isContextLost()) this.renderFrame(0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    let bytes = 0;
    const comma = dataUrl.indexOf(",");
    if (comma >= 0) { const b64 = dataUrl.slice(comma + 1); bytes = Math.floor(b64.length * 3 / 4) - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0); }
    return { dataUrl, width: dataUrl ? W : 0, height: dataUrl ? H : 0, bytes, capped, maxSize };
  }

  _disposePhase6() {
    const gl = this.gl;
    for (const v of (this._p6 && this._p6.vaos) || []) gl.deleteVertexArray(v);
    for (const m of Object.values(this.p6Meshes || {})) if (m && m.vao) gl.deleteVertexArray(m.vao);
    this.p6Meshes = {};
    this.p6Wakes = null;
    this._p6 = null;
  }


  // ================================================================ Phase 7 API
  // Jahreszeiten, Wetter-Atmosphaere, 3D-Monumente, Praesentations-Orbit
  _p7Init() {
    if (this._p7 && this._p7.gl === this.gl && this.p7Meshes && this.p7Meshes.grand_library && this.gl.isVertexArray(this.p7Meshes.grand_library.vao)) return;
    const defs = {
      grand_library: meshP7Library(), great_harbor: meshP7Harbor(), citadel: meshP7Citadel(), power_works: meshP7Power(), scaffold: meshP7Scaffold(),
    };
    this.p7Meshes = {};
    for (const [k, d] of Object.entries(defs)) this.p7Meshes[k] = this._createInstancedMesh(d);
    this._p7 = { gl: this.gl };
    this._p7Built = null;
  }

  /** Phase 7: ungueltige Jahreszeiten ignorieren (bestehende Werte inkl. 'auto' bleiben unveraendert). */
  _p7SeasonValid(v) {
    if (v === null || v === "auto") return true;
    if (typeof v === "number") return isFinite(v);
    if (typeof v !== "string") return false;
    const k = v.trim().toLowerCase();
    if (k === "auto" || k in SEASON_ALIASES) return true;
    return /^[+-]?\d+$/.test(k);
  }

  _weatherKindCode(k) {
    if (typeof k === "number") return k >= 0 && k <= 3 && Number.isInteger(k) ? k + 1 : 0;
    const s = String(k ?? "").trim().toLowerCase();
    return { drought: 1, duerre: 1, storm_surge: 2, stormsurge: 2, sturmflut: 2, cold_snap: 3, coldsnap: 3, kaeltewelle: 3, bumper_harvest: 4, bumperharvest: 4, rekordernte: 4 }[s] || 0;
  }

  /**
   * Wetter-Atmosphaere: Array von { kind, province_ids, intensity }.
   * Leeres Array / null blendet alles aus; unbekannte Arten werden uebersprungen.
   */
  setWeatherEffects(events) {
    const out = [];
    if (Array.isArray(events)) {
      for (const ev of events) {
        if (!ev || typeof ev !== "object") continue;
        const code = this._weatherKindCode(ev.kind);
        if (!code) continue;
        const ids = Array.isArray(ev.province_ids) ? ev.province_ids : (Array.isArray(ev.provinceIds) ? ev.provinceIds : []);
        let inten = ev.intensity === undefined || ev.intensity === null ? 1 : +ev.intensity;
        if (!isFinite(inten)) inten = 1;
        inten = clamp(inten, 0, 1);
        const pids = [];
        for (const id of ids) { const n = Math.round(+id); if (isFinite(n) && n >= 0 && !pids.includes(n)) pids.push(n); }
        if (!pids.length || inten <= 0) continue;
        out.push({ kind: ["", "drought", "storm_surge", "cold_snap", "bumper_harvest"][code], code, province_ids: pids, intensity: inten });
      }
    }
    this.weatherEffects = out;
    this._weatherDirty = true;
    return this;
  }
  getWeatherEffects() { return (this.weatherEffects || []).map((e) => ({ kind: e.kind, province_ids: e.province_ids.slice(), intensity: e.intensity })); }

  _provinceAnchor(id) {
    const w = this.world;
    const p = w && w.provinces ? w.provinces[id] : null;
    if (!p) return null;
    const city = (w.cities || []).find((c) => c.province === id);
    const x = city ? city.x : (p.centroid ? p.centroid[0] : (p.cx !== undefined ? p.cx - 127.5 : 0));
    const z = city ? city.z : (p.centroid ? p.centroid[1] : (p.cy !== undefined ? p.cy - 127.5 : 0));
    const rad = clamp(Math.sqrt(Math.max(1, p.area || 60) / Math.PI) * 1.15, 6, 26);
    return { x, z, rad, p };
  }

  _uploadWeather() {
    const list = [];
    if (this.world) {
      for (const ev of this.weatherEffects || []) {
        for (const id of ev.province_ids) {
          const a = this._provinceAnchor(id);
          if (!a || list.length >= 32) continue;
          list.push([a.x, a.z, ev.code, ev.intensity, a.rad]);
        }
      }
    }
    this._wxList = list;
    this._weatherDirty = false;
  }

  _bindWeather(pr) {
    if (this._weatherDirty || !this._wxList) this._uploadWeather();
    const gl = this.gl, L = this._wxList;
    if (!pr.u || pr.u.uWxCount === undefined) return;
    gl.uniform1i(pr.u.uWxCount, L.length);
    if (!L.length) return;
    if (!this._wxVec) { this._wxVec = new Float32Array(32 * 4); this._wxRad = new Float32Array(32); }
    for (let i = 0; i < L.length; i++) { this._wxVec.set(L[i].slice(0, 4), i * 4); this._wxRad[i] = L[i][4]; }
    gl.uniform4fv(pr.u.uWx, this._wxVec);
    gl.uniform1fv(pr.u.uWxR, this._wxRad);
  }

  _monumentKind(k) {
    const names = ["grand_library", "great_harbor", "citadel", "power_works"];
    if (typeof k === "number" && Number.isInteger(k) && k >= 0 && k <= 3) return names[k];
    if (typeof k === "string") {
      const s = k.trim().toLowerCase();
      if (/^[0-3]$/.test(s)) return names[+s];
      if (names.includes(s)) return s;
    }
    return null;
  }

  _parseColor(c) {
    if (Array.isArray(c) && c.length >= 3) return [c[0], c[1], c[2]].map((v) => clamp(+v > 1 ? +v / 255 : +v, 0, 1));
    if (typeof c === "string") {
      const m = c.trim().match(/^#?([0-9a-f]{6})$/i);
      if (m) { const n = parseInt(m[1], 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
    }
    return null;
  }

  /**
   * Phase 7: 3D-Monumente als Array. Ein Boolean behaelt die Phase-3-Bedeutung
   * (epochale Stadtmonumente ein/aus), damit die Studio-API kompatibel bleibt.
   */
  setMonuments(monuments) {
    if (typeof monuments === "boolean" || typeof monuments === "number" || monuments === undefined) {
      this.monumentsEnabled = !!monuments; this._epochBuilt = null; return this;
    }
    const out = [];
    if (Array.isArray(monuments)) {
      for (const m of monuments) {
        if (!m || typeof m !== "object") continue;
        const kind = this._monumentKind(m.kind);
        const pid = Math.round(+(m.province_id ?? m.provinceId ?? m.province));
        if (!kind || !isFinite(pid) || pid < 0) continue;
        let prog = m.progress === undefined || m.progress === null ? (m.completed ? 1 : 0) : +m.progress;
        if (!isFinite(prog)) prog = 0;
        prog = clamp(prog, 0, 1);
        const completed = m.completed === true || prog >= 1;
        if (completed) prog = 1;
        out.push({ province_id: pid, kind, progress: prog, completed, nation_color: m.nation_color ?? m.nationColor ?? null });
      }
    }
    this.monumentsP7 = out;
    this._p7Built = null;
    return this;
  }
  getMonuments() { return (this.monumentsP7 || []).map((m) => ({ ...m })); }

  _monumentSpot(m) {
    const w = this.world;
    const a = this._provinceAnchor(m.province_id);
    if (!a) return null;
    let x = a.x, z = a.z, rot = 0;
    if (m.kind === "great_harbor") {
      const ports = (w.ports || []).filter((pt) => w.cities[pt.city] && w.cities[pt.city].province === m.province_id);
      if (ports.length) {
        const pt = ports[0];
        x = pt.x + pt.dx * 0.6; z = pt.z + pt.dz * 0.6;
        rot = Math.atan2(pt.dx, pt.dz);
      } else if (a.p.coastal) {
        // kuestennahen Landpunkt in Richtung Meer suchen
        let best = null;
        for (let k = 0; k < 24; k++) {
          const ang = k / 24 * Math.PI * 2;
          for (let r = 2; r < a.rad * 1.4; r += 1.5) {
            const px = a.x + Math.cos(ang) * r, pz = a.z + Math.sin(ang) * r;
            if (this.heightAt(px, pz) <= 0.05) { const rr = Math.max(1, r - 2.2); best = [a.x + Math.cos(ang) * rr, a.z + Math.sin(ang) * rr, Math.atan2(Math.cos(ang), Math.sin(ang))]; break; }
          }
          if (best) break;
        }
        if (best) { x = best[0]; z = best[1]; rot = best[2]; }
      }
    }
    let y = this.heightAt(x, z);
    if (y < 0.05) {
      // auf Land zurueckfallen
      y = Math.max(0.05, this.heightAt(a.x, a.z)); x = a.x; z = a.z;
    }
    return { x, y, z, rot };
  }

  _buildMonumentsP7() {
    this._p7Init();
    const lists = { grand_library: [], great_harbor: [], citadel: [], power_works: [], scaffold: [] };
    const S = 4.4; // deutlich groesser als normale Siedlungshaeuser (~0.8), aus der Vogelperspektive erkennbar // deutlich groesser als normale Siedlungshaeuser (~0.8)
    for (const m of this.monumentsP7 || []) {
      const s = this._monumentSpot(m);
      if (!s) continue;
      const hFrac = m.completed ? 1 : Math.max(0.10, m.progress);
      const nc = this._parseColor(m.nation_color);
      const cr = nc ? nc[0] : 0.5, cg = nc ? nc[1] : 0.5, cb = nc ? nc[2] : 0.5;
      const glowFlag = m.completed ? 1 : 0;
      lists[m.kind].push([s.x, s.y - 0.05, s.z, s.rot, S, S * hFrac, S, glowFlag, cr, cg, cb, nc ? 1 : 0]);
      if (!m.completed) {
        lists.scaffold.push([s.x, s.y - 0.05, s.z, s.rot, S * 1.08, S, S * 1.08, 0, 0.55, 0.40, 0.24, 1]);
      }
    }
    for (const k of Object.keys(lists)) this._uploadInstances(this.p7Meshes[k], new Float32Array(lists[k].flat()));
    this.monumentP7Counts = Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, v.length]));
    this._p7Built = this.world;
  }

  _drawMonumentsP7(ip) {
    const res = { draws: 0, tris: 0, inst: 0 };
    if (!this.monumentsP7 || !this.monumentsP7.length) { this.monumentP7Counts = null; return res; }
    if (this._p7Built !== this.world || !this.p7Meshes) this._buildMonumentsP7();
    const gl = this.gl;
    const mood = this.lightingMood;
    const glow = mood === "dusk" ? 1.0 : mood === "golden" ? 0.75 : 0.18;
    if (ip.u.uMonumentGlow) gl.uniform1f(ip.u.uMonumentGlow, glow);
        for (const n of ["grand_library", "great_harbor", "citadel", "power_works", "scaffold"]) {
      const m = this.p7Meshes[n];
      if (!m || !m.instances) continue;
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, m.instances);
      res.draws++; res.tris += m.triangles * m.instances; res.inst += m.instances;
    }
    if (ip.u.uMonumentGlow) gl.uniform1f(ip.u.uMonumentGlow, 0);
    gl.bindVertexArray(null);
    return res;
  }

  /** Praesentations-Orbit: enabled boolean, speed in rad/s (Default 0.18). */
  setAutoOrbit(enabled, speed) {
    if (enabled && this._p10Ready && this.tour10) this._p10EndTour(true); // Phase 10: Orbit uebernimmt, Tour endet
    this.autoOrbitEnabled = !!enabled;
    if (speed !== undefined && speed !== null && isFinite(+speed)) this.autoOrbitSpeed = +speed;
    if (this.autoOrbitEnabled) this.autoOrbitPaused = false;
    return this;
  }
  getAutoOrbit() {
    return { enabled: !!this.autoOrbitEnabled, active: !!this.autoOrbitEnabled && !this.autoOrbitPaused, paused: !!this.autoOrbitPaused, speed: this.autoOrbitSpeed };
  }
  _pauseAutoOrbit() { if (this.autoOrbitEnabled) this.autoOrbitPaused = true; }

  _updateAutoOrbit(dt) {
    if (!this.autoOrbitEnabled || this.autoOrbitPaused) return;
    if (this.camera.anim || this._fly || this._focus8) return; // Phase 8: Orbit ruht waehrend der Fokus-Fahrt
    if (this._p10Ready && (this.tour10 || this.camera.flight10)) return; // Phase 10
    const step = dt * this.autoOrbitSpeed;
    this.camera.yaw += step;
    this.camera.goal.yaw += step;
  }

  getPhase7Stats() {
    return {
      seasonIndex: this._seasonTarget(),
      weatherCount: (this.weatherEffects || []).length,
      monumentCount: (this.monumentsP7 || []).length,
      autoOrbit: !!this.autoOrbitEnabled && !this.autoOrbitPaused,
    };
  }

  _disposePhase7() {
    const gl = this.gl;
    for (const m of Object.values(this.p7Meshes || {})) if (m && m.vao) gl.deleteVertexArray(m.vao);
    this.p7Meshes = {};
    this._p7 = null;
  }


  // ================================================================ Phase 8 API
  _p8Init() {
    if (this._p8 && this._p8.gl === this.gl && this.p8Meshes && this.p8Meshes.cottage && this.gl.isVertexArray(this.p8Meshes.cottage.vao)) return;
    const defs = {
      cottage: meshP8Cottage(), block: meshP8Block(), tower: meshP8Tower(), hall: meshP8Hall(),
      works: meshP8Works(), vehicle: meshP8Vehicle(), hub: meshP8Hub(), smoke: meshP8Smoke(),
    };
    this.p8Meshes = {};
    for (const [k, d] of Object.entries(defs)) this.p8Meshes[k] = this._createInstancedMesh(d);
    this._p8 = { gl: this.gl };
    this._p8InfraBuilt = null;
    this._p8CityBuilt = null;
  }

  _p8State() {
    if (this.infrastructureVisible === undefined) this.infrastructureVisible = true;
    if (!this.infraEdges) this.infraEdges = [];
    if (!this.infraHubs) this.infraHubs = [];
    if (!this.cityTiers) this.cityTiers = [];
    if (!this.p8Ribbons) this.p8Ribbons = {};
  }

  _p8ProvId(v) {
    if (v === null || v === undefined) return -1;
    if (typeof v === "object") v = v.provinceId ?? v.province_id ?? v.id;
    const n = +v;
    return isFinite(n) ? Math.round(n) : -1;
  }

  _p8AnchorOf(id) {
    const a = this._provAnchor(id);
    return a ? { x: a.x, z: a.z } : null;
  }

  /**
   * Phase 8: Infrastruktur-Netz. edges: [{ from|a|fromProvinceId|from_id, to|b|toProvinceId|to_id, level 1..3, traffic >= 0 }]
   * hubs (optional): [{ provinceId|province_id, level, x, z }]. null/leer = Netz entfernen.
   */
  setInfrastructure(edges, hubs) {
    this._p8State();
    const E = [];
    if (Array.isArray(edges)) {
      for (const e of edges) {
        if (!e || typeof e !== "object") continue;
        const a = this._p8ProvId(e.from ?? e.a ?? e.fromProvinceId ?? e.from_id ?? e.source ?? e.fromId);
        const b = this._p8ProvId(e.to ?? e.b ?? e.toProvinceId ?? e.to_id ?? e.target ?? e.toId);
        if (a < 0 || b < 0 || a === b) continue;
        if (!this._p8AnchorOf(a) || !this._p8AnchorOf(b)) continue;
        let lv = Math.round(+(e.level ?? e.infra_level ?? e.infraLevel ?? 1));
        if (!isFinite(lv)) lv = 1;
        lv = clamp(lv, 1, 3);
        let tr = +(e.traffic ?? e.volume ?? e.flow ?? 1);
        if (!isFinite(tr)) tr = 0;
        E.push({ from: a, to: b, level: lv, traffic: Math.max(0, tr) });
      }
    }
    const H = [];
    if (Array.isArray(hubs)) {
      for (const h of hubs) {
        if (h === null || h === undefined) continue;
        const o = typeof h === "object" ? h : { provinceId: h };
        const pid = this._p8ProvId(o.provinceId ?? o.province_id ?? o.id ?? o.province);
        let x = +(o.x), z = +(o.z ?? o.y);
        if (!isFinite(x) || !isFinite(z)) {
          const an = pid >= 0 ? this._p8AnchorOf(pid) : null;
          if (!an) continue;
          x = an.x; z = an.z;
        }
        let lv = Math.round(+(o.level ?? 1));
        if (!isFinite(lv)) lv = 1;
        H.push({ provinceId: pid, level: clamp(lv, 1, 3), x, z });
      }
    }
    this.infraEdges = E;
    this.infraHubs = H;
    this._p8InfraBuilt = null;
    this._p8OverlayDirty = true;
    return this;
  }

  getInfrastructure() {
    this._p8State();
    return { edges: this.infraEdges.map((e) => ({ ...e })), hubs: this.infraHubs.map((h) => ({ ...h })), visible: this.infrastructureVisible };
  }

  setInfrastructureVisible(on) { this._p8State(); this.infrastructureVisible = !!on; return this; }
  getInfrastructureVisible() { this._p8State(); return this.infrastructureVisible; }

  _p8GroundY(x, z, lift) {
    return Math.max(
      this.heightAt(x, z),
      this.heightAt(x + 0.6, z), this.heightAt(x - 0.6, z),
      this.heightAt(x, z + 0.6), this.heightAt(x, z - 0.6),
      SEA_Y,
    ) + lift;
  }

  _p8EdgePolyline(e) {
    const A = this._p8AnchorOf(e.from), B = this._p8AnchorOf(e.to);
    if (!A || !B) return null;
    const dx = B.x - A.x, dz = B.z - A.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) return null;
    // leichte deterministische Kruemmung, damit parallele Verbindungen lesbar bleiben
    const bend = (((e.from * 7 + e.to * 13) % 5) - 2) * 0.035;
    const mx = (A.x + B.x) * 0.5 - dz * bend, mz = (A.z + B.z) * 0.5 + dx * bend;
    const n = Math.max(6, Math.min(48, Math.ceil(len / 1.1)));
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n, u = 1 - t;
      pts.push([u * u * A.x + 2 * u * t * mx + t * t * B.x, u * u * A.z + 2 * u * t * mz + t * t * B.z]);
    }
    return prepPolyline(pts);
  }

  _buildInfrastructureP8() {
    this._p8State();
    this._p8Init();
    const byLevel = { 1: [], 2: [], 3: [] };
    this._p8Paths = [];
    for (const e of this.infraEdges) {
      const pl = this._p8EdgePolyline(e);
      if (!pl) continue;
      byLevel[e.level].push({ pl, width: e.level === 1 ? 0.62 : e.level === 2 ? 0.95 : 1.35, step: 0.9,
        yFn: (x, z) => this._p8GroundY(x, z, e.level === 3 ? 0.30 : 0.24) });
      this._p8Paths.push({ e, pl });
    }
    for (const lv of [1, 2, 3]) {
      const verts = this._ribbonVertices(byLevel[lv]);
      if (verts.length || this.p8Ribbons[lv]) this.p8Ribbons[lv] = this._createRibbon(verts, this.p8Ribbons[lv]);
      if (!verts.length && this.p8Ribbons[lv]) this.p8Ribbons[lv].count = 0;
    }
    // Knotenpunkte
    const hubs = [];
    for (const h of this.infraHubs) {
      const y = this._p8GroundY(h.x, h.z, 0.2);
      const s = 0.55 + h.level * 0.22;
      const col = h.level >= 3 ? [1.0, 0.86, 0.45] : h.level === 2 ? [0.75, 0.78, 0.84] : [0.86, 0.70, 0.42];
      hubs.push([h.x, y - 0.05, h.z, 0, s, s * (h.level >= 3 ? 1.6 : 1.0), s, h.level, col[0], col[1], col[2], 1]);
    }
    this._uploadInstances(this.p8Meshes.hub, new Float32Array(hubs.flat()));
    // Fahrzeuge: Anzahl je Kante nach Verkehr
    this._p8Vehicles = [];
    for (const p of this._p8Paths) {
      if (!(p.e.traffic > 0)) continue;
      const n = clamp(1 + Math.floor(Math.log1p(p.e.traffic) * 0.9), 1, 3);
      for (let k = 0; k < n; k++) this._p8Vehicles.push({ path: p, phase: k / n + ((p.e.from * 3 + p.e.to) % 7) / 11, dir: k % 2 ? -1 : 1 });
    }
    this._p8InfraBuilt = this.world;
  }

  _updateVehiclesP8() {
    const lists = { vehicle: [] };
    const t = this.animTime;
    for (const v of this._p8Vehicles || []) {
      const pl = v.path.pl, e = v.path.e;
      const speed = e.level === 1 ? 1.6 : e.level === 2 ? 3.2 : 5.0; // Welt-Einheiten pro Sekunde
      let u = (v.phase + v.dir * t * speed / Math.max(1, pl.length)) % 1;
      if (u < 0) u += 1;
      const p = samplePolyline(pl, u * pl.length);
      const y = this._p8GroundY(p.x, p.z, 0.30);
      const rot = Math.atan2(p.tx * v.dir, p.tz * v.dir);
      const s = e.level === 1 ? 0.55 : e.level === 2 ? 0.7 : 0.8;
      const col = e.level === 1 ? [0.95, 0.78, 0.42] : e.level === 2 ? [0.25, 0.22, 0.22] : [0.92, 0.96, 1.0];
      lists.vehicle.push([p.x, y, p.z, rot, s * (e.level >= 2 ? 0.8 : 1), s, s * (e.level >= 2 ? 2.2 : 1.2), e.level, col[0], col[1], col[2], 1]);
    }
    this._uploadInstances(this.p8Meshes.vehicle, new Float32Array(lists.vehicle.flat()));
    this.p8VehicleCount = lists.vehicle.length;
  }

  /**
   * Phase 8: Stadtstufen. [{ provinceId|province_id, x, z, tier 0..3, epoch 0..3, industrialUtilization|industrial_utilization, nationColor|nation_color }]
   */
  setCityTiers(cities) {
    this._p8State();
    const out = [];
    if (Array.isArray(cities)) {
      for (const c of cities) {
        if (!c || typeof c !== "object") continue;
        const pid = this._p8ProvId(c.provinceId ?? c.province_id ?? c.province ?? c.id);
        let x = +c.x, z = +(c.z ?? (c.x !== undefined ? c.y : undefined));
        if (!isFinite(x) || !isFinite(z)) {
          const an = pid >= 0 ? this._p8AnchorOf(pid) : null;
          if (!an) continue;
          x = an.x; z = an.z;
        }
        let tier = Math.round(+(c.tier ?? c.city_tier ?? c.cityTier ?? 0));
        if (!isFinite(tier)) tier = 0;
        let ep = c.epoch ?? c.epoch_id;
        ep = ep === undefined || ep === null ? this.getEpochIndex() : epochIndexOf(ep);
        if (!(ep >= 0)) ep = this.getEpochIndex();
        let util = +(c.industrialUtilization ?? c.industrial_utilization ?? c.utilization ?? 0);
        if (!isFinite(util)) util = 0;
        if (util > 1.001) util /= 100;
        const col = this._parseColor(c.nationColor ?? c.nation_color ?? c.color);
        out.push({ provinceId: pid, x, z, tier: clamp(tier, 0, 3), epoch: clamp(ep, 0, 3), industrialUtilization: clamp(util, 0, 1), nationColor: col });
      }
    }
    this.cityTiers = out;
    this._p8CityBuilt = null;
    this._p19TierEpoch = this.epoch;
    if (this._p19) this._p19.dirty = true;
    return this;
  }

  getCityTiers() { this._p8State(); return this.cityTiers.map((c) => ({ ...c, nationColor: c.nationColor ? c.nationColor.slice() : null })); }

  _buildCityTiersP8() {
    this._p8State();
    this._p8Init();
    const L = { cottage: [], block: [], tower: [], hall: [], works: [] };
    this._p8SmokeSrc = [];
    const roofByEpoch = [[0.72, 0.36, 0.22], [0.46, 0.24, 0.20], [0.30, 0.30, 0.33], [0.36, 0.52, 0.66]];
    for (const c of this.cityTiers) {
      const rng = this._rngFactory(9001 + Math.round(c.x * 13) * 31 + Math.round(c.z * 7) * 17 + c.tier);
      const nc = c.nationColor;
      const roof = roofByEpoch[c.epoch];
      const accent = nc ? [nc[0], nc[1], nc[2]] : roof;
      const baseRot = rng() * Math.PI;
      const gy = (x, z) => Math.max(0.05, this.heightAt(x, z)) - 0.04;
      const put = (list, x, z, rot, sx, sy, sz, tint) => {
        if (this.heightAt(x, z) < 0.02 && Math.hypot(x - c.x, z - c.z) > 0.5) return;
        list.push([x, gy(x, z), z, rot, sx, sy, sz, 0, tint[0], tint[1], tint[2], 1]);
      };
      const ring = (list, count, r0, r1, sMin, sMax, hMul, tint) => {
        for (let k = 0; k < count; k++) {
          const a = baseRot + (k / count) * Math.PI * 2 + (rng() - 0.5) * 0.5;
          const r = r0 + rng() * (r1 - r0);
          const s = sMin + rng() * (sMax - sMin);
          put(list, c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, baseRot + (rng() < 0.5 ? 0 : Math.PI / 2), s, s * hMul * (0.85 + rng() * 0.35), s, tint);
        }
      };
      if (c.tier === 0) {
        ring(L.cottage, 3, 0.7, 1.3, 0.9, 1.1, 1.0, roof);
      } else if (c.tier === 1) {
        put(L.tower, c.x, c.z, baseRot, 1.0, 1.0, 1.0, accent);
        ring(L.cottage, 6, 1.5, 2.4, 0.95, 1.2, 1.0, roof);
      } else if (c.tier === 2) {
        put(L.hall, c.x, c.z, baseRot, 1.3, 1.2, 1.3, accent);
        ring(L.block, 8, 1.8, 3.0, 1.0, 1.3, 1.0 + c.epoch * 0.18, roof);
        ring(L.cottage, 5, 3.2, 4.0, 0.9, 1.1, 1.0, roof);
      } else {
        put(L.works, c.x, c.z, baseRot, 1.5, 1.4, 1.5, roof);
        ring(L.block, 9, 2.4, 3.8, 1.05, 1.35, 1.0 + c.epoch * 0.15, roof);
        ring(L.works, 2, 3.4, 4.4, 0.8, 1.0, 1.0, roof);
        if (c.industrialUtilization > 0.35) {
          const n = 4 + Math.round(c.industrialUtilization * 5);
          for (let k = 0; k < n; k++) this._p8SmokeSrc.push({ x: c.x + 0.9, z: c.z - 0.9, y: gy(c.x, c.z) + 4.6, phase: k / n, seed: rng() });
        }
      }
    }
    for (const k of Object.keys(L)) this._uploadInstances(this.p8Meshes[k], new Float32Array(L[k].flat()));
    this._p8CityBuilt = this.world;
    this._p8CityEpoch = this.epoch;
  }

  _updateSmokeP8() {
    const arr = [];
    const t = this.animTime;
    for (const s of this._p8SmokeSrc || []) {
      const u = (s.phase + t * 0.22) % 1;
      const x = s.x + u * 1.6 + Math.sin(t * 0.7 + s.seed * 9) * 0.25;
      const z = s.z + u * 0.7;
      const y = s.y + u * 4.2;
      const sc = 0.45 + u * 1.25;
      const g = 0.62 + u * 0.22;
      arr.push([x, y, z, s.seed * 6.28, sc, sc * 0.8, sc, 0, g, g, g * 1.02, 1]);
    }
    this._uploadInstances(this.p8Meshes.smoke, new Float32Array(arr.flat()));
    this.p8SmokeCount = arr.length;
  }

  _drawInfrastructureP8(L) {
    this._p8State();
    const res = { draws: 0, tris: 0, inst: 0 };
    if (!this.infrastructureVisible) return res;
    if (!this.infraEdges.length && !this.infraHubs.length) return res;
    if (this._p8InfraBuilt !== this.world) this._buildInfrastructureP8();
    this._p8Init();
    const gl = this.gl;
    const rp = this.prog.ribbon;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-2, -3);
    const cols = { 1: [0.80, 0.62, 0.36], 2: [0.20, 0.19, 0.20], 3: [0.30, 0.34, 0.46] };
    for (const lv of [1, 2, 3]) {
      const rb = this.p8Ribbons[lv];
      if (!rb || !rb.count) continue;
      gl.useProgram(rp.p);
      gl.uniformMatrix4fv(rp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform1i(rp.u.uMode, 4 + lv);
      gl.uniform1f(rp.u.uTime, this.animTime);
      gl.uniform3fv(rp.u.uColor, cols[lv]);
      gl.uniform1f(rp.u.uOpacity, this.overlay === "trade" ? 0.55 : 1.0);
      gl.uniform3fv(rp.u.uFogColor, L.fog);
      gl.uniform3fv(rp.u.uCamPos, this.camera.eye);
      gl.uniform1f(rp.u.uFogDensity, L.fogDensity);
      gl.bindVertexArray(rb.vao);
      gl.drawArrays(gl.TRIANGLES, 0, rb.count);
      res.draws++; res.tris += rb.count / 3;
    }
    gl.polygonOffset(-1, -1);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.disable(gl.BLEND);
    return res;
  }

  _drawPhase8Instances(ip, L, sunDir) {
    this._p8State();
    const res = { draws: 0, tris: 0, inst: 0 };
    const wantInfra = this.infrastructureVisible && (this.infraEdges.length || this.infraHubs.length);
    // Phase 19: Stadtstufen steuern die einheitliche Siedlungsdarstellung.
    if (!wantInfra) { this.p8VehicleCount = 0; return res; }
    this._p8Init();
    if (wantInfra && this._p8InfraBuilt !== this.world) this._buildInfrastructureP8();
    const gl = this.gl;
    gl.useProgram(ip.p);
    const draw = (name) => {
      const m = this.p8Meshes[name];
      if (!m || !m.instances) return;
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, m.instances);
      res.draws++; res.tris += m.triangles * m.instances; res.inst += m.instances;
    };
    if (wantInfra) {
      this._updateVehiclesP8();
      draw("hub");
      draw("vehicle");
    } else this.p8VehicleCount = 0;
    gl.bindVertexArray(null);
    return res;
  }

  // ---------------- Phase 8 Overlays
  _p8SetOverlayData(key, values) {
    if (!this._p8OverlayData) this._p8OverlayData = {};
    if (values === null) { this._p8OverlayData[key] = null; }
    else if (values && typeof values.length === "number") this._p8OverlayData[key] = Array.from(values, (v) => +v);
    this._p8OverlayDirty = true;
  }

  _p8OverlayValues(key) {
    const w = this.world;
    const P = Math.min(w.provinces.length, PROV_TEX_W);
    const ov = this._p8OverlayData && this._p8OverlayData[key];
    const props = {
      infrastructure: ["infrastructure", "infra_level", "infraLevel", "infrastructure_level"],
      unemployment: ["unemployment", "unemployment_rate", "unemploymentRate"],
      supply_bottleneck: ["supply_bottleneck", "supplyBottleneck", "bottleneck"],
    }[key];
    const vals = new Float32Array(P);
    let explicit = false;
    for (let i = 0; i < P; i++) {
      const pr = w.provinces[i];
      let v;
      if (ov && ov[i] !== undefined && isFinite(ov[i])) { v = ov[i]; explicit = true; }
      else {
        for (const k of props) if (pr[k] !== undefined && isFinite(+pr[k])) { v = +pr[k]; explicit = true; break; }
      }
      if (v === undefined) {
        // deterministischer Demo-Fallback aus Weltmerkmalen
        const nb = (pr.neighbors && pr.neighbors.length) || 3;
        const h1 = ((Math.sin(i * 12.9898 + 78.233) * 43758.5453) % 1 + 1) % 1;
        const h2 = ((Math.sin(i * 39.346 + 11.135) * 24634.6345) % 1 + 1) % 1;
        if (key === "infrastructure") v = clamp(Math.floor(h1 * 2.2 + (pr.trade || 0) * 1.6 + (nb - 3) * 0.25), 0, 3) / 3;
        else if (key === "unemployment") v = clamp(0.04 + 0.22 * (pr.unrest || 0) + 0.18 * h2 + 0.08 * (1 - (pr.prosperity ?? 0.5)), 0, 0.45) / 0.45;
        else v = clamp(0.15 + 0.55 * h1 * h2 + 0.35 * (1 - clamp(pr.supply ?? 0.6, 0, 1)) + 0.15 * (pr.trade || 0), 0, 1);
      }
      vals[i] = v;
    }
    if (explicit) {
      let mx = 0;
      for (let i = 0; i < P; i++) mx = Math.max(mx, vals[i]);
      if (key === "infrastructure" && mx > 1.001) for (let i = 0; i < P; i++) vals[i] = vals[i] / Math.max(3, mx);
      else if (mx > 1.001) for (let i = 0; i < P; i++) vals[i] = vals[i] / (mx > 100 ? 100 : mx);
    }
    for (let i = 0; i < P; i++) vals[i] = clamp(vals[i], 0, 1);
    return vals;
  }

  _p8WriteOverlayRows() {
    // wird aus _updateProvData aufgerufen
  }

  // ---------------- Phase 8 Fokus-Kamera
  _focusProvinceP8(provinceId, durationMs) {
    const id = this._p8ProvId(provinceId);
    const a = id >= 0 ? this._p8AnchorOf(id) : null;
    if (!a) return this;
    const c = this.camera;
    c.cancelAnimation();
    this._fly = null;
    const dur = isFinite(+durationMs) ? Math.max(0, +durationMs) : 700;
    const targetDist = clamp(c.dist * 0.55, 26, 60);
    const to = { x: a.x, z: a.z, dist: Math.min(c.dist, targetDist) };
    if (dur === 0) {
      c.target.x = to.x; c.target.z = to.z; c.dist = to.dist;
      c.goal.x = to.x; c.goal.z = to.z; c.goal.dist = to.dist;
      this._focus8 = null;
      return this;
    }
    this._focus8 = { from: { x: c.target.x, z: c.target.z, dist: c.dist }, to, t0: performance.now(), dur, provinceId: id };
    c.goal.x = c.target.x; c.goal.z = c.target.z; c.goal.dist = c.dist;
    return this;
  }

  _cancelFocus8() {
    if (!this._focus8) return;
    this._focus8 = null;
    const c = this.camera;
    c.goal.x = c.target.x; c.goal.z = c.target.z; c.goal.dist = c.dist;
  }

  _updateFocus8() {
    const F = this._focus8;
    if (!F) return;
    const c = this.camera;
    const u = Math.min(1, (performance.now() - F.t0) / F.dur);
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    c.target.x = F.from.x + (F.to.x - F.from.x) * e;
    c.target.z = F.from.z + (F.to.z - F.from.z) * e;
    c.dist = Math.exp(Math.log(F.from.dist) + (Math.log(F.to.dist) - Math.log(F.from.dist)) * e);
    c.goal.x = c.target.x; c.goal.z = c.target.z; c.goal.dist = c.dist;
    if (u >= 1) this._focus8 = null;
  }

  isFocusActive() { return !!this._focus8; }

  getPhase8Stats() {
    this._p8State();
    return {
      edgeCount: this.infraEdges.length,
      hubCount: this.infraHubs.length,
      vehicleCount: this.infrastructureVisible ? (this.p8VehicleCount || 0) : 0,
      infrastructureVisible: this.infrastructureVisible,
      cityTierCount: this.cityTiers.length,
      smokeParticleCount: this.cityTiers.length ? (this.p8SmokeCount || 0) : 0,
      focusActive: !!this._focus8,
    };
  }

  _disposePhase8() {
    const gl = this.gl;
    for (const m of Object.values(this.p8Meshes || {})) if (m && m.vao) gl.deleteVertexArray(m.vao);
    for (const rb of Object.values(this.p8Ribbons || {})) if (rb && rb.vao) gl.deleteVertexArray(rb.vao);
    this.p8Meshes = {};
    this.p8Ribbons = {};
    this._p8 = null;
  }

  // ================================================================ Phase 9 API
  _p9State() {
    if (this._p9Ready) return;
    this._p9Ready = true;
    this.garrisons9 = [];
    this.fronts9 = [];
    this.pacts9 = [];
    this.militaryVisible = true;
    this.pactsVisible = true;
    this.atlasMode = false;
    this.layerVis9 = {};
    this.p9Meshes = {};
    this.p9Ribbons = {};
    this._p9OverlayData = {};
    this._p9MilBuilt = null;
    this._p9PactBuilt = null;
    this._p9FrontSegs = 0;
  }

  _p9Init() {
    this._p9State();
    if (this.p9Meshes.standard && this.gl.isVertexArray(this.p9Meshes.standard.vao)) return;
    this.p9Meshes = {
      standard: this._createInstancedMesh(meshP9Standard()),
      bar: this._createInstancedMesh(meshP9Bar()),
    };
  }

  _p9Num01(v, def) {
    if (v === undefined || v === null || v === "" || !isFinite(+v)) return def;
    let x = +v;
    if (x > 1) x = x / 100;
    return clamp(x, 0, 1);
  }

  /**
   * Phase 9: Militaerzustand.
   * garrisons: [{ provinceId|province_id, nationId|nation_id, strength 0..1 (oder 0..100), supplyHealth|supply_health 0..1, color }]
   * fronts:    [{ provA|prov_a|from|fromProv, provB|prov_b|to|toProv, pressure 0..1 }]
   * null/leer entfernt den jeweiligen Teil.
   */
  setMilitaryState(garrisons, fronts) {
    this._p9State();
    if (garrisons && !Array.isArray(garrisons) && typeof garrisons === "object") {
      const o = garrisons;
      fronts = fronts ?? o.fronts ?? o.frontlines;
      garrisons = o.garrisons ?? o.military ?? [];
    }
    const G = [];
    if (Array.isArray(garrisons)) {
      for (const g of garrisons.slice(0, 600)) {
        if (!g || typeof g !== "object") continue;
        const pid = this._p5ValidProv(g.provinceId ?? g.province_id ?? g.province ?? g.id);
        if (pid < 0) continue;
        const nid = g.nationId ?? g.nation_id ?? g.nation ?? null;
        let col = this._parseColor(g.color ?? g.nationColor ?? g.nation_color);
        if (!col) {
          const realm = nid !== null && this.world && this.world.realms[+nid] ? this.world.realms[+nid] : (this.world ? this.world.realms[this.world.provinces[pid].realm] : null);
          col = realm ? rgbArrToFloat(realm.color) : [0.8, 0.2, 0.2];
        }
        G.push({ provinceId: pid, nationId: nid === null ? null : +nid, strength: this._p9Num01(g.strength, 0.6), supplyHealth: this._p9Num01(g.supplyHealth ?? g.supply_health ?? g.supply, 1), color: col });
      }
    }
    const F = [];
    if (Array.isArray(fronts)) {
      for (const f of fronts.slice(0, 400)) {
        if (!f || typeof f !== "object") continue;
        const a = this._p5ValidProv(f.provA ?? f.prov_a ?? f.from ?? f.fromProv ?? f.from_prov ?? f.a);
        const b = this._p5ValidProv(f.provB ?? f.prov_b ?? f.to ?? f.toProv ?? f.to_prov ?? f.b);
        if (a < 0 || b < 0 || a === b) continue;
        F.push({ provA: a, provB: b, pressure: this._p9Num01(f.pressure ?? f.intensity, 0.7) });
      }
    }
    this.garrisons9 = G;
    this.fronts9 = F;
    this._p9MilBuilt = null;
    return this;
  }

  getMilitaryState() {
    this._p9State();
    return { garrisons: this.garrisons9.map((g) => ({ ...g, color: g.color.slice() })), fronts: this.fronts9.map((f) => ({ ...f })), visible: this.militaryVisible, frontSegments: this._p9FrontSegs };
  }

  _p9PactType(v) {
    if (v === undefined || v === null) return 1;
    if (typeof v === "string" && !isFinite(+v)) {
      const s = v.trim().toLowerCase().replace(/[\s-]+/g, "_");
      if (/zoll|customs|trade_union|economic/.test(s)) return 2;
      if (/vasall|vassal|tribut/.test(s)) return 3;
      if (/waffenstillstand|truce|ceasefire|armistice|peace|frieden/.test(s)) return 4;
      return 1;
    }
    const n = Math.round(+v);
    return isFinite(n) ? clamp(n, 1, 4) : 1;
  }

  /**
   * Phase 9: Diplomatie-Pakte. [{ fromProv|from_prov|from, toProv|to_prov|to, pactType|pact_type|type 1..4 oder String, strength }]
   * 1 = Verteidigungsbuendnis (blau/cyan), 2 = Zollunion (smaragdgruen), 3 = Vasall/Tribut (gold/amber), 4 = Waffenstillstand (silberweiss).
   */
  setDiplomaticPacts(pacts) {
    this._p9State();
    if (pacts && !Array.isArray(pacts) && typeof pacts === "object") pacts = pacts.pacts ?? pacts.diplomaticPacts ?? [];
    const P = [];
    if (Array.isArray(pacts)) {
      for (const p of pacts.slice(0, 300)) {
        if (!p || typeof p !== "object") continue;
        const a = this._p5ValidProv(p.fromProv ?? p.from_prov ?? p.from ?? p.provA ?? p.prov_a ?? p.a);
        const b = this._p5ValidProv(p.toProv ?? p.to_prov ?? p.to ?? p.provB ?? p.prov_b ?? p.b);
        if (a < 0 || b < 0 || a === b) continue;
        P.push({ fromProv: a, toProv: b, pactType: this._p9PactType(p.pactType ?? p.pact_type ?? p.type), strength: this._p9Num01(p.strength, 0.8) });
      }
    }
    this.pacts9 = P;
    this._p9PactBuilt = null;
    return this;
  }

  getDiplomaticPacts() {
    this._p9State();
    return { pacts: this.pacts9.map((p) => ({ ...p })), visible: this.pactsVisible };
  }

  /**
   * Phase 9: Layer-Sichtbarkeit. setLayerVisibility("military", false) oder setLayerVisibility({ military, pacts, ... }).
   * Bekannte Schluessel: military, pacts, infrastructure, convoys, frontlines, blockades, migration, tradeFlows.
   */
  setLayerVisibility(key, visible) {
    this._p9State();
    if (key && typeof key === "object") {
      for (const [k, v] of Object.entries(key)) this.setLayerVisibility(k, v);
      return this;
    }
    if (typeof key !== "string") return this;
    const on = !!visible;
    const k = key.trim();
    const kl = k.toLowerCase();
    if (kl === "military" || kl === "garrisons" || kl === "fronts") this.militaryVisible = on;
    else if (kl === "pacts" || kl === "diplomaticpacts" || kl === "diplomatic_pacts") this.pactsVisible = on;
    else if (kl === "infrastructure") this.setInfrastructureVisible(on);
    else if (kl === "convoys") this.setShowConvoys(on);
    else if (kl === "frontlines") this.setShowFrontlines(on);
    else if (kl === "blockades") this.setShowBlockades(on);
    else if (kl === "migration" || kl === "migrationflows") this.setShowMigrationFlows(on);
    else if (kl === "tradeflows" || kl === "trade_flows") this.setShowTradeFlows(on);
    else if (kl === "ecologyfx" || kl === "ecology_fx") { this._p10State(); this.ecologyFXVisible = on; }
    else if (kl === "maritime" || kl === "maritimeroutes" || kl === "maritime_routes" || kl === "ports") { this._p11State(); this.maritimeVisible = on; }
    else if (kl === "demographics" || kl === "demographic" || kl === "demografie" || kl === "demography") { this._p12State(); this.demographicsVisible = on; }
    else if (kl === "energy" || kl === "energygrid" || kl === "energy_grid" || kl === "power" || kl === "energie") { this._p13State(); this.energyVisible13 = on; }
    else if (kl === "crisis" || kl === "crises" || kl === "disaster" || kl === "disasters" || kl === "krise") { this._p14State(); this.crisisVisible14 = on; }
    else if (kl === "intel" || kl === "intelligence" || kl === "info" || kl === "media" || kl === "aufklaerung") { this._p15State(); this.intelVisible15 = on; }
    else if (kl === "health" || kl === "healthcare" || kl === "epidemic" || kl === "epidemics" || kl === "gesundheit") { this._p16State(); this.healthVisible16 = on; }
    else if (kl === "justice" || kl === "justiz") { this._p17State(); this.justiceVisible17 = on; }
    else if (kl === "science" || kl === "wissenschaft") { this._p18State(); this.scienceVisible18 = on; }
    this.layerVis9[k] = on;
    return this;
  }

  /** Phase 13: Alias fuer setLayerVisibility (Brief-kompatibel). */
  setLayerVisible(key, visible) { return this.setLayerVisibility(key, visible); }

  getLayerVisibility() {
    this._p9State();
    this._p8State();
    return {
      ...this.layerVis9,
      military: this.militaryVisible,
      pacts: this.pactsVisible,
      infrastructure: this.infrastructureVisible,
      convoys: !!this.showConvoys,
      frontlines: !!this.showFrontlines,
      blockades: !!this.showBlockades,
      migration: !!this.showMigrationFlows,
      tradeFlows: !!this.showTradeFlows,
      ecologyFX: (this._p10State(), !!this.ecologyFXVisible),
      maritime: (this._p11State(), !!this.maritimeVisible),
      demographics: (this._p12State(), !!this.demographicsVisible),
      energy: (this._p13State(), !!this.energyVisible13),
      crisis: (this._p14State(), !!this.crisisVisible14),
      intel: (this._p15State(), !!this.intelVisible15),
      health: (this._p16State(), !!this.healthVisible16),
      justice: (this._p17State(), !!this.justiceVisible17),
      science: (this._p18State(), !!this.scienceVisible18),
    };
  }

  setAtlasMode(enabled) { this._p9State(); this.atlasMode = !!enabled; return this; }
  getAtlasMode() { this._p9State(); return !!this.atlasMode; }

  getPhase9Stats() {
    this._p9State();
    return {
      garrisonCount: this.garrisons9.length,
      frontCount: this.fronts9.length,
      pactCount: this.pacts9.length,
      atlasMode: !!this.atlasMode,
      militaryVisible: !!this.militaryVisible,
      pactsVisible: !!this.pactsVisible,
    };
  }

  _p9SetOverlayData(key, values) {
    this._p9State();
    if (values === null) this._p9OverlayData[key] = null;
    else if (values && typeof values.length === "number") this._p9OverlayData[key] = Array.from(values, (v) => +v);
  }

  _p9OverlayValues(key) {
    this._p9State();
    const w = this.world;
    const P = Math.min(w.provinces.length, PROV_TEX_W);
    const props = {
      institutions: ["institutions", "institution_quality", "institutionQuality", "institutions_quality"],
      corruption: ["corruption", "corruption_index", "corruptionIndex"],
      supply_lines: ["supply_lines", "supplyLines", "supply_line_health", "supplyLineHealth"],
    }[key];
    const ov = this._p9OverlayData[key];
    const vals = new Float32Array(P);
    let explicit = false;
    const hsh = (i, s) => ((Math.sin(i * 12.9898 + s * 78.233) * 43758.5453) % 1 + 1) % 1;
    for (let i = 0; i < P; i++) {
      const pr = w.provinces[i];
      let v;
      if (ov && ov[i] !== undefined && isFinite(ov[i])) { v = ov[i]; explicit = true; }
      else {
        for (const k of props) if (pr[k] !== undefined && isFinite(+pr[k])) { v = +pr[k]; explicit = true; break; }
      }
      if (v === undefined) {
        // deterministischer, kontrastreicher Demo-Fallback: Reichsbasis + Provinzstreuung, auf 0..1 gespreizt
        const r = pr.realm ?? 0;
        if (key === "institutions") v = 0.15 + 0.7 * hsh(r + 1, 3.1) * 0.6 + 0.4 * hsh(i + 1, 7.7) * 0.7 + 0.1 * (pr.prosperity ?? 0.5);
        else if (key === "corruption") v = 0.1 + 0.55 * (1 - hsh(r + 1, 3.1)) + 0.45 * hsh(i + 1, 5.3) + 0.15 * (pr.unrest ?? 0);
        else v = 0.1 + 0.5 * hsh(i + 1, 9.1) + 0.4 * clamp(pr.supply ?? 0.6, 0, 1) * hsh(r + 1, 2.2);
      }
      vals[i] = v;
    }
    if (explicit) {
      let mx = 0;
      for (let i = 0; i < P; i++) mx = Math.max(mx, vals[i]);
      if (mx > 1.001) for (let i = 0; i < P; i++) vals[i] = vals[i] / (mx > 100 ? 100 : mx);
    } else if (P > 1) {
      // Demo-Werte auf vollen Kontrast spreizen
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < P; i++) { mn = Math.min(mn, vals[i]); mx = Math.max(mx, vals[i]); }
      const span = mx - mn;
      for (let i = 0; i < P; i++) vals[i] = span > 1e-6 ? (vals[i] - mn) / span : 0.5;
    }
    for (let i = 0; i < P; i++) vals[i] = clamp(vals[i], 0, 1);
    return vals;
  }

  _p9UploadRibbon(key, verts) {
    const gl = this.gl;
    let rb = this.p9Ribbons[key];
    if (!rb || !gl.isVertexArray(rb.vao)) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = this._buffer(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
      gl.bindVertexArray(null);
      rb = this.p9Ribbons[key] = { vao, buf, count: 0 };
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, rb.buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    }
    rb.count = verts.length / 7;
  }

  _buildMilitaryP9() {
    this._p9Init();
    const out = [];
    let segCount = 0;
    if (this.world) {
      for (const f of this.fronts9) {
        let segs = this._p5Border(f.provA, f.provB);
        if (!segs.length) {
          const pa = this._provAnchor(f.provA), pb = this._provAnchor(f.provB);
          if (!pa || !pb) continue;
          const mx = (pa.x + pb.x) / 2, mz = (pa.z + pb.z) / 2;
          let dx = pb.x - pa.x, dz = pb.z - pa.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
          const half = clamp(l * 0.22, 3, 8);
          segs = [[mx + dz * half, mz - dx * half, mx - dz * half, mz + dx * half]];
        }
        const hw = (1.7 + f.pressure * 0.9) * 0.42; // Phase 20: schlankere Frontbaender
        const yFn = (x, z) => Math.max(this.heightAt(x, z), SEA_Y) + 1.6; // klar ueber Strassen/Bahn (kein Z-Fighting)
        let vAcc = 0;
        for (const s of segs) {
          let dx = s[2] - s[0], dz = s[3] - s[1];
          const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
          const ex = dx * 0.5, ez = dz * 0.5;
          const x0 = s[0] - ex, z0 = s[1] - ez, x1 = s[2] + ex, z1 = s[3] + ez;
          const nx = -dz * hw, nz = dx * hw;
          const e = l + 1.0;
          const L0 = [x0 + nx, yFn(x0 + nx, z0 + nz), z0 + nz, -1, vAcc, 0, f.pressure];
          const R0 = [x0 - nx, yFn(x0 - nx, z0 - nz), z0 - nz, 1, vAcc, 0, f.pressure];
          const L1 = [x1 + nx, yFn(x1 + nx, z1 + nz), z1 + nz, -1, vAcc + e, 0, f.pressure];
          const R1 = [x1 - nx, yFn(x1 - nx, z1 - nz), z1 - nz, 1, vAcc + e, 0, f.pressure];
          out.push(...L0, ...R0, ...L1, ...R0, ...R1, ...L1);
          vAcc += l; segCount++;
        }
      }
    }
    this._p9FrontSegs = segCount;
    this._p9UploadRibbon("fronts", new Float32Array(out));
    this._p9MilBuilt = this.world;
  }

  _updateGarrisonsP9() {
    this._p9Init();
    const std = [], bars = [];
    const eye = this.camera.eye, tg = this.camera.target;
    let rx = -(eye[2] - tg.z), rz = eye[0] - tg.x;
    const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    const rot = Math.atan2(-rz, rx); // lokale +x-Achse zeigt entlang Kamera-rechts
    for (const g of this.garrisons9) {
      const a = this._provAnchor(g.provinceId);
      if (!a) continue;
      const y = Math.max(this.heightAt(a.x, a.z), SEA_Y) + 0.1;
      const s = (1.9 + 1.1 * g.strength) * 0.42 * clamp(this.camera.dist / 160, 0.6, 1.2); // Phase 20: massstabsgetreue Standarten
      std.push([a.x, y, a.z, rot, s, s, s, 0, g.color[0], g.color[1], g.color[2], 1]);
      // Staerke-Balken (oben) und Nachschub-Balken (unten), kamerazugewandt, Fuellung von links
      const W = 4.6 * s / 2.4, top = y + 5.0 * s;
      const strCol = [0.95, 0.93, 0.86];
      const sh = g.supplyHealth;
      const supCol = sh < 0.35 ? [0.95, 0.18, 0.12] : sh < 0.65 ? [0.98, 0.70, 0.16] : [0.30, 0.86, 0.42];
      const rows = [[top, g.strength, strCol], [top - 0.62 * s / 1.6 * 1.4, sh, supCol]];
      for (const [yy, val, col] of rows) {
        // Hintergrund
        bars.push([a.x - rx * W * 0.5 - rx * 0.12, yy, a.z - rz * W * 0.5 - rz * 0.12, rot, W + 0.24, 0.56, 1, 0, 0.06, 0.05, 0.05, 1]);
        const fw = Math.max(0.04, W * val);
        const off = -W * 0.5 + fw * 0.5;
        bars.push([a.x + rx * off, yy + 0.0, a.z + rz * off, rot, fw, 0.38, 1, 1, col[0], col[1], col[2], 1]);
      }
    }
    // Phase 20: Status-/Nachschubbalken nur bei bars === true und dist < 120, dann schlank
    const showBars = this._p20Vis().bars && this.camera.dist < 120;
    if (showBars) {
      for (let i = 0; i < bars.length; i++) {
        const b = bars[i];
        b[4] *= 0.62;                       // schmaler
        b[5] = (i % 2 === 0) ? 0.16 : 0.10;  // flacher Hintergrund / Fuellung
      }
    }
    this._p20BarInstances = showBars ? bars.length : 0;
    this._uploadInstances(this.p9Meshes.standard, new Float32Array(std.flat()));
    this._uploadInstances(this.p9Meshes.bar, new Float32Array(showBars ? bars.flat() : []));
  }

  _buildPactsP9() {
    const out = [];
    if (this.world) {
      for (const p of this.pacts9) {
        const a = this._provAnchor(p.fromProv), b = this._provAnchor(p.toProv);
        if (!a || !b) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.5) continue;
        const width = (1.8 + 1.4 * p.strength) * 0.42; // Phase 20: schlankere Pakt-Boegen
        const apex = clamp(len * 0.30, 7.0, 36) * (0.9 + 0.2 * p.strength); // hoeher gewoelbt als Handelsboegen
        const y0 = Math.max(SEA_Y, this.heightAt(a.x, a.z)) + 3.2;
        const y1 = Math.max(SEA_Y, this.heightAt(b.x, b.z)) + 3.2;
        const n = Math.max(12, Math.min(56, Math.ceil(len / 2.0)));
        const nx = -dz / len, nz = dx / len;
        const rows = [];
        let acc = 0, prev = null;
        for (let k = 0; k <= n; k++) {
          const t = k / n;
          const x = a.x + dx * t, z = a.z + dz * t;
          let y = y0 + (y1 - y0) * t + 4 * apex * t * (1 - t);
          y = Math.max(y, this.heightAt(x, z) + 2.4);
          if (prev) acc += Math.hypot(x - prev[0], y - prev[1], z - prev[2]);
          prev = [x, y, z];
          const hw = width * 0.5 * (0.8 + 0.2 * Math.sin(t * Math.PI));
          rows.push([x + nx * hw, y, z + nz * hw, x - nx * hw, y, z - nz * hw, acc]);
        }
        for (let k = 0; k < n; k++) {
          const r0 = rows[k], r1 = rows[k + 1];
          const L0 = [r0[0], r0[1], r0[2], -1, r0[6], p.pactType, p.strength], R0 = [r0[3], r0[4], r0[5], 1, r0[6], p.pactType, p.strength];
          const L1 = [r1[0], r1[1], r1[2], -1, r1[6], p.pactType, p.strength], R1 = [r1[3], r1[4], r1[5], 1, r1[6], p.pactType, p.strength];
          out.push(...L0, ...R0, ...L1, ...R0, ...R1, ...L1);
        }
      }
    }
    this._p9UploadRibbon("pacts", new Float32Array(out));
    this._p9PactBuilt = this.world;
  }

  _drawPhase9Ribbons(L, kind) {
    this._p9State();
    const res = { draws: 0, tris: 0 };
    const key = kind === 0 ? "fronts" : "pacts";
    if (kind === 0) {
      if (!this.militaryVisible || !this.fronts9.length || !this._p20Vis().armies) return res;
      if (this._p9MilBuilt !== this.world || !this.p9Ribbons.fronts) this._buildMilitaryP9();
    } else {
      if (!this.pactsVisible || !this.pacts9.length) return res;
      if (this._p9PactBuilt !== this.world || !this.p9Ribbons.pacts) this._buildPactsP9();
    }
    const rb = this.p9Ribbons[key];
    if (!rb || !rb.count) return res;
    const gl = this.gl, sp = this.prog.p9;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (kind === 0) gl.disable(gl.DEPTH_TEST); // Fronten bleiben ueber Relief und Staedten lesbar
    gl.useProgram(sp.p);
    gl.uniformMatrix4fv(sp.u.uViewProj, false, this.camera.viewProj);
    gl.uniform1f(sp.u.uTime, this.animTime);
    gl.uniform1i(sp.u.uKind, kind);
    gl.uniform3fv(sp.u.uFogColor, L.fog);
    gl.uniform3fv(sp.u.uCamPos, this.camera.eye);
    gl.uniform1f(sp.u.uFogDensity, L.fogDensity);
    gl.bindVertexArray(rb.vao);
    gl.drawArrays(gl.TRIANGLES, 0, rb.count);
    res.draws++; res.tris += rb.count / 3;
    if (kind === 0) gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    return res;
  }

  _drawGarrisonsP9(ip) {
    this._p9State();
    const res = { draws: 0, tris: 0, inst: 0 };
    if (!this.militaryVisible || !this.garrisons9.length || !this._p20Vis().armies) return res;
    this._p9Init();
    if (this._p9MilBuilt !== this.world) this._buildMilitaryP9();
    this._updateGarrisonsP9();
    const gl = this.gl;
    gl.useProgram(ip.p);
    for (const n of ["standard", "bar"]) {
      const m = this.p9Meshes[n];
      if (!m || !m.instances) continue;
      this._p20Count.nonSettlement += m.instances;
      if (n === "bar") this._p20Count.bars += m.instances;
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, m.instances);
      res.draws++; res.tris += m.triangles * m.instances; res.inst += m.instances;
    }
    gl.bindVertexArray(null);
    return res;
  }

  _disposePhase9() {
    const gl = this.gl;
    for (const m of Object.values(this.p9Meshes || {})) if (m && m.vao) gl.deleteVertexArray(m.vao);
    for (const rb of Object.values(this.p9Ribbons || {})) if (rb && rb.vao) gl.deleteVertexArray(rb.vao);
    this.p9Meshes = {};
    this.p9Ribbons = {};
  }


  // ================================================================ Phase 10 API
  _p10State() {
    if (this._p10Ready) return;
    this._p10Ready = true;
    this.ecologyState10 = [];
    this._p10EcoByProv = null;
    this._p10OverlayData = {};
    this.ecologyFXVisible = true;
    this.cameraBookmarks10 = [];
    this.tour10 = null;
    this._p10FlyBookmark = null;
    this.texEco10 = null;
    this._p10EcoDirty = true;
  }

  _p10Num01(v) {
    if (v === undefined || v === null || v === "" || typeof v === "boolean" || !isFinite(+v)) return undefined;
    let x = +v;
    if (x > 1) x = x / 100;
    return clamp(x, 0, 1);
  }

  /**
   * Phase 10: Oekologie-Zustand je Provinz.
   * provinces: [{ provinceId|province_id, forestCover|forest_cover, soilFertility|soil_fertility, pollutionIndex|pollution_index }] (0..1, auch 0..100)
   * null/leer entfernt den Zustand (Relief-Modulation aus).
   */
  setEcologyState(provinces) {
    this._p10State();
    if (provinces && !Array.isArray(provinces) && typeof provinces === "object") provinces = provinces.provinces ?? provinces.ecologyState ?? provinces.ecology_state ?? [];
    const out = [];
    if (Array.isArray(provinces)) {
      for (const e of provinces.slice(0, 4096)) {
        if (!e || typeof e !== "object") continue;
        const pid = this._p5ValidProv(e.provinceId ?? e.province_id ?? e.province ?? e.id);
        if (pid < 0) continue;
        out.push({
          provinceId: pid,
          forestCover: this._p10Num01(e.forestCover ?? e.forest_cover ?? e.forest) ?? 0.5,
          soilFertility: this._p10Num01(e.soilFertility ?? e.soil_fertility ?? e.fertility) ?? 0.5,
          pollutionIndex: this._p10Num01(e.pollutionIndex ?? e.pollution_index ?? e.pollution) ?? 0,
        });
      }
    }
    this.ecologyState10 = out;
    const m = new Map();
    for (const e of out) m.set(e.provinceId, e);
    this._p10EcoByProv = m;
    this._p10EcoDirty = true;
    return this;
  }

  getEcologyState() {
    this._p10State();
    return this.ecologyState10.map((e) => ({ ...e }));
  }

  _p10SetOverlayData(key, values) {
    this._p10State();
    if (values === null) this._p10OverlayData[key] = null;
    else if (values && typeof values.length === "number") this._p10OverlayData[key] = Array.from(values, (v) => +v);
    this._p10EcoDirty = true;
  }

  _p10OverlayValues(key) {
    this._p10State();
    const w = this.world;
    const P = Math.min(w.provinces.length, PROV_TEX_W);
    const vals = new Float32Array(P);
    const ov = this._p10OverlayData[key];
    const props = {
      culture: ["cultural_influence", "culturalInfluence", "culture_influence", "cultureInfluence"],
      literacy: ["literacy", "literacy_rate", "literacyRate"],
      ecology: ["ecology", "ecology_health", "ecologyHealth"],
    }[key];
    const hsh = (i, s) => ((Math.sin(i * 12.9898 + s * 78.233) * 43758.5453) % 1 + 1) % 1;
    let explicit = false;
    const eco = this._p10EcoByProv;
    for (let i = 0; i < P; i++) {
      const pr = w.provinces[i];
      let v;
      if (ov && ov[i] !== undefined && isFinite(ov[i])) { v = ov[i]; explicit = true; }
      else {
        for (const k of props) if (pr[k] !== undefined && isFinite(+pr[k])) { v = +pr[k]; explicit = true; break; }
      }
      if (v === undefined && key === "ecology" && eco && eco.has(i)) {
        const e = eco.get(i);
        v = 0.45 * e.forestCover + 0.3 * e.soilFertility + 0.25 * (1 - e.pollutionIndex);
        explicit = true;
      }
      if (v === undefined) {
        // deterministischer, kontrastreicher Demo-Fallback: grossraeumige Muster ueber Provinzlage + Reichsanteil
        const cx = pr.centroid ? pr.centroid[0] : 0, cz = pr.centroid ? pr.centroid[1] : 0;
        const r = pr.realm ?? 0;
        if (key === "culture") v = 0.5 + 0.32 * Math.sin(cx * 0.045 + 0.8) * Math.cos(cz * 0.038 - 0.3) + 0.18 * (hsh(r + 1, 4.2) - 0.5) + 0.1 * (hsh(i + 1, 1.9) - 0.5);
        else if (key === "literacy") v = 0.5 + 0.34 * Math.cos(cx * 0.036 - 1.1) * Math.sin(cz * 0.05 + 0.6) + 0.2 * ((pr.prosperity ?? 0.5) - 0.5) + 0.1 * (hsh(i + 1, 6.4) - 0.5);
        else v = 0.5 + 0.34 * Math.sin(cx * 0.03 + cz * 0.041 + 1.7) + 0.16 * (clamp(pr.fertility ?? 0.5, 0, 1) - 0.5) + 0.1 * (hsh(i + 1, 8.8) - 0.5);
      }
      vals[i] = v;
    }
    if (explicit) {
      let mx = 0;
      for (let i = 0; i < P; i++) mx = Math.max(mx, vals[i]);
      if (mx > 1.001) for (let i = 0; i < P; i++) vals[i] = vals[i] / (mx > 100 ? 100 : mx);
    } else if (P > 1) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < P; i++) { mn = Math.min(mn, vals[i]); mx = Math.max(mx, vals[i]); }
      const span = mx - mn;
      for (let i = 0; i < P; i++) vals[i] = span > 1e-6 ? (vals[i] - mn) / span : 0.5;
    }
    for (let i = 0; i < P; i++) vals[i] = clamp(isFinite(vals[i]) ? vals[i] : 0.5, 0, 1);
    return vals;
  }

  _p10EnsureTex() {
    this._p10State();
    const gl = this.gl;
    if (this.texEco10 && gl.isTexture(this.texEco10)) return;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PROV_TEX_W, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.texEco10 = t;
    this._p10EcoDirty = true;
  }

  _p10Upload() {
    this._p10EnsureTex();
    if (!this._p10EcoDirty) return;
    const gl = this.gl;
    const data = new Uint8Array(PROV_TEX_W * 2 * 4);
    if (this.world) {
      const P = Math.min(this.world.provinces.length, PROV_TEX_W);
      const c = this._p10OverlayValues("culture"), l = this._p10OverlayValues("literacy"), e = this._p10OverlayValues("ecology");
      const eco = this._p10EcoByProv;
      const b = (v) => Math.round(clamp(v, 0, 1) * 255);
      for (let i = 0; i < P; i++) {
        const o = i * 4;
        data[o] = b(c[i]); data[o + 1] = b(l[i]); data[o + 2] = b(e[i]); data[o + 3] = 255;
        const s = eco && eco.get(i);
        const o1 = (PROV_TEX_W + i) * 4;
        if (s) { data[o1] = b(s.forestCover); data[o1 + 1] = b(s.soilFertility); data[o1 + 2] = b(s.pollutionIndex); data[o1 + 3] = 255; }
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texEco10);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PROV_TEX_W, 2, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this._p10EcoDirty = false;
  }

  _p10BindTerrain(pr) {
    this._p10State();
    this._p10Upload();
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, this.texEco10);
    if (pr.u.uEco10) gl.uniform1i(pr.u.uEco10, 5);
    if (pr.u.uEcologyFX) gl.uniform1f(pr.u.uEcologyFX, this.ecologyFXVisible ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
  }

  // ---------------- Phase 10: Kamera-Pose, Bookmarks, Tour
  getCameraPose() {
    const c = this.camera;
    const f = (v) => (isFinite(v) ? Math.round(v * 1000) / 1000 : 0);
    return { yaw: f(c.yaw * 180 / Math.PI), pitch: f(c.pitch * 180 / Math.PI), distance: f(c.dist), targetX: f(c.target.x), targetZ: f(c.target.z) };
  }

  /**
   * Phase 10: Kamera-Bookmarks setzen. [{ id, name, yaw, pitch, distance, targetX, targetZ }]
   * Akzeptiert auch target: [x, y, z]. Ungueltige Eintraege werden uebersprungen; null/leer leert die Liste.
   */
  setCameraBookmarks(list) {
    this._p10State();
    if (list && !Array.isArray(list) && typeof list === "object") list = list.bookmarks ?? list.cameraBookmarks ?? [];
    const out = [];
    if (Array.isArray(list)) {
      list.slice(0, 64).forEach((b, i) => {
        if (!b || typeof b !== "object") return;
        const num = (v) => (v !== undefined && v !== null && v !== "" && isFinite(+v) ? +v : undefined);
        const bm = {
          id: b.id !== undefined && b.id !== null ? b.id : i,
          name: typeof b.name === "string" ? b.name : "Bookmark " + (out.length + 1),
        };
        const tx = num(b.targetX ?? b.target_x ?? (Array.isArray(b.target) ? b.target[0] : undefined));
        const tz = num(b.targetZ ?? b.target_z ?? (Array.isArray(b.target) ? b.target[b.target.length > 2 ? 2 : 1] : undefined));
        const yaw = num(b.yaw), pitch = num(b.pitch), dist = num(b.distance ?? b.dist);
        if (tx === undefined && tz === undefined && yaw === undefined && pitch === undefined && dist === undefined) return;
        if (tx !== undefined) bm.targetX = tx;
        if (tz !== undefined) bm.targetZ = tz;
        if (yaw !== undefined) bm.yaw = yaw;
        if (pitch !== undefined) bm.pitch = pitch;
        if (dist !== undefined) bm.distance = dist;
        out.push(bm);
      });
    }
    this.cameraBookmarks10 = out;
    if (this.tour10 && !out.length) this.playCameraTour(false);
    return this;
  }

  getCameraBookmarks() {
    this._p10State();
    return this.cameraBookmarks10.map((b) => ({ ...b }));
  }

  _p10FindBookmark(idOrIndex) {
    const L = this.cameraBookmarks10;
    if (!L.length || idOrIndex === undefined || idOrIndex === null) return -1;
    let k = L.findIndex((b) => b.id === idOrIndex);
    if (k < 0) k = L.findIndex((b) => String(b.id) === String(idOrIndex));
    if (k < 0 && typeof idOrIndex === "number" && Number.isInteger(idOrIndex) && idOrIndex >= 0 && idOrIndex < L.length) k = idOrIndex;
    return k;
  }

  _p10StopFlights() {
    this._fly = null;
    this._focus8 = null;
    this.camera.anim = null;
  }

  /** Phase 10: sanfte kubisch gedaempfte Fahrt zu einem Bookmark (id oder Index). */
  flyToBookmark(idOrIndex, durationMs = 900) {
    this._p10State();
    if (this.tour10) this._p10EndTour(false);
    const k = this._p10FindBookmark(idOrIndex);
    if (k < 0) return this;
    this._p10StopFlights();
    const dur = durationMs === undefined || durationMs === null || !isFinite(+durationMs) ? 900 : Math.max(0, +durationMs);
    this.camera.startFlight10(this.cameraBookmarks10[k], dur);
    this._p10FlyBookmark = this.camera.flight10 ? k : null;
    return this;
  }

  /**
   * Phase 10: Praesentations-Tour durch die Bookmarks.
   * options: { segmentMs = 2600, holdMs = 800, loop = true }
   */
  playCameraTour(enabled, options = {}) {
    this._p10State();
    if (!enabled) { this._p10EndTour(false); return this; }
    if (!this.cameraBookmarks10.length) return this;
    const o = options && typeof options === "object" ? options : {};
    const seg = isFinite(+o.segmentMs) && o.segmentMs !== undefined && o.segmentMs !== null ? Math.max(50, +o.segmentMs) : 2600;
    const hold = isFinite(+o.holdMs) && o.holdMs !== undefined && o.holdMs !== null ? Math.max(0, +o.holdMs) : 800;
    this._p10StopFlights();
    this.camera.cancelFlight10();
    this._p10FlyBookmark = null;
    const orbitWas = !!this.autoOrbitEnabled && !this.autoOrbitPaused;
    if (this.autoOrbitEnabled) this.autoOrbitPaused = true; // Orbit ruht waehrend der Tour
    this.tour10 = { segmentMs: seg, holdMs: hold, loop: o.loop !== false, index: 0, phase: "fly", t0: performance.now(), orbitWas, paused: false };
    this._p10StartTourSegment(0);
    return this;
  }

  _p10StartTourSegment(k) {
    const T = this.tour10;
    if (!T) return;
    T.index = k;
    T.phase = "fly";
    this.camera.startFlight10(this.cameraBookmarks10[k], T.segmentMs);
  }

  _p10EndTour(byUser) {
    const T = this.tour10;
    if (!T) return;
    this.tour10 = null;
    if (this.camera.flight10) this.camera.cancelFlight10();
    if (!byUser && T.orbitWas && this.autoOrbitEnabled) this.autoOrbitPaused = false;
  }

  /** Nutzer-Interaktion: Tour pausiert, Bookmark-Fahrt bricht ab. */
  _p10UserInterrupt() {
    if (!this._p10Ready) return;
    if (this.tour10) this._p10EndTour(true);
    if (this.camera.flight10) { this.camera.cancelFlight10(); this._p10FlyBookmark = null; }
  }

  _updateTour10() {
    if (!this._p10Ready) return;
    if (this._p10FlyBookmark !== null && !this.camera.flight10) this._p10FlyBookmark = null;
    const T = this.tour10;
    if (!T) return;
    if (!this.cameraBookmarks10.length) { this._p10EndTour(false); return; }
    if (T.phase === "fly") {
      if (!this.camera.flight10) { T.phase = "hold"; T.t0 = performance.now(); }
      return;
    }
    if (performance.now() - T.t0 >= T.holdMs) {
      let next = T.index + 1;
      if (next >= this.cameraBookmarks10.length) {
        if (!T.loop) { this._p10EndTour(false); return; }
        next = 0;
      }
      this._p10StartTourSegment(next);
    }
  }

  getCameraTour() {
    this._p10State();
    const T = this.tour10;
    return { active: !!T, index: T ? T.index : -1, phase: T ? T.phase : null };
  }

  getPhase10Stats() {
    this._p10State();
    return {
      ecologyCount: this.ecologyState10.length,
      ecologyFXVisible: !!this.ecologyFXVisible,
      bookmarkCount: this.cameraBookmarks10.length,
      tourActive: !!this.tour10,
      flyActive: !!this.camera.flight10,
    };
  }

  _disposePhase10() {
    if (this.texEco10) { this.gl.deleteTexture(this.texEco10); this.texEco10 = null; }
    this.tour10 = null;
  }


  // ================================================================ Phase 11 API
  _p11State() {
    if (this._p11Ready) return;
    this._p11Ready = true;
    this.maritimeRoutes11 = [];
    this.maritimePorts11 = [];
    this.maritimeVisible = true;
    this._p11OverlayData = {};
    this.texP11 = null;
    this._p11TexDirty = true;
    this.p11Ribbon = null;
    this.p11Meshes = {};
    this._p11Built = null;
    this._p11PortDraws = 0;
  }

  _p11Num01(v, def) {
    if (v === undefined || v === null || v === "" || typeof v === "boolean" || !isFinite(+v)) return def;
    let x = +v;
    if (x > 1) x = x / 100;
    return clamp(x, 0, 1);
  }

  _p11Flag(v) { return v === true || v === 1 || v === "true" || v === "1" || v === "blockaded" || v === "blockiert"; }

  /**
   * Phase 11: Seehandelsrouten und 3D-Haefen.
   * routes: [{ fromProv|from_prov, toProv|to_prov, volume 0..1 (oder 0..100), blockaded, color? }]
   * ports:  [{ provinceId|province_id, level 1..3, blockaded, nationColor|nation_color? }]
   * Auch setMaritimeRoutes({ routes, ports }). Leeres Array / null loescht den jeweiligen Teil sauber.
   */
  setMaritimeRoutes(routes, ports) {
    this._p11State();
    if (routes && !Array.isArray(routes) && typeof routes === "object") {
      const o = routes;
      ports = ports ?? o.ports ?? o.maritimePorts ?? o.maritime_ports;
      routes = o.routes ?? o.maritimeRoutes ?? o.maritime_routes ?? [];
    }
    if (routes === null || routes === undefined) routes = [];
    if (ports === undefined) ports = this.maritimePorts11;
    if (ports === null) ports = [];
    const R = [];
    if (Array.isArray(routes)) {
      for (const r of routes.slice(0, 400)) {
        if (!r || typeof r !== "object") continue;
        const a = this._p5ValidProv(r.fromProv ?? r.from_prov ?? r.from ?? r.provA ?? r.prov_a ?? r.a);
        const b = this._p5ValidProv(r.toProv ?? r.to_prov ?? r.to ?? r.provB ?? r.prov_b ?? r.b);
        if (a < 0 || b < 0 || a === b) continue;
        R.push({ fromProv: a, toProv: b, volume: this._p11Num01(r.volume ?? r.tradeVolume ?? r.trade_volume ?? r.value, 0.6), blockaded: this._p11Flag(r.blockaded ?? r.blockade ?? r.isBlockaded), color: this._parseColor(r.color) });
      }
    }
    const P = [];
    if (Array.isArray(ports)) {
      for (const p of ports.slice(0, 600)) {
        if (!p || typeof p !== "object") continue;
        const pid = this._p5ValidProv(p.provinceId ?? p.province_id ?? p.province ?? p.prov ?? p.id);
        if (pid < 0) continue;
        let lv = p.level ?? p.portLevel ?? p.port_level ?? 1;
        lv = isFinite(+lv) ? clamp(Math.round(+lv), 1, 3) : 1;
        let col = this._parseColor(p.nationColor ?? p.nation_color ?? p.color);
        if (!col) {
          const realm = this.world && this.world.realms ? this.world.realms[this.world.provinces[pid].realm] : null;
          col = realm ? rgbArrToFloat(realm.color) : [0.85, 0.72, 0.42];
        }
        P.push({ provinceId: pid, level: lv, blockaded: this._p11Flag(p.blockaded ?? p.blockade ?? p.isBlockaded), nationColor: col });
      }
    }
    this.maritimeRoutes11 = R;
    this.maritimePorts11 = P;
    this._p11Built = null;
    return this;
  }

  getMaritimeRoutes() {
    this._p11State();
    return {
      routes: this.maritimeRoutes11.map((r) => ({ ...r, color: r.color ? r.color.slice() : null })),
      ports: this.maritimePorts11.map((p) => ({ ...p, nationColor: p.nationColor.slice() })),
      visible: !!this.maritimeVisible,
    };
  }

  getPhase11Stats() {
    this._p11State();
    return {
      routeCount: this.maritimeRoutes11.length,
      blockadedRouteCount: this.maritimeRoutes11.filter((r) => r.blockaded).length,
      portCount: this.maritimePorts11.length,
      maritimeVisible: !!this.maritimeVisible,
    };
  }

  _p11SetOverlayData(key, values) {
    this._p11State();
    if (values === null) this._p11OverlayData[key] = null;
    else if (values && typeof values.length === "number") this._p11OverlayData[key] = Array.from(values, (v) => +v);
    this._p11TexDirty = true;
  }

  _p11OverlayValues(key) {
    this._p11State();
    const w = this.world;
    const P = Math.min(w.provinces.length, PROV_TEX_W);
    const props = {
      finance: ["finance", "financial_stability", "financialStability", "finance_stability", "credit_rating", "creditRating"],
      maritime_trade: ["maritime_trade", "maritimeTrade", "maritime_trade_volume", "maritimeTradeVolume", "port_capacity", "portCapacity"],
      tech_level: ["tech_level", "techLevel", "technology", "technology_level", "technologyLevel", "innovation_index", "innovationIndex"],
    }[key];
    const ov = this._p11OverlayData[key];
    const vals = new Float32Array(P);
    const hsh = (i, s) => ((Math.sin(i * 12.9898 + s * 78.233) * 43758.5453) % 1 + 1) % 1;
    let explicit = false;
    for (let i = 0; i < P; i++) {
      const pr = w.provinces[i];
      let v;
      if (ov && ov[i] !== undefined && isFinite(ov[i])) { v = ov[i]; explicit = true; }
      else {
        for (const k of props) if (pr[k] !== undefined && isFinite(+pr[k])) { v = +pr[k]; explicit = true; break; }
      }
      if (v === undefined) {
        // deterministischer, kontrastreicher Demo-Fallback: grossraeumige Muster aus Provinzlage + Reichsanteil
        const cx = pr.centroid ? pr.centroid[0] : 0, cz = pr.centroid ? pr.centroid[1] : 0;
        const r = pr.realm ?? 0;
        if (key === "finance") v = 0.5 + 0.34 * Math.sin(cx * 0.041 - 0.4) * Math.cos(cz * 0.047 + 1.2) + 0.18 * (hsh(r + 1, 2.7) - 0.5) + 0.12 * (clamp(pr.prosperity ?? 0.5, 0, 1) - 0.5) + 0.08 * (hsh(i + 1, 3.3) - 0.5);
        else if (key === "maritime_trade") {
          const co = this._p5Coast(i);
          const coast = co && co.coastal ? 0.28 : -0.18;
          v = 0.5 + coast + 0.26 * Math.cos(cx * 0.033 + cz * 0.029 + 0.5) + 0.14 * (hsh(r + 1, 5.9) - 0.5) + 0.08 * (hsh(i + 1, 7.1) - 0.5);
        } else v = 0.5 + 0.34 * Math.sin(cz * 0.039 + 0.9) * Math.cos(cx * 0.035 - 1.6) + 0.18 * (hsh(r + 1, 8.3) - 0.5) + 0.12 * (clamp(pr.prosperity ?? 0.5, 0, 1) - 0.5) + 0.08 * (hsh(i + 1, 4.6) - 0.5);
      }
      vals[i] = v;
    }
    if (explicit) {
      let mx = 0;
      for (let i = 0; i < P; i++) mx = Math.max(mx, vals[i]);
      if (mx > 1.001) for (let i = 0; i < P; i++) vals[i] = vals[i] / (mx > 100 ? 100 : mx);
    } else if (P > 1) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < P; i++) { mn = Math.min(mn, vals[i]); mx = Math.max(mx, vals[i]); }
      const span = mx - mn;
      for (let i = 0; i < P; i++) vals[i] = span > 1e-6 ? (vals[i] - mn) / span : 0.5;
    }
    for (let i = 0; i < P; i++) vals[i] = clamp(isFinite(vals[i]) ? vals[i] : 0.5, 0, 1);
    return vals;
  }

  _p11Upload() {
    this._p11State();
    const gl = this.gl;
    if (!this.texP11 || !gl.isTexture(this.texP11)) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PROV_TEX_W, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.texP11 = t;
      this._p11TexDirty = true;
    }
    if (!this._p11TexDirty) return;
    const data = new Uint8Array(PROV_TEX_W * 4);
    if (this.world) {
      const P = Math.min(this.world.provinces.length, PROV_TEX_W);
      const f = this._p11OverlayValues("finance"), m = this._p11OverlayValues("maritime_trade"), t = this._p11OverlayValues("tech_level");
      const b = (v) => Math.round(clamp(v, 0, 1) * 255);
      for (let i = 0; i < P; i++) { const o = i * 4; data[o] = b(f[i]); data[o + 1] = b(m[i]); data[o + 2] = b(t[i]); data[o + 3] = 255; }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texP11);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PROV_TEX_W, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this._p11TexDirty = false;
  }

  _p11BindTerrain(pr) {
    this._p11Upload();
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.texP11);
    if (pr.u.uP11) gl.uniform1i(pr.u.uP11, 6);
    gl.activeTexture(gl.TEXTURE0);
  }

  _p11Init() {
    this._p11State();
    const gl = this.gl;
    if (this.p11Meshes.port && gl.isVertexArray(this.p11Meshes.port.vao)) return;
    this.p11Meshes = {
      port: this._createInstancedMesh(meshP11Lighthouse()),
      ring: this._createInstancedMesh(meshP11Ring()),
    };
  }

  /** Hafenanker: Kuestenpunkt leicht seewaerts (Routen) bzw. leicht landwaerts (Leuchtturm). */
  _p11Anchor(pid, seaward) {
    const co = this._p5Coast(pid);
    if (co && co.coastal) {
      const d = seaward ? 2.2 : -1.4;
      return { x: co.coastX + co.nx * d, z: co.coastZ + co.nz * d, nx: co.nx, nz: co.nz, coastal: true };
    }
    const a = this._provAnchor(pid);
    return a ? { x: a.x, z: a.z, nx: 0, nz: 0, coastal: false } : null;
  }

  _p11LandHits(pts) {
    let hits = 0;
    for (const [x, z] of pts) if (this.heightAt(x, z) > 0.05) hits++;
    return hits;
  }

  /** Grobes Seegitter (Schritt 2 Zellen): 1 = Wasser. */
  _p11SeaGrid() {
    if (this._p11Grid && this._p11Grid.world === this.world) return this._p11Grid;
    const S = 2, G = Math.floor(N / S);
    const sea = new Uint8Array(G * G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const x = i * S + S / 2 - 128, z = j * S + S / 2 - 128;
      sea[j * G + i] = this.heightAt(x, z) <= 0.0 ? 1 : 0;
    }
    this._p11Grid = { world: this.world, S, G, sea };
    return this._p11Grid;
  }

  _p11NearestSea(g, x, z) {
    const G = g.G, S = g.S;
    const ci = clamp(Math.floor((x + 128) / S), 0, G - 1), cj = clamp(Math.floor((z + 128) / S), 0, G - 1);
    for (let r = 0; r < G; r++) {
      let best = -1, bd = Infinity;
      for (let j = Math.max(0, cj - r); j <= Math.min(G - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(G - 1, ci + r); i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
        if (!g.sea[j * G + i]) continue;
        const d = (i - ci) * (i - ci) + (j - cj) * (j - cj);
        if (d < bd) { bd = d; best = j * G + i; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  /** Kuerzester Seeweg (Dijkstra, 8 Nachbarn, Land gesperrt) als Weltpunkte [[x, z], ...]. */
  _p11SeaPath(ax, az, bx, bz) {
    const g = this._p11SeaGrid();
    const G = g.G;
    const s = this._p11NearestSea(g, ax, az), t = this._p11NearestSea(g, bx, bz);
    if (s < 0 || t < 0) return null;
    const Nn = G * G;
    const dist = new Float64Array(Nn).fill(Infinity);
    const prev = new Int32Array(Nn).fill(-1);
    const done = new Uint8Array(Nn);
    dist[s] = 0;
    const hi = [s], hd = [0];
    const push = (i, d) => { hi.push(i); hd.push(d); let k = hi.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (hd[p] <= hd[k]) break; [hi[p], hi[k]] = [hi[k], hi[p]]; [hd[p], hd[k]] = [hd[k], hd[p]]; k = p; } };
    const pop = () => { const ri = hi[0]; const li = hi.pop(), ld = hd.pop(); if (hi.length) { hi[0] = li; hd[0] = ld; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < hi.length && hd[l] < hd[m]) m = l; if (r < hi.length && hd[r] < hd[m]) m = r; if (m === k) break; [hi[m], hi[k]] = [hi[k], hi[m]]; [hd[m], hd[k]] = [hd[k], hd[m]]; k = m; } } return ri; };
    while (hi.length) {
      const c = pop();
      if (done[c]) continue;
      done[c] = 1;
      if (c === t) break;
      const ci = c % G, cj = (c / G) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= G || j >= G) continue;
        const k = j * G + i;
        if (!g.sea[k] || done[k]) continue;
        if (di && dj && (!g.sea[cj * G + i] || !g.sea[j * G + ci])) continue;
        let near = 0;
        for (const [ei, ej] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + ei, jj = j + ej; if (ii < 0 || jj < 0 || ii >= G || jj >= G || !g.sea[jj * G + ii]) { near = 1; break; } }
        const nd = dist[c] + (di && dj ? 1.41421 : 1) * (near ? 1.35 : 1);
        if (nd < dist[k]) { dist[k] = nd; prev[k] = c; push(k, nd); }
      }
    }
    if (!isFinite(dist[t])) return null;
    const cells = [];
    for (let c = t; c >= 0; c = prev[c]) { cells.push(c); if (c === s) break; }
    cells.reverse();
    const S = g.S;
    return cells.map((c) => [(c % G) * S + S / 2 - 128, ((c / G) | 0) * S + S / 2 - 128]);
  }

  _p11SeaLineClear(a, b) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(l / 0.8));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      if (this.heightAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) > 0.0) return false;
    }
    return true;
  }

  _buildMaritimeP11() {
    this._p11Init();
    const out = [];
    if (this.world) {
      for (const r of this.maritimeRoutes11) {
        const a = this._p11Anchor(r.fromProv, true), b = this._p11Anchor(r.toProv, true);
        if (!a || !b) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 1.0) continue;
        // Seeweg ueber das Meer (Dijkstra auf Seegitter), damit Routen nie ueber Land laufen
        let path = this._p11SeaPath(a.x, a.z, b.x, b.z);
        if (!path || path.length < 2) path = [[a.x, a.z], [b.x, b.z]];
        path = [[a.x, a.z], ...path, [b.x, b.z]];
        // Sichtlinien-Glaettung (nur ueber Wasser)
        const slim = [path[0]];
        let cur = 0;
        while (cur < path.length - 1) {
          let nxt = cur + 1;
          for (let k = path.length - 1; k > cur + 1; k--) { if (this._p11SeaLineClear(path[cur], path[k])) { nxt = k; break; } }
          slim.push(path[nxt]); cur = nxt;
        }
        // Chaikin-Glaettung, Ecken abrunden (nur wenn das Ergebnis im Wasser bleibt)
        let sm = slim;
        for (let it = 0; it < 3 && sm.length > 2; it++) {
          const nx2 = [sm[0]];
          for (let k = 0; k < sm.length - 1; k++) {
            const p = sm[k], q = sm[k + 1];
            nx2.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25]);
            nx2.push([p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
          }
          nx2.push(sm[sm.length - 1]);
          if (nx2.every((p) => this.heightAt(p[0], p[1]) <= 0.0)) sm = nx2; else break;
        }
        // gleichmaessig nach Bogenlaenge abtasten
        const cum = [0];
        for (let k = 1; k < sm.length; k++) cum.push(cum[k - 1] + Math.hypot(sm[k][0] - sm[k - 1][0], sm[k][1] - sm[k - 1][1]));
        const total = cum[cum.length - 1];
        const n = Math.max(16, Math.min(96, Math.ceil(total / 1.8)));
        const pts = [];
        let seg = 0;
        for (let k = 0; k <= n; k++) {
          const d = total * k / n;
          while (seg < sm.length - 2 && cum[seg + 1] < d) seg++;
          const l0 = cum[seg], l1 = cum[seg + 1];
          const t = l1 > l0 ? (d - l0) / (l1 - l0) : 0;
          pts.push([sm[seg][0] + (sm[seg + 1][0] - sm[seg][0]) * t, sm[seg][1] + (sm[seg + 1][1] - sm[seg][1]) * t]);
        }
        const width = 1.5 + 1.6 * r.volume;
        const apex = clamp(len * 0.035, 0.8, 3.2);
        const col = r.color || [0.25, 0.95, 0.85];
        const rows = [];
        let acc = 0;
        for (let k = 0; k <= n; k++) {
          const [x, z] = pts[k];
          const t = k / n;
          let y = SEA_Y + 0.55 + 4 * apex * t * (1 - t);
          const h = this.heightAt(x, z);
          if (h > 0) y = Math.max(y, h + 1.2); // falls die Route Land streift: sichtbar darueber
          if (k > 0) acc += Math.hypot(x - pts[k - 1][0], z - pts[k - 1][1]);
          const q0 = pts[Math.max(0, k - 1)], q1 = pts[Math.min(n, k + 1)];
          let tx = q1[0] - q0[0], tz = q1[1] - q0[1];
          const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
          const hw = width * 0.5 * (0.75 + 0.25 * Math.sin(t * Math.PI));
          rows.push([x - tz * hw, y, z + tx * hw, x + tz * hw, y, z - tx * hw, acc]);
        }
        const blk = r.blockaded ? 1 : 0;
        for (let k = 0; k < n; k++) {
          const r0 = rows[k], r1 = rows[k + 1];
          const L0 = [r0[0], r0[1], r0[2], -1, r0[6], blk, r.volume, col[0], col[1], col[2], 0];
          const R0 = [r0[3], r0[4], r0[5], 1, r0[6], blk, r.volume, col[0], col[1], col[2], 0];
          const L1 = [r1[0], r1[1], r1[2], -1, r1[6], blk, r.volume, col[0], col[1], col[2], 0];
          const R1 = [r1[3], r1[4], r1[5], 1, r1[6], blk, r.volume, col[0], col[1], col[2], 0];
          out.push(...L0, ...R0, ...L1, ...R0, ...R1, ...L1);
        }
      }
      // Haefen: Leuchtturm-Pylone + Blockade-Warnringe
      const ports = [], rings = [];
      for (const p of this.maritimePorts11) {
        const a = this._p11Anchor(p.provinceId, false);
        if (!a) continue;
        const y = Math.max(this.heightAt(a.x, a.z), SEA_Y) + 0.05;
        const s = 1.35 + 0.6 * p.level;
        const c = p.nationColor;
        ports.push([a.x, y, a.z, 0, s, s * (0.85 + 0.12 * p.level), s, 0, c[0], c[1], c[2], p.blockaded ? 1 : 0]);
        if (p.blockaded) rings.push([a.x, y + 0.12, a.z, 0, s * 1.15, 1, s * 1.15, 0, 1.0, 0.32, 0.08, 1]);
      }
      this._uploadInstances(this.p11Meshes.port, new Float32Array(ports.flat()));
      this._uploadInstances(this.p11Meshes.ring, new Float32Array(rings.flat()));
    }
    const gl = this.gl;
    const verts = new Float32Array(out);
    let rb = this.p11Ribbon;
    if (!rb || !gl.isVertexArray(rb.vao)) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = this._buffer(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 44, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 44, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 44, 28);
      gl.bindVertexArray(null);
      rb = this.p11Ribbon = { vao, buf, count: 0 };
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, rb.buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    }
    rb.count = verts.length / 11;
    this._p11Built = this.world;
  }

  _drawPhase11(L) {
    this._p11State();
    const res = { draws: 0, tris: 0, inst: 0 };
    if (!this.maritimeVisible || (!this.maritimeRoutes11.length && !this.maritimePorts11.length)) return res;
    if (this._p11Built !== this.world || !this.p11Ribbon) this._buildMaritimeP11();
    const gl = this.gl;
    const rb = this.p11Ribbon;
    if (rb && rb.count && this.maritimeRoutes11.length) {
      const sp = this.prog.p11;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(sp.p);
      gl.uniformMatrix4fv(sp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform1f(sp.u.uTime, this.animTime);
      gl.uniform3fv(sp.u.uFogColor, L.fog);
      gl.uniform3fv(sp.u.uCamPos, this.camera.eye);
      gl.uniform1f(sp.u.uFogDensity, L.fogDensity);
      gl.bindVertexArray(rb.vao);
      gl.drawArrays(gl.TRIANGLES, 0, rb.count);
      res.draws++; res.tris += rb.count / 3;
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    if (this.maritimePorts11.length) {
      const ip = this.prog.inst;
      gl.useProgram(ip.p);
      for (const n of ["port", "ring"]) {
        const m = this.p11Meshes[n];
        if (!m || !m.instances) continue;
        if (n === "ring") { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); }
        gl.bindVertexArray(m.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, m.instances);
        res.draws++; res.tris += m.triangles * m.instances; res.inst += m.instances;
        if (n === "ring") { gl.depthMask(true); gl.disable(gl.BLEND); }
      }
    }
    gl.bindVertexArray(null);
    return res;
  }

  _disposePhase11() {
    const gl = this.gl;
    if (this.p11Ribbon && this.p11Ribbon.vao) gl.deleteVertexArray(this.p11Ribbon.vao);
    for (const m of Object.values(this.p11Meshes || {})) if (m && m.vao) gl.deleteVertexArray(m.vao);
    if (this.texP11) gl.deleteTexture(this.texP11);
    this.p11Ribbon = null;
    this.p11Meshes = {};
    this.texP11 = null;
  }

  // ================================================================ Phase 12 API
  _p12State() {
    if (this._p12Ready) return;
    this._p12Ready = true;
    this.demographicCities12 = [];
    this.demographicFlows12 = [];
    this.demographicsVisible = true;
    this._p12OverlayData = {};
    this._p12MigrationSigned = null;
    this.texP12 = null;
    this._p12TexDirty = true;
    this.p12Meshes = {};
    this.p12Arcs = null;
    this._p12Built = null;
    this._p12ArcDraws = 0;
  }

  _p12Num01(v, def) {
    if (v === undefined || v === null || v === "" || typeof v === "boolean" || !isFinite(+v)) return def;
    let x = +v;
    if (x > 1) x = x / 100;
    return clamp(x, 0, 1);
  }

  _p12Flag(v) { return v === true || v === 1 || v === "true" || v === "1"; }

  _p12Kind(k) {
    const s = String(k ?? "economic").toLowerCase().replace(/[\s-]+/g, "_");
    if (s === "refugee" || s === "refugees" || s === "flucht" || s === "war" || s === "1") return "refugee";
    if (s === "urban_pull" || s === "urbanpull" || s === "urban" || s === "2") return "urban_pull";
    return "economic";
  }

  /**
   * Phase 12: Demografie-Zustand.
   * cities: [{ provId|prov_id, cityTier|city_tier 0..4, urbanization|urbanization_rate, housingStress|housing_stress, nationId|nation_id }]
   * migrationFlows: [{ fromProv|from_prov, toProv|to_prov, volume, kind: economic|refugee|urban_pull, crossBorder|cross_border }]
   * Auch setDemographicState({ cities, migrationFlows }). [] / null loescht den jeweiligen Teil; migrationFlows === undefined behaelt die bisherigen Stroeme.
   */
  setDemographicState(cities, migrationFlows) {
    this._p12State();
    if (cities && !Array.isArray(cities) && typeof cities === "object") {
      const o = cities;
      migrationFlows = migrationFlows ?? o.migrationFlows ?? o.migration_flows ?? o.flows;
      cities = o.cities ?? o.demographicCities ?? o.demographic_cities ?? [];
    }
    if (cities === undefined) cities = this.demographicCities12;
    if (cities === null) cities = [];
    if (migrationFlows === undefined) migrationFlows = this.demographicFlows12;
    if (migrationFlows === null) migrationFlows = [];
    const C = [];
    if (Array.isArray(cities)) {
      for (const c of cities.slice(0, 600)) {
        if (!c || typeof c !== "object") continue;
        const pid = this._p5ValidProv(c.provId ?? c.prov_id ?? c.provinceId ?? c.province_id ?? c.province ?? c.id);
        if (pid < 0) continue;
        let tier = Math.round(+(c.cityTier ?? c.city_tier ?? c.tier ?? 0));
        if (!isFinite(tier)) tier = 0;
        const nid = c.nationId ?? c.nation_id ?? c.nation;
        C.push({
          provId: pid,
          cityTier: clamp(tier, 0, 4),
          urbanization: this._p12Num01(c.urbanization ?? c.urbanization_rate ?? c.urbanizationRate, 0.5),
          housingStress: this._p12Num01(c.housingStress ?? c.housing_stress ?? c.stress, 0),
          nationId: nid === undefined || nid === null ? (this.world ? this.world.provinces[pid].realm : null) : nid,
          nationColor: this._parseColor(c.nationColor ?? c.nation_color),
        });
      }
    }
    const F = [];
    const rawVol = [];
    if (Array.isArray(migrationFlows)) {
      for (const f of migrationFlows.slice(0, 400)) {
        if (!f || typeof f !== "object") continue;
        const a = this._p5ValidProv(f.fromProv ?? f.from_prov ?? f.from ?? f.a);
        const b = this._p5ValidProv(f.toProv ?? f.to_prov ?? f.to ?? f.b);
        if (a < 0 || b < 0 || a === b) continue;
        let v = +(f.volume ?? f.migrants ?? f.value ?? f.count ?? 0.5);
        if (!isFinite(v)) v = 0.5;
        rawVol.push(Math.max(0, v));
        let cross = f.crossBorder ?? f.cross_border;
        if (cross === undefined && this.world) cross = this.world.provinces[a].realm !== this.world.provinces[b].realm;
        F.push({ fromProv: a, toProv: b, volume: Math.max(0, v), kind: this._p12Kind(f.kind ?? f.type ?? f.cause), crossBorder: this._p12Flag(cross) });
      }
    }
    const vmax = Math.max(0, ...rawVol);
    for (const f of F) {
      let v = f.volume;
      if (vmax > 1.001) v = v / (vmax > 100 && v <= 100 ? 100 : vmax);
      f.volume = clamp(v, 0, 1);
    }
    this.demographicCities12 = C;
    this.demographicFlows12 = F;
    this._p12Built = null;
    if (this._p19) this._p19.dirty = true;
    return this;
  }

  getDemographicState() {
    this._p12State();
    return {
      cities: this.demographicCities12.map((c) => ({ ...c, nationColor: c.nationColor ? c.nationColor.slice() : null })),
      migrationFlows: this.demographicFlows12.map((f) => ({ ...f })),
      visible: !!this.demographicsVisible,
    };
  }

  getPhase12Stats() {
    this._p12State();
    const vis = this.demographicCities12.filter((c) => c.cityTier >= 1);
    const kinds = { economic: 0, refugee: 0, urban_pull: 0 };
    for (const f of this.demographicFlows12) kinds[f.kind]++;
    return {
      cityCount: this.demographicCities12.length,
      visibleCityCount: vis.length,
      stressedCityCount: vis.filter((c) => c.housingStress > 0.55).length,
      tierHistogram: [0, 1, 2, 3, 4].map((t) => this.demographicCities12.filter((c) => c.cityTier === t).length),
      flowCount: this.demographicFlows12.length,
      flowKinds: kinds,
      crossBorderFlowCount: this.demographicFlows12.filter((f) => f.crossBorder).length,
      buildingInstances: this.p12Meshes.box ? this.p12Meshes.box.instances : 0,
      ringInstances: this.p12Meshes.ring ? this.p12Meshes.ring.instances : 0,
      demographicsVisible: !!this.demographicsVisible,
      overlay: this.overlay,
    };
  }

  /** Phase 12: Overlay-Daten { urbanization, socialUnrest|social_unrest, migration }. null setzt auf den Demo-Fallback zurueck. */
  setDemographicOverlayData(data) {
    this._p12State();
    if (data === null) { this._p12OverlayData = {}; this._p12MigrationSigned = null; this._p12TexDirty = true; return this; }
    if (!data || typeof data !== "object") return this;
    const put = (key, v) => {
      if (v === undefined) return;
      if (v === null) delete this._p12OverlayData[key];
      else if (typeof v.length === "number") this._p12OverlayData[key] = Array.from(v, (x) => +x);
    };
    put("urbanization", data.urbanization ?? data.urbanization_rate ?? data.urbanizationRate);
    put("social_unrest", data.socialUnrest ?? data.social_unrest ?? data.unrest_social);
    put("migration", data.migration ?? data.netMigration ?? data.net_migration);
    const sg = data.migrationSigned ?? data.migration_signed;
    if (sg !== undefined) this._p12MigrationSigned = sg === null ? null : !!sg;
    this._p12TexDirty = true;
    return this;
  }

  getDemographicOverlayData() {
    this._p12State();
    if (!this.world) return null;
    return { urbanization: Array.from(this._p12OverlayValues("urbanization")), socialUnrest: Array.from(this._p12OverlayValues("social_unrest")), migration: Array.from(this._p12OverlayValues("migration")) };
  }

  _p12OverlayValues(key) {
    this._p12State();
    const w = this.world;
    const P = Math.min(w.provinces.length, PROV_TEX_W);
    const props = {
      urbanization: ["urbanization", "urbanization_rate", "urbanizationRate", "urban_share", "urbanShare"],
      social_unrest: ["social_unrest", "socialUnrest", "class_tension", "classTension", "social_tension", "socialTension"],
      migration: ["net_migration", "netMigration", "migration_balance", "migrationBalance", "migration_net"],
    }[key];
    const ov = this._p12OverlayData[key];
    const vals = new Float32Array(P);
    const hsh = (i, s) => ((Math.sin(i * 12.9898 + s * 78.233) * 43758.5453) % 1 + 1) % 1;
    let explicit = false;
    const demoCity = (i) => this.demographicCities12.find((c) => c.provId === i);
    for (let i = 0; i < P; i++) {
      const pr = w.provinces[i];
      let v;
      if (ov && ov[i] !== undefined && isFinite(ov[i])) { v = ov[i]; explicit = true; }
      else {
        for (const k of props) if (pr[k] !== undefined && isFinite(+pr[k])) { v = +pr[k]; explicit = true; break; }
      }
      if (v === undefined) {
        const cx = pr.centroid ? pr.centroid[0] : 0, cz = pr.centroid ? pr.centroid[1] : 0;
        const r = pr.realm ?? 0;
        const dc = demoCity(i);
        if (key === "urbanization") {
          v = 0.5 + 0.36 * Math.sin(cx * 0.037 + 0.8) * Math.cos(cz * 0.043 - 0.3) + 0.16 * (hsh(r + 1, 1.9) - 0.5) + 0.14 * (clamp(pr.prosperity ?? 0.5, 0, 1) - 0.5) + 0.07 * (hsh(i + 1, 2.3) - 0.5);
          if (dc) v = 0.55 * v + 0.45 * (dc.cityTier / 4);
        } else if (key === "social_unrest") {
          v = 0.5 + 0.33 * Math.cos(cx * 0.045 - cz * 0.031 + 1.7) + 0.17 * (hsh(r + 1, 6.1) - 0.5) + 0.12 * (clamp(pr.unrest ?? 0.3, 0, 1) - 0.3) + 0.07 * (hsh(i + 1, 9.4) - 0.5);
          if (dc) v = 0.6 * v + 0.4 * dc.housingStress;
        } else {
          v = 0.5 + 0.40 * Math.sin(cx * 0.028 - 1.1) * Math.sin(cz * 0.034 + 0.6) + 0.15 * (hsh(r + 1, 4.4) - 0.5) + 0.08 * (hsh(i + 1, 5.2) - 0.5);
        }
      }
      vals[i] = v;
    }
    if (explicit) {
      if (key === "migration") {
        let neg = false, mx = 0, mn = Infinity;
        for (let i = 0; i < P; i++) { if (vals[i] < -1e-6) neg = true; mx = Math.max(mx, Math.abs(vals[i])); mn = Math.min(mn, vals[i]); }
        const signed = this._p12MigrationSigned !== null && this._p12MigrationSigned !== undefined ? this._p12MigrationSigned : neg;
        if (signed) {
          const sc = mx > 1.001 ? (mx > 100 ? 100 : mx) : 1;
          for (let i = 0; i < P; i++) vals[i] = (clamp(vals[i] / sc, -1, 1) + 1) * 0.5;
        } else if (mx > 1.001) {
          for (let i = 0; i < P; i++) vals[i] = vals[i] / (mx > 100 ? 100 : mx);
        }
      } else {
        let mx = 0;
        for (let i = 0; i < P; i++) mx = Math.max(mx, vals[i]);
        if (mx > 1.001) for (let i = 0; i < P; i++) vals[i] = vals[i] / (mx > 100 ? 100 : mx);
      }
    } else if (P > 1) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < P; i++) { mn = Math.min(mn, vals[i]); mx = Math.max(mx, vals[i]); }
      const span = mx - mn;
      for (let i = 0; i < P; i++) vals[i] = span > 1e-6 ? (vals[i] - mn) / span : 0.5;
    }
    for (let i = 0; i < P; i++) vals[i] = clamp(isFinite(vals[i]) ? vals[i] : 0.5, 0, 1);
    return vals;
  }

  _p12Upload() {
    this._p12State();
    const gl = this.gl;
    if (!this.texP12 || !gl.isTexture(this.texP12)) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PROV_TEX_W, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.texP12 = t;
      this._p12TexDirty = true;
    }
    if (!this._p12TexDirty) return;
    const data = new Uint8Array(PROV_TEX_W * 4);
    if (this.world) {
      const P = Math.min(this.world.provinces.length, PROV_TEX_W);
      const u = this._p12OverlayValues("urbanization"), s = this._p12OverlayValues("social_unrest"), m = this._p12OverlayValues("migration");
      const b = (v) => Math.round(clamp(v, 0, 1) * 255);
      for (let i = 0; i < P; i++) { const o = i * 4; data[o] = b(u[i]); data[o + 1] = b(s[i]); data[o + 2] = b(m[i]); data[o + 3] = 255; }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texP12);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PROV_TEX_W, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this._p12TexDirty = false;
  }

  _p12BindTerrain(pr) {
    this._p12Upload();
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, this.texP12);
    if (pr.u.uP12) gl.uniform1i(pr.u.uP12, 7);
    gl.activeTexture(gl.TEXTURE0);
  }

  _p12Init() {
    this._p12State();
    const gl = this.gl;
    if (this.p12Meshes.box && gl.isVertexArray(this.p12Meshes.box.vao)) return;
    this.p12Meshes = {
      box: this._createInstancedMesh(meshP12Building()),
      ring: this._createInstancedMesh(meshP12Ring()),
    };
  }

  _buildDemographicsP12() {
    this._p12Init();
    const boxes = [], rings = [];
    if (this.world) {
      for (const c of this.demographicCities12) {
        if (c.cityTier < 1) continue;
        const an = this._provAnchor(c.provId);
        if (!an) continue;
        const tier = c.cityTier;
        const rng = this._rngFactory(12007 + c.provId * 131 + tier * 17);
        let col = c.nationColor;
        if (!col) {
          const nid = Number.isInteger(+c.nationId) ? +c.nationId : an.realm;
          const realm = this.world.realms ? this.world.realms[nid] : null;
          col = realm ? rgbArrToFloat(realm.color) : [0.8, 0.72, 0.6];
        }
        // Gebaeudefarbe: heller Stein mit leichtem Reichsfarbanteil, hoehere Stufen kuehler/moderner
        const stone = [0.95, 0.86, 0.66], modern = [0.70, 0.78, 0.90];
        const mixT = (tier - 1) / 3;
        const base = [0, 1, 2].map((k) => (stone[k] * (1 - mixT) + modern[k] * mixT) * 0.78 + col[k] * 0.22);
        const count = [0, 2, 4, 6, 9][tier];
        const spread = [0, 1.8, 2.6, 3.5, 4.6][tier];
        const hBase = [0, 2.2, 3.6, 5.2, 7.2][tier];
        const gy = (x, z) => Math.max(SEA_Y, this.heightAt(x, z)) - 0.05;
        const rot0 = rng() * Math.PI;
        for (let k = 0; k < count; k++) {
          let x = an.x, z = an.z;
          if (k > 0) {
            const a = rot0 + (k - 1) / Math.max(1, count - 1) * Math.PI * 2 + (rng() - 0.5) * 0.5;
            const rr = spread * (0.55 + 0.45 * rng());
            x += Math.cos(a) * rr; z += Math.sin(a) * rr;
          }
          if (this.heightAt(x, z) < SEA_Y + 0.02) { x = an.x + (x - an.x) * 0.4; z = an.z + (z - an.z) * 0.4; }
          const central = k === 0 ? 1 : 0.45 + 0.4 * rng();
          const h = hBase * central * (0.85 + 0.3 * rng()) + (k === 0 ? tier * 0.6 : 0);
          const fw = (1.05 + 0.32 * tier) * (k === 0 ? 1.0 : 0.7 + 0.3 * rng());
          const fd = fw * (0.75 + 0.4 * rng());
          const tint = base.map((v) => clamp(v * (0.9 + 0.2 * rng()), 0, 1));
          boxes.push([x, gy(x, z), z, rng() * 0.6 - 0.3, fw, h, fd, tier, tint[0], tint[1], tint[2], c.housingStress]);
          // abgestufte Aufbauten auf hoeheren Tuermen
          if (tier >= 3 && (k === 0 || rng() > 0.55)) {
            const h2 = h * (0.35 + 0.2 * rng());
            boxes.push([x, gy(x, z) + h, z, 0, fw * 0.62, h2, fd * 0.62, tier, tint[0] * 0.95, tint[1] * 0.95, tint[2] * 0.95, c.housingStress]);
            if (tier >= 4 && k === 0) boxes.push([x, gy(x, z) + h + h2, z, 0, fw * 0.34, h2 * 0.8, fd * 0.34, tier, tint[0], tint[1], tint[2], c.housingStress]);
          }
        }
        if (c.housingStress > 0.55) {
          const rs = (spread + 1.8) / 2.6;
          rings.push([an.x, Math.max(SEA_Y, this.heightAt(an.x, an.z)) + 0.12, an.z, 0, rs, 1, rs, tier, 1, 0.5, 0.1, c.housingStress]);
        }
      }
    }
    // Phase 19: demografische Stufen fliessen in die einheitlichen Siedlungen ein.
    // Nur Wohnungsstress-Ringe und Migrationsbögen bleiben hier sichtbar.
    this._uploadInstances(this.p12Meshes.box, new Float32Array(0));
    this._uploadInstances(this.p12Meshes.ring, new Float32Array(rings.flat()));

    // Migrationsboegen
    const out = [];
    const KIND_COL = { economic: [1.0, 0.72, 0.22], refugee: [1.0, 0.36, 0.30], urban_pull: [0.20, 0.88, 1.0] };
    const KIND_ID = { economic: 0, refugee: 1, urban_pull: 2 };
    if (this.world) {
      for (const f of this.demographicFlows12) {
        const a = this._provAnchor(f.fromProv), b = this._provAnchor(f.toProv);
        if (!a || !b) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (!isFinite(len) || len < 1.0) continue;
        const vol = clamp(isFinite(f.volume) ? f.volume : 0.5, 0, 1);
        const ya = Math.max(SEA_Y, this.heightAt(a.x, a.z)) + 1.2, yb = Math.max(SEA_Y, this.heightAt(b.x, b.z)) + 1.2;
        const apex = clamp(len * (0.16 + 0.10 * Math.sqrt(vol)), 5, 34);
        const bez = (p0, p1, p2, t) => { const u = 1 - t; return u * u * p0 + 2 * u * t * p1 + t * t * p2; };
        // Kontrollhoehe so waehlen, dass der Bogen ueber dem hoechsten Gelaende entlang der Strecke bleibt
        let cy = (ya + yb) * 0.5 + 2 * apex;
        for (let it = 0; it < 4; it++) {
          let worst = 0;
          for (let k = 1; k < 24; k++) {
            const t = k / 24;
            const x = bez(a.x, (a.x + b.x) * 0.5, b.x, t), z = bez(a.z, (a.z + b.z) * 0.5, b.z, t);
            const y = bez(ya, cy, yb, t);
            const need = Math.max(SEA_Y, this.heightAt(x, z)) + 1.6 + apex * 0.25 * Math.sin(Math.PI * t);
            if (need - y > worst) worst = need - y;
          }
          if (worst <= 0) break;
          cy += worst * 2.0;
        }
        const n = Math.max(20, Math.min(80, Math.ceil(len / 1.5)));
        const hw = 0.55 + 1.15 * Math.sqrt(vol);
        const pts = [];
        for (let k = 0; k <= n; k++) {
          const t = k / n;
          pts.push([bez(a.x, (a.x + b.x) * 0.5, b.x, t), bez(ya, cy, yb, t), bez(a.z, (a.z + b.z) * 0.5, b.z, t), t]);
        }
        const col = KIND_COL[f.kind] || KIND_COL.economic;
        const info = [KIND_ID[f.kind] ?? 0, vol, col[0], col[1]];
        const colv = [col[0], col[1], col[2], f.crossBorder ? 1 : 0];
        const rows = pts.map((p, k) => {
          const p0 = pts[Math.max(0, k - 1)], p1 = pts[Math.min(n, k + 1)];
          let tx = p1[0] - p0[0], tz = p1[2] - p0[2];
          const tl = Math.hypot(tx, tz) || 1;
          tx /= tl; tz /= tl;
          return { p, nx: -tz, nz: tx };
        });
        const tri = (A, B, C) => out.push(...A, ...B, ...C);
        const V = (r, side) => [r.p[0] + r.nx * hw * side, r.p[1], r.p[2] + r.nz * hw * side, side, r.p[3], info[0], info[1], ...colv];
        for (let k = 0; k < n; k++) {
          const L0 = V(rows[k], 1), R0 = V(rows[k], -1), L1 = V(rows[k + 1], 1), R1 = V(rows[k + 1], -1);
          tri(L0, R0, L1);
          tri(R0, R1, L1);
        }
      }
    }
    const gl = this.gl;
    const verts = new Float32Array(out);
    let rb = this.p12Arcs;
    if (!rb || !gl.isVertexArray(rb.vao)) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = this._buffer(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 44, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 44, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 44, 28);
      gl.bindVertexArray(null);
      rb = this.p12Arcs = { vao, buf, count: 0 };
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, rb.buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    }
    rb.count = verts.length / 11;
    this._p12Built = this.world;
  }

  _drawPhase12(L) {
    this._p12State();
    const res = { draws: 0, tris: 0, inst: 0 };
    const hasCities = this.demographicCities12.some((c) => c.cityTier >= 1);
    const hasFlows = this.demographicFlows12.length > 0;
    if (!this.demographicsVisible || (!hasCities && !hasFlows)) {
      for (const m of Object.values(this.p12Meshes || {})) if (m) m.instances = 0;
      this._p12Built = null; // beim Wiedereinschalten neu aufbauen
      return res;
    }
    if (this._p12Built !== this.world || !this.p12Arcs) this._buildDemographicsP12();
    const gl = this.gl;
    if (hasCities) {
      const cp = this.prog.p12city;
      const mood = this.lightingMood;
      const glow = mood === "dusk" ? 1.0 : mood === "golden" ? 0.55 : 0.10;
      gl.useProgram(cp.p);
      gl.uniformMatrix4fv(cp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform3fv(cp.u.uSunDir, L.sunDir ?? this._p12SunDir ?? [0.4, 0.8, 0.3]);
      gl.uniform3fv(cp.u.uSunColor, L.sun);
      gl.uniform3fv(cp.u.uSkyColor, L.sky);
      gl.uniform3fv(cp.u.uGroundColor, L.ground);
      gl.uniform3fv(cp.u.uFogColor, L.fog);
      gl.uniform1f(cp.u.uFogDensity, L.fogDensity);
      gl.uniform3fv(cp.u.uCamPos, this.camera.eye);
      gl.uniform1f(cp.u.uGlow, glow);
      gl.uniform1f(cp.u.uTime, this.animTime);
      const rg = this.p12Meshes.ring;
      if (rg && rg.instances) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        gl.bindVertexArray(rg.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, rg.count, gl.UNSIGNED_SHORT, 0, rg.instances);
        res.draws++; res.tris += rg.triangles * rg.instances; res.inst += rg.instances;
        gl.depthMask(true); gl.disable(gl.BLEND);
      }
    }
    const rb = this.p12Arcs;
    if (hasFlows && rb && rb.count) {
      const sp = this.prog.p12arc;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(sp.p);
      gl.uniformMatrix4fv(sp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform1f(sp.u.uTime, this.animTime);
      gl.uniform3fv(sp.u.uFogColor, L.fog);
      gl.uniform3fv(sp.u.uCamPos, this.camera.eye);
      gl.uniform1f(sp.u.uFogDensity, L.fogDensity);
      gl.bindVertexArray(rb.vao);
      gl.drawArrays(gl.TRIANGLES, 0, rb.count);
      res.draws++; res.tris += rb.count / 3;
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    return res;
  }

  _disposePhase12() {
    const gl = this.gl;
    if (!this._p12Ready) return;
    for (const m of Object.values(this.p12Meshes || {})) if (m && m.vao) gl.deleteVertexArray(m.vao);
    if (this.p12Arcs && this.p12Arcs.vao) gl.deleteVertexArray(this.p12Arcs.vao);
    if (this.texP12) gl.deleteTexture(this.texP12);
    this.p12Meshes = {};
    this.p12Arcs = null;
    this.texP12 = null;
  }

  // ================================================================ Phase 13 API
  _p13State() {
    if (this._p13Ready) return;
    this._p13Ready = true;
    this.energyPlants13 = [];
    this.energyGridLines13 = [];
    this.megaprojects13 = [];
    this.energyVisible13 = true;
    this._p13OverlayData = {};
    this._p13BalanceSigned = null;
    this.texP13 = null;
    this._p13TexDirty = true;
    this.p13Mesh = null;
    this.p13Lines = null;
    this._p13Built = null;
    this._p13Counts = { objects: 0, rings: 0, progress: 0, pylons: 0, plants: 0, megas: 0 };
  }

  _p13Num01(v, def) {
    if (v === undefined || v === null || v === "" || typeof v === "boolean" || !isFinite(+v)) return def;
    let x = +v;
    if (x > 1) x = x / 100;
    return clamp(x, 0, 1);
  }

  _p13PlantType(k) {
    if (typeof k === "number" || (typeof k === "string" && /^\s*\d+\s*$/.test(k))) {
      const n = Math.round(+k);
      return ["coal", "hydro", "wind_solar", "oil_gas", "nuclear"][clamp(isFinite(n) ? n : 0, 0, 4)];
    }
    const s = String(k ?? "coal").toLowerCase().replace(/[\s\-/]+/g, "_");
    if (s === "hydro" || s === "water" || s === "wasserkraft" || s === "dam") return "hydro";
    if (s === "wind_solar" || s === "wind" || s === "solar" || s === "renewable" || s === "renewables" || s === "windsolar") return "wind_solar";
    if (s === "oil_gas" || s === "oil" || s === "gas" || s === "oilgas") return "oil_gas";
    if (s === "nuclear" || s === "nuklear" || s === "kernkraft") return "nuclear";
    return "coal";
  }

  _p13MegaKind(k) {
    if (typeof k === "number" || (typeof k === "string" && /^\s*\d+\s*$/.test(k))) {
      const n = Math.round(+k);
      return ["national_grid", "mega_dam", "deepwater_hub", "fusion_lab"][clamp(isFinite(n) ? n : 0, 0, 3)];
    }
    const s = String(k ?? "national_grid").toLowerCase().replace(/[\s\-/]+/g, "_");
    if (s === "mega_dam" || s === "dam" || s === "megadam" || s === "tidal") return "mega_dam";
    if (s === "deepwater_hub" || s === "deepwater" || s === "hub" || s === "port_hub") return "deepwater_hub";
    if (s === "fusion_lab" || s === "fusion" || s === "lab") return "fusion_lab";
    return "national_grid";
  }

  _p13Mw(v, def) {
    if (v === undefined || v === null || v === "" || !isFinite(+v)) return def;
    return Math.max(0, +v);
  }

  /**
   * Phase 13: Energie-Zustand.
   * plants: [{ provId|prov_id, dominantPlant|dominant_plant, supplyMw|supply_mw, demandMw|demand_mw, blackoutRisk|blackout_risk, cleanShare|clean_share, nationId|nation_id }]
   * gridLines: [{ fromProv|from_prov, toProv|to_prov, flowMw|flow_mw, stress, nationId|nation_id }]
   * megaprojects: [{ provId|prov_id, kind, status, progress, nationId|nation_id }]
   * Auch setEnergyGridState({ plants, gridLines, megaprojects }).
   * [] / null loescht den jeweiligen Teil; gridLines/megaprojects === undefined behaelt die bisherigen Eintraege.
   */
  setEnergyGridState(plants, gridLines, megaprojects) {
    this._p13State();
    if (plants && !Array.isArray(plants) && typeof plants === "object") {
      const o = plants;
      gridLines = gridLines ?? o.gridLines ?? o.grid_lines ?? o.lines;
      megaprojects = megaprojects ?? o.megaprojects ?? o.mega_projects ?? o.projects;
      plants = o.plants ?? o.energyPlants ?? o.energy_plants ?? o.powerPlants ?? o.power_plants ?? [];
    }
    if (plants === undefined) plants = this.energyPlants13;
    if (plants === null) plants = [];
    if (gridLines === undefined) gridLines = this.energyGridLines13;
    if (gridLines === null) gridLines = [];
    if (megaprojects === undefined) megaprojects = this.megaprojects13;
    if (megaprojects === null) megaprojects = [];
    const PL = [];
    if (Array.isArray(plants)) {
      for (const p of plants.slice(0, 600)) {
        if (!p || typeof p !== "object") continue;
        const pid = this._p5ValidProv(p.provId ?? p.prov_id ?? p.provinceId ?? p.province_id ?? p.province ?? p.id);
        if (pid < 0) continue;
        const nid = p.nationId ?? p.nation_id ?? p.nation;
        PL.push({
          provId: pid,
          dominantPlant: this._p13PlantType(p.dominantPlant ?? p.dominant_plant ?? p.plant ?? p.plantType ?? p.plant_type ?? p.kind ?? p.type),
          supplyMw: this._p13Mw(p.supplyMw ?? p.supply_mw ?? p.supply, 0),
          demandMw: this._p13Mw(p.demandMw ?? p.demand_mw ?? p.demand, 0),
          blackoutRisk: this._p13Num01(p.blackoutRisk ?? p.blackout_risk ?? p.risk, 0),
          cleanShare: this._p13Num01(p.cleanShare ?? p.clean_share, 0),
          nationId: nid === undefined || nid === null ? (this.world ? this.world.provinces[pid].realm : null) : nid,
        });
      }
    }
    const GL = [];
    const flows = [];
    if (Array.isArray(gridLines)) {
      for (const g of gridLines.slice(0, 600)) {
        if (!g || typeof g !== "object") continue;
        const a = this._p5ValidProv(g.fromProv ?? g.from_prov ?? g.from ?? g.a ?? g.provA ?? g.prov_a);
        const b = this._p5ValidProv(g.toProv ?? g.to_prov ?? g.to ?? g.b ?? g.provB ?? g.prov_b);
        if (a < 0 || b < 0 || a === b) continue;
        const f = this._p13Mw(g.flowMw ?? g.flow_mw ?? g.flow, 0);
        flows.push(f);
        const nid = g.nationId ?? g.nation_id ?? g.nation;
        GL.push({ fromProv: a, toProv: b, flowMw: f, flow: 0, stress: this._p13Num01(g.stress ?? g.gridStress ?? g.grid_stress ?? g.load, 0), nationId: nid ?? null });
      }
    }
    const fmax = Math.max(0, ...flows);
    for (const g of GL) g.flow = fmax > 0 ? clamp(g.flowMw / fmax, 0, 1) : 0.5;
    const MP = [];
    if (Array.isArray(megaprojects)) {
      for (const q of megaprojects.slice(0, 300)) {
        if (!q || typeof q !== "object") continue;
        const pid = this._p5ValidProv(q.provId ?? q.prov_id ?? q.provinceId ?? q.province_id ?? q.province ?? q.id);
        if (pid < 0) continue;
        let prog = +(q.progress ?? q.progress_pct ?? q.percent ?? 0);
        if (!isFinite(prog)) prog = 0;
        if (prog > 0 && prog <= 1 && (q.progress01 === true)) prog *= 100;
        prog = clamp(prog, 0, 100);
        const st = String(q.status ?? "").toLowerCase();
        const completed = st === "completed" || st === "complete" || st === "done" || st === "finished" || q.status === 1 || q.completed === true || (st === "" && prog >= 100);
        const nid = q.nationId ?? q.nation_id ?? q.nation;
        MP.push({ provId: pid, kind: this._p13MegaKind(q.kind ?? q.projectKind ?? q.project_kind ?? q.type), status: completed ? "completed" : "building", progress: completed ? 100 : prog, nationId: nid ?? null });
      }
    }
    this.energyPlants13 = PL;
    this.energyGridLines13 = GL;
    this.megaprojects13 = MP;
    this._p13Built = null;
    return this;
  }

  getEnergyGridState() {
    this._p13State();
    return {
      plants: this.energyPlants13.map((p) => ({ ...p })),
      gridLines: this.energyGridLines13.map((g) => ({ ...g })),
      megaprojects: this.megaprojects13.map((q) => ({ ...q })),
      visible: !!this.energyVisible13,
    };
  }

  getPhase13Stats() {
    this._p13State();
    const types = { coal: 0, hydro: 0, wind_solar: 0, oil_gas: 0, nuclear: 0 };
    for (const p of this.energyPlants13) types[p.dominantPlant]++;
    const kinds = { national_grid: 0, mega_dam: 0, deepwater_hub: 0, fusion_lab: 0 };
    for (const q of this.megaprojects13) kinds[q.kind]++;
    const c = this._p13Counts;
    return {
      plantCount: this.energyPlants13.length,
      plantTypes: types,
      blackoutPlantCount: this.energyPlants13.filter((p) => p.blackoutRisk > 0.35).length,
      gridLineCount: this.energyGridLines13.length,
      stressedGridLineCount: this.energyGridLines13.filter((g) => g.stress > 0.5).length,
      megaprojectCount: this.megaprojects13.length,
      megaprojectKinds: kinds,
      buildingCount: this.megaprojects13.filter((q) => q.status === "building").length,
      completedCount: this.megaprojects13.filter((q) => q.status === "completed").length,
      objectInstances: this.p13Mesh ? this.p13Mesh.instances : 0,
      pylonInstances: c.pylons,
      lineVertices: this.p13Lines ? this.p13Lines.count : 0,
      energyVisible: !!this.energyVisible13,
      overlay: this.overlay,
    };
  }

  /** Phase 13: Overlay-Daten { energyBalance|energy_balance, emissions, gridStress|grid_stress, energyBalanceSigned? }. null setzt alles auf den Demo-Fallback zurueck. */
  setEnergyOverlayData(data) {
    this._p13State();
    if (data === null) { this._p13OverlayData = {}; this._p13BalanceSigned = null; this._p13TexDirty = true; return this; }
    if (!data || typeof data !== "object") return this;
    const put = (key, v) => {
      if (v === undefined) return;
      if (v === null) delete this._p13OverlayData[key];
      else if (typeof v.length === "number") this._p13OverlayData[key] = Array.from(v, (x) => +x);
    };
    put("energy_balance", data.energyBalance ?? data.energy_balance ?? data.grid_balance ?? data.gridBalance);
    put("emissions", data.emissions ?? data.emissions_mt ?? data.co2 ?? data.co2_emissions);
    put("grid_stress", data.gridStress ?? data.grid_stress ?? data.blackoutRisk ?? data.blackout_risk);
    const sg = data.energyBalanceSigned ?? data.energy_balance_signed ?? data.balanceSigned;
    if (sg !== undefined) this._p13BalanceSigned = sg === null ? null : !!sg;
    this._p13TexDirty = true;
    return this;
  }

  /**
   * Provinz-Overlay-Werte setzen. Form 1: setProvinceOverlayValues({ energy_balance, emissions, grid_stress, urbanization, ... })
   * Form 2: setProvinceOverlayValues(mode, array). Phase-13-Schluessel gehen an die Phase-13-Daten, Phase-12-Schluessel an Phase 12.
   */
  setProvinceOverlayValues(values, maybeArray) {
    this._p13State();
    if (maybeArray !== undefined || typeof values === "string" || typeof values === "number") {
      const mode = this._p13ResolveOverlay(values);
      const arr = maybeArray;
      if (mode === "energy_balance" || mode === "emissions" || mode === "grid_stress") return this.setEnergyOverlayData({ [mode]: arr === undefined ? null : arr });
      if (mode === "hazard_risk" || mode === "disaster_damage" || mode === "resilience_index") return this.setCrisisOverlayData({ [mode]: arr === undefined ? null : arr });
      if (mode === "public_trust" || mode === "info_security" || mode === "media_reach") return this.setInfoOverlayData({ [mode]: arr === undefined ? null : arr });
      if (mode === "health_index" || mode === "epidemic_risk" || mode === "care_capacity") return this.setHealthOverlayData({ [mode]: arr === undefined ? null : arr });
      if (mode === "rule_of_law" || mode === "crime_rate" || mode === "corruption_index") return this.setJusticeOverlayData({ [mode]: arr === undefined ? null : arr });
      if (mode === "human_capital" || mode === "research_output" || mode === "orbital_coverage") return this.setScienceOverlayData({ [mode]: arr === undefined ? null : arr });
      if (mode === "urbanization" || mode === "social_unrest" || mode === "migration") return this.setDemographicOverlayData({ [mode]: arr === undefined ? null : arr });
      if (values === null) return this;
      return this;
    }
    if (values === null) { this.setEnergyOverlayData(null); return this; }
    if (!values || typeof values !== "object") return this;
    this.setEnergyOverlayData(values);
    const p12 = {};
    for (const k of ["urbanization", "urbanization_rate", "socialUnrest", "social_unrest", "migration", "netMigration", "net_migration", "migrationSigned"]) if (values[k] !== undefined) p12[k] = values[k];
    if (Object.keys(p12).length) this.setDemographicOverlayData(p12);
    const p14 = {};
    for (const k of ["hazardRisk", "hazard_risk", "disasterDamage", "disaster_damage", "resilienceIndex", "resilience_index"]) if (values[k] !== undefined) p14[k] = values[k];
    if (Object.keys(p14).length) this.setCrisisOverlayData(p14);
    const p15 = {};
    for (const k of ["publicTrust", "public_trust", "infoSecurity", "info_security", "mediaReach", "media_reach"]) if (values[k] !== undefined) p15[k] = values[k];
    if (Object.keys(p15).length) this.setInfoOverlayData(p15);
    const p16 = {};
    for (const k of ["healthIndex", "health_index", "epidemicRisk", "epidemic_risk", "careCapacity", "care_capacity"]) if (values[k] !== undefined) p16[k] = values[k];
    if (Object.keys(p16).length) this.setHealthOverlayData(p16);
    const p17 = {};
    for (const k of ["ruleOfLaw", "rule_of_law", "crimeRate", "crime_rate", "corruptionIndex", "corruption_index"]) if (values[k] !== undefined) p17[k] = values[k];
    if (Object.keys(p17).length) this.setJusticeOverlayData(p17);
    const p18 = {};
    for (const k of ["humanCapital", "human_capital", "researchOutput", "research_output", "orbitalCoverage", "orbital_coverage"]) if (values[k] !== undefined) p18[k] = values[k];
    if (Object.keys(p18).length) this.setScienceOverlayData(p18);
    return this;
  }

  getEnergyOverlayData() {
    this._p13State();
    if (!this.world) return null;
    return { energyBalance: Array.from(this._p13OverlayValues("energy_balance")), emissions: Array.from(this._p13OverlayValues("emissions")), gridStress: Array.from(this._p13OverlayValues("grid_stress")) };
  }

  _p13OverlayValues(key) {
    this._p13State();
    const w = this.world;
    const P = Math.min(w.provinces.length, PROV_TEX_W);
    const props = {
      energy_balance: ["energy_balance", "energyBalance", "grid_balance", "gridBalance", "grid_balance_mw", "energy_balance_mw"],
      emissions: ["emissions", "emissions_mt", "co2", "co2_emissions", "co2Emissions"],
      grid_stress: ["grid_stress", "gridStress", "blackout_risk", "blackoutRisk"],
    }[key];
    const ov = this._p13OverlayData[key];
    const vals = new Float32Array(P);
    const hsh = (i, s) => ((Math.sin(i * 12.9898 + s * 78.233) * 43758.5453) % 1 + 1) % 1;
    let explicit = false;
    const plant = (i) => this.energyPlants13.find((p) => p.provId === i);
    for (let i = 0; i < P; i++) {
      const pr = w.provinces[i];
      let v;
      let signedRaw = false;
      if (ov && ov[i] !== undefined && isFinite(ov[i])) { v = ov[i]; explicit = true; }
      else {
        for (const k of props) if (pr[k] !== undefined && isFinite(+pr[k])) { v = +pr[k]; explicit = true; break; }
      }
      if (v === undefined) {
        const cx = pr.centroid ? pr.centroid[0] : 0, cz = pr.centroid ? pr.centroid[1] : 0;
        const r = pr.realm ?? 0;
        const pl = plant(i);
        if (key === "energy_balance") {
          v = 0.5 + 0.40 * Math.sin(cx * 0.033 + 0.4) * Math.cos(cz * 0.039 + 1.2) + 0.15 * (hsh(r + 1, 3.3) - 0.5) + 0.07 * (hsh(i + 1, 7.7) - 0.5);
          if (pl && pl.demandMw + pl.supplyMw > 0) v = 0.5 * v + 0.5 * (0.5 + 0.5 * clamp((pl.supplyMw - pl.demandMw) / Math.max(1, pl.supplyMw + pl.demandMw), -1, 1));
        } else if (key === "emissions") {
          v = 0.5 + 0.34 * Math.cos(cx * 0.041 - cz * 0.027 + 0.9) + 0.16 * (hsh(r + 1, 8.8) - 0.5) + 0.10 * (clamp(pr.prosperity ?? 0.5, 0, 1) - 0.5) + 0.07 * (hsh(i + 1, 1.3) - 0.5);
          if (pl) v = 0.55 * v + 0.45 * (1 - pl.cleanShare);
        } else {
          v = 0.5 + 0.34 * Math.sin(cx * 0.03 + cz * 0.036 - 0.7) + 0.16 * (hsh(r + 1, 5.5) - 0.5) + 0.07 * (hsh(i + 1, 6.6) - 0.5);
          if (pl) v = 0.5 * v + 0.5 * pl.blackoutRisk;
        }
      }
      vals[i] = v;
    }
    if (explicit) {
      let mx = 0, neg = false;
      for (let i = 0; i < P; i++) { if (isFinite(vals[i])) { mx = Math.max(mx, Math.abs(vals[i])); if (vals[i] < -1e-6) neg = true; } }
      if (key === "energy_balance") {
        const signed = this._p13BalanceSigned !== null && this._p13BalanceSigned !== undefined ? this._p13BalanceSigned : neg;
        if (signed) {
          const sc = mx > 1.001 ? (mx > 100 ? 100 : mx) : 1;
          for (let i = 0; i < P; i++) vals[i] = (clamp(vals[i] / sc, -1, 1) + 1) * 0.5;
        } else if (mx > 1.001) {
          for (let i = 0; i < P; i++) vals[i] = vals[i] / (mx > 100 ? 100 : mx);
        }
      } else if (mx > 1.001) {
        for (let i = 0; i < P; i++) vals[i] = vals[i] / (mx > 100 ? 100 : mx);
      }
    } else if (P > 1) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < P; i++) { mn = Math.min(mn, vals[i]); mx = Math.max(mx, vals[i]); }
      const span = mx - mn;
      for (let i = 0; i < P; i++) vals[i] = span > 1e-6 ? (vals[i] - mn) / span : 0.5;
    }
    for (let i = 0; i < P; i++) vals[i] = clamp(isFinite(vals[i]) ? vals[i] : 0.5, 0, 1);
    return vals;
  }

  _p13Upload() {
    this._p13State();
    const gl = this.gl;
    if (!this.texP13 || !gl.isTexture(this.texP13)) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PROV_TEX_W, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.texP13 = t;
      this._p13TexDirty = true;
    }
    if (!this._p13TexDirty) return;
    const data = new Uint8Array(PROV_TEX_W * 4);
    if (this.world) {
      const P = Math.min(this.world.provinces.length, PROV_TEX_W);
      const a = this._p13OverlayValues("energy_balance"), b2 = this._p13OverlayValues("emissions"), c = this._p13OverlayValues("grid_stress");
      const b = (v) => Math.round(clamp(v, 0, 1) * 255);
      for (let i = 0; i < P; i++) { const o = i * 4; data[o] = b(a[i]); data[o + 1] = b(b2[i]); data[o + 2] = b(c[i]); data[o + 3] = 255; }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texP13);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PROV_TEX_W, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this._p13TexDirty = false;
  }

  _p13BindTerrain(pr) {
    this._p13Upload();
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE8);
    gl.bindTexture(gl.TEXTURE_2D, this.texP13);
    if (pr.u.uP13) gl.uniform1i(pr.u.uP13, 8);
    gl.activeTexture(gl.TEXTURE0);
  }

  _p13Init() {
    this._p13State();
    const gl = this.gl;
    if (this.p13Mesh && gl.isVertexArray(this.p13Mesh.vao)) return;
    this.p13Mesh = this._createInstancedMesh(meshP13Objects());
  }

  _buildEnergyP13() {
    this._p13Init();
    const inst = [];
    const counts = { objects: 0, rings: 0, progress: 0, pylons: 0, plants: 0, megas: 0 };
    const TYPE_ID = { coal: 0, hydro: 1, wind_solar: 2, oil_gas: 3, nuclear: 4 };
    const KIND_ID = { national_grid: 10, mega_dam: 11, deepwater_hub: 12, fusion_lab: 13 };
    const gy = (x, z) => Math.max(SEA_Y, this.heightAt(x, z)) - 0.05;
    if (this.world) {
      for (const p of this.energyPlants13) {
        const an = this._provAnchor(p.provId);
        if (!an) continue;
        // Versatz weg vom Provinzzentrum, damit Stadtcluster nicht verdeckt werden
        const ang = (p.provId * 2.39996) % (Math.PI * 2);
        let x = an.x + Math.cos(ang) * 3.2, z = an.z + Math.sin(ang) * 3.2;
        if (this.heightAt(x, z) < SEA_Y + 0.02) { x = an.x + Math.cos(ang) * 1.2; z = an.z + Math.sin(ang) * 1.2; }
        const size = 1.75 + 0.4 * clamp(Math.log10(1 + p.supplyMw) / 3, 0, 1);
        const rot = ang + 0.7;
        inst.push([x, gy(x, z), z, rot, size, size, size, TYPE_ID[p.dominantPlant] ?? 0, p.blackoutRisk, 0, p.provId * 0.37, p.cleanShare]);
        counts.plants++;
        if (p.blackoutRisk > 0.35) {
          inst.push([x, Math.max(SEA_Y, this.heightAt(x, z)) + 0.15, z, 0, size * 0.85, 1, size * 0.85, 5, p.blackoutRisk, 0, p.provId * 0.9, 0]);
          counts.rings++;
        }
      }
      for (const q of this.megaprojects13) {
        const an = this._provAnchor(q.provId);
        if (!an) continue;
        const ang = (q.provId * 2.39996) % (Math.PI * 2) + Math.PI;
        let x = an.x + Math.cos(ang) * 4.2, z = an.z + Math.sin(ang) * 4.2;
        if (this.heightAt(x, z) < SEA_Y + 0.02) { x = an.x + Math.cos(ang) * 1.5; z = an.z + Math.sin(ang) * 1.5; }
        const done = q.status === "completed";
        const s = 1.9;
        inst.push([x, gy(x, z), z, ang * 0.3, s, s, s, KIND_ID[q.kind] ?? 10, q.progress / 100, done ? 1 : 0, q.provId * 0.5, 0]);
        counts.megas++;
        if (!done) {
          inst.push([x, Math.max(SEA_Y, this.heightAt(x, z)) + 0.18, z, 0, 1.55, 1, 1.55, 14, q.progress / 100, 0, 0, 0]);
          counts.progress++;
        }
      }
    }

    // Hochspannungsleitungen: gelaendefolgend, immer ueber dem Terrain
    const out = [];
    if (this.world) {
      for (const g of this.energyGridLines13) {
        const a = this._provAnchor(g.fromProv), b = this._provAnchor(g.toProv);
        if (!a || !b) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (!isFinite(len) || len < 1.0) continue;
        const n = Math.max(8, Math.min(120, Math.ceil(len / 1.2)));
        const ground = [];
        for (let k = 0; k <= n; k++) {
          const t = k / n;
          const x = a.x + dx * t, z = a.z + dz * t;
          // lokales Maximum quer und laengs, damit die Leitung zwischen Stuetzpunkten nicht einschneidet
          let h = Math.max(SEA_Y, this.heightAt(x, z));
          for (const [ox, oz] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) h = Math.max(h, this.heightAt(x + ox, z + oz));
          ground.push(h);
        }
        const pts = [];
        const LIFT = 5.6;
        for (let k = 0; k <= n; k++) {
          let h = ground[k];
          for (let d = 1; d <= 2; d++) { if (k - d >= 0) h = Math.max(h, ground[k - d]); if (k + d <= n) h = Math.max(h, ground[k + d]); }
          const t = k / n;
          pts.push([a.x + dx * t, h + LIFT - 0.9 * Math.sin(Math.PI * t) * 0.0, a.z + dz * t, t]);
        }
        // Durchhang zwischen den Masten
        const span = Math.max(3, Math.round(9 / (len / n)));
        const pyl = [];
        for (let k = 0; k <= n; k += span) pyl.push(k);
        if (pyl[pyl.length - 1] !== n) pyl.push(n);
        for (let s = 0; s < pyl.length - 1; s++) {
          const k0 = pyl[s], k1 = pyl[s + 1];
          for (let k = k0; k <= k1; k++) {
            const u = (k - k0) / Math.max(1, k1 - k0);
            pts[k][1] -= 0.9 * Math.sin(Math.PI * u);
          }
        }
        // Sicherheit: Leitung nie unter Gelaende + 3.2
        for (let k = 0; k <= n; k++) pts[k][1] = Math.max(pts[k][1], ground[k] + 3.4);
        const stress = clamp(g.stress, 0, 1), flow = clamp(g.flow, 0, 1);
        const rows = pts.map((p, k) => {
          const p0 = pts[Math.max(0, k - 1)], p1 = pts[Math.min(n, k + 1)];
          let tx = p1[0] - p0[0], tz = p1[2] - p0[2];
          const tl = Math.hypot(tx, tz) || 1;
          tx /= tl; tz /= tl;
          return { p, nx: -tz, nz: tx };
        });
        const tri = (A, B, C) => out.push(...A, ...B, ...C);
        const hw = 0.62;
        const H = (r, side) => [r.p[0] + r.nx * hw * side, r.p[1], r.p[2] + r.nz * hw * side, side, r.p[3], stress, flow, 1, 1, 1, 0];
        const Vv = (r, up) => [r.p[0], r.p[1] + (up > 0 ? hw : -hw), r.p[2], up, r.p[3], stress, flow, 1, 1, 1, 1];
        for (let k = 0; k < n; k++) {
          const L0 = H(rows[k], 1), R0 = H(rows[k], -1), L1 = H(rows[k + 1], 1), R1 = H(rows[k + 1], -1);
          tri(L0, R0, L1); tri(R0, R1, L1);
          const U0 = Vv(rows[k], 1), D0 = Vv(rows[k], -1), U1 = Vv(rows[k + 1], 1), D1 = Vv(rows[k + 1], -1);
          tri(U0, D0, U1); tri(D0, D1, U1);
        }
        for (const k of pyl) {
          const x = pts[k][0], z = pts[k][2];
          const gh = Math.max(SEA_Y, this.heightAt(x, z)) - 0.05;
          const top = pts[k][1] + 0.9;
          const hgt = Math.max(1.0, top - gh);
          const yaw = Math.atan2(dx, dz);
          inst.push([x, gh, z, yaw, 1.0, hgt / 5.2, 1.0, 6, 0, 0, 0, 0]);
          counts.pylons++;
        }
      }
    }
    this._uploadInstances(this.p13Mesh, new Float32Array(inst.flat()));
    this._p13Counts = counts;

    const gl = this.gl;
    const verts = new Float32Array(out);
    let rb = this.p13Lines;
    if (!rb || !gl.isVertexArray(rb.vao)) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = this._buffer(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 44, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 44, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 44, 28);
      gl.bindVertexArray(null);
      rb = this.p13Lines = { vao, buf, count: 0 };
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, rb.buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    }
    rb.count = verts.length / 11;
    this._p13Built = this.world;
  }

  _drawPhase13(L) {
    this._p13State();
    const res = { draws: 0, tris: 0, inst: 0 };
    const any = this.energyPlants13.length > 0 || this.energyGridLines13.length > 0 || this.megaprojects13.length > 0;
    if (!this.energyVisible13 || !any) return res;
    if (this._p13Built !== this.world || !this.p13Mesh || !this.gl.isVertexArray(this.p13Mesh.vao)) this._buildEnergyP13();
    const gl = this.gl;
    const m = this.p13Mesh;
    if (m && m.instances) {
      const cp = this.prog.p13obj;
      const mood = this.lightingMood;
      gl.useProgram(cp.p);
      gl.uniformMatrix4fv(cp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform3fv(cp.u.uSunDir, L.sunDir ?? this._p13SunDir ?? [0.4, 0.8, 0.3]);
      gl.uniform3fv(cp.u.uSunColor, L.sun);
      gl.uniform3fv(cp.u.uSkyColor, L.sky);
      gl.uniform3fv(cp.u.uGroundColor, L.ground);
      gl.uniform3fv(cp.u.uFogColor, L.fog);
      gl.uniform1f(cp.u.uFogDensity, L.fogDensity);
      gl.uniform3fv(cp.u.uCamPos, this.camera.eye);
      gl.uniform1f(cp.u.uTime, this.animTime);
      gl.uniform1f(cp.u.uGlow, mood === "dusk" ? 1.0 : mood === "golden" ? 0.5 : 0.0);
      // deckende Teile und transparente Ringe im selben Draw: Blending an, Tiefe schreiben an (Ringe liegen flach)
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, m.instances);
      res.draws++; res.tris += m.triangles * m.instances; res.inst += m.instances;
      gl.disable(gl.BLEND);
    }
    const rb = this.p13Lines;
    if (this.energyGridLines13.length && rb && rb.count) {
      const sp = this.prog.p13line;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(sp.p);
      gl.uniformMatrix4fv(sp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform1f(sp.u.uTime, this.animTime);
      gl.bindVertexArray(rb.vao);
      gl.drawArrays(gl.TRIANGLES, 0, rb.count);
      res.draws++; res.tris += rb.count / 3;
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    return res;
  }

  _disposePhase13() {
    const gl = this.gl;
    if (!this._p13Ready) return;
    if (this.p13Mesh && this.p13Mesh.vao) gl.deleteVertexArray(this.p13Mesh.vao);
    if (this.p13Lines && this.p13Lines.vao) gl.deleteVertexArray(this.p13Lines.vao);
    if (this.texP13) gl.deleteTexture(this.texP13);
    this.p13Mesh = null;
    this.p13Lines = null;
    this.texP13 = null;
  }

  // ================================================================ Phase 14 API
  _p14State() {
    if (this._p14Ready) return;
    this._p14Ready = true;
    this.crisisHazards14 = [];
    this.resilienceSites14 = [];
    this.reliefOps14 = [];
    this.crisisVisible14 = true;
    this._p14OverlayData = {};
    this.texP14 = null;
    this._p14TexDirty = true;
    this.p14Mesh = null;
    this.p14Arcs = null;
    this._p14Built = null;
    this._p14Counts = { hazards: 0, sites: 0, markers: 0, beacons: 0, arcs: 0 };
  }

  _p14Num01(v, def) {
    if (v === undefined || v === null || v === "" || typeof v === "boolean" || !isFinite(+v)) return def;
    let x = +v;
    if (x > 1) x = x / 100;
    return clamp(x, 0, 1);
  }

  _p14Kind(k, names, aliases) {
    if (typeof k === "number" || (typeof k === "string" && /^\s*\d+\s*$/.test(k))) {
      const n = Math.round(+k);
      return names[clamp(isFinite(n) ? n : 0, 0, names.length - 1)];
    }
    const s = String(k ?? names[0]).toLowerCase().replace(/[\s\-/]+/g, "_");
    if (names.includes(s)) return s;
    if (aliases[s]) return aliases[s];
    return names[0];
  }

  _p14HazardKind(k) {
    return this._p14Kind(k, ["cyclone", "drought", "wildfire", "quake", "flood"], { storm: "cyclone", hurricane: "cyclone", typhoon: "cyclone", sturm: "cyclone", heatwave: "drought", duerre: "drought", fire: "wildfire", waldbrand: "wildfire", earthquake: "quake", beben: "quake", flood_: "flood", flut: "flood", inundation: "flood" });
  }

  _p14ReliefKind(k) {
    return this._p14Kind(k, ["emergency_rescue", "reconstruction", "pact_convoy"], { rescue: "emergency_rescue", emergency: "emergency_rescue", rebuild: "reconstruction", wiederaufbau: "reconstruction", pact: "pact_convoy", convoy: "pact_convoy" });
  }

  _p14Tier(v) {
    if (v === true) return 1;
    if (v === false || v === undefined || v === null || v === "") return 0;
    const x = +v;
    return isFinite(x) ? Math.max(0, x) : 0;
  }

  /**
   * Phase 14: Krisen-Zustand.
   * hazards: [{ provId|prov_id, kind, severity, ticksLeft|ticks_left, nationId|nation_id }]
   * resilienceSites: [{ provId|prov_id, levee, radar, shelter, reservoir, resilienceIndex|resilience_index, nationId|nation_id }]
   * reliefOps: [{ fromProv|from_prov, toProv|to_prov, kind, progress, nationId|nation_id }]
   * Auch setCrisisState({ hazards, resilienceSites, reliefOps }).
   * [] / null loescht den jeweiligen Teil; undefined behaelt die bisherigen Eintraege.
   */
  setCrisisState(hazards, resilienceSites, reliefOps) {
    this._p14State();
    if (hazards && !Array.isArray(hazards) && typeof hazards === "object") {
      const o = hazards;
      resilienceSites = resilienceSites ?? o.resilienceSites ?? o.resilience_sites ?? o.sites;
      reliefOps = reliefOps ?? o.reliefOps ?? o.relief_ops ?? o.ops;
      hazards = o.hazards ?? o.crisisHazards ?? o.crisis_hazards ?? o.disasters ?? [];
    }
    if (hazards === undefined) hazards = this.crisisHazards14;
    if (hazards === null) hazards = [];
    if (resilienceSites === undefined) resilienceSites = this.resilienceSites14;
    if (resilienceSites === null) resilienceSites = [];
    if (reliefOps === undefined) reliefOps = this.reliefOps14;
    if (reliefOps === null) reliefOps = [];
    const HZ = [];
    if (Array.isArray(hazards)) {
      for (const h of hazards.slice(0, 600)) {
        if (!h || typeof h !== "object") continue;
        const pid = this._p5ValidProv(h.provId ?? h.prov_id ?? h.provinceId ?? h.province_id ?? h.province ?? h.id);
        if (pid < 0) continue;
        let tl = +(h.ticksLeft ?? h.ticks_left ?? h.ticks ?? 0);
        if (!isFinite(tl)) tl = 0;
        const nid = h.nationId ?? h.nation_id ?? h.nation;
        HZ.push({
          provId: pid,
          kind: this._p14HazardKind(h.kind ?? h.hazardKind ?? h.hazard_kind ?? h.type ?? h.hazard),
          severity: this._p14Num01(h.severity ?? h.intensity ?? h.strength, 0.6),
          ticksLeft: Math.max(0, tl),
          nationId: nid === undefined || nid === null ? (this.world ? this.world.provinces[pid].realm : null) : nid,
        });
      }
    }
    const RS = [];
    if (Array.isArray(resilienceSites)) {
      for (const s of resilienceSites.slice(0, 600)) {
        if (!s || typeof s !== "object") continue;
        const pid = this._p5ValidProv(s.provId ?? s.prov_id ?? s.provinceId ?? s.province_id ?? s.province ?? s.id);
        if (pid < 0) continue;
        const nid = s.nationId ?? s.nation_id ?? s.nation;
        RS.push({
          provId: pid,
          levee: this._p14Tier(s.levee ?? s.levees ?? s.deich),
          radar: this._p14Tier(s.radar ?? s.radars),
          shelter: this._p14Tier(s.shelter ?? s.shelters ?? s.schutzraum),
          reservoir: this._p14Tier(s.reservoir ?? s.reservoirs ?? s.speicher),
          resilienceIndex: this._p14Num01(s.resilienceIndex ?? s.resilience_index ?? s.resilience, 0),
          nationId: nid === undefined || nid === null ? (this.world ? this.world.provinces[pid].realm : null) : nid,
        });
      }
    }
    const RO = [];
    if (Array.isArray(reliefOps)) {
      for (const o of reliefOps.slice(0, 600)) {
        if (!o || typeof o !== "object") continue;
        const a = this._p5ValidProv(o.fromProv ?? o.from_prov ?? o.from ?? o.source ?? o.a);
        const b = this._p5ValidProv(o.toProv ?? o.to_prov ?? o.to ?? o.target ?? o.b ?? a);
        if (a < 0 || b < 0) continue;
        let pr = +(o.progress ?? o.progress_pct ?? o.percent ?? 0);
        if (!isFinite(pr)) pr = 0;
        const nid = o.nationId ?? o.nation_id ?? o.nation;
        RO.push({ fromProv: a, toProv: b, kind: this._p14ReliefKind(o.kind ?? o.reliefKind ?? o.relief_kind ?? o.type), progress: clamp(pr, 0, 100), nationId: nid ?? null });
      }
    }
    this.crisisHazards14 = HZ;
    this.resilienceSites14 = RS;
    this.reliefOps14 = RO;
    this._p14Built = null;
    this._p14TexDirty = true;
    return this;
  }

  getCrisisState() {
    this._p14State();
    return {
      hazards: this.crisisHazards14.map((h) => ({ ...h })),
      resilienceSites: this.resilienceSites14.map((s) => ({ ...s })),
      reliefOps: this.reliefOps14.map((o) => ({ ...o })),
      visible: !!this.crisisVisible14,
    };
  }

  getPhase14Stats() {
    this._p14State();
    const hk = { cyclone: 0, drought: 0, wildfire: 0, quake: 0, flood: 0 };
    for (const h of this.crisisHazards14) hk[h.kind]++;
    const rk = { emergency_rescue: 0, reconstruction: 0, pact_convoy: 0 };
    for (const o of this.reliefOps14) rk[o.kind]++;
    const tiers = { levee: 0, radar: 0, shelter: 0, reservoir: 0 };
    for (const s of this.resilienceSites14) for (const k of Object.keys(tiers)) if (s[k] > 0) tiers[k]++;
    const c = this._p14Counts;
    return {
      hazardCount: this.crisisHazards14.length,
      hazardKinds: hk,
      resilienceSiteCount: this.resilienceSites14.length,
      resilienceTiers: tiers,
      reliefOpCount: this.reliefOps14.length,
      reliefKinds: rk,
      reliefArcCount: this.reliefOps14.filter((o) => o.fromProv !== o.toProv).length,
      reliefBeaconCount: this.reliefOps14.filter((o) => o.fromProv === o.toProv).length,
      objectInstances: this.p14Mesh ? this.p14Mesh.instances : 0,
      markerInstances: c.markers,
      arcVertices: this.p14Arcs ? this.p14Arcs.count : 0,
      crisisVisible: !!this.crisisVisible14,
      overlay: this.overlay,
    };
  }

  /** Phase 14: Overlay-Daten { hazardRisk|hazard_risk, disasterDamage|disaster_damage, resilienceIndex|resilience_index }. null setzt auf den Demo-Fallback zurueck. */
  setCrisisOverlayData(data) {
    this._p14State();
    if (data === null) { this._p14OverlayData = {}; this._p14TexDirty = true; return this; }
    if (!data || typeof data !== "object") return this;
    const put = (key, v) => {
      if (v === undefined) return;
      if (v === null) delete this._p14OverlayData[key];
      else if (typeof v.length === "number") this._p14OverlayData[key] = Array.from(v, (x) => +x);
    };
    put("hazard_risk", data.hazardRisk ?? data.hazard_risk ?? data.risk);
    put("disaster_damage", data.disasterDamage ?? data.disaster_damage ?? data.damage);
    put("resilience_index", data.resilienceIndex ?? data.resilience_index ?? data.resilience);
    this._p14TexDirty = true;
    return this;
  }

  getCrisisOverlayData() {
    this._p14State();
    if (!this.world) return null;
    return { hazardRisk: Array.from(this._p14OverlayValues("hazard_risk")), disasterDamage: Array.from(this._p14OverlayValues("disaster_damage")), resilienceIndex: Array.from(this._p14OverlayValues("resilience_index")) };
  }

  _p14OverlayValues(key) {
    this._p14State();
    const w = this.world;
    const P = Math.min(w.provinces.length, PROV_TEX_W);
    const props = {
      hazard_risk: ["hazard_risk", "hazardRisk", "crisis_risk", "disaster_risk"],
      disaster_damage: ["disaster_damage", "disasterDamage", "damage"],
      resilience_index: ["resilience_index", "resilienceIndex", "resilience"],
    }[key];
    const ov = this._p14OverlayData[key];
    const vals = new Float32Array(P);
    const hsh = (i, s) => ((Math.sin(i * 12.9898 + s * 78.233) * 43758.5453) % 1 + 1) % 1;
    let explicit = false;
    for (let i = 0; i < P; i++) {
      const pr = w.provinces[i];
      let v;
      if (ov && ov[i] !== undefined && isFinite(ov[i])) { v = ov[i]; explicit = true; }
      else {
        for (const k of props) if (pr[k] !== undefined && isFinite(+pr[k])) { v = +pr[k]; explicit = true; break; }
      }
      if (v === undefined) {
        const cx = pr.centroid ? pr.centroid[0] : 0, cz = pr.centroid ? pr.centroid[1] : 0;
        const r = pr.realm ?? 0;
        const hz = this.crisisHazards14.find((h) => h.provId === i);
        const site = this.resilienceSites14.find((s) => s.provId === i);
        if (key === "hazard_risk") {
          v = 0.5 + 0.36 * Math.sin(cx * 0.037 + 1.1) * Math.cos(cz * 0.031 - 0.4) + 0.15 * (hsh(r + 1, 2.7) - 0.5) + 0.08 * (hsh(i + 1, 4.1) - 0.5);
          if (hz) v = 0.45 * v + 0.55 * (0.55 + 0.45 * hz.severity);
        } else if (key === "disaster_damage") {
          v = 0.5 + 0.34 * Math.cos(cx * 0.029 - cz * 0.043 + 2.0) + 0.16 * (hsh(r + 1, 9.1) - 0.5) + 0.08 * (hsh(i + 1, 3.9) - 0.5);
          if (hz) v = 0.4 * v + 0.6 * hz.severity;
        } else {
          v = 0.5 + 0.35 * Math.sin(cx * 0.034 - cz * 0.026 + 0.3) + 0.15 * (hsh(r + 1, 6.3) - 0.5) + 0.08 * (hsh(i + 1, 8.2) - 0.5);
          if (site) v = 0.4 * v + 0.6 * site.resilienceIndex;
        }
      }
      vals[i] = v;
    }
    if (explicit) {
      let mx = 0;
      for (let i = 0; i < P; i++) if (isFinite(vals[i])) mx = Math.max(mx, Math.abs(vals[i]));
      if (mx > 1.001) for (let i = 0; i < P; i++) vals[i] = vals[i] / (mx > 100 ? 100 : mx);
    } else if (P > 1) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < P; i++) { mn = Math.min(mn, vals[i]); mx = Math.max(mx, vals[i]); }
      const span = mx - mn;
      for (let i = 0; i < P; i++) vals[i] = span > 1e-6 ? (vals[i] - mn) / span : 0.5;
    }
    for (let i = 0; i < P; i++) vals[i] = clamp(isFinite(vals[i]) ? vals[i] : 0.5, 0, 1);
    return vals;
  }

  _p14Upload() {
    this._p14State();
    const gl = this.gl;
    if (!this.texP14 || !gl.isTexture(this.texP14)) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PROV_TEX_W, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.texP14 = t;
      this._p14TexDirty = true;
    }
    if (!this._p14TexDirty) return;
    const data = new Uint8Array(PROV_TEX_W * 4);
    if (this.world) {
      const P = Math.min(this.world.provinces.length, PROV_TEX_W);
      const a = this._p14OverlayValues("hazard_risk"), b2 = this._p14OverlayValues("disaster_damage"), c = this._p14OverlayValues("resilience_index");
      const b = (v) => Math.round(clamp(v, 0, 1) * 255);
      for (let i = 0; i < P; i++) { const o = i * 4; data[o] = b(a[i]); data[o + 1] = b(b2[i]); data[o + 2] = b(c[i]); data[o + 3] = 255; }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texP14);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PROV_TEX_W, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this._p14TexDirty = false;
  }

  _p14BindTerrain(pr) {
    this._p14Upload();
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE9);
    gl.bindTexture(gl.TEXTURE_2D, this.texP14);
    if (pr.u.uP14) gl.uniform1i(pr.u.uP14, 9);
    gl.activeTexture(gl.TEXTURE0);
  }

  _p14Init() {
    this._p14State();
    const gl = this.gl;
    if (this.p14Mesh && gl.isVertexArray(this.p14Mesh.vao)) return;
    this.p14Mesh = this._createInstancedMesh(meshP14Objects());
  }

  _buildCrisisP14() {
    this._p14Init();
    const inst = [];
    const counts = { hazards: 0, sites: 0, markers: 0, beacons: 0, arcs: 0 };
    const HK = { cyclone: 0, drought: 1, wildfire: 2, quake: 3, flood: 4 };
    const RK = { emergency_rescue: 0, reconstruction: 1, pact_convoy: 2 };
    const gy = (x, z) => Math.max(SEA_Y, this.heightAt(x, z)) - 0.05;
    const hazardProv = new Set(this.crisisHazards14.map((h) => h.provId));
    if (this.world) {
      for (const h of this.crisisHazards14) {
        const an = this._provAnchor(h.provId);
        if (!an) continue;
        const s = (0.95 + 0.55 * h.severity) * 1.15;
        // Versatz vom Provinzanker, damit Stadtcluster und Megaprojekte den Herd nicht verdecken
        const hang = (h.provId * 2.39996) % (Math.PI * 2) + Math.PI * 0.5;
        let hx = an.x + Math.cos(hang) * 4.6, hz = an.z + Math.sin(hang) * 4.6;
        if (this.heightAt(hx, hz) < SEA_Y + 0.02) { hx = an.x + Math.cos(hang) * 1.8; hz = an.z + Math.sin(hang) * 1.8; }
        inst.push([hx, gy(hx, hz) + 0.25, hz, (h.provId * 0.7) % 6.28, s, s, s, HK[h.kind] ?? 0, h.severity, 0, h.provId * 0.61, 0]);
        counts.hazards++;
      }
      for (const st of this.resilienceSites14) {
        const an = this._provAnchor(st.provId);
        if (!an) continue;
        const tiers = [["levee", 10], ["radar", 11], ["shelter", 12], ["reservoir", 13]].filter(([k]) => st[k] > 0);
        if (!tiers.length) continue;
        counts.sites++;
        const base = (st.provId * 2.39996) % (Math.PI * 2) + (hazardProv.has(st.provId) ? 0.0 : 0.0);
        const R = hazardProv.has(st.provId) ? 7.2 : 4.6;
        tiers.forEach(([k, code], j) => {
          const ang = base + (j - (tiers.length - 1) / 2) * 0.62 + Math.PI * 0.75;
          let x = an.x + Math.cos(ang) * R, z = an.z + Math.sin(ang) * R;
          if (this.heightAt(x, z) < SEA_Y + 0.02) { x = an.x + Math.cos(ang) * R * 0.45; z = an.z + Math.sin(ang) * R * 0.45; }
          const sc = 2.3 + 0.2 * clamp(st[k] - 1, 0, 3);
          inst.push([x, gy(x, z), z, -ang + Math.PI / 2, sc, sc, sc, code, st.resilienceIndex, st[k], st.provId * 0.43 + j, 0]);
          counts.markers++;
        });
      }
      for (const o of this.reliefOps14) {
        if (o.fromProv !== o.toProv) continue;
        const an = this._provAnchor(o.toProv);
        if (!an) continue;
        const ang = (o.toProv * 2.39996) % (Math.PI * 2) + Math.PI * 1.6;
        let x = an.x + Math.cos(ang) * 5.0, z = an.z + Math.sin(ang) * 5.0;
        if (this.heightAt(x, z) < SEA_Y + 0.02) { x = an.x; z = an.z; }
        inst.push([x, gy(x, z), z, 0, 1.9, 1.9, 1.9, 20, o.progress / 100, RK[o.kind] ?? 0, o.toProv * 0.8, 0]);
        counts.beacons++;
      }
    }
    this._uploadInstances(this.p14Mesh, new Float32Array(inst.flat()));
    this._p14Counts = counts;

    // Hilfskonvoi-Boegen
    const out = [];
    const tri = (a, b, c) => { out.push(...a, ...b, ...c); };
    if (this.world) {
      for (const o of this.reliefOps14) {
        if (o.fromProv === o.toProv) continue;
        const a = this._provAnchor(o.fromProv), b = this._provAnchor(o.toProv);
        if (!a || !b) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (!isFinite(len) || len < 1.0) continue;
        const n = Math.max(12, Math.min(96, Math.ceil(len / 1.4)));
        const nx = -dz / len, nz = dx / len;
        const ay = Math.max(SEA_Y, this.heightAt(a.x, a.z)) + 1.2, by = Math.max(SEA_Y, this.heightAt(b.x, b.z)) + 1.2;
        let maxH = Math.max(ay, by);
        for (let k = 0; k <= n; k++) { const t = k / n; maxH = Math.max(maxH, this.heightAt(a.x + dx * t, a.z + dz * t)); }
        const apex = Math.max(maxH + 6.0, (ay + by) * 0.5 + 5.0) + Math.min(22, len * 0.22);
        const cy = 2 * apex - 0.5 * (ay + by);
        const kind = RK[o.kind] ?? 0;
        const prog = o.progress / 100;
        const rows = [];
        for (let k = 0; k <= n; k++) {
          const t = k / n, u = 1 - t;
          const x = a.x + dx * t, z = a.z + dz * t;
          let y = u * u * ay + 2 * u * t * cy + t * t * by;
          y = Math.max(y, Math.max(SEA_Y, this.heightAt(x, z)) + 1.6);
          rows.push({ x, y, z, t });
        }
        const hw = 1.25;
        const H = (r, side) => [r.x + nx * hw * side, r.y, r.z + nz * hw * side, side, r.t, prog, kind];
        const V = (r, up) => [r.x, r.y + hw * up, r.z, up, r.t, prog, kind];
        for (let k = 0; k < n; k++) {
          const L0 = H(rows[k], 1), R0 = H(rows[k], -1), L1 = H(rows[k + 1], 1), R1 = H(rows[k + 1], -1);
          tri(L0, R0, L1); tri(R0, R1, L1);
          const U0 = V(rows[k], 1), D0 = V(rows[k], -1), U1 = V(rows[k + 1], 1), D1 = V(rows[k + 1], -1);
          tri(U0, D0, U1); tri(D0, D1, U1);
        }
        counts.arcs++;
      }
    }
    this._p14Counts = counts;
    const gl = this.gl;
    const verts = new Float32Array(out);
    let rb = this.p14Arcs;
    if (!rb || !gl.isVertexArray(rb.vao)) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = this._buffer(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
      gl.bindVertexArray(null);
      rb = this.p14Arcs = { vao, buf, count: 0 };
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, rb.buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    }
    rb.count = verts.length / 7;
    this._p14Built = this.world;
  }

  _drawPhase14(L) {
    this._p14State();
    const res = { draws: 0, tris: 0, inst: 0 };
    const any = this.crisisHazards14.length > 0 || this.resilienceSites14.length > 0 || this.reliefOps14.length > 0;
    if (!this.crisisVisible14 || !any || !this.world) return res;
    if (this._p14Built !== this.world) this._buildCrisisP14();
    const gl = this.gl;
    const mood = this.lightingMood;
    const m = this.p14Mesh;
    if (m && m.instances > 0) {
      const cp = this.prog.p14obj;
      gl.useProgram(cp.p);
      gl.uniformMatrix4fv(cp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform3fv(cp.u.uSunDir, L.sunDir ?? this._p13SunDir ?? [0.4, 0.8, 0.3]);
      gl.uniform3fv(cp.u.uSunColor, L.sun);
      gl.uniform3fv(cp.u.uSkyColor, L.sky);
      gl.uniform3fv(cp.u.uGroundColor, L.ground);
      gl.uniform3fv(cp.u.uFogColor, L.fog);
      gl.uniform1f(cp.u.uFogDensity, L.fogDensity);
      gl.uniform3fv(cp.u.uCamPos, this.camera.eye);
      gl.uniform1f(cp.u.uTime, this.animTime);
      gl.uniform1f(cp.u.uGlow, mood === "dusk" ? 1.0 : mood === "golden" ? 0.5 : 0.0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, m.instances);
      res.draws++; res.tris += m.triangles * m.instances; res.inst += m.instances;
      gl.disable(gl.BLEND);
    }
    const rb = this.p14Arcs;
    if (rb && rb.count > 0) {
      const sp = this.prog.p14arc;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(sp.p);
      gl.uniformMatrix4fv(sp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform1f(sp.u.uTime, this.animTime);
      gl.bindVertexArray(rb.vao);
      gl.drawArrays(gl.TRIANGLES, 0, rb.count);
      res.draws++; res.tris += rb.count / 3;
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    return res;
  }

  _disposePhase14() {
    const gl = this.gl;
    if (!this._p14Ready) return;
    if (this.p14Mesh && this.p14Mesh.vao) gl.deleteVertexArray(this.p14Mesh.vao);
    if (this.p14Arcs && this.p14Arcs.vao) gl.deleteVertexArray(this.p14Arcs.vao);
    if (this.texP14) gl.deleteTexture(this.texP14);
    this.p14Mesh = null;
    this.p14Arcs = null;
    this.texP14 = null;
  }

  // ================================================================ Phase 15 API
  _p15State() {
    if (this._p15Ready) return;
    this._p15Ready = true;
    this.infoSites15 = [];
    this.intelOps15 = [];
    this.mediaPulses15 = [];
    this.intelVisible15 = true;
    this._p15OverlayData = {};
    this.texP15 = null;
    this._p15TexDirty = true;
    this.p15Mesh = null;
    this.p15Arcs = null;
    this._p15Built = null;
    this._p15Counts = { sites: 0, spires: 0, pulses: 0, arcs: 0 };
  }

  _p15Num01(v, def) {
    if (v === undefined || v === null || v === "" || typeof v === "boolean" || !isFinite(+v)) return def;
    let x = +v;
    if (x > 1) x = x / 100;
    return clamp(x, 0, 1);
  }

  _p15Kind(k, names, aliases) {
    if (typeof k === "number" || (typeof k === "string" && /^\s*\d+\s*$/.test(k))) {
      const n = Math.round(+k);
      return names[clamp(isFinite(n) ? n : 0, 0, names.length - 1)];
    }
    const s = String(k ?? names[0]).toLowerCase().replace(/[\s\-/]+/g, "_");
    if (names.includes(s)) return s;
    if (aliases[s]) return aliases[s];
    return names[0];
  }

  _p15SiteKind(k) {
    return this._p15Kind(k, ["broadcast_tower", "fact_center", "cyber_shield", "intel_station"], { broadcast: "broadcast_tower", relay: "broadcast_tower", tower: "broadcast_tower", sendemast: "broadcast_tower", fact: "fact_center", factcheck: "fact_center", fact_check: "fact_center", media_center: "fact_center", cyber: "cyber_shield", shield: "cyber_shield", intel: "intel_station", station: "intel_station" });
  }

  _p15OpKind(k) {
    return this._p15Kind(k, ["counter_intel", "tech_espionage", "media_diplomacy", "cyber_disruption"], { counterintel: "counter_intel", counter: "counter_intel", espionage: "tech_espionage", tech: "tech_espionage", diplomacy: "media_diplomacy", media: "media_diplomacy", disruption: "cyber_disruption", cyber: "cyber_disruption", cyberattack: "cyber_disruption", cyber_attack: "cyber_disruption" });
  }

  _p15Bool(v) {
    if (typeof v === "string") return !["", "0", "false", "no", "nein"].includes(v.trim().toLowerCase());
    return !!v;
  }

  /**
   * Phase 15: Informations-Zustand.
   * infoSites: [{ provId|prov_id, kind, level, nationId|nation_id }]
   * intelOps: [{ fromProvId|from_prov_id|fromProv|from_prov, toProvId|to_prov_id|toProv|to_prov, kind, intensity, detected }]
   * mediaPulses: [{ provId|prov_id, trust, disinfo }]
   * Auch setInfoState({ infoSites, intelOps, mediaPulses }).
   * [] / null loescht den jeweiligen Teil; undefined behaelt die bisherigen Eintraege.
   */
  setInfoState(infoSites, intelOps, mediaPulses) {
    this._p15State();
    if (infoSites && !Array.isArray(infoSites) && typeof infoSites === "object") {
      const o = infoSites;
      intelOps = intelOps ?? o.intelOps ?? o.intel_ops ?? o.ops;
      mediaPulses = mediaPulses ?? o.mediaPulses ?? o.media_pulses ?? o.pulses;
      infoSites = o.infoSites ?? o.info_sites ?? o.sites ?? [];
    }
    if (infoSites === undefined) infoSites = this.infoSites15;
    if (infoSites === null) infoSites = [];
    if (intelOps === undefined) intelOps = this.intelOps15;
    if (intelOps === null) intelOps = [];
    if (mediaPulses === undefined) mediaPulses = this.mediaPulses15;
    if (mediaPulses === null) mediaPulses = [];
    const S = [];
    if (Array.isArray(infoSites)) {
      for (const s of infoSites.slice(0, 800)) {
        if (!s || typeof s !== "object") continue;
        const pid = this._p5ValidProv(s.provId ?? s.prov_id ?? s.provinceId ?? s.province_id ?? s.province ?? s.id);
        if (pid < 0) continue;
        let lv = +(s.level ?? s.tier ?? s.stufe ?? 1);
        if (!isFinite(lv)) lv = 1;
        const nid = s.nationId ?? s.nation_id ?? s.nation;
        S.push({
          provId: pid,
          kind: this._p15SiteKind(s.kind ?? s.siteKind ?? s.site_kind ?? s.type ?? s.infra),
          level: clamp(Math.round(lv), 1, 3),
          nationId: nid === undefined || nid === null ? (this.world ? this.world.provinces[pid].realm : null) : nid,
        });
      }
    }
    const O = [];
    if (Array.isArray(intelOps)) {
      for (const o of intelOps.slice(0, 800)) {
        if (!o || typeof o !== "object") continue;
        const a = this._p5ValidProv(o.fromProvId ?? o.from_prov_id ?? o.fromProv ?? o.from_prov ?? o.from ?? o.source);
        const b = this._p5ValidProv(o.toProvId ?? o.to_prov_id ?? o.toProv ?? o.to_prov ?? o.to ?? o.target);
        if (a < 0 || b < 0) continue;
        const nid = o.nationId ?? o.nation_id ?? o.nation;
        O.push({
          fromProvId: a,
          toProvId: b,
          kind: this._p15OpKind(o.kind ?? o.opKind ?? o.op_kind ?? o.type),
          intensity: this._p15Num01(o.intensity ?? o.strength ?? o.power, 0.7),
          detected: this._p15Bool(o.detected ?? o.isDetected ?? o.is_detected ?? o.discovered ?? false),
          nationId: nid ?? null,
        });
      }
    }
    const M = [];
    if (Array.isArray(mediaPulses)) {
      for (const p of mediaPulses.slice(0, 800)) {
        if (!p || typeof p !== "object") continue;
        const pid = this._p5ValidProv(p.provId ?? p.prov_id ?? p.provinceId ?? p.province_id ?? p.province ?? p.id);
        if (pid < 0) continue;
        M.push({
          provId: pid,
          trust: this._p15Num01(p.trust ?? p.publicTrust ?? p.public_trust, 0.5),
          disinfo: this._p15Num01(p.disinfo ?? p.disinformation ?? p.disinfoPressure ?? p.disinfo_pressure, 0.2),
        });
      }
    }
    this.infoSites15 = S;
    this.intelOps15 = O;
    this.mediaPulses15 = M;
    this._p15Built = null;
    this._p15TexDirty = true;
    return this;
  }

  getInfoState() {
    this._p15State();
    return {
      infoSites: this.infoSites15.map((s) => ({ ...s })),
      intelOps: this.intelOps15.map((o) => ({ ...o })),
      mediaPulses: this.mediaPulses15.map((p) => ({ ...p })),
      visible: !!this.intelVisible15,
    };
  }

  getPhase15Stats() {
    this._p15State();
    const sk = { broadcast_tower: 0, fact_center: 0, cyber_shield: 0, intel_station: 0 };
    for (const s of this.infoSites15) sk[s.kind]++;
    const ok = { counter_intel: 0, tech_espionage: 0, media_diplomacy: 0, cyber_disruption: 0 };
    for (const o of this.intelOps15) ok[o.kind]++;
    const c = this._p15Counts;
    return {
      infoSiteCount: this.infoSites15.length,
      infoSiteKinds: sk,
      intelOpCount: this.intelOps15.length,
      intelOpKinds: ok,
      detectedOpCount: this.intelOps15.filter((o) => o.detected).length,
      intelArcCount: this.intelOps15.filter((o) => o.fromProvId !== o.toProvId).length,
      intelSpireCount: this.intelOps15.filter((o) => o.fromProvId === o.toProvId).length,
      mediaPulseCount: this.mediaPulses15.length,
      objectInstances: this.p15Mesh ? this.p15Mesh.instances : 0,
      siteInstances: c.sites,
      arcVertices: this.p15Arcs ? this.p15Arcs.count : 0,
      intelVisible: !!this.intelVisible15,
      overlay: this.overlay,
    };
  }

  /** Phase 15: Overlay-Daten { publicTrust|public_trust, infoSecurity|info_security, mediaReach|media_reach }. null setzt auf den Demo-Fallback zurueck. */
  setInfoOverlayData(data) {
    this._p15State();
    if (data === null) { this._p15OverlayData = {}; this._p15TexDirty = true; return this; }
    if (!data || typeof data !== "object") return this;
    const put = (key, v) => {
      if (v === undefined) return;
      if (v === null) delete this._p15OverlayData[key];
      else if (typeof v.length === "number") this._p15OverlayData[key] = Array.from(v, (x) => +x);
    };
    put("public_trust", data.publicTrust ?? data.public_trust ?? data.trust);
    put("info_security", data.infoSecurity ?? data.info_security ?? data.cybersecurity ?? data.cyber_security);
    put("media_reach", data.mediaReach ?? data.media_reach ?? data.reach);
    this._p15TexDirty = true;
    return this;
  }

  getInfoOverlayData() {
    this._p15State();
    if (!this.world) return null;
    return { publicTrust: Array.from(this._p15OverlayValues("public_trust")), infoSecurity: Array.from(this._p15OverlayValues("info_security")), mediaReach: Array.from(this._p15OverlayValues("media_reach")) };
  }

  _p15OverlayValues(key) {
    this._p15State();
    const w = this.world;
    const P = Math.min(w.provinces.length, PROV_TEX_W);
    const props = {
      public_trust: ["public_trust", "publicTrust", "trust"],
      info_security: ["info_security", "infoSecurity", "cybersecurity", "cyber_security"],
      media_reach: ["media_reach", "mediaReach", "reach"],
    }[key];
    const ov = this._p15OverlayData[key];
    const vals = new Float32Array(P);
    const hsh = (i, s) => ((Math.sin(i * 12.9898 + s * 78.233) * 43758.5453) % 1 + 1) % 1;
    let explicit = false;
    for (let i = 0; i < P; i++) {
      const pr = w.provinces[i];
      let v;
      if (ov && ov[i] !== undefined && isFinite(ov[i])) { v = ov[i]; explicit = true; }
      else {
        for (const k of props) if (pr[k] !== undefined && isFinite(+pr[k])) { v = +pr[k]; explicit = true; break; }
      }
      if (v === undefined) {
        const cx = pr.centroid ? pr.centroid[0] : 0, cz = pr.centroid ? pr.centroid[1] : 0;
        const r = pr.realm ?? 0;
        const site = this.infoSites15.find((s) => s.provId === i);
        const pulse = this.mediaPulses15.find((p) => p.provId === i);
        if (key === "public_trust") {
          v = 0.5 + 0.36 * Math.sin(cx * 0.033 + 0.7) * Math.cos(cz * 0.028 + 1.3) + 0.15 * (hsh(r + 1, 5.1) - 0.5) + 0.08 * (hsh(i + 1, 2.3) - 0.5);
          if (pulse) v = 0.35 * v + 0.65 * pulse.trust;
          if (site && site.kind === "fact_center") v = Math.max(v, 0.55 + 0.12 * site.level);
        } else if (key === "info_security") {
          v = 0.5 + 0.35 * Math.cos(cx * 0.026 - cz * 0.039 + 0.9) + 0.16 * (hsh(r + 1, 7.7) - 0.5) + 0.08 * (hsh(i + 1, 6.1) - 0.5);
          if (site && site.kind === "cyber_shield") v = 0.35 * v + 0.65 * (0.55 + 0.15 * site.level);
        } else {
          v = 0.5 + 0.36 * Math.sin(cx * 0.041 + cz * 0.022 - 0.6) + 0.15 * (hsh(r + 1, 3.3) - 0.5) + 0.08 * (hsh(i + 1, 9.4) - 0.5);
          if (site && site.kind === "broadcast_tower") v = 0.35 * v + 0.65 * (0.55 + 0.15 * site.level);
        }
      }
      vals[i] = v;
    }
    if (explicit) {
      let mx = 0;
      for (let i = 0; i < P; i++) if (isFinite(vals[i])) mx = Math.max(mx, Math.abs(vals[i]));
      if (mx > 1.001) for (let i = 0; i < P; i++) vals[i] = vals[i] / (mx > 100 ? 100 : mx);
    } else if (P > 1) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < P; i++) { mn = Math.min(mn, vals[i]); mx = Math.max(mx, vals[i]); }
      const span = mx - mn;
      for (let i = 0; i < P; i++) vals[i] = span > 1e-6 ? (vals[i] - mn) / span : 0.5;
    }
    for (let i = 0; i < P; i++) vals[i] = clamp(isFinite(vals[i]) ? vals[i] : 0.5, 0, 1);
    return vals;
  }

  _p15Upload() {
    this._p15State();
    const gl = this.gl;
    if (!this.texP15 || !gl.isTexture(this.texP15)) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PROV_TEX_W, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.texP15 = t;
      this._p15TexDirty = true;
    }
    if (!this._p15TexDirty) return;
    const data = new Uint8Array(PROV_TEX_W * 4);
    if (this.world) {
      const P = Math.min(this.world.provinces.length, PROV_TEX_W);
      const a = this._p15OverlayValues("public_trust"), b2 = this._p15OverlayValues("info_security"), c = this._p15OverlayValues("media_reach");
      const b = (v) => Math.round(clamp(v, 0, 1) * 255);
      for (let i = 0; i < P; i++) { const o = i * 4; data[o] = b(a[i]); data[o + 1] = b(b2[i]); data[o + 2] = b(c[i]); data[o + 3] = 255; }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texP15);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PROV_TEX_W, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this._p15TexDirty = false;
  }

  _p15BindTerrain(pr) {
    this._p15Upload();
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE10);
    gl.bindTexture(gl.TEXTURE_2D, this.texP15);
    if (pr.u.uP15) gl.uniform1i(pr.u.uP15, 10);
    gl.activeTexture(gl.TEXTURE0);
  }

  _p15Init() {
    this._p15State();
    const gl = this.gl;
    if (this.p15Mesh && gl.isVertexArray(this.p15Mesh.vao)) return;
    this.p15Mesh = this._createInstancedMesh(meshP15Objects());
  }

  _buildInfoP15() {
    this._p15Init();
    const inst = [];
    const counts = { sites: 0, spires: 0, pulses: 0, arcs: 0 };
    const SK = { broadcast_tower: 0, fact_center: 1, cyber_shield: 2, intel_station: 3 };
    const OK = { counter_intel: 0, tech_espionage: 1, media_diplomacy: 2, cyber_disruption: 3 };
    const gy = (x, z) => Math.max(SEA_Y, this.heightAt(x, z)) - 0.05;
    // Ankerversatz: eigene Richtung (gegenueber Phase-13/14-Markern), damit bestehende Marker nicht ueberdeckt werden
    const place = (pid, radius, angOff) => {
      const an = this._provAnchor(pid);
      if (!an) return null;
      const ang = (pid * 2.39996) % (Math.PI * 2) + angOff;
      let x = an.x + Math.cos(ang) * radius, z = an.z + Math.sin(ang) * radius;
      if (this.heightAt(x, z) < SEA_Y + 0.02) { x = an.x + Math.cos(ang) * radius * 0.4; z = an.z + Math.sin(ang) * radius * 0.4; }
      if (this.heightAt(x, z) < SEA_Y + 0.02) { x = an.x; z = an.z; }
      return { x, z, ang };
    };
    if (this.world) {
      const perProv = new Map();
      for (const s of this.infoSites15) {
        const j = perProv.get(s.provId) ?? 0;
        perProv.set(s.provId, j + 1);
        const p = place(s.provId, 6.4 + j * 3.2, -Math.PI * 0.15 + j * 0.9);
        if (!p) continue;
        const sc = (1.55 + 0.38 * (s.level - 1)) * (s.kind === "intel_station" ? 1.5 : 1.0);
        inst.push([p.x, gy(p.x, p.z), p.z, -p.ang, sc, sc, sc, SK[s.kind] ?? 0, s.level / 3, 0, s.provId * 0.53 + j, 0]);
        counts.sites++;
      }
      for (const o of this.intelOps15) {
        if (o.fromProvId !== o.toProvId) continue;
        const p = place(o.toProvId, 5.6, Math.PI * 1.05);
        if (!p) continue;
        const sc = 1.7 + 0.6 * o.intensity;
        const warn = o.detected || o.kind === "cyber_disruption" ? 1 : 0;
        inst.push([p.x, gy(p.x, p.z), p.z, 0, sc, sc, sc, 10, o.intensity, OK[o.kind] ?? 0, o.toProvId * 0.8, warn]);
        counts.spires++;
      }
      for (const mp of this.mediaPulses15) {
        const an = this._provAnchor(mp.provId);
        if (!an) continue;
        const sc = 1.5 + 0.5 * Math.max(mp.trust, mp.disinfo);
        inst.push([an.x, gy(an.x, an.z) + 0.12, an.z, 0, sc, sc, sc, 11, mp.trust, mp.disinfo, mp.provId * 0.37, 0]);
        counts.pulses++;
      }
    }
    this._uploadInstances(this.p15Mesh, new Float32Array(inst.flat()));

    // Signalboegen
    const out = [];
    const tri = (a, b, c) => { out.push(...a, ...b, ...c); };
    if (this.world) {
      for (const o of this.intelOps15) {
        if (o.fromProvId === o.toProvId) continue;
        const a = this._provAnchor(o.fromProvId), b = this._provAnchor(o.toProvId);
        if (!a || !b) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (!isFinite(len) || len < 1.0) continue;
        const n = Math.max(12, Math.min(96, Math.ceil(len / 1.4)));
        const nx = -dz / len, nz = dx / len;
        const ay = Math.max(SEA_Y, this.heightAt(a.x, a.z)) + 2.0, by = Math.max(SEA_Y, this.heightAt(b.x, b.z)) + 2.0;
        let maxH = Math.max(ay, by);
        for (let k = 0; k <= n; k++) { const t = k / n; maxH = Math.max(maxH, this.heightAt(a.x + dx * t, a.z + dz * t)); }
        const apex = Math.max(maxH + 8.0, (ay + by) * 0.5 + 7.0) + Math.min(26, len * 0.26);
        const cy = 2 * apex - 0.5 * (ay + by);
        const kind = OK[o.kind] ?? 0;
        const warn = o.detected || o.kind === "cyber_disruption" ? 4 : 0;
        const rows = [];
        for (let k = 0; k <= n; k++) {
          const t = k / n, u = 1 - t;
          const x = a.x + dx * t, z = a.z + dz * t;
          let y = u * u * ay + 2 * u * t * cy + t * t * by;
          y = Math.max(y, Math.max(SEA_Y, this.heightAt(x, z)) + 2.2);
          rows.push({ x, y, z, t });
        }
        const hw = 1.15 + 0.7 * o.intensity;
        const H = (r, side) => [r.x + nx * hw * side, r.y, r.z + nz * hw * side, side, r.t, o.intensity, kind + warn];
        const V = (r, up) => [r.x, r.y + hw * up, r.z, up, r.t, o.intensity, kind + warn];
        for (let k = 0; k < n; k++) {
          const L0 = H(rows[k], 1), R0 = H(rows[k], -1), L1 = H(rows[k + 1], 1), R1 = H(rows[k + 1], -1);
          tri(L0, R0, L1); tri(R0, R1, L1);
          const U0 = V(rows[k], 1), D0 = V(rows[k], -1), U1 = V(rows[k + 1], 1), D1 = V(rows[k + 1], -1);
          tri(U0, D0, U1); tri(D0, D1, U1);
        }
        counts.arcs++;
      }
    }
    this._p15Counts = counts;
    const gl = this.gl;
    const verts = new Float32Array(out);
    let rb = this.p15Arcs;
    if (!rb || !gl.isVertexArray(rb.vao)) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = this._buffer(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
      gl.bindVertexArray(null);
      rb = this.p15Arcs = { vao, buf, count: 0 };
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, rb.buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    }
    rb.count = verts.length / 7;
    this._p15Built = this.world;
  }

  _drawPhase15(L) {
    this._p15State();
    const res = { draws: 0, tris: 0, inst: 0 };
    const any = this.infoSites15.length > 0 || this.intelOps15.length > 0 || this.mediaPulses15.length > 0;
    if (!this.intelVisible15 || !any || !this.world) return res;
    if (this._p15Built !== this.world) this._buildInfoP15();
    const gl = this.gl;
    const mood = this.lightingMood;
    const m = this.p15Mesh;
    if (m && m.instances > 0) {
      const cp = this.prog.p15obj;
      gl.useProgram(cp.p);
      gl.uniformMatrix4fv(cp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform3fv(cp.u.uSunDir, L.sunDir ?? this._p13SunDir ?? [0.4, 0.8, 0.3]);
      gl.uniform3fv(cp.u.uSunColor, L.sun);
      gl.uniform3fv(cp.u.uSkyColor, L.sky);
      gl.uniform3fv(cp.u.uGroundColor, L.ground);
      gl.uniform3fv(cp.u.uFogColor, L.fog);
      gl.uniform1f(cp.u.uFogDensity, L.fogDensity);
      gl.uniform3fv(cp.u.uCamPos, this.camera.eye);
      gl.uniform1f(cp.u.uTime, this.animTime);
      gl.uniform1f(cp.u.uGlow, mood === "dusk" ? 1.0 : mood === "golden" ? 0.5 : 0.0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, m.instances);
      res.draws++; res.tris += m.triangles * m.instances; res.inst += m.instances;
      gl.disable(gl.BLEND);
    }
    const rb = this.p15Arcs;
    if (rb && rb.count > 0) {
      const sp = this.prog.p15arc;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(sp.p);
      gl.uniformMatrix4fv(sp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform1f(sp.u.uTime, this.animTime);
      gl.bindVertexArray(rb.vao);
      gl.drawArrays(gl.TRIANGLES, 0, rb.count);
      res.draws++; res.tris += rb.count / 3;
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    return res;
  }

  _disposePhase15() {
    const gl = this.gl;
    if (!this._p15Ready) return;
    if (this.p15Mesh && this.p15Mesh.vao) gl.deleteVertexArray(this.p15Mesh.vao);
    if (this.p15Arcs && this.p15Arcs.vao) gl.deleteVertexArray(this.p15Arcs.vao);
    if (this.texP15) gl.deleteTexture(this.texP15);
    this.p15Mesh = null;
    this.p15Arcs = null;
    this.texP15 = null;
  }


  // ================================================================ Phase 16 API
  _p16State() {
    if (this._p16Ready) return;
    this._p16Ready = true;
    this.healthSites16 = [];
    this.outbreaks16 = [];
    this.campaigns16 = [];
    this.healthVisible16 = true;
    this._p16OverlayData = {};
    this.texP16 = null;
    this._p16TexDirty = true;
    this.p16Mesh = null;
    this.p16Arcs = null;
    this._p16Built = null;
    this._p16Counts = { sites: 0, outbreaks: 0, spires: 0, arcs: 0 };
  }

  _p16SiteKind(k) {
    return this._p15Kind(k, ["clinic", "research_hospital", "water_sanitation", "biotech_lab"], { regionalklinik: "clinic", klinik: "clinic", hospital: "research_hospital", university_hospital: "research_hospital", universitaetsspital: "research_hospital", spital: "research_hospital", water: "water_sanitation", sanitation: "water_sanitation", hygiene: "water_sanitation", biotech: "biotech_lab", lab: "biotech_lab", biotech_dome: "biotech_lab" });
  }

  _p16CampaignKind(k) {
    return this._p15Kind(k, ["vaccination_drive", "quarantine_protocol", "medical_aid", "biotech_grant"], { vaccination: "vaccination_drive", vaccine: "vaccination_drive", impfung: "vaccination_drive", quarantine: "quarantine_protocol", quarantaene: "quarantine_protocol", aid: "medical_aid", relief: "medical_aid", grant: "biotech_grant", biotech: "biotech_grant" });
  }

  /**
   * Phase 16: Gesundheits-Zustand.
   * healthSites: [{ provId|prov_id, kind, nationId|nation_id, level }]
   * outbreaks: [{ provId|prov_id, severity, kind }]
   * campaigns: [{ nationId|nation_id, targetProvId|target_prov_id, kind, progress }]
   * Auch setHealthState({ healthSites, outbreaks, campaigns }).
   * [] / null loescht den jeweiligen Teil; undefined behaelt die bisherigen Eintraege.
   */
  setHealthState(healthSites, outbreaks, campaigns) {
    this._p15State();
    this._p16State();
    if (healthSites && !Array.isArray(healthSites) && typeof healthSites === "object") {
      const o = healthSites;
      outbreaks = outbreaks ?? o.outbreaks ?? o.epidemics;
      campaigns = campaigns ?? o.campaigns ?? o.healthCampaigns ?? o.health_campaigns;
      healthSites = o.healthSites ?? o.health_sites ?? o.sites ?? [];
    }
    if (healthSites === undefined) healthSites = this.healthSites16;
    if (healthSites === null) healthSites = [];
    if (outbreaks === undefined) outbreaks = this.outbreaks16;
    if (outbreaks === null) outbreaks = [];
    if (campaigns === undefined) campaigns = this.campaigns16;
    if (campaigns === null) campaigns = [];
    const S = [];
    if (Array.isArray(healthSites)) {
      for (const s of healthSites.slice(0, 800)) {
        if (!s || typeof s !== "object") continue;
        const pid = this._p5ValidProv(s.provId ?? s.prov_id ?? s.provinceId ?? s.province_id ?? s.province ?? s.id);
        if (pid < 0) continue;
        let lv = +(s.level ?? s.tier ?? s.stufe ?? 1);
        if (!isFinite(lv)) lv = 1;
        const nid = s.nationId ?? s.nation_id ?? s.nation;
        S.push({
          provId: pid,
          kind: this._p16SiteKind(s.kind ?? s.siteKind ?? s.site_kind ?? s.infraKind ?? s.infra_kind ?? s.type ?? s.infra),
          level: clamp(Math.round(lv), 1, 3),
          nationId: nid === undefined || nid === null ? (this.world ? this.world.provinces[pid].realm : null) : nid,
        });
      }
    }
    const O = [];
    if (Array.isArray(outbreaks)) {
      for (const o of outbreaks.slice(0, 800)) {
        if (!o || typeof o !== "object") continue;
        const pid = this._p5ValidProv(o.provId ?? o.prov_id ?? o.provinceId ?? o.province_id ?? o.province ?? o.id);
        if (pid < 0) continue;
        const kd = o.kind ?? o.outbreakKind ?? o.outbreak_kind ?? o.type;
        O.push({
          provId: pid,
          severity: this._p15Num01(o.severity ?? o.outbreakSeverity ?? o.outbreak_severity ?? o.intensity, 0.5),
          kind: kd === undefined || kd === null ? "epidemic" : (typeof kd === "number" ? kd : String(kd)),
        });
      }
    }
    const C = [];
    if (Array.isArray(campaigns)) {
      for (const c of campaigns.slice(0, 800)) {
        if (!c || typeof c !== "object") continue;
        const t = this._p5ValidProv(c.targetProvId ?? c.target_prov_id ?? c.targetProv ?? c.target_prov ?? c.provId ?? c.prov_id ?? c.target);
        if (t < 0) continue;
        let nid = c.nationId ?? c.nation_id ?? c.nation;
        if (nid === undefined || nid === null) nid = this.world ? this.world.provinces[t].realm : null;
        C.push({
          nationId: nid,
          targetProvId: t,
          kind: this._p16CampaignKind(c.kind ?? c.campaignKind ?? c.campaign_kind ?? c.type),
          progress: this._p15Num01(c.progress ?? c.completion ?? c.fortschritt, 0.5),
        });
      }
    }
    this.healthSites16 = S;
    this.outbreaks16 = O;
    this.campaigns16 = C;
    this._p16Built = null;
    this._p16TexDirty = true;
    return this;
  }

  getHealthState() {
    this._p16State();
    return {
      healthSites: this.healthSites16.map((s) => ({ ...s })),
      outbreaks: this.outbreaks16.map((o) => ({ ...o })),
      campaigns: this.campaigns16.map((c) => ({ ...c, originProvId: this._p16Origin(c) })),
      visible: !!this.healthVisible16,
    };
  }

  /** Phase 16: Ursprungsprovinz einer Kampagne (Hauptstadt, sonst groesste, sonst erste Provinz der Nation != Ziel), sonst -1. */
  _p16Origin(c) {
    const w = this.world;
    if (!w) return -1;
    const t = c.targetProvId;
    const nid = c.nationId;
    const same = (r) => nid !== null && nid !== undefined && (r === nid || String(r) === String(nid));
    const own = [];
    for (let i = 0; i < w.provinces.length; i++) if (same(w.provinces[i].realm) && i !== t) own.push(i);
    if (!own.length) return -1;
    for (const city of w.cities || []) if (city.capital && own.includes(city.province)) return city.province;
    let best = own[0], bestA = -1;
    for (const i of own) { const a = +(w.provinces[i].area ?? 0); if (isFinite(a) && a > bestA) { bestA = a; best = i; } }
    return best;
  }

  getPhase16Stats() {
    this._p16State();
    const sk = { clinic: 0, research_hospital: 0, water_sanitation: 0, biotech_lab: 0 };
    for (const s of this.healthSites16) sk[s.kind]++;
    const ck = { vaccination_drive: 0, quarantine_protocol: 0, medical_aid: 0, biotech_grant: 0 };
    for (const c of this.campaigns16) ck[c.kind]++;
    let arcs = 0, spires = 0;
    for (const c of this.campaigns16) { if (this._p16Origin(c) >= 0) arcs++; else spires++; }
    const cn = this._p16Counts;
    return {
      healthSiteCount: this.healthSites16.length,
      healthSiteKinds: sk,
      outbreakCount: this.outbreaks16.length,
      maxOutbreakSeverity: this.outbreaks16.reduce((m, o) => Math.max(m, o.severity), 0),
      campaignCount: this.campaigns16.length,
      campaignKinds: ck,
      campaignArcCount: arcs,
      campaignSpireCount: spires,
      objectInstances: this.p16Mesh ? this.p16Mesh.instances : 0,
      siteInstances: cn.sites,
      arcVertices: this.p16Arcs ? this.p16Arcs.count : 0,
      healthVisible: !!this.healthVisible16,
      overlay: this.overlay,
    };
  }

  /** Phase 16: Overlay-Daten { healthIndex|health_index, epidemicRisk|epidemic_risk, careCapacity|care_capacity }. null setzt auf den Demo-Fallback zurueck. */
  setHealthOverlayData(data) {
    this._p16State();
    if (data === null) { this._p16OverlayData = {}; this._p16TexDirty = true; return this; }
    if (!data || typeof data !== "object") return this;
    const put = (key, v) => {
      if (v === undefined) return;
      if (v === null) delete this._p16OverlayData[key];
      else if (typeof v.length === "number") this._p16OverlayData[key] = Array.from(v, (x) => +x);
    };
    put("health_index", data.healthIndex ?? data.health_index);
    put("epidemic_risk", data.epidemicRisk ?? data.epidemic_risk ?? data.outbreakRisk ?? data.outbreak_risk);
    put("care_capacity", data.careCapacity ?? data.care_capacity ?? data.sanitation);
    this._p16TexDirty = true;
    return this;
  }

  getHealthOverlayData() {
    this._p16State();
    if (!this.world) return null;
    return { healthIndex: Array.from(this._p16OverlayValues("health_index")), epidemicRisk: Array.from(this._p16OverlayValues("epidemic_risk")), careCapacity: Array.from(this._p16OverlayValues("care_capacity")) };
  }

  _p16OverlayValues(key) {
    this._p16State();
    const w = this.world;
    const P = Math.min(w.provinces.length, PROV_TEX_W);
    const props = {
      health_index: ["health_index", "healthIndex"],
      epidemic_risk: ["epidemic_risk", "epidemicRisk", "outbreak_risk"],
      care_capacity: ["care_capacity", "careCapacity", "sanitation"],
    }[key];
    const ov = this._p16OverlayData[key];
    const vals = new Float32Array(P);
    const hsh = (i, s) => ((Math.sin(i * 12.9898 + s * 78.233) * 43758.5453) % 1 + 1) % 1;
    let explicit = false;
    for (let i = 0; i < P; i++) {
      const pr = w.provinces[i];
      let v;
      if (ov && ov[i] !== undefined && isFinite(ov[i])) { v = ov[i]; explicit = true; }
      else {
        for (const k of props) if (pr[k] !== undefined && isFinite(+pr[k])) { v = +pr[k]; explicit = true; break; }
      }
      if (v === undefined) {
        const cx = pr.centroid ? pr.centroid[0] : 0, cz = pr.centroid ? pr.centroid[1] : 0;
        const r = pr.realm ?? 0;
        const site = this.healthSites16.find((s) => s.provId === i);
        const ob = this.outbreaks16.find((o) => o.provId === i);
        if (key === "health_index") {
          v = 0.5 + 0.36 * Math.sin(cx * 0.029 + 1.1) * Math.cos(cz * 0.035 - 0.4) + 0.15 * (hsh(r + 1, 4.2) - 0.5) + 0.08 * (hsh(i + 1, 8.8) - 0.5);
          if (site && (site.kind === "clinic" || site.kind === "research_hospital")) v = Math.max(v, 0.55 + 0.12 * site.level);
          if (ob) v -= 0.35 * ob.severity;
        } else if (key === "epidemic_risk") {
          v = 0.5 + 0.35 * Math.cos(cx * 0.037 + cz * 0.024 + 2.1) + 0.16 * (hsh(r + 1, 1.9) - 0.5) + 0.08 * (hsh(i + 1, 5.5) - 0.5);
          if (ob) v = 0.3 * v + 0.7 * (0.45 + 0.55 * ob.severity);
          if (site && site.kind === "water_sanitation") v -= 0.2;
        } else {
          v = 0.5 + 0.36 * Math.sin(cx * 0.023 - cz * 0.031 + 0.3) + 0.15 * (hsh(r + 1, 6.6) - 0.5) + 0.08 * (hsh(i + 1, 3.7) - 0.5);
          if (site) v = 0.35 * v + 0.65 * (0.5 + 0.15 * site.level);
        }
      }
      vals[i] = v;
    }
    if (explicit) {
      let mx = 0;
      for (let i = 0; i < P; i++) if (isFinite(vals[i])) mx = Math.max(mx, Math.abs(vals[i]));
      if (mx > 1.001) for (let i = 0; i < P; i++) vals[i] = vals[i] / (mx > 100 ? 100 : mx);
    } else if (P > 1) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < P; i++) { mn = Math.min(mn, vals[i]); mx = Math.max(mx, vals[i]); }
      const span = mx - mn;
      for (let i = 0; i < P; i++) vals[i] = span > 1e-6 ? (vals[i] - mn) / span : 0.5;
    }
    for (let i = 0; i < P; i++) vals[i] = clamp(isFinite(vals[i]) ? vals[i] : 0.5, 0, 1);
    return vals;
  }

  _p16Upload() {
    this._p16State();
    const gl = this.gl;
    if (!this.texP16 || !gl.isTexture(this.texP16)) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PROV_TEX_W, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.texP16 = t;
      this._p16TexDirty = true;
    }
    if (!this._p16TexDirty) return;
    const data = new Uint8Array(PROV_TEX_W * 4);
    if (this.world) {
      const P = Math.min(this.world.provinces.length, PROV_TEX_W);
      const a = this._p16OverlayValues("health_index"), b2 = this._p16OverlayValues("epidemic_risk"), c = this._p16OverlayValues("care_capacity");
      const b = (v) => Math.round(clamp(v, 0, 1) * 255);
      for (let i = 0; i < P; i++) { const o = i * 4; data[o] = b(a[i]); data[o + 1] = b(b2[i]); data[o + 2] = b(c[i]); data[o + 3] = 255; }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texP16);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PROV_TEX_W, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this._p16TexDirty = false;
  }

  _p16BindTerrain(pr) {
    this._p16Upload();
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE11);
    gl.bindTexture(gl.TEXTURE_2D, this.texP16);
    if (pr.u.uP16) gl.uniform1i(pr.u.uP16, 11);
    gl.activeTexture(gl.TEXTURE0);
  }

  _p16Init() {
    this._p16State();
    const gl = this.gl;
    if (this.p16Mesh && gl.isVertexArray(this.p16Mesh.vao)) return;
    this.p16Mesh = this._createInstancedMesh(meshP16Objects());
  }

  _buildHealthP16() {
    this._p16Init();
    const inst = [];
    const counts = { sites: 0, outbreaks: 0, spires: 0, arcs: 0 };
    const SK = { clinic: 0, research_hospital: 1, water_sanitation: 2, biotech_lab: 3 };
    const CK = { vaccination_drive: 0, quarantine_protocol: 1, medical_aid: 2, biotech_grant: 3 };
    const gy = (x, z) => Math.max(SEA_Y, this.heightAt(x, z)) - 0.05;
    // Ankerversatz: eigene Richtung (zwischen Phase-13/14/15-Richtungen versetzt), damit bestehende Marker nicht ueberdeckt werden
    const place = (pid, radius, angOff) => {
      const an = this._provAnchor(pid);
      if (!an) return null;
      const ang = (pid * 2.39996) % (Math.PI * 2) + angOff;
      let x = an.x + Math.cos(ang) * radius, z = an.z + Math.sin(ang) * radius;
      if (this.heightAt(x, z) < SEA_Y + 0.02) { x = an.x + Math.cos(ang) * radius * 0.4; z = an.z + Math.sin(ang) * radius * 0.4; }
      if (this.heightAt(x, z) < SEA_Y + 0.02) { x = an.x; z = an.z; }
      return { x, z, ang };
    };
    if (this.world) {
      const perProv = new Map();
      for (const s of this.healthSites16) {
        const j = perProv.get(s.provId) ?? 0;
        perProv.set(s.provId, j + 1);
        const p = place(s.provId, 7.4 + j * 3.4, Math.PI * 0.72 + j * 0.8);
        if (!p) continue;
        const sc = (1.5 + 0.36 * (s.level - 1)) * (s.kind === "research_hospital" ? 1.15 : 1.0);
        inst.push([p.x, gy(p.x, p.z), p.z, -p.ang, sc, sc, sc, SK[s.kind] ?? 0, s.level / 3, 0, s.provId * 0.53 + j, 0]);
        counts.sites++;
      }
      for (const o of this.outbreaks16) {
        const an = this._provAnchor(o.provId);
        if (!an) continue;
        const sc = 1.15 + 1.25 * o.severity;
        inst.push([an.x, gy(an.x, an.z) + 0.75, an.z, 0, sc, 1, sc, 10, o.severity, 0, o.provId * 0.41, 0]);
        counts.outbreaks++;
      }
      for (const c of this.campaigns16) {
        if (this._p16Origin(c) >= 0) continue;
        const p = place(c.targetProvId, 5.2, Math.PI * 1.32);
        if (!p) continue;
        const sc = 1.6 + 0.6 * c.progress;
        inst.push([p.x, gy(p.x, p.z), p.z, 0, sc, sc, sc, 11, c.progress, CK[c.kind] ?? 0, c.targetProvId * 0.8, c.progress]);
        counts.spires++;
      }
    }
    this._uploadInstances(this.p16Mesh, new Float32Array(inst.flat()));

    // Versorgungs-/Impf-Boegen
    const out = [];
    const tri = (a, b, c) => { out.push(...a, ...b, ...c); };
    if (this.world) {
      for (const c of this.campaigns16) {
        const from = this._p16Origin(c);
        if (from < 0) continue;
        const a = this._provAnchor(from), b = this._provAnchor(c.targetProvId);
        if (!a || !b) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (!isFinite(len) || len < 1.0) continue;
        const n = Math.max(12, Math.min(96, Math.ceil(len / 1.4)));
        const nx = -dz / len, nz = dx / len;
        const ay = Math.max(SEA_Y, this.heightAt(a.x, a.z)) + 2.4, by = Math.max(SEA_Y, this.heightAt(b.x, b.z)) + 2.4;
        let maxH = Math.max(ay, by);
        for (let k = 0; k <= n; k++) { const t = k / n; maxH = Math.max(maxH, this.heightAt(a.x + dx * t, a.z + dz * t)); }
        const apex = Math.max(maxH + 7.0, (ay + by) * 0.5 + 6.0) + Math.min(22, len * 0.22);
        const cy = 2 * apex - 0.5 * (ay + by);
        const kind = CK[c.kind] ?? 0;
        const rows = [];
        for (let k = 0; k <= n; k++) {
          const t = k / n, u = 1 - t;
          const x = a.x + dx * t, z = a.z + dz * t;
          let y = u * u * ay + 2 * u * t * cy + t * t * by;
          y = Math.max(y, Math.max(SEA_Y, this.heightAt(x, z)) + 2.4);
          rows.push({ x, y, z, t });
        }
        const hw = 0.85 + 0.55 * c.progress;
        const H = (r, side) => [r.x + nx * hw * side, r.y, r.z + nz * hw * side, side, r.t, c.progress, kind];
        const V = (r, up) => [r.x, r.y + hw * up, r.z, up, r.t, c.progress, kind];
        for (let k = 0; k < n; k++) {
          const L0 = H(rows[k], 1), R0 = H(rows[k], -1), L1 = H(rows[k + 1], 1), R1 = H(rows[k + 1], -1);
          tri(L0, R0, L1); tri(R0, R1, L1);
          const U0 = V(rows[k], 1), D0 = V(rows[k], -1), U1 = V(rows[k + 1], 1), D1 = V(rows[k + 1], -1);
          tri(U0, D0, U1); tri(D0, D1, U1);
        }
        counts.arcs++;
      }
    }
    this._p16Counts = counts;
    const gl = this.gl;
    const verts = new Float32Array(out);
    let rb = this.p16Arcs;
    if (!rb || !gl.isVertexArray(rb.vao)) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = this._buffer(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
      gl.bindVertexArray(null);
      rb = this.p16Arcs = { vao, buf, count: 0 };
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, rb.buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    }
    rb.count = verts.length / 7;
    this._p16Built = this.world;
  }

  _drawPhase16(L) {
    this._p16State();
    const res = { draws: 0, tris: 0, inst: 0 };
    const any = this.healthSites16.length > 0 || this.outbreaks16.length > 0 || this.campaigns16.length > 0;
    if (!this.healthVisible16 || !any || !this.world) return res;
    if (this._p16Built !== this.world) this._buildHealthP16();
    const gl = this.gl;
    const mood = this.lightingMood;
    const m = this.p16Mesh;
    if (m && m.instances > 0) {
      const cp = this.prog.p16obj;
      gl.useProgram(cp.p);
      gl.uniformMatrix4fv(cp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform3fv(cp.u.uSunDir, L.sunDir ?? this._p13SunDir ?? [0.4, 0.8, 0.3]);
      gl.uniform3fv(cp.u.uSunColor, L.sun);
      gl.uniform3fv(cp.u.uSkyColor, L.sky);
      gl.uniform3fv(cp.u.uGroundColor, L.ground);
      gl.uniform3fv(cp.u.uFogColor, L.fog);
      gl.uniform1f(cp.u.uFogDensity, L.fogDensity);
      gl.uniform3fv(cp.u.uCamPos, this.camera.eye);
      gl.uniform1f(cp.u.uTime, this.animTime);
      gl.uniform1f(cp.u.uGlow, mood === "dusk" ? 1.0 : mood === "golden" ? 0.5 : 0.0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, m.instances);
      res.draws++; res.tris += m.triangles * m.instances; res.inst += m.instances;
      gl.disable(gl.BLEND);
    }
    const rb = this.p16Arcs;
    if (rb && rb.count > 0) {
      const sp = this.prog.p16arc;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(sp.p);
      gl.uniformMatrix4fv(sp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform1f(sp.u.uTime, this.animTime);
      gl.bindVertexArray(rb.vao);
      gl.drawArrays(gl.TRIANGLES, 0, rb.count);
      res.draws++; res.tris += rb.count / 3;
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    return res;
  }

  _disposePhase16() {
    const gl = this.gl;
    if (!this._p16Ready) return;
    if (this.p16Mesh && this.p16Mesh.vao) gl.deleteVertexArray(this.p16Mesh.vao);
    if (this.p16Arcs && this.p16Arcs.vao) gl.deleteVertexArray(this.p16Arcs.vao);
    if (this.texP16) gl.deleteTexture(this.texP16);
    this.p16Mesh = null;
    this.p16Arcs = null;
    this.texP16 = null;
  }

  // ================================================================ Phase 17 API
  _p17State() {
    if (this._p17Ready) return;
    this._p17Ready = true;
    this.justiceSites17 = [];
    this.justiceHotspots17 = [];
    this.justiceOps17 = [];
    this.justiceVisible17 = true;
    this._p17OverlayData = {};
    this.texP17 = null;
    this._p17TexDirty = true;
    this.p17Mesh = null;
    this.p17Arcs = null;
    this._p17Built = null;
    this._p17Counts = { sites: 0, hotspots: 0, operations: 0, arcs: 0, auditBeams: 0 };
    this._p17Placements = [];
  }

  _p17Prov(id) {
    if (typeof id === "number") return this._p5ValidProv(id);
    if (typeof id === "string" && /^\s*\d+\s*$/.test(id)) return this._p5ValidProv(+id);
    return -1;
  }

  _p17Nation(n, pid) {
    if ((typeof n === "number" && isFinite(n)) || (typeof n === "string" && n !== "")) return n;
    return this.world && this.world.provinces[pid] ? (this.world.provinces[pid].realm ?? null) : null;
  }

  _p17AuditActive(s) {
    if (s.auditActive) return true;
    for (const o of this.justiceOps17) {
      if (o.kind !== "anticorruption_audit") continue;
      if (o.targetProvId === s.provId) return true;
      if (o.national && o.nationId !== null && s.nationId !== null && String(o.nationId) === String(s.nationId)) return true;
    }
    return false;
  }

  /**
   * Phase 17: setJusticeData(payload) ersetzt den gesamten Justiz-Zustand.
   * setJusticeData(sites, hotspots, operations): [] / null loescht den Teil, undefined behaelt ihn.
   * Ein einzelner Aufruf mit null, undefined oder [] leert den Layer.
   */
  setJusticeData(payload, hotspots, operations) {
    this._p17State();
    if (typeof payload === "string") {
      try { payload = JSON.parse(payload); } catch (_) { payload = null; }
    }
    const first = (...vals) => { for (const v of vals) if (v !== undefined && v !== null) return v; return undefined; };
    const has = (o, keys) => keys.some((k) => o && Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined);
    let sites, provinces = null, o = null;
    const positional = Array.isArray(payload) && (payload.length > 0 || arguments.length > 1) || arguments.length > 1;
    if (positional) {
      sites = payload === undefined ? this.justiceSites17 : payload;
      if (hotspots === undefined) hotspots = this.justiceHotspots17;
      if (operations === undefined) operations = this.justiceOps17;
    } else if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      o = payload;
      const inner = first(o.justice, o.justiceData, o.justice_data, o.phase17);
      if (inner && typeof inner === "object" && !Array.isArray(inner)) o = inner;
      sites = first(o.sites, o.justiceSites, o.justice_sites);
      provinces = first(o.provinces);
      const hs = [];
      for (const k of ["hotspots", "scandals", "active_scandals", "activeScandals"]) {
        if (Array.isArray(o[k])) for (const h of o[k]) {
          if (h && typeof h === "object" && k !== "hotspots" && h.kind === undefined && h.type === undefined) hs.push({ ...h, kind: "scandal" });
          else hs.push(h);
        }
      }
      hotspots = hs;
      operations = first(o.operations, o.ops, o.active_ops, o.activeOps, o.justiceOps, o.justice_ops);
    } else {
      sites = []; hotspots = []; operations = [];
    }

    const siteKinds = ["courthouse", "police_precinct", "audit_office", "rehab_center"];
    const opKinds = ["anticorruption_audit", "crime_crackdown", "judicial_reform", "whistleblower_shield"];
    const provOf = (s, fallback) => {
      for (const k of ["provId", "prov_id", "province_idx", "provinceIdx", "provinceId", "province_id", "province", "id"]) {
        if (s[k] !== undefined && s[k] !== null) return this._p17Prov(s[k]);
      }
      return fallback === undefined ? -1 : this._p17Prov(fallback);
    };
    const levelOf = (s) => {
      const v = first(s.level, s.tier, s.stufe);
      const n = v === undefined ? 1 : +v;
      return isFinite(n) ? clamp(Math.round(n), 1, 3) : 1;
    };
    const truthy = (v) => v === true || v === 1 || v === "true" || v === "1";
    const S = [], seen = new Set();
    const addSite = (pid, kind, s, nid) => {
      const key = pid + ":" + kind;
      if (seen.has(key)) {
        if (truthy(first(s.auditActive, s.audit_active))) {
          const old = S.find((x) => x.provId === pid && x.kind === kind);
          if (old) old.auditActive = true;
        }
        return;
      }
      if (S.length >= 2048) return;
      seen.add(key);
      S.push({ provId: pid, kind, level: levelOf(s), nationId: this._p17Nation(nid, pid), auditActive: truthy(first(s.auditActive, s.audit_active)) });
    };
    if (Array.isArray(sites)) {
      for (const s of sites.slice(0, 2048)) {
        if (!s || typeof s !== "object" || Array.isArray(s)) continue;
        const pid = provOf(s);
        if (pid < 0) continue;
        const raw = first(s.kind, s.siteKind, s.site_kind, s.infraKind, s.infra_kind, s.type, s.infra);
        const kind = this._p15Kind(typeof raw === "object" ? 0 : raw, siteKinds, { court: "courthouse", gericht: "courthouse", police: "police_precinct", polizei: "police_precinct", audit: "audit_office", rehab: "rehab_center", rehabilitation_center: "rehab_center" });
        addSite(pid, kind, s, first(s.nationId, s.nation_id, s.nation));
      }
    }

    // Provinzliste (Objekte) oder spaltenweise Provinzdaten
    let provList = [];
    if (Array.isArray(provinces)) provList = provinces;
    else if (provinces && typeof provinces === "object") {
      const masks = first(provinces.infra_mask, provinces.infraMask);
      const cols = [masks, provinces.rule_of_law, provinces.ruleOfLaw, provinces.crime_rate, provinces.crimeRate, provinces.corruption_index, provinces.corruptionIndex];
      let len = 0;
      for (const c of cols) if (c && typeof c.length === "number" && typeof c !== "string") len = Math.max(len, c.length);
      for (let i = 0; i < Math.min(len, 2048); i++) {
        const p = { prov_id: provinces.prov_id ? provinces.prov_id[i] : i };
        for (const k of ["infra_mask", "infraMask", "nation_id", "nationId", "level", "audit_active", "auditActive", "rule_of_law", "ruleOfLaw", "crime_rate", "crimeRate", "corruption_index", "corruptionIndex"]) {
          const c = provinces[k];
          if (c && typeof c !== "string" && typeof c.length === "number") p[k] = c[i];
        }
        provList.push(p);
      }
    }
    for (let i = 0; i < Math.min(provList.length, 2048); i++) {
      const p = provList[i];
      if (!p || typeof p !== "object" || Array.isArray(p)) continue;
      const pid = provOf(p, i);
      if (pid < 0) continue;
      const rawMask = first(p.infra_mask, p.infraMask);
      if (rawMask === undefined || typeof rawMask === "object" || typeof rawMask === "boolean") continue;
      const mask = Number(rawMask);
      if (!isFinite(mask) || mask <= 0) continue;
      for (let k = 0; k < 4; k++) if ((Math.trunc(mask) & (1 << k)) !== 0) addSite(pid, siteKinds[k], p, first(p.nationId, p.nation_id, p.nation));
    }

    const H = [];
    if (Array.isArray(hotspots)) {
      for (const h of hotspots.slice(0, 800)) {
        if (!h || typeof h !== "object" || Array.isArray(h) || h.active === false) continue;
        const pid = provOf(h);
        if (pid < 0) continue;
        const kd = first(h.kind, h.type, h.hotspot_kind, h.hotspotKind);
        H.push({
          provId: pid,
          severity: this._p15Num01(first(h.severity, h.intensity), 0.5),
          kind: kd === undefined ? "crime" : (typeof kd === "number" ? (isFinite(kd) ? kd : "crime") : String(kd)),
        });
      }
    }

    const O = [];
    if (Array.isArray(operations)) {
      for (const c of operations.slice(0, 800)) {
        if (!c || typeof c !== "object" || Array.isArray(c) || c.active === false) continue;
        const rawNation = first(c.nationId, c.nation_id, c.nation);
        let target;
        for (const k of ["targetProvId", "target_prov_id", "target_province", "targetProvince", "targetProv", "target_prov", "provId", "prov_id", "province_idx", "target"]) {
          if (c[k] !== undefined && c[k] !== null) { target = c[k]; break; }
        }
        let national = !!c.national || c.scope === "nation" || c.scope === "national";
        let t = this._p17Prov(target);
        if ((target === undefined || target === -1) && rawNation !== undefined && this.world) {
          // Landesweite Operation ohne Zielprovinz: Hauptstadt bzw. erste Provinz der Nation
          const own = [];
          for (let i = 0; i < this.world.provinces.length; i++) if (String(this.world.provinces[i].realm) === String(rawNation)) own.push(i);
          if (own.length) {
            const cap = (this.world.cities || []).find((city) => city.capital && own.includes(city.province));
            t = cap ? cap.province : own[0];
            national = true;
          }
        }
        if (t < 0) continue;
        const raw = first(c.kind, c.op_kind, c.opKind, c.type);
        const op = {
          nationId: this._p17Nation(rawNation, t),
          targetProvId: t,
          kind: this._p15Kind(typeof raw === "object" ? 0 : raw, opKinds, { audit: "anticorruption_audit", anticorruption: "anticorruption_audit", crackdown: "crime_crackdown", reform: "judicial_reform", whistleblower: "whistleblower_shield" }),
          progress: this._p15Num01(first(c.progress, c.completion), 0.5),
        };
        if (national) op.national = true;
        O.push(op);
      }
    }
    this.justiceSites17 = S;
    this.justiceHotspots17 = H;
    this.justiceOps17 = O;
    this._p17Built = null;
    this._p17TexDirty = true;

    if (o) {
      const nested = first(o.overlayData, o.overlay_data, o.justiceOverlayData);
      if (nested && typeof nested === "object") this.setJusticeOverlayData(nested);
      const ov = {};
      for (const [key, camel] of [["rule_of_law", "ruleOfLaw"], ["crime_rate", "crimeRate"], ["corruption_index", "corruptionIndex"]]) {
        let v = first(o[key], o[camel]);
        if (v === undefined && payload && payload !== o) v = first(payload[key], payload[camel]);
        if (v === undefined && provList.length) {
          let found = false;
          const arr = new Array(this.world ? this.world.provinces.length : 0).fill(NaN);
          for (let i = 0; i < provList.length; i++) {
            const p = provList[i];
            if (!p || typeof p !== "object") continue;
            const pv = first(p[key], p[camel]);
            if (pv === undefined) continue;
            const pid = provOf(p, i);
            if (pid >= 0) { arr[pid] = +pv; found = true; }
          }
          if (found) v = arr;
        }
        if (v !== undefined) ov[key] = v;
      }
      if (Object.keys(ov).length) this.setJusticeOverlayData(ov);
    }
    return this;
  }

  getJusticeData() {
    this._p17State();
    return {
      sites: this.justiceSites17.map((s) => ({ ...s })),
      hotspots: this.justiceHotspots17.map((h) => ({ ...h })),
      operations: this.justiceOps17.map((c) => ({ ...c, originProvId: this._p16Origin(c) })),
      visible: !!this.justiceVisible17,
    };
  }

  getPhase17Stats() {
    this._p17State();
    const sk = { courthouse: 0, police_precinct: 0, audit_office: 0, rehab_center: 0 };
    let activeAudits = 0;
    for (const s of this.justiceSites17) { sk[s.kind]++; if (s.kind === "audit_office" && this._p17AuditActive(s)) activeAudits++; }
    const ok = { anticorruption_audit: 0, crime_crackdown: 0, judicial_reform: 0, whistleblower_shield: 0 };
    for (const c of this.justiceOps17) ok[c.kind]++;
    const any = this.justiceSites17.length + this.justiceHotspots17.length + this.justiceOps17.length;
    const built = any > 0 && this._p17Built === this.world && !!this.world;
    return {
      siteCount: this.justiceSites17.length,
      siteKinds: sk,
      activeAuditCount: activeAudits,
      hotspotCount: this.justiceHotspots17.length,
      operationCount: this.justiceOps17.length,
      operationKinds: ok,
      objectInstances: built && this.p17Mesh ? this.p17Mesh.instances : 0,
      arcVertices: built && this.p17Arcs ? this.p17Arcs.count : 0,
      arcCount: built ? this._p17Counts.arcs : 0,
      justiceVisible: !!this.justiceVisible17,
      overlay: this.overlay,
    };
  }

  /** Phase 17: { ruleOfLaw|rule_of_law, crimeRate|crime_rate, corruptionIndex|corruption_index }. null = Demo-Fallback. */
  setJusticeOverlayData(data, values) {
    this._p17State();
    if (data === null) { this._p17OverlayData = {}; this._p17TexDirty = true; return this; }
    if (typeof data === "string" || typeof data === "number") {
      const mode = this._p13ResolveOverlay(data);
      if (mode !== "rule_of_law" && mode !== "crime_rate" && mode !== "corruption_index") return this;
      data = { [mode]: values === undefined ? null : values };
    }
    if (!data || typeof data !== "object") return this;
    for (const [key, camel] of [["rule_of_law", "ruleOfLaw"], ["crime_rate", "crimeRate"], ["corruption_index", "corruptionIndex"]]) {
      const v = data[camel] !== undefined ? data[camel] : data[key];
      if (v === undefined) continue;
      if (v === null) delete this._p17OverlayData[key];
      else if ((Array.isArray(v) || ArrayBuffer.isView(v)) && typeof v.length === "number") {
        this._p17OverlayData[key] = Array.from(v, (x) => x === null || x === undefined || x === "" || typeof x === "boolean" ? NaN : +x);
      }
    }
    this._p17TexDirty = true;
    return this;
  }

  getJusticeOverlayData() {
    this._p17State();
    if (!this.world) return null;
    return {
      ruleOfLaw: Array.from(this._p17OverlayValues("rule_of_law")),
      crimeRate: Array.from(this._p17OverlayValues("crime_rate")),
      corruptionIndex: Array.from(this._p17OverlayValues("corruption_index")),
    };
  }

  _p17OverlayValues(key) {
    this._p17State();
    const w = this.world;
    const P = Math.min(w.provinces.length, PROV_TEX_W);
    const camel = { rule_of_law: "ruleOfLaw", crime_rate: "crimeRate", corruption_index: "corruptionIndex" }[key];
    const ov = this._p17OverlayData[key];
    const vals = new Float32Array(P);
    const sites = new Map(), hot = new Map();
    for (const s of this.justiceSites17) { if (!sites.has(s.provId)) sites.set(s.provId, new Set()); sites.get(s.provId).add(s.kind); }
    for (const h of this.justiceHotspots17) hot.set(h.provId, Math.max(hot.get(h.provId) || 0, h.severity));
    const hsh = (i, s) => { const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };
    const explicit = new Uint8Array(P);
    let anyExplicit = false;
    for (let i = 0; i < P; i++) {
      const pr = w.provinces[i];
      let v;
      if (ov && ov[i] !== undefined && isFinite(ov[i])) v = ov[i];
      else {
        for (const k of [key, camel]) if (pr[k] !== undefined && pr[k] !== null && isFinite(+pr[k])) { v = +pr[k]; break; }
      }
      if (v !== undefined) {
        explicit[i] = 1; anyExplicit = true;
      } else {
        const cx = pr.centroid ? pr.centroid[0] : 0, cz = pr.centroid ? pr.centroid[1] : 0;
        const r = +(pr.realm ?? 0) || 0;
        const st = sites.get(i), hs = hot.get(i) || 0;
        if (key === "rule_of_law") {
          v = 0.5 + 0.38 * Math.sin(cx * 0.031 + cz * 0.012 + 0.7) + 0.18 * (hsh(r + 1, 3.1) - 0.5) + 0.10 * (hsh(i + 1, 7.3) - 0.5);
          if (st && st.has("courthouse")) v += 0.25;
          v -= 0.25 * hs;
        } else if (key === "crime_rate") {
          v = 0.42 + 0.34 * Math.cos(cx * 0.026 - cz * 0.034 + 1.4) + 0.18 * (hsh(r + 1, 5.7) - 0.5) + 0.10 * (hsh(i + 1, 2.6) - 0.5);
          if (hot.has(i)) v = Math.max(v, 0.65 + 0.35 * hs);
          if (st && st.has("police_precinct")) v -= 0.12;
        } else {
          v = 0.5 + 0.38 * Math.sin(-cx * 0.021 + cz * 0.038 + 2.6) + 0.18 * (hsh(r + 1, 8.4) - 0.5) + 0.10 * (hsh(i + 1, 4.9) - 0.5);
          if (st && st.has("audit_office")) v -= 0.15;
          v += 0.15 * hs;
        }
      }
      vals[i] = v;
    }
    if (anyExplicit) {
      for (let i = 0; i < P; i++) if (explicit[i] && vals[i] > 1.001) vals[i] /= 100;
    } else if (P > 1) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < P; i++) { mn = Math.min(mn, vals[i]); mx = Math.max(mx, vals[i]); }
      const span = mx - mn;
      for (let i = 0; i < P; i++) vals[i] = span > 1e-6 ? (vals[i] - mn) / span : 0.5;
    }
    for (let i = 0; i < P; i++) vals[i] = clamp(isFinite(vals[i]) ? vals[i] : 0.5, 0, 1);
    return vals;
  }

  _p17Upload() {
    this._p17State();
    const gl = this.gl;
    if (!this.texP17 || !gl.isTexture(this.texP17)) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PROV_TEX_W, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.texP17 = t;
      this._p17TexDirty = true;
    }
    if (!this._p17TexDirty) return;
    const data = new Uint8Array(PROV_TEX_W * 4);
    if (this.world) {
      const P = Math.min(this.world.provinces.length, PROV_TEX_W);
      const a = this._p17OverlayValues("rule_of_law"), b = this._p17OverlayValues("crime_rate"), c = this._p17OverlayValues("corruption_index");
      for (let i = 0; i < P; i++) {
        const o = i * 4;
        data[o] = Math.round(a[i] * 255); data[o + 1] = Math.round(b[i] * 255); data[o + 2] = Math.round(c[i] * 255); data[o + 3] = 255;
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texP17);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PROV_TEX_W, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this._p17TexDirty = false;
  }

  _p17BindTerrain(pr) {
    if (this._p17Disposed) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE12);
    this._p17Upload();
    gl.bindTexture(gl.TEXTURE_2D, this.texP17);
    if (pr.u.uP17) gl.uniform1i(pr.u.uP17, 12);
    gl.activeTexture(gl.TEXTURE0);
  }

  _buildJusticeP17() {
    const gl = this.gl;
    if (!this.p17Mesh || !gl.isVertexArray(this.p17Mesh.vao)) {
      const start = this.resources.length;
      const d17 = meshP17Objects();
      this.p17Mesh = this._createInstancedMesh(d17);
      this.p17Mesh.solidCount = d17.solidCount;
      this.p17Mesh.buffers = this.resources.slice(start).filter((r) => r.type === "buffer").map((r) => r.obj);
    }
    const inst = [];
    const counts = { sites: 0, hotspots: 0, operations: 0, arcs: 0, auditBeams: 0 };
    const SK = { courthouse: 0, police_precinct: 1, audit_office: 2, rehab_center: 3 };
    const OK = { anticorruption_audit: 0, crime_crackdown: 1, judicial_reform: 2, whistleblower_shield: 3 };
    const occupied = new Map();
    const legacy = new Map();
    const placements = [];
    const sitePos = new Map();

    // Bestehende Marker der Phasen 13-16 meiden; eigener Aussenring um den Provinzanker
    const legacyOf = (pid, an) => {
      if (legacy.has(pid)) return legacy.get(pid);
      const base = (pid * 2.39996) % (Math.PI * 2);
      const pts = [[an.x, an.z]];
      const add = (r, a) => pts.push([an.x + Math.cos(base + a) * r, an.z + Math.sin(base + a) * r]);
      add(3.2, 0); add(4.2, Math.PI);
      add(4.6, Math.PI * 0.5); add(5.0, Math.PI * 1.6);
      for (const R of [4.6, 7.2]) for (let j = 0; j < 4; j++) add(R, Math.PI * 0.75 + (j - 1.5) * 0.62);
      const n15 = Math.max(1, (this.infoSites15 || []).filter((s) => s.provId === pid).length);
      for (let j = 0; j < n15; j++) add(6.4 + j * 3.2, -Math.PI * 0.15 + j * 0.9);
      add(5.6, Math.PI * 1.05);
      const n16 = Math.max(1, (this.healthSites16 || []).filter((s) => s.provId === pid).length);
      for (let j = 0; j < n16; j++) add(7.4 + j * 3.4, Math.PI * 0.72 + j * 0.8);
      add(5.2, Math.PI * 1.32);
      legacy.set(pid, pts);
      return pts;
    };
    const place = (pid, index, radius, angle, reserve = true) => {
      const an = this._provAnchor(pid);
      if (!an) return null;
      const base = (pid * 2.39996) % (Math.PI * 2);
      const old = legacyOf(pid, an);
      const used = occupied.get(pid) || [];
      let best = null, bestScore = -Infinity;
      for (let ring = 0; ring < 3; ring++) {
        for (let k = 0; k < 24; k++) {
          const step = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2);
          const a = base + angle + step * Math.PI / 12;
          const r = radius + ring * 5;
          const x = an.x + Math.cos(a) * r, z = an.z + Math.sin(a) * r;
          const h = this.heightAt(x, z);
          if (Math.abs(x) > 124 || Math.abs(z) > 124 || h < SEA_Y + 0.02) continue;
          let dOld = Infinity, dUsed = Infinity;
          for (const p of old) dOld = Math.min(dOld, Math.hypot(x - p[0], z - p[1]));
          for (const p of used) dUsed = Math.min(dUsed, Math.hypot(x - p.x, z - p.z));
          const same = this.provinceAt(x, z) === pid;
          const relief = Math.abs(this.heightAt(x + 3, z) - this.heightAt(x - 3, z)) + Math.abs(this.heightAt(x, z + 3) - this.heightAt(x, z - 3));
          const score = (same ? 30 : 0) + Math.min(dOld, 15) * 2 + Math.min(dUsed, 13) * 3 - k * 0.35 - ring * 2 - relief * 1.5;
          if (score > bestScore) { bestScore = score; best = { x, z, y: h, ang: a }; }
        }
      }
      if (!best) {
        // Kuestenprovinz: naechster Landpunkt am Anker
        const a = base + angle;
        best = { x: an.x, z: an.z, y: Math.max(SEA_Y, this.heightAt(an.x, an.z)), ang: a };
        for (const r of [8, 5, 3]) {
          let found = false;
          for (let k = 0; k < 12; k++) {
            const aa = a + k * Math.PI / 6, x = an.x + Math.cos(aa) * r, z = an.z + Math.sin(aa) * r;
            if (this.heightAt(x, z) >= SEA_Y + 0.02 && !used.some((p) => Math.hypot(x - p.x, z - p.z) < 4)) {
              best = { x, z, y: this.heightAt(x, z), ang: aa }; found = true; break;
            }
          }
          if (found) break;
        }
      }
      if (reserve) { used.push(best); occupied.set(pid, used); }
      return best;
    };
    const hoverY = (x, z, r) => {
      let y = Math.max(SEA_Y, this.heightAt(x, z));
      for (const f of [0.5, 1.0]) for (let k = 0; k < 16; k++) {
        const a = k / 16 * Math.PI * 2;
        y = Math.max(y, this.heightAt(x + Math.cos(a) * r * f, z + Math.sin(a) * r * f));
      }
      return y + 0.65;
    };

    if (this.world) {
      const perProv = new Map();
      for (const s of this.justiceSites17) {
        const j = perProv.get(s.provId) ?? 0;
        perProv.set(s.provId, j + 1);
        const p = place(s.provId, j, 21 + Math.floor(j / 6) * 10, Math.PI * 1.30 + j * 0.62);
        if (!p) continue;
        const sc = 1.25 + 0.18 * (s.level - 1);
        let hi = p.y, lo = p.y;
        for (const [dx, dz] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) {
          const h = Math.max(SEA_Y, this.heightAt(p.x + dx * sc, p.z + dz * sc));
          hi = Math.max(hi, h); lo = Math.min(lo, h);
        }
        const y = Math.max(SEA_Y, (hi + p.y) * 0.5) + 0.04;
        const active = s.kind === "audit_office" && this._p17AuditActive(s);
        if (active) counts.auditBeams++;
        inst.push([p.x, y, p.z, -0.28, sc, sc, sc, SK[s.kind], s.level / 3, 0, s.provId * 0.53 + j, active ? 1 : 0]);
        counts.sites++;
        const pos = { provId: s.provId, kind: s.kind, x: p.x, y, z: p.z, scale: sc };
        placements.push(pos);
        if (!sitePos.has(s.provId + ":" + s.kind)) sitePos.set(s.provId + ":" + s.kind, pos);
      }
      const hotProv = new Map();
      for (const h of this.justiceHotspots17) {
        const j = hotProv.get(h.provId) ?? 0;
        hotProv.set(h.provId, j + 1);
        const p = place(h.provId, j, 20 + j * 4, Math.PI * 0.30 + j * 0.7);
        if (!p) continue;
        const sc = 0.85 + 0.55 * h.severity;
        const ks = String(h.kind).toLowerCase();
        const scandal = ks.includes("scandal") || ks.includes("corrupt") || ks.includes("skandal") || ks.includes("korrupt") || h.kind === 1;
        inst.push([p.x, hoverY(p.x, p.z, 7.2 * sc), p.z, 0, sc, 1, sc, 10, h.severity, scandal ? 1 : 0, h.provId * 0.41 + j, 0]);
        counts.hotspots++;
      }
      const opProv = new Map();
      for (const c of this.justiceOps17) {
        const j = opProv.get(c.targetProvId) ?? 0;
        opProv.set(c.targetProvId, j + 1);
        const preferred = ["audit_office", "police_precinct", "courthouse", "rehab_center"][OK[c.kind]];
        const linked = sitePos.get(c.targetProvId + ":" + preferred);
        let p, sc = 1.0 + 0.25 * c.progress;
        if (linked) p = { x: linked.x, y: linked.y, z: linked.z };
        else {
          p = place(c.targetProvId, j, 20, Math.PI * 1.05 + j * 0.6);
          if (!p) continue;
        }
        // Aktive Finanzkontrolle zeigt ihren eigenen goldenen Strahl; dann nur den Bodenring zeichnen
        const auditSite = c.kind === "anticorruption_audit" && linked;
        inst.push([p.x, p.y + 0.35, p.z, 0, linked ? 1.65 : sc, sc, linked ? 1.65 : sc, auditSite ? 12 : 11, c.progress, OK[c.kind], c.targetProvId * 0.8 + j, c.progress]);
        counts.operations++;
      }
    }
    this._p17Placements = placements;
    this._uploadInstances(this.p17Mesh, new Float32Array(inst.flat()));

    const out = [];
    const tri = (a, b, c) => { out.push(...a, ...b, ...c); };
    if (this.world) {
      for (const c of this.justiceOps17) {
        const from = this._p16Origin(c);
        if (from < 0) continue;
        const a = this._provAnchor(from);
        const preferred = ["audit_office", "police_precinct", "courthouse", "rehab_center"][OK[c.kind]];
        const b = sitePos.get(c.targetProvId + ":" + preferred) || this._provAnchor(c.targetProvId);
        if (!a || !b) continue;
        const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
        if (!isFinite(len) || len < 1) continue;
        const n = Math.max(12, Math.min(96, Math.ceil(len / 1.4)));
        const nx = -dz / len, nz = dx / len;
        const ay = Math.max(SEA_Y, this.heightAt(a.x, a.z)) + 3.2;
        const by = Math.max(SEA_Y, this.heightAt(b.x, b.z)) + 3.2;
        let maxH = Math.max(ay, by);
        for (let k = 0; k <= n; k++) { const t = k / n; maxH = Math.max(maxH, this.heightAt(a.x + dx * t, a.z + dz * t)); }
        const apex = maxH + 9 + Math.min(20, len * 0.2);
        const cy = 2 * apex - 0.5 * (ay + by);
        const rows = [];
        for (let k = 0; k <= n; k++) {
          const t = k / n, u = 1 - t, x = a.x + dx * t, z = a.z + dz * t;
          const y = Math.max(u * u * ay + 2 * u * t * cy + t * t * by, Math.max(SEA_Y, this.heightAt(x, z)) + 3.2);
          rows.push({ x, y, z, t });
        }
        const hw = 0.38 + 0.25 * c.progress, kind = OK[c.kind];
        const H = (r, side) => [r.x + nx * hw * side, r.y, r.z + nz * hw * side, side, r.t, c.progress, kind];
        const V = (r, up) => [r.x, r.y + hw * up, r.z, up, r.t, c.progress, kind];
        for (let k = 0; k < n; k++) {
          const L0 = H(rows[k], 1), R0 = H(rows[k], -1), L1 = H(rows[k + 1], 1), R1 = H(rows[k + 1], -1);
          tri(L0, R0, L1); tri(R0, R1, L1);
          const U0 = V(rows[k], 1), D0 = V(rows[k], -1), U1 = V(rows[k + 1], 1), D1 = V(rows[k + 1], -1);
          tri(U0, D0, U1); tri(D0, D1, U1);
        }
        counts.arcs++;
      }
    }
    this._p17Counts = counts;
    const verts = new Float32Array(out);
    let rb = this.p17Arcs;
    if (verts.length || rb) {
      if (!rb || !gl.isVertexArray(rb.vao)) {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const buf = this._buffer(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
        gl.bindVertexArray(null);
        rb = this.p17Arcs = { vao, buf, count: 0 };
      } else {
        gl.bindBuffer(gl.ARRAY_BUFFER, rb.buf);
        gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      }
      rb.count = verts.length / 7;
    }
    this._p17Built = this.world;
  }

  _drawPhase17(L) {
    this._p17State();
    const res = { draws: 0, tris: 0, inst: 0 };
    const any = this.justiceSites17.length > 0 || this.justiceHotspots17.length > 0 || this.justiceOps17.length > 0;
    if (this._p17Disposed || !this.justiceVisible17 || !any || !this.world) return res;
    if (this._p17Built !== this.world) this._buildJusticeP17();
    const gl = this.gl;
    const mood = this.lightingMood;
    const m = this.p17Mesh;
    if (m && m.instances > 0) {
      const cp = this.prog.p17obj;
      gl.useProgram(cp.p);
      gl.uniformMatrix4fv(cp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform3fv(cp.u.uSunDir, L.sunDir ?? this._p13SunDir ?? [0.4, 0.8, 0.3]);
      gl.uniform3fv(cp.u.uSunColor, L.sun);
      gl.uniform3fv(cp.u.uSkyColor, L.sky);
      gl.uniform3fv(cp.u.uGroundColor, L.ground);
      gl.uniform3fv(cp.u.uFogColor, L.fog);
      gl.uniform1f(cp.u.uFogDensity, L.fogDensity);
      gl.uniform3fv(cp.u.uCamPos, this.camera.eye);
      gl.uniform1f(cp.u.uTime, this.animTime);
      gl.uniform1f(cp.u.uGlow, mood === "dusk" ? 1.0 : mood === "golden" ? 0.5 : 0.0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(m.vao);
      // Zwei Bereiche: zuerst undurchsichtige Gebaeude, danach transparente Effekte
      if (m.solidCount > 0) {
        gl.drawElementsInstanced(gl.TRIANGLES, m.solidCount, gl.UNSIGNED_SHORT, 0, m.instances);
        res.draws++; res.tris += m.solidCount / 3 * m.instances;
      }
      gl.depthMask(false);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count - m.solidCount, gl.UNSIGNED_SHORT, m.solidCount * 2, m.instances);
      res.draws++; res.tris += (m.count - m.solidCount) / 3 * m.instances;
      gl.depthMask(true);
      res.inst += m.instances;
      gl.disable(gl.BLEND);
    }
    const rb = this.p17Arcs;
    if (rb && rb.count > 0) {
      const sp = this.prog.p17arc;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(sp.p);
      gl.uniformMatrix4fv(sp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform1f(sp.u.uTime, this.animTime);
      gl.bindVertexArray(rb.vao);
      gl.drawArrays(gl.TRIANGLES, 0, rb.count);
      res.draws++; res.tris += rb.count / 3;
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    return res;
  }

  _disposePhase17() {
    const gl = this.gl;
    this._p17Disposed = true;
    if (!this._p17Ready) return;
    if (this.p17Mesh) {
      if (this.p17Mesh.vao) gl.deleteVertexArray(this.p17Mesh.vao);
      for (const b of this.p17Mesh.buffers || []) gl.deleteBuffer(b);
    }
    if (this.p17Arcs) {
      if (this.p17Arcs.vao) gl.deleteVertexArray(this.p17Arcs.vao);
      if (this.p17Arcs.buf) gl.deleteBuffer(this.p17Arcs.buf);
    }
    if (this.texP17) gl.deleteTexture(this.texP17);
    this.p17Mesh = null;
    this.p17Arcs = null;
    this.texP17 = null;
    this._p17Built = null;
    this._p17Counts = { sites: 0, hotspots: 0, operations: 0, arcs: 0, auditBeams: 0 };
  }

  // ================================================================ Phase 18 API
  _p18State() {
    if (this._p18Ready) return;
    this._p18Ready = true;
    this.scienceSites18 = [];
    this.scienceMissions18 = [];
    this.scienceArcs18 = [];
    this.scienceCoverage18 = [];
    this.scienceVisible18 = true;
    this._p18OverlayData = {};
    this.texP18 = null;
    this._p18TexDirty = true;
    this.p18Mesh = null;
    this.p18Arcs = null;
    this._p18Built = null;
    this._p18Counts = { sites: 0, missions: 0, arcs: 0, launchBeams: 0 };
    this._p18Placements = [];
  }

  setScienceVisible(visible = true) { return this.setLayerVisibility("science", !!visible); }

  _p18HasData() {
    return this.scienceSites18.length > 0 || this.scienceMissions18.length > 0 || this.scienceArcs18.length > 0 || this.scienceCoverage18.some((c) => c.coverage >= 0.55);
  }

  _p18LaunchActive(s) {
    if (s.kind !== "spaceport") return false;
    if (s.launchActive) return true;
    for (const c of this.scienceMissions18) {
      if (c.kind !== "orbital_satellite" && c.kind !== "deep_space_probe") continue;
      if (c.targetProvId === s.provId) return true;
      const sameNation = c.nationId !== null && s.nationId !== null && String(c.nationId) === String(s.nationId);
      if (!sameNation) continue;
      if (c.national) return true;
      // Mission ohne eigenen Raumhafen am Ziel startet am ersten Raumhafen derselben Nation
      if (!this.scienceSites18.some((x) => x.kind === "spaceport" && x.provId === c.targetProvId)) {
        const firstPort = this.scienceSites18.find((x) => x.kind === "spaceport" && x.nationId !== null && String(x.nationId) === String(c.nationId));
        if (firstPort === s) return true;
      }
    }
    return false;
  }

  /**
   * Phase 18: setScienceData(payload) ersetzt den gesamten Wissenschafts-Zustand.
   * setScienceData(sites, missions, arcs): [] / null loescht den Teil, undefined behaelt ihn.
   * Ein einzelner Aufruf mit null, undefined oder [] leert den Layer.
   */
  setScienceData(payload, missions, arcs) {
    this._p18State();
    if (typeof payload === "string") {
      try { payload = JSON.parse(payload); } catch (_) { payload = null; }
    }
    const first = (...vals) => { for (const v of vals) if (v !== undefined && v !== null) return v; return undefined; };
    const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
    const isList = (v) => !!v && (Array.isArray(v) || (ArrayBuffer.isView(v) && typeof v.length === "number"));
    const fields = [["human_capital", "humanCapital"], ["research_output", "researchOutput"], ["orbital_coverage", "orbitalCoverage"]];
    let sites, provinces = null, o = null;
    const positional = (Array.isArray(payload) && payload.length > 0) || arguments.length > 1;
    if (positional) {
      sites = payload === undefined ? this.scienceSites18 : payload;
      if (missions === undefined) missions = this.scienceMissions18;
      if (arcs === undefined) arcs = this.scienceArcs18;
    } else if (isObj(payload)) {
      o = payload;
      const inner = first(o.science, o.scienceData, o.science_data, o.phase18);
      if (isObj(inner)) o = inner;
      sites = first(o.sites, o.scienceSites, o.science_sites);
      provinces = first(o.provinces);
      missions = first(o.active_missions, o.activeMissions, o.missions);
      const ex = [];
      for (const k of ["telemetryArcs", "orbitalArcs", "telemetry_arcs", "orbital_arcs"]) {
        if (Array.isArray(o[k])) for (const a of o[k].slice(0, 200)) ex.push(a);
      }
      arcs = ex;
    } else {
      sites = []; missions = []; arcs = [];
    }

    const siteKinds = ["school_campus", "university", "research_lab", "spaceport"];
    const missionKinds = ["literacy_campaign", "open_science_grant", "orbital_satellite", "deep_space_probe"];
    const kindOf = (raw, names, aliases) => {
      if (raw !== null && typeof raw === "object") return names[0];
      if (typeof raw === "string") raw = raw.replace(/([a-z])([A-Z])/g, "$1_$2");
      if (typeof raw === "string") {
        const s = raw.toLowerCase();
        if (Object.prototype.hasOwnProperty.call(aliases, s)) return aliases[s];
      }
      return this._p15Kind(raw, names, aliases);
    };
    const provOf = (s, fallback) => {
      for (const k of ["provId", "prov_id", "province_idx", "provinceIdx", "provinceId", "province_id", "province", "id"]) {
        if (s[k] !== undefined && s[k] !== null) return this._p17Prov(s[k]);
      }
      return fallback === undefined ? -1 : this._p17Prov(fallback);
    };
    const levelOf = (s) => {
      const v = first(s.level, s.tier, s.stufe);
      if (v === undefined || typeof v === "object") return 1;
      const n = +v;
      return isFinite(n) ? clamp(Math.round(n), 1, 3) : 1;
    };
    const truthy = (v) => v === true || v === 1 || v === "true" || v === "1";
    const num01 = (v, def) => {
      if (v !== null && typeof v === "object") return def;
      return this._p15Num01(v, def);
    };
    const S = [], seen = new Map();
    const addSite = (pid, kind, s, nid) => {
      const key = pid + ":" + kind;
      const active = truthy(first(s.launchActive, s.launch_active));
      if (seen.has(key)) { if (active) seen.get(key).launchActive = true; return; }
      if (S.length >= 2048) return;
      const site = { provId: pid, kind, level: levelOf(s), nationId: this._p17Nation(nid, pid), launchActive: active };
      seen.set(key, site);
      S.push(site);
    };
    if (Array.isArray(sites)) {
      for (const s of sites.slice(0, 2048)) {
        if (!isObj(s)) continue;
        const pid = provOf(s);
        if (pid < 0) continue;
        const raw = first(s.kind, s.siteKind, s.site_kind, s.infraKind, s.infra_kind, s.type, s.infra);
        const kind = kindOf(raw, siteKinds, { school: "school_campus", campus: "school_campus", schule: "school_campus", universitaet: "university", uni: "university", lab: "research_lab", research: "research_lab", research_institute: "research_lab", synchrotron: "research_lab", raumhafen: "spaceport", launchpad: "spaceport" });
        addSite(pid, kind, s, first(s.nationId, s.nation_id, s.nation));
      }
    }

    let provList = [];
    if (Array.isArray(provinces)) provList = provinces;
    else if (isObj(provinces)) {
      const keys = ["infra_mask", "infraMask", "nation_id", "nationId", "level", "launch_active", "launchActive", "human_capital", "humanCapital", "research_output", "researchOutput", "orbital_coverage", "orbitalCoverage"];
      let len = 0;
      for (const k of keys) if (isList(provinces[k])) len = Math.max(len, provinces[k].length);
      const ids = first(provinces.prov_id, provinces.provId);
      for (let i = 0; i < Math.min(len, 2048); i++) {
        const p = { prov_id: isList(ids) ? (ids[i] === undefined || ids[i] === null ? -1 : ids[i]) : i };
        for (const k of keys) if (isList(provinces[k])) p[k] = provinces[k][i];
        provList.push(p);
      }
    }
    const coverage = new Map();
    const setCoverage = (pid, v) => {
      if (pid < 0 || v === undefined || v === null) return;
      const n = num01(v, NaN);
      if (isFinite(n)) coverage.set(pid, n);
    };
    for (let i = 0; i < Math.min(provList.length, 2048); i++) {
      const p = provList[i];
      if (!isObj(p)) continue;
      const pid = provOf(p, i);
      if (pid < 0) continue;
      setCoverage(pid, first(p.orbital_coverage, p.orbitalCoverage));
      const rawMask = first(p.infra_mask, p.infraMask);
      if (rawMask === undefined || typeof rawMask === "object" || typeof rawMask === "boolean") continue;
      const mask = Number(rawMask);
      if (!isFinite(mask) || mask <= 0) continue;
      for (let k = 0; k < 4; k++) if ((Math.trunc(mask) & (1 << k)) !== 0) addSite(pid, siteKinds[k], p, first(p.nationId, p.nation_id, p.nation));
    }
    if (Array.isArray(sites)) {
      for (const s of sites.slice(0, 2048)) {
        if (!isObj(s)) continue;
        const pid = provOf(s);
        if (pid >= 0 && !coverage.has(pid)) setCoverage(pid, first(s.orbital_coverage, s.orbitalCoverage));
      }
    }

    const ov = {};
    if (o) {
      for (const [key, camel] of fields) {
        let v = first(o[key], o[camel]);
        if (v === undefined && payload !== o) v = first(payload[key], payload[camel]);
        if (v !== undefined && !isList(v)) v = undefined;
        if (v === undefined && provList.length) {
          let found = false;
          const arr = new Array(this.world ? this.world.provinces.length : 0).fill(NaN);
          for (let i = 0; i < Math.min(provList.length, 2048); i++) {
            const p = provList[i];
            if (!isObj(p)) continue;
            const pv = first(p[key], p[camel]);
            if (pv === undefined) continue;
            const pid = provOf(p, i);
            if (pid >= 0) { arr[pid] = num01(pv, NaN); found = true; }
          }
          if (found) v = arr;
        }
        if (v !== undefined) ov[key] = Array.from(v).slice(0, 2048).map((x) => num01(x, NaN));
      }
      if (ov.orbital_coverage) {
        const top = first(o.orbital_coverage, o.orbitalCoverage, payload !== o ? first(payload.orbital_coverage, payload.orbitalCoverage) : undefined);
        if (isList(top)) {
          for (let i = 0; i < Math.min(top.length, 2048); i++) setCoverage(this._p17Prov(i), top[i]);
        }
      }
    }

    const M = [];
    if (Array.isArray(missions)) {
      for (const c of missions.slice(0, 800)) {
        if (!isObj(c) || c.active === false) continue;
        const rawNation = first(c.nationId, c.nation_id, c.nation);
        let target;
        for (const k of ["targetProvId", "target_prov_id", "target_province", "targetProvince", "targetProv", "target_prov", "provId", "prov_id", "province_idx", "target"]) {
          if (c[k] !== undefined && c[k] !== null) { target = c[k]; break; }
        }
        const raw = first(c.kind, c.mission_kind, c.missionKind, c.type);
        const kind = kindOf(raw, missionKinds, { literacy: "literacy_campaign", grant: "open_science_grant", satellite: "orbital_satellite", orbital: "orbital_satellite", probe: "deep_space_probe", deep_space: "deep_space_probe" });
        let national = !!c.national || c.scope === "nation" || c.scope === "national";
        let t = this._p17Prov(target);
        if ((target === undefined || target === -1) && rawNation !== undefined && this.world) {
          const own = [];
          for (let i = 0; i < this.world.provinces.length; i++) if (String(this.world.provinces[i].realm) === String(rawNation)) own.push(i);
          const preferred = ["school_campus", "research_lab", "spaceport", "spaceport"][missionKinds.indexOf(kind)];
          const site = S.find((s) => s.kind === preferred && s.nationId !== null && String(s.nationId) === String(rawNation));
          if (site) { t = site.provId; national = true; }
          else if (own.length) {
            const cap = (this.world.cities || []).find((city) => city.capital && own.includes(city.province));
            t = cap ? cap.province : own[0];
            national = true;
          }
        }
        if (t < 0) continue;
        const mission = { nationId: this._p17Nation(rawNation, t), targetProvId: t, kind, progress: num01(first(c.progress, c.completion), 0.5) };
        if (national) mission.national = true;
        M.push(mission);
      }
    }

    const A = [];
    if (Array.isArray(arcs)) {
      for (const a of arcs.slice(0, 200)) {
        if (!a || typeof a !== "object") continue;
        let from, to;
        if (Array.isArray(a)) { from = this._p17Prov(a[0]); to = a.length > 1 ? this._p17Prov(a[1]) : from; }
        else {
          if (a.active === false) continue;
          const f = first(a.fromProvId, a.from_prov_id, a.fromProvince, a.from_province, a.fromProv, a.from_prov, a.from, a.source, a.start);
          const t = first(a.toProvId, a.to_prov_id, a.toProvince, a.to_province, a.toProv, a.to_prov, a.to, a.targetProvId, a.target_prov_id, a.target_province, a.target, a.end);
          if (f === undefined && t === undefined) { from = provOf(a); to = from; }
          else {
            from = f === undefined ? this._p17Prov(t) : this._p17Prov(f);
            to = t === undefined ? from : this._p17Prov(t);
          }
        }
        if (from < 0 || to < 0) continue;
        const intensity = Array.isArray(a) ? 0.8 : num01(first(a.intensity, a.coverage, a.orbital_coverage, a.orbitalCoverage), 0.8);
        A.push({ fromProvId: from, toProvId: to, intensity });
      }
    }

    this.scienceSites18 = S;
    this.scienceMissions18 = M;
    this.scienceArcs18 = A;
    if (!positional) this.scienceCoverage18 = Array.from(coverage, ([provId, c]) => ({ provId, coverage: c }));
    else if (!sites || (Array.isArray(sites) && sites.length === 0)) {
      if (M.length === 0 && A.length === 0) this.scienceCoverage18 = [];
    }
    this._p18Built = null;
    this._p18TexDirty = true;

    if (o) {
      const nested = first(o.overlayData, o.overlay_data, o.scienceOverlayData, o.science_overlay_data);
      if (isObj(nested)) this.setScienceOverlayData(nested);
      if (Object.keys(ov).length) this.setScienceOverlayData(ov);
    }
    return this;
  }

  getScienceData() {
    this._p18State();
    return {
      sites: this.scienceSites18.map((s) => ({ ...s })),
      activeMissions: this.scienceMissions18.map((c) => ({ ...c })),
      missions: this.scienceMissions18.map((c) => ({ ...c })),
      telemetryArcs: this.scienceArcs18.map((a) => ({ ...a })),
      provinces: this.scienceCoverage18.map((c) => ({ provId: c.provId, orbitalCoverage: c.coverage })),
      visible: !!this.scienceVisible18,
    };
  }

  getPhase18Stats() {
    this._p18State();
    const sk = { school_campus: 0, university: 0, research_lab: 0, spaceport: 0 };
    let activeLaunches = 0;
    for (const s of this.scienceSites18) { sk[s.kind]++; if (this._p18LaunchActive(s)) activeLaunches++; }
    const mk = { literacy_campaign: 0, open_science_grant: 0, orbital_satellite: 0, deep_space_probe: 0 };
    for (const c of this.scienceMissions18) mk[c.kind]++;
    const built = this._p18HasData() && this._p18Built === this.world && !!this.world;
    return {
      siteCount: this.scienceSites18.length,
      siteKinds: sk,
      activeLaunchCount: activeLaunches,
      missionCount: this.scienceMissions18.length,
      missionKinds: mk,
      coverageCount: this.scienceCoverage18.filter((c) => c.coverage >= 0.55).length,
      objectInstances: built && this.p18Mesh ? this.p18Mesh.instances : 0,
      arcVertices: built && this.p18Arcs ? this.p18Arcs.count : 0,
      arcCount: built ? this._p18Counts.arcs : 0,
      scienceVisible: !!this.scienceVisible18,
      overlay: this.overlay,
    };
  }

  /** Phase 18: { humanCapital|human_capital, researchOutput|research_output, orbitalCoverage|orbital_coverage }. null = Demo-Fallback. */
  setScienceOverlayData(data, values) {
    this._p18State();
    if (data === null) { this._p18OverlayData = {}; this._p18TexDirty = true; return this; }
    if (typeof data === "string" || typeof data === "number") {
      const mode = this._p13ResolveOverlay(data);
      if (mode !== "human_capital" && mode !== "research_output" && mode !== "orbital_coverage") return this;
      data = { [mode]: values === undefined ? null : values };
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) return this;
    for (const [key, camel] of [["human_capital", "humanCapital"], ["research_output", "researchOutput"], ["orbital_coverage", "orbitalCoverage"]]) {
      const v = data[camel] !== undefined ? data[camel] : data[key];
      if (v === undefined) continue;
      if (v === null) delete this._p18OverlayData[key];
      else if ((Array.isArray(v) || ArrayBuffer.isView(v)) && typeof v.length === "number") {
        this._p18OverlayData[key] = Array.from(v, (x) => x === null || x === undefined || x === "" || typeof x === "boolean" || typeof x === "object" ? NaN : +x);
      }
    }
    this._p18TexDirty = true;
    return this;
  }

  getScienceOverlayData() {
    this._p18State();
    if (!this.world) return null;
    return {
      humanCapital: Array.from(this._p18OverlayValues("human_capital")),
      researchOutput: Array.from(this._p18OverlayValues("research_output")),
      orbitalCoverage: Array.from(this._p18OverlayValues("orbital_coverage")),
    };
  }

  _p18OverlayValues(key) {
    this._p18State();
    const w = this.world;
    const P = Math.min(w.provinces.length, PROV_TEX_W);
    const camel = { human_capital: "humanCapital", research_output: "researchOutput", orbital_coverage: "orbitalCoverage" }[key];
    const ov = this._p18OverlayData[key];
    const vals = new Float32Array(P);
    const sites = new Map();
    for (const s of this.scienceSites18) { if (!sites.has(s.provId)) sites.set(s.provId, new Set()); sites.get(s.provId).add(s.kind); }
    const hsh = (i, s) => { const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };
    const explicit = new Uint8Array(P);
    let anyExplicit = false;
    for (let i = 0; i < P; i++) {
      const pr = w.provinces[i];
      let v;
      if (ov && ov[i] !== undefined && isFinite(ov[i])) v = ov[i];
      else {
        for (const k of [key, camel]) if (pr[k] !== undefined && pr[k] !== null && isFinite(+pr[k])) { v = +pr[k]; break; }
      }
      if (v !== undefined) {
        explicit[i] = 1; anyExplicit = true;
      } else {
        const cx = pr.centroid ? pr.centroid[0] : 0, cz = pr.centroid ? pr.centroid[1] : 0;
        const r = +(pr.realm ?? 0) || 0;
        const st = sites.get(i);
        if (key === "human_capital") {
          v = 0.5 + 0.38 * Math.sin(cx * 0.028 + cz * 0.021 + 0.3) + 0.16 * (hsh(r + 1, 2.3) - 0.5) + 0.10 * (hsh(i + 1, 6.1) - 0.5);
          if (st && (st.has("school_campus") || st.has("university"))) v += 0.22;
        } else if (key === "research_output") {
          v = 0.46 + 0.36 * Math.cos(cx * 0.033 - cz * 0.025 + 2.1) + 0.16 * (hsh(r + 1, 4.4) - 0.5) + 0.10 * (hsh(i + 1, 3.7) - 0.5);
          if (st && (st.has("research_lab") || st.has("university"))) v = Math.max(v, 0.88);
        } else {
          v = 0.48 + 0.38 * Math.sin(-cx * 0.024 + cz * 0.035 + 1.2) + 0.16 * (hsh(r + 1, 7.9) - 0.5) + 0.10 * (hsh(i + 1, 5.2) - 0.5);
          if (st && st.has("spaceport")) v = Math.max(v, 0.9);
        }
      }
      vals[i] = v;
    }
    if (anyExplicit) {
      for (let i = 0; i < P; i++) if (explicit[i] && vals[i] > 1.001) vals[i] /= 100;
    } else if (P > 1) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < P; i++) { mn = Math.min(mn, vals[i]); mx = Math.max(mx, vals[i]); }
      const span = mx - mn;
      for (let i = 0; i < P; i++) vals[i] = span > 1e-6 ? (vals[i] - mn) / span : 0.5;
    }
    for (let i = 0; i < P; i++) vals[i] = clamp(isFinite(vals[i]) ? vals[i] : 0.5, 0, 1);
    return vals;
  }

  _p18Upload() {
    this._p18State();
    const gl = this.gl;
    if (!this.texP18 || !gl.isTexture(this.texP18)) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PROV_TEX_W, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.texP18 = t;
      this._p18TexDirty = true;
    }
    if (!this._p18TexDirty) return;
    const data = new Uint8Array(PROV_TEX_W * 4);
    if (this.world) {
      const P = Math.min(this.world.provinces.length, PROV_TEX_W);
      const a = this._p18OverlayValues("human_capital"), b = this._p18OverlayValues("research_output"), c = this._p18OverlayValues("orbital_coverage");
      for (let i = 0; i < P; i++) {
        const o = i * 4;
        data[o] = Math.round(a[i] * 255); data[o + 1] = Math.round(b[i] * 255); data[o + 2] = Math.round(c[i] * 255); data[o + 3] = 255;
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texP18);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PROV_TEX_W, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this._p18TexDirty = false;
  }

  _p18BindTerrain(pr) {
    if (this._p18Disposed) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE13);
    this._p18Upload();
    gl.bindTexture(gl.TEXTURE_2D, this.texP18);
    if (pr.u.uP18) gl.uniform1i(pr.u.uP18, 13);
    gl.activeTexture(gl.TEXTURE0);
  }
  _buildScienceP18() {
    const gl = this.gl;
    if (!this.p18Mesh || !gl.isVertexArray(this.p18Mesh.vao)) {
      const start = this.resources.length;
      const d18 = meshP18Objects();
      this.p18Mesh = this._createInstancedMesh(d18);
      this.p18Mesh.solidCount = d18.solidCount;
      this.p18Mesh.buffers = this.resources.slice(start).filter((r) => r.type === "buffer").map((r) => r.obj);
    }
    const inst = [];
    const counts = { sites: 0, missions: 0, arcs: 0, launchBeams: 0 };
    const SK = { school_campus: 0, university: 1, research_lab: 2, spaceport: 3 };
    const MK = { literacy_campaign: 0, open_science_grant: 1, orbital_satellite: 2, deep_space_probe: 3 };
    const occupied = new Map();
    const legacy = new Map();
    const placements = [];
    const sitePos = new Map();

    // Eigener Aussenring; bestehende Marker der Phasen 13-17 werden gemieden
    const legacyOf = (pid, an) => {
      if (legacy.has(pid)) return legacy.get(pid);
      const base = (pid * 2.39996) % (Math.PI * 2);
      const pts = [[an.x, an.z]];
      const add = (r, a) => pts.push([an.x + Math.cos(base + a) * r, an.z + Math.sin(base + a) * r]);
      add(3.2, 0); add(4.2, Math.PI);
      add(4.6, Math.PI * 0.5); add(5.0, Math.PI * 1.6);
      for (const R of [4.6, 7.2]) for (let j = 0; j < 4; j++) add(R, Math.PI * 0.75 + (j - 1.5) * 0.62);
      const n15 = Math.max(1, (this.infoSites15 || []).filter((s) => s.provId === pid).length);
      for (let j = 0; j < n15; j++) add(6.4 + j * 3.2, -Math.PI * 0.15 + j * 0.9);
      add(5.6, Math.PI * 1.05);
      const n16 = Math.max(1, (this.healthSites16 || []).filter((s) => s.provId === pid).length);
      for (let j = 0; j < n16; j++) add(7.4 + j * 3.4, Math.PI * 0.72 + j * 0.8);
      add(5.2, Math.PI * 1.32);
      legacy.set(pid, pts);
      return pts;
    };
    // Tatsaechlich platzierte Justiz-Standorte (Phase 17), auch ueber Provinzgrenzen hinweg
    const justicePts = this._p17Placements || [];
    const allPlaced = [];
    const place = (pid, index, radius, angle) => {
      const an = this._provAnchor(pid);
      if (!an) return null;
      const base = (pid * 2.39996) % (Math.PI * 2);
      const old = legacyOf(pid, an);
      const used = occupied.get(pid) || [];
      const near = justicePts.filter((p) => Math.abs(p.x - an.x) < 75 && Math.abs(p.z - an.z) < 75);
      const nearbyScience = allPlaced.filter((p) => !used.includes(p) && Math.abs(p.x - an.x) < 60 && Math.abs(p.z - an.z) < 60);
      let best = null, bestScore = -Infinity;
      for (let ring = 0; ring < 4; ring++) {
        for (let k = 0; k < 24; k++) {
          const step = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2);
          const a = base + angle + step * Math.PI / 12;
          const r = [radius, radius + 6, radius - 5, radius + 12][ring];
          const x = an.x + Math.cos(a) * r, z = an.z + Math.sin(a) * r;
          const h = this.heightAt(x, z);
          if (Math.abs(x) > 124 || Math.abs(z) > 124 || h < SEA_Y + 0.02) continue;
          let dOld = Infinity, dUsed = Infinity;
          for (const p of old) dOld = Math.min(dOld, Math.hypot(x - p[0], z - p[1]));
          for (const p of near) dOld = Math.min(dOld, Math.hypot(x - p.x, z - p.z));
          for (const p of used) dUsed = Math.min(dUsed, Math.hypot(x - p.x, z - p.z));
          for (const p of nearbyScience) dUsed = Math.min(dUsed, Math.hypot(x - p.x, z - p.z));
          let dry = 0;
          for (const [dx, dz] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) if (this.heightAt(x + dx, z + dz) >= SEA_Y) dry++;
          const same = this.provinceAt(x, z) === pid;
          const relief = Math.abs(this.heightAt(x + 3, z) - this.heightAt(x - 3, z)) + Math.abs(this.heightAt(x, z + 3) - this.heightAt(x, z - 3));
          const score = (same ? 18 : 0) + Math.min(dOld, 16) * 2.5 + Math.min(dUsed, 14) * 3.5 - k * 0.3 - ring * 2 - relief * 1.5 - (4 - dry) * 12;
          if (score > bestScore) { bestScore = score; best = { x, z, y: h, ang: a }; }
        }
      }
      if (!best) {
        const a = base + angle;
        best = { x: an.x, z: an.z, y: Math.max(SEA_Y, this.heightAt(an.x, an.z)), ang: a };
        for (const r of [12, 9, 6, 3]) {
          let found = false;
          for (let k = 0; k < 12; k++) {
            const aa = a + k * Math.PI / 6, x = an.x + Math.cos(aa) * r, z = an.z + Math.sin(aa) * r;
            if (Math.abs(x) <= 124 && Math.abs(z) <= 124 && this.heightAt(x, z) >= SEA_Y + 0.02 && !used.some((p) => Math.hypot(x - p.x, z - p.z) < 4)) {
              best = { x, z, y: this.heightAt(x, z), ang: aa }; found = true; break;
            }
          }
          if (found) break;
        }
      }
      used.push(best); occupied.set(pid, used);
      // Auch andere Provinzen sollen diese Standorte meiden
      allPlaced.push(best);
      return best;
    };

    if (this.world) {
      const perProv = new Map();
      for (const s of this.scienceSites18) {
        const j = perProv.get(s.provId) ?? 0;
        perProv.set(s.provId, j + 1);
        const p = place(s.provId, j, 30, Math.PI * 0.15 + j * 1.57);
        if (!p) continue;
        const sc = 1.30 + 0.18 * (s.level - 1);
        let hi = p.y;
        for (const [dx, dz] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) hi = Math.max(hi, Math.max(SEA_Y, this.heightAt(p.x + dx * sc, p.z + dz * sc)));
        const y = Math.max(SEA_Y, (hi + p.y) * 0.5) + 0.08;
        const active = this._p18LaunchActive(s);
        if (active) counts.launchBeams++;
        let deep = 0;
        if (active && this.scienceMissions18.some((c) => c.kind === "deep_space_probe" && (c.targetProvId === s.provId || (c.national && String(c.nationId) === String(s.nationId))))) deep = 1;
        inst.push([p.x, y, p.z, -0.28, sc, sc, sc, SK[s.kind], s.level / 3, deep, s.provId * 0.53 + j, active ? 1 : 0]);
        counts.sites++;
        const pos = { provId: s.provId, kind: s.kind, x: p.x, y, z: p.z, scale: sc };
        placements.push(pos);
        if (!sitePos.has(s.provId + ":" + s.kind)) sitePos.set(s.provId + ":" + s.kind, pos);
      }
      const preferred = ["school_campus", "research_lab", "spaceport", "spaceport"];
      const missionProv = new Map();
      for (const c of this.scienceMissions18) {
        const j = missionProv.get(c.targetProvId) ?? 0;
        missionProv.set(c.targetProvId, j + 1);
        const k = MK[c.kind];
        let linked = sitePos.get(c.targetProvId + ":" + preferred[k]);
        if (!linked && k === 1) linked = sitePos.get(c.targetProvId + ":university");
        if (!linked && k === 0) linked = sitePos.get(c.targetProvId + ":university");
        let p = linked;
        if (!p) p = place(c.targetProvId, j, 30, Math.PI * 1.7 + j * 0.8);
        if (!p) continue;
        const sc = linked ? linked.scale * (1.0 + 0.12 * j) : 1.0;
        inst.push([p.x, p.y + 0.45 + j * 0.08, p.z, 0, sc, 1, sc, 10, c.progress, k, c.targetProvId * 0.8 + j, c.progress]);
        counts.missions++;
      }
    }
    this._p18Placements = placements;
    this._uploadInstances(this.p18Mesh, new Float32Array(inst.flat()));

    const out = [];
    const tri = (a, b, c) => { out.push(...a, ...b, ...c); };
    const endpoint = (pid) => {
      for (const k of ["spaceport", "research_lab", "university", "school_campus"]) {
        const p = sitePos.get(pid + ":" + k);
        if (p) return p;
      }
      return this._provAnchor(pid);
    };
    const addArc = (a, b, intensity, kind) => {
      if (!a || !b) return;
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
      if (!isFinite(len) || len < 1) return;
      const n = Math.max(16, Math.min(96, Math.ceil(len / 1.5)));
      const nx = -dz / len, nz = dx / len;
      const ay = Math.max(SEA_Y, this.heightAt(a.x, a.z)) + 5.0;
      const by = Math.max(SEA_Y, this.heightAt(b.x, b.z)) + 5.0;
      let maxH = Math.max(ay, by);
      for (let k = 0; k <= n; k++) { const t = k / n; maxH = Math.max(maxH, this.heightAt(a.x + dx * t, a.z + dz * t)); }
      const apex = maxH + 12 + Math.min(24, len * 0.22);
      const cy = 2 * apex - 0.5 * (ay + by);
      const rows = [];
      for (let k = 0; k <= n; k++) {
        const t = k / n, u = 1 - t;
        const bend = Math.sin(Math.PI * t) * Math.min(5, len * 0.08);
        const x = a.x + dx * t + nx * bend, z = a.z + dz * t + nz * bend;
        const y = Math.max(u * u * ay + 2 * u * t * cy + t * t * by, Math.max(SEA_Y, this.heightAt(x, z)) + 4.0);
        rows.push({ x, y, z, t });
      }
      const hw = 0.24 + 0.16 * intensity;
      const H = (r, side) => [r.x + nx * hw * side, r.y, r.z + nz * hw * side, side, r.t, intensity, kind];
      const V = (r, up) => [r.x, r.y + hw * up, r.z, up, r.t, intensity, kind];
      for (let k = 0; k < n; k++) {
        const L0 = H(rows[k], 1), R0 = H(rows[k], -1), L1 = H(rows[k + 1], 1), R1 = H(rows[k + 1], -1);
        tri(L0, R0, L1); tri(R0, R1, L1);
        const U0 = V(rows[k], 1), D0 = V(rows[k], -1), U1 = V(rows[k + 1], 1), D1 = V(rows[k + 1], -1);
        tri(U0, D0, U1); tri(D0, D1, U1);
      }
      counts.arcs++;
    };
    const localArc = (pid, intensity, kind) => {
      const p = endpoint(pid);
      if (!p) return;
      const a = (pid * 2.39996) % (Math.PI * 2);
      const dx = Math.cos(a) * 13, dz = Math.sin(a) * 13;
      addArc({ x: p.x - dx, z: p.z - dz }, { x: p.x + dx, z: p.z + dz }, intensity, kind);
    };

    if (this.world) {
      const pairs = new Set();
      const pairKey = (a, b) => a < b ? a + ":" + b : b + ":" + a;
      for (const a of this.scienceArcs18) {
        if (a.fromProvId === a.toProvId) localArc(a.fromProvId, a.intensity, 0);
        else {
          const key = pairKey(a.fromProvId, a.toProvId);
          if (pairs.has(key)) continue;
          pairs.add(key);
          addArc(endpoint(a.fromProvId), endpoint(a.toProvId), a.intensity, 0);
        }
      }
      // Automatische Telemetrie: hoechste Abdeckung zuerst, begrenzte Anzahl gegen Karten-Unruhe
      const high = this.scienceCoverage18.filter((c) => c.coverage >= 0.55 && this._provAnchor(c.provId))
        .sort((a, b) => b.coverage - a.coverage || a.provId - b.provId).slice(0, 16);
      if (high.length === 1) localArc(high[0].provId, high[0].coverage, 0);
      for (let i = 1; i < high.length; i++) {
        const c = high[i], p = endpoint(c.provId);
        let best = -1, bd = Infinity;
        for (let j = 0; j < i; j++) {
          const q = endpoint(high[j].provId);
          if (!p || !q) continue;
          const d = Math.hypot(p.x - q.x, p.z - q.z);
          if (d < bd) { bd = d; best = j; }
        }
        if (best < 0) continue;
        const other = high[best];
        const key = pairKey(c.provId, other.provId);
        if (pairs.has(key)) continue;
        pairs.add(key);
        addArc(endpoint(other.provId), p, Math.min(c.coverage, other.coverage), 0);
      }
    }
    this._p18Counts = counts;
    const verts = new Float32Array(out);
    let rb = this.p18Arcs;
    if (verts.length || rb) {
      if (!rb || !gl.isVertexArray(rb.vao)) {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const buf = this._buffer(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
        gl.bindVertexArray(null);
        rb = this.p18Arcs = { vao, buf, count: 0 };
      } else {
        gl.bindBuffer(gl.ARRAY_BUFFER, rb.buf);
        gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      }
      rb.count = verts.length / 7;
    }
    this._p18Built = this.world;
  }

  _drawPhase18(L) {
    this._p18State();
    const res = { draws: 0, tris: 0, inst: 0 };
    const any = this._p18HasData();
    if (this._p18Disposed || !this.scienceVisible18 || !any || !this.world) return res;
    if (this._p18Built !== this.world) this._buildScienceP18();
    const gl = this.gl;
    const mood = this.lightingMood;
    const m = this.p18Mesh;
    if (m && m.instances > 0) {
      const cp = this.prog.p18obj;
      gl.useProgram(cp.p);
      gl.uniformMatrix4fv(cp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform3fv(cp.u.uSunDir, L.sunDir ?? this._p13SunDir ?? [0.4, 0.8, 0.3]);
      gl.uniform3fv(cp.u.uSunColor, L.sun);
      gl.uniform3fv(cp.u.uSkyColor, L.sky);
      gl.uniform3fv(cp.u.uGroundColor, L.ground);
      gl.uniform3fv(cp.u.uFogColor, L.fog);
      gl.uniform1f(cp.u.uFogDensity, L.fogDensity);
      gl.uniform3fv(cp.u.uCamPos, this.camera.eye);
      gl.uniform1f(cp.u.uTime, this.animTime);
      gl.uniform1f(cp.u.uGlow, mood === "dusk" ? 1.0 : mood === "golden" ? 0.5 : 0.0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(m.vao);
      // Zwei Bereiche: zuerst undurchsichtige Gebaeude, danach transparente Effekte
      if (m.solidCount > 0) {
        gl.drawElementsInstanced(gl.TRIANGLES, m.solidCount, gl.UNSIGNED_SHORT, 0, m.instances);
        res.draws++; res.tris += m.solidCount / 3 * m.instances;
      }
      gl.depthMask(false);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count - m.solidCount, gl.UNSIGNED_SHORT, m.solidCount * 2, m.instances);
      res.draws++; res.tris += (m.count - m.solidCount) / 3 * m.instances;
      gl.depthMask(true);
      res.inst += m.instances;
      gl.disable(gl.BLEND);
    }
    const rb = this.p18Arcs;
    if (rb && rb.count > 0) {
      const sp = this.prog.p18arc;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(sp.p);
      gl.uniformMatrix4fv(sp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform1f(sp.u.uTime, this.animTime);
      gl.bindVertexArray(rb.vao);
      gl.drawArrays(gl.TRIANGLES, 0, rb.count);
      res.draws++; res.tris += rb.count / 3;
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    return res;
  }

  _disposePhase18() {
    const gl = this.gl;
    this._p18Disposed = true;
    if (!this._p18Ready) return;
    if (this.p18Mesh) {
      if (this.p18Mesh.vao) gl.deleteVertexArray(this.p18Mesh.vao);
      for (const b of this.p18Mesh.buffers || []) gl.deleteBuffer(b);
    }
    if (this.p18Arcs) {
      if (this.p18Arcs.vao) gl.deleteVertexArray(this.p18Arcs.vao);
      if (this.p18Arcs.buf) gl.deleteBuffer(this.p18Arcs.buf);
    }
    if (this.texP18) gl.deleteTexture(this.texP18);
    this.p18Mesh = null;
    this.p18Arcs = null;
    this.texP18 = null;
    this._p18Built = null;
    this._p18Counts = { sites: 0, missions: 0, arcs: 0, launchBeams: 0 };
  }


  // ================================================================ Phase 19: einheitliche Siedlungen & Zoom-LOD
  getZoomLodBand() {
    const raw = this.camera ? +this.camera.dist : 160;
    const dist = Number.isFinite(raw) ? raw : 160;
    const band = dist >= 135 ? "overview" : dist >= 55 ? "regional" : "closeup";
    const t = clamp((135 - dist) / (135 - 38), 0, 1);
    return { band, dist, detailFactor: t * t * (3 - 2 * t) };
  }

  setSettlementLodMode(mode) {
    if (mode === "auto" || mode === "overview" || mode === "detailed") this._settlementLodMode = mode;
    return this;
  }

  getSettlementLodMode() { return this._settlementLodMode || "auto"; }

  _p19Lod() {
    const z = this.getZoomLodBand();
    const mode = this.getSettlementLodMode();
    if (mode === "overview") return { ...z, detailFactor: 0, regional: 0, close: 0 };
    if (mode === "detailed") return { ...z, detailFactor: 1, regional: 1, close: 1 };
    const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    return {
      ...z,
      regional: 1 - sm(108, 135, z.dist),
      close: 1 - sm(40, 55, z.dist),
    };
  }

  setDemographicCities(cities) {
    return this.setDemographicState(cities);
  }

  _p19Resolve() {
    const w = this.world;
    if (!w) return [];
    const cities = w.cities || [];
    const p8 = this.cityTiers || [];
    const p12 = this.demographicsVisible === false ? [] : (this.demographicCities12 || []);
    const globalEp = this.getEpochIndex();
    const byProv = new Map();
    for (const c of cities) {
      const pid = c.province ?? c.provinceId ?? c.provId;
      if (pid !== undefined && pid !== null && !byProv.has(+pid)) byProv.set(+pid, c);
    }
    const out = [];
    const used = new Set();
    const fallbackTier = (c) => {
      const pop = Number(c.population) || 0;
      if (c.capital || pop >= 20000) return 3;
      if (pop >= 9500) return 2;
      if (pop >= 6000) return 1;
      return 0;
    };
    const add = (pid, x, z, tier, epoch, source, color = null, util = 0) => {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      if (pid >= 0 && used.has(pid)) return;
      if (out.some((s) => Math.hypot(s.x - x, s.z - z) < 3.0)) return;
      if (pid >= 0) used.add(pid);
      const base = byProv.get(pid);
      const realmId = base ? base.realm : (w.provinces[pid] ? w.provinces[pid].realm : -1);
      const realm = w.realms && w.realms[realmId];
      out.push({
        provinceId: pid, x, z, tier: clamp(Math.round(tier), 0, 3),
        epoch: clamp(epoch, 0, 3), source, util,
        color: color || (realm ? rgbArrToFloat(realm.color) : [0.7, 0.3, 0.2]),
        name: base ? base.name : (w.provinces[pid] ? w.provinces[pid].name : ""),
      });
    };
    for (const c of p8) {
      const ep = this._p19TierEpoch === this.epoch ? c.epoch : globalEp;
      add(c.provinceId, +c.x, +c.z, c.tier, ep, "cityTiers", c.nationColor, c.industrialUtilization || 0);
    }
    for (const c of p12) {
      const pid = c.provId;
      if (used.has(pid)) continue;
      if (c.cityTier === 0 && !byProv.has(pid)) continue;
      const an = this._provAnchor(pid);
      if (an) add(pid, an.x, an.z, Math.min(3, c.cityTier), globalEp, "demographics", c.nationColor);
    }
    for (const c of cities) {
      const raw = c.province ?? c.provinceId ?? c.provId;
      const pid = raw === undefined || raw === null ? this.provinceAt(c.x, c.z) : +raw;
      if (pid >= 0 && used.has(pid)) {
        // Weitere, räumlich getrennte Weltstädte derselben Provinz nur ohne explizite Stufenvorgabe erhalten.
        const existing = out.find((s) => s.provinceId === pid);
        if (!existing || existing.source !== "population") continue;
        if (out.some((s) => s.provinceId === pid && Math.hypot(s.x - c.x, s.z - c.z) < 8)) continue;
        const before = out.length;
        add(-1, +c.x, +c.z, fallbackTier(c), globalEp, "population");
        if (out.length > before) out[out.length - 1].provinceId = pid;
        continue;
      }
      add(pid, +c.x, +c.z, fallbackTier(c), globalEp, "population");
    }
    return out;
  }

  _p19Init() {
    const gl = this.gl;
    if (this._p19 && this._p19.gl === gl) return this._p19;
    const defs = p19BuildMeshes();
    const meshes = {};
    const start = this.resources.length;
    for (const [k, d] of Object.entries(defs)) {
      const m = this._createInstancedMesh(d);
      m.hx = d.hx; m.hz = d.hz; m.top = d.top;
      meshes[k] = m;
    }
    const prog = program(gl, P19_SETTLEMENT_VS, P19_SETTLEMENT_FS, "p19settlement");
    this.prog.p19settlement = prog;
    this._p19 = {
      gl, meshes, prog,
      buffers: this.resources.slice(start).filter((r) => r.type === "buffer").map((r) => r.obj),
      dirty: true, settlements: [], items: {}, smoke: [], uploadKey: "", active: 0, culled: 0,
    };
    return this._p19;
  }

  _p19Build() {
    const P = this._p19Init();
    const w = this.world;
    const settlements = this._p19Resolve();
    const items = {};
    for (const k of Object.keys(P.meshes)) items[k] = [];
    const smoke = [];
    if (!w) return;

    // Räumlicher Index für Strassen, Flüsse und Hafenanlagen
    const grid = new Map();
    const cellSize = 8;
    const keyOf = (i, j) => i + "," + j;
    const addSegment = (a, b, width) => {
      if (!a || !b) return;
      const ax = +a[0], az = +a[1];
      const bx = +b[0], bz = +b[1];
      if (![ax, az, bx, bz].every(Number.isFinite)) return;
      const seg = { ax, az, bx, bz, width };
      const i0 = Math.floor((Math.min(ax, bx) - width) / cellSize), i1 = Math.floor((Math.max(ax, bx) + width) / cellSize);
      const j0 = Math.floor((Math.min(az, bz) - width) / cellSize), j1 = Math.floor((Math.max(az, bz) + width) / cellSize);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const k = keyOf(i, j);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(seg);
      }
    };
    const addLine = (pts, width) => {
      if (!Array.isArray(pts)) return;
      for (let i = 1; i < pts.length; i++) addSegment(pts[i - 1], pts[i], width);
    };
    for (const r of w.roads || []) addLine(r.points, 0.32);
    for (const r of w.rivers || []) addLine(Array.isArray(r) ? r : r.points, 0.65);
    for (const r of w.landRoutes || []) addLine(r.points, 0.40);
    for (const p of w.ports || []) {
      const c = (w.cities || [])[p.city];
      if (c) addSegment([c.x, c.z], [p.x, p.z], 0.45);
      addSegment([p.x, p.z], [p.endX ?? p.x + (p.dx || 0) * (p.length || 1), p.endZ ?? p.z + (p.dz || 0) * (p.length || 1)], 0.9);
    }

    const obstacle = (x, z, radius) => {
      const seen = new Set();
      const i0 = Math.floor((x - radius) / cellSize), i1 = Math.floor((x + radius) / cellSize);
      const j0 = Math.floor((z - radius) / cellSize), j1 = Math.floor((z + radius) / cellSize);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const list = grid.get(keyOf(i, j));
        if (!list) continue;
        for (const s of list) {
          if (seen.has(s)) continue;
          seen.add(s);
          const dx = s.bx - s.ax, dz = s.bz - s.az;
          const ll = dx * dx + dz * dz;
          const t = ll > 0 ? clamp(((x - s.ax) * dx + (z - s.az) * dz) / ll, 0, 1) : 0;
          if (Math.hypot(x - (s.ax + dx * t), z - (s.az + dz * t)) < radius + s.width) return true;
        }
      }
      return false;
    };

    const roofs = [
      [[0.76, 0.35, 0.20], [0.83, 0.44, 0.25], [0.69, 0.31, 0.20], [0.80, 0.50, 0.29]],
      [[0.57, 0.29, 0.20], [0.68, 0.39, 0.23], [0.45, 0.30, 0.27], [0.64, 0.46, 0.27]],
      [[0.31, 0.33, 0.36], [0.43, 0.32, 0.29], [0.28, 0.36, 0.39], [0.48, 0.38, 0.31]],
      [[0.34, 0.47, 0.56], [0.43, 0.53, 0.57], [0.52, 0.45, 0.38], [0.30, 0.41, 0.50]],
    ];
    const warm = [[0.76, 0.39, 0.22], [0.83, 0.49, 0.27], [0.67, 0.34, 0.23], [0.78, 0.55, 0.31]];
    const nominal = [2.65, 3.75, 5.65, 6.65];

    // Küsten- und Hanglagen: Siedlung bei Bedarf leicht auf flacheres Land verschieben.
    for (const s of settlements) {
      const R = nominal[s.tier] * 0.85;
      const score = (x, z) => {
        let v = 0;
        if (this.heightAt(x, z) < 0.12) v -= 30;
        for (const f of [0.4, 0.75, 1.0]) {
          for (let k = 0; k < 12; k++) {
            const a = k / 12 * Math.PI * 2;
            const px = x + Math.cos(a) * R * f, pz = z + Math.sin(a) * R * f;
            const h = this.heightAt(px, pz);
            if (h < 0.12) { v -= 3; continue; }
            const slope = Math.abs(this.heightAt(px + 0.6, pz) - this.heightAt(px - 0.6, pz))
              + Math.abs(this.heightAt(px, pz + 0.6) - this.heightAt(px, pz - 0.6));
            v -= Math.min(3, Math.max(0, slope - 0.65) * 1.4);
          }
        }
        return v;
      };
      const initial = score(s.x, s.z);
      if (initial > -12) continue;
      let best = initial, bx = s.x, bz = s.z;
      for (const d of [1.5, 3.0, 4.5, 6.0]) {
        for (let k = 0; k < 16; k++) {
          const a = k / 16 * Math.PI * 2;
          const x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
          const pid = this.provinceAt(x, z);
          if (pid < 0 || (s.provinceId >= 0 && pid !== s.provinceId)) continue;
          // Keine Verlagerung auf Berghänge: nahe am ursprünglichen Ortsniveau bleiben.
          if (this.heightAt(x, z) > Math.max(0, this.heightAt(s.x, s.z)) + 3.5) continue;
          if (settlements.some((o) => o !== s && Math.hypot(o.x - x, o.z - z) < Math.min(8, Math.hypot(o.x - s.x, o.z - s.z)))) continue;
          let v = score(x, z) - d * 1.6 - Math.max(0, this.heightAt(x, z) - this.heightAt(s.x, s.z)) * 3.0;
          for (const o of settlements) {
            if (o === s) continue;
            const need = nominal[s.tier] + nominal[o.tier] + 0.6;
            const dist = Math.hypot(o.x - x, o.z - z);
            if (dist < need) v -= (need - dist) * 8;
          }
          if (v > best + 2) { best = v; bx = x; bz = z; }
        }
      }
      s.anchorX = s.x; s.anchorZ = s.z;
      s.x = bx; s.z = bz;
    }

    // Benachbarte Siedlungen teilen sich den verfügbaren Raum.
    for (let i = 0; i < settlements.length; i++) {
      const s = settlements[i];
      let scale = 1;
      for (let j = 0; j < settlements.length; j++) {
        if (i === j) continue;
        const o = settlements[j];
        const d = Math.hypot(s.x - o.x, s.z - o.z);
        const sum = nominal[s.tier] + nominal[o.tier];
        if (d < sum + 0.6) scale = Math.min(scale, Math.max(0.35, (d - 0.6) / sum));
      }
      s.scale = scale;
    }

    const overlap = (a, b, gap = 0.12) => {
      const dx = b.x - a.x, dz = b.z - a.z;
      const axes = [a.ux, a.uz, b.ux, b.uz];
      for (const ax of axes) {
        const ra = a.hx * Math.abs(a.ux[0] * ax[0] + a.ux[1] * ax[1]) + a.hz * Math.abs(a.uz[0] * ax[0] + a.uz[1] * ax[1]);
        const rb = b.hx * Math.abs(b.ux[0] * ax[0] + b.ux[1] * ax[1]) + b.hz * Math.abs(b.uz[0] * ax[0] + b.uz[1] * ax[1]);
        if (Math.abs(dx * ax[0] + dz * ax[1]) >= ra + rb + gap) return false;
      }
      return true;
    };

    for (let si = 0; si < settlements.length; si++) {
      const s = settlements[si];
      const e = s.epoch, tier = s.tier, S = s.scale;
      const rng = this._rngFactory(19001 + Math.round(s.x * 31) * 17 + Math.round(s.z * 37) * 13 + si * 7);
      const occupied = [];
      s.footprints = occupied;
      const meta = e + tier * 4;
      const baseAngle = 0.20 + rng() * 0.45;
      const K = (name) => e + "_" + name;

      // Tangentiale Ausrichtung: lokale X-Achse folgt dem Kreis.
      const tangent = (a) => Math.atan2(-Math.cos(a), -Math.sin(a));

      const put = (name, lx, lz, rot, sx, sy, sz, lod, opts = {}) => {
        const m = P.meshes[name];
        const x = s.x + lx * S, z = s.z + lz * S;
        sx *= S; sy *= S; sz *= S;
        const c = Math.cos(rot), sn = Math.sin(rot);
        const fp = {
          x, z, hx: m.hx * sx, hz: m.hz * sz,
          ux: [c, -sn], uz: [sn, c], kind: name, lod,
        };
        const centerH = this.heightAt(x, z);
        const corners = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([u, v]) =>
          this.heightAt(x + fp.ux[0] * fp.hx * u + fp.uz[0] * fp.hz * v, z + fp.ux[1] * fp.hx * u + fp.uz[1] * fp.hz * v));
        const lo = Math.min(centerH, ...corners), hi = Math.max(centerH, ...corners);
        if (!opts.center) {
          if (lo < 0.08) return null;
          if (hi - lo > (opts.ground ? 2.4 : 2.8) * Math.max(0.65, S)) return null;
          if (!opts.ground) {
            if (occupied.some((o) => overlap(fp, o, 0.12 * S))) return null;
            const testR = opts.wall ? Math.min(fp.hx, fp.hz) + 0.05 : Math.max(fp.hx, fp.hz) * 0.82;
            if (opts.wall) {
              for (const u of [-0.65, 0, 0.65]) {
                if (obstacle(x + fp.ux[0] * fp.hx * u, z + fp.ux[1] * fp.hx * u, testR)) return null;
              }
            } else if (obstacle(x, z, testR)) return null;
          }
        } else if (centerH < -0.1) return null;

        let y = Math.max(0, centerH);
        if (opts.ground) y = Math.max(0, centerH) + 0.025;
        else if (!opts.center) y = Math.max(0, centerH * 0.35 + hi * 0.65);
        const palette = tier === 0 ? warm : roofs[e];
        const col = palette[Math.floor(rng() * palette.length)];
        const row = [x, y, z, rot, sx, sy, sz, lod, col[0], col[1], col[2], meta];
        items[name].push(row);
        if (!opts.ground) occupied.push(fp);
        return { x, y, z, row };
      };

      const addSmoke = (placed, lx, ly, lz, count = 3, size = 0.16) => {
        if (!placed) return;
        const r = placed.row, c = Math.cos(r[3]), sn = Math.sin(r[3]);
        const x = r[0] + c * lx * r[4] + sn * lz * r[6];
        const z = r[2] - sn * lx * r[4] + c * lz * r[6];
        const y = r[1] + ly * r[5];
        for (let k = 0; k < count; k++) {
          const seed = rng();
          smoke.push([x, y, z, 0, size * S, size * S, size * S, 4, k / count, seed, 0, meta]);
        }
      };

      // Ringplätze mit Ausweichwinkeln an Strassen, Flüssen und Küsten.
      const ring = (name, n, radius, lodFn, sizeFn, offset = 0, opts = {}) => {
        const result = [];
        for (let k = 0; k < n; k++) {
          const a0 = baseAngle + offset + k / n * Math.PI * 2;
          const sz0 = sizeFn(k);
          let placed = null;
          const tries = [0, 0.16, -0.16, 0.32, -0.32, 0.50, -0.50, 0.72, -0.72];
          // Falls der ursprüngliche Ringplatz nicht bebaubar ist, den restlichen Kreis absuchen.
          for (let k2 = 2; k2 <= 12; k2++) {
            tries.push(k2 * Math.PI / 12, -k2 * Math.PI / 12);
          }
          for (const da of tries) {
            const a = a0 + da * Math.min(1, 8 / n);
            for (const dr of [0, 0.22, -0.18]) {
              const r = radius + dr;
              let rot = tangent(a);
              // Fassade (+Z) zum Zentrum richten.
              const fx = -Math.cos(a), fz = -Math.sin(a);
              const c = Math.cos(rot), sn = Math.sin(rot);
              if (sn * fx + c * fz < 0) rot += Math.PI;
              if (opts.grid) rot = Math.round(rot / (Math.PI / 2)) * (Math.PI / 2);
              placed = put(name, Math.cos(a) * r, Math.sin(a) * r, rot, sz0[0], sz0[1], sz0[2], lodFn(k));
              if (placed) break;
            }
            if (placed) break;
          }
          result.push(placed);
        }
        return result;
      };

      const plaza = (r, lod = 1) => put("plaza", 0, 0, 0, r, 1, r, lod, { center: true, ground: true });

      if (tier === 0) {
        plaza(0.88, 1);
        put("fountain", 0, 0, baseAngle, 0.85, 0.85, 0.85, 2, { center: true });
        const n = si % 3 === 0 ? 3 : 4;
        const houses = ring(K("cottage"), n, n === 3 ? 1.38 : 1.48,
          (k) => k === 0 ? 3 : 1,
          (k) => { const v = 0.88 + (k % 3) * 0.07; return [v, 0.85 + (k % 2) * 0.10, v]; });
        houses.forEach((h, k) => { if (h && k < 2) addSmoke(h, 0.265, 1.12, -0.115, 3, 0.13); });
        ring("tree", 3, 2.30, () => 2, () => [0.85, 0.85, 0.85], 0.55);
        ring("props", 2, 0.72, () => 2, () => [0.65, 0.65, 0.65], Math.PI / n);
      } else if (tier === 1) {
        plaza(1.45, 1);
        const center = put(K("town"), 0, 0, 0, 1, 1, 1, 0, { center: true });
        const n = 6 + (si % 3);
        const houses = ring(K("house"), n, n === 8 ? 2.65 : 2.48,
          (k) => k === 0 || k === Math.floor(n / 2) ? 0 : 1,
          (k) => [1.0, 0.94 + (k % 3) * 0.06, 1.0]);
        addSmoke(houses[1], -0.26, e === 1 ? 1.83 : e === 2 ? 1.88 : 1.30, -0.14, 3, 0.14);
        ring("tree", 4, 3.40, () => 2, () => [0.8, 0.8, 0.8], 0.3);
        ring(e >= 2 ? "lamp" : "props", 4, 1.40, () => 2, () => [0.75, 0.75, 0.75], Math.PI / 4);
        if (center && e === 2) addSmoke(center, 0.55, 1.55, 0, 2, 0.13);
      } else {
        const metro = tier === 3;
        plaza(metro ? 2.15 : 1.75, 0);
        const center = put(K(metro ? "metro" : "city"), 0, 0, 0, 1, 1, 1, 0, { center: true });

        let innerR, outerR;
        if (!metro) {
          innerR = 2.65;
          outerR = 4.65;
          const inner = ring(K("house"), 8, innerR,
            (k) => k % 2 === 0 ? 0 : 1,
            (k) => [1.08, 1.05 + (k % 2) * 0.10, 1.08], 0, { grid: e === 3 });
          ring(K("cottage"), 8, outerR,
            (k) => k % 4 === 3 ? 2 : 1,
            (k) => [0.95, 0.95, 0.95], Math.PI / 8);
          addSmoke(inner[0], -0.26, e === 1 ? 1.83 : e === 2 ? 1.88 : 1.30, -0.14, 3, 0.15);
        } else {
          innerR = 3.25;
          outerR = 5.35;
          const inner = ring(K("block"), 6, innerR,
            () => 0,
            (k) => [1.12, e === 3 ? 1.05 + (k % 3) * 0.16 : 1.0 + (k % 2) * 0.10, 1.12],
            0, { grid: e === 3 });
          ring(K("house"), 10, outerR,
            (k) => k % 5 === 0 ? 0 : 1,
            (k) => [1.0, 0.78 + (k % 2) * 0.08, 1.0], Math.PI / 10, { grid: e === 3 });
          ring(K("cottage"), 5, 6.25, () => 2, () => [0.72, 0.72, 0.72], 0.18);
          if (e < 3) addSmoke(inner[1], 0.32, e === 2 ? 2.65 : 2.0, -0.20, 3, 0.16);
        }

        const enclosure = metro ? 4.30 : 3.65;
        if (e < 2) {
          const n = metro ? 24 : 20;
          const len = 2 * Math.PI * enclosure / n;
          for (let k = 0; k < n; k++) {
            if (k % 5 === 0) continue; // Tore und Durchgänge
            const a = baseAngle + (k + 0.5) / n * Math.PI * 2;
            put("wall", Math.cos(a) * enclosure, Math.sin(a) * enclosure, tangent(a),
              len * 0.88, 0.38, 0.20, 1, { wall: true });
          }
          for (let k = 0; k < n; k += 5) {
            const a = baseAngle + (k + 0.08) / n * Math.PI * 2;
            put("gate", Math.cos(a) * enclosure, Math.sin(a) * enclosure, tangent(a),
              0.65, 0.85, 0.65, metro ? 1 : 2);
          }
        } else {
          const n = metro ? 12 : 10;
          for (let k = 0; k < n; k++) {
            const a = baseAngle + (k + 0.5) / n * Math.PI * 2;
            const len = 2 * Math.PI * enclosure / n;
            put("boulevard", Math.cos(a) * enclosure, Math.sin(a) * enclosure, tangent(a),
              len * 0.94, 1, 0.48, 1, { ground: true });
            if (k % 2 === 0) {
              const rr = enclosure + 0.02;
              put("tree", Math.cos(a) * rr, Math.sin(a) * rr, 0, 0.62, 0.72, 0.62, 2);
            } else {
              put("lamp", Math.cos(a) * enclosure, Math.sin(a) * enclosure, 0, 0.85, 0.85, 0.85, 2);
            }
          }
        }
        if (metro && e === 2) {
          addSmoke(center, 1.30, 3.82, -0.72, 4, 0.20 + s.util * 0.08);
          addSmoke(center, 1.30, 3.82, 0.72, 4, 0.20 + s.util * 0.08);
        } else if (metro && e < 2 && s.util > 0.35) {
          addSmoke(center, -0.8, 2.5, 0, 2, 0.14);
        }
        s.radius = (metro ? 6.65 : 5.35) * S;
      }
      if (!s.radius) s.radius = nominal[tier] * S;
    }

    P.settlements = settlements;
    P.items = items;
    P.smoke = smoke;
    P.dirty = false;
    P.world = w;
    P.epoch = this.epoch;
    P.uploadKey = "";
    this.monumentCounts = { antiquity: 0, medieval: 0, industrial: 0, modern: 0 };
    for (const s of settlements) if (s.tier >= 2 && this.monumentsEnabled) this.monumentCounts[EPOCH_IDS[s.epoch]]++;
  }

  _p19Ensure() {
    if (!this.world || this._p19Disposed || this.contextLost) return null;
    const P = this._p19Init();
    const demVis = this.demographicsVisible !== false;
    if (P.dirty || P.world !== this.world || P.epoch !== this.epoch || P.demVis !== demVis) {
      this._p19Build();
      P.demVis = demVis;
    }
    const lod = this._p19Lod();
    const key = (lod.regional > 0 ? "1" : "0") + (lod.close > 0 ? "1" : "0");
    if (P.uploadKey !== key) {
      let active = 0, culled = 0;
      const visible = (r) => {
        const l = r[7];
        if (l === 1) return lod.regional > 0;
        if (l === 2 || l === 4) return lod.close > 0;
        return true;
      };
      for (const [name, m] of Object.entries(P.meshes)) {
        const src = name === "smoke" ? P.smoke : P.items[name];
        const arr = [];
        for (const r of src) {
          if (visible(r)) { for (let k = 0; k < 12; k++) arr.push(r[k]); active++; }
          else culled++;
        }
        this._uploadInstances(m, new Float32Array(arr));
      }
      P.active = active; P.culled = culled; P.uploadKey = key;
      this.p8SmokeCount = P.meshes.smoke.instances;
    }
    return P;
  }

  getSettlementVisualSummary() {
    const P = this._p19Ensure();
    const lod = this._p19Lod();
    const byTier = [0, 0, 0, 0];
    if (P) for (const s of P.settlements) byTier[s.tier]++;
    return {
      mode: this.getSettlementLodMode(),
      lodBand: lod.band,
      detailFactor: lod.detailFactor,
      total: byTier.reduce((a, b) => a + b, 0),
      byTier,
      activeInstances: P ? P.active : 0,
      culledDetailInstances: P ? P.culled : 0,
    };
  }

  _drawSettlementsP19(L, sunDir, overlayIdx) {
    const res = { draws: 0, tris: 0, inst: 0 };
    const P = this._p19Ensure();
    if (!P) return res;
    const gl = this.gl, pr = P.prog, lod = this._p19Lod();
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uViewProj, false, this.camera.viewProj);
    gl.uniform1f(pr.u.uTime, this.animTime);
    gl.uniform3f(pr.u.uLod, lod.regional, lod.close, lod.detailFactor);
    gl.uniform3fv(pr.u.uSunDir, sunDir);
    gl.uniform3fv(pr.u.uSunColor, L.sun);
    gl.uniform3fv(pr.u.uSkyColor, L.sky);
    gl.uniform3fv(pr.u.uGroundColor, L.ground);
    gl.uniform3fv(pr.u.uFogColor, L.fog);
    gl.uniform1f(pr.u.uFogDensity, L.fogDensity);
    gl.uniform3fv(pr.u.uCamPos, this.camera.eye);
    gl.uniform1f(pr.u.uCityGlow, L.glow || 0);
    gl.uniform1i(pr.u.uOverlay, overlayIdx);
    const draw = (m) => {
      if (!m || !m.instances) return;
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, m.instances);
      res.draws++; res.tris += m.triangles * m.instances; res.inst += m.instances;
    };
    for (const [name, m] of Object.entries(P.meshes)) if (name !== "smoke") draw(m);
    if (P.meshes.smoke.instances) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      draw(P.meshes.smoke);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    gl.useProgram(this.prog.inst.p);
    return res;
  }

  _disposeSettlementsP19() {
    const P = this._p19;
    if (P) {
      const gl = this.gl;
      for (const m of Object.values(P.meshes)) if (m.vao) gl.deleteVertexArray(m.vao);
      for (const b of P.buffers) gl.deleteBuffer(b);
      if (P.prog) gl.deleteProgram(P.prog.p);
      const removed = new Set(P.buffers);
      this.resources = this.resources.filter((r) => !removed.has(r.obj));
    }
    this._p19 = null;
    this._p19Disposed = true;
  }


  // ================================================================ Phase 20: ruhige Atlas-Aesthetik & kontextabhaengige Kartenebenen
  _p20State() {
    if (this._p20Ready) return;
    this._p20Ready = true;
    this._p20Preset = "atlas";
    this._p20Visibility = { settlements: true, armies: true, tradeRoutes: true, borders: true, thematicProps: "auto", bars: false };
    this._p20Count = { settlement: 0, banners: 0, thematic: 0, nonSettlement: 0, bars: 0, layers: [] };
  }

  _p20Vis() { this._p20State(); return this._p20Visibility; }

  _p20BannerScale() {
    const d = this.camera && Number.isFinite(this.camera.dist) ? this.camera.dist : 160;
    return 0.58 * clamp(d / 160, 0.75, 1.35);
  }

  /** Phase 11..18, die zum aktiven Overlay gehoert, sonst null. */
  _p20OverlayPhase() {
    const o = this.overlay;
    if (o === "finance" || o === "maritime_trade" || o === "tech_level") return 11;
    if (o === "urbanization" || o === "social_unrest" || o === "migration") return 12;
    if (o === "energy_balance" || o === "emissions" || o === "grid_stress") return 13;
    if (o === "hazard_risk" || o === "disaster_damage" || o === "resilience_index") return 14;
    if (o === "public_trust" || o === "info_security" || o === "media_reach") return 15;
    if (o === "health_index" || o === "epidemic_risk" || o === "care_capacity") return 16;
    if (o === "rule_of_law" || o === "crime_rate" || o === "corruption_index") return 17;
    if (o === "human_capital" || o === "research_output" || o === "orbital_coverage") return 18;
    return null;
  }

  _p20ThematicVisible(phase) {
    const mode = this._p20Vis().thematicProps;
    if (mode === "on") return true;
    if (mode === "off") return false;
    return this._p20OverlayPhase() === phase;
  }

  /** partial: { settlements?, armies?, tradeRoutes?, borders?, thematicProps?: "auto"|"on"|"off", bars? } */
  setMapLayerVisibility(partial) {
    this._p20State();
    if (partial && typeof partial === "object") {
      for (const k of ["settlements", "armies", "tradeRoutes", "borders", "bars"]) {
        if (partial[k] !== undefined) this._p20Visibility[k] = !!partial[k];
      }
      if (partial.thematicProps === "auto" || partial.thematicProps === "on" || partial.thematicProps === "off") this._p20Visibility.thematicProps = partial.thematicProps;
    }
    const same = (p) => Object.keys(p).every((k) => p[k] === this._p20Visibility[k]);
    this._p20Preset = same(P20_PRESETS.atlas) ? "atlas" : same(P20_PRESETS.detailed) ? "detailed" : "custom";
    return this;
  }

  getMapLayerVisibility() { this._p20State(); return { ...this._p20Visibility }; }

  /** "atlas" (Standard) oder "detailed". Unbekannte Namen werden ignoriert. */
  applyMapVisualPreset(preset) {
    this._p20State();
    const p = P20_PRESETS[preset];
    if (!p) return this;
    this._p20Visibility = { ...p };
    this._p20Preset = preset;
    return this;
  }

  getMapVisualPreset() { this._p20State(); return this._p20Preset; }

  getPhase19Stats() {
    const s = this.getSettlementVisualSummary();
    return { phase: 19, ...s, lod: this.getZoomLodBand() };
  }

  getPhase20Stats() {
    this._p20State();
    const c = this._p20Count;
    return {
      preset: this._p20Preset,
      visibility: { ...this._p20Visibility },
      activeOverlay: this.overlay,
      visibleThematicLayers: c.layers.slice(),
      settlementInstances: c.settlement,
      armyBannerInstances: c.banners,
      thematicPropInstances: c.thematic,
      totalNonSettlementInstances: c.nonSettlement,
      bannerScale: this._p20BannerScale(),
      barInstances: c.bars,
      barsDrawn: c.bars > 0,
      dist: this.camera ? this.camera.dist : null,
      lodBand: this.getZoomLodBand().band,
    };
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    const gl = this.gl;
    for (const r of this.resources) if (r.type === "buffer") gl.deleteBuffer(r.obj);
    if (this.tex) for (const t of Object.values(this.tex)) gl.deleteTexture(t);
    for (const p of Object.values(this.prog)) gl.deleteProgram(p.p);
    // Phase 5: Strategie-Layer-VAOs freigeben (Puffer liegen in this.resources)
    for (const rb of Object.values(this.strat || {})) if (rb && rb.vao) gl.deleteVertexArray(rb.vao);
    this.strat = {};
    this._p5 = null;
    this._disposePhase6();
    this._disposePhase7();
    this._disposePhase8();
    this._disposePhase9();
    this._disposePhase10();
    this._disposePhase11();
    this._disposePhase12();
    this._disposePhase13();
    this._disposePhase14();
    this._disposePhase15();
    this._disposePhase16();
    this._disposePhase17();
    this._disposePhase18();
    this._disposeSettlementsP19();
    // Instanz-Mesh-VAOs (Phase 1-3) freigeben
    for (const m of Object.values(this.meshes || {})) if (m && m.vao) gl.deleteVertexArray(m.vao);
    for (const rb of Object.values(this.ribbons || {})) if (rb && rb.vao) gl.deleteVertexArray(rb.vao);
    if (this.fxVAO) gl.deleteVertexArray(this.fxVAO);
    if (this.terrainVAO) gl.deleteVertexArray(this.terrainVAO);
    if (this.oceanVAO) gl.deleteVertexArray(this.oceanVAO);
    if (this.cloudVAO) gl.deleteVertexArray(this.cloudVAO);
    this.meshes = {};
  }
}

// ============================ Phase 7: 3D-Monumente ============================
function p7Dome(m, cx, cz, r, y, h, seg, part) {
  // Kuppel aus horizontalen Ringen (Radius folgt Halbkugelprofil), klare Silhouette ohne Spiralmuster
  const rings = 7;
  const prof = (t) => [Math.cos(t * Math.PI / 2), Math.sin(t * Math.PI / 2)];
  for (let j = 0; j < rings; j++) {
    const [r0, h0] = prof(j / rings), [r1, h1] = prof((j + 1) / rings);
    const y0 = y + h0 * h, y1 = y + h1 * h;
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2, am = (a0 + a1) / 2;
      const n = [Math.cos(am), 0.6, Math.sin(am)];
      const A = [cx + Math.cos(a0) * r * r0, y0, cz + Math.sin(a0) * r * r0], B = [cx + Math.cos(a1) * r * r0, y0, cz + Math.sin(a1) * r * r0];
      const C = [cx + Math.cos(a1) * r * r1, y1, cz + Math.sin(a1) * r * r1], D = [cx + Math.cos(a0) * r * r1, y1, cz + Math.sin(a0) * r * r1];
      if (r1 < 1e-4) m.tri(A, B, [cx, y1, cz], n, part);
      else m.quad(A, B, C, D, n, part);
    }
  }
}
function meshP7Library() {
  // Kuppel-Bibliothek: Stufenbasis, Kolonnade, Gebaelk, Tambour, grosse Kuppel mit Laterne
  const m = new MeshBuilder();
  m.box(-1.25, -0.1, -1.05, 1.25, 0.10, 1.05, 5);
  m.box(-1.12, 0.10, -0.92, 1.12, 0.24, 0.92, 5);
  m.box(-0.98, 0.24, -0.78, 0.98, 0.36, 0.78, 0);
  for (let k = 0; k < 8; k++) {
    const x = -0.84 + k * 0.24;
    m.cylinder(x, 0.66, 0.065, 0.36, 1.12, 7, 4);
    m.cylinder(x, -0.66, 0.065, 0.36, 1.12, 7, 4);
  }
  for (const x of [-0.86, 0.86]) for (const z of [-0.3, 0.0, 0.3]) m.cylinder(x, z, 0.065, 0.36, 1.12, 7, 4);
  m.box(-0.62, 0.36, -0.5, 0.62, 1.05, 0.5, 0); // Cella
  m.box(-1.0, 1.12, -0.8, 1.0, 1.30, 0.8, 0);   // Gebaelk
  m.gableRoof(-1.0, 1.0, 0.42, 0.8, 1.30, 0.22, 1);
  m.cylinder(0, 0, 0.62, 1.30, 1.62, 16, 0);
  p7Dome(m, 0, 0, 0.66, 1.62, 0.62, 16, 7);
  m.cylinder(0, 0, 0.14, 2.20, 2.40, 8, 7);
  m.cylinder(0, 0, 0.05, 2.40, 2.62, 6, 2);
  return m.data();
}
function meshP7Harbor() {
  // Grosser Hafen: Mole/Pier, gestufter monumentaler Leuchtturm, Leuchtfeuer
  const m = new MeshBuilder();
  m.box(-0.42, -0.25, -0.6, 0.42, 0.12, 2.3, 5);
  m.box(-0.5, 0.12, 2.1, 0.5, 0.3, 2.35, 5);
  m.cylinder(0, 0, 0.78, 0.0, 0.26, 12, 5);
  m.cylinder(0, 0, 0.62, 0.26, 0.46, 12, 5);
  m.cylinder(0, 0, 0.46, 0.46, 1.55, 12, 4);
  m.cylinder(0, 0, 0.40, 1.55, 1.70, 12, 2);
  m.cylinder(0, 0, 0.34, 1.70, 2.55, 12, 4);
  m.cylinder(0, 0, 0.30, 2.55, 2.68, 12, 2);
  m.cylinder(0, 0, 0.25, 2.68, 3.25, 12, 0);
  m.cylinder(0, 0, 0.36, 3.25, 3.36, 12, 5);
  m.cylinder(0, 0, 0.26, 3.36, 3.78, 8, 7);   // Laterne
  m.cylinder(0, 0, 0.34, 3.78, 3.88, 8, 2);
  m.pyramid(-0.32, 0.32, -0.32, 0.32, 3.88, 0.42, 1);
  // Molenfeuer am Pierende
  m.cylinder(0, 2.0, 0.13, 0.12, 0.75, 8, 4);
  m.cylinder(0, 2.0, 0.10, 0.75, 0.92, 6, 7);
  return m.data();
}
function meshP7Citadel() {
  // Zitadelle: Ringmauer mit Zinnen, hoher Bergfried, vier Eckbastionen
  const m = new MeshBuilder();
  const W = 1.15;
  m.box(-W, -0.1, -W, W, 0.85, -W + 0.22, 5);
  m.box(-W, -0.1, W - 0.22, W, 0.85, W, 5);
  m.box(-W, -0.1, -W, -W + 0.22, 0.85, W, 5);
  m.box(W - 0.22, -0.1, -W, W, 0.85, W, 5);
  for (let k = 0; k < 6; k++) {
    const t = -W + 0.36 + k * 0.33;
    for (const s of [-1, 1]) {
      m.box(t, 0.85, s * W - 0.11, t + 0.17, 1.05, s * W + 0.11, 5);
      m.box(s * W - 0.11, 0.85, t, s * W + 0.11, 1.05, t + 0.17, 5);
    }
  }
  for (const [x, z] of [[-W, -W], [W, -W], [-W, W], [W, W]]) {
    m.cylinder(x, z, 0.36, -0.1, 1.55, 10, 5);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2;
      m.box(x + Math.cos(a) * 0.30 - 0.07, 1.55, z + Math.sin(a) * 0.30 - 0.07, x + Math.cos(a) * 0.30 + 0.07, 1.75, z + Math.sin(a) * 0.30 + 0.07, 5);
    }
    m.cylinder(x, z, 0.30, 1.55, 1.62, 10, 5);
    m.pyramid(-0.34 + x, 0.34 + x, -0.34 + z, 0.34 + z, 1.62, 0.42, 1);
  }
  m.box(-0.52, 0, -0.52, 0.52, 2.45, 0.52, 5);
  m.box(-0.62, 2.45, -0.62, 0.62, 2.66, 0.62, 5);
  for (let k = 0; k < 4; k++) {
    const t = -0.62 + k * 0.34;
    m.box(t, 2.66, -0.62, t + 0.18, 2.88, -0.50, 5);
    m.box(t, 2.66, 0.50, t + 0.18, 2.88, 0.62, 5);
    m.box(-0.62, 2.66, t, -0.50, 2.88, t + 0.18, 5);
    m.box(0.50, 2.66, t, 0.62, 2.88, t + 0.18, 5);
  }
  m.pyramid(-0.6, 0.6, -0.6, 0.6, 2.66, 0.7, 1);
  m.box(0.02, 3.3, 0.0, 0.05, 3.95, 0.03, 3);
  m.quad([0.05, 3.62, 0.015], [0.62, 3.66, 0.015], [0.62, 3.92, 0.015], [0.05, 3.94, 0.015], [0, 0, 1], 6);
  return m.data();
}
function meshP7Power() {
  // Industriekraftwerk: monumentale Turbinenhalle mit Sheddach und zwei Kuehl-/Rauchtuerme
  const m = new MeshBuilder();
  m.box(-1.35, -0.1, -0.95, 1.35, 0.08, 0.95, 5);
  m.box(-1.2, 0.08, -0.55, 0.55, 1.05, 0.75, 0);
  for (let k = 0; k < 4; k++) {
    const x0 = -1.2 + k * 0.4375, x1 = x0 + 0.4375;
    m.quad([x1, 1.05, -0.55], [x1, 1.05, 0.75], [x0 + 0.1, 1.38, 0.75], [x0 + 0.1, 1.38, -0.55], [0.7, 0.7, 0], 2);
    m.quad([x0, 1.05, 0.75], [x0, 1.05, -0.55], [x0 + 0.1, 1.38, -0.55], [x0 + 0.1, 1.38, 0.75], [-1, 0.2, 0], 3);
  }
  m.box(-1.2, 0.35, 0.75, 0.55, 0.75, 0.78, 3); // Fensterband
  for (const x of [0.82, 1.2]) {
    m.cylinder(x, -0.35, 0.27, 0.0, 0.5, 12, 5);
    // hyperbolischer Turm grob: unten weit, Taille, oben etwas weiter
    m.cylinder(x, -0.35, 0.25, 0.5, 1.3, 12, 4);
    m.cylinder(x, -0.35, 0.19, 1.3, 2.1, 12, 4);
    m.cylinder(x, -0.35, 0.21, 2.1, 2.75, 12, 4);
    m.cylinder(x, -0.35, 0.23, 2.75, 2.88, 12, 2);
  }
  m.box(-0.3, 1.38, -0.1, -0.05, 1.5, 0.15, 7);
  return m.data();
}
function meshP7Scaffold() {
  // Baugeruest: Holzstaender, Querriegel, Plattformen um das Monument
  const m = new MeshBuilder();
  const R = 1.42, H = 2.75;
  const posts = [];
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + Math.PI / 8; posts.push([Math.cos(a) * R, Math.sin(a) * R]); }
  for (const [x, z] of posts) m.box(x - 0.06, -0.05, z - 0.06, x + 0.06, H, z + 0.06, 3);
  for (const y of [0.85, 1.7, 2.62]) {
    for (let k = 0; k < 8; k++) {
      const [x0, z0] = posts[k], [x1, z1] = posts[(k + 1) % 8];
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), nx = -dz / l * 0.035, nz = dx / l * 0.035;
      m.quad([x0 + nx, y, z0 + nz], [x1 + nx, y, z1 + nz], [x1 + nx, y + 0.07, z1 + nz], [x0 + nx, y + 0.07, z0 + nz], [nx, 0, nz], 3);
      m.quad([x1 - nx, y, z1 - nz], [x0 - nx, y, z0 - nz], [x0 - nx, y + 0.07, z0 - nz], [x1 - nx, y + 0.07, z1 - nz], [-nx, 0, -nz], 3);
      m.quad([x0 - nx, y + 0.07, z0 - nz], [x1 - nx, y + 0.07, z1 - nz], [x1 + nx, y + 0.07, z1 + nz], [x0 + nx, y + 0.07, z0 + nz], [0, 1, 0], 3);
    }
  }
  return m.data();
}

export { VSCALE };

// ============================ Phase 8: Siedlungen, Fahrzeuge, Knoten ============================
function meshP8Cottage() { const m = new MeshBuilder(); m.box(-0.45, 0, -0.4, 0.45, 0.7, 0.4, 0); m.gableRoof(-0.52, 0.52, -0.46, 0.46, 0.7, 0.45, 6); return m.data(); }
function meshP8Block() { const m = new MeshBuilder(); m.box(-0.5, 0, -0.45, 0.5, 2.0, 0.45, 0); m.box(-0.54, 2.0, -0.49, 0.54, 2.18, 0.49, 6); return m.data(); }
function meshP8Tower() { const m = new MeshBuilder(); m.box(-0.7, 0, -0.6, 0.7, 1.0, 0.6, 0); m.gableRoof(-0.76, 0.76, -0.66, 0.66, 1.0, 0.4, 6); m.box(-0.22, 1.0, -0.22, 0.22, 2.9, 0.22, 0); m.pyramid(-0.28, 0.28, -0.28, 0.28, 2.9, 0.8, 6); return m.data(); }
function meshP8Hall() { const m = new MeshBuilder(); m.box(-0.9, 0, -0.6, 0.9, 1.3, 0.6, 0); m.gableRoof(-0.98, 0.98, -0.68, 0.68, 1.3, 0.55, 6); m.box(-0.25, 1.3, -0.25, 0.25, 3.2, 0.25, 0); m.pyramid(-0.32, 0.32, -0.32, 0.32, 3.2, 0.7, 2); return m.data(); }
function meshP8Works() {
  const m = new MeshBuilder();
  m.box(-1.1, 0, -0.7, 1.1, 1.1, 0.7, 0);
  // Saegezahndach
  for (let k = 0; k < 3; k++) { const x0 = -1.1 + k * 0.733; m.quad([x0, 1.1, 0.7], [x0 + 0.733, 1.1, 0.7], [x0 + 0.733, 1.6, 0.7], [x0, 1.1, 0.7], [0, 0, 1], 6); }
  m.box(-1.1, 1.1, -0.7, 1.1, 1.2, 0.7, 6);
  m.cylinder(0.6, -0.6, 0.2, 1.0, 3.0, 8, 5);
  m.cylinder(-0.2, -0.6, 0.16, 1.0, 2.5, 8, 5);
  return m.data();
}
function meshP8Vehicle() { const m = new MeshBuilder(); m.box(-0.35, 0, -0.6, 0.35, 0.45, 0.6, 6); m.box(-0.3, 0.45, -0.55, 0.3, 0.7, -0.1, 2); return m.data(); }
function meshP8Hub() { const m = new MeshBuilder(); m.cylinder(0, 0, 0.7, 0, 0.25, 10, 6); m.cylinder(0, 0, 0.28, 0.25, 1.0, 8, 2); return m.data(); }
function meshP8Smoke() { const m = new MeshBuilder(); p7Dome(m, 0, 0, 0.6, -0.3, 0.6, 7, 6); p7Dome(m, 0, 0, 0.6, -0.3, -0.6, 7, 6); return m.data(); }

// ============================ Phase 9: Garnisons-Standarten ============================
function meshP9Standard() {
  // Sockel, Mast, Querholz und wehende Standarte (part 6 = Instanzfarbe), goldene Spitze
  const m = new MeshBuilder();
  m.cylinder(0, 0, 0.75, 0.0, 0.22, 10, 5);
  m.cylinder(0, 0, 0.10, 0.2, 4.3, 6, 3);
  m.box(-0.08, 3.95, -0.06, 1.75, 4.08, 0.06, 3);
  m.quad([0.06, 2.55, 0.03], [1.65, 2.55, 0.03], [1.65, 3.95, 0.03], [0.06, 3.95, 0.03], [0, 0, 1], 6);
  m.quad([0.06, 3.95, -0.03], [1.65, 3.95, -0.03], [1.65, 2.55, -0.03], [0.06, 2.55, -0.03], [0, 0, -1], 6);
  m.tri([1.65, 2.55, 0.03], [1.65, 3.95, 0.03], [2.15, 3.25, 0.03], [0, 0, 1], 6);
  m.tri([1.65, 3.95, -0.03], [1.65, 2.55, -0.03], [2.15, 3.25, -0.03], [0, 0, -1], 6);
  m.cylinder(0, 0, 0.17, 4.3, 4.62, 6, 2);
  return { vertices: new Float32Array(m.v), indices: new Uint16Array(m.i) };
}
function meshP9Bar() {
  // flaches, doppelseitiges Balken-Quad (x -0.5..0.5, y -0.5..0.5), part 6 = Instanzfarbe
  const m = new MeshBuilder();
  m.quad([-0.5, -0.5, 0.02], [0.5, -0.5, 0.02], [0.5, 0.5, 0.02], [-0.5, 0.5, 0.02], [0, 0, 1], 6);
  m.quad([-0.5, 0.5, -0.02], [0.5, 0.5, -0.02], [0.5, -0.5, -0.02], [-0.5, -0.5, -0.02], [0, 0, -1], 6);
  return { vertices: new Float32Array(m.v), indices: new Uint16Array(m.i) };
}

// Phase 10: Tastatur-Navigation (WASD/Pfeile/Q/E) gilt als Nutzer-Interaktion
function keys0(k) {
  return !!(k.KeyA || k.KeyS || k.KeyD || k.ArrowUp || k.ArrowDown || k.ArrowLeft || k.ArrowRight || k.KeyQ || k.KeyE);
}

// ============================ Phase 11: Leuchtturm-Pylone & Blockade-Warnring ============================
function meshP11Lighthouse() {
  const m = new MeshBuilder();
  m.cylinder(0, 0, 1.25, 0.0, 0.34, 10, 5);          // Kaimauer-Sockel (Stein)
  m.box(-0.26, 0.12, 0.9, 0.26, 0.36, 2.3, 3);       // Landungssteg
  m.cylinder(0, 0, 0.52, 0.34, 1.25, 8, 4);          // Turm unten (hell)
  m.cylinder(0, 0, 0.46, 1.25, 1.75, 8, 6);          // Band in Reichs-/Hafenfarbe
  m.cylinder(0, 0, 0.40, 1.75, 2.75, 8, 4);          // Turm oben
  m.cylinder(0, 0, 0.36, 2.75, 3.35, 8, 2);          // Laterne (leuchtet golden)
  m.cylinder(0, 0, 0.52, 3.35, 3.52, 8, 1);          // Dachrand
  m.cylinder(0, 0, 0.06, 3.52, 3.95, 6, 1);          // Spitze
  return m.data();
}
function meshP11Ring() {
  const m = new MeshBuilder();
  const seg = 32, r0 = 1.9, r1 = 2.6;
  for (let k = 0; k < seg; k++) {
    const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
    const p = (r, a) => [Math.cos(a) * r, 0.02, Math.sin(a) * r];
    m.quad(p(r0, a0), p(r1, a0), p(r1, a1), p(r0, a1), [0, 1, 0], 6);
    m.quad(p(r0, a1), p(r1, a1), p(r1, a0), p(r0, a0), [0, -1, 0], 6);
  }
  return m.data();
}

// ============================ Phase 12: Stadtcluster-Quader & Stressring ============================
function meshP12Building() {
  const m = new MeshBuilder();
  const x0 = -0.5, x1 = 0.5, z0 = -0.5, z1 = 0.5, y0 = 0.0, y1 = 1.0;
  m.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], 0);
  m.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], 0);
  m.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], 0);
  m.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], 0);
  m.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], 1);
  return m.data();
}
function meshP12Ring() {
  const m = new MeshBuilder();
  const seg = 40, r0 = 2.15, r1 = 2.6;
  for (let k = 0; k < seg; k++) {
    const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
    const p = (r, a) => [Math.cos(a) * r, 0.0, Math.sin(a) * r];
    m.quad(p(r0, a0), p(r1, a0), p(r1, a1), p(r0, a1), [0, 1, 0], 2);
    m.quad(p(r0, a1), p(r1, a1), p(r1, a0), p(r0, a0), [0, -1, 0], 2);
  }
  return m.data();
}

// ============================ Phase 13: Kraftwerke, Megaprojekte, Ringe, Masten ============================
function p13Lathe(m, cx, cz, prof, seg, part, capTop = false) {
  // prof: [[r, y], ...] von unten nach oben
  for (let j = 0; j < prof.length - 1; j++) {
    const [r0, y0] = prof[j], [r1, y1] = prof[j + 1];
    const dr = r1 - r0, dy = y1 - y0;
    const nl = Math.hypot(dy, dr) || 1;
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2, am = (a0 + a1) * 0.5;
      const n = [Math.cos(am) * dy / nl, -dr / nl, Math.sin(am) * dy / nl];
      const A = [cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0], B = [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0];
      const C = [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1], D = [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1];
      if (r0 < 1e-4) m.tri(A, C, D, n, part);
      else if (r1 < 1e-4) m.tri(A, B, C, n, part);
      else m.quad(A, B, C, D, n, part);
    }
  }
  if (capTop) {
    const [r, y] = prof[prof.length - 1];
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
      m.tri([cx, y, cz], [cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r], [cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r], [0, 1, 0], part);
    }
  }
}
function p13Ring(m, r0, r1, seg, part) {
  for (let k = 0; k < seg; k++) {
    const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
    const p = (r, a) => [Math.cos(a) * r, 0.0, Math.sin(a) * r];
    m.quad(p(r0, a0), p(r1, a0), p(r1, a1), p(r0, a1), [0, 1, 0], part);
    m.quad(p(r0, a1), p(r1, a1), p(r1, a0), p(r0, a0), [0, -1, 0], part);
  }
}
function meshP13Objects() {
  const m = new MeshBuilder();
  // ---- 0x Kohle: Grundplatte, Kesselhaus mit Satteldach, dunkler Schlot mit gluehender Krone
  m.box(-1.5, -0.1, -1.3, 1.5, 0.12, 1.3, 0);
  m.box(-1.3, 0.12, -0.9, 0.35, 1.5, 0.9, 1);
  m.gableRoof(-1.3, 0.35, -0.9, 0.9, 1.5, 0.55, 1);
  p13Lathe(m, 0.95, 0.1, [[0.34, 0.12], [0.27, 2.2], [0.24, 3.9], [0.30, 4.1]], 10, 2);
  p13Lathe(m, 0.95, 0.1, [[0.30, 4.1], [0.22, 4.35], [0.0, 4.4]], 10, 3);
  // ---- 1x Wasserkraft: breite blaugruene Staumauer, Seitenpfeiler, Wasserbecken
  m.box(-2.2, -0.1, -0.45, 2.2, 1.9, 0.35, 11);
  m.box(-2.3, 1.9, -0.55, 2.3, 2.15, 0.45, 10);
  m.box(-2.6, -0.1, -0.7, -2.15, 2.5, 0.7, 10);
  m.box(2.15, -0.1, -0.7, 2.6, 2.5, 0.7, 10);
  m.box(-2.15, 1.55, -1.6, 2.15, 1.62, -0.45, 12);
  m.box(-0.5, 0.0, 0.35, 0.5, 0.7, 1.1, 10);
  // ---- 2x Wind/Solar: weisser Turm, Gondel, 3 Fluegel (Teil 23 dreht), Solarfelder
  p13Lathe(m, 0, 0, [[0.26, -0.1], [0.17, 2.4], [0.13, 4.6]], 8, 20);
  m.box(-0.22, 4.45, -0.25, 0.22, 4.85, 0.75, 22);
  for (let b = 0; b < 3; b++) {
    const a = b / 3 * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const P = (u, v) => [u * ca - v * sa, 4.65 + u * sa + v * ca, 0.78];
    const w0 = 0.20, w1 = 0.06, L0 = 0.25, L1 = 2.3;
    const A = P(-w0, L0), B = P(w0, L0), C = P(w1, L1), D = P(-w1, L1);
    m.quad(A, B, C, D, [0, 0, 1], 23);
    m.quad(D, C, B, A, [0, 0, -1], 23);
  }
  for (const sx of [-1.35, 1.35]) {
    m.box(sx - 0.75, 0.25, -1.5, sx + 0.75, 0.38, -0.35, 24);
    m.box(sx - 0.06, -0.05, -1.0, sx + 0.06, 0.3, -0.85, 21);
  }
  // ---- 3x Oel/Gas: metallischer Tank mit Dach, Fackelschlot mit oranger Flamme
  m.box(-1.6, -0.1, -1.2, 1.6, 0.1, 1.2, 32);
  p13Lathe(m, -0.45, 0, [[1.05, 0.1], [1.05, 1.7]], 14, 30, false);
  p13Lathe(m, -0.45, 0, [[1.07, 1.7], [0.6, 2.05], [0.0, 2.2]], 14, 31);
  p13Lathe(m, 1.05, 0.3, [[0.16, 0.1], [0.12, 3.3]], 8, 32);
  p13Lathe(m, 1.05, 0.3, [[0.22, 3.3], [0.16, 3.8], [0.0, 4.6]], 8, 33);
  m.box(0.55, 0.1, -1.0, 1.5, 0.55, -0.55, 31);
  // ---- 4x Kernkraft: ausgestellter Kuehlturm mit cyanfarbenem Kern, Reaktorhalle
  const cool = [];
  for (let j = 0; j <= 8; j++) {
    const t = j / 8;
    const r = 1.15 - 0.62 * Math.sin(t * Math.PI * 0.62) + 0.30 * t * t * t;
    cool.push([r, 0.1 + t * 3.6]);
  }
  p13Lathe(m, -0.35, 0, cool, 16, 41);
  const top = cool[cool.length - 1];
  p13Lathe(m, -0.35, 0, [[top[0] * 0.92, top[1] - 0.02], [top[0] * 0.55, top[1] - 0.25], [0.0, top[1] - 0.35]], 16, 42);
  p13Lathe(m, 1.35, 0.2, [[0.62, 0.0], [0.62, 1.0]], 12, 40);
  p13Lathe(m, 1.35, 0.2, [[0.64, 1.0], [0.0, 1.6]], 12, 40);
  m.box(-1.7, -0.1, -1.4, 2.1, 0.08, 1.3, 40);
  // ---- 50 Blackout-Warnring, 52 Fortschrittsring, 51 Mast
  p13Ring(m, 2.3, 2.95, 44, 50);
  p13Ring(m, 3.3, 4.1, 56, 52);
  m.box(-0.10, 0, -0.10, 0.10, 5.2, 0.10, 51);
  m.box(-1.25, 4.2, -0.08, 1.25, 4.36, 0.08, 51);
  m.box(-0.9, 4.75, -0.07, 0.9, 4.89, 0.07, 51);
  m.box(-0.45, 0, -0.45, 0.45, 0.25, 0.45, 51);
  // ---- 6x Nationales Verbundnetz: Umspannwerk, zwei Gittermasten, Leiterschiene
  m.box(-2.4, -0.1, -1.8, 2.4, 0.12, 1.8, 60);
  m.box(-1.6, 0.12, -0.6, 0.2, 1.3, 0.8, 60);
  for (const sx of [-1.9, 1.7]) {
    m.box(sx - 0.14, 0.12, -0.14, sx + 0.14, 5.6, 0.14, 61);
    m.box(sx - 1.1, 4.4, -0.1, sx + 1.1, 4.58, 0.1, 61);
    m.box(sx - 0.8, 5.1, -0.09, sx + 0.8, 5.26, 0.09, 61);
  }
  m.box(-1.9, 4.9, -0.06, 1.7, 5.02, 0.06, 62);
  for (const sx of [-0.9, 0.1, 1.0]) m.cylinder(sx, -1.2, 0.28, 0.12, 1.0, 8, 62);
  // ---- 7x Grossstaudamm: monumentale gebogene Mauer, Stausee, Ueberlauf
  m.box(-3.6, -0.1, -0.6, 3.6, 3.4, 0.5, 70);
  m.box(-3.8, 3.4, -0.75, 3.8, 3.75, 0.65, 72);
  m.box(-4.1, -0.1, -0.9, -3.5, 4.2, 0.9, 70);
  m.box(3.5, -0.1, -0.9, 4.1, 4.2, 0.9, 70);
  m.box(-3.5, 2.9, -2.8, 3.5, 3.0, -0.6, 71);
  m.box(-0.9, 0.0, 0.5, 0.9, 1.6, 1.3, 72);
  // ---- 8x Tiefsee-Hub: lange Kaimauer, Container, zwei Portalkrane
  m.box(-3.8, -0.3, -1.2, 3.8, 0.35, 1.6, 80);
  for (let k = 0; k < 5; k++) m.box(-3.4 + k * 1.0, 0.35, -0.9, -2.6 + k * 1.0, 0.95 + (k % 2) * 0.5, -0.2, 82);
  for (const sx of [-2.0, 1.6]) {
    m.box(sx - 0.12, 0.35, 0.2, sx + 0.12, 4.4, 0.44, 81);
    m.box(sx + 1.0, 0.35, 0.2, sx + 1.24, 4.4, 0.44, 81);
    m.box(sx - 0.3, 4.4, 0.1, sx + 1.45, 4.75, 0.55, 81);
    m.box(sx - 0.2, 4.2, 1.2, sx + 1.35, 4.45, 2.6, 81);
  }
  // ---- 9x Fusionslabor: Sockel, Kuppel, leuchtender Torusring, Lichtsaeule
  m.cylinder(0, 0, 2.6, -0.1, 0.5, 20, 90);
  p7Dome(m, 0, 0, 1.9, 0.5, 1.9, 20, 91);
  for (let k = 0; k < 28; k++) {
    const a0 = k / 28 * Math.PI * 2, a1 = (k + 1) / 28 * Math.PI * 2;
    const rr = 2.25, tr = 0.22;
    const q = (a, u) => [Math.cos(a) * (rr + Math.cos(u) * tr), 0.9 + Math.sin(u) * tr, Math.sin(a) * (rr + Math.cos(u) * tr)];
    for (let j = 0; j < 6; j++) {
      const u0 = j / 6 * Math.PI * 2, u1 = (j + 1) / 6 * Math.PI * 2;
      m.quad(q(a0, u0), q(a1, u0), q(a1, u1), q(a0, u1), [0, 1, 0], 92);
    }
  }
  m.cylinder(0, 0, 0.28, 2.4, 5.4, 8, 93);
  p13Lathe(m, 0, 0, [[0.45, 5.4], [0.0, 6.1]], 8, 93);
  return m.data();
}

// ============================ Phase 14: Katastrophenherde, Zivilschutz-Marker, Rettungs-Leuchtfeuer ============================
function p14Lathe(m, cx, cz, prof, seg, part) {
  for (let j = 0; j < prof.length - 1; j++) {
    const [r0, y0] = prof[j], [r1, y1] = prof[j + 1];
    const dr = r1 - r0, dy = y1 - y0;
    const nl = Math.hypot(dy, dr) || 1;
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2, am = (a0 + a1) * 0.5;
      const n = [Math.cos(am) * dy / nl, -dr / nl, Math.sin(am) * dy / nl];
      const A = [cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0], B = [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0];
      const C = [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1], D = [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1];
      if (r0 < 1e-4) m.tri(A, C, D, n, part);
      else if (r1 < 1e-4) m.tri(A, B, C, n, part);
      else { m.quad(A, B, C, D, n, part); m.quad(D, C, B, A, [-n[0], -n[1], -n[2]], part); }
    }
  }
}
function p14Ring(m, r0, r1, y, seg, part) {
  for (let k = 0; k < seg; k++) {
    const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
    const p = (r, a) => [Math.cos(a) * r, y, Math.sin(a) * r];
    m.quad(p(r0, a0), p(r1, a0), p(r1, a1), p(r0, a1), [0, 1, 0], part);
    m.quad(p(r0, a1), p(r1, a1), p(r1, a0), p(r0, a0), [0, -1, 0], part);
  }
}
function p14Disc(m, r, y, seg, part) {
  for (let k = 0; k < seg; k++) {
    const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
    m.tri([0, y, 0], [Math.cos(a0) * r, y, Math.sin(a0) * r], [Math.cos(a1) * r, y, Math.sin(a1) * r], [0, 1, 0], part);
    m.tri([0, y, 0], [Math.cos(a1) * r, y, Math.sin(a1) * r], [Math.cos(a0) * r, y, Math.sin(a0) * r], [0, -1, 0], part);
  }
}
// Spiralsegment: Ringstueck von Winkel a0..a1, Radius waechst mit dem Winkel
function p14Spiral(m, a0, a1, r0, r1, w, y, steps, part) {
  for (let k = 0; k < steps; k++) {
    const t0 = k / steps, t1 = (k + 1) / steps;
    const A0 = a0 + (a1 - a0) * t0, A1 = a0 + (a1 - a0) * t1;
    const R0 = r0 + (r1 - r0) * t0, R1 = r0 + (r1 - r0) * t1;
    const p = (R, A) => [Math.cos(A) * R, y, Math.sin(A) * R];
    m.quad(p(R0 - w, A0), p(R0 + w, A0), p(R1 + w, A1), p(R1 - w, A1), [0, 1, 0], part);
    m.quad(p(R1 - w, A1), p(R1 + w, A1), p(R0 + w, A0), p(R0 - w, A0), [0, -1, 0], part);
  }
}
function meshP14Objects() {
  const m = new MeshBuilder();
  // ---- 0..3 Zyklon: drei Spiralbaender auf verschiedenen Hoehen + Trichter
  for (let arm = 0; arm < 3; arm++) {
    const off = arm / 3 * Math.PI * 2;
    p14Spiral(m, off, off + 2.3, 1.6, 5.6, 0.55, 7.6, 14, 0);
    p14Spiral(m, off + 0.5, off + 2.6, 1.2, 4.0, 0.45, 5.2, 12, 1);
    p14Spiral(m, off + 1.0, off + 2.9, 0.8, 2.6, 0.38, 3.0, 10, 2);
  }
  p14Lathe(m, 0, 0, [[0.35, 0.2], [0.9, 2.6], [1.9, 5.4], [3.4, 8.4]], 18, 3);
  p14Ring(m, 5.4, 6.3, 7.8, 32, 4);
  // ---- 10..12 Duerre: gluehende Hitzescheibe + Halo-Ring
  p14Disc(m, 4.2, 0.25, 32, 10);
  p14Ring(m, 4.4, 5.6, 0.3, 36, 11);
  p14Ring(m, 2.0, 2.6, 0.32, 28, 12);
  // ---- 20..23 Waldbrand: Flammen (Kegel), Glut, Rauchsaeule
  const flame = (cx, cz, r, h, part) => p14Lathe(m, cx, cz, [[r, 0.0], [r * 0.75, h * 0.35], [r * 0.35, h * 0.75], [0.0, h]], 8, part);
  flame(0, 0, 1.5, 5.6, 20);
  flame(-2.0, 0.8, 1.0, 3.8, 21);
  flame(1.9, -0.7, 1.1, 4.2, 21);
  flame(0.6, 1.8, 0.8, 3.0, 21);
  p14Disc(m, 3.4, 0.12, 20, 22);
  for (let k = 0; k < 4; k++) {
    const y0 = 4.6 + k * 2.0;
    const ox = Math.sin(k * 1.3) * 0.6, oz = Math.cos(k * 1.1) * 0.5;
    p14Lathe(m, ox, oz, [[1.1 + k * 0.45, y0], [1.5 + k * 0.55, y0 + 2.1]], 10, 23);
  }
  // ---- 30..32 Beben: Schockwellenringe + gezackte Bruchlinie
  p14Ring(m, 2.2, 3.0, 0.22, 36, 30);
  p14Ring(m, 4.2, 5.0, 0.22, 40, 31);
  {
    const pts = [[-5.2, -1.2], [-3.4, 0.6], [-2.2, -0.8], [-0.6, 1.0], [0.8, -0.6], [2.4, 0.9], [3.6, -0.4], [5.2, 1.1]];
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, z0] = pts[k], [x1, z1] = pts[k + 1];
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz);
      const nx = -dz / l * 0.32, nz = dx / l * 0.32;
      const y = 0.35;
      m.quad([x0 + nx, y, z0 + nz], [x1 + nx, y, z1 + nz], [x1 - nx, y, z1 - nz], [x0 - nx, y, z0 - nz], [0, 1, 0], 32);
    }
  }
  // ---- 40..42 Flut: pulsierende konzentrische Wellenringe + Wasserflaeche
  p14Disc(m, 5.6, 0.14, 32, 42);
  p14Ring(m, 1.4, 2.0, 0.22, 28, 40);
  p14Ring(m, 3.0, 3.6, 0.22, 32, 41);
  p14Ring(m, 4.6, 5.3, 0.22, 36, 40);
  // ---- 50..51 Deich: blauer Kuestenwall mit Krone
  m.box(-4.2, 0.0, -0.9, 4.2, 1.2, 0.9, 50);
  m.box(-4.4, 1.2, -0.45, 4.4, 1.9, 0.45, 50);
  m.box(-4.5, 1.9, -0.55, 4.5, 2.15, 0.55, 51);
  m.box(-4.3, 0.0, 0.9, 4.3, 0.25, 1.9, 51);
  // ---- 60..62 Radar: Mast, drehende Schuessel, Kuppel
  p14Lathe(m, 0, 0, [[0.9, 0.0], [0.7, 0.6]], 10, 60);
  m.box(-0.28, 0.6, -0.28, 0.28, 4.6, 0.28, 60);
  {
    // Schuessel: flache Schale, geneigt, Teil 61 dreht
    const seg = 16;
    const tilt = 0.55;
    const P = (r, a) => {
      const x = Math.cos(a) * r, z = Math.sin(a) * r, y = r * r * 0.16;
      return [x, 4.6 + y * Math.cos(tilt) - z * Math.sin(tilt) + 0.6, y * Math.sin(tilt) + z * Math.cos(tilt)];
    };
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
      m.tri(P(0, 0), P(1.9, a0), P(1.9, a1), [0, 0.6, 0.8], 61);
      m.tri(P(0, 0), P(1.9, a1), P(1.9, a0), [0, -0.6, -0.8], 61);
    }
    m.box(-0.08, 4.6, 0.0, 0.08, 5.4, 1.3, 61);
  }
  p7Dome(m, 2.4, -1.4, 1.3, 0.0, 1.3, 14, 62);
  m.cylinder(2.4, -1.4, 1.4, -0.05, 0.25, 14, 60);
  // ---- 70..72 Schutzraum: gruener Bunker mit Schild
  m.box(-2.0, 0.0, -1.4, 2.0, 1.6, 1.4, 70);
  m.box(-2.2, 1.6, -1.6, 2.2, 1.9, 1.6, 71);
  m.box(-0.6, 0.0, 1.4, 0.6, 1.1, 1.5, 72);
  {
    // Schild: Fuenfeck, steht aufrecht vor dem Bunker
    const y0 = 2.0, z = 1.75;
    const S = [[-1.3, 3.2], [1.3, 3.2], [1.3, 1.4], [0.0, 0.0], [-1.3, 1.4]];
    for (let k = 1; k < S.length - 1; k++) {
      const a = S[0], b = S[k], c = S[k + 1];
      m.tri([a[0], y0 + a[1], z], [b[0], y0 + b[1], z], [c[0], y0 + c[1], z], [0, 0, 1], 72);
      m.tri([a[0], y0 + a[1], z - 0.25], [c[0], y0 + c[1], z - 0.25], [b[0], y0 + b[1], z - 0.25], [0, 0, -1], 72);
    }
  }
  // ---- 80..82 Speicher: tuerkises Becken mit Wasserflaeche
  {
    const seg = 20, R = 2.8, ri = 2.2;
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
      const o = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
      const am = (a0 + a1) / 2;
      m.quad(o(R, a0, 0), o(R, a1, 0), o(R, a1, 1.3), o(R, a0, 1.3), [Math.cos(am), 0, Math.sin(am)], 80);
      m.quad(o(ri, a1, 0.2), o(ri, a0, 0.2), o(ri, a0, 1.3), o(ri, a1, 1.3), [-Math.cos(am), 0, -Math.sin(am)], 80);
      m.quad(o(ri, a0, 1.3), o(R, a0, 1.3), o(R, a1, 1.3), o(ri, a1, 1.3), [0, 1, 0], 81);
    }
    p14Disc(m, ri, 0.95, seg, 82);
  }
  // ---- 90..92 Rettungs-Leuchtfeuer: Saeule + Ringe
  p14Lathe(m, 0, 0, [[0.9, 0.0], [0.55, 9.5], [0.2, 11.0]], 12, 90);
  p14Ring(m, 1.6, 2.3, 0.2, 32, 91);
  p14Ring(m, 2.8, 3.4, 0.2, 36, 92);
  return m.data();
}

// ============================ Phase 15: Relais, Medien-Pavillon, Cyber-Schild, Aufklaerungsstation, Signal-Spire, Medien-Pulse ============================
function p15Lathe(m, cx, cz, prof, seg, part) {
  for (let j = 0; j < prof.length - 1; j++) {
    const [r0, y0] = prof[j], [r1, y1] = prof[j + 1];
    const dr = r1 - r0, dy = y1 - y0;
    const nl = Math.hypot(dy, dr) || 1;
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2, am = (a0 + a1) * 0.5;
      const n = [Math.cos(am) * dy / nl, -dr / nl, Math.sin(am) * dy / nl];
      const A = [cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0], B = [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0];
      const C = [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1], D = [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1];
      if (r0 < 1e-4) m.tri(A, C, D, n, part);
      else if (r1 < 1e-4) m.tri(A, B, C, n, part);
      else { m.quad(A, B, C, D, n, part); m.quad(D, C, B, A, [-n[0], -n[1], -n[2]], part); }
    }
  }
}
function p15Ring(m, r0, r1, y, seg, part) {
  for (let k = 0; k < seg; k++) {
    const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
    const p = (r, a) => [Math.cos(a) * r, y, Math.sin(a) * r];
    m.quad(p(r0, a0), p(r1, a0), p(r1, a1), p(r0, a1), [0, 1, 0], part);
    m.quad(p(r0, a1), p(r1, a1), p(r1, a0), p(r0, a0), [0, -1, 0], part);
  }
}
function p15Disc(m, r, y, seg, part) {
  for (let k = 0; k < seg; k++) {
    const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
    m.tri([0, y, 0], [Math.cos(a0) * r, y, Math.sin(a0) * r], [Math.cos(a1) * r, y, Math.sin(a1) * r], [0, 1, 0], part);
    m.tri([0, y, 0], [Math.cos(a1) * r, y, Math.sin(a1) * r], [Math.cos(a0) * r, y, Math.sin(a0) * r], [0, -1, 0], part);
  }
}
// Hexagonales Band: 6 Seiten, Aussenradius R, Innenradius ri, Hoehe y0..y1
function p15HexBand(m, R, ri, y0, y1, part, rot = Math.PI / 6) {
  for (let k = 0; k < 6; k++) {
    const a0 = rot + k / 6 * Math.PI * 2, a1 = rot + (k + 1) / 6 * Math.PI * 2, am = (a0 + a1) / 2;
    const o = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
    const no = [Math.cos(am), 0, Math.sin(am)];
    m.quad(o(R, a0, y0), o(R, a1, y0), o(R, a1, y1), o(R, a0, y1), no, part);
    m.quad(o(ri, a1, y0), o(ri, a0, y0), o(ri, a0, y1), o(ri, a1, y1), [-no[0], 0, -no[1]], part);
    m.quad(o(ri, a0, y1), o(R, a0, y1), o(R, a1, y1), o(ri, a1, y1), [0, 1, 0], part);
    m.quad(o(ri, a1, y0), o(R, a1, y0), o(R, a0, y0), o(ri, a0, y0), [0, -1, 0], part);
  }
}
// Hexagonale Kuppel (Halbkugel aus 6 Segmenten, Ringe)
function p15HexDome(m, R, y, h, rings, part) {
  const seg = 6, rot = Math.PI / 6;
  const P = (t, k) => { const a = rot + k / seg * Math.PI * 2; const rr = Math.cos(t * Math.PI / 2) * R; return [Math.cos(a) * rr, y + Math.sin(t * Math.PI / 2) * h, Math.sin(a) * rr]; };
  for (let j = 0; j < rings; j++) {
    const t0 = j / rings, t1 = (j + 1) / rings;
    for (let k = 0; k < seg; k++) {
      const am = rot + (k + 0.5) / seg * Math.PI * 2;
      const n = [Math.cos(am), 0.7, Math.sin(am)];
      if (j === rings - 1) m.tri(P(t0, k), P(t0, k + 1), [0, y + h, 0], n, part);
      else m.quad(P(t0, k), P(t0, k + 1), P(t1, k + 1), P(t1, k), n, part);
    }
  }
}
function meshP15Objects() {
  const m = new MeshBuilder();
  // ---- 0..4 broadcast_tower: Sockel, hoher Gittermast, Querstreben, Spitzen-Bake, Signalringe
  p15Lathe(m, 0, 0, [[2.2, 0.0], [2.0, 0.9], [1.2, 1.2]], 12, 0);
  p15Lathe(m, 0, 0, [[0.85, 1.0], [0.55, 9.0], [0.32, 15.5], [0.12, 17.0]], 8, 1);
  for (let k = 0; k < 4; k++) {
    const y = 4.0 + k * 3.0;
    const w = 1.9 - k * 0.32;
    m.box(-w, y, -0.16, w, y + 0.34, 0.16, 2);
    m.box(-0.16, y + 0.1, -w, 0.16, y + 0.44, w, 2);
  }
  p15Lathe(m, 0, 0, [[0.55, 17.0], [0.75, 17.8], [0.0, 19.2]], 10, 3);
  p15Ring(m, 2.6, 3.5, 12.5, 36, 4);
  p15Ring(m, 2.6, 3.5, 14.6, 36, 4);
  // ---- 10..13 fact_center: Pavillon mit Saeulen, Satteldach, Dach-Bake
  m.box(-3.2, 0.0, -2.4, 3.2, 0.5, 2.4, 10);
  m.box(-2.8, 0.5, -2.0, 2.8, 3.4, 2.0, 11);
  for (const x of [-2.6, -0.9, 0.9, 2.6]) m.box(x - 0.28, 0.5, 2.0, x + 0.28, 3.4, 2.45, 10);
  m.gableRoof(-3.5, 3.5, -2.7, 2.7, 3.4, 1.9, 12, 11);
  m.box(-0.22, 5.3, -0.22, 0.22, 6.6, 0.22, 13);
  p15Lathe(m, 0, 0, [[0.95, 6.6], [0.7, 7.6], [0.0, 8.4]], 12, 13);
  // ---- 20..23 cyber_shield: hexagonaler Schutzring, Kuppel, Kern, Eckpfeiler
  p15HexBand(m, 5.6, 4.4, 0.0, 1.1, 20);
  p15HexBand(m, 5.9, 5.3, 1.1, 1.5, 21);
  p15HexDome(m, 4.6, 0.2, 4.6, 5, 22);
  p15Lathe(m, 0, 0, [[1.3, 0.0], [1.1, 1.6], [0.6, 2.2]], 6, 23);
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 6 + k / 6 * Math.PI * 2;
    const x = Math.cos(a) * 5.0, z = Math.sin(a) * 5.0;
    m.box(x - 0.45, 0.0, z - 0.45, x + 0.45, 2.6, z + 0.45, 21);
  }
  // ---- 30..33 intel_station: Gebaeude, Kuppel, geneigte Schuessel, Sweep-Sektor
  m.box(-2.6, 0.0, -2.2, 2.6, 2.2, 2.2, 30);
  m.box(-2.9, 2.2, -2.5, 2.9, 2.6, 2.5, 30);
  p7Dome(m, -0.9, 0.0, 1.9, 2.6, 1.9, 18, 31);
  m.box(1.4, 2.6, -0.2, 1.8, 4.6, 0.2, 30);
  {
    const seg = 18, tilt = 0.75;
    const P = (r, a) => {
      const x = Math.cos(a) * r, z = Math.sin(a) * r, y = r * r * 0.14;
      return [1.6 + x, 4.6 + y * Math.cos(tilt) - z * Math.sin(tilt) + 0.4, y * Math.sin(tilt) + z * Math.cos(tilt)];
    };
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
      m.tri(P(0, 0), P(2.3, a0), P(2.3, a1), [0, 0.6, 0.8], 32);
      m.tri(P(0, 0), P(2.3, a1), P(2.3, a0), [0, -0.6, -0.8], 32);
    }
  }
  {
    // Sweep-Sektor (flacher Faecher), dreht im Vertex-Shader
    const seg = 10, a0 = -0.42, a1 = 0.42;
    for (let k = 0; k < seg; k++) {
      const A0 = a0 + (a1 - a0) * k / seg, A1 = a0 + (a1 - a0) * (k + 1) / seg;
      const p = (r, a) => [Math.cos(a) * r, 0.18, Math.sin(a) * r];
      m.tri([0, 0.18, 0], p(6.4, A0), p(6.4, A1), [0, 1, 0], 33);
      m.tri([0, 0.18, 0], p(6.4, A1), p(6.4, A0), [0, -1, 0], 33);
    }
  }
  p15Ring(m, 5.8, 6.4, 0.14, 36, 30);
  // ---- 40..42 Signal-Spire (lokale Operation fromProv === toProv): Saeule + zwei Ringe
  p15Lathe(m, 0, 0, [[1.1, 0.0], [0.7, 10.0], [0.25, 13.5], [0.0, 14.5]], 12, 40);
  p15Ring(m, 1.8, 2.7, 0.22, 32, 41);
  p15Ring(m, 3.2, 4.1, 0.22, 36, 42);
  // ---- 50..51 Medien-Pulse: zwei Ringe
  p15Ring(m, 3.6, 4.6, 0.2, 40, 50);
  p15Ring(m, 5.4, 6.2, 0.2, 44, 51);
  return m.data();
}

// ============================ Phase 16: Klinik, Universitaetsspital, Hygienewerk, Biotech-Kuppel, Epidemie-Ringe, Fokus-Spire ============================
// Facettierte Kuppel (flach schattiert) fuer die Biotech-Kuppel
function p16FacetDome(m, R, y, h, rings, seg, part) {
  const P = (t, k) => { const a = k / seg * Math.PI * 2; const rr = Math.cos(t * Math.PI / 2) * R; return [Math.cos(a) * rr, y + Math.sin(t * Math.PI / 2) * h, Math.sin(a) * rr]; };
  const face = (pts) => {
    const [a, b, c] = pts;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1; n = n.map((x) => x / l);
    const cx = pts.reduce((s, p) => s + p[0], 0), cz = pts.reduce((s, p) => s + p[2], 0);
    if (n[0] * cx + n[2] * cz + n[1] * 0.5 < 0) { n = n.map((x) => -x); pts = pts.slice().reverse(); }
    if (pts.length === 3) m.tri(pts[0], pts[1], pts[2], n, part);
    else { m.tri(pts[0], pts[1], pts[2], n, part); m.tri(pts[0], pts[2], pts[3], n, part); }
  };
  for (let j = 0; j < rings; j++) {
    const t0 = j / rings, t1 = (j + 1) / rings;
    for (let k = 0; k < seg; k++) {
      const kk = k + (j % 2) * 0.5;
      if (j === rings - 1) face([P(t0, kk), P(t0, kk + 1), [0, y + h, 0]]);
      else face([P(t0, kk), P(t0, kk + 1), P(t1, kk + 1), P(t1, kk)]);
    }
  }
}
function meshP16Objects() {
  const m = new MeshBuilder();
  // ---- 0..4 clinic: Sockel, weisses Gebaeude, Dach, Mast, rotes Leuchtkreuz
  m.box(-2.6, 0.0, -2.2, 2.6, 0.4, 2.2, 0);
  m.box(-2.2, 0.4, -1.8, 2.2, 3.2, 1.8, 1);
  m.box(-2.5, 3.2, -2.1, 2.5, 3.6, 2.1, 2);
  m.box(-0.18, 3.6, -0.18, 0.18, 5.2, 0.18, 2);
  m.box(-0.42, 5.2, -0.16, 0.42, 7.6, 0.16, 3);
  m.box(-1.25, 6.0, -0.16, 1.25, 6.85, 0.16, 3);
  m.box(-0.42, 5.2, -0.16, 0.42, 7.6, 0.16, 4);
  // ---- 10..14 research_hospital: Campus, Turm, Fluegel, Kreuz-Signet, Halo
  m.box(-4.2, 0.0, -3.2, 4.2, 0.4, 3.2, 10);
  m.box(-3.9, 0.4, -1.4, -1.3, 3.0, 2.6, 11);
  m.box(1.3, 0.4, -1.4, 3.9, 3.0, 2.6, 11);
  m.box(-1.5, 0.4, -2.6, 1.5, 8.2, 1.2, 11);
  m.box(-1.7, 8.2, -2.8, 1.7, 8.6, 1.4, 12);
  m.box(-0.38, 5.4, 1.2, 0.38, 7.6, 1.45, 13);
  m.box(-1.15, 6.1, 1.2, 1.15, 6.9, 1.45, 13);
  p15Ring(m, 2.6, 3.6, 9.4, 32, 14);
  // ---- 20..23 water_sanitation: Sockel, zylindrischer Turm, zwei Tanks, Deckel
  p15Lathe(m, 0, 0, [[3.4, 0.0], [3.2, 0.5]], 16, 20);
  p15Lathe(m, 0, 0, [[1.25, 0.5], [1.15, 6.2], [1.7, 6.6], [1.7, 7.6], [0.0, 8.4]], 16, 21);
  p15Lathe(m, -2.3, 1.4, [[1.15, 0.4], [1.15, 2.6], [0.0, 3.1]], 12, 22);
  p15Lathe(m, 2.3, 1.4, [[1.15, 0.4], [1.15, 2.6], [0.0, 3.1]], 12, 22);
  p15Ring(m, 1.75, 2.05, 7.0, 20, 23);
  // ---- 30..32 biotech_lab: Sockelring, facettierte Kuppel, Kern-Bake
  p15Lathe(m, 0, 0, [[4.2, 0.0], [4.0, 0.7], [3.6, 0.9]], 12, 30);
  p16FacetDome(m, 3.6, 0.9, 4.2, 4, 10, 31);
  p15Lathe(m, 0, 0, [[0.45, 5.1], [0.3, 6.0], [0.0, 6.6]], 8, 32);
  // ---- 40..42 outbreak: Bodenring + zwei sich ausbreitende Ringe
  p15Ring(m, 4.6, 5.4, 0.05, 48, 40);
  p15Ring(m, 5.6, 6.6, 0.1, 56, 41);
  p15Ring(m, 7.0, 7.8, 0.1, 60, 42);
  // ---- 50..51 Fokus-Spire: Saeule + Ring
  p15Lathe(m, 0, 0, [[1.0, 0.0], [0.6, 9.0], [0.22, 12.5], [0.0, 13.5]], 12, 50);
  p15Ring(m, 1.6, 2.5, 0.22, 32, 51);
  return m.data();
}

// ============================ Phase 17: Gerichte, Polizeireviere, Finanzkontrolle, Resozialisierung, Warnringe ============================
function meshP17Objects() {
  const m = new MeshBuilder();
  // 0..5 Gericht: Marmorsockel, Saeulen, dreieckiger Giebel zur Vorderseite (+z)
  m.box(-4.1, -2.5, -3.0, 4.1, 0.35, 3.3, 0);
  m.box(-3.8, 0.35, -2.8, 3.8, 0.70, 2.9, 0);
  m.box(-3.3, 0.35, 2.9, 3.3, 0.52, 3.55, 0);
  m.box(-2.7, 0.70, -1.9, 2.7, 4.0, 1.25, 1);
  m.box(-0.65, 0.70, 1.25, 0.65, 3.0, 1.32, 4);
  for (let i = 0; i < 6; i++) {
    const x = -3.25 + i * 1.3;
    for (const z of [-2.35, 2.35]) {
      m.cylinder(x, z, 0.25, 0.85, 3.75, 8, 2);
      m.box(x - 0.36, 0.70, z - 0.36, x + 0.36, 0.88, z + 0.36, 0);
      m.box(x - 0.36, 3.73, z - 0.36, x + 0.36, 3.95, z + 0.36, 2);
    }
  }
  for (const x of [-3.25, 3.25]) for (const z of [-0.78, 0.78]) m.cylinder(x, z, 0.25, 0.70, 3.95, 8, 2);
  m.box(-3.85, 3.95, -2.85, 3.85, 4.45, 2.85, 2);
  {
    const x = 3.95, z = 2.95, y = 4.45, top = 6.35;
    const l = Math.hypot(x, top - y);
    m.quad([-x, y, z], [0, top, z], [0, top, -z], [-x, y, -z], [-(top - y) / l, x / l, 0], 3);
    m.quad([0, top, z], [x, y, z], [x, y, -z], [0, top, -z], [(top - y) / l, x / l, 0], 3);
    m.tri([-x, y, z], [x, y, z], [0, top, z], [0, 0, 1], 2);
    m.tri([x, y, -z], [-x, y, -z], [0, top, -z], [0, 0, -1], 2);
    m.box(-0.07, 4.65, z, 0.07, 5.75, z + 0.10, 5);
    m.box(-1.05, 5.45, z, 1.05, 5.58, z + 0.10, 5);
    m.box(-1.25, 4.95, z, -0.65, 5.08, z + 0.12, 5);
    m.box(0.65, 4.95, z, 1.25, 5.08, z + 0.12, 5);
  }
  // 10..14 Polizeirevier
  m.box(-2.8, -2.5, -2.3, 2.8, 0.35, 2.3, 10);
  m.box(-2.5, 0.35, -2.0, 2.5, 2.9, 2.0, 11);
  m.box(-2.7, 2.9, -2.2, 2.7, 3.25, 2.2, 12);
  m.box(-2.53, 2.15, -2.03, 2.53, 2.45, 2.03, 12);
  m.box(-0.55, 0.35, 2.0, 0.55, 1.85, 2.08, 13);
  for (const x of [-1.65, 1.65]) m.box(x - 0.48, 0.95, 2.0, x + 0.48, 1.85, 2.08, 13);
  m.box(-1.1, 2.45, 2.0, 1.1, 2.85, 2.45, 11);
  m.cylinder(0, 0, 0.75, 3.25, 3.65, 10, 12);
  m.cylinder(0, 0, 0.58, 3.65, 4.75, 10, 14);
  m.cylinder(0, 0, 0.72, 4.75, 4.95, 10, 12);

  // 20..23 Finanzkontrolle
  m.box(-1.9, -2.5, -1.9, 1.9, 0.4, 1.9, 20);
  m.box(-1.15, 0.4, -1.15, 1.15, 7.2, 1.15, 21);
  m.box(-1.45, 7.2, -1.45, 1.45, 7.65, 1.45, 23);
  m.box(-0.8, 7.65, -0.8, 0.8, 8.15, 0.8, 21);
  for (let k = 0; k < 5; k++) {
    const y = 1.2 + k * 1.15;
    m.box(-0.78, y, 1.15, 0.78, y + 0.55, 1.21, 22);
    m.box(-0.78, y, -1.21, 0.78, y + 0.55, -1.15, 22);
    m.box(1.15, y, -0.78, 1.21, y + 0.55, 0.78, 22);
    m.box(-1.21, y, -0.78, -1.15, y + 0.55, 0.78, 22);
  }
  for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) m.box(x - 0.12, 0.4, z - 0.12, x + 0.12, 7.2, z + 0.12, 23);

  // 30..34 Resozialisierungszentrum
  m.box(-3.9, -2.5, -3.2, 3.9, 0.30, 3.2, 30);
  m.box(-1.9, 0.30, -1.1, 1.9, 0.38, 3.0, 32);
  m.box(-3.6, 0.30, -2.9, 3.6, 2.5, -1.1, 31);
  m.box(-3.6, 0.30, -1.1, -1.9, 1.9, 2.8, 31);
  m.box(1.9, 0.30, -1.1, 3.6, 1.9, 2.8, 31);
  m.box(-3.75, 2.5, -3.05, 3.75, 2.78, -0.95, 32);
  m.box(-3.75, 1.9, -0.95, -1.75, 2.16, 2.95, 32);
  m.box(1.75, 1.9, -0.95, 3.75, 2.16, 2.95, 32);
  for (const x of [-2.6, -1.3, 0, 1.3, 2.6]) m.box(x - 0.32, 0.85, -1.1, x + 0.32, 1.75, -1.04, 33);
  for (const [x, z, y] of [[-0.8, 0.3, 0.38], [0.9, 1.8, 0.38], [-2.0, -2.0, 2.78], [1.8, -2.0, 2.78]]) {
    m.cylinder(x, z, 0.13, y, y + 0.65, 6, 33);
    p15Lathe(m, x, z, [[0.0, y + 0.4], [0.65, y + 0.85], [0.55, y + 1.4], [0.0, y + 1.9]], 7, 34);
  }
  const solidCount = m.i.length;

  // Transparente Effekte
  p15Ring(m, 0.8, 1.35, 4.25, 24, 15);
  p15Lathe(m, 0, 0, [[0.72, 8.15], [0.48, 17.5]], 12, 24);
  p15Ring(m, 4.8, 5.45, 0.0, 48, 40);
  p15Ring(m, 4.8, 5.45, 0.05, 48, 41);
  p15Ring(m, 4.8, 5.45, 0.10, 48, 42);
  p15Lathe(m, 0, 0, [[0.65, 0.0], [0.35, 12.0]], 12, 50);
  p15Ring(m, 2.8, 3.25, 0.15, 36, 51);
  const d = m.data();
  d.solidCount = solidCount;
  return d;
}

// ============================ Phase 18: Schulcampus, Universitaet, Forschungsinstitut, Raumhafen ============================
function meshP18Objects() {
  const m = new MeshBuilder();
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const strut = (a, b, w, part) => {
    const d = norm(sub(b, a));
    const u = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const v = cross(d, u);
    const ring = (p) => [0, 1, 2, 3].map((k) => {
      const ang = k * Math.PI / 2, c = Math.cos(ang) * w, s = Math.sin(ang) * w;
      return [p[0] + u[0] * c + v[0] * s, p[1] + u[1] * c + v[1] * s, p[2] + u[2] * c + v[2] * s];
    });
    const A = ring(a), B = ring(b);
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      const ang = (k + 0.5) * Math.PI / 2;
      const n = [u[0] * Math.cos(ang) + v[0] * Math.sin(ang), u[1] * Math.cos(ang) + v[1] * Math.sin(ang), u[2] * Math.cos(ang) + v[2] * Math.sin(ang)];
      m.quad(A[k], A[j], B[j], B[k], n, part);
    }
  };

  // ---- 0..6 Schulcampus: gestufte helle Fluegel um einen begruenten Innenhof
  m.box(-4.2, -2.5, -3.5, 4.2, 0.30, 3.5, 0);
  m.box(-4.0, 0.30, -3.3, 4.0, 0.55, -0.6, 0);
  m.box(-2.25, 0.30, -1.0, 2.25, 0.38, 2.15, 4);
  // Hinterer, hoechster Fluegel
  m.box(-3.9, 0.55, -3.2, 3.9, 3.5, -1.45, 1);
  m.box(-4.05, 3.5, -3.35, 4.05, 3.78, -1.30, 2);
  m.box(-2.3, 3.78, -3.05, 2.3, 4.65, -1.65, 1);
  m.box(-2.45, 4.65, -3.20, 2.45, 4.90, -1.50, 6);
  // Seitenfluegel, nach vorne abgestuft
  for (const s of [-1, 1]) {
    const X = (a, b) => s < 0 ? [-b, -a] : [a, b];
    let [x0, x1] = X(2.25, 3.9);
    m.box(x0, 0.30, -1.45, x1, 2.65, 0.65, 1);
    [x0, x1] = X(2.12, 4.03);
    m.box(x0, 2.65, -1.45, x1, 2.90, 0.75, 2);
    [x0, x1] = X(2.25, 3.9);
    m.box(x0, 0.30, 0.65, x1, 1.75, 3.0, 1);
    [x0, x1] = X(2.12, 4.03);
    m.box(x0, 1.75, 0.65, x1, 1.98, 3.12, 2);
    // Vorderfluegel mit offenem Eingang
    [x0, x1] = X(0.85, 2.25);
    m.box(x0, 0.30, 2.15, x1, 1.35, 3.0, 1);
    m.box(x0, 1.35, 2.05, x1, 1.55, 3.10, 6);
    const inner = s * 2.25;
    for (const z of [-0.8, 0.0]) m.box(inner - 0.035, 0.85, z - 0.25, inner + 0.035, 2.05, z + 0.25, 3);
    for (const z of [1.2, 2.2]) m.box(inner - 0.035, 0.70, z - 0.25, inner + 0.035, 1.40, z + 0.25, 3);
  }
  for (const x of [-3.0, -1.8, -0.6, 0.6, 1.8, 3.0]) {
    m.box(x - 0.35, 1.0, -1.45, x + 0.35, 1.85, -1.39, 3);
    m.box(x - 0.35, 2.25, -1.45, x + 0.35, 3.05, -1.39, 3);
    m.box(x - 0.35, 1.0, -3.26, x + 0.35, 3.05, -3.20, 3);
  }
  m.box(-0.85, 0.30, 2.15, 0.85, 0.40, 3.5, 0);
  m.cylinder(0, 0.55, 0.65, 0.38, 0.62, 12, 1, 3);
  for (const [x, z] of [[-1.45, -0.35], [1.45, 1.45]]) {
    m.cylinder(x, z, 0.12, 0.38, 0.95, 6, 0);
    p15Lathe(m, x, z, [[0.0, 0.75], [0.55, 1.2], [0.45, 1.7], [0.0, 2.15]], 7, 5);
  }

  // ---- 10..16 Universitaet: klassische Fluegel, Uhrturm, Kuppel und moderne Glasgalerie
  m.box(-4.5, -2.5, -3.4, 4.5, 0.35, 3.5, 10);
  m.box(-4.2, 0.35, -3.1, 4.2, 0.65, 3.0, 11);
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -4.1 : 1.35, x1 = s < 0 ? -1.35 : 4.1;
    m.box(x0, 0.65, -2.5, x1, 3.6, 0.8, 11);
    m.gableRoof(x0 - 0.15, x1 + 0.15, -2.65, 0.95, 3.6, 1.05, 12, 11);
    for (let k = 0; k < 3; k++) {
      const x = x0 + 0.5 + k * 0.875;
      m.box(x - 0.22, 1.25, 0.80, x + 0.22, 3.05, 0.86, 15);
    }
  }
  // Zentralbau mit Kuppel
  m.box(-1.65, 0.65, -2.7, 1.65, 4.6, 0.9, 11);
  m.cylinder(0, -0.9, 1.55, 4.6, 5.65, 16, 11);
  p15Lathe(m, 0, -0.9, [[1.75, 5.65], [1.65, 6.25], [1.30, 6.95], [0.75, 7.45], [0.0, 7.70]], 16, 13);
  m.cylinder(0, -0.9, 0.16, 7.65, 8.45, 8, 14);
  // Uhrturm vorne links
  const tx = -2.65, tz = 1.75;
  m.box(tx - 0.85, 0.65, tz - 0.85, tx + 0.85, 7.0, tz + 0.85, 11);
  m.box(tx - 1.05, 6.8, tz - 1.05, tx + 1.05, 7.1, tz + 1.05, 10);
  m.box(tx - 0.95, 7.1, tz - 0.95, tx + 0.95, 8.65, tz + 0.95, 11);
  m.box(tx - 1.12, 8.65, tz - 1.12, tx + 1.12, 8.90, tz + 1.12, 10);
  m.pyramid(tx - 1.12, tx + 1.12, tz - 1.12, tz + 1.12, 8.90, 2.15, 12);
  // Zifferblaetter auf vier Seiten
  for (let face = 0; face < 4; face++) {
    const P = (u, v, off = 0) => {
      const d = 0.97 + off;
      if (face === 0) return [tx + u, 7.87 + v, tz + d];
      if (face === 1) return [tx - u, 7.87 + v, tz - d];
      if (face === 2) return [tx + d, 7.87 + v, tz - u];
      return [tx - d, 7.87 + v, tz + u];
    };
    const n = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]][face];
    for (let k = 0; k < 16; k++) {
      const a0 = k / 16 * Math.PI * 2, a1 = (k + 1) / 16 * Math.PI * 2;
      m.tri(P(0, 0), P(Math.cos(a0) * 0.62, Math.sin(a0) * 0.62), P(Math.cos(a1) * 0.62, Math.sin(a1) * 0.62), n, 14);
    }
    strut(P(0, 0, 0.04), P(0, 0.45, 0.04), 0.055, 15);
    strut(P(0, 0, 0.04), P(0.34, -0.08, 0.04), 0.055, 15);
  }
  // Saeulenportikus
  for (const x of [-1.35, -0.45, 0.45, 1.35]) m.cylinder(x, 1.65, 0.17, 0.65, 3.65, 8, 11);
  m.box(-1.7, 3.65, 0.85, 1.7, 4.0, 1.95, 11);
  m.tri([-1.7, 4.0, 1.95], [1.7, 4.0, 1.95], [0, 4.85, 1.95], [0, 0, 1], 11);
  m.quad([-1.7, 4.0, 1.95], [0, 4.85, 1.95], [0, 4.85, 0.85], [-1.7, 4.0, 0.85], [-0.45, 0.89, 0], 12);
  m.quad([0, 4.85, 1.95], [1.7, 4.0, 1.95], [1.7, 4.0, 0.85], [0, 4.85, 0.85], [0.45, 0.89, 0], 12);
  // Moderner Glasfluegel vorne rechts
  m.box(1.9, 0.65, 1.25, 4.1, 2.55, 2.85, 16);
  m.box(1.75, 2.55, 1.10, 4.25, 2.78, 3.0, 11);
  m.box(1.85, 1.55, 1.20, 4.15, 1.67, 2.90, 11);

  // ---- 20..24 Forschungsinstitut: geodaetische Kuppel und Synchrotron-Ring
  m.cylinder(0, 0, 4.65, -2.5, 0.35, 24, 20);
  p15Ring(m, 3.55, 4.45, 1.05, 32, 23);
  p15Lathe(m, 0, 0, [[4.45, 0.55], [4.45, 1.05]], 32, 23);
  p15Lathe(m, 0, 0, [[3.55, 1.05], [3.55, 0.55]], 32, 23);
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    m.box(c * 4 - 0.22, 0.35, s * 4 - 0.22, c * 4 + 0.22, 0.65, s * 4 + 0.22, 24);
    strut([c * 2.5, 0.65, s * 2.5], [c * 3.6, 0.75, s * 3.6], 0.16, 24);
  }
  m.cylinder(0, 0, 2.75, 0.35, 0.95, 20, 24);
  {
    const rings = 4, seg = 12, R = 2.65;
    const P = (j, k) => {
      if (j === rings) return [0, 0.95 + 3.65, 0];
      const lat = j / rings * Math.PI / 2;
      const a = (k + (j % 2) * 0.5) / seg * Math.PI * 2;
      return [Math.cos(a) * Math.cos(lat) * R, 0.95 + Math.sin(lat) * 3.65, Math.sin(a) * Math.cos(lat) * R];
    };
    const edges = new Set();
    const edge = (a, b) => {
      const ka = a.map((x) => x.toFixed(3)).join(","), kb = b.map((x) => x.toFixed(3)).join(",");
      const key = ka < kb ? ka + "|" + kb : kb + "|" + ka;
      if (edges.has(key)) return;
      edges.add(key);
      strut(a, b, 0.065, 22);
    };
    const face = (a, b, c) => {
      let n = norm(cross(sub(b, a), sub(c, a)));
      const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3 - 0.95, cz = (a[2] + b[2] + c[2]) / 3;
      if (n[0] * cx + n[1] * cy + n[2] * cz < 0) n = n.map((x) => -x);
      m.tri(a, b, c, n, 21);
      edge(a, b); edge(b, c); edge(c, a);
    };
    for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) {
      const a = P(j, k), b = P(j, k + 1);
      if (j === rings - 1) face(a, b, P(rings, 0));
      else if (j % 2 === 0) {
        face(a, b, P(j + 1, k));
        face(a, P(j + 1, k), P(j + 1, k - 1));
      } else {
        face(a, b, P(j + 1, k + 1));
        face(a, P(j + 1, k + 1), P(j + 1, k));
      }
    }
  }

  // ---- 30..35 Raumhafen: Startrampe, Rakete, Booster und Startturm
  m.cylinder(0, 0, 4.5, -2.5, 0.35, 8, 30);
  m.cylinder(0, 0, 2.65, 0.35, 0.85, 8, 34, 30);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2;
    const x = Math.cos(a) * 1.65, z = Math.sin(a) * 1.65;
    m.box(x - 0.25, 0.85, z - 0.25, x + 0.25, 1.65, z + 0.25, 34);
  }
  // Rakete
  p15Lathe(m, 0, 0, [[0.48, 1.25], [0.85, 1.75], [0.90, 7.5], [0.78, 8.45], [0.48, 9.35], [0.0, 10.15]], 14, 31);
  p15Lathe(m, 0, 0, [[0.92, 5.65], [0.92, 6.05]], 14, 32);
  p15Lathe(m, 0, 0, [[0.80, 8.43], [0.49, 9.36], [0.0, 10.20]], 14, 32);
  for (const s of [-1, 1]) {
    const x = s * 1.35;
    p15Lathe(m, x, 0, [[0.30, 1.35], [0.43, 1.70], [0.43, 5.25], [0.0, 6.35]], 10, 31);
    p15Lathe(m, x, 0, [[0.445, 3.9], [0.445, 4.25]], 10, 32);
    m.box(Math.min(0, x), 2.5, -0.15, Math.max(0, x), 2.85, 0.15, 34);
  }
  for (const s of [-1, 1]) {
    const a = [0, 1.55, s * 0.75], b = [0, 3.65, s * 0.75], c = [0, 1.35, s * 1.85];
    m.tri(a, b, c, [1, 0, 0], 32);
    m.tri(a, c, b, [-1, 0, 0], 32);
  }
  // Gitter-Startturm
  const gx = -2.85, gz = -1.45, gw = 0.62;
  const corners = [[gx - gw, gz - gw], [gx + gw, gz - gw], [gx + gw, gz + gw], [gx - gw, gz + gw]];
  for (const [x, z] of corners) strut([x, 0.35, z], [x, 9.1, z], 0.12, 33);
  for (let j = 0; j < 5; j++) {
    const y0 = 0.45 + j * 1.72, y1 = y0 + 1.72;
    for (let k = 0; k < 4; k++) {
      const a = corners[k], b = corners[(k + 1) % 4];
      strut([a[0], y1, a[1]], [b[0], y1, b[1]], 0.08, 33);
      strut([a[0], y0, a[1]], [b[0], y1, b[1]], 0.065, 33);
    }
  }
  for (const y of [4.0, 7.0]) strut([gx + gw, y, gz + gw], [-0.65, y, -0.35], 0.16, 33);
  strut([gx, 9.1, gz], [gx, 10.5, gz], 0.09, 34);
  // Treibstofftanks und Kontrollgebaeude
  for (const z of [1.5, 2.8]) p15Lathe(m, -2.8, z, [[0.0, 0.35], [0.52, 0.65], [0.52, 1.65], [0.0, 2.05]], 10, 31);
  m.box(2.65, 0.35, 1.25, 3.85, 1.45, 2.65, 35);
  m.box(2.55, 1.45, 1.15, 3.95, 1.62, 2.75, 34);

  const solidCount = m.i.length;
  // Transparente Effekte
  p15Ring(m, 3.05, 3.32, 2.0, 48, 28);
  p15Lathe(m, 0, 0, [[1.15, 0.9], [0.72, 10.5], [0.30, 23.0]], 16, 38);
  p15Ring(m, 1.45, 1.85, 1.0, 36, 39);
  p15Ring(m, 4.75, 5.05, 0.10, 48, 40);
  const d = m.data();
  d.solidCount = solidCount;
  return d;
}

// ============================ Phase 19: Siedlungs-Meshes ============================
function p19Lathe(m, cx, cz, profile, seg, part) {
  for (let j = 0; j < profile.length - 1; j++) {
    const [r0, y0] = profile[j], [r1, y1] = profile[j + 1];
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2, am = (a0 + a1) * 0.5;
      const dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1;
      const n = [Math.cos(am) * dy / l, -dr / l, Math.sin(am) * dy / l];
      const A = [cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0];
      const B = [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0];
      const C = [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1];
      const D = [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1];
      m.quad(A, B, C, D, n, part);
    }
  }
}
function p19Dome(m, x, z, r, y, h, part, seg = 10) {
  const p = [];
  for (let j = 0; j <= 4; j++) { const a = j / 4 * Math.PI / 2; p.push([Math.cos(a) * r, y + Math.sin(a) * h]); }
  p19Lathe(m, x, z, p, seg, part);
}
function p19Fine(m, fn) {
  const start = m.v.length;
  fn();
  for (let i = start + 6; i < m.v.length; i += 7) m.v[i] += 32;
}
function p19Spire(m, x, z, r, y, h, part = 1) {
  p19Lathe(m, x, z, [[r, y], [0, y + h]], 4, part);
}
function p19Flag(m, x, y, z, h = 0.55) {
  m.box(x - 0.025, y, z - 0.025, x + 0.025, y + h, z + 0.025, 3);
  m.box(x + 0.025, y + h - 0.22, z - 0.015, x + 0.34, y + h - 0.02, z + 0.015, 11);
}
function p19Door(m, z, w = 0.20, h = 0.38, y = 0) {
  m.box(-w / 2, y, z, w / 2, y + h, z + 0.025, 3);
}
function p19Temple(m, x, z, w, d, y, h, roofPart = 1) {
  m.box(x - w / 2, y, z - d / 2, x + w / 2, y + 0.16, z + d / 2, 2);
  m.box(x - w * 0.34, y + 0.16, z - d * 0.32, x + w * 0.34, y + h, z + d * 0.25, 0);
  for (let k = 0; k < 4; k++) {
    const cx = x - w * 0.40 + k * w * 0.80 / 3;
    for (const s of [-1, 1]) m.cylinder(cx, z + s * d * 0.39, 0.065, y + 0.16, y + h, 6, 2);
  }
  m.box(x - w / 2, y + h, z - d / 2, x + w / 2, y + h + 0.13, z + d / 2, 2);
  m.gableRoof(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h + 0.13, 0.38, roofPart, 2);
}
function p19Clock(m, x, y, z, r = 0.17) {
  m.box(x - r, y - r, z, x + r, y + r, z + 0.035, 14);
  m.box(x - 0.018, y, z + 0.036, x + 0.018, y + r * 0.72, z + 0.05, 3);
  m.box(x, y - 0.018, z + 0.036, x + r * 0.55, y + 0.018, z + 0.05, 3);
}

function p19BuildMeshes() {
  const defs = {};
  const save = (name, m) => {
    const d = m.data();
    let hx = 0, hz = 0, top = 0;
    for (let i = 0; i < d.vertices.length; i += 7) {
      hx = Math.max(hx, Math.abs(d.vertices[i]));
      hz = Math.max(hz, Math.abs(d.vertices[i + 2]));
      top = Math.max(top, d.vertices[i + 1]);
    }
    d.hx = hx; d.hz = hz; d.top = top;
    defs[name] = d;
  };
  const foundation = (m, w, d) => m.box(-w / 2, -3.0, -d / 2, w / 2, 0.08, d / 2, 4);

  for (let e = 0; e < 4; e++) {
    {
      const m = new MeshBuilder();
      foundation(m, 0.94, 0.72);
      m.box(-0.44, 0.08, -0.33, 0.44, 0.55, 0.33, 0);
      m.gableRoof(-0.51, 0.51, -0.40, 0.40, 0.55, e === 1 ? 0.46 : 0.36, 1, 0);
      p19Door(m, 0.335, 0.18, 0.34, 0.08);
      p19Fine(m, () => {
        m.box(0.20, 0.62, -0.18, 0.33, 1.08, -0.05, 4);
        m.box(0.18, 1.08, -0.20, 0.35, 1.12, -0.03, 2);
        m.box(-0.51, 0.94, -0.025, 0.51, 0.98, 0.025, 2);
      });
      save(e + "_cottage", m);
    }
    {
      const m = new MeshBuilder();
      foundation(m, 0.98, 0.80);
      if (e === 0) {
        m.box(-0.46, 0.08, -0.37, 0.46, 0.88, 0.37, 0);
        m.box(-0.50, 0.88, -0.40, 0.50, 0.96, 0.40, 2);
        m.gableRoof(-0.50, 0.50, -0.40, 0.40, 0.96, 0.28, 1, 2);
        p19Door(m, 0.375, 0.22, 0.43, 0.08);
      } else if (e === 1) {
        m.box(-0.43, 0.08, -0.34, 0.43, 0.62, 0.34, 0);
        m.box(-0.47, 0.62, -0.38, 0.47, 1.18, 0.38, 0);
        m.gableRoof(-0.51, 0.51, -0.42, 0.42, 1.18, 0.57, 1, 0);
        p19Door(m, 0.345, 0.21, 0.40, 0.08);
      } else if (e === 2) {
        m.box(-0.46, 0.08, -0.37, 0.46, 1.35, 0.37, 0);
        m.box(-0.50, 1.35, -0.40, 0.50, 1.43, 0.40, 2);
        m.gableRoof(-0.50, 0.50, -0.40, 0.40, 1.43, 0.36, 1, 0);
        p19Door(m, 0.375, 0.22, 0.43, 0.08);
      } else {
        m.box(-0.46, 0.08, -0.37, 0.46, 1.30, 0.37, 0);
        m.box(-0.50, 1.30, -0.40, 0.50, 1.40, 0.40, 2);
        m.box(-0.36, 1.40, -0.28, 0.36, 1.44, 0.28, 1);
        p19Door(m, 0.375, 0.24, 0.43, 0.08);
      }
      p19Fine(m, () => {
        if (e < 3) m.box(-0.32, 1.05, -0.20, -0.20, e === 1 ? 1.83 : e === 2 ? 1.88 : 1.30, -0.08, 4);
        else {
          m.box(-0.32, 1.44, -0.18, 0.02, 1.62, 0.12, 12);
          m.box(-0.40, 0.68, 0.37, 0.40, 0.73, 0.43, 2);
        }
        m.box(-0.48, 0.60, -0.385, 0.48, 0.65, 0.385, 2);
      });
      save(e + "_house", m);
    }
    {
      // Kleinstadt: zentraler Kirch- oder Rathausturm
      const m = new MeshBuilder();
      foundation(m, 1.65, 1.25);
      if (e === 0) {
        p19Temple(m, 0, 0, 1.60, 1.20, 0.08, 0.95);
        m.box(-0.28, 0.08, -0.28, 0.28, 2.05, 0.28, 0);
        m.box(-0.36, 2.05, -0.36, 0.36, 2.16, 0.36, 2);
        for (const x of [-0.25, 0.25]) for (const z of [-0.25, 0.25]) m.box(x - 0.05, 2.16, z - 0.05, x + 0.05, 2.55, z + 0.05, 2);
        m.pyramid(-0.40, 0.40, -0.40, 0.40, 2.55, 0.55, 1);
      } else if (e === 1) {
        m.box(-0.78, 0.08, -0.48, 0.35, 1.05, 0.48, 0);
        m.gableRoof(-0.82, 0.38, -0.54, 0.54, 1.05, 0.60, 1, 0);
        m.box(0.10, 0.08, -0.34, 0.78, 2.35, 0.34, 0);
        m.box(0.04, 2.35, -0.40, 0.84, 2.46, 0.40, 2);
        m.pyramid(0.04, 0.84, -0.40, 0.40, 2.46, 1.15, 1);
        m.box(0.32, 1.85, 0.34, 0.56, 2.20, 0.365, 3);
        p19Door(m, 0.485, 0.28, 0.55, 0.08);
      } else if (e === 2) {
        m.box(-0.80, 0.08, -0.56, 0.80, 1.15, 0.56, 0);
        m.gableRoof(-0.84, 0.84, -0.60, 0.60, 1.15, 0.42, 1, 2);
        m.box(-0.32, 0.08, -0.30, 0.32, 2.65, 0.34, 0);
        m.box(-0.39, 2.65, -0.37, 0.39, 2.77, 0.41, 2);
        m.pyramid(-0.39, 0.39, -0.37, 0.41, 2.77, 0.72, 12);
        p19Clock(m, 0, 2.30, 0.345, 0.20);
      } else {
        m.box(-0.80, 0.08, -0.56, 0.80, 0.95, 0.56, 0);
        m.box(-0.84, 0.95, -0.60, 0.84, 1.05, 0.60, 2);
        m.box(-0.34, 1.05, -0.34, 0.34, 2.65, 0.34, 5);
        m.box(-0.43, 2.65, -0.43, 0.43, 2.78, 0.43, 2);
        m.pyramid(-0.43, 0.43, -0.43, 0.43, 2.78, 0.48, 1);
        p19Clock(m, 0, 2.25, 0.345, 0.19);
      }
      save(e + "_town", m);
    }
    {
      // Stadtzentrum
      const m = new MeshBuilder();
      foundation(m, 2.45, 1.85);
      if (e === 0) {
        m.box(-1.20, 0.08, -0.90, 1.20, 0.22, 0.90, 4);
        p19Temple(m, 0, -0.12, 2.25, 1.48, 0.22, 1.25);
        p19Fine(m, () => {
          m.box(-0.65, 0.08, 0.64, 0.65, 0.16, 0.91, 2);
          m.cylinder(0, -0.12, 0.10, 1.98, 2.25, 6, 6);
        });
      } else if (e === 1) {
        m.box(-1.12, 0.08, -0.65, 0.65, 1.45, 0.65, 0);
        m.gableRoof(-1.18, 0.70, -0.72, 0.72, 1.45, 0.85, 1, 0);
        for (const z of [-0.48, 0.48]) {
          m.box(0.40, 0.08, z - 0.32, 1.08, 2.65, z + 0.32, 0);
          m.pyramid(0.34, 1.14, z - 0.38, z + 0.38, 2.65, 1.05, 1);
        }
        m.box(-0.55, 0.08, -0.86, -0.05, 1.25, 0.86, 0);
        m.pyramid(-0.60, 0.0, -0.90, 0.90, 1.25, 0.65, 1);
      } else if (e === 2) {
        m.box(-1.18, 0.08, -0.76, 1.18, 1.40, 0.76, 0);
        m.box(-1.23, 1.40, -0.81, 1.23, 1.52, 0.81, 2);
        m.gableRoof(-1.20, 1.20, -0.78, 0.78, 1.52, 0.40, 1, 2);
        m.cylinder(0, 0, 0.48, 1.52, 2.15, 10, 2);
        p19Dome(m, 0, 0, 0.55, 2.15, 0.75, 1);
        m.cylinder(0, 0, 0.06, 2.90, 3.25, 6, 6);
        for (const x of [-0.65, -0.22, 0.22, 0.65]) m.cylinder(x, 0.82, 0.07, 0.08, 1.15, 6, 2);
        m.box(-0.82, 1.15, 0.72, 0.82, 1.27, 0.92, 2);
      } else {
        m.box(-1.18, 0.08, -0.85, 1.18, 0.65, 0.85, 2);
        m.box(-0.65, 0.65, -0.55, 0.65, 3.05, 0.55, 5);
        for (const x of [-0.68, 0.68]) m.box(x - 0.06, 0.65, -0.58, x + 0.06, 3.12, 0.58, 2);
        m.box(-0.76, 3.05, -0.65, 0.76, 3.20, 0.65, 2);
        m.box(-0.40, 3.20, -0.35, 0.40, 3.48, 0.35, 0);
        m.box(-1.10, 0.65, -0.75, -0.78, 0.72, 0.75, 9);
        m.box(0.78, 0.65, -0.75, 1.10, 0.72, 0.75, 9);
        p19Flag(m, 0, 3.48, 0, 0.55);
      }
      save(e + "_city", m);
    }
    {
      // Metropole
      const m = new MeshBuilder();
      foundation(m, 3.10, 2.65);
      if (e === 0) {
        m.box(-1.52, 0.08, -1.28, 1.52, 0.48, 1.28, 4);
        m.box(-1.38, 0.48, -1.14, 1.38, 0.72, 1.14, 2);
        p19Temple(m, 0, -0.18, 2.35, 1.65, 0.72, 1.65);
        for (const x of [-1.20, 1.20]) for (const z of [-0.98, 0.98]) {
          m.box(x - 0.25, 0.48, z - 0.25, x + 0.25, 1.65, z + 0.25, 0);
          m.box(x - 0.29, 1.65, z - 0.29, x + 0.29, 1.77, z + 0.29, 2);
        }
        m.box(-0.55, 0.08, 1.14, 0.55, 0.30, 1.32, 2);
        m.cylinder(0, -0.18, 0.12, 2.88, 3.30, 8, 6);
        p19Flag(m, 1.20, 1.77, 0.98, 0.65);
      } else if (e === 1) {
        m.box(-1.38, 0.08, -0.65, 0.55, 1.85, 0.65, 0);
        m.gableRoof(-1.43, 0.60, -0.72, 0.72, 1.85, 1.05, 1, 0);
        m.box(-0.65, 0.08, -1.20, 0.05, 1.65, 1.20, 0);
        m.box(-0.62, 1.65, -0.34, 0.02, 3.20, 0.34, 0);
        m.pyramid(-0.68, 0.08, -0.40, 0.40, 3.20, 1.65, 12);
        for (const z of [-0.48, 0.48]) {
          m.box(0.48, 0.08, z - 0.32, 1.15, 3.35, z + 0.32, 0);
          m.box(0.42, 3.35, z - 0.38, 1.21, 3.48, z + 0.38, 2);
          m.pyramid(0.42, 1.21, z - 0.38, z + 0.38, 3.48, 1.45, 1);
        }
        m.box(-1.48, 0.08, 0.72, -0.82, 2.25, 1.28, 4);
        m.box(-1.52, 2.25, 0.68, -0.78, 2.38, 1.32, 2);
        p19Flag(m, -1.15, 2.38, 1.0, 0.65);
        p19Fine(m, () => {
          for (const x of [-1.20, -0.85, 0.25]) for (const s of [-1, 1])
            m.box(x - 0.07, 0.08, s > 0 ? 0.65 : -0.88, x + 0.07, 1.35, s > 0 ? 0.88 : -0.65, 2);
        });
      } else if (e === 2) {
        m.box(-1.48, 0.08, -0.95, 1.05, 1.65, 0.95, 0);
        m.box(-1.52, 1.65, -1.00, 1.10, 1.78, 1.00, 2);
        m.gableRoof(-1.48, 1.05, -0.95, 0.95, 1.78, 0.48, 12, 2);
        m.box(-0.48, 0.08, -0.42, 0.38, 3.65, 0.44, 0);
        m.box(-0.56, 3.65, -0.50, 0.46, 3.80, 0.52, 2);
        p19Dome(m, -0.05, 0.01, 0.48, 3.80, 0.70, 12);
        m.cylinder(-0.05, 0.01, 0.05, 4.50, 4.95, 6, 6);
        p19Clock(m, -0.05, 3.15, 0.445, 0.29);
        for (const z of [-0.72, 0.72]) {
          p19Lathe(m, 1.30, z, [[0.22, 0.08], [0.15, 3.65], [0.19, 3.65], [0.19, 3.82], [0, 3.82]], 8, 4);
        }
        p19Fine(m, () => {
          for (const x of [-1.25, -0.90, 0.65, 0.95]) m.box(x - 0.05, 0.08, 0.95, x + 0.05, 1.65, 1.01, 2);
        });
      } else {
        m.box(-1.50, 0.08, -1.25, 1.50, 0.55, 1.25, 2);
        m.box(-0.85, 0.55, -0.78, 0.85, 4.25, 0.78, 5);
        for (const x of [-0.88, 0.88]) m.box(x - 0.06, 0.55, -0.82, x + 0.06, 4.30, 0.82, 2);
        m.box(-0.62, 4.25, -0.56, 0.62, 5.35, 0.56, 5);
        m.box(-0.68, 5.35, -0.62, 0.68, 5.48, 0.62, 2);
        m.box(-0.34, 5.48, -0.30, 0.34, 5.90, 0.30, 2);
        m.cylinder(0, 0, 0.055, 5.90, 6.85, 6, 6);
        m.box(-1.40, 0.55, -0.85, -0.98, 2.15, 0.85, 0);
        m.box(0.98, 0.55, -0.85, 1.40, 1.65, 0.85, 0);
      }
      save(e + "_metro", m);
    }
    {
      // Inneres Metropolenquartier
      const m = new MeshBuilder();
      foundation(m, 1.10, 1.00);
      if (e === 0) {
        m.box(-0.52, 0.08, -0.46, 0.52, 1.25, 0.46, 0);
        m.box(-0.56, 1.25, -0.50, 0.56, 1.36, 0.50, 2);
        m.pyramid(-0.55, 0.55, -0.49, 0.49, 1.36, 0.38, 1);
        p19Door(m, 0.465, 0.25, 0.48, 0.08);
      } else if (e === 1) {
        m.box(-0.50, 0.08, -0.44, 0.50, 1.65, 0.44, 0);
        m.gableRoof(-0.55, 0.55, -0.49, 0.49, 1.65, 0.75, 1, 0);
        m.box(0.18, 0.08, 0.10, 0.50, 2.05, 0.44, 4);
        m.pyramid(0.14, 0.54, 0.06, 0.48, 2.05, 0.60, 12);
      } else if (e === 2) {
        m.box(-0.52, 0.08, -0.46, 0.52, 1.85, 0.46, 0);
        m.box(-0.56, 1.85, -0.50, 0.56, 1.96, 0.50, 2);
        m.pyramid(-0.54, 0.54, -0.48, 0.48, 1.96, 0.40, 12);
        p19Fine(m, () => m.box(0.25, 1.85, -0.30, 0.40, 2.65, -0.15, 4));
      } else {
        m.box(-0.52, 0.08, -0.46, 0.52, 2.65, 0.46, 5);
        m.box(-0.55, 2.65, -0.49, 0.55, 2.77, 0.49, 2);
        m.box(-0.34, 2.77, -0.30, 0.34, 3.10, 0.30, 0);
        p19Fine(m, () => {
          for (const y of [0.85, 1.70]) m.box(-0.535, y, -0.475, 0.535, y + 0.06, 0.475, 2);
          m.box(-0.04, 3.10, -0.04, 0.04, 3.55, 0.04, 12);
        });
      }
      save(e + "_block", m);
    }
  }

  {
    const m = new MeshBuilder();
    p19Lathe(m, 0, 0, [[1, -0.65], [1, 0.035], [0, 0.035]], 16, 7);
    save("plaza", m);
  }
  {
    const m = new MeshBuilder();
    m.cylinder(0, 0, 0.40, -0.25, 0.16, 10, 4);
    m.cylinder(0, 0, 0.31, 0.16, 0.18, 10, 8);
    m.cylinder(0, 0, 0.09, 0.18, 0.48, 6, 2);
    p19Lathe(m, 0, 0, [[0.06, 0.40], [0.23, 0.50], [0.23, 0.54], [0, 0.54]], 8, 2);
    save("fountain", m);
  }
  {
    const m = new MeshBuilder();
    m.box(-0.5, -0.8, -0.5, 0.5, 1.0, 0.5, 4);
    m.box(-0.5, 1.0, -0.5, 0.5, 1.12, 0.5, 2);
    save("wall", m);
  }
  {
    const m = new MeshBuilder();
    m.box(-0.5, -0.65, -0.5, 0.5, 0.06, 0.5, 13);
    save("boulevard", m);
  }
  {
    const m = new MeshBuilder();
    m.cylinder(0, 0, 0.30, -0.6, 0.65, 6, 4);
    m.box(-0.34, 0.65, -0.34, 0.34, 0.75, 0.34, 2);
    m.pyramid(-0.34, 0.34, -0.34, 0.34, 0.75, 0.38, 1);
    save("gate", m);
  }
  {
    const m = new MeshBuilder();
    m.cylinder(0, 0, 0.055, -0.15, 0.35, 5, 3);
    p19Lathe(m, 0, 0, [[0, 0.25], [0.25, 0.43], [0.22, 0.68], [0, 0.95]], 6, 9);
    save("tree", m);
  }
  {
    const m = new MeshBuilder();
    m.cylinder(0, 0, 0.035, -0.1, 0.65, 5, 12);
    m.box(-0.08, 0.65, -0.08, 0.08, 0.80, 0.08, 14);
    m.pyramid(-0.11, 0.11, -0.11, 0.11, 0.80, 0.08, 12);
    save("lamp", m);
  }
  {
    const m = new MeshBuilder();
    m.box(-0.20, -0.10, -0.15, 0.08, 0.22, 0.15, 3);
    m.cylinder(0.20, 0.02, 0.11, -0.10, 0.28, 6, 4);
    save("props", m);
  }
  {
    const m = new MeshBuilder();
    p19Lathe(m, 0, 0, [[0, -0.7], [0.65, -0.45], [1, 0], [0.65, 0.5], [0, 0.75]], 6, 10);
    save("smoke", m);
  }
  return defs;
}
