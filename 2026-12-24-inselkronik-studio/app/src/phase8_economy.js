// phase8_economy.js — Inselkronik Studio Phase 8: Wirtschaft, Infrastruktur & Demografie-Cockpit
// Drei einklappbare Karten im Maerkte-Tab: #p8InfraPanel, #p8SupplyPolicyPanel, #p8DemoPanel.
// de-CH: Komma-Dezimalen, U+2212 als Minus, Tausender-Apostroph ueber die UI-Formatter, 0 Eszett.

export const INFRA_COSTS = Object.freeze({ 1: 180, 2: 420, 3: 780 });
export const SECTOR_KEYS = Object.freeze(["agriculture", "mining", "industry", "services"]);
const SECTOR_COLORS = ["#8ee08e", "#c9a06a", "#5cc8ff", "#d59cff"];
const MINUS = "\u2212";

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function pct(ui, v, d = 1) {
  return ui.fmtDec((Number(v) || 0) * 100, d) + " %";
}

function signedBps(ui, bps) {
  const v = (Number(bps) || 0) / 100;
  if (Math.abs(v) < 0.05) return ui.fmtDec(0, 1) + " %";
  return (v > 0 ? "+" : MINUS) + ui.fmtDec(Math.abs(v), 1) + " %";
}

function signedFrac(ui, v, d = 1) {
  const x = (Number(v) || 0) * 100;
  if (Math.abs(x) < 0.5 * 10 ** -d) return ui.fmtDec(0, d) + " %";
  return (x > 0 ? "+" : MINUS) + ui.fmtDec(Math.abs(x), d) + " %";
}

export class Phase8Economy {
  constructor(ui) {
    this.ui = ui;
    this.sector = 2;
    this.draft = null; // { nation, sector, subsidyBps, tariffBps }
    this.infraFeedback = null;
    this.policyFeedback = null;
    this.open = { infra: true, supply: true, demo: true, compare: true };
    // Chunk 102: Side-by-Side Provinz-Vergleich (null = Standard)
    this.cmpA = null;
    this.cmpB = null;
    this._cmpLastSelected = undefined;
  }

  _nationIds() {
    const rows = this.ui.sim?.metrics?.nations_summary || [];
    return rows.map((n) => Number(n.id));
  }

  _activeNation() {
    const ids = this._nationIds();
    if (!ids.length) return null;
    const sel = this.ui.selectedNation;
    if (sel !== null && sel !== undefined && ids.includes(Number(sel))) return Number(sel);
    const pid = this.ui.viewport?.selectedProv;
    const owner = pid !== null && pid !== undefined ? Number(this.ui.sim?.snapshot?.provinces?.[pid]?.owner) : -1;
    if (ids.includes(owner)) return owner;
    return ids[0];
  }

  _selectedProvince() {
    const pid = this.ui.viewport?.selectedProv;
    if (pid === null || pid === undefined) return null;
    const p = this.ui.sim?.snapshot?.provinces?.[pid];
    return p ? Number(pid) : null;
  }

  _nationTag(nid) {
    const col = this.ui._nationColor ? this.ui._nationColor(nid) : "#999";
    return `<span class="swatch" style="background:${col}"></span>#${Number(nid) + 1}`;
  }

  _cardOpen(key, id, title, badge, body) {
    return `
      <details class="p6-pol-card p7-card p8-card" id="${id}" ${this.open[key] ? "open" : ""} data-p8-card="${key}">
        <summary class="p6-pol-head p8-head"><span>${esc(title)}</span><span class="p8-badge-wrap">${badge}</span></summary>
        <div class="p8-body">${body}</div>
      </details>`;
  }

  _infraLevelName(lvl) {
    const ui = this.ui;
    const l = Math.max(0, Math.min(3, Math.round(Number(lvl) || 0)));
    return ui.t("p8InfraLevel" + l);
  }

  // ------------------------------------------------------------------ Infrastruktur & Logistik
  infraHtml() {
    const ui = this.ui;
    const sim = ui.sim;
    if (!sim.getInfrastructure) return "";
    const infra = sim.getInfrastructure();
    const pid = this._selectedProvince();
    const vp = ui.viewport;
    const vis = vp && typeof vp.getInfrastructureVisible === "function" ? vp.getInfrastructureVisible() : true;
    const stats = vp && typeof vp.getPhase8Stats === "function" ? vp.getPhase8Stats() : null;
    let provHtml;
    let actions = "";
    if (pid === null) {
      provHtml = `<div class="p5-empty" data-p8-no-prov>${esc(ui.t("p8NoProvince"))}</div>`;
    } else {
      const pi = sim.getProvinceInfrastructure(pid);
      const building = pi.infra_target > pi.infra_level;
      const prog = building ? Math.max(0, Math.min(1, pi.infra_progress)) : 1;
      provHtml = `
        <div class="kv-grid p6-kv-compact" data-p8-prov="${pid}">
          <div class="kv"><span>${ui.t("provLabel")}</span><strong data-p8-prov-id>#${pid}</strong></div>
          <div class="kv"><span>${ui.t("ownerLabel")}</span><strong>${pi.owner >= 0 && pi.owner !== 65535 ? "#" + (pi.owner + 1) : "\u2014"}</strong></div>
          <div class="kv"><span>${ui.t("p8InfraLevel")}</span><strong data-p8-prov-level="${pi.infra_level}">${ui.fmtInt(pi.infra_level)} \u00b7 ${esc(this._infraLevelName(pi.infra_level))}</strong></div>
          <div class="kv"><span>${ui.t("p8InfraTarget")}</span><strong data-p8-prov-target="${pi.infra_target}">${ui.fmtInt(pi.infra_target)} \u00b7 ${esc(this._infraLevelName(pi.infra_target))}</strong></div>
          <div class="kv"><span>${ui.t("p8CityTier")}</span><strong data-p8-prov-tier="${pi.city_tier}">${ui.fmtInt(pi.city_tier)} \u00b7 ${esc(ui.t("p8CityTier" + Math.max(0, Math.min(3, pi.city_tier))))}</strong></div>
          <div class="kv"><span>${ui.t("p8InfraProgress")}</span><strong data-p8-prov-progress>${building ? pct(ui, prog, 1) : (pi.infra_level > 0 ? pct(ui, 1, 0) : "\u2014")}</strong></div>
        </div>
        ${building ? `<div class="bar-wrap p8-progress"><div class="bar-track"><div class="bar-fill" style="width:${(prog * 100).toFixed(1)}%;background:#f2cc60"></div></div></div>` : ""}`;
    }
    const btns = [1, 2, 3].map((lv) =>
      `<button type="button" class="mini-btn p8-build-btn" data-p8-build="${lv}" ${pid === null ? "disabled" : ""}>${esc(ui.t("p8Build" + lv))} <span class="p8-cost">${ui.fmtInt(INFRA_COSTS[lv])}</span></button>`).join("");
    actions = `
      <div class="p6-btn-row p8-build-row">${btns}</div>
      <div class="p6-btn-row p8-focus-row">
        <button type="button" class="mini-btn" id="p8FocusBtn" ${pid === null ? "disabled" : ""}>${esc(ui.t("p8FocusBtn"))}</button>
      </div>`;
    const fb = this.infraFeedback;
    const body = `
      <div class="kv-grid p6-kv-compact">
        <div class="kv"><span>${ui.t("p8AvgLevel")}</span><strong data-p8-avg>${ui.fmtDec(infra.avg_level, 2)}</strong></div>
        <div class="kv"><span>${ui.t("p8RailRatio")}</span><strong data-p8-rail>${pct(ui, infra.rail_ratio, 1)}</strong></div>
        <div class="kv"><span>${ui.t("p8Edges")}</span><strong data-p8-edges>${ui.fmtInt(stats ? stats.edgeCount : infra.edges.filter((e) => e.level >= 1).length)}</strong></div>
        <div class="kv"><span>${ui.t("p8Vehicles")}</span><strong data-p8-vehicles>${ui.fmtInt(stats ? stats.vehicleCount : 0)}</strong></div>
      </div>
      <label class="p8-check"><input type="checkbox" id="p8InfraVisChk" ${vis ? "checked" : ""}> <span>${esc(ui.t("p8InfraVisible"))}</span></label>
      <div class="p7-sub-head">${esc(ui.t("p8SelectedProvince"))}</div>
      ${provHtml}
      ${actions}
      ${fb ? `<div class="p6-feedback ${fb.err ? "err" : "ok"}" data-p8-infra-msg data-p8-code="${fb.code}">${esc(fb.text)}</div>` : ""}`;
    const badge = `<span class="p7-season-pill" data-p8-avg-badge>\u00d8 ${ui.fmtDec(infra.avg_level, 2)}</span>`;
    return this._cardOpen("infra", "p8InfraPanel", ui.t("p8InfraTitle"), badge, body);
  }

  // ------------------------------------------------------------------ Lieferketten & Sektorpolitik
  supplyHtml() {
    const ui = this.ui;
    const sim = ui.sim;
    if (!sim.getSupplyChains) return "";
    const nid = this._activeNation();
    if (nid === null) return "";
    const chain = sim.getSupplyChains().find((c) => c.nation_id === nid) || { industrial_utilization: 0, supply_efficiency: 0, firm_profit_margin: 0, bottleneck_good: "none", sector_shares: [0, 0, 0, 0] };
    const pol = sim.getSectorPolicies().find((x) => x.nation_id === nid);
    const secPol = (sid) => (pol && pol.sectors.find((s) => s.sector_id === sid)) || { subsidy_bps: 0, tariff_bps: 0 };
    if (!this.draft || this.draft.nation !== nid || this.draft.sector !== this.sector) {
      const cur = secPol(this.sector);
      this.draft = { nation: nid, sector: this.sector, subsidyBps: cur.subsidy_bps, tariffBps: cur.tariff_bps };
    }
    const shares = chain.sector_shares;
    const bar = SECTOR_KEYS.map((k, i) => {
      const w = Math.max(0, Math.min(1, shares[i])) * 100;
      return `<span class="p8-share-seg" data-p8-share="${k}" style="width:${w.toFixed(2)}%;background:${SECTOR_COLORS[i]}" title="${esc(ui.t("p8Sector_" + k))}"></span>`;
    }).join("");
    const legend = SECTOR_KEYS.map((k, i) =>
      `<span class="p8-share-leg" data-p8-share-leg="${k}"><i style="background:${SECTOR_COLORS[i]}"></i>${esc(ui.t("p8Sector_" + k))} <b>${pct(ui, shares[i], 1)}</b></span>`).join("");
    const bn = chain.bottleneck_good || "none";
    const bnLabel = ui.t("p8Good_" + bn) !== "p8Good_" + bn ? ui.t("p8Good_" + bn) : bn;
    const opts = SECTOR_KEYS.map((k, i) => `<option value="${i}" ${i === this.sector ? "selected" : ""}>${esc(ui.t("p8Sector_" + k))}</option>`).join("");
    const cur = secPol(this.sector);
    const fb = this.policyFeedback;
    const body = `
      <div class="kv-grid p6-kv-compact">
        <div class="kv"><span>${ui.t("p8Utilization")}</span><strong data-p8-util>${pct(ui, chain.industrial_utilization, 1)}</strong></div>
        <div class="kv"><span>${ui.t("p8SupplyEff")}</span><strong data-p8-eff>${pct(ui, chain.supply_efficiency, 1)}</strong></div>
        <div class="kv"><span>${ui.t("p8ProfitMargin")}</span><strong data-p8-margin>${signedFrac(ui, chain.firm_profit_margin, 1)}</strong></div>
        <div class="kv"><span>${ui.t("p8Bottleneck")}</span><strong><span class="p8-bn-badge ${bn === "none" ? "ok" : "warn"}" data-p8-bottleneck="${esc(bn)}">${esc(bnLabel)}</span></strong></div>
      </div>
      <div class="p7-sub-head">${esc(ui.t("p8SectorShares"))}</div>
      <div class="p8-share-bar" data-p8-share-bar>${bar}</div>
      <div class="p8-share-legend">${legend}</div>
      <div class="p7-sub-head">${esc(ui.t("p8PolicyTitle"))}</div>
      <div class="p7-select-row">
        <label for="p8SectorSelect">${esc(ui.t("p8Sector"))}</label>
        <select id="p8SectorSelect" class="p7-select">${opts}</select>
        <span class="p7-muted" data-p8-current-policy>${esc(ui.t("p8CurrentPolicy"))}: ${signedBps(ui, cur.subsidy_bps)} / ${pct(ui, cur.tariff_bps / 10000, 1)}</span>
      </div>
      <div class="p8-slider-row">
        <label for="p8SubsidySlider">${esc(ui.t("p8Subsidy"))}</label>
        <input type="range" id="p8SubsidySlider" min="-500" max="2500" step="50" value="${this.draft.subsidyBps}">
        <output id="p8SubsidyVal" data-p8-subsidy>${signedBps(ui, this.draft.subsidyBps)}</output>
      </div>
      <div class="p8-slider-row">
        <label for="p8TariffSlider">${esc(ui.t("p8Tariff"))}</label>
        <input type="range" id="p8TariffSlider" min="0" max="4000" step="50" value="${this.draft.tariffBps}">
        <output id="p8TariffVal" data-p8-tariff>${pct(ui, this.draft.tariffBps / 10000, 1)}</output>
      </div>
      <div class="p6-btn-row"><button type="button" class="mini-btn p8-apply-btn" id="p8PolicyApplyBtn">${esc(ui.t("p8ApplyPolicy"))}</button></div>
      <div class="p8-policy-grid">${SECTOR_KEYS.map((k, i) => {
        const sp = secPol(i);
        return `<span class="p8-pol-chip ${i === this.sector ? "active" : ""}" data-p8-pol="${i}">${esc(ui.t("p8Sector_" + k))}: ${signedBps(ui, sp.subsidy_bps)} \u00b7 ${pct(ui, sp.tariff_bps / 10000, 1)}</span>`;
      }).join("")}</div>
      ${fb ? `<div class="p6-feedback ${fb.err ? "err" : "ok"}" data-p8-policy-msg data-p8-code="${fb.code}">${esc(fb.text)}</div>` : ""}`;
    return this._cardOpen("supply", "p8SupplyPolicyPanel", ui.t("p8SupplyTitle"), this._nationTag(nid), body).replace('data-p8-card="supply"', `data-p8-card="supply" data-p8-nation="${nid}"`);
  }

  // ------------------------------------------------------------------ Demografie & Arbeitsmarkt
  _cohortBlock(ui, label, d, scope) {
    const y = Math.max(0, Number(d.youth_share) || 0), w = Math.max(0, Number(d.working_share) || 0), e = Math.max(0, Number(d.elderly_share) || 0);
    return `
      <div class="p8-demo-block" data-p8-demo="${scope}">
        <div class="p8-demo-label">${label}</div>
        <div class="p8-cohort-bar" aria-hidden="true">
          <span class="p8-coh youth" style="width:${(y * 100).toFixed(2)}%"></span><span class="p8-coh working" style="width:${(w * 100).toFixed(2)}%"></span><span class="p8-coh elderly" style="width:${(e * 100).toFixed(2)}%"></span>
        </div>
        <div class="p8-cohort-legend">
          <span><i class="youth"></i>${esc(ui.t("p8Youth"))} <b data-p8-youth>${pct(ui, y, 1)}</b></span>
          <span><i class="working"></i>${esc(ui.t("p8Working"))} <b data-p8-working>${pct(ui, w, 1)}</b></span>
          <span><i class="elderly"></i>${esc(ui.t("p8Elderly"))} <b data-p8-elderly>${pct(ui, e, 1)}</b></span>
        </div>
        <div class="kv-grid p6-kv-compact">
          <div class="kv"><span>${ui.t("p8Unemployment")}</span><strong data-p8-unemp>${pct(ui, d.unemployment_rate, 1)}</strong></div>
          <div class="kv"><span>${ui.t("p8RealWage")}</span><strong data-p8-wage>${ui.fmtDec(d.real_wage_index, 1)}</strong></div>
          <div class="kv"><span>${ui.t("p8Participation")}</span><strong data-p8-part>${pct(ui, d.labor_participation, 1)}</strong></div>
        </div>
      </div>`;
  }

  demoHtml() {
    const ui = this.ui;
    const sim = ui.sim;
    if (!sim.getDemographics) return "";
    const demo = sim.getDemographics();
    const nid = this._activeNation();
    const nat = nid === null ? null : demo.nations.find((n) => n.nation_id === nid);
    const body = this._cohortBlock(ui, esc(ui.t("tsWorld")), demo.world, "world")
      + (nat ? this._cohortBlock(ui, this._nationTag(nid), nat, "nation") : "");
    return this._cardOpen("demo", "p8DemoPanel", ui.t("p8DemoTitle"), "", body);
  }

  // ------------------------------------------------------------------ Chunk 102: Side-by-Side Provinz-Vergleich
  _provinceCount() {
    return Array.isArray(this.ui.sim?.snapshot?.provinces) ? this.ui.sim.snapshot.provinces.length : 0;
  }

  _contrastingProvince(a) {
    const sim = this.ui.sim;
    const provs = sim?.snapshot?.provinces || [];
    if (provs.length < 2) return 0;
    const pa = provs[a] || provs[0];
    const inf = sim.getInfrastructure ? sim.getInfrastructure().provinces : [];
    const info = (i) => inf.find((x) => Number(x.id) === i) || { level: 0, city_tier: 0 };
    const ia = info(a);
    let best = -1, bestScore = -Infinity;
    for (let i = 0; i < provs.length; i++) {
      if (i === a) continue;
      const p = provs[i];
      const ib = info(i);
      let score = 0;
      if (Number(p.owner) !== Number(pa.owner)) score += 4;
      if (Number(p.biome) !== Number(pa.biome)) score += 2;
      score += Math.abs(Number(ib.city_tier) - Number(ia.city_tier));
      score += Math.abs(Number(ib.level) - Number(ia.level));
      const ga = Number(pa.gdp) || 0;
      score += Math.min(3, Math.abs((Number(p.gdp) || 0) - ga) / Math.max(1, ga));
      if (score > bestScore) { bestScore = score; best = i; }
    }
    return best < 0 ? (a === 0 ? 1 : 0) : best;
  }

  _cmpIds() {
    const n = this._provinceCount();
    if (!n) return { a: 0, b: 0 };
    const sel = this._selectedProvince();
    if (sel !== null && sel !== this._cmpLastSelected) {
      // Neue Provinzauswahl: A folgt der gewaehlten Provinz
      this.cmpA = sel;
      if (this.cmpB === sel) this.cmpB = null;
    }
    this._cmpLastSelected = sel;
    let a = this.cmpA;
    if (a === null || !Number.isInteger(a) || a < 0 || a >= n) a = sel !== null ? sel : 0;
    let b = this.cmpB;
    if (b === null || !Number.isInteger(b) || b < 0 || b >= n) b = this._contrastingProvince(a);
    return { a, b };
  }

  provinceCompareMetrics(pid) {
    const ui = this.ui;
    const sim = ui.sim;
    const p = sim.snapshot?.provinces?.[pid];
    if (!p) return null;
    const det = sim.getProvinceDetail ? sim.getProvinceDetail(pid) : null;
    const pi = sim.getProvinceInfrastructure ? sim.getProvinceInfrastructure(pid) : { infra_level: 0, city_tier: 0 };
    const owner = Number(p.owner);
    const chain = (sim.getSupplyChains ? sim.getSupplyChains() : []).find((c) => c.nation_id === owner) || null;
    const demo = sim.getDemographics ? sim.getDemographics() : null;
    const dn = demo ? (demo.nations.find((x) => x.nation_id === owner) || demo.world) : null;
    const biome = Number(det?.biome ?? p.biome) || 0;
    const biomes = ui.t("biomes") || [];
    const nationName = ui.nationName ? String(ui.nationName(owner) || "") : "";
    return {
      id: pid,
      nation: owner,
      nationLabel: owner >= 0 && owner !== 65535 ? "#" + (owner + 1) + (nationName ? " " + nationName : "") : "\u2014",
      terrain: biome,
      terrainLabel: biomes.length ? String(biomes[biome % biomes.length]) : String(biome),
      pop: Number(det?.pop ?? p.pop) || 0,
      gdp: Number(det?.gdp ?? p.gdp) || 0,
      infra: Number(pi.infra_level) || 0,
      tier: Number(pi.city_tier) || 0,
      supply: chain ? Number(chain.supply_efficiency) || 0 : NaN,
      unemp: dn ? Number(dn.unemployment_rate) || 0 : NaN,
      unrest: Number(det?.unrest ?? p.unrest) || 0,
    };
  }

  setCompareProvinces(a, b) {
    const n = this._provinceCount();
    if (a !== undefined && a !== null && Number.isInteger(Number(a)) && Number(a) >= 0 && Number(a) < n) this.cmpA = Number(a);
    if (b !== undefined && b !== null && Number.isInteger(Number(b)) && Number(b) >= 0 && Number(b) < n) this.cmpB = Number(b);
    this.ui.renderEconomyTab();
    if (this.ui.compareOpen) this.ui.renderComparePane(true);
    return this._cmpIds();
  }

  compareHtml(prefix = "") {
    const ui = this.ui;
    const n = this._provinceCount();
    if (!n) return "";
    const { a, b } = this._cmpIds();
    const A = this.provinceCompareMetrics(a);
    const B = this.provinceCompareMetrics(b);
    if (!A || !B) return "";
    const id = (x) => prefix + x;
    const opts = (sel) => (ui.sim.snapshot.provinces || []).map((p) =>
      '<option value="' + p.id + '"' + (Number(p.id) === sel ? " selected" : "") + '>#' + p.id + " \u00b7 #" + (Number(p.owner) + 1) + "</option>").join("");
    const rows = [
      ["nation", "p8CmpNation", "text", 0],
      ["terrain", "p8CmpTerrain", "text", 0],
      ["pop", "popLabel", "int", 1],
      ["gdp", "p8CmpGdp", "int", 1],
      ["infra", "p8InfraLevel", "lvl", 1],
      ["tier", "p8CityTier", "lvl", 1],
      ["supply", "p8SupplyEff", "pct", 1],
      ["unemp", "p8Unemployment", "pct", -1],
      ["unrest", "unrestLabel", "pct", -1],
    ];
    const fmt = (m, key, kind) => {
      if (kind === "text") return key === "nation" ? m.nationLabel : m.terrainLabel;
      const v = m[key];
      if (!Number.isFinite(v)) return "\u2014";
      if (kind === "pct") return pct(ui, v, 1);
      return ui.fmtInt(v);
    };
    const raw = (m, key, kind) => (kind === "text" ? (key === "nation" ? m.nation : m.terrain) : m[key]);
    const delta = (key, kind, better) => {
      if (kind === "text") {
        const same = key === "nation" ? A.nation === B.nation : A.terrain === B.terrain;
        return '<span class="p8cmp-delta neutral" data-p8cmp-delta="' + key + '">' + (same ? "=" : "\u2260") + "</span>";
      }
      const va = A[key], vb = B[key];
      if (!Number.isFinite(va) || !Number.isFinite(vb)) return '<span class="p8cmp-delta neutral" data-p8cmp-delta="' + key + '">\u2014</span>';
      const d = vb - va; // Delta = B gegenueber A
      const eps = kind === "pct" ? 0.0005 : 0.5;
      let cls = "neutral";
      if (Math.abs(d) > eps) cls = (d > 0) === (better > 0) ? "good" : "bad";
      const sign = d > eps ? "+" : d < -eps ? MINUS : "\u00b1";
      const txt = kind === "pct" ? sign + ui.fmtDec(Math.abs(d) * 100, 1) + " pp" : sign + ui.fmtInt(Math.abs(d));
      return '<span class="p8cmp-delta ' + cls + '" data-p8cmp-delta="' + key + '" data-delta="' + d + '">' + txt + "</span>";
    };
    const bodyRows = rows.map(([key, label, kind, better]) =>
      '<div class="p8cmp-row" role="row" data-p8cmp-metric="' + key + '"><span class="p8cmp-metric">' + esc(ui.t(label)) + '</span>' +
      '<span class="p8cmp-a" data-p8cmp-a-val="' + esc(raw(A, key, kind)) + '">' + esc(fmt(A, key, kind)) + '</span>' +
      '<span class="p8cmp-b" data-p8cmp-b-val="' + esc(raw(B, key, kind)) + '">' + esc(fmt(B, key, kind)) + '</span>' +
      delta(key, kind, better) + '</div>').join("");
    const card = (slot, pid, m) =>
      '<div class="p8cmp-card" data-p8cmp-card="' + slot + '" data-p8cmp-prov="' + pid + '"><div class="p8cmp-card-title">' + slot.toUpperCase() + ' \u00b7 ' + esc(ui.t("provLabel")) + ' #' + pid + '</div>' +
      '<div class="p8cmp-card-sub">' + esc(m.nationLabel) + ' \u00b7 ' + esc(m.terrainLabel) + '</div>' +
      '<button type="button" class="mini-btn" data-p8cmp-focus="' + pid + '" id="' + id(slot === "a" ? "p8CmpFocusA" : "p8CmpFocusB") + '">' + esc(ui.t("p8FocusBtn")) + '</button></div>';
    const body =
      '<div class="p8cmp-selects">' +
        '<label class="p8cmp-sel"><span class="cmp-slot">A</span><select id="' + id("p8CmpSelectA") + '" data-p8cmp-select="a" aria-label="' + esc(ui.t("p8CmpProvinceA")) + '">' + opts(a) + '</select></label>' +
        '<label class="p8cmp-sel"><span class="cmp-slot">B</span><select id="' + id("p8CmpSelectB") + '" data-p8cmp-select="b" aria-label="' + esc(ui.t("p8CmpProvinceB")) + '">' + opts(b) + '</select></label>' +
      '</div>' +
      '<div class="p8cmp-grid" role="table" data-p8cmp-a="' + a + '" data-p8cmp-b="' + b + '">' +
        '<div class="p8cmp-row p8cmp-head" role="row"><span>' + esc(ui.t("compareMetric")) + '</span><span data-p8cmp-head="a">A \u00b7 #' + a + '</span><span data-p8cmp-head="b">B \u00b7 #' + b + '</span><span>\u0394 B\u2212A</span></div>' +
        bodyRows +
      '</div>' +
      '<div class="p8cmp-cols">' + card("a", a, A) + card("b", b, B) + '</div>' +
      '<p class="p8cmp-note">' + esc(ui.t("p8CmpNote")) + '</p>';
    return '<details class="p6-pol-card p7-card p8-card p8cmp" id="' + id("p8ProvCompare") + '" ' + (this.open.compare ? "open" : "") + ' data-p8-card="compare" data-p8cmp-root="' + (prefix || "economy") + '">' +
      '<summary class="p6-pol-head p8-head"><span>' + esc(ui.t("p8CmpTitle")) + '</span><span class="p8-badge-wrap"><span class="p7-season-pill">#' + a + ' / #' + b + '</span></span></summary>' +
      '<div class="p8-body">' + body + '</div></details>';
  }

  bindCompare(root) {
    if (!root) return;
    const ui = this.ui;
    root.querySelectorAll('details[data-p8-card="compare"]').forEach((d) => {
      d.addEventListener("toggle", () => { this.open.compare = d.open; });
    });
    root.querySelectorAll("[data-p8cmp-select]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const v = Number(sel.value);
        if (!Number.isInteger(v)) return;
        if (sel.dataset.p8cmpSelect === "a") this.cmpA = v; else this.cmpB = v;
        ui.renderEconomyTab();
        if (ui.compareOpen) ui.renderComparePane(true);
      });
    });
    root.querySelectorAll("[data-p8cmp-focus]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.dataset.p8cmpFocus);
        if (Number.isInteger(pid) && ui.viewport && typeof ui.viewport.focusProvince === "function") ui.viewport.focusProvince(pid, 650);
      });
    });
  }

  economyHtml() {
    return `<div class="p8-cockpit" id="p8Cockpit">${this.infraHtml()}${this.supplyHtml()}${this.demoHtml()}${this.compareHtml("")}</div>`;
  }

  _infraErrorText(code) {
    const ui = this.ui;
    const key = { [-1]: "p8InfraErrHandle", [-2]: "p8InfraErrProvince", [-3]: "p8InfraErrLevel", [-4]: "p8InfraErrEpoch", [-5]: "p8InfraErrTreasury" }[code] || "p8InfraErrHandle";
    return ui.t(key);
  }

  bind(host) {
    const ui = this.ui;
    const root = host.querySelector("#p8Cockpit");
    if (!root) return;
    this.bindCompare(root);
    root.querySelectorAll("details[data-p8-card]").forEach((d) => {
      d.addEventListener("toggle", () => { this.open[d.dataset.p8Card] = d.open; });
    });
    const vis = root.querySelector("#p8InfraVisChk");
    if (vis) {
      vis.addEventListener("change", () => {
        ui.viewport?.setInfrastructureVisible?.(vis.checked);
      });
    }
    root.querySelectorAll("[data-p8-build]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = this._selectedProvince();
        const lv = Number(btn.dataset.p8Build);
        if (pid === null) {
          this.infraFeedback = { err: true, code: -2, text: ui.t("p8NoProvince") };
          ui.renderEconomyTab();
          return;
        }
        const res = ui.sim.buildInfrastructure(pid, lv);
        const code = res ? res.code : -1;
        if (res && res.ok) {
          this.infraFeedback = { err: false, code, text: ui.t("p8InfraOk").replace("{level}", ui.t("p8Build" + lv)).replace("{pid}", "#" + pid).replace("{cost}", ui.fmtInt(INFRA_COSTS[lv])) };
          ui.audio?.playSfx?.("districtBuilt");
          ui.updateLiveViews();
          if (ui.viewport && typeof ui.viewport.syncPhase8Graphics === "function") ui.viewport.syncPhase8Graphics(ui.sim);
        } else {
          this.infraFeedback = { err: true, code, text: this._infraErrorText(code) };
          ui.renderEconomyTab();
        }
      });
    });
    const focus = root.querySelector("#p8FocusBtn");
    if (focus) {
      focus.addEventListener("click", () => {
        const pid = this._selectedProvince();
        if (pid === null) return;
        if (ui.viewport && typeof ui.viewport.focusProvince === "function") ui.viewport.focusProvince(pid, 700);
      });
    }
    const sel = root.querySelector("#p8SectorSelect");
    if (sel) {
      sel.addEventListener("change", () => {
        const v = Number(sel.value);
        if (Number.isInteger(v) && v >= 0 && v < 4) this.sector = v;
        this.draft = null;
        this.policyFeedback = null;
        ui.renderEconomyTab();
      });
    }
    const sub = root.querySelector("#p8SubsidySlider");
    const tar = root.querySelector("#p8TariffSlider");
    if (sub) {
      sub.addEventListener("input", () => {
        if (this.draft) this.draft.subsidyBps = Number(sub.value);
        const out = root.querySelector("#p8SubsidyVal");
        if (out) out.textContent = signedBps(ui, Number(sub.value));
      });
    }
    if (tar) {
      tar.addEventListener("input", () => {
        if (this.draft) this.draft.tariffBps = Number(tar.value);
        const out = root.querySelector("#p8TariffVal");
        if (out) out.textContent = pct(ui, Number(tar.value) / 10000, 1);
      });
    }
    const apply = root.querySelector("#p8PolicyApplyBtn");
    if (apply) {
      apply.addEventListener("click", () => {
        const nid = this._activeNation();
        if (nid === null || !this.draft) return;
        const subsidy = sub ? Number(sub.value) : this.draft.subsidyBps;
        const tariff = tar ? Number(tar.value) : this.draft.tariffBps;
        const res = ui.sim.setSectorPolicy(nid, this.sector, subsidy, tariff);
        const code = res ? res.code : -1;
        if (res && res.ok) {
          const now = ui.sim.getSectorPolicies().find((x) => x.nation_id === nid)?.sectors.find((s) => s.sector_id === this.sector) || { subsidy_bps: subsidy, tariff_bps: tariff };
          this.draft = { nation: nid, sector: this.sector, subsidyBps: now.subsidy_bps, tariffBps: now.tariff_bps };
          this.policyFeedback = {
            err: false, code,
            text: ui.t("p8PolicyOk").replace("{sector}", ui.t("p8Sector_" + SECTOR_KEYS[this.sector])).replace("{nation}", "#" + (nid + 1))
              .replace("{subsidy}", signedBps(ui, now.subsidy_bps)).replace("{tariff}", pct(ui, now.tariff_bps / 10000, 1)),
          };
          ui.updateLiveViews();
        } else {
          const key = code === -2 ? "p8PolicyErrNation" : (code === -3 ? "p8PolicyErrSector" : "p8PolicyErrHandle");
          this.policyFeedback = { err: true, code, text: ui.t(key) };
          ui.renderEconomyTab();
        }
      });
    }
  }
}
