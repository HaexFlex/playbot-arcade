// Inselkronik — Custom Island Sculptor Engine (v1.2, Phase 7a)
// Pure JS, zero external deps. Produces the exact island object contract expected by
// frozen sim/insel_core.mjs and web/map_renderer.js without modifying any frozen file.

import { createRng } from "./prng.mjs";
import { NUM_PROVINCES, RASTER_SIZE } from "./island_gen.mjs";

export const GRID_SIZE = 16;
export const GRID_CELLS = GRID_SIZE * GRID_SIZE; // 256
export const CUSTOM_PRESETS = ["archipelago", "fortress_mountain", "fertile_crescent", "twin_straits"];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

// Bilinear sample on a GRID_SIZE x GRID_SIZE grid with normalized coords x, y in [-1, 1]
function sampleGrid(grid, x, y) {
  const gx = clamp(((x + 1) * 0.5) * (GRID_SIZE - 1), 0, GRID_SIZE - 1);
  const gy = clamp(((y + 1) * 0.5) * (GRID_SIZE - 1), 0, GRID_SIZE - 1);
  const ix = Math.min(GRID_SIZE - 2, Math.floor(gx));
  const iy = Math.min(GRID_SIZE - 2, Math.floor(gy));
  const fx = smoothstep(gx - ix);
  const fy = smoothstep(gy - iy);
  const i00 = iy * GRID_SIZE + ix;
  const v00 = grid[i00];
  const v10 = grid[i00 + 1];
  const v01 = grid[i00 + GRID_SIZE];
  const v11 = grid[i00 + GRID_SIZE + 1];
  const top = v00 + (v10 - v00) * fx;
  const bot = v01 + (v11 - v01) * fx;
  return top + (bot - top) * fy;
}

export function createCustomSpec(preset = "archipelago") {
  const elev = new Float32Array(GRID_CELLS); // [-0.6, 1.0], > 0 is land
  const fert = new Float32Array(GRID_CELLS); // [0.05, 1.0]
  const ore = new Float32Array(GRID_CELLS);  // [0.05, 1.0]
  let capitals = [
    [0.45, 0.45],
    [-0.45, 0.45],
    [-0.45, -0.45],
    [0.45, -0.45],
  ];

  for (let gy = 0; gy < GRID_SIZE; gy++) {
    const y = -1 + (gy / (GRID_SIZE - 1)) * 2;
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const x = -1 + (gx / (GRID_SIZE - 1)) * 2;
      const idx = gy * GRID_SIZE + gx;
      const r = Math.hypot(x, y);
      let e = -0.3;
      let f = 0.55;
      let o = 0.35;

      if (preset === "archipelago") {
        // 5 distinct islands (center + 4 outer) separated by channels
        const hubs = [
          [0.0, 0.0, 0.34, 0.55],
          [0.54, 0.48, 0.36, 0.48],
          [-0.54, 0.48, 0.36, 0.48],
          [-0.54, -0.48, 0.36, 0.48],
          [0.54, -0.48, 0.36, 0.48],
        ];
        let best = -0.45;
        for (const [hx, hy, rad, h] of hubs) {
          const d = Math.hypot(x - hx, y - hy);
          const v = h * (1 - d / rad);
          if (v > best) best = v;
        }
        e = best;
        f = clamp(0.75 - 0.35 * Math.max(0, e) + 0.12 * Math.sin(x * 3.1), 0.15, 0.95);
        o = clamp(0.22 + 0.65 * Math.exp(-(r * r) / 0.14), 0.10, 0.95);
        capitals = [[0.54, 0.48], [-0.54, 0.48], [-0.54, -0.48], [0.54, -0.48]];
      } else if (preset === "fortress_mountain") {
        // High alpine ring with 4 fertile valleys and a central caldera pass
        const base = 0.86 - r;
        const ring = 0.38 * Math.exp(-((r - 0.38) * (r - 0.38)) / 0.018);
        const passes = 0.14 * Math.cos(4 * Math.atan2(y, x));
        e = base + ring - Math.max(0, passes) * 0.6;
        f = clamp(0.82 - 0.62 * clamp(e, 0, 1), 0.12, 0.95);
        o = clamp(0.18 + 0.78 * clamp(e, 0, 1), 0.10, 0.98);
        capitals = [[0.58, 0.0], [0.0, 0.58], [-0.58, 0.0], [0.0, -0.58]];
      } else if (preset === "fertile_crescent") {
        // Lush southern crescent + ore-rich northern highlands
        const outer = 0.86 - r;
        const northBay = 0.38 * Math.exp(-((x) * (x) / 0.09 + (y + 0.55) * (y + 0.55) / 0.08));
        e = outer - northBay + (y > 0 ? 0.10 : 0.18 * Math.exp(-((y + 0.15) ** 2) / 0.08));
        f = clamp(0.30 + 0.55 * clamp((y + 0.8) / 1.6, 0, 1), 0.12, 0.96);
        o = clamp(0.20 + 0.72 * clamp((-y + 0.7) / 1.5, 0, 1), 0.10, 0.96);
        capitals = [[0.48, 0.42], [-0.48, 0.42], [-0.52, -0.25], [0.52, -0.25]];
      } else {
        // twin_straits: two continents divided by a narrow central sea channel with one bridge
        const left = 0.56 - Math.hypot((x + 0.46) * 0.95, y * 0.78);
        const right = 0.56 - Math.hypot((x - 0.46) * 0.95, y * 0.78);
        const straitBridge = 0.24 * Math.exp(-(x * x) / 0.025 - (y * y) / 0.015);
        e = Math.max(left, right) + straitBridge;
        f = clamp(0.68 - 0.38 * Math.max(0, e) + 0.14 * (x < 0 ? 1 : -0.4), 0.15, 0.95);
        o = clamp(0.28 + 0.55 * Math.max(0, e) + 0.16 * (x > 0 ? 1 : -0.3), 0.10, 0.95);
        capitals = [[0.46, 0.38], [-0.46, 0.38], [-0.46, -0.38], [0.46, -0.38]];
      }

      elev[idx] = clamp(e, -0.6, 1.0);
      fert[idx] = clamp(f, 0.05, 1.0);
      ore[idx] = clamp(o, 0.05, 1.0);
    }
  }

  return {
    preset: CUSTOM_PRESETS.includes(preset) ? preset : "custom",
    gridSize: GRID_SIZE,
    elev,
    fert,
    ore,
    capitals: capitals.map(([cx, cy]) => [clamp(cx, -0.88, 0.88), clamp(cy, -0.88, 0.88)]),
  };
}

export function cloneCustomSpec(spec) {
  return {
    preset: spec.preset || "custom",
    gridSize: GRID_SIZE,
    elev: new Float32Array(spec.elev),
    fert: new Float32Array(spec.fert),
    ore: new Float32Array(spec.ore),
    capitals: spec.capitals.map(([cx, cy]) => [cx, cy]),
  };
}

/**
 * Pure brush stroke on a custom island spec.
 * tool: "raise" | "lower" | "fertile" | "ore" | "capital"
 */
export function applyBrush(spec, stroke) {
  const { x, y, radius = 0.28, tool = "raise", strength = 0.28, capitalSlot = 0 } = stroke;
  const cx = clamp(x, -0.95, 0.95);
  const cy = clamp(y, -0.95, 0.95);

  if (tool === "capital") {
    const slot = clamp(capitalSlot | 0, 0, 3);
    spec.capitals[slot] = [clamp(cx, -0.88, 0.88), clamp(cy, -0.88, 0.88)];
    // Ensure a small patch of land under the placed capital
    for (let gy = 0; gy < GRID_SIZE; gy++) {
      const py = -1 + (gy / (GRID_SIZE - 1)) * 2;
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        const px = -1 + (gx / (GRID_SIZE - 1)) * 2;
        const d = Math.hypot(px - cx, py - cy);
        if (d < 0.20) {
          const idx = gy * GRID_SIZE + gx;
          if (spec.elev[idx] < 0.15) spec.elev[idx] = 0.15 + 0.15 * (1 - d / 0.20);
        }
      }
    }
    return spec;
  }

  const r = clamp(radius, 0.08, 0.8);
  const str = clamp(strength, 0.02, 0.8);

  for (let gy = 0; gy < GRID_SIZE; gy++) {
    const py = -1 + (gy / (GRID_SIZE - 1)) * 2;
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const px = -1 + (gx / (GRID_SIZE - 1)) * 2;
      const d = Math.hypot(px - cx, py - cy);
      if (d >= r) continue;
      const falloff = smoothstep(1 - d / r);
      const idx = gy * GRID_SIZE + gx;
      if (tool === "raise") {
        spec.elev[idx] = clamp(spec.elev[idx] + str * falloff, -0.6, 1.0);
      } else if (tool === "lower") {
        spec.elev[idx] = clamp(spec.elev[idx] - str * falloff, -0.6, 1.0);
      } else if (tool === "fertile") {
        spec.fert[idx] = clamp(spec.fert[idx] + str * falloff, 0.05, 1.0);
        spec.ore[idx] = clamp(spec.ore[idx] - str * 0.35 * falloff, 0.05, 1.0);
      } else if (tool === "ore") {
        spec.ore[idx] = clamp(spec.ore[idx] + str * falloff, 0.05, 1.0);
        spec.fert[idx] = clamp(spec.fert[idx] - str * 0.35 * falloff, 0.05, 1.0);
      }
    }
  }
  spec.preset = "custom";
  return spec;
}

function buildAdjacencyFromRaster(ownerRaster, nProv) {
  const sets = Array.from({ length: nProv }, () => new Set());
  const coastCount = new Int32Array(nProv);
  const pixelCount = new Int32Array(nProv);

  for (let py = 0; py < RASTER_SIZE; py++) {
    const row = py * RASTER_SIZE;
    for (let px = 0; px < RASTER_SIZE; px++) {
      const p = ownerRaster[row + px];
      if (p < 0) continue;
      pixelCount[p]++;
      if (px + 1 < RASTER_SIZE) {
        const q = ownerRaster[row + px + 1];
        if (q < 0) coastCount[p]++;
        else if (q !== p) { sets[p].add(q); sets[q].add(p); }
      } else {
        coastCount[p]++;
      }
      if (px === 0 || ownerRaster[row + px - 1] < 0) coastCount[p]++;
      if (py + 1 < RASTER_SIZE) {
        const q = ownerRaster[row + RASTER_SIZE + px];
        if (q < 0) coastCount[p]++;
        else if (q !== p) { sets[p].add(q); sets[q].add(p); }
      } else {
        coastCount[p]++;
      }
      if (py === 0 || ownerRaster[row - RASTER_SIZE + px] < 0) coastCount[p]++;
    }
  }

  // BFS connected components
  const compId = new Int32Array(nProv).fill(-1);
  const components = [];
  const queue = new Int32Array(nProv);
  for (let i = 0; i < nProv; i++) {
    if (compId[i] >= 0) continue;
    const cid = components.length;
    const members = [];
    let head = 0, tail = 0;
    queue[tail++] = i;
    compId[i] = cid;
    while (head < tail) {
      const u = queue[head++];
      members.push(u);
      for (const v of sets[u]) {
        if (compId[v] < 0) {
          compId[v] = cid;
          queue[tail++] = v;
        }
      }
    }
    components.push(members);
  }

  return { sets, coastCount, pixelCount, components };
}

/**
 * Build a 240-province island object from a custom spec, 100% compatible with
 * frozen sim/insel_core.mjs and web/map_renderer.js.
 */
export function buildCustomIsland(spec, seed = 2026) {
  spec = quantizeCustomSpec(spec);
  const rng = createRng((seed >>> 0) ^ 0x6c8e9cf5);

  // Upsample elevGrid -> 128x128 elevRaster
  const elevRaster = new Float32Array(RASTER_SIZE * RASTER_SIZE);
  let landPixels = 0;
  for (let py = 0; py < RASTER_SIZE; py++) {
    const y = -1 + ((py + 0.5) * 2) / RASTER_SIZE;
    const row = py * RASTER_SIZE;
    for (let px = 0; px < RASTER_SIZE; px++) {
      const x = -1 + ((px + 0.5) * 2) / RASTER_SIZE;
      // Gently taper edges so islands stay inside the frame
      const edge = Math.max(Math.abs(x), Math.abs(y));
      const taper = edge > 0.88 ? (edge - 0.88) * 3.5 : 0;
      const e = sampleGrid(spec.elev, x, y) - taper;
      elevRaster[row + px] = e;
      if (e > 0) landPixels++;
    }
  }

  // Minimum land guard: if user carved almost everything to water, lift a central island
  const minLandPixels = Math.floor(RASTER_SIZE * RASTER_SIZE * 0.16);
  if (landPixels < minLandPixels) {
    landPixels = 0;
    for (let py = 0; py < RASTER_SIZE; py++) {
      const y = -1 + ((py + 0.5) * 2) / RASTER_SIZE;
      const row = py * RASTER_SIZE;
      for (let px = 0; px < RASTER_SIZE; px++) {
        const x = -1 + ((px + 0.5) * 2) / RASTER_SIZE;
        const r = Math.hypot(x, y);
        const fallback = 0.52 - r;
        const e = Math.max(elevRaster[row + px], fallback);
        elevRaster[row + px] = e;
        if (e > 0) landPixels++;
      }
    }
  }

  // Collect land pixel coordinates for guaranteed fast sampling
  const landXs = new Float32Array(landPixels);
  const landYs = new Float32Array(landPixels);
  let lp = 0;
  for (let py = 0; py < RASTER_SIZE; py++) {
    const y = -1 + ((py + 0.5) * 2) / RASTER_SIZE;
    const row = py * RASTER_SIZE;
    for (let px = 0; px < RASTER_SIZE; px++) {
      if (elevRaster[row + px] > 0) {
        landXs[lp] = -1 + ((px + 0.5) * 2) / RASTER_SIZE;
        landYs[lp] = y;
        lp++;
      }
    }
  }

  // Sample 240 land points with Poisson-like minimum distance, relaxing if needed
  const pxArr = new Float32Array(NUM_PROVINCES);
  const pyArr = new Float32Array(NUM_PROVINCES);
  const targetArea = (landPixels / (RASTER_SIZE * RASTER_SIZE)) * 4.0;
  let minD2 = clamp((targetArea / NUM_PROVINCES) * 0.48, 0.0006, 0.0042);

  let count = 0;
  let attempts = 0;
  while (count < NUM_PROVINCES && attempts < 200000) {
    attempts++;
    if (attempts === 15000) minD2 *= 0.5;
    if (attempts === 40000) minD2 *= 0.35;
    if (attempts === 80000) minD2 = 0.00005;
    const idx = Math.floor(rng.next() * landPixels);
    const x = landXs[idx] + (rng.next() - 0.5) * (1.4 / RASTER_SIZE);
    const y = landYs[idx] + (rng.next() - 0.5) * (1.4 / RASTER_SIZE);
    let ok = true;
    for (let i = 0; i < count; i++) {
      const dx = x - pxArr[i];
      const dy = y - pyArr[i];
      if (dx * dx + dy * dy < minD2) { ok = false; break; }
    }
    if (!ok) continue;
    pxArr[count] = x;
    pyArr[count] = y;
    count++;
  }
  while (count < NUM_PROVINCES) {
    const idx = Math.floor(rng.next() * landPixels);
    pxArr[count] = landXs[idx];
    pyArr[count] = landYs[idx];
    count++;
  }

  // 2 passes of Lloyd relaxation over land pixels
  for (let pass = 0; pass < 2; pass++) {
    const sx = new Float64Array(NUM_PROVINCES);
    const sy = new Float64Array(NUM_PROVINCES);
    const sc = new Int32Array(NUM_PROVINCES);
    for (let k = 0; k < landPixels; k += 2) {
      const x = landXs[k];
      const y = landYs[k];
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < NUM_PROVINCES; i++) {
        const dx = x - pxArr[i];
        const dy = y - pyArr[i];
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
      }
      sx[best] += x;
      sy[best] += y;
      sc[best]++;
    }
    for (let i = 0; i < NUM_PROVINCES; i++) {
      if (sc[i] > 0) {
        pxArr[i] = sx[i] / sc[i];
        pyArr[i] = sy[i] / sc[i];
      }
    }
  }

  const quadrant = new Uint8Array(NUM_PROVINCES);
  for (let i = 0; i < NUM_PROVINCES; i++) {
    const x = pxArr[i];
    const y = pyArr[i];
    quadrant[i] = x >= 0 ? (y >= 0 ? 0 : 3) : (y >= 0 ? 1 : 2);
  }

  // Build Voronoi ownership raster
  const ownerRaster = new Int16Array(RASTER_SIZE * RASTER_SIZE);
  ownerRaster.fill(-1);
  for (let py = 0; py < RASTER_SIZE; py++) {
    const y = -1 + ((py + 0.5) * 2) / RASTER_SIZE;
    const row = py * RASTER_SIZE;
    for (let px = 0; px < RASTER_SIZE; px++) {
      if (elevRaster[row + px] <= 0) continue;
      const x = -1 + ((px + 0.5) * 2) / RASTER_SIZE;
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < NUM_PROVINCES; i++) {
        const dx = x - pxArr[i];
        const dy = y - pyArr[i];
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
      }
      ownerRaster[row + px] = best;
    }
  }

  const { sets, coastCount, pixelCount, components } = buildAdjacencyFromRaster(ownerRaster, NUM_PROVINCES);

  // Connect disconnected islands/components via shortest sea-lanes
  if (components.length > 1) {
    for (let c = 1; c < components.length; c++) {
      let bestU = components[0][0];
      let bestV = components[c][0];
      let bestD = Infinity;
      for (const u of components[0]) {
        for (const v of components[c]) {
          const dx = pxArr[u] - pxArr[v];
          const dy = pyArr[u] - pyArr[v];
          const d = dx * dx + dy * dy;
          if (d < bestD) { bestD = d; bestU = u; bestV = v; }
        }
      }
      sets[bestU].add(bestV);
      sets[bestV].add(bestU);
      for (const v of components[c]) components[0].push(v);
    }
  }

  const adjOffsets = new Int32Array(NUM_PROVINCES + 1);
  let totalEdges = 0;
  for (let i = 0; i < NUM_PROVINCES; i++) {
    adjOffsets[i] = totalEdges;
    totalEdges += sets[i].size;
  }
  adjOffsets[NUM_PROVINCES] = totalEdges;
  const adjNeighbors = new Int32Array(totalEdges);
  let cursor = 0;
  for (let i = 0; i < NUM_PROVINCES; i++) {
    const arr = Array.from(sets[i]).sort((a, b) => a - b);
    for (let k = 0; k < arr.length; k++) adjNeighbors[cursor++] = arr[k];
  }

  const elevation = new Float32Array(NUM_PROVINCES);
  const fertility = new Float32Array(NUM_PROVINCES);
  const ore = new Float32Array(NUM_PROVINCES);
  const coast = new Float32Array(NUM_PROVINCES);

  for (let i = 0; i < NUM_PROVINCES; i++) {
    const x = pxArr[i];
    const y = pyArr[i];
    elevation[i] = clamp(Math.max(0.02, sampleGrid(spec.elev, x, y)) * 1.15, 0.02, 1.0);
    fertility[i] = clamp(sampleGrid(spec.fert, x, y), 0.08, 0.98);
    ore[i] = clamp(sampleGrid(spec.ore, x, y), 0.05, 0.98);
    coast[i] = pixelCount[i] > 0 ? clamp((coastCount[i] / Math.sqrt(pixelCount[i])) * 0.25, 0, 1) : 0;
  }

  // Map 4 requested capitals to 4 distinct provinces
  const startCapitals = new Int32Array(4);
  const used = new Set();
  const capCoords = spec.capitals && spec.capitals.length === 4
    ? spec.capitals
    : [[0.45, 0.45], [-0.45, 0.45], [-0.45, -0.45], [0.45, -0.45]];

  for (let q = 0; q < 4; q++) {
    const [tx, ty] = capCoords[q];
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < NUM_PROVINCES; i++) {
      if (used.has(i)) continue;
      const d = (pxArr[i] - tx) ** 2 + (pyArr[i] - ty) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    startCapitals[q] = best >= 0 ? best : q;
    used.add(startCapitals[q]);
  }

  return {
    topology: "custom",
    preset: spec.preset || "custom",
    seed,
    nProvinces: NUM_PROVINCES,
    x: pxArr,
    y: pyArr,
    quadrant,
    elevation,
    fertility,
    ore,
    coast,
    adjOffsets,
    adjNeighbors,
    startCapitals,
    rasterSize: RASTER_SIZE,
    elevRaster,
    ownerRaster,
    landShare: +(landPixels / (RASTER_SIZE * RASTER_SIZE)).toFixed(3),
  };
}

// Compact Base64URL encoding (v2: 8-bit grids + CRC-8 integrity check; v1 decoded for backward compatibility):
// Byte 0: version (2)
// Byte 1: CRC-8 (poly 0x07, init 0xA5) over byte 0 and bytes 2..777
// Bytes 2..9: 4 capitals (each x,y quantized to 0..255 over [-0.88, 0.88])
// Bytes 10..265: 256 elev values (8-bit 0..255 over [-0.6, 1.0])
// Bytes 266..521: 256 fert values (8-bit 0..255 over [0.05, 1.0])
// Bytes 522..777: 256 ore values (8-bit 0..255 over [0.05, 1.0])
// Total = 778 bytes -> 1038 Base64URL characters (fits cleanly in URL hash).
const V1_BYTES = 1 + 8 + GRID_CELLS + GRID_CELLS / 2; // 393
const V2_BYTES = 1 + 1 + 8 + GRID_CELLS * 3; // 778

function crc8Island(bytes) {
  let crc = 0xa5;
  for (let i = 0; i < bytes.length; i++) {
    if (i === 1) continue; // skip checksum byte itself
    crc ^= bytes[i];
    for (let b = 0; b < 8; b++) {
      crc = (crc & 0x80) ? (((crc << 1) ^ 0x07) & 0xff) : ((crc << 1) & 0xff);
    }
  }
  return crc;
}

function qCapToByte(v) { return Math.round(clamp((clamp(v, -0.88, 0.88) + 0.88) / 1.76, 0, 1) * 255); }
function byteToQCap(b) { return clamp((b / 255) * 1.76 - 0.88, -0.88, 0.88); }
function qElevToByte(v) { return Math.round(clamp((v + 0.6) / 1.6, 0, 1) * 255); }
function byteToQElev(b) { return (b / 255) * 1.6 - 0.6; }
function qResToByte(v) { return Math.round(clamp((v - 0.05) / 0.95, 0, 1) * 255); }
function byteToQRes(b) { return (b / 255) * 0.95 + 0.05; }

/**
 * Snap a spec onto the exact v2 codec grid (without mutating the input spec)
 * so buildCustomIsland(spec) and buildCustomIsland(decodeCustomIsland(encodeCustomIsland(spec)))
 * are bit-identical.
 */
export function quantizeCustomSpec(spec) {
  const elev = new Float32Array(GRID_CELLS);
  const fert = new Float32Array(GRID_CELLS);
  const ore = new Float32Array(GRID_CELLS);
  for (let i = 0; i < GRID_CELLS; i++) {
    elev[i] = byteToQElev(qElevToByte(spec.elev[i]));
    fert[i] = byteToQRes(qResToByte(spec.fert[i]));
    ore[i] = byteToQRes(qResToByte(spec.ore[i]));
  }
  const capitals = [];
  for (let q = 0; q < 4; q++) {
    const [cx, cy] = spec.capitals[q] || [0, 0];
    capitals.push([byteToQCap(qCapToByte(cx)), byteToQCap(qCapToByte(cy))]);
  }
  return {
    preset: spec.preset || "custom",
    gridSize: GRID_SIZE,
    elev,
    fert,
    ore,
    capitals,
  };
}

function bytesToBase64Url(bytes) {
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += alpha[a >> 2];
    out += alpha[((a & 3) << 4) | (b >> 4)];
    if (i + 1 < bytes.length) out += alpha[((b & 15) << 2) | (c >> 6)];
    if (i + 2 < bytes.length) out += alpha[c & 63];
  }
  return out;
}

function base64UrlToBytes(str) {
  if (typeof str !== "string" || str.length < 4) return null;
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const lookup = new Int8Array(128).fill(-1);
  for (let i = 0; i < alpha.length; i++) lookup[alpha.charCodeAt(i)] = i;
  const out = [];
  for (let i = 0; i < str.length; i += 4) {
    const c0 = str.charCodeAt(i);
    const c1 = i + 1 < str.length ? str.charCodeAt(i + 1) : -1;
    const c2 = i + 2 < str.length ? str.charCodeAt(i + 2) : -1;
    const c3 = i + 3 < str.length ? str.charCodeAt(i + 3) : -1;
    const v0 = c0 >= 0 && c0 < 128 ? lookup[c0] : -1;
    const v1 = c1 >= 0 && c1 < 128 ? lookup[c1] : -1;
    const v2 = c2 >= 0 && c2 < 128 ? lookup[c2] : -1;
    const v3 = c3 >= 0 && c3 < 128 ? lookup[c3] : -1;
    if (v0 < 0 || v1 < 0) return null;
    if (c2 >= 0 && v2 < 0) return null;
    if (c3 >= 0 && v3 < 0) return null;
    out.push((v0 << 2) | (v1 >> 4));
    if (v2 >= 0) out.push(((v1 & 15) << 4) | (v2 >> 2));
    if (v3 >= 0) out.push(((v2 & 3) << 6) | v3);
  }
  return new Uint8Array(out);
}

export function encodeCustomIsland(spec) {
  const bytes = new Uint8Array(V2_BYTES);
  bytes[0] = 2;
  bytes[1] = 0;
  for (let q = 0; q < 4; q++) {
    const [cx, cy] = spec.capitals[q] || [0, 0];
    bytes[2 + q * 2] = qCapToByte(cx);
    bytes[2 + q * 2 + 1] = qCapToByte(cy);
  }
  const offE = 10;
  const offF = offE + GRID_CELLS;
  const offO = offF + GRID_CELLS;
  for (let i = 0; i < GRID_CELLS; i++) {
    bytes[offE + i] = qElevToByte(spec.elev[i]);
    bytes[offF + i] = qResToByte(spec.fert[i]);
    bytes[offO + i] = qResToByte(spec.ore[i]);
  }
  bytes[1] = crc8Island(bytes);
  return bytesToBase64Url(bytes);
}

export function decodeCustomIsland(encoded) {
  const bytes = base64UrlToBytes(encoded);
  if (!bytes) return null;
  // v2 (8-bit grids + CRC-8)
  if (bytes.length === V2_BYTES && bytes[0] === 2) {
    if (bytes[1] !== crc8Island(bytes)) return null;
    const capitals = [];
    for (let q = 0; q < 4; q++) {
      capitals.push([byteToQCap(bytes[2 + q * 2]), byteToQCap(bytes[2 + q * 2 + 1])]);
    }
    const elev = new Float32Array(GRID_CELLS);
    const fert = new Float32Array(GRID_CELLS);
    const ore = new Float32Array(GRID_CELLS);
    const offE = 10;
    const offF = offE + GRID_CELLS;
    const offO = offF + GRID_CELLS;
    for (let i = 0; i < GRID_CELLS; i++) {
      elev[i] = byteToQElev(bytes[offE + i]);
      fert[i] = byteToQRes(bytes[offF + i]);
      ore[i] = byteToQRes(bytes[offO + i]);
    }
    return { preset: "custom", gridSize: GRID_SIZE, elev, fert, ore, capitals };
  }
  // v1 backward compatibility (4-bit grids, 393 bytes)
  if (bytes.length === V1_BYTES && bytes[0] === 1) {
    const capitals = [];
    for (let q = 0; q < 4; q++) {
      const cx = (bytes[1 + q * 2] / 255) * 2 - 1;
      const cy = (bytes[1 + q * 2 + 1] / 255) * 2 - 1;
      capitals.push([clamp(cx, -0.88, 0.88), clamp(cy, -0.88, 0.88)]);
    }
    const elev = new Float32Array(GRID_CELLS);
    const fert = new Float32Array(GRID_CELLS);
    const ore = new Float32Array(GRID_CELLS);
    for (let i = 0; i < GRID_CELLS; i++) {
      const b = bytes[9 + i];
      elev[i] = ((b >> 4) / 15) * 1.6 - 0.6;
      fert[i] = ((b & 15) / 15) * 0.95 + 0.05;
    }
    for (let i = 0; i < GRID_CELLS; i += 2) {
      const b = bytes[9 + GRID_CELLS + (i >> 1)];
      ore[i] = ((b >> 4) / 15) * 0.95 + 0.05;
      ore[i + 1] = ((b & 15) / 15) * 0.95 + 0.05;
    }
    return { preset: "custom", gridSize: GRID_SIZE, elev, fert, ore, capitals };
  }
  return null;
}
