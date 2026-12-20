const EPS = 1e-9;
export function wrapAngle(a) {
let x = (a + Math.PI) % (2 * Math.PI);
if (x <= 0) x += 2 * Math.PI;
return x - Math.PI;
}
export function polygonAreaSigned(polygon) {
let sum = 0;
const n = polygon.length;
for (let i = 0; i < n; i++) {
const [x1, y1] = polygon[i];
const [x2, y2] = polygon[(i + 1) % n];
sum += x1 * y2 - x2 * y1;
}
return 0.5 * sum;
}
export function isInsidePolygon(pt, polygon) {
const [px, py] = pt;
let inside = false;
const n = polygon.length;
for (let i = 0, j = n - 1; i < n; j = i++) {
const [xi, yi] = polygon[i];
const [xj, yj] = polygon[j];
const intersect =
yi > py !== yj > py &&
px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
if (intersect) inside = !inside;
}
return inside;
}
export function polygonEdges(polygon) {
const ccw = polygonAreaSigned(polygon) > 0;
const edges = [];
const n = polygon.length;
for (let i = 0; i < n; i++) {
const a = polygon[i];
const b = polygon[(i + 1) % n];
const dx = b[0] - a[0];
const dy = b[1] - a[1];
const len = Math.hypot(dx, dy);
if (len < EPS) continue;
const tx = dx / len;
const ty = dy / len;
const nx = ccw ? -ty : ty;
const ny = ccw ? tx : -tx;
edges.push({ idx: i, a, b, dx, dy, len, tx, ty, nx, ny });
}
return edges;
}
export function distanceToBoundary(pt, edges) {
const [px, py] = pt;
let minD = Infinity;
for (let i = 0; i < edges.length; i++) {
const e = edges[i];
const u = Math.max(
0,
Math.min(e.len, (px - e.a[0]) * e.tx + (py - e.a[1]) * e.ty),
);
const cx = e.a[0] + u * e.tx;
const cy = e.a[1] + u * e.ty;
const d = Math.hypot(px - cx, py - cy);
if (d < minD) minD = d;
}
return minD;
}
export function findDefaultRayOrigin(polygon) {
const edges = polygonEdges(polygon);
let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
let cx = 0, cy = 0;
for (const [x, y] of polygon) {
if (x < minX) minX = x;
if (x > maxX) maxX = x;
if (y < minY) minY = y;
if (y > maxY) maxY = y;
cx += x;
cy += y;
}
cx /= polygon.length;
cy /= polygon.length;
let best = null;
let bestDist = -1;
if (isInsidePolygon([cx, cy], polygon)) {
best = [cx, cy];
bestDist = distanceToBoundary(best, edges);
}
const grid = 14;
for (let ix = 1; ix < grid; ix++) {
const x = minX + ((maxX - minX) * ix) / grid;
for (let iy = 1; iy < grid; iy++) {
const y = minY + ((maxY - minY) * iy) / grid;
const pt = [x, y];
if (!isInsidePolygon(pt, polygon)) continue;
const d = distanceToBoundary(pt, edges);
if (d > bestDist) {
bestDist = d;
best = pt;
}
}
}
return best || [cx, cy];
}
function intersectRaySegment(px, py, vx, vy, e, hitEps) {
const denom = vx * e.dy - vy * e.dx;
if (Math.abs(denom) < 1e-12) return null;
const rx = e.a[0] - px;
const ry = e.a[1] - py;
const t = (rx * e.dy - ry * e.dx) / denom;
if (t <= hitEps) return null;
const u = (rx * vy - ry * vx) / denom;
if (u < -1e-7 || u > 1 + 1e-7) return null;
return { t, u: Math.max(0, Math.min(1, u)) };
}
export function traceBilliardRay(polygon, origin, angleRad, opts = {}) {
const maxBounces = opts.maxBounces ?? 24;
const maxLength = opts.maxLength ?? 24;
const cornerEps = opts.cornerEps ?? 1.5e-3;
const hitEps = opts.hitEps ?? 1e-8;
const closePosTol = opts.closePosTol ?? 0.06;
const closeAngTol = opts.closeAngTol ?? 0.09;
const edges = opts.edges ?? polygonEdges(polygon);
if (!isInsidePolygon(origin, polygon)) {
return {
valid: false,
origin: [origin[0], origin[1]],
angleRad,
segments: [],
totalLength: 0,
bounces: 0,
hitCorner: false,
cornerVertexIdx: -1,
nearClosed: null,
dirichletSign: 1,
neumannSign: 1,
};
}
let px = origin[0];
let py = origin[1];
let vx = Math.cos(angleRad);
let vy = Math.sin(angleRad);
const v0x = vx;
const v0y = vy;
const segments = [];
let totalLength = 0;
let bounces = 0;
let lastEdge = -1;
let hitCorner = false;
let cornerVertexIdx = -1;
let nearClosed = null;
for (let step = 0; step <= maxBounces; step++) {
let bestT = Infinity;
let bestU = 0;
let bestEdge = null;
for (let i = 0; i < edges.length; i++) {
if (i === lastEdge) continue;
const hit = intersectRaySegment(px, py, vx, vy, edges[i], hitEps);
if (hit && hit.t < bestT) {
bestT = hit.t;
bestU = hit.u;
bestEdge = edges[i];
}
}
if (!bestEdge || !Number.isFinite(bestT)) break;
const remaining = maxLength - totalLength;
const clipped = bestT > remaining;
const segLen = clipped ? remaining : bestT;
const nx = px + vx * segLen;
const ny = py + vy * segLen;
if (!nearClosed && bounces >= 2) {
const angErr = Math.abs(wrapAngle(Math.atan2(vy, vx) - Math.atan2(v0y, v0x)));
if (angErr <= closeAngTol) {
const proj = (origin[0] - px) * vx + (origin[1] - py) * vy;
if (proj >= -closePosTol && proj <= segLen + closePosTol) {
const clamped = Math.max(0, Math.min(segLen, proj));
const cx = px + vx * clamped;
const cy = py + vy * clamped;
const posErr = Math.hypot(cx - origin[0], cy - origin[1]);
if (posErr <= closePosTol) {
nearClosed = {
bounces,
length: totalLength + clamped,
posErr,
angErr,
dirichletSign: bounces % 2 === 0 ? 1 : -1,
neumannSign: 1,
};
}
}
}
}
totalLength += segLen;
segments.push({
from: [px, py],
to: [nx, ny],
edgeIdx: bestEdge.idx,
length: segLen,
cumulativeLength: totalLength,
bounce: bounces,
});
if (clipped || step === maxBounces) break;
const distFromStart = bestU * bestEdge.len;
const distFromEnd = (1 - bestU) * bestEdge.len;
if (distFromStart < cornerEps || distFromEnd < cornerEps) {
hitCorner = true;
cornerVertexIdx =
distFromStart <= distFromEnd
? bestEdge.idx
: (bestEdge.idx + 1) % polygon.length;
break;
}
const dot = vx * bestEdge.nx + vy * bestEdge.ny;
vx -= 2 * dot * bestEdge.nx;
vy -= 2 * dot * bestEdge.ny;
const vNorm = Math.hypot(vx, vy);
if (vNorm < EPS) break;
vx /= vNorm;
vy /= vNorm;
px = nx;
py = ny;
lastEdge = bestEdge.idx;
bounces++;
}
return {
valid: true,
origin: [origin[0], origin[1]],
angleRad,
segments,
totalLength,
bounces,
hitCorner,
cornerVertexIdx,
nearClosed,
dirichletSign: bounces % 2 === 0 ? 1 : -1,
neumannSign: 1,
};
}
export function findBouncingBallOrbits(polygon, opts = {}) {
const edges = opts.edges ?? polygonEdges(polygon);
const maxLength = opts.maxLength ?? 10.5;
const samples = opts.samples ?? 15;
const orbits = [];
for (let i = 0; i < edges.length; i++) {
for (let j = i + 1; j < edges.length; j++) {
const ei = edges[i];
const ej = edges[j];
const dotN = ei.nx * ej.nx + ei.ny * ej.ny;
if (dotN > -0.999) continue;
const dist = (ej.a[0] - ei.a[0]) * ei.nx + (ej.a[1] - ei.a[1]) * ei.ny;
if (dist <= 1e-3 || 2 * dist > maxLength) continue;
const u2a = (ej.a[0] - ei.a[0]) * ei.tx + (ej.a[1] - ei.a[1]) * ei.ty;
const u2b = (ej.b[0] - ei.a[0]) * ei.tx + (ej.b[1] - ei.a[1]) * ei.ty;
const lo = Math.max(0, Math.min(u2a, u2b));
const hi = Math.min(ei.len, Math.max(u2a, u2b));
if (hi - lo <= 1e-3) continue;
let validCount = 0;
let midPt = null;
const angleRad = Math.atan2(ei.ny, ei.nx);
for (let s = 1; s <= samples; s++) {
const u = lo + ((hi - lo) * s) / (samples + 1);
const ox = ei.a[0] + u * ei.tx + 1e-4 * ei.nx;
const oy = ei.a[1] + u * ei.ty + 1e-4 * ei.ny;
if (!isInsidePolygon([ox, oy], polygon)) continue;
let bestT = Infinity;
let bestIdx = -1;
for (let k = 0; k < edges.length; k++) {
if (k === i) continue;
const hit = intersectRaySegment(ox, oy, ei.nx, ei.ny, edges[k], 1e-7);
if (hit && hit.t < bestT) {
bestT = hit.t;
bestIdx = k;
}
}
if (bestIdx === j && Math.abs(bestT - (dist - 1e-4)) < 5e-3) {
validCount++;
if (!midPt || s === Math.ceil(samples / 2)) {
midPt = [ox + 0.5 * dist * ei.nx, oy + 0.5 * dist * ei.ny];
}
}
}
if (validCount > 0 && midPt) {
const p1 = [midPt[0] - 0.5 * dist * ei.nx, midPt[1] - 0.5 * dist * ei.ny];
const p2 = [midPt[0] + 0.5 * dist * ei.nx, midPt[1] + 0.5 * dist * ei.ny];
const width = ((hi - lo) * validCount) / samples;
orbits.push({
type: "bouncing-ball",
bounces: 2,
length: 2 * dist,
width,
edgeA: ei.idx,
edgeB: ej.idx,
origin: midPt,
angleRad,
posErr: 0,
angErr: 0,
dirichletSign: 1,
neumannSign: 1,
segments: [
{ from: p1, to: p2, edgeIdx: ej.idx, length: dist, cumulativeLength: dist, bounce: 0 },
{ from: p2, to: p1, edgeIdx: ei.idx, length: dist, cumulativeLength: 2 * dist, bounce: 1 },
],
});
}
}
}
return orbits;
}
export function findRetracingOrbits(polygon, opts = {}) {
const edges = opts.edges ?? polygonEdges(polygon);
const maxLength = opts.maxLength ?? 10.5;
const maxHalfBounces = opts.maxHalfBounces ?? 5;
const samples = opts.samples ?? 7;
const orbits = [];
for (const e of edges) {
const ang = Math.atan2(e.ny, e.nx);
for (let s = 1; s <= samples; s++) {
const u = (e.len * s) / (samples + 1);
const ox = e.a[0] + u * e.tx + 1e-4 * e.nx;
const oy = e.a[1] + u * e.ty + 1e-4 * e.ny;
if (!isInsidePolygon([ox, oy], polygon)) continue;
const tr = traceBilliardRay(polygon, [ox, oy], ang, {
edges,
maxBounces: maxHalfBounces,
maxLength: maxLength * 0.5 + 0.05,
});
if (!tr.valid) continue;
for (let k = 0; k < tr.segments.length; k++) {
const seg = tr.segments[k];
if (k === 0) continue;
const hitE = edges[seg.edgeIdx];
if (!hitE || seg.length < 1e-6) continue;
const vx = (seg.to[0] - seg.from[0]) / seg.length;
const vy = (seg.to[1] - seg.from[1]) / seg.length;
const dot = vx * hitE.nx + vy * hitE.ny;
if (dot < -0.998) {
const totalL = 2 * seg.cumulativeLength;
const totalBounces = 2 * (k + 1);
if (totalL <= maxLength) {
const halfSegs = tr.segments.slice(0, k + 1);
const revSegs = [];
let cumL = seg.cumulativeLength;
for (let r = halfSegs.length - 1; r >= 0; r--) {
const hs = halfSegs[r];
cumL += hs.length;
revSegs.push({
from: hs.to,
to: hs.from,
edgeIdx: r === 0 ? e.idx : halfSegs[r - 1].edgeIdx,
length: hs.length,
cumulativeLength: cumL,
bounce: halfSegs.length + (halfSegs.length - 1 - r),
});
}
orbits.push({
type: "retracing",
bounces: totalBounces,
length: totalL,
width: 0,
edgeA: e.idx,
edgeB: hitE.idx,
origin: [ox, oy],
angleRad: ang,
posErr: 0,
angErr: Math.acos(Math.max(-1, Math.min(1, -dot))),
dirichletSign: 1,
neumannSign: 1,
segments: [...halfSegs, ...revSegs],
});
}
break;
}
}
}
}
return orbits;
}
export function findPeriodicOrbits(polygon, opts = {}) {
const maxLength = opts.maxLength ?? 10.5;
const maxBounces = opts.maxBounces ?? 8;
const angleSteps = opts.angleSteps ?? 90;
const maxOrbits = opts.maxOrbits ?? 14;
const closePosTol = opts.closePosTol ?? 0.055;
const closeAngTol = opts.closeAngTol ?? 0.075;
const edges = polygonEdges(polygon);
const candidates = [
...findBouncingBallOrbits(polygon, { edges, maxLength }),
...findRetracingOrbits(polygon, { edges, maxLength }),
];
const seeds = [findDefaultRayOrigin(polygon)];
for (const e of edges) {
const mx = 0.5 * (e.a[0] + e.b[0]) + 0.14 * e.nx;
const my = 0.5 * (e.a[1] + e.b[1]) + 0.14 * e.ny;
if (isInsidePolygon([mx, my], polygon)) {
seeds.push([mx, my]);
}
}
for (const seed of seeds) {
for (let a = 0; a < angleSteps; a++) {
const angleRad = (Math.PI * a) / angleSteps;
const tr = traceBilliardRay(polygon, seed, angleRad, {
edges,
maxBounces,
maxLength,
closePosTol,
closeAngTol,
});
if (!tr.nearClosed) continue;
let bestAngle = angleRad;
let bestTr = tr;
let bestScore = tr.nearClosed.posErr + 0.5 * tr.nearClosed.angErr;
let step = (Math.PI / angleSteps) * 0.5;
for (let iter = 0; iter < 5; iter++) {
for (const dir of [-1, 1]) {
const candAngle = bestAngle + dir * step;
const candTr = traceBilliardRay(polygon, seed, candAngle, {
edges,
maxBounces,
maxLength,
closePosTol,
closeAngTol,
});
if (candTr.nearClosed && candTr.nearClosed.bounces === tr.nearClosed.bounces) {
const sc = candTr.nearClosed.posErr + 0.5 * candTr.nearClosed.angErr;
if (sc < bestScore) {
bestScore = sc;
bestAngle = candAngle;
bestTr = candTr;
}
}
}
step *= 0.5;
}
const nc = bestTr.nearClosed;
if (nc.length < 0.8 || nc.length > maxLength) continue;
const segs = bestTr.segments.slice(0, nc.bounces + 1);
candidates.push({
type: "closed-orbit",
bounces: nc.bounces,
length: nc.length,
width: 0,
origin: seed,
angleRad: bestAngle,
posErr: nc.posErr,
angErr: nc.angErr,
dirichletSign: nc.dirichletSign,
neumannSign: 1,
segments: segs,
});
}
}
candidates.sort((a, b) => {
const rank = (t) => (t === "bouncing-ball" ? 0 : t === "retracing" ? 1 : 2);
if (a.type !== b.type) return rank(a.type) - rank(b.type);
const ea = a.posErr + 0.5 * a.angErr;
const eb = b.posErr + 0.5 * b.angErr;
return ea - eb;
});
const unique = [];
for (const c of candidates) {
const dup = unique.some(
(u) => Math.abs(u.length - c.length) < 0.06 && u.bounces === c.bounces,
);
if (!dup) unique.push(c);
}
unique.sort((a, b) => a.length - b.length);
return unique.slice(0, maxOrbits);
}
export function computeWaveTrace(eigenvalues, opts = {}) {
const Lmin = opts.Lmin ?? 0.6;
const Lmax = opts.Lmax ?? 10.0;
const steps = opts.steps ?? 376;
const bc = opts.bc === "neumann" ? "neumann" : "dirichlet";
const area = typeof opts.area === "number" && opts.area > 0 ? opts.area : null;
const perimeter =
typeof opts.perimeter === "number" && opts.perimeter > 0 ? opts.perimeter : null;
const ks = [];
for (let i = 0; i < eigenvalues.length; i++) {
const lam = eigenvalues[i];
if (typeof lam === "number" && lam > 1e-9) ks.push(Math.sqrt(lam));
}
if (ks.length === 0) {
return { L: [], W: [], Wimag: [], Wmag: [], Wraw: [], kMax: 0, modeCount: 0, resolution: Infinity, bc };
}
ks.sort((a, b) => a - b);
const kMax = ks[ks.length - 1];
const windowFn = (k) => 0.5 * (1 + Math.cos((Math.PI * k) / kMax));
const weights = ks.map(windowFn);
const wSum = weights.reduce((s, w) => s + w, 0) || 1;
const useWeylSub = area !== null && perimeter !== null;
const bcSign = bc === "neumann" ? 1 : -1;
const quadN = 200;
const dk = kMax / quadN;
const qK = new Float64Array(quadN);
const qW = new Float64Array(quadN);
if (useWeylSub) {
for (let q = 0; q < quadN; q++) {
const k = (q + 0.5) * dk;
const rhoWeyl = (area * k) / (2 * Math.PI) + (bcSign * perimeter) / (4 * Math.PI);
qK[q] = k;
qW[q] = windowFn(k) * rhoWeyl * dk;
}
}
const L = [];
const Wraw = [];
const W = [];
const Wimag = [];
const Wmag = [];
for (let s = 0; s <= steps; s++) {
const curL = Lmin + ((Lmax - Lmin) * s) / steps;
let sumRe = 0;
let sumIm = 0;
for (let i = 0; i < ks.length; i++) {
const ang = curL * ks[i];
sumRe += weights[i] * Math.cos(ang);
sumIm += weights[i] * Math.sin(ang);
}
let bgRe = 0;
let bgIm = 0;
if (useWeylSub) {
for (let q = 0; q < quadN; q++) {
const ang = curL * qK[q];
bgRe += qW[q] * Math.cos(ang);
bgIm += qW[q] * Math.sin(ang);
}
}
const re = (sumRe - bgRe) / wSum;
const im = (sumIm - bgIm) / wSum;
L.push(curL);
Wraw.push(sumRe / wSum);
W.push(re);
Wimag.push(im);
Wmag.push(Math.hypot(re, im));
}
return {
L,
W,
Wimag,
Wmag,
Wraw,
kMax,
modeCount: ks.length,
resolution: Math.PI / kMax,
bc,
};
}
export function findWaveTracePeaks(trace, opts = {}) {
const minPeakL = opts.minPeakL ?? 1.0;
const minAbsVal = opts.minAbsVal ?? 0.04;
const minSep = opts.minSep ?? 0.28;
const maxPeaks = opts.maxPeaks ?? 10;
const { L, W, Wimag, Wmag } = trace;
const raw = [];
for (let i = 1; i < L.length - 1; i++) {
if (L[i] < minPeakL) continue;
const y0 = Wmag[i - 1];
const y1 = Wmag[i];
const y2 = Wmag[i + 1];
if (y1 >= y0 && y1 >= y2 && y1 > minAbsVal) {
const denom = y0 - 2 * y1 + y2;
const delta =
Math.abs(denom) > 1e-12
? Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / denom))
: 0;
const dL = L[i + 1] - L[i];
const peakL = L[i] + delta * dL;
const peakMag = y1 - 0.25 * (y0 - y2) * delta;
const re = W[i];
const im = Wimag ? Wimag[i] : 0;
raw.push({
L: peakL,
value: re,
absValue: peakMag,
phase: Math.atan2(im, re),
sign: re >= 0 ? 1 : -1,
});
}
}
raw.sort((x, y) => y.absValue - x.absValue);
const selected = [];
for (const p of raw) {
if (selected.every((s) => Math.abs(s.L - p.L) >= minSep)) {
selected.push(p);
if (selected.length >= maxPeaks) break;
}
}
return selected;
}
export function comparePairWaveTraces(drumA, drumB, opts = {}) {
const sharedOpts = {
Lmin: opts.Lmin ?? 0.6,
Lmax: opts.Lmax ?? 10.0,
steps: opts.steps ?? 376,
bc: opts.bc ?? "dirichlet",
};
const traceA = computeWaveTrace(drumA.eigenvalues, {
...sharedOpts,
area: drumA.area,
perimeter: drumA.perimeter,
});
const traceB = computeWaveTrace(drumB.eigenvalues, {
...sharedOpts,
area: drumB.area,
perimeter: drumB.perimeter,
});
const n = Math.min(traceA.Wmag.length, traceB.Wmag.length);
let maxAbsDiff = 0;
let sumSqDiff = 0;
let sumA = 0, sumB = 0;
for (let i = 0; i < n; i++) {
const dRe = traceA.W[i] - traceB.W[i];
const dIm = traceA.Wimag[i] - traceB.Wimag[i];
const d = Math.hypot(dRe, dIm);
if (d > maxAbsDiff) maxAbsDiff = d;
sumSqDiff += d * d;
sumA += traceA.Wmag[i];
sumB += traceB.Wmag[i];
}
const meanA = n ? sumA / n : 0;
const meanB = n ? sumB / n : 0;
let cov = 0, varA = 0, varB = 0;
for (let i = 0; i < n; i++) {
const da = traceA.Wmag[i] - meanA;
const db = traceB.Wmag[i] - meanB;
cov += da * db;
varA += da * da;
varB += db * db;
}
const correlation =
varA > 1e-18 && varB > 1e-18 ? cov / Math.sqrt(varA * varB) : 1;
return {
traceA,
traceB,
peaksA: findWaveTracePeaks(traceA, opts),
peaksB: findWaveTracePeaks(traceB, opts),
maxAbsDiff,
rmsDiff: n ? Math.sqrt(sumSqDiff / n) : 0,
correlation,
};
}
export function matchOrbitsToPeaks(orbits, peaks, opts = {}) {
const tol = opts.tol ?? 0.22;
const bc = opts.bc === "neumann" ? "neumann" : "dirichlet";
const matches = [];
let matchedCount = 0;
let signAgreementCount = 0;
let errSum = 0;
for (const peak of peaks) {
let bestOrbit = null;
let bestErr = Infinity;
for (const orb of orbits) {
const err = Math.abs(orb.length - peak.L);
if (err < bestErr) {
bestErr = err;
bestOrbit = orb;
}
}
const matched = bestOrbit !== null && bestErr <= tol;
const expectedSign = matched
? bc === "neumann"
? bestOrbit.neumannSign
: bestOrbit.dirichletSign
: 0;
const signMatch = matched && expectedSign === peak.sign;
if (matched) {
matchedCount++;
errSum += bestErr;
if (signMatch) signAgreementCount++;
}
matches.push({
peak,
orbit: matched ? bestOrbit : null,
lengthErr: matched ? bestErr : null,
expectedSign,
signMatch,
});
}
return {
matches,
matchedCount,
totalPeaks: peaks.length,
signAgreementCount,
meanAbsErr: matchedCount > 0 ? errSum / matchedCount : null,
};
}
export const BILLIARD_I18N = {
"de-CH": {
tab: "Strahlen & Echo",
title: "Billardstrahlen & Längenspektrum",
subtitle:
"Die Kosinus-Fourier-Transformierte W(L) der Eigenwerte zeigt Spitzen genau bei den Längen geschlossener Billardbahnen (Poisson-Spurformel). Isospektrale Zwillinge teilen dasselbe Längenspektrum — auch wenn ihre Bahnen verschieden liegen.",
angleLabel: "Startwinkel",
bouncesLabel: "Reflexionen",
shootBtn: "Strahl feuern",
presetOrbitLabel: "Gefundene periodische Bahnen",
noOrbits: "Keine periodische Bahn im Bereich gefunden.",
waveTraceTitle: "Wellenspur W(L) — Längenspektrum",
waveTraceHint:
"Spitzen in W(L) entsprechen geschlossenen Echo-Längen L. Klicke eine Spitze oder Bahn an, um sie in Trommel A und B zu vergleichen.",
identicalBadge: "Längenspektrum identisch",
maxDiffLabel: "Max. |W_A - W_B|",
corrLabel: "Korrelation",
resLabel: "Auflösung dL",
dirichletNote: "Dirichlet: Vorzeichenwechsel (-1)^b bei b Reflexionen",
neumannNote: "Neumann: kein Vorzeichenwechsel (+1)",
cornerHit: "Ecke getroffen (Beugung)",
closedOrbit: "Periodische Bahn",
bouncingBall: "Pendelbahn (2x)",
lengthLabel: "Länge L",
clickHint: "In Trommel A oder B klicken, um den Startpunkt zu setzen.",
},
en: {
tab: "Rays & Echo",
title: "Billiard Rays & Length Spectrum",
subtitle:
"The cosine Fourier transform W(L) of the eigenvalues peaks at the exact lengths of closed periodic billiard orbits (Poisson wave-trace formula). Isospectral twins share the same length spectrum even when their trajectories differ.",
angleLabel: "Launch angle",
bouncesLabel: "Bounces",
shootBtn: "Launch ray",
presetOrbitLabel: "Discovered periodic orbits",
noOrbits: "No periodic orbit found in range.",
waveTraceTitle: "Wave Trace W(L) — Length Spectrum",
waveTraceHint:
"Peaks in W(L) mark closed echo lengths L. Click a peak or orbit to compare it across Drum A and Drum B.",
identicalBadge: "Identical length spectrum",
maxDiffLabel: "Max |W_A - W_B|",
corrLabel: "Correlation",
resLabel: "Resolution dL",
dirichletNote: "Dirichlet: phase flip (-1)^b after b bounces",
neumannNote: "Neumann: no phase flip (+1)",
cornerHit: "Corner hit (diffraction)",
closedOrbit: "Periodic orbit",
bouncingBall: "Bouncing-ball (2x)",
lengthLabel: "Length L",
clickHint: "Click inside Drum A or B to move the launch point.",
},
};
