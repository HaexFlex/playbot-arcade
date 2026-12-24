// phase6_ledger.js — Inselkronik Studio Phase 6: World Ledger, Crisis/Market Radar & Report Export
// All de-CH formatting uses comma decimals, U+2212 minus, and zero Eszett.

export const LEDGER_COLUMNS = Object.freeze([
  { id: "name", align: "left", type: "text", labelKey: "p6ColNation" },
  { id: "provinces", align: "right", type: "int", labelKey: "p6ColProvs" },
  { id: "pop", align: "right", type: "int", labelKey: "p6ColPop" },
  { id: "gdp", align: "right", type: "dec1", labelKey: "p6ColGdp" },
  { id: "gdpPc", align: "right", type: "dec2", labelKey: "p6ColGdpPc" },
  { id: "treasury", align: "right", type: "signed1", labelKey: "p6ColTreasury" },
  { id: "fiscalNet", align: "right", type: "signed2", labelKey: "p6ColFiscal" },
  { id: "tradeBal", align: "right", type: "signed2", labelKey: "p6ColTrade" },
  { id: "supply", align: "right", type: "pct0", labelKey: "p6ColSupply" },
  { id: "warExh", align: "right", type: "pct0", labelKey: "p6ColWarExh" },
  { id: "blockades", align: "right", type: "int", labelKey: "p6ColBlockades" },
]);

const MINUS = "\u2212";

function fin(v, d = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}

export function fmtLedgerNum(val, decimals = 0, lang = "de-CH", signed = false) {
  const n = fin(val, 0);
  const abs = Math.abs(n);
  const sign = n < -1e-9 ? MINUS : (signed && n > 1e-9 ? "+" : "");
  const fixed = abs.toFixed(decimals);
  const [intPart, fracPart] = fixed.split(".");
  const sep = lang === "en" ? "," : "\u2019";
  const dec = lang === "en" ? "." : ",";
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return fracPart !== undefined ? `${sign}${grouped}${dec}${fracPart}` : `${sign}${grouped}`;
}

export function buildNationLedgerRows(sim) {
  const m = sim?.metrics || {};
  const snap = sim?.snapshot || {};
  const provs = Array.isArray(snap.provinces) ? snap.provinces : [];
  const nations = Array.isArray(m.nations_summary) ? m.nations_summary : [];
  const blockades = Array.isArray(m.blockades) ? m.blockades : [];

  const provCountByNation = new Map();
  const capProvByNation = new Map();
  const provOwner = new Map();
  for (let i = 0; i < provs.length; i++) {
    const p = provs[i];
    if (!p) continue;
    const pid = p.id ?? i;
    const owner = Math.trunc(fin(p.owner, -1));
    provOwner.set(pid, owner);
    if (owner < 0) continue;
    provCountByNation.set(owner, (provCountByNation.get(owner) || 0) + 1);
    const cur = capProvByNation.get(owner);
    const pop = fin(p.pop ?? p.population, 0);
    if (!cur || pop > cur.pop) capProvByNation.set(owner, { id: pid, pop });
  }

  const blockadesByTargetNation = new Map();
  for (const b of blockades) {
    if (!b) continue;
    const targetNat = provOwner.get(Math.trunc(fin(b.province_id, -1)));
    if (targetNat !== undefined && targetNat >= 0) {
      blockadesByTargetNation.set(targetNat, (blockadesByTargetNation.get(targetNat) || 0) + 1);
    }
  }

  return nations.map((n, idx) => {
    const id = Math.trunc(fin(n.id, idx));
    const pop = fin(n.population ?? n.pop, 0);
    const gdp = fin(n.gdp, 0);
    const gdpPc = pop > 0 ? gdp / pop : 0;
    const treasury = fin(n.treasury, 0);
    const fiscalNet = fin(n.fiscal?.net_balance, 0);
    const tradeBal = fin(n.trade_balance, fin(n.exports_value, 0) - fin(n.imports_value, 0));
    const supply = fin(n.supply_ratio, 1) * 100;
    const warExh = fin(n.war_exhaustion, 0) * 100;
    const provinces = provCountByNation.get(id) ?? Math.trunc(fin(n.provinces, 0));
    const capitalProv = capProvByNation.get(id)?.id ?? null;
    const blkCount = blockadesByTargetNation.get(id) || 0;
    return {
      id,
      name: String(n.name || `R${id + 1}`),
      provinces,
      pop,
      gdp,
      gdpPc,
      treasury,
      fiscalNet,
      tradeBal,
      supply,
      warExh,
      blockades: blkCount,
      capitalProv,
      shortages: Array.isArray(n.top_shortages) ? n.top_shortages : [],
    };
  });
}

export function sortLedgerRows(rows, sortKey = "gdp", sortDir = "desc") {
  const dir = sortDir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (sortKey === "name") {
      const cmp = String(a.name).localeCompare(String(b.name));
      return cmp !== 0 ? cmp * dir : a.id - b.id;
    }
    const diff = fin(a[sortKey], 0) - fin(b[sortKey], 0);
    if (Math.abs(diff) > 1e-9) return diff * dir;
    return a.id - b.id;
  });
}

function getSimMeta(sim, rows) {
  const m = sim?.metrics || {};
  const snap = sim?.snapshot || {};
  const seed = Math.trunc(fin(sim?.seedInUse ?? (typeof sim?.currentSeed === "function" ? sim.currentSeed() : sim?.seed), 42001));
  const tick = Math.trunc(fin(snap.tick ?? m.tick ?? sim?.tick, 0));
  const year = Math.trunc(fin(snap.year ?? m.year, Math.floor(tick / 4)));
  const worldPop = fin(m.world_pop ?? m.total_population, rows.reduce((s, r) => s + r.pop, 0));
  const worldGdp = fin(m.world_gdp ?? m.total_gdp, rows.reduce((s, r) => s + r.gdp, 0));
  const gini = fin(m.gini, 0);
  return { seed, tick, year, worldPop, worldGdp, gini };
}

export function buildHotspotRadar(sim) {
  const m = sim?.metrics || {};
  const snap = sim?.snapshot || {};
  const provs = Array.isArray(snap.provinces) ? snap.provinces : [];
  const blockades = Array.isArray(m.blockades) ? m.blockades : [];
  const migrations = Array.isArray(m.migration_flows) ? m.migration_flows : [];
  const avgPrices = m.avg_prices && typeof m.avg_prices === "object" ? m.avg_prices : null;
  const pricesArr = Array.isArray(m.global_prices) ? m.global_prices : [];
  const nations = Array.isArray(m.nations_summary) ? m.nations_summary : [];

  const unrestHotspots = provs
    .map((p, idx) => ({
      id: p?.id ?? idx,
      owner: Math.trunc(fin(p?.owner, -1)),
      unrest: fin(p?.unrest, 0),
      pop: fin(p?.pop ?? p?.population, 0),
      crisis: Math.trunc(fin(p?.crisis, 0)),
      foodPrice: fin(p?.foodPrice ?? p?.food_price, 0),
    }))
    .filter((p) => p.owner >= 0 && (p.unrest > 0.05 || p.crisis > 0))
    .sort((a, b) => (b.crisis - a.crisis) || (b.unrest - a.unrest) || (a.id - b.id))
    .slice(0, 8);

  const activeBlockades = blockades
    .map((b) => ({
      attacker: Math.trunc(fin(b.attacker_nation, -1)),
      provinceId: Math.trunc(fin(b.province_id, -1)),
      cutVolume: fin(b.cut_trade_volume, 0),
      intensity: fin(b.intensity, 1),
    }))
    .sort((a, b) => b.cutVolume - a.cutVolume)
    .slice(0, 8);

  const topMigrations = migrations
    .map((f) => ({
      fromProv: Math.trunc(fin(f.from_prov, -1)),
      toProv: Math.trunc(fin(f.to_prov, -1)),
      volume: fin(f.volume, 0),
      cause: Math.trunc(fin(f.cause, 0)),
    }))
    .filter((f) => f.volume > 0)
    .sort((a, b) => b.volume - a.volume)
    .slice(0, 8);

  const shortageCounts = new Map();
  for (const n of nations) {
    for (const g of (n?.top_shortages || [])) {
      shortageCounts.set(g, (shortageCounts.get(g) || 0) + 1);
    }
  }
  const goodsKeys = ["food", "wood", "stone", "ore", "iron", "coal", "textiles", "tools", "ships", "luxury", "knowledge", "arms"];
  let rawMarket = [];
  if (avgPrices && Object.keys(avgPrices).length) {
    rawMarket = Object.entries(avgPrices).map(([key, price], idx) => {
      const gid = goodsKeys.indexOf(key);
      const id = gid >= 0 ? gid : idx;
      return { goodId: id, goodKey: key, price: fin(price, 0), shortageNations: shortageCounts.get(id) || 0 };
    });
  } else if (pricesArr.length) {
    rawMarket = pricesArr.map((price, goodId) => ({
      goodId,
      goodKey: goodsKeys[goodId] || "",
      price: fin(price, 0),
      shortageNations: shortageCounts.get(goodId) || 0,
    }));
  }
  const marketStress = rawMarket
    .filter((g) => g.price > 0)
    .sort((a, b) => (b.shortageNations - a.shortageNations) || (b.price - a.price))
    .slice(0, 6);

  return { unrestHotspots, activeBlockades, topMigrations, marketStress };
}

export function buildWorldReportMarkdown(sim, ui) {
  const lang = ui?.lang === "en" ? "en" : "de-CH";
  const m = sim?.metrics || {};
  const rows = sortLedgerRows(buildNationLedgerRows(sim), "gdp", "desc");
  const meta = getSimMeta(sim, rows);
  const radar = buildHotspotRadar(sim);
  const fmt = (v, d = 0, s = false) => fmtLedgerNum(v, d, lang, s);
  const goodKeys = typeof ui?._goodsKeys === "function" ? ui._goodsKeys() : [];
  const goodName = (g) => {
    const k = g?.goodKey || goodKeys[g?.goodId];
    return typeof ui?._goodName === "function" && k ? ui._goodName(k) : (k || `#${g?.goodId ?? 0}`);
  };

  const lines = [];
  if (lang === "en") {
    lines.push(`# Inselkronik Studio — World Situation Report (Year ${meta.year}, Tick ${meta.tick})`);
    lines.push(`- **Seed:** ${meta.seed}`);
    lines.push(`- **World Population:** ${fmt(meta.worldPop, 0)} | **World GDP:** ${fmt(meta.worldGdp, 1)} | **Gini:** ${fmt(meta.gini, 3)}`);
    lines.push(`- **Active Blockades:** ${radar.activeBlockades.length} | **Migration Flows:** ${(m.migration_flows || []).length}`);
    lines.push("");
    lines.push("## Nation Comparison");
    lines.push("| Nation | Provs | Pop | GDP | GDP/cap | Treasury | Fiscal | Trade | Supply | War Exh. |");
    lines.push("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  } else {
    lines.push(`# Inselkronik Studio — Welt-Lagebericht (Jahr ${meta.year}, Takt ${meta.tick})`);
    lines.push(`- **Seed:** ${meta.seed}`);
    lines.push(`- **Weltbevölkerung:** ${fmt(meta.worldPop, 0)} | **Welt-BIP:** ${fmt(meta.worldGdp, 1)} | **Gini:** ${fmt(meta.gini, 3)}`);
    lines.push(`- **Aktive Seeblockaden:** ${radar.activeBlockades.length} | **Migrationsströme:** ${(m.migration_flows || []).length}`);
    lines.push("");
    lines.push("## Nationen-Vergleich");
    lines.push("| Nation | Prov. | Bev. | BIP | BIP/Kopf | Schatz | Fiskal | Handel | Nachschub | Kriegsm. |");
    lines.push("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  }

  for (const r of rows) {
    lines.push(
      `| ${r.name} | ${fmt(r.provinces, 0)} | ${fmt(r.pop, 0)} | ${fmt(r.gdp, 1)} | ${fmt(r.gdpPc, 2)} | ${fmt(r.treasury, 1, true)} | ${fmt(r.fiscalNet, 2, true)} | ${fmt(r.tradeBal, 2, true)} | ${fmt(r.supply, 0)} % | ${fmt(r.warExh, 0)} % |`
    );
  }

  lines.push("");
  lines.push(lang === "en" ? "## Hotspots & Market Stress" : "## Krisenherde & Marktdruck");
  if (radar.unrestHotspots.length) {
    const top = radar.unrestHotspots.slice(0, 5).map((h) => `#${h.id} (R${h.owner + 1}, ${fmt(h.unrest * 100, 0)} %)`).join(", ");
    lines.push((lang === "en" ? "- **Unrest hotspots:** " : "- **Unruheherde:** ") + top);
  } else {
    lines.push(lang === "en" ? "- **Unrest hotspots:** none" : "- **Unruheherde:** keine");
  }
  if (radar.marketStress.length) {
    const topG = radar.marketStress.slice(0, 4).map((g) => `${goodName(g)} (${fmt(g.price, 2)})`).join(", ");
    lines.push((lang === "en" ? "- **Highest price / shortage goods:** " : "- **Knappste / teuerste Güter:** ") + topG);
  }
  return lines.join("\n") + "\n";
}

export function buildWorldReportCsv(sim, ui) {
  const lang = ui?.lang === "en" ? "en" : "de-CH";
  const rows = sortLedgerRows(buildNationLedgerRows(sim), "gdp", "desc");
  const sep = lang === "en" ? "," : ";";
  const header = ["id", "name", "provinces", "population", "gdp", "gdp_per_capita", "treasury", "fiscal_net", "trade_balance", "supply_pct", "war_exhaustion_pct", "blockades"];
  const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const num = (v, d = 2) => {
    const s = fin(v, 0).toFixed(d);
    return lang === "en" ? s : s.replace(".", ",");
  };
  const out = [header.join(sep)];
  for (const r of rows) {
    out.push([
      r.id,
      esc(r.name),
      r.provinces,
      Math.round(r.pop),
      num(r.gdp, 2),
      num(r.gdpPc, 3),
      num(r.treasury, 2),
      num(r.fiscalNet, 3),
      num(r.tradeBal, 3),
      num(r.supply, 1),
      num(r.warExh, 1),
      r.blockades,
    ].join(sep));
  }
  return out.join("\n") + "\n";
}

export class Phase6Ledger {
  constructor(ui) {
    this.ui = ui;
    this.sim = ui.sim;
    this.open = false;
    this.tab = "nations"; // "nations" | "radar" | "report"
    this.sortKey = "gdp";
    this.sortDir = "desc";
    this.modal = null;
    this.openBtn = null;
  }

  t(k) { return this.ui.t(k); }
  get lang() { return this.ui?.lang === "en" ? "en" : "de-CH"; }

  mount() {
    const panelHead = document.querySelector("#rightPanel > .panel-header");
    const compareBtn = document.getElementById("compareToggleBtn");
    if (panelHead && !document.getElementById("ledgerOpenBtn")) {
      const wrap = document.createElement("div");
      wrap.className = "p6-head-actions";
      const btn = document.createElement("button");
      btn.id = "ledgerOpenBtn";
      btn.type = "button";
      btn.className = "btn sm p6-ledger-btn";
      btn.setAttribute("aria-haspopup", "dialog");
      btn.setAttribute("aria-controls", "ledgerModal");
      btn.addEventListener("click", () => this.toggle(true));
      this.openBtn = btn;
      if (compareBtn && compareBtn.parentNode === panelHead) {
        panelHead.insertBefore(wrap, compareBtn);
        wrap.appendChild(btn);
        wrap.appendChild(compareBtn);
      } else {
        wrap.appendChild(btn);
        panelHead.appendChild(wrap);
      }
    }

    if (!document.getElementById("ledgerModal")) {
      const modal = document.createElement("div");
      modal.id = "ledgerModal";
      modal.className = "modal-backdrop p6-modal";
      modal.hidden = true;
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.innerHTML = `
        <div class="modal-card p6-card">
          <div class="modal-head p6-head">
            <div>
              <h2 id="p6Title"></h2>
              <p id="p6Meta" class="p6-meta"></p>
            </div>
            <div class="p6-head-tools">
              <button id="p6ExportMdBtn" type="button" class="btn sm"></button>
              <button id="p6ExportCsvBtn" type="button" class="btn sm"></button>
              <button id="p6CopyMdBtn" type="button" class="btn sm ghost"></button>
              <button id="p6CloseBtn" type="button" class="btn icon" aria-label="Close">✕</button>
            </div>
          </div>
          <div class="p6-tabs" role="tablist">
            <button type="button" class="p6-tab active" data-p6-tab="nations" role="tab" aria-selected="true"></button>
            <button type="button" class="p6-tab" data-p6-tab="radar" role="tab" aria-selected="false"></button>
            <button type="button" class="p6-tab" data-p6-tab="report" role="tab" aria-selected="false"></button>
          </div>
          <div id="p6Body" class="modal-body p6-body"></div>
        </div>
      `;
      document.body.appendChild(modal);
      this.modal = modal;

      modal.addEventListener("click", (e) => {
        if (e.target === modal) this.toggle(false);
      });
      modal.querySelector("#p6CloseBtn")?.addEventListener("click", () => this.toggle(false));
      modal.querySelector("#p6ExportMdBtn")?.addEventListener("click", () => this._download("md"));
      modal.querySelector("#p6ExportCsvBtn")?.addEventListener("click", () => this._download("csv"));
      modal.querySelector("#p6CopyMdBtn")?.addEventListener("click", () => this._copyMarkdown());
      modal.querySelectorAll("[data-p6-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.tab = btn.dataset.p6Tab || "nations";
          this._syncTabButtons();
          this.render();
        });
      });
    } else {
      this.modal = document.getElementById("ledgerModal");
    }

    if (!this._keyBound) {
      this._keyBound = true;
      window.addEventListener("keydown", (e) => {
        if (e.target && ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
        if ((e.key === "l" || e.key === "L") && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.toggle(!this.open);
        } else if (e.key === "Escape" && this.open) {
          this.toggle(false);
        }
      });
    }

    this.renderStaticText();
  }

  toggle(force) {
    const next = force === undefined ? !this.open : Boolean(force);
    this.open = next;
    if (this.modal) this.modal.hidden = !next;
    if (next) {
      this._syncTabButtons();
      this.render();
    }
  }

  renderStaticText() {
    if (this.openBtn) {
      this.openBtn.textContent = this.t("p6LedgerBtn");
      this.openBtn.title = this.t("p6LedgerTip");
    }
    if (!this.modal) return;
    const set = (sel, key) => {
      const el = this.modal.querySelector(sel);
      if (el) el.textContent = this.t(key);
    };
    set("#p6Title", "p6Title");
    set("#p6ExportMdBtn", "p6ExportMd");
    set("#p6ExportCsvBtn", "p6ExportCsv");
    set("#p6CopyMdBtn", "p6CopyMd");
    set('[data-p6-tab="nations"]', "p6TabNations");
    set('[data-p6-tab="radar"]', "p6TabRadar");
    set('[data-p6-tab="report"]', "p6TabReport");
    if (this.open) this.render();
  }

  onWorldReloaded() {
    if (this.open) this.render();
  }

  update() {
    if (this.open) this.render();
  }

  _syncTabButtons() {
    if (!this.modal) return;
    this.modal.querySelectorAll("[data-p6-tab]").forEach((btn) => {
      const active = btn.dataset.p6Tab === this.tab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  _download(kind) {
    const meta = getSimMeta(this.sim, []);
    const tick = meta.tick;
    const seed = meta.seed;
    const isMd = kind === "md";
    const text = isMd ? buildWorldReportMarkdown(this.sim, this.ui) : buildWorldReportCsv(this.sim, this.ui);
    const mime = isMd ? "text/markdown;charset=utf-8" : "text/csv;charset=utf-8";
    const filename = `inselkronik-report-s${seed}-t${tick}.${isMd ? "md" : "csv"}`;
    try {
      const blob = new Blob([text], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (_) { /* ignore in headless */ }
    this.ui.showToast(`${this.t("p6ExportDone")} (${filename})`);
  }

  async _copyMarkdown() {
    const text = buildWorldReportMarkdown(this.sim, this.ui);
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    } catch (_) { /* ignore */ }
    this.ui.showToast(this.t("p6Copied"));
  }

  render() {
    if (!this.modal || !this.open) return;
    const lang = this.lang;
    const rows = buildNationLedgerRows(this.sim);
    const meta = getSimMeta(this.sim, rows);
    const metaEl = this.modal.querySelector("#p6Meta");
    if (metaEl) {
      metaEl.textContent = `Seed ${meta.seed} · ${this.t("p6Year")} ${fmtLedgerNum(meta.year, 0, lang)} · ${this.t("p6Tick")} ${fmtLedgerNum(meta.tick, 0, lang)} · ${this.t("p6WorldPop")} ${fmtLedgerNum(meta.worldPop, 0, lang)} · ${this.t("p6WorldGdp")} ${fmtLedgerNum(meta.worldGdp, 1, lang)}`;
    }
    const body = this.modal.querySelector("#p6Body");
    if (!body) return;
    if (this.tab === "nations") this._renderNations(body);
    else if (this.tab === "radar") this._renderRadar(body);
    else this._renderReport(body);
  }

  _fmtCell(col, row) {
    const lang = this.lang;
    const v = row[col.id];
    if (col.type === "text") return this.ui._esc(v);
    if (col.type === "int") return fmtLedgerNum(v, 0, lang);
    if (col.type === "dec1") return fmtLedgerNum(v, 1, lang);
    if (col.type === "dec2") return fmtLedgerNum(v, 2, lang);
    if (col.type === "signed1") return fmtLedgerNum(v, 1, lang, true);
    if (col.type === "signed2") return fmtLedgerNum(v, 2, lang, true);
    if (col.type === "pct0") return `${fmtLedgerNum(v, 0, lang)} %`;
    return String(v);
  }

  _renderNations(body) {
    const rows = sortLedgerRows(buildNationLedgerRows(this.sim), this.sortKey, this.sortDir);
    const ths = LEDGER_COLUMNS.map((c) => {
      const active = c.id === this.sortKey;
      const arrow = active ? (this.sortDir === "asc" ? " ▲" : " ▼") : "";
      return `<th class="p6-th ${c.align} ${active ? "sorted" : ""}" data-p6-sort="${c.id}">${this.ui._esc(this.t(c.labelKey))}${arrow}</th>`;
    }).join("");

    const trs = rows.map((r) => {
      const color = typeof this.ui._nationColor === "function" ? this.ui._nationColor(r.id) : "#6aa6ff";
      const tds = LEDGER_COLUMNS.map((c) => {
        if (c.id === "name") {
          return `<td class="left"><span class="p6-nat-dot" style="background:${color}"></span>${this._fmtCell(c, r)}</td>`;
        }
        const cls = (c.id === "fiscalNet" || c.id === "tradeBal")
          ? (r[c.id] < -0.001 ? " neg" : r[c.id] > 0.001 ? " pos" : "")
          : (c.id === "blockades" && r.blockades > 0 ? " neg" : "");
        return `<td class="${c.align}${cls}">${this._fmtCell(c, r)}</td>`;
      }).join("");
      return `<tr class="p6-row" data-p6-nation="${r.id}" data-p6-prov="${r.capitalProv ?? ""}">${tds}</tr>`;
    }).join("");

    body.innerHTML = `
      <p class="p6-hint">${this.ui._esc(this.t("p6NationsHint"))}</p>
      <div class="p6-table-wrap">
        <table class="p6-table">
          <thead><tr>${ths}</tr></thead>
          <tbody>${trs || `<tr><td colspan="${LEDGER_COLUMNS.length}" class="p6-empty">${this.ui._esc(this.t("p6NoData"))}</td></tr>`}</tbody>
        </table>
      </div>
    `;

    body.querySelectorAll("[data-p6-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const key = th.dataset.p6Sort;
        if (this.sortKey === key) this.sortDir = this.sortDir === "desc" ? "asc" : "desc";
        else { this.sortKey = key; this.sortDir = key === "name" ? "asc" : "desc"; }
        this.render();
      });
    });

    body.querySelectorAll("[data-p6-nation]").forEach((tr) => {
      tr.addEventListener("click", () => {
        const pid = tr.dataset.p6Prov !== "" ? Number(tr.dataset.p6Prov) : null;
        this.toggle(false);
        if (pid !== null && Number.isFinite(pid)) {
          this.ui.focusProvince(pid, { selectTab: "province" });
        }
      });
    });
  }

  _renderRadar(body) {
    const lang = this.lang;
    const radar = buildHotspotRadar(this.sim);
    const fmt = (v, d = 0) => fmtLedgerNum(v, d, lang);
    const goodKeys = typeof this.ui._goodsKeys === "function" ? this.ui._goodsKeys() : [];
    const goodName = (g) => {
      const k = g?.goodKey || goodKeys[g?.goodId];
      return typeof this.ui._goodName === "function" && k ? this.ui._goodName(k) : (k || `#${g?.goodId ?? 0}`);
    };
    const causeKeys = ["p5CauseFamine", "p5CauseWar", "p5CauseUnrest", "p5CauseBoom"];

    const unrestHtml = radar.unrestHotspots.length
      ? radar.unrestHotspots.map((h) => {
          const badge = h.crisis === 2 ? this.t("p6Plague") : h.crisis === 1 ? this.t("p6Famine") : "";
          return `<button type="button" class="p6-radar-item" data-p6-jump="${h.id}">
            <span>#${h.id} (R${h.owner + 1})${badge ? ` · <strong>${this.ui._esc(badge)}</strong>` : ""}</span>
            <span class="p6-val neg">${fmt(h.unrest * 100, 0)} %</span>
          </button>`;
        }).join("")
      : `<div class="p6-empty">${this.ui._esc(this.t("p6NoHotspots"))}</div>`;

    const blkHtml = radar.activeBlockades.length
      ? radar.activeBlockades.map((b) => `<button type="button" class="p6-radar-item" data-p6-jump="${b.provinceId}">
          <span>R${b.attacker + 1} → #${b.provinceId}</span>
          <span class="p6-val neg">${fmt(b.cutVolume, 1)}</span>
        </button>`).join("")
      : `<div class="p6-empty">${this.ui._esc(this.t("p5NoBlockades"))}</div>`;

    const migHtml = radar.topMigrations.length
      ? radar.topMigrations.map((f) => `<button type="button" class="p6-radar-item" data-p6-jump="${f.fromProv}">
          <span>#${f.fromProv} → #${f.toProv} (${this.ui._esc(this.t(causeKeys[f.cause] || "p5CauseUnrest"))})</span>
          <span class="p6-val">${fmt(f.volume, 0)}</span>
        </button>`).join("")
      : `<div class="p6-empty">${this.ui._esc(this.t("p5NoMigration"))}</div>`;

    const mktHtml = radar.marketStress.length
      ? radar.marketStress.map((g) => `<div class="p6-radar-row">
          <span>${this.ui._esc(goodName(g))}</span>
          <span class="p6-val">${fmt(g.price, 2)}${g.shortageNations > 0 ? ` · ${g.shortageNations}×` : ""}</span>
        </div>`).join("")
      : `<div class="p6-empty">${this.ui._esc(this.t("p6NoData"))}</div>`;

    body.innerHTML = `
      <div class="p6-radar-grid">
        <section class="p6-radar-card"><h3>${this.ui._esc(this.t("p6RadarUnrest"))}</h3>${unrestHtml}</section>
        <section class="p6-radar-card"><h3>${this.ui._esc(this.t("p6RadarBlockades"))}</h3>${blkHtml}</section>
        <section class="p6-radar-card"><h3>${this.ui._esc(this.t("p6RadarMigration"))}</h3>${migHtml}</section>
        <section class="p6-radar-card"><h3>${this.ui._esc(this.t("p6RadarMarkets"))}</h3>${mktHtml}</section>
      </div>
    `;

    body.querySelectorAll("[data-p6-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.dataset.p6Jump);
        this.toggle(false);
        if (Number.isFinite(pid) && pid >= 0) this.ui.focusProvince(pid, { selectTab: "province" });
      });
    });
  }

  _renderReport(body) {
    const md = buildWorldReportMarkdown(this.sim, this.ui);
    body.innerHTML = `
      <p class="p6-hint">${this.ui._esc(this.t("p6ReportHint"))}</p>
      <pre id="p6ReportPre" class="p6-report-pre">${this.ui._esc(md)}</pre>
    `;
  }
}
