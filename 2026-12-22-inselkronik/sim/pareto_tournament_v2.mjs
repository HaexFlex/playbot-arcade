// Inselkronik Phase 12 (v2.4) — Multi-Objective Pareto Frontier & Tournament/ESS Engine
// Pure ES module (browser + Node). Uses frozen sim/insel_core.mjs directly (zero core changes).
// Zero ideology-specific branches. Zero Eszett.

import { runSimulation, AXIS_NAMES, TICKS_PER_RUN, YEARS_PER_TICK } from "./insel_core.mjs";
import { createRng } from "./prng.mjs";

export const OBJECTIVE_KEYS = ["share", "happiness", "wealth", "equality"];
export const DEFAULT_TICKS = 600; // 3000 years (fast interactive default; 1000 = 5000 years supported)
export const DEFAULT_SEEDS_PER_CAND = 4; // multiple of 4 for exact quadrant rotation

const HALTON_PRIMES = [2, 3, 5, 7, 11, 13, 17];
const SEED_STRIDE = 1009;
const DOMINANCE_EPS = 1e-6;

const T_CRIT_95 = [
  NaN,
  12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228,
  2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086,
  2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042,
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function tCrit95(df) {
  if (df <= 0) return 0;
  if (df < T_CRIT_95.length) return T_CRIT_95[df];
  return 1.96;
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

function summaryStats(values) {
  const n = values.length;
  if (n === 0) return { n: 0, mean: 0, sd: 0, se: 0, ci95Lo: 0, ci95Hi: 0 };
  let sum = 0;
  for (let i = 0; i < n; i++) sum += values[i];
  const mean = sum / n;
  if (n === 1) return { n: 1, mean, sd: 0, se: 0, ci95Lo: mean, ci95Hi: mean };
  let sq = 0;
  for (let i = 0; i < n; i++) {
    const d = values[i] - mean;
    sq += d * d;
  }
  const sd = Math.sqrt(sq / (n - 1));
  const se = sd / Math.sqrt(n);
  const half = tCrit95(n - 1) * se;
  return { n, mean, sd, se, ci95Lo: mean - half, ci95Hi: mean + half };
}

// Van der Corput radical inverse in base b for Halton low-discrepancy sequence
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

// Deterministic 7D Halton point in [0.05, 0.95]^7 (or [0, 1]^7)
export function haltonPoint(index, dims = 7, margin = 0.02) {
  const idx = Math.max(1, Math.floor(index));
  const pt = new Array(dims);
  const span = 1 - 2 * margin;
  for (let d = 0; d < dims; d++) {
    pt[d] = margin + span * radicalInverse(idx, HALTON_PRIMES[d]);
  }
  return pt;
}

// Strict Pareto dominance: a dominates b iff a[k] >= b[k] - eps for all k and a[k] > b[k] + eps for >= 1 k
export function dominates(aObj, bObj, keys = OBJECTIVE_KEYS) {
  let strictlyBetter = false;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const av = aObj[k];
    const bv = bObj[k];
    if (av < bv - DOMINANCE_EPS) return false;
    if (av > bv + DOMINANCE_EPS) strictlyBetter = true;
  }
  return strictlyBetter;
}

// Exact NSGA-II non-dominated sorting + crowding distance assignment
export function computeParetoLayers(candidates, keys = OBJECTIVE_KEYS) {
  const n = candidates.length;
  const domSets = Array.from({ length: n }, () => []);
  const domCount = new Int32Array(n);
  const ranks = new Int32Array(n);
  ranks.fill(-1);

  const fronts = [[]];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (dominates(candidates[i].objectives, candidates[j].objectives, keys)) {
        domSets[i].push(j);
        domCount[j]++;
      } else if (dominates(candidates[j].objectives, candidates[i].objectives, keys)) {
        domSets[j].push(i);
        domCount[i]++;
      }
    }
  }

  for (let i = 0; i < n; i++) {
    if (domCount[i] === 0) {
      ranks[i] = 0;
      fronts[0].push(i);
    }
  }

  let fIdx = 0;
  while (fronts[fIdx] && fronts[fIdx].length > 0) {
    const nextFront = [];
    for (const p of fronts[fIdx]) {
      for (const q of domSets[p]) {
        domCount[q]--;
        if (domCount[q] === 0) {
          ranks[q] = fIdx + 1;
          nextFront.push(q);
        }
      }
    }
    fIdx++;
    if (nextFront.length > 0) fronts.push(nextFront);
  }

  // Crowding distance per front
  const crowding = new Float64Array(n);
  for (const front of fronts) {
    const m = front.length;
    if (m === 0) continue;
    if (m <= 2) {
      for (const idx of front) crowding[idx] = Infinity;
      continue;
    }
    for (let k = 0; k < keys.length; k++) {
      const key = keys[k];
      const sorted = front.slice().sort((a, b) => candidates[a].objectives[key] - candidates[b].objectives[key]);
      const minV = candidates[sorted[0]].objectives[key];
      const maxV = candidates[sorted[m - 1]].objectives[key];
      crowding[sorted[0]] = Infinity;
      crowding[sorted[m - 1]] = Infinity;
      const range = maxV - minV;
      if (range <= 1e-12) continue;
      for (let r = 1; r < m - 1; r++) {
        if (!Number.isFinite(crowding[sorted[r]])) continue;
        const prevV = candidates[sorted[r - 1]].objectives[key];
        const nextV = candidates[sorted[r + 1]].objectives[key];
        crowding[sorted[r]] += (nextV - prevV) / range;
      }
    }
  }

  for (let i = 0; i < n; i++) {
    candidates[i].paretoRank = ranks[i];
    candidates[i].crowdingDistance = crowding[i];
  }

  return { fronts, ranks, crowding };
}

// Compute Utopia Compromise Champion on the Rank-0 Pareto front
export function computeUtopiaChampion(candidates, keys = OBJECTIVE_KEYS) {
  const front = candidates.filter((c) => c.paretoRank === 0);
  if (front.length === 0) return null;

  const mins = {};
  const maxs = {};
  for (const k of keys) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const c of candidates) {
      const v = c.objectives[k];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    mins[k] = lo;
    maxs[k] = hi;
  }

  let best = front[0];
  let bestDist = Infinity;
  for (const c of front) {
    let d2 = 0;
    for (const k of keys) {
      const span = maxs[k] - mins[k];
      const norm = span > 1e-12 ? (c.objectives[k] - mins[k]) / span : 1;
      const gap = 1 - norm;
      d2 += gap * gap;
    }
    const dist = Math.sqrt(d2);
    c.utopiaDistance = dist;
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return best;
}

// Pearson correlation matrix between objectives
export function computeCorrelationMatrix(candidates, keys = OBJECTIVE_KEYS) {
  const n = candidates.length;
  const m = keys.length;
  const means = new Float64Array(m);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < m; k++) means[k] += candidates[i].objectives[keys[k]];
  }
  if (n > 0) for (let k = 0; k < m; k++) means[k] /= n;

  const matrix = {};
  for (let a = 0; a < m; a++) {
    matrix[keys[a]] = {};
    for (let b = 0; b < m; b++) {
      if (a === b) {
        matrix[keys[a]][keys[b]] = 1;
        continue;
      }
      let num = 0;
      let da = 0;
      let db = 0;
      for (let i = 0; i < n; i++) {
        const va = candidates[i].objectives[keys[a]] - means[a];
        const vb = candidates[i].objectives[keys[b]] - means[b];
        num += va * vb;
        da += va * va;
        db += vb * vb;
      }
      const denom = Math.sqrt(da * db);
      matrix[keys[a]][keys[b]] = denom > 1e-12 ? Number((num / denom).toFixed(4)) : 0;
    }
  }
  return matrix;
}

export function normalizeParetoConfig(raw = {}) {
  const nHalton = clamp(Math.floor(Number(raw.nHalton ?? 16)), 4, 80);
  const nEvolve = clamp(Math.floor(Number(raw.nEvolve ?? 8)), 0, 48);
  const seedsPerCand = clamp(Math.floor(Number(raw.seedsPerCand ?? DEFAULT_SEEDS_PER_CAND)), 1, 16);
  const baseSeed = ((Number(raw.baseSeed ?? 2026) | 0) >>> 0) || 1;
  const ticks = clamp(Math.floor(Number(raw.ticks ?? DEFAULT_TICKS)), 100, TICKS_PER_RUN);
  const mutationSigma = clamp(Number(raw.mutationSigma ?? 0.14), 0.03, 0.35);
  const replaceSlot = clamp(Math.floor(Number(raw.replaceSlot ?? 0)), 0, 3);
  return {
    nHalton,
    nEvolve,
    seedsPerCand,
    baseSeed,
    ticks,
    years: ticks * YEARS_PER_TICK,
    mutationSigma,
    replaceSlot,
  };
}

// Evaluate one 7D candidate vector against 3 fixed opponents with CRN + Quadrant Rotation
export function evaluateCandidate(island, baseFactions, vectorArr, cfg, meta = {}) {
  const vec = vecToArr(vectorArr);
  const startProvs = baseFactions.map((f) => f.startProvince);
  const slot = cfg.replaceSlot;

  const shares = [];
  const meanShares = [];
  const happies = [];
  const wealths = [];
  const ginis = [];
  let survCount = 0;
  let winCount = 0;

  for (let k = 0; k < cfg.seedsPerCand; k++) {
    const seed = (cfg.baseSeed + k * SEED_STRIDE) >>> 0;
    const rot = k % 4;
    const factions = baseFactions.map((f, idx) => ({
      id: idx,
      lineageId: idx,
      startProvince: startProvs[(idx + rot) % 4],
      vector: idx === slot ? vec : vecToArr(f.vector),
    }));

    const res = runSimulation(island, {
      seed,
      factions,
      ticks: cfg.ticks,
      recordKeyframes: false,
    });

    const lin = res.lineages[slot];
    shares.push(lin.finalAreaShare);
    meanShares.push(lin.meanAreaShare);
    if (lin.survived) {
      survCount++;
      happies.push(lin.finalMedianHappy);
      wealths.push(lin.finalMedianWealth);
      ginis.push(lin.finalGini);
    } else {
      happies.push(0);
      wealths.push(0);
      ginis.push(1);
    }
    if (res.areaWinnerLineage === slot) winCount++;
  }

  const shareStats = summaryStats(shares);
  const meanShareStats = summaryStats(meanShares);
  const happyStats = summaryStats(happies);
  const wealthStats = summaryStats(wealths);
  const giniStats = summaryStats(ginis);

  const equality = clamp(1 - giniStats.mean, 0, 1);

  return {
    id: meta.id ?? "cand",
    label: meta.label ?? meta.id ?? "Candidate",
    source: meta.source ?? "halton", // "preset" | "halton" | "evolved"
    presetIndex: meta.presetIndex ?? null,
    vector: vec,
    vectorObj: arrToVecObj(vec),
    objectives: {
      share: shareStats.mean,
      happiness: happyStats.mean,
      wealth: wealthStats.mean,
      equality,
    },
    details: {
      meanShare: meanShareStats.mean,
      gini: giniStats.mean,
      survivalRate: survCount / cfg.seedsPerCand,
      winRate: winCount / cfg.seedsPerCand,
      shareStats,
      happyStats,
      wealthStats,
    },
    paretoRank: -1,
    crowdingDistance: 0,
    utopiaDistance: null,
  };
}

// Run full Quasi-Monte-Carlo + Evolutionary Pareto Frontier Scan
export function runParetoScan(island, baseFactions, rawCfg = {}, onProgress = null) {
  const cfg = normalizeParetoConfig(rawCfg);
  const totalSteps = 4 + cfg.nHalton + cfg.nEvolve;
  let doneSteps = 0;

  const candidates = [];

  // 1) Evaluate all 4 classic presets on the exact same CRN + rotation benchmark
  for (let p = 0; p < 4; p++) {
    const f = baseFactions[p];
    const cand = evaluateCandidate(island, baseFactions, vecToArr(f.vector), cfg, {
      id: `preset_${p}`,
      label: f.name_en || f.id || `Preset ${p}`,
      source: "preset",
      presetIndex: p,
    });
    candidates.push(cand);
    doneSteps++;
    if (onProgress) onProgress({ done: doneSteps, total: totalSteps, phase: "presets" });
  }

  // 2) Evaluate Halton low-discrepancy candidates across [0, 1]^7
  for (let h = 1; h <= cfg.nHalton; h++) {
    const vec = haltonPoint(h, 7, 0.03);
    const cand = evaluateCandidate(island, baseFactions, vec, cfg, {
      id: `halton_${h}`,
      label: `H-${h}`,
      source: "halton",
    });
    candidates.push(cand);
    doneSteps++;
    if (onProgress) onProgress({ done: doneSteps, total: totalSteps, phase: "halton" });
  }

  // Initial Pareto sorting before evolutionary refinement
  computeParetoLayers(candidates, OBJECTIVE_KEYS);

  // 3) Evolutionary refinement (mutate Rank-0 elites sorted by crowding distance)
  if (cfg.nEvolve > 0) {
    const evoRng = createRng((cfg.baseSeed ^ 0x9e3779b9) >>> 0);
    for (let e = 0; e < cfg.nEvolve; e++) {
      const elites = candidates
        .filter((c) => c.paretoRank === 0)
        .sort((a, b) => {
          const da = Number.isFinite(a.crowdingDistance) ? a.crowdingDistance : 1e9;
          const db = Number.isFinite(b.crowdingDistance) ? b.crowdingDistance : 1e9;
          return db - da;
        });
      const parentA = elites[e % elites.length];
      const parentB = elites.length > 1 ? elites[(e + 1 + evoRng.int(elites.length - 1)) % elites.length] : parentA;
      const childVec = new Array(7);
      for (let d = 0; d < 7; d++) {
        // Blend crossover + Gaussian-like perturbation (sum of 3 uniforms)
        const alpha = 0.25 + 0.5 * evoRng.next();
        const base = alpha * parentA.vector[d] + (1 - alpha) * parentB.vector[d];
        const noise = ((evoRng.next() + evoRng.next() + evoRng.next()) / 3 - 0.5) * 2 * cfg.mutationSigma;
        childVec[d] = clamp(base + noise, 0, 1);
      }
      const cand = evaluateCandidate(island, baseFactions, childVec, cfg, {
        id: `evolved_${e + 1}`,
        label: `E-${e + 1}`,
        source: "evolved",
      });
      candidates.push(cand);
      // Re-sort every 4 evolved candidates so later mutations build on new elites
      if ((e + 1) % 4 === 0 || e === cfg.nEvolve - 1) {
        computeParetoLayers(candidates, OBJECTIVE_KEYS);
      }
      doneSteps++;
      if (onProgress) onProgress({ done: doneSteps, total: totalSteps, phase: "evolve" });
    }
  }

  // Final Pareto sorting & analytics
  const layers = computeParetoLayers(candidates, OBJECTIVE_KEYS);
  const utopiaChampion = computeUtopiaChampion(candidates, OBJECTIVE_KEYS);
  const correlations = computeCorrelationMatrix(candidates, OBJECTIVE_KEYS);

  const champions = {};
  for (const k of OBJECTIVE_KEYS) {
    let best = candidates[0];
    for (let i = 1; i < candidates.length; i++) {
      if (candidates[i].objectives[k] > best.objectives[k]) best = candidates[i];
    }
    champions[k] = best.id;
  }

  // Preset audit: check if each classic preset is on the Rank-0 Pareto front or strictly dominated
  const presetAudit = [];
  for (let p = 0; p < 4; p++) {
    const presetCand = candidates[p];
    const dominators = candidates.filter(
      (c) => c.id !== presetCand.id && dominates(c.objectives, presetCand.objectives, OBJECTIVE_KEYS)
    );
    presetAudit.push({
      presetIndex: p,
      id: presetCand.id,
      paretoRank: presetCand.paretoRank,
      isParetoOptimal: presetCand.paretoRank === 0,
      dominatedByCount: dominators.length,
      topDominatorId: dominators.length > 0 ? dominators[0].id : null,
      objectives: presetCand.objectives,
    });
  }

  return {
    config: cfg,
    objectiveKeys: OBJECTIVE_KEYS,
    candidates,
    frontIds: layers.fronts[0].map((idx) => candidates[idx].id),
    frontSize: layers.fronts[0].length,
    utopiaChampionId: utopiaChampion ? utopiaChampion.id : null,
    champions,
    correlations,
    presetAudit,
  };
}

export function normalizeTournamentConfig(raw = {}) {
  const seedsPerMatch = clamp(Math.floor(Number(raw.seedsPerMatch ?? 4)), 1, 16);
  const baseSeed = ((Number(raw.baseSeed ?? 2026) | 0) >>> 0) || 1;
  const ticks = clamp(Math.floor(Number(raw.ticks ?? DEFAULT_TICKS)), 100, TICKS_PER_RUN);
  const cycleMargin = clamp(Number(raw.cycleMargin ?? 0.02), 0.001, 0.2);
  return {
    seedsPerMatch,
    baseSeed,
    ticks,
    years: ticks * YEARS_PER_TICK,
    cycleMargin,
  };
}

// Detect directed 3-cycles (Rock-Paper-Scissors intransitivity) in a 4x4 share matrix
export function detectCycles(duelShare, margin = 0.02) {
  const n = duelShare.length;
  const cycles = [];
  const seen = new Set();
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      if (b === a || duelShare[a][b] <= 0.5 + margin) continue;
      for (let c = 0; c < n; c++) {
        if (c === a || c === b) continue;
        if (duelShare[b][c] > 0.5 + margin && duelShare[c][a] > 0.5 + margin) {
          // Canonicalize cycle rotation by smallest node index
          const rot = a < b && a < c ? [a, b, c] : b < c ? [b, c, a] : [c, a, b];
          const key = rot.join("-");
          if (!seen.has(key)) {
            seen.add(key);
            cycles.push({
              cycle: rot,
              edges: [
                { from: rot[0], to: rot[1], share: duelShare[rot[0]][rot[1]] },
                { from: rot[1], to: rot[2], share: duelShare[rot[1]][rot[2]] },
                { from: rot[2], to: rot[0], share: duelShare[rot[2]][rot[0]] },
              ],
            });
          }
        }
      }
    }
  }
  return cycles;
}

// Run 4x4 Pairwise 2-vs-2 Duel Matrix + 4x4 1-vs-3 Invasion (ESS) Matrix
export function runTournamentMatrix(island, baseFactions, rawCfg = {}, onProgress = null) {
  const cfg = normalizeTournamentConfig(rawCfg);
  const startProvs = baseFactions.map((f) => f.startProvince);
  const vecs = baseFactions.map((f) => vecToArr(f.vector));

  const totalSteps = 6 + 12; // 6 unordered pairs (2-vs-2) + 12 ordered off-diagonal (1-vs-3)
  let doneSteps = 0;

  // 1) 4x4 Pairwise 2-vs-2 Duel Matrix (diagonal symmetric quadrants + swapped copy for exact antisymmetry)
  const duelShare = Array.from({ length: 4 }, () => [0.5, 0.5, 0.5, 0.5]);
  const duelWinRate = Array.from({ length: 4 }, () => [0.5, 0.5, 0.5, 0.5]);

  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      let shareISum = 0;
      let shareJSum = 0;
      let winsI = 0;
      let winsJ = 0;
      let draws = 0;
      let totalRuns = 0;

      for (let k = 0; k < cfg.seedsPerMatch; k++) {
        const seed = (cfg.baseSeed + k * SEED_STRIDE) >>> 0;
        // Run both quadrant orientations: (i at 0,2; j at 1,3) AND (j at 0,2; i at 1,3)
        for (let flip = 0; flip < 2; flip++) {
          const factions = [0, 1, 2, 3].map((slot) => {
            const isI = flip === 0 ? slot % 2 === 0 : slot % 2 === 1;
            return {
              id: slot,
              lineageId: slot,
              startProvince: startProvs[slot],
              vector: isI ? vecs[i] : vecs[j],
            };
          });
          const res = runSimulation(island, {
            seed,
            factions,
            ticks: cfg.ticks,
            recordKeyframes: false,
          });
          let sI = 0;
          let sJ = 0;
          for (let slot = 0; slot < 4; slot++) {
            const isI = flip === 0 ? slot % 2 === 0 : slot % 2 === 1;
            if (isI) sI += res.lineages[slot].finalAreaShare;
            else sJ += res.lineages[slot].finalAreaShare;
          }
          const norm = sI + sJ;
          const relI = norm > 1e-9 ? sI / norm : 0.5;
          const relJ = norm > 1e-9 ? sJ / norm : 0.5;
          shareISum += relI;
          shareJSum += relJ;
          if (relI > relJ + 1e-6) winsI++;
          else if (relJ > relI + 1e-6) winsJ++;
          else draws++;
          totalRuns++;
        }
      }

      duelShare[i][j] = shareISum / totalRuns;
      duelShare[j][i] = shareJSum / totalRuns;
      duelWinRate[i][j] = (winsI + 0.5 * draws) / totalRuns;
      duelWinRate[j][i] = (winsJ + 0.5 * draws) / totalRuns;

      doneSteps++;
      if (onProgress) onProgress({ done: doneSteps, total: totalSteps, phase: "duels" });
    }
  }

  // 2) 4x4 Invasion Matrix (1 mutant i vs 3 residents j, rotated across all 4 quadrants)
  const invasionShare = Array.from({ length: 4 }, () => [0.25, 0.25, 0.25, 0.25]);
  const invasionSurvival = Array.from({ length: 4 }, () => [1, 1, 1, 1]);

  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      if (i === j) continue;
      let mutShareSum = 0;
      let mutSurv = 0;
      let totalRuns = 0;

      for (let k = 0; k < cfg.seedsPerMatch; k++) {
        const seed = (cfg.baseSeed + k * SEED_STRIDE) >>> 0;
        const mutSlot = k % 4;
        const factions = [0, 1, 2, 3].map((slot) => ({
          id: slot,
          lineageId: slot,
          startProvince: startProvs[slot],
          vector: slot === mutSlot ? vecs[i] : vecs[j],
        }));
        const res = runSimulation(island, {
          seed,
          factions,
          ticks: cfg.ticks,
          recordKeyframes: false,
        });
        const lin = res.lineages[mutSlot];
        mutShareSum += lin.finalAreaShare;
        if (lin.survived) mutSurv++;
        totalRuns++;
      }

      invasionShare[i][j] = mutShareSum / totalRuns;
      invasionSurvival[i][j] = mutSurv / totalRuns;

      doneSteps++;
      if (onProgress) onProgress({ done: doneSteps, total: totalSteps, phase: "invasion" });
    }
  }

  // ESS status per ideology j: resident j is ESS if no mutant i != j grows beyond 0.25 + 0.02
  const essStatus = [0, 1, 2, 3].map((j) => {
    let maxInvaderShare = 0;
    let bestInvader = -1;
    const invaders = [];
    for (let i = 0; i < 4; i++) {
      if (i === j) continue;
      const sh = invasionShare[i][j];
      if (sh > maxInvaderShare) {
        maxInvaderShare = sh;
        bestInvader = i;
      }
      if (sh > 0.27) invaders.push({ invader: i, share: sh });
    }
    return {
      resident: j,
      isESS: invaders.length === 0,
      maxInvaderShare,
      bestInvader,
      invaders,
    };
  });

  // Round-robin summary ranking by mean duelShare
  const ranking = [0, 1, 2, 3]
    .map((i) => {
      let sum = 0;
      for (let j = 0; j < 4; j++) if (j !== i) sum += duelShare[i][j];
      return {
        lineage: i,
        meanDuelShare: sum / 3,
        meanInvasionPower:
          [0, 1, 2, 3].filter((j) => j !== i).reduce((acc, j) => acc + invasionShare[i][j], 0) / 3,
        isESS: essStatus[i].isESS,
      };
    })
    .sort((a, b) => b.meanDuelShare - a.meanDuelShare);

  const cycles = detectCycles(duelShare, cfg.cycleMargin);

  return {
    config: cfg,
    duelShare,
    duelWinRate,
    invasionShare,
    invasionSurvival,
    essStatus,
    ranking,
    cycles,
  };
}
