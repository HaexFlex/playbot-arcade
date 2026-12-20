/**
 * Trommelklang Phase 4 - praeregistrierter ABX-Blindtest (Schaerfung e, PLAN.md)
 * Frage pro Durchgang: Ist X «gleiche Trommel, anderer Anschlagort» oder der «isospektrale Zwilling»?
 * Reines ES-Modul, keine Abhaengigkeiten, keine DOM-Abhaengigkeit.
 */

export const ABX_ENGINE_VERSION = "1.0.0";

export const PREREGISTRATION = Object.freeze({
  question_en: "Is X the same drum struck at another place, or the isospectral twin?",
  question_de: "Ist X dieselbe Trommel an einem anderen Anschlagort oder der isospektrale Zwilling?",
  trialsPerSession: 12,
  balance: { same: 6, twin: 6 },
  chanceLevel: 0.5,
  test: "exact two-sided binomial test against p = 0.5",
  alpha: 0.05,
  referenceDrum: 0,
  loudness: "all stimuli RMS-normalised (tolerance <= 0.1 dB), peak < -1 dBFS",
  reporting: "result is reported even if not significant",
});

/** Mulberry32: kleiner, reproduzierbarer PRNG. */
export function mulberry32(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFrom(seed) {
  if (typeof seed === "number" && Number.isFinite(seed)) return seed >>> 0;
  const s = String(seed ?? "trommelklang-abx");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function shuffled(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}


/**
 * Vorab definierte Anschlagort-Paarungen (Index-basiert, fuer 2..n Anschlagorte gleich definiert).
 * Referenz-Trommel: drums[0]. n = Anzahl Anschlagpunkte.
 * - same: A = (0, i), X = (0, (i + step) mod n), step = max(1, floor(n/3));  i = 0..n-1
 * - twin: A = (0, i), X = (1, i)  (gleicher Index auf dem Zwilling);          i = 0..n-1
 * Hinweis: Die Buser-Transplantation bildet eine Kachel auf eine Summe mehrerer Kacheln ab,
 * es gibt also keine 1:1-Entsprechung von Anschlagpunkten; deshalb der gleiche Index.
 * n Anschlagorte -> n same-Paare und n twin-Paare; daraus werden je 6 ohne Wiederholung gezogen (bei n >= 6).
 */
export function definePairings(pair) {
  if (!pair || !Array.isArray(pair.drums) || pair.drums.length < 2) throw new TypeError("pair.drums[0|1] fehlt");
  const d0 = pair.drums[0], d1 = pair.drums[1];
  const n = d0.hit_points.length;
  if (n < 2) throw new RangeError("mindestens 2 Anschlagpunkte noetig");
  if (d1.hit_points.length !== n) throw new RangeError("Zwilling hat andere Anzahl Anschlagpunkte");
  const step = Math.max(1, Math.floor(n / 3));
  const same = [], twin = [];
  for (let i = 0; i < n; i++) {
    same.push({ kind: "same", ref: { drum: 0, hit: i }, x: { drum: 0, hit: (i + step) % n } });
    twin.push({ kind: "twin", ref: { drum: 0, hit: i }, x: { drum: 1, hit: i } });
  }
  return { n, step, same, twin };
}

const label = (pair, loc) => {
  const hp = pair.drums[loc.drum].hit_points[loc.hit];
  return { ...loc, drumId: pair.drums[loc.drum].id, hitId: hp.id, label_en: hp.label_en, label_de: hp.label_de };
};

/**
 * Sitzung mit genau 12 Durchgaengen (6 same / 6 twin), reproduzierbar ueber seed.
 */
export function createAbxSession(pair, options = {}) {
  const { seed = "trommelklang-abx", trials = PREREGISTRATION.trialsPerSession } = options;
  if (trials !== 12) throw new RangeError("praeregistriert sind genau 12 Durchgaenge");
  const P = definePairings(pair);
  const rng = mulberry32(seedFrom(seed));
  const pick = (arr, k) => shuffled(arr, rng).slice(0, k);
  // Bei n < 6 werden Paare zyklisch wiederholt (kommt bei Schema v1.0 mit 7..21 nicht vor).
  const expand = (arr) => { const out = []; while (out.length < 6) out.push(...arr); return out; };
  const sameSel = pick(expand(P.same), 6);
  const twinSel = pick(expand(P.twin), 6);
  const order = shuffled([...sameSel, ...twinSel], rng);
  const list = order.map((p, idx) => ({
    index: idx,
    condition: p.kind,                          // 'same' | 'twin'  (Wahrheit, fuer UI verdeckt halten)
    A: label(pair, p.ref),
    X: label(pair, p.x),
    answer: null,
  }));

  const session = {
    pairId: pair.pair_id ?? null,
    seed,
    preregistration: PREREGISTRATION,
    pairings: P,
    trials: list,
    get current() { return list.findIndex((t) => t.answer == null); },
    /** Antwort: 'same' oder 'twin'. */
    answer(trialIndex, response) {
      if (!["same", "twin"].includes(response)) throw new RangeError("Antwort muss 'same' oder 'twin' sein");
      const t = list[trialIndex];
      if (!t) throw new RangeError("Durchgang ausserhalb 0..11");
      t.answer = response;
      return t.answer === t.condition;
    },
    responses() { return list.map((t) => t.answer); },
    evaluate(lang = "en") { return evaluateSession(session, lang); },
  };
  return session;
}

function logChoose(n, k) {
  let s = 0;
  for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i);
  return s;
}

/** Exakter zweiseitiger Binomialtest gegen p = 0.5. */
export function exactBinomialTwoSided(k, n) {
  if (!Number.isInteger(n) || n < 0 || !Number.isInteger(k) || k < 0 || k > n) throw new RangeError("0 <= k <= n, ganzzahlig");
  const logp = (i) => logChoose(n, i) - n * Math.LN2;
  const obs = logp(k);
  let s = 0;
  for (let i = 0; i <= n; i++) {
    const lp = logp(i);
    if (lp <= obs + 1e-12) s += Math.exp(lp);
  }
  return Math.min(1, s);
}

/** Zweiseitiges Clopper-Pearson-Intervall (95 %) fuer die Trefferquote. */
export function clopperPearson(k, n, alpha = 0.05) {
  // Bisektion ueber die Binomial-CDF
  const cdf = (kk, p) => { let s = 0; for (let i = 0; i <= kk; i++) s += Math.exp(logChoose(n, i) + i * Math.log(p) + (n - i) * Math.log(1 - p)); return s; };
  let lo = 0, hi = 1;
  if (k > 0) { let a = 0, b = 1; for (let it = 0; it < 100; it++) { const m = (a + b) / 2; if (1 - cdf(k - 1, m) < alpha / 2) a = m; else b = m; } lo = (a + b) / 2; }
  if (k < n) { let a = 0, b = 1; for (let it = 0; it < 100; it++) { const m = (a + b) / 2; if (cdf(k, m) > alpha / 2) a = m; else b = m; } hi = (a + b) / 2; }
  return [lo, hi];
}

const fmtP = (p) => (p < 0.001 ? p.toExponential(2) : p.toFixed(3));
const pct = (x) => Math.round(x * 100) + " %";

export const TEXTS = Object.freeze({
  en: {
    incomplete: (a, n) => "Session incomplete: " + a + " of " + n + " trials answered.",
    head: (k, n, acc, p) => "Correct: " + k + " of " + n + " (" + pct(acc) + "). Exact two-sided binomial test against 50 %: p = " + fmtP(p) + ".",
    ci: (lo, hi) => "95 % confidence interval for the hit rate: " + pct(lo) + " to " + pct(hi) + ".",
    sigAbove: "The hit rate is above chance level (p < 0.05). This suggests the two cases can be told apart, but it does not say which cue was used.",
    sigBelow: "The hit rate is below chance level (p < 0.05). This is unusual and should be checked (for example swapped labels) before interpreting it.",
    ns: "Not significant (p >= 0.05): the result is compatible with guessing. This does not prove that the sounds are indistinguishable; with only 12 trials the test has low power.",
    split: (s, t) => "Same drum, other place: " + s + ". Twin: " + t + ".",
  },
  "de-CH": {
    incomplete: (a, n) => "Sitzung unvollstaendig: " + a + " von " + n + " Durchgaengen beantwortet.",
    head: (k, n, acc, p) => "Richtig: " + k + " von " + n + " (" + pct(acc) + "). Exakter zweiseitiger Binomialtest gegen 50 %: p = " + fmtP(p) + ".",
    ci: (lo, hi) => "95-%-Konfidenzintervall fuer die Trefferquote: " + pct(lo) + " bis " + pct(hi) + ".",
    sigAbove: "Die Trefferquote liegt ueber dem Zufallsniveau (p < 0.05). Das spricht dafuer, dass die beiden Faelle unterscheidbar sind, sagt aber nicht, woran.",
    sigBelow: "Die Trefferquote liegt unter dem Zufallsniveau (p < 0.05). Das ist ungewoehnlich und sollte vor der Deutung geprueft werden (zum Beispiel vertauschte Beschriftungen).",
    ns: "Nicht signifikant (p >= 0.05): Das Ergebnis ist mit Raten vereinbar. Das beweist nicht, dass die Klaenge ununterscheidbar sind; mit nur 12 Durchgaengen hat der Test wenig Power.",
    split: (s, t) => "Gleiche Trommel, anderer Ort: " + s + ". Zwilling: " + t + ".",
  },
});

export function evaluateSession(session, lang = "en") {
  const L = lang === "de" || lang === "de-CH" ? "de-CH" : "en";
  const T = TEXTS[L];
  const trials = session.trials;
  const n = trials.length;
  const answered = trials.filter((t) => t.answer != null).length;
  if (answered < n) return { complete: false, answered, n, lang: L, text: T.incomplete(answered, n) };
  const correct = trials.filter((t) => t.answer === t.condition);
  const k = correct.length;
  const p = exactBinomialTwoSided(k, n);
  const acc = k / n;
  const [lo, hi] = clopperPearson(k, n);
  const by = (c) => { const ts = trials.filter((t) => t.condition === c); return ts.filter((t) => t.answer === c).length + "/" + ts.length; };
  const sig = p < PREREGISTRATION.alpha;
  const verdict = !sig ? "not_significant" : acc > 0.5 ? "above_chance" : "below_chance";
  const parts = [T.head(k, n, acc, p), T.ci(lo, hi), T.split(by("same"), by("twin")),
    verdict === "above_chance" ? T.sigAbove : verdict === "below_chance" ? T.sigBelow : T.ns];
  return { complete: true, n, k, accuracy: acc, pValue: p, ci95: [lo, hi], significant: sig, verdict, lang: L, text: parts.join(" ") };
}

export default createAbxSession;
