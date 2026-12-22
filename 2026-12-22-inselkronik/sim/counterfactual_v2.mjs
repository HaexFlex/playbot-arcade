// Inselkronik v2.1 — Counterfactual & Causal Perturbation Engine (Phase 9)
// Pure, non-invasive analysis layer over the frozen Phase-3 core (sim/insel_core.mjs).
// Zero ideology-name special cases. Zero Eszett.

import { AXIS_NAMES, runSimulation } from "./insel_core.mjs";

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function toVecArray(v) {
  if (Array.isArray(v)) return v.slice(0, 7);
  return AXIS_NAMES.map((k) => Number(v[k] ?? 0));
}

function cloneFactions(factions) {
  return factions.map((f, idx) => ({
    id: f.id ?? idx,
    lineageId: f.lineageId ?? idx,
    startProvince: f.startProvince,
    vector: toVecArray(f.vector),
  }));
}

/**
 * Create a deep-cloned counterfactual simulation config from a baseConfig and an intervention.
 * Supported intervention types:
 *  - { type: "identity" }
 *  - { type: "rule_delta", targetLineage: 0..3, deltas: { tax?, coll?, cent?, open?, mil?, trad?, exp? } | number[7] }
 *  - { type: "rule_replace", targetLineage: 0..3, vector: object | number[7] }
 *  - { type: "quadrant_rotate", shift: 1 | 2 | 3 }
 *  - { type: "butterfly_seed", seedDelta?: number }
 */
export function applyIntervention(baseConfig, intervention = { type: "identity" }) {
  const alt = {
    seed: (baseConfig.seed ?? 1) >>> 0,
    ticks: baseConfig.ticks,
    recordKeyframes: !!baseConfig.recordKeyframes,
    factions: cloneFactions(baseConfig.factions),
  };
  const iv = intervention || { type: "identity" };

  if (iv.type === "rule_delta") {
    const tL = iv.targetLineage ?? 0;
    const f = alt.factions.find((x) => x.lineageId === tL) || alt.factions[tL];
    if (f) {
      if (Array.isArray(iv.deltas)) {
        for (let i = 0; i < 7; i++) {
          f.vector[i] = +clamp01(f.vector[i] + (iv.deltas[i] || 0)).toFixed(4);
        }
      } else if (iv.deltas && typeof iv.deltas === "object") {
        for (let i = 0; i < 7; i++) {
          const d = Number(iv.deltas[AXIS_NAMES[i]] || 0);
          if (d !== 0) f.vector[i] = +clamp01(f.vector[i] + d).toFixed(4);
        }
      }
    }
  } else if (iv.type === "rule_replace") {
    const tL = iv.targetLineage ?? 0;
    const f = alt.factions.find((x) => x.lineageId === tL) || alt.factions[tL];
    if (f && iv.vector) {
      f.vector = toVecArray(iv.vector).map((v) => +clamp01(v).toFixed(4));
    }
  } else if (iv.type === "quadrant_rotate") {
    const n = alt.factions.length;
    const shift = (((iv.shift ?? 1) % n) + n) % n;
    const starts = alt.factions.map((f) => f.startProvince);
    for (let i = 0; i < n; i++) {
      alt.factions[i].startProvince = starts[(i + shift) % n];
    }
  } else if (iv.type === "butterfly_seed") {
    const delta = (iv.seedDelta ?? 100003) | 0;
    alt.seed = ((alt.seed + delta) >>> 0) || 1;
  }

  return alt;
}

/**
 * Deterministic macro-regime classification purely from simulation outcomes.
 */
export function classifyRegime(simRes) {
  const lins = simRes.lineages || [];
  let survivors = 0;
  let maxArea = 0;
  let secondArea = 0;
  for (let i = 0; i < lins.length; i++) {
    const a = lins[i].finalAreaShare || 0;
    if (lins[i].survived) survivors++;
    if (a >= maxArea) {
      secondArea = maxArea;
      maxArea = a;
    } else if (a > secondArea) {
      secondArea = a;
    }
  }
  if (maxArea >= 0.60) return "hegemony";
  if ((simRes.hegemonyCollapses || 0) >= 1) return "collapse_cycle";
  if (survivors >= 3 && maxArea < 0.45) return "coexistence";
  if (survivors === 2 && maxArea >= 0.35 && secondArea >= 0.25) return "duopoly";
  return "fragmentation";
}

function ownerLineageAt(kf, p) {
  const s = kf.owner[p];
  if (s < 0) return -1;
  return kf.lineage[s];
}

const MAJOR_EVENTS = new Set([
  "hegemony",
  "hegemony_collapse",
  "extinction",
  "schism",
  "epoch_3",
  "epoch_4",
]);

function eventSignature(ev) {
  const bucket = Math.round((ev.year || 0) / 100) * 100;
  return `${ev.type}|L${ev.lineage}|Y${bucket}`;
}

function diffChronicles(chronA, chronB) {
  const majA = (chronA || []).filter((e) => MAJOR_EVENTS.has(e.type));
  const majB = (chronB || []).filter((e) => MAJOR_EVENTS.has(e.type));
  const countB = new Map();
  for (const e of majB) {
    const k = eventSignature(e);
    countB.set(k, (countB.get(k) || 0) + 1);
  }
  const averted = [];
  let sharedCount = 0;
  for (const e of majA) {
    const k = eventSignature(e);
    const c = countB.get(k) || 0;
    if (c > 0) {
      countB.set(k, c - 1);
      sharedCount++;
    } else {
      averted.push({ year: e.year, type: e.type, lineage: e.lineage });
    }
  }
  const countA = new Map();
  for (const e of majA) {
    const k = eventSignature(e);
    countA.set(k, (countA.get(k) || 0) + 1);
  }
  const emerged = [];
  for (const e of majB) {
    const k = eventSignature(e);
    const c = countA.get(k) || 0;
    if (c > 0) {
      countA.set(k, c - 1);
    } else {
      emerged.push({ year: e.year, type: e.type, lineage: e.lineage });
    }
  }
  return { averted, emerged, sharedCount };
}

/**
 * Compare Baseline A and Counterfactual B across all 101 keyframes on the same island.
 * Pass opts.simA / opts.simB to reuse already-computed simulations (with recordKeyframes: true).
 */
export function compareCounterfactual(island, baseConfig, altConfig, opts = {}) {
  const N = island.nProvinces;
  const simA = opts.simA || runSimulation(island, { ...baseConfig, recordKeyframes: true });
  const simB = opts.simB || runSimulation(island, { ...altConfig, recordKeyframes: true });

  const kfA = simA.keyframes;
  const kfB = simB.keyframes;
  const K = Math.min(kfA.length, kfB.length);

  const years = new Int32Array(K);
  const terrDivergence = new Float32Array(K);
  const areaDelta = Array.from({ length: 4 }, () => new Float32Array(K));
  const wealthDelta = Array.from({ length: 4 }, () => new Float32Array(K));
  const unrestDelta = Array.from({ length: 4 }, () => new Float32Array(K));

  let firstDivergeYear = -1;
  let t10Year = -1;
  let t25Year = -1;
  let t50Year = -1;
  let peakDivergence = 0;
  let peakYear = 0;

  const cntA = new Int32Array(4);
  const cntB = new Int32Array(4);
  const wSumA = new Float64Array(4);
  const wSumB = new Float64Array(4);
  const uSumA = new Float64Array(4);
  const uSumB = new Float64Array(4);

  for (let k = 0; k < K; k++) {
    const a = kfA[k];
    const b = kfB[k];
    const yr = a.year;
    years[k] = yr;

    cntA.fill(0);
    cntB.fill(0);
    wSumA.fill(0);
    wSumB.fill(0);
    uSumA.fill(0);
    uSumB.fill(0);

    let diffCount = 0;
    for (let p = 0; p < N; p++) {
      const lA = ownerLineageAt(a, p);
      const lB = ownerLineageAt(b, p);
      if (lA !== lB) diffCount++;
      if (lA >= 0 && lA < 4) {
        cntA[lA]++;
        wSumA[lA] += a.wealth[p];
        uSumA[lA] += a.unrest[p];
      }
      if (lB >= 0 && lB < 4) {
        cntB[lB]++;
        wSumB[lB] += b.wealth[p];
        uSumB[lB] += b.unrest[p];
      }
    }

    const div = N > 0 ? diffCount / N : 0;
    terrDivergence[k] = div;

    if (div > 0 && firstDivergeYear < 0) firstDivergeYear = yr;
    if (div >= 0.10 && t10Year < 0) t10Year = yr;
    if (div >= 0.25 && t25Year < 0) t25Year = yr;
    if (div >= 0.50 && t50Year < 0) t50Year = yr;
    if (div > peakDivergence) {
      peakDivergence = div;
      peakYear = yr;
    }

    for (let L = 0; L < 4; L++) {
      areaDelta[L][k] = (cntB[L] - cntA[L]) / N;
      const wA = cntA[L] > 0 ? wSumA[L] / cntA[L] : 0;
      const wB = cntB[L] > 0 ? wSumB[L] / cntB[L] : 0;
      wealthDelta[L][k] = wB - wA;
      const uA = cntA[L] > 0 ? uSumA[L] / cntA[L] : 0;
      const uB = cntB[L] > 0 ? uSumB[L] / cntB[L] : 0;
      unrestDelta[L][k] = uB - uA;
    }
  }

  const regimeA = classifyRegime(simA);
  const regimeB = classifyRegime(simB);
  const lineageDeltas = [];
  for (let L = 0; L < 4; L++) {
    const la = simA.lineages[L];
    const lb = simB.lineages[L];
    lineageDeltas.push({
      lineageId: L,
      finalAreaDelta: lb.finalAreaShare - la.finalAreaShare,
      meanAreaDelta: lb.meanAreaShare - la.meanAreaShare,
      meanHappyDelta: lb.meanHappy - la.meanHappy,
      meanWealthDelta: lb.meanWealth - la.meanWealth,
      meanGiniDelta: lb.meanGini - la.meanGini,
      survivedA: la.survived,
      survivedB: lb.survived,
      survivalFlip: la.survived !== lb.survived ? (lb.survived ? "saved" : "lost") : "same",
      extinctYearA: la.extinctYear,
      extinctYearB: lb.extinctYear,
    });
  }

  /**
   * Per-province diff state at keyframe index k relative to targetLineage:
   *  0 = same lineage owner
   *  1 = gained by targetLineage in B
   *  2 = lost by targetLineage in B
   *  3 = changed between two non-target lineages
   */
  function computeProvinceDiff(k, targetLineage = 0) {
    const idx = Math.max(0, Math.min(K - 1, k | 0));
    const a = kfA[idx];
    const b = kfB[idx];
    const states = new Uint8Array(N);
    let same = 0;
    let gained = 0;
    let lost = 0;
    let otherSwap = 0;
    for (let p = 0; p < N; p++) {
      const lA = ownerLineageAt(a, p);
      const lB = ownerLineageAt(b, p);
      if (lA === lB) {
        states[p] = 0;
        same++;
      } else if (lB === targetLineage) {
        states[p] = 1;
        gained++;
      } else if (lA === targetLineage) {
        states[p] = 2;
        lost++;
      } else {
        states[p] = 3;
        otherSwap++;
      }
    }
    return {
      keyframeIndex: idx,
      year: a.year,
      states,
      counts: { same, gained, lost, otherSwap },
      divergence: N > 0 ? (N - same) / N : 0,
    };
  }

  return {
    simA,
    simB,
    keyframeCount: K,
    years,
    terrDivergence,
    areaDelta,
    wealthDelta,
    unrestDelta,
    milestones: {
      firstDivergeYear,
      t10Year,
      t25Year,
      t50Year,
      peakDivergence,
      peakYear,
      finalDivergence: K > 0 ? terrDivergence[K - 1] : 0,
    },
    winnerA: simA.areaWinnerLineage,
    winnerB: simB.areaWinnerLineage,
    winnerFlipped: simA.areaWinnerLineage !== simB.areaWinnerLineage,
    regimeA,
    regimeB,
    regimeFlipped: regimeA !== regimeB,
    lineageDeltas,
    chronicleDiff: diffChronicles(simA.chronicle, simB.chronicle),
    computeProvinceDiff,
  };
}

// Student-t 95% two-tailed critical values for df = 1..30 (normal 1.96 above)
const T95 = [
  0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228,
  2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086,
  2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042,
];

function pairedStats(diffs) {
  const n = diffs.length;
  if (n === 0) return { mean: 0, sd: 0, lo95: 0, hi95: 0, cohenD: 0, posCount: 0, negCount: 0, tieCount: 0, significant: false };
  let sum = 0;
  let posCount = 0;
  let negCount = 0;
  let tieCount = 0;
  for (let i = 0; i < n; i++) {
    const v = diffs[i];
    sum += v;
    if (v > 1e-9) posCount++;
    else if (v < -1e-9) negCount++;
    else tieCount++;
  }
  const mean = sum / n;
  let sq = 0;
  for (let i = 0; i < n; i++) {
    const d = diffs[i] - mean;
    sq += d * d;
  }
  const sd = n > 1 ? Math.sqrt(sq / (n - 1)) : 0;
  const se = n > 1 ? sd / Math.sqrt(n) : 0;
  const df = Math.max(1, n - 1);
  const tCrit = df < T95.length ? T95[df] : 1.96;
  const lo95 = mean - tCrit * se;
  const hi95 = mean + tCrit * se;
  const cohenD = sd > 1e-9 ? mean / sd : (Math.abs(mean) > 1e-9 ? Math.sign(mean) * 99 : 0);
  const significant = n >= 3 && ((lo95 > 0 && hi95 > 0) || (lo95 < 0 && hi95 < 0));
  return { mean, sd, lo95, hi95, cohenD, posCount, negCount, tieCount, significant };
}

/**
 * Run a paired causal ensemble across N seeds, contrasting the intervention against
 * a pure Butterfly Seed Control (identical rules, shifted seed) so causal signal is
 * explicitly separated from single-seed chaos.
 */
export function runCausalEnsemble(island, baseConfig, intervention, opts = {}) {
  const nSeeds = Math.max(4, Math.min(32, (opts.nSeeds ?? 12) | 0));
  const baseSeed = ((opts.baseSeed ?? baseConfig.seed ?? 42) >>> 0);
  const seedStride = (opts.seedStride ?? 7919) >>> 0;
  const targetLineage = (intervention?.targetLineage ?? opts.targetLineage ?? 0) | 0;
  const includeChaosControl = opts.includeChaosControl !== false;

  const finalAreaDiffs = Array.from({ length: 4 }, () => new Float64Array(nSeeds));
  const meanAreaDiffs = Array.from({ length: 4 }, () => new Float64Array(nSeeds));
  const happyDiffs = Array.from({ length: 4 }, () => new Float64Array(nSeeds));
  const wealthDiffs = Array.from({ length: 4 }, () => new Float64Array(nSeeds));
  const giniDiffs = Array.from({ length: 4 }, () => new Float64Array(nSeeds));
  const winDiffs = Array.from({ length: 4 }, () => new Float64Array(nSeeds));

  let winsA = [0, 0, 0, 0];
  let winsB = [0, 0, 0, 0];
  let winnerFlips = 0;
  let regimeFlips = 0;

  let chaosWinnerFlips = 0;
  let chaosRegimeFlips = 0;
  const chaosAreaDiffs = new Float64Array(nSeeds);

  const seedsUsed = [];

  for (let i = 0; i < nSeeds; i++) {
    const s = ((baseSeed + i * seedStride) >>> 0) || 1;
    seedsUsed.push(s);
    const cfgA = { ...baseConfig, seed: s, recordKeyframes: false };
    const cfgB = applyIntervention(cfgA, intervention);
    cfgB.recordKeyframes = false;

    const resA = runSimulation(island, cfgA);
    const resB = runSimulation(island, cfgB);

    winsA[resA.areaWinnerLineage]++;
    winsB[resB.areaWinnerLineage]++;
    if (resA.areaWinnerLineage !== resB.areaWinnerLineage) winnerFlips++;
    if (classifyRegime(resA) !== classifyRegime(resB)) regimeFlips++;

    for (let L = 0; L < 4; L++) {
      finalAreaDiffs[L][i] = resB.lineages[L].finalAreaShare - resA.lineages[L].finalAreaShare;
      meanAreaDiffs[L][i] = resB.lineages[L].meanAreaShare - resA.lineages[L].meanAreaShare;
      happyDiffs[L][i] = resB.lineages[L].meanHappy - resA.lineages[L].meanHappy;
      wealthDiffs[L][i] = resB.lineages[L].meanWealth - resA.lineages[L].meanWealth;
      giniDiffs[L][i] = resB.lineages[L].meanGini - resA.lineages[L].meanGini;
      winDiffs[L][i] = (resB.areaWinnerLineage === L ? 1 : 0) - (resA.areaWinnerLineage === L ? 1 : 0);
    }

    if (includeChaosControl) {
      const cfgC = applyIntervention(cfgA, { type: "butterfly_seed", seedDelta: 100003 });
      cfgC.recordKeyframes = false;
      const resC = runSimulation(island, cfgC);
      if (resA.areaWinnerLineage !== resC.areaWinnerLineage) chaosWinnerFlips++;
      if (classifyRegime(resA) !== classifyRegime(resC)) chaosRegimeFlips++;
      chaosAreaDiffs[i] = resC.lineages[targetLineage].meanAreaShare - resA.lineages[targetLineage].meanAreaShare;
    }
  }

  const lineages = [];
  for (let L = 0; L < 4; L++) {
    lineages.push({
      lineageId: L,
      winRateA: winsA[L] / nSeeds,
      winRateB: winsB[L] / nSeeds,
      winRateDelta: pairedStats(winDiffs[L]),
      finalAreaDelta: pairedStats(finalAreaDiffs[L]),
      meanAreaDelta: pairedStats(meanAreaDiffs[L]),
      meanHappyDelta: pairedStats(happyDiffs[L]),
      meanWealthDelta: pairedStats(wealthDiffs[L]),
      meanGiniDelta: pairedStats(giniDiffs[L]),
    });
  }

  const tStat = lineages[targetLineage]?.meanAreaDelta;
  let verdict = "neutral";
  if (tStat) {
    if (tStat.significant && tStat.mean > 0.005) verdict = "robust_gain";
    else if (tStat.significant && tStat.mean < -0.005) verdict = "robust_loss";
    else if (winnerFlips / nSeeds >= 0.25) verdict = "chaotic_noise";
  }

  return {
    nSeeds,
    seedsUsed,
    targetLineage,
    intervention,
    winnerFlipRate: winnerFlips / nSeeds,
    regimeFlipRate: regimeFlips / nSeeds,
    lineages,
    verdict,
    chaosControl: includeChaosControl ? {
      winnerFlipRate: chaosWinnerFlips / nSeeds,
      regimeFlipRate: chaosRegimeFlips / nSeeds,
      targetMeanAreaDelta: pairedStats(chaosAreaDiffs),
    } : null,
  };
}
