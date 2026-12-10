'use strict';
// Beaver Zoo web gallery (Biberzoo step 4a). Static, no build step, no external libraries.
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
  function render(tm, steps, maxW, maxH) {
    const pre = run(tm, steps);
    const count = pre.steps, cols = pre.headMax - pre.headMin + 1;
    const cw = Math.max(1, Math.ceil(cols / maxW)), W = Math.ceil(cols / cw);
    const k = Math.max(1, Math.ceil((count + 1) / maxH)), H = Math.floor(count / k) + 1 + (count % k ? 1 : 0);
    const px = new Uint8ClampedArray(W * H * 4);
    const tape = new Uint8Array(cols);
    const m = tm.m;
    let head = -pre.headMin, s = 0, row = 0;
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
    let t = 0;
    for (; t < count; t++) {
      if (t % k === 0) snap(s);
      const i = s * m + tape[head], nx = tm.next[i];
      if (nx === UNDEF) { t++; break; }
      tape[head] = tm.write[i];
      if (nx === HALT) { t++; break; }
      head += tm.move[i]; s = nx;
    }
    if (row < H) snap(pre.halted || pre.undef ? -1 : s);
    return { W, H: row, px: px.subarray(0, row * W * 4), k, cw, pre, cols };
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
      intro: 'A <b>busy beaver</b> is the Turing machine with n states (and m symbols) that runs the longest on a blank tape and still halts. These numbers grow faster than any computable function, so each new value is a small event: <b>BB(5) = 47,176,870</b> steps was proven in 2024 by the <a href="https://bbchallenge.org" target="_blank" rel="noopener">bbchallenge</a> collaboration. Every picture here is a space-time diagram: time runs downwards, each row is the tape, colours are symbols and the bright tinted pixel is the head (its colour shows the state).',
      footer: 'Playbot Beaver Zoo, step 4a. Machines from our own enumeration and deciders (out/ files). Data: bbchallenge format.',
      cls: { champion: 'Champions', halter: 'Halters', cycler: 'Cyclers', translated: 'Translated cyclers', bouncer: 'Bouncers', backward: 'Backward-decided', ngram: 'N-gram-decided', holdout: 'Open holdouts', custom: 'Your machine' },
      info: (r, img) => `${fmt(r.steps)} steps · ${r.halted ? 'halted' : r.undef ? 'reached undefined transition' : 'still running'} · ${fmt(r.sigma)} non-zero cells · tape ${fmt(img.cols)} cells` + (img.k > 1 ? ` · every ${fmt(img.k)}th row shown` : '') + (img.cw > 1 ? ` · ${img.cw} cells per pixel` : ''),
      customHalt: n => `Halts after ${fmt(n)} steps.`, customRun: n => `Did not halt within ${fmt(n)} steps (no verdict yet: deciders come later).`,
      err: 'Cannot read machine: ',
    },
    de: {
      title: 'Biberzoo', show: 'Zeigen', pasteLabel: 'Beliebige Maschine im Standardformat einfügen (z. B. 1RB1LB_1LA1RZ)',
      steps: 'Schritte', zoom: 'Zoom', all: 'Alle',
      intro: 'Ein <b>fleissiger Biber</b> (Busy Beaver) ist die Turingmaschine mit n Zuständen (und m Symbolen), die auf leerem Band am längsten läuft und trotzdem anhält. Diese Zahlen wachsen schneller als jede berechenbare Funktion, darum ist jeder neue Wert ein kleines Ereignis: <b>BB(5) = 47’176’870</b> Schritte wurde 2024 von der Gemeinschaft <a href="https://bbchallenge.org" target="_blank" rel="noopener">bbchallenge</a> bewiesen. Jedes Bild hier ist ein Raum-Zeit-Diagramm: die Zeit läuft nach unten, jede Zeile ist das Band, die Farben sind Symbole und das hell getönte Pixel ist der Kopf (seine Farbe zeigt den Zustand).',
      footer: 'Playbot Biberzoo, Schritt 4a. Maschinen aus unserer eigenen Aufzählung und unseren Entscheidern (Dateien in out/). Daten im bbchallenge-Format.',
      cls: { champion: 'Champions', halter: 'Halter', cycler: 'Zykler', translated: 'Verschobene Zykler', bouncer: 'Bouncer', backward: 'Rückwärts entschieden', ngram: 'N-Gramm entschieden', holdout: 'Offene Fälle', custom: 'Deine Maschine' },
      info: (r, img) => `${fmt(r.steps)} Schritte · ${r.halted ? 'angehalten' : r.undef ? 'undefinierter Übergang erreicht' : 'läuft noch'} · ${fmt(r.sigma)} Zellen ungleich 0 · Band ${fmt(img.cols)} Zellen` + (img.k > 1 ? ` · jede ${fmt(img.k)}. Zeile gezeigt` : '') + (img.cw > 1 ? ` · ${img.cw} Zellen pro Pixel` : ''),
      customHalt: n => `Hält nach ${fmt(n)} Schritten.`, customRun: n => `Hat innert ${fmt(n)} Schritten nicht angehalten (noch kein Urteil: Entscheider folgen später).`,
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

  let queue = [], qTimer = 0;
  function pump() {
    qTimer = 0;
    const job = queue.shift();
    if (!job) return;
    try { draw(job.canvas, render(parse(job.e.machine), thumbSteps(job.e), 160, 160)); } catch (err) { /* skip */ }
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
  let current = null, maxSteps = 1000, rTimer = 0;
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
    renderBig(tm);
  }
  function renderBig(tm) {
    tm = tm || parse(current.machine);
    const steps = sliderToSteps(+$('vSlider').value);
    $('vSteps').textContent = fmt(steps);
    const wrap = document.querySelector('.canvaswrap');
    const maxW = Math.max(200, Math.min(1200, Math.floor((wrap.clientWidth || 360) * (window.devicePixelRatio || 1))));
    const img = render(tm, steps, maxW, 900);
    const cv = $('vCanvas');
    draw(cv, img);
    $('vInfo').textContent = L().info(img.pre, img);
    applyZoom();
  }
  function applyZoom() {
    const cv = $('vCanvas'), z = $('vZoom').value;
    if (z === 'fit') { cv.style.width = '100%'; cv.style.height = 'auto'; }
    else { cv.style.width = cv.width * +z + 'px'; cv.style.height = cv.height * +z + 'px'; }
  }
  function closeViewer() { $('viewer').hidden = true; current = null; document.body.style.overflow = ''; }

  // parse() throws English messages; translate them for de-CH (no 'ß').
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
      note: () => (stop ? L().customHalt(r.steps) : L().customRun(LIM)) };
    openViewer(e);
  }

  function init() {
    $('lang').onclick = () => { lang = lang === 'de' ? 'en' : 'de'; try { localStorage.setItem('playbot-lang', lang); } catch (e) { /* ignore */ } applyLang(); };
    $('vClose').onclick = closeViewer;
    $('viewer').onclick = ev => { if (ev.target === $('viewer')) closeViewer(); };
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && current) closeViewer(); });
    $('vSlider').oninput = () => { $('vSteps').textContent = fmt(sliderToSteps(+$('vSlider').value)); clearTimeout(rTimer); rTimer = setTimeout(() => renderBig(), 120); };
    $('vZoom').onchange = applyZoom;
    $('showBtn').onclick = showCustom;
    $('machineIn').onkeydown = ev => { if (ev.key === 'Enter') showCustom(); };
    applyLang();
    fetch('data/zoo.json').then(r => r.json()).then(d => { zoo = d.machines || []; buildChips(); buildGrid(); })
      .catch(err => { $('grid').textContent = 'zoo.json: ' + err.message; });
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  }
  if (typeof module !== 'undefined') module.exports = { parse, run, render };
})();
