/**
 * Hallwerk — Phase 6a: Acoustic Time-Reversal Mirror (TRM) & Wave Focusing (Pure ESM)
 *
 * Purely additive layer on top of frozen sim/fdtd_core.mjs (ENGINE_FREEZE untouched).
 * Explores wave-equation time-reversal invariance (t -> -t), focusing behind obstacles,
 * 1-bit time reversal, multi-focusing, and dissipation symmetry breaking in 2D FDTD.
 */

import { FdtdGrid, MAT_AIR, MAT_RIGID, MAT_ABS, alphaToZeta, ricker } from "./fdtd_core.mjs";

const EPS = 1e-30;

/**
 * Create a fresh FdtdGrid with the exact same geometry, boundaries, and PML as srcGrid,
 * with zeroed pressure and velocity fields (p, u, v = 0).
 */
export function cloneGridGeometry(srcGrid) {
  const g = new FdtdGrid(srcGrid.nx, srcGrid.ny, srcGrid.dx, srcGrid.courant);
  g.c = srcGrid.c;
  g.rho = srcGrid.rho;
  g.dt = srcGrid.dt;
  g.mat.set(srcGrid.mat);
  g.zeta.set(srcGrid.zeta);
  g.dampP.set(srcGrid.dampP);
  g.dampU.set(srcGrid.dampU);
  g.dampV.set(srcGrid.dampV);
  return g;
}

/**
 * Snap a grid coordinate (x, y) to the nearest MAT_AIR cell within maxRadius.
 */
export function snapToAir(grid, x, y, maxRadius = 8) {
  const { nx, ny, mat } = grid;
  const cx = Math.max(0, Math.min(nx - 1, Math.round(x)));
  const cy = Math.max(0, Math.min(ny - 1, Math.round(y)));
  if (mat[cy * nx + cx] === MAT_AIR) return { x: cx, y: cy };
  for (let r = 1; r <= maxRadius; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const ix = cx + dx;
        const iy = cy + dy;
        if (ix >= 0 && ix < nx && iy >= 0 && iy < ny && mat[iy * nx + ix] === MAT_AIR) {
          return { x: ix, y: iy };
        }
      }
    }
  }
  return { x: cx, y: cy };
}

/**
 * Build a 2D test chamber for time-reversal experiments.
 * - widthM x heightM room with uniform boundary absorption alpha
 * - Optional rigid baffle wall blocking line-of-sight between left mirror and right target
 * - Optional scatterer pillars (multiple scattering forest)
 */
export function buildTestChamber({
  widthM = 6.0,
  heightM = 4.4,
  dx = 0.05,
  courant = 0.65,
  alpha = 0.04,
  withBaffle = false,
  withPillars = false,
} = {}) {
  const nx = Math.round(widthM / dx);
  const ny = Math.round(heightM / dx);
  const g = new FdtdGrid(nx, ny, dx, courant);
  const zetaWall = alphaToZeta(alpha);
  const wallMat = alpha <= 0.0005 ? MAT_RIGID : MAT_ABS;

  // Outer perimeter walls (2 cells thick)
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      if (i < 2 || i >= nx - 2 || j < 2 || j >= ny - 2) {
        g.mat[j * nx + i] = wallMat;
        g.zeta[j * nx + i] = zetaWall;
      }
    }
  }

  // Optional central rigid baffle wall blocking direct line-of-sight (with top & bottom gaps)
  if (withBaffle) {
    const bx = Math.round(nx * 0.48);
    const y0 = Math.round(ny * 0.22);
    const y1 = Math.round(ny * 0.78);
    for (let j = y0; j <= y1; j++) {
      for (let i = bx - 1; i <= bx + 1; i++) {
        g.mat[j * nx + i] = MAT_RIGID;
        g.zeta[j * nx + i] = 1e9;
      }
    }
  }

  // Optional scatterer forest: 7 rigid cylindrical pillars in the middle zone
  if (withPillars) {
    const pillars = [
      [0.34, 0.28, 0.22],
      [0.36, 0.66, 0.22],
      [0.48, 0.46, 0.25],
      [0.54, 0.22, 0.20],
      [0.56, 0.76, 0.20],
      [0.64, 0.50, 0.22],
      [0.42, 0.80, 0.18],
    ];
    for (const [fx, fy, radM] of pillars) {
      const pcx = fx * nx;
      const pcy = fy * ny;
      const rCells = radM / dx;
      const r2 = rCells * rCells;
      for (let j = 2; j < ny - 2; j++) {
        for (let i = 2; i < nx - 2; i++) {
          const ddx = i - pcx;
          const ddy = j - pcy;
          if (ddx * ddx + ddy * ddy <= r2) {
            g.mat[j * nx + i] = MAT_RIGID;
            g.zeta[j * nx + i] = 1e9;
          }
        }
      }
    }
  }

  return g;
}

/**
 * Standard presets for Time-Reversal experiments.
 */
export function buildTimeReversalPresets() {
  return [
    {
      id: "obstructed_chamber",
      nameEn: "Obstructed Chamber",
      nameDe: "Hindernis-Kammer",
      build: () => {
        const grid = buildTestChamber({ widthM: 6.0, heightM: 4.4, dx: 0.05, alpha: 0.04, withBaffle: true });
        const target = snapToAir(grid, Math.round(grid.nx * 0.74), Math.round(grid.ny * 0.50));
        const mirror = buildTransducerMirror(grid, { layout: "left_wall", count: 16 });
        return { grid, target, mirror };
      },
    },
    {
      id: "scatterer_forest",
      nameEn: "Scatterer Forest",
      nameDe: "Streu-Labyrinth",
      build: () => {
        const grid = buildTestChamber({ widthM: 6.0, heightM: 4.4, dx: 0.05, alpha: 0.03, withPillars: true });
        const target = snapToAir(grid, Math.round(grid.nx * 0.78), Math.round(grid.ny * 0.48));
        const mirror = buildTransducerMirror(grid, { layout: "left_wall", count: 16 });
        return { grid, target, mirror };
      },
    },
    {
      id: "reverberant_cavity",
      nameEn: "Reverberant Cavity",
      nameDe: "Hallraum-Spiegel",
      build: () => {
        const grid = buildTestChamber({ widthM: 6.0, heightM: 4.4, dx: 0.05, alpha: 0.02 });
        const target = snapToAir(grid, Math.round(grid.nx * 0.66), Math.round(grid.ny * 0.56));
        const mirror = buildTransducerMirror(grid, { layout: "left_wall", count: 16 });
        return { grid, target, mirror };
      },
    },
  ];
}

/**
 * Place M acoustic transducers along a wall or custom coordinates, guaranteed inside MAT_AIR.
 */
export function buildTransducerMirror(grid, {
  layout = "left_wall",
  count = 16,
  marginCells = 5,
  spanFrac = 0.76,
  points = null,
} = {}) {
  const { nx, ny } = grid;
  const out = [];
  const seen = new Set();
  const pushPoint = (x, y) => {
    const pt = snapToAir(grid, x, y, 8);
    const key = pt.y * nx + pt.x;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(pt);
    }
  };

  if (layout === "custom" && Array.isArray(points) && points.length > 0) {
    for (const p of points) pushPoint(p.x, p.y);
    return out;
  }

  const m = Math.max(1, Math.round(count));
  const halfSpanY = 0.5 * spanFrac * (ny - 2 * marginCells);
  const halfSpanX = 0.5 * spanFrac * (nx - 2 * marginCells);
  const midY = 0.5 * (ny - 1);
  const midX = 0.5 * (nx - 1);

  if (layout === "left_wall" || layout === "right_wall") {
    const x = layout === "left_wall" ? marginCells : nx - 1 - marginCells;
    for (let k = 0; k < m; k++) {
      const frac = m === 1 ? 0 : (k / (m - 1)) * 2 - 1;
      pushPoint(x, midY + frac * halfSpanY);
    }
  } else if (layout === "top_wall" || layout === "bottom_wall") {
    const y = layout === "top_wall" ? marginCells : ny - 1 - marginCells;
    for (let k = 0; k < m; k++) {
      const frac = m === 1 ? 0 : (k / (m - 1)) * 2 - 1;
      pushPoint(midX + frac * halfSpanX, y);
    }
  } else if (layout === "perimeter") {
    const perSide = Math.max(1, Math.round(m / 4));
    for (let k = 0; k < perSide; k++) {
      const frac = perSide === 1 ? 0 : (k / (perSide - 1)) * 2 - 1;
      pushPoint(marginCells, midY + frac * halfSpanY);
      pushPoint(nx - 1 - marginCells, midY + frac * halfSpanY);
      pushPoint(midX + frac * halfSpanX, marginCells);
      pushPoint(midX + frac * halfSpanX, ny - 1 - marginCells);
    }
  } else {
    throw new Error(`Unknown mirror layout: ${layout}`);
  }

  return out;
}

/**
 * Forward pass: fire a short broadband Ricker pulse from one or more target points
 * and record the scattered pressure signals s_m(t) at every mirror transducer.
 */
export function runForwardPass(grid, targetOrTargets, mirror, {
  freqHz = 900.0,
  durationSec = 0.055,
  recordSteps = null,
  captureSnapshots = 0,
} = {}) {
  const sim = cloneGridGeometry(grid);
  const { nx, ny, dt } = sim;
  const steps = recordSteps != null ? Math.max(32, Math.round(recordSteps)) : Math.max(64, Math.round(durationSec / dt));
  const t0 = 1.6 / freqHz;
  const pulsePeakStep = Math.round(t0 / dt);

  const targets = Array.isArray(targetOrTargets) ? targetOrTargets : [targetOrTargets];
  const snappedTargets = targets.map(t => ({
    ...snapToAir(sim, t.x, t.y, 6),
    delaySec: t.delaySec || 0.0,
    amp: t.amp != null ? t.amp : 1.0,
  }));

  const mCount = mirror.length;
  const traces = Array.from({ length: mCount }, () => new Float64Array(steps));
  const mirrorIdx = mirror.map(p => p.y * nx + p.x);

  const snapStride = captureSnapshots > 0 ? Math.max(1, Math.floor(steps / captureSnapshots)) : 0;
  const snapshots = [];

  for (let n = 0; n < steps; n++) {
    const t = n * dt;
    sim.step(-1, -1, 0.0);
    for (let k = 0; k < snappedTargets.length; k++) {
      const tgt = snappedTargets[k];
      const val = tgt.amp * ricker(t - tgt.delaySec, t0, freqHz);
      if (val !== 0.0) {
        sim.p[tgt.y * nx + tgt.x] += val;
      }
    }
    for (let m = 0; m < mCount; m++) {
      traces[m][n] = sim.p[mirrorIdx[m]];
    }
    if (snapStride > 0 && (n % snapStride === 0 || n === steps - 1)) {
      snapshots.push({ step: n, timeSec: t, field: new Float32Array(sim.p) });
    }
  }

  return {
    traces,
    steps,
    dt,
    t0,
    pulsePeakStep,
    freqHz,
    targets: snappedTargets,
    snapshots,
  };
}

/**
 * Time-reverse recorded mirror traces s_m(t) -> s_m(T - t) with optional quantization mode:
 * - "full": exact continuous amplitude time reversal (normalized to unit global RMS)
 * - "one_bit": 1-bit sign-only time reversal sign(s_m(T - t)) (Derode, Tourin & Fink 1999)
 * - "normalized_channel": per-channel RMS equalization before reversal
 */
export function prepareReversedTraces(traces, {
  mode = "full",
  taperSteps = 12,
  oneBitThresholdFrac = 0.02,
} = {}) {
  const mCount = traces.length;
  const steps = mCount > 0 ? traces[0].length : 0;
  const reversed = Array.from({ length: mCount }, () => new Float64Array(steps));

  // Global peak for 1-bit silence gate
  let globalMax = 0.0;
  for (let m = 0; m < mCount; m++) {
    const tr = traces[m];
    for (let n = 0; n < steps; n++) {
      const a = Math.abs(tr[n]);
      if (a > globalMax) globalMax = a;
    }
  }
  const thresh = globalMax * oneBitThresholdFrac;

  let sumSqAll = 0.0;
  for (let m = 0; m < mCount; m++) {
    const tr = traces[m];
    const out = reversed[m];
    let chSq = 0.0;
    if (mode === "normalized_channel") {
      for (let n = 0; n < steps; n++) chSq += tr[n] * tr[n];
    }
    const chScale = mode === "normalized_channel" && chSq > EPS ? 1.0 / Math.sqrt(chSq / steps) : 1.0;

    for (let n = 0; n < steps; n++) {
      let v = tr[steps - 1 - n];
      if (mode === "one_bit") {
        v = Math.abs(v) > thresh ? (v > 0 ? 1.0 : -1.0) : 0.0;
      } else {
        v *= chScale;
      }
      // Smooth Hann edge taper to avoid turn-on/turn-off click
      if (taperSteps > 0) {
        if (n < taperSteps) {
          v *= 0.5 * (1.0 - Math.cos((Math.PI * n) / taperSteps));
        } else if (n >= steps - taperSteps) {
          const rem = steps - 1 - n;
          v *= 0.5 * (1.0 - Math.cos((Math.PI * rem) / taperSteps));
        }
      }
      out[n] = v;
      sumSqAll += v * v;
    }
  }

  // Normalize global RMS to 1.0 so backward field scales are comparable across modes
  const rms = Math.sqrt(sumSqAll / Math.max(1, mCount * steps));
  if (rms > EPS) {
    const inv = 1.0 / rms;
    for (let m = 0; m < mCount; m++) {
      const out = reversed[m];
      for (let n = 0; n < steps; n++) out[n] *= inv;
    }
  }

  return reversed;
}

/**
 * Backward pass: re-emit reversed traces from the mirror into a fresh clone of grid.
 * Tracks temporal focus at primary target, spatial peak map, and exact focal-instant snapshot.
 */
export function runBackwardPass(grid, mirror, reversedTraces, targetOrTargets, {
  expectedFocalStep = null,
  postSteps = 60,
  captureSnapshots = 0,
} = {}) {
  const sim = cloneGridGeometry(grid);
  const { nx, ny, dt } = sim;
  const mCount = mirror.length;
  const revSteps = mCount > 0 ? reversedTraces[0].length : 0;
  const totalSteps = revSteps + Math.max(0, Math.round(postSteps));
  const mirrorIdx = mirror.map(p => p.y * nx + p.x);

  const targets = Array.isArray(targetOrTargets) ? targetOrTargets : [targetOrTargets];
  const primary = snapToAir(sim, targets[0].x, targets[0].y, 6);
  const primaryIdx = primary.y * nx + primary.x;
  const targetIndices = targets.map(t => {
    const s = snapToAir(sim, t.x, t.y, 6);
    return s.y * nx + s.x;
  });

  const targetTrace = new Float64Array(totalSteps);
  const allTargetTraces = targetIndices.map(() => new Float64Array(totalSteps));
  const peakAbsMap = new Float64Array(nx * ny);

  // Window around expected focal time to pick the exact focal snapshot
  const centerStep = expectedFocalStep != null ? expectedFocalStep : Math.max(0, revSteps - 1);
  const searchHalf = Math.max(24, Math.round(0.008 / dt));
  const searchLo = Math.max(0, centerStep - searchHalf);
  const searchHi = Math.min(totalSteps - 1, centerStep + searchHalf);

  let bestStep = centerStep;
  let bestTargetAbs = -1.0;
  let focalField = new Float64Array(nx * ny);

  const snapStride = captureSnapshots > 0 ? Math.max(1, Math.floor(totalSteps / captureSnapshots)) : 0;
  const snapshots = [];

  for (let n = 0; n < totalSteps; n++) {
    sim.step(-1, -1, 0.0);
    if (n < revSteps) {
      for (let m = 0; m < mCount; m++) {
        const val = reversedTraces[m][n];
        if (val !== 0.0) sim.p[mirrorIdx[m]] += val;
      }
    }

    const pPrim = sim.p[primaryIdx];
    targetTrace[n] = pPrim;
    for (let k = 0; k < targetIndices.length; k++) {
      allTargetTraces[k][n] = sim.p[targetIndices[k]];
    }

    // Track focal-window spatial peak map (within +-searchHalf of focal time)
    if (n >= searchLo && n <= searchHi) {
      const pArr = sim.p;
      for (let idx = 0; idx < pArr.length; idx++) {
        const a = Math.abs(pArr[idx]);
        if (a > peakAbsMap[idx]) peakAbsMap[idx] = a;
      }
      const absPrim = Math.abs(pPrim);
      if (absPrim > bestTargetAbs) {
        bestTargetAbs = absPrim;
        bestStep = n;
        focalField.set(pArr);
      }
    }

    if (snapStride > 0 && (n % snapStride === 0 || n === totalSteps - 1)) {
      snapshots.push({ step: n, timeSec: n * dt, field: new Float32Array(sim.p) });
    }
  }

  return {
    focalStep: bestStep,
    focalTimeSec: bestStep * dt,
    expectedFocalStep: centerStep,
    totalSteps,
    dt,
    focalField,
    peakAbsMap,
    targetTrace,
    allTargetTraces,
    snapshots,
  };
}

/**
 * Compute quantitative 2D focusing metrics at the focal instant:
 * - focalGainVsMedianDb: 20 log10(|p(T)| / median |p(room)|)
 * - peakToSidelobeDb (PSR): 20 log10(|p(T)| / max sidelobe outside 0.55*lambda disk & mirror guard)
 * - fwhmXMeters, fwhmYMeters, fwhmLambda: -6 dB spatial spot width through T
 * - temporalCompressionDb: 20 log10(peak |p_T(t)| / background RMS of p_T(t))
 * - maxCell: location of global maximum outside mirror guard
 */
export function analyzeFocus(focalField, targetTrace, grid, target, mirror, {
  freqHz = 900.0,
  mirrorGuardCells = 3,
  focalStep = 0,
} = {}) {
  const { nx, ny, dx, c, mat } = grid;
  const lambdaMeters = c / freqHz;
  const exclRadiusCells = Math.max(3, (0.55 * lambdaMeters) / dx);
  const exclR2 = exclRadiusCells * exclRadiusCells;
  const guardR2 = mirrorGuardCells * mirrorGuardCells;

  const isNearMirror = (ix, iy) => {
    for (let m = 0; m < mirror.length; m++) {
      const ddx = ix - mirror[m].x;
      const ddy = iy - mirror[m].y;
      if (ddx * ddx + ddy * ddy <= guardR2) return true;
    }
    return false;
  };

  const targetVal = Math.abs(focalField[target.y * nx + target.x]);

  // Collect air-cell amplitudes outside mirror guard for median, global max, and sidelobe max
  const airAmps = [];
  let maxSidelobe = 0.0;
  let globalMax = -1.0;
  let globalMaxX = target.x;
  let globalMaxY = target.y;

  for (let j = 0; j < ny; j++) {
    const row = j * nx;
    for (let i = 0; i < nx; i++) {
      if (mat[row + i] !== MAT_AIR) continue;
      if (isNearMirror(i, j)) continue;
      const a = Math.abs(focalField[row + i]);
      airAmps.push(a);
      if (a > globalMax) {
        globalMax = a;
        globalMaxX = i;
        globalMaxY = j;
      }
      const ddx = i - target.x;
      const ddy = j - target.y;
      if (ddx * ddx + ddy * ddy > exclR2 && a > maxSidelobe) {
        maxSidelobe = a;
      }
    }
  }

  airAmps.sort((a, b) => a - b);
  const medianAmp = airAmps.length > 0 ? airAmps[Math.floor(airAmps.length / 2)] : 0.0;

  const focalGainVsMedianDb = 20.0 * Math.log10((targetVal + EPS) / (medianAmp + EPS));
  const peakToSidelobeDb = 20.0 * Math.log10((targetVal + EPS) / (maxSidelobe + EPS));
  const errorDistCells = Math.hypot(globalMaxX - target.x, globalMaxY - target.y);
  const errorDistMeters = errorDistCells * dx;

  // Measure -6 dB (half-amplitude) FWHM along x and y through target
  const measureFwhm1D = (axis) => {
    const half = 0.5 * targetVal;
    if (half <= EPS) return 0.0;
    const scanDir = (dir) => {
      let dist = 0.0;
      let prev = targetVal;
      for (let step = 1; step < 30; step++) {
        const ix = axis === "x" ? target.x + dir * step : target.x;
        const iy = axis === "y" ? target.y + dir * step : target.y;
        if (ix < 0 || ix >= nx || iy < 0 || iy >= ny || mat[iy * nx + ix] !== MAT_AIR) {
          dist = (step - 0.5) * dx;
          break;
        }
        const cur = Math.abs(focalField[iy * nx + ix]);
        if (cur <= half) {
          const frac = prev > cur ? (prev - half) / (prev - cur) : 0.5;
          dist = (step - 1 + Math.max(0, Math.min(1, frac))) * dx;
          break;
        }
        prev = cur;
        dist = step * dx;
      }
      return dist;
    };
    return scanDir(-1) + scanDir(1);
  };

  const fwhmXMeters = measureFwhm1D("x");
  const fwhmYMeters = measureFwhm1D("y");
  const fwhmMeanMeters = 0.5 * (fwhmXMeters + fwhmYMeters);
  const fwhmLambda = fwhmMeanMeters / lambdaMeters;

  // Temporal compression ratio: peak at focalStep vs RMS outside +-20 steps
  let peakT = 0.0;
  let peakIdx = focalStep;
  for (let n = 0; n < targetTrace.length; n++) {
    const a = Math.abs(targetTrace[n]);
    if (a > peakT) {
      peakT = a;
      peakIdx = n;
    }
  }
  const exclT = Math.max(12, Math.round(1.5 / (freqHz * grid.dt)));
  let bgSq = 0.0;
  let bgCnt = 0;
  for (let n = 0; n < targetTrace.length; n++) {
    if (Math.abs(n - peakIdx) <= exclT) continue;
    bgSq += targetTrace[n] * targetTrace[n];
    bgCnt++;
  }
  const bgRms = Math.sqrt(bgSq / Math.max(1, bgCnt));
  const temporalCompressionDb = 20.0 * Math.log10((peakT + EPS) / (bgRms + EPS));

  return {
    targetPeakAbs: targetVal,
    medianRoomAbs: medianAmp,
    maxSidelobeAbs: maxSidelobe,
    focalGainVsMedianDb,
    peakToSidelobeDb,
    fwhmXMeters,
    fwhmYMeters,
    fwhmMeanMeters,
    fwhmLambda,
    lambdaMeters,
    temporalCompressionDb,
    maxCell: { x: globalMaxX, y: globalMaxY, distCells: errorDistCells, distMeters: errorDistMeters },
  };
}

/**
 * Direct geometric delay-and-sum baseline from the same mirror aimed at target.
 * Fires a Ricker pulse from each transducer m delayed by (d_max - d_m) / c (straight-line distance).
 * In free space this focuses well; behind a rigid baffle wall, line-of-sight is blocked!
 */
export function runDirectBaseline(grid, target, mirror, {
  freqHz = 900.0,
  durationSec = 0.032,
} = {}) {
  const sim = cloneGridGeometry(grid);
  const { nx, ny, dx, c, dt } = sim;
  const steps = Math.max(64, Math.round(durationSec / dt));
  const t0 = 1.6 / freqHz;
  const primary = snapToAir(sim, target.x, target.y, 6);
  const primaryIdx = primary.y * nx + primary.x;

  const dists = mirror.map(m => Math.hypot((m.x - primary.x) * dx, (m.y - primary.y) * dx));
  const maxDist = Math.max(...dists);
  const delays = dists.map(d => (maxDist - d) / c);
  const expectedArrivalStep = Math.round((t0 + maxDist / c) / dt);
  const mirrorIdx = mirror.map(p => p.y * nx + p.x);

  const targetTrace = new Float64Array(steps);
  let bestStep = expectedArrivalStep;
  let bestAbs = -1.0;
  let focalField = new Float64Array(nx * ny);

  const searchLo = Math.max(0, expectedArrivalStep - Math.round(0.008 / dt));
  const searchHi = Math.min(steps - 1, expectedArrivalStep + Math.round(0.012 / dt));

  for (let n = 0; n < steps; n++) {
    const t = n * dt;
    sim.step(-1, -1, 0.0);
    for (let m = 0; m < mirror.length; m++) {
      const val = ricker(t - delays[m], t0, freqHz) / Math.sqrt(mirror.length);
      if (val !== 0.0) sim.p[mirrorIdx[m]] += val;
    }
    const pT = sim.p[primaryIdx];
    targetTrace[n] = pT;
    if (n >= searchLo && n <= searchHi) {
      const a = Math.abs(pT);
      if (a > bestAbs) {
        bestAbs = a;
        bestStep = n;
        focalField.set(sim.p);
      }
    }
  }

  const metrics = analyzeFocus(focalField, targetTrace, sim, primary, mirror, {
    freqHz,
    focalStep: bestStep,
  });

  return {
    focalStep: bestStep,
    focalTimeSec: bestStep * dt,
    focalField,
    targetTrace,
    metrics,
  };
}

/**
 * Full end-to-end Time-Reversal experiment: Forward -> Reverse -> Backward -> Metrics.
 */
export function runTimeReversalExperiment(grid, targetOrTargets, mirror, {
  freqHz = 900.0,
  durationSec = 0.055,
  mode = "full",
  postSteps = 60,
  captureSnapshots = 0,
} = {}) {
  const forward = runForwardPass(grid, targetOrTargets, mirror, {
    freqHz,
    durationSec,
    captureSnapshots,
  });

  const reversedTraces = prepareReversedTraces(forward.traces, { mode });
  const expectedFocalStep = Math.max(0, forward.steps - 1 - forward.pulsePeakStep);

  const backward = runBackwardPass(grid, mirror, reversedTraces, forward.targets, {
    expectedFocalStep,
    postSteps,
    captureSnapshots,
  });

  const metrics = analyzeFocus(backward.focalField, backward.targetTrace, grid, forward.targets[0], mirror, {
    freqHz,
    focalStep: backward.focalStep,
  });

  return {
    forward,
    reversedTraces,
    backward,
    metrics,
    mirror,
    targets: forward.targets,
    mode,
    freqHz,
  };
}
