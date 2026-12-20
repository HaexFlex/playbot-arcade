// Spike B: pure-JS browser-ready live Dirichlet Laplacian eigensolver (Trommelklang, Chunk 1).
// Zero dependencies, ES module. Works in browsers and in Node (benchmark runs only under Node CLI).
//
// Method: regular grid rasterization of a polygon (nodes strictly inside, boundary nodes excluded),
// 5-point stencil (optionally Shortley-Weller boundary-distance correction, symmetrized),
// banded Cholesky of (A - sigma I) with half-bandwidth b, shift-invert Lanczos with full
// Gram-Schmidt reorthogonalization (twice), cyclic Jacobi eigensolver for the projected T.

// ---------------------------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------------------------
export function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function onSegment(px, py, ax, ay, bx, by, tol) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + t * dx - px, qy = ay + t * dy - py;
  return qx * qx + qy * qy <= tol * tol;
}

export function onBoundary(x, y, poly, tol) {
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    if (onSegment(x, y, poly[j][0], poly[j][1], poly[i][0], poly[i][1], tol)) return true;
  }
  return false;
}

// Distance from interior point (x,y) along axis direction (dx,dy) to the polygon boundary (capped at h).
function rayDistance(x, y, dx, dy, poly, h) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i];
    const ex = bx - ax, ey = by - ay;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-300) continue;
    const t = ((ax - x) * ey - (ay - y) * ex) / den;
    const u = ((ax - x) * dy - (ay - y) * dx) / den;
    if (t > 1e-12 && u >= -1e-12 && u <= 1 + 1e-12 && t < best) best = t;
  }
  return Math.min(best, h);
}

// ---------------------------------------------------------------------------------------------
// Grid discretization. nx = grid intervals across the bounding-box width.
// Lower band storage: AB[i*(b+1) + (i-j)] = A[i][j] for j <= i.
// ---------------------------------------------------------------------------------------------
export function buildGrid(poly, nx, { shortleyWeller = false, bbox = null } = {}) {
  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
  for (const [x, y] of poly) {
    xmin = Math.min(xmin, x); xmax = Math.max(xmax, x);
    ymin = Math.min(ymin, y); ymax = Math.max(ymax, y);
  }
  if (bbox) [xmin, ymin, xmax, ymax] = bbox;
  const h = (xmax - xmin) / nx;
  const mx = nx + 1;
  const my = Math.round((ymax - ymin) / h) + 1;
  const tol = 1e-9 * h;
  const id = new Int32Array(mx * my).fill(-1);
  const xs = [], ys = [];
  for (let j = 0; j < my; j++) {
    for (let i = 0; i < mx; i++) {
      const x = xmin + i * h, y = ymin + j * h;
      if (onBoundary(x, y, poly, tol)) continue;
      if (!pointInPolygon(x, y, poly)) continue;
      id[j * mx + i] = xs.length;
      xs.push(x); ys.push(y);
    }
  }
  const n = xs.length;
  const idxOf = (i, j) => (i < 0 || j < 0 || i >= mx || j >= my ? -1 : id[j * mx + i]);
  const gi = new Int32Array(n), gj = new Int32Array(n);
  for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) { const k = id[j * mx + i]; if (k >= 0) { gi[k] = i; gj[k] = j; } }
  let b = 1;
  for (let k = 0; k < n; k++) {
    const up = idxOf(gi[k], gj[k] + 1);
    if (up >= 0) b = Math.max(b, up - k);
    const rt = idxOf(gi[k] + 1, gj[k]);
    if (rt >= 0) b = Math.max(b, rt - k);
  }
  const w = b + 1;
  const AB = new Float64Array(n * w);
  const ih2 = 1 / (h * h);
  for (let k = 0; k < n; k++) {
    const i = gi[k], j = gj[k];
    const x = xs[k], y = ys[k];
    const nb = [idxOf(i - 1, j), idxOf(i + 1, j), idxOf(i, j - 1), idxOf(i, j + 1)];
    if (!shortleyWeller) {
      AB[k * w] += 4 * ih2;
      for (let q = 0; q < 4; q++) if (nb[q] > k) { AB[nb[q] * w + (nb[q] - k)] -= ih2; }
    } else {
      // Shortley-Weller arm lengths (in units of h): west, east, south, north
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      const d = [1, 1, 1, 1];
      for (let q = 0; q < 4; q++) if (nb[q] < 0) d[q] = Math.max(rayDistance(x, y, dirs[q][0], dirs[q][1], poly, h) / h, 1e-6);
      const [dw, de, ds, dn] = d;
      AB[k * w] += ih2 * (2 / (dw * de) + 2 / (ds * dn));
      const coef = [-2 / (dw * (dw + de)), -2 / (de * (dw + de)), -2 / (ds * (ds + dn)), -2 / (dn * (ds + dn))];
      for (let q = 0; q < 4; q++) {
        if (nb[q] >= 0) { const o = Math.max(k, nb[q]); AB[o * w + Math.abs(k - nb[q])] += coef[q] * ih2; }
      }
    }
  }
  if (shortleyWeller) {
    // The SW matrix is nonsymmetric near the boundary. Symmetrize: A_s = (A + A^T)/2. Since the
    // band storage only holds the lower triangle, rebuild off-diagonals as averages. Off-diagonal
    // (k, nb) entries are stored at row max; the transpose entry has the same magnitude only if
    // both directions agree, so recompute each directed coefficient and average.
    symmetrizeSW(AB, n, b, gi, gj, idxOf, xs, ys, poly, h);
  }
  return { n, b, AB, h, ndof: n, bbox: [xmin, ymin, xmax, ymax], mx, my, id, gi, gj };
}

function directedSW(k, q, nb, gi, gj, idxOf, xs, ys, poly, h) {
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const d = [1, 1, 1, 1];
  for (let p = 0; p < 4; p++) if (nb[p] < 0) d[p] = Math.max(rayDistance(xs[k], ys[k], dirs[p][0], dirs[p][1], poly, h) / h, 1e-6);
  const [dw, de, ds, dn] = d;
  const coef = [-2 / (dw * (dw + de)), -2 / (de * (dw + de)), -2 / (ds * (ds + dn)), -2 / (dn * (ds + dn))];
  return coef[q] / (h * h);
}

function symmetrizeSW(AB, n, b, gi, gj, idxOf, xs, ys, poly, h) {
  const w = b + 1;
  for (let k = 0; k < n; k++) {
    const i = gi[k], j = gj[k];
    const nb = [idxOf(i - 1, j), idxOf(i + 1, j), idxOf(i, j - 1), idxOf(i, j + 1)];
    const opp = [1, 0, 3, 2];
    for (let q = 0; q < 4; q++) {
      const o = nb[q];
      if (o < 0 || o < k) continue; // handle each undirected pair once, from the lower index
      const a1 = directedSW(k, q, nb, gi, gj, idxOf, xs, ys, poly, h);
      const oi = gi[o], oj = gj[o];
      const nb2 = [idxOf(oi - 1, oj), idxOf(oi + 1, oj), idxOf(oi, oj - 1), idxOf(oi, oj + 1)];
      const a2 = directedSW(o, opp[q], nb2, gi, gj, idxOf, xs, ys, poly, h);
      AB[o * w + (o - k)] = 0.5 * (a1 + a2);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Banded Cholesky: A = L L^T
// ---------------------------------------------------------------------------------------------
export function bandCholesky(AB, n, b) {
  const w = b + 1;
  const LB = new Float64Array(AB);
  for (let j = 0; j < n; j++) {
    let d = LB[j * w];
    if (!(d > 0)) throw new Error("matrix not positive definite at " + j);
    d = Math.sqrt(d);
    LB[j * w] = d;
    const imax = Math.min(n - 1, j + b);
    for (let i = j + 1; i <= imax; i++) LB[i * w + (i - j)] /= d;
    for (let kk = j + 1; kk <= imax; kk++) {
      const lkj = LB[kk * w + (kk - j)];
      for (let i = kk; i <= imax; i++) LB[i * w + (i - kk)] -= LB[i * w + (i - j)] * lkj;
    }
  }
  return LB;
}

export function bandSolve(LB, n, b, y, out) {
  const w = b + 1;
  for (let i = 0; i < n; i++) {
    let s = y[i];
    const jmin = Math.max(0, i - b);
    for (let j = jmin; j < i; j++) s -= LB[i * w + (i - j)] * out[j];
    out[i] = s / LB[i * w];
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = out[i];
    const jmax = Math.min(n - 1, i + b);
    for (let j = i + 1; j <= jmax; j++) s -= LB[j * w + (j - i)] * out[j];
    out[i] = s / LB[i * w];
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Cyclic Jacobi for small dense symmetric matrices (eigenvalues only)
// ---------------------------------------------------------------------------------------------
export function jacobiEigen(Tin, m) {
  const A = Float64Array.from(Tin);
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0, diag = 0;
    for (let p = 0; p < m; p++) { diag += A[p * m + p] ** 2; for (let q = p + 1; q < m; q++) off += A[p * m + q] ** 2; }
    if (off <= 1e-32 * (diag + 1e-300)) break;
    for (let p = 0; p < m - 1; p++) {
      for (let q = p + 1; q < m; q++) {
        const apq = A[p * m + q];
        if (apq === 0) continue;
        const app = A[p * m + p], aqq = A[q * m + q];
        const theta = (aqq - app) / (2 * apq);
        const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let kk = 0; kk < m; kk++) {
          const akp = A[kk * m + p], akq = A[kk * m + q];
          A[kk * m + p] = c * akp - s * akq;
          A[kk * m + q] = s * akp + c * akq;
        }
        for (let kk = 0; kk < m; kk++) {
          const apk = A[p * m + kk], aqk = A[q * m + kk];
          A[p * m + kk] = c * apk - s * aqk;
          A[q * m + kk] = s * apk + c * aqk;
        }
      }
    }
  }
  const ev = [];
  for (let i = 0; i < m; i++) ev.push(A[i * m + i]);
  return ev.sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------------------------
// Shift-invert Lanczos for the k smallest eigenvalues of A
// ---------------------------------------------------------------------------------------------
function dot(a, c) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * c[i]; return s; }

export function solveGrid(grid, k = 20, { lanczosSteps = null, shift = -1e-8 } = {}) {
  const { n, b, AB } = grid;
  const m = Math.min(n, lanczosSteps ?? Math.max(3 * k + 10, 50));
  const S = Float64Array.from(AB);
  for (let i = 0; i < n; i++) S[i * (b + 1)] -= shift;
  const LB = bandCholesky(S, n, b);

  let seed = 12345;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };
  const V = [];
  let v = new Float64Array(n);
  for (let i = 0; i < n; i++) v[i] = rand();
  let nrm = Math.sqrt(dot(v, v));
  for (let i = 0; i < n; i++) v[i] /= nrm;
  V.push(v);
  const alpha = [], beta = [];
  const wv = new Float64Array(n);
  let bprev = 0;
  for (let j = 0; j < m; j++) {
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
    if (bn < 1e-12 || j === m - 1) break;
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
    if (i + 1 < mm) { T[i * mm + i + 1] = beta[i]; T[(i + 1) * mm + i] = beta[i]; }
  }
  const mu = jacobiEigen(T, mm).reverse();
  const values = mu.slice(0, k).map((x) => 1 / x + shift);
  return { values, lanczosSteps: mm, bandwidth: b, ndof: n };
}

export function solvePolygon(poly, nx, k = 20, opts = {}) {
  const grid = buildGrid(poly, nx, opts);
  const res = solveGrid(grid, k, opts);
  res.h = grid.h;
  return res;
}

// ---------------------------------------------------------------------------------------------
// Reference data
// ---------------------------------------------------------------------------------------------
export const POLYGONS = {
  unitSquare: [[0, 0], [1, 0], [1, 1], [0, 1]],
  lShape: [[-1, -1], [1, -1], [1, 0], [0, 0], [0, 1], [-1, 1]],
  // Gordon-Webb-Wolpert pair (Buser-Conway-Doyle-Semmler family 7_1), 8 vertices each, coordinates
  // as in Cleve Moler, "Can one hear the shape of a drum? Part 3, Transplantation" (MATLAB).
  gwwA: [[0, 0], [0, 1], [2, 3], [2, 2], [3, 2], [2, 1], [1, 1], [1, 0]],
  gwwB: [[1, 0], [0, 1], [0, 2], [2, 2], [2, 3], [3, 2], [2, 1], [1, 1]],
};

export function exactSquare(k) {
  const vals = [];
  for (let m = 1; m <= 4 * k + 4; m++) for (let n = 1; n <= 4 * k + 4; n++) vals.push(Math.PI ** 2 * (m * m + n * n));
  return vals.sort((x, y) => x - y).slice(0, k);
}

export const L_REF = [9.6397238440219, 15.197251926454, 19.739208802179, 29.521481114144, 31.912635957138];

function relErrs(vals, ref, count) {
  const out = [];
  for (let i = 0; i < count; i++) out.push(Math.abs(vals[i] - ref[i]) / ref[i]);
  return out;
}

function median(a) { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; }

// ---------------------------------------------------------------------------------------------
// Benchmark (Node CLI)
// ---------------------------------------------------------------------------------------------
export function runBenchmark({ log = console.log } = {}) {
  const grids = [24, 32, 40, 48, 64, 96];
  const k = 20;
  const results = { square: [], lShape: [], gww: [] };
  const now = () => performance.now();
  const sqRef = exactSquare(k);
  const failures = [];
  const reps = 5;

  const timeSolve = (poly, nx, sw) => {
    solvePolygon(poly, nx, k, { shortleyWeller: sw }); // warm-up (JIT)
    const ts = [];
    let res;
    for (let r = 0; r < reps; r++) { const ta = now(); res = solvePolygon(poly, nx, k, { shortleyWeller: sw }); ts.push(now() - ta); }
    return { res, ms: median(ts), msMin: Math.min(...ts) };
  };

  for (const sw of [false, true]) {
    for (const nx of grids) {
      for (const [name, poly, ref, cnt] of [
        ["square", POLYGONS.unitSquare, sqRef, 15],
        ["lShape", POLYGONS.lShape, L_REF, 5],
      ]) {
        const { res, ms, msMin } = timeSolve(poly, nx, sw);
        const errs = relErrs(res.values, ref, cnt);
        results[name].push({ nx, shortleyWeller: sw, ndof: res.ndof, bandwidth: res.bandwidth, h: res.h,
          ms_median: ms, ms_min: msMin, lanczosSteps: res.lanczosSteps,
          max_rel_err: Math.max(...errs), err1: errs[0], errs, values: res.values.slice(0, cnt) });
      }
      const row = { nx, shortleyWeller: sw };
      const specs = [];
      for (const key of ["gwwA", "gwwB"]) {
        const { res, ms } = timeSolve(POLYGONS[key], nx, sw);
        specs.push(res.values);
        row[key] = { ndof: res.ndof, bandwidth: res.bandwidth, ms_median: ms, values: res.values.slice(0, 15) };
      }
      row.pair_diffs = specs[0].slice(0, 15).map((v, i) => Math.abs(v - specs[1][i]) / specs[1][i]);
      row.max_rel_pair_diff_15 = Math.max(...row.pair_diffs);
      row.mean_rel_pair_diff_15 = row.pair_diffs.reduce((a, c) => a + c, 0) / 15;
      results.gww.push(row);
    }
  }

  const f = (x, d = 3) => x.toExponential(d);
  const tag = (r) => (r.shortleyWeller ? "SW" : "5p");
  log("== Unit square [0,1]^2, k=20 ==");
  log("nx  st  ndof  bw   ms(med)  err(l1)    maxrel(l1..l15)");
  for (const r of results.square) log(String(r.nx).padEnd(3) + " " + tag(r) + "  " + String(r.ndof).padEnd(5) + " " + String(r.bandwidth).padEnd(4) + " " + r.ms_median.toFixed(1).padStart(7) + "  " + f(r.err1) + "  " + f(r.max_rel_err));
  log("== L-shape, k=20 (reference Betcke-Trefethen 2005) ==");
  for (const r of results.lShape) log(String(r.nx).padEnd(3) + " " + tag(r) + "  " + String(r.ndof).padEnd(5) + " " + String(r.bandwidth).padEnd(4) + " " + r.ms_median.toFixed(1).padStart(7) + "  " + f(r.err1) + "  " + f(r.max_rel_err) + "   errs=" + r.errs.map((e) => f(e, 2)).join(" "));
  log("== GWW pair 7_1, k=20 ==");
  for (const r of results.gww) log(String(r.nx).padEnd(3) + " " + tag(r) + "  ndof " + r.gwwA.ndof + "/" + r.gwwB.ndof + "  bw " + r.gwwA.bandwidth + "/" + r.gwwB.bandwidth + "  ms " + r.gwwA.ms_median.toFixed(1) + "/" + r.gwwB.ms_median.toFixed(1) + "  maxdiff15 " + f(r.max_rel_pair_diff_15) + " meandiff " + f(r.mean_rel_pair_diff_15) + "  A: " + r.gwwA.values.slice(0, 6).map((v) => v.toFixed(4)).join(" ") + "  B: " + r.gwwB.values.slice(0, 6).map((v) => v.toFixed(4)).join(" "));

  // self-checks
  const sq48 = results.square.find((r) => r.nx === 48 && !r.shortleyWeller);
  if (!(sq48.err1 < 2e-3)) failures.push("square 5p nx=48 lambda1 error too large: " + sq48.err1);
  const l48 = results.lShape.find((r) => r.nx === 48 && !r.shortleyWeller);
  if (!(l48.err1 < 0.08)) failures.push("L nx=48 lambda1 error too large: " + l48.err1);
  for (const r of results.gww) {
    for (const v of [...r.gwwA.values, ...r.gwwB.values]) if (!Number.isFinite(v) || v <= 0) failures.push("GWW non-finite");
  }
  const g48 = results.gww.find((r) => r.nx === 48 && !r.shortleyWeller);
  if (!(g48.max_rel_pair_diff_15 < 0.05)) failures.push("GWW pair spectra differ too much at nx=48: " + g48.max_rel_pair_diff_15);
  const s5 = results.square.filter((r) => !r.shortleyWeller);
  for (let i = 1; i < s5.length; i++) if (!(s5[i].err1 < s5[i - 1].err1)) failures.push("square not converging");
  for (const r of [...results.square, ...results.lShape]) for (const v of r.values) if (!Number.isFinite(v)) failures.push("non-finite eigenvalue");
  return { results, failures };
}

const isNodeCLI = typeof process !== "undefined" && process.versions && process.versions.node &&
  typeof process.argv !== "undefined" && process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop());
if (isNodeCLI) {
  const { writeFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const t0 = performance.now();
  const { results, failures } = runBenchmark();
  const total = performance.now() - t0;
  console.log("total benchmark wall time: " + total.toFixed(0) + " ms (node " + process.versions.node + ")");
  const out = join(dirname(fileURLToPath(import.meta.url)), "spike_b_results.json");
  writeFileSync(out, JSON.stringify({ node: process.versions.node, total_ms: total, results }, null, 1));
  if (failures.length) {
    console.error("SELF-CHECK FAILED:\n" + failures.join("\n"));
    process.exit(1);
  }
  console.log("SELF-CHECKS PASSED");
}
