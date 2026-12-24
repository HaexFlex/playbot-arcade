/**
 * Hallwerk Phase 4c — Permalinks (#preset=...&listener=...&tab=...) & Export
 * (16-Bit-PCM-WAV der 2D-Impulsantwort mit Kaiser-Sinc-Resampling + ISO-3382-JSON-Bericht).
 * Pure ESM, keine DOM-Abhaengigkeiten, 0 Eszett.
 */

import { resampleBandlimited, highpassBiquad, PEAK_CEILING } from "./audio.mjs";

export const VALID_TABS = Object.freeze(["metrics", "spectrum", "audio", "modes", "inverse", "field", "timereversal"]);
export const REPORT_SCHEMA = "hallwerk-iso3382-report/v1";
export const DEFAULT_WAV_SAMPLE_RATE = 48000;

const C_SOUND = 343.0;
const EPS = 1e-12;

/**
 * Parst einen URL-Hash wie "#preset=qrd_diffuser&listener=1&tab=spectrum".
 * Ungueltige oder unbekannte Werte werden sicher auf null gesetzt (wirft nie).
 */
export function parsePermalinkHash(hash, opts = {}) {
  const out = { preset: null, listener: null, tab: null };
  if (typeof hash !== "string" || !hash) return out;
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return out;

  let params;
  try {
    params = new URLSearchParams(raw);
  } catch (_) {
    return out;
  }

  const validPresetIds = opts.validPresetIds
    ? (opts.validPresetIds instanceof Set ? opts.validPresetIds : new Set(opts.validPresetIds))
    : null;

  const p = params.get("preset");
  if (p && /^[a-z0-9_-]{1,64}$/i.test(p)) {
    if (!validPresetIds || validPresetIds.has(p)) {
      out.preset = p;
    }
  }

  const l = params.get("listener");
  if (l != null && l !== "") {
    if (/^\d+$/.test(l)) {
      const idx = parseInt(l, 10);
      if (Number.isInteger(idx) && idx >= 0 && idx < 100) {
        out.listener = idx;
      }
    } else if (out.preset && typeof opts.listenersForPreset === "function") {
      const list = opts.listenersForPreset(out.preset) || [];
      const found = list.findIndex((item) => item && item.id === l);
      if (found >= 0) out.listener = found;
    }
  }

  const tab = params.get("tab");
  if (tab && VALID_TABS.includes(tab)) {
    out.tab = tab;
  }

  return out;
}

/**
 * Erzeugt einen deterministischen URL-Hash "#preset=...&listener=...&tab=...".
 */
export function buildPermalinkHash({ preset = null, listener = null, tab = null } = {}) {
  const params = new URLSearchParams();
  if (typeof preset === "string" && preset) {
    params.set("preset", preset);
  }
  if (Number.isInteger(listener) && listener >= 0) {
    params.set("listener", String(listener));
  }
  if (typeof tab === "string" && VALID_TABS.includes(tab)) {
    params.set("tab", tab);
  }
  const q = params.toString();
  return q ? "#" + q : "";
}

/**
 * Kodiert ein Mono-Float-Signal [-1, 1] als Standard-RIFF/WAVE 16-Bit Signed Little-Endian PCM.
 */
export function encodeWav16Pcm(samples, sampleRate = DEFAULT_WAV_SAMPLE_RATE) {
  const sr = Math.round(Number(sampleRate));
  if (!Number.isFinite(sr) || sr < 1000 || sr > 384000) {
    throw new Error("Invalid WAV sampleRate: " + sampleRate);
  }
  const n = samples && typeof samples.length === "number" ? samples.length : 0;
  const dataBytes = n * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);

  const writeAscii = (offset, str) => {
    for (let i = 0; i < str.length; i++) u8[offset + i] = str.charCodeAt(i);
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, "WAVE");

  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);       // PCM fmt chunk size
  view.setUint16(20, 1, true);        // format = 1 (PCM)
  view.setUint16(22, 1, true);        // channels = 1 (mono)
  view.setUint32(24, sr, true);       // sampleRate
  view.setUint32(28, sr * 2, true);   // byteRate = sr * channels * 2
  view.setUint16(32, 2, true);        // blockAlign = channels * 2
  view.setUint16(34, 16, true);       // bitsPerSample = 16

  writeAscii(36, "data");
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < n; i++) {
    let s = Number(samples[i]);
    if (!Number.isFinite(s)) s = 0;
    if (s > 1) s = 1;
    else if (s < -1) s = -1;
    const pcm = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
    view.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, pcm)), true);
  }

  return u8;
}

/**
 * Liest den 44-Byte-RIFF/WAVE-Header (zur Selbstpruefung in Tests).
 */
export function decodeWavHeader(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 44) {
    throw new Error("WAV buffer too short");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (off, len) => String.fromCharCode(...bytes.slice(off, off + len));
  return {
    riff: ascii(0, 4),
    fileSizeMinus8: view.getUint32(4, true),
    wave: ascii(8, 4),
    fmt: ascii(12, 4),
    fmtSize: view.getUint32(16, true),
    audioFormat: view.getUint16(20, true),
    channels: view.getUint16(22, true),
    sampleRate: view.getUint32(24, true),
    byteRate: view.getUint32(28, true),
    blockAlign: view.getUint16(32, true),
    bitsPerSample: view.getUint16(34, true),
    data: ascii(36, 4),
    dataBytes: view.getUint32(40, true),
    numSamples: view.getUint32(40, true) / 2,
  };
}

/**
 * Bereitet eine 2D-FDTD-Impulsantwort fuer den 16-Bit-PCM-WAV-Export auf:
 * 1) DC-Anteil entfernen
 * 2) Bandbegrenztes Kaiser-Sinc-Resampling (fsFdtd -> targetSampleRate, Standard 48 kHz)
 * 3) Sanfter 20-Hz-Hochpass (optional, Standard aktiv)
 * 4) Spitzenwert-Normierung auf -1 dBFS (PEAK_CEILING = 0.891)
 * 5) 16-Bit-PCM-WAV-Kodierung
 */
export function buildRirWavExport(rir, fsFdtd, opts = {}) {
  if (!rir || !rir.length) {
    throw new Error("Empty RIR cannot be exported as WAV");
  }
  const fsIn = Number(fsFdtd);
  if (!Number.isFinite(fsIn) || fsIn <= 0) {
    throw new Error("Invalid FDTD sample rate: " + fsFdtd);
  }
  const targetSampleRate = Math.round(Number(opts.targetSampleRate || DEFAULT_WAV_SAMPLE_RATE));
  const peakCeiling = Number.isFinite(opts.peakCeiling) ? opts.peakCeiling : PEAK_CEILING;
  const doHighpass = opts.highpass !== false;

  // 1. Copy & remove DC
  const clean = new Float64Array(rir.length);
  let mean = 0;
  for (let i = 0; i < rir.length; i++) {
    const v = Number(rir[i]);
    const fv = Number.isFinite(v) ? v : 0;
    clean[i] = fv;
    mean += fv;
  }
  mean /= rir.length;
  for (let i = 0; i < clean.length; i++) clean[i] -= mean;

  // 2. Bandlimited Kaiser-Sinc resampling
  let resampled = Math.abs(fsIn - targetSampleRate) < 1e-6
    ? clean
    : resampleBandlimited(clean, fsIn, targetSampleRate);

  // 3. Gentle 20 Hz DC-blocking highpass
  if (doHighpass && resampled.length > 8) {
    resampled = highpassBiquad(resampled, targetSampleRate, 20, Math.SQRT1_2);
  }

  // 4. Peak normalization to -1 dBFS (0.891)
  let peak = 0;
  for (let i = 0; i < resampled.length; i++) {
    const a = Math.abs(resampled[i]);
    if (a > peak) peak = a;
  }
  const gain = peak > EPS ? peakCeiling / peak : 0;
  const norm = new Float64Array(resampled.length);
  for (let i = 0; i < resampled.length; i++) {
    norm[i] = resampled[i] * gain;
  }

  // 5. Encode 16-bit PCM WAV
  const bytes = encodeWav16Pcm(norm, targetSampleRate);
  const actualPeak = peak > EPS ? peakCeiling : 0;
  return {
    bytes,
    sampleRate: targetSampleRate,
    numSamples: norm.length,
    durationS: norm.length / targetSampleRate,
    fsOriginalHz: fsIn,
    peakLinear: actualPeak,
    peakDbfs: actualPeak > EPS ? 20 * Math.log10(actualPeak) : -Infinity,
  };
}

/**
 * Extrahiert alle skalaren ISO-3382-Kennwerte (ohne grosse Rohkurven-Arrays),
 * damit der JSON-Bericht kompakt, lesbar und direkt weiterverarbeitbar bleibt.
 */
export function extractScalarIso3382(iso3382) {
  if (!iso3382 || typeof iso3382 !== "object") return null;
  const out = {};
  for (const [k, v] of Object.entries(iso3382)) {
    if (v == null) {
      out[k] = null;
    } else if (typeof v === "number") {
      out[k] = Number.isFinite(v) ? v : null;
    } else if (typeof v === "boolean" || typeof v === "string") {
      out[k] = v;
    }
    // TypedArrays / long curve arrays (schroederDb, curve, etc.) are intentionally omitted
  }
  return out;
}

/**
 * Erzeugt einen selbsterklaerenden ISO-3382-JSON-Bericht fuer den aktuellen 2D-FDTD-Lauf.
 */
export function buildIso3382Report({
  preset = {},
  grid = {},
  source = null,
  receiver = null,
  listenerIndex = 0,
  listenerId = null,
  simulation = {},
  iso3382 = null,
  geometry = null,
  sabineEyring = null,
  referenceA = null,
  generatedAt = null,
} = {}) {
  const dx = Number(grid.dx) || 0;
  const nx = Number(grid.nx) || 0;
  const ny = Number(grid.ny) || 0;
  const fMax10PpwHz = dx > 0 ? Math.round(C_SOUND / (10 * dx)) : null;

  const posWithMeters = (pt) => {
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
    return {
      x: pt.x,
      y: pt.y,
      xM: dx > 0 ? Number((pt.x * dx).toFixed(4)) : null,
      yM: dx > 0 ? Number((pt.y * dx).toFixed(4)) : null,
    };
  };

  return {
    schema: REPORT_SCHEMA,
    generatedAt: generatedAt || new Date().toISOString(),
    modelNote:
      "2D cross-section FDTD model (cylindrical spreading 1/sqrt(r), 2D modal density, locally reacting boundary impedance). Not a 3D ISO 3382 standard measurement.",
    preset: {
      id: preset.id || null,
      name: preset.name || null,
      isMetamaterial: Boolean(preset.isMetamaterial),
      customScene: preset.customScene || null,
    },
    grid: {
      nx,
      ny,
      dxM: dx || null,
      widthM: dx > 0 ? Number((nx * dx).toFixed(4)) : null,
      heightM: dx > 0 ? Number((ny * dx).toFixed(4)) : null,
      pmlWidth: Number.isFinite(grid.pmlWidth) ? grid.pmlWidth : 0,
      fMax10PpwHz,
    },
    positions: {
      source: posWithMeters(source),
      receiver: posWithMeters(receiver),
      listenerIndex: Number.isInteger(listenerIndex) ? listenerIndex : 0,
      listenerId: listenerId || null,
    },
    simulation: {
      durationS: Number.isFinite(simulation.durationS) ? simulation.durationS : null,
      steps: Number.isFinite(simulation.steps) ? simulation.steps : null,
      dtS: Number.isFinite(simulation.dt) ? simulation.dt : null,
      fsHz: Number.isFinite(simulation.fs) ? simulation.fs : null,
      f0Hz: Number.isFinite(simulation.f0) ? simulation.f0 : null,
      elapsedMs: Number.isFinite(simulation.elapsedMs) ? Number(simulation.elapsedMs.toFixed(2)) : null,
      mcellsPerSec: Number.isFinite(simulation.mcellsPerSec) ? Number(simulation.mcellsPerSec.toFixed(2)) : null,
    },
    iso3382: extractScalarIso3382(iso3382),
    geometry: geometry
      ? (() => {
          const g = { ...geometry };
          delete g.sabine2D;
          delete g.eyring2D;
          delete g.schroeder2DHz;
          return g;
        })()
      : null,
    sabineEyring2d: sabineEyring ? { ...sabineEyring } : null,
    referenceA: referenceA
      ? {
          label: referenceA.label || null,
          presetId: referenceA.presetId || null,
          iso3382: extractScalarIso3382(referenceA.iso3382),
          deltas: referenceA.deltas || null,
        }
      : null,
  };
}

/**
 * Erzeugt einen sauberen, plattformuebergreifend gueltigen Dateinamen fuer Exporte.
 */
export function buildExportFilename(prefix, presetId, listenerIdx, suffix) {
  const safePrefix = String(prefix || "hallwerk").replace(/[^a-z0-9_-]/gi, "_");
  const safePreset = String(presetId || "room").replace(/[^a-z0-9_-]/gi, "_");
  const lTag = Number.isInteger(listenerIdx) && listenerIdx >= 0 ? "L" + listenerIdx : "L0";
  const safeSuffix = String(suffix || "export").replace(/[^a-z0-9._-]/gi, "_");
  return safePrefix + "-" + safePreset + "-" + lTag + "-" + safeSuffix;
}
