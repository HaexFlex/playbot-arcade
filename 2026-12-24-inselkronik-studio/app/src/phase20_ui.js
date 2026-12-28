// phase20_ui.js — Inselkronik Studio Phase 20 (v20.0 / UI-v16):
// Drop-in UI-Controller fuer den kompakten 6-Kategorien-Overlay-Waehler und das Kartenebenen-Popover.
// 100 % rueckwaertskompatibel: alle 44 [data-overlay]-Buttons bleiben im DOM erreichbar.

import { PHASE20_I18N } from "./phase20_i18n.js";
import { isPhase27PickerAvailable, isPhase28PickerAvailable,
  OVERLAY_CATEGORIES,
  ALL_44_OVERLAYS,
  computeCompactVisibleIds,
  filterOverlayCategories,
  availableOverlayCount,
} from "./phase20_overlays.js";
import {
  createLayerVisibilityState,
  normalizeLayerVisibility,
  resolveVisibleThematicPhases,
  detectPresetName,
} from "./phase20_layers.js";

const STORAGE_OVERLAY_MODE = "inselkronik-p20-overlay-mode";
const STORAGE_LAYERS = "inselkronik-p20-layers";

function getP20Text(lang, key) {
  const deDict = PHASE20_I18N["de-CH"] || PHASE20_I18N.de;
  const dict = lang === "en" ? PHASE20_I18N.en : deDict;
  const value = dict?.[key] ?? deDict?.[key] ?? key;
  if (key === "p20_overlays_all_btn" || key === "p20_overlays_expand_btn") return value.replace(/\b(?:44|47|52|58)\b/, String(availableOverlayCount()));
  return value;
}

function safeStorageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore storage quota / privacy errors
  }
}

export function initPhase20OverlayPicker({
  layerBar,
  vpStage,
  getLang = () => "de-CH",
  getOverlayLabel,
  onOverlaySelected,
} = {}) {
  if (!layerBar || !vpStage) {
    throw new Error("initPhase20OverlayPicker requires layerBar and vpStage");
  }

  const allButtons = Array.from(layerBar.querySelectorAll("button[data-overlay]"));
  const buttonById = new Map();
  for (const btn of allButtons) {
    buttonById.set(btn.dataset.overlay, btn);
  }

  let compactMode = safeStorageGet(STORAGE_OVERLAY_MODE) !== "all";
  let popoverOpen = false;
  let searchQuery = "";
  let activeOverlay =
    allButtons.find((b) => b.classList.contains("active"))?.dataset.overlay || "politics";

  const labelFor = (id) => {
    if (typeof getOverlayLabel === "function") {
      const custom = getOverlayLabel(id);
      if (custom) return custom;
    }
    const btn = buttonById.get(id);
    return btn ? btn.textContent.trim() : id;
  };

  // Menu toggle button inside .layer-bar
  const menuBtn = document.createElement("button");
  menuBtn.type = "button";
  menuBtn.id = "p20OverlayMenuBtn";
  menuBtn.className = "seg-btn p20-overlay-menu-btn";
  menuBtn.setAttribute("aria-expanded", "false");
  menuBtn.setAttribute("aria-controls", "p20OverlayPopover");
  layerBar.appendChild(menuBtn);

  // Popover container mounted on vpStage
  const popover = document.createElement("div");
  popover.id = "p20OverlayPopover";
  popover.className = "vp-overlay p20-overlay-popover";
  popover.hidden = true;
  popover.setAttribute("role", "dialog");
  popover.setAttribute("aria-modal", "false");
  popover.innerHTML = [
    '<div class="p20-pop-head">',
    '  <input id="p20OverlaySearch" class="p20-search-input" type="search" autocomplete="off" spellcheck="false" />',
    '  <button type="button" id="p20OverlayModeToggle" class="btn sm p20-mode-btn"></button>',
    '  <button type="button" id="p20OverlayClose" class="p20-close-btn" aria-label="Schliessen">✕</button>',
    "</div>",
    '<div id="p20OverlayCatGrid" class="p20-cat-grid"></div>',
  ].join("");
  vpStage.appendChild(popover);

  const searchInput = popover.querySelector("#p20OverlaySearch");
  const modeToggleBtn = popover.querySelector("#p20OverlayModeToggle");
  const closeBtn = popover.querySelector("#p20OverlayClose");
  const catGrid = popover.querySelector("#p20OverlayCatGrid");

  function applyCompactVisibility() {
    layerBar.classList.toggle("p20-compact", compactMode);
    layerBar.classList.toggle("p20-expanded", !compactMode);
    const visibleSet = new Set(computeCompactVisibleIds(activeOverlay));
    for (const btn of allButtons) {
      const id = btn.dataset.overlay;
      const isActive = id === activeOverlay;
      btn.classList.toggle("active", isActive);
      const keepVisible = !compactMode || visibleSet.has(id);
      btn.classList.toggle("p20-hidden-in-compact", !keepVisible);
      btn.classList.toggle("p20-extra-pill", compactMode && isActive && !visibleSet.has("__none__") && ![
        "terrain", "politics", "economy", "trade", "population", "military",
      ].includes(id));
    }
    updateTexts();
  }

  function renderCategories() {
    const lang = getLang();
    const filtered = filterOverlayCategories(searchQuery, labelFor);
    catGrid.innerHTML = "";
    const fallback27 = document.createElement("div");
    fallback27.id = "p27PickerFallback";
    fallback27.textContent = lang === "en" ? "Cultures & Beliefs: Needs sim Phase 27. Existing views remain available." : "Kulturen & Weltanschauungen: Benötigt Simulation Phase 27. Bestehende Ansichten bleiben nutzbar.";
    const fallback28 = document.createElement("div");
    fallback28.id = "p28PickerFallback";
    fallback28.textContent = lang === "en" ? "Knowledge & Technology: Needs sim Phase 28. Existing views remain available." : "Wissen & Technologie: Benötigt Simulation Phase 28. Bestehende Ansichten bleiben nutzbar.";
    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "p20-empty";
      empty.textContent = getP20Text(lang, "p20_overlays_empty");
      catGrid.appendChild(empty);
      if (!isPhase27PickerAvailable()) catGrid.appendChild(fallback27);
      if (!isPhase28PickerAvailable()) catGrid.appendChild(fallback28);
      return;
    }
    for (const cat of filtered) {
      const sec = document.createElement("section");
      sec.className = "p20-cat-group";
      sec.dataset.category = cat.id;

      const heading = document.createElement("div");
      heading.className = "p20-cat-title";
      heading.textContent = getP20Text(lang, cat.i18nKey);
      const count = document.createElement("span");
      count.className = "p20-cat-count";
      count.textContent = String(cat.overlays.length);
      heading.appendChild(count);
      sec.appendChild(heading);

      const list = document.createElement("div");
      list.className = "p20-cat-items";
      for (const ovId of cat.overlays) {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "p20-ov-item" + (ovId === activeOverlay ? " active" : "");
        item.dataset.p20Overlay = ovId;
        item.textContent = labelFor(ovId);
        item.addEventListener("click", () => {
          selectOverlay(ovId, true);
          setPopoverOpen(false);
        });
        list.appendChild(item);
      }
      sec.appendChild(list);
      catGrid.appendChild(sec);
    }
    if (!isPhase27PickerAvailable()) catGrid.appendChild(fallback27);
      if (!isPhase28PickerAvailable()) catGrid.appendChild(fallback28);
  }

  function updateTexts() {
    const lang = getLang();
    menuBtn.textContent = getP20Text(lang, "p20_overlays_all_btn") + " ▾";
    menuBtn.setAttribute("aria-expanded", String(popoverOpen));
    popover.setAttribute("aria-label", getP20Text(lang, "p20_overlays_all_btn"));
    searchInput.placeholder = getP20Text(lang, "p20_overlays_search_ph");
    searchInput.setAttribute("aria-label", searchInput.placeholder);
    modeToggleBtn.textContent = compactMode
      ? getP20Text(lang, "p20_overlays_expand_btn")
      : getP20Text(lang, "p20_overlays_compact_btn");
    closeBtn.setAttribute("aria-label", lang === "en" ? "Close" : "Schliessen");
    if (popoverOpen) renderCategories();
  }

  function setPopoverOpen(open) {
    if (open) layerBar.dispatchEvent(new CustomEvent("p20-panel-open", { bubbles: true, detail: "overlay" }));
    popoverOpen = Boolean(open);
    popover.hidden = !popoverOpen;
    menuBtn.setAttribute("aria-expanded", String(popoverOpen));
    menuBtn.classList.toggle("active", popoverOpen);
    if (popoverOpen) {
      renderCategories();
      requestAnimationFrame(() => searchInput.focus());
    } else {
      searchQuery = "";
      searchInput.value = "";
    }
  }

  function selectOverlay(ovId, triggerNativeButton = false) {
    if (!ALL_44_OVERLAYS.includes(ovId)) return;
    activeOverlay = ovId;
    applyCompactVisibility();
    if (triggerNativeButton) {
      const nativeBtn = buttonById.get(ovId);
      if (nativeBtn) nativeBtn.click();
    }
    if (typeof onOverlaySelected === "function") {
      onOverlaySelected(ovId);
    }
    if (popoverOpen) renderCategories();
  }

  // Listen to native button clicks on .layer-bar so external/shortcut clicks stay in sync
  const onLayerBarClick = (ev) => {
    const btn = ev.target.closest("button[data-overlay]");
    if (!btn || !layerBar.contains(btn)) return;
    const ovId = btn.dataset.overlay;
    if (ovId && ovId !== activeOverlay) {
      activeOverlay = ovId;
      applyCompactVisibility();
      if (typeof onOverlaySelected === "function") {
        onOverlaySelected(ovId);
      }
      if (popoverOpen) renderCategories();
    }
  };
  layerBar.addEventListener("click", onLayerBarClick);

  const onMenuClick = (ev) => {
    ev.stopPropagation();
    setPopoverOpen(!popoverOpen);
  };
  menuBtn.addEventListener("click", onMenuClick);

  const onModeToggle = () => {
    compactMode = !compactMode;
    safeStorageSet(STORAGE_OVERLAY_MODE, compactMode ? "compact" : "all");
    applyCompactVisibility();
  };
  modeToggleBtn.addEventListener("click", onModeToggle);

  const onCloseClick = () => setPopoverOpen(false);
  closeBtn.addEventListener("click", onCloseClick);

  const onSearchInput = () => {
    searchQuery = searchInput.value;
    renderCategories();
  };
  searchInput.addEventListener("input", onSearchInput);

  searchInput.setAttribute("aria-label", getP20Text(getLang(), "p20_overlays_search_ph"));
  const onSearchKeydown = (ev) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      setPopoverOpen(false);
      menuBtn.focus();
    } else if (ev.key === "Enter") {
      const first = catGrid.querySelector("button[data-p20-overlay]");
      if (first) {
        ev.preventDefault();
        first.click();
      }
    }
  };
  searchInput.addEventListener("keydown", onSearchKeydown);

  const onDocClick = (ev) => {
    if (!popoverOpen) return;
    if (popover.contains(ev.target) || menuBtn.contains(ev.target)) return;
    setPopoverOpen(false);
  };
  document.addEventListener("click", onDocClick);

  const onDocKeydown = (ev) => {
    if (ev.key === "Escape" && popoverOpen) {
      setPopoverOpen(false);
      menuBtn.focus();
    }
  };
  document.addEventListener("keydown", onDocKeydown);

  menuBtn.addEventListener("p26-availability", updateTexts);
  applyCompactVisibility();

  return {
    syncActiveOverlay(ovId) {
      if (ovId && ALL_44_OVERLAYS.includes(ovId)) {
        if (activeOverlay === ovId && buttonById.get(ovId)?.classList.contains("active")) return;
        activeOverlay = ovId;
        applyCompactVisibility();
      }
    },
    setCompactMode(compact) {
      compactMode = Boolean(compact);
      safeStorageSet(STORAGE_OVERLAY_MODE, compactMode ? "compact" : "all");
      applyCompactVisibility();
    },
    isCompactMode: () => compactMode,
    setPopoverOpen,
    refreshTexts: updateTexts,
    destroy() {
      layerBar.removeEventListener("click", onLayerBarClick);
      menuBtn.removeEventListener("click", onMenuClick);
      modeToggleBtn.removeEventListener("click", onModeToggle);
      closeBtn.removeEventListener("click", onCloseClick);
      searchInput.removeEventListener("input", onSearchInput);
      searchInput.removeEventListener("keydown", onSearchKeydown);
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onDocKeydown);
      menuBtn.removeEventListener("p26-availability", updateTexts);
      menuBtn.remove();
      popover.remove();
    },
  };
}

export function initPhase20LayersPopover({
  bottomLeft,
  vpStage,
  viewport,
  getLang = () => "de-CH",
  getActiveOverlay = () => "politics",
  onVisibilityChange,
} = {}) {
  if (!bottomLeft || !vpStage) {
    throw new Error("initPhase20LayersPopover requires bottomLeft and vpStage");
  }

  let visibility = createLayerVisibilityState("atlas");
  const savedRaw = safeStorageGet(STORAGE_LAYERS);
  if (savedRaw) {
    try {
      visibility = normalizeLayerVisibility(visibility, JSON.parse(savedRaw));
    } catch {
      // ignore malformed storage
    }
  }

  let panelOpen = false;

  // Toggle button placed right after #settlementLegendToggle (or before #hoverBadge)
  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.id = "p20LayersToggle";
  toggleBtn.className = "seg-bar p20-layers-toggle";
  toggleBtn.setAttribute("aria-expanded", "false");
  toggleBtn.setAttribute("aria-controls", "p20LayersPanel");
  toggleBtn.innerHTML = '<span class="p20-layers-ico" aria-hidden="true">▤</span><span id="p20LayersToggleLbl"></span>';

  const hoverBadge = bottomLeft.querySelector("#hoverBadge");
  if (hoverBadge) {
    bottomLeft.insertBefore(toggleBtn, hoverBadge);
  } else {
    bottomLeft.appendChild(toggleBtn);
  }

  const panel = document.createElement("div");
  panel.id = "p20LayersPanel";
  panel.className = "vp-overlay p20-layers-panel";
  panel.hidden = true;
  panel.setAttribute("role", "region");
  panel.innerHTML = [
    '<div class="p20-layers-head">',
    '  <span id="p20LayersTitle" class="p20-layers-title"></span>',
    '  <button type="button" id="p20LayersClose" class="p20-close-btn" aria-label="Schliessen">✕</button>',
    "</div>",
    '<div class="p20-preset-row" role="group">',
    '  <button type="button" class="p20-preset-btn" data-p20-preset="atlas"></button>',
    '  <button type="button" class="p20-preset-btn" data-p20-preset="detailed"></button>',
    "</div>",
    '<div class="p20-checks-grid">',
    '  <label class="p20-check"><input type="checkbox" data-p20-layer="settlements" /><span data-p20-i18n="p20_layer_settlements"></span></label>',
    '  <label class="p20-check"><input type="checkbox" data-p20-layer="armies" /><span data-p20-i18n="p20_layer_armies"></span></label>',
    '  <label class="p20-check"><input type="checkbox" data-p20-layer="tradeRoutes" /><span data-p20-i18n="p20_layer_trade"></span></label>',
    '  <label class="p20-check"><input type="checkbox" data-p20-layer="borders" /><span data-p20-i18n="p20_layer_borders"></span></label>',
    '  <label class="p20-check"><input type="checkbox" data-p20-layer="bars" /><span data-p20-i18n="p20_layer_bars"></span></label>',
    "</div>",
    '<div class="p20-thematic-row">',
    '  <span class="p20-thematic-lbl" data-p20-i18n="p20_layer_thematic"></span>',
    '  <div class="p20-thematic-seg" role="group">',
    '    <button type="button" class="p20-seg-opt" data-p20-thematic="auto"></button>',
    '    <button type="button" class="p20-seg-opt" data-p20-thematic="on"></button>',
    '    <button type="button" class="p20-seg-opt" data-p20-thematic="off"></button>',
    "  </div>",
    "</div>",
    '<p id="p20LayersHint" class="p20-layers-hint"></p>',
    '<div id="p20LayersFoot" class="p20-layers-foot"></div>',
  ].join("");
  vpStage.appendChild(panel);

  const toggleLbl = toggleBtn.querySelector("#p20LayersToggleLbl");
  const titleEl = panel.querySelector("#p20LayersTitle");
  const closeBtn = panel.querySelector("#p20LayersClose");
  const hintEl = panel.querySelector("#p20LayersHint");
  const footEl = panel.querySelector("#p20LayersFoot");
  const presetBtns = Array.from(panel.querySelectorAll("[data-p20-preset]"));
  const checkInputs = Array.from(panel.querySelectorAll("[data-p20-layer]"));
  const thematicBtns = Array.from(panel.querySelectorAll("[data-p20-thematic]"));

  function pushToViewport(presetName = null) {
    if (viewport) {
      if (presetName && typeof viewport.applyMapVisualPreset === "function") {
        viewport.applyMapVisualPreset(presetName);
      } else if (typeof viewport.setMapLayerVisibility === "function") {
        viewport.setMapLayerVisibility(visibility);
      }
    }
    safeStorageSet(STORAGE_LAYERS, JSON.stringify(visibility));
    if (typeof onVisibilityChange === "function") {
      onVisibilityChange({ ...visibility });
    }
  }

  function renderState() {
    const lang = getLang();
    const activePreset = detectPresetName(visibility);

    for (const btn of presetBtns) {
      btn.classList.toggle("active", btn.dataset.p20Preset === activePreset);
    }
    for (const inp of checkInputs) {
      inp.checked = Boolean(visibility[inp.dataset.p20Layer]);
    }
    for (const btn of thematicBtns) {
      btn.classList.toggle("active", btn.dataset.p20Thematic === visibility.thematicProps);
    }

    const activeOv = getActiveOverlay();
    const stats = viewport?.getPhase20Stats?.();
    const phases = stats?.visibleThematicLayers || resolveVisibleThematicPhases(visibility, activeOv);
    const phaseNames = phases.map((x) => String(x).replace(/^phase/, ""));
    const phaseLabel =
      phases.length === 0
        ? (lang === "en" ? "0 thematic layers" : "0 Themen-Layer")
        : (lang === "en"
            ? phases.length + " thematic layer(s) (P" + phaseNames.join(", P") + ")"
            : phases.length + " Themen-Layer (P" + phaseNames.join(", P") + ")");
    const presetTxt =
      activePreset === "atlas"
        ? getP20Text(lang, "p20_preset_atlas")
        : activePreset === "detailed"
          ? getP20Text(lang, "p20_preset_detailed")
          : lang === "en"
            ? "Custom"
            : "Individuell";
    footEl.textContent = `${presetTxt} · ${phaseLabel}`;
  }

  function updateTexts() {
    const lang = getLang();
    toggleLbl.textContent = getP20Text(lang, "p20_layers_btn");
    titleEl.textContent = getP20Text(lang, "p20_layers_title");
    panel.setAttribute("aria-label", getP20Text(lang, "p20_layers_title"));
    closeBtn.setAttribute("aria-label", lang === "en" ? "Close" : "Schliessen");
    hintEl.textContent = getP20Text(lang, "p20_layers_hint");

    for (const btn of presetBtns) {
      btn.textContent = getP20Text(
        lang,
        btn.dataset.p20Preset === "atlas" ? "p20_preset_atlas" : "p20_preset_detailed"
      );
    }
    for (const span of panel.querySelectorAll("[data-p20-i18n]")) {
      span.textContent = getP20Text(lang, span.dataset.p20I18n);
    }
    for (const btn of thematicBtns) {
      const m = btn.dataset.p20Thematic;
      btn.textContent = getP20Text(lang, `p20_thematic_${m}`);
    }
    renderState();
  }

  function setPanelOpen(open) {
    if (open) panel.dispatchEvent(new CustomEvent("p20-panel-open", { bubbles: true, detail: "layers" }));
    panelOpen = Boolean(open);
    panel.hidden = !panelOpen;
    toggleBtn.setAttribute("aria-expanded", String(panelOpen));
    toggleBtn.classList.toggle("active", panelOpen);
    if (panelOpen) renderState();
  }

  const onToggleClick = (ev) => {
    ev.stopPropagation();
    setPanelOpen(!panelOpen);
  };
  toggleBtn.addEventListener("click", onToggleClick);

  const onCloseClick = () => setPanelOpen(false);
  closeBtn.addEventListener("click", onCloseClick);

  for (const btn of presetBtns) {
    btn.addEventListener("click", () => {
      const pName = btn.dataset.p20Preset;
      visibility = createLayerVisibilityState(pName);
      pushToViewport(pName);
      renderState();
    });
  }

  for (const inp of checkInputs) {
    inp.addEventListener("change", () => {
      visibility = normalizeLayerVisibility(visibility, {
        [inp.dataset.p20Layer]: inp.checked,
      });
      pushToViewport(null);
      renderState();
    });
  }

  for (const btn of thematicBtns) {
    btn.addEventListener("click", () => {
      visibility = normalizeLayerVisibility(visibility, {
        thematicProps: btn.dataset.p20Thematic,
      });
      pushToViewport(null);
      renderState();
    });
  }

  const onDocClick = (ev) => {
    if (!panelOpen) return;
    if (panel.contains(ev.target) || toggleBtn.contains(ev.target)) return;
    setPanelOpen(false);
  };
  document.addEventListener("click", onDocClick);

  const onDocKeydown = (ev) => {
    if (ev.key === "Escape" && panelOpen) {
      setPanelOpen(false);
      toggleBtn.focus();
    }
  };
  document.addEventListener("keydown", onDocKeydown);

  // Sync initial visibility to viewport without clobbering
  pushToViewport(detectPresetName(visibility) !== "custom" ? detectPresetName(visibility) : null);
  updateTexts();

  return {
    getVisibility: () => ({ ...visibility }),
    applyPreset(name) {
      visibility = createLayerVisibilityState(name);
      pushToViewport(name);
      renderState();
    },
    setPanelOpen,
    refreshTexts: updateTexts,
    syncStats: renderState,
    destroy() {
      toggleBtn.removeEventListener("click", onToggleClick);
      closeBtn.removeEventListener("click", onCloseClick);
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onDocKeydown);
      toggleBtn.remove();
      panel.remove();
    },
  };
}

export function initPhase20UI(opts = {}) {
  let currentOverlay = opts.initialOverlay || "politics";
  const overlayPicker = initPhase20OverlayPicker({
    layerBar: opts.layerBar,
    vpStage: opts.vpStage,
    getLang: opts.getLang,
    getOverlayLabel: opts.getOverlayLabel,
    onOverlaySelected(ovId) {
      currentOverlay = ovId;
      if (opts.viewport && !opts.viewport.overlay) opts.viewport.overlay = ovId;
      layersPopover.syncStats();
      opts.onOverlaySelected?.(ovId);
    },
  });

  const layersPopover = initPhase20LayersPopover({
    bottomLeft: opts.bottomLeft,
    vpStage: opts.vpStage,
    viewport: opts.viewport,
    getLang: opts.getLang,
    getActiveOverlay: () => opts.viewport?.overlay || currentOverlay,
    onVisibilityChange: opts.onVisibilityChange,
  });

  // Mutually exclusive map panels keep the map readable and avoid overlaps.
  const overlayPop = document.getElementById("p20OverlayPopover");
  const layersPop = document.getElementById("p20LayersPanel");
  const legend = document.getElementById("settlementLegendPanel");
  const legendToggle = document.getElementById("settlementLegendToggle");
  const gfx = document.getElementById("gfxOverlay");
  const gfxDock = document.getElementById("gfxDock");
  const gfxToggle = document.getElementById("gfxToggleBtn");
  const stage = opts.vpStage;
  const bottom = opts.bottomLeft;

  function closeLegend() {
    if (legend && !legend.hidden) {
      legend.hidden = true;
      legendToggle?.setAttribute("aria-expanded", "false");
      legendToggle?.classList.remove("active");
    }
  }
  function closeGfxOnMobile() {
    if (window.innerWidth <= 760 && gfxDock && !gfxDock.classList.contains("collapsed")) {
      gfxToggle?.click();
    }
  }

  const openOverlay = overlayPicker.setPopoverOpen;
  overlayPicker.setPopoverOpen = (open) => {
    if (open) {
      layersPopover.setPanelOpen(false);
      closeLegend();
      closeGfxOnMobile();
    }
    openOverlay(open);
    layout();
  };
  const openLayers = layersPopover.setPanelOpen;
  layersPopover.setPanelOpen = (open) => {
    if (open) {
      overlayPicker.setPopoverOpen(false);
      closeLegend();
      closeGfxOnMobile();
    }
    openLayers(open);
    layout();
  };

  const onPanelOpen = (ev) => {
    if (ev.detail === "overlay") openLayers(false);
    if (ev.detail === "layers") openOverlay(false);
    closeLegend();
    closeGfxOnMobile();
    layout();
  };
  document.addEventListener("p20-panel-open", onPanelOpen);

  const onOtherPanelClick = (ev) => {
    const target = ev.target instanceof Element ? ev.target : null;
    if (!target) return;
    if (legendToggle && legendToggle.contains(target)) {
      overlayPicker.setPopoverOpen(false);
      layersPopover.setPanelOpen(false);
      closeGfxOnMobile();
    } else if (gfxToggle && gfxToggle.contains(target) && window.innerWidth <= 760) {
      overlayPicker.setPopoverOpen(false);
      layersPopover.setPanelOpen(false);
      closeLegend();
    }
    requestAnimationFrame(layout);
  };
  document.addEventListener("click", onOtherPanelClick, true);

  function layout() {
    const sr = stage.getBoundingClientRect();
    if (!sr.height) return;
    const br = bottom.getBoundingClientRect();
    const bottomSpace = Math.max(0, Math.ceil(sr.bottom - br.top));
    stage.style.setProperty("--p20-bottom-space", bottomSpace + "px");

    const hud = document.getElementById("vpTopHud");
    let top = hud ? Math.ceil(hud.getBoundingClientRect().bottom - sr.top) + 6 : 46;
    if (window.innerWidth <= 760) {
      for (const el of [gfx, document.getElementById("p4ToolsOverlay")]) {
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.width && r.height) top = Math.max(top, Math.ceil(r.bottom - sr.top) + 6);
      }
    }
    stage.style.setProperty("--p20-pop-top", top + "px");
    const perf = stage.querySelector(".vp-overlay.bottom-right");
    let lower = bottomSpace + 6;
    if (window.innerWidth <= 760 && perf) {
      const r = perf.getBoundingClientRect();
      if (r.height) lower = Math.max(lower, Math.ceil(sr.bottom - r.top) + 6);
    }
    if (perf) {
      const pr = perf.getBoundingClientRect();
      stage.style.setProperty("--p21-perf-height", Math.ceil(pr.height) + "px");
    }
    if (window.innerWidth <= 760) {
      const mm = document.getElementById("p4MinimapOverlay");
      if (mm) {
        const mr = mm.getBoundingClientRect();
        if (mr.width && mr.height) lower = Math.max(lower, Math.ceil(sr.bottom - mr.top) + 6);
      }
    }
    stage.style.setProperty("--p20-pop-bottom", lower + "px");
    const available = Math.max(80, Math.floor(sr.height - top - lower));
    stage.style.setProperty("--p20-pop-available", available + "px");
  }

  let observer = null;
  if (typeof ResizeObserver === "function") {
    observer = new ResizeObserver(layout);
    for (const el of [stage, bottom, gfx, document.getElementById("vpTopHud"), document.getElementById("p4ToolsOverlay"), stage.querySelector(".vp-overlay.bottom-right")]) {
      if (el) observer.observe(el);
    }
  }
  window.addEventListener("resize", layout);
  const timer = window.setInterval(() => {
    if (opts.viewport?.overlay) overlayPicker.syncActiveOverlay(opts.viewport.overlay);
    if (layersPop && !layersPop.hidden) layersPopover.syncStats();
    layout();
  }, 500);
  layout();

  return {
    overlayPicker,
    layersPopover,
    refreshTexts() {
      overlayPicker.refreshTexts();
      layersPopover.refreshTexts();
    },
    syncActiveOverlay(ovId) {
      currentOverlay = ovId;
      overlayPicker.syncActiveOverlay(ovId);
      layersPopover.syncStats();
    },
    destroy() {
      window.clearInterval(timer);
      observer?.disconnect();
      window.removeEventListener("resize", layout);
      document.removeEventListener("click", onOtherPanelClick, true);
      document.removeEventListener("p20-panel-open", onPanelOpen);
      overlayPicker.destroy();
      layersPopover.destroy();
    },
  };
}
