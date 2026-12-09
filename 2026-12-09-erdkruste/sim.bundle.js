(function(){var defs={},cache={};
function req(n){n=n.replace(/^[.][/]/,"").replace(/[.]js$/,"");if(cache[n])return cache[n].exports;var d=defs[n];if(!d)throw new Error("erdkruste bundle: no module "+n);var m=cache[n]={exports:{}};d(m,m.exports,req);return m.exports;}
req.main=null;
defs["sphere"]=function(module,exports,require){var __dirname=".";
// Subdivided icosahedron (geodesic) grid: the dual cells are the vertices.
'use strict';
function icosphere(level) {
  const t = (1 + Math.sqrt(5)) / 2;
  let V = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(norm);
  let F = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  for (let l = 0; l < level; l++) {
    const cache = new Map(), mid = (a, b) => { const k = a < b ? a * 1e7 + b : b * 1e7 + a; let i = cache.get(k); if (i === undefined) { i = V.length; V.push(norm([(V[a][0]+V[b][0])/2,(V[a][1]+V[b][1])/2,(V[a][2]+V[b][2])/2])); cache.set(k, i); } return i; };
    const NF = []; for (const [a,b,c] of F) { const ab = mid(a,b), bc = mid(b,c), ca = mid(c,a); NF.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]); } F = NF;
  }
  const n = V.length, nb = Array.from({length: n}, () => new Set());
  for (const [a,b,c] of F) { nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  const neighbours = nb.map(s => [...s]);
  const lat = V.map(p => Math.asin(p[2])), lon = V.map(p => Math.atan2(p[1], p[0]));
  return { n, pos: V, faces: F, neighbours, lat, lon };
}
function norm(p) { const l = Math.hypot(p[0], p[1], p[2]); return [p[0]/l, p[1]/l, p[2]/l]; }
module.exports = { icosphere, norm };
if (require.main === module) {
  let ok = 0, bad = 0; const chk = (c, m) => c ? ok++ : (bad++, console.log('FAIL', m));
  for (const L of [0, 1, 3, 5]) {
    const s = icosphere(L), E = s.faces.length * 3 / 2;
    chk(s.n === 10 * 4 ** L + 2, 'vertex count L' + L);
    chk(s.n - E + s.faces.length === 2, 'Euler L' + L);
    const deg = s.neighbours.map(x => x.length);
    chk(deg.filter(d => d === 5).length === 12 && deg.every(d => d === 5 || d === 6), 'degrees L' + L);
    chk(s.pos.every(p => Math.abs(Math.hypot(...p) - 1) < 1e-9), 'unit L' + L);
  }
  console.log(ok + ' ok, ' + bad + ' fail');
}

};
defs["plates"]=function(module,exports,require){var __dirname=".";
// Step 1b + 2a: cell areas, nearest-cell lookup, random plates by flood-fill.
'use strict';
const { icosphere } = require('./sphere');
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function triArea(a, b, c) { // spherical excess (L'Huilier via vectors)
  const dot = (p, q) => p[0]*q[0] + p[1]*q[1] + p[2]*q[2];
  const cr = [b[1]*c[2]-b[2]*c[1], b[2]*c[0]-b[0]*c[2], b[0]*c[1]-b[1]*c[0]];
  return 2 * Math.atan2(Math.abs(dot(a, cr)), 1 + dot(a, b) + dot(b, c) + dot(c, a));
}
function cellAreas(s) { const A = new Float64Array(s.n); for (const [a,b,c] of s.faces) { const t = triArea(s.pos[a], s.pos[b], s.pos[c]) / 3; A[a] += t; A[b] += t; A[c] += t; } return A; }
// Plates: weighted random flood-fill from N seeds (each plate grows at its own rate -> varied sizes).
function makePlates(s, N, seed) {
  const r = rng(seed), plate = new Int32Array(s.n).fill(-1), front = [], rate = [];
  for (let p = 0; p < N; p++) { let c; do c = Math.floor(r() * s.n); while (plate[c] >= 0); plate[c] = p; front.push([c, p]); rate.push(0.3 + r()); }
  while (front.length) { // pick a frontier entry, biased by plate rate
    let k = Math.floor(r() * front.length); if (r() > rate[front[k][1]] / 1.3) k = Math.floor(r() * front.length);
    const [c, p] = front[k]; const free = s.neighbours[c].filter(m => plate[m] < 0);
    if (!free.length) { front[k] = front[front.length - 1]; front.pop(); continue; }
    const m = free[Math.floor(r() * free.length)]; plate[m] = p; front.push([m, p]);
  }
  const plates = []; for (let p = 0; p < N; p++) { // Euler pole (random unit vector) + angular speed (rad / Myr)
    const z = 2 * r() - 1, th = 2 * Math.PI * r(), q = Math.sqrt(1 - z * z);
    plates.push({ pole: [q * Math.cos(th), q * Math.sin(th), z], omega: (0.2 + 0.8 * r()) * 0.004 * (r() < 0.5 ? -1 : 1), continental: r() < 0.4 });
  }
  return { plate, plates };
}
module.exports = { cellAreas, makePlates, rng, triArea };
if (require.main === module) {
  let ok = 0, bad = 0; const chk = (c, m) => c ? ok++ : (bad++, console.log('FAIL', m));
  const s = icosphere(5), A = cellAreas(s), tot = A.reduce((a, b) => a + b, 0);
  chk(Math.abs(tot - 4 * Math.PI) < 1e-6, 'areas sum to 4pi: ' + tot);
  const mx = Math.max(...A), mn = Math.min(...A); console.log('cells', s.n, 'area max/min', (mx / mn).toFixed(2));
  chk(mx / mn < 2, 'area ratio');
  const { plate, plates } = makePlates(s, 12, 7);
  chk(plate.every(p => p >= 0 && p < 12), 'all assigned');
  // each plate connected
  for (let p = 0; p < 12; p++) { const cells = []; plate.forEach((q, i) => q === p && cells.push(i)); const seen = new Set([cells[0]]), st = [cells[0]];
    while (st.length) { const c = st.pop(); for (const m of s.neighbours[c]) if (plate[m] === p && !seen.has(m)) { seen.add(m); st.push(m); } }
    chk(seen.size === cells.length, 'plate ' + p + ' connected'); }
  const share = plates.map((_, p) => { let a = 0; plate.forEach((q, i) => { if (q === p) a += A[i]; }); return (a / tot * 100).toFixed(1); });
  console.log('plate area %', share.join(' '));
  console.log(ok + ' ok, ' + bad + ' fail');
  // equirectangular dump for eyeballing: nearest cell per pixel via lat/lon bucket search
  const W = 360, H = 180, img = new Uint8Array(W * H * 3), pal = p => [(p * 97) % 200 + 40, (p * 57) % 200 + 40, (p * 151) % 200 + 40];
  let c = 0; const dist = (i, v) => { const q = s.pos[i]; return -(q[0]*v[0] + q[1]*v[1] + q[2]*v[2]); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const la = Math.PI / 2 - (y + 0.5) / H * Math.PI, lo = -Math.PI + (x + 0.5) / W * 2 * Math.PI, v = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
    for (;;) { let best = c, bd = dist(c, v); for (const m of s.neighbours[c]) { const d = dist(m, v); if (d < bd) { bd = d; best = m; } } if (best === c) break; c = best; } // greedy walk = nearest on a Delaunay grid
    const col = pal(plate[c]), edge = s.neighbours[c].some(m => plate[m] !== plate[c]); const o = (y * W + x) * 3; for (let k = 0; k < 3; k++) img[o + k] = edge ? col[k] * 0.5 : col[k]; }
  require('fs').writeFileSync(__dirname + '/samples/plates.ppm', Buffer.concat([Buffer.from('P6 ' + W + ' ' + H + ' 255\n'), Buffer.from(img)]));
}

};
defs["world"]=function(module,exports,require){var __dirname=".";
// Step 2b + 3a: crust fields per cell, plate velocities, boundary classification.
'use strict';
const { icosphere } = require('./sphere');
const { cellAreas, makePlates, rng } = require('./plates');
const dot = (p, q) => p[0]*q[0] + p[1]*q[1] + p[2]*q[2];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const R = 6371; // km
function makeWorld({ level = 5, plates: N = 12, seed = 7, contFrac = 0.3 } = {}) {
  const s = icosphere(level), area = cellAreas(s), r = rng(seed * 7919 + 3), P = makePlates(s, N, seed);
  // merge tiny plates (<1 % of the surface) into the neighbour they share most border with
  const tot = 4 * Math.PI, pa = new Float64Array(N); P.plate.forEach((p, i) => pa[p] += area[i]);
  for (let p = 0; p < N; p++) if (pa[p] / tot < 0.01) { const cnt = {}; P.plate.forEach((q, i) => { if (q === p) for (const m of s.neighbours[i]) if (P.plate[m] !== p) cnt[P.plate[m]] = (cnt[P.plate[m]] || 0) + 1; });
    const to = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0]; P.plate.forEach((q, i) => { if (q === p) P.plate[i] = to; }); pa[to] += pa[p]; pa[p] = 0; }
  // continents: blobs grown from random seeds (independent of plates) until contFrac of the area is continental
  const cont = new Uint8Array(s.n), front = []; let ca = 0;
  for (let k = 0; k < 6; k++) { const c = Math.floor(r() * s.n); cont[c] = 1; ca += area[c]; front.push(c); }
  while (ca / tot < contFrac && front.length) { const k = Math.floor(r() * front.length), c = front[k], free = s.neighbours[c].filter(m => !cont[m]);
    if (!free.length) { front[k] = front[front.length - 1]; front.pop(); continue; } const m = free[Math.floor(r() * free.length)]; cont[m] = 1; ca += area[m]; front.push(m); }
  const thick = new Float32Array(s.n), age = new Float32Array(s.n), elev = new Float32Array(s.n);
  for (let i = 0; i < s.n; i++) { thick[i] = cont[i] ? 35 + 5 * r() : 7; age[i] = cont[i] ? 1000 + 1000 * r() : 100 * r(); }
  const w = { s, area, plate: P.plate, plates: P.plates, cont, thick, age, elev, time: 0 };
  isostasy(w); return w;
}
// Airy isostasy, crude: continents ride high, oceanic floor deepens with age (half-space cooling ~ sqrt(age)).
// Continents: saturating (thick roots spread anyway, Tibet ~70 km -> ~4.5 km); ocean: sqrt(age) cooling, flattening after ~100 Myr (~-6 km).
function isostasy(w) { for (let i = 0; i < w.s.n; i++) w.elev[i] = w.cont[i] ? 0.4 + 6 * Math.tanh((w.thick[i] - 35) / 45) : Math.min(-0.05, -2.6 - 0.33 * Math.sqrt(Math.min(w.age[i], 100)) + 0.7 * Math.max(0, w.thick[i] - 7)); } // ocean: sediment (thick > 7) shallows the floor, never above sea
// velocity of cell i in km/Myr (tangent vector): omega * (pole x p) * R
function velocity(w, i) { const pl = w.plates[w.plate[i]], v = cross(pl.pole, w.s.pos[i]); return [v[0] * pl.omega * R, v[1] * pl.omega * R, v[2] * pl.omega * R]; }
// For each boundary edge (i,j on different plates): normal speed > 0 = pulling apart (divergent), < 0 = converging.
function boundaries(w, thr = 0.3) {
  const out = []; const s = w.s;
  for (let i = 0; i < s.n; i++) for (const j of s.neighbours[i]) if (j > i && w.plate[i] !== w.plate[j]) {
    const vi = velocity(w, i), vj = velocity(w, j), d = [s.pos[j][0]-s.pos[i][0], s.pos[j][1]-s.pos[i][1], s.pos[j][2]-s.pos[i][2]], L = Math.hypot(...d), n = d.map(x => x / L);
    const rel = [vj[0]-vi[0], vj[1]-vi[1], vj[2]-vi[2]], vn = dot(rel, n), vt = Math.hypot(rel[0]-vn*n[0], rel[1]-vn*n[1], rel[2]-vn*n[2]);
    const type = Math.abs(vn) < thr * vt ? 'transform' : vn > 0 ? 'divergent' : 'convergent';
    out.push({ i, j, vn, vt, type });
  }
  return out;
}
module.exports = { makeWorld, isostasy, velocity, boundaries, dot, cross, R };
if (require.main === module) {
  let ok = 0, bad = 0; const chk = (c, m) => c ? ok++ : (bad++, console.log('FAIL', m));
  const w = makeWorld(), n = w.s.n, used = new Set(w.plate);
  let ca = 0; for (let i = 0; i < n; i++) if (w.cont[i]) ca += w.area[i];
  console.log('plates after merge', used.size, 'continental %', (ca / 4 / Math.PI * 100).toFixed(1));
  chk(used.size >= 6, 'enough plates'); chk(Math.abs(ca / 4 / Math.PI - 0.3) < 0.02, 'cont frac');
  // velocity is tangent and plate speeds are plausible (cm/yr = 10 km/Myr ... here km/Myr)
  let maxv = 0, tang = true; for (let i = 0; i < n; i++) { const v = velocity(w, i); if (Math.abs(dot(v, w.s.pos[i])) > 1e-6) tang = false; maxv = Math.max(maxv, Math.hypot(...v)); }
  chk(tang, 'tangent'); console.log('max speed km/Myr', maxv.toFixed(1), '(= mm/yr)'); chk(maxv > 5 && maxv < 40, 'speed range');
  const B = boundaries(w), cnt = {}; B.forEach(b => cnt[b.type] = (cnt[b.type] || 0) + 1); console.log('boundary edges', B.length, JSON.stringify(cnt));
  chk(cnt.convergent > 0 && cnt.divergent > 0, 'both kinds');
  // land fraction by elevation
  let land = 0; for (let i = 0; i < n; i++) if (w.elev[i] > 0) land += w.area[i]; console.log('land % (elev>0)', (land / 4 / Math.PI * 100).toFixed(1));
  console.log(ok + ' ok, ' + bad + ' fail');
  // render: elevation colours + boundary colours (red convergent, cyan divergent, yellow transform)
  const W = 360, H = 180, img = new Uint8Array(W * H * 3), bt = new Map(); B.forEach(b => { bt.set(b.i, b.type); bt.set(b.j, b.type); });
  const C = { convergent: [230, 40, 40], divergent: [40, 220, 230], transform: [240, 220, 60] }; let c = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const la = Math.PI / 2 - (y + 0.5) / H * Math.PI, lo = -Math.PI + (x + 0.5) / W * 2 * Math.PI, v = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
    for (;;) { let best = c, bd = -dot(w.s.pos[c], v); for (const m of w.s.neighbours[c]) { const d = -dot(w.s.pos[m], v); if (d < bd) { bd = d; best = m; } } if (best === c) break; c = best; }
    const e = w.elev[c], col = bt.has(c) ? C[bt.get(c)] : e > 0 ? [90 + e * 60, 140, 70] : [20, 50 + 20 * (e + 7), 110 + 15 * (e + 7)];
    const o = (y * W + x) * 3; for (let k = 0; k < 3; k++) img[o + k] = Math.max(0, Math.min(255, col[k])); }
  require('fs').writeFileSync(__dirname + '/samples/world.ppm', Buffer.concat([Buffer.from('P6 ' + W + ' ' + H + ' 255\n'), Buffer.from(img)]));
}

};
defs["motion"]=function(module,exports,require){var __dirname=".";
// Step 3b: plate motion by semi-Lagrangian advection on the geodesic grid.
// For every cell i and every plate p: where was the material now at i, if it rode plate p? (rotate back by -omega*dt)
// If the nearest cell there belonged to p, plate p "covers" i. 0 covers = rift gap -> new ocean crust,
// 1 = plain copy, >1 = overlap -> continent beats ocean, younger ocean beats older (older subducts),
// continent+continent = collision -> crust thickens.
'use strict';
const { makeWorld, isostasy, dot, cross } = require('./world');
function rotate(p, k, a) { // Rodrigues, k unit axis
  const c = Math.cos(a), s = Math.sin(a), kx = cross(k, p), kd = dot(k, p);
  return [p[0]*c + kx[0]*s + k[0]*kd*(1-c), p[1]*c + kx[1]*s + k[1]*kd*(1-c), p[2]*c + kx[2]*s + k[2]*kd*(1-c)];
}
function nearest(s, start, v) { let c = start; for (;;) { let best = c, bd = -dot(s.pos[c], v); for (const m of s.neighbours[c]) { const d = -dot(s.pos[m], v); if (d < bd) { bd = d; best = m; } } if (best === c) return c; c = best; } }
// Small steps would snap back to the same cell, so motion is measured from a reference snapshot (w.ref)
// and the reference is renewed once the fastest plate has moved ~1.5 cells since it.
function step(w, dt = 5) {
  const s = w.s, n = s.n;
  if (!w.ref || w.sinceRef * w.maxSpeed > 1.5 * w.spacing) { if (w.ref) { spill(w); if (w.onRenew) w.onRenew(w); } w.ref = { plate: w.plate, cont: w.cont, thick: w.thick, age: w.age }; w.sinceRef = 0; w.refRebases = (w.refRebases || 0) + 1; }
  if (!w.spacing) { w.spacing = Math.sqrt(4 * Math.PI / n) * 6371; w.maxSpeed = Math.max(...w.plates.map(p => Math.abs(p.omega))) * 6371; }
  w.sinceRef += dt; const T = w.sinceRef, F = w.ref, prevEv = w.events || new Uint8Array(n);
  const plate = new Int32Array(n), cont = new Uint8Array(n), thick = new Float32Array(n), age = new Float32Array(n);
  const stats = { gap: 0, copy: 0, subduct: 0, collide: 0, contLost: 0, riftCont: 0 }; w.events = new Uint8Array(n); // 1 rift, 2 subduction (overriding side), 3 collision
  const live = [...new Set(F.plate)];
  for (let i = 0; i < n; i++) {
    const cand = [];
    for (const p of live) { const pl = w.plates[p], src = rotate(s.pos[i], pl.pole, -pl.omega * T), j = nearest(s, i, src); if (F.plate[j] === p) cand.push(j); }
    if (!cand.length) { // rift: new ocean floor, joins the plate of the old occupant (it is moving away from the ridge either way)
      plate[i] = -1; cont[i] = 0; thick[i] = 7; age[i] = prevEv[i] === 1 ? w.age[i] + dt : 0; w.events[i] = 1; stats.gap++; continue; }
    let win = cand[0];
    if (cand.length > 1) {
      const conts = cand.filter(j => F.cont[j]);
      if (conts.length >= 2) { win = conts.reduce((a, b) => F.thick[a] >= F.thick[b] ? a : b); let add = 0; for (const j of conts) if (j !== win) add += F.thick[j]; thick[i] = Math.min(140, F.thick[win] + add * 0.8); stats.contLost += conts.length - 1; w.events[i] = 3; stats.collide++; }
      else if (conts.length === 1) { win = conts[0]; w.events[i] = 2; stats.subduct++; }
      else { win = cand.reduce((a, b) => F.age[a] <= F.age[b] ? a : b); w.events[i] = 2; stats.subduct++; }
    } else stats.copy++;
    plate[i] = F.plate[win]; cont[i] = F.cont[win]; age[i] = F.age[win] + T; if (!thick[i]) thick[i] = F.thick[win];
  }
  // rift cells join the majority plate of their already-assigned neighbours (grows inward from both ridge flanks)
  for (let pass = 0, left = 1; left && pass < 50; pass++) { left = 0; const upd = [];
    for (let i = 0; i < n; i++) if (plate[i] < 0) { const c = {}; let best = -1, bc = 0; for (const m of s.neighbours[i]) if (plate[m] >= 0) { c[plate[m]] = (c[plate[m]] || 0) + 1; if (c[plate[m]] > bc) { bc = c[plate[m]]; best = plate[m]; } } if (best >= 0) upd.push([i, best]); else left++; }
    for (const [i, p] of upd) plate[i] = p; }
  // continental rift: a gap cell whose ridge flanks are mostly continental stays stretched continental crust (passive margin, 25 km)
  for (let i = 0; i < n; i++) if (w.events[i] === 1 && age[i] === 0) { let c = 0, k = 0; for (const m of s.neighbours[i]) if (w.events[m] !== 1) { k++; if (cont[m]) c++; } if (k && c / k > 0.5) { cont[i] = 1; thick[i] = 25; age[i] = 0; stats.riftCont++; } }
  // despeckle: a cell with at most one neighbour on its own plate takes the majority plate around it (label only)
  let fixed = 0; for (let i = 0; i < n; i++) { let same = 0; const c = {}; let best = plate[i], bc = 0; for (const m of s.neighbours[i]) { if (plate[m] === plate[i]) same++; c[plate[m]] = (c[plate[m]] || 0) + 1; if (c[plate[m]] > bc) { bc = c[plate[m]]; best = plate[m]; } } if (same <= 1 && best !== plate[i]) { plate[i] = best; fixed++; } }
  stats.despeckled = fixed;
  w.plate = plate; w.cont = cont; w.thick = thick; w.age = age; w.time += dt; isostasy(w); return stats;
}
// Lateral spreading of over-thick crust (plateau collapse): crust above MAXT flows to thinner neighbours,
// area-weighted so volume is conserved; oceanic cells that receive enough become continental (accretion).
// Runs only at a reference renewal, because between renewals step() recomputes everything from w.ref.
const MAXT = 60;
function spill(w, passes = 12) {
  const s = w.s, A = w.area;
  for (let p = 0; p < passes; p++) { let moved = 0;
    for (let i = 0; i < s.n; i++) if (w.cont[i] && w.thick[i] > MAXT) {
      const lower = s.neighbours[i].filter(m => w.thick[m] < w.thick[i] - 2); if (!lower.length) continue;
      const vol = (w.thick[i] - MAXT) * A[i] * 0.5, share = vol / lower.length; w.thick[i] -= vol / A[i]; moved += vol;
      for (const m of lower) { if (!w.cont[m]) { w.cont[m] = 1; w.age[m] = 0; } w.thick[m] += share / A[m]; } }
    if (!moved) break; }
  w.spills = (w.spills || 0) + 1;
}
module.exports = { step, rotate, nearest, spill };
if (require.main === module) {
  const w = makeWorld(), A = w.area, frac = (arr, f) => { let a = 0; for (let i = 0; i < w.s.n; i++) if (f(arr[i], i)) a += A[i]; return (a / 4 / Math.PI * 100).toFixed(1); };
  const t0 = Date.now(); console.log('t=0 cont%', frac(w.cont, x => x));
  for (let k = 1; k <= 30; k++) { const st = step(w, 10); if (k % 5 === 0) {
    const sizes = {}; w.plate.forEach(p => sizes[p] = (sizes[p] || 0) + 1);
    console.log('t=' + w.time + ' Myr', JSON.stringify(st), 'cont%', frac(w.cont, x => x), 'ocean<20Myr%', frac(w.age, (a, i) => !w.cont[i] && a < 20), 'maxThick', Math.max(...w.thick).toFixed(0), 'plates', Object.keys(sizes).length); } }
  console.log('ms', Date.now() - t0);
  // render final
  const { boundaries } = require('./world'); const B = boundaries(w), bt = new Set(); B.forEach(b => { bt.add(b.i); bt.add(b.j); });
  const W = 360, H = 180, img = new Uint8Array(W * H * 3); let c = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const la = Math.PI / 2 - (y + 0.5) / H * Math.PI, lo = -Math.PI + (x + 0.5) / W * 2 * Math.PI, v = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
    c = nearest(w.s, c, v); const e = w.elev[c];
    const col = bt.has(c) ? [200, 200, 200] : w.events[c] === 3 ? [150, 70, 40] : e > 0 ? [90 + e * 40, 140, 70] : w.age[c] < 15 ? [70, 120, 200] : [20, 50 + 20 * (e + 7), 110 + 15 * (e + 7)];
    const o = (y * W + x) * 3; for (let k = 0; k < 3; k++) img[o + k] = Math.max(0, Math.min(255, col[k])); }
  require('fs').writeFileSync(__dirname + '/samples/motion.ppm', Buffer.concat([Buffer.from('P6 ' + W + ' ' + H + ' 255\n'), Buffer.from(img)]));
}

};
defs["relief"]=function(module,exports,require){var __dirname=".";
// Step 4a: tectonic relief on top of isostasy. Convergent boundaries get a trench on the subducting side
// and a volcanic arc on the overriding side (1-2 cells inland); mid-ocean ridges come from age (isostasy),
// collision belts from crust thickness (isostasy + spill). Boundary-based, so it works for any snapshot.
'use strict';
const { isostasy, boundaries } = require('./world');
const TRENCH = -9, ARC_CONT = 1.6, ARC_OCEAN = 2.4;
function relief(w) {
  isostasy(w); const s = w.s, n = s.n, B = boundaries(w);
  const trench = new Uint8Array(n), arcSeed = [], kind = new Uint8Array(n); // kind: 1 trench, 2 arc, 3 collision boundary
  for (const b of B) { if (b.type !== 'convergent') continue;
    const ci = w.cont[b.i], cj = w.cont[b.j]; if (ci && cj) { kind[b.i] = kind[b.j] = 3; continue; }
    let down, up; // down = subducting (oceanic; older if both oceanic), up = overriding
    if (ci !== cj) { down = ci ? b.j : b.i; up = ci ? b.i : b.j; } else { down = w.age[b.i] >= w.age[b.j] ? b.i : b.j; up = down === b.i ? b.j : b.i; }
    trench[down] = 1; arcSeed.push(up); }
  let nT = 0, nA = 0;
  for (let i = 0; i < n; i++) if (trench[i]) { w.elev[i] = Math.min(w.elev[i], TRENCH - 0.3 * Math.min(w.age[i], 100) / 100 * 3); kind[i] = 1; nT++; }
  // arc: cells of the overriding plate at graph distance 1..2 from the boundary cell, strongest at 1
  const dist = new Int8Array(n).fill(-1), q = [];
  for (const c of arcSeed) if (dist[c] < 0) { dist[c] = 0; q.push(c); }
  for (let h = 0; h < q.length; h++) { const c = q[h]; if (dist[c] >= 2) continue; for (const m of s.neighbours[c]) if (dist[m] < 0 && w.plate[m] === w.plate[c] && !trench[m]) { dist[m] = dist[c] + 1; q.push(m); } }
  for (let i = 0; i < n; i++) if (dist[i] >= 1 && !trench[i]) { const f = dist[i] === 1 ? 1 : 0.5, add = (w.cont[i] ? ARC_CONT : ARC_OCEAN) * f;
    w.elev[i] = w.cont[i] ? w.elev[i] + add : Math.max(w.elev[i] + add * 1.6, -0.5 + add * 0.4); if (kind[i] !== 3) kind[i] = 2; nA++; }
  w.kind = kind; return { trench: nT, arc: nA };
}
// colour ramp: deep blue trench -> blue ocean -> light shelf; green lowland -> brown -> white peaks
function colour(e) {
  if (e < 0) { const t = Math.max(0, Math.min(1, (e + 11) / 11)); return t < 0.55 ? [10 + 20 * t, 15 + 60 * t, 60 + 110 * t] : [25 + 90 * (t - 0.55) / 0.45, 50 + 120 * (t - 0.55) / 0.45, 140 + 80 * (t - 0.55) / 0.45]; }
  const t = Math.min(1, e / 6); if (t < 0.25) return [70 + 120 * t, 140 + 60 * t, 70]; if (t < 0.6) return [100 + 150 * (t - 0.25), 155 - 120 * (t - 0.25), 60]; return [150 + 260 * (t - 0.6), 115 + 330 * (t - 0.6), 80 + 400 * (t - 0.6)];
}
function render(w, W = 360, H = 180) {
  const { nearest } = require('./motion'); const img = new Uint8Array(W * H * 3); let c = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const la = Math.PI / 2 - (y + 0.5) / H * Math.PI, lo = -Math.PI + (x + 0.5) / W * 2 * Math.PI;
    c = nearest(w.s, c, [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]); const col = colour(w.elev[c]);
    const o = (y * W + x) * 3; for (let k = 0; k < 3; k++) img[o + k] = Math.max(0, Math.min(255, col[k])); }
  return Buffer.concat([Buffer.from('P6 ' + W + ' ' + H + ' 255\n'), Buffer.from(img)]);
}
module.exports = { relief, render, colour };
if (require.main === module) {
  const { makeWorld } = require('./world'), { step } = require('./motion'), fs = require('fs');
  const seed = +(process.argv[2] || 7), frames = +(process.argv[3] || 30), dir = __dirname + '/samples/frames'; fs.mkdirSync(dir, { recursive: true });
  const w = makeWorld({ seed }); const H = require('./hotspots'); H.makeHotspots(w); const Er = require('./erosion'), { isostasy } = require('./world'); w.onRenew = Er.surface; const t0 = Date.now();
  for (let k = 0; k <= frames; k++) { if (k) step(w, 10); H.eruptHotspots(w); const r = relief(w); Object.assign(r, H.applyHotspots(w));
    let land = 0, deep = 0; for (let i = 0; i < w.s.n; i++) { if (w.elev[i] > 0) land += w.area[i]; if (w.elev[i] < -7) deep += w.area[i]; }
    if (k % 10 === 0) console.log('t=' + w.time, JSON.stringify(r), 'land%', (land / 4 / Math.PI * 100).toFixed(1), 'deep%', (deep / 4 / Math.PI * 100).toFixed(1), 'max', Math.max(...w.elev).toFixed(1), 'min', Math.min(...w.elev).toFixed(1));
    fs.writeFileSync(dir + '/f' + String(k).padStart(3, '0') + '.ppm', render(w)); }
  console.log('ms', Date.now() - t0);
}

};
defs["erosion"]=function(module,exports,require){var __dirname=".";
// Step 5a: rivers + stream-power erosion on land. Priority-flood fills pits (lakes drain over their lowest rim),
// each land cell drains to its lowest filled neighbour, drainage area accumulates downstream,
// erosion E = K * sqrt(A) * slope (+ a little hillslope creep) removes crust THICKNESS, so isostasy rebounds the
// surface (eroding 1 km lowers it only ~0.13 km at normal crust). Eroded volume is dumped at the river mouth:
// sediment spreads over a 2-ring shelf and shallows it (no conversion to continent).
'use strict';
const R = 6371, K = 0.1, CREEP = 0.004, SPACING = Math.sqrt(4 * Math.PI / 10242) * R;
function drainage(w) {
  const s = w.s, n = s.n, E = w.elev, fill = new Float32Array(n), rec = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  // binary heap priority flood from all ocean cells
  const hk = [], hv = []; const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = (i - 1) >> 1; if (hk[p] <= hk[i]) break; [hk[p], hk[i]] = [hk[i], hk[p]]; [hv[p], hv[i]] = [hv[i], hv[p]]; i = p; } };
  const pop = () => { const v = hv[0], lk = hk.pop(), lv = hv.pop(); if (hk.length) { hk[0] = lk; hv[0] = lv; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hk.length && hk[l] < hk[m]) m = l; if (r < hk.length && hk[r] < hk[m]) m = r; if (m === i) break; [hk[m], hk[i]] = [hk[i], hk[m]]; [hv[m], hv[i]] = [hv[i], hv[m]]; i = m; } } return v; };
  for (let i = 0; i < n; i++) if (E[i] <= 0) { fill[i] = E[i]; done[i] = 1; push(E[i], i); }
  const order = []; // land cells in processing order (upstream after downstream)
  while (hk.length) { const c = pop(); for (const m of s.neighbours[c]) if (!done[m]) { done[m] = 1; fill[m] = Math.max(E[m], fill[c] + 1e-4); rec[m] = c; order.push(m); push(fill[m], m); } }
  const A = new Float64Array(n), rw = w.rain && w.rainMean ? i => Math.max(0.05, w.rain[i] / w.rainMean) : () => 1; // A = discharge: area x relative rain (step 6c)
  for (let i = 0; i < n; i++) A[i] = E[i] > 0 ? w.area[i] * R * R * rw(i) : 0;
  for (let k = order.length - 1; k >= 0; k--) { const c = order[k]; if (rec[c] >= 0) A[rec[c]] += A[c]; }
  return { fill, rec, A, order };
}
// spread sediment volume v over the mouth cell and ocean cells up to 2 rings out (weights 1, .5, .25);
// ocean cells shallow by 0.7 x sediment thickness (isostasy) up to -0.05 km. Returns cells filled to sea level.
function shelf(w, m, v) {
  const s = w.s, cells = [m], ring = new Map([[m, 0]]);
  for (let h = 0; h < cells.length; h++) { const c = cells[h]; if (ring.get(c) >= 2) continue; for (const q of s.neighbours[c]) if (!ring.has(q) && !w.cont[q]) { ring.set(q, ring.get(c) + 1); cells.push(q); } }
  const wt = c => [1, 0.5, 0.25][ring.get(c)] * w.area[c]; let tot = 0; for (const c of cells) tot += wt(c); let conv = 0;
  for (const c of cells) { w.thick[c] += v * wt(c) / tot / w.area[c]; if (w.cont[c]) continue;
    const floor = -2.6 - 0.33 * Math.sqrt(Math.min(w.age[c], 100)); if (floor + 0.7 * (w.thick[c] - 7) >= 0) conv++; } // filled to sea level: stays a shelf (sediment on ocean crust is not continental crust; converting inflated volume +17 %)
  return conv;
}
function erode(w, dt) {
  if (!(dt > 0)) return null; const s = w.s, D = drainage(w); let vol = 0, maxE = 0, delta = 0;
  for (const c of D.order) { const r = D.rec[c]; if (r < 0 || !w.cont[c]) continue;
    const slope = Math.max(0, w.elev[c] - D.fill[r]) / SPACING, rate = K * Math.sqrt(D.A[c]) * slope + CREEP * Math.max(0, w.elev[c]);
    const maxCut = Math.max(0, w.elev[c] - Math.max(0, w.elev[r])) / 0.13; // don't cut below the receiver
    const cut = Math.min(rate * dt, maxCut, Math.max(0, w.thick[c] - 20)); if (cut <= 0) continue;
    w.thick[c] -= cut; const v = cut * w.area[c]; vol += v; if (cut / dt > maxE) maxE = cut / dt;
    let m = c; while (D.rec[m] >= 0 && w.elev[m] > 0) m = D.rec[m]; // river mouth (first ocean cell)
    delta += shelf(w, m, v); }
  w.rivers = D.A; return { vol, maxRate: maxE, delta };
}
// Step 5c: crust growth at subduction zones. Arc magmatism thickens the overriding cell at each ocean-subducting
// convergent edge (G km/Myr; an oceanic arc turns continental once 20 km thick), and sediment on the subducting
// cell (thick above 7 km) is scraped off onto the overriding cell (accretionary wedge).
function grow(w, dt, G = 0.1) {
  if (!(dt > 0)) return null; const { boundaries } = require('./world'); let magma = 0, scraped = 0, newCont = 0; const seen = new Set();
  for (const b of boundaries(w)) { if (b.type !== 'convergent') continue; const ci = w.cont[b.i], cj = w.cont[b.j]; if (ci && cj) continue;
    let down, up; if (ci !== cj) { down = ci ? b.j : b.i; up = ci ? b.i : b.j; } else { down = w.age[b.i] >= w.age[b.j] ? b.i : b.j; up = down === b.i ? b.j : b.i; }
    if (w.thick[down] > 7 && !w.cont[down]) { const v = (w.thick[down] - 7) * w.area[down]; w.thick[down] = 7; w.thick[up] += v / w.area[up]; scraped += v; }
    if (seen.has(up)) continue; seen.add(up); const add = G * dt; w.thick[up] += add; magma += add * w.area[up];
    if (!w.cont[up] && w.thick[up] >= 20) { w.cont[up] = 1; w.age[up] = 0; newCont++; } }
  return { magma, scraped, newCont };
}
// everything that reshapes the surface between plate-motion renewals
function surface(w) { const dt = w.time - (w.lastSurface || 0); w.lastSurface = w.time; if (w.useClimate !== false) { require('./climate').climate(w); let a = 0, r = 0; for (let i = 0; i < w.s.n; i++) if (w.elev[i] > 0) { a += w.area[i]; r += w.area[i] * w.rain[i]; } w.rainMean = r / a; } const e = erode(w, dt), g = grow(w, dt); require('./world').isostasy(w); return { e, g }; }
module.exports = { drainage, erode, grow, surface };

};
defs["climate"]=function(module,exports,require){var __dirname=".";
// Step 6a: climate on a snapshot. Temperature from latitude + lapse rate; prevailing winds by latitude band
// (trades blow from the east toward the equator, westerlies 30-60°, polar easterlies); moisture picked up over
// warm ocean is carried downwind, rains out slowly over land and fast on upslopes (rain shadows behind mountains);
// a latitude factor adds the wet ITCZ and the dry subtropical highs. Rain 0..~2 (relative), biomes Whittaker-style.
'use strict';
let RECYC = 0.4, BLUR = 2;
const { dot, cross } = require('./world');
function wind(p) { // unit tangent wind at position p (z = north axis)
  const lat = Math.asin(p[2]), a = Math.abs(lat) * 180 / Math.PI, ns = Math.sign(lat) || 1;
  const east = (() => { const e = cross([0, 0, 1], p), l = Math.hypot(...e) || 1; return e.map(x => x / l); })(), north = cross(p, east);
  let u, v; // u east component, v north component
  if (a < 30) { u = -1; v = -0.5 * ns; } else if (a < 60) { u = 1; v = 0.3 * ns; } else { u = -1; v = -0.3 * ns; }
  const w = [u * east[0] + v * north[0], u * east[1] + v * north[1], u * east[2] + v * north[2]], l = Math.hypot(...w); return w.map(x => x / l);
}
function climate(w, { passes = 80 } = {}) {
  const s = w.s, n = s.n, T = new Float32Array(n), rain = new Float32Array(n), up = new Int32Array(n), latF = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = s.pos[i], a = Math.abs(Math.asin(p[2])) * 180 / Math.PI;
    T[i] = 30 + (w.dT || 0) - 48 * Math.pow(a / 90, 1.6) - 6.5 * Math.max(0, w.elev[i]);
    latF[i] = 0.55 + 0.9 * Math.exp(-((a / 10) ** 2)) - 0.35 * Math.exp(-(((a - 27) / 9) ** 2)) + 0.25 * Math.exp(-(((a - 55) / 12) ** 2));
    const wd = wind(p); let best = i, bd = 1e9; // upwind neighbour = most opposite to the wind
    for (const m of s.neighbours[i]) { const d = s.pos[m].map((x, k) => x - p[k]), l = Math.hypot(...d), c = dot(d, wd) / l; if (c < bd) { bd = c; best = m; } } up[i] = best; }
  let m = new Float32Array(n);
  for (let it = 0; it < passes; it++) { const nm = new Float32Array(n);
    for (let i = 0; i < n; i++) { if (w.elev[i] <= 0) { nm[i] = Math.max(0.05, Math.min(1, (T[i] + 5) / 30)); continue; }
      let avg = 0; for (const q of s.neighbours[i]) avg += m[q]; avg /= s.neighbours[i].length;
      const inflow = 0.75 * m[up[i]] + 0.25 * avg, rise = Math.max(0, w.elev[i] - Math.max(0, w.elev[up[i]])), r = Math.min(0.85, 0.07 + 0.35 * rise);
      nm[i] = inflow * (1 - r * (1 - RECYC * Math.max(0, Math.min(1, (T[i] + 2) / 12))));  /* evapotranspiration hands part of the rain back */ if (it === passes - 1) rain[i] = latF[i] * inflow * (0.9 + 3 * rise); }
    m = nm; }
  for (let i = 0; i < n; i++) if (w.elev[i] <= 0) rain[i] = m[i] * latF[i];
  for (let b = 0; b < BLUR; b++) { const c = Float32Array.from(rain); for (let i = 0; i < n; i++) if (w.elev[i] > 0) { let sum = 2 * c[i], k = 2; for (const q of s.neighbours[i]) if (w.elev[q] > 0) { sum += c[q]; k++; } rain[i] = sum / k; } } // smooth single-cell speckle
  const biome = new Uint8Array(n); for (let i = 0; i < n; i++) biome[i] = w.elev[i] <= 0 ? (T[i] < -2 ? 1 : 0) : classify(T[i], rain[i]);
  w.T = T; w.rain = rain; w.biome = biome; return { T, rain, biome };
}
// 0 ocean 1 sea ice 2 ice cap 3 tundra 4 boreal forest 5 cold steppe 6 temperate forest 7 grassland 8 desert 9 savanna 10 rainforest 11 bare mountain
const NAMES = ['ocean', 'sea ice', 'ice cap', 'tundra', 'boreal forest', 'cold steppe', 'temperate forest', 'grassland', 'desert', 'savanna', 'rainforest', 'bare mountain'];
const COLS = [[25, 60, 140], [210, 225, 240], [245, 248, 255], [160, 170, 140], [45, 95, 70], [175, 170, 120], [60, 130, 60], [170, 190, 90], [225, 200, 140], [190, 175, 80], [20, 110, 40], [130, 120, 115]];
function classify(t, r) {
  if (t < -12) return 2; if (t < -3) return 3; if (t < 4) return r < 0.25 ? 5 : 4;
  if (t < 17) return r < 0.2 ? 8 : r < 0.45 ? 7 : 6; return r < 0.2 ? 8 : r < 0.65 ? 9 : 10;
}
module.exports = { set: (r, b) => { RECYC = r; BLUR = b; }, climate, wind, NAMES, COLS };
if (require.main === module) {
  const { makeWorld } = require('./world'), { step, nearest } = require('./motion'), { relief } = require('./relief'), Er = require('./erosion'), H = require('./hotspots'), fs = require('fs');
  const w = makeWorld({ seed: +(process.argv[2] || 7) }); H.makeHotspots(w); w.onRenew = Er.surface;
  for (let k = 1; k <= 30; k++) { step(w, 10); H.eruptHotspots(w); } relief(w); H.applyHotspots(w); const t0 = Date.now(); const C = climate(w); console.log('climate ms', Date.now() - t0);
  const cnt = {}; let la = 0; for (let i = 0; i < w.s.n; i++) if (w.elev[i] > 0) { cnt[NAMES[C.biome[i]]] = (cnt[NAMES[C.biome[i]]] || 0) + w.area[i]; la += w.area[i]; }
  console.log(Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + (v / la * 100).toFixed(0) + '%').join(', '));
  const W = 720, Hh = 360, img = new Uint8Array(W * Hh * 3); let c = 0;
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const lat = Math.PI / 2 - (y + 0.5) / Hh * Math.PI, lo = -Math.PI + (x + 0.5) / W * 2 * Math.PI;
    c = nearest(w.s, c, [Math.cos(lat) * Math.cos(lo), Math.cos(lat) * Math.sin(lo), Math.sin(lat)]); let col = COLS[C.biome[c]];
    if (C.biome[c] === 0) { const e = Math.max(-8, w.elev[c]); col = [20 + 3 * (8 + e), 45 + 12 * (8 + e), 110 + 14 * (8 + e)]; }
    const o = (y * W + x) * 3; for (let k = 0; k < 3; k++) img[o + k] = Math.max(0, Math.min(255, col[k])); }
  fs.writeFileSync(__dirname + '/samples/biomes.ppm', Buffer.concat([Buffer.from('P6 ' + W + ' ' + Hh + ' 255\n'), Buffer.from(img)]));
}

};
defs["hotspots"]=function(module,exports,require){var __dirname=".";
// Step 4b: hotspots. Fixed mantle plumes (do not move with plates) build volcanoes in the plate passing over them;
// each volcano rides its plate (constant Euler pole), cools and sinks: island -> atoll -> guyot, so chains are age-progressive
// (like Hawaii-Emperor). A volcano dies when the cell under it now belongs to another plate (subducted / overridden).
'use strict';
const { rng } = require('./plates');
const { rotate, nearest } = require('./motion');
function makeHotspots(w, { count = 7, seed = 11 } = {}) {
  const r = rng(seed * 104729 + 17), pts = [];
  for (let k = 0; k < count; k++) { const z = 2 * r() - 1, a = 2 * Math.PI * r(), q = Math.sqrt(1 - z * z); pts.push({ pos: [q * Math.cos(a), q * Math.sin(a), z], power: 0.6 + 0.8 * r() }); }
  w.hotspots = pts; w.volcanoes = []; w.lastErupt = -1e9; return pts;
}
// call after each motion step; erupts every 'every' Myr
function eruptHotspots(w, every = 5) {
  if (w.time - w.lastErupt < every) return; w.lastErupt = w.time; let c = 0;
  for (const h of w.hotspots) { c = nearest(w.s, c, h.pos); w.volcanoes.push({ plate: w.plate[c], birth: w.time, pos0: h.pos, power: h.power, cont: w.cont[c] }); }
}
function volcanoCell(w, v) { const pl = w.plates[v.plate]; return nearest(w.s, 0, rotate(v.pos0, pl.pole, pl.omega * (w.time - v.birth))); }
// add edifices to w.elev (after relief). ocean: summit = floor + 6.5*power km, sinking ~exp(-age/35) relative to sea level growth; continent: +1.2*power, eroding.
function applyHotspots(w) {
  const keep = [], E = Float32Array.from(w.elev); let alive = 0, islands = 0; // E = floor before edifices (no stacking)
  for (const v of w.volcanoes) { const c = volcanoCell(w, v); if (w.plate[c] !== v.plate) continue; keep.push(v); alive++;
    const age = w.time - v.birth, base = E[c];
    const top = w.cont[c] ? base + 1.2 * v.power * Math.exp(-age / 30) : base + Math.max(0, 6.5 * v.power * Math.exp(-age / 35) - 0.02 * age) + 2.2 * v.power * Math.exp(-age / 200);
    if (top > w.elev[c]) w.elev[c] = top; if (!w.cont[c] && top > 0) islands++; }
  w.volcanoes = keep; return { alive, islands };
}
module.exports = { makeHotspots, eruptHotspots, applyHotspots };

};
function makeWorld(seed){var W=req("world"),H=req("hotspots"),E=req("erosion");var w=W.makeWorld({seed:seed});H.makeHotspots(w);w.onRenew=E.surface;return w;}
function frame(w,dt,first){var H=req("hotspots");if(!first){req("motion").step(w,dt);H.eruptHotspots(w);}req("relief").relief(w);H.applyHotspots(w);req("climate").climate(w);return req("erosion").drainage(w);}
function hash(a){var b=new Uint8Array(new Float64Array(Array.from(a)).buffer),h=2166136261>>>0;for(var i=0;i<b.length;i++){h^=b[i];h=Math.imul(h,16777619)>>>0;}return h.toString(16);}
function now(){return typeof performance!=="undefined"?performance.now():Date.now();}
function run(seed,frames,dt){var T={},t=now(),w=makeWorld(seed);T.create=now()-t;t=now();frame(w,dt,true);T.frame0=now()-t;var fr=[];for(var k=1;k<=frames;k++){t=now();frame(w,dt,false);fr.push(now()-t);}
T.frames=fr;T.total=fr.reduce(function(a,b){return a+b;},0);return {T:T,hashElev:hash(w.elev),hashPlate:hash(w.plate),hashBiome:hash(w.biome),time:w.time,n:w.s.n};}
globalThis.Erdkruste={require:req,makeWorld:makeWorld,frame:frame,run:run,hash:hash};
if(typeof module!=="undefined")module.exports=globalThis.Erdkruste;})();
