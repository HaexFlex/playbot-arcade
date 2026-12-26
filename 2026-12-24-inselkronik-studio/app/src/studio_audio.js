// studio_audio.js — Inselkronik Studio Phase 18 (v18.0): prozedurale Epochen-Soundscape & UI-SFX
// Grundlage: Phase 7, prozedurale Epochen-Soundscape & UI-SFX
// Baut auf Phase 3 und Phase 5 auf (rueckwaertskompatibel): Blockade-, Frontlinien- und Migrations-Stems
// sowie 5 Phase-5-SFX. Phase 7 ergaenzt Jahreszeiten-Faerbung, Wetter-Bett (setWeather), Epochen-Klangfarbe
// (setEpoch) und 4 Ereignis-Signale (monument_complete, trade_treaty, embargo, fiscal_crisis; playEvent).
// Phase 8 ergaenzt Infrastruktur- und Stadt-Klangschichten (setInfrastructureActivity: Eisenbahn-Puls,
// Stadt-Atmosphaere, Industrie-Unterton), zoom-abhaengige Klangtiefe (setCameraZoom) und 3 Ereignis-Signale
// (rail_complete, supply_bottleneck, labor_crisis). Ohne Phase-8-Aufrufe klingt das Modul wie Phase 7.
// Phase 9 ergaenzt die geopolitische Spannungs- und Institutions-Klangschicht (setGeopoliticalTension:
// Kriegs-Pulsation, Buendnis-Obertone, Institutions-Resonanz) und 3 Ereignis-Signale (institution_reform,
// pact_signed, frontline_breakthrough) mit optionaler Intensitaet playEvent(type, intensity). Ohne
// Phase-9-Aufrufe haben alle Phase-9-Zweige Gain 0, das Modul klingt wie Phase 8.
// Phase 10 ergaenzt die Kultur- und Epochen-Leitmotiv-Schicht (setCulturalMood: literacy = helle kristalline
// Oberton-Resonanz, ecologyHealth = organische Natur-Textur, goldenAgeIntensity = warmes harmonisches
// Leitmotiv) und 3 Ereignis-Signale (golden_age, climate_event, cultural_renaissance). Ohne Phase-10-Aufrufe
// haben alle Phase-10-Zweige Gain 0, das Modul klingt wie Phase 9.
// Phase 11 ergaenzt die Finanz-, Seehandels- und Technologie-Klangschicht (setFinanceMaritimeMood:
// maritimeActivity = sanftes Hafen-/Meeres-Fluestern mit warmen Holz-/Messing-Resonanzen, bankStress =
// subtiler tiefer Puls mit leichter harmonischer Spannung, techProgress = klare moderne Oberton-Akzente)
// und 3 Ereignis-Signale (tech_breakthrough, financial_crisis, port_opened). Ohne Phase-11-Aufrufe haben
// alle Phase-11-Zweige Gain 0, das Modul klingt wie Phase 10.
// Phase 12 ergaenzt die urbane und demografische Klangschicht (setDemographicMood: urbanization = warmes,
// fernes Stadt-Summen mit dezenten Glocken-Obertoenen, socialTension = gedaempfte, rhythmisch-tiefe
// Unruhe-Pulse, migrationIntensity = weiche, langsam wandernde Stereo-Wind-/Streicher-Textur) und
// 3 Ereignis-Signale (metropolis_born, labor_strike, migration_wave). Ohne Phase-12-Aufrufe haben alle
// Phase-12-Zweige Gain 0, das Modul klingt wie Phase 11.
// Phase 13 ergaenzt die Energie- und Netz-Klangschicht (setEnergyMood: gridLoad = sehr dezentes, warmes
// 50-Hz-Transformator-/Turbinen-Surren, cleanShare = luftige, klare Wind-/Wasser-Obertoene, blackoutRisk =
// gedaempftes, nervoeses Relais-Knistern erst bei kritischem Risiko > 0.35) und 3 Ereignis-Signale
// (megaproject_complete, grid_blackout, clean_transition). Ohne Phase-13-Aufrufe haben alle Phase-13-Zweige
// Gain 0, das Modul klingt wie Phase 12.
// Phase 14 ergaenzt die Extremwetter-, Zivilschutz- und Wiederaufbau-Klangschicht (setCrisisMood:
// stormIntensity = gefiltertes, organisches Wind-/Regen-Rauschen erst ab > 0.10, hazardAlert = dezenter,
// gedaempfter Zivilschutz-Warnton-Puls erst ab > 0.35, recoveryMomentum = warmer, aufhellender
// Dur-Obertonteppich) und 3 Ereignis-Signale (disaster_strike, emergency_mobilized,
// reconstruction_complete). Ohne Phase-14-Aufrufe haben alle Phase-14-Zweige Gain 0, das Modul klingt wie Phase 13.
// Phase 15 ergaenzt die Informations-, Signal- und Cybersicherheits-Klangschicht (setInfoMood:
// signalDensity = sehr dezente, warme Kurzwellen-/Telemetrie-Obertoene, cyberTension = sanfte, dunkle
// elektronische Puls-Textur, civicHarmony = heller, beruhigender konsonanter Schimmer) und 3 Ereignis-Signale
// (intel_op_launched, cyber_alert, trust_milestone). playEvent/playEventSfx/playSfx nehmen neben einer
// numerischen Intensitaet auch ein Options-Objekt { intensity } an. Ohne Phase-15-Aufrufe ist der
// Phase-15-Summenknoten vom Ambienz-Bus getrennt, das Modul klingt wie Phase 14.
// Phase 16 ergaenzt die Gesundheitswesen-, Vitalitaets- und Epidemie-Klangschicht (setHealthMood:
// vitality = warmer, atmender, organischer Oberton-Teppich mit ruhigem Puls, outbreakTension = dezente,
// gespannte Tiefen-Pulsation mit gedaempfter Alarm-Resonanz, nie schrill, careResilience = stabilisierende,
// klare harmonische Stuetze) und 3 Ereignis-Signale (outbreak_alert, vaccine_breakthrough,
// health_milestone). Ohne Phase-16-Aufrufe ist der Phase-16-Summenknoten vom Ambienz-Bus getrennt, das
// Modul klingt wie Phase 15.
// Phase 17 ergaenzt die Rechtsstaat-, Ordnungs- und Antikorruptions-Klangschicht (setJusticeMood:
// ruleOfLaw = ruhiger, symmetrischer Kammer-Klavier-/Streicher-Puls, crimeRate / corruptionIndex /
// scandalActive = dezente tiefe Spannungsharmonik mit gedaempften Impulsen) und 3 Ereignis-Signale
// (corruption_scandal, court_verdict, justice_milestone). Ohne Phase-17-Aufrufe ist der Phase-17-Summenknoten
// vom Ambienz-Bus getrennt, das Modul klingt wie Phase 16.
// Phase 18 ergaenzt die Wissenschafts-, Campus- und Orbital-Telemetrie-Klangschicht (setScienceMood:
// humanCapital / researchOutput = kristalline Oberton-Harmonik, orbitalActive = entfernte Telemetrie-Impulse,
// brainDrain = verhaltene Moll-Faerbung) und 3 Ereignis-Signale (research_breakthrough, rocket_launch,
// brain_drain_alert). Ohne Phase-18-Aufrufe ist der Phase-18-Summenknoten vom Ambienz-Bus getrennt, das
// Modul klingt wie Phase 17.
// Reines Vanilla-ES-Modul, 100 % Web Audio API, keine externen Dateien.
// Startet stumm; der AudioContext entsteht erst bei unlock() / setMuted(false).

const SFX_TYPES_P3 = ["click", "selectProvince", "lawEnacted", "diplomacy", "warDeclared", "peaceTreaty", "districtBuilt", "crisisAlert"];
const SFX_TYPES_P5 = ["blockadeImposed", "blockadeLifted", "famineAlert", "epochAdvance", "bookmarkSaved"];
const SFX_TYPES_P7 = ["monument_complete", "trade_treaty", "embargo", "fiscal_crisis"];
const SFX_TYPES_P8 = ["rail_complete", "supply_bottleneck", "labor_crisis"];
const SFX_TYPES_P9 = ["institution_reform", "pact_signed", "frontline_breakthrough"];
const SFX_TYPES_P10 = ["golden_age", "climate_event", "cultural_renaissance"];
const SFX_TYPES_P11 = ["tech_breakthrough", "financial_crisis", "port_opened"];
const SFX_TYPES_P12 = ["metropolis_born", "labor_strike", "migration_wave"];
const SFX_TYPES_P13 = ["megaproject_complete", "grid_blackout", "clean_transition"];
const SFX_TYPES_P14 = ["disaster_strike", "emergency_mobilized", "reconstruction_complete"];
const SFX_TYPES_P15 = ["intel_op_launched", "cyber_alert", "trust_milestone"];
const SFX_TYPES_P16 = ["outbreak_alert", "vaccine_breakthrough", "health_milestone"];
const SFX_TYPES_P17 = ["corruption_scandal", "court_verdict", "justice_milestone"];
const SFX_TYPES_P18 = ["research_breakthrough", "rocket_launch", "brain_drain_alert"];
const SFX_TYPES = SFX_TYPES_P3.concat(SFX_TYPES_P5, SFX_TYPES_P7, SFX_TYPES_P8, SFX_TYPES_P9, SFX_TYPES_P10, SFX_TYPES_P11, SFX_TYPES_P12, SFX_TYPES_P13, SFX_TYPES_P14, SFX_TYPES_P15, SFX_TYPES_P16, SFX_TYPES_P17, SFX_TYPES_P18);
const ENERGY_KEYS = ["gridLoad", "cleanShare", "blackoutRisk"];
const BLACKOUT_THRESHOLD = 0.35;
const CRISIS_KEYS = ["stormIntensity", "hazardAlert", "recoveryMomentum"];
const INFO_KEYS = ["signalDensity", "cyberTension", "civicHarmony"];
const HEALTH_KEYS = ["vitality", "outbreakTension", "careResilience"];
const JUSTICE_KEYS = ["ruleOfLaw", "crimeRate", "corruptionIndex"];
const SCIENCE_KEYS = ["humanCapital", "researchOutput", "brainDrain"];
const STORM_THRESHOLD = 0.10;
const HAZARD_THRESHOLD = 0.35;
const DEMO_KEYS = ["urbanization", "socialTension", "migrationIntensity"];
const FIN_KEYS = ["maritimeActivity", "bankStress", "techProgress"];
const CULT_KEYS = ["literacy", "ecologyHealth", "goldenAgeIntensity"];
const GEO_KEYS = ["warIntensity", "allianceDensity", "institutionStability"];
const INFRA_KEYS = ["railRatio", "cityDensity", "industrialUtilization"];
const RAIL_THRESHOLD = 0.15;
const WEATHER_TYPES = ["none", "drought", "storm_surge", "cold_snap", "bumper_harvest"];
const EPOCH_NAMES = ["antike", "mittelalter", "industrie", "moderne"];
const WEATHER_ALIASES = { none: "none", clear: "none", off: "none", "": "none", drought: "drought", duerre: "drought",
  storm_surge: "storm_surge", stormsurge: "storm_surge", storm: "storm_surge", sturmflut: "storm_surge",
  cold_snap: "cold_snap", coldsnap: "cold_snap", cold: "cold_snap", kaeltewelle: "cold_snap",
  bumper_harvest: "bumper_harvest", bumperharvest: "bumper_harvest", harvest: "bumper_harvest", rekordernte: "bumper_harvest" };
const EPOCH_ALIASES = { antike: 0, antiquity: 0, ancient: 0, mittelalter: 1, medieval: 1, industrie: 2, industrial: 2, moderne: 3, modern: 3 };
const SEASON_NAMES = { spring: 0, summer: 1, autumn: 2, fall: 2, winter: 3, fruehling: 0, sommer: 1, herbst: 2 };
// Pentatonik D (D, E, G, A, B) ueber zwei Oktaven, sparsame Holz-/Streicher-Impulse
const PENTA = [293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99];
const LIMIT_CEIL = 0.56; // Phase 7: harte Obergrenze der Saettigung; Ausgang <= 0.56 * tanh(1/0.56) = 0.5294 (-5.52 dBFS) < 0.5957 (-4.5 dBFS)

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fin = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);

function seasonIndex(v) {
  if (typeof v === "number" && Number.isFinite(v)) return ((Math.round(v) % 4) + 4) % 4;
  if (typeof v === "string") {
    const k = v.trim().toLowerCase();
    if (k in SEASON_NAMES) return SEASON_NAMES[k];
    const n = parseFloat(k);
    if (Number.isFinite(n)) return ((Math.round(n) % 4) + 4) % 4;
  }
  return 0;
}

function weatherKind(v) {
  if (typeof v === "number" && Number.isFinite(v)) { const i = Math.round(v); return i >= 0 && i < WEATHER_TYPES.length ? WEATHER_TYPES[i] : null; }
  if (typeof v !== "string") return null;
  const k = v.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return k in WEATHER_ALIASES ? WEATHER_ALIASES[k] : null;
}

function epochIndexOf(v) {
  if (typeof v === "number" && Number.isFinite(v)) return clamp(Math.round(v), 0, 3);
  if (typeof v === "string") {
    const k = v.trim().toLowerCase();
    if (k in EPOCH_ALIASES) return EPOCH_ALIASES[k];
    const n = parseFloat(k);
    if (Number.isFinite(n)) return clamp(Math.round(n), 0, 3);
  }
  return null;
}

// 0..1 fuer Anteile; Werte > 1 werden als Prozent (0..100) gelesen
function unit(v, d) {
  v = fin(v, d);
  if (v > 1) v = v / 100;
  return clamp(v, 0, 1);
}

export class StudioAudio {
  constructor(opts = {}) {
    opts = opts || {};
    this._muted = true;
    this._volume = clamp(fin(opts.volume, 0.5), 0, 1);
    this._master = clamp(fin(opts.master, 0.22), 0, 1);
    this._extCtx = opts.audioContext || null;
    this.ctx = null;
    this._offline = false;
    this._unlocked = false;
    this._disposed = false;
    this._suspendTimer = null;
    this._nodes = null;
    this._voices = 0;
    this._lastSfx = -1e9;
    this._lastByType = {};
    this._lastUpdate = -1e9;
    this._pending = null;
    this._sim = { zoom: 2.35, season: 0, avgTech: 0.1, warCount: 0, tradeVolume: 0.1, unrest: 0.1, crisisCount: 0, far: 0.89, blockadeCount: 0, frontlineCount: 0, supplyStress: 0, migrationVolume: 0 };
    this._sched = null;
    this._schedTime = 0;
    this._step = 0;
    this._seed = 12345;
    this._tension = 0;
    this._era = 0.1;
    this._createdContexts = 0;
    // Phase 7
    this._weather = "none";
    this._weatherIntensity = 0;
    this._epoch = null; // null = nicht gesetzt -> Epochen-Faerbung aus avgTech abgeleitet
    // Phase 8
    this._infra = { railRatio: 0, cityDensity: 0, industrialUtilization: 0 };
    this._camZoom = null; // null = nicht gesetzt -> Klangtiefe folgt updateFromSim({ zoom })
    // Phase 9
    this._geo = { warIntensity: 0, allianceDensity: 0, institutionStability: 0 };
    this._geoEngaged = false; // false = nie gesetzt -> alle Phase-9-Zweige Gain 0 (Phase-8-Klang)
    this._sfxScale = 1;
    // Phase 10
    this._cult = { literacy: 0, ecologyHealth: 0, goldenAgeIntensity: 0 };
    this._cultEngaged = false; // false = nie gesetzt -> alle Phase-10-Zweige Gain 0 (Phase-9-Klang)
    // Phase 11
    this._fin = { maritimeActivity: 0, bankStress: 0, techProgress: 0 };
    this._finEngaged = false; // false = nie gesetzt -> alle Phase-11-Zweige Gain 0 (Phase-10-Klang)
    // Phase 12
    this._demo = { urbanization: 0, socialTension: 0, migrationIntensity: 0 };
    this._demoEngaged = false; // false = nie gesetzt -> alle Phase-12-Zweige Gain 0 (Phase-11-Klang)
    // Phase 13
    this._energy = { gridLoad: 0, cleanShare: 0, blackoutRisk: 0 };
    this._energyEngaged = false; // false = nie gesetzt -> alle Phase-13-Zweige Gain 0 (Phase-12-Klang)
    // Phase 14
    this._crisis = { stormIntensity: 0, hazardAlert: 0, recoveryMomentum: 0 };
    this._crisisEngaged = false; // false = nie gesetzt -> alle Phase-14-Zweige Gain 0 (Phase-13-Klang)
    this._crisisLinked = false; // true = crisisBus haengt am Ambienz-Bus
    // Phase 15
    this._info = { signalDensity: 0, cyberTension: 0, civicHarmony: 0 };
    this._infoEngaged = false; // false = nie gesetzt -> Phase-15-Summenknoten getrennt (Phase-14-Klang)
    this._infoLinked = false; // true = infoBus haengt am Ambienz-Bus
    // Phase 16
    this._health = { vitality: 0, outbreakTension: 0, careResilience: 0 };
    this._healthEngaged = false; // false = nie gesetzt -> Phase-16-Summenknoten getrennt (Phase-15-Klang)
    this._healthLinked = false; // true = healthBus haengt am Ambienz-Bus
    // Phase 17
    this._justice = { ruleOfLaw: 0, crimeRate: 0, corruptionIndex: 0, scandalActive: false };
    this._justiceEngaged = false;
    this._justiceLinked = false;
    // Phase 18
    this._science = { humanCapital: 0, researchOutput: 0, orbitalActive: false, brainDrain: 0 };
    this._scienceEngaged = false;
    this._scienceLinked = false;
  }

  _mergeJustice(metrics) {
    if (!metrics || typeof metrics !== "object") return false;
    const next = { ...this._justice };
    let any = false;
    for (const k of JUSTICE_KEYS) {
      const v = metrics[k];
      if (typeof v === "number" && Number.isFinite(v)) { next[k] = clamp(v, 0, 1); any = true; }
    }
    if (typeof metrics.scandalActive === "boolean") { next.scandalActive = metrics.scandalActive; any = true; }
    if (any) { this._justice = next; this._justiceEngaged = true; }
    return any;
  }

  // ---------- Phase 18: Wissenschaft, Campus und Orbital-Telemetrie ----------
  _mergeScience(metrics) {
    if (!metrics || typeof metrics !== "object") return false;
    const next = { ...this._science };
    let any = false;
    for (const k of SCIENCE_KEYS) {
      const v = metrics[k];
      if (typeof v === "number" && Number.isFinite(v)) { next[k] = clamp(v, 0, 1); any = true; }
    }
    if (typeof metrics.orbitalActive === "boolean") { next.orbitalActive = metrics.orbitalActive; any = true; }
    if (any) { this._science = next; this._scienceEngaged = true; }
    return any;
  }

  setScienceMood(metrics) {
    if (!this._disposed && this._mergeScience(metrics)) this._applySoon();
    return this.getScienceMood();
  }

  getScienceMood() { return { ...this._science, engaged: this._scienceEngaged }; }

  // ---------- Phase 17: Rechtsstaat, Ordnung und Antikorruption ----------
  setJusticeMood(metrics) {
    if (!this._disposed && this._mergeJustice(metrics)) this._applySoon();
    return this.getJusticeMood();
  }

  getJusticeMood() { return { ...this._justice, engaged: this._justiceEngaged }; }

  // ---------- Phase 16: Gesundheitswesen-, Vitalitaets- und Epidemie-Klangschicht ----------
  // setHealthMood({ vitality, outbreakTension, careResilience }): alle optional, 0..1 geklemmt;
  // fehlend, null, NaN oder falscher Typ = bisheriger Wert (Teil-Update). Gibt den aktuellen Stand zurueck.
  setHealthMood(metrics) {
    if (!this._disposed && metrics && typeof metrics === "object") {
      const next = { ...this._health };
      let any = false;
      for (const k of HEALTH_KEYS) {
        const v = metrics[k];
        if (typeof v === "number" && Number.isFinite(v)) { next[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) {
        this._health = next;
        this._healthEngaged = true;
        this._applySoon();
      }
    }
    return this.getHealthMood();
  }

  getHealthMood() { return { ...this._health, engaged: this._healthEngaged }; }

  // ---------- Phase 15: Informations-, Signal- und Cybersicherheits-Klangschicht ----------
  // setInfoMood({ signalDensity, cyberTension, civicHarmony }): alle optional, 0..1 geklemmt;
  // fehlend, null, NaN oder falscher Typ = bisheriger Wert (Teil-Update). Gibt den aktuellen Stand zurueck.
  setInfoMood(metrics) {
    if (!this._disposed && metrics && typeof metrics === "object") {
      const next = { ...this._info };
      let any = false;
      for (const k of INFO_KEYS) {
        const v = metrics[k];
        if (typeof v === "number" && Number.isFinite(v)) { next[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) {
        this._info = next;
        this._infoEngaged = true;
        this._applySoon();
      }
    }
    return this.getInfoMood();
  }

  getInfoMood() { return { ...this._info, engaged: this._infoEngaged }; }

  // ---------- Phase 14: Extremwetter-, Zivilschutz- und Wiederaufbau-Klangschicht ----------
  // setCrisisMood({ stormIntensity, hazardAlert, recoveryMomentum }): alle optional, 0..1 geklemmt;
  // fehlend, null, NaN oder falscher Typ = bisheriger Wert (Teil-Update). Gibt den aktuellen Stand zurueck.
  setCrisisMood(metrics) {
    if (!this._disposed && metrics && typeof metrics === "object") {
      const next = { ...this._crisis };
      let any = false;
      for (const k of CRISIS_KEYS) {
        const v = metrics[k];
        if (typeof v === "number" && Number.isFinite(v)) { next[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) {
        this._crisis = next;
        this._crisisEngaged = true;
        this._applySoon();
      }
    }
    return this.getCrisisMood();
  }

  getCrisisMood() { return { ...this._crisis, engaged: this._crisisEngaged }; }

  // ---------- Phase 13: Energie- und Netz-Klangschicht ----------
  // setEnergyMood({ gridLoad, cleanShare, blackoutRisk }): alle optional, 0..1 geklemmt;
  // fehlend, null, NaN oder falscher Typ = bisheriger Wert (Teil-Update). Gibt den aktuellen Stand zurueck.
  setEnergyMood(metrics) {
    if (!this._disposed && metrics && typeof metrics === "object") {
      const next = { ...this._energy };
      let any = false;
      for (const k of ENERGY_KEYS) {
        const v = metrics[k];
        if (typeof v === "number" && Number.isFinite(v)) { next[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) {
        this._energy = next;
        this._energyEngaged = true;
        this._applySoon();
      }
    }
    return this.getEnergyMood();
  }

  getEnergyMood() { return { ...this._energy, engaged: this._energyEngaged }; }

  // ---------- Phase 12: Urbane und demografische Klangschicht ----------
  // setDemographicMood({ urbanization, socialTension, migrationIntensity }): alle optional, 0..1 geklemmt;
  // fehlend, NaN oder falscher Typ = bisheriger Wert (Teil-Update). Gibt den aktuellen Stand zurueck.
  setDemographicMood(metrics) {
    if (!this._disposed && metrics && typeof metrics === "object") {
      const next = { ...this._demo };
      let any = false;
      for (const k of DEMO_KEYS) {
        const v = metrics[k];
        if (typeof v === "number" && Number.isFinite(v)) { next[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) {
        this._demo = next;
        this._demoEngaged = true;
        this._applySoon();
      }
    }
    return this.getDemographicMood();
  }

  getDemographicMood() { return { ...this._demo, engaged: this._demoEngaged }; }

  // ---------- Phase 11: Finanz-, Seehandels- und Technologie-Klangschicht ----------
  // setFinanceMaritimeMood({ maritimeActivity, bankStress, techProgress }): alle optional, 0..1 geklemmt;
  // fehlend, NaN oder falscher Typ = bisheriger Wert (Teil-Update). Gibt den aktuellen Stand zurueck.
  setFinanceMaritimeMood(metrics) {
    if (!this._disposed && metrics && typeof metrics === "object") {
      const next = { ...this._fin };
      let any = false;
      for (const k of FIN_KEYS) {
        const v = metrics[k];
        if (typeof v === "number" && Number.isFinite(v)) { next[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) {
        this._fin = next;
        this._finEngaged = true;
        this._applySoon();
      }
    }
    return this.getFinanceMaritimeMood();
  }

  getFinanceMaritimeMood() { return { ...this._fin, engaged: this._finEngaged }; }

  // ---------- Phase 10: Kultur- und Epochen-Leitmotiv ----------
  // setCulturalMood({ literacy, ecologyHealth, goldenAgeIntensity }): alle optional, 0..1 geklemmt;
  // fehlend, NaN oder falscher Typ = bisheriger Wert (Teil-Update). Gibt den aktuellen Stand zurueck.
  setCulturalMood(metrics) {
    if (!this._disposed && metrics && typeof metrics === "object") {
      const next = { ...this._cult };
      let any = false;
      for (const k of CULT_KEYS) {
        const v = metrics[k];
        if (typeof v === "number" && Number.isFinite(v)) { next[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) {
        this._cult = next;
        this._cultEngaged = true;
        this._applySoon();
      }
    }
    return this.getCulturalMood();
  }

  getCulturalMood() { return { ...this._cult, engaged: this._cultEngaged }; }

  // ---------- Phase 9: Geopolitische Spannung & Institutionen ----------
  // setGeopoliticalTension({ warIntensity, allianceDensity, institutionStability }): alle optional, 0..1 geklemmt;
  // fehlend, NaN oder falscher Typ = bisheriger Wert (Teil-Update). Gibt den aktuellen Stand zurueck.
  setGeopoliticalTension(metrics) {
    if (!this._disposed && metrics && typeof metrics === "object") {
      const next = { ...this._geo };
      let any = false;
      for (const k of GEO_KEYS) {
        const v = metrics[k];
        if (typeof v === "number" && Number.isFinite(v)) { next[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) {
        this._geo = next;
        this._geoEngaged = true;
        this._applySoon();
      }
    }
    return this.getGeopoliticalTension();
  }

  getGeopoliticalTension() { return { ...this._geo, engaged: this._geoEngaged }; }

  // ---------- Phase 8: Infrastruktur, Stadt, Kamera-Zoom ----------
  // setInfrastructureActivity({ railRatio, cityDensity, industrialUtilization }): alle optional, 0..1 geklemmt;
  // fehlend, NaN oder falscher Typ = bisheriger Wert (Teil-Update). Gibt den aktuellen Stand zurueck.
  setInfrastructureActivity(metrics) {
    if (!this._disposed && metrics && typeof metrics === "object") {
      const next = { ...this._infra };
      for (const k of INFRA_KEYS) {
        const v = metrics[k];
        if (typeof v === "number" && Number.isFinite(v)) next[k] = clamp(v, 0, 1);
      }
      this._infra = next;
      this._applySoon();
    }
    return this.getInfrastructureActivity();
  }

  getInfrastructureActivity() { return { ...this._infra }; }

  // setCameraZoom(normZoom): 0.0 = nah an Stadt/Provinz, 1.0 = weite Insel-Uebersicht, geklemmt.
  // Ungueltige Werte werden ignoriert. Gibt den wirksamen Wert zurueck.
  setCameraZoom(normZoom) {
    if (!this._disposed && typeof normZoom === "number" && Number.isFinite(normZoom)) {
      this._camZoom = clamp(normZoom, 0, 1);
      this._applySoon();
    }
    return this.getCameraZoom();
  }

  // Wirksamer Kamera-Zoom 0..1 (0 nah, 1 weit): explizit gesetzt, sonst aus updateFromSim({ zoom }) abgeleitet
  // (dort gilt die Studio-Konvention 1.2 weit .. 12 nah bzw. 0..1 mit 0 = weit).
  getCameraZoom() { return this._camZoom === null ? this._sim.far : this._camZoom; }

  // ---------- Steuerung ----------
  isMuted() { return this._muted; }

  unlock() {
    if (this._disposed) return false;
    const ctx = this._ensureContext();
    if (!ctx) return false;
    if (!this._offline && ctx.state === "suspended" && !this._muted) { try { ctx.resume(); } catch (e) {} }
    return true;
  }

  setMuted(m) {
    if (this._disposed) return this._muted;
    m = !!m;
    if (!m) {
      const ctx = this._ensureContext();
      if (!ctx) { this._muted = true; return true; }
      this._muted = false;
      this._clearSuspend();
      if (!this._offline && ctx.state === "suspended") { try { ctx.resume(); } catch (e) {} }
      this._applyMaster(0.08);
      this._startScheduler();
    } else {
      this._muted = true;
      if (this.ctx) {
        this._applyMaster(0.06);
        if (!this._offline) {
          this._clearSuspend();
          this._suspendTimer = setTimeout(() => {
            this._suspendTimer = null;
            if (this._muted && this.ctx && !this._disposed) {
              this._stopScheduler();
              try { const p = this.ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
            }
          }, 450);
        } else {
          this._stopScheduler();
        }
      }
    }
    return this._muted;
  }

  toggle() { this.setMuted(!this._muted); return this._muted; }

  setVolume(v) {
    if (typeof v !== "number" || !Number.isFinite(v)) return this._volume;
    this._volume = clamp(v, 0, 1);
    if (this.ctx && !this._muted) this._applyMaster(0.05);
    return this._volume;
  }

  getState() {
    return {
      muted: this._muted,
      volume: this._volume,
      master: this._master,
      unlocked: this._unlocked,
      disposed: this._disposed,
      hasContext: !!this.ctx,
      contextState: this.ctx ? this.ctx.state : "none",
      offline: this._offline,
      activeSfx: this._voices,
      sim: { ...this._sim },
      season: this._sim.season,
      weather: this._weather,
      weatherIntensity: this._weatherIntensity,
      epoch: this._epoch,
      infrastructure: { ...this._infra },
      cameraZoom: this.getCameraZoom(),
      cameraZoomExplicit: this._camZoom !== null,
      geopolitical: this.getGeopoliticalTension(),
      culturalMood: this.getCulturalMood(),
      financeMaritimeMood: this.getFinanceMaritimeMood(),
      demographicMood: this.getDemographicMood(),
      energyMood: this.getEnergyMood(),
      crisisMood: this.getCrisisMood(),
      infoMood: this.getInfoMood(),
      healthMood: this.getHealthMood(),
      justiceMood: this.getJusticeMood(),
      scienceMood: this.getScienceMood(),
    };
  }

  // ---------- Phase 7: Jahreszeit, Wetter, Epoche, Ereignisse ----------
  // setSeason(0..3 | "spring".."winter" | "fruehling".."herbst"): gleicher Zustand wie updateFromSim({ season })
  setSeason(season) {
    if (this._disposed) return this._sim.season;
    if (season === undefined || season === null) return this._sim.season;
    if (typeof season !== "number" && typeof season !== "string") return this._sim.season;
    if (typeof season === "number" && !Number.isFinite(season)) return this._sim.season;
    this._sim = { ...this._sim, season: seasonIndex(season) };
    this._applySoon();
    return this._sim.season;
  }

  getSeason() { return this._sim.season; }

  // setWeather(kind, intensity = 1): kind aus WEATHER_TYPES (tolerant), intensity 0..1 geklemmt
  setWeather(kind, intensity = 1) {
    if (this._disposed) return this._weather;
    const k = weatherKind(kind);
    if (k === null) return this._weather;
    let it = typeof intensity === "number" && Number.isFinite(intensity) ? clamp(intensity, 0, 1) : 1;
    this._weather = k;
    this._weatherIntensity = k === "none" ? 0 : it;
    this._applySoon();
    return this._weather;
  }

  getWeather() { return { kind: this._weather, intensity: this._weatherIntensity }; }

  // setEpoch(0..3 | Name): 0 Antike, 1 Mittelalter, 2 Industrie, 3 Moderne
  setEpoch(epoch) {
    if (this._disposed) return this._epoch;
    const e = epochIndexOf(epoch);
    if (e === null) return this._epoch;
    this._epoch = e;
    this._applySoon();
    return this._epoch;
  }

  getEpoch() { return this._epoch; }

  // playEvent(kind): Einstieg fuer Ereignis-Signale, gleiche Rate-Limits wie playSfx
  // playEvent(kind, intensity?): Einstieg fuer Ereignis-Signale, gleiche Rate-Limits wie playSfx;
  // intensity 0..1 optional (Standard 1), skaliert sanft mit 0.4 + 0.6 * intensity
  // Phase 15: statt der Zahl auch ein Options-Objekt { intensity } (playEvent(name, opts))
  playEvent(kind, intensity) { return this.playSfx(kind, intensity); }

  // playEventSfx(kind, intensity?): Alias fuer playEvent (Phase 13), gleiche Rate-Limits und Stumm-Regeln;
  // Phase 15: auch Options-Objekt { intensity }
  playEventSfx(kind, intensity) { return this.playEvent(kind, intensity); }

  _applySoon() {
    if (!this.ctx || !this._nodes) return;
    const now = this.ctx.currentTime;
    if (now - this._lastUpdate < 0.1 && !this._offline) {
      if (!this._pending) this._pending = setTimeout(() => { this._pending = null; this._lastUpdate = this.ctx ? this.ctx.currentTime : 0; this._applyAmbience(false); }, 100);
      return;
    }
    this._lastUpdate = now;
    this._applyAmbience(false);
  }

  dispose() {
    this._disposed = true;
    this._muted = true;
    this._clearSuspend();
    this._stopScheduler();
    const n = this._nodes;
    if (n) {
      for (const s of n.sources) { try { s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} }
      for (const x of n.all) { try { x.disconnect(); } catch (e) {} }
    }
    if (this.ctx && !this._extCtx && typeof this.ctx.close === "function") {
      try { const p = this.ctx.close(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    }
    this._nodes = null;
    this.ctx = null;
    this._unlocked = false;
    this._voices = 0;
  }

  // ---------- Graph ----------
  _ensureContext() {
    if (this._disposed) return null;
    if (this.ctx) return this.ctx;
    let ctx = this._extCtx;
    if (!ctx) {
      const AC = typeof globalThis !== "undefined" ? (globalThis.AudioContext || globalThis.webkitAudioContext) : null;
      if (!AC) return null;
      try { ctx = new AC(); this._createdContexts++; } catch (e) { return null; }
    }
    this.ctx = ctx;
    this._offline = (typeof globalThis.OfflineAudioContext !== "undefined" && ctx instanceof globalThis.OfflineAudioContext) || typeof ctx.startRendering === "function";
    this._buildGraph();
    this._unlocked = true;
    return ctx;
  }

  _buildGraph() {
    const ctx = this.ctx, all = [], sources = [];
    const mk = (x) => { all.push(x); return x; };
    const bus = mk(ctx.createGain()); bus.gain.value = 1;
    const ambBus = mk(ctx.createGain()); ambBus.gain.value = 0.9;
    const sfxBus = mk(ctx.createGain()); sfxBus.gain.value = 0.9;
    ambBus.connect(bus); sfxBus.connect(bus);

    const lp = mk(ctx.createBiquadFilter()); lp.type = "lowpass"; lp.frequency.value = 4800; lp.Q.value = 0.6;
    const comp = mk(ctx.createDynamicsCompressor());
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.2;
    const shaper = mk(ctx.createWaveShaper());
    const N = 4097, curve = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const x = (i / (N - 1)) * 2 - 1;
      curve[i] = LIMIT_CEIL * Math.tanh(x / LIMIT_CEIL);
    }
    shaper.curve = curve; shaper.oversample = "none";
    const master = mk(ctx.createGain()); master.gain.value = 0;
    bus.connect(lp); lp.connect(comp); comp.connect(shaper); shaper.connect(master); master.connect(ctx.destination);

    // Rausch-Buffer (einmal synthetisiert, 4 s, deterministisch)
    const sr = ctx.sampleRate, len = Math.floor(sr * 4);
    const buf = ctx.createBuffer(2, len, sr);
    let seed = 777;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let b = 0;
      for (let i = 0; i < len; i++) { const w = rnd(); b = 0.985 * b + 0.15 * w; d[i] = 0.55 * w * 0.4 + b * 1.2; }
      // Kreuzblende Anfang/Ende fuer nahtlose Schleife
      const xf = Math.floor(sr * 0.25);
      for (let i = 0; i < xf; i++) { const t = i / xf; d[i] = d[i] * t + d[len - xf + i] * (1 - t); }
    }
    const noise = (filterType, freq, q) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      const f = mk(ctx.createBiquadFilter()); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
      const g = mk(ctx.createGain()); g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(ambBus);
      try { s.start(0); } catch (e) {}
      sources.push(s);
      return { s, f, g };
    };
    // Ozean: tiefes, atmendes Rauschen
    const ocean = noise("lowpass", 420, 0.7);
    // Wind: hoeheres Bandrauschen
    const wind = noise("bandpass", 900, 0.8);
    const lfo = (rate, depth, target, base) => {
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = rate;
      const g = mk(ctx.createGain()); g.gain.value = depth;
      o.connect(g); g.connect(target);
      try { o.start(0); } catch (e) {}
      sources.push(o);
      return o;
    };
    // Atmen des Ozeans ~0.08 Hz, Wind ~0.05 Hz (Modulation auf Gain, Basis wird per setTarget gesetzt)
    lfo(0.08, 0.05, ocean.g.gain);
    lfo(0.05, 0.03, wind.g.gain);
    lfo(0.03, 180, ocean.f.frequency);
    lfo(0.041, 250, wind.f.frequency);

    // Zivilisations-Bett: Bordun D2/A2/D3 (Dreieck, warm gefiltert) + Quint-Streicher D3/A3
    const bedFilter = mk(ctx.createBiquadFilter()); bedFilter.type = "lowpass"; bedFilter.frequency.value = 500; bedFilter.Q.value = 0.5;
    const bedGain = mk(ctx.createGain()); bedGain.gain.value = 0;
    bedFilter.connect(bedGain); bedGain.connect(ambBus);
    const drone = (freq, type, level, detune) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune || 0;
      const g = mk(ctx.createGain()); g.gain.value = level;
      o.connect(g); g.connect(bedFilter);
      try { o.start(0); } catch (e) {}
      sources.push(o);
      return o;
    };
    drone(73.42, "triangle", 0.55, 0);
    drone(110.0, "sine", 0.35, 3);
    drone(146.83, "triangle", 0.22, -3);
    drone(220.0, "sine", 0.12, 4);
    lfo(0.06, 0.02, bedGain.gain);
    // Markt-/Industrie-Puls: leises, tiefpassgefiltertes Saegezahn-Schimmern (A4/E5), per LFO pulsierend
    const pulseFilter = mk(ctx.createBiquadFilter()); pulseFilter.type = "lowpass"; pulseFilter.frequency.value = 1400; pulseFilter.Q.value = 0.8;
    const pulseGain = mk(ctx.createGain()); pulseGain.gain.value = 0;
    pulseFilter.connect(pulseGain); pulseGain.connect(ambBus);
    const p1 = ctx.createOscillator(); p1.type = "sawtooth"; p1.frequency.value = 440;
    const p2 = ctx.createOscillator(); p2.type = "sawtooth"; p2.frequency.value = 659.25; p2.detune.value = 5;
    const pg2 = mk(ctx.createGain()); pg2.gain.value = 0.3;
    p1.connect(pulseFilter); p2.connect(pg2); pg2.connect(pulseFilter);
    const plfo = ctx.createOscillator(); plfo.type = "sine"; plfo.frequency.value = 1.6;
    const plfoG = mk(ctx.createGain()); plfoG.gain.value = 0;
    plfo.connect(plfoG); plfoG.connect(pulseGain.gain);
    for (const o of [p1, p2, plfo]) { try { o.start(0); } catch (e) {} sources.push(o); }
    lfo(0.02, 0.25, plfo.frequency);

    // Spannung: tiefes Grollen (55 Hz + 58.3 Hz Schwebung, leicht verzerrt durch Tiefpass) + Unterton
    const rumbleGain = mk(ctx.createGain()); rumbleGain.gain.value = 0;
    const rumbleF = mk(ctx.createBiquadFilter()); rumbleF.type = "lowpass"; rumbleF.frequency.value = 160; rumbleF.Q.value = 1.2;
    rumbleF.connect(rumbleGain); rumbleGain.connect(ambBus);
    const r1 = ctx.createOscillator(); r1.type = "sawtooth"; r1.frequency.value = 55;
    const r2 = ctx.createOscillator(); r2.type = "sine"; r2.frequency.value = 58.27;
    const r3 = ctx.createOscillator(); r3.type = "sine"; r3.frequency.value = 36.71;
    const rg3 = mk(ctx.createGain()); rg3.gain.value = 0.8;
    r1.connect(rumbleF); r2.connect(rumbleF); r3.connect(rg3); rg3.connect(rumbleF);
    const rlfo = ctx.createOscillator(); rlfo.type = "sine"; rlfo.frequency.value = 0.23;
    const rlfoG = mk(ctx.createGain()); rlfoG.gain.value = 0;
    rlfo.connect(rlfoG); rlfoG.connect(rumbleGain.gain);
    for (const o of [r1, r2, r3, rlfo]) { try { o.start(0); } catch (e) {} sources.push(o); }

    // ---- Phase 5 ----
    // Blockade: Hafen-/Nebelhorn-Unterbett, metallisch-dumpf (Quinte D2/A2 + inharmonischer Teilton, tiefpassgefiltert), langsames An-/Abschwellen
    const hornFilter = mk(ctx.createBiquadFilter()); hornFilter.type = "lowpass"; hornFilter.frequency.value = 320; hornFilter.Q.value = 0.9;
    const hornGain = mk(ctx.createGain()); hornGain.gain.value = 0;
    hornFilter.connect(hornGain); hornGain.connect(ambBus);
    const horn = (freq, type, level, detune) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune || 0;
      const g = mk(ctx.createGain()); g.gain.value = level;
      o.connect(g); g.connect(hornFilter);
      try { o.start(0); } catch (e) {}
      sources.push(o);
    };
    horn(73.42, "sawtooth", 0.35, -4);
    horn(110.0, "triangle", 0.3, 5);
    horn(202.7, "sine", 0.06, 0); // inharmonischer Teilton (~2.76 x D2) fuer metallischen Beiklang
    const hornSwell = ctx.createOscillator(); hornSwell.type = "sine"; hornSwell.frequency.value = 0.09;
    const hornSwellG = mk(ctx.createGain()); hornSwellG.gain.value = 0;
    hornSwell.connect(hornSwellG); hornSwellG.connect(hornGain.gain);
    try { hornSwell.start(0); } catch (e) {} sources.push(hornSwell);

    // Frontlinien / Nachschub: gedaempfte rhythmische Spannung, langsamer Puls (~0.8 Hz) auf tiefem, dumpfem Ton
    const frontFilter = mk(ctx.createBiquadFilter()); frontFilter.type = "lowpass"; frontFilter.frequency.value = 220; frontFilter.Q.value = 0.8;
    const frontGain = mk(ctx.createGain()); frontGain.gain.value = 0;
    frontFilter.connect(frontGain); frontGain.connect(ambBus);
    const fr1 = ctx.createOscillator(); fr1.type = "triangle"; fr1.frequency.value = 61.74; // B1
    const fr2 = ctx.createOscillator(); fr2.type = "sine"; fr2.frequency.value = 92.5; fr2.detune.value = -6; // F#2, kleiner Tritonus-Schatten
    const frg2 = mk(ctx.createGain()); frg2.gain.value = 0.25;
    fr1.connect(frontFilter); fr2.connect(frg2); frg2.connect(frontFilter);
    const frontPulse = ctx.createOscillator(); frontPulse.type = "sine"; frontPulse.frequency.value = 0.8;
    const frontPulseG = mk(ctx.createGain()); frontPulseG.gain.value = 0;
    frontPulse.connect(frontPulseG); frontPulseG.connect(frontGain.gain);
    for (const o of [fr1, fr2, frontPulse]) { try { o.start(0); } catch (e) {} sources.push(o); }

    // Migration: weiches, luftiges Streicher-/Wind-Motiv (Streicher A3/D4/E4 leicht verstimmt + Bandrauschen "Wind")
    const migFilter = mk(ctx.createBiquadFilter()); migFilter.type = "lowpass"; migFilter.frequency.value = 1200; migFilter.Q.value = 0.6;
    const migGain = mk(ctx.createGain()); migGain.gain.value = 0;
    migFilter.connect(migGain); migGain.connect(ambBus);
    const mig = (freq, detune, level) => {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = freq; o.detune.value = detune;
      const g = mk(ctx.createGain()); g.gain.value = level;
      o.connect(g); g.connect(migFilter);
      try { o.start(0); } catch (e) {} sources.push(o);
    };
    mig(220.0, -7, 0.3); mig(293.66, 6, 0.25); mig(329.63, -3, 0.18);
    const migWind = ctx.createBufferSource(); migWind.buffer = buf; migWind.loop = true;
    const migWindF = mk(ctx.createBiquadFilter()); migWindF.type = "bandpass"; migWindF.frequency.value = 1500; migWindF.Q.value = 0.7;
    const migWindG = mk(ctx.createGain()); migWindG.gain.value = 0.5;
    migWind.connect(migWindF); migWindF.connect(migWindG); migWindG.connect(migGain);
    try { migWind.start(0); } catch (e) {} sources.push(migWind);
    lfo(0.045, 0.015, migGain.gain);
    lfo(0.037, 400, migWindF.frequency);

    // ---- Phase 7 ----
    // Jahreszeiten-Faerbung: leiser Zusatzklang je Jahreszeit (Fruehling: heller Flageolett-Schimmer,
    // Sommer: warme Terz, Herbst: Quinte mit leichtem Tremolo, Winter: kuehler hoher Luftton)
    const seasonBus = mk(ctx.createGain()); seasonBus.gain.value = 1; seasonBus.connect(ambBus);
    const seasonG = [];
    const seasonVoice = (parts, lpFreq) => {
      const f = mk(ctx.createBiquadFilter()); f.type = "lowpass"; f.frequency.value = lpFreq; f.Q.value = 0.6;
      const g = mk(ctx.createGain()); g.gain.value = 0;
      f.connect(g); g.connect(seasonBus);
      for (const [freq, type, lvl, det] of parts) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = det || 0;
        const og = mk(ctx.createGain()); og.gain.value = lvl;
        o.connect(og); og.connect(f);
        try { o.start(0); } catch (e) {} sources.push(o);
      }
      seasonG.push(g);
      return g;
    };
    seasonVoice([[1318.5, "sine", 0.5, 0], [1174.66, "sine", 0.25, 4]], 4000);          // Fruehling
    seasonVoice([[369.99, "triangle", 0.45, -3], [440.0, "sine", 0.3, 3]], 1600);       // Sommer
    const autG = seasonVoice([[293.66, "triangle", 0.5, 0], [440.0, "triangle", 0.3, 5]], 1100); // Herbst
    const winAir = ctx.createBufferSource(); winAir.buffer = buf; winAir.loop = true;
    const winAirF = mk(ctx.createBiquadFilter()); winAirF.type = "highpass"; winAirF.frequency.value = 3200; winAirF.Q.value = 0.7;
    const winG = mk(ctx.createGain()); winG.gain.value = 0;
    winAir.connect(winAirF); winAirF.connect(winG); winG.connect(seasonBus);
    try { winAir.start(0); } catch (e) {} sources.push(winAir);
    seasonG.push(winG);
    const autTrem = ctx.createOscillator(); autTrem.type = "sine"; autTrem.frequency.value = 0.35;
    const autTremG = mk(ctx.createGain()); autTremG.gain.value = 0;
    autTrem.connect(autTremG); autTremG.connect(autG.gain);
    try { autTrem.start(0); } catch (e) {} sources.push(autTrem);

    // Wetter-Bett: je Wetterart ein eigener Zweig mit eigenem Gain (weich ueberblendet)
    const weatherBus = mk(ctx.createGain()); weatherBus.gain.value = 1; weatherBus.connect(ambBus);
    const wBranch = () => { const g = mk(ctx.createGain()); g.gain.value = 0; g.connect(weatherBus); return g; };
    const wNoise = (g, type, freq, q) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      const f = mk(ctx.createBiquadFilter()); f.type = type; f.frequency.value = freq; f.Q.value = q;
      s.connect(f); f.connect(g);
      try { s.start(0); } catch (e) {} sources.push(s);
      return f;
    };
    const wOsc = (g, freq, type, lvl, det) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = det || 0;
      const og = mk(ctx.createGain()); og.gain.value = lvl;
      o.connect(og); og.connect(g);
      try { o.start(0); } catch (e) {} sources.push(o);
      return o;
    };
    // Duerre: trockener, warmer Schimmer (hohe, leicht schwebende Sinus-Terzen + feines trockenes Rauschen)
    const droughtG = wBranch();
    wOsc(droughtG, 1760.0, "sine", 0.35, 0); wOsc(droughtG, 2217.46, "sine", 0.18, 6); wOsc(droughtG, 2637.0, "sine", 0.10, -5);
    const droughtNF = wNoise(droughtG, "bandpass", 4200, 1.2);
    const droughtTrem = ctx.createOscillator(); droughtTrem.type = "sine"; droughtTrem.frequency.value = 0.21;
    const droughtTremG = mk(ctx.createGain()); droughtTremG.gain.value = 0;
    droughtTrem.connect(droughtTremG); droughtTremG.connect(droughtG.gain);
    try { droughtTrem.start(0); } catch (e) {} sources.push(droughtTrem);
    // Sturmflut: gefiltertes Sturm-/Regenrauschen, boeig moduliert, mit tiefem Grollen
    const stormG = wBranch();
    const stormF = wNoise(stormG, "lowpass", 900, 0.8);
    const stormRainG = mk(ctx.createGain()); stormRainG.gain.value = 0.35; stormRainG.connect(stormG);
    const stormRain = ctx.createBufferSource(); stormRain.buffer = buf; stormRain.loop = true;
    const stormRainF = mk(ctx.createBiquadFilter()); stormRainF.type = "bandpass"; stormRainF.frequency.value = 3000; stormRainF.Q.value = 0.6;
    stormRain.connect(stormRainF); stormRainF.connect(stormRainG);
    try { stormRain.start(0); } catch (e) {} sources.push(stormRain);
    wOsc(stormG, 48.0, "sine", 0.5, 0);
    const gustLfo = ctx.createOscillator(); gustLfo.type = "sine"; gustLfo.frequency.value = 0.13;
    const gustLfoG = mk(ctx.createGain()); gustLfoG.gain.value = 0;
    gustLfo.connect(gustLfoG); gustLfoG.connect(stormG.gain);
    const gustLfo2 = ctx.createOscillator(); gustLfo2.type = "sine"; gustLfo2.frequency.value = 0.071;
    const gustLfo2G = mk(ctx.createGain()); gustLfo2G.gain.value = 350;
    gustLfo2.connect(gustLfo2G); gustLfo2G.connect(stormF.frequency);
    for (const o of [gustLfo, gustLfo2]) { try { o.start(0); } catch (e) {} sources.push(o); }
    // Kaeltewelle: kuehler, hoher Wind (Bandpass ~2 kHz), langsam wandernd
    const coldG = wBranch();
    const coldF = wNoise(coldG, "bandpass", 2100, 1.4);
    wNoise(coldG, "highpass", 5000, 0.7);
    lfo(0.06, 500, coldF.frequency);
    const coldLfo = ctx.createOscillator(); coldLfo.type = "sine"; coldLfo.frequency.value = 0.09;
    const coldLfoG = mk(ctx.createGain()); coldLfoG.gain.value = 0;
    coldLfo.connect(coldLfoG); coldLfoG.connect(coldG.gain);
    try { coldLfo.start(0); } catch (e) {} sources.push(coldLfo);
    // Rekordernte: weiche, warme Brise (tiefes Bandrauschen) + ruhiger Dur-Schimmer
    const harvestG = wBranch();
    const harvF = wNoise(harvestG, "bandpass", 650, 0.6);
    wOsc(harvestG, 587.33, "sine", 0.22, 0); wOsc(harvestG, 739.99, "sine", 0.14, 3); wOsc(harvestG, 880.0, "sine", 0.10, -3);
    lfo(0.05, 180, harvF.frequency);

    // Epochen-Klangfarbe: vier leise Faerbungs-Stimmen, ueberblendet nach Epoche
    const epochBus = mk(ctx.createGain()); epochBus.gain.value = 1; epochBus.connect(ambBus);
    const epochG = [];
    const eBranch = () => { const g = mk(ctx.createGain()); g.gain.value = 0; g.connect(epochBus); epochG.push(g); return g; };
    // 0 Antike: warmer Flageolett-/Floeten-Oberton (D5/A5 Sinus, langsam atmend)
    const ep0 = eBranch();
    wOsc(ep0, 587.33, "sine", 0.5, 0); wOsc(ep0, 880.0, "sine", 0.22, 3); wOsc(ep0, 1174.66, "sine", 0.12, 0);
    lfo(0.07, 0.0, ep0.gain);
    // 1 Mittelalter: offene Quinten/Laute (D3/A3/D4 Saegezahn, dunkel gefiltert)
    const ep1 = eBranch();
    const ep1F = mk(ctx.createBiquadFilter()); ep1F.type = "lowpass"; ep1F.frequency.value = 900; ep1F.Q.value = 0.7;
    ep1F.connect(ep1);
    for (const [fr, lv, dt] of [[146.83, 0.45, -4], [220.0, 0.35, 4], [293.66, 0.2, 0]]) {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = fr; o.detune.value = dt;
      const og = mk(ctx.createGain()); og.gain.value = lv; o.connect(og); og.connect(ep1F);
      try { o.start(0); } catch (e) {} sources.push(o);
    }
    // 2 Industrie: rhythmisch-metallische Akzente (inharmonische Teiltoene, Puls ~2.2 Hz)
    const ep2 = eBranch();
    const ep2F = mk(ctx.createBiquadFilter()); ep2F.type = "bandpass"; ep2F.frequency.value = 1300; ep2F.Q.value = 1.1;
    ep2F.connect(ep2);
    for (const [fr, lv] of [[523.25, 0.3], [1463.0, 0.18], [2793.8, 0.08]]) {
      const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = fr;
      const og = mk(ctx.createGain()); og.gain.value = lv; o.connect(og); og.connect(ep2F);
      try { o.start(0); } catch (e) {} sources.push(o);
    }
    const ep2Pulse = ctx.createOscillator(); ep2Pulse.type = "sine"; ep2Pulse.frequency.value = 2.2;
    const ep2PulseG = mk(ctx.createGain()); ep2PulseG.gain.value = 0;
    ep2Pulse.connect(ep2PulseG); ep2PulseG.connect(ep2.gain);
    try { ep2Pulse.start(0); } catch (e) {} sources.push(ep2Pulse);
    // 3 Moderne: weiches Synth-Pad (D3/F3/A3/E4, verstimmt, warmer Tiefpass)
    const ep3 = eBranch();
    const ep3F = mk(ctx.createBiquadFilter()); ep3F.type = "lowpass"; ep3F.frequency.value = 1100; ep3F.Q.value = 0.5;
    ep3F.connect(ep3);
    for (const [fr, lv, dt] of [[146.83, 0.35, -6], [174.61, 0.25, 5], [220.0, 0.3, -3], [329.63, 0.18, 7]]) {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = fr; o.detune.value = dt;
      const og = mk(ctx.createGain()); og.gain.value = lv; o.connect(og); og.connect(ep3F);
      try { o.start(0); } catch (e) {} sources.push(o);
    }
    lfo(0.04, 250, ep3F.frequency);

    // ---- Phase 8 ----
    // Zoom-Busse: ohne setCameraZoom beide 1 (Phase-7-Klang unveraendert). Mit setCameraZoom:
    // nah = lokale Details klarer, Wind/Meer/Epoche etwas leiser; weit = umgekehrt.
    const farBus = mk(ctx.createGain()); farBus.gain.value = 1; farBus.connect(ambBus);   // Ozean, Wind, Epochen-Flaeche
    const nearBus = mk(ctx.createGain()); nearBus.gain.value = 1; nearBus.connect(ambBus); // Infrastruktur/Stadt
    ocean.g.disconnect(); ocean.g.connect(farBus);
    wind.g.disconnect(); wind.g.connect(farBus);
    epochBus.disconnect(); epochBus.connect(farBus);
    const nBranch = () => { const g = mk(ctx.createGain()); g.gain.value = 0; g.connect(nearBus); return g; };
    const nNoise = (dst, type, freq, q, lvl) => {
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = mk(ctx.createBiquadFilter()); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = mk(ctx.createGain()); g.gain.value = lvl;
      src.connect(f); f.connect(g); g.connect(dst);
      try { src.start(0); } catch (e) {} sources.push(src);
      return f;
    };
    const nOsc = (dst, freq, type, lvl, det) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = det || 0;
      const g = mk(ctx.createGain()); g.gain.value = lvl;
      o.connect(g); g.connect(dst);
      try { o.start(0); } catch (e) {} sources.push(o);
      return o;
    };
    // Eisenbahn-Puls: tiefpassgefiltertes Gleis-Murmeln (tiefes Rauschen + dumpfer Ton) und leiser Dampf-Hauch,
    // rhythmisch mit ~1.4 Hz (Radschlag-Paare) moduliert
    const railG = nBranch();
    const railF = mk(ctx.createBiquadFilter()); railF.type = "lowpass"; railF.frequency.value = 260; railF.Q.value = 0.7;
    railF.connect(railG);
    nNoise(railF, "lowpass", 180, 0.8, 0.9);
    nOsc(railF, 55.0, "triangle", 0.35, 0);
    nNoise(railG, "bandpass", 2400, 1.0, 0.05); // Dampf-Hauch, sehr leise
    const railPulse = ctx.createOscillator(); railPulse.type = "sine"; railPulse.frequency.value = 1.4;
    const railPulseG = mk(ctx.createGain()); railPulseG.gain.value = 0;
    railPulse.connect(railPulseG); railPulseG.connect(railG.gain);
    const railPulse2 = ctx.createOscillator(); railPulse2.type = "sine"; railPulse2.frequency.value = 2.8;
    const railPulse2G = mk(ctx.createGain()); railPulse2G.gain.value = 0;
    railPulse2.connect(railPulse2G); railPulse2G.connect(railG.gain);
    for (const o of [railPulse, railPulse2]) { try { o.start(0); } catch (e) {} sources.push(o); }
    // Stadt-Atmosphaere: warmes, bandgefiltertes Markt-/Alltags-Rauschen, langsam atmend
    const cityG = nBranch();
    const cityF = nNoise(cityG, "bandpass", 750, 0.7, 1.0);
    nNoise(cityG, "bandpass", 1600, 1.2, 0.25);
    lfo(0.07, 160, cityF.frequency);
    const citySwell = ctx.createOscillator(); citySwell.type = "sine"; citySwell.frequency.value = 0.11;
    const citySwellG = mk(ctx.createGain()); citySwellG.gain.value = 0;
    citySwell.connect(citySwellG); citySwellG.connect(cityG.gain);
    try { citySwell.start(0); } catch (e) {} sources.push(citySwell);
    // Industrie-Unterton: weiches Werkstatt-/Maschinen-Brummen (A1/A2/E2, tiefpassgefiltert), langsamer Maschinentakt
    const indG = nBranch();
    const indF = mk(ctx.createBiquadFilter()); indF.type = "lowpass"; indF.frequency.value = 240; indF.Q.value = 0.8;
    indF.connect(indG);
    nOsc(indF, 55.0, "triangle", 0.5, 0);
    nOsc(indF, 110.0, "sawtooth", 0.18, 6);
    nOsc(indF, 82.41, "sine", 0.25, -4);
    nNoise(indF, "bandpass", 320, 1.5, 0.3);
    const indPulse = ctx.createOscillator(); indPulse.type = "sine"; indPulse.frequency.value = 0.9;
    const indPulseG = mk(ctx.createGain()); indPulseG.gain.value = 0;
    indPulse.connect(indPulseG); indPulseG.connect(indG.gain);
    try { indPulse.start(0); } catch (e) {} sources.push(indPulse);

    // ---- Phase 9 ----
    // Alle Phase-9-Zweige starten mit Gain 0 und bleiben 0, solange setGeopoliticalTension nie aufgerufen wurde.
    const geoBus = mk(ctx.createGain()); geoBus.gain.value = 1; geoBus.connect(ambBus);
    const gBranch = () => { const g = mk(ctx.createGain()); g.gain.value = 0; g.connect(geoBus); return g; };
    // Krieg: tiefe, tiefpassgefilterte Pauken-/Trommel-Pulsation (~1,1 Hz) auf D1/D2 plus leichte harmonische
    // Spannung (kleiner Sekund-Schatten Es2 gegen D2, sehr leise)
    const warG = gBranch();
    const warF = mk(ctx.createBiquadFilter()); warF.type = "lowpass"; warF.frequency.value = 150; warF.Q.value = 0.9;
    warF.connect(warG);
    nOsc(warF, 36.71, "sine", 0.6, 0);
    nOsc(warF, 73.42, "triangle", 0.35, 0);
    nOsc(warF, 77.78, "sine", 0.10, 0); // Es2: leichte harmonische Spannung
    const warPulse = ctx.createOscillator(); warPulse.type = "sine"; warPulse.frequency.value = 1.1;
    const warPulseG = mk(ctx.createGain()); warPulseG.gain.value = 0;
    warPulse.connect(warPulseG); warPulseG.connect(warG.gain);
    try { warPulse.start(0); } catch (e) {} sources.push(warPulse);
    // Buendnisse: warme, offene Quint-/Oktav-Obertone D4/A4/D5 (Sinus/Dreieck), sehr langsam atmend
    const allyG = gBranch();
    const allyF = mk(ctx.createBiquadFilter()); allyF.type = "lowpass"; allyF.frequency.value = 1800; allyF.Q.value = 0.5;
    allyF.connect(allyG);
    nOsc(allyF, 293.66, "sine", 0.5, 0);
    nOsc(allyF, 440.0, "triangle", 0.22, 2);
    nOsc(allyF, 587.33, "sine", 0.16, -2);
    const allyBreath = ctx.createOscillator(); allyBreath.type = "sine"; allyBreath.frequency.value = 0.07;
    const allyBreathG = mk(ctx.createGain()); allyBreathG.gain.value = 0;
    allyBreath.connect(allyBreathG); allyBreathG.connect(allyG.gain);
    try { allyBreath.start(0); } catch (e) {} sources.push(allyBreath);
    // Institutionen: ruhige, klare Resonanz (A4 Sinus + leiser Oktav-Oberton A5); bei geringer Stabilitaet
    // kommt ein leicht verstimmter Partner (Schwebung ~2,3 Hz) und eine unruhigere Modulation (~0,9 Hz) dazu
    const instG = gBranch();
    nOsc(instG, 440.0, "sine", 0.6, 0);
    nOsc(instG, 880.0, "sine", 0.12, 0);
    const instBeatG = mk(ctx.createGain()); instBeatG.gain.value = 0;
    const instBeat = ctx.createOscillator(); instBeat.type = "sine"; instBeat.frequency.value = 442.3;
    instBeat.connect(instBeatG); instBeatG.connect(instG);
    try { instBeat.start(0); } catch (e) {} sources.push(instBeat);
    const instTrem = ctx.createOscillator(); instTrem.type = "sine"; instTrem.frequency.value = 0.9;
    const instTremG = mk(ctx.createGain()); instTremG.gain.value = 0;
    instTrem.connect(instTremG); instTremG.connect(instG.gain);
    try { instTrem.start(0); } catch (e) {} sources.push(instTrem);

    // ---- Phase 10 ----
    // Alle Phase-10-Zweige starten mit Gain 0 und bleiben 0, solange setCulturalMood nie aufgerufen wurde.
    const cultBus = mk(ctx.createGain()); cultBus.gain.value = 1; cultBus.connect(ambBus);
    const cBranch = () => { const g = mk(ctx.createGain()); g.gain.value = 0; g.connect(cultBus); return g; };
    // Bildung (literacy): klare, helle Oberton-Klangfarbe, kristalline Resonanz D6/A6/D7/Fis7 (Sinus, leise
    // Dreieck-Anteile), sanft gefiltert, sehr langsames Schimmern (~0,09 Hz)
    const litG = cBranch();
    const litF = mk(ctx.createBiquadFilter()); litF.type = "lowpass"; litF.frequency.value = 5200; litF.Q.value = 0.5;
    litF.connect(litG);
    nOsc(litF, 1174.66, "sine", 0.5, 0);
    nOsc(litF, 1760.0, "sine", 0.28, 3);
    nOsc(litF, 2349.32, "triangle", 0.10, -2);
    nOsc(litF, 2959.96, "sine", 0.06, 4);
    const litShim = ctx.createOscillator(); litShim.type = "sine"; litShim.frequency.value = 0.09;
    const litShimG = mk(ctx.createGain()); litShimG.gain.value = 0;
    litShim.connect(litShimG); litShimG.connect(litG.gain);
    try { litShim.start(0); } catch (e) {} sources.push(litShim);
    // Oekologie gesund: organische, luftige Natur-Textur (Blatt-/Wiesenrauschen, Bandpass ~1,8 kHz, langsam
    // wandernd) mit warmem Naturton A4/E5
    const ecoHiG = cBranch();
    const ecoHiF = nNoise(ecoHiG, "bandpass", 1800, 0.8, 1.0);
    nNoise(ecoHiG, "highpass", 4200, 0.7, 0.12);
    nOsc(ecoHiG, 440.0, "sine", 0.25, 0);
    nOsc(ecoHiG, 659.25, "sine", 0.12, 3);
    lfo(0.05, 450, ecoHiF.frequency);
    const ecoSwell = ctx.createOscillator(); ecoSwell.type = "sine"; ecoSwell.frequency.value = 0.06;
    const ecoSwellG = mk(ctx.createGain()); ecoSwellG.gain.value = 0;
    ecoSwell.connect(ecoSwellG); ecoSwellG.connect(ecoHiG.gain);
    try { ecoSwell.start(0); } catch (e) {} sources.push(ecoSwell);
    // Oekologie belastet: leicht gedaempfte, dumpfe Textur (tiefpassgefiltertes Rauschen ~320 Hz) mit
    // mattem, leicht truebem Unterton D3/Es3 (kleine Sekunde, sehr leise)
    const ecoLoG = cBranch();
    const ecoLoF = mk(ctx.createBiquadFilter()); ecoLoF.type = "lowpass"; ecoLoF.frequency.value = 320; ecoLoF.Q.value = 0.7;
    ecoLoF.connect(ecoLoG);
    nNoise(ecoLoF, "lowpass", 400, 0.8, 1.0);
    nOsc(ecoLoF, 146.83, "triangle", 0.3, 0);
    nOsc(ecoLoF, 155.56, "sine", 0.12, 0);
    // Goldenes Zeitalter: warmes, ruhiges harmonisches Leitmotiv (Dur-Akkord D3/Fis3/A3/D4, Dreieck/Sinus,
    // warm gefiltert), sehr langsam atmend (~0,045 Hz), nie aufdringlich
    const goldG = cBranch();
    const goldF = mk(ctx.createBiquadFilter()); goldF.type = "lowpass"; goldF.frequency.value = 1300; goldF.Q.value = 0.5;
    goldF.connect(goldG);
    nOsc(goldF, 146.83, "triangle", 0.4, 0);
    nOsc(goldF, 185.0, "sine", 0.3, -3);
    nOsc(goldF, 220.0, "triangle", 0.28, 3);
    nOsc(goldF, 293.66, "sine", 0.22, 0);
    nOsc(goldF, 369.99, "sine", 0.08, 2);
    const goldBreath = ctx.createOscillator(); goldBreath.type = "sine"; goldBreath.frequency.value = 0.045;
    const goldBreathG = mk(ctx.createGain()); goldBreathG.gain.value = 0;
    goldBreath.connect(goldBreathG); goldBreathG.connect(goldG.gain);
    try { goldBreath.start(0); } catch (e) {} sources.push(goldBreath);

    // ---- Phase 11 ----
    // Alle Phase-11-Zweige starten mit Gain 0 und bleiben 0, solange setFinanceMaritimeMood nie aufgerufen wurde.
    const finBus = mk(ctx.createGain()); finBus.gain.value = 1; finBus.connect(ambBus);
    const fBranch = () => { const g = mk(ctx.createGain()); g.gain.value = 0; g.connect(finBus); return g; };
    // Seehandel (maritimeActivity): sanftes, luftiges Hafen-/Meeres-Fluestern (Bandpass-Rauschen ~1,1 kHz,
    // langsam wandernd, plus leiser hoher Gischt-Hauch) mit dezenten warmen Holz-/Messing-Resonanzen
    // (A3/E4/A4, Dreieck/Sinus, warm gefiltert), langsam atmend wie Wellen (~0,07 Hz)
    const marG = fBranch();
    const marF = nNoise(marG, "bandpass", 1100, 0.6, 1.0);
    nNoise(marG, "highpass", 3600, 0.7, 0.08);
    lfo(0.045, 300, marF.frequency);
    const marR = mk(ctx.createBiquadFilter()); marR.type = "lowpass"; marR.frequency.value = 1200; marR.Q.value = 0.6;
    marR.connect(marG);
    nOsc(marR, 220.0, "triangle", 0.30, 0);
    nOsc(marR, 329.63, "sine", 0.20, 4);
    nOsc(marR, 440.0, "triangle", 0.10, -3);
    const marSwell = ctx.createOscillator(); marSwell.type = "sine"; marSwell.frequency.value = 0.07;
    const marSwellG = mk(ctx.createGain()); marSwellG.gain.value = 0;
    marSwell.connect(marSwellG); marSwellG.connect(marG.gain);
    try { marSwell.start(0); } catch (e) {} sources.push(marSwell);
    // Bankenstress (bankStress): subtiler tiefer Puls (A1/A2, tiefpassgefiltert, ~0,8 Hz Herzschlag) mit
    // leichter harmonischer Spannung (kleiner Sekund-Schatten B1 gegen A1, sehr leise)
    const bankG = fBranch();
    const bankF = mk(ctx.createBiquadFilter()); bankF.type = "lowpass"; bankF.frequency.value = 200; bankF.Q.value = 0.9;
    bankF.connect(bankG);
    nOsc(bankF, 55.0, "sine", 0.6, 0);
    nOsc(bankF, 110.0, "triangle", 0.28, 0);
    nOsc(bankF, 58.27, "sine", 0.14, 0); // B1: leichte harmonische Spannung
    const bankPulse = ctx.createOscillator(); bankPulse.type = "sine"; bankPulse.frequency.value = 0.8;
    const bankPulseG = mk(ctx.createGain()); bankPulseG.gain.value = 0;
    bankPulse.connect(bankPulseG); bankPulseG.connect(bankG.gain);
    try { bankPulse.start(0); } catch (e) {} sources.push(bankPulse);
    // Technologie (techProgress): klare, moderne harmonische Oberton-Akzente (E5/B5/E6/Fis6, Sinus, leise
    // Dreieck-Anteile), sanft gefiltert, leichtes Schimmern (~0,13 Hz)
    const techG = fBranch();
    const techF = mk(ctx.createBiquadFilter()); techF.type = "lowpass"; techF.frequency.value = 6000; techF.Q.value = 0.5;
    techF.connect(techG);
    nOsc(techF, 659.25, "sine", 0.45, 0);
    nOsc(techF, 987.77, "sine", 0.30, 2);
    nOsc(techF, 1318.51, "triangle", 0.12, -2);
    nOsc(techF, 1479.98, "sine", 0.06, 3);
    const techShim = ctx.createOscillator(); techShim.type = "sine"; techShim.frequency.value = 0.13;
    const techShimG = mk(ctx.createGain()); techShimG.gain.value = 0;
    techShim.connect(techShimG); techShimG.connect(techG.gain);
    try { techShim.start(0); } catch (e) {} sources.push(techShim);

    // ---- Phase 12 ----
    // Alle Phase-12-Zweige starten mit Gain 0 und bleiben 0, solange setDemographicMood nie aufgerufen wurde.
    const demoBus = mk(ctx.createGain()); demoBus.gain.value = 1; demoBus.connect(ambBus);
    const dBranch = () => { const g = mk(ctx.createGain()); g.gain.value = 0; g.connect(demoBus); return g; };
    // Stereo-Panner mit Fallback: fehlt createStereoPanner, wird direkt verbunden (kein Pan, sonst gleich)
    const panNode = () => {
      if (typeof ctx.createStereoPanner !== "function") return null;
      try { const p = mk(ctx.createStereoPanner()); p.pan.value = 0; return p; } catch (e) { return null; }
    };
    // Urbanisierung (urbanization): warmes, fernes Stadt-Summen (tiefpassgefiltertes Rauschen ~300 Hz plus
    // leiser Grundton D2/A2/D3, Dreieck/Sinus) mit dezenten harmonischen Glocken-Obertoenen (D6, A6, D7,
    // leise, bandpassgefiltert), sehr langsam atmend (~0,05 Hz), subtil
    const urbG = dBranch();
    const urbF = mk(ctx.createBiquadFilter()); urbF.type = "lowpass"; urbF.frequency.value = 420; urbF.Q.value = 0.6;
    urbF.connect(urbG);
    nNoise(urbF, "lowpass", 300, 0.7, 1.0);
    nOsc(urbF, 73.42, "sine", 0.35, 0);
    nOsc(urbF, 110.0, "triangle", 0.22, 2);
    nOsc(urbF, 146.83, "sine", 0.14, -3);
    const urbBell = mk(ctx.createBiquadFilter()); urbBell.type = "bandpass"; urbBell.frequency.value = 1900; urbBell.Q.value = 0.7;
    urbBell.connect(urbG);
    nOsc(urbBell, 1174.66, "sine", 0.10, 0);
    nOsc(urbBell, 1760.0, "sine", 0.06, 3);
    nOsc(urbBell, 2349.32, "sine", 0.03, -2);
    const urbBreath = ctx.createOscillator(); urbBreath.type = "sine"; urbBreath.frequency.value = 0.05;
    const urbBreathG = mk(ctx.createGain()); urbBreathG.gain.value = 0;
    urbBreath.connect(urbBreathG); urbBreathG.connect(urbG.gain);
    try { urbBreath.start(0); } catch (e) {} sources.push(urbBreath);
    // Soziale Spannung (socialTension): gedaempfte, rhythmisch-tiefe Unruhe-Pulse im unteren Mittenbereich
    // (G2/D3/G3, Dreieck/Sinus, Tiefpass 600 Hz), Puls ~1,3 Hz mit leisem Gegenpuls, dazu ein matter
    // Moll-Schatten B2 gegen A2 (sehr leise)
    const socG = dBranch();
    const socF = mk(ctx.createBiquadFilter()); socF.type = "lowpass"; socF.frequency.value = 600; socF.Q.value = 0.8;
    socF.connect(socG);
    nOsc(socF, 98.0, "triangle", 0.45, 0);
    nOsc(socF, 146.83, "triangle", 0.30, 3);
    nOsc(socF, 196.0, "sine", 0.18, -2);
    nOsc(socF, 116.54, "sine", 0.10, 0); // B2: matter Moll-Schatten
    const socPulse = ctx.createOscillator(); socPulse.type = "sine"; socPulse.frequency.value = 1.3;
    const socPulseG = mk(ctx.createGain()); socPulseG.gain.value = 0;
    socPulse.connect(socPulseG); socPulseG.connect(socG.gain);
    try { socPulse.start(0); } catch (e) {} sources.push(socPulse);
    const socPulse2 = ctx.createOscillator(); socPulse2.type = "triangle"; socPulse2.frequency.value = 0.65;
    const socPulse2G = mk(ctx.createGain()); socPulse2G.gain.value = 0;
    socPulse2.connect(socPulse2G); socPulse2G.connect(socG.gain);
    try { socPulse2.start(0); } catch (e) {} sources.push(socPulse2);
    // Migration (migrationIntensity): weiche, langsam wandernde Stereo-Wind-/Streicher-Textur
    // (Bandpass-Rauschen ~800 Hz, langsam gleitend, plus Streicher-Flaeche D4/A4/E5, Saegezahn/Dreieck,
    // warm gefiltert), per StereoPanner mit langsamer LFO-Pan-Modulation (~0,035 Hz) von links nach rechts
    const migDG = dBranch();
    const migPan = panNode();
    const migIn = migPan || migDG;
    if (migPan) migPan.connect(migDG);
    const migDF = mk(ctx.createBiquadFilter()); migDF.type = "lowpass"; migDF.frequency.value = 2200; migDF.Q.value = 0.5;
    migDF.connect(migIn);
    const migDWindF = nNoise(migDF, "bandpass", 800, 0.7, 0.9);
    lfo(0.028, 220, migDWindF.frequency);
    nOsc(migDF, 293.66, "sawtooth", 0.16, -5);
    nOsc(migDF, 440.0, "triangle", 0.22, 4);
    nOsc(migDF, 659.25, "sawtooth", 0.08, -3);
    const migDSwell = ctx.createOscillator(); migDSwell.type = "sine"; migDSwell.frequency.value = 0.06;
    const migDSwellG = mk(ctx.createGain()); migDSwellG.gain.value = 0;
    migDSwell.connect(migDSwellG); migDSwellG.connect(migDG.gain);
    try { migDSwell.start(0); } catch (e) {} sources.push(migDSwell);
    if (migPan) lfo(0.035, 0.8, migPan.pan);

    // ---- Phase 13 ----
    // Alle Phase-13-Zweige starten mit Gain 0 und bleiben 0, solange setEnergyMood nie aufgerufen wurde.
    const energyBus = mk(ctx.createGain()); energyBus.gain.value = 1; energyBus.connect(ambBus);
    const enBranch = () => { const g = mk(ctx.createGain()); g.gain.value = 0; g.connect(energyBus); return g; };
    // Netzlast (gridLoad): sehr dezentes, warmes 50-Hz-Transformator-/Turbinen-Surren (50 Hz Grundton plus
    // leise 100-Hz- und 150-Hz-Harmonische, tiefpassgefiltert), sehr langsam atmend (~0,04 Hz), subtil
    const gridG = enBranch();
    const gridF = mk(ctx.createBiquadFilter()); gridF.type = "lowpass"; gridF.frequency.value = 240; gridF.Q.value = 0.7;
    gridF.connect(gridG);
    nOsc(gridF, 50.0, "sine", 0.7, 0);
    nOsc(gridF, 100.0, "triangle", 0.22, 0);
    nOsc(gridF, 150.0, "sine", 0.10, 0);
    const gridBreath = ctx.createOscillator(); gridBreath.type = "sine"; gridBreath.frequency.value = 0.04;
    const gridBreathG = mk(ctx.createGain()); gridBreathG.gain.value = 0;
    gridBreath.connect(gridBreathG); gridBreathG.connect(gridG.gain);
    try { gridBreath.start(0); } catch (e) {} sources.push(gridBreath);
    // Sauberer Anteil (cleanShare): luftige, klare Wind-/Wasser-Obertoene (Bandpass-Rauschen ~2,6 kHz, langsam
    // wandernd, leiser hoher Luft-Hauch) mit klaren harmonischen Toenen A5/E6/A6, sanft schimmernd (~0,11 Hz)
    const cleanG = enBranch();
    const cleanF = nNoise(cleanG, "bandpass", 2600, 0.7, 1.0);
    nNoise(cleanG, "highpass", 5200, 0.7, 0.10);
    lfo(0.035, 600, cleanF.frequency);
    const cleanT = mk(ctx.createBiquadFilter()); cleanT.type = "lowpass"; cleanT.frequency.value = 6000; cleanT.Q.value = 0.5;
    cleanT.connect(cleanG);
    nOsc(cleanT, 880.0, "sine", 0.30, 0);
    nOsc(cleanT, 1318.51, "sine", 0.18, 3);
    nOsc(cleanT, 1760.0, "sine", 0.10, -2);
    const cleanShim = ctx.createOscillator(); cleanShim.type = "sine"; cleanShim.frequency.value = 0.11;
    const cleanShimG = mk(ctx.createGain()); cleanShimG.gain.value = 0;
    cleanShim.connect(cleanShimG); cleanShimG.connect(cleanG.gain);
    try { cleanShim.start(0); } catch (e) {} sources.push(cleanShim);
    // Blackout-Risiko (blackoutRisk, erst > 0.35): gedaempftes, nervoeses Relais-Knistern (Bandpass-Rauschen
    // ~1,9 kHz, unregelmaessig moduliert durch zwei nicht harmonische LFOs ~6,3 Hz und ~9,7 Hz) und leichter
    // Spannungsabfall (50-Hz-Surren mit langsamer Absack-Modulation ~0,45 Hz, Tiefpass 200 Hz)
    const blackG = enBranch();
    const crackF = nNoise(blackG, "bandpass", 1900, 1.4, 1.0);
    const crackMod = mk(ctx.createGain()); crackMod.gain.value = 1;
    crackF.disconnect(); crackF.connect(crackMod); crackMod.connect(blackG);
    const crackLfo1 = ctx.createOscillator(); crackLfo1.type = "square"; crackLfo1.frequency.value = 6.3;
    const crackLfo1G = mk(ctx.createGain()); crackLfo1G.gain.value = 0;
    crackLfo1.connect(crackLfo1G); crackLfo1G.connect(crackMod.gain);
    try { crackLfo1.start(0); } catch (e) {} sources.push(crackLfo1);
    const crackLfo2 = ctx.createOscillator(); crackLfo2.type = "triangle"; crackLfo2.frequency.value = 9.7;
    const crackLfo2G = mk(ctx.createGain()); crackLfo2G.gain.value = 0;
    crackLfo2.connect(crackLfo2G); crackLfo2G.connect(crackMod.gain);
    try { crackLfo2.start(0); } catch (e) {} sources.push(crackLfo2);
    const sagG = enBranch();
    const sagF = mk(ctx.createBiquadFilter()); sagF.type = "lowpass"; sagF.frequency.value = 200; sagF.Q.value = 0.7;
    sagF.connect(sagG);
    nOsc(sagF, 50.0, "triangle", 0.6, 0);
    nOsc(sagF, 100.0, "sine", 0.15, 0);
    const sagLfo = ctx.createOscillator(); sagLfo.type = "sine"; sagLfo.frequency.value = 0.45;
    const sagLfoG = mk(ctx.createGain()); sagLfoG.gain.value = 0;
    sagLfo.connect(sagLfoG); sagLfoG.connect(sagG.gain);
    try { sagLfo.start(0); } catch (e) {} sources.push(sagLfo);

    // ---- Phase 14 ----
    // Alle Phase-14-Zweige starten mit Gain 0 und bleiben 0, solange setCrisisMood nie aufgerufen wurde.
    // Der Phase-14-Summenknoten haengt erst am Ambienz-Bus, wenn Phase 14 aktiviert wurde (engaged);
    // vorher ist er getrennt, damit das Rendering exakt v13.0 entspricht.
    const crisisBus = mk(ctx.createGain()); crisisBus.gain.value = 1;
    this._crisisLinked = false;
    const crBranch = () => { const g = mk(ctx.createGain()); g.gain.value = 0; g.connect(crisisBus); return g; };
    // Sturm (stormIntensity, erst > 0.10): gefiltertes, organisches Wind-/Regen-Rauschen. Tiefer Windkoerper
    // (Tiefpass ~320 Hz) plus mittleres Wind-Rauschen (Bandpass ~650 Hz, langsam wandernd) und leiser,
    // weicher Regen-Schleier (Bandpass ~1,6 kHz), alles zusaetzlich tiefpassgefiltert (1,8 kHz), damit es nie
    // schrill wird; langsame Boeen-Modulation (~0,07 Hz) und leiser Boeen-Druck (~0,13 Hz)
    const stormCG = crBranch();
    const stormCF = mk(ctx.createBiquadFilter()); stormCF.type = "lowpass"; stormCF.frequency.value = 1800; stormCF.Q.value = 0.5;
    stormCF.connect(stormCG);
    nNoise(stormCF, "lowpass", 320, 0.7, 1.0);
    const stormMidF = nNoise(stormCF, "bandpass", 650, 0.6, 0.7);
    lfo(0.045, 180, stormMidF.frequency);
    nNoise(stormCF, "bandpass", 1600, 0.6, 0.16);
    const stormGust = ctx.createOscillator(); stormGust.type = "sine"; stormGust.frequency.value = 0.07;
    const stormGustG = mk(ctx.createGain()); stormGustG.gain.value = 0;
    stormGust.connect(stormGustG); stormGustG.connect(stormCG.gain);
    try { stormGust.start(0); } catch (e) {} sources.push(stormGust);
    const stormGust2 = ctx.createOscillator(); stormGust2.type = "triangle"; stormGust2.frequency.value = 0.13;
    const stormGust2G = mk(ctx.createGain()); stormGust2G.gain.value = 0;
    stormGust2.connect(stormGust2G); stormGust2G.connect(stormCG.gain);
    try { stormGust2.start(0); } catch (e) {} sources.push(stormGust2);
    // Gefahrenwarnung (hazardAlert, erst > 0.35): dezenter, gedaempfter Zivilschutz-Warnton-Puls. Zwei weiche
    // Sinustoene (A3 220 Hz / F3 174,61 Hz, Tiefpass 520 Hz), die sich langsam abwechseln (Zweiton-Ueberblendung
    // ~0,16 Hz) und gemeinsam mit ~0,5 Hz sanft pulsieren, subtil und nicht ermuedend
    const hazG = crBranch();
    const hazF = mk(ctx.createBiquadFilter()); hazF.type = "lowpass"; hazF.frequency.value = 520; hazF.Q.value = 0.7;
    hazF.connect(hazG);
    const hazA = mk(ctx.createGain()); hazA.gain.value = 0.5; hazA.connect(hazF);
    const hazB = mk(ctx.createGain()); hazB.gain.value = 0.5; hazB.connect(hazF);
    nOsc(hazA, 220.0, "sine", 0.6, 0);
    nOsc(hazB, 174.61, "sine", 0.6, 0);
    const hazAlt = ctx.createOscillator(); hazAlt.type = "sine"; hazAlt.frequency.value = 0.16;
    const hazAltG = mk(ctx.createGain()); hazAltG.gain.value = 0;
    hazAlt.connect(hazAltG); hazAltG.connect(hazA.gain);
    const hazAltInv = mk(ctx.createGain()); hazAltInv.gain.value = -1;
    hazAltG.connect(hazAltInv); hazAltInv.connect(hazB.gain);
    try { hazAlt.start(0); } catch (e) {} sources.push(hazAlt);
    const hazPulse = ctx.createOscillator(); hazPulse.type = "sine"; hazPulse.frequency.value = 0.5;
    const hazPulseG = mk(ctx.createGain()); hazPulseG.gain.value = 0;
    hazPulse.connect(hazPulseG); hazPulseG.connect(hazG.gain);
    try { hazPulse.start(0); } catch (e) {} sources.push(hazPulse);
    // Wiederaufbau (recoveryMomentum): warmer, aufhellender Dur-Obertonteppich (D-Dur: D3/Fis3/A3/D4/Fis4/A4,
    // Dreieck/Sinus, leicht geoeffneter Tiefpass 2,6 kHz) mit sehr langsamem Atmen (~0,05 Hz) und leisem
    // Schimmer der oberen Terz/Quinte (~0,09 Hz), Ruhe und Zuversicht
    const recG = crBranch();
    const recF = mk(ctx.createBiquadFilter()); recF.type = "lowpass"; recF.frequency.value = 2600; recF.Q.value = 0.5;
    recF.connect(recG);
    nOsc(recF, 146.83, "triangle", 0.40, 0);
    nOsc(recF, 185.0, "sine", 0.30, 2);
    nOsc(recF, 220.0, "triangle", 0.26, -2);
    nOsc(recF, 293.66, "sine", 0.24, 3);
    const recHi = mk(ctx.createGain()); recHi.gain.value = 1; recHi.connect(recF);
    nOsc(recHi, 369.99, "sine", 0.14, -3);
    nOsc(recHi, 440.0, "sine", 0.10, 1);
    const recShim = ctx.createOscillator(); recShim.type = "sine"; recShim.frequency.value = 0.09;
    const recShimG = mk(ctx.createGain()); recShimG.gain.value = 0;
    recShim.connect(recShimG); recShimG.connect(recHi.gain);
    try { recShim.start(0); } catch (e) {} sources.push(recShim);
    const recBreath = ctx.createOscillator(); recBreath.type = "sine"; recBreath.frequency.value = 0.05;
    const recBreathG = mk(ctx.createGain()); recBreathG.gain.value = 0;
    recBreath.connect(recBreathG); recBreathG.connect(recG.gain);
    try { recBreath.start(0); } catch (e) {} sources.push(recBreath);

    // ---- Phase 15 ----
    // Alle Phase-15-Zweige starten mit Gain 0 und bleiben 0, solange setInfoMood nie aufgerufen wurde.
    // Der Phase-15-Summenknoten haengt erst am Ambienz-Bus, wenn Phase 15 aktiviert wurde (engaged);
    // vorher ist er getrennt, damit das Rendering exakt v14.0 entspricht.
    const infoBus = mk(ctx.createGain()); infoBus.gain.value = 1;
    this._infoLinked = false;
    const inBranch = () => { const g = mk(ctx.createGain()); g.gain.value = 0; g.connect(infoBus); return g; };
    // Signaldichte (signalDensity): sehr dezente, warme Kurzwellen-/Telemetrie-Obertoene. Weiches,
    // bandpassgefiltertes Kurzwellen-Rauschen (~1,1 kHz, langsam wandernd) plus warme Sinus-/Dreieck-Toene
    // E4/A4/E5, alles tiefpassgefiltert (1,5 kHz), damit es nie piepsig wird; sanftes Telemetrie-Atmen
    // (~0,23 Hz) und leiser Schimmer (~0,37 Hz)
    const sigG = inBranch();
    const sigF = mk(ctx.createBiquadFilter()); sigF.type = "lowpass"; sigF.frequency.value = 1500; sigF.Q.value = 0.6;
    sigF.connect(sigG);
    const sigNF = nNoise(sigF, "bandpass", 1100, 1.2, 0.45);
    lfo(0.041, 160, sigNF.frequency);
    nOsc(sigF, 329.63, "triangle", 0.22, -2);
    nOsc(sigF, 440.0, "sine", 0.30, 0);
    nOsc(sigF, 659.25, "sine", 0.14, 3);
    const sigPulse = ctx.createOscillator(); sigPulse.type = "sine"; sigPulse.frequency.value = 0.23;
    const sigPulseG = mk(ctx.createGain()); sigPulseG.gain.value = 0;
    sigPulse.connect(sigPulseG); sigPulseG.connect(sigG.gain);
    try { sigPulse.start(0); } catch (e) {} sources.push(sigPulse);
    // Cyber-Spannung (cyberTension): sanfte, dunkle elektronische Puls-Textur. Tiefe, leicht verstimmte
    // Saegezahn-/Dreieck-Toene D2/A2/Eb3 (kleine None als leise Spannung), dunkel tiefpassgefiltert (420 Hz),
    // ruhig pulsierend (~0.8 Hz) mit langsamer Filterwanderung (~0,06 Hz)
    const cybG = inBranch();
    const cybF = mk(ctx.createBiquadFilter()); cybF.type = "lowpass"; cybF.frequency.value = 420; cybF.Q.value = 0.9;
    cybF.connect(cybG);
    lfo(0.06, 90, cybF.frequency);
    nOsc(cybF, 73.42, "sawtooth", 0.30, -4);
    nOsc(cybF, 73.42, "sine", 0.45, 4);
    nOsc(cybF, 110.0, "triangle", 0.28, 0);
    nOsc(cybF, 155.56, "sine", 0.10, 2);
    const cybPulse = ctx.createOscillator(); cybPulse.type = "sine"; cybPulse.frequency.value = 0.8;
    const cybPulseG = mk(ctx.createGain()); cybPulseG.gain.value = 0;
    cybPulse.connect(cybPulseG); cybPulseG.connect(cybG.gain);
    try { cybPulse.start(0); } catch (e) {} sources.push(cybPulse);
    // Buergerharmonie (civicHarmony): heller, beruhigender konsonanter Schimmer (F-Dur: F4/A4/C5/F5/A5,
    // Sinus, sanfter Tiefpass 5 kHz) mit langsamem Atmen (~0,045 Hz) und leisem Schimmer der oberen Toene
    // (~0,12 Hz), Offenheit und Vertrauen
    const civG = inBranch();
    const civF = mk(ctx.createBiquadFilter()); civF.type = "lowpass"; civF.frequency.value = 5000; civF.Q.value = 0.5;
    civF.connect(civG);
    nOsc(civF, 349.23, "sine", 0.30, 0);
    nOsc(civF, 440.0, "triangle", 0.20, 2);
    nOsc(civF, 523.25, "sine", 0.24, -2);
    const civHi = mk(ctx.createGain()); civHi.gain.value = 1; civHi.connect(civF);
    nOsc(civHi, 698.46, "sine", 0.14, 3);
    nOsc(civHi, 880.0, "sine", 0.08, -3);
    const civShim = ctx.createOscillator(); civShim.type = "sine"; civShim.frequency.value = 0.12;
    const civShimG = mk(ctx.createGain()); civShimG.gain.value = 0;
    civShim.connect(civShimG); civShimG.connect(civHi.gain);
    try { civShim.start(0); } catch (e) {} sources.push(civShim);
    const civBreath = ctx.createOscillator(); civBreath.type = "sine"; civBreath.frequency.value = 0.045;
    const civBreathG = mk(ctx.createGain()); civBreathG.gain.value = 0;
    civBreath.connect(civBreathG); civBreathG.connect(civG.gain);
    try { civBreath.start(0); } catch (e) {} sources.push(civBreath);

    // ---- Phase 16 ----
    // Alle Phase-16-Zweige starten mit Gain 0 und bleiben 0, solange setHealthMood nie aufgerufen wurde.
    // Der Phase-16-Summenknoten haengt erst am Ambienz-Bus, wenn Phase 16 aktiviert wurde (engaged);
    // vorher ist er getrennt, damit das Rendering exakt v15.0 entspricht.
    const healthBus = mk(ctx.createGain()); healthBus.gain.value = 1;
    this._healthLinked = false;
    const heBranch = () => { const g = mk(ctx.createGain()); g.gain.value = 0; g.connect(healthBus); return g; };
    // Vitalitaet (vitality): warmer, atmender, organischer Oberton-Teppich. Weiche Dreieck-/Sinus-Toene
    // G3/D4/G4/B4/D5 (G-Dur, offen), warm tiefpassgefiltert (1,8 kHz), mit ruhigem, herzschlag-aehnlichem
    // Puls (~1,05 Hz, sanft) und langsamem Atmen (~0,06 Hz)
    const vitG = heBranch();
    const vitF = mk(ctx.createBiquadFilter()); vitF.type = "lowpass"; vitF.frequency.value = 1800; vitF.Q.value = 0.6;
    vitF.connect(vitG);
    nOsc(vitF, 196.0, "triangle", 0.34, -3);
    nOsc(vitF, 293.66, "sine", 0.30, 3);
    nOsc(vitF, 392.0, "triangle", 0.22, 0);
    nOsc(vitF, 493.88, "sine", 0.14, -2);
    nOsc(vitF, 587.33, "sine", 0.08, 2);
    const vitPulse = ctx.createOscillator(); vitPulse.type = "sine"; vitPulse.frequency.value = 1.05;
    const vitPulseG = mk(ctx.createGain()); vitPulseG.gain.value = 0;
    vitPulse.connect(vitPulseG); vitPulseG.connect(vitG.gain);
    try { vitPulse.start(0); } catch (e) {} sources.push(vitPulse);
    const vitBreath = ctx.createOscillator(); vitBreath.type = "sine"; vitBreath.frequency.value = 0.06;
    const vitBreathG = mk(ctx.createGain()); vitBreathG.gain.value = 0;
    vitBreath.connect(vitBreathG); vitBreathG.connect(vitG.gain);
    try { vitBreath.start(0); } catch (e) {} sources.push(vitBreath);
    // Ausbruchsspannung (outbreakTension): dezente, gespannte Tiefen-Pulsation (E2/B2 plus leiser Tritonus
    // Bb2, dunkel tiefpassgefiltert bei 300 Hz, Puls ~0,62 Hz) und gedaempfte Alarm-Resonanz (zwei weiche
    // Sinustoene D4/Eb4 als enge Sekunde, Bandpass 330 Hz, langsam pulsierend ~0,28 Hz), nie schrill
    const outG = heBranch();
    const outF = mk(ctx.createBiquadFilter()); outF.type = "lowpass"; outF.frequency.value = 300; outF.Q.value = 0.8;
    outF.connect(outG);
    nOsc(outF, 82.41, "triangle", 0.40, -3);
    nOsc(outF, 82.41, "sine", 0.40, 3);
    nOsc(outF, 123.47, "sine", 0.24, 0);
    nOsc(outF, 116.54, "sine", 0.10, 2);
    const outPulse = ctx.createOscillator(); outPulse.type = "sine"; outPulse.frequency.value = 0.62;
    const outPulseG = mk(ctx.createGain()); outPulseG.gain.value = 0;
    outPulse.connect(outPulseG); outPulseG.connect(outG.gain);
    try { outPulse.start(0); } catch (e) {} sources.push(outPulse);
    const almG = heBranch();
    const almF = mk(ctx.createBiquadFilter()); almF.type = "bandpass"; almF.frequency.value = 330; almF.Q.value = 1.4;
    almF.connect(almG);
    nOsc(almF, 293.66, "sine", 0.5, 0);
    nOsc(almF, 311.13, "sine", 0.4, 0);
    const almPulse = ctx.createOscillator(); almPulse.type = "sine"; almPulse.frequency.value = 0.28;
    const almPulseG = mk(ctx.createGain()); almPulseG.gain.value = 0;
    almPulse.connect(almPulseG); almPulseG.connect(almG.gain);
    try { almPulse.start(0); } catch (e) {} sources.push(almPulse);
    // Versorgungs-Resilienz (careResilience): stabilisierende, klare harmonische Stuetze (C-Dur:
    // C3/G3/C4/E4/G4, Sinus/Dreieck, klarer Tiefpass 3,2 kHz) mit sehr ruhigem Atmen (~0,04 Hz) und
    // leisem, klarem Schimmer der oberen Toene (~0,1 Hz)
    const carG = heBranch();
    const carF = mk(ctx.createBiquadFilter()); carF.type = "lowpass"; carF.frequency.value = 3200; carF.Q.value = 0.5;
    carF.connect(carG);
    nOsc(carF, 130.81, "sine", 0.36, 0);
    nOsc(carF, 196.0, "triangle", 0.24, 2);
    nOsc(carF, 261.63, "sine", 0.28, -2);
    const carHi = mk(ctx.createGain()); carHi.gain.value = 1; carHi.connect(carF);
    nOsc(carHi, 329.63, "sine", 0.16, 3);
    nOsc(carHi, 392.0, "sine", 0.10, -3);
    const carShim = ctx.createOscillator(); carShim.type = "sine"; carShim.frequency.value = 0.1;
    const carShimG = mk(ctx.createGain()); carShimG.gain.value = 0;
    carShim.connect(carShimG); carShimG.connect(carHi.gain);
    try { carShim.start(0); } catch (e) {} sources.push(carShim);
    const carBreath = ctx.createOscillator(); carBreath.type = "sine"; carBreath.frequency.value = 0.04;
    const carBreathG = mk(ctx.createGain()); carBreathG.gain.value = 0;
    carBreath.connect(carBreathG); carBreathG.connect(carG.gain);
    try { carBreath.start(0); } catch (e) {} sources.push(carBreath);

    // ---- Phase 17 ----
    // Der Summenknoten wird erst bei engaged mit dem Ambienz-Bus verbunden.
    this._justiceLinked = false;
    const buildJustice = () => {
      const justiceBus = mk(ctx.createGain()); justiceBus.gain.value = 1;
      const juBranch = (freq) => {
        const g = mk(ctx.createGain()); g.gain.value = 0; g.connect(justiceBus);
        const f = mk(ctx.createBiquadFilter()); f.type = "lowpass"; f.frequency.value = freq; f.Q.value = 0.5;
        f.connect(g);
        return { g, f };
      };
      const juLfo = (dst, freq) => {
        const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = freq;
        const g = mk(ctx.createGain()); g.gain.value = 0;
        o.connect(g); g.connect(dst.gain);
        try { o.start(ctx.currentTime); } catch (e) {} sources.push(o);
        return g;
      };
      // Rechtsstaat: symmetrisches D-Dur, warme Streicher und praeziser Kammer-Klavier-Puls
      const law = juBranch(2200);
      nOsc(law.f, 146.83, "triangle", 0.24, -2);
      nOsc(law.f, 220.00, "triangle", 0.20, 2);
      nOsc(law.f, 293.66, "triangle", 0.18, -2);
      nOsc(law.f, 369.99, "sine", 0.16, 0);
      nOsc(law.f, 440.00, "triangle", 0.18, 2);
      nOsc(law.f, 587.33, "sine", 0.10, 0);
      const lawPiano = juBranch(1800);
      nOsc(lawPiano.f, 293.66, "sine", 0.36, 0);
      nOsc(lawPiano.f, 440.00, "sine", 0.36, 0);
      nOsc(lawPiano.f, 587.33, "triangle", 0.18, 0);
      nOsc(lawPiano.f, 739.99, "sine", 0.10, 0);
      const lawPulseG = juLfo(lawPiano.g, 1.0);
      const lawBreathG = juLfo(law.g, 0.05);
      // Kriminalitaet: tiefer, unruhiger Puls
      const crime = juBranch(360);
      nOsc(crime.f, 73.42, "triangle", 0.38, -3);
      nOsc(crime.f, 110.00, "sine", 0.30, 3);
      nOsc(crime.f, 155.56, "sine", 0.18, 0);
      const crimePulseG = juLfo(crime.g, 0.75);
      // Korruption: dunkle, leicht schwebende Spannung
      const corr = juBranch(420);
      nOsc(corr.f, 87.31, "triangle", 0.36, -4);
      nOsc(corr.f, 123.47, "sine", 0.30, 4);
      nOsc(corr.f, 174.61, "triangle", 0.20, 0);
      nOsc(corr.f, 185.00, "sine", 0.12, 0);
      const corrPulseG = juLfo(corr.g, 0.5);
      // Skandal: zurueckhaltende verminderte Harmonik
      const scand = juBranch(520);
      nOsc(scand.f, 92.50, "triangle", 0.34, -2);
      nOsc(scand.f, 130.81, "sine", 0.28, 2);
      nOsc(scand.f, 185.00, "triangle", 0.20, 0);
      nOsc(scand.f, 220.00, "sine", 0.12, 0);
      const scandPulseG = juLfo(scand.g, 1.25);

      return { justiceBus, lawG: law.g, lawPianoG: lawPiano.g, lawPulseG, lawBreathG,
        crimeG: crime.g, crimePulseG, corrG: corr.g, corrPulseG, scandG: scand.g, scandPulseG };
    };

    // ---- Phase 18 ----
    // Der Summenknoten wird erst bei engaged mit dem Ambienz-Bus verbunden.
    this._scienceLinked = false;
    const buildScience = () => {
      const scienceBus = mk(ctx.createGain()); scienceBus.gain.value = 1;
      const scBranch = (freq) => {
        const g = mk(ctx.createGain()); g.gain.value = 0; g.connect(scienceBus);
        const f = mk(ctx.createBiquadFilter()); f.type = "lowpass"; f.frequency.value = freq; f.Q.value = 0.5;
        f.connect(g);
        return { g, f };
      };
      const scLfo = (dst, freq, wave) => {
        const o = ctx.createOscillator();
        if (wave) o.setPeriodicWave(wave); else o.type = "sine";
        o.frequency.value = freq;
        const g = mk(ctx.createGain()); g.gain.value = 0;
        o.connect(g); g.connect(dst.gain);
        try { o.start(ctx.currentTime); } catch (e) {} sources.push(o);
        return g;
      };
      // Campus: sanfte, kristalline Glocken in D-Dur (D5, A5, F#6)
      const campus = scBranch(4200);
      nOsc(campus.f, 587.33, "sine", 0.36, -2);
      nOsc(campus.f, 880.00, "sine", 0.28, 2);
      nOsc(campus.f, 1479.98, "sine", 0.16, 0);
      nOsc(campus.f, 1760.00, "sine", 0.10, 0);
      const campusPulseG = scLfo(campus.g, 0.31);
      // Forschung: schwebende Obertonsynthese (D4-Obertonreihe)
      const research = scBranch(5200);
      nOsc(research.f, 293.66, "triangle", 0.12, 0);
      nOsc(research.f, 587.33, "sine", 0.20, 3);
      nOsc(research.f, 880.00, "sine", 0.20, -3);
      nOsc(research.f, 1174.66, "sine", 0.22, 0);
      nOsc(research.f, 1468.33, "sine", 0.16, 2);
      nOsc(research.f, 2349.32, "sine", 0.08, -2);
      const researchPulseG = scLfo(research.g, 0.19);
      // Orbital: entfernte Telemetrie-Impulse alle 2,5 s, mit leisem Echo
      const real = new Float32Array([0, 0.46875, 0.1875, 0.03125]);
      const imag = new Float32Array(4);
      const wave = ctx.createPeriodicWave(real, imag, { disableNormalization: true });
      const orbit = scBranch(3600);
      nOsc(orbit.f, 1567.98, "sine", 0.42, 0);
      nOsc(orbit.f, 2093.00, "sine", 0.18, 0);
      const orbitPulseG = scLfo(orbit.g, 0.4, wave);
      const echo = mk(ctx.createDelay(1.0)); echo.delayTime.value = 0.28;
      const echoG = mk(ctx.createGain()); echoG.gain.value = 0.35;
      orbit.g.connect(echo); echo.connect(echoG); echoG.connect(scienceBus);
      // Brain Drain: gedaempftes, leicht schwebendes D-Moll
      const drain = scBranch(650);
      nOsc(drain.f, 146.83, "triangle", 0.34, -5);
      nOsc(drain.f, 174.61, "triangle", 0.28, 5);
      nOsc(drain.f, 220.00, "sine", 0.26, -3);
      nOsc(drain.f, 349.23, "sine", 0.12, 4);
      const drainPulseG = scLfo(drain.g, 0.11);
      return { scienceBus, campusG: campus.g, campusPulseG, researchG: research.g, researchPulseG,
        orbitG: orbit.g, orbitPulseG, drainG: drain.g, drainPulseG };
    };

    this._nodes = { all, sources, bus, ambBus, sfxBus, lp, comp, shaper, master, ocean, wind, bedFilter, bedGain, pulseGain, plfoG, rumbleGain, rlfoG,
      geoBus, warG, warPulseG, allyG, allyBreathG, instG, instBeatG, instTremG,
      hornGain, hornSwellG, frontGain, frontPulse, frontPulseG, migGain,
      seasonG, autTremG, droughtG, droughtTremG, stormG, gustLfoG, coldG, coldLfoG, harvestG, epochG, ep2PulseG,
      farBus, nearBus, railG, railPulseG, railPulse2G, cityG, citySwellG, indG, indPulseG,
      cultBus, litG, litShimG, ecoHiG, ecoSwellG, ecoLoG, goldG, goldBreathG,
      finBus, marG, marSwellG, bankG, bankPulseG, techG, techShimG,
      demoBus, urbG, urbBreathG, socG, socPulseG, socPulse2G, migDG, migDSwellG, migPan,
      energyBus, gridG, gridF, gridBreathG, cleanG, cleanShimG, blackG, crackMod, crackLfo1G, crackLfo2G, sagG, sagLfoG,
      crisisBus, stormCG, stormGustG, stormGust2G, hazG, hazAltG, hazPulseG, recG, recShimG, recBreathG,
      infoBus, sigG, sigPulseG, cybG, cybPulseG, civG, civShimG, civBreathG,
      healthBus, vitG, vitPulseG, vitBreathG, outG, outPulseG, almG, almPulseG, carG, carShimG, carBreathG,
      buildJustice, buildScience };
    this._applyAmbience(true);
  }

  _applyMaster(tc) {
    if (!this._nodes || !this.ctx) return;
    const t = this.ctx.currentTime;
    const target = this._muted ? 0 : this._volume * this._master;
    const g = this._nodes.master.gain;
    try {
      g.cancelScheduledValues(t);
      if (this._muted && this._scienceEngaged) {
        // Phase 18: weich ausblenden und exakt auf Stille beenden
        g.setValueAtTime(g.value, t);
        g.linearRampToValueAtTime(0, t + 0.4);
      } else g.setTargetAtTime(target, t, tc);
    } catch (e) {}
  }

  _clearSuspend() { if (this._suspendTimer) { clearTimeout(this._suspendTimer); this._suspendTimer = null; } }

  // ---------- Ambience ----------
  updateFromSim(s) {
    if (this._disposed) return this.getState().sim;
    s = s && typeof s === "object" ? s : {};
    const p = this._sim;
    const zoom = fin(s.zoom, p.zoom);
    // Studio-Zoom 1.2 (weit) .. 12 (nah); Werte 0..1 werden als normalisierter Zoom gelesen (0 = weit)
    const far = zoom <= 1 ? 1 - clamp(zoom, 0, 1) : 1 - clamp((zoom - 1.2) / (12 - 1.2), 0, 1);
    let tech = fin(s.avgTech, p.avgTech);
    if (tech > 1) tech = tech > 4 ? tech / 24 : tech / 4; // techCount (u8) bzw. Epoche 0..4
    const next = {
      zoom,
      far,
      season: s.season === undefined || s.season === null ? p.season : seasonIndex(s.season),
      avgTech: clamp(tech, 0, 1),
      warCount: clamp(fin(s.warCount, p.warCount), 0, 50),
      tradeVolume: s.tradeVolume === undefined ? p.tradeVolume : (fin(s.tradeVolume, p.tradeVolume) > 1 ? clamp(fin(s.tradeVolume, 0) / 100, 0, 1) : clamp(fin(s.tradeVolume, p.tradeVolume), 0, 1)),
      unrest: s.unrest === undefined ? p.unrest : unit(s.unrest, p.unrest),
      crisisCount: clamp(fin(s.crisisCount, p.crisisCount), 0, 50),
      // Phase 5: optional, fehlend = letzter Wert (Start 0), NaN/falscher Typ = letzter Wert
      blockadeCount: s.blockadeCount === undefined ? p.blockadeCount : clamp(fin(s.blockadeCount, p.blockadeCount), 0, 50),
      frontlineCount: s.frontlineCount === undefined ? p.frontlineCount : clamp(fin(s.frontlineCount, p.frontlineCount), 0, 100),
      supplyStress: s.supplyStress === undefined ? p.supplyStress : unit(s.supplyStress, p.supplyStress),
      migrationVolume: s.migrationVolume === undefined ? p.migrationVolume : unit(s.migrationVolume, p.migrationVolume),
    };
    // Phase 7 (optional): weather / weatherIntensity / epoch; fehlend oder ungueltig = letzter Wert
    if (s.weather !== undefined && s.weather !== null) {
      const k = weatherKind(s.weather);
      if (k !== null) { this._weather = k; if (k === "none") this._weatherIntensity = 0; else if (this._weatherIntensity === 0 && s.weatherIntensity === undefined) this._weatherIntensity = 1; }
    }
    if (s.weatherIntensity !== undefined && s.weatherIntensity !== null) {
      const it = s.weatherIntensity;
      if (typeof it === "number" && Number.isFinite(it) && this._weather !== "none") this._weatherIntensity = clamp(it, 0, 1);
    }
    if (s.epoch !== undefined && s.epoch !== null) {
      const e = epochIndexOf(s.epoch);
      if (e !== null) this._epoch = e;
    }
    this._sim = next;
    // Phase 8 (optional): railRatio / cityDensity / industrialUtilization und cameraZoom (0 nah .. 1 weit)
    for (const k of INFRA_KEYS) {
      const v = s[k];
      if (typeof v === "number" && Number.isFinite(v)) this._infra = { ...this._infra, [k]: clamp(v, 0, 1) };
    }
    if (typeof s.cameraZoom === "number" && Number.isFinite(s.cameraZoom)) this._camZoom = clamp(s.cameraZoom, 0, 1);
    // Phase 9 (optional): warIntensity / allianceDensity / institutionStability
    {
      const g = { ...this._geo };
      let any = false;
      for (const k of GEO_KEYS) {
        const v = s[k];
        if (typeof v === "number" && Number.isFinite(v)) { g[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) { this._geo = g; this._geoEngaged = true; }
    }
    // Phase 10 (optional): literacy / ecologyHealth / goldenAgeIntensity
    {
      const c = { ...this._cult };
      let any = false;
      for (const k of CULT_KEYS) {
        const v = s[k];
        if (typeof v === "number" && Number.isFinite(v)) { c[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) { this._cult = c; this._cultEngaged = true; }
    }
    // Phase 11 (optional): maritimeActivity / bankStress / techProgress
    {
      const f = { ...this._fin };
      let any = false;
      for (const k of FIN_KEYS) {
        const v = s[k];
        if (typeof v === "number" && Number.isFinite(v)) { f[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) { this._fin = f; this._finEngaged = true; }
    }
    // Phase 12 (optional): urbanization / socialTension / migrationIntensity
    {
      const d = { ...this._demo };
      let any = false;
      for (const k of DEMO_KEYS) {
        const v = s[k];
        if (typeof v === "number" && Number.isFinite(v)) { d[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) { this._demo = d; this._demoEngaged = true; }
    }
    // Phase 13 (optional): gridLoad / cleanShare / blackoutRisk
    {
      const e = { ...this._energy };
      let any = false;
      for (const k of ENERGY_KEYS) {
        const v = s[k];
        if (typeof v === "number" && Number.isFinite(v)) { e[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) { this._energy = e; this._energyEngaged = true; }
    }
    // Phase 14 (optional): stormIntensity / hazardAlert / recoveryMomentum
    {
      const c = { ...this._crisis };
      let any = false;
      for (const k of CRISIS_KEYS) {
        const v = s[k];
        if (typeof v === "number" && Number.isFinite(v)) { c[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) { this._crisis = c; this._crisisEngaged = true; }
    }
    // Phase 15 (optional): signalDensity / cyberTension / civicHarmony
    {
      const i = { ...this._info };
      let any = false;
      for (const k of INFO_KEYS) {
        const v = s[k];
        if (typeof v === "number" && Number.isFinite(v)) { i[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) { this._info = i; this._infoEngaged = true; }
    }
    // Phase 16 (optional): vitality / outbreakTension / careResilience
    {
      const h = { ...this._health };
      let any = false;
      for (const k of HEALTH_KEYS) {
        const v = s[k];
        if (typeof v === "number" && Number.isFinite(v)) { h[k] = clamp(v, 0, 1); any = true; }
      }
      if (any) { this._health = h; this._healthEngaged = true; }
    }
    // Phase 17 (optional): ruleOfLaw / crimeRate / corruptionIndex / scandalActive
    this._mergeJustice(s);
    // Phase 18 (optional): humanCapital / researchOutput / orbitalActive / brainDrain
    this._mergeScience(s);
    if (!this.ctx || !this._nodes) return { ...next };
    // intern gedrosselt: hoechstens alle 100 ms Audiozeit anwenden, letzte Werte gewinnen
    const now = this.ctx.currentTime;
    if (now - this._lastUpdate < 0.1 && !this._offline) {
      if (!this._pending) this._pending = setTimeout(() => { this._pending = null; this._lastUpdate = this.ctx ? this.ctx.currentTime : 0; this._applyAmbience(false); }, 100);
      return { ...next };
    }
    this._lastUpdate = now;
    this._applyAmbience(false);
    return { ...next };
  }

  _applyAmbience(initial) {
    const n = this._nodes;
    if (!n || !this.ctx) return;
    const s = this._sim, t = this.ctx.currentTime, tc = initial ? 0.01 : 0.8;
    const set = (param, v, c = tc) => { try { param.setTargetAtTime(v, t, c); } catch (e) {} };
    const winter = s.season === 3 ? 1 : s.season === 2 ? 0.45 : s.season === 0 ? 0.25 : 0.1;
    const sea = 0.10 + 0.16 * s.far + 0.07 * winter;
    const wnd = 0.02 + 0.05 * s.far + 0.09 * winter;
    set(n.ocean.g.gain, sea);
    set(n.wind.g.gain, wnd);
    set(n.wind.f.frequency, 700 + 600 * winter);
    // Zivilisation: fruehe Epochen = warmes, dumpfes Bett; spaeter heller
    const era = s.avgTech;
    this._era = era;
    const civ = (0.07 + 0.05 * (1 - s.far * 0.5)) * (1 - 0.25 * winter);
    set(n.bedGain.gain, civ);
    set(n.bedFilter.frequency, 380 + 900 * era);
    // Markt-/Industrie-Puls bei hoeherem Tech & Handel
    const market = clamp(0.6 * era + 0.4 * s.tradeVolume, 0, 1);
    const pulse = 0.035 * market * market;
    set(n.pulseGain.gain, pulse);
    set(n.plfoG.gain, pulse * 0.8);
    // Spannung
    const war = clamp(s.warCount / 3, 0, 1);
    const cri = clamp(s.crisisCount / 3, 0, 1);
    const unr = clamp((s.unrest - 0.35) / 0.65, 0, 1);
    const ten = clamp(0.55 * war + 0.35 * cri + 0.35 * unr, 0, 1);
    this._tension = ten;
    set(n.rumbleGain.gain, 0.07 * ten);
    set(n.rlfoG.gain, 0.025 * ten);
    // ---- Phase 5 ----
    const blk = clamp(s.blockadeCount / 3, 0, 1);
    const hornLvl = s.blockadeCount > 0 ? 0.04 + 0.05 * blk : 0;
    set(n.hornGain.gain, hornLvl, initial ? 0.01 : 1.2);
    set(n.hornSwellG.gain, hornLvl * 0.6, initial ? 0.01 : 1.2);
    const front = clamp(s.frontlineCount / 6, 0, 1);
    const stress = clamp(0.6 * front + 0.6 * s.supplyStress, 0, 1);
    set(n.frontGain.gain, 0.055 * stress, initial ? 0.01 : 1.0);
    set(n.frontPulseG.gain, 0.035 * stress, initial ? 0.01 : 1.0);
    set(n.frontPulse.frequency, 0.7 + 0.3 * s.supplyStress);
    const migv = s.migrationVolume;
    set(n.migGain.gain, 0.08 * Math.sqrt(migv), initial ? 0.01 : 1.5);

    // ---- Phase 7 ----
    const tc7 = initial ? 0.01 : 1.2;
    // Jahreszeiten-Faerbung (Zusatz zu den bestehenden Ozean-/Wind-Aenderungen)
    const seasonLvl = [0.016, 0.018, 0.016, 0.014];
    for (let i = 0; i < 4; i++) set(n.seasonG[i].gain, s.season === i ? seasonLvl[i] : 0, tc7);
    set(n.autTremG.gain, s.season === 2 ? 0.006 : 0, tc7);
    // Saisonale Filterfaerbung des Betts: Fruehling etwas heller, Herbst/Winter waermer/dunkler
    const seasonTilt = [1.08, 1.0, 0.9, 0.82][s.season] || 1;
    set(n.bedFilter.frequency, (380 + 900 * era) * seasonTilt);
    // Wetter-Bett
    const wi = this._weather === "none" ? 0 : clamp(this._weatherIntensity, 0, 1);
    const wk = this._weather;
    const storm = wk === "storm_surge" ? wi : 0, cold = wk === "cold_snap" ? wi : 0;
    const drought = wk === "drought" ? wi : 0, harvest = wk === "bumper_harvest" ? wi : 0;
    set(n.stormG.gain, 0.11 * storm, tc7);
    set(n.gustLfoG.gain, 0.04 * storm, tc7);
    set(n.coldG.gain, 0.09 * cold, tc7);
    set(n.coldLfoG.gain, 0.03 * cold, tc7);
    set(n.droughtG.gain, 0.035 * drought, tc7);
    set(n.droughtTremG.gain, 0.012 * drought, tc7);
    set(n.harvestG.gain, 0.07 * harvest, tc7);
    // Epochen-Klangfarbe: explizit (setEpoch / updateFromSim epoch) oder aus avgTech abgeleitet (dezent)
    let w4;
    if (this._epoch === null) {
      const x = clamp(era, 0, 1) * 3;
      w4 = [0, 1, 2, 3].map((i) => Math.max(0, 1 - Math.abs(x - i)));
      w4 = w4.map((v) => v * 0.6);
    } else {
      w4 = [0, 1, 2, 3].map((i) => (i === this._epoch ? 1 : 0));
    }
    this._epochW = w4;
    const epochLvl = [0.022, 0.03, 0.02, 0.03];
    for (let i = 0; i < 4; i++) set(n.epochG[i].gain, epochLvl[i] * w4[i], initial ? 0.01 : 1.6);
    set(n.ep2PulseG.gain, 0.012 * w4[2], initial ? 0.01 : 1.6);

    // ---- Phase 8 ----
    const tc8 = initial ? 0.01 : 1.0;
    const cam = this.getCameraZoom(); // 0 nah .. 1 weit
    const explicit = this._camZoom !== null;
    set(n.farBus.gain, explicit ? 0.8 + 0.2 * cam : 1, tc8);
    set(n.nearBus.gain, explicit ? 1.2 - 0.7 * cam : 1.2 - 0.2 * cam, tc8);
    const inf = this._infra;
    const railAmt = inf.railRatio > RAIL_THRESHOLD ? (inf.railRatio - RAIL_THRESHOLD) / (1 - RAIL_THRESHOLD) : 0;
    const railLvl = 0.05 * Math.pow(railAmt, 0.8);
    set(n.railG.gain, railLvl, tc8);
    set(n.railPulseG.gain, railLvl * 0.55, tc8);
    set(n.railPulse2G.gain, railLvl * 0.2, tc8);
    const cityLvl = 0.045 * Math.pow(inf.cityDensity, 1.5);
    set(n.cityG.gain, cityLvl, tc8);
    set(n.citySwellG.gain, cityLvl * 0.3, tc8);
    // Industrie gewichtet auf Industrie- und Moderne-Epoche (2..3)
    const indW = clamp(0.1 * w4[1] + w4[2] + w4[3], 0, 1); // Mittelalter nur ganz leicht, Antike kaum
    const indLvl = 0.045 * inf.industrialUtilization * (0.12 + 0.88 * indW);
    set(n.indG.gain, indLvl, tc8);
    set(n.indPulseG.gain, indLvl * 0.35, tc8);

    // ---- Phase 9 ---- (Zeitkonstante ~1,2 s, sanfte Uebergaenge ohne Knacken)
    const tc9 = initial ? 0.01 : 1.2;
    const geo = this._geo, on = this._geoEngaged;
    const warLvl = on ? 0.05 * Math.pow(geo.warIntensity, 0.8) : 0;
    set(n.warG.gain, warLvl, tc9);
    set(n.warPulseG.gain, warLvl * 0.7, tc9);
    const allyLvl = on ? 0.035 * Math.pow(geo.allianceDensity, 0.9) : 0;
    set(n.allyG.gain, allyLvl, tc9);
    set(n.allyBreathG.gain, allyLvl * 0.25, tc9);
    const st = geo.institutionStability, un = 1 - st;
    const instLvl = on ? 0.016 * (0.7 + 0.3 * st) : 0;
    set(n.instG.gain, instLvl, tc9);
    set(n.instBeatG.gain, on ? 0.3 * un : 0, tc9);
    set(n.instTremG.gain, on ? instLvl * 0.45 * un : 0, tc9);

    // ---- Phase 10 ---- (Zeitkonstante ~1,2 s, sanfte Uebergaenge ohne Knacken)
    const tc10 = initial ? 0.01 : 1.2;
    const cu = this._cult, onC = this._cultEngaged;
    const litLvl = onC ? 0.03 * Math.pow(cu.literacy, 0.85) : 0;
    set(n.litG.gain, litLvl, tc10);
    set(n.litShimG.gain, litLvl * 0.3, tc10);
    const eh = cu.ecologyHealth;
    const ecoHiLvl = onC ? 0.05 * Math.pow(eh, 1.1) : 0;
    set(n.ecoHiG.gain, ecoHiLvl, tc10);
    set(n.ecoSwellG.gain, ecoHiLvl * 0.3, tc10);
    set(n.ecoLoG.gain, onC ? 0.045 * Math.pow(1 - eh, 1.2) : 0, tc10);
    const goldLvl = onC ? 0.04 * Math.pow(cu.goldenAgeIntensity, 0.9) : 0;
    set(n.goldG.gain, goldLvl, tc10);
    set(n.goldBreathG.gain, goldLvl * 0.25, tc10);

    // ---- Phase 11 ---- (Zeitkonstante ~1,2 s, sanfte Uebergaenge ohne Knacken)
    const tc11 = initial ? 0.01 : 1.2;
    const fm = this._fin, onF = this._finEngaged;
    const marLvl = onF ? 0.045 * Math.pow(fm.maritimeActivity, 0.9) : 0;
    set(n.marG.gain, marLvl, tc11);
    set(n.marSwellG.gain, marLvl * 0.35, tc11);
    const bankLvl = onF ? 0.05 * Math.pow(fm.bankStress, 0.85) : 0;
    set(n.bankG.gain, bankLvl, tc11);
    set(n.bankPulseG.gain, bankLvl * 0.6, tc11);
    const techLvl = onF ? 0.028 * Math.pow(fm.techProgress, 0.85) : 0;
    set(n.techG.gain, techLvl, tc11);
    set(n.techShimG.gain, techLvl * 0.3, tc11);

    // ---- Phase 12 ---- (Zeitkonstante ~1,2 s, sanfte Uebergaenge ohne Knacken)
    const tc12 = initial ? 0.01 : 1.2;
    const dm = this._demo, onD = this._demoEngaged;
    const urbLvl = onD ? 0.04 * Math.pow(dm.urbanization, 0.9) : 0;
    set(n.urbG.gain, urbLvl, tc12);
    set(n.urbBreathG.gain, urbLvl * 0.25, tc12);
    const socLvl = onD ? 0.05 * Math.pow(dm.socialTension, 0.85) : 0;
    set(n.socG.gain, socLvl, tc12);
    set(n.socPulseG.gain, socLvl * 0.6, tc12);
    set(n.socPulse2G.gain, socLvl * 0.2, tc12);
    const migDLvl = onD ? 0.045 * Math.pow(dm.migrationIntensity, 0.9) : 0;
    set(n.migDG.gain, migDLvl, tc12);
    set(n.migDSwellG.gain, migDLvl * 0.3, tc12);

    // ---- Phase 13 ---- (Zeitkonstante ~1,2 s, sanfte Uebergaenge ohne Knacken)
    const tc13 = initial ? 0.01 : 1.2;
    const en = this._energy, onE = this._energyEngaged;
    const cs = en.cleanShare;
    // cleanShare mildert das Transformator-Surren sanft ab (bis -30 %) und hellt es leicht auf
    const gridLvl = onE ? 0.05 * Math.pow(en.gridLoad, 0.9) * (1 - 0.3 * cs) : 0;
    set(n.gridG.gain, gridLvl, tc13);
    set(n.gridBreathG.gain, gridLvl * 0.2, tc13);
    set(n.gridF.frequency, 240 + 160 * cs, tc13);
    const cleanLvl = onE ? 0.035 * Math.pow(cs, 0.9) : 0;
    set(n.cleanG.gain, cleanLvl, tc13);
    set(n.cleanShimG.gain, cleanLvl * 0.3, tc13);
    const br = en.blackoutRisk;
    const brAmt = onE && br > BLACKOUT_THRESHOLD ? (br - BLACKOUT_THRESHOLD) / (1 - BLACKOUT_THRESHOLD) : 0;
    const crackLvl = 0.04 * Math.pow(brAmt, 0.85);
    set(n.blackG.gain, crackLvl * 0.5, tc13);
    set(n.crackLfo1G.gain, brAmt > 0 ? 0.35 : 0, tc13);
    set(n.crackLfo2G.gain, brAmt > 0 ? 0.15 : 0, tc13);
    const sagLvl = 0.035 * Math.pow(brAmt, 0.9);
    set(n.sagG.gain, sagLvl, tc13);
    set(n.sagLfoG.gain, sagLvl * 0.6, tc13);

    // ---- Phase 14 ---- (Zeitkonstante ~1,2 s, sanfte Uebergaenge ohne Knacken)
    const tc14 = initial ? 0.01 : 1.2;
    const cr = this._crisis, onR = this._crisisEngaged;
    if (onR && !this._crisisLinked) { try { n.crisisBus.connect(n.ambBus); this._crisisLinked = true; } catch (e) {} }
    const stAmt = onR && cr.stormIntensity > STORM_THRESHOLD ? (cr.stormIntensity - STORM_THRESHOLD) / (1 - STORM_THRESHOLD) : 0;
    const stormCLvl = 0.06 * Math.pow(stAmt, 0.85);
    set(n.stormCG.gain, stormCLvl, tc14);
    set(n.stormGustG.gain, stormCLvl * 0.35, tc14);
    set(n.stormGust2G.gain, stormCLvl * 0.15, tc14);
    const hzAmt = onR && cr.hazardAlert > HAZARD_THRESHOLD ? (cr.hazardAlert - HAZARD_THRESHOLD) / (1 - HAZARD_THRESHOLD) : 0;
    const hazLvl = 0.03 * Math.pow(hzAmt, 0.9);
    set(n.hazG.gain, hazLvl, tc14);
    set(n.hazAltG.gain, hzAmt > 0 ? 0.4 : 0, tc14);
    set(n.hazPulseG.gain, hazLvl * 0.45, tc14);
    const recLvl = onR ? 0.04 * Math.pow(cr.recoveryMomentum, 0.9) : 0;
    set(n.recG.gain, recLvl, tc14);
    set(n.recShimG.gain, recLvl > 0 ? 0.25 : 0, tc14);
    set(n.recBreathG.gain, recLvl * 0.25, tc14);

    // ---- Phase 15 ---- (Zeitkonstante ~1,2 s, sanfte Uebergaenge ohne Knacken)
    const tc15 = initial ? 0.01 : 1.2;
    const infM = this._info, onI = this._infoEngaged;
    if (onI && !this._infoLinked) { try { n.infoBus.connect(n.ambBus); this._infoLinked = true; } catch (e) {} }
    const sigLvl = onI ? 0.035 * Math.pow(infM.signalDensity, 0.9) : 0;
    set(n.sigG.gain, sigLvl, tc15);
    set(n.sigPulseG.gain, sigLvl * 0.35, tc15);
    const cybLvl = onI ? 0.04 * Math.pow(infM.cyberTension, 0.9) : 0;
    set(n.cybG.gain, cybLvl, tc15);
    set(n.cybPulseG.gain, cybLvl * 0.45, tc15);
    const civLvl = onI ? 0.03 * Math.pow(infM.civicHarmony, 0.9) : 0;
    set(n.civG.gain, civLvl, tc15);
    set(n.civShimG.gain, civLvl > 0 ? 0.3 : 0, tc15);
    set(n.civBreathG.gain, civLvl * 0.25, tc15);

    // ---- Phase 16 ---- (Zeitkonstante ~1,2 s, sanfte Uebergaenge ohne Knacken)
    const tc16 = initial ? 0.01 : 1.2;
    const heM = this._health, onH = this._healthEngaged;
    if (onH && !this._healthLinked) { try { n.healthBus.connect(n.ambBus); this._healthLinked = true; } catch (e) {} }
    const vitLvl = onH ? 0.035 * Math.pow(heM.vitality, 0.9) : 0;
    set(n.vitG.gain, vitLvl, tc16);
    set(n.vitPulseG.gain, vitLvl * 0.3, tc16);
    set(n.vitBreathG.gain, vitLvl * 0.2, tc16);
    const outLvl = onH ? 0.04 * Math.pow(heM.outbreakTension, 0.9) : 0;
    set(n.outG.gain, outLvl, tc16);
    set(n.outPulseG.gain, outLvl * 0.45, tc16);
    const almLvl = onH ? 0.018 * Math.pow(heM.outbreakTension, 0.9) : 0;
    set(n.almG.gain, almLvl, tc16);
    set(n.almPulseG.gain, almLvl * 0.5, tc16);
    const carLvl = onH ? 0.03 * Math.pow(heM.careResilience, 0.9) : 0;
    set(n.carG.gain, carLvl, tc16);
    set(n.carShimG.gain, carLvl > 0 ? 0.3 : 0, tc16);
    set(n.carBreathG.gain, carLvl * 0.25, tc16);

    // ---- Phase 17 ---- (Zeitkonstante ~1,2 s, sanfte Uebergaenge ohne Knacken)
    const tc17 = initial ? 0.01 : 1.2;
    const ju = this._justice, onJ = this._justiceEngaged;
    if (onJ) {
    if (!this._justiceLinked) { try { if (!n.justiceBus) Object.assign(n, n.buildJustice()); n.justiceBus.connect(n.ambBus); this._justiceLinked = true; } catch (e) {} }
    const lawLvl = onJ ? 0.034 * ju.ruleOfLaw * (1 - 0.55 * ju.corruptionIndex) : 0;
    set(n.lawG.gain, lawLvl, tc17);
    set(n.lawBreathG.gain, lawLvl * 0.12, tc17);
    set(n.lawPianoG.gain, lawLvl * 0.5, tc17);
    set(n.lawPulseG.gain, lawLvl * 0.5, tc17);
    const crimeLvl = onJ ? 0.034 * ju.crimeRate : 0;
    const corrLvl = onJ ? 0.034 * ju.corruptionIndex : 0;
    const scandLvl = onJ && ju.scandalActive ? 0.026 : 0;
    for (const [g, pulse, lvl] of [[n.crimeG, n.crimePulseG, crimeLvl], [n.corrG, n.corrPulseG, corrLvl], [n.scandG, n.scandPulseG, scandLvl]]) {
      set(g.gain, lvl, tc17);
      set(pulse.gain, lvl * 0.55, tc17);
    }
    }
    // ---- Phase 18 ---- (Zeitkonstante 1,2 s, sanfte Uebergaenge ohne Knacken)
    if (this._scienceEngaged) {
      const tc18 = initial ? 0.01 : 1.2;
      const sc = this._science;
      if (!this._scienceLinked) { try { if (!n.scienceBus) Object.assign(n, n.buildScience()); n.scienceBus.connect(n.ambBus); this._scienceLinked = true; } catch (e) {} }
      const campusLvl = 0.034 * sc.humanCapital;
      const researchLvl = 0.034 * sc.researchOutput;
      const orbitLvl = sc.orbitalActive ? 0.022 : 0;
      const drainLvl = 0.034 * sc.brainDrain;
      set(n.campusG.gain, campusLvl, tc18);
      set(n.campusPulseG.gain, campusLvl * 0.35, tc18);
      set(n.researchG.gain, researchLvl, tc18);
      set(n.researchPulseG.gain, researchLvl * 0.30, tc18);
      set(n.orbitG.gain, orbitLvl * 0.3125, tc18);
      set(n.orbitPulseG.gain, orbitLvl, tc18);
      set(n.drainG.gain, drainLvl, tc18);
      set(n.drainPulseG.gain, drainLvl * 0.20, tc18);
    }
  }

  _rand() { this._seed = (this._seed * 1664525 + 1013904223) >>> 0; return this._seed / 4294967296; }

  _startScheduler() {
    if (this._sched || !this.ctx || this._disposed) return;
    this._schedTime = this.ctx.currentTime + 0.3;
    const tick = () => {
      if (!this.ctx || !this._nodes || this._muted || this._disposed) return;
      const horizon = this.ctx.currentTime + 0.6;
      let guard = 0;
      while (this._schedTime < horizon && guard++ < 64) {
        this._scheduleStep(this._schedTime);
        this._schedTime += 1.5; // ein Schritt = 1.5 s
        this._step++;
      }
    };
    if (this._offline) { // Offline: grosszuegig vorplanen (bis 10 min)
      const end = this.ctx.currentTime + 600;
      let guard = 0;
      while (this._schedTime < end && guard++ < 1000) { this._scheduleStep(this._schedTime); this._schedTime += 1.5; this._step++; }
      return;
    }
    tick();
    this._sched = setInterval(tick, 200);
  }

  _stopScheduler() {
    if (this._sched) { clearInterval(this._sched); this._sched = null; }
    if (this._pending) { clearTimeout(this._pending); this._pending = null; }
  }

  _scheduleStep(t) {
    const n = this._nodes;
    if (!n) return;
    const era = this._era, s = this._sim;
    // Fruehe Epochen: sparsame pentatonische Holz-Impulse (etwa alle 6-9 s)
    const early = 1 - era;
    const ew = this._epochW || [0, 0, 0, 0];
    if (this._rand() < 0.22 * (0.35 + 0.65 * early)) {
      const f = PENTA[Math.floor(this._rand() * PENTA.length)];
      // Phase 7: Antike = weiche Zupf-/Floeten-Impulse, Mittelalter = Zupfimpuls mit Quinte (Laute)
      const tt = t + this._rand() * 0.8, pk = 0.05 + 0.03 * early;
      this._pluck(f, tt, pk, 1.6 + this._rand());
      if (ew[1] > 0.5 && this._rand() < 0.6) this._pluck(f * 1.5 > 900 ? f * 0.75 : f * 1.5, tt + 0.04, pk * 0.6, 1.4);
    }
    // Phase 7 Industrie: zusaetzlicher leiser metallischer Akzent im Takt
    if (ew[2] > 0.3 && this._step % 2 === 0 && this._rand() < 0.5 * ew[2]) this._metal(t + this._rand() * 0.4, 0.018 * ew[2]);
    // Handel/Hafen: leiser Glocken-/Uhrwerk-Tick bei hohem Tech & Handel
    const market = clamp(0.6 * era + 0.4 * s.tradeVolume, 0, 1);
    if (market > 0.25 && this._step % 2 === 0 && this._rand() < 0.5 * market) {
      this._tick(t + this._rand() * 0.5, 0.025 * market);
    }
    // Krieg: gedaempftes Trommel-Motiv (tief, zwei Schlaege) etwa alle 3-6 s
    if (this._tension > 0.15 && this._step % 2 === 1 && this._rand() < 0.35 + 0.5 * this._tension) {
      const a = 0.10 * this._tension;
      this._drum(t, a);
      this._drum(t + 0.42, a * 0.6);
    }
    // Migration: gelegentliches weiches Streicher-Motiv (zwei aufsteigende Toene), etwa alle 6-12 s bei viel Migration
    const migv = s.migrationVolume || 0;
    if (migv > 0.05 && this._step % 4 === 2 && this._rand() < 0.4 + 0.5 * migv) {
      const i = Math.floor(this._rand() * 3);
      const a = 0.05 * Math.sqrt(migv);
      this._stringSwell(PENTA[i + 1], t, a);
      this._stringSwell(PENTA[i + 3], t + 1.1, a * 0.8);
    }
  }

  _stringSwell(f, t, peak) {
    const ctx = this.ctx, n = this._nodes;
    const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = 4;
    const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 1400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.7);
    g.gain.linearRampToValueAtTime(0, t + 2.6);
    o.connect(fl); fl.connect(g); g.connect(n.ambBus);
    o.start(t); const end = t + 2.7; o.stop(end);
    o.onended = () => { for (const x of [o, fl, g]) { try { x.disconnect(); } catch (e) {} } };
  }

  _env(g, t, peak, attack, dur) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setTargetAtTime(0, t + attack, dur / 4);
    g.gain.linearRampToValueAtTime(0, t + attack + dur);
  }

  _pluck(f, t, peak, dur) {
    const ctx = this.ctx, n = this._nodes;
    const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.value = f * 2;
    const h = ctx.createGain(); h.gain.value = 0.18;
    const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 1800;
    const g = ctx.createGain();
    this._env(g, t, peak, 0.03, dur);
    o.connect(fl); o2.connect(h); h.connect(fl); fl.connect(g); g.connect(n.ambBus);
    o.start(t); o2.start(t);
    const end = t + dur + 0.05;
    o.stop(end); o2.stop(end);
    o.onended = () => { for (const x of [o, o2, h, fl, g]) { try { x.disconnect(); } catch (e) {} } };
  }

  _tick(t, peak) {
    const ctx = this.ctx, n = this._nodes;
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(2100, t); o.frequency.exponentialRampToValueAtTime(1500, t + 0.05);
    const g = ctx.createGain();
    this._env(g, t, peak, 0.003, 0.12);
    o.connect(g); g.connect(n.ambBus);
    o.start(t); const end = t + 0.15; o.stop(end);
    o.onended = () => { for (const x of [o, g]) { try { x.disconnect(); } catch (e) {} } };
  }

  _metal(t, peak) {
    const ctx = this.ctx, n = this._nodes;
    const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = 1318.5;
    const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.value = 1318.5 * 2.76;
    const fl = ctx.createBiquadFilter(); fl.type = "bandpass"; fl.frequency.value = 2400; fl.Q.value = 3;
    const g = ctx.createGain();
    this._env(g, t, peak, 0.002, 0.18);
    o.connect(fl); o2.connect(fl); fl.connect(g); g.connect(n.ambBus);
    o.start(t); o2.start(t);
    const end = t + 0.22; o.stop(end); o2.stop(end);
    o.onended = () => { for (const x of [o, o2, fl, g]) { try { x.disconnect(); } catch (e) {} } };
  }

  _drum(t, peak) {
    const ctx = this.ctx, n = this._nodes;
    const o = ctx.createOscillator(); o.type = "sine";
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.25);
    const g = ctx.createGain();
    this._env(g, t, peak, 0.012, 0.7);
    o.connect(g); g.connect(n.ambBus);
    o.start(t); const end = t + 0.8; o.stop(end);
    o.onended = () => { for (const x of [o, g]) { try { x.disconnect(); } catch (e) {} } };
  }

  // ---------- SFX ----------
  playSfx(type, intensity) {
    if (this._disposed || this._muted || !this._unlocked || !this.ctx || !this._nodes) return false;
    if (typeof type !== "string" || !SFX_TYPES.includes(type)) return false;
    const now = this.ctx.currentTime;
    // Rate-Limit: global >= 60 ms, pro Typ >= 150 ms; Polyphonie max. 6
    if (now - this._lastSfx < 0.06) return false;
    if (this._lastByType[type] !== undefined && now - this._lastByType[type] < 0.15) return false;
    if (this._voices >= 6) return false;
    this._lastSfx = now;
    this._lastByType[type] = now;
    this._voices++;
    const done = () => { this._voices = Math.max(0, this._voices - 1); };
    // Phase 9: optionale Intensitaet 0..1 (weggelassen/ungueltig = 1), sanft skaliert
    // Phase 15: Options-Objekt { intensity } wird wie die Zahl gelesen; alles andere wie bisher
    if (intensity && typeof intensity === "object") intensity = intensity.intensity;
    this._sfxScale = typeof intensity === "number" && Number.isFinite(intensity) ? 0.4 + 0.6 * clamp(intensity, 0, 1) : 1;
    try { this["_sfx_" + type](now + 0.005, done); } catch (e) { done(); return false; }
    finally { this._sfxScale = 1; }
    return true;
  }

  // Hilfsbausteine fuer SFX
  _tone(t, o) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || o.dur));
    let head = osc;
    const parts = [osc];
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.lp; head.connect(f); head = f; parts.push(f); }
    const g = ctx.createGain();
    this._env(g, t, o.peak * (o.out ? 1 : this._sfxScale), o.attack || 0.01, o.dur);
    head.connect(g); g.connect(o.out || this._nodes.sfxBus); parts.push(g);
    osc.start(t);
    return { osc, parts, end: t + (o.attack || 0.01) + o.dur + 0.02 };
  }

  _noiseHit(t, o) {
    const ctx = this.ctx, n = this._nodes;
    const s = ctx.createBufferSource(); s.buffer = n.ocean.s.buffer;
    const f = ctx.createBiquadFilter(); f.type = o.type || "bandpass"; f.frequency.value = o.f; f.Q.value = o.q || 1;
    const g = ctx.createGain();
    this._env(g, t, o.peak * this._sfxScale, o.attack || 0.005, o.dur);
    s.connect(f); f.connect(g); g.connect(n.sfxBus);
    s.start(t, (t * 0.37) % 3);
    return { osc: s, parts: [s, f, g], end: t + (o.attack || 0.005) + o.dur + 0.02 };
  }

  _finish(voices, done) {
    let end = 0, lead = voices[0].osc;
    for (const v of voices) { end = Math.max(end, v.end); try { v.osc.stop(v.end); } catch (e) {} }
    let fired = false;
    const clean = () => {
      if (fired) return; fired = true;
      for (const v of voices) for (const x of v.parts) { try { x.disconnect(); } catch (e) {} }
      done();
    };
    lead.onended = clean;
  }

  _sfx_click(t, done) {
    this._finish([this._tone(t, { f: 1200, f2: 900, dur: 0.05, peak: 0.10, attack: 0.004 })], done);
  }
  _sfx_selectProvince(t, done) {
    this._finish([
      this._tone(t, { f: 587.33, dur: 0.22, peak: 0.12, attack: 0.012 }),
      this._tone(t, { f: 880.0, dur: 0.18, peak: 0.05, attack: 0.012 }),
    ], done);
  }
  _sfx_lawEnacted(t, done) {
    this._finish([
      this._tone(t, { f: 392.0, dur: 0.5, peak: 0.11, attack: 0.02, type: "triangle", lp: 2200 }),
      this._tone(t + 0.12, { f: 587.33, dur: 0.55, peak: 0.10, attack: 0.02, type: "triangle", lp: 2200 }),
      this._tone(t + 0.24, { f: 783.99, dur: 0.7, peak: 0.08, attack: 0.02, type: "triangle", lp: 2400 }),
    ], done);
  }
  _sfx_diplomacy(t, done) {
    this._finish([
      this._tone(t, { f: 440.0, dur: 0.35, peak: 0.10, attack: 0.03 }),
      this._tone(t + 0.18, { f: 659.25, dur: 0.45, peak: 0.09, attack: 0.03 }),
    ], done);
  }
  _sfx_warDeclared(t, done) {
    this._finish([
      this._tone(t, { f: 110, f2: 55, dur: 0.9, peak: 0.28, attack: 0.015, glide: 0.4 }),
      this._tone(t, { f: 116.54, dur: 0.8, peak: 0.10, attack: 0.02, type: "triangle", lp: 400 }),
      this._noiseHit(t, { f: 300, q: 0.8, dur: 0.25, peak: 0.25, type: "lowpass" }),
    ], done);
  }
  _sfx_peaceTreaty(t, done) {
    this._finish([
      this._tone(t, { f: 659.25, dur: 0.6, peak: 0.09, attack: 0.04 }),
      this._tone(t + 0.2, { f: 587.33, dur: 0.6, peak: 0.09, attack: 0.04 }),
      this._tone(t + 0.4, { f: 440.0, dur: 0.9, peak: 0.10, attack: 0.05 }),
    ], done);
  }
  _sfx_districtBuilt(t, done) {
    this._finish([
      this._noiseHit(t, { f: 1400, q: 2, dur: 0.08, peak: 0.22 }),
      this._noiseHit(t + 0.11, { f: 1100, q: 2, dur: 0.08, peak: 0.18 }),
      this._tone(t + 0.2, { f: 493.88, dur: 0.35, peak: 0.09, attack: 0.015, type: "triangle", lp: 2000 }),
    ], done);
  }
  // ---- Phase 5 ----
  _sfx_blockadeImposed(t, done) {
    // Nebelhorn: tiefer, metallisch-dumpfer Ruf, leicht fallend
    this._finish([
      this._tone(t, { f: 98.0, f2: 92.5, dur: 1.3, peak: 0.16, attack: 0.18, type: "sawtooth", lp: 420, glide: 1.1 }),
      this._tone(t, { f: 146.83, f2: 138.6, dur: 1.25, peak: 0.09, attack: 0.2, type: "triangle", lp: 500, glide: 1.1 }),
      this._tone(t + 0.05, { f: 270.5, dur: 1.0, peak: 0.02, attack: 0.25 }),
    ], done);
  }
  _sfx_blockadeLifted(t, done) {
    // Horn oeffnet sich nach oben, danach heller Quint-Klang
    this._finish([
      this._tone(t, { f: 92.5, f2: 110.0, dur: 0.9, peak: 0.13, attack: 0.15, type: "triangle", lp: 600, glide: 0.8 }),
      this._tone(t + 0.55, { f: 587.33, dur: 0.7, peak: 0.08, attack: 0.04, type: "triangle", lp: 2400 }),
      this._tone(t + 0.7, { f: 880.0, dur: 0.8, peak: 0.05, attack: 0.05 }),
    ], done);
  }
  _sfx_famineAlert(t, done) {
    // hohler, fallender Ruf (kleine Terz abwaerts), trocken
    this._finish([
      this._tone(t, { f: 349.23, dur: 0.45, peak: 0.10, attack: 0.05, type: "triangle", lp: 1200 }),
      this._tone(t + 0.32, { f: 293.66, dur: 0.8, peak: 0.11, attack: 0.05, type: "triangle", lp: 1100 }),
      this._tone(t + 0.32, { f: 146.83, dur: 0.9, peak: 0.06, attack: 0.08 }),
    ], done);
  }
  _sfx_epochAdvance(t, done) {
    // aufsteigender Quint-/Oktav-Bogen mit leisem Glockenschimmer
    this._finish([
      this._tone(t, { f: 293.66, dur: 0.6, peak: 0.10, attack: 0.03, type: "triangle", lp: 2200 }),
      this._tone(t + 0.18, { f: 440.0, dur: 0.6, peak: 0.09, attack: 0.03, type: "triangle", lp: 2400 }),
      this._tone(t + 0.36, { f: 587.33, dur: 0.9, peak: 0.09, attack: 0.03, type: "triangle", lp: 2600 }),
      this._tone(t + 0.54, { f: 1174.66, dur: 1.2, peak: 0.035, attack: 0.02 }),
    ], done);
  }
  _sfx_bookmarkSaved(t, done) {
    // kurzer, leiser Doppel-Tick mit kleinem Glockenton
    this._finish([
      this._tone(t, { f: 1568.0, dur: 0.05, peak: 0.06, attack: 0.003 }),
      this._tone(t + 0.07, { f: 2093.0, dur: 0.18, peak: 0.05, attack: 0.003 }),
    ], done);
  }

  // ---- Phase 7 ----
  _sfx_monument_complete(t, done) {
    // wuerdige kurze Fanfare: Dreiklang aufsteigend D4-F#4-A4, Schlussklang D5 mit Quinte
    this._finish([
      this._tone(t, { f: 293.66, dur: 0.35, peak: 0.09, attack: 0.02, type: "triangle", lp: 2000 }),
      this._tone(t + 0.16, { f: 369.99, dur: 0.35, peak: 0.09, attack: 0.02, type: "triangle", lp: 2100 }),
      this._tone(t + 0.32, { f: 440.0, dur: 0.4, peak: 0.09, attack: 0.02, type: "triangle", lp: 2200 }),
      this._tone(t + 0.5, { f: 587.33, dur: 1.3, peak: 0.10, attack: 0.03, type: "triangle", lp: 2400 }),
      this._tone(t + 0.5, { f: 880.0, dur: 1.2, peak: 0.05, attack: 0.04 }),
      this._tone(t + 0.5, { f: 146.83, dur: 1.3, peak: 0.06, attack: 0.05 }),
    ], done);
  }
  _sfx_trade_treaty(t, done) {
    // warmer Zweiklang: grosse Terz D4 -> F#4, weich anschwellend
    this._finish([
      this._tone(t, { f: 293.66, dur: 0.7, peak: 0.09, attack: 0.06, type: "triangle", lp: 1400 }),
      this._tone(t + 0.22, { f: 369.99, dur: 0.9, peak: 0.09, attack: 0.06, type: "triangle", lp: 1500 }),
      this._tone(t + 0.22, { f: 587.33, dur: 0.8, peak: 0.03, attack: 0.08 }),
    ], done);
  }
  _sfx_embargo(t, done) {
    // gedaempfter tiefer Impuls, kurz und trocken
    this._finish([
      this._tone(t, { f: 82.41, f2: 61.74, dur: 0.7, peak: 0.20, attack: 0.012, glide: 0.35, lp: 260, type: "triangle" }),
      this._noiseHit(t, { f: 180, q: 0.7, dur: 0.18, peak: 0.14, type: "lowpass" }),
      this._tone(t + 0.02, { f: 123.47, dur: 0.5, peak: 0.05, attack: 0.02, type: "triangle", lp: 300 }),
    ], done);
  }
  _sfx_fiscal_crisis(t, done) {
    // subtiler Warnakkord: kleine Sekunde / Tritonus-Reibung, zweimal leise pochend
    this._finish([
      this._tone(t, { f: 311.13, dur: 0.45, peak: 0.07, attack: 0.04, type: "triangle", lp: 1300 }),
      this._tone(t, { f: 329.63, dur: 0.45, peak: 0.06, attack: 0.04, type: "triangle", lp: 1300 }),
      this._tone(t, { f: 440.0, dur: 0.45, peak: 0.04, attack: 0.04, type: "sine" }),
      this._tone(t + 0.4, { f: 293.66, dur: 0.8, peak: 0.07, attack: 0.04, type: "triangle", lp: 1200 }),
      this._tone(t + 0.4, { f: 311.13, dur: 0.8, peak: 0.06, attack: 0.04, type: "triangle", lp: 1200 }),
    ], done);
  }

  // ---- Phase 8 ----
  _sfx_rail_complete(t, done) {
    // kurzes, helles metallisch-warmes Aufwaerts-Intervall (Quinte A4 -> E5) mit leisem metallischem Schimmer
    this._finish([
      this._tone(t, { f: 440.0, dur: 0.35, peak: 0.08, attack: 0.008, type: "triangle", lp: 2600 }),
      this._tone(t + 0.14, { f: 659.25, dur: 0.7, peak: 0.08, attack: 0.008, type: "triangle", lp: 3000 }),
      this._tone(t + 0.14, { f: 659.25 * 2.76, dur: 0.3, peak: 0.012, attack: 0.003 }),
      this._tone(t, { f: 880.0, dur: 0.25, peak: 0.02, attack: 0.004 }),
      this._noiseHit(t, { f: 3200, q: 2.5, dur: 0.06, peak: 0.05 }),
    ], done);
  }
  _sfx_supply_bottleneck(t, done) {
    // kurzer, trockener gedaempfter Doppelimpuls
    this._finish([
      this._tone(t, { f: 196.0, f2: 150.0, dur: 0.12, peak: 0.13, attack: 0.004, glide: 0.08, type: "triangle", lp: 520 }),
      this._noiseHit(t, { f: 420, q: 1.0, dur: 0.07, peak: 0.07, type: "lowpass" }),
      this._tone(t + 0.17, { f: 185.0, f2: 140.0, dur: 0.14, peak: 0.11, attack: 0.004, glide: 0.08, type: "triangle", lp: 480 }),
      this._noiseHit(t + 0.17, { f: 380, q: 1.0, dur: 0.07, peak: 0.06, type: "lowpass" }),
    ], done);
  }
  _sfx_labor_crisis(t, done) {
    // ruhiger, tiefer Moll-Hinweis: D3 mit kleiner Terz F3, weich anschwellend, dann A2
    this._finish([
      this._tone(t, { f: 146.83, dur: 1.1, peak: 0.09, attack: 0.12, type: "triangle", lp: 700 }),
      this._tone(t + 0.1, { f: 174.61, dur: 1.0, peak: 0.07, attack: 0.14, type: "triangle", lp: 700 }),
      this._tone(t + 0.55, { f: 110.0, dur: 1.2, peak: 0.08, attack: 0.18, type: "sine" }),
    ], done);
  }

  // ---- Phase 9 Ereignis-Signale ----
  _sfx_institution_reform(t, done) {
    // klarer, wuerdevoller Zweiklang: D4, dann A4 (Quinte), reine Sinus-/Dreiecktoene mit ruhigem Ausklang
    this._finish([
      this._tone(t, { f: 293.66, dur: 0.9, peak: 0.11, attack: 0.02, type: "triangle", lp: 2200 }),
      this._tone(t, { f: 587.33, dur: 0.7, peak: 0.035, attack: 0.02 }),
      this._tone(t + 0.32, { f: 440.0, dur: 1.2, peak: 0.11, attack: 0.025, type: "triangle", lp: 2400 }),
      this._tone(t + 0.32, { f: 880.0, dur: 0.9, peak: 0.03, attack: 0.025 }),
    ], done);
  }
  _sfx_pact_signed(t, done) {
    // warmer, aufsteigender Akkord D4 - Fis4 - A4 - D5, weich angesetzt
    this._finish([
      this._tone(t, { f: 293.66, dur: 1.3, peak: 0.08, attack: 0.06, type: "triangle", lp: 1600 }),
      this._tone(t + 0.16, { f: 369.99, dur: 1.2, peak: 0.075, attack: 0.06, type: "triangle", lp: 1700 }),
      this._tone(t + 0.32, { f: 440.0, dur: 1.2, peak: 0.075, attack: 0.06, type: "sine" }),
      this._tone(t + 0.48, { f: 587.33, dur: 1.4, peak: 0.07, attack: 0.07, type: "sine" }),
    ], done);
  }
  _sfx_frontline_breakthrough(t, done) {
    // markanter, aber kontrollierter Tief-Impuls: Pauke D1 mit Tonhoehen-Fall, dumpfer Schlag, kurzer Nachhall
    this._finish([
      this._tone(t, { f: 82.0, f2: 36.71, dur: 0.9, peak: 0.2, attack: 0.004, glide: 0.22, type: "sine" }),
      this._tone(t, { f: 110.0, f2: 55.0, dur: 0.35, peak: 0.07, attack: 0.003, glide: 0.15, type: "triangle", lp: 300 }),
      this._noiseHit(t, { f: 260, q: 0.8, dur: 0.18, peak: 0.08, type: "lowpass" }),
      this._tone(t + 0.28, { f: 73.42, dur: 0.7, peak: 0.06, attack: 0.02, type: "sine" }),
    ], done);
  }

  // ---- Phase 10 Ereignis-Signale ----
  _sfx_golden_age(t, done) {
    // festlicher, warmer Mehrklang: Dur-Akkord D4/Fis4/A4/D5 weich angesetzt, dazu Fis5/A5 als heller Glanz,
    // sanfter langer Ausklang
    this._finish([
      this._tone(t, { f: 293.66, dur: 2.2, peak: 0.07, attack: 0.12, type: "triangle", lp: 1800 }),
      this._tone(t + 0.04, { f: 369.99, dur: 2.1, peak: 0.06, attack: 0.14, type: "triangle", lp: 1800 }),
      this._tone(t + 0.08, { f: 440.0, dur: 2.1, peak: 0.06, attack: 0.16, type: "sine" }),
      this._tone(t + 0.12, { f: 587.33, dur: 2.2, peak: 0.055, attack: 0.18, type: "sine" }),
      this._tone(t + 0.3, { f: 739.99, dur: 1.8, peak: 0.025, attack: 0.2, type: "sine" }),
      this._tone(t + 0.42, { f: 880.0, dur: 1.8, peak: 0.02, attack: 0.22, type: "sine" }),
      this._tone(t, { f: 146.83, dur: 2.3, peak: 0.05, attack: 0.15, type: "sine" }),
    ], done);
  }
  _sfx_climate_event(t, done) {
    // atmosphaerischer Wind-/Tiefimpuls: anschwellender, wandernder Wind (Bandrauschen) ueber einem tiefen,
    // langsam fallenden Grundton D1, trockener Nachhall
    const wind = this._noiseHit(t, { f: 700, q: 0.7, dur: 1.8, peak: 0.11, attack: 0.55, type: "bandpass" });
    try { wind.parts[1].frequency.setValueAtTime(500, t); wind.parts[1].frequency.exponentialRampToValueAtTime(1400, t + 0.9); wind.parts[1].frequency.exponentialRampToValueAtTime(420, t + 2.3); } catch (e) {}
    this._finish([
      wind,
      this._noiseHit(t + 0.1, { f: 2600, q: 0.9, dur: 1.4, peak: 0.035, attack: 0.5, type: "bandpass" }),
      this._tone(t, { f: 55.0, f2: 36.71, dur: 2.0, peak: 0.14, attack: 0.35, glide: 1.6, type: "sine" }),
      this._tone(t + 0.2, { f: 73.42, dur: 1.6, peak: 0.05, attack: 0.4, type: "triangle", lp: 220 }),
    ], done);
  }
  _sfx_cultural_renaissance(t, done) {
    // heller, aufsteigender Harfen-/Klangfarben-Arpeggio D5-E5-Fis5-A5-B5-D6, gezupft mit kurzem Anschlag
    // und leichtem Oberton-Glanz
    const notes = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];
    const v = [];
    notes.forEach((f, i) => {
      const tt = t + i * 0.11, last = i === notes.length - 1;
      v.push(this._tone(tt, { f, dur: last ? 1.6 : 0.9, peak: 0.065 - i * 0.003, attack: 0.004, type: "triangle", lp: 4200 }));
      v.push(this._tone(tt, { f: f * 2, dur: last ? 0.9 : 0.45, peak: 0.014, attack: 0.003, type: "sine" }));
    });
    this._finish(v, done);
  }

  // ---- Phase 11 Ereignis-Signale ----
  _sfx_tech_breakthrough(t, done) {
    // klarer, aufsteigender Forschungs-Dreiklang E5 - G5 - B5, hell und praezise, kurzer Anschlag,
    // leiser Oktav-Glanz; Gesamtdauer <= 1,2 s
    const notes = [659.25, 783.99, 987.77];
    const v = [];
    notes.forEach((f, i) => {
      const tt = t + i * 0.16, last = i === notes.length - 1;
      v.push(this._tone(tt, { f, dur: last ? 0.8 : 0.5, peak: 0.075, attack: 0.004, type: "triangle", lp: 5000 }));
      v.push(this._tone(tt, { f: f * 2, dur: last ? 0.45 : 0.25, peak: 0.016, attack: 0.003, type: "sine" }));
    });
    this._finish(v, done);
  }
  _sfx_financial_crisis(t, done) {
    // tiefer, warnender Moll-Impuls: D2 mit Moll-Terz F2 und Quinte A2, weich angesetzt, dazu ein leiser
    // fallender Grundton D2 -> D1; zurueckhaltend, nicht schrill; Gesamtdauer <= 1,4 s
    this._finish([
      this._tone(t, { f: 73.42, dur: 1.12, peak: 0.13, attack: 0.05, type: "triangle", lp: 500 }),
      this._tone(t + 0.12, { f: 87.31, dur: 1.02, peak: 0.08, attack: 0.06, type: "triangle", lp: 600 }),
      this._tone(t + 0.24, { f: 110.0, dur: 0.9, peak: 0.06, attack: 0.06, type: "sine" }),
      this._tone(t + 0.3, { f: 73.42, f2: 36.71, dur: 0.82, peak: 0.06, attack: 0.1, glide: 0.9, type: "sine" }),
    ], done);
  }
  _sfx_port_opened(t, done) {
    // warmes Hafen-Motiv: weiches Nebelhorn D2/A2 (leicht anschwellend) und danach eine warme Hafenglocke
    // D5 mit leisen Glocken-Teiltonen; Gesamtdauer <= 1,3 s
    this._finish([
      this._tone(t, { f: 73.42, dur: 0.85, peak: 0.11, attack: 0.12, type: "triangle", lp: 420 }),
      this._tone(t, { f: 110.0, dur: 0.8, peak: 0.06, attack: 0.14, type: "sawtooth", lp: 380 }),
      this._tone(t + 0.5, { f: 587.33, dur: 0.75, peak: 0.06, attack: 0.004, type: "sine" }),
      this._tone(t + 0.5, { f: 587.33 * 2.76, dur: 0.4, peak: 0.018, attack: 0.003, type: "sine" }),
      this._tone(t + 0.5, { f: 587.33 * 5.4, dur: 0.2, peak: 0.007, attack: 0.003, type: "sine" }),
    ], done);
  }

  // ---- Phase 12 Ereignis-Signale ----
  _sfx_metropolis_born(t, done) {
    // warmer, feierlicher Dur-Akkord G3/D4/G4/B4, weich angesetzt, mit sanftem Glocken-Schimmer
    // (Glocke D6 mit leisem Teilton 2.76x), Gesamtdauer <= 1,6 s
    this._finish([
      this._tone(t, { f: 196.0, dur: 1.4, peak: 0.06, attack: 0.08, type: "triangle", lp: 900 }),
      this._tone(t + 0.03, { f: 293.66, dur: 1.4, peak: 0.06, attack: 0.09, type: "triangle", lp: 1600 }),
      this._tone(t + 0.06, { f: 392.0, dur: 1.35, peak: 0.055, attack: 0.1, type: "sine" }),
      this._tone(t + 0.09, { f: 493.88, dur: 1.3, peak: 0.045, attack: 0.11, type: "sine" }),
      this._tone(t + 0.3, { f: 1174.66, dur: 1.1, peak: 0.035, attack: 0.004, type: "sine" }),
      this._tone(t + 0.3, { f: 1174.66 * 2.76, dur: 0.5, peak: 0.010, attack: 0.003, type: "sine" }),
      this._tone(t + 0.62, { f: 1567.98, dur: 0.8, peak: 0.018, attack: 0.004, type: "sine" }),
    ], done);
  }
  _sfx_labor_strike(t, done) {
    // trockener, markanter Metall-/Amboss-Doppelschlag (kurzer bandpassgefilterter Schlag plus
    // inharmonische Metall-Teiltoene) und tiefer Moll-Resonanzpuls D2/F2/A2, Gesamtdauer <= 1,4 s
    const hit = (tt, k) => [
      this._noiseHit(tt, { f: 2600, q: 2.2, dur: 0.09, peak: 0.07 * k, attack: 0.002, type: "bandpass" }),
      this._tone(tt, { f: 1046.5, dur: 0.16, peak: 0.05 * k, attack: 0.002, type: "square", lp: 3200 }),
      this._tone(tt, { f: 1046.5 * 2.76, dur: 0.11, peak: 0.025 * k, attack: 0.002, type: "sine" }),
      this._tone(tt, { f: 1046.5 * 5.4, dur: 0.06, peak: 0.010 * k, attack: 0.002, type: "sine" }),
    ];
    this._finish([
      ...hit(t, 1),
      ...hit(t + 0.19, 0.85),
      this._tone(t + 0.2, { f: 73.42, dur: 1.0, peak: 0.10, attack: 0.03, type: "sine" }),
      this._tone(t + 0.22, { f: 87.31, dur: 0.95, peak: 0.06, attack: 0.04, type: "triangle", lp: 400 }),
      this._tone(t + 0.24, { f: 110.0, dur: 0.9, peak: 0.045, attack: 0.05, type: "sine" }),
    ], done);
  }
  _sfx_migration_wave(t, done) {
    // schwebender, weich wandernder Stereo-Choral-/Streicher-Bogen: D4 - F4 - A4 - D5, langsam anschwellend,
    // mit sanfter Stereo-Pan-Bewegung von links nach rechts (Fallback ohne createStereoPanner: mittig),
    // Gesamtdauer <= 1,7 s
    const ctx = this.ctx;
    let pan = null, out;
    if (typeof ctx.createStereoPanner === "function") {
      try {
        pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(-0.75, t);
        pan.pan.linearRampToValueAtTime(0.75, t + 1.3);
        pan.connect(this._nodes.sfxBus);
      } catch (e) { pan = null; }
    }
    out = pan || this._nodes.sfxBus;
    const k = pan ? this._sfxScale : 1; // mit eigenem Ziel wendet _tone die Intensitaet nicht selbst an
    const v = [
      this._tone(t, { f: 293.66, dur: 1.2, peak: 0.06 * k, attack: 0.3, type: "sawtooth", lp: 1400, out: pan ? out : undefined }),
      this._tone(t + 0.08, { f: 349.23, dur: 1.12, peak: 0.05 * k, attack: 0.32, type: "triangle", lp: 1600, out: pan ? out : undefined }),
      this._tone(t + 0.16, { f: 440.0, dur: 1.06, peak: 0.05 * k, attack: 0.34, type: "sawtooth", lp: 1500, out: pan ? out : undefined }),
      this._tone(t + 0.24, { f: 587.33, dur: 1.0, peak: 0.035 * k, attack: 0.34, type: "triangle", lp: 1800, out: pan ? out : undefined }),
      this._tone(t, { f: 146.83, dur: 1.2, peak: 0.035 * k, attack: 0.36, type: "sine", out: pan ? out : undefined }),
    ];
    if (pan) v[0].parts.push(pan);
    this._finish(v, done);
  }

  // ---- Phase 13 Ereignis-Signale ----
  _sfx_megaproject_complete(t, done) {
    // erhabener, monumentaler Messing-Akkord-Aufschwung: C2-Fundament, C3/G3/C4/E4/G4 (Saegezahn, warm
    // gefiltert), langsam anschwellend, danach heller Glocken-Glanz C6, sauberer Ausklang; Gesamtdauer <= 2,0 s
    this._finish([
      this._tone(t, { f: 65.41, dur: 1.6, peak: 0.07, attack: 0.25, type: "sine" }),
      this._tone(t, { f: 130.81, dur: 1.55, peak: 0.055, attack: 0.28, type: "sawtooth", lp: 900 }),
      this._tone(t + 0.04, { f: 196.0, dur: 1.5, peak: 0.045, attack: 0.3, type: "sawtooth", lp: 1100 }),
      this._tone(t + 0.08, { f: 261.63, dur: 1.45, peak: 0.045, attack: 0.3, type: "sawtooth", lp: 1400 }),
      this._tone(t + 0.12, { f: 329.63, dur: 1.4, peak: 0.035, attack: 0.32, type: "triangle", lp: 1800 }),
      this._tone(t + 0.16, { f: 392.0, dur: 1.35, peak: 0.03, attack: 0.32, type: "triangle", lp: 2000 }),
      this._tone(t + 0.55, { f: 1046.5, dur: 1.1, peak: 0.03, attack: 0.004, type: "sine" }),
      this._tone(t + 0.55, { f: 1046.5 * 2.76, dur: 0.5, peak: 0.008, attack: 0.003, type: "sine" }),
    ], done);
  }
  _sfx_grid_blackout(t, done) {
    // dramatischer, gedaempfter Stromabfall: Brummen faellt von 100 Hz auf 35 Hz ab (Tiefpass), dazu zwei
    // trockene Relais-Klacken (kurzer Bandpass-Schlag plus tiefer Klack) und ein leiser Rest-Hauch;
    // Gesamtdauer <= 1,8 s
    const relay = (tt, k) => [
      this._noiseHit(tt, { f: 1800, q: 1.6, dur: 0.05, peak: 0.06 * k, attack: 0.001, type: "bandpass" }),
      this._tone(tt, { f: 180.0, f2: 90.0, dur: 0.06, peak: 0.05 * k, attack: 0.001, type: "triangle", lp: 700 }),
    ];
    this._finish([
      this._tone(t, { f: 100.0, f2: 35.0, dur: 1.35, peak: 0.11, attack: 0.02, glide: 1.3, type: "triangle", lp: 380 }),
      this._tone(t, { f: 200.0, f2: 70.0, dur: 1.2, peak: 0.035, attack: 0.02, glide: 1.2, type: "sine", lp: 500 }),
      ...relay(t + 0.05, 1),
      ...relay(t + 0.42, 0.8),
      this._noiseHit(t + 0.5, { f: 300, q: 0.8, dur: 0.9, peak: 0.02, attack: 0.2, type: "lowpass" }),
    ], done);
  }
  _sfx_clean_transition(t, done) {
    // heller, harmonischer Aufwaerts-Klang: Glocken-/Windspiel-Akkord D5 - Fis5 - A5 - D6 - Fis6, nacheinander
    // angeschlagen, mit leisen Glocken-Teiltoenen und luftigem Wind-Hauch; Gesamtdauer <= 1,8 s
    const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98];
    const v = [];
    notes.forEach((f, i) => {
      const tt = t + i * 0.11, last = i === notes.length - 1;
      v.push(this._tone(tt, { f, dur: last ? 1.1 : 0.8, peak: 0.05, attack: 0.003, type: "sine" }));
      v.push(this._tone(tt, { f: f * 2.76, dur: 0.3, peak: 0.010, attack: 0.002, type: "sine" }));
    });
    v.push(this._noiseHit(t, { f: 3800, q: 0.6, dur: 1.3, peak: 0.018, attack: 0.35, type: "bandpass" }));
    this._finish(v, done);
  }

  // ---- Phase 14 Ereignis-Signale ----
  _sfx_disaster_strike(t, done) {
    // tiefes, druckvolles Grollen (Sinus 42 -> 26 Hz, Dreieck 63 Hz tiefpassgefiltert, tiefes Rauschen) mit
    // kurzem Sturm-/Beben-Impuls am Anfang (Bandpass-Windstoss ~900 Hz, dumpfer Bebenschlag ~120 Hz);
    // Gesamtdauer <= 2,0 s
    this._finish([
      this._tone(t, { f: 42.0, f2: 26.0, dur: 1.6, peak: 0.12, attack: 0.05, glide: 1.5, type: "sine" }),
      this._tone(t, { f: 63.0, f2: 40.0, dur: 1.45, peak: 0.05, attack: 0.06, glide: 1.3, type: "triangle", lp: 220 }),
      this._noiseHit(t, { f: 150, q: 0.7, dur: 1.5, peak: 0.07, attack: 0.06, type: "lowpass" }),
      this._noiseHit(t + 0.02, { f: 900, q: 0.6, dur: 0.4, peak: 0.05, attack: 0.015, type: "bandpass" }),
      this._noiseHit(t + 0.03, { f: 120, q: 0.9, dur: 0.3, peak: 0.06, attack: 0.004, type: "lowpass" }),
      this._tone(t + 0.03, { f: 90.0, f2: 45.0, dur: 0.25, peak: 0.06, attack: 0.004, type: "sine" }),
    ], done);
  }
  _sfx_emergency_mobilized(t, done) {
    // klarer, entschlossener Zweiklang-Einsatzruf (Zivilschutz-/Hilfskonvoi-Signal): A4 - D5, zweimal gerufen,
    // Dreieck warm gefiltert, mit kurzem, bestimmtem Anschlag und leisem Grundton D3; Gesamtdauer <= 1,6 s
    const call = (tt, f, k, dur) => [
      this._tone(tt, { f, dur, peak: 0.075 * k, attack: 0.012, type: "triangle", lp: 2200 }),
      this._tone(tt, { f: f * 2, dur: dur * 0.6, peak: 0.015 * k, attack: 0.01, type: "sine" }),
    ];
    this._finish([
      ...call(t, 440.0, 1, 0.26),
      ...call(t + 0.27, 587.33, 1, 0.34),
      ...call(t + 0.68, 440.0, 0.9, 0.26),
      ...call(t + 0.95, 587.33, 0.95, 0.5),
      this._tone(t, { f: 146.83, dur: 1.35, peak: 0.03, attack: 0.05, type: "sine" }),
    ], done);
  }
  _sfx_reconstruction_complete(t, done) {
    // heller, warmer Abschluss-Akkord fuer erfolgreichen Wiederaufbau: D-Dur D3 / D4 / Fis4 / A4 / D5,
    // weich angesetzt, nacheinander aufgebaut, mit sanftem Glocken-Glanz D6; Gesamtdauer <= 1,9 s
    this._finish([
      this._tone(t, { f: 146.83, dur: 1.55, peak: 0.06, attack: 0.07, type: "triangle", lp: 800 }),
      this._tone(t + 0.05, { f: 293.66, dur: 1.5, peak: 0.055, attack: 0.08, type: "triangle", lp: 1600 }),
      this._tone(t + 0.12, { f: 369.99, dur: 1.42, peak: 0.045, attack: 0.09, type: "sine" }),
      this._tone(t + 0.19, { f: 440.0, dur: 1.35, peak: 0.04, attack: 0.09, type: "sine" }),
      this._tone(t + 0.26, { f: 587.33, dur: 1.28, peak: 0.035, attack: 0.08, type: "triangle", lp: 2600 }),
      this._tone(t + 0.5, { f: 1174.66, dur: 1.0, peak: 0.026, attack: 0.004, type: "sine" }),
      this._tone(t + 0.5, { f: 1174.66 * 2.76, dur: 0.45, peak: 0.007, attack: 0.003, type: "sine" }),
    ], done);
  }

  // ---- Phase 15 Ereignis-Signale ----
  _sfx_intel_op_launched(t, done) {
    // praegnanter, gedaempfter Zwei-Ton-Datenimpuls: E4 - B4, zwei kurze, weich gefilterte Impulse
    // (Dreieck, Tiefpass 1,2 kHz) mit leisem Daten-Rascheln (Bandpass ~1,4 kHz); Gesamtdauer <= 1,2 s
    this._finish([
      this._tone(t, { f: 329.63, dur: 0.16, peak: 0.075, attack: 0.008, type: "triangle", lp: 1200 }),
      this._tone(t, { f: 659.25, dur: 0.10, peak: 0.014, attack: 0.006, type: "sine" }),
      this._tone(t + 0.17, { f: 493.88, dur: 0.42, peak: 0.07, attack: 0.01, type: "triangle", lp: 1400 }),
      this._tone(t + 0.17, { f: 987.77, dur: 0.22, peak: 0.012, attack: 0.008, type: "sine" }),
      this._noiseHit(t + 0.02, { f: 1400, q: 1.2, dur: 0.3, peak: 0.018, attack: 0.01, type: "bandpass" }),
      this._tone(t, { f: 164.81, dur: 0.55, peak: 0.025, attack: 0.03, type: "sine" }),
    ], done);
  }
  _sfx_cyber_alert(t, done) {
    // klarer, nicht schriller Warn-Akkord: zwei gedaempfte Akkord-Stoesse (A3 + C4 + Es4, verminderter
    // Dreiklang als Warnfarbe, Dreieck/Sinus, Tiefpass 1,1 kHz) ueber dunklem Grundton A2; Gesamtdauer <= 1,6 s
    const chord = (tt, k, dur) => [
      this._tone(tt, { f: 220.0, dur, peak: 0.06 * k, attack: 0.02, type: "triangle", lp: 1100 }),
      this._tone(tt, { f: 261.63, dur, peak: 0.05 * k, attack: 0.02, type: "sine" }),
      this._tone(tt, { f: 311.13, dur: dur * 0.9, peak: 0.04 * k, attack: 0.025, type: "triangle", lp: 1100 }),
    ];
    this._finish([
      ...chord(t, 1, 0.34),
      ...chord(t + 0.42, 0.9, 0.8),
      this._tone(t, { f: 110.0, dur: 1.25, peak: 0.04, attack: 0.04, type: "sine" }),
    ], done);
  }
  _sfx_trust_milestone(t, done) {
    // warmer, offener Dreiklang: F-Dur F3 / C4 / F4 / A4 / C5, offen gesetzt, weich angesetzt und
    // nacheinander aufgebaut, mit leisem Glanz F6; Gesamtdauer <= 1,9 s
    this._finish([
      this._tone(t, { f: 174.61, dur: 1.55, peak: 0.055, attack: 0.08, type: "triangle", lp: 900 }),
      this._tone(t + 0.04, { f: 261.63, dur: 1.5, peak: 0.05, attack: 0.09, type: "sine" }),
      this._tone(t + 0.1, { f: 349.23, dur: 1.44, peak: 0.045, attack: 0.09, type: "triangle", lp: 1800 }),
      this._tone(t + 0.17, { f: 440.0, dur: 1.37, peak: 0.04, attack: 0.09, type: "sine" }),
      this._tone(t + 0.24, { f: 523.25, dur: 1.3, peak: 0.035, attack: 0.08, type: "sine" }),
      this._tone(t + 0.48, { f: 1396.91, dur: 0.9, peak: 0.018, attack: 0.005, type: "sine" }),
    ], done);
  }

  // ---- Phase 16 Ereignis-Signale ----
  _sfx_outbreak_alert(t, done) {
    // praegnantes, ruhiges Doppel-Warnsignal bei neuem Ausbruch: zwei weiche, gedaempfte Stoesse
    // (D4 + F4, kleine Terz, Dreieck/Sinus, Tiefpass 1,0 kHz), der zweite etwas tiefer (C4 + Es4),
    // ueber ruhigem Grundton D3; Gesamtdauer <= 1,6 s
    const hit = (tt, f1, f2, k, dur) => [
      this._tone(tt, { f: f1, dur, peak: 0.065 * k, attack: 0.025, type: "triangle", lp: 1000 }),
      this._tone(tt, { f: f2, dur: dur * 0.9, peak: 0.045 * k, attack: 0.03, type: "sine" }),
    ];
    this._finish([
      ...hit(t, 293.66, 349.23, 1, 0.36),
      ...hit(t + 0.46, 261.63, 311.13, 0.9, 0.8),
      this._tone(t, { f: 146.83, dur: 1.3, peak: 0.035, attack: 0.05, type: "sine" }),
    ], done);
  }
  _sfx_vaccine_breakthrough(t, done) {
    // heller, aufsteigender Biotech-/Forschungs-Akkord: E5 - G5 - B5 - E6 nacheinander angeschlagen
    // (Sinus, kurzer klarer Anschlag) mit leisen glaesernen Teiltoenen und sanftem Grundakkord E4/B4;
    // Gesamtdauer <= 1,8 s
    const notes = [659.25, 783.99, 987.77, 1318.51];
    const v = [
      this._tone(t, { f: 329.63, dur: 1.45, peak: 0.035, attack: 0.06, type: "triangle", lp: 1400 }),
      this._tone(t + 0.04, { f: 493.88, dur: 1.4, peak: 0.025, attack: 0.07, type: "sine" }),
    ];
    notes.forEach((f, i) => {
      const tt = t + 0.06 + i * 0.1, last = i === notes.length - 1;
      v.push(this._tone(tt, { f, dur: last ? 1.05 : 0.7, peak: 0.05, attack: 0.004, type: "sine" }));
      v.push(this._tone(tt, { f: f * 2.01, dur: 0.25, peak: 0.008, attack: 0.002, type: "sine" }));
    });
    this._finish(v, done);
  }
  _sfx_health_milestone(t, done) {
    // warmer, aufloesender Klangbogen bei Gesundheits-/Lebenserwartungs-Meilenstein: von der Spannung
    // (G3 + D4 + F4) weich aufgeloest in G-Dur (G3 / B3 / D4 / G4 / B4), langsam anschwellend und
    // ausklingend, mit leisem warmem Glanz D6; Gesamtdauer <= 2,0 s
    this._finish([
      this._tone(t, { f: 349.23, dur: 0.55, peak: 0.03, attack: 0.12, type: "sine" }),
      this._tone(t, { f: 196.0, dur: 1.7, peak: 0.055, attack: 0.12, type: "triangle", lp: 800 }),
      this._tone(t + 0.05, { f: 293.66, dur: 1.6, peak: 0.045, attack: 0.14, type: "sine" }),
      this._tone(t + 0.5, { f: 246.94, dur: 1.25, peak: 0.045, attack: 0.18, type: "triangle", lp: 1500 }),
      this._tone(t + 0.62, { f: 392.0, dur: 1.15, peak: 0.04, attack: 0.18, type: "sine" }),
      this._tone(t + 0.74, { f: 493.88, dur: 1.05, peak: 0.032, attack: 0.16, type: "sine" }),
      this._tone(t + 0.95, { f: 1174.66, dur: 0.8, peak: 0.014, attack: 0.02, type: "sine" }),
    ], done);
  }

  // ---- Phase 17 Ereignis-Signale ----
  _sfx_corruption_scandal(t, done) {
    // kurzer Enthuellung-Akkord: gedaempftes Blech (D/Ab/C), darunter dunkler Nachklang
    const v = [];
    for (const [f, k] of [[146.83, 1], [207.65, 0.8], [261.63, 0.65]]) {
      v.push(this._tone(t, { f, dur: 0.42, peak: 0.055 * k, attack: 0.018, type: "sawtooth", lp: 850 }));
      v.push(this._tone(t + 0.16, { f: f / 2, dur: 1.15, peak: 0.025 * k, attack: 0.08, type: "triangle", lp: 380 }));
    }
    this._finish(v, done);
  }
  _sfx_court_verdict(t, done) {
    // hoelzerner Richterhammer mit kurzem, abklingendem Raumhall
    const v = [];
    for (const [dt, k] of [[0, 1], [0.085, 0.32], [0.17, 0.18], [0.27, 0.09]]) {
      v.push(this._tone(t + dt, { f: 420, f2: 300, glide: 0.06, dur: 0.16, peak: 0.15 * k, attack: 0.003, type: "triangle", lp: 1800 }));
      v.push(this._tone(t + dt, { f: 735, dur: 0.09, peak: 0.06 * k, attack: 0.002, type: "sine" }));
    }
    v.push(this._noiseHit(t, { f: 1100, q: 1.2, dur: 0.055, peak: 0.09, type: "bandpass" }));
    v.sort((x, y) => y.end - x.end); // letzte Reflexion bestimmt das Aufraeumen
    this._finish(v, done);
  }
  _sfx_justice_milestone(t, done) {
    // wuerdevoller, aufhellender Reform-Dreiklang D-Dur
    const v = [this._tone(t, { f: 146.83, dur: 1.6, peak: 0.045, attack: 0.08, type: "triangle", lp: 900 })];
    [293.66, 369.99, 440.00].forEach((f, i) => {
      v.push(this._tone(t + i * 0.16, { f, dur: 1.55 - i * 0.16, peak: 0.055, attack: 0.025, type: "triangle", lp: 1400 + i * 500 }));
      v.push(this._tone(t + i * 0.16 + 0.02, { f: f * 2, dur: 0.8, peak: 0.014, attack: 0.04, type: "sine" }));
    });
    this._finish(v, done);
  }

  // ---- Phase 18 Ereignis-Signale ----
  _sfx_research_breakthrough(t, done) {
    // klarer, aufsteigender kristalliner Durchbruchs-Akkord (D5, F#5, A5, D6, E6)
    const v = [];
    [587.33, 739.99, 880.00, 1174.66, 1318.51].forEach((f, i) => {
      const tt = t + i * 0.11;
      v.push(this._tone(tt, { f, dur: 1.45 - i * 0.08, peak: 0.048, attack: 0.008, type: "sine" }));
      v.push(this._tone(tt, { f: f * 2, dur: 0.65, peak: 0.012, attack: 0.006, type: "sine" }));
    });
    v.push(this._tone(t + 0.44, { f: 293.66, dur: 1.2, peak: 0.035, attack: 0.04, type: "triangle", lp: 1600 }));
    v.sort((x, y) => y.end - x.end);
    this._finish(v, done);
  }
  _sfx_rocket_launch(t, done) {
    // gefilterter Schub-Rausch-Sweep, tiefes Grollen und praeziser Telemetrie-Abschluss-Ping
    const thrust = this._noiseHit(t, { f: 180, q: 0.8, dur: 1.35, peak: 0.20, attack: 0.35, type: "bandpass" });
    thrust.osc.loop = true;
    const fl = thrust.parts[1];
    fl.frequency.setValueAtTime(180, t);
    fl.frequency.exponentialRampToValueAtTime(2600, t + 0.8);
    fl.frequency.exponentialRampToValueAtTime(420, t + 1.7);
    const rumble = this._noiseHit(t, { f: 240, q: 0.6, dur: 1.25, peak: 0.12, attack: 0.20, type: "lowpass" });
    rumble.osc.loop = true;
    const body = this._tone(t, { f: 55, f2: 110, glide: 1.1, dur: 1.3, peak: 0.045, attack: 0.2, type: "triangle", lp: 300 });
    const ping = this._tone(t + 1.75, { f: 1760, dur: 0.32, peak: 0.055, attack: 0.004, type: "sine" });
    const ping2 = this._tone(t + 1.75, { f: 3520, dur: 0.12, peak: 0.010, attack: 0.004, type: "sine" });
    const v = [thrust, rumble, body, ping, ping2];
    v.sort((x, y) => y.end - x.end);
    this._finish(v, done);
  }
  _sfx_brain_drain_alert(t, done) {
    // kurzer, gedaempfter absteigender Warn-Doppelton (F4 -> D4)
    const v = [
      this._tone(t, { f: 349.23, dur: 0.24, peak: 0.075, attack: 0.018, type: "triangle", lp: 850 }),
      this._tone(t + 0.23, { f: 293.66, f2: 285, glide: 0.28, dur: 0.36, peak: 0.070, attack: 0.018, type: "triangle", lp: 650 }),
    ];
    v.sort((x, y) => y.end - x.end);
    this._finish(v, done);
  }

  _sfx_crisisAlert(t, done) {
    this._finish([
      this._tone(t, { f: 466.16, dur: 0.35, peak: 0.10, attack: 0.03, type: "triangle", lp: 1600 }),
      this._tone(t + 0.28, { f: 440.0, dur: 0.5, peak: 0.10, attack: 0.03, type: "triangle", lp: 1600 }),
    ], done);
  }
}

StudioAudio.SFX_TYPES = SFX_TYPES.slice();
StudioAudio.SFX_TYPES_P3 = SFX_TYPES_P3.slice();
StudioAudio.SFX_TYPES_P5 = SFX_TYPES_P5.slice();
StudioAudio.SFX_TYPES_P7 = SFX_TYPES_P7.slice();
StudioAudio.SFX_TYPES_P8 = SFX_TYPES_P8.slice();
StudioAudio.SFX_TYPES_P9 = SFX_TYPES_P9.slice();
StudioAudio.SFX_TYPES_P10 = SFX_TYPES_P10.slice();
StudioAudio.SFX_TYPES_P11 = SFX_TYPES_P11.slice();
StudioAudio.SFX_TYPES_P12 = SFX_TYPES_P12.slice();
StudioAudio.SFX_TYPES_P13 = SFX_TYPES_P13.slice();
StudioAudio.SFX_TYPES_P14 = SFX_TYPES_P14.slice();
StudioAudio.SFX_TYPES_P15 = SFX_TYPES_P15.slice();
StudioAudio.SFX_TYPES_P16 = SFX_TYPES_P16.slice();
StudioAudio.SFX_TYPES_P17 = SFX_TYPES_P17.slice();
StudioAudio.SFX_TYPES_P18 = SFX_TYPES_P18.slice();
StudioAudio.WEATHER_TYPES = WEATHER_TYPES.slice();
StudioAudio.EPOCH_NAMES = EPOCH_NAMES.slice();
StudioAudio.LIMIT_CEIL = LIMIT_CEIL;
export { SFX_TYPES, SFX_TYPES_P3, SFX_TYPES_P5, SFX_TYPES_P7, SFX_TYPES_P8, SFX_TYPES_P9, SFX_TYPES_P10, SFX_TYPES_P11, SFX_TYPES_P12, SFX_TYPES_P13, SFX_TYPES_P14, SFX_TYPES_P15, SFX_TYPES_P16, SFX_TYPES_P17, SFX_TYPES_P18, WEATHER_TYPES, EPOCH_NAMES };
export default StudioAudio;
