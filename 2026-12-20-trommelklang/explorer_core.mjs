/**
 * Trommelklang Phase 5a — Pure DOM-free core logic for the Isospectral Twin Explorer.
 * Works identically in Node.js (tests) and the browser (ES module).
 */
import { unpackMask, decodeChladniGrid } from "./decode_chladni.mjs";

export const I18N = {
  en: {
    title: "Trommelklang — Isospectral Twin Explorer",
    subtitle: "Two different polygons, identical Laplace eigenvalues. Can you hear the shape of a drum?",
    pairLabel: "Isospectral pair",
    modeLabel: "Eigenmode",
    drumA: "Drum A",
    drumB: "Drum B",
    overlayChladni: "Chladni nodal pattern",
    overlayTiles: "Buser transplantation tiles",
    overlayHits: "Hit points",
    area: "Area A",
    perimeter: "Perimeter L",
    cornerC: "Kac corner C",
    maxSpecDiff: "Max spectral diff (50 modes)",
    transpRes: "Transplantation residual",
    accuracyRef: "Reference (P2-FEM)",
    hitTitle: "Modal excitation at selected hit point",
    hitHint: "Tap any numbered point on Drum A or Drum B to inspect how strongly it excites modes 1–16.",
    hitSelected: "Selected",
    transpTitle: "Constructive Buser Transplantation T: Eig(A) -> Eig(B)",
    transpHint: "Tap any tile on Drum B to see the exact signed combination of reflected tiles from Drum A.",
    transpAll: "All target tiles",
    spectrumTitle: "First 50 Dirichlet Eigenvalues (Twin Comparison)",
    colMode: "Mode k",
    colLamA: "lambda A",
    colLamB: "lambda B",
    colFreq: "Freq (Hz)",
    colRelDiff: "Rel. diff",
    audioPending: "Modal audio engine (Phase 4, Klangwerk) plugs in here — visual excitation active.",
    audioReady: "Tap any hit point to strike the drum.",
    noChladni: "Chladni grid stored for modes 1–16 (bundle budget < 2.5 MB).",
    gatePass: "Gate PASS",
    gateUnconfirmed: "Unconfirmed",
  },
  "de-CH": {
    title: "Trommelklang — Isospektraler Zwillings-Explorer",
    subtitle: "Zwei verschiedene Polygone, identische Laplace-Eigenwerte. Kann man die Form einer Trommel hören?",
    pairLabel: "Isospektrales Paar",
    modeLabel: "Eigenmode",
    drumA: "Trommel A",
    drumB: "Trommel B",
    overlayChladni: "Chladni-Knotenmuster",
    overlayTiles: "Buser-Transplantationskacheln",
    overlayHits: "Anschlagpunkte",
    area: "Fläche A",
    perimeter: "Umfang L",
    cornerC: "Kac-Ecken C",
    maxSpecDiff: "Max. Spektraldifferenz (50 Moden)",
    transpRes: "Transplantations-Residuum",
    accuracyRef: "Referenz (P2-FEM)",
    hitTitle: "Modale Anregung am gewählten Anschlagpunkt",
    hitHint: "Tippe auf einen nummerierten Punkt auf Trommel A oder B, um zu sehen, wie stark er die Moden 1–16 anregt.",
    hitSelected: "Gewählt",
    transpTitle: "Konstruktive Buser-Transplantation T: Eig(A) -> Eig(B)",
    transpHint: "Tippe auf eine Kachel auf Trommel B, um die exakte vorzeichenbehaftete Überlagerung aus Trommel A zu sehen.",
    transpAll: "Alle Zielkacheln",
    spectrumTitle: "Erste 50 Dirichlet-Eigenwerte (Zwillingsvergleich)",
    colMode: "Mode k",
    colLamA: "lambda A",
    colLamB: "lambda B",
    colFreq: "Freq. (Hz)",
    colRelDiff: "Rel. Diff.",
    audioPending: "Modalsynthese-Engine (Phase 4, Klangwerk) dockt hier an — visuelle Anregung aktiv.",
    audioReady: "Tippe auf einen Anschlagpunkt, um die Trommel anzuschlagen.",
    noChladni: "Chladni-Gitter für Moden 1–16 gespeichert (Bundle-Budget < 2,5 MB).",
    gatePass: "Gate bestanden",
    gateUnconfirmed: "Unbestätigt",
  },
};

export function normalizeLang(raw) {
  if (!raw) return "de-CH";
  return String(raw).toLowerCase().startsWith("en") ? "en" : "de-CH";
}

export function fmtNum(val, digits = 3, lang = "de-CH") {
  if (!Number.isFinite(val)) return "—";
  const s = val.toFixed(digits);
  return lang === "de-CH" ? s.replace(".", ",") : s;
}

export function fmtSci(val, digits = 2, lang = "de-CH") {
  if (!Number.isFinite(val)) return "—";
  if (val === 0) return "0";
  const s = val.toExponential(digits);
  return lang === "de-CH" ? s.replace(".", ",") : s;
}

/**
 * Decode a drum's packed bitmask once and cache it on a WeakMap or return it directly.
 */
export function decodeDrumMask(drum) {
  const cg = drum.chladni_grid;
  return unpackMask(cg.mask_b64, cg.grid_nx, cg.grid_ny);
}

/**
 * Decode a single mode's Chladni field for a drum, returning { nx, ny, bbox, mask, values, maxAbs }.
 */
export function decodeDrumModeField(drum, modeIndex, cachedMask = null) {
  const mode = drum.modes[modeIndex];
  if (!mode || !mode.chladni) return null;
  const cg = drum.chladni_grid;
  const mask = cachedMask || decodeDrumMask(drum);
  const values = decodeChladniGrid(mode.chladni, mask);
  let maxAbs = 0;
  for (let i = 0; i < values.length; i++) {
    if (mask[i]) {
      const a = Math.abs(values[i]);
      if (a > maxAbs) maxAbs = a;
    }
  }
  return {
    nx: cg.grid_nx,
    ny: cg.grid_ny,
    bbox: cg.bbox,
    mask,
    values,
    maxAbs: maxAbs || 1,
  };
}

/**
 * Extract nodal zero-crossing segments (marching-squares-lite on interior cell edges)
 * in grid coordinates [0..nx-1, 0..ny-1].
 */
export function extractNodalCrossings(field) {
  const { nx, ny, mask, values } = field;
  const segments = [];
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const i00 = j * nx + i;
      const i10 = j * nx + (i + 1);
      const i01 = (j + 1) * nx + i;
      const i11 = (j + 1) * nx + (i + 1);
      if (!(mask[i00] && mask[i10] && mask[i01] && mask[i11])) continue;
      const v00 = values[i00], v10 = values[i10], v01 = values[i01], v11 = values[i11];
      const hasPos = v00 > 0 || v10 > 0 || v01 > 0 || v11 > 0;
      const hasNeg = v00 < 0 || v10 < 0 || v01 < 0 || v11 < 0;
      if (!(hasPos && hasNeg)) continue;
      const pts = [];
      if ((v00 <= 0 && v10 > 0) || (v00 > 0 && v10 <= 0)) {
        const t = v00 / (v00 - v10);
        pts.push([i + t, j]);
      }
      if ((v10 <= 0 && v11 > 0) || (v10 > 0 && v11 <= 0)) {
        const t = v10 / (v10 - v11);
        pts.push([i + 1, j + t]);
      }
      if ((v01 <= 0 && v11 > 0) || (v01 > 0 && v11 <= 0)) {
        const t = v01 / (v01 - v11);
        pts.push([i + t, j + 1]);
      }
      if ((v00 <= 0 && v01 > 0) || (v00 > 0 && v01 <= 0)) {
        const t = v00 / (v00 - v01);
        pts.push([i, j + t]);
      }
      if (pts.length === 2) {
        segments.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
      } else if (pts.length === 4) {
        segments.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
        segments.push([pts[2][0], pts[2][1], pts[3][0], pts[3][1]]);
      }
    }
  }
  return segments;
}

/**
 * Group Buser transplantation rules by target tile id.
 * Returns Map<string, Array<{ source: string, sign: number }>> and formula string.
 */
export function groupTransplantationRules(transplantation) {
  const byTarget = new Map();
  if (!transplantation || !Array.isArray(transplantation.rules)) return byTarget;
  for (const r of transplantation.rules) {
    if (!byTarget.has(r.target)) byTarget.set(r.target, []);
    byTarget.get(r.target).push({ source: r.source, sign: r.sign });
  }
  return byTarget;
}

export function formatTransplantationFormula(targetId, terms) {
  if (!terms || terms.length === 0) return `${targetId} = 0`;
  const rhs = terms
    .map((t, idx) => {
      const s = t.sign >= 0 ? (idx === 0 ? "" : " + ") : (idx === 0 ? "-" : " - ");
      return `${s}${t.source}`;
    })
    .join("");
  return `${targetId} = ${rhs}`;
}

/**
 * Compute modal excitation profile for a given hit point index on a drum (first nModes modes).
 * Returns normalized energies [0..1] and raw |phi_k(x_hit)| values.
 */
export function computeHitExcitation(drum, hitIndex, nModes = 16) {
  const count = Math.min(nModes, drum.modes.length);
  const raw = [];
  let maxAmp = 0;
  for (let m = 0; m < count; m++) {
    const amps = drum.modes[m].hit_amplitudes || [];
    const a = Math.abs(amps[hitIndex] ?? 0);
    raw.push({
      k: drum.modes[m].k,
      frequency_hz: drum.modes[m].frequency_hz,
      amp: a,
    });
    if (a > maxAmp) maxAmp = a;
  }
  const denom = maxAmp || 1;
  return raw.map((r) => ({ ...r, norm: r.amp / denom }));
}

/**
 * Compute twin eigenvalue comparison table and summary stats for a pair.
 */
export function comparePairSpectra(pair) {
  const dA = pair.drums[0];
  const dB = pair.drums[1];
  const n = Math.min(dA.modes.length, dB.modes.length);
  const rows = [];
  let maxRelDiff = 0;
  for (let i = 0; i < n; i++) {
    const lA = dA.modes[i].lambda;
    const lB = dB.modes[i].lambda;
    const rel = Math.abs(lA - lB) / Math.max(Math.abs(lA), 1e-15);
    if (rel > maxRelDiff) maxRelDiff = rel;
    rows.push({
      k: dA.modes[i].k,
      lambdaA: lA,
      lambdaB: lB,
      frequency_hz: dA.modes[i].frequency_hz,
      relDiff: rel,
      hasChladni: Boolean(dA.modes[i].chladni && dB.modes[i].chladni),
    });
  }
  return { rows, maxRelDiff };
}

// ---------------------------------------------------------------------------
// Chunk 5: pair catalog (16 confirmed BCDS pairs + honest 13_6 obstruction),
// audio / ABX UI strings and de-CH-aware formatting of ABX results.
// ---------------------------------------------------------------------------

/**
 * BCDS 13_6 is NOT exported as a polygon file: Rechenknecht's Phase 2 data/index.json
 * lists only the 16 confirmed pairs (confirmed_count 16 of total_bcds_families 17).
 * The metadata below mirrors phase2_summary.json (status "unconfirmed").
 */
export const OBSTRUCTION_13_6 = Object.freeze({
  pair_id: "13_6",
  family: "BCDS-13",
  tile_count: 13,
  group: "L_3(3)",
  orbifold: "*666",
  angles_deg: Object.freeze([60, 60, 60]),
  max_vertex_valences: Object.freeze([6, 6, 6]),
  algebraic_transplantation_rank: 13,
  euclidean_simple: false,
  status: "unconfirmed",
  confirmed: false,
  file: null,
  name_en: "BCDS 13_6 (unconfirmed)",
  name_de: "BCDS 13_6 (unbestätigt)",
});

export const CONFIRMED_BCDS_IDS = Object.freeze([
  "7_1", "7_2", "7_3", "13_1", "13_2", "13_3", "13_4", "13_5", "13_7", "13_8", "13_9",
  "15_1", "15_2", "15_3", "15_4", "21_1",
]);

/**
 * Build the selector catalog from data/index.json: all confirmed entries (gate_pass !== false
 * and with a file), plus the honest 13_6 obstruction entry inserted in numeric BCDS order.
 */
export function buildPairCatalog(index) {
  const pairs = (index && Array.isArray(index.pairs) ? index.pairs : [])
    .filter((p) => p && p.pair_id !== "13_6" && p.gate_pass !== false && p.file)
    .map((p) => ({ ...p, confirmed: true, status: p.status || "pass" }));
  const out = pairs.slice();
  const key = (id) => String(id).split("_").map((x) => Number(x) || 0);
  const cmp = (a, b) => {
    const ka = key(a), kb = key(b);
    return ka[0] - kb[0] || ka[1] - kb[1];
  };
  let at = out.findIndex((p) => cmp(p.pair_id, "13_6") > 0);
  if (at < 0) at = out.length;
  out.splice(at, 0, { ...OBSTRUCTION_13_6 });
  return out;
}

export function catalogEntryName(entry, lang) {
  if (!entry) return "";
  return (lang === "de-CH" ? entry.name_de : entry.name_en) || entry.name_en || entry.pair_id;
}

/** Format a p-value for users (de-CH decimal comma). */
export function fmtPValue(p, lang = "de-CH") {
  if (!Number.isFinite(p)) return "—";
  let s;
  if (p < 0.001) {
    const parts = p.toExponential(2).split("e");
    s = parts[0] + " × 10^" + Number(parts[1]);
  } else {
    s = p.toFixed(3);
  }
  return lang === "de-CH" ? s.replace(".", ",") : s;
}

export function fmtPercent(x, lang = "de-CH") {
  if (!Number.isFinite(x)) return "—";
  const s = (x * 100).toFixed(1) + " %";
  return lang === "de-CH" ? s.replace(".", ",") : s;
}

/**
 * Structured, properly spelled (de-CH with umlauts, never Eszett) summary of an
 * evaluated ABX session. Uses the engine's numeric result, not its ASCII text.
 */
export function describeAbxResult(result, lang = "de-CH") {
  const L = lang === "en" ? "en" : "de-CH";
  if (!result || !result.complete) {
    return { complete: false, lines: [] };
  }
  const k = result.k, n = result.n;
  const pStr = fmtPValue(result.pValue, L);
  const accStr = fmtPercent(result.accuracy, L);
  const lo = fmtPercent(result.ci95[0], L), hi = fmtPercent(result.ci95[1], L);
  const T = L === "en" ? {
    head: "Correct: " + k + " of " + n + " (" + accStr + ").",
    p: "Exact two-sided binomial test against 50 % chance: p = " + pStr + ".",
    ci: "95 % confidence interval for the hit rate: " + lo + " to " + hi + ".",
    above_chance: "Above chance level (p < 0.05). This suggests the two cases can be told apart, but it does not say which cue was used.",
    below_chance: "Below chance level (p < 0.05). This is unusual; check the setup before interpreting it.",
    not_significant: "Not significant (p >= 0.05): the result is compatible with guessing. This does not prove the sounds are indistinguishable; with only 12 trials the test has low power.",
  } : {
    head: "Richtig: " + k + " von " + n + " (" + accStr + ").",
    p: "Exakter zweiseitiger Binomialtest gegen 50 % Zufallsniveau: p = " + pStr + ".",
    ci: "95-%-Konfidenzintervall für die Trefferquote: " + lo + " bis " + hi + ".",
    above_chance: "Über dem Zufallsniveau (p < 0,05). Das spricht dafür, dass die beiden Fälle unterscheidbar sind, sagt aber nicht, woran.",
    below_chance: "Unter dem Zufallsniveau (p < 0,05). Das ist ungewöhnlich und sollte vor der Deutung geprüft werden.",
    not_significant: "Nicht signifikant (p >= 0,05): Das Ergebnis ist mit Raten vereinbar. Das beweist nicht, dass die Klänge ununterscheidbar sind; mit nur 12 Durchgängen hat der Test wenig Aussagekraft.",
  };
  const interp = T[result.verdict] || T.not_significant;
  return {
    complete: true,
    score: k + " / " + n,
    head: T.head,
    pLine: T.p,
    pValueText: pStr,
    ciLine: T.ci,
    verdict: result.verdict,
    interpretation: interp,
    lines: [T.head, T.p, T.ci, interp],
  };
}

Object.assign(I18N.en, {
  viewExplorer: "Explorer",
  viewAbx: "ABX Blind Test",
  audioMute: "Mute",
  audioUnmute: "Unmute",
  audioVolume: "Volume",
  malletLabel: "Mallet",
  malletSoft: "Soft",
  malletMedium: "Medium",
  malletHard: "Hard",
  strikeA: "Strike A",
  strikeB: "Strike B",
  strikeHint: "Tap a numbered point on a drum, or use Strike A / Strike B, to hear it.",
  audioIdle: "Sound starts with your first tap. Tap a hit point to strike the drum.",
  audioOn: "Sound is on. Tap a hit point to strike the drum.",
  audioMutedNote: "Sound is muted.",
  audioUnavailable: "Web Audio is not available in this browser; the visual explorer still works.",
  lastStrike: "Last strike",
  obstructionBadge: "Unconfirmed",
  obstructionTitle: "BCDS 13_6: no simple Euclidean drum",
  obstructionBody: "13_6 is one of the 17 Buser–Conway–Doyle–Semmler families, but it is honestly listed as unconfirmed for Euclidean polygons. Its maximal vertex valences are (6, 6, 6). A planar embedding without overlaps or slits would need every angle to satisfy 6 · angle < 360°, so the three triangle angles would have to sum to less than 180°. That is impossible in the Euclidean plane; such triangles exist only in the hyperbolic plane H².",
  obstructionAlgebra: "The algebraic Buser transplantation nevertheless exists and has full rank 13/13. Because there is no overlap-free Euclidean polygon, no spectrum, Chladni pattern or sound is shown for 13_6.",
  obstructionBack: "Choose one of the 16 confirmed pairs in the selector above to continue.",
  abxTitle: "ABX Blind Test",
  abxIntro: "Each trial plays A and then X. Decide whether X is the same drum struck at a different spot, or the isospectral twin drum. 12 trials are preregistered: 6 of each kind, in random order.",
  abxPairLabel: "Pair under test",
  abxObstructionNote: "13_6 has no Euclidean drums, so the blind test uses the last confirmed pair.",
  abxTrial: "Trial",
  abxProgress: "Progress",
  abxPlayA: "Play A",
  abxPlayX: "Play X",
  abxAnswerSame: "Same drum, different spot",
  abxAnswerTwin: "Twin drum",
  abxListenFirst: "Listen to both A and X before answering.",
  abxAnswerNow: "Now answer: is X the same drum at a different spot, or the twin drum?",
  abxQuestion: "What is X?",
  abxResultTitle: "Result",
  abxNewTest: "New test",
  abxSeed: "Seed",
  abxAnswered: "answered",
  abxScoreLabel: "Score",
  abxPLabel: "Binomial p-value (two-sided)",
  abxVerdictLabel: "Interpretation",
  abxPrereg: "Preregistered: 12 trials, chance level 50 %, exact two-sided binomial test, alpha 0.05. The result is reported even if it is not significant.",
});

Object.assign(I18N["de-CH"], {
  viewExplorer: "Explorer",
  viewAbx: "ABX-Blindtest",
  audioMute: "Stumm",
  audioUnmute: "Ton an",
  audioVolume: "Lautstärke",
  malletLabel: "Schlägel",
  malletSoft: "Weich",
  malletMedium: "Mittel",
  malletHard: "Hart",
  strikeA: "A anschlagen",
  strikeB: "B anschlagen",
  strikeHint: "Tippe auf einen nummerierten Punkt einer Trommel oder nutze «A anschlagen» / «B anschlagen», um sie zu hören.",
  audioIdle: "Der Ton startet mit deinem ersten Tippen. Tippe auf einen Anschlagpunkt, um die Trommel anzuschlagen.",
  audioOn: "Ton ist aktiv. Tippe auf einen Anschlagpunkt, um die Trommel anzuschlagen.",
  audioMutedNote: "Ton ist stummgeschaltet.",
  audioUnavailable: "Web Audio ist in diesem Browser nicht verfügbar; der visuelle Explorer funktioniert trotzdem.",
  lastStrike: "Letzter Anschlag",
  obstructionBadge: "Unbestätigt",
  obstructionTitle: "BCDS 13_6: keine einfache euklidische Trommel",
  obstructionBody: "13_6 ist eine der 17 Familien von Buser–Conway–Doyle–Semmler, wird für euklidische Polygone aber ehrlich als unbestätigt geführt. Die maximalen Eckvalenzen sind (6, 6, 6). Eine ebene Einbettung ohne Überlappungen oder Schlitze verlangt für jeden Winkel 6 · Winkel < 360°, somit müsste die Summe der drei Dreieckswinkel kleiner als 180° sein. Das ist in der euklidischen Ebene unmöglich; solche Dreiecke gibt es nur in der hyperbolischen Ebene H².",
  obstructionAlgebra: "Die algebraische Buser-Transplantation existiert trotzdem und hat vollen Rang 13/13. Weil es kein überlappungsfreies euklidisches Polygon gibt, werden für 13_6 weder Spektrum noch Chladni-Muster noch Klang gezeigt.",
  obstructionBack: "Wähle oben im Auswahlfeld eines der 16 bestätigten Paare, um fortzufahren.",
  abxTitle: "ABX-Blindtest",
  abxIntro: "In jedem Durchgang hörst du zuerst A und dann X. Entscheide, ob X dieselbe Trommel an einem anderen Anschlagort ist oder die isospektrale Zwillingstrommel. Präregistriert sind 12 Durchgänge: je 6 pro Art, in zufälliger Reihenfolge.",
  abxPairLabel: "Getestetes Paar",
  abxObstructionNote: "13_6 hat keine euklidischen Trommeln, deshalb verwendet der Blindtest das zuletzt bestätigte Paar.",
  abxTrial: "Durchgang",
  abxProgress: "Fortschritt",
  abxPlayA: "A abspielen",
  abxPlayX: "X abspielen",
  abxAnswerSame: "Gleiche Trommel, anderer Ort",
  abxAnswerTwin: "Zwillingstrommel",
  abxListenFirst: "Höre zuerst A und X an, bevor du antwortest.",
  abxAnswerNow: "Antworte jetzt: Ist X dieselbe Trommel an einem anderen Ort oder die Zwillingstrommel?",
  abxQuestion: "Was ist X?",
  abxResultTitle: "Ergebnis",
  abxNewTest: "Neuer Test",
  abxSeed: "Seed",
  abxAnswered: "beantwortet",
  abxScoreLabel: "Treffer",
  abxPLabel: "Binomial-p-Wert (zweiseitig)",
  abxVerdictLabel: "Deutung",
  abxPrereg: "Präregistriert: 12 Durchgänge, Zufallsniveau 50 %, exakter zweiseitiger Binomialtest, Alpha 0,05. Das Ergebnis wird auch berichtet, wenn es nicht signifikant ist.",
});

// ---------------------------------------------------------------- Phase 6b: Neumann BC merge & Weyl comparison

/**
 * Merge a Dirichlet pair payload (providing geometry, hit points and tile polygons)
 * with an on-demand Neumann pair payload (providing free-boundary eigenvalues,
 * Chladni patterns for modes 1..8, all-+1 transplantation rules and Weyl curve).
 * Uses a distinct drum.id suffix so modal_synth PCM caches never collide with Dirichlet.
 */
export function mergeNeumannPair(dirichletPair, neumannPayload) {
  if (!dirichletPair || !neumannPayload) {
    throw new Error("mergeNeumannPair requires both dirichletPair and neumannPayload");
  }
  if (dirichletPair.pair_id !== neumannPayload.pair_id) {
    throw new Error("Pair ID mismatch: " + dirichletPair.pair_id + " vs " + neumannPayload.pair_id);
  }
  const drums = [0, 1].map((i) => {
    const dd = dirichletPair.drums[i];
    const nd = neumannPayload.drums[i];
    return {
      ...dd,
      id: nd.id + "_neumann",
      display_id: nd.id,
      bc: "neumann",
      lambda_0: nd.lambda_0 ?? 0,
      eigenvalues: nd.eigenvalues,
      eigenvalues_unit_area: nd.eigenvalues_unit_area,
      chladni_grid: nd.chladni_grid,
      modes: nd.modes,
    };
  });

  const tn = neumannPayload.transplantation_neumann;
  const dt = dirichletPair.transplantation;
  const rules = (tn && Array.isArray(tn.pairs) ? tn.pairs : []).map(([tIdx, sIdx]) => ({
    target: "b" + tIdx,
    source: "a" + sIdx,
    sign: 1,
  }));

  const transplantation = {
    source_drum: tn?.source_drum || dt.source_drum,
    target_drum: tn?.target_drum || dt.target_drum,
    tiles_source: dt.tiles_source,
    tiles_target: dt.tiles_target,
    rules,
    all_signs_positive: true,
    max_residual: tn?.max_residual ?? NaN,
    gate_pass: Boolean(tn?.gate_pass),
  };

  return {
    ...dirichletPair,
    bc: "neumann",
    reference_c: neumannPayload.reference_c,
    fundamental_ratio_N_over_D: neumannPayload.fundamental_ratio_N_over_D,
    drums,
    transplantation,
    weyl_comparison: neumannPayload.weyl_comparison || null,
    meta: neumannPayload.meta || dirichletPair.meta,
  };
}

/**
 * Summarize the Weyl perimeter sign-flip comparison between Neumann and Dirichlet.
 */
export function summarizeWeylComparison(weyl, f1Dirichlet = 110, f1Neumann = NaN) {
  if (!weyl) return null;
  const f1Ratio = Number.isFinite(f1Dirichlet) && f1Dirichlet > 0 && Number.isFinite(f1Neumann)
    ? f1Neumann / f1Dirichlet
    : NaN;
  return {
    lambdaMax: weyl.lambda_max,
    nNeumann: weyl.N_neumann,
    nDirichlet: weyl.N_dirichlet,
    deltaEmpirical: weyl.delta_empirical,
    deltaTheory: weyl.delta_weyl_theory,
    ratio: weyl.ratio,
    f1Dirichlet,
    f1Neumann,
    f1Ratio,
    dropPct: Number.isFinite(f1Ratio) ? (1 - f1Ratio) * 100 : NaN,
    curve: Array.isArray(weyl.curve) ? weyl.curve : [],
  };
}

Object.assign(I18N.en, {
  bcLabel: "Boundary",
  bcDirichlet: "Dirichlet (clamped)",
  bcNeumann: "Neumann (free)",
  bcDirichletShort: "Dirichlet",
  bcNeumannShort: "Neumann",
  statBc: "Boundary",
  statLambda0: "Constant mode λ₀",
  noChladniNeumann: "Chladni patterns available for modes 1–8 (Neumann).",
  spectrumTitleNeumann: "First 50 Neumann eigenvalues (excluding λ₀ = 0)",
  transpHintNeumann: "Click a target tile (b) to see its Neumann source tiles (a). All signs are +1 (even reflection at the free boundary).",
  bcSignsAllPlus: "All +1",
  bcSignsSigned: "±1 signed",
  weylTitle: "Weyl perimeter sign flip (Neumann vs. Dirichlet)",
  weylHint: "Free boundaries admit more low modes than clamped ones: N_N(λ) − N_D(λ) ≈ +L/(2π)·√λ (including constant mode λ₀ = 0).",
  weylEmpirical: "Observed N_N − N_D",
  weylTheory: "Weyl +L/(2π)·√λ",
  weylRatio: "Obs. / Theory",
  weylFundDrop: "Fundamental f₁ (same c)",
  weylLegendEmp: "N_N(λ) − N_D(λ) (empirical)",
  weylLegendTheory: "+L/(2π)·√λ (Weyl theory)",
  weylAxisLam: "Eigenvalue λ",
  weylAxisDelta: "Mode excess ΔN",
});

Object.assign(I18N["de-CH"], {
  bcLabel: "Randbedingung",
  bcDirichlet: "Dirichlet (eingespannt)",
  bcNeumann: "Neumann (frei)",
  bcDirichletShort: "Dirichlet",
  bcNeumannShort: "Neumann",
  statBc: "Rand",
  statLambda0: "Konstantmode λ₀",
  noChladniNeumann: "Chladni-Muster für Moden 1–8 verfügbar (Neumann).",
  spectrumTitleNeumann: "Erste 50 Neumann-Eigenwerte (ohne λ₀ = 0)",
  transpHintNeumann: "Klicke auf eine Zielkachel (b), um ihre Neumann-Quellkacheln (a) zu sehen. Alle Vorzeichen sind +1 (gerade Spiegelung am freien Rand).",
  bcSignsAllPlus: "Alle +1",
  bcSignsSigned: "±1 mit Vorzeichen",
  weylTitle: "Weylscher Umfangs-Vorzeichenwechsel (Neumann vs. Dirichlet)",
  weylHint: "Freie Ränder erlauben mehr tiefe Moden als eingespannte: N_N(λ) − N_D(λ) ≈ +L/(2π)·√λ (inkl. Konstantmode λ₀ = 0).",
  weylEmpirical: "Beobachtet N_N − N_D",
  weylTheory: "Weyl +L/(2π)·√λ",
  weylRatio: "Beob. / Theorie",
  weylFundDrop: "Grundton f₁ (gleiches c)",
  weylLegendEmp: "N_N(λ) − N_D(λ) (empirisch)",
  weylLegendTheory: "+L/(2π)·√λ (Weyl-Theorie)",
  weylAxisLam: "Eigenwert λ",
  weylAxisDelta: "Moden-Überschuss ΔN",
});
