// phase23_studio.js — Studio-Integration v23.0 / UI-v19
import { Phase23UI, PHASE23_PANELS, PREVIOUS_OVERLAY_SELECTOR } from "./phase23_ui.js";
import { EpochLedger } from "./phase23_ledger.js";
import { buildPhase22Snapshot } from "./phase22_ui.js";

const OTHER_IDS = [
  "p20OverlayPopover", "p20LayersPanel", "settlementLegendPanel",
  "p21ProvinceSpotlight", "p21TourPopover",
  "p22ChronicleDrawer", "p22NationCard", "p22BookmarksPopover",
];

export function attachPhase23ToStudio(ui, vp) {
  if (ui.phase23) return ui.phase23;
  const doc = document;
  const win = window;
  const stage = doc.querySelector(".viewport-wrap");
  const mobile = () => win.innerWidth <= 760;
  const visible = (el) => {
    if (!el || el.hidden || !el.isConnected) return false;
    const cs = win.getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0;
  };
  const spotlightOpen = () => Boolean(ui.phase21?.spotlightOpen || visible(doc.getElementById("p21ProvinceSpotlight")));

  const closePrevious = () => {
    ui.phase20?.overlayPicker?.setPopoverOpen?.(false);
    ui.phase20?.layersPopover?.setPanelOpen?.(false);
    if (ui.phase21) {
      if (ui.phase21.spotlightOpen || visible(doc.getElementById("p21ProvinceSpotlight"))) ui.phase21.closeProvinceSpotlight();
      if (ui.phase21.tourState?.open) ui.phase21.closeTour(false);
    }
    ui.phase22?.closeAll();
    for (const id of OTHER_IDS) {
      const el = doc.getElementById(id);
      if (el && !el.hidden) el.hidden = true;
    }
    const legend = doc.getElementById("settlementLegendToggle");
    legend?.setAttribute("aria-expanded", "false");
    legend?.classList.remove("active");
  };

  const toolbar = doc.getElementById("p23TopbarSlot") ||
    doc.querySelector("#vpTopHud > .vp-overlay.top-right") || doc.querySelector(".topbar");

  const p23 = new Phase23UI({
    lang: ui.lang === "en" ? "en" : "de",
    worldName: "Inselkronik",
    hostEl: doc.body,
    topbarEl: toolbar,
    previousControllers: [],
    onCloseOtherPopovers: closePrevious,
    onFocusProvince: (id) => {
      vp?.focusProvince?.(Number(id), { distance: 38, zoom2d: 6.5, select: false });
    },
    getChronicle: () => {
      const chronicle = ui.phase22?.chronicle;
      if (!chronicle) return [];
      return chronicle.getEntries("all").map((entry) => {
        const f = chronicle.formatEntry(entry, p23.lang);
        return { id: entry.id, year: entry.year, tick: entry.tick, title: f.title, body: f.body };
      });
    },
  });
  ui.phase23 = p23;

  let revision = ui.sim?.worldRevision;
  let lastTick = null;
  let suspended = false;

  const clearSelection = () => {
    p23._hideOwn();
    p23.ledger.reset();
    p23.fromYear = null;
    p23.toYear = null;
    p23.followLatest = true;
    p23.nationA = null;
    p23.nationB = null;
    p23.note = "";
    p23.status = null;
    p23.snapshot = null;
    lastTick = null;
  };

  p23.syncFromStudio = (force = false) => {
    if (suspended || p23._destroyed) return;
    if (ui.sim?.worldRevision !== revision) {
      revision = ui.sim?.worldRevision;
      clearSelection();
      force = true;
    }
    const s = ui.sim?.snapshot;
    if (!s) return;
    const cur = p23.ledger.current;
    const yearChanged = !cur || Number(cur.year) !== Number(s.year);
    if (!force && s.tick === lastTick) return;
    if (!force && !yearChanged && !p23.activePanel) return;
    const snap = buildPhase22Snapshot(ui, vp);
    if (!snap) return;
    lastTick = s.tick;
    p23.ingestSnapshot(snap);
  };

  p23.exportLedger = () => {
    p23.syncFromStudio(true);
    return p23.ledger.toJSON();
  };

  p23.resetWorld = (saved = null) => {
    clearSelection();
    revision = ui.sim?.worldRevision;
    if (saved && typeof saved === "object" && Array.isArray(saved.entries)) {
      try {
        const restored = EpochLedger.fromJSON({ ...saved, maxEntries: Math.min(60, Number(saved.maxEntries) || 60) });
        p23.ledger = restored;
        p23.snapshot = restored.current;
      } catch (_) {
        p23.ledger = new EpochLedger();
      }
    }
    p23.syncFromStudio(true);
    p23.renderAll();
  };

  p23.suspend = () => { suspended = true; };
  p23.resume = (saved = null) => {
    suspended = false;
    p23.resetWorld(saved);
  };

  // Reverse exclusivity: close only Phase 23, leaving the newly opened panel visible.
  p23.hideForOtherPanel = () => {
    if (!p23.activePanel) return;
    p23._hideOwn();
    stage?.classList.remove("p23-compact-docks");
  };

  const layout = () => {
    if (p23._destroyed || !p23.activePanel || !stage) return;
    const el = p23.panels[p23.activePanel];
    const sr = stage.getBoundingClientRect();
    if (!sr.width || !sr.height) return;
    const isMob = mobile();
    const margin = isMob ? 6 : 10;
    const place = () => {
      let top = sr.top + margin;
      const header = doc.querySelector("header.topbar");
      if (visible(header)) top = Math.max(top, header.getBoundingClientRect().bottom + margin);
      for (const sel of ["#vpTopHud", "#gfxOverlay", "#p4ToolsOverlay"]) {
        const o = doc.querySelector(sel);
        if (visible(o)) top = Math.max(top, o.getBoundingClientRect().bottom + 6);
      }
      const left0 = Math.max(0, sr.left + margin);
      const right0 = Math.min(sr.right, win.innerWidth) - margin;
      const bottom0 = Math.min(sr.bottom, win.innerHeight) - margin;
      const obstacles = [
        ...doc.querySelectorAll("#p4MinimapOverlay, #bottomMapToolbar, #minimap, .minimap, [data-p23-obstacle], .viewport-wrap > .vp-overlay.bottom-left, .viewport-wrap > .vp-overlay.bottom-right, #perfBadge"),
      ].filter(visible).map((o) => o.getBoundingClientRect());

      const candidate = (left, right, lower = bottom0) => {
        let t = top, bottom = lower;
        for (const r of obstacles) {
          const horizontal = Math.min(right, r.right) - Math.max(left, r.left) > 0;
          if (!horizontal) continue;
          if (r.top >= t) bottom = Math.min(bottom, r.top - 6);
          else if (r.bottom > t && r.top < (sr.top + sr.bottom) / 2) t = Math.max(t, r.bottom + 6);
        }
        return { left, top: t, width: Math.max(0, right - left), height: Math.max(0, bottom - t) };
      };

      let best = candidate(left0, right0);
      if (!isMob) {
        // Auf dem Desktop den Platz neben der Minikarte nutzen, falls dadurch mehr Fläche entsteht.
        const candidates = [];
        const mm = doc.getElementById("p4MinimapOverlay");
        if (visible(mm)) {
          const m = mm.getBoundingClientRect();
          if (m.left - 6 - left0 >= 360) {
            candidates.push(candidate(left0, m.left - 6));
            // Breiteres Panel über dem linken Seitenbereich, falls die Karte selbst zu schmal ist.
            candidates.push(candidate(margin, m.left - 6, win.innerHeight - margin));
          }
          if (right0 - (m.right + 6) >= 360) candidates.push(candidate(m.right + 6, right0));
        }
        const score = (c) => Math.min(c.width, 1100) * Math.min(c.height, 650) *
          (c.height < 300 ? 0.65 : 1);
        for (const c of candidates) if (score(c) > score(best) * 1.1) best = c;
      }
      const set = (k, v) => { if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); };
      set("left", Math.ceil(best.left) + "px");
      set("top", Math.ceil(best.top) + "px");
      set("width", Math.floor(best.width) + "px");
      set("max-height", Math.max(80, Math.floor(best.height)) + "px");
      set("right", "auto");
      set("bottom", "auto");
      return best.height;
    };
    let available = place();
    if (isMob && available < 360 && !stage.classList.contains("p23-compact-docks")) {
      stage.classList.add("p23-compact-docks");
      available = place();
    }
  };
  p23._layout = layout;

  const baseOpen = p23.open.bind(p23);
  p23.open = (name) => {
    if (!PHASE23_PANELS.includes(name)) return false;
    p23.syncFromStudio(true);
    const result = baseOpen(name);
    p23._observer?.takeRecords();
    layout();
    return result;
  };

  const baseClose = p23.closeAll.bind(p23);
  p23.closeAll = () => {
    baseClose();
    stage?.classList.remove("p23-compact-docks");
  };

  const basePin = p23.pinCurrent.bind(p23);
  p23.pinCurrent = () => {
    p23.syncFromStudio(true);
    return basePin();
  };

  // First click while the province spotlight is open must close it and open the chosen panel.
  let pointerSpotlight = false;
  for (const name of PHASE23_PANELS) {
    const old = p23.buttons[name];
    const btn = old.cloneNode(true);
    old.replaceWith(btn);
    p23.buttons[name] = btn;
    btn.setAttribute("aria-haspopup", "dialog");
    btn.addEventListener("pointerdown", () => { pointerSpotlight = spotlightOpen(); });
    btn.addEventListener("click", () => {
      const wasSpotlight = pointerSpotlight || spotlightOpen();
      pointerSpotlight = false;
      if (wasSpotlight || p23.activePanel !== name) p23.open(name);
      else p23.closeAll();
    });
  }

  win.removeEventListener("keydown", p23._keyHandler);
  const keys = { e: "ledger", v: "compare", p: "postcard" };
  p23._keyHandler = (e) => {
    if (e.isComposing) return;
    if (e.key === "Escape") {
      if (p23.activePanel) {
        p23.closeAll();
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const target = e.target;
    const tag = (target?.tagName || "").toLowerCase();
    if (["input", "textarea", "select"].includes(tag) || target?.isContentEditable) return;
    const name = keys[String(e.key || "").toLowerCase()];
    if (!name) return;
    const modal = [...doc.querySelectorAll(".modal-backdrop, #quickSearchOverlay, #shortcutsOverlay, #worldGenModal")]
      .some((el) => visible(el));
    if (modal || ui.qsOpen || ui.shortcutsOpen) return;
    e.preventDefault();
    e.stopPropagation();
    if (spotlightOpen() || p23.activePanel !== name) p23.open(name);
    else p23.closeAll();
  };
  win.addEventListener("keydown", p23._keyHandler, true);

  const baseSetLang = p23.setLang.bind(p23);
  p23.setLang = (lang) => {
    p23.syncFromStudio(true);
    baseSetLang(lang);
  };

  // Observe only transitions from hidden to visible, so unrelated layout changes do not close panels.
  p23._observer?.disconnect();
  p23._observer = new MutationObserver((records) => {
    if (!p23.activePanel) return;
    for (const r of records) {
      const el = r.target;
      if (el.nodeType !== 1 || !el.matches(PREVIOUS_OVERLAY_SELECTOR)) continue;
      if (r.attributeName === "hidden" && r.oldValue !== null && !el.hidden) {
        p23.hideForOtherPanel();
        break;
      }
    }
  });
  p23._observer.observe(doc.body, {
    subtree: true, attributes: true, attributeFilter: ["hidden"], attributeOldValue: true,
  });

  const onOtherOpen = () => p23.hideForOtherPanel();
  doc.addEventListener("p20-panel-open", onOtherOpen);

  const onResize = () => layout();
  const ro = win.ResizeObserver ? new ResizeObserver(onResize) : null;
  if (ro && stage) {
    ro.observe(stage);
    const hud = doc.getElementById("vpTopHud");
    if (hud) ro.observe(hud);
  }
  const timer = win.setInterval(() => {
    p23.syncFromStudio(false);
    layout();
  }, 500);

  const baseDestroy = p23.destroy.bind(p23);
  p23.destroy = () => {
    win.removeEventListener("keydown", p23._keyHandler, true);
    doc.removeEventListener("p20-panel-open", onOtherOpen);
    ro?.disconnect();
    win.clearInterval(timer);
    baseDestroy();
    ui.phase23 = null;
  };

  p23.syncFromStudio(true);
  p23._hideOwn();
  return p23;
}
