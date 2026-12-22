// Inselkronik — Single Source of Truth Simulation Engine (Pure JS + TypedArrays)
// Zero ideology-specific branches. All dynamics are smooth functions of the 7 continuous rule axes.
// 240 provinces, 1 tick = 5 years, 1000 ticks = 5000 years.

import { createRng } from "./prng.mjs";

export const TICKS_PER_RUN = 1000;
export const YEARS_PER_TICK = 5;
export const MAX_FACTIONS = 8;
export const KEYFRAME_INTERVAL = 10; // every 50 years -> 101 keyframes

export const AXIS_NAMES = ["tax", "coll", "cent", "open", "mil", "trad", "exp"];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Smooth epoch resource weights (fert, ore, coast, innov) from tech in [0, 1]
const EPOCH_W = [
  [0.70, 0.10, 0.10, 0.10], // Epoch 1: Agrarian (tech 0.00)
  [0.35, 0.40, 0.15, 0.10], // Epoch 2: Metallurgy & Empires (tech 0.33)
  [0.20, 0.20, 0.40, 0.20], // Epoch 3: Maritime Trade (tech 0.66)
  [0.15, 0.15, 0.20, 0.50], // Epoch 4: Innovation Era (tech 1.00)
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

// Allocation-free Gini over buf[0..count-1] using native Float32Array.sort()
function computeGiniInPlace(buf, count) {
  if (count <= 1) return 0;
  const view = buf.subarray(0, count);
  view.sort();
  let sum = 0;
  let weighted = 0;
  for (let i = 0; i < count; i++) {
    const v = view[i];
    sum += v;
    weighted += (i + 1) * v;
  }
  if (sum <= 1e-9) return 0;
  return clamp((2 * weighted) / (count * sum) - (count + 1) / count, 0, 1);
}

function computeMedianInPlace(buf, count) {
  if (count <= 0) return 0;
  const view = buf.subarray(0, count);
  view.sort();
  const mid = count >> 1;
  return count & 1 ? view[mid] : 0.5 * (view[mid - 1] + view[mid]);
}

/**
 * Run one 5000-year simulation on an island.
 * @param {object} island - from generateIsland()
 * @param {object} config - { seed, factions: [{ id, lineageId, startProvince, vector }], recordKeyframes?, ticks? }
 */
export function runSimulation(island, config) {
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
  };
}
