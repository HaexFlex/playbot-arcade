// Inselkronik Phase 11 (v2.3) — 2D Institutional Phase Diagram & Tipping-Point Scanner
// Pure ES module (browser + Node). Uses frozen sim/insel_core.mjs directly (zero core changes).

import { runSimulation, AXIS_NAMES, TICKS_PER_RUN, YEARS_PER_TICK } from "./insel_core.mjs";

export const PHASE_SCOPES = ["single", "world"];
export const DEFAULT_GRID_SIZE = 7;
export const DEFAULT_SEEDS_PER_CELL = 2;
export const DEFAULT_TICKS = 600; // 3000 years (fast interactive default; 1000 = 5000 years also supported)

const SEED_STRIDE = 1009;

// Two-sided 95% Student-t critical values for df = 1..30 (fallback 1.96)
const T_CRIT_95 = [
  NaN,
  12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228,
  2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086,
  2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042,
];

export function tCrit95(df) {
  if (df <= 0) return 0;
  if (df < T_CRIT_95.length) return T_CRIT_95[df];
  return 1.96;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function vecToArr(v) {
  if (Array.isArray(v)) return v.slice(0, 7);
  return AXIS_NAMES.map((ax) => Number(v[ax] ?? 0.5));
}

export function summaryStats(values) {
  const n = values.length;
  if (n === 0) {
    return { n: 0, mean: 0, variance: 0, sd: 0, se: 0, ci95Lo: 0, ci95Hi: 0, min: 0, max: 0 };
  }
  let sum = 0;
  let min = values[0];
  let max = values[0];
  for (let i = 0; i < n; i++) {
    const v = values[i];
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const mean = sum / n;
  if (n === 1) {
    return { n: 1, mean, variance: 0, sd: 0, se: 0, ci95Lo: mean, ci95Hi: mean, min, max };
  }
  let sq = 0;
  for (let i = 0; i < n; i++) {
    const d = values[i] - mean;
    sq += d * d;
  }
  const variance = sq / (n - 1);
  const sd = Math.sqrt(variance);
  const se = sd / Math.sqrt(n);
  const half = tCrit95(n - 1) * se;
  return {
    n,
    mean,
    variance,
    sd,
    se,
    ci95Lo: mean - half,
    ci95Hi: mean + half,
    min,
    max,
  };
}

export function normalizePhaseConfig(raw = {}) {
  const axisX = AXIS_NAMES.includes(raw.axisX) ? raw.axisX : "tax";
  let axisY = AXIS_NAMES.includes(raw.axisY) ? raw.axisY : "cent";
  if (axisY === axisX) {
    axisY = AXIS_NAMES.find((a) => a !== axisX) || "cent";
  }
  const scope = PHASE_SCOPES.includes(raw.scope) ? raw.scope : "single";
  const targetLineage = clamp(Math.floor(Number(raw.targetLineage ?? 0)), 0, 3);
  const gridSize = clamp(Math.floor(Number(raw.gridSize ?? DEFAULT_GRID_SIZE)), 3, 13);
  const seedsPerCell = clamp(Math.floor(Number(raw.seedsPerCell ?? DEFAULT_SEEDS_PER_CELL)), 1, 16);
  const baseSeed = ((Number(raw.baseSeed ?? 2026) | 0) >>> 0) || 1;
  const ticks = clamp(Math.floor(Number(raw.ticks ?? DEFAULT_TICKS)), 100, TICKS_PER_RUN);
  const rangeMin = scope === "world" ? -0.5 : 0.0;
  const rangeMax = scope === "world" ? 0.5 : 1.0;

  return {
    axisX,
    axisY,
    axisXIdx: AXIS_NAMES.indexOf(axisX),
    axisYIdx: AXIS_NAMES.indexOf(axisY),
    scope,
    targetLineage,
    gridSize,
    seedsPerCell,
    baseSeed,
    ticks,
    years: ticks * YEARS_PER_TICK,
    rangeMin,
    rangeMax,
  };
}

export function buildCellFactions(baseFactions, cfg, xVal, yVal) {
  return baseFactions.map((f, idx) => {
    const vec = vecToArr(f.vector);
    const lin = f.lineageId ?? idx;
    if (cfg.scope === "world") {
      vec[cfg.axisXIdx] = clamp(vec[cfg.axisXIdx] + xVal, 0, 1);
      vec[cfg.axisYIdx] = clamp(vec[cfg.axisYIdx] + yVal, 0, 1);
    } else if (lin === cfg.targetLineage) {
      vec[cfg.axisXIdx] = clamp(xVal, 0, 1);
      vec[cfg.axisYIdx] = clamp(yVal, 0, 1);
    }
    return {
      id: f.id ?? idx,
      lineageId: lin,
      startProvince: f.startProvince,
      vector: vec,
    };
  });
}

export function evaluatePhasePoint(island, baseFactions, cfg, xVal, yVal, seedsCount = cfg.seedsPerCell) {
  const factions = buildCellFactions(baseFactions, cfg, xVal, yVal);
  const winCounts = [0, 0, 0, 0];
  const shareSums = [0, 0, 0, 0];
  const meanShareSums = [0, 0, 0, 0];
  const targetShares = [];
  const happySamples = [];
  const wealthSamples = [];
  const giniSamples = [];
  let collapseSum = 0;
  let schismSum = 0;
  let survivalSum = 0;

  for (let k = 0; k < seedsCount; k++) {
    const seed = (cfg.baseSeed + k * SEED_STRIDE) >>> 0;
    const res = runSimulation(island, {
      seed,
      factions,
      ticks: cfg.ticks,
      recordKeyframes: false,
    });
    const w = res.areaWinnerLineage;
    if (w >= 0 && w < 4) winCounts[w]++;

    let islandHappy = 0;
    let islandWealth = 0;
    let islandGini = 0;
    let wWeight = 0;
    let aliveCnt = 0;

    for (let L = 0; L < 4; L++) {
      const lin = res.lineages[L];
      shareSums[L] += lin.finalAreaShare;
      meanShareSums[L] += lin.meanAreaShare;
      if (lin.survived) aliveCnt++;
      const wt = Math.max(0, lin.finalAreaShare);
      if (wt > 0) {
        islandHappy += lin.finalMedianHappy * wt;
        islandWealth += lin.finalMedianWealth * wt;
        islandGini += lin.finalGini * wt;
        wWeight += wt;
      }
    }
    if (wWeight > 0) {
      islandHappy /= wWeight;
      islandWealth /= wWeight;
      islandGini /= wWeight;
    }

    targetShares.push(res.lineages[cfg.targetLineage].finalAreaShare);
    happySamples.push(islandHappy);
    wealthSamples.push(islandWealth);
    giniSamples.push(islandGini);
    collapseSum += res.hegemonyCollapses;
    schismSum += res.totalSchisms;
    survivalSum += aliveCnt;
  }

  const winRates = winCounts.map((c) => c / seedsCount);
  const meanShares = shareSums.map((s) => s / seedsCount);
  const timeMeanShares = meanShareSums.map((s) => s / seedsCount);

  // Winner = plurality of wins; tie-break by highest meanShares, then lowest lineageId
  let winner = 0;
  for (let L = 1; L < 4; L++) {
    if (
      winCounts[L] > winCounts[winner] ||
      (winCounts[L] === winCounts[winner] && meanShares[L] > meanShares[winner] + 1e-12)
    ) {
      winner = L;
    }
  }

  // Shannon entropy of winRates (bits, 0..2)
  let regimeEntropy = 0;
  for (let L = 0; L < 4; L++) {
    const p = winRates[L];
    if (p > 0) regimeEntropy -= p * Math.log2(p);
  }

  const targetStats = summaryStats(targetShares);
  const happyStats = summaryStats(happySamples);
  const wealthStats = summaryStats(wealthSamples);
  const giniStats = summaryStats(giniSamples);

  return {
    xVal,
    yVal,
    winner,
    winnerShare: winRates[winner],
    winRates,
    meanShares,
    timeMeanShares,
    targetShare: targetStats.mean,
    targetShareStats: targetStats,
    targetMeanShare: timeMeanShares[cfg.targetLineage],
    susceptibility: targetStats.variance,
    regimeEntropy,
    meanHappy: happyStats.mean,
    happyStats,
    meanWealth: wealthStats.mean,
    wealthStats,
    meanGini: giniStats.mean,
    meanCollapses: collapseSum / seedsCount,
    meanSchisms: schismSum / seedsCount,
    meanSurvivors: survivalSum / seedsCount,
  };
}

function finalizePhaseGrid(island, baseFactions, cfg, cells) {
  const G = cfg.gridSize;
  const dx = (cfg.rangeMax - cfg.rangeMin) / (G - 1);
  const dy = dx;

  // 2D central-difference gradient |∇φ| of targetShare and happy
  const gradMag = new Float64Array(G * G);
  const gradHappy = new Float64Array(G * G);
  let maxGrad = 0;
  let maxSusceptibility = 0;

  for (let iy = 0; iy < G; iy++) {
    for (let ix = 0; ix < G; ix++) {
      const idx = iy * G + ix;
      const xL = ix > 0 ? ix - 1 : ix;
      const xR = ix < G - 1 ? ix + 1 : ix;
      const yD = iy > 0 ? iy - 1 : iy;
      const yU = iy < G - 1 ? iy + 1 : iy;

      const spanX = (xR - xL) * dx;
      const spanY = (yU - yD) * dy;

      const dPhiDx = spanX > 0 ? (cells[iy * G + xR].targetShare - cells[iy * G + xL].targetShare) / spanX : 0;
      const dPhiDy = spanY > 0 ? (cells[yU * G + ix].targetShare - cells[yD * G + ix].targetShare) / spanY : 0;
      const gm = Math.sqrt(dPhiDx * dPhiDx + dPhiDy * dPhiDy);
      gradMag[idx] = gm;
      cells[idx].gradMag = gm;
      if (gm > maxGrad) maxGrad = gm;

      const dHDx = spanX > 0 ? (cells[iy * G + xR].meanHappy - cells[iy * G + xL].meanHappy) / spanX : 0;
      const dHDy = spanY > 0 ? (cells[yU * G + ix].meanHappy - cells[yD * G + ix].meanHappy) / spanY : 0;
      gradHappy[idx] = Math.sqrt(dHDx * dHDx + dHDy * dHDy);
      cells[idx].gradHappy = gradHappy[idx];

      if (cells[idx].susceptibility > maxSusceptibility) {
        maxSusceptibility = cells[idx].susceptibility;
      }
    }
  }

  // Phase-boundary edges (adjacent cells with different winner)
  const boundaries = [];
  for (let iy = 0; iy < G; iy++) {
    for (let ix = 0; ix < G; ix++) {
      const a = cells[iy * G + ix];
      if (ix + 1 < G) {
        const b = cells[iy * G + (ix + 1)];
        if (a.winner !== b.winner) {
          boundaries.push({
            orientation: "vertical",
            ixA: ix, iyA: iy, ixB: ix + 1, iyB: iy,
            mx: (a.xVal + b.xVal) * 0.5,
            my: a.yVal,
            fromWinner: a.winner,
            toWinner: b.winner,
            deltaTarget: Math.abs(b.targetShare - a.targetShare),
            deltaHappy: Math.abs(b.meanHappy - a.meanHappy),
            meanSusceptibility: 0.5 * (a.susceptibility + b.susceptibility),
          });
        }
      }
      if (iy + 1 < G) {
        const b = cells[(iy + 1) * G + ix];
        if (a.winner !== b.winner) {
          boundaries.push({
            orientation: "horizontal",
            ixA: ix, iyA: iy, ixB: ix, iyB: iy + 1,
            mx: a.xVal,
            my: (a.yVal + b.yVal) * 0.5,
            fromWinner: a.winner,
            toWinner: b.winner,
            deltaTarget: Math.abs(b.targetShare - a.targetShare),
            deltaHappy: Math.abs(b.meanHappy - a.meanHappy),
            meanSusceptibility: 0.5 * (a.susceptibility + b.susceptibility),
          });
        }
      }
    }
  }

  // Regime area summary
  const regimeCounts = [0, 0, 0, 0];
  let totalTargetShare = 0;
  let totalHappy = 0;
  let totalEntropy = 0;
  for (let i = 0; i < cells.length; i++) {
    regimeCounts[cells[i].winner]++;
    totalTargetShare += cells[i].targetShare;
    totalHappy += cells[i].meanHappy;
    totalEntropy += cells[i].regimeEntropy;
  }
  const nCells = cells.length;
  const regimeFractions = regimeCounts.map((c) => c / nCells);
  const distinctRegimes = regimeCounts.filter((c) => c > 0).length;

  // Rank tipping points: prefer phase boundaries with high deltaTarget + local gradient + susceptibility
  // If no winner flips exist, fall back to steepest gradient cells
  const candidates = [];
  if (boundaries.length > 0) {
    for (const b of boundaries) {
      const a = cells[b.iyA * G + b.ixA];
      const c = cells[b.iyB * G + b.ixB];
      const localGrad = 0.5 * (a.gradMag + c.gradMag);
      const score = b.deltaTarget * 2.0 + localGrad * 0.35 + Math.sqrt(b.meanSusceptibility) * 0.8;
      candidates.push({
        kind: "regime_flip",
        xVal: b.mx,
        yVal: b.my,
        fromWinner: b.fromWinner,
        toWinner: b.toWinner,
        deltaTarget: b.deltaTarget,
        gradMag: localGrad,
        susceptibility: b.meanSusceptibility,
        score,
        p0: { x: a.xVal, y: a.yVal },
        p1: { x: c.xVal, y: c.yVal },
      });
    }
  } else {
    for (const cell of cells) {
      const score = cell.gradMag + Math.sqrt(cell.susceptibility) * 0.8;
      candidates.push({
        kind: "steep_gradient",
        xVal: cell.xVal,
        yVal: cell.yVal,
        fromWinner: cell.winner,
        toWinner: cell.winner,
        deltaTarget: 0,
        gradMag: cell.gradMag,
        susceptibility: cell.susceptibility,
        score,
        p0: { x: clamp(cell.xVal - dx, cfg.rangeMin, cfg.rangeMax), y: cell.yVal },
        p1: { x: clamp(cell.xVal + dx, cfg.rangeMin, cfg.rangeMax), y: cell.yVal },
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score);

  // Deduplicate nearby tipping points (min distance 1.1 * dx) so top 5 cover distinct regions
  const tippingPoints = [];
  const minSepSq = (dx * 1.1) * (dx * 1.1);
  for (const cand of candidates) {
    let tooClose = false;
    for (const kept of tippingPoints) {
      const ddx = cand.xVal - kept.xVal;
      const ddy = cand.yVal - kept.yVal;
      if (ddx * ddx + ddy * ddy < minSepSq) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) {
      tippingPoints.push(cand);
      if (tippingPoints.length >= 5) break;
    }
  }

  // Baseline preset coordinates in (axisX, axisY)
  let baselinePoint = { x: 0, y: 0 };
  if (cfg.scope === "single") {
    const tf = baseFactions.find((f, i) => (f.lineageId ?? i) === cfg.targetLineage) || baseFactions[0];
    const v = vecToArr(tf.vector);
    baselinePoint = { x: v[cfg.axisXIdx], y: v[cfg.axisYIdx] };
  }

  // Suggested default transect across the sharpest tipping point (or horizontal through baseline)
  let suggestedTransect = {
    p0: { x: cfg.rangeMin, y: baselinePoint.y },
    p1: { x: cfg.rangeMax, y: baselinePoint.y },
  };
  if (tippingPoints.length > 0) {
    const tp = tippingPoints[0];
    const dirX = tp.p1.x - tp.p0.x;
    const dirY = tp.p1.y - tp.p0.y;
    if (Math.abs(dirX) >= Math.abs(dirY)) {
      suggestedTransect = {
        p0: { x: cfg.rangeMin, y: tp.yVal },
        p1: { x: cfg.rangeMax, y: tp.yVal },
      };
    } else {
      suggestedTransect = {
        p0: { x: tp.xVal, y: cfg.rangeMin },
        p1: { x: tp.xVal, y: cfg.rangeMax },
      };
    }
  }

  return {
    config: cfg,
    topology: island.topology,
    gridSize: G,
    cells,
    boundaries,
    boundaryCount: boundaries.length,
    tippingPoints,
    regimeCounts,
    regimeFractions,
    distinctRegimes,
    maxGrad,
    maxSusceptibility,
    meanTargetShare: totalTargetShare / nCells,
    meanHappy: totalHappy / nCells,
    meanEntropy: totalEntropy / nCells,
    baselinePoint,
    suggestedTransect,
  };
}

export function createPhaseGridRunner(island, baseFactions, rawConfig = {}) {
  const cfg = normalizePhaseConfig(rawConfig);
  const G = cfg.gridSize;
  const total = G * G;
  const cells = new Array(total);
  let cursor = 0;

  return {
    config: cfg,
    total,
    step() {
      if (cursor >= total) {
        return { done: true, completed: total, total, cell: null };
      }
      const iy = Math.floor(cursor / G);
      const ix = cursor % G;
      const xVal = cfg.rangeMin + (ix / (G - 1)) * (cfg.rangeMax - cfg.rangeMin);
      const yVal = cfg.rangeMin + (iy / (G - 1)) * (cfg.rangeMax - cfg.rangeMin);
      const pt = evaluatePhasePoint(island, baseFactions, cfg, xVal, yVal, cfg.seedsPerCell);
      const cell = { ix, iy, ...pt };
      cells[cursor] = cell;
      cursor++;
      return { done: cursor >= total, completed: cursor, total, cell };
    },
    finalize() {
      if (cursor < total) {
        while (cursor < total) this.step();
      }
      return finalizePhaseGrid(island, baseFactions, cfg, cells);
    },
  };
}

export function runPhaseGrid(island, baseFactions, rawConfig = {}) {
  const runner = createPhaseGridRunner(island, baseFactions, rawConfig);
  while (!runner.step().done) {}
  return runner.finalize();
}

function finalizeTransect(cfg, p0, p1, seeds, points) {
  const n = points.length;
  const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y);

  let maxSlope = -1;
  let maxSlopeIdx = 0;
  const flips = [];

  for (let i = 0; i < n - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const ds = Math.max(1e-9, b.s - a.s);
    const dPhi = b.targetShare - a.targetShare;
    const slope = Math.abs(dPhi) / ds;
    if (slope > maxSlope) {
      maxSlope = slope;
      maxSlopeIdx = i;
    }
    if (a.winner !== b.winner) {
      flips.push({
        indexA: i,
        indexB: i + 1,
        sMid: 0.5 * (a.s + b.s),
        xMid: 0.5 * (a.xVal + b.xVal),
        yMid: 0.5 * (a.yVal + b.yVal),
        fromWinner: a.winner,
        toWinner: b.winner,
        deltaTarget: dPhi,
        slope,
      });
    }
  }

  let peakSuscIdx = 0;
  for (let i = 1; i < n; i++) {
    if (points[i].susceptibility > points[peakSuscIdx].susceptibility) {
      peakSuscIdx = i;
    }
  }

  const aCrit = points[maxSlopeIdx];
  const bCrit = points[Math.min(n - 1, maxSlopeIdx + 1)];
  const criticalPoint = {
    s: 0.5 * (aCrit.s + bCrit.s),
    xVal: 0.5 * (aCrit.xVal + bCrit.xVal),
    yVal: 0.5 * (aCrit.yVal + bCrit.yVal),
    maxSlope,
    deltaTarget: bCrit.targetShare - aCrit.targetShare,
    fromWinner: aCrit.winner,
    toWinner: bCrit.winner,
    flipped: aCrit.winner !== bCrit.winner,
  };

  return {
    config: cfg,
    p0,
    p1,
    segLen,
    seeds,
    steps: n,
    points,
    flips,
    flipCount: flips.length,
    criticalPoint,
    peakSusceptibilityPoint: {
      s: points[peakSuscIdx].s,
      xVal: points[peakSuscIdx].xVal,
      yVal: points[peakSuscIdx].yVal,
      susceptibility: points[peakSuscIdx].susceptibility,
    },
  };
}

export function createTransectRunner(island, baseFactions, rawConfig, rawP0, rawP1, options = {}) {
  const cfg = normalizePhaseConfig(rawConfig);
  const p0 = {
    x: clamp(Number(rawP0?.x ?? cfg.rangeMin), cfg.rangeMin, cfg.rangeMax),
    y: clamp(Number(rawP0?.y ?? 0.5 * (cfg.rangeMin + cfg.rangeMax)), cfg.rangeMin, cfg.rangeMax),
  };
  const p1 = {
    x: clamp(Number(rawP1?.x ?? cfg.rangeMax), cfg.rangeMin, cfg.rangeMax),
    y: clamp(Number(rawP1?.y ?? 0.5 * (cfg.rangeMin + cfg.rangeMax)), cfg.rangeMin, cfg.rangeMax),
  };
  const steps = clamp(Math.floor(Number(options.steps ?? 13)), 5, 31);
  const seeds = clamp(Math.floor(Number(options.seeds ?? 4)), 1, 16);
  const points = new Array(steps);
  let cursor = 0;

  return {
    config: cfg,
    total: steps,
    step() {
      if (cursor >= steps) {
        return { done: true, completed: steps, total: steps, point: null };
      }
      const s = cursor / (steps - 1);
      const xVal = p0.x + (p1.x - p0.x) * s;
      const yVal = p0.y + (p1.y - p0.y) * s;
      const pt = evaluatePhasePoint(island, baseFactions, cfg, xVal, yVal, seeds);
      const point = { index: cursor, s, ...pt };
      points[cursor] = point;
      cursor++;
      return { done: cursor >= steps, completed: cursor, total: steps, point };
    },
    finalize() {
      if (cursor < steps) {
        while (cursor < steps) this.step();
      }
      return finalizeTransect(cfg, p0, p1, seeds, points);
    },
  };
}

export function runPhaseTransect(island, baseFactions, rawConfig, rawP0, rawP1, options = {}) {
  const runner = createTransectRunner(island, baseFactions, rawConfig, rawP0, rawP1, options);
  while (!runner.step().done) {}
  return runner.finalize();
}
