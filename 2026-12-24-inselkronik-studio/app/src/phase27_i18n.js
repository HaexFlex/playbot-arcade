import {swiss,normalizeLang,readLang} from "./ui_v22_i18n.js";
export {normalizeLang,readLang};
const pairs={
 "newWorldModel": ["Kulturen & Weltanschauungen","Cultures & beliefs"],
 "newWorldDiffusion": ["Diffusionsmodus (Standard)","Diffusion mode (default)"],
 "newWorldLegacy": ["Bisheriges Modell (Legacy)","Previous model (Legacy)"],
 "view": ["Ansicht","View"],
 "period": ["Zeitraum","Period"],
 "title": [
  "Kulturen & Weltanschauungen",
  "Cultures & Beliefs"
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
  "Diffusionsmodus",
  "Diffusion mode"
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
  "Der Diffusionsmodus ist ausgeschaltet. Schalte ihn ein, um mehrere Kulturen, Religionen und Ideologien pro Provinz zu verfolgen.",
  "Diffusion mode is off. Turn it on to track multiple cultures, religions and ideologies in each province."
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
  "Benötigt Simulation Phase 27",
  "Needs sim Phase 27"
 ],
 "needsText": [
  "Die bestehenden Ansichten bleiben nutzbar.",
  "Existing views remain available."
 ],
 "error": [
  "Fehler",
  "Error"
 ],
 "busy": [
  "Während des Ladens sind keine Änderungen möglich.",
  "Changes are not possible while loading."
 ],
 "migrated": [
  "Alter Spielstand: Kulturen und Religionen wurden beim Ladetakt aus den bisherigen Haupt- und Minderheitsgruppen übernommen.",
  "Old save: cultures and religions were initialized from the previous majority and minority groups at the loaded tick."
 ],
 "legacy": [
  "Dieser Spielstand wurde im bisherigen Kulturmodell geladen.",
  "This save was loaded with the previous culture model."
 ],
 "culture": [
  "Kulturen",
  "Cultures"
 ],
 "religion": [
  "Religionen",
  "Religions"
 ],
 "ideology": [
  "Ideologien",
  "Ideologies"
 ],
 "cultureOne": [
  "Kultur {n}",
  "Culture {n}"
 ],
 "religionOne": [
  "Religion {n}",
  "Religion {n}"
 ],
 "cultureChild": [
  "Neue Kultur {n}",
  "New culture {n}"
 ],
 "religionChild": [
  "Reformierte Religion {n}",
  "Reformed religion {n}"
 ],
 "cultureNumber": ["Kultur Nr. {n}", "Culture no. {n}"],
 "religionNumber": ["Religion Nr. {n}", "Religion no. {n}"],
 "ideology0": [
  "Traditionalismus",
  "Traditionalism"
 ],
 "ideology1": [
  "Handelsliberalismus",
  "Commercial liberalism"
 ],
 "ideology2": [
  "Egalitarismus",
  "Egalitarianism"
 ],
 "ideology3": [
  "Reformismus",
  "Reformism"
 ],
 "others": [
  "Weitere",
  "Other"
 ],
 "population": [
  "Bevölkerung",
  "Population"
 ],
 "diversity": [
  "Kulturelle Vielfalt",
  "Cultural diversity"
 ],
 "tension": [
  "Identitätsspannung",
  "Identity tension"
 ],
 "conversion": [
  "Wandel im letzten Jahr",
  "Conversion in the last year"
 ],
 "empty": [
  "Hier lebt derzeit niemand.",
  "Nobody currently lives here."
 ],
 "noGroups": [
  "Keine Gruppen ausgewählt.",
  "No groups selected."
 ],
 "history": [
  "Jahresverlauf (bis zu 60 Jahre)",
  "Annual history (up to 60 years)"
 ],
 "historyWorld": [
  "Der Kern speichert den Jahresverlauf für die ganze Welt.",
  "The simulation records annual history for the whole world."
 ],
 "historyNone": [
  "Noch kein Jahresverlauf vorhanden.",
  "No annual history yet."
 ],
 "policy": [
  "Toleranz- und Missionspolitik",
  "Tolerance and mission policy"
 ],
 "tolerance": [
  "Toleranz",
  "Tolerance"
 ],
 "mission": [
  "Missionspolitik",
  "Mission policy"
 ],
 "tol0": [
  "Assimilation",
  "Assimilation"
 ],
 "tol1": [
  "Integration",
  "Integration"
 ],
 "tol2": [
  "Pluralismus",
  "Pluralism"
 ],
 "tol3": [
  "Autonomie",
  "Autonomy"
 ],
 "tolTip0": [
  "Stärkster Druck zur Übernahme der Reichskultur; erhöht die Unruhe abweichender Provinzen am meisten.",
  "Strongest pressure to adopt the realm's culture; increases unrest most in provinces that differ."
 ],
 "tolTip1": [
  "Moderater Druck zur Übernahme der Reichskultur und leicht erhöhte Unruhe.",
  "Moderate pressure to adopt the realm's culture and slightly increased unrest."
 ],
 "tolTip2": [
  "Geringer Staatsdruck und weniger Unruhe. Aus zwei grossen Kulturen kann eine neue Kultur entstehen.",
  "Low state pressure and less unrest. Two large cultures can merge into a new culture."
 ],
 "tolTip3": [
  "Geringster Staatsdruck und geringste Identitätsspannung. Neue Kulturen können aus bestehenden entstehen.",
  "Lowest state pressure and identity tension. New cultures can emerge from existing ones."
 ],
 "mis0": [
  "Aus",
  "Off"
 ],
 "mis1": [
  "Moderat",
  "Moderate"
 ],
 "mis2": [
  "Aktiv",
  "Active"
 ],
 "misTip0": [
  "Der Staat verbreitet seine Religion nicht aktiv.",
  "The state does not actively spread its religion."
 ],
 "misTip1": [
  "Der Staat verbreitet seine Religion mit normaler Stärke.",
  "The state spreads its religion at a normal rate."
 ],
 "misTip2": [
  "Der Staat verbreitet seine Religion besonders stark.",
  "The state spreads its religion especially strongly."
 ],
 "cooldown": [
  "Abkühlzeit: noch {n} Takte",
  "Cooldown: {n} ticks remaining"
 ],
 "ready": [
  "Politik kann geändert werden. Jede Änderung löst eine Abkühlzeit von 8 Takten aus.",
  "Policy can be changed. Each change starts a cooldown of 8 ticks."
 ],
 "journalFull": [
  "Das Journal ist voll; weitere Änderungen sind nicht möglich.",
  "The journal is full; no further changes are possible."
 ],
 "causes": [
  "Ursachen des Wandels",
  "Causes of change"
 ],
 "current": [
  "Letzter Takt",
  "Last tick"
 ],
 "cumulative": [
  "Seit Aktivierung",
  "Since activation"
 ],
 "cause": [
  "Ursache",
  "Cause"
 ],
 "c_migration": [
  "Migration",
  "Migration"
 ],
 "c_neighbors": [
  "Nachbarschaft (Land und See)",
  "Neighbors (land and sea)"
 ],
 "c_trade": [
  "Handel",
  "Trade"
 ],
 "c_state": [
  "Staatsdruck",
  "State pressure"
 ],
 "c_external": [
  "Politik und äussere Änderungen",
  "Policy and external changes"
 ],
 "c_generations": [
  "Generationen",
  "Generations"
 ],
 "c_emergence": [
  "Neue Gruppen",
  "New groups"
 ],
 "causesHint": [
  "Veränderung der Anteile in Prozentpunkten.",
  "Change in shares, measured in percentage points."
 ],
 "strongest": [
  "Stärkster Einfluss",
  "Strongest influence"
 ],
 "diffusion": [
  "Ausbreitung zwischen Provinzen",
  "Diffusion between provinces"
 ],
 "noFlows": [
  "Keine Ausbreitungsströme im letzten Takt.",
  "No diffusion flows in the last tick."
 ],
 "land": [
  "Land",
  "Land"
 ],
 "sea": [
  "See",
  "Sea"
 ],
 "trade": [
  "Handel",
  "Trade"
 ],
 "all": [
  "Alle",
  "All"
 ],
 "tree": [
  "Stammbaum der Kulturen und Religionen",
  "Cultural and religious family tree"
 ],
 "timeline": [
  "Schismen und neue Kulturen",
  "Schisms and new cultures"
 ],
 "schism": [
  "Schisma",
  "Schism"
 ],
 "newCulture": [
  "Neue Kultur",
  "New culture"
 ],
 "suppressed": [
  "Unterdrückt (Register voll)",
  "Suppressed (registry full)"
 ],
 "noEvents": [
  "Noch keine Schismen oder neuen Kulturen.",
  "No schisms or new cultures yet."
 ],
 "origin": [
  "Ursprung",
  "Origin"
 ],
 "initial": [
  "Ursprüngliche Gruppe",
  "Original group"
 ],
 "from": [
  "aus",
  "from"
 ],
 "followers": [
  "Anhänger",
  "Followers"
 ],
 "extinct": [
  "Ausgestorben",
  "Extinct"
 ],
 "filter": [
  "Filter",
  "Filter"
 ],
 "parameters": [
  "Simulationsparameter",
  "Simulation parameters"
 ],
 "param0": [
  "Kulturelle Ausbreitung",
  "Cultural diffusion"
 ],
 "param1": [
  "Religiöse Ausbreitung",
  "Religious diffusion"
 ],
 "param2": [
  "Ideologische Ausbreitung",
  "Ideological diffusion"
 ],
 "param3": [
  "Schismen und neue Kulturen erlauben",
  "Allow schisms and new cultures"
 ],
 "param4": [
  "Rückkopplungen auf Unruhe, Migration, Diplomatie und Wirtschaft",
  "Feedback on unrest, migration, diplomacy and economy"
 ],
 "settings": [
  "Anzeigeeinstellungen",
  "Display settings"
 ],
 "visible": [
  "Sichtbare Gruppen",
  "Visible groups"
 ],
 "minimum": [
  "Mindestanteil",
  "Minimum share"
 ],
 "reform": [
  "Reformdruck",
  "Reform pressure"
 ],
 "cmdOpen": [
  "Kulturen & Weltanschauungen öffnen",
  "Open cultures & beliefs"
 ],
 "cmdToggle": [
  "Diffusionsmodus umschalten",
  "Toggle diffusion mode"
 ],
 "cmdProvince": [
  "Kulturen der Provinz zeigen",
  "Show provincial cultures"
 ],
 "cmdNation": [
  "Kulturen des Reichs zeigen",
  "Show realm cultures"
 ],
 "cmdWorld": [
  "Kulturen der Welt zeigen",
  "Show world cultures"
 ],
 "cmdChronicle": [
  "Schismen und neue Kulturen zeigen",
  "Show schisms and new cultures"
 ],
 "cmdTree": [
  "Stammbaum der Kulturen und Religionen zeigen",
  "Show cultural and religious family tree"
 ],
 "cmdPolicy": [
  "Toleranz- und Missionspolitik zeigen",
  "Show tolerance and mission policy"
 ],
 "layer52": [
  "Kulturen",
  "Cultures"
 ],
 "layer53": [
  "Religionen",
  "Religions"
 ],
 "layer54": [
  "Ideologien",
  "Ideologies"
 ],
 "layer55": [
  "Kulturelle Vielfalt",
  "Cultural diversity"
 ],
 "layer56": [
  "Identitätsspannung",
  "Identity tension"
 ],
 "layer57": [
  "Wandel",
  "Conversion"
 ],
 "tip52": [
  "Dominante Kultur der Provinz",
  "Dominant culture of the province"
 ],
 "tip53": [
  "Dominante Religion der Provinz",
  "Dominant religion of the province"
 ],
 "tip54": [
  "Dominante Ideologie der Provinz",
  "Dominant ideology of the province"
 ],
 "tip55": [
  "Wahrscheinlichkeit, dass zwei Personen verschiedenen Kulturen angehören",
  "Probability that two people belong to different cultures"
 ],
 "tip56": [
  "Abweichung der Bevölkerung vom Reich unter Berücksichtigung der Toleranz",
  "Difference between the population and its realm, taking tolerance into account"
 ],
 "tip57": [
  "Anteil der Bevölkerung, der im letzten Jahr Kultur oder Religion gewechselt hat",
  "Share of the population that changed culture or religion in the last year"
 ],
"legendShow": ["Legende einblenden", "Show legend"],
"legendHide": ["Legende ausblenden", "Hide legend"],
"legendDrag": ["Titel ziehen, um die Legende zu verschieben. Doppelklick: automatische Position. Alt+Pfeiltasten verschieben, Alt+Pos1 setzt zurück.", "Drag the title to move the legend. Double-click: automatic position. Alt+arrow keys move, Alt+Home resets."],
"legendLabel": ["Kartenlegende", "Map legend"],
"mapEmpty": ["Keine Bevölkerung", "No population"],
"mapDisabled": ["Der Diffusionsmodus ist ausgeschaltet.", "Diffusion mode is off."],
"mapEnable": ["Diffusionsmodus einschalten", "Turn on diffusion mode"],
"mapHideArrows": ["Ausbreitungspfeile ausblenden", "Hide diffusion arrows"],
"mapShowArrows": ["Ausbreitungspfeile anzeigen", "Show diffusion arrows"],
"mapArrows": ["Ausbreitungspfeile", "Diffusion arrows"],
"mapLayer": ["Kartenebene für Kulturen & Weltanschauungen", "Cultures & beliefs map layer"],
"mapChooseLayer": ["Andere Kartenebene …", "Choose map layer …"],
"mapRelative": ["Skala nach aktuellen Werten", "Scale based on current values"],
"mapProvinceCounts": ["Zahlen: Anzahl Provinzen", "Numbers: province counts"],
"mapHighlight": ["Diese Gruppe auf der Karte hervorheben", "Highlight this group on the map"],
"mapMore": ["{n} weitere Gruppen zeigen", "Show {n} more groups"],
"mapFewer": ["Weniger Gruppen zeigen", "Show fewer groups"],
"mapLabels": ["Beschriftungen", "Labels"],
"mapDetails": ["Details", "Details"],
"mapCultureCode": ["K", "C"],
"mapReligionCode": ["R", "R"],
"mapIdeologyCode0": ["T", "T"],
"mapIdeologyCode1": ["H", "L"],
"mapIdeologyCode2": ["E", "E"],
"mapIdeologyCode3": ["R", "R"],
"mapChannel": ["Ausbreitungsweg", "Diffusion channel"],
"mapAllChannels": ["Alle Wege", "All channels"],
"mapCount": ["Anzahl Ausbreitungspfeile", "Number of diffusion arrows"],
"mapAuto": ["Top {n}", "Top {n}"],
"mapAll64": ["Alle (max. 64)", "All (max. 64)"],
"mapRegion": ["Provinzen und Grenzen", "Provinces and borders"],
"mapRegion_all": ["Alle Provinzen", "All provinces"],
"mapRegion_selected": ["Gewählte Provinz: alle", "Selected province: all"],
"mapRegion_outgoing": ["Gewählte Provinz: ausgehend", "Selected province: outgoing"],
"mapRegion_incoming": ["Gewählte Provinz: eingehend", "Selected province: incoming"],
"mapRegion_cross": ["Über Reichsgrenzen", "Across realm borders"],
"mapRegion_internal": ["Innerhalb eines Reiches", "Within a realm"],
"mapRegion_different": ["Unterschiedliche Hauptgruppen", "Different dominant groups"],
"mapStrength": ["Mindeststärke", "Minimum strength"],
"mapAnyStrength": ["Jede Stärke", "Any strength"],
"mapMinStrength": ["Ab {n} % des stärksten", "At least {n}% of strongest"],
"mapArrowCount": ["{n} von {total} Strömen", "{n} of {total} flows"],
"mapLastTick": ["Letzter Takt","Last tick"],
"mapFlowNote": ["Die stärksten gespeicherten Ströme des letzten Takts.", "The strongest recorded flows of the last tick."],
"mapSelectProvince": ["Wähle eine Provinz auf der Karte.", "Select a province on the map."],
"mapNoFlows": ["Keine passenden Ausbreitungsströme.", "No matching diffusion flows."],
"mapVolume": ["Ausbreitung {n} Prozentpunkte", "Diffusion {n} percentage points"],
"cmdArrows": ["Ausbreitungspfeile ein-/ausblenden", "Toggle diffusion arrows"],
"cmd_layer_52": ["Kartenebene zeigen: Kulturen", "Show map layer: Cultures"],
"cmd_layer_53": ["Kartenebene zeigen: Religionen", "Show map layer: Religions"],
"cmd_layer_54": ["Kartenebene zeigen: Ideologien", "Show map layer: Ideologies"],
"cmd_layer_55": ["Kartenebene zeigen: Kulturelle Vielfalt", "Show map layer: Cultural diversity"],
"cmd_layer_56": ["Kartenebene zeigen: Identitätsspannung", "Show map layer: Identity tension"],
"cmd_layer_57": ["Kartenebene zeigen: Wandel", "Show map layer: Conversion"]
};
export const STRINGS=Object.freeze({
 "de-CH":Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,swiss(v[0])]))),
 en:Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v[1]])))
});
export function t(lang,key,vars={}){
 const l=normalizeLang(lang)||"de-CH";
 return swiss(STRINGS[l][key]??STRINGS["de-CH"][key]??key).replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??""));
}
export function esc(v){return swiss(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
export function fmt(v,lang="de-CH",digits=0){
 if(v===null||v===undefined||!Number.isFinite(Number(v)))return "—";
 let n=Number(v);
 if(Math.abs(n)<0.5*Math.pow(10,-digits))n=0;
 return new Intl.NumberFormat(lang==="en"?"en":"de-CH",{maximumFractionDigits:digits,minimumFractionDigits:0}).formatToParts(n).map(part=>lang!=="en"&&part.type==="decimal"?",":part.value).join("");
}
