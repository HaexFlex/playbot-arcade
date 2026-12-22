// Bilingual dictionary: English & Swiss Standard German (de-CH, strictly ss, never Eszett)
export const LANG_KEY = "playbot-lang";

export const LINEAGE_META = [
  { id: "market_republic", color: "#e6a938", light: "#f6ca6e", dark: "#9e6f19" },
  { id: "feudal_monarchy", color: "#d65a4f", light: "#ee8b81", dark: "#8c322a" },
  { id: "planned_collective", color: "#4b8fe2", light: "#80b4f2", dark: "#295a99" },
  { id: "free_communes", color: "#3cb878", light: "#74d8a3", dark: "#1f7548" },
];

export const STRINGS = {
  en: {
    title: "Inselkronik",
    subtitle: "5,000 Years of Ideologies on One Island",
    badge: "32.68M simulated years · 0 ideology branches",
    tabs: {
      live: "Live Island",
      lab: "Ideology Lab",
      atlas: "Atlas (1,600 runs)",
      sensitivity: "Sensitivity",
      replicator: "Replicator ODE",
      compare: "Compare",
      sculptor: "Sculptor",
    },
    ideologies: {
      market_republic: "Market Republic",
      feudal_monarchy: "Feudal Monarchy",
      planned_collective: "Planned Collective",
      free_communes: "Free Communes",
      custom: "Custom Ideology",
    },
    shortIdeologies: {
      market_republic: "Market",
      feudal_monarchy: "Feudal",
      planned_collective: "Planned",
      free_communes: "Communes",
      custom: "Custom",
    },
    topologies: {
      custom: "Custom Island",
      continent: "Continent",
      twin_islands: "Twin Islands",
      ring_atoll: "Ring Atoll",
      resource_bottleneck: "Resource Bottleneck",
      sym_continent: "Symmetric Test (Null)",
    },
    layers: {
      ideology: "Ideologies",
      wealth: "Wealth",
      unrest: "Unrest",
      resources: "Resources",
    },
    axes: {
      tax: { name: "Tax Rate", lo: "Low tax", hi: "High tax" },
      coll: { name: "Collectivization", lo: "Private", hi: "Collective" },
      cent: { name: "Centralization", lo: "Local", hi: "Central" },
      open: { name: "Openness", lo: "Closed", hi: "Open trade" },
      mil: { name: "Militarism", lo: "Civic", hi: "Martial" },
      trad: { name: "Tradition", lo: "Reform", hi: "Traditional" },
      exp: { name: "Expansionism", lo: "Consolidate", hi: "Expand" },
    },
    epochs: {
      1: "I · Agrarian",
      2: "II · Metallurgy & Empires",
      3: "III · Maritime Trade",
      4: "IV · Innovation Era",
    },
    controls: {
      topology: "Topology",
      seed: "Seed",
      rotation: "Rotation",
      layer: "Map Layer",
      newSeed: "New Seed",
      play: "Play",
      pause: "Pause",
      year: "Year",
      speed: "Speed",
      reset: "Reset",
    },
    scoreboard: {
      title: "Multi-Metric Scoreboard",
      faction: "Lineage",
      area: "Area",
      happy: "Happiness",
      wealth: "Wealth",
      gini: "Gini",
      epoch: "Epoch",
      extinct: "Extinct",
      winner: "Area Leader",
    },
    chronicle: {
      title: "Island Chronicle",
      empty: "No major turning points yet.",
      jumpHint: "Click an event to jump to its year.",
      events: {
        epoch_2: "{name} enters Epoch II (Metallurgy & Empires).",
        epoch_3: "{name} enters Epoch III (Maritime Trade).",
        epoch_4: "{name} enters Epoch IV (Innovation Era).",
        turchin_crisis: "Turchin crisis shakes {name} ({pct}% area).",
        schism: "Schism in {name}: a mutated splinter claims {n} provinces.",
        hegemony: "{name} reaches hegemony ({pct}% of the island).",
        hegemony_collapse: "Hegemony of {name} collapses back to {pct}%.",
        extinction: "{name} vanishes from the island.",
      },
    },
    inspector: {
      title: "Province Inspector",
      hint: "Click or tap any land province on the map to inspect it.",
      province: "Province",
      owner: "Lineage",
      splinter: "Splinter state",
      pop: "Population",
      wealth: "Wealth",
      unrest: "Unrest",
      elev: "Elevation",
      fert: "Fertility",
      ore: "Ore",
      coast: "Coastal",
      yes: "Yes",
      no: "No",
    },
    lab: {
      title: "Ideology Lab",
      desc: "All four classics run on the exact same 7-axis equations with zero special rules. Shape your own 7-axis vector and test it live or across a 16-seed mini-ensemble.",
      replaceSlot: "Replace slot",
      loadPreset: "Load base preset",
      runLive: "Run 5,000y Live",
      runEnsemble: "Run 16-Seed Ensemble",
      running: "Simulating 16 seeds...",
      resultsTitle: "16-Seed Mini-Ensemble (4 Rotations x 4 Seeds)",
      winRate: "Win Rate",
      survival: "Survival",
      meanArea: "Final Area",
      meanHappy: "Happiness",
      meanWealth: "Wealth",
      meanGini: "Gini",
    },
    atlas: {
      title: "Monte-Carlo Atlas (1,600 Runs · 8M Years)",
      desc: "Computed by Rechenknecht on the frozen Phase-3 engine: 400 seeds per topology, balanced across all 4 quadrant rotations (100 per rotation). No single ideology wins every geography.",
      winTitle: "Win Rate (95% Wilson CI) & Mean Final Area",
      seriesTitle: "Mean Area Share Trajectory (0 to 5,000 Years)",
      coexistence: "All 4 Survive",
      firstExt: "1st Extinction (cond.)",
      yearUnit: "y",
      hegCollapse: "Hegemony Collapse",
      schisms: "Schisms / Run",
      chronMed: "Chronicle Median",
    },
    sensitivity: {
      title: "Global Sensitivity (Morris, OAT & Interactions)",
      desc: "Which of the 7 rule axes actually drives success? 1,536 Morris runs + 1,512 OAT runs + 768 two-way interaction runs against neutral 0.5^7 opponents.",
      metric: "Metric",
      metrics: {
        finalArea: "Final Area",
        survival: "Survival",
        happiness: "Happiness",
        gini: "Gini",
      },
      morrisTitle: "Morris Screening: Importance (mu*) vs Non-Linearity / Interaction (sigma)",
      oatTitle: "One-at-a-Time (OAT) Response Curve (+/- 1 SE)",
      interTitle: "2-Way Axis Interactions (4x4 Grid)",
      sigYes: "Significant interaction",
      sigNo: "Mostly additive",
      contrastLabel: "contrast",
    },
    replicator: {
      title: "Mean-Field Replicator ODE vs Spatial Island",
      desc: "Pairwise 2-vs-2 duels give a transitive dominance matrix A where Free Communes beats every rival. A mean-field Replicator ODE therefore collapses to 100% Free Communes — yet the spatial Voronoi island sustains 4-way coexistence and 9 leadership changes.",
      matrixTitle: "Pairwise Duel Dominance Matrix A (160 runs/pair)",
      compareTitle: "ODE Collapse vs Spatial Coexistence (Continent)",
      odeVariant: "ODE Time Scale",
      kappaFast: "Fast (kappa = 1/yr) -> 100% FC",
      kappa5000: "Scaled (kappa = 1/5000)",
      l1Label: "L1 Error at Year 5,000",
      verdict: "Spatial structure + Turchin overextension + anti-hegemon coalitions refute mean-field dominance.",
    },
    audio: {
      on: "Sound on",
      off: "Sound off",
      titleOn: "Sound on: click to mute the chronicle sonification",
      titleOff: "Sound off (muted by default): click to hear the chronicle sonification",
      unavailable: "Sound unavailable in this browser",
    },
    compare: {
      title: "Compare Lab: Counterfactual Split Screen",
      desc: "Two runs of the frozen engine side by side, played back in perfect sync. Change exactly one thing (topology, starting rotation or your own ideology) and watch where the histories diverge.",
      mode: "Mode",
      modes: {
        topology: "Topology Duel",
        rotation: "Quadrant Rotation",
        counterfactual: "Lab Counterfactual",
      },
      scenarioA: "Scenario A",
      scenarioB: "Scenario B",
      rotationShort: "Rotation",
      seedShort: "Seed",
      classics: "4 classics",
      customOn: "Custom ideology on slot",
      cfBanner: "Scenario B replaces slot {slot} ({name}) with your lab ideology:",
      toLab: "Adjust in Lab",
      axesLabel: "Axes",
      diffTitle: "Divergence Timeline: \u0394 Area = B \u2212 A (percentage points)",
      diffDesc: "Each line shows how much more (+) or less (\u2212) area a lineage holds in scenario B than in A. Click or drag to scrub the year.",
      scoreTitle: "Compare Scoreboard",
      scrollHint: "Swipe table sideways for Happiness & Gini \u2192",
      atYear: "At year {y}",
      areaA: "Area A",
      areaB: "Area B",
      delta: "\u0394 (B \u2212 A)",
      happyAB: "Happiness A / B",
      giniAB: "Gini A / B",
      finalTitle: "Final result at year 5,000",
      winnerAB: "Area winner A / B",
      schismsAB: "Schisms A / B",
      extinctionsAB: "Extinctions A / B",
      identical: "Both scenarios are identical: no divergence.",
      ppUnit: "pp",
    },
    share: {
      copy: "Copy link",
      copied: "Copied!",
      failed: "Copy failed",
      title: "Copy a link to this exact view",
    },
    sculptor: {
      "title": "Island Sculptor",
      "intro": "Shape your own island: raise land and mountains, carve seas and straits, paint fertility and ore, and place the 4 founding capitals. Then run it in the live simulation or test which ideology this geography favours.",
      "presetsLabel": "Templates",
      "presets": {
        "archipelago": "Archipelago",
        "fortress_mountain": "Fortress Mountain",
        "fertile_crescent": "Fertile Crescent",
        "twin_straits": "Twin Straits"
      },
      "tools": {
        "raise": "Raise Land / Mountain",
        "lower": "Lower / Sea",
        "fertile": "Fertility",
        "ore": "Ore",
        "capital": "Place Capital"
      },
      "capitalSlot": "Capital",
      "capitalFor": "Capital of",
      "radius": "Brush radius",
      "strength": "Strength",
      "overlayLabel": "View",
      "overlays": {
        "relief": "Relief",
        "fertility": "Fertility",
        "ore": "Ore"
      },
      "borders": "Province borders",
      "undo": "Undo",
      "reset": "Reset",
      "statsTitle": "Island Stats",
      "statLand": "Land share",
      "statCoast": "Coastal provinces",
      "statSea": "Sea links",
      "statFert": "Fertility avg.",
      "statOre": "Ore avg.",
      "statConn": "Connectivity",
      "statTime": "Generation",
      "customSource": "Custom island",
      "actionsTitle": "Actions",
      "loadLive": "Load into Live Sim",
      "geoTest": "16-Seed Geography Test",
      "copyLink": "Copy Island Link",
      "geoTitle": "Geography test: which ideology does this island favour?",
      "geoWins": "Wins",
      "geoArea": "Area avg.",
      "geoHappy": "Happiness avg.",
      "geoWealth": "Prosperity avg.",
      "geoNote": "16 runs (4 capital rotations x 4 seeds) on the frozen engine, standard ideologies.",
      "geoDone": "16-seed geography test complete.",
      "scrollHint": "Swipe table sideways for Happiness & Prosperity \u2192",
      "connNote": "Sea links: separated islands are joined automatically by the shortest sea routes, so all 240 provinces stay reachable (connectivity 240/240).",
      "linkCopied": "Island link copied to clipboard.",
      "linkShown": "Island link is shown below and in the address bar.",
      "corruptLink": "The island link was damaged and was ignored. Showing the default template.",
      "undone": "Last stroke undone.",
      "resetDone": "Reset to the template.",
      "liveBadge": "Custom island active",
      "editInSculptor": "Edit in Sculptor",
      "loadedLive": "Custom island loaded into the live simulation."
    },
    flows: {
      title: "Flows & Diplomacy",
      desc: "Land & sea trade corridors, directed net migration, and pairwise diplomacy derived purely from the 7-axis rules.",
      overlaysLabel: "Map overlays",
      ovTrade: "Trade",
      ovMigration: "Migration",
      ovDiplomacy: "Diplomacy",
      kpiLand: "Land Trade",
      kpiSea: "Sea Trade",
      kpiMig: "Net Migration",
      kpiDip: "Pacts / Coalitions / Rivalries",
      hegemonActive: "Anti-Hegemon pressure vs. {name} (> 55% area)",
      timelineTitle: "Flow Timeline (0–5,000 y)",
      scrubHint: "Click or drag on the chart to jump to any year.",
      tradeAxis: "Trade",
      migAxis: "Migration",
      legLand: "Land trade",
      legSea: "Sea trade",
      legMig: "Migration",
      legCoalition: "Coalition active",
      matrixTitle: "Pairwise Diplomacy",
      noPairs: "Fewer than two active lineages in this year.",
      tradeVol: "Trade",
      migDir: "Migration",
      ruleDist: "Rule dist.",
      balanced: "Balanced",
      vsHegemon: "vs. {name}",
      stances: {
        trade_pact: "Trade Pact",
        coalition: "Coalition",
        rivalry: "Rivalry",
        neutral: "Neutral",
      },
    },
    footer: "Single-source-of-truth JS engine · Pure 7-axis equations · Seed-deterministic",
  },
  de: {
    title: "Inselkronik",
    subtitle: "5'000 Jahre Ideologien auf einer Insel",
    badge: "32,68 Mio. sim. Jahre · 0 Ideologie-Sonderregeln",
    tabs: {
      live: "Live-Insel",
      lab: "Werkstatt",
      atlas: "Atlas (1'600 Läufe)",
      sensitivity: "Sensitivität",
      replicator: "Replikator-ODE",
      compare: "Vergleich",
      sculptor: "Formerei",
    },
    ideologies: {
      market_republic: "Markt-Republik",
      feudal_monarchy: "Feudal-Monarchie",
      planned_collective: "Plan-Kollektiv",
      free_communes: "Freie Kommunen",
      custom: "Eigene Ideologie",
    },
    shortIdeologies: {
      market_republic: "Markt",
      feudal_monarchy: "Feudal",
      planned_collective: "Plan",
      free_communes: "Kommunen",
      custom: "Eigene",
    },
    topologies: {
      custom: "Eigene Insel",
      continent: "Kontinent",
      twin_islands: "Doppelinsel",
      ring_atoll: "Ring-Atoll",
      resource_bottleneck: "Rohstoff-Engpass",
      sym_continent: "Symmetrie-Test (Null)",
    },
    layers: {
      ideology: "Ideologien",
      wealth: "Wohlstand",
      unrest: "Unruhe",
      resources: "Ressourcen",
    },
    axes: {
      tax: { name: "Steuersatz", lo: "Tief", hi: "Hoch" },
      coll: { name: "Kollektivierung", lo: "Privat", hi: "Kollektiv" },
      cent: { name: "Zentralisierung", lo: "Lokal", hi: "Zentral" },
      open: { name: "Offenheit", lo: "Abgeschottet", hi: "Offener Handel" },
      mil: { name: "Militarismus", lo: "Zivil", hi: "Militärisch" },
      trad: { name: "Tradition", lo: "Reform", hi: "Traditionell" },
      exp: { name: "Expansionismus", lo: "Konsolidieren", hi: "Expandieren" },
    },
    epochs: {
      1: "I · Agrarzeit",
      2: "II · Metallurgie & Reiche",
      3: "III · Seehandel",
      4: "IV · Innovationszeitalter",
    },
    controls: {
      topology: "Topologie",
      seed: "Seed",
      rotation: "Rotation",
      layer: "Karten-Ebene",
      newSeed: "Neuer Seed",
      play: "Abspielen",
      pause: "Pause",
      year: "Jahr",
      speed: "Tempo",
      reset: "Zurück",
    },
    scoreboard: {
      title: "Multi-Metrik-Scoreboard",
      faction: "Linie",
      area: "Fläche",
      happy: "Glück",
      wealth: "Wohlstand",
      gini: "Gini",
      epoch: "Epoche",
      extinct: "Ausgelöscht",
      winner: "Flächensieger",
    },
    chronicle: {
      title: "Insel-Chronik",
      empty: "Noch keine grösseren Wendepunkte.",
      jumpHint: "Eintrag anklicken, um direkt zu diesem Jahr zu springen.",
      events: {
        epoch_2: "{name} erreicht Epoche II (Metallurgie & Reiche).",
        epoch_3: "{name} erreicht Epoche III (Seehandel).",
        epoch_4: "{name} erreicht Epoche IV (Innovationszeitalter).",
        turchin_crisis: "Turchin-Krise erschüttert {name} ({pct} % Fläche).",
        schism: "Schisma in {name}: ein mutierter Ableger übernimmt {n} Provinzen.",
        hegemony: "{name} erreicht Hegemonie ({pct} % der Insel).",
        hegemony_collapse: "Hegemonie von {name} zerfällt auf {pct} %.",
        extinction: "{name} verschwindet von der Insel.",
      },
    },
    inspector: {
      title: "Provinz-Inspektor",
      hint: "Klicke oder tippe auf eine Landprovinz, um ihre Werte zu sehen.",
      province: "Provinz",
      owner: "Linie",
      splinter: "Abspaltung",
      pop: "Bevölkerung",
      wealth: "Wohlstand",
      unrest: "Unruhe",
      elev: "Höhe",
      fert: "Fruchtbarkeit",
      ore: "Erz",
      coast: "Küste",
      yes: "Ja",
      no: "Nein",
    },
    lab: {
      title: "Ideologie-Werkstatt",
      desc: "Alle vier Klassiker laufen auf exakt denselben 7-Achsen-Gleichungen ohne Sonderregeln. Baue deinen eigenen 7-Achsen-Vektor und teste ihn live oder im 16-Seed-Mini-Ensemble.",
      replaceSlot: "Ersetze Platz",
      loadPreset: "Basis-Preset laden",
      runLive: "5'000 J. live spielen",
      runEnsemble: "16-Seed-Ensemble starten",
      running: "Simuliere 16 Seeds...",
      resultsTitle: "16-Seed-Mini-Ensemble (4 Rotationen x 4 Seeds)",
      winRate: "Siegquote",
      survival: "Überleben",
      meanArea: "Endfläche",
      meanHappy: "Glück",
      meanWealth: "Wohlstand",
      meanGini: "Gini",
    },
    atlas: {
      title: "Monte-Carlo-Atlas (1'600 Läufe · 8 Mio. Jahre)",
      desc: "Von Rechenknecht auf dem eingefrorenen Phase-3-Kern gerechnet: 400 Seeds pro Topologie, ausgeglichen über alle 4 Quadranten-Rotationen (100 je Rotation). Keine Ideologie gewinnt jede Geografie.",
      winTitle: "Siegquote (95 %-Wilson-KI) & mittlere Endfläche",
      seriesTitle: "Mittlerer Flächenverlauf (0 bis 5'000 Jahre)",
      coexistence: "Alle 4 überleben",
      firstExt: "1. Auslöschung (bed.)",
      yearUnit: "J.",
      hegCollapse: "Hegemonie-Zerfall",
      schisms: "Schismen / Lauf",
      chronMed: "Chronik-Median",
    },
    sensitivity: {
      title: "Globale Sensitivität (Morris, OAT & Interaktionen)",
      desc: "Welche der 7 Regel-Achsen entscheidet wirklich über den Erfolg? 1'536 Morris-Läufe + 1'512 OAT-Läufe + 768 2-Wege-Interaktionen gegen neutrale 0,5^7-Gegner.",
      metric: "Metrik",
      metrics: {
        finalArea: "Endfläche",
        survival: "Überleben",
        happiness: "Glück",
        gini: "Gini",
      },
      morrisTitle: "Morris-Screening: Wichtigkeit (mu*) vs. Nichtlinearität / Kopplung (sigma)",
      oatTitle: "Einzelachsen-Kurve (OAT, +/- 1 SE)",
      interTitle: "2-Wege-Achsen-Interaktionen (4x4-Raster)",
      sigYes: "Signifikante Wechselwirkung",
      sigNo: "Weitgehend additiv",
      contrastLabel: "Kontrast",
    },
    replicator: {
      title: "Mean-Field-Replikator-ODE vs. räumliche Insel",
      desc: "Paarweise 2-gegen-2-Duelle ergeben eine transitive Dominanzmatrix A, in der Freie Kommunen jeden Gegner schlagen. Eine raumlose Replikator-ODE kollabiert daher auf 100 % Freie Kommunen — die räumliche Voronoi-Insel hält dagegen 4er-Koexistenz und 9 Führungswechsel.",
      matrixTitle: "Paarweise Duell-Matrix A (160 Läufe je Paar)",
      compareTitle: "ODE-Kollaps vs. räumliche Koexistenz (Kontinent)",
      odeVariant: "ODE-Zeitskala",
      kappaFast: "Schnell (kappa = 1/J.) -> 100 % Kommunen",
      kappa5000: "Skaliert (kappa = 1/5000)",
      l1Label: "L1-Abstand im Jahr 5'000",
      verdict: "Raumstruktur + Turchin-Überdehnung + Anti-Hegemon-Koalitionen widerlegen raumlose Dominanz.",
    },
    audio: {
      on: "Ton an",
      off: "Ton aus",
      titleOn: "Ton an: klicken, um die Chronik-Vertonung stummzuschalten",
      titleOff: "Ton aus (standardmässig stumm): klicken, um die Chronik-Vertonung zu hören",
      unavailable: "Ton in diesem Browser nicht verfügbar",
    },
    compare: {
      title: "Vergleichs-Labor: Kontrafaktischer Split-Screen",
      desc: "Zwei Läufe der eingefrorenen Engine nebeneinander, exakt synchron abgespielt. Ändere genau eine Sache (Topologie, Start-Rotation oder deine eigene Ideologie) und beobachte, wo die Geschichten auseinanderlaufen.",
      mode: "Modus",
      modes: {
        topology: "Topologie-Duell",
        rotation: "Quadranten-Rotation",
        counterfactual: "Werkstatt-Kontrafaktisch",
      },
      scenarioA: "Szenario A",
      scenarioB: "Szenario B",
      rotationShort: "Rotation",
      seedShort: "Seed",
      classics: "4 Klassiker",
      customOn: "Eigenideologie auf Platz",
      cfBanner: "Szenario B ersetzt Platz {slot} ({name}) durch deine Werkstatt-Ideologie:",
      toLab: "In Werkstatt anpassen",
      axesLabel: "Achsen",
      diffTitle: "Divergenz-Zeitleiste: \u0394 Fläche = B \u2212 A (Prozentpunkte)",
      diffDesc: "Jede Linie zeigt, wie viel mehr (+) oder weniger (\u2212) Fläche eine Linie in Szenario B hält als in A. Klicken oder ziehen, um das Jahr zu verschieben.",
      scoreTitle: "Vergleichs-Scoreboard",
      scrollHint: "Tabelle seitlich wischen für Glück & Gini \u2192",
      atYear: "Im Jahr {y}",
      areaA: "Fläche A",
      areaB: "Fläche B",
      delta: "\u0394 (B \u2212 A)",
      happyAB: "Glück A / B",
      giniAB: "Gini A / B",
      finalTitle: "Endstand im Jahr 5'000",
      winnerAB: "Flächensieger A / B",
      schismsAB: "Schismen A / B",
      extinctionsAB: "Auslöschungen A / B",
      identical: "Beide Szenarien sind identisch: keine Divergenz.",
      ppUnit: "Pp.",
    },
    share: {
      copy: "Link kopieren",
      copied: "Kopiert!",
      failed: "Kopieren fehlgeschlagen",
      title: "Link auf genau diese Ansicht kopieren",
    },
    sculptor: {
      "title": "Insel-Formerei",
      "intro": "Forme deine eigene Insel: Land und Berge heben, Meer und Meerengen einschnitzen, Fruchtbarkeit und Erz malen und die 4 Start-Hauptstädte setzen. Danach live simulieren oder testen, welche Ideologie diese Geografie begünstigt.",
      "presetsLabel": "Vorlagen",
      "presets": {
        "archipelago": "Archipel",
        "fortress_mountain": "Festungsberg",
        "fertile_crescent": "Fruchtbarer Halbmond",
        "twin_straits": "Zwillings-Meerenge"
      },
      "tools": {
        "raise": "Land / Berg heben",
        "lower": "Senken / Meer",
        "fertile": "Fruchtbarkeit",
        "ore": "Erz",
        "capital": "Hauptstadt setzen"
      },
      "capitalSlot": "Hauptstadt",
      "capitalFor": "Hauptstadt von",
      "radius": "Pinselradius",
      "strength": "Stärke",
      "overlayLabel": "Ansicht",
      "overlays": {
        "relief": "Relief",
        "fertility": "Fruchtbarkeit",
        "ore": "Erz"
      },
      "borders": "Provinzgrenzen",
      "undo": "Rückgängig",
      "reset": "Zurücksetzen",
      "statsTitle": "Insel-Statistik",
      "statLand": "Landanteil",
      "statCoast": "Küstenprovinzen",
      "statSea": "Seeverbindungen",
      "statFert": "Fruchtbarkeit Ø",
      "statOre": "Erz Ø",
      "statConn": "Konnektivität",
      "statTime": "Erzeugung",
      "customSource": "Eigene Insel",
      "actionsTitle": "Aktionen",
      "loadLive": "In Live-Sim laden",
      "geoTest": "16-Seed-Geografie-Test",
      "copyLink": "Insel-Link kopieren",
      "geoTitle": "Geografie-Test: welche Ideologie begünstigt diese Insel?",
      "geoWins": "Siege",
      "geoArea": "Fläche Ø",
      "geoHappy": "Glück Ø",
      "geoWealth": "Wohlstand Ø",
      "geoNote": "16 Läufe (4 Hauptstadt-Rotationen x 4 Seeds) auf der eingefrorenen Engine, Standard-Ideologien.",
      "geoDone": "16-Seed-Geografie-Test abgeschlossen.",
      "scrollHint": "Tabelle seitlich wischen für Glück & Wohlstand \u2192",
      "connNote": "Seeverbindungen: Getrennte Inseln werden automatisch über die kürzesten Seewege verbunden, damit alle 240 Provinzen erreichbar bleiben (Konnektivität 240/240).",
      "linkCopied": "Insel-Link in die Zwischenablage kopiert.",
      "linkShown": "Der Insel-Link steht unten und in der Adresszeile.",
      "corruptLink": "Der Insel-Link war beschädigt und wurde ignoriert. Angezeigt wird die Standard-Vorlage.",
      "undone": "Letzter Strich rückgängig gemacht.",
      "resetDone": "Auf die Vorlage zurückgesetzt.",
      "liveBadge": "Eigene Insel aktiv",
      "editInSculptor": "In Formerei bearbeiten",
      "loadedLive": "Eigene Insel in die Live-Simulation geladen."
    },
    flows: {
      title: "Flüsse & Diplomatie",
      desc: "Land- & Seehandelskorridore, gerichtete Netto-Migration und paarweise Diplomatie rein aus den 7-Achsen-Regeln.",
      overlaysLabel: "Karten-Overlays",
      ovTrade: "Handel",
      ovMigration: "Migration",
      ovDiplomacy: "Diplomatie",
      kpiLand: "Landhandel",
      kpiSea: "Seehandel",
      kpiMig: "Netto-Migration",
      kpiDip: "Pakte / Koalitionen / Rivalitäten",
      hegemonActive: "Anti-Hegemon-Druck gegen {name} (> 55 % Fläche)",
      timelineTitle: "Fluss-Zeitreihe (0–5'000 J.)",
      scrubHint: "Klicken oder ziehen im Diagramm springt direkt ins Jahr.",
      tradeAxis: "Handel",
      migAxis: "Migration",
      legLand: "Landhandel",
      legSea: "Seehandel",
      legMig: "Migration",
      legCoalition: "Koalition aktiv",
      matrixTitle: "Paarweise Diplomatie",
      noPairs: "Weniger als zwei aktive Linien in diesem Jahr.",
      tradeVol: "Handel",
      migDir: "Migration",
      ruleDist: "Regelabstand",
      balanced: "Ausgeglichen",
      vsHegemon: "gegen {name}",
      stances: {
        trade_pact: "Handelspakt",
        coalition: "Koalition",
        rivalry: "Rivalität",
        neutral: "Neutral",
      },
    },
    footer: "Single-Source-of-Truth JS-Engine · Reine 7-Achsen-Gleichungen · Seed-deterministisch",
  },
};

export function getInitialLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "de" || saved === "en") return saved;
  } catch {}
  return (navigator.language || "en").toLowerCase().startsWith("de") ? "de" : "en";
}

export function setStoredLang(lang) {
  try { localStorage.setItem(LANG_KEY, lang); } catch {}
}

// ---------------------------------------------------------------------------
// Locale-aware number formatting (de-CH: Dezimalkomma, Tausender-Apostroph ab 10'000;
// en: decimal point). charts.js reads the active language from <html lang>, which
// app.js sets in applyI18n() before any chart is drawn.
// ---------------------------------------------------------------------------
let numberLang = null;

export function setNumberLang(lang) {
  numberLang = lang === "de" ? "de" : "en";
}

export function getNumberLang() {
  if (typeof document !== "undefined" && document.documentElement) {
    const l = (document.documentElement.lang || "").toLowerCase();
    if (l.startsWith("de")) return "de";
    if (l.startsWith("en")) return "en";
  }
  return numberLang || "en";
}

function groupInt(digits, lang) {
  if (digits.length < 5) return digits; // Swiss style: apostrophe only from 10'000
  const sep = lang === "de" ? "'" : ",";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

function formatFixed(v, decimals, lang) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  const d = Math.max(0, Math.min(20, decimals | 0));
  let s = Math.abs(n).toFixed(d);
  // avoid "-0,00"
  const isZero = Number(s) === 0;
  let [ip, fp] = s.split(".");
  ip = groupInt(ip, lang);
  const out = fp !== undefined ? ip + (lang === "de" ? "," : ".") + fp : ip;
  return (n < 0 && !isZero ? (lang === "de" ? "\u2212" : "-") : "") + out;
}

/** Plain number with fixed decimals: 0.42 -> "0,42" (de) / "0.42" (en). */
export function fmtNum(v, decimals = 2) {
  return formatFixed(v, decimals, getNumberLang());
}

/** Fraction 0..1 as percentage: 0.213 -> "21,3 %" (de) / "21.3%" (en). */
export function fmtPct(v, decimals = 1) {
  const lang = getNumberLang();
  return formatFixed(Number(v) * 100, decimals, lang) + (lang === "de" ? " %" : "%");
}

/** Percentage already in 0..100 units (e.g. integer chronicle percentages). */
export function fmtPctPoints(v, decimals = 0) {
  const lang = getNumberLang();
  return formatFixed(v, decimals, lang) + (lang === "de" ? " %" : "%");
}

/** Signed number: 0.172 -> "+0,172" (de) / "+0.172" (en). */
export function fmtSigned(v, decimals = 3) {
  const lang = getNumberLang();
  const s = formatFixed(v, decimals, lang);
  return Number(v) > 0 && !s.startsWith("-") && !s.startsWith("\u2212") && Number(Math.abs(Number(v)).toFixed(decimals)) !== 0 ? "+" + s : s;
}

/** Integer with locale thousands separator. */
export function fmtInt(v) {
  return formatFixed(Math.round(Number(v)), 0, getNumberLang());
}
