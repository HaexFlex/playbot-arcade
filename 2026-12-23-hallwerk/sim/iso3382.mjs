/**
 * Hallwerk — 2D-ISO-3382 Room Acoustic Metrics & 2D-Sabine/Eyring Helpers (Pure ESM)
 *
 * Exact double-precision JS port of compute_iso3382() in sim/fdtd_core.c.
 * Note: All metrics are explicitly 2D room-acoustics metrics (cylindrical 1/sqrt(r) spreading,
 * 2D mean free path l_2D = pi * A / P).
 */

import { MAT_AIR, MAT_ABS, MAT_RIGID, MAT_PML } from "./fdtd_core.mjs";

/**
 * Linear regression RT60 extrapolation over Schroeder Energy Decay Curve (EDC in dB).
 * Matches linreg_rt60() in sim/fdtd_core.c bit-for-bit in logic.
 */
function linregRt60(edcDb, startIdx, n, fs, dbHi, dbLo) {
  let i1 = -1;
  let i2 = -1;
  for (let i = startIdx; i < n; i++) {
    if (i1 < 0 && edcDb[i] <= dbHi) i1 = i;
    if (i1 >= 0 && edcDb[i] <= dbLo) {
      i2 = i;
      break;
    }
  }
  if (i1 < 0 || i2 <= i1 + 2) return -1.0;

  let sx = 0.0;
  let sy = 0.0;
  let sxx = 0.0;
  let sxy = 0.0;
  const cnt = i2 - i1 + 1;
  for (let i = i1; i <= i2; i++) {
    const x = (i - startIdx) / fs;
    const y = edcDb[i];
    sx += x;
    sy += y;
    sxx += x * x;
    sxy += x * y;
  }
  const denom = cnt * sxx - sx * sx;
  if (Math.abs(denom) < 1e-18) return -1.0;
  const slope = (cnt * sxy - sx * sy) / denom; // dB/s (negative)
  if (slope >= -1e-6) return -1.0;
  return -60.0 / slope;
}

/**
 * Compute 2D-ISO-3382 room acoustic parameters from an impulse response h[0..n-1] at sample rate fs.
 *
 * @param {Float64Array|number[]} h - Impulse response samples
 * @param {number} fs - Sample rate in Hz (1 / dt)
 * @param {{ includeCurve?: boolean, curvePoints?: number }} [opts]
 * @returns {{
 *   edt: number,
 *   t20: number,
 *   t30: number,
 *   c50: number,
 *   c80: number,
 *   d50: number,
 *   ts: number,
 *   peakTimeMs: number,
 *   totalEnergy: number,
 *   startIdx: number,
 *   peakIdx: number,
 *   curve?: { tMs: number[], edcDb: number[] }
 * }}
 */
export function computeIso3382(h, fs, opts = {}) {
  const n = h.length;
  const res = {
    edt: -1.0,
    t20: -1.0,
    t30: -1.0,
    c50: 0.0,
    c80: 0.0,
    d50: 0.0,
    ts: 0.0,
    peakTimeMs: 0.0,
    totalEnergy: 0.0,
    startIdx: 0,
    peakIdx: 0,
  };
  if (n === 0 || !(fs > 0)) return res;

  // 1. Direct-sound arrival (peak |h|)
  let peakIdx = 0;
  let peakVal = 0.0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(h[i]);
    if (a > peakVal) {
      peakVal = a;
      peakIdx = i;
    }
  }
  res.peakIdx = peakIdx;
  res.peakTimeMs = (1000.0 * peakIdx) / fs;

  // 2. Start integration slightly before peak (first crossing of -20 dB below peak)
  let startIdx = peakIdx;
  const thresh = peakVal * 0.1;
  for (let i = peakIdx; i >= 0; i--) {
    if (Math.abs(h[i]) >= thresh) startIdx = i;
    else break;
  }
  res.startIdx = startIdx;

  // 3. Backward Schroeder integration
  const edc = new Float64Array(n);
  const edcDb = new Float64Array(n);
  let acc = 0.0;
  for (let i = n - 1; i >= startIdx; i--) {
    const v = h[i];
    acc += v * v;
    edc[i] = acc;
  }
  res.totalEnergy = acc;
  if (acc <= 1e-30) return res;

  for (let i = startIdx; i < n; i++) {
    const ratio = edc[i] / acc;
    edcDb[i] = ratio > 1e-12 ? 10.0 * Math.log10(ratio) : -120.0;
  }

  // 4. Decay times (s)
  res.edt = linregRt60(edcDb, startIdx, n, fs, 0.0, -10.0);
  res.t20 = linregRt60(edcDb, startIdx, n, fs, -5.0, -25.0);
  res.t30 = linregRt60(edcDb, startIdx, n, fs, -5.0, -35.0);

  // 5. Energy ratios & center time
  const idx50 = startIdx + Math.round(0.050 * fs);
  const idx80 = startIdx + Math.round(0.080 * fs);
  let e50 = 0.0;
  let eLate50 = 0.0;
  let e80 = 0.0;
  let eLate80 = 0.0;
  let tsNum = 0.0;

  for (let i = startIdx; i < n; i++) {
    const e = h[i] * h[i];
    const t = (i - startIdx) / fs;
    if (i <= idx50) e50 += e;
    else eLate50 += e;
    if (i <= idx80) e80 += e;
    else eLate80 += e;
    tsNum += t * e;
  }

  res.d50 = (100.0 * e50) / acc;
  res.c50 = eLate50 > 1e-30 ? 10.0 * Math.log10(e50 / eLate50) : 60.0;
  res.c80 = eLate80 > 1e-30 ? 10.0 * Math.log10(e80 / eLate80) : 60.0;
  res.ts = (1000.0 * tsNum) / acc;

  if (opts.includeCurve) {
    const pts = Math.max(16, opts.curvePoints || 240);
    const span = n - startIdx;
    const step = Math.max(1, Math.floor(span / pts));
    const tMs = [];
    const db = [];
    for (let i = startIdx; i < n; i += step) {
      tMs.push(((i - startIdx) * 1000.0) / fs);
      db.push(edcDb[i]);
    }
    res.curve = { tMs, edcDb: db };
  }

  return res;
}

/**
 * Inverse of alphaToZeta(alpha): recover normal-incidence absorption alpha from zeta >= 1.
 */
export function zetaToAlpha(zeta) {
  if (!Number.isFinite(zeta) || zeta >= 1e8) return 0.0;
  if (zeta <= 1.0) return 1.0;
  const R = (zeta - 1.0) / (zeta + 1.0);
  return 1.0 - R * R;
}

/**
 * 2D Sabine & Eyring reverberation time predictions for a 2D cavity of area A and perimeter P.
 * Mean free path in 2D: l_2D = pi * A / P.
 */
export function sabineEyring2D({ areaM2, perimeterM, alphaMean, c = 343.0, t30ForSchroeder = null }) {
  if (!(areaM2 > 0) || !(perimeterM > 0) || !(alphaMean > 0)) {
    return { meanFreePathM: 0, sabine2D: -1, eyring2D: -1, schroeder2DHz: -1 };
  }
  const meanFreePathM = (Math.PI * areaM2) / perimeterM;
  const k2d = (6.0 * Math.LN10 * meanFreePathM) / c;
  const sabine2D = k2d / alphaMean;
  const eyring2D = alphaMean < 0.9999 ? -k2d / Math.log(1.0 - alphaMean) : 0.0;
  const tRef = t30ForSchroeder && t30ForSchroeder > 0 ? t30ForSchroeder : eyring2D;
  // 2D modal overlap crossover (3 modes per -3 dB resonance width delta_f = 2.2 / T30)
  const schroeder2DHz = tRef > 0 ? (3.0 * c * c * tRef) / (4.4 * Math.PI * areaM2) : -1;
  return { meanFreePathM, sabine2D, eyring2D, schroeder2DHz };
}

/**
 * Estimate interior air area A, solid-interface perimeter P, and perimeter-weighted mean absorption
 * directly from an FdtdGrid.
 */
export function estimateGridGeometry(grid) {
  const { nx, ny, dx, mat, zeta } = grid;
  let airCells = 0;
  let edgeCount = 0;
  let alphaSum = 0.0;
  let pmlCells = 0;

  for (let j = 0; j < ny; j++) {
    const row = j * nx;
    for (let i = 0; i < nx; i++) {
      const m = mat[row + i];
      if (m === MAT_PML) {
        pmlCells++;
        continue;
      }
      if (m !== MAT_AIR) continue;
      airCells++;

      // Check 4 orthogonal neighbours for solid boundary interfaces
      const nbrs = [
        i > 0 ? row + i - 1 : -1,
        i + 1 < nx ? row + i + 1 : -1,
        j > 0 ? (j - 1) * nx + i : -1,
        j + 1 < ny ? (j + 1) * nx + i : -1,
      ];
      for (const idx of nbrs) {
        if (idx < 0) {
          edgeCount++;
          continue; // implicit rigid domain edge
        }
        const nm = mat[idx];
        if (nm === MAT_RIGID) {
          edgeCount++;
        } else if (nm === MAT_ABS) {
          edgeCount++;
          alphaSum += zetaToAlpha(zeta[idx]);
        }
      }
    }
  }

  const areaM2 = airCells * dx * dx;
  const perimeterM = edgeCount * dx;
  const alphaMean = edgeCount > 0 ? alphaSum / edgeCount : 0.0;
  return {
    airCells,
    pmlCells,
    areaM2,
    perimeterM,
    alphaMean,
    ...sabineEyring2D({ areaM2, perimeterM, alphaMean, c: grid.c }),
  };
}
