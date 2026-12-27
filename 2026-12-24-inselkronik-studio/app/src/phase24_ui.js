import { GOODS, GOOD_COLORS, MarketHistory, buildMarket, biggestMovers, sparklinePoints, computeFlows, buildTradeDrawList, inspectGood } from "./phase24_market.js";
import { t, esc, fmt, pct, normalizeLang, defaultNationName } from "./phase24_i18n.js";

export const PHASE24_PANELS=["market","trade","inspector"];
export const OTHER_OVERLAYS=[
 "#p20OverlayPopover","#p20LayersPanel","#settlementLegendPanel",
 "#p21ProvinceSpotlight","#p21TourPopover","#p21TourPanel","#p21OverlayPopover",
 "#p22ChronicleDrawer","#p22NationCard","#p22BookmarksPopover",
 ".p20-panel",".p20-popover",".p20-overlay",".p21-panel",".p21-popover",".p21-overlay",
 ".p22-panel",".p22-popover",".p22-overlay",".p23-panel",
 "[data-p20-overlay]","[data-p21-overlay]","[data-p22-overlay]","[data-p23-overlay]","[data-studio-overlay]"
].join(",");
export const OTHER_BUTTONS=[
 "#p21TourBtn","#p22ChronicleBtn","#p22NationBtn","#p22BookmarksBtn",
 "[data-p20-open]","[data-p21-open]","[data-p22-open]","[data-p23-open]","[data-studio-panel-trigger]"
].join(",");

export function mapTransform(data,width,height,pad=12){
 const mw=data?.snapshot?.mapW || 256,mh=data?.snapshot?.mapH || 256;
 const scale=Math.max(0.001,Math.min((width-2*pad)/mw,(height-2*pad)/mh));
 return {scale,x:(width-mw*scale)/2,y:(height-mh*scale)/2};
}

export function drawTradeCanvas(canvas,data,list,terrain=null){
 if(!canvas)return;
 const rect=canvas.getBoundingClientRect();
 const w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
 const dpr=canvas.ownerDocument.defaultView.devicePixelRatio || 1;
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 const ctx=canvas.getContext("2d");
 ctx.setTransform(dpr,0,0,dpr,0,0);
 ctx.fillStyle="#102b3d";ctx.fillRect(0,0,w,h);
 if(!data?.snapshot)return;
 const s=data.snapshot,tr=mapTransform(data,w,h);
 const p=([x,y])=>[tr.x+x*tr.scale,tr.y+y*tr.scale];
 const colors=new Map((s.nations||[]).map(n=>[n.id,Array.isArray(n.color)?n.color:[130,140,120]]));
 const owners=new Map((s.provinces||[]).map(x=>[x.id,x.owner]));
 if(terrain?.length){
   const n=Math.round(Math.sqrt(terrain.length));
   for(let i=0;i<terrain.length;i++){
     const id=terrain[i];if(id===65535 || !owners.has(id))continue;
     const c=colors.get(owners.get(id))||[130,130,120];
     ctx.fillStyle="rgb("+c.map((v,k)=>Math.round(v*.30+[38,53,48][k]*.70)).join(",")+")";
     const x=tr.x+(i%n)/n*s.mapW*tr.scale,y=tr.y+Math.floor(i/n)/n*s.mapH*tr.scale;
     const size=s.mapW/n*tr.scale;
     ctx.fillRect(x,y,size+.6,s.mapH/n*tr.scale+.6);
   }
 }else{
   for(const pr of s.provinces||[]){
     const c=colors.get(pr.owner)||[130,130,120];
     ctx.fillStyle="rgb("+c.map(v=>Math.round(v*.45)).join(",")+")";
     const [x,y]=p([pr.cx,pr.cy]);ctx.beginPath();ctx.arc(x,y,Math.max(3,7*tr.scale),0,Math.PI*2);ctx.fill();
   }
 }
 for(const line of list){
   const pts=line.points.map(p);
   ctx.strokeStyle=line.color;ctx.fillStyle=line.color;
   ctx.globalAlpha=.88;ctx.lineWidth=Math.max(.7,line.width);ctx.lineCap="round";ctx.lineJoin="round";
   ctx.setLineDash(line.dash);
   ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
   ctx.setLineDash([]);
   const [x,y]=pts[8],[px,py]=pts[7],ang=Math.atan2(y-py,x-px),size=4+Math.min(4,line.width*.5);
   ctx.beginPath();ctx.moveTo(x+Math.cos(ang)*size,y+Math.sin(ang)*size);
   ctx.lineTo(x+Math.cos(ang+2.5)*size,y+Math.sin(ang+2.5)*size);
   ctx.lineTo(x+Math.cos(ang-2.5)*size,y+Math.sin(ang-2.5)*size);ctx.closePath();ctx.fill();
 }
 ctx.globalAlpha=1;
 for(const pr of s.provinces||[]){
   if(!pr.hasCity)continue;
   const [x,y]=p([pr.cx,pr.cy]);ctx.fillStyle="#f5e8c8";ctx.beginPath();ctx.arc(x,y,1.8,0,Math.PI*2);ctx.fill();
 }
}

export class Phase24UI {
 constructor(options={}){
   this.o=options;this.doc=options.document||document;this.win=this.doc.defaultView;
   this.lang=normalizeLang(options.lang);this.data=null;this.history=new MarketHistory(60);
   this.activePanel=null;this.selectedGood="food";
   this.filters={good:"all",transport:"all",crossBorderOnly:false};
   this.details=null;this.detailsLoaded=false;this.listeners=[];this.destroyed=false;
   this.nav=this.doc.createElement("nav");this.nav.className="p24-nav";this.nav.id="p24TopbarButtons";
   (options.topbarEl||this.doc.body).appendChild(this.nav);
   this.panel=this.doc.createElement("aside");this.panel.id="p24Panel";this.panel.className="p24-panel";
   this.panel.hidden=true;this.panel.setAttribute("role","dialog");this.panel.setAttribute("aria-modal","false");
   this.panel.setAttribute("aria-labelledby","p24Title");this.panel.setAttribute("data-p24-overlay","");
   this.panel.setAttribute("data-studio-overlay","");
   (options.hostEl||this.doc.body).appendChild(this.panel);
   this.buttons={};
   for(const name of PHASE24_PANELS){
     const b=this.doc.createElement("button");b.type="button";b.id="p24Btn-"+name;b.dataset.p24Open=name;
     b.setAttribute("aria-controls","p24Panel");b.setAttribute("aria-expanded","false");
     if(name==="market")b.setAttribute("aria-keyshortcuts","M");
     this.nav.appendChild(b);this.buttons[name]=b;
     this.on(b,"click",()=>this.toggle(name));
   }
   this.on(this.panel,"click",e=>{
     const b=e.target.closest("button");if(!b)return;
     if(b.dataset.action==="close")this.closeAll();
     else if(b.dataset.good)this.inspect(b.dataset.good);
     else if(b.dataset.action==="trade"){this.filters.good=this.selectedGood;this.open("trade");}
     else if(b.dataset.province!==undefined)this.o.onFocusProvince?.(Number(b.dataset.province));
   });
   this.on(this.panel,"change",e=>{
     const el=e.target;
     if(el.dataset.filter==="good")this.filters.good=el.value;
     else if(el.dataset.filter==="transport")this.filters.transport=el.value;
     else if(el.dataset.filter==="cross")this.filters.crossBorderOnly=el.checked;
     else if(el.dataset.filter==="inspect" && GOODS.includes(el.value))this.selectedGood=el.value;
     else return;
     this.render();
   });
   // Capture runs before legacy handlers; never cancel their click.
   this.on(this.win,"click",e=>{
     const b=e.target.closest?.("button,a,[role=button]");
     if(!b || this.nav.contains(b) || this.panel.contains(b))return;
     const controlled=b.getAttribute("aria-controls");
     const target=controlled?this.doc.getElementById(controlled):null;
     if(b.matches(OTHER_BUTTONS) || (target && target!==this.panel && target.matches(OTHER_OVERLAYS))){
       this.hideForOtherPanel();
     }
   },true);
   this.on(this.win,"keydown",e=>this.key(e),true);
   this.on(this.win,"resize",()=>this.layout());
   this.on(this.doc,"p20-panel-open",()=>this.hideForOtherPanel());
   this.observer=new this.win.MutationObserver(records=>{
     if(!this.activePanel)return;
     for(const r of records){
       const el=r.target;
       if(el!==this.panel && el.nodeType===1 && el.matches(OTHER_OVERLAYS) && this.visible(el)){
         this.hideForOtherPanel();break;
       }
     }
   });
   this.observer.observe(this.doc.body,{subtree:true,attributes:true,attributeFilter:["hidden","class","style","open"]});
   this.updateNav();
 }
 on(el,type,fn,capture=false){el.addEventListener(type,fn,capture);this.listeners.push(()=>el.removeEventListener(type,fn,capture));}
 tr(k,v){return t(this.lang,k,v);}
 f(v,d=1){return fmt(v,this.lang,d);}
 nation(id){return esc(this.o.nationName ? this.o.nationName(id,this.lang) : defaultNationName(id,this.lang));}
 province(id){return esc(this.o.provinceName ? this.o.provinceName(id,this.lang) : this.tr("province")+" #"+id);}
 visible(el){
   if(!el || el.hidden || !el.isConnected)return false;
   const cs=this.win.getComputedStyle(el),r=el.getBoundingClientRect();
   return cs.display!=="none" && cs.visibility!=="hidden" && r.width>0 && r.height>0;
 }
 others(){return [...new Set(this.doc.querySelectorAll(OTHER_OVERLAYS))].filter(el=>el!==this.panel);}
 closeOthers(){
   this.o.closeOthers?.();
   for(const c of this.o.previousControllers||[]){
     if(typeof c.closeAll==="function")c.closeAll();else c.close?.();
   }
   for(const el of this.others()){
     if(el.tagName==="DIALOG" && el.open)el.close();
     if(!el.hidden)el.hidden=true;
   }
   for(const b of this.doc.querySelectorAll(OTHER_BUTTONS))b.setAttribute("aria-expanded","false");
   this.observer.takeRecords();
 }
 hide(){
   this.activePanel=null;this.panel.hidden=true;
   for(const b of Object.values(this.buttons)){b.setAttribute("aria-expanded","false");b.classList.remove("active");}
   this.o.onVisibilityChange?.(null);
 }
 hideForOtherPanel(){if(this.activePanel)this.hide();}
 closeAll(){
   const active=this.activePanel,restore=this.panel.contains(this.doc.activeElement);
   this.hide();this.closeOthers();
   if(restore && active)this.buttons[active].focus({preventScroll:true});
 }
 open(name){
   if(!PHASE24_PANELS.includes(name))return false;
   this.closeOthers();this.hide();this.activePanel=name;this.panel.hidden=false;
   this.panel.dataset.panel=name;
   this.buttons[name].setAttribute("aria-expanded","true");this.buttons[name].classList.add("active");
   this.render();this.panel.querySelector(".p24-body").scrollTop=0;
   this.o.onVisibilityChange?.(name);
   return true;
 }
 toggle(name){
   const otherOpen=this.others().some(el=>this.visible(el));
   if(this.activePanel===name && !otherOpen)this.closeAll();else this.open(name);
 }
 inspect(good){if(!GOODS.includes(good))return;this.selectedGood=good;this.open("inspector");}
 key(e){
   if(e.isComposing)return;
   if(e.key==="Escape"){
     if(this.activePanel || this.others().some(el=>this.visible(el))){
       this.closeAll();e.preventDefault();e.stopImmediatePropagation();
     }
     return;
   }
   if(e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat)return;
   const el=e.target;
   if(el && (["INPUT","SELECT","TEXTAREA"].includes(el.tagName)||el.isContentEditable))return;
   if(String(e.key).toLowerCase()!=="m")return;
   if(this.o.isBlocked?.())return;
   e.preventDefault();e.stopPropagation();this.toggle("market");
 }
 reset(){
   this.hide();this.data=null;this.history.reset();this.details=null;this.detailsLoaded=false;
   this.selectedGood="food";this.filters={good:"all",transport:"all",crossBorderOnly:false};
 }
 ingest(data){
   if(!data?.snapshot)return;
   if(this.data && (this.data.worldRevision!==data.worldRevision || data.snapshot.tick<this.data.snapshot.tick)){
     this.history.reset();
   }
   this.data=data;this.history.ingest(data);this.details=null;this.detailsLoaded=false;
   if(this.activePanel)this.render();
 }
 getDetails(){
   if(!this.detailsLoaded && this.data){
     this.details=this.o.getDetails ? this.o.getDetails(this.data) : (this.data.details??null);
     this.detailsLoaded=true;
   }
   return this.details;
 }
 setLang(lang){this.lang=normalizeLang(lang);this.updateNav();if(this.activePanel)this.render();}
 updateNav(){
   this.nav.setAttribute("aria-label",this.tr("navigation"));
   for(const name of PHASE24_PANELS){
     this.buttons[name].innerHTML=esc(this.tr(name))+(name==="market"?" <kbd>M</kbd>":"");
   }
 }
 getDrawList(){return buildTradeDrawList(this.data,this.filters);}
 dot(g){return '<i class="p24-dot" style="background:'+GOOD_COLORS[g]+'" aria-hidden="true"></i>';}
 goodButton(g){return '<button type="button" class="p24-link p24-good" data-good="'+g+'" title="'+esc(this.tr("inspect"))+'">'+this.dot(g)+esc(this.tr(g))+'</button>';}
 spark(row){
   const pts=sparklinePoints(row.series);
   return '<svg class="p24-spark" viewBox="0 0 100 26" role="img" aria-label="'+esc(this.tr("history")+": "+this.tr(row.good))+'">'+
     (pts.length===1?'<circle cx="'+pts[0][0]+'" cy="'+pts[0][1]+'" r="2" fill="'+row.color+'"/>':
     '<polyline points="'+pts.map(p=>p.join(",")).join(" ")+'" fill="none" stroke="'+row.color+'" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>')+'</svg>';
 }
 coverage(flows){
   return flows.worldVolume!==null && flows.coverage!==null
    ?this.tr("coverage",{shown:this.f(flows.totalVolume,0),total:this.f(flows.worldVolume,0),pct:pct(flows.coverage,this.lang,false)})
    :this.tr("coverageUnknown",{shown:this.f(flows.totalVolume,0)});
 }
 marketHtml(){
   const rows=buildMarket(this.data,this.history,this.getDetails());
   const movers=biggestMovers(rows),warnings=rows.filter(r=>r.shortage);
   const delta=r=>'<span class="'+(r.change>0?"p24-up":r.change<0?"p24-down":"")+'">'+pct(r.change,this.lang)+'</span>';
   let h='<div class="p24-summary"><section class="p24-card"><h3>'+this.tr("movers")+'</h3><div class="p24-movers">';
   h+=movers.length?movers.map(r=>'<button type="button" class="p24-mover" data-good="'+r.good+'">'+this.dot(r.good)+'<span>'+esc(this.tr(r.good))+'</span><b>'+delta(r)+'</b></button>').join(""):this.tr("noMovers");
   h+='</div><p class="p24-note">'+esc(this.tr("window",{n:this.history.buffer.length}))+'</p></section>';
   h+='<section class="p24-card"><h3>'+this.tr("warnings")+' <span class="p24-count">'+warnings.length+'</span></h3><div class="p24-warnings">';
   h+=warnings.length?warnings.map(r=>{
     const parts=[];
     if(r.globalShortage)parts.push(this.tr("global")+" −"+this.f(r.deficit,0));
     if(r.shortageNations.length)parts.push(this.tr("national")+": "+r.shortageNations.length);
     if(r.localShortages)parts.push(this.tr("provinces")+": "+r.localShortages);
     return '<button type="button" class="p24-warning'+(r.globalShortage?" critical":"")+'" data-good="'+r.good+'"><b>'+esc(this.tr(r.good))+'</b> '+esc(parts.join(" · "))+'</button>';
   }).join(""):this.tr("noWarnings");
   h+='</div></section></div>';
   h+='<div class="p24-market" role="table" aria-label="'+esc(this.tr("market"))+'"><div class="p24-mrow p24-mhead" role="row">';
   for(const k of ["good","price","supply","demand","history","change","status"])h+='<div role="columnheader">'+this.tr(k)+'</div>';
   h+='</div>';
   for(const r of rows){
     const status=r.globalShortage?this.tr("shortage"):r.shortage?this.tr("local"):r.supply===null?"—":this.tr("balanced");
     h+='<div class="p24-mrow" role="row" data-market-good="'+r.good+'">'+
      '<div role="cell" class="c-good">'+this.goodButton(r.good)+'</div>'+
      '<div role="cell" class="c-price"><span class="p24-mobile-label">'+this.tr("price")+'</span>'+this.f(r.price,3)+'</div>'+
      '<div role="cell" class="c-supply"><span class="p24-mobile-label">'+this.tr("supply")+'</span>'+this.f(r.supply,0)+'</div>'+
      '<div role="cell" class="c-demand"><span class="p24-mobile-label">'+this.tr("demand")+'</span>'+this.f(r.demand,0)+'</div>'+
      '<div role="cell" class="c-history">'+this.spark(r)+'</div>'+
      '<div role="cell" class="c-change">'+delta(r)+'</div>'+
      '<div role="cell" class="c-status"><span class="p24-status '+(r.shortage?"warn":"ok")+'">'+esc(status)+'</span></div></div>';
   }
   return h+'</div><p class="p24-note">'+esc(this.tr("warningNote"))+'</p>';
 }
 options(selected,all=false){
   return (all?'<option value="all"'+(!selected||selected==="all"?" selected":"")+'>'+this.tr("allGoods")+'</option>':"")+
    GOODS.map(g=>'<option value="'+g+'"'+(g===selected?" selected":"")+'>'+esc(this.tr(g))+'</option>').join("");
 }
 tradeHtml(){
   const flows=computeFlows(this.data),list=this.getDrawList();
   const vol=list.reduce((a,l)=>a+l.volume,0);
   let h='<div class="p24-filters"><select data-filter="good" aria-label="'+esc(this.tr("good"))+'">'+this.options(this.filters.good,true)+'</select>';
   h+='<select data-filter="transport" aria-label="'+esc(this.tr("filter"))+'">'+[["all","allTransport"],["land","land"],["sea","sea"]].map(([v,k])=>'<option value="'+v+'"'+(this.filters.transport===v?" selected":"")+'>'+this.tr(k)+'</option>').join("")+'</select>';
   h+='<label><input type="checkbox" data-filter="cross"'+(this.filters.crossBorderOnly?" checked":"")+'> '+this.tr("crossOnly")+'</label></div>';
   h+='<div class="p24-trade"><section><canvas id="p24TradeCanvas" class="p24-canvas" role="img" aria-label="'+esc(this.tr("mapLabel"))+'"></canvas>';
   h+='<div class="p24-legend">'+GOODS.map(g=>'<button type="button" class="p24-legend-item" data-good="'+g+'">'+this.dot(g)+esc(this.tr(g))+'</button>').join("")+'</div>';
   h+='<p class="p24-note">'+esc(this.tr("lineNote"))+'</p></section><section><h3>'+this.tr("topRoutes")+'</h3>';
   h+='<p class="p24-note">'+this.tr("shown")+": <b>"+list.length+"</b> · "+this.tr("volume")+": <b>"+this.f(vol,0)+"</b></p>";
   h+='<div class="p24-routes">';
   for(const l of list.slice().reverse().slice(0,12)){
     let dip=this.tr("domestic");
     if(l.crossBorder){
       const flags=[];
       if(l.war)flags.push(this.tr("war"));if(l.embargo)flags.push(this.tr("embargo"));if(l.tradePact)flags.push(this.tr("pact"));
       if(l.relation!==null)flags.push(this.tr("relation")+" "+this.f(l.relation,0));
       dip=flags.join(" · ")||"—";
     }
     if(l.blockaded)dip+=" · "+this.tr("blockade");
     h+='<div class="p24-route"><div>'+this.goodButton(l.good)+'<b>'+this.f(l.volume,1)+'</b></div><div class="p24-route-path">#'+l.fromProv+' → #'+l.toProv+' · '+this.tr(l.isSea?"sea":"land")+' · '+esc(dip)+'</div>';
     if(l.crossBorder)h+='<div class="p24-route-path">'+this.nation(l.fromNation)+' → '+this.nation(l.toNation)+'</div>';
     h+='</div>';
   }
   if(!list.length)h+='<p>'+this.tr("none")+'</p>';
   return h+'</div></section></div><p class="p24-note">'+esc(this.coverage(flows))+'</p>';
 }
 inspectorHtml(){
   const g=this.selectedGood,details=this.getDetails();
   const info=inspectGood(this.data,g,details);
   const row=buildMarket(this.data,this.history,details).find(r=>r.good===g);
   let h='<div class="p24-filters"><select data-filter="inspect" aria-label="'+esc(this.tr("good"))+'">'+this.options(g)+'</select><button type="button" class="p24-action" data-action="trade">'+this.tr("showTrade")+' →</button></div>';
   h+='<div class="p24-kpis">';
   for(const [k,v,d] of [["price",row.price,3],["supply",row.supply,0],["demand",row.demand,0],["stockpile",row.stockpile,0]]){
     h+='<div class="p24-card"><span>'+this.tr(k)+'</span><strong>'+this.f(v,d)+'</strong></div>';
   }
   h+='</div><div class="p24-two">';
   for(const [key,field] of [["producers","production"],["consumers","consumption"]]){
     h+='<section class="p24-card"><h3>'+this.tr(key)+'</h3>';
     const list=info[key],max=list[0]?.[field]||1;
     if(!list.length)h+='<p class="p24-note">'+this.tr("none")+'</p>';
     for(const p of list){
       h+='<div class="p24-rank"><button type="button" class="p24-link" data-province="'+p.id+'">'+this.province(p.id)+'</button><b>'+this.f(p[field],1)+'</b><small>'+this.nation(p.nation)+'</small><div class="p24-bar"><i style="width:'+(100*p[field]/max).toFixed(1)+'%;background:'+GOOD_COLORS[g]+'"></i></div></div>';
     }
     h+='</section>';
   }
   h+='</div><p class="p24-note">'+esc(this.tr("detailCoverage",{n:info.available,total:info.totalProvinces}))+'</p>';
   h+='<section class="p24-card"><h3>'+this.tr("nationTrade")+'</h3><table class="p24-table"><thead><tr>';
   for(const k of ["nation","imports","exports","net","domestic"])h+='<th scope="col" class="p24-col-'+k+'">'+this.tr(k)+'</th>';
   h+='</tr></thead><tbody>';
   for(const n of info.nations){
     h+='<tr><th scope="row">'+this.nation(n.id)+'</th><td>'+this.f(n.imports,1)+'</td><td>'+this.f(n.exports,1)+'</td><td>'+(n.net>0?"+":"")+this.f(n.net,1)+'</td><td>'+this.f(n.domestic,1)+'</td></tr>';
   }
   h+='</tbody></table><p class="p24-note">'+esc(this.tr("netNote"))+'</p><p class="p24-note">'+esc(this.coverage(computeFlows(this.data)))+'</p></section>';
   return h;
 }
 render(){
   this.updateNav();if(!this.activePanel)return;
   const old=this.panel.querySelector(".p24-body"),scroll=old?.scrollTop||0;
   const active=this.doc.activeElement;
   let focus=null;
   if(active && this.panel.contains(active)){
     for(const attr of ["data-filter","data-good","data-province","data-action"]){
       if(active.hasAttribute(attr)){focus="["+attr+'="'+active.getAttribute(attr)+'"]';break;}
     }
   }
   const s=this.data?.snapshot;
   let content='<p>'+this.tr("none")+'</p>';
   if(s){
     content=this.activePanel==="market"?this.marketHtml():this.activePanel==="trade"?this.tradeHtml():this.inspectorHtml();
     if(this.data.mode==="fallback")content='<p class="p24-warning">'+esc(this.tr("fallback"))+'</p>'+content;
   }
   this.panel.innerHTML='<div class="p24-panel-head"><div><h2 id="p24Title">'+esc(this.tr(this.activePanel))+(this.activePanel==="inspector"?" · "+esc(this.tr(this.selectedGood)):"")+'</h2><span class="p24-time">'+(s?esc(this.tr("year")+" "+s.year+" · "+this.tr("tick")+" "+s.tick):"")+'</span></div><button type="button" class="p24-close" data-action="close" aria-label="'+esc(this.tr("close"))+'">×</button></div><div class="p24-body">'+content+'</div>';
   this.layout();
   this.panel.querySelector(".p24-body").scrollTop=scroll;
   if(focus)this.panel.querySelector(focus)?.focus({preventScroll:true});
 }
 layout(){
   if(this.destroyed || !this.activePanel)return;
   const w=this.win.innerWidth,h=this.win.innerHeight,margin=w<=760?6:12;
   let left=margin,right=w-margin,top=margin,bottom=h-margin;
   const stage=this.doc.querySelector(".viewport-wrap");
   if(stage && this.visible(stage)){
     const r=stage.getBoundingClientRect();left=Math.max(left,r.left+margin);right=Math.min(right,r.right-margin);
     top=Math.max(top,r.top+margin);bottom=Math.min(bottom,r.bottom-margin);
   }
   for(const el of this.doc.querySelectorAll("header.topbar,#vpTopHud,#gfxOverlay,#p4ToolsOverlay,[data-p24-top]")){
     if(this.visible(el))top=Math.max(top,el.getBoundingClientRect().bottom+margin);
   }
   const obstacles=[...this.doc.querySelectorAll("#p4MinimapOverlay,#bottomMapToolbar,#minimap,.minimap,[data-p23-obstacle],[data-p24-obstacle]")].filter(el=>this.visible(el)).map(el=>el.getBoundingClientRect());
   const candidates=[[left,right]];
   for(const r of obstacles){
     if(r.left-6-left>=300)candidates.push([left,r.left-6]);
     if(right-r.right-6>=300)candidates.push([r.right+6,right]);
   }
   let best=null;
   for(const [l,r] of candidates){
     let b=bottom;
     for(const o of obstacles)if(Math.min(r,o.right)>Math.max(l,o.left) && o.bottom>top && o.top<b)b=Math.min(b,o.top-6);
     const width=Math.min(1120,r-l),height=Math.max(0,b-top);
     const score=width*height;
     if(!best || score>best.score)best={l:l+(r-l-width)/2,width,height,score};
   }
   Object.assign(this.panel.style,{left:Math.floor(best.l)+"px",top:Math.ceil(top)+"px",width:Math.floor(best.width)+"px",height:Math.floor(best.height)+"px"});
   const canvas=this.panel.querySelector("#p24TradeCanvas");
   if(canvas)drawTradeCanvas(canvas,this.data,this.getDrawList(),this.o.terrain||null);
 }
 destroy(){
   this.hide();this.destroyed=true;this.observer.disconnect();
   for(const off of this.listeners)off();
   this.panel.remove();this.nav.remove();
 }
}
