// Phase 30 map layers. Reads simulation data; never changes the simulation.
import {PHASE30_OVERLAY_IDS,PHASE30_NATION_COLORS,PHASE30_SYMBOLS,PHASE30_TRANSFER_COLORS,PHASE30_NEUTRAL,rgb30,mix30,divergent30,sequential30,phase30RGB} from "./phase30_renderer.js";
import {supportsP30,p30UnavailableMessage} from "./phase30_adapter.js";
import {setPhase30PickerAvailable} from "./phase20_overlays.js";
import {readP30,readP30Layers,formatP30Event,formatNumber,tp,swiss,PLAY_STRINGS} from "./phase30_play_data.js";
import {p30Lang,t30} from "./phase30_i18n.js";

const pairs={
 menu:["Karte: Nationen und Frieden","Map: nations and peace"],
 menuAria:["Kartenebenen für Nationencharakter und friedlichen Wettbewerb","Map layers for nation character and peaceful competition"],
 layer:["Kartenebene","Map layer"],
 off:["Politische Karte","Political map"],
 l64:["Kultureller Sog","Cultural pull"],
 l65:["Abstimmungen und Wechsel","Votes and transfers"],
 l66:["Wirtschaftlicher Druck","Economic pressure"],
 l67:["Verträge und Nationencharakter","Treaties and nation character"],
 d64:["Stärkster Einfluss einer Nachbarnation. Pfeile zeigen von der Quelle zur Grenzprovinz.","Strongest influence of a neighbouring nation. Arrows point from the source to the border province."],
 d65:["Angekündigte Abstimmungen, Abklingzeiten und friedliche Wechsel der letzten 10 Jahre.","Announced votes, cooldowns and peaceful transfers during the last 10 years."],
 d66:["Handelsabhängigkeit und Schulden der Besitzer sowie laufender Handelsdruck.","Trade dependency and debt of the owners, and active trade pressure."],
 d67:["Schutzgebiete mit Verbindung zur Schutzmacht und die letzten Gebietstausche.","Protectorates connected to their protector, and the latest territorial swaps."],
 collapse:["Legende einklappen","Collapse legend"],
 expand:["Legende ausklappen","Expand legend"],
 legend:["Legende","Legend"],
 close:["Kartenebene schliessen","Close map layer"],
 view:["Ansicht","View"],
 treaties:["Verträge","Treaties"],
 traits:["Charaktereigenschaft","Character trait"],
 trait:["Eigenschaft","Trait"],
 trade:["Handelsabhängigkeit","Trade dependency"],
 debt:["Schulden","Debt"],
 maxTrade:["Höchste Handelsabhängigkeit","Highest trade dependency"],
 debtValue:["Schulden der Besitzerin","Owner's debt"],
 low:["tief","low"],high:["hoch","high"],
 neutral:["neutral 50","neutral 50"],
 noData:["Kein markierter Wert","No marked value"],
 disabled:["Friedlicher Gebietswettbewerb ist in dieser Welt ausgeschaltet.","Peaceful territorial competition is disabled in this world."],
 traitsDisabled:["Charaktereigenschaften sind ausgeschaltet; alle Nationen wirken neutral (50).","Character traits are disabled; all nations act neutrally (50)."],
 error:["Die Kartendaten konnten nicht gelesen werden.","The map data could not be read."],
 owner:["Besitzer","Owner"],
 unowned:["Unbewohnt oder ohne Besitzer","Uninhabited or unowned"],
 influence:["Einfluss von {nation}","Influence of {nation}"],
 noInfluence:["Kein Einfluss einer Nachbarnation","No influence from a neighbouring nation"],
 years:["Jahre mit Ablösungsdruck","Years of defection pressure"],
 vote:["Angekündigte Abstimmung","Announced vote"],
 voteTip:["Abstimmung: {from} → {to}, Takt {tick}","Vote: {from} → {to}, tick {tick}"],
 cooldown:["Abklingzeit (Schraffur)","Cooldown (hatching)"],
 cooldownTip:["Abklingzeit bis Takt {tick}","Cooldown until tick {tick}"],
 p30_defection:["Friedlicher Wechsel","Peaceful change"],
 p30_vote_passed:["Wechsel durch Abstimmung","Change by vote"],
 p30_purchase:["Gebietskauf","Territorial purchase"],
 p30_debt_assumption:["Kauf durch Schuldenübernahme","Purchase by assuming debt"],
 p30_swap:["Gebietstausch","Territorial swap"],
 protectorate:["Schutzgebiet und Schutzmacht","Protectorate and protector"],
 protectorateTip:["{b} schützt {a}, Takt {start} bis {end}","{b} protects {a}, tick {start} to {end}"],
 pressure:["Handelsdruck","Trade pressure"],
 pressureTip:["{b} übt Handelsdruck auf {a} aus, bis Takt {tick}","{b} is applying trade pressure to {a} until tick {tick}"],
 indebted:["Besitzerin verschuldet","Owner in debt"],
 province:["Provinz","Province"],
 chooseProvince:["Provinz für Details wählen","Choose a province for details"],
 details:["Details zur Provinz","Province details"],
 hint:["Auf eine Provinz zeigen oder tippen, um Details zu sehen.","Hover over or tap a province to see details."],
 symbols:["Symbole und Pfeile","Symbols and arrows"],
 nation:["Nation {n}","Nation {n}"],
 provinceId:["Provinz #{id}","Province #{id}"],
 tick:["Takt {tick}","Tick {tick}"],
 none:["Keine aktuellen Einträge für diese Provinz.","No current entries for this province."],
 closeDetails:["Details schliessen","Close details"],
 economicNote:["Kaufbar: Die Simulation erlaubt mindestens einer Nachbarnation, diese Provinz zu kaufen.","Buyable: the simulation allows at least one neighbouring nation to buy this province."],
 buyable:["Kaufbare Provinz","Buyable province"],
 buyableTip:["Kaufbar für {nation}: Preis {price}","Buyable for {nation}: price {price}"],
 voluntary:["freiwilliger Verkauf","voluntary sale"],
 debtAssumption:["auch durch Schuldenübernahme","also by assuming debt"],
 cashOnly:["nur gegen Zahlung","payment only"],
 reasons:["Gründe","Reasons"],
 cultural_proximity:["kulturelle Nähe","cultural proximity"],
 ideological_proximity:["ideologische Nähe","ideological proximity"],
 prosperity:["Wohlstand","prosperity"],
 shared_values:["gemeinsame Werte","shared values"],
 cultural_pull:["kultureller Sog","cultural pull"],
 trade_dependency:["Handelsabhängigkeit","trade dependency"],
 discontent:["Unzufriedenheit","discontent"]
};
export const MAP30_STRINGS=Object.freeze({
 "de-CH":Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v[0]]))),
 en:Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,v[1]])))
});
export function tm(lang,key,vars={}){
 const l=lang==="en"?"en":"de-CH";
 return swiss(MAP30_STRINGS[l][key]??MAP30_STRINGS["de-CH"][key]??key).replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??""));
}
export const PHASE30_LAYERS=Object.freeze(Object.keys(PHASE30_OVERLAY_IDS));
export const TRANSFER_CODES=Object.freeze(["p30_vote_passed","p30_defection","p30_purchase","p30_debt_assumption","p30_swap"]);
const TRANSFER_SYMBOLS={p30_vote_passed:"✓",p30_defection:"→",p30_purchase:"¤",p30_debt_assumption:"¤",p30_swap:"⇄"};
const transferColor=code=>PHASE30_TRANSFER_COLORS[code==="p30_vote_passed"?"p30_defection":code]||"#999999";
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const clamp=v=>Math.max(0,Math.min(1,v));
export const nationColor30=id=>PHASE30_NATION_COLORS[((Number(id)%8)+8)%8];
export const nationSymbol30=id=>PHASE30_SYMBOLS[((Number(id)%8)+8)%8];

export function normalizeP30Layer(value){
 if(typeof value==="number"||(typeof value==="string"&&/^\d+$/.test(value))){
   return PHASE30_LAYERS.find(n=>PHASE30_OVERLAY_IDS[n]===Number(value))||null;
 }
 return PHASE30_LAYERS.includes(value)?value:null;
}

export function readP30Map(sim){
 if(!supportsP30(sim))return null;
 const base=readP30(sim),layers=readP30Layers(sim);
 if(!base||!layers)return null;
 return {state:base.state,events:base.events,layers};
}

/** Convert Rust output into display data. No simulation is performed here. */
export function buildP30Layer(name,input,snapshot,options={}){
 const d={name,id:PHASE30_OVERLAY_IDS[name],populated:new Array(512).fill(false),colors:new Array(512).fill(null),
   hatch:new Array(512).fill(false),info:new Map(),links:[],markers:[],nations:[],status:input?"ok":"missing"};
 if(!input||!snapshot)return d;
 const {state,events=[],layers}=input;
 const ps=snapshot.provinces||[];
 const tick=Number(state.tick??snapshot.tick)||0;
 const tpy=Math.max(1,Number(options.ticksPerYear)||4);
 const nations=new Map((state.nations||[]).map(n=>[Number(n.id),n]));
 const peace=Boolean(state.peaceful_competition_enabled);
 const recent=e=>TRANSFER_CODES.includes(e.code)&&e.tick<=tick&&tick-e.tick<=10*tpy;
 const transfers=peace?events.filter(recent):[];
 const byProvince=new Map();
 for(const e of transfers)for(const p of e.provinces||[]){
   if(!byProvince.has(p))byProvince.set(p,[]);
   byProvince.get(p).push(e);
 }
 const owned=new Map();
 for(const p of ps){
   if(!nations.has(Number(p.owner)))continue;
   if(!owned.has(Number(p.owner)))owned.set(Number(p.owner),[]);
   owned.get(Number(p.owner)).push(p);
 }
 const centers=new Map();
 for(const [n,list] of owned){
   const cap=(options.cities||[]).find(c=>c.capital&&ps[c.province]&&Number(ps[c.province].owner)===n);
   const best=cap?ps[cap.province]:list.reduce((a,b)=>(Number(b.pop)||0)>(Number(a.pop)||0)?b:a,list[0]);
   centers.set(n,best.id);
 }
 const nearest=(n,target)=>{
   const list=owned.get(Number(n))||[];
   let best=null,dist=Infinity;
   for(const p of list){
     const q=(p.cx-target.cx)**2+(p.cy-target.cy)**2;
     if(q<dist){dist=q;best=p.id;}
   }
   return best;
 };
 const trait=Number.isInteger(options.trait)&&options.trait>=0&&options.trait<9?options.trait:0;
 const treaties=peace?(state.treaties||[]):[];
 const protectors=treaties.filter(t=>t.kind==="protectorate"&&t.active);
 const swaps=treaties.filter(t=>t.kind==="swap").slice(-6);
 const pressures=peace?(state.pressures||[]):[];
 const used=new Set();

 for(const lp of layers.provinces||[]){
   const id=lp.id,p=ps[id];
   if(!p||id<0||id>=512)continue;
   const owner=Number(lp.owner);
   if(!nations.has(owner))continue;
   const info={id,owner,influences:[],transfers:byProvince.get(id)||[],vote:null,cooldown:null,protectors:[],swaps:[],trade:[],pressures:[],debt:null,trait:null,reasons:[],buyable:[]};
   d.info.set(id,info);
   let color=null;
   if(name==="p30_cultural_pull"){
     info.influences=peace?(lp.influences||[]).filter(i=>finite(i.value)).slice().sort((a,b)=>b.value-a.value||a.nation-b.nation):[];
     info.reasons=peace&&Array.isArray(lp.reasons)?lp.reasons.filter(r=>r&&typeof r.code==="string").slice(0,3):[];
     const top=info.influences[0];
     if(top&&top.value>0){
       color=mix30(PHASE30_NEUTRAL,rgb30(nationColor30(top.nation)),.2+.8*clamp(top.value));
       used.add(top.nation);
       const from=nearest(top.nation,p);
       if(from!==null)d.links.push({kind:"influence",from,to:id,nation:top.nation,value:top.value,color:nationColor30(top.nation)});
     }
   }else if(name==="p30_transfers"&&peace){
     info.vote=lp.vote||null;
     info.cooldown=lp.locked_until>tick?lp.locked_until:null;
     const last=info.transfers.at(-1);
     if(last)color=rgb30(transferColor(last.code));
     if(info.cooldown!==null){d.hatch[id]=true;if(!color)color=mix30(PHASE30_NEUTRAL,rgb30("#999999"),.45);}
     if(info.vote)color=rgb30(PHASE30_TRANSFER_COLORS.vote);
     if(info.vote||last){
       const code=info.vote?"vote":last.code;
       d.markers.push({id,kind:code,symbol:info.vote?"?":TRANSFER_SYMBOLS[code],color:info.vote?PHASE30_TRANSFER_COLORS.vote:transferColor(code),priority:info.vote?3:2});
     }
   }else if(name==="p30_economic_pressure"){
     const sn=(snapshot.nations||[]).find((n,i)=>Number(n.id??i)===owner);
     info.trade=peace?(layers.trade_dependency||[]).filter(t=>t.importer===owner).slice().sort((a,b)=>b.value-a.value):[];
     info.debt=sn&&finite(sn.debt)?sn.debt:null;
     info.pressures=pressures.filter(t=>t.target===owner||t.buyer===owner);
     info.buyable=peace&&Array.isArray(lp.buyable)?lp.buyable.filter(b=>b&&Number.isInteger(b.buyer)&&nations.has(b.buyer)):[];
     if(info.buyable.length){
       d.markers.push({id,kind:"buyable",symbol:"¤",color:"#F0E442",priority:4});
       if(!color)color=mix30(PHASE30_NEUTRAL,rgb30("#F0E442"),.35);
     }
     if(peace){
       if(options.economic==="debt"){
         const debt=info.debt||0,gdp=Number(sn?.gdp)||0;
         color=debt>0?mix30(rgb30("#E69F00"),rgb30("#8E3B75"),clamp(debt/Math.max(1,debt+Math.max(0,gdp)*tpy))):PHASE30_NEUTRAL;
       }else if(info.trade.length){
         color=sequential30(clamp(info.trade[0].value));
       }
     }
   }else if(name==="p30_treaties"){
     if(options.view==="traits"){
       const n=nations.get(owner);
       info.trait=state.traits_enabled?n.traits[trait]:50;
       color=divergent30(info.trait/100);
     }else if(peace){
       info.protectors=protectors.filter(t=>t.first===owner||t.second===owner);
       info.swaps=swaps.filter(t=>t.first_province===id||t.second_province===id);
       const protectedBy=protectors.find(t=>t.first===owner);
       if(protectedBy){color=rgb30(nationColor30(protectedBy.second));used.add(protectedBy.second);}
       else if(info.protectors.length)color=mix30(PHASE30_NEUTRAL,rgb30(nationColor30(owner)),.45);
       if(info.swaps.length){
         color=rgb30(PHASE30_TRANSFER_COLORS.p30_swap);
         d.markers.push({id,kind:"p30_swap",symbol:"⇄",color:PHASE30_TRANSFER_COLORS.p30_swap,priority:2});
       }
     }
   }
   if(color){d.populated[id]=true;d.colors[id]=color;}
 }
 if(name==="p30_treaties"&&options.view!=="traits"&&peace){
   for(const t of protectors){
     const from=centers.get(t.second),to=centers.get(t.first);
     if(to!==undefined)d.markers.push({id:to,kind:"protectorate",symbol:"⛨",color:nationColor30(t.second),priority:3});
     if(from!==undefined&&to!==undefined)d.links.push({kind:"protectorate",from,to,nation:t.second,value:1,color:nationColor30(t.second)});
   }
   for(const t of swaps)d.links.push({kind:"swap",from:t.first_province,to:t.second_province,nation:t.first,value:.9,color:PHASE30_TRANSFER_COLORS.p30_swap});
 }
 if(name==="p30_treaties"&&options.view==="traits"){
   for(const [n,id] of centers){
     const info=d.info.get(id);
     if(info)d.markers.push({id,kind:"trait",symbol:String(info.trait),color:"#f5e5c3",priority:3});
   }
 }
 if(name==="p30_economic_pressure"&&peace){
   for(const [n,id] of centers){
     const info=d.info.get(id);
     if(info&&info.debt>0)d.markers.push({id,kind:"debt",symbol:"!",color:"#E69F00",priority:2});
   }
   for(const t of pressures){
     const from=centers.get(t.buyer),to=centers.get(t.target);
     if(from!==undefined&&to!==undefined)d.links.push({kind:"pressure",from,to,nation:t.buyer,value:.8,color:"#D55E00"});
   }
 }
 d.links.sort((a,b)=>b.value-a.value||a.to-b.to||a.from-b.from);
 d.nations=[...used].sort((a,b)=>a-b);
 return d;
}

export function p30Tooltip(d,input,id,lang,names={}){
 const info=d?.info.get(id);
 if(!info||!input)return "";
 const T=(k,v)=>tm(lang,k,v);
 const clean=v=>lang==="en"?String(v??""):swiss(v);
 const nation=n=>clean(names.nation?.(n)??T("nation",{n:Number(n)+1}));
 const province=p=>clean(names.province?.(p)??T("provinceId",{id:p}));
 const num=(v,digits=2)=>formatNumber(v,lang,digits);
 const lines=[province(id),T("owner")+": "+nation(info.owner)];
 const event=e=>{
   const f=formatP30Event({code:e.code,p:e.provinces?.length?province(e.provinces[0]):"—",q:e.provinces?.length>1?province(e.provinces[1]):"—",
     fromName:nation(e.from),toName:nation(e.to),amount:e.amount,reasons:e.reasons},lang);
   lines.push(T("tick",{tick:e.tick})+": "+f.title+(f.body?" "+f.body:""));
 };
 if(d.name==="p30_cultural_pull"){
   if(!info.influences.length)lines.push(T("noInfluence"));
   for(const i of info.influences.slice(0,4))lines.push(T("influence",{nation:nation(i.nation)})+": "+num(i.value,3)+(i.defection_years?" · "+T("years")+": "+num(i.defection_years,0):""));
   if(info.influences.length&&info.reasons?.length)lines.push(T("reasons")+": "+info.reasons.map(r=>T(r.code)+(finite(r.value)?" ("+num(r.value,2)+")":"")).join(", "));
 }else if(d.name==="p30_transfers"){
   if(info.vote)lines.push(T("voteTip",{from:nation(info.vote.from),to:nation(info.vote.to),tick:info.vote.due_tick}));
   if(info.cooldown!==null)lines.push(T("cooldownTip",{tick:info.cooldown}));
   for(const e of info.transfers.slice(-3).reverse())event(e);
 }else if(d.name==="p30_economic_pressure"){
   for(const t of info.trade.slice(0,4))lines.push(T("trade")+" · "+nation(t.exporter)+": "+num(t.value,3));
   lines.push(T("debtValue")+": "+num(info.debt,1));
   for(const t of info.pressures)lines.push(T("pressureTip",{a:nation(t.target),b:nation(t.buyer),tick:t.end_tick}));
   for(const b of info.buyable||[])lines.push("¤ "+T("buyableTip",{nation:nation(b.buyer),price:num(b.price,1)})+" · "+T(b.voluntary?"voluntary":b.debt_assumption?"debtAssumption":"cashOnly"));
 }else if(d.name==="p30_treaties"){
   if(info.trait!==null){
     const k=names.trait??0;
     lines.push(t30(lang,"t"+k)+": "+num(info.trait,0)+" / 100");
     if(!input.state.traits_enabled)lines.push(T("traitsDisabled"));
   }else{
     for(const t of info.protectors)lines.push(T("protectorateTip",{a:nation(t.first),b:nation(t.second),start:t.start_tick,end:t.expiry_tick}));
     for(const t of info.swaps){
       const e=(input.events||[]).slice().reverse().find(e=>e.code==="p30_swap"&&e.provinces?.includes(t.first_province)&&e.provinces?.includes(t.second_province));
       if(e)event(e);else lines.push(T("p30_swap")+": "+province(t.first_province)+" ⇄ "+province(t.second_province));
     }
   }
 }
 if(lines.length===2)lines.push(T("none"));
 return lines.join("\n");
}

const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const hex=c=>"#"+c.map(v=>Math.round(clamp(v)*255).toString(16).padStart(2,"0")).join("");

export function attachPhase30Overlays(ui){
 const doc=document,win=window,v=ui?.viewport;
 if(!v)return null;
 const stage=doc.querySelector(".viewport-wrap")||doc.body;
 const canvas=v.canvas||doc.getElementById("mapCanvas");
 const make=(tag,id,parent)=>{const e=doc.createElement(tag);e.id=id;parent.append(e);return e;};
 const launcher=make("button","p30MapOpen",stage);
 launcher.type="button";launcher.className="btn";launcher.setAttribute("aria-haspopup","dialog");launcher.setAttribute("aria-controls","p30MapChooser");launcher.setAttribute("aria-expanded","false");
 const chooser=make("div","p30MapChooser",doc.body);chooser.hidden=true;chooser.setAttribute("role","dialog");chooser.setAttribute("aria-labelledby","p30MapChooserTitle");
 const box=make("aside","p30MapLegend",stage);box.hidden=true;
 const tip=make("div","p30MapTip",doc.body);tip.hidden=true;tip.setAttribute("role","tooltip");
 const svg=doc.createElementNS(["http:","","www.w3.org","2000","svg"].join("/"),"svg");
 svg.id="p30MapSymbols";svg.setAttribute("aria-hidden","true");
 stage.insertBefore(svg,canvas?.nextSibling||stage.firstChild);

 const mobile=()=>win.innerWidth<=760;
 let lang=p30Lang(ui);
 const T=(k,vars)=>tm(lang,k,vars);
 const options={trait:0,view:"treaties",economic:"trade"};
 let collapsed=mobile(),wasMobile=mobile();
 let input=null,data=null,cacheKey="",lastUi="",lastDraw="",lastOverlay=null,hovered=-1,pinned=-1;
 let raf=0,destroyed=false,reads=0,lastEngine=null,lastSim=null,unsubscribe=null,eventDirty=true,lastRevision=null;
 let lastSnapshot=null;

 const active=()=>PHASE30_LAYERS.includes(v.overlay)?v.overlay:null;
 const tpy=()=>Math.max(1,Number(ui.sim?.params?.["simulation.ticks_per_year"])||4);
 function names(){
   const s=ui.sim?.snapshot;
   return {
     nation:n=>{
       if(typeof ui.nationName==="function"){try{const x=ui.nationName(n);if(x)return x;}catch{}}
       return s?.nations?.[n]?.name||T("nation",{n:Number(n)+1});
     },
     province:id=>{
       const p=s?.provinces?.[id],wp=v.world?.provinces?.[id];
       const name=p?.name||wp?.name;
       return name?name+" (#"+id+")":T("provinceId",{id});
     },
     trait:options.trait
   };
 }
 const tooltip=id=>p30Tooltip(data,input,id,lang,names());

 // Canvas2D fallback: paint the same colours as the WebGL2 texture.
 let raster=null;
 if(typeof v._rebuildRaster2D==="function"){
   const original=v._rebuildRaster2D;
   raster=function(...args){
     const name=this.overlay;
     if(!PHASE30_LAYERS.includes(name))return original.apply(this,args);
     let result;
     this.overlay="terrain";
     try{result=original.apply(this,args);}finally{this.overlay=name;}
     const s=this.snapshot;
     if(!s||!this.imgData)return result;
     const pixels=this.imgData.data,d=data?.name===name?data:null;
     const colors=Array.from({length:512},(_,pid)=>phase30RGB(d,pid).map(c=>c*255));
     for(let idx=0;idx<s.mapW*s.mapH;idx++){
       const pid=s.provinceIdMap[idx];
       if(pid===0xFFFF||pid>=s.provinces.length||pid>=512)continue;
       let shade=s.borderMask?.[idx]>0?.58:1;
       if(d?.hatch[pid]&&((idx%s.mapW+Math.floor(idx/s.mapW))%4)<2)shade*=.55;
       for(let k=0;k<3;k++)pixels[idx*4+k]=Math.round(colors[pid][k]*shade);
     }
     this.offCtx.putImageData(this.imgData,0,0);
     return result;
   };
   v._rebuildRaster2D=raster;
 }

 function visible(e){
   if(!e||e.hidden)return null;
   const cs=win.getComputedStyle(e);
   if(cs.display==="none"||cs.visibility==="hidden")return null;
   const r=e.getBoundingClientRect();
   return r.width>0&&r.height>0?r:null;
 }
 function placeControls(){
   const area=visible(stage);
   if(!area)return;
   const play=doc.getElementById("p30PlayOpen");
   let bottom=mobile()?8:12;
   // Keep the controls above every bottom status bar, including wrapped bars.
   for(const sel of [".viewport-wrap .vp-overlay.bottom-left",".viewport-wrap .vp-overlay.bottom-right"]){
     const r=visible(doc.querySelector(sel));
     if(r)bottom=Math.max(bottom,Math.ceil(area.bottom-r.top+8));
   }
   if(!mobile()){
     if(play)play.style.bottom=bottom+"px";
     launcher.style.bottom=bottom+"px";
   }else{
     if(play)play.style.bottom=bottom+"px";
     const playW=visible(play)?.width||0,mapW=visible(launcher)?.width||0;
     const row=playW+mapW+24<=area.width;
     launcher.style.bottom=(row?bottom:bottom+50)+"px";
   }
   const pw=visible(play)?.width||0;
   if(!mobile()){
     // The minimap occupies the lower right of the desktop map.
     if(play){play.style.left="12px";play.style.right="auto";}
     launcher.style.left=(12+(pw?pw+8:0))+"px";launcher.style.right="auto";
   }else{
     if(play){play.style.removeProperty("left");play.style.removeProperty("right");}
     launcher.style.removeProperty("left");
     const playW=visible(play)?.width||0,mapW=visible(launcher)?.width||0;
     launcher.style.right=(playW+mapW+24<=area.width?16+playW:8)+"px";
   }
   stage.style.setProperty("--p30-controls-bottom",bottom+"px");
   if(!box.hidden){
     const top=visible(doc.getElementById("vpTopHud"));
     let y=top?Math.max(8,top.bottom-area.top+8):8;
     const gfx=visible(doc.getElementById("gfxDock"));
     if(mobile()&&gfx)y=Math.max(y,gfx.bottom-area.top+8);
     box.style.top=Math.round(y)+"px";
     const controlTop=Math.min(...[visible(play),visible(launcher)].filter(Boolean).map(r=>r.top),area.bottom);
     box.style.maxHeight=Math.max(80,Math.round(controlTop-area.top-y-10))+"px";
   }
 }

 function optionList(values,current){
   return values.map(([value,label])=>'<option value="'+esc(value)+'"'+(String(value)===String(current)?" selected":"")+'>'+esc(label)+'</option>').join("");
 }
 function renderChooser(){
   const supported=supportsP30(ui.sim);
  setPhase30PickerAvailable(supported);
   chooser.setAttribute("aria-label",T("menuAria"));
   chooser.innerHTML='<div class="p30m-head"><strong id="p30MapChooserTitle">'+esc(T("menu"))+'</strong><button type="button" data-p30m="close-chooser" aria-label="'+esc(tp(lang,"close"))+'" title="'+esc(tp(lang,"close"))+'">×</button></div>'+
    (supported?'<div class="p30m-choices">'+PHASE30_LAYERS.map(n=>{
      const id=PHASE30_OVERLAY_IDS[n];
      return '<button type="button" data-p30m-layer="'+n+'" aria-pressed="'+(v.overlay===n)+'" title="'+esc(T("d"+id))+'"><span>'+esc(T("l"+id))+'</span><small>'+esc(T("d"+id))+'</small></button>';
    }).join("")+'<button type="button" data-p30m-layer="politics" aria-pressed="'+(v.overlay==="politics")+'"><span>'+esc(T("off"))+'</span></button></div>':
    '<p>'+esc(p30UnavailableMessage(lang))+'</p>');
 }
 function renderLegend(){
   const name=active();
   if(!name){box.hidden=true;lastUi="";return;}
   box.hidden=false;
   const id=PHASE30_OVERLAY_IDS[name],nm=names();
   const row=(color,symbol,label)=>'<li><i style="background:'+esc(color)+'" aria-hidden="true">'+esc(symbol)+'</i><span>'+esc(label)+'</span></li>';
   let html='<div class="p30m-head"><button type="button" id="p30LegendToggle" data-p30m="collapse" aria-expanded="'+(!collapsed)+'" aria-controls="p30LegendBody" title="'+esc(T(collapsed?"expand":"collapse"))+'" aria-label="'+esc(T(collapsed?"expand":"collapse")+": "+T("l"+id))+'"><span aria-hidden="true">'+(collapsed?"▸":"▾")+'</span> '+esc(T("l"+id))+'</button>'+
     '<button type="button" data-p30m="close" aria-label="'+esc(T("close"))+'" title="'+esc(T("close"))+'">×</button></div>';
   html+='<div id="p30LegendBody"'+(collapsed?" hidden":"")+'>';
   html+='<label class="p30m-field"><span>'+esc(T("layer"))+'</span><select id="p30LegendLayer">'+optionList(PHASE30_LAYERS.map(n=>[n,T("l"+PHASE30_OVERLAY_IDS[n])]),name)+'</select></label>';
   html+='<p>'+esc(T("d"+id))+'</p>';
   if(name==="p30_treaties"){
     html+='<label class="p30m-field"><span>'+esc(T("view"))+'</span><select id="p30LegendView">'+optionList([["treaties",T("treaties")],["traits",T("traits")]],options.view)+'</select></label>';
     if(options.view==="traits")html+='<label class="p30m-field"><span>'+esc(T("trait"))+'</span><select id="p30LegendTrait">'+optionList(Array.from({length:9},(_,i)=>[i,t30(lang,"t"+i)]),options.trait)+'</select></label>';
   }
   if(name==="p30_economic_pressure")html+='<label class="p30m-field"><span>'+esc(T("view"))+'</span><select id="p30LegendEconomic">'+optionList([["trade",T("trade")],["debt",T("debt")]],options.economic)+'</select></label>';
   if(!input)html+='<p class="p30m-warn">'+esc(supportsP30(ui.sim)?T("error"):p30UnavailableMessage(lang))+'</p>';
   else{
     const traitView=name==="p30_treaties"&&options.view==="traits";
     if(!traitView&&!input.state.peaceful_competition_enabled)html+='<p class="p30m-warn">'+esc(T("disabled"))+'</p>';
     let rows="";
     if(name==="p30_cultural_pull"){
       for(const n of data.nations)rows+=row(nationColor30(n),nationSymbol30(n),(n+1)+". "+(lang==="en"?nm.nation(n):swiss(nm.nation(n))));
     }else if(name==="p30_transfers"){
       rows+=row(PHASE30_TRANSFER_COLORS.vote,"?",T("vote"));
       rows+='<li><i class="p30m-hatch" aria-hidden="true"></i><span>'+esc(T("cooldown"))+'</span></li>';
       for(const code of TRANSFER_CODES)rows+=row(transferColor(code),TRANSFER_SYMBOLS[code],T(code));
     }else if(name==="p30_economic_pressure"){
       if(options.economic==="debt"){
         html+='<div class="p30m-ramp" style="background:linear-gradient(90deg,#E69F00,#8E3B75)"></div><div class="p30m-scale"><span>'+esc(T("debt")+": "+T("low"))+'</span><span>'+esc(T("high"))+'</span></div>';
       }else html+='<div class="p30m-ramp" style="background:linear-gradient(90deg,#253858,#009E73,#F0E442)"></div><div class="p30m-scale"><span>'+esc(T("maxTrade")+": 0")+'</span><span>1</span></div>';
       rows+=row("#E69F00","!",T("indebted"))+row("#D55E00","→",T("pressure"))+row("#F0E442","¤",T("buyable"));
       const nb=[...data.info.values()].filter(i=>i.buyable?.length).length;
       rows+='<li data-buyable-count="'+nb+'"><span>'+esc(T("buyable")+": "+nb)+'</span></li>';
     }else if(traitView){
       html+='<div class="p30m-ramp" style="background:linear-gradient(90deg,#D55E00,#E8E4D8,#0072B2)"></div><div class="p30m-scale"><span>− 0</span><span>'+esc(T("neutral"))+'</span><span>+ 100</span></div>';
       if(!input.state.traits_enabled)html+='<p class="p30m-warn">'+esc(T("traitsDisabled"))+'</p>';
     }else{
       rows+=row(PHASE30_TRANSFER_COLORS.p30_swap,"⇄",T("p30_swap"));
       const ps=(input.state.treaties||[]).filter(t=>t.kind==="protectorate"&&t.active);
       for(const t of ps)rows+=row(nationColor30(t.second),"⛨",T("protectorateTip",{a:nm.nation(t.first),b:nm.nation(t.second),start:t.start_tick,end:t.expiry_tick}));
       if(!ps.length)rows+=row("#999999","⛨",T("protectorate"));
     }
     rows+=row(hex(PHASE30_NEUTRAL),"",T("noData"));
     html+='<ul class="p30m-list">'+rows+'</ul>';
     if(name==="p30_economic_pressure")html+='<p>'+esc(T("economicNote"))+'</p>';
     html+='<label class="p30m-field"><span>'+esc(T("details"))+'</span><select id="p30LegendProvince">'+optionList([[-1,T("chooseProvince")],...[...data.info.keys()].map(p=>[p,lang==="en"?nm.province(p):swiss(nm.province(p))])],pinned)+'</select></label>';
     html+='<p>'+esc(T("hint"))+'</p>';
   }
   html+='</div>';
   box.setAttribute("aria-label",T("legend")+": "+T("l"+id));
   if(html!==lastUi){
     const focused=box.contains(doc.activeElement)?doc.activeElement:null;
     const focusId=focused?.id,focusAction=focused?.getAttribute("data-p30m");
     box.innerHTML=html;lastUi=html;
     if(focusId)doc.getElementById(focusId)?.focus({preventScroll:true});
     else if(focusAction)box.querySelector('[data-p30m="'+focusAction+'"]')?.focus({preventScroll:true});
   }
   box.classList.toggle("p30m-collapsed",collapsed);
 }

 function project(id){
   if(!canvas)return null;
   const r=canvas.getBoundingClientRect(),e=v.engine;
   if(e){
     const a=e._provAnchor?.(id);
     if(!a)return null;
     const p=e.project(a.x,Math.max(0,Number(e.heightAt?.(a.x,a.z))||0)+1.5,a.z);
     return p?[p[0]*r.width/(e.cssW||r.width),p[1]*r.height/(e.cssH||r.height)]:null;
   }
   const p=ui.sim?.snapshot?.provinces?.[id];
   if(!p||!v.cam)return null;
   return [(p.cx-v.cam.x)*v.cam.zoom+r.width/2,(p.cy-v.cam.y)*v.cam.zoom+r.height/2];
 }
 function draw(force=false){
   const name=active();
   if(!name||!data||!canvas){
     if(svg.style.display!=="none"){svg.style.display="none";svg.replaceChildren();}
     lastDraw="";return;
   }
   const r=canvas.getBoundingClientRect(),sr=stage.getBoundingClientRect(),m=mobile();
   const inside=p=>p&&p[0]>=-20&&p[1]>=-20&&p[0]<=r.width+20&&p[1]<=r.height+20;
   const focus=hovered>=0?hovered:pinned;
   let links=data.links;
   if(name==="p30_cultural_pull"){
     const focused=links.filter(l=>l.to===focus);
     links=[...focused,...links.filter(l=>l.to!==focus)].slice(0,m?8:20);
   }
   const markers=[...data.markers];
   if(name==="p30_cultural_pull"){
     for(const l of links){
       const info=data.info.get(l.to),top=info?.influences[0];
       if(top)markers.push({id:l.to,kind:"influence",symbol:nationSymbol30(top.nation),color:nationColor30(top.nation),priority:1});
     }
   }
   markers.sort((a,b)=>(b.id===focus)-(a.id===focus)||b.priority-a.priority||a.id-b.id);
   const n=x=>Number(x).toFixed(1);
   let html="";
   for(const l of links){
     const a=project(l.from),b=project(l.to);
     if(!a||!b||(!inside(a)&&!inside(b)))continue;
     const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
     if(len<1)continue;
     const ux=dx/len,uy=dy/len,h=Math.min(9,len*.4);
     const path="M"+n(a[0])+","+n(a[1])+" L"+n(b[0])+","+n(b[1]);
     html+='<g data-kind="'+l.kind+'" data-from="'+l.from+'" data-to="'+l.to+'"><path d="'+path+'" fill="none" stroke="#101820" stroke-width="4.5" opacity=".75"/>'+
       '<path d="'+path+'" fill="none" stroke="'+l.color+'" stroke-width="2.3"'+(l.kind==="protectorate"||l.kind==="pressure"?' stroke-dasharray="7 4"':"")+'/>';
     if(l.kind!=="protectorate"){
       const tri=[[b[0],b[1]],[b[0]-ux*h-uy*h*.55,b[1]-uy*h+ux*h*.55],[b[0]-ux*h+uy*h*.55,b[1]-uy*h-ux*h*.55]].map(p=>n(p[0])+","+n(p[1])).join(" ");
       html+='<polygon points="'+tri+'" fill="'+l.color+'" stroke="#101820" stroke-width="1"/>';
     }
     html+='</g>';
   }
   const placed=[],limit=m?14:40;
   for(const mk of markers){
     if(placed.length>=limit)break;
     const p=project(mk.id);
     if(!p||p[0]<8||p[1]<8||p[0]>r.width-8||p[1]>r.height-8)continue;
     if(placed.some(q=>Math.abs(q[0]-p[0])<20&&Math.abs(q[1]-p[1])<18))continue;
     placed.push(p);
     const w=Math.max(18,String(mk.symbol).length*7+8);
     html+='<g data-province="'+mk.id+'" data-kind="'+mk.kind+'"><rect x="'+n(p[0]-w/2)+'" y="'+n(p[1]-9)+'" width="'+w+'" height="18" rx="4" fill="rgba(12,20,30,.88)" stroke="'+mk.color+'" stroke-width="1.5"/>'+
       '<text x="'+n(p[0])+'" y="'+n(p[1]+4)+'" text-anchor="middle" fill="'+mk.color+'" font-size="11" font-weight="700" font-family="system-ui,sans-serif">'+esc(mk.symbol)+'</text></g>';
   }
   const key=[r.left-sr.left,r.top-sr.top,r.width,r.height,html].join("|");
   if(!force&&key===lastDraw)return;
   lastDraw=key;
   Object.assign(svg.style,{display:"block",left:(r.left-sr.left)+"px",top:(r.top-sr.top)+"px",width:r.width+"px",height:r.height+"px"});
   svg.setAttribute("viewBox","0 0 "+Math.max(1,r.width)+" "+Math.max(1,r.height));
   svg.innerHTML=html;
 }

 function showTip(id,point=null){
   if(!active()||id<0){tip.hidden=true;return;}
   const text=tooltip(id);
   if(!text){tip.hidden=true;return;}
   tip.dataset.province=String(id);
   const body=doc.createElement("div");body.textContent=text;
   tip.replaceChildren(body);
   if(pinned===id){
     const b=doc.createElement("button");b.type="button";b.textContent="×";b.setAttribute("aria-label",T("closeDetails"));b.title=T("closeDetails");
     b.addEventListener("click",()=>{pinned=-1;hovered=-1;tip.hidden=true;renderLegend();});
     tip.append(b);
   }
   tip.classList.toggle("p30m-pinned",pinned===id);
   tip.hidden=false;
   const r=canvas.getBoundingClientRect();
   let p=point;
   if(!p){const q=project(id);p=q?[r.left+q[0],r.top+q[1]]:[r.left+10,r.top+10];}
   const tr=tip.getBoundingClientRect();
   let x=p[0]+14,y=p[1]+14;
   if(mobile()){
     x=(win.innerWidth-tr.width)/2;
     const top=visible(launcher)?.top??win.innerHeight-60;
     y=top-tr.height-8;
   }else{
     if(x+tr.width>win.innerWidth-8)x=p[0]-tr.width-14;
     if(y+tr.height>win.innerHeight-8)y=p[1]-tr.height-14;
   }
   tip.style.left=Math.round(Math.max(8,Math.min(win.innerWidth-tr.width-8,x)))+"px";
   tip.style.top=Math.round(Math.max(8,Math.min(win.innerHeight-tr.height-8,y)))+"px";
 }

 function disableOthers(){
   for(const other of [ui.phase26?.map,ui.phase27?.map,ui.phase28?.map,win.__phase26?.map,win.__phase27?.map,win.__phase28?.map]){
     try{if(other?.state?.arrows&&typeof other.setArrows==="function")other.setArrows(false,false);}catch{}
   }
   if(v.engine?.showMigrationFlows)v.setShowMigrationFlows?.(false);
 }

 function bindSim(){
   const sim=ui.sim;
   if(sim===lastSim)return;
   setPhase30PickerAvailable(supportsP30(sim));
   unsubscribe?.();unsubscribe=null;lastSim=sim;
   if(sim?.onChange)unsubscribe=sim.onChange(()=>{eventDirty=true;});
   eventDirty=true;
 }

 function sync(force=false){
   if(destroyed)return;
   bindSim();
   const sim=ui.sim,nextLang=p30Lang(ui);
   const langChanged=nextLang!==lang;lang=nextLang;
   if(mobile()!==wasMobile){wasMobile=mobile();collapsed=wasMobile;}
   if(launcher.textContent!==T("menu"))launcher.textContent=T("menu");launcher.title=T("menuAria");launcher.setAttribute("aria-label",T("menuAria"));
   let name=active();
   if(name&&!supportsP30(sim)){
     v.setOverlay("politics");name=null;
   }
   const changed=name!==lastOverlay;
   if(changed){
     lastOverlay=name;hovered=-1;pinned=-1;tip.hidden=true;
     if(name)disableOthers();
   }
   if(!name){
     input=null;data=null;cacheKey="";
     box.hidden=true;tip.hidden=true;lastUi="";draw();placeControls();
     if(!chooser.hidden&&langChanged)renderChooser();
     return;
   }
   const tick=Number(sim.snapshot?.tick)||0;
   const world=[sim.worldRevision,sim.handle].join(":");
   const year=Math.floor(tick/tpy());
   const worldChanged=world!==lastRevision;
   let refresh=force||changed||worldChanged||!input;
   // Read the simulation at a new simulated year, after an event, or after loading.
   if(refresh||eventDirty||!cacheKey.startsWith(world+"|"+year+"|")){
     const fresh=readP30Map(sim);
     eventDirty=false;
     const key=[world,year,fresh?.events.length??-1,fresh?.events.at(-1)?.seq??-1,fresh?.state.journal.length??-1,
       fresh?.state.traits_enabled,fresh?.state.peaceful_competition_enabled].join("|");
     if(refresh||key!==cacheKey||!fresh){
       input=fresh;cacheKey=key;refresh=true;
     }
   }
   lastRevision=world;
   if(refresh){
     reads++;
     data=buildP30Layer(name,input,sim.snapshot,{...options,ticksPerYear:tpy(),cities:v.world?.cities||[]});
   }
   if(refresh||v.engine!==lastEngine){
     lastEngine=v.engine;
     v.engine?.setPhase30OverlayData?.(name,data);
     if(!v.engine){v._dirtyRaster=true;v.render?.();}
   }
   lastSnapshot=sim.snapshot;
   renderLegend();placeControls();draw(refresh);
   if(!tip.hidden&&(refresh||langChanged))showTip(hovered>=0?hovered:pinned);
   if(!chooser.hidden&&(langChanged||changed))renderChooser();
   if(!raf)raf=win.requestAnimationFrame(loop);
 }
 function loop(){
   raf=0;
   if(destroyed||!active())return;
   draw();
   raf=win.requestAnimationFrame(loop);
 }
 function closeChooser(restore=false){
   chooser.hidden=true;launcher.setAttribute("aria-expanded","false");
   if(restore)launcher.focus({preventScroll:true});
 }
 function show(value){
   const name=normalizeP30Layer(value);
   if(!name)return false;
   if(!supportsP30(ui.sim)){ui.showToast?.(p30UnavailableMessage(lang));return false;}
   ui.setOverlay(name);sync(true);
   return v.overlay===name;
 }
 function setOptions(next={}){
   if(Number.isInteger(next.trait)&&next.trait>=0&&next.trait<9)options.trait=next.trait;
   if(["treaties","traits"].includes(next.view))options.view=next.view;
   if(["trade","debt"].includes(next.economic))options.economic=next.economic;
   sync(true);
 }

 const originalSet=v.setOverlay;
 const wrapper=function(id,...rest){
   const name=normalizeP30Layer(id);
   if(name&&!supportsP30(ui.sim)){ui.showToast?.(p30UnavailableMessage(p30Lang(ui)));return;}
   const result=originalSet.call(this,name||id,...rest);
   if(name||lastOverlay)sync(false);
   return result;
 };
 v.setOverlay=wrapper;

 launcher.addEventListener("click",()=>{
   if(!chooser.hidden){closeChooser(true);return;}
   lang=p30Lang(ui);renderChooser();chooser.hidden=false;launcher.setAttribute("aria-expanded","true");
   (chooser.querySelector("[data-p30m-layer]")||chooser.querySelector("button"))?.focus({preventScroll:true});
 });
 chooser.addEventListener("click",e=>{
   const b=e.target.closest("button");if(!b)return;
   if(b.dataset.p30m==="close-chooser"){closeChooser(true);return;}
   const layer=b.dataset.p30mLayer;
   if(layer){
     closeChooser(false);
     if(layer==="politics"){ui.setOverlay("politics");sync();}
     else show(layer);
     (box.hidden?launcher:doc.getElementById("p30LegendToggle"))?.focus({preventScroll:true});
   }
 });
 doc.addEventListener("pointerdown",e=>{if(!chooser.hidden&&!chooser.contains(e.target)&&!launcher.contains(e.target))closeChooser();});
 doc.addEventListener("keydown",e=>{
   if(e.key!=="Escape")return;
   if(!chooser.hidden){e.stopPropagation();closeChooser(true);}
   else if(!tip.hidden){tip.hidden=true;pinned=-1;hovered=-1;renderLegend();}
 });
 box.addEventListener("click",e=>{
   const b=e.target.closest("[data-p30m]");if(!b)return;
   if(b.dataset.p30m==="collapse"){collapsed=!collapsed;renderLegend();placeControls();}
   if(b.dataset.p30m==="close"){ui.setOverlay("politics");sync();launcher.focus({preventScroll:true});}
 });
 box.addEventListener("change",e=>{
   const t=e.target;
   if(t.id==="p30LegendLayer")show(t.value);
   else if(t.id==="p30LegendView")setOptions({view:t.value});
   else if(t.id==="p30LegendTrait")setOptions({trait:Number(t.value)});
   else if(t.id==="p30LegendEconomic")setOptions({economic:t.value});
   else if(t.id==="p30LegendProvince"){
     pinned=Number(t.value);hovered=-1;
     if(pinned>=0)showTip(pinned);else tip.hidden=true;
     renderLegend();draw(true);
   }
 });
 function pick(e){
   if(!canvas)return -1;
   const r=canvas.getBoundingClientRect();
   let x=e.clientX-r.left,y=e.clientY-r.top;
   if(v.engine){x*=(v.engine.cssW||r.width)/r.width;y*=(v.engine.cssH||r.height)/r.height;}
   const hit=v.pickScreen(x,y);
   const id=hit?.province;
   return Number.isInteger(id)&&id>=0?id:-1;
 }
 let down=null,lastMove=0;
 if(canvas){
   canvas.addEventListener("pointermove",e=>{
     if(!active()||e.pointerType==="touch")return;
     const now=performance.now();if(now-lastMove<80)return;lastMove=now;
     const id=pick(e);hovered=id;
     if(id>=0)showTip(id,[e.clientX,e.clientY]);
     else if(pinned>=0)showTip(pinned);
     else tip.hidden=true;
   });
   canvas.addEventListener("pointerleave",()=>{hovered=-1;if(pinned>=0)showTip(pinned);else tip.hidden=true;});
   canvas.addEventListener("pointerdown",e=>{down={x:e.clientX,y:e.clientY};});
   canvas.addEventListener("pointerup",e=>{
     if(!active()||!down)return;
     const moved=Math.hypot(e.clientX-down.x,e.clientY-down.y);down=null;
     if(moved>8)return;
     pinned=pick(e);hovered=-1;
     if(pinned>=0)showTip(pinned,[e.clientX,e.clientY]);else tip.hidden=true;
     renderLegend();
   });
 }
 win.addEventListener("resize",()=>{sync();placeControls();draw(true);});
 const timer=win.setInterval(()=>{
   try{sync();}catch(err){console.error(err);}
 },500);
 sync(true);
 return {
   show,sync,setOptions,tooltip,
   get data(){return data;},get input(){return input;},get reads(){return reads;},get options(){return {...options};},
   project,
   destroy(){
     destroyed=true;win.clearInterval(timer);if(raf)win.cancelAnimationFrame(raf);unsubscribe?.();
     if(v.setOverlay===wrapper)v.setOverlay=originalSet;
     launcher.remove();chooser.remove();box.remove();tip.remove();svg.remove();
   }
 };
}
