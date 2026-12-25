// phase11_finance_tech.js — Inselkronik Studio v11.0 (Chunk 112, UI-Feinschliff Chunk 113)
// Cockpit fuer Phase 11: Finanzsystem & Zentralbank (4x4 Geldpolitik), Seehandel/Haefen/Blockaden
// sowie interaktiver 3x4-Technologiebaum (12 Knoten). 0 Eszett, zweisprachig (de-CH & EN).

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(Number(v)) ? Number(v) : 0));

const MONETARY_SLOTS = [
  { slot: 0, key: "p11SlotRate", modes: ["p11Rate0", "p11Rate1", "p11Rate2", "p11Rate3"] },
  { slot: 1, key: "p11SlotDebt", modes: ["p11Debt0", "p11Debt1", "p11Debt2", "p11Debt3"] },
  { slot: 2, key: "p11SlotBank", modes: ["p11Bank0", "p11Bank1", "p11Bank2", "p11Bank3"] },
  { slot: 3, key: "p11SlotTariff", modes: ["p11Tariff0", "p11Tariff1", "p11Tariff2", "p11Tariff3"] },
];

const TECH_BRANCHES = [
  {
    branch: 0,
    key: "p11BranchInd",
    nodes: [
      { tier: 0, key: "p11TechInd0", tip: "p11TechInd0Tip" },
      { tier: 1, key: "p11TechInd1", tip: "p11TechInd1Tip" },
      { tier: 2, key: "p11TechInd2", tip: "p11TechInd2Tip" },
      { tier: 3, key: "p11TechInd3", tip: "p11TechInd3Tip" },
    ],
  },
  {
    branch: 1,
    key: "p11BranchFin",
    nodes: [
      { tier: 0, key: "p11TechFin0", tip: "p11TechFin0Tip" },
      { tier: 1, key: "p11TechFin1", tip: "p11TechFin1Tip" },
      { tier: 2, key: "p11TechFin2", tip: "p11TechFin2Tip" },
      { tier: 3, key: "p11TechFin3", tip: "p11TechFin3Tip" },
    ],
  },
  {
    branch: 2,
    key: "p11BranchSci",
    nodes: [
      { tier: 0, key: "p11TechSci0", tip: "p11TechSci0Tip" },
      { tier: 1, key: "p11TechSci1", tip: "p11TechSci1Tip" },
      { tier: 2, key: "p11TechSci2", tip: "p11TechSci2Tip" },
      { tier: 3, key: "p11TechSci3", tip: "p11TechSci3Tip" },
    ],
  },
];

const PORT_COSTS = [160, 320, 540];

export function creditRatingGrade(score) {
  const s = Number(score) || 0;
  if (s >= 90) return "AAA";
  if (s >= 80) return "AA";
  if (s >= 70) return "A";
  if (s >= 60) return "BBB";
  if (s >= 50) return "BB";
  if (s >= 40) return "B";
  if (s >= 25) return "CCC";
  return "D";
}

export class Phase11FinanceTech {
  constructor(ui) {
    this.ui = ui;
    this.nationId = 0;
    this.selectedPortProv = null;
    this.feedback = "";
    this.feedbackTone = "";
  }

  // Chunk 113: ui.t(key) liefert den Rohtext; Platzhalter {cost}, {lv}, {n}, {id}, {prov}, {code}, {branch} werden hier ersetzt (wie Phase 10).
  _t(k, vars) {
    let s = typeof this.ui.t === "function" ? this.ui.t(k) : k;
    if (vars && typeof vars === "object") {
      for (const [vk, v] of Object.entries(vars)) s = String(s).split("{" + vk + "}").join(String(v));
    }
    return s;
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
    const list = Array.isArray(m?.nation_stats) ? m.nation_stats : (Array.isArray(m?.nations) ? m.nations : []);
    return list.find((x) => Number(x?.id ?? x?.nation_id) === Number(id)) || null;
  }

  _nationName(id) {
    if (typeof this.ui._nationName === "function") return this.ui._nationName(id);
    const n = this._findNationEntry(id);
    return n?.name || this._t("p11NationFallback", { id });
  }

  _nationTreasury(id) {
    const n = this._findNationEntry(id);
    return Number(n?.treasury) || 0;
  }

  /** Fuegt den Inspektor-Tab "Finanzen & Tech" (#pane-finance) dynamisch ein. */
  mountTab() {
    const tabs = document.querySelector(".inspector-tabs");
    const body = document.querySelector(".inspector-body");
    if (tabs && !document.querySelector('[data-itab="finance"]')) {
      const btn = document.createElement("button");
      btn.className = "itab";
      btn.dataset.itab = "finance";
      btn.dataset.tab = "finance";
      btn.dataset.i18n = "tabFinance";
      btn.textContent = this._t("tabFinance");
      tabs.appendChild(btn);
      btn.addEventListener("click", () => this.ui.selectInspectorTab("finance"));
    }
    if (body && !document.getElementById("pane-finance")) {
      const pane = document.createElement("div");
      pane.id = "pane-finance";
      pane.className = "itab-pane";
      body.appendChild(pane);
    }
    // Chunk 113: Beim Neuladen wendet das UI-Labor das gespeicherte Workstation-Preset an, bevor dieser Tab eingehaengt ist.
    // Ist der Tab «Finanzen» bereits als aktiv vermerkt, wird er jetzt sichtbar geschaltet (Reload-Persistenz des Presets finance).
    if (this.ui.activeInspectorTab === "finance" && !this.ui.compareOpen) {
      document.querySelectorAll("[data-itab]").forEach((b) => b.classList.toggle("active", b.dataset.itab === "finance"));
      document.querySelectorAll(".itab-pane").forEach((pn) => pn.classList.toggle("active", pn.id === "pane-finance"));
      this.render();
    }
  }

  setFeedback(msg, tone = "ok") {
    this.feedback = String(msg || "");
    this.feedbackTone = tone;
  }

  applyMonetaryPolicy(slot, mode) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.setMonetaryPolicy !== "function") return null;
    const res = sim.setMonetaryPolicy(this.nationId, slot, mode);
    if (res.ok) {
      this.setFeedback(this._t("p11PolicyOk"), "ok");
      this.ui.viewport?.loadSnapshot(sim.snapshot);
      this.ui.updateLiveViews();
      if (this.ui.audio && typeof this.ui.audio.playSfx === "function") this.ui.audio.playSfx("click");
    } else if (res.code === -3) {
      this.setFeedback(this._t("p11PolicyErrTreasury"), "warn");
    } else if (res.code === -4) {
      this.setFeedback(this._t("p11PolicyErrCooldown"), "warn");
    } else if (res.code === -5) {
      this.setFeedback(this._t("p11PolicyErrUnchanged"), "muted");
    } else {
      this.setFeedback(this._t("p11PolicyErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  upgradePort(provId) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.upgradePort !== "function") return null;
    const pid = Number(provId);
    const res = sim.upgradePort(pid);
    if (res.ok) {
      this.setFeedback(this._t("p11PortOk", { prov: pid }), "ok");
      this.ui.viewport?.loadSnapshot(sim.snapshot);
      this.ui.updateLiveViews();
      this.ui.onPhase11Event?.("port_opened", 0.85);
    } else if (res.code === -3) {
      this.setFeedback(this._t("p11PortErrTreasury"), "warn");
    } else if (res.code === -4) {
      this.setFeedback(this._t("p11PortErrMax"), "muted");
    } else {
      this.setFeedback(this._t("p11PortErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  applyResearchFocus(branch) {
    const sim = this.ui.sim;
    if (!sim || typeof sim.setResearchFocus !== "function") return null;
    const res = sim.setResearchFocus(this.nationId, branch);
    if (res.ok) {
      const labelKey = branch === 0 ? "p11BranchInd" : branch === 1 ? "p11BranchFin" : branch === 2 ? "p11BranchSci" : "p11BranchBalanced";
      this.setFeedback(this._t("p11ResearchOk", { branch: this._t(labelKey) }), "ok");
      this.ui.viewport?.syncPhase11State?.(sim);
      this.ui.updateLiveViews();
      if (this.ui.audio && typeof this.ui.audio.playSfx === "function") this.ui.audio.playSfx("click");
    } else if (res.code === -5) {
      this.setFeedback(this._t("p11ResearchErrUnchanged"), "muted");
    } else {
      this.setFeedback(this._t("p11PolicyErrGeneric", { code: res.code }), "warn");
    }
    this.render();
    return res;
  }

  _collectCoastalProvinces(p11) {
    const sim = this.ui.sim;
    const snap = sim?.snapshot;
    const portMap = new Map();
    for (const pt of (p11.ports || [])) portMap.set(pt.prov_id, pt);
    const list = [];
    const provs = snap?.provinces || [];
    for (let i = 0; i < provs.length; i++) {
      const pr = provs[i];
      if (!pr || Number(pr.owner) !== this.nationId) continue;
      const pt = portMap.get(i);
      if (pt) {
        list.push({ prov_id: i, port_level: pt.port_level, volume: pt.maritime_trade_volume, blockaded: pt.blockaded });
      }
    }
    // Falls Nation noch keine ausgebauten Haefen hat, erste Kuestenprovinzen via getProvinceDetail pruefen
    if (list.length < 6 && typeof sim?.getProvinceDetail === "function") {
      const seen = new Set(list.map((x) => x.prov_id));
      for (let i = 0; i < provs.length && list.length < 12; i++) {
        if (seen.has(i)) continue;
        if (Number(provs[i]?.owner) !== this.nationId) continue;
        const det = sim.getProvinceDetail(i);
        if (det && det.is_coastal) {
          list.push({
            prov_id: i,
            port_level: Number(det.port_level) || 0,
            volume: Number(det.maritime_trade_volume) || 0,
            blockaded: Boolean(det.blockaded),
          });
          seen.add(i);
        }
      }
    }
    list.sort((a, b) => b.port_level - a.port_level || b.volume - a.volume || a.prov_id - b.prov_id);
    return list;
  }

  render() {
    const pane = document.getElementById("pane-finance");
    if (!pane) return;
    const sim = this.ui.sim;
    if (!sim || typeof sim.getPhase11 !== "function") {
      pane.innerHTML = '<div class="empty-hint">' + esc(this._t("p11Unavailable")) + "</div>";
      return;
    }
    const p11 = sim.getPhase11();
    if (!p11.nations.length) {
      pane.innerHTML = '<div class="empty-hint">' + esc(this._t("p11Unavailable")) + "</div>";
      return;
    }
    if (!p11.nations.some((n) => n.nation_id === this.nationId)) {
      this.nationId = p11.nations[0].nation_id;
    }
    const nat = p11.nations.find((n) => n.nation_id === this.nationId) || p11.nations[0];
    const treasury = this._nationTreasury(nat.nation_id);
    const grade = creditRatingGrade(nat.credit_rating);
    const coastal = this._collectCoastalProvinces(p11);
    if (coastal.length && !coastal.some((c) => c.prov_id === this.selectedPortProv)) {
      this.selectedPortProv = coastal[0].prov_id;
    }
    const activePort = coastal.find((c) => c.prov_id === this.selectedPortProv) || coastal[0] || null;
    const nextPortCost = activePort && activePort.port_level < 3 ? PORT_COSTS[activePort.port_level] : null;
    const curOv = this.ui.viewport?.overlay || "politics";
    const maritimeOn = this.ui.viewport?.isMaritimeVisible?.() !== false;

    const nationOpts = p11.nations.map((n) =>
      '<option value="' + n.nation_id + '"' + (n.nation_id === this.nationId ? " selected" : "") + ">" +
      esc(this._nationName(n.nation_id)) + "</option>"
    ).join("");

    // 1. Zentralbank & Geldpolitik (4x4)
    const slotsHtml = MONETARY_SLOTS.map((s) => {
      const cur = nat.monetary_policies[s.slot] ?? 1;
      const btns = s.modes.map((mk, idx) =>
        '<button type="button" class="p11-mode' + (idx === cur ? " current" : "") + '" data-p11-slot="' + s.slot + '" data-p11-mode="' + idx + '">' +
        esc(this._t(mk)) + "</button>"
      ).join("");
      return '<div class="p11-slot">' +
        '<div class="p11-slot-label"><span>' + esc(this._t(s.key)) + '</span><span class="p11-slot-cur">' + esc(this._t(s.modes[cur])) + "</span></div>" +
        '<div class="p11-modes">' + btns + "</div>" +
        "</div>";
    }).join("");

    // 2. Seehandel, Haefen & Blockaden
    const portOpts = coastal.map((c) =>
      '<option value="' + c.prov_id + '"' + (activePort && c.prov_id === activePort.prov_id ? " selected" : "") + ">" +
      "#" + c.prov_id + " · Lv." + c.port_level + (c.blockaded ? " [" + esc(this._t("p11BlockadedShort")) + "]" : "") + "</option>"
    ).join("");

    const natPorts = p11.ports.filter((pt) => pt.nation_id === this.nationId).slice(0, 6);
    const allPortsTop = (natPorts.length ? natPorts : p11.ports.slice(0, 6));
    const portRows = allPortsTop.length ? allPortsTop.map((pt) =>
      '<div class="p11-list-row" data-p11-focus="' + pt.prov_id + '">' +
      '<span class="p11-row-main">#' + pt.prov_id + ' · ' + esc(this._t("p11PortLevel", { lv: pt.port_level })) + "</span>" +
      '<span class="p11-row-val">' + esc(this._fmtNum(pt.maritime_trade_volume, 1)) + "</span>" +
      (pt.blockaded ? '<span class="p11-tag warn">' + esc(this._t("p11Blockaded")) + "</span>" : '<span class="p11-tag ok">' + esc(this._t("p11Open")) + "</span>") +
      "</div>"
    ).join("") : '<div class="p11-note">' + esc(this._t("p11NoPorts")) + "</div>";

    const natRoutes = p11.routes.filter((rt) => rt.from_nation === this.nationId || rt.to_nation === this.nationId);
    const routesTop = (natRoutes.length ? natRoutes : p11.routes).slice(0, 6);
    const routeRows = routesTop.length ? routesTop.map((rt) =>
      '<div class="p11-list-row" data-p11-focus="' + rt.from_prov + '">' +
      '<span class="p11-row-main">#' + rt.from_prov + " &rarr; #" + rt.to_prov + "</span>" +
      '<span class="p11-row-val">' + esc(this._fmtNum(rt.volume, 1)) + "</span>" +
      (rt.blockaded ? '<span class="p11-tag warn">' + esc(this._t("p11Blockaded")) + "</span>" : '<span class="p11-tag ok">' + esc(this._t("p11Active")) + "</span>") +
      "</div>"
    ).join("") : '<div class="p11-note">' + esc(this._t("p11NoRoutes")) + "</div>";

    const blockadedCount = p11.routes.filter((r) => r.blockaded).length;

    // 3. Technologiebaum (3x4 = 12 Knoten)
    const focusBtns = [
      { br: 0, key: "p11BranchInd" },
      { br: 1, key: "p11BranchFin" },
      { br: 2, key: "p11BranchSci" },
      { br: 3, key: "p11BranchBalanced" },
    ].map((f) =>
      '<button type="button" class="btn sm p11-focus-btn' + (nat.research_focus === f.br ? " active" : "") + '" data-p11-focus-branch="' + f.br + '">' +
      esc(this._t(f.key)) + "</button>"
    ).join("");

    const techGridHtml = TECH_BRANCHES.map((tb) => {
      const lvl = nat.branch_levels[tb.branch] || 0;
      const prog = clamp01(nat.research_progress[tb.branch] || 0);
      const isFocus = nat.research_focus === tb.branch || nat.research_focus === 3;
      const nodesHtml = tb.nodes.map((nd) => {
        const bit = tb.branch * 4 + nd.tier;
        const unlocked = ((nat.tech_mask >> bit) & 1) === 1 || nd.tier < lvl;
        const isNext = !unlocked && nd.tier === lvl;
        const stateCls = unlocked ? "unlocked" : (isNext ? (isFocus ? "active" : "available") : "locked");
        const stateLabel = unlocked ? this._t("p11TechDone") : (isNext ? (isFocus ? this._t("p11TechActive") : this._t("p11TechAvail")) : this._t("p11TechLocked"));
        return '<button type="button" class="p11-tech-node ' + stateCls + '" data-p11-tech-branch="' + tb.branch + '" title="' + esc(this._t(nd.tip)) + '">' +
          '<span class="p11-tech-tier">T' + (nd.tier + 1) + "</span>" +
          '<span class="p11-tech-name">' + esc(this._t(nd.key)) + "</span>" +
          '<span class="p11-tech-state">' + esc(stateLabel) + "</span>" +
          "</button>";
      }).join("");
      return '<div class="p11-tech-branch">' +
        '<div class="p11-tech-bhead">' +
          '<span>' + esc(this._t(tb.key)) + " (" + lvl + "/4)</span>" +
          '<span class="p11-tech-pct">' + (lvl >= 4 ? "100%" : Math.round(prog * 100) + "%") + "</span>" +
        "</div>" +
        '<div class="p11-progress"><div class="p11-progress-fill" style="width:' + (lvl >= 4 ? 100 : Math.round(prog * 100)) + '%"></div></div>' +
        '<div class="p11-tech-row">' + nodesHtml + "</div>" +
        "</div>";
    }).join("");

    const fbHtml = this.feedback
      ? '<div id="p11Feedback" class="p11-feedback ' + esc(this.feedbackTone || "ok") + '">' + esc(this.feedback) + "</div>"
      : '<div id="p11Feedback" class="p11-feedback" hidden></div>';

    pane.innerHTML =
      '<div class="p11-cockpit" id="p11Cockpit">' +
        '<div class="section-head p11-sec-head">' +
          '<span>' + esc(this._t("p11Title")) + "</span>" +
          '<select id="p11NationSel" class="tb-select p11-sel" aria-label="' + esc(this._t("p11NationLabel")) + '">' + nationOpts + "</select>" +
        "</div>" +
        fbHtml +

        // Overlays Schnellwahl
        '<div class="p11-btn-row">' +
          '<button type="button" class="btn sm p11-ov-btn' + (curOv === "finance" ? " active" : "") + '" data-p11-overlay="finance">' + esc(this._t("layer_finance")) + "</button>" +
          '<button type="button" class="btn sm p11-ov-btn' + (curOv === "maritime_trade" ? " active" : "") + '" data-p11-overlay="maritime_trade">' + esc(this._t("layer_maritime_trade")) + "</button>" +
          '<button type="button" class="btn sm p11-ov-btn' + (curOv === "tech_level" ? " active" : "") + '" data-p11-overlay="tech_level">' + esc(this._t("layer_tech_level")) + "</button>" +
        "</div>" +

        // 1. Finanzsystem & Zentralbank
        '<div class="card p11-card" id="p11FinanceCard">' +
          '<div class="p11-card-head"><strong>' + esc(this._t("p11FinanceHeader")) + '</strong>' +
            '<span class="p11-badge rating"><b>' + esc(grade) + "</b> (" + Math.round(nat.credit_rating) + ")</span>" +
          "</div>" +
          '<div class="p11-badges">' +
            '<span class="p11-badge">' + esc(this._t("p11KpiTreasury")) + ": <b>" + esc(this._fmtNum(treasury, 0)) + "</b></span>" +
            '<span class="p11-badge">' + esc(this._t("p11KpiRate")) + ": <b>" + esc(this._fmtPct(nat.central_bank_rate, 2)) + "</b></span>" +
            '<span class="p11-badge">' + esc(this._t("p11KpiInflation")) + ": <b>" + esc(this._fmtPct(nat.inflation_rate, 2, true)) + "</b></span>" +
            '<span class="p11-badge">' + esc(this._t("p11KpiDebt")) + ": <b>" + esc(this._fmtNum(nat.sovereign_debt, 0)) + "</b></span>" +
            '<span class="p11-badge">' + esc(this._t("p11KpiDebtGdp")) + ": <b>" + esc(this._fmtPct(nat.debt_to_gdp, 1)) + "</b></span>" +
            '<span class="p11-badge' + (nat.bank_stress >= 0.5 ? " warn" : "") + '">' + esc(this._t("p11KpiStress")) + ": <b>" + Math.round(nat.bank_stress * 100) + "%</b></span>" +
            (nat.financial_crisis_ticks > 0 ? '<span class="p11-badge warn">' + esc(this._t("p11KpiCrisis")) + ": <b>" + nat.financial_crisis_ticks + "t</b></span>" : "") +
            (nat.monetary_policy_cooldown > 0 ? '<span class="p11-badge cool">' + esc(this._t("p11Cooldown")) + ": <b>" + nat.monetary_policy_cooldown + "t</b></span>" : "") +
          "</div>" +
          '<div class="p11-note">' + esc(this._t("p11PolicyCostHint")) + "</div>" +
          '<div class="p11-slots">' + slotsHtml + "</div>" +
        "</div>" +

        // 2. Seehandel, Haefen & Blockaden
        '<div class="card p11-card" id="p11MaritimeCard">' +
          '<div class="p11-card-head"><strong>' + esc(this._t("p11MaritimeHeader")) + "</strong>" +
            '<label class="p11-fx-toggle"><input id="p11MaritimeFxChk" type="checkbox"' + (maritimeOn ? " checked" : "") + "><span>" + esc(this._t("p11MaritimeLayerLabel")) + "</span></label>" +
          "</div>" +
          '<div class="p11-badges">' +
            '<span class="p11-badge">' + esc(this._t("p11KpiMaritimeTotal")) + ": <b>" + esc(this._fmtNum(nat.maritime_trade_total, 1)) + "</b></span>" +
            '<span class="p11-badge">' + esc(this._t("p11KpiGlobalMaritime")) + ": <b>" + esc(this._fmtNum(p11.global.total_maritime_trade, 1)) + "</b></span>" +
            '<span class="p11-badge">' + esc(this._t("p11KpiPorts")) + ": <b>" + p11.ports.length + "</b></span>" +
            '<span class="p11-badge' + (blockadedCount > 0 ? " warn" : "") + '">' + esc(this._t("p11KpiRoutes")) + ": <b>" + p11.routes.length + "</b>" + (blockadedCount > 0 ? " (" + blockadedCount + " " + esc(this._t("p11BlockadedShort")) + ")" : "") + "</span>" +
          "</div>" +
          '<div class="p11-port-bar">' +
            '<select id="p11PortSel" class="tb-select p11-sel" aria-label="' + esc(this._t("p11PortSelectLabel")) + '">' + (portOpts || '<option value="">—</option>') + "</select>" +
            '<button type="button" id="p11UpgradePortBtn" class="btn sm primary"' + (!activePort || nextPortCost === null ? " disabled" : "") + ">" +
              esc(nextPortCost !== null ? this._t("p11UpgradePortBtn", { cost: nextPortCost }) : this._t("p11PortMaxBtn")) +
            "</button>" +
          "</div>" +
          '<div class="p11-subhead">' + esc(this._t("p11PortsSubhead")) + "</div>" +
          '<div class="p11-list">' + portRows + "</div>" +
          '<div class="p11-subhead">' + esc(this._t("p11RoutesSubhead")) + "</div>" +
          '<div class="p11-list">' + routeRows + "</div>" +
        "</div>" +

        // 3. Technologiebaum (3x4 = 12 Knoten)
        '<div class="card p11-card" id="p11TechCard">' +
          '<div class="p11-card-head"><strong>' + esc(this._t("p11TechHeader")) + "</strong>" +
            '<span class="p11-badge"><b>' + nat.tech_count + "/12</b> (" + esc(this._t("p11GlobalTechs", { n: p11.global.total_techs_unlocked })) + ")</span>" +
          "</div>" +
          '<div class="p11-note">' + esc(this._t("p11TechHint")) + "</div>" +
          '<div class="p11-btn-row">' + focusBtns + "</div>" +
          '<div class="p11-tech-grid">' + techGridHtml + "</div>" +
        "</div>" +
      "</div>";

    this._bindEvents(pane);
  }

  _bindEvents(pane) {
    pane.querySelector("#p11NationSel")?.addEventListener("change", (e) => {
      this.nationId = Number(e.target.value) || 0;
      this.selectedPortProv = null;
      this.render();
    });

    pane.querySelectorAll("[data-p11-overlay]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ov = btn.dataset.p11Overlay;
        if (ov && this.ui.viewport) {
          this.ui.viewport.setOverlay(ov);
          this.ui._syncViewportButtons?.();
          this.render();
        }
      });
    });

    pane.querySelectorAll("[data-p11-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slot = Number(btn.dataset.p11Slot);
        const mode = Number(btn.dataset.p11Mode);
        this.applyMonetaryPolicy(slot, mode);
      });
    });

    pane.querySelector("#p11MaritimeFxChk")?.addEventListener("change", (e) => {
      const on = Boolean(e.target.checked);
      this.ui.viewport?.setMaritimeVisible?.(on);
      const gfxChk = document.getElementById("gfxMaritimeChk");
      if (gfxChk) gfxChk.checked = on;
    });

    pane.querySelector("#p11PortSel")?.addEventListener("change", (e) => {
      const v = Number(e.target.value);
      if (Number.isInteger(v)) this.selectedPortProv = v;
      this.render();
    });

    pane.querySelector("#p11UpgradePortBtn")?.addEventListener("click", () => {
      const sel = pane.querySelector("#p11PortSel");
      const pid = sel ? Number(sel.value) : this.selectedPortProv;
      if (Number.isInteger(pid)) this.upgradePort(pid);
    });

    pane.querySelectorAll("[data-p11-focus]").forEach((row) => {
      row.addEventListener("click", () => {
        const pid = Number(row.dataset.p11Focus);
        if (Number.isInteger(pid)) this.ui.focusProvince?.(pid, { inspect: false });
      });
    });

    pane.querySelectorAll("[data-p11-focus-branch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.applyResearchFocus(Number(btn.dataset.p11FocusBranch));
      });
    });

    pane.querySelectorAll("[data-p11-tech-branch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.applyResearchFocus(Number(btn.dataset.p11TechBranch));
      });
    });
  }
}
