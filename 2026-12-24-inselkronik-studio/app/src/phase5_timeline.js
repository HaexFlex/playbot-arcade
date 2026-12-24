// phase5_timeline.js — Chunk 84/85: Phase-5 Zeitstrahl-Scrubber & Epochen-Lesezeichen
// Chunk 85: direkt an sim.getHistoryJson() (deterministischer WASM-256-Ringpuffer) angebunden;
// WASM major_event-Eintraege werden als Epochen-Marker im Zeitstrahl angezeigt.
// Fallback (ohne Phase-5-Export): sim.history.
// automatische Erkennung von Krisen-/Wendepunkten sowie persistente eigene Epochen-Lesezeichen.

const LS_P5_OPEN = "inselkronik-studio-p5-timeline-open";
const LS_P5_METRIC = "inselkronik-studio-p5-timeline-metric";
const LS_P5_BOOKMARKS = "inselkronik-studio-p5-bookmarks";

const METRIC_OPTS = [
  { id: "gdp", key: "p5MetricGdp", color: "#5cc8ff" },
  { id: "pop", key: "p5MetricPop", color: "#58d68d" },
  { id: "trade", key: "p5MetricTrade", color: "#e7b94c" },
  { id: "unrest", key: "p5MetricUnrest", color: "#f06d6d" },
  { id: "gini", key: "p5MetricGini", color: "#c39bd3" },
];

const lsGet = (k, d = null) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Chunk 85: de-CH-Formatierung (Dezimalkomma, Apostroph-Tausender, echtes Minus U+2212) bzw. EN.
function locNum(v, decimals, lang) {
  const n = Number(v);
  const safe = Number.isFinite(n) ? n : 0;
  const f = 10 ** decimals;
  const r = Math.round(safe * f) / f;
  const neg = r < 0;
  const [intRaw, frac] = Math.abs(r).toFixed(decimals).split(".");
  const en = lang === "en";
  const intPart = intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, en ? "," : "'");
  return (neg ? "\u2212" : "") + intPart + (decimals > 0 ? (en ? "." : ",") + frac : "");
}

function fmtNum(v, decimals = 0, lang = "de-CH") {
  const n = Number(v);
  if (!Number.isFinite(n)) return "0";
  if (Math.abs(n) >= 1e6) return locNum(n / 1e6, 2, lang) + "M";
  if (Math.abs(n) >= 1e4) return locNum(n / 1e3, 1, lang) + "k";
  return locNum(n, decimals > 0 ? decimals : 0, lang);
}

function fmtPct(v, lang = "de-CH") {
  const n = Number(v);
  if (!Number.isFinite(n)) return locNum(0, 1, lang) + " %";
  return locNum(n * 100, 1, lang) + " %";
}

function fmtDelta(cur, live, lang = "de-CH") {
  const a = Number(cur), b = Number(live);
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(b) < 1e-9) return "0 %";
  const pct = ((a - b) / Math.abs(b)) * 100;
  const sign = pct > 0.05 ? "+" : "";
  return sign + locNum(pct, 1, lang) + " %";
}

/** WASM major_event-Typen, die als Epochen-Marker gelten. */
export const P5_MAJOR_EVENTS = Object.freeze({
  war_started: { key: "p5EvWarStarted", color: "#f06d6d" },
  peace_signed: { key: "p5EvPeaceSigned", color: "#58d68d" },
  rebellion: { key: "p5EvRebellion", color: "#f39c12" },
  epoch_advance: { key: "p5EvEpochAdvance", color: "#c39bd3" },
  manual_event: { key: "p5EvManualEvent", color: "#5cc8ff" },
});

/** Normalisiert einen WASM-history_json-Eintrag auf das Zeitstrahl-Format. */
export function normalizeWasmKeyframe(e, giniByTick) {
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const tick = Math.trunc(num(e?.tick));
  return {
    tick,
    year: Math.trunc(num(e?.year)),
    season: Math.trunc(num(e?.season)),
    pop: num(e?.pop),
    gdp: num(e?.real_gdp ?? e?.gdp),
    trade: num(e?.trade_vol ?? e?.trade),
    unrest: num(e?.avg_unrest ?? e?.unrest),
    gini: giniByTick && giniByTick.has(tick) ? giniByTick.get(tick) : 0,
    activeWars: Math.trunc(num(e?.active_wars)),
    activeBlockades: Math.trunc(num(e?.active_blockades)),
    totalMigrants: num(e?.total_migrants),
    majorEvent: typeof e?.major_event === "string" ? e.major_event : "",
    source: "wasm",
  };
}

/**
 * Erkennt bis zu 4 signifikante automatische Wendepunkte in einer Historie.
 */
export function detectAutoEpochs(history) {
  if (!Array.isArray(history) || history.length < 3) return [];
  const marks = [];
  let maxUnrestIdx = 0, maxGdpIdx = 0, maxTradeIdx = 0, worstDropIdx = -1, worstDropPct = 0;

  for (let i = 0; i < history.length; i++) {
    const h = history[i];
    if ((h.unrest ?? 0) > (history[maxUnrestIdx].unrest ?? 0)) maxUnrestIdx = i;
    if ((h.gdp ?? 0) > (history[maxGdpIdx].gdp ?? 0)) maxGdpIdx = i;
    if ((h.trade ?? 0) > (history[maxTradeIdx].trade ?? 0)) maxTradeIdx = i;
    if (i > 0) {
      const prevGdp = Number(history[i - 1].gdp) || 0;
      const curGdp = Number(h.gdp) || 0;
      if (prevGdp > 1e-6) {
        const drop = (curGdp - prevGdp) / prevGdp;
        if (drop < worstDropPct) { worstDropPct = drop; worstDropIdx = i; }
      }
    }
  }

  const usedTicks = new Set();
  const pushMark = (idx, kind, labelKey, color) => {
    if (idx < 0 || idx >= history.length) return;
    const h = history[idx];
    if (usedTicks.has(h.tick)) return;
    usedTicks.add(h.tick);
    marks.push({ idx, tick: h.tick, year: h.year, kind, labelKey, color });
  };

  if ((history[maxUnrestIdx].unrest ?? 0) >= 0.05) pushMark(maxUnrestIdx, "crisis", "p5AutoPeakUnrest", "#f06d6d");
  if (worstDropIdx > 0 && worstDropPct <= -0.02) pushMark(worstDropIdx, "recession", "p5AutoGdpDrop", "#f39c12");
  pushMark(maxGdpIdx, "boom", "p5AutoPeakGdp", "#5cc8ff");
  pushMark(maxTradeIdx, "trade", "p5AutoPeakTrade", "#e7b94c");

  marks.sort((a, b) => a.tick - b.tick);
  return marks;
}

export class Phase5Timeline {
  constructor(ui) {
    this.ui = ui;
    this.sim = ui.sim;
    this.open = lsGet(LS_P5_OPEN, "0") === "1";
    const storedMetric = lsGet(LS_P5_METRIC, "gdp");
    this.metric = METRIC_OPTS.some((m) => m.id === storedMetric) ? storedMetric : "gdp";
    this.scrubIndex = null; // null = Live
    this.bookmarks = this._loadBookmarks();
  }

  t(k) { return this.ui.t(k); }

  get lang() { return this.ui?.lang === "en" ? "en" : "de-CH"; }

  /**
   * Chunk 85: Zeitstrahl-Daten direkt aus dem deterministischen WASM-Ringpuffer (sim.getHistoryJson()).
   * Ohne Phase-5-Export bzw. im Fallback-Modus: bisherige JS-Historie sim.history.
   */
  _history() {
    const sim = this.sim;
    if (sim && typeof sim.getHistoryJson === "function" && sim.mode === "wasm" && (typeof sim.hasPhase5 !== "function" || sim.hasPhase5())) {
      const raw = sim.getHistoryJson();
      if (Array.isArray(raw) && raw.length) {
        const giniByTick = new Map();
        for (const h of sim.history || []) if (Number.isFinite(Number(h.gini))) giniByTick.set(h.tick, Number(h.gini));
        this.source = "wasm";
        return raw.filter((e) => e && typeof e === "object").map((e) => normalizeWasmKeyframe(e, giniByTick));
      }
    }
    this.source = "js";
    return (sim?.history || []).map((h) => ({ ...h, majorEvent: h.majorEvent || "", source: "js" }));
  }

  /** WASM major_event-Eintraege als Epochen-Marker (ohne world_init). */
  _wasmEventMarks(hist) {
    const out = [];
    hist.forEach((h, idx) => {
      const meta = P5_MAJOR_EVENTS[h.majorEvent];
      if (meta) out.push({ idx, tick: h.tick, year: h.year, kind: h.majorEvent, labelKey: meta.key, color: meta.color, wasm: true });
    });
    return out;
  }

  _seedKey() {
    return String(this.sim?.seed ?? 42001);
  }

  _loadBookmarks() {
    try {
      const parsed = JSON.parse(lsGet(LS_P5_BOOKMARKS, "{}"));
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch { return {}; }
  }

  _saveBookmarks() {
    lsSet(LS_P5_BOOKMARKS, JSON.stringify(this.bookmarks));
  }

  _currentBookmarks() {
    const list = this.bookmarks[this._seedKey()];
    return Array.isArray(list) ? list : [];
  }

  mount() {
    const bottomBar = document.getElementById("bottomBar");
    const statusRight = bottomBar?.querySelector(".status-right") || bottomBar?.querySelector(".status-strip");
    if (!bottomBar || !statusRight) return;

    // Toggle-Button in der Status-Leiste (kein Einfluss auf Topbar/.clock-badge)
    const toggleBtn = document.createElement("button");
    toggleBtn.id = "p5TimelineToggleBtn";
    toggleBtn.type = "button";
    toggleBtn.className = "btn sm p5-tl-toggle";
    toggleBtn.setAttribute("aria-expanded", String(this.open));
    toggleBtn.addEventListener("click", () => this.setOpen(!this.open));
    statusRight.prepend(toggleBtn);
    this.toggleBtn = toggleBtn;

    // Zeitstrahl-Panel innerhalb der unteren Leiste (oberhalb von #chronicleList)
    const drawer = document.createElement("div");
    drawer.id = "p5TimelineDrawer";
    drawer.className = "p5-tl-drawer";
    drawer.hidden = !this.open;
    drawer.innerHTML =
      '<div class="p5-tl-head">' +
        '<div class="p5-tl-controls">' +
          '<button id="p5TimelineLiveBtn" type="button" class="btn sm p5-tl-live active"></button>' +
          '<select id="p5TimelineMetric" class="tb-select p5-tl-select" aria-label="Timeline metric"></select>' +
          '<input id="p5TimelineSlider" class="p5-tl-slider" type="range" min="0" max="0" step="1" value="0">' +
          '<button id="p5AddBookmarkBtn" type="button" class="btn sm"></button>' +
        '</div>' +
        '<div id="p5TimelineReadout" class="p5-tl-readout"></div>' +
      '</div>' +
      '<div class="p5-tl-body">' +
        '<div id="p5TimelineSpark" class="p5-tl-spark"></div>' +
        '<div id="p5TimelineMarks" class="p5-tl-marks"></div>' +
      '</div>';

    const chronicle = document.getElementById("chronicleList");
    bottomBar.insertBefore(drawer, chronicle || null);
    this.drawer = drawer;
    this.liveBtn = drawer.querySelector("#p5TimelineLiveBtn");
    this.metricSel = drawer.querySelector("#p5TimelineMetric");
    this.slider = drawer.querySelector("#p5TimelineSlider");
    this.addBmBtn = drawer.querySelector("#p5AddBookmarkBtn");
    this.readout = drawer.querySelector("#p5TimelineReadout");
    this.sparkHost = drawer.querySelector("#p5TimelineSpark");
    this.marksHost = drawer.querySelector("#p5TimelineMarks");

    this.liveBtn.addEventListener("click", () => {
      this.scrubIndex = null;
      this.update();
    });
    this.metricSel.addEventListener("change", () => {
      this.metric = this.metricSel.value;
      lsSet(LS_P5_METRIC, this.metric);
      this.update();
    });
    this.slider.addEventListener("input", () => {
      const hist = this._history();
      const idx = Number(this.slider.value);
      this.scrubIndex = (idx >= hist.length - 1) ? null : Math.max(0, idx);
      this.update();
    });
    this.addBmBtn.addEventListener("click", () => this.addBookmarkAtCurrent());

    this.setOpen(this.open, false);
    this.renderStaticText();
    this.update();
  }

  setOpen(open, persist = true) {
    this.open = Boolean(open);
    if (persist) lsSet(LS_P5_OPEN, this.open ? "1" : "0");
    if (this.drawer) this.drawer.hidden = !this.open;
    const bottomBar = document.getElementById("bottomBar");
    if (bottomBar) bottomBar.classList.toggle("p5-tl-open", this.open);
    if (this.toggleBtn) {
      this.toggleBtn.classList.toggle("active", this.open);
      this.toggleBtn.setAttribute("aria-expanded", String(this.open));
    }
    if (this.open) this.update();
  }

  renderStaticText() {
    if (!this.drawer) return;
    this.toggleBtn.textContent = this.t("p5TimelineBtn");
    this.liveBtn.textContent = this.t("p5TimelineLive");
    this.addBmBtn.textContent = this.t("p5AddBookmark");
    this.metricSel.innerHTML = METRIC_OPTS.map(
      (m) => '<option value="' + m.id + '"' + (m.id === this.metric ? " selected" : "") + '>' + esc(this.t(m.key)) + '</option>'
    ).join("");
    this.update();
  }

  onWorldReloaded() {
    this.scrubIndex = null;
    this._lastEpochAdvanceTick = null;
    this.update();
  }

  addBookmarkAtCurrent() {
    const hist = this._history();
    if (!hist.length) return;
    const idx = this.scrubIndex === null ? hist.length - 1 : Math.min(this.scrubIndex, hist.length - 1);
    const entry = hist[idx];
    const key = this._seedKey();
    const list = this._currentBookmarks().slice();
    if (!list.some((b) => b.tick === entry.tick)) {
      list.push({
        id: "bm_" + entry.tick + "_" + Date.now().toString(36),
        tick: entry.tick,
        year: entry.year,
        label: this.t("p5YearShort") + " " + entry.year + " (T" + entry.tick + ")",
      });
      list.sort((a, b) => a.tick - b.tick);
      this.bookmarks[key] = list.slice(-16);
      this._saveBookmarks();
      this.ui.audio?.playSfx("bookmarkSaved");
    }
    this.update();
  }

  deleteBookmark(id) {
    const key = this._seedKey();
    const list = this._currentBookmarks().filter((b) => b.id !== id);
    this.bookmarks[key] = list;
    this._saveBookmarks();
    this.update();
  }

  jumpToTick(tick) {
    const hist = this._history();
    if (!hist.length) return;
    let bestIdx = hist.length - 1;
    let bestDist = Infinity;
    for (let i = 0; i < hist.length; i++) {
      const d = Math.abs(hist[i].tick - tick);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    }
    this.scrubIndex = bestIdx >= hist.length - 1 ? null : bestIdx;
    this.update();
  }

  update() {
    if (!this.drawer) return;
    const hist = this._history();
    const n = hist.length;
    this.drawer.dataset.p5Source = this.source;
    this.drawer.dataset.p5Keyframes = String(n);
    if (this.toggleBtn) {
      const suffix = n > 0 ? " (" + n + ")" : "";
      this.toggleBtn.textContent = this.t("p5TimelineBtn") + suffix;
    }
    let maxEpochTick = -1;
    for (const h of hist) {
      if (h.majorEvent === "epoch_advance" && h.tick > maxEpochTick) maxEpochTick = h.tick;
    }
    if (this._lastEpochAdvanceTick === undefined || this._lastEpochAdvanceTick === null) {
      this._lastEpochAdvanceTick = maxEpochTick;
    } else if (maxEpochTick > this._lastEpochAdvanceTick) {
      this._lastEpochAdvanceTick = maxEpochTick;
      this.ui.audio?.playSfx("epochAdvance");
    }
    if (!this.open) return;

    if (!n) {
      this.slider.min = "0";
      this.slider.max = "0";
      this.slider.value = "0";
      this.readout.textContent = this.t("p5TimelineEmpty");
      this.sparkHost.innerHTML = "";
      this.marksHost.innerHTML = "";
      return;
    }

    const activeIdx = this.scrubIndex === null ? n - 1 : Math.min(Math.max(0, this.scrubIndex), n - 1);
    const isLive = this.scrubIndex === null || activeIdx === n - 1;
    const cur = hist[activeIdx];
    const live = hist[n - 1];

    this.slider.min = "0";
    this.slider.max = String(n - 1);
    this.slider.value = String(activeIdx);
    this.liveBtn.classList.toggle("active", isLive);

    const badge = isLive
      ? '<span class="p5-tl-badge live">' + esc(this.t("p5TimelineLive")) + '</span>'
      : '<span class="p5-tl-badge hist">' + esc(this.t("p5TimelineHistoric")) + '</span>';

    const deltaHtml = isLive
      ? ""
      : ' <span class="p5-tl-delta">(' + esc(this.t("p5VsLive")) + ': ' + esc(fmtDelta(cur[this.metric], live[this.metric], this.lang)) + ')</span>';

    this.readout.innerHTML =
      badge +
      ' <strong>' + esc(this.t("p5YearShort")) + ' ' + cur.year + '</strong> · T' + cur.tick +
      ' · ' + esc(this.t("p5MetricPop")) + ': <b>' + fmtNum(cur.pop, 0, this.lang) + '</b>' +
      ' · ' + esc(this.t("p5MetricGdp")) + ': <b>' + fmtNum(cur.gdp, 0, this.lang) + '</b>' +
      ' · ' + esc(this.t("p5MetricTrade")) + ': <b>' + fmtNum(cur.trade, 0, this.lang) + '</b>' +
      ' · ' + esc(this.t("p5MetricUnrest")) + ': <b>' + fmtPct(cur.unrest, this.lang) + '</b>' +
      (this.source === "wasm"
        ? ' · <span class="p5-tl-src" data-p5-wasm-keyframes="' + n + '">' + esc(this.t("p5WasmKeyframes")) + ': <b>' + n + '</b></span>' +
          (cur.majorEvent && P5_MAJOR_EVENTS[cur.majorEvent] ? ' · <span class="p5-tl-ev">' + esc(this.t(P5_MAJOR_EVENTS[cur.majorEvent].key)) + '</span>' : "") +
          (Number.isFinite(cur.activeBlockades) ? ' · ' + esc(this.t("p5OvBlockades")) + ': <b>' + cur.activeBlockades + '</b>' : "")
        : "") +
      deltaHtml;

    const wasmMarks = this._wasmEventMarks(hist);
    const wasmTicks = new Set(wasmMarks.map((m) => m.tick));
    const autoMarks = wasmMarks.concat(detectAutoEpochs(hist).filter((m) => !wasmTicks.has(m.tick))).sort((a, b) => a.tick - b.tick);
    this.drawer.dataset.p5WasmEvents = String(wasmMarks.length);
    const userMarks = this._currentBookmarks();
    this._renderSparkline(hist, activeIdx, autoMarks, userMarks);
    this._renderMarks(autoMarks, userMarks, cur.tick);
  }

  _renderSparkline(hist, activeIdx, autoMarks, userMarks) {
    const W = 320, H = 34, PAD = 3;
    const meta = METRIC_OPTS.find((m) => m.id === this.metric) || METRIC_OPTS[0];
    const vals = hist.map((h) => Number(h[this.metric]) || 0);
    let minV = Math.min(...vals), maxV = Math.max(...vals);
    if (Math.abs(maxV - minV) < 1e-9) { minV -= 1; maxV += 1; }
    const xOf = (i) => hist.length <= 1 ? W / 2 : PAD + (i / (hist.length - 1)) * (W - PAD * 2);
    const yOf = (v) => H - PAD - ((v - minV) / (maxV - minV)) * (H - PAD * 2);

    const pts = vals.map((v, i) => xOf(i).toFixed(1) + "," + yOf(v).toFixed(1)).join(" ");
    const cx = xOf(activeIdx).toFixed(1);
    const cy = yOf(vals[activeIdx]).toFixed(1);

    const dots = [];
    for (const am of autoMarks) {
      dots.push('<circle cx="' + xOf(am.idx).toFixed(1) + '" cy="' + yOf(vals[am.idx]).toFixed(1) + '" r="2.6" fill="' + am.color + '"/>');
    }
    for (const um of userMarks) {
      const idx = hist.findIndex((h) => h.tick === um.tick);
      if (idx >= 0) {
        dots.push('<rect x="' + (xOf(idx) - 2.2).toFixed(1) + '" y="' + (yOf(vals[idx]) - 2.2).toFixed(1) + '" width="4.4" height="4.4" fill="#ffffff" stroke="#e7b94c" stroke-width="1"/>');
      }
    }

    this.sparkHost.innerHTML =
      '<svg class="p5-tl-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
        '<polyline fill="none" stroke="' + meta.color + '" stroke-width="1.6" points="' + pts + '"/>' +
        '<line x1="' + cx + '" y1="1" x2="' + cx + '" y2="' + (H - 1) + '" stroke="#ffffff" stroke-opacity="0.7" stroke-width="1" stroke-dasharray="2,2"/>' +
        dots.join("") +
        '<circle cx="' + cx + '" cy="' + cy + '" r="3.2" fill="#ffffff" stroke="' + meta.color + '" stroke-width="1.4"/>' +
      '</svg>';
  }

  _renderMarks(autoMarks, userMarks, activeTick) {
    const pills = [];
    for (const am of autoMarks) {
      const act = am.tick === activeTick ? " active" : "";
      pills.push(
        '<button type="button" class="p5-mark-pill auto' + (am.wasm ? " wasm" : "") + act + '" data-p5-jump="' + am.tick + '"' +
          (am.wasm ? ' data-p5-major-event="' + esc(am.kind) + '"' : "") + ' style="--mark-color:' + am.color + '">' +
          '<i class="p5-mark-dot"></i>' + esc(this.t(am.labelKey)) + ' · ' + esc(this.t("p5YearShort")) + ' ' + am.year +
        '</button>'
      );
    }
    for (const um of userMarks) {
      const act = um.tick === activeTick ? " active" : "";
      pills.push(
        '<span class="p5-mark-pill user' + act + '">' +
          '<button type="button" class="p5-mark-go" data-p5-jump="' + um.tick + '">★ ' + esc(um.label) + '</button>' +
          '<button type="button" class="p5-mark-del" data-p5-del="' + esc(um.id) + '" aria-label="Delete">×</button>' +
        '</span>'
      );
    }
    if (!pills.length) {
      this.marksHost.innerHTML = '<span class="p5-marks-empty">' + esc(this.t("p5MarksHint")) + '</span>';
      return;
    }
    this.marksHost.innerHTML = pills.join("");
    this.marksHost.querySelectorAll("[data-p5-jump]").forEach((btn) => {
      btn.addEventListener("click", () => this.jumpToTick(Number(btn.dataset.p5Jump)));
    });
    this.marksHost.querySelectorAll("[data-p5-del]").forEach((btn) => {
      btn.addEventListener("click", () => this.deleteBookmark(btn.dataset.p5Del));
    });
  }
}
