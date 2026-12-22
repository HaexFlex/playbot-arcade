// Inselkronik v2.0 - Physiktreue Fluss- & Diplomatie-Analyse (Handel, Migration, Diplomatie)
// Strikt non-invasiv: liest Keyframes aus sim/insel_core.mjs, veraendert PHASE3_FREEZE nicht.
// 0 Ideologie-Sonderregeln: alles folgt aus den 7-Achsen-Vektoren, Ressourcen, Epoche und Geometrie.

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Identische Epochen-Kuestengewichtung wie in sim/insel_core.mjs (Epoche 1..4)
function coastEpochWeight(theta) {
  const t = clamp(theta, 0, 1) * 3.0;
  const i0 = Math.min(2, Math.floor(t));
  const f = t - i0;
  const cw = [0.10, 0.15, 0.40, 0.20];
  return cw[i0] + (cw[i0 + 1] - cw[i0]) * f;
}

// Euklidischer Abstand zweier 7-Achsen-Regelvektoren, normiert auf [0, 1]
function vectorDistance(u, v) {
  let s = 0;
  for (let i = 0; i < 7; i++) {
    const d = u[i] - v[i];
    s += d * d;
  }
  return Math.sqrt(s / 7);
}

// Wohlfahrts-Proxy konsistent mit sim/insel_core.mjs (wTerm + Unruhe)
function welfareProxy(w, unr) {
  const wTerm = w / (1.35 + w);
  return clamp(0.46 * wTerm + 0.34 * (1 - unr) + 0.14, 0.05, 0.98);
}

// Berechnet Kontrollpunkt fuer eine leicht geschwungene quadratische Bezierkurve
function curveControl(x1, y1, x2, y2, bend) {
  const mx = 0.5 * (x1 + x2);
  const my = 0.5 * (y1 + y2);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1e-6;
  return {
    cx: mx + (-dy / len) * bend,
    cy: my + (dx / len) * bend,
  };
}

// Nach aussen (Richtung Ozean) gewölbte Seekurve
function seaCurveControl(x1, y1, x2, y2) {
  const mx = 0.5 * (x1 + x2);
  const my = 0.5 * (y1 + y2);
  const r = Math.hypot(mx, my);
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const push = Math.min(0.42, 0.16 + 0.28 * dist);
  if (r > 0.08) {
    return {
      cx: clamp(mx + (mx / r) * push, -0.96, 0.96),
      cy: clamp(my + (my / r) * push, -0.96, 0.96),
    };
  }
  const c = curveControl(x1, y1, x2, y2, push);
  return { cx: clamp(c.cx, -0.96, 0.96), cy: clamp(c.cy, -0.96, 0.96) };
}

const AXES = ["tax", "coll", "cent", "open", "mil", "trad", "exp"];

function normalizeVec(v) {
  if (!v) return [0.4, 0.4, 0.4, 0.5, 0.4, 0.4, 0.4];
  if (Array.isArray(v) || ArrayBuffer.isView(v)) {
    return [v[0] ?? 0.4, v[1] ?? 0.4, v[2] ?? 0.4, v[3] ?? 0.5, v[4] ?? 0.4, v[5] ?? 0.4, v[6] ?? 0.4];
  }
  return AXES.map((k, idx) => (typeof v[k] === "number" ? v[k] : idx === 3 ? 0.5 : 0.4));
}

function getLineageVectors(factions) {
  const vecs = [null, null, null, null];
  for (let i = 0; i < factions.length; i++) {
    const f = factions[i];
    const lid = f.lineageId ?? f.id ?? i;
    if (lid >= 0 && lid < 4 && !vecs[lid]) {
      vecs[lid] = normalizeVec(f.vector);
    }
  }
  const fallback = [0.4, 0.4, 0.4, 0.5, 0.4, 0.4, 0.4];
  for (let l = 0; l < 4; l++) {
    if (!vecs[l]) vecs[l] = fallback;
  }
  return vecs;
}

/**
 * Analysiert Handel, Migration und Diplomatie fuer einen einzelnen Keyframe.
 * @param {object} island - Ausgabe von generateIsland() oder buildCustomIsland()
 * @param {object} kf - Keyframe aus runSimulation({ recordKeyframes: true })
 * @param {Array} factions - Fraktions-Konfigurationen mit .lineageId und .vector
 */
export function analyzeKeyframeFlows(island, kf, factions) {
  const N = island.nProvinces ?? island.x.length;
  const { x, y, coast, adjOffsets, adjNeighbors } = island;
  const { owner, pop, wealth, unrest, lineage, tech, elitePressure } = kf;
  const vecs = getLineageVectors(factions);

  // 1) Linien-Aggregate (Flaeche, Bevoelkerung, Schwerpunkt, Kuestenhub, Max-Tech)
  const provCount = new Int32Array(4);
  const popSum = new Float64Array(4);
  const wealthSum = new Float64Array(4);
  const unrestSum = new Float64Array(4);
  const welfareSum = new Float64Array(4);
  const cxSum = new Float64Array(4);
  const cySum = new Float64Array(4);
  const maxTech = new Float64Array(4);
  const meanElite = new Float64Array(4);
  const eliteCnt = new Int32Array(4);
  const hubs = [null, null, null, null];

  const provLin = new Int8Array(N);
  const provWelfare = new Float32Array(N);

  for (let p = 0; p < N; p++) {
    const s = owner[p];
    if (s < 0) {
      provLin[p] = -1;
      continue;
    }
    const L = lineage[s];
    if (L < 0 || L > 3) {
      provLin[p] = -1;
      continue;
    }
    provLin[p] = L;
    const pp = pop[p];
    const wp = wealth[p];
    const up = unrest[p];
    const wf = welfareProxy(wp, up);
    provWelfare[p] = wf;

    provCount[L]++;
    popSum[L] += pp;
    wealthSum[L] += wp * pp;
    unrestSum[L] += up * pp;
    welfareSum[L] += wf * pp;
    cxSum[L] += x[p] * pp;
    cySum[L] += y[p] * pp;

    if (s < tech.length && tech[s] > maxTech[L]) maxTech[L] = tech[s];
    if (elitePressure && s < elitePressure.length) {
      meanElite[L] += elitePressure[s];
      eliteCnt[L]++;
    }

    // Kuestenhub: hoechstes Produkt aus Kueste * Wohlstand * Bevoelkerung
    if (coast[p] > 0.18) {
      const score = coast[p] * (0.4 + wp) * (0.4 + pp);
      if (!hubs[L] || score > hubs[L].score) {
        hubs[L] = { prov: p, x: x[p], y: y[p], score, coast: coast[p] };
      }
    }
  }

  const lineageStats = [];
  let hegemonLineage = -1;
  let maxAreaShare = 0;
  for (let L = 0; L < 4; L++) {
    const alive = provCount[L] > 0;
    const areaShare = provCount[L] / N;
    if (areaShare > maxAreaShare) {
      maxAreaShare = areaShare;
      if (areaShare > 0.55) hegemonLineage = L;
    }
    const denom = popSum[L] > 1e-6 ? popSum[L] : 1;
    lineageStats.push({
      lineageId: L,
      alive,
      provinces: provCount[L],
      areaShare,
      pop: popSum[L],
      meanWealth: alive ? wealthSum[L] / denom : 0,
      meanUnrest: alive ? unrestSum[L] / denom : 0,
      meanWelfare: alive ? welfareSum[L] / denom : 0,
      maxTech: maxTech[L],
      elitePressure: eliteCnt[L] > 0 ? meanElite[L] / eliteCnt[L] : 0,
      cx: alive ? cxSum[L] / denom : 0,
      cy: alive ? cySum[L] / denom : 0,
      coastalHub: hubs[L],
    });
  }

  // 2) Paar-Akkumulatoren fuer Landhandel & Migration ueber gemeinsame Grenzen
  // Indizes: pairIdx(a, b) mit a < b in 0..3 -> 6 Paare: (0,1)=0, (0,2)=1, (0,3)=2, (1,2)=3, (1,3)=4, (2,3)=5
  const pairMap = [
    [-1, 0, 1, 2],
    [0, -1, 3, 4],
    [1, 3, -1, 5],
    [2, 4, 5, -1],
  ];
  const pairs = [
    [0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3],
  ];

  const landVol = new Float64Array(6);
  const borderCount = new Int32Array(6);
  const bAx = new Float64Array(6);
  const bAy = new Float64Array(6);
  const bBx = new Float64Array(6);
  const bBy = new Float64Array(6);
  const bW = new Float64Array(6);

  // Gerichtete Migration: migAB[k] = Fluss von a -> b, migBA[k] = Fluss von b -> a
  const migAB = new Float64Array(6);
  const migBA = new Float64Array(6);
  const migGapSum = new Float64Array(6);
  const migEdges = new Int32Array(6);
  const mFromX = new Float64Array(6);
  const mFromY = new Float64Array(6);
  const mToX = new Float64Array(6);
  const mToY = new Float64Array(6);
  const provMigNet = new Float32Array(N);

  for (let p = 0; p < N; p++) {
    const lp = provLin[p];
    if (lp < 0) continue;
    const uP = vecs[lp];
    const openP = uP[3];
    const collP = uP[1];
    const a0 = adjOffsets[p];
    const a1 = adjOffsets[p + 1];

    for (let e = a0; e < a1; e++) {
      const q = adjNeighbors[e];
      if (q <= p) continue; // jede ungerichtete Kante genau einmal
      const lq = provLin[q];
      if (lq < 0 || lq === lp) continue;

      const a = lp < lq ? lp : lq;
      const b = lp < lq ? lq : lp;
      const k = pairMap[a][b];
      const pa = lp < lq ? p : q;
      const pb = lp < lq ? q : p;

      const uQ = vecs[lq];
      const openQ = uQ[3];
      const collQ = uQ[1];
      const meanOpen = 0.5 * (openP + openQ);
      const meanColl = 0.5 * (collP + collQ);
      const meanUnr = 0.5 * (unrest[p] + unrest[q]);

      borderCount[k]++;

      // Landhandel konsistent mit insel_core.mjs tradeBonus
      const wGeo = Math.sqrt(Math.max(0.05, wealth[p] * wealth[q]));
      const popGeo = Math.sqrt(Math.max(0.05, pop[p] * pop[q]));
      const edgeTrade =
        0.28 *
        meanOpen *
        (1 + 0.40 * (1 - meanColl)) *
        wGeo *
        popGeo *
        (1 - 0.35 * meanUnr);

      landVol[k] += edgeTrade;
      const tw = edgeTrade + 0.05;
      bAx[k] += x[pa] * tw;
      bAy[k] += y[pa] * tw;
      bBx[k] += x[pb] * tw;
      bBy[k] += y[pb] * tw;
      bW[k] += tw;

      // Migration ("Abstimmung mit den Fuessen") konsistent mit insel_core.mjs
      const wfA = provWelfare[pa];
      const wfB = provWelfare[pb];
      const openA = vecs[a][3];
      const openB = vecs[b][3];
      if (openA > 0.30 || openB > 0.30) {
        if (wfB > wfA + 0.04) {
          const flow = 0.04 * (openA + openB) * (wfB - wfA) * pop[pa];
          migAB[k] += flow;
          migGapSum[k] += (wfB - wfA) * flow;
          migEdges[k]++;
          mFromX[k] += x[pa] * flow;
          mFromY[k] += y[pa] * flow;
          mToX[k] += x[pb] * flow;
          mToY[k] += y[pb] * flow;
          provMigNet[pa] -= flow;
          provMigNet[pb] += flow;
        } else if (wfA > wfB + 0.04) {
          const flow = 0.04 * (openA + openB) * (wfA - wfB) * pop[pb];
          migBA[k] += flow;
          migGapSum[k] += (wfA - wfB) * flow;
          migEdges[k]++;
          mFromX[k] += x[pb] * flow;
          mFromY[k] += y[pb] * flow;
          mToX[k] += x[pa] * flow;
          mToY[k] += y[pa] * flow;
          provMigNet[pb] -= flow;
          provMigNet[pa] += flow;
        }
      }
    }
  }

  // 3) Handelskorridore (Land + See) und Migrationsstroeme buendeln
  const tradeFlows = [];
  const migrationFlows = [];
  const diplomacy = [];

  let totalLandTrade = 0;
  let totalSeaTrade = 0;
  let totalMigration = 0;
  let activePacts = 0;
  let activeCoalitions = 0;
  let activeRivalries = 0;

  for (let k = 0; k < 6; k++) {
    const [a, b] = pairs[k];
    const stA = lineageStats[a];
    const stB = lineageStats[b];
    if (!stA.alive || !stB.alive) continue;

    const uA = vecs[a];
    const uB = vecs[b];
    const meanOpen = 0.5 * (uA[3] + uB[3]);
    const meanColl = 0.5 * (uA[1] + uB[1]);

    // Landhandel-Korridor
    const lv = landVol[k];
    if (borderCount[k] > 0 && lv > 0.08) {
      totalLandTrade += lv;
      const invW = 1 / (bW[k] || 1);
      // Anker leicht Richtung Linien-Schwerpunkt ziehen, damit der Pfeil gut lesbar bleibt
      const x1 = 0.60 * (bAx[k] * invW) + 0.40 * stA.cx;
      const y1 = 0.60 * (bAy[k] * invW) + 0.40 * stA.cy;
      const x2 = 0.60 * (bBx[k] * invW) + 0.40 * stB.cx;
      const y2 = 0.60 * (bBy[k] * invW) + 0.40 * stB.cy;
      const ctrl = curveControl(x1, y1, x2, y2, 0.09);
      tradeFlows.push({
        a,
        b,
        kind: "land",
        volume: lv,
        borderCount: borderCount[k],
        x1, y1, x2, y2,
        cx: ctrl.cx, cy: ctrl.cy,
      });
    }

    // Seehandel-Route zwischen Kuestenhubs (Epoche-3-Seehandels-Multiplikator!)
    let sv = 0;
    if (stA.coastalHub && stB.coastalHub && meanOpen > 0.18) {
      const mA = 0.7 + 1.6 * coastEpochWeight(stA.maxTech);
      const mB = 0.7 + 1.6 * coastEpochWeight(stB.maxTech);
      sv =
        0.55 *
        meanOpen *
        (1 + 0.40 * (1 - meanColl)) *
        Math.sqrt(stA.coastalHub.score * stB.coastalHub.score) *
        0.5 * (mA + mB);
      if (sv > 0.12) {
        totalSeaTrade += sv;
        const x1 = stA.coastalHub.x;
        const y1 = stA.coastalHub.y;
        const x2 = stB.coastalHub.x;
        const y2 = stB.coastalHub.y;
        const ctrl = seaCurveControl(x1, y1, x2, y2);
        tradeFlows.push({
          a,
          b,
          kind: "sea",
          volume: sv,
          borderCount: 0,
          x1, y1, x2, y2,
          cx: ctrl.cx, cy: ctrl.cy,
        });
      }
    }

    // Netto-Migration (a -> b positiv, b -> a negativ)
    const netMig = migAB[k] - migBA[k];
    const absMig = Math.abs(netMig);
    if (absMig > 0.015) {
      totalMigration += absMig;
      const from = netMig >= 0 ? a : b;
      const to = netMig >= 0 ? b : a;
      const stFrom = lineageStats[from];
      const stTo = lineageStats[to];
      const totFlow = migAB[k] + migBA[k] || 1;
      const avgGap = migGapSum[k] / totFlow;
      const ctrl = curveControl(stFrom.cx, stFrom.cy, stTo.cx, stTo.cy, -0.11);
      migrationFlows.push({
        from,
        to,
        volume: absMig,
        welfareGap: avgGap,
        borderCount: borderCount[k],
        x1: stFrom.cx,
        y1: stFrom.cy,
        x2: stTo.cx,
        y2: stTo.cy,
        cx: ctrl.cx,
        cy: ctrl.cy,
      });
    }

    // Diplomatie-Haltung (0 Ideologie-Branches: rein aus Vektorabstand, Grenzreibung, Handel, Hegemonie)
    const pairTrade = lv + sv;
    const vDist = vectorDistance(uA, uB);
    const meanMil = 0.5 * (uA[4] + uB[4]);
    const meanExp = 0.5 * (uA[6] + uB[6]);
    const borderFactor = clamp(borderCount[k] / 12, 0, 1);
    const tradeFactor = clamp(pairTrade / (pairTrade + 3.5), 0, 1);

    let cooperation = clamp(
      0.42 * meanOpen + 0.44 * tradeFactor + 0.14 * (1 - vDist) - 0.18 * meanMil,
      0,
      1
    );
    let tension = clamp(
      0.34 * borderFactor + 0.30 * (0.5 * (meanMil + meanExp)) + 0.24 * vDist + 0.12 * Math.abs(stA.areaShare - stB.areaShare) - 0.18 * tradeFactor,
      0,
      1
    );

    let stance = "neutral";
    let hegemonTarget = -1;
    if (hegemonLineage >= 0 && a !== hegemonLineage && b !== hegemonLineage) {
      stance = "coalition";
      hegemonTarget = hegemonLineage;
      cooperation = Math.max(cooperation, 0.78);
      tension = Math.min(tension, 0.25);
      activeCoalitions++;
    } else if (hegemonLineage === a || hegemonLineage === b) {
      stance = "rivalry";
      hegemonTarget = hegemonLineage;
      tension = Math.max(tension, 0.75);
      activeRivalries++;
    } else if (cooperation >= 0.50 && tension < 0.52 && pairTrade >= 0.55) {
      stance = "trade_pact";
      activePacts++;
    } else if (tension >= 0.52 && borderCount[k] > 0) {
      stance = "rivalry";
      activeRivalries++;
    }

    diplomacy.push({
      a,
      b,
      stance,
      tension,
      cooperation,
      tradeVolume: pairTrade,
      landTrade: lv,
      seaTrade: sv,
      netMigration: netMig,
      borderCount: borderCount[k],
      hegemonTarget,
      ideoDistance: vDist,
    });
  }

  tradeFlows.sort((u, v) => v.volume - u.volume);
  migrationFlows.sort((u, v) => v.volume - u.volume);

  return {
    year: kf.year,
    tick: kf.tick,
    lineageStats,
    hegemonLineage,
    tradeFlows,
    migrationFlows,
    provMigNet,
    diplomacy,
    totals: {
      totalLandTrade,
      totalSeaTrade,
      totalTrade: totalLandTrade + totalSeaTrade,
      totalMigration,
      activePacts,
      activeCoalitions,
      activeRivalries,
    },
  };
}

/**
 * Analysiert alle Keyframes eines Laufs (typisch 101 Keyframes in < 25 ms).
 */
export function analyzeTimelineFlows(island, keyframes, factions) {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const n = keyframes.length;
  const years = new Int32Array(n);
  const landTrade = new Float32Array(n);
  const seaTrade = new Float32Array(n);
  const totalTrade = new Float32Array(n);
  const migration = new Float32Array(n);
  const pacts = new Uint8Array(n);
  const coalitions = new Uint8Array(n);
  const rivalries = new Uint8Array(n);

  let maxTrade = -1, maxTradeYear = 0;
  let maxSeaTrade = -1, maxSeaTradeYear = 0;
  let maxMigration = -1, maxMigrationYear = 0;
  let coalitionFrames = 0;
  let firstCoalitionYear = -1;
  let firstCoalitionTarget = -1;

  for (let i = 0; i < n; i++) {
    const res = analyzeKeyframeFlows(island, keyframes[i], factions);
    years[i] = res.year;
    landTrade[i] = res.totals.totalLandTrade;
    seaTrade[i] = res.totals.totalSeaTrade;
    totalTrade[i] = res.totals.totalTrade;
    migration[i] = res.totals.totalMigration;
    pacts[i] = res.totals.activePacts;
    coalitions[i] = res.totals.activeCoalitions;
    rivalries[i] = res.totals.activeRivalries;

    if (res.totals.totalTrade > maxTrade) {
      maxTrade = res.totals.totalTrade;
      maxTradeYear = res.year;
    }
    if (res.totals.totalSeaTrade > maxSeaTrade) {
      maxSeaTrade = res.totals.totalSeaTrade;
      maxSeaTradeYear = res.year;
    }
    if (res.totals.totalMigration > maxMigration) {
      maxMigration = res.totals.totalMigration;
      maxMigrationYear = res.year;
    }
    if (res.totals.activeCoalitions > 0) {
      coalitionFrames++;
      if (firstCoalitionYear < 0) {
        firstCoalitionYear = res.year;
        firstCoalitionTarget = res.hegemonLineage;
      }
    }
  }

  const highlights = [];
  if (maxTrade > 0.5) {
    highlights.push({ year: maxTradeYear, type: "trade_peak", value: +maxTrade.toFixed(2) });
  }
  if (maxSeaTrade > 0.5) {
    highlights.push({ year: maxSeaTradeYear, type: "maritime_peak", value: +maxSeaTrade.toFixed(2) });
  }
  if (maxMigration > 0.05) {
    highlights.push({ year: maxMigrationYear, type: "migration_wave", value: +maxMigration.toFixed(3) });
  }
  if (firstCoalitionYear >= 0) {
    highlights.push({
      year: firstCoalitionYear,
      type: "coalition_formed",
      targetLineage: firstCoalitionTarget,
      durationYears: coalitionFrames * 50,
    });
  }
  highlights.sort((a, b) => a.year - b.year);

  const elapsedMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
  return {
    frameCount: n,
    elapsedMs,
    series: { years, landTrade, seaTrade, totalTrade, migration, pacts, coalitions, rivalries },
    peaks: {
      maxTradeYear,
      maxTrade,
      maxSeaTradeYear,
      maxSeaTrade,
      maxMigrationYear,
      maxMigration,
      coalitionYears: coalitionFrames * 50,
    },
    highlights,
  };
}
