// Inselkronik Phase 17 (v2.9) — Zyklen & Rhythmen: Cliodynamics, Saekularzyklen & Spektralanalyse
// Pure ES module (browser + Node). Zero external dependencies.
// Uses frozen sim/insel_core.mjs and sim/island_gen.mjs directly (zero core changes).
// sim/custom_island.mjs (nicht eingefroren) liefert nur die Archipel-Geometrie (siehe TOPOLOGY_SOURCES).
// Zero ideology-specific branches. Zero Eszett.

import { runSimulation, TICKS_PER_RUN } from "./insel_core.mjs";
import { generateIsland } from "./island_gen.mjs";
import { createCustomSpec, buildCustomIsland } from "./custom_island.mjs";

const SEED_STRIDE = 1009;
const KEYFRAME_YEARS = 50;

export const SECULAR_TOPOLOGIES = Object.freeze(["continent", "archipelago", "ring_atoll", "mountain_spine"]);

// Der eingefrorene Generator sim/island_gen.mjs kennt nur "continent", "sym_continent",
// "twin_islands", "ring_atoll" und "resource_bottleneck". Unbekannte Namen (auch "archipelago")
// fallen dort still auf das Kontinent-Hoehenfeld zurueck. Damit die 4 Topologien wirklich
// verschieden sind, wird "archipelago" aus dem Skulptur-Preset "archipelago" von
// sim/custom_island.mjs gebaut; "mountain_spine" ist ein Alias auf "resource_bottleneck"
// (zentrales Gebirgsmassiv). Die uebrigen Namen werden unveraendert an generateIsland gereicht.
export const TOPOLOGY_SOURCES = Object.freeze({
  continent: "island_gen:continent",
  archipelago: "custom_island:archipelago",
  ring_atoll: "island_gen:ring_atoll",
  mountain_spine: "island_gen:resource_bottleneck",
  twin_islands: "island_gen:twin_islands",
  resource_bottleneck: "island_gen:resource_bottleneck",
  sym_continent: "island_gen:sym_continent",
});

export const SECULAR_PRESETS = Object.freeze({
  fast: Object.freeze({ ensembleSeeds: 12, ticks: TICKS_PER_RUN }),
  deep: Object.freeze({ ensembleSeeds: 24, ticks: TICKS_PER_RUN }),
});

export const PHASE_NAMES = Object.freeze(["expansion", "hegemony", "crisis", "fragmentation"]);

// Standard-Parameter der Phasen-Segmentierung (siehe segmentSecularPhases).
export const PHASE_PARAMS = Object.freeze({
  settleYear: 400, // Besiedlungs-Transiente (Jahr 0..350) wird uebersprungen
  window: 4, // 4 Keyframes = 200 Jahre Trendfenster
  flipMul: 1.25, // Krise: Flip-Rate >= 1.25 * Median der Flip-Rate
  drop: 0.05, // Krise: Hegemon-Anteil faellt >= 0.05 unter sein Maximum im Fenster
  hegShare: 0.4, // Hegemonie: Hegemon-Anteil >= 0.40 (Anteil an besiedelten Provinzen)
  rise: 0.03, // Expansion: Hegemon-Anteil steigt >= 0.03 im Fenster
  fragShare: 0.34, // Fragmentierung: Hegemon-Anteil < 0.34 ohne Wachstum
});

export const MACRO_SERIES = Object.freeze([
  "dominantShare",
  "flipRate",
  "population",
  "meanWealth",
  "wealthGini",
  "unrest",
  "elitePressure",
  "lineageEntropy",
  "activeFactions",
]);

// Leit-Folge-Paare (x, y): corr(lag) = corr(x[t], y[t + lag]); lag > 0 heisst x fuehrt y an.
export const LEAD_LAG_PAIRS = Object.freeze([
  ["elitePressure", "dominantShare"],
  ["wealthGini", "dominantShare"],
  ["unrest", "dominantShare"],
  ["population", "dominantShare"],
  ["elitePressure", "flipRate"],
  ["dominantShare", "flipRate"],
  ["unrest", "flipRate"],
]);

function round6(v) {
  return Number.isFinite(v) ? Number(v.toFixed(6)) : 0;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function mean(a) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return a.length ? s / a.length : 0;
}

function median(a) {
  if (!a.length) return 0;
  const v = Array.from(a).sort((x, y) => x - y);
  const m = v.length >> 1;
  return v.length & 1 ? v[m] : 0.5 * (v[m - 1] + v[m]);
}

function stdPop(a) {
  const m = mean(a);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m);
  return a.length ? Math.sqrt(s / a.length) : 0;
}

function pearson(a, b) {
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
  return den > 1e-15 ? clamp(num / den, -1, 1) : 0;
}

/** Kleinstquadrat-Gerade entfernen (nur fuer die Sensitivitaets-Variante des Spektrums). */
export function linearDetrend(series) {
  const n = series.length;
  if (n < 3) return Array.from(series, (v) => v - mean(series));
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sx += i;
    sy += series[i];
    sxx += i * i;
    sxy += i * series[i];
  }
  const den = n * sxx - sx * sx;
  const b = den !== 0 ? (n * sxy - sx * sy) / den : 0;
  const a = (sy - b * sx) / n;
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = series[i] - a - b * i;
  return out;
}

// ============================================================================
// 1. AUTOKORRELATION, PERIODOGRAMM & AR(1)-RED-NOISE-NULLMODELL
// ============================================================================

/**
 * Normierte Autokorrelation rho(k), k = 0..maxLag (rho(0) = 1), mittelwertbereinigt.
 */
export function computeAutocorrelation(series, maxLag = 20) {
  const n = series.length;
  const m = mean(series);
  let den = 0;
  for (let i = 0; i < n; i++) den += (series[i] - m) * (series[i] - m);
  const L = Math.max(0, Math.min(Math.floor(maxLag), n - 1));
  const acf = new Array(L + 1);
  for (let k = 0; k <= L; k++) {
    let num = 0;
    for (let i = 0; i + k < n; i++) num += (series[i] - m) * (series[i + k] - m);
    acf[k] = den > 1e-15 ? round6(num / den) : k === 0 ? 1 : 0;
  }
  return acf;
}

/** Lag-1-Autokorrelation als AR(1)-Schaetzung phi, geklemmt auf [-0.999, 0.999]. */
export function estimateAr1(series) {
  const acf = computeAutocorrelation(series, 1);
  return clamp(acf.length > 1 ? acf[1] : 0, -0.999, 0.999);
}

/** Analytisches AR(1)-Spektrum nach Gilman et al. 1963, f in Zyklen pro Abtastschritt. */
export function ar1RedNoiseSpectrum(phi, f) {
  return (1 - phi * phi) / (1 + phi * phi - 2 * phi * Math.cos(2 * Math.PI * f));
}

/**
 * Mittelwert-bereinigtes, Hann-gefenstertes Periodogramm (direkte DFT) mit analytischem
 * AR(1)-Red-Noise-Nullmodell.
 *
 * - Fenster: symmetrisches Hann w[i] = 0.5 * (1 - cos(2*pi*i/(N-1))).
 * - Periodogramm P(f_k) = |sum_i (x_i - mean) w_i exp(-2*pi*i*k*i/N)|^2, f_k = k/N, k = 1..floor(N/2).
 * - Red-Noise-Form R(f_k) nach Gilman et al. 1963 mit phi = rho(1).
 * - R wird so skaliert, dass sum_k R_skaliert = sum_k P (Leistungs-Normierung); das Verhaeltnis
 *   ratio(f_k) = P / R_skaliert ist damit normierungsunabhaengig.
 * - dominantPeriodYears: Periode des groessten Verhaeltnisses ratio (nicht des groessten P).
 * - Signifikanz: unter dem Nullmodell ist ratio_k annaehernd exponentialverteilt mit Mittel 1.
 *   Die 95%-Schwelle fuer das MAXIMUM ueber M Bins lautet -ln(1 - 0.95^(1/M)) (Bonferroni-artig,
 *   ohne Fenster-Korrelation). Ein Verhaeltnis > 3 allein ist bei ~45 Bins KEIN Beleg fuer einen Zyklus.
 * - spectralEntropy: normierte Shannon-Entropie von P / sum P ueber alle Bins, in [0, 1].
 */
export function computePeriodogramAndRedNoise(series, dt = KEYFRAME_YEARS, opts = {}) {
  const x = opts.detrend ? linearDetrend(series) : Array.from(series);
  const n = x.length;
  const dtYears = Number(dt) > 0 ? Number(dt) : 1;
  const nBins = Math.floor(n / 2);
  if (n < 4 || nBins < 1) {
    return {
      n,
      dt: dtYears,
      detrended: !!opts.detrend,
      phi: 0,
      frequencies: [],
      periodsYears: [],
      power: [],
      redNoise: [],
      ratio: [],
      dominantIndex: -1,
      dominantPeriodYears: 0,
      dominantPeriodYearsRefined: 0,
      dominantFrequency: 0,
      peakToRedNoise: 0,
      rawPeakPeriodYears: 0,
      spectralEntropy: 0,
      significanceThreshold95: 0,
      peakExceeds95: false,
      approxPeakPValue: 1,
    };
  }

  const m = mean(x);
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));

  const frequencies = new Array(nBins);
  const periodsYears = new Array(nBins);
  const power = new Array(nBins);
  for (let k = 1; k <= nBins; k++) {
    let re = 0;
    let im = 0;
    const ang = (2 * Math.PI * k) / n;
    for (let i = 0; i < n; i++) {
      const v = (x[i] - m) * w[i];
      re += v * Math.cos(ang * i);
      im -= v * Math.sin(ang * i);
    }
    power[k - 1] = re * re + im * im;
    frequencies[k - 1] = k / n;
    periodsYears[k - 1] = (n * dtYears) / k;
  }

  const phi = estimateAr1(x);
  const redShape = frequencies.map((f) => ar1RedNoiseSpectrum(phi, f));
  const sumP = power.reduce((a, b) => a + b, 0);
  const sumR = redShape.reduce((a, b) => a + b, 0);
  const scale = sumR > 1e-300 ? sumP / sumR : 0;
  const redNoise = redShape.map((r) => r * scale);
  const ratio = power.map((p, j) => (redNoise[j] > 1e-300 ? p / redNoise[j] : 0));

  let best = 0;
  let rawBest = 0;
  for (let j = 1; j < nBins; j++) {
    if (ratio[j] > ratio[best]) best = j;
    if (power[j] > power[rawBest]) rawBest = j;
  }

  let entropy = 0;
  if (sumP > 1e-300) {
    for (let j = 0; j < nBins; j++) {
      const p = power[j] / sumP;
      if (p > 0) entropy -= p * Math.log(p);
    }
    entropy /= Math.log(nBins > 1 ? nBins : 2);
  }

  // Sub-Bin-Verfeinerung: Parabel durch ln(ratio) an best-1, best, best+1 (nur innere Bins).
  let refinedBin = best + 1;
  if (best > 0 && best < nBins - 1) {
    const l0 = Math.log(Math.max(ratio[best - 1], 1e-300));
    const l1 = Math.log(Math.max(ratio[best], 1e-300));
    const l2 = Math.log(Math.max(ratio[best + 1], 1e-300));
    const den = l0 - 2 * l1 + l2;
    if (den < -1e-12) {
      const delta = (0.5 * (l0 - l2)) / den;
      if (Math.abs(delta) <= 0.5) refinedBin = best + 1 + delta;
    }
  }
  const refinedPeriod = (n * dtYears) / refinedBin;

  const threshold = -Math.log(1 - Math.pow(0.95, 1 / nBins));
  const peak = nBins ? ratio[best] : 0;
  const pSingle = Math.exp(-Math.max(0, peak));
  const pMax = 1 - Math.pow(1 - pSingle, nBins);

  return {
    n,
    dt: dtYears,
    detrended: !!opts.detrend,
    phi: round6(phi),
    frequencies: frequencies.map(round6),
    periodsYears: periodsYears.map(round6),
    power: power.map(round6),
    redNoise: redNoise.map(round6),
    ratio: ratio.map(round6),
    dominantIndex: best,
    dominantPeriodYears: round6(periodsYears[best]),
    dominantPeriodYearsRefined: round6(refinedPeriod),
    dominantFrequency: round6(frequencies[best]),
    peakToRedNoise: round6(peak),
    rawPeakPeriodYears: round6(periodsYears[rawBest]),
    spectralEntropy: round6(entropy),
    significanceThreshold95: round6(threshold),
    peakExceeds95: peak > threshold,
    approxPeakPValue: round6(pMax),
  };
}

// ============================================================================
// 2. LEIT-FOLGE-KREUZKORRELATION & PHASENRAUM-UMLAUFSINN
// ============================================================================

/**
 * Normierte Kreuzkorrelation corr(lag) = Pearson(x[t], y[t + lag]) fuer lag = -maxLag..+maxLag.
 * Vorzeichen-Konvention: lag > 0 bedeutet, dass x dem Verlauf von y vorauslaeuft (x fuehrt y an);
 * lag < 0 bedeutet, dass y x vorauslaeuft. Beispiel: y[t] = x[t - 2] (y folgt x um 2) -> bestLag = +2.
 * bestLag maximiert corr(lag); bei Gleichstand gewinnt der kleinere Betrag |lag|.
 */
export function computeLeadLagCrossCorrelation(x, y, maxLag = 10) {
  const n = Math.min(x.length, y.length);
  const L = Math.max(0, Math.min(Math.floor(maxLag), n - 2));
  const lags = [];
  const correlations = [];
  let bestLag = 0;
  let bestCorr = -Infinity;
  for (let lag = -L; lag <= L; lag++) {
    const a = [];
    const b = [];
    for (let t = 0; t < n; t++) {
      const u = t + lag;
      if (u < 0 || u >= n) continue;
      a.push(x[t]);
      b.push(y[u]);
    }
    const c = a.length >= 3 ? pearson(a, b) : 0;
    lags.push(lag);
    correlations.push(round6(c));
    if (c > bestCorr + 1e-12 || (Math.abs(c - bestCorr) <= 1e-12 && Math.abs(lag) < Math.abs(bestLag))) {
      bestCorr = c;
      bestLag = lag;
    }
  }
  let zeroIdx = lags.indexOf(0);
  return {
    lags,
    correlations,
    bestLag,
    bestCorr: round6(Number.isFinite(bestCorr) ? bestCorr : 0),
    corrAtZero: round6(zeroIdx >= 0 ? correlations[zeroIdx] : 0),
    convention: "corr(lag) = corr(x[t], y[t+lag]); lag > 0: x fuehrt y an",
  };
}

/**
 * Umlaufsinn im Phasenraum (x, y): signierte Flaeche der geschlossenen Trajektorie
 * (Shoelace-Formel, Schlusskante vom letzten zum ersten Punkt).
 * signedArea > 0: Gegenuhrzeigersinn, signedArea < 0: Uhrzeigersinn.
 * normalizedCurl = signedArea / (sd(x) * sd(y)); ein einfacher Einheitskreis gegen den
 * Uhrzeigersinn ergibt etwa 2*pi = 6.28.
 * Fuer mittelwertbereinigte Reihen gilt signedArea = 0.5 * sum_t x[t] * (y[t+1] - y[t-1]),
 * also ein Mass fuer die Quadratur (90-Grad-Phasenverschiebung) zwischen x und y.
 */
export function computePhaseLoopCurl(x, y) {
  const n = Math.min(x.length, y.length);
  if (n < 3) return { signedArea: 0, normalizedCurl: 0, direction: "none", n };
  let a2 = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    a2 += x[i] * y[j] - x[j] * y[i];
  }
  const signedArea = 0.5 * a2;
  const sx = stdPop(Array.from(x).slice(0, n));
  const sy = stdPop(Array.from(y).slice(0, n));
  const norm = sx * sy > 1e-15 ? signedArea / (sx * sy) : 0;
  const direction = norm > 1e-9 ? "counterclockwise" : norm < -1e-9 ? "clockwise" : "none";
  return { signedArea: round6(signedArea), normalizedCurl: round6(norm), direction, n };
}

// ============================================================================
// 3. MAKRO-REIHEN AUS DEN KEYFRAMES
// ============================================================================

function giniOf(values) {
  const v = Array.from(values).sort((a, b) => a - b);
  const n = v.length;
  if (n <= 1) return 0;
  let s = 0;
  let wsum = 0;
  for (let i = 0; i < n; i++) {
    s += v[i];
    wsum += (i + 1) * v[i];
  }
  if (s <= 1e-9) return 0;
  return clamp((2 * wsum) / (n * s) - (n + 1) / n, 0, 1);
}

/**
 * Extrahiert die Makro-Reihen aus den Keyframes von insel_core.mjs.
 * dominantShare = groesster Ideologie-Anteil an den besiedelten Provinzen (owner >= 0).
 * flipRate = Anteil aller Provinzen, deren Ideologie sich seit dem vorigen Keyframe geaendert hat.
 */
export function extractMacroSeries(keyframes) {
  const F = keyframes.length;
  const out = {
    years: new Array(F),
    dominantShare: new Array(F),
    flipRate: new Array(F),
    population: new Array(F),
    meanWealth: new Array(F),
    wealthGini: new Array(F),
    unrest: new Array(F),
    elitePressure: new Array(F),
    lineageEntropy: new Array(F),
    activeFactions: new Array(F),
    settledFraction: new Array(F),
    lineageShares: [new Array(F), new Array(F), new Array(F), new Array(F)],
  };
  let prevLin = null;
  for (let f = 0; f < F; f++) {
    const kf = keyframes[f];
    const N = kf.owner.length;
    const lin = new Int8Array(N);
    const cnt = [0, 0, 0, 0];
    let owned = 0;
    let pop = 0;
    let wealth = 0;
    let unrest = 0;
    const factions = new Set();
    for (let p = 0; p < N; p++) {
      const fac = kf.owner[p];
      let L = -1;
      if (fac >= 0) {
        factions.add(fac);
        L = fac < kf.lineage.length ? kf.lineage[fac] : -1;
      }
      lin[p] = L;
      if (L >= 0 && L <= 3) {
        cnt[L]++;
        owned++;
      }
      const pp = kf.pop[p];
      pop += pp;
      wealth += kf.wealth[p] * pp;
      unrest += kf.unrest[p] * pp;
    }
    let flips = 0;
    if (prevLin) {
      for (let p = 0; p < N; p++) if (prevLin[p] !== lin[p]) flips++;
    }
    prevLin = lin;

    const shares = cnt.map((c) => (owned > 0 ? c / owned : 0));
    let H = 0;
    for (const s of shares) if (s > 0) H -= s * Math.log(s);
    H /= Math.log(4);

    let ep = 0;
    let ec = 0;
    for (let s = 0; s < kf.elitePressure.length; s++) {
      if (kf.lineage[s] >= 0) {
        ep += kf.elitePressure[s];
        ec++;
      }
    }

    out.years[f] = kf.year;
    out.dominantShare[f] = Math.max(...shares);
    out.flipRate[f] = f === 0 ? 0 : flips / N;
    out.population[f] = pop;
    out.meanWealth[f] = pop > 1e-9 ? wealth / pop : 0;
    out.wealthGini[f] = giniOf(kf.wealth);
    out.unrest[f] = pop > 1e-9 ? unrest / pop : 0;
    out.elitePressure[f] = ec > 0 ? ep / ec : 0;
    out.lineageEntropy[f] = H;
    out.activeFactions[f] = factions.size;
    out.settledFraction[f] = N > 0 ? owned / N : 0;
    for (let L = 0; L < 4; L++) out.lineageShares[L][f] = shares[L];
  }
  return out;
}

// ============================================================================
// 4. PHASEN-SEGMENTIERUNG (EXPANSION, HEGEMONIE, KRISE, FRAGMENTIERUNG)
// ============================================================================

function classifyCv(cv, count) {
  if (count < 3) return "zu_wenige_intervalle";
  if (cv < 0.9) return "quasi_periodisch";
  if (cv <= 1.1) return "poisson_artig";
  return "geclustert";
}

/**
 * Klassifiziert jeden Keyframe in eine von 4 strukturellen Phasen.
 * Regeln (in dieser Prioritaet, Parameter siehe PHASE_PARAMS), W = window:
 *  1. crisis: flipRate[f] >= flipMul * Median(flipRate) UND max(dom[f-W..f]) - dom[f] >= drop
 *  2. hegemony: dom[f] >= hegShare UND dom[f] - dom[f-W] >= -drop/2
 *  3. expansion: dom[f] - dom[f-W] >= rise
 *  4. fragmentation: dom[f] < fragShare
 *  5. sonst: vorherige Phase (nach einer Krise -> fragmentation)
 * Krisen-Ereignis = Eintritt in die Phase "crisis". Vor settleYear gilt "expansion" (Besiedlung),
 * diese Frames zaehlen nicht fuer Uebergaenge und Krisen.
 * Uebergibt man ein Objekt { years, dominantShare, flipRate } statt Keyframes, wird es direkt genutzt.
 */
export function segmentSecularPhases(keyframes, params = {}) {
  const P = { ...PHASE_PARAMS, ...params };
  const macro = Array.isArray(keyframes) ? extractMacroSeries(keyframes) : keyframes;
  const years = macro.years;
  const dom = macro.dominantShare;
  const flip = macro.flipRate;
  const F = years.length;

  let s0 = 0;
  while (s0 < F && years[s0] < P.settleYear) s0++;
  if (s0 > F - 4) s0 = Math.max(0, F - 4);

  const medFlip = median(flip.slice(Math.min(F - 1, s0 + 1)));
  const phases = new Array(F).fill("expansion");
  const crisisEvents = [];
  let state = "expansion";
  for (let f = s0; f < F; f++) {
    const lo = Math.max(s0, f - P.window);
    let mx = dom[f];
    for (let k = lo; k < f; k++) if (dom[k] > mx) mx = dom[k];
    const dd = dom[f] - dom[lo];
    const drop = mx - dom[f];
    let next;
    if (flip[f] >= P.flipMul * medFlip && drop >= P.drop && f > lo) next = "crisis";
    else if (dom[f] >= P.hegShare && dd >= -P.drop / 2) next = "hegemony";
    else if (dd >= P.rise) next = "expansion";
    else if (dom[f] < P.fragShare) next = "fragmentation";
    else next = state === "crisis" ? "fragmentation" : state;
    if (next === "crisis" && state !== "crisis") {
      crisisEvents.push({ frame: f, year: years[f], dominantShare: round6(dom[f]), drop: round6(drop), flipRate: round6(flip[f]) });
    }
    state = next;
    phases[f] = next;
  }

  const occupancy = {};
  for (const p of PHASE_NAMES) occupancy[p] = 0;
  let counted = 0;
  const counts = PHASE_NAMES.map(() => PHASE_NAMES.map(() => 0));
  for (let f = s0; f < F; f++) {
    occupancy[phases[f]]++;
    counted++;
    if (f + 1 < F) counts[PHASE_NAMES.indexOf(phases[f])][PHASE_NAMES.indexOf(phases[f + 1])]++;
  }
  for (const p of PHASE_NAMES) occupancy[p] = round6(counted ? occupancy[p] / counted : 0);
  const transitionMatrix = counts.map((row) => {
    const s = row.reduce((a, b) => a + b, 0);
    return row.map((v) => round6(s > 0 ? v / s : 0));
  });

  // Kanonische Umlaufrichtung expansion -> hegemony -> crisis -> fragmentation -> expansion
  let forward = 0;
  let backward = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      if (i === j) continue;
      if ((j - i + 4) % 4 === 1) forward += counts[i][j];
      if ((i - j + 4) % 4 === 1) backward += counts[i][j];
    }
  }

  const waits = [];
  for (let i = 1; i < crisisEvents.length; i++) waits.push(crisisEvents[i].year - crisisEvents[i - 1].year);
  const wMean = mean(waits);
  const wStd = stdPop(waits);
  const cv = waits.length >= 2 && wMean > 0 ? wStd / wMean : 0;

  return {
    years: Array.from(years),
    phases,
    startFrame: s0,
    medianFlipRate: round6(medFlip),
    occupancy,
    crisisEvents,
    crisisCount: crisisEvents.length,
    interCrisisWaits: waits,
    interCrisis: {
      count: waits.length,
      meanYears: round6(wMean),
      medianYears: round6(median(waits)),
      cv: round6(cv),
      regime: classifyCv(cv, waits.length),
    },
    transitionCounts: counts,
    transitionMatrix,
    canonicalFlow: {
      forward,
      backward,
      directionIndex: round6(forward + backward > 0 ? (forward - backward) / (forward + backward) : 0),
    },
    params: P,
  };
}

// ============================================================================
// 5. EINZEL-LAUF-ANALYSE
// ============================================================================

export function buildSecularIsland(topology, seed) {
  if (topology === "archipelago") {
    return buildCustomIsland(createCustomSpec("archipelago"), seed);
  }
  if (topology === "mountain_spine") {
    return generateIsland("resource_bottleneck", seed);
  }
  return generateIsland(topology, seed);
}

function analysisStartFrame(years, settleYear) {
  let s0 = 0;
  while (s0 < years.length && years[s0] < settleYear) s0++;
  return s0 > years.length - 8 ? Math.max(0, years.length - 8) : s0;
}

/**
 * Einzel-Lauf-Analyse ueber alle Keyframes (0..5'000 J.).
 * Spektren, Lead-Lag und Phasenraum werden ab settleYear (Standard 400 J.) ausgewertet,
 * weil die Besiedlungs-Transiente einen kuenstlichen Trend erzeugt.
 */
export function analyzeSecularCyclesRun({
  topology = "continent",
  seed = 42,
  presetVectors,
  ticks = TICKS_PER_RUN,
  island: prebuiltIsland = null,
  maxLag = 10,
  settleYear = PHASE_PARAMS.settleYear,
  phaseParams = {},
} = {}) {
  if (!presetVectors || presetVectors.length < 4) {
    throw new Error("analyzeSecularCyclesRun requires 4 presetVectors");
  }
  const island = prebuiltIsland || buildSecularIsland(topology, seed);
  const factions = presetVectors.slice(0, 4).map((vector, idx) => ({
    id: idx,
    lineageId: idx,
    startProvince: island.startCapitals[idx],
    vector,
  }));
  const sim = runSimulation(island, { seed, ticks, factions, recordKeyframes: true });
  const keyframes = sim.keyframes || [];
  const macro = extractMacroSeries(keyframes);
  const F = macro.years.length;
  const s0 = analysisStartFrame(macro.years, settleYear);
  const dt = F > 1 ? macro.years[1] - macro.years[0] : KEYFRAME_YEARS;

  const spectra = {};
  const spectraDetrended = {};
  const autocorrelation = {};
  for (const key of MACRO_SERIES) {
    const seg = macro[key].slice(s0);
    const sp = computePeriodogramAndRedNoise(seg, dt);
    spectra[key] = {
      phi: sp.phi,
      dominantIndex: sp.dominantIndex,
      dominantPeriodYears: sp.dominantPeriodYears,
      peakToRedNoise: sp.peakToRedNoise,
      spectralEntropy: sp.spectralEntropy,
      significanceThreshold95: sp.significanceThreshold95,
      peakExceeds95: sp.peakExceeds95,
      approxPeakPValue: sp.approxPeakPValue,
      ratio: sp.ratio,
      power: sp.power,
      redNoise: sp.redNoise,
    };
    const sd = computePeriodogramAndRedNoise(seg, dt, { detrend: true });
    spectraDetrended[key] = {
      phi: sd.phi,
      dominantPeriodYears: sd.dominantPeriodYears,
      peakToRedNoise: sd.peakToRedNoise,
      peakExceeds95: sd.peakExceeds95,
      ratio: sd.ratio,
    };
    autocorrelation[key] = computeAutocorrelation(seg, Math.min(30, seg.length - 1));
  }
  const periodsYears = computePeriodogramAndRedNoise(macro.dominantShare.slice(s0), dt).periodsYears;

  const leadLag = {};
  const phaseLoops = {};
  for (const [xk, yk] of LEAD_LAG_PAIRS) {
    const x = linearDetrend(macro[xk].slice(s0));
    const y = linearDetrend(macro[yk].slice(s0));
    const name = xk + "->" + yk;
    leadLag[name] = computeLeadLagCrossCorrelation(x, y, maxLag);
    phaseLoops[name] = computePhaseLoopCurl(x, y);
  }

  const phases = segmentSecularPhases(macro, { settleYear, ...phaseParams });

  const chronicleCounts = {};
  for (const ev of sim.chronicle || []) chronicleCounts[ev.type] = (chronicleCounts[ev.type] || 0) + 1;

  const series = { years: macro.years.slice() };
  for (const key of MACRO_SERIES) series[key] = macro[key].map(round6);
  series.settledFraction = macro.settledFraction.map(round6);

  return {
    topology,
    topologySource: TOPOLOGY_SOURCES[topology] || "island_gen:" + topology,
    seed,
    nFrames: F,
    dt,
    analysisStartFrame: s0,
    analysisStartYear: macro.years[s0],
    series,
    periodsYears,
    spectra,
    spectraDetrended,
    autocorrelation,
    leadLag,
    phaseLoops,
    phases: {
      phases: phases.phases,
      startFrame: phases.startFrame,
      occupancy: phases.occupancy,
      crisisEvents: phases.crisisEvents,
      crisisCount: phases.crisisCount,
      interCrisisWaits: phases.interCrisisWaits,
      interCrisis: phases.interCrisis,
      transitionCounts: phases.transitionCounts,
      transitionMatrix: phases.transitionMatrix,
      canonicalFlow: phases.canonicalFlow,
    },
    chronicleCounts,
    hegemonyCollapses: sim.hegemonyCollapses,
  };
}

// ============================================================================
// 6. MULTI-SEED-ENSEMBLE
// ============================================================================

/**
 * Multi-Seed-Ensemble. opts.mode = "fast" (12 Seeds) oder "deep" (24 Seeds); opts.nSeeds ueberschreibt.
 */
export function runSecularCyclesEnsemble({
  topology = "continent",
  baseSeed = 42,
  presetVectors,
  mode = "fast",
  nSeeds = null,
  ticks = TICKS_PER_RUN,
  maxLag = 10,
  settleYear = PHASE_PARAMS.settleYear,
} = {}) {
  if (!presetVectors || presetVectors.length < 4) {
    throw new Error("runSecularCyclesEnsemble requires 4 presetVectors");
  }
  const preset = SECULAR_PRESETS[mode === "deep" ? "deep" : "fast"];
  const S = Math.max(1, Math.floor(nSeeds ?? preset.ensembleSeeds));

  const runs = [];
  for (let s = 0; s < S; s++) {
    runs.push(
      analyzeSecularCyclesRun({
        topology,
        seed: baseSeed + s * SEED_STRIDE,
        presetVectors,
        ticks,
        maxLag,
        settleYear,
      })
    );
  }

  const periodsYears = runs[0].periodsYears;
  const spectra = {};
  for (const key of MACRO_SERIES) {
    const nBins = periodsYears.length;
    const meanRatio = new Array(nBins).fill(0);
    const meanRatioDet = new Array(nBins).fill(0);
    const domPeriods = [];
    const peaks = [];
    let exceed = 0;
    let exceedDet = 0;
    let phiSum = 0;
    let entSum = 0;
    for (const r of runs) {
      const sp = r.spectra[key];
      for (let j = 0; j < nBins; j++) {
        meanRatio[j] += sp.ratio[j] / S;
        meanRatioDet[j] += r.spectraDetrended[key].ratio[j] / S;
      }
      domPeriods.push(sp.dominantPeriodYears);
      peaks.push(sp.peakToRedNoise);
      if (sp.peakExceeds95) exceed++;
      if (r.spectraDetrended[key].peakExceeds95) exceedDet++;
      phiSum += sp.phi;
      entSum += sp.spectralEntropy;
    }
    let bi = 0;
    let biDet = 0;
    for (let j = 1; j < nBins; j++) {
      if (meanRatio[j] > meanRatio[bi]) bi = j;
      if (meanRatioDet[j] > meanRatioDet[biDet]) biDet = j;
    }
    // Wie oft trifft die dominante Periode der Einzellaeufe denselben Bin (+-1 Bin)?
    let agree = 0;
    for (const r of runs) if (Math.abs(r.spectra[key].dominantIndex - bi) <= 1) agree++;
    spectra[key] = {
      meanPhi: round6(phiSum / S),
      meanSpectralEntropy: round6(entSum / S),
      ensemblePeakPeriodYears: round6(periodsYears[bi]),
      ensemblePeakRatio: round6(meanRatio[bi]),
      ensemblePeakPeriodYearsDetrended: round6(periodsYears[biDet]),
      ensemblePeakRatioDetrended: round6(meanRatioDet[biDet]),
      medianRunDominantPeriodYears: round6(median(domPeriods)),
      meanRunPeakToRedNoise: round6(mean(peaks)),
      maxRunPeakToRedNoise: round6(Math.max(...peaks)),
      runsExceeding95: exceed,
      runsExceeding95Detrended: exceedDet,
      runPeakAgreementFraction: round6(agree / S),
      significanceThreshold95: round6(runs[0].spectra[key].significanceThreshold95),
      meanRatio: meanRatio.map(round6),
      meanRatioDetrended: meanRatioDet.map(round6),
      runDominantPeriods: domPeriods,
    };
  }

  const leadLag = {};
  const phaseLoops = {};
  for (const [xk, yk] of LEAD_LAG_PAIRS) {
    const name = xk + "->" + yk;
    const lags = runs[0].leadLag[name].lags;
    const curve = new Array(lags.length).fill(0);
    const seedBestLags = [];
    let curlSum = 0;
    let ccw = 0;
    for (const r of runs) {
      r.leadLag[name].correlations.forEach((c, i) => (curve[i] += c / S));
      seedBestLags.push(r.leadLag[name].bestLag);
      curlSum += r.phaseLoops[name].normalizedCurl;
      if (r.phaseLoops[name].normalizedCurl > 0) ccw++;
    }
    let bi = 0;
    for (let i = 1; i < curve.length; i++) if (curve[i] > curve[bi]) bi = i;
    const zeroIdx = lags.indexOf(0);
    leadLag[name] = {
      lags,
      meanCurve: curve.map(round6),
      bestLag: lags[bi],
      bestCorr: round6(curve[bi]),
      corrAtZero: round6(zeroIdx >= 0 ? curve[zeroIdx] : 0),
      medianSeedBestLag: median(seedBestLags),
      seedBestLags,
    };
    const mc = curlSum / S;
    phaseLoops[name] = {
      meanNormalizedCurl: round6(mc),
      direction: mc > 1e-9 ? "counterclockwise" : mc < -1e-9 ? "clockwise" : "none",
      counterclockwiseFraction: round6(ccw / S),
    };
  }

  const counts = PHASE_NAMES.map(() => PHASE_NAMES.map(() => 0));
  const occupancy = {};
  for (const p of PHASE_NAMES) occupancy[p] = 0;
  const waits = [];
  let crisisTotal = 0;
  let forward = 0;
  let backward = 0;
  for (const r of runs) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) counts[i][j] += r.phases.transitionCounts[i][j];
    for (const p of PHASE_NAMES) occupancy[p] += r.phases.occupancy[p] / S;
    for (const w of r.phases.interCrisisWaits) waits.push(w);
    crisisTotal += r.phases.crisisCount;
    forward += r.phases.canonicalFlow.forward;
    backward += r.phases.canonicalFlow.backward;
  }
  for (const p of PHASE_NAMES) occupancy[p] = round6(occupancy[p]);
  const transitionMatrix = counts.map((row) => {
    const s = row.reduce((a, b) => a + b, 0);
    return row.map((v) => round6(s > 0 ? v / s : 0));
  });
  const wMean = mean(waits);
  const cv = waits.length >= 2 && wMean > 0 ? stdPop(waits) / wMean : 0;

  return {
    topology,
    topologySource: TOPOLOGY_SOURCES[topology] || "island_gen:" + topology,
    baseSeed,
    mode: mode === "deep" ? "deep" : "fast",
    nSeeds: S,
    seeds: runs.map((r) => r.seed),
    analysisStartYear: runs[0].analysisStartYear,
    periodsYears,
    spectra,
    leadLag,
    phaseLoops,
    phases: {
      occupancy,
      transitionCounts: counts,
      transitionMatrix,
      crisisEventsTotal: crisisTotal,
      crisisEventsPerRun: round6(crisisTotal / S),
      interCrisis: {
        count: waits.length,
        meanYears: round6(wMean),
        medianYears: round6(median(waits)),
        cv: round6(cv),
        regime: classifyCv(cv, waits.length),
      },
      canonicalFlow: {
        forward,
        backward,
        directionIndex: round6(forward + backward > 0 ? (forward - backward) / (forward + backward) : 0),
      },
    },
  };
}
