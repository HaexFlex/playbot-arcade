// Integration glue for Inselkronik Studio v24.0 / UI-v20.
import { Phase24UI } from "./phase24_ui.js";

export function readMarketData(sim){
 const s=sim?.snapshot,m=sim?.metrics;
 if(!s || !m)return null;
 return {
   worldRevision:sim.worldRevision ?? 0,
   mode:sim.mode,
   snapshot:{
     tick:s.tick,year:s.year,mapW:s.mapW,mapH:s.mapH,tradeVol:s.tradeVol,
     provinces:(s.provinces||[]).map(p=>({id:p.id,owner:p.owner,cx:p.cx,cy:p.cy,hasCity:p.hasCity})),
     nations:(s.nations||[]).map(n=>({id:n.id,color:n.color})),
     routes:Array.isArray(s.routes)?s.routes.map(r=>({...r})):undefined
   },
   metrics:{
     tick:m.tick,year:m.year,trade_volume:m.trade_volume,trade_value:m.trade_value,
     avg_prices:{...(m.avg_prices||{})},
     goods_balance:structuredClone(m.goods_balance||{}),
     nations_summary:(m.nations_summary||[]).map(n=>({id:n.id,top_shortages:[...(n.top_shortages||[])]})),
     diplomacy:structuredClone(m.diplomacy||{}),
     blockades:structuredClone(m.blockades||[]),
     trade_flows:Array.isArray(s.routes)?[]:structuredClone(m.trade_flows||[])
   }
 };
}

export function attachPhase24ToStudio(studioUi,sim=studioUi.sim,viewportAdapter=null,options={}){
 if(studioUi.phase24)return studioUi.phase24Attachment;
 const doc=document;
 let lastSnapshot=null,lastMetrics=null,lastRevision=null;
 const restorers=[];
 const closePrevious=()=>{
   studioUi.phase20?.overlayPicker?.setPopoverOpen?.(false);
   studioUi.phase20?.layersPopover?.setPanelOpen?.(false);
   if(studioUi.phase21?.spotlightOpen)studioUi.phase21.closeProvinceSpotlight();
   if(studioUi.phase21?.tourState?.open)studioUi.phase21.closeTour(false);
   studioUi.phase22?.closeAll();
   studioUi.phase23?.closeAll();
 };
 const ui=new Phase24UI({
   lang:studioUi.lang||"de",
   topbarEl:options.topbarEl||doc.getElementById("p24TopbarSlot")||
     doc.querySelector("#vpTopHud > .vp-overlay.top-right")||doc.querySelector(".topbar")||doc.body,
   closeOthers:closePrevious,
   getDetails:data=>{
     if(typeof sim.getProvinceDetail!=="function")return null;
     // Never label details from a different live tick as belonging to this snapshot.
     if(sim.snapshot?.tick!==data.snapshot.tick || (sim.worldRevision??0)!==data.worldRevision)return null;
     return data.snapshot.provinces.map(p=>{
       const d=sim.getProvinceDetail(p.id);
       return d?{id:d.id??p.id,goods:d.goods||{}}:null;
     }).filter(Boolean);
   },
   nationName:(id,lang)=>{
     if(id===null || id===undefined || id<0)return lang==="en"?"Unowned":"Unbesetzt";
     return typeof studioUi.nationName==="function"?studioUi.nationName(id):((lang==="en"?"Realm ":"Reich ")+(id+1));
   },
   onFocusProvince:id=>{
     // Close this panel before the host opens its province spotlight.
     ui.hideForOtherPanel();
     viewportAdapter?.focusProvince?.(Number(id),{distance:38,zoom2d:6.5,select:false});
   },
   isBlocked:()=>Boolean(studioUi.qsOpen || studioUi.shortcutsOpen ||
     [...doc.querySelectorAll(".modal-backdrop,#quickSearchOverlay,#shortcutsOverlay,#worldGenModal")]
       .some(el=>ui.visible(el))),
   onVisibilityChange:name=>options.onTradeLayer?.(name==="trade"?ui.getDrawList():null)
 });

 const sync=(force=false)=>{
   if(studioUi.phase24Attachment?.paused)return;
   if(!sim?.snapshot || !sim?.metrics)return;
   if(!force && sim.snapshot===lastSnapshot && sim.metrics===lastMetrics && sim.worldRevision===lastRevision)return;
   lastSnapshot=sim.snapshot;lastMetrics=sim.metrics;lastRevision=sim.worldRevision;
   ui.ingest(readMarketData(sim));
   if(ui.activePanel==="trade")options.onTradeLayer?.(ui.getDrawList());
 };

 // Keyboard shortcuts and programmatic opens in earlier phases also close Phase 24.
 const wrap=(obj,method,before,after)=>{
   if(!obj || typeof obj[method]!=="function")return;
   const original=obj[method];
   const hadOwn=Object.prototype.hasOwnProperty.call(obj,method);
   const wrapped=function(...args){
     before?.(...args);
     const result=original.apply(this,args);
     after?.(...args);
     return result;
   };
   obj[method]=wrapped;
   restorers.push(()=>{if(obj[method]===wrapped){if(hadOwn)obj[method]=original;else delete obj[method];}});
 };
 for(const [controller,methods] of [
   [studioUi.phase21,["showProvinceSpotlight","openForProvince"]],
   [studioUi.phase22,["toggleChronicle","toggleBookmarks","toggleNationCard","openNationCard"]],
   [studioUi.phase23,["open","toggle"]]
 ]){
   for(const method of methods)wrap(controller,method,()=>ui.hideForOtherPanel());
 }
 wrap(studioUi,"setLang",null,lang=>ui.setLang(lang));

 const unsubscribe=typeof sim.onChange==="function"?sim.onChange(()=>sync()):()=>{};
 // SimAdapter.step() does not notify listeners; the host should call sync after each step.
 const timer=window.setInterval(()=>sync(),500);
 const attachment={
   ui,sync,
   resetWorld:()=>{ui.reset();lastSnapshot=null;lastMetrics=null;lastRevision=null;sync(true);},
   detach:()=>{
     unsubscribe();window.clearInterval(timer);
     for(const restore of restorers.reverse())restore();
     ui.destroy();delete studioUi.phase24;delete studioUi.phase24Attachment;
   }
 };
 studioUi.phase24=ui;studioUi.phase24Attachment=attachment;
 sync(true);
 return attachment;
}
/*
 main.js:
   const phase24=attachPhase24ToStudio(ui,sim,viewport);
   phase24.sync(); // after each simulation step
   phase24.resetWorld(); // after loading a save or changing worlds
*/
