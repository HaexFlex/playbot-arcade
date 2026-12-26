// phase16_health.js — Phase 16 (v16.0): Gesundheitswesen, Epidemiologie, Biotech & Lebensqualität (0 Eszett)
import { I18N } from "./i18n.js";

export const HEALTH_INFRA_COOLDOWN = 4;
export const HEALTH_CAMPAIGN_COOLDOWN = 5;
export const HEALTH_CAMPAIGN_CAP = 6;

export const HEALTH_INFRA = [
  { id: 0, code: "clinic", bit: 1, cost: 110, labelKey: "p16Infra0", descKey: "p16Infra0Desc" },
  { id: 1, code: "research_hospital", bit: 2, cost: 170, labelKey: "p16Infra1", descKey: "p16Infra1Desc" },
  { id: 2, code: "water_sanitation", bit: 4, cost: 130, labelKey: "p16Infra2", descKey: "p16Infra2Desc" },
  { id: 3, code: "biotech_lab", bit: 8, cost: 190, labelKey: "p16Infra3", descKey: "p16Infra3Desc" },
];

export const HEALTH_CAMPAIGNS = [
  { id: 0, code: "vaccination_drive", cost: 120, duration: 10, labelKey: "p16Camp0", descKey: "p16Camp0Desc" },
  { id: 1, code: "quarantine_protocol", cost: 100, duration: 8, labelKey: "p16Camp1", descKey: "p16Camp1Desc" },
  { id: 2, code: "medical_aid", cost: 140, duration: 8, labelKey: "p16Camp2", descKey: "p16Camp2Desc" },
  { id: 3, code: "biotech_grant", cost: 180, duration: 12, labelKey: "p16Camp3", descKey: "p16Camp3Desc" },
];

export const HEALTH_POLICY_SLOTS = [
  { slot: 0, titleKey: "p16PolSlot0", modes: ["p16Pol0M0", "p16Pol0M1", "p16Pol0M2", "p16Pol0M3"] },
  { slot: 1, titleKey: "p16PolSlot1", modes: ["p16Pol1M0", "p16Pol1M1", "p16Pol1M2", "p16Pol1M3"] },
  { slot: 2, titleKey: "p16PolSlot2", modes: ["p16Pol2M0", "p16Pol2M1", "p16Pol2M2", "p16Pol2M3"] },
  { slot: 3, titleKey: "p16PolSlot3", modes: ["p16Pol3M0", "p16Pol3M1", "p16Pol3M2", "p16Pol3M3"] },
];

export const PHASE16_OVERLAY_BUTTONS = ["health_index", "epidemic_risk", "care_capacity"];

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export class Phase16Health {
  constructor(ui) {
    this.ui = ui;
    this.nationId = 0;
    this.selectedProv = null;
    this.targetProvId = -1;
    this.feedback = "";
    this.feedbackTone = "ok";
  }

  _t(k, vars) {
    const dict = I18N[this.ui.lang] || I18N["de-CH"];
    let s = (dict && dict[k]) || (I18N["de-CH"] && I18N["de-CH"][k]) || k;
    if (vars) {
      for (const [key, val] of Object.entries(vars)) s = s.replaceAll("{" + key + "}", String(val));
    }
    return s;
  }

  _fmtNum(v, decimals = 1, signed = false, lang = this.ui.lang || "de-CH") {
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
    if (nid < 0) return this._t("p16NationalScope");
    const entry = this._findNationEntry(nid);
    const raw = entry?.name || ("N" + (nid + 1));
    return raw;
  }

  _nationTreasury(id) {
    const entry = this._findNationEntry(id);
    return entry && Number.isFinite(Number(entry.treasury)) ? Number(entry.treasury) : null;
  }

  _outbreakLabel(kind) {
    const map = { respiratory: "p16ObResp", waterborne: "p16ObWater", vector: "p16ObVector", zoonotic: "p16ObZoo" };
    return this._t(map[kind] || "p16ObResp");
  }

  _campaignLabel(kind) {
    const found = HEALTH_CAMPAIGNS.find((c) => c.code === kind || c.id === Number(kind));
    return found ? this._t(found.labelKey) : String(kind || "");
  }

  mountTab() {
    const tabs = document.querySelector(".inspector-tabs");
    const body = document.querySelector(".inspector-body");
    if (tabs && !document.querySelector('[data-itab="health"]')) {
      const btn = document.createElement("button");
      btn.className = "itab";
      btn.dataset.itab = "health";
      btn.dataset.tab = "health";
      btn.dataset.i18n = "tabHealth";
      btn.textContent = this._t("tabHealth");
      tabs.appendChild(btn);
      btn.addEventListener("click", () => this.ui.selectInspectorTab("health"));
    }
    if (body && !document.getElementById("pane-health")) {
      const pane = document.createElement("div");
      pane.id = "pane-health";
      pane.className = "itab-pane";
      body.appendChild(pane);
    }
    if (this.ui.activeInspectorTab === "health" && !this.ui.compareOpen) {
      document.querySelectorAll("[data-itab]").forEach((b) => b.classList.toggle("active", b.dataset.itab === "health"));
      document.querySelectorAll(".itab-pane").forEach((pn) => pn.classList.toggle("active", pn.id === "pane-health"));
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

  buildHealthInfra(provId, kind) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.buildHealthInfra !== "function") return null;
    const pid = Number(provId);
    const infra = HEALTH_INFRA[kind];
    const res = sim.buildHealthInfra(pid, kind);
    if (res.ok) {
      this._playClick();
      this.ui.triggerPhase16Sfx?.("health_milestone", 0.55);
      this.setFeedback(this._t("p16InfraBuilt", { name: infra ? this._t(infra.labelKey) : kind, prov: pid }), "ok");
      this._afterAction();
    } else {
      const msgKey = res.code === -4 ? "p16ErrBudgetOrMask" : "p16ErrGeneric";
      this.setFeedback(this._t(msgKey, { code: res.code }), "err");
      this.render();
    }
    return res;
  }

  launchHealthCampaign(kind, targetProvId = this.targetProvId) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.launchHealthCampaign !== "function") return null;
    const camp = HEALTH_CAMPAIGNS[kind];
    const tpid = Number.isInteger(Number(targetProvId)) ? Number(targetProvId) : -1;
    const res = sim.launchHealthCampaign(this.nationId, kind, tpid);
    if (res.ok) {
      this._playClick();
      this.ui.triggerPhase16Sfx?.(kind === 3 ? "vaccine_breakthrough" : "health_milestone", 0.72);
      const scope = tpid >= 0 ? ("P" + tpid) : this._t("p16NationalScope");
      this.setFeedback(this._t("p16CampLaunched", { name: camp ? this._t(camp.labelKey) : kind, scope }), "ok");
      this._afterAction();
    } else {
      const msgKey = res.code === -4 ? "p16ErrCampBlocked" : "p16ErrGeneric";
      this.setFeedback(this._t(msgKey, { code: res.code }), "err");
      this.render();
    }
    return res;
  }

  applyHealthPolicy(slot, mode) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.setHealthPolicy !== "function") return null;
    const res = sim.setHealthPolicy(this.nationId, slot, mode);
    if (res.ok) {
      this._playClick();
      const sDef = HEALTH_POLICY_SLOTS[slot];
      const sName = sDef ? this._t(sDef.titleKey) : ("Slot " + slot);
      const mName = sDef ? this._t(sDef.modes[mode]) : String(mode);
      this.setFeedback(this._t("p16PolChanged", { slot: sName, mode: mName }), "ok");
      this._afterAction();
    } else {
      this.setFeedback(this._t("p16ErrGeneric", { code: res.code }), "err");
      this.render();
    }
    return res;
  }

  _resolveProvince(p16) {
    const own = p16.provinces.filter((p) => p.nation_id === this.nationId);
    const pool = own.length ? own : p16.provinces;
    if (!pool.length) return null;
    if (this.selectedProv !== null && pool.some((p) => p.prov_id === this.selectedProv)) return this.selectedProv;
    const sel = this.ui.selectedProvince;
    if (Number.isInteger(sel) && pool.some((p) => p.prov_id === sel)) {
      this.selectedProv = sel;
      return sel;
    }
    const worst = [...pool].sort((a, b) => b.epidemic_risk - a.epidemic_risk || a.health_index - b.health_index || a.prov_id - b.prov_id)[0];
    this.selectedProv = worst.prov_id;
    return this.selectedProv;
  }

  selectProvince(pid, focus = true) {
    const id = Number(pid);
    if (!Number.isInteger(id) || id < 0) return;
    this.selectedProv = id;
    if (focus) {
      this.ui.viewport?.focusProvince?.(id);
      this.ui.selectedProvince = id;
    }
    this.render();
  }

  render() {
    const pane = document.getElementById("pane-health");
    if (!pane) return;
    const sim = this.ui.sim;
    const p16 = sim && typeof sim.getPhase16 === "function" ? sim.getPhase16() : null;
    if (!p16 || !p16.has_phase16 || !p16.nations.length) {
      pane.innerHTML = '<div class="p16-panel"><p class="p16-empty">' + esc(this._t("p16Unavailable")) + "</p></div>";
      return;
    }
    if (!p16.nations.some((n) => n.nation_id === this.nationId)) this.nationId = p16.nations[0].nation_id;
    const nat = p16.nations.find((n) => n.nation_id === this.nationId) || p16.nations[0];
    const provId = this._resolveProvince(p16);
    const prov = p16.provinces.find((p) => p.prov_id === provId) || null;
    const ownProvs = p16.provinces.filter((p) => p.nation_id === this.nationId);
    const treasury = this._nationTreasury(this.nationId);
    const s = p16.summary;
    const activeOv = this.ui.viewport?.overlay || "";
    const layerVisible = this.ui.viewport?.isHealthLayerVisible ? this.ui.viewport.isHealthLayerVisible() : true;

    const badge = (label, val, cls = "", dataKpi = "") =>
      '<div class="p16-kpi ' + cls + '"' + (dataKpi ? ' data-p16-kpi="' + dataKpi + '"' : "") + '><span>' + esc(label) + "</span><b>" + esc(val) + "</b></div>";

    // Header + Nation selector
    const natOpts = p16.nations.map((n) =>
      '<option value="' + n.nation_id + '"' + (n.nation_id === this.nationId ? " selected" : "") + ">" +
      esc(this._nationName(n.nation_id)) + " (" + esc(this._fmtPct(n.avg_health_index, 0)) + ")</option>"
    ).join("");

    // Global & Nation KPIs
    const globalKpis = [
      badge(this._t("p16KpiHealth"), this._fmtPct(s.avg_health_index, 1), s.avg_health_index < 0.45 ? "warn" : "", "health"),
      badge(this._t("p16KpiRisk"), this._fmtPct(s.avg_epidemic_risk, 1), s.avg_epidemic_risk > 0.45 ? "danger" : "", "risk"),
      badge(this._t("p16KpiCare"), this._fmtPct(s.avg_care_capacity, 1), "", "care"),
      badge(this._t("p16KpiSanitation"), this._fmtPct(s.avg_sanitation, 1), "", "sanitation"),
      badge(this._t("p16KpiLifeExp"), this._fmtNum(s.avg_life_expectancy, 1) + " " + this._t("p16YearsShort"), "", "lifeExp"),
      badge(this._t("p16KpiVacc"), this._fmtPct(s.global_vaccination_rate, 1), "", "vacc"),
      badge(this._t("p16KpiOutbreaks"), String(s.active_outbreaks_count), s.active_outbreaks_count > 0 ? "danger" : "", "outbreaks"),
      badge(this._t("p16KpiCampaigns"), s.active_campaigns_count + " / " + HEALTH_CAMPAIGN_CAP, "", "campaigns"),
    ].join("");

    const natKpis = [
      badge(this._t("p16KpiNatHealth"), this._fmtPct(nat.avg_health_index, 1), "", "natHealth"),
      badge(this._t("p16KpiNatCare"), this._fmtPct(nat.care_coverage, 1), "", "natCare"),
      badge(this._t("p16KpiNatVacc"), this._fmtPct(nat.vaccination_rate, 1), "", "natVacc"),
      badge(this._t("p16KpiNatBiotech"), this._fmtPct(nat.biotech_progress, 1), "", "natBiotech"),
    ].join("");

    // Overlay buttons + 3D health layer toggle
    const ovLabels = { health_index: "layer_health_index", epidemic_risk: "layer_epidemic_risk", care_capacity: "layer_care_capacity" };
    const ovBtns = PHASE16_OVERLAY_BUTTONS.map((ov) =>
      '<button type="button" class="p16-ov-btn' + (activeOv === ov ? " active" : "") + '" data-p16-ov="' + ov + '">' + esc(this._t(ovLabels[ov])) + "</button>"
    ).join("");

    // Province selector + 4 Infra cards
    const provOpts = [...(ownProvs.length ? ownProvs : p16.provinces)]
      .sort((a, b) => b.epidemic_risk - a.epidemic_risk || a.prov_id - b.prov_id)
      .slice(0, 80)
      .map((p) =>
        '<option value="' + p.prov_id + '"' + (p.prov_id === provId ? " selected" : "") + ">P" + p.prov_id +
        " — " + esc(this._fmtPct(p.health_index, 0)) + " / " + esc(this._t("p16RiskShort")) + " " + esc(this._fmtPct(p.epidemic_risk, 0)) + "</option>"
      ).join("");

    const mask = prov ? (prov.infra_mask || 0) : 0;
    const provKpis = prov ? [
      badge(this._t("p16KpiHealth"), this._fmtPct(prov.health_index, 1)),
      badge(this._t("p16KpiRisk"), this._fmtPct(prov.epidemic_risk, 1), prov.epidemic_risk > 0.5 ? "danger" : ""),
      badge(this._t("p16KpiCare"), this._fmtPct(prov.care_capacity, 1)),
      badge(this._t("p16KpiLifeExp"), this._fmtNum(prov.life_expectancy, 1) + " " + this._t("p16YearsShort")),
    ].join("") : "";

    const infraCards = HEALTH_INFRA.map((inf) => {
      const built = (mask & inf.bit) !== 0;
      const canAfford = treasury === null || treasury >= inf.cost;
      const disabled = !prov || built || !canAfford;
      const statusText = built ? this._t("p16Built") : (this._fmtNum(inf.cost, 0) + " Cr · CD " + HEALTH_INFRA_COOLDOWN + "t");
      return '<div class="p16-card' + (built ? " built" : "") + '" data-p16-infra-card="' + inf.id + '">' +
        '<div class="p16-card-head"><strong>' + esc(this._t(inf.labelKey)) + '</strong><span class="p16-pill">' + esc(statusText) + "</span></div>" +
        '<div class="p16-card-desc">' + esc(this._t(inf.descKey)) + "</div>" +
        '<button type="button" class="p16-act-btn" data-p16-build="' + inf.id + '"' + (disabled ? " disabled" : "") + ">" +
        esc(built ? this._t("p16Built") : this._t("p16BuildBtn")) + "</button></div>";
    }).join("");

    // Target province selector for Campaigns (-1 = National)
    const campTargetOpts = '<option value="-1"' + (this.targetProvId === -1 ? " selected" : "") + ">" + esc(this._t("p16NationalScope")) + "</option>" +
      [...(ownProvs.length ? ownProvs : p16.provinces)].slice(0, 60).map((p) =>
        '<option value="' + p.prov_id + '"' + (this.targetProvId === p.prov_id ? " selected" : "") + ">P" + p.prov_id +
        " (" + esc(this._fmtPct(p.epidemic_risk, 0)) + ")</option>"
      ).join("");

    const capReached = p16.active_campaigns.length >= HEALTH_CAMPAIGN_CAP;
    const campCards = HEALTH_CAMPAIGNS.map((cp) => {
      const canAfford = treasury === null || treasury >= cp.cost;
      const disabled = capReached || !canAfford;
      return '<div class="p16-card" data-p16-camp-card="' + cp.id + '">' +
        '<div class="p16-card-head"><strong>' + esc(this._t(cp.labelKey)) + '</strong><span class="p16-pill">' + esc(this._fmtNum(cp.cost, 0) + " Cr · " + cp.duration + "t") + "</span></div>" +
        '<div class="p16-card-desc">' + esc(this._t(cp.descKey)) + "</div>" +
        '<button type="button" class="p16-act-btn" data-p16-camp="' + cp.id + '"' + (disabled ? " disabled" : "") + ">" +
        esc(this._t("p16LaunchCampBtn")) + "</button></div>";
    }).join("");

    const activeCampRows = p16.active_campaigns.length
      ? p16.active_campaigns.map((c) => {
          const scope = c.target_prov_id >= 0 ? ("P" + c.target_prov_id) : this._t("p16NationalScope");
          return '<div class="p16-row"><strong>' + esc(this._campaignLabel(c.kind)) + "</strong>" +
            '<span>' + esc(this._nationName(c.nation_id)) + " · " + esc(scope) + "</span>" +
            '<span class="p16-pill">' + esc(this._fmtPct(c.progress, 0) + " · " + c.ticks_remaining + "t · " + this._fmtPct(c.effectiveness, 0)) + "</span></div>";
        }).join("")
      : '<div class="p16-empty">' + esc(this._t("p16NoCampaigns")) + "</div>";

    // 4x4 Health Policy Matrix
    const policies = Array.isArray(nat.policies) ? nat.policies : [1, 1, 1, 1];
    const polRows = HEALTH_POLICY_SLOTS.map((ps) => {
      const curMode = policies[ps.slot] ?? 1;
      const btns = ps.modes.map((mk, mIdx) =>
        '<button type="button" class="p16-pol-btn' + (curMode === mIdx ? " active" : "") + '" data-p16-pol-slot="' + ps.slot + '" data-p16-pol-mode="' + mIdx + '">' +
        esc(this._t(mk)) + "</button>"
      ).join("");
      return '<div class="p16-pol-row"><div class="p16-pol-title">' + esc(this._t(ps.titleKey)) + '</div><div class="p16-pol-btns">' + btns + "</div></div>";
    }).join("");

    // Active Outbreaks
    const outbreakRows = p16.active_outbreaks.length
      ? p16.active_outbreaks.slice(0, 12).map((o) =>
          '<div class="p16-row p16-outbreak"><strong>' + esc(this._outbreakLabel(o.kind)) + " · P" + o.prov_id + "</strong>" +
          '<span>' + esc(this._nationName(o.nation_id)) + "</span>" +
          '<span class="p16-pill danger">' + esc(this._fmtPct(o.severity, 0) + " · " + o.ticks_remaining + "t") + "</span></div>"
        ).join("")
      : '<div class="p16-empty">' + esc(this._t("p16NoOutbreaks")) + "</div>";

    // Health Events Log
    const eventRows = p16.health_events.length
      ? [...p16.health_events].reverse().slice(0, 10).map((ev) =>
          '<div class="p16-ev"><span class="p16-ev-tick">T' + ev.tick + '</span><span class="p16-ev-text">' + esc(ev.label || ev.kind) + "</span></div>"
        ).join("")
      : '<div class="p16-empty">' + esc(this._t("p16NoEvents")) + "</div>";

    const fbHtml = this.feedback
      ? '<div class="p16-feedback ' + (this.feedbackTone === "err" ? "err" : "ok") + '" data-p16-feedback>' + esc(this.feedback) + "</div>"
      : "";

    pane.innerHTML =
      '<div class="p16-panel" data-phase16-panel="1">' +
        '<div class="p16-head">' +
          '<div class="p16-title-wrap"><h3>' + esc(this._t("p16Title")) + '</h3><span class="p16-sub">' + esc(this._t("p16Subtitle")) + "</span></div>" +
          '<select id="p16NationSel" class="p16-select" aria-label="' + esc(this._t("p16NationLabel")) + '">' + natOpts + "</select>" +
        "</div>" +
        fbHtml +
        '<div class="p16-sec-title">' + esc(this._t("p16SecGlobal")) + "</div>" +
        '<div class="p16-kpi-grid">' + globalKpis + "</div>" +
        '<div class="p16-sec-title">' + esc(this._t("p16SecNation")) + (treasury !== null ? (" · " + esc(this._fmtNum(treasury, 0)) + " Cr") : "") + "</div>" +
        '<div class="p16-kpi-grid">' + natKpis + "</div>" +
        '<div class="p16-ov-bar">' + ovBtns +
          '<label class="p16-layer-chk"><input type="checkbox" id="p16LayerToggle"' + (layerVisible ? " checked" : "") + "> " + esc(this._t("p16LayerLabel")) + "</label>" +
        "</div>" +
        '<div class="p16-sec-title">' + esc(this._t("p16SecInfra")) + "</div>" +
        '<div class="p16-prov-bar">' +
          '<select id="p16ProvSel" class="p16-select" aria-label="' + esc(this._t("p16ProvLabel")) + '">' + provOpts + "</select>" +
          '<span class="p16-pill">Mask 0b' + mask.toString(2).padStart(4, "0") + "</span>" +
        "</div>" +
        '<div class="p16-kpi-grid">' + provKpis + "</div>" +
        '<div class="p16-card-grid">' + infraCards + "</div>" +
        '<div class="p16-sec-title">' + esc(this._t("p16SecCampaigns")) + " (" + p16.active_campaigns.length + "/" + HEALTH_CAMPAIGN_CAP + ", CD " + HEALTH_CAMPAIGN_COOLDOWN + "t)</div>" +
        '<div class="p16-prov-bar"><label for="p16CampTargetSel">' + esc(this._t("p16CampTargetLabel")) + '</label><select id="p16CampTargetSel" class="p16-select">' + campTargetOpts + "</select></div>" +
        '<div class="p16-card-grid">' + campCards + "</div>" +
        '<div class="p16-list">' + activeCampRows + "</div>" +
        '<div class="p16-sec-title">' + esc(this._t("p16SecPolicy")) + "</div>" +
        '<div class="p16-pol-grid">' + polRows + "</div>" +
        '<div class="p16-sec-title">' + esc(this._t("p16SecOutbreaks")) + " (" + p16.active_outbreaks.length + ")</div>" +
        '<div class="p16-list">' + outbreakRows + "</div>" +
        '<div class="p16-sec-title">' + esc(this._t("p16SecEvents")) + "</div>" +
        '<div class="p16-list">' + eventRows + "</div>" +
      "</div>";

    // Wire event listeners
    pane.querySelector("#p16NationSel")?.addEventListener("change", (e) => {
      this.nationId = Number(e.target.value) || 0;
      this.selectedProv = null;
      this.targetProvId = -1;
      this.render();
    });
    pane.querySelector("#p16ProvSel")?.addEventListener("change", (e) => {
      this.selectProvince(Number(e.target.value), true);
    });
    pane.querySelector("#p16CampTargetSel")?.addEventListener("change", (e) => {
      this.targetProvId = Number(e.target.value);
    });
    pane.querySelector("#p16LayerToggle")?.addEventListener("change", (e) => {
      const v = Boolean(e.target.checked);
      this.ui.viewport?.setHealthLayerVisible?.(v);
      const gfxChk = document.getElementById("gfxHealthChk");
      if (gfxChk) gfxChk.checked = v;
    });
    pane.querySelectorAll("[data-p16-ov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ov = btn.dataset.p16Ov;
        if (typeof this.ui.setOverlay === "function") this.ui.setOverlay(ov);
        this.render();
      });
    });
    pane.querySelectorAll("[data-p16-build]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (provId !== null) this.buildHealthInfra(provId, Number(btn.dataset.p16Build));
      });
    });
    pane.querySelectorAll("[data-p16-camp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.launchHealthCampaign(Number(btn.dataset.p16Camp), this.targetProvId);
      });
    });
    pane.querySelectorAll("[data-p16-pol-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.applyHealthPolicy(Number(btn.dataset.p16PolSlot), Number(btn.dataset.p16PolMode));
      });
    });
  }
}
