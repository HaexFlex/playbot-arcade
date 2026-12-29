// Phase 30: bilingual EN / de-CH texts.
import {normalizeLang,readLang,LANG_KEY} from "./ui_v22_i18n.js";
const pairs={
 "title": [
  "Charakter der Nationen",
  "Nation character"
 ],
 "open": [
  "Nationen konfigurieren",
  "Configure nations"
 ],
 "openNew": [
  "Neue Welt mit Nationencharakteren",
  "New world with nation characters"
 ],
 "intro": [
  "Die Werte gelten ab dem ersten Takt und bleiben während der ganzen Partie fest. 50 ist neutral.",
  "Values apply from the first tick and remain fixed for the entire game. 50 is neutral."
 ],
 "traits": [
  "Charaktereigenschaften aktivieren",
  "Enable character traits"
 ],
 "traitsTip": [
  "Wenn aktiviert, beeinflussen die Eigenschaften jeder Nation die Simulation.",
  "When enabled, each nation's traits influence the simulation."
 ],
 "peaceful": [
  "Friedlicher Gebietswettbewerb",
  "Peaceful territorial competition"
 ],
 "peacefulTip": [
  "Nationen können Gebiete durch Kultur, Handel und Verträge gewinnen, ohne Krieg zu führen.",
  "Nations can gain territory through culture, trade and treaties without waging war."
 ],
 "classic": [
  "Klassisch (v30.0)",
  "Classic (v30.0)"
 ],
 "classicTip": [
  "Alle Nationen neutral; beide Schalter aus.",
  "All nations neutral; both switches off."
 ],
 "nations": [
  "Nationen",
  "Nations"
 ],
 "nation": [
  "Nation {n}",
  "Nation {n}"
 ],
 "nationCount": [
  "Anzahl Nationen",
  "Number of nations"
 ],
 "seed": [
  "Seed",
  "Seed"
 ],
 "more": [
  "Weitere Eigenschaften",
  "More traits"
 ],
 "preset": [
  "Vorlage",
  "Preset"
 ],
 "applyOne": [
  "Auf diese Nation anwenden",
  "Apply to this nation"
 ],
 "applyAll": [
  "Auf alle anwenden",
  "Apply to all"
 ],
 "customName": [
  "Name der eigenen Vorlage",
  "Name of custom preset"
 ],
 "saveCustom": [
  "Eigene Vorlage speichern",
  "Save custom preset"
 ],
 "copyTo": [
  "Kopieren nach",
  "Copy to"
 ],
 "copy": [
  "Kopieren",
  "Copy"
 ],
 "randomOne": [
  "Diese Nation zufällig",
  "Randomize this nation"
 ],
 "randomAll": [
  "Alle zufällig",
  "Randomize all"
 ],
 "lock": [
  "Sperren",
  "Lock"
 ],
 "lockAria": [
  "{name} gegen Zufallsänderungen sperren",
  "Lock {name} against randomization"
 ],
 "locked": [
  "gesperrt",
  "locked"
 ],
 "reset": [
  "Auf neutral zurücksetzen",
  "Reset to neutral"
 ],
 "cancel": [
  "Abbrechen",
  "Cancel"
 ],
 "start": [
  "Welt starten",
  "Start world"
 ],
 "back": [
  "Zurück zum Weltgenerator",
  "Back to world generator"
 ],
 "neutralMark": [
  "Neutral 50",
  "Neutral 50"
 ],
 "numberAria": [
  "{trait}: Zahlenwert für {name}",
  "{trait}: numeric value for {name}"
 ],
 "sliderAria": [
  "{trait}: Regler für {name}",
  "{trait}: slider for {name}"
 ],
 "valueText": [
  "{value} von 100, neutral ist 50",
  "{value} out of 100, neutral is 50"
 ],
 "invalid": [
  "Bitte ganze Zahlen von 0 bis 100 eingeben.",
  "Please enter whole numbers from 0 to 100."
 ],
 "needName": [
  "Bitte einen Namen für die Vorlage eingeben.",
  "Please enter a name for the preset."
 ],
 "saved": [
  "Vorlage gespeichert.",
  "Preset saved."
 ],
 "storageFail": [
  "Die Vorlage konnte nicht im Browser gespeichert werden.",
  "The preset could not be saved in the browser."
 ],
 "startFail": [
  "Die Welt konnte nicht gestartet werden: {error}",
  "The world could not be started: {error}"
 ],
 "language": [
  "English",
  "Deutsch (CH)"
 ],
 "languageAria": [
  "Sprache auf Englisch wechseln",
  "Switch language to Swiss German"
 ],
 "expand": [
  "Bereich aufziehen",
  "Expand panel"
 ],
 "collapse": [
  "Bereich verkleinern",
  "Reduce panel"
 ],
 "summary": [
  "{n} Nationen · Eigenschaften: {traits} · Friedlicher Wettbewerb: {peace}",
  "{n} nations · Traits: {traits} · Peaceful competition: {peace}"
 ],
 "on": [
  "an",
  "on"
 ],
 "off": [
  "aus",
  "off"
 ],
 "traitsOff": [
  "Charaktereigenschaften sind ausgeschaltet. Die Werte werden gespeichert, wirken aber nicht.",
  "Character traits are disabled. Values are saved but have no effect."
 ],
 "t0": [
  "Freiheitsliebend",
  "Liberty-loving"
 ],
 "t1": [
  "Wohlstandsstreben",
  "Pursuit of prosperity"
 ],
 "t2": [
  "Gleichheitsstreben",
  "Pursuit of equality"
 ],
 "t3": [
  "Technologie-Affinität",
  "Affinity for technology"
 ],
 "t4": [
  "Naturschonend",
  "Nature-friendly"
 ],
 "t5": [
  "Expansionsdrang",
  "Drive for expansion"
 ],
 "t6": [
  "Handelsfreude",
  "Love of trade"
 ],
 "t7": [
  "Traditionsbewusstsein",
  "Attachment to tradition"
 ],
 "t8": [
  "Wehrhaftigkeit",
  "Defensiveness"
 ],
 "d0": [
  "Mehr Pressefreiheit und kulturelle Offenheit. Die Bevölkerung reagiert stärker auf Steuern und erzwungene Reformen.",
  "More press freedom and cultural openness. The population reacts more strongly to taxes and forced reforms."
 ],
 "d1": [
  "Mehr Produktion und Reinvestition. Dafür steigt die Umweltbelastung.",
  "More production and reinvestment, at the cost of greater pollution."
 ],
 "d2": [
  "Gleichmässigere Einkommen. Dafür wird weniger reinvestiert.",
  "More even incomes, at the cost of less reinvestment."
 ],
 "d3": [
  "Schnellere Forschung und Wissensverbreitung. Dafür steigt der Verwaltungsaufwand.",
  "Faster research and spread of knowledge, at the cost of higher administration expenses."
 ],
 "d4": [
  "Weniger Umweltbelastung und mehr Waldwachstum. Dafür weniger Holz, Erz und Kohle.",
  "Less pollution and more forest growth, at the cost of less wood, ore and coal."
 ],
 "d5": [
  "Mehr Kriege, schnellere Belagerungen und stärkere Bereitschaft, Gebiete zu erwerben.",
  "More wars, faster sieges and a greater willingness to acquire territory."
 ],
 "d6": [
  "Mehr Handel, bessere Beziehungen und häufigere Handelspakte.",
  "More trade, better relations and more frequent trade pacts."
 ],
 "d7": [
  "Stärkere eigene Kultur und weniger Einfluss von aussen. Dafür mehr Widerstand gegen Reformen und langsamere Forschung.",
  "Stronger own culture and less outside influence, at the cost of resistance to reform and slower research."
 ],
 "d8": [
  "Stärkere Armee und Verteidigung, weniger Kriegserschöpfung. Dafür höhere Militärkosten.",
  "Stronger army and defence, less war exhaustion, at the cost of higher military spending."
 ],
 "p_neutral": [
  "Neutral",
  "Neutral"
 ],
 "p_free": [
  "Freie Bürgergemeinschaft",
  "Free civic community"
 ],
 "p_trade": [
  "Handelsrepublik",
  "Merchant republic"
 ],
 "p_solidarity": [
  "Solidarische Gemeinschaft",
  "Community of solidarity"
 ],
 "p_research": [
  "Forschungsstaat",
  "Research state"
 ],
 "p_nature": [
  "Naturverbunden",
  "Close to nature"
 ],
 "p_traditional": [
  "Traditionelles Reich",
  "Traditional empire"
 ],
 "p_border": [
  "Wehrhafter Grenzstaat",
  "Defensive border state"
 ],
 "p_expansion": [
  "Expansives Reich",
  "Expansionist empire"
 ]
};
export const STRINGS=Object.freeze({
 "de-CH":Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v[0]]))),
 en:Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v[1]])))
});
export function p30Lang(ui){
 const active=normalizeLang(ui?.lang);
 if(active)return active;
 try{const stored=normalizeLang(globalThis.localStorage?.getItem(LANG_KEY));if(stored)return stored;}catch{}
 return readLang(globalThis);
}
export function t30(lang,key,vars={}){
 const l=normalizeLang(lang)||"de-CH";
 const value=STRINGS[l][key]??STRINGS["de-CH"][key]??key;
 return value.replace(/\u00df/g,"ss").replace(/\u1e9e/g,"SS").replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??""));
}
