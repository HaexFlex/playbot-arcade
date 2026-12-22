// Deterministic 240-province island generator.
// Supports exact 4-fold rotationally symmetric test island ("sym_continent")
// plus general scenario topologies ("continent", "twin_islands", "ring_atoll", "resource_bottleneck").

import { createRng } from "./prng.mjs";

export const NUM_PROVINCES = 240;
export const RASTER_SIZE = 128;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Smooth value noise for general islands
function makeNoise2D(seed) {
  const rng = createRng(seed ^ 0x51a7b3c9);
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    perm[i] = i;
    vals[i] = rng.next();
  }
  rng.shuffleInPlace(perm, 256);
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

  function hash(ix, iy) {
    return vals[perm[(perm[ix & 255] + (iy & 255)) & 255]];
  }

  function sample(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy);
    const b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1);
    const d = hash(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  return function fbm(x, y, octaves = 4) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1.0;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += amp * sample(x * freq, y * freq);
      norm += amp;
      amp *= 0.5;
      freq *= 2.02;
    }
    return sum / norm;
  };
}

function landField(topology, x, y, fbm) {
  const r2 = x * x + y * y;
  const r = Math.sqrt(r2);
  if (topology === "sym_continent") {
    // Exact 4-fold rotationally symmetric elevation field
    const theta = Math.atan2(y, x);
    const c4 = Math.cos(4 * theta);
    const c8 = Math.cos(8 * theta);
    const coastR = 0.84 + 0.06 * c4 + 0.025 * c8;
    const base = coastR - r;
    const ridge = 0.16 * Math.exp(-((r - 0.34) * (r - 0.34)) / 0.025) * (0.65 + 0.35 * c4);
    const peak = 0.22 * Math.exp(-r2 / 0.05);
    return base + ridge + peak;
  }
  const n = fbm(x * 2.4 + 10, y * 2.4 + 10, 4) - 0.5;
  if (topology === "twin_islands") {
    const d1 = Math.hypot(x + 0.40, y + 0.08);
    const d2 = Math.hypot(x - 0.40, y - 0.08);
    const bridge = 0.18 * Math.exp(-(y * y) / 0.018 - (x * x) / 0.14);
    const h = Math.max(0.50 - d1, 0.50 - d2) + bridge + 0.26 * n;
    return h;
  }
  if (topology === "ring_atoll") {
    const ring = 0.28 - Math.abs(r - 0.58);
    const inner = 0.10 - r * 0.55;
    return Math.max(ring, inner) + 0.22 * n;
  }
  if (topology === "resource_bottleneck") {
    const base = 0.82 - r + 0.28 * n;
    const mountain = 0.32 * Math.exp(-r2 / 0.08);
    return base + mountain;
  }
  // default: "continent"
  return 0.84 - r + 0.34 * n;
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
      // 4-neighbors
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

  // Ensure connectivity across narrow straits (e.g., twin_islands / ring_atoll)
  // by linking nearest unconnected components if needed.
  const visited = new Uint8Array(nProv);
  const components = [];
  for (let i = 0; i < nProv; i++) {
    if (visited[i]) continue;
    const comp = [];
    const queue = [i];
    visited[i] = 1;
    for (let head = 0; head < queue.length; head++) {
      const u = queue[head];
      comp.push(u);
      for (const v of sets[u]) {
        if (!visited[v]) {
          visited[v] = 1;
          queue.push(v);
        }
      }
    }
    components.push(comp);
  }

  return { sets, coastCount, pixelCount, components };
}

export function generateIsland(topology = "continent", seed = 1) {
  const rng = createRng(seed ^ 0x13579bdf);
  const fbm = makeNoise2D(seed);
  const fbmOre = makeNoise2D(seed + 7919);
  const fbmFert = makeNoise2D(seed + 15485863);

  const elevRaster = new Float32Array(RASTER_SIZE * RASTER_SIZE);
  for (let py = 0; py < RASTER_SIZE; py++) {
    const y = -1 + ((py + 0.5) * 2) / RASTER_SIZE;
    for (let px = 0; px < RASTER_SIZE; px++) {
      const x = -1 + ((px + 0.5) * 2) / RASTER_SIZE;
      elevRaster[py * RASTER_SIZE + px] = landField(topology, x, y, fbm);
    }
  }

  const pxArr = new Float32Array(NUM_PROVINCES);
  const pyArr = new Float32Array(NUM_PROVINCES);
  const quadrant = new Uint8Array(NUM_PROVINCES);

  if (topology === "sym_continent") {
    // Generate 60 land points in Quadrant 0 (x > 0.02, y >= 0.02) and rotate exactly by 90, 180, 270 deg.
    const perQ = NUM_PROVINCES / 4; // 60
    const qx = new Float32Array(perQ);
    const qy = new Float32Array(perQ);
    let count = 0;
    let attempts = 0;
    while (count < perQ && attempts < 200000) {
      attempts++;
      const x = 0.03 + rng.next() * 0.85;
      const y = 0.03 + rng.next() * 0.85;
      if (landField("sym_continent", x, y, fbm) <= 0.02) continue;
      let ok = true;
      for (let i = 0; i < count; i++) {
        const dx = x - qx[i];
        const dy = y - qy[i];
        if (dx * dx + dy * dy < 0.0042) { ok = false; break; }
      }
      if (!ok) continue;
      qx[count] = x;
      qy[count] = y;
      count++;
    }
    // 2 passes of symmetric Lloyd relaxation within Quadrant 0
    for (let pass = 0; pass < 2; pass++) {
      const sx = new Float64Array(perQ);
      const sy = new Float64Array(perQ);
      const sc = new Int32Array(perQ);
      for (let py = RASTER_SIZE / 2; py < RASTER_SIZE; py++) {
        const y = -1 + ((py + 0.5) * 2) / RASTER_SIZE;
        for (let px = RASTER_SIZE / 2; px < RASTER_SIZE; px++) {
          const x = -1 + ((px + 0.5) * 2) / RASTER_SIZE;
          if (elevRaster[py * RASTER_SIZE + px] <= 0) continue;
          let best = 0;
          let bestD = Infinity;
          for (let i = 0; i < perQ; i++) {
            const dx = x - qx[i];
            const dy = y - qy[i];
            const d = dx * dx + dy * dy;
            if (d < bestD) { bestD = d; best = i; }
          }
          sx[best] += x;
          sy[best] += y;
          sc[best]++;
        }
      }
      for (let i = 0; i < perQ; i++) {
        if (sc[i] > 0) {
          qx[i] = Math.max(0.03, sx[i] / sc[i]);
          qy[i] = Math.max(0.03, sy[i] / sc[i]);
        }
      }
    }
    // Fill all 4 quadrants by exact 90-degree rotation: (x, y) -> (-y, x) -> (-x, -y) -> (y, -x)
    for (let i = 0; i < perQ; i++) {
      const x = qx[i];
      const y = qy[i];
      pxArr[i] = x;             pyArr[i] = y;             quadrant[i] = 0;
      pxArr[perQ + i] = -y;     pyArr[perQ + i] = x;      quadrant[perQ + i] = 1;
      pxArr[2 * perQ + i] = -x; pyArr[2 * perQ + i] = -y; quadrant[2 * perQ + i] = 2;
      pxArr[3 * perQ + i] = y;  pyArr[3 * perQ + i] = -x; quadrant[3 * perQ + i] = 3;
    }
  } else {
    // General island: sample 240 land points + 3 passes of Lloyd relaxation
    let count = 0;
    let attempts = 0;
    while (count < NUM_PROVINCES && attempts < 500000) {
      attempts++;
      const x = -0.92 + rng.next() * 1.84;
      const y = -0.92 + rng.next() * 1.84;
      if (landField(topology, x, y, fbm) <= 0.015) continue;
      let ok = true;
      const minD2 = attempts > 50000 ? 0.0015 : 0.0038;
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
    for (let pass = 0; pass < 3; pass++) {
      const sx = new Float64Array(NUM_PROVINCES);
      const sy = new Float64Array(NUM_PROVINCES);
      const sc = new Int32Array(NUM_PROVINCES);
      for (let py = 0; py < RASTER_SIZE; py++) {
        const y = -1 + ((py + 0.5) * 2) / RASTER_SIZE;
        for (let px = 0; px < RASTER_SIZE; px++) {
          const x = -1 + ((px + 0.5) * 2) / RASTER_SIZE;
          if (elevRaster[py * RASTER_SIZE + px] <= 0) continue;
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
      }
      for (let i = 0; i < NUM_PROVINCES; i++) {
        if (sc[i] > 0) {
          pxArr[i] = sx[i] / sc[i];
          pyArr[i] = sy[i] / sc[i];
        }
      }
    }
    for (let i = 0; i < NUM_PROVINCES; i++) {
      const x = pxArr[i];
      const y = pyArr[i];
      quadrant[i] = x >= 0 ? (y >= 0 ? 0 : 3) : (y >= 0 ? 1 : 2);
    }
  }

  // Build Voronoi province ownership raster
  const ownerRaster = new Int16Array(RASTER_SIZE * RASTER_SIZE);
  ownerRaster.fill(-1);
  for (let py = 0; py < RASTER_SIZE; py++) {
    const y = -1 + ((py + 0.5) * 2) / RASTER_SIZE;
    const row = py * RASTER_SIZE;
    for (let px = 0; px < RASTER_SIZE; px++) {
      const x = -1 + ((px + 0.5) * 2) / RASTER_SIZE;
      if (elevRaster[row + px] <= 0) continue;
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

  // Connect disconnected islands by sea-lanes (shortest bridges between components)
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
      // Merge into component 0 so subsequent components can connect to it
      for (const v of components[c]) components[0].push(v);
    }
  }

  // Flatten adjacency graph into CSR arrays for fast TypedArray iteration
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

  // Province resources: elevation, fertility, ore, coast (all in [0, 1])
  const elevation = new Float32Array(NUM_PROVINCES);
  const fertility = new Float32Array(NUM_PROVINCES);
  const ore = new Float32Array(NUM_PROVINCES);
  const coast = new Float32Array(NUM_PROVINCES);

  for (let i = 0; i < NUM_PROVINCES; i++) {
    const x = pxArr[i];
    const y = pyArr[i];
    const r = Math.hypot(x, y);
    const e = clamp(landField(topology, x, y, fbm) * 1.35, 0.02, 1.0);
    elevation[i] = e;
    const cVal = pixelCount[i] > 0 ? clamp((coastCount[i] / Math.sqrt(pixelCount[i])) * 0.25, 0, 1) : 0;
    coast[i] = cVal;

    if (topology === "sym_continent") {
      // Exact 4-fold rotationally symmetric resources
      const theta = Math.atan2(y, x);
      const c4 = Math.cos(4 * theta);
      fertility[i] = clamp(0.78 - 0.50 * e + 0.14 * c4, 0.12, 0.98);
      ore[i] = clamp(0.18 + 0.72 * e - 0.10 * c4, 0.08, 0.98);
    } else if (topology === "resource_bottleneck") {
      // Central rich ore core, outer fertile plains
      fertility[i] = clamp(0.25 + 0.65 * r + 0.20 * (fbmFert(x * 3 + 5, y * 3 + 5, 3) - 0.5), 0.10, 0.98);
      ore[i] = clamp(0.95 * Math.exp(-(r * r) / 0.16) + 0.15 * fbmOre(x * 3 + 2, y * 3 + 2, 3), 0.05, 1.0);
    } else {
      const nf = fbmFert(x * 3.0 + 7, y * 3.0 + 7, 3);
      const no = fbmOre(x * 3.2 + 19, y * 3.2 + 19, 3);
      fertility[i] = clamp(0.72 - 0.45 * e + 0.35 * (nf - 0.5), 0.10, 0.98);
      ore[i] = clamp(0.22 + 0.62 * e + 0.35 * (no - 0.5), 0.05, 0.98);
    }
  }

  // Pick 4 balanced starting capitals (one per quadrant, mid-radius ~0.48)
  const startCapitals = new Int32Array(4);
  if (topology === "sym_continent") {
    const perQ = NUM_PROVINCES / 4;
    let bestLocal = 0;
    let bestScore = Infinity;
    for (let i = 0; i < perQ; i++) {
      const r = Math.hypot(pxArr[i], pyArr[i]);
      const angle = Math.atan2(pyArr[i], pxArr[i]); // target pi/4 = 0.785
      const score = Math.abs(r - 0.48) + 0.5 * Math.abs(angle - Math.PI / 4);
      if (score < bestScore) { bestScore = score; bestLocal = i; }
    }
    startCapitals[0] = bestLocal;
    startCapitals[1] = perQ + bestLocal;
    startCapitals[2] = 2 * perQ + bestLocal;
    startCapitals[3] = 3 * perQ + bestLocal;
  } else {
    const targets = [
      [0.45, 0.45],
      [-0.45, 0.45],
      [-0.45, -0.45],
      [0.45, -0.45],
    ];
    for (let q = 0; q < 4; q++) {
      const [tx, ty] = targets[q];
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < NUM_PROVINCES; i++) {
        const d = (pxArr[i] - tx) ** 2 + (pyArr[i] - ty) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
      startCapitals[q] = best;
    }
  }

  return {
    topology,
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
  };
}
