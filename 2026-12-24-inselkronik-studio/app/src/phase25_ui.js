import { GOODS, CAUSES, OVERLAYS, TRADE_PARAMS, getTradeParams, setTradeParam, waypointProvince, createWasmPhase25Adapter } from "./phase25_adapter.js";
import { t, esc, fmt, pct, normalizeLang, readLang } from "./phase25_i18n.js";
import { defaultNationName } from "./phase24_i18n.js";
import { saveLang } from "./i18n.js";
import { attachPhase25Overlays, layoutPhase25 } from "./phase25_overlays.js";

const COLORS=["#e8c77f","#79d0c3","#9db4ff","#f09a83","#c8a6ef","#b5d77e"];
const sum=(a,f)=>a.reduce((s,x)=>s+(Number(f(x))||0),0);

export function attachPhase25ToStudio(studioUi,sim,{mockFactory=null}={}){
 const doc=document,win=window;
 const params=new URLSearchParams(win.location.search);
 let lang=normalizeLang(studioUi?.lang||readLang());
 let real=createWasmPhase25Adapter(sim),mock=null;
 // Sandbox preview defaults to mock. Production integration must not pass mockFactory.
 let adapter=real;
 if(mockFactory && params.get("p25")!=="real"){mock=mockFactory();adapter=mock;}
 const state={
   open:false,view:"overview",good:-1,mode:"all",search:"",route:null,routePage:0,
   regionGood:0,regionNation:-1,cause:"all",onlyUnmet:false,regionSort:"unmet",regionPage:0,
   historyGood:0,historyNation:-1,
   a:0,b:1,kind:1,agGood:-1,message:null,overlay:OVERLAYS[0]
 };
 let cache={};
 let mapOverlays=null;
 const tr=(k,v)=>t(lang,k,v);
 const E=(k,v)=>esc(tr(k,v));
 const f=(v,d=1)=>v===null||v===undefined? "—":fmt(v,lang,d);
 const p=v=>v===null||v===undefined?"—":pct(Number(v),lang,false);
 const good=g=>Number.isInteger(Number(g))&&GOODS[g]?tr(GOODS[g]):"—";
 const nation=n=>{
   if(n===null||n===undefined||n<0||n===65535)return tr("unowned");
   if(adapter.source==="wasm"&&typeof studioUi?.nationName==="function")return studioUi.nationName(n);
   return defaultNationName(n,lang==="en"?"en":"de");
 };
 const prov=id=>tr("province")+" #"+id;
 const cause=c=>tr(c==="capacity"?"cause_capacity":c==="price"?"cause_price":c);

 const nav=doc.createElement("div");
 nav.className="p25-nav";nav.id="p25Nav";
 nav.innerHTML='<button type="button" id="p25Open" aria-expanded="false" aria-controls="p25Panel"></button>';
 const panel=doc.createElement("section");
 panel.id="p25Panel";panel.className="p25-panel";panel.hidden=true;
 panel.setAttribute("role","dialog");panel.setAttribute("aria-labelledby","p25Title");
 doc.body.append(nav,panel);

 const button=nav.querySelector("button");
 function get(key,fn){if(!(key in cache)){try{cache[key]=fn();}catch(e){cache[key]={status:"error",data:null,error:String(e?.message||e)};}}return cache[key];}
 const network=()=>get("network",()=>adapter.getTradeNetwork());
 const provinces=()=>get("provinces",()=>adapter.getProvinceGoods());
 const history=g=>get("history:"+g,()=>adapter.getPriceHistory(g));
 const agreements=()=>get("agreements",()=>adapter.getAgreements());

 function unavailable(r){
   if(r?.status==="missing")return '<div class="p25-placeholder" data-p25-missing><strong>'+E("needs")+'</strong><p>'+E("needsText")+'</p></div>';
   return '<div class="p25-placeholder" role="alert"><strong>'+E("error")+'</strong><p>'+esc(r?.error||"")+'</p></div>';
 }
 function options(values,current){
   return values.map(([v,label])=>'<option value="'+esc(v)+'"'+(String(v)===String(current)?" selected":"")+'>'+esc(label)+'</option>').join("");
 }
 function select(name,label,values,current){
   return '<label>'+E(label)+'<select data-field="'+name+'">'+options(values,current)+'</select></label>';
 }
 const goodOpts=(all=true)=>[...(all?[[-1,tr("allGoods")]]:[]),...GOODS.map((g,i)=>[i,tr(g)])];
 const nationOpts=(all=false)=>[...(all?[[-1,tr("allNations")]]:[]),...adapter.getNations().map(n=>[n,nation(n)])];
 function table(headers,rows){
   if(!rows.length)return '<p class="p25-muted">'+E("none")+'</p>';
   return '<div class="p25-scroll" tabindex="0"><table><thead><tr>'+headers.map(h=>'<th>'+E(h)+'</th>').join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>';
 }
 const td=cells=>"<tr>"+cells.map(c=>"<td>"+c+"</td>").join("")+"</tr>";
 function pager(kind,page,total,size){
   const pages=Math.max(1,Math.ceil(total/size));
   return '<div class="p25-pager"><button type="button" data-action="'+kind+'-prev"'+(page<=0?" disabled":"")+'>'+E("prev")+'</button><span>'+
     E("page",{p:page+1,n:pages,total:f(total,0)})+'</span><button type="button" data-action="'+kind+'-next"'+(page>=pages-1?" disabled":"")+'>'+E("next")+'</button></div>';
 }
 function card(id,title,body,extra=""){
   return '<section class="p25-card '+extra+'" id="p25-'+id+'"><div class="p25-card-head"><h3>'+E(title)+'</h3>'+
     (state.view==="overview"?'<button type="button" class="p25-link" data-view="'+id+'">'+E("details")+' →</button>':"")+
     '</div>'+body+'</section>';
 }

 function routeVolume(r){return sum(r.goods||[],g=>state.good<0||g.good_id===state.good?g.volume:0);}
 function routeLabel(r){return "#"+r.from_prov+" → #"+r.to_prov;}
 function mode(r){return tr(r.is_sea?"sea":"land");}

 function renderNetwork(compact){
   const r=network();if(r.status!=="ok")return unavailable(r);
   const d=r.data;
   const q=state.search.trim().toLowerCase();
   const routes=d.routes.filter(x=>
     (state.good<0||(x.goods||[]).some(g=>g.good_id===state.good))&&
     (state.mode==="all"||(state.mode==="sea")===Boolean(x.is_sea))&&
     (!q||[x.route_id,routeLabel(x),nation(x.from_nation),nation(x.to_nation)].join(" ").toLowerCase().includes(q))
   ).slice().sort((a,b)=>routeVolume(b)-routeVolume(a)||String(a.route_id).localeCompare(String(b.route_id)));
   const size=compact?4:12;
   const pages=Math.max(1,Math.ceil(routes.length/size));
   if(!compact)state.routePage=Math.min(state.routePage,pages-1);
   const page=compact?0:state.routePage;
   const shown=routes.slice(page*size,(page+1)*size);
   let selected=routes.find(x=>String(x.route_id)===String(state.route));
   if(!selected)selected=shown[0]||routes[0];
   const filters='<div class="p25-filters">'+select("good","good",goodOpts(),state.good)+
     select("mode","mode",[["all",tr("allModes")],["land",tr("land")],["sea",tr("sea")]],state.mode)+
     (compact?"":'<label>'+E("search")+'<input type="search" data-field="search" value="'+esc(state.search)+'"></label>')+
     '<span class="p25-muted">'+E("routesCount",{n:routes.length})+'</span></div>';
   const rows=shown.map(x=>'<tr class="'+(x===selected?"selected":"")+'"><td><button type="button" class="p25-link" data-route="'+esc(x.route_id)+'" aria-label="'+E("selectRoute",{id:x.route_id})+'">'+esc(routeLabel(x))+'</button></td><td>'+esc(mode(x))+'</td><td>'+f(routeVolume(x),0)+'</td><td>'+f(x.capacity,0)+'</td><td>'+p(x.utilization)+'</td><td>'+f(x.transit_ticks,0)+'</td></tr>');
   let detail='<p class="p25-muted">'+E("none")+'</p>';
   if(selected){
     const x=selected;
     const metrics=[
       ["capacity",f(x.capacity,0)],["utilization",p(x.utilization)],
       ["transit",tr("ticks",{n:f(x.transit_ticks,0)})],["loss",p(x.loss_rate)],
       ["tariff",p(x.tariff_rate)],["transportCost",f(x.transport_cost,2)],
       ["inTransit",f(x.in_transit)],["status",tr(x.blocked?"blocked":"active")]
     ];
     const wp=(x.waypoints||[]).map(w=>{
       const id=waypointProvince(w);
       const sea=typeof w==="object"&&w!==null?w.is_sea:x.is_sea;
       return '<span class="p25-waypoint" title="'+esc(tr(sea?"sea":"land"))+'">#'+esc(id)+(sea?' · '+E("sea"):"")+'</span>';
     }).join('<span class="p25-arrow">→</span>');
     detail='<div class="p25-detail"><div class="p25-detail-title"><strong>'+E("routeDetail")+'</strong><code>'+esc(x.route_id)+'</code></div>'+
       '<p>'+esc(prov(x.from_prov))+' ('+esc(nation(x.from_nation))+') → '+esc(prov(x.to_prov))+' ('+esc(nation(x.to_nation))+')</p>'+
       '<div class="p25-waypoints"><span class="p25-muted">'+E("waypoints")+':</span> '+wp+'</div>'+
       '<dl class="p25-metrics">'+metrics.map(([k,v])=>'<div><dt>'+E(k)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+'</dl>'+
       table(["good","volume","value","tariffRevenue"],(x.goods||[]).map(g=>td([esc(good(g.good_id)),f(g.volume,0),f(g.value),f(g.tariff_revenue)])))+'</div>';
   }
   let html=filters+'<div class="p25-network"><div>'+table(["route","mode","volume","capacity","utilization","transit"],rows)+
     (compact?"":pager("route",page,routes.length,size))+'</div>'+detail+'</div>';
   if(!compact){
     const ng=(d.by_nation_good||[]).filter(x=>state.good<0||x.good_id===state.good);
     const grouped=new Map();
     for(const x of ng){
       const a=grouped.get(x.nation_id)||{import_volume:0,import_value:0,export_volume:0,export_value:0,domestic_volume:0};
       for(const k of Object.keys(a))a[k]+=Number(x[k])||0;
       grouped.set(x.nation_id,a);
     }
     html+='<div class="p25-two"><div><h4>'+E("nationalTrade")+'</h4>'+
       table(["nation","imports","value","exports","value","domestic"],[...grouped].map(([n,a])=>td([esc(nation(n)),f(a.import_volume,0),f(a.import_value,0),f(a.export_volume,0),f(a.export_value,0),f(a.domestic_volume,0)])))+
       '</div><div><h4>'+E("worldGoods")+'</h4>'+
       table(["good","volume","value","tariffRevenue"],(d.by_good||[]).filter(x=>state.good<0||x.good_id===state.good).map(x=>td([esc(good(x.good_id)),f(x.volume,0),f(x.value,0),f(x.tariff_revenue,0)])))+'</div></div>';
   }
   return html;
 }

 function causeText(g){
   const c=g.unmet_causes||{};
   const list=CAUSES.filter(k=>Number(c[k])>0).map(k=>cause(k)+" ("+f(c[k])+")");
   return list.length?list.join(", "):"—";
 }
 function renderRegional(compact){
   const r=provinces();if(r.status!=="ok")return unavailable(r);
   const rows=[];
   for(const pv of r.data.provinces){
     if(state.regionNation>=0&&pv.owner!==state.regionNation)continue;
     for(const g of pv.goods||[]){
       if(state.regionGood>=0&&g.good_id!==state.regionGood)continue;
       if(state.onlyUnmet&&!(g.unmet_demand>0))continue;
       if(state.cause!=="all"&&!(Number(g.unmet_causes?.[state.cause])>0))continue;
       rows.push({pv,g});
     }
   }
   rows.sort((a,b)=>{
     if(state.regionSort==="unmet")return (b.g.unmet_demand-a.g.unmet_demand)||a.pv.id-b.pv.id||a.g.good_id-b.g.good_id;
     if(state.regionSort==="price")return (b.g.price-a.g.price)||a.pv.id-b.pv.id;
     return a.pv.id-b.pv.id||a.g.good_id-b.g.good_id;
   });
   const size=compact?4:15;
   const pages=Math.max(1,Math.ceil(rows.length/size));
   if(!compact)state.regionPage=Math.min(state.regionPage,pages-1);
   const page=compact?0:state.regionPage;
   const shown=rows.slice(page*size,(page+1)*size);
   const filters='<div class="p25-filters">'+select("regionGood","good",goodOpts(),state.regionGood)+
     select("regionNation","nation",nationOpts(true),state.regionNation)+
     select("cause","causes",[["all",tr("allCauses")],...CAUSES.map(c=>[c,cause(c)])],state.cause)+
     select("regionSort","sort",[["unmet",tr("sortUnmet")],["price",tr("sortPrice")],["province",tr("sortProvince")]],state.regionSort)+
     '<label class="p25-check"><input type="checkbox" data-field="onlyUnmet"'+(state.onlyUnmet?" checked":"")+'>'+E("onlyUnmet")+'</label></div>';
   const headers=compact?["province","price","stock","unmetTotal","causes"]:
     ["province","nation","good","production","consumption","stock","cover","inTransit","price","transportCost","delivery","unmetTotal","causes"];
   const body=shown.map(({pv,g})=>{
     const stock=f(g.stock,0)+" / "+f(g.stock_cap,0);
     const unmet='<span class="'+(g.unmet_demand>0?"p25-warn":"")+'">'+f(g.unmet_demand)+'</span>';
     return td(compact?[esc("#"+pv.id),f(g.price,2),stock,unmet,esc(causeText(g))]:
       [esc("#"+pv.id),esc(nation(pv.owner)),esc(good(g.good_id)),f(g.production),f(g.consumption),stock,f(g.days_of_cover),f(g.in_transit),f(g.price,2),f(g.transport_cost,2),f(g.delivery_price,2),unmet,esc(causeText(g))]);
   });
   return filters+table(headers,body)+(compact?"":pager("region",page,rows.length,size));
 }

 function spark(values){
   const v=values.filter(Number.isFinite);
   if(!v.length)return '<span class="p25-muted">—</span>';
   const min=Math.min(...v),max=Math.max(...v),range=max-min||1;
   const pts=v.map((y,i)=>(v.length===1?50:2+i*96/(v.length-1)).toFixed(1)+","+(22-(y-min)/range*18).toFixed(1)).join(" ");
   return '<svg class="p25-spark" viewBox="0 0 100 26" aria-hidden="true"><polyline fill="none" stroke="#e8c77f" stroke-width="1.6" points="'+pts+'"/></svg>';
 }
 function chart(series,height){
   const all=series.flatMap(s=>s.points).filter(x=>Number.isFinite(x.price)&&Number.isFinite(x.tick));
   if(!all.length)return '<div class="p25-placeholder">'+E("emptyHistory")+'</div>';
   const W=640,H=height,L=48,R=12,T=12,B=26;
   let min=Math.min(...all.map(x=>x.price)),max=Math.max(...all.map(x=>x.price));
   const pad=(max-min)*.1||Math.max(Math.abs(max)*.05,1);min=Math.max(0,min-pad);max+=pad;
   const t0=Math.min(...all.map(x=>x.tick)),t1=Math.max(...all.map(x=>x.tick));
   const X=v=>t1===t0?(L+W-R)/2:L+(v-t0)/(t1-t0)*(W-L-R);
   const Y=v=>T+(max-v)/(max-min)*(H-T-B);
   let svg='<svg class="p25-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+E("chartLabel",{good:good(state.historyGood)})+'">';
   for(let i=0;i<=3;i++){
     const v=min+(max-min)*i/3,y=Y(v);
     svg+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y.toFixed(1)+'" y2="'+y.toFixed(1)+'" stroke="#304153"/><text x="'+(L-6)+'" y="'+(y+4).toFixed(1)+'" text-anchor="end">'+esc(f(v,1))+'</text>';
   }
   svg+='<text x="'+L+'" y="'+(H-6)+'">'+E("tick")+' '+t0+'</text><text x="'+(W-R)+'" y="'+(H-6)+'" text-anchor="end">'+E("tick")+' '+t1+'</text>';
   for(const s of series){
     const pts=s.points.filter(x=>Number.isFinite(x.price)&&Number.isFinite(x.tick));
     if(pts.length===1)svg+='<circle cx="'+X(pts[0].tick)+'" cy="'+Y(pts[0].price)+'" r="3" fill="'+s.color+'"/>';
     else if(pts.length)svg+='<polyline fill="none" stroke="'+s.color+'" stroke-width="'+(s.world?2.6:1.5)+'" points="'+pts.map(x=>X(x.tick).toFixed(1)+","+Y(x.price).toFixed(1)).join(" ")+'"/>';
   }
   svg+='</svg><div class="p25-legend">'+series.map(s=>'<span><i style="background:'+s.color+'"></i>'+esc(s.name)+'</span>').join("")+'</div>';
   return svg;
 }
 function renderHistory(compact){
   const r=history(compact?-1:state.historyGood);
   if(r.status!=="ok")return unavailable(r);
   const g=(r.data.goods||[]).find(x=>x.good_id===state.historyGood);
   const world=g?.world||[];
   const nations=(g?.nations||[]).filter(n=>state.historyNation<0||n.nation_id===state.historyNation);
   const series=[{name:tr("world"),points:world,color:COLORS[0],world:true}];
   const visibleNations=compact&&state.historyNation<0?nations.slice(0,2):nations;
   for(const n of visibleNations)series.push({name:nation(n.nation_id),points:n.history||[],color:COLORS[1+(Math.abs(n.nation_id)%(COLORS.length-1))]});
   let html='<div class="p25-filters">'+select("historyGood","good",goodOpts(false),state.historyGood)+
     select("historyNation","nation",nationOpts(true),state.historyNation)+'</div>'+chart(series,compact?150:320);
   if(world.length){
     const vals=world.map(x=>x.price).filter(Number.isFinite);
     if(vals.length){
       const first=vals[0],last=vals[vals.length-1];
       html+='<dl class="p25-metrics p25-four">'+[
         ["current",f(last,2)],["minimum",f(Math.min(...vals),2)],["maximum",f(Math.max(...vals),2)],
         ["change",first?pct((last-first)/first,lang,true):"—"]
       ].map(([k,v])=>'<div><dt>'+E(k)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+'</dl>';
     }
   }
   {
     const all=compact?r:history(-1);
     html+='<div class="p25-sparks">'+(all.status==="ok"?all.data.goods||[]:[]).map(x=>{
       const vals=(x.world||[]).map(y=>y.price);
       return '<button type="button" data-history="'+esc(x.good_id)+'" class="'+(x.good_id===state.historyGood?"active":"")+'"><span>'+esc(good(x.good_id))+'</span>'+spark(vals)+'</button>';
     }).join("")+'</div>';
   }
   return html;
 }

 function renderAgreements(compact){
   const caps=adapter.capabilities();
   if(!caps.agreements)return unavailable({status:"missing"});
   const r=agreements();
   let html='<div class="p25-filters p25-agreement-form">'+
     select("a","nationA",nationOpts(),state.a)+select("b","nationB",nationOpts(),state.b)+
     select("kind","kind",[0,1,2,3,4].map(k=>[k,tr("kind"+k)]),state.kind)+
     select("agGood","good",goodOpts(state.kind!==4),state.agGood)+
     '<button type="button" class="p25-primary" data-action="apply">'+E("apply")+'</button></div>';
   if(state.message)html+='<p class="p25-message '+(state.message.ok?"ok":"bad")+'" role="status">'+esc(tr(state.message.key,state.message.vars))+'</p>';
   if(r.status!=="ok")return html+unavailable(r);
   if(r.sessionOnly)html+='<p class="p25-muted">'+E("sessionOnly")+'</p>';
   const list=compact?r.data.slice(0,5):r.data;
   html+=table(["nationA","nationB","kind","good","cooldown"],list.map(x=>td([
     esc(nation(x.nation_a)),esc(nation(x.nation_b)),esc(tr("kind"+x.kind)),
     esc(x.good_id===-1?tr("allGoods"):good(x.good_id)),
     esc(x.cooldown>0?tr("ticks",{n:x.cooldown}):"—")
   ])));
   if(!compact){
     html+='<p class="p25-muted">'+E("agreementNote")+'</p>';
     if(r.data.length)html+='<div class="p25-filters">'+r.data.map(x=>
       '<button type="button" data-remove="'+esc([x.nation_a,x.nation_b,x.good_id].join(","))+'">'+E("remove")+': '+esc(nation(x.nation_a))+' ↔ '+esc(nation(x.nation_b))+' · '+esc(x.good_id===-1?tr("allGoods"):good(x.good_id))+'</button>').join("")+'</div>';
   }
   return html;
 }

 function renderOverlays(){
   const r=get("overlay:"+state.overlay,()=>adapter.getOverlay(state.overlay));
   let html='<div class="p25-filters">'+select("overlay","overlay",OVERLAYS.map(o=>[o,tr("ov_"+o)]),state.overlay)+'</div>';
   if(r.status!=="ok")return html+unavailable(r);
   const vals=r.data.map(x=>x.value),min=Math.min(...vals),max=Math.max(...vals);
  if(mapOverlays)html+='<div class="p25-filters">'+OVERLAYS.map(o=>'<button type="button" data-p25-map="'+o+'">'+E("ov_"+o)+' — '+E("mapShow")+'</button>').join("")+'</div>';
   html+='<p class="p25-muted">'+E(mapOverlays?"mapNote":"overlayNote")+'</p><div class="p25-overlay-grid">';
   for(const x of r.data){
     const z=max>min?(x.value-min)/(max-min):0;
     html+='<span title="'+esc(prov(x.id)+": "+f(x.value,2))+'" style="background:hsl('+(190-z*150)+' 55% '+(22+z*28)+'%)">'+esc(x.id)+'</span>';
   }
   return html+'</div>';
 }

 function renderTradeParams(){
   const values=adapter.source==="wasm"?getTradeParams(sim):null;
   if(!values)return unavailable({status:"missing"});
   let html='<p class="p25-muted">'+E("tradeParamsNote")+'</p><div class="p25-param-grid">';
   for(const p of TRADE_PARAMS){
     const v=values[p.id],mod=v!==p.default;
     html+='<div class="p25-param-card'+(mod?' modified':'')+'" data-trade-card="'+p.id+'">'+
       '<div class="p25-param-head"><label for="p25-trade-'+p.id+'">'+E("tp_"+p.name)+'</label>'+
       '<button type="button" data-trade-reset="'+p.id+'" title="'+E("tradeResetOne")+'" aria-label="'+E("tradeResetOne")+': '+E("tp_"+p.name)+'">↺</button></div>'+
       '<div class="p25-param-controls"><input id="p25-trade-'+p.id+'" type="range" min="'+p.min+'" max="'+p.max+'" step="'+p.step+'" value="'+v+'" data-trade-param="'+p.id+'">'+
       '<input type="number" min="'+p.min+'" max="'+p.max+'" step="'+p.step+'" value="'+v+'" data-trade-param="'+p.id+'" aria-label="'+E("tp_"+p.name)+'"></div>'+
       '<div class="p25-muted">'+E("tpTip_"+p.name)+'</div>'+
       '<div class="p25-muted">'+E("tradeRange",{min:p.min,max:p.max,def:p.default})+'</div></div>';
   }
   html+='</div><p class="p25-message" id="p25ParamMessage" role="status" hidden></p>'+
     '<div class="p25-filters"><button type="button" data-action="trade-reset-all">'+E("tradeResetAll")+'</button></div>';
   return html;
 }
 function syncTradeParams(source=null){
   const values=getTradeParams(sim);if(!values)return;
   for(const p of TRADE_PARAMS){
     const c=panel.querySelector('[data-trade-card="'+p.id+'"]');if(!c)continue;
     c.classList.toggle("modified",values[p.id]!==p.default);
     for(const input of c.querySelectorAll("[data-trade-param]")){
       if(input!==source)input.value=String(values[p.id]);
     }
   }
 }
 function changeTradeParam(el,commit){
   const id=Number(el.dataset.tradeParam);
   const msg=panel.querySelector("#p25ParamMessage");
   try{
     const v=setTradeParam(sim,id,el.value);
     if(commit)el.value=String(v);
     syncTradeParams(el);
     if(msg)msg.hidden=true;
     cache={};mapOverlays?.invalidate();
   }catch(e){
     if(commit){
       syncTradeParams();
       if(msg){msg.hidden=false;msg.className="p25-message bad";msg.textContent=tr("tradeInvalid");}
     }
   }
 }

 function render(){
   button.textContent=tr("open");
   button.setAttribute("aria-expanded",String(state.open));
   panel.lang=lang;
   if(!state.open)return;
   const oldBody=panel.querySelector(".p25-body");
   const scroll=oldBody?.scrollTop||0;
   const active=doc.activeElement;
   const focusField=panel.contains(active)?active?.dataset?.field:null;
   const selection=focusField&&active.tagName==="INPUT"&&active.type==="search"?[active.selectionStart,active.selectionEnd]:null;
   const compact=state.view==="overview";
   const n=network(),pr=provinces(),ag=agreements();
   const stats=[
     ["network",n.status==="ok"?f(n.data.routes.length,0):"—"],
     ["worldVolume",n.status==="ok"?f(sum(n.data.by_good||[],x=>x.volume),0):"—"],
     ["unmetTotal",pr.status==="ok"?f(sum(pr.data.provinces,pv=>sum(pv.goods||[],g=>g.unmet_demand)),0):"—"],
     ["activeAgreements",ag.status==="ok"?f(ag.data.length,0):"—"]
   ];
   const tabs=["overview","network","regional","history","agreements","overlays"];
   if(adapter.source==="wasm"&&getTradeParams(sim))tabs.push("tradeParams");
   let body="";
   if(compact){
     body='<div class="p25-stats">'+stats.map(([k,v])=>'<div><span>'+E(k)+'</span><strong>'+v+'</strong></div>').join("")+'</div>'+
       '<div class="p25-grid">'+card("network","network",renderNetwork(true),"p25-wide")+
       card("history","history",renderHistory(true))+card("regional","regional",renderRegional(true))+
       card("agreements","agreements",renderAgreements(true),"p25-wide")+'</div>';
   }else{
     const fn={network:renderNetwork,regional:renderRegional,history:renderHistory,agreements:renderAgreements,overlays:renderOverlays,tradeParams:renderTradeParams}[state.view];
     body=card(state.view,state.view,fn(false));
   }
   panel.innerHTML='<header class="p25-head"><div><h2 id="p25Title">'+E("title")+'</h2><span class="p25-source '+(adapter.source==="mock"?"mock":"")+'">'+E(adapter.source==="mock"?"mock":"real")+'</span>'+
     '<span class="p25-muted">'+E("tick")+' '+f(adapter.getTick(),0)+'</span></div><div class="p25-actions">'+
     (adapter.source==="mock"?'<button type="button" data-action="advance">'+E("advance")+'</button>':"")+
     (mockFactory?'<button type="button" data-action="source">'+E(adapter.source==="mock"?"useReal":"useMock")+'</button>':"")+
     '<select data-field="lang" aria-label="'+E("language")+'">'+options([["de-CH","Deutsch (CH)"],["en","English"]],lang)+'</select>'+
     '<button type="button" data-action="close" aria-label="'+E("close")+'">×</button></div></header>'+
     '<nav class="p25-tabs" aria-label="'+E("navigation")+'">'+tabs.map(v=>'<button type="button" data-view="'+v+'" aria-pressed="'+(state.view===v)+'" class="'+(state.view===v?"active":"")+'">'+E(v)+'</button>').join("")+'</nav>'+
     '<div class="p25-body">'+loadNotice()+body+'</div>';
   panel.querySelector(".p25-body").scrollTop=scroll;
   if(focusField){
     const el=panel.querySelector('[data-field="'+focusField+'"]');
     if(el){el.focus({preventScroll:true});if(selection)try{el.setSelectionRange(...selection);}catch{}}
   }
 }

 function loadNotice(){
   const s=sim?.phase25LoadStatus;
   if(adapter.source!=="wasm"||!s||s.revision!==sim.worldRevision)return "";
   if(s.status==="legacy")return '<p class="p25-message p25-load-notice" data-p25-load="legacy" role="status">'+E("legacyTrade")+'</p>';
   if(s.status==="restored")return '<p class="p25-message ok p25-load-notice" data-p25-load="restored" role="status">'+E("restoredTrade")+'</p>';
   return "";
 }
 function refresh(){cache={};render();mapOverlays?.invalidate();}
 function closeOthers(){
   for(const k of ["phase22","phase23","phase24"])try{studioUi?.[k]?.closeAll?.();}catch{}
   try{studioUi?.phase21?.closeProvinceSpotlight?.();}catch{}
 }
 function open(view){
   if(view)state.view=view;
   closeOthers();state.open=true;panel.hidden=false;refresh();layoutPhase25();
 }
 function close(){state.open=false;panel.hidden=true;button.setAttribute("aria-expanded","false");button.focus({preventScroll:true});}
 function setLang(l){lang=normalizeLang(l);render();mapOverlays?.sync();}

 function apply(a,b,kind,g){
   let result;
   try{result=adapter.setTradeAgreement(a,b,kind,g);}catch{result={ok:false,code:-1};}
   if(result.ok)state.message={ok:true,key:"success"};
   else{
     // Only map documented local validation and mock codes; real core codes await the ABI handover.
     const known=true; // Delivered WASM uses the same agreement error codes -1..-5.
     const key=result.status==="missing"?"err1":known&&[-1,-2,-3,-4,-5].includes(result.code)?"err"+Math.abs(result.code):"errGeneric";
     state.message={ok:false,key,vars:{code:result.code}};
   }
   refresh();
 }

 button.addEventListener("click",()=>state.open?close():open());
 panel.addEventListener("click",e=>{
   const b=e.target.closest("button");if(!b||!panel.contains(b))return;
   if(b.dataset.p25Map){if(mapOverlays?.show(b.dataset.p25Map))close();return;}
   if(b.dataset.view){state.view=b.dataset.view;render();panel.querySelector(".p25-body").scrollTop=0;return;}
   if(b.dataset.route!==undefined){state.route=b.dataset.route;render();return;}
   if(b.dataset.history!==undefined){state.historyGood=Number(b.dataset.history);render();return;}
   if(b.dataset.tradeReset!==undefined){
     setTradeParam(sim,Number(b.dataset.tradeReset),TRADE_PARAMS[Number(b.dataset.tradeReset)].default);
     cache={};syncTradeParams();mapOverlays?.invalidate();return;
   }
   if(b.dataset.remove){const [a,c,g]=b.dataset.remove.split(",").map(Number);apply(a,c,0,g);return;}
   switch(b.dataset.action){
     case "close":close();break;
     case "advance":adapter.advance?.(4);refresh();break;
     case "source":
       if(adapter.source==="mock")adapter=real;
       else{mock=mock||mockFactory();adapter=mock;}
       state.message=null;state.route=null;state.routePage=0;state.regionPage=0;
       {
         const ns=adapter.getNations();
         if(!ns.includes(state.a))state.a=ns[0]??0;
         if(!ns.includes(state.b))state.b=ns[1]??1;
         if(state.regionNation>=0&&!ns.includes(state.regionNation))state.regionNation=-1;
         if(state.historyNation>=0&&!ns.includes(state.historyNation))state.historyNation=-1;
       }
       refresh();break;
     case "route-prev":state.routePage=Math.max(0,state.routePage-1);render();break;
     case "route-next":state.routePage++;render();break;
     case "region-prev":state.regionPage=Math.max(0,state.regionPage-1);render();break;
     case "region-next":state.regionPage++;render();break;
     case "trade-reset-all":
       for(const p of TRADE_PARAMS)setTradeParam(sim,p.id,p.default);
       refresh();break;
     case "apply":apply(state.a,state.b,state.kind,state.agGood);break;
   }
 });
 panel.addEventListener("change",e=>{
   const el=e.target,k=el.dataset.field;
   if(el.dataset.tradeParam!==undefined){changeTradeParam(el,true);return;}if(!k)return;
   if(k==="lang"){
     lang=normalizeLang(el.value);saveLang(lang);
     if(studioUi && normalizeLang(studioUi.lang)!==lang && doc.getElementById("langToggle")){
       doc.getElementById("langToggle").click();
     }else doc.documentElement.lang=lang;
     lastHostLang=normalizeLang(studioUi?.lang||lang);
     render();return;
   }
   if(k==="search")return;
   if(k==="onlyUnmet")state.onlyUnmet=el.checked;
   else if(["mode","cause","regionSort","overlay"].includes(k))state[k]=el.value;
   else state[k]=Number(el.value);
   if(k==="kind"&&state.kind===4&&state.agGood===-1)state.agGood=0;
   if(["good","mode"].includes(k))state.routePage=0;
   if(["regionGood","regionNation","cause","onlyUnmet","regionSort"].includes(k))state.regionPage=0;
   render();
 });
 panel.addEventListener("input",e=>{
   if(e.target.dataset.tradeParam!==undefined){
     if(e.target.type==="range")changeTradeParam(e.target,true);
     return;
   }
   if(e.target.dataset.field==="search"){state.search=e.target.value;state.routePage=0;render();}
 });
 // Close the panel with Escape even when focus is outside the panel.
 const onGlobalEscape=e=>{
   if(e.key!=="Escape"||e.defaultPrevented||!state.open||panel.hidden||panel.contains(e.target))return;
   const visible=el=>{
     if(!el||el.hidden)return false;
     const cs=win.getComputedStyle(el);
     return cs.display!=="none"&&cs.visibility!=="hidden"&&el.getClientRects().length>0;
   };
   const blockers=[...doc.querySelectorAll('#worldGenModal,#p30Overlay,#p30PlayOverlay,#p30MapChooser,.uiv22-palette-backdrop,.uiv22-menu,#quickSearchOverlay,#p26Panel,#p27Panel,#p28Panel,[aria-modal="true"],dialog[open]')];
   if(blockers.some(el=>el!==panel&&!panel.contains(el)&&visible(el)))return;
   if(studioUi?.qsOpen||studioUi?.shortcutsOpen)return;
   e.preventDefault();e.stopPropagation();close();
 };
 doc.addEventListener("keydown",onGlobalEscape);
 // Keep typing and panel controls from triggering global Studio shortcuts.
 panel.addEventListener("keydown",e=>{
   if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();close();return;}
   e.stopPropagation();
 });

 let lastSnapshot=sim?.snapshot,lastTick=sim?.snapshot?.tick,lastRevision=sim?.worldRevision;
 let lastStored=null;
 let pendingTradeRefresh=false;
 try{lastStored=localStorage.getItem("playbot-lang");}catch{}
 const timer=win.setInterval(()=>{
   let changed=false;
   try{
     const stored=localStorage.getItem("playbot-lang");
     if(stored!==lastStored){
       lastStored=stored;
       if(stored==="en"||stored==="de-CH"||stored==="de"){
         const next=normalizeLang(stored);
         if(studioUi && normalizeLang(studioUi.lang)!==next && doc.getElementById("langToggle")){
           doc.getElementById("langToggle").click();
           lastHostLang=normalizeLang(studioUi.lang);
         }
         lang=next;changed=true;
       }
     }
   }catch{}
   if(studioUi?.lang&&normalizeLang(studioUi.lang)!==lastHostLang){
     lastHostLang=normalizeLang(studioUi.lang);
     if(lang!==lastHostLang){lang=lastHostLang;changed=true;}
   }
   if(sim?.snapshot!==lastSnapshot||sim?.snapshot?.tick!==lastTick||sim?.worldRevision!==lastRevision){
     lastSnapshot=sim?.snapshot;lastTick=sim?.snapshot?.tick;lastRevision=sim?.worldRevision;
     if(adapter.source==="wasm")changed=true;
   }
   const editingTrade=state.open&&panel.contains(doc.activeElement)&&doc.activeElement?.dataset?.tradeParam!==undefined;
   if(changed&&editingTrade&&sim?.worldRevision===lastRevision){
     // Keep an edited parameter field intact while the simulation advances.
     cache={};mapOverlays?.invalidate();
     pendingTradeRefresh=true;
   }else if(changed){pendingTradeRefresh=false;refresh();}
   else if(pendingTradeRefresh&&!editingTrade){pendingTradeRefresh=false;refresh();}
   layoutPhase25();
 },500);
 let lastHostLang=normalizeLang(studioUi?.lang||lang);
 const otherIds=["p24Panel","p23LedgerDrawer","p23CompareDrawer","p23PostcardDrawer","p22ChronicleDrawer","p21ProvinceSpotlight"];
 const observer=new MutationObserver(records=>{
   if(!state.open)return;
   for(const record of records){
     const el=record.target;
     if(!otherIds.includes(el.id))continue;
     if(el&&!el.hidden){const cs=getComputedStyle(el);if(cs.display!=="none"&&cs.visibility!=="hidden"&&el.getBoundingClientRect().width>0){
       state.open=false;panel.hidden=true;button.setAttribute("aria-expanded","false");break;
     }}
   }
 });
 for(const id of otherIds){const el=doc.getElementById(id);if(el)observer.observe(el,{attributes:true,attributeFilter:["hidden","class","style"]});}
 const viewport25=studioUi?.viewport;
 if(typeof viewport25?.engine?.setPhase25OverlayData==="function"||
    (viewport25?.rendererMode==="canvas2d"&&typeof viewport25._rebuildRaster2D==="function"))
   mapOverlays=attachPhase25Overlays(studioUi,()=>adapter,()=>lang);
 const layoutObserver=typeof win.ResizeObserver==="function"?new win.ResizeObserver(()=>layoutPhase25()):null;
 if(layoutObserver)for(const el of doc.querySelectorAll("#bottomBar,.viewport-wrap,#vpTopHud,.vp-overlay"))layoutObserver.observe(el);
 const onLayout=()=>layoutPhase25();
 win.addEventListener("resize",onLayout);
 render();layoutPhase25();
 if(params.get("p25open")==="1")open(params.get("p25view")||"overview");
 const controller={open,close,refresh,setLang,get adapter(){return adapter;},mapOverlays,destroy(){doc.removeEventListener("keydown",onGlobalEscape);clearInterval(timer);observer.disconnect();layoutObserver?.disconnect();win.removeEventListener("resize",onLayout);mapOverlays?.destroy();nav.remove();panel.remove();}};
 if(studioUi)studioUi.phase25=controller;
 return controller;
}
