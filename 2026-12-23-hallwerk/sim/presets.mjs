/**
 * Hallwerk — Phase 1 Architectural Presets Library (Pure ESM)
 *
 * The 4 mandatory Phase-1 presets defined in PROPOSAL.md (all 2D floorplan models):
 *   1. concert_shoebox & concert_vineyard — Konzerthalle (Schuhschachtel vs. Weinberg)
 *   2. whispering_gallery                 — Elliptisches Flüstergewölbe
 *   3. parabolic_mirror                   — Parabolspiegel (fokussiert vs. defokussiert)
 *   4. cathedral_pillars                  — Kathedrale mit Säulen (Beugung & Schallschatten)
 */

import { FdtdGrid, MAT_AIR, MAT_RIGID, MAT_ABS, alphaToZeta, ricker } from "./fdtd_core.mjs";
import { computeIso3382, estimateGridGeometry } from "./iso3382.mjs";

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

function drawWallBorder(grid, alphaWall, alphaBack = alphaWall) {
  const zSide = alphaToZeta(alphaWall);
  const zBack = alphaToZeta(alphaBack);
  for (let j = 0; j < grid.ny; j++) {
    for (let i = 0; i < grid.nx; i++) {
      if (i === 0 || i === grid.nx - 1 || j === 0 || j === grid.ny - 1) {
        const isBack = i === grid.nx - 1;
        grid.mat[j * grid.nx + i] = MAT_ABS;
        grid.zeta[j * grid.nx + i] = isBack ? zBack : zSide;
      }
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

function drawSegment(grid, x0, y0, x1, y1, thicknessCells, matType, zetaVal = 1e9) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) * 2));
  const halfT = Math.max(0.5, thicknessCells * 0.5);
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    drawDisk(grid, x0 + dx * t, y0 + dy * t, halfT, matType, zetaVal);
  }
}

/**
 * 1a. Konzerthalle — Schuhschachtel (Shoebox Concert Hall)
 * 16.0 m x 10.0 m interior at dx = 0.08 m (202 x 127 grid).
 * Parallel side walls (wood/plaster alpha = 0.12), absorptive rear wall (alpha = 0.30).
 */
export const PRESET_CONCERT_SHOEBOX = {
  id: "concert_shoebox",
  group: "concert_hall",
  mandatory: true,
  name: { de: "Konzerthalle (Schuhschachtel)", en: "Concert Hall (Shoebox)" },
  subtitle: {
    de: "Klassischer Rechtecksaal mit starken frühen Seitenreflexionen",
    en: "Classic rectangular hall with strong early lateral reflections",
  },
  dx: 0.08,
  courant: 0.65,
  f0: 260.0,
  durationS: 1.4,
  pmlWidth: 0,
  buildGrid(dx = this.dx) {
    const ix = Math.round(16.0 / dx);
    const iy = Math.round(10.0 / dx);
    const g = new FdtdGrid(ix + 2, iy + 2, dx, this.courant);
    drawWallBorder(g, 0.12, 0.30);

    const sx = Math.round(2.4 / dx);
    const sy = Math.round(5.0 / dx);
    const listeners = [
      { id: "front_center", label: { de: "Vorne Mitte", en: "Front Center" }, x: Math.round(6.0 / dx), y: Math.round(5.0 / dx) },
      { id: "front_side",   label: { de: "Vorne Seite", en: "Front Side" },   x: Math.round(6.0 / dx), y: Math.round(2.2 / dx) },
      { id: "mid_center",   label: { de: "Mitte Zentral", en: "Mid Center" }, x: Math.round(10.0 / dx), y: Math.round(5.0 / dx) },
      { id: "mid_side",     label: { de: "Mitte Seite", en: "Mid Side" },     x: Math.round(10.0 / dx), y: Math.round(2.0 / dx) },
      { id: "rear_center",  label: { de: "Hinten Mitte", en: "Rear Center" }, x: Math.round(13.6 / dx), y: Math.round(5.0 / dx) },
      { id: "rear_side",    label: { de: "Hinten Seite", en: "Rear Side" },   x: Math.round(13.6 / dx), y: Math.round(2.4 / dx) },
    ];
    return { grid: g, source: { x: sx, y: sy }, listeners };
  },
};

/**
 * 1b. Konzerthalle — Weinberg (Vineyard Concert Hall)
 * Same 16.0 m x 10.0 m outer footprint at dx = 0.08 m, but with tapered vineyard perimeter
 * and angled low terraced reflector walls that direct early reflections to center & mid seats.
 */
export const PRESET_CONCERT_VINEYARD = {
  id: "concert_vineyard",
  group: "concert_hall",
  mandatory: true,
  name: { de: "Konzerthalle (Weinberg)", en: "Concert Hall (Vineyard)" },
  subtitle: {
    de: "Terrassierte Leitwände für frühe Reflexionen im Zentrum",
    en: "Terraced reflector walls directing early energy to central seats",
  },
  dx: 0.08,
  courant: 0.65,
  f0: 260.0,
  durationS: 1.4,
  pmlWidth: 0,
  buildGrid(dx = this.dx) {
    const ix = Math.round(16.0 / dx);
    const iy = Math.round(10.0 / dx);
    const g = new FdtdGrid(ix + 2, iy + 2, dx, this.courant);
    const zWood = alphaToZeta(0.12);
    const zRear = alphaToZeta(0.30);
    const zBaffle = alphaToZeta(0.08);
    drawWallBorder(g, 0.12, 0.30);

    // Chamfered vineyard corners (front stage taper & rear polygon)
    for (let j = 1; j < g.ny - 1; j++) {
      for (let i = 1; i < g.nx - 1; i++) {
        const xm = i * dx;
        const ym = j * dx;
        const dyCenter = Math.abs(ym - 5.0);
        // Front stage taper: narrows slightly near stage
        if (xm < 3.0 && dyCenter > 3.2 + 0.6 * xm) {
          g.mat[j * g.nx + i] = MAT_ABS;
          g.zeta[j * g.nx + i] = zWood;
        }
        // Rear polygon taper
        if (xm > 13.0 && dyCenter > 5.0 - 0.65 * (xm - 13.0)) {
          g.mat[j * g.nx + i] = MAT_ABS;
          g.zeta[j * g.nx + i] = zRear;
        }
      }
    }

    // Terraced vineyard reflector walls (symmetric angled baffles directing early sound inward)
    const tCells = Math.max(2, Math.round(0.24 / dx));
    // Mid-hall side terrace walls (angled toward center seats)
    drawSegment(g, 5.2 / dx, 1.1 / dx, 8.6 / dx, 2.8 / dx, tCells, MAT_ABS, zBaffle);
    drawSegment(g, 5.2 / dx, 8.9 / dx, 8.6 / dx, 7.2 / dx, tCells, MAT_ABS, zBaffle);
    // Rear terrace reflector panels
    drawSegment(g, 9.8 / dx, 1.0 / dx, 12.6 / dx, 2.5 / dx, tCells, MAT_ABS, zBaffle);
    drawSegment(g, 9.8 / dx, 9.0 / dx, 12.6 / dx, 7.5 / dx, tCells, MAT_ABS, zBaffle);

    const sx = Math.round(2.4 / dx);
    const sy = Math.round(5.0 / dx);
    const listeners = [
      { id: "front_center", label: { de: "Vorne Mitte", en: "Front Center" }, x: Math.round(6.0 / dx), y: Math.round(5.0 / dx) },
      { id: "front_side",   label: { de: "Vorne Seite", en: "Front Side" },   x: Math.round(6.0 / dx), y: Math.round(3.1 / dx) },
      { id: "mid_center",   label: { de: "Mitte Zentral", en: "Mid Center" }, x: Math.round(10.0 / dx), y: Math.round(5.0 / dx) },
      { id: "mid_side",     label: { de: "Mitte Seite", en: "Mid Side" },     x: Math.round(10.0 / dx), y: Math.round(3.0 / dx) },
      { id: "rear_center",  label: { de: "Hinten Mitte", en: "Rear Center" }, x: Math.round(13.2 / dx), y: Math.round(5.0 / dx) },
      { id: "rear_side",    label: { de: "Hinten Seite", en: "Rear Side" },   x: Math.round(12.8 / dx), y: Math.round(3.4 / dx) },
    ];
    return { grid: g, source: { x: sx, y: sy }, listeners };
  },
};

/**
 * 2. Elliptisches Fluestergewoelbe (Elliptical Whispering Gallery)
 * Semi-axes a = 5.0 m, b = 3.6 m at dx = 0.05 m -> focal distance 2*f = 6.94 m.
 */
export const PRESET_WHISPERING_GALLERY = {
  id: "whispering_gallery",
  group: "whispering_gallery",
  mandatory: true,
  name: { de: "Elliptisches Fluestergewoelbe", en: "Elliptical Whispering Gallery" },
  subtitle: {
    de: "Alle Reflexionen von Brennpunkt F1 treffen gleichzeitig in F2 ein",
    en: "All wall reflections from focus F1 converge simultaneously at F2",
  },
  dx: 0.05,
  courant: 0.65,
  f0: 350.0,
  durationS: 0.06,
  pmlWidth: 0,
  buildGrid(dx = this.dx) {
    const aM = 5.0;
    const bM = 3.6;
    const fM = Math.sqrt(aM * aM - bM * bM);
    const nx = Math.round((2 * aM + 1.0) / dx);
    const ny = Math.round((2 * bM + 1.0) / dx);
    const g = new FdtdGrid(nx, ny, dx, this.courant);

    const cx = 0.5 * (nx - 1);
    const cy = 0.5 * (ny - 1);
    const aCells = aM / dx;
    const bCells = bM / dx;
    const fCells = fM / dx;

    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const rx = (i - cx) / aCells;
        const ry = (j - cy) / bCells;
        if (rx * rx + ry * ry >= 1.0) {
          g.mat[j * nx + i] = MAT_RIGID;
        }
      }
    }

    const f1x = Math.round(cx - fCells);
    const f1y = Math.round(cy);
    const f2x = Math.round(cx + fCells);
    const f2y = Math.round(cy);
    const ctrlX = Math.round(cx + fCells - 0.15 / dx);
    const ctrlY = Math.round(cy + 1.40 / dx);

    return {
      grid: g,
      source: { x: f1x, y: f1y },
      listeners: [
        { id: "focus_f2", label: { de: "Brennpunkt F2", en: "Focus F2" }, x: f2x, y: f2y },
        { id: "control",  label: { de: "Kontrollpunkt", en: "Control Point" }, x: ctrlX, y: ctrlY },
      ],
      meta: { aM, bM, fM, reflectedPathM: 2 * aM, directPathM: 2 * fM },
    };
  },
};

/**
 * 3. Parabolspiegel (Parabolic Acoustic Mirror)
 * Open PML domain (10.0 m x 8.0 m at dx = 0.05 m) with a rigid parabolic reflector
 * x = x0 + (y - yc)^2 / (4 * f), f = 1.6 m.
 * Point source at focus (x0 + f, yc) collimates into a plane wavefront traveling +x.
 */
export const PRESET_PARABOLIC_MIRROR = {
  id: "parabolic_mirror",
  group: "parabolic_mirror",
  mandatory: true,
  name: { de: "Parabolspiegel", en: "Parabolic Mirror" },
  subtitle: {
    de: "Punktquelle im Brennpunkt wird zu einer ebenen Wellenfront gebündelt",
    en: "Point source at the focus is collimated into a plane wavefront",
  },
  dx: 0.05,
  courant: 0.65,
  f0: 360.0,
  durationS: 0.045,
  pmlWidth: 16,
  buildGrid(dx = this.dx, opts = {}) {
    const defocused = Boolean(opts.defocused);
    const nx = Math.round(10.0 / dx);
    const ny = Math.round(8.0 / dx);
    const pmlW = Math.round((this.pmlWidth * 0.05) / dx);
    const g = new FdtdGrid(nx, ny, dx, this.courant);
    g.setupPml(pmlW, 3500.0);

    const x0M = 1.6;    // mirror vertex x
    const ycM = 4.0;    // mirror axis y
    const fM = 1.4;     // focal length
    const halfApM = 2.2; // half-aperture (y in [1.8, 6.2] m)
    const wallThickM = 0.16;

    // Rasterize rigid parabolic shell
    for (let j = pmlW; j < ny - pmlW; j++) {
      const ym = j * dx;
      const dy = ym - ycM;
      if (Math.abs(dy) > halfApM) continue;
      const xParab = x0M + (dy * dy) / (4.0 * fM);
      for (let i = pmlW; i < nx - pmlW; i++) {
        const xm = i * dx;
        if (xm <= xParab && xm >= xParab - wallThickM) {
          g.mat[j * nx + i] = MAT_RIGID;
        }
      }
    }

    // Source: exact focus (x0 + f) vs defocused inside focal length (x0 + 0.45*f -> diverging beam)
    const srcXM = defocused ? x0M + 0.45 * fM : x0M + fM;
    const srcYM = ycM;
    const sx = Math.round(srcXM / dx);
    const sy = Math.round(srcYM / dx);

    // 5 vertical probe listeners at x = 6.6 m across aperture y = yc + {-1.2, -0.6, 0, +0.6, +1.2}
    const probeXM = 6.6;
    const offsets = [-1.2, -0.6, 0.0, 0.6, 1.2];
    const listeners = offsets.map((dyM, idx) => ({
      id: `probe_${idx}`,
      label: { de: `Sonde ${idx + 1} (y=${dyM >= 0 ? "+" : ""}${dyM.toFixed(1)} m)`, en: `Probe ${idx + 1} (y=${dyM >= 0 ? "+" : ""}${dyM.toFixed(1)} m)` },
      x: Math.round(probeXM / dx),
      y: Math.round((ycM + dyM) / dx),
      dyM,
    }));

    return {
      grid: g,
      source: { x: sx, y: sy },
      listeners,
      meta: { x0M, ycM, fM, halfApM, probeXM, defocused, reflectedPathM: fM + (probeXM - x0M) },
    };
  },
};

/**
 * 4. Kathedrale mit Saeulen (Cathedral with Pillars)
 * 12.0 m x 8.0 m stone hall (alpha = 0.08) with rigid circular stone pillars (diameter 0.90 m).
 * Demonstrates frequency-dependent diffraction vs acoustic shadow behind a pillar.
 */
export const PRESET_CATHEDRAL_PILLARS = {
  id: "cathedral_pillars",
  group: "cathedral_pillars",
  mandatory: true,
  name: { de: "Kathedrale mit Saeulen", en: "Cathedral with Pillars" },
  subtitle: {
    de: "Beugung tiefer Frequenzen vs. Schallschatten hoher Frequenzen hinter Säulen",
    en: "Low-frequency diffraction vs high-frequency acoustic shadow behind pillars",
  },
  dx: 0.05,
  courant: 0.65,
  f0: 250.0,
  durationS: 0.04,
  pmlWidth: 14,
  buildGrid(dx = this.dx, opts = {}) {
    const openBoundary = opts.openBoundary !== undefined ? Boolean(opts.openBoundary) : false;
    const includePillars = opts.includePillars !== undefined ? Boolean(opts.includePillars) : true;
    const singlePillar = Boolean(opts.singlePillar);
    const nx = Math.round(12.0 / dx);
    const ny = Math.round(8.0 / dx);
    const g = new FdtdGrid(nx, ny, dx, this.courant);

    if (openBoundary) {
      // Open PML mode isolates direct-wave diffraction around the pillar cleanly from wall echoes
      const pmlW = Math.round((this.pmlWidth * 0.05) / dx);
      g.setupPml(pmlW, 3500.0);
    } else {
      drawWallBorder(g, 0.08, 0.08);
    }

    // Colonnade of rigid stone pillars (radius 0.45 m -> diameter 0.90 m)
    const rCells = 0.45 / dx;
    const allPillars = [
      { xM: 5.0, yM: 4.0 }, // central pillar directly blocking source -> shadow line
      { xM: 5.0, yM: 1.8 },
      { xM: 5.0, yM: 6.2 },
      { xM: 8.2, yM: 1.8 },
      { xM: 8.2, yM: 6.2 },
    ];
    const pillars = includePillars ? (singlePillar ? [allPillars[0]] : allPillars) : [];
    for (const p of pillars) {
      drawDisk(g, p.xM / dx, p.yM / dx, rCells, MAT_RIGID);
    }

    // Source at (2.2 m, 4.0 m)
    const sx = Math.round(2.2 / dx);
    const sy = Math.round(4.0 / dx);

    // Shadow listener in geometric umbra behind central pillar (5.80 m, 4.20 m) — slightly off
    // exact symmetry axis to avoid the constructive Arago-Poisson centerline bright spot.
    const listeners = [
      { id: "shadow", label: { de: "Schattenzone (hinter Säule)", en: "Shadow Zone (behind pillar)" }, x: Math.round(5.80 / dx), y: Math.round(4.20 / dx) },
      { id: "aisle",  label: { de: "Freier Gang", en: "Open Aisle" }, x: Math.round(5.80 / dx), y: Math.round(2.90 / dx) },
      { id: "nave",   label: { de: "Kirchenschiff hinten", en: "Rear Nave" }, x: Math.round(9.80 / dx), y: Math.round(4.00 / dx) },
    ];

    return {
      grid: g,
      source: { x: sx, y: sy },
      listeners,
      meta: { pillarDiameterM: 0.90, pillars, openBoundary },
    };
  },
};

export const MANDATORY_PRESETS = [
  PRESET_CONCERT_SHOEBOX,
  PRESET_CONCERT_VINEYARD,
  PRESET_WHISPERING_GALLERY,
  PRESET_PARABOLIC_MIRROR,
  PRESET_CATHEDRAL_PILLARS,
];

export const PRESETS_BY_ID = Object.fromEntries(MANDATORY_PRESETS.map(p => [p.id, p]));

/**
 * Run a preset in JS FDTD and record impulse responses for all listeners.
 */
export function runPresetRir(preset, opts = {}) {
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

  const iso3382 = opts.skipIso ? null : rirs.map(h => computeIso3382(h, fs));
  const geometry2D = estimateGridGeometry(grid);

  return {
    presetId: preset.id,
    dx,
    dt: grid.dt,
    fs,
    steps,
    f0,
    t0,
    source,
    listeners,
    meta,
    rirs,
    iso3382,
    geometry2D,
    elapsedMs,
  };
}
