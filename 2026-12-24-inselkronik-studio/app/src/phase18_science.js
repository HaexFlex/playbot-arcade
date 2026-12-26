// phase18_science.js — Phase 18 (v18.0): Bildung, Wissenschaft, Universitaeten & Raumfahrt (0 Eszett)
import { PHASE18_I18N } from "./phase18_i18n.js";

export const SCIENCE_INFRA_COOLDOWN = 4;
export const SCIENCE_MISSION_COOLDOWN = 5;
export const SCIENCE_MISSION_CAP = 6;
export const SCIENCE_BREAKTHROUGH_CAP = 4;

export const SCIENCE_INFRA = [
  { id: 0, code: "school_campus", bit: 1, cost: 110, labelKey: "p18Infra0", descKey: "p18Infra0Desc" },
  { id: 1, code: "university", bit: 2, cost: 170, labelKey: "p18Infra1", descKey: "p18Infra1Desc" },
  { id: 2, code: "research_lab", bit: 4, cost: 210, labelKey: "p18Infra2", descKey: "p18Infra2Desc" },
  { id: 3, code: "spaceport", bit: 8, cost: 280, labelKey: "p18Infra3", descKey: "p18Infra3Desc" },
];

export const SCIENCE_MISSIONS = [
  { id: 0, code: "literacy_campaign", cost: 110, duration: 8, labelKey: "p18Mission0", descKey: "p18Mission0Desc" },
  { id: 1, code: "open_science_grant", cost: 150, duration: 10, labelKey: "p18Mission1", descKey: "p18Mission1Desc" },
  { id: 2, code: "orbital_satellite", cost: 220, duration: 10, labelKey: "p18Mission2", descKey: "p18Mission2Desc" },
  { id: 3, code: "deep_space_probe", cost: 300, duration: 12, labelKey: "p18Mission3", descKey: "p18Mission3Desc" },
];

export const SCIENCE_POLICY_SLOTS = [
  { slot: 0, code: "curriculum_focus", titleKey: "p18PolSlot0", modes: ["p18Pol0M0", "p18Pol0M1", "p18Pol0M2", "p18Pol0M3"] },
  { slot: 1, code: "university_funding", titleKey: "p18PolSlot1", modes: ["p18Pol1M0", "p18Pol1M1", "p18Pol1M2", "p18Pol1M3"] },
  { slot: 2, code: "ip_regime", titleKey: "p18PolSlot2", modes: ["p18Pol2M0", "p18Pol2M1", "p18Pol2M2", "p18Pol2M3"] },
  { slot: 3, code: "space_doctrine", titleKey: "p18PolSlot3", modes: ["p18Pol3M0", "p18Pol3M1", "p18Pol3M2", "p18Pol3M3"] },
];

export const PHASE18_OVERLAY_BUTTONS = ["human_capital", "research_output", "orbital_coverage"];

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export class Phase18Science {
  constructor(ui, i18nSource = PHASE18_I18N) {
    this.ui = ui;
    this.i18n = i18nSource || PHASE18_I18N;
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
    let f = new Intl.NumberFormat(loc, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);
    if (lang !== "en") f = f.replace(/\./g, ",").replace(/-/g, "\u2212");
    else f = f.replace(/-/g, "\u2212");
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
    if (nid < 0) return this._t("p18NationalScope");
    const entry = this._findNationEntry(nid);
    return entry?.name || ("N" + (nid + 1));
  }

  _nationTreasury(id) {
    const entry = this._findNationEntry(id);
    return entry && Number.isFinite(Number(entry.treasury)) ? Number(entry.treasury) : null;
  }

  _missionLabel(kind) {
    const found = SCIENCE_MISSIONS.find((m) => m.code === kind || m.id === Number(kind));
    return found ? this._t(found.labelKey) : String(kind || "");
  }

  mountTab(doc = globalThis.document) {
    if (!doc) return;
    const tabs = doc.querySelector(".inspector-tabs");
    const body = doc.querySelector(".inspector-body");
    if (tabs && !doc.querySelector('[data-itab="science"]')) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "itab";
      btn.dataset.itab = "science";
      btn.dataset.i18n = "tabScience";
      btn.textContent = this._t("tabScience");
      btn.addEventListener("click", () => (this.ui.selectInspectorTab || this.ui.setInspectorTab)?.call(this.ui, "science"));
      tabs.appendChild(btn);
    }
    if (body && !doc.getElementById("pane-science")) {
      const pane = doc.createElement("div");
      pane.id = "pane-science";
      pane.className = "itab-pane";
      body.appendChild(pane);
    }
    if (this.ui.activeInspectorTab === "science" && !this.ui.compareOpen) {
      doc.querySelectorAll("[data-itab]").forEach((b) => b.classList.toggle("active", b.dataset.itab === "science"));
      doc.querySelectorAll(".itab-pane").forEach((pn) => pn.classList.toggle("active", pn.id === "pane-science"));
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

  buildScienceInfra(provId, kind, doc = globalThis.document) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.buildScienceInfra !== "function") return null;
    const pid = Number(provId);
    const infra = SCIENCE_INFRA[kind];
    const res = sim.buildScienceInfra(pid, kind);
    if (res && res.ok) {
      this._playClick();
      this.ui.triggerPhase18Sfx?.(kind === 3 ? "rocket_launch" : "research_breakthrough", 0.55);
      this.setFeedback(this._t("p18InfraBuilt", { name: infra ? this._t(infra.labelKey) : kind, prov: pid }), "ok");
      this._afterAction(doc);
    } else {
      const code = res ? res.code : -1;
      const msgKey = code === -4 ? "p18ErrBudgetOrMask" : "p18ErrGeneric";
      this.setFeedback(this._t(msgKey, { code }), "err");
      this.render(doc);
    }
    return res;
  }

  launchScienceMission(kind, targetProvId = this.targetProvId, doc = globalThis.document) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.launchScienceMission !== "function") return null;
    const m = SCIENCE_MISSIONS[kind];
    const tpid = Number.isInteger(Number(targetProvId)) ? Number(targetProvId) : -1;
    const res = sim.launchScienceMission(this.nationId, kind, tpid);
    if (res && res.ok) {
      this._playClick();
      this.ui.triggerPhase18Sfx?.(kind >= 2 ? "rocket_launch" : "research_breakthrough", 0.72);
      const scope = tpid >= 0 ? ("P" + tpid) : this._t("p18NationalScope");
      this.setFeedback(this._t("p18MissionLaunched", { name: m ? this._t(m.labelKey) : kind, scope }), "ok");
      this._afterAction(doc);
    } else {
      const code = res ? res.code : -1;
      const msgKey = code === -4 ? "p18ErrMissionBlocked" : "p18ErrGeneric";
      this.setFeedback(this._t(msgKey, { code }), "err");
      this.render(doc);
    }
    return res;
  }

  applySciencePolicy(slot, mode, doc = globalThis.document) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.setSciencePolicy !== "function") return null;
    const res = sim.setSciencePolicy(this.nationId, slot, mode);
    if (res && res.ok) {
      this._playClick();
      this.ui.triggerPhase18Sfx?.("research_breakthrough", 0.45);
      const sDef = SCIENCE_POLICY_SLOTS[slot];
      const sName = sDef ? this._t(sDef.titleKey) : ("Slot " + slot);
      const mName = sDef ? this._t(sDef.modes[mode]) : String(mode);
      this.setFeedback(this._t("p18PolChanged", { slot: sName, mode: mName }), "ok");
      this._afterAction(doc);
    } else {
      const code = res ? res.code : -1;
      this.setFeedback(this._t("p18ErrGeneric", { code }), "err");
      this.render(doc);
    }
    return res;
  }

  _resolveProvince(p18) {
    const own = p18.provinces.filter((p) => p.nation_id === this.nationId);
    const pool = own.length ? own : p18.provinces;
    if (!pool.length) return null;
    if (this.selectedProv !== null && pool.some((p) => p.prov_id === this.selectedProv)) return this.selectedProv;
    const sel = this.ui.selectedProvince;
    if (Number.isInteger(sel) && pool.some((p) => p.prov_id === sel)) {
      this.selectedProv = sel;
      return sel;
    }
    const top = [...pool].sort((a, b) => (b.research_output + b.human_capital) - (a.research_output + a.human_capital) || a.prov_id - b.prov_id)[0];
    this.selectedProv = top.prov_id;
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
    const pane = doc.getElementById("pane-science");
    if (!pane) return;
    const sim = this.ui.sim;
    const p18 = sim && typeof sim.getPhase18 === "function" ? sim.getPhase18() : null;
    if (!p18 || !p18.has_phase18 || !p18.nations.length) {
      pane.innerHTML = '<div class="p17-panel"><p class="p17-empty">' + esc(this._t("p18Unavailable")) + "</p></div>";
      return;
    }

    if (!p18.nations.some((n) => n.nation_id === this.nationId)) this.nationId = p18.nations[0].nation_id;
    const nat = p18.nations.find((n) => n.nation_id === this.nationId) || p18.nations[0];
    const provId = this._resolveProvince(p18);
    const prov = p18.provinces.find((p) => p.prov_id === provId) || null;
    const ownProvs = p18.provinces.filter((p) => p.nation_id === this.nationId);
    const treasury = this._nationTreasury(this.nationId);
    const s = p18.summary;
    const activeOv = this.ui.viewport?.overlay || "";
    const layerVisible = this.ui.viewport?.isScienceLayerVisible ? this.ui.viewport.isScienceLayerVisible() : true;

    const badge = (label, val, cls = "", dataKpi = "") =>
      '<div class="p17-kpi ' + cls + '"' + (dataKpi ? ' data-p18-kpi="' + dataKpi + '"' : "") + '><span>' + esc(label) + "</span><b>" + esc(val) + "</b></div>";

    const natOpts = p18.nations.map((n) =>
      '<option value="' + n.nation_id + '"' + (n.nation_id === this.nationId ? " selected" : "") + ">" +
      esc(this._nationName(n.nation_id)) + " (" + esc(this._fmtPct(n.avg_human_capital, 0)) + ")</option>"
    ).join("");

    const globalKpis = [
      badge(this._t("p18KpiHumanCapital"), this._fmtPct(s.avg_human_capital, 1), s.avg_human_capital < 0.4 ? "warn" : "", "humanCapital"),
      badge(this._t("p18KpiLiteracy"), this._fmtPct(s.avg_literacy_rate, 1), "", "literacy"),
      badge(this._t("p18KpiResearch"), this._fmtPct(s.avg_research_output, 1), "", "research"),
      badge(this._t("p18KpiOrbital"), this._fmtPct(s.avg_orbital_coverage, 1), "", "orbital"),
      badge(this._t("p18KpiBrainDrain"), this._fmtPct(s.avg_brain_drain, 1), s.avg_brain_drain > 0.35 ? "danger" : "", "brainDrain"),
      badge(this._t("p18KpiTechMult"), this._fmtNum(s.tech_multiplier, 2) + "x", "", "techMult"),
      badge(this._t("p18KpiSatellites"), String(s.orbital_satellites_total), "", "satellites"),
      badge(this._t("p18KpiMissions"), s.active_missions_count + " / " + SCIENCE_MISSION_CAP, "", "missions"),
    ].join("");

    const natKpis = [
      badge(this._t("p18KpiNatHumanCapital"), this._fmtPct(nat.avg_human_capital, 1), "", "natHumanCapital"),
      badge(this._t("p18KpiNatResearch"), this._fmtPct(nat.avg_research_output, 1), "", "natResearch"),
      badge(this._t("p18KpiNatOrbital"), this._fmtPct(nat.avg_orbital_coverage, 1), "", "natOrbital"),
      badge(this._t("p18KpiNatBrainDrain"), this._fmtPct(nat.avg_brain_drain, 1), nat.avg_brain_drain > 0.35 ? "danger" : "", "natBrainDrain"),
    ].join("");

    const ovLabels = { human_capital: "layer_human_capital", research_output: "layer_research_output", orbital_coverage: "layer_orbital_coverage" };
    const ovBtns = PHASE18_OVERLAY_BUTTONS.map((ov) =>
      '<button type="button" class="p17-ov-btn' + (activeOv === ov ? " active" : "") + '" data-p18-ov="' + ov + '">' + esc(this._t(ovLabels[ov])) + "</button>"
    ).join("");

    const provPool = ownProvs.length ? ownProvs : p18.provinces;
    const provOpts = provPool.map((p) =>
      '<option value="' + p.prov_id + '"' + (p.prov_id === provId ? " selected" : "") + ">P" + p.prov_id +
      " · " + esc(this._t("p18ResearchShort")) + " " + esc(this._fmtPct(p.research_output, 0)) + "</option>"
    ).join("");

    const mask = prov ? (Number(prov.science_infra_mask) || 0) : 0;
    const provKpis = prov ? [
      badge(this._t("p18KpiHumanCapital"), this._fmtPct(prov.human_capital, 1)),
      badge(this._t("p18KpiLiteracy"), this._fmtPct(prov.literacy_rate, 1)),
      badge(this._t("p18KpiResearch"), this._fmtPct(prov.research_output, 1)),
      badge(this._t("p18KpiOrbital"), this._fmtPct(prov.orbital_coverage, 1)),
    ].join("") : "";

    const infraCards = SCIENCE_INFRA.map((inf) => {
      const built = (mask & inf.bit) !== 0;
      return '<div class="p17-card' + (built ? " built" : "") + '">' +
        '<div class="p17-card-head"><strong>' + esc(this._t(inf.labelKey)) + '</strong><span class="p17-pill">' +
        (built ? esc(this._t("p18Built")) : (inf.cost + " Cr")) + "</span></div>" +
        '<p class="p17-card-desc">' + esc(this._t(inf.descKey)) + "</p>" +
        '<button type="button" class="p17-btn" data-p18-build="' + inf.id + '"' + (built ? " disabled" : "") + ">" +
        esc(built ? this._t("p18Built") : this._t("p18BuildBtn")) + "</button></div>";
    }).join("");

    const targetOpts = '<option value="-1"' + (this.targetProvId === -1 ? " selected" : "") + ">" + esc(this._t("p18NationalScope")) + "</option>" +
      provPool.map((p) =>
        '<option value="' + p.prov_id + '"' + (this.targetProvId === p.prov_id ? " selected" : "") + ">P" + p.prov_id + "</option>"
      ).join("");

    const missionCards = SCIENCE_MISSIONS.map((m) =>
      '<div class="p17-card">' +
        '<div class="p17-card-head"><strong>' + esc(this._t(m.labelKey)) + '</strong><span class="p17-pill">' + m.cost + " Cr · " + m.duration + "t</span></div>" +
        '<p class="p17-card-desc">' + esc(this._t(m.descKey)) + "</p>" +
        '<button type="button" class="p17-btn" data-p18-mission="' + m.id + '">' + esc(this._t("p18LaunchMissionBtn")) + "</button></div>"
    ).join("");

    const activeMissionRows = p18.active_missions.length
      ? p18.active_missions.map((m) => {
          const scope = m.target_prov_id >= 0 ? ("P" + m.target_prov_id) : this._t("p18NationalScope");
          return '<div class="p17-row"><strong>' + esc(this._missionLabel(m.kind)) + "</strong>" +
            '<span>' + esc(this._nationName(m.nation_id)) + " · " + esc(scope) + "</span>" +
            '<span class="p17-pill">' + esc(this._fmtPct(m.progress, 0) + " · " + m.ticks_remaining + "t") + "</span></div>";
        }).join("")
      : '<div class="p17-empty">' + esc(this._t("p18NoMissions")) + "</div>";

    const policies = Array.isArray(nat.policies) ? nat.policies : (Array.isArray(p18.policies) ? p18.policies : [1, 1, 1, 1]);
    const polRows = SCIENCE_POLICY_SLOTS.map((ps) => {
      const curMode = policies[ps.slot] ?? 1;
      const btns = ps.modes.map((mk, mIdx) =>
        '<button type="button" class="p17-pol-btn' + (curMode === mIdx ? " active" : "") + '" data-p18-pol-slot="' + ps.slot + '" data-p18-pol-mode="' + mIdx + '">' +
        esc(this._t(mk)) + "</button>"
      ).join("");
      return '<div class="p17-pol-row"><div class="p17-pol-title">' + esc(this._t(ps.titleKey)) + '</div><div class="p17-pol-btns">' + btns + "</div></div>";
    }).join("");

    const btRows = p18.active_breakthroughs.length
      ? p18.active_breakthroughs.slice(0, SCIENCE_BREAKTHROUGH_CAP).map((bt) => {
          const isDrain = bt.kind === "brain_drain_crisis";
          return '<div class="p17-row' + (isDrain ? " p17-scandal" : "") + '"><strong>' +
            esc(bt.label || this._t(isDrain ? "p18BrainDrainLabel" : "p18BreakthroughDefault")) + " · P" + bt.prov_id + "</strong>" +
            '<span>' + esc(this._nationName(bt.nation_id)) + "</span>" +
            '<span class="p17-pill' + (isDrain ? " danger" : "") + '">' + esc(this._fmtPct(bt.intensity, 0) + " · " + bt.ticks_remaining + "t") + "</span></div>";
        }).join("")
      : '<div class="p17-empty">' + esc(this._t("p18NoBreakthroughs")) + "</div>";

    const eventRows = p18.science_events.length
      ? [...p18.science_events].reverse().slice(0, 10).map((ev) =>
          '<div class="p17-ev"><span class="p17-ev-tick">T' + ev.tick + '</span><span class="p17-ev-text">' + esc(ev.label || ev.kind) + "</span></div>"
        ).join("")
      : '<div class="p17-empty">' + esc(this._t("p18NoEvents")) + "</div>";

    const fbHtml = this.feedback
      ? '<div class="p17-feedback ' + (this.feedbackTone === "err" ? "err" : "ok") + '" data-p18-feedback>' + esc(this.feedback) + "</div>"
      : "";

    pane.innerHTML =
      '<div class="p17-panel" data-phase18-panel="1">' +
        '<div class="p17-head">' +
          '<div class="p17-title-wrap"><h3>' + esc(this._t("p18Title")) + '</h3><span class="p17-sub">' + esc(this._t("p18Subtitle")) + "</span></div>" +
          '<select id="p18NationSel" class="p17-select" aria-label="' + esc(this._t("p18NationLabel")) + '">' + natOpts + "</select>" +
        "</div>" +
        fbHtml +
        '<div class="p17-sec-title">' + esc(this._t("p18SecGlobal")) + "</div>" +
        '<div class="p17-kpi-grid">' + globalKpis + "</div>" +
        '<div class="p17-sec-title">' + esc(this._t("p18SecNation")) + (treasury !== null ? (" · " + esc(this._fmtNum(treasury, 0)) + " Cr") : "") + "</div>" +
        '<div class="p17-kpi-grid">' + natKpis + "</div>" +
        '<div class="p17-ov-bar">' + ovBtns +
          '<label class="p17-layer-chk"><input type="checkbox" id="p18LayerToggle"' + (layerVisible ? " checked" : "") + "> " + esc(this._t("p18LayerLabel")) + "</label>" +
        "</div>" +
        '<div class="p17-sec-title">' + esc(this._t("p18SecInfra")) + "</div>" +
        '<div class="p17-prov-bar">' +
          '<select id="p18ProvSel" class="p17-select" aria-label="' + esc(this._t("p18ProvLabel")) + '">' + provOpts + "</select>" +
          '<span class="p17-pill">Mask 0b' + mask.toString(2).padStart(4, "0") + "</span>" +
        "</div>" +
        '<div class="p17-kpi-grid">' + provKpis + "</div>" +
        '<div class="p17-card-grid">' + infraCards + "</div>" +
        '<div class="p17-sec-title">' + esc(this._t("p18SecMissions")) + " (" + p18.active_missions.length + "/" + SCIENCE_MISSION_CAP + ", CD " + SCIENCE_MISSION_COOLDOWN + "t)</div>" +
        '<div class="p17-prov-bar"><label for="p18MissionTargetSel">' + esc(this._t("p18MissionTargetLabel")) + '</label><select id="p18MissionTargetSel" class="p17-select">' + targetOpts + "</select></div>" +
        '<div class="p17-card-grid">' + missionCards + "</div>" +
        '<div class="p17-list">' + activeMissionRows + "</div>" +
        '<div class="p17-sec-title">' + esc(this._t("p18SecPolicy")) + "</div>" +
        '<div class="p17-pol-grid">' + polRows + "</div>" +
        '<div class="p17-sec-title">' + esc(this._t("p18SecBreakthroughs")) + " (" + p18.active_breakthroughs.length + "/" + SCIENCE_BREAKTHROUGH_CAP + ")</div>" +
        '<div class="p17-list">' + btRows + "</div>" +
        '<div class="p17-sec-title">' + esc(this._t("p18SecEvents")) + "</div>" +
        '<div class="p17-list">' + eventRows + "</div>" +
      "</div>";

    if (typeof pane.querySelector !== "function") return;
    pane.querySelector("#p18NationSel")?.addEventListener("change", (e) => {
      this.nationId = Number(e.target.value) || 0;
      this.selectedProv = null;
      this.targetProvId = -1;
      this.render(doc);
    });
    pane.querySelector("#p18ProvSel")?.addEventListener("change", (e) => {
      this.selectProvince(Number(e.target.value), true, doc);
    });
    pane.querySelector("#p18MissionTargetSel")?.addEventListener("change", (e) => {
      this.targetProvId = Number(e.target.value);
    });
    pane.querySelector("#p18LayerToggle")?.addEventListener("change", (e) => {
      const v = Boolean(e.target.checked);
      this.ui.viewport?.setScienceLayerVisible?.(v);
      const gfxChk = doc.getElementById("gfxScienceChk");
      if (gfxChk) gfxChk.checked = v;
    });
    pane.querySelectorAll("[data-p18-ov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ov = btn.dataset.p18Ov;
        if (typeof this.ui.setOverlay === "function") this.ui.setOverlay(ov);
        this.render(doc);
      });
    });
    pane.querySelectorAll("[data-p18-build]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (provId !== null) this.buildScienceInfra(provId, Number(btn.dataset.p18Build), doc);
      });
    });
    pane.querySelectorAll("[data-p18-mission]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.launchScienceMission(Number(btn.dataset.p18Mission), this.targetProvId, doc);
      });
    });
    pane.querySelectorAll("[data-p18-pol-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.applySciencePolicy(Number(btn.dataset.p18PolSlot), Number(btn.dataset.p18PolMode), doc);
      });
    });
  }
}
