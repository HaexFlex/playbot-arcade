'use strict';
// step 5b: puzzle logic "Build a corona yourself" (no DOM). Browser: window.HeeschPuzzle; Node: module.exports.
// Lattice maths mirrors ../polyforms.js (same cell coords [a,b,o], same symmetry matrices).
(function (root) {
  function matMul(A, B) { return [A[0]*B[0]+A[1]*B[2], A[0]*B[1]+A[1]*B[3], A[2]*B[0]+A[3]*B[2], A[2]*B[1]+A[3]*B[3]]; }
  function genGroup(rot, refl, k) { var out = [], R = [1, 0, 0, 1]; for (var i = 0; i < k; i++) { out.push(R); out.push(matMul(R, refl)); R = matMul(rot, R); } return out; }
  function ap(M, x, y) { return [M[0]*x + M[1]*y, M[2]*x + M[3]*y]; }
  var LAT = {
    square: { k: 4, syms: genGroup([0, -1, 1, 0], [1, 0, 0, -1], 4),
      nb: function (c) { var x = c[0], y = c[1]; return [[x+1, y, 0], [x, y+1, 0], [x-1, y, 0], [x, y-1, 0]]; },
      tf: function (M, c) { var p = ap(M, c[0], c[1]); return [p[0], p[1], 0]; },
      verts: function (c) { var x = c[0], y = c[1]; return [[x, y], [x+1, y], [x+1, y+1], [x, y+1]]; } },
    hex: { k: 6, syms: genGroup([0, -1, 1, 1], [0, 1, 1, 0], 6),
      nb: function (c) { var q = c[0], r = c[1]; return [[q+1, r, 0], [q, r+1, 0], [q-1, r+1, 0], [q-1, r, 0], [q, r-1, 0], [q+1, r-1, 0]]; },
      tf: function (M, c) { var p = ap(M, c[0], c[1]); return [p[0], p[1], 0]; },
      verts: function (c) { return [[2, -1], [1, 1], [-1, 2], [-2, 1], [-1, -1], [1, -2]].map(function (d) { return [3*c[0] + d[0], 3*c[1] + d[1]]; }); } },
    tri: { k: 6, syms: genGroup([0, -1, 1, 1], [0, 1, 1, 0], 6),
      nb: function (c) { var q = c[0], r = c[1]; return c[2] === 0 ? [[q, r-1, 1], [q-1, r, 1], [q, r, 1]] : [[q, r, 0], [q+1, r, 0], [q, r+1, 0]]; },
      tf: function (M, c) { var sx = 0, sy = 0; LAT.tri.verts(c).forEach(function (v) { var p = ap(M, v[0], v[1]); sx += p[0]; sy += p[1]; });
        var m = ((sx % 3) + 3) % 3; return m === 1 ? [(sx - 1) / 3, (sy - 1) / 3, 0] : [(sx - 2) / 3, (sy - 2) / 3, 1]; },
      verts: function (c) { var q = c[0], r = c[1]; return c[2] === 0 ? [[q, r], [q+1, r], [q, r+1]] : [[q+1, r], [q+1, r+1], [q, r+1]]; } }
  };
  // step 6c: kite lattice (polykites, grid of the 'hat'), mirrors KITE in ../polyforms.js: cell [q,r,o], o = 2*j + t, t = triangle
  // (q,r,t) of the tri lattice, j = its corner; kite = V_j, mid(V_j,V_j+1), centroid, mid(V_j,V_j-1) (coords x6).
  function triV(q, r, t) { return LAT.tri.verts([q, r, t]); }
  LAT.kite = { k: 6, nt: 6, syms: LAT.tri.syms,
    tf: function (M, c) { var t = LAT.tri.tf(M, [c[0], c[1], c[2] & 1]), v = triV(c[0], c[1], c[2] & 1)[c[2] >> 1], p = ap(M, v[0], v[1]), W = triV(t[0], t[1], t[2]), j = -1;
      for (var i = 0; i < 3; i++) if (W[i][0] === p[0] && W[i][1] === p[1]) j = i; return [t[0], t[1], 2 * j + t[2]]; },
    nb: function (c) { var q = c[0], r = c[1], t = c[2] & 1, j = c[2] >> 1, V = triV(q, r, t), out = [[q, r, 2 * ((j + 1) % 3) + t], [q, r, 2 * ((j + 2) % 3) + t]];
      [V[(j + 1) % 3], V[(j + 2) % 3]].forEach(function (other) { LAT.tri.nb([q, r, t]).forEach(function (T2) { var W = triV(T2[0], T2[1], T2[2]);
        var idx = function (p) { for (var i = 0; i < 3; i++) if (W[i][0] === p[0] && W[i][1] === p[1]) return i; return -1; };
        if (idx(V[j]) >= 0 && idx(other) >= 0) out.push([T2[0], T2[1], 2 * idx(V[j]) + T2[2]]); }); });
      return out; },
    verts: function (c) { var t = c[2] & 1, j = c[2] >> 1, V = triV(c[0], c[1], t), a = V[j], b = V[(j + 1) % 3], d = V[(j + 2) % 3];
      return [[6 * a[0], 6 * a[1]], [3 * (a[0] + b[0]), 3 * (a[1] + b[1])], [2 * (a[0] + b[0] + d[0]), 2 * (a[1] + b[1] + d[1])], [3 * (a[0] + d[0]), 3 * (a[1] + d[1])]]; } };
  LAT.square.nt = 1; LAT.hex.nt = 1; LAT.tri.nt = 2;
  function ck(c) { return c[0] + ',' + c[1] + ',' + (c[2] || 0); }
  function norm(cells) { var ma = Infinity, mb = Infinity; cells.forEach(function (c) { ma = Math.min(ma, c[0]); mb = Math.min(mb, c[1]); });
    return cells.map(function (c) { return [c[0] - ma, c[1] - mb, c[2] || 0]; }); }
  function keyOf(cells) { return norm(cells).map(ck).sort().join(';'); }
  function hasHoles(L, cells) {
    var a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    cells.forEach(function (c) { a0 = Math.min(a0, c[0]); a1 = Math.max(a1, c[0]); b0 = Math.min(b0, c[1]); b1 = Math.max(b1, c[1]); });
    a0 -= 2; a1 += 2; b0 -= 2; b1 += 2;
    var occ = {}; cells.forEach(function (c) { occ[ck(c)] = 1; });
    var os = [], empty = 0; for (var oi = 0; oi < (L.nt || 1); oi++) os.push(oi);
    for (var a = a0; a <= a1; a++) for (var b = b0; b <= b1; b++) os.forEach(function (o) { if (!occ[ck([a, b, o])]) empty++; });
    var start = [a0, b0, 0], seen = {}, n = 1, stack = [start]; seen[ck(start)] = 1;
    while (stack.length) { var c = stack.pop(); L.nb(c).forEach(function (x) {
      if (x[0] < a0 || x[0] > a1 || x[1] < b0 || x[1] > b1) return; var k = ck(x); if (occ[k] || seen[k]) return; seen[k] = 1; n++; stack.push(x); }); }
    return n !== empty;
  }

  // create(latticeName, centreCells) -> puzzle object. State: placed copies (arrays of cells), orientation index, target cell.
  function create(latName, centre) {
    var L = LAT[latName]; if (!L) throw new Error('unknown lattice ' + latName);
    centre = centre.map(function (c) { return [c[0], c[1], c[2] || 0]; });
    var oris = L.syms.map(function (M) { return norm(centre.map(function (c) { return L.tf(M, c); })); });   // index 2*rot + flip
    var shapeKeys = {}; oris.forEach(function (o) { shapeKeys[keyOf(o)] = 1; });
    var centreSet = {}; centre.forEach(function (c) { centreSet[ck(c)] = 1; });
    var vset = {}; centre.forEach(function (c) { L.verts(c).forEach(function (v) { vset[v[0] + ',' + v[1]] = 1; }); });
    var halo = [], a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    centre.forEach(function (c) { a0 = Math.min(a0, c[0]); a1 = Math.max(a1, c[0]); b0 = Math.min(b0, c[1]); b1 = Math.max(b1, c[1]); });
    for (var a = a0 - 2; a <= a1 + 2; a++) for (var b = b0 - 2; b <= b1 + 2; b++) for (var o = 0; o < (L.nt || 1); o++) {
      var c = [a, b, o]; if (centreSet[ck(c)]) continue;
      if (L.verts(c).some(function (v) { return vset[v[0] + ',' + v[1]]; })) halo.push(c);
    }
    var haloSet = {}; halo.forEach(function (c) { haloSet[ck(c)] = 1; });
    var P = { lattice: latName, centre: centre, halo: halo, placed: [], ori: 0, target: null, cand: 0, nOri: oris.length };
    function occMap() { var m = {}; centre.forEach(function (c) { m[ck(c)] = -1; }); P.placed.forEach(function (t, i) { t.forEach(function (c) { m[ck(c)] = i; }); }); return m; }
    P.isHalo = function (c) { return !!haloSet[ck(c)]; };
    P.uncovered = function () { var m = occMap(); return halo.filter(function (c) { return m[ck(c)] === undefined; }); };
    // reason a copy cannot be placed, or null if fine
    P.check = function (cells) {
      if (!cells || cells.length !== centre.length) return 'size';
      if (!shapeKeys[keyOf(cells)]) return 'shape';
      var m = occMap(), seen = {};
      for (var i = 0; i < cells.length; i++) { var k = ck(cells[i]); if (m[k] !== undefined || seen[k]) return 'overlap'; seen[k] = 1; }
      if (!cells.some(function (c) { return haloSet[ck(c)]; })) return 'far';
      return null;
    };
    // all legal copies in orientation P.ori that cover target cell t
    P.candidates = function (t, ori) {
      var O = oris[ori === undefined ? P.ori : ori], out = [];
      O.forEach(function (c) { if (c[2] !== (t[2] || 0)) return; var dq = t[0] - c[0], dr = t[1] - c[1];
        var cells = O.map(function (x) { return [x[0] + dq, x[1] + dr, x[2]]; }); if (!P.check(cells)) out.push(cells); });
      return out;
    };
    P.ghost = function () { if (!P.target) return null; var cs = P.candidates(P.target); return cs.length ? cs[P.cand % cs.length] : null; };
    P.tap = function (c) {   // tap a cell: first tap selects it, tapping it again cycles through the copies covering it
      c = [c[0], c[1], c[2] || 0];
      if (P.target && ck(P.target) === ck(c)) P.cand++; else { P.target = c; P.cand = 0; }
      return P.ghost();
    };
    P.rotate = function () { var r = (P.ori >> 1), f = P.ori & 1; P.ori = (((r + 1) % L.k) << 1) | f; P.cand = 0; return P.ghost(); };
    P.flip = function () { P.ori ^= 1; P.cand = 0; return P.ghost(); };
    P.place = function (cells) {   // place explicit cells, or the current ghost
      cells = cells || P.ghost(); var why = P.check(cells);
      if (why) return { ok: false, reason: why || 'none' };
      P.placed.push(cells.map(function (c) { return [c[0], c[1], c[2] || 0]; })); P.target = null; P.cand = 0;
      return { ok: true, status: P.status() };
    };
    P.undo = function () { var t = P.placed.pop(); P.target = null; return !!t; };
    P.reset = function () { P.placed = []; P.target = null; P.cand = 0; P.ori = 0; };
    P.status = function () {
      var unc = P.uncovered().length, all = centre.concat.apply(centre, P.placed), holes = P.placed.length ? hasHoles(L, all) : false;
      return { tiles: P.placed.length, uncovered: unc, haloSize: halo.length, holes: holes, complete: unc === 0 && !holes };
    };
    P.orientationOf = function (cells) { var k = keyOf(cells); for (var i = 0; i < oris.length; i++) if (keyOf(oris[i]) === k) return i; return -1; };
    return P;
  }
  var api = { create: create, LAT: LAT, hasHoles: function (lat, cells) { return hasHoles(LAT[lat], cells); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HeeschPuzzle = api;
})(typeof window !== 'undefined' ? window : this);
