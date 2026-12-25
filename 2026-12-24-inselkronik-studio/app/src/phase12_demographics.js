// phase12_demographics.js — Inselkronik Studio v12.0 (Chunk 115)
// Cockpit fuer Phase 12: Demografie-KPIs, 5 soziale Klassen, 4x4 Sozialpolitik, Stadtprojekt-Manager,
// Migrationsstrom-Tafel, Overlays 23-25 und 3D-Layer «Demografie». 0 Eszett, zweisprachig (de-CH & EN).

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(Number(v)) ? Number(v) : 0));

export const SOCIAL_POLICY_COST = 150;
export const SOCIAL_POLICY_COOLDOWN = 8;
export const URBAN_PROJECT_COOLDOWN = 10;

export const SOCIAL_POLICY_SLOTS = [
  { slot: 0, key: "p12SlotLabor", modes: ["p12Labor0", "p12Labor1", "p12Labor2", "p12Labor3"] },
  { slot: 1, key: "p12SlotWelfare", modes: ["p12Welfare0", "p12Welfare1", "p12Welfare2", "p12Welfare3"] },
  { slot: 2, key: "p12SlotMigration", modes: ["p12MigPol0", "p12MigPol1", "p12MigPol2", "p12MigPol3"] },
  { slot: 3, key: "p12SlotUrban", modes: ["p12UrbanPol0", "p12UrbanPol1", "p12UrbanPol2", "p12UrbanPol3"] },
];

export const SOCIAL_CLASSES = [
  { key: "peasants", label: "p12ClassPeasants" },
  { key: "artisans", label: "p12ClassArtisans" },
  { key: "workers", label: "p12ClassWorkers" },
  { key: "merchants", label: "p12ClassMerchants" },
  { key: "elites", label: "p12ClassElites" },
];

export const URBAN_PROJECTS = [
  { kind: 0, cost: 180, key: "p12ProjHousing", tip: "p12ProjHousingTip" },
  { kind: 1, cost: 220, key: "p12ProjSanitation", tip: "p12ProjSanitationTip" },
  { kind: 2, cost: 260, key: "p12ProjSchool", tip: "p12ProjSchoolTip" },
];

export const PHASE12_OVERLAY_BUTTONS = ["urbanization", "social_unrest", "migration"];

export class Phase12Demographics {
  constructor(ui) {
    this.ui = ui;
    this.nationId = 0;
    this.selectedProv = null;
    this.feedback = "";
    this.feedbackTone = "";
  }

  /** ui.t(key) liefert den Rohtext; alle {placeholder}-Token werden hier ersetzt. */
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
    return n?.name || this._t("p12NationFallback", { id });
  }

  _nationTreasury(id) {
    const n = this._findNationEntry(id);
    return Number(n?.treasury) || 0;
  }

  _nationPopulation(id) {
    const snap = this.ui.sim?.snapshot;
    const provs = Array.isArray(snap?.provinces) ? snap.provinces : [];
    let sum = 0;
    for (const p of provs) if (p && Number(p.owner) === Number(id)) sum += Number(p.pop) || 0;
    return sum;
  }

  /** Fuegt den Inspektor-Tab «Gesellschaft» (#pane-society) dynamisch ein. */
  mountTab() {
    const tabs = document.querySelector(".inspector-tabs");
    const body = document.querySelector(".inspector-body");
    if (tabs && !document.querySelector('[data-itab="society"]')) {
      const btn = document.createElement("button");
      btn.className = "itab";
      btn.dataset.itab = "society";
      btn.dataset.tab = "society";
      btn.dataset.i18n = "tabSociety";
      btn.textContent = this._t("tabSociety");
      tabs.appendChild(btn);
      btn.addEventListener("click", () => this.ui.selectInspectorTab("society"));
    }
    if (body && !document.getElementById("pane-society")) {
      const pane = document.createElement("div");
      pane.id = "pane-society";
      pane.className = "itab-pane";
      body.appendChild(pane);
    }
    // Reload-Persistenz: falls der Tab bereits als aktiv vermerkt ist, jetzt sichtbar schalten.
    if (this.ui.activeInspectorTab === "society" && !this.ui.compareOpen) {
      document.querySelectorAll("[data-itab]").forEach((b) => b.classList.toggle("active", b.dataset.itab === "society"));
      document.querySelectorAll(".itab-pane").forEach((pn) => pn.classList.toggle("active", pn.id === "pane-society"));
      this.render();
    }
  }

  setFeedback(msg, tone = "ok") {
    this.feedback = String(msg || "");
    this.feedbackTone = tone;
  }

  applySocialPolicy(slot, mode) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.setSocialPolicy !== "function") return null;
    const res = sim.setSocialPolicy(this.nationId, slot, mode);
    if (res.ok) {
      const s = SOCIAL_POLICY_SLOTS[slot];
      this.setFeedback(this._t("p12PolicyOk", { slot: this._t(s?.key || "p12PolicyHeader"), mode: this._t(s?.modes?.[mode] || "p12PolicyHeader") }), "ok");
      this.ui.viewport?.loadSnapshot(sim.snapshot);
      this.ui.updateLiveViews();
      if (this.ui.audio && typeof this.ui.audio.playSfx === "function") this.ui.audio.playSfx("click");
    } else if (res.code === -3) {
      this.setFeedback(this._t("p12PolicyErrTreasury", { cost: SOCIAL_POLICY_COST }), "warn");
    } else if (res.code === -4) {
      this.setFeedback(this._t("p12PolicyErrCooldown", { n: SOCIAL_POLICY_COOLDOWN }), "warn");
    } else if (res.code === -5) {
      this.setFeedback(this._t("p12PolicyErrUnchanged"), "muted");
    } else {
      this.setFeedback(this._t("p12PolicyErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  fundUrbanProject(provId, kind) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.fundUrbanProject !== "function") return null;
    const pid = Number(provId);
    const res = sim.fundUrbanProject(pid, kind);
    if (res.ok) {
      const proj = URBAN_PROJECTS[kind];
      this.setFeedback(this._t("p12ProjectOk", { project: this._t(proj?.key || "p12ProjectHeader"), prov: pid }), "ok");
      this.ui.viewport?.loadSnapshot(sim.snapshot);
      this.ui.updateLiveViews();
      if (this.ui.audio && typeof this.ui.audio.playSfx === "function") this.ui.audio.playSfx("click");
    } else if (res.code === -3) {
      this.setFeedback(this._t("p12ProjectErrTreasury", { cost: URBAN_PROJECTS[kind]?.cost ?? "" }), "warn");
    } else if (res.code === -4) {
      this.setFeedback(this._t("p12ProjectErrCooldown", { n: URBAN_PROJECT_COOLDOWN }), "warn");
    } else {
      this.setFeedback(this._t("p12ProjectErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  _resolveProvince(p12) {
    const vpSel = this.ui.viewport?.selectedProv;
    if (Number.isInteger(vpSel) && vpSel >= 0 && p12.provinces.some((p) => p.prov_id === vpSel)) {
      this.selectedProv = vpSel;
      return vpSel;
    }
    if (Number.isInteger(this.selectedProv) && p12.provinces.some((p) => p.prov_id === this.selectedProv)) return this.selectedProv;
    const own = p12.provinces.filter((p) => p.nation_id === this.nationId).sort((a, b) => b.city_tier - a.city_tier || b.urbanization_rate - a.urbanization_rate || a.prov_id - b.prov_id);
    this.selectedProv = own.length ? own[0].prov_id : (p12.provinces[0]?.prov_id ?? 0);
    return this.selectedProv;
  }

  selectProvince(pid, focus = true) {
    const id = Number(pid);
    if (!Number.isInteger(id) || id < 0) return;
    this.selectedProv = id;
    if (focus && typeof this.ui.focusProvince === "function") this.ui.focusProvince(id, { inspect: false });
    this.render();
  }

  render() {
    const pane = document.getElementById("pane-society");
    if (!pane) return;
    const sim = this.ui.sim;
    if (!sim || typeof sim.getPhase12 !== "function") {
      pane.innerHTML = '<div class="empty-hint">' + esc(this._t("p12Unavailable")) + "</div>";
      return;
    }
    const p12 = sim.getPhase12();
    if (!p12.nations.length) {
      pane.innerHTML = '<div class="empty-hint">' + esc(this._t("p12Unavailable")) + "</div>";
      return;
    }
    if (!p12.nations.some((n) => n.nation_id === this.nationId)) this.nationId = p12.nations[0].nation_id;
    const nat = p12.nations.find((n) => n.nation_id === this.nationId) || p12.nations[0];
    const g = p12.global;
    const treasury = this._nationTreasury(nat.nation_id);
    const worldPop = Number(sim.metrics?.world_pop) || 0;
    const natPop = this._nationPopulation(nat.nation_id);
    const gini = Number(sim.metrics?.gini) || 0;
    const curOv = this.ui.viewport?.overlay || "politics";
    const demoOn = this.ui.viewport?.isDemographicsVisible?.() !== false;

    const nationOpts = p12.nations.map((n) =>
      '<option value="' + n.nation_id + '"' + (n.nation_id === this.nationId ? " selected" : "") + ">" + esc(this._nationName(n.nation_id)) + "</option>"
    ).join("");

    const badge = (label, value, cls = "", kpiKey = "") => '<span class="p11-badge p12-badge' + (cls ? " " + cls : "") + '"' + (kpiKey ? ' data-p12-kpi="' + esc(kpiKey) + '"' : "") + ">" + esc(label) + ": <b>" + esc(value) + "</b></span>";

    // 1. Demografie-KPIs (global & national)
    const kpiHtml = [
      badge(this._t("p12KpiWorldPop"), this._fmtNum(worldPop, 0)),
      badge(this._t("p12KpiNationPop"), this._fmtNum(natPop, 0)),
      badge(this._t("p12KpiUrbanNation"), this._fmtPct(nat.urban_share)),
      badge(this._t("p12KpiUrbanGlobal"), this._fmtPct(g.avg_urbanization)),
      badge(this._t("p12KpiLifeNation"), this._fmtNum(nat.avg_life_expectancy, 1)),
      badge(this._t("p12KpiLifeGlobal"), this._fmtNum(g.avg_life_expectancy, 1)),
      badge(this._t("p12KpiGini"), this._fmtNum(gini, 3)),
      badge(this._t("p12KpiTension"), this._fmtPct(nat.social_tension), nat.social_tension >= 0.5 ? "warn" : ""),
      badge(this._t("p12KpiStrikes"), String(nat.active_strikes) + " / " + String(g.active_strikes), (nat.active_strikes > 0) ? "warn" : ""),
      badge(this._t("p12KpiMetros"), String(nat.metropolis_count) + " / " + String(g.total_metropolises)),
      badge(this._t("p12KpiNetMigration"), this._fmtNum(nat.net_migration, 1, true)),
      badge(this._t("p12KpiDiaspora"), this._fmtPct(nat.diaspora_share)),
      badge(this._t("p12KpiMigVolume"), this._fmtNum(g.total_migration_volume, 1)),
      badge(this._t("p12KpiTreasury"), this._fmtNum(treasury, 0), "", "treasury"),
    ].join("");

    // 2. 5-Klassen-Schichtung
    const classRows = SOCIAL_CLASSES.map((c) => {
      const cl = nat.classes?.[c.key] || { share: 0, satisfaction: 0, income: 0, clout: 0 };
      const sharePct = Math.round(clamp01(cl.share) * 100);
      const satPct = Math.round(clamp01(cl.satisfaction) * 100);
      return '<tr data-p12-class="' + c.key + '">' +
        '<td class="p12-cls-name">' + esc(this._t(c.label)) + "</td>" +
        '<td class="p12-cls-bar"><div class="p12-bar"><div class="p12-bar-fill share" style="width:' + sharePct + '%"></div></div><span>' + esc(this._fmtPct(cl.share, 1)) + "</span></td>" +
        '<td class="p12-cls-bar"><div class="p12-bar"><div class="p12-bar-fill sat' + (cl.satisfaction < 0.4 ? " low" : "") + '" style="width:' + satPct + '%"></div></div><span>' + esc(this._fmtPct(cl.satisfaction, 0)) + "</span></td>" +
        '<td class="p12-num">' + esc(this._fmtNum(cl.income, 2)) + "</td>" +
        '<td class="p12-num">' + esc(this._fmtPct(cl.clout, 1)) + "</td>" +
        "</tr>";
    }).join("");

    // 3. 4x4 Sozialpolitik
    const slotsHtml = SOCIAL_POLICY_SLOTS.map((s) => {
      const cur = nat.social_policies[s.slot] ?? 1;
      const btns = s.modes.map((mk, idx) =>
        '<button type="button" class="p11-mode p12-mode' + (idx === cur ? " current" : "") + '" data-p12-slot="' + s.slot + '" data-p12-mode="' + idx + '" aria-pressed="' + (idx === cur) + '">' +
        esc(this._t(mk)) + "</button>"
      ).join("");
      return '<div class="p11-slot p12-slot">' +
        '<div class="p11-slot-label"><span>' + esc(this._t(s.key)) + '</span><span class="p11-slot-cur">' + esc(this._t(s.modes[cur] || s.modes[1])) + "</span></div>" +
        '<div class="p11-modes">' + btns + "</div>" +
        "</div>";
    }).join("");

    // 4. Stadtprojekt-Manager
    const pid = this._resolveProvince(p12);
    const pd = (typeof sim.getProvinceDemographics === "function" ? sim.getProvinceDemographics(pid) : null) || p12.provinces.find((p) => p.prov_id === pid) || {};
    const tier = Math.max(0, Math.min(4, Math.round(Number(pd.urban_city_tier ?? pd.city_tier) || 0)));
    const cooldown = Number(pd.project_cooldown) || 0;
    const provOwner = Number(pd.nation_id);
    const provChoices = p12.provinces.filter((p) => p.nation_id === this.nationId)
      .sort((a, b) => b.city_tier - a.city_tier || b.urbanization_rate - a.urbanization_rate || a.prov_id - b.prov_id).slice(0, 40);
    if (!provChoices.some((p) => p.prov_id === pid)) {
      const cur = p12.provinces.find((p) => p.prov_id === pid);
      if (cur) provChoices.unshift(cur);
    }
    const provOpts = provChoices.map((p) =>
      '<option value="' + p.prov_id + '"' + (p.prov_id === pid ? " selected" : "") + ">#" + p.prov_id + " · " + esc(this._t("p12TierShort", { n: p.city_tier })) + "</option>"
    ).join("");
    const projBtns = URBAN_PROJECTS.map((pr) =>
      '<button type="button" class="btn sm p12-proj-btn" data-p12-project="' + pr.kind + '" title="' + esc(this._t(pr.tip)) + '"' + (cooldown > 0 ? " disabled" : "") + ">" +
      esc(this._t(pr.key)) + ' <span class="p12-cost">' + esc(this._t("p12Cost", { cost: pr.cost })) + "</span></button>"
    ).join("");
    const tierDots = [0, 1, 2, 3, 4].map((t) => '<span class="p12-tier-dot' + (t <= tier ? " on" : "") + '"></span>').join("");

    // 5. Migrationsstrom-Tafel
    const flows = [...p12.migration_flows].sort((a, b) => b.volume - a.volume || a.from_prov - b.from_prov).slice(0, 8);
    const kindKey = { economic: "p12KindEconomic", refugee: "p12KindRefugee", urban_pull: "p12KindUrbanPull" };
    const flowRows = flows.length ? flows.map((f) =>
      '<div class="p11-list-row p12-flow-row" data-p12-focus="' + f.to_prov + '" data-p12-kind="' + esc(f.kind) + '">' +
      '<span class="p11-row-main">#' + f.from_prov + " &rarr; #" + f.to_prov + "</span>" +
      '<span class="p12-kind ' + esc(f.kind) + '">' + esc(this._t(kindKey[f.kind] || "p12KindEconomic")) + "</span>" +
      (f.cross_border ? '<span class="p11-tag warn p12-cross">' + esc(this._t("p12CrossBorder")) + "</span>" : '<span class="p11-tag ok">' + esc(this._t("p12Domestic")) + "</span>") +
      '<span class="p11-row-val">' + esc(this._fmtNum(f.volume, 2)) + "</span>" +
      "</div>"
    ).join("") : '<div class="p11-note">' + esc(this._t("p12NoFlows")) + "</div>";

    const ovBtns = PHASE12_OVERLAY_BUTTONS.map((ov) =>
      '<button type="button" class="btn sm p11-ov-btn p12-ov-btn' + (curOv === ov ? " active" : "") + '" data-p12-overlay="' + ov + '">' + esc(this._t("layer_" + ov)) + "</button>"
    ).join("");

    const fbHtml = this.feedback
      ? '<div id="p12Feedback" class="p11-feedback p12-feedback ' + esc(this.feedbackTone || "ok") + '">' + esc(this.feedback) + "</div>"
      : '<div id="p12Feedback" class="p11-feedback p12-feedback" hidden></div>';

    pane.innerHTML =
      '<div class="p11-cockpit p12-cockpit" id="p12Cockpit">' +
        '<div class="section-head p11-sec-head">' +
          '<span>' + esc(this._t("p12Title")) + "</span>" +
          '<select id="p12NationSel" class="tb-select p11-sel" aria-label="' + esc(this._t("p12NationLabel")) + '">' + nationOpts + "</select>" +
        "</div>" +
        fbHtml +
        '<div class="p11-btn-row p12-btn-row">' + ovBtns +
          '<label class="p11-fx-toggle p12-layer-toggle"><input id="p12DemographicsChk" type="checkbox"' + (demoOn ? " checked" : "") + "><span>" + esc(this._t("p12LayerLabel")) + "</span></label>" +
        "</div>" +

        '<div class="card p11-card p12-card" id="p12KpiCard">' +
          '<div class="p11-card-head"><strong>' + esc(this._t("p12KpiHeader")) + "</strong>" +
            '<span class="p11-badge">' + esc(this._t("p12GlobalTension")) + ": <b>" + esc(this._fmtPct(g.avg_social_tension)) + "</b></span></div>" +
          '<div class="p11-badges">' + kpiHtml + "</div>" +
        "</div>" +

        '<div class="card p11-card p12-card" id="p12ClassCard">' +
          '<div class="p11-card-head"><strong>' + esc(this._t("p12ClassHeader")) + "</strong></div>" +
          '<table class="p12-class-table"><thead><tr>' +
            "<th>" + esc(this._t("p12ColClass")) + "</th><th>" + esc(this._t("p12ColShare")) + "</th><th>" + esc(this._t("p12ColSatisfaction")) + "</th>" +
            '<th class="p12-th-income">' + esc(this._t("p12ColIncome")) + '</th><th class="p12-th-clout">' + esc(this._t("p12ColClout")) + "</th>" +
          "</tr></thead><tbody>" + classRows + "</tbody></table>" +
        "</div>" +

        '<div class="card p11-card p12-card" id="p12PolicyCard">' +
          '<div class="p11-card-head"><strong>' + esc(this._t("p12PolicyHeader")) + "</strong>" +
            (nat.policy_cooldown > 0 ? '<span class="p11-badge cool">' + esc(this._t("p12Cooldown")) + ": <b>" + esc(this._t("p12Ticks", { n: nat.policy_cooldown })) + "</b></span>" : "") +
          "</div>" +
          '<div class="p11-note">' + esc(this._t("p12PolicyCostHint", { cost: SOCIAL_POLICY_COST, n: SOCIAL_POLICY_COOLDOWN })) + "</div>" +
          '<div class="p11-slots">' + slotsHtml + "</div>" +
        "</div>" +

        '<div class="card p11-card p12-card" id="p12ProjectCard">' +
          '<div class="p11-card-head"><strong>' + esc(this._t("p12ProjectHeader")) + "</strong>" +
            '<select id="p12ProvSel" class="tb-select p11-sel" aria-label="' + esc(this._t("p12ProvLabel")) + '">' + provOpts + "</select>" +
          "</div>" +
          '<div class="p12-tier-row"><span>' + esc(this._t("p12ProvTitle", { prov: pid })) + '</span><span class="p12-tier-dots" title="' + esc(this._t("p12Tier" + tier)) + '">' + tierDots + "</span><b>" + esc(this._t("p12Tier" + tier)) + "</b></div>" +
          '<div class="p11-badges">' +
            badge(this._t("p12CityTier"), tier + "/4") +
            badge(this._t("p12UrbanRate"), this._fmtPct(pd.urbanization_rate)) +
            badge(this._t("p12Housing"), this._fmtPct(pd.housing_stress), (Number(pd.housing_stress) || 0) >= 0.55 ? "warn" : "") +
            badge(this._t("p12LifeExp"), this._fmtNum(pd.life_expectancy, 1)) +
            badge(this._t("p12BirthRate"), this._fmtPct(pd.birth_rate, 2)) +
            badge(this._t("p12DeathRate"), this._fmtPct(pd.death_rate, 2)) +
            badge(this._t("p12NetMigProv"), this._fmtNum(pd.net_migration, 2, true)) +
            badge(this._t("p12TensionProv"), this._fmtPct(pd.social_tension), (Number(pd.social_tension) || 0) >= 0.5 ? "warn" : "") +
            (pd.strike_active ? '<span class="p11-badge warn">' + esc(this._t("p12StrikeActive")) + "</span>" : "") +
            (cooldown > 0 ? '<span class="p11-badge cool">' + esc(this._t("p12ProjectCooldown")) + ": <b>" + esc(this._t("p12Ticks", { n: cooldown })) + "</b></span>" : "") +
            (Number.isFinite(provOwner) ? '<span class="p11-badge">' + esc(this._nationName(provOwner)) + "</span>" : "") +
          "</div>" +
          '<div class="p12-proj-row">' + projBtns + "</div>" +
        "</div>" +

        '<div class="card p11-card p12-card" id="p12MigrationCard">' +
          '<div class="p11-card-head"><strong>' + esc(this._t("p12MigrationHeader")) + "</strong>" +
            '<span class="p11-badge"><b>' + p12.migration_flows.length + "</b> " + esc(this._t("p12FlowsCount")) + "</span></div>" +
          '<div class="p11-list">' + flowRows + "</div>" +
        "</div>" +
      "</div>";

    this._bindEvents(pane, pid);
  }

  _bindEvents(pane, pid) {
    pane.querySelector("#p12NationSel")?.addEventListener("change", (e) => {
      this.nationId = Number(e.target.value) || 0;
      this.selectedProv = null;
      this.render();
    });
    pane.querySelectorAll("[data-p12-overlay]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ov = btn.dataset.p12Overlay;
        if (ov && this.ui.viewport) {
          this.ui.viewport.setOverlay(ov);
          this.ui._syncViewportButtons?.();
          this.render();
        }
      });
    });
    pane.querySelectorAll("[data-p12-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.applySocialPolicy(Number(btn.dataset.p12Slot), Number(btn.dataset.p12Mode));
      });
    });
    pane.querySelector("#p12DemographicsChk")?.addEventListener("change", (e) => {
      const on = Boolean(e.target.checked);
      this.ui.viewport?.setDemographicsVisible?.(on);
      const gfxChk = document.getElementById("gfxDemographicsChk");
      if (gfxChk) gfxChk.checked = on;
    });
    pane.querySelector("#p12ProvSel")?.addEventListener("change", (e) => {
      this.selectProvince(Number(e.target.value), true);
    });
    pane.querySelectorAll("[data-p12-project]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.fundUrbanProject(pid, Number(btn.dataset.p12Project));
      });
    });
    pane.querySelectorAll("[data-p12-focus]").forEach((row) => {
      row.addEventListener("click", () => {
        this.selectProvince(Number(row.dataset.p12Focus), true);
      });
    });
  }
}
