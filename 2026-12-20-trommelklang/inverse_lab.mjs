/**
 * Trommelklang Phase 5c — Pure-JS core for the Blind Inverse Spectral Geometry Lab.
 * Visualizes data/phase3_benchmarks.json (36-polygon SHA-256 frozen holdout,
 * 12 cells N in {20,50,100,200} x sigma in {0,1e-3,1e-2}, Heat-Trace vs. Weyl-OLS,
 * honest Kac-C null-result rule, and per-polygon inspector).
 * Zero DOM dependencies so it is directly unit-tested in Node.js.
 */

export const SUBSET_KEYS = ["all", "in_distribution", "held_out_families"];
export const METHOD_KEYS = ["primary", "baseline"];
export const METRIC_KEYS = ["A", "L", "C", "shape"];

export const FAMILY_LABELS = {
  "de-CH": {
    all: "Alle 6 Familien",
    convex_random: "Konvex zufällig",
    regular_perturbed: "Regulär gestört",
    random_simple_nonconvex: "Einfach nicht-konvex",
    star_gear: "Stern / Zahnrad (zurückgehalten)",
    concave_rectilinear: "Konkav orthogonal (zurückgehalten)",
    spiral_chevron: "Spirale / Chevron (zurückgehalten)",
  },
  en: {
    all: "All 6 families",
    convex_random: "Convex random",
    regular_perturbed: "Regular perturbed",
    random_simple_nonconvex: "Simple non-convex",
    star_gear: "Star / gear (held-out)",
    concave_rectilinear: "Concave rectilinear (held-out)",
    spiral_chevron: "Spiral / chevron (held-out)",
  },
};

export const INVERSE_I18N = {
  "de-CH": {
    tabInverse: "Invers-Labor",
    invTitle: "Form aus Klang — Blinde Invers-Spektralgeometrie",
    invSubtitle: "Kann man Fläche A, Umfang L, Kacs Ecken-Invariante C und Konvexität allein aus dem Spektrum hören? Einmalig verblindet ausgewertet auf 36 eingefrorenen Holdout-Polygonen.",
    invProtocolLabel: "Eingefrorenes Protokoll",
    invSubsetLabel: "Polygon-Teilmenge",
    invMethodLabel: "Schätzer",
    invMetricLabel: "Heatmap-Metrik",
    subset_all: "Alle 36",
    subset_in_distribution: "Trainingsnah (18)",
    subset_held_out_families: "Zurückgehaltene Familien (18)",
    method_primary: "Wärmespur (Primär)",
    method_baseline: "Weyl-OLS (Baseline)",
    metric_A: "Fläche A",
    metric_L: "Umfang L",
    metric_C: "Kac-Ecken C",
    metric_shape: "Form IoU",
    matrixTitle: "12-Zellen-Benchmark (N Eigenwerte × Frequenzrauschen σ)",
    matrixHint: "Klicke auf eine Zelle, um Kennzahlen und Vergleich zur Weyl-OLS-Baseline anzuzeigen.",
    detailTitle: "Ausgewählte Zelle",
    statAMape: "Fläche A (MAPE)",
    statLMape: "Umfang L (MAPE)",
    statCMedAE: "Kac C (MedAE / R²)",
    statConv: "Konvexität",
    statIoU: "Form-IoU (Mittel)",
    statHausdorff: "Hausdorff (Mittel)",
    baselineCmp: "Vergleich zur Weyl-OLS-Baseline",
    audibleYes: "zuverlässig hörbar",
    audibleNo: "nicht zuverlässig hörbar",
    verdictPassBadge: "HÖRBAR",
    verdictNullBadge: "EHRLICHER NULLBEFUND",
    scatterTitle: "Wahr vs. Geschätzt (36 Holdout-Polygone, rauschfrei)",
    scatterHint: "Blau = Trainingsnah (18), Rot = Zurückgehaltene Familien (18). Gestrichelte Linie: perfekte Rekonstruktion (y = x).",
    scatterAxisTrue: "Wahr",
    scatterAxisEst: "Geschätzt",
    polyTitle: "Einzelpolygon-Inspektor (H01–H36, σ = 0)",
    polyFamilyLabel: "Familie",
    polySortLabel: "Sortieren",
    polyNLabel: "Modenzahl",
    sort_absErrC: "Grösster |ΔC|-Fehler",
    sort_relErrA: "Grösster A-Fehler (%)",
    sort_relErrL: "Grösster L-Fehler (%)",
    sort_iouAsc: "Tiefster Form-IoU",
    sort_id: "ID (H01–H36)",
    colId: "ID",
    colFamily: "Familie",
    colGroup: "Gruppe",
    colA: "A (wahr → gesch.)",
    colL: "L (wahr → gesch.)",
    colC: "C (wahr → gesch.)",
    colIoU: "IoU (N=200)",
    groupInDist: "Trainingsnah",
    groupHeldOut: "Zurückgehalten",
    sigmaClean: "0 (rauschfrei)",
    sigmaLow: "0,1 %",
    sigmaHigh: "1,0 %",
    noShapeBaseline: "Nur für Wärmespur-Primärschätzer ausgewertet",
    loadingBench: "Lade Phase-3-Benchmarks...",
    convShort: " % konv.",
    protocolInDist: "trainingsnah",
    protocolHeldOut: "zurückgehalten",
  },
  en: {
    tabInverse: "Inverse Lab",
    invTitle: "Shape from Sound — Blind Inverse Spectral Geometry",
    invSubtitle: "Can you hear area A, perimeter L, Kac's corner invariant C, and convexity from eigenvalues alone? Evaluated once blindly on 36 frozen holdout polygons.",
    invProtocolLabel: "Frozen Protocol",
    invSubsetLabel: "Polygon subset",
    invMethodLabel: "Estimator",
    invMetricLabel: "Heatmap metric",
    subset_all: "All 36",
    subset_in_distribution: "In-Distribution (18)",
    subset_held_out_families: "Held-Out Families (18)",
    method_primary: "Heat-Trace (Primary)",
    method_baseline: "Weyl-OLS (Baseline)",
    metric_A: "Area A",
    metric_L: "Perimeter L",
    metric_C: "Kac Corner C",
    metric_shape: "Shape IoU",
    matrixTitle: "12-Cell Benchmark (N eigenvalues × frequency noise σ)",
    matrixHint: "Click any cell to inspect detailed metrics and the comparison against Weyl-OLS baseline.",
    detailTitle: "Selected Cell",
    statAMape: "Area A (MAPE)",
    statLMape: "Perimeter L (MAPE)",
    statCMedAE: "Kac C (MedAE / R^2)",
    statConv: "Convexity",
    statIoU: "Shape IoU (mean)",
    statHausdorff: "Hausdorff (mean)",
    baselineCmp: "Comparison vs. Weyl-OLS baseline",
    audibleYes: "reliably audible",
    audibleNo: "not reliably audible",
    verdictPassBadge: "AUDIBLE",
    verdictNullBadge: "HONEST NULL FINDING",
    scatterTitle: "True vs. Estimated (36 holdout polygons, noise-free)",
    scatterHint: "Blue = In-Distribution (18), Red = Held-Out Families (18). Dashed line: exact recovery (y = x).",
    scatterAxisTrue: "True",
    scatterAxisEst: "Estimated",
    polyTitle: "Per-Polygon Inspector (H01–H36, σ = 0)",
    polyFamilyLabel: "Family",
    polySortLabel: "Sort by",
    polyNLabel: "Mode count",
    sort_absErrC: "Largest |Delta C| error",
    sort_relErrA: "Largest A error (%)",
    sort_relErrL: "Largest L error (%)",
    sort_iouAsc: "Lowest Shape IoU",
    sort_id: "ID (H01–H36)",
    colId: "ID",
    colFamily: "Family",
    colGroup: "Group",
    colA: "A (true -> est)",
    colL: "L (true -> est)",
    colC: "C (true -> est)",
    colIoU: "IoU (N=200)",
    groupInDist: "In-Dist",
    groupHeldOut: "Held-Out",
    sigmaClean: "0 (clean)",
    sigmaLow: "0.1%",
    sigmaHigh: "1.0%",
    noShapeBaseline: "Evaluated for the primary Heat-Trace estimator only",
    loadingBench: "Loading Phase 3 benchmarks...",
    convShort: "% conv",
    protocolInDist: "In-Dist",
    protocolHeldOut: "Held-Out",
  },
};

export function formatFamilyLabel(family, lang = "de-CH") {
  const dict = FAMILY_LABELS[lang] || FAMILY_LABELS.en;
  return dict[family] || family;
}

export function getCell(bench, method, N, sigma) {
  const list = method === "baseline" ? bench.baseline_cells : bench.primary_cells;
  if (!Array.isArray(list)) return null;
  return list.find((c) => Number(c.N) === Number(N) && Math.abs(Number(c.sigma) - Number(sigma)) < 1e-12) || null;
}

export function classifyMetricTone(metric, sub) {
  if (!sub) return "neutral";
  if (metric === "A") {
    const m = sub.A.mape_pct;
    if (m <= 1.0) return "good";
    if (m <= 5.0) return "warn";
    return "bad";
  }
  if (metric === "L") {
    const m = sub.L.mape_pct;
    if (m <= 3.5) return "good";
    if (m <= 10.0) return "warn";
    return "bad";
  }
  if (metric === "C") {
    return sub.C.reliably_audible ? "good" : "bad";
  }
  if (metric === "shape") {
    if (!sub.shape) return "neutral";
    if (sub.shape.mean_iou >= 0.8) return "good";
    if (sub.shape.mean_iou >= 0.65) return "warn";
    return "bad";
  }
  return "neutral";
}

export function buildMatrix(bench, method = "primary", subset = "all", metric = "C") {
  const gridN = bench.grid_N || [20, 50, 100, 200];
  const gridSigma = bench.grid_sigma || [0, 1e-3, 1e-2];
  return gridN.map((N) => ({
    N,
    cells: gridSigma.map((sigma) => {
      const cell = getCell(bench, method, N, sigma);
      const sub = cell ? cell[subset] : null;
      return {
        N,
        sigma,
        sub,
        tone: classifyMetricTone(metric, sub),
      };
    }),
  }));
}

export function summarizeNullFinding(bench, method = "primary", subset = "all", lang = "de-CH") {
  const list = method === "baseline" ? bench.baseline_cells : bench.primary_cells;
  const total = list.length;
  let audibleCount = 0;
  for (const c of list) {
    if (c[subset] && c[subset].C && c[subset].C.reliably_audible) audibleCount++;
  }
  const fmtD = (v, d) => {
    const s = v.toFixed(d);
    return lang === "de-CH" ? s.replace(".", ",") : s;
  };
  const c200 = getCell(bench, method, 200, 0)?.[subset];
  const aMape = c200 ? fmtD(c200.A.mape_pct, 2) : "—";
  const lMape = c200 ? fmtD(c200.L.mape_pct, 2) : "—";
  const cMed = c200 ? fmtD(c200.C.median_ae, 4) : "—";
  const cR2 = c200 ? fmtD(c200.C.r2, 3) : "—";
  const isPass = audibleCount === total && total > 0;

  if (lang === "de-CH") {
    if (isPass) {
      return {
        pass: true,
        audibleCount,
        total,
        headline: `Kac-Invariante C: in ${audibleCount}/${total} Zellen zuverlässig hörbar`,
        body: `Auf den 18 trainingsnahen Polygonen besteht der Wärmespur-Schätzer die präregistrierte Schwelle (MedAE ≤ 0,15 und R² ≥ 0,5) in allen ${total} Zellen (N = 200, σ = 0: A MAPE ${aMape} %, L MAPE ${lMape} %, C MedAE ${cMed}, R² = ${cR2}).`,
      };
    }
    return {
      pass: false,
      audibleCount,
      total,
      headline: `Ehrlicher Nullbefund für Kac C: nur ${audibleCount}/${total} Zellen zuverlässig hörbar`,
      body: `Fläche A (${aMape} % MAPE bei N = 200) und Umfang L (${lMape} %) sind gut hörbar, doch Kacs Ecken-Invariante C verfehlt die Schwelle R² ≥ 0,5 (N = 200, σ = 0: MedAE ${cMed}, R² = ${cR2}). Ursache: schmale Kanäle und feine Zähne (Spiralen H31–H34, Zahnräder H22/H24), bei denen die kurze periodische Bahnlänge noch mit Mode 200 interferiert.`,
    };
  }
  if (isPass) {
    return {
      pass: true,
      audibleCount,
      total,
      headline: `Kac invariant C: reliably audible in ${audibleCount}/${total} cells`,
      body: `On the 18 in-distribution polygons, the Heat-Trace estimator passes the preregistered threshold (MedAE <= 0.15 and R^2 >= 0.5) in all ${total} cells (N = 200, sigma = 0: A MAPE ${aMape}%, L MAPE ${lMape}%, C MedAE ${cMed}, R^2 = ${cR2}).`,
    };
  }
  return {
    pass: false,
    audibleCount,
    total,
    headline: `Honest null finding for Kac C: reliably audible in ${audibleCount}/${total} cells`,
    body: `Area A (${aMape}% MAPE at N = 200) and perimeter L (${lMape}%) are strongly audible, but Kac's corner invariant C misses the R^2 >= 0.5 threshold (N = 200, sigma = 0: MedAE ${cMed}, R^2 = ${cR2}). Cause: narrow channels and fine teeth (spirals H31–H34, gears H22/H24) where short periodic orbits still interfere with mode 200.`,
  };
}

export function filterAndSortPolygons(bench, opts = {}) {
  const { subset = "all", family = "all", sortBy = "absErrC", nKey = "est_200" } = opts;
  const rows = (bench.per_polygon_clean || []).map((p) => {
    const est = p[nKey] || p.est_200;
    const relErrA = Math.abs(est.A - p.true_A) / Math.max(1e-12, Math.abs(p.true_A)) * 100;
    const relErrL = Math.abs(est.L - p.true_L) / Math.max(1e-12, Math.abs(p.true_L)) * 100;
    const absErrC = Math.abs(est.C - p.true_C);
    return {
      ...p,
      est,
      relErrA,
      relErrL,
      absErrC,
    };
  }).filter((r) => {
    if (subset === "in_distribution" && r.is_held_out_family) return false;
    if (subset === "held_out_families" && !r.is_held_out_family) return false;
    if (family && family !== "all" && r.family !== family) return false;
    return true;
  });

  rows.sort((a, b) => {
    if (sortBy === "absErrC") return b.absErrC - a.absErrC;
    if (sortBy === "relErrA") return b.relErrA - a.relErrA;
    if (sortBy === "relErrL") return b.relErrL - a.relErrL;
    if (sortBy === "iouAsc") return a.iou_200 - b.iou_200;
    return a.id.localeCompare(b.id);
  });
  return rows;
}
