/**
 * Hallwerk — Phase 4a Acoustic Metamaterials & Wave-Phenomena Presets (Pure ESM)
 *
 * All three presets run on the frozen 2D Yee staggered-grid FDTD engine (sim/fdtd_core.mjs)
 * at dx = 0.04 m (Courant S = 0.65, fs = 13192 Hz, 10-PPW valid band <= 857.5 Hz):
 *   1. qrd_diffuser       — Schroeder QRD Diffuser (N = 7) vs. flat rigid wall
 *   2. helmholtz_chamber  — 2D Helmholtz side-branch resonator vs. sealed duct
 *   3. phononic_crystal   — 2D Bragg phononic crystal (5x8 cylinder lattice) vs. empty waveguide
 *
 * Strictly 2D cross-section wave equation (no 3D claims, 0 Eszett).
 */

import { FdtdGrid, MAT_AIR, MAT_RIGID, MAT_PML, ricker } from "./fdtd_core.mjs";

function clampCell(v, lo, hi) {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

function fillRect(grid, x0, y0, x1, y1, matType, zetaVal = 1e9) {
  const i0 = clampCell(Math.min(x0, x1), 0, grid.nx - 1);
  const i1 = clampCell(Math.max(x0, x1), 0, grid.nx - 1);
  const j0 = clampCell(Math.min(y0, y1), 0, grid.ny - 1);
  const j1 = clampCell(Math.max(y0, y1), 0, grid.ny - 1);
  for (let j = j0; j <= j1; j++) {
    const row = j * grid.nx;
    for (let i = i0; i <= i1; i++) {
      grid.mat[row + i] = matType;
      grid.zeta[row + i] = zetaVal;
    }
  }
}

function drawDisk(grid, cx, cy, rCells, matType, zetaVal = 1e9) {
  const r2 = rCells * rCells;
  const i0 = clampCell(cx - rCells - 1, 0, grid.nx - 1);
  const i1 = clampCell(cx + rCells + 1, 0, grid.nx - 1);
  const j0 = clampCell(cy - rCells - 1, 0, grid.ny - 1);
  const j1 = clampCell(cy + rCells + 1, 0, grid.ny - 1);
  for (let j = j0; j <= j1; j++) {
    const dy = j - cy;
    const row = j * grid.nx;
    for (let i = i0; i <= i1; i++) {
      const dx = i - cx;
      if (dx * dx + dy * dy <= r2) {
        grid.mat[row + i] = matType;
        grid.zeta[row + i] = zetaVal;
      }
    }
  }
}

/**
 * Helper: apply PML sponge only on the left and right edges of a waveguide
 * (keeps rigid top/bottom walls intact so modes propagate cleanly without leaking).
 */
function setupLeftRightPml(grid, widthCells, sigmaMax = 3500.0) {
  const W = Math.max(1, Math.round(widthCells));
  const { nx, ny, mat, dampP, dampU, dampV } = grid;
  for (let j = 0; j < ny; j++) {
    const row = j * nx;
    for (let i = 0; i < nx; i++) {
      if (mat[row + i] === MAT_RIGID) continue;
      let d = 0;
      if (i < W) d = Math.max(d, (W - i) / W);
      if (i >= nx - W) d = Math.max(d, (i - (nx - 1 - W)) / W);
      if (d > 0) {
        mat[row + i] = MAT_PML;
        dampP[row + i] = sigmaMax * d * d * d;
      }
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 1; i < nx; i++) {
      dampU[j * (nx + 1) + i] = 0.5 * (dampP[j * nx + (i - 1)] + dampP[j * nx + i]);
    }
  }
  for (let j = 1; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      dampV[j * nx + i] = 0.5 * (dampP[(j - 1) * nx + i] + dampP[j * nx + i]);
    }
  }
}

/**
 * 1. Schroeder QRD Diffuser (N = 7)
 * Sequence s_n = n^2 mod 7 = [0, 1, 4, 2, 2, 4, 1], repeated 2 periods (14 wells).
 * Design frequency f_d = 420 Hz (lambda_d = 0.817 m, max well depth 4/7 * lambda_d/2 = 0.233 m).
 * Open PML boundaries around the measurement half-space so only the back wall reflects.
 */
export const PRESET_QRD_DIFFUSER = {
  id: "qrd_diffuser",
  group: "metamaterial",
  mandatory: false,
  name: { de: "Schroeder-QRD-Diffusor (N=7)", en: "Schroeder QRD Diffuser (N=7)" },
  subtitle: {
    de: "Phasengitter streut Schall breit in den Raum statt nur spiegelnd zurück",
    en: "Phase grating scatters sound broadly instead of a pure specular bounce",
  },
  dx: 0.04,
  courant: 0.65,
  f0: 460.0,
  durationS: 0.09,
  pmlWidth: 14,
  buildGrid(dx = this.dx, opts = {}) {
    const flatWall = Boolean(opts.flatWall);
    const freeField = Boolean(opts.freeField);
    const pmlW = Math.round(0.56 / dx); // 14 cells at dx=0.04
    const nx = Math.round(6.8 / dx);    // 170 cells
    const ny = Math.round(5.6 / dx);    // 140 cells
    const g = new FdtdGrid(nx, ny, dx, this.courant);
    g.setupPml(pmlW, 3800.0);

    const N = 7;
    const periods = 1;
    const seq = Array.from({ length: N }, (_, n) => (n * n) % N);
    const fd = 420.0;
    const lambdaD = g.c / fd;
    const wellPitchCells = Math.max(4, Math.round(0.24 / dx)); // 6 cells (0.24 m)
    const finCells = 1;
    const totalWells = N * periods;
    const totalSpanCells = totalWells * wellPitchCells + finCells;
    const yStart = Math.floor((ny - totalSpanCells) / 2);
    const xFront = Math.round(4.6 / dx); // front aperture plane of diffuser
    const maxDepthCells = Math.round(((4 / N) * (lambdaD / 2)) / dx); // ~6 cells
    const xBackSolid = xFront + maxDepthCells + 2;

    // Solid backing behind the diffuser aperture (omitted in freeField reference)
    if (!freeField) {
      fillRect(g, xFront, yStart, xBackSolid, yStart + totalSpanCells - 1, MAT_RIGID);
    }

    if (!freeField && !flatWall) {
      // Carve QRD wells into the rigid backing, leaving 1-cell rigid divider fins
      for (let w = 0; w < totalWells; w++) {
        const sn = seq[w % N];
        const depthM = (sn / N) * (lambdaD / 2);
        const depthCells = Math.round(depthM / dx);
        if (depthCells > 0) {
          const wy0 = yStart + finCells + w * wellPitchCells;
          const wy1 = wy0 + wellPitchCells - finCells - 1;
          fillRect(g, xFront, wy0, xFront + depthCells - 1, wy1, MAT_AIR);
        }
      }
    }

    // Source centered in front of the diffuser
    const sx = Math.round(1.4 / dx);
    const sy = Math.round(ny / 2);

    // Arc of receivers at radius R = 1.6 m from diffuser center (xFront, sy)
    const R = 1.6;
    const rxSpec = Math.round((4.6 - R) / dx);
    const listeners = [
      {
        id: "specular",
        label: { de: "Spiegelachse (0°)", en: "Specular Axis (0°)" },
        x: rxSpec,
        y: sy,
      },
      {
        id: "off35",
        label: { de: "Streuwinkel 35°", en: "Scattered 35°" },
        x: Math.round((4.6 - R * Math.cos((35 * Math.PI) / 180)) / dx),
        y: Math.round(sy + (R * Math.sin((35 * Math.PI) / 180)) / dx),
      },
      {
        id: "off55",
        label: { de: "Streuwinkel 55°", en: "Scattered 55°" },
        x: Math.round((4.6 - R * Math.cos((55 * Math.PI) / 180)) / dx),
        y: Math.round(sy - (R * Math.sin((55 * Math.PI) / 180)) / dx),
      },
    ];

    return {
      grid: g,
      source: { x: sx, y: sy },
      listeners,
      meta: {
        flatWall,
        primeN: N,
        sequence: seq,
        designFreqHz: fd,
        maxDepthM: Number(((4 / N) * (lambdaD / 2)).toFixed(3)),
        xFrontM: 4.6,
      },
    };
  },
};

/**
 * 2. 2D Helmholtz Side-Branch Resonator Chamber
 * Rigid-walled acoustic duct with left/right PML terminations and a side cavity
 * coupled through a narrow neck. Produces a sharp transmission notch at the 2D
 * Helmholtz frequency f_H ~ (c / 2pi) * sqrt(w / (A_cav * L_eff)).
 */
export const PRESET_HELMHOLTZ_CHAMBER = {
  id: "helmholtz_chamber",
  group: "metamaterial",
  mandatory: false,
  name: { de: "Helmholtz-Resonator-Kammer", en: "Helmholtz Resonator Chamber" },
  subtitle: {
    de: "Seitenkammer mit schmalem Hals schluckt gezielt eine Resonanzfrequenz",
    en: "Side cavity with narrow neck creates a sharp transmission notch",
  },
  dx: 0.04,
  courant: 0.65,
  f0: 240.0,
  durationS: 0.30,
  pmlWidth: 16,
  buildGrid(dx = this.dx, opts = {}) {
    const sealCavity = Boolean(opts.sealCavity);
    const nx = Math.round(8.0 / dx); // 200 cells
    const ny = Math.round(2.8 / dx); // 70 cells
    const g = new FdtdGrid(nx, ny, dx, this.courant);

    // Fill entire domain with rigid material, then carve the horizontal duct + Helmholtz cavity
    fillRect(g, 0, 0, nx - 1, ny - 1, MAT_RIGID);

    // Main horizontal duct: height 0.64 m (16 cells), centered in lower half
    const ductY0 = Math.round(0.56 / dx);
    const ductH = Math.round(0.64 / dx);
    const ductY1 = ductY0 + ductH - 1;
    fillRect(g, 0, ductY0, nx - 1, ductY1, MAT_AIR);

    // Helmholtz neck & cavity above the duct at x = 4.0 m
    const neckWCells = Math.max(3, Math.round(0.20 / dx)); // 5 cells = 0.20 m
    const neckLCells = Math.max(2, Math.round(0.12 / dx)); // 3 cells = 0.12 m
    const cavWCells = Math.round(0.44 / dx);               // 11 cells = 0.44 m
    const cavHCells = Math.round(0.40 / dx);               // 10 cells = 0.40 m

    const cx = Math.round(4.0 / dx);
    const neckX0 = cx - Math.floor(neckWCells / 2);
    const neckX1 = neckX0 + neckWCells - 1;
    const neckY0 = ductY1 + 1;
    const neckY1 = neckY0 + neckLCells - 1;

    const cavX0 = cx - Math.floor(cavWCells / 2);
    const cavX1 = cavX0 + cavWCells - 1;
    const cavY0 = neckY1 + 1;
    const cavY1 = cavY0 + cavHCells - 1;

    if (!sealCavity) {
      fillRect(g, neckX0, neckY0, neckX1, neckY1, MAT_AIR);
      fillRect(g, cavX0, cavY0, cavX1, cavY1, MAT_AIR);
    }

    // Left/right PML inside the duct so no end-reflections pollute the transfer function
    const pmlW = Math.round(0.64 / dx); // 16 cells
    setupLeftRightPml(g, pmlW, 3500.0);

    const wM = neckWCells * dx;
    const lM = neckLCells * dx;
    const aCav = cavWCells * dx * cavHCells * dx;
    const lEff = lM + 0.85 * wM;
    const fHelmholtz = (g.c / (2 * Math.PI)) * Math.sqrt(wM / (aCav * lEff));

    const ductMidY = Math.round((ductY0 + ductY1) / 2);
    const sx = Math.round(1.6 / dx);
    const listeners = [
      {
        id: "downstream",
        label: { de: "Hinter Resonator (Transmission)", en: "Downstream (Transmission)" },
        x: Math.round(6.2 / dx),
        y: ductMidY,
      },
      {
        id: "cavity",
        label: { de: "Im Resonator-Hohlraum", en: "Inside Resonator Cavity" },
        x: cx,
        y: sealCavity ? ductMidY : Math.round((cavY0 + cavY1) / 2),
      },
      {
        id: "upstream",
        label: { de: "Vor Resonator", en: "Upstream" },
        x: Math.round(2.8 / dx),
        y: ductMidY,
      },
    ];

    return {
      grid: g,
      source: { x: sx, y: ductMidY },
      listeners,
      meta: {
        sealCavity,
        neckWidthM: Number(wM.toFixed(3)),
        neckLengthM: Number(lM.toFixed(3)),
        cavityAreaM2: Number(aCav.toFixed(4)),
        predictedFreqHz: Number(fHelmholtz.toFixed(1)),
      },
    };
  },
};

/**
 * 3. 2D Phononic Crystal (Bragg Bandgap)
 * Rigid-walled waveguide containing a 5x8 square lattice of rigid cylinders
 * (lattice constant a = 0.40 m, radius r = 0.12 m, filling fraction 28.3 %).
 * First Bragg frequency: f_Bragg = c / (2a) = 428.75 Hz.
 */
export const PRESET_PHONONIC_CRYSTAL = {
  id: "phononic_crystal",
  group: "metamaterial",
  mandatory: false,
  name: { de: "Phononischer Kristall (Bragg-Bandlücke)", en: "Phononic Crystal (Bragg Bandgap)" },
  subtitle: {
    de: "Periodisches Säulengitter blockiert Frequenzen um 430 Hz durch Bragg-Interferenz",
    en: "Periodic cylinder lattice blocks waves around 430 Hz via Bragg interference",
  },
  dx: 0.04,
  courant: 0.65,
  f0: 360.0,
  durationS: 0.22,
  pmlWidth: 16,
  buildGrid(dx = this.dx, opts = {}) {
    const emptyWaveguide = Boolean(opts.emptyWaveguide);
    const aM = 0.40;
    const rM = 0.16;
    const nCols = 5;
    const nRows = 8;
    const wgH = nRows * aM; // 3.20 m

    const nx = Math.round(7.6 / dx);        // 190 cells
    const ny = Math.round((wgH + 0.16) / dx); // 84 cells (2 rigid border cells top & bottom)
    const g = new FdtdGrid(nx, ny, dx, this.courant);

    // Rigid top and bottom waveguide walls (2 cells thick)
    fillRect(g, 0, 0, nx - 1, 1, MAT_RIGID);
    fillRect(g, 0, ny - 2, nx - 1, ny - 1, MAT_RIGID);

    // Place 5x8 square lattice of rigid cylinders centered at x = 3.0..4.6 m
    const xStartM = 3.0;
    const yBaseM = 2 * dx;
    const rCells = rM / dx;
    const cylinders = [];
    if (!emptyWaveguide) {
      for (let col = 0; col < nCols; col++) {
        const cxM = xStartM + col * aM;
        for (let row = 0; row < nRows; row++) {
          const cyM = yBaseM + (row + 0.5) * aM;
          drawDisk(g, cxM / dx, cyM / dx, rCells, MAT_RIGID);
          cylinders.push({ xM: cxM, yM: cyM });
        }
      }
    }

    // Left and right PML terminations
    const pmlW = Math.round(0.64 / dx); // 16 cells
    setupLeftRightPml(g, pmlW, 3500.0);

    const midY = Math.round(ny / 2);
    const sx = Math.round(1.6 / dx);
    const fBragg = g.c / (2 * aM);
    const fillingFraction = (Math.PI * rM * rM) / (aM * aM);

    const listeners = [
      {
        id: "transmitted",
        label: { de: "Hinter Kristall (Transmission)", en: "Behind Crystal (Transmission)" },
        x: Math.round(5.8 / dx),
        y: midY,
      },
      {
        id: "off_axis",
        label: { de: "Hinter Kristall (versetzt)", en: "Behind Crystal (off-axis)" },
        x: Math.round(5.8 / dx),
        y: Math.round(midY + (0.8 / dx)),
      },
      {
        id: "reflected",
        label: { de: "Vor Kristall (Reflexion)", en: "In Front of Crystal (Reflection)" },
        x: Math.round(2.3 / dx),
        y: midY,
      },
    ];

    return {
      grid: g,
      source: { x: sx, y: midY },
      listeners,
      meta: {
        emptyWaveguide,
        latticeConstantM: aM,
        cylinderRadiusM: rM,
        nCols,
        nRows,
        fillingFraction: Number(fillingFraction.toFixed(3)),
        braggFreqHz: Number(fBragg.toFixed(2)),
        cylinderCount: cylinders.length,
      },
    };
  },
};

export const METAMATERIAL_PRESETS = [
  PRESET_QRD_DIFFUSER,
  PRESET_HELMHOLTZ_CHAMBER,
  PRESET_PHONONIC_CRYSTAL,
];

export const METAMATERIAL_PRESETS_BY_ID = Object.fromEntries(
  METAMATERIAL_PRESETS.map((p) => [p.id, p])
);

/**
 * Compute single-sided magnitude spectrum |H(f)| via radix-2 FFT (pure JS, zero deps).
 */
export function computeSpectrum(signal, fs) {
  let nfft = 1;
  while (nfft < signal.length) nfft <<= 1;
  const re = new Float64Array(nfft);
  const im = new Float64Array(nfft);
  for (let i = 0; i < signal.length; i++) re[i] = signal[i];

  // Bit-reversal permutation
  for (let i = 1, j = 0; i < nfft; i++) {
    let bit = nfft >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
    }
  }
  // Cooley-Tukey
  for (let len = 2; len <= nfft; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wRe = Math.cos(ang);
    const wIm = Math.sin(ang);
    for (let i = 0; i < nfft; i += len) {
      let uRe = 1, uIm = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const a = i + j;
        const b = a + half;
        const tRe = re[b] * uRe - im[b] * uIm;
        const tIm = re[b] * uIm + im[b] * uRe;
        re[b] = re[a] - tRe;
        im[b] = im[a] - tIm;
        re[a] += tRe;
        im[a] += tIm;
        const nuRe = uRe * wRe - uIm * wIm;
        uIm = uRe * wIm + uIm * wRe;
        uRe = nuRe;
      }
    }
  }

  const bins = (nfft >> 1) + 1;
  const freqs = new Float64Array(bins);
  const mag = new Float64Array(bins);
  const df = fs / nfft;
  for (let k = 0; k < bins; k++) {
    freqs[k] = k * df;
    mag[k] = Math.hypot(re[k], im[k]);
  }
  return { freqs, mag, df, nfft };
}

/**
 * Run any metamaterial preset and return impulse responses + timing.
 */
export function runMetaPreset(preset, opts = {}) {
  const dx = opts.dx ?? preset.dx;
  const f0 = opts.f0 ?? preset.f0;
  const durationS = opts.durationS ?? preset.durationS;
  const built = preset.buildGrid(dx, opts.buildOpts || {});
  const { grid, source, listeners, meta } = built;

  const fs = 1.0 / grid.dt;
  const steps = Math.ceil(durationS * fs);
  const t0 = 1.5 / f0;
  const rirs = listeners.map(() => new Float64Array(steps));

  const tStart = performance.now();
  for (let n = 0; n < steps; n++) {
    const t = n * grid.dt;
    const src = t < 3.5 * t0 ? ricker(t, t0, f0) : 0.0;
    grid.step(source.x, source.y, src);
    for (let k = 0; k < listeners.length; k++) {
      const L = listeners[k];
      rirs[k][n] = grid.p[L.y * grid.nx + L.x];
    }
  }
  const elapsedMs = performance.now() - tStart;
  return { presetId: preset.id, dx, dt: grid.dt, fs, steps, f0, source, listeners, meta, rirs, elapsedMs };
}
