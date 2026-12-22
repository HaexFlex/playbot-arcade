// Inselkronik Phase 13 (v2.5) — Global Sensitivity (Morris & Sobol-Jansen) & Crisis Resilience Audit
// Pure ES module (browser + Node). Zero external dependencies.
// Uses frozen sim/insel_core.mjs, sim/prng.mjs and sim/island_gen.mjs directly (zero core changes).
// Zero ideology-specific branches. Zero Eszett.

import { runSimulation, AXIS_NAMES, TICKS_PER_RUN, YEARS_PER_TICK } from "./insel_core.mjs";
import { createRng } from "./prng.mjs";
import { generateIsland } from "./island_gen.mjs";

export { AXIS_NAMES };
export const OBJECTIVE_KEYS = ["share", "happiness", "wealth", "equality"];

// Continuous 7D vector for hostile 1-vs-3 neighbor stress (no ideology branches)
export const HOSTILE_NEIGHBOR_VECTOR = Object.freeze({
  tax: 0.55,
  coll: 0.30,
  cent: 0.72,
  open: 0.20,
  mil: 0.88,
  trad: 0.75,
  exp: 0.85,
});

// Fast interactive browser preset (< 1.5 s per module) and higher-resolution deep preset
export const SENSITIVITY_PRESETS = Object.freeze({
  fast: Object.freeze({
    morris: Object.freeze({ trajectories: 3, levels: 4, seedsPerPoint: 2, ticks: 220, margin: 0.04 }),
    sobol: Object.freeze({ nSamples: 4, seedsPerPoint: 2, ticks: 220, margin: 0.04 }),
    resilience: Object.freeze({
      nDrift: 5,
      driftDelta: 0.08,
      gradStep: 0.06,
      seedsPerPoint: 1,
      ticks: 200,
      includeGradient: true,
      includeHostile: true,
      includeGeoStress: true,
      stressTopology: "resource_bottleneck",
    }),
  }),
  deep: Object.freeze({
    morris: Object.freeze({ trajectories: 8, levels: 6, seedsPerPoint: 4, ticks: 500, margin: 0.04 }),
    sobol: Object.freeze({ nSamples: 16, seedsPerPoint: 4, ticks: 500, margin: 0.04 }),
    resilience: Object.freeze({
      nDrift: 12,
      driftDelta: 0.08,
      gradStep: 0.05,
      seedsPerPoint: 4,
      ticks: 500,
      includeGradient: true,
      includeHostile: true,
      includeGeoStress: true,
      stressTopology: "resource_bottleneck",
    }),
  }),
});

const HALTON_PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43];
const SEED_STRIDE = 1009;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function round4(v) {
  return Number.isFinite(v) ? Number(v.toFixed(4)) : 0;
}

function vecToArr(v) {
  if (Array.isArray(v)) return v.slice(0, 7).map((x) => clamp(Number(x), 0, 1));
  return AXIS_NAMES.map((ax) => clamp(Number(v[ax] ?? 0.5), 0, 1));
}

export function arrToVecObj(arr) {
  const out = {};
  for (let i = 0; i < AXIS_NAMES.length; i++) {
    out[AXIS_NAMES[i]] = Number(clamp(arr[i], 0, 1).toFixed(4));
  }
  return out;
}

// Van der Corput radical inverse in base b
function radicalInverse(index, base) {
  let result = 0;
  let f = 1 / base;
  let i = index;
  while (i > 0) {
    result += f * (i % base);
    i = Math.floor(i / base);
    f /= base;
  }
  return result;
}

// Deterministic N-dimensional Halton low-discrepancy point in [margin, 1 - margin]^dims
export function haltonPointND(index, dims = 14, margin = 0.02) {
  const idx = Math.max(1, Math.floor(index));
  const pt = new Array(dims);
  const span = 1 - 2 * margin;
  for (let d = 0; d < dims; d++) {
    pt[d] = margin + span * radicalInverse(idx, HALTON_PRIMES[d]);
  }
  return pt;
}

// ============================================================================
// 1. PURE MATHEMATICAL CORE: MORRIS ELEMENTARY EFFECTS
// ============================================================================

/**
 * Compute Morris Elementary Effects statistics (mu, muStar, sigma, normalizedImportance, rank)
 * from an array of trajectories.
 * Each trajectory is an array of steps: { axisIndex, delta, yFrom, yTo }
 * where yFrom / yTo are either numbers (scalar mode) or objects keyed by objectiveKeys.
 */
export function computeMorrisStats(trajectories, axisNames = AXIS_NAMES, objectiveKeys = OBJECTIVE_KEYS) {
  const D = axisNames.length;
  let isScalar = false;
  for (const tr of trajectories) {
    if (tr && tr.length > 0) {
      isScalar = typeof tr[0].yFrom === "number";
      break;
    }
  }

  const keys = isScalar ? ["value"] : objectiveKeys;
  const byObjective = {};

  for (const key of keys) {
    const ees = Array.from({ length: D }, () => []);
    for (const tr of trajectories) {
      for (const step of tr) {
        const ax = step.axisIndex;
        if (ax < 0 || ax >= D) continue;
        const delta = Number(step.delta);
        if (!Number.isFinite(delta) || Math.abs(delta) < 1e-12) continue;
        const y0 = isScalar ? Number(step.yFrom) : Number(step.yFrom[key]);
        const y1 = isScalar ? Number(step.yTo) : Number(step.yTo[key]);
        if (!Number.isFinite(y0) || !Number.isFinite(y1)) continue;
        ees[ax].push((y1 - y0) / delta);
      }
    }

    const axes = [];
    let totalMuStar = 0;

    for (let d = 0; d < D; d++) {
      const arr = ees[d];
      const n = arr.length;
      let sum = 0;
      let sumAbs = 0;
      for (let i = 0; i < n; i++) {
        sum += arr[i];
        sumAbs += Math.abs(arr[i]);
      }
      const mu = n > 0 ? sum / n : 0;
      const muStar = n > 0 ? sumAbs / n : 0;
      let sq = 0;
      for (let i = 0; i < n; i++) {
        const diff = arr[i] - mu;
        sq += diff * diff;
      }
      const sigma = n > 1 ? Math.sqrt(sq / (n - 1)) : 0;
      const nonlinearityRatio = muStar > 1e-12 ? sigma / muStar : 0;
      totalMuStar += muStar;

      axes.push({
        axis: axisNames[d],
        axisIndex: d,
        n,
        mu,
        muStar,
        sigma,
        nonlinearityRatio,
        normalizedImportance: 0,
        rank: 0,
      });
    }

    for (let d = 0; d < D; d++) {
      axes[d].normalizedImportance = totalMuStar > 1e-12 ? axes[d].muStar / totalMuStar : 0;
    }

    const ranking = axes
      .slice()
      .sort((a, b) => b.muStar - a.muStar || a.axisIndex - b.axisIndex)
      .map((entry, idx) => {
        entry.rank = idx + 1;
        return {
          rank: idx + 1,
          axis: entry.axis,
          axisIndex: entry.axisIndex,
          mu: entry.mu,
          muStar: entry.muStar,
          sigma: entry.sigma,
          normalizedImportance: entry.normalizedImportance,
        };
      });

    byObjective[key] = {
      axes,
      ranking,
      totalMuStar,
    };
  }

  if (isScalar) {
    return {
      ...byObjective.value,
      byObjective,
    };
  }
  return { byObjective };
}

/**
 * Generate one deterministic Morris trajectory on a p-level grid in [margin, 1 - margin]^dims.
 * Returns { points: number[][], steps: { axisIndex, delta, fromIdx, toIdx }[] }.
 */
export function generateMorrisTrajectory(rng, dims = 7, levels = 4, margin = 0.04) {
  const p = Math.max(2, Math.floor(levels));
  const deltaSteps = Math.max(1, Math.floor(p / 2));
  const span = 1 - 2 * margin;
  const gridVal = (m) => margin + span * (m / (p - 1));

  // Starting grid coordinates
  const currIdx = new Array(dims);
  for (let d = 0; d < dims; d++) {
    currIdx[d] = rng.int(p);
  }

  // Random axis permutation
  const order = Array.from({ length: dims }, (_, i) => i);
  rng.shuffleInPlace(order, dims);

  const points = [currIdx.map(gridVal)];
  const steps = [];

  for (let s = 0; s < dims; s++) {
    const ax = order[s];
    const canUp = currIdx[ax] + deltaSteps < p;
    const canDown = currIdx[ax] - deltaSteps >= 0;
    let dir = 1;
    if (canUp && canDown) {
      dir = rng.next() < 0.5 ? 1 : -1;
    } else if (canUp) {
      dir = 1;
    } else if (canDown) {
      dir = -1;
    } else {
      dir = currIdx[ax] === 0 ? 1 : -1;
    }
    const prevVal = gridVal(currIdx[ax]);
    currIdx[ax] = clamp(currIdx[ax] + dir * deltaSteps, 0, p - 1);
    const nextVal = gridVal(currIdx[ax]);
    const delta = nextVal - prevVal;
    points.push(currIdx.map(gridVal));
    steps.push({
      axisIndex: ax,
      delta,
      fromIdx: s,
      toIdx: s + 1,
    });
  }

  return { points, steps };
}

// ============================================================================
// 2. PURE MATHEMATICAL CORE: SALTELLI-JANSEN SOBOL INDICES
// ============================================================================

/**
 * Compute first-order (S1), total-effect (ST), and interaction (max(0, ST - S1))
 * Sobol indices using the shift-invariant Jansen (1999) / Saltelli (2010) estimators.
 *
 * @param {number[]|Float64Array} yA - Model evaluations on matrix A (length N)
 * @param {number[]|Float64Array} yB - Model evaluations on matrix B (length N)
 * @param {Array<number[]|Float64Array>} yAB_list - D arrays of length N, where yAB_list[i] = f(A_B^(i))
 * @param {string[]} axisNames - Names of the D input axes
 */
export function computeSobolJansen(yA, yB, yAB_list, axisNames = null) {
  const N = yA.length;
  const D = yAB_list.length;
  const names = axisNames || (D === AXIS_NAMES.length ? AXIS_NAMES : Array.from({ length: D }, (_, i) => "x" + (i + 1)));

  if (N === 0 || D === 0) {
    return {
      n: 0,
      mean: 0,
      totalVariance: 0,
      axes: [],
      ranking: [],
      sumS1: 0,
      sumST: 0,
      totalInteractionShare: 0,
      topInteractionAxis: null,
    };
  }

  // Pooled mean and variance over [yA, yB]
  let sum = 0;
  for (let j = 0; j < N; j++) {
    sum += yA[j] + yB[j];
  }
  const mean = sum / (2 * N);

  let sq = 0;
  for (let j = 0; j < N; j++) {
    const da = yA[j] - mean;
    const db = yB[j] - mean;
    sq += da * da + db * db;
  }
  const totalVariance = sq / (2 * N);

  const axes = [];
  let sumS1 = 0;
  let sumST = 0;

  for (let i = 0; i < D; i++) {
    const yAB = yAB_list[i];
    let diffASq = 0;
    let diffBSq = 0;
    for (let j = 0; j < N; j++) {
      const da = yA[j] - yAB[j];
      const db = yB[j] - yAB[j];
      diffASq += da * da;
      diffBSq += db * db;
    }
    const VT = diffASq / (2 * N);
    const V1 = totalVariance - diffBSq / (2 * N);
    const S1 = totalVariance > 1e-15 ? V1 / totalVariance : 0;
    const ST = totalVariance > 1e-15 ? VT / totalVariance : 0;
    const interaction = Math.max(0, ST - S1);

    sumS1 += S1;
    sumST += ST;

    axes.push({
      axis: names[i],
      axisIndex: i,
      S1,
      ST,
      interaction,
      V1,
      VT,
      rank: 0,
    });
  }

  const ranking = axes
    .slice()
    .sort((a, b) => b.ST - a.ST || a.axisIndex - b.axisIndex)
    .map((entry, idx) => {
      entry.rank = idx + 1;
      return {
        rank: idx + 1,
        axis: entry.axis,
        axisIndex: entry.axisIndex,
        S1: entry.S1,
        ST: entry.ST,
        interaction: entry.interaction,
      };
    });

  let topInteractionAxis = axes[0] || null;
  for (let i = 1; i < axes.length; i++) {
    if (axes[i].interaction > topInteractionAxis.interaction) {
      topInteractionAxis = axes[i];
    }
  }

  const totalInteractionShare = Math.max(0, sumST - sumS1);

  return {
    n: N,
    mean,
    totalVariance,
    axes,
    ranking,
    sumS1,
    sumST,
    totalInteractionShare,
    topInteractionAxis: topInteractionAxis
      ? {
          axis: topInteractionAxis.axis,
          axisIndex: topInteractionAxis.axisIndex,
          S1: topInteractionAxis.S1,
          ST: topInteractionAxis.ST,
          interaction: topInteractionAxis.interaction,
        }
      : null,
  };
}

// ============================================================================
// 3. CRN + QUADRANT-ROTATION EVALUATION AGAINST FROZEN INSEL_CORE
// ============================================================================

/**
 * Evaluate one 7D candidate rule vector in slot replaceSlot against 3 opponents
 * using Common Random Numbers (CRN) and quadrant rotation.
 */
export function evaluateCandidateCRN(island, baseFactions, vectorArr, cfg) {
  const vec = vecToArr(vectorArr);
  const startProvs = baseFactions.map((f) => f.startProvince);
  const slot = clamp(Math.floor(cfg.replaceSlot ?? 0), 0, 3);
  const seedsPerPoint = clamp(Math.floor(cfg.seedsPerPoint ?? 2), 1, 16);
  const baseSeed = ((Number(cfg.baseSeed ?? 2026) | 0) >>> 0) || 1;
  const ticks = clamp(Math.floor(cfg.ticks ?? 300), 100, TICKS_PER_RUN);
  const opponentVectors = cfg.opponentVectors || null;

  let sumShare = 0;
  let sumMeanShare = 0;
  let sumHappy = 0;
  let sumWealth = 0;
  let sumGini = 0;
  let survCount = 0;
  let winCount = 0;

  for (let k = 0; k < seedsPerPoint; k++) {
    const seed = (baseSeed + k * SEED_STRIDE) >>> 0;
    const rot = k % 4;
    const factions = baseFactions.map((f, idx) => {
      let fVec;
      if (idx === slot) {
        fVec = vec;
      } else if (opponentVectors) {
        fVec = vecToArr(opponentVectors[idx] || opponentVectors[0]);
      } else {
        fVec = vecToArr(f.vector);
      }
      return {
        id: idx,
        lineageId: idx,
        startProvince: startProvs[(idx + rot) % 4],
        vector: fVec,
      };
    });

    const res = runSimulation(island, {
      seed,
      factions,
      ticks,
      recordKeyframes: false,
    });

    const lin = res.lineages[slot];
    sumShare += lin.finalAreaShare;
    sumMeanShare += lin.meanAreaShare;
    if (lin.survived) {
      survCount++;
      sumHappy += lin.finalMedianHappy;
      sumWealth += lin.finalMedianWealth;
      sumGini += lin.finalGini;
    } else {
      sumGini += 1;
    }
    if (res.areaWinnerLineage === slot) winCount++;
  }

  const inv = 1 / seedsPerPoint;
  const meanGini = sumGini * inv;

  return {
    objectives: {
      share: sumShare * inv,
      happiness: sumHappy * inv,
      wealth: sumWealth * inv,
      equality: clamp(1 - meanGini, 0, 1),
    },
    details: {
      meanShare: sumMeanShare * inv,
      gini: meanGini,
      survivalRate: survCount * inv,
      winRate: winCount * inv,
    },
  };
}

// ============================================================================
// 4. MORRIS SCREENING ON INSELKRONIK
// ============================================================================

export function runMorrisScreening(island, baseFactions, opts = {}, onProgress = null) {
  const presetKey = opts.preset === "deep" ? "deep" : "fast";
  const preset = SENSITIVITY_PRESETS[presetKey].morris;

  const trajectoriesCount = clamp(Math.floor(Number(opts.trajectories ?? preset.trajectories)), 1, 24);
  const levels = clamp(Math.floor(Number(opts.levels ?? preset.levels)), 2, 10);
  const seedsPerPoint = clamp(Math.floor(Number(opts.seedsPerPoint ?? preset.seedsPerPoint)), 1, 16);
  const ticks = clamp(Math.floor(Number(opts.ticks ?? preset.ticks)), 100, TICKS_PER_RUN);
  const margin = clamp(Number(opts.margin ?? preset.margin), 0.0, 0.2);
  const baseSeed = ((Number(opts.baseSeed ?? 2026) | 0) >>> 0) || 1;
  const replaceSlot = clamp(Math.floor(Number(opts.replaceSlot ?? 0)), 0, 3);

  const evalCfg = { seedsPerPoint, ticks, baseSeed, replaceSlot };
  const trajRng = createRng((baseSeed ^ 0x4d6f7272) >>> 0); // "Morr"

  const totalPoints = trajectoriesCount * (AXIS_NAMES.length + 1);
  let donePoints = 0;
  const evaluatedTrajectories = [];

  for (let r = 0; r < trajectoriesCount; r++) {
    const { points, steps } = generateMorrisTrajectory(trajRng, AXIS_NAMES.length, levels, margin);
    const pointObjs = new Array(points.length);
    for (let p = 0; p < points.length; p++) {
      pointObjs[p] = evaluateCandidateCRN(island, baseFactions, points[p], evalCfg).objectives;
      donePoints++;
      if (onProgress) onProgress({ done: donePoints, total: totalPoints, phase: "morris" });
    }
    const trSteps = steps.map((st) => ({
      axisIndex: st.axisIndex,
      delta: st.delta,
      yFrom: pointObjs[st.fromIdx],
      yTo: pointObjs[st.toIdx],
    }));
    evaluatedTrajectories.push(trSteps);
  }

  const stats = computeMorrisStats(evaluatedTrajectories, AXIS_NAMES, OBJECTIVE_KEYS);

  return {
    method: "morris",
    config: {
      preset: presetKey,
      trajectories: trajectoriesCount,
      levels,
      seedsPerPoint,
      ticks,
      years: ticks * YEARS_PER_TICK,
      margin,
      baseSeed,
      replaceSlot,
      totalEvaluations: totalPoints,
      totalSimRuns: totalPoints * seedsPerPoint,
    },
    objectives: stats.byObjective,
  };
}

// ============================================================================
// 5. SOBOL-JANSEN GLOBAL VARIANCE DECOMPOSITION ON INSELKRONIK
// ============================================================================

export function runSobolAnalysis(island, baseFactions, opts = {}, onProgress = null) {
  const presetKey = opts.preset === "deep" ? "deep" : "fast";
  const preset = SENSITIVITY_PRESETS[presetKey].sobol;

  const nSamples = clamp(Math.floor(Number(opts.nSamples ?? preset.nSamples)), 2, 64);
  const seedsPerPoint = clamp(Math.floor(Number(opts.seedsPerPoint ?? preset.seedsPerPoint)), 1, 16);
  const ticks = clamp(Math.floor(Number(opts.ticks ?? preset.ticks)), 100, TICKS_PER_RUN);
  const margin = clamp(Number(opts.margin ?? preset.margin), 0.0, 0.2);
  const baseSeed = ((Number(opts.baseSeed ?? 2026) | 0) >>> 0) || 1;
  const replaceSlot = clamp(Math.floor(Number(opts.replaceSlot ?? 0)), 0, 3);
  const haltonOffset = Math.max(1, Math.floor(Number(opts.haltonOffset ?? 7)));

  const D = AXIS_NAMES.length;
  const evalCfg = { seedsPerPoint, ticks, baseSeed, replaceSlot };

  // Build Halton QMC matrices A and B in [margin, 1 - margin]^(N x 7) using 14 distinct primes
  const matA = new Array(nSamples);
  const matB = new Array(nSamples);
  for (let j = 0; j < nSamples; j++) {
    const pt14 = haltonPointND(haltonOffset + j, 2 * D, margin);
    matA[j] = pt14.slice(0, D);
    matB[j] = pt14.slice(D, 2 * D);
  }

  const totalPoints = nSamples * (D + 2);
  let donePoints = 0;

  const evalPoint = (vec) => {
    const res = evaluateCandidateCRN(island, baseFactions, vec, evalCfg).objectives;
    donePoints++;
    if (onProgress) onProgress({ done: donePoints, total: totalPoints, phase: "sobol" });
    return res;
  };

  // Allocate storage per objective
  const yA = {};
  const yB = {};
  const yAB = {};
  for (const key of OBJECTIVE_KEYS) {
    yA[key] = new Float64Array(nSamples);
    yB[key] = new Float64Array(nSamples);
    yAB[key] = Array.from({ length: D }, () => new Float64Array(nSamples));
  }

  // Evaluate A and B
  for (let j = 0; j < nSamples; j++) {
    const rA = evalPoint(matA[j]);
    const rB = evalPoint(matB[j]);
    for (const key of OBJECTIVE_KEYS) {
      yA[key][j] = rA[key];
      yB[key][j] = rB[key];
    }
  }

  // Evaluate A_B^(i) (column i taken from B, all others from A)
  for (let i = 0; i < D; i++) {
    for (let j = 0; j < nSamples; j++) {
      const vec = matA[j].slice();
      vec[i] = matB[j][i];
      const rAB = evalPoint(vec);
      for (const key of OBJECTIVE_KEYS) {
        yAB[key][i][j] = rAB[key];
      }
    }
  }

  const objectives = {};
  for (const key of OBJECTIVE_KEYS) {
    objectives[key] = computeSobolJansen(yA[key], yB[key], yAB[key], AXIS_NAMES);
  }

  return {
    method: "sobol_jansen",
    config: {
      preset: presetKey,
      nSamples,
      seedsPerPoint,
      ticks,
      years: ticks * YEARS_PER_TICK,
      margin,
      baseSeed,
      replaceSlot,
      totalEvaluations: totalPoints,
      totalSimRuns: totalPoints * seedsPerPoint,
    },
    objectives,
  };
}

// ============================================================================
// 6. LOCAL GRADIENT + DRIFT & SHOCK RESILIENCE AUDIT
// ============================================================================

export function runResilienceAudit(island, baseFactions, opts = {}, onProgress = null) {
  const presetKey = opts.preset === "deep" ? "deep" : "fast";
  const preset = SENSITIVITY_PRESETS[presetKey].resilience;

  const nDrift = clamp(Math.floor(Number(opts.nDrift ?? preset.nDrift)), 2, 32);
  const driftDelta = clamp(Number(opts.driftDelta ?? preset.driftDelta), 0.01, 0.25);
  const gradStep = clamp(Number(opts.gradStep ?? preset.gradStep), 0.01, 0.2);
  const seedsPerPoint = clamp(Math.floor(Number(opts.seedsPerPoint ?? preset.seedsPerPoint)), 1, 16);
  const ticks = clamp(Math.floor(Number(opts.ticks ?? preset.ticks)), 100, TICKS_PER_RUN);
  const baseSeed = ((Number(opts.baseSeed ?? 2026) | 0) >>> 0) || 1;
  const includeGradient = opts.includeGradient ?? preset.includeGradient;
  const includeHostile = opts.includeHostile ?? preset.includeHostile;
  const includeGeoStress = opts.includeGeoStress ?? preset.includeGeoStress;
  const stressTopology = opts.stressTopology ?? preset.stressTopology;

  // Build target list: default 4 classic presets + optional customVector
  let targets;
  if (Array.isArray(opts.targets) && opts.targets.length > 0) {
    targets = opts.targets.map((t, idx) => ({
      id: t.id ?? ("target_" + idx),
      label: t.label ?? t.id ?? ("Target " + idx),
      presetIndex: t.presetIndex ?? null,
      replaceSlot: t.replaceSlot ?? (t.presetIndex != null ? t.presetIndex : 0),
      vector: vecToArr(t.vector),
    }));
  } else {
    targets = baseFactions.map((f, idx) => ({
      id: f.id || ("preset_" + idx),
      label: f.name_en || f.id || ("Preset " + idx),
      presetIndex: idx,
      replaceSlot: idx,
      vector: vecToArr(f.vector),
    }));
    if (opts.customVector) {
      targets.push({
        id: opts.customId || "custom",
        label: opts.customLabel || "Custom Vector",
        presetIndex: null,
        replaceSlot: clamp(Math.floor(Number(opts.replaceSlot ?? 0)), 0, 3),
        vector: vecToArr(opts.customVector),
      });
    }
  }

  // Optional geography stress island
  let stressIsland = null;
  let stressBaseFactions = null;
  if (includeGeoStress) {
    stressIsland = opts.stressIsland || generateIsland((baseSeed ^ 0x67656f31) >>> 0, stressTopology);
    stressBaseFactions = baseFactions.map((f, idx) => ({
      ...f,
      startProvince: stressIsland.startCapitals[idx],
    }));
  }

  const D = AXIS_NAMES.length;
  const perTargetPts = 1 + (includeGradient ? 2 * D : 0) + nDrift + (includeHostile ? 1 : 0) + (includeGeoStress ? 1 : 0);
  const totalPoints = targets.length * perTargetPts;
  let donePoints = 0;

  const bump = (phase) => {
    donePoints++;
    if (onProgress) onProgress({ done: donePoints, total: totalPoints, phase });
  };

  const hostileVec = vecToArr(opts.hostileVector || HOSTILE_NEIGHBOR_VECTOR);
  const hostileOpponents = [hostileVec, hostileVec, hostileVec, hostileVec];

  const results = [];

  for (let tIdx = 0; tIdx < targets.length; tIdx++) {
    const target = targets[tIdx];
    const baseCfg = {
      seedsPerPoint,
      ticks,
      baseSeed,
      replaceSlot: target.replaceSlot,
    };

    // 0) Baseline evaluation
    const baseline = evaluateCandidateCRN(island, baseFactions, target.vector, baseCfg);
    bump("baseline");

    // (a) Local central-difference gradient (dY / dx_i)
    let gradient = null;
    if (includeGradient) {
      const byObjective = {};
      for (const key of OBJECTIVE_KEYS) byObjective[key] = [];

      for (let d = 0; d < D; d++) {
        const vPlus = target.vector.slice();
        const vMinus = target.vector.slice();
        vPlus[d] = clamp(target.vector[d] + gradStep, 0, 1);
        vMinus[d] = clamp(target.vector[d] - gradStep, 0, 1);
        const span = vPlus[d] - vMinus[d];

        const rPlus = evaluateCandidateCRN(island, baseFactions, vPlus, baseCfg).objectives;
        bump("gradient");
        const rMinus = evaluateCandidateCRN(island, baseFactions, vMinus, baseCfg).objectives;
        bump("gradient");

        for (const key of OBJECTIVE_KEYS) {
          const slope = span > 1e-9 ? (rPlus[key] - rMinus[key]) / span : 0;
          byObjective[key].push({
            axis: AXIS_NAMES[d],
            axisIndex: d,
            slope,
            absSlope: Math.abs(slope),
            yPlus: rPlus[key],
            yMinus: rMinus[key],
          });
        }
      }

      const levers = {};
      for (const key of OBJECTIVE_KEYS) {
        const arr = byObjective[key];
        let bestPos = arr[0];
        let bestNeg = arr[0];
        for (let d = 1; d < arr.length; d++) {
          if (arr[d].slope > bestPos.slope) bestPos = arr[d];
          if (arr[d].slope < bestNeg.slope) bestNeg = arr[d];
        }
        levers[key] = {
          topPositive: { axis: bestPos.axis, slope: bestPos.slope },
          topNegative: { axis: bestNeg.axis, slope: bestNeg.slope },
        };
      }

      gradient = { step: gradStep, byObjective, levers };
    }

    // (b) Rule-drift perturbations (+-driftDelta in [0, 1]^7)
    const driftRng = createRng((baseSeed ^ (0x52657369 + tIdx * 7919)) >>> 0);
    const driftSamples = [];
    for (let s = 0; s < nDrift; s++) {
      const pert = target.vector.slice();
      for (let d = 0; d < D; d++) {
        const u = (driftRng.next() * 2 - 1) * driftDelta;
        pert[d] = clamp(pert[d] + u, 0, 1);
      }
      const r = evaluateCandidateCRN(island, baseFactions, pert, baseCfg);
      driftSamples.push(r.objectives);
      bump("drift");
    }

    const driftMetrics = {};
    const worstCount = Math.max(1, Math.ceil(nDrift * 0.1));
    let retentionSum = 0;

    for (const key of OBJECTIVE_KEYS) {
      const vals = driftSamples.map((o) => o[key]).sort((a, b) => a - b);
      let sum = 0;
      for (let i = 0; i < vals.length; i++) sum += vals[i];
      const mean = sum / vals.length;
      const min = vals[0];
      let worstSum = 0;
      for (let i = 0; i < worstCount; i++) worstSum += vals[i];
      const worst10 = worstSum / worstCount;
      const baseVal = baseline.objectives[key];
      const dropVsBaseline = baseVal - worst10;
      const retention = baseVal > 1e-6 ? clamp(worst10 / baseVal, 0, 1.2) : 1;
      retentionSum += clamp(retention, 0, 1);

      driftMetrics[key] = {
        baseline: baseVal,
        mean,
        min,
        worst10,
        dropVsBaseline,
        retention,
      };
    }
    const driftRobustnessScore = clamp(retentionSum / OBJECTIVE_KEYS.length, 0, 1);

    // (c) Hostile 1-vs-3 neighbor stress
    let hostileStress = null;
    if (includeHostile) {
      const hostileRes = evaluateCandidateCRN(island, baseFactions, target.vector, {
        ...baseCfg,
        opponentVectors: hostileOpponents,
      });
      bump("hostile");
      const shareRetention = baseline.objectives.share > 1e-6
        ? clamp(hostileRes.objectives.share / baseline.objectives.share, 0, 1.5)
        : 0;
      const hostileScore = clamp(
        0.5 * hostileRes.details.survivalRate + 0.5 * Math.min(1, shareRetention),
        0,
        1
      );
      hostileStress = {
        objectives: hostileRes.objectives,
        details: hostileRes.details,
        shareRetention,
        hostileRobustnessScore: hostileScore,
      };
    }

    // (d) Geography stress (alternative topology)
    let geographyStress = null;
    if (includeGeoStress && stressIsland) {
      const geoRes = evaluateCandidateCRN(stressIsland, stressBaseFactions, target.vector, baseCfg);
      bump("geography");
      let geoRetSum = 0;
      for (const key of OBJECTIVE_KEYS) {
        const bv = baseline.objectives[key];
        const gv = geoRes.objectives[key];
        geoRetSum += bv > 1e-6 ? clamp(gv / bv, 0, 1) : 1;
      }
      geographyStress = {
        topology: stressTopology,
        objectives: geoRes.objectives,
        details: geoRes.details,
        geoRobustnessScore: clamp(geoRetSum / OBJECTIVE_KEYS.length, 0, 1),
      };
    }

    // Composite resilience score in [0, 1]
    const parts = [driftRobustnessScore];
    if (hostileStress) parts.push(hostileStress.hostileRobustnessScore);
    if (geographyStress) parts.push(geographyStress.geoRobustnessScore);
    const resilienceScore = parts.reduce((a, b) => a + b, 0) / parts.length;

    results.push({
      id: target.id,
      label: target.label,
      presetIndex: target.presetIndex,
      vector: target.vector,
      vectorObj: arrToVecObj(target.vector),
      baseline,
      gradient,
      drift: {
        nDrift,
        driftDelta,
        metrics: driftMetrics,
        driftRobustnessScore,
      },
      hostileStress,
      geographyStress,
      resilienceScore,
    });
  }

  const ranking = results
    .slice()
    .sort((a, b) => b.resilienceScore - a.resilienceScore)
    .map((r, idx) => ({
      rank: idx + 1,
      id: r.id,
      label: r.label,
      resilienceScore: round4(r.resilienceScore),
      driftScore: round4(r.drift.driftRobustnessScore),
      hostileScore: r.hostileStress ? round4(r.hostileStress.hostileRobustnessScore) : null,
      geoScore: r.geographyStress ? round4(r.geographyStress.geoRobustnessScore) : null,
    }));

  return {
    method: "resilience_audit",
    config: {
      preset: presetKey,
      nDrift,
      driftDelta,
      gradStep,
      seedsPerPoint,
      ticks,
      years: ticks * YEARS_PER_TICK,
      baseSeed,
      includeGradient,
      includeHostile,
      includeGeoStress,
      stressTopology: includeGeoStress ? stressTopology : null,
      totalEvaluations: totalPoints,
      totalSimRuns: totalPoints * seedsPerPoint,
    },
    targets: results,
    ranking,
  };
}
