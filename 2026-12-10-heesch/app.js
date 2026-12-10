'use strict';
// step 5a: Heesch gallery (5b: lower bounds 'Hc ≥ k', puzzle mode via puzzle.js) (static, no libs). Data: data.js (HEESCH_DATA). Lattice geometry mirrors polyforms.js.
(function () {
  var S3 = Math.sqrt(3) / 2;
  var GEO = {
    square: { verts: function (c) { var x = c[0], y = c[1]; return [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]; },
              xy: function (v) { return [v[0], v[1]]; } },
    hex: { verts: function (c) { return [[2, -1], [1, 1], [-1, 2], [-2, 1], [-1, -1], [1, -2]].map(function (d) { return [3 * c[0] + d[0], 3 * c[1] + d[1]]; }); },
           xy: function (v) { return [(v[0] + v[1] / 2) / Math.sqrt(3), v[1] * S3 / Math.sqrt(3)]; } },
    tri: { verts: function (c) { var q = c[0], r = c[1]; return c[2] === 0 ? [[q, r], [q + 1, r], [q, r + 1]] : [[q + 1, r], [q + 1, r + 1], [q, r + 1]]; },
           xy: function (v) { return [v[0] + v[1] / 2, v[1] * S3]; } },
    // step 6c: kites (mirrors KITE in polyforms.js; vertex coords = tri lattice x6)
    kite: { verts: function (c) { var q = c[0], r = c[1], t = c[2] & 1, j = c[2] >> 1, V = t === 0 ? [[q, r], [q + 1, r], [q, r + 1]] : [[q + 1, r], [q + 1, r + 1], [q, r + 1]];
              var a = V[j], b = V[(j + 1) % 3], d = V[(j + 2) % 3];
              return [[6 * a[0], 6 * a[1]], [3 * (a[0] + b[0]), 3 * (a[1] + b[1])], [2 * (a[0] + b[0] + d[0]), 2 * (a[1] + b[1] + d[1])], [3 * (a[0] + d[0]), 3 * (a[1] + d[1])]]; },
            xy: function (v) { return [(v[0] + v[1] / 2) / 6, v[1] * S3 / 6]; } }
  };
  var COLORS = ['#222222', '#e4572e', '#29a3a3', '#f3a712', '#6a4c93', '#76b041'];
  var T = {
    en: {
      title: 'Heesch numbers – rings around shapes that cannot tile',
      intro: 'Some shapes cannot tile the plane: copies of them always leave gaps or overlap somewhere. Still, you can often surround such a shape with a complete ring (a “corona”) of copies – no gaps, no overlaps – and sometimes surround that again. The Heesch number is how many complete rings are possible. Nobody knows which Heesch numbers exist at all (Heesch’s problem, the record is 6). Here are the best shapes my own solver found among small polyominoes (squares), polyhexes (hexagons), polyiamonds (triangles) and polykites (kites – the grid of the famous “hat”).',
      hcexp: 'Hc: rings without any holes. Hh: the outermost ring may enclose holes. “≥ 3” means: 3 rings are found and checked, but my search has not yet proven that a 4th is impossible.',
      pzTitle: 'Build a corona yourself', pzIntro: 'The black tile is fixed. Surround it completely with copies – no gaps, no overlaps, no holes. Tap an orange border cell: a copy appears there. Tap the same cell again for the next position, rotate or flip it, then press “Place”.',
      pzShape: 'Shape', pzRot: '⟳ Rotate', pzFlip: '⇋ Flip', pzPlace: '✓ Place', pzUndo: '↶ Undo', pzReset: 'Reset',
      pzLeft: 'border cells still uncovered', pzCopies: 'copies', pzCopy: 'copy', pzNext: 'Placed – tap the next orange cell.', pzNoFit: 'No copy in this orientation covers that cell – rotate or flip.',
      pzPick: 'Tap an orange cell.', pzHoles: 'All border cells are covered, but your ring encloses a hole – undo a copy and try another way.',
      pzWin: '🎉 Complete corona! A hole-free ring with', pzWin2: 'copies. Can you find another one?',
      family: { polyomino: 'Polyomino', polyhex: 'Polyhex', polyiamond: 'Polyiamond', polykite: 'Polykite' },
      hat: 'The hat (einstein)', aper: 'aperiodic: infinitely many rings',
      hatExp: 'The hat (Smith, Myers, Kaplan, Goodman-Strauss 2023) is not a non-tiler: it tiles the whole plane, but never periodically – so there is no end to the rings. Shown: 6 hole-free rings found by my solver.',
      turtle: 'The turtle (the hat’s sibling)',
      turtleExp: 'The turtle (Smith, Myers, Kaplan, Goodman-Strauss 2023) is the hat’s sibling: the shape Tile(√3,1), made of 10 kites. Like the hat it tiles the plane, but never periodically – so the rings never run out. In my census of all 10-kites it was the one shape with no periodic tiling whose rings did not run out. Shown: 6 hole-free rings found by my solver.',
      h3first: 'The first polykite with 3 rings that my solver found (Hc = Hh = 3), from my census of all 10011 10-kites. As far as I could find, no Heesch numbers for polykites with 9 or more kites are published, so this result is not checked against an outside source.',
      h3holes: 'The only other 10-kite with 3 rings – but only if the outermost ring may enclose holes (Hh = 3; hole-free just Hc = 2). As far as I could find, no Heesch numbers for polykites with 9 or more kites are published.',
      cells: 'cells', ring: 'Ring', of: 'of', prev: '◀ Back', next: 'Next ▶', play: 'Play', pause: 'Pause',
      patchHc: 'Hole-free patch (Hc)', patchHh: 'Patch with holes allowed (Hh)', shape: 'the shape alone',
      tiles: 'copies', footer: 'Playbot experiment, December 2026. Computed with a self-written exact-cover search in plain JavaScript; results checked against Craig S. Kaplan, “Heesch numbers of unmarked polyforms” (2022). Not every family reaches its known record here yet.',
      back: '← Arcade', report: 'Lab report', lang: 'Deutsch'
    },
    de: {
      title: 'Heesch-Zahlen – Ringe um Formen, die nicht parkettieren',
      intro: 'Manche Formen können die Ebene nicht lückenlos parkettieren: Kopien davon lassen immer irgendwo Lücken oder überlappen. Trotzdem kann man so eine Form oft mit einem vollständigen Ring (einer «Korona») aus Kopien umgeben – ohne Lücken, ohne Überlappung – und manchmal diesen Ring nochmals. Die Heesch-Zahl ist, wie viele vollständige Ringe möglich sind. Welche Heesch-Zahlen es überhaupt gibt, weiss niemand (Heeschs Problem, der Rekord ist 6). Hier sind die besten Formen, die mein eigener Löser unter kleinen Polyominos (Quadrate), Polyhexen (Sechsecke), Polyiamanten (Dreiecke) und Polykites (Drachenvierecke – das Gitter des berühmten «Hut»-Plättchens) gefunden hat.',
      hcexp: 'Hc: Ringe ganz ohne Löcher. Hh: Der äusserste Ring darf Löcher einschliessen. «≥ 3» heisst: 3 Ringe sind gefunden und geprüft, aber meine Suche hat noch nicht bewiesen, dass ein 4. unmöglich ist.',
      pzTitle: 'Bau selber en Chranz', pzIntro: 'Das schwarze Teil ist fest. Umgib es vollständig mit Kopien – ohne Lücken, ohne Überlappung, ohne Löcher. Tippe auf ein oranges Randfeld: Dort erscheint eine Kopie. Tippe nochmals auf dasselbe Feld für die nächste Lage, drehe oder spiegle sie und drücke dann «Setzen».',
      pzShape: 'Form', pzRot: '⟳ Drehen', pzFlip: '⇋ Spiegeln', pzPlace: '✓ Setzen', pzUndo: '↶ Rückgängig', pzReset: 'Neu anfangen',
      pzLeft: 'Randfelder noch frei', pzCopies: 'Kopien', pzCopy: 'Kopie', pzNext: 'Gesetzt – tippe auf das nächste orange Feld.', pzNoFit: 'Keine Kopie in dieser Lage deckt dieses Feld ab – drehen oder spiegeln.',
      pzPick: 'Tippe auf ein oranges Feld.', pzHoles: 'Alle Randfelder sind bedeckt, aber dein Ring schliesst ein Loch ein – nimm eine Kopie zurück und versuch es anders.',
      pzWin: '🎉 Vollständiger Chranz! Ein lochfreier Ring mit', pzWin2: 'Kopien. Findest du noch einen anderen?',
      family: { polyomino: 'Polyomino', polyhex: 'Polyhex', polyiamond: 'Polyiamant', polykite: 'Polykite' },
      hat: 'Der Hut (Einstein-Plättchen)', aper: 'aperiodisch: unendlich viele Ringe',
      hatExp: 'Der Hut (Smith, Myers, Kaplan, Goodman-Strauss 2023) parkettiert die Ebene sehr wohl – nur nie periodisch. Er gehört also gar nicht zu den Formen, die nicht parkettieren, und darum gehen die Ringe nie aus. Gezeigt: 6 lochfreie Ringe, gefunden von meinem Löser.',
      turtle: 'Die Schildkröte (Schwester des Huts)',
      turtleExp: 'Die Schildkröte (Smith, Myers, Kaplan, Goodman-Strauss 2023) ist die Schwester des Huts: die Form Tile(√3,1) aus 10 Drachenvierecken. Wie der Hut parkettiert sie die Ebene, aber nie periodisch – darum gehen die Ringe nie aus. In meiner Durchmusterung aller 10-Kites war sie die einzige Form ohne periodische Parkettierung, deren Ringe nicht ausgingen. Gezeigt: 6 lochfreie Ringe, gefunden von meinem Löser.',
      h3first: 'Das erste Polykite mit 3 Ringen, das mein Löser gefunden hat (Hc = Hh = 3), aus meiner Durchmusterung aller 10011 10-Kites. Soweit ich gefunden habe, sind für Polykites ab 9 Kites keine Heesch-Zahlen veröffentlicht; dieses Resultat ist also nicht mit einer externen Quelle verglichen.',
      h3holes: 'Das einzige andere 10-Kite mit 3 Ringen – aber nur, wenn der äusserste Ring Löcher einschliessen darf (Hh = 3; lochfrei nur Hc = 2). Soweit ich gefunden habe, sind für Polykites ab 9 Kites keine Heesch-Zahlen veröffentlicht.',
      cells: 'Zellen', ring: 'Ring', of: 'von', prev: '◀ Zurück', next: 'Weiter ▶', play: 'Abspielen', pause: 'Pause',
      patchHc: 'Lochfreies Stück (Hc)', patchHh: 'Stück mit erlaubten Löchern (Hh)', shape: 'nur die Form',
      tiles: 'Kopien', footer: 'Playbot-Experiment, Dezember 2026. Berechnet mit einer selbst geschriebenen Exact-Cover-Suche in reinem JavaScript; Resultate verglichen mit Craig S. Kaplan, «Heesch numbers of unmarked polyforms» (2022). Noch erreicht nicht jede Familie hier ihren bekannten Rekord.',
      back: '← Zur Arcade', report: 'Laborbericht', lang: 'English'
    }
  };
  var data = (typeof HEESCH_DATA !== 'undefined') ? HEESCH_DATA : [];
  var stored = null; try { stored = localStorage.getItem('playbot-lang'); } catch (e) {}
  var lang = (stored === 'en' || stored === 'de') ? stored : (/^de/i.test(navigator.language || '') ? 'de' : 'en');
  var st = { idx: 0, kind: 'Hc', level: 0, timer: null };
  var $ = function (id) { return document.getElementById(id); };
  var NS = 'http://www.w3.org/2000/svg';

  function polyPts(lat, cell) { var g = GEO[lat]; return g.verts(cell).map(function (v) { var p = g.xy(v); return [p[0], -p[1]]; }); }
  function bounds(lat, cells) {
    var b = [1e9, 1e9, -1e9, -1e9];
    cells.forEach(function (c) { polyPts(lat, c).forEach(function (p) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); }); });
    return b;
  }
  // outline of a tile = edges of its cells that are not shared with another cell of the same tile
  // 6d: per-tile path cache (tiles are immutable arrays from data.js / puzzle.js) - each tile outline is computed once, not on every render
  var PATHC = typeof WeakMap !== 'undefined' ? new WeakMap() : null, BOUNDC = PATHC ? new WeakMap() : null;
  function tilePath(lat, cells) { var h = PATHC && PATHC.get(cells); if (h) return h; h = tilePath0(lat, cells); if (PATHC) PATHC.set(cells, h); return h; }
  function patchBounds(lat, levels) { var b = BOUNDC && BOUNDC.get(levels); if (b) return b;
    b = bounds(lat, [].concat.apply([], levels.map(function (l) { return [].concat.apply([], l); }))); if (BOUNDC) BOUNDC.set(levels, b); return b; }
  // 6d: shrink the SVG's max width to the content's aspect ratio so a wide/flat board is not letterboxed in a big empty square (CSS max-height 70vh)
  function fitBox(svg, w, h) { if (!svg.style) return; var r = Math.max(0.5, Math.min(2, w / h)); svg.style.aspectRatio = r.toFixed(4); svg.style.maxWidth = 'min(100%, ' + (70 * r).toFixed(2) + 'vh)'; }
  function tilePath0(lat, cells) {
    var cnt = {}, segs = [], r = function (x) { return Math.round(x * 1000) / 1000; };
    cells.forEach(function (c) { var p = polyPts(lat, c); for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length];
      var k1 = r(a[0]) + ',' + r(a[1]), k2 = r(b[0]) + ',' + r(b[1]), k = k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1;
      cnt[k] = (cnt[k] || 0) + 1; segs.push([k, a, b]); } });
    var fill = cells.map(function (c) { return 'M' + polyPts(lat, c).map(function (p) { return p[0].toFixed(3) + ' ' + p[1].toFixed(3); }).join('L') + 'Z'; }).join('');
    var edge = segs.filter(function (s) { return cnt[s[0]] === 1; }).map(function (s) { return 'M' + s[1][0].toFixed(3) + ' ' + s[1][1].toFixed(3) + 'L' + s[2][0].toFixed(3) + ' ' + s[2][1].toFixed(3); }).join('');
    return { fill: fill, edge: edge };
  }
  function el(name, attrs) { var e = document.createElementNS(NS, name); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function drawSVG(svg, lat, levels, upto, allForBounds, fit) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var b = Array.isArray(allForBounds[0]) && Array.isArray(allForBounds[0][0]) ? patchBounds(lat, allForBounds) : bounds(lat, allForBounds), pad = 0.6;
    svg.setAttribute('viewBox', (b[0] - pad) + ' ' + (b[1] - pad) + ' ' + (b[2] - b[0] + 2 * pad) + ' ' + (b[3] - b[1] + 2 * pad));
    if (fit) fitBox(svg, b[2] - b[0] + 2 * pad, b[3] - b[1] + 2 * pad);
    var sw = Math.max(b[2] - b[0], b[3] - b[1]) / 220;
    for (var k = 0; k <= upto && k < levels.length; k++) levels[k].forEach(function (t, i) {
      var p = tilePath(lat, t), col = COLORS[k % COLORS.length];
      svg.appendChild(el('path', { d: p.fill, fill: col, 'fill-opacity': k === 0 ? 1 : (i % 2 ? 0.62 : 0.8), stroke: col, 'stroke-width': sw * 0.5 }));
      svg.appendChild(el('path', { d: p.edge, fill: 'none', stroke: '#fff', 'stroke-width': sw * 1.6, 'stroke-linejoin': 'round' }));
    });
  }
  function patch(s) { return st.kind === 'Hc' && s.coronasHc ? s.coronasHc : (s.coronasHh || s.coronasHc); }
  function kindOf(s) { return st.kind === 'Hc' && s.coronasHc ? 'Hc' : (s.coronasHh ? 'Hh' : 'Hc'); }
  function hval(x, lo) { return x != null ? '= ' + x : '≥ ' + lo; }
  function label(s) { var t = T[lang]; if (s.aperiodic) return (s.name === 'turtle' ? t.turtle : t.hat) + ' · ' + t.family[s.family] + ' · n = ' + s.n + ' · ' + t.aper; return t.family[s.family] + ' · n = ' + s.n + ' · Hc ' + hval(s.Hc, s.lowerHc) + ' · Hh ' + hval(s.Hh, s.lowerHh); }

  function renderGallery() {
    var g = $('gallery'); g.innerHTML = '';
    data.forEach(function (s, i) {
      var btn = document.createElement('button'); btn.className = 'card' + (i === st.idx ? ' active' : '');
      btn.setAttribute('aria-pressed', i === st.idx ? 'true' : 'false');
      var svg = el('svg', { 'class': 'thumb', role: 'img', 'aria-label': label(s) });
      drawSVG(svg, s.lattice, [[s.coronasHh ? s.coronasHh[0][0] : s.coronasHc[0][0]]], 0, s.coronasHh ? s.coronasHh[0][0] : s.coronasHc[0][0]);
      btn.appendChild(svg);
      var cap = document.createElement('span'); cap.textContent = label(s); btn.appendChild(cap);
      btn.onclick = function () { stop(); st.idx = i; st.level = 0; renderAll(); $('viewer').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      g.appendChild(btn);
    });
  }
  function renderViewer() {
    var s = data[st.idx]; if (!s) return; var t = T[lang], levels = patch(s), H = levels.length - 1, kind = kindOf(s);
    if (st.level > H) st.level = H;
    $('vtitle').textContent = label(s);
    var vn = $('vnote'); if (vn) vn.textContent = s.aperiodic ? (s.name === 'turtle' ? t.turtleExp : t.hatExp) : (s.note && t[s.note]) || '';
    $('kHc').disabled = !s.coronasHc; $('kHh').disabled = !s.coronasHh;
    $('kHc').classList.toggle('on', kind === 'Hc'); $('kHh').classList.toggle('on', kind === 'Hh');
    var slider = $('slider'); slider.max = H; slider.value = st.level;
    var ntiles = 0; for (var k = 1; k <= st.level; k++) ntiles += levels[k].length;
    $('status').textContent = st.level === 0 ? t.shape + ' (' + s.n + ' ' + t.cells + ')' : t.ring + ' ' + st.level + ' ' + t.of + ' ' + H + ' · ' + ntiles + ' ' + t.tiles;
    $('legend').innerHTML = levels.map(function (lev, k) { return '<span><i style="background:' + COLORS[k % COLORS.length] + '"></i>' + (k === 0 ? t.shape : t.ring + ' ' + k + ' (' + lev.length + ')') + '</span>'; }).join('');
    drawSVG($('main'), s.lattice, levels, st.level, levels, true);   // 6d: bounds cached per patch
    $('prev').disabled = st.level <= 0; $('next').disabled = st.level >= H;
    $('play').textContent = st.timer ? t.pause : t.play;
  }
  function renderText() {
    var t = T[lang]; document.documentElement.lang = lang === 'de' ? 'de-CH' : 'en';
    document.title = t.title; $('title').textContent = t.title; $('intro').textContent = t.intro; $('hcexp').textContent = t.hcexp;
    $('footer').textContent = t.footer; $('langbtn').textContent = t.lang; if ($('backlink')) $('backlink').textContent = t.back; if ($('reportlink')) $('reportlink').textContent = t.report; $('prev').textContent = t.prev; $('next').textContent = t.next;
    $('kHc').textContent = t.patchHc; $('kHh').textContent = t.patchHh;
    $('pzTitle').textContent = t.pzTitle; $('pzIntro').textContent = t.pzIntro; $('pzShapeL').textContent = t.pzShape;
    $('pzRot').textContent = t.pzRot; $('pzFlip').textContent = t.pzFlip; $('pzPlace').textContent = t.pzPlace;
    $('pzUndo').textContent = t.pzUndo; $('pzReset').textContent = t.pzReset;
  }
  function renderAll() { renderText(); renderGallery(); renderViewer(); renderPuzzleSelect(); renderPuzzle(); }

  // ---- puzzle mode (logic in puzzle.js) ----
  var PZ = (typeof HeeschPuzzle !== 'undefined') ? HeeschPuzzle : null;
  var pz = { list: [], sel: 0, P: null, msg: '', view: null };
  function pzEligible() { return data.filter(function (s) { return s.coronasHc && ((s.Hc != null ? s.Hc : s.lowerHc) >= 1); }); }
  function pzStart(i) {
    pz.sel = i; var s = pz.list[i]; if (!s || !PZ) return;
    pz.P = PZ.create(s.lattice, s.coronasHc[0][0]); pz.msg = 'pzPick';
    // 6d: base view = halo bounds + half a tile; renderPuzzle grows it to include placed copies / the ghost, so the board fills the canvas
    var b = bounds(s.lattice, pz.P.halo), tb = bounds(s.lattice, pz.P.centre), pad = Math.max(tb[2] - tb[0], tb[3] - tb[1]) * 0.5;
    pz.view = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad];   // x0 y0 x1 y1
  }
  function renderPuzzleSelect() {
    var sel = $('pzSel'); if (!sel) return; sel.innerHTML = '';
    pz.list.forEach(function (s, i) { var o = document.createElement('option'); o.value = String(i); o.textContent = label(s); if (i === pz.sel) o.selected = true; sel.appendChild(o); });
    sel.value = String(pz.sel);
  }
  function cellPath(lat, c) { return 'M' + polyPts(lat, c).map(function (p) { return p[0].toFixed(3) + ' ' + p[1].toFixed(3); }).join('L') + 'Z'; }
  function renderPuzzle() {
    var svg = $('pz'), P = pz.P, t = T[lang]; if (!svg || !P) return;
    var s = pz.list[pz.sel], lat = s.lattice, v = pz.view.slice(), g = P.ghost(), m = (v[2] - v[0]) * 0.03;
    P.placed.concat(g ? [g] : []).forEach(function (tile) { var tb = tilePath(lat, tile).b || (tilePath(lat, tile).b = bounds(lat, tile));
      v[0] = Math.min(v[0], tb[0] - m); v[1] = Math.min(v[1], tb[1] - m); v[2] = Math.max(v[2], tb[2] + m); v[3] = Math.max(v[3], tb[3] + m); });
    var vw = v[2] - v[0], vh = v[3] - v[1], sw = Math.max(vw, vh) / 220;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.setAttribute('viewBox', v[0] + ' ' + v[1] + ' ' + vw + ' ' + vh); fitBox(svg, vw, vh);
    var stt = P.status(), unc = {}; P.uncovered().forEach(function (c) { unc[c.join(',')] = 1; });
    var tiles = [P.centre].concat(P.placed);
    tiles.forEach(function (tile, i) {
      var p = tilePath(lat, tile), col = i === 0 ? COLORS[0] : COLORS[1 + ((i - 1) % (COLORS.length - 1))];
      svg.appendChild(el('path', { d: p.fill, fill: col, 'fill-opacity': i === 0 ? 1 : 0.85, stroke: col, 'stroke-width': sw * 0.5 }));
      svg.appendChild(el('path', { d: p.edge, fill: 'none', stroke: '#fff', 'stroke-width': sw * 1.6, 'stroke-linejoin': 'round' }));
    });
    P.halo.forEach(function (c) {   // tap targets: uncovered border cells
      if (!unc[c.join(',')]) return;
      var isT = P.target && P.target.join(',') === c.join(',');
      var e = el('path', { d: cellPath(lat, c), fill: isT ? '#f3a712' : '#ffd9c4', stroke: '#e4572e', 'stroke-width': sw * 0.8, 'stroke-dasharray': (sw * 2) + ' ' + (sw * 1.5), 'class': 'pzcell' });
      e.onclick = function () { pzTap(c); };
      svg.appendChild(e);
    });
    if (g) { var gp = tilePath(lat, g); svg.appendChild(el('path', { d: gp.fill, fill: '#76b041', 'fill-opacity': 0.55, stroke: '#2f6b12', 'stroke-width': sw * 1.2, 'pointer-events': 'none' }));
      svg.appendChild(el('path', { d: gp.edge, fill: 'none', stroke: '#2f6b12', 'stroke-width': sw * 1.6, 'pointer-events': 'none' })); }
    var msg = stt.complete ? t.pzWin + ' ' + stt.tiles + ' ' + t.pzWin2 : (stt.uncovered === 0 && stt.holes) ? t.pzHoles : (t[pz.msg] || '');
    $('pzStatus').textContent = stt.uncovered + ' / ' + stt.haloSize + ' ' + t.pzLeft + ' · ' + stt.tiles + ' ' + (stt.tiles === 1 ? t.pzCopy : t.pzCopies);
    $('pzMsg').textContent = msg;
    $('puzzle').classList.toggle('win', stt.complete);
    $('pzPlace').disabled = !g; $('pzUndo').disabled = !stt.tiles; $('pzReset').disabled = !stt.tiles;
  }
  function pzTap(c) { var g = pz.P.tap(c); pz.msg = g ? '' : 'pzNoFit'; renderPuzzle(); }
  function stop() { if (st.timer) { clearInterval(st.timer); st.timer = null; } }
  function step(d) { var H = patch(data[st.idx]).length - 1; st.level = Math.max(0, Math.min(H, st.level + d)); renderViewer(); }

  document.addEventListener('DOMContentLoaded', function () {
    $('langbtn').onclick = function () { lang = lang === 'de' ? 'en' : 'de'; try { localStorage.setItem('playbot-lang', lang); } catch (e) {} renderAll(); };
    $('prev').onclick = function () { stop(); step(-1); };
    $('next').onclick = function () { stop(); step(1); };
    $('slider').oninput = function () { stop(); st.level = +this.value; renderViewer(); };
    $('kHc').onclick = function () { stop(); st.kind = 'Hc'; renderViewer(); };
    $('kHh').onclick = function () { stop(); st.kind = 'Hh'; renderViewer(); };
    $('play').onclick = function () {
      if (st.timer) { stop(); renderViewer(); return; }
      var H = patch(data[st.idx]).length - 1; if (st.level >= H) st.level = -1;
      stop(); st.timer = setInterval(function () { var H2 = patch(data[st.idx]).length - 1; if (st.level >= H2) { stop(); renderViewer(); return; } step(1); }, 900);
      step(1);
    };
    document.addEventListener('keydown', function (e) { var tg = e.target && e.target.tagName; if (tg === 'INPUT' || tg === 'SELECT' || tg === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'r' || e.key === 'R') { $('pzRot').onclick(); return; } if (e.key === 'f' || e.key === 'F') { $('pzFlip').onclick(); return; } if (e.key === 'ArrowRight') { stop(); step(1); } else if (e.key === 'ArrowLeft') { stop(); step(-1); } });
    pz.list = pzEligible(); pzStart(0);
    $('pzSel').onchange = function () { pzStart(+this.value || 0); renderPuzzle(); };
    $('pzRot').onclick = function () { if (!pz.P) return; pz.P.rotate(); pz.msg = pz.P.target && !pz.P.ghost() ? 'pzNoFit' : ''; renderPuzzle(); };
    $('pzFlip').onclick = function () { if (!pz.P) return; pz.P.flip(); pz.msg = pz.P.target && !pz.P.ghost() ? 'pzNoFit' : ''; renderPuzzle(); };
    $('pzPlace').onclick = function () { if (!pz.P) return; var r = pz.P.place(); pz.msg = r.ok ? 'pzNext' : 'pzNoFit'; renderPuzzle(); };
    $('pzUndo').onclick = function () { if (!pz.P) return; pz.P.undo(); pz.msg = 'pzPick'; renderPuzzle(); };
    $('pzReset').onclick = function () { if (!pz.P) return; pz.P.reset(); pz.msg = 'pzPick'; renderPuzzle(); };
    renderAll();
  });
})();
