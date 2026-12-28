// phase21_ui.js — Inselkronik Studio Phase 21 (v21.0 / UI-v17):
// DOM-Controller fuer:
//   1) Ansichts-Tiefe im Inspektor (#p21TierBar: Entdecker / Stratege / Vollstudio)
//   2) Provinz-Fokus-Steckbrief (#p21ProvinceSpotlight)
//   3) Optionaler 4-Schritt-Atlas-Rundgang (#p21TourBtn, #p21TourPopover)

import { translatePhase21 } from "./phase21_i18n.js";
import {
  ALL_INSPECTOR_TABS,
  TIER_ORDER,
  normalizeTier,
  getVisibleTabsForTier,
  getHiddenTabCount,
  getNextTier,
} from "./phase21_tiers.js";
import { buildProvinceSpotlightModel } from "./phase21_spotlight.js";
import {
  TOUR_STEPS,
  createTourState,
  startTour,
  nextTourStep,
  prevTourStep,
  closeTour,
} from "./phase21_tour.js";

const STORAGE_TIER_KEY = "playbot-ik-ui-tier";
const STORAGE_TOUR_KEY = "playbot-ik-tour-done";

function escHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export class Phase21Controller {
  constructor(opts = {}) {
    this.doc = opts.document || globalThis.document;
    this.win = opts.window || globalThis.window;
    this.lang = opts.lang === "en" ? "en" : "de";
    this.onZoomProvince = typeof opts.onZoomProvince === "function" ? opts.onZoomProvince : null;
    this.onInspectProvince = typeof opts.onInspectProvince === "function" ? opts.onInspectProvince : null;
    this.onTierChange = typeof opts.onTierChange === "function" ? opts.onTierChange : null;
    this.onCloseOtherPopovers = typeof opts.onCloseOtherPopovers === "function" ? opts.onCloseOtherPopovers : null;

    this.tier = this._loadTier(opts.initialTier);
    this.activeTab = opts.initialTab || "province";
    this.currentProvince = null;
    this.spotlightOpen = false;
    this.tourState = createTourState();
    this._highlightedEl = null;

    this._onKeyDown = (e) => this._handleKeyDown(e);
    this.mount();
  }

  _loadTier(explicit) {
    if (explicit) return normalizeTier(explicit);
    try {
      const saved = this.win?.localStorage?.getItem(STORAGE_TIER_KEY);
      if (saved) return normalizeTier(saved);
    } catch (_) {}
    return "explorer";
  }

  _saveTier(tier) {
    try {
      this.win?.localStorage?.setItem(STORAGE_TIER_KEY, tier);
    } catch (_) {}
  }

  _saveTourDone() {
    try {
      this.win?.localStorage?.setItem(STORAGE_TOUR_KEY, "1");
    } catch (_) {}
  }

  t(key, vars = null) {
    return translatePhase21(key, this.lang, vars);
  }

  mount() {
    this._mountTierBar();
    this._mountSpotlightCard();
    this._mountTourControls();
    this.win.addEventListener("keydown", this._onKeyDown, true);
    this.applyTier();
    this.refreshI18n();
  }

  destroy() {
    this.win.removeEventListener("keydown", this._onKeyDown, true);
    this._clearHighlight();
  }

  setLang(lang) {
    this.lang = lang === "en" ? "en" : "de";
    this.refreshI18n();
    if (this.spotlightOpen && this.currentProvince) {
      this._renderSpotlight();
    }
    if (this.tourState.open) {
      this._renderTour();
    }
  }

  // ---- 1) Ansichts-Tiefe (Entdecker / Stratege / Vollstudio) ----

  _mountTierBar() {
    if (this.doc.getElementById("p21TierBar")) return;
    const rightPanel = this.doc.getElementById("rightPanel");
    const tabsEl = rightPanel?.querySelector(".inspector-tabs");
    if (!rightPanel || !tabsEl) return;

    const bar = this.doc.createElement("div");
    bar.id = "p21TierBar";
    bar.className = "p21-tier-bar";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", this.t("p21_tier_label"));

    const seg = this.doc.createElement("div");
    seg.className = "p21-tier-seg";
    for (const tier of TIER_ORDER) {
      const btn = this.doc.createElement("button");
      btn.type = "button";
      btn.className = "p21-tier-btn";
      btn.dataset.p21Tier = tier;
      btn.addEventListener("click", () => this.setTier(tier));
      seg.appendChild(btn);
    }

    const moreBtn = this.doc.createElement("button");
    moreBtn.type = "button";
    moreBtn.id = "p21TierMoreBtn";
    moreBtn.className = "p21-tier-more";
    moreBtn.addEventListener("click", () => {
      const next = this.tier === "explorer" ? "strategist" : "studio";
      this.setTier(next);
    });

    bar.appendChild(seg);
    bar.appendChild(moreBtn);
    rightPanel.insertBefore(bar, tabsEl);
  }

  setTier(tier, { persist = true } = {}) {
    const next = normalizeTier(tier);
    this.tier = next;
    if (persist) this._saveTier(next);
    this.applyTier();
    if (this.onTierChange) this.onTierChange(next);
  }

  notifyActiveTab(tabId) {
    if (tabId && ALL_INSPECTOR_TABS.includes(tabId)) {
      this.activeTab = tabId;
      this.applyTier();
    }
  }

  applyTier() {
    const visible = new Set(getVisibleTabsForTier(this.tier, this.activeTab));
    const tabBtns = this.doc.querySelectorAll(".inspector-tabs [data-itab]");
    tabBtns.forEach((btn) => {
      const id = btn.dataset.itab;
      const show = !id || visible.has(id);
      btn.classList.toggle("p21-tab-hidden", !show);
      btn.setAttribute("aria-hidden", show ? "false" : "true");
    });

    const bar = this.doc.getElementById("p21TierBar");
    if (bar) {
      bar.dataset.tier = this.tier;
      bar.querySelectorAll("[data-p21-tier]").forEach((btn) => {
        const active = btn.dataset.p21Tier === this.tier;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
      const hiddenCount = getHiddenTabCount(this.tier, this.activeTab);
      const moreBtn = this.doc.getElementById("p21TierMoreBtn");
      if (moreBtn) {
        if (hiddenCount > 0) {
          moreBtn.textContent = this.t("p21_tier_more_tpl", { n: hiddenCount });
          moreBtn.hidden = false;
        } else {
          moreBtn.textContent = this.t("p21_tier_all_shown");
          moreBtn.hidden = true;
        }
      }
    }
  }

  // ---- 2) Provinz-Fokus-Steckbrief ----

  _mountSpotlightCard() {
    if (this.doc.getElementById("p21ProvinceSpotlight")) return;
    const host = this.doc.querySelector(".viewport-wrap") || this.doc.body;
    const card = this.doc.createElement("aside");
    card.id = "p21ProvinceSpotlight";
    card.className = "p21-spotlight";
    card.setAttribute("role", "region");
    card.setAttribute("aria-label", "Provinz-Steckbrief");
    card.hidden = true;
    for (const type of ["pointerdown", "pointerup", "wheel", "dblclick"]) {
      card.addEventListener(type, (ev) => ev.stopPropagation());
    }
    host.appendChild(card);
  }

  showProvinceSpotlight(rawProvince) {
    if (!rawProvince) return;
    if (this.tourState.open) this.closeTour(false);
    if (this.onCloseOtherPopovers) this.onCloseOtherPopovers("p21Spotlight");
    this.currentProvince = rawProvince;
    this.spotlightOpen = true;
    this._renderSpotlight();
  }

  closeProvinceSpotlight() {
    this.spotlightOpen = false;
    const card = this.doc.getElementById("p21ProvinceSpotlight");
    if (card) card.hidden = true;
    this.layout();
  }

  _renderSpotlight() {
    const card = this.doc.getElementById("p21ProvinceSpotlight");
    if (!card || !this.currentProvince) return;
    const m = buildProvinceSpotlightModel(this.currentProvince, this.lang);
    if (!m) return;

    const html =
      '<div class="p21-spot-head">' +
        '<div class="p21-spot-title-wrap">' +
          '<span class="p21-spot-dot" style="background:' + escHtml(m.nationColor) + '"></span>' +
          '<div>' +
            '<div class="p21-spot-name">' + escHtml(m.name) + '</div>' +
            '<div class="p21-spot-sub">' + escHtml(m.nationName) + ' · <span class="p21-spot-tier-badge">' + escHtml(m.tierLabel) + '</span></div>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="p21-spot-close" id="p21SpotCloseBtn" aria-label="' + escHtml(this.t("p21_spot_close")) + '" title="' + escHtml(this.t("p21_spot_close")) + '">×</button>' +
      '</div>' +
      '<div class="p21-spot-grid">' +
        '<div class="p21-spot-kpi"><span class="p21-kpi-lbl">' + escHtml(this.t("p21_spot_pop")) + '</span><span class="p21-kpi-val">' + escHtml(m.popFormatted) + '</span></div>' +
        '<div class="p21-spot-kpi"><span class="p21-kpi-lbl">' + escHtml(this.t("p21_spot_gdp")) + '</span><span class="p21-kpi-val">' + escHtml(m.gdpFormatted) + '</span></div>' +
        '<div class="p21-spot-kpi"><span class="p21-kpi-lbl">' + escHtml(this.t("p21_spot_stability")) + '</span><span class="p21-kpi-val">' + escHtml(m.stabilityFormatted) + '</span></div>' +
        '<div class="p21-spot-kpi"><span class="p21-kpi-lbl">' + escHtml(this.t("p21_spot_trend")) + '</span><span class="p21-kpi-val ' + escHtml(m.trendCls) + '">' + escHtml(m.trendFormatted) + '</span></div>' +
      '</div>' +
      '<div class="p21-spot-sector">' +
        '<span class="p21-kpi-lbl">' + escHtml(this.t("p21_spot_sector")) + ':</span> ' +
        '<span class="p21-sector-val">' + escHtml(m.leadSector) + '</span>' +
      '</div>' +
      '<div class="p21-spot-actions">' +
        '<button type="button" class="p21-btn primary" id="p21SpotZoomBtn">' + escHtml(this.t("p21_spot_zoom")) + '</button>' +
        '<button type="button" class="p21-btn" id="p21SpotInspectBtn">' + escHtml(this.t("p21_spot_inspect")) + '</button>' +
      '</div>';

    card.setAttribute("aria-label", this.t("p21_spot_label"));
    card.dataset.provinceId = String(m.id);
    this._lastSig = JSON.stringify(this.currentProvince) + this.lang;
    if (this._spotlightHtml !== html) {
      this._spotlightHtml = html;
      const focusedId = card.contains(this.doc.activeElement) ? this.doc.activeElement.id : null;
      card.innerHTML = html;
      this._bindSpotlight(card);
      if (focusedId) card.querySelector("#" + focusedId)?.focus({ preventScroll: true });
    }
    card.hidden = false;
    this.layout();
  }

  _bindSpotlight(card) {
    card.querySelector("#p21SpotCloseBtn")?.addEventListener("click", () => this.closeProvinceSpotlight());
    card.querySelector("#p21SpotZoomBtn")?.addEventListener("click", () => {
      if (this.onZoomProvince) this.onZoomProvince(this.currentProvince);
    });
    card.querySelector("#p21SpotInspectBtn")?.addEventListener("click", () => {
      this.notifyActiveTab("province");
      if (this.onInspectProvince) this.onInspectProvince(this.currentProvince);
    });
  }

  // ---- 3) Optionaler 4-Schritt-Atlas-Rundgang ----

  _mountTourControls() {
    if (!this.doc.getElementById("p21TourBtn")) {
      const rightTools = this.doc.querySelector("#vpTopHud > .vp-overlay.top-right") || this.doc.querySelector(".topbar .right-tools") || this.doc.querySelector(".topbar");
      if (rightTools) {
        const btn = this.doc.createElement("button");
        btn.type = "button";
        btn.id = "p21TourBtn";
        btn.className = "btn p21-tour-trigger";
        btn.setAttribute("aria-haspopup", "dialog");
        btn.setAttribute("aria-controls", "p21TourPopover");
        btn.addEventListener("click", () => {
          if (this.tourState.open) this.closeTour(false);
          else this.startTour();
        });
        const shortcutsBtn = this.doc.getElementById("shortcutsBtn");
        if (shortcutsBtn && shortcutsBtn.parentElement === rightTools) {
          rightTools.insertBefore(btn, shortcutsBtn);
        } else {
          rightTools.appendChild(btn);
        }
      }
    }

    if (!this.doc.getElementById("p21TourPopover")) {
      const pop = this.doc.createElement("div");
      pop.id = "p21TourPopover";
      pop.className = "p21-tour-popover";
      pop.setAttribute("role", "dialog");
      pop.setAttribute("aria-modal", "false");
      pop.hidden = true;
      this.doc.body.appendChild(pop);
    }
  }

  startTour() {
    if (this.onCloseOtherPopovers) this.onCloseOtherPopovers("p21Tour");
    this.closeProvinceSpotlight();
    this.tourState = startTour(this.tourState);
    this._renderTour();
  }

  nextTourStep() {
    const prev = this.tourState;
    this.tourState = nextTourStep(prev);
    if (!this.tourState.open) {
      if (this.tourState.completed) this._saveTourDone();
      this._hideTour();
    } else {
      this._renderTour();
    }
  }

  prevTourStep() {
    this.tourState = prevTourStep(this.tourState);
    this._renderTour();
  }

  closeTour(markCompleted = false) {
    this.tourState = closeTour(this.tourState, markCompleted);
    if (markCompleted) this._saveTourDone();
    this._hideTour();
  }

  _hideTour() {
    this._clearHighlight();
    const pop = this.doc.getElementById("p21TourPopover");
    if (pop) pop.hidden = true;
    const btn = this.doc.getElementById("p21TourBtn");
    if (btn) btn.setAttribute("aria-expanded", "false");
    this.layout();
  }

  _clearHighlight() {
    if (this._highlightedEl) {
      this._highlightedEl.classList.remove("p21-tour-highlight");
      this._highlightedEl = null;
    }
  }

  _renderTour() {
    const pop = this.doc.getElementById("p21TourPopover");
    if (!pop || !this.tourState.open) return;
    const idx = this.tourState.stepIndex;
    const step = TOUR_STEPS[idx];
    const isFirst = idx === 0;
    const isLast = idx === TOUR_STEPS.length - 1;

    const dots = TOUR_STEPS.map((_, i) =>
      '<span class="p21-tour-dot' + (i === idx ? " active" : i < idx ? " done" : "") + '"></span>'
    ).join("");

    pop.innerHTML =
      '<div class="p21-tour-head">' +
        '<span class="p21-tour-step">' + escHtml(this.t("p21_tour_step_of", { cur: idx + 1, total: TOUR_STEPS.length })) + '</span>' +
        '<button type="button" class="p21-spot-close" id="p21TourCloseBtn" aria-label="' + escHtml(this.t("p21_tour_close")) + '">×</button>' +
      '</div>' +
      '<h3 class="p21-tour-title">' + escHtml(this.t(step.titleKey)) + '</h3>' +
      '<p class="p21-tour-body">' + escHtml(this.t(step.bodyKey)) + '</p>' +
      '<div class="p21-tour-foot">' +
        '<div class="p21-tour-dots">' + dots + '</div>' +
        '<div class="p21-tour-nav">' +
          '<button type="button" class="p21-btn" id="p21TourPrevBtn"' + (isFirst ? " disabled" : "") + '>' + escHtml(this.t("p21_tour_prev")) + '</button>' +
          '<button type="button" class="p21-btn primary" id="p21TourNextBtn">' + escHtml(this.t(isLast ? "p21_tour_done" : "p21_tour_next")) + '</button>' +
        '</div>' +
      '</div>';

    pop.hidden = false;
    pop.dataset.step = String(idx + 1);
    pop.setAttribute("aria-label", this.t(step.titleKey));
    const btn = this.doc.getElementById("p21TourBtn");
    if (btn) btn.setAttribute("aria-expanded", "true");

    this._clearHighlight();
    const target = step.targetSelector.split(",").map((sel) => this.doc.querySelector(sel.trim())).find((el) => {
      if (!el || el.hidden) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }) || null;
    if (target) {
      target.classList.add("p21-tour-highlight");
      this._highlightedEl = target;
    }

    pop.querySelector("#p21TourCloseBtn")?.addEventListener("click", () => this.closeTour(false));
    pop.querySelector("#p21TourPrevBtn")?.addEventListener("click", () => this.prevTourStep());
    pop.querySelector("#p21TourNextBtn")?.addEventListener("click", () => this.nextTourStep());
    this.layout();
  }

  // Platziert schwebende Karten zwischen oberem HUD und unteren Kartenwerkzeugen.
  layout() {
    const stage = this.doc.querySelector(".viewport-wrap");
    if (!stage) return;
    const sr = stage.getBoundingClientRect();
    if (!sr.width || !sr.height) return;
    const mobile = this.win.innerWidth <= 760;
    const visibleRect = (el) => {
      if (!el || el.hidden) return null;
      const cs = this.win.getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") return null;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? r : null;
    };
    const margin = mobile ? 6 : 10;

    const place = (id, el) => {
      let top = sr.top + margin;
      for (const sel of ["#vpTopHud", "#gfxOverlay", "#p4ToolsOverlay"]) {
        const r = visibleRect(this.doc.querySelector(sel));
        if (r) top = Math.max(top, r.bottom + 6);
      }
      const width = mobile ? sr.width - margin * 2 : Math.min(id === "p21TourPopover" ? 312 : 300, sr.width - margin * 2);
      const left = sr.left + margin;
      let bottom = sr.bottom - margin;
      for (const sel of ["#p4MinimapOverlay", ".viewport-wrap > .vp-overlay.bottom-left", ".viewport-wrap > .vp-overlay.bottom-right"]) {
        const r = visibleRect(this.doc.querySelector(sel));
        if (!r) continue;
        const horizontal = Math.min(left + width, r.right) - Math.max(left, r.left) > 0;
        if (horizontal && r.top >= top) bottom = Math.min(bottom, r.top - 6);
      }
      const available = Math.max(60, Math.floor(bottom - top));
      el.style.setProperty("width", Math.floor(width) + "px");
      el.style.setProperty("max-height", available + "px");
      el.style.setProperty("right", "auto");
      el.style.setProperty("bottom", "auto");
      if (id === "p21TourPopover") {
        el.style.setProperty("left", Math.round(left) + "px");
        el.style.setProperty("top", Math.round(top) + "px");
      } else {
        el.style.setProperty("left", Math.round(left - sr.left - stage.clientLeft) + "px");
        el.style.setProperty("top", Math.round(top - sr.top - stage.clientTop) + "px");
      }
      return el.scrollHeight > el.clientHeight + 1;
    };

    stage.classList.remove("p21-compact-docks");
    for (const id of ["p21ProvinceSpotlight", "p21TourPopover"]) {
      const el = this.doc.getElementById(id);
      if (!el || el.hidden) continue;
      const overflow = place(id, el);
      // Mobile mit wenig Platz: Werkzeug-Docks voruebergehend ausblenden,
      // damit Steckbrief bzw. Rundgang vollstaendig sichtbar bleiben.
      if (overflow && mobile) {
        stage.classList.add("p21-compact-docks");
        place(id, el);
      }
    }
  }

  // ---- I18n & Keyboard ----

  refreshI18n() {
    const bar = this.doc.getElementById("p21TierBar");
    if (bar) {
      bar.setAttribute("aria-label", this.t("p21_tier_label"));
      bar.querySelectorAll("[data-p21-tier]").forEach((btn) => {
        const tier = btn.dataset.p21Tier;
        btn.textContent = this.t("p21_tier_" + tier);
        btn.title = this.t("p21_tier_" + tier + "_tip");
      });
    }
    const tourBtn = this.doc.getElementById("p21TourBtn");
    if (tourBtn) {
      tourBtn.textContent = this.t("p21_tour_btn");
      tourBtn.title = this.t("p21_tour_btn_tip");
      tourBtn.setAttribute("aria-label", this.t("p21_tour_btn_tip"));
    }
    this.applyTier();
  }

  _handleKeyDown(e) {
    if (!this.tourState.open && !this.spotlightOpen) return;
    const target = e.target instanceof Element ? e.target : null;
    const modalOpen = [...this.doc.querySelectorAll(".modal-backdrop, #quickSearchOverlay, #shortcutsOverlay")]
      .some((el) => !el.hidden && el.getClientRects().length > 0 && this.win.getComputedStyle(el).display !== "none");
    if (modalOpen) return;
    if (e.key === "Escape") {
      const otherOpen = ["p20OverlayPopover", "p20LayersPanel", "settlementLegendPanel"]
        .some((id) => { const el = this.doc.getElementById(id); return el && !el.hidden; });
      if (otherOpen) return;
      if (this.tourState.open) {
        this.closeTour(false);
        this.doc.getElementById("p21TourBtn")?.focus({ preventScroll: true });
      } else {
        this.closeProvinceSpotlight();
      }
      e.stopPropagation();
      return;
    }
    if (this.tourState.open && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      if (target && target.closest("input, select, textarea, [contenteditable='true']")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "ArrowRight") this.nextTourStep();
      else this.prevTourStep();
    }
  }

  getStateSnapshot() {
    return {
      lang: this.lang,
      tier: this.tier,
      nextTier: getNextTier(this.tier),
      visibleTabs: getVisibleTabsForTier(this.tier, this.activeTab),
      hiddenTabCount: getHiddenTabCount(this.tier, this.activeTab),
      spotlightOpen: this.spotlightOpen,
      tourOpen: this.tourState.open,
      tourStep: this.tourState.stepIndex,
    };
  }
}

// ---- Studio-Integration v21.0 / UI-v17 ----
export function attachPhase21ToStudio(studioUi, viewportAdapter) {
  if (studioUi.phase21) return studioUi.phase21;
  const ui = studioUi;
  const vp = viewportAdapter;
  const mobile = () => window.innerWidth <= 760;
  let inspecting = false;

  const clean = (s) => String(s ?? "").replace(/\u00df/g, "ss").replace(/\u1e9e/g, "SS");

  function provinceData(pid) {
    const s = ui.sim?.snapshot;
    if (!s || pid === null || pid === undefined) return null;
    const id = Number(pid);
    if (!Number.isInteger(id) || id < 0) return null;
    const p = s.provinces?.[id]?.id === id ? s.provinces[id] : s.provinces?.find((x) => x && x.id === id);
    if (!p) return null;
    const nat = s.nations?.[p.owner] || null;
    const info = vp.getSettlementInfoForProvince?.(id) || null;
    const worldProv = vp.world?.provinces?.[id] || null;
    let det = null;
    try { det = ui.sim.getProvinceDetail?.(id) || null; } catch (_) { det = null; }

    // Wachstum: Bevoelkerungsaenderung ueber die letzten bis zu 4 aufgezeichneten Takte.
    let growthPct = 0;
    const hist = ui.sim.getProvinceHistory?.(id);
    const pops = hist?.pop || [];
    if (pops.length >= 2) {
      const from = Number(pops[Math.max(0, pops.length - 1 - 4)]);
      const to = Number(p.pop);
      if (Number.isFinite(from) && from > 0 && Number.isFinite(to)) growthPct = ((to - from) / from) * 100;
    } else if (det && Number.isFinite(Number(det.birth_rate)) && Number.isFinite(Number(det.death_rate))) {
      growthPct = (Number(det.birth_rate) - Number(det.death_rate)) * 100;
    }

    let leadSector = "";
    if (det?.goods) {
      const goods = Object.entries(det.goods)
        .map(([k, g]) => [k, Number(g?.production) || 0])
        .filter(([, v]) => v > 0)
        .sort((a, b) => b[1] - a[1]);
      if (goods.length) {
        const labels = ui.t("goods");
        const label = labels && typeof labels === "object" ? labels[goods[0][0]] : null;
        if (label) leadSector = label;
      }
    }

    const tier = info && Number.isInteger(info.tier) ? info.tier : vp._fallbackSettlementTier?.({ population: p.pop }) ?? 0;
    return {
      id,
      name: clean(worldProv?.name || info?.name || `${ui.t("provLabel")} #${id}`),
      nationName: nat ? clean(ui.nationName(p.owner)) : "",
      nationColor: nat?.color ? `rgb(${nat.color.join(",")})` : "#6a8ba8",
      population: Number(p.pop) || 0,
      gdp: Number(p.gdp) || 0,
      stability: Math.max(0, Math.min(100, (1 - (Number(p.unrest) || 0)) * 100)),
      growthPct,
      settlementTier: tier,
      leadSector: clean(leadSector),
      coords: { x: Number(p.cx), y: Number(p.cy) },
    };
  }

  function closeOtherPopovers() {
    ui.phase24?.hideForOtherPanel();
    ui.phase23?.hideForOtherPanel();
    const p20 = ui.phase20;
    if (p20) {
      p20.overlayPicker.setPopoverOpen(false);
      p20.layersPopover.setPanelOpen(false);
    }
    if (ui.phase22) ui.phase22.closeAll();
    for (const id of ["p20OverlayPopover", "p20LayersPanel", "settlementLegendPanel", "p22ChronicleDrawer", "p22NationCard", "p22BookmarksPopover"]) {
      const el = document.getElementById(id);
      if (el) el.hidden = true;
    }
    const legendToggle = document.getElementById("settlementLegendToggle");
    legendToggle?.setAttribute("aria-expanded", "false");
    legendToggle?.classList.remove("active");
    if (mobile()) {
      const gfxDock = document.getElementById("gfxDock");
      if (gfxDock && !gfxDock.classList.contains("collapsed")) document.getElementById("gfxToggleBtn")?.click();
    }
  }

  function setRightPanel(open) {
    ui.layout.rightCollapsed = !open;
    ui.applyLayout();
  }

  const p21 = new Phase21Controller({
    lang: ui.lang === "en" ? "en" : "de",
    initialTab: ui.activeInspectorTab || "province",
    onZoomProvince: (prov) => {
      vp.focusProvince(prov.id, { distance: 38, zoom2d: 6.5, select: false });
      if (vp.selectedProv !== prov.id) vp.setSelectedProvince(prov.id);
    },
    onInspectProvince: (prov) => {
      inspecting = true;
      try {
        if (vp.selectedProv !== prov.id) vp.setSelectedProvince(prov.id);
        ui.selectInspectorTab("province");
        if (mobile()) {
          const left = ui.layout.leftCollapsed;
          ui.layout.leftCollapsed = true;
          if (!left) ui._markLayoutCustom();
        }
        setRightPanel(true);
        ui.renderProvinceInspector();
        lastSelected = vp.selectedProv ?? null;
        if (mobile()) p21.closeProvinceSpotlight();
        const pane = document.getElementById("pane-province");
        const body = pane?.closest(".inspector-body");
        if (body) body.scrollTop = 0;
        document.querySelector('#rightPanel [data-itab="province"]')?.focus({ preventScroll: true });
      } finally {
        inspecting = false;
      }
    },
    onCloseOtherPopovers: () => {
      closeOtherPopovers();
      if (mobile() && !inspecting) {
        const right = document.getElementById("rightPanel");
        if (right && !right.classList.contains("collapsed")) setRightPanel(false);
      }
    },
    onTierChange: () => {
      // Beim Wechsel auf eine kleinere Ansichtstiefe bleibt der aktive Tab sichtbar.
      p21.notifyActiveTab(ui.activeInspectorTab || "province");
    },
  });

  let lastSelected = vp.selectedProv ?? null;

  p21.refreshProvince = () => {
    if (!p21.spotlightOpen || !p21.currentProvince) return;
    const data = provinceData(p21.currentProvince.id);
    if (!data) {
      p21.closeProvinceSpotlight();
      return;
    }
    const sig = JSON.stringify(data) + p21.lang;
    if (sig === p21._lastSig && document.getElementById("p21ProvinceSpotlight")?.childElementCount) return;
    p21.currentProvince = data;
    p21._renderSpotlight();
  };

  p21.openForProvince = (pid) => {
    if (inspecting) return;
    const data = provinceData(pid);
    const sidePanel=["p27Panel","p28Panel"].map(id=>document.getElementById(id)).find(e=>e&&!e.hidden&&!e.classList.contains("p29-collapsed"));
    if(data&&sidePanel){
      lastSelected=data.id;
      p21.closeProvinceSpotlight();
      return;
    }
    if (!data) return;
    lastSelected = data.id;
    p21.showProvinceSpotlight(data);
  };

  p21.syncSelection = () => {
    const pid = vp.selectedProv ?? null;
    if (pid === lastSelected) {
      p21.refreshProvince();
      return;
    }
    lastSelected = pid;
    if (pid === null || pid < 0) {
      p21.closeProvinceSpotlight();
      return;
    }
    p21.openForProvince(pid);
  };

  ui.phase21 = p21;

  // Direkte Tab-Aktivierung ueber jeden bestehenden Codepfad erkennen.
  const tabs = document.querySelector("#rightPanel .inspector-tabs");
  const syncTabs = () => {
    const active = tabs?.querySelector("[data-itab].active")?.dataset.itab;
    if (active && active !== p21.activeTab) p21.notifyActiveTab(active);
    else if (tabs && [...tabs.querySelectorAll("[data-itab]")].some((b) => {
      const shouldHide = !getVisibleTabsForTier(p21.tier, p21.activeTab).includes(b.dataset.itab);
      return shouldHide !== b.classList.contains("p21-tab-hidden");
    })) p21.applyTier();
  };
  const tabObserver = new MutationObserver(syncTabs);
  if (tabs) tabObserver.observe(tabs, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });

  // Gegenseitiger Ausschluss mit Phase-20-Popovers und Siedlungslegende.
  const otherIds = ["p20OverlayPopover", "p20LayersPanel", "settlementLegendPanel", "p22ChronicleDrawer", "p22NationCard", "p22BookmarksPopover"];
  const panelObserver = new MutationObserver((records) => {
    const opened = records.some((r) => r.target && !r.target.hidden);
    if (opened) {
      if (p21.spotlightOpen) p21.closeProvinceSpotlight();
      if (p21.tourState.open) p21.closeTour(false);
    }
    p21.layout();
  });
  for (const id of otherIds) {
    const el = document.getElementById(id);
    if (el) panelObserver.observe(el, { attributes: true, attributeFilter: ["hidden"] });
  }

  // Mobile: manuelles Oeffnen des Inspektors schliesst den schwebenden Steckbrief.
  document.getElementById("toggleRightBtn")?.addEventListener("click", () => {
    if (mobile() && !ui.layout.rightCollapsed) {
      p21.closeProvinceSpotlight();
    }
  });

  const stage = document.querySelector(".viewport-wrap");
  const resizeObserver = new ResizeObserver(() => p21.layout());
  if (stage) {
    resizeObserver.observe(stage);
    for (const el of stage.children) {
      if (el.id === "mapCanvas" || el.id === "mapLabels" || el.id === "p21ProvinceSpotlight") continue;
      resizeObserver.observe(el);
    }
  }
  window.addEventListener("resize", () => p21.layout());
  const timer = window.setInterval(() => {
    p21.syncSelection();
    syncTabs();
    if (p21.spotlightOpen || p21.tourState.open) p21.layout();
  }, 400);

  const baseDestroy = p21.destroy.bind(p21);
  p21.destroy = () => {
    baseDestroy();
    tabObserver.disconnect();
    panelObserver.disconnect();
    resizeObserver.disconnect();
    window.clearInterval(timer);
    ui.phase21 = null;
  };

  p21.layout();
  return p21;
}
