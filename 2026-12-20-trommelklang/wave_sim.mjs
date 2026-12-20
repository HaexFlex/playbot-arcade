/**
* Trommelklang Phase 7a (Chunk 17) - Echtzeit-Wellenausbreitung als Modalsuperposition.
* Reines ES-Modul ohne DOM-Abhaengigkeit, in Node testbar.
*
*   u(x, y, t) = sum_{k=1..K} c_k(x_hit) * phi_k(x, y) * cos(omega_k * t) * exp(-gamma_k * t)
*   c_k(x_hit) = phi_k(x_hit)          (Anschlag als Anfangsauslenkung, Ruhe bei t = 0)
*   omega_k    = 2*pi*f_k,  f_k = baseFreq * sqrt(lambda_k / lambda_ref)
*   gamma_k    = max(0.05, decay_k)    (wie modal_synth.mjs, decayScale = 1)
*
* Die Modenfelder stammen aus den bereits dekodierten, maskierten Chladni-Gittern
* (Schema v1.0). Neumann-Nullmoden (lambda ~ 0) werden uebersprungen und lambda_ref
* ist die erste positive Eigenfrequenz.
*/
import { decodeDrumMask, decodeDrumModeField } from "./explorer_core.mjs";

export const WAVE_SIM_VERSION = "1.0.0";
const ZERO_LAMBDA_EPS = 1e-6;

/** Dekodiert alle vorhandenen Chladni-Modenfelder einer Trommel (nur Moden mit "chladni"). */
export function decodeAllModeFields(drum) {
const mask = decodeDrumMask(drum);
const out = [];
for (let i = 0; i < drum.modes.length; i++) {
const m = drum.modes[i];
if (!m.chladni) continue;
const f = decodeDrumModeField(drum, i, mask);
out.push({
k: m.k ?? i + 1,
lambda: m.lambda,
frequency_hz: m.frequency_hz,
decay: m.decay,
values: f.values,
mask,
});
}
return out;
}

function fieldValues(entry) {
if (!entry) return null;
if (entry.values) return entry.values;
if (entry.field && entry.field.values) return entry.field.values;
if (ArrayBuffer.isView(entry)) return entry;
return null;
}

/**
* Baut die kompakte TypedArray-Basis einer Trommel.
* @param {object} drumData  Trommel aus pairs/*.json oder (gemergt) neumann/*.json
* @param {Array=} decodedModes  optional vordekodierte Felder; sonst aus drumData dekodiert
* @param {number=} maxModes
*/
export function buildWaveBasis(drumData, decodedModes, maxModes = 30) {
if (!drumData || !drumData.chladni_grid) throw new TypeError("drumData.chladni_grid fehlt");
const cg = drumData.chladni_grid;
const nx = cg.grid_nx;
const ny = cg.grid_ny;
const n = nx * ny;
const mask = decodeDrumMask(drumData);
const modes = Array.isArray(drumData.modes) ? drumData.modes : [];
const decoded = Array.isArray(decodedModes) ? decodedModes : decodeAllModeFields(drumData);
const limit = Math.max(1, Math.floor(maxModes) || 30);

// Referenz: erste positive Eigenfrequenz (Nullmode ueberspringen)
let refIdx = -1;
for (let i = 0; i < modes.length; i++) {
if (modes[i].lambda > ZERO_LAMBDA_EPS && modes[i].frequency_hz > 0) { refIdx = i; break; }
}
if (refIdx < 0) throw new Error("keine positive Eigenfrequenz gefunden");
const lambdaRef = modes[refIdx].lambda;
const baseFreq = modes[refIdx].frequency_hz;

const picked = [];
let skippedZero = 0;
let di = 0;
for (let i = 0; i < modes.length && picked.length < limit; i++) {
const m = modes[i];
if (!(m.lambda > ZERO_LAMBDA_EPS)) { skippedZero++; continue; }
if (!m.chladni) continue;
// passendes dekodiertes Feld finden (Reihenfolge = Moden mit chladni)
let vals = null;
if (di < decoded.length) { vals = fieldValues(decoded[di]); di++; }
if (!vals || vals.length !== n) {
const f = decodeDrumModeField(drumData, i, mask);
vals = f ? f.values : null;
}
if (!vals) continue;
picked.push({ m, vals });
}
if (!picked.length) throw new Error("keine dekodierten Modenfelder vorhanden");

const interior = [];
for (let i = 0; i < n; i++) if (mask[i]) interior.push(i);
const nInt = interior.length;
const interiorIdx = Int32Array.from(interior);

const K = picked.length;
const phi = new Float32Array(K * nInt); // mode-major, nur Innenpunkte
const lambda = new Float64Array(K);
const freq = new Float64Array(K);
const omega = new Float64Array(K);
const gamma = new Float64Array(K);
const modeK = new Int32Array(K);
const peak = new Float32Array(K);

for (let k = 0; k < K; k++) {
const { m, vals } = picked[k];
let mx = 0;
for (let q = 0; q < nInt; q++) {
const a = Math.abs(vals[interiorIdx[q]]);
if (a > mx) mx = a;
}
peak[k] = mx || 1;
const inv = 1 / peak[k]; // Peak-Normierung: max |phi_k| = 1
for (let q = 0; q < nInt; q++) phi[k * nInt + q] = vals[interiorIdx[q]] * inv;
lambda[k] = m.lambda;
const f = baseFreq * Math.sqrt(m.lambda / lambdaRef);
freq[k] = f;
omega[k] = 2 * Math.PI * f;
const decay = Number.isFinite(m.decay) ? m.decay : 0.8 + 0.004 * f;
gamma[k] = Math.max(0.05, decay);
modeK[k] = m.k ?? k + 1;
}

// Lookup Innenpunkt -> kompakter Index
const compactOf = new Int32Array(n).fill(-1);
for (let q = 0; q < nInt; q++) compactOf[interiorIdx[q]] = q;

return {
nx, ny, n, nInt, mask, interiorIdx, compactOf, phi,
lambda, freq, omega, gamma, modeK, peak,
count: K,
lambdaRef, baseFreq,
skippedZeroModes: skippedZero,
bc: drumData.bc === "neumann" ? "neumann" : "dirichlet",
bbox: cg.bbox ? cg.bbox.slice() : [0, nx - 1, 0, ny - 1],
polygon: drumData.polygon || null,
};
}

/** Rasterkoordinaten (Spalte, Zeile; Zeile 0 = yMin) -> normierte Rasterkoordinaten [0,1]^2. */
export function gridToNorm(basis, col, row) {
return [col / (basis.nx - 1), row / (basis.ny - 1)];
}

function nearestInterior(basis, col, row) {
let best = -1;
let bestD = Infinity;
for (let q = 0; q < basis.nInt; q++) {
const idx = basis.interiorIdx[q];
const c = idx % basis.nx;
const r = (idx - c) / basis.nx;
const d = (c - col) * (c - col) + (r - row) * (r - row);
if (d < bestD) { bestD = d; best = q; }
}
return best;
}

/**
* Anschlagskoeffizienten c_k = phi_k(x_hit) fuer normierte Rasterkoordinaten (nx, ny) in [0,1].
* Ausserhalb der Maske: naechster gueltiger Innenpunkt.
* @returns {{ coeffs: Float32Array, col: number, row: number, nx: number, ny: number, inside: boolean, snapped: boolean, compact: number }}
*/
export function computeHitCoefficients(basis, nx, ny) {
const K = basis.count;
const fx = Number.isFinite(nx) ? Math.min(1, Math.max(0, nx)) : 0.5;
const fy = Number.isFinite(ny) ? Math.min(1, Math.max(0, ny)) : 0.5;
const col = Math.round(fx * (basis.nx - 1));
const row = Math.round(fy * (basis.ny - 1));
const idx = row * basis.nx + col;
let inside = !!basis.mask[idx];
let q = inside ? basis.compactOf[idx] : nearestInterior(basis, fx * (basis.nx - 1), fy * (basis.ny - 1));
if (q < 0) q = 0;
const coeffs = new Float32Array(K);
for (let k = 0; k < K; k++) coeffs[k] = basis.phi[k * basis.nInt + q];
const cIdx = basis.interiorIdx[q];
const cCol = cIdx % basis.nx;
const cRow = (cIdx - cCol) / basis.nx;
return {
coeffs,
col: cCol,
row: cRow,
nx: cCol / (basis.nx - 1),
ny: cRow / (basis.ny - 1),
inside,
snapped: !inside,
compact: q,
};
}

/**
* Wertet u(x, y, tSim) auf dem ganzen Gitter aus (Aussenpunkte = 0).
* @param {Float32Array=} outBuffer  wiederverwendbarer Puffer der Laenge n (wird sonst erzeugt)
* @param {number=} modeCount  Anzahl verwendeter Moden K (<= basis.count)
*/
export function evaluateWaveField(basis, coeffs, tSim, outBuffer, modeCount) {
const n = basis.n;
const out = outBuffer && outBuffer.length >= n ? outBuffer : new Float32Array(n);
out.fill(0);
const K = Math.max(1, Math.min(basis.count, Math.floor(modeCount || basis.count)));
const nInt = basis.nInt;
const phi = basis.phi;
const idxArr = basis.interiorIdx;
const t = Number.isFinite(tSim) ? Math.max(0, tSim) : 0;
let active = 0;
for (let k = 0; k < K; k++) {
const c = coeffs[k];
const a = c * Math.cos(basis.omega[k] * t) * Math.exp(-basis.gamma[k] * t);
if (Math.abs(c) > 1e-4) active++;
if (a === 0) continue;
const off = k * nInt;
for (let q = 0; q < nInt; q++) out[idxArr[q]] += a * phi[off + q];
}
let maxAbs = 0;
let energy = 0;
for (let q = 0; q < nInt; q++) {
const v = out[idxArr[q]];
const av = v < 0 ? -v : v;
if (av > maxAbs) maxAbs = av;
energy += v * v;
}
return { maxAbs, energy, activeModes: active, modeCount: K, buffer: out };
}

/**
* Guter Standard-Anschlagpunkt im Innern: weit weg vom Rand und nicht auf den
* Knotenlinien der ersten Moden, damit ein reiches Wellenbild entsteht.
* @returns {{ nx: number, ny: number, col: number, row: number, score: number }}
*/
export function findDefaultHitPoint(basis) {
const { nx, ny, mask } = basis;
// Abstand zum Rand (in Gitterzellen) per einfacher Distanztransformation
const dist = new Float32Array(basis.n).fill(0);
for (let q = 0; q < basis.nInt; q++) dist[basis.interiorIdx[q]] = Infinity;
for (let pass = 0; pass < nx + ny; pass++) {
let changed = false;
for (let r = 0; r < ny; r++) {
for (let c = 0; c < nx; c++) {
const i = r * nx + c;
if (!mask[i]) continue;
let d = dist[i];
const nb = [
c > 0 ? dist[i - 1] : 0, c < nx - 1 ? dist[i + 1] : 0,
r > 0 ? dist[i - nx] : 0, r < ny - 1 ? dist[i + nx] : 0,
];
for (const v of nb) if (v + 1 < d) d = v + 1;
if (d !== dist[i]) { dist[i] = d; changed = true; }
}
}
if (!changed) break;
}
let maxDist = 0;
for (let q = 0; q < basis.nInt; q++) if (dist[basis.interiorIdx[q]] > maxDist) maxDist = dist[basis.interiorIdx[q]];

const nCheck = Math.min(4, basis.count);
let best = -1;
let bestScore = -Infinity;
for (let q = 0; q < basis.nInt; q++) {
const i = basis.interiorIdx[q];
if (dist[i] < Math.max(1.5, 0.45 * maxDist)) continue;
let s = 1;
for (let k = 0; k < nCheck; k++) {
// geometrisches Mittel der Betraege: bestraft Punkte nahe einer Knotenlinie stark
s *= Math.abs(basis.phi[k * basis.nInt + q]) + 0.02;
}
s *= 0.5 + 0.5 * (dist[i] / (maxDist || 1));
if (s > bestScore) { bestScore = s; best = q; }
}
if (best < 0) best = 0;
const idx = basis.interiorIdx[best];
const col = idx % nx;
const row = (idx - col) / nx;
return { nx: col / (nx - 1), ny: row / (ny - 1), col, row, score: bestScore };
}

/** Weltkoordinaten eines Gitterpunkts (col,row) anhand der Bounding-Box. */
export function gridToWorld(basis, col, row) {
const [xMin, xMax, yMin, yMax] = basis.bbox;
return [xMin + (col / (basis.nx - 1)) * (xMax - xMin), yMin + (row / (basis.ny - 1)) * (yMax - yMin)];
}

export const WAVE_NODAL_THRESHOLD = 0.08;

/**
* Vergleicht die modale Anregung |c_k| = |phi_k(x_hit)| beider Zwillinge fuer K Moden.
* Da phi_k peak-normiert ist (max |phi_k| = 1), entspricht |c_k| < nodalThreshold
* einem Anschlag nahe einer Knotenlinie (unterdrueckte Mode).
*/
export function computeWaveExcitationProfile(
basisA,
coeffsA,
basisB,
coeffsB,
modeCountA,
modeCountB,
nodalThreshold = WAVE_NODAL_THRESHOLD
) {
if (!basisA || !coeffsA || !basisB || !coeffsB) return null;
const arrA = coeffsA.coeffs || coeffsA;
const arrB = coeffsB.coeffs || coeffsB;
const ka = Math.max(1, Math.min(basisA.count, arrA.length, Math.floor(modeCountA || basisA.count)));
const kb = Math.max(1, Math.min(basisB.count, arrB.length, Math.floor(modeCountB || basisB.count)));
const K = Math.min(ka, kb);
const thr = Number.isFinite(nodalThreshold) && nodalThreshold > 0 ? nodalThreshold : WAVE_NODAL_THRESHOLD;
const rows = [];
let nodalCountA = 0;
let nodalCountB = 0;
let sumDiff = 0;
let strongestA = null;
let strongestB = null;
for (let i = 0; i < K; i++) {
const absA = Math.min(1, Math.max(0, Math.abs(arrA[i] || 0)));
const absB = Math.min(1, Math.max(0, Math.abs(arrB[i] || 0)));
const pctA = Math.round(absA * 100);
const pctB = Math.round(absB * 100);
const nodalA = absA < thr;
const nodalB = absB < thr;
if (nodalA) nodalCountA++;
if (nodalB) nodalCountB++;
const diff = absA - absB;
sumDiff += Math.abs(diff);
const row = {
idx: i,
k: basisA.modeK[i],
freqA: basisA.freq[i],
freqB: basisB.freq[i],
absA,
absB,
pctA,
pctB,
nodalA,
nodalB,
diff,
};
rows.push(row);
if (!strongestA || absA > strongestA.abs) strongestA = { k: row.k, abs: absA, pct: pctA, freq: row.freqA };
if (!strongestB || absB > strongestB.abs) strongestB = { k: row.k, abs: absB, pct: pctB, freq: row.freqB };
}
return {
rows,
count: K,
nodalThreshold: thr,
nodalCountA,
nodalCountB,
strongestA,
strongestB,
meanAbsDiff: K ? sumDiff / K : 0,
};
}
