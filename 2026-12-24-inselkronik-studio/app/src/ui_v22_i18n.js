export const LANG_KEY = 'playbot-lang';
export const messages = {
  en: {
    world:'World', economy:'Economy', politics:'Politics', culture:'Culture / Chronicle', cultureShort:'Culture', tools:'Tools',
    toolbar:'Workspaces', search:'Search', palette:'Search commands and places',
    placeholder:'Panel, layer, action or place…', close:'Close', noResults:'No results',
    unavailable:'Available when its panel is open', disabled:'Disabled', all:'All actions in this workspace',
    pause:'Pause', play:'Play', place:'Place', language:'Language',
    top:'Show routes', top5:'Top 5', top10:'Top 10', top20:'Top 20', topAll:'All routes',
    legend:'Trade flow legend', land:'Land route', sea:'Sea route', direction:'Arrow: direction',
    volume:'Volume', shown:'{shown} of {total} routes', noTrade:'No trade flows',
    small:'Small', medium:'Medium', large:'Large', demo:'UI-v22 prototype',
    status:'Status', demoPanel:'Existing action triggered', layers:'Map layers',
    paletteHint:'↑ ↓ select · Enter open · Esc close', more:'More actions',
    command:'Action', menu:'Workspace actions', commandsSection:'Commands', placesSection:'Places: nations, cities and provinces',
    preset:'World preset', layout:'Layout', workstation:'Workstation', volume:'Volume', speed:'Speed',
    leftPanel:'Left panel', rightPanel:'Right panel', bottomPanel:'Bottom bar', help:'Keyboard shortcuts (?)', sound:'Toggle sound', switchLanguage:'Switch language to German'
  },
  'de-CH': {
    world:'Welt', economy:'Wirtschaft', politics:'Politik', culture:'Kultur/Chronik', cultureShort:'Kultur', tools:'Werkzeuge',
    toolbar:'Arbeitsbereiche', search:'Suchen', palette:'Befehle und Orte suchen',
    placeholder:'Panel, Ebene, Aktion oder Ort…', close:'Schliessen', noResults:'Keine Treffer',
    unavailable:'Verfügbar, sobald das zugehörige Panel offen ist', disabled:'Deaktiviert', all:'Alle Aktionen in diesem Bereich',
    pause:'Pause', play:'Start', place:'Ort', language:'Sprache',
    top:'Routen anzeigen', top5:'Top 5', top10:'Top 10', top20:'Top 20', topAll:'Alle Routen',
    legend:'Legende der Handelsströme', land:'Landweg', sea:'Seeweg', direction:'Pfeil: Richtung',
    volume:'Menge', shown:'{shown} von {total} Routen', noTrade:'Keine Handelsströme',
    small:'Klein', medium:'Mittel', large:'Gross', demo:'Prototyp UI-v22',
    status:'Status', demoPanel:'Bestehende Aktion ausgelöst', layers:'Kartenebenen',
    paletteHint:'↑ ↓ auswählen · Enter öffnen · Esc schliessen', more:'Weitere Aktionen',
    command:'Aktion', menu:'Aktionen des Arbeitsbereichs', commandsSection:'Befehle', placesSection:'Orte: Nationen, Städte und Provinzen',
    preset:'Weltvorlage', layout:'Layout', workstation:'Arbeitsplatz', volume:'Lautstärke', speed:'Geschwindigkeit',
    leftPanel:'Linkes Panel', rightPanel:'Rechtes Panel', bottomPanel:'Untere Leiste', help:'Tastatur-Shortcuts (?)', sound:'Ton ein-/ausschalten', switchLanguage:'Sprache auf Englisch wechseln'
  }
};
export const swiss = value => String(value ?? '').replace(/[\u00df\u1e9e]/g,'ss');
export function normalizeLang(value) {
  if (value === 'en' || value === 'en-US' || value === 'en-GB') return 'en';
  if (value === 'de-CH' || value === 'de') return 'de-CH';
  return null;
}
export function readLang(win=globalThis) {
  try {
    const urlLang=new URLSearchParams(win.location?.search||'').get('lang');
    if(urlLang==='en'||urlLang==='de-CH')return urlLang;
    const stored=normalizeLang(win.localStorage?.getItem(LANG_KEY));
    if(stored)return stored;
  } catch {}
  return normalizeLang(win.document?.documentElement?.lang) || 'de-CH';
}
export function translate(lang,key,vars={}) {
  const l=normalizeLang(lang)||'de-CH';
  return swiss(messages[l][key] ?? messages['de-CH'][key] ?? key).replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??''));
}
