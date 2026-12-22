// Inselkronik v2.2 — Institutional Evolution & Adaptive Attractor Engine (Phase 10)
// Non-invasive extension over frozen Phase-3 physics: at mode="frozen" or rate=0,
// output is bit-for-bit identical to sim/insel_core.mjs.
// Zero ideology-name branches. Zero Eszett.

import { createRng } from "./prng.mjs";
import { AXIS_NAMES, TICKS_PER_RUN, YEARS_PER_TICK, MAX_FACTIONS, KEYFRAME_INTERVAL } from "./insel_core.mjs";

export const EVO_MODES = ["frozen", "pragmatic", "imitation", "revolution"];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

const EPOCH_W = [
  [0.70, 0.10, 0.10, 0.10],
  [0.35, 0.40, 0.15, 0.10],
  [0.20, 0.20, 0.40, 0.20],
  [0.15, 0.15, 0.20, 0.50],
];

function epochWeights(tech, out, offset) {
  const s = clamp(tech, 0, 1) * 3;
  const i0 = s >= 2 ? 2 : (s | 0);
  const f = s - i0;
  const a = EPOCH_W[i0];
  const b = EPOCH_W[i0 + 1];
  out[offset + 0] = a[0] + (b[0] - a[0]) * f;
  out[offset + 1] = a[1] + (b[1] - a[1]) * f;
  out[offset + 2] = a[2] + (b[2] - a[2]) * f;
  out[offset + 3] = a[3] + (b[3] - a[3]) * f;
}

function vectorToArr(v) {
  if (Array.isArray(v)) return v;
  return [v.tax, v.coll, v.cent, v.open, v.mil, v.trad, v.exp];
}

function computeGiniInPlace(arr, len) {
  if (len <= 1) return 0;
  const sub = arr.subarray(0, len);
  sub.sort();
  let sum = 0;
  let weighted = 0;
  for (let i = 0; i < len; i++) {
    const v = sub[i] > 0 ? sub[i] : 0;
    sum += v;
    weighted += (i + 1) * v;
  }
  if (sum <= 1e-9) return 0;
  return clamp((2 * weighted) / (len * sum) - (len + 1) / len, 0, 1);
}

function computeMedianInPlace(arr, len) {
  if (len === 0) return 0;
  const sub = arr.subarray(0, len);
  sub.sort();
  const mid = len >> 1;
  return (len & 1) ? sub[mid] : 0.5 * (sub[mid - 1] + sub[mid]);
}

function meanPairwiseDist7(vecs) {
  const alive = vecs.filter(Boolean);
  if (alive.length < 2) return 0;
  let sum = 0;
  let pairs = 0;
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      let s = 0;
      for (let k = 0; k < 7; k++) {
        const d = alive[i][k] - alive[j][k];
        s += d * d;
      }
      sum += Math.sqrt(s / 7);
      pairs++;
    }
  }
  return pairs > 0 ? sum / pairs : 0;
}

/**
 * Convergence series across keyframes:
 * ratio < 1 means institutional convergence toward an attractor, ratio > 1 means divergence.
 */
export function computeConvergenceSeries(vecHistory) {
  if (!vecHistory || vecHistory.length === 0) return [];
  const baseDist = meanPairwiseDist7(vecHistory[0].vectors);
  return vecHistory.map((snap) => {
    const dist = meanPairwiseDist7(snap.vectors);
    const aliveCount = snap.vectors.filter(Boolean).length;
    const ratio = baseDist > 1e-6 ? dist / baseDist : (dist > 1e-6 ? 1 + dist : 1);
    return {
      tick: snap.tick,
      year: snap.year,
      dist: +dist.toFixed(4),
      ratio: +ratio.toFixed(4),
      aliveCount,
    };
  });
}

/**
 * Exact 7x7 symmetric Jacobi eigensolver for 2D PCA of 7D institutional trajectories.
 */
export function computeTrajectoryPCA(vecHistory) {
  const pts = [];
  for (const snap of vecHistory || []) {
    for (let L = 0; L < 4; L++) {
      if (snap.vectors[L]) pts.push(snap.vectors[L]);
    }
  }
  if (pts.length < 2) {
    return {
      mean: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
      pc1: [1, 0, 0, 0, 0, 0, 0],
      pc2: [0, 1, 0, 0, 0, 0, 0],
      var1: 0,
      var2: 0,
      paths: [[], [], [], []],
    };
  }

  const mean = [0, 0, 0, 0, 0, 0, 0];
  for (const p of pts) {
    for (let k = 0; k < 7; k++) mean[k] += p[k];
  }
  for (let k = 0; k < 7; k++) mean[k] /= pts.length;

  // 7x7 covariance matrix
  const A = Array.from({ length: 7 }, () => new Float64Array(7));
  for (const p of pts) {
    for (let i = 0; i < 7; i++) {
      const di = p[i] - mean[i];
      for (let j = i; j < 7; j++) {
        A[i][j] += di * (p[j] - mean[j]);
      }
    }
  }
  const invN = 1 / pts.length;
  for (let i = 0; i < 7; i++) {
    for (let j = i; j < 7; j++) {
      A[i][j] *= invN;
      A[j][i] = A[i][j];
    }
  }

  // Jacobi rotations (symmetric 7x7 converges to machine precision in < 40 sweeps)
  const V = Array.from({ length: 7 }, (_, i) => {
    const row = new Float64Array(7);
    row[i] = 1;
    return row;
  });
  for (let sweep = 0; sweep < 50; sweep++) {
    let maxOff = 0;
    let p = 0;
    let q = 1;
    for (let i = 0; i < 7; i++) {
      for (let j = i + 1; j < 7; j++) {
        const val = Math.abs(A[i][j]);
        if (val > maxOff) {
          maxOff = val;
          p = i;
          q = j;
        }
      }
    }
    if (maxOff < 1e-12) break;
    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;
    for (let r = 0; r < 7; r++) {
      if (r === p || r === q) continue;
      const arp = A[r][p];
      const arq = A[r][q];
      A[r][p] = A[p][r] = c * arp - s * arq;
      A[r][q] = A[q][r] = s * arp + c * arq;
    }
    for (let r = 0; r < 7; r++) {
      const vrp = V[r][p];
      const vrq = V[r][q];
      V[r][p] = c * vrp - s * vrq;
      V[r][q] = s * vrp + c * vrq;
    }
  }

  const order = [0, 1, 2, 3, 4, 5, 6].sort((i, j) => A[j][j] - A[i][i]);
  const totalVar = order.reduce((acc, idx) => acc + Math.max(0, A[idx][idx]), 0);
  const i1 = order[0];
  const i2 = order[1];
  const pc1 = Array.from({ length: 7 }, (_, r) => +V[r][i1].toFixed(5));
  const pc2 = Array.from({ length: 7 }, (_, r) => +V[r][i2].toFixed(5));
  // Deterministic sign convention: largest magnitude component positive
  const fixSign = (v) => {
    let best = 0;
    for (let k = 1; k < 7; k++) if (Math.abs(v[k]) > Math.abs(v[best])) best = k;
    if (v[best] < 0) for (let k = 0; k < 7; k++) v[k] = -v[k];
  };
  fixSign(pc1);
  fixSign(pc2);

  const paths = [[], [], [], []];
  for (const snap of vecHistory) {
    for (let L = 0; L < 4; L++) {
      const v = snap.vectors[L];
      if (!v) continue;
      let x = 0;
      let y = 0;
      for (let k = 0; k < 7; k++) {
        const d = v[k] - mean[k];
        x += d * pc1[k];
        y += d * pc2[k];
      }
      paths[L].push({ tick: snap.tick, year: snap.year, x: +x.toFixed(4), y: +y.toFixed(4) });
    }
  }

  return {
    mean: mean.map((v) => +v.toFixed(4)),
    pc1,
    pc2,
    var1: totalVar > 1e-12 ? +(Math.max(0, A[i1][i1]) / totalVar).toFixed(4) : 0,
    var2: totalVar > 1e-12 ? +(Math.max(0, A[i2][i2]) / totalVar).toFixed(4) : 0,
    paths,
  };
}

/**
 * Paired single-seed comparison: Frozen (mode="frozen") vs Adaptive (evoConfig).
 */
export function compareFrozenVsAdaptive(island, baseConfig, evoConfig) {
  const frozen = runEvolutionSimulation(island, baseConfig, { mode: "frozen", rate: 0, recordTrajectory: true });
  const adaptive = runEvolutionSimulation(island, baseConfig, { ...evoConfig, recordTrajectory: true });

  const lineageDeltas = [0, 1, 2, 3].map((L) => {
    const a = frozen.lineages[L];
    const b = adaptive.lineages[L];
    return {
      lineageId: L,
      finalAreaDelta: +(b.finalAreaShare - a.finalAreaShare).toFixed(4),
      meanAreaDelta: +(b.meanAreaShare - a.meanAreaShare).toFixed(4),
      happyDelta: +(b.meanHappy - a.meanHappy).toFixed(4),
      wealthDelta: +(b.meanWealth - a.meanWealth).toFixed(4),
      giniDelta: +(b.meanGini - a.meanGini).toFixed(4),
      survivedFrozen: a.survived,
      survivedAdaptive: b.survived,
      driftL2: adaptive.evolution.driftByLineage[L].l2,
    };
  });

  const meanHappyFrozen = frozen.lineages.reduce((s, l) => s + l.meanHappy, 0) / 4;
  const meanHappyAdaptive = adaptive.lineages.reduce((s, l) => s + l.meanHappy, 0) / 4;
  const survivorsFrozen = frozen.lineages.filter((l) => l.survived).length;
  const survivorsAdaptive = adaptive.lineages.filter((l) => l.survived).length;
  const convEnd = adaptive.evolution.convergenceSeries?.length
    ? adaptive.evolution.convergenceSeries[adaptive.evolution.convergenceSeries.length - 1].ratio
    : 1;

  return {
    frozen,
    adaptive,
    summary: {
      winnerFlipped: frozen.areaWinnerLineage !== adaptive.areaWinnerLineage,
      winnerFrozen: frozen.areaWinnerLineage,
      winnerAdaptive: adaptive.areaWinnerLineage,
      islandHappyDelta: +(meanHappyAdaptive - meanHappyFrozen).toFixed(4),
      survivorsDelta: survivorsAdaptive - survivorsFrozen,
      survivorsFrozen,
      survivorsAdaptive,
      convergenceRatioEnd: convEnd,
      totalReforms: adaptive.evolution.totalReforms,
      totalRevolutions: adaptive.evolution.totalRevolutions,
    },
    lineageDeltas,
  };
}

// Student-t 95% two-sided critical values for df = 1..30
const T_CRIT_95 = [
  0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228,
  2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086,
  2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042,
];

function pairedStats(diffs) {
  const n = diffs.length;
  if (n === 0) return { mean: 0, ciLow: 0, ciHigh: 0, sd: 0, pos: 0, neg: 0 };
  let sum = 0;
  let pos = 0;
  let neg = 0;
  for (const d of diffs) {
    sum += d;
    if (d > 1e-6) pos++;
    else if (d < -1e-6) neg++;
  }
  const mean = sum / n;
  let ss = 0;
  for (const d of diffs) ss += (d - mean) * (d - mean);
  const sd = n > 1 ? Math.sqrt(ss / (n - 1)) : 0;
  const tCrit = n > 1 ? (T_CRIT_95[Math.min(30, n - 1)] || 1.96) : 0;
  const half = n > 1 ? tCrit * (sd / Math.sqrt(n)) : 0;
  return {
    mean: +mean.toFixed(4),
    ciLow: +(mean - half).toFixed(4),
    ciHigh: +(mean + half).toFixed(4),
    sd: +sd.toFixed(4),
    pos,
    neg,
  };
}

/**
 * Paired N-seed ensemble: Frozen vs Adaptive across seeds baseSeed..baseSeed+nSeeds-1.
 * Estimates whether evolution improves island happiness/survival and computes the
 * 7D Adaptive Attractor Centroid of surviving lineages.
 */
export function runEvolutionEnsemble(island, baseConfig, evoConfig, nSeeds = 8) {
  const baseSeed = (baseConfig.seed ?? 42) >>> 0;
  const happyDiffs = [];
  const survDiffs = [];
  const convRatios = [];
  let winnerFlips = 0;
  const attractorAcc = [0, 0, 0, 0, 0, 0, 0];
  let attractorSamples = 0;
  const lineageAreaDiffs = [[], [], [], []];

  for (let i = 0; i < nSeeds; i++) {
    const cfg = { ...baseConfig, seed: (baseSeed + i * 137) >>> 0, recordKeyframes: false };
    const cmp = compareFrozenVsAdaptive(island, cfg, evoConfig);
    happyDiffs.push(cmp.summary.islandHappyDelta);
    survDiffs.push(cmp.summary.survivorsDelta);
    convRatios.push(cmp.summary.convergenceRatioEnd);
    if (cmp.summary.winnerFlipped) winnerFlips++;
    for (let L = 0; L < 4; L++) {
      lineageAreaDiffs[L].push(cmp.lineageDeltas[L].meanAreaDelta);
      const fv = cmp.adaptive.evolution.finalVectors[L];
      if (fv) {
        for (let k = 0; k < 7; k++) attractorAcc[k] += fv[k];
        attractorSamples++;
      }
    }
  }

  const attractorCentroid = attractorSamples > 0
    ? attractorAcc.map((v) => +(v / attractorSamples).toFixed(4))
    : [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];

  return {
    nSeeds,
    mode: evoConfig?.mode || "pragmatic",
    rate: evoConfig?.rate ?? 0.5,
    winnerFlipRate: +(winnerFlips / Math.max(1, nSeeds)).toFixed(3),
    islandHappyDelta: pairedStats(happyDiffs),
    survivorsDelta: pairedStats(survDiffs),
    convergenceRatio: pairedStats(convRatios),
    attractorCentroid,
    attractorSamples,
    lineageMeanAreaDelta: [0, 1, 2, 3].map((L) => ({ lineageId: L, ...pairedStats(lineageAreaDiffs[L]) })),
  };
}

export function runEvolutionSimulation(island, config, evoConfig = {}) {
  const evoMode = evoConfig?.mode || "frozen";
  const evoRate = Math.max(0, Math.min(1, Number(evoConfig?.rate ?? (evoMode === "frozen" ? 0 : 0.5))));
  const evoInterval = Math.max(5, Math.min(100, Math.round(Number(evoConfig?.interval ?? 20))));
  const revThreshold = Math.max(0.25, Math.min(0.65, Number(evoConfig?.revThreshold ?? 0.48)));
  const evoActive = evoMode !== "frozen" && evoRate > 0;
  const recordTrajectory = evoConfig?.recordTrajectory !== false;
  const seed = (config.seed ?? 1) >>> 0;
  const ticks = config.ticks ?? TICKS_PER_RUN;
  const recordKeyframes = !!config.recordKeyframes;
  const rng = createRng(seed);

  const N = island.nProvinces;
  const { x, y, elevation, fertility, ore, coast, adjOffsets, adjNeighbors } = island;

  // Sort initial factions strictly by startProvince (spatial key) so ID labels never affect execution order!
  const sortedInit = config.factions
    .map((f, idx) => ({
      id: f.id ?? idx,
      lineageId: f.lineageId ?? idx,
      startProvince: f.startProvince ?? island.startCapitals[idx],
      vec: vectorToArr(f.vector),
    }))
    .sort((a, b) => a.startProvince - b.startProvince);

  const nInit = sortedInit.length;

  // Province state
  const owner = new Int8Array(N).fill(-1);
  const pop = new Float32Array(N);
  const wealth = new Float32Array(N);
  const unrest = new Float32Array(N);
  const infra = new Float32Array(N);
  const happy = new Float32Array(N);

  for (let p = 0; p < N; p++) {
    pop[p] = 0.30 + 0.35 * fertility[p];
    wealth[p] = 0.90;
    unrest[p] = 0.08;
    infra[p] = 0.15;
    happy[p] = 0.58;
  }

  // Faction state (slots 0..MAX_FACTIONS-1)
  const alive = new Uint8Array(MAX_FACTIONS);
  const extId = new Int32Array(MAX_FACTIONS).fill(-1);
  const lineage = new Int8Array(MAX_FACTIONS).fill(-1);
  const capital = new Int16Array(MAX_FACTIONS).fill(-1);
  const tech = new Float32Array(MAX_FACTIONS);
  const treasury = new Float32Array(MAX_FACTIONS);
  const elitePressure = new Float32Array(MAX_FACTIONS);
  const exhaustion = new Float32Array(MAX_FACTIONS);
  const crisisTicks = new Uint8Array(MAX_FACTIONS);
  const facGini = new Float32Array(MAX_FACTIONS);
  const facMeanHappy = new Float32Array(MAX_FACTIONS);
  const facMeanWealth = new Float32Array(MAX_FACTIONS);
  const facProvCount = new Int32Array(MAX_FACTIONS);
  const facPopSum = new Float32Array(MAX_FACTIONS);
  const facVec = new Float32Array(MAX_FACTIONS * 7);
  const schismCooldown = new Uint8Array(MAX_FACTIONS);

  // Precomputed per-faction constants (recomputed only on init / schism)
  const facLaffer = new Float32Array(MAX_FACTIONS);
  const facCollDrag = new Float32Array(MAX_FACTIONS);
  const facMilDrag = new Float32Array(MAX_FACTIONS);
  const facEpochW = new Float32Array(MAX_FACTIONS * 4);
  const facCapX = new Float32Array(MAX_FACTIONS);
  const facCapY = new Float32Array(MAX_FACTIONS);

  function cacheFactionConstants(s) {
    const b = s * 7;
    const tax = facVec[b + 0];
    const coll = facVec[b + 1];
    const mil = facVec[b + 4];
    facLaffer[s] = 1.0 - 0.44 * Math.pow(tax, 1.6);
    facCollDrag[s] = 1.0 - 0.22 * coll;
    facMilDrag[s] = 1.0 - 0.26 * mil;
  }

  for (let s = 0; s < nInit; s++) {
    const f = sortedInit[s];
    alive[s] = 1;
    extId[s] = f.id;
    lineage[s] = f.lineageId;
    capital[s] = f.startProvince;
    tech[s] = 0.02;
    treasury[s] = 12.0;
    elitePressure[s] = 0.10;
    exhaustion[s] = 0.0;
    for (let k = 0; k < 7; k++) facVec[s * 7 + k] = clamp(f.vec[k], 0, 1);
    cacheFactionConstants(s);

    const cap = f.startProvince;
    owner[cap] = s;
    pop[cap] = 1.6;
    wealth[cap] = 1.5;
    infra[cap] = 0.35;
    happy[cap] = 0.68;
    const start = adjOffsets[cap];
    const end = adjOffsets[cap + 1];
    for (let e = start; e < end; e++) {
      const nb = adjNeighbors[e];
      if (owner[nb] === -1) {
        owner[nb] = s;
        pop[nb] = 1.0;
        wealth[nb] = 1.2;
        infra[nb] = 0.22;
        happy[nb] = 0.62;
      }
    }
  }

  // Reusable scratch buffers (zero allocations in main loop!)
  const provOrder = new Int32Array(N);
  for (let p = 0; p < N; p++) provOrder[p] = p;
  const facOrder = new Int32Array(MAX_FACTIONS);
  const sortBuf = new Float32Array(N);
  const bfsQueue = new Int32Array(N);
  const bfsVisited = new Uint8Array(N);
  const candBuf = new Int32Array(32);

  const linProv = new Int32Array(4);
  const linPop = new Float32Array(4);
  const linHappy = new Float32Array(4);
  const linWealth = new Float32Array(4);
  const linMaxTech = new Float32Array(4);

  // Tracking lineage-level metrics over the whole 5000 years
  const lineageAreaSum = new Float64Array(4);
  const lineageHappySum = new Float64Array(4);
  const lineageWealthSum = new Float64Array(4);
  const lineageGiniSum = new Float64Array(4);
  const lineageGiniSamples = new Int32Array(4);
  const lineageAliveTicks = new Int32Array(4);
  const lineageExtinctYear = new Int32Array(4).fill(-1);
  const lineageEpochReached = new Uint8Array(4).fill(1);
  const lineageHegemon = new Uint8Array(4);
  let hegemonyEpisodes = 0;
  let hegemonyCollapses = 0;
  let totalSchisms = 0;
  let firstExtinctionYear = -1;

  // Chronicle events (deduplicated)
  const chronicle = [];
  const lastEventYearByKey = new Map();
  function pushEvent(year, type, lineageId, detail) {
    const key = type + ":" + lineageId;
    const prev = lastEventYearByKey.get(key) ?? -9999;
    if (type !== "extinction" && year - prev < 150) return;
    lastEventYearByKey.set(key, year);
    chronicle.push({ year, type, lineageId, detail });
  }

  const keyframes = recordKeyframes ? [] : null;
  function captureKeyframe(tick) {
    keyframes.push({
      tick,
      year: tick * YEARS_PER_TICK,
      owner: new Int8Array(owner),
      pop: new Float32Array(pop),
      wealth: new Float32Array(wealth),
      unrest: new Float32Array(unrest),
      lineage: new Int8Array(lineage),
      tech: new Float32Array(tech),
      elitePressure: new Float32Array(elitePressure),
    });
  }
  if (recordKeyframes) captureKeyframe(0);

  // Institutional Evolution state (isolated RNG so frozen mode is 100% bit-identical to insel_core.mjs)
  const evoRng = evoActive ? createRng((((config.seed ?? 1) >>> 0) ^ 0x9e3779b9) >>> 0) : null;
  const evoPrevArea = new Float32Array(MAX_FACTIONS);
  const evoLastAxis = new Int8Array(MAX_FACTIONS).fill(-1);
  const evoLastDir = new Int8Array(MAX_FACTIONS);
  const evoLastStep = new Float32Array(MAX_FACTIONS);
  const evoLastFit = new Float32Array(MAX_FACTIONS);
  const evoRevCooldown = new Uint8Array(MAX_FACTIONS);
  const evoNextVec = new Float32Array(MAX_FACTIONS * 7);
  const evoContact = new Float32Array(MAX_FACTIONS * MAX_FACTIONS);
  const evoFitness = new Float32Array(MAX_FACTIONS);
  const evoStress = new Float32Array(MAX_FACTIONS);
  const evoEvents = [];
  let totalReforms = 0;
  let totalRevolutions = 0;

  // Record initial 7D vectors per lineage (0..3)
  const initialVectors = [null, null, null, null];
  for (let s = 0; s < nInit; s++) {
    const L = lineage[s];
    if (L >= 0 && L <= 3) {
      initialVectors[L] = Array.from(facVec.subarray(s * 7, s * 7 + 7));
      evoPrevArea[s] = facProvCount[s] / N;
    }
  }

  const vecHistory = recordTrajectory ? [] : null;
  function captureVecSnapshot(tick) {
    if (!recordTrajectory) return;
    const wSum = [0, 0, 0, 0];
    const vecs = [
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
    ];
    for (let s = 0; s < MAX_FACTIONS; s++) {
      if (!alive[s]) continue;
      const L = lineage[s];
      if (L < 0 || L > 3) continue;
      const cnt = tick === 0 ? 1 : facProvCount[s];
      if (cnt <= 0) continue;
      wSum[L] += cnt;
      const b = s * 7;
      for (let k = 0; k < 7; k++) vecs[L][k] += facVec[b + k] * cnt;
    }
    const out = [null, null, null, null];
    for (let L = 0; L < 4; L++) {
      if (wSum[L] > 0) {
        out[L] = vecs[L].map((v) => +(v / wSum[L]).toFixed(4));
      }
    }
    vecHistory.push({ tick, year: tick * YEARS_PER_TICK, vectors: out });
  }
  captureVecSnapshot(0);

  // Main 5000-year loop
  for (let tick = 1; tick <= ticks; tick++) {
    const year = tick * YEARS_PER_TICK;

    // 1) Aggregate faction counts, wealth, capital check
    facProvCount.fill(0);
    facPopSum.fill(0);
    facMeanHappy.fill(0);
    facMeanWealth.fill(0);
    linProv.fill(0);

    for (let p = 0; p < N; p++) {
      const s = owner[p];
      if (s < 0) continue;
      facProvCount[s]++;
      const ls = lineage[s];
      if (ls >= 0 && ls <= 3) linProv[ls]++;
      const pp = pop[p];
      facPopSum[s] += pp;
      facMeanHappy[s] += happy[p] * pp;
      facMeanWealth[s] += wealth[p] * pp;
    }

    // Shuffle province order BEFORE any province-level scans (zero index bias!)
    rng.shuffleInPlace(provOrder, N);

    let nActive = 0;
    const recomputeGini = (tick % 5) === 1;
    for (let s = 0; s < MAX_FACTIONS; s++) {
      if (!alive[s]) continue;
      if (facProvCount[s] === 0) {
        alive[s] = 0;
        continue;
      }
      facOrder[nActive++] = s;
      const pSum = facPopSum[s] > 1e-6 ? facPopSum[s] : 1;
      facMeanHappy[s] /= pSum;
      facMeanWealth[s] /= pSum;
      epochWeights(tech[s], facEpochW, s * 4);

      if (recomputeGini) {
        let cnt = 0;
        for (let p = 0; p < N; p++) {
          if (owner[p] === s) sortBuf[cnt++] = wealth[p];
        }
        facGini[s] = computeGiniInPlace(sortBuf, cnt);
      }

      // Relocate capital if lost (iterate shuffled provOrder to avoid index tie bias)
      if (owner[capital[s]] !== s) {
        let bestP = -1;
        let bestW = -1;
        for (let i = 0; i < N; i++) {
          const p = provOrder[i];
          if (owner[p] === s) {
            const wp = wealth[p] * pop[p];
            if (wp > bestW) { bestW = wp; bestP = p; }
          }
        }
        if (bestP >= 0) capital[s] = bestP;
      }
      facCapX[s] = x[capital[s]];
      facCapY[s] = y[capital[s]];
    }

    if (nActive === 0) break;

    // 2) Province economy, welfare, unrest & demographics (shuffled order)
    const isShock = rng.next() < 0.015;

    for (let i = 0; i < N; i++) {
      const p = provOrder[i];
      const s = owner[p];
      if (s < 0) {
        pop[p] += (0.35 + 0.35 * fertility[p] - pop[p]) * 0.05;
        wealth[p] += (0.90 - wealth[p]) * 0.05;
        unrest[p] *= 0.92;
        continue;
      }

      const base = s * 7;
      const tax = facVec[base + 0];
      const coll = facVec[base + 1];
      const cent = facVec[base + 2];
      const open = facVec[base + 3];
      const mil = facVec[base + 4];
      const trad = facVec[base + 5];

      const dx = x[p] - facCapX[s];
      const dy = y[p] - facCapY[s];
      const dist2 = dx * dx + dy * dy;
      const overstretch = clamp(dist2 * (0.14 + 0.58 * cent), 0, 0.72);

      const eb = s * 4;
      const infP = infra[p];
      const res =
        facEpochW[eb + 0] * fertility[p] +
        facEpochW[eb + 1] * ore[p] +
        facEpochW[eb + 2] * coast[p] +
        facEpochW[eb + 3] * (0.35 + 0.65 * (infP > 1.5 ? 1.5 : infP));

      let foreignNeighbors = 0;
      let neighborTechMax = tech[s];
      let foreignShock = 0;
      const a0 = adjOffsets[p];
      const a1 = adjOffsets[p + 1];
      for (let e = a0; e < a1; e++) {
        const ns = owner[adjNeighbors[e]];
        if (ns >= 0 && ns !== s) {
          foreignNeighbors++;
          if (tech[ns] > neighborTechMax) neighborTechMax = tech[ns];
          if (crisisTicks[ns] > 0) foreignShock++;
        }
      }
      const facArea = facProvCount[s] / N;
      const bureauDrag = clamp(facArea * cent * (0.35 + 0.65 * coll) * 0.56, 0, 0.32);

      const maritimeMult = 0.7 + 1.6 * facEpochW[eb + 2];
      const tradeBonus =
        open *
        (0.75 * coast[p] * maritimeMult + 0.28 * (foreignNeighbors > 3 ? 3 : foreignNeighbors)) *
        (1 + 0.40 * (1 - coll)) *
        (1 - 0.15 * foreignShock);

      const crisisMult = crisisTicks[s] > 0 ? 0.62 : 1.0;

      // Baseline productivity calibrated so wealth sits in ~0.9..4.5 and happy in ~0.45..0.85
      const grossProd =
        (4.50 *
          res *
          (0.75 + 1.35 * tech[s]) *
          facLaffer[s] *
          facCollDrag[s] *
          facMilDrag[s] *
          (1 - bureauDrag) *
          (1 - 0.36 * overstretch) *
          (1 - 0.32 * unrest[p]) +
          tradeBonus) *
        crisisMult;

      const effTax = tax * (1 - 0.34 * overstretch);
      const rev = grossProd * pop[p] * effTax + tradeBonus * pop[p] * (0.14 + 0.25 * tax);
      treasury[s] += rev * 0.24;

      const publicGoods = clamp(tax * (0.52 + 0.45 * coll) * (crisisTicks[s] > 0 ? 0.48 : 1.0) * (1 - 0.38 * overstretch), 0, 0.96);

      // Taxed output is partially redistributed back into local consumption/services (minus admin overhead)
      const redistReturn = effTax * (0.50 + 0.28 * coll) * (1 - 0.35 * overstretch) * (crisisTicks[s] > 0 ? 0.60 : 1.0);
      const netProd = grossProd * (1 - effTax + redistReturn) + publicGoods * 0.22 * (0.6 + 0.4 * facMeanWealth[s]);
      const equalizePull = coll * 0.30 * (facMeanWealth[s] - wealth[p]);
      const targetWealth = clamp(netProd + equalizePull, 0.25, 16.0);
      const wp = wealth[p] + (targetWealth - wealth[p]) * 0.18;
      wealth[p] = wp;

      const infraTarget = clamp(0.25 + 0.55 * publicGoods + 0.32 * (1 - coll) * (wp * 0.35 > 1.5 ? 1.5 : wp * 0.35) - 0.35 * unrest[p], 0.05, 1.6);
      infra[p] += (infraTarget - infP) * 0.06;

      // Smooth rational welfare curve (zero Math.log1p)
      const wTerm = wp / (1.35 + wp);
      const eqTerm = clamp(1 - facGini[s] * (1.3 - 0.5 * coll), 0, 1);
      const targetHappy = clamp(
        0.46 * wTerm +
          0.22 * eqTerm +
          0.20 * publicGoods +
          0.08 * trad -
          0.19 * mil -
          0.20 * overstretch -
          0.15 * tax * (1 - publicGoods) -
          (crisisTicks[s] > 0 ? 0.16 : 0),
        0.05,
        0.98
      );
      const hp = happy[p] + (targetHappy - happy[p]) * 0.20;
      happy[p] = hp;

      const targetUnrest = clamp(
        (1 - hp) * (1 - 0.32 * trad) +
          0.25 * overstretch +
          0.16 * exhaustion[s] +
          (crisisTicks[s] > 0 ? 0.28 + 0.24 * overstretch : 0) +
          (foreignShock > 0 ? 0.06 * open : 0) -
          0.10 * publicGoods,
        0,
        1
      );
      unrest[p] += (targetUnrest - unrest[p]) * 0.18;

      const K = 1.0 + 4.8 * (0.45 * fertility[p] + 0.55 * res) * (1 + 0.75 * tech[s]);
      let growthRate = 0.055 * (0.65 + 0.55 * hp + 0.12 * trad) * (1 - pop[p] / K);
      if (isShock) {
        const shockLoss = (0.14 + 0.06 * open) * (1 - 0.35 * coll);
        growthRate -= shockLoss;
      }
      pop[p] = clamp(pop[p] * (1 + growthRate), 0.15, K * 1.15);

      if (neighborTechMax > tech[s] && open > 0.1) {
        tech[s] = clamp(tech[s] + (neighborTechMax - tech[s]) * 0.0018 * open, 0, 1);
      }
    }

    // 3) Faction-level macro: upkeep, tech growth, Turchin secular cycles, schisms (shuffled faction order)
    rng.shuffleInPlace(facOrder, nActive);

    for (let fi = 0; fi < nActive; fi++) {
      const s = facOrder[fi];
      if (!alive[s] || facProvCount[s] === 0) continue;

      const base = s * 7;
      const tax = facVec[base + 0];
      const coll = facVec[base + 1];
      const cent = facVec[base + 2];
      const open = facVec[base + 3];
      const mil = facVec[base + 4];
      const trad = facVec[base + 5];

      const areaShare = facProvCount[s] / N;

      const upkeep =
        facPopSum[s] *
        (0.064 * mil * (0.55 + 0.70 * cent) + 0.028 * cent * (1 + 0.50 * coll) * (1 + areaShare * 2.1));
      treasury[s] = clamp(treasury[s] - upkeep, -20, 400);
      if (treasury[s] < 0) {
        exhaustion[s] = clamp(exhaustion[s] + 0.040, 0, 1);
      } else {
        exhaustion[s] = clamp(exhaustion[s] - 0.020, 0, 1);
      }

      // Tech progression calibrated so innovative factions hit Epoch 4 while traditional ones lag in Epoch 2-3
      const wNorm = clamp(facMeanWealth[s] / 2.2, 0.35, 1.9);
      const dTech =
        0.00122 *
        wNorm *
        (1 - 0.58 * trad) *
        (1 - 0.24 * coll) *
        (1 + 0.45 * open) *
        (1 - 0.12 * cent * areaShare) *
        (crisisTicks[s] > 0 ? 0.45 : 1.0);
      tech[s] = clamp(tech[s] + dTech, 0, 1);

      // Turchin secular cycle (intensifies for large empires)
      const linShareNow = linProv[lineage[s]] / N;
      const effShare = Math.max(areaShare, linShareNow * 0.85);
      if (crisisTicks[s] > 0) {
        crisisTicks[s]--;
        elitePressure[s] = clamp(elitePressure[s] - 0.032, 0, 1);
      } else {
        const sizePressure = effShare > 0.28 ? (effShare - 0.28) * (0.095 + 0.105 * cent) : 0;
        const ineqPressure = facGini[s] > 0.14 ? (facGini[s] - 0.14) * 0.045 : 0;
        const centPressure = cent * 0.0050;
        const relief = (1 - cent) * 0.003 + (1 - mil) * 0.002 + tax * coll * 0.0015;
        elitePressure[s] = clamp(elitePressure[s] + sizePressure + ineqPressure + centPressure - relief, 0, 1);

        if (elitePressure[s] > 0.68 && rng.next() < 0.28) {
          crisisTicks[s] = 16 + rng.int(10) + (effShare > 0.50 ? 18 : 0);
          treasury[s] *= 0.35;
          if (effShare >= 0.26) {
            pushEvent(year, "turchin_crisis", lineage[s], { areaShare: +effShare.toFixed(2) });
          }
        }
      }

      if (schismCooldown[s] > 0) schismCooldown[s]--;

      // Mutated Schism check (uses shuffled provOrder for zero index tie bias)
      if (
        facProvCount[s] >= 16 &&
        schismCooldown[s] === 0 &&
        (crisisTicks[s] > 0 || elitePressure[s] > 0.66)
      ) {
        let freeSlot = -1;
        for (let k = 0; k < MAX_FACTIONS; k++) {
          if (!alive[k]) { freeSlot = k; break; }
        }
        if (freeSlot >= 0) {
          const cap = capital[s];
          const cx = facCapX[s];
          const cy = facCapY[s];
          let seedProv = -1;
          let bestScore = 0.44;
          for (let i = 0; i < N; i++) {
            const p = provOrder[i];
            if (owner[p] !== s || p === cap) continue;
            const dx = x[p] - cx;
            const dy = y[p] - cy;
            const sc = unrest[p] + 0.35 * Math.sqrt(dx * dx + dy * dy) - 0.16 * trad;
            if (sc > bestScore) {
              bestScore = sc;
              seedProv = p;
            }
          }
          if (seedProv >= 0 && rng.next() < 0.16 * (1 - 0.35 * trad)) {
            const maxTake = Math.min(18, Math.max(5, (facProvCount[s] * 0.35) | 0));
            bfsVisited.fill(0);
            let qHead = 0;
            let qTail = 0;
            bfsQueue[qTail++] = seedProv;
            bfsVisited[seedProv] = 1;
            const taken = [];
            while (qHead < qTail && taken.length < maxTake) {
              const u = bfsQueue[qHead++];
              taken.push(u);
              const a0 = adjOffsets[u];
              const a1 = adjOffsets[u + 1];
              for (let e = a0; e < a1; e++) {
                const v = adjNeighbors[e];
                if (!bfsVisited[v] && owner[v] === s && v !== cap) {
                  bfsVisited[v] = 1;
                  bfsQueue[qTail++] = v;
                }
              }
            }
            if (taken.length >= 5) {
              alive[freeSlot] = 1;
              extId[freeSlot] = 100 + totalSchisms;
              lineage[freeSlot] = lineage[s];
              capital[freeSlot] = seedProv;
              facCapX[freeSlot] = x[seedProv];
              facCapY[freeSlot] = y[seedProv];
              tech[freeSlot] = tech[s];
              treasury[freeSlot] = Math.max(4.0, treasury[s] * 0.28);
              treasury[s] *= 0.72;
              elitePressure[freeSlot] = 0.15;
              elitePressure[s] = clamp(elitePressure[s] - 0.30, 0, 1);
              exhaustion[freeSlot] = 0.10;
              crisisTicks[freeSlot] = 0;
              schismCooldown[s] = 36;
              schismCooldown[freeSlot] = 36;

              for (let k = 0; k < 7; k++) facVec[freeSlot * 7 + k] = facVec[base + k];
              const nMut = 1 + rng.int(2);
              for (let m = 0; m < nMut; m++) {
                const ax = rng.int(7);
                const dir = rng.next() < 0.5 ? -0.15 : 0.15;
                facVec[freeSlot * 7 + ax] = clamp(facVec[freeSlot * 7 + ax] + dir, 0, 1);
              }
              cacheFactionConstants(freeSlot);
              for (let ti = 0; ti < taken.length; ti++) {
                const tp = taken[ti];
                owner[tp] = freeSlot;
                unrest[tp] *= 0.45;
              }
              totalSchisms++;
              pushEvent(year, "schism", lineage[s], { provinces: taken.length });
            }
          }
        }
      }
    }

    // 4) Colonization, Border Conflicts & Peaceful Cultural Defection (shuffled province order)
    rng.shuffleInPlace(provOrder, N);

    for (let i = 0; i < N; i++) {
      const p = provOrder[i];
      const s = owner[p];
      if (s < 0 || !alive[s]) continue;

      const base = s * 7;
      const cent = facVec[base + 2];
      const open = facVec[base + 3];
      const mil = facVec[base + 4];
      const exp = facVec[base + 6];

      const a0 = adjOffsets[p];
      const a1 = adjOffsets[p + 1];
      let nCand = 0;
      for (let e = a0; e < a1; e++) {
        const v = adjNeighbors[e];
        if (owner[v] !== s && nCand < 32) candBuf[nCand++] = v;
      }
      if (nCand === 0) continue;
      const nb = candBuf[rng.int(nCand)];
      const ns = owner[nb];

      if (ns < 0) {
        const settleProb = (0.08 + 0.20 * exp) * clamp(pop[p] * 0.55, 0.2, 1.0) * (1 - 0.5 * unrest[p]);
        if (rng.next() < settleProb) {
          owner[nb] = s;
          pop[nb] = Math.max(0.45, pop[p] * 0.25);
          pop[p] *= 0.85;
          wealth[nb] = wealth[p] * 0.7;
          happy[nb] = happy[p];
          unrest[nb] = 0.12;
          facProvCount[s]++;
        }
        continue;
      }

      if (ns === s || !alive[ns]) continue;

      const nBase = ns * 7;
      const nTrad = facVec[nBase + 5];
      const nOpen = facVec[nBase + 3];
      if (happy[p] > happy[nb] + 0.12 && (open > 0.35 || nOpen > 0.35)) {
        const mig = 0.04 * (open + nOpen) * (happy[p] - happy[nb]) * pop[nb];
        pop[p] += mig;
        pop[nb] = Math.max(0.15, pop[nb] - mig);
      }
      const linA = lineage[s];
      const linB = lineage[ns];
      const areaA = facProvCount[s] / N;
      const areaB = facProvCount[ns] / N;
      const effAreaA = Math.max(areaA, (linProv[linA] / N) * 0.92);
      const effAreaB = Math.max(areaB, (linProv[linB] / N) * 0.92);

      if (unrest[nb] > 0.42 && happy[p] > happy[nb] + 0.06 && nb !== capital[ns]) {
        const defectProb =
          0.11 *
          (unrest[nb] - 0.36) *
          (1 - 0.40 * nTrad) *
          (0.45 + 0.55 * open) *
          (crisisTicks[ns] > 0 ? 2.4 : 1.0) *
          (effAreaB > 0.50 ? 1.8 : 1.0);
        if (rng.next() < defectProb) {
          owner[nb] = s;
          unrest[nb] = 0.20;
          facProvCount[s]++;
          facProvCount[ns]--;
          if (linA !== linB) { linProv[linA]++; linProv[linB]--; }
          continue;
        }
      }

      const antiHegDrive = effAreaB > 0.58 && linA !== linB ? 1 + Math.min(2.5, (effAreaB - 0.58) * 9.0) : 1.0;
      const crisisOppDrive = crisisTicks[ns] > 0 && linA !== linB ? (effAreaB > 0.50 ? 2.8 : 1.80) : 1.0;
      const atkDrive =
        (0.036 + 0.115 * exp) *
        (0.52 + 0.68 * mil) *
        (treasury[s] > 0 ? 1.0 : 0.48) *
        (1 - 0.45 * exhaustion[s]) *
        antiHegDrive *
        crisisOppDrive;
      if (rng.next() >= atkDrive) continue;

      const dxA = x[nb] - facCapX[s];
      const dyA = y[nb] - facCapY[s];
      const dxB = x[nb] - facCapX[ns];
      const dyB = y[nb] - facCapY[ns];

      const nCent = facVec[nBase + 2];
      const nMil = facVec[nBase + 4];
      const nExp = facVec[nBase + 6];

      const overA = clamp((dxA * dxA + dyA * dyA) * (0.07 + 0.24 * cent), 0, 0.46);
      const overB = clamp((dxB * dxB + dyB * dyB) * (0.07 + 0.24 * nCent), 0, 0.46);

      const hegemonPenaltyA = effAreaA > 0.65 ? 1 - Math.min(0.38, (effAreaA - 0.65) * 1.90) : 1.0;
      const coalitionBoostB = effAreaA > 0.65 && linA !== linB ? 1 + Math.min(0.42, (effAreaA - 0.65) * 1.90) : 1.0;
      const hegemonPenaltyB = effAreaB > 0.60 ? 1 - Math.min(0.44, (effAreaB - 0.60) * 2.00) : 1.0;

      const equipA = (0.78 + 0.14 * (wealth[p] > 4.0 ? 4.0 : wealth[p])) * (1 + 0.90 * tech[s]);
      const equipB = (0.78 + 0.14 * (wealth[nb] > 4.0 ? 4.0 : wealth[nb])) * (1 + 0.90 * tech[ns]);
      const localCohesionB = 0.76 + 0.36 * happy[nb] * (1 - 0.45 * nCent);

      const atkPower =
        pop[p] *
        (0.62 + 0.78 * mil) *
        (0.78 + 0.30 * cent) *
        equipA *
        (1 - 0.34 * overA) *
        (1 - 0.32 * exhaustion[s]) *
        (crisisTicks[s] > 0 ? 0.46 : 1.0) *
        hegemonPenaltyA *
        (0.80 + 0.40 * rng.next());

      const defPower =
        pop[nb] *
        (0.68 + 0.78 * nMil) *
        localCohesionB *
        (1 + 0.28 * elevation[nb]) *
        equipB *
        (1 - 0.36 * overB) *
        (1 - 0.44 * unrest[nb]) *
        (1 - 0.18 * nExp) *
        (crisisTicks[ns] > 0 ? 0.42 : 1.0) *
        coalitionBoostB *
        hegemonPenaltyB *
        (0.80 + 0.40 * rng.next());

      treasury[s] -= 0.42 * (0.5 + mil);
      exhaustion[s] = clamp(exhaustion[s] + 0.008 + 0.007 * mil, 0, 1);
      exhaustion[ns] = clamp(exhaustion[ns] + 0.007, 0, 1);

      if (atkPower > defPower * 0.95) {
        owner[nb] = s;
        pop[nb] *= 0.86;
        infra[nb] *= 0.85;
        unrest[nb] = clamp(unrest[nb] + 0.25 + 0.16 * exp, 0, 1);
        facProvCount[s]++;
        facProvCount[ns]--;
        if (linA !== linB) { linProv[linA]++; linProv[linB]--; }
      } else {
        pop[p] *= 0.94;
      }
    }

    // 5) Lineage-level accounting & chronicle triggers
    linProv.fill(0);
    linPop.fill(0);
    linHappy.fill(0);
    linWealth.fill(0);
    linMaxTech.fill(0);

    for (let p = 0; p < N; p++) {
      const s = owner[p];
      if (s < 0) continue;
      const L = lineage[s];
      if (L < 0 || L > 3) continue;
      linProv[L]++;
      const pp = pop[p];
      linPop[L] += pp;
      linHappy[L] += happy[p] * pp;
      linWealth[L] += wealth[p] * pp;
      if (tech[s] > linMaxTech[L]) linMaxTech[L] = tech[s];
    }

    const sampleLinGini = (tick % 10) === 0;
    for (let L = 0; L < 4; L++) {
      if (linProv[L] > 0) {
        const area = linProv[L] / N;
        lineageAreaSum[L] += area;
        const pSum = linPop[L] > 1e-6 ? linPop[L] : 1;
        lineageHappySum[L] += linHappy[L] / pSum;
        lineageWealthSum[L] += linWealth[L] / pSum;
        lineageAliveTicks[L]++;

        if (sampleLinGini) {
          let cnt = 0;
          for (let p = 0; p < N; p++) {
            const s = owner[p];
            if (s >= 0 && lineage[s] === L) sortBuf[cnt++] = wealth[p];
          }
          lineageGiniSum[L] += computeGiniInPlace(sortBuf, cnt);
          lineageGiniSamples[L]++;
        }

        const ep = Math.min(4, 1 + ((linMaxTech[L] * 4) | 0));
        if (ep > lineageEpochReached[L]) {
          lineageEpochReached[L] = ep;
          pushEvent(year, "epoch_" + ep, L, { epoch: ep });
        }

        if (!lineageHegemon[L] && area >= 0.60) {
          lineageHegemon[L] = 1;
          hegemonyEpisodes++;
          pushEvent(year, "hegemony", L, { areaShare: +area.toFixed(2) });
        } else if (lineageHegemon[L] && area <= 0.45) {
          lineageHegemon[L] = 0;
          hegemonyCollapses++;
          pushEvent(year, "hegemony_collapse", L, { areaShare: +area.toFixed(2) });
        }
      } else if (lineageExtinctYear[L] < 0) {
        lineageExtinctYear[L] = year;
        if (firstExtinctionYear < 0) firstExtinctionYear = year;
        pushEvent(year, "extinction", L, {});
      }
    }

    // 5) Institutional Evolution (simultaneous double-buffered rule updates, zero slot-order bias)
    if (evoActive) {
      for (let s = 0; s < MAX_FACTIONS; s++) {
        if (evoRevCooldown[s] > 0) evoRevCooldown[s]--;
      }

      const doPeriodic = (tick % evoInterval) === 0;
      const doRevCheck = evoMode === "revolution" && (tick % 10) === 0;

      if (doPeriodic || doRevCheck) {
        // Compute fitness & stress snapshot for all active factions
        for (let s = 0; s < MAX_FACTIONS; s++) {
          if (!alive[s] || facProvCount[s] <= 0) {
            evoFitness[s] = -1;
            evoStress[s] = 0;
            continue;
          }
          const areaS = facProvCount[s] / N;
          const wTerm = facMeanWealth[s] / (1.35 + facMeanWealth[s]);
          evoFitness[s] = 0.45 * facMeanHappy[s] + 0.30 * wTerm + 0.25 * areaS;
          const areaDrop = Math.max(0, evoPrevArea[s] - areaS);
          evoStress[s] = clamp((0.55 - facMeanHappy[s]) * 2.2 + areaDrop * 4.0 + elitePressure[s] * 0.4, 0, 1);
          for (let k = 0; k < 7; k++) evoNextVec[s * 7 + k] = facVec[s * 7 + k];
        }

        // Spatial order of active factions so RNG consumption is permutation-symmetric
        const activeSorted = [];
        for (let s = 0; s < MAX_FACTIONS; s++) {
          if (alive[s] && facProvCount[s] > 0) activeSorted.push(s);
        }
        activeSorted.sort((a, b) => capital[a] - capital[b]);

        if (evoMode === "pragmatic" && doPeriodic) {
          for (let ai = 0; ai < activeSorted.length; ai++) {
            const s = activeSorted[ai];
            const b = s * 7;
            const fit = evoFitness[s];
            const stress = evoStress[s];

            // Evaluate previous trial
            if (evoLastAxis[s] >= 0 && fit < evoLastFit[s] - 0.004) {
              const prevAx = evoLastAxis[s];
              evoNextVec[b + prevAx] = clamp(evoNextVec[b + prevAx] - 0.55 * evoLastDir[s] * evoLastStep[s], 0, 1);
            }

            // Pick new trial axis & direction
            const step = clamp(evoRate * (0.035 + 0.14 * stress), 0.01, 0.20);
            const ax = evoRng.int(7);
            const cur = evoNextVec[b + ax];
            let dir;
            if (cur > 0.88) dir = -1;
            else if (cur < 0.12) dir = 1;
            else dir = evoRng.next() < 0.5 ? -1 : 1;

            const nextVal = clamp(cur + dir * step, 0, 1);
            const actualDelta = nextVal - cur;
            evoNextVec[b + ax] = nextVal;
            evoLastAxis[s] = ax;
            evoLastDir[s] = dir;
            evoLastStep[s] = Math.abs(actualDelta);
            evoLastFit[s] = fit;
            evoPrevArea[s] = facProvCount[s] / N;

            if (Math.abs(actualDelta) >= 0.05) {
              totalReforms++;
              if (evoEvents.length < 160) {
                evoEvents.push({
                  year,
                  lineageId: lineage[s],
                  kind: "reform",
                  axis: AXIS_NAMES[ax],
                  axisIdx: ax,
                  delta: +actualDelta.toFixed(3),
                  from: +cur.toFixed(3),
                  to: +nextVal.toFixed(3),
                });
              }
            }
          }
        } else if (evoMode === "imitation" && doPeriodic) {
          // Count border contacts between active factions
          evoContact.fill(0);
          for (let p = 0; p < N; p++) {
            const s = owner[p];
            if (s < 0 || !alive[s]) continue;
            const a0 = adjOffsets[p];
            const a1 = adjOffsets[p + 1];
            for (let e = a0; e < a1; e++) {
              const t = owner[adjNeighbors[e]];
              if (t >= 0 && t !== s && alive[t]) {
                evoContact[s * MAX_FACTIONS + t] += 1;
              }
            }
          }

          for (let ai = 0; ai < activeSorted.length; ai++) {
            const s = activeSorted[ai];
            const b = s * 7;
            const fit = evoFitness[s];
            const stress = evoStress[s];

            // Find best peer weighted by border contact + small global visibility (0.15)
            let bestPeer = -1;
            let bestScore = 0;
            for (let bi = 0; bi < activeSorted.length; bi++) {
              const t = activeSorted[bi];
              if (t === s) continue;
              const diff = evoFitness[t] - fit;
              if (diff <= 0.008) continue;
              const contactW = evoContact[s * MAX_FACTIONS + t] > 0 ? 1.0 + 0.12 * Math.min(10, evoContact[s * MAX_FACTIONS + t]) : 0.25;
              const score = diff * contactW;
              if (score > bestScore) {
                bestScore = score;
                bestPeer = t;
              }
            }

            const alpha = clamp(evoRate * (0.09 + 0.24 * stress), 0.02, 0.36);
            let maxAbsDelta = 0;
            let primaryAx = -1;
            let primaryDelta = 0;
            let primaryFrom = 0;
            let primaryTo = 0;

            if (bestPeer >= 0) {
              const tb = bestPeer * 7;
              for (let k = 0; k < 7; k++) {
                const cur = facVec[b + k];
                const target = facVec[tb + k];
                const noise = (evoRng.next() - 0.5) * 0.014 * evoRate;
                const nv = clamp(cur + alpha * (target - cur) + noise, 0, 1);
                const d = nv - cur;
                evoNextVec[b + k] = nv;
                if (Math.abs(d) > maxAbsDelta) {
                  maxAbsDelta = Math.abs(d);
                  primaryAx = k;
                  primaryDelta = d;
                  primaryFrom = cur;
                  primaryTo = nv;
                }
              }
            } else {
              // Symmetric tiny exploration when tied or leading
              for (let k = 0; k < 7; k++) {
                const noise = (evoRng.next() - 0.5) * 0.012 * evoRate;
                evoNextVec[b + k] = clamp(facVec[b + k] + noise, 0, 1);
              }
            }

            evoPrevArea[s] = facProvCount[s] / N;
            if (primaryAx >= 0 && maxAbsDelta >= 0.045) {
              totalReforms++;
              if (evoEvents.length < 160) {
                evoEvents.push({
                  year,
                  lineageId: lineage[s],
                  kind: "imitation",
                  peerLineageId: lineage[bestPeer],
                  axis: AXIS_NAMES[primaryAx],
                  axisIdx: primaryAx,
                  delta: +primaryDelta.toFixed(3),
                  from: +primaryFrom.toFixed(3),
                  to: +primaryTo.toFixed(3),
                });
              }
            }
          }
        } else if (evoMode === "revolution" && doRevCheck) {
          const effThresh = clamp(revThreshold + (evoRate - 0.5) * 0.14, 0.34, 0.58);
          for (let ai = 0; ai < activeSorted.length; ai++) {
            const s = activeSorted[ai];
            if (evoRevCooldown[s] > 0) continue;
            const happyS = facMeanHappy[s];
            const crisis = happyS < effThresh || (elitePressure[s] > 0.58 && happyS < effThresh + 0.08);
            if (!crisis) continue;

            const b = s * 7;
            const nJump = 2 + evoRng.int(2); // 2 or 3 axes
            const picked = new Set();
            let primaryAx = -1;
            let primaryDelta = 0;
            let primaryFrom = 0;
            let primaryTo = 0;
            const jumpScale = clamp(0.65 + 0.7 * evoRate, 0.65, 1.35);

            for (let j = 0; j < nJump; j++) {
              let ax = evoRng.int(7);
              while (picked.has(ax)) ax = (ax + 1) % 7;
              picked.add(ax);
              const cur = evoNextVec[b + ax];
              let dir;
              if (cur > 0.70) dir = -1;
              else if (cur < 0.30) dir = 1;
              else dir = evoRng.next() < 0.5 ? -1 : 1;
              const mag = (0.18 + evoRng.next() * 0.16) * jumpScale;
              const nv = clamp(cur + dir * mag, 0, 1);
              const d = nv - cur;
              evoNextVec[b + ax] = nv;
              if (Math.abs(d) > Math.abs(primaryDelta)) {
                primaryAx = ax;
                primaryDelta = d;
                primaryFrom = cur;
                primaryTo = nv;
              }
            }

            elitePressure[s] *= 0.45;
            for (let p = 0; p < N; p++) {
              if (owner[p] === s) unrest[p] *= 0.65;
            }
            evoRevCooldown[s] = 30;
            evoPrevArea[s] = facProvCount[s] / N;
            totalRevolutions++;
            if (primaryAx >= 0 && evoEvents.length < 160) {
              evoEvents.push({
                year,
                lineageId: lineage[s],
                kind: "revolution",
                axis: AXIS_NAMES[primaryAx],
                axisIdx: primaryAx,
                delta: +primaryDelta.toFixed(3),
                from: +primaryFrom.toFixed(3),
                to: +primaryTo.toFixed(3),
                axesChanged: picked.size,
              });
            }
          }
        }

        // Apply double-buffered vectors simultaneously & refresh cached constants
        for (let ai = 0; ai < activeSorted.length; ai++) {
          const s = activeSorted[ai];
          const b = s * 7;
          let changed = false;
          for (let k = 0; k < 7; k++) {
            if (evoNextVec[b + k] !== facVec[b + k]) {
              facVec[b + k] = evoNextVec[b + k];
              changed = true;
            }
          }
          if (changed) cacheFactionConstants(s);
        }
      }
    }

    if (tick % KEYFRAME_INTERVAL === 0) {
      captureVecSnapshot(tick);
    }
    if (recordKeyframes && tick % KEYFRAME_INTERVAL === 0) {
      captureKeyframe(tick);
    }
  }

  // Final Multi-Metric Scoreboard per founding lineage (0..3)
  const finalProv = [0, 0, 0, 0];
  for (let p = 0; p < N; p++) {
    const s = owner[p];
    if (s < 0) continue;
    const L = lineage[s];
    if (L >= 0 && L <= 3) finalProv[L]++;
  }

  let maxFinal = -1;
  const leaders = [];
  for (let L = 0; L < 4; L++) {
    if (finalProv[L] > maxFinal) {
      maxFinal = finalProv[L];
      leaders.length = 0;
      leaders.push(L);
    } else if (finalProv[L] === maxFinal) {
      leaders.push(L);
    }
  }
  const areaWinnerLineage = leaders.length === 1 ? leaders[0] : leaders[rng.int(leaders.length)];

  const lineages = [];
  for (let L = 0; L < 4; L++) {
    let hCnt = 0;
    for (let p = 0; p < N; p++) {
      const s = owner[p];
      if (s >= 0 && lineage[s] === L) sortBuf[hCnt++] = happy[p];
    }
    const finalMedianHappy = computeMedianInPlace(sortBuf, hCnt);

    let wCnt = 0;
    for (let p = 0; p < N; p++) {
      const s = owner[p];
      if (s >= 0 && lineage[s] === L) sortBuf[wCnt++] = wealth[p];
    }
    const finalMedianWealth = computeMedianInPlace(sortBuf, wCnt);
    const finalGini = computeGiniInPlace(sortBuf, wCnt);

    const aliveT = Math.max(1, lineageAliveTicks[L]);
    const gSamp = Math.max(1, lineageGiniSamples[L]);
    lineages.push({
      lineageId: L,
      survived: finalProv[L] > 0,
      extinctYear: lineageExtinctYear[L],
      finalAreaShare: finalProv[L] / N,
      meanAreaShare: lineageAreaSum[L] / ticks,
      finalMedianHappy,
      meanHappy: lineageHappySum[L] / aliveT,
      finalMedianWealth,
      meanWealth: lineageWealthSum[L] / aliveT,
      finalGini,
      meanGini: lineageGiniSum[L] / gSamp,
      epochReached: lineageEpochReached[L],
    });
  }

  // Final area-weighted 7D vectors per lineage
  const finalVectors = [null, null, null, null];
  if (vecHistory && vecHistory.length > 0) {
    const lastSnap = vecHistory[vecHistory.length - 1].vectors;
    for (let L = 0; L < 4; L++) finalVectors[L] = lastSnap[L] ? lastSnap[L].slice() : null;
  } else {
    const wSum = [0, 0, 0, 0];
    const acc = [
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
    ];
    for (let s = 0; s < MAX_FACTIONS; s++) {
      if (!alive[s] || facProvCount[s] <= 0) continue;
      const L = lineage[s];
      if (L < 0 || L > 3) continue;
      wSum[L] += facProvCount[s];
      for (let k = 0; k < 7; k++) acc[L][k] += facVec[s * 7 + k] * facProvCount[s];
    }
    for (let L = 0; L < 4; L++) {
      if (wSum[L] > 0) finalVectors[L] = acc[L].map((v) => +(v / wSum[L]).toFixed(4));
    }
  }

  const convergenceSeries = vecHistory ? computeConvergenceSeries(vecHistory) : null;
  const pca = vecHistory ? computeTrajectoryPCA(vecHistory) : null;
  const driftByLineage = [0, 1, 2, 3].map((L) => {
    const a = initialVectors[L];
    const b = finalVectors[L];
    if (!a || !b) return { lineageId: L, l2: 0, deltas: [0, 0, 0, 0, 0, 0, 0], survived: !!b };
    const deltas = a.map((v, k) => +(b[k] - v).toFixed(4));
    const l2 = +Math.sqrt(deltas.reduce((acc, d) => acc + d * d, 0) / 7).toFixed(4);
    return { lineageId: L, l2, deltas, survived: true };
  });

  return {
    seed,
    topology: island.topology,
    ticks,
    years: ticks * YEARS_PER_TICK,
    areaWinnerLineage,
    firstExtinctionYear,
    hegemonyEpisodes,
    hegemonyCollapses,
    totalSchisms,
    chronicleCount: chronicle.length,
    chronicle,
    lineages,
    keyframes,
    evolution: {
      mode: evoMode,
      rate: evoRate,
      interval: evoInterval,
      totalReforms,
      totalRevolutions,
      events: evoEvents,
      initialVectors,
      finalVectors,
      driftByLineage,
      vecHistory,
      convergenceSeries,
      pca,
    },
  };
}
