import { esc, fmt, pct } from "./phase24_i18n.js";
export { esc, fmt, pct };
const pairs={
 "tradeParams": ["Handelsparameter","Trade parameters"],
 "tradeParamsNote": ["Änderungen gelten ab dem nächsten Takt und werden mit dem Szenario gespeichert. Werte ausserhalb des Bereichs werden auf die nächste Grenze gesetzt.","Changes apply from the next tick and are saved with the scenario. Values outside the allowed range are clamped to the nearest limit."],
 "tradeResetOne": ["Auf Standard zurücksetzen","Reset to default"],
 "tradeResetAll": ["Alle Handelsparameter zurücksetzen","Reset all trade parameters"],
 "tradeRange": ["Bereich {min}–{max} · Standard {def}","Range {min}–{max} · Default {def}"],
 "tradeInvalid": ["Bitte eine gültige Zahl eingeben. Der bisherige Wert bleibt erhalten.","Please enter a valid number. The previous value is retained."],
 "legacyTrade": ["Dieser ältere Speicherstand enthält keine Daten zur Wirtschaftstiefe. Der Preisverlauf ist leer und es bestehen keine Handelsabkommen. Ab dem nächsten Takt beginnt ein neuer Verlauf.","This older save contains no Economic Depth data. Price history is empty and there are no trade agreements. A new history begins with the next tick."],
 "restoredTrade": ["Wirtschaftstiefe wiederhergestellt: Lager, Preise, Transporte, Handelsabkommen und Handelsparameter wurden geladen.","Economic Depth restored: stocks, prices, shipments, trade agreements and trade parameters have been loaded."],
 "tp_transport_multiplier": ["Transportkosten-Faktor","Transport cost multiplier"],
 "tp_capacity_multiplier": ["Transportkapazitäts-Faktor","Transport capacity multiplier"],
 "tp_loss_multiplier": ["Verlustfaktor","Loss multiplier"],
 "tp_storage_multiplier": ["Lagerkapazitäts-Faktor","Storage capacity multiplier"],
 "tp_price_adjust": ["Preisanpassung","Price adjustment"],
 "tp_reduced_tariff_factor": ["Faktor für gesenkte Zölle","Reduced tariff factor"],
 "tp_exclusive_tariff": ["Zoll bei Exklusivverträgen","Exclusive contract tariff"],
 "tp_agreement_cooldown": ["Abklingzeit für Handelsabkommen","Trade agreement cooldown"],
 "tpTip_transport_multiplier": ["Multipliziert die Transportkosten auf Land- und Seerouten.","Multiplies transport costs on land and sea routes."],
 "tpTip_capacity_multiplier": ["Multipliziert die Menge, die Handelsrouten transportieren können.","Multiplies the amount that trade routes can carry."],
 "tpTip_loss_multiplier": ["Multipliziert die Verluste beim Transport.","Multiplies losses during transport."],
 "tpTip_storage_multiplier": ["Multipliziert die Lagerkapazität der Provinzen.","Multiplies the storage capacity of provinces."],
 "tpTip_price_adjust": ["Bestimmt, wie stark sich regionale Preise pro Takt anpassen.","Determines how strongly regional prices adjust per tick."],
 "tpTip_reduced_tariff_factor": ["Anteil des Zolls, der bei einer Zollsenkung verbleibt.","Share of the tariff remaining under a tariff reduction."],
 "tpTip_exclusive_tariff": ["Höchster Zollsatz bei Exklusivverträgen (0,02 = 2 %).","Maximum tariff rate for exclusive contracts (0.02 = 2%)."],
 "tpTip_agreement_cooldown": ["Anzahl Takte, bevor ein Handelsabkommen erneut geändert werden kann.","Number of ticks before a trade agreement can be changed again."],
 "details": [
  "Details",
  "Details"
 ],
 "title": [
  "Wirtschaftstiefe",
  "Economic Depth"
 ],
 "open": [
  "Wirtschaftstiefe",
  "Economic Depth"
 ],
 "close": [
  "Schliessen",
  "Close"
 ],
 "network": [
  "Handelsnetz",
  "Trade network"
 ],
 "regional": [
  "Regionale Preise & Mangel",
  "Regional prices & shortages"
 ],
 "history": [
  "Preisverlauf",
  "Price history"
 ],
 "agreements": [
  "Handelsabkommen",
  "Trade agreements"
 ],
 "overlays": [
  "Ebenen-Vorschau",
  "Overlay preview"
 ],
 "overview": [
  "Übersicht",
  "Overview"
 ],
 "navigation": [
  "Ansichten der Wirtschaftstiefe",
  "Economic depth views"
 ],
 "language": [
  "Sprache",
  "Language"
 ],
 "mock": [
  "Sandbox-Mockdaten – keine echten Simulationsdaten",
  "Sandbox mock data – not real simulation data"
 ],
 "real": [
  "Echte WASM-Simulation",
  "Real WASM simulation"
 ],
 "useMock": [
  "Mockdaten anzeigen",
  "Show mock data"
 ],
 "useReal": [
  "Echte WASM prüfen",
  "Check real WASM"
 ],
 "needs": [
  "Benötigt Simulation Phase 25",
  "Needs sim Phase 25"
 ],
 "needsText": [
  "Die geladene Simulation stellt diese Funktion noch nicht bereit. Die bisherigen Studio-Funktionen bleiben verfügbar.",
  "The loaded simulation does not provide this feature yet. Existing Studio features remain available."
 ],
 "error": [
  "Daten konnten nicht gelesen werden",
  "Could not read data"
 ],
 "tick": [
  "Takt",
  "Tick"
 ],
 "advance": [
  "Mock +4 Takte",
  "Mock +4 ticks"
 ],
 "food": [
  "Nahrung",
  "Food"
 ],
 "wood": [
  "Holz",
  "Wood"
 ],
 "stone": [
  "Stein",
  "Stone"
 ],
 "ore": [
  "Erz",
  "Ore"
 ],
 "iron": [
  "Eisen",
  "Iron"
 ],
 "coal": [
  "Kohle",
  "Coal"
 ],
 "textiles": [
  "Textilien",
  "Textiles"
 ],
 "tools": [
  "Werkzeuge",
  "Tools"
 ],
 "ships": [
  "Schiffe",
  "Ships"
 ],
 "luxury": [
  "Luxusgüter",
  "Luxury goods"
 ],
 "knowledge": [
  "Wissen",
  "Knowledge"
 ],
 "arms": [
  "Waffen",
  "Weapons"
 ],
 "allGoods": [
  "Alle Waren",
  "All goods"
 ],
 "allNations": [
  "Alle Reiche",
  "All realms"
 ],
 "allModes": [
  "Land und See",
  "Land and sea"
 ],
 "allCauses": [
  "Alle Ursachen",
  "All causes"
 ],
 "good": [
  "Ware",
  "Good"
 ],
 "nation": [
  "Reich",
  "Realm"
 ],
 "province": [
  "Provinz",
  "Province"
 ],
 "unowned": [
  "Unbesetzt",
  "Unowned"
 ],
 "realm": [
  "Reich {n}",
  "Realm {n}"
 ],
 "mode": [
  "Verkehrsweg",
  "Transport"
 ],
 "sea": [
  "See",
  "Sea"
 ],
 "land": [
  "Land",
  "Land"
 ],
 "route": [
  "Route",
  "Route"
 ],
 "routeDetail": [
  "Routendetails",
  "Route details"
 ],
 "volume": [
  "Menge",
  "Volume"
 ],
 "value": [
  "Wert",
  "Value"
 ],
 "capacity": [
  "Kapazität",
  "Capacity"
 ],
 "utilization": [
  "Auslastung",
  "Utilization"
 ],
 "transit": [
  "Transportzeit",
  "Transit time"
 ],
 "ticks": [
  "{n} Takte",
  "{n} ticks"
 ],
 "loss": [
  "Verlustrate",
  "Loss rate"
 ],
 "tariff": [
  "Zoll",
  "Tariff"
 ],
 "tariffRevenue": [
  "Zolleinnahmen",
  "Tariff revenue"
 ],
 "transportCost": [
  "Transportkosten",
  "Transport cost"
 ],
 "inTransit": [
  "Unterwegs",
  "In transit"
 ],
 "waypoints": [
  "Wegpunkte",
  "Waypoints"
 ],
 "blocked": [
  "Blockiert",
  "Blocked"
 ],
 "active": [
  "Aktiv",
  "Active"
 ],
 "status": [
  "Status",
  "Status"
 ],
 "routesCount": [
  "{n} Routen",
  "{n} routes"
 ],
 "worldVolume": [
  "Welthandelsmenge",
  "World trade volume"
 ],
 "unmetTotal": [
  "Ungedeckte Nachfrage",
  "Unmet demand"
 ],
 "activeAgreements": [
  "Aktive Abkommen",
  "Active agreements"
 ],
 "nationalTrade": [
  "Ein- und Ausfuhren nach Reich",
  "Imports and exports by realm"
 ],
 "imports": [
  "Einfuhr",
  "Imports"
 ],
 "exports": [
  "Ausfuhr",
  "Exports"
 ],
 "domestic": [
  "Binnenhandel",
  "Domestic"
 ],
 "worldGoods": [
  "Welthandel nach Ware",
  "World trade by good"
 ],
 "production": [
  "Produktion",
  "Production"
 ],
 "consumption": [
  "Verbrauch",
  "Consumption"
 ],
 "stock": [
  "Lager",
  "Stock"
 ],
 "cover": [
  "Reichweite (Tage)",
  "Days of cover"
 ],
 "price": [
  "Regionaler Preis",
  "Regional price"
 ],
 "delivery": [
  "Lieferpreis",
  "Delivery price"
 ],
 "causes": [
  "Ursache",
  "Cause"
 ],
 "no_supply": [
  "Kein Angebot",
  "No supply"
 ],
 "blockade": [
  "Blockade",
  "Blockade"
 ],
 "cause_capacity": [
  "Kapazitätsengpass",
  "Capacity shortage"
 ],
 "cause_price": [
  "Preis zu hoch",
  "Price too high"
 ],
 "onlyUnmet": [
  "Nur ungedeckte Nachfrage",
  "Only unmet demand"
 ],
 "sort": [
  "Sortierung",
  "Sort"
 ],
 "sortProvince": [
  "Provinz",
  "Province"
 ],
 "sortUnmet": [
  "Ungedeckte Nachfrage",
  "Unmet demand"
 ],
 "sortPrice": [
  "Preis absteigend",
  "Price descending"
 ],
 "sortVolume": [
  "Menge absteigend",
  "Volume descending"
 ],
 "prev": [
  "Zurück",
  "Previous"
 ],
 "next": [
  "Weiter",
  "Next"
 ],
 "page": [
  "Seite {p} von {n} · {total} Einträge",
  "Page {p} of {n} · {total} entries"
 ],
 "none": [
  "Keine Daten",
  "No data"
 ],
 "world": [
  "Weltpreis",
  "World price"
 ],
 "current": [
  "Aktuell",
  "Current"
 ],
 "minimum": [
  "Minimum",
  "Minimum"
 ],
 "maximum": [
  "Maximum",
  "Maximum"
 ],
 "change": [
  "Änderung",
  "Change"
 ],
 "samples": [
  "{n} Werte",
  "{n} samples"
 ],
 "emptyHistory": [
  "Noch kein Preisverlauf gespeichert. Alte Spielstände beginnen mit einem leeren Verlauf.",
  "No price history stored yet. Older saved games start with an empty history."
 ],
 "chartLabel": [
  "Preisverlauf für {good}",
  "Price history for {good}"
 ],
 "nationA": [
  "Reich A",
  "Realm A"
 ],
 "nationB": [
  "Reich B",
  "Realm B"
 ],
 "kind": [
  "Art des Abkommens",
  "Agreement type"
 ],
 "kind0": [
  "Kein Abkommen",
  "No agreement"
 ],
 "kind1": [
  "Freihandel",
  "Free trade"
 ],
 "kind2": [
  "Zollsenkung",
  "Tariff reduction"
 ],
 "kind3": [
  "Exklusivvertrag",
  "Exclusive contract"
 ],
 "kind4": [
  "Warenembargo",
  "Goods embargo"
 ],
 "apply": [
  "Abkommen anwenden",
  "Apply agreement"
 ],
 "remove": [
  "Aufheben",
  "Remove"
 ],
 "cooldown": [
  "Abklingzeit",
  "Cooldown"
 ],
 "success": [
  "Handelsabkommen gespeichert.",
  "Trade agreement saved."
 ],
 "err1": [
  "Simulation nicht verfügbar.",
  "Simulation unavailable."
 ],
 "err2": [
  "Bitte zwei verschiedene, gültige Reiche wählen.",
  "Please choose two different, valid realms."
 ],
 "err3": [
  "Ungültige Art des Abkommens.",
  "Invalid agreement type."
 ],
 "err4": [
  "Ungültige Ware. Ein Warenembargo benötigt eine bestimmte Ware.",
  "Invalid good. A goods embargo requires a specific good."
 ],
 "err5": [
  "Abklingzeit aktiv. Bitte warten und erneut versuchen.",
  "Cooldown active. Please wait and try again."
 ],
 "errGeneric": [
  "Die Simulation hat das Abkommen abgelehnt (Code {code}).",
  "The simulation rejected the agreement (code {code})."
 ],
 "sessionOnly": [
  "Die Simulation liefert keine Liste bestehender Abkommen. Angezeigt werden nur in dieser Sitzung gesetzte Abkommen.",
  "The simulation does not provide a list of existing agreements. Only agreements set during this session are shown."
 ],
 "agreementNote": [
  "Ein Warenembargo gilt für eine bestimmte Ware. Ein spezifisches Warenabkommen hat Vorrang vor einem Abkommen für alle Waren.",
  "A goods embargo applies to a specific good. A good-specific agreement takes precedence over an agreement for all goods."
 ],
 "overlay": [
  "Ebene",
  "Overlay"
 ],
 "ov_unmet_demand": [
  "Ungedeckte Nachfrage",
  "Unmet demand"
 ],
 "ov_regional_price_index": [
  "Regionaler Preisindex",
  "Regional price index"
 ],
 "ov_trade_throughput": [
  "Handelsdurchsatz",
  "Trade throughput"
 ],
 "overlayNote": [
  "Vorschau aus den exportierten Wirtschaftsdaten. Die Anbindung an die Karten-Ebenen folgt nach Lieferung der Simulations-API.",
  "Preview derived from exported economic data. Connection to the map overlays will follow delivery of the simulation API."
 ],
 "mapShow": ["Auf der Karte anzeigen","Show on map"],
 "mapMock": ["Mock-Daten – nur Sandbox","Mock data – sandbox only"],
 "mapReal": ["Simulationsdaten","Simulation data"],
 "mapClose": ["Kartenebene schliessen","Close map overlay"],
 "mapNote": ["Ungedeckte Nachfrage in Prozent; Preisindex 100 entspricht dem Weltpreis; Handelsdurchsatz als Volumen. Wähle eine Ebene für die Karte.","Unmet demand in percent; price index 100 equals the world price; trade throughput as volume. Choose an overlay for the map."],
 "tip_unmet_demand": ["Ungedeckte Nachfrage in Prozent der gesamten Nachfrage pro Provinz","Unmet demand as a percentage of total demand per province"],
 "tip_regional_price_index": ["Regionale Preise im Vergleich zum Weltdurchschnitt (100)","Regional prices compared with the world average (100)"],
 "tip_trade_throughput": ["Handelsvolumen der Routen, die eine Provinz berühren","Trade volume of routes passing through each province"],
 "selectRoute": [
  "Route {id} auswählen",
  "Select route {id}"
 ],
 "search": [
  "Route suchen",
  "Search route"
 ]
};
export const STRINGS=Object.freeze({
 "de-CH":Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v[0]]))),
 en:Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v[1]])))
});
export const normalizeLang=l=>String(l||"").toLowerCase().startsWith("en")?"en":"de-CH";
export function readLang(){
 try{
   const url=new URLSearchParams(globalThis.location?.search||"").get("lang");
   if(url==="en"||url==="de-CH")return url;
 }catch{}
 try{
   const stored=globalThis.localStorage?.getItem("playbot-lang");
   if(stored==="en"||stored==="de-CH")return stored;
   if(stored==="de")return "de-CH";
 }catch{}
 return "de-CH";
}
export function t(lang,key,vars={}){
 const l=normalizeLang(lang);
 const text=STRINGS[l][key]??STRINGS["de-CH"][key]??key;
 return text.replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??""));
}
