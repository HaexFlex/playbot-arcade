// phase14_crisis.js — Inselkronik Studio v14.0 (Phase 14)
// Cockpit für Phase 14: Katastrophenlage & Gefahrenradar (5 Typen), 4 Zivilschutz-Infrastrukturen,
// 3 Sofort-Einsätze & Wiederaufbau, 4x4 Zivilschutz-Politik, Overlays 29-31 und 3D-Layer «Krise».
// 0 Eszett, zweisprachig (de-CH & EN).

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const CRISIS_POLICY_COST = 150;
export const CRISIS_POLICY_COOLDOWN = 8;
export const RESILIENCE_COOLDOWN = 6;
export const RESILIENCE_MAX_LEVEL = 3;
export const RELIEF_COOLDOWN = 6;

export const HAZARD_KINDS = [
  { id: "cyclone", key: "p14HzCyclone" },
  { id: "drought", key: "p14HzDrought" },
  { id: "wildfire", key: "p14HzWildfire" },
  { id: "quake", key: "p14HzQuake" },
  { id: "flood", key: "p14HzFlood" },
];

export const RESILIENCE_INFRA = [
  { kind: 0, id: "levee", cost: 140, key: "p14InfraLevee", tip: "p14InfraLeveeTip" },
  { kind: 1, id: "radar", cost: 125, key: "p14InfraRadar", tip: "p14InfraRadarTip" },
  { kind: 2, id: "shelter", cost: 160, key: "p14InfraShelter", tip: "p14InfraShelterTip" },
  { kind: 3, id: "reservoir", cost: 150, key: "p14InfraReservoir", tip: "p14InfraReservoirTip" },
];

export const RELIEF_KINDS = [
  { kind: 0, id: "emergency_rescue", cost: 120, ticks: 5, ownOnly: true, key: "p14ReliefRescue", tip: "p14ReliefRescueTip" },
  { kind: 1, id: "reconstruction", cost: 180, ticks: 8, ownOnly: true, key: "p14ReliefRecon", tip: "p14ReliefReconTip" },
  { kind: 2, id: "pact_convoy", cost: 140, ticks: 6, ownOnly: false, key: "p14ReliefConvoy", tip: "p14ReliefConvoyTip" },
];

export const CRISIS_POLICY_SLOTS = [
  { slot: 0, key: "p14SlotFund", modes: ["p14Fund0", "p14Fund1", "p14Fund2", "p14Fund3"] },
  { slot: 1, key: "p14SlotCodes", modes: ["p14Codes0", "p14Codes1", "p14Codes2", "p14Codes3"] },
  { slot: 2, key: "p14SlotWarning", modes: ["p14Warn0", "p14Warn1", "p14Warn2", "p14Warn3"] },
  { slot: 3, key: "p14SlotAid", modes: ["p14Aid0", "p14Aid1", "p14Aid2", "p14Aid3"] },
];

export const PHASE14_OVERLAY_BUTTONS = ["hazard_risk", "disaster_damage", "resilience_index"];

export class Phase14Crisis {
  constructor(ui) {
    this.ui = ui;
    this.nationId = 0;
    this.selectedProv = null;
    this.feedback = "";
    this.feedbackTone = "";
  }

  _t(k, vars) {
    let s = typeof this.ui.t === "function" ? this.ui.t(k) : k;
    if (vars && typeof vars === "object") {
      for (const [vk, v] of Object.entries(vars)) s = String(s).split("{" + vk + "}").join(String(v));
    }
    return String(s).replace(/\{[a-zA-Z_]+\}/g, "");
  }

  _fmtNum(v, decimals = 1, signed = false, lang = this.ui.lang || "de-CH") {
    const n = Number(v);
    const safe = Number.isFinite(n) ? n : 0;
    const f = 10 ** decimals;
    const r = Math.round(safe * f) / f;
    const en = lang === "en";
    const [intRaw, frac] = Math.abs(r).toFixed(decimals).split(".");
    const intPart = intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, en ? "," : "'");
    const sign = r < 0 ? "\u2212" : (signed ? "+" : "");
    return sign + intPart + (decimals > 0 ? (en ? "." : ",") + frac : "");
  }

  _fmtPct(v, decimals = 1, signed = false) {
    return this._fmtNum((Number(v) || 0) * 100, decimals, signed) + "%";
  }

  _findNationEntry(id) {
    const m = this.ui.sim?.metrics;
    const snap = this.ui.sim?.snapshot;
    const list = Array.isArray(m?.nations_summary)
      ? m.nations_summary
      : (Array.isArray(m?.nation_stats)
        ? m.nation_stats
        : (Array.isArray(m?.nations)
          ? m.nations
          : (Array.isArray(snap?.nations) ? snap.nations : [])));
    return list.find((x) => Number(x?.id ?? x?.nation_id) === Number(id)) || null;
  }

  _nationName(id) {
    if (typeof this.ui.nationName === "function") return this.ui.nationName(id);
    const n = this._findNationEntry(id);
    return n?.name || this._t("p14NationFallback", { id });
  }

  _nationTreasury(id) {
    const n = this._findNationEntry(id);
    return Number(n?.treasury) || 0;
  }

  _hazardLabel(kind) {
    const h = HAZARD_KINDS.find((x) => x.id === kind);
    return h ? this._t(h.key) : this._t("p14HzNone");
  }

  _reliefLabel(kind) {
    const r = RELIEF_KINDS.find((x) => x.id === kind);
    return r ? this._t(r.key) : String(kind || "");
  }

  mountTab() {
    const tabs = document.querySelector(".inspector-tabs");
    const body = document.querySelector(".inspector-body");
    if (tabs && !document.querySelector('[data-itab="crisis"]')) {
      const btn = document.createElement("button");
      btn.className = "itab";
      btn.dataset.itab = "crisis";
      btn.dataset.tab = "crisis";
      btn.dataset.i18n = "tabCrisis";
      btn.textContent = this._t("tabCrisis");
      tabs.appendChild(btn);
      btn.addEventListener("click", () => this.ui.selectInspectorTab("crisis"));
    }
    if (body && !document.getElementById("pane-crisis")) {
      const pane = document.createElement("div");
      pane.id = "pane-crisis";
      pane.className = "itab-pane";
      body.appendChild(pane);
    }
    if (this.ui.activeInspectorTab === "crisis" && !this.ui.compareOpen) {
      document.querySelectorAll("[data-itab]").forEach((b) => b.classList.toggle("active", b.dataset.itab === "crisis"));
      document.querySelectorAll(".itab-pane").forEach((pn) => pn.classList.toggle("active", pn.id === "pane-crisis"));
      this.render();
    }
  }

  setFeedback(msg, tone = "ok") {
    this.feedback = String(msg || "");
    this.feedbackTone = tone;
  }

  _afterAction() {
    const sim = this.ui.sim;
    if (sim?.snapshot) this.ui.viewport?.loadSnapshot(sim.snapshot);
    this.ui.updateLiveViews?.();
  }

  buildResilience(provId, kind) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.buildResilience !== "function") return null;
    const pid = Number(provId);
    const infra = RESILIENCE_INFRA[kind];
    const res = sim.buildResilience(pid, kind);
    if (res.ok) {
      this.setFeedback(this._t("p14InfraOk", { infra: this._t(infra?.key || "p14InfraHeader"), prov: pid, lv: res.level ?? res.code }), "ok");
      this._afterAction();
      if (this.ui.audio && typeof this.ui.audio.playSfx === "function") this.ui.audio.playSfx("click");
    } else if (res.code === -3) {
      this.setFeedback(this._t("p14ErrTreasury", { cost: infra?.cost ?? "" }), "warn");
    } else if (res.code === -4) {
      this.setFeedback(this._t("p14InfraErrCooldown", { n: RESILIENCE_COOLDOWN }), "warn");
    } else if (res.code === -5) {
      this.setFeedback(this._t("p14InfraErrMax", { lv: RESILIENCE_MAX_LEVEL }), "muted");
    } else {
      this.setFeedback(this._t("p14ErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  dispatchRelief(provId, kind) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.dispatchRelief !== "function") return null;
    const pid = Number(provId);
    const rk = RELIEF_KINDS[kind];
    const res = sim.dispatchRelief(this.nationId, pid, kind);
    if (res.ok) {
      this.setFeedback(this._t("p14ReliefOk", { relief: this._t(rk?.key || "p14ReliefHeader"), prov: pid, id: res.id ?? res.code }), "ok");
      this._afterAction();
      if (this.ui.audio && typeof this.ui.audio.playSfx === "function") this.ui.audio.playSfx("click");
    } else if (res.code === -2) {
      this.setFeedback(this._t(rk && !rk.ownOnly ? "p14ErrGeneric" : "p14ReliefErrForeign", { code: res.code }), "warn");
    } else if (res.code === -3) {
      this.setFeedback(this._t("p14ErrTreasury", { cost: rk?.cost ?? "" }), "warn");
    } else if (res.code === -4) {
      this.setFeedback(this._t("p14ReliefErrCooldown", { n: RELIEF_COOLDOWN }), "warn");
    } else {
      this.setFeedback(this._t("p14ErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  applyCrisisPolicy(slot, mode) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.setCrisisPolicy !== "function") return null;
    const res = sim.setCrisisPolicy(this.nationId, slot, mode);
    if (res.ok) {
      const s = CRISIS_POLICY_SLOTS[slot];
      this.setFeedback(this._t("p14PolicyOk", { slot: this._t(s?.key || "p14PolicyHeader"), mode: this._t(s?.modes?.[mode] || "p14PolicyHeader") }), "ok");
      this._afterAction();
      if (this.ui.audio && typeof this.ui.audio.playSfx === "function") this.ui.audio.playSfx("click");
    } else if (res.code === -3) {
      this.setFeedback(this._t("p14ErrTreasury", { cost: CRISIS_POLICY_COST }), "warn");
    } else if (res.code === -4) {
      this.setFeedback(this._t("p14PolicyErrCooldown", { n: CRISIS_POLICY_COOLDOWN }), "warn");
    } else if (res.code === -5) {
      this.setFeedback(this._t("p14PolicyErrUnchanged"), "muted");
    } else {
      this.setFeedback(this._t("p14ErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  _resolveProvince(p14) {
    const vpSel = this.ui.viewport?.selectedProv;
    if (Number.isInteger(vpSel) && vpSel >= 0 && p14.provinces.some((p) => p.prov_id === vpSel)) {
      this.selectedProv = vpSel;
      return vpSel;
    }
    if (Number.isInteger(this.selectedProv) && p14.provinces.some((p) => p.prov_id === this.selectedProv)) {
      return this.selectedProv;
    }
    const hz = p14.hazards.find((h) => h.nation_id === this.nationId);
    if (hz) {
      this.selectedProv = hz.prov_id;
      return this.selectedProv;
    }
    const own = p14.provinces
      .filter((p) => p.nation_id === this.nationId)
      .sort((a, b) => b.hazard_risk - a.hazard_risk || a.prov_id - b.prov_id);
    this.selectedProv = own.length ? own[0].prov_id : (p14.provinces[0]?.prov_id ?? 0);
    return this.selectedProv;
  }

  selectProvince(pid, focus = true) {
    const id = Number(pid);
    if (!Number.isInteger(id) || id < 0) return;
    this.selectedProv = id;
    if (this.ui.viewport) this.ui.viewport.selectedProv = id;
    if (focus && typeof this.ui.focusProvince === "function") this.ui.focusProvince(id, { inspect: false });
    // Fokus darf das Cockpit nicht verlassen (Auswahl-Callback öffnet sonst den Provinz-Tab).
    if (this.ui.activeInspectorTab !== "crisis" && typeof this.ui.selectInspectorTab === "function") this.ui.selectInspectorTab("crisis");
    this.render();
  }

  render() {
    const pane = document.getElementById("pane-crisis");
    if (!pane) return;
    const sim = this.ui.sim;
    if (!sim || typeof sim.getPhase14 !== "function") {
      pane.innerHTML = '<div class="empty-hint">' + esc(this._t("p14Unavailable")) + "</div>";
      return;
    }
    const p14 = sim.getPhase14();
    if (!p14.nations.length) {
      pane.innerHTML = '<div class="empty-hint">' + esc(this._t("p14Unavailable")) + "</div>";
      return;
    }
    if (!p14.nations.some((n) => n.nation_id === this.nationId)) this.nationId = p14.nations[0].nation_id;
    const nat = p14.nations.find((n) => n.nation_id === this.nationId) || p14.nations[0];
    const g = p14.global;
    const treasury = this._nationTreasury(nat.nation_id);
    const curOv = this.ui.viewport?.overlay || "politics";
    const crisisOn = this.ui.viewport?.isCrisisLayerVisible?.() !== false;

    const nationOpts = p14.nations.map((n) =>
      '<option value="' + n.nation_id + '"' + (n.nation_id === this.nationId ? " selected" : "") + ">" + esc(this._nationName(n.nation_id)) + "</option>"
    ).join("");

    const badge = (label, value, cls = "", kpiKey = "") =>
      '<span class="p11-badge p12-badge p13-badge p14-badge' + (cls ? " " + cls : "") + '"' +
      (kpiKey ? ' data-p14-kpi="' + esc(kpiKey) + '"' : "") + ">" +
      esc(label) + ": <b>" + esc(value) + "</b></span>";

    const kpiHtml = [
      badge(this._t("p14KpiActive"), String(g.active_disasters || 0), (g.active_disasters || 0) > 0 ? "warn" : "", "active"),
      badge(this._t("p14KpiNatActive"), String(nat.active_disasters || 0), (nat.active_disasters || 0) > 0 ? "warn" : "", "natActive"),
      badge(this._t("p14KpiSeen"), String(g.total_disasters_seen || 0), "", "seen"),
      badge(this._t("p14KpiClimate"), "x" + this._fmtNum(g.climate_hazard_multiplier, 2), g.climate_hazard_multiplier > 1.1 ? "warn" : "", "climate"),
      badge(this._t("p14KpiRisk"), this._fmtPct(nat.mean_hazard_risk, 1), nat.mean_hazard_risk >= 0.5 ? "warn" : "", "risk"),
      badge(this._t("p14KpiDamage"), this._fmtPct(nat.mean_damage, 1), nat.mean_damage >= 0.1 ? "warn" : "", "damage"),
      badge(this._t("p14KpiResilience"), this._fmtPct(nat.resilience_index, 1), "", "resilience"),
      badge(this._t("p14KpiFund"), this._fmtNum(nat.relief_fund_spend, 0), "", "fund"),
      badge(this._t("p14KpiGlobalRisk"), this._fmtPct(g.mean_hazard_risk, 1)),
      badge(this._t("p14KpiGlobalDamage"), this._fmtPct(g.mean_damage, 1)),
      badge(this._t("p14KpiGlobalResilience"), this._fmtPct(g.mean_resilience, 1)),
      badge(this._t("p14KpiReliefOps"), String(g.active_relief_ops || 0), "", "ops"),
      badge(this._t("p14KpiTreasury"), this._fmtNum(treasury, 0), "", "treasury"),
    ].join("");

    // Aktive Katastrophenherde
    const hazards = [...(p14.hazards || [])].sort((a, b) => b.severity - a.severity || a.id - b.id);
    const hazardRows = hazards.length ? hazards.map((h) =>
      '<div class="p11-list-row p14-hazard-row p14-hz-' + esc(h.kind) + (h.nation_id === this.nationId ? " own" : "") + '" data-p14-focus="' + h.prov_id + '" data-p14-hazard="' + esc(h.kind) + '" role="button" tabindex="0" title="' + esc(this._t("p14FocusTip", { prov: h.prov_id })) + '">' +
      '<span class="p14-hz-kind">' + esc(this._hazardLabel(h.kind)) + "</span>" +
      '<span class="p11-row-main">#' + h.prov_id + " &middot; " + esc(this._nationName(h.nation_id)) + "</span>" +
      '<span class="p12-num' + (h.severity >= 0.6 ? " warn" : "") + '">' + esc(this._fmtPct(h.severity, 0)) + "</span>" +
      '<span class="p12-num p14-muted">' + esc(this._t("p14TicksLeft", { n: h.ticks_left })) + "</span>" +
      "</div>"
    ).join("") : '<div class="empty-hint">' + esc(this._t("p14NoHazards")) + "</div>";

    // Provinz-Auswahl: eigene Provinzen (nach Risiko) + aktuell gewählte fremde Provinz
    const pid = this._resolveProvince(p14);
    const pp = p14.provinces.find((p) => p.prov_id === pid) || { prov_id: pid, nation_id: -1, infra: {} };
    const ownProv = pp.nation_id === this.nationId;
    const provChoices = p14.provinces
      .filter((p) => p.nation_id === this.nationId)
      .sort((a, b) => b.hazard_risk - a.hazard_risk || a.prov_id - b.prov_id)
      .slice(0, 40);
    if (!provChoices.some((p) => p.prov_id === pid) && p14.provinces.some((p) => p.prov_id === pid)) provChoices.unshift(pp);
    const provOpts = provChoices.map((p) =>
      '<option value="' + p.prov_id + '"' + (p.prov_id === pid ? " selected" : "") + ">#" + p.prov_id +
      (p.nation_id !== this.nationId ? " (" + esc(this._nationName(p.nation_id)) + ")" : "") +
      (p.active_disaster && p.active_disaster !== "none" ? " ! " + esc(this._hazardLabel(p.active_disaster)) : "") +
      " (" + esc(this._fmtPct(p.hazard_risk, 0)) + ")</option>"
    ).join("");

    const provSummary = [
      badge(this._t("p14ProvOwner"), this._nationName(pp.nation_id)),
      badge(this._t("p14ProvDisaster"), pp.active_disaster && pp.active_disaster !== "none" ? this._hazardLabel(pp.active_disaster) + " " + this._fmtPct(pp.active_severity, 0) : this._t("p14HzNone"), pp.active_disaster && pp.active_disaster !== "none" ? "warn" : ""),
      badge(this._t("p14KpiRisk"), this._fmtPct(pp.hazard_risk, 1)),
      badge(this._t("p14KpiDamage"), this._fmtPct(pp.disaster_damage, 1)),
      badge(this._t("p14KpiResilience"), this._fmtPct(pp.resilience_index, 1)),
    ].join("");

    const infraRows = RESILIENCE_INFRA.map((inf) => {
      const lv = Math.max(0, Math.min(RESILIENCE_MAX_LEVEL, Number(pp.infra?.[inf.id]) || 0));
      const natLv = Math.max(0, Number(nat.infra?.[inf.id]) || 0);
      const disabled = !ownProv || lv >= RESILIENCE_MAX_LEVEL;
      const pips = [1, 2, 3].map((i) => '<i class="p14-pip' + (i <= lv ? " on" : "") + '"></i>').join("");
      return '<tr data-p14-infra="' + inf.id + '">' +
        '<td class="p14-nowrap" title="' + esc(this._t(inf.tip)) + '">' + esc(this._t(inf.key)) + "</td>" +
        '<td class="p12-num p14-nowrap"><span class="p14-pips" aria-hidden="true">' + pips + "</span> " + esc(this._t("p14Level", { lv, max: RESILIENCE_MAX_LEVEL })) + "</td>" +
        '<td class="p12-num">' + natLv + "</td>" +
        '<td class="p12-num"><button type="button" class="btn sm p14-build-btn" data-p14-build="' + inf.kind + '" title="' + esc(this._t(inf.tip)) + '"' + (disabled ? " disabled" : "") + ">" +
        esc(lv >= RESILIENCE_MAX_LEVEL ? this._t("p14MaxBtn") : this._t("p14BuildBtn", { cost: inf.cost })) + "</button></td>" +
        "</tr>";
    }).join("");

    // Sofort-Einsätze
    const reliefCd = Number(nat.relief_cooldown) || 0;
    const reliefCards = RELIEF_KINDS.map((rk) => {
      const disabled = reliefCd > 0 || (rk.ownOnly && !ownProv);
      return '<div class="p11-list-row p14-relief-card" data-p14-relief-kind="' + rk.id + '">' +
        '<div class="p14-relief-info"><span class="p14-relief-name">' + esc(this._t(rk.key)) + '</span><span class="p14-relief-sub">' + esc(this._t(rk.tip, { ticks: rk.ticks })) + "</span></div>" +
        '<div class="p14-relief-act"><button type="button" class="btn sm p14-relief-btn" data-p14-relief="' + rk.kind + '" title="' + esc(this._t(rk.tip, { ticks: rk.ticks })) + '"' + (disabled ? " disabled" : "") + ">" +
        esc(this._t("p14ReliefBtn", { cost: rk.cost })) + "</button></div>" +
        "</div>";
    }).join("");

    const ops = [...(p14.relief_ops || [])].sort((a, b) => a.id - b.id);
    const opRows = ops.length ? ops.map((o) => {
      const pct = Math.max(0, Math.min(100, Math.round(Number(o.progress) || 0)));
      return '<div class="p11-list-row p14-op-row" data-p14-focus="' + o.prov_id + '" data-p14-op="' + o.id + '">' +
        '<div class="p14-relief-info"><span class="p14-relief-name">' + esc(this._reliefLabel(o.kind)) + '</span><span class="p14-relief-sub">#' + o.prov_id + " &middot; " + esc(this._nationName(o.nation_id)) + " &middot; " + esc(this._t("p14TicksLeft", { n: o.ticks_left })) + "</span></div>" +
        '<div class="p14-op-prog"><div class="p12-bar"><div class="p12-bar-fill share" style="width:' + pct + '%"></div></div><span class="p12-num">' + pct + "%</span></div>" +
        "</div>";
    }).join("") : '<div class="empty-hint">' + esc(this._t("p14NoOps")) + "</div>";

    // 4x4 Zivilschutz-Politik
    const polCd = Number(nat.policy_cooldown) || 0;
    const slotsHtml = CRISIS_POLICY_SLOTS.map((s) => {
      const cur = nat.policies?.[s.slot] ?? 1;
      const btns = s.modes.map((mk, idx) =>
        '<button type="button" class="p11-mode p13-mode p14-mode' + (idx === cur ? " current" : "") + '" data-p14-slot="' + s.slot + '" data-p14-mode="' + idx + '" aria-pressed="' + (idx === cur) + '"' + (polCd > 0 && idx !== cur ? " disabled" : "") + ">" +
        esc(this._t(mk)) + "</button>"
      ).join("");
      return '<div class="p11-slot p13-slot p14-slot">' +
        '<div class="p11-slot-label"><span>' + esc(this._t(s.key)) + '</span><span class="p11-slot-cur">' + esc(this._t(s.modes[cur] || s.modes[1])) + "</span></div>" +
        '<div class="p11-modes">' + btns + "</div>" +
        "</div>";
    }).join("");

    const ovLabels = { hazard_risk: "ovHazardRisk", disaster_damage: "ovDisasterDamage", resilience_index: "ovResilienceIndex" };
    const ovBtns = PHASE14_OVERLAY_BUTTONS.map((ov) =>
      '<button type="button" class="btn sm' + (curOv === ov ? " active" : "") + '" data-p14-ov="' + ov + '">' + esc(this._t(ovLabels[ov])) + "</button>"
    ).join("");

    pane.innerHTML =
      '<div class="p11-head p13-head p14-head" id="p14Cockpit">' +
        '<label class="p11-nat-wrap"><span>' + esc(this._t("p14Nation")) + '</span><select id="p14-nation" class="tb-select p11-sel p13-select p14-select">' + nationOpts + "</select></label>" +
        '<button type="button" class="btn sm' + (crisisOn ? " active" : "") + '" id="p14-layer-toggle" aria-pressed="' + crisisOn + '">' + esc(this._t("p14LayerToggle")) + "</button>" +
      "</div>" +
      (this.feedback ? '<div class="p11-feedback ' + esc(this.feedbackTone) + '" id="p14-feedback">' + esc(this.feedback) + "</div>" : "") +
      '<div class="p11-sec p14-sec">' +
        '<div class="p11-sec-h"><span>' + esc(this._t("p14SituationHeader")) + "</span><span>" + esc(this._nationName(nat.nation_id)) + "</span></div>" +
        '<div class="p11-kpis p13-kpis p14-kpis">' + kpiHtml + "</div>" +
      "</div>" +
      '<div class="p11-ov-bar p13-ov-bar p14-ov-bar">' + ovBtns + "</div>" +
      '<div class="p11-sec p14-sec">' +
        '<div class="p11-sec-h"><span>' + esc(this._t("p14HazardsHeader")) + "</span><span>" + hazards.length + "</span></div>" +
        '<div class="p11-list p14-hazard-list">' + hazardRows + "</div>" +
      "</div>" +
      '<div class="p11-sec p14-sec">' +
        '<div class="p11-sec-h"><span>' + esc(this._t("p14InfraHeader")) + '</span><select id="p14-prov" class="tb-select p11-sel p13-select p14-select">' + provOpts + "</select></div>" +
        '<div class="p11-kpis p14-prov-kpis">' + provSummary + "</div>" +
        (ownProv ? "" : '<div class="p14-cd-hint">' + esc(this._t("p14ForeignHint")) + "</div>") +
        '<table class="p12-table p13-table p14-table" lang="de"><thead><tr>' +
          '<th class="p14-nowrap">' + esc(this._t("p14ColInfra")) + "</th>" +
          '<th class="p12-num p14-nowrap">' + esc(this._t("p14ColLevel")) + "</th>" +
          '<th class="p12-num p14-nowrap">' + esc(this._t("p14ColNationTotal")) + "</th>" +
          '<th class="p12-num p14-nowrap">' + esc(this._t("p14ColAction")) + "</th>" +
        "</tr></thead><tbody>" + infraRows + "</tbody></table>" +
      "</div>" +
      '<div class="p11-sec p14-sec">' +
        '<div class="p11-sec-h"><span>' + esc(this._t("p14ReliefHeader")) + "</span><span>#" + pid + (reliefCd > 0 ? " &middot; " + esc(this._t("p14CooldownShort", { n: reliefCd })) : "") + "</span></div>" +
        '<div class="p11-list p14-relief-list">' + reliefCards + "</div>" +
        '<div class="p11-sec-h p14-sub-h"><span>' + esc(this._t("p14OpsHeader")) + "</span><span>" + ops.length + "</span></div>" +
        '<div class="p11-list p14-op-list">' + opRows + "</div>" +
      "</div>" +
      '<div class="p11-sec p14-sec">' +
        '<div class="p11-sec-h"><span>' + esc(this._t("p14PolicyHeader")) + "</span><span>" + esc(this._t("p14PolicyCostHint", { cost: CRISIS_POLICY_COST, cd: polCd })) + "</span></div>" +
        '<div class="p11-slots p13-slots p14-slots">' + slotsHtml + "</div>" +
      "</div>";

    pane.querySelector("#p14-nation")?.addEventListener("change", (e) => {
      this.nationId = Number(e.target.value) || 0;
      this.selectedProv = null;
      this.render();
    });
    pane.querySelector("#p14-prov")?.addEventListener("change", (e) => {
      this.selectProvince(Number(e.target.value), true);
    });
    pane.querySelector("#p14-layer-toggle")?.addEventListener("click", () => {
      if (this.ui.viewport && typeof this.ui.viewport.setCrisisLayerVisible === "function") {
        const next = !crisisOn;
        this.ui.viewport.setCrisisLayerVisible(next);
        const gfxChk = document.getElementById("gfxCrisisLayerChk");
        if (gfxChk) gfxChk.checked = next;
        this.render();
      }
    });
    pane.querySelectorAll("[data-p14-ov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (typeof this.ui.setOverlay === "function") this.ui.setOverlay(btn.dataset.p14Ov);
        this.render();
      });
    });
    pane.querySelectorAll("[data-p14-build]").forEach((btn) => {
      btn.addEventListener("click", () => this.buildResilience(pid, Number(btn.dataset.p14Build)));
    });
    pane.querySelectorAll("[data-p14-relief]").forEach((btn) => {
      btn.addEventListener("click", () => this.dispatchRelief(pid, Number(btn.dataset.p14Relief)));
    });
    pane.querySelectorAll("[data-p14-slot]").forEach((btn) => {
      btn.addEventListener("click", () => this.applyCrisisPolicy(Number(btn.dataset.p14Slot), Number(btn.dataset.p14Mode)));
    });
    pane.querySelectorAll("[data-p14-focus]").forEach((row) => {
      row.addEventListener("click", () => this.selectProvince(Number(row.dataset.p14Focus), true));
      row.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this.selectProvince(Number(row.dataset.p14Focus), true); }
      });
    });
  }
}
