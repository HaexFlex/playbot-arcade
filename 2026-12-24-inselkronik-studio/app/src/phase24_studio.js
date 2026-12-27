// phase24_studio.js — Studio-Integration v24.1 / UI-v20
import { attachPhase24ToStudio as attachAdapter, readMarketData } from "./phase24_adapter_snippet.js";
import { drawTradeCanvas, PHASE24_PANELS } from "./phase24_ui.js";

export { readMarketData };

const OTHER_IDS = [
  "p20OverlayPopover", "p20LayersPanel", "settlementLegendPanel",
  "p21ProvinceSpotlight", "p21TourPopover",
  "p22ChronicleDrawer", "p22NationCard", "p22BookmarksPopover",
  "p23LedgerDrawer", "p23CompareDrawer", "p23PostcardDrawer",
];

export function attachPhase24ToStudio(ui, sim = ui.sim, vp = ui.viewport) {
  if (ui.phase24Attachment) return ui.phase24Attachment;
  const doc = document, win = window;
  const stage = doc.querySelector(".viewport-wrap");
  const visible = (el) => {
    if (!el || el.hidden || !el.isConnected) return false;
    const cs = win.getComputedStyle(el), r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0;
  };
  const spotlightOpen = () => Boolean(ui.phase21?.spotlightOpen || visible(doc.getElementById("p21ProvinceSpotlight")));

  const attachment = attachAdapter(ui, sim, vp);
  const p24 = attachment.ui;
  const baseCloseOthers = p24.o.closeOthers;
  p24.o.closeOthers = () => {
    baseCloseOthers();
    for (const id of OTHER_IDS) {
      const el = doc.getElementById(id);
      if (el && !el.hidden) el.hidden = true;
    }
    const legend = doc.getElementById("settlementLegendToggle");
    legend?.setAttribute("aria-expanded", "false");
    legend?.classList.remove("active");
  };

  let terrainSource = null, terrain = null;
  const liveTerrain = () => {
    const s = sim?.snapshot;
    if (!s?.provinceIdMap || !s.mapW || !s.mapH) return null;
    if (terrainSource !== s.provinceIdMap) {
      terrainSource = s.provinceIdMap;
      terrain = Array.from({ length: 64 * 64 }, (_, i) => {
        const x = Math.min(s.mapW - 1, Math.floor(((i % 64) + 0.5) * s.mapW / 64));
        const y = Math.min(s.mapH - 1, Math.floor((Math.floor(i / 64) + 0.5) * s.mapH / 64));
        return s.provinceIdMap[y * s.mapW + x];
      });
    }
    return terrain;
  };

  const layout = () => {
    if (p24.destroyed || !p24.activePanel) return;
    const el = p24.panel;
    const isMob = win.innerWidth <= 760;
    const margin = isMob ? 6 : 10;
    const sr = visible(stage) ? stage.getBoundingClientRect() :
      { top: 0, left: 0, right: win.innerWidth, bottom: win.innerHeight };
    if (stage) stage.classList.remove("p24-hide-minimap");
    const place = () => {
      let top = Math.max(margin, sr.top + margin);
      const header = doc.querySelector("header.topbar");
      if (visible(header)) top = Math.max(top, header.getBoundingClientRect().bottom + margin);
      for (const sel of ["#vpTopHud", "#gfxOverlay", "#p4ToolsOverlay"]) {
        const o = doc.querySelector(sel);
        if (visible(o)) top = Math.max(top, o.getBoundingClientRect().bottom + 6);
      }
      let left0 = Math.max(0, sr.left + margin);
      let right0 = Math.min(sr.right, win.innerWidth) - margin;
      const bottom0 = Math.min(sr.bottom, win.innerHeight) - margin;
      if (isMob) {
        // Mobile: keep the map navigation visible and extend the panel downwards.
        if (stage) stage.classList.add("p24-hide-minimap");
      } else {
        const sidebar = doc.getElementById("leftPanel");
        if (visible(sidebar)) {
          const b = sidebar.getBoundingClientRect();
          if (b.right > 0 && b.left < win.innerWidth / 2) left0 = Math.max(left0, b.right + margin);
        }
        // Narrow desktop maps may also use the area to the right.
        if (right0 - left0 < 560) right0 = Math.max(right0, Math.min(win.innerWidth - margin, left0 + 720));
        const mm = doc.getElementById("p4MinimapOverlay");
        if (stage && visible(mm)) {
          const m = mm.getBoundingClientRect();
          const beside = Math.max(m.left - 6 - left0, right0 - (m.right + 6));
          if (beside < 640) stage.classList.add("p24-hide-minimap");
        }
      }
      const obstacles = [...doc.querySelectorAll(
        "#p4MinimapOverlay, #bottomMapToolbar, #minimap, .minimap, [data-p23-obstacle], [data-p24-obstacle], " +
        ".viewport-wrap > .vp-overlay.bottom-left, .viewport-wrap > .vp-overlay.bottom-right, #perfBadge"
      )].filter(visible).map((o) => o.getBoundingClientRect());
      const candidate = (left, right, lower = bottom0) => {
        let t = top, bottom = lower;
        for (const r of obstacles) {
          if (Math.min(right, r.right) - Math.max(left, r.left) <= 0) continue;
          if (r.top >= t) bottom = Math.min(bottom, r.top - 6);
          else if (r.bottom > t && r.top < (sr.top + sr.bottom) / 2) t = Math.max(t, r.bottom + 6);
        }
        const width = Math.max(0, Math.min(1120, right - left));
        return { left: left + Math.max(0, right - left - width) / 2, top: t, width, height: Math.max(0, bottom - t) };
      };
      let best = candidate(left0, right0, isMob ? win.innerHeight - margin : bottom0);
      if (!isMob) {
        const mm = doc.getElementById("p4MinimapOverlay");
        const candidates = [];
        if (visible(mm)) {
          const m = mm.getBoundingClientRect();
          if (m.left - 6 - left0 >= 360) {
            candidates.push(candidate(left0, m.left - 6));
          }
          if (right0 - (m.right + 6) >= 360) candidates.push(candidate(m.right + 6, right0));
        }
        const score = (c) => Math.min(c.width, 1100) * Math.min(c.height, 650) * (c.height < 300 ? 0.65 : 1);
        for (const c of candidates) if (score(c) > score(best) * 1.1) best = c;
      }
      const set = (k, v) => { if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); };
      set("left", Math.ceil(best.left) + "px");
      set("top", Math.ceil(best.top) + "px");
      set("width", Math.floor(best.width) + "px");
      set("height", Math.max(80, Math.floor(best.height)) + "px");
      return best.height;
    };
    let available = place();
    if (isMob && stage && available < 360 && !stage.classList.contains("p24-compact-docks")) {
      stage.classList.add("p24-compact-docks");
      available = place();
    }
    const canvas = el.querySelector("#p24TradeCanvas");
    if (canvas) {
      const body = el.querySelector(".p24-body");
      const filters = body?.querySelector(".p24-filters");
      if (body && filters) {
        const availableCanvas = body.clientHeight - filters.offsetHeight - (isMob ? 24 : 36);
        const canvasWidth = canvas.getBoundingClientRect().width;
        const desired = Math.round(Math.max(isMob ? 220 : 200, Math.min(440, availableCanvas, Math.max(240, canvasWidth))));
        if (canvas.style.height !== desired + "px") canvas.style.height = desired + "px";
      }
      const rect = canvas.getBoundingClientRect();
      const dpr = win.devicePixelRatio || 1;
      const list = p24.getDrawList();
      if (canvas._p24Data !== p24.data || canvas._p24Filters !== JSON.stringify(p24.filters) ||
          canvas.width !== Math.round(Math.max(1, Math.round(rect.width)) * dpr) ||
          canvas.height !== Math.round(Math.max(1, Math.round(rect.height)) * dpr)) {
        drawTradeCanvas(canvas, p24.data, list, liveTerrain());
        canvas._p24Data = p24.data;
        canvas._p24Filters = JSON.stringify(p24.filters);
        canvas.dataset.tick = String(p24.data?.snapshot?.tick ?? "");
        canvas.dataset.flows = String(list.length);
        canvas.dataset.volume = String(list.reduce((sum, line) => sum + line.volume, 0));
        canvas.dataset.source = sim?.mode || "";
      }
    }
  };
  p24.layout = layout;

  const baseHide = p24.hide.bind(p24);
  p24.hide = () => {
    baseHide();
    stage?.classList.remove("p24-compact-docks", "p24-hide-minimap");
  };

  // Reverse exclusivity for every earlier panel, including keyboard and programmatic opens.
  const hideOwn = () => p24.hideForOtherPanel();
  const baseP23Open = ui.phase23?.open;
  if (baseP23Open) {
    ui.phase23.open = function (...args) {
      if (["ledger", "compare", "postcard"].includes(args[0])) hideOwn();
      return baseP23Open.apply(this, args);
    };
  }
  const p21 = ui.phase21;
  if (p21 && typeof p21.startTour === "function") {
    const original = p21.startTour;
    p21.startTour = function (...args) {
      hideOwn();
      return original.apply(this, args);
    };
  }

  const baseOpen = p24.open.bind(p24);
  p24.open = (name) => {
    if (!PHASE24_PANELS.includes(name)) return false;
    attachment.sync();
    const result = baseOpen(name);
    p24.observer.takeRecords();
    return result;
  };

  // The first click while a province spotlight is open must open the chosen panel.
  let pointerSpotlight = false;
  for (const name of PHASE24_PANELS) {
    const btn = p24.buttons[name];
    btn.setAttribute("aria-haspopup", "dialog");
    btn.addEventListener("pointerdown", () => { pointerSpotlight = spotlightOpen(); });
    btn.addEventListener("click", (e) => {
      const wasSpotlight = pointerSpotlight || spotlightOpen();
      pointerSpotlight = false;
      if (wasSpotlight) {
        e.stopImmediatePropagation();
        p24.open(name);
      }
    }, true);
  }

  const baseKey = p24.key.bind(p24);
  p24.key = (e) => {
    if (e.key === "Escape") {
      // Earlier panels retain their own Escape behaviour when Phase 24 is closed.
      if (!p24.activePanel) return;
      p24.closeAll();
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (String(e.key).toLowerCase() === "m" && spotlightOpen() && !e.defaultPrevented &&
        !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !e.repeat && !e.isComposing) {
      const el = e.target;
      if (el && (["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName) || el.isContentEditable)) return;
      if (p24.o.isBlocked?.()) return;
      e.preventDefault();
      e.stopPropagation();
      p24.open("market");
      return;
    }
    return baseKey(e);
  };

  const baseSync = attachment.sync;
  let suspended = false;
  attachment.sync = (force = false) => {
    if (suspended || p24.destroyed) return;
    baseSync(force);
  };
  const baseReset = attachment.resetWorld;
  attachment.resetWorld = () => {
    if (suspended || p24.destroyed) return;
    terrainSource = null;
    baseReset();
  };
  attachment.suspend = () => { suspended = true; attachment.paused = true; };
  attachment.resume = (reset = true) => {
    suspended = false;
    attachment.paused = false;
    if (reset) attachment.resetWorld();
    else attachment.sync(true);
  };

  const ro = win.ResizeObserver ? new ResizeObserver(() => layout()) : null;
  if (ro && stage) {
    ro.observe(stage);
    const hud = doc.getElementById("vpTopHud");
    if (hud) ro.observe(hud);
    const sidebar = doc.getElementById("leftPanel");
    if (sidebar) ro.observe(sidebar);
  }
  const timer = win.setInterval(() => { attachment.sync(); layout(); }, 500);
  const baseDetach = attachment.detach;
  attachment.detach = () => {
    stage?.classList.remove("p24-compact-docks", "p24-hide-minimap");
    ro?.disconnect();
    win.clearInterval(timer);
    if (baseP23Open && ui.phase23) ui.phase23.open = baseP23Open;
    baseDetach();
  };
  return attachment;
}
