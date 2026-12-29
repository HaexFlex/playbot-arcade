// Phase 30 in-game data, previews and bilingual texts.
import {supportsP30,getP30State,createWasmPhase30Adapter,prepareP30Load,attachP30Replay,restoreP30State,saveP30State} from "./phase30_adapter.js";
import {p30Lang,t30} from "./phase30_i18n.js";

const pairs={
 panel:["Friedlicher Wettbewerb","Peaceful competition"],
 close:["Schliessen","Close"],
 language:["English","Deutsch"],
 languageAria:["Sprache auf Englisch umschalten","Switch language to Swiss German"],
 active:["Friedlicher Gebietswettbewerb ist aktiv.","Peaceful territorial competition is active."],
 inactive:["Friedlicher Gebietswettbewerb ist in dieser Welt ausgeschaltet.","Peaceful territorial competition is disabled in this world."],
 activate:["Friedlichen Gebietswettbewerb ab jetzt aktivieren","Activate peaceful territorial competition from now"],
 activateInfo:["Die Aktivierung beginnt mit dem aktuellen Takt und startet eine Schonfrist von 10 Jahren. Der bisherige Verlauf bleibt erhalten. Ausgeschaltete Charaktereigenschaften bleiben neutral.","Activation starts at the current tick with a grace period of 10 years. Previous history is preserved. Disabled character traits remain neutral."],
 activated:["Friedlicher Gebietswettbewerb wurde aktiviert.","Peaceful territorial competition has been activated."],
 grace:["Schonfrist bis Takt {tick}: bis dahin sind keine friedlichen Gebietswechsel möglich.","Grace period until tick {tick}: no peaceful territorial changes are possible before then."],
 traits:["Charaktereigenschaften","Character traits"],
 readonly:["Schreibgeschützt · 50 ist neutral","Read-only · 50 is neutral"],
 traitsDisabled:["Charaktereigenschaften sind ausgeschaltet; alle Nationen wirken neutral (50).","Character traits are disabled; all nations act neutrally (50)."],
 traitAria:["{trait}: {value} von 100","{trait}: {value} out of 100"],
 votes:["Laufende Abstimmungen","Pending votes"],
 vote:["{prov}: {from} → {to}, Abstimmung in Takt {tick}","{prov}: {from} → {to}, vote at tick {tick}"],
 protectorates:["Schutzverträge","Protectorates"],
 protectorate:["{b} schützt {a}, Takt {start} bis {end}","{b} protects {a}, tick {start} to {end}"],
 tribute:["Jährliche Abgabe: 1 % der Jahreswirtschaft, höchstens die Hälfte der Staatskasse. Verteidigung +10 %.","Annual payment: 1% of the yearly economy, at most half of the treasury. Defence +10%."],
 purchases:["Gebietskäufe","Territorial purchases"],
 swaps:["Gebietstausche","Territorial swaps"],
 pressures:["Handelsdruck","Trade pressure"],
 pressure:["{b} übt Handelsdruck auf {a} aus, bis Takt {tick}","{b} is applying trade pressure to {a} until tick {tick}"],
 offers:["Eigene Angebote","Your offers"],
 none:["Keine Einträge","No entries"],
 propose:["Angebot machen","Make an offer"],
 kind:["Art des Angebots","Type of offer"],
 k0:["Gebietskauf","Territorial purchase"],
 k1:["Gebietstausch","Territorial swap"],
 k2:["Schutz anbieten","Offer protection"],
 k3:["Handelsdruck","Trade pressure"],
 k4:["Kauf durch Schuldenübernahme","Purchase by assuming debt"],
 proposer:["Anbietende Nation","Proposing nation"],
 target:["Andere Nation","Other nation"],
 buyProv:["Zu kaufende Provinz","Province to buy"],
 giveProv:["Abzugebende Provinz","Province to give"],
 receiveProv:["Zu erhaltende Provinz","Province to receive"],
 noProv:["Keine Provinz verfügbar","No province available"],
 preview:["Vorschau","Preview"],
 send:["Angebot senden","Send offer"],
 previewBusy:["Vorschau wird berechnet …","Calculating preview …"],
 previewFail:["Die Vorschau konnte nicht berechnet werden. Die laufende Welt ist unverändert.","The preview could not be calculated. The running world is unchanged."],
 previewHint:["Die Vorschau verwendet eine getrennte Kopie der Welt und verändert die laufende Partie nicht.","The preview uses a separate copy of the world and does not change the running game."],
 stale:["Die Welt oder die Auswahl hat sich geändert. Bitte die Vorschau erneut berechnen.","The world or the selection has changed. Please calculate the preview again."],
 estimate:["Geschätzter Grundwert: {value}","Estimated base value: {value}"],
 price:["Preis: {value}","Price: {value}"],
 compensation:["Ausgleichszahlung: {value}","Compensation: {value}"],
 pressureInfo:["3 Jahre lang sinkt die Handelskapazität zwischen beiden Nationen um 20 %.","Trade capacity between both nations decreases by 20% for 3 years."],
 result:["Ergebnis: {value}","Result: {value}"],
 r0:["Angenommen","Accepted"],
 r1:["Abgelehnt; 5 Jahre Sperre für dieses Angebot","Refused; this offer is blocked for 5 years"],
 r2:["Nach einer Ablehnung noch gesperrt","Still blocked after a refusal"],
 r3:["Voraussetzungen nicht erfüllt","Requirements not met"],
 r10:["Friedlicher Wettbewerb ist ausgeschaltet","Peaceful competition is disabled"],
 r11:["Ungültige Auswahl","Invalid selection"],
 r12:["Schonfrist läuft noch","Grace period is still running"],
 r13:["Hauptstädte können nicht friedlich wechseln","Capitals cannot change hands peacefully"],
 r14:["Die Nation würde zu wenige Provinzen behalten","The nation would retain too few provinces"],
 r15:["Krieg verhindert das Angebot","War prevents this offer"],
 r16:["Die Provinz wird belagert","The province is under siege"],
 r17:["Die Provinz ist unbewohnt","The province is uninhabited"],
 r18:["Die Provinzen oder Nationen grenzen nicht aneinander","The provinces or nations are not adjacent"],
 r19:["Abklingzeit läuft noch","Cooldown is still running"],
 r20:["Rückwechsel noch gesperrt","Return transfer is still blocked"],
 r21:["Abstimmungssperre läuft noch","Vote lock is still active"],
 r22:["Grenze für Gebietsgewinne erreicht","Territorial gain limit reached"],
 r23:["Grenze für Gebietsverluste erreicht","Territorial loss limit reached"],
 r24:["Jahresgrenze erreicht","Yearly limit reached"],
 r25:["Grössengrenze der Nation erreicht","Nation size limit reached"],
 r26:["Zahlung nicht möglich oder Werte zu unterschiedlich","Payment not possible or values differ too much"],
 invalid:["Ungültige Auswahl","Invalid selection"],
 unavailableState:["Diese Aktion ist im aktuellen Zustand nicht möglich.","This action is not possible in the current state."],
 journalFull:["Das Journal für Angebote ist voll.","The offer journal is full."],
 actionFail:["Die Aktion konnte nicht ausgeführt werden.","The action could not be performed."],
 chronicle:["Chronik öffnen","Open chronicle"],
 events:["Letzte Ereignisse","Recent events"],
 reasons:["Gründe","Reasons"],
 province:["Provinz #{id}","Province #{id}"],
 nation:["Nation {n}","Nation {n}"],
 jump:["{prov} auf der Karte auswählen","Select {prov} on the map"],
 tick:["Takt {tick}","Tick {tick}"],
 filter:["Alle Nationen","All nations"],
 filterLabel:["Anzeige nach Nation filtern","Filter by nation"],
 more:["Weitere Einträge anzeigen","Show more entries"],
 p30_vote_announced:["{p} bereitet eine Abstimmung über den Anschluss an {to} vor","{p} is preparing a vote on joining {to}"],
 p30_vote_passed:["{p} stimmt für den Anschluss an {to} (bisher {from})","{p} votes to join {to} (previously {from})"],
 p30_vote_failed:["{p} lehnt den Anschluss an {to} ab","{p} rejects joining {to}"],
 p30_vote_cancelled:["Abstimmung in {p} über den Anschluss an {to} abgebrochen","Vote in {p} on joining {to} cancelled"],
 p30_defection:["{p} wechselt friedlich von {from} zu {to}","{p} peacefully changes from {from} to {to}"],
 p30_economic_pressure:["{to} beginnt mit Handelsdruck gegen {from}","{to} begins trade pressure against {from}"],
 p30_purchase:["{to} kauft {p} von {from} für {amount}","{to} buys {p} from {from} for {amount}"],
 p30_debt_assumption:["{to} übernimmt {amount} Schulden von {from} und erhält {p}","{to} assumes {amount} of debt from {from} and receives {p}"],
 p30_protectorate_signed:["{to} übernimmt den Schutz von {from}","{to} takes {from} under its protection"],
 p30_protectorate_ended:["Schutzvertrag zwischen {to} und {from} beendet","Protectorate between {to} and {from} ended"],
 p30_protectorate_broken:["Schutzvertrag zwischen {to} und {from} gebrochen","Protectorate between {to} and {from} broken"],
 p30_swap:["{from} und {to} tauschen {p} und {q} (Ausgleich: {amount})","{from} and {to} swap {p} and {q} (compensation: {amount})"],
 cultural_proximity:["kulturelle Nähe","cultural proximity"],
 ideological_proximity:["ideologische Nähe","ideological proximity"],
 prosperity:["höherer Wohlstand","higher prosperity"],
 shared_values:["gemeinsame Werte","shared values"],
 cultural_pull:["kultureller Sog","cultural pull"],
 trade_dependency:["Handelsabhängigkeit","trade dependency"],
 discontent:["Unzufriedenheit","discontent"],
 economic_pressure:["wirtschaftlicher Druck","economic pressure"],
 debt_ratio:["Verschuldung","indebtedness"],
 seller_acceptance:["Verkaufsbereitschaft","willingness to sell"],
 threat:["Bedrohung","threat"],
 relation:["Beziehung","relations"],
 acceptance:["Zustimmung","acceptance"],
 renewal:["Verlängerung","renewal"],
 cultural_gain:["kultureller Gewinn","cultural gain"],
 expired:["Laufzeit abgelaufen","term expired"],
 broken:["Vertragsbruch","breach of contract"],
 dissolved:["aufgelöst","dissolved"],
 completed:["abgeschlossen","completed"],
 unknownReason:["weiterer Grund","other reason"]
};
export const PLAY_STRINGS=Object.freeze({
 "de-CH":Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v[0]]))),
 en:Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v[1]])))
});
export const swiss=v=>String(v??"").replace(/\u00df/g,"ss").replace(/\u1e9e/g,"SS");
export function tp(lang,key,vars={}){
 const l=lang==="en"?"en":"de-CH";
 const v=PLAY_STRINGS[l][key]??PLAY_STRINGS["de-CH"][key]??key;
 return swiss(v).replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??""));
}
export function formatNumber(n,lang,digits=0){
 if(n===null||n===undefined||!Number.isFinite(Number(n)))return "—";
 const f=new Intl.NumberFormat(lang==="en"?"en-GB":"de-CH",{maximumFractionDigits:digits});
 if(lang==="en")return f.format(Number(n));
 // de-CH: Dezimal-Komma wie im restlichen UI, Schweizer Tausendertrennzeichen beibehalten.
 return f.formatToParts(Number(n)).map(p=>p.type==="decimal"?",":p.value).join("");
}
export function resultKey(code){
 if(Object.hasOwn(pairs,"r"+code))return "r"+code;
 if(code===-2)return "invalid";
 if(code===-3)return "unavailableState";
 if(code===-8)return "journalFull";
 return "actionFail";
}
export const EVENT_CODES=Object.freeze(Object.keys(pairs).filter(k=>k.startsWith("p30_")));
export function readP30(sim){
 if(!supportsP30(sim))return null;
 try{
   const state=getP30State(sim);
   const adapter=createWasmPhase30Adapter(sim);
   const events=state.peaceful_competition_enabled?adapter.events():{status:"ok",data:[]};
   if(events.status!=="ok")return null;
   return {state,events:events.data||[]};
 }catch{return null;}
}
export function readP30Layers(sim){
 if(!supportsP30(sim))return null;
 const r=createWasmPhase30Adapter(sim).layers();
 return r.status==="ok"?r.data:null;
}
export function formatP30Event(e,lang){
 const l=lang==="en"?"en":"de-CH";
 const d=e.data||e;
 const title=tp(l,d.code,{p:d.p,q:d.q,from:d.fromName,to:d.toName,amount:formatNumber(d.amount,l,1)});
 const reasons=(d.reasons||[]).slice(0,3).map(r=>{
   if(!Object.hasOwn(pairs,r.code))return tp(l,"unknownReason");
   const name=tp(l,r.code);
   return r.value!==null&&r.value!==undefined&&Number.isFinite(Number(r.value))?name+" ("+formatNumber(r.value,l,2)+")":name;
 });
 return {title,body:reasons.length?tp(l,"reasons")+": "+reasons.join(", ")+".":""};
}
export function nationTraitsHtml(d,lang){
 if(!d?.p30)return "";
 const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const l=lang==="en"?"en":"de-CH";
 const {values,enabled}=d.p30;
 const rows=values.map((raw,i)=>{
   const v=enabled?raw:50;
   return '<div class="p30-card-trait" title="'+esc(t30(l,"d"+i))+'"><span>'+esc(t30(l,"t"+i))+'</span>'+
    '<span class="p30-card-bar" role="img" aria-label="'+esc(tp(l,"traitAria",{trait:t30(l,"t"+i),value:v}))+'"><i style="width:'+Number(v)+'%"></i></span>'+
    '<strong>'+Number(v)+'</strong></div>';
 }).join("");
 return '<section class="p22-section p30-card-traits" aria-label="'+esc(tp(l,"traits"))+'"><div class="p22-label">'+esc(tp(l,"traits"))+'</div>'+
   '<div class="p22-muted p30-card-note">'+esc(tp(l,enabled?"readonly":"traitsDisabled"))+'</div>'+rows+
   '<button type="button" class="p22-btn p30-card-open" data-p30-competition>'+esc(tp(l,"panel"))+'</button></section>';
}
export function offerArgs(o){
 const kind=Number(o.kind),a=Number(o.a),b=Number(o.b);
 return [kind,a,b,(kind===0||kind===1||kind===4)?Number(o.pa):-1,kind===1?Number(o.pb):-1];
}
export function validOffer(sim,o){
 const [kind,a,b,pa,pb]=offerArgs(o),s=sim?.snapshot;
 const ns=s?.nations||[],ps=s?.provinces||[];
 if(![0,1,2,3,4].includes(kind)||!Number.isInteger(a)||!Number.isInteger(b)||a===b||!ns[a]||!ns[b])return false;
 if(kind===0||kind===4)return Number.isInteger(pa)&&ps[pa]?.owner===b;
 if(kind===1)return Number.isInteger(pa)&&Number.isInteger(pb)&&pa!==pb&&ps[pa]?.owner===a&&ps[pb]?.owner===b;
 return true;
}
export function estimateP30(sim,o){
 if(!validOffer(sim,o))return null;
 const [kind,a,b,pa,pb]=offerArgs(o),s=sim.snapshot;
 const tpy=Math.max(1,Number(sim.params?.["simulation.ticks_per_year"])||4);
 const value=(pid,buyer)=>{
   const p=s.provinces[pid];
   const share=s.provinces.filter(x=>x.owner===buyer).length/Math.max(1,s.provinces.length);
   const base=Math.max(1,Number(p.gdp)||1)*tpy*(2+0.5*(Number(p.cityLevel)||0)/4);
   return share>=0.35?base*2:base;
 };
 if(kind===0||kind===4)return value(pa,a);
 if(kind===1)return Math.abs(value(pa,b)-value(pb,a));
 return null;
}
export function p30Signature(sim){
 if(!supportsP30(sim))return "";
 const saved=saveP30State(sim);
 return JSON.stringify([sim.worldRevision,sim.snapshot?.tick,saved?.data??null]);
}
/** Replay the current world in an isolated WASM instance and try the offer there. */
export async function previewP30(ui,offer){
 const sim=ui.sim;
 if(!supportsP30(sim))throw new Error("Needs sim Phase 30");
 if(!validOffer(sim,offer))return {code:-2,amount:null};
 const [{prepareP26Load,restoreP26State},{prepareP27Load,restoreP27State},{prepareP28Load,restoreP28State},trade]=await Promise.all([
   import("./phase26_adapter.js"),import("./phase27_adapter.js"),import("./phase28_adapter.js"),import("./phase25_adapter.js")
 ]);
 const before=p30Signature(sim);
 const previous=ui.lastScenarioJson;
 let data;
 try{data=JSON.parse(JSON.stringify(ui.exportScenario()));}
 finally{ui.lastScenarioJson=previous;}
 const clone=new sim.constructor(sim.schema);
 try{
   const mod=sim._wasmModule;
   if(!mod)throw new Error("WASM module unavailable");
   const instance=await WebAssembly.instantiate(mod,{});
   clone._wasmModule=mod;clone.wasm=instance.exports;clone.mode="wasm";clone.recording=false;
   clone.params={...data.params};
   const seed=clone.currentSeed();
   clone.handle=clone.wasm.sim_create(BigInt(seed));clone.seedInUse=seed;
   clone._pushAllParams();
   const plan26=await prepareP26Load(clone,data,true);
   const plan27=await prepareP27Load(clone,data,true);
   const plan28=await prepareP28Load(clone,data,true);
   const plan30=await prepareP30Load(clone,data,true);
   const tradeJournal=trade.validateTradeJournal(data);
   const decoded=await trade.decodeTradeState(data.phase25);
   if(!plan26)throw new Error("Preview unavailable");
   if(tradeJournal.length){plan26.tradeJournal=tradeJournal;plan26.tradeIndex=0;}
   if(plan27)plan26.p27=plan27;
   if(plan28)plan26.p28=plan28;
   if(plan30)plan26.p30=plan30;
   attachP30Replay(plan26);
   clone._p26Import=plan26;
   clone.rebuildWorld();
   const tick=Number(data.snapshot_meta?.tick)||0;
   const ff=await clone.fastForwardTo(tick,{record:false,batch:8});
   if(!ff.reached)throw new Error("Preview replay incomplete");
   trade.restoreTradeState(clone,data.phase25,true,decoded);
   restoreP26State(clone,plan26,true,{});
   restoreP27State(clone,plan27,true,{});
   restoreP28State(clone,plan28,true,{});
   restoreP30State(clone,plan30,true);
   clone._p26Import=null;
   const live=getP30State(sim),copy=getP30State(clone);
   if(ui.sim!==sim||p30Signature(sim)!==before)return {stale:true};
   if(JSON.stringify(live)!==JSON.stringify(copy))throw new Error("Preview state differs");
   const adapter=createWasmPhase30Adapter(clone);
   const oldEvents=adapter.events().data||[];
   const last=oldEvents.length?oldEvents[oldEvents.length-1].seq:0;
   const code=clone.wasm.sim_p30_propose(clone.handle,...offerArgs(offer));
   const events=(adapter.events().data||[]).filter(e=>e.seq>last);
   return {code,amount:code===0&&events.length?events[events.length-1].amount:null};
 }finally{
   clone._p26Import=null;
   try{clone.destroy();}catch{}
 }
}
export {p30Lang};
