// phase9_geopolitics.js — Inselkronik Studio Phase 9 (Chunk 105): Geopolitik- & Institutionen-Cockpit
// Drei einklappbare Karten im Diplomatie-Tab: #p9InstitutionPanel, #p9PactPanel, #p9MilitaryPanel.
// de-CH: Komma-Dezimalen, U+2212 als Minus, Tausender-Apostroph ueber die UI-Formatter, 0 Eszett.

export const INSTITUTION_REFORM_COST = 220;
export const INSTITUTION_REFORM_COOLDOWN = 12;
export const INSTITUTION_SLOT_KEYS = Object.freeze(["suffrage", "central_bank", "judiciary", "military"]);
export const PACT_TYPE_KEYS = Object.freeze(["dissolve", "defense_alliance", "customs_union", "tributary", "truce"]);
export const PHASE9_OVERLAYS = Object.freeze(["institutions", "corruption", "supply_lines"]);
const PACT_COLORS = Object.freeze({ 1: "#4fc3f7", 2: "#3fd68f", 3: "#f2c14e", 4: "#e6e9ef" });
const MINUS = "\u2212";

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function pct(ui, v, d = 1) {
  return ui.fmtDec((Number(v) || 0) * 100, d) + " %";
}

function signedPts(ui, d, digits = 1) {
  const x = (Number(d) || 0) * 100;
  if (Math.abs(x) < 0.5 * 10 ** -digits) return "\u00b1" + ui.fmtDec(0, digits);
  return (x > 0 ? "+" : MINUS) + ui.fmtDec(Math.abs(x), digits);
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Ziel-Korruption aus den 4 Institutionen (ohne Kriegserschoepfungs-Anteil), Weltarchitekt Phase 9. */
function corruptionBase(inst) {
  const suf = Number(inst[0]) || 0, cb = Number(inst[1]) || 0, jud = Number(inst[2]) || 0;
  return 0.45 - 0.11 * jud - 0.06 * suf - 0.02 * cb + (suf === 0 ? 0.04 : 0);
}

export class Phase9Geopolitics {
  constructor(ui) {
    this.ui = ui;
    this.nation = null;
    this.draftSlot = null;
    this.draftMode = null;
    this.pactA = null;
    this.pactB = null;
    this.pactType = 1;
    this.reformFeedback = null;
    this.pactFeedback = null;
    this.open = { inst: true, pact: true, mil: true };
  }

  _p9() {
    const sim = this.ui.sim;
    return sim && typeof sim.getPhase9Metrics === "function" ? sim.getPhase9Metrics() : { nations: [], diplomatic_pacts: [], provinces: [] };
  }

  _nationIds() {
    const rows = this.ui.sim?.metrics?.nations_summary || [];
    if (rows.length) return rows.map((n) => Number(n.id));
    return (this.ui.sim?.snapshot?.nations || []).map((n) => Number(n.id));
  }

  _activeNation() {
    const ids = this._nationIds();
    if (!ids.length) return null;
    if (this.nation !== null && ids.includes(Number(this.nation))) return Number(this.nation);
    const sel = this.ui.selectedNation;
    if (sel !== null && sel !== undefined && ids.includes(Number(sel))) return Number(sel);
    return ids[0];
  }

  _nationLabel(nid) {
    const name = this.ui.nationName ? String(this.ui.nationName(nid) || "") : "";
    return "#" + (Number(nid) + 1) + (name ? " " + name : "");
  }

  _nationTag(nid) {
    const col = this.ui._nationColor ? this.ui._nationColor(nid) : "#999";
    return '<span class="swatch" style="background:' + col + '"></span>' + esc(this._nationLabel(nid));
  }

  _nationOptions(sel, ids = this._nationIds()) {
    return ids.map((id) => '<option value="' + id + '"' + (Number(id) === Number(sel) ? " selected" : "") + ">" + esc(this._nationLabel(id)) + "</option>").join("");
  }

  _treasury(nid) {
    const row = (this.ui.sim?.metrics?.nations_summary || []).find((n) => Number(n.id) === Number(nid));
    if (row && Number.isFinite(Number(row.treasury))) return Number(row.treasury);
    return Number(this.ui.sim?.snapshot?.nations?.[nid]?.treasury) || 0;
  }

  _card(key, id, title, badge, body) {
    return `
      <details class="p6-pol-card p7-card p8-card p9-card" id="${id}" ${this.open[key] ? "open" : ""} data-p9-card="${key}">
        <summary class="p6-pol-head p8-head"><span>${esc(title)}</span><span class="p8-badge-wrap">${badge}</span></summary>
        <div class="p8-body p9-body">${body}</div>
      </details>`;
  }

  geopoliticsHtml() {
    const sim = this.ui.sim;
    if (!sim || typeof sim.getPhase9Metrics !== "function") return "";
    return '<div class="p9-cockpit" id="p9Cockpit" data-p9-phase9="' + (sim.hasPhase9 && sim.hasPhase9() ? "1" : "0") + '">' +
      '<div class="sec-head p9-sec-head">' + esc(this.ui.t("p9CockpitTitle")) + "</div>" +
      this.institutionHtml() + this.pactHtml() + this.militaryHtml() + "</div>";
  }

  // ------------------------------------------------------------------ 1. Verfassungs- & Institutionen-Designer
  /** Vorher/Nachher-Schaetzung: Kriegserschoepfungs-Anteil aus aktueller Korruption abgeleitet. */
  previewReform(row, slot, mode) {
    const inst = row.institutions.slice();
    const warTerm = clamp((Number(row.corruption_index) || 0) - corruptionBase(inst), 0, 0.18);
    const after = inst.slice();
    after[slot] = mode;
    const corrAfter = clamp(corruptionBase(after) + warTerm, 0.03, 0.95);
    const score = (0.28 * after[0] + 0.24 * after[1] + 0.30 * after[2] + 0.18 * after[3]) / 3;
    const qualAfter = clamp(0.6 * score + 0.4 * (1 - corrAfter), 0, 1);
    return { corruptionBefore: Number(row.corruption_index) || 0, corruptionAfter: corrAfter, qualityBefore: Number(row.institution_quality) || 0, qualityAfter: qualAfter };
  }

  institutionHtml() {
    const ui = this.ui;
    const nid = this._activeNation();
    if (nid === null) return "";
    const p9 = this._p9();
    const row = p9.nations.find((x) => x.nation_id === nid) || { nation_id: nid, institutions: [0, 0, 1, 0], corruption_index: 0, institution_quality: 0, institution_reform_cooldown: 0 };
    const inst = row.institutions;
    const treasury = this._treasury(nid);
    const cooldown = Number(row.institution_reform_cooldown) || 0;
    if (this.draftSlot === null || !Number.isInteger(this.draftSlot)) {
      // Standard: erster Slot, dessen naechste hoehere Stufe noch frei ist
      this.draftSlot = inst.findIndex((m) => m < 3);
      if (this.draftSlot < 0) this.draftSlot = 0;
      this.draftMode = null;
    }
    const slot = this.draftSlot;
    if (this.draftMode === null || this.draftMode === inst[slot]) {
      this.draftMode = inst[slot] < 3 ? inst[slot] + 1 : Math.max(0, inst[slot] - 1);
    }
    const mode = this.draftMode;
    const slotsHtml = INSTITUTION_SLOT_KEYS.map((k, s) => {
      const modes = [0, 1, 2, 3].map((m) =>
        '<button type="button" class="p9-mode' + (m === inst[s] ? " current" : "") + (s === slot && m === mode ? " draft" : "") + '" data-p9-slot="' + s + '" data-p9-mode="' + m + '" aria-pressed="' + (s === slot && m === mode ? "true" : "false") + '" title="' + esc(ui.t("p9Inst_" + k) + ": " + ui.t("p9Mode_" + k + "_" + m)) + '">' +
        esc(ui.t("p9Mode_" + k + "_" + m)) + "</button>").join("");
      return '<div class="p9-slot' + (s === slot ? " selected" : "") + '" data-p9-slot-row="' + s + '"><div class="p9-slot-label"><span>' + esc(ui.t("p9Inst_" + k)) + '</span><span class="p9-slot-cur" data-p9-slot-current="' + inst[s] + '">' + esc(ui.t("p9Mode_" + k + "_" + inst[s])) + "</span></div>" +
        '<div class="p9-modes">' + modes + "</div></div>";
    }).join("");
    const pv = this.previewReform(row, slot, mode);
    const same = mode === inst[slot];
    const preview = '<div class="p9-preview" id="p9ReformPreview" data-p9-preview-slot="' + slot + '" data-p9-preview-mode="' + mode + '">' +
      '<div class="p7-sub-head">' + esc(ui.t("p9PreviewTitle")) + "</div>" +
      (same ? '<div class="p5-empty">' + esc(ui.t("p9PreviewSame")) + "</div>" :
        '<div class="p9-preview-target">' + esc(ui.t("p9Inst_" + INSTITUTION_SLOT_KEYS[slot])) + ": <b>" + esc(ui.t("p9Mode_" + INSTITUTION_SLOT_KEYS[slot] + "_" + inst[slot])) + "</b> \u2192 <b>" + esc(ui.t("p9Mode_" + INSTITUTION_SLOT_KEYS[slot] + "_" + mode)) + "</b></div>" +
        '<div class="p9-preview-grid">' +
        '<span></span><span>' + esc(ui.t("p9Before")) + "</span><span>" + esc(ui.t("p9After")) + "</span><span>\u0394</span>" +
        '<span class="p9-pv-label">' + esc(ui.t("p9Corruption")) + '</span><span data-p9-pv-corr-before>' + pct(ui, pv.corruptionBefore) + '</span><span data-p9-pv-corr-after>' + pct(ui, pv.corruptionAfter) + '</span><span data-p9-pv-corr-delta>' + signedPts(ui, pv.corruptionAfter - pv.corruptionBefore) + "</span>" +
        '<span class="p9-pv-label">' + esc(ui.t("p9Quality")) + '</span><span data-p9-pv-qual-before>' + pct(ui, pv.qualityBefore) + '</span><span data-p9-pv-qual-after>' + pct(ui, pv.qualityAfter) + '</span><span data-p9-pv-qual-delta>' + signedPts(ui, pv.qualityAfter - pv.qualityBefore) + "</span>" +
        '<span class="p9-pv-label">' + esc(ui.t("p9Cost")) + "</span><span>" + ui.fmtInt(treasury) + "</span><span>" + ui.fmtInt(treasury - INSTITUTION_REFORM_COST) + "</span><span>" + MINUS + ui.fmtInt(INSTITUTION_REFORM_COST) + "</span>" +
        "</div>") + "</div>";
    const fb = this.reformFeedback;
    const body = `
      <div class="p7-select-row">
        <label for="p9InstNation">${esc(ui.t("p9Nation"))}</label>
        <select id="p9InstNation" class="p7-select">${this._nationOptions(nid)}</select>
      </div>
      <div class="p9-badges" id="p9InstBadges">
        <span class="p9-badge corr" data-p9-badge="corruption" data-p9-value="${row.corruption_index}">${esc(ui.t("p9Corruption"))} <b>${pct(ui, row.corruption_index)}</b></span>
        <span class="p9-badge qual" data-p9-badge="quality" data-p9-value="${row.institution_quality}">${esc(ui.t("p9Quality"))} <b>${pct(ui, row.institution_quality)}</b></span>
        <span class="p9-badge cool ${cooldown > 0 ? "active" : ""}" data-p9-badge="cooldown" data-p9-value="${cooldown}">${esc(ui.t("p9Cooldown"))} <b>${ui.fmtInt(cooldown)}</b> ${esc(ui.t("p9Ticks"))}</span>
        <span class="p9-badge treas" data-p9-badge="treasury" data-p9-value="${treasury}">${esc(ui.t("p9Treasury"))} <b>${ui.fmtInt(treasury)}</b></span>
      </div>
      <div class="p9-slots" id="p9InstSlots">${slotsHtml}</div>
      ${preview}
      <div class="p6-btn-row"><button type="button" class="mini-btn p8-apply-btn" id="p9ReformBtn" data-p9-reform-slot="${slot}" data-p9-reform-mode="${mode}">${esc(ui.t("p9ReformBtn"))} <span class="p8-cost">${esc(ui.t("p9Cost"))} ${ui.fmtInt(INSTITUTION_REFORM_COST)}</span></button></div>
      ${fb ? '<div class="p6-feedback ' + (fb.err ? "err" : "ok") + '" data-p9-reform-msg data-p9-code="' + fb.code + '">' + esc(fb.text) + "</div>" : ""}`;
    return this._card("inst", "p9InstitutionPanel", ui.t("p9InstTitle"), this._nationTag(nid), body);
  }

  reformErrorKey(code) {
    return ({ [-1]: "p9ReformErrHandle", [-2]: "p9ReformErrInvalid", [-3]: "p9ReformErrTreasury", [-4]: "p9ReformErrCooldown", [-5]: "p9ReformErrSame" })[code] || "p9ReformErrHandle";
  }

  /** Reform ausfuehren (auch fuer Testhooks). Liefert das ABI-Ergebnis. */
  applyReform(nid, slot, mode) {
    const ui = this.ui;
    const res = ui.sim.setInstitution ? ui.sim.setInstitution(nid, slot, mode) : { ok: false, code: -1 };
    const code = res ? res.code : -1;
    if (res && res.ok) {
      const row = this._p9().nations.find((x) => x.nation_id === Number(nid));
      this.reformFeedback = {
        err: false, code,
        text: ui.t("p9ReformOk").replace("{nation}", this._nationLabel(nid)).replace("{inst}", ui.t("p9Inst_" + INSTITUTION_SLOT_KEYS[slot]))
          .replace("{mode}", ui.t("p9Mode_" + INSTITUTION_SLOT_KEYS[slot] + "_" + mode))
          .replace("{corr}", row ? pct(ui, row.corruption_index) : "").replace("{qual}", row ? pct(ui, row.institution_quality) : ""),
      };
      this.draftMode = null;
      ui.viewport?.loadSnapshot?.(ui.sim.snapshot);
      ui.updateLiveViews();
      ui.onPhase9Event?.("institution_reform");
    } else {
      this.reformFeedback = { err: true, code, text: ui.t(this.reformErrorKey(code)).replace("{cost}", ui.fmtInt(INSTITUTION_REFORM_COST)) };
      ui.renderDiplomacyTab();
    }
    return res;
  }

  // ------------------------------------------------------------------ 2. Multilaterales Paktwerk
  pactTypeLabel(t) {
    const k = PACT_TYPE_KEYS[Number(t)] || "dissolve";
    return this.ui.t("p9Pact_" + k);
  }

  pactHtml() {
    const ui = this.ui;
    const ids = this._nationIds();
    if (!ids.length) return "";
    if (this.pactA === null || !ids.includes(Number(this.pactA))) this.pactA = ids[0];
    if (this.pactB === null || !ids.includes(Number(this.pactB)) || this.pactB === this.pactA) this.pactB = ids.find((i) => i !== this.pactA) ?? ids[0];
    const pacts = this._p9().diplomatic_pacts;
    const rows = pacts.map((p, i) =>
      '<div class="p9-pact-row" data-p9-pact="' + i + '" data-p9-pact-a="' + p.nation_a + '" data-p9-pact-b="' + p.nation_b + '" data-p9-pact-type="' + p.pact_type + '">' +
      '<span class="p9-pact-pair">' + this._nationTag(p.nation_a) + ' <span class="p9-arrow">' + (p.pact_type === 3 ? "\u25b8" : "\u2194") + "</span> " + this._nationTag(p.nation_b) + "</span>" +
      '<span class="p9-pact-badge t' + p.pact_type + '" style="border-color:' + (PACT_COLORS[p.pact_type] || "#999") + ";color:" + (PACT_COLORS[p.pact_type] || "#999") + '">' + esc(this.pactTypeLabel(p.pact_type)) + "</span>" +
      '<span class="p9-pact-age" title="' + esc(ui.t("p9PactAge")) + '">' + ui.fmtInt(p.age_ticks) + " " + esc(ui.t("p9Ticks")) + "</span>" +
      '<span class="p9-pact-tribute" title="' + esc(ui.t("p9TributeFlow")) + '">' + (p.pact_type === 3 ? ui.fmtDec(p.tribute_flow, 1) : "\u2014") + "</span>" +
      '<button type="button" class="mini-btn p9-pact-dissolve" data-p9-dissolve-a="' + p.nation_a + '" data-p9-dissolve-b="' + p.nation_b + '" title="' + esc(ui.t("p9Pact_dissolve")) + '">\u2715</button>' +
      "</div>").join("");
    const typeOpts = [0, 1, 2, 3, 4].map((t) => '<option value="' + t + '"' + (t === this.pactType ? " selected" : "") + ">" + esc(this.pactTypeLabel(t)) + "</option>").join("");
    const fb = this.pactFeedback;
    const body = `
      <div class="p9-pact-head"><span>${esc(ui.t("p9PactPair"))}</span><span>${esc(ui.t("p9PactType"))}</span><span>${esc(ui.t("p9PactAge"))}</span><span>${esc(ui.t("p9TributeFlow"))}</span><span></span></div>
      <div class="p9-pact-list" id="p9PactList" data-p9-pact-count="${pacts.length}">${rows || '<div class="p5-empty" data-p9-no-pacts>' + esc(ui.t("p9NoPacts")) + "</div>"}</div>
      <div class="p7-sub-head">${esc(ui.t("p9PactControls"))}</div>
      <div class="p9-pact-controls">
        <label class="rf-field"><span>${esc(ui.t("p9PactNationA"))}</span><select id="p9PactA" class="rf-select">${this._nationOptions(this.pactA)}</select></label>
        <label class="rf-field"><span>${esc(ui.t("p9PactNationB"))}</span><select id="p9PactB" class="rf-select">${this._nationOptions(this.pactB)}</select></label>
        <label class="rf-field"><span>${esc(ui.t("p9PactType"))}</span><select id="p9PactType" class="rf-select">${typeOpts}</select></label>
      </div>
      <div class="p6-btn-row"><button type="button" class="mini-btn p8-apply-btn" id="p9PactApplyBtn">${esc(ui.t("p9PactApply"))}</button></div>
      <div class="p9-note">${esc(ui.t("p9TributaryHint"))}</div>
      ${fb ? '<div class="p6-feedback ' + (fb.err ? "err" : "ok") + '" data-p9-pact-msg data-p9-code="' + fb.code + '">' + esc(fb.text) + "</div>" : ""}`;
    const badge = '<span class="p7-season-pill" data-p9-pact-badge>' + ui.fmtInt(pacts.length) + "</span>";
    return this._card("pact", "p9PactPanel", ui.t("p9PactTitle"), badge, body);
  }

  pactErrorKey(code) {
    return ({ [-1]: "p9PactErrHandle", [-2]: "p9PactErrInvalid", [-3]: "p9PactErrIncompatible", [-4]: "p9PactErrSame" })[code] || "p9PactErrHandle";
  }

  applyPact(a, b, type) {
    const ui = this.ui;
    const res = ui.sim.setDiplomaticPact ? ui.sim.setDiplomaticPact(a, b, type) : { ok: false, code: -1 };
    const code = res ? res.code : -1;
    if (res && res.ok) {
      const count = this._p9().diplomatic_pacts.length;
      const key = Number(type) === 0 ? "p9PactDissolved" : "p9PactOk";
      this.pactFeedback = { err: false, code, text: ui.t(key).replace("{a}", this._nationLabel(a)).replace("{b}", this._nationLabel(b)).replace("{type}", this.pactTypeLabel(type)).replace("{count}", ui.fmtInt(count)) };
      ui.viewport?.loadSnapshot?.(ui.sim.snapshot);
      ui.updateLiveViews();
      if (Number(type) !== 0) ui.onPhase9Event?.("pact_signed", 0.85);
    } else {
      this.pactFeedback = { err: true, code, text: ui.t(this.pactErrorKey(code)) };
      ui.renderDiplomacyTab();
    }
    return res;
  }

  // ------------------------------------------------------------------ 3. Militaer-Logistik & Nachschub-Inspektor
  militarySummary() {
    const p9 = this._p9();
    const provs = p9.provinces;
    const snapProvs = this.ui.sim?.snapshot?.provinces || [];
    let gar = 0, sup = 0, maxFront = 0, frontCount = 0, lowSupply = 0;
    for (const p of provs) {
      gar += Number(p.garrison_strength) || 0;
      sup += Number(p.supply_line_health) || 0;
      const fp = Number(p.frontline_pressure) || 0;
      if (fp > maxFront) maxFront = fp;
      if (fp > 0) frontCount++;
      if ((Number(p.supply_line_health) || 0) < 0.4) lowSupply++;
    }
    const list = provs.map((p) => ({ ...p, owner: Number(snapProvs[p.id]?.owner ?? -1) }));
    const fronts = list.filter((p) => p.frontline_pressure > 0).sort((a, b) => b.frontline_pressure - a.frontline_pressure || a.id - b.id).slice(0, 6);
    const low = list.filter((p) => !(p.frontline_pressure > 0)).sort((a, b) => a.supply_line_health - b.supply_line_health || a.id - b.id).slice(0, 6);
    const wars = Array.isArray(this.ui.sim?.metrics?.diplomacy?.wars) ? this.ui.sim.metrics.diplomacy.wars.length : 0;
    return {
      garrisonTotal: gar,
      avgSupply: provs.length ? sup / provs.length : 0,
      maxFront,
      frontCount,
      lowSupply,
      wars,
      pacts: p9.diplomatic_pacts.length,
      fronts,
      low,
    };
  }

  _provRow(p, kind) {
    const ui = this.ui;
    return '<button type="button" class="p9-prov-row" data-p9-focus="' + p.id + '" data-p9-prov-kind="' + kind + '" title="' + esc(ui.t("p9FocusHint")) + '">' +
      '<span class="p9-prov-id">#' + p.id + "</span>" +
      '<span class="p9-prov-nat">' + (p.owner >= 0 && p.owner !== 65535 ? this._nationTag(p.owner) : "\u2014") + "</span>" +
      '<span class="p9-prov-gar" title="' + esc(ui.t("p9Garrison")) + '">' + ui.fmtDec(p.garrison_strength, 1) + "</span>" +
      '<span class="p9-prov-sup" title="' + esc(ui.t("p9SupplyHealth")) + '">' + pct(ui, p.supply_line_health, 0) + "</span>" +
      '<span class="p9-prov-front" title="' + esc(ui.t("p9FrontPressure")) + '">' + pct(ui, p.frontline_pressure, 0) + "</span></button>";
  }

  militaryHtml() {
    const ui = this.ui;
    const vp = ui.viewport;
    const s = this.militarySummary();
    const stats = vp && typeof vp.getPhase9Stats === "function" ? vp.getPhase9Stats() : { garrisonCount: 0, frontCount: 0, pactCount: 0 };
    const vis = vp && typeof vp.getLayerVisibility === "function" ? vp.getLayerVisibility() : { military: true, pacts: true };
    const atlas = vp && typeof vp.getAtlasMode === "function" ? vp.getAtlasMode() : false;
    const cur = vp ? vp.overlay : "";
    const ovBtns = PHASE9_OVERLAYS.map((o) => '<button type="button" class="mini-btn p9-ov-btn' + (cur === o ? " active" : "") + '" data-p9-overlay="' + o + '" aria-pressed="' + (cur === o ? "true" : "false") + '">' + esc(ui.t("layer_" + o)) + "</button>").join("");
    const frontRows = s.fronts.map((p) => this._provRow(p, "front")).join("");
    const lowRows = s.low.map((p) => this._provRow(p, "low")).join("");
    const body = `
      <div class="kv-grid p6-kv-compact" id="p9MilSummary">
        <div class="kv"><span>${esc(ui.t("p9GarrisonTotal"))}</span><strong data-p9-mil="garrison">${ui.fmtDec(s.garrisonTotal, 1)}</strong></div>
        <div class="kv"><span>${esc(ui.t("p9AvgSupply"))}</span><strong data-p9-mil="supply">${pct(ui, s.avgSupply)}</strong></div>
        <div class="kv"><span>${esc(ui.t("p9MaxFront"))}</span><strong data-p9-mil="front">${pct(ui, s.maxFront)}</strong></div>
        <div class="kv"><span>${esc(ui.t("p9FrontProvinces"))}</span><strong data-p9-mil="frontprovs">${ui.fmtInt(s.frontCount)}</strong></div>
        <div class="kv"><span>${esc(ui.t("p9LowSupplyProvinces"))}</span><strong data-p9-mil="lowsupply">${ui.fmtInt(s.lowSupply)}</strong></div>
        <div class="kv"><span>${esc(ui.t("p9ActiveWars"))}</span><strong data-p9-mil="wars">${ui.fmtInt(s.wars)}</strong></div>
      </div>
      <div class="p9-gfx-stats" data-p9-gfx-stats data-p9-garrisons="${stats.garrisonCount}" data-p9-fronts="${stats.frontCount}" data-p9-pacts3d="${stats.pactCount}">${esc(ui.t("p9GfxStats"))}: ${esc(ui.t("p9LayerMilitary"))} ${ui.fmtInt(stats.garrisonCount)} / ${esc(ui.t("p9FrontsShort"))} ${ui.fmtInt(stats.frontCount)} \u00b7 ${esc(ui.t("p9LayerPacts"))} ${ui.fmtInt(stats.pactCount)}</div>
      <div class="p7-sub-head">${esc(ui.t("p9TopFronts"))}</div>
      <div class="p9-prov-list" id="p9FrontList">${frontRows || '<div class="p5-empty" data-p9-no-fronts>' + esc(ui.t("p9NoFronts")) + "</div>"}</div>
      <div class="p7-sub-head">${esc(ui.t("p9LowestSupply"))}</div>
      <div class="p9-prov-list" id="p9LowSupplyList">${lowRows}</div>
      <div class="p7-sub-head">${esc(ui.t("p9LayersTitle"))}</div>
      <label class="p8-check"><input type="checkbox" id="p9MilitaryLayerChk" ${vis.military !== false ? "checked" : ""}> <span>${esc(ui.t("p9MilitaryLayer"))}</span></label>
      <label class="p8-check"><input type="checkbox" id="p9PactsLayerChk" ${vis.pacts !== false ? "checked" : ""}> <span>${esc(ui.t("p9PactsLayer"))}</span></label>
      <label class="p8-check"><input type="checkbox" id="p9AtlasChk" ${atlas ? "checked" : ""}> <span>${esc(ui.t("p9AtlasMode"))}</span></label>
      <div class="p7-sub-head">${esc(ui.t("p9OverlaysTitle"))}</div>
      <div class="p6-btn-row p9-ov-row">${ovBtns}</div>`;
    return this._card("mil", "p9MilitaryPanel", ui.t("p9MilTitle"), '<span class="p7-season-pill" data-p9-front-badge>' + pct(ui, s.maxFront, 0) + "</span>", body);
  }

  bind(host) {
    const ui = this.ui;
    const root = host.querySelector("#p9Cockpit");
    if (!root) return;
    root.querySelectorAll("details[data-p9-card]").forEach((d) => {
      d.addEventListener("toggle", () => { this.open[d.dataset.p9Card] = d.open; });
    });
    root.querySelector("#p9InstNation")?.addEventListener("change", (e) => {
      this.nation = Number(e.target.value);
      this.draftMode = null;
      this.reformFeedback = null;
      ui.renderDiplomacyTab();
    });
    root.querySelectorAll("button.p9-mode").forEach((b) => {
      b.addEventListener("click", () => {
        this.draftSlot = Number(b.dataset.p9Slot);
        this.draftMode = Number(b.dataset.p9Mode);
        this.reformFeedback = null;
        ui.renderDiplomacyTab();
      });
    });
    root.querySelector("#p9ReformBtn")?.addEventListener("click", (e) => {
      const btn = e.currentTarget;
      const nid = this._activeNation();
      if (nid === null) return;
      this.applyReform(nid, Number(btn.dataset.p9ReformSlot), Number(btn.dataset.p9ReformMode));
    });
    root.querySelector("#p9PactA")?.addEventListener("change", (e) => { this.pactA = Number(e.target.value); this.pactFeedback = null; ui.renderDiplomacyTab(); });
    root.querySelector("#p9PactB")?.addEventListener("change", (e) => { this.pactB = Number(e.target.value); this.pactFeedback = null; ui.renderDiplomacyTab(); });
    root.querySelector("#p9PactType")?.addEventListener("change", (e) => { this.pactType = Number(e.target.value); });
    root.querySelector("#p9PactApplyBtn")?.addEventListener("click", () => {
      const t = Number(root.querySelector("#p9PactType")?.value ?? this.pactType);
      this.pactType = t;
      this.applyPact(Number(this.pactA), Number(this.pactB), t);
    });
    root.querySelectorAll("[data-p9-dissolve-a]").forEach((b) => {
      b.addEventListener("click", () => {
        this.pactA = Number(b.dataset.p9DissolveA);
        this.pactB = Number(b.dataset.p9DissolveB);
        this.applyPact(this.pactA, this.pactB, 0);
      });
    });
    root.querySelectorAll("[data-p9-focus]").forEach((b) => {
      b.addEventListener("click", () => {
        const pid = Number(b.dataset.p9Focus);
        const vp = ui.viewport;
        if (vp && typeof vp.focusProvinceSmooth === "function") vp.focusProvinceSmooth(pid, 700);
        else vp?.focusProvince?.(pid, 700);
      });
    });
    root.querySelector("#p9MilitaryLayerChk")?.addEventListener("change", (e) => { ui.viewport?.setLayerVisibility?.("military", e.target.checked); ui.renderDiplomacyTab(); });
    root.querySelector("#p9PactsLayerChk")?.addEventListener("change", (e) => { ui.viewport?.setLayerVisibility?.("pacts", e.target.checked); ui.renderDiplomacyTab(); });
    root.querySelector("#p9AtlasChk")?.addEventListener("change", (e) => { ui.viewport?.setAtlasMode?.(e.target.checked); ui.renderDiplomacyTab(); });
    root.querySelectorAll("[data-p9-overlay]").forEach((b) => {
      b.addEventListener("click", () => {
        ui.viewport?.setOverlay?.(b.dataset.p9Overlay);
        ui._syncViewportButtons?.();
        ui.renderDiplomacyTab();
      });
    });
  }
}
