/**
* Trommelklang Phase 4 - modale Web-Audio-Synthese (Schema v1.0)
* Reines ES-Modul, keine Abhaengigkeiten, keine DOM-Abhaengigkeit.
*
* Modell pro Anschlag (bis 50 Moden):
*   y(t) = env(t) * sum_k a_k * exp(-sigma_k * t) * sin(omega_k * t)
*   omega_k = 2*pi * frequency_hz_k * pitchScale
*   a_k     = |phi_k(x_hit)| * micWeight_k * mallet_k(f_k)
*   sigma_k = decay_k * decayScale            (decay aus JSON, 1/s; steigt mit f)
*             + extraDamping * max(0, f_k - f_1) / 100
* env(t): raised-cosine Attack (1-4 ms, Standard 2.5 ms), am Ende 30 ms Ausblendung.
* Danach: DC-Abzug, RMS-Normalisierung auf targetRms, Peak-Schutz (< -1 dBFS).
*/

export const MODAL_SYNTH_VERSION = "1.0.0";

export const DEFAULT_RENDER = Object.freeze({
sampleRate: 44100,
duration: 1.2,
targetRms: 0.12,
peakCeiling: 0.85,      // < 0.891 = -1 dBFS
pitchScale: 1,
mallet: "medium",
attackMs: 2.5,
releaseMs: 30,
decayScale: 1,
extraDamping: 0,
maxModes: 50,
micWeight: null,        // null | number | number[] (pro Mode) | (mode, k) => number
normalize: true,
});

const MALLET_CUTOFF = { soft: 240, medium: 650, hard: 6000 };

/** Schlaegel-Gewichtung (Spektral-Rolloff durch Kontaktzeit). */
export function malletGain(mallet, fHz) {
let fc;
if (typeof mallet === "number" && Number.isFinite(mallet)) {
const h = Math.min(1, Math.max(0, mallet));
fc = MALLET_CUTOFF.soft * Math.pow(MALLET_CUTOFF.hard / MALLET_CUTOFF.soft, h);
} else {
fc = MALLET_CUTOFF[mallet] ?? MALLET_CUTOFF.medium;
}
const r2 = (fHz / fc) * (fHz / fc);
return 1 / (1 + r2 * r2); // 4. Ordnung
}

function micWeightFor(mw, mode, k) {
if (mw == null) return 1;
if (typeof mw === "number") return mw;
if (Array.isArray(mw)) return Number.isFinite(mw[k]) ? mw[k] : 1;
if (typeof mw === "function") {
const v = mw(mode, k);
return Number.isFinite(v) ? v : 1;
}
return 1;
}

/** Moden-Parameter fuer einen Anschlag (dieselbe Formel fuer Live und Offline). */
export function modalPartials(drum, hitIndex, opts = {}) {
const o = { ...DEFAULT_RENDER, ...opts };
if (!drum || !Array.isArray(drum.modes)) throw new TypeError("drum.modes fehlt");
const nHits = drum.hit_points ? drum.hit_points.length : (drum.modes[0]?.hit_amplitudes?.length ?? 0);
if (!Number.isInteger(hitIndex) || hitIndex < 0 || hitIndex >= nHits) {
throw new RangeError("hitIndex ausserhalb von hit_points: " + hitIndex);
}
const modes = drum.modes.slice(0, Math.max(1, Math.min(o.maxModes, drum.modes.length)));
const f1 = modes[0].frequency_hz * o.pitchScale;
const out = [];
for (let k = 0; k < modes.length; k++) {
const m = modes[k];
const f = m.frequency_hz * o.pitchScale;
if (!(f > 0) || f >= o.sampleRate / 2) continue;
const phi = Array.isArray(m.hit_amplitudes) ? m.hit_amplitudes[hitIndex] : 0;
const amp = Math.abs(phi || 0) * micWeightFor(o.micWeight, m, k) * malletGain(o.mallet, f);
const decay = Number.isFinite(m.decay) ? m.decay : 0.8 + 0.004 * m.frequency_hz;
const sigma = Math.max(0.05, decay * o.decayScale + o.extraDamping * Math.max(0, f - f1) / 100);
out.push({ k: m.k ?? k + 1, f, omega: 2 * Math.PI * f, amp, sigma });
}
return out;
}

/**
* Moden-Parameter direkt aus Frequenzen (Hz) und freien Anregungskoeffizienten c_k(x_hit).
* Nutzt dieselbe Schlaegel-, Mikrofon- und Daempfungsformel wie modalPartials.
*/
export function partialsFromCoefficients(frequencies, coeffs, opts = {}) {
const o = { ...DEFAULT_RENDER, ...opts };
if (!frequencies || typeof frequencies.length !== "number" || frequencies.length === 0) {
throw new TypeError("frequencies fehlt");
}
if (!coeffs || typeof coeffs.length !== "number") {
throw new TypeError("coeffs fehlt");
}
const n = Math.min(frequencies.length, coeffs.length, Math.max(1, o.maxModes));
const decays = o.decays;
const f1Raw = Number(frequencies[0]);
const f1 = (Number.isFinite(f1Raw) ? f1Raw : 0) * o.pitchScale;
const out = [];
for (let k = 0; k < n; k++) {
const fRaw = Number(frequencies[k]);
const f = fRaw * o.pitchScale;
if (!(f > 0) || f >= o.sampleRate / 2) continue;
const ck = Number(coeffs[k]);
const modeStub = { k: k + 1, frequency_hz: fRaw };
const amp = Math.abs(Number.isFinite(ck) ? ck : 0) * micWeightFor(o.micWeight, modeStub, k) * malletGain(o.mallet, f);
const dRaw = decays && decays.length > k ? Number(decays[k]) : NaN;
const decay = Number.isFinite(dRaw) ? dRaw : 0.8 + 0.004 * fRaw;
const sigma = Math.max(0.05, decay * o.decayScale + o.extraDamping * Math.max(0, f - f1) / 100);
out.push({ k: k + 1, f, omega: 2 * Math.PI * f, amp, sigma });
}
return out;
}

export function rms(pcm) {
let s = 0;
for (let i = 0; i < pcm.length; i++) s += pcm[i] * pcm[i];
return Math.sqrt(s / Math.max(1, pcm.length));
}
export function peak(pcm) {
let p = 0;
for (let i = 0; i < pcm.length; i++) { const a = Math.abs(pcm[i]); if (a > p) p = a; }
return p;
}
export const db = (x) => 20 * Math.log10(Math.max(x, 1e-20));

function softClip(x, knee, ceiling) {
const a = Math.abs(x);
if (a <= knee) return x;
const span = ceiling - knee;
const y = knee + span * Math.tanh((a - knee) / span);
return x < 0 ? -y : y;
}

function renderPartialsRaw(parts, o) {
const sr = o.sampleRate;
const n = Math.max(1, Math.round(sr * o.duration));
const y = new Float64Array(n);
const dt = 1 / sr;
for (const p of parts) {
if (p.amp === 0) continue;
// Rekursion fuer sin/exp statt Math.sin/Math.exp pro Sample (schnell, deterministisch)
const w = p.omega * dt;
const cw = Math.cos(w), sw = Math.sin(w);
const r = Math.exp(-p.sigma * dt);
// Zustand z = exp(-sigma t) * exp(i w t); Imaginaerteil = Huellkurve * sin
let re = 1, im = 0;
const er = r * cw, ei = r * sw;
for (let i = 0; i < n; i++) {
y[i] += p.amp * im;
const nr = re * er - im * ei;
im = re * ei + im * er;
re = nr;
}
}
// Attack (raised cosine) und End-Release
const attMs = Math.min(4, Math.max(1, o.attackMs));
const att = Math.max(1, Math.round(sr * attMs / 1000));
for (let i = 0; i < Math.min(att, n); i++) y[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / att);
const rel = Math.max(1, Math.round(sr * o.releaseMs / 1000));
for (let j = 0; j < Math.min(rel, n); j++) {
const i = n - 1 - j;
y[i] *= 0.5 - 0.5 * Math.cos(Math.PI * j / rel);
}
// DC-Abzug
let mean = 0;
for (let i = 0; i < n; i++) mean += y[i];
mean /= n;
const out = new Float32Array(n);
for (let i = 0; i < n; i++) out[i] = y[i] - mean;
// DC-Abzug erneut an den Raendern ausblenden, damit Start und Ende exakt 0 sind
for (let i = 0; i < Math.min(att, n); i++) out[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / att);
for (let j = 0; j < Math.min(rel, n); j++) { const i = n - 1 - j; out[i] *= 0.5 - 0.5 * Math.cos(Math.PI * j / rel); }
return out;
}

function normalizePCM(out, o) {
if (!o.normalize) return out;
const n = out.length;
const ceiling = Math.min(o.peakCeiling, 0.89);
const knee = 0.8 * ceiling;
let limited = false;
for (let iter = 0; iter < 8; iter++) {
const r = rms(out);
if (!(r > 0)) break;
const g = o.targetRms / r;
for (let i = 0; i < n; i++) out[i] *= g;
const pk = peak(out);
if (pk <= ceiling) break;
limited = true;
for (let i = 0; i < n; i++) out[i] = softClip(out[i], knee, ceiling);
}
// Harte Sicherheitsgrenze (sollte nach Soft-Clip nie greifen)
const pk = peak(out);
if (pk > ceiling) { const g = ceiling / pk; for (let i = 0; i < n; i++) out[i] *= g; }
Object.defineProperty(out, "limited", { value: limited, enumerable: false });
return out;
}

/** Unnormierter Rohrender (vor Normalisierung), deterministisch. */
export function renderStrikeRaw(drum, hitIndex, opts = {}) {
const o = { ...DEFAULT_RENDER, ...opts };
return renderPartialsRaw(modalPartials(drum, hitIndex, o), o);
}

/**
* Deterministischer Offline-Render: Float32Array, RMS = targetRms (<= 0.1 dB), Peak < peakCeiling.
* Gleiche Eingaben -> bitgleiche Ausgabe.
*/
export function renderStrikePCM(drum, hitIndex, opts = {}) {
const o = { ...DEFAULT_RENDER, ...opts };
return normalizePCM(renderStrikeRaw(drum, hitIndex, o), o);
}

/** Unnormierter Rohrender fuer freie Anregungskoeffizienten c_k(x_hit). */
export function renderCoefficientsRaw(frequencies, coeffs, opts = {}) {
const o = { ...DEFAULT_RENDER, ...opts };
return renderPartialsRaw(partialsFromCoefficients(frequencies, coeffs, o), o);
}

/** Deterministischer Offline-Render fuer freie Anregungskoeffizienten c_k(x_hit). */
export function renderCoefficientsPCM(frequencies, coeffs, opts = {}) {
const o = { ...DEFAULT_RENDER, ...opts };
return normalizePCM(renderCoefficientsRaw(frequencies, coeffs, o), o);
}

/** Log-Magnitude-Spektrum (Hann, FFT radix-2, zero-padded). */
export function magnitudeSpectrum(pcm, fftSize = 65536) {
const N = fftSize;
const re = new Float64Array(N), im = new Float64Array(N);
const len = Math.min(pcm.length, N);
for (let i = 0; i < len; i++) re[i] = pcm[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / Math.max(1, len - 1)));
// bit reversal
for (let i = 1, j = 0; i < N; i++) {
let bit = N >> 1;
for (; j & bit; bit >>= 1) j ^= bit;
j ^= bit;
if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; }
}
for (let l = 2; l <= N; l <<= 1) {
const ang = -2 * Math.PI / l, wr = Math.cos(ang), wi = Math.sin(ang);
for (let i = 0; i < N; i += l) {
let cr = 1, ci = 0;
for (let k = 0; k < l / 2; k++) {
const a = i + k, b = a + l / 2;
const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
re[b] = re[a] - xr; im[b] = im[a] - xi;
re[a] += xr; im[a] += xi;
const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
}
}
}
const mag = new Float64Array(N / 2 + 1);
for (let i = 0; i <= N / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
return mag;
}

/**
* Spektrale Distanz zweier Signale in dB: RMS der Differenz der log-Magnitude-Spektren
* (auf gleiche Energie normiert), ueber Bins von fMin..fMax.
*/
export function spectralDistanceDb(a, b, sampleRate = 44100, fMin = 60, fMax = 1200) {
const N = 65536;
const ma = magnitudeSpectrum(a, N), mb = magnitudeSpectrum(b, N);
const i0 = Math.max(1, Math.floor(fMin * N / sampleRate)), i1 = Math.min(ma.length - 1, Math.ceil(fMax * N / sampleRate));
let ea = 0, eb = 0;
for (let i = i0; i <= i1; i++) { ea += ma[i] * ma[i]; eb += mb[i] * mb[i]; }
const na = Math.sqrt(ea) || 1, nb = Math.sqrt(eb) || 1;
let s = 0, c = 0;
for (let i = i0; i <= i1; i++) {
const la = 20 * Math.log10(ma[i] / na + 1e-6), lb = 20 * Math.log10(mb[i] / nb + 1e-6);
s += (la - lb) * (la - lb); c++;
}
return Math.sqrt(s / Math.max(1, c));
}

// ---------------------------------------------------------------------------
// Web-Audio-Wiedergabe
// ---------------------------------------------------------------------------

function defaultContextFactory() {
const g = globalThis;
const Ctor = g.AudioContext || g.webkitAudioContext;
if (!Ctor) throw new Error("Web Audio API nicht verfuegbar");
return new Ctor({ latencyHint: "interactive" });
}

export function createModalSynth(options = {}) {
const cfg = {
maxVoices: 4,
targetRms: 0.12,
volume: 0.5,          // leise Voreinstellung
muted: false,
stealFadeMs: 15,
cacheSize: 96,
contextFactory: null,
onLatency: null,
render: {},
...options,
};
cfg.maxVoices = Math.max(1, Math.floor(cfg.maxVoices));
const renderDefaults = { targetRms: cfg.targetRms, ...cfg.render };

let ctx = null;
let master = null;
let muted = !!cfg.muted;
let volume = clamp01(cfg.volume);
let disposed = false;
let unlockPromise = null;
const voices = [];   // aktive Stimmen, aelteste zuerst
const cache = new Map();
const stats = {
totalStrikes: 0, stolenVoices: 0, blockedStrikes: 0,
lastLatencyMs: null, avgLatencyMs: null, maxLatencyMs: null, latencySamples: 0, _latSum: 0,
contextsCreated: 0, cacheHits: 0, cacheMisses: 0, lastRenderMs: null,
};

function clamp01(v) { v = Number(v); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0; }
function now() { return (globalThis.performance && performance.now) ? performance.now() : Date.now(); }

function applyMaster(tc = 0.01) {
if (!master || !ctx) return;
const target = muted ? 0 : volume;
const t = ctx.currentTime;
try {
master.gain.cancelScheduledValues(t);
master.gain.setTargetAtTime(target, t, tc);
} catch { master.gain.value = target; }
}

/** Nur aus einer Nutzergeste aufrufen. Erzeugt den AudioContext beim ersten Aufruf. */
function unlock() {
if (disposed) return Promise.resolve(false);
if (!ctx) {
ctx = (cfg.contextFactory || defaultContextFactory)();
stats.contextsCreated++;
master = ctx.createGain();
master.gain.value = muted ? 0 : volume;
master.connect(ctx.destination);
}
const p = (ctx.state === "suspended" && typeof ctx.resume === "function") ? ctx.resume() : Promise.resolve();
unlockPromise = Promise.resolve(p).then(() => true, () => false);
// iOS: stiller 1-Sample-Puffer innerhalb der Geste
try {
const b = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
const s = ctx.createBufferSource();
s.buffer = b; s.connect(master); s.start(0);
} catch { /* egal */ }
return unlockPromise;
}

function cacheKey(drum, hitIndex, o) {
const id = drum.id ?? drum.pair_id ?? "drum";
return id + "|" + hitIndex + "|" + JSON.stringify(o, Object.keys(o).sort());
}

function getPCM(drum, hitIndex, o) {
const key = cacheKey(drum, hitIndex, o);
let pcm = cache.get(key);
if (pcm) { stats.cacheHits++; cache.delete(key); cache.set(key, pcm); return pcm; }
stats.cacheMisses++;
const t0 = now();
pcm = renderStrikePCM(drum, hitIndex, o);
stats.lastRenderMs = now() - t0;
cache.set(key, pcm);
if (cache.size > cfg.cacheSize) cache.delete(cache.keys().next().value);
return pcm;
}

function removeVoice(v) {
const i = voices.indexOf(v);
if (i >= 0) voices.splice(i, 1);
}

function fadeVoice(v, fadeMs) {
if (v.stopping) return;
v.stopping = true;
const t = ctx.currentTime;
const fade = Math.max(0.003, fadeMs / 1000);
try {
const g = v.gain.gain;
if (typeof g.cancelAndHoldAtTime === "function") g.cancelAndHoldAtTime(t);
else { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); }
g.linearRampToValueAtTime(0, t + fade);
v.src.stop(t + fade + 0.005);
} catch {
try { v.src.stop(); } catch { /* schon gestoppt */ }
}
}

function recordLatency(ms) {
stats.lastLatencyMs = ms;
stats.latencySamples++;
stats._latSum += ms;
stats.avgLatencyMs = stats._latSum / stats.latencySamples;
stats.maxLatencyMs = stats.maxLatencyMs == null ? ms : Math.max(stats.maxLatencyMs, ms);
if (typeof cfg.onLatency === "function") { try { cfg.onLatency(ms, getStats()); } catch { /* egal */ } }
}

/**
* Anschlag abspielen. eventTimeStamp optional: DOM-Event timeStamp (performance.now-Basis)
* fuer die Messung Eingabe -> Ton.
*/
function cacheKeyCoeffs(frequencies, coeffs, o, customKey) {
if (typeof customKey === "string" && customKey.length) return "coeff|" + customKey;
const n = Math.min(frequencies.length, coeffs.length, o.maxModes ?? DEFAULT_RENDER.maxModes);
let sig = "coeff|" + n + "|";
for (let k = 0; k < n; k++) {
sig += Math.round(Number(frequencies[k]) * 10) + ":" + Math.round(Math.abs(Number(coeffs[k])) * 1e4) + ",";
}
const { decays: _d, ...rest } = o;
return sig + "|" + JSON.stringify(rest, Object.keys(rest).sort());
}

function getCoeffsPCM(frequencies, coeffs, o, customKey) {
const key = cacheKeyCoeffs(frequencies, coeffs, o, customKey);
let pcm = cache.get(key);
if (pcm) { stats.cacheHits++; cache.delete(key); cache.set(key, pcm); return pcm; }
stats.cacheMisses++;
const t0 = now();
pcm = renderCoefficientsPCM(frequencies, coeffs, o);
stats.lastRenderMs = now() - t0;
cache.set(key, pcm);
if (cache.size > cfg.cacheSize) cache.delete(cache.keys().next().value);
return pcm;
}

function playPCM(pcm, sampleRate, velocity, eventTimeStamp, t0) {
while (voices.length >= cfg.maxVoices) {
const oldest = voices.find((v) => !v.stopping) || voices[0];
fadeVoice(oldest, cfg.stealFadeMs);
removeVoice(oldest);
stats.stolenVoices++;
}

const buf = ctx.createBuffer(1, pcm.length, sampleRate);
if (typeof buf.copyToChannel === "function") buf.copyToChannel(pcm, 0);
else buf.getChannelData(0).set(pcm);
const src = ctx.createBufferSource();
src.buffer = buf;
const gain = ctx.createGain();
const vel = Math.min(1.5, Math.max(0, Number(velocity) || 0));
gain.gain.value = vel;
src.connect(gain);
gain.connect(master);
const startAt = ctx.currentTime;
src.start(startAt);
const v = { src, gain, stopping: false, startedAt: startAt };
voices.push(v);
src.onended = () => { removeVoice(v); try { src.disconnect(); gain.disconnect(); } catch { /* egal */ } };

// Latenz: Render-/Scheduling-Zeit + Ausgabe-Latenz des Geraets
const sched = now() - t0;
const outLat = ((ctx.baseLatency || 0) + (ctx.outputLatency || 0)) * 1000;
const inputLag = (typeof eventTimeStamp === "number" && eventTimeStamp > 0) ? Math.max(0, t0 - eventTimeStamp) : 0;
recordLatency(sched + outLat + inputLag);
return { played: true, voice: v, pcm, latencyMs: stats.lastLatencyMs };
}

function strike(drum, hitIndex, opts = {}) {
stats.totalStrikes++;
if (disposed || !ctx) { stats.blockedStrikes++; return { played: false, reason: disposed ? "disposed" : "locked" }; }
if (ctx.state === "suspended" && typeof ctx.resume === "function") { try { ctx.resume(); } catch { /* egal */ } }
const t0 = now();
const { velocity = 1, eventTimeStamp = null, ...renderOpts } = opts || {};
const o = { ...renderDefaults, sampleRate: ctx.sampleRate || renderDefaults.sampleRate || 44100, ...renderOpts };
const pcm = getPCM(drum, hitIndex, o);
return playPCM(pcm, o.sampleRate, velocity, eventTimeStamp, t0);
}

/**
* Freier Anschlag aus Frequenzen (Hz) und Modalkoeffizienten c_k(x_hit),
* z. B. fuer beliebige Klickpunkte im Wellenmodus.
*/
function strikeFromCoefficients(frequencies, coeffs, opts = {}) {
stats.totalStrikes++;
if (disposed || !ctx) { stats.blockedStrikes++; return { played: false, reason: disposed ? "disposed" : "locked" }; }
if (ctx.state === "suspended" && typeof ctx.resume === "function") { try { ctx.resume(); } catch { /* egal */ } }
const t0 = now();
const { velocity = 1, eventTimeStamp = null, cacheKey: customKey = null, ...renderOpts } = opts || {};
const o = { ...renderDefaults, sampleRate: ctx.sampleRate || renderDefaults.sampleRate || 44100, ...renderOpts };
const pcm = getCoeffsPCM(frequencies, coeffs, o, customKey);
return playPCM(pcm, o.sampleRate, velocity, eventTimeStamp, t0);
}

function stopAll(fadeMs = 15) {
if (!ctx) return;
for (const v of voices.slice()) fadeVoice(v, fadeMs);
voices.length = 0;
}

function setMuted(m) { muted = !!m; applyMaster(0.01); return muted; }
function isMuted() { return muted; }
function setVolume(vv) { volume = clamp01(vv); applyMaster(0.01); return volume; }
function getVolume() { return volume; }

function getStats() {
return {
unlocked: !!ctx,
contextState: ctx ? ctx.state : "none",
contextsCreated: stats.contextsCreated,
activeVoices: voices.filter((v) => !v.stopping).length,
maxVoices: cfg.maxVoices,
totalStrikes: stats.totalStrikes,
stolenVoices: stats.stolenVoices,
blockedStrikes: stats.blockedStrikes,
muted, volume,
lastLatencyMs: stats.lastLatencyMs,
avgLatencyMs: stats.avgLatencyMs,
maxLatencyMs: stats.maxLatencyMs,
latencySamples: stats.latencySamples,
baseLatencyMs: ctx ? (ctx.baseLatency || 0) * 1000 : null,
outputLatencyMs: ctx ? (ctx.outputLatency || 0) * 1000 : null,
lastRenderMs: stats.lastRenderMs,
cacheHits: stats.cacheHits,
cacheMisses: stats.cacheMisses,
cacheSize: cache.size,
};
}

/** Vorwaermen: PCM fuer alle Anschlagorte rendern (z. B. nach unlock, damit der erste Anschlag schnell ist). */
function prewarm(drums, opts = {}) {
const list = Array.isArray(drums) ? drums : [drums];
let count = 0;
const sr = ctx ? ctx.sampleRate : (renderDefaults.sampleRate || 44100);
for (const d of list) {
const nh = d.hit_points ? d.hit_points.length : d.modes[0].hit_amplitudes.length;
for (let h = 0; h < nh; h++) { getPCM(d, h, { ...renderDefaults, sampleRate: sr, ...opts }); count++; }
}
return count;
}

function dispose() {
stopAll(5);
disposed = true;
cache.clear();
if (ctx) {
try { master.disconnect(); } catch { /* egal */ }
if (typeof ctx.close === "function") { try { ctx.close(); } catch { /* egal */ } }
}
ctx = null; master = null;
}

return {
unlock, unlockAudio: unlock,
strike, strikeFromCoefficients, stopAll, setMuted, isMuted, setVolume, getVolume, getStats, prewarm, dispose,
renderStrikePCM: (drum, hitIndex, opts = {}) => renderStrikePCM(drum, hitIndex, { ...renderDefaults, ...opts }),
renderCoefficientsPCM: (frequencies, coeffs, opts = {}) => renderCoefficientsPCM(frequencies, coeffs, { ...renderDefaults, ...opts }),
get context() { return ctx; },
get unlocked() { return !!ctx; },
};
}

export default createModalSynth;
