// phase15_intel.js — Inselkronik Studio v15.0 (Phase 15)
// Cockpit für Phase 15: Medien, Öffentliche Meinung, Cybersicherheit & Aufklärung.
// KPI-Übersicht, 4 Informations-Infrastrukturen pro Provinz, 4 Aufklärungs- & Medien-Operationen
// (Zielnation-Wahl, aktive Operationen, jüngste Ereignisse), 4x4 Medien- & Cybersicherheitspolitik,
// Overlays 32-34 und 3D-Layer «intel».
// 0 Eszett, zweisprachig (de-CH & EN).

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const INFO_INFRA_COOLDOWN = 6;
export const INFO_INFRA_MAX_LEVEL = 3;
export const INTEL_OP_COOLDOWN = 6;

export const INFO_INFRA = [
  { kind: 0, id: "broadcast_tower", cost: 120, key: "p15InfraBroadcast", tip: "p15InfraBroadcastTip" },
  { kind: 1, id: "fact_center", cost: 135, key: "p15InfraFact", tip: "p15InfraFactTip" },
  { kind: 2, id: "cyber_shield", cost: 155, key: "p15InfraShield", tip: "p15InfraShieldTip" },
  { kind: 3, id: "intel_station", cost: 165, key: "p15InfraIntel", tip: "p15InfraIntelTip" },
];

export const INTEL_OPS = [
  { kind: 0, id: "counter_intel", cost: 110, ticks: 8, selfAllowed: true, key: "p15OpCounter", tip: "p15OpCounterTip" },
  { kind: 1, id: "tech_espionage", cost: 160, ticks: 10, selfAllowed: false, key: "p15OpEspionage", tip: "p15OpEspionageTip" },
  { kind: 2, id: "media_diplomacy", cost: 130, ticks: 8, selfAllowed: false, key: "p15OpMedia", tip: "p15OpMediaTip" },
  { kind: 3, id: "cyber_disruption", cost: 180, ticks: 8, selfAllowed: false, key: "p15OpCyber", tip: "p15OpCyberTip" },
];

export const INFO_POLICY_SLOTS = [
  { slot: 0, key: "p15SlotMedia", modes: ["p15Media0", "p15Media1", "p15Media2", "p15Media3"] },
  { slot: 1, key: "p15SlotCyber", modes: ["p15Cyber0", "p15Cyber1", "p15Cyber2", "p15Cyber3"] },
  { slot: 2, key: "p15SlotDoctrine", modes: ["p15Doc0", "p15Doc1", "p15Doc2", "p15Doc3"] },
  { slot: 3, key: "p15SlotOpen", modes: ["p15Open0", "p15Open1", "p15Open2", "p15Open3"] },
];

export const PHASE15_OVERLAY_BUTTONS = ["public_trust", "info_security", "media_reach"];

const OUTCOME_KEYS = {
  launched: "p15OutLaunched", completed: "p15OutCompleted", detected: "p15OutDetected",
  success: "p15OutSuccess", failed: "p15OutFailed", failure: "p15OutFailed",
};

export class Phase15Intel {
  constructor(ui) {
    this.ui = ui;
    this.nationId = 0;
    this.targetNationId = null;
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
    return n?.name || this._t("p15NationFallback", { id });
  }

  _nationTreasury(id) {
    const n = this._findNationEntry(id);
    return Number(n?.treasury) || 0;
  }

  _opLabel(kind) {
    const o = INTEL_OPS.find((x) => x.id === kind || x.kind === Number(kind));
    return o ? this._t(o.key) : String(kind ?? "");
  }

  _outcomeLabel(outcome) {
    const k = OUTCOME_KEYS[String(outcome || "").toLowerCase()];
    return k ? this._t(k) : String(outcome || "");
  }

  mountTab() {
    const tabs = document.querySelector(".inspector-tabs");
    const body = document.querySelector(".inspector-body");
    if (tabs && !document.querySelector('[data-itab="intel"]')) {
      const btn = document.createElement("button");
      btn.className = "itab";
      btn.dataset.itab = "intel";
      btn.dataset.tab = "intel";
      btn.dataset.i18n = "tabIntel";
      btn.textContent = this._t("tabIntel");
      tabs.appendChild(btn);
      btn.addEventListener("click", () => this.ui.selectInspectorTab("intel"));
    }
    if (body && !document.getElementById("pane-intel")) {
      const pane = document.createElement("div");
      pane.id = "pane-intel";
      pane.className = "itab-pane";
      body.appendChild(pane);
    }
    if (this.ui.activeInspectorTab === "intel" && !this.ui.compareOpen) {
      document.querySelectorAll("[data-itab]").forEach((b) => b.classList.toggle("active", b.dataset.itab === "intel"));
      document.querySelectorAll(".itab-pane").forEach((pn) => pn.classList.toggle("active", pn.id === "pane-intel"));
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

  _playClick() {
    if (this.ui.audio && typeof this.ui.audio.playSfx === "function") this.ui.audio.playSfx("click");
  }

  buildInfoInfra(provId, kind) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.buildInfoInfra !== "function") return null;
    const pid = Number(provId);
    const infra = INFO_INFRA[kind];
    const res = sim.buildInfoInfra(pid, kind);
    if (res.ok) {
      const lv = sim.getProvinceInfo ? (sim.getProvinceInfo(pid)?.infra?.[kind] ?? "") : "";
      this.setFeedback(this._t("p15InfraOk", { infra: this._t(infra?.key || "p15InfraHeader"), prov: pid, lv }), "ok");
      this._afterAction();
      this._playClick();
    } else if (res.code === -3) {
      this.setFeedback(this._t("p15ErrTreasury", { cost: infra?.cost ?? "" }), "warn");
    } else if (res.code === -4) {
      this.setFeedback(this._t("p15InfraErrCooldown", { n: INFO_INFRA_COOLDOWN }), "warn");
    } else if (res.code === -5) {
      this.setFeedback(this._t("p15InfraErrMax", { lv: INFO_INFRA_MAX_LEVEL }), "muted");
    } else {
      this.setFeedback(this._t("p15ErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  launchIntelOp(targetNationId, kind) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.launchIntelOp !== "function") return null;
    const tid = Number(targetNationId);
    const op = INTEL_OPS[kind];
    const res = sim.launchIntelOp(this.nationId, tid, kind);
    if (res.ok) {
      this.setFeedback(this._t("p15OpOk", { op: this._t(op?.key || "p15OpsHeader"), target: this._nationName(tid) }), "ok");
      this._afterAction();
      if (typeof this.ui.onPhase15Event === "function") this.ui.onPhase15Event("intel_op_launched", 0.8);
    } else if (res.code === -2) {
      this.setFeedback(this._t(op && !op.selfAllowed && tid === this.nationId ? "p15OpErrSelf" : "p15ErrGeneric", { code: res.code }), "warn");
    } else if (res.code === -3) {
      this.setFeedback(this._t("p15ErrTreasury", { cost: op?.cost ?? "" }), "warn");
    } else if (res.code === -4) {
      this.setFeedback(this._t("p15OpErrCooldown", { n: INTEL_OP_COOLDOWN }), "warn");
    } else {
      this.setFeedback(this._t("p15ErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  applyInfoPolicy(slot, mode) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.setInfoPolicy !== "function") return null;
    const res = sim.setInfoPolicy(this.nationId, slot, mode);
    if (res.ok) {
      const s = INFO_POLICY_SLOTS[slot];
      this.setFeedback(this._t("p15PolicyOk", { slot: this._t(s?.key || "p15PolicyHeader"), mode: this._t(s?.modes?.[mode] || "p15PolicyHeader") }), "ok");
      this._afterAction();
      this._playClick();
    } else {
      this.setFeedback(this._t("p15ErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  _resolveProvince(p15) {
    const vpSel = this.ui.viewport?.selectedProv;
    if (Number.isInteger(vpSel) && vpSel >= 0 && p15.provinces.some((p) => p.prov_id === vpSel && p.nation_id === this.nationId)) {
      this.selectedProv = vpSel;
      return vpSel;
    }
    if (Number.isInteger(this.selectedProv) && p15.provinces.some((p) => p.prov_id === this.selectedProv)) {
      return this.selectedProv;
    }
    const own = p15.provinces
      .filter((p) => p.nation_id === this.nationId)
      .sort((a, b) => a.public_trust - b.public_trust || a.prov_id - b.prov_id);
    this.selectedProv = own.length ? own[0].prov_id : (p15.provinces[0]?.prov_id ?? 0);
    return this.selectedProv;
  }

  selectProvince(pid, focus = true) {
    const id = Number(pid);
    if (!Number.isInteger(id) || id < 0) return;
    this.selectedProv = id;
    if (this.ui.viewport) this.ui.viewport.selectedProv = id;
    if (focus && typeof this.ui.focusProvince === "function") this.ui.focusProvince(id, { inspect: false });
    // Fokus darf das Cockpit nicht verlassen (Auswahl-Callback öffnet sonst den Provinz-Tab).
    if (this.ui.activeInspectorTab !== "intel" && typeof this.ui.selectInspectorTab === "function") this.ui.selectInspectorTab("intel");
    this.render();
  }

  _resolveTarget(p15) {
    const ids = p15.nations.map((n) => n.nation_id);
    if (Number.isInteger(this.targetNationId) && ids.includes(this.targetNationId)) return this.targetNationId;
    const other = ids.find((id) => id !== this.nationId);
    this.targetNationId = other !== undefined ? other : this.nationId;
    return this.targetNationId;
  }

  render() {
    const pane = document.getElementById("pane-intel");
    if (!pane) return;
    const sim = this.ui.sim;
    if (!sim || typeof sim.getPhase15 !== "function") {
      pane.innerHTML = '<div class="empty-hint">' + esc(this._t("p15Unavailable")) + "</div>";
      return;
    }
    const p15 = sim.getPhase15();
    if (!p15.nations.length) {
      pane.innerHTML = '<div class="empty-hint">' + esc(this._t("p15Unavailable")) + "</div>";
      return;
    }
    if (!p15.nations.some((n) => n.nation_id === this.nationId)) this.nationId = p15.nations[0].nation_id;
    const nat = p15.nations.find((n) => n.nation_id === this.nationId) || p15.nations[0];
    const s = p15.summary;
    const treasury = this._nationTreasury(nat.nation_id);
    const curOv = this.ui.viewport?.overlay || "politics";
    const intelOn = this.ui.viewport?.isIntelLayerVisible?.() !== false;

    const nationOpts = p15.nations.map((n) =>
      '<option value="' + n.nation_id + '"' + (n.nation_id === this.nationId ? " selected" : "") + ">" + esc(this._nationName(n.nation_id)) + "</option>"
    ).join("");

    const badge = (label, value, cls = "", kpiKey = "") =>
      '<span class="p11-badge p12-badge p13-badge p14-badge p15-badge' + (cls ? " " + cls : "") + '"' +
      (kpiKey ? ' data-p15-kpi="' + esc(kpiKey) + '"' : "") + ">" +
      esc(label) + ": <b>" + esc(value) + "</b></span>";

    const kpiHtml = [
      badge(this._t("p15KpiTrust"), this._fmtPct(s.avg_public_trust, 1), s.avg_public_trust < 0.4 ? "warn" : "", "trust"),
      badge(this._t("p15KpiSecurity"), this._fmtPct(s.avg_info_security, 1), s.avg_info_security < 0.35 ? "warn" : "", "security"),
      badge(this._t("p15KpiReach"), this._fmtPct(s.avg_media_reach, 1), "", "reach"),
      badge(this._t("p15KpiDisinfo"), this._fmtPct(s.avg_disinfo, 1), s.avg_disinfo >= 0.4 ? "warn" : "", "disinfo"),
      badge(this._t("p15KpiPress"), this._fmtPct(s.press_freedom_avg, 1), "", "press"),
      badge(this._t("p15KpiActiveOps"), String(s.active_ops || 0), "", "ops"),
      badge(this._t("p15KpiCyber"), String(s.cyber_incidents_total || 0), (s.cyber_incidents_total || 0) > 0 ? "warn" : "", "cyber"),
      badge(this._t("p15KpiDetected"), String(s.detected_ops_total || 0), "", "detected"),
      badge(this._t("p15KpiInfra"), String(s.infra_total || 0), "", "infra"),
      badge(this._t("p15KpiNatTrust"), this._fmtPct(nat.avg_public_trust, 1), "", "natTrust"),
      badge(this._t("p15KpiNatSecurity"), this._fmtPct(nat.avg_info_security, 1), "", "natSecurity"),
      badge(this._t("p15KpiNatPress"), this._fmtPct(nat.press_freedom, 1), "", "natPress"),
      badge(this._t("p15KpiBudget"), this._fmtNum(nat.intel_budget_spent, 0), "", "budget"),
      badge(this._t("p15KpiTreasury"), this._fmtNum(treasury, 0), "", "treasury"),
    ].join("");

    const ovLabels = { public_trust: "ovPublicTrust", info_security: "ovInfoSecurity", media_reach: "ovMediaReach" };
    const ovBtns = PHASE15_OVERLAY_BUTTONS.map((ov) =>
      '<button type="button" class="btn sm' + (curOv === ov ? " active" : "") + '" data-p15-ov="' + ov + '">' + esc(this._t(ovLabels[ov])) + "</button>"
    ).join("");

    // Informations-Infrastruktur pro Provinz
    const pid = this._resolveProvince(p15);
    const pp = p15.provinces.find((p) => p.prov_id === pid) || { prov_id: pid, nation_id: -1, infra: [0, 0, 0, 0], build_cooldown: 0 };
    const ownProv = pp.nation_id === this.nationId;
    const buildCd = Math.max(0, Number(pp.build_cooldown) || 0);
    const provChoices = p15.provinces
      .filter((p) => p.nation_id === this.nationId)
      .sort((a, b) => a.public_trust - b.public_trust || a.prov_id - b.prov_id)
      .slice(0, 60);
    if (!provChoices.some((p) => p.prov_id === pid) && p15.provinces.some((p) => p.prov_id === pid)) provChoices.unshift(pp);
    const provOpts = provChoices.map((p) =>
      '<option value="' + p.prov_id + '"' + (p.prov_id === pid ? " selected" : "") + ">#" + p.prov_id +
      (p.nation_id !== this.nationId ? " (" + esc(this._nationName(p.nation_id)) + ")" : "") +
      " (" + esc(this._fmtPct(p.public_trust, 0)) + ")</option>"
    ).join("");

    const provSummary = [
      badge(this._t("p15ProvOwner"), this._nationName(pp.nation_id)),
      badge(this._t("p15KpiTrust"), this._fmtPct(pp.public_trust, 1)),
      badge(this._t("p15KpiSecurity"), this._fmtPct(pp.info_security, 1)),
      badge(this._t("p15KpiReach"), this._fmtPct(pp.media_reach, 1)),
      badge(this._t("p15KpiDisinfo"), this._fmtPct(pp.disinfo_pressure, 1)),
      badge(this._t("p15ColCooldown"), buildCd > 0 ? this._t("p15CooldownShort", { n: buildCd }) : this._t("p15CooldownReady")),
    ].join("");

    const infraRows = INFO_INFRA.map((inf) => {
      const lv = Math.max(0, Math.min(INFO_INFRA_MAX_LEVEL, Number(pp.infra?.[inf.kind]) || 0));
      const disabled = !ownProv || lv >= INFO_INFRA_MAX_LEVEL || buildCd > 0;
      const pips = [1, 2, 3].map((i) => '<i class="p15-pip' + (i <= lv ? " on" : "") + '"></i>').join("");
      return '<tr data-p15-infra="' + inf.id + '">' +
        '<td title="' + esc(this._t(inf.tip)) + '">' + esc(this._t(inf.key)) + '<span class="p15-cost">' + esc(this._t("p15CostShort", { cost: inf.cost })) + "</span></td>" +
        '<td class="p12-num p15-nowrap"><span class="p15-pips" aria-hidden="true">' + pips + "</span> " + esc(this._t("p15Level", { lv, max: INFO_INFRA_MAX_LEVEL })) + "</td>" +
        '<td class="p12-num"><button type="button" class="btn sm p15-build-btn" data-p15-build="' + inf.kind + '" title="' + esc(this._t(inf.tip)) + '"' + (disabled ? " disabled" : "") + ">" +
        esc(lv >= INFO_INFRA_MAX_LEVEL ? this._t("p15MaxBtn") : this._t("p15BuildBtn", { cost: inf.cost })) + "</button></td>" +
        "</tr>";
    }).join("");

    // Aufklärungs- & Medien-Operationen
    const target = this._resolveTarget(p15);
    const targetOpts = p15.nations.map((n) =>
      '<option value="' + n.nation_id + '"' + (n.nation_id === target ? " selected" : "") + ">" + esc(this._nationName(n.nation_id)) +
      (n.nation_id === this.nationId ? " (" + esc(this._t("p15SelfTarget")) + ")" : "") + "</option>"
    ).join("");
    const opCd = Math.max(0, Number(nat.op_cooldown) || 0);
    const opCards = INTEL_OPS.map((op) => {
      const selfBlocked = !op.selfAllowed && target === this.nationId;
      const disabled = opCd > 0 || selfBlocked;
      return '<div class="p11-list-row p15-op-card" data-p15-op-kind="' + op.id + '">' +
        '<div class="p15-op-info"><span class="p15-op-name">' + esc(this._t(op.key)) + '</span><span class="p15-op-sub">' + esc(this._t(op.tip, { ticks: op.ticks })) + "</span></div>" +
        '<div class="p15-op-act"><button type="button" class="btn sm p15-op-btn" data-p15-op="' + op.kind + '" title="' + esc(selfBlocked ? this._t("p15OpErrSelf") : this._t(op.tip, { ticks: op.ticks })) + '"' + (disabled ? " disabled" : "") + ">" +
        esc(this._t("p15OpBtn", { cost: op.cost })) + "</button></div>" +
        "</div>";
    }).join("");

    const ops = [...(p15.active_ops || [])].sort((a, b) => a.id - b.id);
    const opRows = ops.length ? ops.map((o) =>
      '<div class="p11-list-row p15-active-row p15-kind-' + esc(o.kind) + (o.detected ? " detected" : "") + '" data-p15-active-op="' + o.id + '">' +
      '<div class="p15-op-info"><span class="p15-op-name">' + esc(this._opLabel(o.kind)) + (o.detected ? ' <span class="p15-detected-tag">' + esc(this._t("p15DetectedTag")) + "</span>" : "") + "</span>" +
      '<span class="p15-op-sub">' + esc(this._nationName(o.nation_id)) + " &rarr; " + esc(this._nationName(o.target_nation_id)) + " &middot; " + esc(this._t("p15TicksLeft", { n: o.ticks_left })) + "</span></div>" +
      '<div class="p15-op-int"><div class="p12-bar"><div class="p12-bar-fill share" style="width:' + Math.round(Math.max(0, Math.min(1, o.intensity)) * 100) + '%"></div></div><span class="p12-num">' + esc(this._fmtPct(o.intensity, 0)) + "</span></div>" +
      "</div>"
    ).join("") : '<div class="empty-hint">' + esc(this._t("p15NoOps")) + "</div>";

    const events = [...(p15.recent_events || [])].sort((a, b) => b.tick - a.tick).slice(0, 12);
    const evRows = events.length ? events.map((e) =>
      '<div class="p11-list-row p15-event-row p15-out-' + esc(String(e.outcome || "").toLowerCase()) + '" data-p15-event-tick="' + e.tick + '">' +
      '<span class="p15-ev-tick">T' + e.tick + "</span>" +
      '<span class="p15-ev-main">' + esc(this._opLabel(e.kind)) + ": " + esc(this._nationName(e.nation_id)) + " &rarr; " + esc(this._nationName(e.target_nation_id)) + "</span>" +
      '<span class="p15-ev-out">' + esc(this._outcomeLabel(e.outcome)) + "</span>" +
      "</div>"
    ).join("") : '<div class="empty-hint">' + esc(this._t("p15NoEvents")) + "</div>";

    // 4x4 Medien- & Cybersicherheitspolitik
    const slotsHtml = INFO_POLICY_SLOTS.map((sl) => {
      const cur = nat.policies?.[sl.slot] ?? 1;
      const btns = sl.modes.map((mk, idx) =>
        '<button type="button" class="p11-mode p13-mode p14-mode p15-mode' + (idx === cur ? " current" : "") + '" data-p15-slot="' + sl.slot + '" data-p15-mode="' + idx + '" aria-pressed="' + (idx === cur) + '">' +
        esc(this._t(mk)) + "</button>"
      ).join("");
      return '<div class="p11-slot p13-slot p14-slot p15-slot" data-p15-slot-row="' + sl.slot + '">' +
        '<div class="p11-slot-label"><span>' + esc(this._t(sl.key)) + '</span><span class="p11-slot-cur">' + esc(this._t(sl.modes[cur] || sl.modes[1])) + "</span></div>" +
        '<div class="p11-modes">' + btns + "</div>" +
        "</div>";
    }).join("");

    pane.innerHTML =
      '<div class="p11-head p15-head" id="p15Cockpit">' +
        '<label class="p11-nat-wrap"><span>' + esc(this._t("p15Nation")) + '</span><select id="p15-nation" class="tb-select p11-sel p15-select">' + nationOpts + "</select></label>" +
        '<button type="button" class="btn sm' + (intelOn ? " active" : "") + '" id="p15-layer-toggle" aria-pressed="' + intelOn + '">' + esc(this._t("p15LayerToggle")) + "</button>" +
      "</div>" +
      (this.feedback ? '<div class="p11-feedback ' + esc(this.feedbackTone) + '" id="p15-feedback">' + esc(this.feedback) + "</div>" : "") +
      '<div class="p11-sec p15-sec">' +
        '<div class="p11-sec-h"><span>' + esc(this._t("p15KpiHeader")) + "</span><span>" + esc(this._nationName(nat.nation_id)) + "</span></div>" +
        '<div class="p11-kpis p15-kpis">' + kpiHtml + "</div>" +
      "</div>" +
      '<div class="p11-ov-bar p15-ov-bar">' + ovBtns + "</div>" +
      '<div class="p11-sec p15-sec">' +
        '<div class="p11-sec-h"><span>' + esc(this._t("p15InfraHeader")) + '</span><select id="p15-prov" class="tb-select p11-sel p15-select">' + provOpts + "</select></div>" +
        '<div class="p11-kpis p15-prov-kpis">' + provSummary + "</div>" +
        (ownProv ? "" : '<div class="p15-cd-hint">' + esc(this._t("p15ForeignHint")) + "</div>") +
        (buildCd > 0 && ownProv ? '<div class="p15-cd-hint">' + esc(this._t("p15BuildCdHint", { n: buildCd })) + "</div>" : "") +
        '<table class="p12-table p15-table" lang="de"><thead><tr>' +
          '<th>' + esc(this._t("p15ColInfra")) + "</th>" +
          '<th class="p12-num p15-nowrap">' + esc(this._t("p15ColLevel")) + "</th>" +
          '<th class="p12-num p15-nowrap">' + esc(this._t("p15ColAction")) + "</th>" +
        "</tr></thead><tbody>" + infraRows + "</tbody></table>" +
      "</div>" +
      '<div class="p11-sec p15-sec">' +
        '<div class="p11-sec-h"><span>' + esc(this._t("p15OpsHeader")) + '</span><label class="p15-target-wrap"><span>' + esc(this._t("p15Target")) + '</span><select id="p15-target" class="tb-select p11-sel p15-select">' + targetOpts + "</select></label></div>" +
        (opCd > 0 ? '<div class="p15-cd-hint">' + esc(this._t("p15OpCdHint", { n: opCd })) + "</div>" : "") +
        '<div class="p11-list p15-op-list">' + opCards + "</div>" +
        '<div class="p11-sec-h p15-sub-h"><span>' + esc(this._t("p15ActiveHeader")) + "</span><span>" + ops.length + "</span></div>" +
        '<div class="p11-list p15-active-list">' + opRows + "</div>" +
        '<div class="p11-sec-h p15-sub-h"><span>' + esc(this._t("p15EventsHeader")) + "</span><span>" + events.length + "</span></div>" +
        '<div class="p11-list p15-event-list">' + evRows + "</div>" +
      "</div>" +
      '<div class="p11-sec p15-sec">' +
        '<div class="p11-sec-h"><span>' + esc(this._t("p15PolicyHeader")) + "</span><span>" + esc(this._nationName(nat.nation_id)) + "</span></div>" +
        '<div class="p11-slots p15-slots">' + slotsHtml + "</div>" +
      "</div>";

    pane.querySelector("#p15-nation")?.addEventListener("change", (e) => {
      this.nationId = Number(e.target.value) || 0;
      this.selectedProv = null;
      this.targetNationId = null;
      this.render();
    });
    pane.querySelector("#p15-prov")?.addEventListener("change", (e) => {
      this.selectProvince(Number(e.target.value), true);
    });
    pane.querySelector("#p15-target")?.addEventListener("change", (e) => {
      this.targetNationId = Number(e.target.value);
      this.render();
    });
    pane.querySelector("#p15-layer-toggle")?.addEventListener("click", () => {
      if (this.ui.viewport && typeof this.ui.viewport.setIntelLayerVisible === "function") {
        const next = !intelOn;
        this.ui.viewport.setIntelLayerVisible(next);
        const gfxChk = document.getElementById("gfxIntelLayerChk");
        if (gfxChk) gfxChk.checked = next;
        this.render();
      }
    });
    pane.querySelectorAll("[data-p15-ov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (typeof this.ui.setOverlay === "function") this.ui.setOverlay(btn.dataset.p15Ov);
        this.render();
      });
    });
    pane.querySelectorAll("[data-p15-build]").forEach((btn) => {
      btn.addEventListener("click", () => this.buildInfoInfra(pid, Number(btn.dataset.p15Build)));
    });
    pane.querySelectorAll("[data-p15-op]").forEach((btn) => {
      btn.addEventListener("click", () => this.launchIntelOp(this._resolveTarget(sim.getPhase15()), Number(btn.dataset.p15Op)));
    });
    pane.querySelectorAll("[data-p15-slot]").forEach((btn) => {
      btn.addEventListener("click", () => this.applyInfoPolicy(Number(btn.dataset.p15Slot), Number(btn.dataset.p15Mode)));
    });
  }
}
