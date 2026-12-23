// Inselkronik Phase 16 (v2.8) — Network Geometry, Borders, Shatterbelts & Percolation
// Pure ES module (browser + Node). Zero external dependencies.
// Uses frozen sim/insel_core.mjs and sim/island_gen.mjs directly (zero core changes).
// Zero ideology-specific branches. Zero Eszett.

import { runSimulation, TICKS_PER_RUN } from "./insel_core.mjs";
import { generateIsland } from "./island_gen.mjs";

const SEED_STRIDE = 1009;
const SPAN_THRESHOLD = 0.78;

export const TOPOLOGY_PRESETS = Object.freeze({
  fast: Object.freeze({
    ensembleSeeds: 12,
    ticks: TICKS_PER_RUN,
    chokepointQuantile: 0.15,
  }),
  deep: Object.freeze({
    ensembleSeeds: 24,
    ticks: TICKS_PER_RUN,
    chokepointQuantile: 0.15,
  }),
});

function round4(v) {
  return Number.isFinite(v) ? Number(v.toFixed(4)) : 0;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// ============================================================================
// 1. STATISTICAL HELPERS (PEARSON r, SPEARMAN rho)
// ============================================================================

export function pearsonCorr(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 2) return 0;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= n;
  mb /= n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const xa = a[i] - ma;
    const xb = b[i] - mb;
    num += xa * xb;
    da += xa * xa;
    db += xb * xb;
  }
  const den = Math.sqrt(da * db);
  return den > 1e-12 ? clamp(num / den, -1, 1) : 0;
}

function rankArray(arr) {
  const n = arr.length;
  const idx = new Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  idx.sort((i, j) => arr[i] - arr[j]);
  const ranks = new Float64Array(n);
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && arr[idx[j + 1]] === arr[idx[i]]) j++;
    const avgRank = 0.5 * (i + j) + 1;
    for (let k = i; k <= j; k++) ranks[idx[k]] = avgRank;
    i = j + 1;
  }
  return ranks;
}

export function spearmanCorr(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 2) return 0;
  const ra = rankArray(Array.from(a).slice(0, n));
  const rb = rankArray(Array.from(b).slice(0, n));
  return pearsonCorr(ra, rb);
}

// ============================================================================
// 2. GRAPH CENTRALITY (EXACT UNWEIGHTED BRANDES BETWEENNESS + CLOSENESS)
// ============================================================================

/**
 * Exact unweighted Brandes betweenness centrality and closeness centrality
 * for an undirected graph in CSR format (adjOffsets, adjNeighbors).
 * Betweenness is normalized by (n - 1)(n - 2) / 2 so values lie in [0, 1].
 */
export function computeBetweennessCentrality(n, adjOffsets, adjNeighbors) {
  const cb = new Float64Array(n);
  const closeness = new Float64Array(n);
  if (n <= 2) {
    return {
      betweenness: cb,
      closeness,
      maxBetweenness: 0,
      meanBetweenness: 0,
    };
  }

  const stack = new Int32Array(n);
  const queue = new Int32Array(n);
  const dist = new Int32Array(n);
  const sigma = new Float64Array(n);
  const delta = new Float64Array(n);
  // Predecessors stored per vertex as flat reusable arrays
  const pred = Array.from({ length: n }, () => []);

  for (let s = 0; s < n; s++) {
    let stackTop = 0;
    let qHead = 0;
    let qTail = 0;

    for (let i = 0; i < n; i++) {
      dist[i] = -1;
      sigma[i] = 0;
      delta[i] = 0;
      pred[i].length = 0;
    }

    dist[s] = 0;
    sigma[s] = 1;
    queue[qTail++] = s;

    let distSum = 0;
    let reached = 0;

    while (qHead < qTail) {
      const v = queue[qHead++];
      stack[stackTop++] = v;
      if (v !== s) {
        distSum += dist[v];
        reached++;
      }
      const dv = dist[v];
      const start = adjOffsets[v];
      const end = adjOffsets[v + 1];
      for (let k = start; k < end; k++) {
        const w = adjNeighbors[k];
        if (dist[w] < 0) {
          dist[w] = dv + 1;
          queue[qTail++] = w;
        }
        if (dist[w] === dv + 1) {
          sigma[w] += sigma[v];
          pred[w].push(v);
        }
      }
    }

    if (reached > 0 && distSum > 0) {
      // Normalized closeness (Wasserman-Faust for possibly disconnected graphs)
      closeness[s] = (reached / distSum) * (reached / (n - 1));
    }

    while (stackTop > 0) {
      const w = stack[--stackTop];
      const pw = pred[w];
      const sw = sigma[w];
      const coeff = (1 + delta[w]) / sw;
      for (let i = 0; i < pw.length; i++) {
        const v = pw[i];
        delta[v] += sigma[v] * coeff;
      }
      if (w !== s) {
        cb[w] += delta[w];
      }
    }
  }

  // Undirected graph: each pair counted twice -> divide by 2, then normalize by (n-1)(n-2)/2
  const norm = (n - 1) * (n - 2);
  let maxB = 0;
  let sumB = 0;
  for (let i = 0; i < n; i++) {
    const val = cb[i] / norm;
    cb[i] = val;
    if (val > maxB) maxB = val;
    sumB += val;
  }

  return {
    betweenness: cb,
    closeness,
    maxBetweenness: round4(maxB),
    meanBetweenness: round4(sumB / n),
  };
}

// ============================================================================
// 3. CONNECTED COMPONENTS, PERCOLATION & 4x4 BORDER INTERFACE GEOMETRY
// ============================================================================

/**
 * Compute total spatial diameter of the island bounding box.
 */
function islandDiameter(x, y) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < x.length; i++) {
    if (x[i] < minX) minX = x[i];
    if (x[i] > maxX) maxX = x[i];
    if (y[i] < minY) minY = y[i];
    if (y[i] > maxY) maxY = y[i];
  }
  const d = Math.hypot(maxX - minX, maxY - minY);
  return d > 1e-9 ? d : 1;
}

/**
 * Analyze connected components, giant-component share, compactness, spanning percolation,
 * and symmetric 4x4 border interface matrix for a single keyframe.
 */
export function computeLineageComponents(owner, lineage, adjOffsets, adjNeighbors, x, y, totalDiam = null) {
  const N = owner.length;
  const provLin = new Int8Array(N).fill(-1);
  const visited = new Uint8Array(N);
  const queue = new Int32Array(N);

  const provinces = [0, 0, 0, 0];
  for (let i = 0; i < N; i++) {
    const fac = owner[i];
    const L = fac >= 0 && fac < lineage.length ? lineage[fac] : -1;
    if (L >= 0 && L <= 3) {
      provLin[i] = L;
      provinces[L]++;
    }
  }

  // Undirected edge accounting (only count i < j)
  const internalEdges = [0, 0, 0, 0];
  const borderEdges = [0, 0, 0, 0];
  const interfaceMatrix = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  let totalUndirectedEdges = 0;
  let crossBorderEdges = 0;

  for (let i = 0; i < N; i++) {
    const li = provLin[i];
    if (li < 0) continue;
    const start = adjOffsets[i];
    const end = adjOffsets[i + 1];
    for (let k = start; k < end; k++) {
      const j = adjNeighbors[k];
      if (j <= i) continue;
      const lj = provLin[j];
      if (lj < 0) continue;
      totalUndirectedEdges++;
      if (li === lj) {
        internalEdges[li]++;
      } else {
        crossBorderEdges++;
        borderEdges[li]++;
        borderEdges[lj]++;
        interfaceMatrix[li][lj]++;
        interfaceMatrix[lj][li]++;
      }
    }
  }

  const diam = totalDiam || (x && y ? islandDiameter(x, y) : 1);
  const components = [0, 0, 0, 0];
  const giantSize = [0, 0, 0, 0];
  const giantSpan = [0, 0, 0, 0];

  for (let i = 0; i < N; i++) {
    const L = provLin[i];
    if (L < 0 || visited[i]) continue;
    components[L]++;
    let qHead = 0;
    let qTail = 0;
    visited[i] = 1;
    queue[qTail++] = i;

    let minX = x ? x[i] : 0;
    let maxX = minX;
    let minY = y ? y[i] : 0;
    let maxY = minY;

    while (qHead < qTail) {
      const u = queue[qHead++];
      if (x && y) {
        if (x[u] < minX) minX = x[u];
        if (x[u] > maxX) maxX = x[u];
        if (y[u] < minY) minY = y[u];
        if (y[u] > maxY) maxY = y[u];
      }
      const start = adjOffsets[u];
      const end = adjOffsets[u + 1];
      for (let k = start; k < end; k++) {
        const v = adjNeighbors[k];
        if (!visited[v] && provLin[v] === L) {
          visited[v] = 1;
          queue[qTail++] = v;
        }
      }
    }

    const size = qTail;
    const span = x && y ? clamp(Math.hypot(maxX - minX, maxY - minY) / diam, 0, 1) : 0;
    if (size > giantSize[L] || (size === giantSize[L] && span > giantSpan[L])) {
      giantSize[L] = size;
      giantSpan[L] = span;
    }
  }

  const perLineage = [];
  let weightedFrag = 0;
  let totalValid = 0;
  for (let L = 0; L < 4; L++) {
    const p = provinces[L];
    const gs = p > 0 ? giantSize[L] / p : 0;
    const comp = p > 0 ? borderEdges[L] / p : 0;
    totalValid += p;
    weightedFrag += p * (1 - gs);
    perLineage.push({
      lineage: L,
      provinces: p,
      share: round4(N > 0 ? p / N : 0),
      components: components[L],
      giantSize: giantSize[L],
      giantShare: round4(gs),
      enclaveProvinces: p - giantSize[L],
      internalEdges: internalEdges[L],
      borderEdges: borderEdges[L],
      compactness: round4(comp),
      spanRatio: round4(giantSpan[L]),
      isSpanning: giantSpan[L] >= SPAN_THRESHOLD,
    });
  }

  return {
    perLineage,
    interfaceMatrix,
    totalUndirectedEdges,
    crossBorderEdges,
    borderFraction: round4(totalUndirectedEdges > 0 ? crossBorderEdges / totalUndirectedEdges : 0),
    fragmentationIndex: round4(totalValid > 0 ? weightedFrag / totalValid : 0),
  };
}

// ============================================================================
// 4. SINGLE-RUN SPATIO-TEMPORAL TOPOLOGY TRACE
// ============================================================================

/**
 * Run a full 5000-year simulation and trace connected components, percolation,
 * province flip volatility (shatterbelts vs. fortresses), chokepoint control,
 * and hegemony shatter events.
 */
export function analyzeTopologyRun({
  topology = "continent",
  seed = 42,
  presetVectors,
  ticks = TICKS_PER_RUN,
  island: prebuiltIsland = null,
  centrality: prebuiltCentrality = null,
} = {}) {
  if (!presetVectors || presetVectors.length < 4) {
    throw new Error("analyzeTopologyRun requires 4 presetVectors");
  }

  const island = prebuiltIsland || generateIsland(topology, seed);
  const N = island.nProvinces;
  const cent = prebuiltCentrality || computeBetweennessCentrality(N, island.adjOffsets, island.adjNeighbors);
  const diam = islandDiameter(island.x, island.y);

  const factions = presetVectors.slice(0, 4).map((vector, idx) => ({
    id: idx,
    lineageId: idx,
    startProvince: island.startCapitals[idx],
    vector,
  }));
  const sim = runSimulation(island, {
    seed,
    ticks,
    factions,
    recordKeyframes: true,
  });

  const keyframes = sim.keyframes;
  const F = keyframes.length;

  const years = new Array(F);
  const borderFraction = new Array(F);
  const fragmentationIndex = new Array(F);
  const lineageSeries = Array.from({ length: 4 }, () => ({
    share: new Array(F),
    components: new Array(F),
    giantShare: new Array(F),
    compactness: new Array(F),
    spanRatio: new Array(F),
    isSpanning: new Array(F),
  }));

  const avgInterface = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];

  // Province flip volatility & occupancy tracking
  const flipCount = new Int32Array(N);
  const prevLin = new Int8Array(N).fill(-1);
  const occupancy = Array.from({ length: 4 }, () => new Int32Array(N));

  // Identify top-15% chokepoint provinces by betweenness
  const sortedByB = Array.from({ length: N }, (_, i) => i).sort(
    (a, b) => cent.betweenness[b] - cent.betweenness[a]
  );
  const chokeCount = Math.max(1, Math.round(N * 0.15));
  const isChokepoint = new Uint8Array(N);
  for (let i = 0; i < chokeCount; i++) isChokepoint[sortedByB[i]] = 1;

  let earlyChokeShare = [0, 0, 0, 0]; // at year ~1000 (frame 20)
  const earlyFrame = Math.min(20, F - 1);

  for (let f = 0; f < F; f++) {
    const kf = keyframes[f];
    years[f] = kf.year;
    const comp = computeLineageComponents(
      kf.owner,
      kf.lineage,
      island.adjOffsets,
      island.adjNeighbors,
      island.x,
      island.y,
      diam
    );

    borderFraction[f] = comp.borderFraction;
    fragmentationIndex[f] = comp.fragmentationIndex;

    for (let a = 0; a < 4; a++) {
      const st = comp.perLineage[a];
      lineageSeries[a].share[f] = st.share;
      lineageSeries[a].components[f] = st.components;
      lineageSeries[a].giantShare[f] = st.giantShare;
      lineageSeries[a].compactness[f] = st.compactness;
      lineageSeries[a].spanRatio[f] = st.spanRatio;
      lineageSeries[a].isSpanning[f] = st.isSpanning;
      for (let b = 0; b < 4; b++) {
        avgInterface[a][b] += comp.interfaceMatrix[a][b];
      }
    }

    // Track province flips & early chokepoint control
    const chokeHeld = [0, 0, 0, 0];
    for (let i = 0; i < N; i++) {
      const fac = kf.owner[i];
      const L = fac >= 0 && fac < kf.lineage.length ? kf.lineage[fac] : -1;
      if (L >= 0 && L <= 3) {
        occupancy[L][i]++;
        if (f > 0 && prevLin[i] >= 0 && prevLin[i] !== L) {
          flipCount[i]++;
        }
        prevLin[i] = L;
        if (f === earlyFrame && isChokepoint[i]) {
          chokeHeld[L]++;
        }
      }
    }
    if (f === earlyFrame) {
      for (let L = 0; L < 4; L++) earlyChokeShare[L] = round4(chokeHeld[L] / chokeCount);
    }
  }

  for (let a = 0; a < 4; a++) {
    for (let b = 0; b < 4; b++) {
      avgInterface[a][b] = round4(avgInterface[a][b] / Math.max(1, F));
    }
  }

  // Detect hegemony shatter events:
  // Lineage reaches >= 0.45 share at frame t0 and drops by >= 0.15 within next 12 frames (600 y)
  const shatterEvents = [];
  const cooldown = [0, 0, 0, 0];
  for (let f = 2; f < F - 2; f++) {
    for (let L = 0; L < 4; L++) {
      if (f < cooldown[L]) continue;
      const peakShare = lineageSeries[L].share[f];
      if (peakShare < 0.45) continue;
      const horizon = Math.min(F - 1, f + 12);
      let minShare = peakShare;
      let minIdx = f;
      for (let k = f + 1; k <= horizon; k++) {
        if (lineageSeries[L].share[k] < minShare) {
          minShare = lineageSeries[L].share[k];
          minIdx = k;
        }
      }
      if (peakShare - minShare >= 0.15) {
        // Measure peak fragmentation and component count during [f..minIdx]
        let maxComp = 0;
        let minGiant = 1;
        let preFrag = 1 - lineageSeries[L].giantShare[Math.max(0, f - 2)];
        let peakFrag = 0;
        for (let k = f; k <= minIdx; k++) {
          if (lineageSeries[L].components[k] > maxComp) maxComp = lineageSeries[L].components[k];
          if (lineageSeries[L].giantShare[k] < minGiant) minGiant = lineageSeries[L].giantShare[k];
          const fr = 1 - lineageSeries[L].giantShare[k];
          if (fr > peakFrag) peakFrag = fr;
        }
        shatterEvents.push({
          lineage: L,
          peakYear: years[f],
          troughYear: years[minIdx],
          peakShare: round4(peakShare),
          troughShare: round4(minShare),
          drop: round4(peakShare - minShare),
          maxComponents: maxComp,
          minGiantShare: round4(minGiant),
          preFragmentation: round4(preFrag),
          peakFragmentation: round4(peakFrag),
          shattered: maxComp >= 2,
          lostSpanning: lineageSeries[L].isSpanning[f] && !lineageSeries[L].isSpanning[minIdx],
        });
        cooldown[L] = minIdx + 6;
      }
    }
  }

  // Per-province shatterbelt summary & geographic correlations
  let totalFlips = 0;
  let maxFlips = 0;
  let zeroFlipProvinces = 0;
  for (let i = 0; i < N; i++) {
    totalFlips += flipCount[i];
    if (flipCount[i] > maxFlips) maxFlips = flipCount[i];
    if (flipCount[i] === 0) zeroFlipProvinces++;
  }

  const flipArr = Array.from(flipCount);
  const flipCorrelations = {
    betweenness: round4(pearsonCorr(flipArr, cent.betweenness)),
    closeness: round4(pearsonCorr(flipArr, cent.closeness)),
    elevation: round4(pearsonCorr(flipArr, island.elevation)),
    coast: round4(pearsonCorr(flipArr, island.coast)),
    fertility: round4(pearsonCorr(flipArr, island.fertility)),
    ore: round4(pearsonCorr(flipArr, island.ore)),
  };

  // Top 10 shatterbelt provinces
  const topShatterbelts = Array.from({ length: N }, (_, i) => i)
    .sort((a, b) => flipCount[b] - flipCount[a])
    .slice(0, 10)
    .map((p) => ({
      province: p,
      flips: flipCount[p],
      betweenness: round4(cent.betweenness[p]),
      coast: round4(island.coast[p]),
      elevation: round4(island.elevation[p]),
    }));

  // Per-lineage summary
  const lineageSummary = Array.from({ length: 4 }, (_, L) => {
    let sumGiant = 0;
    let sumComp = 0;
    let sumCompact = 0;
    let activeFrames = 0;
    let spanFrames = 0;
    let maxSpan = 0;
    for (let f = 0; f < F; f++) {
      if (lineageSeries[L].share[f] > 0) {
        activeFrames++;
        sumGiant += lineageSeries[L].giantShare[f];
        sumComp += lineageSeries[L].components[f];
        sumCompact += lineageSeries[L].compactness[f];
        if (lineageSeries[L].isSpanning[f]) spanFrames++;
        if (lineageSeries[L].spanRatio[f] > maxSpan) maxSpan = lineageSeries[L].spanRatio[f];
      }
    }
    return {
      lineage: L,
      finalShare: lineageSeries[L].share[F - 1],
      earlyChokeShare: earlyChokeShare[L],
      meanGiantShare: round4(activeFrames > 0 ? sumGiant / activeFrames : 0),
      meanComponents: round4(activeFrames > 0 ? sumComp / activeFrames : 0),
      meanCompactness: round4(activeFrames > 0 ? sumCompact / activeFrames : 0),
      everSpanned: spanFrames > 0,
      spanFraction: round4(F > 0 ? spanFrames / F : 0),
      maxSpanRatio: round4(maxSpan),
    };
  });

  return {
    topology,
    seed,
    nProvinces: N,
    years,
    borderFraction,
    fragmentationIndex,
    lineageSeries,
    lineageSummary,
    avgInterfaceMatrix: avgInterface,
    flipCount: flipArr,
    betweenness: Array.from(cent.betweenness, round4),
    closeness: Array.from(cent.closeness, round4),
    chokepointIndices: sortedByB.slice(0, chokeCount),
    topShatterbelts,
    flipStats: {
      meanFlips: round4(totalFlips / N),
      maxFlips,
      zeroFlipProvinces,
      zeroFlipFraction: round4(zeroFlipProvinces / N),
    },
    flipCorrelations,
    shatterEvents,
    winnerLineage: lineageSummary.reduce((best, cur) => (cur.finalShare > lineageSummary[best].finalShare ? cur.lineage : best), 0),
  };
}

// ============================================================================
// 5. MULTI-SEED ENSEMBLE: CHOKEPOINT-VICTORY & SHATTERBELT PREDICTABILITY
// ============================================================================

/**
 * Run a multi-seed ensemble on a topology to separate structural geographic effects
 * (chokepoints, shatterbelts, percolation, collapse shattering) from single-seed noise.
 */
export function runTopologyEnsemble({
  topology = "continent",
  baseSeed = 42,
  presetVectors,
  nSeeds = TOPOLOGY_PRESETS.fast.ensembleSeeds,
  ticks = TICKS_PER_RUN,
} = {}) {
  if (!presetVectors || presetVectors.length < 4) {
    throw new Error("runTopologyEnsemble requires 4 presetVectors");
  }

  const N_PROV = 240;
  const sumInterface = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];

  const sumGiant = [0, 0, 0, 0];
  const sumComp = [0, 0, 0, 0];
  const sumCompact = [0, 0, 0, 0];
  const sumSpanFrac = [0, 0, 0, 0];
  const everSpanCount = [0, 0, 0, 0];
  const wins = [0, 0, 0, 0];

  // Cross-seed pairs for chokepoint-victory correlation (N * 4 points)
  const earlyChokePairs = [];
  const finalSharePairs = [];

  // Cross-seed pairs for province betweenness vs. flips
  const meanFlipCorr = {
    betweenness: 0,
    closeness: 0,
    elevation: 0,
    coast: 0,
    fertility: 0,
    ore: 0,
  };

  let totalShatterEvents = 0;
  let shatteredCount = 0;
  let lostSpanCount = 0;
  let sumPeakFrag = 0;
  let sumBaselineFrag = 0;
  let sumMeanFlips = 0;
  let sumZeroFlipFrac = 0;
  let sumBorderFrac = 0;

  for (let s = 0; s < nSeeds; s++) {
    const seed = baseSeed + s * SEED_STRIDE;
    const run = analyzeTopologyRun({ topology, seed, presetVectors, ticks });

    if (run.winnerLineage >= 0 && run.winnerLineage < 4) {
      wins[run.winnerLineage]++;
    }

    for (let a = 0; a < 4; a++) {
      const ls = run.lineageSummary[a];
      sumGiant[a] += ls.meanGiantShare;
      sumComp[a] += ls.meanComponents;
      sumCompact[a] += ls.meanCompactness;
      sumSpanFrac[a] += ls.spanFraction;
      if (ls.everSpanned) everSpanCount[a]++;

      earlyChokePairs.push(ls.earlyChokeShare);
      finalSharePairs.push(ls.finalShare);

      for (let b = 0; b < 4; b++) {
        sumInterface[a][b] += run.avgInterfaceMatrix[a][b];
      }
    }

    for (const k of Object.keys(meanFlipCorr)) {
      meanFlipCorr[k] += run.flipCorrelations[k];
    }

    sumMeanFlips += run.flipStats.meanFlips;
    sumZeroFlipFrac += run.flipStats.zeroFlipFraction;

    let bfSum = 0;
    let fragSum = 0;
    for (let f = 0; f < run.borderFraction.length; f++) {
      bfSum += run.borderFraction[f];
      fragSum += run.fragmentationIndex[f];
    }
    sumBorderFrac += bfSum / Math.max(1, run.borderFraction.length);
    sumBaselineFrag += fragSum / Math.max(1, run.fragmentationIndex.length);

    for (const ev of run.shatterEvents) {
      totalShatterEvents++;
      if (ev.shattered) shatteredCount++;
      if (ev.lostSpanning) lostSpanCount++;
      sumPeakFrag += ev.peakFragmentation;
    }
  }

  const meanInterfaceMatrix = sumInterface.map((row) =>
    row.map((v) => round4(v / Math.max(1, nSeeds)))
  );

  for (const k of Object.keys(meanFlipCorr)) {
    meanFlipCorr[k] = round4(meanFlipCorr[k] / Math.max(1, nSeeds));
  }

  const lineageStats = Array.from({ length: 4 }, (_, L) => ({
    lineage: L,
    winRate: round4(wins[L] / Math.max(1, nSeeds)),
    meanGiantShare: round4(sumGiant[L] / Math.max(1, nSeeds)),
    meanComponents: round4(sumComp[L] / Math.max(1, nSeeds)),
    meanCompactness: round4(sumCompact[L] / Math.max(1, nSeeds)),
    spanningRunRate: round4(everSpanCount[L] / Math.max(1, nSeeds)),
    meanSpanFraction: round4(sumSpanFrac[L] / Math.max(1, nSeeds)),
  }));

  return {
    topology,
    baseSeed,
    nSeeds,
    nProvinces: N_PROV,
    lineageStats,
    meanInterfaceMatrix,
    chokepointVictory: {
      pearsonR: round4(pearsonCorr(earlyChokePairs, finalSharePairs)),
      spearmanRho: round4(spearmanCorr(earlyChokePairs, finalSharePairs)),
      sampleSize: earlyChokePairs.length,
    },
    flipCorrelations: meanFlipCorr,
    globalStats: {
      meanFlipsPerProvince: round4(sumMeanFlips / Math.max(1, nSeeds)),
      meanZeroFlipFraction: round4(sumZeroFlipFrac / Math.max(1, nSeeds)),
      meanBorderFraction: round4(sumBorderFrac / Math.max(1, nSeeds)),
      meanBaselineFragmentation: round4(sumBaselineFrag / Math.max(1, nSeeds)),
    },
    collapseStats: {
      totalEvents: totalShatterEvents,
      eventsPerRun: round4(totalShatterEvents / Math.max(1, nSeeds)),
      shatteredFraction: round4(totalShatterEvents > 0 ? shatteredCount / totalShatterEvents : 0),
      lostSpanningFraction: round4(totalShatterEvents > 0 ? lostSpanCount / totalShatterEvents : 0),
      meanPeakFragmentation: round4(totalShatterEvents > 0 ? sumPeakFrag / totalShatterEvents : 0),
    },
  };
}
