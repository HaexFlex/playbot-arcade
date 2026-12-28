// Phase 27 map layers and diffusion arrows. Uses real simulation data only.
import {PHASE27_OVERLAY_IDS,PHASE27_PALETTES,PHASE27_NEUTRAL,PHASE27_DIMS,identityColor,colorRGB,phase27RGB} from "./phase27_renderer.js";
import {t,esc,fmt,normalizeLang,readLang} from "./phase27_i18n.js";
import {setPhase27PickerAvailable} from "./phase20_overlays.js";
import {phase26ProvinceName} from "./phase26_overlays.js";
import {identityName} from "./phase29_identity.js";
import {collectPlaceBoxes} from "./phase29_layout.js";
import {MapEngine} from "./webgl/map_engine.js";

export const PHASE27_LAYERS=Object.freeze(Object.keys(PHASE27_OVERLAY_IDS));
export const CHANNELS=Object.freeze(["land","sea","trade"]);
export const CHANNEL_COLORS=Object.freeze(["#ffffff","#6ee7ff","#ffcf5a"]);
const clamp=x=>Math.max(0,Math.min(1,x));
const finite=v=>typeof v==="number"&&Number.isFinite(v);

export function normalizePhase27Layer(layer,registry=null){
 const values=new Float32Array(512).fill(.5),populated=new Array(512).fill(false);
 const raw=layer.raw||[],categorical=Boolean(PHASE27_DIMS[layer.name]),dim=PHASE27_DIMS[layer.name];
 const counts=new Map(),colors=new Array(512).fill(null);
 let min=0,max=1;
 if(!categorical){
   const f=raw.filter(finite);
   if(f.length){
     min=Math.min(...f);max=Math.max(...f);
     if(max-min<1e-9){min=0;max=Math.max(max,1e-6);}
   }
 }
 for(let i=0;i<Math.min(512,raw.length);i++){
   const v=raw[i];
   if(!finite(v))continue;
   if(categorical){
     if(!Number.isInteger(v)||v<0)continue;
     populated[i]=true;values[i]=clamp(v/128);
     colors[i]=colorRGB(identityColor(dim,v,registry));
     counts.set(v,(counts.get(v)||0)+1);
   }else{
     populated[i]=true;values[i]=clamp((v-min)/(max-min));
   }
 }
 const categories=[...counts].map(([id,count])=>({id,count,color:identityColor(dim,id,registry)})).sort((a,b)=>b.count-a.count||a.id-b.id);
 return {name:layer.name,id:layer.id,categorical,dim:dim||null,values,populated,raw,colors,categories,min,max};
}

const CHANNEL_FILTERS=["all","land","sea","trade"];
const REGIONS=["all","selected","outgoing","incoming","cross","internal","different"];
const LIMITS=["auto","5","10","12","20","all"];
const STRENGTHS=["0","0.25","0.5","0.75"];

export function filterPhase27Flows(flows,options={},mobile=false){
 const channel=CHANNEL_FILTERS.includes(options.channel)?options.channel:"all";
 const region=REGIONS.includes(options.region)?options.region:"all";
 const strength=STRENGTHS.includes(String(options.strength))?Number(options.strength):0;
 const base=(flows||[]).filter(f=>f&&finite(f.volume)&&f.volume>0&&Number.isInteger(f.from)&&Number.isInteger(f.to)&&f.from!==f.to&&CHANNELS[f.channel]);
 const strongest=base.reduce((m,f)=>Math.max(m,f.volume),0);
 const sel=options.selected;
 const valid=base.filter(f=>{
   if(channel!=="all"&&CHANNELS[f.channel]!==channel)return false;
   if(f.volume<strongest*strength)return false;
   if(region==="selected")return sel!=null&&(f.from===sel||f.to===sel);
   if(region==="outgoing")return sel!=null&&f.from===sel;
   if(region==="incoming")return sel!=null&&f.to===sel;
   if(region==="cross")return Boolean(f.cross);
   if(region==="internal")return !f.cross;
   if(region==="different")return Boolean(f.different);
   return true;
 }).slice().sort((a,b)=>b.volume-a.volume||a.from-b.from||a.to-b.to||a.channel-b.channel);
 const requested=LIMITS.includes(String(options.limit))?String(options.limit):"auto";
 const limit=requested==="auto"?(mobile?5:12):requested==="all"?64:Number(requested);
 const chosen=valid.slice(0,limit);
 const max=chosen.reduce((m,f)=>Math.max(m,f.volume),0),maxWidth=mobile?5:7;
 return {flows:chosen.map(f=>({...f,from_prov:f.from,to_prov:f.to,width:1.5+(maxWidth-1.5)*Math.sqrt(f.volume/max)})),total:valid.length,limit};
}

export function attachPhase27Overlays(ui,sim,adapter,panelController){
 const doc=document,win=window;
 const v=ui?.viewport;
 if(!v)return null;
 const supported=adapter.supported();
 setPhase27PickerAvailable(supported);
 const NS=["http:","","www.w3.org","2000","svg"].join("/");
 const svg=doc.createElementNS(NS,"svg");
 svg.id="p27Arrows";svg.setAttribute("aria-label","");svg.setAttribute("role","group");svg.style.display="none";
 const box=doc.createElement("aside");box.id="p27MapLegend";box.hidden=true;
 const tip=doc.createElement("div");tip.id="p27ArrowTip";tip.hidden=true;tip.setAttribute("role","tooltip");
 doc.body.append(svg,box,tip);

 const LEGEND_KEY="playbot-inselkronik-legend";
 let legendPreference=null;
 try{const saved=win.localStorage.getItem(LEGEND_KEY);if(saved==="collapsed"||saved==="expanded")legendPreference=saved;}catch{}
 const isCollapsed=()=>legendPreference?legendPreference==="collapsed":win.innerWidth<=760;
 const POSITION_KEY="playbot-inselkronik-p27-legend-position";
 function parsePosition(value){
   try{const p=JSON.parse(value);return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1?{x:p.x,y:p.y}:null;}catch{return null;}
 }
 let legendPosition=null,legendBounds=null;
 try{legendPosition=parsePosition(win.localStorage.getItem(POSITION_KEY));}catch{}
 function savePosition(){
   try{if(legendPosition)win.localStorage.setItem(POSITION_KEY,JSON.stringify(legendPosition));else win.localStorage.removeItem(POSITION_KEY);}catch{}
 }
 const state={arrows:false,channel:"all",region:"all",strength:"0",limit:"auto",labels:true,highlight:null};
 let lang=normalizeLang(ui.lang)||readLang(win);
 const tr=(k,vars)=>t(lang,k,vars),E=(k,vars)=>esc(tr(k,vars));
 const mobile=()=>win.innerWidth<=760;
 let layerData=null,layerStatus="disabled",layerError="",flows=[],flowTotal=0,flowStatus="disabled",registry=null,provinces=[];
 let lastKey="",lastHtml="",lastGeometry="",lastEngine=null,geometry=[],previousLegacy=null;
 let raf=0,destroyed=false,hovered=-1,pinned=-1,lastOverlay=v.overlay,showAllCategories=false;
 const motion=win.matchMedia?.("(prefers-reduced-motion: reduce)");

 function selected(){
   const s=v.selectedProv;
   if(s===null||s===undefined||Number(s)<0)return null;
   return Number(s);
 }
 function save(){
   ui.layout=ui.layout||{};
   ui.layout.phase27={...(ui.layout.phase27||{}),map:{arrows:state.arrows,channel:state.channel,region:state.region,strength:state.strength,limit:state.limit,labels:state.labels,layer:PHASE27_LAYERS.includes(v.overlay)?v.overlay:null}};
   ui._saveLayout?.();
 }
 function load(restoreArrows=false){
   const p=ui.layout?.phase27?.map||{};
   state.channel=CHANNEL_FILTERS.includes(p.channel)?p.channel:"all";
   state.region=REGIONS.includes(p.region)?p.region:"all";
   state.strength=STRENGTHS.includes(String(p.strength))?String(p.strength):"0";
   state.limit=LIMITS.includes(String(p.limit))?String(p.limit):"auto";
   state.labels=p.labels!==false;
   if(restoreArrows){
     setArrows(Boolean(p.arrows)&&supported,false);
     if(p.layer){
       if(supported&&PHASE27_LAYERS.includes(p.layer))v.setOverlay(p.layer);
       else v.setOverlay("terrain");
     }
   }
   sync(true);
 }
 function hideLegacy(){
   const e=v.engine;
   if(previousLegacy===null)previousLegacy=Boolean(v.getShowMigrationFlows?.());
   if(e?.showMigrationFlows){previousLegacy=true;originalLegacy.call(e,false);}
 }
 function restoreLegacy(){
   if(previousLegacy===null)return;
   const restore=previousLegacy;previousLegacy=null;
   v.setShowMigrationFlows?.(restore);
 }
 const proto=MapEngine.prototype;
 const originalLegacy=proto.setShowMigrationFlows;
 const legacyWrapper=function(enabled){
   if(state.arrows&&this===v.engine){previousLegacy=Boolean(enabled);return originalLegacy.call(this,false);}
   return originalLegacy.call(this,enabled);
 };
 proto.setShowMigrationFlows=legacyWrapper;

 function closeOtherArrows(){
   const other=ui.phase26?.map;
   if(other?.state?.arrows)other.setArrows(false,false);
 }
 function setArrows(on,persist=true){
   on=Boolean(on);
   if(on&&!supported){ui.showToast?.(tr("needs"));return false;}
   if(on)closeOtherArrows();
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
     if(!PHASE27_LAYERS.includes(name))return originalRaster.apply(this,args);
     let result;
     this.overlay="terrain";
     try{result=originalRaster.apply(this,args);}finally{this.overlay=name;}
     const s=this.snapshot;
     if(!s||!this.imgData)return result;
     const data=this.imgData.data,d=layerData?.name===name?layerData:null;
     const colors=Array.from({length:512},(_,pid)=>phase27RGB(d,pid).map(c=>c*255));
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

 function groupName(dim,id){
   if(dim==="ideology")return tr("ideology"+id);
   return identityName(sim,dim,id,{lang,registry});
 }
 function code(dim,id){
   if(dim==="ideology")return tr("mapIdeologyCode"+id);
   return tr(dim==="culture"?"mapCultureCode":"mapReligionCode")+(id+1);
 }
 function formatValue(value,name){
   if(name==="cultural_diversity")return fmt(value,lang,value>0&&value<.01?3:2);
   const p=value*100;
   return fmt(p,lang,p>0&&p<.1?3:p>0&&p<10?2:1)+" %";
 }
 function share(p,dim,id){
   if(!p)return 0;
   const a=p[dim]||[];
   if(dim==="ideology")return a[id]||0;
   const e=a.find(x=>x[0]===id);
   return e?e[1]:0;
 }
 function provinceValue(d,id){
   if(!d||!d.populated[id])return tr("mapEmpty");
   const value=d.raw[id];
   if(!d.categorical)return formatValue(value,d.name);
   const p=provinces[id];
   return groupName(d.dim,value)+(p?" ("+fmt(share(p,d.dim,value)*100,lang,1)+" %)":"");
 }
 function options(values,current){
   return values.map(([value,label])=>'<option value="'+esc(value)+'"'+(String(value)===String(current)?" selected":"")+'>'+esc(label)+'</option>').join("");
 }
 function layerSelect(){
   if(!supported)return "";
   const current=v.overlay;
   return '<select id="p27LayerSelect" class="p27-map-select" aria-label="'+E("mapLayer")+'">'+
     options([["",tr("mapChooseLayer")],...PHASE27_LAYERS.map(n=>[n,PHASE27_OVERLAY_IDS[n]+" · "+tr("layer"+PHASE27_OVERLAY_IDS[n])])],PHASE27_LAYERS.includes(current)?current:"")+'</select>';
 }
 function renderBox(){
   const current=v.overlay,active=PHASE27_LAYERS.includes(current);
   if(!active&&!state.arrows){box.hidden=true;lastHtml="";return;}
   let html="";
   if(active){
     const id=PHASE27_OVERLAY_IDS[current];
     html+='<section class="p27-map-layer"><div class="p27-map-head"><strong>'+E("layer"+id)+'</strong><button type="button" data-p27-map="close-layer" aria-label="'+E("close")+'">×</button></div>';
     html+='<div class="p27-map-unit">'+E("tip"+id)+'</div>';
     if(layerStatus==="ok"&&layerData){
       const d=layerData;
       if(d.categorical){
         const cap=mobile()?(state.arrows?4:6):(state.arrows?6:9);
         const cats=showAllCategories?d.categories:d.categories.slice(0,cap);
         html+='<ul class="p27-map-categories">'+cats.map(c=>'<li><button type="button" data-p27-map="highlight" data-group="'+c.id+'" aria-pressed="'+(state.highlight===c.id)+'" title="'+E("mapHighlight")+'"><i style="background:'+c.color+'"></i><b>'+esc(code(d.dim,c.id))+'</b><span>'+esc(groupName(d.dim,c.id))+'</span><em>'+fmt(c.count,lang)+'</em></button></li>').join("")+'</ul>';
         if(d.categories.length>cap)html+='<button type="button" class="p27-map-action" data-p27-map="more" aria-expanded="'+showAllCategories+'">'+E(showAllCategories?"mapFewer":"mapMore",{n:d.categories.length-cap})+'</button>';
         html+='<div class="p27-map-foot"><span><i class="p27-neutral"></i>'+E("mapEmpty")+'</span><span>'+E("mapProvinceCounts")+'</span></div>';
       }else{
         const colors=PHASE27_PALETTES[current].map(c=>"rgb("+c.map(x=>Math.round(x*255)).join(",")+")").join(",");
         html+='<div class="p27-map-bar" style="background:linear-gradient(90deg,'+colors+')"></div>'+
           '<div class="p27-map-range"><span>'+esc(formatValue(d.min,current))+'</span><span>'+esc(formatValue((d.min+d.max)/2,current))+'</span><span>'+esc(formatValue(d.max,current))+'</span></div>'+
           '<div class="p27-map-foot"><span><i class="p27-neutral"></i>'+E("mapEmpty")+'</span><span>'+E("mapRelative")+'</span></div>';
       }
       const sel=selected();
       if(sel!==null&&sel<d.raw.length)html+='<div class="p27-map-selected" id="p27MapSelected"><span>'+esc(phase26ProvinceName(ui,sim,sel,lang))+'</span><strong>'+esc(provinceValue(d,sel))+'</strong></div>';
     }else{
       html+='<p class="p27-map-message" data-p27-map-status="'+layerStatus+'">'+esc(layerStatus==="missing"?tr("needs"):layerStatus==="error"?tr("error")+": "+layerError:tr("mapDisabled"))+'</p>';
       if(layerStatus==="disabled")html+='<button type="button" class="p27-map-action" data-p27-map="enable">'+E("mapEnable")+'</button>';
     }
     html+='<div class="p27-map-controls">'+layerSelect();
     html+='<button type="button" class="p27-map-action" data-p27-map="toggle" aria-pressed="'+state.arrows+'">'+E(state.arrows?"mapHideArrows":"mapShowArrows")+'</button>';
     if(PHASE27_DIMS[current]&&layerStatus==="ok")html+='<button type="button" class="p27-map-action" data-p27-map="labels" aria-pressed="'+state.labels+'">'+E("mapLabels")+'</button>';
     html+='<button type="button" class="p27-map-action" data-p27-map="panel">'+E("mapDetails")+'</button></div></section>';
   }
   if(state.arrows){
     html+='<section class="p27-map-arrows" aria-label="'+E("mapArrows")+'"><div class="p27-map-head"><strong>'+E("mapArrows")+'</strong>'+
       (active?"":'<button type="button" data-p27-map="toggle" aria-label="'+E("mapHideArrows")+'">×</button>')+'</div>';
     if(!active)html+=layerSelect();
     if(flowStatus!=="ok"){
       html+='<p class="p27-map-message">'+E(flowStatus==="missing"?"needs":flowStatus==="error"?"error":"mapDisabled")+'</p>';
       if(flowStatus==="disabled"&&!active)html+='<button type="button" class="p27-map-action" data-p27-map="enable">'+E("mapEnable")+'</button>';
     }else{
       html+='<div class="p27-map-filters">'+
        '<select id="p27ArrowChannel" aria-label="'+E("mapChannel")+'">'+options(CHANNEL_FILTERS.map(f=>[f,f==="all"?tr("mapAllChannels"):tr(f)]),state.channel)+'</select>'+
        '<select id="p27ArrowLimit" aria-label="'+E("mapCount")+'">'+options([["auto",tr("mapAuto",{n:mobile()?5:12})],["5","Top 5"],["10","Top 10"],["12","Top 12"],["20","Top 20"],["all",tr("mapAll64")]],state.limit)+'</select>'+
        '<select id="p27ArrowRegion" aria-label="'+E("mapRegion")+'">'+options(REGIONS.map(f=>[f,tr("mapRegion_"+f)]),state.region)+'</select>'+
        '<select id="p27ArrowStrength" aria-label="'+E("mapStrength")+'">'+options(STRENGTHS.map(f=>[f,f==="0"?tr("mapAnyStrength"):tr("mapMinStrength",{n:Number(f)*100})]),state.strength)+'</select></div>';
       html+='<div class="p27-map-causes">'+CHANNELS.map((c,i)=>'<span><i class="p27-route p27-route-'+c+'" style="border-color:'+CHANNEL_COLORS[i]+'"></i>'+E(c)+'</span>').join("")+'</div>';
       html+='<div class="p27-map-foot" title="'+E("mapFlowNote")+'"><span>'+E("mapArrowCount",{n:flows.length,total:flowTotal})+'</span><span>'+E("mapLastTick")+'</span></div>';
       if(!flows.length)html+='<p class="p27-map-message">'+E(["selected","outgoing","incoming"].includes(state.region)&&selected()===null?"mapSelectProvince":"mapNoFlows")+'</p>';
     }
     html+='</section>';
   }
   const collapsed=isCollapsed();
   const toggleLabel=E(collapsed?"legendShow":"legendHide");
   const summary=collapsed?'<span class="p27-legend-summary">'+E(active?"layer"+PHASE27_OVERLAY_IDS[current]:"mapArrows")+'</span>':"";
   const toggle='<button type="button" id="p27LegendToggle" title="'+E("legendDrag")+'" data-p27-map="collapse" aria-expanded="'+(!collapsed)+'" aria-controls="p27LegendContent">'+
     '<span aria-hidden="true">'+(collapsed?"▸":"▾")+'</span> <span>'+toggleLabel+'</span>'+summary+'</button>';
   html=html.replace(/<div class="p27-map-head"><strong>/g,'<div class="p27-map-head"><strong class="p27-legend-grip" title="'+E("legendDrag")+'">');
   if(collapsed){
     html='<div class="p27-legend-togglebar">'+toggle+'</div><div id="p27LegendContent" class="p27-legend-content" hidden>'+html+'</div>';
   }else{
     // Put the collapse control in the existing title row to save map space.
     const marker='<div class="p27-map-head"><strong>';
     const start=html.indexOf(marker);
     const end=html.indexOf('</strong>',start)+'</strong>'.length;
     html=html.slice(0,end)+toggle+html.slice(end);
     html='<div id="p27LegendContent" class="p27-legend-content">'+html+'</div>';
   }
   box.classList.toggle("p27-two-cols",!collapsed&&active&&state.arrows&&win.innerWidth>760&&(doc.querySelector(".viewport-wrap")?.getBoundingClientRect().width||win.innerWidth)>=560);
   box.classList.toggle("p27-collapsed",collapsed);
   box.setAttribute("aria-label",tr("legendLabel"));
   box.lang=lang;
   box.dataset.overlay=active?current:"";
   box.hidden=false;
   if(html!==lastHtml){
     const focus=doc.activeElement;
     const focusId=focus&&box.contains(focus)?focus.id:null;
     const action=focus&&box.contains(focus)?focus.dataset?.p27Map:null;
     box.innerHTML=html;lastHtml=html;
     if(focusId)doc.getElementById(focusId)?.focus({preventScroll:true});
     else if(action)box.querySelector('[data-p27-map="'+action+'"]')?.focus({preventScroll:true});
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
   const wide=box.classList.contains("p27-two-cols");
   const width=Math.max(120,Math.min(m?Math.max(260,maxX-minX):wide?Math.max(290,maxX-minX):(layerData?.categorical?480:360),maxX-minX));
   box.style.width=collapsed?"max-content":Math.round(width)+"px";
   box.style.maxWidth=Math.max(80,Math.round(maxX-minX))+"px";
   // Keep the expanded legend within the upper or lower half of the map.
   const half=Math.max(cy-ch-minY,maxY-(cy+ch));
   const limit=Math.max(100,Math.min(maxY-minY,m?half+65:half));
   box.style.maxHeight=Math.round(limit)+"px";
   const b0=box.getBoundingClientRect(),w=b0.width,h=b0.height;
   legendBounds={minX,minY,maxX:Math.max(minX,maxX-w),maxY:Math.max(minY,maxY-h)};
   if(legendPosition){
     box.style.left=Math.round(minX+legendPosition.x*(legendBounds.maxX-minX))+"px";
     box.style.top=Math.round(minY+legendPosition.y*(legendBounds.maxY-minY))+"px";
     return;
   }
   const obstacles=[...doc.querySelectorAll("#p27Panel,#p28Panel,#bottomBar,.status-strip,.status-pill,.vp-overlay,#vpTopHud,#gfxOverlay,#p4ToolsOverlay,#p24TopbarSlot,.topbar,#p25MapLegend,#p26MapLegend,.hover-pill,[data-uiv22-root] > nav,[data-uiv22-root] > header,[id*='minimap' i],[class*='minimap' i],#zoomOutBtn,#zoomInBtn")]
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
     const score=intersection(x,y,center)*100000+overlap*100000+covered*180+(y-minY)*2+(x-minX);
     if(!best||score<best.score)best={x,y,score};
   }
   if(!best)best={x:minX,y:Math.max(minY,maxY-h)};
   box.style.left=Math.round(best.x)+"px";box.style.top=Math.round(best.y)+"px";
 }

 function tooltipText(f){
   const dim=PHASE27_DIMS[v.overlay]||"culture";
   const a=provinces[f.from],b=provinces[f.to];
   const di=["culture","religion","ideology"].indexOf(dim);
   let text=phase26ProvinceName(ui,sim,f.from,lang)+" → "+phase26ProvinceName(ui,sim,f.to,lang)+"\n"+
     tr(CHANNELS[f.channel])+" · "+tr("mapVolume",{n:fmt(f.volume*100,lang,2)})+"\n"+
     tr(f.cross?"mapRegion_cross":"mapRegion_internal");
   if(a&&b)text+="\n"+tr(dim)+": "+groupName(dim,a.dominant[di])+" → "+groupName(dim,b.dominant[di]);
   return text;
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

 function activeLabels(){return Boolean(state.labels&&layerData?.categorical&&layerData.name===v.overlay);}
 function draw(force=false){
   const labels=activeLabels();
   if(!state.arrows&&!labels){
     if(svg.style.display!=="none"){svg.style.display="none";svg.replaceChildren();}
     geometry=[];lastGeometry="";tip.hidden=true;return;
   }
   const canvas=v.canvas||doc.getElementById("mapCanvas");
   if(!canvas)return;
   const r=canvas.getBoundingClientRect();
   const projected=state.arrows?flows.map(f=>[project(f.from_prov),project(f.to_prov)]):[];
   const labelPoints=[];
   if(labels){
     // Prefer the largest provinces, then spread labels across the visible map.
     const candidates=[];
     for(let i=0;i<Math.min(512,layerData.raw.length);i++)if(layerData.populated[i])candidates.push(i);
     candidates.sort((a,b)=>(layerData.raw[b]===state.highlight)-(layerData.raw[a]===state.highlight)||(provinces[b]?.population||0)-(provinces[a]?.population||0)||a-b);
     for(const i of candidates){
       if(state.highlight!==null&&layerData.raw[i]!==state.highlight)continue;
       const p=project(i);
       if(p&&p[0]>12&&p[1]>12&&p[0]<r.width-12&&p[1]<r.height-12)labelPoints.push([i,p]);
     }
   }
   let key=r.left+"|"+r.top+"|"+r.width+"|"+r.height+"|"+lang+"|"+labels+"|"+state.highlight+"|"+sim.seedInUse+"|"+sim.worldRevision;
   for(const pair of projected)for(const p of pair)key+=p?"|"+Math.round(p[0]*10)+","+Math.round(p[1]*10):"|-";
   for(const [i,p] of labelPoints)key+="|"+i+":"+Math.round(p[0])+","+Math.round(p[1]);
   const placeBoxes=labels?collectPlaceBoxes(doc,r):[];
   for(const b of placeBoxes)key+="|place:"+Math.round(b.left)+","+Math.round(b.top)+","+Math.round(b.right)+","+Math.round(b.bottom);
   if(!force&&key===lastGeometry)return;
   lastGeometry=key;
   Object.assign(svg.style,{display:"block",left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
   svg.setAttribute("viewBox","0 0 "+Math.max(1,r.width)+" "+Math.max(1,r.height));
   svg.setAttribute("aria-label",tr(state.arrows?"mapArrows":"mapLabels"));
   svg.classList.toggle("p27-reduced-motion",Boolean(motion?.matches));
   const focused=doc.activeElement?.closest?.("#p27Arrows [data-arrow]");
   const focusIndex=focused?focused.getAttribute("data-arrow"):null;
   geometry=[];
   let html="";
   const n=x=>x.toFixed(1);
   if(state.arrows)flows.forEach((f,i)=>{
     let [a,b]=projected[i];
     if(!a||!b)return;
     let dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
     if(len<.5)return;
     const minimum=mobile()?23:32;
     if(len<minimum){
       const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,k=minimum/len;
       dx*=k;dy*=k;
       a=[mx-dx/2,my-dy/2];b=[mx+dx/2,my+dy/2];len=minimum;
     }
     const bend=Math.min(mobile()?22:38,Math.max(len*.22,Math.min(8,len*.4)));
     const c=[(a[0]+b[0])/2-dy/len*bend,(a[1]+b[1])/2+dx/len*bend];
     const tx=b[0]-c[0],ty=b[1]-c[1],tl=Math.hypot(tx,ty)||1,ux=tx/tl,uy=ty/tl;
     const head=Math.min(len*.45,(mobile()?7:8)+f.width*.5);
     const end=[b[0]-ux*head*.65,b[1]-uy*head*.65];
     const base=[b[0]-ux*head,b[1]-uy*head];
     const half=Math.max(4,head*.55);
     const color=CHANNEL_COLORS[f.channel]||"#ffffff";
     const d="M"+n(a[0])+","+n(a[1])+" Q"+n(c[0])+","+n(c[1])+" "+n(end[0])+","+n(end[1]);
     const triangle=[b,[base[0]-uy*half,base[1]+ux*half],[base[0]+uy*half,base[1]-ux*half]].map(p=>n(p[0])+","+n(p[1])).join(" ");
     const points=[];
     for(let k=0;k<=16;k++){
       const u=k/16,q=1-u;
       points.push([q*q*a[0]+2*q*u*c[0]+u*u*b[0],q*q*a[1]+2*q*u*c[1]+u*u*b[1]]);
     }
     geometry[i]={flow:f,points,mid:points[8],left:r.left,top:r.top};
     const label=tooltipText(f);
     html+='<g class="p27-arrow" data-arrow="'+i+'" data-from="'+f.from+'" data-to="'+f.to+'" data-channel="'+CHANNELS[f.channel]+'" tabindex="0" role="button" aria-label="'+esc(label.replace(/\n/g,", "))+'">'+
       '<title>'+esc(label)+'</title>'+
       '<path class="p27-arrow-outline" d="'+d+'" stroke-width="'+(Math.min(f.width,4.5)+2.5).toFixed(2)+'"/>'+
       '<path class="p27-arrow-line '+CHANNELS[f.channel]+'" d="'+d+'" stroke="'+color+'" stroke-width="'+Math.min(f.width,4.5).toFixed(2)+'"/>'+
       '<polygon points="'+triangle+'" fill="'+color+'" stroke="#101820" stroke-width="1" stroke-linejoin="round"/>'+
       '<circle cx="'+n(a[0])+'" cy="'+n(a[1])+'" r="2.5" fill="'+color+'" stroke="#101820" stroke-width="1"/></g>';
   });
   if(labels){
     const placed=[],limit=state.arrows?(mobile()?6:12):(mobile()?12:28);
     // Show each category at least once before adding further labels.
     const seen=new Set(),first=[],rest=[];
     for(const item of labelPoints){const g=layerData.raw[item[0]];if(!seen.has(g)){seen.add(g);first.push(item);}else rest.push(item);}
     for(const [i,anchor] of [...first,...rest]){
       if(placed.length>=limit)break;
       const g=layerData.raw[i];
       const short=code(layerData.dim,g);
       const named=layerData.dim==="culture"||layerData.dim==="religion";
       const full=named?identityName(sim,layerData.dim,g,{lang,registry,root:true}):short;
       const width=(t,small=false)=>Math.max(20,Math.ceil(t.length*(small?5.6:7)+8));
       const fits=(t,p,small=false,strict=false)=>{
         const w=width(t,small),h=small?13:16;
         const left=p[0]-w/2,right=p[0]+w/2,top=p[1]-h/2,bottom=p[1]+h/2;
         if(strict&&(left<2||right>r.width-2||top<2||bottom>r.height-2))return false;
         if(placeBoxes.some(b=>left<b.right+2&&right>b.left-2&&top<b.bottom+2&&bottom>b.top-2))return false;
         if(placed.some(q=>Math.abs(q.p[0]-p[0])<Math.max(mobile()?27:34,(q.w+w)/2+3)&&Math.abs(q.p[1]-p[1])<20))return false;
         if(state.arrows&&geometry.some(a=>a&&a.points.some(q=>Math.abs(q[0]-p[0])<Math.max(20,w/2)&&Math.abs(q[1]-p[1])<14)))return false;
         return true;
       };
       let choice=null;
       if(fits(full,anchor,false,named))choice={text:full,p:anchor,small:false};
       if(!choice&&named){
         // Keep the full name nearby, preferring a position above the place name.
         for(const dy of [-22,22,-36,36]){
           const p=[anchor[0],anchor[1]+dy];
           if(fits(full,p,false,true)){choice={text:full,p,small:false};break;}
         }
         if(!choice&&fits(full,anchor,true,true))choice={text:full,p:anchor,small:true};
         if(!choice&&full.length>5){
           const abbreviated=full.slice(0,4)+"…";
           if(fits(abbreviated,anchor,true,true))choice={text:abbreviated,p:anchor,small:true};
         }
       }
       if(!choice&&short!==full&&fits(short,anchor,false,false))choice={text:short,p:anchor,small:false};
       if(!choice)continue;
       const {text,p,small}=choice;
       const w=width(text,small),h=small?13:16;
       placed.push({p,w});
       html+='<g class="p27-map-label" data-province="'+i+'" data-group="'+g+'"><title>'+esc(phase26ProvinceName(ui,sim,i,lang)+": "+provinceValue(layerData,i))+'</title>'+
         '<rect x="'+n(p[0]-w/2)+'" y="'+n(p[1]-h/2)+'" width="'+w+'" height="'+h+'" rx="4" fill="rgba(12,20,30,.82)" stroke="'+identityColor(layerData.dim,g,registry)+'" stroke-width="1.2"/>'+
         '<text x="'+n(p[0])+'" y="'+n(p[1]+3.5)+'" text-anchor="middle"'+(small?' style="font-size:8px"':'')+'>'+esc(text)+'</text></g>';
     }
   }
   svg.innerHTML=html;
   if(focusIndex!==null)svg.querySelector('[data-arrow="'+focusIndex+'"]')?.focus({preventScroll:true});
   const active=pinned>=0?pinned:hovered;
   if(active>=0)showTip(active);else tip.hidden=true;
 }

 function loop(){
   raf=0;
   if(destroyed||(!state.arrows&&!activeLabels()))return;
   draw();
   raf=win.requestAnimationFrame(loop);
 }

 function sync(force=false){
   if(destroyed)return;
   lang=normalizeLang(ui.lang)||lang;
   const current=v.overlay,active=PHASE27_LAYERS.includes(current)?current:null;
   if(current!==lastOverlay){
     const previous=lastOverlay;lastOverlay=current;
     state.highlight=null;showAllCategories=false;
     if(PHASE27_LAYERS.includes(current))closeOtherArrows();
     if(PHASE27_LAYERS.includes(previous)||PHASE27_LAYERS.includes(current))save();
   }
   if(state.arrows&&ui.phase26?.map?.state?.arrows){
     state.arrows=false;previousLegacy=null;hovered=-1;pinned=-1;tip.hidden=true;
     save();force=true;
   }
   if(state.arrows)hideLegacy();
   if(!active&&!state.arrows){
     box.hidden=true;lastKey="";layerData=null;
     if(svg.style.display!=="none")draw(true);
     return;
   }
   const mode=supported?adapter.mode():-1;
   const key=[isCollapsed(),active,state.arrows,state.channel,state.region,state.strength,state.limit,state.labels,state.highlight,showAllCategories,selected(),lang,mobile(),mode,sim.worldRevision,sim.handle,sim.snapshot?.tick].join("|");
   if(!force&&key===lastKey&&v.engine===lastEngine&&sim.snapshot===lastSnapshot)return;
   lastKey=key;lastEngine=v.engine;lastSnapshot=sim.snapshot;

   layerData=null;layerStatus=!supported?"missing":mode!==1?"disabled":"ok";layerError="";
   if(supported&&mode===1){
     try{
       const reg=adapter.registry(),all=adapter.all();
       if(reg.status!=="ok")throw new Error(reg.error||"Phase 27");
       if(all.status!=="ok")throw new Error(all.error||"Phase 27");
       registry=reg.data;
       provinces=[];for(const p of all.data.provinces||[])provinces[p.id]=p;
       if(active){
         const r=adapter.layers();
         if(r.status!=="ok")throw new Error(r.error||"Phase 27");
         const l=r.data.layers.find(x=>x.name===active);
         if(!l)throw new Error("Phase 27: "+active);
         layerData=normalizePhase27Layer(l,registry);
       }
     }catch(e){layerStatus="error";layerError=String(e?.message||e);layerData=null;}
   }else{registry=null;provinces=[];}
   if(active){
     let renderData=layerData;
     if(layerData?.categorical&&state.highlight!==null){
       renderData={...layerData,colors:layerData.colors.map((c,i)=>!c?c:layerData.raw[i]===state.highlight?c:c.map(x=>x*.28+.12))};
     }
     v.engine?.setPhase27OverlayData?.(active,renderData);
     if(fallback){highlighted=renderData;v._dirtyRaster=true;v.render();}
   }

   if(state.arrows){
     flows=[];flowTotal=0;
     if(!supported)flowStatus="missing";
     else if(mode!==1)flowStatus="disabled";
     else{
       const region=["selected","outgoing","incoming"].includes(state.region);
       const sel=selected();
       const m=region&&sel===null?{status:"ok",data:{flows:[]}}:adapter.diffusion(region?sel:-1,0);
       flowStatus=m.status;
       const dim=PHASE27_DIMS[current]||"culture",di=["culture","religion","ideology"].indexOf(dim);
       const all=m.status==="ok"?(m.data.flows||[]).map(f=>{
         const a=provinces[f.from],b=provinces[f.to];
         return {...f,cross:Boolean(a&&b&&a.owner!==b.owner),different:Boolean(a&&b&&a.dominant[di]!==b.dominant[di])};
       }):[];
       const result=filterPhase27Flows(all,{...state,selected:sel},mobile());
       flows=result.flows;flowTotal=result.total;
     }
     hovered=-1;pinned=-1;
   }
   draw(true);
   if((state.arrows||activeLabels())&&!raf)raf=win.requestAnimationFrame(loop);
   renderBox();
 }
 let lastSnapshot=null,highlighted=null;

 function show(name){
   if(!PHASE27_LAYERS.includes(name))return false;
   if(!supported){ui.showToast?.(tr("needs"));return false;}
   panelController?.close?.();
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
   const grip=e.target.closest(".p27-legend-grip")||(isCollapsed()?e.target.closest("#p27LegendToggle"):null);
   if(!grip||!box.contains(grip))return;
   const r=box.getBoundingClientRect();
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top,moved:false};
 });
 const onDragMove=e=>{
   if(!drag||e.pointerId!==drag.id)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.moved&&Math.hypot(dx,dy)<5)return;
   drag.moved=true;
   box.classList.add("p27-dragging");
   setPosition(drag.left+dx,drag.top+dy);
   if(e.cancelable)e.preventDefault();
 };
 const onDragEnd=e=>{
   if(!drag||e.pointerId!==drag.id)return;
   if(drag.moved){savePosition();suppressDragClick=true;}
   drag=null;box.classList.remove("p27-dragging");
 };
 win.addEventListener("pointermove",onDragMove,{passive:false});
 win.addEventListener("pointerup",onDragEnd);
 win.addEventListener("pointercancel",onDragEnd);
 box.addEventListener("dblclick",e=>{
   if(!e.target.closest(".p27-legend-grip"))return;
   legendPosition=null;savePosition();layout();
 });
 box.addEventListener("keydown",e=>{
   if(!e.altKey||e.ctrlKey||e.metaKey||e.target.id!=="p27LegendToggle")return;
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
   const b=e.target.closest("[data-p27-map]");if(!b)return;
   switch(b.dataset.p27Map){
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
     case "highlight":{const g=Number(b.dataset.group);state.highlight=state.highlight===g?null:g;sync(true);break;}
     case "more":showAllCategories=!showAllCategories;sync(true);break;
     case "labels":state.labels=!state.labels;save();sync(true);break;
     case "panel":panelController?.open?.();break;
   }
 });
 box.addEventListener("change",e=>{
   const id=e.target.id,value=e.target.value;
   if(id==="p27LayerSelect"){
     if(PHASE27_LAYERS.includes(value))show(value);
     else{ui.setOverlay("terrain");sync(true);}
     return;
   }
   const fields={p27ArrowChannel:"channel",p27ArrowRegion:"region",p27ArrowStrength:"strength",p27ArrowLimit:"limit"};
   if(!fields[id])return;
   state[fields[id]]=value;
   save();sync(true);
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
   clicked=null;
   if(pending>=0){
     const i=pending;
     if(flows[i])clicked={from:flows[i].from,to:flows[i].to,channel:flows[i].channel,time:performance.now()};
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
 let clicked=null;
 const onClick=e=>{
   if(!clicked||!state.arrows)return;
   const c=clicked;clicked=null;
   if(performance.now()-c.time>1000)return;
   const f=flows.find(x=>x.from===c.from&&x.to===c.to&&x.channel===c.channel);
   if(f)choose(flows.indexOf(f));
 };
 const onLeave=()=>{hovered=-1;if(pinned<0)tip.hidden=true;};
 if(canvas){
   canvas.addEventListener("pointerdown",onDown,true);
   canvas.addEventListener("pointermove",onMove);
   canvas.addEventListener("pointerup",onUp,true);
   canvas.addEventListener("click",onClick);
   canvas.addEventListener("pointerleave",onLeave);
 }
 svg.addEventListener("focusin",e=>{const g=e.target.closest?.("[data-arrow]");if(g)showTip(Number(g.getAttribute("data-arrow")));});
 svg.addEventListener("focusout",()=>{if(pinned<0&&hovered<0)tip.hidden=true;});

 // Old WASM: keep the existing layers and hide the new ones.
 function availability(){
   for(const name of PHASE27_LAYERS){
     for(const b of doc.querySelectorAll('button[data-overlay="'+name+'"]')){
       b.disabled=!supported;b.hidden=!supported;
     }
   }
   doc.querySelector("#p20OverlayMenuBtn")?.dispatchEvent(new Event("p26-availability"));
 }
 availability();

 const originalSet=v.setOverlay;
 const setWrapper=function(id,...rest){
   if(!supported&&PHASE27_LAYERS.includes(id)){ui.showToast?.(tr("needs"));return;}
   const result=originalSet.call(this,id,...rest);
   sync(PHASE27_LAYERS.includes(this.overlay));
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
       canvas.removeEventListener("pointerup",onUp,true);
     canvas.removeEventListener("click",onClick);canvas.removeEventListener("pointerleave",onLeave);
     }
     win.removeEventListener("pointermove",onDragMove);win.removeEventListener("pointerup",onDragEnd);win.removeEventListener("pointercancel",onDragEnd);
     win.removeEventListener("resize",onResize);win.removeEventListener("storage",onStorage);motion?.removeEventListener?.("change",onMotion);
     svg.remove();box.remove();tip.remove();
   }
 };
}
