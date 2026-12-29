// phase22_ui.js — DOM-Controller fuer Inselkronik Studio Phase 22 (v22.0 / UI-v18)
// Verwaltet Chronik-Drawer (#p22ChronicleDrawer), Reichs-Steckbrief (#p22NationCard)
// und Atlas-Lesezeichen (#p22BookmarksPopover) mit strikter Panel-Exklusivitaet.

import { t22, normalizeCrisis22 } from "./phase22_i18n.js";
import { ChronicleEngine, CHRONICLE_CATEGORIES, collectCrises22 } from "./phase22_chronicle.js";
import { buildNationDossier } from "./phase22_nation_card.js";
import { readP30, nationTraitsHtml } from "./phase30_play_data.js";
import { AtlasBookmarks, MAX_BOOKMARKS } from "./phase22_bookmarks.js";

function escHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export class Phase22Controller {
  constructor(options = {}) {
    this.lang = options.lang === "en" ? "en" : "de";
    this.worldName = options.worldName || "Inselkronik";
    this.hostEl = options.hostEl || document.body;
    this.chronicle = options.chronicle || new ChronicleEngine();
    this.bookmarks = options.bookmarks || new AtlasBookmarks({ worldKey: options.worldKey || "default" });
    this.activeCategory = "all";
    this.snapshot = null;
    this.activeNationId = null;

    this.onJumpProvince = options.onJumpProvince || (() => {});
    this.onInspectNation = options.onInspectNation || (() => {});
    this.onApplyCamera = options.onApplyCamera || (() => {});
    this.onResetOverview = options.onResetOverview || (() => {});
    this.getCurrentCamera = options.getCurrentCamera || (() => ({ x: 0, y: 0, zoom: 1, provinceId: null }));
    this.onCloseOtherPopovers = options.onCloseOtherPopovers || (() => {});

    this._mountDom();
    this._bindKeys();
    this.renderAll();
  }

  _mountDom() {
    const existing = [
      document.getElementById("p22ChronicleDrawer"),
      document.getElementById("p22NationCard"),
      document.getElementById("p22BookmarksPopover"),
    ];
    for (const el of existing) if (el) el.remove();

    // 1) Chronicle Drawer
    this.chronicleEl = document.createElement("aside");
    this.chronicleEl.id = "p22ChronicleDrawer";
    this.chronicleEl.className = "p22-panel p22-chronicle";
    this.chronicleEl.hidden = true;
    this.chronicleEl.setAttribute("role", "dialog");
    this.chronicleEl.setAttribute("aria-label", t22(this.lang, "chronicleTitle"));
    this.hostEl.appendChild(this.chronicleEl);

    // 2) Nation Dossier Card
    this.nationEl = document.createElement("aside");
    this.nationEl.id = "p22NationCard";
    this.nationEl.className = "p22-panel p22-nation";
    this.nationEl.hidden = true;
    this.nationEl.setAttribute("role", "dialog");
    this.nationEl.setAttribute("aria-label", t22(this.lang, "nationTitle"));
    this.hostEl.appendChild(this.nationEl);

    // 3) Bookmarks Popover
    this.bookmarksEl = document.createElement("aside");
    this.bookmarksEl.id = "p22BookmarksPopover";
    this.bookmarksEl.className = "p22-panel p22-bookmarks";
    this.bookmarksEl.hidden = true;
    this.bookmarksEl.setAttribute("role", "dialog");
    this.bookmarksEl.setAttribute("aria-label", t22(this.lang, "bookmarksTitle"));
    this.hostEl.appendChild(this.bookmarksEl);
  }

  _bindKeys() {
    this._keyHandler = (e) => {
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || e.target?.isContentEditable) {
        if (e.key === "Escape") this.closeAll();
        return;
      }
      if (e.key === "Escape") {
        this.closeAll();
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === "c" || e.key === "C") {
          this.toggleChronicle();
        } else if (e.key === "b" || e.key === "B") {
          this.toggleBookmarks();
        } else if ((e.key === "n" || e.key === "N") && !e.repeat) {
          this.toggleNationCard();
        }
      }
    };
    window.addEventListener("keydown", this._keyHandler);
  }

  destroy() {
    window.removeEventListener("keydown", this._keyHandler);
    this.chronicleEl?.remove();
    this.nationEl?.remove();
    this.bookmarksEl?.remove();
  }

  setLang(lang) {
    this.lang = lang === "en" ? "en" : "de";
    this.chronicleEl.setAttribute("aria-label", t22(this.lang, "chronicleTitle"));
    this.nationEl.setAttribute("aria-label", t22(this.lang, "nationTitle"));
    this.bookmarksEl.setAttribute("aria-label", t22(this.lang, "bookmarksTitle"));
    this.renderAll();
  }

  ingestSnapshot(snapshot) {
    this.snapshot = snapshot;
    const added = this.chronicle.ingestSnapshot(snapshot);
    this.renderChronicle();
    if (!this.nationEl.hidden && this.activeNationId != null) {
      this.renderNationCard();
    }
    return added;
  }

  closeAll() {
    this.chronicleEl.hidden = true;
    this.nationEl.hidden = true;
    this.bookmarksEl.hidden = true;
  }

  toggleChronicle(force) {
    const open = force !== undefined ? Boolean(force) : this.chronicleEl.hidden;
    this.closeAll();
    if (open) {
      this.onCloseOtherPopovers();
      this.chronicleEl.hidden = false;
      this.renderChronicle();
    }
  }

  toggleBookmarks(force) {
    const open = force !== undefined ? Boolean(force) : this.bookmarksEl.hidden;
    this.closeAll();
    if (open) {
      this.onCloseOtherPopovers();
      this.bookmarksEl.hidden = false;
      this.renderBookmarks();
    }
  }

  toggleNationCard(force) {
    const open = force !== undefined ? Boolean(force) : this.nationEl.hidden;
    if (open) this.openNationCard(null);
    else this.closeAll();
  }

  openNationCard(nationId) {
    this.activeNationId = nationId;
    this.closeAll();
    this.onCloseOtherPopovers();
    this.nationEl.hidden = false;
    this.renderNationCard();
  }

  renderAll() {
    this.renderChronicle();
    this.renderNationCard();
    this.renderBookmarks();
  }

  renderChronicle() {
    const allEntries = this.chronicle.getEntries("all");
    const list = this.chronicle.getEntries(this.activeCategory);
    const catKeyMap = {
      all: "catAll",
      settlement: "catSettlement",
      economy: "catEconomy",
      diplomacy: "catDiplomacy",
      crisis: "catCrisis",
    };

    const chipsHtml = CHRONICLE_CATEGORIES.map((cat) => {
      const active = cat === this.activeCategory ? " active" : "";
      return `<button type="button" class="p22-chip${active}" data-p22-cat="${cat}">${escHtml(t22(this.lang, catKeyMap[cat]))}</button>`;
    }).join("");

    const rowsHtml = list.length
      ? list.map((e) => {
          const f = this.chronicle.formatEntry(e, this.lang);
          const canJump = e.provinceId != null;
          return (
            `<article class="p22-entry${canJump ? " clickable" : ""}" data-p22-prov="${canJump ? escHtml(e.provinceId) : ""}" tabindex="${canJump ? "0" : "-1"}" title="${canJump ? escHtml(t22(this.lang, "chronicleJumpTip")) : ""}">` +
            `<div class="p22-entry-meta"><span class="p22-dot" style="background:${escHtml(e.color || "#d4b886")}"></span>` +
            `<span class="p22-entry-year">${escHtml(f.yearLabel)}</span><span class="p22-entry-tick">${escHtml(f.tickLabel)}</span></div>` +
            `<div class="p22-entry-title">${escHtml(f.title)}</div>` +
            `<div class="p22-entry-body">${escHtml(f.body)}</div>` +
            `</article>`
          );
        }).join("")
      : `<div class="p22-empty">${escHtml(t22(this.lang, "chronicleEmpty"))}</div>`;

    const previousList = this.chronicleEl.querySelector(".p22-list");
    const previousScroll = previousList && this._renderedCategory === this.activeCategory ? previousList.scrollTop : 0;
    this._renderedCategory = this.activeCategory;
    this.chronicleEl.innerHTML =
      `<header class="p22-head">` +
      `<div><h3 class="p22-title">${escHtml(t22(this.lang, "chronicleTitle"))}</h3>` +
      `<div class="p22-sub">${escHtml(t22(this.lang, "chronicleSubtitle"))} · ${escHtml(t22(this.lang, "chronicleCount", { n: allEntries.length }))}</div></div>` +
      `<button type="button" class="p22-close" data-p22-close aria-label="${escHtml(t22(this.lang, "close"))}">×</button>` +
      `</header>` +
      `<div class="p22-chips">${chipsHtml}</div>` +
      `<div class="p22-list">${rowsHtml}</div>` +
      `<footer class="p22-foot"><button type="button" class="p22-btn p22-btn-gold" data-p22-export>${escHtml(t22(this.lang, "chronicleExport"))}</button></footer>`;

    const currentList = this.chronicleEl.querySelector(".p22-list");
    if (currentList && previousScroll) currentList.scrollTop = previousScroll;

    this.chronicleEl.querySelector("[data-p22-close]")?.addEventListener("click", () => this.closeAll());
    for (const btn of this.chronicleEl.querySelectorAll("[data-p22-cat]")) {
      btn.addEventListener("click", () => {
        this.activeCategory = btn.getAttribute("data-p22-cat") || "all";
        this.renderChronicle();
      });
    }
    for (const row of this.chronicleEl.querySelectorAll(".p22-entry.clickable")) {
      const jump = () => {
        const pid = row.getAttribute("data-p22-prov");
        if (pid) this.onJumpProvince(pid);
      };
      row.addEventListener("click", jump);
      row.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); jump(); }
      });
    }
    this.chronicleEl.querySelector("[data-p22-export]")?.addEventListener("click", () => this._exportMarkdown());
  }

  _exportMarkdown() {
    const md = this.chronicle.toMarkdown(this.lang, this.worldName);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "inselkronik-chronik.md";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    const btn = this.chronicleEl.querySelector("[data-p22-export]");
    if (btn) {
      btn.textContent = t22(this.lang, "chronicleExportDone");
      setTimeout(() => {
        if (btn.isConnected) btn.textContent = t22(this.lang, "chronicleExport");
      }, 1500);
    }
  }

  renderNationCard() {
    const nations = Array.isArray(this.snapshot?.nations) ? this.snapshot.nations : [];
    const nation = nations.find((n) => String(n.id) === String(this.activeNationId));
    if (!nation) {
      this.nationEl.innerHTML = "";
      return;
    }
    const d = buildNationDossier(nation, this.snapshot, this.lang);

    const relHtml = d.relations.length
      ? d.relations.map((r) =>
          `<span class="p22-rel-chip p22-rel-${escHtml(r.status)}"><span class="p22-dot" style="background:${escHtml(r.otherColor)}"></span>${escHtml(r.otherName)} · ${escHtml(r.statusLabel)}</span>`
        ).join("")
      : `<span class="p22-muted">${escHtml(t22(this.lang, "nationNoRelations"))}</span>`;

    this.nationEl.innerHTML =
      `<header class="p22-head">` +
      `<div class="p22-nation-id">${d.crestSvg}<div><h3 class="p22-title">${escHtml(d.name)}</h3>` +
      `<div class="p22-sub">${escHtml(t22(this.lang, "nationCapital"))}: ${escHtml(d.capitalName)}${d.regime ? " · " + escHtml(d.regime) : ""}</div></div></div>` +
      `<button type="button" class="p22-close" data-p22-close aria-label="${escHtml(t22(this.lang, "close"))}">×</button>` +
      `</header>` +
      `<div class="p22-kpi-grid">` +
      `<div class="p22-kpi"><span>${escHtml(t22(this.lang, "nationPop"))}</span><strong>${escHtml(d.metrics.pop)}</strong></div>` +
      `<div class="p22-kpi"><span>${escHtml(t22(this.lang, "nationGdp"))}</span><strong>${escHtml(d.metrics.gdp)}</strong></div>` +
      `<div class="p22-kpi"><span>${escHtml(t22(this.lang, "nationProvinces"))}</span><strong>${escHtml(d.metrics.provinces)}</strong></div>` +
      `<div class="p22-kpi"><span>${escHtml(t22(this.lang, "nationStability"))}</span><strong>${escHtml(d.metrics.stability)}</strong></div>` +
      `</div>` +
      `<div class="p22-section"><div class="p22-label">${escHtml(t22(this.lang, "nationMix"))}</div><div class="p22-mix">${escHtml(d.mixText)}</div></div>` +
      `<div class="p22-section"><div class="p22-label">${escHtml(t22(this.lang, "nationRelations"))}</div><div class="p22-rels">${relHtml}</div></div>` +
      nationTraitsHtml(d, this.lang) +
      `<footer class="p22-actions">` +
      `<button type="button" class="p22-btn p22-btn-gold" data-p22-zoom-cap>${escHtml(t22(this.lang, "nationZoomCapital"))}</button>` +
      `<button type="button" class="p22-btn" data-p22-inspect-nation>${escHtml(t22(this.lang, "nationOpenInspector"))}</button>` +
      `</footer>`;

    this.nationEl.querySelector("[data-p22-close]")?.addEventListener("click", () => this.closeAll());
    this.nationEl.querySelector("[data-p30-competition]")?.addEventListener("click", () => {
      this.closeAll();
      this.onOpenPhase30?.(d.id);
    });
    this.nationEl.querySelector("[data-p22-zoom-cap]")?.addEventListener("click", () => {
      if (d.capitalId != null) this.onJumpProvince(d.capitalId);
    });
    this.nationEl.querySelector("[data-p22-inspect-nation]")?.addEventListener("click", () => {
      this.onInspectNation(d.id);
    });
  }

  renderBookmarks() {
    const items = this.bookmarks.list();
    const isFull = items.length >= MAX_BOOKMARKS;

    const savedHtml = items.length
      ? items.map((b, idx) =>
          `<div class="p22-bm-row" data-bm-id="${escHtml(b.id)}">` +
          `<button type="button" class="p22-bm-jump" data-bm-jump="${escHtml(b.id)}"><span class="p22-bm-idx">${idx + 1}</span><span class="p22-bm-name">${escHtml(b.label)}</span></button>` +
          `<button type="button" class="p22-bm-del" data-bm-del="${escHtml(b.id)}" aria-label="${escHtml(t22(this.lang, "bookmarksDelete"))}">×</button>` +
          `</div>`
        ).join("")
      : `<div class="p22-empty p22-empty-sm">${escHtml(t22(this.lang, "bookmarksEmpty"))}</div>`;

    this.bookmarksEl.innerHTML =
      `<header class="p22-head">` +
      `<h3 class="p22-title">${escHtml(t22(this.lang, "bookmarksTitle"))}</h3>` +
      `<button type="button" class="p22-close" data-p22-close aria-label="${escHtml(t22(this.lang, "close"))}">×</button>` +
      `</header>` +
      `<div class="p22-section"><div class="p22-label">${escHtml(t22(this.lang, "bookmarksQuick"))}</div>` +
      `<div class="p22-quick-row">` +
      `<button type="button" class="p22-btn" data-bm-overview>${escHtml(t22(this.lang, "bookmarksOverview"))}</button>` +
      `<button type="button" class="p22-btn" data-bm-metro>${escHtml(t22(this.lang, "bookmarksMetropolis"))}</button>` +
      `</div></div>` +
      `<div class="p22-section"><div class="p22-label">${escHtml(t22(this.lang, "bookmarksSaved", { n: items.length, max: MAX_BOOKMARKS }))}</div>` +
      `<div class="p22-bm-list">${savedHtml}</div></div>` +
      `<form class="p22-bm-form" data-bm-form>` +
      `<input type="text" class="p22-input" data-bm-input maxlength="42" placeholder="${escHtml(t22(this.lang, "bookmarksPlaceholder"))}" ${isFull ? "disabled" : ""} />` +
      `<button type="submit" class="p22-btn p22-btn-gold" ${isFull ? "disabled" : ""}>${escHtml(isFull ? t22(this.lang, "bookmarksFull", { max: MAX_BOOKMARKS }) : t22(this.lang, "bookmarksSaveCurrent"))}</button>` +
      `</form>`;

    this.bookmarksEl.querySelector("[data-p22-close]")?.addEventListener("click", () => this.closeAll());
    this.bookmarksEl.querySelector("[data-bm-overview]")?.addEventListener("click", () => this.onResetOverview());
    this.bookmarksEl.querySelector("[data-bm-metro]")?.addEventListener("click", () => {
      const metro = AtlasBookmarks.findLargestMetropolis(this.snapshot);
      if (metro) this.onJumpProvince(metro.id);
    });
    for (const btn of this.bookmarksEl.querySelectorAll("[data-bm-jump]")) {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-bm-jump");
        const found = this.bookmarks.list().find((b) => b.id === id);
        if (found) this.onApplyCamera(found.camera);
      });
    }
    for (const btn of this.bookmarksEl.querySelectorAll("[data-bm-del]")) {
      btn.addEventListener("click", () => {
        this.bookmarks.remove(btn.getAttribute("data-bm-del"));
        this.renderBookmarks();
      });
    }
    this.bookmarksEl.querySelector("[data-bm-form]")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = this.bookmarksEl.querySelector("[data-bm-input]");
      const res = this.bookmarks.add({
        label: input?.value || "",
        camera: this.getCurrentCamera(),
        lang: this.lang,
      });
      if (res.ok && input) input.value = "";
      this.renderBookmarks();
    });
  }
}


// ---- Studio-Integration v22.0 / UI-v18 ----

function rgbToHex22(rgb) {
  if (typeof rgb === "string" && /^#[0-9a-fA-F]{3,8}$/.test(rgb)) return rgb;
  if (Array.isArray(rgb) && rgb.length >= 3) {
    const h = (v) => Math.max(0, Math.min(255, Math.round(Number(v) || 0))).toString(16).padStart(2, "0");
    return "#" + h(rgb[0]) + h(rgb[1]) + h(rgb[2]);
  }
  return "#d4b886";
}

const TIER_NAMES_22 = ["hamlet", "town", "city", "metropolis"];

export function buildPhase22Snapshot(studioUi, viewportAdapter) {
  const s = studioUi?.sim?.snapshot;
  if (!s) return null;
  const clean = (v) => String(v ?? "").replace(/\u00df/g, "ss").replace(/\u1e9e/g, "SS");
  const tick = Number(s.tick) || 0;
  const year = Number(s.year) || Math.floor(tick / 4) + 1;

  const nations = (Array.isArray(s.nations) ? s.nations : []).map((n, idx) => {
    const id = n.id ?? idx;
    const rawName = typeof studioUi.nationName === "function" ? studioUi.nationName(id) : (n.name || "Nation " + id);
    return {
      id,
      name: clean(rawName),
      color: rgbToHex22(n.color),
      pop: Number(n.pop) || 0,
      gdp: Number(n.gdp) || 0,
      stability: n.stability != null ? Number(n.stability) : Math.max(0, Math.min(100, (1 - (Number(n.unrest) || 0)) * 100)),
      regime: clean(n.regime || n.ideology || ""),
      capitalId: n.capital_id ?? n.capitalId ?? null,
      crises: collectCrises22(n),
    };
  });

  const provinces = (Array.isArray(s.provinces) ? s.provinces : []).map((p, idx) => {
    const id = p.id ?? idx;
    const info = viewportAdapter?.getSettlementInfoForProvince?.(id) || null;
    const wp = viewportAdapter?.world?.provinces?.[id] || null;
    const tierIdx = info && Number.isInteger(info.tier) ? Math.max(0, Math.min(3, info.tier)) : null;
    return {
      id,
      name: clean(wp?.name || info?.name || ("Provinz #" + id)),
      nationId: p.owner ?? p.nationId ?? 0,
      pop: Number(p.pop) || 0,
      gdp: Number(p.gdp) || 0,
      stability: Math.max(0, Math.min(100, (1 - (Number(p.unrest) || 0)) * 100)),
      tier: tierIdx != null ? TIER_NAMES_22[tierIdx] : undefined,
      crisis: collectCrises22(p)[0] || null,
      crises: collectCrises22(p),
    };
  });

  // Aktive Krisen aus den Simulationsmetriken (Katastrophen, Ausbrueche, Aufstaende, Klima)
  const metrics = studioUi?.sim?.metrics || {};
  const arr = (v) => Array.isArray(v) ? v : [];
  const provById = new Map(provinces.map((p) => [String(p.id), p]));
  const natById = new Map(nations.map((n) => [String(n.id), n]));
  const addCrisis = (kind, provId, nationId) => {
    const c = normalizeCrisis22(kind);
    if (!c) return;
    const p = provId != null ? provById.get(String(provId)) : null;
    if (p && !p.crises.includes(c)) p.crises.push(c);
    const n = natById.get(String(p ? p.nationId : nationId)) || natById.get(String(nationId));
    if (n && !n.crises.includes(c)) n.crises.push(c);
  };
  for (const h of arr(metrics.phase14?.hazards)) {
    if (h && (h.ticks_left == null || Number(h.ticks_left) > 0)) addCrisis(h.kind || "unknown", h.prov_id, h.nation_id);
  }
  for (const p of arr(metrics.phase14?.provinces)) {
    if (p?.active_disaster && p.active_disaster !== "none") addCrisis(p.active_disaster, p.prov_id, p.nation_id);
  }
  for (const o of arr(metrics.phase16?.active_outbreaks)) {
    if (!o || (o.ticks_remaining != null && Number(o.ticks_remaining) <= 0)) continue;
    const kinds = ["respiratory", "waterborne", "vector", "zoonotic"];
    const kind = typeof o.kind === "number" ? (kinds[o.kind] || "outbreak") : (o.kind || "outbreak");
    addCrisis(kind, o.prov_id ?? o.province_id, o.nation_id);
  }
  for (const ev of arr(metrics.rebel_events)) {
    if (!ev) continue;
    const age = tick - Number(ev.tick);
    if (Number.isFinite(age) && age >= 0 && age <= 3) addCrisis("revolt", ev.province_id ?? ev.prov_id, ev.defender ?? ev.nation_id);
  }
  for (const ev of arr(metrics.climate_events)) {
    if (!ev || !["drought", "storm_surge", "cold_snap"].includes(ev.kind)) continue;
    if (ev.ticks_remaining != null && Number(ev.ticks_remaining) <= 0) continue;
    for (const pid of arr(ev.province_ids)) addCrisis(ev.kind, pid, null);
  }
  for (const c of [...arr(s.crises), ...arr(metrics.active_crises)]) {
    if (!c || typeof c !== "object" || c.active === false) continue;
    addCrisis(c, c.provinceId ?? c.prov_id ?? c.province_id ?? null, c.nationId ?? c.nation_id);
  }
  for (const p of provinces) {
    p.crisis = p.crises[0] || null;
    const n = natById.get(String(p.nationId));
    if (n) for (const c of p.crises) if (!n.crises.includes(c)) n.crises.push(c);
  }

  // Relations aus Diplomatie-Matrix oder Alliances/Wars extrahieren.
  // Die Live-Simulation speichert Diplomatie in sim.metrics.diplomacy (nation_a / nation_b).
  const relations = [];
  const liveDip = studioUi?.sim?.metrics?.diplomacy || null;
  const dip = studioUi?.sim?.getDiplomacy?.() || s.diplomacy || liveDip || null;
  const pacts = arr(metrics.phase9?.diplomatic_pacts);
  if (dip || pacts.length) {
    const pairStatus = new Map();
    const setPair = (a, b, st) => {
      if (a == null || b == null || a === "" || b === "") return;
      a = Number(a); b = Number(b);
      if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return;
      const lo = Math.min(a, b), hi = Math.max(a, b);
      pairStatus.set(lo + ":" + hi, { a: lo, b: hi, status: st });
    };
    const addPairs = (list, st) => {
      for (const p of arr(list)) {
        if (!p) continue;
        if (Array.isArray(p)) setPair(p[0], p[1], st);
        else setPair(p.a ?? p.nation_a ?? p.nationA, p.b ?? p.nation_b ?? p.nationB, st);
      }
    };
    const sources = [];
    if (dip) sources.push(dip);
    if (liveDip && liveDip !== dip) sources.push(liveDip);
    if (s.diplomacy && !sources.includes(s.diplomacy)) sources.push(s.diplomacy);
    for (const d of sources) addPairs(d.trade_pacts, "trade");
    addPairs(pacts.filter((p) => Number(p?.pact_type) === 2), "trade");
    for (const d of sources) addPairs(d.alliances, "ally");
    addPairs(pacts.filter((p) => Number(p?.pact_type) === 1), "ally");
    for (const d of sources) addPairs(d.wars, "war");
    for (const d of sources) {
      // Live-Diplomatie: nur tatsaechliche Vertraege und Kriege zaehlen.
      // Die numerische Live-Matrix (-100..100) beschreibt lediglich die Stimmung.
      if (d === liveDip || !Array.isArray(d.relations)) continue;
      for (let i = 0; i < d.relations.length; i++) {
        const row = d.relations[i];
        if (!Array.isArray(row)) continue;
        for (let j = i + 1; j < row.length; j++) {
          const k = i + ":" + j;
          if (pairStatus.has(k)) continue;
          const v = Number(row[j]) || 0;
          if (v >= 0.45) setPair(i, j, "ally");
          else if (v >= 0.2) setPair(i, j, "trade");
          else if (v <= -0.35) setPair(i, j, "rival");
        }
      }
    }
    for (const r of pairStatus.values()) relations.push(r);
  }

  const p30 = readP30(studioUi?.sim);
  if (p30) return { tick, year, nations, provinces, relations, p30: { traits_enabled: p30.state.traits_enabled, nations: p30.state.nations }, p30Events: p30.events };
  return { tick, year, nations, provinces, relations };
}

export function attachPhase22ToStudio(studioUi, viewportAdapter) {
  if (studioUi.phase22) return studioUi.phase22;
  const ui = studioUi;
  const vp = viewportAdapter;
  const doc = document;
  const win = window;
  const mobile = () => win.innerWidth <= 760;

  const closeOtherPopovers = () => {
    ui.phase24?.hideForOtherPanel();
    ui.phase23?.hideForOtherPanel();
    const p20 = ui.phase20;
    if (p20) {
      p20.overlayPicker?.setPopoverOpen?.(false);
      p20.layersPopover?.setPanelOpen?.(false);
    }
    if (ui.phase21) {
      if (ui.phase21.spotlightOpen) ui.phase21.closeProvinceSpotlight();
      if (ui.phase21.tourState?.open) ui.phase21.closeTour(false);
    }
    for (const id of ["p20OverlayPopover", "p20LayersPanel", "settlementLegendPanel", "p21ProvinceSpotlight", "p21TourPopover"]) {
      const el = doc.getElementById(id);
      if (el) el.hidden = true;
    }
  };

  const p22 = new Phase22Controller({
    lang: ui.lang === "en" ? "en" : "de",
    worldName: "Inselkronik",
    worldKey: ui.sim?.seed != null ? "seed-" + ui.sim.seed : "default",
    onJumpProvince: (provId) => {
      if (vp?.focusProvince) vp.focusProvince(Number(provId), { distance: 38, zoom2d: 6.5, select: true });
      if (ui.selectProvince) ui.selectProvince(Number(provId));
    },
    onInspectNation: (nationId) => {
      p22.closeAll();
      if (mobile() && ui.layout?.rightCollapsed) {
        ui.setPanelCollapsed?.("right", false);
      }
      if (typeof ui.selectNation === "function") ui.selectNation(Number(nationId));
      if (typeof ui.selectInspectorTab === "function") ui.selectInspectorTab("nations");
      else if (typeof ui.setInspectorTab === "function") ui.setInspectorTab("nations");
    },
    onApplyCamera: (cam) => {
      if (!cam || !vp) return;
      const finite = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
      const saved = cam.state && typeof cam.state === "object" ? cam.state : null;
      const target = Array.isArray(cam.target) ? cam.target : (Array.isArray(saved?.target) ? saved.target : null);
      let x = finite(cam.x) ? Number(cam.x) : (target && finite(target[0]) ? Number(target[0]) : null);
      let y = finite(cam.y) ? Number(cam.y) : (target && finite(target[2]) ? Number(target[2]) : null);
      let distance = null;
      for (const v of [cam.distance, cam.dist, saved?.distance]) {
        if (finite(v) && Number(v) > 0) { distance = Number(v); break; }
      }
      // Aeltere Lesezeichen speichern nur x, y und zoom (= 400 / Distanz).
      if (distance == null && finite(cam.zoom) && Number(cam.zoom) > 0) distance = 400 / Number(cam.zoom);
      if ((x == null || y == null) && cam.provinceId != null && vp.focusProvince) {
        vp.focusProvince(Number(cam.provinceId), { distance: distance || 42, select: false });
        return;
      }
      if (x == null || y == null) return;
      const state = { target: [x, target && finite(target[1]) ? Number(target[1]) : 0, y] };
      if (distance != null) state.distance = distance;
      for (const key of ["yaw", "pitch"]) {
        const v = cam[key] ?? saved?.[key];
        if (finite(v)) state[key] = Number(v);
      }
      if (typeof vp.setCameraState === "function") {
        vp.setCameraState(state, 500);
        if (!vp.engine && vp.cam && distance != null) {
          vp.cam.zoom = 300 / distance;
          vp.render?.();
        }
      } else if (vp.engine?.setCamera) {
        vp.engine.setCamera({ targetX: x, targetZ: y, distance: distance ?? 42, ...(state.yaw != null ? { yaw: state.yaw } : {}), ...(state.pitch != null ? { pitch: state.pitch } : {}) }, true);
      }
    },
    onResetOverview: () => {
      if (vp?.setCameraPreset) vp.setCameraPreset("overview");
      else if (vp?.resetCamera) vp.resetCamera();
    },
    getCurrentCamera: () => {
      const state = vp?.getCameraState?.() || null;
      const pid = ui.selectedProvince ?? ui.selectedProvinceId ?? null;
      return {
        state,
        provinceId: pid,
        x: state?.target?.[0] ?? 0,
        y: state?.target?.[2] ?? 0,
        zoom: state?.distance ? 400 / state.distance : 1,
        ...(state?.distance ? { distance: state.distance } : {}),
        ...(state && Number.isFinite(state.yaw) ? { yaw: state.yaw } : {}),
        ...(state && Number.isFinite(state.pitch) ? { pitch: state.pitch } : {}),
      };
    },
    onCloseOtherPopovers: closeOtherPopovers,
  });

  // Layout-Engine analog Phase 21: positioniert jedes offene Phase-22-Panel kollisionsfrei in .viewport-wrap
  p22.onOpenPhase30 = (nationId) => ui.phase30Play?.open(nationId);
  p22.layout = () => {
    const stage = doc.querySelector(".viewport-wrap");
    if (!stage) return;
    const sr = stage.getBoundingClientRect();
    if (!sr.width || !sr.height) return;
    const isMob = mobile();
    const margin = isMob ? 6 : 10;
    const visibleRect = (el) => {
      if (!el || el.hidden) return null;
      const cs = win.getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") return null;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? r : null;
    };

    const panels = [p22.chronicleEl, p22.nationEl, p22.bookmarksEl];
    const anyOpen = panels.some((el) => el && !el.hidden);
    const p21Open = Boolean(ui.phase21 && (ui.phase21.spotlightOpen || ui.phase21.tourState?.open));
    if (!p21Open) stage.classList.remove("p21-compact-docks");
    if (!anyOpen) return;

    const place = (el) => {
      let top = sr.top + margin;
      for (const sel of ["#vpTopHud", "#gfxOverlay", "#p4ToolsOverlay"]) {
        const r = visibleRect(doc.querySelector(sel));
        if (r) top = Math.max(top, r.bottom + 6);
      }
      const prefW = el.id === "p22ChronicleDrawer" ? 340 : el.id === "p22NationCard" ? 332 : 316;
      const width = isMob ? sr.width - margin * 2 : Math.min(prefW, sr.width - margin * 2);
      const left = sr.left + margin;
      let bottom = sr.bottom - margin;
      for (const sel of ["#p4MinimapOverlay", ".viewport-wrap > .vp-overlay.bottom-left", ".viewport-wrap > .vp-overlay.bottom-right", "#perfBadge"]) {
        const r = visibleRect(doc.querySelector(sel));
        if (!r) continue;
        const horizontal = Math.min(left + width, r.right) - Math.max(left, r.left) > 0;
        if (horizontal && r.top >= top) bottom = Math.min(bottom, r.top - 6);
      }
      const available = Math.max(120, Math.floor(bottom - top));
      el.style.setProperty("left", Math.round(left) + "px");
      el.style.setProperty("top", Math.round(top) + "px");
      el.style.setProperty("width", Math.floor(width) + "px");
      el.style.setProperty("max-height", available + "px");
      el.style.setProperty("right", "auto");
      el.style.setProperty("bottom", "auto");
      return el.scrollHeight > el.clientHeight + 1;
    };

    for (const el of panels) {
      if (!el || el.hidden) continue;
      const overflow = place(el);
      if (overflow && isMob) {
        stage.classList.add("p21-compact-docks");
        place(el);
      }
    }
  };

  // Sync aria-expanded auf den Toolbar-Buttons + Layout nach jedem Toggle
  const syncTriggerAria = () => {
    const cBtn = doc.getElementById("p22ChronicleBtn");
    const nBtn = doc.getElementById("p22NationBtn");
    const bBtn = doc.getElementById("p22BookmarksBtn");
    if (cBtn) cBtn.setAttribute("aria-expanded", p22.chronicleEl.hidden ? "false" : "true");
    if (nBtn) nBtn.setAttribute("aria-expanded", p22.nationEl.hidden ? "false" : "true");
    if (bBtn) bBtn.setAttribute("aria-expanded", p22.bookmarksEl.hidden ? "false" : "true");
  };

  const origClose = p22.closeAll.bind(p22);
  p22.closeAll = () => {
    origClose();
    syncTriggerAria();
    p22.layout();
  };
  const origToggleChron = p22.toggleChronicle.bind(p22);
  p22.toggleChronicle = (force) => {
    origToggleChron(force);
    syncTriggerAria();
    p22.layout();
  };
  const origToggleBm = p22.toggleBookmarks.bind(p22);
  p22.toggleBookmarks = (force) => {
    origToggleBm(force);
    syncTriggerAria();
    p22.layout();
  };
  const origOpenNation = p22.openNationCard.bind(p22);
  p22.openNationCard = (nationId) => {
    const snap = buildPhase22Snapshot(ui, vp);
    if (snap) p22.snapshot = snap;
    let nid = nationId;
    if (nid == null) {
      const pid = ui.selectedProvince ?? ui.selectedProvinceId;
      const prov = pid != null ? p22.snapshot?.provinces?.find((x) => Number(x.id) === Number(pid)) : null;
      nid = prov?.nationId ?? p22.snapshot?.nations?.[0]?.id ?? 0;
    }
    origOpenNation(nid);
    syncTriggerAria();
    p22.layout();
  };

  // Toolbar-Buttons im oberen Karten-HUD (#vpTopHud > .vp-overlay.top-right)
  const mountToolbarButtons = () => {
    const rightTools = doc.querySelector("#vpTopHud > .vp-overlay.top-right") || doc.querySelector(".topbar .right-tools") || doc.querySelector(".topbar");
    if (!rightTools) return;
    const anchor = doc.getElementById("p21TourBtn") || doc.getElementById("shortcutsBtn") || null;

    const ensureBtn = (id, controls, onClick) => {
      if (doc.getElementById(id)) return doc.getElementById(id);
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.id = id;
      btn.className = "btn p22-trigger";
      btn.setAttribute("aria-haspopup", "dialog");
      btn.setAttribute("aria-controls", controls);
      btn.setAttribute("aria-expanded", "false");
      btn.addEventListener("click", onClick);
      if (anchor && anchor.parentElement === rightTools) rightTools.insertBefore(btn, anchor);
      else rightTools.appendChild(btn);
      return btn;
    };

    const spotlightVisible = () => {
      const spot = doc.getElementById("p21ProvinceSpotlight");
      return Boolean(ui.phase21?.spotlightOpen || (spot && !spot.hidden));
    };
    ensureBtn("p22ChronicleBtn", "p22ChronicleDrawer", () => {
      if (spotlightVisible()) p22.toggleChronicle(true);
      else p22.toggleChronicle();
    });
    ensureBtn("p22NationBtn", "p22NationCard", () => {
      if (spotlightVisible()) p22.openNationCard(null);
      else p22.toggleNationCard();
    });
    ensureBtn("p22BookmarksBtn", "p22BookmarksPopover", () => {
      if (spotlightVisible()) p22.toggleBookmarks(true);
      else p22.toggleBookmarks();
    });
  };

  p22.refreshToolbarLabels = () => {
    const cBtn = doc.getElementById("p22ChronicleBtn");
    const nBtn = doc.getElementById("p22NationBtn");
    const bBtn = doc.getElementById("p22BookmarksBtn");
    if (cBtn) {
      cBtn.textContent = t22(p22.lang, "chronicleBtn");
      cBtn.title = t22(p22.lang, "chronicleBtnTip");
    }
    if (nBtn) {
      nBtn.textContent = t22(p22.lang, "nationBtn");
      nBtn.title = t22(p22.lang, "nationBtnTip");
    }
    if (bBtn) {
      bBtn.textContent = t22(p22.lang, "bookmarksBtn");
      bBtn.title = t22(p22.lang, "bookmarksBtnTip");
    }
  };

  const origSetLang = p22.setLang.bind(p22);
  p22.setLang = (lang) => {
    origSetLang(lang);
    p22.refreshToolbarLabels();
    p22.layout();
  };

  mountToolbarButtons();
  p22.refreshToolbarLabels();

  // Live-Snapshot-Synchronisation: auch Krisen/Diplomatie ohne Taktwechsel (Sandbox, Pause)
  let lastTick = -1;
  let lastEventSig = "";
  p22.syncFromStudio = (force = false) => {
    const snap = buildPhase22Snapshot(ui, vp);
    if (!snap) return;
    const eventSig = JSON.stringify([
      snap.nations.map((n) => [n.id, n.crises]),
      snap.provinces.filter((p) => p.crises.length).map((p) => [p.id, p.nationId, p.crises]),
      snap.relations,
      ...(snap.p30 ? [ui.sim.worldRevision, snap.p30.traits_enabled, snap.p30.nations.map(n => n.traits), snap.p30Events.length, snap.p30Events.at(-1)?.seq ?? 0] : []),
    ]);
    if (force || snap.tick !== lastTick || eventSig !== lastEventSig) {
      lastTick = snap.tick;
      lastEventSig = eventSig;
      if (snap.p30) {
        p22.chronicle.ingestPhase30(snap.p30Events, snap, ui.sim.worldRevision, ui.sim.params?.["simulation.ticks_per_year"] || 4);
      } else if (p22.chronicle._p30World !== undefined) {
        p22.chronicle.ingestPhase30([], snap, ui.sim.worldRevision);
      }
      p22.ingestSnapshot(snap);
    }
  };
  p22.syncFromStudio(true);

  // Gegenseitiger Ausschluss: wenn Phase-20/21-Panel oeffnet, schliesse Phase-22-Panels
  const otherPanelIds = ["p20OverlayPopover", "p20LayersPanel", "settlementLegendPanel", "p21ProvinceSpotlight", "p21TourPopover"];
  const panelObserver = new MutationObserver((records) => {
    const opened = records.some((r) => r.target && !r.target.hidden && r.oldValue !== null);
    if (opened) p22.closeAll();
  });
  for (const id of otherPanelIds) {
    const el = doc.getElementById(id);
    if (el) panelObserver.observe(el, { attributes: true, attributeFilter: ["hidden"], attributeOldValue: true });
  }

  // Resize & periodischer Sync
  const onResize = () => p22.layout();
  win.addEventListener("resize", onResize);
  const timer = win.setInterval(() => {
    p22.syncFromStudio(false);
    if (!p22.chronicleEl.hidden || !p22.nationEl.hidden || !p22.bookmarksEl.hidden) p22.layout();
  }, 500);

  const origDestroy = p22.destroy.bind(p22);
  p22.destroy = () => {
    origDestroy();
    panelObserver.disconnect();
    win.removeEventListener("resize", onResize);
    win.clearInterval(timer);
    for (const id of ["p22ChronicleBtn", "p22NationBtn", "p22BookmarksBtn"]) doc.getElementById(id)?.remove();
    ui.phase22 = null;
  };

  ui.phase22 = p22;
  return p22;
}
