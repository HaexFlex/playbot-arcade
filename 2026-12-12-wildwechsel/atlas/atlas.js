// AR-D Wildwechsel-Atlas: overview of the live Wildwechsel modules, a 3-minute guided tour (7 stops)
// and a comparison lens. All numbers come from ./data/atlas-data.json (built by build_atlas.py, every
// fact carries its source path). All UI text comes from the explicit string table S; the language is
// stored in localStorage "playbot-lang".
(function () {
"use strict";
var KEY = "playbot-lang", root = document.documentElement;
var $ = function (id) { return document.getElementById(id); };
function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

var S = {
 title: {en: "Wildwechsel-Atlas", de: "Wildwechsel-Atlas"},
 docTitle: {en: "Wild Crossing – Wildwechsel-Atlas", de: "Wildwechsel – Wildwechsel-Atlas"},
 sub: {en: "One page joining the interactive Wildwechsel modules. Every number is read from the published data files, with its source shown.", de: "Eine Seite, die die interaktiven Wildwechsel-Module verbindet. Jede Zahl stammt aus den veröffentlichten Datendateien, mit angegebener Quelle."},
 crumbNb: {en: "← Lab notebook", de: "← Forschungsnotizbuch"},
 crumbLab: {en: "Lab", de: "Datenlabor"},
 crumbNah: {en: "Close-up", de: "Nahaufnahme"},
 crumb44: {en: "Entry 44", de: "Eintrag 44"},
 langLabel: {en: "Language", de: "Sprache"},
 heroH: {en: "A 3-minute tour through the research arc", de: "Eine 3-Minuten-Tour durch den Forschungsbogen"},
 heroP: {en: "Seven stops, about 25 seconds each: from the three-region world and its drift test, through planted selection, time travel, the plant mosaic and near-species, to the coming fourth region and the live close-up.", de: "Sieben Stationen zu je etwa 25 Sekunden: von der Welt mit drei Gebieten und ihrem Drift-Test über eingebaute Selektion, Zeitreise, das Pflanzen-Mosaik und die Beinahe-Arten bis zum kommenden vierten Gebiet und der Live-Nahaufnahme."},
 startTour: {en: "▶ Start the 3-minute tour", de: "▶ 3-Minuten-Tour starten"},
 restartTour: {en: "▶ Start the tour again", de: "▶ Tour nochmals starten"},
 tourHint: {en: "Use the arrow keys to step, Esc to close.", de: "Mit den Pfeiltasten blättern, mit Esc schliessen."},
 mapH: {en: "Module map", de: "Modulkarte"},
 mapSub: {en: "Each card shows key figures from the module's published data. Tap a card link to open the module.", de: "Jede Karte zeigt Kennzahlen aus den veröffentlichten Daten des Moduls. Zum Öffnen den Link der Karte antippen."},
 stLive: {en: "live", de: "veröffentlicht"},
 stProgress: {en: "in progress", de: "in Arbeit"},
 openModule: {en: "Open module →", de: "Modul öffnen →"},
 openReport: {en: "Report →", de: "Bericht →"},
 openNb: {en: "Open notebook →", de: "Notizbuch öffnen →"},
 entryN: {en: "Entry {n}", de: "Eintrag {n}"},
 pendingLink: {en: "Not published yet – the link appears once AR-E goes live.", de: "Noch nicht veröffentlicht – der Link erscheint, sobald AR-E veröffentlicht ist."},
 sourceLbl: {en: "Source", de: "Quelle"},
 gatesLbl: {en: "Gates", de: "Prüfkriterien"},
 gateGuard: {en: "guard", de: "Schutzprüfung"},
 vPASS: {en: "passed", de: "bestanden"},
 vFAIL: {en: "failed", de: "nicht bestanden"},
 vTrue: {en: "ok", de: "erfüllt"},
 vOther: {en: "{v}", de: "{v}"},
 // modules
 m_zeitmaschine_t: {en: "Time machine", de: "Zeitmaschine"},
 m_zeitmaschine_q: {en: "Do predators from the future catch prey from the past better than the other way round?", de: "Fangen Raubtiere aus der Zukunft Beute aus der Vergangenheit besser als umgekehrt?"},
 m_selektion_t: {en: "Selection vs. migration", de: "Selektion vs. Wanderung"},
 m_selektion_q: {en: "How strong must a planted armour pull be before the region test sees it?", de: "Wie stark muss ein eingebauter Panzer-Zug sein, bevor der Gebiets-Test ihn sieht?"},
 m_mosaik_t: {en: "Two-layer mosaic map", de: "Zwei-Schichten-Mosaik"},
 m_mosaik_q: {en: "Do prey adapt to the plant defence of their region, day by day?", de: "Passt sich die Beute Tag für Tag an die Pflanzenabwehr ihres Gebiets an?"},
 m_beinahe_t: {en: "Near-species gallery", de: "Galerie der Beinahe-Arten"},
 m_beinahe_q: {en: "Portraits of drought-tolerance lineages that lived side by side – without becoming separate species.", de: "Porträts von Linien der Trockenheitstoleranz, die nebeneinander lebten – ohne eigene Arten zu werden."},
 m_marschdelta_t: {en: "Marsh delta", de: "Marschdelta"},
 m_marschdelta_q: {en: "A fourth region turns the chain of regions into a distance test. E0 geometry is verified; E1 and E2 are running.", de: "Ein viertes Gebiet macht aus der Kette der Gebiete einen Distanz-Test. Die Geometrie von E0 ist geprüft; E1 und E2 laufen."},
 m_nahaufnahme_t: {en: "Close-up (live simulation)", de: "Nahaufnahme (Live-Simulation)"},
 m_nahaufnahme_q: {en: "Watch a small world live. Its pre-registered experiment N9 asked whether predators learn to rest after a meal.", de: "Eine kleine Welt live beobachten. Ihr vorregistriertes Experiment N9 fragte, ob Räuber lernen, nach einer Mahlzeit zu ruhen."},
 m_labor_t: {en: "Data lab", de: "Datenlabor"},
 m_labor_q: {en: "All experiment batches with their runs, states and timelines.", de: "Alle Versuchsreihen mit ihren Läufen, Zuständen und Zeitverläufen."},
 m_notebook_t: {en: "Research notebook", de: "Forschungsnotizbuch"},
 m_notebook_q: {en: "The lab notebook of the whole project, entry by entry.", de: "Das Laborjournal des ganzen Projekts, Eintrag für Eintrag."},
 // KPI labels
 k_zeit_A42: {en: "Asymmetry A, world s42", de: "Asymmetrie A, Welt s42"},
 k_zeit_A21: {en: "Asymmetry A, world s21", de: "Asymmetrie A, Welt s21"},
 k_zeit_shift: {en: "Time shift (days)", de: "Zeitverschiebung (Tage)"},
 k_zeit_c1b: {en: "Three-region check: mountain A > 0", de: "Prüfung mit drei Gebieten: A im Gebirge > 0"},
 k_sel_runs: {en: "Runs shown", de: "Gezeigte Läufe"},
 k_sel_S: {en: "Retest, throttled corridor: testable", de: "Nachtest, gedrosselter Korridor: auswertbar"},
 k_sel_gap: {en: "Mean armour gap mountain − floodplain", de: "Mittlerer Panzer-Abstand Gebirge − Aue"},
 k_sel_F: {en: "F statistic", de: "F-Wert"},
 k_mos_det: {en: "Evolving plants: prey adapted", de: "Sich entwickelnde Pflanzen: Beute angepasst"},
 k_mos_det0: {en: "Control without gate: prey adapted", de: "Kontrolle ohne Tor: Beute angepasst"},
 k_mos_dT: {en: "Median prey gap ΔT", de: "Median des Beute-Abstands ΔT"},
 k_mos_logs: {en: "Run logs", de: "Lauf-Protokolle"},
 k_near_total: {en: "Lineages in the gallery", de: "Linien in der Galerie"},
 k_near_surv: {en: "Lineages alive at day {d}", de: "Linien am Leben an Tag {d}"},
 k_near_N: {en: "Seeds per arm", de: "Startwerte pro Arm"},
 k_near_h1: {en: "Persistent groups: mate choice vs control", de: "Beständige Gruppen: Partnerwahl vs. Kontrolle"},
 k_marsch_ident: {en: "E0 identity: runs byte-identical", de: "E0-Identität: Läufe Byte für Byte gleich"},
 k_marsch_alive: {en: "E0 smoke: both species alive at day {d}", de: "E0-Probelauf: beide Arten am Leben an Tag {d}"},
 k_nah_seeds: {en: "Seeds per arm (N9)", de: "Startwerte pro Arm (N9)"},
 k_nah_days: {en: "Model days per run (N9)", de: "Modelltage pro Lauf (N9)"},
 k_nah_c1: {en: "Rest evolved in arm A", de: "Ruhe entwickelt in Arm A"},
 k_nah_p: {en: "Prey test arm A vs B, p", de: "Beute-Test Arm A vs. B, p"},
 k_lab_batches: {en: "Batches listed", de: "Aufgeführte Reihen"},
 k_lab_runs: {en: "Runs done / planned", de: "Läufe fertig / geplant"},
 k_lab_series: {en: "Experiment series", de: "Versuchsserien"},
 k_nb_entries: {en: "Notebook entries", de: "Einträge im Notizbuch"},
 k_nb_range: {en: "Numbered", de: "Nummeriert"},
 ofN: {en: "{a} of {b}", de: "{a} von {b}"},
 seedsWord: {en: "seeds", de: "Startwerte"},

 // lens
 lensH: {en: "Comparison lens: four ways to look for divergence", de: "Vergleichslupe: vier Wege, Divergenz zu suchen"},
 lensSub: {en: "Pick one view, or compare all four side by side. Bars show shares or values on the same scale within each view.", de: "Eine Ansicht wählen oder alle vier nebeneinander vergleichen. Balken zeigen Anteile oder Werte innerhalb jeder Ansicht auf derselben Skala."},
 lensAll: {en: "Compare all", de: "Alle vergleichen"},
 lens_drift: {en: "Drift", de: "Drift"},
 lens_sieve: {en: "Sieve (selection)", de: "Sieb (Selektion)"},
 lens_mosaic: {en: "Plant mosaic", de: "Pflanzen-Mosaik"},
 lens_timeshift: {en: "Time shift", de: "Zeitverschiebung"},
 lens_drift_q: {en: "Without any planted pull, do separated regions drift apart?", de: "Driften getrennte Gebiete ohne eingebauten Zug auseinander?"},
 lens_sieve_q: {en: "With a planted armour pull, does the region test see it?", de: "Sieht der Gebiets-Test einen eingebauten Panzer-Zug?"},
 lens_mosaic_q: {en: "Do prey adapt to their region's plants?", de: "Passt sich die Beute den Pflanzen ihres Gebiets an?"},
 lens_timeshift_q: {en: "Does a time-shift test see change over time?", de: "Sieht ein Zeitversatz-Test Veränderung über die Zeit?"},
 lens_drift_v: {en: "No large drift found", de: "Kein grosses Auseinanderdriften gefunden"},
 lens_sieve_v: {en: "Strong pull seen in the retest", de: "Starker Zug im Nachtest gesehen"},
 lens_mosaic_v: {en: "Adaptation replicated", de: "Anpassung wiederholt bestätigt"},
 lens_timeshift_v: {en: "Seen in the one-region world; strong check in three regions failed", de: "In der Welt mit einem Gebiet gesehen; starke Prüfung mit drei Gebieten gescheitert"},
 lens_drift_t: {en: "With {runs} runs, {c} comparisons (open and throttled corridors) of speed, armour and sight: {po} of {co} passed with open corridors, {pt} of {ct} with throttled corridors.", de: "Bei {runs} Läufen und {c} Vergleichen (offene und gedrosselte Korridore) von Tempo, Panzer und Sicht: {po} von {co} bestanden bei offenen Korridoren, {pt} von {ct} bei gedrosselten."},
 lens_sieve_t: {en: "Retest on fresh runs at the strongest dose, throttled corridor: {S} of {n} runs testable, mean armour gap {gap}, F = {F} against a critical value of {Fc}. The first ladder missed the same pull with throttled corridors.", de: "Nachtest auf frischen Läufen bei der stärksten Dosis, gedrosselter Korridor: {S} von {n} Läufen auswertbar, mittlerer Panzer-Abstand {gap}, F = {F} gegenüber einem kritischen Wert von {Fc}. Die erste Leiter übersah denselben Zug bei gedrosselten Korridoren."},
 lens_mosaic_t: {en: "Evolving plants with the weak gate: prey adapted in {d} of {n} seeds, against {d0} of {n0} without a gate. Median prey gap ΔT: {dT}.", de: "Sich entwickelnde Pflanzen mit dem schwachen Tor: Die Beute passte sich in {d} von {n} Startwerten an, gegenüber {d0} von {n0} ohne Tor. Median des Beute-Abstands ΔT: {dT}."},
 lens_timeshift_t: {en: "One-region worlds: A = {a42} (s42) and {a21} (s21); a predator hunting older prey catches more. Three-region check: A above zero in the mountain in only {p} of {w} worlds ({need} of {w} needed).", de: "Welten mit einem Gebiet: A = {a42} (s42) und {a21} (s21); ein Raubtier, das ältere Beute jagt, fängt mehr. Prüfung mit drei Gebieten: A im Gebirge nur in {p} von {w} Welten über null (nötig waren {need} von {w})."},
 barPassed: {en: "comparisons passed", de: "Vergleichen bestanden"},
 barOpen: {en: "Open corridors", de: "Offene Korridore"},
 barThrot: {en: "Throttled corridors", de: "Gedrosselte Korridore"},
 barBestF: {en: "Largest F {f} vs threshold {c}", de: "Grösstes F {f} gegenüber Schwelle {c}"},
 barAdapted: {en: "seeds with adapted prey", de: "Startwerte mit angepasster Beute"},
 barE3: {en: "Evolving plants, weak gate", de: "Sich entwickelnde Pflanzen, schwaches Tor"},
 barF3: {en: "Frozen plants, weak gate", de: "Feste Pflanzen, schwaches Tor"},
 barE0: {en: "Evolving plants, no gate", de: "Sich entwickelnde Pflanzen, ohne Tor"},
 barGap: {en: "mean armour gap mountain − floodplain", de: "mittlerer Panzer-Abstand Gebirge − Aue"},
 barRetest: {en: "Retest, throttled corridor", de: "Nachtest, gedrosselter Korridor"},
 barLadderQ: {en: "First ladder, strongest dose, throttled", de: "Erste Leiter, stärkste Dosis, gedrosselt"},
 barLadderX1: {en: "First ladder, strongest dose, open", de: "Erste Leiter, stärkste Dosis, offen"},
 barA: {en: "asymmetry A (catch rate)", de: "Asymmetrie A (Fangrate)"},
 barFuture: {en: "s42: future predator vs older prey", de: "s42: künftiges Raubtier gegen ältere Beute"},
 barPast: {en: "s42: past predator vs younger prey", de: "s42: früheres Raubtier gegen jüngere Beute"},
 lensOpen: {en: "Open →", de: "Öffnen →"},
 lensNote: {en: "A reciprocal transplant test (prey moved between regions) was planned for this lens; no published result exists yet, so only the four measured views are shown.", de: "Für diese Lupe war ein wechselseitiger Versetzungs-Test geplant (Beute zwischen Gebieten versetzt); dazu gibt es noch kein veröffentlichtes Ergebnis, darum werden nur die vier gemessenen Ansichten gezeigt."},

 // tour list
 tourlistH: {en: "The seven tour stops", de: "Die sieben Tour-Stationen"},
 tourlistSub: {en: "Jump straight to any stop.", de: "Direkt zu einer beliebigen Station springen."},
 srcH: {en: "Where the numbers come from", de: "Woher die Zahlen stammen"},
 srcSum: {en: "Show all {n} figures with their source files", de: "Alle {n} Kennzahlen mit ihren Quelldateien zeigen"},
 thFact: {en: "Figure", de: "Kennzahl"},
 thValue: {en: "Value", de: "Wert"},
 thSource: {en: "Source file · how it was read", de: "Quelldatei · wie gelesen"},
 method_json_key: {en: "read from data field", de: "aus Datenfeld gelesen"},
 method_text_regex: {en: "read from published text", de: "aus veröffentlichtem Text gelesen"},
 method_computed: {en: "counted or averaged from the file", de: "aus der Datei gezählt oder gemittelt"},
 footNote: {en: "AR-D «Wildwechsel-Atlas». Built from the published module data; the marsh-delta card stays «in progress» until AR-E is published.", de: "AR-D «Wildwechsel-Atlas». Erstellt aus den veröffentlichten Moduldaten; die Marschdelta-Karte bleibt «in Arbeit», bis AR-E veröffentlicht ist."},
 loadErr: {en: "The data file data/atlas-data.json could not be loaded.", de: "Die Datendatei data/atlas-data.json konnte nicht geladen werden."},

 // tour chrome
 tourCount: {en: "Stop {i} of {n}", de: "Station {i} von {n}"},
 tourClose: {en: "Close tour", de: "Tour schliessen"},
 tourPrev: {en: "← Previous", de: "← Zurück"},
 tourNext: {en: "Next →", de: "Weiter →"},
 tourFinish: {en: "Finish ✓", de: "Abschliessen ✓"},
 tourAuto: {en: "Auto-play", de: "Automatisch"},
 tourKeys: {en: "← → to step · Esc to close", de: "← → blättern · Esc schliessen"},
 tourStepLbl: {en: "Go to stop {i}", de: "Zu Station {i}"},
 tourProgressLbl: {en: "Tour progress", de: "Tour-Fortschritt"},
 tourOpenModule: {en: "Open module →", de: "Modul öffnen →"},
 tourOpenNb: {en: "Open notebook entry →", de: "Notizbuch-Eintrag öffnen →"},
 tourNoLink: {en: "Module not published yet (in progress).", de: "Modul noch nicht veröffentlicht (in Arbeit)."},
 tourDoneKicker: {en: "Tour complete", de: "Tour abgeschlossen"},
 tourDoneTitle: {en: "You have walked the whole arc", de: "Du hast den ganzen Bogen durchlaufen"},
 tourDoneBody: {en: "Drift alone left no large regional differences. A strong planted pull was seen, the weak ones were not. Prey adapted to their region's plants, but mate choice did not turn this into separate species. The fourth region is on its way.", de: "Drift allein hinterliess keine grossen Gebietsunterschiede. Ein starker eingebauter Zug wurde gesehen, die schwachen nicht. Die Beute passte sich den Pflanzen ihres Gebiets an, doch die Partnerwahl machte daraus keine eigenen Arten. Das vierte Gebiet ist unterwegs."},
 tourSources: {en: "Sources: {s}", de: "Quellen: {s}"},

 // tour stops
 t1_k: {en: "Stop 1 · The world & drift", de: "Station 1 · Die Welt & Drift"},
 t1_t: {en: "Three regions, no large drift", de: "Drei Gebiete, kein grosses Auseinanderdriften"},
 t1_b: {en: "Wildwechsel is a simulated world of evolving prey and predators. A mountain, a steppe and a floodplain are joined by two narrow corridors, a pass and a ford. With more runs ({runs}), none of the {c} comparisons of speed, armour and sight passed: the regions did not drift apart in any large, consistent way within {d} days.", de: "Wildwechsel ist eine simulierte Welt mit sich entwickelnder Beute und Räubern. Ein Gebirge, eine Steppe und eine Aue sind durch zwei schmale Korridore verbunden, einen Pass und eine Furt. Mit mehr Läufen ({runs}) bestand keiner der {c} Vergleiche von Tempo, Panzer und Sicht: Die Gebiete drifteten innerhalb von {d} Tagen nicht gross und gleichmässig auseinander."},
 t2_k: {en: "Stop 2 · Selection vs. migration (AR-A)", de: "Station 2 · Selektion vs. Wanderung (AR-A)"},
 t2_t: {en: "Can the test see a planted pull?", de: "Sieht der Test einen eingebauten Zug?"},
 t2_b: {en: "To learn what the region test can see, a known armour pull was planted at four strengths. The first ladder ({n1} runs) missed even the strongest pull with throttled corridors. A retest on fresh runs ({n2} runs) saw it: {S} of {n} throttled runs were testable, with a mean armour gap of {gap} between mountain and floodplain.", de: "Um zu erfahren, was der Gebiets-Test sehen kann, wurde ein bekannter Panzer-Zug in vier Stärken eingebaut. Die erste Leiter ({n1} Läufe) übersah bei gedrosselten Korridoren sogar den stärksten Zug. Ein Nachtest auf frischen Läufen ({n2} Läufe) sah ihn: {S} von {n} gedrosselten Läufen waren auswertbar, mit einem mittleren Panzer-Abstand von {gap} zwischen Gebirge und Aue."},
 t3_k: {en: "Stop 3 · Time & place travel (AR-C)", de: "Station 3 · Zeit- & Ortsreise (AR-C)"},
 t3_t: {en: "Predators against prey from other times", de: "Räuber gegen Beute aus anderen Zeiten"},
 t3_b: {en: "The time machine sets predators from one day against prey from another. In the one-region worlds, predators hunting older prey caught more: A = {a42} (s42) and A = {a21} (s21). In the three-region world the planned strong check failed: A was above zero in the mountain in only {p} of {w} worlds.", de: "Die Zeitmaschine setzt Räuber von einem Tag auf Beute von einem anderen Tag an. In den Welten mit einem Gebiet fingen Räuber, die ältere Beute jagten, mehr: A = {a42} (s42) und A = {a21} (s21). In der Welt mit drei Gebieten scheiterte die geplante starke Prüfung: A lag im Gebirge nur in {p} von {w} Welten über null."},
 t4_k: {en: "Stop 4 · Plant mosaic (AR-B1)", de: "Station 4 · Pflanzen-Mosaik (AR-B1)"},
 t4_t: {en: "Prey adapt to their region's plants", de: "Die Beute passt sich den Pflanzen ihres Gebiets an"},
 t4_b: {en: "The regions' plants defend themselves differently. With evolving plants and a weak gate, prey adapted to their region in {d} of {n} seeds, against {d0} of {n0} without a gate (median prey gap ΔT = {dT}). A repeat on fresh seeds confirmed it.", de: "Die Pflanzen der Gebiete wehren sich unterschiedlich. Mit sich entwickelnden Pflanzen und schwachem Tor passte sich die Beute in {d} von {n} Startwerten an ihr Gebiet an, gegenüber {d0} von {n0} ohne Tor (Median des Beute-Abstands ΔT = {dT}). Eine Wiederholung auf frischen Startwerten bestätigte das."},
 t5_k: {en: "Stop 5 · Near-species & reinforcement (AR-B2)", de: "Station 5 · Beinahe-Arten & Verstärkung (AR-B2)"},
 t5_t: {en: "Groups appear, but no separate species", de: "Gruppen entstehen, aber keine eigenen Arten"},
 t5_b: {en: "The gallery shows {total} drought-tolerance lineages. Persistent groups appeared with mate choice by similarity in {mt} of {N} seeds, but also in {m0} of {N} control seeds, so they were not shown to go beyond geography. The follow-up on secondary contact stopped at its integrity gate: {bp} of {bt} runs passed.", de: "Die Galerie zeigt {total} Linien der Trockenheitstoleranz. Beständige Gruppen traten mit Partnerwahl nach Ähnlichkeit in {mt} von {N} Startwerten auf, aber auch in {m0} von {N} Kontroll-Startwerten; dass sie über die Geografie hinausgehen, ist also nicht gezeigt. Die Folgeprüfung zum Sekundärkontakt stoppte am Integritätstor: {bp} von {bt} Läufen bestanden."},
 t6_k: {en: "Stop 6 · Four regions: marsh delta (AR-E)", de: "Station 6 · Vier Gebiete: Marschdelta (AR-E)"},
 t6_t: {en: "A fourth region is in progress", de: "Ein viertes Gebiet ist in Arbeit"},
 t6_b: {en: "The marsh delta adds a fourth region, so region pairs lie one, two or three steps apart. The build check E0 passed: with the new layout switched off, {ip} of {ie} runs were byte-identical to the old world; with it switched on, both species were alive at day {day} in {a} of {n} smoke runs. E1 and E2 are still running, so there are no results yet.", de: "Das Marschdelta fügt ein viertes Gebiet hinzu, sodass Gebietspaare einen, zwei oder drei Schritte auseinanderliegen. Die Bauprüfung E0 bestand: Mit ausgeschaltetem neuem Aufbau waren {ip} von {ie} Läufen Byte für Byte gleich wie in der alten Welt; mit eingeschaltetem Aufbau lebten in {a} von {n} Probeläufen an Tag {day} beide Arten. E1 und E2 laufen noch, darum gibt es noch keine Ergebnisse."},
 t7_k: {en: "Stop 7 · Live close-up & lab", de: "Station 7 · Live-Nahaufnahme & Labor"},
 t7_t: {en: "Watch it live, then dig into the data", de: "Live zuschauen, dann in die Daten eintauchen"},
 t7_b: {en: "The close-up runs a small world live in your browser. Its pre-registered experiment N9 ({sd} seeds per arm, {days} model days) did not show that predators evolve a rest after a meal. The data lab lists {b} batches, and the research notebook tells the story in {e} entries.", de: "Die Nahaufnahme lässt eine kleine Welt live in deinem Browser laufen. Ihr vorregistriertes Experiment N9 ({sd} Startwerte pro Arm, {days} Modelltage) zeigte nicht, dass Räuber eine Ruhe nach der Mahlzeit entwickeln. Das Datenlabor führt {b} Reihen auf, und das Forschungsnotizbuch erzählt die Geschichte in {e} Einträgen."},
 t7_lab: {en: "Open data lab →", de: "Datenlabor öffnen →"},
 t7_nb: {en: "Open notebook →", de: "Notizbuch öffnen →"}
};

var lang = "en";
function t(k, vars) {
  var e = S[k]; if (!e) return "[" + k + "]";
  var s = lang === "de-CH" ? e.de : e.en;
  if (vars) Object.keys(vars).forEach(function (n) { s = s.split("{" + n + "}").join(vars[n]); });
  return s;
}

// ---------- number formatting ----------
var MINUS = "\u2212";
function groupInt(s) {
  if (lang !== "de-CH" || s.length < 4) return s;
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, "\u2019");
}
function fmt(v, dec) {
  if (v == null || typeof v !== "number" || !isFinite(v)) return "–";
  var neg = v < 0; var a = Math.abs(v);
  var s = dec == null ? String(a) : a.toFixed(dec);
  var parts = s.split(".");
  var out = groupInt(parts[0]) + (parts.length > 1 ? (lang === "de-CH" ? "," : ".") + parts[1] : "");
  return (neg ? MINUS : "") + out;
}
// source table: integers as-is; otherwise at most 4 decimals (trailing zeros kept only if present in the value)
function srcDec(v) {
  if (Number.isInteger(v)) return 0;
  var s = String(Math.abs(v));
  if (s.indexOf("e") >= 0) return 4;
  var d = s.split(".")[1] || "";
  return Math.max(1, Math.min(4, d.length));
}
function fmtSigned(v, dec) { return (v > 0 ? "+" : "") + fmt(v, dec); }

// ---------- data ----------
var D = null;
function F(id) { var f = D.facts[id]; if (!f) throw new Error("missing fact " + id); return f.value; }
function srcOf(ids) {
  var seen = [], out = [];
  ids.forEach(function (id) { var s = D.facts[id].source; if (seen.indexOf(s) < 0) { seen.push(s); out.push(shortSrc(s)); } });
  return out.join(" · ");
}
function shortSrc(p) {
  return p.replace("/home/box/playbot/projects/2026-12-12-wildwechsel/", "").replace("/home/box/playbot/projects/", "../").replace("/home/box/playbot/wildwechsel/", "");
}
function moduleById(id) { for (var i = 0; i < D.modules.length; i++) if (D.modules[i].id === id) return D.modules[i]; return null; }

function kpisFor(m) {
  var d = F("near.days");
  switch (m.id) {
    case "zeitmaschine": return [
      [t("k_zeit_A42"), fmtSigned(F("zeit.s42.A"), 4)], [t("k_zeit_A21"), fmtSigned(F("zeit.s21.A"), 4)],
      [t("k_zeit_shift"), fmt(F("zeit.shift_S"))],
      [t("k_zeit_c1b"), t("ofN", {a: fmt(F("zeitreg.c1b_r1_pos")), b: fmt(F("zeitreg.c1b_worlds"))})]];
    case "selektion": return [
      [t("k_sel_runs"), fmt(F("sel.n_runs_total"))],
      [t("k_sel_S"), t("ofN", {a: fmt(F("sel.g17_2_q090.S")), b: fmt(F("sel.g17_2_q090.n"))})],
      [t("k_sel_gap"), fmtSigned(F("sel.g17_2_q090.mean_diff"), 4)],
      [t("k_sel_F"), fmt(F("sel.g17_2_q090.F"), 3)]];
    case "mosaik": return [
      [t("k_mos_det"), t("ofN", {a: fmt(F("mos.E3.det")), b: fmt(F("mos.E3.n"))})],
      [t("k_mos_det0"), t("ofN", {a: fmt(F("mos.E0.det")), b: fmt(F("mos.E0.n"))})],
      [t("k_mos_dT"), fmt(F("mos.E3.median_dT"), 3)],
      [t("k_mos_logs"), fmt(F("mos.n_log_files"))]];
    case "beinahe-arten": return [
      [t("k_near_total"), fmt(F("near.total"))],
      [t("k_near_surv", {d: fmt(d)}), fmt(F("near.end.survived_2000"))],
      [t("k_near_h1"), fmt(F("near.H1_MT")) + " / " + fmt(F("near.H1_M0")),],
      [t("k_near_N"), fmt(F("near.N"))]];
    case "marschdelta": return [
      [t("k_marsch_ident"), t("ofN", {a: fmt(F("e0.identity.passed_runs")), b: fmt(F("e0.identity.expected_runs"))})],
      [t("k_marsch_alive", {d: fmt(F("e0.smoke.target_day"))}), t("ofN", {a: fmt(F("e0.smoke.alive_seeds")), b: fmt(F("e0.smoke.n_seeds"))})]];
    case "nahaufnahme": return [
      [t("k_nah_seeds"), fmt(F("nah.seeds"))], [t("k_nah_days"), fmt(F("nah.days"))],
      [t("k_nah_c1"), t("ofN", {a: fmt(F("nah.c1_met")), b: fmt(F("nah.seeds"))})],
      [t("k_nah_p"), fmt(F("nah.c2_p"), 4)]];
    case "labor": return [
      [t("k_lab_batches"), fmt(F("labor.batches"))],
      [t("k_lab_runs"), fmt(F("labor.runs_done")) + " / " + fmt(F("labor.runs_total"))],
      [t("k_lab_series"), fmt(F("labor.series"))]];
    case "notebook": return [
      [t("k_nb_entries"), fmt(F("nb.entries_total"))],
      [t("k_nb_range"), fmt(F("nb.first_entry")) + "–" + fmt(F("nb.last_entry"))]];
  }
  return [];
}
var TITLE_KEY = {"zeitmaschine": "m_zeitmaschine_t", "selektion": "m_selektion_t", "mosaik": "m_mosaik_t", "beinahe-arten": "m_beinahe_t", "marschdelta": "m_marschdelta_t", "nahaufnahme": "m_nahaufnahme_t", "labor": "m_labor_t", "notebook": "m_notebook_t"};
var Q_KEY = {"zeitmaschine": "m_zeitmaschine_q", "selektion": "m_selektion_q", "mosaik": "m_mosaik_q", "beinahe-arten": "m_beinahe_q", "marschdelta": "m_marschdelta_q", "nahaufnahme": "m_nahaufnahme_q", "labor": "m_labor_q", "notebook": "m_notebook_q"};
var ORDER = ["zeitmaschine", "selektion", "mosaik", "beinahe-arten", "marschdelta", "nahaufnahme", "labor", "notebook"];

var GATE_KEY = {guard: "gateGuard"};
function gateLabel(v) {
  if (v === "PASS") return [t("vPASS"), "PASS"];
  if (v === "FAIL") return [t("vFAIL"), "FAIL"];
  if (v === true) return [t("vTrue"), "PASS"];
  return [String(v), "other"];
}

function renderCards() {
  var arc = $("arc"); arc.textContent = "";
  var cards = $("cards"); cards.textContent = "";
  ORDER.forEach(function (id) {
    var m = moduleById(id); if (!m) return;
    var prog = m.status !== "live";
    var node = el("span", "node" + (prog ? " is-progress" : ""));
    if (/^(AR-|N9$)/.test(m.arc)) node.appendChild(el("b", null, m.arc));
    node.appendChild(document.createTextNode(t(TITLE_KEY[id])));
    arc.appendChild(node);

    var c = el("article", "card" + (prog ? " is-progress" : ""));
    c.setAttribute("data-module", id); c.setAttribute("data-status", m.status);
    var top = el("div", "card-top");
    top.appendChild(el("span", "arc-tag", /^(AR-|N9$)/.test(m.arc) ? m.arc : " "));
    top.appendChild(el("span", "badge" + (prog ? " wait" : ""), prog ? t("stProgress") : t("stLive")));
    c.appendChild(top);
    c.appendChild(el("h3", null, t(TITLE_KEY[id])));
    c.appendChild(el("p", "q", t(Q_KEY[id])));
    var ul = el("ul", "kpis");
    kpisFor(m).forEach(function (k) { var li = el("li"); li.appendChild(el("span", null, k[0])); li.appendChild(el("span", null, k[1])); ul.appendChild(li); });
    c.appendChild(ul);
    if (m.gates) {
      var g = el("div", "gates"); g.setAttribute("aria-label", t("gatesLbl"));
      Object.keys(m.gates).forEach(function (k) {
        var gl = gateLabel(m.gates[k]); var s = el("span", "gate");
        s.appendChild(document.createTextNode((GATE_KEY[k] ? t(GATE_KEY[k]) : k) + ": ")); s.appendChild(el("b", gl[1], gl[0])); g.appendChild(s);
      });
      c.appendChild(g);
    }
    c.appendChild(el("p", "src", t("sourceLbl") + ": " + srcOf(m.facts)));
    var links = el("div", "card-links");
    if (m.href) {
      var a = el("a", "lnk-module", id === "notebook" ? t("openNb") : t("openModule")); a.href = m.href; links.appendChild(a);
    } else {
      c.appendChild(el("p", "pending", t("pendingLink")));
    }
    if (m.report_href) { var r = el("a", "lnk-report", t("openReport")); r.href = m.report_href; links.appendChild(r); }
    (m.notebook || []).forEach(function (n) { var e = el("a", "lnk-entry", t("entryN", {n: fmt(n.entry)})); e.href = n.href; links.appendChild(e); });
    c.appendChild(links);
    cards.appendChild(c);
  });
}

// ---------- lens ----------
var lensSel = "all";
var LENS = ["drift", "sieve", "mosaic", "timeshift"];
function bar(label, value, max, text, cls) {
  var row = el("div", "bar-row");
  var lab = el("div", "bar-lab"); lab.appendChild(el("span", null, label)); lab.appendChild(el("span", null, text)); row.appendChild(lab);
  var b = el("div", "bar"); var i = el("i", cls || "");
  var pct = max > 0 ? Math.max(0, Math.min(100, Math.abs(value) / max * 100)) : 0;
  i.style.width = pct.toFixed(1) + "%"; if (value < 0) i.classList.add("neg");
  b.appendChild(i); row.appendChild(b); return row;
}
function lensCard(kind, compare) {
  var L = D.lens[kind];
  var c = el("article", "lens-card" + (!compare && lensSel === kind ? " sel" : "")); c.setAttribute("data-lens", kind);
  c.appendChild(el("h3", null, t("lens_" + kind)));
  c.appendChild(el("p", null, t("lens_" + kind + "_q")));
  var v = el("p", "verdict " + (kind === "sieve" || kind === "mosaic" ? "yes" : "no"), t("lens_" + kind + "_v")); c.appendChild(v);
  var bars = el("div", "bars");
  var txt;
  if (kind === "drift") {
    bars.appendChild(bar(t("barOpen"), F("drift.pass_open"), F("drift.cmp_open"), t("ofN", {a: fmt(F("drift.pass_open")), b: fmt(F("drift.cmp_open"))}) + " " + t("barPassed")));
    bars.appendChild(bar(t("barThrot"), F("drift.pass_throttled"), F("drift.cmp_throttled"), t("ofN", {a: fmt(F("drift.pass_throttled")), b: fmt(F("drift.cmp_throttled"))}) + " " + t("barPassed"), "alt"));
    bars.appendChild(el("p", "src", t("barBestF", {f: fmt(F("drift.bestF_open"), 2), c: fmt(F("drift.crit_open"), 2)}) + " · " + t("barBestF", {f: fmt(F("drift.bestF_throttled"), 2), c: fmt(F("drift.crit_throttled"), 2)})));
    txt = t("lens_drift_t", {runs: fmt(F("drift.runs")), c: fmt(F("drift.comparisons")), po: fmt(F("drift.pass_open")), co: fmt(F("drift.cmp_open")), pt: fmt(F("drift.pass_throttled")), ct: fmt(F("drift.cmp_throttled"))});
  } else if (kind === "sieve") {
    var mx = Math.max(Math.abs(F("sel.g17_2_q090.mean_diff")), Math.abs(F("sel.g17_1.p050.x1.mean_diff")), Math.abs(F("sel.g17_1.p050.q090.mean_diff")));
    bars.appendChild(bar(t("barRetest"), F("sel.g17_2_q090.mean_diff"), mx, fmtSigned(F("sel.g17_2_q090.mean_diff"), 3)));
    bars.appendChild(bar(t("barLadderX1"), F("sel.g17_1.p050.x1.mean_diff"), mx, fmtSigned(F("sel.g17_1.p050.x1.mean_diff"), 3), "alt"));
    bars.appendChild(bar(t("barLadderQ"), F("sel.g17_1.p050.q090.mean_diff"), mx, fmtSigned(F("sel.g17_1.p050.q090.mean_diff"), 3), "alt"));
    bars.appendChild(el("p", "src", t("barGap")));
    txt = t("lens_sieve_t", {S: fmt(F("sel.g17_2_q090.S")), n: fmt(F("sel.g17_2_q090.n")), gap: fmtSigned(F("sel.g17_2_q090.mean_diff"), 4), F: fmt(F("sel.g17_2_q090.F"), 3), Fc: fmt(F("sel.g17_2_q090.Fcrit"), 3)});
  } else if (kind === "mosaic") {
    bars.appendChild(bar(t("barE3"), F("mos.E3.det"), F("mos.E3.n"), t("ofN", {a: fmt(F("mos.E3.det")), b: fmt(F("mos.E3.n"))})));
    bars.appendChild(bar(t("barF3"), F("mos.F3.det"), F("mos.F3.n"), t("ofN", {a: fmt(F("mos.F3.det")), b: fmt(F("mos.F3.n"))}), "alt"));
    bars.appendChild(bar(t("barE0"), F("mos.E0.det"), F("mos.E0.n"), t("ofN", {a: fmt(F("mos.E0.det")), b: fmt(F("mos.E0.n"))}), "alt"));
    bars.appendChild(el("p", "src", t("barAdapted")));
    txt = t("lens_mosaic_t", {d: fmt(F("mos.E3.det")), n: fmt(F("mos.E3.n")), d0: fmt(F("mos.E0.det")), n0: fmt(F("mos.E0.n")), dT: fmt(F("mos.E3.median_dT"), 3)});
  } else {
    var ma = Math.max(F("zeit.s42.mean_future"), F("zeit.s42.mean_past"));
    bars.appendChild(bar(t("barFuture"), F("zeit.s42.mean_future"), ma, fmt(F("zeit.s42.mean_future"), 4)));
    bars.appendChild(bar(t("barPast"), F("zeit.s42.mean_past"), ma, fmt(F("zeit.s42.mean_past"), 4), "alt"));
    bars.appendChild(el("p", "src", t("barA") + ": " + fmtSigned(F("zeit.s42.A"), 4)));
    txt = t("lens_timeshift_t", {a42: fmtSigned(F("zeit.s42.A"), 4), a21: fmtSigned(F("zeit.s21.A"), 4), p: fmt(F("zeitreg.c1b_r1_pos")), w: fmt(F("zeitreg.c1b_worlds")), need: fmt(F("zeitreg.c1b_need"))});
  }
  c.appendChild(bars);
  c.appendChild(el("p", null, txt));
  c.appendChild(el("p", "src", t("sourceLbl") + ": " + srcOf(L.facts)));
  var a = el("a", "lnk-lens", t("lensOpen")); a.href = L.href; c.appendChild(a);
  return c;
}
function renderLens() {
  var tabs = $("lens-tabs"); tabs.textContent = "";
  ["all"].concat(LENS).forEach(function (k) {
    var b = el("button", null, k === "all" ? t("lensAll") : t("lens_" + k)); b.type = "button";
    b.setAttribute("data-lens", k); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", lensSel === k ? "true" : "false");
    b.addEventListener("click", function () { lensSel = k; renderLens(); });
    tabs.appendChild(b);
  });
  var grid = $("lens-grid"); grid.textContent = "";
  var compare = lensSel === "all";
  grid.className = "lens-grid" + (compare ? " compare" : "");
  grid.setAttribute("data-lens", lensSel);
  (compare ? LENS : [lensSel]).forEach(function (k) { grid.appendChild(lensCard(k, compare)); });
}

// ---------- guided tour ----------
var tour = {open: false, idx: 0, done: false, auto: false, timer: null, lastFocus: null};
var NSTOPS = 7;
function stopVars(i) {
  switch (i) {
    case 1: return {runs: fmt(F("drift.runs")), c: fmt(F("drift.comparisons")), d: fmt(F("drift.days"))};
    case 2: return {n1: fmt(F("sel.n_runs_g17_1")), n2: fmt(F("sel.n_runs_g17_2")), S: fmt(F("sel.g17_2_q090.S")), n: fmt(F("sel.g17_2_q090.n")), gap: fmtSigned(F("sel.g17_2_q090.mean_diff"), 4)};
    case 3: return {a42: fmtSigned(F("zeit.s42.A"), 4), a21: fmtSigned(F("zeit.s21.A"), 4), p: fmt(F("zeitreg.c1b_r1_pos")), w: fmt(F("zeitreg.c1b_worlds"))};
    case 4: return {d: fmt(F("mos.E3.det")), n: fmt(F("mos.E3.n")), d0: fmt(F("mos.E0.det")), n0: fmt(F("mos.E0.n")), dT: fmt(F("mos.E3.median_dT"), 3)};
    case 5: return {total: fmt(F("near.total")), mt: fmt(F("near.H1_MT")), m0: fmt(F("near.H1_M0")), N: fmt(F("near.N")), bp: fmt(F("b4.runs_passed")), bt: fmt(F("b4.runs_total"))};
    case 6: return {ip: fmt(F("e0.identity.passed_runs")), ie: fmt(F("e0.identity.expected_runs")), day: fmt(F("e0.smoke.target_day")), a: fmt(F("e0.smoke.alive_seeds")), n: fmt(F("e0.smoke.n_seeds"))};
    case 7: return {sd: fmt(F("nah.seeds")), days: fmt(F("nah.days")), b: fmt(F("labor.batches")), e: fmt(F("nb.entries_total"))};
  }
  return {};
}
function stopFacts(i) {
  var st = D.tour.stops[i - 1];
  var out = [];
  st.facts.forEach(function (id) {
    var v = F(id);
    var dec = Number.isInteger(v) ? 0 : (Math.abs(v) < 0.1 ? 4 : 3);
    out.push([id, fmt(v, dec)]);
  });
  return out;
}
var FACT_LABEL = {
  "drift.runs": {en: "Runs", de: "Läufe"}, "drift.comparisons": {en: "Comparisons", de: "Vergleiche"},
  "drift.pass_open": {en: "Passed, open corridors", de: "Bestanden, offene Korridore"}, "drift.cmp_open": {en: "Comparisons, open corridors", de: "Vergleiche, offene Korridore"},
  "drift.pass_throttled": {en: "Passed, throttled corridors", de: "Bestanden, gedrosselte Korridore"}, "drift.cmp_throttled": {en: "Comparisons, throttled corridors", de: "Vergleiche, gedrosselte Korridore"},
  "sel.n_runs_total": {en: "Runs shown in AR-A", de: "In AR-A gezeigte Läufe"},
  "sel.g17_2_q090.S": {en: "Retest: testable runs", de: "Nachtest: auswertbare Läufe"}, "sel.g17_2_q090.n": {en: "Retest: runs", de: "Nachtest: Läufe"},
  "sel.g17_2_q090.mean_diff": {en: "Mean armour gap", de: "Mittlerer Panzer-Abstand"},
  "zeit.s42.A": {en: "A, world s42", de: "A, Welt s42"}, "zeit.s21.A": {en: "A, world s21", de: "A, Welt s21"},
  "zeitreg.c1b_r1_pos": {en: "Mountain worlds with A > 0", de: "Gebirgs-Welten mit A > 0"}, "zeitreg.c1b_worlds": {en: "Worlds checked", de: "Geprüfte Welten"},
  "mos.E3.det": {en: "Adapted seeds, evolving plants", de: "Angepasste Startwerte, sich entwickelnde Pflanzen"}, "mos.E3.n": {en: "Seeds, evolving plants", de: "Startwerte, sich entwickelnde Pflanzen"},
  "mos.E0.det": {en: "Adapted seeds, no gate", de: "Angepasste Startwerte, ohne Tor"}, "mos.E0.n": {en: "Seeds, no gate", de: "Startwerte, ohne Tor"},
  "mos.E3.median_dT": {en: "Median prey gap ΔT", de: "Median des Beute-Abstands ΔT"},
  "near.total": {en: "Lineages", de: "Linien"}, "near.H1_MT": {en: "Persistent groups, mate choice", de: "Beständige Gruppen, Partnerwahl"},
  "near.H1_M0": {en: "Persistent groups, control", de: "Beständige Gruppen, Kontrolle"}, "near.N": {en: "Seeds per arm", de: "Startwerte pro Arm"},
  "b4.runs_passed": {en: "Secondary contact: runs passed", de: "Sekundärkontakt: bestandene Läufe"}, "b4.runs_total": {en: "Secondary contact: runs", de: "Sekundärkontakt: Läufe"},
  "e0.identity.passed_runs": {en: "E0 identity: identical runs", de: "E0-Identität: gleiche Läufe"}, "e0.identity.expected_runs": {en: "E0 identity: runs", de: "E0-Identität: Läufe"},
  "e0.smoke.alive_seeds": {en: "E0 smoke: both alive", de: "E0-Probelauf: beide am Leben"}, "e0.smoke.n_seeds": {en: "E0 smoke: runs", de: "E0-Probelauf: Läufe"},
  "nah.seeds": {en: "Seeds per arm (N9)", de: "Startwerte pro Arm (N9)"}, "nah.days": {en: "Model days (N9)", de: "Modelltage (N9)"},
  "labor.batches": {en: "Lab batches", de: "Reihen im Labor"}, "nb.entries_total": {en: "Notebook entries", de: "Einträge im Notizbuch"}
};
// de-CH: fact ids are English identifiers, so show a German description built from the id parts
var ID_DE = {nb: "Notizbuch", drift: "Drift", sel: "Selektion", mos: "Mosaik", near: "Beinahe-Arten", b4: "Sekundärkontakt", zeit: "Zeitmaschine",
  zeitreg: "Zeitmaschine, Gebiete", e0: "Marschdelta E0", labor: "Datenlabor", nah: "Nahaufnahme", seeds: "Startwerte", runs: "Läufe", total: "gesamt",
  entries: "Einträge", first: "erster", last: "letzter", entry: "Eintrag", setting: "Einstellung", per: "pro", comparisons: "Vergleiche", pass: "bestanden",
  open: "offen", throttled: "gedrosselt", bestF: "grösstes F", crit: "Schwelle", days: "Tage", from: "von", to: "bis", n: "Anzahl", S: "S",
  F: "F-Wert", Fcrit: "kritischer F-Wert", F_M0: "F des neutralen Markers", mean: "Mittel", diff: "Abstand", sd: "Standardabweichung", r1: "r1", r3: "r3",
  dose: "Dosis", p095: "p = 0,95", p090: "p = 0,90", p080: "p = 0,80", p050: "p = 0,50", x1: "x1", q090: "q090", P_detect: "Erkennungsrate", S_r: "S_r", day: "Tag",
  window: "Fenster", log: "Protokoll", files: "Dateien", last_day: "letzter Tag", D0: "Start-Abwehr D", valid: "gültig", det: "erkannt", median: "Median",
  dT: "ΔT", dD: "ΔD", cross: "Wechsel", Dshift: "Verschiebung D", cat: "Kategorie", end: "Ende", survived: "überlebt", "2000": "2000", merged: "verschmolzen",
  vanished: "verschwunden", h1h2: "H1+H2", survivor: "Überlebende", h2: "H2", isolated: "isoliert", h1: "H1", persistent: "beständig", mt: "M_T", other: "andere",
  control: "Kontrolle", m0: "M0", M_T: "M_T", M0: "M0", H1: "H1", MT: "M_T", need: "nötig", p: "p", H2: "H2", H3: "H3", med: "Median", H4: "H4", longest: "längste",
  lifetime: "Lebensdauer", passed: "bestanden", issues: "Probleme", shift: "Verschiebung", A: "A", future: "Zukunft", past: "Vergangenheit", trials: "Versuche",
  s42: "s42", s21: "s21", perm: "Permutationen", worlds: "Welten", positive: "positiv", A_positive: "A > 0", c1b: "C1b", pos: "über null", below: "darunter",
  identity: "Identität", expected: "erwartet", smoke: "Probelauf", target: "Ziel", min: "mindestens", alive: "am Leben", timing: "Laufzeit", s: "s",
  e1: "E1", est: "geschätzt", cpu: "CPU", h: "h", e2: "E2", batches: "Reihen", public: "öffentlich", done: "fertig", state: "Zustand", alldone: "fertig",
  anadone: "ausgewertet", failed: "fehlgeschlagen", legacy: "alt", waiting: "wartend", series: "Serien", run: "Lauf", "100d": "100 Tage", g17: "G17", c1: "Kriterium 1", met: "erfüllt", c2: "Kriterium 2",
  bar: "Hürde", checked: "geprüft", N: "N"};
function factLabelDe(id) {
  if (FACT_LABEL[id]) return FACT_LABEL[id].de;
  var parts = id.split(/[._]/), out = [];
  for (var i = 0; i < parts.length; i++) {
    var two = parts[i] + "_" + parts[i + 1];
    if (i + 1 < parts.length && ID_DE[two]) { out.push(ID_DE[two]); i++; }
    else out.push(ID_DE[parts[i]] || parts[i]);
  }
  return out.join(" · ");
}
function factLabel(id) { var e = FACT_LABEL[id]; return e ? (lang === "de-CH" ? e.de : e.en) : id; }

function renderTourList() {
  var ol = $("tourlist"); ol.textContent = "";
  for (var i = 1; i <= NSTOPS; i++) {
    (function (i) {
      var li = el("li");
      var b = el("button", null, t("t" + i + "_k")); b.type = "button"; b.setAttribute("data-stop", String(i));
      b.addEventListener("click", function () { openTour(i); });
      li.appendChild(b);
      li.appendChild(el("span", "tl-sub", t("t" + i + "_t")));
      ol.appendChild(li);
    })(i);
  }
}

function renderTour() {
  var box = $("tour");
  var i = tour.idx;
  var steps = $("tour-steps"); steps.textContent = "";
  for (var k = 1; k <= NSTOPS; k++) {
    (function (k) {
      var li = el("li"); var b = el("button", null, String(k)); b.type = "button";
      b.setAttribute("aria-label", t("tourStepLbl", {i: fmt(k)}));
      if (!tour.done && k === i) b.setAttribute("aria-current", "step");
      if (tour.done || k < i) b.className = "done";
      b.addEventListener("click", function () { tour.done = false; goStop(k); });
      li.appendChild(b); steps.appendChild(li);
    })(k);
  }
  var prog = tour.done ? NSTOPS : i;
  $("tour-fill").style.width = (prog / NSTOPS * 100).toFixed(2) + "%";
  $("tour-progress").setAttribute("aria-valuenow", String(prog));
  $("tour-progress").setAttribute("aria-label", t("tourProgressLbl"));
  box.setAttribute("data-stop", tour.done ? "done" : String(i));
  box.setAttribute("data-progress", String(prog));
  var facts = $("tour-facts"); facts.textContent = "";
  var text = $("tour-text"); text.textContent = "";
  var openWrap = $("tour-open-wrap"); var open = $("tour-open");
  var extra = $("tour-extra"); if (extra) extra.remove();
  if (tour.done) {
    $("tour-count").textContent = t("tourDoneKicker");
    $("tour-kicker").textContent = t("tourCount", {i: fmt(NSTOPS), n: fmt(NSTOPS)});
    $("tour-title").textContent = t("tourDoneTitle");
    text.appendChild(el("p", null, t("tourDoneBody")));
    $("tour-src").textContent = "";
    openWrap.hidden = true;
  } else {
    var st = D.tour.stops[i - 1];
    $("tour-count").textContent = t("tourCount", {i: fmt(i), n: fmt(NSTOPS)});
    $("tour-kicker").textContent = t("t" + i + "_k");
    $("tour-title").textContent = t("t" + i + "_t");
    text.appendChild(el("p", null, t("t" + i + "_b", stopVars(i))));
    stopFacts(i).forEach(function (f) { var li = el("li"); li.setAttribute("data-fact", f[0]); li.appendChild(el("span", null, factLabel(f[0]))); li.appendChild(el("span", null, f[1])); facts.appendChild(li); });
    $("tour-src").textContent = t("tourSources", {s: srcOf(st.facts)});
    if (st.href) {
      openWrap.hidden = false; open.href = st.href;
      open.textContent = st.module === "notebook" ? t("tourOpenNb") : t("tourOpenModule");
    } else {
      openWrap.hidden = false; open.removeAttribute("href"); open.textContent = t("tourNoLink");
      open.classList.add("pending");
    }
    if (st.href) open.classList.remove("pending");
    if (i === 7) {
      var ex = el("p", "tour-open"); ex.id = "tour-extra";
      var a1 = el("a", "btn-link", t("t7_lab")); a1.href = "../labor/"; ex.appendChild(a1);
      ex.appendChild(document.createTextNode(" "));
      var a2 = el("a", "btn-link", t("t7_nb")); a2.href = "../"; ex.appendChild(a2);
      openWrap.parentNode.insertBefore(ex, openWrap.nextSibling);
    }
  }
  $("tour-prev").disabled = !tour.done && i === 1;
  $("tour-prev").textContent = t("tourPrev");
  $("tour-next").textContent = tour.done ? t("tourClose") : (i === NSTOPS ? t("tourFinish") : t("tourNext"));
  $("tour-close").setAttribute("aria-label", t("tourClose"));
  $("tour-auto").textContent = t("tourAuto");
  $("tour-auto").setAttribute("aria-pressed", tour.auto ? "true" : "false");
  $("tour-keys").textContent = t("tourKeys");
}
function scheduleAuto() {
  if (tour.timer) { clearTimeout(tour.timer); tour.timer = null; }
  if (tour.open && tour.auto && !tour.done) {
    tour.timer = setTimeout(function () { nextStop(); }, (D.tour.seconds_per_stop || 25) * 1000);
  }
}
function goStop(k) {
  tour.idx = Math.max(1, Math.min(NSTOPS, k));
  renderTour();
  scheduleAuto();
  try { $("tour-body").focus({preventScroll: true}); } catch (e) {}
}
function nextStop() {
  if (tour.done) { closeTour(); return; }
  if (tour.idx >= NSTOPS) { tour.done = true; renderTour(); scheduleAuto(); return; }
  goStop(tour.idx + 1);
}
function prevStop() {
  if (tour.done) { tour.done = false; goStop(NSTOPS); return; }
  if (tour.idx > 1) goStop(tour.idx - 1);
}
function openTour(k) {
  tour.lastFocus = document.activeElement;
  tour.open = true; tour.done = false;
  $("tour").hidden = false; document.body.classList.add("tour-open");
  goStop(k || 1);
}
function closeTour() {
  tour.open = false; tour.auto = false;
  if (tour.timer) { clearTimeout(tour.timer); tour.timer = null; }
  $("tour").hidden = true; document.body.classList.remove("tour-open");
  $("btn-tour").textContent = tour.done || tour.idx > 1 ? t("restartTour") : t("startTour");
  try { (tour.lastFocus && tour.lastFocus.focus ? tour.lastFocus : $("btn-tour")).focus({preventScroll: true}); } catch (e) {}
}

// ---------- sources table ----------
function renderSources() {
  var ids = Object.keys(D.facts);
  $("src-sum").textContent = t("srcSum", {n: fmt(ids.length)});
  var tb = $("srctable"); tb.textContent = "";
  var hr = el("tr"); [t("thFact"), t("thValue"), t("thSource")].forEach(function (h) { hr.appendChild(el("th", null, h)); });
  var thead = el("thead"); thead.appendChild(hr); tb.appendChild(thead);
  var body = el("tbody");
  ids.forEach(function (id) {
    var f = D.facts[id]; var tr = el("tr"); tr.setAttribute("data-fact", id);
    tr.appendChild(el("td", null, lang === "de-CH" ? factLabelDe(id) : id));
    tr.appendChild(el("td", "num", fmt(f.value, srcDec(f.value))));
    tr.appendChild(el("td", null, shortSrc(f.source) + " · " + t("method_" + f.method.replace("-", "_"))));
    body.appendChild(tr);
  });
  tb.appendChild(body);
}

// ---------- static text ----------
function renderStatic() {
  root.setAttribute("lang", lang); root.setAttribute("data-lang", lang);
  document.title = t("docTitle");
  $("h-title").textContent = t("title"); $("h-sub").textContent = t("sub");
  $("lnk-nb").textContent = t("crumbNb"); $("lnk-nb2").textContent = t("crumbNb");
  $("lnk-lab").textContent = t("crumbLab"); $("lnk-nah").textContent = t("crumbNah"); $("lnk-44").textContent = t("crumb44");
  $("langtoggle").setAttribute("aria-label", t("langLabel"));
  Array.prototype.forEach.call($("langtoggle").querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-set") === lang ? "true" : "false"); });
  $("hero-h").textContent = t("heroH"); $("hero-p").textContent = t("heroP");
  $("btn-tour").textContent = t("startTour"); $("tour-hint").textContent = t("tourHint");
  $("map-h").textContent = t("mapH"); $("map-sub").textContent = t("mapSub");
  $("lens-h").textContent = t("lensH"); $("lens-sub").textContent = t("lensSub"); $("lens-note").textContent = t("lensNote");
  $("tourlist-h").textContent = t("tourlistH"); $("tourlist-sub").textContent = t("tourlistSub");
  $("src-h").textContent = t("srcH"); $("foot-note").textContent = t("footNote");
}
function renderAll() {
  renderStatic();
  if (!D) return;
  renderCards(); renderLens(); renderTourList(); renderSources();
  if (tour.open) renderTour();
}
function setLang(l) {
  lang = l === "de-CH" ? "de-CH" : "en";
  try { localStorage.setItem(KEY, lang); } catch (e) {}
  renderAll();
}

function initLang() {
  var l = null;
  try { l = localStorage.getItem(KEY); } catch (e) {}
  if (l !== "en" && l !== "de-CH") l = /^de/i.test(navigator.language || "") ? "de-CH" : "en";
  lang = l;
}

function bind() {
  Array.prototype.forEach.call($("langtoggle").querySelectorAll("button"), function (b) {
    b.addEventListener("click", function () { setLang(b.getAttribute("data-set")); });
  });
  $("btn-tour").addEventListener("click", function () { openTour(1); });
  $("tour-next").addEventListener("click", nextStop);
  $("tour-prev").addEventListener("click", prevStop);
  $("tour-close").addEventListener("click", closeTour);
  $("tour-auto").addEventListener("click", function () { tour.auto = !tour.auto; renderTour(); scheduleAuto(); });
  $("tour").addEventListener("click", function (e) { if (e.target === $("tour")) closeTour(); });
  document.addEventListener("keydown", function (e) {
    if (!tour.open) return;
    if (e.key === "Escape") { e.preventDefault(); closeTour(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); nextStop(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); prevStop(); }
    else if (e.key === "Tab") {
      var f = Array.prototype.filter.call($("tour").querySelectorAll("button, a[href]"), function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
}

initLang();
bind();
renderStatic();
fetch("data/atlas-data.json", {cache: "no-cache"}).then(function (r) {
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}).then(function (d) {
  D = d; NSTOPS = d.tour.stops.length;
  $("tour-progress").setAttribute("aria-valuemax", String(NSTOPS));
  renderAll();
  root.setAttribute("data-ready", "1");
  window.__atlas = {data: d, strings: S, tour: tour};
}).catch(function (e) {
  var p = el("p", "banner", t("loadErr")); $("main").insertBefore(p, $("main").firstChild);
  root.setAttribute("data-ready", "error");
  throw e;
});
})();
