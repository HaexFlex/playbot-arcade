// phase17_justice.js — Phase 17 (v17.0): Rechtsstaat, Justiz, Kriminalitaet & Korruption (0 Eszett)
import { PHASE17_I18N } from "./phase17_i18n.js";

export const JUSTICE_INFRA_COOLDOWN = 4;
export const JUSTICE_OP_COOLDOWN = 5;
export const JUSTICE_OP_CAP = 6;
export const JUSTICE_SCANDAL_CAP = 4;

export const JUSTICE_INFRA = [
  { id: 0, code: "courthouse", bit: 1, cost: 120, labelKey: "p17Infra0", descKey: "p17Infra0Desc" },
  { id: 1, code: "police_precinct", bit: 2, cost: 100, labelKey: "p17Infra1", descKey: "p17Infra1Desc" },
  { id: 2, code: "audit_office", bit: 4, cost: 140, labelKey: "p17Infra2", descKey: "p17Infra2Desc" },
  { id: 3, code: "rehab_center", bit: 8, cost: 130, labelKey: "p17Infra3", descKey: "p17Infra3Desc" },
];

export const JUSTICE_OPS = [
  { id: 0, code: "anticorruption_audit", cost: 130, duration: 8, labelKey: "p17Op0", descKey: "p17Op0Desc" },
  { id: 1, code: "crime_crackdown", cost: 110, duration: 8, labelKey: "p17Op1", descKey: "p17Op1Desc" },
  { id: 2, code: "judicial_reform", cost: 160, duration: 12, labelKey: "p17Op2", descKey: "p17Op2Desc" },
  { id: 3, code: "whistleblower_shield", cost: 140, duration: 10, labelKey: "p17Op3", descKey: "p17Op3Desc" },
];

export const JUSTICE_POLICY_SLOTS = [
  { slot: 0, code: "sentencing_model", titleKey: "p17PolSlot0", modes: ["p17Pol0M0", "p17Pol0M1", "p17Pol0M2", "p17Pol0M3"] },
  { slot: 1, code: "transparency_regime", titleKey: "p17PolSlot1", modes: ["p17Pol1M0", "p17Pol1M1", "p17Pol1M2", "p17Pol1M3"] },
  { slot: 2, code: "court_autonomy", titleKey: "p17PolSlot2", modes: ["p17Pol2M0", "p17Pol2M1", "p17Pol2M2", "p17Pol2M3"] },
  { slot: 3, code: "policing_doctrine", titleKey: "p17PolSlot3", modes: ["p17Pol3M0", "p17Pol3M1", "p17Pol3M2", "p17Pol3M3"] },
];

export const PHASE17_OVERLAY_BUTTONS = ["rule_of_law", "crime_rate", "corruption_index"];

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export class Phase17Justice {
  constructor(ui, i18nSource = PHASE17_I18N) {
    this.ui = ui;
    this.i18n = i18nSource || PHASE17_I18N;
    this.nationId = 0;
    this.selectedProv = null;
    this.targetProvId = -1;
    this.feedback = "";
    this.feedbackTone = "ok";
  }

  _t(k, vars) {
    const lang = this.ui?.lang || "de-CH";
    const dict = this.i18n[lang] || this.i18n["de-CH"];
    let s = (dict && dict[k]) || (this.i18n["de-CH"] && this.i18n["de-CH"][k]) || k;
    if (vars) {
      for (const [key, val] of Object.entries(vars)) s = s.replaceAll("{" + key + "}", String(val));
    }
    return s;
  }

  _fmtNum(v, decimals = 1, signed = false, lang = this.ui?.lang || "de-CH") {
    const n = Number(v);
    if (!Number.isFinite(n)) return "0";
    const loc = lang === "en" ? "en-US" : "de-CH";
    const f = new Intl.NumberFormat(loc, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);
    return signed && n > 0 ? "+" + f : f;
  }

  _fmtPct(v, decimals = 1, signed = false) {
    return this._fmtNum((Number(v) || 0) * 100, decimals, signed) + " %";
  }

  _findNationEntry(id) {
    const nid = Number(id);
    const list = this.ui.sim?.metrics?.nations_summary || [];
    return list.find((n) => Number(n.id) === nid) || null;
  }

  _nationName(id) {
    const nid = Number(id);
    if (nid < 0) return this._t("p17NationalScope");
    const entry = this._findNationEntry(nid);
    return entry?.name || ("N" + (nid + 1));
  }

  _nationTreasury(id) {
    const entry = this._findNationEntry(id);
    return entry && Number.isFinite(Number(entry.treasury)) ? Number(entry.treasury) : null;
  }

  _opLabel(kind) {
    const found = JUSTICE_OPS.find((op) => op.code === kind || op.id === Number(kind));
    return found ? this._t(found.labelKey) : String(kind || "");
  }

  mountTab(doc = globalThis.document) {
    if (!doc) return;
    const tabs = doc.querySelector(".inspector-tabs");
    const body = doc.querySelector(".inspector-body");
    if (tabs && !doc.querySelector('[data-itab="justice"]')) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "itab";
      btn.dataset.itab = "justice";
      btn.dataset.i18n = "tabJustice";
      btn.textContent = this._t("tabJustice");
      btn.addEventListener("click", () => this.ui.setInspectorTab?.("justice"));
      tabs.appendChild(btn);
    }
    if (body && !doc.getElementById("pane-justice")) {
      const pane = doc.createElement("div");
      pane.id = "pane-justice";
      pane.className = "itab-pane";
      body.appendChild(pane);
    }
    if (this.ui.activeInspectorTab === "justice" && !this.ui.compareOpen) {
      doc.querySelectorAll("[data-itab]").forEach((b) => b.classList.toggle("active", b.dataset.itab === "justice"));
      doc.querySelectorAll(".itab-pane").forEach((pn) => pn.classList.toggle("active", pn.id === "pane-justice"));
      this.render(doc);
    }
  }

  setFeedback(msg, tone = "ok") {
    this.feedback = String(msg || "");
    this.feedbackTone = tone;
  }

  _afterAction(doc = globalThis.document) {
    const sim = this.ui.sim;
    if (sim?.snapshot) this.ui.viewport?.loadSnapshot?.(sim.snapshot);
    if (typeof this.ui.updateLiveViews === "function") this.ui.updateLiveViews();
    else this.render(doc);
  }

  _playClick() {
    if (this.ui.audio && typeof this.ui.audio.playSfx === "function") this.ui.audio.playSfx("click");
  }

  buildJusticeInfra(provId, kind, doc = globalThis.document) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.buildJusticeInfra !== "function") return null;
    const pid = Number(provId);
    const infra = JUSTICE_INFRA[kind];
    const res = sim.buildJusticeInfra(pid, kind);
    if (res && res.ok) {
      this._playClick();
      this.ui.triggerPhase17Sfx?.("court_verdict", 0.58);
      this.setFeedback(this._t("p17InfraBuilt", { name: infra ? this._t(infra.labelKey) : kind, prov: pid }), "ok");
      this._afterAction(doc);
    } else {
      const code = res ? res.code : -1;
      const msgKey = code === -4 ? "p17ErrBudgetOrMask" : "p17ErrGeneric";
      this.setFeedback(this._t(msgKey, { code }), "err");
      this.render(doc);
    }
    return res;
  }

  launchJusticeOp(kind, targetProvId = this.targetProvId, doc = globalThis.document) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.launchJusticeOp !== "function") return null;
    const op = JUSTICE_OPS[kind];
    const tpid = Number.isInteger(Number(targetProvId)) ? Number(targetProvId) : -1;
    const res = sim.launchJusticeOp(tpid, kind);
    if (res && res.ok) {
      this._playClick();
      this.ui.triggerPhase17Sfx?.(kind === 2 ? "justice_milestone" : "court_verdict", 0.7);
      const scope = tpid >= 0 ? ("P" + tpid) : this._t("p17NationalScope");
      this.setFeedback(this._t("p17OpLaunched", { name: op ? this._t(op.labelKey) : kind, scope }), "ok");
      this._afterAction(doc);
    } else {
      const code = res ? res.code : -1;
      const msgKey = code === -4 ? "p17ErrOpBlocked" : "p17ErrGeneric";
      this.setFeedback(this._t(msgKey, { code }), "err");
      this.render(doc);
    }
    return res;
  }

  applyJusticePolicy(slot, mode, doc = globalThis.document) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.setJusticePolicy !== "function") return null;
    const res = sim.setJusticePolicy(slot, mode);
    if (res && res.ok) {
      this._playClick();
      this.ui.triggerPhase17Sfx?.("court_verdict", 0.45);
      const sDef = JUSTICE_POLICY_SLOTS[slot];
      const sName = sDef ? this._t(sDef.titleKey) : ("Slot " + slot);
      const mName = sDef ? this._t(sDef.modes[mode]) : String(mode);
      this.setFeedback(this._t("p17PolChanged", { slot: sName, mode: mName }), "ok");
      this._afterAction(doc);
    } else {
      const code = res ? res.code : -1;
      this.setFeedback(this._t("p17ErrGeneric", { code }), "err");
      this.render(doc);
    }
    return res;
  }

  _resolveProvince(p17) {
    const own = p17.provinces.filter((p) => p.nation_id === this.nationId);
    const pool = own.length ? own : p17.provinces;
    if (!pool.length) return null;
    if (this.selectedProv !== null && pool.some((p) => p.prov_id === this.selectedProv)) return this.selectedProv;
    const sel = this.ui.selectedProvince;
    if (Number.isInteger(sel) && pool.some((p) => p.prov_id === sel)) {
      this.selectedProv = sel;
      return sel;
    }
    const worst = [...pool].sort(
      (a, b) => (b.crime_rate + b.corruption_index) - (a.crime_rate + a.corruption_index) || a.prov_id - b.prov_id
    )[0];
    this.selectedProv = worst.prov_id;
    return this.selectedProv;
  }

  selectProvince(pid, focus = true, doc = globalThis.document) {
    const id = Number(pid);
    if (!Number.isInteger(id) || id < 0) return;
    this.selectedProv = id;
    if (focus) {
      this.ui.viewport?.focusProvince?.(id);
      this.ui.selectedProvince = id;
    }
    this.render(doc);
  }

  render(doc = globalThis.document) {
    if (!doc) return;
    const pane = doc.getElementById("pane-justice");
    if (!pane) return;
    const sim = this.ui.sim;
    const p17 = sim && typeof sim.getPhase17 === "function" ? sim.getPhase17() : null;
    if (!p17 || !p17.has_phase17 || !p17.nations.length) {
      pane.innerHTML = '<div class="p17-panel"><p class="p17-empty">' + esc(this._t("p17Unavailable")) + "</p></div>";
      return;
    }

    if (!p17.nations.some((n) => n.nation_id === this.nationId)) this.nationId = p17.nations[0].nation_id;
    const nat = p17.nations.find((n) => n.nation_id === this.nationId) || p17.nations[0];
    const provId = this._resolveProvince(p17);
    const prov = p17.provinces.find((p) => p.prov_id === provId) || null;
    const ownProvs = p17.provinces.filter((p) => p.nation_id === this.nationId);
    const treasury = this._nationTreasury(this.nationId);
    const s = p17.summary;
    const activeOv = this.ui.viewport?.overlay || "";
    const layerVisible = this.ui.viewport?.isJusticeLayerVisible ? this.ui.viewport.isJusticeLayerVisible() : true;

    const badge = (label, val, cls = "", dataKpi = "") =>
      '<div class="p17-kpi ' + cls + '"' + (dataKpi ? ' data-p17-kpi="' + dataKpi + '"' : "") + '><span>' + esc(label) + "</span><b>" + esc(val) + "</b></div>";

    const natOpts = p17.nations.map((n) =>
      '<option value="' + n.nation_id + '"' + (n.nation_id === this.nationId ? " selected" : "") + ">" +
      esc(this._nationName(n.nation_id)) + " (" + esc(this._fmtPct(n.avg_rule_of_law, 0)) + ")</option>"
    ).join("");

    const globalKpis = [
      badge(this._t("p17KpiRuleOfLaw"), this._fmtPct(s.avg_rule_of_law, 1), s.avg_rule_of_law < 0.45 ? "warn" : "", "ruleOfLaw"),
      badge(this._t("p17KpiCrime"), this._fmtPct(s.avg_crime_rate, 1), s.avg_crime_rate > 0.45 ? "danger" : "", "crime"),
      badge(this._t("p17KpiCorruption"), this._fmtPct(s.avg_corruption_index, 1), s.avg_corruption_index > 0.45 ? "danger" : "", "corruption"),
      badge(this._t("p17KpiJudicialCap"), this._fmtPct(s.avg_judicial_capacity, 1), "", "judicialCap"),
      badge(this._t("p17KpiCivicOrder"), this._fmtPct(s.avg_civic_order, 1), "", "civicOrder"),
      badge(this._t("p17KpiLeakage"), this._fmtNum(s.fiscal_leakage_pct, 1) + " %", s.fiscal_leakage_pct > 8 ? "warn" : "", "leakage"),
      badge(this._t("p17KpiScandals"), s.active_scandals_count + " / " + JUSTICE_SCANDAL_CAP, s.active_scandals_count > 0 ? "danger" : "", "scandals"),
      badge(this._t("p17KpiOps"), s.active_ops_count + " / " + JUSTICE_OP_CAP, "", "ops"),
    ].join("");

    const natKpis = [
      badge(this._t("p17KpiNatRuleOfLaw"), this._fmtPct(nat.avg_rule_of_law, 1), "", "natRuleOfLaw"),
      badge(this._t("p17KpiNatCrime"), this._fmtPct(nat.avg_crime_rate, 1), nat.avg_crime_rate > 0.45 ? "danger" : "", "natCrime"),
      badge(this._t("p17KpiNatCorruption"), this._fmtPct(nat.avg_corruption_index, 1), nat.avg_corruption_index > 0.45 ? "danger" : "", "natCorruption"),
      badge(this._t("p17KpiNatLeakage"), this._fmtNum(nat.fiscal_leakage_pct, 1) + " %", "", "natLeakage"),
    ].join("");

    const ovLabels = { rule_of_law: "layer_rule_of_law", crime_rate: "layer_crime_rate", corruption_index: "layer_corruption_index" };
    const ovBtns = PHASE17_OVERLAY_BUTTONS.map((ov) =>
      '<button type="button" class="p17-ov-btn' + (activeOv === ov ? " active" : "") + '" data-p17-ov="' + ov + '">' + esc(this._t(ovLabels[ov])) + "</button>"
    ).join("");

    const provOpts = [...(ownProvs.length ? ownProvs : p17.provinces)]
      .sort((a, b) => (b.crime_rate + b.corruption_index) - (a.crime_rate + a.corruption_index) || a.prov_id - b.prov_id)
      .slice(0, 80)
      .map((p) =>
        '<option value="' + p.prov_id + '"' + (p.prov_id === provId ? " selected" : "") + ">P" + p.prov_id +
        " — " + esc(this._fmtPct(p.rule_of_law, 0)) + " / " + esc(this._t("p17CrimeShort")) + " " + esc(this._fmtPct(p.crime_rate, 0)) + "</option>"
      ).join("");

    const mask = prov ? (prov.infra_mask || 0) : 0;
    const provKpis = prov ? [
      badge(this._t("p17KpiRuleOfLaw"), this._fmtPct(prov.rule_of_law, 1)),
      badge(this._t("p17KpiCrime"), this._fmtPct(prov.crime_rate, 1), prov.crime_rate > 0.5 ? "danger" : ""),
      badge(this._t("p17KpiCorruption"), this._fmtPct(prov.corruption_index, 1), prov.corruption_index > 0.5 ? "danger" : ""),
      badge(this._t("p17KpiCivicOrder"), this._fmtPct(prov.civic_order, 1)),
    ].join("") : "";

    const infraCards = JUSTICE_INFRA.map((inf) => {
      const built = (mask & inf.bit) !== 0;
      const canAfford = treasury === null || treasury >= inf.cost;
      const disabled = !prov || built || !canAfford;
      const statusText = built ? this._t("p17Built") : (this._fmtNum(inf.cost, 0) + " Cr · CD " + JUSTICE_INFRA_COOLDOWN + "t");
      return '<div class="p17-card' + (built ? " built" : "") + '" data-p17-infra-card="' + inf.id + '">' +
        '<div class="p17-card-head"><strong>' + esc(this._t(inf.labelKey)) + '</strong><span class="p17-pill">' + esc(statusText) + "</span></div>" +
        '<div class="p17-card-desc">' + esc(this._t(inf.descKey)) + "</div>" +
        '<button type="button" class="p17-act-btn" data-p17-build="' + inf.id + '"' + (disabled ? " disabled" : "") + ">" +
        esc(built ? this._t("p17Built") : this._t("p17BuildBtn")) + "</button></div>";
    }).join("");

    const opTargetOpts = '<option value="-1"' + (this.targetProvId === -1 ? " selected" : "") + ">" + esc(this._t("p17NationalScope")) + "</option>" +
      [...(ownProvs.length ? ownProvs : p17.provinces)].slice(0, 60).map((p) =>
        '<option value="' + p.prov_id + '"' + (this.targetProvId === p.prov_id ? " selected" : "") + ">P" + p.prov_id +
        " (" + esc(this._fmtPct(p.corruption_index, 0)) + ")</option>"
      ).join("");

    const capReached = p17.active_ops.length >= JUSTICE_OP_CAP;
    const opCards = JUSTICE_OPS.map((op) => {
      const canAfford = treasury === null || treasury >= op.cost;
      const disabled = capReached || !canAfford;
      return '<div class="p17-card" data-p17-op-card="' + op.id + '">' +
        '<div class="p17-card-head"><strong>' + esc(this._t(op.labelKey)) + '</strong><span class="p17-pill">' + esc(this._fmtNum(op.cost, 0) + " Cr · " + op.duration + "t") + "</span></div>" +
        '<div class="p17-card-desc">' + esc(this._t(op.descKey)) + "</div>" +
        '<button type="button" class="p17-act-btn" data-p17-op="' + op.id + '"' + (disabled ? " disabled" : "") + ">" +
        esc(this._t("p17LaunchOpBtn")) + "</button></div>";
    }).join("");

    const activeOpRows = p17.active_ops.length
      ? p17.active_ops.map((op) => {
          const scope = op.target_prov_id >= 0 ? ("P" + op.target_prov_id) : this._t("p17NationalScope");
          return '<div class="p17-row"><strong>' + esc(this._opLabel(op.kind)) + "</strong>" +
            '<span>' + esc(this._nationName(op.nation_id)) + " · " + esc(scope) + "</span>" +
            '<span class="p17-pill">' + esc(this._fmtPct(op.progress, 0) + " · " + op.ticks_remaining + "t · " + this._fmtPct(op.effectiveness, 0)) + "</span></div>";
        }).join("")
      : '<div class="p17-empty">' + esc(this._t("p17NoOps")) + "</div>";

    const policies = Array.isArray(nat.policies) ? nat.policies : (Array.isArray(p17.policies) ? p17.policies : [1, 1, 1, 1]);
    const polRows = JUSTICE_POLICY_SLOTS.map((ps) => {
      const curMode = policies[ps.slot] ?? 1;
      const btns = ps.modes.map((mk, mIdx) =>
        '<button type="button" class="p17-pol-btn' + (curMode === mIdx ? " active" : "") + '" data-p17-pol-slot="' + ps.slot + '" data-p17-pol-mode="' + mIdx + '">' +
        esc(this._t(mk)) + "</button>"
      ).join("");
      return '<div class="p17-pol-row"><div class="p17-pol-title">' + esc(this._t(ps.titleKey)) + '</div><div class="p17-pol-btns">' + btns + "</div></div>";
    }).join("");

    const scandalRows = p17.active_scandals.length
      ? p17.active_scandals.slice(0, JUSTICE_SCANDAL_CAP).map((sc) =>
          '<div class="p17-row p17-scandal"><strong>' + esc(sc.label || this._t("p17ScandalDefault")) + " · P" + sc.prov_id + "</strong>" +
          '<span>' + esc(this._nationName(sc.nation_id)) + "</span>" +
          '<span class="p17-pill danger">' + esc(this._fmtPct(sc.severity, 0) + " · " + sc.ticks_remaining + "t") + "</span></div>"
        ).join("")
      : '<div class="p17-empty">' + esc(this._t("p17NoScandals")) + "</div>";

    const cleanUmlauts = (txt) => String(txt || "")
      .replace(/Sonderpruefung/g, "Sonderprüfung")
      .replace(/Pruefung/g, "Prüfung")
      .replace(/Behoerde/g, "Behörde")
      .replace(/Kriminalitaet/g, "Kriminalität")
      .replace(/Korruptionsaffaere/g, "Korruptionsaffäre")
      .replace(/Aenderung/g, "Änderung")
      .replace(/Bekaempfung/g, "Bekämpfung")
      .replace(/Oeffentlich/g, "Öffentlich")
      .replace(/Ueberwachung/g, "Überwachung");
    const eventRows = p17.justice_events.length
      ? [...p17.justice_events].reverse().slice(0, 10).map((ev) =>
          '<div class="p17-ev"><span class="p17-ev-tick">T' + ev.tick + '</span><span class="p17-ev-text">' + esc(cleanUmlauts(ev.label || ev.kind)) + "</span></div>"
        ).join("")
      : '<div class="p17-empty">' + esc(this._t("p17NoEvents")) + "</div>";

    const fbHtml = this.feedback
      ? '<div class="p17-feedback ' + (this.feedbackTone === "err" ? "err" : "ok") + '" data-p17-feedback>' + esc(this.feedback) + "</div>"
      : "";

    pane.innerHTML =
      '<div class="p17-panel" data-phase17-panel="1">' +
        '<div class="p17-head">' +
          '<div class="p17-title-wrap"><h3>' + esc(this._t("p17Title")) + '</h3><span class="p17-sub">' + esc(this._t("p17Subtitle")) + "</span></div>" +
          '<select id="p17NationSel" class="p17-select" aria-label="' + esc(this._t("p17NationLabel")) + '">' + natOpts + "</select>" +
        "</div>" +
        fbHtml +
        '<div class="p17-sec-title">' + esc(this._t("p17SecGlobal")) + "</div>" +
        '<div class="p17-kpi-grid">' + globalKpis + "</div>" +
        '<div class="p17-sec-title">' + esc(this._t("p17SecNation")) + (treasury !== null ? (" · " + esc(this._fmtNum(treasury, 0)) + " Cr") : "") + "</div>" +
        '<div class="p17-kpi-grid">' + natKpis + "</div>" +
        '<div class="p17-ov-bar">' + ovBtns +
          '<label class="p17-layer-chk"><input type="checkbox" id="p17LayerToggle"' + (layerVisible ? " checked" : "") + "> " + esc(this._t("p17LayerLabel")) + "</label>" +
        "</div>" +
        '<div class="p17-sec-title">' + esc(this._t("p17SecInfra")) + "</div>" +
        '<div class="p17-prov-bar">' +
          '<select id="p17ProvSel" class="p17-select" aria-label="' + esc(this._t("p17ProvLabel")) + '">' + provOpts + "</select>" +
          '<span class="p17-pill">Mask 0b' + mask.toString(2).padStart(4, "0") + "</span>" +
        "</div>" +
        '<div class="p17-kpi-grid">' + provKpis + "</div>" +
        '<div class="p17-card-grid">' + infraCards + "</div>" +
        '<div class="p17-sec-title">' + esc(this._t("p17SecOps")) + " (" + p17.active_ops.length + "/" + JUSTICE_OP_CAP + ", CD " + JUSTICE_OP_COOLDOWN + "t)</div>" +
        '<div class="p17-prov-bar"><label for="p17OpTargetSel">' + esc(this._t("p17OpTargetLabel")) + '</label><select id="p17OpTargetSel" class="p17-select">' + opTargetOpts + "</select></div>" +
        '<div class="p17-card-grid">' + opCards + "</div>" +
        '<div class="p17-list">' + activeOpRows + "</div>" +
        '<div class="p17-sec-title">' + esc(this._t("p17SecPolicy")) + "</div>" +
        '<div class="p17-pol-grid">' + polRows + "</div>" +
        '<div class="p17-sec-title">' + esc(this._t("p17SecScandals")) + " (" + p17.active_scandals.length + "/" + JUSTICE_SCANDAL_CAP + ")</div>" +
        '<div class="p17-list">' + scandalRows + "</div>" +
        '<div class="p17-sec-title">' + esc(this._t("p17SecEvents")) + "</div>" +
        '<div class="p17-list">' + eventRows + "</div>" +
      "</div>";

    if (typeof pane.querySelector !== "function") return;
    pane.querySelector("#p17NationSel")?.addEventListener("change", (e) => {
      this.nationId = Number(e.target.value) || 0;
      this.selectedProv = null;
      this.targetProvId = -1;
      this.render(doc);
    });
    pane.querySelector("#p17ProvSel")?.addEventListener("change", (e) => {
      this.selectProvince(Number(e.target.value), true, doc);
    });
    pane.querySelector("#p17OpTargetSel")?.addEventListener("change", (e) => {
      this.targetProvId = Number(e.target.value);
    });
    pane.querySelector("#p17LayerToggle")?.addEventListener("change", (e) => {
      const v = Boolean(e.target.checked);
      this.ui.viewport?.setJusticeLayerVisible?.(v);
      const gfxChk = doc.getElementById("gfxJusticeChk");
      if (gfxChk) gfxChk.checked = v;
    });
    pane.querySelectorAll("[data-p17-ov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ov = btn.dataset.p17Ov;
        if (typeof this.ui.setOverlay === "function") this.ui.setOverlay(ov);
        this.render(doc);
      });
    });
    pane.querySelectorAll("[data-p17-build]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (provId !== null) this.buildJusticeInfra(provId, Number(btn.dataset.p17Build), doc);
      });
    });
    pane.querySelectorAll("[data-p17-op]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.launchJusticeOp(Number(btn.dataset.p17Op), this.targetProvId, doc);
      });
    });
    pane.querySelectorAll("[data-p17-pol-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.applyJusticePolicy(Number(btn.dataset.p17PolSlot), Number(btn.dataset.p17PolMode), doc);
      });
    });
  }
}
