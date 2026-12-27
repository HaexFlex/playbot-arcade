import {createWasmPhase26Adapter,COHORTS} from "./phase26_adapter.js";
import {t,esc,fmt,normalizeLang,readLang} from "./phase26_i18n.js";
import {attachPhase26Overlays,phase26ProvinceName} from "./phase26_overlays.js";

const METRICS=["births","deaths","net","labor"];
export const COMMANDS=[
 ["p26.open","p26Open","cmdOpen",true,"world"],
 ["p26.mode.toggle","p26CmdToggle","cmdToggle",false,"world"],
 ["p26.pyramid.province","p26CmdProvince","cmdProvince",true,"world"],
 ["p26.pyramid.nation","p26CmdNation","cmdNation",true,"world"],
 ["p26.pyramid.world","p26CmdWorld","cmdWorld",true,"world"],
 ["p26.migration","p26CmdMigration","cmdMigration",true,"world"],
 ["p26.labor","p26CmdLabor","laborLink",true,"world"],
 ["p26.arrows.toggle","p26CmdArrows","cmdArrows",false,"world"],
 ["p26.arrows.refugees","p26CmdRefugees","cmdRefugees",false,"world"],
 ...[47,48,49,50,51].map(id=>["p26.layer."+id,"p26CmdLayer"+id,"cmd_layer_"+id,false,"world"])
];

export function attachPhase26ToStudio(ui,sim){
 const doc=document,win=window;
 const adapter=createWasmPhase26Adapter(sim);
 let lang=normalizeLang(ui?.lang)||readLang(win);
 const tr=(k,v)=>t(lang,k,v),E=(k,v)=>esc(tr(k,v));
 const f=(v,d=0,s=false)=>fmt(v,lang,d,s);
 const state={open:false,scope:"world",province:0,nation:0,follow:true,units:"absolute",comparison:"parent",period:"current",
   confirmOff:false,error:null,metrics:[...METRICS],details:new Set()};
 const nav=doc.createElement("div");nav.id="p26Nav";nav.className="p26-nav";
 nav.innerHTML=COMMANDS.map(([,id,,opens])=>'<button type="button" id="'+id+'" data-p26-command="'+id+'"'+(opens?' aria-controls="p26Panel" aria-expanded="false"':"")+'></button>').join("");
 const panel=doc.createElement("section");
 panel.id="p26Panel";panel.className="p26-panel";panel.hidden=true;
 panel.setAttribute("role","dialog");panel.setAttribute("aria-labelledby","p26Title");
 doc.body.append(nav,panel);

 function loadPreferences(){
   const p=ui?.layout?.phase26||{};
   state.follow=! ["province","nation","world"].includes(p.defaultScope);
   state.scope=state.follow?"world":p.defaultScope;
   state.metrics=Array.isArray(p.metrics)?METRICS.filter(m=>p.metrics.includes(m)):[...METRICS];
   state.units=p.units==="percent"?"percent":"absolute";
   syncSelection(true);
 }
 function savePreferences(change){
   if(!ui)return;
   ui.layout=ui.layout||{};
   ui.layout.phase26={...(ui.layout.phase26||{}),...change};
   ui._saveLayout?.();
 }
 let lastSelection=null,lastRevision=sim?.worldRevision;
 function selected(){
   const v=ui?.viewport?.selectedProv;
   if(v===null||v===undefined)return null;
   const n=Number(v);
   return (sim?.snapshot?.provinces||[]).some(p=>p.id===n)?n:null;
 }
 function owner(id){
   return (sim?.snapshot?.provinces||[]).find(p=>p.id===id)?.owner;
 }
 function syncSelection(force=false){
   const sel=selected();
   let changed=false;
   if(lastRevision!==sim?.worldRevision){lastRevision=sim?.worldRevision;lastSelection=null;state.province=0;state.nation=0;changed=true;}
   if(force||sel!==lastSelection){
     lastSelection=sel;
     if(sel!==null){
       state.province=sel;
       const o=owner(sel);if(Number.isInteger(o)&&o>=0&&(sim.snapshot?.nations||[]).some(n=>n.id===o))state.nation=o;
       if(state.follow)state.scope="province";
     }else if(state.follow)state.scope="world";
     changed=true;
   }
   return changed;
 }
 function provinceName(id){
   return phase26ProvinceName(ui,sim,id,lang);
 }
 function nationName(id){
   if(!Number.isInteger(id)||id<0||id===65535)return tr("unowned");
   try{return ui?.nationName?.(id)||tr("nation")+" #"+(id+1);}catch{return tr("nation")+" #"+(id+1);}
 }
 function options(values,current){
   return values.map(([v,l])=>'<option value="'+esc(v)+'"'+(String(v)===String(current)?" selected":"")+'>'+esc(l)+'</option>').join("");
 }
 function select(field,label,values,current){
   return '<label class="p26-field"><span>'+E(label)+'</span><select data-p26-field="'+field+'">'+options(values,current)+'</select></label>';
 }
 function currentId(){return state.scope==="province"?state.province:state.scope==="nation"?state.nation:-1;}
 function scopeName(){
   return state.scope==="province"?provinceName(state.province):state.scope==="nation"?nationName(state.nation):tr("world");
 }

 function pyramid(d,base){
   const u=d.unit;
   let comp=d.comparison,compLabel=d.comparisonLabel?tr(d.comparisonLabel):"";
   let note="";
   if(state.comparison==="history"){
     const target=base.tick-10*(base.ticks_per_year||4);
     const hist=(base.history||[]).filter(h=>h.tick<=target).at(-1);
     let ages=null;
     if(hist&&state.scope==="world")ages=hist.world;
     if(hist&&state.scope==="nation")ages=hist.nations?.[state.nation];
     if(ages){comp={ages,total:ages.reduce((a,b)=>a+b,0)};compLabel=tr("history");}
     else note='<p class="p26-muted">'+E("historyMissing")+'</p>';
   }
   if(!comp){
     const history=base.history||[];
     const target=base.tick-10*(base.ticks_per_year||4);
     const hist=history.filter(h=>h.tick<=target).at(-1)||history[0];
     if(hist?.world){
       comp={ages:hist.world,total:hist.world.reduce((a,b)=>a+b,0)};
       compLabel=hist.tick<=target?tr("history"):tr("tick")+" "+f(hist.tick);
       note="";
     }else{
       comp={ages:u.labor,total:u.total};
       compLabel=tr("labor");
     }
   }
   const percent=state.units==="percent";
   const left=u.ages.map(v=>u.total>0?v/u.total:0);
   const right=comp?comp.ages.map(v=>comp.total>0?v/comp.total:0):Array(6).fill(0);
   const max=Math.max(.01,...left,...right);
   const W=520,H=238,center=260,gap=37,barMax=155;
   let rows="";
   for(let i=5;i>=0;i--){
     const y=12+(5-i)*37;
     const lw=left[i]/max*barMax,rw=right[i]/max*barMax;
     const lv=percent?f(left[i]*100,1)+" %":f(u.ages[i]);
     const rv=comp?(percent?f(right[i]*100,1)+" %":f(comp.ages[i])):"—";
     const label=COHORTS[i]+" "+tr("years")+": "+f(u.ages[i])+" ("+f(left[i]*100,1)+" %)"+(comp?" · "+compLabel+": "+f(comp.ages[i])+" ("+f(right[i]*100,1)+" %)":"");
     rows+='<g class="p26-cohort" data-cohort="'+i+'" data-value="'+u.ages[i]+'" tabindex="0" role="img" aria-label="'+esc(label)+'"><title>'+esc(label)+'</title>'+
       '<rect class="p26-hit" x="0" y="'+(y-3)+'" width="520" height="34" rx="4"/>'+
       '<rect x="'+(center-gap-lw).toFixed(2)+'" y="'+y+'" width="'+lw.toFixed(2)+'" height="27" rx="3" fill="#79d0c3"/>'+
       '<rect x="'+(center+gap)+'" y="'+y+'" width="'+rw.toFixed(2)+'" height="27" rx="3" fill="#e8c77f"/>'+
       '<text x="'+center+'" y="'+(y+18)+'" text-anchor="middle" class="p26-age">'+COHORTS[i]+'</text>'+
       '<text x="'+(center-gap-lw-6).toFixed(2)+'" y="'+(y+18)+'" text-anchor="end">'+esc(lv)+'</text>'+
       (comp?'<text x="'+(center+gap+rw+6).toFixed(2)+'" y="'+(y+18)+'">'+esc(rv)+'</text>':"")+'</g>';
   }
   const tableRows=d.cohorts.map(c=>'<tr><th scope="row">'+c.label+'</th><td>'+f(c.population)+'</td><td>'+f(c.share*100,1)+' %</td>'+
     (comp?'<td>'+f(comp.ages[c.index])+'</td>':"")+'</tr>').join("");
   return '<div class="p26-legend"><span><i class="p26-current"></i>'+esc(scopeName())+'</span>'+(comp?'<span><i class="p26-compare"></i>'+esc(compLabel)+'</span>':"")+'</div>'+
     '<svg id="p26Pyramid" class="p26-pyramid" viewBox="0 0 '+W+' '+H+'" role="group" aria-label="'+E("pyramid")+'" data-total="'+u.total+'" data-sum="'+d.sum+'">'+rows+'</svg>'+
     '<p class="p26-muted">'+E(percent?"pyramidNote":"absoluteNote")+'</p>'+note+
     '<details data-p26-detail="table"'+(state.details.has("table")?" open":"")+'><summary>'+E("table")+'</summary><table><thead><tr><th>'+E("age")+'</th><th>'+E("population")+'</th><th>'+E("share")+'</th>'+(comp?'<th>'+esc(compLabel)+'</th>':"")+'</tr></thead><tbody>'+tableRows+'</tbody></table></details>';
 }

 function ensureLinks(){
   for(const [paneId,id,label,labor] of [["pane-society","p26SocietyOpen","title",false],["pane-economy","p26EconomyOpen","laborLink",true]]){
     const pane=doc.getElementById(paneId);if(!pane)continue;
     let b=doc.getElementById(id);
     if(!b||!pane.contains(b)){
       b=doc.createElement("button");b.type="button";b.id=id;b.className="p26-entry";
       b.setAttribute("aria-controls","p26Panel");
       b.addEventListener("click",()=>open(labor?"labor":undefined));
       pane.prepend(b);
     }
     const text=tr(label);
     if(b.textContent!==text)b.textContent=text;
   }
 }

 function render(){
   for(const [,id,key,opens] of COMMANDS){
     const b=doc.getElementById(id);
     if(b){b.textContent=tr(key);if(opens)b.setAttribute("aria-expanded",String(state.open));}
   }
   ensureLinks();
   if(!state.open)return;
   const active=doc.activeElement;
   let focusKey=null;
   if(active&&panel.contains(active)){
     if(active.id)focusKey='[id="'+active.id+'"]';
     else if(active.dataset.p26Field)focusKey='[data-p26-field="'+active.dataset.p26Field+'"]';
     else if(active.dataset.p26Key)focusKey='[data-p26-key="'+active.dataset.p26Key+'"]';
     else if(active.dataset.cohort!==undefined)focusKey='[data-cohort="'+active.dataset.cohort+'"]';
   }
   const scroll=panel.querySelector(".p26-body")?.scrollTop||0;
   let body="";
   const all=adapter.all();
   if(all.status!=="ok"){
     body=all.status==="missing"?'<div class="p26-card" data-p26-missing><h3>'+E("needs")+'</h3><p>'+E("needsText")+'</p></div>':
       '<div class="p26-card" role="alert">'+E("error")+': '+esc(all.error)+'</div>';
   }else{
     const base=all.data;
     const provinces=base.enabled?base.provinces:(sim.snapshot?.provinces||[]);
     if(!provinces.some(p=>p.id===state.province))state.province=provinces[0]?.id??0;
     const nations=base.enabled?base.nations:(sim.snapshot?.nations||[]);
     if(!nations.some(n=>n.id===state.nation))state.nation=nations[0]?.id??0;
     body+='<div class="p26-toolbar"><label class="p26-switch"><input type="checkbox" role="switch" id="p26Mode"'+(base.enabled?" checked":"")+'><span>'+E("mode")+'</span><strong>'+E(base.enabled?"on":"off")+'</strong></label>'+
       '<button type="button" id="p26Advance" data-p26-action="advance">'+E("advance")+'</button><span class="p26-muted">'+E("tick")+' '+f(base.tick)+'</span></div>';
     if(state.confirmOff)body+='<div class="p26-notice" id="p26Confirm" role="alertdialog" aria-label="'+E("mode")+'"><p>'+E("confirmOff")+'</p><div class="p26-toolbar"><button type="button" id="p26ConfirmOff" data-p26-action="confirm-off">'+E("confirmOffYes")+'</button><button type="button" data-p26-action="cancel-off">'+E("cancel")+'</button></div></div>';
     const load=sim.phase26LoadStatus;
     if(load&&load.revision===sim.worldRevision){
       if(load.status==="migrated"||load.status==="legacy")body+='<p class="p26-notice" data-p26-load="'+load.status+'" role="status">'+E(load.status)+'</p>';
       if(load.mismatches>0)body+='<p class="p26-notice" role="status">'+E("mismatches",{n:load.mismatches})+'</p>';
     }
     if(!base.enabled)body+='<div class="p26-card"><p>'+E("disabled")+'</p></div>';
     else{
       body+='<div class="p26-toolbar p26-scopes" role="group" aria-label="'+E("scope")+'">'+
         ["province","nation","world"].map(s=>'<button type="button" data-p26-scope="'+s+'" data-p26-key="scope-'+s+'" aria-pressed="'+(state.scope===s)+'">'+E(s)+'</button>').join("")+'</div>';
       body+='<div class="p26-toolbar">';
       if(state.scope==="province")body+=select("province","selectProvince",provinces.map(p=>[p.id,provinceName(p.id)]),state.province);
       if(state.scope==="nation")body+=select("nation","selectNation",nations.map(n=>[n.id,nationName(n.id)]),state.nation);
       body+=select("period","period",[["current",tr("current")],["cumulative",tr("cumulative")]],state.period)+'</div>';
       const r=adapter.pyramid(state.scope,currentId(),base);
       if(r.status!=="ok")body+='<div role="alert">'+E("error")+': '+esc(r.error)+'</div>';
       else{
         const d=r.data,u=d.unit,ev=u[state.period]||u.current;
         const values={births:f(ev.births),deaths:f(ev.deaths),net:f(ev.net_migration,0,true),labor:f(u.labor_total)};
         body+='<dl class="p26-metrics">'+state.metrics.map(k=>'<div data-p26-metric="'+k+'"><dt>'+E(k)+'</dt><dd>'+esc(values[k])+'</dd></div>').join("")+'</dl>';
         const mobile=win.innerWidth<=760;
         const m=adapter.migration(state.scope,currentId(),mobile?5:10);
         let flows="";
         if(m.status!=="ok")flows='<p role="alert">'+E("error")+'</p>';
         else if(!m.data.flows.length)flows='<p class="p26-muted">'+E("noMigration")+'</p>';
         else flows='<ol class="p26-flows">'+m.data.flows.map((x,i)=>{
           const tip=x.by_age.map((v,j)=>COHORTS[j]+": "+f(v)).join(" · ");
           return '<li><div class="p26-flow"><button type="button" class="p26-link" data-p26-focus="'+x.from_prov+'" data-p26-key="from-'+i+'" title="'+E("focus")+'">'+esc(provinceName(x.from_prov))+'</button><span aria-hidden="true">→</span><button type="button" class="p26-link" data-p26-focus="'+x.to_prov+'" data-p26-key="to-'+i+'" title="'+E("focus")+'">'+esc(provinceName(x.to_prov))+'</button></div>'+
             '<div class="p26-flow-meta" title="'+esc(tip)+'"><strong>'+f(x.volume)+' '+E("people")+'</strong><span>'+E("cause"+x.cause)+' · '+E(x.is_sea?"sea":"land")+'</span></div></li>';
         }).join("")+'</ol>';
         body+='<div class="p26-grid"><section class="p26-card"><div class="p26-card-head"><h3>'+E("pyramid")+'</h3><strong>'+f(u.total)+' '+E("people")+'</strong></div>'+
           '<div class="p26-toolbar">'+select("units","units",[["absolute",tr("absolute")],["percent",tr("percent")]],state.units)+
           select("comparison","comparison",[["parent",tr("parent")],["history",tr("history")]],state.comparison)+'</div>'+
           (u.total>0?"":'<p class="p26-muted">'+E("empty")+'</p>')+pyramid(d,base)+
           '<h4>'+E("deathsByCause")+'</h4><dl class="p26-causes">'+
           [["natural","natural_deaths"],["famine","famine_deaths"],["disease","disease_deaths"],["war","war_deaths"]].map(([k,v])=>'<div><dt>'+E(k)+'</dt><dd>'+f(ev[v])+'</dd></div>').join("")+
           '<div><dt>'+E("dependency")+'</dt><dd>'+f((u.dependency_ratio||0)*100,1)+' %</dd></div></dl></section>'+
           '<section class="p26-card" id="p26Migration" tabindex="-1"><div class="p26-card-head"><h3>'+E("migration")+'</h3><button type="button" id="p26PanelArrows" data-p26-action="arrows">'+E("mapShowArrows")+'</button></div><p class="p26-muted">'+E("migrationHint")+'</p>'+flows+'</section></div>';
         body+='<section class="p26-card" id="p26Labor" tabindex="-1"><div class="p26-card-head"><h3>'+E("laborByAge")+'</h3><strong>'+f(u.labor_total)+' · '+f((u.labor_share||0)*100,1)+' %</strong></div><div class="p26-labor">'+
           d.cohorts.map(c=>'<div><span>'+c.label+' '+E("years")+'</span><strong>'+f(c.labor)+'</strong></div>').join("")+'</div></section>';
       }
     }
     const params=base.params||adapter.params();
     body+='<details class="p26-card" data-p26-detail="params"'+(state.details.has("params")?" open":"")+'><summary>'+E("parameters")+'</summary><div class="p26-toolbar">'+
       ["fertility","mortality","migrationRate"].map((k,i)=>'<label class="p26-field"><span>'+E(k)+' (0–2)</span><input type="number" min="0" max="2" step="0.1" value="'+params[i]+'" data-p26-param="'+i+'" data-p26-key="param-'+i+'"></label>').join("")+
       '<label class="p26-check"><input type="checkbox" data-p26-param="3" data-p26-key="param-3"'+(params[3]?" checked":"")+'>'+E("coupling")+'</label></div></details>';
     body+='<details class="p26-card" data-p26-detail="settings"'+(state.details.has("settings")?" open":"")+'><summary>'+E("settings")+'</summary><div class="p26-toolbar">'+
       select("defaultScope","defaultScope",[["follow",tr("follow")],["province",tr("province")],["nation",tr("nation")],["world",tr("world")]],ui?.layout?.phase26?.defaultScope||"follow")+
       '<span>'+E("visibleMetrics")+':</span>'+METRICS.map(k=>'<label class="p26-check"><input type="checkbox" data-p26-visible="'+k+'" data-p26-key="visible-'+k+'"'+(state.metrics.includes(k)?" checked":"")+'>'+E(k)+'</label>').join("")+'</div></details>';
   }
   if(state.error)body='<p class="p26-notice" role="alert">'+E("error")+': '+esc(state.error)+'</p>'+body;
   panel.innerHTML='<header class="p26-head"><div><h2 id="p26Title">'+E("title")+'</h2></div><button type="button" id="p26Close" data-p26-action="close" aria-label="'+E("close")+'">×</button></header><div class="p26-body">'+body+'</div>';
   panel.querySelector(".p26-body").scrollTop=scroll;
   scheduleClip();
   if(focusKey)panel.querySelector(focusKey)?.focus({preventScroll:true});
 }
 function refresh(){syncSelection();render();}
 // Hide only the text fragments that would be cut by the lower scroll edge.
 // The content itself remains fully reachable by scrolling.
 let clipFrame=0;
 function clipPartialLines(){
   clipFrame=0;
   const body=panel.querySelector(".p26-body");
   if(!body||panel.hidden)return;
   const r=body.getBoundingClientRect(),bottom=r.top+body.clientTop+body.clientHeight;
   let cut=bottom;
   if(body.scrollTop+body.clientHeight<body.scrollHeight-1){
     const consider=q=>{
       if(q.width>0&&q.height>0&&q.top<bottom-.5&&q.bottom>bottom+.5&&q.top>r.top+20)
         cut=Math.min(cut,q.top-1);
     };
     const walker=doc.createTreeWalker(body,4);
     const range=doc.createRange();
     let node;
     while((node=walker.nextNode())){
       if(!node.textContent.trim())continue;
       const parent=node.parentElement;
       if(!parent||parent.closest("details:not([open]) > :not(summary)"))continue;
       const pr=parent.getBoundingClientRect();
       if(pr.bottom<bottom-40||pr.top>bottom)continue;
       range.selectNodeContents(node);
       for(const q of range.getClientRects())consider(q);
     }
     for(const el of body.querySelectorAll("button,select,input")){
       const q=el.getBoundingClientRect();
       if(q.height<80)consider(q);
     }
   }
   const hidden=Math.max(0,r.bottom-cut);
   body.style.clipPath=cut<bottom?"inset(0 0 "+hidden.toFixed(1)+"px 0)":"";
 }
 function scheduleClip(){
   if(!clipFrame)clipFrame=win.requestAnimationFrame(clipPartialLines);
 }
 panel.addEventListener("scroll",scheduleClip,true);
 panel.addEventListener("toggle",scheduleClip,true);
 win.addEventListener("resize",scheduleClip);

 function updateMap(){
   try{ui?.viewport?.loadSnapshot?.(sim.snapshot);ui?.updateLiveViews?.();}catch(e){state.error=String(e?.message||e);}
 }
 function open(view){
   try{ui?.phase25?.close?.();}catch{}
   for(const k of ["phase22","phase23","phase24"])try{ui?.[k]?.closeAll?.();}catch{}
   try{ui?.phase21?.closeProvinceSpotlight?.();}catch{}
   state.open=true;panel.hidden=false;panel.classList.add("uiv22-sheet");
   refresh();scheduleClip();
   const target=view==="labor"?"p26Labor":view==="migration"?"p26Migration":null;
   if(target)doc.getElementById(target)?.scrollIntoView({block:"start"});
 }
 function close(){
   state.open=false;state.confirmOff=false;panel.hidden=true;
   render();
 }
 function guarded(fn){
   state.error=null;
   try{
     if(ui?.restoreBusy||sim?._p26Import)throw new Error(tr("busy"));
     fn();
   }catch(e){state.error=String(e?.message||e);}
   refresh();
   map?.sync(true);
 }
 function toggle(){
   if(!adapter.supported()){open();return;}
   if(adapter.mode()===1){
     if(!state.open)open();
     state.confirmOff=true;render();
     doc.getElementById("p26ConfirmOff")?.focus({preventScroll:true});
   }else guarded(()=>{adapter.setMode(1);updateMap();});
 }
 nav.addEventListener("click",e=>{
   const b=e.target.closest("[data-p26-command]");if(!b)return;
   switch(b.id){
     case "p26Open":if(state.open)close();else open();break;
     case "p26CmdToggle":toggle();break;
     case "p26CmdProvince":syncSelection();state.scope="province";state.follow=false;open();break;
     case "p26CmdNation":syncSelection();state.scope="nation";state.follow=false;open();break;
     case "p26CmdWorld":syncSelection();state.scope="world";state.follow=false;open();break;
     case "p26CmdMigration":open("migration");break;
     case "p26CmdLabor":open("labor");break;
     case "p26CmdArrows":if(map){close();map.toggle();}break;
     case "p26CmdRefugees":if(map){close();map.refugees();}break;
     default:{
       const m=/^p26CmdLayer(4[7-9]|5[01])$/.exec(b.id);
       if(m&&map){const names=["age_youth","age_elderly","natural_growth","net_migration_cohorts","labor_availability"];map.show(names[Number(m[1])-47]);}
     }
   }
 });
 panel.addEventListener("click",e=>{
   const b=e.target.closest("button");if(!b||!panel.contains(b))return;
   if(b.dataset.p26Scope){
     state.scope=b.dataset.p26Scope;state.follow=false;
     if(state.scope==="nation"){
       const o=owner(state.province);
       if((sim.snapshot?.nations||[]).some(n=>n.id===o))state.nation=o;
     }
     render();return;
   }
   if(b.dataset.p26Focus!==undefined){
     const id=Number(b.dataset.p26Focus);
     state.province=id;state.scope="province";state.follow=false;
     const o=owner(id);if((sim.snapshot?.nations||[]).some(n=>n.id===o))state.nation=o;
     suppressOthersUntil=performance.now()+1000;
     ui?.focusProvince?.(id,{select:true,inspect:false,toast:false,source:"phase26"});
     try{ui?.phase21?.closeProvinceSpotlight?.();}catch{}
     lastSelection=selected();
     refresh();return;
   }
   switch(b.dataset.p26Action){
     case "close":close();break;
     case "arrows":if(map){close();map.setArrows(true);}break;
     case "advance":guarded(()=>{ui?.onSpeedChange?.(0);if(typeof ui?.onStep==="function")ui.onStep(4);else sim.step(4);updateMap();});break;
     case "confirm-off":state.confirmOff=false;guarded(()=>{ui?.onSpeedChange?.(0);adapter.setMode(0,{rebuild:true});ui?.reloadWorldView?.();ui?.phase25?.refresh();});break;
     case "cancel-off":state.confirmOff=false;render();break;
   }
 });
 panel.addEventListener("change",e=>{
   const el=e.target;
   if(el.id==="p26Mode"){toggle();return;}
   if(el.dataset.p26Param!==undefined){
     const id=Number(el.dataset.p26Param);
     const value=id===3?(el.checked?1:0):(el.value.trim()===""?NaN:Number(el.value));
     guarded(()=>{adapter.setParam(id,value);updateMap();});return;
   }
   if(el.dataset.p26Visible){
     const k=el.dataset.p26Visible;
     state.metrics=METRICS.filter(m=>m===k?el.checked:state.metrics.includes(m));
     savePreferences({metrics:[...state.metrics]});render();return;
   }
   const k=el.dataset.p26Field;if(!k)return;
   if(k==="province"){
     state.province=Number(el.value);state.follow=false;
     const o=owner(state.province);if((sim.snapshot?.nations||[]).some(n=>n.id===o))state.nation=o;
   }else if(k==="nation"){state.nation=Number(el.value);state.follow=false;}
   else if(k==="defaultScope"){
     savePreferences({defaultScope:el.value});
     if(el.value==="follow"){state.follow=true;syncSelection(true);}
     else{state.follow=false;state.scope=el.value;}
   }else if(["units","comparison","period"].includes(k)){
     state[k]=el.value;
     if(k==="units")savePreferences({units:el.value});
   }
   render();
 });
 panel.addEventListener("toggle",e=>{
   const k=e.target?.dataset?.p26Detail;if(!k)return;
   if(e.target.open)state.details.add(k);else state.details.delete(k);
 },true);
 panel.addEventListener("keydown",e=>{
   if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();close();return;}
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k")return;
   e.stopPropagation();
 });
 function setLang(l){lang=normalizeLang(l)||lang;refresh();map?.setLang(lang);}
 function notify(key){
   const msg=tr(key,{n:sim.phase26LoadStatus?.mismatches||0});
   ui?.showToast?.(msg);ui?.addLog?.(msg);
 }

 // Close this panel when another major panel opens.
 const otherIds=["p25Panel","p24Panel","p23LedgerDrawer","p23CompareDrawer","p23PostcardDrawer","p22ChronicleDrawer","p21ProvinceSpotlight"];
 let suppressOthersUntil=0;
 const observer=new MutationObserver(records=>{
   if(!state.open)return;
   for(const r of records){
     const el=r.target;
     if(el.id==="p21ProvinceSpotlight"&&performance.now()<suppressOthersUntil){
       try{ui?.phase21?.closeProvinceSpotlight?.();}catch{}
       continue;
     }
     if(!el.hidden){const cs=getComputedStyle(el);if(cs.display!=="none"&&cs.visibility!=="hidden"&&el.getBoundingClientRect().width>0){close();break;}}
   }
 });
 for(const id of otherIds){const el=doc.getElementById(id);if(el)observer.observe(el,{attributes:true,attributeFilter:["hidden","class","style"]});}
 const linkObserver=new MutationObserver(()=>ensureLinks());
 for(const id of ["pane-society","pane-economy"]){const el=doc.getElementById(id);if(el)linkObserver.observe(el,{childList:true});}

 let lastSnapshot=sim?.snapshot,lastWidth=win.innerWidth;
 const timer=win.setInterval(()=>{
   let changed=false;
   const host=normalizeLang(ui?.lang);
   if(host&&host!==lang){lang=host;changed=true;}
   if(syncSelection())changed=true;
   if(sim?.snapshot!==lastSnapshot){lastSnapshot=sim?.snapshot;changed=true;}
   if(win.innerWidth!==lastWidth){lastWidth=win.innerWidth;changed=true;}
   if(!doc.getElementById("p26SocietyOpen")||!doc.getElementById("p26EconomyOpen"))ensureLinks();
   if(!changed)return;
   const a=doc.activeElement;
   if(state.open&&panel.contains(a)&&(a.tagName==="SELECT"||(a.tagName==="INPUT"&&a.type==="number")))return;
   render();
 },600);
 // Inspector panes replace their contents when rendered; restore entry links immediately.
 const wrapped=[];
 if(ui)for(const name of ["renderSocietyTab","renderEconomyTab","selectInspectorTab"]){
   if(typeof ui[name]!=="function")continue;
   const original=ui[name];
   const own=Object.prototype.hasOwnProperty.call(ui,name);
   const wrapper=function(...args){
     const result=original.apply(this,args);
     ensureLinks();
     return result;
   };
   ui[name]=wrapper;
   wrapped.push(()=>{if(ui[name]===wrapper){if(own)ui[name]=original;else delete ui[name];}});
 }
 loadPreferences();render();
 let map=null;
 map=attachPhase26Overlays(ui,sim,adapter,{close,refresh});
 const controller={open,close,refresh,setLang,toggle,notify,loadPreferences:()=>{loadPreferences();map?.load(true);render();},adapter,state,map,
   destroy(){win.removeEventListener("resize",scheduleClip);if(clipFrame)cancelAnimationFrame(clipFrame);map?.destroy();clearInterval(timer);for(const restore of wrapped)restore();observer.disconnect();linkObserver.disconnect();nav.remove();panel.remove();doc.getElementById("p26SocietyOpen")?.remove();doc.getElementById("p26EconomyOpen")?.remove();}};
 if(ui)ui.phase26=controller;
 return controller;
}
