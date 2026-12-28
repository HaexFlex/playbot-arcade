// Phase 26 map layers and migration arrows. Uses real simulation data only.
import { PHASE26_OVERLAY_IDS, PHASE26_PALETTES, PHASE26_NEUTRAL } from "./phase26_renderer.js";
import {derivedProvinceName} from "./phase29_identity.js";
import { COHORTS } from "./phase26_adapter.js";
import { t, esc, fmt, normalizeLang, readLang } from "./phase26_i18n.js";
import { setPhase26PickerAvailable } from "./phase20_overlays.js";
import { MapEngine } from "./webgl/map_engine.js";

export const PHASE26_LAYERS = Object.freeze(Object.keys(PHASE26_OVERLAY_IDS));
export const CAUSE_COLORS = Object.freeze(["#ffd166","#ff9f43","#ff5d73","#c792ea","#5eead4"]);
const META = {
 age_youth:{min:0,max:1,unit:"fraction",diverging:false},
 age_elderly:{min:0,max:1,unit:"fraction",diverging:false},
 natural_growth:{min:-50,max:50,unit:"per_1000_per_year",diverging:true},
 net_migration_cohorts:{min:-.05,max:.05,unit:"fraction_per_year",diverging:true},
 labor_availability:{min:0,max:1,unit:"fraction",diverging:false}
};
const clamp=x=>Math.max(0,Math.min(1,x));

export function readPhase26Layers(adapter){
 let r=adapter.layers();
 if(r.status==="ok")return r;
 if(r.status!=="missing"||!adapter.supported())return r;
 const a=adapter.all();
 if(a.status!=="ok")return a;
 const base=a.data,provinces=base.enabled?base.provinces:[];
 const tpy=base.ticks_per_year||4;
 const layers=PHASE26_LAYERS.map(name=>{
   const raw=provinces.map(p=>{
     if(!(p.total>0))return null;
     switch(name){
       case "age_youth":return (p.ages[0]+p.ages[1])/p.total;
       case "age_elderly":return p.ages[5]/p.total;
       case "natural_growth":return ((p.births||0)-(p.deaths||0))/p.total*tpy*1000;
       case "net_migration_cohorts":return (p.net_migration||0)/p.total*tpy;
       default:return (p.labor_total||0)/p.total;
     }
   });
   const m=META[name];
   return {id:PHASE26_OVERLAY_IDS[name],name,...m,raw,values:raw.map(v=>v===null?.5:clamp((v-m.min)/(m.max-m.min)))};
 });
 return {status:"ok",data:{...base,layers,derived:true}};
}

export function normalizePhase26Layer(layer){
 const values=new Float32Array(512).fill(.5),populated=new Array(512).fill(false);
 const raw=layer.raw||[];
 const finite=raw.filter(v=>typeof v==="number"&&Number.isFinite(v));
 let min=layer.min,max=layer.max;
 if(layer.diverging){
   // Symmetric scale keeps zero at the center. Use the observed spread for readability.
   const spread=finite.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
   const floor=layer.name==="natural_growth"?5:.005;
   const s=Math.min(layer.max,Math.max(floor,spread));
   min=-s;max=s;
 }else if(finite.length){
   min=Math.min(...finite);max=Math.max(...finite);
   if(max-min<1e-6){const c=min;min=Math.max(0,c-.005);max=Math.min(1,c+.005);}
 }
 for(let i=0;i<Math.min(512,raw.length);i++){
   const v=raw[i];
   if(typeof v!=="number"||!Number.isFinite(v))continue;
   populated[i]=true;
   values[i]=max>min?clamp((v-min)/(max-min)):.5;
 }
 return {name:layer.name,id:layer.id,unit:layer.unit,diverging:Boolean(layer.diverging),values,populated,raw,min,max};
}

const FILTERS=["all","cause0","cause1","cause2","cause3","cause4","selected","cross","land","sea"];
const LIMITS=["auto","5","10","20","all"];
export function filterPhase26Flows(flows,options={},mobile=false){
 const filter=FILTERS.includes(options.filter)?options.filter:"all";
 const valid=(flows||[]).filter(f=>{
   if(!f||!Number.isFinite(Number(f.volume))||Number(f.volume)<=0)return false;
   if(filter.startsWith("cause"))return Number(f.cause)===Number(filter.slice(5));
   if(filter==="selected")return options.selected!==null&&options.selected!==undefined&&(f.from_prov===options.selected||f.to_prov===options.selected);
   if(filter==="cross")return Boolean(f.cross_border);
   if(filter==="land")return !f.is_sea;
   if(filter==="sea")return Boolean(f.is_sea);
   return true;
 }).slice().sort((a,b)=>b.volume-a.volume||a.from_prov-b.from_prov||a.to_prov-b.to_prov);
 const requested=LIMITS.includes(String(options.limit))?String(options.limit):"auto";
 const limit=requested==="auto"?(mobile?5:10):requested==="all"?200:Number(requested);
 const selected=valid.slice(0,limit);
 const max=selected.reduce((m,f)=>Math.max(m,Number(f.volume)),0);
 const maxWidth=mobile?5:7;
 return {flows:selected.map(f=>({...f,width:1.5+(maxWidth-1.5)*Math.sqrt(Number(f.volume)/max)})),total:valid.length,limit};
}

export function phase26ProvinceName(ui,sim,id,lang){
 const world=ui?.viewport?.world;
 const city=(world?.cities||[]).find(c=>Number(c.province)===Number(id));
 const wp=(world?.provinces||[]).find(p=>Number(p?.id)===Number(id));
 const sp=(sim?.snapshot?.provinces||[]).find(p=>Number(p?.id)===Number(id));
 const name=[sp?.name,city?.name,wp?.name].find(v=>typeof v==="string"&&v.trim())||derivedProvinceName(sim,id,lang);
 if(!name)return t(lang,"province")+" #"+id;
 const shown=String(lang||"").toLowerCase().startsWith("en")?name:name.replace(/[\u00df]/g,"ss").replace(/[\u1e9e]/g,"SS");
 return shown+" (#"+id+")";
}

export function attachPhase26Overlays(ui,sim,adapter,panelController){
 const doc=document,win=window;
 const v=ui?.viewport;
 if(!v)return null;
 const supported=adapter.supported();
 setPhase26PickerAvailable(supported);
 const NS=["http:","","www.w3.org","2000","svg"].join("/");
 const svg=doc.createElementNS(NS,"svg");
 svg.id="p26Arrows";
 svg.setAttribute("aria-label","");
 svg.setAttribute("role","group");
 svg.style.display="none";
 const box=doc.createElement("aside");box.id="p26MapLegend";box.hidden=true;
 const tip=doc.createElement("div");tip.id="p26ArrowTip";tip.hidden=true;tip.setAttribute("role","tooltip");
 doc.body.append(svg,box,tip);

 const LEGEND_KEY="playbot-inselkronik-legend";
 let legendPreference=null;
 try{const saved=win.localStorage.getItem(LEGEND_KEY);if(saved==="collapsed"||saved==="expanded")legendPreference=saved;}catch{}
 const isCollapsed=()=>legendPreference?legendPreference==="collapsed":win.innerWidth<=600;
 box.setAttribute("aria-label",t(normalizeLang(ui.lang)||readLang(win),"legendLabel"));
 const POSITION_KEY="playbot-inselkronik-legend-position";
 function parsePosition(value){
   try{const p=JSON.parse(value);return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1?{x:p.x,y:p.y}:null;}catch{return null;}
 }
 let legendPosition=null,legendBounds=null;
 try{legendPosition=parsePosition(win.localStorage.getItem(POSITION_KEY));}catch{}
 function savePosition(){
   try{if(legendPosition)win.localStorage.setItem(POSITION_KEY,JSON.stringify(legendPosition));else win.localStorage.removeItem(POSITION_KEY);}catch{}
 }
 const state={arrows:false,filter:"all",limit:"auto"};
 let lang=normalizeLang(ui.lang)||readLang(win);
 const tr=(k,vars)=>t(lang,k,vars),E=(k,vars)=>esc(tr(k,vars));
 const mobile=()=>win.innerWidth<=760;
 let layerData=null,layerStatus="disabled",layerError="",flows=[],allFlows=[],flowTotal=0,flowStatus="disabled";
 let lastKey="",lastHtml="",lastGeometry="",lastEngine=null,geometry=[],previousLegacy=null,legacyEngine=null;
 let raf=0,destroyed=false,hovered=-1,pinned=-1;
 const motion=win.matchMedia?.("(prefers-reduced-motion: reduce)");

 function selected(){
   const s=v.selectedProv;
   if(s===null||s===undefined||Number(s)<0)return null;
   return Number(s);
 }
 function save(){
   ui.layout=ui.layout||{};
   ui.layout.phase26={...(ui.layout.phase26||{}),map:{arrows:state.arrows,filter:state.filter,limit:state.limit}};
   ui._saveLayout?.();
 }
 function load(restoreArrows=false){
   const p=ui.layout?.phase26?.map||{};
   state.filter=FILTERS.includes(p.filter)?p.filter:"all";
   state.limit=LIMITS.includes(String(p.limit))?String(p.limit):"auto";
   if(restoreArrows)setArrows(Boolean(p.arrows),false);
   sync(true);
 }
 function hideLegacy(){
   const e=v.engine;
   if(previousLegacy===null){
     previousLegacy=Boolean(v.getShowMigrationFlows?.());
     legacyEngine=e;
   }
   if(e){
     if(legacyEngine!==e)legacyEngine=e;
     if(e.showMigrationFlows){
       previousLegacy=true;
       originalLegacy.call(e,false);
     }
   }
 }
 function restoreLegacy(){
   if(previousLegacy===null)return;
   const restore=previousLegacy;
   previousLegacy=null;legacyEngine=null;
   v.setShowMigrationFlows?.(restore);
 }
 // Keep legacy arrows hidden if another subsystem reapplies its settings.
 const proto=MapEngine.prototype;
 const originalLegacy=proto.setShowMigrationFlows;
 const legacyWrapper=function(enabled){
   if(state.arrows&&this===v.engine){
     previousLegacy=Boolean(enabled);
     return originalLegacy.call(this,false);
   }
   return originalLegacy.call(this,enabled);
 };
 proto.setShowMigrationFlows=legacyWrapper;

 function setArrows(on,persist=true){
   on=Boolean(on);
   if(on!==state.arrows){
     state.arrows=on;
     if(on)hideLegacy();else restoreLegacy();
   }
   hovered=-1;pinned=-1;tip.hidden=true;
   if(persist)save();
   sync(true);
   return state.arrows;
 }

 const fallback=!v.engine&&v.rendererMode==="canvas2d"&&typeof v._rebuildRaster2D==="function";
 let originalRaster=null,hadRaster=false,raster=null;
 if(fallback){
   originalRaster=v._rebuildRaster2D;hadRaster=Object.prototype.hasOwnProperty.call(v,"_rebuildRaster2D");
   raster=function(...args){
     const name=this.overlay;
     if(!PHASE26_LAYERS.includes(name))return originalRaster.apply(this,args);
     let result;
     this.overlay="terrain";
     try{result=originalRaster.apply(this,args);}finally{this.overlay=name;}
     const s=this.snapshot;
     if(!s||!this.imgData)return result;
     const data=this.imgData.data,palette=PHASE26_PALETTES[name];
     const colors=Array.from({length:512},(_,pid)=>{
       if(!layerData||layerData.name!==name||!layerData.populated[pid])return PHASE26_NEUTRAL.map(c=>c*255);
       const z=layerData.values[pid],i=z<.5?0:1,u=z<.5?z*2:(z-.5)*2;
       return palette[i].map((c,k)=>(c+(palette[i+1][k]-c)*u)*255);
     });
     for(let idx=0;idx<s.mapW*s.mapH;idx++){
       const pid=s.provinceIdMap[idx];
       if(pid===0xFFFF||pid>=s.provinces.length||pid>=512)continue;
       const shade=s.borderMask?.[idx]>0?.58:1;
       for(let k=0;k<3;k++)data[idx*4+k]=Math.round(colors[pid][k]*shade);
     }
     this.offCtx.putImageData(this.imgData,0,0);
     return result;
   };
   v._rebuildRaster2D=raster;
 }

 function formatValue(value,d){
   if(d.unit==="per_1000_per_year")return fmt(value,lang,Math.abs(value)<10?1:0,true);
   const p=value*100;
   return fmt(p,lang,Math.abs(p)<10?1:0,d.diverging)+" %";
 }
 function options(values,current){
   return values.map(([value,label])=>'<option value="'+esc(value)+'"'+(String(value)===String(current)?" selected":"")+'>'+esc(label)+'</option>').join("");
 }
 function filterLabel(f){
   if(f.startsWith("cause"))return tr(f);
   return tr({all:"mapAllCauses",selected:"mapSelected",cross:"mapCross",land:"mapLandOnly",sea:"mapSeaOnly"}[f]);
 }
 function renderBox(){
   const current=v.overlay,active=PHASE26_LAYERS.includes(current);
   if(!active&&!state.arrows){box.hidden=true;lastHtml="";return;}
   let html="";
   if(active){
     html+='<section class="p26-map-layer"><div class="p26-map-head"><strong>'+E("map_"+current)+'</strong><button type="button" data-p26-map="close-layer" aria-label="'+E("close")+'">×</button></div>';
     if(layerStatus==="ok"&&layerData){
       const d=layerData;
       const colors=PHASE26_PALETTES[current].map(c=>"rgb("+c.map(x=>Math.round(x*255)).join(",")+")").join(",");
       const unit=d.unit==="per_1000_per_year"?tr("mapGrowthUnit"):d.unit==="fraction_per_year"?tr("mapMigrationUnit"):tr("mapShareUnit");
       const lo=d.diverging&&d.raw.some(x=>x!==null&&x<d.min)?"≤ ":"";
       const hi=d.diverging&&d.raw.some(x=>x!==null&&x>d.max)?"≥ ":"";
       html+='<div class="p26-map-unit">'+esc(unit)+'</div><div class="p26-map-bar" style="background:linear-gradient(90deg,'+colors+')"></div>'+
        '<div class="p26-map-range"><span>'+lo+esc(formatValue(d.min,d))+'</span>'+(d.diverging?'<span>0</span>':"")+'<span>'+hi+esc(formatValue(d.max,d))+'</span></div>'+
        '<div class="p26-map-foot"><span><i class="p26-neutral"></i>'+E("empty")+'</span><span>'+E("mapRelative")+'</span></div>';
     }else{
       html+='<p class="p26-map-message" data-p26-map-status="'+layerStatus+'">'+esc(layerStatus==="missing"?tr("needs"):layerStatus==="error"?tr("error")+": "+layerError:tr("mapDisabled"))+'</p>';
       if(layerStatus==="disabled")html+='<button type="button" class="p26-map-action" data-p26-map="enable">'+E("mapEnable")+'</button>';
     }
     html+='<button type="button" class="p26-map-action" data-p26-map="toggle" aria-pressed="'+state.arrows+'">'+E(state.arrows?"mapHideArrows":"mapShowArrows")+'</button></section>';
   }
   if(state.arrows){
     html+='<section class="p26-map-arrows" aria-label="'+E("mapArrows")+'"><div class="p26-map-head"><strong>'+E("mapArrows")+'</strong>'+
       (active?"":'<button type="button" data-p26-map="toggle" aria-label="'+E("mapHideArrows")+'">×</button>')+'</div>';
     if(flowStatus!=="ok"){
       html+='<p class="p26-map-message">'+E(flowStatus==="missing"?"needs":flowStatus==="error"?"error":"mapDisabled")+'</p>';
       if(flowStatus==="disabled"&&!active)html+='<button type="button" class="p26-map-action" data-p26-map="enable">'+E("mapEnable")+'</button>';
     }else{
       html+='<div class="p26-map-filters"><select id="p26ArrowFilter" aria-label="'+E("mapFilter")+'">'+options(FILTERS.map(f=>[f,filterLabel(f)]),state.filter)+'</select>'+
        '<select id="p26ArrowLimit" aria-label="'+E("mapCount")+'">'+options([["auto",tr("mapAuto",{n:mobile()?5:10})],["5","Top 5"],["10","Top 10"],["20","Top 20"],["all",tr("mapAll200")]],state.limit)+'</select></div>';
       const causes=[...new Set(flows.map(f=>Number(f.cause)))].sort((a,b)=>a-b);
       html+='<div class="p26-map-causes">'+causes.map(c=>'<span><i style="background:'+(CAUSE_COLORS[c]||"#fff")+'"></i>'+E("cause"+c)+'</span>').join("")+'</div>';
       html+='<div class="p26-map-foot"><span>'+E("mapArrowCount",{n:flows.length,total:flowTotal})+'</span><span>'+E("mapRoutes")+'</span></div>';
       if(!flows.length)html+='<p class="p26-map-message">'+E(state.filter==="selected"&&selected()===null?"mapSelectProvince":"mapNoFlows")+'</p>';
     }
     html+='</section>';
   }
   const collapsed=isCollapsed();
   const toggleLabel=E(collapsed?"legendShow":"legendHide");
   const summary=collapsed?'<span class="p26-legend-summary">'+E(active?"map_"+current:"mapArrows")+'</span>':"";
   const toggle='<button type="button" id="p26LegendToggle" title="'+E("legendDrag")+'" data-p26-map="collapse" aria-expanded="'+(!collapsed)+'" aria-controls="p26LegendContent">'+
     '<span aria-hidden="true">'+(collapsed?"▸":"▾")+'</span> <span>'+toggleLabel+'</span>'+summary+'</button>';
   html=html.replace(/<div class="p26-map-head"><strong>/g,'<div class="p26-map-head"><strong class="p26-legend-grip" title="'+E("legendDrag")+'">');
   if(collapsed){
     html='<div class="p26-legend-togglebar">'+toggle+'</div><div id="p26LegendContent" class="p26-legend-content" hidden>'+html+'</div>';
   }else{
     // Put the collapse control in the existing title row to save map space.
     const marker='<div class="p26-map-head"><strong>';
     const start=html.indexOf(marker);
     const end=html.indexOf('</strong>',start)+'</strong>'.length;
     html=html.slice(0,end)+toggle+html.slice(end);
     html='<div id="p26LegendContent" class="p26-legend-content">'+html+'</div>';
   }
   box.classList.toggle("p26-two-cols",!collapsed&&active&&state.arrows&&win.innerWidth>760&&(doc.querySelector(".viewport-wrap")?.getBoundingClientRect().width||win.innerWidth)>=560);
   box.classList.toggle("p26-collapsed",collapsed);
   box.setAttribute("aria-label",tr("legendLabel"));
   box.lang=lang;
   box.dataset.overlay=active?current:"";
   box.hidden=false;
   if(html!==lastHtml){
     const focus=doc.activeElement;
     const focusId=focus&&box.contains(focus)?focus.id:null;
     const action=focus&&box.contains(focus)?focus.dataset?.p26Map:null;
     box.innerHTML=html;lastHtml=html;
     if(focusId)doc.getElementById(focusId)?.focus({preventScroll:true});
     else if(action)box.querySelector('[data-p26-map="'+action+'"]')?.focus({preventScroll:true});
   }
   layout();
 }

 function layout(){
   if(box.hidden)return;
   const W=win.innerWidth,H=win.innerHeight,m=mobile(),edge=m?6:10,gap=6;
   const rect=el=>{
     if(!el||el.hidden)return null;
     const cs=win.getComputedStyle(el);
     if(cs.display==="none"||cs.visibility==="hidden"||Number(cs.opacity)===0)return null;
     const r=el.getBoundingClientRect();
     return r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<H&&r.left<W?r:null;
   };
   const area=rect(doc.querySelector(".viewport-wrap"))||{left:0,top:0,right:W,bottom:H};
   const minX=Math.max(edge,area.left+edge),maxX=Math.min(W-edge,area.right-edge);
   const minY=Math.max(edge,area.top+edge),maxY=Math.min(H-edge,area.bottom-edge);
   const collapsed=isCollapsed();
   const canvasRect=(v.canvas||doc.getElementById("mapCanvas"))?.getBoundingClientRect();
   const mapArea=canvasRect&&canvasRect.width>0&&canvasRect.height>0?canvasRect:area;
   const cx=(mapArea.left+mapArea.right)/2,cy=(mapArea.top+mapArea.bottom)/2;
   const cw=Math.max(20,(mapArea.right-mapArea.left)*.06),ch=Math.max(16,(mapArea.bottom-mapArea.top)*.03);
   const center={left:cx-cw,right:cx+cw,top:cy-ch,bottom:cy+ch};
   const wide=box.classList.contains("p26-two-cols");
   const width=Math.max(120,Math.min(m?Math.max(260,maxX-minX):wide?Math.max(290,maxX-minX):330,maxX-minX));
   box.style.width=collapsed?"max-content":Math.round(width)+"px";
   box.style.maxWidth=Math.max(80,Math.round(maxX-minX))+"px";
   // Keep the expanded legend within the upper or lower half of the map.
   const half=Math.max(cy-ch-minY,maxY-(cy+ch));
   const limit=Math.max(100,Math.min(maxY-minY,half));
   box.style.maxHeight=Math.round(limit)+"px";
   const b0=box.getBoundingClientRect(),w=b0.width,h=b0.height;
   legendBounds={minX,minY,maxX:Math.max(minX,maxX-w),maxY:Math.max(minY,maxY-h)};
   if(legendPosition){
     box.style.left=Math.round(minX+legendPosition.x*(legendBounds.maxX-minX))+"px";
     box.style.top=Math.round(minY+legendPosition.y*(legendBounds.maxY-minY))+"px";
     return;
   }
   const obstacles=[...doc.querySelectorAll("#bottomBar,.status-strip,.status-pill,.vp-overlay,#vpTopHud,#gfxOverlay,#p4ToolsOverlay,#p24TopbarSlot,.topbar,#p25MapLegend,.hover-pill,[data-uiv22-root] > nav,[data-uiv22-root] > header,[id*='minimap' i],[class*='minimap' i],#zoomOutBtn,#zoomInBtn")]
     .map(rect).filter(r=>r&&r.width*r.height<W*H*.6);
   const xs=[minX,Math.max(minX,maxX-w)],ys=[minY,Math.max(minY,maxY-h)];
   for(const r of obstacles){ys.push(r.bottom+gap,r.top-gap-h);xs.push(r.right+gap,r.left-gap-w);}
   ys.push(center.top-gap-h,center.bottom+gap);
   const points=[];
   const provinces=sim.snapshot?.provinces||[];
   const stride=Math.max(1,Math.ceil(provinces.length/80));
   for(let i=0;i<provinces.length;i+=stride){
     const q=project(provinces[i].id??i);
     if(q&&canvasRect)points.push([canvasRect.left+q[0],canvasRect.top+q[1],1]);
   }
   for(const g of geometry){
     if(!g)continue;
     for(let i=0;i<g.points.length;i+=4)points.push([g.left+g.points[i][0],g.top+g.points[i][1],3]);
   }
   const intersection=(x,y,r,pad=0)=>Math.max(0,Math.min(x+w,r.right+pad)-Math.max(x,r.left-pad))*Math.max(0,Math.min(y+h,r.bottom+pad)-Math.max(y,r.top-pad));
   let best=null;
   for(const x of [...new Set(xs)])for(const y of [...new Set(ys)]){
     if(x<minX-.5||y<minY-.5||x+w>maxX+.5||y+h>maxY+.5)continue;
     let overlap=0;
     for(const r of obstacles)overlap+=intersection(x,y,r,3);
     let covered=0;
     for(const q of points)if(q[0]>=x-4&&q[0]<=x+w+4&&q[1]>=y-4&&q[1]<=y+h+4)covered+=q[2];
     // Wide desktop legends use the open water above the island; others prefer the lower edge.
     const score=intersection(x,y,center)*100000+overlap*100000+covered*180+(wide?y-minY:maxY-h-y)*2+(x-minX);
     if(!best||score<best.score)best={x,y,score};
   }
   if(!best)best={x:minX,y:Math.max(minY,maxY-h)};
   box.style.left=Math.round(best.x)+"px";box.style.top=Math.round(best.y)+"px";
 }

 function tooltipText(f){
   const people=n=>fmt(n,lang,0);
   const ages=(f.by_age||[]).map((n,i)=>COHORTS[i]+": "+people(n)).join(" · ");
   const causes=(f.components||[]).map((n,i)=>({n:Number(n),i})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n||a.i-b.i).slice(0,3).map(x=>tr("cause"+x.i)).join(", ");
   return phase26ProvinceName(ui,sim,f.from_prov,lang)+" → "+phase26ProvinceName(ui,sim,f.to_prov,lang)+"\n"+
     people(f.volume)+" "+tr("people")+" · "+tr(f.is_sea?"sea":"land")+"\n"+
     tr("age")+": "+ages+"\n"+tr("mapCauses")+": "+(causes||tr("cause"+f.cause));
 }
 function showTip(i){
   const g=geometry[i];
   if(!g||!state.arrows){tip.hidden=true;return;}
   const lines=tooltipText(g.flow).split("\n");
   tip.innerHTML=lines.map((l,j)=>j===0?"<strong>"+esc(l)+"</strong>":"<div>"+esc(l)+"</div>").join("");
   tip.lang=lang;tip.hidden=false;
   const r=tip.getBoundingClientRect();
   const x=Math.max(6,Math.min(win.innerWidth-r.width-6,g.left+g.mid[0]+10));
   let y=g.top+g.mid[1]-r.height-10;
   if(y<6)y=g.top+g.mid[1]+12;
   tip.style.left=Math.round(x)+"px";tip.style.top=Math.round(Math.max(6,Math.min(win.innerHeight-r.height-6,y)))+"px";
 }

 function project(id){
   const canvas=v.canvas||doc.getElementById("mapCanvas");
   if(!canvas)return null;
   const r=canvas.getBoundingClientRect(),e=v.engine;
   if(e){
     const a=e._provAnchor?.(id);
     if(!a)return null;
     const y=Math.max(0,Number(e.heightAt?.(a.x,a.z))||0)+1.5;
     const p=e.project(a.x,y,a.z);
     if(!p)return null;
     return [p[0]*r.width/(e.cssW||r.width),p[1]*r.height/(e.cssH||r.height)];
   }
   const p=(sim.snapshot?.provinces||[])[id];
   if(!p||!v.cam)return null;
   return [(p.cx-v.cam.x)*v.cam.zoom+r.width/2,(p.cy-v.cam.y)*v.cam.zoom+r.height/2];
 }

 function draw(force=false){
   if(!state.arrows){
     if(svg.style.display!=="none"){svg.style.display="none";svg.replaceChildren();}
     geometry=[];lastGeometry="";tip.hidden=true;return;
   }
   const canvas=v.canvas||doc.getElementById("mapCanvas");
   if(!canvas)return;
   const r=canvas.getBoundingClientRect();
   const projected=flows.map(f=>[project(f.from_prov),project(f.to_prov)]);
   let key=r.left+"|"+r.top+"|"+r.width+"|"+r.height+"|"+lang;
   for(const pair of projected)for(const p of pair)key+=p?"|"+Math.round(p[0]*10)+","+Math.round(p[1]*10):"|-";
   if(!force&&key===lastGeometry)return;
   lastGeometry=key;
   Object.assign(svg.style,{display:"block",left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
   svg.setAttribute("viewBox","0 0 "+Math.max(1,r.width)+" "+Math.max(1,r.height));
   svg.setAttribute("aria-label",tr("mapArrows"));
   svg.classList.toggle("p26-reduced-motion",Boolean(motion?.matches));
   const focused=doc.activeElement?.closest?.("#p26Arrows [data-arrow]");
   const focusIndex=focused?focused.getAttribute("data-arrow"):null;
   geometry=[];
   let html="";
   flows.forEach((f,i)=>{
     const [a,b]=projected[i];
     if(!a||!b)return;
     const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
     if(len<.5)return;
     const bend=Math.min(mobile()?22:38,Math.max(len*.22,Math.min(8,len*.4)));
     const c=[(a[0]+b[0])/2-dy/len*bend,(a[1]+b[1])/2+dx/len*bend];
     const tx=b[0]-c[0],ty=b[1]-c[1],tl=Math.hypot(tx,ty)||1,ux=tx/tl,uy=ty/tl;
     const head=Math.min(len*.45,(mobile()?8:10)+f.width*.8);
     const end=[b[0]-ux*head*.65,b[1]-uy*head*.65];
     const base=[b[0]-ux*head,b[1]-uy*head];
     const half=Math.max(4,head*.55);
     const color=CAUSE_COLORS[f.cause]||"#ffffff";
     const n=x=>x.toFixed(1);
     const d="M"+n(a[0])+","+n(a[1])+" Q"+n(c[0])+","+n(c[1])+" "+n(end[0])+","+n(end[1]);
     const triangle=[b,[base[0]-uy*half,base[1]+ux*half],[base[0]+uy*half,base[1]-ux*half]].map(p=>n(p[0])+","+n(p[1])).join(" ");
     const points=[];
     for(let k=0;k<=16;k++){
       const u=k/16,q=1-u;
       points.push([q*q*a[0]+2*q*u*c[0]+u*u*b[0],q*q*a[1]+2*q*u*c[1]+u*u*b[1]]);
     }
     geometry[i]={flow:f,points,mid:points[8],left:r.left,top:r.top};
     const label=tooltipText(f);
     html+='<g class="p26-arrow" data-arrow="'+i+'" data-from="'+f.from_prov+'" data-to="'+f.to_prov+'" data-cause="'+f.cause+'" data-sea="'+(f.is_sea?"1":"0")+'" tabindex="0" role="button" aria-label="'+esc(label.replace(/\n/g,", "))+'">'+
       '<title>'+esc(label)+'</title>'+
       '<path class="p26-arrow-outline" d="'+d+'" stroke-width="'+(f.width+3).toFixed(2)+'"/>'+
       '<path class="p26-arrow-line'+(f.is_sea?" sea":"")+'" d="'+d+'" stroke="'+color+'" stroke-width="'+f.width.toFixed(2)+'"/>'+
       '<polygon points="'+triangle+'" fill="'+color+'" stroke="#101820" stroke-width="1" stroke-linejoin="round"/>'+
       '<circle cx="'+n(a[0])+'" cy="'+n(a[1])+'" r="2.5" fill="'+color+'" stroke="#101820" stroke-width="1"/></g>';
   });
   svg.innerHTML=html;
   if(focusIndex!==null)svg.querySelector('[data-arrow="'+focusIndex+'"]')?.focus({preventScroll:true});
   const active=pinned>=0?pinned:hovered;
   if(active>=0)showTip(active);else tip.hidden=true;
 }

 function loop(){
   raf=0;
   if(destroyed||!state.arrows)return;
   draw();
   raf=win.requestAnimationFrame(loop);
 }

 function sync(force=false){
   if(destroyed)return;
   lang=normalizeLang(ui.lang)||lang;
   const current=v.overlay,active=PHASE26_LAYERS.includes(current)?current:null;
   if(state.arrows)hideLegacy();
   if(!active&&!state.arrows){
     box.hidden=true;lastKey="";layerData=null;
     if(svg.style.display!=="none")draw(true);
     return;
   }
   // Mode is read directly so toggling generations updates the map immediately.
   const mode=supported?adapter.mode():-1;
   const key=[isCollapsed(),active,state.arrows,state.filter,state.limit,state.filter==="selected"?selected():"",lang,mobile(),mode,sim.worldRevision,sim.handle,sim.snapshot?.tick].join("|");
   const changed=force||key!==lastKey||v.engine!==lastEngine||sim.snapshot!==lastSnapshot;
   if(!changed)return;
   const dataChanged=force||!lastKey||key!==lastKey||sim.snapshot!==lastSnapshot||v.engine!==lastEngine;
   lastKey=key;lastEngine=v.engine;lastSnapshot=sim.snapshot;
   if(!dataChanged)return;

   if(active){
     let r;
     try{r=readPhase26Layers(adapter);}catch(e){r={status:"error",error:String(e?.message||e)};}
     const l=r.status==="ok"&&r.data.enabled?r.data.layers.find(x=>x.name===active):null;
     layerStatus=l?"ok":r.status==="ok"?"disabled":r.status;
     layerError=r.error||"";
     layerData=l?normalizePhase26Layer(l):null;
     v.engine?.setPhase26OverlayData?.(active,layerData?.values||new Float32Array(512),layerData?.populated||[]);
     if(fallback){v._dirtyRaster=true;v.render();}
   }else layerData=null;

   if(state.arrows){
     if(!supported){flowStatus="missing";allFlows=[];}
     else if(mode!==1){flowStatus="disabled";allFlows=[];}
     else{
       const m=adapter.migration("world",-1,0);
       flowStatus=m.status;allFlows=m.status==="ok"?(m.data.flows||[]):[];
     }
     const result=filterPhase26Flows(allFlows,{filter:state.filter,limit:state.limit,selected:selected()},mobile());
     flows=result.flows;flowTotal=result.total;
     hovered=-1;pinned=-1;
     draw(true);
     if(!raf)raf=win.requestAnimationFrame(loop);
   }else draw(true);
   renderBox();
 }
 let lastSnapshot=null;

 function show(name){
   if(!PHASE26_LAYERS.includes(name))return false;
   panelController?.close?.();
   if(!supported){ui.showToast?.(tr("needs"));return false;}
   ui.setOverlay(name);sync(true);
   return v.overlay===name;
 }
 function enable(){
   if(ui.restoreBusy||sim._p26Import){ui.showToast?.(tr("busy"));return;}
   try{
     adapter.setMode(1);
     ui.viewport?.loadSnapshot?.(sim.snapshot);ui.updateLiveViews?.();
     panelController?.refresh?.();
   }catch(e){ui.showToast?.(String(e?.message||e));}
   sync(true);
 }
 let drag=null,suppressDragClick=false;
 function setPosition(x,y){
   if(!legendBounds)return;
   const b=legendBounds,clamp=v=>Math.max(0,Math.min(1,v));
   legendPosition={x:b.maxX>b.minX?clamp((x-b.minX)/(b.maxX-b.minX)):0,y:b.maxY>b.minY?clamp((y-b.minY)/(b.maxY-b.minY)):0};
   layout();
 }
 box.addEventListener("pointerdown",e=>{
   suppressDragClick=false;
   if(e.button!==0||e.isPrimary===false)return;
   const grip=e.target.closest(".p26-legend-grip")||(isCollapsed()?e.target.closest("#p26LegendToggle"):null);
   if(!grip||!box.contains(grip))return;
   const r=box.getBoundingClientRect();
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top,moved:false};
 });
 const onDragMove=e=>{
   if(!drag||e.pointerId!==drag.id)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.moved&&Math.hypot(dx,dy)<5)return;
   drag.moved=true;
   box.classList.add("p26-dragging");
   setPosition(drag.left+dx,drag.top+dy);
   if(e.cancelable)e.preventDefault();
 };
 const onDragEnd=e=>{
   if(!drag||e.pointerId!==drag.id)return;
   if(drag.moved){savePosition();suppressDragClick=true;}
   drag=null;box.classList.remove("p26-dragging");
 };
 win.addEventListener("pointermove",onDragMove,{passive:false});
 win.addEventListener("pointerup",onDragEnd);
 win.addEventListener("pointercancel",onDragEnd);
 box.addEventListener("dblclick",e=>{
   if(!e.target.closest(".p26-legend-grip"))return;
   legendPosition=null;savePosition();layout();
 });
 box.addEventListener("keydown",e=>{
   if(!e.altKey||e.ctrlKey||e.metaKey||e.target.id!=="p26LegendToggle")return;
   const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(delta){
     const r=box.getBoundingClientRect(),step=e.shiftKey?40:10;
     setPosition(r.left+delta[0]*step,r.top+delta[1]*step);savePosition();
   }else if(e.key==="Home"){legendPosition=null;savePosition();layout();}
   else return;
   e.preventDefault();e.stopPropagation();
 });
 box.addEventListener("click",e=>{
   if(suppressDragClick&&e.detail!==0){suppressDragClick=false;e.preventDefault();e.stopImmediatePropagation();return;}
   suppressDragClick=false;
   const b=e.target.closest("[data-p26-map]");if(!b)return;
   switch(b.dataset.p26Map){
     case "collapse":{
       legendPreference=isCollapsed()?"expanded":"collapsed";
       try{win.localStorage.setItem(LEGEND_KEY,legendPreference);}catch{}
       box.scrollTop=0;
       sync(true);
       break;
     }
     case "close-layer":ui.setOverlay("terrain");sync(true);break;
     case "toggle":setArrows(!state.arrows);break;
     case "enable":enable();break;
   }
 });
 box.addEventListener("change",e=>{
   if(e.target.id==="p26ArrowFilter")state.filter=e.target.value;
   else if(e.target.id==="p26ArrowLimit")state.limit=e.target.value;
   else return;
   save();sync(true);
 });
 for(const el of [box,svg])el.addEventListener("keydown",e=>{
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k")return;
   if(el===svg){
     const g=e.target.closest?.("[data-arrow]");
     if(g&&(e.key==="Enter"||e.key===" ")){
       e.preventDefault();e.stopPropagation();
       choose(Number(g.getAttribute("data-arrow")));return;
     }
   }
   if(e.key==="Escape"&&!tip.hidden){pinned=-1;hovered=-1;tip.hidden=true;}
   e.stopPropagation();
 });

 function choose(i){
   const f=flows[i];if(!f)return;
   v.setSelectedProvince(f.to_prov);
   ui.renderProvinceInspector?.();
   pinned=flows[i]===f?i:flows.findIndex(x=>x.from_prov===f.from_prov&&x.to_prov===f.to_prov);
   sync();
   if(pinned>=0)showTip(pinned);
 }
 function hit(clientX,clientY){
   if(!state.arrows)return -1;
   let best=-1,bestDistance=mobile()?12:8;
   geometry.forEach((g,i)=>{
     if(!g)return;
     const x=clientX-g.left,y=clientY-g.top;
     for(let k=1;k<g.points.length;k++){
       const a=g.points[k-1],b=g.points[k],dx=b[0]-a[0],dy=b[1]-a[1];
       const l=dx*dx+dy*dy;
       const u=l?clamp(((x-a[0])*dx+(y-a[1])*dy)/l):0;
       const d=Math.hypot(x-a[0]-u*dx,y-a[1]-u*dy);
       if(d<=bestDistance){bestDistance=d;best=i;}
     }
   });
   return best;
 }
 let down=null,pending=-1;
 const canvas=v.canvas||doc.getElementById("mapCanvas");
 const onDown=e=>{down={x:e.clientX,y:e.clientY,button:e.button};pending=-1;};
 const onMove=e=>{
   if(!state.arrows)return;
   if(e.buttons){hovered=-1;if(pinned<0)tip.hidden=true;return;}
   const i=hit(e.clientX,e.clientY);
   if(i!==hovered){hovered=i;if(i>=0){pinned=-1;showTip(i);}else if(pinned<0)tip.hidden=true;}
 };
 const onUp=e=>{
   pending=-1;
   if(!state.arrows||!down||e.button!==0||v.engine?.brush?.active)return;
   if(Math.hypot(e.clientX-down.x,e.clientY-down.y)<5)pending=hit(e.clientX,e.clientY);
   down=null;
   if(pending>=0){
     const i=pending;
     // Apply after the engine has handled the same pointer event.
     win.setTimeout(()=>{
       if(pending===i){
         pending=-1;
         choose(i);
       }
     },0);
   }
 };
 const originalSelect=proto.selectProvince;
 const selectWrapper=function(id,notify=true){
   if(this===v.engine&&state.arrows&&pending>=0&&notify){
     const i=pending;pending=-1;
     const f=flows[i];
     if(f){
       const result=originalSelect.call(this,f.to_prov,notify);
       queueMicrotask(()=>{
         sync();
         const j=flows.findIndex(x=>x.from_prov===f.from_prov&&x.to_prov===f.to_prov);
         pinned=j;if(j>=0)showTip(j);
       });
       return result;
     }
   }
   return originalSelect.call(this,id,notify);
 };
 proto.selectProvince=selectWrapper;
 const onLeave=()=>{hovered=-1;if(pinned<0)tip.hidden=true;};
 if(canvas){
   canvas.addEventListener("pointerdown",onDown,true);
   canvas.addEventListener("pointermove",onMove);
   canvas.addEventListener("pointerup",onUp,true);
   canvas.addEventListener("pointerleave",onLeave);
 }
 svg.addEventListener("focusin",e=>{const g=e.target.closest?.("[data-arrow]");if(g)showTip(Number(g.getAttribute("data-arrow")));});
 svg.addEventListener("focusout",()=>{if(pinned<0&&hovered<0)tip.hidden=true;});

 // Old WASM: keep the existing 47 layers and disable the new ones.
 function availability(){
   for(const name of PHASE26_LAYERS){
     for(const b of doc.querySelectorAll('button[data-overlay="'+name+'"]')){
       b.disabled=!supported;b.hidden=!supported;
     }
   }
   doc.querySelector("#p20OverlayMenuBtn")?.dispatchEvent(new Event("p26-availability"));
 }
 availability();

 const originalSet=v.setOverlay;
 const setWrapper=function(id,...rest){
   if(!supported&&PHASE26_LAYERS.includes(id))return;
   const result=originalSet.call(this,id,...rest);
   sync(PHASE26_LAYERS.includes(this.overlay));
   return result;
 };
 v.setOverlay=setWrapper;

 const onResize=()=>{sync(true);layout();draw(true);};
 const onStorage=e=>{
   if(e.key===POSITION_KEY||e.key===null){legendPosition=parsePosition(e.newValue);layout();}
   if(e.key!==LEGEND_KEY&&e.key!==null)return;
   legendPreference=e.newValue==="collapsed"||e.newValue==="expanded"?e.newValue:null;
   sync(true);
 };
 win.addEventListener("storage",onStorage);
 const onMotion=()=>draw(true);
 win.addEventListener("resize",onResize);
 motion?.addEventListener?.("change",onMotion);
 let layoutTick=0;
 const timer=win.setInterval(()=>{
   sync();
   if(!box.hidden&&++layoutTick%3===0)layout();
 },400);

 load(false);
 return {
   show,sync,setArrows,load,state,
   toggle(){return setArrows(!state.arrows);},
   refugees(){state.filter="cause2";setArrows(true,false);save();sync(true);},
   get data(){return layerData;},
   get flows(){return flows;},
   setLang(l){lang=normalizeLang(l)||lang;sync(true);},
   destroy(){
     destroyed=true;clearInterval(timer);if(raf)cancelAnimationFrame(raf);
     state.arrows=false;restoreLegacy();
     if(proto.setShowMigrationFlows===legacyWrapper)proto.setShowMigrationFlows=originalLegacy;
     if(proto.selectProvince===selectWrapper)proto.selectProvince=originalSelect;
     if(v.setOverlay===setWrapper)v.setOverlay=originalSet;
     if(raster&&v._rebuildRaster2D===raster){if(hadRaster)v._rebuildRaster2D=originalRaster;else delete v._rebuildRaster2D;}
     if(canvas){
       canvas.removeEventListener("pointerdown",onDown,true);canvas.removeEventListener("pointermove",onMove);
       canvas.removeEventListener("pointerup",onUp,true);canvas.removeEventListener("pointerleave",onLeave);
     }
     win.removeEventListener("pointermove",onDragMove);win.removeEventListener("pointerup",onDragEnd);win.removeEventListener("pointercancel",onDragEnd);
     win.removeEventListener("resize",onResize);win.removeEventListener("storage",onStorage);motion?.removeEventListener?.("change",onMotion);
     svg.remove();box.remove();tip.remove();
   }
 };
}
