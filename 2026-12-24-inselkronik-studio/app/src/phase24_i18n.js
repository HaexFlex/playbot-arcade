import {FAMILY_IDS,familyNameCandidate} from "./phase29_names.js";
const pairs = {
brand:["Inselkronik v31.0","Inselkronik v31.0"],
market:["Markt-Monitor","Market Monitor"],
trade:["Handelsströme","Trade Flows"],
inspector:["Waren-Inspektor","Goods Inspector"],
close:["Schliessen","Close"],
year:["Jahr","Year"],tick:["Takt","Tick"],
food:["Nahrung","Food"],wood:["Holz","Wood"],stone:["Stein","Stone"],ore:["Erz","Ore"],
iron:["Eisen","Iron"],coal:["Kohle","Coal"],textiles:["Textilien","Textiles"],tools:["Werkzeuge","Tools"],
ships:["Schiffe","Ships"],luxury:["Luxusgüter","Luxury goods"],knowledge:["Wissen","Knowledge"],arms:["Waffen","Weapons"],
good:["Ware","Good"],price:["Preis","Price"],supply:["Angebot","Supply"],demand:["Nachfrage","Demand"],
history:["Preisverlauf","Price history"],change:["Änderung","Change"],status:["Versorgung","Supply status"],
movers:["Grösste Preisbewegungen","Biggest price movers"],
warnings:["Mangelwarnungen","Shortage warnings"],
noWarnings:["Keine Mangelwarnungen.","No shortage warnings."],
noMovers:["Noch keine Preisänderung erfasst.","No price change recorded yet."],
global:["Weltweit","Worldwide"],national:["Reiche","Realms"],provinces:["Provinzen","Provinces"],
province:["Provinz","Province"],nation:["Reich","Realm"],unowned:["Unbesetzt","Unowned"],
balanced:["Ausgeglichen","Balanced"],shortage:["Mangel","Shortage"],local:["Lokal knapp","Local shortage"],
window:["{n} erfasste Stände · Änderung seit dem ersten erfassten Stand","{n} recorded snapshots · change since first recorded snapshot"],
windowOne:["1 erfasster Stand · Änderung seit dem ersten erfassten Stand","1 recorded snapshot · change since first recorded snapshot"],
warningNote:["Mangel: Angebot unter Nachfrage. Lokale Defizite können durch Lagerbestände oder Handel ausgeglichen werden.","Shortage: supply is below demand. Stockpiles or trade may offset local deficits."],
allGoods:["Alle Waren","All goods"],allTransport:["Land und See","Land and sea"],sea:["See","Sea"],land:["Land","Land"],
crossOnly:["Nur grenzüberschreitend","Cross-border only"],
shown:["Angezeigte Handelsströme","Displayed trade flows"],volume:["Menge","Volume"],value:["Wert","Value"],
coverage:["Erfasste Routen: {shown} von {total} Welthandelsmenge ({pct}). Die Simulation liefert nur die wertvollsten Routen.","Reported routes: {shown} of {total} world trade volume ({pct}). The simulation provides only the highest-value routes."],
coverageUnknown:["Erfasste Handelsmenge: {shown}.","Reported trade volume: {shown}."],
lineNote:["Linienbreite proportional zur Menge. Gestrichelt: Seeweg; durchgezogen: Landweg. Pfeile zeigen die Richtung. Verbindungen sind vereinfachte Kurven zwischen Provinzzentren.","Line width is proportional to volume. Dashed: sea; solid: land. Arrows indicate direction. Connections are simplified curves between province centres."],
route:["Route","Route"],topRoutes:["Grösste angezeigte Routen","Largest displayed routes"],
diplomacy:["Diplomatie","Diplomacy"],domestic:["Binnenhandel","Domestic"],relation:["Beziehung","Relation"],
war:["Krieg","War"],embargo:["Embargo","Embargo"],pact:["Handelspakt","Trade pact"],blockade:["Blockade am Endpunkt","Endpoint blockade"],
producers:["Grösste Produzenten","Top producers"],consumers:["Grösste Verbraucher","Top consumers"],
production:["Produktion","Production"],consumption:["Verbrauch","Consumption"],stockpile:["Lagerbestand","Stockpile"],
priceRange:["Preisspanne","Price range"],
nationTrade:["Ein- und Ausfuhren nach Reich","Imports and exports by realm"],
imports:["Einfuhr","Imports"],exports:["Ausfuhr","Exports"],net:["Saldo","Net"],
netNote:["Mengen aus den erfassten Routen. Saldo = Ausfuhr − Einfuhr. Binnenhandel zählt weder als Ein- noch als Ausfuhr.","Volumes from reported routes. Net = exports − imports. Domestic trade counts as neither imports nor exports."],
detailCoverage:["Provinzdetails verfügbar: {n} von {total}.","Province details available: {n} of {total}."],
none:["Keine Daten","No data"],showTrade:["Handelsströme anzeigen","Show trade flows"],
inspect:["Ware untersuchen","Inspect good"],
step:["Nächster Stand","Next sample"],replay:["Neu abspielen","Replay"],
lang:["English","Deutsch"],
demo:["Aufzeichnung der echten WASM-Simulation","Recording of the real WASM simulation"],
offline:["Offline · Phase 24","Offline · Phase 24"],
minimap:["Übersicht","Overview"],
legacy:["Bisherige Panels","Existing panels"],
p21:["P21 Provinz","P21 Province"],p22:["P22 Chronik","P22 Chronicle"],p23:["P23 Bilanz","P23 Ledger"],
legacyText:["Stellvertretendes Panel zur Prüfung des Wechsels zwischen Panels.","Placeholder panel for testing switching between panels."],
fallback:["Ersatzmodus: Einige Wirtschaftsdaten sind nicht verfügbar.","Fallback mode: some economic data are unavailable."],
mapLabel:["Karte der Handelsströme","Map of trade flows"],
filter:["Filter","Filter"],navigation:["Wirtschaftsansichten","Economy views"],
worldTrade:["Welthandel","World trade"],shortageCount:["Mangelwaren","Goods in shortage"],
};
export const STRINGS=Object.freeze({
 de:Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v[0]]))),
 en:Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v[1]])))
});
export const normalizeLang=l=>String(l||"").toLowerCase().startsWith("en")?"en":"de";
export function t(lang,key,vars={}){
 if(key==="window"&&Number(vars.n)===1)key="windowOne";
 const text=STRINGS[normalizeLang(lang)][key] ?? STRINGS.de[key] ?? key;
 return text.replace(/\{(\w+)\}/g,(_,k)=>String(vars[k] ?? ""));
}
export function esc(v){return String(v ?? "").replace(/\u00df/g,"ss").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
export function fmt(v,lang="de",digits=1){
 if(v===null || v===undefined || !Number.isFinite(Number(v))) return "—";
 const n=Number(v), sign=n<0?"−":"";
 const [a,b]=Math.abs(n).toFixed(digits).split(".");
 const en=normalizeLang(lang)==="en";
 return sign+a.replace(/\B(?=(\d{3})+(?!\d))/g,en?",":"’")+(b?(en?".":",")+b:"");
}
export function pct(v,lang="de",signed=true){
 if(v===null || v===undefined || !Number.isFinite(v))return "—";
 return (signed && v>0?"+":"")+fmt(v*100,lang,1)+" %";
}
const DE=["Krone von Valdoria","Republik Aurelia","Bund von Solaria","Mark Nordwacht","Liga von Korinth","Reich Tharion","Herzogtum Caldara","Freistaat Verena","Pakt von Osteria","Fürstentum Alpinia","Hanse von Maris","Union von Belvedere","Dominion Kestrel","Konföderation Silvan","Königreich Montara","Souveränität Eldor"];
const EN=["Crown of Valdoria","Republic of Aurelia","League of Solaria","March of Northwatch","Corinthian League","Tharion Empire","Duchy of Caldara","Free State Verena","Osteria Pact","Principality of Alpinia","Hanse of Maris","Belvedere Union","Kestrel Dominion","Silvan Confederacy","Kingdom of Montara","Eldor Sovereignty"];
export function defaultNationName(id,lang,seed=42001){
 if(id===null || id===undefined || id<0)return t(lang,"unowned");
 const en=normalizeLang(lang)==="en";
 const list=en?EN:DE;
 if(id<list.length)return list[id];
 const used=new Set([...DE,...EN].map(x=>x.toLowerCase()));
 let chosen=null;
 for(let n=list.length;n<=id;n++){
   const family=FAMILY_IDS[n%FAMILY_IDS.length];
   for(let attempt=0;attempt<4000;attempt++){
     const c=familyNameCandidate(seed,"nation",n,family,attempt);
     if(!c)continue;
     const name=(en?"Realm of ":"Reich von ")+c;
     if(!used.has(name.toLowerCase())){chosen=name;used.add(name.toLowerCase());break;}
   }
 }
 return chosen||list[id%list.length];
}
