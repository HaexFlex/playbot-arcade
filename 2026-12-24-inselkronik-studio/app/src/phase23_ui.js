// phase23_ui.js — DOM-Controller fuer Inselkronik Studio Phase 23 (v23.0 / UI-v19)
import {
  t23, escapeXml23 as esc, normalizeLang23, cleanText23, localized23,
  formatInt23, formatSignedInt23, formatPctDelta23,
} from "./phase23_i18n.js";
import {
  EpochLedger, TIERS23, TIER_KEYS23, TIER_COLORS23, buildSparkline23,
  formatKpi23, formatKpiDelta23, yearOf23,
} from "./phase23_ledger.js";
import { buildRealmComparison } from "./phase23_compare.js";
import { buildAtlasPostcardSvg } from "./phase23_postcard.js";

export const PHASE23_PANELS = ["ledger", "compare", "postcard"];
const PANEL_IDS = { ledger: "p23LedgerDrawer", compare: "p23CompareDrawer", postcard: "p23PostcardDrawer" };
const SHORTCUTS = { ledger: "E", compare: "V", postcard: "P" };
const REASONS = { initial: "reasonInitial", decade: "reasonDecade", epoch: "reasonEpoch", manual: "reasonManual" };

export const PREVIOUS_OVERLAY_SELECTOR = [
  "#p20OverlayPopover", "#p20LayersPanel", "#settlementLegendPanel",
  "#p21ProvinceSpotlight", "#p21TourPopover", "#p21TourPanel", "#p21OverlayPopover",
  "#p22ChronicleDrawer", "#p22NationCard", "#p22BookmarksPopover",
  ".p20-panel", ".p20-popover", ".p20-overlay",
  ".p21-panel", ".p21-popover", ".p21-overlay",
  ".p22-panel", ".p22-popover", ".p22-overlay",
  "[data-p20-overlay]", "[data-p21-overlay]", "[data-p22-overlay]", "[data-p23-overlay]",
  "[data-studio-overlay]",
].join(",");

function resolveEl(doc, value) {
  return typeof value === "string" ? doc.querySelector(value) : value || null;
}

export class Phase23UI {
  constructor(options = {}) {
    this.document = options.document || document;
    this.window = this.document.defaultView || window;
    this.lang = normalizeLang23(options.lang || "de");
    this.worldName = options.worldName || "Inselkronik";
    this.hostEl = resolveEl(this.document, options.hostEl) || this.document.body;
    this.ledger = options.ledger || new EpochLedger(options.ledgerOptions || {});
    this.snapshot = this.ledger.current;
    this.activePanel = null;
    this.fromYear = null;
    this.toYear = null;
    this.followLatest = true;
    this.nationA = null;
    this.nationB = null;
    this.note = "";
    this.status = null;
    this.previousControllers = (options.previousControllers || []).filter(Boolean);
    this.onFocusProvince = options.onFocusProvince || (() => {});
    this.onCloseOtherPopovers = options.onCloseOtherPopovers || (() => {});
    this.getChronicle = options.getChronicle || null;
    this.panels = {};
    this.buttons = {};
    this._destroyed = false;

    for (const id of Object.values(PANEL_IDS)) this.document.getElementById(id)?.remove();
    this.document.getElementById("p23TopbarButtons")?.remove();

    this.topbarEl = resolveEl(this.document, options.topbarEl) ||
      this.document.querySelector("[data-p23-topbar], .topbar, #topbar");
    this._ownTopbar = false;
    if (!this.topbarEl) {
      this.topbarEl = this.document.createElement("div");
      this.topbarEl.className = "p23-fallback-topbar";
      this.hostEl.appendChild(this.topbarEl);
      this._ownTopbar = true;
    }
    this.navEl = this.document.createElement("nav");
    this.navEl.id = "p23TopbarButtons";
    this.navEl.className = "p23-nav";
    this.topbarEl.appendChild(this.navEl);

    for (const name of PHASE23_PANELS) {
      const btn = this.document.createElement("button");
      btn.type = "button";
      btn.className = "p23-btn p23-topbtn";
      btn.id = "p23Btn" + name[0].toUpperCase() + name.slice(1);
      btn.dataset.p23Open = name;
      btn.setAttribute("aria-controls", PANEL_IDS[name]);
      btn.setAttribute("aria-expanded", "false");
      btn.setAttribute("aria-keyshortcuts", SHORTCUTS[name]);
      btn.addEventListener("click", () => this.toggle(name));
      this.navEl.appendChild(btn);
      this.buttons[name] = btn;

      const panel = this.document.createElement("aside");
      panel.id = PANEL_IDS[name];
      panel.className = "p23-panel p23-" + name;
      panel.hidden = true;
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "false");
      panel.setAttribute("aria-labelledby", PANEL_IDS[name] + "Title");
      this.hostEl.appendChild(panel);
      this.panels[name] = panel;
      panel.addEventListener("click", (e) => this._onClick(e, name));
      panel.addEventListener("change", (e) => this._onChange(e));
      panel.addEventListener("input", (e) => {
        if (e.target.matches("[data-p23-note]")) {
          this.note = cleanText23(e.target.value).slice(0, 160);
          if (e.target.value !== this.note) {
            const pos = e.target.selectionStart;
            e.target.value = this.note;
            if (pos !== null) e.target.setSelectionRange(Math.min(pos, this.note.length), Math.min(pos, this.note.length));
          }
          this._updatePreview();
        }
      });
    }

    this._keyHandler = (e) => this._onKey(e);
    this.window.addEventListener("keydown", this._keyHandler);
    this._layoutHandler = () => this._layout();
    this.window.addEventListener("resize", this._layoutHandler);

    if (this.window.MutationObserver) {
      this._observer = new this.window.MutationObserver((records) => {
        if (!this.activePanel || this._closingOthers) return;
        for (const r of records) {
          const el = r.target;
          if (el.nodeType === 1 && el.matches(PREVIOUS_OVERLAY_SELECTOR) && this._isVisible(el)) {
            this._hideOwn();
            break;
          }
        }
      });
      this._observer.observe(this.document.body, {
        subtree: true, attributes: true, attributeFilter: ["hidden", "class", "style", "open"],
      });
    }
    if (this.window.ResizeObserver) {
      this._resizeObserver = new this.window.ResizeObserver(() => this._layout());
      this._resizeObserver.observe(this.topbarEl);
    }

    if (options.snapshot) this.ingestSnapshot(options.snapshot);
    this.renderAll();
  }

  static mount(options = {}) {
    return new Phase23UI(options);
  }

  _t(key, vars = null) {
    return t23(this.lang, key, vars);
  }

  _isVisible(el) {
    if (!el || el.hidden || !el.isConnected) return false;
    const style = this.window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  }

  _previousOverlays() {
    return Array.from(this.document.querySelectorAll(PREVIOUS_OVERLAY_SELECTOR))
      .filter((el) => !Object.values(this.panels).includes(el));
  }

  _closePrevious() {
    this._closingOthers = true;
    try {
      for (const c of this.previousControllers) {
        if (typeof c.closeAll === "function") c.closeAll();
        else if (typeof c.close === "function") c.close();
      }
      this.onCloseOtherPopovers();
      for (const el of this._previousOverlays()) {
        if (el.tagName === "DIALOG" && el.open) el.close();
        el.hidden = true;
      }
      this._observer?.takeRecords();
    } finally {
      this._closingOthers = false;
    }
  }

  _hideOwn() {
    this.activePanel = null;
    for (const name of PHASE23_PANELS) {
      this.panels[name].hidden = true;
      this.buttons[name].setAttribute("aria-expanded", "false");
      this.buttons[name].classList.remove("active");
    }
  }

  closeAll() {
    const active = this.activePanel;
    const restore = active && this.panels[active].contains(this.document.activeElement);
    this._hideOwn();
    this._closePrevious();
    if (restore) this.buttons[active].focus({ preventScroll: true });
  }

  open(name) {
    if (!PHASE23_PANELS.includes(name)) return false;
    this._hideOwn();
    this._closePrevious();
    this.activePanel = name;
    this.panels[name].hidden = false;
    this.buttons[name].setAttribute("aria-expanded", "true");
    this.buttons[name].classList.add("active");
    this.render(name);
    const body = this.panels[name].querySelector(".p23-body");
    if (body) body.scrollTop = 0;
    this._layout();
    return true;
  }

  toggle(name) {
    if (this.activePanel === name) this.closeAll();
    else this.open(name);
  }

  _onKey(e) {
    if (e.defaultPrevented || e.isComposing) return;
    if (e.key === "Escape") {
      this.closeAll();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const target = e.target;
    const tag = (target?.tagName || "").toLowerCase();
    if (["input", "textarea", "select"].includes(tag) || target?.isContentEditable) return;
    const key = String(e.key || "").toUpperCase();
    const name = PHASE23_PANELS.find((p) => SHORTCUTS[p] === key);
    if (name) {
      e.preventDefault();
      this.toggle(name);
    }
  }

  _layout() {
    if (this._destroyed) return;
    const doc = this.document;
    const h = this.window.innerHeight;
    const topbar = this.topbarEl.closest("header") || this.topbarEl;
    const tr = topbar.getBoundingClientRect();
    let top = tr.height > 0 ? Math.max(0, tr.bottom) + 10 : 64;
    let bottom = 12;
    const obstacles = doc.querySelectorAll(
      "#p4MinimapOverlay, #bottomMapToolbar, #minimap, .minimap, [data-p23-obstacle]"
    );
    for (const el of obstacles) {
      if (!this._isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.top > h / 2) bottom = Math.max(bottom, h - r.top + 10);
      else if (r.bottom < h / 2 && r.bottom + 10 > top) top = r.bottom + 10;
    }
    for (const panel of Object.values(this.panels)) {
      panel.style.setProperty("--p23-top", Math.ceil(top) + "px");
      panel.style.setProperty("--p23-bottom", Math.ceil(bottom) + "px");
    }
  }

  ingestSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== "object") return { recorded: false, reason: "invalid" };
    const result = this.ledger.ingestSnapshot(snapshot);
    this.snapshot = this.ledger.current;
    this._syncState();
    this.renderAll();
    return result;
  }

  update(snapshot) {
    return this.ingestSnapshot(snapshot);
  }

  setLang(lang) {
    this.lang = normalizeLang23(lang);
    this.renderAll();
  }

  pinCurrent() {
    const result = this.ledger.pin(this.snapshot);
    if (result.ok) {
      this.status = { key: "pinned", vars: { y: result.year }, panel: "ledger" };
      if (this.toYear === "current") {
        this.toYear = String(result.year);
        this.followLatest = false;
      }
    } else {
      this.status = { key: "pinFull", vars: null, panel: "ledger" };
    }
    this._syncState();
    this.render("ledger");
    return result;
  }

  swapNations() {
    [this.nationA, this.nationB] = [this.nationB, this.nationA];
    this.render("compare");
  }

  _syncState() {
    const entries = this.ledger.entries;
    const valid = new Set(entries.map((e) => String(e.year)));
    if (this.snapshot) valid.add("current");
    if (!entries.length) {
      this.fromYear = null;
      this.toYear = null;
    } else {
      if (this.fromYear === null || !valid.has(this.fromYear)) this.fromYear = String(entries[0].year);
      if (this.followLatest || this.toYear === null || !valid.has(this.toYear)) {
        this.toYear = String(entries[entries.length - 1].year);
        this.followLatest = true;
      }
    }
    const nations = Array.isArray(this.snapshot?.nations) ? this.snapshot.nations : [];
    const ids = nations.map((n) => String(n.id));
    if (!ids.includes(this.nationA)) this.nationA = ids[0] ?? null;
    if (!ids.includes(this.nationB) || (this.nationB === this.nationA && ids.length > 1)) {
      this.nationB = ids.find((id) => id !== this.nationA) ?? null;
    }
  }

  renderAll() {
    this._syncState();
    this.navEl.setAttribute("aria-label", this._t("navigation"));
    for (const name of PHASE23_PANELS) {
      const label = this._t(name + "Title");
      this.buttons[name].innerHTML = '<span>' + esc(label) + '</span><kbd aria-hidden="true">' + SHORTCUTS[name] + "</kbd>";
      this.buttons[name].title = this._t(name + "Tip");
      this.buttons[name].setAttribute("aria-label", label);
    }
    if (this.activePanel) this.render(this.activePanel);
    // Geschlossene Panels enthalten keine veralteten uebersetzten Texte.
    for (const name of PHASE23_PANELS) {
      if (name !== this.activePanel) this.panels[name].replaceChildren();
    }
    this._layout();
  }

  render(name = this.activePanel) {
    if (!name || !this.panels[name]) return;
    this._syncState();
    const panel = this.panels[name];
    const active = this.document.activeElement;
    const focusKey = panel.contains(active) ? active.getAttribute("data-p23-focus") : null;
    let selection = null;
    if (focusKey && active.matches("input")) selection = [active.selectionStart, active.selectionEnd];
    const oldBody = panel.querySelector(".p23-body");
    const scroll = oldBody ? oldBody.scrollTop : 0;

    let sub = "";
    let body = "";
    let foot = "";
    if (name === "ledger") {
      sub = this._t("ledgerSub", { n: this.ledger.entries.length, max: this.ledger.maxEntries });
      body = this._ledgerHtml();
      foot = '<button type="button" class="p23-btn p23-btn-gold" data-p23-action="export-md" data-p23-focus="export-md"' +
        (this.ledger.entries.length ? "" : " disabled") + ">" + esc(this._t("exportMd")) + "</button>";
    } else if (name === "compare") {
      sub = this._t("compareSub");
      body = this._compareHtml();
    } else {
      sub = this._t("postcardSub");
      body = '<div class="p23-preview" data-p23-preview role="img" aria-label="' + esc(this._t("preview")) + '">' +
        this.getPostcardSvg() + "</div>" +
        '<label class="p23-field p23-note"><span>' + esc(this._t("note")) + '</span>' +
        '<input type="text" class="p23-input" data-p23-note data-p23-focus="note" maxlength="160" value="' +
        esc(this.note) + '" placeholder="' + esc(this._t("notePlaceholder")) + '" /></label>';
      foot = '<button type="button" class="p23-btn p23-btn-gold" data-p23-action="export-svg" data-p23-focus="export-svg"' +
        (this.snapshot ? "" : " disabled") + ">" + esc(this._t("saveSvg")) + "</button>";
    }
    const status = this.status?.panel === name
      ? '<span class="p23-status" role="status">' + esc(this._t(this.status.key, this.status.vars)) + "</span>"
      : '<span class="p23-status" role="status"></span>';

    panel.innerHTML =
      '<header class="p23-head"><div><h2 class="p23-title" id="' + PANEL_IDS[name] + 'Title">' + esc(this._t(name + "Title")) +
      '</h2><div class="p23-sub">' + esc(sub) + '</div></div>' +
      '<button type="button" class="p23-close" data-p23-action="close" data-p23-focus="close" aria-label="' +
      esc(this._t("close")) + '" title="' + esc(this._t("close")) + '">×</button></header>' +
      '<div class="p23-body">' + body + "</div>" +
      (foot ? '<footer class="p23-foot">' + status + foot + "</footer>" : "");

    const newBody = panel.querySelector(".p23-body");
    if (newBody) newBody.scrollTop = scroll;
    if (focusKey) {
      const next = Array.from(panel.querySelectorAll("[data-p23-focus]")).find((el) => el.getAttribute("data-p23-focus") === focusKey);
      if (next) {
        next.focus({ preventScroll: true });
        if (selection && next.matches("input")) next.setSelectionRange(selection[0], selection[1]);
      }
    }
  }

  _epochOptions(selected) {
    let html = this.ledger.entries.map((e) => {
      const reasons = e.reasons.map((r) => this._t(REASONS[r])).join(", ");
      return '<option value="' + esc(e.year) + '"' + (String(e.year) === selected ? " selected" : "") + ">" +
        esc(this._t("year", { y: e.year }) + " · " + reasons) + "</option>";
    }).join("");
    if (this.snapshot) {
      html += '<option value="current"' + (selected === "current" ? " selected" : "") + ">" +
        esc(this._t("current", { y: yearOf23(this.snapshot) })) + "</option>";
    }
    return html;
  }

  _trend(delta) {
    return delta > 0 ? "p23-up" : delta < 0 ? "p23-down" : "p23-flat";
  }

  _ledgerHtml() {
    const c = this.ledger.compare(this.fromYear, this.toYear);
    if (!c) return '<div class="p23-empty">' + esc(this._t("emptyLedger")) + "</div>";
    const L = this.lang;
    const controls =
      '<div class="p23-controls p23-ledger-controls">' +
      '<label class="p23-field"><span>' + esc(this._t("from")) + '</span><select id="p23From" class="p23-input" data-p23-select="from" data-p23-focus="from">' +
      this._epochOptions(this.fromYear) + "</select></label>" +
      '<label class="p23-field"><span>' + esc(this._t("to")) + '</span><select id="p23To" class="p23-input" data-p23-select="to" data-p23-focus="to">' +
      this._epochOptions(this.toYear) + "</select></label>" +
      '<button type="button" id="p23Pin" class="p23-btn p23-btn-gold" data-p23-action="pin" data-p23-focus="pin">' +
      esc(this._t("pin")) + "</button></div>";

    const cards = ["pop", "gdp", "stability", "settlements"].map((key) => {
      const d = c.kpis[key];
      const color = d.delta < 0 ? "#f87171" : d.delta > 0 ? "#6ee7b7" : "#d4b886";
      return '<article class="p23-kpi" data-p23-kpi="' + key + '">' +
        '<div class="p23-label">' + esc(this._t(key)) + "</div>" +
        '<strong class="p23-kpi-value">' + esc(formatKpi23(key, d.after, L)) + "</strong>" +
        '<div class="p23-kpi-before">' + esc(this._t("before")) + ": " + esc(formatKpi23(key, d.before, L)) + "</div>" +
        '<div class="p23-delta ' + this._trend(d.delta) + '">' + esc(formatKpiDelta23(key, d.delta, L)) +
        (d.pct !== null && key !== "stability" ? '<small>' + esc(formatPctDelta23(d.pct, L)) + "</small>" : "") + "</div>" +
        buildSparkline23(c.series[key], { color, label: this._t("spark", { name: this._t(key) }) }) +
        "</article>";
    }).join("");

    const mix = '<section class="p23-section"><h3 class="p23-label">' + esc(this._t("mix")) + '</h3><div class="p23-mix">' +
      TIERS23.map((tier) => {
        const d = c.mix[tier];
        return '<div class="p23-mix-item"><span class="p23-dot" style="background:' + TIER_COLORS23[tier] + '"></span>' +
          '<span>' + esc(this._t(TIER_KEYS23[tier])) + '</span><strong>' + esc(formatInt23(d.after, L)) + "</strong>" +
          '<span class="' + this._trend(d.delta) + '">(' + esc(formatSignedInt23(d.delta, L)) + ")</span></div>";
      }).join("") + "</div></section>";

    const list = (kind, empty) => '<section class="p23-section"><h3 class="p23-label">' + esc(this._t(kind)) + "</h3>" +
      (c[kind].length ? '<div class="p23-provinces">' + c[kind].map((p) =>
        '<button type="button" class="p23-province" data-p23-province="' + esc(p.id) + '" data-p23-kind="' + kind +
        '" data-p23-focus="' + esc(kind + ":" + p.id) + '" title="' + esc(this._t("focusProvince", { name: p.name })) + '">' +
        "<span>" + esc(localized23(p.name, L)) + '</span><strong class="' + this._trend(p.delta) + '">' +
        esc(formatSignedInt23(p.delta, L)) + "</strong></button>"
      ).join("") + "</div>" : '<div class="p23-empty p23-empty-sm">' + esc(this._t(empty)) + "</div>") + "</section>";

    return controls + '<div class="p23-kpi-grid">' + cards + "</div>" + mix +
      '<div class="p23-two">' + list("rising", "noRising") + list("falling", "noFalling") + "</div>";
  }

  _compareHtml() {
    const nations = Array.isArray(this.snapshot?.nations) ? this.snapshot.nations : [];
    if (nations.length < 2) return '<div class="p23-empty">' + esc(this._t("noNations")) + "</div>";
    const c = buildRealmComparison(this.snapshot, this.nationA, this.nationB, this.lang);
    if (!c) return '<div class="p23-empty">' + esc(this._t("noNations")) + "</div>";
    const options = (selected) => nations.map((n) =>
      '<option value="' + esc(n.id) + '"' + (String(n.id) === selected ? " selected" : "") + ">" +
      esc(localized23(n.name || String(n.id), this.lang)) + "</option>").join("");

    const controls = '<div class="p23-controls p23-compare-controls">' +
      '<label class="p23-field"><span>' + esc(this._t("nationA")) + '</span><select id="p23NationA" class="p23-input" data-p23-select="nationA" data-p23-focus="nationA">' +
      options(this.nationA) + "</select></label>" +
      '<button type="button" id="p23Swap" class="p23-btn" data-p23-action="swap" data-p23-focus="swap">' + esc(this._t("swap")) + "</button>" +
      '<label class="p23-field"><span>' + esc(this._t("nationB")) + '</span><select id="p23NationB" class="p23-input" data-p23-select="nationB" data-p23-focus="nationB">' +
      options(this.nationB) + "</select></label></div>";

    const realm = (n, side) => '<div class="p23-realm p23-realm-' + side + '" data-p23-realm="' + side + '">' +
      n.crestSvg + '<div class="p23-realm-info"><strong>' + esc(n.name) + "</strong><span>" +
      esc(this._t("capital", { name: n.capitalName })) + '</span><button type="button" class="p23-btn p23-btn-small" data-p23-capital="' +
      side + '" data-p23-focus="capital-' + side + '"' + (n.capitalId == null ? " disabled" : "") + ">" +
      esc(this._t("focusCapital")) + "</button></div></div>";

    const badge = '<div class="p23-stance-row"><span class="p23-stance p23-stance-' + esc(c.diplomacy.status) +
      '" data-p23-stance="' + esc(c.diplomacy.status) + '">' + esc(this._t("diplomacy")) + ": " +
      esc(c.diplomacy.label) + "</span></div>";

    const metrics = c.metrics.map((m) => {
      const dip = m.key === "diplomacy";
      return '<div class="p23-metric" data-p23-metric="' + m.key + '">' +
        '<div class="p23-metric-head"><span>' + esc(m.label) + '</span><span class="p23-metric-delta">' +
        esc(dip ? this._t("stanceIndex") + ": " + formatInt23(m.a, this.lang) + " / 100" :
          "Δ " + m.formattedDelta + (m.deltaPct !== null && m.key !== "stability" ? " (" + m.formattedPct + ")" : "")) +
        "</span></div>" +
        '<div class="p23-bars">' +
        '<div class="p23-bar-side"><span class="p23-bar-value">' + esc(m.formattedA) + '</span><div class="p23-track p23-track-a" role="meter" aria-label="' +
        esc(c.a.name + " · " + m.label) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(m.ratioA * 100) +
        '"><i style="width:' + (m.ratioA * 100).toFixed(2) + "%;background:" + esc(c.a.color) + '"></i></div></div>' +
        '<div class="p23-bar-side"><div class="p23-track" role="meter" aria-label="' +
        esc(c.b.name + " · " + m.label) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(m.ratioB * 100) +
        '"><i style="width:' + (m.ratioB * 100).toFixed(2) + "%;background:" + esc(c.b.color) + '"></i></div><span class="p23-bar-value p23-right">' +
        esc(m.formattedB) + "</span></div></div></div>";
    }).join("");

    return controls + '<div class="p23-realms">' + realm(c.a, "a") + realm(c.b, "b") + "</div>" + badge +
      '<div class="p23-metrics">' + metrics + "</div>";
  }

  getPostcardSvg() {
    const options = { lang: this.lang, worldName: this.worldName, note: this.note };
    if (this.getChronicle) options.chronicle = this.getChronicle() || [];
    return buildAtlasPostcardSvg(this.snapshot || {}, options);
  }

  _updatePreview() {
    const preview = this.panels.postcard.querySelector("[data-p23-preview]");
    if (preview) preview.innerHTML = this.getPostcardSvg();
  }

  _onChange(e) {
    const key = e.target.getAttribute("data-p23-select");
    if (!key) return;
    const value = e.target.value;
    if (key === "from") this.fromYear = value;
    if (key === "to") {
      this.toYear = value;
      this.followLatest = false;
    }
    if (key === "nationA") {
      if (value === this.nationB) this.nationB = this.nationA;
      this.nationA = value;
    }
    if (key === "nationB") {
      if (value === this.nationA) this.nationA = this.nationB;
      this.nationB = value;
    }
    this.render(this.activePanel);
  }

  _focus(id) {
    if (id == null) return;
    const provinces = [
      ...(this.snapshot?.provinces || []),
      ...this.ledger.entries.flatMap((e) => e.snapshot.provinces || []),
    ];
    const found = provinces.find((p) => String(p.id) === String(id));
    this.onFocusProvince(found ? found.id : id);
  }

  _onClick(e) {
    const target = e.target.closest("button");
    if (!target || target.disabled) return;
    if (target.hasAttribute("data-p23-province")) {
      this._focus(target.getAttribute("data-p23-province"));
      return;
    }
    if (target.hasAttribute("data-p23-capital")) {
      const c = buildRealmComparison(this.snapshot, this.nationA, this.nationB, this.lang);
      const side = target.getAttribute("data-p23-capital");
      if (c) this._focus(c[side].capitalId);
      return;
    }
    switch (target.getAttribute("data-p23-action")) {
      case "close": this.closeAll(); break;
      case "pin": this.pinCurrent(); break;
      case "swap": this.swapNations(); break;
      case "export-md": {
        const content = this.ledger.toMarkdown(this.lang, localized23(this.worldName, this.lang), this.fromYear, this.toYear);
        this._download(content, "text/markdown;charset=utf-8",
          "inselkronik-" + (this.lang === "en" ? "epoch-ledger" : "epochen-bilanz") + ".md", "ledger");
        break;
      }
      case "export-svg":
        this._download('<?xml version="1.0" encoding="UTF-8"?>\n' + this.getPostcardSvg(),
          "image/svg+xml;charset=utf-8",
          "inselkronik-" + (this.lang === "en" ? "postcard" : "postkarte") + "-" + yearOf23(this.snapshot || {}) + ".svg", "postcard");
        break;
    }
  }

  _download(content, type, filename, panel) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = this.document.createElement("a");
    a.href = url;
    a.download = filename;
    this.document.body.appendChild(a);
    a.click();
    a.remove();
    this.window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.status = { key: "exported", panel };
    const el = this.panels[panel].querySelector(".p23-status");
    if (el) el.textContent = this._t("exported");
  }

  destroy() {
    this._destroyed = true;
    this.window.removeEventListener("keydown", this._keyHandler);
    this.window.removeEventListener("resize", this._layoutHandler);
    this._observer?.disconnect();
    this._resizeObserver?.disconnect();
    for (const panel of Object.values(this.panels)) panel.remove();
    this.navEl.remove();
    if (this._ownTopbar) this.topbarEl.remove();
  }
}

export { Phase23UI as Phase23Controller };
