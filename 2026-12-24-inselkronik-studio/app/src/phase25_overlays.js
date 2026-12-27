// Phase 25 map overlays. Renderer indices 44..46; existing indices 0..43 are unchanged.
import { OVERLAYS } from "./phase25_adapter.js";
import { t, esc, fmt } from "./phase25_i18n.js";

export const PHASE25_OVERLAY_IDS = Object.freeze({unmet_demand:44, regional_price_index:45, trade_throughput:46});
export const PHASE25_PALETTES = Object.freeze({
  unmet_demand:[[0.10,0.25,0.30],[0.95,0.65,0.20],[0.90,0.12,0.16]],
  regional_price_index:[[0.12,0.35,0.90],[0.92,0.88,0.70],[0.85,0.20,0.30]],
  trade_throughput:[[0.08,0.12,0.28],[0.10,0.65,0.55],[0.95,0.92,0.35]]
});

export function normalizeOverlay(name,data){
  if(!OVERLAYS.includes(name))throw new Error("Unknown Phase 25 overlay: "+name);
  const finite=data.map(x=>Number(x.value)).filter(Number.isFinite);
  let min=finite.length?Math.min(...finite):0;
  let max=finite.length?Math.max(...finite):0;
  if(name==="regional_price_index"){
    const spread=Math.max(1,Math.abs(100-min),Math.abs(max-100));
    min=100-spread;max=100+spread;
  }else min=Math.min(0,min);
  const values=new Float32Array(512);
  for(const x of data){
    if(!Number.isInteger(x.id)||x.id<0||x.id>=512)continue;
    const v=Number(x.value);
    values[x.id]=Number.isFinite(v)&&max>min?Math.max(0,Math.min(1,(v-min)/(max-min))):0;
  }
  return {values,min,max};
}

// Keep Phase 25 controls clear of the Studio footer, status indicators and camera bar.
export function layoutPhase25(){
 const doc=document,win=window,W=win.innerWidth,H=win.innerHeight;
 const gap=8,mobile=W<=760,edge=mobile?4:8;
 const rect=el=>{
  if(!el||el.hidden)return null;
  const cs=win.getComputedStyle(el);
  if(cs.display==="none"||cs.visibility==="hidden"||Number(cs.opacity)===0)return null;
  const r=el.getBoundingClientRect();
  if(r.width<=0||r.height<=0||r.bottom<=0||r.right<=0||r.top>=H||r.left>=W)return null;
  return r;
 };
 const hit=(a,b,pad=0)=>a.left<b.right+pad&&a.right>b.left-pad&&a.top<b.bottom+pad&&a.bottom>b.top-pad;
 const box=(left,top,w,h)=>({left,top,right:left+w,bottom:top+h});
 const set=(el,k,v)=>{v=typeof v==="number"?Math.round(v)+"px":v;if(el.style[k]!==v)el.style[k]=v;};
 const nav=doc.getElementById("p25Nav"),panel=doc.getElementById("p25Panel"),legend=doc.getElementById("p25MapLegend");
 const viewport=rect(doc.querySelector(".viewport-wrap"));
 const lower=[...doc.querySelectorAll("#bottomBar,.status-strip,.status-pill,.vp-overlay.bottom-left,.vp-overlay.bottom-right")]
   .map(rect).filter(r=>r&&r.top>H*.45);
 let bottom=H;
 for(const r of lower)bottom=Math.min(bottom,r.top);
 if(viewport)bottom=Math.min(bottom,viewport.bottom);
 bottom=Math.max(0,bottom-gap);

 const controls=[...doc.querySelectorAll("#bottomBar,.status-strip,.status-pill,.vp-overlay,#vpTopHud,#gfxOverlay,#p4ToolsOverlay,#p24TopbarSlot,.topbar")]
   .map(rect).filter(Boolean);

 if(nav){
  const n=nav.getBoundingClientRect();
  const left=viewport?Math.max(edge,viewport.left+(mobile?2:10)):16;
  let top=bottom-n.height;
  for(let i=0;i<12;i++){
   const b=box(left,top,n.width,n.height);
   const collisions=controls.filter(r=>hit(b,r,3));
   if(!collisions.length)break;
   top=Math.min(...collisions.map(r=>r.top))-gap-n.height;
  }
  set(nav,"left",left);set(nav,"top",Math.max(edge,top));set(nav,"bottom","auto");
 }
 if(panel&&!panel.hidden){
  set(panel,"top",edge);set(panel,"left",edge);set(panel,"right",edge);
  set(panel,"bottom",Math.max(edge,H-bottom));
 }
 if(legend&&!legend.hidden){
  const area=viewport||box(0,0,W,H);
  const minX=Math.max(edge,area.left+(mobile?2:10));
  const maxX=Math.min(W-edge,area.right-(mobile?2:10));
  const minY=Math.max(edge,area.top+gap);
  const maxY=Math.min(H-edge,area.bottom-gap);
  set(legend,"width",Math.min(260,Math.max(120,maxX-minX)));
  const l=legend.getBoundingClientRect(),w=l.width,h=l.height;
  const obstacles=[...controls];
  const nr=rect(nav);if(nr)obstacles.push(nr);
  const xs=[minX,Math.max(minX,maxX-w)];
  const ys=[minY,Math.max(minY,maxY-h)];
  for(const r of obstacles){
   ys.push(r.bottom+gap,r.top-gap-h);
   xs.push(r.right+gap,r.left-gap-w);
  }
  let best=null;
  for(const x of xs)for(const y of ys){
   if(x<minX-.5||y<minY-.5||x+w>maxX+.5||y+h>maxY+.5)continue;
   const b=box(x,y,w,h);
   let overlap=0;
   for(const r of obstacles){
    const iw=Math.max(0,Math.min(b.right+3,r.right)-Math.max(b.left-3,r.left));
    const ih=Math.max(0,Math.min(b.bottom+3,r.bottom)-Math.max(b.top-3,r.top));
    overlap+=iw*ih;
   }
   const score=overlap*10000+(y-minY)*2+(x-minX);
   if(!best||score<best.score)best={x,y,score};
  }
  if(best){set(legend,"left",best.x);set(legend,"top",best.y);}
 }
}

export function attachPhase25Overlays(studioUi,getAdapter,getLang){
  const doc=document,win=window;
  const vp=()=>studioUi?.viewport;
  const legend=doc.createElement("aside");
  legend.id="p25MapLegend";legend.hidden=true;
  legend.setAttribute("aria-live","polite");
  doc.body.append(legend);
  let last=null,active=null,dirty=true,lastEngine=null,lastAdapter=null,lastLang=null;
  const fallback=vp();
  let originalRaster=null,fallbackRaster=null,hadOwnRaster=false;
  if(fallback&&!fallback.engine&&fallback.rendererMode==="canvas2d"&&typeof fallback._rebuildRaster2D==="function"){
   originalRaster=fallback._rebuildRaster2D;
   hadOwnRaster=Object.prototype.hasOwnProperty.call(fallback,"_rebuildRaster2D");
   fallbackRaster=function(...args){
    const name=this.overlay;
    if(!OVERLAYS.includes(name))return originalRaster.apply(this,args);
    let result;
    this.overlay="terrain";
    try{result=originalRaster.apply(this,args);}finally{this.overlay=name;}
    const s=this.snapshot;
    if(!s||!this.imgData||!last||active!==name)return result;
    const data=this.imgData.data,palette=PHASE25_PALETTES[name];
    const colors=Array.from(last.values,z=>{
     const i=z<.5?0:1,u=z<.5?z*2:(z-.5)*2;
     return palette[i].map((c,k)=>(c+(palette[i+1][k]-c)*u)*255);
    });
    for(let idx=0;idx<s.mapW*s.mapH;idx++){
     const pid=s.provinceIdMap[idx];
     if(pid===0xFFFF||pid>=s.provinces.length||pid>=colors.length)continue;
     const shade=s.borderMask?.[idx]>0?.58:1;
     for(let k=0;k<3;k++)data[idx*4+k]=Math.round(colors[pid][k]*shade);
    }
    this.offCtx.putImageData(this.imgData,0,0);
    return result;
   };
   fallback._rebuildRaster2D=fallbackRaster;
  }

  function sync(force=false){
    const v=vp(),engine=v?.engine,adapter=getAdapter(),lang=getLang();
    const current=v?.overlay??engine?.overlay;
    const name=OVERLAYS.includes(current)?current:null;
    if(!name){
      legend.hidden=true;active=null;last=null;
      return;
    }
    if(!force&&!dirty&&name===active&&engine===lastEngine&&adapter===lastAdapter&&lang===lastLang)return;
    dirty=false;active=name;lastEngine=engine;lastAdapter=adapter;lastLang=lang;
    let r;
    try{r=adapter.getOverlay(name);}catch(e){r={status:"error",data:null,error:String(e?.message||e)};}
    const title=esc(t(lang,"ov_"+name));
    const source=adapter.source==="mock"?t(lang,"mapMock"):t(lang,"mapReal");
    let body;
    if(r.status==="ok"){
      last=normalizeOverlay(name,r.data);
      if(engine?.setPhase25OverlayData)engine.setPhase25OverlayData(name,last.values);
      const colors=PHASE25_PALETTES[name].map(c=>"rgb("+c.map(x=>Math.round(x*255)).join(",")+")").join(",");
      body='<div class="p25-legend-bar" style="background:linear-gradient(90deg,'+colors+')"></div>'+
        '<div class="p25-legend-range"><span>'+esc(fmt(last.min,lang,1))+'</span><span>'+esc(fmt(last.max,lang,1))+'</span></div>';
    }else{
      last=null;
      if(engine?.setPhase25OverlayData)engine.setPhase25OverlayData(name,new Float32Array(512));
      body='<p data-p25-missing>'+esc(r.status==="missing"?t(lang,"needs"):(r.error||t(lang,"error")))+'</p>';
    }
    legend.lang=lang;
    legend.dataset.overlay=name;
    legend.dataset.source=adapter.source;
    legend.innerHTML='<div class="p25-legend-head"><strong>'+title+'</strong><button type="button" aria-label="'+esc(t(lang,"mapClose"))+'">×</button></div>'+
      '<div class="p25-legend-source">'+esc(source)+'</div>'+body;
    legend.hidden=false;
    if(v&&!v.engine&&fallbackRaster){v._dirtyRaster=true;v.render();}
    layoutPhase25();
  }

  function show(name){
    if(!OVERLAYS.includes(name)||!vp())return false;
    dirty=true;
    if(typeof studioUi.setOverlay==="function")studioUi.setOverlay(name);
    else vp().setOverlay(name);
    sync(true);
    return vp()?.overlay===name;
  }
  legend.addEventListener("click",e=>{
    if(!e.target.closest("button"))return;
    if(typeof studioUi?.setOverlay==="function")studioUi.setOverlay("terrain");
    else vp()?.setOverlay("terrain");
    sync(true);
  });
  legend.addEventListener("keydown",e=>e.stopPropagation());

  // Load data before the viewport switches, so the first rendered frame is correct.
  const v=vp();
  let wrapped=null,original=null;
  if(v&&typeof v.setOverlay==="function"){
    original=v.setOverlay;
    wrapped=function(id,...rest){
      const result=original.call(this,id,...rest);
      sync(OVERLAYS.includes(this.overlay));
      return result;
    };
    v.setOverlay=wrapped;
  }
  const timer=win.setInterval(()=>sync(),400);
  sync();
  return {
    show,sync,
    invalidate(){dirty=true;sync(true);},
    get active(){return active;},
    get data(){return last;},
    destroy(){
      clearInterval(timer);legend.remove();
      if(fallbackRaster&&fallback._rebuildRaster2D===fallbackRaster){
       if(hadOwnRaster)fallback._rebuildRaster2D=originalRaster;
       else delete fallback._rebuildRaster2D;
       fallback._dirtyRaster=true;fallback.render();
      }
      if(v&&v.setOverlay===wrapped)v.setOverlay=original;
    }
  };
}
