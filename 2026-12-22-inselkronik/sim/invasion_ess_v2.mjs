// Inselkronik Phase 14 (v2.6) — Invasion Ecology, Pairwise Invasion Plots (PIP) & ESS Audit
// Pure ES module (browser + Node). Zero external dependencies.
// Uses frozen sim/insel_core.mjs, sim/prng.mjs and sim/island_gen.mjs directly (zero core changes).
// Zero ideology-specific branches. Zero Eszett.

import { runSimulation, AXIS_NAMES, TICKS_PER_RUN } from "./insel_core.mjs";
import { generateIsland } from "./island_gen.mjs";

export { AXIS_NAMES };

const SEED_STRIDE = 1009;

export const INVASION_PRESETS = Object.freeze({
  fast: Object.freeze({
    matrix: Object.freeze({ blocks: 1, rotations: 4, ticks: 200, eps: 0.015 }),
    pip: Object.freeze({ gridSize: 7, blocks: 1, rotations: 2, ticks: 180, margin: 0.05, eps: 0.015 }),
    audit: Object.freeze({ delta: 0.10, blocks: 1, rotations: 4, ticks: 200, eps: 0.015 }),
  }),
  deep: Object.freeze({
    matrix: Object.freeze({ blocks: 2, rotations: 4, ticks: 400, eps: 0.015 }),
    pip: Object.freeze({ gridSize: 11, blocks: 1, rotations: 4, ticks: 320, margin: 0.04, eps: 0.015 }),
    audit: Object.freeze({ delta: 0.08, blocks: 2, rotations: 4, ticks: 360, eps: 0.015 }),
  }),
});

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function round4(v) {
  return Number.isFinite(v) ? Number(v.toFixed(4)) : 0;
}

export function vecToArr(v) {
  if (Array.isArray(v)) return v.slice(0, 7).map((x) => clamp(Number(x), 0, 1));
  return AXIS_NAMES.map((ax) => clamp(Number(v[ax] ?? 0.5), 0, 1));
}

export function arrToVecObj(arr) {
  const out = {};
  for (let i = 0; i < AXIS_NAMES.length; i++) {
    out[AXIS_NAMES[i]] = round4(clamp(arr[i], 0, 1));
  }
  return out;
}

function vectorsEqual(a, b, tol = 1e-12) {
  for (let i = 0; i < 7; i++) {
    if (Math.abs(a[i] - b[i]) > tol) return false;
  }
  return true;
}

// ============================================================================
// 1. CORE INVASION FITNESS EVALUATOR (1 INVADER vs 3 RESIDENTS, BALANCED CRN)
// ============================================================================

/**
 * Evaluate invasion fitness s_x(y) of 1 invader (vector y) against 3 identical
 * residents (vector x) using Common Random Numbers (CRN) and balanced quadrant
 * rotation.
 *
 * Relative invasion fitness:
 *   s_x(y) = mean(invaderAreaShare - meanResidentAreaShare)
 *
 * With rotations === 4, when y === x, s_x(x) === 0 to machine precision on ANY
 * island topology due to bit-exact ID-permutation invariance of insel_core.mjs.
 */
export function evaluateInvasionPair(island, baseFactions, residentVec, invaderVec, cfg = {}) {
  const x = vecToArr(residentVec);
  const y = vecToArr(invaderVec);
  const startProvs = baseFactions.map((f) => f.startProvince);

  const blocks = clamp(Math.floor(Number(cfg.blocks ?? 1)), 1, 8);
  const rotations = cfg.rotations === 2 ? 2 : 4;
  const ticks = clamp(Math.floor(Number(cfg.ticks ?? 200)), 80, TICKS_PER_RUN);
  const baseSeed = ((Number(cfg.baseSeed ?? 2026) | 0) >>> 0) || 1;
  const rotIndices = rotations === 4 ? [0, 1, 2, 3] : [0, 2];

  let sumFitness = 0;
  let sumInvShare = 0;
  let sumResShare = 0;
  let sumInvHappy = 0;
  let sumResHappy = 0;
  let sumInvWealth = 0;
  let sumResWealth = 0;
  let survCount = 0;
  let winCount = 0;
  let totalRuns = 0;

  for (let b = 0; b < blocks; b++) {
    const seed = (baseSeed + b * SEED_STRIDE) >>> 0;
    for (let r = 0; r < rotIndices.length; r++) {
      const invQuad = rotIndices[r];
      // Place invader in slot 0 at startProvs[invQuad], residents in slots 1..3
      const factions = [0, 1, 2, 3].map((idx) => ({
        id: idx,
        lineageId: idx,
        startProvince: startProvs[(idx + invQuad) % 4],
        vector: idx === 0 ? y : x,
      }));

      const res = runSimulation(island, {
        seed,
        factions,
        ticks,
        recordKeyframes: false,
      });

      const invLin = res.lineages[0];
      let resShareSum = 0;
      let resHappySum = 0;
      let resWealthSum = 0;
      let resAlive = 0;

      for (let i = 1; i < 4; i++) {
        const rl = res.lineages[i];
        resShareSum += rl.finalAreaShare;
        if (rl.survived) {
          resAlive++;
          resHappySum += rl.finalMedianHappy;
          resWealthSum += rl.finalMedianWealth;
        }
      }

      const invShare = invLin.finalAreaShare;
      const resShare = resShareSum / 3;
      const invHappy = invLin.survived ? invLin.finalMedianHappy : 0;
      const resHappy = resAlive > 0 ? resHappySum / resAlive : 0;
      const invWealth = invLin.survived ? invLin.finalMedianWealth : 0;
      const resWealth = resAlive > 0 ? resWealthSum / resAlive : 0;

      sumFitness += invShare - resShare;
      sumInvShare += invShare;
      sumResShare += resShare;
      sumInvHappy += invHappy;
      sumResHappy += resHappy;
      sumInvWealth += invWealth;
      sumResWealth += resWealth;
      if (invLin.survived) survCount++;
      if (res.areaWinnerLineage === 0) winCount++;
      totalRuns++;
    }
  }

  const inv = 1 / totalRuns;
  return {
    fitness: sumFitness * inv,
    invaderShare: sumInvShare * inv,
    residentShare: sumResShare * inv,
    happyDiff: (sumInvHappy - sumResHappy) * inv,
    wealthDiff: (sumInvWealth - sumResWealth) * inv,
    survivalRate: survCount * inv,
    winRate: winCount * inv,
    runs: totalRuns,
  };
}

// ============================================================================
// 2. PURE MATHEMATICAL CLASSIFIERS (MATRIX ECOLOGY & PIP SINGULAR POINTS)
// ============================================================================

/**
 * Analyze an N x N invasion fitness matrix S where S[res][inv] = s_res(inv).
 * Detects pairwise relations (dominance, coexistence, bistability, neutral),
 * ESS candidates, Condorcet winners, and intransitive 3-cycles (RPS).
 */
export function analyzeInvasionMatrix(matrix, labels, eps = 0.015) {
  const N = matrix.length;
  const pairs = [];
  const dominance = Array.from({ length: N }, () => new Array(N).fill(0));
  // dominance[a][b] = 1 means a strictly dominates b (a invades b AND b fails to invade a)

  let coexistenceCount = 0;
  let bistableCount = 0;
  let strictDominanceCount = 0;

  for (let i = 0; i < N; i++) {
    for (let j = i + 1; j < N; j++) {
      const sIJ = matrix[i][j]; // j invading i
      const sJI = matrix[j][i]; // i invading j
      let relation = "neutral";
      let dominant = null;

      if (sIJ > eps && sJI > eps) {
        relation = "coexistence";
        coexistenceCount++;
      } else if (sIJ < -eps && sJI < -eps) {
        relation = "bistability";
        bistableCount++;
      } else if (sIJ > eps && sJI < -eps) {
        relation = "dominance";
        dominant = j;
        dominance[j][i] = 1;
        strictDominanceCount++;
      } else if (sJI > eps && sIJ < -eps) {
        relation = "dominance";
        dominant = i;
        dominance[i][j] = 1;
        strictDominanceCount++;
      } else if (sIJ > eps && Math.abs(sJI) <= eps) {
        relation = "weak_dominance";
        dominant = j;
        dominance[j][i] = 1;
      } else if (sJI > eps && Math.abs(sIJ) <= eps) {
        relation = "weak_dominance";
        dominant = i;
        dominance[i][j] = 1;
      }

      pairs.push({
        i,
        j,
        labelI: labels[i],
        labelJ: labels[j],
        jInvadesI: round4(sIJ),
        iInvadesJ: round4(sJI),
        relation,
        dominantIndex: dominant,
        dominantLabel: dominant !== null ? labels[dominant] : null,
      });
    }
  }

  // Detect all directed 3-cycles (i beats j, j beats k, k beats i)
  const cycles = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      if (j === i || dominance[i][j] !== 1) continue;
      for (let k = 0; k < N; k++) {
        if (k === i || k === j) continue;
        if (dominance[j][k] === 1 && dominance[k][i] === 1) {
          // Canonicalize cycle so smallest index is first
          if (i < j && i < k) {
            cycles.push({
              indices: [i, j, k],
              labels: [labels[i], labels[j], labels[k]],
            });
          }
        }
      }
    }
  }

  // Per-strategy invasion summary
  const strategies = [];
  const essIndices = [];
  const condorcetIndices = [];

  for (let i = 0; i < N; i++) {
    let maxThreat = -Infinity;
    let maxThreatBy = null;
    let sumAsInvader = 0;
    let sumAsResidentThreat = 0;
    let invadedByCount = 0;
    let invadesCount = 0;
    let beatsCount = 0;

    for (let j = 0; j < N; j++) {
      if (i === j) continue;
      const threat = matrix[i][j]; // j invading i
      const attack = matrix[j][i]; // i invading j
      sumAsResidentThreat += threat;
      sumAsInvader += attack;
      if (threat > maxThreat) {
        maxThreat = threat;
        maxThreatBy = j;
      }
      if (threat > eps) invadedByCount++;
      if (attack > eps) invadesCount++;
      if (dominance[i][j] === 1) beatsCount++;
    }

    const isESS = invadedByCount === 0 && maxThreat <= eps;
    const isCondorcet = beatsCount === N - 1;
    if (isESS) essIndices.push(i);
    if (isCondorcet) condorcetIndices.push(i);

    strategies.push({
      index: i,
      label: labels[i],
      isESS,
      isCondorcet,
      invadedByCount,
      invadesCount,
      beatsCount,
      meanAttack: round4(N > 1 ? sumAsInvader / (N - 1) : 0),
      meanDefense: round4(N > 1 ? -sumAsResidentThreat / (N - 1) : 0),
      maxThreat: round4(Number.isFinite(maxThreat) ? maxThreat : 0),
      maxThreatByIndex: maxThreatBy,
      maxThreatByLabel: maxThreatBy !== null ? labels[maxThreatBy] : null,
    });
  }

  return {
    n: N,
    eps,
    pairs,
    cycles,
    hasIntransitiveCycle: cycles.length > 0,
    coexistenceCount,
    bistableCount,
    strictDominanceCount,
    essIndices,
    essLabels: essIndices.map((idx) => labels[idx]),
    condorcetIndices,
    condorcetLabels: condorcetIndices.map((idx) => labels[idx]),
    strategies,
  };
}

/**
 * Classify singular strategies on a 1D Pairwise Invasion Plot (PIP) grid.
 * gridValues: length G sorted ascending in [0, 1]
 * fitnessGrid: G x G matrix where fitnessGrid[resIdx][mutIdx] = s_res(mut)
 *
 * Returns selection gradient along the diagonal, singular points (CSS, EBP,
 * Repeller, Garden of Eden), and mutual invasibility area fraction.
 */
export function analyzePIP(gridValues, fitnessGrid, eps = 0.015) {
  const G = gridValues.length;
  const gradient = new Array(G).fill(0);
  const curvatureY = new Array(G).fill(0);

  for (let i = 0; i < G; i++) {
    if (i === 0 && G > 1) {
      const dx = gridValues[1] - gridValues[0];
      gradient[i] = dx > 0 ? (fitnessGrid[0][1] - fitnessGrid[0][0]) / dx : 0;
    } else if (i === G - 1 && G > 1) {
      const dx = gridValues[G - 1] - gridValues[G - 2];
      gradient[i] = dx > 0 ? (fitnessGrid[G - 1][G - 1] - fitnessGrid[G - 1][G - 2]) / dx : 0;
    } else if (G > 2) {
      const dx = gridValues[i + 1] - gridValues[i - 1];
      const h = (gridValues[i + 1] - gridValues[i - 1]) / 2;
      gradient[i] = dx > 0 ? (fitnessGrid[i][i + 1] - fitnessGrid[i][i - 1]) / dx : 0;
      curvatureY[i] = h > 0 ? (fitnessGrid[i][i + 1] - 2 * fitnessGrid[i][i] + fitnessGrid[i][i - 1]) / (h * h) : 0;
    }
  }

  // Find interior sign changes of the selection gradient g(x)
  const singularPoints = [];
  for (let i = 0; i < G - 1; i++) {
    const g0 = gradient[i];
    const g1 = gradient[i + 1];
    if ((g0 > 0 && g1 <= 0) || (g0 < 0 && g1 >= 0)) {
      const denom = g0 - g1;
      const t = Math.abs(denom) > 1e-12 ? clamp(g0 / denom, 0, 1) : 0.5;
      const xStar = gridValues[i] + t * (gridValues[i + 1] - gridValues[i]);
      const nearIdx = t < 0.5 ? i : i + 1;
      const convergenceStable = g0 > 0 && g1 <= 0;

      // Local ESS check around nearIdx: are neighboring mutants repelled?
      const leftFit = nearIdx > 0 ? fitnessGrid[nearIdx][nearIdx - 1] : 0;
      const rightFit = nearIdx < G - 1 ? fitnessGrid[nearIdx][nearIdx + 1] : 0;
      const isESS = leftFit <= eps && rightFit <= eps && (leftFit < -eps * 0.25 || rightFit < -eps * 0.25 || curvatureY[nearIdx] < 0);

      let kind;
      if (convergenceStable && isESS) {
        kind = "CSS";
      } else if (convergenceStable && !isESS) {
        kind = "EBP"; // Evolutionary Branching Point
      } else if (!convergenceStable && isESS) {
        kind = "GardenOfEden";
      } else {
        kind = "Repeller";
      }

      singularPoints.push({
        xStar: round4(xStar),
        gridIndex: nearIdx,
        convergenceStable,
        isESS,
        kind,
        leftMutantFitness: round4(leftFit),
        rightMutantFitness: round4(rightFit),
        curvatureY: round4(curvatureY[nearIdx]),
      });
    }
  }

  // Mutual invasibility & bistability fractions over off-diagonal pairs
  let totalPairs = 0;
  let mutualInvasiblePairs = 0;
  let bistablePairs = 0;
  const mutualGrid = Array.from({ length: G }, () => new Array(G).fill(0));

  for (let i = 0; i < G; i++) {
    for (let j = i + 1; j < G; j++) {
      totalPairs++;
      const sIJ = fitnessGrid[i][j];
      const sJI = fitnessGrid[j][i];
      if (sIJ > eps && sJI > eps) {
        mutualInvasiblePairs++;
        mutualGrid[i][j] = 1;
        mutualGrid[j][i] = 1;
      } else if (sIJ < -eps && sJI < -eps) {
        bistablePairs++;
        mutualGrid[i][j] = -1;
        mutualGrid[j][i] = -1;
      }
    }
  }

  // Boundary attractors when gradient never crosses zero
  let boundaryAttractor = null;
  if (singularPoints.length === 0 && G >= 2) {
    const posCount = gradient.filter((g) => g > 0).length;
    const negCount = gradient.filter((g) => g < 0).length;
    if (posCount > negCount) boundaryAttractor = "high";
    else if (negCount > posCount) boundaryAttractor = "low";
  }

  return {
    gridValues: gridValues.map(round4),
    gradient: gradient.map(round4),
    curvatureY: curvatureY.map(round4),
    singularPoints,
    boundaryAttractor,
    mutualInvasibleFraction: totalPairs > 0 ? round4(mutualInvasiblePairs / totalPairs) : 0,
    bistableFraction: totalPairs > 0 ? round4(bistablePairs / totalPairs) : 0,
    mutualGrid,
  };
}

// ============================================================================
// 3. 4x4 CLASSIC INVASION MATRIX RUNNER
// ============================================================================

export function runClassicInvasionMatrix(island, baseFactions, opts = {}, onProgress = null) {
  const presetKey = opts.preset === "deep" ? "deep" : "fast";
  const preset = INVASION_PRESETS[presetKey].matrix;

  const blocks = clamp(Math.floor(Number(opts.blocks ?? preset.blocks)), 1, 8);
  const rotations = opts.rotations === 2 ? 2 : preset.rotations;
  const ticks = clamp(Math.floor(Number(opts.ticks ?? preset.ticks)), 80, TICKS_PER_RUN);
  const eps = clamp(Number(opts.eps ?? preset.eps), 0.001, 0.1);
  const baseSeed = ((Number(opts.baseSeed ?? 2026) | 0) >>> 0) || 1;
  const evaluateDiagonal = Boolean(opts.evaluateDiagonal ?? false);

  const strategies = (opts.strategies || baseFactions).map((f, idx) => ({
    id: f.id || ("s" + idx),
    label: f.label || f.name || f.id || ("S" + idx),
    vector: vecToArr(f.vector),
  }));

  const N = strategies.length;
  const matrix = Array.from({ length: N }, () => new Array(N).fill(0));
  const details = Array.from({ length: N }, () => new Array(N).fill(null));
  const totalSteps = evaluateDiagonal ? N * N : N * (N - 1);
  let doneSteps = 0;

  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      if (i === j && !evaluateDiagonal) {
        matrix[i][j] = 0;
        details[i][j] = {
          fitness: 0,
          invaderShare: 0.25,
          residentShare: 0.25,
          happyDiff: 0,
          wealthDiff: 0,
          survivalRate: 1,
          winRate: 0.25,
          runs: 0,
          exactDiagonal: true,
        };
        continue;
      }

      const ev = evaluateInvasionPair(
        island,
        baseFactions,
        strategies[i].vector,
        strategies[j].vector,
        { blocks, rotations, ticks, baseSeed }
      );
      matrix[i][j] = ev.fitness;
      details[i][j] = ev;
      doneSteps++;
      if (onProgress) onProgress(doneSteps / totalSteps);
    }
  }

  const analysis = analyzeInvasionMatrix(
    matrix,
    strategies.map((s) => s.id),
    eps
  );

  return {
    kind: "classic_invasion_matrix",
    preset: presetKey,
    topology: island.topology || "continent",
    config: { blocks, rotations, ticks, eps, baseSeed, evaluateDiagonal },
    strategies,
    matrix: matrix.map((row) => row.map(round4)),
    details,
    analysis,
  };
}

// ============================================================================
// 4. PAIRWISE INVASION PLOT (PIP) RUNNER ALONG ONE RULE AXIS
// ============================================================================

export function runPairwiseInvasionPlot(island, baseFactions, opts = {}, onProgress = null) {
  const presetKey = opts.preset === "deep" ? "deep" : "fast";
  const preset = INVASION_PRESETS[presetKey].pip;

  const axisName = AXIS_NAMES.includes(opts.axis) ? opts.axis : "tax";
  const axisIndex = AXIS_NAMES.indexOf(axisName);
  const gridSize = clamp(Math.floor(Number(opts.gridSize ?? preset.gridSize)), 3, 15);
  const blocks = clamp(Math.floor(Number(opts.blocks ?? preset.blocks)), 1, 6);
  const rotations = opts.rotations === 4 ? 4 : opts.rotations === 2 ? 2 : preset.rotations;
  const ticks = clamp(Math.floor(Number(opts.ticks ?? preset.ticks)), 80, TICKS_PER_RUN);
  const margin = clamp(Number(opts.margin ?? preset.margin), 0.0, 0.2);
  const eps = clamp(Number(opts.eps ?? preset.eps), 0.001, 0.1);
  const baseSeed = ((Number(opts.baseSeed ?? 2026) | 0) >>> 0) || 1;
  const baseVector = opts.baseVector ? vecToArr(opts.baseVector) : [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];

  const gridValues = [];
  for (let i = 0; i < gridSize; i++) {
    const t = gridSize > 1 ? i / (gridSize - 1) : 0.5;
    gridValues.push(margin + t * (1 - 2 * margin));
  }

  const fitnessGrid = Array.from({ length: gridSize }, () => new Array(gridSize).fill(0));
  const winRateGrid = Array.from({ length: gridSize }, () => new Array(gridSize).fill(0.25));
  const totalSteps = gridSize * (gridSize - 1);
  let doneSteps = 0;

  for (let i = 0; i < gridSize; i++) {
    const resVec = baseVector.slice();
    resVec[axisIndex] = gridValues[i];
    for (let j = 0; j < gridSize; j++) {
      if (i === j) {
        fitnessGrid[i][j] = 0;
        winRateGrid[i][j] = 0.25;
        continue;
      }
      const mutVec = baseVector.slice();
      mutVec[axisIndex] = gridValues[j];
      const ev = evaluateInvasionPair(island, baseFactions, resVec, mutVec, {
        blocks,
        rotations,
        ticks,
        baseSeed,
      });
      fitnessGrid[i][j] = ev.fitness;
      winRateGrid[i][j] = ev.winRate;
      doneSteps++;
      if (onProgress) onProgress(doneSteps / totalSteps);
    }
  }

  const analysis = analyzePIP(gridValues, fitnessGrid, eps);

  return {
    kind: "pairwise_invasion_plot",
    preset: presetKey,
    topology: island.topology || "continent",
    axis: axisName,
    axisIndex,
    baseVector: arrToVecObj(baseVector),
    config: { gridSize, blocks, rotations, ticks, margin, eps, baseSeed },
    gridValues: gridValues.map(round4),
    fitnessGrid: fitnessGrid.map((row) => row.map(round4)),
    winRateGrid: winRateGrid.map((row) => row.map(round4)),
    analysis,
  };
}

// ============================================================================
// 5. 7D MUTANT-INVASION & ESS AUDIT FOR A CUSTOM VECTOR
// ============================================================================

export function runMutantInvasionAudit(island, baseFactions, targetVector, opts = {}, onProgress = null) {
  const presetKey = opts.preset === "deep" ? "deep" : "fast";
  const preset = INVASION_PRESETS[presetKey].audit;

  const u = vecToArr(targetVector);
  const delta = clamp(Number(opts.delta ?? preset.delta), 0.02, 0.25);
  const blocks = clamp(Math.floor(Number(opts.blocks ?? preset.blocks)), 1, 6);
  const rotations = opts.rotations === 2 ? 2 : preset.rotations;
  const ticks = clamp(Math.floor(Number(opts.ticks ?? preset.ticks)), 80, TICKS_PER_RUN);
  const eps = clamp(Number(opts.eps ?? preset.eps), 0.001, 0.1);
  const baseSeed = ((Number(opts.baseSeed ?? 2026) | 0) >>> 0) || 1;
  const includeClassics = opts.includeClassics !== false;

  const classicList = includeClassics
    ? baseFactions.map((f, idx) => ({ id: f.id || ("c" + idx), vector: vecToArr(f.vector) }))
    : [];

  // 14 axial mutants + up to 4 classics invading u + u invading up to 4 classics
  const totalSteps = AXIS_NAMES.length * 2 + classicList.length * 2;
  let doneSteps = 0;

  const axialResults = [];
  let repelledAxial = 0;
  let totalAxialMutants = 0;
  let strongestInvader = { source: null, label: null, fitness: -Infinity, deltaVector: null };

  for (let d = 0; d < AXIS_NAMES.length; d++) {
    const uMinus = u.slice();
    const uPlus = u.slice();
    uMinus[d] = clamp(u[d] - delta, 0, 1);
    uPlus[d] = clamp(u[d] + delta, 0, 1);

    const stepMinus = u[d] - uMinus[d];
    const stepPlus = uPlus[d] - u[d];

    const evMinus = stepMinus > 1e-9
      ? evaluateInvasionPair(island, baseFactions, u, uMinus, { blocks, rotations, ticks, baseSeed })
      : { fitness: 0, invaderShare: 0.25, residentShare: 0.25, survivalRate: 1, winRate: 0.25, runs: 0 };
    doneSteps++;
    if (onProgress) onProgress(doneSteps / totalSteps);

    const evPlus = stepPlus > 1e-9
      ? evaluateInvasionPair(island, baseFactions, u, uPlus, { blocks, rotations, ticks, baseSeed })
      : { fitness: 0, invaderShare: 0.25, residentShare: 0.25, survivalRate: 1, winRate: 0.25, runs: 0 };
    doneSteps++;
    if (onProgress) onProgress(doneSteps / totalSteps);

    const span = stepMinus + stepPlus;
    const gradient = span > 1e-9 ? (evPlus.fitness - evMinus.fitness) / span : 0;
    const curvature = (stepMinus > 1e-9 && stepPlus > 1e-9)
      ? (evPlus.fitness + evMinus.fitness) / (0.5 * (stepMinus * stepMinus + stepPlus * stepPlus))
      : 0;

    if (stepMinus > 1e-9) {
      totalAxialMutants++;
      if (evMinus.fitness <= eps) repelledAxial++;
      if (evMinus.fitness > strongestInvader.fitness) {
        strongestInvader = {
          source: "axial",
          axis: AXIS_NAMES[d],
          direction: -1,
          label: AXIS_NAMES[d] + " -",
          fitness: round4(evMinus.fitness),
          vector: arrToVecObj(uMinus),
        };
      }
    }
    if (stepPlus > 1e-9) {
      totalAxialMutants++;
      if (evPlus.fitness <= eps) repelledAxial++;
      if (evPlus.fitness > strongestInvader.fitness) {
        strongestInvader = {
          source: "axial",
          axis: AXIS_NAMES[d],
          direction: 1,
          label: AXIS_NAMES[d] + " +",
          fitness: round4(evPlus.fitness),
          vector: arrToVecObj(uPlus),
        };
      }
    }

    const locallyStable = evMinus.fitness <= eps && evPlus.fitness <= eps;
    axialResults.push({
      axis: AXIS_NAMES[d],
      axisIndex: d,
      value: round4(u[d]),
      minusFitness: round4(evMinus.fitness),
      plusFitness: round4(evPlus.fitness),
      gradient: round4(gradient),
      curvature: round4(curvature),
      locallyStable,
    });
  }

  const vsClassics = [];
  let repelledClassics = 0;

  for (const cl of classicList) {
    const same = vectorsEqual(u, cl.vector);
    const classicInvadesU = same
      ? { fitness: 0, winRate: 0.25, survivalRate: 1 }
      : evaluateInvasionPair(island, baseFactions, u, cl.vector, { blocks, rotations, ticks, baseSeed });
    doneSteps++;
    if (onProgress) onProgress(doneSteps / totalSteps);

    const uInvadesClassic = same
      ? { fitness: 0, winRate: 0.25, survivalRate: 1 }
      : evaluateInvasionPair(island, baseFactions, cl.vector, u, { blocks, rotations, ticks, baseSeed });
    doneSteps++;
    if (onProgress) onProgress(doneSteps / totalSteps);

    if (classicInvadesU.fitness <= eps) repelledClassics++;
    if (!same && classicInvadesU.fitness > strongestInvader.fitness) {
      strongestInvader = {
        source: "classic",
        classicId: cl.id,
        label: cl.id,
        fitness: round4(classicInvadesU.fitness),
        vector: arrToVecObj(cl.vector),
      };
    }

    let relation = "neutral";
    if (classicInvadesU.fitness > eps && uInvadesClassic.fitness > eps) relation = "coexistence";
    else if (classicInvadesU.fitness < -eps && uInvadesClassic.fitness < -eps) relation = "bistability";
    else if (uInvadesClassic.fitness > eps && classicInvadesU.fitness <= eps) relation = "u_dominates";
    else if (classicInvadesU.fitness > eps && uInvadesClassic.fitness <= eps) relation = "classic_dominates";

    vsClassics.push({
      id: cl.id,
      sameAsTarget: same,
      classicInvadesTarget: round4(classicInvadesU.fitness),
      targetInvadesClassic: round4(uInvadesClassic.fitness),
      relation,
    });
  }

  const totalTests = totalAxialMutants + classicList.length;
  const totalRepelled = repelledAxial + repelledClassics;
  const essScore = totalTests > 0 ? round4(totalRepelled / totalTests) : 1;
  const isLocallyESS = repelledAxial === totalAxialMutants;
  const isGloballyESSVsTested = totalRepelled === totalTests;

  return {
    kind: "mutant_invasion_audit",
    preset: presetKey,
    topology: island.topology || "continent",
    targetVector: arrToVecObj(u),
    config: { delta, blocks, rotations, ticks, eps, baseSeed },
    axialResults,
    vsClassics,
    summary: {
      essScore,
      repelledAxial,
      totalAxialMutants,
      repelledClassics,
      totalClassics: classicList.length,
      isLocallyESS,
      isGloballyESSVsTested,
      strongestInvader: strongestInvader.source ? strongestInvader : null,
    },
  };
}

// ============================================================================
// 6. FULL SUITE CONVENIENCE HELPER
// ============================================================================

export function runInvasionSuite(topology, baseFactions, opts = {}, onProgress = null) {
  const island = typeof topology === "string"
    ? generateIsland(topology, opts.islandSeed ?? 42)
    : topology;

  const matrix = runClassicInvasionMatrix(island, baseFactions, opts, (p) => {
    if (onProgress) onProgress(p * 0.35);
  });
  const pip = runPairwiseInvasionPlot(island, baseFactions, opts, (p) => {
    if (onProgress) onProgress(0.35 + p * 0.35);
  });
  const targetVec = opts.targetVector || baseFactions[0].vector;
  const audit = runMutantInvasionAudit(island, baseFactions, targetVec, opts, (p) => {
    if (onProgress) onProgress(0.70 + p * 0.30);
  });

  return {
    topology: island.topology || "continent",
    preset: opts.preset === "deep" ? "deep" : "fast",
    matrix,
    pip,
    audit,
  };
}
