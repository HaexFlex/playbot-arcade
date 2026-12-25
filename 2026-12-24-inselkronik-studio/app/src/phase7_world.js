// phase7_world.js — Inselkronik Studio Phase 7: Jahreszeiten & Klima, Handelspolitik & Waehrung, Kultur & Monumente
// de-CH: Komma-Dezimalen, U+2212 als Minus, Tausender-Apostroph ueber die bestehenden UI-Formatter, 0 Eszett.

import { SEASON_KEYS, TRADE_POLICY_KEYS, MONUMENT_KEYS, MONUMENT_COSTS, MONUMENT_MAX_PER_NATION } from "./sim_adapter.js";

const MINUS = "\u2212";
const SEASON_ICONS = ["\ud83c\udf31", "\u2600\ufe0f", "\ud83c\udf42", "\u2744\ufe0f"];
const EVENT_ICONS = { drought: "\ud83c\udf1e", storm_surge: "\ud83c\udf0a", cold_snap: "\ud83e\udd76", bumper_harvest: "\ud83c\udf3e" };

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function fmtMult(ui, v) {
  return "\u00d7" + ui.fmtDec(Number(v) || 0, 2);
}

function fmtSignedPct(ui, val, dec = 1) {
  const pct = (Number(val) || 0) * 100;
  if (Math.abs(pct) < 0.5 * 10 ** -dec) return ui.fmtDec(0, dec) + " %";
  return (pct > 0 ? "+" : MINUS) + ui.fmtDec(Math.abs(pct), dec) + " %";
}

export class Phase7World {
  constructor(ui) {
    this.ui = ui;
    this.tradeTarget = null; // gewaehlte Zielnation im Handelspolitik-Panel
    this.tradeFeedback = null; // { key, err, a, b, policy }
    this.monumentFeedback = null; // { key, err, kind, pid, cost }
    this.monumentKind = 0;
  }

  _activeNations() {
    const s = this.ui.sim?.snapshot;
    const rows = this.ui.sim?.metrics?.nations_summary || [];
    const ids = rows.map((n) => Number(n.id));
    const owned = new Set((s?.provinces || []).map((p) => p.owner));
    const active = ids.filter((id) => owned.has(id));
    return active.length ? active : ids;
  }

  _activeNation() {
    const active = this._activeNations();
    if (!active.length) return null;
    const sel = this.ui.selectedNation;
    if (sel !== null && sel !== undefined && active.includes(Number(sel))) return Number(sel);
    return active[0];
  }

  _nationTag(nid) {
    const col = this.ui._nationColor ? this.ui._nationColor(nid) : "#999";
    return `<span class="swatch" style="background:${col}"></span>#${Number(nid) + 1}`;
  }

  _feedbackText(fb) {
    if (!fb) return "";
    const ui = this.ui;
    let txt = ui.t(fb.key);
    if (fb.a !== undefined) txt = txt.replace("{a}", "#" + (fb.a + 1));
    if (fb.b !== undefined) txt = txt.replace("{b}", "#" + (fb.b + 1));
    if (fb.policy) txt = txt.replace("{policy}", ui.t("p7Policy_" + fb.policy));
    if (fb.kind) txt = txt.replace("{kind}", ui.t("p7Mon_" + fb.kind));
    if (fb.pid !== undefined) txt = txt.replace("{pid}", "#" + fb.pid);
    if (fb.cost !== undefined && fb.cost !== null) txt = txt.replace("{cost}", ui.fmtInt(fb.cost));
    return txt;
  }

  // ------------------------------------------------------------------ Klima & Jahreszeiten
  climateHtml() {
    const ui = this.ui;
    const sim = ui.sim;
    if (!sim.getClimateSummary) return "";
    const c = sim.getClimateSummary();
    const idx = c.season_index;
    const seasons = ui.t("seasons");
    const seasonName = Array.isArray(seasons) ? seasons[idx] : ui.t("p7Season_" + SEASON_KEYS[idx]);
    const events = c.climate_events || [];
    const evHtml = events.length
      ? events.map((e) => {
          const provs = e.province_ids.slice(0, 8).map((pid) =>
            `<button type="button" class="p7-prov-chip" data-p7-prov="${pid}">#${pid}</button>`).join("");
          const more = e.province_ids.length > 8 ? `<span class="p7-muted">+${ui.fmtInt(e.province_ids.length - 8)}</span>` : "";
          return `
          <div class="p7-event p7-event-${esc(e.kind)}" data-p7-event="${esc(e.kind)}">
            <div class="p7-event-top">
              <span class="p7-event-name">${EVENT_ICONS[e.kind] || ""} ${esc(ui.t("p7Event_" + e.kind))}</span>
              <span class="p7-event-meta">${ui.t("p7Intensity")} ${ui.fmtDec(e.intensity * 100, 0)} % · ${ui.t("p7Remaining")} <strong data-p7-remaining>${ui.fmtInt(e.ticks_remaining)}</strong> ${ui.t("p7Ticks")}</span>
            </div>
            <div class="p7-event-provs"><span class="p7-muted">${ui.t("p7Affected")} (${ui.fmtInt(e.province_ids.length)}):</span> ${provs}${more}</div>
          </div>`;
        }).join("")
      : `<div class="p5-empty p7-calm" data-p7-calm>${ui.t("p7CalmWeather")}</div>`;
    return `
      <div class="p6-pol-card p7-card" id="p7ClimatePanel" data-p7-season="${esc(c.season)}" data-p7-season-index="${idx}">
        <div class="p6-pol-head">
          <span>${ui.t("p7ClimateTitle")}</span>
          <span class="p7-season-pill p7-season-${esc(c.season)}" data-p7-season-name>${SEASON_ICONS[idx]} ${esc(seasonName)}</span>
        </div>
        <div class="kv-grid p6-kv-compact">
          <div class="kv"><span>${ui.t("p7AgriEffect")}</span><strong data-p7-agri>${fmtMult(ui, c.agriculture)}</strong></div>
          <div class="kv"><span>${ui.t("p7SeaTradeEffect")}</span><strong data-p7-sea>${fmtMult(ui, c.sea_trade)}</strong></div>
        </div>
        <div class="p7-season-note p7-muted">${esc(ui.t("p7SeasonNote_" + SEASON_KEYS[idx]))}</div>
        <div class="p7-sub-head">${ui.t("p7EventsTitle")} <span class="p4-badge" data-p7-event-count>${ui.fmtInt(events.length)}</span></div>
        <div class="p7-events">${evHtml}</div>
      </div>`;
  }

  bindClimate(host) {
    const ui = this.ui;
    host.querySelectorAll("[data-p7-prov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.dataset.p7Prov);
        if (Number.isInteger(pid) && pid >= 0 && ui.focusProvince) ui.focusProvince(pid, { inspect: true });
      });
    });
  }

  // ------------------------------------------------------------------ Handelspolitik & Waehrung
  tradeCurrencyHtml() {
    const ui = this.ui;
    const sim = ui.sim;
    if (!sim.getTradeAgreements) return "";
    const nid = this._activeNation();
    if (nid === null) return "";
    const active = this._activeNations();
    const targets = active.filter((id) => id !== nid);
    if (this.tradeTarget === null || !targets.includes(this.tradeTarget)) this.tradeTarget = targets.length ? targets[0] : null;
    const st = sim.getNationPhase7Stats(nid);
    const agreements = sim.getTradeAgreements();

    const nationRows = active.map((id) => {
      const s = sim.getNationPhase7Stats(id);
      return `<tr data-p7-cur-nation="${id}" class="${id === nid ? "selected" : ""}">
          <td>${this._nationTag(id)}</td>
          <td data-p7-currency>${ui.fmtDec(s.currency_strength, 3)}</td>
          <td data-p7-inflation>${fmtSignedPct(ui, s.inflation_rate, 2)}</td>
        </tr>`;
    }).join("");

    const agrHtml = agreements.length
      ? agreements.map((t) => `<div class="p7-agr-row" data-p7-agr="${t.nation_a}-${t.nation_b}" data-p7-agr-policy="${esc(t.policy)}">
            <span>${this._nationTag(t.nation_a)} \u2194 ${this._nationTag(t.nation_b)}</span>
            <span class="p7-policy-pill ${esc(t.policy)}">${esc(ui.t("p7Policy_" + t.policy))}</span>
          </div>`).join("")
      : `<div class="p5-empty" data-p7-no-agr>${ui.t("p7NoAgreements")}</div>`;

    const cur = this.tradeTarget === null ? "standard" : sim.getTradePolicy(nid, this.tradeTarget);
    const opts = targets.map((id) => `<option value="${id}" ${id === this.tradeTarget ? "selected" : ""}>#${id + 1}</option>`).join("");
    const btns = TRADE_POLICY_KEYS.map((p, k) =>
      `<button type="button" class="mini-btn p7-policy-btn ${p === cur ? "active" : ""}" data-p7-policy="${k}" ${this.tradeTarget === null ? "disabled" : ""} aria-pressed="${p === cur}">${esc(ui.t("p7Policy_" + p))}</button>`).join("");
    const fb = this.tradeFeedback;

    return `
      <div class="p6-pol-card p7-card" id="p7TradeCurrencyPanel" data-p7-nation="${nid}">
        <div class="p6-pol-head">
          <span>${ui.t("p7TradeTitle")}</span>
          <span>${this._nationTag(nid)}</span>
        </div>
        <div class="kv-grid p6-kv-compact">
          <div class="kv"><span>${ui.t("p7CurrencyStrength")}</span><strong data-p7-currency-active>${ui.fmtDec(st.currency_strength, 3)}</strong></div>
          <div class="kv"><span>${ui.t("p7InflationRate")}</span><strong data-p7-inflation-active>${fmtSignedPct(ui, st.inflation_rate, 2)}</strong></div>
        </div>
        <div class="p7-table-wrap"><table class="data-table p7-cur-table">
          <thead><tr><th>${ui.t("nationCol")}</th><th>${ui.t("p7CurrencyStrength")}</th><th>${ui.t("p7InflationRate")}</th></tr></thead>
          <tbody>${nationRows}</tbody>
        </table></div>
        <div class="p7-sub-head">${ui.t("p7AgreementsTitle")} <span class="p4-badge" data-p7-agr-count>${ui.fmtInt(agreements.length)}</span></div>
        <div class="p7-agr-list">${agrHtml}</div>
        <div class="p7-sub-head">${ui.t("p7SetPolicyTitle")}</div>
        <div class="p7-select-row">
          <label for="p7TradeTarget">${ui.t("p7TargetNation")}</label>
          <select id="p7TradeTarget" class="p7-select">${opts}</select>
          <span class="p7-muted" data-p7-current-policy>${ui.t("p7CurrentPolicy")}: ${esc(ui.t("p7Policy_" + cur))}</span>
        </div>
        <div class="p6-btn-row p7-policy-row">${btns}</div>
        ${fb ? `<div class="p6-feedback ${fb.err ? "err" : "ok"}" data-p7-trade-msg>${esc(this._feedbackText(fb))}</div>` : ""}
      </div>`;
  }

  bindTradeCurrency(host) {
    const ui = this.ui;
    const panel = host.querySelector("#p7TradeCurrencyPanel");
    if (!panel) return;
    const nid = Number(panel.dataset.p7Nation);
    const sel = panel.querySelector("#p7TradeTarget");
    if (sel) {
      sel.addEventListener("change", () => {
        const v = Number(sel.value);
        if (Number.isInteger(v)) this.tradeTarget = v;
        ui.renderNationsTab();
      });
    }
    panel.querySelectorAll("[data-p7-policy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = Number(btn.dataset.p7Policy);
        const target = this.tradeTarget;
        if (target === null) return;
        const res = ui.sim.setTradePolicy(nid, target, k);
        const policy = TRADE_POLICY_KEYS[k] || "standard";
        if (res && res.ok) {
          this.tradeFeedback = { key: "p7TradeOk", err: false, a: nid, b: target, policy };
          if (k === 1) ui.audio?.playEvent?.("trade_treaty");
          else if (k === 2) ui.audio?.playEvent?.("embargo");
          else ui.audio?.playSfx?.("diplomacy");
          ui.updateLiveViews();
        } else {
          const code = res ? res.code : -1;
          this.tradeFeedback = { key: code === -2 ? "p7TradeErrNation" : (code === -3 ? "p7TradeErrPolicy" : "p7TradeErrGeneric"), err: true, a: nid, b: target };
          ui.renderNationsTab();
        }
      });
    });
  }

  // ------------------------------------------------------------------ Kultur, Alphabetisierung & Monumente
  _monumentProvince(nid) {
    const s = this.ui.sim?.snapshot;
    const provs = s?.provinces || [];
    const sel = this.ui.viewport?.selectedProv;
    if (sel !== null && sel !== undefined && provs[sel] && provs[sel].owner === nid) return { pid: sel, source: "selected" };
    let first = -1;
    let city = -1;
    for (const p of provs) {
      if (p.owner !== nid) continue;
      if (first < 0) first = p.id;
      if (city < 0 && p.hasCity) city = p.id;
    }
    if (city >= 0) return { pid: city, source: "capital" };
    return { pid: first, source: "capital" };
  }

  cultureMonumentsHtml() {
    const ui = this.ui;
    const sim = ui.sim;
    if (!sim.getMonuments) return "";
    const nid = this._activeNation();
    if (nid === null) return "";
    const st = sim.getNationPhase7Stats(nid);
    const mons = sim.getMonuments(nid);
    const owned = new Set(mons.map((m) => m.kind));
    const target = this._monumentProvince(nid);

    const listHtml = mons.length
      ? mons.map((m) => {
          const pct = Math.round(m.progress * 1000) / 10;
          return `<div class="p7-mon-row" data-p7-mon="${m.id}" data-p7-mon-kind="${esc(m.kind)}" data-p7-mon-completed="${m.completed ? "1" : "0"}">
            <div class="p7-mon-top">
              <button type="button" class="p7-prov-chip" data-p7-prov="${m.province_id}">#${m.province_id}</button>
              <span class="p7-mon-name">${esc(ui.t("p7Mon_" + m.kind))}</span>
              <span class="p7-mon-state ${m.completed ? "done" : "building"}" data-p7-mon-state>${m.completed ? ui.t("p7MonCompleted") : ui.t("p7MonBuilding") + " " + ui.fmtDec(pct, 0) + " %"}</span>
            </div>
            <div class="bar-track p7-mon-bar"><div class="bar-fill" data-p7-mon-progress style="width:${(m.progress * 100).toFixed(1)}%;background:${m.completed ? "#3fb950" : "#d2a24c"}"></div></div>
          </div>`;
        }).join("")
      : `<div class="p5-empty" data-p7-no-mon>${ui.t("p7NoMonuments")}</div>`;

    const kindOpts = MONUMENT_KEYS.map((k, i) =>
      `<option value="${i}" ${i === this.monumentKind ? "selected" : ""} ${owned.has(k) ? "disabled" : ""}>${esc(ui.t("p7Mon_" + k))} · ${ui.fmtInt(MONUMENT_COSTS[k])}</option>`).join("");
    const kind = MONUMENT_KEYS[this.monumentKind] || MONUMENT_KEYS[0];
    const limitReached = mons.length >= MONUMENT_MAX_PER_NATION;
    const fb = this.monumentFeedback;

    return `
      <div class="p6-pol-card p7-card" id="p7CultureMonumentsPanel" data-p7-nation="${nid}" data-p7-target-prov="${target.pid}">
        <div class="p6-pol-head">
          <span>${ui.t("p7CultureTitle")}</span>
          <span>${this._nationTag(nid)}</span>
        </div>
        <div class="kv-grid p6-kv-compact">
          <div class="kv"><span>${ui.t("p7Literacy")}</span><strong data-p7-literacy>${ui.fmtDec(st.literacy_rate * 100, 1)} %</strong></div>
          <div class="kv"><span>${ui.t("p7CulturalPull")}</span><strong data-p7-cultural>${ui.fmtDec(st.cultural_pull * 100, 1)} %</strong></div>
          <div class="kv"><span>${ui.t("p7Treasury")}</span><strong data-p7-treasury>${ui.fmtInt(st.treasury)}</strong></div>
          <div class="kv"><span>${ui.t("p7MonumentsCount")}</span><strong data-p7-mon-count>${ui.fmtInt(mons.length)} / ${MONUMENT_MAX_PER_NATION}</strong></div>
        </div>
        <div class="bar-wrap p7-lit-bar">
          <div class="bar-label"><span>${ui.t("p7Literacy")}</span><strong>${ui.fmtDec(st.literacy_rate * 100, 1)} %</strong></div>
          <div class="bar-track"><div class="bar-fill" style="width:${(Math.max(0, Math.min(1, st.literacy_rate)) * 100).toFixed(1)}%;background:#79c0ff"></div></div>
        </div>
        <div class="p7-sub-head">${ui.t("p7MonumentsTitle")}</div>
        <div class="p7-mon-list">${listHtml}</div>
        <div class="p7-sub-head">${ui.t("p7CommissionTitle")}</div>
        <div class="p7-select-row">
          <label for="p7MonumentKind">${ui.t("p7MonumentType")}</label>
          <select id="p7MonumentKind" class="p7-select">${kindOpts}</select>
        </div>
        <div class="p7-muted p7-mon-info" data-p7-mon-info>${ui.t("p7Cost")}: ${ui.fmtInt(MONUMENT_COSTS[kind])} · ${esc(ui.t("p7Bonus_" + kind))}</div>
        <div class="p7-muted p7-target-info" data-p7-target-info>${ui.t("p7TargetProvince")}: <strong>#${target.pid}</strong> (${target.source === "selected" ? ui.t("p7ProvSelected") : ui.t("p7ProvCapital")})</div>
        <div class="p6-btn-row">
          <button type="button" class="mini-btn p7-commission-btn" data-p7-commission ${target.pid < 0 || limitReached ? "disabled" : ""}>${ui.t("p7CommissionBtn")}</button>
        </div>
        ${fb ? `<div class="p6-feedback ${fb.err ? "err" : "ok"}" data-p7-mon-msg>${esc(this._feedbackText(fb))}</div>` : ""}
      </div>`;
  }

  bindCultureMonuments(host) {
    const ui = this.ui;
    const panel = host.querySelector("#p7CultureMonumentsPanel");
    if (!panel) return;
    const nid = Number(panel.dataset.p7Nation);
    const sel = panel.querySelector("#p7MonumentKind");
    if (sel) {
      sel.addEventListener("change", () => {
        const v = Number(sel.value);
        if (Number.isInteger(v) && v >= 0 && v < MONUMENT_KEYS.length) this.monumentKind = v;
        ui.renderNationsTab();
      });
    }
    panel.querySelectorAll("[data-p7-prov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.dataset.p7Prov);
        if (Number.isInteger(pid) && pid >= 0 && ui.focusProvince) ui.focusProvince(pid, { inspect: true });
      });
    });
    const btn = panel.querySelector("[data-p7-commission]");
    if (btn) {
      btn.addEventListener("click", () => {
        const pid = Number(panel.dataset.p7TargetProv);
        const k = this.monumentKind;
        const kind = MONUMENT_KEYS[k];
        const res = ui.sim.commissionMonument(nid, pid, k);
        if (res && res.ok) {
          this.monumentFeedback = { key: "p7MonOk", err: false, kind, pid, cost: MONUMENT_COSTS[kind] };
          ui.audio?.playSfx?.("districtBuilt");
          ui.updateLiveViews();
        } else {
          const code = res ? res.code : -1;
          const key = code === -2 ? "p7MonErrProvince" : (code === -3 ? "p7MonErrKind" : (code === -4 ? "p7MonErrBlocked" : "p7MonErrGeneric"));
          this.monumentFeedback = { key, err: true, kind, pid };
          ui.renderNationsTab();
        }
      });
    }
  }

  nationsHtml() {
    return this.tradeCurrencyHtml() + this.cultureMonumentsHtml();
  }

  bindNations(host) {
    this.bindTradeCurrency(host);
    this.bindCultureMonuments(host);
  }
}
