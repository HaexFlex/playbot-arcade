/**
 * Hallwerk — Pure-ESM 2D-FDTD Web Worker (Phase 3a, Auflage 3)
 * Runs full RIR simulations and interactive live wavefield stepping off the main thread.
 * Imports frozen sim/fdtd_core.mjs and sim/iso3382.mjs without modifying them.
 */

import {
  FdtdGrid,
  MAT_AIR,
  MAT_PML,
  ricker,
} from "./sim/fdtd_core.mjs";
import {
  computeIso3382,
  estimateGridGeometry,
  sabineEyring2D,
} from "./sim/iso3382.mjs";
import { METAMATERIAL_PRESETS } from "./sim/presets_meta.mjs";
import {
  computeSpatialFieldMap,
  buildPhasedArray,
  measurePolarDirectivity,
} from "./sim/field_map.mjs";
import {
  buildTimeReversalPresets,
  buildTransducerMirror,
  snapToAir,
  runTimeReversalExperiment,
  runDirectBaseline,
} from "./sim/time_reversal.mjs";

const TR_PRESETS_BY_ID = Object.fromEntries(
  buildTimeReversalPresets().map((p) => [p.id, p])
);

// Phase 4b: Acoustic metamaterial presets (dx = 0.04 m) and their reference baselines.
const META_BY_ID = Object.fromEntries(METAMATERIAL_PRESETS.map((p) => [p.id, p]));
export const META_REFERENCE_OPTS = {
  qrd_diffuser: { flatWall: true },
  helmholtz_chamber: { sealCavity: true },
  phononic_crystal: { emptyWaveguide: true },
};

/**
 * Builds a metamaterial preset grid exactly as sim/presets_meta.mjs defines it
 * (incl. left/right-only PML of the waveguide presets, which the generic
 * 4-sided setupPml would destroy). reference=true builds the baseline variant.
 */
export function buildMetaPresetGrid(id, reference = false) {
  const preset = META_BY_ID[id];
  if (!preset) throw new Error("unknown_metamaterial_preset: " + id);
  const buildOpts = reference ? { ...(META_REFERENCE_OPTS[id] || {}) } : {};
  const built = preset.buildGrid(preset.dx, buildOpts);
  return { preset, built, reference: Boolean(reference) };
}

function buildGridFromSpec(spec) {
  const {
    nx,
    ny,
    dx = 0.08,
    courant = 0.65,
    mat,
    zeta,
    dampP = null,
    dampU = null,
    dampV = null,
    pmlWidth = 0,
    sigmaMax = 3500.0,
  } = spec;

  const grid = new FdtdGrid(nx, ny, dx, courant);
  if (mat && mat.length === nx * ny) {
    grid.mat.set(mat);
  }
  if (zeta && zeta.length === nx * ny) {
    grid.zeta.set(zeta);
  }
  if (dampP && dampP.length === nx * ny) {
    // Phase 4b: pre-baked damping (e.g. left/right PML of waveguide presets) copied verbatim
    grid.dampP.set(dampP);
    if (dampU && dampU.length === grid.dampU.length) grid.dampU.set(dampU);
    if (dampV && dampV.length === grid.dampV.length) grid.dampV.set(dampV);
  } else if (pmlWidth > 0) {
    grid.setupPml(pmlWidth, sigmaMax);
  }
  return grid;
}

function nowMs() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

/**
 * Creates an isomorphic message handler so the exact same worker code runs in:
 * - Browser ES Module Web Worker (self.onmessage / self.postMessage)
 * - Node unit tests (direct or worker_threads)
 */
export function createFdtdWorkerHandler(postMsg) {
  let activeJobId = null;
  let cancelledJobs = new Set();
  let liveState = null;

  function scheduleNext(fn) {
    setTimeout(fn, 0);
  }

  function handleRunRir(msg) {
    const {
      jobId,
      spec,
      src,
      receiver,
      receivers = null,
      f0 = 300.0,
      t0 = null,
      durationSec = 1.2,
      steps: explicitSteps = null,
      progressInterval = 100,
      computeEnergyMap = true,
      computeMetrics = true,
    } = msg;

    // Cancel any previous RIR job automatically
    if (activeJobId !== null && activeJobId !== jobId) {
      cancelledJobs.add(activeJobId);
    }
    activeJobId = jobId;
    cancelledJobs.delete(jobId);

    const metaBuild = msg.metaPreset ? buildMetaPresetGrid(
      typeof msg.metaPreset === "string" ? msg.metaPreset : msg.metaPreset.id,
      Boolean(msg.metaReference || (typeof msg.metaPreset === "object" && msg.metaPreset.reference))
    ) : null;
    const grid = metaBuild ? metaBuild.built.grid : buildGridFromSpec(spec);
    const fs = 1.0 / grid.dt;
    const totalSteps = explicitSteps != null
      ? Math.max(1, Math.floor(explicitSteps))
      : Math.max(1, Math.round(durationSec / grid.dt));
    const t0Eff = t0 != null ? t0 : 1.5 / f0;

    const srcEff = src || (metaBuild ? metaBuild.built.source : src);
    const recList = Array.isArray(receivers) && receivers.length > 0
      ? receivers
      : [receiver || (metaBuild ? metaBuild.built.listeners[0] : receiver)];
    const rirArrays = recList.map(() => new Float64Array(totalSteps));
    const recIndices = recList.map((r) => r.y * grid.nx + r.x);

    const np = grid.nx * grid.ny;
    const energyMap = computeEnergyMap ? new Float32Array(np) : null;
    const chunk = Math.max(1, Math.floor(progressInterval));
    const startMs = nowMs();
    let step = 0;

    function runSlice() {
      if (cancelledJobs.has(jobId) || activeJobId !== jobId) {
        cancelledJobs.delete(jobId);
        postMsg({
          type: "cancelled",
          jobId,
          step,
          totalSteps,
          elapsedMs: nowMs() - startMs,
        });
        return;
      }

      const endStep = Math.min(totalSteps, step + chunk);
      for (; step < endStep; step++) {
        const t = step * grid.dt;
        const sVal = ricker(t, t0Eff, f0);
        grid.step(srcEff.x, srcEff.y, sVal);

        for (let r = 0; r < recIndices.length; r++) {
          rirArrays[r][step] = grid.p[recIndices[r]];
        }
        if (energyMap) {
          const p = grid.p;
          for (let k = 0; k < np; k++) {
            const pv = p[k];
            energyMap[k] += pv * pv;
          }
        }
      }

      const elapsedMs = nowMs() - startMs;
      const mcellsPerSec = elapsedMs > 0
        ? (grid.nx * grid.ny * step) / (elapsedMs * 1e3)
        : 0;

      if (step < totalSteps) {
        postMsg({
          type: "progress",
          jobId,
          step,
          totalSteps,
          progress: step / totalSteps,
          elapsedMs,
          mcellsPerSec,
        });
        scheduleNext(runSlice);
        return;
      }

      // Completed!
      activeJobId = null;
      const primaryRir = rirArrays[0];
      let iso3382 = null;
      let geometry = null;
      let sabineEyring = null;
      if (computeMetrics) {
        iso3382 = computeIso3382(primaryRir, fs, { includeCurve: true });
        geometry = estimateGridGeometry(grid);
        if (geometry && geometry.areaM2 > 0 && geometry.perimeterM > 0 && geometry.alphaMean > 0) {
          sabineEyring = sabineEyring2D({
            areaM2: geometry.areaM2,
            perimeterM: geometry.perimeterM,
            alphaMean: geometry.alphaMean,
            t30ForSchroeder: iso3382 && iso3382.t30 > 0 ? iso3382.t30 : null,
          });
        }
      }

      let energyMax = 0;
      if (energyMap) {
        for (let k = 0; k < np; k++) {
          if (energyMap[k] > energyMax) energyMax = energyMap[k];
        }
      }

      const transferables = [];
      for (const arr of rirArrays) transferables.push(arr.buffer);
      if (energyMap) transferables.push(energyMap.buffer);

      postMsg(
        {
          type: "done",
          jobId,
          nx: grid.nx,
          ny: grid.ny,
          dx: grid.dx,
          dt: grid.dt,
          fs,
          steps: totalSteps,
          elapsedMs,
          mcellsPerSec,
          rir: primaryRir,
          receiversRir: rirArrays,
          iso3382,
          geometry,
          sabineEyring,
          energyMap,
          energyMax,
          metaPreset: metaBuild ? metaBuild.preset.id : null,
          metaReference: metaBuild ? metaBuild.reference : null,
        },
        transferables
      );
    }

    scheduleNext(runSlice);
  }

  function handleInitLive(msg) {
    const {
      jobId,
      spec,
      src,
      receiver = null,
      f0 = 300.0,
      t0 = null,
    } = msg;
    const metaBuild = msg.metaPreset ? buildMetaPresetGrid(
      typeof msg.metaPreset === "string" ? msg.metaPreset : msg.metaPreset.id,
      Boolean(msg.metaReference || (typeof msg.metaPreset === "object" && msg.metaPreset.reference))
    ) : null;
    const grid = metaBuild ? metaBuild.built.grid : buildGridFromSpec(spec);
    const srcEff = src || (metaBuild ? metaBuild.built.source : src);
    const t0Eff = t0 != null ? t0 : 1.5 / f0;
    liveState = {
      jobId,
      grid,
      src: srcEff,
      receiver,
      f0,
      t0: t0Eff,
      step: 0,
      energy: new Float32Array(grid.nx * grid.ny),
    };
    postMsg({
      type: "live_ready",
      jobId,
      nx: grid.nx,
      ny: grid.ny,
      dx: grid.dx,
      dt: grid.dt,
      fs: 1.0 / grid.dt,
    });
  }

  function handleStepLive(msg) {
    if (!liveState) {
      postMsg({ type: "error", jobId: msg.jobId ?? null, error: "live_not_initialized" });
      return;
    }
    const { jobId, stepsPerChunk = 6, includeEnergy = false } = msg;
    const { grid, src, receiver, f0, t0, energy } = liveState;
    const np = grid.nx * grid.ny;
    const recIdx = receiver ? receiver.y * grid.nx + receiver.x : -1;
    const recSamples = recIdx >= 0 ? new Float32Array(stepsPerChunk) : null;
    const tStart = nowMs();

    for (let s = 0; s < stepsPerChunk; s++) {
      const t = liveState.step * grid.dt;
      const sVal = ricker(t, t0, f0);
      grid.step(src.x, src.y, sVal);
      if (recSamples) recSamples[s] = grid.p[recIdx];
      const p = grid.p;
      for (let k = 0; k < np; k++) {
        const pv = p[k];
        energy[k] += pv * pv;
      }
      liveState.step++;
    }

    const pPreview = new Float32Array(np);
    let maxAbsP = 0;
    for (let k = 0; k < np; k++) {
      const v = grid.p[k];
      pPreview[k] = v;
      const av = Math.abs(v);
      if (av > maxAbsP) maxAbsP = av;
    }

    const transferables = [pPreview.buffer];
    let energyPreview = null;
    let energyMax = 0;
    if (includeEnergy) {
      energyPreview = new Float32Array(energy);
      for (let k = 0; k < np; k++) {
        if (energyPreview[k] > energyMax) energyMax = energyPreview[k];
      }
      transferables.push(energyPreview.buffer);
    }
    if (recSamples) transferables.push(recSamples.buffer);

    postMsg(
      {
        type: "frame",
        jobId: jobId ?? liveState.jobId,
        step: liveState.step,
        timeSec: liveState.step * grid.dt,
        stepMs: nowMs() - tStart,
        maxAbsP,
        pPreview,
        energyPreview,
        energyMax,
        receiverSamples: recSamples,
      },
      transferables
    );
  }


  function handleRunFieldMap(msg) {
    const {
      jobId,
      spec,
      sourceMode = "single",
      src,
      arrayOpts = null,
      durationSec = 0.40,
      f0 = 320.0,
      waveform = "ricker",
      cycles = 5,
      computePolar = true,
    } = msg;

    const t0 = nowMs();
    const grid = buildGridFromSpec(spec);
    const { nx, ny, dx } = grid;

    let sourceSpec = { x: Math.round(src.x), y: Math.round(src.y) };
    let arrayCfg = null;

    if (sourceMode === "array" && arrayOpts) {
      const built = buildPhasedArray({
        cx: src.x,
        cy: src.y,
        dx,
        c: grid.c,
        numElements: arrayOpts.numElements ?? 7,
        spacingMeters: arrayOpts.spacingMeters ?? 0.24,
        steerDeg: arrayOpts.steerDeg ?? 0.0,
        axisAngleDeg: arrayOpts.axisAngleDeg ?? 0.0,
        window: arrayOpts.window === "hann" ? "hann" : "uniform",
      });
      // Keep only elements inside valid interior air cells; fall back to center if all clipped
      const validEls = built.elements.filter(
        (el) => el.x >= 1 && el.x < nx - 1 && el.y >= 1 && el.y < ny - 1 && grid.mat[el.y * nx + el.x] === MAT_AIR
      );
      if (validEls.length > 0) {
        const wSum = validEls.reduce((a, e) => a + e.weight, 0) || 1.0;
        const normEls = validEls.map((e) => ({ ...e, weight: e.weight / wSum }));
        arrayCfg = { ...built, elements: normEls };
        sourceSpec = arrayCfg;
      } else {
        arrayCfg = built;
      }
    }

    const map = computeSpatialFieldMap(grid, sourceSpec, {
      durationSec,
      f0,
      waveform,
      cycles,
      onProgress(step, nSteps) {
        postMsg({
          type: "field_progress",
          jobId,
          step,
          totalSteps: nSteps,
          progress: nSteps > 0 ? step / nSteps : 1,
        });
      },
    });

    let polar = null;
    if (sourceMode === "array" && computePolar && arrayCfg) {
      const polarFreq = Math.max(300, Math.min(750, f0));
      const pRes = measurePolarDirectivity({
        dx: 0.05,
        freqHz: polarFreq,
        numElements: arrayCfg.numElements,
        spacingMeters: arrayCfg.spacingMeters,
        steerDeg: arrayCfg.steerDeg,
        window: arrayCfg.window,
        angleStepDeg: 2,
      });
      polar = {
        freqHz: polarFreq,
        anglesDeg: pRes.anglesDeg,
        fdtdNorm: pRes.fdtdNorm,
        analyticalAmp: pRes.analyticalAmp,
        measuredPeakDeg: pRes.measuredPeakDeg,
        beamwidth3dBDeg: pRes.beamwidth3dBDeg,
        maxSidelobeDb: pRes.sidelobeDb,
        correlationR: pRes.correlation,
      };
    }

    const splDb = new Float32Array(map.splDb);
    const c80Db = new Float32Array(map.c80Db);
    const d50Pct = new Float32Array(map.d50Pct);
    const peakDb = new Float32Array(map.peakDb);
    const isAir = new Uint8Array(map.isAir);

    postMsg(
      {
        type: "field_done",
        jobId,
        nx: map.nx,
        ny: map.ny,
        dx: map.dx,
        dt: map.dt,
        nSteps: map.nSteps,
        durationSec: map.durationSec,
        f0: map.f0,
        waveform: map.waveform,
        sourceMode,
        sources: map.sources,
        arrayCfg,
        validAirCells: map.validAirCells,
        uniformity: map.uniformity,
        polar,
        elapsedMs: nowMs() - t0,
        splDb,
        c80Db,
        d50Pct,
        peakDb,
        isAir,
      },
      [splDb.buffer, c80Db.buffer, d50Pct.buffer, peakDb.buffer, isAir.buffer]
    );
  }


  function handleRunTimeReversal(msg) {
    const {
      jobId,
      sceneId = "obstructed_chamber",
      mode = "full",
      dualFocus = false,
      mirrorCount = 16,
      freqHz = 900.0,
      durationSec = 0.055,
      spec = null,
      metaPresetId = null,
      target = null,
    } = msg;

    const t0 = nowMs();
    const mCount = Math.max(4, Math.min(32, Math.round(Number(mirrorCount) || 16)));
    let grid;
    let primaryTarget;
    let mirror;
    let effFreqHz = Number(freqHz) || 900.0;
    let effDurationSec = Number(durationSec) || 0.055;

    if (sceneId === "current_room" && (spec || (metaPresetId && META_BY_ID[metaPresetId]))) {
      grid = spec ? buildGridFromSpec(spec) : buildMetaPresetGrid(metaPresetId, false);
      const margin = Math.max(4, Math.min(8, Math.round(grid.nx * 0.06)));
      mirror = buildTransducerMirror(grid, {
        layout: "left_wall",
        count: mCount,
        marginCells: margin,
      });
      const tx = target && Number.isFinite(target.x) ? Math.round(target.x) : Math.round(grid.nx * 0.72);
      const ty = target && Number.isFinite(target.y) ? Math.round(target.y) : Math.round(grid.ny * 0.50);
      primaryTarget = snapToAir(grid, tx, ty, 10);
      // Respect 2D FDTD dispersion limit (~7.5 cells/wavelength) for coarser room grids
      const maxFreq = Math.round(grid.c / (7.5 * grid.dx));
      effFreqHz = Math.max(250, Math.min(effFreqHz, maxFreq));
      const roomDiagSec = (Math.hypot(grid.nx * grid.dx, grid.ny * grid.dx) * 1.9) / grid.c;
      effDurationSec = Math.max(effDurationSec, Math.min(0.11, roomDiagSec));
    } else {
      const preset = TR_PRESETS_BY_ID[sceneId] || TR_PRESETS_BY_ID.obstructed_chamber;
      const built = preset.build();
      grid = built.grid;
      primaryTarget = snapToAir(grid, built.target.x, built.target.y, 6);
      mirror = buildTransducerMirror(grid, { layout: "left_wall", count: mCount });
    }

    const useDual = Boolean(dualFocus) && mode !== "compare_das";
    const targets = [primaryTarget];
    if (useDual) {
      let candY = grid.ny - 1 - primaryTarget.y;
      if (Math.abs(candY - primaryTarget.y) < Math.max(8, Math.round(grid.ny * 0.22))) {
        candY = primaryTarget.y > grid.ny * 0.5
          ? Math.round(grid.ny * 0.25)
          : Math.round(grid.ny * 0.75);
      }
      const t2 = snapToAir(grid, primaryTarget.x, candY, 10);
      if (Math.hypot(t2.x - primaryTarget.x, t2.y - primaryTarget.y) >= 4) {
        targets.push(t2);
      }
    }

    postMsg({ type: "tr_progress", jobId, phase: "forward", pct: 10 });

    const trMode = mode === "one_bit" ? "one_bit" : "full";
    const exp = runTimeReversalExperiment(grid, targets, mirror, {
      freqHz: effFreqHz,
      durationSec: effDurationSec,
      mode: trMode,
      postSteps: 60,
      captureSnapshots: 16,
    });

    postMsg({
      type: "tr_progress",
      jobId,
      phase: mode === "compare_das" ? "baseline" : "backward",
      pct: mode === "compare_das" ? 72 : 95,
    });

    // Subsample forward snapshots to ~12 frames (keeping first and last)
    const fwdRaw = exp.forward.snapshots || [];
    const fwdFrames = [];
    const maxFwd = 12;
    if (fwdRaw.length <= maxFwd) {
      for (const s of fwdRaw) {
        fwdFrames.push({ phase: "forward", step: s.step, timeSec: s.timeSec, field: new Float32Array(s.field) });
      }
    } else {
      for (let k = 0; k < maxFwd; k++) {
        const idx = Math.round((k / (maxFwd - 1)) * (fwdRaw.length - 1));
        const s = fwdRaw[idx];
        fwdFrames.push({ phase: "forward", step: s.step, timeSec: s.timeSec, field: new Float32Array(s.field) });
      }
    }

    // Build backward frames (~16-18) and insert exact focalField frame at its chronological step
    const bwdRaw = exp.backward.snapshots || [];
    const bwdFrames = [];
    let focusInserted = false;
    const focalStep = exp.backward.focalStep;
    const focalTimeSec = exp.backward.focalTimeSec;
    const focusFrameObj = {
      phase: "focus",
      step: focalStep,
      timeSec: focalTimeSec,
      field: new Float32Array(exp.backward.focalField),
    };

    for (const s of bwdRaw) {
      if (!focusInserted && s.step >= focalStep) {
        bwdFrames.push(focusFrameObj);
        focusInserted = true;
        if (s.step === focalStep) continue;
      }
      bwdFrames.push({ phase: "backward", step: s.step, timeSec: s.timeSec, field: new Float32Array(s.field) });
    }
    if (!focusInserted) {
      bwdFrames.push(focusFrameObj);
    }

    const frames = [...fwdFrames, ...bwdFrames];
    const focusFrameIndex = frames.findIndex((f) => f.phase === "focus");

    let baseline = null;
    if (mode === "compare_das") {
      const dasDur = Math.max(0.032, effDurationSec * 0.6);
      const das = runDirectBaseline(grid, exp.targets[0], mirror, {
        freqHz: effFreqHz,
        durationSec: dasDur,
      });
      baseline = {
        focalField: new Float32Array(das.focalField),
        targetTrace: new Float32Array(das.targetTrace),
        focalStep: das.focalStep,
        focalTimeSec: das.focalTimeSec,
        metrics: das.metrics,
      };
    }

    const mat = new Uint8Array(grid.mat);
    const focalField = new Float32Array(exp.backward.focalField);
    const targetTrace = new Float32Array(exp.backward.targetTrace);

    const transferables = [mat.buffer, focalField.buffer, targetTrace.buffer];
    for (const f of frames) transferables.push(f.field.buffer);
    if (baseline) {
      transferables.push(baseline.focalField.buffer, baseline.targetTrace.buffer);
    }

    postMsg({ type: "tr_progress", jobId, phase: "done", pct: 100 });
    postMsg(
      {
        type: "tr_done",
        jobId,
        nx: grid.nx,
        ny: grid.ny,
        dx: grid.dx,
        dt: grid.dt,
        mat,
        mirror,
        targets: exp.targets,
        mode,
        sceneId,
        dualFocus: targets.length > 1,
        freqHz: effFreqHz,
        metrics: exp.metrics,
        focalStep,
        focalTimeSec,
        focalField,
        targetTrace,
        frames,
        focusFrameIndex,
        baseline,
        elapsedMs: nowMs() - t0,
      },
      transferables
    );
  }

  return function onMessage(msg) {
    try {
      if (!msg || typeof msg.type !== "string") return;
      if (msg.type === "run_rir") {
        handleRunRir(msg);
      } else if (msg.type === "cancel") {
        if (msg.jobId != null) {
          cancelledJobs.add(msg.jobId);
          if (activeJobId === msg.jobId) activeJobId = null;
        } else if (activeJobId !== null) {
          cancelledJobs.add(activeJobId);
          activeJobId = null;
        }
      } else if (msg.type === "init_live") {
        handleInitLive(msg);
      } else if (msg.type === "step_live") {
        handleStepLive(msg);
      } else if (msg.type === "run_field_map") {
        handleRunFieldMap(msg);
      } else if (msg.type === "run_time_reversal") {
        handleRunTimeReversal(msg);
      } else if (msg.type === "ping") {
        postMsg({ type: "pong", jobId: msg.jobId ?? null });
      }
    } catch (err) {
      postMsg({
        type: "error",
        jobId: msg && msg.jobId != null ? msg.jobId : null,
        error: err && err.message ? err.message : String(err),
      });
    }
  };
}

// Auto-wire when loaded inside a browser Web Worker
if (typeof self !== "undefined" && typeof self.postMessage === "function" && typeof window === "undefined") {
  const handler = createFdtdWorkerHandler((payload, transferables) => {
    if (transferables && transferables.length > 0) {
      self.postMessage(payload, transferables);
    } else {
      self.postMessage(payload);
    }
  });
  self.onmessage = (event) => handler(event.data);
}
