// Step 9b: the world lives in this worker. 'init' runs seed (7, like export.js) for all frames, keeps a snapshot per frame and
// encodes each frame like export.js (frames.bin 4 planes + rivers.bin record). 'impact' restores frame k, digs a crater,
// re-renders frame k and resimulates k+1..last, streaming each encoded frame back. 'reset' returns to the original timeline.
importScripts('sim.bundle.js');
const E = Erdkruste, Er = E.require('erosion'), RIV = 0.12, RIVMIN = 4;
let seed = 7, frames = 30, dt = 10, n = 0, grid = null, orig = [], cur = [];
function snap(w) { const o = {}; for (const k in w) if (k !== 's' && k !== 'onRenew') o[k] = w[k]; return structuredClone(o); }
function restore(s) { const w = structuredClone(s); w.s = grid; w.onRenew = Er.surface; return w; }
function pickRivers(landIdx, D, frac, minLen) { // same rule as export.js
  const all = landIdx.slice(0, Math.max(1, Math.round(landIdx.length * frac))), isR = new Uint8Array(n); for (const i of all) isR[i] = 1;
  const mouth = new Int32Array(n).fill(-1), size = new Map();
  for (const i of all) { let m = i; while (isR[m] && mouth[m] < 0) m = D.rec[m]; const mm = isR[m] ? mouth[m] : m; let c = i; while (isR[c] && mouth[c] < 0) { mouth[c] = mm; c = D.rec[c]; } size.set(mm, (size.get(mm) || 0) + 1); }
  const riv = all.filter(i => size.get(mouth[i]) >= minLen), keep = new Uint8Array(n); for (const i of riv) keep[i] = 1; return { riv, isR: keep }; }
function encode(w, D) { const b = new Uint8Array(4 * n), landIdx = [];
  for (let i = 0; i < n; i++) if (w.elev[i] > 0 && D.rec[i] >= 0) landIdx.push(i);
  landIdx.sort((a, c) => D.A[c] - D.A[a]); const { riv, isR } = pickRivers(landIdx, D, RIV, RIVMIN), r = new Uint16Array(3 * riv.length);
  if (riv.length) { const lmax = Math.log(D.A[riv[0]]), lmin = Math.log(D.A[riv[riv.length - 1]]);
    riv.forEach((i, j) => { r[3 * j] = i; r[3 * j + 1] = D.rec[i]; r[3 * j + 2] = 1 + Math.round(254 * (Math.log(D.A[i]) - lmin) / Math.max(1e-9, lmax - lmin)); }); }
  for (let i = 0; i < n; i++) { b[i] = Math.max(-128, Math.min(127, Math.round(w.elev[i] * 10))) & 255; b[n + i] = w.plate[i] & 255;
    b[2 * n + i] = (w.biome[i] & 127) | (w.elev[i] > 0 && isR[i] ? 128 : 0); b[3 * n + i] = Math.min(255, Math.round(w.age[i] / 2)); }
  return { b, r }; }
// Step 9b part 2: craters as an elevation 'scar' on top of isostasy. Elevation is rebuilt every frame from crust thickness
// (continents) and age (ocean floor), so a crater is kept as a list w.craters {c: centre vector, plate, rad, dep, t0}.
// Each frame: the centre rides its plate (Euler rotation omega*dt), and the profile (bowl, raised rim, ejecta blanket) is added
// after relief/hotspots, before climate + drainage, so rivers and lakes see it. Depth fades exp(-age/TAU) (rebound + erosion + infill);
// cells that left the plate (subducted / overridden) lose it. Crust: continental melt sheet gets age 0 (rock record), the rim
// gets a little ejecta thickening; ocean age is kept (a reset to 0 lifted the floor to ridge height = light patch).
const M = E.require('motion'), TAU = 120; // Step 9b part 3: slower fade so a crater stays readable for ~100 Myr
function angle(p, q) { return Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))); }
function profile(d) { // d = distance / radius; bowl -1 at centre, rim +0.35 at ~1, ejecta blanket fading to 0 at 2
  if (d < 0.85) return -1 + 1.3 * (d / 0.85) ** 2;          // -1 .. +0.3
  if (d < 1.15) return 0.3 + 0.05 * Math.cos((d - 1) / 0.15 * Math.PI / 2) ; // rim crest ~0.35
  if (d < 2) return 0.3 * (1 - (d - 1.15) / 0.85) ** 2;      // ejecta blanket
  return 0; }
function crater(w, c, rad) { const P = w.s.pos, p = P[c]; let hit = 0;
  const dep = 2 + 12 * rad; // km (9b part 3, was 1.2+8r): small 0.06 -> 2.7, medium 0.12 -> 3.4, large 0.2 -> 4.4 (exaggerated so a cell-scale crater shows)
  for (let i = 0; i < n; i++) { const d = angle(p, P[i]) / rad;
    if (d < 0.85) { hit++; if (w.cont[i]) w.age[i] = 0; }
    else if (d < 1.6 && w.cont[i]) w.thick[i] += 3 * (1 - Math.abs(d - 1.1) / 0.5); }
  (w.craters = w.craters ? w.craters.slice() : []).push({ c: P[c].slice(), plate: w.plate[c], rad, dep, t0: w.time });
  return hit; }
function moveCraters(w, dt) { if (!w.craters) return; for (const k of w.craters) { const pl = w.plates[k.plate]; if (pl) k.c = M.rotate(k.c, pl.pole, pl.omega * dt); } }
function applyCraters(w) { if (!w.craters) return; const P = w.s.pos;
  for (const k of w.craters) { const f = k.dep * Math.exp(-(w.time - k.t0) / TAU); if (f < 0.05) continue;
    for (let i = 0; i < n; i++) { if (w.plate[i] !== k.plate) continue; const d = angle(k.c, P[i]) / k.rad; if (d >= 2) continue;
      w.elev[i] += f * profile(d); } } }
// Step 9e: changed sun. w.dT (°C) shifts every temperature in climate.js; ice grows/melts, so sea level moves SEA_C km per °C
// (exaggerated ~4x vs Earth's ~-120 m for a -6 °C ice age, so shelves and land bridges visibly appear/drown). Applied after
// relief, so elevation stays relative to the new sea level; rivers, lakes and biomes follow.
const SEA_C = 0.05;
function seaShift(w) { if (!w.dT) return; const d = w.dT * SEA_C; for (let i = 0; i < n; i++) w.elev[i] -= d; }
// = Erdkruste.frame (sim.bundle.js) plus crater motion/scar; identical to it when there are no craters
function frame2(w, dt, first) { const H = E.require('hotspots'); if (!first) { M.step(w, dt); H.eruptHotspots(w); moveCraters(w, dt); }
  E.require('relief').relief(w); H.applyHotspots(w); applyCraters(w); seaShift(w); E.require('climate').climate(w); return Er.drainage(w); }
function run(k0, w, first) { for (let k = k0; k <= frames; k++) { const D = frame2(w, dt, k === k0 ? first : false); cur[k] = snap(w); const { b, r } = encode(w, D);
  postMessage({ type: 'frame', k, b, r }, [b.buffer, r.buffer]); } }
onmessage = e => { const m = e.data;
  if (m.type === 'init') { seed = m.seed ?? 7; frames = m.frames ?? 30; dt = m.dt ?? 10; const t = performance.now(); const w = E.makeWorld(seed); grid = w.s; n = grid.n;
    for (let k = 0; k <= frames; k++) { const D = E.frame(w, dt, k === 0); orig[k] = snap(w); if (m.encode) { const { b, r } = encode(w, D); postMessage({ type: 'frame', k, b, r, init: true }, [b.buffer, r.buffer]); } }
    cur = orig.slice(); postMessage({ type: 'ready', ms: performance.now() - t }); }
  else if (m.type === 'impact') { const t = performance.now(), w = restore(cur[m.k]), hit = crater(w, m.cell, m.rad || 0.12);
    // re-render frame k with the crater (relief/climate/drainage only, no step), then resimulate forward
    run(m.k, w, true); postMessage({ type: 'done', k: m.k, hit, ms: performance.now() - t }); }
  else if (m.type === 'push') { // Step 9c: give plate m.plate a new Euler pole/speed from frame k on (frame k itself unchanged)
    const t = performance.now(), w = restore(cur[m.k]), pl = w.plates[m.plate]; pl.pole = m.pole; pl.omega = m.omega;
    w.maxSpeed = Math.max(...w.plates.map(p => Math.abs(p.omega))) * 6371; cur[m.k] = snap(w);
    if (m.k < frames) run(m.k + 1, w, false); postMessage({ type: 'done', mode: 'push', k: m.k, plate: m.plate, ms: performance.now() - t }); }
  else if (m.type === 'sun') { const t = performance.now(), w = restore(cur[m.k]); w.dT = m.dT; run(m.k, w, true);
    postMessage({ type: 'done', mode: 'sun', k: m.k, ms: performance.now() - t }); }
  else if (m.type === 'rift') { // Step 9f: split plate of cell a along the great circle a-b; the half on the N = a×b side becomes
    // a new plate whose pole M×N (M = midpoint) moves it away from the line, so a rift valley / new ocean opens there.
    const t = performance.now(), w = restore(cur[m.k]), P = w.s.pos, A = P[m.a], B = P[m.b], p0 = w.plate[m.a];
    const nrm = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const N = nrm(cr(A, B)), Mid = nrm([A[0] + B[0], A[1] + B[1], A[2] + B[2]]), id = w.plates.length; let moved = 0;
    for (let i = 0; i < n; i++) if (w.plate[i] === p0 && P[i][0] * N[0] + P[i][1] * N[1] + P[i][2] * N[2] > 0) { w.plate[i] = id; moved++; }
    // 9f part 2: symmetric - the remaining half of p0 now drifts the other way (pole -(Mid×N)), so both flanks diverge
    const pole = nrm(cr(Mid, N)); w.plates = w.plates.slice(); w.plates[p0] = { ...w.plates[p0], pole: pole.map(x => -x), omega: m.omega };
    w.plates.push({ pole, omega: m.omega, continental: w.plates[p0].continental });
    w.ref = null; w.maxSpeed = Math.max(...w.plates.map(p => Math.abs(p.omega))) * 6371;
    run(m.k, w, true); postMessage({ type: 'done', mode: 'rift', k: m.k, moved, plate: id, ms: performance.now() - t }); }
  else if (m.type === 'reset') { cur = orig.slice(); postMessage({ type: 'reset' }); }
};
