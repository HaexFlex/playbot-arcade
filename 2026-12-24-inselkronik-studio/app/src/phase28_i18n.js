import {swiss,normalizeLang,readLang} from "./ui_v22_i18n.js";
export {normalizeLang,readLang};
const pairs={
 "title": [
  "Wissen & Technologie",
  "Knowledge & Technology"
 ],
 "newWorldKnowledge": [
  "Lokales Wissen (Standard)",
  "Local knowledge (default)"
 ],
 "newWorldLegacy": [
  "Bisheriges Modell (Legacy)",
  "Previous model (Legacy)"
 ],
 "layoutCollapse": ["Seitenleiste einklappen","Collapse panel"],
 "layoutExpand": ["Seitenleiste ausklappen","Expand panel"],
 "layoutSheetExpand": ["Bereich aufziehen","Expand panel"],
 "layoutSheetShow": ["Bereich ausklappen","Expand panel"],
 "layoutSheetCollapse": ["Bereich einklappen","Collapse panel"],
 "close": [
  "Schliessen",
  "Close"
 ],
 "mode": [
  "Lokales Wissen",
  "Local knowledge"
 ],
 "on": [
  "An",
  "On"
 ],
 "off": [
  "Aus",
  "Off"
 ],
 "disabled": [
  "Lokales Wissen ist ausgeschaltet. Schalte es ein, um Wissen, Archive und Wissensverlust pro Provinz zu verfolgen.",
  "Local knowledge is off. Turn it on to track knowledge, archives and knowledge loss in each province."
 ],
 "confirmOff": [
  "Ausschalten baut die Welt mit dem aktuellen Seed und den aktuellen Parametern neu auf. Der bisherige Fortschritt geht verloren, wenn du ihn nicht gespeichert hast.",
  "Turning this off rebuilds the world with the current seed and parameters. Unsaved progress will be lost."
 ],
 "confirmOffYes": [
  "Ausschalten und Welt neu aufbauen",
  "Turn off and rebuild world"
 ],
 "cancel": [
  "Abbrechen",
  "Cancel"
 ],
 "advance": [
  "1 Jahr vorspulen",
  "Advance 1 year"
 ],
 "advance10": [
  "10 Jahre vorspulen",
  "Advance 10 years"
 ],
 "tick": [
  "Takt",
  "Tick"
 ],
 "year": [
  "Jahr",
  "Year"
 ],
 "province": [
  "Provinz",
  "Province"
 ],
 "nation": [
  "Reich",
  "Realm"
 ],
 "tree": [
  "Technologiebaum",
  "Technology tree"
 ],
 "world": [
  "Welt",
  "World"
 ],
 "chronicle": [
  "Chronik",
  "Chronicle"
 ],
 "unowned": [
  "Ohne Besitzer",
  "Unowned"
 ],
 "needs": [
  "Benötigt Simulation Phase 28",
  "Needs sim Phase 28"
 ],
 "needsText": [
  "Die bestehende Simulation und die übrigen Ansichten bleiben nutzbar.",
  "The existing simulation and the other views remain available."
 ],
 "error": [
  "Fehler",
  "Error"
 ],
 "busy": [
  "Ein Szenario wird gerade geladen.",
  "A scenario is currently loading."
 ],
 "journalFull": [
  "Das Journal ist voll. Die Änderung wurde nicht ausgeführt.",
  "The journal is full. The change was not applied."
 ],
 "rejected": [
  "Diese Änderung ist derzeit nicht möglich (Abkühlzeit oder bereits bekannte Technologie).",
  "This change is currently not possible (cooldown or already known technology)."
 ],
 "migrated": [
  "Der ältere Speicherstand wurde auf lokales Wissen umgestellt. Ab dem nächsten Takt hängen die lokalen Wirtschaftsboni vom lokalen Wissen ab.",
  "The older save was converted to local knowledge. From the next tick, local economic bonuses depend on local knowledge."
 ],
 "legacy": [
  "Dieses Szenario verwendet weiterhin das bisherige nationale Technologiemodell.",
  "This scenario continues to use the previous national technology model."
 ],
 "domain": [
  "Fachgebiet",
  "Field"
 ],
 "allDomains": [
  "Alle Fachgebiete",
  "All fields"
 ],
 "domain0": [
  "Landwirtschaft und Versorgung",
  "Agriculture and supply"
 ],
 "domain1": [
  "Handwerk und Industrie",
  "Crafts and industry"
 ],
 "domain2": [
  "Verkehr und Handel",
  "Transport and trade"
 ],
 "domain3": [
  "Verwaltung, Bildung und Militär",
  "Administration, education and military"
 ],
 "epoch": [
  "Epoche",
  "Epoch"
 ],
 "technology": [
  "Technologie",
  "Technology"
 ],
 "knowledge": [
  "Lebendiges Wissen",
  "Living knowledge"
 ],
 "archive": [
  "Archiv",
  "Archive"
 ],
 "population": [
  "Bevölkerung",
  "Population"
 ],
 "provinces": [
  "Provinzen",
  "Provinces"
 ],
 "knownCount": [
  "Bekannte Technologien",
  "Known technologies"
 ],
 "average": [
  "Durchschnittliches Wissen",
  "Average knowledge"
 ],
 "loss": [
  "Wissensverlust im letzten Jahr",
  "Knowledge loss in the last year"
 ],
 "empty": [
  "Diese Provinz ist unbewohnt. Ihr Archiv kann weiterhin Wissen bewahren.",
  "This province is uninhabited. Its archive may still preserve knowledge."
 ],
 "showAll": [
  "Auch unbekannte Technologien zeigen",
  "Show unknown technologies too"
 ],
 "noTech": [
  "Noch keine Technologie bekannt. Wähle eine Technologie im Technologiebaum oder starte eine Forschung.",
  "No technology is known yet. Select a technology in the technology tree or start research."
 ],
 "history": [
  "Jahresverlauf (bis zu 60 Jahre)",
  "Annual history (up to 60 years)"
 ],
 "historyWorld": [
  "Weltweiter Durchschnitt des lebendigen Wissens und Anzahl der Provinzen, welche die gewählte Technologie kennen.",
  "Worldwide average of living knowledge and number of provinces that know the selected technology."
 ],
 "historyNone": [
  "Der Verlauf erscheint nach dem ersten vollständigen Jahr.",
  "History appears after the first complete year."
 ],
 "knownProvinces": [
  "Provinzen mit Kenntnis",
  "Provinces that know it"
 ],
 "causes": [
  "Ursachen",
  "Causes"
 ],
 "cause": [
  "Ursache",
  "Cause"
 ],
 "period": [
  "Zeitraum",
  "Period"
 ],
 "current": [
  "Letzter Takt",
  "Last tick"
 ],
 "cumulative": [
  "Gesamt",
  "Cumulative"
 ],
 "incoming": [
  "Zugang",
  "Incoming"
 ],
 "outgoing": [
  "Abgang",
  "Outgoing"
 ],
 "causesHint": [
  "Summe über alle Technologien, in Prozentpunkten.",
  "Sum across all technologies, in percentage points."
 ],
 "c_invention": [
  "Erfindung",
  "Invention"
 ],
 "c_migration": [
  "Migration",
  "Migration"
 ],
 "c_land": [
  "Land",
  "Land"
 ],
 "c_sea": [
  "See",
  "Sea"
 ],
 "c_trade": [
  "Handel",
  "Trade"
 ],
 "c_education": [
  "Bildung",
  "Education"
 ],
 "c_archive": [
  "Archiv",
  "Archive"
 ],
 "c_forgetting": [
  "Vergessen",
  "Forgetting"
 ],
 "c_crisis": [
  "Krise",
  "Crisis"
 ],
 "c_external": [
  "Externe Ereignisse",
  "External events"
 ],
 "strongest": [
  "Stärkste Quelle",
  "Strongest source"
 ],
 "flows": [
  "Wissensströme",
  "Knowledge flows"
 ],
 "noFlows": [
  "Keine Wissensströme im letzten Takt.",
  "No knowledge flows in the last tick."
 ],
 "channel": [
  "Kanal",
  "Channel"
 ],
 "allChannels": [
  "Alle Kanäle",
  "All channels"
 ],
 "allTech": [
  "Alle Technologien",
  "All technologies"
 ],
 "onlySelected": [
  "Nur gewählte Technologie",
  "Selected technology only"
 ],
 "research": [
  "Forschungs-Warteschlange",
  "Research queue"
 ],
 "researchHint": [
  "Bis zu drei Technologien. Das Reich erforscht die erste Technologie, deren Voraussetzungen erfüllt sind.",
  "Up to three technologies. The realm researches the first technology whose prerequisites are met."
 ],
 "slot": [
  "Platz {n}",
  "Slot {n}"
 ],
 "clear": [
  "Leeren",
  "Clear"
 ],
 "addResearch": [
  "In Forschung aufnehmen",
  "Add to research"
 ],
 "chooseTech": [
  "Technologie wählen",
  "Choose a technology"
 ],
 "researchTarget": [
  "Aktuelles Forschungsziel",
  "Current research target"
 ],
 "researchPoints": [
  "Forschungspunkte",
  "Research points"
 ],
 "queueFull": [
  "Die Warteschlange ist voll.",
  "The queue is full."
 ],
 "policy": [
  "Wissens- und Erhaltungspolitik",
  "Knowledge and preservation policy"
 ],
 "knowledgePolicy": [
  "Wissenspolitik",
  "Knowledge policy"
 ],
 "preservation": [
  "Erhaltungspolitik",
  "Preservation policy"
 ],
 "pol0": [
  "Abgeschottet",
  "Closed"
 ],
 "pol1": [
  "Kontrolliert",
  "Controlled"
 ],
 "pol2": [
  "Offen",
  "Open"
 ],
 "polTip0": [
  "Geringste Aufnahme fremden Wissens (Faktor {factor}). Über Reichsgrenzen wird nur halb so viel Wissen weitergegeben.",
  "Lowest uptake of foreign knowledge (factor {factor}). Only half as much knowledge is passed across borders."
 ],
 "polTip1": [
  "Mittlere Aufnahme fremden Wissens (Faktor {factor}).",
  "Moderate uptake of foreign knowledge (factor {factor})."
 ],
 "polTip2": [
  "Höchste Aufnahme fremden Wissens (Faktor {factor}).",
  "Highest uptake of foreign knowledge (factor {factor})."
 ],
 "pre0": [
  "Keine",
  "None"
 ],
 "pre1": [
  "Grundlegend",
  "Basic"
 ],
 "pre2": [
  "Umfassend",
  "Comprehensive"
 ],
 "preTip0": [
  "Archive wachsen um 5 % des Abstands zum lebendigen Wissen pro Jahr, sofern die Provinz Schrift kennt.",
  "Archives close 5% of the gap to living knowledge per year where the province knows writing."
 ],
 "preTip1": [
  "Archive wachsen um 10 % des Abstands zum lebendigen Wissen pro Jahr, sofern die Provinz Schrift kennt.",
  "Archives close 10% of the gap to living knowledge per year where the province knows writing."
 ],
 "preTip2": [
  "Archive wachsen um 20 % des Abstands zum lebendigen Wissen pro Jahr, sofern die Provinz Schrift kennt. Archive verfallen nur halb so schnell.",
  "Archives close 20% of the gap to living knowledge per year where the province knows writing. Archives decay at half the rate."
 ],
 "cost": [
  "Kosten: {n} Geldeinheiten pro Jahr ({per} pro Provinz)",
  "Cost: {n} currency units per year ({per} per province)"
 ],
 "noCost": [
  "Keine direkten Kosten.",
  "No direct cost."
 ],
 "effective": [
  "Wirksame Erhaltung",
  "Effective preservation"
 ],
 "paid": [
  "Zuletzt bezahlt",
  "Last paid"
 ],
 "totalPaid": [
  "Insgesamt bezahlt",
  "Total paid"
 ],
 "cooldown": [
  "Abkühlzeit: noch {n} Takte",
  "Cooldown: {n} ticks remaining"
 ],
 "ready": [
  "Änderung möglich",
  "Change available"
 ],
 "s_unknown": [
  "Unbekannt",
  "Unknown"
 ],
 "s_available": [
  "Erforschbar",
  "Researchable"
 ],
 "s_research": [
  "In Forschung",
  "In research"
 ],
 "s_known": [
  "Lokal bekannt",
  "Locally known"
 ],
 "s_widespread": [
  "Verbreitet",
  "Widespread"
 ],
 "s_lost": [
  "Verloren",
  "Lost"
 ],
 "treeHint": [
  "Zustand in der gewählten Provinz. Linien zeigen Voraussetzungen. Wähle eine Technologie für Ursprung und Verbreitung.",
  "State in the selected province. Lines show prerequisites. Select a technology to see its origin and spread."
 ],
 "prerequisites": [
  "Voraussetzungen",
  "Prerequisites"
 ],
 "none": [
  "Keine",
  "None"
 ],
 "origin": [
  "Ursprung",
  "Origin"
 ],
 "unknownOrigin": [
  "Ursprung unbekannt",
  "Origin unknown"
 ],
 "notDiscovered": [
  "Noch nicht entdeckt",
  "Not yet discovered"
 ],
 "rediscoveries": [
  "Wiederentdeckungen",
  "Rediscoveries"
 ],
 "rediscovering": [
  "Wird wiederentdeckt",
  "Being rediscovered"
 ],
 "researchCost": [
  "Forschungskosten",
  "Research cost"
 ],
 "bonuses": [
  "Boni",
  "Bonuses"
 ],
 "b_production": [
  "Produktion",
  "Production"
 ],
 "b_food": [
  "Nahrung",
  "Food"
 ],
 "b_trade": [
  "Handel",
  "Trade"
 ],
 "b_research": [
  "Forschung",
  "Research"
 ],
 "b_military": [
  "Militär",
  "Military"
 ],
 "b_carrying": [
  "Tragfähigkeit",
  "Carrying capacity"
 ],
 "distribution": [
  "Verbreitung der gewählten Technologie",
  "Spread of the selected technology"
 ],
 "distributionHint": [
  "Jeder Punkt ist eine Provinz. Goldener Ring: Ursprung. Wähle einen Punkt, um die Provinz zu öffnen.",
  "Each dot is a province. Gold ring: origin. Select a dot to open the province."
 ],
 "archivedProvinces": [
  "Provinzen mit Archiv",
  "Provinces with an archive"
 ],
 "widespreadProvinces": [
  "Provinzen mit verbreitetem Wissen",
  "Provinces where widespread"
 ],
 "realmKnown": [
  "Im Reich bekannt",
  "Known in the realm"
 ],
 "ranking": [
  "Reiche im Vergleich",
  "Realm comparison"
 ],
 "filter": [
  "Filter",
  "Filter"
 ],
 "all": [
  "Alle Ereignisse",
  "All events"
 ],
 "discoveries": [
  "Erfindungen und Wiederentdeckungen",
  "Inventions and rediscoveries"
 ],
 "losses": [
  "Verluste und Krisen",
  "Losses and crises"
 ],
 "noEvents": [
  "Noch keine Ereignisse.",
  "No events yet."
 ],
 "e_invention": [
  "Erfindung",
  "Invention"
 ],
 "e_independent_invention": [
  "Unabhängige Erfindung",
  "Independent invention"
 ],
 "e_rediscovery": [
  "Wiederentdeckung",
  "Rediscovery"
 ],
 "e_external_unlock": [
  "Externe Freischaltung",
  "External unlock"
 ],
 "e_local_known": [
  "Lokal bekannt geworden",
  "Became locally known"
 ],
 "e_local_widespread": [
  "Lokal verbreitet",
  "Became widespread locally"
 ],
 "e_local_lost": [
  "Lokal verloren",
  "Lost locally"
 ],
 "e_national_lost": [
  "Im Reich verloren",
  "Lost in the realm"
 ],
 "e_global_lost": [
  "Weltweit verloren",
  "Lost worldwide"
 ],
 "e_owner_changed": [
  "Besitzerwechsel",
  "Change of owner"
 ],
 "e_crisis": [
  "Krise",
  "Crisis"
 ],
 "parameters": [
  "Simulationsparameter",
  "Simulation parameters"
 ],
 "param0": [
  "Verbreitung",
  "Diffusion"
 ],
 "param1": [
  "Migration",
  "Migration"
 ],
 "param2": [
  "Wissensverlust",
  "Knowledge loss"
 ],
 "param3": [
  "Archive",
  "Archives"
 ],
 "param4": [
  "Rückkopplungen auf Wirtschaft und Politik",
  "Feedback to economy and politics"
 ],
 "cmdOpen": [
  "Wissen & Technologie öffnen",
  "Open knowledge & technology"
 ],
 "cmdTree": [
  "Technologiebaum zeigen",
  "Show technology tree"
 ],
 "cmdPolicy": [
  "Wissens- und Erhaltungspolitik zeigen",
  "Show knowledge and preservation policy"
 ],
 "cmdToggle": [
  "Lokales Wissen ein-/ausschalten",
  "Toggle local knowledge"
 ],
 "cmdProvince": [
  "Wissen: Provinz zeigen",
  "Knowledge: show province"
 ],
 "cmdNation": [
  "Wissen: Reich zeigen",
  "Knowledge: show realm"
 ],
 "cmdWorld": [
  "Wissen: Welt zeigen",
  "Knowledge: show world"
 ],
 "cmdChronicle": [
  "Wissen: Chronik zeigen",
  "Knowledge: show chronicle"
 ],
 "layer58": [
  "Gewählte Technologie",
  "Selected technology"
 ],
 "layer59": [
  "Wissen",
  "Knowledge"
 ],
 "layer60": [
  "Lokale Epoche",
  "Local epoch"
 ],
 "layer61": [
  "Archive",
  "Archives"
 ],
 "layer62": [
  "Wissensverlust",
  "Knowledge loss"
 ],
 "layer63": [
  "Wissensgefälle",
  "Knowledge gap"
 ],
 "tip58": [
  "Lebendiges Wissen über die gewählte Technologie.",
  "Living knowledge of the selected technology."
 ],
 "tip59": [
  "Summe des lokalen Wissens über alle Technologien.",
  "Sum of local knowledge across all technologies."
 ],
 "tip60": [
  "Höchste Epoche einer lokal bekannten Technologie.",
  "Highest epoch of a locally known technology."
 ],
 "tip61": [
  "In Archiven erhaltenes Wissen.",
  "Knowledge preserved in archives."
 ],
 "tip62": [
  "Verlust lebendigen Wissens im letzten Jahr.",
  "Loss of living knowledge during the last year."
 ],
 "tip63": [
  "Abstand zum bevölkerungsgewichteten Weltdurchschnitt.",
  "Difference from the population-weighted world average."
 ],
 "mapEmpty": ["Keine Daten", "No data"],
 "mapDisabled": ["Lokales Wissen ist ausgeschaltet.", "Local knowledge is off."],
 "mapEnable": ["Lokales Wissen einschalten", "Turn on local knowledge"],
 "mapHideArrows": ["Wissenspfeile ausblenden", "Hide knowledge arrows"],
 "mapShowArrows": ["Wissenspfeile anzeigen", "Show knowledge arrows"],
 "mapArrows": ["Wissenspfeile", "Knowledge arrows"],
 "mapLayer": ["Kartenebene für Wissen & Technologie", "Knowledge & technology map layer"],
 "mapChooseLayer": ["Andere Kartenebene …", "Choose map layer …"],
 "mapRelative": ["Skala nach aktuellen Werten", "Scale based on current values"],
 "mapProvinceCounts": ["Zahlen: Anzahl Provinzen", "Numbers: province counts"],
 "mapHighlight": ["Diese Epoche auf der Karte hervorheben", "Highlight this epoch on the map"],
 "mapMore": ["{n} weitere Epochen zeigen", "Show {n} more epochs"],
 "mapFewer": ["Weniger Epochen zeigen", "Show fewer epochs"],
 "mapLabels": ["Beschriftungen", "Labels"],
 "mapDetails": ["Details", "Details"],
 "mapChannel": ["Ausbreitungsweg", "Diffusion channel"],
 "mapAllChannels": ["Alle Wege", "All channels"],
 "mapRegion": ["Provinzen und Grenzen", "Provinces and borders"],
 "mapRegion_all": ["Alle Provinzen", "All provinces"],
 "mapRegion_selected": ["Gewählte Provinz: alle", "Selected province: all"],
 "mapRegion_outgoing": ["Gewählte Provinz: ausgehend", "Selected province: outgoing"],
 "mapRegion_incoming": ["Gewählte Provinz: eingehend", "Selected province: incoming"],
 "mapRegion_cross": ["Über Reichsgrenzen", "Across realm borders"],
 "mapRegion_internal": ["Innerhalb eines Reiches", "Within a realm"],
 "mapArrowCount": ["{n} von {total} Strömen (max. {limit})", "{n} of {total} flows (max. {limit})"],
 "mapLastTick": ["Letzter Takt", "Last tick"],
 "mapFlowNote": ["Die stärksten gespeicherten Wissensströme des letzten Takts.", "The strongest recorded knowledge flows of the last tick."],
 "mapSelectProvince": ["Wähle eine Provinz auf der Karte.", "Select a province on the map."],
 "mapNoFlows": ["Keine passenden Wissensströme.", "No matching knowledge flows."],
 "mapVolume": ["Wissensübertragung {n} Prozentpunkte", "Knowledge transfer {n} percentage points"],
 "mapAllTech": ["Alle Technologien", "All technologies"],
 "mapOnlyTech": ["Nur gewählte Technologie", "Selected technology only"],
 "mapArrowTech": ["Technologie der Wissenspfeile", "Technology shown by knowledge arrows"],
 "legendShow": ["Legende einblenden", "Show legend"],
 "legendHide": ["Legende ausblenden", "Hide legend"],
 "legendDrag": ["Titel ziehen, um die Legende zu verschieben. Doppelklick: automatische Position. Alt+Pfeiltasten verschieben, Alt+Pos1 setzt zurück.", "Drag the title to move the legend. Double-click: automatic position. Alt+arrow keys move, Alt+Home resets."],
 "legendLabel": ["Kartenlegende Wissen & Technologie", "Knowledge & technology map legend"],
 "cmdArrows": ["Wissenspfeile ein-/ausblenden", "Toggle knowledge arrows"],
 "cmd_layer_58": ["Kartenebene 58: Gewählte Technologie", "Map layer 58: Selected technology"],
 "cmd_layer_59": ["Kartenebene 59: Wissen", "Map layer 59: Knowledge"],
 "cmd_layer_60": ["Kartenebene 60: Lokale Epoche", "Map layer 60: Local epoch"],
 "cmd_layer_61": ["Kartenebene 61: Archive", "Map layer 61: Archives"],
 "cmd_layer_62": ["Kartenebene 62: Wissensverlust", "Map layer 62: Knowledge loss"],
 "cmd_layer_63": ["Kartenebene 63: Wissensgefälle", "Map layer 63: Knowledge gap"]
};
export const STRINGS=Object.freeze({
 "de-CH":Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,swiss(v[0])]))),
 en:Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v[1]])))
});
const POLICY_FACTORS=Object.freeze({polTip0:0.35,polTip1:0.70,polTip2:1.00});
export function t(lang,key,vars={}){
 const l=normalizeLang(lang)||"de-CH";
 if(Object.prototype.hasOwnProperty.call(POLICY_FACTORS,key)){
   const factor=new Intl.NumberFormat(l==="en"?"en":"de-CH",{minimumFractionDigits:2,maximumFractionDigits:2}).format(POLICY_FACTORS[key]);
   vars={factor:l==="en"?factor:factor.replace(".",","),...vars};
 }
 return swiss(STRINGS[l][key]??STRINGS["de-CH"][key]??key).replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??""));
}
export {esc,fmt} from "./phase27_i18n.js";
