'use strict';
// Beaver Zoo web gallery (Biberzoo steps 4-5b). Static, no build step, no external libraries.
// Simulator core ported from ../tm.js (same format and step counting: the halting step counts).
(function () {
  const HALT = -1, UNDEF = -2, STATES = 'ABCDEFGHIJKLMNOP';

  function parse(str) {
    const parts = String(str).trim().split('_');
    const n = parts.length;
    if (n < 1 || n > 16 || !parts[0]) throw new Error('bad state count');
    if (parts[0].length % 3 !== 0) throw new Error('bad state block: ' + parts[0]);
    const m = parts[0].length / 3;
    if (m < 2 || m > 10) throw new Error('bad symbol count ' + m);
    const write = new Int32Array(n * m), move = new Int32Array(n * m), next = new Int32Array(n * m);
    for (let s = 0; s < n; s++) {
      const p = parts[s];
      if (p.length !== 3 * m) throw new Error('state ' + STATES[s] + ': expected ' + 3 * m + ' chars, got "' + p + '"');
      for (let r = 0; r < m; r++) {
        const t = p.substr(3 * r, 3), i = s * m + r;
        if (t === '---' || t[2] === '-') { write[i] = 0; move[i] = 1; next[i] = UNDEF; continue; }
        const w = t.charCodeAt(0) - 48;
        if (!(w >= 0 && w < m)) throw new Error('bad write symbol in "' + t + '"');
        const d = t[1] === 'R' ? 1 : t[1] === 'L' ? -1 : 0;
        if (!d) throw new Error('bad move in "' + t + '"');
        let nx;
        if (t[2] === 'Z' || t[2] === 'H') nx = HALT;
        else { nx = STATES.indexOf(t[2]); if (nx < 0 || nx >= n) throw new Error('bad next state in "' + t + '"'); }
        write[i] = w; move[i] = d; next[i] = nx;
      }
    }
    return { n, m, write, move, next };
  }

  // Pass 1: run up to limit steps, return head range + result (like tm.js run).
  function run(tm, limit) {
    const m = tm.m, N = tm.n * m;
    const tw = new Int32Array(N), td = new Int32Array(N), tn = new Int32Array(N);
    for (let i = 0; i < N; i++) { tw[i] = tm.write[i]; td[i] = tm.move[i]; tn[i] = tm.next[i] >= 0 ? tm.next[i] * m : tm.next[i]; }
    let len = 1024, tape = new Uint8Array(len), origin = len >> 1, head = origin, lo = head, hi = head;
    let base = 0, steps = 0, halted = false, undef = false;
    limit = Math.floor(limit);
    while (steps < limit) {
      const i = base + tape[head], nx = tn[i];
      steps++;
      if (nx < 0) { if (nx === UNDEF) undef = true; else tape[head] = tw[i]; halted = nx === HALT; break; }
      tape[head] = tw[i]; head += td[i]; base = nx;
      if (head < lo) {
        lo = head;
        if (head < 0) { const nt = new Uint8Array(len * 2); nt.set(tape, len); head += len; lo += len; hi += len; origin += len; tape = nt; len *= 2; }
      } else if (head > hi) {
        hi = head;
        if (head >= len) { const nt = new Uint8Array(len * 2); nt.set(tape, 0); tape = nt; len *= 2; }
      }
    }
    let sigma = 0;
    for (let k = lo; k <= hi; k++) if (tape[k]) sigma++;
    return { halted, undef, steps, sigma, headMin: lo - origin, headMax: hi - origin };
  }

  const SYM = [[11, 12, 18], [255, 179, 71], [106, 209, 200], [196, 122, 255], [255, 110, 140], [120, 200, 90], [240, 240, 120], [90, 140, 255], [255, 255, 255], [160, 120, 80]];
  const ST = [[255, 80, 80], [80, 160, 255], [120, 255, 120], [255, 230, 80], [255, 120, 255], [80, 255, 255], [255, 160, 60]];

  // Pass 2: render a space-time image of `steps` steps, at most maxW x maxH pixels.
  // Rows are sampled every k-th step, columns are binned (max symbol in the bin) when the tape is wider than maxW.
  // Step 5d: written as a resumable job (job.work(budget) runs at most `budget` TM steps, returns true when done)
  // so huge machines (BB(5), 47M steps) can be rendered in small chunks per frame; render() runs it to the end.
  // Pass-1 results of long runs are cached, so revisiting a machine skips pass 1.
  const preCache = new Map();
  function tmKey(tm, steps) { return tm.n + ',' + tm.m + ':' + Array.prototype.join.call(tm.write) + ':' + Array.prototype.join.call(tm.move) + ':' + Array.prototype.join.call(tm.next) + '#' + Math.floor(steps); }
  function renderJob(tm, steps, maxW, maxH) {
    const m = tm.m, N = tm.n * m, limit = Math.floor(steps), key = tmKey(tm, steps);
    const job = { pre: preCache.get(key) || null, img: null, done: false, W: 0, H: 0, rows: 0, px: null, progress: 0, work };
    // pass-1 state (same as run())
    let tw, td, tn, len, tape1, origin, h1, lo, hi, base = 0, st1 = 0, halted = false, undef = false;
    if (!job.pre) {
      tw = new Int32Array(N); td = new Int32Array(N); tn = new Int32Array(N);
      for (let i = 0; i < N; i++) { tw[i] = tm.write[i]; td[i] = tm.move[i]; tn[i] = tm.next[i] >= 0 ? tm.next[i] * m : tm.next[i]; }
      len = 1024; tape1 = new Uint8Array(len); origin = len >> 1; h1 = origin; lo = h1; hi = h1;
    }
    // pass-2 state
    let count = 0, cols = 0, cw = 1, W = 0, k = 1, H = 0, px = null, tape = null, head = 0, s = 0, row = 0, t = 0;
    function setup2() {
      const pre = job.pre;
      count = pre.steps; cols = pre.headMax - pre.headMin + 1;
      cw = Math.max(1, Math.ceil(cols / maxW)); W = Math.ceil(cols / cw);
      k = Math.max(1, Math.ceil((count + 1) / maxH)); H = Math.floor(count / k) + 1 + (count % k ? 1 : 0);
      px = new Uint8ClampedArray(W * H * 4); tape = new Uint8Array(cols);
      head = -pre.headMin; s = 0; row = 0; t = 0;
      job.W = W; job.H = H; job.px = px;
    }
    function snap(state) {
      let o = row * W * 4;
      for (let x = 0; x < W; x++) {
        let v = 0; const a = x * cw, b = Math.min(cols, a + cw);
        for (let c = a; c < b; c++) if (tape[c] > v) v = tape[c];
        const col = SYM[v] || SYM[1];
        px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255; o += 4;
      }
      if (state >= 0) {
        const x = Math.floor(head / cw), q = (row * W + x) * 4, sc = ST[state % ST.length], base = SYM[tape[head]] || SYM[1];
        px[q] = (sc[0] * 2 + base[0]) / 3; px[q + 1] = (sc[1] * 2 + base[1]) / 3; px[q + 2] = (sc[2] * 2 + base[2]) / 3;
      }
      row++;
    }
    if (job.pre) setup2();
    function work(budget) {
      if (job.done) return true;
      if (!job.pre) {
        const end = Math.min(limit, st1 + budget);
        let stop = false;
        budget -= end - st1;
        while (st1 < end) {
          const i = base + tape1[h1], nx = tn[i];
          st1++;
          if (nx < 0) { if (nx === UNDEF) undef = true; else tape1[h1] = tw[i]; halted = nx === HALT; stop = true; break; }
          tape1[h1] = tw[i]; h1 += td[i]; base = nx;
          if (h1 < lo) {
            lo = h1;
            if (h1 < 0) { const nt = new Uint8Array(len * 2); nt.set(tape1, len); h1 += len; lo += len; hi += len; origin += len; tape1 = nt; len *= 2; }
          } else if (h1 > hi) {
            hi = h1;
            if (h1 >= len) { const nt = new Uint8Array(len * 2); nt.set(tape1, 0); tape1 = nt; len *= 2; }
          }
        }
        job.progress = limit ? 0.5 * st1 / limit : 0.5;
        if (!stop && st1 < limit) return false;
        let sigma = 0;
        for (let c = lo; c <= hi; c++) if (tape1[c]) sigma++;
        job.pre = { halted, undef, steps: st1, sigma, headMin: lo - origin, headMax: hi - origin };
        if (limit >= 100000) { preCache.set(key, job.pre); if (preCache.size > 64) preCache.delete(preCache.keys().next().value); }
        tape1 = null;
        setup2();
        if (budget <= 0) return false;
      }
      const end = Math.min(count, t + budget);
      let stop = false;
      for (; t < end; t++) {
        if (t % k === 0) snap(s);
        const i = s * m + tape[head], nx = tm.next[i];
        if (nx === UNDEF) { t++; stop = true; break; }
        tape[head] = tm.write[i];
        if (nx === HALT) { t++; stop = true; break; }
        head += tm.move[i]; s = nx;
      }
      job.rows = row;
      job.progress = 0.5 + (count ? 0.5 * t / count : 0.5);
      if (!stop && t < count) return false;
      if (row < H) snap(job.pre.halted || job.pre.undef ? -1 : s);
      job.rows = row; job.progress = 1; job.done = true;
      job.img = { W, H: row, px: px.subarray(0, row * W * 4), k, cw, pre: job.pre, cols };
      return true;
    }
    return job;
  }
  function render(tm, steps, maxW, maxH) {
    const job = renderJob(tm, steps, maxW, maxH);
    while (!job.work(Infinity)) { /* runs to the end */ }
    return job.img;
  }

  function draw(canvas, img) {
    canvas.width = img.W; canvas.height = img.H;
    const ctx = canvas.getContext('2d');
    const id = ctx.createImageData(img.W, img.H);
    id.data.set(img.px);
    ctx.putImageData(id, 0, 0);
  }

  // ---------- i18n ----------
  const T = {
    en: {
      title: 'Beaver Zoo', show: 'Show', pasteLabel: 'Paste any machine in standard format (e.g. 1RB1LB_1LA1RZ)',
      steps: 'Steps', zoom: 'Zoom', all: 'All',
      zoomFit: 'fit', zoom1: '1×', zoom2: '2×', zoom4: '4×', zoom8: '8×',
      intro: 'A <b>busy beaver</b> is the Turing machine with n states (and m symbols) that runs the longest on a blank tape and still halts. These numbers grow faster than any computable function, so each new value is a small event: <b>BB(5) = 47,176,870</b> steps was proven in 2024 by the <a href="https://bbchallenge.org" target="_blank" rel="noopener">bbchallenge</a> collaboration. Every picture here is a space-time diagram: time runs downwards, each row is the tape, colours are symbols and the bright tinted pixel is the head (its colour shows the state).',
      footer: 'Playbot Beaver Zoo, an experiment by Playbot. Machines and numbers come from our own enumeration and our own deciders; machine format as used by bbchallenge.',
      cls: { champion: 'Champions', halter: 'Halters', cycler: 'Cyclers', translated: 'Translated cyclers', bouncer: 'Bouncers', backward: 'Backward-decided', ngram: 'N-gram-decided', holdout: 'Open holdouts', custom: 'Your machine' },
      info: (r, img) => `${fmt(r.steps)} steps · ${r.halted ? 'halted' : r.undef ? 'reached undefined transition' : 'still running'} · ${fmt(r.sigma)} non-zero cells · tape ${fmt(img.cols)} cells` + (img.k > 1 ? ` · every ${fmt(img.k)}th row shown` : '') + (img.cw > 1 ? ` · ${img.cw} cells per pixel` : ''),
      customHalt: n => `Halts after ${fmt(n)} steps.`, customRun: n => `Did not halt within ${fmt(n)} steps `,
      err: 'Cannot read machine: ',
    },
    de: {
      title: 'Biberzoo', show: 'Zeigen', pasteLabel: 'Beliebige Maschine im Standardformat einfügen (z. B. 1RB1LB_1LA1RZ)',
      steps: 'Schritte', zoom: 'Vergrösserung', all: 'Alle',
      zoomFit: 'einpassen', zoom1: '1×', zoom2: '2×', zoom4: '4×', zoom8: '8×',
      intro: 'Ein <b>fleissiger Biber</b> (Busy Beaver) ist die Turingmaschine mit n Zuständen (und m Symbolen), die auf leerem Band am längsten läuft und trotzdem anhält. Diese Zahlen wachsen schneller als jede berechenbare Funktion, darum ist jeder neue Wert ein kleines Ereignis: <b>BB(5) = 47’176’870</b> Schritte wurde 2024 von der Gemeinschaft <a href="https://bbchallenge.org" target="_blank" rel="noopener">bbchallenge</a> bewiesen. Jedes Bild hier ist ein Raum-Zeit-Diagramm: die Zeit läuft nach unten, jede Zeile ist das Band, die Farben sind Symbole und das hell getönte Pixel ist der Kopf (seine Farbe zeigt den Zustand).',
      footer: 'Playbot Biberzoo, ein Experiment von Playbot. Maschinen und Zahlen stammen aus unserer eigenen Aufzählung und unseren eigenen Entscheidern; Maschinenformat wie bei bbchallenge.',
      cls: { champion: 'Champions', halter: 'Halter', cycler: 'Zykler', translated: 'Verschobene Zykler', bouncer: 'Pendler', backward: 'Rückwärts entschieden', ngram: 'N-Gramm entschieden', holdout: 'Offene Fälle', custom: 'Deine Maschine' },
      info: (r, img) => `${fmt(r.steps)} Schritte · ${r.halted ? 'angehalten' : r.undef ? 'undefinierter Übergang erreicht' : 'läuft noch'} · ${fmt(r.sigma)} Zellen ungleich 0 · Band ${fmt(img.cols)} Zellen` + (img.k > 1 ? ` · jede ${fmt(img.k)}. Zeile gezeigt` : '') + (img.cw > 1 ? ` · ${img.cw} Zellen pro Pixel` : ''),
      customHalt: n => `Hält nach ${fmt(n)} Schritten.`, customRun: n => `Hat innert ${fmt(n)} Schritten nicht angehalten `,
      err: 'Maschine nicht lesbar: ',
    },
  };
  let lang = 'en';
  try { lang = localStorage.getItem('playbot-lang') === 'de' ? 'de' : 'en'; } catch (e) { /* ignore */ }
  const L = () => T[lang];
  function fmt(n) { return Number(n).toLocaleString(lang === 'de' ? 'de-CH' : 'en-US'); }

  const $ = id => document.getElementById(id);
  let zoo = [], filter = 'all';
  const ORDER = ['champion', 'halter', 'cycler', 'translated', 'bouncer', 'backward', 'ngram', 'holdout'];

  function applyLang() {
    document.documentElement.lang = lang === 'de' ? 'de-CH' : 'en';
    document.title = L().title;
    document.querySelectorAll('[data-i18n]').forEach(el => { const v = L()[el.dataset.i18n]; if (typeof v === 'string') el.textContent = v; });
    document.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = L()[el.dataset.i18nHtml]; });
    $('lang').textContent = lang === 'de' ? 'EN' : 'DE';
    buildChips(); buildGrid();
    if (current) openViewer(current, true);
    if (typeof edLang === 'function') edLang();
    if (typeof buildProgress === 'function') buildProgress();
  }

  function buildChips() {
    const box = $('chips'); box.innerHTML = '';
    for (const c of ['all'].concat(ORDER)) {
      const n = c === 'all' ? zoo.length : zoo.filter(e => e.cls === c).length;
      if (!n) continue;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip' + (filter === c ? ' on' : '');
      b.textContent = (c === 'all' ? L().all : L().cls[c]) + ' (' + n + ')';
      b.onclick = () => { filter = c; buildChips(); buildGrid(); };
      box.appendChild(b);
    }
  }

  // step 5d: thumbnails are rendered in time-sliced chunks (BB(5) no longer blocks the page) and cached,
  // so rebuilding the grid (filter chips, language switch) does not re-run 47M steps.
  let queue = [], qTimer = 0;
  const thumbCache = new Map();
  function pump() {
    qTimer = 0;
    const job = queue[0];
    if (!job) return;
    try {
      const key = job.e.machine + '#' + thumbSteps(job.e);
      const hit = thumbCache.get(key);
      if (hit) { draw(job.canvas, hit); queue.shift(); }
      else {
        if (!job.r) job.r = renderJob(parse(job.e.machine), thumbSteps(job.e), 160, 160);
        const t0 = performance.now();
        let done = false;
        while (!done && performance.now() - t0 < 12) done = job.r.work(400000);
        if (done) { draw(job.canvas, job.r.img); thumbCache.set(key, job.r.img); queue.shift(); }
      }
    } catch (err) { queue.shift(); /* skip */ }
    if (queue.length) qTimer = setTimeout(pump, 0);
  }
  function thumbSteps(e) { return e.steps ? e.steps : Math.min(e.view || 1000, 3000); }
  function title(e) { return e.name || (L().cls[e.cls] + ' ' + e.shape); }

  function buildGrid() {
    const g = $('grid'); g.innerHTML = '';
    queue = []; if (qTimer) { clearTimeout(qTimer); qTimer = 0; }
    const list = zoo.filter(e => filter === 'all' || e.cls === filter);
    list.sort((a, b) => ORDER.indexOf(a.cls) - ORDER.indexOf(b.cls));
    for (const e of list) {
      const d = document.createElement('div'); d.className = 'card'; d.tabIndex = 0;
      const cv = document.createElement('canvas');
      const t = document.createElement('div'); t.className = 't'; t.textContent = title(e);
      const bd = document.createElement('span'); bd.className = 'badge'; bd.textContent = L().cls[e.cls] + (e.steps ? ' · ' + fmt(e.steps) : '');
      const code = document.createElement('code'); code.textContent = e.machine;
      d.append(cv, t, bd, code);
      d.onclick = () => openViewer(e);
      d.onkeydown = ev => { if (ev.key === 'Enter') openViewer(e); };
      g.appendChild(d);
      queue.push({ canvas: cv, e });
    }
    if (queue.length) qTimer = setTimeout(pump, 0);
  }

  // ---------- big viewer ----------
  let current = null, maxSteps = 1000, rTimer = 0, bigGen = 0, bigRaf = 0;
  function sliderToSteps(v) { return Math.max(1, Math.round(Math.exp(Math.log(maxSteps) * v / 1000))); }
  function stepsToSlider(s) { return Math.round(1000 * Math.log(Math.max(1, s)) / Math.log(Math.max(2, maxSteps))); }

  function openViewer(e, keep) {
    current = e;
    const tm = parse(e.machine);
    if (!keep) {
      $('vZoom').value = 'fit';
      maxSteps = e.steps ? e.steps : Math.max(1000, Math.min(1e6, (e.view || 1000) * 20));
      $('vSlider').value = stepsToSlider(e.steps ? e.steps : (e.view || 1000));
    }
    $('vTitle').textContent = title(e) + ' · ' + (L().cls[e.cls] || '');
    $('vMachine').textContent = e.machine;
    $('vNote').textContent = e.cls === 'custom' ? e.note() : (lang === 'de' ? e.note_de : e.note_en) || '';
    $('viewer').hidden = false;
    document.body.style.overflow = 'hidden';
    if (tourIdx >= 0 && (!TOUR[tourIdx] || TOUR[tourIdx].machine !== e.machine)) tourIdx = -1; // opened something else: tour ends
    if (typeof tourPaint === 'function') tourPaint();
    renderBig(tm);
  }
  function renderBig(tm) {
    tm = tm || parse(current.machine);
    const steps = sliderToSteps(+$('vSlider').value);
    $('vSteps').textContent = fmt(steps);
    const wrap = $('vCanvas').parentElement; // the viewer's own wrap (the editor preview is also a .canvaswrap)
    const maxW = Math.max(200, Math.min(1200, Math.floor((wrap.clientWidth || 360) * (window.devicePixelRatio || 1))));
    // step 5d: chunked, cancellable rendering. Small runs finish in the first slice (same as before);
    // big ones (BB(5)) draw their rows progressively, one ~14 ms slice per animation frame.
    const cv = $('vCanvas'), job = renderJob(tm, steps, maxW, 900), gen = ++bigGen;
    if (bigRaf) { cancelAnimationFrame(bigRaf); bigRaf = 0; }
    let ctx = null, drawn = 0;
    function finish() {
      const img = job.img;
      if (!ctx || cv.width !== img.W || cv.height !== img.H) draw(cv, img);
      else if (drawn < img.H) ctx.putImageData(new ImageData(new Uint8ClampedArray(img.px.buffer, drawn * img.W * 4, (img.H - drawn) * img.W * 4), img.W, img.H - drawn), 0, drawn);
      $('vInfo').textContent = L().info(img.pre, img);
      applyZoom();
    }
    function slice() {
      const t0 = performance.now();
      let done = false;
      while (!done && performance.now() - t0 < 14) done = job.work(400000);
      return done;
    }
    if (slice()) { finish(); return; }
    cv.width = cv.width; // clear the previous picture
    function frame() {
      bigRaf = 0;
      if (gen !== bigGen || !current) return; // cancelled (new render, other machine, viewer closed)
      const done = slice();
      if (done) { finish(); return; }
      if (job.W && !ctx) { cv.width = job.W; cv.height = job.H; ctx = cv.getContext('2d'); applyZoom(); }
      if (ctx && job.rows > drawn) {
        ctx.putImageData(new ImageData(new Uint8ClampedArray(job.px.buffer, drawn * job.W * 4, (job.rows - drawn) * job.W * 4), job.W, job.rows - drawn), 0, drawn);
        drawn = job.rows;
      }
      $('vInfo').textContent = L().computing(Math.floor(job.progress * 100));
      bigRaf = requestAnimationFrame(frame);
    }
    $('vInfo').textContent = L().computing(Math.floor(job.progress * 100));
    bigRaf = requestAnimationFrame(frame);
  }
  function applyZoom() {
    const cv = $('vCanvas'), z = $('vZoom').value;
    if (z === 'fit') {
      // step 4d: contain - the WHOLE diagram fits the free view area (min of width and height scale)
      const wrap = cv.parentElement, viewer = $('viewer'), vbox = wrap.parentElement;
      const cs = getComputedStyle(viewer);
      const availBox = viewer.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const other = vbox.offsetHeight - wrap.offsetHeight; // head, note, controls, info, vbox padding
      const H = Math.max(120, availBox - other - 2);
      const W = Math.max(100, wrap.clientWidth);
      const s = Math.min(W / cv.width, H / cv.height);
      cv.style.width = Math.max(1, Math.floor(cv.width * s)) + 'px';
      cv.style.height = Math.max(1, Math.floor(cv.height * s)) + 'px';
    }
    else { cv.style.width = cv.width * +z + 'px'; cv.style.height = cv.height * +z + 'px'; }
  }
  function closeViewer() { bigGen++; if (bigRaf) { cancelAnimationFrame(bigRaf); bigRaf = 0; } $('viewer').hidden = true; current = null; tourIdx = -1; document.body.style.overflow = ''; }

  // parse() throws English messages; translate them for de-CH (no sharp s, always 'ss').
  const ERR_DE = [
    [/^bad state count/, 'ungültige Anzahl Zustände'],
    [/^bad state block: /, 'ungültiger Zustandsblock: '],
    [/^bad symbol count /, 'ungültige Anzahl Symbole: '],
    [/^state (\S+): expected (\d+) chars, got /, 'Zustand $1: $2 Zeichen erwartet, erhalten: '],
    [/^bad write symbol in /, 'ungültiges Schreibsymbol in '],
    [/^bad move in /, 'ungültige Bewegung in '],
    [/^bad next state in /, 'ungültiger Folgezustand in '],
  ];
  function errText(msg) {
    msg = String(msg || '');
    if (lang !== 'de') return msg;
    for (const [re, de] of ERR_DE) if (re.test(msg)) return msg.replace(re, de);
    return msg;
  }

  function showCustom() {
    const s = $('machineIn').value.trim();
    $('pasteErr').textContent = '';
    if (!s) return;
    let tm;
    try { tm = parse(s); } catch (err) { $('pasteErr').textContent = L().err + errText(err.message); return; }
    const LIM = 1e6, r = run(tm, LIM);
    const stop = r.halted || r.undef;
    const e = { machine: s, cls: 'custom', shape: tm.n + 'x' + tm.m, steps: stop ? r.steps : 0, view: 2000,
      note: () => (stop ? L().customHalt(r.steps) : L().customRun(LIM) + ' ' + edVerdictText(edVerdict(tm))) };
    openViewer(e);
  }

  // ---------- step 5a: "Build your own machine" editor ----------
  Object.assign(T.en, {
    edTitle: 'Build your own machine',
    edIntro: 'Pick the number of states and symbols, then fill the table: for every state and read symbol choose what to write, where to move (L/R) and the next state (Z = halt, --- = undefined, also stops). The picture and the verdict update live; the text field below is the standard format and works both ways.',
    edStates: 'States', edSymbols: 'Symbols', edRandom: 'Random machine', edClear: 'Clear', edBig: 'Open in big view',
    edText: 'Machine (standard format)', edState: 'State', edRead: 'read',
    edHalt: n => `Halted after ${fmt(n)} steps.`, edUndef: n => `Reached an undefined transition (---) after ${fmt(n)} steps.`,
    edRun: n => `Still running at the limit of ${fmt(n)} steps.`,
    edProven: d => `Proven: never halts (${d}).`, edUnknown: 'Verdict: unknown (no browser decider could prove it; maybe a bouncer, a counter or something wilder).',
    dCycler: p => `cycler, period ${fmt(p)}`, dTrans: (sh, side) => `translated cycler, moves ${fmt(sh)} ${sh === 1 ? 'cell' : 'cells'} ${side === 'R' ? 'right' : 'left'} per repeat`,
    edRange: 'Editor supports 2-5 states and 2-4 symbols.', edPreview: n => `Preview: first ${fmt(n)} steps.`,
  });
  Object.assign(T.de, {
    edTitle: 'Bau dini eigeni Maschine',
    edIntro: 'Wähl die Anzahl Zustände und Symbole und füll dann die Tabelle: für jeden Zustand und jedes gelesene Symbol wählst du, was geschrieben wird, wohin der Kopf geht (L/R) und den nächsten Zustand (Z = anhalten, --- = undefiniert, hält auch). Bild und Urteil passen sich sofort an; das Textfeld unten ist das Standardformat und funktioniert in beide Richtungen.',
    edStates: 'Zustände', edSymbols: 'Symbole', edRandom: 'Zufallsmaschine', edClear: 'Leeren', edBig: 'Gross anzeigen',
    edText: 'Maschine (Standardformat)', edState: 'Zustand', edRead: 'liest',
    edHalt: n => `Hält nach ${fmt(n)} Schritten an.`, edUndef: n => `Erreicht nach ${fmt(n)} Schritten einen undefinierten Übergang (---).`,
    edRun: n => `Läuft beim Limit von ${fmt(n)} Schritten immer noch.`,
    edProven: d => `Bewiesen: hält nie an (${d}).`, edUnknown: 'Urteil: unbekannt (kein Entscheider im Browser konnte es beweisen; vielleicht ein Pendler, ein Zähler oder etwas Wilderes).',
    dCycler: p => `Zykler, Periode ${fmt(p)}`, dTrans: (sh, side) => `verschobener Zykler, wandert pro Wiederholung ${fmt(sh)} ${sh === 1 ? 'Zelle' : 'Zellen'} nach ${side === 'R' ? 'rechts' : 'links'}`,
    edRange: 'Der Editor kann 2-5 Zustände und 2-4 Symbole.', edPreview: n => `Vorschau: erste ${fmt(n)} Schritte.`,
  });

  // ---------- step 5b: "How far did we get?" ----------
  // Numbers from beaver/out/ (enum-summary.txt, enum-2x4-full-result.json, decided-*/holdouts-* files), 11 Dec 2026.
  // step 5f: (4,2) never 436,278 = 436,276 deciders + 2 hand proofs (beaver/proofs/, step 3s); (2,4) open 101 (holdouts-2x4-3q.txt);
  // step 5g: (2,4) never 231,312 / open 100 (step 3q resume: +1 far-dfs proof 1RB3LA1LA---_2LA0LB2RA0RB; out/holdouts-2x4-3q.txt now 100 lines); (3,3) still 3p numbers (no pass-B merge yet).
  const PROGRESS = [
    { size: '(2,2)', total: 41, halt: 15, never: 26, open: 0 },
    { size: '(3,2)', total: 4057, halt: 1379, never: 2678, open: 0 },
    { size: '(2,3)', total: 2833, halt: 866, never: 1967, open: 0 },
    { size: '(4,2)', total: 620261, halt: 183983, never: 436278, open: 0 },
    // step 5h: (2,4) never 231,315 / open 97 (step 3w: 3 checked bouncer certs with big tape, out/holdouts-2x4-3w.txt); (3,3) step 3v (far pass B 14,189)
    // step 5i: (2,4) never 231,369 / open 43 (steps 3z/3ab/3ac: 54 checked counter certificates, out/totals-2x4-current.json); (3,3) from out/totals-3x3-current.json (step 3ad)
    { size: '(2,4)', total: 348261, halt: 116849, never: 231369, open: 43 },
    // step 3u: (3,3) from out/totals-3x3-current.json (census + 3p far-dfs + 3r pass B 9,266 + 3u bouncer certs 50,119)
    // step 5e: (3,3) from out/census-3x3.json + step 3p (far-dfs pass A, 1e5-step runs: +339 halters, +274,090 never) -> footnote
    // step 5j: (3,3) never 18,936,068 / open 20,622 (step 3aj: bigger-tape bouncer pass 3aa finished, 1,066 checked certs, 0 rejected; out/totals-3x3-current.json)
    { size: '(3,3)', total: 28097533, halt: 9140843, never: 18936068, open: 20622, foot: '*' },
  ];
  Object.assign(T.en, {
    progTitle: 'How far did we get?',
    progIntro: 'Our own results per size (states, symbols): every machine in tree normal form that we enumerated, and how many of them our deciders settled. "Proven never-halting" means a decider found a proof (cycler, translated cycler, backward reasoning, n-gram, bouncer, CTL, FAR); "still open" means none of them managed it yet.',
    progHead: ['Size', 'Machines enumerated', 'Halting', 'Proven never-halting', 'Still open'],
    progShort: ['Size', 'Enumerated', 'Halting', 'Never halts', 'Open'],
    progFoot: '* Machines still running after 100,000 steps count as open (no proof yet).',
    reportLink: 'Read the lab report',
    computing: p => `Computing … ${p} %`,
    progProofs: '<b>(4,2) is fully settled: 0 open.</b> The last two machines, <code>1RB1LB_1RC0RD_1LD1RB_---0LA</code> and <code>1RB0RB_1LB0LC_0LD---_1RD0RA</code>, beat all our deciders, so we proved by hand that they never halt: each grows a block of ones by 3 in a fixed cycle and never reaches its halting rule. The proofs are in <code>beaver/proofs/</code>, and small scripts check every step.',
    progNote: 'For comparison: the <a href="https://bbchallenge.org" target="_blank" rel="noopener">bbchallenge</a> collaboration proved all of BB(5) in 2024 (formally, in Coq). Our deciders are our own reimplementations of such ideas, much smaller and not formally checked.',
  });
  Object.assign(T.de, {
    progTitle: 'Wie weit sind wir gekommen?',
    progIntro: 'Unsere eigenen Resultate pro Grösse (Zustände, Symbole): alle Maschinen in Baum-Normalform, die wir aufgezählt haben, und wie viele davon unsere Entscheider geklärt haben. «Bewiesen, hält nie» heisst, ein Entscheider hat einen Beweis gefunden (Zykler, verschobener Zykler, Rückwärtssuche, N-Gramm, Pendler, CTL, FAR); «noch offen» heisst, das hat noch keiner geschafft.',
    progHead: ['Grösse', 'Aufgezählte Maschinen', 'Hält an', 'Bewiesen, hält nie', 'Noch offen'],
    progShort: ['Grösse', 'Aufgezählt', 'Hält an', 'Hält nie', 'Offen'],
    progFoot: '* Maschinen, die nach 100\'000 Schritten noch laufen, zählen als offen (noch kein Beweis).',
    reportLink: 'Laborbericht lesen',
    computing: p => `Berechne … ${p} %`,
    progProofs: '<b>(4,2) ist vollständig geklärt: 0 offen.</b> Die letzten zwei Maschinen, <code>1RB1LB_1RC0RD_1LD1RB_---0LA</code> und <code>1RB0RB_1LB0LC_0LD---_1RD0RA</code>, hat keiner unserer Entscheider geschafft. Darum haben wir von Hand bewiesen, dass sie nie anhalten: Beide verlängern in einem festen Zyklus einen Block aus Einsen um drei und erreichen ihre Halteregel nie. Die Beweise liegen in <code>beaver/proofs/</code>, kleine Skripte prüfen jeden Schritt.',
    progNote: 'Zum Vergleich: Die Gemeinschaft <a href="https://bbchallenge.org" target="_blank" rel="noopener">bbchallenge</a> hat 2024 ganz BB(5) bewiesen (formal, in Coq). Unsere Entscheider sind eigene Nachbauten solcher Ideen, viel kleiner und nicht formal geprüft.',
  });
  function buildProgress() {
    const tb = $('progTable'); if (!tb) return;
    tb.innerHTML = '';
    const head = document.createElement('tr');
    for (const h of L().progHead) { const th = document.createElement('th'); th.textContent = h; head.appendChild(th); }
    tb.appendChild(head);
    for (const p of PROGRESS) {
      const tr = document.createElement('tr');
      const cells = [p.size + (p.foot ? ' ' + p.foot : ''), fmt(p.total), fmt(p.halt), fmt(p.never), fmt(p.open)];
      cells.forEach((c, i) => { const td = document.createElement(i ? 'td' : 'th'); td.textContent = c; td.dataset.label = L().progShort[i]; if (i === 4) td.className = p.open ? 'open' : 'done'; tr.appendChild(td); });
      tb.appendChild(tr);
    }
  }


  // ---------- step 5c: guided tour (5 hand-picked machines) ----------
  const TOUR = [
    { machine: '1RB1LB_1LA1RZ',
      en: 'Start small: the 2-state champion. It writes four 1s and stops after just 6 steps; no 2-state machine runs longer and still halts.',
      de: 'Klein anfangen: der Champion mit 2 Zuständen. Er schreibt vier Einsen und hält nach nur 6 Schritten an; keine Maschine mit 2 Zuständen läuft länger und hält trotzdem.' },
    { machine: '1RB0RA1LB---_2LA2RB0LA---',
      en: 'A cycler never halts in the most boring way: after step 112 it repeats the exact same tape every 48 steps. Spotting the repeat is a proof.',
      de: 'Ein Zykler hält auf die langweiligste Art nie an: ab Schritt 112 wiederholt er alle 48 Schritte genau dasselbe Band. Die Wiederholung zu finden ist schon ein Beweis.' },
    { machine: '1RB2RB0RB---_2LB3LA1LB2RA',
      en: 'A translated cycler repeats too, but each round shifts 24 cells, so it crawls forever into blank tape. Look for the diagonal stripe.',
      de: 'Ein verschobener Zykler wiederholt sich auch, aber jede Runde um 24 Zellen verschoben, so kriecht er für immer ins leere Band. Achte auf den schrägen Streifen.' },
    { machine: '1RB0RB_1LC0RA_1RA0LD_1LB---',
      en: 'A bouncer («Pendler») sweeps back and forth over a tape that keeps growing. The zigzag never ends, and our decider proves it by finding the pattern in each sweep.',
      de: 'Ein Pendler fährt hin und her über ein Band, das immer weiter wächst. Das Zickzack endet nie, und unser Entscheider beweist das, indem er das Muster in jedem Durchgang findet.' },
    { machine: '1RB1LC_1RC1RB_1RD0LE_1LA1LD_1RZ0LA',
      en: 'The big one: the BB(5) champion runs 47,176,870 steps before it halts. Proving that no 5-state machine beats it took the bbchallenge community until 2024.',
      de: 'Der Grosse: Der BB(5)-Champion läuft 47’176’870 Schritte, bevor er anhält. Zu beweisen, dass ihn keine Maschine mit 5 Zuständen schlägt, hat die Gemeinschaft bbchallenge bis 2024 gedauert.' },
  ];
  Object.assign(T.en, { tourBtn: 'Guided tour', tourHint: '5 machines, from tiny to huge', tourBack: '← Back', tourNext: 'Next →', tourEnd: 'Finish' });
  Object.assign(T.de, { tourBtn: 'Rundgang', tourHint: '5 Maschinen, von winzig bis riesig', tourBack: '← Zurück', tourNext: 'Weiter →', tourEnd: 'Fertig' });
  let tourIdx = -1;
  function tourGo(i) {
    if (i < 0) return;
    if (i >= TOUR.length) { closeViewer(); return; }
    const st = TOUR[i];
    const e = zoo.find(z => z.machine === st.machine);
    if (!e) return;
    tourIdx = i;
    openViewer(e);
  }
  function tourPaint() {
    const box = $('vTour'); if (!box) return;
    if (tourIdx < 0 || !current || current.machine !== TOUR[tourIdx].machine) { box.hidden = true; return; }
    box.hidden = false;
    $('vTourCap').textContent = TOUR[tourIdx][lang === 'de' ? 'de' : 'en'];
    $('tourPos').textContent = (tourIdx + 1) + ' / ' + TOUR.length;
    $('tourBack').disabled = tourIdx === 0;
    $('tourBack').textContent = L().tourBack;
    $('tourNext').textContent = tourIdx === TOUR.length - 1 ? L().tourEnd : L().tourNext;
  }
  function initTour() {
    $('tourBtn').onclick = () => tourGo(0);
    $('tourBack').onclick = () => tourGo(tourIdx - 1);
    $('tourNext').onclick = () => tourGo(tourIdx + 1);
    document.addEventListener('keydown', ev => {
      if (tourIdx < 0 || !current) return;
      const tg = ev.target && ev.target.tagName;
      if (tg === 'INPUT' || tg === 'SELECT' || tg === 'TEXTAREA') return; // slider/zoom keep their own arrow keys
      if (ev.key === 'ArrowRight') { ev.preventDefault(); tourGo(tourIdx + 1); }
      else if (ev.key === 'ArrowLeft') { ev.preventDefault(); tourGo(tourIdx - 1); }
    });
  }

  const ED_LIMIT = 100000, ED_PREVIEW_MAX = 3000;
  let ed = null, edTimer = 0, edLast = null, edBad = false;
  function edFromTM(tm) {
    const cells = [];
    for (let i = 0; i < tm.n * tm.m; i++) cells.push({ w: tm.write[i], d: tm.move[i] > 0 ? 'R' : 'L', nx: tm.next[i] });
    return { n: tm.n, m: tm.m, cells };
  }
  function edFormat(e) {
    const parts = [];
    for (let s = 0; s < e.n; s++) {
      let p = '';
      for (let r = 0; r < e.m; r++) {
        const c = e.cells[s * e.m + r];
        p += c.nx === UNDEF ? '---' : c.w + c.d + (c.nx === HALT ? 'Z' : STATES[c.nx]);
      }
      parts.push(p);
    }
    return parts.join('_');
  }
  function edResize(n, m) {
    const old = ed, cells = [];
    for (let s = 0; s < n; s++) for (let r = 0; r < m; r++) {
      const c = old && s < old.n && r < old.m ? Object.assign({}, old.cells[s * old.m + r]) : { w: 0, d: 'R', nx: UNDEF };
      if (c.w >= m) c.w = m - 1;
      if (c.nx >= n) c.nx = UNDEF;
      cells.push(c);
    }
    ed = { n, m, cells };
  }
  function edRandom() {
    const n = ed.n, m = ed.m, N = n * m, haltAt = 1 + Math.floor(Math.random() * (N - 1));
    const cells = [];
    for (let i = 0; i < N; i++) {
      cells.push({ w: Math.floor(Math.random() * m), d: Math.random() < 0.5 ? 'L' : 'R', nx: i === haltAt ? HALT : Math.floor(Math.random() * n) });
    }
    cells[haltAt].w = 1; cells[haltAt].d = 'R';
    ed = { n, m, cells };
  }
  function mkSelect(opts, val, onch) {
    const sel = document.createElement('select');
    for (const [v, t] of opts) { const o = document.createElement('option'); o.value = String(v); o.textContent = t; sel.appendChild(o); }
    sel.value = String(val); sel.onchange = () => onch(sel.value);
    return sel;
  }
  function edBuildTable() {
    const tb = $('edTable'); tb.innerHTML = '';
    const head = document.createElement('tr');
    const th0 = document.createElement('th'); th0.textContent = L().edState; head.appendChild(th0);
    for (let r = 0; r < ed.m; r++) { const th = document.createElement('th'); th.textContent = L().edRead + ' ' + r; head.appendChild(th); }
    tb.appendChild(head);
    const nxOpts = [];
    for (let s = 0; s < ed.n; s++) nxOpts.push([s, STATES[s]]);
    nxOpts.push([HALT, 'Z'], [UNDEF, '---']);
    const wOpts = []; for (let r = 0; r < ed.m; r++) wOpts.push([r, String(r)]);
    for (let s = 0; s < ed.n; s++) {
      const tr = document.createElement('tr');
      const th = document.createElement('th'); th.textContent = STATES[s];
      th.style.color = 'rgb(' + ST[s % ST.length].join(',') + ')'; tr.appendChild(th);
      for (let r = 0; r < ed.m; r++) {
        const c = ed.cells[s * ed.m + r], td = document.createElement('td');
        if (c.nx === UNDEF) td.className = 'undef';
        td.append(
          mkSelect(wOpts, c.w, v => { c.w = +v; edChanged(); }),
          mkSelect([['L', 'L'], ['R', 'R']], c.d, v => { c.d = v; edChanged(); }),
          mkSelect(nxOpts, c.nx, v => { c.nx = +v; td.className = c.nx === UNDEF ? 'undef' : ''; edChanged(); }));
        tr.appendChild(td);
      }
      tb.appendChild(tr);
    }
  }
  function edSync(fromText) {
    $('edStates').value = String(ed.n); $('edSymbols').value = String(ed.m);
    if (!fromText) { $('edTxt').value = edFormat(ed); $('edErr').textContent = ''; edBad = false; }
    edBuildTable();
    edSchedule();
  }
  function edChanged() { $('edTxt').value = edFormat(ed); $('edErr').textContent = ''; edBad = false; edSchedule(); }
  function edSchedule() { clearTimeout(edTimer); edTimer = setTimeout(edUpdate, 150); }

  // Verdict for a parsed machine: simulation up to ED_LIMIT, then the ported (sound) deciders.
  function edVerdict(tm) {
    const r = run(tm, ED_LIMIT);
    const v = { r, kind: r.halted ? 'halt' : r.undef ? 'undef' : 'run', proof: null };
    const D = typeof window !== 'undefined' ? window.BeaverDeciders : null;
    if (v.kind === 'run' && D) {
      const c = D.decideCycler(tm);
      if (c) v.proof = L().dCycler(c.period);
      else {
        const t = D.decideTranslated(tm);
        if (t) v.proof = L().dTrans(t.shift, t.side);
      }
    }
    return v;
  }
  function edVerdictText(v) {
    const first = v.kind === 'halt' ? L().edHalt(v.r.steps) : v.kind === 'undef' ? L().edUndef(v.r.steps) : L().edRun(ED_LIMIT);
    if (v.kind !== 'run') return first;
    return first + ' ' + (v.proof ? L().edProven(v.proof) : L().edUnknown);
  }
  function edUpdate() {
    edTimer = 0;
    const s = edFormat(ed);
    let tm;
    try { tm = parse(s); } catch (err) { edClearOut(); $('edErr').textContent = L().err + errText(err.message); return; }
    const v = edVerdict(tm);
    const steps = v.kind === 'run' ? ED_PREVIEW_MAX : Math.min(v.r.steps, ED_PREVIEW_MAX);
    const box = $('edPrevWrap');
    const maxW = Math.max(120, Math.min(600, Math.floor((box.clientWidth || 340) * (window.devicePixelRatio || 1))));
    const img = render(tm, steps, maxW, 400);
    draw($('edCanvas'), img);
    edLast = { s, v, tm };
    $('edVerdict').textContent = edVerdictText(v);
    $('edVerdict').className = 'edverdict ' + (v.kind !== 'run' ? 'halt' : v.proof ? 'proven' : 'unknown');
    $('edInfo').textContent = L().edPreview(img.pre.steps) + ' ' + L().info(img.pre, img);
  }
  // step 5b: wipe the old verdict + preview when the text box holds no valid machine.
  function edClearOut() {
    clearTimeout(edTimer); edTimer = 0; edLast = null; edBad = true;
    $('edVerdict').textContent = ''; $('edVerdict').className = 'edverdict';
    $('edInfo').textContent = '';
    const cv = $('edCanvas'); cv.width = 0; cv.height = 0;
  }
  function edFromText() {
    const s = $('edTxt').value.trim();
    let tm;
    if (!s) { edClearOut(); return; }
    try { tm = parse(s); } catch (err) { edClearOut(); $('edErr').textContent = L().err + errText(err.message); return; }
    if (tm.n < 2 || tm.n > 5 || tm.m < 2 || tm.m > 4) { edClearOut(); $('edErr').textContent = L().edRange; return; }
    $('edErr').textContent = ''; edBad = false;
    ed = edFromTM(tm);
    edSync(true);
  }
  function edOpenBig() {
    if (edBad) return;
    const s = edFormat(ed);
    let tm; try { tm = parse(s); } catch (err) { return; }
    const v = edLast && edLast.s === s ? edLast.v : edVerdict(tm);
    const stop = v.kind !== 'run';
    openViewer({ machine: s, cls: 'custom', shape: tm.n + 'x' + tm.m, steps: stop ? v.r.steps : 0, view: 2000,
      note: () => edVerdictText(edVerdict(tm)) });
  }
  function edLang() { if (ed) { edBuildTable(); if (edLast && !edBad) edUpdate(); else if (edBad) edFromText(); } }
  function initEditor() {
    if (!$('edTable')) return;
    const so = $('edStates'), sy = $('edSymbols');
    for (let n = 2; n <= 5; n++) so.appendChild(new Option(String(n), String(n)));
    for (let m = 2; m <= 4; m++) sy.appendChild(new Option(String(m), String(m)));
    ed = edFromTM(parse('1RB1LB_1LA1RZ'));
    so.onchange = () => { edResize(+so.value, ed.m); edSync(); };
    sy.onchange = () => { edResize(ed.n, +sy.value); edSync(); };
    $('edRandom').onclick = () => { edRandom(); edSync(); };
    $('edClear').onclick = () => { edResize(ed.n, ed.m); ed.cells.forEach(c => { c.w = 0; c.d = 'R'; c.nx = UNDEF; }); edSync(); };
    $('edBig').onclick = edOpenBig;
    $('edTxt').oninput = () => { clearTimeout(edTimer); edTimer = setTimeout(edFromText, 250); };
    edSync();
  }

  function init() {
    $('lang').onclick = () => { lang = lang === 'de' ? 'en' : 'de'; try { localStorage.setItem('playbot-lang', lang); } catch (e) { /* ignore */ } applyLang(); };
    $('vClose').onclick = closeViewer;
    $('viewer').onclick = ev => { if (ev.target === $('viewer')) closeViewer(); };
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && current) closeViewer(); });
    $('vSlider').oninput = () => { $('vSteps').textContent = fmt(sliderToSteps(+$('vSlider').value)); clearTimeout(rTimer); rTimer = setTimeout(() => renderBig(), 120); };
    $('vZoom').onchange = applyZoom;
    let zTimer = 0;
    window.addEventListener('resize', () => { if (current) { clearTimeout(zTimer); zTimer = setTimeout(applyZoom, 100); } });
    $('showBtn').onclick = showCustom;
    $('machineIn').onkeydown = ev => { if (ev.key === 'Enter') showCustom(); };
    initEditor();
    initTour();
    applyLang();
    fetch('data/zoo.json').then(r => r.json()).then(d => { zoo = d.machines || []; buildChips(); buildGrid(); })
      .catch(err => { $('grid').textContent = 'zoo.json: ' + err.message; });
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  }
  if (typeof module !== 'undefined') module.exports = { parse, run, render, renderJob, edFormat, edFromTM };
})();
