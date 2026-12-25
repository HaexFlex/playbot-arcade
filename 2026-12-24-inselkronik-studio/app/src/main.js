// main.js — Inselkronik Studio v7.0 Entry Point (Phase 4 + UI-v2: WASM + WebGL2 + StudioAudio + A/B Lab)
import { getInitialLang } from "./i18n.js";
import { SimAdapter } from "./sim_adapter.js";
import { ViewportAdapter, ALL_LAYERS } from "./viewport_adapter.js";
import { StudioAudio } from "./studio_audio.js";
import { StudioUI } from "./studio_ui.js";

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
    },
  });

  viewport.setLanguage(ui.lang);
  // Chunk 97: Kartenwerk Phase-7 — Jahreszeit, Wetter-Atmosphaere & 3D-Monumente aus der Simulation an die Karte
  viewport.bindPhase7Sim(sim);
  // Step 4 ticks (1 year) at startup so routes & markets are immediately alive
  sim.step(4);
  viewport.loadSnapshot(sim.snapshot);
  viewport.syncBattlesFromMetrics(sim.metrics, sim.snapshot);
  ui.init();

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
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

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

  window.__studio = { schema, sim, viewport, ui, audio, getErrors: () => consoleErrors };
}

boot().catch((err) => {
  consoleErrors.push(String(err));
  const box = document.getElementById("bootError");
  if (box) { box.hidden = false; box.textContent = String(err.stack || err); }
});
