// main.js — Inselkronik Studio v31.0 Entry Point (Phase 4 + UI-v2: WASM + WebGL2 + StudioAudio + A/B Lab)
import { getInitialLang } from "./i18n.js";
import { SimAdapter } from "./sim_adapter.js";
import { ViewportAdapter, ALL_LAYERS } from "./viewport_adapter.js";
import { StudioAudio } from "./studio_audio.js";
import { StudioUI } from "./studio_ui.js";
import { attachPhase21ToStudio } from "./phase21_ui.js";
import { attachPhase22ToStudio } from "./phase22_ui.js";
import { attachPhase23ToStudio } from "./phase23_studio.js";
import { attachPhase24ToStudio } from "./phase24_studio.js";
import { attachPhase25ToStudio } from "./phase25_ui.js";
import { attachPhase26ToStudio } from "./phase26_ui.js";
import { attachPhase27ToStudio } from "./phase27_ui.js";
import { attachPhase28ToStudio } from "./phase28_ui.js";
import { startP28NewWorld } from "./phase28_adapter.js";
import { createPhase30Configurator } from "./phase30_ui.js";
import { createPhase30Play } from "./phase30_play.js";
import { attachPhase30Overlays } from "./phase30_overlays.js";
import { setP26Mode, supportsP26 } from "./phase26_adapter.js";
import { startP27NewWorld } from "./phase27_adapter.js";

const consoleErrors = [];
window.__errors = consoleErrors;
window.addEventListener("error", (e) => consoleErrors.push("error: " + e.message));
window.addEventListener("unhandledrejection", (e) => consoleErrors.push("rejection: " + (e.reason?.message || e.reason)));

// Chunk 96: Klangwerk Phase-7 — Jahreszeit, Wetter & Epoche nach jedem Snapshot/Takt setzen (defensiv).
function syncPhase7Audio(ui, audio) {
  if (ui && typeof ui.syncPhase7Audio === "function") { ui.syncPhase7Audio(); return; }
  const sim = ui?.sim;
  if (!sim || typeof sim.getClimateSummary !== "function") return;
  const climate = sim.getClimateSummary();
  if (typeof audio.setSeason === "function") audio.setSeason(climate.season_index);
  if (typeof audio.setWeather === "function") {
    const events = climate.climate_events || [];
    const primary = events.length ? events.reduce((b, e) => (e.intensity > b.intensity ? e : b), events[0]) : null;
    audio.setWeather(primary ? primary.kind : "none", primary ? primary.intensity : 0);
  }
  if (typeof audio.setEpoch === "function" && ui.viewport && typeof ui.viewport.getEpochIndex === "function") {
    audio.setEpoch(ui.viewport.getEpochIndex());
  }
}

async function boot() {
  const [schemaResp, scenariosResp] = await Promise.all([
    fetch("../schema/config_schema.json"),
    fetch("../schema/starter_scenarios.json").catch(() => null),
  ]);
  if (!schemaResp.ok) throw new Error("Could not load config_schema.json");
  const schema = await schemaResp.json();
  let starterScenarios = [];
  if (scenariosResp && scenariosResp.ok) {
    try {
      const scData = await scenariosResp.json();
      if (Array.isArray(scData?.scenarios)) starterScenarios = scData.scenarios;
    } catch (_) { /* optional */ }
  }

  const sim = new SimAdapter(schema);
  await sim.init("../wasm/inselkronik_sim.wasm");

  const viewport = new ViewportAdapter();
  const audio = new StudioAudio(); // Default-Mute = true, kein AudioContext vor Nutzerklick
  const canvas = document.getElementById("mapCanvas");
  const ui = new StudioUI({ schema, sim, viewport, audio, starterScenarios, initialLang: getInitialLang() });

  viewport.mount(canvas, {
    onHoverProvince: (pid) => {
      const el = document.getElementById("hoverBadge");
      const prov = pid === null || pid === undefined ? null : sim.snapshot?.provinces?.[pid];
      if (!prov) el.textContent = "—";
      else el.textContent = `#${pid} (R${prov.owner + 1})`;
    },
    onSelectProvince: (pid) => {
      if (pid !== null && pid !== undefined && pid >= 0) {
        audio.playSfx("selectProvince");
        ui.selectInspectorTab("province");
      }
      ui.renderProvinceInspector();
      if (pid !== null && pid !== undefined && pid >= 0) {
        ui.phase21?.openForProvince(pid);
      } else {
        ui.phase21?.closeProvinceSpotlight();
      }
    },
  });

  viewport.setLanguage(ui.lang);
  // Chunk 97: Kartenwerk Phase-7 — Jahreszeit, Wetter-Atmosphaere & 3D-Monumente aus der Simulation an die Karte
  viewport.bindPhase7Sim(sim);
  // Chunk 101: Kartenwerk Phase 8 — 3D-Infrastruktur, Stadtstufen & Analyse-Overlays aus der Simulation
  viewport.bindPhase8Sim(sim);
  // Chunk 105: Kartenwerk Phase 9 — Garnisonen, Fronten, Paktboegen & Institutionen-/Korruptions-/Nachschub-Overlays
  viewport.bindPhase9Sim(sim);
  // Chunk 109: Kartenwerk Phase 10 — Oekologie, Kultur-Overlays & Kamera-Kino
  viewport.bindPhase10Sim(sim);
  // Chunk 112: Kartenwerk Phase 11 — Finanzen, 3D-Seehandel/Haefen & Tech-Overlays
  viewport.bindPhase11Sim(sim);
  // Chunk 115: Kartenwerk Phase 12 — 3D-Staedte, Migrationsstroeme & Demografie-Overlays (defensiv, falls Engine noch v11)
  if (typeof viewport.bindPhase12Sim === "function") viewport.bindPhase12Sim(sim);
  // Chunk 119: Kartenwerk Phase 13 — Kraftwerke, Verbundnetz, Megaprojekte & Overlays 26-28
  if (typeof viewport.bindPhase13Sim === "function") viewport.bindPhase13Sim(sim);
  // Chunk 122: Kartenwerk Phase 14 — Katastrophenherde, Zivilschutz, Hilfseinsätze & Overlays 29-31
  if (typeof viewport.bindPhase14Sim === "function") viewport.bindPhase14Sim(sim);
  if (typeof viewport.bindPhase14Audio === "function") viewport.bindPhase14Audio(audio);
  // Chunk 125: Kartenwerk Phase 15 — 3D-Relais, Cyber-Schilde, Signalbögen & Overlays 32-34
  if (typeof viewport.bindPhase15Sim === "function") viewport.bindPhase15Sim(sim);
  if (typeof viewport.bindPhase15Audio === "function") viewport.bindPhase15Audio(audio);
  // Chunk 128: Kartenwerk Phase 16 — Gesundheitswesen, Ausbrüche, Kampagnen & Overlays 35-37
  if (typeof viewport.bindPhase16Sim === "function") viewport.bindPhase16Sim(sim);
  if (typeof viewport.bindPhase16Audio === "function") viewport.bindPhase16Audio(audio);
  if (typeof viewport.bindPhase17Sim === "function") viewport.bindPhase17Sim(sim);
  if (typeof viewport.bindPhase17Audio === "function") viewport.bindPhase17Audio(audio);
  if (typeof viewport.bindPhase18Sim === "function") viewport.bindPhase18Sim(sim);
  if (typeof viewport.bindPhase18Audio === "function") viewport.bindPhase18Audio(audio);
  // Studio v27.0: new worlds use generations from tick 0.
  if(supportsP26(sim))setP26Mode(sim,1);
  // Studio v28.0: new worlds use cultural diffusion from tick 0.
  startP27NewWorld(sim);
  startP28NewWorld(sim);
  // Step 4 ticks (1 year) at startup so routes & markets are immediately alive
  sim.step(4);
  viewport.loadSnapshot(sim.snapshot);
  viewport.syncBattlesFromMetrics(sim.metrics, sim.snapshot);
  ui.init();
  const phase21 = attachPhase21ToStudio(ui, viewport);
  const phase22 = attachPhase22ToStudio(ui, viewport);
  const phase23 = attachPhase23ToStudio(ui, viewport);
  const phase24 = attachPhase24ToStudio(ui, sim, viewport);
  const phase25 = attachPhase25ToStudio(ui, sim);
  window.__phase25 = phase25;
  const phase26 = attachPhase26ToStudio(ui, sim);
  window.__phase26 = phase26;
  const phase27 = attachPhase27ToStudio(ui, sim);
  window.__phase27 = phase27;
  const phase28 = attachPhase28ToStudio(ui, sim);
  window.__phase28 = phase28;
  ui.phase30Config = createPhase30Configurator(ui);
  window.__phase30Config = ui.phase30Config;
  ui.phase30Play = createPhase30Play(ui);
  window.__phase30Play = ui.phase30Play;
  ui.phase30Map = attachPhase30Overlays(ui);
  window.__phase30Map = ui.phase30Map;

  // Tab-Sichtbarkeit: bei verstecktem Tab temporär stummschalten, bei Rückkehr wiederherstellen
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (!audio.isMuted()) audio.setMuted(true);
    } else if (ui.userAudioEnabled) {
      audio.setMuted(false);
    }
  });

  let speed = 0; // 0 = paused, 1 = 1x, 4 = 4x, 16 = 16x
  let accumMs = 0;
  let lastFrame = performance.now();

  ui.onSpeedChange = (sp) => { speed = sp; };
  ui.onStep = (ticks) => {
    sim.step(ticks);
    viewport.loadSnapshot(sim.snapshot);
    viewport.syncBattlesFromMetrics(sim.metrics, sim.snapshot);
    ui.updateLiveViews();
        syncPhase7Audio(ui, audio);
  };

  function loop(now) {
    const dt = Math.min(200, now - lastFrame);
    lastFrame = now;
    if (speed > 0) {
      accumMs += dt;
      const interval = speed === 1 ? 350 : speed === 4 ? 120 : 45;
      if (accumMs >= interval) {
        accumMs = 0;
        const stepCount = speed === 16 ? 2 : 1;
        sim.step(stepCount);
        viewport.loadSnapshot(sim.snapshot);
        viewport.syncBattlesFromMetrics(sim.metrics, sim.snapshot);
        ui.updateLiveViews();
        syncPhase7Audio(ui, audio);
      }
    }
    // Chunk 102: Zoom-abhaengige Klangtiefe (auch bei Kamerafahrten ohne Simulations-Takt)
    ui.syncPhase8CameraZoom?.();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // Chunk 102: gemessene Unterkante des HUD-Stapels (Layer- + Epochen-Leiste) -> Werkzeug-Docks darunter platzieren
  const topHud = document.getElementById("vpTopHud");
  const vpWrap = document.querySelector(".viewport-wrap");
  const syncTopHud = () => {
    if (!topHud || !vpWrap) return;
    const bottom = topHud.offsetTop + topHud.offsetHeight + 8;
    vpWrap.style.setProperty("--vp-top-hud-bottom", Math.ceil(bottom) + "px");
  };
  syncTopHud();
  if (topHud && typeof ResizeObserver === "function") new ResizeObserver(syncTopHud).observe(topHud);
  window.addEventListener("resize", syncTopHud);
  window.addEventListener("resize", () => viewport.resize());
  window.addEventListener("keydown", (e) => {
    if (e.target && ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
    const keyIdx = e.key === "0" ? 9 : e.key === "-" ? 10 : (Number(e.key) - 1);
    if (keyIdx >= 0 && keyIdx < ALL_LAYERS.length) {
      viewport.setOverlay(ALL_LAYERS[keyIdx]);
      ui._syncViewportButtons();
    } else if (e.code === "Space") {
      e.preventDefault();
      speed = speed > 0 ? 0 : 1;
      ui.setActiveSpeedButton(speed);
    } else if (e.key === "r" || e.key === "R") {
      viewport.setCameraPreset("overview");
    }
  });

  window.__studio = {
    schema, sim, viewport, ui, audio, phase21, phase22, phase23, phase24, getErrors: () => consoleErrors,
    // Chunk 101: Phase-8-Testhooks (Wirtschaft, Infrastruktur, Demografie, 3D-Grafik)
    // Chunk 102: Klangwerk Phase-8 Testhooks
    phase8Audio: {
      sync: () => ui.syncPhase8Audio(),
      syncZoom: () => ui.syncPhase8CameraZoom(true),
      getActivity: () => (typeof audio.getInfrastructureActivity === "function" ? audio.getInfrastructureActivity() : null),
      getCameraZoom: () => (typeof audio.getCameraZoom === "function" ? audio.getCameraZoom() : null),
      getNormZoom: () => ui.phase8CameraZoom ?? null,
      getEvents: () => [...(ui.phase8AudioEvents || [])],
      playEvent: (kind) => audio.playEvent(kind),
    },
    phase8: {
      buildInfrastructure: (pid, lvl) => { const r = sim.buildInfrastructure(pid, lvl); viewport.loadSnapshot(sim.snapshot); ui.updateLiveViews(); return r; },
      setSectorPolicy: (nid, sid, sub, tar) => { const r = sim.setSectorPolicy(nid, sid, sub, tar); viewport.loadSnapshot(sim.snapshot); ui.updateLiveViews(); return r; },
      getInfrastructure: () => sim.getInfrastructure(),
      getSupplyChains: () => sim.getSupplyChains(),
      getSectorPolicies: () => sim.getSectorPolicies(),
      getDemographics: () => sim.getDemographics(),
      setOverlay: (id) => { viewport.setOverlay(id); ui._syncViewportButtons(); return viewport.overlay; },
      focusProvince: (pid, ms = 700) => viewport.focusProvince(pid, Number(ms)),
      getPhase8Stats: () => viewport.getPhase8Stats(),
      getPhase8GraphicsState: () => viewport.getPhase8GraphicsState(),
    },
    // Chunk 105: Phase-9-Testhooks (Institutionen, Paktwerk, Militaer-Logistik, 3D-Grafik, Audio)
    phase9: {
      hasPhase9: () => sim.hasPhase9(),
      setInstitution: (nid, slot, mode) => { const r = sim.setInstitution(nid, slot, mode); if (r.ok) { viewport.loadSnapshot(sim.snapshot); ui.updateLiveViews(); ui.onPhase9Event("institution_reform"); } return r; },
      setDiplomaticPact: (a, b, t) => { const r = sim.setDiplomaticPact(a, b, t); if (r.ok) { viewport.loadSnapshot(sim.snapshot); ui.updateLiveViews(); if (Number(t) !== 0) ui.onPhase9Event("pact_signed", 0.85); } return r; },
      getPhase9Metrics: () => sim.getPhase9Metrics(),
      getProvincePhase9: (pid) => sim.getProvincePhase9(pid),
      setOverlay: (id) => { viewport.setOverlay(id); ui._syncViewportButtons(); return viewport.overlay; },
      setAtlasMode: (on) => viewport.setAtlasMode(on),
      getAtlasMode: () => viewport.getAtlasMode(),
      setLayerVisibility: (k, v) => viewport.setLayerVisibility(k, v),
      getLayerVisibility: () => viewport.getLayerVisibility(),
      getPhase9Stats: () => viewport.getPhase9Stats(),
      getPhase9GraphicsState: () => viewport.getPhase9GraphicsState(),
      getTension: () => ui.computeGeopoliticalTension(),
      getAudioTension: () => (typeof audio.getGeopoliticalTension === "function" ? audio.getGeopoliticalTension() : null),
      getEvents: () => [...(ui.phase9AudioEvents || [])],
      openPanel: () => { ui.selectInspectorTab("diplomacy"); ui.renderDiplomacyTab(); const el = document.getElementById("p9Cockpit"); el?.scrollIntoView({ block: "start" }); return Boolean(el); },
    },
    // Chunk 109: Phase-10-Testhooks (Kulturpolitik, Oekologie, Szenario-Editor, Kamera-Kino, Epochen-Report, Audio)
    phase10: {
      hasPhase10: () => sim.hasPhase10(),
      getPhase10: () => sim.getPhase10(),
      getNationCulture: (nid) => sim.getNationCulture(nid),
      getProvinceEcology: (pid) => sim.getProvinceEcology(pid),
      setCulturePolicy: (nid, slot, mode) => ui.phase10CultureEditor.applyCulturePolicy(nid, slot, mode),
      editProvinceOwner: (pid, nid) => ui.phase10CultureEditor.applyProvinceOwner(pid, nid),
      triggerScenarioEvent: (ev, target) => ui.phase10CultureEditor.triggerEvent(ev, target),
      setEcologyFXVisible: (v) => viewport.setEcologyFXVisible(v),
      isEcologyFXVisible: () => viewport.isEcologyFXVisible(),
      getCameraPose: () => viewport.getCameraPose(),
      saveBookmark: (name) => ui.phase10CultureEditor.saveCurrentBookmark(name),
      getBookmarks: () => viewport.getCameraBookmarks(),
      flyToBookmark: (id, ms) => ui.phase10CultureEditor.flyToBookmark(id, ms),
      toggleTour: (v) => ui.phase10CultureEditor.toggleCameraTour(v),
      getTour: () => viewport.getCameraTour(),
      getStats: () => viewport.getPhase10Stats(),
      exportScenario: (dl = false) => ui.phase10CultureEditor.exportScenarioJson(dl),
      exportReport: (fmt = "json", dl = false) => ui.phase10CultureEditor.exportEpochReport(fmt, dl),
      getMood: () => ui.computePhase10AudioMood(),
      getEvents: () => [...(ui.phase10AudioEvents || [])],
      playEvent: (kind, intensity) => ui.onPhase10Event(kind, intensity),
      openPanel: () => { ui.selectInspectorTab("culture"); ui.renderCultureTab(); const el = document.getElementById("p10Cockpit"); el?.scrollIntoView({ block: "start" }); return Boolean(el); },
    },
    // Chunk 112: Phase-11-Testhooks (Finanzsystem, Seehandel/Haefen, 3x4-Tech-Baum, Overlays 20-22, Audio)
    phase11: {
      hasPhase11: () => sim.hasPhase11(),
      getPhase11: () => sim.getPhase11(),
      getNationFinance: (nid) => sim.getNationFinance(nid),
      getProvincePort: (pid) => sim.getProvincePort(pid),
      setMonetaryPolicy: (nid, slot, mode) => { ui.phase11FinanceTech.nationId = Number(nid) || 0; return ui.phase11FinanceTech.applyMonetaryPolicy(slot, mode); },
      upgradePort: (pid) => ui.phase11FinanceTech.upgradePort(pid),
      setResearchFocus: (nid, br) => { ui.phase11FinanceTech.nationId = Number(nid) || 0; return ui.phase11FinanceTech.applyResearchFocus(br); },
      setOverlay: (id) => { viewport.setOverlay(id); ui._syncViewportButtons(); return viewport.overlay; },
      setMaritimeVisible: (v) => viewport.setMaritimeVisible(v),
      isMaritimeVisible: () => viewport.isMaritimeVisible(),
      getMaritimeRoutes: () => viewport.getMaritimeRoutes(),
      getStats: () => viewport.getPhase11Stats(),
      getAudioMood: () => (typeof audio.getFinanceMaritimeMood === "function" ? audio.getFinanceMaritimeMood() : null),
      getEvents: () => [...(ui.phase11AudioEvents || [])],
      openPanel: () => { ui.selectInspectorTab("finance"); ui.renderFinanceTab(); return Boolean(document.getElementById("p11Cockpit")); },
    },
    // Chunk 115: Phase-12-Testhooks (Demografie, 5 Klassen, 4x4 Sozialpolitik, Stadtprojekte, Overlays 23-25, Layer demographics, Audio)
    phase12: {
      hasPhase12: () => sim.hasPhase12(),
      getPhase12: () => sim.getPhase12(),
      getNationDemographics: (nid) => sim.getNationDemographics(nid),
      getProvinceDemographics: (pid) => sim.getProvinceDemographics(pid),
      setSocialPolicy: (nid, slot, mode) => { ui.phase12Demographics.nationId = Number(nid) || 0; return ui.phase12Demographics.applySocialPolicy(slot, mode); },
      fundUrbanProject: (pid, kind) => ui.phase12Demographics.fundUrbanProject(pid, kind),
      setOverlay: (id) => { viewport.setOverlay(id); ui._syncViewportButtons(); return viewport.overlay; },
      setDemographicsVisible: (v) => viewport.setDemographicsVisible(v),
      isDemographicsVisible: () => viewport.isDemographicsVisible(),
      getDemographicState: () => viewport.getDemographicState(),
      getOverlayData: () => viewport.getPhase12OverlayData(),
      getStats: () => viewport.getPhase12Stats(),
      hasGraphics: () => viewport.hasPhase12Graphics(),
      getAudioMood: () => (typeof audio.getDemographicMood === "function" ? audio.getDemographicMood() : null),
      getEvents: () => [...(ui.phase12AudioEvents || [])],
      openPanel: () => { ui.selectInspectorTab("society"); ui.renderSocietyTab(); return Boolean(document.getElementById("p12Cockpit")); },
    },
    // Chunk 119: Phase-13-Testhooks (Energie, Kraftwerke, Verbundnetz, Megaprojekte, 4x4 Energiepolitik, Overlays 26-28, Layer energy, Audio)
    phase13: {
      hasPhase13: () => sim.hasPhase13(),
      getPhase13: () => sim.getPhase13(),
      getNationEnergy: (nid) => sim.getNationEnergy(nid),
      getProvinceEnergy: (pid) => sim.getProvinceEnergy(pid),
      buildPowerPlant: (pid, kind) => ui.phase13Energy.buildPowerPlant(pid, kind),
      startMegaproject: (nid, pid, kind) => { ui.phase13Energy.nationId = Number(nid) || 0; return ui.phase13Energy.startMegaproject(pid, kind); },
      setEnergyPolicy: (nid, slot, mode) => { ui.phase13Energy.nationId = Number(nid) || 0; return ui.phase13Energy.applyEnergyPolicy(slot, mode); },
      setOverlay: (id) => { viewport.setOverlay(id); ui._syncViewportButtons(); return viewport.overlay; },
      setEnergyVisible: (v) => viewport.setEnergyVisible(v),
      isEnergyVisible: () => viewport.isEnergyVisible(),
      getEnergyGridState: () => viewport.getEnergyGridState(),
      getOverlayData: () => viewport.getPhase13OverlayData(),
      getStats: () => viewport.getPhase13Stats(),
      hasGraphics: () => viewport.hasPhase13Graphics(),
      getAudioMood: () => (typeof audio.getEnergyMood === "function" ? audio.getEnergyMood() : null),
      getEvents: () => [...(ui.phase13AudioEvents || [])],
      openPanel: () => { ui.selectInspectorTab("energy"); ui.renderEnergyTab(); return Boolean(document.getElementById("pane-energy")); },
    },
    // Chunk 122: Phase-14-Testhooks (Katastrophen, Zivilschutz, Sofort-Einsätze, 4x4 Zivilschutz-Politik, Overlays 29-31, Layer crisis, Audio)
    phase14: {
      hasPhase14: () => sim.hasPhase14(),
      getPhase14: () => sim.getPhase14(),
      getNationCrisis: (nid) => sim.getNationCrisis(nid),
      getProvinceCrisis: (pid) => sim.getProvinceCrisis(pid),
      buildResilience: (pid, kind) => ui.phase14Crisis.buildResilience(pid, kind),
      dispatchRelief: (nid, pid, kind) => { ui.phase14Crisis.nationId = Number(nid) || 0; return ui.phase14Crisis.dispatchRelief(pid, kind); },
      setCrisisPolicy: (nid, slot, mode) => { ui.phase14Crisis.nationId = Number(nid) || 0; return ui.phase14Crisis.applyCrisisPolicy(slot, mode); },
      selectProvince: (pid) => { ui.phase14Crisis.selectProvince(pid, true); return ui.phase14Crisis.selectedProv; },
      setOverlay: (id) => { viewport.setOverlay(id); ui._syncViewportButtons(); return viewport.overlay; },
      setCrisisState: (h, r, o) => viewport.setCrisisState(h, r, o),
      getCrisisState: () => viewport.getCrisisState(),
      setCrisisLayerVisible: (v) => viewport.setCrisisLayerVisible(v),
      setLayerVisible: (k, v) => viewport.setLayerVisible(k, v),
      isCrisisLayerVisible: () => viewport.isCrisisLayerVisible(),
      getOverlayData: () => viewport.getPhase14OverlayData(),
      getStats: () => viewport.getPhase14Stats(),
      hasGraphics: () => viewport.hasPhase14Graphics(),
      getAudioMood: () => (typeof audio.getCrisisMood === "function" ? audio.getCrisisMood() : null),
      getEvents: () => [...(ui.phase14AudioEvents || [])],
      detectEvents: () => sim.detectPhase14Events(),
      openPanel: () => { ui.selectInspectorTab("crisis"); ui.renderCrisisTab(); return Boolean(document.getElementById("pane-crisis")); },
    },
    // Chunk 125: Phase-15-Testhooks (Medien, Vertrauen, Cybersicherheit, Aufklärung, 4x4 Informationspolitik, Overlays 32-34, Layer intel, Audio)
    phase15: {
      hasPhase15: () => sim.hasPhase15(),
      getPhase15: () => sim.getPhase15(),
      getNationInfo: (nid) => sim.getNationInfo(nid),
      getProvinceInfo: (pid) => sim.getProvinceInfo(pid),
      buildInfoInfra: (pid, kind) => ui.phase15Intel.buildInfoInfra(pid, kind),
      launchIntelOp: (nid, tid, kind) => { ui.phase15Intel.nationId = Number(nid) || 0; ui.phase15Intel.targetNationId = Number(tid); return ui.phase15Intel.launchIntelOp(Number(tid), kind); },
      setInfoPolicy: (nid, slot, mode) => { ui.phase15Intel.nationId = Number(nid) || 0; return ui.phase15Intel.applyInfoPolicy(slot, mode); },
      selectProvince: (pid) => { ui.phase15Intel.selectProvince(pid, true); return ui.phase15Intel.selectedProv; },
      setOverlay: (id) => { viewport.setOverlay(id); ui._syncViewportButtons(); return viewport.overlay; },
      setInfoState: (s, o, m) => viewport.setInfoState(s, o, m),
      getInfoState: () => viewport.getInfoState(),
      setIntelLayerVisible: (v) => viewport.setIntelLayerVisible(v),
      setLayerVisible: (k, v) => viewport.setLayerVisible(k, v),
      isIntelLayerVisible: () => viewport.isIntelLayerVisible(),
      getOverlayData: () => viewport.getPhase15OverlayData(),
      getStats: () => viewport.getPhase15Stats(),
      hasGraphics: () => viewport.hasPhase15Graphics(),
      getAudioMood: () => (typeof audio.getInfoMood === "function" ? audio.getInfoMood() : null),
      getEvents: () => [...(ui.phase15AudioEvents || [])],
      detectEvents: () => sim.detectPhase15Events(),
      openPanel: () => { ui.selectInspectorTab("intel"); ui.renderIntelTab(); return Boolean(document.getElementById("pane-intel")); },
    },
    // Chunk 128: Phase-16-Testhooks (Gesundheitswesen, Epidemiologie, Biotech, 4x4 Gesundheitspolitik, Overlays 35-37, Layer health, Audio)
    phase16: {
      hasPhase16: () => sim.hasPhase16(),
      getPhase16: () => sim.getPhase16(),
      getNationHealth: (nid) => sim.getNationHealth(nid),
      buildHealthInfra: (pid, kind) => ui.phase16Health.buildHealthInfra(pid, kind),
      launchHealthCampaign: (nid, kind, tpid = -1) => { ui.phase16Health.nationId = Number(nid) || 0; return ui.phase16Health.launchHealthCampaign(kind, tpid); },
      setHealthPolicy: (nid, slot, mode) => { ui.phase16Health.nationId = Number(nid) || 0; return ui.phase16Health.applyHealthPolicy(slot, mode); },
      selectProvince: (pid) => { ui.phase16Health.selectProvince(pid, true); return ui.phase16Health.selectedProv; },
      setOverlay: (id) => { viewport.setOverlay(id); ui._syncViewportButtons(); return viewport.overlay; },
      setHealthState: (s, o, c) => viewport.setHealthState(s, o, c),
      getHealthState: () => viewport.getHealthState(),
      setHealthLayerVisible: (v) => viewport.setHealthLayerVisible(v),
      setLayerVisible: (k, v) => viewport.setLayerVisible(k, v),
      isHealthLayerVisible: () => viewport.isHealthLayerVisible(),
      getOverlayData: () => viewport.getPhase16OverlayData(),
      getStats: () => viewport.getPhase16Stats(),
      hasGraphics: () => viewport.hasPhase16Graphics(),
      getAudioMood: () => (typeof audio.getHealthMood === "function" ? audio.getHealthMood() : null),
      getEvents: () => [...(ui.phase16AudioEvents || [])],
      detectEvents: () => sim.detectPhase16Events(),
      openPanel: () => { ui.selectInspectorTab("health"); ui.renderHealthTab(); return Boolean(document.getElementById("pane-health")); },
    },
    // Phase 17: Rechtsstaat, Justiz, Kriminalität & Korruption (Overlays 38-40, Layer justice, Audio)
    phase17: {
      hasPhase17: () => sim.hasPhase17(),
      getPhase17: () => sim.getPhase17(),
      getNationJustice: (nid) => sim.getNationJustice(nid),
      buildJusticeInfra: (pid, kind) => ui.phase17Justice.buildJusticeInfra(pid, kind),
      launchJusticeOp: (nid, kind, tpid = -1) => { ui.phase17Justice.nationId = Number(nid) || 0; return ui.phase17Justice.launchJusticeOp(kind, tpid); },
      setJusticePolicy: (nid, slot, mode) => { ui.phase17Justice.nationId = Number(nid) || 0; return ui.phase17Justice.applyJusticePolicy(slot, mode); },
      selectProvince: (pid) => { ui.phase17Justice.selectProvince(pid, true); return ui.phase17Justice.selectedProv; },
      setOverlay: (id) => { viewport.setOverlay(id); ui._syncViewportButtons(); return viewport.overlay; },
      setJusticeState: (s, sc, op) => viewport.setJusticeState(s, sc, op),
      getJusticeState: () => viewport.getJusticeState(),
      setJusticeLayerVisible: (v) => viewport.setJusticeLayerVisible(v),
      isJusticeLayerVisible: () => viewport.isJusticeLayerVisible(),
      getOverlayData: () => viewport.getPhase17OverlayData(),
      getStats: () => viewport.getPhase17Stats(),
      hasGraphics: () => viewport.hasPhase17Graphics(),
      getAudioMood: () => (typeof audio.getJusticeMood === "function" ? audio.getJusticeMood() : null),
      getEvents: () => [...(ui.phase17AudioEvents || [])],
      detectEvents: () => sim.detectPhase17Events(),
      openPanel: () => { ui.selectInspectorTab("justice"); ui.renderJusticeTab(); return Boolean(document.getElementById("pane-justice")); },
    },
    // Phase 18: Bildung, Wissenschaft, Universitäten & Raumfahrt (Overlays 41-43, Layer science, Audio)
    phase18: {
      hasPhase18: () => sim.hasPhase18(),
      getPhase18: () => sim.getPhase18(),
      getNationScience: (nid) => sim.getNationScience(nid),
      buildScienceInfra: (pid, kind) => ui.phase18Science.buildScienceInfra(pid, kind),
      launchScienceMission: (nid, kind, tpid = -1) => { ui.phase18Science.nationId = Number(nid) || 0; return ui.phase18Science.launchScienceMission(kind, tpid); },
      setSciencePolicy: (nid, slot, mode) => { ui.phase18Science.nationId = Number(nid) || 0; return ui.phase18Science.applySciencePolicy(slot, mode); },
      selectProvince: (pid) => { ui.phase18Science.selectProvince(pid, true); return ui.phase18Science.selectedProv; },
      setOverlay: (id) => { viewport.setOverlay(id); ui._syncViewportButtons(); return viewport.overlay; },
      setScienceData: (s, m, a) => viewport.setScienceData(s, m, a),
      getScienceData: () => viewport.getScienceData(),
      setScienceLayerVisible: (v) => viewport.setScienceLayerVisible(v),
      isScienceLayerVisible: () => viewport.isScienceLayerVisible(),
      getOverlayData: () => viewport.getPhase18OverlayData(),
      getStats: () => viewport.getPhase18Stats(),
      hasGraphics: () => viewport.hasPhase18Graphics(),
      getAudioMood: () => (typeof audio.getScienceMood === "function" ? audio.getScienceMood() : null),
      getEvents: () => [...(ui.phase18AudioEvents || [])],
      detectEvents: () => sim.detectPhase18Events(),
      openPanel: () => { ui.selectInspectorTab("science"); ui.renderScienceTab(); return Boolean(document.getElementById("pane-science")); },
    },
  };
  window.dispatchEvent(new Event("inselkronik:ready"));
}

boot().catch((err) => {
  consoleErrors.push(String(err));
  const box = document.getElementById("bootError");
  if (box) { box.hidden = false; box.textContent = String(err.stack || err); }
});
