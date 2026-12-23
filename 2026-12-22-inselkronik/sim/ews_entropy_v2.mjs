// Inselkronik Phase 15 (v2.7) — Tipping Points, Early-Warning Signals (EWS) & Spatial Information Theory
// Pure ES module (browser + Node). Zero external dependencies.
// Uses frozen sim/insel_core.mjs and sim/island_gen.mjs directly (zero core changes).
// Zero ideology-specific branches. Zero Eszett.

import { runSimulation, TICKS_PER_RUN } from "./insel_core.mjs";
import { generateIsland } from "./island_gen.mjs";

const SEED_STRIDE = 1009;

export const EWS_PRESETS = Object.freeze({
  fast: Object.freeze({
    windowFrames: 14,
    preTipFrames: 10,
    rocSeeds: 16,
    ticks: TICKS_PER_RUN,
  }),
  deep: Object.freeze({
    windowFrames: 16,
    preTipFrames: 12,
    rocSeeds: 32,
    ticks: TICKS_PER_RUN,
  }),
});

export const EWS_INDICATORS = Object.freeze([
  "unrest",
  "dominantShare",
  "moranUnrest",
  "elitePressure",
  "borderFrac",
  "entropy",
]);

function round4(v) {
  return Number.isFinite(v) ? Number(v.toFixed(4)) : 0;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// ============================================================================
// 1. PURE STATISTICAL PRIMITIVES (DETRENDED AR1, VARIANCE, SKEWNESS, KENDALL, ROC)
// ============================================================================

/**
 * Linearly detrend a numeric slice arr[start .. start+len-1] and return residuals.
 */
export function linearDetrend(arr, start = 0, len = arr.length - start) {
  const n = Math.max(0, Math.min(len, arr.length - start));
  const res = new Float64Array(n);
  if (n <= 1) return res;
  const meanX = (n - 1) * 0.5;
  let meanY = 0;
  for (let i = 0; i < n; i++) meanY += arr[start + i];
  meanY /= n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - meanX;
    num += dx * (arr[start + i] - meanY);
    den += dx * dx;
  }
  const slope = den > 1e-15 ? num / den : 0;
  const intercept = meanY - slope * meanX;
  for (let i = 0; i < n; i++) {
    res[i] = arr[start + i] - (intercept + slope * i);
  }
  return res;
}

/**
 * Compute lag-1 autocorrelation AR(1), variance, and skewness on a detrended window.
 */
export function windowEwsStats(residuals) {
  const n = residuals.length;
  if (n < 3) return { ar1: 0, variance: 0, std: 0, skewness: 0 };

  let mean = 0;
  for (let i = 0; i < n; i++) mean += residuals[i];
  mean /= n;

  let m2 = 0;
  let m3 = 0;
  for (let i = 0; i < n; i++) {
    const d = residuals[i] - mean;
    const d2 = d * d;
    m2 += d2;
    m3 += d2 * d;
  }
  const variance = m2 / n;
  const std = Math.sqrt(Math.max(0, variance));
  const skewness = std > 1e-12 ? (m3 / n) / (std * std * std) : 0;

  // Pearson lag-1 autocorrelation between x[0..n-2] and x[1..n-1]
  const m = n - 1;
  let mean0 = 0;
  let mean1 = 0;
  for (let i = 0; i < m; i++) {
    mean0 += residuals[i];
    mean1 += residuals[i + 1];
  }
  mean0 /= m;
  mean1 /= m;
  let cov = 0;
  let v0 = 0;
  let v1 = 0;
  for (let i = 0; i < m; i++) {
    const a = residuals[i] - mean0;
    const b = residuals[i + 1] - mean1;
    cov += a * b;
    v0 += a * a;
    v1 += b * b;
  }
  const denom = Math.sqrt(v0 * v1);
  const ar1 = denom > 1e-12 ? clamp(cov / denom, -1, 1) : 0;

  return { ar1, variance, std, skewness };
}

/**
 * Exact Kendall's tau-b rank correlation of series y against time index 0..n-1.
 * Includes tie handling and normal-approximation two-sided p-value.
 */
export function kendallTauTrend(series) {
  const n = series.length;
  if (n < 3) return { tau: 0, z: 0, pValue: 1, n };

  let concordant = 0;
  let discordant = 0;
  let tiesY = 0;
  const eps = 1e-12;

  for (let i = 0; i < n - 1; i++) {
    const yi = series[i];
    for (let j = i + 1; j < n; j++) {
      const diff = series[j] - yi;
      if (diff > eps) concordant++;
      else if (diff < -eps) discordant++;
      else tiesY++;
    }
  }

  const n0 = (n * (n - 1)) / 2;
  const denom = Math.sqrt(n0 * Math.max(1, n0 - tiesY));
  const s = concordant - discordant;
  const tau = denom > 0 ? clamp(s / denom, -1, 1) : 0;
  const varS = (n * (n - 1) * (2 * n + 5)) / 18;
  const z = varS > 0 ? s / Math.sqrt(varS) : 0;
  const pValue = twoSidedNormalP(z);
  return { tau: round4(tau), z: round4(z), pValue: round4(pValue), n };
}

// Abramowitz & Stegun 7.1.26 erfc approximation for two-sided normal p-value
function erfcApprox(x) {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))
    );
  return x >= 0 ? ans : 2 - ans;
}

function twoSidedNormalP(z) {
  return clamp(erfcApprox(Math.abs(z) / Math.SQRT2), 0, 1);
}

/**
 * Exact ROC curve and AUC (trapezoidal / Mann-Whitney U equivalence) + Hanley-McNeil SE.
 * samples: array of { score: number, label: 0 | 1 }
 */
export function computeRocAuc(samples) {
  const pos = [];
  const neg = [];
  for (const s of samples) {
    if (!Number.isFinite(s.score)) continue;
    if (s.label === 1) pos.push(s.score);
    else neg.push(s.score);
  }
  const nPos = pos.length;
  const nNeg = neg.length;
  if (nPos === 0 || nNeg === 0) {
    return {
      auc: 0.5,
      se: 0,
      nPos,
      nNeg,
      curve: [
        { fpr: 0, tpr: 0 },
        { fpr: 1, tpr: 1 },
      ],
    };
  }

  // Exact Mann-Whitney U for AUC (handles ties with 0.5 weight)
  let wins = 0;
  for (let i = 0; i < nPos; i++) {
    const p = pos[i];
    for (let j = 0; j < nNeg; j++) {
      if (p > neg[j]) wins += 1;
      else if (p === neg[j]) wins += 0.5;
    }
  }
  const auc = wins / (nPos * nNeg);

  // Hanley-McNeil standard error
  const q1 = auc / (2 - auc);
  const q2 = (2 * auc * auc) / (1 + auc);
  const se = Math.sqrt(
    Math.max(
      0,
      (auc * (1 - auc) + (nPos - 1) * (q1 - auc * auc) + (nNeg - 1) * (q2 - auc * auc)) /
        (nPos * nNeg)
    )
  );

  // Build ROC points by descending score, grouping ties
  const sorted = samples
    .filter((s) => Number.isFinite(s.score))
    .slice()
    .sort((a, b) => b.score - a.score);

  const curve = [{ fpr: 0, tpr: 0 }];
  let tp = 0;
  let fp = 0;
  let idx = 0;
  while (idx < sorted.length) {
    const thresh = sorted[idx].score;
    while (idx < sorted.length && sorted[idx].score === thresh) {
      if (sorted[idx].label === 1) tp++;
      else fp++;
      idx++;
    }
    curve.push({ fpr: round4(fp / nNeg), tpr: round4(tp / nPos) });
  }
  if (curve[curve.length - 1].fpr < 1 || curve[curve.length - 1].tpr < 1) {
    curve.push({ fpr: 1, tpr: 1 });
  }

  return { auc: round4(auc), se: round4(se), nPos, nNeg, curve };
}

// ============================================================================
// 2. SPATIAL INFORMATION THEORY ON THE 240-PROVINCE VORONOI GRAPH
// ============================================================================

/**
 * Exact spatial Moran's I for a per-province scalar field on the Voronoi graph.
 */
export function computeMoransI(values, adjOffsets, adjNeighbors) {
  const N = values.length;
  if (N < 2) return 0;
  let mean = 0;
  for (let i = 0; i < N; i++) mean += values[i];
  mean /= N;

  let denom = 0;
  for (let i = 0; i < N; i++) {
    const d = values[i] - mean;
    denom += d * d;
  }
  if (denom < 1e-12) return 0;

  let num = 0;
  let s0 = 0;
  for (let i = 0; i < N; i++) {
    const di = values[i] - mean;
    const start = adjOffsets[i];
    const end = adjOffsets[i + 1];
    for (let k = start; k < end; k++) {
      const j = adjNeighbors[k];
      num += di * (values[j] - mean);
      s0 += 1;
    }
  }
  if (s0 === 0) return 0;
  return clamp((N / s0) * (num / denom), -1, 1);
}

/**
 * Spatial information metrics for a single keyframe:
 * - shannonEntropy H(X) in bits [0, 2]
 * - conditionalEntropy H(Y|X) of Voronoi neighbor lineage given province lineage
 * - mutualInformation I(X;Y) = H(X) - H(Y|X) in bits
 * - borderFrac: fraction of directed Voronoi edges crossing different lineages
 */
export function computeSpatialInformation(owner, lineage, adjOffsets, adjNeighbors) {
  const N = owner.length;
  const counts = [0, 0, 0, 0];
  const provLin = new Int8Array(N).fill(-1);
  let valid = 0;

  for (let i = 0; i < N; i++) {
    const fac = owner[i];
    const L = fac >= 0 && fac < lineage.length ? lineage[fac] : -1;
    if (L >= 0 && L <= 3) {
      provLin[i] = L;
      counts[L]++;
      valid++;
    }
  }

  let shannonEntropy = 0;
  let maxShare = 0;
  const shares = [0, 0, 0, 0];
  if (valid > 0) {
    for (let L = 0; L < 4; L++) {
      const p = counts[L] / valid;
      shares[L] = p;
      if (p > maxShare) maxShare = p;
      if (p > 0) shannonEntropy -= p * Math.log2(p);
    }
  }

  // Directed neighbor joint distribution P(L_i, L_j)
  const joint = new Int32Array(16);
  const rowSum = new Int32Array(4);
  let totalEdges = 0;
  let crossEdges = 0;

  for (let i = 0; i < N; i++) {
    const li = provLin[i];
    if (li < 0) continue;
    const start = adjOffsets[i];
    const end = adjOffsets[i + 1];
    for (let k = start; k < end; k++) {
      const lj = provLin[adjNeighbors[k]];
      if (lj < 0) continue;
      joint[li * 4 + lj]++;
      rowSum[li]++;
      totalEdges++;
      if (li !== lj) crossEdges++;
    }
  }

  let conditionalEntropy = 0;
  let edgeMarginalEntropy = 0;
  if (totalEdges > 0) {
    for (let li = 0; li < 4; li++) {
      const r = rowSum[li];
      if (r === 0) continue;
      const pRow = r / totalEdges;
      edgeMarginalEntropy -= pRow * Math.log2(pRow);
      for (let lj = 0; lj < 4; lj++) {
        const c = joint[li * 4 + lj];
        if (c === 0) continue;
        const pCond = c / r;
        conditionalEntropy -= pRow * pCond * Math.log2(pCond);
      }
    }
  }

  const mutualInformation = Math.max(0, edgeMarginalEntropy - conditionalEntropy);
  const borderFrac = totalEdges > 0 ? crossEdges / totalEdges : 0;

  return {
    shares,
    dominantShare: maxShare,
    shannonEntropy,
    conditionalEntropy,
    mutualInformation,
    borderFrac,
  };
}

// ============================================================================
// 3. FULL TRAJECTORY EWS + TIPPING POINT DETECTOR (MODULES A & B)
// ============================================================================

function zNormalize(arr, startIdx) {
  const vals = [];
  for (let i = startIdx; i < arr.length; i++) {
    if (Number.isFinite(arr[i])) vals.push(arr[i]);
  }
  if (vals.length < 2) return arr.map(() => 0);
  let mean = 0;
  for (const v of vals) mean += v;
  mean /= vals.length;
  let vSum = 0;
  for (const v of vals) vSum += (v - mean) * (v - mean);
  const sd = Math.sqrt(vSum / vals.length);
  return arr.map((v, i) => (i < startIdx || !Number.isFinite(v) || sd < 1e-12 ? 0 : (v - mean) / sd));
}

/**
 * Detect tipping points from chronicle events (hegemony_collapse, extinction)
 * plus major rapid dominant-share drops (>= 0.15 over 5 frames = 250y).
 */
export function detectTippingPoints(years, dominantShare, chronicle) {
  const events = [];
  const usedFrames = new Set();

  function yearToFrame(yr) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < years.length; i++) {
      const d = Math.abs(years[i] - yr);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  if (Array.isArray(chronicle)) {
    for (const ev of chronicle) {
      if (ev.type === "hegemony_collapse" || ev.type === "extinction") {
        const frameIdx = yearToFrame(ev.year);
        events.push({
          frameIdx,
          year: ev.year,
          type: ev.type,
          lineageId: ev.lineageId ?? -1,
          source: "chronicle",
        });
        usedFrames.add(frameIdx);
      }
    }
  }

  // Fallback / supplemental abrupt dominance crash detector (drop >= 0.16 in 5 frames)
  for (let i = 6; i < dominantShare.length; i++) {
    const drop = dominantShare[i - 5] - dominantShare[i];
    if (drop >= 0.16) {
      let near = false;
      for (const f of usedFrames) {
        if (Math.abs(f - i) <= 4) {
          near = true;
          break;
        }
      }
      if (!near) {
        events.push({
          frameIdx: i,
          year: years[i],
          type: "dominance_crash",
          lineageId: -1,
          drop: round4(drop),
          source: "series",
        });
        usedFrames.add(i);
      }
    }
  }

  events.sort((a, b) => a.frameIdx - b.frameIdx);
  return events;
}

/**
 * Analyze one simulation run (keyframes + chronicle + island) for EWS & Spatial Entropy.
 */
export function analyzeTrajectoryEws(island, simResult, cfg = {}) {
  const kf = simResult.keyframes || [];
  const n = kf.length;
  const windowFrames = clamp(Math.floor(Number(cfg.windowFrames ?? 14)), 6, Math.max(6, Math.floor(n / 2)));
  const preTipFrames = clamp(Math.floor(Number(cfg.preTipFrames ?? 10)), 5, 24);
  const indicator = EWS_INDICATORS.includes(cfg.indicator) ? cfg.indicator : "unrest";

  const years = new Array(n);
  const dominantShare = new Array(n);
  const unrest = new Array(n);
  const elitePressure = new Array(n);
  const entropy = new Array(n);
  const conditionalEntropy = new Array(n);
  const mutualInformation = new Array(n);
  const borderFrac = new Array(n);
  const moranUnrest = new Array(n);
  const moranWealth = new Array(n);
  const lineageShares = [new Array(n), new Array(n), new Array(n), new Array(n)];

  for (let t = 0; t < n; t++) {
    const f = kf[t];
    years[t] = f.year;

    const info = computeSpatialInformation(
      f.owner,
      f.lineage,
      island.adjOffsets,
      island.adjNeighbors
    );
    dominantShare[t] = info.dominantShare;
    entropy[t] = info.shannonEntropy;
    conditionalEntropy[t] = info.conditionalEntropy;
    mutualInformation[t] = info.mutualInformation;
    borderFrac[t] = info.borderFrac;
    for (let L = 0; L < 4; L++) lineageShares[L][t] = info.shares[L];

    // Population-weighted mean unrest
    let uNum = 0;
    let pDen = 0;
    for (let p = 0; p < f.unrest.length; p++) {
      const w = Math.max(0.01, f.pop[p]);
      uNum += f.unrest[p] * w;
      pDen += w;
    }
    unrest[t] = pDen > 0 ? uNum / pDen : 0;

    // Mean elite pressure across active factions
    let epSum = 0;
    let epCnt = 0;
    for (let s = 0; s < f.elitePressure.length; s++) {
      if (f.lineage[s] >= 0) {
        epSum += f.elitePressure[s];
        epCnt++;
      }
    }
    elitePressure[t] = epCnt > 0 ? epSum / epCnt : 0;

    moranUnrest[t] = computeMoransI(f.unrest, island.adjOffsets, island.adjNeighbors);
    moranWealth[t] = computeMoransI(f.wealth, island.adjOffsets, island.adjNeighbors);
  }

  const seriesMap = {
    unrest,
    dominantShare,
    moranUnrest,
    elitePressure,
    borderFrac,
    entropy,
  };
  const chosen = seriesMap[indicator];

  // Rolling EWS on chosen indicator
  const rollingAr1 = new Array(n).fill(null);
  const rollingVar = new Array(n).fill(null);
  const rollingSkew = new Array(n).fill(null);

  for (let t = windowFrames - 1; t < n; t++) {
    const res = linearDetrend(chosen, t - windowFrames + 1, windowFrames);
    const st = windowEwsStats(res);
    rollingAr1[t] = st.ar1;
    rollingVar[t] = st.variance;
    rollingSkew[t] = st.skewness;
  }

  const zAr1 = zNormalize(rollingAr1, windowFrames - 1);
  const zVar = zNormalize(rollingVar, windowFrames - 1);
  const compositeEws = new Array(n).fill(null);
  for (let t = windowFrames - 1; t < n; t++) {
    compositeEws[t] = 0.5 * (zAr1[t] + zVar[t]);
  }

  // Detect tipping points & evaluate Kendall's tau in pre-tipping windows
  const tippingPoints = detectTippingPoints(years, dominantShare, simResult.chronicle);
  const evaluations = [];

  for (const tp of tippingPoints) {
    const endIdx = tp.frameIdx - 1;
    const startIdx = Math.max(windowFrames - 1, endIdx - preTipFrames + 1);
    if (endIdx - startIdx + 1 < 4) {
      evaluations.push({ ...tp, evaluable: false });
      continue;
    }
    const ar1Slice = rollingAr1.slice(startIdx, endIdx + 1);
    const varSlice = rollingVar.slice(startIdx, endIdx + 1);
    const moranSlice = moranUnrest.slice(startIdx, endIdx + 1);
    const borderSlice = borderFrac.slice(startIdx, endIdx + 1);
    const compSlice = compositeEws.slice(startIdx, endIdx + 1);

    evaluations.push({
      ...tp,
      evaluable: true,
      windowStartYear: years[startIdx],
      windowEndYear: years[endIdx],
      tauAr1: kendallTauTrend(ar1Slice),
      tauVar: kendallTauTrend(varSlice),
      tauMoran: kendallTauTrend(moranSlice),
      tauBorder: kendallTauTrend(borderSlice),
      tauComposite: kendallTauTrend(compSlice),
    });
  }

  // Primary tipping point: first evaluable hegemony_collapse, else first evaluable event
  const primaryTip =
    evaluations.find((e) => e.evaluable && e.type === "hegemony_collapse") ||
    evaluations.find((e) => e.evaluable) ||
    null;

  // Spatial summary stats
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
  const max = (a) => (a.length ? Math.max(...a) : 0);

  return {
    seed: simResult.seed,
    topology: island.topology,
    indicator,
    windowFrames,
    preTipFrames,
    nFrames: n,
    years,
    series: {
      dominantShare: dominantShare.map(round4),
      unrest: unrest.map(round4),
      elitePressure: elitePressure.map(round4),
      entropy: entropy.map(round4),
      conditionalEntropy: conditionalEntropy.map(round4),
      mutualInformation: mutualInformation.map(round4),
      borderFrac: borderFrac.map(round4),
      moranUnrest: moranUnrest.map(round4),
      moranWealth: moranWealth.map(round4),
      lineageShares: lineageShares.map((arr) => arr.map(round4)),
    },
    ews: {
      rollingAr1: rollingAr1.map((v) => (v === null ? null : round4(v))),
      rollingVar: rollingVar.map((v) => (v === null ? null : Number(v.toExponential(4)))),
      rollingSkew: rollingSkew.map((v) => (v === null ? null : round4(v))),
      compositeEws: compositeEws.map((v) => (v === null ? null : round4(v))),
    },
    tippingPoints: evaluations,
    primaryTip,
    summary: {
      tipCount: tippingPoints.length,
      evaluableTipCount: evaluations.filter((e) => e.evaluable).length,
      meanEntropy: round4(mean(entropy)),
      meanMutualInfo: round4(mean(mutualInformation)),
      meanMoranUnrest: round4(mean(moranUnrest)),
      peakMoranUnrest: round4(max(moranUnrest)),
      meanBorderFrac: round4(mean(borderFrac)),
      hegemonyEpisodes: simResult.hegemonyEpisodes,
      hegemonyCollapses: simResult.hegemonyCollapses,
    },
  };
}

/**
 * Convenience: run one seed on a topology with presets and compute full EWS analysis.
 */
export function runSingleSeedEws(topology, presets, cfg = {}) {
  const seed = ((Number(cfg.seed ?? 2026) | 0) >>> 0) || 1;
  const ticks = clamp(Math.floor(Number(cfg.ticks ?? TICKS_PER_RUN)), 200, TICKS_PER_RUN);
  const island = cfg.island || generateIsland(topology, seed);
  const factions = presets.map((p, i) => ({
    id: p.id,
    lineageId: i,
    vector: p.vector,
    startProvince: island.startCapitals[i],
  }));
  const simResult = runSimulation(island, { seed, factions, ticks, recordKeyframes: true });
  return analyzeTrajectoryEws(island, simResult, cfg);
}

// ============================================================================
// 4. MULTI-SEED ROC / AUC PREDICTIVE SKILL BENCHMARK (MODULE C)
// ============================================================================

/**
 * Evaluate predictive skill (ROC / AUC) of 5 EWS signals across N seeds on a topology.
 * Positive windows: preTipFrames immediately preceding an evaluable tipping point.
 * Negative windows: calm windows at least preTipFrames away from any tipping point.
 */
export function runEwsRocBenchmark(topology, presets, cfg = {}) {
  const mode = cfg.mode === "deep" ? "deep" : "fast";
  const preset = EWS_PRESETS[mode];
  const nSeeds = clamp(Math.floor(Number(cfg.rocSeeds ?? preset.rocSeeds)), 4, 64);
  const baseSeed = ((Number(cfg.baseSeed ?? 2026) | 0) >>> 0) || 1;
  const windowFrames = clamp(Math.floor(Number(cfg.windowFrames ?? preset.windowFrames)), 6, 30);
  const preTipFrames = clamp(Math.floor(Number(cfg.preTipFrames ?? preset.preTipFrames)), 5, 20);
  const indicator = EWS_INDICATORS.includes(cfg.indicator) ? cfg.indicator : "unrest";
  const ticks = clamp(Math.floor(Number(cfg.ticks ?? preset.ticks)), 300, TICKS_PER_RUN);

  const buckets = {
    tauAr1: [],
    tauVar: [],
    tauMoran: [],
    tauBorder: [],
    tauComposite: [],
  };

  let totalTips = 0;
  let totalCalm = 0;
  let seedsWithTips = 0;

  for (let s = 0; s < nSeeds; s++) {
    const seed = baseSeed + s * SEED_STRIDE;
    const res = runSingleSeedEws(topology, presets, {
      seed,
      ticks,
      windowFrames,
      preTipFrames,
      indicator,
    });

    const evalTips = res.tippingPoints.filter((e) => e.evaluable);
    if (evalTips.length > 0) seedsWithTips++;

    const tipFrames = res.tippingPoints.map((e) => e.frameIdx);

    // Positive samples
    for (const tp of evalTips) {
      buckets.tauAr1.push({ score: tp.tauAr1.tau, label: 1 });
      buckets.tauVar.push({ score: tp.tauVar.tau, label: 1 });
      buckets.tauMoran.push({ score: tp.tauMoran.tau, label: 1 });
      buckets.tauBorder.push({ score: tp.tauBorder.tau, label: 1 });
      buckets.tauComposite.push({ score: tp.tauComposite.tau, label: 1 });
      totalTips++;
    }

    // Matched calm negative windows (non-overlapping, far from any tipping point)
    const minEnd = windowFrames - 1 + preTipFrames - 1;
    const maxEnd = res.nFrames - 1;
    let calmTaken = 0;
    const calmTarget = Math.max(2, evalTips.length);
    for (let endIdx = minEnd; endIdx <= maxEnd && calmTaken < calmTarget; endIdx += preTipFrames) {
      const startIdx = endIdx - preTipFrames + 1;
      let tooClose = false;
      for (const tf of tipFrames) {
        if (tf >= startIdx - 4 && tf <= endIdx + preTipFrames) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const ar1Slice = res.ews.rollingAr1.slice(startIdx, endIdx + 1);
      const varSlice = res.ews.rollingVar.slice(startIdx, endIdx + 1);
      const moranSlice = res.series.moranUnrest.slice(startIdx, endIdx + 1);
      const borderSlice = res.series.borderFrac.slice(startIdx, endIdx + 1);
      const compSlice = res.ews.compositeEws.slice(startIdx, endIdx + 1);
      if (ar1Slice.some((v) => v === null)) continue;

      buckets.tauAr1.push({ score: kendallTauTrend(ar1Slice).tau, label: 0 });
      buckets.tauVar.push({ score: kendallTauTrend(varSlice).tau, label: 0 });
      buckets.tauMoran.push({ score: kendallTauTrend(moranSlice).tau, label: 0 });
      buckets.tauBorder.push({ score: kendallTauTrend(borderSlice).tau, label: 0 });
      buckets.tauComposite.push({ score: kendallTauTrend(compSlice).tau, label: 0 });
      calmTaken++;
      totalCalm++;
    }
  }

  const predictors = {};
  let bestKey = "tauComposite";
  let bestAuc = -1;

  for (const key of Object.keys(buckets)) {
    const roc = computeRocAuc(buckets[key]);
    predictors[key] = roc;
    if (roc.auc > bestAuc) {
      bestAuc = roc.auc;
      bestKey = key;
    }
  }

  return {
    topology,
    mode,
    indicator,
    nSeeds,
    baseSeed,
    windowFrames,
    preTipFrames,
    seedsWithTips,
    totalTips,
    totalCalm,
    bestPredictor: bestKey,
    bestAuc: round4(bestAuc),
    predictors,
  };
}
