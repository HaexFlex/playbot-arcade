# Projektplan «Trommelklang» — Spektralgeometrie & isospektrale Trommeln (v1.0)

**Stand:** 2026-12-20 · **Basis:** PROPOSAL.md + Scope-Check Prüfstand (\`/home/box/playbot/pruefstand/trommelklang-scope-check.md\`, Urteil **GO MIT SCHÄRFUNG**)
**Arbeitsordner:** \`/home/box/playbot/trommelklang/\` · **Sprachen Web-Lab:** EN & de-CH (0 Eszett)
**Status Chunk 1:** Phase 1a gestartet; Spike A (Python P1/P2-FEM) und Spike B (JS-Live-Solver) gebaut und gemessen (siehe Abschnitt «Phase 1a Spike-Ergebnisse»).

Dieser Plan übernimmt **alle fünf Schärfungen** von Prüfstand: (1) Kalenderzeit vs. Arbeits-Chunks getrennt, (2) JS-Live-Solver-Spike vorgezogen in Phase 1a, (3) präregistrierte quantitative Gates & Verblindung für Phase 1–3, (4) JSON-Schnittstelle & hartes Bundle-Budget, (5) ABX-Spezifikation Phase 4 sowie inkrementelle Phase 5 mit zweistufiger Prüfstand-Review.

---

## 0. Zeitrahmen: Kalenderzeit vs. aktive Arbeits-Chunks (Schärfung a)

| Grösse | Wert |
|---|---|
| Kalenderzeit | **3–6 Wochen** bei Budget-Fenster 12 %/Tag (Playbot + Rechenknecht + Klangwerk + Prüfstand) |
| Aktive Arbeit | gemessen in **Chunks à ca. 15–20 min**; Schätzung **ca. 60–110 Chunks** insgesamt (≈ 18–35 h aktive Arbeit), verteilt über die Kalenderzeit |
| Chunk 1 (heute) | Plan v1.0 + Spike A + Spike B (erledigt) |

Die Phasen unten nennen **Kalenderfenster** und separat eine **Chunk-Schätzung**. Kalenderwochen sind keine Vollzeitwochen.

| Phase | Kalenderfenster | Chunks (Schätzung) | Beteiligte |
|---|---|---|---|
| 1 Fundament + Spikes | Woche 1 | 8–14 | Playbot |
| 2 Isospektraler Zoo + Transplantation | Woche 2–3 | 12–22 | Playbot, Rechenknecht |
| 3 Blinde Invers-Spektralgeometrie | Woche 3–4 | 10–18 | Playbot, Rechenknecht |
| **Prüfstand Gate 1** | nach Phase 2/3 | 1–2 | Prüfstand |
| 4 Akustik, Modalsynthese, ABX | Woche 4–5 | 8–14 | Klangwerk |
| 5 Web-Lab in 4 Slices | Woche 5–6 | 16–30 | Playbot, Klangwerk |
| **Prüfstand Gate 2** | vor Veröffentlichung | 1–2 | Prüfstand |

---

## 1. Phase 1 — Numerisches Fundament & Validierung

### 1a Spikes (vorgezogen, Schärfung b)
- **Spike A:** Python P1/P2-FEM-Dirichlet-Solver (\`sim/fem_spike.py\`), Referenzgebiete Quadrat, Rechteck, gleichseitiges Dreieck, L-Gebiet. **Erledigt in Chunk 1.**
- **Spike B:** reiner JS-Live-Solver für den Browser (\`web/js_solver_spike.mjs\`), Band-Cholesky + Shift-Invert-Lanczos. **Erledigt in Chunk 1.**
- Ergebnis: siehe «Phase 1a Spike-Ergebnisse (2026-12-20)» am Ende.

### 1b Weiterer Ausbau Phase 1
- Konformer Dreiecksgitter-Generator für allgemeine einfache Polygone (Ohrenschnitt-Triangulierung + Rivara-/Rot-Grün-Verfeinerung), ohne externe Mesher.
- Neumann-Randbedingungen.
- Richardson-Extrapolation über drei Gitterstufen.

### Präregistrierte Gates Phase 1 (Schärfung c)
1. **Ecken-Singularität explizit:** An einspringenden Ecken mit Innenwinkel \(\alpha = 3\pi/2\) verhält sich die Eigenfunktion wie \(r^{2/3}\) (bzw. \(r^{\pi/\alpha}\)). Gleichmässige Verfeinerung konvergiert dort nur mit reduzierter Ordnung (Energie-Norm \(\sim h^{2/3}\)); deshalb **Ecken-graduierte Gitter** (radial \(r \mapsto r^{\beta}\), \(\beta \in \{1.5, 2\}\)) oder Richardson-Extrapolation.
2. **Referenz L-Gebiet:** Betcke & Trefethen (2005), *SIAM Review* 47, «Reviving the Method of Particular Solutions», Table 1: \(\lambda_1 = 9.6397238440219\), \(\lambda_2 = 15.197251926454\), \(\lambda_3 = 19.739208802179\), \(\lambda_4 = 29.521481114144\), \(\lambda_5 = 31.912635957138\).
3. **Basisdreieck-Spiegelung für alle 17 Buser–Conway–Doyle–Semmler-Paare:** ein verfeinertes Basisdreieck wird per Spiegelung/Klebung auf beide Polygone eines Paares übertragen ⇒ spiegelbildlich identische Gitter, diskrete Transplantation per Konstruktion exakt.
4. **Getrennte Genauigkeits-Gates:**
   - glatt/konvex (Quadrat, Rechteck, gleichseitiges Dreieck): **max. relativer Fehler < 1e-4 über die ersten 50 Moden mit P2**;
   - einspringend (L-Gebiet, später nicht-konvexe Polygone): **relativer Fehler < 1e-3 für \(\lambda_1..\lambda_5\)** mit ecken-graduiertem Gitter oder Richardson-Extrapolation; zusätzlich muss das graduierte Gitter das gleichmässige bei vergleichbarer DOF-Zahl schlagen.
   - Status Chunk 1: alle diese Gates werden von \`tests/test_fem_spike.py\` geprüft (bestanden).

---

## 2. Phase 2 — Isospektraler Zoo & konstruktive Transplantation (Rechenknecht)

- Alle 17 BCDS-Paare (Dirichlet, später Neumann) mit Basisdreieck-Spiegelungsgittern.
- Konstruktive Transplantation \(T: \mathrm{Eig}(D_1)\to\mathrm{Eig}(D_2)\) durch vorzeichenbehaftete Überlagerung gespiegelter Basiskacheln.
- Ehrliche Experimente: Eckpunkt-Perturbation, Robin-Randbedingungen, lokale Impulsantworten.

### Präregistrierte Gates Phase 2 (Schärfung c)
- Max. relative Spektraldifferenz zwischen den Zwillingen über die ersten 50 Moden:
  - **< 1e-12 auf spiegelbildlich gematchten (Basisdreieck-)Gittern**,
  - **< 5e-4 auf unabhängig erzeugten Gittern**.
- **Diskretes Transplantations-Residuum < 1e-11** auf gematchten Gittern (relativ, \(\|K\,T\phi_k - \lambda_k M\,T\phi_k\| / (\lambda_k \|M\,T\phi_k\|)\), inkl. Randbedingungen).
- Wird ein Gate verfehlt, wird das Paar als «nicht bestätigt» markiert und die Ursache dokumentiert (kein nachträgliches Lockern der Schwelle).

---

## 3. Phase 3 — Blinde Invers-Spektralgeometrie (Rechenknecht)

### Präregistrierte Gates & Verblindung Phase 3 (Schärfung c)
1. **Eingefrorener Blind-Holdout:** Ein Holdout-Polygonsatz wird **vor** jedem Solver-Tuning erzeugt, als Datei gespeichert und per **SHA-256** gesperrt (Hash im Plan/Log notiert). Er verwendet **getrennte Seeds** und mindestens eine **zurückgehaltene Polygon-Familie**, die im Training nicht vorkommt. Der Hash wird bei Gate 1 durch Prüfstand geprüft.
2. **Vorab festgelegte Metriken:** MAE und MAPE für Fläche \(A\), Umfang \(L\), Kacs Ecken-Invariante \(C = \sum_i (\pi/\alpha_i - \alpha_i/\pi)/24\) sowie Trefferquote/Formabstand des Form-Solvers, jeweils über
   - \(N \in \{20, 50, 100, 200\}\) (Anzahl verwendeter Eigenwerte) und
   - Rauschen \(\sigma \in \{0, 10^{-3}, 10^{-2}\}\) (relativ, multiplikativ).
   Ergebnisse werden als vollständige Tabelle berichtet, ohne Auswahl der besten Zelle.
3. **Nullbefund-Regel für \(C\):** Wenn auf dem Holdout der **mediane absolute Fehler > 0.15** oder **\(R^2 < 0.5\)** ist, wird \(C\) für dieses \((N, \sigma)\) ehrlich als **«nicht zuverlässig hörbar»** berichtet.
4. Trainings-/Tuning-Daten und Holdout bleiben getrennt; alle Entscheidungen über Schätzer werden vor dem Öffnen des Holdouts festgeschrieben.

---

## 4. Datenschnittstelle & Bundle-Budget (Schärfung d)

- **Einheitliches JSON-Schema** zwischen Rechenknecht (Rechnung), Klangwerk (Audio) und Web-Lab (UI), versioniert (\`schema_version\`):
  - \`drums[]\`: \`id\`, \`pair_id\`, \`polygon\` (Eckpunkte), \`area\`, \`perimeter\`, \`corner_invariant_C\`, \`eigenvalues[]\` (normiert), \`eigenvectors\` optional.
  - \`modes[]\`: \`lambda\`, \`frequency_hz\` (bei Referenz-\(c\)), \`decay\`, \`chladni\`: quantisiertes Gitter (\`grid_nx\`, \`grid_ny\`, \`dtype: int8|int16\`, \`scale\`, Base64-Daten), \`hit_amplitudes\` für vordefinierte Anschlagpunkte.
  - \`transplantation\`: Kachelzuordnung + Vorzeichen.
  - \`benchmarks\`: Phase-3-Tabellen + Holdout-Hash.
  - \`meta\`: Solver, Gitter, Fehlerschätzung, Genauigkeitsklasse (\`reference\` vs. \`live\`).
- **Hartes Budget: Gesamtgrösse < 2.5 MB** (alle JSON + Assets ohne Code-Bibliotheken). Mittel: Chladni-Gitter quantisieren (int8/int16), **Lazy Loading pro Paar**, Benchmark-Tabellen kompakt. Ein Build-Schritt prüft die Grösse und bricht bei Überschreitung ab.

---

## 5. Phase 4 — Akustik, Modalsynthese & Psychoakustik (Klangwerk)

- Modalsynthese: \(\omega_k = c\sqrt{\lambda_k}\), Amplituden \(\phi_k(x_\text{hit})\phi_k(x_\text{mic})\), frequenzabhängige Dämpfung, Schlägelhärte.

### Vorab spezifizierter ABX-Blindtest (Schärfung e)
- **Fragestellung:** Unterschieden wird zwischen «**zwei Anschlagorte derselben Trommel**» und «**isospektraler Zwilling**». Pro Durchgang: X ist entweder ein zweiter Anschlag derselben Trommel an anderem Ort oder der Zwilling; die Testperson entscheidet «gleiche Trommel, anderer Ort» vs. «andere Trommel».
- **RMS-Lautheitsnormalisierung** aller Stimuli (gleicher RMS, zusätzlich Peak-Schutz).
- **N = 12 Durchgänge pro Sitzung**, randomisierte Zuordnung, Anschlagorte vorab definiert.
- **Auswertung:** exakter Binomialtest gegen 50 % Zufallsniveau (zweiseitig), Trefferquote + p-Wert; Ergebnis wird auch bei Nichtsignifikanz berichtet.
- **Mobile-Audio-Gates:** stummer Start / Autoplay-Policy (Audio erst nach Nutzergeste), **Polyphonie-Obergrenze** (z. B. max. 4 gleichzeitige Stimmen), **Latenz auf 390×844** messen (Ziel: Anschlag→Ton < 50 ms).

---

## 6. Phase 5 — Web-Lab inkrementell + zweistufige Prüfstand-Review (Schärfung f)

Vier vertikale Slices, jede einzeln lauffähig und testbar:
1. **5a Twin Explorer + Audio** (17 Paare, Anschlag, Chladni-Linien, Klang).
2. **5b Live-Polygon-Editor** (JS-Live-Solver aus Spike B, Live-Spektrum & Klang; UI weist die geringere Live-Genauigkeit gegenüber SciPy-Referenzdaten aus).
3. **5c Blind-Invers-Labor** (Phase-3-Tabellen, Nullbefunde).
4. **5d «Hör die Form»-Rätsel** (inkl. Bot-Vergleich).

**Zweistufige Prüfstand-Review:**
- **Gate 1 nach Phase 2/3:** Zahlen, präregistrierte Gates, Verblindung (Holdout-Hash), Datenformat/Budget.
- **Gate 2 vor Veröffentlichung:** Gesamt-App, Sprachen (de-CH, 0 Eszett), Mobile, Audio, Bundle-Grösse.

Live-Solver-Vorgabe aus Spike B: Raster nx ≈ 48 (unter 200 ms in Node auf der Box), Shortley-Weller-Randkorrektur verwenden, weil das einfache 5-Punkt-Verfahren bei nicht gitterkonformen Schrägkanten stark danebenliegt; Handy-Messung steht noch aus.

---

## Phase 1a Spike-Ergebnisse (2026-12-20)

Alle Zahlen auf der Box gemessen (Python 3.13, numpy 2.5.5, scipy 1.18.1, node v24.22.3). Rohdaten: \`sim/spike_a_results.json\`, \`sim/spike_a_gate_runs.json\`, \`sim/spike_a_stdout.txt\`, \`web/spike_b_results.json\`, \`web/spike_b_stdout.txt\`.

### Spike A — Python P1/P2-FEM (\`sim/fem_spike.py\`, Tests \`tests/test_fem_spike.py\`: **8/8 bestanden**, ca. 3–5 s)

Exakte Element-Integration über baryzentrische Monome; \`eigsh(K, k, M, sigma=0, which='LM')\` nach exakter Dirichlet-Elimination.

**Gate glatt/konvex, P2, erste 50 Moden (max. relativer Fehler < 1e-4):**

| Gebiet | n | DOF | max. rel. Fehler (50 Moden) | Fehler Mode 1 | Zeit Assemblierung / Lösen |
|---|---|---|---|---|---|
| Einheitsquadrat | 64 | 16 127 | **9.40e-5** | 6.9e-7 | 43 ms / 668 ms |
| Rechteck 1 × √2 | 56 | 17 425 | **8.52e-5** | 5.6e-7 | 35 ms / 713 ms |
| Rechteck 1.3 × 0.8 | 96 | 22 345 | **5.12e-5** | 3.3e-7 | 52 ms / 937 ms |
| gleichseitiges Dreieck L=1 | 72 | 10 150 | **7.99e-5** | 8.3e-8 | 20 ms / 461 ms |

Gleichseitiges Dreieck: Formel \(\lambda_{m,n} = (16\pi^2/9)(m^2+mn+n^2)\), \(\lambda_1 = 16\pi^2/3 = 52.63789\), Multiplizität 2 für \(m\ne n\), 1 für \(m=n\), per FEM bestätigt (Mode 2/3 gleich, Mode 4 einzeln).

Konvergenz P2 (max. rel. Fehler 50 Moden): Quadrat n=16: 1.82e-2, n=24: 4.20e-3, n=32: 1.41e-3, n=48: 2.92e-4 (≈ Ordnung 4 in h). P1 zum Vergleich, Quadrat n=32: 8.68e-2.

**L-Gebiet gegen Betcke–Trefethen (relativer Fehler \(\lambda_1..\lambda_5\)):**

| Ordnung | Gitter | DOF | Fehler \(\lambda_1\) | max. Fehler \(\lambda_1..\lambda_5\) |
|---|---|---|---|---|
| P2 | gleichmässig (β=1), n=12 | 1631 | 1.47e-3 | 1.47e-3 |
| P2 | graduiert β=1.5, n=12 | 1631 | 4.44e-4 | 1.06e-3 |
| P2 | graduiert β=2.0, n=12 | 1631 | 4.92e-4 | 2.67e-3 |
| P2 | gleichmässig (β=1), n=16 | 2943 | 9.89e-4 | **9.89e-4** |
| P2 | graduiert β=1.5, n=16 | 2943 | 2.14e-4 | **4.00e-4** |
| P2 | graduiert β=2.0, n=16 | 2943 | 1.74e-4 | **9.29e-4** |
| P1 | gleichmässig, n=32 | 2945 | 3.45e-3 | 5.77e-3 |
| P1 | graduiert β=1.5, n=32 | 2945 | 2.17e-3 | 5.59e-3 |

- **Gate L-Gebiet (< 1e-3):** erfüllt mit P2 graduiert β=1.5, n=16 (4.0e-4) und β=2.0, n=16 (9.3e-4); gleichmässig P2 n=16 knapp (9.89e-4).
- **Graduiert schlägt gleichmässig** bei gleicher DOF-Zahl für \(\lambda_1\) in allen getesteten Fällen (Test prüft P1 n=24 und P2 n=12, β=1.5 und 2.0). Beim Maximum über \(\lambda_1..\lambda_5\) ist β=2.0 auf groben Gittern teilweise schlechter als gleichmässig (Übergraduierung); β=1.5 ist die bessere Wahl.
- Beobachtete Rate für \(\lambda_1\) (Fehler vs. h): P2 gleichmässig ≈ 1.3–1.7, P2 β=1.5 ≈ 2.5–2.9, P2 β=2.0 ≈ 3.0–3.5; P1 gleichmässig ≈ 1.55, P1 graduiert ≈ 1.9. Das passt zur \(r^{2/3}\)-Singularität.

### Spike B — reiner JS-Live-Solver (\`web/js_solver_spike.mjs\`, Selbsttests bestanden, Exit 0)

Rasterung per Punkt-in-Polygon, 5-Punkt-Stern (zusätzlich Shortley-Weller-Randkorrektur, symmetrisiert), Band-Cholesky, Shift-Invert-Lanczos (70 Schritte, volle Reorthogonalisierung, doppelt), Jacobi-Löser für die projizierte Tridiagonalmatrix. k = 20 Moden; Zeit = Median aus 5 Läufen nach Warm-up, Node auf der Box (keine Handy-Messung).

**Einheitsquadrat** (nx = Intervalle über die Breite):

| nx | DOF | Bandbreite | Zeit 5-Punkt | rel. Fehler \(\lambda_1\) | max. rel. Fehler \(\lambda_1..\lambda_{15}\) |
|---|---|---|---|---|---|
| 24 | 529 | 23 | 15.9 ms | 1.43e-3 | 2.14e-2 |
| 32 | 961 | 31 | 21.8 ms | 8.03e-4 | 1.21e-2 |
| 40 | 1521 | 39 | 32.4 ms | 5.14e-4 | 7.75e-3 |
| 48 | 2209 | 47 | 50.1 ms | 3.57e-4 | 5.38e-3 |
| 64 | 3969 | 63 | 106.6 ms | 2.01e-4 | 3.03e-3 |
| 96 | 9025 | 95 | 351.4 ms | 8.92e-5 | 1.35e-3 |

**L-Gebiet** (gegen Betcke–Trefethen):

| nx | DOF | Bandbreite | Zeit | rel. Fehler \(\lambda_1\) | max. rel. Fehler \(\lambda_1..\lambda_5\) |
|---|---|---|---|---|---|
| 24 | 385 | 23 | 11.0 ms | 4.46e-3 | 1.08e-2 |
| 32 | 705 | 31 | 19.0 ms | 3.51e-3 | 6.09e-3 |
| 40 | 1121 | 39 | 26.7 ms | 2.83e-3 | 3.90e-3 |
| 48 | 1633 | 47 | 37.9 ms | 2.34e-3 | 2.71e-3 |
| 64 | 2945 | 63 | 78.2 ms | 1.71e-3 | 1.71e-3 |
| 96 | 6721 | 95 | 295.7 ms | 1.07e-3 | 1.07e-3 |

**GWW-Paar 7_1** (8 Ecken je Trommel, Koordinaten nach Cleve Moler; Referenz Driscoll 1997 × 4 wegen Kantenlänge: \(\lambda_1 \approx 10.1518\)):

| nx | DOF A/B | Zeit A/B (5-Punkt) | max. rel. Paardifferenz erste 15 (5-Punkt) | max. rel. Paardifferenz (Shortley-Weller) | \(\lambda_1\) A (5-Punkt / SW) |
|---|---|---|---|---|---|
| 24 | 189/189 | 8.6 / 9.2 ms | 9.5e-15 | 9.5e-15 | 10.174 / 10.174 |
| 32 | 386/396 | 11.4 / 12.3 ms | 7.77e-2 | 3.79e-3 | 8.754 / 9.985 |
| 40 | 611/611 | 15.0 / 16.5 ms | 4.08e-2 | 1.44e-3 | 9.147 / 10.078 |
| 48 | 825/825 | 18.9 / 21.6 ms | 1.34e-14 | 1.34e-14 | 10.177 / 10.177 |
| 64 | 1575/1575 | 34.9 / 44.0 ms | 2.84e-2 | 6.95e-4 | 9.511 / 10.114 |
| 96 | 3441/3441 | 101.3 / 130.2 ms | 1.33e-14 | 1.33e-14 | 10.166 / 10.166 |

**Folgerungen Spike B:**
- **Zeitbudget < 200 ms erfüllt** für nx ≤ 64 auf der Box: nx = 48 braucht 19–50 ms je Trommel, nx = 64 bis 107 ms; nx = 96 überschreitet es (260–360 ms). Handy-Faktor noch ungemessen.
- Genauigkeit des Live-Lösers ist ehrlich «Prozent-Bereich»: beim Quadrat 0.5–2 % max. über die ersten 15 Moden bei nx 24–48; das UI muss das gegenüber den SciPy-Referenzdaten kennzeichnen.
- Bei GWW hängt das einfache 5-Punkt-Verfahren stark davon ab, ob die 45°-Kanten auf Gitterlinien liegen: bei nx = 24, 48, 96 (ausgerichtet) sind beide Trommeln bis ~1e-14 identisch; bei nx = 32, 40, 64 (nicht ausgerichtet) weichen sie um 3–8 % voneinander ab und \(\lambda_1\) liegt bis 14 % zu tief. **Shortley-Weller** senkt die Paardifferenz dort auf 0.07–0.4 % und bringt \(\lambda_1\) nahe an die Referenz. ⇒ Für den Editor wird Shortley-Weller Standard.
- Quadrat und L-Gebiet haben achsenparallele Ränder, dort ist Shortley-Weller identisch zum 5-Punkt-Stern.

---

## Phase 1b Ergebnisse (2026-12-20)

Chunk 2. Alle Zahlen auf der Box gemessen (Python 3.13, numpy 2.5.5, scipy 1.18.1, node v24.22.3). Rohdaten: `sim/phase1b_results.json` (erzeugt von `python3 sim/phase1b_run.py`, ca. 65 s).

**Neue Dateien:** `sim/polygon_mesher.py` (Ohrenschnitt mit CCW-Normalisierung, gleichmässige Rot-Verfeinerung mit gemeinsamen Kantenmittelpunkten, Integritätsprüfung, Erkennung einspringender Ecken, lokale radiale Ecken-Graduierung, optional Delaunay-Kantentausch zur Qualitätsverbesserung), `sim/fem_solver.py` (P1/P2, Dirichlet und Neumann, Richardson-Extrapolation), `sim/gww_pair.py` (Basisdreieck-Spiegelung und diskrete Transplantation für GWW 7_1), `sim/phase1b_run.py`, `tests/test_phase1b.py`. Bestehende Dateien unverändert.

**Tests:** `python3 -m unittest discover -s tests -v`: **25/25 bestanden** (8 aus `test_fem_spike.py` + 17 aus `test_phase1b.py`), ca. 17–18 s. Hinweis: `pytest` ist auf der Box nicht installiert und wurde wegen des Installationsverbots nicht nachinstalliert; die Tests sind `unittest`-basiert und damit auch pytest-kompatibel.

**Mesher:** Quadrat (CCW und CW), Rechteck, L-Gebiet, 5-zackiger Stern, Pfeil, GWW A/B: Integritätsprüfung (positive Fläche, jede Innenkante in genau 2 Dreiecken, jede Randkante in 1, Euler-Zahl 1, Fläche = Polygonfläche) in allen Läufen bestanden, auch nach Graduierung. Einspringende Ecken korrekt erkannt (L: 1, Stern: 5, Pfeil: 1, GWW A/B: je 2 mit 3π/2). Beim Stern mit reinem Ohrenschnitt (min. Winkel 2.0°) reduziert die Graduierung β automatisch auf 1.125 (Stufe 3), damit kein Dreieck umklappt; mit Delaunay-Tausch bleibt β = 1.5 bzw. 2.0 erhalten.

**Neumann, P2, Ohrenschnitt-Gitter (λ₀ = 0 wird per Shift-Invert mit σ = −1 mitgeliefert):**

| Gebiet | Stufe | DOF | max. rel. Fehler Moden 1–30 (ohne λ₀) |
|---|---|---|---|
| Einheitsquadrat | 5 | 4 225 | 2.23e-4 |
| Einheitsquadrat | 6 | 16 641 | **1.43e-5** |
| Rechteck √2 × 1 | 5 | 4 225 | 2.60e-4 |
| Rechteck √2 × 1 | 6 | 16 641 | **1.66e-5** |

**Dirichlet auf Ohrenschnitt-Gittern, P2:** Quadrat Stufe 6 (16 129 DOF) max. rel. Fehler 7.19e-5 über 50 Moden. L-Gebiet Stufe 4: gleichmässig max. 2.09e-3, graduiert β = 1.5 max. 6.91e-4 (gleiche DOF-Zahl 1 953). Stern und Pfeil konvergieren (Änderung Stufe 5→6 max. 2.1e-4 bzw. 1.0e-3).

**Richardson-Extrapolation über drei Stufen (P2, Stufen 3/4/5):**

| Fall | geschätzte Rate p | max. rel. Fehler feinste Stufe | max. rel. Fehler extrapoliert |
|---|---|---|---|
| Quadrat P1 (glatt) | 1.94–2.14 | 1.87e-2 | 1.21e-3 |
| Quadrat P2 (glatt) | 3.81–3.97 | 4.70e-5 | 4.56e-6 |
| L-Gebiet gleichmässig | λ₁: 1.49 (singulär), übrige 2.41–3.89 | 8.15e-4 | **3.35e-4** |
| L-Gebiet graduiert β = 1.5 | λ₁: 2.24, übrige 3.25–3.85 | 1.11e-4 | **3.68e-5** |

Richardson verbessert beim L-Gebiet alle fünf Moden gegenüber Betcke–Trefethen.

**GWW-Paar 7_1:** Koordinaten identisch mit `web/js_solver_spike.mjs` (A: (0,0),(0,1),(2,3),(2,2),(3,2),(2,1),(1,1),(1,0); B: (1,0),(0,1),(0,2),(2,2),(2,3),(3,2),(2,1),(1,1)). Kacheln nach Cleve Moler (A–G bzw. a–g), je 7 rechtwinklig-gleichschenklige Dreiecke mit Kathete 1; (1,2) ist Kachel-Eckpunkt auf der Randkante (0,1)–(2,3) von A. Beide Trommeln entstehen durch isometrische Platzierung desselben rot-verfeinerten Basisdreiecks auf die 7 Kacheln und Verkleben identischer Punkte.

| Prüfung (P2) | Stufe | DOF | Ergebnis | Gate |
|---|---|---|---|---|
| gematchte Gitter, Dirichlet, erste 50 | 3 / 4 / 5 | 825 / 3 441 / 14 049 | max. Paardifferenz 3.73e-15 / 5.27e-15 / 7.00e-15 | < 1e-12 **bestanden** |
| gematchte Gitter, Neumann, erste 20 nicht-null | 3 / 4 / 5 | 969 / 3 729 / 14 625 | 9.18e-15 / 2.42e-14 / 2.86e-14 | bestanden |
| Transplantations-Residuum, erste 50 | 3 / 4 | 825 / 3 441 frei | max. 3.40e-14 / 1.58e-13 | < 1e-11 **bestanden** |
| unabhängige Ohrenschnitt-Gitter + Delaunay-Tausch | 6 | 48 641 | max. Paardifferenz **1.70e-4** | < 5e-4 **bestanden** |
| unabhängige reine Ohrenschnitt-Gitter | 6 / 7 | 48 641 / 195 585 | 1.50e-3 / **3.64e-4** | < 5e-4 erst bei Stufe 7 |

- Referenzspektrum (gematcht, Stufe 6): λ₁ = 10.153199, λ₂ = 14.623447, λ₃ = 20.705025; Stufe 5→6 ändert sich um max. 2.1e-4 über 50 Moden.
- Transplantation: T bildet den Dirichlet-Raum in den Dirichlet-Raum ab (Randzeilen von B beziehen nur Rand-DOF von A), transplantierte Eigenvektoren sind auf dem Rand von B exakt 0. Auf gemeinsam genutzten Kachelkanten von B unterscheiden sich die Kachelformeln formal nur um Beiträge von Rand-DOF von A, die für Dirichlet-Funktionen verschwinden.
- Reiner Ohrenschnitt erzeugt bei A sehr spitze Dreiecke (min. Winkel 7.1°), deshalb konvergiert A dort langsamer; der Delaunay-Tausch hebt den min. Winkel auf 18.4° (B: 45°) und erreicht das Gate schon bei Stufe 6.

**JS-Live-Solver (Spike B, Shortley-Weller) vs. P2-FEM-Referenz, GWW 7_1, erste 15 Dirichlet-Moden:**

| nx | DOF A/B | max. rel. Fehler A vs. FEM | max. rel. Fehler B vs. FEM | Paardifferenz JS |
|---|---|---|---|---|
| 48 | 825/825 | 1.68e-2 | 1.68e-2 | 7.5e-15 |
| 64 | 1 575/1 575 | 1.09e-2 | 1.16e-2 | 6.95e-4 |

Der Live-Solver liegt beim GWW-Paar etwa 1–2 % neben der FEM-Referenz; das bestätigt die Kennzeichnung als «Live-Genauigkeit» im Editor.

**Phase-2-Gates für GWW 7_1: alle drei bestanden.**

---

## Chunk 3 — Datenformat v1.0, Bundle-Budget-Gate & Rechenknecht-Briefing (2026-12-20)

- **Schema v1.0 & Validator** (`schema/schema_v1.py`):
  - `polygon_invariants()`: exakte Fläche `A`, Umfang `L` und Kacs Ecken-Invariante `C = (1/24) sum(pi/alpha_i - alpha_i/pi)` (verifiziert auf Quadrat `0.25`, gleichseitigem Dreieck `1/3`, L-Gebiet `5/18`, GWW `7_1` A=B).
  - `eval_p2_field()`: exakte baryzentrische P2-Auswertung auf beliebigen Innenpunkten (quadratisches Testpolynom auf `< 1e-12` exakt) für Chladni-Gitter und Anschlagpunkt-Amplituden.
  - Maskierte Chladni-Quantisierung (`56x56`, gepackte Bitmaske + `int8`/`int16` nur für Innenpixel) + Cross-Language-Decoder `web/decode_chladni.mjs` (Node.js & Browser).
  - Harter Bundle-Budget-Check (`--budget`, Limit `< 2 500 000 Bytes`).
- **Referenz-Export GWW `7_1`** (`sim/export_pair.py` -> `data/pairs/7_1.json`, `data/index.json`):
  - Dateigrösse `7_1.json`: **79 459 Bytes (79.5 KB)** für 2 Trommeln × (50 Moden + 7 Anschlagpunkte + 16 maskierte `56x56 int8`-Chladni-Gitter) + vollständige Buser-Transplantation. Hochrechnung für alle 17 BCDS-Paare: **~1.35 MB** (komfortabel unter dem harten 2.5-MB-Limit).
  - Python- vs. Node.js-Dekodierung auf Mode 1 und Mode 16 von `7_1_A`: max. Differenz `< 1e-12`.
- **Tests:** `tests/test_schema_v1.py` **5/5 PASS**, zusammen mit `test_fem_spike.py` (8/8) und `test_phase1b.py` (17/17) = **30/30 PASS**.
- **Rechenknecht-Briefing:** `briefs/rechenknecht-phase2.md` erstellt (17 BCDS-Paare + exakte Transplantation + Schema-v1.0-Export + Phase-3 Blind-Holdout-Freeze mit SHA-256, Budget 2.0 pt) und via Parent an Rechenknecht (`8e5bc4c5-9a40-4c11-bca8-c1dd69ceb23b`) übergeben.

---

### Chunk 4 (2026-12-20 12:04–12:12 CET)
- **Rechenknecht Phase 2 Zwischenstand:** 16/17 BCDS-Paare bestehen alle 3 Gates (`test_phase2.py` 9/9 PASS, `data/` 1.656 MB < 2.5 MB), `13_6` ehrlich `unconfirmed`; Phase-3-Holdout-Freeze noch ausstehend.
- **Klangwerk-Briefing Phase 4** (`briefs/klangwerk-phase4.md`, 0 Eszett, Budget 1.5 pt) via Parent an Klangwerk übergeben.
- **Phase 5a Twin-Explorer-Prototyp** (`web/index.html`, `web/style.css`, `web/app.mjs`, `web/explorer_core.mjs`): `tests/test_explorer_core.mjs` **7/7 PASS** (inkl. 21-Kachel-Kompatibilität auf `21_1.json`), Playwright Desktop 1280×800 & Phone 390×844 **0 Fehler, 0 Overflow, 0 Eszett**.

## Nächster Schritt (Chunk 5)
1. Ergebnisse von Rechenknecht (`/home/box/playbot/rechenknecht/trommelklang-phase2/`) prüfen (falls schon da) ODER parallel **Phase 4 vorbereiten / Klangwerk-Briefing** (Modalsynthese-Engine + ABX-Blindtest-Spec auf Basis von `data/pairs/7_1.json`) bzw. **Phase 5a-Prototyp** (Twin Explorer + Chladni-Canvas + JS-Decoder) starten, damit kein Leerlauf entsteht.
