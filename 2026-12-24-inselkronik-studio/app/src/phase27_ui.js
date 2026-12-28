import {attachPanelLayout} from "./phase29_layout.js";
import {createWasmPhase27Adapter} from "./phase27_adapter.js";
import {t,esc,fmt,normalizeLang,readLang} from "./phase27_i18n.js";
import {phase26ProvinceName} from "./phase26_overlays.js";
import {attachPhase27Overlays,PHASE27_LAYERS} from "./phase27_overlays.js";
import {identityColor} from "./phase27_renderer.js";
import {identityName} from "./phase29_identity.js";
export {identityColor};

const DIMS=["culture","religion","ideology"];
const TABS=["province","nation","world","chronicle"];
export const COMMANDS=[
 ["p27.open","p27Open","cmdOpen",true],
 ["p27.mode.toggle","p27CmdToggle","cmdToggle",false],
 ["p27.province","p27CmdProvince","cmdProvince",true],
 ["p27.nation","p27CmdNation","cmdNation",true],
 ["p27.world","p27CmdWorld","cmdWorld",true],
 ["p27.chronicle","p27CmdChronicle","cmdChronicle",true],
 ["p27.tree","p27CmdTree","cmdTree",true],
 ["p27.policy","p27CmdPolicy","cmdPolicy",true],
 ["p27.arrows.toggle","p27CmdArrows","cmdArrows",false],
 ...[52,53,54,55,56,57].map(id=>["p27.layer."+id,"p27CmdLayer"+id,"cmd_layer_"+id,false])
];
export function attachPhase27ToStudio(ui,sim){
 const doc=document,win=window;
 const adapter=createWasmPhase27Adapter(sim);
 let lang=normalizeLang(ui?.lang)||readLang(win);
 const tr=(k,v)=>t(lang,k,v),E=(k,v)=>esc(tr(k,v));
 const f=(v,d=0)=>fmt(v,lang,d);
 const pct=v=>v>0&&v<.0005?"< "+f(.1,1)+" %":f(v*100,1)+" %";
 const state={open:false,scope:"world",province:0,nation:0,confirmOff:false,error:null,visible:[...DIMS],minimum:.01,
   historyDim:"culture",period:"cumulative",filter:"all",details:new Set()};
 const nav=doc.createElement("div");nav.id="p27Nav";nav.className="p27-nav";
 nav.innerHTML=COMMANDS.map(([,id,,opens])=>'<button type="button" id="'+id+'" data-p27-command="'+id+'"'+(opens?' aria-controls="p27Panel"':"")+(id==="p27Open"?' aria-expanded="false"':"")+'></button>').join("");
 const panel=doc.createElement("section");
 panel.id="p27Panel";panel.className="p27-panel";panel.hidden=true;
 panel.setAttribute("role","dialog");panel.setAttribute("aria-labelledby","p27Title");
 doc.body.append(nav,panel);
 let registry=null,lastSelection=null,lastRevision=sim?.worldRevision;
 let map=null;

 function loadPreferences(){
   const p=ui?.layout?.phase27||{};
   state.visible=Array.isArray(p.visible)?DIMS.filter(d=>p.visible.includes(d)):[...DIMS];
   state.minimum=[.01,.02,.05,.1].includes(Number(p.minimum))?Number(p.minimum):.01;
 }
 function savePreferences(change){
   if(!ui)return;
   ui.layout=ui.layout||{};
   ui.layout.phase27={...(ui.layout.phase27||{}),...change};
   ui._saveLayout?.();
 }
 const tpy=()=>Math.max(1,Number(sim?.params?.["simulation.ticks_per_year"])||4);
 function selected(){
   const v=ui?.viewport?.selectedProv;
   if(v===null||v===undefined)return null;
   const n=Number(v);
   return (sim?.snapshot?.provinces||[]).some(p=>p.id===n)?n:null;
 }
 function owner(id){return (sim?.snapshot?.provinces||[]).find(p=>p.id===id)?.owner;}
 function setProvince(id){
   state.province=id;
   const o=owner(id);
   if((sim?.snapshot?.nations||[]).some(n=>n.id===o))state.nation=o;
 }
 function syncSelection(force=false){
   let changed=false;
   if(lastRevision!==sim?.worldRevision){lastRevision=sim?.worldRevision;lastSelection=null;state.province=0;state.nation=0;changed=true;}
   const sel=selected();
   if(force||sel!==lastSelection){
     lastSelection=sel;
     if(sel!==null){setProvince(sel);if(force&&state.scope!=="chronicle")state.scope="province";}
     changed=true;
   }
   return changed;
 }
 function provinceName(id){
   const name=phase26ProvinceName(ui,sim,id,lang);
   return /^(Provinz|Province) #\d+$/.test(name)?tr("province")+" #"+id:name;
 }
 function nationName(id){
   if(!Number.isInteger(id)||id<0||id===65535)return tr("unowned");
   try{return ui?.nationName?.(id)||tr("nation")+" #"+(id+1);}catch{return tr("nation")+" #"+(id+1);}
 }
 function groupName(dim,id){
   if(dim==="ideology")return tr("ideology"+id);
   return identityName(sim,dim,id,{lang,registry});
 }
 function groupTip(dim,id){
   const name=groupName(dim,id);
   if(dim==="ideology")return name;
   return name+" ("+tr(dim+"Number",{n:Number(id)+1})+")";
 }
 function options(values,current){
   return values.map(([v,l])=>'<option value="'+esc(v)+'"'+(String(v)===String(current)?" selected":"")+'>'+esc(l)+'</option>').join("");
 }
 function select(field,label,values,current,attrs=""){
   return '<label class="p27-field"><span>'+E(label)+'</span><select data-p27-field="'+field+'" data-p27-key="'+field+'"'+attrs+'>'+options(values,current)+'</select></label>';
 }
 function focusButton(id,key){
   return '<button type="button" class="p27-link" data-p27-focus="'+id+'" data-p27-key="'+esc(key)+'">'+esc(provinceName(id))+'</button>';
 }
 function detail(key,title,content){
   return '<details class="p27-card" data-p27-detail="'+key+'"'+(state.details.has(key)?" open":"")+'><summary>'+E(title)+'</summary>'+content+'</details>';
 }
 function distribution(u,dim){
   const values=u[dim]||[];
   const groups=values.map((v,id)=>({id,v})).filter(g=>g.v>=state.minimum).sort((a,b)=>b.v-a.v||a.id-b.id);
   const rest=values.reduce((s,v,id)=>s+(v<state.minimum?v:0),0);
   let bar=groups.map(g=>'<span style="width:'+(g.v*100).toFixed(3)+'%;background:'+identityColor(dim,g.id,registry)+'" title="'+esc(groupTip(dim,g.id)+": "+pct(g.v))+'"></span>').join("");
   if(rest>1e-9)bar+='<span style="width:'+(rest*100).toFixed(3)+'%;background:#65717e" title="'+esc(tr("others")+": "+pct(rest))+'"></span>';
   const legend=groups.map(g=>'<li><i style="background:'+identityColor(dim,g.id,registry)+'"></i><span title="'+esc(groupTip(dim,g.id))+'">'+esc(groupName(dim,g.id))+'</span><strong>'+pct(g.v)+'</strong></li>').join("")+
     (rest>1e-9?'<li><i style="background:#65717e"></i><span>'+E("others")+'</span><strong>'+pct(rest)+'</strong></li>':"");
   return '<section class="p27-card" data-p27-dim="'+dim+'"><div class="p27-card-head"><h3>'+E(dim)+'</h3></div><div class="p27-bar" role="img" aria-label="'+
     esc(tr(dim)+": "+groups.map(g=>groupName(dim,g.id)+" "+pct(g.v)).concat(rest>1e-9?[tr("others")+" "+pct(rest)]:[]).join(", "))+'" data-sum="'+values.reduce((a,b)=>a+b,0)+'">'+bar+'</div><ul class="p27-legend">'+legend+'</ul></section>';
 }
 function history(base){
   const dim=state.historyDim;
   const h=(base.history||[]).slice(-60);
   let content='<section class="p27-card" id="p27History"><div class="p27-card-head"><h3>'+E("history")+'</h3>'+
     select("historyDim","view",DIMS.map(d=>[d,tr(d)]),dim)+'</div><p class="p27-muted">'+E("historyWorld")+'</p>';
   if(!h.length)return content+'<p class="p27-muted">'+E("historyNone")+'</p></section>';
   const totals=new Map();
   for(const row of h)(row[dim]||[]).forEach((v,id)=>totals.set(id,(totals.get(id)||0)+v));
   const last=base.world[dim]||[];
   const ids=[...totals.keys()].filter(id=>(last[id]||0)>=state.minimum||(totals.get(id)/h.length)>=state.minimum)
     .sort((a,b)=>(totals.get(b)-totals.get(a))||a-b);
   const W=1000,H=180,L=42,R=12,T=8,B=25,pw=W-L-R,ph=H-T-B;
   const x=i=>h.length===1?L+pw/2:L+i*(h[0].tick===h.at(-1).tick?0:(h[i].tick-h[0].tick)/(h.at(-1).tick-h[0].tick))*pw;
   const y=v=>T+(1-Math.max(0,Math.min(1,v)))*ph;
   let svg='<svg class="p27-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+E("history")+': '+E(dim)+'">';
   const series=[...ids.map(id=>({id,color:identityColor(dim,id,registry),name:groupName(dim,id)})),{id:-1,color:"#65717e",name:tr("others")}];
   const included=new Set(ids);
   let lower=h.map(()=>0);
   for(const s of series){
     const vals=h.map(row=>s.id>=0?(row[dim]?.[s.id]||0):(row[dim]||[]).reduce((a,v,i)=>a+(included.has(i)?0:v),0));
     if(s.id<0&&vals.every(v=>v<1e-9))continue;
     const upper=lower.map((v,i)=>v+vals[i]);
     if(h.length===1){
       svg+='<rect x="'+L+'" y="'+y(upper[0]).toFixed(2)+'" width="'+pw+'" height="'+(y(lower[0])-y(upper[0])).toFixed(2)+'" fill="'+s.color+'"><title>'+esc(s.name)+'</title></rect>';
     }else{
       const pts=upper.map((v,i)=>x(i).toFixed(2)+","+y(v).toFixed(2));
       for(let i=h.length-1;i>=0;i--)pts.push(x(i).toFixed(2)+","+y(lower[i]).toFixed(2));
       svg+='<polygon points="'+pts.join(" ")+'" fill="'+s.color+'"><title>'+esc(s.name)+'</title></polygon>';
     }
     lower=upper;
   }
   for(const v of [0,.5,1])svg+='<text x="'+(L-6)+'" y="'+(y(v)+4)+'" text-anchor="end">'+f(v*100)+'%</text>';
   svg+='<text x="'+L+'" y="'+(H-5)+'">'+E("year")+' '+f(Math.floor(h[0].tick/tpy()))+'</text>';
   if(h.length>1)svg+='<text x="'+(W-R)+'" y="'+(H-5)+'" text-anchor="end">'+E("year")+' '+f(Math.floor(h.at(-1).tick/tpy()))+'</text>';
   svg+='</svg>';
   const legend=series.filter(s=>s.id>=0||h.some(row=>(row[dim]||[]).some((v,i)=>!included.has(i)&&v>1e-9)))
     .map(s=>'<li><i style="background:'+s.color+'"></i><span>'+esc(s.name)+'</span></li>').join("");
   return content+svg+'<ul class="p27-legend p27-history-legend">'+legend+'</ul></section>';
 }
 function policy(n){
   if(!n)return "";
   const disabled=n.cooldown>0?" disabled":"";
   return '<section class="p27-card" id="p27Policy" tabindex="-1"><div class="p27-card-head"><h3>'+E("policy")+'</h3><strong>'+esc(nationName(n.id))+'</strong></div>'+
    '<div class="p27-policy"><div>'+select("tolerance","tolerance",[0,1,2,3].map(i=>[i,tr("tol"+i)]),n.tolerance,disabled)+'<p class="p27-muted">'+E("tolTip"+n.tolerance)+'</p></div>'+
    '<div>'+select("mission","mission",[0,1,2].map(i=>[i,tr("mis"+i)]),n.mission,disabled)+'<p class="p27-muted">'+E("misTip"+n.mission)+'</p></div></div>'+
    '<p class="p27-cooldown" id="p27Cooldown" role="status">'+(n.cooldown>0?E("cooldown",{n:f(n.cooldown)}):E("ready"))+'</p></section>';
 }
 function causes(p){
   const data=p[state.period]||[];
   const rows=[["migration",[0]],["neighbors",[1,2]],["trade",[3]],["state",[4]],["generations",[6]],["external",[5]],["emergence",[7]]];
   let s='<section class="p27-card" id="p27Causes"><div class="p27-card-head"><h3>'+E("causes")+'</h3>'+
     select("period","period",[["current",tr("current")],["cumulative",tr("cumulative")]],state.period)+'</div><p class="p27-muted">'+E("causesHint")+'</p><table><thead><tr><th>'+E("cause")+'</th>'+
     DIMS.map(d=>'<th>'+E(d)+'</th>').join("")+'</tr></thead><tbody>';
   for(const [key,indices] of rows){
     s+='<tr data-p27-cause="'+key+'"><th scope="row">'+E("c_"+key)+'</th>'+DIMS.map((d,i)=>{
       const v=indices.reduce((a,j)=>a+(data[i]?.[j]||0),0)*100;
       return '<td>'+f(v,v>0&&v<.01?4:2)+'</td>';
     }).join("")+'</tr>';
   }
   s+='</tbody></table>';
   if(p.strongest)s+='<p class="p27-muted">'+E("strongest")+': '+focusButton(p.strongest.from,"strongest")+' · '+E(["land","sea","trade"][p.strongest.channel]||"land")+'</p>';
   return s+'</section>';
 }
 function flows(base){
   const r=adapter.diffusion(state.scope==="province"?state.province:-1,0);
   if(r.status!=="ok")return "";
   let list=r.data.flows||[];
   if(state.scope==="nation")list=list.filter(x=>owner(x.from)===state.nation||owner(x.to)===state.nation);
   const limit=win.innerWidth<=760?5:10;
   list=list.slice(0,limit);
   const body=list.length?'<ul class="p27-flows">'+list.map((x,i)=>'<li><div class="p27-flow">'+focusButton(x.from,"flow-a"+i)+'<span>→</span>'+focusButton(x.to,"flow-b"+i)+
      '<span class="p27-muted">'+E(r.data.channels?.[x.channel]||"land")+' · '+f(x.volume*100,3)+'</span></div></li>').join("")+'</ul>':'<p class="p27-muted">'+E("noFlows")+'</p>';
   return '<section class="p27-card" id="p27Diffusion"><div class="p27-card-head"><h3>'+E("diffusion")+'</h3></div>'+body+'</section>';
 }
 function tree(dim){
   const list=registry?.[dim==="culture"?"cultures":"religions"]||[];
   const byId=new Map(list.map(e=>[e.id,e]));
   const children=new Map();
   for(const e of list)if(e.parent!==null&&e.parent!==undefined&&byId.has(e.parent)){
     if(!children.has(e.parent))children.set(e.parent,[]);
     children.get(e.parent).push(e);
   }
   const seen=new Set();
   const node=e=>{
     if(seen.has(e.id))return "";
     seen.add(e.id);
     let meta="";
     if(e.parent!==null&&e.parent!==undefined){
       meta+=E("from")+" "+esc(groupName(dim,e.parent));
       if(e.second_parent!==null&&e.second_parent!==undefined)meta+=" + "+esc(groupName(dim,e.second_parent));
       meta+=" · "+E("year")+" "+f(Math.floor(e.founded_tick/tpy()))+" · ";
     }
     if(e.origin_province!==null&&e.origin_province!==undefined)meta+=E("origin")+": "+focusButton(e.origin_province,"tree-"+dim+"-"+e.id)+" · ";
     else meta+=E("initial")+" · ";
     meta+=f(e.followers)+" "+E("followers");
     if(e.extinct_tick!==null&&e.extinct_tick!==undefined)meta+=" · "+E("extinct");
     const kids=(children.get(e.id)||[]).map(node).join("");
     return '<li data-p27-tree="'+dim+'-'+e.id+'"><div class="p27-tree-node"><i style="background:'+identityColor(dim,e.id,registry)+'"></i><strong title="'+esc(groupTip(dim,e.id))+'">'+esc(groupName(dim,e.id))+'</strong><span class="p27-tree-meta">'+meta+'</span></div>'+(kids?'<ul>'+kids+'</ul>':"")+'</li>';
   };
   let items=list.filter(e=>e.parent===null||e.parent===undefined||!byId.has(e.parent)).map(node).join("");
   items+=list.filter(e=>!seen.has(e.id)).map(node).join("");
   return '<section class="p27-card"><div class="p27-card-head"><h3>'+E(dim)+'</h3><strong>'+f(list.length)+'</strong></div><ul class="p27-tree">'+items+'</ul></section>';
 }
 function chronicle(){
   const events=(registry?.events||[]).map((e,i)=>({...e,i})).reverse()
     .filter(e=>state.filter==="all"||(state.filter==="culture"?e.kind===0:e.kind===1));
   const items=events.map(e=>{
     const dim=e.kind===0?"culture":"religion";
     const parents=[e.parent,e.second_parent].filter(v=>v!==null&&v!==undefined).map(v=>groupName(dim,v)).join(" + ");
     return '<li data-p27-event="'+e.kind+'"><div class="p27-event-head"><strong>'+E("year")+' '+f(Math.floor(e.tick/tpy()))+'</strong><span class="p27-badge">'+E(e.kind===0?"newCulture":"schism")+'</span></div><div>'+
       (e.suppressed?E("suppressed"):'<strong>'+esc(groupName(dim,e.new_id))+'</strong>')+' '+E("from")+' '+esc(parents)+'</div><div class="p27-flow">'+
       focusButton(e.province,"event-"+e.i)+'<span class="p27-muted">'+esc(nationName(e.nation))+'</span></div></li>';
   }).join("");
   return '<section class="p27-card" id="p27Timeline"><div class="p27-card-head"><h3>'+E("timeline")+'</h3>'+
     select("filter","filter",[["all",tr("all")],["religion",tr("religion")],["culture",tr("culture")]],state.filter)+'</div>'+
     (items?'<ol class="p27-timeline">'+items+'</ol>':'<p class="p27-muted">'+E("noEvents")+'</p>')+'</section>'+
     '<section id="p27Tree" tabindex="-1"><h3 class="p27-section-title">'+E("tree")+'</h3><div class="p27-grid">'+tree("culture")+tree("religion")+'</div></section>';
 }
 function ensureLinks(){
   for(const [paneId,id] of [["pane-society","p27SocietyOpen"],["pane-culture","p27CultureOpen"]]){
     const pane=doc.getElementById(paneId);if(!pane)continue;
     let b=doc.getElementById(id);
     if(!b||!pane.contains(b)){
       b=doc.createElement("button");b.type="button";b.id=id;b.className="p27-entry";
       b.setAttribute("aria-controls","p27Panel");
       b.addEventListener("click",()=>open());
       const prev=doc.getElementById("p26SocietyOpen");
       if(prev&&prev.parentElement===pane)prev.after(b);else pane.prepend(b);
     }
     const text=tr("title");
     if(b.textContent!==text)b.textContent=text;
   }
 }
 const panelLayout=attachPanelLayout({doc,win,ui,panel,phase:27,tr,savePreferences});
 function render(){
   for(const [,id,key,opens] of COMMANDS){
     const b=doc.getElementById(id);
     if(b){
      const mapCommand=id==="p27CmdArrows"||id.startsWith("p27CmdLayer");
      b.textContent=tr(key)+(mapCommand&&!adapter.supported()?" — "+tr("needs"):"");
      if(id==="p27Open")b.setAttribute("aria-expanded",String(state.open));
    }
   }
   ensureLinks();
   if(!state.open)return;
   const active=doc.activeElement;
   let focusKey=null;
   if(active&&panel.contains(active)){
     if(active.id)focusKey='[id="'+active.id+'"]';
     else if(active.dataset.p27Key)focusKey='[data-p27-key="'+active.dataset.p27Key+'"]';
   }
   const scroll=panel.querySelector(".p27-body")?.scrollTop||0;
   let body="";
   const all=adapter.all();
   if(all.status!=="ok"){
     body=all.status==="missing"?'<div class="p27-card" data-p27-missing><h3>'+E("needs")+'</h3><p>'+E("needsText")+'</p></div>':
       '<div class="p27-card" role="alert">'+E("error")+': '+esc(all.error)+'</div>';
   }else{
     try{
       const base=all.data;
       const enabled=base.mode===1;
       body+='<div class="p27-toolbar"><label class="p27-switch"><input type="checkbox" role="switch" id="p27Mode"'+(enabled?" checked":"")+'><span>'+E("mode")+'</span><strong>'+E(enabled?"on":"off")+'</strong></label>'+
         '<button type="button" id="p27Advance" data-p27-action="advance">'+E("advance")+'</button><button type="button" id="p27Advance10" data-p27-action="advance10">'+E("advance10")+'</button><span class="p27-muted">'+E("year")+' '+f(Math.floor(base.tick/tpy()))+' · '+E("tick")+' '+f(base.tick)+'</span></div>';
       if(state.confirmOff)body+='<div class="p27-notice" id="p27Confirm" role="alertdialog" aria-label="'+E("mode")+'"><p>'+E("confirmOff")+'</p><div class="p27-toolbar"><button type="button" id="p27ConfirmOff" data-p27-action="confirm-off">'+E("confirmOffYes")+'</button><button type="button" data-p27-action="cancel-off">'+E("cancel")+'</button></div></div>';
       const load=sim.phase27LoadStatus;
       if(load&&load.revision===sim.worldRevision&&(load.status==="migrated"||load.status==="legacy"))
         body+='<p class="p27-notice" data-p27-load="'+load.status+'" role="status">'+E(load.status)+'</p>';
       body+='<div class="p27-toolbar" id="p27PanelMap"><select id="p27PanelLayer" aria-label="'+E("mapLayer")+'"><option value="">'+E("mapChooseLayer")+'</option>'+PHASE27_LAYERS.map((n,i)=>'<option value="'+n+'"'+(ui?.viewport?.overlay===n?' selected':'')+'>'+(52+i)+' · '+E("layer"+(52+i))+'</option>').join("")+'</select><button type="button" id="p27PanelArrows" data-p27-action="map-arrows" aria-pressed="'+Boolean(map?.state.arrows)+'">'+E("cmdArrows")+'</button></div>';
       if(!enabled)body+='<div class="p27-card"><p>'+E("disabled")+'</p></div>';
       else{
         const reg=adapter.registry();
         if(reg.status!=="ok")throw new Error(reg.error||"Phase 27");
         registry=reg.data;
         if(!base.provinces.some(p=>p.id===state.province))state.province=base.provinces[0]?.id??0;
         if(!base.nations.some(n=>n.id===state.nation))state.nation=base.nations[0]?.id??0;
         body+='<div class="p27-toolbar p27-tabs" role="tablist" aria-label="'+E("title")+'">'+TABS.map(k=>'<button type="button" role="tab" id="p27Tab-'+k+'" data-p27-scope="'+k+'" aria-selected="'+(state.scope===k)+'" aria-controls="p27Content">'+E(k)+'</button>').join("")+'</div><div id="p27Content" role="tabpanel" aria-labelledby="p27Tab-'+state.scope+'">';
         if(state.scope==="chronicle")body+=chronicle();
         else{
           let u=base.world;
           if(state.scope==="province"){
             const d=adapter.province(state.province);
             if(d.status!=="ok"||!d.data.province)throw new Error(d.error||"Phase 27");
             u=d.data.province;
             body+='<div class="p27-toolbar">'+select("province","province",base.provinces.map(p=>[p.id,provinceName(p.id)]),state.province)+'<span class="p27-muted">'+esc(nationName(u.owner))+'</span></div>';
           }else if(state.scope==="nation"){
             u=base.nations.find(n=>n.id===state.nation)||base.world;
             body+='<div class="p27-toolbar">'+select("nation","nation",base.nations.map(n=>[n.id,nationName(n.id)]),state.nation)+'</div>';
           }
           const diversity=1-(u.culture||[]).reduce((s,v)=>s+v*v,0);
           const metrics=[[tr("population"),f(u.population)],[tr("diversity"),f(diversity,2)]];
           if(state.scope==="province"){
             const layers=adapter.layers();
             if(layers.status==="ok"){
               const get=id=>layers.data.layers.find(l=>l.id===id)?.raw?.[state.province];
               metrics.push([tr("tension"),get(56)==null?"—":f(get(56),2)],[tr("conversion"),get(57)==null?"—":pct(get(57))]);
             }
           }else{
             metrics.push([tr("culture"),f((u.culture||[]).filter(v=>v>0).length)],[tr("religion"),f((u.religion||[]).filter(v=>v>0).length)]);
           }
           body+='<dl class="p27-metrics">'+metrics.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+'</dl>';
           if(state.scope==="nation")body+=policy(base.nations.find(n=>n.id===state.nation));
           if(!(u.population>0))body+='<p class="p27-notice">'+E("empty")+'</p>';
           body+=state.visible.length?'<div class="p27-distributions">'+state.visible.map(d=>distribution(u,d)).join("")+'</div>':'<p class="p27-muted">'+E("noGroups")+'</p>';
           body+=history(base);
           if(state.scope==="province")body+='<div class="p27-grid">'+causes(u)+flows(base)+'</div>';
           else body+=flows(base);
         }
         body+='</div>';
       }
       const params=base.params||adapter.params();
       body+=detail("params","parameters",'<div class="p27-toolbar">'+[0,1,2].map(i=>'<label class="p27-field"><span>'+E("param"+i)+' (0–2)</span><input type="number" min="0" max="2" step="0.1" value="'+params[i]+'" data-p27-param="'+i+'" data-p27-key="param-'+i+'"></label>').join("")+
         [3,4].map(i=>'<label class="p27-check"><input type="checkbox" data-p27-param="'+i+'" data-p27-key="param-'+i+'"'+(params[i]?" checked":"")+'>'+E("param"+i)+'</label>').join("")+'</div></details>');
       body+=detail("settings","settings",'<div class="p27-toolbar"><span>'+E("visible")+':</span>'+DIMS.map(d=>'<label class="p27-check"><input type="checkbox" data-p27-visible="'+d+'" data-p27-key="visible-'+d+'"'+(state.visible.includes(d)?" checked":"")+'>'+E(d)+'</label>').join("")+
         select("minimum","minimum",[.01,.02,.05,.1].map(v=>[v,f(v*100)+" %"]),state.minimum)+'</div></details>');
     }catch(e){body+='<div class="p27-card" role="alert">'+E("error")+': '+esc(e?.message||e)+'</div>';}
   }
   if(state.error)body='<p class="p27-notice" role="alert">'+E("error")+': '+esc(state.error)+'</p>'+body;
   panel.innerHTML='<header class="p27-head"><div><h2 id="p27Title">'+E("title")+'</h2></div><button type="button" id="p27Close" data-p27-action="close" aria-label="'+E("close")+'">×</button></header><div class="p27-body">'+body+'</div>';
   panel.querySelector(".p27-body").scrollTop=scroll;
   panelLayout.render();
   if(focusKey)panel.querySelector(focusKey)?.focus({preventScroll:true});
 }
 function refresh(){syncSelection();render();map?.sync(true);}
 function updateMap(){
   try{ui?.viewport?.loadSnapshot?.(sim.snapshot);ui?.updateLiveViews?.();}catch(e){state.error=String(e?.message||e);}
 }
 function open(view){
   try{ui?.phase28?.close?.();}catch{}
   try{ui?.phase25?.close?.();}catch{}
   try{ui?.phase26?.close?.();}catch{}
   for(const k of ["phase22","phase23","phase24"])try{ui?.[k]?.closeAll?.();}catch{}
   try{ui?.phase21?.closeProvinceSpotlight?.();}catch{}
   if(!state.open&&!view)syncSelection(true);
   if(TABS.includes(view))state.scope=view;
   if(view==="tree")state.scope="chronicle";
   if(view==="policy")state.scope="nation";
   state.open=true;panel.hidden=false;panel.classList.add("uiv22-sheet");
   refresh();
   const target=view==="tree"?"p27Tree":view==="policy"?"p27Policy":null;
   if(target)doc.getElementById(target)?.scrollIntoView({block:"start"});
 }
 function close(){state.open=false;state.confirmOff=false;panel.hidden=true;render();panelLayout.render();}
 function guarded(fn){
   state.error=null;
   try{
     if(ui?.restoreBusy||sim?._p26Import)throw new Error(tr("busy"));
     fn();
   }catch(e){state.error=e?.code===-8?tr("journalFull"):String(e?.message||e);}
   refresh();
 }
 function toggle(){
   if(!adapter.supported()){open();return;}
   if(adapter.mode()===1){
     if(!state.open)open();
     state.confirmOff=true;render();
     doc.getElementById("p27ConfirmOff")?.focus({preventScroll:true});
   }else guarded(()=>{adapter.setMode(1);updateMap();});
 }
 nav.addEventListener("click",e=>{
   const b=e.target.closest("[data-p27-command]");if(!b)return;
   switch(b.id){
     case "p27Open":if(state.open)close();else open();break;
     case "p27CmdToggle":toggle();break;
     case "p27CmdProvince":open("province");break;
     case "p27CmdNation":open("nation");break;
     case "p27CmdWorld":open("world");break;
     case "p27CmdChronicle":open("chronicle");break;
     case "p27CmdTree":open("tree");break;
     case "p27CmdPolicy":open("policy");break;
     case "p27CmdArrows":
       if(!adapter.supported()){ui?.showToast?.(tr("needs"));open();break;}
       if(map){close();map.toggle();}break;
     default:{
       const m=/^p27CmdLayer(5[2-7])$/.exec(b.id);
       if(m){
         if(!adapter.supported()){ui?.showToast?.(tr("needs"));open();}
         else map?.show(PHASE27_LAYERS[Number(m[1])-52]);
       }
     }
   }
 });
 panel.addEventListener("click",e=>{
   const b=e.target.closest("button");if(!b||!panel.contains(b))return;
   if(b.dataset.p27Scope){state.scope=b.dataset.p27Scope;render();return;}
   if(b.dataset.p27Focus!==undefined){
     const id=Number(b.dataset.p27Focus);
     setProvince(id);state.scope="province";
     suppressOthersUntil=performance.now()+1000;
     ui?.focusProvince?.(id,{select:true,inspect:false,toast:false,source:"phase27"});
     try{ui?.phase21?.closeProvinceSpotlight?.();}catch{}
     lastSelection=selected();
     refresh();
     const body=panel.querySelector(".p27-body");if(body)body.scrollTop=0;
     return;
   }
   switch(b.dataset.p27Action){
     case "close":close();break;
     case "map-arrows":if(map){close();map.toggle();}break;
     case "advance":case "advance10":{
       const ticks=tpy()*(b.dataset.p27Action==="advance10"?10:1);
       guarded(()=>{ui?.onSpeedChange?.(0);if(typeof ui?.onStep==="function")ui.onStep(ticks);else sim.step(ticks);updateMap();});break;
     }
     case "confirm-off":state.confirmOff=false;guarded(()=>{ui?.onSpeedChange?.(0);adapter.setMode(0,{rebuild:true});ui?.reloadWorldView?.();ui?.phase25?.refresh();ui?.phase26?.refresh();});break;
     case "cancel-off":state.confirmOff=false;render();break;
   }
 });
 panel.addEventListener("change",e=>{
   const el=e.target;
   if(el.id==="p27Mode"){toggle();return;}
   if(el.id==="p27PanelLayer"){if(el.value)map?.show(el.value);return;}
   if(el.dataset.p27Param!==undefined){
     const id=Number(el.dataset.p27Param);
     const value=id>=3?(el.checked?1:0):(el.value.trim()===""?NaN:Number(el.value));
     guarded(()=>{adapter.setParam(id,value);updateMap();});return;
   }
   if(el.dataset.p27Visible){
     const k=el.dataset.p27Visible;
     state.visible=DIMS.filter(d=>d===k?el.checked:state.visible.includes(d));
     savePreferences({visible:[...state.visible]});render();return;
   }
   const k=el.dataset.p27Field;if(!k)return;
   if(k==="province")setProvince(Number(el.value));
   else if(k==="nation")state.nation=Number(el.value);
   else if(k==="tolerance"||k==="mission"){
     const value=Number(el.value);
     guarded(()=>{adapter.setPolicy(state.nation,k==="tolerance"?0:1,value);updateMap();});return;
   }else if(k==="minimum"){
     state.minimum=Number(el.value);savePreferences({minimum:state.minimum});
   }else if(["historyDim","period","filter"].includes(k))state[k]=el.value;
   render();
 });
 panel.addEventListener("toggle",e=>{
   const k=e.target?.dataset?.p27Detail;if(!k)return;
   if(e.target.open)state.details.add(k);else state.details.delete(k);
 },true);
 panel.addEventListener("keydown",e=>{
   if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();close();return;}
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k")return;
   const tab=e.target.closest?.('[role="tab"]');
   if(tab&&["ArrowLeft","ArrowRight","Home","End"].includes(e.key)){
     e.preventDefault();
     let i=TABS.indexOf(tab.dataset.p27Scope);
     if(e.key==="Home")i=0;else if(e.key==="End")i=TABS.length-1;
     else i=(i+(e.key==="ArrowRight"?1:-1)+TABS.length)%TABS.length;
     state.scope=TABS[i];render();doc.getElementById("p27Tab-"+state.scope)?.focus({preventScroll:true});
   }
   e.stopPropagation();
 });
 function setLang(l){lang=normalizeLang(l)||lang;refresh();map?.setLang(lang);}
 function notify(key){const msg=tr(key);ui?.showToast?.(msg);ui?.addLog?.(msg);}

 const otherIds=["p26Panel","p25Panel","p24Panel","p23LedgerDrawer","p23CompareDrawer","p23PostcardDrawer","p22ChronicleDrawer","p21ProvinceSpotlight"];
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
 // Opening the population panel closes this one.
 const closeOnPopulation=new MutationObserver(()=>{
   const p=doc.getElementById("p26Panel");
   if(p&&!p.hidden&&state.open)close();
 });
 const p26=doc.getElementById("p26Panel");
 if(p26)closeOnPopulation.observe(p26,{attributes:true,attributeFilter:["hidden"]});

 const linkObserver=new MutationObserver(()=>ensureLinks());
 for(const id of ["pane-society","pane-culture"]){const el=doc.getElementById(id);if(el)linkObserver.observe(el,{childList:true});}
 let lastSnapshot=sim?.snapshot,lastWidth=win.innerWidth;
 const timer=win.setInterval(()=>{
   let changed=false;
   const host=normalizeLang(ui?.lang);
   if(host&&host!==lang){lang=host;changed=true;}
   if(syncSelection())changed=true;
   if(sim?.snapshot!==lastSnapshot){lastSnapshot=sim?.snapshot;changed=true;}
   if(win.innerWidth!==lastWidth){lastWidth=win.innerWidth;changed=true;}
   ensureLinks();
   if(!changed)return;
   const a=doc.activeElement;
   if(state.open&&panel.contains(a)&&(a.tagName==="SELECT"||(a.tagName==="INPUT"&&a.type==="number")))return;
   render();
 },600);
 const wrapped=[];
 if(ui)for(const name of ["renderSocietyTab","selectInspectorTab"]){
   if(typeof ui[name]!=="function")continue;
   const original=ui[name],own=Object.prototype.hasOwnProperty.call(ui,name);
   const wrapper=function(...args){const result=original.apply(this,args);ensureLinks();return result;};
   ui[name]=wrapper;
   wrapped.push(()=>{if(ui[name]===wrapper){if(own)ui[name]=original;else delete ui[name];}});
 }
 loadPreferences();render();
 map=attachPhase27Overlays(ui,sim,adapter,{close,refresh:()=>render()});
 const controller={open,close,refresh,setLang,toggle,notify,loadPreferences:()=>{loadPreferences();panelLayout.load();map?.load(true);render();},adapter,state,map,
   destroy(){panelLayout.destroy();map?.destroy();clearInterval(timer);for(const restore of wrapped)restore();observer.disconnect();closeOnPopulation.disconnect();linkObserver.disconnect();nav.remove();panel.remove();
     doc.getElementById("p27SocietyOpen")?.remove();doc.getElementById("p27CultureOpen")?.remove();}};
 if(ui)ui.phase27=controller;
 return controller;
}
