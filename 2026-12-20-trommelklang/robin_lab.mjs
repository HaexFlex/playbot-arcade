/**
 * Trommelklang Phase 6d — Pure logic & I18N for the Robin Boundary & Isospectrality-Breaking Lab.
 * Zero DOM dependencies; tested directly under Node.js.
 * Uses Swiss German (de-CH, "ss" never "ss").
 */

export const ROBIN_PAIR_ORDER = Object.freeze(["7_1", "7_2", "13_1", "15_1"]);

export const ROBIN_PAIR_META = Object.freeze({
  "7_1": { label: "7₁ (GWW)", color: "#2b59c3" },
  "7_2": { label: "7₂", color: "#0e8a6d" },
  "13_1": { label: "13₁", color: "#c96f16" },
  "15_1": { label: "15₁", color: "#b6344b" },
});

export const ROBIN_I18N = Object.freeze({
  en: {
    tabRobin: "Robin & Breaking",
    heroTitle: "Robin Homotopy & Isospectrality Breaking",
    heroLead:
      "At α = 0 (free Neumann rim) and α = ∞ (clamped Dirichlet rim), BCDS twins are strictly isospectral. For every intermediate Robin stiffness 0 < α < ∞ (∂u/∂n + α·u = 0), transplantation fails because interior edges fold onto outer rims — splitting the spectrum in a bell curve up to 41.8 cents.",
    heroBadge: "P2-FEM · 4 BCDS Pairs · Real Modal Audio",
    homotopyTitle: "1. Uniform Robin Homotopy (∂u/∂n + α·u = 0)",
    pairLabel: "BCDS Pair",
    alphaLabel: "Robin stiffness α",
    metricLabel: "Curve Y-axis",
    metricCents: "Max. Δ Cents",
    metricRel: "Max. Δλ (%)",
    jumpNeumann: "α = 0 (Neumann)",
    jumpPeak: "Peak α",
    jumpDirichlet: "α = ∞ (Dirichlet)",
    playA: "▶ Drum A",
    playB: "▶ Drum B",
    playAB: "▶ A → B",
    playBeat: "▶ A + B (Beat)",
    kpiMaxDiff: "Max. Δλ (30 modes)",
    kpiMaxCents: "Max. Split (Cents)",
    kpiTnRes: "T_N Residual",
    kpiF1: "f₁ (A / B)",
    verdictIso: "Isospectral (< 10⁻¹³)",
    verdictAudible: "Broken · Audible (≥ 10 ¢)",
    verdictSubtle: "Broken · Subtle (< 10 ¢)",
    curveHint:
      "Bell curve across α ∈ [0, ∞]. Dashed line: 10-cent pitch JND. Click a pair chip or drag α to inspect and listen.",
    specTitle: "Mode-by-Mode Split (first 10 modes)",
    thMode: "Mode",
    thFA: "f_A (Hz)",
    thFB: "f_B (Hz)",
    thCents: "Δ Cents",
    thRel: "Δλ (%)",
    whyTitle: "Why does uniform Robin break isospectrality?",
    whyBody:
      "Buser transplantation maps interior tiles onto one another. At α = 0 (∂u/∂n = 0) the Neumann map T_N (all +1 signs) preserves continuity and zero normal flux; at α = ∞ (u = 0) the Dirichlet map T_D (±1 signs) kills u on the rim. For 0 < α < ∞, interior edges of A fold onto outer Robin edges of B, so neither T_N nor T_D can enforce ∂u/∂n + α·u = 0 simultaneously.",
    perturbTitle: "2. Controlled Breaking on GWW 7₁",
    perturbModeLabel: "Breaking mechanism",
    modeNonuniform: "Non-uniform Robin rim (Δα on 1 edge)",
    modeVertex: "Hadamard vertex perturbation (ε, area-fixed)",
    perturbParamNonuniform: "Edge stiffness offset Δα (base α = 2)",
    perturbParamVertex: "Vertex 0 displacement ε (area-normalized)",
    perturbPlayA: "▶ Unperturbed (B)",
    perturbPlayB: "▶ Perturbed (A)",
    perturbPlayAB: "▶ B → A",
    perturbPlayBeat: "▶ A + B (Beat)",
    perturbKpiMaxCents: "Max. Split (20 modes)",
    perturbKpiMode1: "Mode 1 Split",
    perturbKpiJnd: "10 ¢ JND Status",
    perturbKpiSlope: "Hadamard Slope",
    perturbKpiBase: "Base Rim α₀",
    jndAbove: "Audible (≥ 10 ¢)",
    jndBelow: "Below 10 ¢ JND",
    perturbHintNonuniform:
      "Raising Robin stiffness on a single outer edge of 7₁_A (α₀ = 2) crosses the 10-cent JND already at Δα = 0.5 (20.7 ¢).",
    perturbHintVertex:
      "Moving vertex 0 of 7₁_A outward while normalizing area isolates pure shape change: linear Hadamard scaling (log-log slope 1.000), reaching ~10 ¢ at ε = 0.05 and 18.8 ¢ at ε = 0.10.",
    audioMutedNote: "Audio is muted (top bar).",
    loading: "Loading Phase 6c Robin dataset...",
    loadError: "Could not load Robin Phase 6c dataset.",
  },
  "de-CH": {
    tabRobin: "Robin & Bruch",
    heroTitle: "Robin-Homotopie & Isospektralitäts-Bruch",
    heroLead:
      "Bei α = 0 (freier Neumann-Rand) und α = ∞ (eingespannter Dirichlet-Rand) sind BCDS-Zwillinge exakt isospektral. Für jede Robin-Steifigkeit 0 < α < ∞ (∂u/∂n + α·u = 0) bricht die Transplantation, weil innere Kanten auf äussere Ränder falten — das Spektrum spaltet glockenförmig bis 41,8 Cents auf.",
    heroBadge: "P2-FEM · 4 BCDS-Paare · Echter Modalklang",
    homotopyTitle: "1. Gleichförmige Robin-Homotopie (∂u/∂n + α·u = 0)",
    pairLabel: "BCDS-Paar",
    alphaLabel: "Robin-Steifigkeit α",
    metricLabel: "Kurven-Achse",
    metricCents: "Max. Δ Cents",
    metricRel: "Max. Δλ (%)",
    jumpNeumann: "α = 0 (Neumann)",
    jumpPeak: "Peak α",
    jumpDirichlet: "α = ∞ (Dirichlet)",
    playA: "▶ Trommel A",
    playB: "▶ Trommel B",
    playAB: "▶ A → B",
    playBeat: "▶ A + B (Schwebung)",
    kpiMaxDiff: "Max. Δλ (30 Moden)",
    kpiMaxCents: "Max. Verstimmung",
    kpiTnRes: "T_N-Residuum",
    kpiF1: "f₁ (A / B)",
    verdictIso: "Isospektral (< 10⁻¹³)",
    verdictAudible: "Gebrochen · Hörbar (≥ 10 ¢)",
    verdictSubtle: "Gebrochen · Fein (< 10 ¢)",
    curveHint:
      "Glockenkurve über α ∈ [0, ∞]. Gestrichelte Linie: 10-Cent-Hörschwelle (JND). Paar wählen oder α ziehen zum Prüfen und Hören.",
    specTitle: "Moden-Aufspaltung (erste 10 Moden)",
    thMode: "Mode",
    thFA: "f_A (Hz)",
    thFB: "f_B (Hz)",
    thCents: "Δ Cents",
    thRel: "Δλ (%)",
    whyTitle: "Warum bricht gleichförmiges Robin die Isospektralität?",
    whyBody:
      "Die Buser-Transplantation bildet Kacheln aufeinander ab. Bei α = 0 (∂u/∂n = 0) erhält T_N (alle +1) Stetigkeit und freien Randfluss; bei α = ∞ (u = 0) erzwingt T_D (±1) Nullwerte am Rand. Für 0 < α < ∞ falten innere Kanten von A auf äussere Robin-Ränder von B — weder T_N noch T_D kann u und ∂u/∂n zugleich koppeln.",
    perturbTitle: "2. Kontrollierter Bruch an GWW 7₁",
    perturbModeLabel: "Bruch-Mechanismus",
    modeNonuniform: "Inhomogener Robin-Rand (Δα auf 1 Kante)",
    modeVertex: "Hadamard-Eckenstörung (ε, flächennormiert)",
    perturbParamNonuniform: "Kanten-Steifigkeit Δα (Basis α = 2)",
    perturbParamVertex: "Ecken-Verschiebung ε (flächennormiert)",
    perturbPlayA: "▶ Ungestört (B)",
    perturbPlayB: "▶ Gestört (A)",
    perturbPlayAB: "▶ B → A",
    perturbPlayBeat: "▶ A + B (Schwebung)",
    perturbKpiMaxCents: "Max. Aufspaltung (20 Moden)",
    perturbKpiMode1: "Grundton-Drift",
    perturbKpiJnd: "10-¢-Hörschwelle",
    perturbKpiSlope: "Hadamard-Steigung",
    perturbKpiBase: "Basis-Rand α₀",
    jndAbove: "Hörbar (≥ 10 ¢)",
    jndBelow: "Unter 10-¢-Schwelle",
    perturbHintNonuniform:
      "Erhöht man die Robin-Steifigkeit einer einzigen Aussenkante von 7₁_A (α₀ = 2), wird die 10-Cent-Schwelle schon ab Δα = 0,5 überschritten (20,7 ¢).",
    perturbHintVertex:
      "Verschiebt man Ecke 0 von 7₁_A nach aussen bei fester Fläche, isoliert man die reine Formänderung: lineare Hadamard-Skalierung (Log-Log-Steigung 1,000), erreicht ~10 ¢ bei ε = 0,05 und 18,8 ¢ bei ε = 0,10.",
    audioMutedNote: "Audio ist stummgeschaltet (oben).",
    loading: "Lade Phase-6c-Robin-Datensatz ...",
    loadError: "Robin-Datensatz konnte nicht geladen werden.",
  },
});

export function centsBetween(lamA, lamB) {
  if (!(lamA > 0) || !(lamB > 0)) return 0;
  return 1200 * Math.abs(Math.log2(Math.sqrt(lamA / lamB)));
}

export function formatAlphaLabel(row, lang = "en") {
  if (!row) return "—";
  if (row.alpha === null || row.label === "inf") return "∞";
  const raw = String(row.label ?? row.alpha);
  return lang === "de-CH" ? raw.replace(".", ",") : raw;
}

/**
 * Convert an array of FEM eigenvalues into a modal_synth.mjs-compatible drum object.
 * Uses the Dirichlet fundamental as physical anchor (default 110 Hz) so tightening alpha
 * from 0 (Neumann) to inf (Dirichlet) raises the perceived pitch realistically.
 */
export function eigsToModalDrum(id, eigs, dirichletLam1, anchorF1Hz = 110) {
  if (!Array.isArray(eigs) || eigs.length === 0) {
    throw new TypeError("eigs must be a non-empty array");
  }
  const refLam = dirichletLam1 > 0 ? dirichletLam1 : eigs[0];
  const scale = anchorF1Hz / Math.sqrt(refLam);
  const modes = eigs.map((lam, k) => {
    const f = Math.max(12, scale * Math.sqrt(Math.max(lam, 1e-9)));
    const amp = 1 / Math.pow(k + 1, 0.35);
    const decay = 1.05 + 0.002 * f;
    return {
      k: k + 1,
      eigenvalue: lam,
      frequency_hz: f,
      decay,
      hit_amplitudes: [amp],
    };
  });
  return {
    id,
    hit_points: [[0, 0]],
    modes,
  };
}

/**
 * Summarize one row of the uniform Robin homotopy for display & table rendering.
 */
export function compareRobinRow(row, dirichletLam1, anchorF1Hz = 110, maxTableModes = 10) {
  const refLam = dirichletLam1 > 0 ? dirichletLam1 : row.eigs_a[0];
  const scale = anchorF1Hz / Math.sqrt(refLam);
  const n = Math.min(row.eigs_a.length, row.eigs_b.length);
  const modes = [];
  let worstModeIdx = 0;
  let worstCents = -1;
  for (let i = 0; i < n; i++) {
    const lamA = row.eigs_a[i];
    const lamB = row.eigs_b[i];
    const fA = scale * Math.sqrt(Math.max(lamA, 1e-9));
    const fB = scale * Math.sqrt(Math.max(lamB, 1e-9));
    const cents = centsBetween(lamA, lamB);
    const relPct = lamA > 0 ? (Math.abs(lamA - lamB) / lamA) * 100 : 0;
    if (cents > worstCents) {
      worstCents = cents;
      worstModeIdx = i;
    }
    if (i < maxTableModes) {
      modes.push({ k: i + 1, lamA, lamB, fA, fB, cents, relPct });
    }
  }
  const isExactIso = row.max_rel_diff < 1e-9;
  const maxCents30 = row.max_cents_30 ?? row.max_cents;
  return {
    alphaLabel: formatAlphaLabel(row),
    isExactIso,
    maxRelPct: row.max_rel_diff * 100,
    maxRelDiff: row.max_rel_diff,
    maxCents: row.max_cents,
    maxCents30,
    tnRes: row.tn_res,
    f1A: modes[0]?.fA ?? 0,
    f1B: modes[0]?.fB ?? 0,
    modes,
    worstModeIdx,
    audibleJnd10: maxCents30 >= 10,
  };
}

/**
 * Find peak breaking point and endpoints for a pair's Robin homotopy curve.
 */
export function summarizeBellCurve(pairData) {
  const rows = pairData?.rows ?? [];
  if (rows.length === 0) return null;
  let peakIdx = 0;
  let peakCents = -1;
  for (let i = 0; i < rows.length; i++) {
    const c = rows[i].max_cents_30 ?? rows[i].max_cents;
    if (c > peakCents) {
      peakCents = c;
      peakIdx = i;
    }
  }
  return {
    peakIdx,
    peakRow: rows[peakIdx],
    neumannIdx: 0,
    dirichletIdx: rows.length - 1,
    peakCents,
    peakRelPct: rows[peakIdx].max_rel_diff * 100,
  };
}

/**
 * Summarize one row of either controlled-breaking experiment (non-uniform Robin or vertex perturbation).
 */
export function comparePerturbRow(mode, row, dirichletLam1, anchorF1Hz = 110) {
  const refLam = dirichletLam1 > 0 ? dirichletLam1 : row.eigs_b[0];
  const scale = anchorF1Hz / Math.sqrt(refLam);
  const n = Math.min(row.eigs_a.length, row.eigs_b.length);
  const modes = [];
  let worstModeIdx = 0;
  let worstCents = -1;
  for (let i = 0; i < n; i++) {
    const lamA = row.eigs_a[i];
    const lamB = row.eigs_b[i];
    const fA = scale * Math.sqrt(Math.max(lamA, 1e-9));
    const fB = scale * Math.sqrt(Math.max(lamB, 1e-9));
    const cents = centsBetween(lamA, lamB);
    if (cents > worstCents) {
      worstCents = cents;
      worstModeIdx = i;
    }
    if (i < 8) {
      modes.push({ k: i + 1, lamA, lamB, fA, fB, cents });
    }
  }
  const paramValue = mode === "nonuniform" ? row.delta_alpha : row.eps;
  return {
    mode,
    paramValue,
    maxRelPct: row.max_rel_diff_20 * 100,
    maxCents20: row.max_cents_20,
    mode1Cents: row.mode1_cents,
    audibleJnd10: row.max_cents_20 >= 10,
    modes,
    worstModeIdx,
  };
}
