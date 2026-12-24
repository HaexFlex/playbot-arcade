// phase6_politics.js — Inselkronik Studio Phase 6: Domestic Politics (Factions), Sovereign Credit Market & Ecology
// Uses de-CH comma decimals, U+2212 minus, and zero Eszett.

import { FACTION_KEYS } from "./sim_adapter.js";

const MINUS = "\u2212";

function ratingClass(rating) {
  const r = String(rating || "AA").toUpperCase();
  if (r === "AAA" || r === "AA") return "good";
  if (r === "A" || r === "BBB") return "mid";
  if (r === "BB" || r === "B") return "warn";
  return "bad";
}

function fmtSignedPct(ui, val, dec = 1) {
  const n = Number(val) || 0;
  const pct = n * 100;
  if (Math.abs(pct) < 1e-6) return ui.fmtDec(0, dec) + " %";
  const sign = pct > 0 ? "+" : MINUS;
  return sign + ui.fmtDec(Math.abs(pct), dec) + " %";
}

function barColor(val) {
  if (val >= 0.65) return "#3fb950";
  if (val >= 0.42) return "#d29922";
  return "#e05252";
}

export class Phase6Politics {
  constructor(ui) {
    this.ui = ui;
    this.lastCreditMsg = "";
    this.lastCreditErr = false;
    this.lastFactionMsg = "";
    this.lastFactionErr = false;
  }

  _activeNationRow() {
    const rows = this.ui.sim?.metrics?.nations_summary || [];
    if (!rows.length) return null;
    const sel = this.ui.selectedNation;
    if (sel !== null && sel !== undefined) {
      const found = rows.find((n) => n.id === sel);
      if (found) return found;
    }
    return rows[0];
  }

  nationsPoliticsHtml() {
    const ui = this.ui;
    const nat = this._activeNationRow();
    if (!nat) return "";
    const nid = nat.id;
    const nCol = ui._nationColor(nid);
    const rating = String(nat.credit_rating || "AA");
    const bondYield = Number(nat.bond_yield ?? 0.03);
    const debtToGdp = Number(nat.debt_to_gdp ?? 0);
    const treasury = Number(nat.treasury ?? 0);
    const debt = Number(nat.debt ?? 0);
    const resist = Number(nat.reform_resistance ?? 0);
    const factions = Array.isArray(nat.factions) ? nat.factions : [];
    const hist = ui.sim.getHistoryJson ? ui.sim.getHistoryJson() : [];
    const hasDefault = hist.some((h) => h && h.major_event === "sovereign_default");

    const creditBanner = rating === "CCC"
      ? `<div class="p6-alert-bad" data-p6-default-alert>${ui.t("p6DefaultAlert")}</div>`
      : (hasDefault ? `<div class="p6-alert-warn">${ui.t("p6DefaultHistoryNote")}</div>` : "");

    const creditHtml = `
      <div class="p6-pol-card" id="p6CreditPanel" data-p6-nation="${nid}">
        <div class="p6-pol-head">
          <span>${ui.t("p6CreditTitle")} <span class="swatch" style="background:${nCol}"></span>#${nid + 1}</span>
          <span class="p6-rating-pill ${ratingClass(rating)}" data-p6-rating>${rating}</span>
        </div>
        ${creditBanner}
        <div class="kv-grid p6-kv-compact">
          <div class="kv"><span>${ui.t("p6BondYield")}</span><strong data-p6-yield>${ui.fmtDec(bondYield * 100, 2)} %</strong></div>
          <div class="kv"><span>${ui.t("p6DebtToGdp")}</span><strong data-p6-dtg>${ui.fmtDec(debtToGdp * 100, 1)} %</strong></div>
          <div class="kv"><span>${ui.t("p6TreasuryLabel")}</span><strong data-p6-treasury>${ui.fmtInt(treasury)}</strong></div>
          <div class="kv"><span>${ui.t("p6DebtLabel")}</span><strong data-p6-debt>${ui.fmtInt(debt)}</strong></div>
        </div>
        <div class="p6-btn-row">
          <button type="button" class="mini-btn" data-p6-bond="250">${ui.t("p6IssueBond250")}</button>
          <button type="button" class="mini-btn" data-p6-bond="1000">${ui.t("p6IssueBond1000")}</button>
          <button type="button" class="mini-btn" data-p6-bond="-250">${ui.t("p6RepayBond250")}</button>
          <button type="button" class="mini-btn" data-p6-bond="-1000">${ui.t("p6RepayBond1000")}</button>
        </div>
        ${this.lastCreditMsg ? `<div class="p6-feedback ${this.lastCreditErr ? "err" : "ok"}" data-p6-credit-msg>${this.lastCreditMsg}</div>` : ""}
      </div>`;

    const factionRowsHtml = factions.map((f) => {
      const fid = Number(f.id) || 0;
      const key = FACTION_KEYS[fid] || "agrarian";
      const loyalty = Math.max(0, Math.min(1, Number(f.loyalty) || 0));
      const infl = Math.max(0, Math.min(1, Number(f.influence) || 0));
      const trend = Number(f.trend) || 0;
      const trendCls = trend > 0.0005 ? "pos" : (trend < -0.0005 ? "neg" : "flat");
      return `
        <div class="p6-fac-row" data-p6-faction="${fid}">
          <div class="p6-fac-top">
            <span class="p6-fac-name">${ui.t("p6Fac_" + key)}</span>
            <span class="p6-fac-meta">
              <span title="${ui.t("p6FacInfluence")}">${ui.t("p6FacInflShort")} ${ui.fmtDec(infl * 100, 1)} %</span> ·
              <span class="p6-trend ${trendCls}" title="${ui.t("p6FacTrend")}">${fmtSignedPct(ui, trend, 2)}</span>
            </span>
          </div>
          <div class="bar-wrap p6-fac-bar">
            <div class="bar-label"><span>${ui.t("p6FacLoyalty")}</span><strong data-p6-loyalty="${fid}">${ui.fmtDec(loyalty * 100, 1)} %</strong></div>
            <div class="bar-track"><div class="bar-fill" style="width:${(loyalty * 100).toFixed(1)}%;background:${barColor(loyalty)}"></div></div>
          </div>
          <div class="p6-btn-row">
            <button type="button" class="mini-btn" data-p6-fac-id="${fid}" data-p6-fac-act="0">${ui.t("p6ActSubsidize")}</button>
            <button type="button" class="mini-btn" data-p6-fac-id="${fid}" data-p6-fac-act="1">${ui.t("p6ActCharter")}</button>
            <button type="button" class="mini-btn" data-p6-fac-id="${fid}" data-p6-fac-act="2">${ui.t("p6ActCrackdown")}</button>
          </div>
        </div>`;
    }).join("");

    const factionsHtml = `
      <div class="p6-pol-card" id="p6FactionsPanel" data-p6-nation="${nid}">
        <div class="p6-pol-head">
          <span>${ui.t("p6FactionsTitle")} <span class="swatch" style="background:${nCol}"></span>#${nid + 1}</span>
          <span class="p6-resist-badge" data-p6-resist title="${ui.t("p6ReformResistTip")}">${ui.t("p6ReformResist")}: ${ui.fmtDec(resist * 100, 1)} %</span>
        </div>
        ${factionRowsHtml || `<div class="p5-empty">${ui.t("p6NoFactions")}</div>`}
        ${this.lastFactionMsg ? `<div class="p6-feedback ${this.lastFactionErr ? "err" : "ok"}" data-p6-faction-msg>${this.lastFactionMsg}</div>` : ""}
      </div>`;

    return creditHtml + factionsHtml;
  }

  bindNationsPolitics(host) {
    const ui = this.ui;
    const creditPanel = host.querySelector("#p6CreditPanel");
    if (creditPanel) {
      const nid = Number(creditPanel.dataset.p6Nation);
      creditPanel.querySelectorAll("[data-p6-bond]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const amt = Number(btn.dataset.p6Bond);
          const rc = ui.sim.issueBond(nid, amt);
          if (rc === 0) {
            this.lastCreditErr = false;
            this.lastCreditMsg = amt > 0
              ? ui.t("p6BondIssuedOk").replace("{amt}", ui.fmtInt(amt))
              : ui.t("p6BondRepaidOk").replace("{amt}", ui.fmtInt(Math.abs(amt)));
            ui.audio?.playSfx?.("lawChange");
            ui.updateLiveViews();
          } else {
            this.lastCreditErr = true;
            this.lastCreditMsg = amt > 0 ? ui.t("p6BondErrLimit") : ui.t("p6BondErrRepay");
            ui.renderNationsTab();
          }
        });
      });
    }

    const facPanel = host.querySelector("#p6FactionsPanel");
    if (facPanel) {
      const nid = Number(facPanel.dataset.p6Nation);
      facPanel.querySelectorAll("[data-p6-fac-act]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const fid = Number(btn.dataset.p6FacId);
          const act = Number(btn.dataset.p6FacAct);
          const rc = ui.sim.appeaseFaction(nid, fid, act);
          const facName = ui.t("p6Fac_" + (FACTION_KEYS[fid] || "agrarian"));
          if (rc === 0) {
            this.lastFactionErr = false;
            const okKey = act === 0 ? "p6FacOkSubsidize" : (act === 1 ? "p6FacOkCharter" : "p6FacOkCrackdown");
            this.lastFactionMsg = ui.t(okKey).replace("{fac}", facName);
            ui.audio?.playSfx?.("lawChange");
            ui.updateLiveViews();
          } else {
            this.lastFactionErr = true;
            this.lastFactionMsg = ui.t("p6FacErrTreasury");
            ui.renderNationsTab();
          }
        });
      });
    }
  }

  provinceEcologyHtml(pid, det) {
    const ui = this.ui;
    if (!det) return "";
    const soil = Number(det.soil_health);
    const forest = Number(det.forest_cover);
    if (!Number.isFinite(soil) && !Number.isFinite(forest)) return "";
    const s = Math.max(0, Math.min(1, Number.isFinite(soil) ? soil : 1));
    const f = Math.max(0, Math.min(1, Number.isFinite(forest) ? forest : 0));
    const depletedTag = s < 0.55 ? `<span class="tag danger">${ui.t("p6EcoDepletedTag")}</span>` : "";
    return `
      <div class="p6-eco-box" id="p6ProvEcology" data-p6-prov="${pid}">
        <div class="p6-pol-head">
          <span>${ui.t("p6EcoTitle")}</span>
          ${depletedTag}
        </div>
        <div class="bar-wrap">
          <div class="bar-label"><span>${ui.t("p6SoilHealth")}</span><strong data-p6-soil>${ui.fmtDec(s * 100, 1)} %</strong></div>
          <div class="bar-track"><div class="bar-fill" style="width:${(s * 100).toFixed(1)}%;background:${barColor(s)}"></div></div>
        </div>
        <div class="bar-wrap">
          <div class="bar-label"><span>${ui.t("p6ForestCover")}</span><strong data-p6-forest>${ui.fmtDec(f * 100, 1)} %</strong></div>
          <div class="bar-track"><div class="bar-fill" style="width:${(f * 100).toFixed(1)}%;background:${f >= 0.4 ? "#2da44e" : "#8b949e"}"></div></div>
        </div>
      </div>`;
  }

  worldEcologyHtml() {
    const ui = this.ui;
    const eco = ui.sim.getEcologySummary ? ui.sim.getEcologySummary() : null;
    if (!eco) return "";
    const top = Array.isArray(eco.top_depleted) ? eco.top_depleted : [];
    const listHtml = top.length
      ? top.map((d) => `
          <button type="button" class="p6-eco-jump" data-p6-eco-prov="${d.prov_id}">
            <span>#${d.prov_id} (R${Number(d.nation_id) + 1})</span>
            <span>${ui.t("p6SoilShort")} ${ui.fmtDec((Number(d.soil_health) || 0) * 100, 1)} % · ${ui.t("p6ForestShort")} ${ui.fmtDec((Number(d.forest_cover) || 0) * 100, 1)} %</span>
          </button>`).join("")
      : `<div class="p5-empty">${ui.t("p6EcoAllHealthy")}</div>`;
    return `
      <div class="p6-pol-card" id="p6WorldEcologyPanel">
        <div class="p6-pol-head">
          <span>${ui.t("p6WorldEcoTitle")}</span>
          <span class="p4-badge" data-p6-depleted-count>${ui.fmtInt(eco.depleted_provinces)}</span>
        </div>
        <div class="kv-grid p6-kv-compact">
          <div class="kv"><span>${ui.t("p6AvgSoil")}</span><strong data-p6-avg-soil>${ui.fmtDec(eco.avg_soil_health * 100, 1)} %</strong></div>
          <div class="kv"><span>${ui.t("p6AvgForest")}</span><strong data-p6-avg-forest>${ui.fmtDec(eco.avg_forest_cover * 100, 1)} %</strong></div>
        </div>
        <div class="p6-eco-list">${listHtml}</div>
      </div>`;
  }

  bindWorldEcology(host) {
    const ui = this.ui;
    host.querySelectorAll("[data-p6-eco-prov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.dataset.p6EcoProv);
        if (Number.isInteger(pid) && pid >= 0) {
          ui.focusProvince(pid, { inspect: true });
        }
      });
    });
  }
}
