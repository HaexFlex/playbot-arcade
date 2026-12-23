/**
 * Hallwerk Phase 3 - Trockene Web-Audio-Klangbank & Faltungs-Audio-Pipeline
 * Pure ESM, keine Abhaengigkeiten, keine externen Audiodateien.
 * DSP-Teil laeuft ohne AudioContext (Node-testbar), Engine erst nach Nutzergeste.
 */

export const VERSION = "1.0.0";
export const PEAK_CEILING = 0.891; // -1 dBFS
export const DEFAULT_TARGET_RMS = 0.05;
export const DEFAULT_BAND_HZ = 715; // erweiterte Obergrenze des mobilen FDTD-Profils (10 PPW bis 715 Hz)

const EPS = 1e-12;

/* ------------------------------------------------------------------ */
/* Hilfsfunktionen                                                     */
/* ------------------------------------------------------------------ */

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const finiteOr = (v, d) => (Number.isFinite(v) ? v : d);

function sanitize(input) {
  const n = input && typeof input.length === "number" ? input.length : 0;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const v = +input[i];
    out[i] = Number.isFinite(v) ? v : 0;
  }
  return out;
}

function mean(x, from = 0, to = x.length) {
  if (to <= from) return 0;
  let s = 0;
  for (let i = from; i < to; i++) s += x[i];
  return s / (to - from);
}

function maxAbs(x) {
  let m = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > m) m = a;
  }
  return m;
}

function rmsOf(x) {
  if (!x.length) return 0;
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / x.length);
}

function removeMean(x, from = 0, to = x.length) {
  const m = mean(x, from, to);
  for (let i = from; i < to; i++) x[i] -= m;
  return x;
}

/* ------------------------------------------------------------------ */
/* Resampling: gefensterter Kaiser-Sinc                                */
/* ------------------------------------------------------------------ */

function besselI0(x) {
  let sum = 1, term = 1;
  const y = (x * x) / 4;
  for (let k = 1; k < 64; k++) {
    term *= y / (k * k);
    sum += term;
    if (term < sum * 1e-16) break;
  }
  return sum;
}

const sinc = (x) => (Math.abs(x) < 1e-12 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));

/**
 * Bandbegrenztes Resampling von fsIn auf fsOut.
 * Tiefpass: Durchlass bis 0.45*fsIn (flach), Sperrbeginn 0.55*fsIn.
 */
export function resampleBandlimited(input, fsIn, fsOut, opts = {}) {
  const x = input instanceof Float64Array ? input : sanitize(input);
  const passRatio = finiteOr(opts.passRatio, 0.45);
  const stopRatio = finiteOr(opts.stopRatio, 0.55);
  const attenDb = finiteOr(opts.stopAttenDb, 100);
  const fc = (passRatio + stopRatio) / 2; // Sinc-Grenzfrequenz in Zyklen pro Eingangsabtastung
  const dw = stopRatio - passRatio; // normierte Uebergangsbreite
  const beta = attenDb > 50 ? 0.1102 * (attenDb - 8.7) : 0.5842 * Math.pow(attenDb - 21, 0.4) + 0.07886 * (attenDb - 21);
  const taps = Math.max(8, Math.ceil((attenDb - 8) / (2.285 * 2 * Math.PI * dw)));
  const half = taps / 2;
  const i0b = besselI0(beta);

  const ratio = fsIn / fsOut;
  // Beim Heruntertasten muesste zusaetzlich tiefer gefiltert werden; hier nur Hochsetzen ueblich.
  const stretch = fsOut < fsIn ? fsIn / fsOut : 1;
  const halfS = half * stretch;
  const nOut = x.length ? Math.max(1, Math.round((x.length / fsIn) * fsOut)) : 0;
  const out = new Float64Array(nOut);
  const nIn = x.length;

  for (let n = 0; n < nOut; n++) {
    const t = n * ratio; // Position in Eingangsabtastungen
    const k0 = Math.ceil(t - halfS);
    const k1 = Math.floor(t + halfS);
    let acc = 0, wsum = 0;
    for (let k = k0; k <= k1; k++) {
      const d = (t - k) / stretch;
      const u = d / half;
      const w = besselI0(beta * Math.sqrt(Math.max(0, 1 - u * u))) / i0b;
      const h = (2 * fc) * sinc(2 * fc * d) * w;
      wsum += h;
      if (k >= 0 && k < nIn) acc += h * x[k];
    }
    out[n] = Math.abs(wsum) > EPS ? acc / wsum : 0;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Filter                                                              */
/* ------------------------------------------------------------------ */

/** 2.-Ordnung Butterworth-Hochpass (RBJ-Biquad), direkte Form I. */
export function highpassBiquad(x, fs, f0 = 20, q = Math.SQRT1_2) {
  const out = new Float64Array(x.length);
  const w0 = (2 * Math.PI * f0) / fs;
  const cw = Math.cos(w0), sw = Math.sin(w0);
  const alpha = sw / (2 * q);
  const a0 = 1 + alpha;
  const b0 = (1 + cw) / 2 / a0, b1 = -(1 + cw) / a0, b2 = (1 + cw) / 2 / a0;
  const a1 = (-2 * cw) / a0, a2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = xi; y2 = y1; y1 = yi;
    out[i] = yi;
  }
  return out;
}

/** RBJ-Tiefpass 2. Ordnung. */
function lowpassBiquad(x, fs, f0, q = Math.SQRT1_2) {
  const out = new Float64Array(x.length);
  const f = Math.min(f0, fs * 0.45);
  const w0 = (2 * Math.PI * f) / fs;
  const cw = Math.cos(w0), sw = Math.sin(w0);
  const alpha = sw / (2 * q);
  const a0 = 1 + alpha;
  const b0 = (1 - cw) / 2 / a0, b1 = (1 - cw) / a0, b2 = (1 - cw) / 2 / a0;
  const a1 = (-2 * cw) / a0, a2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = xi; y2 = y1; y1 = yi;
    out[i] = yi;
  }
  return out;
}

/** RBJ-Bandpass (konstanter Spitzenpegel). */
function bandpassBiquad(x, fs, f0, q) {
  const out = new Float64Array(x.length);
  const w0 = (2 * Math.PI * Math.min(f0, fs * 0.45)) / fs;
  const cw = Math.cos(w0), sw = Math.sin(w0);
  const alpha = sw / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0, b2 = -alpha / a0;
  const a1 = (-2 * cw) / a0, a2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const yi = b0 * xi + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = xi; y2 = y1; y1 = yi;
    out[i] = yi;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* RIR-Aufbereitung fuer den ConvolverNode                             */
/* ------------------------------------------------------------------ */

/**
 * Bereitet eine FDTD-RIR fuer den ConvolverNode auf.
 * @param {Float32Array|Float64Array|number[]} rir
 * @param {number} fsFdtd
 * @param {number} [targetSampleRate=48000]
 * @param {object} [opts] targetRms, minKeepSec (0.12), fadeSec (0.03), trimDb (-60), hpHz (20)
 */
export function prepareConvolverIr(rir, fsFdtd, targetSampleRate = 48000, opts = {}) {
  if (!(fsFdtd > 0) || !(targetSampleRate > 0)) throw new RangeError("fsFdtd und targetSampleRate muessen > 0 sein");
  const fs = targetSampleRate;
  const lowpassCutoffHz = 0.45 * fsFdtd;
  const minKeep = Math.round(finiteOr(opts.minKeepSec, 0.12) * fs);
  const fadeN = Math.max(2, Math.round(finiteOr(opts.fadeSec, 0.03) * fs));
  const trimDb = finiteOr(opts.trimDb, -60);
  const hpHz = finiteOr(opts.hpHz, 20);
  const targetRms = finiteOr(opts.targetRms, DEFAULT_TARGET_RMS);

  // 1) Bandbegrenztes Resampling
  let x = resampleBandlimited(sanitize(rir), fsFdtd, fs, opts);

  // 2) DC-Entfernung: Mittelwert, 20-Hz-Hochpass, Nach-DC-Abzug
  removeMean(x);
  x = highpassBiquad(x, fs, hpHz);
  removeMean(x);

  // 3) -60-dB-Trim ueber geglaettete Huellkurve (gleitendes RMS, 5 ms) + 30-ms-Raised-Cosine
  const n = x.length;
  let trimmedAtSec = n / fs;
  if (n > 0) {
    const peakIn = maxAbs(x);
    const win = Math.max(1, Math.round(0.005 * fs));
    const env = new Float64Array(n);
    let acc = 0;
    for (let i = 0; i < n; i++) {
      acc += x[i] * x[i];
      if (i >= win) acc -= x[i - win] * x[i - win];
      env[i] = Math.sqrt(Math.max(0, acc) / Math.min(i + 1, win));
    }
    // Umgebung des letzten Samples, das ueber der Schwelle liegt
    const envPeak = maxAbs(x.length ? env : [peakIn]);
    const thr = envPeak * Math.pow(10, trimDb / 20);
    let last = n - 1;
    for (let i = n - 1; i >= 0; i--) {
      if (env[i] >= thr) { last = i; break; }
      if (i === 0) last = 0;
    }
    let keep = Math.min(n, Math.max(last + 1, minKeep));
    x = x.slice(0, keep);
    trimmedAtSec = keep / fs;
    // Raised-Cosine-Ausblendung ueber die letzten 30 ms bis exakt 0
    const L = Math.min(fadeN, x.length);
    const start = x.length - L;
    for (let i = 0; i < L; i++) {
      const w = 0.5 * (1 + Math.cos((Math.PI * i) / (L - 1 || 1)));
      x[start + i] *= w;
    }
    if (x.length) x[x.length - 1] = 0;
  }

  // 4) RMS-Normalisierung + Spitzenbegrenzung
  const r = rmsOf(x);
  if (r > 1e-9 && Number.isFinite(r)) {
    const g = targetRms / r;
    for (let i = 0; i < x.length; i++) x[i] *= g;
  } else {
    x.fill(0);
  }
  let pk = maxAbs(x);
  if (pk > PEAK_CEILING) {
    const g = PEAK_CEILING / pk;
    for (let i = 0; i < x.length; i++) x[i] *= g;
  }
  for (let i = 0; i < x.length; i++) if (!Number.isFinite(x[i])) x[i] = 0;

  const samples = Float32Array.from(x);
  // Float32-Rundung darf die Grenze nicht ueberschreiten
  pk = maxAbs(samples);
  if (pk > PEAK_CEILING) {
    const g = PEAK_CEILING / pk;
    for (let i = 0; i < samples.length; i++) samples[i] *= g;
  }
  return {
    samples,
    sampleRate: fs,
    durationSec: samples.length / fs,
    peak: maxAbs(samples),
    rms: rmsOf(samples),
    dcOffset: mean(samples),
    trimmedAtSec,
    lowpassCutoffHz,
    inputPeak: maxAbs(sanitize(rir)),
  };
}

/* ------------------------------------------------------------------ */
/* Trockene Referenzklaenge                                            */
/* ------------------------------------------------------------------ */

export const DRY_SOURCES = Object.freeze([
  Object.freeze({ id: "clap", en: "Clap / impulse", de: "Klatschen / Impuls", durationSec: 0.45,
    description: { en: "Short band-limited transient burst with a light noise tail, for echoes and flutter echoes.", de: "Kurzer bandbegrenzter Transienten-Stoss mit leichter Rauschfahne, fuer Echos und Flatterechos." } }),
  Object.freeze({ id: "pluck", en: "Plucked string", de: "Gezupfte Saite", durationSec: 1.6,
    description: { en: "Karplus-Strong string around 196 Hz, warm in the 80-650 Hz band.", de: "Karplus-Strong-Saite um 196 Hz, warm im Band 80-650 Hz." } }),
  Object.freeze({ id: "percussion", en: "Frame drum / timpani", de: "Rahmentrommel / Pauke", durationSec: 1.8,
    description: { en: "Three low drum strokes between 95 and 180 Hz, makes room modes and T30 audible.", de: "Drei tiefe Trommelschlaege zwischen 95 und 180 Hz, macht Raummoden und T30 hoerbar." } }),
  Object.freeze({ id: "vocal_chord", en: "Vocal chord", de: "Vokal-Akkord", durationSec: 2.0,
    description: { en: "Dry formant chord in the bass/tenor register, 110-330 Hz, for clarity C80.", de: "Trockener Formant-Akkord im Bass-/Tenor-Register, 110-330 Hz, fuer die Klarheit C80." } }),
  Object.freeze({ id: "baroque_motif", en: "Baroque motif", de: "Barock-Motiv", durationSec: 2.2,
    description: { en: "About 2.2 s, eight clear notes between 147 and 392 Hz, for dry-versus-room comparison.", de: "Etwa 2,2 s, acht klare Toene zwischen 147 und 392 Hz, fuer den Vergleich trocken gegen Raum." } }),
]);

function makeRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296 * 2 - 1;
  };
}

function noise(n, seed) {
  const r = makeRng(seed);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = r();
  return out;
}

/** Sanfte Ein-/Ausblendung an den Raendern eines Segments. */
function edgeFade(buf, fs, inSec, outSec) {
  const a = Math.min(buf.length, Math.round(inSec * fs));
  const b = Math.min(buf.length, Math.round(outSec * fs));
  for (let i = 0; i < a; i++) buf[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / a);
  for (let i = 0; i < b; i++) buf[buf.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / b);
  return buf;
}

function addAt(dst, src, offset, gain = 1) {
  for (let i = 0; i < src.length; i++) {
    const j = offset + i;
    if (j >= 0 && j < dst.length) dst[j] += gain * src[i];
  }
}

function synthClap(fs, o) {
  const n = Math.round(0.45 * fs);
  const out = new Float64Array(n);
  // Mehrere kurze Haende-Teilschlaege, bandbegrenzt
  const bursts = [[0, 1.0], [0.009, 0.7], [0.019, 0.5]];
  const nz = noise(n, o.seed ?? 11);
  const nzB = bandpassChain(nz, fs, 80, 650);
  for (const [t, g] of bursts) {
    const s = Math.round(t * fs);
    for (let i = s; i < n; i++) {
      const dt = (i - s) / fs;
      out[i] += g * nzB[i] * Math.exp(-dt / 0.006) * (1 - Math.exp(-dt / 0.0006));
    }
  }
  for (let i = 0; i < n; i++) out[i] += 0.12 * nzB[i] * Math.exp(-(i / fs) / 0.09) * (1 - Math.exp(-(i / fs) / 0.004));
  return edgeFade(bandpassChain(out, fs, 60, 650), fs, 0.0005, 0.03);
}

function bandpassChain(x, fs, lo, hi) {
  let y = highpassBiquad(x, fs, lo);
  y = highpassBiquad(y, fs, lo);
  for (let k = 0; k < 4; k++) y = lowpassBiquad(y, fs, hi);
  return y;
}

function karplusStrong(fs, freq, durSec, damp, seed) {
  const n = Math.round(durSec * fs);
  const N = Math.max(2, Math.round(fs / freq - 0.5));
  const line = new Float64Array(N);
  const ex = noise(N, seed);
  // Anregung tiefpassgefiltert (warm)
  let prev = 0;
  for (let i = 0; i < N; i++) { prev = 0.6 * prev + 0.4 * ex[i]; line[i] = prev; }
  removeMean(line);
  const out = new Float64Array(n);
  let idx = 0, lp = 0;
  for (let i = 0; i < n; i++) {
    const cur = line[idx];
    out[i] = cur;
    lp = damp * cur + (1 - damp) * lp; // Einpol-Tiefpass im Rueckkopplungsweg
    line[idx] = 0.9965 * lp;
    idx = (idx + 1) % N;
  }
  return out;
}

function synthPluck(fs, o) {
  const f = clamp(finiteOr(o.freq, 196), 165, 220);
  const y = karplusStrong(fs, f, 1.6, 0.45, o.seed ?? 23);
  let w = bandpassChain(y, fs, 70, 650);
  w = lowpassBiquad(w, fs, 380);
  w = lowpassBiquad(w, fs, 380);
  return edgeFade(w, fs, 0.001, 0.08);
}

function drumHit(fs, f0, durSec, seed) {
  const n = Math.round(durSec * fs);
  const out = new Float64Array(n);
  // Membranmoden (Verhaeltnisse angelehnt an eine Kreismembran), abfallende Tonhoehe
  const modes = [[1.0, 1.0, 0.45], [1.59, 0.55, 0.28], [2.14, 0.35, 0.18], [2.30, 0.25, 0.14], [2.65, 0.18, 0.1]];
  for (const [ratio, amp, tau] of modes) {
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / fs;
      const f = f0 * ratio * (1 + 0.18 * Math.exp(-t / 0.025));
      ph += (2 * Math.PI * f) / fs;
      out[i] += amp * Math.sin(ph) * Math.exp(-t / tau) * (1 - Math.exp(-t / 0.002));
    }
  }
  const nz = bandpassChain(noise(n, seed), fs, 120, 700);
  for (let i = 0; i < n; i++) out[i] += 0.35 * nz[i] * Math.exp(-(i / fs) / 0.012);
  return out;
}

function synthPercussion(fs, o) {
  const n = Math.round(1.8 * fs);
  const out = new Float64Array(n);
  const hits = [[0.0, 110, 1.0], [0.5, 146.8, 0.85], [1.0, 98, 1.0]];
  hits.forEach(([t, f, g], k) => addAt(out, drumHit(fs, clamp(f, 95, 180), 1.8 - t, 31 + k), Math.round(t * fs), g));
  return edgeFade(bandpassChain(out, fs, 45, 700), fs, 0.001, 0.08);
}

/** Quelle mit Obertonreihe, bandbegrenzt (Grundton bis Bandgrenze). */
function glottalVoice(fs, n, f0, bandHz, vib) {
  const out = new Float64Array(n);
  const maxH = Math.floor(bandHz / f0);
  let ph = 0;
  const phases = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    const f = f0 * (1 + vib * Math.sin(2 * Math.PI * 5.1 * t));
    ph += (2 * Math.PI * f) / fs;
    phases[i] = ph;
  }
  for (let h = 1; h <= maxH; h++) {
    const amp = 1 / Math.pow(h, 1.1); // glottisaehnliches Spektrum
    for (let i = 0; i < n; i++) out[i] += amp * Math.sin(h * phases[i]);
  }
  return out;
}

function formant(x, fs, freqs, qs, gains) {
  const out = new Float64Array(x.length);
  freqs.forEach((f, k) => {
    const y = bandpassBiquad(x, fs, f, qs[k]);
    for (let i = 0; i < x.length; i++) out[i] += gains[k] * y[i];
  });
  return out;
}

function synthVocal(fs, o) {
  const dur = 2.0;
  const n = Math.round(dur * fs);
  const out = new Float64Array(n);
  const notes = [110, 164.81, 220, 329.63]; // A2 E3 A3 E4 -> Akkord im Register 110-330 Hz
  const band = finiteOr(o.bandHz, DEFAULT_BAND_HZ);
  notes.forEach((f, k) => {
    const src = glottalVoice(fs, n, f, band, 0.004);
    // Vokal "o"/"a"-Formanten, tief gehalten
    const y = formant(src, fs, [500, 850, 2400 > band ? band * 0.9 : 2400], [7, 8, 9], [1.0, 0.45, 0.08]);
    for (let i = 0; i < n; i++) {
      const t = i / fs;
      const env = Math.min(1, t / 0.12) * (t > dur - 0.35 ? Math.max(0, (dur - t) / 0.35) : 1);
      out[i] += (k === 3 ? 0.35 : 1) * y[i] * env;
    }
  });
  return edgeFade(bandpassChain(out, fs, 60, band), fs, 0.005, 0.05);
}

function baroqueTone(fs, f, durSec) {
  const n = Math.round(durSec * fs);
  const out = new Float64Array(n);
  // Cembalo-artig: additive Obertonreihe mit schnellerem Abklingen hoher Teilloene
  const harms = [1, 0.55, 0.38, 0.22, 0.14, 0.09, 0.06, 0.04];
  harms.forEach((a, k) => {
    const h = k + 1;
    if (f * h > 715) return;
    const tau = 0.55 / Math.sqrt(h);
    for (let i = 0; i < n; i++) {
      const t = i / fs;
      out[i] += a * Math.sin(2 * Math.PI * f * h * t) * Math.exp(-t / tau) * (1 - Math.exp(-t / 0.003));
    }
  });
  return edgeFade(out, fs, 0.0005, 0.02);
}

function synthBaroque(fs, o) {
  const dur = 2.2;
  const n = Math.round(dur * fs);
  const out = new Float64Array(n);
  // D-Moll-Motiv, 8 Toene, 147-392 Hz
  const notes = [293.66, 349.23, 392.0, 349.23, 293.66, 220.0, 261.63, 146.83];
  const step = 0.25;
  notes.forEach((f, k) => {
    const start = k * step;
    const len = k === notes.length - 1 ? dur - start : step * 1.35;
    addAt(out, baroqueTone(fs, f, len), Math.round(start * fs), k === notes.length - 1 ? 1.1 : 1);
  });
  return edgeFade(bandpassChain(out, fs, 60, 700), fs, 0.001, 0.06);
}

const SYNTHS = { clap: synthClap, pluck: synthPluck, percussion: synthPercussion, vocal_chord: synthVocal, baroque_motif: synthBaroque };

/**
 * Erzeugt einen trockenen Referenzklang.
 * @param {string} sourceId
 * @param {number} [sampleRate=48000]
 * @param {object} [opts] peak (0.8), bandHz (715), seed, freq
 */
export function synthesizeDrySource(sourceId, sampleRate = 48000, opts = {}) {
  const fn = SYNTHS[sourceId];
  if (!fn) throw new RangeError("Unbekannte Quelle: " + sourceId);
  const fs = sampleRate > 0 ? sampleRate : 48000;
  let y = fn(fs, opts);
  for (let i = 0; i < y.length; i++) if (!Number.isFinite(y[i])) y[i] = 0;
  removeMean(y);
  y = highpassBiquad(y, fs, 30);
  removeMean(y);
  y[y.length - 1] = 0;
  const target = Math.min(finiteOr(opts.peak, 0.8), 0.89);
  const pk = maxAbs(y);
  if (pk > EPS) for (let i = 0; i < y.length; i++) y[i] *= target / pk;
  const out = Float32Array.from(y);
  const p2 = maxAbs(out);
  if (p2 > 0.89) for (let i = 0; i < out.length; i++) out[i] *= 0.89 / p2;
  return out;
}

/* ------------------------------------------------------------------ */
/* Browser-Engine                                                      */
/* ------------------------------------------------------------------ */

/**
 * @param {object} [opts] contextFactory, targetSampleRate, volume (0.7), wetMix (0.75), bandHz
 */
export function createHallwerkAudioEngine(opts = {}) {
  let ctx = null;
  let muted = true;
  let unlocked = false;
  let disposed = false;
  let volume = clamp(finiteOr(opts.volume, 0.7), 0, 1);
  let wetMix = clamp(finiteOr(opts.wetMix, 0.75), 0, 1);
  let pendingIr = null; // { samples, sampleRate, info }
  let irInfo = null;
  let hasIr = false;
  let irSerial = 0;
  const nodes = {};
  const voices = new Set();
  const dryCache = new Map();
  const ramp = 0.02;

  const now = () => (ctx ? ctx.currentTime : 0);

  function rampTo(param, value, t = ramp) {
    const t0 = now();
    if (param.cancelScheduledValues) param.cancelScheduledValues(t0);
    if (param.setTargetAtTime) param.setTargetAtTime(value, t0, t / 3);
    else param.value = value;
  }

  function masterTarget() {
    return muted ? 0 : volume;
  }

  function applyMix(mix, immediate = false) {
    if (!nodes.dry) return;
    const dry = Math.cos((mix * Math.PI) / 2);
    const wet = Math.sin((mix * Math.PI) / 2) * (hasIr ? 1 : 0);
    if (immediate) {
      nodes.dry.gain.value = dry;
      nodes.wet.gain.value = wet;
    } else {
      rampTo(nodes.dry.gain, dry);
      rampTo(nodes.wet.gain, wet);
    }
  }

  function makeContext() {
    if (typeof opts.contextFactory === "function") return opts.contextFactory();
    const AC = typeof globalThis !== "undefined" && (globalThis.AudioContext || globalThis.webkitAudioContext);
    if (!AC) throw new Error("Web Audio wird hier nicht unterstuetzt");
    return new AC();
  }

  function buildGraph() {
    nodes.input = ctx.createGain();
    nodes.dry = ctx.createGain();
    nodes.wet = ctx.createGain();
    nodes.convA = ctx.createConvolver();
    nodes.convB = ctx.createConvolver();
    nodes.convA.normalize = false;
    nodes.convB.normalize = false;
    nodes.convGainA = ctx.createGain();
    nodes.convGainB = ctx.createGain();
    nodes.convGainA.gain.value = 1;
    nodes.convGainB.gain.value = 0;
    nodes.activeConv = "A";
    nodes.master = ctx.createGain();
    nodes.master.gain.value = 0;
    nodes.comp = ctx.createDynamicsCompressor();
    nodes.comp.threshold.value = -3;
    nodes.comp.knee.value = 6;
    nodes.comp.ratio.value = 12;
    nodes.comp.attack.value = 0.003;
    nodes.comp.release.value = 0.15;

    nodes.input.connect(nodes.dry);
    nodes.dry.connect(nodes.master);
    nodes.input.connect(nodes.convA);
    nodes.input.connect(nodes.convB);
    nodes.convA.connect(nodes.convGainA);
    nodes.convB.connect(nodes.convGainB);
    nodes.convGainA.connect(nodes.wet);
    nodes.convGainB.connect(nodes.wet);
    nodes.wet.connect(nodes.master);
    nodes.master.connect(nodes.comp);
    nodes.comp.connect(ctx.destination);
    applyMix(wetMix, true);
  }

  function toAudioBuffer(samples, sr) {
    const buf = ctx.createBuffer(1, Math.max(1, samples.length), sr);
    buf.getChannelData(0).set(samples);
    return buf;
  }

  /** Laedt die IR knackfrei per Crossfade zwischen zwei ConvolverNodes. */
  function applyIr(ir) {
    const buf = toAudioBuffer(ir.samples, ir.sampleRate);
    const useA = nodes.activeConv === "B" || !hasIr;
    const next = useA ? "A" : "B";
    const prev = useA ? "B" : "A";
    nodes["conv" + next].buffer = buf;
    if (!hasIr) {
      nodes["convGain" + next].gain.value = 1;
      nodes["convGain" + prev].gain.value = 0;
    } else {
      rampTo(nodes["convGain" + next].gain, 1, 0.03);
      rampTo(nodes["convGain" + prev].gain, 0, 0.03);
    }
    nodes.activeConv = next;
    hasIr = true;
    irInfo = ir.info;
    applyMix(wetMix);
  }

  async function unlock() {
    if (disposed) return false;
    if (!ctx) {
      ctx = makeContext();
      buildGraph();
      if (pendingIr) {
        // Vor dem Entsperren mit Standardrate vorbereitet: jetzt auf die echte Kontext-Rate bringen
        if (pendingIr.sampleRate !== ctx.sampleRate) {
          const info = prepareConvolverIr(pendingIr.rir, pendingIr.fsFdtd, ctx.sampleRate, pendingIr.prepOpts);
          pendingIr = { samples: info.samples, sampleRate: ctx.sampleRate, info };
        }
        applyIr(pendingIr);
        pendingIr = null;
      }
    }
    if (ctx.state === "suspended" && typeof ctx.resume === "function") {
      try { await ctx.resume(); } catch (e) { /* bleibt gesperrt, naechste Geste versucht erneut */ }
    }
    unlocked = true;
    rampTo(nodes.master.gain, masterTarget(), 0.05);
    return true;
  }

  function setMuted(m) {
    muted = !!m;
    if (!muted && !unlocked) return unlock();
    if (nodes.master) rampTo(nodes.master.gain, masterTarget(), 0.04);
    return Promise.resolve(unlocked);
  }

  function loadRir(rir, fsFdtd, prepOpts = {}) {
    const sr = ctx ? ctx.sampleRate : finiteOr(opts.targetSampleRate, 48000);
    const info = prepareConvolverIr(rir, fsFdtd, sr, prepOpts);
    const ir = { samples: info.samples, sampleRate: sr, info };
    irSerial++;
    if (ctx) {
      applyIr(ir);
    } else {
      pendingIr = { ...ir, rir: Float64Array.from(rir, (v) => (Number.isFinite(v) ? v : 0)), fsFdtd, prepOpts };
      irInfo = info;
      hasIr = true;
    }
    return info;
  }

  function getDry(id) {
    const key = id + "@" + ctx.sampleRate;
    if (!dryCache.has(key)) dryCache.set(key, synthesizeDrySource(id, ctx.sampleRate, { bandHz: opts.bandHz }));
    return dryCache.get(key);
  }

  function playSource(sourceId, playOpts = {}) {
    if (!SYNTHS[sourceId]) throw new RangeError("Unbekannte Quelle: " + sourceId);
    if (disposed || muted || !ctx || !unlocked) return null;
    if (playOpts.wetMix !== undefined) {
      wetMix = clamp(finiteOr(+playOpts.wetMix, wetMix), 0, 1);
      applyMix(wetMix);
    }
    const data = getDry(sourceId);
    const src = ctx.createBufferSource();
    src.buffer = toAudioBuffer(data, ctx.sampleRate);
    const g = ctx.createGain();
    g.gain.value = 1;
    src.connect(g);
    g.connect(nodes.input);
    const voice = { src, g };
    voices.add(voice);
    src.onended = () => {
      voices.delete(voice);
      try { src.disconnect(); g.disconnect(); } catch (e) { /* schon getrennt */ }
    };
    src.start(now() + 0.005);
    return voice;
  }

  function stop() {
    for (const v of voices) {
      rampTo(v.g.gain, 0, 0.015);
      try { v.src.stop(now() + 0.06); } catch (e) { /* bereits gestoppt */ }
    }
    voices.clear();
  }

  function dispose() {
    stop();
    disposed = true;
    if (ctx && typeof ctx.close === "function") {
      try { const p = ctx.close(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignorieren */ }
    }
    ctx = null;
    unlocked = false;
    dryCache.clear();
  }

  return {
    isMuted: () => muted,
    setMuted,
    unlock,
    loadRir,
    setWetMix(v) {
      wetMix = clamp(finiteOr(+v, wetMix), 0, 1);
      applyMix(wetMix);
      return wetMix;
    },
    setVolume(v) {
      volume = clamp(finiteOr(+v, volume), 0, 1);
      if (nodes.master) rampTo(nodes.master.gain, masterTarget(), 0.03);
      return volume;
    },
    getVolume: () => volume,
    playSource,
    stop,
    dispose,
    getStatus: () => ({
      muted,
      unlocked,
      hasIr,
      irInfo,
      wetMix,
      volume,
      contextState: ctx ? ctx.state : "none",
      sampleRate: ctx ? ctx.sampleRate : null,
      activeVoices: voices.size,
      irSerial,
    }),
  };
}
