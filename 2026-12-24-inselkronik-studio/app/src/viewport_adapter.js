import { mapNames, legacyMapNames } from "./phase29_identity.js";
import { installPhase25Renderer } from "./phase25_renderer.js";
import { installPhase26Renderer } from "./phase26_renderer.js";
import { installPhase27Renderer } from "./phase27_renderer.js";
import { installPhase28Renderer } from "./phase28_renderer.js";
import { installPhase30Renderer } from "./phase30_renderer.js";
// viewport_adapter.js — Kopplung von Weltarchitekt IKS3 an Kartenwerk WebGL2-3D (mit 2D-Canvas-Fallback, 11 Layer, 0 Eszett)
import * as MapEngineModule from "./webgl/map_engine.js";
const { MapEngine, OVERLAYS, OVERLAY_ALIASES_P10, OVERLAY_ALIASES_P11, BRUSH_TOOLS } = MapEngineModule;
// Chunk 115: Phase-12-Aliase nur vorhanden, wenn Kartenwerk v12 integriert ist (defensiv).
const OVERLAY_ALIASES_P12 = MapEngineModule.OVERLAY_ALIASES_P12 || {
  urban: "urbanization", urbanisation: "urbanization", urbanization_rate: "urbanization", urbanizationRate: "urbanization",
  socialUnrest: "social_unrest", social_tension: "social_unrest", net_migration: "migration", netMigration: "migration",
};
export const PHASE12_OVERLAYS = ["urbanization", "social_unrest", "migration"];
// Chunk 119: Phase-13-Aliase & Overlays 26-28 (energy_balance, emissions, grid_stress).
const OVERLAY_ALIASES_P13 = MapEngineModule.OVERLAY_ALIASES_P13 || {
  energyBalance: "energy_balance", grid_balance: "energy_balance", gridBalance: "energy_balance",
  emissions_mt: "emissions", co2: "emissions", co2_emissions: "emissions",
  gridStress: "grid_stress", blackout_risk: "grid_stress", blackoutRisk: "grid_stress",
};
export const PHASE13_OVERLAYS = ["energy_balance", "emissions", "grid_stress"];
// Chunk 122: Phase-14-Aliase & Overlays 29-31 (hazard_risk, disaster_damage, resilience_index).
const OVERLAY_ALIASES_P14 = MapEngineModule.OVERLAY_ALIASES_P14 || {
  hazardRisk: "hazard_risk", disasterDamage: "disaster_damage", resilienceIndex: "resilience_index",
};
export const PHASE14_OVERLAYS = ["hazard_risk", "disaster_damage", "resilience_index"];
// Chunk 125: Phase-15-Aliase & Overlays 32-34 (public_trust, info_security, media_reach).
const OVERLAY_ALIASES_P15 = MapEngineModule.OVERLAY_ALIASES_P15 || {
  publicTrust: "public_trust", institutional_trust: "public_trust",
  infoSecurity: "info_security", cybersecurity: "info_security",
  mediaReach: "media_reach", media_connectivity: "media_reach",
};
export const PHASE15_OVERLAYS = ["public_trust", "info_security", "media_reach"];
// Chunk 128: Phase-16-Aliase & Overlays 35-37 (health_index, epidemic_risk, care_capacity).
const OVERLAY_ALIASES_P16 = MapEngineModule.OVERLAY_ALIASES_P16 || {
  healthIndex: "health_index",
  epidemicRisk: "epidemic_risk", outbreak_risk: "epidemic_risk",
  careCapacity: "care_capacity",
};
export const PHASE16_OVERLAYS = ["health_index", "epidemic_risk", "care_capacity"];
export const PHASE17_OVERLAYS = ["rule_of_law", "crime_rate", "corruption_index"];
export const PHASE18_OVERLAYS = ["human_capital", "research_output", "orbital_coverage"];
export { BRUSH_TOOLS };
import { overviewDistanceForAspect } from "./webgl/camera.js";
import { createLayerVisibilityState, normalizeLayerVisibility, MAP_VISUAL_PRESETS, detectPresetName, resolveVisibleThematicPhases } from "./phase20_layers.js";

// Chunk 66: Fokus-Kamera (Provinz-Fokus aus Handelsrouten, Krisen, Einheiten, Chronik)
export const FOCUS_DISTANCE = 95;
export const FOCUS_PITCH_RAD = 0.85;
export const FOCUS_DURATION_MS = 350;

// Chunk 68: Grafik-/Atmosphaeren-Steuerung (Kartenwerk Phase 2)
export const QUALITY_PRESET_IDS = ["low", "medium", "high", "ultra"];
export const SEASON_MODES = ["auto", "spring", "summer", "autumn", "winter"];
export const TRADE_PULSE_MODES = ["off", "subtle", "full"];
export const QUALITY_STORAGE_KEY = "iks3-quality-preset";

const N = 256;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Phase 19 (v19.0): 4 Siedlungs-Ausbaustufen, Zoom-LOD & zoom-gestaffelte Orts-Labels
export const SETTLEMENT_LOD_MODES = ["auto", "overview", "detailed"];
export const SETTLEMENT_TIER_SYMBOLS = ["○", "▪", "◆", "●"];
export const SETTLEMENT_TIER_THRESHOLDS = [0, 700, 1300, 2500];
const SETTLEMENT_TIER_NAMES_DE = ["Dorf", "Kleinstadt", "Stadt", "Metropole"];
const SETTLEMENT_TIER_NAMES_EN = ["Village", "Town", "City", "Metropolis"];

function formatPopByLang(pop, lang) {
  const n = Math.max(0, Math.round(Number(pop) || 0));
  const sep = lang === "en" ? "," : "'";
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

function settlementTierName(tier, lang) {
  const idx = clamp(Math.round(Number(tier) || 0), 0, 3);
  return (lang === "en" ? SETTLEMENT_TIER_NAMES_EN : SETTLEMENT_TIER_NAMES_DE)[idx];
}

// Chunk 115: Overlays 23-25 (urbanization, social_unrest, migration) auch dann freigeben, wenn map_engine.js sie noch nicht kennt.
export const ALL_LAYERS = [...OVERLAYS, ...PHASE12_OVERLAYS.filter((o) => !OVERLAYS.includes(o)), ...PHASE13_OVERLAYS.filter((o) => !OVERLAYS.includes(o)), ...PHASE14_OVERLAYS.filter((o) => !OVERLAYS.includes(o)), ...PHASE15_OVERLAYS.filter((o) => !OVERLAYS.includes(o)), ...PHASE16_OVERLAYS.filter((o) => !OVERLAYS.includes(o)), ...PHASE17_OVERLAYS.filter((o) => !OVERLAYS.includes(o)), ...PHASE18_OVERLAYS.filter((o) => !OVERLAYS.includes(o))];
installPhase25Renderer(ALL_LAYERS);
installPhase26Renderer(ALL_LAYERS);
installPhase27Renderer(ALL_LAYERS);
installPhase28Renderer(ALL_LAYERS);
installPhase30Renderer(ALL_LAYERS);

const NATION_NAMES_DE = [
  "Krone von Valdoria",
  "Republik Aurelia",
  "Bund von Solaria",
  "Mark Nordwacht",
  "Liga von Korinth",
  "Reich Tharion",
  "Herzogtum Caldara",
  "Freistaat Verena",
  "Pakt von Osteria",
  "Fürstentum Alpinia",
  "Hanse von Maris",
  "Union von Belvedere",
  "Dominion Kestrel",
  "Konföderation Silvan",
  "Königreich Montara",
  "Souveränität Eldor",
];

const NATION_NAMES_EN = [
  "Crown of Valdoria",
  "Republic of Aurelia",
  "League of Solaria",
  "March of Northwatch",
  "Corinthian League",
  "Tharion Empire",
  "Duchy of Caldara",
  "Free State Verena",
  "Osteria Pact",
  "Principality of Alpinia",
  "Hanse of Maris",
  "Belvedere Union",
  "Kestrel Dominion",
  "Silvan Confederacy",
  "Kingdom of Montara",
  "Eldor Sovereignty",
];

const CITY_PREFIX = ["Port ", "Neu-", "Alt-", "St. ", "Burg ", "Hafen ", "Markt ", "Kron", "Val", "Sol", "Nord", "Ost", "West", "Süd", "Hoch", "See", "Eis"];
const CITY_SUFFIX = ["haven", "stadt", "burg", "felden", "stein", "brück", "holm", "berg", "wacht", "furt", "eck", "thal", "au", "gard", "heim"];

function nationName(id, lang = "de-CH") {
  const list = lang === "en" ? NATION_NAMES_EN : NATION_NAMES_DE;
  return list[id % list.length] + (id >= list.length ? " " + (Math.floor(id / list.length) + 1) : "");
}

function cityName(provId, isCapital) {
  const pre = CITY_PREFIX[(provId * 7 + 3) % CITY_PREFIX.length];
  const suf = CITY_SUFFIX[(provId * 13 + 5) % CITY_SUFFIX.length];
  const base = pre.endsWith(" ") || pre.endsWith("-") ? pre + suf[0].toUpperCase() + suf.slice(1) : pre + suf;
  return isCapital ? base : base;
}

// ------------------------------------------------------------------ 2D Fallback Paletten
const BIOME_RGB = [
  [14, 42, 74], [30, 88, 118], [94, 146, 72], [52, 108, 62],
  [134, 128, 92], [108, 136, 76], [198, 174, 118], [166, 178, 184],
  [126, 116, 100], [218, 224, 232], [74, 138, 92],
];

const EPOCH_TINT = {
  antiquity: [1.04, 1.0, 0.93],
  medieval: [1.0, 1.0, 1.0],
  industrial: [0.95, 0.95, 0.98],
  modern: [0.96, 1.02, 1.04],
};

function lerpRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function ramp3Rgb(a, b, c, t) {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? lerpRgb(a, b, u * 2) : lerpRgb(b, c, (u - 0.5) * 2);
}

// ------------------------------------------------------------------ IKS3 -> MapEngine Konverter
const MAP_LEGACY = {
  ...legacyMapNames(),
  province: (id) => cityName(id, false),
  nation: (id, lang) => nationName(id, lang),
  repeatedNation: (id) => id >= NATION_NAMES_DE.length,
  reservedNations: [...NATION_NAMES_DE, ...NATION_NAMES_EN],
};

function buildWorldFromIKS3(snap, lang = "de-CH", sim = null) {
  const names = mapNames(sim, snap, lang, MAP_LEGACY);
  const cells = N * N;
  const hmRaw = snap.heightmap;
  const bmRaw = snap.biomemap;
  const pidRaw = snap.provinceIdMap;

  // 1. Exakte Meereshöhe aus provinceIdMap bestimmen
  let waterMax = 0, landMin = 255;
  for (let i = 0; i < cells; i++) {
    const hv = hmRaw[i];
    if (pidRaw[i] === 0xFFFF) {
      if (hv > waterMax) waterMax = hv;
    } else {
      if (hv < landMin) landMin = hv;
    }
  }
  if (landMin > waterMax + 40 || waterMax === 0) {
    waterMax = 107; landMin = 107;
  }
  const seaCut = (waterMax + landMin) * 0.5;

  // 2. Float32 Heightmap (Meter relativ zu Meeresspiegel 0.0) + sanfte Glättung gegen 8-Bit-Stufen
  const hTemp = new Float32Array(cells);
  for (let i = 0; i < cells; i++) {
    const h = hmRaw[i];
    if (pidRaw[i] === 0xFFFF) {
      const depthNorm = Math.max(0, (seaCut - h) / Math.max(1, seaCut));
      hTemp[i] = -(0.22 + depthNorm * 10.2);
    } else {
      const elevNorm = Math.max(0, (h - seaCut) / Math.max(1, 255 - seaCut));
      hTemp[i] = 0.16 + Math.pow(elevNorm, 1.3) * 14.0;
    }
  }
  const heightmap = new Float32Array(cells);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const idx = y * N + x;
      const isLand = pidRaw[idx] !== 0xFFFF;
      let sum = hTemp[idx] * 4, wSum = 4;
      const nbs = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
      for (const [nx, ny] of nbs) {
        if (nx >= 0 && ny >= 0 && nx < N && ny < N) {
          const ni = ny * N + nx;
          if ((pidRaw[ni] !== 0xFFFF) === isLand) {
            sum += hTemp[ni];
            wSum += 1;
          }
        }
      }
      let hf = sum / wSum;
      // Polish (a): Randzellen im Meer sanft absenken für unsichtbaren Plattenrand
      if (!isLand) {
        const edge = Math.min(x, N - 1 - x, y, N - 1 - y);
        if (edge < 12) {
          const t = 1 - edge / 12;
          hf = hf * (1 - t) + (-10.5) * t;
        }
      }
      heightmap[idx] = hf;
    }
  }

  // 3. Feuchte & Flussmaske aus realer biomemap
  const moisture = new Float32Array(cells);
  const riverMask = new Float32Array(cells);
  for (let i = 0; i < cells; i++) {
    const b = bmRaw[i];
    moisture[i] = b === 10 ? 0.78 : b === 3 ? 0.72 : b === 5 ? 0.54 : b === 2 ? 0.52 : b === 8 ? 0.36 : b === 9 ? 0.32 : b === 6 ? 0.14 : 0.45;
  }

  // 4. Handelsvolumen & Militär pro Provinz aus realen Routes, Armies, Fleets aggregieren
  const provTrade = new Float32Array(snap.provCount);
  for (const r of snap.routes) {
    if (r.fromProv < snap.provCount) provTrade[r.fromProv] += r.value;
    if (r.toProv < snap.provCount) provTrade[r.toProv] += r.value;
  }

  const provMil = new Float32Array(snap.provCount);
  const provSupSum = new Float32Array(snap.provCount);
  const provSupCnt = new Uint16Array(snap.provCount);
  for (const a of snap.armies) {
    if (a.provId < snap.provCount) {
      provMil[a.provId] += a.strength;
      provSupSum[a.provId] += a.supplyPct / 100;
      provSupCnt[a.provId] += 1;
    }
  }
  for (const f of snap.fleets) {
    if (f.provId < snap.provCount) {
      provMil[f.provId] += f.ships * 14;
      provSupSum[f.provId] += f.supplyPct / 100;
      provSupCnt[f.provId] += 1;
    }
  }

  // 5. Nationen + Ideologie aus realen Nationen-Kennzahlen ableiten
  const realms = snap.nations.map((n) => {
    const id = n.id;
    let ideology = id % 5;
    if (n.gini > 0.38) ideology = 1; // Imperial Autocracy
    else if (n.techCount >= 4) ideology = 4; // Technocratic
    else if (n.treasury > n.gdp * 0.55) ideology = 2; // Merchant Guilds
    return {
      id,
      name: names.nations.get(Number(id)) ?? nationName(id, lang),
      color: n.color,
      pop: n.pop,
      gdp: n.gdp,
      epoch: n.epoch,
      ideology,
    };
  });

  // 6. Provinzen (alle 400 aus WASM)
  const provinces = snap.provinces.map((p) => {
    const realm = realms[p.owner];
    const baseFert = p.biome === 10 ? 0.88 : p.biome === 5 ? 0.72 : p.biome === 2 ? 0.68 : p.biome === 8 ? 0.34 : p.biome === 9 ? 0.14 : 0.48;
    const fertility = clamp(baseFert * 0.65 + p.prosperity * 0.35, 0.05, 1.0);
    const garrison = provMil[p.id] + (p.hasCity ? p.cityLevel * 40 : 0);
    const supply = provSupCnt[p.id] > 0 ? provSupSum[p.id] / provSupCnt[p.id] : clamp(0.65 + p.prosperity * 0.35 - (p.hasFamine ? 0.4 : 0), 0.1, 1.0);
    return {
      id: p.id,
      name: names.provinces.get(Number(p.id)) ?? cityName(p.id, false),
      realm: p.owner,
      centroid: [p.cx - 127.5, p.cy - 127.5],
      cx: p.cx,
      cy: p.cy,
      biome: p.biome,
      isCoastal: p.isCoastal,
      hasCity: p.hasCity,
      cityLevel: p.cityLevel,
      population: p.pop,
      gdp: p.gdp,
      unrest: p.unrest,
      price: p.foodPrice,
      prosperity: p.prosperity,
      trade: provTrade[p.id],
      fertility,
      military: garrison,
      supply,
      culture: p.cultureId,
      ideology: realm ? realm.ideology : (p.owner % 5),
      // Chunk 68: Hunger (1) und Seuche (2) getrennt fuer Kartenwerks Krisen-Auren
      hasFamine: Boolean(p.hasFamine),
      hasPlague: Boolean(p.hasPlague),
      crisis: p.hasPlague ? 2 : (p.hasFamine || p.crisis === true || p.crisis === 1 ? 1 : 0),
    };
  });

  // 7. Städte (Hauptstadt = grösste Stadt pro Nation)
  const capByNation = new Map();
  for (let i = 0; i < snap.cities.length; i++) {
    const c = snap.cities[i];
    const prev = capByNation.get(c.owner);
    if (!prev || c.pop > prev.pop) capByNation.set(c.owner, { idx: i, pop: c.pop });
  }
  const cities = snap.cities.map((c, idx) => {
    const isCap = capByNation.get(c.owner)?.idx === idx;
    return {
      id: idx,
      province: c.provId,
      realm: c.owner,
      x: c.cx - 127.5,
      z: c.cy - 127.5,
      cx: c.cx,
      cy: c.cy,
      level: c.level,
      population: c.pop,
      capital: isCap,
      name: names.provinces.get(Number(c.provId)) ?? cityName(c.provId, isCap),
    };
  });

  // 8. Häfen für Küstenstädte (Richtung zur nächsten Wasserzelle bestimmen)
  const ports = [];
  for (let ci = 0; ci < cities.length; ci++) {
    const c = cities[ci];
    const prov = snap.provinces[c.province];
    if (!prov || !prov.isCoastal) continue;
    let bestD = 999, bx = 0, bz = 0;
    for (let dy = -9; dy <= 9; dy++) {
      for (let dx = -9; dx <= 9; dx++) {
        const gx = c.cx + dx, gy = c.cy + dy;
        if (gx < 1 || gy < 1 || gx >= N - 1 || gy >= N - 1) continue;
        if (pidRaw[gy * N + gx] === 0xFFFF) {
          const d = Math.hypot(dx, dy);
          if (d < bestD) { bestD = d; bx = dx; bz = dy; }
        }
      }
    }
    if (bestD < 10 && bestD > 0.1) {
      const dx = bx / bestD, dz = bz / bestD;
      const sx = c.x + dx * Math.max(0.8, bestD - 0.8);
      const sz = c.z + dz * Math.max(0.8, bestD - 0.8);
      ports.push({
        id: ports.length,
        city: ci,
        x: sx,
        z: sz,
        dx,
        dz,
        length: 2.2 + (c.capital ? 0.9 : 0),
      });
    }
  }

  // 9. Handelsrouten & Strassen aus realen snap.routes
  const sortedRoutes = [...snap.routes].sort((a, b) => b.value - a.value);
  const seaRoutes = [];
  const landRoutes = [];
  const roads = [];
  const seenPairs = new Set();

  for (const r of sortedRoutes) {
    const pA = snap.provinces[r.fromProv];
    const pB = snap.provinces[r.toProv];
    if (!pA || !pB || pA.id === pB.id) continue;
    const key = r.isSea
      ? "S:" + Math.min(r.fromProv, r.toProv) + "-" + Math.max(r.fromProv, r.toProv)
      : "L:" + Math.min(r.fromProv, r.toProv) + "-" + Math.max(r.fromProv, r.toProv);
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);

    const ax = pA.cx - 127.5, az = pA.cy - 127.5;
    const bx = pB.cx - 127.5, bz = pB.cy - 127.5;
    const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
    const dx = bx - ax, dz = bz - az;
    const dist = Math.hypot(dx, dz) || 1;

    if (r.isSea && seaRoutes.length < 44) {
      // Sanfter Bogen über das Meer
      const bend = Math.min(18, dist * 0.18) * ((r.fromProv % 2 === 0) ? 1 : -1);
      const cx = mx - (dz / dist) * bend;
      const cz = mz + (dx / dist) * bend;
      const pts = [];
      for (let k = 0; k <= 12; k++) {
        const t = k / 12;
        const u = 1 - t;
        pts.push([u * u * ax + 2 * u * t * cx + t * t * bx, u * u * az + 2 * u * t * cz + t * t * bz]);
      }
      seaRoutes.push({ points: pts, volume: r.volume, value: r.value, realm: pA.owner, international: pA.owner !== pB.owner });
    } else if (!r.isSea && landRoutes.length < 48) {
      const pts = [];
      const bend = Math.min(6, dist * 0.08) * ((r.fromProv % 2 === 0) ? 1 : -1);
      const cx = mx - (dz / dist) * bend;
      const cz = mz + (dx / dist) * bend;
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        const u = 1 - t;
        pts.push([u * u * ax + 2 * u * t * cx + t * t * bx, u * u * az + 2 * u * t * cz + t * t * bz]);
      }
      landRoutes.push({ points: pts, volume: r.volume, value: r.value, realm: pA.owner });
      if (roads.length < 36) roads.push({ points: pts });
    }
  }

  // 10. Schiffe (reale Flotten + Handelsschiffe auf den aktivsten Seerouten)
  const ships = [];
  for (let i = 0; i < snap.fleets.length; i++) {
    const f = snap.fleets[i];
    // Flotte in nahes Wasser vor der Provinz setzen
    let wx = f.cx - 127.5, wz = f.cy - 127.5;
    for (let rad = 2; rad <= 12; rad += 2) {
      let found = false;
      for (let a = 0; a < 8; a++) {
        const gx = Math.round(f.cx + Math.cos(a * Math.PI / 4) * rad);
        const gy = Math.round(f.cy + Math.sin(a * Math.PI / 4) * rad);
        if (gx >= 2 && gy >= 2 && gx < N - 2 && gy < N - 2 && pidRaw[gy * N + gx] === 0xFFFF) {
          wx = gx - 127.5; wz = gy - 127.5; found = true; break;
        }
      }
      if (found) break;
    }
    ships.push({ route: -1, x: wx, z: wz, realm: f.owner, kind: "warship", offset: (i * 0.27) % 1, speed: 0.04 });
  }
  const merchantCount = Math.min(20, seaRoutes.length);
  for (let i = 0; i < merchantCount; i++) {
    ships.push({ route: i, realm: seaRoutes[i].realm, kind: "merchant", offset: (i * 0.19) % 1, speed: 0.018 + (i % 4) * 0.004 });
  }

  // 11. Karawanen auf Landhandelsrouten
  const caravans = [];
  const cartCount = Math.min(18, landRoutes.length);
  for (let i = 0; i < cartCount; i++) {
    caravans.push({ road: i, offset: (i * 0.23) % 1, speed: 0.016 + (i % 3) * 0.004 });
  }

  // 12. Armeen (reale WASM-Armeen)
  const armies = snap.armies.map((a) => {
    const tp = snap.provinces[a.targetProv];
    return {
      id: a.id,
      realm: a.owner,
      x: a.cx - 127.5,
      z: a.cy - 127.5,
      targetX: tp ? tp.cx - 127.5 : a.cx - 127.5,
      targetZ: tp ? tp.cy - 127.5 : a.cy - 127.5,
      strength: a.strength,
      supplyPct: a.supplyPct,
    };
  });

  // 13. Schwerpunkte der Reiche (für kollisionsfreie Reichs-Beschriftungen im Politik-Layer)
  const realmCenters = realms.map((r) => {
    let sx = 0, sz = 0, cnt = 0;
    for (const p of provinces) {
      if (p.realm === r.id) {
        sx += p.centroid[0];
        sz += p.centroid[1];
        cnt++;
      }
    }
    return {
      realmId: r.id,
      name: r.name,
      color: r.color,
      x: cnt > 0 ? sx / cnt : 0,
      z: cnt > 0 ? sz / cnt : 0,
      provCount: cnt,
    };
  }).filter((rc) => rc.provCount > 0);

  // Adaptive Auto-Schneegrenze aus der tatsächlichen Land-Höhenverteilung (SNOW_REF = 20)
  const landHeights = [];
  for (let i = 0; i < cells; i++) {
    if (pidRaw[i] !== 0xFFFF && heightmap[i] > 0.05) landHeights.push(heightmap[i]);
  }
  landHeights.sort((a, b) => a - b);
  const lq = (p) => landHeights.length ? landHeights[Math.min(landHeights.length - 1, Math.floor(p * landHeights.length))] : 4.0;
  const autoSnowTable = [
    clamp(lq(0.95) / 20, 0.20, 0.58),          // Frühling: höchste Gipfel
    clamp((lq(0.995) + 1.5) / 20, 0.42, 0.85), // Sommer: grün / schneefrei
    clamp(lq(0.92) / 20, 0.18, 0.55),          // Herbst: Hochgipfel leicht angezuckert
    clamp((lq(0.50) + 0.3) / 20, 0.05, 0.35),  // Winter: Hochland, Hügel & Norden klar weiss
  ];

  return {
    heightmap,
    autoSnowTable,
    moisture,
    riverMask,
    provinceIds: snap.provinceIdMap,
    provinces,
    realms,
    realmCenters,
    cities,
    ports,
    roads,
    seaRoutes,
    landRoutes,
    ships,
    caravans,
    armies,
  };
}

function geometrySignature(snap) {
  let h = snap.provCount * 31 + snap.mapW * 7 + snap.mapH * 13;
  for (let i = 0; i < snap.heightmap.length; i += 257) {
    h = (h * 33 ^ snap.heightmap[i] ^ (snap.provinceIdMap[i] & 0xff)) >>> 0;
  }
  return h;
}

// ------------------------------------------------------------------ ViewportAdapter
export class ViewportAdapter {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.engine = null;
    this.labelsRoot = null;
    this._labelPool = [];
    this._settlementLodMode = "auto";
    this._lastLodBand = null;
    this._lastLodMode = "auto";
    this._visiblePlaceLabels = [];
    this._lodListeners = new Set();
    this.snapshot = null;
    this.world = null;
    this._geoSig = null;
    this.overlay = "politics";
    this.epoch = "antiquity";
    this._manualEpoch = false;
    this.selectedProv = null;
    this.hoveredProv = null;
    this.callbacks = {};
    this.rendererMode = "webgl2";
    this.lang = localStorage.getItem("playbot-lang") || "de-CH";

    // 2D fallback state
    this.cam = { x: 128, y: 128, zoom: 2.35 };
    this.dragging = false;
    this.dragMoved = false;
    this.dragStart = { x: 0, y: 0, cx: 128, cy: 128 };
    this._dirtyRaster = true;
    this._frameCount2d = 0;

    // Phase-3 Zustand & 2D-Fallback
    this._snowline = null;
    this._autoSnowTable = [0.38, 0.55, 0.36, 0.19];
    this._cloudsEnabled = true;
    this._monumentsEnabled = true;
    this._battles = { sieges: [], navalBattles: [] };
    this._battlesVisible = true;
    this._brushMode = { active: false, tool: "raise", radius: 6, applyEdits: false, strength: 0.35, biome: 2, realm: 0 };
    this._brushStrokes = 0;
    this._brushCallbacks = new Set();
    this._lastBrushStroke = null;

    // Chunk 97: Phase-7 Grafik (Jahreszeit aus Simulation, Wetter-Atmosphaere, 3D-Monumente, Praesentations-Orbit)
    this._phase7Sim = null;
    this._phase7Weather = [];
    this._phase7Monuments = [];
    this._autoOrbit = false;
    this._autoOrbitSpeed = null;
    this._phase7SyncCount = 0;

    // Chunk 101: Phase-8 Grafik (3D-Infrastruktur, Stadtstufen, Analyse-Overlays, Fokus-Kamera)
    this._phase8Sim = null;
    this._phase8SyncCount = 0;
    this._phase8InfraVisible = true;
    this._phase8Overlay = { infrastructure: [], unemployment: [], supply_bottleneck: [] };

    // Chunk 105: Phase-9 Grafik (Garnisonen, Fronten, Paktboegen, Atlas-Modus, Institutionen-/Korruptions-/Nachschub-Overlay)
    this._phase9Sim = null;
    this._phase9SyncCount = 0;
    this._phase9Atlas = false;
    this._phase9Layers = { military: true, pacts: true };
    this._phase9Overlay = { institutions: [], corruption: [], supply_lines: [] };
    this._phase10Sim = null;
    this._phase10Ecology = [];
    this._phase10Overlay = { cultural_influence: [], literacy: [], ecology: [] };
    this._phase10EcologyFXVisible = true;
    this._phase10Bookmarks = [];
    this._phase10SyncCount = 0;
    this._phase11Sim = null;
    this._phase11Routes = [];
    this._phase11Ports = [];
    this._phase11Overlay = { finance: [], maritime_trade: [], tech_level: [] };
    this._phase11MaritimeVisible = true;
    this._phase11SyncCount = 0;
  }

  mount(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.labelsRoot = document.getElementById("mapLabels");
    const markUser = () => { this._userAdjustedCamera = true; };
    canvas.addEventListener("wheel", markUser, { passive: true });
    canvas.addEventListener("pointerdown", markUser);

    // Versuch 1: Kartenwerk WebGL2-3D Engine
    try {
      this.engine = new MapEngine(canvas, {
        overlay: this.overlay,
        epoch: this.epoch,
        preserveDrawingBuffer: true,
        onHover: (pid) => {
          this.hoveredProv = pid;
          this.callbacks.onHoverProvince?.(pid);
        },
        onSelect: (pid) => {
          this.selectedProv = pid;
          this.callbacks.onSelectProvince?.(pid);
        },
        onFrame: () => {
          this._updateLabels3D();
          this._checkLodBandChanged();
        },
        onBrushStroke: (stroke) => {
          this._handleBrushStroke(stroke);
        },
        // Chunk 85 (Phase 5): Strategie-Layer standardmaessig AUS (Engine-Standard fuer Blockaden/Frontlinien waere AN)
        showBlockades: false,
        showFrontlines: false,
        showMigrationFlows: false,
      });
      this.rendererMode = "webgl2";
      this.cameraPreset = "overview";
      this._p20Apply();
      this.engine.setCamera({ targetX: 0, targetZ: 6, distance: this.overviewDistance(), yaw: 0, pitch: 56 }, true);
      return;
    } catch (err) {
      console.warn("WebGL2 nicht verfügbar, wechsle auf 2D-Canvas-Fallback:", err);
      this.engine = null;
      this.rendererMode = "canvas2d";
    }

    // Fallback: 2D Canvas
    this._mount2D(canvas);
  }

  _mount2D(canvas) {
    this.ctx = canvas.getContext("2d");
    this.offscreen = document.createElement("canvas");
    this.offscreen.width = N;
    this.offscreen.height = N;
    this.offCtx = this.offscreen.getContext("2d");
    this.imgData = this.offCtx.createImageData(N, N);

    this._onPointerDown = (e) => {
      if (e.button !== 0) return;
      this.dragging = true;
      this.dragMoved = false;
      this.dragStart = { x: e.clientX, y: e.clientY, cx: this.cam.x, cy: this.cam.y };
      canvas.setPointerCapture(e.pointerId);
    };
    this._onPointerMove = (e) => {
      if (this.dragging) {
        const dx = e.clientX - this.dragStart.x;
        const dy = e.clientY - this.dragStart.y;
        if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
        this.cam.x = clamp(this.dragStart.cx - dx / this.cam.zoom, 0, N);
        this.cam.y = clamp(this.dragStart.cy - dy / this.cam.zoom, 0, N);
        this.render();
      } else {
        const pid = this._pickProvince2D(e.clientX, e.clientY);
        if (pid !== this.hoveredProv) {
          this.hoveredProv = pid;
          this.callbacks.onHoverProvince?.(pid);
          this.render();
        }
      }
    };
    this._onPointerUp = (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      if (!this.dragMoved) {
        const pid = this._pickProvince2D(e.clientX, e.clientY);
        this.selectedProv = pid;
        this.callbacks.onSelectProvince?.(pid);
        this.render();
      }
    };
    this._onWheel = (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.14 : 0.88;
      this.cam.zoom = clamp(this.cam.zoom * factor, 1.2, 12);
      this.render();
    };

    canvas.addEventListener("pointerdown", this._onPointerDown);
    canvas.addEventListener("pointermove", this._onPointerMove);
    canvas.addEventListener("pointerup", this._onPointerUp);
    canvas.addEventListener("wheel", this._onWheel, { passive: false });
    this.resize();
  }

  setLanguage(lang) {
    const prevEpoch = this.getEpoch();
    this.lang = lang;
    if (this.snapshot) {
      this.world = buildWorldFromIKS3(this.snapshot, this.lang, this._nameSim || this._phase7Sim || null);
      if (this.engine) {
        this.engine.loadWorld(this.world, false);
        if (prevEpoch && typeof this.engine.setEpoch === "function") {
          this.engine.setEpoch(prevEpoch);
          this.epoch = typeof this.engine.getEpoch === "function" ? this.engine.getEpoch() : prevEpoch;
        }
        this._pushFrame(this.snapshot);
        this._rebuildLabelDOM();
      }
    }
  }

  /** Aktuelle Aspect-Ratio des Karten-Canvas (CSS-Pixel). */
  viewportAspect() {
    const rect = this.canvas ? this.canvas.getBoundingClientRect() : null;
    const w = rect && rect.width ? rect.width : (this.engine?.cssW || 1);
    const h = rect && rect.height ? rect.height : (this.engine?.cssH || 1);
    return w / Math.max(1, h);
  }

  /** Standard-Overview-Distanz, abhängig von der Aspect-Ratio des Viewports. */
  overviewDistance() {
    return overviewDistanceForAspect(this.viewportAspect());
  }

  /**
   * Vollständiger Welt-Reload (Weltgenerator / Szenario-Laden):
   * Auswahl zurücksetzen, Snapshot (ggf. mit neuer Geometrie) laden, Labels neu aufbauen,
   * Kamera auf Übersicht zentrieren.
   */
  reloadWorld(snap, opts = {}) {
    const resetSelection = opts.resetSelection ?? true;
    const centerCamera = opts.centerCamera ?? true;
    if (resetSelection) {
      this.selectedProv = null;
      this.hoveredProv = null;
      if (this.engine) {
        this.engine.selectProvince(null, false);
        this.engine.clearHover(false);
      }
    } else if (this.selectedProv !== null && snap && this.selectedProv >= snap.provCount) {
      this.selectedProv = null;
      if (this.engine) this.engine.selectProvince(null, false);
    }
    this.loadSnapshot(snap);
    if (this.engine) this._rebuildLabelDOM();
    if (centerCamera) this.setCameraPreset("overview");
    this.callbacks.onSelectProvince?.(this.selectedProv);
    this.callbacks.onHoverProvince?.(this.hoveredProv);
    return this;
  }

  resize() {
    if (!this.canvas) return;
    if (this.engine) {
      this.engine.resize();
      // Overview bleibt bei Panel-/Fenster-Resize formatfüllend mit Rand zu den Seitenpanels
      if (this.cameraPreset === "overview" && this.world) {
        const want = this.overviewDistance();
        const cur = this.engine.camera.goal.dist;
        if (!this._userAdjustedCamera && Math.abs(cur - want) / want > 0.005) {
          this.engine.setCamera({ distance: want }, false);
        }
      }
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(300, Math.round(rect.width * dpr));
    const h = Math.max(240, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.render();
  }

  bindNameSim(sim) {
    this._nameSim = sim || null;
    return this;
  }

  loadSnapshot(snap) {
    this.snapshot = snap;
    const sig = geometrySignature(snap);
    const geoChanged = sig !== this._geoSig;
    this._geoSig = sig;
    const previousWorld = this.world;
    this.world = buildWorldFromIKS3(snap, this.lang, this._nameSim || this._phase7Sim || null);
    const namesChanged = Boolean(previousWorld && (
      previousWorld.provinces.length !== this.world.provinces.length ||
      previousWorld.realms.length !== this.world.realms.length ||
      this.world.provinces.some((p, i) => p.name !== previousWorld.provinces[i]?.name) ||
      this.world.realms.some((n, i) => n.name !== previousWorld.realms[i]?.name)
    ));
    if (Array.isArray(this.world.autoSnowTable)) this._autoSnowTable = this.world.autoSnowTable;

    if (this.engine) {
      this.engine.loadWorld(this.world, geoChanged);
      this._pushFrame(snap);
      // Chunk 97: nach jedem Snapshot (Laden, Takt, Szenario, Reset) Phase-7-Grafik aus der Simulation nachziehen
      if (this._phase7Sim) this.syncPhase7Graphics();
      if (this._phase8Sim) this.syncPhase8Graphics();
      if (this._phase9Sim) this.syncPhase9Graphics();
      if (this._phase10Sim) this.syncPhase10State();
      if (this._phase11Sim) this.syncPhase11State();
      if (this._phase12Sim) this.syncPhase12State();
      if (geoChanged || namesChanged || this._labelPool.length === 0) {
        this._rebuildLabelDOM();
      }
      return;
    }
    this._dirtyRaster = true;
    this.render();
  }

  setOverlay(id) {
    const canon = (OVERLAY_ALIASES_P16 && OVERLAY_ALIASES_P16[id]) || (OVERLAY_ALIASES_P15 && OVERLAY_ALIASES_P15[id]) || (OVERLAY_ALIASES_P14 && OVERLAY_ALIASES_P14[id]) || (OVERLAY_ALIASES_P13 && OVERLAY_ALIASES_P13[id]) || (OVERLAY_ALIASES_P12 && OVERLAY_ALIASES_P12[id]) || (OVERLAY_ALIASES_P11 && OVERLAY_ALIASES_P11[id]) || (OVERLAY_ALIASES_P10 && OVERLAY_ALIASES_P10[id]) || id;
    if (!ALL_LAYERS.includes(canon)) return;
    this.overlay = canon;
    if (this.engine) {
      this.engine.setOverlay(canon);
      this._updateLabels3D();
      this.onPhase20OverlayChange?.(canon);
      return;
    }
    this._dirtyRaster = true;
    this.render();
  }

  setEpoch(id) {
    this._manualEpoch = true;
    if (this.engine) {
      this.engine.setEpoch(id);
      this.epoch = typeof this.engine.getEpoch === "function" ? this.engine.getEpoch() : id;
      this._p5RenderNow();
      this._notifyLodChange();
      return this;
    }
    this.epoch = id;
    this._dirtyRaster = true;
    this.render();
    return this;
  }

  getEpoch() {
    if (this.engine && typeof this.engine.getEpoch === "function") return this.engine.getEpoch();
    return this.epoch || "antiquity";
  }

  getEpochIndex() {
    if (this.engine && typeof this.engine.getEpochIndex === "function") return this.engine.getEpochIndex();
    const idx = ["antiquity", "medieval", "industrial", "modern"].indexOf(this.epoch);
    return idx >= 0 ? idx : 0;
  }

  /** Löscht Hover-Provinz und meldet dies an die UI (Hover-Anzeige unten links -> „—“). */
  clearHover() {
    this.hoveredProv = null;
    if (this.engine) this.engine.clearHover(false);
    this.callbacks.onHoverProvince?.(null);
    if (!this.engine) this.render();
    return this;
  }

  setSelectedProvince(provId) {
    this.selectedProv = provId === undefined ? null : provId;
    if (this.selectedProv === null) {
      // Programmatisches Zurücksetzen der Auswahl löscht auch den Hover-Zustand sauber
      this.hoveredProv = null;
      if (this.engine) this.engine.clearHover(false);
      this.callbacks.onHoverProvince?.(null);
    }
    if (this.engine) {
      this.engine.selectProvince(provId, false);
      return;
    }
    this.render();
  }

  /** Provinz im aktuellen Snapshot suchen (Index == id, sonst lineare Suche). */
  findProvince(provId) {
    const s = this.snapshot;
    const id = Number(provId);
    if (!s || !Array.isArray(s.provinces) || !Number.isInteger(id) || id < 0) return null;
    const direct = s.provinces[id];
    if (direct && direct.id === id) return direct;
    return s.provinces.find((p) => p && p.id === id) || null;
  }

  /**
   * Chunk 66: Kamera sanft auf eine Provinz fokussieren.
   * 3D (WebGL2): Ziel (cx - 127.5, cy - 127.5), Distanz ~95, Neigung ~0.85 rad (Kameraziel wird interpoliert).
   * 2D-Fallback: Provinz zentrieren und heranzoomen (Auswahl-Hervorhebung).
   * opts.select (Standard true): Provinz auswählen und onSelectProvince auslösen.
   * opts.switchOverlay: optionaler Karten-Layer, der dabei aktiviert wird.
   * Liefert die fokussierte Provinz oder null.
   */
  focusProvince(provId, opts = {}) {
    // Chunk 101: Zahl als zweites Argument = Phase-8-Fokusfahrt (kubisches Ease-in-out, Dauer in ms)
    if (typeof opts === "number") return this.focusProvinceSmooth(provId, opts);
    const select = opts.select ?? true;
    const p = this.findProvince(provId);
    if (!p) return null;
    const cx = Number(p.cx), cy = Number(p.cy);
    if (opts.switchOverlay) this.setOverlay(opts.switchOverlay);
    this.cameraPreset = "focus";
    this._userAdjustedCamera = true;
    if (this.engine) {
      const st = {
        targetX: cx - 127.5,
        targetZ: cy - 127.5,
        distance: opts.distance ?? FOCUS_DISTANCE,
        pitch: (opts.pitch ?? FOCUS_PITCH_RAD) * 180 / Math.PI,
      };
      // Chunk 68: weiche 350-ms-Kamerafahrt (kubisches Ease-out) der Phase-2-Engine; durationMs: 0 / immediate = sofort
      const dur = opts.immediate ? 0 : Number(opts.durationMs ?? FOCUS_DURATION_MS);
      if (dur > 0 && this.engine.camera && typeof this.engine.camera.animateTo === "function") {
        this.engine.setCamera(st, { durationMs: dur });
      } else if (dur > 0) {
        this.engine.setCamera(st, false);
      } else {
        this.engine.setCamera(st, this.engine.camera && typeof this.engine.camera.animateTo === "function" ? true : false);
      }
    } else {
      this.cam = { x: cx, y: cy, zoom: Math.max(this.cam.zoom, opts.zoom2d ?? 6.5) };
    }
    this.focusedProv = p.id;
    if (select) {
      this.selectedProv = p.id;
      if (this.engine) this.engine.selectProvince(p.id, false);
      this.callbacks.onSelectProvince?.(p.id);
    }
    if (!this.engine) this.render();
    return p;
  }

  setCameraPreset(preset) {
    if (!this.snapshot) return;
    this.cameraPreset = preset;
    this._userAdjustedCamera = false;
    if (this.engine && this.world) {
      if (preset === "overview") {
        this.engine.setCamera({ targetX: 0, targetZ: 6, distance: this.overviewDistance(), yaw: 0, pitch: 56 }, false);
      } else if (preset === "capital") {
        const cap = [...this.world.cities].sort((a, b) => b.population - a.population)[0];
        if (cap) this.engine.setCamera({ targetX: cap.x, targetZ: cap.z, distance: 52, yaw: 24, pitch: 38 }, false);
      } else if (preset === "harbor") {
        const port = this.world.ports[0];
        const c = port ? this.world.cities[port.city] : this.world.cities[0];
        if (c) this.engine.setCamera({ targetX: c.x, targetZ: c.z, distance: 46, yaw: -32, pitch: 36 }, false);
      }
      return;
    }
    const s = this.snapshot;
    if (preset === "overview") {
      this.cam = { x: s.mapW / 2, y: s.mapH / 2, zoom: 2.35 };
    } else if (preset === "capital") {
      const topCity = [...s.cities].sort((a, b) => b.pop - a.pop)[0];
      if (topCity) this.cam = { x: topCity.cx, y: topCity.cy, zoom: 6.0 };
    } else if (preset === "harbor") {
      const port = s.provinces.find((p) => p.isCoastal && p.hasCity) || s.provinces.find((p) => p.isCoastal);
      if (port) this.cam = { x: port.cx, y: port.cy, zoom: 5.2 };
    }
    this.render();
  }

  pickScreen(sx, sy) {
    if (this.engine) return this.engine.pick(sx, sy);
    const rect = this.canvas.getBoundingClientRect();
    const pid = this._pickProvince2D(rect.left + sx, rect.top + sy);
    return pid !== null ? { province: pid } : null;
  }

  // ------------------------------------------------------------------ Chunk 68: Phase-2 Grafik & Atmosphaere
  /** Nach jedem Snapshot/Tick: Simulations-Takt an die Engine (Auto-Jahreszeit = tick % 4). */
  _pushFrame(snap) {
    this._applyPhase5Overlays();
    if (this.engine && typeof this.engine.updateFrame === "function" && snap && snap.tick !== undefined) {
      this.engine.updateFrame({ tick: snap.tick });
    }
    this._applyStoredQuality();
    this._syncAutoSnowline();
  }

  _applyStoredQuality() {
    if (this._qualityApplied || !this.engine) return;
    this._qualityApplied = true;
    let q = null;
    try { q = localStorage.getItem(QUALITY_STORAGE_KEY); } catch { /* ignore */ }
    if (q && QUALITY_PRESET_IDS.includes(q) && typeof this.engine.setQualityPreset === "function") this.engine.setQualityPreset(q);
  }

  setSeason(mode) {
    const m = SEASON_MODES.includes(mode) ? mode : (Number.isInteger(mode) && mode >= 0 && mode <= 3 ? SEASON_MODES[mode + 1] : "auto");
    this._seasonMode = m;
    if (this.engine && typeof this.engine.setSeason === "function") this.engine.setSeason(m);
    this._syncAutoSnowline();
    return this.getSeason();
  }

  getSeason() {
    if (this.engine && typeof this.engine.getSeason === "function") return this.engine.getSeason();
    const tick = this.snapshot ? this.snapshot.tick : 0;
    const mode = this._seasonMode || "auto";
    const autoIndex = ((Math.floor(tick) % 4) + 4) % 4;
    const index = mode === "auto" ? autoIndex : SEASON_MODES.indexOf(mode) - 1;
    return { mode, season: SEASON_MODES[index + 1], index, value: index, autoIndex, tick };
  }

  /** Sonnenstand in Grad; setSunAngle(null) = Epochen-Sonne. */
  setSunAngle(azimuthDeg, elevationDeg) {
    if (azimuthDeg === null || azimuthDeg === undefined) this._sun = null;
    else this._sun = { az: Number(azimuthDeg), el: elevationDeg === undefined || elevationDeg === null ? null : Number(elevationDeg) };
    if (this.engine && typeof this.engine.setSunAngle === "function") {
      if (this._sun) this.engine.setSunAngle(this._sun.az, this._sun.el ?? undefined);
      else this.engine.setSunAngle(null);
    }
    return this.getSunAngle();
  }

  getSunAngle() {
    if (this.engine && typeof this.engine.getSunAngle === "function") return this.engine.getSunAngle();
    return this._sun ? { az: this._sun.az, el: this._sun.el ?? 45, source: "manual" } : { az: 42, el: 46, source: "epoch" };
  }

  /** Krisen pro Provinz (0/1/2, 'famine'/'plague', Objekte ...) oder null = aus den Provinzdaten (hasFamine/hasPlague). */
  setProvinceCrises(data) {
    this._crisesData = data === undefined ? null : data;
    if (this.engine && typeof this.engine.setProvinceCrises === "function") this.engine.setProvinceCrises(this._crisesData);
    return this;
  }

  getProvinceCrisis(id) {
    if (this.engine && typeof this.engine.getProvinceCrisis === "function") return this.engine.getProvinceCrisis(id);
    const p = this.world?.provinces?.[id];
    return p ? (p.hasPlague ? 2 : p.hasFamine || p.crisis ? 1 : 0) : 0;
  }

  setCrisisVisible(on) {
    this._crisisVisible = on !== false;
    if (this.engine && typeof this.engine.setCrisisVisible === "function") this.engine.setCrisisVisible(this._crisisVisible);
    return this._crisisVisible;
  }

  getCrisisVisible() {
    if (this.engine && this.engine.crisisEnabled !== undefined) return !!this.engine.crisisEnabled;
    return this._crisisVisible !== false;
  }

  setNationHighlight(on) {
    this._nationHighlight = !!on;
    if (this.engine && typeof this.engine.setNationHighlight === "function") this.engine.setNationHighlight(this._nationHighlight);
    return this._nationHighlight;
  }

  getNationHighlight() {
    if (this.engine && typeof this.engine.getStats === "function") return !!this.engine.getStats().nationHighlight;
    return !!this._nationHighlight;
  }

  /** 'low' | 'medium' | 'high' | 'ultra' (in localStorage unter iks3-quality-preset gespeichert). */
  setQualityPreset(preset, opts = {}) {
    const k = String(preset || "").toLowerCase();
    if (!QUALITY_PRESET_IDS.includes(k)) return this.getQualityPreset();
    this._qualityApplied = true;
    if (this.engine && typeof this.engine.setQualityPreset === "function") this.engine.setQualityPreset(k);
    this._quality = k;
    if (opts.persist !== false) {
      try { localStorage.setItem(QUALITY_STORAGE_KEY, k); } catch { /* ignore */ }
    }
    return this.getQualityPreset();
  }

  getQualityPreset() {
    if (this.engine && typeof this.engine.getQualityPreset === "function") return this.engine.getQualityPreset();
    return this._quality || "high";
  }

  /** 'off' | 'subtle' | 'full' */
  setTradePulses(mode) {
    if (!TRADE_PULSE_MODES.includes(mode)) return this.getTradePulses();
    this._tradePulses = mode;
    if (this.engine && typeof this.engine.setTradePulses === "function") this.engine.setTradePulses(mode);
    return this.getTradePulses();
  }

  getTradePulses() {
    if (this.engine && this.engine.tradePulses !== undefined) return this.engine.tradePulses;
    return this._tradePulses || "subtle";
  }


  // ------------------------------------------------------------------ Chunk 74: Phase-3 Grafik, Schlachten & 3D-Pinsel
  _effectiveAutoSnowline01() {
    const tbl = this._autoSnowTable || [0.38, 0.55, 0.36, 0.19];
    const mode = this._seasonMode || "auto";
    let idx;
    if (mode !== "auto") {
      idx = SEASON_MODES.indexOf(mode) - 1;
    } else {
      const sea = this.getSeason();
      idx = Number.isInteger(sea.autoIndex) ? sea.autoIndex : Number(sea.index);
    }
    idx = Math.max(0, Math.min(3, Number.isFinite(idx) ? idx : 0));
    return tbl[idx];
  }

  _syncAutoSnowline() {
    if (this._snowline !== null) return;
    if (this.engine && typeof this.engine.setSnowline === "function") {
      this.engine.setSnowline(this._effectiveAutoSnowline01());
    }
  }

  setSnowline(height01OrNull) {
    if (height01OrNull === null || height01OrNull === undefined || height01OrNull === "auto") {
      this._snowline = null;
      this._syncAutoSnowline();
    } else {
      const v = Number(height01OrNull);
      if (Number.isFinite(v)) {
        this._snowline = clamp(v, 0, 1);
        if (this.engine && typeof this.engine.setSnowline === "function") {
          this.engine.setSnowline(this._snowline);
        }
      }
    }
    return this.getSnowline();
  }

  getSnowline() {
    const autoHeight01 = this._effectiveAutoSnowline01();
    const height01 = this._snowline === null ? autoHeight01 : this._snowline;
    const winter = this.engine && typeof this.engine._winterWeight === "function"
      ? this.engine._winterWeight()
      : (this.getSeason().index === 3 ? 1 : 0);
    return {
      height01,
      height: height01 * 20,
      mode: this._snowline === null ? "auto" : "manual",
      autoHeight01,
      winter,
    };
  }

  setClouds(enabled) {
    this._cloudsEnabled = Boolean(enabled);
    if (this.engine && typeof this.engine.setClouds === "function") {
      this.engine.setClouds(this._cloudsEnabled);
    }
    return this.getClouds();
  }

  getClouds() {
    if (this.engine && typeof this.engine.getClouds === "function") {
      return this.engine.getClouds();
    }
    return this.getQualityPreset() === "low" ? false : Boolean(this._cloudsEnabled);
  }

  getCloudsEnabled() {
    if (this.engine && typeof this.engine.getCloudsEnabled === "function") {
      return this.engine.getCloudsEnabled();
    }
    return Boolean(this._cloudsEnabled);
  }

  setMonuments(enabled) {
    this._monumentsEnabled = Boolean(enabled);
    if (this.engine && typeof this.engine.setMonuments === "function") {
      this.engine.setMonuments(this._monumentsEnabled);
    }
    return this._monumentsEnabled;
  }

  getMonuments() {
    if (this.engine && this.engine.monumentsEnabled !== undefined) {
      return Boolean(this.engine.monumentsEnabled);
    }
    return Boolean(this._monumentsEnabled);
  }

  setBattles(objOrNull) {
    if (!objOrNull) {
      this._battles = { sieges: [], navalBattles: [] };
      if (this.engine && typeof this.engine.setBattles === "function") this.engine.setBattles(null);
      return this.getBattles();
    }
    const sieges = Array.isArray(objOrNull.sieges) ? objOrNull.sieges : [];
    const navalBattles = Array.isArray(objOrNull.navalBattles) ? objOrNull.navalBattles : [];
    this._battles = { sieges, navalBattles };
    if (this.engine && typeof this.engine.setBattles === "function") {
      this.engine.setBattles(this._battles);
    }
    return this.getBattles();
  }

  setBattlesVisible(bool) {
    this._battlesVisible = Boolean(bool);
    if (this.engine && typeof this.engine.setBattlesVisible === "function") {
      this.engine.setBattlesVisible(this._battlesVisible);
    }
    return this._battlesVisible;
  }

  getBattles() {
    if (this.engine && typeof this.engine.getBattles === "function") {
      return this.engine.getBattles();
    }
    return {
      sieges: [...this._battles.sieges],
      navalBattles: [...this._battles.navalBattles],
      visible: Boolean(this._battlesVisible),
    };
  }

  /**
   * Kopplung Weltarchitekt -> Kartenwerk: wandelt metrics.naval_events, amphibious_events und rebel_events
   * der letzten windowTicks Takte relativ zu snap.tick über die exakte IKS3-Projektion (x - 127.5, y - 127.5)
   * in MapEngine-Weltkoordinaten (x, z) um und setzt die Schlachten/Belagerungen.
   */
  syncBattlesFromMetrics(metrics, snap = this.snapshot, windowTicks = 16) {
    // Chunk 85 (Phase 5): Blockaden, Frontlinien & Migrationsstroeme bei jedem Sim-Update weiterreichen
    this._phase5Metrics = metrics || null;
    this.syncPhase5FromMetrics(metrics);
    if (!metrics || typeof metrics !== "object") return this.getBattles();
    const curTick = Number(snap?.tick ?? metrics.tick ?? 0);
    const recent = (arr) => (Array.isArray(arr) ? arr : []).filter((ev) => {
      if (!ev || typeof ev !== "object") return false;
      const dt = curTick - Number(ev.tick);
      return Number.isFinite(dt) && dt >= 0 && dt <= windowTicks;
    });
    const toWorld = (ev) => {
      const sx = Number(ev.x), sy = Number(ev.y);
      if (Number.isFinite(sx) && Number.isFinite(sy)) {
        return { x: sx - 127.5, z: sy - 127.5 };
      }
      const p = Number.isInteger(ev.province_id) ? this.findProvince(ev.province_id) : null;
      if (p) return { x: Number(p.cx) - 127.5, z: Number(p.cy) - 127.5 };
      return null;
    };
    const intensityFor = (ev, base = 1.15) => {
      const dt = Math.max(0, curTick - Number(ev.tick));
      return clamp(base * (1 - dt / (windowTicks + 6)), 0.35, 1.4);
    };

    const navalBattles = [];
    for (const ev of recent(metrics.naval_events)) {
      const pos = toWorld(ev);
      if (!pos) continue;
      navalBattles.push({
        x: pos.x,
        z: pos.z,
        intensity: intensityFor(ev, 1.2),
        id: "naval-" + ev.tick + "-" + (ev.province_id ?? navalBattles.length),
      });
    }

    const sieges = [];
    for (const ev of recent(metrics.amphibious_events)) {
      const pos = toWorld(ev);
      const entry = {
        intensity: intensityFor(ev, 1.15),
        id: "amph-" + ev.tick + "-" + (ev.province_id ?? sieges.length),
      };
      if (pos) { entry.x = pos.x; entry.z = pos.z; }
      if (Number.isInteger(ev.province_id)) entry.province = ev.province_id;
      if (pos || entry.province !== undefined) sieges.push(entry);
    }
    for (const ev of recent(metrics.rebel_events)) {
      const pos = toWorld(ev);
      const entry = {
        intensity: intensityFor(ev, 1.25),
        id: "rebel-" + ev.tick + "-" + (ev.province_id ?? sieges.length),
      };
      if (pos) { entry.x = pos.x; entry.z = pos.z; }
      if (Number.isInteger(ev.province_id)) entry.province = ev.province_id;
      if (pos || entry.province !== undefined) sieges.push(entry);
    }

    return this.setBattles({ sieges, navalBattles });
  }

  setBrushMode(opts) {
    if (typeof opts === "boolean") {
      this._brushMode = { ...this._brushMode, active: opts };
    } else if (opts && typeof opts === "object") {
      this._brushMode = { ...this._brushMode, ...opts };
    }
    if (this.engine && typeof this.engine.setBrushMode === "function") {
      this.engine.setBrushMode(opts);
    }
    return this.getBrushMode();
  }

  getBrushMode() {
    if (this.engine && typeof this.engine.getBrushMode === "function") {
      return this.engine.getBrushMode();
    }
    return { ...this._brushMode, hover: null, strokes: this._brushStrokes };
  }

  applyBrushStroke(stroke, opts) {
    if (this.engine && typeof this.engine.applyBrushStroke === "function") {
      return this.engine.applyBrushStroke(stroke, opts);
    }
    this._brushStrokes += 1;
    this._lastBrushStroke = stroke || null;
    return false;
  }

  onBrushStroke(cb) {
    if (typeof cb !== "function") return () => {};
    this._brushCallbacks.add(cb);
    return () => this._brushCallbacks.delete(cb);
  }

  _handleBrushStroke(stroke) {
    this._lastBrushStroke = stroke;
    if (stroke && stroke.phase === "end") this._brushStrokes += 1;
    for (const cb of this._brushCallbacks) {
      try { cb(stroke); } catch { /* Callback-Fehler isolieren */ }
    }
  }

  /** Normalisierter Zoom (1.2 weit .. 12 nah) für Klangwerk StudioAudio. */
  getCameraZoom() {
    if (this.engine && this.engine.camera) {
      const dist = Number(this.engine.camera.dist ?? this.engine.camera.goal?.dist ?? 140);
      // dist ~ 300 (weit -> 1.2) bis ~ 28 (nah -> 12)
      const t = clamp((280 - dist) / (280 - 28), 0, 1);
      return 1.2 + t * (12 - 1.2);
    }
    return clamp(Number(this.cam?.zoom) || 2.35, 1.2, 12);
  }

  // ------------------------------------------------------------------ Chunk 85: Kartenwerk Phase 5 (Blockaden, Frontlinien, Migration, Praesentation)
  _p5Payload() {
    const m = this._phase5Metrics || {};
    const arr = (x) => (Array.isArray(x) ? x.filter((e) => e && typeof e === "object") : []);
    const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
    return {
      blockades: arr(m.blockades).map((b) => ({
        targetProv: Math.trunc(num(b.target_province ?? b.targetProv, -1)),
        attackerNation: Math.trunc(num(b.attacker_nation ?? b.attackerNation, -1)),
        targetNation: Math.trunc(num(b.target_nation ?? b.targetNation, -1)),
        intensity: num(b.intensity, 0.7),
        activeTicks: num(b.active_ticks ?? b.activeTicks),
        cutVolume: num(b.cut_volume ?? b.cutVolume),
      })),
      frontlines: arr(m.frontlines).map((f) => ({
        fromProv: Math.trunc(num(f.from_prov ?? f.fromProv, -1)),
        toProv: Math.trunc(num(f.to_prov ?? f.toProv, -1)),
        nationA: Math.trunc(num(f.nation_a ?? f.nationA, -1)),
        nationB: Math.trunc(num(f.nation_b ?? f.nationB, -1)),
        intensity: num(f.intensity, 0.7),
        supplyA: num(f.supply_a ?? f.supplyA, 1),
        supplyB: num(f.supply_b ?? f.supplyB, 1),
      })),
      migrationFlows: arr(m.migration_flows ?? m.migrationFlows).map((f) => ({
        fromProv: Math.trunc(num(f.from_prov ?? f.fromProv, -1)),
        toProv: Math.trunc(num(f.to_prov ?? f.toProv, -1)),
        fromNation: Math.trunc(num(f.from_nation ?? f.fromNation, -1)),
        toNation: Math.trunc(num(f.to_nation ?? f.toNation, -1)),
        migrants: num(f.migrants),
        cause: typeof f.cause === "string" ? f.cause : "unrest",
      })),
    };
  }

  _applyPhase5Overlays() {
    if (!this._phase5Metrics) return;
    const p = this._p5Payload();
    const e = this.engine;
    if (!e) return;
    if (typeof e.setBlockades === "function") e.setBlockades(p.blockades);
    if (typeof e.setFrontlines === "function") e.setFrontlines(p.frontlines);
    if (typeof e.setMigrationFlows === "function") e.setMigrationFlows(p.migrationFlows);
    if (typeof e.setShowBlockades === "function") e.setShowBlockades(Boolean(this._showBlockades));
    if (typeof e.setShowFrontlines === "function") e.setShowFrontlines(Boolean(this._showFrontlines));
    if (typeof e.setShowMigrationFlows === "function") e.setShowMigrationFlows(Boolean(this._showMigrationFlows));
  }

  /** Reicht metrics.blockades / frontlines / migration_flows an die Map-Engine weiter. */
  syncPhase5FromMetrics(metrics) {
    if (metrics !== undefined) this._phase5Metrics = metrics || null;
    this._applyPhase5Overlays();
    return this._p5Payload();
  }

  _p5RenderNow() {
    if (this.engine && typeof this.engine.renderFrame === "function") this.engine.renderFrame(0);
  }

  setBlockades(blockades) {
    const e = this._p4("setBlockades");
    if (e) e.setBlockades(blockades);
    return this;
  }

  getBlockades() {
    const e = this._p4("getBlockades");
    return e ? e.getBlockades() : { blockades: [], visible: Boolean(this._showBlockades), zones: [] };
  }

  setShowBlockades(enabled) {
    this._showBlockades = Boolean(enabled);
    const e = this._p4("setShowBlockades");
    if (e) { e.setShowBlockades(this._showBlockades); this._p5RenderNow(); }
    return this;
  }

  getShowBlockades() {
    const e = this._p4("getShowBlockades");
    return e ? Boolean(e.getShowBlockades()) : Boolean(this._showBlockades);
  }

  setFrontlines(frontlines) {
    const e = this._p4("setFrontlines");
    if (e) e.setFrontlines(frontlines);
    return this;
  }

  getFrontlines() {
    const e = this._p4("getFrontlines");
    return e ? e.getFrontlines() : { frontlines: [], visible: Boolean(this._showFrontlines), segments: [] };
  }

  setShowFrontlines(enabled) {
    this._showFrontlines = Boolean(enabled);
    const e = this._p4("setShowFrontlines");
    if (e) { e.setShowFrontlines(this._showFrontlines); this._p5RenderNow(); }
    return this;
  }

  getShowFrontlines() {
    const e = this._p4("getShowFrontlines");
    return e ? Boolean(e.getShowFrontlines()) : Boolean(this._showFrontlines);
  }

  setMigrationFlows(flows) {
    const e = this._p4("setMigrationFlows");
    if (e) e.setMigrationFlows(flows);
    return this;
  }

  getMigrationFlows() {
    const e = this._p4("getMigrationFlows");
    return e ? e.getMigrationFlows() : { flows: [], visible: Boolean(this._showMigrationFlows), ribbons: [] };
  }

  setShowMigrationFlows(enabled) {
    this._showMigrationFlows = Boolean(enabled);
    const e = this._p4("setShowMigrationFlows");
    if (e) { e.setShowMigrationFlows(this._showMigrationFlows); this._p5RenderNow(); }
    return this;
  }

  getShowMigrationFlows() {
    const e = this._p4("getShowMigrationFlows");
    return e ? Boolean(e.getShowMigrationFlows()) : Boolean(this._showMigrationFlows);
  }

  // ------------------------------------------------------------------ Chunk 79: Kartenwerk Phase 4 (Boegen, Lichtstimmung, Lesezeichen, Minimap)
  _p4(name) {
    return this.engine && typeof this.engine[name] === "function" ? this.engine : null;
  }

  setTradeFlows(flows, opts = {}) {
    const e = this._p4("setTradeFlows");
    if (e) e.setTradeFlows(flows, opts);
    return this;
  }

  getTradeFlows() {
    const e = this._p4("getTradeFlows");
    return e ? e.getTradeFlows() : { flows: [], highlightNationId: null, visible: false, arcs: 0 };
  }

  setShowTradeFlows(enabled) {
    const e = this._p4("setShowTradeFlows");
    this._tradeFlowsVisible = Boolean(enabled);
    if (e) {
      e.setShowTradeFlows(Boolean(enabled));
      if (typeof e.renderFrame === "function") e.renderFrame(0);
    }
    return this;
  }

  getShowTradeFlows() {
    const e = this._p4("getShowTradeFlows");
    return e ? Boolean(e.getShowTradeFlows()) : Boolean(this._tradeFlowsVisible);
  }

  // ------------------------------------------------------------------ Chunk 92: Kartenwerk Phase 6 (Konvois, Epochen-Haefen, High-Res-PNG-Export)
  hasPhase6Graphics() {
    return Boolean(this._p4("exportHighResPng") && this._p4("setShowConvoys"));
  }

  setShowConvoys(enabled) {
    this._showConvoys = Boolean(enabled);
    const e = this._p4("setShowConvoys");
    if (e) { e.setShowConvoys(this._showConvoys); this._p5RenderNow(); }
    return this;
  }

  getShowConvoys() {
    const e = this._p4("getShowConvoys");
    return e ? Boolean(e.getShowConvoys()) : (this._showConvoys !== false);
  }

  getConvoyStats() {
    const e = this._p4("getConvoyStats");
    if (e) return e.getConvoyStats();
    return { convoys: 0, convoyShips: 0, patrols: 0, visible: this.getShowConvoys(), routes: 0, blockadeZones: 0 };
  }

  async exportHighResPng(opts = {}) {
    const e = this._p4("exportHighResPng");
    if (e) return await e.exportHighResPng(opts);
    // 2D-Fallback falls keine WebGL2-Engine aktiv ist
    const w = Math.max(1, Math.min(4096, Math.round(Number(opts.width) || this.canvas?.width || 1280)));
    const h = Math.max(1, Math.min(4096, Math.round(Number(opts.height) || this.canvas?.height || 720)));
    if (!this.canvas || typeof this.canvas.toDataURL !== "function") {
      return { dataUrl: "", width: 0, height: 0, bytes: 0, capped: false, maxSize: 0 };
    }
    const dataUrl = this.canvas.toDataURL(opts.mimeType || "image/png");
    const b64 = dataUrl.split(",")[1] || "";
    const bytes = Math.floor((b64.length * 3) / 4);
    return { dataUrl, width: this.canvas.width || w, height: this.canvas.height || h, bytes, capped: false, maxSize: 4096 };
  }

  setLightingMood(mood) {
    const e = this._p4("setLightingMood");
    // Chunk 85 (Phase 5): 5. Lichtstimmung "presentation" (Alias "praesentation")
    if (mood === "praesentation") mood = "presentation";
    this._lightingMood = mood;
    if (e) {
      e.setLightingMood(mood);
      if (typeof e.renderFrame === "function") e.renderFrame(0);
    }
    return this.getLightingMood();
  }

  getLightingMood() {
    const e = this._p4("getLightingMood");
    return e ? e.getLightingMood() : (this._lightingMood || "day");
  }

  getCameraState() {
    const e = this._p4("getCameraState");
    if (e) return e.getCameraState();
    return { target: [this.cam.x - 128, 0, this.cam.y - 128], yaw: 0, pitch: 56, distance: 300 / Math.max(0.2, this.cam.zoom) };
  }

  setCameraState(state, durationOrOpts = 450) {
    this._userAdjustedCamera = true;
    this.cameraPreset = null;
    const e = this._p4("setCameraState");
    if (e) { e.setCameraState(state, durationOrOpts); return this; }
    if (state && Array.isArray(state.target)) {
      this.cam.x = Math.max(0, Math.min(256, state.target[0] + 128));
      this.cam.y = Math.max(0, Math.min(256, state.target[2] + 128));
      this.render();
    }
    return this;
  }

  isCameraFlying() {
    const e = this._p4("isCameraFlying");
    return e ? Boolean(e.isCameraFlying()) : false;
  }

  renderOverviewCanvas(canvas, opts = {}) {
    const e = this._p4("renderOverviewCanvas");
    return e ? e.renderOverviewCanvas(canvas, opts) : null;
  }

  overviewToWorld(u, v, opts = {}) {
    const e = this._p4("overviewToWorld");
    if (e) return e.overviewToWorld(u, v, opts);
    return { x: (u - 0.5) * 256, z: (v - 0.5) * 256 };
  }

  getCameraFootprint() {
    const e = this._p4("getCameraFootprint");
    return e ? e.getCameraFootprint() : [];
  }

  getStats() {
    if (this.engine) {
      const st = this.engine.getStats();
      // Phase-2-Felder explizit durchreichen (auch falls eine aeltere Engine sie nicht liefert)
      return {
        ...st,
        quality: st.quality ?? this.getQualityPreset(),
        season: st.season ?? this.getSeason(),
        sun: st.sun ?? this.getSunAngle(),
        nationHighlight: st.nationHighlight ?? this.getNationHighlight(),
        crisisProvinces: st.crisisProvinces ?? (this.world ? this.world.provinces.filter((_, i) => this.getProvinceCrisis(i) > 0).length : 0),
        cameraAnimating: st.cameraAnimating ?? false,
        tradePulses: st.tradePulses ?? this.getTradePulses(),
        crisisVisible: this.getCrisisVisible(),
        snowline: this.getSnowline(),
        clouds: this.getClouds(),
        epoch: this.getEpoch(),
        convoyStats: this.getConvoyStats(),
        cloudsEnabled: this.getCloudsEnabled(),
        monuments: this.getMonuments(),
        battles: this.getBattles(),
        brush: this.getBrushMode(),
      };
    }
    return {
      rendererMode: "canvas2d",
      activeLayer: this.overlay,
      overlay: this.overlay,
      epoch: this.epoch,
      selectedProvinceId: this.selectedProv,
      hoveredProvinceId: this.hoveredProv,
      drawCalls: 1,
      triangles: 2,
      instances: 0,
      fps: 60,
      frameCount: this._frameCount2d,
      width: this.canvas?.width || 0,
      height: this.canvas?.height || 0,
    };
  }

  checkErrors() {
    return this.engine ? this.engine.checkErrors() : [];
  }

  // ------------------------------------------------------------------ Polish (c): Kollisionsfreie 3D-Labels
  _resolveSettlementTierMap() {
    const map = new Map();
    const eng = this.engine;
    if (eng && typeof eng._p19Ensure === "function") {
      try {
        const p19 = eng._p19Ensure();
        if (p19 && Array.isArray(p19.settlements)) {
          for (const st of p19.settlements) {
            if (st.provinceId >= 0 && !map.has(st.provinceId)) {
              map.set(st.provinceId, { tier: clamp(Math.round(Number(st.tier) || 0), 0, 3), epoch: clamp(Math.round(Number(st.epoch) || 0), 0, 3) });
            }
          }
        }
      } catch { /* defensiv */ }
    }
    return map;
  }

  _fallbackSettlementTier(c) {
    const pop = Number(c?.population ?? c?.pop) || 0;
    if (c?.capital || pop >= SETTLEMENT_TIER_THRESHOLDS[3]) return 3;
    if (pop >= SETTLEMENT_TIER_THRESHOLDS[2]) return 2;
    if (pop >= SETTLEMENT_TIER_THRESHOLDS[1]) return 1;
    return 0;
  }

  _rebuildLabelDOM() {
    if (!this.labelsRoot || !this.world) return;
    this.labelsRoot.innerHTML = "";
    this._labelPool = [];
    const tierMap = this._resolveSettlementTierMap();

    // 1. Reichsnamen (höchste Priorität im Politik-Layer)
    for (const rc of this.world.realmCenters) {
      const el = document.createElement("div");
      el.className = "map-label realm";
      el.dataset.kind = "realm";
      const [r, g, b] = rc.color;
      el.innerHTML = `<span class="lbl-swatch" style="background:rgb(${r},${g},${b})"></span><span class="lbl-txt">${rc.name}</span>`;
      this.labelsRoot.appendChild(el);
      this._labelPool.push({
        el,
        kind: "realm",
        name: rc.name,
        x: rc.x,
        z: rc.z,
        priority: 2000 + rc.provCount,
        estW: Math.max(100, rc.name.length * 8.2 + 24),
        estH: 24,
        _dims: {},
      });
    }

    // 2. Siedlungen (Phase 19: alle 4 Ausbaustufen mit Stufen-Symbol & Nahaufnahme-Subzeile, inkl. Tier-0-Doerfer fuer closeup)
    const cityProvIds = new Set();
    const cityItems = this.world.cities.map((c) => {
      cityProvIds.add(Number(c.province));
      const resolved = tierMap.get(c.province);
      const tier = resolved ? resolved.tier : this._fallbackSettlementTier(c);
      const pop = Number(c.population) || 0;
      const priority = (c.capital ? 900 : 0) + tier * 200 + Math.min(180, pop / 200);
      return { c, tier, pop, priority };
    });
    if (Array.isArray(this.world.provinces)) {
      for (const p of this.world.provinces) {
        const pid = Number(p.id);
        if (cityProvIds.has(pid)) continue;
        const resolved = tierMap.get(pid);
        const tier = resolved ? resolved.tier : this._fallbackSettlementTier({ population: p.population, capital: false });
        if (tier !== 0) continue;
        const pop = Number(p.population) || 0;
        const vx = Array.isArray(p.centroid) ? p.centroid[0] : ((Number(p.cx) || 0) - 127.5);
        const vz = Array.isArray(p.centroid) ? p.centroid[1] : ((Number(p.cy) || 0) - 127.5);
        const vName = p.name || cityName(pid, false);
        cityItems.push({
          c: { province: pid, name: vName, population: pop, capital: false, x: vx, z: vz },
          tier: 0,
          pop,
          priority: Math.min(180, pop / 200),
        });
      }
    }
    cityItems.sort((a, b) => b.priority - a.priority);

    for (const { c, tier, pop, priority } of cityItems) {
      const sym = SETTLEMENT_TIER_SYMBOLS[tier] || "○";
      const tierLbl = settlementTierName(tier, this.lang);
      const popTxt = formatPopByLang(pop, this.lang);
      const el = document.createElement("div");
      el.className = "map-label city tier-" + tier + (c.capital ? " capital" : "");
      el.dataset.kind = "city";
      el.dataset.provId = String(c.province);
      el.dataset.tier = String(tier);
      el.dataset.capital = c.capital ? "1" : "0";
      el.innerHTML =
        `<span class="lbl-main"><span class="lbl-tier-sym" aria-hidden="true">${sym}</span><span class="lbl-name">${c.name}</span></span>` +
        `<span class="lbl-sub">${tierLbl} · ${popTxt}</span>`;
      this.labelsRoot.appendChild(el);
      this._labelPool.push({
        el,
        kind: "city",
        provId: c.province,
        name: c.name,
        tier,
        pop,
        capital: Boolean(c.capital),
        x: c.x,
        z: c.z,
        priority,
        estW: Math.max(72, c.name.length * 6.8 + 24),
        estH: c.capital ? 20 : 18,
        _dims: {},
      });
    }

    // Strikte Prioritaets-Sortierung fuer kollisionsfreie Platzierung:
    // Reichsname > Hauptstadt/Metropole > Stadt > Kleinstadt > Dorf
    this._labelPool.sort((a, b) => b.priority - a.priority);
  }

  // ------------------------------------------------------------------ Chunk 97: Kartenwerk Phase 7 (Jahreszeiten, Wetter, 3D-Monumente, Orbit)
  hasPhase7Graphics() {
    const e = this.engine;
    return Boolean(e && typeof e.setWeatherEffects === "function" && typeof e.getPhase7Stats === "function" && typeof e.setAutoOrbit === "function");
  }

  /** Simulations-Adapter anbinden; danach synchronisiert jeder loadSnapshot die Phase-7-Grafik automatisch. */
  bindPhase7Sim(sim) {
    this._phase7Sim = sim || null;
    return this.syncPhase7Graphics();
  }

  /**
   * Jahreszeit, Wetter-Ereignisse und 3D-Monumente aus der Phase-7-Simulation an die Karte uebertragen.
   * Jahreszeit: manuelle Auswahl (gfxSeasonSelect / ?season=) bleibt erhalten; im Modus "auto" folgt die Karte
   * der Simulations-Jahreszeit (season_index), waehrend der Modus "auto" bleibt (UI-Auswahl unveraendert).
   */
  syncPhase7Graphics(sim) {
    if (sim) this._phase7Sim = sim;
    const src = this._phase7Sim;
    if (!src) return this.getPhase7GraphicsState();
    const e = this.engine;
    // 1. Jahreszeit
    if (typeof src.getClimateSummary === "function") {
      const climate = src.getClimateSummary() || {};
      const idx = Number(climate.season_index);
      const mode = this._seasonMode || "auto";
      if (mode === "auto" && Number.isInteger(idx) && idx >= 0 && idx <= 3) {
        if (e && typeof e.setSeason === "function") {
          e.setSeason("auto");
          // Auto-Jahreszeit der Engine = Simulations-Jahreszeit (statt nur tick % 4)
          e.seasonAuto = idx;
        }
        this._simSeasonIndex = idx;
        this._syncAutoSnowline();
      }
      // 2. Wetter-Atmosphaere
      const events = Array.isArray(climate.climate_events) ? climate.climate_events : [];
      this.setWeatherEffects(events.map((ev) => ({
        kind: ev.kind,
        province_ids: Array.isArray(ev.province_ids) ? ev.province_ids.slice() : [],
        intensity: Number.isFinite(Number(ev.intensity)) ? Number(ev.intensity) : 1,
      })));
    }
    // 3. 3D-Monumente (im Bau und fertig), Nationsfarbe aus dem Snapshot
    if (typeof src.getMonuments === "function") {
      const nations = Array.isArray(src.snapshot?.nations) ? src.snapshot.nations : [];
      const list = src.getMonuments() || [];
      this.setPhase7Monuments(list.map((m) => {
        const nat = nations.find((n) => Number(n.id) === Number(m.nation_id));
        return {
          province_id: m.province_id,
          kind: m.kind,
          progress: m.progress,
          completed: Boolean(m.completed),
          nation_id: m.nation_id,
          nation_color: nat && nat.color ? (Array.isArray(nat.color) ? nat.color.slice() : nat.color) : null,
        };
      }));
    }
    this._phase7SyncCount++;
    return this.getPhase7GraphicsState();
  }

  setWeatherEffects(events) {
    this._phase7Weather = Array.isArray(events) ? events.map((x) => ({ ...x })) : [];
    if (this.engine && typeof this.engine.setWeatherEffects === "function") this.engine.setWeatherEffects(Array.isArray(events) ? events : null);
    return this.getWeatherEffects();
  }

  getWeatherEffects() {
    if (this.engine && typeof this.engine.getWeatherEffects === "function") return this.engine.getWeatherEffects();
    return this._phase7Weather.map((x) => ({ ...x }));
  }

  /** Phase-7-Monumentliste setzen (Array). Die Phase-3-Bedeutung von setMonuments(boolean) bleibt unveraendert. */
  setPhase7Monuments(list) {
    this._phase7Monuments = Array.isArray(list) ? list.map((x) => ({ ...x })) : [];
    if (this.engine && typeof this.engine.setMonuments === "function") this.engine.setMonuments(Array.isArray(list) ? list : null);
    return this.getPhase7Monuments();
  }

  getPhase7Monuments() {
    if (this.engine && typeof this.engine.getMonuments === "function") return this.engine.getMonuments();
    return this._phase7Monuments.map((x) => ({ ...x }));
  }

  /** Praesentations-Orbit: setAutoOrbit(true[, speed]) / setAutoOrbit(false). */
  setAutoOrbit(enabled, speed) {
    this._autoOrbit = Boolean(enabled);
    if (speed !== undefined && speed !== null && Number.isFinite(Number(speed))) this._autoOrbitSpeed = Number(speed);
    if (this.engine && typeof this.engine.setAutoOrbit === "function") {
      if (this._autoOrbitSpeed !== null) this.engine.setAutoOrbit(this._autoOrbit, this._autoOrbitSpeed);
      else this.engine.setAutoOrbit(this._autoOrbit);
    }
    return this.getAutoOrbit();
  }

  toggleAutoOrbit() {
    return this.setAutoOrbit(!this.getAutoOrbit().enabled);
  }

  getAutoOrbit() {
    if (this.engine && typeof this.engine.getAutoOrbit === "function") return this.engine.getAutoOrbit();
    return { enabled: Boolean(this._autoOrbit), active: Boolean(this._autoOrbit), paused: false, speed: this._autoOrbitSpeed ?? 0.18 };
  }

  getPhase7Stats() {
    if (this.engine && typeof this.engine.getPhase7Stats === "function") return this.engine.getPhase7Stats();
    return { seasonIndex: this.getSeason().index, weatherCount: this._phase7Weather.length, monumentCount: this._phase7Monuments.length, autoOrbit: Boolean(this._autoOrbit) };
  }

  getPhase7GraphicsState() {
    return {
      phase7Graphics: this.hasPhase7Graphics(),
      seasonMode: this._seasonMode || "auto",
      season: this.getSeason(),
      simSeasonIndex: this._simSeasonIndex ?? null,
      weather: this.getWeatherEffects(),
      monuments: this.getPhase7Monuments(),
      autoOrbit: this.getAutoOrbit(),
      stats: this.getPhase7Stats(),
      syncCount: this._phase7SyncCount,
    };
  }

  _updateLabels3D() {
    if (!this.engine || !this.labelsRoot || this._labelPool.length === 0) return;
    const W = this.engine.cssW, H = this.engine.cssH;
    const lod = this.getZoomLodBand();
    const dist = lod.dist;
    const band = lod.band;
    const isPolitics = this.overlay === "politics";
    const placed = [];
    const visiblePlaces = [];

    const overlaps = (box) => {
      for (const p of placed) {
        if (box.x0 < p.x1 && box.x1 > p.x0 && box.y0 < p.y1 && box.y1 > p.y0) return true;
      }
      return false;
    };

    for (const item of this._labelPool) {
      let show = false;
      if (item.kind === "realm") {
        // Reichsnamen im Politik-Layer bei Ueberblick & weitem Regional-Zoom
        show = isPolitics && (band === "overview" || (band === "regional" && dist >= 90));
      } else {
        // Phase 19: zoom-gestaffelte Orts-Labels ueber alle Overlays
        if (band === "overview") {
          show = item.capital || item.tier >= 3;
        } else if (band === "regional") {
          show = item.capital || item.tier >= 1;
        } else {
          show = true; // Nahaufnahme: alle 4 Stufen inkl. Doerfer (tier 0)
        }
      }

      if (!show) {
        item.el.style.display = "none";
        continue;
      }

      if (item.kind === "city") {
        item.el.classList.toggle("closeup", band === "closeup");
        item.el.dataset.band = band;
      }

      const y = Math.max(0, this.engine.heightAt(item.x, item.z)) + (item.kind === "city" ? 2.4 : 3.2);
      const sp = this.engine.project(item.x, y, item.z);
      if (!sp || sp[0] < 24 || sp[0] > W - 24 || sp[1] < 44 || sp[1] > H - 36) {
        item.el.style.display = "none";
        continue;
      }

      const dimKey = band + ":" + this.lang;
      let dims = item._dims[dimKey];
      if (!dims) {
        item.el.style.visibility = "hidden";
        item.el.style.display = "flex";
        const w = item.el.offsetWidth || item.estW;
        const h = item.el.offsetHeight || (band === "closeup" && item.kind === "city" ? 30 : item.estH);
        dims = { w, h };
        item._dims[dimKey] = dims;
      }

      const sx = sp[0];
      const sy = sp[1] + (item.kind === "city" ? 12 : -4);
      const pad = item.kind === "realm" ? 6 : 4;
      const halfW = dims.w * 0.5;
      const halfH = dims.h * 0.5;
      const box = {
        x0: sx - halfW - pad,
        x1: sx + halfW + pad,
        y0: sy - halfH - pad,
        y1: sy + halfH + pad,
      };

      if (overlaps(box)) {
        item.el.style.display = "none";
        continue;
      }

      placed.push(box);
      item.el.style.visibility = "visible";
      item.el.style.display = "flex";
      item.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;

      if (item.kind === "city") {
        visiblePlaces.push({
          provId: item.provId,
          name: item.name,
          tier: item.tier,
          capital: item.capital,
          band,
          rect: { x0: sx - halfW, x1: sx + halfW, y0: sy - halfH, y1: sy + halfH },
        });
      }
    }

    this._visiblePlaceLabels = visiblePlaces;
  }

  // ------------------------------------------------------------------ 2D Fallback Renderer
  _screenToMap2D(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      mx: this.cam.x + (sx - rect.width / 2) / this.cam.zoom,
      my: this.cam.y + (sy - rect.height / 2) / this.cam.zoom,
    };
  }

  _pickProvince2D(clientX, clientY) {
    if (!this.snapshot) return null;
    const { mx, my } = this._screenToMap2D(clientX, clientY);
    const ix = Math.floor(mx), iy = Math.floor(my);
    if (ix < 0 || iy < 0 || ix >= this.snapshot.mapW || iy >= this.snapshot.mapH) return null;
    const pid = this.snapshot.provinceIdMap[iy * this.snapshot.mapW + ix];
    return pid === 0xFFFF || pid >= this.snapshot.provCount ? null : pid;
  }

  _rebuildRaster2D() {
    const s = this.snapshot;
    if (!s || !this.world) return;
    const { mapW: W, mapH: H, heightmap, biomemap, provinceIdMap, borderMask, provinces, nations } = s;
    const data = this.imgData.data;
    const tint = EPOCH_TINT[this.epoch] || EPOCH_TINT.antiquity;

    let maxGdp = 1, maxPop = 1, maxPrice = 2, maxMil = 1;
    for (const p of this.world.provinces) {
      if (p.gdp > maxGdp) maxGdp = p.gdp;
      if (p.population > maxPop) maxPop = p.population;
      if (p.price > maxPrice) maxPrice = p.price;
      if (p.military > maxMil) maxMil = p.military;
    }

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = y * W + x;
        const pid = provinceIdMap[idx];
        const h = heightmap[idx];
        const hL = heightmap[y * W + Math.max(0, x - 1)];
        const hR = heightmap[y * W + Math.min(W - 1, x + 1)];
        const hU = heightmap[Math.max(0, y - 1) * W + x];
        const hD = heightmap[Math.min(H - 1, y + 1) * W + x];
        const shade = clamp(1.0 + ((hL - hR) * 0.65 + (hU - hD) * 0.65) / 140, 0.72, 1.26);

        let rgb;
        if (pid === 0xFFFF || pid >= provinces.length) {
          const depth = h / 255;
          rgb = lerpRgb([9, 24, 46], [36, 108, 120], Math.min(1, depth * 2.4));
          if (this.overlay === "trade") rgb = lerpRgb(rgb, [10, 18, 30], 0.55);
        } else {
          const prov = this.world.provinces[pid];
          const bCol = BIOME_RGB[biomemap[idx] % BIOME_RGB.length] || BIOME_RGB[2];
          if (this.overlay === "terrain") {
            rgb = [bCol[0] * shade, bCol[1] * shade, bCol[2] * shade];
          } else if (this.overlay === "politics") {
            const nat = nations[prov.realm];
            rgb = lerpRgb(bCol, nat ? nat.color : [140, 140, 140], 0.58).map((v) => v * shade);
          } else if (this.overlay === "economy") {
            rgb = ramp3Rgb([31, 26, 92], [26, 148, 153], [245, 204, 92], Math.pow(prov.gdp / maxGdp, 0.55));
          } else if (this.overlay === "trade") {
            rgb = lerpRgb([24, 34, 46], [88, 118, 132], prov.prosperity).map((v) => v * shade);
          } else if (this.overlay === "prices") {
            rgb = ramp3Rgb([59, 76, 192], [221, 221, 221], [180, 4, 38], prov.price / maxPrice);
          } else if (this.overlay === "population") {
            rgb = ramp3Rgb([250, 240, 200], [237, 133, 61], [140, 26, 41], Math.pow(prov.population / maxPop, 0.5));
          } else if (this.overlay === "culture") {
            const pal = [[78,121,167],[242,142,43],[225,87,89],[118,183,178],[89,161,79],[237,201,72]];
            rgb = pal[prov.culture % pal.length].map((v) => v * shade);
          } else if (this.overlay === "unrest") {
            rgb = ramp3Rgb([41, 158, 102], [237, 179, 64], [199, 41, 51], prov.unrest);
          } else if (this.overlay === "military") {
            rgb = ramp3Rgb([242, 240, 230], [122, 143, 181], [43, 58, 103], Math.pow(prov.military / maxMil, 0.5));
          } else if (this.overlay === "ideology") {
            const pal = [[61,128,199],[194,76,71],[219,168,56],[71,163,112],[143,92,184]];
            rgb = pal[prov.ideology % pal.length].map((v) => v * shade);
          } else {
            rgb = ramp3Rgb([166, 97, 26], [245, 245, 245], [1, 133, 113], prov.fertility);
          }
          if (borderMask[idx] > 0) rgb = [rgb[0] * 0.58, rgb[1] * 0.58, rgb[2] * 0.58];
        }

        const p4 = idx * 4;
        data[p4] = clamp(Math.round(rgb[0] * tint[0]), 0, 255);
        data[p4 + 1] = clamp(Math.round(rgb[1] * tint[1]), 0, 255);
        data[p4 + 2] = clamp(Math.round(rgb[2] * tint[2]), 0, 255);
        data[p4 + 3] = 255;
      }
    }
    this.offCtx.putImageData(this.imgData, 0, 0);
    this._dirtyRaster = false;
  }

  render() {
    if (this.engine) return; // WebGL2 rendert über eigene rAF-Schleife
    if (!this.ctx || !this.snapshot) return;
    if (this._dirtyRaster) this._rebuildRaster2D();
    this._frameCount2d++;
    const ctx = this.ctx;
    const cw = this.canvas.width, ch = this.canvas.height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#081423";
    ctx.fillRect(0, 0, cw, ch);

    const scale = this.cam.zoom * dpr;
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    ctx.translate(cw / 2 - this.cam.x * scale, ch / 2 - this.cam.y * scale);
    ctx.scale(scale, scale);
    ctx.drawImage(this.offscreen, 0, 0);
    ctx.restore();
  }

  // ------------------------------------------------------------------ Chunk 101: Kartenwerk Phase 8 (Infrastruktur, Stadtstufen, Overlays, Fokus-Kamera)
  hasPhase8Graphics() {
    const e = this.engine;
    return Boolean(e && typeof e.setInfrastructure === "function" && typeof e.setCityTiers === "function" && typeof e.getPhase8Stats === "function");
  }

  /** Simulations-Adapter anbinden; danach synchronisiert jeder loadSnapshot die Phase-8-Grafik automatisch. */
  bindPhase8Sim(sim) {
    this._phase8Sim = sim || null;
    return this.syncPhase8Graphics();
  }

  _phase8OwnerOf(p) {
    const o = Number(p?.owner);
    return Number.isInteger(o) && o >= 0 && o !== 65535 ? o : -1;
  }

  /**
   * Phase-8-Daten aus der Simulation an die Karte uebertragen:
   * 3D-Netz (Kanten mit Stufe >= 1, Hubs = Provinzen mit Infrastruktur), Stadtstufen je Provinz,
   * Overlay-Werte je Provinz (Infrastruktur 0..3, Arbeitslosigkeit der Besitzernation, Lieferengpass 1 - supply_efficiency).
   */
  syncPhase8Graphics(sim) {
    if (sim) this._phase8Sim = sim;
    const src = this._phase8Sim;
    if (!src || typeof src.getInfrastructure !== "function") return this.getPhase8GraphicsState();
    const snap = src.snapshot || this.snapshot;
    const provs = Array.isArray(snap?.provinces) ? snap.provinces : [];
    const nations = Array.isArray(snap?.nations) ? snap.nations : [];
    const infra = src.getInfrastructure() || { provinces: [], edges: [] };
    const chains = typeof src.getSupplyChains === "function" ? src.getSupplyChains() : [];
    const demo = typeof src.getDemographics === "function" ? src.getDemographics() : { world: {}, nations: [] };
    const summary = Array.isArray(src.metrics?.nations_summary) ? src.metrics.nations_summary : [];

    const infraById = new Map();
    for (const r of infra.provinces || []) infraById.set(Number(r.id), r);
    const chainByNation = new Map();
    for (const c of chains || []) chainByNation.set(Number(c.nation_id), c);
    const demoByNation = new Map();
    for (const d of demo.nations || []) demoByNation.set(Number(d.nation_id), d);
    const epochByNation = new Map();
    for (const n of summary) epochByNation.set(Number(n.id), Number(n.epoch));
    const worldUnemp = Number(demo.world?.unemployment_rate) || 0;

    const n = provs.length;
    const ovInfra = new Array(n).fill(0);
    const ovUnemp = new Array(n).fill(worldUnemp);
    const ovBottle = new Array(n).fill(0);
    const cities = [];
    const hubs = [];
    for (let i = 0; i < n; i++) {
      const p = provs[i];
      const pid = Number(p.id ?? i);
      const row = infraById.get(pid) || null;
      const owner = this._phase8OwnerOf(p);
      const lvl = row ? Math.max(0, Math.min(3, Number(row.level) || 0)) : 0;
      ovInfra[i] = lvl;
      const dn = demoByNation.get(owner);
      if (dn) ovUnemp[i] = Number(dn.unemployment_rate) || 0;
      const ch = chainByNation.get(owner);
      if (ch) {
        const eff = Number(ch.supply_efficiency);
        const util = Number(ch.industrial_utilization);
        const base = Number.isFinite(eff) ? eff : (Number.isFinite(util) ? util : 1);
        ovBottle[i] = Math.max(0, Math.min(1, 1 - base));
      }
      const tier = row ? Math.max(0, Math.min(3, Math.round(Number(row.city_tier) || 0))) : Math.max(0, Math.min(3, Number(p.cityLevel) || 0));
      const nat = owner >= 0 ? nations.find((x) => Number(x.id) === owner) : null;
      let ep = this._manualEpoch ? this.getEpochIndex() : epochByNation.get(owner);
      if (!Number.isInteger(ep) || ep < 0 || ep > 3) ep = this.getEpochIndex();
      cities.push({
        provinceId: pid,
        tier,
        epoch: ep,
        industrialUtilization: ch ? Math.max(0, Math.min(1, Number(ch.industrial_utilization) || 0)) : 0,
        nationColor: nat && Array.isArray(nat.color) ? nat.color.slice() : null,
      });
      if (lvl >= 1) hubs.push({ provinceId: pid, level: lvl });
    }
    const edges = (infra.edges || []).filter((e) => Number(e.level) >= 1).map((e) => ({ a: Number(e.a), b: Number(e.b), level: Number(e.level), traffic: Number(e.traffic) || 0 }));

    this._phase8Overlay = { infrastructure: ovInfra, unemployment: ovUnemp, supply_bottleneck: ovBottle };
    this.setInfrastructure(edges, hubs);
    this.setCityTiers(cities);
    const e = this.engine;
    if (e && typeof e.updateFrame === "function") {
      e.updateFrame({ infrastructure: ovInfra, unemployment: ovUnemp, supply_bottleneck: ovBottle });
    }
    this._phase8SyncCount++;
    return this.getPhase8GraphicsState();
  }

  setInfrastructure(edges, hubs) {
    this._phase8Edges = Array.isArray(edges) ? edges.map((x) => ({ ...x })) : [];
    this._phase8Hubs = Array.isArray(hubs) ? hubs.map((x) => (x && typeof x === "object" ? { ...x } : x)) : [];
    if (this.engine && typeof this.engine.setInfrastructure === "function") this.engine.setInfrastructure(edges, hubs);
    return this.getInfrastructure();
  }

  getInfrastructure() {
    if (this.engine && typeof this.engine.getInfrastructure === "function") return this.engine.getInfrastructure();
    return { edges: (this._phase8Edges || []).slice(), hubs: (this._phase8Hubs || []).slice(), visible: this._phase8InfraVisible !== false };
  }

  setInfrastructureVisible(visible) {
    this._phase8InfraVisible = Boolean(visible);
    if (this.engine && typeof this.engine.setInfrastructureVisible === "function") this.engine.setInfrastructureVisible(this._phase8InfraVisible);
    if (!this.engine) { this._dirtyRaster = true; this.render(); }
    return this.getInfrastructureVisible();
  }

  getInfrastructureVisible() {
    if (this.engine && typeof this.engine.getInfrastructureVisible === "function") return Boolean(this.engine.getInfrastructureVisible());
    return this._phase8InfraVisible !== false;
  }

  setCityTiers(cities) {
    this._phase8Cities = Array.isArray(cities) ? cities.map((x) => ({ ...x })) : [];
    if (this.engine && typeof this.engine.setCityTiers === "function") this.engine.setCityTiers(cities);
    if (this.world) this._rebuildLabelDOM();
    return this.getCityTiers();
  }

  getCityTiers() {
    if (this.engine && typeof this.engine.getCityTiers === "function") return this.engine.getCityTiers();
    return (this._phase8Cities || []).slice();
  }

  getPhase8OverlayData() {
    const o = this._phase8Overlay || { infrastructure: [], unemployment: [], supply_bottleneck: [] };
    return { infrastructure: o.infrastructure.slice(), unemployment: o.unemployment.slice(), supply_bottleneck: o.supply_bottleneck.slice() };
  }

  /** Sanfte Phase-8-Kamerafahrt (kubisches Ease-in-out) auf eine Provinz; waehlt die Provinz aus. */
  focusProvinceSmooth(provId, durationMs = 700) {
    const p = this.findProvince(provId);
    if (!p) return null;
    const dur = Number.isFinite(Number(durationMs)) ? Math.max(0, Number(durationMs)) : 700;
    this.cameraPreset = "focus";
    this._userAdjustedCamera = true;
    if (this.engine && typeof this.engine.focusProvince === "function") {
      this.engine.focusProvince(p.id, dur);
    } else if (!this.engine) {
      this.cam = { x: Number(p.cx), y: Number(p.cy), zoom: Math.max(this.cam.zoom, 6.5) };
    }
    this.focusedProv = p.id;
    this.selectedProv = p.id;
    if (this.engine) this.engine.selectProvince(p.id, false);
    this.callbacks.onSelectProvince?.(p.id);
    if (!this.engine) this.render();
    return p;
  }

  isFocusActive() {
    if (this.engine && typeof this.engine.isFocusActive === "function") return Boolean(this.engine.isFocusActive());
    return false;
  }

  getPhase8Stats() {
    if (this.engine && typeof this.engine.getPhase8Stats === "function") return this.engine.getPhase8Stats();
    return { edgeCount: (this._phase8Edges || []).length, hubCount: (this._phase8Hubs || []).length, vehicleCount: 0, infrastructureVisible: this._phase8InfraVisible !== false, cityTierCount: (this._phase8Cities || []).length, smokeParticleCount: 0, focusActive: false };
  }

  getPhase8GraphicsState() {
    return {
      phase8Graphics: this.hasPhase8Graphics(),
      infrastructure: this.getInfrastructure(),
      infrastructureVisible: this.getInfrastructureVisible(),
      cityTiers: this.getCityTiers(),
      overlays: this.getPhase8OverlayData(),
      stats: this.getPhase8Stats(),
      syncCount: this._phase8SyncCount,
    };
  }

  // ------------------------------------------------------------------ Chunk 105: Kartenwerk Phase 9 (Garnisonen, Fronten, Paktboegen, Atlas-Modus, Overlays)
  hasPhase9Graphics() {
    const e = this.engine;
    return Boolean(e && typeof e.setMilitaryState === "function" && typeof e.setDiplomaticPacts === "function" && typeof e.getPhase9Stats === "function");
  }

  /** Simulations-Adapter anbinden; danach synchronisiert jeder loadSnapshot die Phase-9-Grafik automatisch. */
  bindPhase9Sim(sim) {
    this._phase9Sim = sim || null;
    return this.syncPhase9Graphics();
  }

  _phase9CapitalOf(nationId, snap) {
    const nid = Number(nationId);
    if (!Number.isInteger(nid) || nid < 0) return -1;
    const cities = Array.isArray(snap?.cities) ? snap.cities : [];
    let best = null;
    for (const c of cities) {
      if (Number(c.owner) !== nid) continue;
      if (!best || Number(c.pop) > Number(best.pop)) best = c;
    }
    if (best) return Number(best.provId);
    const provs = Array.isArray(snap?.provinces) ? snap.provinces : [];
    let bp = null;
    for (const p of provs) {
      if (Number(p.owner) !== nid) continue;
      if (!bp || Number(p.pop) > Number(bp.pop)) bp = p;
    }
    return bp ? Number(bp.id) : -1;
  }

  /** Provinz-Nachbarschaft aus der Provinz-ID-Karte (4er-Nachbarschaft), gecacht je Geometrie. */
  _phase9Adjacency(snap) {
    const map = snap?.provinceIdMap;
    const w = Number(snap?.mapW) || 0;
    const h = Number(snap?.mapH) || 0;
    if (!map || !w || !h) return null;
    const sig = this._geoSig + ":" + (snap.provCount || 0);
    if (this._phase9Adj && this._phase9AdjSig === sig) return this._phase9Adj;
    const adj = new Map();
    const add = (a, b) => {
      if (a === b || a === 65535 || b === 65535) return;
      let s = adj.get(a);
      if (!s) { s = new Set(); adj.set(a, s); }
      s.add(b);
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const a = map[y * w + x];
        if (x + 1 < w) { const b = map[y * w + x + 1]; add(a, b); add(b, a); }
        if (y + 1 < h) { const b = map[(y + 1) * w + x]; add(a, b); add(b, a); }
      }
    }
    this._phase9Adj = adj;
    this._phase9AdjSig = sig;
    return adj;
  }

  /**
   * Phase-9-Daten aus der Simulation an die Karte uebertragen:
   * Garnisonen je Provinz, Fronten (aktive Kriegsgrenzen aus metrics.frontlines + Nachbarpaare mit frontline_pressure > 0),
   * Paktboegen zwischen Hauptstadt-Provinzen, Overlay-Werte je Provinz (Institutionen, Korruption, Nachschub).
   */
  syncPhase9Graphics(sim) {
    if (sim) this._phase9Sim = sim;
    const src = this._phase9Sim;
    if (!src || typeof src.getPhase9Metrics !== "function") return this.getPhase9GraphicsState();
    const snap = src.snapshot || this.snapshot;
    const provs = Array.isArray(snap?.provinces) ? snap.provinces : [];
    const p9 = src.getPhase9Metrics();
    const n = provs.length;
    const ownerOf = (i) => this._phase8OwnerOf(provs[i]);
    const indexById = new Map();
    for (let i = 0; i < n; i++) indexById.set(Number(provs[i].id ?? i), i);

    const natById = new Map();
    for (const r of p9.nations || []) natById.set(Number(r.nation_id), r);
    const logById = new Map();
    for (const r of p9.provinces || []) logById.set(Number(r.id), r);

    const ovInst = new Array(n).fill(0);
    const ovCorr = new Array(n).fill(0);
    const ovSupply = new Array(n).fill(0);
    const garrisons = [];
    const pressure = new Array(n).fill(0);
    let maxGar = 0;
    for (let i = 0; i < n; i++) {
      const pid = Number(provs[i].id ?? i);
      const row = logById.get(pid) || null;
      const owner = ownerOf(i);
      const nat = natById.get(owner) || null;
      if (nat) {
        ovInst[i] = Math.max(0, Math.min(1, Number(nat.institution_quality) || 0));
        ovCorr[i] = Math.max(0, Math.min(1, Number(nat.corruption_index) || 0));
      }
      const g = row ? Math.max(0, Number(row.garrison_strength) || 0) : 0;
      const sup = row ? Math.max(0, Math.min(1, Number(row.supply_line_health) || 0)) : 0;
      const fp = row ? Math.max(0, Math.min(1, Number(row.frontline_pressure) || 0)) : 0;
      ovSupply[i] = sup;
      pressure[i] = fp;
      maxGar = Math.max(maxGar, g);
      if (row && owner >= 0) garrisons.push({ provinceId: pid, nationId: owner, strength: g, supplyHealth: sup });
    }
    // Garnisonsstaerke ist absolut (typisch < 100): auf den Welt-Hoechstwert normieren, damit die Standarten lesbar bleiben
    const garScale = maxGar > 0 ? maxGar : 1;
    for (const g of garrisons) g.strength = Math.max(0.05, Math.min(1, g.strength / garScale));

    const fronts = [];
    const seen = new Set();
    const key = (a, b) => (a < b ? a + ":" + b : b + ":" + a);
    const wars = Array.isArray(src.metrics?.diplomacy?.wars) ? src.metrics.diplomacy.wars : [];
    const warPairs = new Set(wars.map((w) => key(Number(w.nation_a), Number(w.nation_b))));
    const fl = Array.isArray(src.metrics?.frontlines) ? src.metrics.frontlines : [];
    for (const f of fl) {
      const a = Number(f.from_prov ?? f.fromProv);
      const b = Number(f.to_prov ?? f.toProv);
      if (!indexById.has(a) || !indexById.has(b) || a === b) continue;
      const k = key(a, b);
      if (seen.has(k)) continue;
      seen.add(k);
      const pa = pressure[indexById.get(a)] || 0;
      const pb = pressure[indexById.get(b)] || 0;
      const inten = Number(f.intensity);
      const pr = Math.max(pa, pb, Number.isFinite(inten) ? Math.max(0, Math.min(1, inten)) * 0.5 : 0.5);
      fronts.push({ provA: a, provB: b, pressure: Math.max(0.05, Math.min(1, pr)) });
    }
    // Fruehe Kriegsphase: frontline_pressure > 0, aber metrics.frontlines noch leer -> Nachbarpaare an der Kriegsgrenze
    const adj = fronts.length ? null : this._phase9Adjacency(snap);
    if (adj) {
      for (let i = 0; i < n; i++) {
        const a = Number(provs[i].id ?? i);
        const oa = ownerOf(i);
        const nb = adj.get(a);
        if (!nb || oa < 0) continue;
        for (const b of nb) {
          const j = indexById.get(Number(b));
          if (j === undefined) continue;
          const ob = ownerOf(j);
          if (ob < 0 || ob === oa) continue;
          const pa = pressure[i] || 0;
          const pb = pressure[j] || 0;
          if (!(pa > 0 || pb > 0)) continue;
          if (warPairs.size && !warPairs.has(key(oa, ob))) continue;
          const k = key(a, Number(b));
          if (seen.has(k)) continue;
          seen.add(k);
          fronts.push({ provA: a, provB: Number(b), pressure: Math.max(0.05, Math.max(pa, pb)) });
        }
      }
    }
    // Weiterhin keine Frontsegmente, aber Frontdruck vorhanden: jede Druckprovinz mit der naechsten Provinz einer Kriegsgegner-Nation verbinden
    if (!fronts.length && warPairs.size) {
      const covered = new Set();
      for (let i = 0; i < n; i++) {
        if (!(pressure[i] > 0)) continue;
        const a = Number(provs[i].id ?? i);
        if (covered.has(a)) continue;
        const oa = ownerOf(i);
        if (oa < 0) continue;
        let best = -1, bestD = Infinity;
        for (let j = 0; j < n; j++) {
          const ob = ownerOf(j);
          if (ob < 0 || ob === oa || !warPairs.has(key(oa, ob))) continue;
          const dx = Number(provs[j].cx) - Number(provs[i].cx);
          const dy = Number(provs[j].cy) - Number(provs[i].cy);
          const d = dx * dx + dy * dy - (pressure[j] > 0 ? 1e6 : 0);
          if (d < bestD) { bestD = d; best = j; }
        }
        if (best < 0) continue;
        const b = Number(provs[best].id ?? best);
        const k = key(a, b);
        covered.add(a);
        covered.add(b);
        if (seen.has(k) || a === b) continue;
        seen.add(k);
        fronts.push({ provA: a, provB: b, pressure: Math.max(0.05, Math.max(pressure[i], pressure[best])) });
      }
    }

    const pacts = [];
    for (const p of p9.diplomatic_pacts || []) {
      const t = Number(p.pact_type);
      if (!(t >= 1 && t <= 4)) continue;
      const a = this._phase9CapitalOf(p.nation_a, snap);
      const b = this._phase9CapitalOf(p.nation_b, snap);
      if (a < 0 || b < 0 || a === b) continue;
      pacts.push({ fromProv: a, toProv: b, pactType: t, nationA: Number(p.nation_a), nationB: Number(p.nation_b), strength: 0.85 });
    }

    this._phase9Overlay = { institutions: ovInst, corruption: ovCorr, supply_lines: ovSupply };
    this._phase9Fronts = fronts;
    this._phase9Pacts = pacts;
    this._phase9Garrisons = garrisons;
    this.setMilitaryState(garrisons, fronts);
    this.setDiplomaticPacts(pacts);
    const e = this.engine;
    if (e && typeof e.updateFrame === "function") {
      e.updateFrame({ institutions: ovInst, corruption: ovCorr, supply_lines: ovSupply });
    }
    this._phase9SyncCount = (this._phase9SyncCount || 0) + 1;
    return this.getPhase9GraphicsState();
  }

  setMilitaryState(garrisons, fronts) {
    if (Array.isArray(garrisons)) this._phase9Garrisons = garrisons.map((x) => ({ ...x }));
    if (Array.isArray(fronts)) this._phase9Fronts = fronts.map((x) => ({ ...x }));
    if (this.engine && typeof this.engine.setMilitaryState === "function") {
      this.engine.setMilitaryState(this._phase9Garrisons || [], this._phase9Fronts || []);
    }
    return this.getMilitaryState();
  }

  getMilitaryState() {
    if (this.engine && typeof this.engine.getMilitaryState === "function") return this.engine.getMilitaryState();
    return { garrisons: (this._phase9Garrisons || []).slice(), fronts: (this._phase9Fronts || []).slice(), visible: this._phase9Layers?.military !== false };
  }

  setDiplomaticPacts(pacts) {
    this._phase9Pacts = Array.isArray(pacts) ? pacts.map((x) => ({ ...x })) : [];
    if (this.engine && typeof this.engine.setDiplomaticPacts === "function") this.engine.setDiplomaticPacts(pacts);
    return this.getDiplomaticPacts();
  }

  getDiplomaticPacts() {
    if (this.engine && typeof this.engine.getDiplomaticPacts === "function") return this.engine.getDiplomaticPacts();
    return { pacts: (this._phase9Pacts || []).slice(), visible: this._phase9Layers?.pacts !== false };
  }

  setAtlasMode(enabled) {
    this._phase9Atlas = Boolean(enabled);
    if (this.engine && typeof this.engine.setAtlasMode === "function") this.engine.setAtlasMode(this._phase9Atlas);
    if (!this.engine) { this._dirtyRaster = true; this.render(); }
    return this.getAtlasMode();
  }

  getAtlasMode() {
    if (this.engine && typeof this.engine.getAtlasMode === "function") return Boolean(this.engine.getAtlasMode());
    return Boolean(this._phase9Atlas);
  }

  setLayerVisibility(keyOrObj, val) {
    if (!this._phase9Layers) this._phase9Layers = { military: true, pacts: true };
    if (keyOrObj && typeof keyOrObj === "object") {
      for (const [k, v] of Object.entries(keyOrObj)) this.setLayerVisibility(k, v);
      return this.getLayerVisibility();
    }
    if (typeof keyOrObj === "string") {
      const kl = keyOrObj.trim().toLowerCase();
      if (kl === "military" || kl === "garrisons" || kl === "fronts") this._phase9Layers.military = Boolean(val);
      else if (kl === "pacts" || kl === "diplomaticpacts" || kl === "diplomatic_pacts") this._phase9Layers.pacts = Boolean(val);
      else this._phase9Layers[keyOrObj] = Boolean(val);
      // Chunk 115: Layer «demographics» lokal mitfuehren (auch ohne Kartenwerk-v12-Engine)
      if (kl === "demographics" || kl === "demographic" || kl === "demografie" || kl === "demography") this._phase12DemographicsVisible = Boolean(val);
    }
    if (this.engine && typeof this.engine.setLayerVisibility === "function") this.engine.setLayerVisibility(keyOrObj, val);
    if (!this.engine) { this._dirtyRaster = true; this.render(); }
    return this.getLayerVisibility();
  }

  getLayerVisibility() {
    if (this.engine && typeof this.engine.getLayerVisibility === "function") return this.engine.getLayerVisibility();
    return { ...(this._phase9Layers || { military: true, pacts: true }) };
  }

  getPhase9OverlayData() {
    const o = this._phase9Overlay || { institutions: [], corruption: [], supply_lines: [] };
    return { institutions: o.institutions.slice(), corruption: o.corruption.slice(), supply_lines: o.supply_lines.slice() };
  }

  getPhase9Stats() {
    if (this.engine && typeof this.engine.getPhase9Stats === "function") return this.engine.getPhase9Stats();
    return {
      garrisonCount: (this._phase9Garrisons || []).length,
      frontCount: (this._phase9Fronts || []).length,
      pactCount: (this._phase9Pacts || []).length,
      atlasMode: Boolean(this._phase9Atlas),
      militaryVisible: this._phase9Layers?.military !== false,
      pactsVisible: this._phase9Layers?.pacts !== false,
    };
  }

  getPhase9GraphicsState() {
    return {
      phase9Graphics: this.hasPhase9Graphics(),
      military: this.getMilitaryState(),
      pacts: this.getDiplomaticPacts(),
      atlasMode: this.getAtlasMode(),
      layerVisibility: this.getLayerVisibility(),
      overlays: this.getPhase9OverlayData(),
      stats: this.getPhase9Stats(),
      syncCount: this._phase9SyncCount || 0,
    };
  }

  // ================================================================
  // Chunk 109 (Phase 10 — v10.0): Oekologie, Kultur-Overlays & Kamera-Kino
  // ================================================================

  hasPhase10Graphics() {
    const e = this.engine;
    return Boolean(e && typeof e.setEcologyState === "function" && typeof e.setCameraBookmarks === "function" && typeof e.playCameraTour === "function");
  }

  /** Simulations-Adapter anbinden; danach synchronisiert jeder loadSnapshot die Phase-10-Grafik automatisch. */
  bindPhase10Sim(sim) {
    this._phase10Sim = sim || null;
    return this.syncPhase10State();
  }

  /** Alias fuer syncPhase10State(phase10OrSim). */
  pushPhase10Frame(phase10OrSim) {
    return this.syncPhase10State(phase10OrSim);
  }

  /**
   * Synchronisiert Phase-10-Oekologie & Analyse-Overlays (cultural_influence, literacy, ecology) an map_engine.js.
   * Akzeptiert entweder einen SimAdapter oder direkt ein metrics.phase10-Objekt.
   */
  syncPhase10State(phase10OrSim) {
    let p10 = null;
    if (phase10OrSim && typeof phase10OrSim.getPhase10 === "function") {
      this._phase10Sim = phase10OrSim;
      p10 = phase10OrSim.getPhase10();
    } else if (phase10OrSim && typeof phase10OrSim === "object" && (Array.isArray(phase10OrSim.provinces) || Array.isArray(phase10OrSim.nations))) {
      p10 = phase10OrSim;
    } else if (this._phase10Sim && typeof this._phase10Sim.getPhase10 === "function") {
      p10 = this._phase10Sim.getPhase10();
    }
    if (!p10 || !Array.isArray(p10.provinces)) return this.getPhase10Stats();

    const snap = this._phase10Sim?.snapshot || this.snapshot;
    const provCount = Math.max(snap?.provinces?.length || 0, p10.provinces.length);
    const ovCult = new Array(provCount).fill(0);
    const ovLit = new Array(provCount).fill(0);
    const ovEco = new Array(provCount).fill(0.5);
    const ecoState = [];

    for (const p of p10.provinces) {
      if (!p || typeof p !== "object") continue;
      const pid = Number(p.id);
      if (!Number.isInteger(pid) || pid < 0) continue;
      const forestCover = clamp(Number(p.forest_cover ?? p.forestCover ?? 0.5), 0, 1);
      const soilFertility = clamp(Number(p.soil_fertility ?? p.soilFertility ?? 0.5), 0, 1);
      const pollutionIndex = clamp(Number(p.pollution_index ?? p.pollutionIndex ?? 0), 0, 1);
      const lit = clamp(Number(p.literacy_rate ?? p.literacyRate ?? 0), 0, 1);
      const cult = clamp(Number(p.cultural_influence ?? p.culturalInfluence ?? 0), 0, 1);
      const ecoHealth = clamp(0.45 * forestCover + 0.35 * soilFertility + 0.2 * (1 - pollutionIndex), 0, 1);
      ecoState.push({ provinceId: pid, forestCover, soilFertility, pollutionIndex });
      if (pid < provCount) {
        ovCult[pid] = cult;
        ovLit[pid] = lit;
        ovEco[pid] = ecoHealth;
      }
    }

    this._phase10Ecology = ecoState;
    this._phase10Overlay = { cultural_influence: ovCult, literacy: ovLit, ecology: ovEco };
    const e = this.engine;
    if (e) {
      if (typeof e.setEcologyState === "function") e.setEcologyState(ecoState);
      if (typeof e._p10SetOverlayData === "function") {
        e._p10SetOverlayData("culture", ovCult);
        e._p10SetOverlayData("literacy", ovLit);
        e._p10SetOverlayData("ecology", ovEco);
      } else if (typeof e.updateFrame === "function") {
        e.updateFrame({ cultural_influence: ovCult, literacy: ovLit, ecology: ovEco, ecologyState: ecoState });
      }
    }
    this._phase10SyncCount = (this._phase10SyncCount || 0) + 1;
    return this.getPhase10Stats();
  }

  setEcologyState(provinces) {
    const list = Array.isArray(provinces) ? provinces.map((e) => ({
      provinceId: Number(e.provinceId ?? e.province_id ?? e.id ?? 0),
      forestCover: clamp(Number(e.forestCover ?? e.forest_cover ?? 0.5), 0, 1),
      soilFertility: clamp(Number(e.soilFertility ?? e.soil_fertility ?? 0.5), 0, 1),
      pollutionIndex: clamp(Number(e.pollutionIndex ?? e.pollution_index ?? 0), 0, 1),
    })) : [];
    this._phase10Ecology = list;
    if (this.engine && typeof this.engine.setEcologyState === "function") this.engine.setEcologyState(list);
    return this.getEcologyState();
  }

  getEcologyState() {
    if (this.engine && typeof this.engine.getEcologyState === "function") return this.engine.getEcologyState();
    return (this._phase10Ecology || []).map((e) => ({ ...e }));
  }

  setEcologyFXVisible(visible) {
    this._phase10EcologyFXVisible = Boolean(visible);
    if (this.engine && typeof this.engine.setLayerVisibility === "function") {
      this.engine.setLayerVisibility("ecologyFX", this._phase10EcologyFXVisible);
    }
    return this.isEcologyFXVisible();
  }

  isEcologyFXVisible() {
    if (this.engine && typeof this.engine.getLayerVisibility === "function") {
      const lv = this.engine.getLayerVisibility();
      if (lv && typeof lv.ecologyFX === "boolean") return lv.ecologyFX;
    }
    return this._phase10EcologyFXVisible !== false;
  }

  setCameraBookmarks(list) {
    const arr = Array.isArray(list) ? list.map((b) => ({ ...b })) : [];
    this._phase10Bookmarks = arr;
    if (this.engine && typeof this.engine.setCameraBookmarks === "function") this.engine.setCameraBookmarks(arr);
    return this.getCameraBookmarks();
  }

  getCameraBookmarks() {
    if (this.engine && typeof this.engine.getCameraBookmarks === "function") return this.engine.getCameraBookmarks();
    return (this._phase10Bookmarks || []).map((b) => ({ ...b }));
  }

  getCameraPose() {
    if (this.engine && typeof this.engine.getCameraPose === "function") return this.engine.getCameraPose();
    return { yaw: 0, pitch: 45, distance: 120, targetX: 0, targetZ: 0 };
  }

  flyToBookmark(idOrIndex, durationMs = 900) {
    if (this.engine && typeof this.engine.flyToBookmark === "function") {
      this.engine.flyToBookmark(idOrIndex, durationMs);
    }
    return this.getCameraTour();
  }

  playCameraTour(enabled, options = {}) {
    if (this.engine && typeof this.engine.playCameraTour === "function") {
      this.engine.playCameraTour(Boolean(enabled), options);
    }
    return this.getCameraTour();
  }

  getCameraTour() {
    if (this.engine && typeof this.engine.getCameraTour === "function") return this.engine.getCameraTour();
    return { active: false, index: -1, phase: null };
  }

  getPhase10OverlayData() {
    const o = this._phase10Overlay || { cultural_influence: [], literacy: [], ecology: [] };
    return {
      cultural_influence: o.cultural_influence.slice(),
      literacy: o.literacy.slice(),
      ecology: o.ecology.slice(),
    };
  }

  getPhase10Stats() {
    if (this.engine && typeof this.engine.getPhase10Stats === "function") {
      return { ...this.engine.getPhase10Stats(), syncCount: this._phase10SyncCount || 0 };
    }
    return {
      ecologyCount: (this._phase10Ecology || []).length,
      ecologyFXVisible: this._phase10EcologyFXVisible !== false,
      bookmarkCount: (this._phase10Bookmarks || []).length,
      tourActive: false,
      flyActive: false,
      syncCount: this._phase10SyncCount || 0,
    };
  }

  // ================================================================
  // Chunk 112 (Phase 11 — v11.0): Finanzen, 3D-Seehandel & Technologie-Overlays
  // ================================================================

  hasPhase11Graphics() {
    const e = this.engine;
    return Boolean(e && typeof e.setMaritimeRoutes === "function" && typeof e.getPhase11Stats === "function");
  }

  /** Simulations-Adapter anbinden; danach synchronisiert jeder loadSnapshot Phase 11 automatisch. */
  bindPhase11Sim(sim) {
    this._phase11Sim = sim || null;
    return this.syncPhase11State();
  }

  /** Alias fuer syncPhase11State(phase11OrSim). */
  pushPhase11Frame(phase11OrSim) {
    return this.syncPhase11State(phase11OrSim);
  }

  /**
   * Synchronisiert Phase-11-Overlays (finance, maritime_trade, tech_level), 3D-Seehandelsrouten und 3D-Haefen
   * aus SimAdapter oder einem metrics.phase11-Objekt an map_engine.js.
   */
  syncPhase11State(phase11OrSim) {
    let p11 = null;
    if (phase11OrSim && typeof phase11OrSim.getPhase11 === "function") {
      this._phase11Sim = phase11OrSim;
      p11 = phase11OrSim.getPhase11();
    } else if (phase11OrSim && typeof phase11OrSim === "object" && (Array.isArray(phase11OrSim.nations) || Array.isArray(phase11OrSim.ports) || Array.isArray(phase11OrSim.routes))) {
      p11 = phase11OrSim;
    } else if (this._phase11Sim && typeof this._phase11Sim.getPhase11 === "function") {
      p11 = this._phase11Sim.getPhase11();
    }
    if (!p11) return this.getPhase11Stats();

    const snap = this._phase11Sim?.snapshot || this.snapshot;
    const provs = Array.isArray(snap?.provinces) ? snap.provinces : [];
    const provCount = provs.length;

    const nationMap = new Map();
    for (const n of (p11.nations || [])) {
      if (n && Number.isInteger(Number(n.nation_id))) nationMap.set(Number(n.nation_id), n);
    }
    const portMap = new Map();
    let maxVol = 1;
    for (const pt of (p11.ports || [])) {
      if (!pt) continue;
      const pid = Number(pt.prov_id ?? pt.province_id ?? pt.provinceId);
      if (Number.isInteger(pid) && pid >= 0) {
        portMap.set(pid, pt);
        const v = Number(pt.maritime_trade_volume ?? pt.volume ?? 0);
        if (v > maxVol) maxVol = v;
      }
    }

    const ovFin = new Array(provCount).fill(0.15);
    const ovMar = new Array(provCount).fill(0);
    const ovTech = new Array(provCount).fill(0);

    for (let pid = 0; pid < provCount; pid++) {
      const owner = Number(provs[pid]?.owner);
      const nat = nationMap.get(owner);
      if (nat) {
        const stress = clamp(Number(nat.bank_stress) || 0, 0, 1);
        const d2g = clamp((Number(nat.debt_to_gdp) || 0) / 1.2, 0, 1);
        const ratingRisk = clamp((100 - (Number(nat.credit_rating) || 50)) / 100, 0, 1);
        const crisisBoost = (Number(nat.financial_crisis_ticks) || 0) > 0 ? 0.25 : 0;
        ovFin[pid] = clamp(0.50 * stress + 0.25 * d2g + 0.25 * ratingRisk + crisisBoost, 0, 1);

        const techCnt = Number(nat.tech_count) || 0;
        const rp = Array.isArray(nat.research_progress) ? nat.research_progress : [0, 0, 0];
        const avgProg = rp.length ? rp.reduce((s, x) => s + clamp(Number(x) || 0, 0, 1), 0) / rp.length : 0;
        ovTech[pid] = clamp((techCnt + avgProg) / 12, 0, 1);
      }
      const pt = portMap.get(pid);
      if (pt) {
        const volNorm = clamp((Number(pt.maritime_trade_volume) || 0) / maxVol, 0, 1);
        const lvlNorm = clamp((Number(pt.port_level) || 0) / 3, 0, 1);
        ovMar[pid] = clamp(0.65 * volNorm + 0.35 * lvlNorm, 0, 1);
      }
    }

    const routes = (p11.routes || []).map((r) => ({
      fromProv: Number(r.from_prov ?? r.fromProv ?? 0),
      toProv: Number(r.to_prov ?? r.toProv ?? 0),
      volume: Number(r.volume) || 0,
      blockaded: Boolean(r.blockaded),
    })).filter((r) => Number.isInteger(r.fromProv) && Number.isInteger(r.toProv) && r.fromProv !== r.toProv);

    const ports = (p11.ports || [])
      .filter((pt) => (Number(pt.port_level ?? pt.level) || 0) >= 1)
      .map((pt) => ({
        provinceId: Number(pt.prov_id ?? pt.province_id ?? pt.provinceId ?? 0),
        level: clamp(Number(pt.port_level ?? pt.level) || 1, 1, 3),
        blockaded: Boolean(pt.blockaded),
      }));

    this._phase11Routes = routes;
    this._phase11Ports = ports;
    this._phase11Overlay = { finance: ovFin, maritime_trade: ovMar, tech_level: ovTech };

    const e = this.engine;
    if (e) {
      if (typeof e.setMaritimeRoutes === "function") e.setMaritimeRoutes(routes, ports);
      if (typeof e.updateFrame === "function") {
        e.updateFrame({
          finance: ovFin,
          maritime_trade: ovMar,
          tech_level: ovTech,
          maritimeRoutes: routes,
          maritimePorts: ports,
          maritimeVisible: this._phase11MaritimeVisible !== false,
        });
      }
    }
    this._phase11SyncCount = (this._phase11SyncCount || 0) + 1;
    return this.getPhase11Stats();
  }

  setMaritimeRoutes(routes, ports) {
    if (routes && typeof routes === "object" && !Array.isArray(routes)) {
      return this.setMaritimeRoutes(routes.routes, routes.ports);
    }
    if (routes !== undefined) this._phase11Routes = Array.isArray(routes) ? routes.slice() : [];
    if (ports !== undefined) this._phase11Ports = Array.isArray(ports) ? ports.slice() : [];
    if (this.engine && typeof this.engine.setMaritimeRoutes === "function") {
      this.engine.setMaritimeRoutes(this._phase11Routes, ports === undefined ? undefined : this._phase11Ports);
    }
    return this.getMaritimeRoutes();
  }

  getMaritimeRoutes() {
    if (this.engine && typeof this.engine.getMaritimeRoutes === "function") return this.engine.getMaritimeRoutes();
    return {
      routes: (this._phase11Routes || []).map((r) => ({ ...r })),
      ports: (this._phase11Ports || []).map((p) => ({ ...p })),
      visible: this._phase11MaritimeVisible !== false,
    };
  }

  setMaritimeVisible(visible) {
    this._phase11MaritimeVisible = Boolean(visible);
    if (this.engine && typeof this.engine.setLayerVisibility === "function") {
      this.engine.setLayerVisibility("maritime", this._phase11MaritimeVisible);
    }
    return this._phase11MaritimeVisible;
  }

  isMaritimeVisible() {
    if (this.engine && typeof this.engine.getLayerVisibility === "function") {
      const lv = this.engine.getLayerVisibility();
      if (lv && typeof lv.maritime === "boolean") return lv.maritime;
    }
    return this._phase11MaritimeVisible !== false;
  }

  getPhase11OverlayData() {
    const o = this._phase11Overlay || { finance: [], maritime_trade: [], tech_level: [] };
    return {
      finance: o.finance.slice(),
      maritime_trade: o.maritime_trade.slice(),
      tech_level: o.tech_level.slice(),
    };
  }

  getPhase11Stats() {
    if (this.engine && typeof this.engine.getPhase11Stats === "function") {
      return { ...this.engine.getPhase11Stats(), syncCount: this._phase11SyncCount || 0 };
    }
    return {
      routeCount: (this._phase11Routes || []).length,
      blockadedRouteCount: (this._phase11Routes || []).filter((r) => r.blockaded).length,
      portCount: (this._phase11Ports || []).length,
      maritimeVisible: this._phase11MaritimeVisible !== false,
      syncCount: this._phase11SyncCount || 0,
    };
  }


  // ================================================================
  // Chunk 115 (Phase 12 — v12.0): Demografie, 3D-Staedte & Migration, Overlays 23-25
  // ================================================================

  /** true, wenn map_engine.js die Phase-12-API (setDemographicState) bereitstellt. */
  hasPhase12Graphics() {
    const e = this.engine;
    return Boolean(e && typeof e.setDemographicState === "function");
  }

  /** Simulations-Adapter anbinden; danach synchronisiert jeder loadSnapshot Phase 12 automatisch. */
  bindPhase12Sim(sim) {
    this._phase12Sim = sim || null;
    return this.syncPhase12State();
  }

  /**
   * Phase 12: 3D-Staedte & Migrationsstroeme an map_engine.js uebergeben.
   * cities: [{ prov_id, city_tier 0..4, urbanization_rate, housing_stress, nation_id }]
   * migrationFlows: [{ from_prov, to_prov, volume, kind, cross_border }]
   * Defensiv: ohne setDemographicState im Engine wird der Zustand nur lokal gehalten.
   */
  setDemographicState(cities, migrationFlows) {
    if (cities && !Array.isArray(cities) && typeof cities === "object") {
      const o = cities;
      migrationFlows = migrationFlows ?? o.migrationFlows ?? o.migration_flows ?? o.flows;
      cities = o.cities ?? o.provinces ?? [];
    }
    if (cities !== undefined && cities !== null) this._phase12Cities = Array.isArray(cities) ? cities.slice() : [];
    if (migrationFlows !== undefined && migrationFlows !== null) this._phase12Flows = Array.isArray(migrationFlows) ? migrationFlows.slice() : [];
    const e = this.engine;
    if (e && typeof e.setDemographicState === "function") {
      try { e.setDemographicState(this._phase12Cities || [], this._phase12Flows || []); } catch (err) { this._phase12EngineError = String(err && err.message || err); }
    }
    if (this.world) this._rebuildLabelDOM();
    return this.getDemographicState();
  }

  getDemographicState() {
    const e = this.engine;
    if (e && typeof e.getDemographicState === "function") {
      try { return { ...e.getDemographicState(), engineSupported: true }; } catch { /* fallback unten */ }
    }
    return {
      cities: (this._phase12Cities || []).map((c) => ({ ...c })),
      migrationFlows: (this._phase12Flows || []).map((f) => ({ ...f })),
      visible: this._phase12DemographicsVisible !== false,
      engineSupported: Boolean(e && typeof e.setDemographicState === "function"),
    };
  }

  /**
   * Synchronisiert Phase-12-Demografie (Staedte, Migrationsstroeme) und Overlays 23-25
   * (urbanization, social_unrest, migration) aus SimAdapter oder metrics.phase12.
   */
  syncPhase12State(phase12OrSim) {
    let p12 = null;
    if (phase12OrSim && typeof phase12OrSim.getPhase12 === "function") {
      this._phase12Sim = phase12OrSim;
      p12 = phase12OrSim.getPhase12();
    } else if (phase12OrSim && typeof phase12OrSim === "object" && (Array.isArray(phase12OrSim.provinces) || Array.isArray(phase12OrSim.migration_flows))) {
      p12 = phase12OrSim;
    } else if (this._phase12Sim && typeof this._phase12Sim.getPhase12 === "function") {
      p12 = this._phase12Sim.getPhase12();
    }
    if (!p12) return this.getPhase12Stats();
    const snap = this._phase12Sim?.snapshot || this.snapshot;
    const provs = Array.isArray(snap?.provinces) ? snap.provinces : [];
    const provCount = Math.max(provs.length, Array.isArray(p12.provinces) ? p12.provinces.length : 0);

    const byId = new Map();
    for (const p of (p12.provinces || [])) {
      const pid = Number(p?.prov_id);
      if (Number.isInteger(pid) && pid >= 0) byId.set(pid, p);
    }
    const ovUrb = new Array(provCount).fill(0);
    const ovUnrest = new Array(provCount).fill(0);
    const ovMig = new Array(provCount).fill(0);
    let maxNet = 1;
    for (const p of byId.values()) maxNet = Math.max(maxNet, Math.abs(Number(p.net_migration) || 0));
    const cities = [];
    for (let pid = 0; pid < provCount; pid++) {
      const p = byId.get(pid);
      if (!p) continue;
      ovUrb[pid] = clamp(Number(p.urbanization_rate) || 0, 0, 1);
      const strike = p.strike_active ? 0.25 : 0;
      ovUnrest[pid] = clamp((Number(p.social_tension) || 0) + strike, 0, 1);
      ovMig[pid] = clamp(0.5 + 0.5 * (Number(p.net_migration) || 0) / maxNet, 0, 1);
      cities.push({
        prov_id: pid,
        provId: pid,
        city_tier: clamp(Math.round(Number(p.city_tier) || 0), 0, 4),
        urbanization_rate: ovUrb[pid],
        housing_stress: clamp(Number(p.housing_stress) || 0, 0, 1),
        nation_id: Number(p.nation_id) || 0,
      });
    }
    const flows = (p12.migration_flows || []).map((f) => ({
      from_prov: Number(f.from_prov) || 0,
      to_prov: Number(f.to_prov) || 0,
      volume: Math.max(0, Number(f.volume) || 0),
      kind: f.kind || "economic",
      cross_border: Boolean(f.cross_border),
    })).filter((f) => f.from_prov !== f.to_prov);

    this._phase12Overlay = { urbanization: ovUrb, social_unrest: ovUnrest, migration: ovMig };
    this.setDemographicState(cities, flows);

    const e = this.engine;
    if (e) {
      if (typeof e.setDemographicOverlayData === "function") {
        try { e.setDemographicOverlayData({ urbanization: ovUrb, social_unrest: ovUnrest, migration: ovMig }); } catch (err) { this._phase12EngineError = String(err && err.message || err); }
      } else if (typeof e.updateFrame === "function" && this.hasPhase12Graphics()) {
        try { e.updateFrame({ urbanization: ovUrb, social_unrest: ovUnrest, net_migration: ovMig }); } catch (err) { this._phase12EngineError = String(err && err.message || err); }
      }
      if (typeof e.setLayerVisibility === "function" && this.hasPhase12Graphics()) {
        try { e.setLayerVisibility("demographics", this._phase12DemographicsVisible !== false); } catch { /* defensiv */ }
      }
    }
    this._phase12SyncCount = (this._phase12SyncCount || 0) + 1;
    return this.getPhase12Stats();
  }

  setDemographicsVisible(visible) {
    this._phase12DemographicsVisible = Boolean(visible);
    if (this.engine && typeof this.engine.setLayerVisibility === "function") {
      try { this.engine.setLayerVisibility("demographics", this._phase12DemographicsVisible); } catch { /* defensiv */ }
    }
    if (!this.engine) { this._dirtyRaster = true; this.render(); }
    return this._phase12DemographicsVisible;
  }

  isDemographicsVisible() {
    if (this.engine && typeof this.engine.getLayerVisibility === "function" && this.hasPhase12Graphics()) {
      try {
        const lv = this.engine.getLayerVisibility();
        if (lv && typeof lv.demographics === "boolean") return lv.demographics;
      } catch { /* defensiv */ }
    }
    return this._phase12DemographicsVisible !== false;
  }

  getPhase12OverlayData() {
    const o = this._phase12Overlay || { urbanization: [], social_unrest: [], migration: [] };
    return {
      urbanization: o.urbanization.slice(),
      social_unrest: o.social_unrest.slice(),
      migration: o.migration.slice(),
    };
  }

  getPhase12Stats() {
    const e = this.engine;
    if (e && typeof e.getPhase12Stats === "function") {
      try { return { ...e.getPhase12Stats(), syncCount: this._phase12SyncCount || 0, engineSupported: true }; } catch { /* fallback */ }
    }
    const cities = this._phase12Cities || [];
    const flows = this._phase12Flows || [];
    return {
      cityCount: cities.length,
      visibleCityCount: cities.filter((c) => (Number(c.city_tier) || 0) >= 1).length,
      tierHistogram: [0, 1, 2, 3, 4].map((t) => cities.filter((c) => Math.round(Number(c.city_tier) || 0) === t).length),
      flowCount: flows.length,
      crossBorderFlowCount: flows.filter((f) => f.cross_border).length,
      demographicsVisible: this._phase12DemographicsVisible !== false,
      syncCount: this._phase12SyncCount || 0,
      engineSupported: this.hasPhase12Graphics(),
    };
  }


  // ================================================================
  // Chunk 119 (Phase 13 — v13.0): Energie, Verbundnetze, Megaprojekte & Overlays 26-28
  // ================================================================

  hasPhase13Graphics() {
    const e = this.engine;
    return Boolean(e && typeof e.setEnergyGridState === "function");
  }

  bindPhase13Sim(sim) {
    this._phase13Sim = sim || null;
    if (sim) this.syncPhase13State(sim);
  }

  setEnergyGridState(plants, gridLines, megaprojects) {
    if (plants && !Array.isArray(plants) && typeof plants === "object") {
      const o = plants;
      gridLines = gridLines ?? o.gridLines ?? o.grid_lines;
      megaprojects = megaprojects ?? o.megaprojects ?? o.mega_projects;
      plants = o.plants ?? o.provinces ?? [];
    }
    if (plants !== undefined && plants !== null) this._phase13Plants = Array.isArray(plants) ? plants.slice() : [];
    if (gridLines !== undefined && gridLines !== null) this._phase13GridLines = Array.isArray(gridLines) ? gridLines.slice() : [];
    if (megaprojects !== undefined && megaprojects !== null) this._phase13Megaprojects = Array.isArray(megaprojects) ? megaprojects.slice() : [];
    const e = this.engine;
    if (e && typeof e.setEnergyGridState === "function") {
      try {
        e.setEnergyGridState(this._phase13Plants || [], this._phase13GridLines || [], this._phase13Megaprojects || []);
      } catch (err) {
        this._phase13EngineError = String(err && err.message || err);
      }
    }
    return this.getEnergyGridState();
  }

  getEnergyGridState() {
    const e = this.engine;
    if (e && typeof e.getEnergyGridState === "function") {
      try { return e.getEnergyGridState(); } catch { /* fallback */ }
    }
    return {
      plants: (this._phase13Plants || []).map((p) => ({ ...p })),
      gridLines: (this._phase13GridLines || []).map((l) => ({ ...l })),
      megaprojects: (this._phase13Megaprojects || []).map((m) => ({ ...m })),
      visible: this._phase13EnergyVisible !== false,
    };
  }

  syncPhase13State(phase13OrSim) {
    let p13 = null;
    if (phase13OrSim && typeof phase13OrSim.getPhase13 === "function") {
      this._phase13Sim = phase13OrSim;
      p13 = phase13OrSim.getPhase13();
    } else if (phase13OrSim && typeof phase13OrSim === "object" && (Array.isArray(phase13OrSim.provinces) || Array.isArray(phase13OrSim.grid_lines))) {
      p13 = phase13OrSim;
    } else if (this._phase13Sim && typeof this._phase13Sim.getPhase13 === "function") {
      p13 = this._phase13Sim.getPhase13();
    }
    if (!p13) return this.getPhase13Stats();
    const snap = this._phase13Sim?.snapshot || this.snapshot;
    const provCount = Math.max(snap?.provinces?.length || 0, p13.provinces?.length || 0);
    const plants = (p13.provinces || []).map((p) => ({
      provId: p.prov_id,
      nationId: p.nation_id,
      dominantPlant: p.dominant_plant || "coal",
      supplyMw: Number(p.energy_supply_mw) || 0,
      demandMw: Number(p.energy_demand_mw) || 0,
      blackoutRisk: clamp(Number(p.blackout_risk) || 0, 0, 1),
      cleanShare: clamp(Number(p.clean_share) || 0, 0, 1),
    }));
    const gridLines = (p13.grid_lines || []).map((gl) => ({
      fromProv: gl.from_prov,
      toProv: gl.to_prov,
      nationId: gl.nation_id,
      flowMw: Number(gl.flow_mw) || 0,
      stress: clamp(Number(gl.stress) || 0, 0, 1),
    }));
    const megaprojects = (p13.megaprojects || []).map((mp) => ({
      id: mp.id,
      provId: mp.prov_id,
      nationId: mp.nation_id,
      kind: mp.kind || "national_grid",
      status: mp.status || "building",
      progress: clamp(Number(mp.progress) || 0, 0, 100),
    }));
    this.setEnergyGridState(plants, gridLines, megaprojects);

    const ovBal = new Array(provCount).fill(0);
    const ovEm = new Array(provCount).fill(0);
    const ovStress = new Array(provCount).fill(0);
    let maxEm = 1e-6;
    for (const p of (p13.provinces || [])) {
      const em = Number(p.emissions_mt) || 0;
      if (em > maxEm) maxEm = em;
    }
    for (const p of (p13.provinces || [])) {
      const pid = Math.trunc(Number(p.prov_id));
      if (pid < 0 || pid >= provCount) continue;
      const dem = Math.max(10, Number(p.energy_demand_mw) || 0);
      const bal = Number(p.grid_balance_mw) || 0;
      ovBal[pid] = clamp(bal / dem, -1, 1);
      ovEm[pid] = clamp((Number(p.emissions_mt) || 0) / maxEm, 0, 1);
      ovStress[pid] = clamp(Number(p.blackout_risk) || 0, 0, 1);
    }
    this._phase13Overlay = { energy_balance: ovBal, emissions: ovEm, grid_stress: ovStress };
    const e = this.engine;
    if (e && typeof e.setEnergyOverlayData === "function") {
      try {
        e.setEnergyOverlayData({ energyBalance: ovBal, emissions: ovEm, gridStress: ovStress, energyBalanceSigned: true });
      } catch (err) {
        this._phase13EngineError = String(err && err.message || err);
      }
    }
    if (e && typeof e.setLayerVisibility === "function" && this.hasPhase13Graphics()) {
      try { e.setLayerVisibility("energy", this._phase13EnergyVisible !== false); } catch { /* defensiv */ }
    }
    this._phase13SyncCount = (this._phase13SyncCount || 0) + 1;
    return this.getPhase13Stats();
  }

  setEnergyVisible(visible) {
    this._phase13EnergyVisible = Boolean(visible);
    if (this.engine && typeof this.engine.setLayerVisibility === "function") {
      try { this.engine.setLayerVisibility("energy", this._phase13EnergyVisible); } catch { /* defensiv */ }
    }
    if (!this.engine) { this._dirtyRaster = true; this.render(); }
    return this._phase13EnergyVisible;
  }

  isEnergyVisible() {
    if (this.engine && typeof this.engine.getLayerVisibility === "function" && this.hasPhase13Graphics()) {
      try {
        const lv = this.engine.getLayerVisibility();
        if (lv && typeof lv.energy === "boolean") return lv.energy;
      } catch { /* defensiv */ }
    }
    return this._phase13EnergyVisible !== false;
  }

  getPhase13OverlayData() {
    const o = this._phase13Overlay || { energy_balance: [], emissions: [], grid_stress: [] };
    return {
      energy_balance: o.energy_balance.slice(),
      emissions: o.emissions.slice(),
      grid_stress: o.grid_stress.slice(),
    };
  }

  getPhase13Stats() {
    const e = this.engine;
    if (e && typeof e.getPhase13Stats === "function") {
      try { return { ...e.getPhase13Stats(), syncCount: this._phase13SyncCount || 0, engineSupported: true }; } catch { /* fallback */ }
    }
    const plants = this._phase13Plants || [];
    const lines = this._phase13GridLines || [];
    const mps = this._phase13Megaprojects || [];
    return {
      plantCount: plants.length,
      gridLineCount: lines.length,
      megaprojectCount: mps.length,
      energyVisible: this._phase13EnergyVisible !== false,
      syncCount: this._phase13SyncCount || 0,
      engineSupported: this.hasPhase13Graphics(),
    };
  }

  // ================================================================
  // Chunk 122 (Phase 14 — v14.0): Naturkatastrophen, Zivilschutz, Hilfseinsätze & Overlays 29-31
  // ================================================================

  hasPhase14Graphics() {
    const e = this.engine;
    return Boolean(e && typeof e.setCrisisState === "function");
  }

  bindPhase14Sim(sim) {
    this._phase14Sim = sim || null;
    if (sim) this.syncPhase14State(sim);
  }

  /** Phase 14: Krisen-Zustand an die 3D-Engine (Katastrophenherde, Zivilschutz-Standorte, Hilfseinsätze). */
  setCrisisState(hazards, resilienceSites, reliefOps) {
    if (hazards && !Array.isArray(hazards) && typeof hazards === "object") {
      const o = hazards;
      resilienceSites = resilienceSites ?? o.resilienceSites ?? o.resilience_sites ?? o.sites;
      reliefOps = reliefOps ?? o.reliefOps ?? o.relief_ops ?? o.ops;
      hazards = o.hazards ?? o.crisisHazards ?? o.crisis_hazards ?? o.disasters ?? [];
    }
    if (hazards !== undefined && hazards !== null) this._phase14Hazards = Array.isArray(hazards) ? hazards.slice() : [];
    if (resilienceSites !== undefined && resilienceSites !== null) this._phase14Sites = Array.isArray(resilienceSites) ? resilienceSites.slice() : [];
    if (reliefOps !== undefined && reliefOps !== null) this._phase14ReliefOps = Array.isArray(reliefOps) ? reliefOps.slice() : [];
    const e = this.engine;
    if (e && typeof e.setCrisisState === "function") {
      try {
        e.setCrisisState(this._phase14Hazards || [], this._phase14Sites || [], this._phase14ReliefOps || []);
      } catch (err) {
        this._phase14EngineError = String(err && err.message || err);
      }
    }
    return this.getCrisisState();
  }

  getCrisisState() {
    const e = this.engine;
    if (e && typeof e.getCrisisState === "function") {
      try { return e.getCrisisState(); } catch { /* fallback */ }
    }
    return {
      hazards: (this._phase14Hazards || []).map((h) => ({ ...h })),
      resilienceSites: (this._phase14Sites || []).map((s) => ({ ...s })),
      reliefOps: (this._phase14ReliefOps || []).map((o) => ({ ...o })),
      visible: this._phase14CrisisVisible !== false,
    };
  }

  syncPhase14State(phase14OrSim) {
    let p14 = null;
    if (phase14OrSim && typeof phase14OrSim.getPhase14 === "function") {
      this._phase14Sim = phase14OrSim;
      p14 = phase14OrSim.getPhase14();
    } else if (phase14OrSim && typeof phase14OrSim === "object" && (Array.isArray(phase14OrSim.provinces) || Array.isArray(phase14OrSim.hazards))) {
      p14 = phase14OrSim;
    } else if (this._phase14Sim && typeof this._phase14Sim.getPhase14 === "function") {
      p14 = this._phase14Sim.getPhase14();
    }
    if (!p14) return this.getPhase14Stats();
    const snap = this._phase14Sim?.snapshot || this.snapshot;
    const provCount = Math.max(snap?.provinces?.length || 0, p14.provinces?.length || 0);
    const hazards = (p14.hazards || []).map((h) => ({
      id: h.id,
      provId: h.prov_id,
      nationId: h.nation_id,
      kind: h.kind || "cyclone",
      severity: clamp(Number(h.severity) || 0, 0, 1),
      ticksLeft: Math.max(0, Number(h.ticks_left) || 0),
    }));
    const resilienceSites = (p14.provinces || [])
      .filter((p) => {
        const inf = p.infra || {};
        return (Number(inf.levee) || 0) + (Number(inf.radar) || 0) + (Number(inf.shelter) || 0) + (Number(inf.reservoir) || 0) > 0;
      })
      .map((p) => ({
        provId: p.prov_id,
        nationId: p.nation_id,
        levee: Number(p.infra?.levee) || 0,
        radar: Number(p.infra?.radar) || 0,
        shelter: Number(p.infra?.shelter) || 0,
        reservoir: Number(p.infra?.reservoir) || 0,
        resilienceIndex: clamp(Number(p.resilience_index) || 0, 0, 1),
      }));
    // Hilfseinsaetze: Startpunkt = Hauptstadt/erste Provinz der entsendenden Nation (fuer Konvoi-Boegen), Ziel = Einsatzprovinz.
    const homeOf = new Map();
    for (const p of (p14.provinces || [])) {
      const nid = Number(p.nation_id);
      if (!homeOf.has(nid)) homeOf.set(nid, Number(p.prov_id));
    }
    const reliefOps = (p14.relief_ops || []).map((o) => {
      const to = Number(o.prov_id);
      let from = to;
      if (o.kind === "pact_convoy") {
        const home = homeOf.get(Number(o.nation_id));
        if (Number.isInteger(home) && home >= 0) from = home;
      }
      return {
        id: o.id,
        fromProv: from,
        toProv: to,
        nationId: o.nation_id,
        kind: o.kind || "emergency_rescue",
        progress: clamp(Number(o.progress) || 0, 0, 100),
      };
    });
    this.setCrisisState(hazards, resilienceSites, reliefOps);

    const ovRisk = new Array(provCount).fill(0);
    const ovDmg = new Array(provCount).fill(0);
    const ovRes = new Array(provCount).fill(0);
    for (const p of (p14.provinces || [])) {
      const pid = Math.trunc(Number(p.prov_id));
      if (pid < 0 || pid >= provCount) continue;
      ovRisk[pid] = clamp(Number(p.hazard_risk) || 0, 0, 1);
      ovDmg[pid] = clamp(Number(p.disaster_damage) || 0, 0, 1);
      ovRes[pid] = clamp(Number(p.resilience_index) || 0, 0, 1);
    }
    this._phase14Overlay = { hazard_risk: ovRisk, disaster_damage: ovDmg, resilience_index: ovRes };
    const e = this.engine;
    if (e && typeof e.setCrisisOverlayData === "function") {
      try {
        e.setCrisisOverlayData({ hazardRisk: ovRisk, disasterDamage: ovDmg, resilienceIndex: ovRes });
      } catch (err) {
        this._phase14EngineError = String(err && err.message || err);
      }
    }
    if (e && typeof e.setLayerVisibility === "function" && this.hasPhase14Graphics()) {
      try { e.setLayerVisibility("crisis", this._phase14CrisisVisible !== false); } catch { /* defensiv */ }
    }
    this._phase14SyncCount = (this._phase14SyncCount || 0) + 1;
    return this.getPhase14Stats();
  }

  /** 3D-Layer «crisis» (Katastrophenherde, Zivilschutz, Hilfseinsätze) ein-/ausblenden. */
  setCrisisLayerVisible(visible) {
    this._phase14CrisisVisible = Boolean(visible);
    if (this.engine && typeof this.engine.setLayerVisibility === "function") {
      try { this.engine.setLayerVisibility("crisis", this._phase14CrisisVisible); } catch { /* defensiv */ }
    }
    if (!this.engine) { this._dirtyRaster = true; this.render(); }
    return this._phase14CrisisVisible;
  }

  isCrisisLayerVisible() {
    if (this.engine && typeof this.engine.getLayerVisibility === "function" && this.hasPhase14Graphics()) {
      try {
        const lv = this.engine.getLayerVisibility();
        if (lv && typeof lv.crisis === "boolean") return lv.crisis;
      } catch { /* defensiv */ }
    }
    return this._phase14CrisisVisible !== false;
  }

  /** Brief-kompatibler Alias: setLayerVisible("crisis", ...) bzw. andere Layer-Schluessel. */
  setLayerVisible(key, visible) {
    const k = String(key || "").toLowerCase();
    if (k === "crisis" || k === "crises" || k === "disaster" || k === "disasters") return this.setCrisisLayerVisible(visible);
    if (k === "intel" || k === "intelligence" || k === "info" || k === "media") return this.setIntelLayerVisible(visible);
    if (k === "health" || k === "epidemic" || k === "biotech") return this.setHealthLayerVisible(visible);
    if (k === "energy") return this.setEnergyVisible(visible);
    if (this.engine && typeof this.engine.setLayerVisibility === "function") {
      try { this.engine.setLayerVisibility(key, Boolean(visible)); } catch { /* defensiv */ }
    }
    return Boolean(visible);
  }

  getPhase14OverlayData() {
    const o = this._phase14Overlay || { hazard_risk: [], disaster_damage: [], resilience_index: [] };
    return {
      hazard_risk: o.hazard_risk.slice(),
      disaster_damage: o.disaster_damage.slice(),
      resilience_index: o.resilience_index.slice(),
    };
  }

  getPhase14Stats() {
    const e = this.engine;
    if (e && typeof e.getPhase14Stats === "function") {
      try { return { ...e.getPhase14Stats(), syncCount: this._phase14SyncCount || 0, engineSupported: true }; } catch { /* fallback */ }
    }
    return {
      hazardCount: (this._phase14Hazards || []).length,
      resilienceSiteCount: (this._phase14Sites || []).length,
      reliefOpCount: (this._phase14ReliefOps || []).length,
      crisisVisible: this._phase14CrisisVisible !== false,
      syncCount: this._phase14SyncCount || 0,
      engineSupported: this.hasPhase14Graphics(),
    };
  }

  /** Klangwerk Phase 14: Krisen-Klangschicht (Audio-Instanz wird von main.js/studio_ui gebunden). */
  bindPhase14Audio(audio) {
    this._phase14Audio = audio || null;
  }

  setCrisisMood(mood) {
    const audio = this._phase14Audio || this.audio || null;
    if (audio && typeof audio.setCrisisMood === "function") {
      try { return audio.setCrisisMood(mood || {}); } catch { /* defensiv */ }
    }
    return null;
  }

  playPhase14Sfx(type, intensity) {
    const audio = this._phase14Audio || this.audio || null;
    if (!audio) return false;
    const play = audio.playEventSfx || audio.playEvent || audio.playSfx;
    if (typeof play !== "function") return false;
    try { return play.call(audio, type, intensity); } catch { return false; }
  }

  // ================================================================
  // Chunk 125 (Phase 15 — v15.0): Medien, Cybersicherheit, Aufklärung & Overlays 32-34
  // ================================================================

  hasPhase15Graphics() {
    const e = this.engine;
    return Boolean(e && typeof e.setInfoState === "function");
  }

  bindPhase15Sim(sim) {
    this._phase15Sim = sim || null;
    if (sim) this.syncPhase15State(sim);
  }

  /** Phase 15: Informations-Zustand an die 3D-Engine (Info-Standorte, Aufklärungs-Bögen, Medien-Pulse). */
  setInfoState(infoSites, intelOps, mediaPulses) {
    if (infoSites && !Array.isArray(infoSites) && typeof infoSites === "object") {
      const o = infoSites;
      intelOps = intelOps ?? o.intelOps ?? o.intel_ops ?? o.ops;
      mediaPulses = mediaPulses ?? o.mediaPulses ?? o.media_pulses ?? o.pulses;
      infoSites = o.infoSites ?? o.info_sites ?? o.sites ?? [];
    }
    if (infoSites !== undefined && infoSites !== null) this._phase15Sites = Array.isArray(infoSites) ? infoSites.slice() : [];
    if (intelOps !== undefined && intelOps !== null) this._phase15Ops = Array.isArray(intelOps) ? intelOps.slice() : [];
    if (mediaPulses !== undefined && mediaPulses !== null) this._phase15Pulses = Array.isArray(mediaPulses) ? mediaPulses.slice() : [];
    const e = this.engine;
    if (e && typeof e.setInfoState === "function") {
      try {
        e.setInfoState(this._phase15Sites || [], this._phase15Ops || [], this._phase15Pulses || []);
      } catch (err) {
        this._phase15EngineError = String(err && err.message || err);
      }
    }
    return this.getInfoState();
  }

  getInfoState() {
    const e = this.engine;
    if (e && typeof e.getInfoState === "function") {
      try { return e.getInfoState(); } catch { /* fallback */ }
    }
    return {
      infoSites: (this._phase15Sites || []).map((s) => ({ ...s })),
      intelOps: (this._phase15Ops || []).map((o) => ({ ...o })),
      mediaPulses: (this._phase15Pulses || []).map((p) => ({ ...p })),
      visible: this._phase15IntelVisible !== false,
    };
  }

  /** Hauptstadt (falls im Snapshot markiert) oder erste Provinz einer Nation. */
  _phase15HomeProv(nationId, provinces) {
    const nid = Number(nationId);
    const snapProvs = (this._phase15Sim?.snapshot || this.snapshot)?.provinces || [];
    const own = (provinces || []).filter((p) => Number(p.nation_id) === nid);
    const cap = own.find((p) => {
      const sp = snapProvs[Number(p.prov_id)];
      return sp && (sp.isCapital || sp.capital || sp.is_capital);
    });
    if (cap) return Number(cap.prov_id);
    return own.length ? Number(own[0].prov_id) : -1;
  }

  syncPhase15State(phase15OrSim) {
    let p15 = null;
    if (phase15OrSim && typeof phase15OrSim.getPhase15 === "function") {
      this._phase15Sim = phase15OrSim;
      p15 = phase15OrSim.getPhase15();
    } else if (phase15OrSim && typeof phase15OrSim === "object" && (Array.isArray(phase15OrSim.provinces) || Array.isArray(phase15OrSim.active_ops))) {
      p15 = phase15OrSim;
    } else if (this._phase15Sim && typeof this._phase15Sim.getPhase15 === "function") {
      p15 = this._phase15Sim.getPhase15();
    }
    if (!p15) return this.getPhase15Stats();
    const snap = this._phase15Sim?.snapshot || this.snapshot;
    const provCount = Math.max(snap?.provinces?.length || 0, p15.provinces?.length || 0);
    const KINDS = ["broadcast_tower", "fact_center", "cyber_shield", "intel_station"];
    const infoSites = [];
    for (const p of (p15.provinces || [])) {
      const inf = Array.isArray(p.infra) ? p.infra : [];
      for (let k = 0; k < 4; k++) {
        const lv = Math.round(Number(inf[k]) || 0);
        if (lv > 0) infoSites.push({ provId: Number(p.prov_id), kind: KINDS[k], level: Math.min(3, lv), nationId: Number(p.nation_id) });
      }
    }
    const intelOps = (p15.active_ops || []).map((o) => ({
      id: o.id,
      fromProvId: this._phase15HomeProv(o.nation_id, p15.provinces),
      toProvId: this._phase15HomeProv(o.target_nation_id, p15.provinces),
      kind: o.kind || "counter_intel",
      intensity: clamp(Number(o.intensity) || 0, 0, 1),
      detected: Boolean(o.detected),
      nationId: Number(o.nation_id),
      targetNationId: Number(o.target_nation_id),
    })).filter((o) => o.fromProvId >= 0 && o.toProvId >= 0);
    const mediaPulses = (p15.provinces || []).map((p) => ({
      provId: Number(p.prov_id),
      trust: clamp(Number(p.public_trust) || 0, 0, 1),
      disinfo: clamp(Number(p.disinfo_pressure) || 0, 0, 1),
    }));
    this.setInfoState(infoSites, intelOps, mediaPulses);

    const ovTrust = new Array(provCount).fill(0);
    const ovSec = new Array(provCount).fill(0);
    const ovReach = new Array(provCount).fill(0);
    for (const p of (p15.provinces || [])) {
      const pid = Math.trunc(Number(p.prov_id));
      if (pid < 0 || pid >= provCount) continue;
      ovTrust[pid] = clamp(Number(p.public_trust) || 0, 0, 1);
      ovSec[pid] = clamp(Number(p.info_security) || 0, 0, 1);
      ovReach[pid] = clamp(Number(p.media_reach) || 0, 0, 1);
    }
    this._phase15Overlay = { public_trust: ovTrust, info_security: ovSec, media_reach: ovReach };
    const e = this.engine;
    if (e && typeof e.setInfoOverlayData === "function") {
      try {
        e.setInfoOverlayData({ public_trust: ovTrust, info_security: ovSec, media_reach: ovReach });
      } catch (err) {
        this._phase15EngineError = String(err && err.message || err);
      }
    } else if (e && typeof e.setProvinceOverlayValues === "function") {
      try {
        e.setProvinceOverlayValues("public_trust", ovTrust);
        e.setProvinceOverlayValues("info_security", ovSec);
        e.setProvinceOverlayValues("media_reach", ovReach);
      } catch (err) {
        this._phase15EngineError = String(err && err.message || err);
      }
    }
    if (e && typeof e.setLayerVisibility === "function" && this.hasPhase15Graphics()) {
      try { e.setLayerVisibility("intel", this._phase15IntelVisible !== false); } catch { /* defensiv */ }
    }
    this._phase15SyncCount = (this._phase15SyncCount || 0) + 1;
    return this.getPhase15Stats();
  }

  /** 3D-Layer «intel» (Relais, Cyber-Schilde, Signalbögen) ein-/ausblenden. */
  setIntelLayerVisible(visible) {
    this._phase15IntelVisible = Boolean(visible);
    if (this.engine && typeof this.engine.setLayerVisibility === "function") {
      try { this.engine.setLayerVisibility("intel", this._phase15IntelVisible); } catch { /* defensiv */ }
    }
    if (!this.engine) { this._dirtyRaster = true; this.render(); }
    return this._phase15IntelVisible;
  }

  isIntelLayerVisible() {
    if (this.engine && typeof this.engine.getLayerVisibility === "function" && this.hasPhase15Graphics()) {
      try {
        const lv = this.engine.getLayerVisibility();
        if (lv && typeof lv.intel === "boolean") return lv.intel;
      } catch { /* defensiv */ }
    }
    return this._phase15IntelVisible !== false;
  }

  getPhase15OverlayData() {
    const o = this._phase15Overlay || { public_trust: [], info_security: [], media_reach: [] };
    return {
      public_trust: o.public_trust.slice(),
      info_security: o.info_security.slice(),
      media_reach: o.media_reach.slice(),
    };
  }

  getPhase15Stats() {
    const e = this.engine;
    if (e && typeof e.getPhase15Stats === "function") {
      try { return { ...e.getPhase15Stats(), syncCount: this._phase15SyncCount || 0, engineSupported: true }; } catch { /* fallback */ }
    }
    return {
      infoSiteCount: (this._phase15Sites || []).length,
      intelOpCount: (this._phase15Ops || []).length,
      mediaPulseCount: (this._phase15Pulses || []).length,
      intelVisible: this._phase15IntelVisible !== false,
      syncCount: this._phase15SyncCount || 0,
      engineSupported: this.hasPhase15Graphics(),
    };
  }

  /** Klangwerk Phase 15: Informations-Klangschicht (Audio-Instanz wird von main.js/studio_ui gebunden). */
  bindPhase15Audio(audio) {
    this._phase15Audio = audio || null;
  }

  setInfoMood(mood) {
    const audio = this._phase15Audio || this.audio || null;
    if (audio && typeof audio.setInfoMood === "function") {
      try { return audio.setInfoMood(mood || {}); } catch { /* defensiv */ }
    }
    return null;
  }

  playPhase15Sfx(type, intensity) {
    const audio = this._phase15Audio || this.audio || null;
    if (!audio) return false;
    const play = audio.playEventSfx || audio.playEvent || audio.playSfx;
    if (typeof play !== "function") return false;
    try { return play.call(audio, type, intensity); } catch { return false; }
  }

  // ================================================================
  // Chunk 128 (Phase 16 — v16.0): Gesundheitswesen, Epidemiologie, Biotech & Overlays 35-37
  // ================================================================

  hasPhase16Graphics() {
    const e = this.engine;
    return Boolean(e && typeof e.setHealthState === "function");
  }

  bindPhase16Sim(sim) {
    this._phase16Sim = sim || null;
    if (sim) this.syncPhase16State(sim);
  }

  /** Phase 16: Gesundheitszustand an die 3D-Engine (Standorte, Ausbrüche, Kampagnen). */
  setHealthState(healthSites, outbreaks, campaigns) {
    if (healthSites && !Array.isArray(healthSites) && typeof healthSites === "object") {
      const o = healthSites;
      outbreaks = outbreaks ?? o.outbreaks ?? o.epidemics;
      campaigns = campaigns ?? o.campaigns ?? o.healthCampaigns ?? o.health_campaigns;
      healthSites = o.healthSites ?? o.health_sites ?? o.sites ?? [];
    }
    if (healthSites !== undefined && healthSites !== null) this._phase16Sites = Array.isArray(healthSites) ? healthSites.slice() : [];
    if (outbreaks !== undefined && outbreaks !== null) this._phase16Outbreaks = Array.isArray(outbreaks) ? outbreaks.slice() : [];
    if (campaigns !== undefined && campaigns !== null) this._phase16Campaigns = Array.isArray(campaigns) ? campaigns.slice() : [];
    const e = this.engine;
    if (e && typeof e.setHealthState === "function") {
      try {
        e.setHealthState(this._phase16Sites || [], this._phase16Outbreaks || [], this._phase16Campaigns || []);
      } catch (err) {
        this._phase16EngineError = String(err && err.message || err);
      }
    }
    return this.getHealthState();
  }

  getHealthState() {
    const e = this.engine;
    if (e && typeof e.getHealthState === "function") {
      try { return e.getHealthState(); } catch { /* fallback */ }
    }
    return {
      healthSites: (this._phase16Sites || []).map((s) => ({ ...s })),
      outbreaks: (this._phase16Outbreaks || []).map((o) => ({ ...o })),
      campaigns: (this._phase16Campaigns || []).map((c) => ({ ...c })),
      visible: this._phase16HealthVisible !== false,
    };
  }

  setHealthOverlayData(data) {
    if (!data || typeof data !== "object") return this.getPhase16OverlayData();
    const cur = this._phase16Overlay || { health_index: [], epidemic_risk: [], care_capacity: [] };
    const hi = data.health_index ?? data.healthIndex;
    const er = data.epidemic_risk ?? data.epidemicRisk;
    const cc = data.care_capacity ?? data.careCapacity;
    if (Array.isArray(hi)) cur.health_index = hi.slice();
    if (Array.isArray(er)) cur.epidemic_risk = er.slice();
    if (Array.isArray(cc)) cur.care_capacity = cc.slice();
    this._phase16Overlay = cur;
    const e = this.engine;
    if (e && typeof e.setHealthOverlayData === "function") {
      try {
        e.setHealthOverlayData({ health_index: cur.health_index, epidemic_risk: cur.epidemic_risk, care_capacity: cur.care_capacity });
      } catch (err) {
        this._phase16EngineError = String(err && err.message || err);
      }
    } else if (e && typeof e.setProvinceOverlayValues === "function") {
      try {
        e.setProvinceOverlayValues("health_index", cur.health_index);
        e.setProvinceOverlayValues("epidemic_risk", cur.epidemic_risk);
        e.setProvinceOverlayValues("care_capacity", cur.care_capacity);
      } catch (err) {
        this._phase16EngineError = String(err && err.message || err);
      }
    }
    return this.getPhase16OverlayData();
  }

  syncPhase16State(phase16OrSim) {
    let p16 = null;
    if (phase16OrSim && typeof phase16OrSim.getPhase16 === "function") {
      this._phase16Sim = phase16OrSim;
      p16 = phase16OrSim.getPhase16();
    } else if (phase16OrSim && typeof phase16OrSim === "object" && (Array.isArray(phase16OrSim.provinces) || Array.isArray(phase16OrSim.active_outbreaks))) {
      p16 = phase16OrSim;
    } else if (this._phase16Sim && typeof this._phase16Sim.getPhase16 === "function") {
      p16 = this._phase16Sim.getPhase16();
    }
    if (!p16) return this.getPhase16Stats();
    const snap = this._phase16Sim?.snapshot || this.snapshot;
    const provCount = Math.max(snap?.provinces?.length || 0, p16.provinces?.length || 0);
    const INFRA_KINDS = ["clinic", "research_hospital", "water_sanitation", "biotech_lab"];
    const healthSites = [];
    for (const p of (p16.provinces || [])) {
      const pid = Number(p.prov_id ?? p.id);
      const mask = Math.round(Number(p.infra_mask) || 0);
      for (let k = 0; k < 4; k++) {
        if ((mask & (1 << k)) !== 0) {
          healthSites.push({ provId: pid, kind: INFRA_KINDS[k], level: 1, nationId: Number(p.nation_id) });
        }
      }
    }
    const outbreaks = (p16.active_outbreaks || []).map((o) => ({
      provId: Number(o.prov_id),
      severity: clamp(Number(o.severity) || 0, 0, 1),
      kind: o.kind || "respiratory",
    })).filter((o) => o.provId >= 0);
    const campaigns = (p16.active_campaigns || []).map((c) => {
      const tpid = Number(c.target_prov_id);
      const resolvedTarget = tpid >= 0 ? tpid : this._phase15HomeProv(c.nation_id, p16.provinces);
      return {
        nationId: Number(c.nation_id),
        targetProvId: resolvedTarget,
        kind: c.kind || "vaccination_drive",
        progress: clamp(Number(c.progress) || 0, 0, 1),
      };
    }).filter((c) => c.targetProvId >= 0);
    this.setHealthState(healthSites, outbreaks, campaigns);

    const ovHealth = new Array(provCount).fill(0);
    const ovRisk = new Array(provCount).fill(0);
    const ovCare = new Array(provCount).fill(0);
    for (const p of (p16.provinces || [])) {
      const pid = Math.trunc(Number(p.prov_id ?? p.id));
      if (pid < 0 || pid >= provCount) continue;
      ovHealth[pid] = clamp(Number(p.health_index) || 0, 0, 1);
      ovRisk[pid] = clamp(Number(p.epidemic_risk) || 0, 0, 1);
      ovCare[pid] = clamp(Number(p.care_capacity) || 0, 0, 1);
    }
    this.setHealthOverlayData({ health_index: ovHealth, epidemic_risk: ovRisk, care_capacity: ovCare });
    const e = this.engine;
    if (e && typeof e.setLayerVisibility === "function") {
      try { e.setLayerVisibility("health", this._phase16HealthVisible !== false); } catch { /* defensiv */ }
    }
    this._phase16SyncCount = (this._phase16SyncCount || 0) + 1;
    return this.getPhase16Stats();
  }

  setHealthLayerVisible(visible) {
    this._phase16HealthVisible = Boolean(visible);
    if (this.engine && typeof this.engine.setLayerVisibility === "function") {
      try { this.engine.setLayerVisibility("health", this._phase16HealthVisible); } catch { /* defensiv */ }
    }
    return this._phase16HealthVisible;
  }

  isHealthLayerVisible() {
    if (this.engine && typeof this.engine.getLayerVisibility === "function" && this.hasPhase16Graphics()) {
      try {
        const lv = this.engine.getLayerVisibility();
        if (lv && typeof lv.health === "boolean") return lv.health;
      } catch { /* defensiv */ }
    }
    return this._phase16HealthVisible !== false;
  }

  getPhase16OverlayData() {
    const o = this._phase16Overlay || { health_index: [], epidemic_risk: [], care_capacity: [] };
    return {
      health_index: o.health_index.slice(),
      epidemic_risk: o.epidemic_risk.slice(),
      care_capacity: o.care_capacity.slice(),
    };
  }

  getPhase16Stats() {
    const e = this.engine;
    if (e && typeof e.getPhase16Stats === "function") {
      try { return { ...e.getPhase16Stats(), syncCount: this._phase16SyncCount || 0, engineSupported: true }; } catch { /* fallback */ }
    }
    return {
      healthSiteCount: (this._phase16Sites || []).length,
      outbreakCount: (this._phase16Outbreaks || []).length,
      campaignCount: (this._phase16Campaigns || []).length,
      healthVisible: this._phase16HealthVisible !== false,
      syncCount: this._phase16SyncCount || 0,
      engineSupported: this.hasPhase16Graphics(),
    };
  }

  /** Klangwerk Phase 16: Gesundheits-Klangschicht (Audio-Instanz wird von main.js/studio_ui gebunden). */
  bindPhase16Audio(audio) {
    this._phase16Audio = audio || null;
  }

  setHealthMood(mood) {
    const audio = this._phase16Audio || this.audio || null;
    if (audio && typeof audio.setHealthMood === "function") {
      try { return audio.setHealthMood(mood || {}); } catch { /* defensiv */ }
    }
    return null;
  }

  playPhase16Sfx(type, intensity) {
    const audio = this._phase16Audio || this.audio || null;
    if (!audio) return false;
    const play = audio.playEventSfx || audio.playEvent || audio.playSfx;
    if (typeof play !== "function") return false;
    try { return play.call(audio, type, intensity); } catch { return false; }
  }

  // ================================================================
  // Phase 17 (v17.0): Rechtsstaat, Justiz, Kriminalität & Overlays 38-40
  // ================================================================

  hasPhase17Graphics() {
    const e = this.engine;
    return Boolean(e && typeof e.setJusticeState === "function");
  }

  bindPhase17Sim(sim) {
    this._phase17Sim = sim || null;
    if (sim) this.syncPhase17State(sim);
  }

  setJusticeState(justiceSites, scandals, operations) {
    if (justiceSites && !Array.isArray(justiceSites) && typeof justiceSites === "object") {
      const o = justiceSites;
      scandals = scandals ?? o.scandals ?? o.active_scandals;
      operations = operations ?? o.operations ?? o.active_ops;
      justiceSites = o.justiceSites ?? o.justice_sites ?? o.sites ?? [];
    }
    if (justiceSites !== undefined && justiceSites !== null) this._phase17Sites = Array.isArray(justiceSites) ? justiceSites.slice() : [];
    if (scandals !== undefined && scandals !== null) this._phase17Scandals = Array.isArray(scandals) ? scandals.slice() : [];
    if (operations !== undefined && operations !== null) this._phase17Ops = Array.isArray(operations) ? operations.slice() : [];
    const e = this.engine;
    if (e && typeof e.setJusticeState === "function") {
      try { e.setJusticeState(this._phase17Sites || [], this._phase17Scandals || [], this._phase17Ops || []); } catch { /* defensiv */ }
    }
    return this.getJusticeState();
  }

  getJusticeState() {
    return {
      justiceSites: (this._phase17Sites || []).slice(),
      scandals: (this._phase17Scandals || []).slice(),
      operations: (this._phase17Ops || []).slice(),
    };
  }

  setJusticeLayerVisible(visible) {
    return this.setLayerVisible("justice", Boolean(visible));
  }

  isJusticeLayerVisible() {
    if (this.engine && typeof this.engine.getLayerVisibility === "function" && this.hasPhase17Graphics()) {
      const vis = this.engine.getLayerVisibility();
      if (vis && typeof vis.justice === "boolean") return vis.justice;
    }
    return this.layers?.justice !== false;
  }

  setJusticeOverlayData(data) {
    if (!data || typeof data !== "object") return this.getPhase17OverlayData();
    const cur = this._phase17Overlay || { rule_of_law: [], crime_rate: [], corruption_index: [] };
    if (Array.isArray(data.rule_of_law)) cur.rule_of_law = data.rule_of_law.slice();
    if (Array.isArray(data.crime_rate)) cur.crime_rate = data.crime_rate.slice();
    if (Array.isArray(data.corruption_index)) cur.corruption_index = data.corruption_index.slice();
    this._phase17Overlay = cur;
    const e = this.engine;
    if (e && typeof e.setJusticeOverlayData === "function") {
      try { e.setJusticeOverlayData(cur); } catch { /* defensiv */ }
    } else if (e && typeof e.setProvinceOverlayValues === "function") {
      try {
        e.setProvinceOverlayValues("rule_of_law", cur.rule_of_law);
        e.setProvinceOverlayValues("crime_rate", cur.crime_rate);
        e.setProvinceOverlayValues("corruption_index", cur.corruption_index);
      } catch { /* defensiv */ }
    }
    return this.getPhase17OverlayData();
  }

  syncPhase17State(simOrData) {
    const p17 = simOrData && typeof simOrData.getPhase17 === "function" ? simOrData.getPhase17() : simOrData;
    if (!p17 || !p17.has_phase17) return null;
    const sites = [];
    const ovRol = [];
    const ovCrime = [];
    const ovCorr = [];
    for (const p of p17.provinces || []) {
      const pid = p.prov_id | 0;
      ovRol[pid] = Math.max(0, Math.min(1, Number(p.rule_of_law) || 0));
      ovCrime[pid] = Math.max(0, Math.min(1, Number(p.crime_rate) || 0));
      ovCorr[pid] = Math.max(0, Math.min(1, Number(p.corruption_index) || 0));
      if ((p.infra_mask | 0) > 0) sites.push({ prov_id: pid, infra_mask: p.infra_mask | 0 });
    }
    this.setJusticeState(sites, p17.scandals || [], p17.active_ops || []);
    this.setJusticeOverlayData({ rule_of_law: ovRol, crime_rate: ovCrime, corruption_index: ovCorr });
    return this.getPhase17Stats();
  }

  getPhase17OverlayData() {
    const o = this._phase17Overlay || { rule_of_law: [], crime_rate: [], corruption_index: [] };
    return { rule_of_law: o.rule_of_law.slice(), crime_rate: o.crime_rate.slice(), corruption_index: o.corruption_index.slice() };
  }

  getPhase17Stats() {
    return {
      engineSupported: this.hasPhase17Graphics(),
      justiceLayerVisible: this.isJusticeLayerVisible(),
      sitesCount: (this._phase17Sites || []).length,
      scandalsCount: (this._phase17Scandals || []).length,
      opsCount: (this._phase17Ops || []).length,
    };
  }

  bindPhase17Audio(audio) {
    this._phase17Audio = audio || null;
  }

  setJusticeMood(mood) {
    const audio = this._phase17Audio || this.audio || null;
    if (audio && typeof audio.setJusticeMood === "function") {
      try { return audio.setJusticeMood(mood || {}); } catch { /* defensiv */ }
    }
    return null;
  }

  playPhase17Sfx(type, intensity) {
    const audio = this._phase17Audio || this.audio || null;
    if (!audio) return false;
    const play = audio.playEventSfx || audio.playEvent || audio.playSfx;
    if (typeof play !== "function") return false;
    try { return play.call(audio, type, intensity); } catch { return false; }
  }

  // ================================================================
  // Phase 18 (v18.0): Bildung, Wissenschaft, Universitäten & Overlays 41-43
  // ================================================================

  hasPhase18Graphics() {
    const e = this.engine;
    return Boolean(e && typeof e.setScienceData === "function");
  }

  bindPhase18Sim(sim) {
    this._phase18Sim = sim || null;
    if (sim) this.syncPhase18State(sim);
  }

  setScienceData(sitesOrPayload, missions, arcs) {
    const e = this.engine;
    if (sitesOrPayload && !Array.isArray(sitesOrPayload) && typeof sitesOrPayload === "object") {
      this._phase18Payload = sitesOrPayload;
      this._phase18Sites = Array.isArray(sitesOrPayload.sites)
        ? sitesOrPayload.sites.slice()
        : (Array.isArray(sitesOrPayload.provinces)
            ? sitesOrPayload.provinces.filter((p) => (Number(p.infra_mask ?? p.science_infra_mask) || 0) > 0)
            : []);
      this._phase18Missions = Array.isArray(sitesOrPayload.missions ?? sitesOrPayload.active_missions)
        ? (sitesOrPayload.missions ?? sitesOrPayload.active_missions).slice()
        : [];
      this._phase18Arcs = Array.isArray(sitesOrPayload.arcs) ? sitesOrPayload.arcs.slice() : [];
      if (e && typeof e.setScienceData === "function") {
        try { e.setScienceData(sitesOrPayload); } catch { /* defensiv */ }
      }
      return this.getScienceData();
    }
    if (sitesOrPayload !== undefined && sitesOrPayload !== null) this._phase18Sites = Array.isArray(sitesOrPayload) ? sitesOrPayload.slice() : [];
    if (missions !== undefined && missions !== null) this._phase18Missions = Array.isArray(missions) ? missions.slice() : [];
    if (arcs !== undefined && arcs !== null) this._phase18Arcs = Array.isArray(arcs) ? arcs.slice() : [];
    if (e && typeof e.setScienceData === "function") {
      try { e.setScienceData(this._phase18Sites || [], this._phase18Missions || [], this._phase18Arcs || []); } catch { /* defensiv */ }
    }
    return this.getScienceData();
  }

  getScienceData() {
    if (this.engine && typeof this.engine.getScienceData === "function") {
      try { return this.engine.getScienceData(); } catch { /* fallback */ }
    }
    return {
      sites: (this._phase18Sites || []).slice(),
      missions: (this._phase18Missions || []).slice(),
      arcs: (this._phase18Arcs || []).slice(),
      visible: this.isScienceLayerVisible(),
    };
  }

  setScienceLayerVisible(visible) {
    const v = Boolean(visible);
    const e = this.engine;
    if (e && typeof e.setScienceVisible === "function") {
      try { e.setScienceVisible(v); } catch { /* defensiv */ }
    }
    return this.setLayerVisible("science", v);
  }

  isScienceLayerVisible() {
    if (this.engine && typeof this.engine.getLayerVisibility === "function" && this.hasPhase18Graphics()) {
      const vis = this.engine.getLayerVisibility();
      if (vis && typeof vis.science === "boolean") return vis.science;
    }
    return this.layers?.science !== false;
  }

  setScienceOverlayData(data) {
    if (!data || typeof data !== "object") return this.getPhase18OverlayData();
    const cur = this._phase18Overlay || { human_capital: [], research_output: [], orbital_coverage: [] };
    if (Array.isArray(data.human_capital)) cur.human_capital = data.human_capital.slice();
    if (Array.isArray(data.research_output)) cur.research_output = data.research_output.slice();
    if (Array.isArray(data.orbital_coverage)) cur.orbital_coverage = data.orbital_coverage.slice();
    this._phase18Overlay = cur;
    const e = this.engine;
    if (e && typeof e.setScienceOverlayData === "function") {
      try { e.setScienceOverlayData(cur); } catch { /* defensiv */ }
    } else if (e && typeof e.setProvinceOverlayValues === "function") {
      try {
        e.setProvinceOverlayValues("human_capital", cur.human_capital);
        e.setProvinceOverlayValues("research_output", cur.research_output);
        e.setProvinceOverlayValues("orbital_coverage", cur.orbital_coverage);
      } catch { /* defensiv */ }
    }
    return this.getPhase18OverlayData();
  }

  syncPhase18State(simOrData) {
    const p18 = simOrData && typeof simOrData.getPhase18 === "function" ? simOrData.getPhase18() : simOrData;
    if (!p18 || !p18.has_phase18) return null;
    const ovHc = [];
    const ovRes = [];
    const ovOrb = [];
    const provs = [];
    for (const p of p18.provinces || []) {
      const pid = p.prov_id | 0;
      const hc = Math.max(0, Math.min(1, Number(p.human_capital) || 0));
      const res = Math.max(0, Math.min(1, Number(p.research_output) || 0));
      const orb = Math.max(0, Math.min(1, Number(p.orbital_coverage) || 0));
      ovHc[pid] = hc;
      ovRes[pid] = res;
      ovOrb[pid] = orb;
      provs.push({
        prov_id: pid,
        nation_id: p.nation_id | 0,
        infra_mask: (p.science_infra_mask ?? p.infra_mask ?? 0) & 0x0f,
        human_capital: hc,
        research_output: res,
        orbital_coverage: orb,
      });
    }
    const overlayData = { human_capital: ovHc, research_output: ovRes, orbital_coverage: ovOrb };
    this.setScienceData({
      provinces: provs,
      active_missions: p18.active_missions || [],
      overlayData,
    });
    this.setScienceOverlayData(overlayData);
    return this.getPhase18Stats();
  }

  getPhase18OverlayData() {
    const o = this._phase18Overlay || { human_capital: [], research_output: [], orbital_coverage: [] };
    return {
      human_capital: o.human_capital.slice(),
      research_output: o.research_output.slice(),
      orbital_coverage: o.orbital_coverage.slice(),
    };
  }

  getPhase18Stats() {
    const eng = this.engine && typeof this.engine.getPhase18Stats === "function" ? this.engine.getPhase18Stats() : null;
    return {
      engineSupported: this.hasPhase18Graphics(),
      scienceLayerVisible: this.isScienceLayerVisible(),
      sitesCount: eng ? (eng.sites ?? (this._phase18Sites || []).length) : (this._phase18Sites || []).length,
      missionsCount: eng ? (eng.missions ?? (this._phase18Missions || []).length) : (this._phase18Missions || []).length,
      arcsCount: eng ? (eng.arcs ?? (this._phase18Arcs || []).length) : (this._phase18Arcs || []).length,
    };
  }

  bindPhase18Audio(audio) {
    this._phase18Audio = audio || null;
  }

  setScienceMood(mood) {
    const audio = this._phase18Audio || this.audio || null;
    if (audio && typeof audio.setScienceMood === "function") {
      try { return audio.setScienceMood(mood || {}); } catch { /* defensiv */ }
    }
    return null;
  }

  playPhase18Sfx(type, intensity) {
    const audio = this._phase18Audio || this.audio || null;
    if (!audio) return false;
    const play = audio.playEventSfx || audio.playEvent || audio.playSfx;
    if (typeof play !== "function") return false;
    try { return play.call(audio, type, intensity); } catch { return false; }
  }

  // ================================================================
  // Phase 19 (v19.0): Liebe zum Detail — 4 Siedlungs-Ausbaustufen & Zoom-LOD
  // ================================================================

  hasPhase19Graphics() {
    const e = this.engine;
    return Boolean(
      e &&
      typeof e.getZoomLodBand === "function" &&
      typeof e.setSettlementLodMode === "function" &&
      typeof e.getSettlementLodMode === "function" &&
      typeof e.getSettlementVisualSummary === "function"
    );
  }

  getZoomLodBand() {
    const e = this.engine;
    if (e && typeof e.getZoomLodBand === "function") {
      try { return e.getZoomLodBand(); } catch { /* fallback */ }
    }
    const dist = 300 / Math.max(0.2, Number(this.cam?.zoom) || 2.35);
    const band = dist >= 135 ? "overview" : dist >= 55 ? "regional" : "closeup";
    const t = clamp((135 - dist) / (135 - 38), 0, 1);
    return { band, dist, detailFactor: t * t * (3 - 2 * t) };
  }

  setSettlementLodMode(mode) {
    if (mode !== "auto" && mode !== "overview" && mode !== "detailed") return this.getSettlementLodMode();
    this._settlementLodMode = mode;
    const e = this.engine;
    if (e && typeof e.setSettlementLodMode === "function") {
      try { e.setSettlementLodMode(mode); } catch { /* defensiv */ }
    }
    this._updateLabels3D();
    this._notifyLodChange();
    return this.getSettlementLodMode();
  }

  getSettlementLodMode() {
    const e = this.engine;
    if (e && typeof e.getSettlementLodMode === "function") {
      try { return e.getSettlementLodMode(); } catch { /* fallback */ }
    }
    return this._settlementLodMode || "auto";
  }

  getSettlementVisualSummary() {
    const e = this.engine;
    if (e && typeof e.getSettlementVisualSummary === "function") {
      try { return e.getSettlementVisualSummary(); } catch { /* fallback */ }
    }
    const lod = this.getZoomLodBand();
    const byTier = [0, 0, 0, 0];
    if (this.world?.cities) {
      for (const c of this.world.cities) byTier[this._fallbackSettlementTier(c)]++;
    }
    return {
      mode: this.getSettlementLodMode(),
      lodBand: lod.band,
      detailFactor: lod.detailFactor,
      total: byTier.reduce((a, b) => a + b, 0),
      byTier,
      activeInstances: 0,
      culledDetailInstances: 0,
    };
  }

  getVisiblePlaceLabels() {
    return (this._visiblePlaceLabels || []).map((x) => ({ ...x, rect: { ...x.rect } }));
  }

  getSettlementInfoForProvince(provId) {
    const pid = Number(provId);
    const prov = this.snapshot?.provinces?.[pid] || null;
    const city = this.world?.cities?.find((c) => Number(c.province) === pid) || null;
    const tierMap = this._resolveSettlementTierMap();
    const resolved = tierMap.get(pid);
    const hasSettlement = Boolean(city || resolved || prov?.hasCity);
    if (!hasSettlement) return null;
    const pop = Number(city?.population ?? prov?.pop) || 0;
    const capital = Boolean(city?.capital);
    const tier = resolved ? resolved.tier : this._fallbackSettlementTier({ population: pop, capital });
    const epochIdx = this._manualEpoch ? this.getEpochIndex() : (resolved ? resolved.epoch : this.getEpochIndex());
    const isMaxTier = tier >= 3;
    const prevThreshold = SETTLEMENT_TIER_THRESHOLDS[tier] ?? 0;
    const nextThreshold = isMaxTier ? SETTLEMENT_TIER_THRESHOLDS[3] : SETTLEMENT_TIER_THRESHOLDS[tier + 1];
    const rawProg = pop >= prevThreshold
      ? (pop - prevThreshold) / Math.max(1, nextThreshold - prevThreshold)
      : (pop / Math.max(1, nextThreshold));
    const progress = isMaxTier ? 1 : clamp(rawProg, 0.02, 0.99);
    const worldProv = this.world?.provinces?.[pid] || null;
    return {
      hasSettlement: true,
      provId: pid,
      name: city?.name || worldProv?.name || cityName(pid, false),
      tier,
      tierSymbol: SETTLEMENT_TIER_SYMBOLS[tier] || "○",
      epochIdx,
      pop,
      capital,
      nextTier: isMaxTier ? null : tier + 1,
      prevThreshold,
      nextThreshold,
      progress,
      isMaxTier,
    };
  }

  onLodChange(fn) {
    if (typeof fn !== "function") return () => {};
    this._lodListeners.add(fn);
    return () => this._lodListeners.delete(fn);
  }

  _checkLodBandChanged() {
    const lod = this.getZoomLodBand();
    const mode = this.getSettlementLodMode();
    if (lod.band !== this._lastLodBand || mode !== this._lastLodMode) {
      this._lastLodBand = lod.band;
      this._lastLodMode = mode;
      this._notifyLodChange();
    }
  }

  _notifyLodChange() {
    if (!this._lodListeners || this._lodListeners.size === 0) return;
    const lod = this.getZoomLodBand();
    const summary = this.getSettlementVisualSummary();
    for (const fn of this._lodListeners) {
      try { fn(lod, summary); } catch { /* defensiv */ }
    }
  }

  // ================================================================
  // Phase 20 (v20.0 / UI-v16): Atlas-Presets & kontextabhaengige Kartenebenen
  // ================================================================

  _p20Apply() {
    const v = normalizeLayerVisibility(createLayerVisibilityState("atlas"), this._p20Visibility || {});
    this._p20Visibility = v;
    if (this.engine && typeof this.engine.setMapLayerVisibility === "function") {
      this.engine.setMapLayerVisibility({ ...v });
    }
    if (this.engine && this.labelsRoot) this._updateLabels3D();
    return { ...v };
  }

  setMapLayerVisibility(partial = {}) {
    this._p20Visibility = normalizeLayerVisibility(this.getMapLayerVisibility(), partial || {});
    return this._p20Apply();
  }

  getMapLayerVisibility() {
    const base = this._p20Visibility || createLayerVisibilityState("atlas");
    const e = this.engine;
    if (e && typeof e.getMapLayerVisibility === "function") {
      return normalizeLayerVisibility(base, e.getMapLayerVisibility() || {});
    }
    return { ...base };
  }

  applyMapVisualPreset(presetName) {
    if (presetName !== "atlas" && presetName !== "detailed") return this.getMapLayerVisibility();
    this._p20Visibility = { ...MAP_VISUAL_PRESETS[presetName] };
    if (this.engine && typeof this.engine.applyMapVisualPreset === "function") {
      this.engine.applyMapVisualPreset(presetName);
    }
    return this._p20Apply();
  }

  getMapVisualPreset() {
    const e = this.engine;
    if (e && typeof e.getMapVisualPreset === "function") return e.getMapVisualPreset();
    return detectPresetName(this.getMapLayerVisibility());
  }

  getPhase20Stats() {
    const e = this.engine;
    if (e && typeof e.getPhase20Stats === "function") {
      const stats = e.getPhase20Stats();
      // Studio liefert barsDrawn als Anzahl gezeichneter Balken; die Engine meldet einen Boolean.
      return {
        ...stats,
        visibility: this.getMapLayerVisibility(),
        barsDrawn: Number.isFinite(stats.barInstances) ? stats.barInstances : Number(stats.barsDrawn || 0),
      };
    }
    const visibility = this.getMapLayerVisibility();
    return {
      preset: detectPresetName(visibility),
      visibility,
      activeOverlay: this.overlay,
      visibleThematicLayers: resolveVisibleThematicPhases(visibility, this.overlay).map((p) => "phase" + p),
      settlementInstances: 0,
      armyBannerInstances: 0,
      thematicPropInstances: 0,
      totalNonSettlementInstances: 0,
      bannerScale: 0,
      barInstances: 0,
      barsDrawn: 0,
      dist: null,
      lodBand: this.getZoomLodBand().band,
      fallback: true,
    };
  }

  getPhase19Stats() {
    const e = this.engine;
    if (e && typeof e.getPhase19Stats === "function") return e.getPhase19Stats();
    return { phase: 19, ...this.getSettlementVisualSummary(), lod: this.getZoomLodBand() };
  }
}
