/**
 * Hallwerk — Phase 5a: Spatial Acoustic Field Mapping & Phased-Array Beamforming (Pure ESM)
 *
 * Purely additive layer on top of frozen sim/fdtd_core.mjs (ENGINE_FREEZE untouched).
 * All metrics are explicitly 2D floor-plan model quantities (cylindrical spreading p ~ r^-1/2).
 */

import { FdtdGrid, MAT_AIR, ricker } from "./fdtd_core.mjs";

const EPS_ENERGY = 1e-30;

/**
 * Hann-windowed cosine tone burst for narrowband beamforming / directivity tests.
 * Zero outside [0, duration], where duration = cycles / freqHz.
 */
export function hannToneBurst(t, freqHz, cycles = 5) {
  const dur = cycles / freqHz;
  if (t < 0.0 || t > dur) return 0.0;
  const win = 0.5 * (1.0 - Math.cos((2.0 * Math.PI * t) / dur));
  return win * Math.sin(2.0 * Math.PI * freqHz * t);
}

/**
 * Build a linear phased array of N acoustic point sources on the FDTD grid.
 *
 * Convention:
 * - Array line lies along unit vector t = (-sin(axisAngle), cos(axisAngle))
 *   so that broadside (steerDeg = 0) points along normal n = (cos(axisAngle), sin(axisAngle)).
 *   For default axisAngle = 0: array is vertical (along y), broadside points in +x,
 *   and positive steerDeg steers toward +y (angle theta = axisAngle + steerRad).
 * - Element k has offset s_k = (k - (N-1)/2) * spacingMeters along t.
 * - Positive delay tau_k = (s_k * sin(steerRad)) / c + tauShift >= 0 ensures causal firing,
 *   so waves from all elements arrive in phase along direction (cos(axis+steer), sin(axis+steer)).
 */
export function buildPhasedArray({
  cx,
  cy,
  dx,
  c = 343.0,
  numElements = 7,
  spacingMeters = 0.24,
  steerDeg = 0.0,
  axisAngleDeg = 0.0,
  window = "uniform",
} = {}) {
  const n = Math.max(1, Math.round(numElements));
  const steerRad = (steerDeg * Math.PI) / 180.0;
  const axisRad = (axisAngleDeg * Math.PI) / 180.0;
  // Normal (broadside) and tangent (array line)
  const nxVec = Math.cos(axisRad);
  const nyVec = Math.sin(axisRad);
  const txVec = -nyVec;
  const tyVec = nxVec;

  const rawDelays = [];
  const rawWeights = [];
  const offsets = [];
  for (let k = 0; k < n; k++) {
    const s = (k - 0.5 * (n - 1)) * spacingMeters;
    offsets.push(s);
    // Wave traveling along u = cos(steer)*n + sin(steer)*t has phase advance +s*sin(steer)/c
    // for element at +s*t, so we delay element k by -s*sin(steer)/c (shifted to be >= 0).
    rawDelays.push((s * Math.sin(steerRad)) / c);
    if (window === "hann" && n > 1) {
      // Raised Hann (0.12 pedestal + 0.88 Hann) avoids zeroing the two outer elements
      const w = 0.12 + 0.88 * 0.5 * (1.0 - Math.cos((2.0 * Math.PI * k) / (n - 1)));
      rawWeights.push(w);
    } else {
      rawWeights.push(1.0);
    }
  }

  const minDelay = Math.min(...rawDelays);
  const sumW = rawWeights.reduce((a, b) => a + b, 0) || 1.0;

  const elements = [];
  for (let k = 0; k < n; k++) {
    const s = offsets[k];
    const xCell = Math.round(cx + (s * txVec) / dx);
    const yCell = Math.round(cy + (s * tyVec) / dx);
    elements.push({
      index: k,
      x: xCell,
      y: yCell,
      offsetMeters: s,
      delaySec: rawDelays[k] - minDelay,
      weight: rawWeights[k] / sumW,
    });
  }

  return {
    numElements: n,
    spacingMeters,
    steerDeg,
    axisAngleDeg,
    window,
    cx,
    cy,
    dx,
    c,
    broadsideAngleDeg: axisAngleDeg,
    targetAngleDeg: axisAngleDeg + steerDeg,
    elements,
  };
}

/**
 * Analytical far-field array factor |AF(theta)| (normalized to 1 at steering peak)
 * for a linear array at angle thetaRad relative to broadside.
 */
export function analyticalArrayFactor(thetaRad, arrayCfg, freqHz) {
  const { elements, steerDeg, c = 343.0 } = arrayCfg;
  const steerRad = (steerDeg * Math.PI) / 180.0;
  const k0 = (2.0 * Math.PI * freqHz) / c;
  let re = 0.0;
  let im = 0.0;
  let wSum = 0.0;
  for (const el of elements) {
    const phase = k0 * el.offsetMeters * (Math.sin(thetaRad) - Math.sin(steerRad));
    re += el.weight * Math.cos(phase);
    im += el.weight * Math.sin(phase);
    wSum += el.weight;
  }
  return wSum > 0 ? Math.hypot(re, im) / wSum : 0.0;
}

/**
 * Normalize single-source or multi-source descriptor into an element list.
 */
function normalizeSources(sourceSpec) {
  if (Array.isArray(sourceSpec)) {
    return sourceSpec.map((s, idx) => ({
      index: idx,
      x: Math.round(s.x),
      y: Math.round(s.y),
      delaySec: s.delaySec ?? 0.0,
      weight: s.weight ?? 1.0 / sourceSpec.length,
    }));
  }
  if (sourceSpec && Array.isArray(sourceSpec.elements)) {
    return sourceSpec.elements;
  }
  return [
    {
      index: 0,
      x: Math.round(sourceSpec.x),
      y: Math.round(sourceSpec.y),
      delaySec: 0.0,
      weight: 1.0,
    },
  ];
}

function percentileSorted(sorted, q) {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.min(sorted.length - 1, lo + 1);
  const frac = pos - lo;
  return sorted[lo] * (1.0 - frac) + sorted[hi] * frac;
}

/**
 * Compute full 2D spatial acoustic field maps (SPL, C80, D50, Peak) in ONE memory-lean FDTD pass.
 *
 * @param {FdtdGrid} grid         Freshly configured FdtdGrid (walls/materials set, p=u=v=0)
 * @param {object|Array} source   { x, y } single source OR buildPhasedArray() result OR element array
 * @param {object} [opts]
 * @param {number} [opts.durationSec=0.60]   Total simulation time in seconds
 * @param {number} [opts.f0=320]             Source center frequency in Hz
 * @param {string} [opts.waveform="ricker"]  "ricker" | "toneburst"
 * @param {number} [opts.cycles=5]           Cycles for toneburst waveform
 * @param {number} [opts.excludeRadiusMeters=0.60] Source near-field exclusion radius for room stats
 * @param {number} [opts.c80ClampDb=30]      Symmetric clamp for C80 where late energy vanishes
 * @param {function} [opts.onProgress]       Optional callback (step, nSteps) every 100 steps
 */
export function computeSpatialFieldMap(grid, source, opts = {}) {
  const {
    durationSec = 0.60,
    f0 = 320.0,
    waveform = "ricker",
    cycles = 5,
    excludeRadiusMeters = 0.60,
    c80ClampDb = 30.0,
    onProgress = null,
  } = opts;

  const { nx, ny, dx, dt, c, mat } = grid;
  const np = nx * ny;
  const sources = normalizeSources(source);
  const nSteps = Math.max(1, Math.round(durationSec / dt));

  // Source onset / peak time for direct-path arrival reference
  const rickerT0 = 1.5 / f0;
  const burstHalfDur = (0.5 * cycles) / f0;
  const maxDelay = sources.reduce((m, s) => Math.max(m, s.delaySec), 0.0);
  const tPeakSrc = waveform === "toneburst" ? burstHalfDur + 0.5 * maxDelay : rickerT0 + 0.5 * maxDelay;

  // Source centroid for near-field exclusion mask
  let srcCx = 0.0;
  let srcCy = 0.0;
  for (const s of sources) {
    srcCx += s.x;
    srcCy += s.y;
  }
  srcCx /= sources.length;
  srcCy /= sources.length;

  // Precompute per-cell step cutoffs for 50 ms and 80 ms after geometric direct arrival
  const step50 = new Int32Array(np);
  const step80 = new Int32Array(np);
  const isAir = new Uint8Array(np);

  for (let j = 0; j < ny; j++) {
    const row = j * nx;
    for (let i = 0; i < nx; i++) {
      const idx = row + i;
      if (mat[idx] !== MAT_AIR) continue;
      isAir[idx] = 1;
      // Distance to nearest source element
      let minDist2 = Infinity;
      for (let k = 0; k < sources.length; k++) {
        const ddx = i - sources[k].x;
        const ddy = j - sources[k].y;
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 < minDist2) minDist2 = d2;
      }
      const distMeters = Math.sqrt(minDist2) * dx;
      const tArr = tPeakSrc + distMeters / c;
      step50[idx] = Math.round((tArr + 0.050) / dt);
      step80[idx] = Math.round((tArr + 0.080) / dt);
    }
  }

  const eTotal = new Float64Array(np);
  const eEarly50 = new Float64Array(np);
  const eEarly80 = new Float64Array(np);
  const peakAbs = new Float64Array(np);

  const nSrc = sources.length;
  const srcIdx = new Int32Array(nSrc);
  const srcDelay = new Float64Array(nSrc);
  const srcWeight = new Float64Array(nSrc);
  for (let k = 0; k < nSrc; k++) {
    const sx = Math.max(0, Math.min(nx - 1, sources[k].x));
    const sy = Math.max(0, Math.min(ny - 1, sources[k].y));
    srcIdx[k] = sy * nx + sx;
    srcDelay[k] = sources[k].delaySec;
    srcWeight[k] = sources[k].weight;
  }

  const tStart = performance.now();
  const p = grid.p;

  for (let n = 0; n < nSteps; n++) {
    const t = n * dt;
    grid.step(-1, -1, 0.0);

    // Inject all soft sources (identical to FdtdGrid.step stage 4)
    for (let k = 0; k < nSrc; k++) {
      const tk = t - srcDelay[k];
      let val = 0.0;
      if (waveform === "toneburst") {
        val = hannToneBurst(tk, f0, cycles);
      } else {
        val = ricker(tk, rickerT0, f0);
      }
      if (val !== 0.0) {
        p[srcIdx[k]] += srcWeight[k] * val;
      }
    }

    // Accumulate spatial energy maps over air cells
    for (let idx = 0; idx < np; idx++) {
      if (isAir[idx] === 0) continue;
      const pv = p[idx];
      const ap = pv < 0 ? -pv : pv;
      const e = pv * pv;
      eTotal[idx] += e;
      if (n <= step50[idx]) eEarly50[idx] += e;
      if (n <= step80[idx]) eEarly80[idx] += e;
      if (ap > peakAbs[idx]) peakAbs[idx] = ap;
    }

    if (onProgress && (n % 100 === 0 || n === nSteps - 1)) {
      onProgress(n + 1, nSteps);
    }
  }

  const elapsedMs = performance.now() - tStart;

  // Compute mean energy over interior air cells outside source exclusion radius
  const exclCells2 = (excludeRadiusMeters / dx) ** 2;
  let sumE = 0.0;
  let countValid = 0;
  for (let j = 0; j < ny; j++) {
    const row = j * nx;
    for (let i = 0; i < nx; i++) {
      const idx = row + i;
      if (isAir[idx] === 0) continue;
      const ddx = i - srcCx;
      const ddy = j - srcCy;
      if (ddx * ddx + ddy * ddy < exclCells2) continue;
      sumE += eTotal[idx];
      countValid++;
    }
  }
  const refEnergy = countValid > 0 ? Math.max(sumE / countValid, EPS_ENERGY) : EPS_ENERGY;

  const splDb = new Float32Array(np).fill(NaN);
  const c80Db = new Float32Array(np).fill(NaN);
  const d50Pct = new Float32Array(np).fill(NaN);
  const peakDb = new Float32Array(np).fill(NaN);

  const validSpl = [];
  const validC80 = [];
  const validD50 = [];
  let c80OptimalCount = 0;
  let d50SpeechCount = 0;

  for (let j = 0; j < ny; j++) {
    const row = j * nx;
    for (let i = 0; i < nx; i++) {
      const idx = row + i;
      if (isAir[idx] === 0) continue;

      const et = Math.max(eTotal[idx], EPS_ENERGY);
      const e50 = eEarly50[idx];
      const e80 = eEarly80[idx];
      const eLate80 = Math.max(et - e80, 0.0);

      const lp = 10.0 * Math.log10(et / refEnergy);
      let c80;
      if (eLate80 <= EPS_ENERGY) {
        c80 = c80ClampDb;
      } else if (e80 <= EPS_ENERGY) {
        c80 = -c80ClampDb;
      } else {
        c80 = Math.max(-c80ClampDb, Math.min(c80ClampDb, 10.0 * Math.log10(e80 / eLate80)));
      }
      const d50 = Math.max(0.0, Math.min(100.0, (100.0 * e50) / et));
      const pk = 20.0 * Math.log10(Math.max(peakAbs[idx], 1e-15));

      splDb[idx] = lp;
      c80Db[idx] = c80;
      d50Pct[idx] = d50;
      peakDb[idx] = pk;

      const ddx = i - srcCx;
      const ddy = j - srcCy;
      if (ddx * ddx + ddy * ddy >= exclCells2) {
        validSpl.push(lp);
        validC80.push(c80);
        validD50.push(d50);
        if (c80 >= -2.0 && c80 <= 4.0) c80OptimalCount++;
        if (d50 >= 50.0) d50SpeechCount++;
      }
    }
  }

  const summarize = (arr) => {
    if (arr.length === 0) {
      return { mean: NaN, std: NaN, min: NaN, p10: NaN, median: NaN, p90: NaN, max: NaN, rangeP90P10: NaN };
    }
    const sorted = arr.slice().sort((a, b) => a - b);
    let sum = 0.0;
    for (let i = 0; i < sorted.length; i++) sum += sorted[i];
    const mean = sum / sorted.length;
    let varSum = 0.0;
    for (let i = 0; i < sorted.length; i++) {
      const d = sorted[i] - mean;
      varSum += d * d;
    }
    const p10 = percentileSorted(sorted, 0.10);
    const p90 = percentileSorted(sorted, 0.90);
    return {
      mean,
      std: Math.sqrt(varSum / sorted.length),
      min: sorted[0],
      p10,
      median: percentileSorted(sorted, 0.50),
      p90,
      max: sorted[sorted.length - 1],
      rangeP90P10: p90 - p10,
    };
  };

  const splStats = summarize(validSpl);
  const c80Stats = summarize(validC80);
  const d50Stats = summarize(validD50);

  return {
    nx,
    ny,
    dx,
    dt,
    nSteps,
    durationSec,
    f0,
    waveform,
    elapsedMs,
    refEnergy,
    validAirCells: validSpl.length,
    sources,
    eTotal,
    eEarly80,
    splDb,
    c80Db,
    d50Pct,
    peakDb,
    isAir,
    uniformity: {
      spl: splStats,
      c80: c80Stats,
      d50: d50Stats,
      c80OptimalSharePct: validSpl.length > 0 ? (100.0 * c80OptimalCount) / validSpl.length : 0.0,
      d50SpeechSharePct: validSpl.length > 0 ? (100.0 * d50SpeechCount) / validSpl.length : 0.0,
    },
  };
}

/**
 * Measure mean energy, SPL (dB), C80 (dB), D50 (%) inside a rectangular cell zone [x0..x1, y0..y1].
 * Coordinates may be given in grid cells (default) or meters (inMeters: true).
 */
export function measureZone(fieldMap, rect, { inMeters = false } = {}) {
  const { nx, ny, dx, isAir, eTotal, eEarly80, splDb, c80Db, d50Pct, refEnergy } = fieldMap;
  const scale = inMeters ? 1.0 / dx : 1.0;
  const i0 = Math.max(0, Math.min(nx - 1, Math.round(Math.min(rect.x0, rect.x1) * scale)));
  const i1 = Math.max(0, Math.min(nx - 1, Math.round(Math.max(rect.x0, rect.x1) * scale)));
  const j0 = Math.max(0, Math.min(ny - 1, Math.round(Math.min(rect.y0, rect.y1) * scale)));
  const j1 = Math.max(0, Math.min(ny - 1, Math.round(Math.max(rect.y0, rect.y1) * scale)));

  let count = 0;
  let sumE = 0.0;
  let sumE80 = 0.0;
  let sumSpl = 0.0;
  let sumC80 = 0.0;
  let sumD50 = 0.0;
  let maxSpl = -Infinity;

  for (let j = j0; j <= j1; j++) {
    const row = j * nx;
    for (let i = i0; i <= i1; i++) {
      const idx = row + i;
      if (isAir[idx] === 0) continue;
      count++;
      sumE += eTotal[idx];
      sumE80 += eEarly80[idx];
      sumSpl += splDb[idx];
      sumC80 += c80Db[idx];
      sumD50 += d50Pct[idx];
      if (splDb[idx] > maxSpl) maxSpl = splDb[idx];
    }
  }

  if (count === 0) {
    return { cells: 0, energyMean: 0, energySplDb: NaN, early80SplDb: NaN, splMeanDb: NaN, splMaxDb: NaN, c80MeanDb: NaN, d50MeanPct: NaN };
  }
  const energyMean = sumE / count;
  const early80Mean = sumE80 / count;
  return {
    cells: count,
    energyMean,
    energySplDb: 10.0 * Math.log10(Math.max(energyMean, EPS_ENERGY) / refEnergy),
    early80SplDb: 10.0 * Math.log10(Math.max(early80Mean, EPS_ENERGY) / refEnergy),
    splMeanDb: sumSpl / count,
    splMaxDb: maxSpl,
    c80MeanDb: sumC80 / count,
    d50MeanPct: sumD50 / count,
  };
}

/**
 * Measure the free-field polar directivity of a phased array in an open PML box
 * and compare against the analytical far-field array factor |AF(theta)|.
 */
export function measurePolarDirectivity({
  dx = 0.05,
  freqHz = 500.0,
  numElements = 7,
  spacingMeters = 0.30,
  steerDeg = 0.0,
  window = "uniform",
  cycles = 6,
  ringRadiusMeters = 2.8,
  pmlWidth = 14,
  angleStepDeg = 2.5,
} = {}) {
  const halfSpanM = ringRadiusMeters + 1.2;
  const interiorCells = Math.ceil((2.0 * halfSpanM) / dx);
  const nx = interiorCells + 2 * pmlWidth;
  const ny = interiorCells + 2 * pmlWidth;
  const cx = Math.floor(nx / 2);
  const cy = Math.floor(ny / 2);

  const grid = new FdtdGrid(nx, ny, dx, 0.65);
  grid.setupPml(pmlWidth, 3500.0);

  const arrayCfg = buildPhasedArray({
    cx,
    cy,
    dx,
    c: grid.c,
    numElements,
    spacingMeters,
    steerDeg,
    axisAngleDeg: 0.0,
    window,
  });

  // Duration: enough for the entire delayed tone burst to cross the probe ring
  const maxDelay = arrayCfg.elements.reduce((m, e) => Math.max(m, e.delaySec), 0.0);
  const burstDur = cycles / freqHz;
  const travelTime = (ringRadiusMeters + 0.5 * numElements * spacingMeters) / grid.c;
  const durationSec = maxDelay + burstDur + travelTime + 0.008;

  const map = computeSpatialFieldMap(grid, arrayCfg, {
    durationSec,
    f0: freqHz,
    waveform: "toneburst",
    cycles,
    excludeRadiusMeters: 0.5,
  });

  // Sample polar ring for theta in [-80 deg, +80 deg] relative to +x broadside
  const anglesDeg = [];
  const fdtdAmp = [];
  const analyticalAmp = [];
  const rCells = ringRadiusMeters / dx;

  for (let deg = -80.0; deg <= 80.0 + 1e-9; deg += angleStepDeg) {
    const rad = (deg * Math.PI) / 180.0;
    const px = cx + rCells * Math.cos(rad);
    const py = cy + rCells * Math.sin(rad);
    // Bilinear interpolation of sqrt(eTotal) on the ring for smooth angular response
    const i0 = Math.floor(px);
    const j0 = Math.floor(py);
    const fx = px - i0;
    const fy = py - j0;
    const e00 = map.eTotal[j0 * nx + i0];
    const e10 = map.eTotal[j0 * nx + i0 + 1];
    const e01 = map.eTotal[(j0 + 1) * nx + i0];
    const e11 = map.eTotal[(j0 + 1) * nx + i0 + 1];
    const eInterp =
      e00 * (1 - fx) * (1 - fy) +
      e10 * fx * (1 - fy) +
      e01 * (1 - fx) * fy +
      e11 * fx * fy;

    anglesDeg.push(deg);
    fdtdAmp.push(Math.sqrt(Math.max(eInterp, 0.0)));
    analyticalAmp.push(analyticalArrayFactor(rad, arrayCfg, freqHz));
  }

  const maxFdtd = Math.max(...fdtdAmp, 1e-15);
  const fdtdNorm = fdtdAmp.map((v) => v / maxFdtd);

  // Peak angle in FDTD
  let peakIdx = 0;
  for (let i = 1; i < fdtdNorm.length; i++) {
    if (fdtdNorm[i] > fdtdNorm[peakIdx]) peakIdx = i;
  }
  const measuredPeakDeg = anglesDeg[peakIdx];

  // Half-power (-3 dB, amplitude 1/sqrt(2)) main-lobe beamwidth
  const halfPower = Math.SQRT1_2;
  let left3dB = anglesDeg[0];
  for (let i = peakIdx; i > 0; i--) {
    if (fdtdNorm[i] >= halfPower && fdtdNorm[i - 1] < halfPower) {
      const f = (halfPower - fdtdNorm[i - 1]) / Math.max(fdtdNorm[i] - fdtdNorm[i - 1], 1e-12);
      left3dB = anglesDeg[i - 1] + f * (anglesDeg[i] - anglesDeg[i - 1]);
      break;
    }
  }
  let right3dB = anglesDeg[fdtdNorm.length - 1];
  for (let i = peakIdx; i < fdtdNorm.length - 1; i++) {
    if (fdtdNorm[i] >= halfPower && fdtdNorm[i + 1] < halfPower) {
      const f = (halfPower - fdtdNorm[i + 1]) / Math.max(fdtdNorm[i] - fdtdNorm[i + 1], 1e-12);
      right3dB = anglesDeg[i + 1] - f * (anglesDeg[i + 1] - anglesDeg[i]);
      break;
    }
  }
  const beamwidth3dBDeg = Math.max(0.0, right3dB - left3dB);

  // Peak sidelobe level: find first local minimum (first null) on each side of main lobe
  let leftNull = 0;
  for (let i = peakIdx - 1; i >= 1; i--) {
    if (fdtdNorm[i] <= fdtdNorm[i - 1] && fdtdNorm[i] <= fdtdNorm[i + 1]) {
      leftNull = i;
      break;
    }
  }
  let rightNull = fdtdNorm.length - 1;
  for (let i = peakIdx + 1; i < fdtdNorm.length - 1; i++) {
    if (fdtdNorm[i] <= fdtdNorm[i - 1] && fdtdNorm[i] <= fdtdNorm[i + 1]) {
      rightNull = i;
      break;
    }
  }
  let maxSidelobe = 0.0;
  let hasSidelobe = false;
  for (let i = 0; i < leftNull; i++) {
    hasSidelobe = true;
    if (fdtdNorm[i] > maxSidelobe) maxSidelobe = fdtdNorm[i];
  }
  for (let i = rightNull + 1; i < fdtdNorm.length; i++) {
    hasSidelobe = true;
    if (fdtdNorm[i] > maxSidelobe) maxSidelobe = fdtdNorm[i];
  }
  const sidelobeDb = hasSidelobe && maxSidelobe > 0 ? 20.0 * Math.log10(maxSidelobe) : null;

  // Pearson correlation between FDTD normalized pattern and analytical |AF(theta)|
  const n = fdtdNorm.length;
  const meanF = fdtdNorm.reduce((a, b) => a + b, 0) / n;
  const meanA = analyticalAmp.reduce((a, b) => a + b, 0) / n;
  let num = 0.0, denF = 0.0, denA = 0.0;
  for (let i = 0; i < n; i++) {
    const df = fdtdNorm[i] - meanF;
    const da = analyticalAmp[i] - meanA;
    num += df * da;
    denF += df * df;
    denA += da * da;
  }
  const correlation = denF > 0 && denA > 0 ? num / Math.sqrt(denF * denA) : 0.0;

  return {
    arrayCfg,
    freqHz,
    anglesDeg,
    fdtdNorm,
    analyticalAmp,
    measuredPeakDeg,
    steerErrorDeg: measuredPeakDeg - steerDeg,
    beamwidth3dBDeg,
    sidelobeDb,
    correlation,
    elapsedMs: map.elapsedMs,
  };
}

/**
 * Compare an omnidirectional single source vs. a steered phased array inside the same room
 * across a target listening zone and a quiet/avoidance zone.
 */
export function computeRoomBeamformingComparison({
  buildGrid,
  arrayOpts,
  targetZone,
  quietZone,
  inMeters = false,
  durationSec = 0.45,
  f0 = 380.0,
  waveform = "toneburst",
  cycles = 5,
}) {
  const gridOmni = buildGrid();
  const omniMap = computeSpatialFieldMap(gridOmni, { x: arrayOpts.cx, y: arrayOpts.cy }, {
    durationSec,
    f0,
    waveform,
    cycles,
  });

  const gridArray = buildGrid();
  const arrayCfg = buildPhasedArray({
    ...arrayOpts,
    dx: gridArray.dx,
    c: gridArray.c,
  });
  const arrayMap = computeSpatialFieldMap(gridArray, arrayCfg, {
    durationSec,
    f0,
    waveform,
    cycles,
  });

  const omniTarget = measureZone(omniMap, targetZone, { inMeters });
  const omniQuiet = measureZone(omniMap, quietZone, { inMeters });
  const arrayTarget = measureZone(arrayMap, targetZone, { inMeters });
  const arrayQuiet = measureZone(arrayMap, quietZone, { inMeters });

  const omniContrastDb = omniTarget.energySplDb - omniQuiet.energySplDb;
  const arrayContrastDb = arrayTarget.energySplDb - arrayQuiet.energySplDb;
  const omniEarlyContrastDb = omniTarget.early80SplDb - omniQuiet.early80SplDb;
  const arrayEarlyContrastDb = arrayTarget.early80SplDb - arrayQuiet.early80SplDb;

  return {
    arrayCfg,
    omniMap,
    arrayMap,
    omniTarget,
    omniQuiet,
    arrayTarget,
    arrayQuiet,
    omniContrastDb,
    arrayContrastDb,
    contrastGainDb: arrayContrastDb - omniContrastDb,
    omniEarlyContrastDb,
    arrayEarlyContrastDb,
    earlyContrastGainDb: arrayEarlyContrastDb - omniEarlyContrastDb,
    targetC80GainDb: arrayTarget.c80MeanDb - omniTarget.c80MeanDb,
  };
}
