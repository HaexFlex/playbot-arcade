// Trommelklang Phase 5b — Pure-JS custom polygon drum editor & live Dirichlet solver.
// Zero dependencies, ES module (works in browser and Node.js).
// Uses Shortley-Weller grid + Banded Cholesky + Shift-Invert Lanczos from js_solver_spike.mjs,
// plus full Jacobi eigenvectors to reconstruct spatial Chladni modes and modal_synth.mjs strike data.

import {
  buildGrid,
  bandCholesky,
  bandSolve,
  pointInPolygon,
  onBoundary,
  POLYGONS,
} from "./js_solver_spike.mjs";

export const DRAW_I18N = {
  "de-CH": {
    tabDraw: "Eigene Trommel",
    drawTitle: "Eigene Trommel zeichnen",
    drawSubtitle: "Ziehe Ecken, wähle eine Vorlage oder setze den Anschlagpunkt — die Eigenmoden und der Klang werden live im Browser berechnet.",
    accuracyBadge: "Live-Gitterlöser (Shortley–Weller): ca. 1–2 % Genauigkeit vs. P2-FEM",
    presetLabel: "Vorlage",
    preset_square: "Quadrat",
    preset_l_shape: "L-Gebiet",
    preset_triangle: "Dreieck",
    preset_star: "5-Stern",
    preset_gww_a: "GWW 7₁ A",
    preset_gww_b: "GWW 7₁ B",
    toolLabel: "Werkzeug",
    toolEdit: "Ecken bearbeiten",
    toolStrike: "Anschlagpunkt",
    btnDeleteVertex: "Ecke entfernen",
    btnReset: "Zurücksetzen",
    btnStrike: "Trommel anschlagen",
    modeLabel: "Chladni-Mode",
    hintEdit: "Ecken ziehen · auf «+» an einer Kante klicken, um eine Ecke einzufügen · im Modus «Anschlagpunkt» direkt in die Trommel klicken.",
    hintStrike: "Klicke oder tippe in die Trommel, um den Anschlagpunkt zu versetzen und sofort anzuschlagen.",
    statArea: "Fläche A",
    statPerim: "Umfang L",
    statCornerC: "Kacs Ecken-Invariante C",
    statConvex: "Form",
    convexYes: "Konvex",
    convexNo: "Nicht-konvex",
    statSolve: "Live-Rechenzeit",
    statGrid: "Gitter / Freiheitsgrade",
    specTitle: "Live-Spektrum & Modalanregung (erste 15 Moden)",
    specHint: "Klicke auf eine Zeile, um die zugehörige Chladni-Mode anzuzeigen.",
    thMode: "Mode",
    thLambda: "λ_k",
    thFreq: "f_k (Hz)",
    thRatio: "f_k / f₁",
    thExcite: "Anregung am Anschlagpunkt",
    errTooFew: "Mindestens 3 Ecken erforderlich.",
    errSelfIntersect: "Das Polygon überschneidet sich selbst — bitte Ecken entwirren.",
    errArea: "Die Fläche ist zu klein für ein stabiles Gitter.",
    errGridEmpty: "Zu wenige innere Gitterpunkte — bitte die Form etwas breiter ziehen.",
    errSolver: "Live-Löser fehlgeschlagen: ",
    f1Note: "Grundton skaliert mit der Fläche (Einheitsquadrat = 160 Hz, geklemmt auf 65–660 Hz).",
  },
  en: {
    tabDraw: "Draw Drum",
    drawTitle: "Draw Your Own Drum",
    drawSubtitle: "Drag vertices, pick a preset, or move the strike point — eigenmodes and modal audio are computed live in your browser.",
    accuracyBadge: "Live grid solver (Shortley–Weller): ~1–2% accuracy vs. P2-FEM",
    presetLabel: "Preset",
    preset_square: "Square",
    preset_l_shape: "L-Shape",
    preset_triangle: "Triangle",
    preset_star: "5-Star",
    preset_gww_a: "GWW 7₁ A",
    preset_gww_b: "GWW 7₁ B",
    toolLabel: "Tool",
    toolEdit: "Edit Vertices",
    toolStrike: "Strike Point",
    btnDeleteVertex: "Remove vertex",
    btnReset: "Reset",
    btnStrike: "Strike drum",
    modeLabel: "Chladni mode",
    hintEdit: "Drag vertices · click «+» on any edge to insert a vertex · switch to «Strike Point» to tap anywhere inside the drum.",
    hintStrike: "Click or tap inside the drum to move the strike point and hear it immediately.",
    statArea: "Area A",
    statPerim: "Perimeter L",
    statCornerC: "Kac's corner invariant C",
    statConvex: "Shape",
    convexYes: "Convex",
    convexNo: "Non-convex",
    statSolve: "Live solve time",
    statGrid: "Grid / DOF",
    specTitle: "Live Spectrum & Modal Excitation (first 15 modes)",
    specHint: "Click any row to display that Chladni mode.",
    thMode: "Mode",
    thLambda: "λ_k",
    thFreq: "f_k (Hz)",
    thRatio: "f_k / f₁",
    thExcite: "Excitation at strike point",
    errTooFew: "At least 3 vertices are required.",
    errSelfIntersect: "The polygon is self-intersecting — untangle the edges.",
    errArea: "The area is too small for a stable grid.",
    errGridEmpty: "Too few interior grid points — make the shape slightly wider.",
    errSolver: "Live solver failed: ",
    f1Note: "Fundamental pitch scales with area (unit square = 160 Hz, clamped to 65–660 Hz).",
  },
};

function makeStar(nPoints = 5, rOuter = 1.0, rInner = 0.46) {
  const pts = [];
  for (let i = 0; i < 2 * nPoints; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / nPoints;
    const r = i % 2 === 0 ? rOuter : rInner;
    pts.push([Number((r * Math.cos(a)).toFixed(4)), Number((r * Math.sin(a)).toFixed(4))]);
  }
  return pts;
}

export const DRAW_PRESETS = Object.freeze({
  square: [[0, 0], [1, 0], [1, 1], [0, 1]],
  l_shape: [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]],
  triangle: [[0, 0], [1, 0], [0.5, Number((Math.sqrt(3) / 2).toFixed(6))]],
  star: makeStar(5, 1.0, 0.46),
  gww_a: POLYGONS.gwwA.map(([x, y]) => [x, y]),
  gww_b: POLYGONS.gwwB.map(([x, y]) => [x, y]),
});

// ---------------------------------------------------------------- geometry

export function signedArea(poly) {
  let s = 0;
  for (let i = 0, n = poly.length; i < n; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % n];
    s += x1 * y2 - x2 * y1;
  }
  return 0.5 * s;
}

export function normalizeCCW(poly) {
  const copy = poly.map(([x, y]) => [Number(x), Number(y)]);
  return signedArea(copy) < 0 ? copy.reverse() : copy;
}

function orient(ax, ay, bx, by, cx, cy) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function onSegStrict(ax, ay, bx, by, px, py, eps = 1e-10) {
  return (
    px >= Math.min(ax, bx) - eps &&
    px <= Math.max(ax, bx) + eps &&
    py >= Math.min(ay, by) - eps &&
    py <= Math.max(ay, by) + eps
  );
}

function segmentsIntersect(a, b, c, d) {
  const [ax, ay] = a, [bx, by] = b, [cx, cy] = c, [dx, dy] = d;
  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);
  const eps = 1e-10;
  if (((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) &&
      ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))) {
    return true;
  }
  if (Math.abs(o1) <= eps && onSegStrict(ax, ay, bx, by, cx, cy, eps)) return true;
  if (Math.abs(o2) <= eps && onSegStrict(ax, ay, bx, by, dx, dy, eps)) return true;
  if (Math.abs(o3) <= eps && onSegStrict(cx, cy, dx, dy, ax, ay, eps)) return true;
  if (Math.abs(o4) <= eps && onSegStrict(cx, cy, dx, dy, bx, by, eps)) return true;
  return false;
}

export function validatePolygon(poly) {
  if (!Array.isArray(poly) || poly.length < 3) {
    return { valid: false, code: "errTooFew" };
  }
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    if (!Number.isFinite(a[0]) || !Number.isFinite(a[1])) {
      return { valid: false, code: "errArea" };
    }
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-5) return { valid: false, code: "errSelfIntersect" };
  }
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // adjacent wrap
      const c = poly[j], d = poly[(j + 1) % n];
      if (segmentsIntersect(a, b, c, d)) {
        return { valid: false, code: "errSelfIntersect" };
      }
    }
  }
  const area = Math.abs(signedArea(poly));
  if (!(area > 1e-4)) return { valid: false, code: "errArea" };
  return { valid: true, code: null };
}

export function polygonInvariants(rawPoly) {
  const poly = normalizeCCW(rawPoly);
  const n = poly.length;
  const area = Math.abs(signedArea(poly));
  let perimeter = 0;
  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
  let cx = 0, cy = 0;
  const sArea = signedArea(poly);

  for (let i = 0; i < n; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % n];
    perimeter += Math.hypot(x2 - x1, y2 - y1);
    xmin = Math.min(xmin, x1); xmax = Math.max(xmax, x1);
    ymin = Math.min(ymin, y1); ymax = Math.max(ymax, y1);
    const cross = x1 * y2 - x2 * y1;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  cx /= 6 * sArea;
  cy /= 6 * sArea;

  // Interior angles (CCW polygon): angle from outgoing edge e_out to incoming edge e_in
  let cornerC = 0;
  let reentrantCount = 0;
  const angles = [];
  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n];
    const curr = poly[i];
    const next = poly[(i + 1) % n];
    const ux = prev[0] - curr[0], uy = prev[1] - curr[1];
    const vx = next[0] - curr[0], vy = next[1] - curr[1];
    const cross = vx * uy - vy * ux; // > 0 means interior angle < pi for CCW
    const dotp = vx * ux + vy * uy;
    let ang = Math.atan2(cross, dotp);
    if (ang <= 0) ang += 2 * Math.PI;
    angles.push(ang);
    cornerC += (Math.PI / ang - ang / Math.PI) / 24.0;
    if (ang > Math.PI + 1e-7) reentrantCount++;
  }

  return {
    area,
    perimeter,
    cornerC,
    reentrantCount,
    isConvex: reentrantCount === 0,
    bbox: [xmin, ymin, xmax, ymax],
    centroid: [cx, cy],
    angles,
  };
}

function distToBoundary(px, py, poly) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i];
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(ax + t * dx - px, ay + t * dy - py);
    if (d < best) best = d;
  }
  return best;
}

export function findInteriorPoint(poly) {
  const inv = polygonInvariants(poly);
  const [cx, cy] = inv.centroid;
  const [xmin, ymin, xmax, ymax] = inv.bbox;
  const span = Math.max(xmax - xmin, ymax - ymin);
  if (pointInPolygon(cx, cy, poly) && !onBoundary(cx, cy, poly, 1e-4 * span)) {
    return [cx, cy];
  }
  // Pole-of-inaccessibility grid search
  const steps = 20;
  let best = [cx, cy];
  let bestD = -1;
  for (let iy = 1; iy < steps; iy++) {
    const y = ymin + (iy / steps) * (ymax - ymin);
    for (let ix = 1; ix < steps; ix++) {
      const x = xmin + (ix / steps) * (xmax - xmin);
      if (pointInPolygon(x, y, poly)) {
        const d = distToBoundary(x, y, poly);
        if (d > bestD) {
          bestD = d;
          best = [x, y];
        }
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------- Jacobi with eigenvectors

export function jacobiEigenWithVectors(Tin, m) {
  const A = Float64Array.from(Tin);
  const Z = new Float64Array(m * m);
  for (let i = 0; i < m; i++) Z[i * m + i] = 1.0;

  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < m; p++) {
      for (let q = p + 1; q < m; q++) {
        const apq = A[p * m + q];
        off += apq * apq;
        if (Math.abs(apq) < 1e-15) continue;
        const app = A[p * m + p], aqq = A[q * m + q];
        const tau = (aqq - app) / (2 * apq);
        const t = Math.sign(tau || 1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t), s = t * c;
        A[p * m + p] = app - t * apq;
        A[q * m + q] = aqq + t * apq;
        A[p * m + q] = A[q * m + p] = 0;
        for (let r = 0; r < m; r++) {
          if (r === p || r === q) continue;
          const arp = A[r * m + p], arq = A[r * m + q];
          A[r * m + p] = A[p * m + r] = c * arp - s * arq;
          A[r * m + q] = A[q * m + r] = s * arp + c * arq;
        }
        for (let r = 0; r < m; r++) {
          const zrp = Z[r * m + p], zrq = Z[r * m + q];
          Z[r * m + p] = c * zrp - s * zrq;
          Z[r * m + q] = s * zrp + c * zrq;
        }
      }
    }
    if (off < 1e-28) break;
  }

  const pairs = [];
  for (let i = 0; i < m; i++) pairs.push({ val: A[i * m + i], col: i });
  // Descending by mu (= 1/(lambda - shift)) => ascending by lambda
  pairs.sort((a, b) => b.val - a.val);
  const values = pairs.map((p) => p.val);
  const vectors = pairs.map((p) => {
    const v = new Float64Array(m);
    for (let r = 0; r < m; r++) v[r] = Z[r * m + p.col];
    return v;
  });
  return { values, vectors };
}

// ---------------------------------------------------------------- live solver + Chladni + modal drum

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export function evaluateFieldAt(grid, field, x, y) {
  const { mx, my, h, bbox } = grid;
  const [xmin, ymin] = bbox;
  const fx = (x - xmin) / h;
  const fy = (y - ymin) / h;
  const i0 = Math.max(0, Math.min(mx - 2, Math.floor(fx)));
  const j0 = Math.max(0, Math.min(my - 2, Math.floor(fy)));
  const tx = Math.max(0, Math.min(1, fx - i0));
  const ty = Math.max(0, Math.min(1, fy - j0));

  const samples = [
    [field[j0 * mx + i0], (1 - tx) * (1 - ty)],
    [field[j0 * mx + (i0 + 1)], tx * (1 - ty)],
    [field[(j0 + 1) * mx + i0], (1 - tx) * ty],
    [field[(j0 + 1) * mx + (i0 + 1)], tx * ty],
  ];
  let sum = 0, wSum = 0;
  for (const [val, w] of samples) {
    if (Number.isFinite(val)) {
      sum += val * w;
      wSum += w;
    }
  }
  if (wSum > 0) return sum / wSum;
  // Fallback: nearest valid interior cell
  let bestVal = 0, bestD2 = Infinity;
  const ic = Math.round(fx), jc = Math.round(fy);
  for (let dj = -2; dj <= 2; dj++) {
    for (let di = -2; di <= 2; di++) {
      const ii = ic + di, jj = jc + dj;
      if (ii < 0 || jj < 0 || ii >= mx || jj >= my) continue;
      const v = field[jj * mx + ii];
      if (Number.isFinite(v)) {
        const d2 = di * di + dj * dj;
        if (d2 < bestD2) { bestD2 = d2; bestVal = v; }
      }
    }
  }
  return bestVal;
}

export function buildDrumFromSolution(sol, hitPoint) {
  const { grid, values, fields } = sol;
  const [hx, hy] = hitPoint;
  // Reference wave speed so unit square (lambda_1 = 2*pi^2) rings at 160 Hz; clamp f1 to [65, 660] Hz.
  const lam1 = values[0];
  const rawF1 = 160.0 * Math.sqrt(lam1 / (2 * Math.PI * Math.PI));
  const f1 = Math.max(65, Math.min(660, rawF1));
  const scale = f1 / Math.sqrt(lam1);

  const modes = values.map((lam, idx) => {
    const fHz = scale * Math.sqrt(Math.max(lam, 1e-12));
    const decay = 0.8 + 0.004 * fHz;
    const phi = evaluateFieldAt(grid, fields[idx], hx, hy);
    return {
      k: idx + 1,
      lambda: lam,
      frequency_hz: fHz,
      ratio: fHz / f1,
      decay,
      hit_amplitudes: [phi],
    };
  });

  return {
    id: "custom_drum",
    pair_id: "custom",
    polygon: sol.poly,
    hit_points: [{ x: hx, y: hy, label_de: "Eigener Anschlag", label_en: "Custom strike" }],
    modes,
  };
}

export function solveCustomDrum(rawPoly, {
  nx = 44,
  k = 15,
  shortleyWeller = true,
  hitPoint = null,
} = {}) {
  const t0 = performance.now();
  const check = validatePolygon(rawPoly);
  if (!check.valid) {
    return { ok: false, errorCode: check.code, solveMs: performance.now() - t0 };
  }
  const poly = normalizeCCW(rawPoly);
  const invariants = polygonInvariants(poly);
  const [xmin, ymin, xmax, ymax] = invariants.bbox;
  const spanX = xmax - xmin, spanY = ymax - ymin;
  // Keep grid bounded to ~nx along the longest axis so tall shapes stay fast (< 200 ms)
  const effNx = spanY > spanX ? Math.max(12, Math.round((nx * spanX) / spanY)) : nx;

  let grid;
  try {
    grid = buildGrid(poly, effNx, { shortleyWeller });
  } catch (err) {
    return { ok: false, errorCode: "errSolver", errorDetail: String(err.message || err), solveMs: performance.now() - t0 };
  }
  if (grid.n < Math.max(k + 2, 20)) {
    return { ok: false, errorCode: "errGridEmpty", solveMs: performance.now() - t0 };
  }

  const shift = -1e-8;
  const n = grid.n, b = grid.b;
  const mTarget = Math.min(n, Math.max(2 * k + 18, 48));

  let LB;
  try {
    const S = Float64Array.from(grid.AB);
    for (let i = 0; i < n; i++) S[i * (b + 1)] -= shift;
    LB = bandCholesky(S, n, b);
  } catch (err) {
    return { ok: false, errorCode: "errSolver", errorDetail: String(err.message || err), solveMs: performance.now() - t0 };
  }

  // Shift-invert Lanczos with full double Gram-Schmidt reorthogonalization
  let seed = 12345;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };
  const V = [];
  const v0 = new Float64Array(n);
  for (let i = 0; i < n; i++) v0[i] = rand();
  const nrm0 = Math.sqrt(dot(v0, v0));
  for (let i = 0; i < n; i++) v0[i] /= nrm0;
  V.push(v0);

  const alpha = [], beta = [];
  const wv = new Float64Array(n);
  let bprev = 0;
  for (let j = 0; j < mTarget; j++) {
    bandSolve(LB, n, b, V[j], wv);
    const a = dot(wv, V[j]);
    alpha.push(a);
    for (let i = 0; i < n; i++) wv[i] -= a * V[j][i] + (j > 0 ? bprev * V[j - 1][i] : 0);
    for (let rep = 0; rep < 2; rep++) {
      for (let q = 0; q <= j; q++) {
        const c = dot(wv, V[q]);
        const vq = V[q];
        for (let i = 0; i < n; i++) wv[i] -= c * vq[i];
      }
    }
    const bn = Math.sqrt(dot(wv, wv));
    if (bn < 1e-12 || j === mTarget - 1) break;
    beta.push(bn);
    const vn = new Float64Array(n);
    for (let i = 0; i < n; i++) vn[i] = wv[i] / bn;
    V.push(vn);
    bprev = bn;
  }

  const mm = alpha.length;
  const T = new Float64Array(mm * mm);
  for (let i = 0; i < mm; i++) {
    T[i * mm + i] = alpha[i];
    if (i + 1 < mm) {
      T[i * mm + i + 1] = beta[i];
      T[(i + 1) * mm + i] = beta[i];
    }
  }

  const eig = jacobiEigenWithVectors(T, mm);
  const kOut = Math.min(k, mm);
  const values = [];
  const fields = [];
  const { mx, my, id, h } = grid;
  const l2Scale = 1 / h; // so sum(phi^2 * h^2) = 1

  for (let mode = 0; mode < kOut; mode++) {
    const lam = 1 / eig.values[mode] + shift;
    values.push(lam);

    // Reconstruct phi = V * y_mode
    const y = eig.vectors[mode];
    const phi = new Float64Array(n);
    for (let j = 0; j < mm; j++) {
      const yj = y[j];
      if (Math.abs(yj) < 1e-15) continue;
      const vj = V[j];
      for (let i = 0; i < n; i++) phi[i] += yj * vj[i];
    }
    // Canonical sign (largest |phi| positive) & L2 normalization
    let maxIdx = 0, maxAbs = 0, norm2 = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.abs(phi[i]);
      if (a > maxAbs) { maxAbs = a; maxIdx = i; }
      norm2 += phi[i] * phi[i];
    }
    const sign = phi[maxIdx] < 0 ? -1 : 1;
    const invNorm = norm2 > 0 ? (sign * l2Scale) / Math.sqrt(norm2) : 1;

    const gridField = new Float32Array(mx * my);
    gridField.fill(NaN);
    for (let idx = 0; idx < mx * my; idx++) {
      const dof = id[idx];
      if (dof >= 0) gridField[idx] = phi[dof] * invNorm;
    }
    fields.push(gridField);
  }

  // Ensure strike point is strictly inside the polygon
  let hp = hitPoint;
  const span = Math.max(spanX, spanY);
  if (!hp || !pointInPolygon(hp[0], hp[1], poly) || onBoundary(hp[0], hp[1], poly, 1e-4 * span)) {
    hp = findInteriorPoint(poly);
  }

  const sol = {
    ok: true,
    poly,
    invariants,
    grid: { mx, my, h, bbox: grid.bbox, ndof: n, bandwidth: b, effNx },
    values,
    fields,
    hitPoint: hp,
    solveMs: performance.now() - t0,
  };
  sol.drum = buildDrumFromSolution(sol, hp);
  return sol;
}
