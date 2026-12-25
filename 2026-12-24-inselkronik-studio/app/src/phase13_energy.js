// phase13_energy.js — Inselkronik Studio v13.0 (Phase 13)
// Cockpit fuer Phase 13: Energiebilanz & Kraftwerkspark (5 Typen), 4x4 Energiepolitik,
// Hochspannungs-Verbundnetz, Megaprojekt-Werft (4 Projekte), Overlays 26-28 und 3D-Layer «Energie».
// 0 Eszett, zweisprachig (de-CH & EN).

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(Number(v)) ? Number(v) : 0));

export const ENERGY_POLICY_COST = 150;
export const ENERGY_POLICY_COOLDOWN = 8;
export const POWER_PLANT_COOLDOWN = 6;
export const POWER_PLANT_CAP = 12;

export const POWER_PLANTS = [
  { kind: 0, id: "coal", cost: 120, mw: 55, co2: 1.80, key: "p13PlantCoal", tip: "p13PlantCoalTip" },
  { kind: 1, id: "hydro", cost: 190, mw: 45, co2: 0.05, key: "p13PlantHydro", tip: "p13PlantHydroTip" },
  { kind: 2, id: "wind_solar", cost: 160, mw: 36, co2: 0.04, key: "p13PlantWindSolar", tip: "p13PlantWindSolarTip" },
  { kind: 3, id: "oil_gas", cost: 150, mw: 50, co2: 0.95, key: "p13PlantOilGas", tip: "p13PlantOilGasTip" },
  { kind: 4, id: "nuclear", cost: 360, mw: 115, co2: 0.06, key: "p13PlantNuclear", tip: "p13PlantNuclearTip", reqTech: 2 },
];

export const MEGAPROJECTS = [
  { kind: 0, id: "national_grid", cost: 360, key: "p13MpNationalGrid", tip: "p13MpNationalGridTip" },
  { kind: 1, id: "mega_dam", cost: 400, key: "p13MpMegaDam", tip: "p13MpMegaDamTip" },
  { kind: 2, id: "deepwater_hub", cost: 420, key: "p13MpDeepwaterHub", tip: "p13MpDeepwaterHubTip" },
  { kind: 3, id: "fusion_lab", cost: 480, key: "p13MpFusionLab", tip: "p13MpFusionLabTip" },
];

export const ENERGY_POLICY_SLOTS = [
  { slot: 0, key: "p13SlotMix", modes: ["p13Mix0", "p13Mix1", "p13Mix2", "p13Mix3"] },
  { slot: 1, key: "p13SlotTariff", modes: ["p13Tariff0", "p13Tariff1", "p13Tariff2", "p13Tariff3"] },
  { slot: 2, key: "p13SlotReserve", modes: ["p13Reserve0", "p13Reserve1", "p13Reserve2", "p13Reserve3"] },
  { slot: 3, key: "p13SlotClimate", modes: ["p13Climate0", "p13Climate1", "p13Climate2", "p13Climate3"] },
];

export const PHASE13_OVERLAY_BUTTONS = ["energy_balance", "emissions", "grid_stress"];

export class Phase13Energy {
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
    return n?.name || this._t("p13NationFallback", { id });
  }

  _nationTreasury(id) {
    const n = this._findNationEntry(id);
    return Number(n?.treasury) || 0;
  }

  mountTab() {
    const tabs = document.querySelector(".inspector-tabs");
    const body = document.querySelector(".inspector-body");
    if (tabs && !document.querySelector('[data-itab="energy"]')) {
      const btn = document.createElement("button");
      btn.className = "itab";
      btn.dataset.itab = "energy";
      btn.dataset.tab = "energy";
      btn.dataset.i18n = "tabEnergy";
      btn.textContent = this._t("tabEnergy");
      tabs.appendChild(btn);
      btn.addEventListener("click", () => this.ui.selectInspectorTab("energy"));
    }
    if (body && !document.getElementById("pane-energy")) {
      const pane = document.createElement("div");
      pane.id = "pane-energy";
      pane.className = "itab-pane";
      body.appendChild(pane);
    }
    if (this.ui.activeInspectorTab === "energy" && !this.ui.compareOpen) {
      document.querySelectorAll("[data-itab]").forEach((b) => b.classList.toggle("active", b.dataset.itab === "energy"));
      document.querySelectorAll(".itab-pane").forEach((pn) => pn.classList.toggle("active", pn.id === "pane-energy"));
      this.render();
    }
  }

  setFeedback(msg, tone = "ok") {
    this.feedback = String(msg || "");
    this.feedbackTone = tone;
  }

  buildPowerPlant(provId, kind) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.buildPowerPlant !== "function") return null;
    const pid = Number(provId);
    const plant = POWER_PLANTS[kind];
    const res = sim.buildPowerPlant(pid, kind);
    if (res.ok) {
      this.setFeedback(this._t("p13PlantOk", { plant: this._t(plant?.key || "p13PlantsHeader"), prov: pid, count: res.count ?? res.code }), "ok");
      this.ui.viewport?.loadSnapshot(sim.snapshot);
      this.ui.updateLiveViews();
      if (this.ui.audio && typeof this.ui.audio.playSfx === "function") this.ui.audio.playSfx("click");
    } else if (res.code === -3) {
      this.setFeedback(this._t("p13ErrTreasury", { cost: plant?.cost ?? "" }), "warn");
    } else if (res.code === -4) {
      this.setFeedback(this._t("p13PlantErrCooldown", { n: POWER_PLANT_COOLDOWN }), "warn");
    } else if (res.code === -5) {
      this.setFeedback(this._t("p13PlantErrCap", { cap: POWER_PLANT_CAP }), "warn");
    } else if (res.code === -6) {
      this.setFeedback(this._t("p13PlantErrNuclearTech"), "warn");
    } else {
      this.setFeedback(this._t("p13ErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  startMegaproject(provId, kind) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.startMegaproject !== "function") return null;
    const pid = Number(provId);
    const mp = MEGAPROJECTS[kind];
    const res = sim.startMegaproject(this.nationId, pid, kind);
    if (res.ok) {
      this.setFeedback(this._t("p13MpOk", { project: this._t(mp?.key || "p13MpHeader"), prov: pid }), "ok");
      this.ui.viewport?.loadSnapshot(sim.snapshot);
      this.ui.updateLiveViews();
      if (this.ui.audio && typeof this.ui.audio.playSfx === "function") this.ui.audio.playSfx("click");
    } else if (res.code === -3) {
      this.setFeedback(this._t("p13ErrTreasury", { cost: mp?.cost ?? "" }), "warn");
    } else if (res.code === -4) {
      this.setFeedback(this._t("p13MpErrBusy"), "warn");
    } else if (res.code === -5) {
      this.setFeedback(this._t("p13MpErrDone"), "muted");
    } else {
      this.setFeedback(this._t("p13ErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  applyEnergyPolicy(slot, mode) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.setEnergyPolicy !== "function") return null;
    const res = sim.setEnergyPolicy(this.nationId, slot, mode);
    if (res.ok) {
      const s = ENERGY_POLICY_SLOTS[slot];
      this.setFeedback(this._t("p13PolicyOk", { slot: this._t(s?.key || "p13PolicyHeader"), mode: this._t(s?.modes?.[mode] || "p13PolicyHeader") }), "ok");
      this.ui.viewport?.loadSnapshot(sim.snapshot);
      this.ui.updateLiveViews();
      if (this.ui.audio && typeof this.ui.audio.playSfx === "function") this.ui.audio.playSfx("click");
    } else if (res.code === -3) {
      this.setFeedback(this._t("p13ErrTreasury", { cost: ENERGY_POLICY_COST }), "warn");
    } else if (res.code === -4) {
      this.setFeedback(this._t("p13PolicyErrCooldown", { n: ENERGY_POLICY_COOLDOWN }), "warn");
    } else if (res.code === -5) {
      this.setFeedback(this._t("p13PolicyErrUnchanged"), "muted");
    } else {
      this.setFeedback(this._t("p13ErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  _resolveProvince(p13) {
    const vpSel = this.ui.viewport?.selectedProv;
    if (Number.isInteger(vpSel) && vpSel >= 0 && p13.provinces.some((p) => p.prov_id === vpSel && p.nation_id === this.nationId)) {
      this.selectedProv = vpSel;
      return vpSel;
    }
    if (Number.isInteger(this.selectedProv) && p13.provinces.some((p) => p.prov_id === this.selectedProv && p.nation_id === this.nationId)) {
      return this.selectedProv;
    }
    const own = p13.provinces
      .filter((p) => p.nation_id === this.nationId)
      .sort((a, b) => b.energy_demand_mw - a.energy_demand_mw || a.prov_id - b.prov_id);
    this.selectedProv = own.length ? own[0].prov_id : (p13.provinces[0]?.prov_id ?? 0);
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
    const pane = document.getElementById("pane-energy");
    if (!pane) return;
    const sim = this.ui.sim;
    if (!sim || typeof sim.getPhase13 !== "function") {
      pane.innerHTML = '<div class="empty-hint">' + esc(this._t("p13Unavailable")) + "</div>";
      return;
    }
    const p13 = sim.getPhase13();
    if (!p13.nations.length) {
      pane.innerHTML = '<div class="empty-hint">' + esc(this._t("p13Unavailable")) + "</div>";
      return;
    }
    if (!p13.nations.some((n) => n.nation_id === this.nationId)) this.nationId = p13.nations[0].nation_id;
    const nat = p13.nations.find((n) => n.nation_id === this.nationId) || p13.nations[0];
    const g = p13.global;
    const treasury = this._nationTreasury(nat.nation_id);
    const curOv = this.ui.viewport?.overlay || "politics";
    const energyOn = this.ui.viewport?.isEnergyVisible?.() !== false;

    const nationOpts = p13.nations.map((n) =>
      '<option value="' + n.nation_id + '"' + (n.nation_id === this.nationId ? " selected" : "") + ">" + esc(this._nationName(n.nation_id)) + "</option>"
    ).join("");

    const badge = (label, value, cls = "", kpiKey = "") =>
      '<span class="p11-badge p12-badge p13-badge' + (cls ? " " + cls : "") + '"' +
      (kpiKey ? ' data-p13-kpi="' + esc(kpiKey) + '"' : "") + ">" +
      esc(label) + ": <b>" + esc(value) + "</b></span>";

    const kpiHtml = [
      badge(this._t("p13KpiSupply"), this._fmtNum(nat.energy_supply_mw, 0) + " MW", "", "supply"),
      badge(this._t("p13KpiDemand"), this._fmtNum(nat.energy_demand_mw, 0) + " MW", "", "demand"),
      badge(this._t("p13KpiBalance"), this._fmtNum(nat.grid_balance_mw, 0, true) + " MW", nat.grid_balance_mw < 0 ? "warn" : "", "balance"),
      badge(this._t("p13KpiClean"), this._fmtPct(nat.clean_share, 1), "", "clean"),
      badge(this._t("p13KpiEmissions"), this._fmtNum(nat.emissions_mt, 1) + " Mt", nat.emissions_mt > 50 ? "warn" : "", "emissions"),
      badge(this._t("p13KpiBlackout"), this._fmtPct(nat.blackout_risk, 0), nat.blackout_risk >= 0.45 ? "warn" : "", "blackout"),
      badge(this._t("p13KpiGlobalSupply"), this._fmtNum(g.total_supply_mw, 0) + " MW"),
      badge(this._t("p13KpiGlobalClean"), this._fmtPct(g.clean_share, 1)),
      badge(this._t("p13KpiBlackoutProvs"), String(g.blackout_provinces || 0), (g.blackout_provinces || 0) > 0 ? "warn" : ""),
      badge(this._t("p13KpiMegaprojects"), String(nat.completed_megaprojects || 0) + " / " + String(g.completed_megaprojects || 0)),
      badge(this._t("p13KpiTreasury"), this._fmtNum(treasury, 0), "", "treasury"),
    ].join("");

    // Power plants table + province builder
    const pid = this._resolveProvince(p13);
    const pp = p13.provinces.find((p) => p.prov_id === pid) || {};
    const plantCooldown = Number(pp.plant_cooldown) || 0;
    const provChoices = p13.provinces
      .filter((p) => p.nation_id === this.nationId)
      .sort((a, b) => b.energy_demand_mw - a.energy_demand_mw || a.prov_id - b.prov_id)
      .slice(0, 40);
    const provOpts = provChoices.map((p) =>
      '<option value="' + p.prov_id + '"' + (p.prov_id === pid ? " selected" : "") + ">#" + p.prov_id + " (" + this._fmtNum(p.grid_balance_mw, 0, true) + " MW)</option>"
    ).join("");

    const plantRows = POWER_PLANTS.map((pl) => {
      const natCnt = Number(nat.plants?.[pl.id]) || 0;
      const provCnt = Number(pp.plants?.[pl.id]) || 0;
      const disabled = plantCooldown > 0 || provCnt >= POWER_PLANT_CAP;
      return '<tr data-p13-plant="' + pl.id + '">' +
        '<td class="p13-nowrap">' + esc(this._t(pl.key)) + "</td>" +
        '<td class="p12-num">' + provCnt + " / " + natCnt + "</td>" +
        '<td class="p12-num">' + pl.mw + " MW</td>" +
        '<td class="p12-num">' + this._fmtNum(pl.co2, 2) + "</td>" +
        '<td class="p12-num"><button type="button" class="btn sm p13-build-btn" data-p13-build="' + pl.kind + '" title="' + esc(this._t(pl.tip)) + '"' + (disabled ? " disabled" : "") + ">" +
        esc(this._t("p13BuildBtn", { cost: pl.cost })) + "</button></td>" +
        "</tr>";
    }).join("");

    // 4x4 Energy Policy
    const polCd = Number(nat.policy_cooldown) || 0;
    const slotsHtml = ENERGY_POLICY_SLOTS.map((s) => {
      const cur = nat.policies?.[s.slot] ?? 1;
      const btns = s.modes.map((mk, idx) =>
        '<button type="button" class="p11-mode p13-mode' + (idx === cur ? " current" : "") + '" data-p13-slot="' + s.slot + '" data-p13-mode="' + idx + '" aria-pressed="' + (idx === cur) + '"' + (polCd > 0 && idx !== cur ? " disabled" : "") + ">" +
        esc(this._t(mk)) + "</button>"
      ).join("");
      return '<div class="p11-slot p13-slot">' +
        '<div class="p11-slot-label"><span>' + esc(this._t(s.key)) + '</span><span class="p11-slot-cur">' + esc(this._t(s.modes[cur] || s.modes[1])) + "</span></div>" +
        '<div class="p11-modes">' + btns + "</div>" +
        "</div>";
    }).join("");

    // Megaprojects shipyard
    const natMps = (p13.megaprojects || []).filter((mp) => mp.nation_id === this.nationId);
    const hasActiveMp = natMps.some((mp) => mp.status === "building");
    const mpCards = MEGAPROJECTS.map((mp) => {
      const inst = natMps.find((x) => x.kind === mp.id);
      const isDone = inst?.status === "completed";
      const isBuilding = inst?.status === "building";
      const pct = isDone ? 100 : Math.round(Number(inst?.progress) || 0);
      const statusLabel = isDone
        ? this._t("p13MpStatusDone")
        : (isBuilding ? this._t("p13MpStatusBuilding", { pct }) : this._t("p13MpStatusReady"));
      const btnHtml = isDone
        ? '<span class="p13-mp-done">' + esc(statusLabel) + "</span>"
        : (isBuilding
          ? '<div class="p12-bar"><div class="p12-bar-fill share" style="width:' + pct + '%"></div></div><span class="p12-num">' + pct + "%</span>"
          : '<button type="button" class="btn sm p13-mp-btn" data-p13-mp="' + mp.kind + '" title="' + esc(this._t(mp.tip)) + '"' + (hasActiveMp ? " disabled" : "") + ">" +
            esc(this._t("p13MpStartBtn", { cost: mp.cost })) + "</button>");
      return '<div class="p11-list-row p13-mp-row" data-p13-mp-kind="' + mp.id + '">' +
        '<div class="p13-mp-info"><span class="p13-mp-name">' + esc(this._t(mp.key)) + '</span><span class="p13-mp-sub">' + esc(this._t(mp.tip)) + "</span></div>" +
        '<div class="p13-mp-act">' + btnHtml + "</div>" +
        "</div>";
    }).join("");

    // High-Voltage Grid Lines (Top 8)
    const lines = [...(p13.grid_lines || [])].sort((a, b) => b.flow_mw - a.flow_mw || a.from_prov - b.from_prov).slice(0, 8);
    const lineRows = lines.length ? lines.map((ln) =>
      '<div class="p11-list-row p13-grid-row" data-p13-focus="' + ln.to_prov + '">' +
      '<span class="p11-row-main">#' + ln.from_prov + " &rarr; #" + ln.to_prov + "</span>" +
      '<span class="p12-num">' + esc(this._fmtNum(ln.flow_mw, 0)) + " MW</span>" +
      '<span class="p12-num' + (ln.stress >= 0.75 ? " warn" : "") + '">' + esc(this._fmtPct(ln.stress, 0)) + "</span>" +
      "</div>"
    ).join("") : '<div class="empty-hint">' + esc(this._t("p13NoGridLines")) + "</div>";

    // Overlay quick buttons + 3D layer toggle
    const ovLabels = { energy_balance: "ovEnergyBalance", emissions: "ovEmissions", grid_stress: "ovGridStress" };
    const ovBtns = PHASE13_OVERLAY_BUTTONS.map((ov) =>
      '<button type="button" class="btn sm' + (curOv === ov ? " active" : "") + '" data-p13-ov="' + ov + '">' + esc(this._t(ovLabels[ov])) + "</button>"
    ).join("");

    pane.innerHTML =
      '<div class="p11-head p13-head">' +
        '<label class="p11-nat-wrap"><span>' + esc(this._t("p13Nation")) + '</span><select id="p13-nation" class="tb-select p11-sel p13-select">' + nationOpts + "</select></label>" +
        '<button type="button" class="btn sm' + (energyOn ? " active" : "") + '" id="p13-layer-toggle" aria-pressed="' + energyOn + '">' + esc(this._t("p13LayerToggle")) + "</button>" +
      "</div>" +
      (this.feedback ? '<div class="p11-feedback ' + esc(this.feedbackTone) + '" id="p13-feedback">' + esc(this.feedback) + "</div>" : "") +
      '<div class="p11-kpis p13-kpis">' + kpiHtml + "</div>" +
      '<div class="p11-ov-bar p13-ov-bar">' + ovBtns + "</div>" +
      '<div class="p11-sec p13-sec">' +
        '<div class="p11-sec-h"><span>' + esc(this._t("p13PlantsHeader")) + '</span><select id="p13-prov" class="tb-select p11-sel p13-select">' + provOpts + "</select></div>" +
        (plantCooldown > 0 ? '<div class="p13-cd-hint">' + esc(this._t("p13CooldownHint", { n: plantCooldown })) + "</div>" : "") +
        '<table class="p12-table p13-table"><thead><tr>' +
          '<th class="p13-nowrap">' + esc(this._t("p13ColPlant")) + "</th>" +
          '<th class="p12-num p13-nowrap">' + esc(this._t("p13ColCount")) + "</th>" +
          '<th class="p12-num p13-nowrap">' + esc(this._t("p13ColOutput")) + "</th>" +
          '<th class="p12-num p13-nowrap">' + esc(this._t("p13ColCo2")) + "</th>" +
          '<th class="p12-num p13-nowrap">' + esc(this._t("p13ColAction")) + "</th>" +
        "</tr></thead><tbody>" + plantRows + "</tbody></table>" +
      "</div>" +
      '<div class="p11-sec p13-sec">' +
        '<div class="p11-sec-h"><span>' + esc(this._t("p13MpHeader")) + "</span><span>#" + pid + "</span></div>" +
        '<div class="p11-list p13-mp-list">' + mpCards + "</div>" +
      "</div>" +
      '<div class="p11-sec p13-sec">' +
        '<div class="p11-sec-h"><span>' + esc(this._t("p13PolicyHeader")) + "</span><span>" + esc(this._t("p13PolicyCostHint", { cost: ENERGY_POLICY_COST, cd: polCd })) + "</span></div>" +
        '<div class="p11-slots p13-slots">' + slotsHtml + "</div>" +
      "</div>" +
      '<div class="p11-sec p13-sec">' +
        '<div class="p11-sec-h"><span>' + esc(this._t("p13GridHeader")) + "</span><span>" + lines.length + "</span></div>" +
        '<div class="p11-list p13-grid-list">' + lineRows + "</div>" +
      "</div>";

    pane.querySelector("#p13-nation")?.addEventListener("change", (e) => {
      this.nationId = Number(e.target.value) || 0;
      this.selectedProv = null;
      this.render();
    });
    pane.querySelector("#p13-prov")?.addEventListener("change", (e) => {
      this.selectProvince(Number(e.target.value), true);
    });
    pane.querySelector("#p13-layer-toggle")?.addEventListener("click", () => {
      if (this.ui.viewport && typeof this.ui.viewport.setEnergyVisible === "function") {
        const next = !energyOn;
        this.ui.viewport.setEnergyVisible(next);
        const gfxChk = document.getElementById("gfxEnergyChk");
        if (gfxChk) gfxChk.checked = next;
        this.render();
      }
    });
    pane.querySelectorAll("[data-p13-ov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (typeof this.ui.setOverlay === "function") this.ui.setOverlay(btn.dataset.p13Ov);
        this.render();
      });
    });
    pane.querySelectorAll("[data-p13-build]").forEach((btn) => {
      btn.addEventListener("click", () => this.buildPowerPlant(pid, Number(btn.dataset.p13Build)));
    });
    pane.querySelectorAll("[data-p13-mp]").forEach((btn) => {
      btn.addEventListener("click", () => this.startMegaproject(pid, Number(btn.dataset.p13Mp)));
    });
    pane.querySelectorAll("[data-p13-slot]").forEach((btn) => {
      btn.addEventListener("click", () => this.applyEnergyPolicy(Number(btn.dataset.p13Slot), Number(btn.dataset.p13Mode)));
    });
    pane.querySelectorAll("[data-p13-focus]").forEach((row) => {
      row.addEventListener("click", () => this.selectProvince(Number(row.dataset.p13Focus), true));
    });
  }
}
