import {attachPanelLayout} from "./phase29_layout.js";
import {createWasmPhase28Adapter} from "./phase28_adapter.js";
import {attachPhase28Overlays,PHASE28_LAYERS} from "./phase28_overlays.js";
import {t,esc,fmt,normalizeLang,readLang} from "./phase28_i18n.js";
import {I18N} from "./i18n.js";
import {phase26ProvinceName} from "./phase26_overlays.js";

const TABS=["province","nation","tree","world","chronicle"];
const CAUSES=["invention","migration","land","sea","trade","education","archive","forgetting","crisis","external"];
const STATES=["unknown","available","research","known","widespread","lost"];
export const COMMANDS=[
 ["p28.open","p28Open","cmdOpen",true],
 ["p28.tree","p28CmdTree","cmdTree",true],
 ["p28.policy","p28CmdPolicy","cmdPolicy",true],
 ["p28.mode.toggle","p28CmdToggle","cmdToggle",false],
 ["p28.province","p28CmdProvince","cmdProvince",true],
 ["p28.nation","p28CmdNation","cmdNation",true],
 ["p28.world","p28CmdWorld","cmdWorld",true],
 ["p28.chronicle","p28CmdChronicle","cmdChronicle",true],
 ["p28.arrows.toggle","p28CmdArrows","cmdArrows",false],
 ...[58,59,60,61,62,63].map(id=>["p28.layer."+id,"p28CmdLayer"+id,"cmd_layer_"+id,false])
];

export function attachPhase28ToStudio(ui,sim){
 const doc=document,win=window;
 const adapter=createWasmPhase28Adapter(sim);
 let lang=normalizeLang(ui?.lang)||readLang(win);
 const tr=(k,v)=>t(lang,k,v),E=(k,v)=>esc(tr(k,v));
 const f=(v,d=0)=>fmt(v,lang,d);
 const pct=v=>v>0&&v<.0005?"< "+f(.1,1)+" %":f((v||0)*100,1)+" %";
 const clamp=v=>Math.max(0,Math.min(1,Number(v)||0));
 const state={open:false,scope:"province",province:0,nation:0,tech:0,domain:-1,confirmOff:false,error:null,
   period:"cumulative",filter:"all",flowChannel:-1,flowSelected:false,showAll:false,details:new Set()};
 const nav=doc.createElement("div");nav.id="p28Nav";nav.className="p28-nav";
 nav.innerHTML=COMMANDS.map(([,id,,opens])=>'<button type="button" id="'+id+'" data-p28-command="'+id+'"'+(opens?' aria-controls="p28Panel"':"")+(id==="p28Open"?' aria-expanded="false"':"")+'></button>').join("");
 const panel=doc.createElement("section");
 panel.id="p28Panel";panel.className="p28-panel";panel.hidden=true;
 panel.setAttribute("role","dialog");panel.setAttribute("aria-labelledby","p28Title");
 doc.body.append(nav,panel);
 let map=null;
 let base=null,cat=null,prov=null,lastSelection=null,lastRevision=sim?.worldRevision;
 const tpy=()=>Math.max(1,Number(sim?.params?.["simulation.ticks_per_year"])||4);

 function loadPreferences(){
   const p=ui?.layout?.phase28||{};
   state.tech=Number.isInteger(p.tech)&&p.tech>=0&&p.tech<32?p.tech:0;
   state.domain=Number.isInteger(p.domain)&&p.domain>=-1&&p.domain<4?p.domain:-1;
   state.flowChannel=Number.isInteger(p.flowChannel)&&p.flowChannel>=-1&&p.flowChannel<10?p.flowChannel:-1;
   state.flowSelected=Boolean(p.flowSelected);
   state.showAll=Boolean(p.showAll);
   if(adapter.supported())adapter.setLayerTech(state.tech);
 }
 function savePreferences(change){
   if(!ui)return;
   ui.layout=ui.layout||{};
   ui.layout.phase28={...(ui.layout.phase28||{}),...change};
   ui._saveLayout?.();
 }
 function selected(){
   const v=ui?.viewport?.selectedProv;
   if(v===null||v===undefined)return null;
   const n=Number(v);
   return (sim?.snapshot?.provinces||[]).some(p=>p.id===n)?n:null;
 }
 const nations=()=>sim?.snapshot?.nations||[];
 function owner(id){return (sim?.snapshot?.provinces||[]).find(p=>p.id===id)?.owner;}
 function setProvince(id){
   state.province=id;
   const o=owner(id);
   if(nations().some(n=>n.id===o))state.nation=o;
 }
 function syncSelection(force=false){
   let changed=false;
   if(lastRevision!==sim?.worldRevision){lastRevision=sim?.worldRevision;lastSelection=null;state.province=0;state.nation=0;changed=true;}
   const sel=selected();
   if(force||sel!==lastSelection){
     lastSelection=sel;
     if(sel!==null){setProvince(sel);if(force&&!["tree","chronicle"].includes(state.scope))state.scope="province";}
     changed=true;
   }
   return changed;
 }
 function provinceName(id){
   if(id===null||id===undefined)return "—";
   const name=phase26ProvinceName(ui,sim,id,lang);
   return /^(Provinz|Province) #\d+$/.test(name)?tr("province")+" #"+id:name;
 }
 function nationName(id){
   if(!Number.isInteger(id)||id<0||id===65535)return tr("unowned");
   try{return ui?.nationName?.(id)||tr("nation")+" #"+(id+1);}catch{return tr("nation")+" #"+(id+1);}
 }
 function techName(id){
   if(id===null||id===undefined)return "—";
   const key=cat?.technologies?.[id]?.key;
   if(!key)return "#"+id;
   return I18N[lang]?.techNames?.[key]||I18N.en?.techNames?.[key]||key;
 }
 function options(values,current){
   return values.map(([v,l])=>'<option value="'+esc(v)+'"'+(String(v)===String(current)?" selected":"")+'>'+esc(l)+'</option>').join("");
 }
 function select(field,label,values,current,attrs=""){
   return '<label class="p28-field"><span>'+E(label)+'</span><select data-p28-field="'+field+'" data-p28-key="'+field+'"'+attrs+'>'+options(values,current)+'</select></label>';
 }
 function focusButton(id,key){
   if(id===null||id===undefined)return "—";
   return '<button type="button" class="p28-link" data-p28-focus="'+id+'" data-p28-key="'+esc(key)+'">'+esc(provinceName(id))+'</button>';
 }
 function techButton(id,key){
   return '<button type="button" class="p28-link" data-p28-tech="'+id+'" data-p28-key="'+esc(key)+'">'+esc(techName(id))+'</button>';
 }
 function data(r){if(r.status!=="ok")throw new Error(r.error||tr("needs"));return r.data;}
 function sparse(list){const a=new Array(32).fill(0);for(const [id,v] of list||[])a[id]=v;return a;}
 function techState(tech){
   const id=tech.id,k=prov?.knowledge?.[id]||0,a=prov?.archive?.[id]||0;
   const n=cat.nation;
   if(k>=.5)return "widespread";
   if(k>=.1)return "known";
   if(n.research_target===id||n.research_queue?.includes(id))return "research";
   const d=tech.discovery||{};
   if(d.lost||((d.first_tick!==null&&d.first_tick!==undefined)||d.pre_existing)&&(a>0||prov?.rediscovering?.[id]||n.known?.[id]&&!n.techs?.[id]))return "lost";
   if(tech.available&&!tech.national)return "available";
   return "unknown";
 }
 function metrics(list){
   return '<dl class="p28-metrics">'+list.map(([k,v])=>'<div><dt>'+E(k)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+'</dl>';
 }
 const sum=a=>(a||[]).reduce((s,v)=>s+(Number(v)||0),0);
 function bar(kind,v){
   return '<div class="p28-measure"><span>'+E(kind)+'</span><div class="p28-bar" role="meter" aria-label="'+E(kind)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+(clamp(v)*100).toFixed(1)+'"><i class="'+kind+'" style="width:'+(clamp(v)*100).toFixed(2)+'%"></i></div><b>'+pct(v)+'</b></div>';
 }
 function filters(){
   return '<div class="p28-toolbar">'+select("domain","domain",[[-1,tr("allDomains")],...[0,1,2,3].map(i=>[i,tr("domain"+i)])],state.domain)+
    select("tech","technology",cat.technologies.map(x=>[x.id,techName(x.id)]),state.tech)+
    '<label class="p28-check"><input type="checkbox" data-p28-field="showAll" data-p28-key="showAll"'+(state.showAll?" checked":"")+'>'+E("showAll")+'</label></div>';
 }
 function knowledgeList(k,a){
   let html="";
   for(let d=0;d<4;d++){
     if(state.domain>=0&&state.domain!==d)continue;
     const list=cat.technologies.filter(x=>x.domain===d&&(state.showAll||k[x.id]>0||a[x.id]>0));
     if(!list.length)continue;
     html+='<section class="p28-card" data-p28-domain="'+d+'"><div class="p28-card-head"><h3>'+E("domain"+d)+'</h3></div>';
     for(const ep of [...new Set(list.map(x=>x.epoch))].sort((x,y)=>x-y)){
       html+='<h4>'+E("epoch")+' '+f(ep)+'</h4><div class="p28-techgrid">';
       for(const x of list.filter(x=>x.epoch===ep)){
         const st=state.scope==="province"?techState(x):null;
         html+='<div class="p28-techrow'+(state.tech===x.id?" selected":"")+'" data-p28-row="'+x.id+'"><div class="p28-techhead">'+techButton(x.id,"row-"+x.id)+
           (st?'<span class="p28-badge">'+E("s_"+st)+'</span>':"")+'</div>'+bar("knowledge",k[x.id])+bar("archive",a[x.id])+
           (state.scope==="province"&&prov?.rediscovering?.[x.id]?'<p class="p28-muted">'+E("rediscovering")+'</p>':"")+'</div>';
       }
       html+='</div>';
     }
     html+='</section>';
   }
   return html||'<section class="p28-card"><p class="p28-muted">'+E("noTech")+'</p><button type="button" data-p28-scope="tree">'+E("tree")+'</button></section>';
 }
 function history(){
   const h=(base.history||[]).slice(-60),id=state.tech;
   let html='<section class="p28-card" id="p28History"><div class="p28-card-head"><h3>'+E("history")+'</h3><strong>'+esc(techName(id))+'</strong></div><p class="p28-muted">'+E("historyWorld")+'</p>';
   if(!h.length)return html+'<p class="p28-muted">'+E("historyNone")+'</p></section>';
   const mobile=win.innerWidth<=760;
   const W=mobile?360:1000,H=mobile?170:180,L=mobile?40:48,R=12,T=10,B=28,pw=W-L-R,ph=H-T-B;
   const count=Math.max(1,base.provinces.length);
   const series=[
     {key:"knowledge",color:"#79d0c3",values:h.map(r=>clamp(r.average?.[id]))},
     {key:"knownProvinces",color:"#e8c77f",values:h.map(r=>clamp((r.known_provinces?.[id]||0)/count))}
   ];
   const max=Math.max(.01,...series.flatMap(s=>s.values));
   const top=Math.min(1,max<=.1?Math.ceil(max*100)/100:max<=.5?Math.ceil(max*10)/10:1);
   const x=i=>h.length===1?L+pw/2:L+(h[i].tick-h[0].tick)/Math.max(1,h.at(-1).tick-h[0].tick)*pw;
   const y=v=>T+(1-v/top)*ph;
   html+='<svg class="p28-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(tr("history")+": "+techName(id))+'">';
   for(const v of [0,top/2,top])html+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#2d4052"/><text x="'+(L-6)+'" y="'+(y(v)+4)+'" text-anchor="end">'+f(v*100,1)+'%</text>';
   for(const s of series){
     if(h.length===1)html+='<circle cx="'+x(0)+'" cy="'+y(s.values[0])+'" r="4" fill="'+s.color+'"/>';
     else html+='<polyline fill="none" stroke="'+s.color+'" stroke-width="2.5" points="'+s.values.map((v,i)=>x(i).toFixed(1)+","+y(v).toFixed(1)).join(" ")+'"/>';
   }
   html+='<text x="'+L+'" y="'+(H-5)+'">'+E("year")+' '+f(Math.floor(h[0].tick/tpy()))+'</text>';
   if(h.length>1)html+='<text x="'+(W-R)+'" y="'+(H-5)+'" text-anchor="end">'+E("year")+' '+f(Math.floor(h.at(-1).tick/tpy()))+'</text>';
   html+='</svg><ul class="p28-legend">'+series.map(s=>'<li><i style="background:'+s.color+'"></i><span>'+E(s.key)+'</span></li>').join("")+'</ul></section>';
   return html;
 }
 function causes(){
   const p=prov,ledger=p[state.period]||{incoming:[],outgoing:[]};
   let html='<section class="p28-card" id="p28Causes"><div class="p28-card-head"><h3>'+E("causes")+'</h3>'+
     select("period","period",[["current",tr("current")],["cumulative",tr("cumulative")]],state.period)+'</div><p class="p28-muted">'+E("causesHint")+'</p>'+
     '<table><thead><tr><th>'+E("cause")+'</th><th>'+E("incoming")+'</th><th>'+E("outgoing")+'</th></tr></thead><tbody>';
   CAUSES.forEach((c,i)=>{
     html+='<tr data-p28-cause="'+c+'"><th scope="row">'+E("c_"+c)+'</th><td>'+f((ledger.incoming?.[i]||0)*100,2)+'</td><td>'+f((ledger.outgoing?.[i]||0)*100,2)+'</td></tr>';
   });
   html+='</tbody></table>';
   if(p.strongest)html+='<p class="p28-muted">'+E("strongest")+': '+focusButton(p.strongest.from,"strongest")+' · '+esc(techName(p.strongest.tech))+'</p>';
   return html+'</section>';
 }
 function flows(){
   const local=state.scope==="province";
   const r=data(adapter.diffusion(local?state.province:-1,state.flowSelected?state.tech:-1,0));
   let list=r.flows||[];
   if(state.scope==="nation")list=list.filter(x=>owner(x.from)===state.nation||owner(x.to)===state.nation);
   if(state.flowChannel>=0)list=list.filter(x=>x.channel===state.flowChannel);
   list=list.slice(0,win.innerWidth<=760?5:10);
   return '<section class="p28-card" id="p28Flows"><div class="p28-card-head"><h3>'+E("flows")+'</h3></div><div class="p28-toolbar">'+
     select("flowChannel","channel",[[-1,tr("allChannels")],...[1,2,3,4].map(i=>[i,tr("c_"+CAUSES[i])])],state.flowChannel)+
     '<label class="p28-check"><input type="checkbox" data-p28-field="flowSelected" data-p28-key="flowSelected"'+(state.flowSelected?" checked":"")+'>'+E("onlySelected")+'</label></div>'+
     (list.length?'<ul class="p28-flows">'+list.map((x,i)=>'<li><div class="p28-flow">'+focusButton(x.from,"from-"+i)+'<span>→</span>'+focusButton(x.to,"to-"+i)+'</div><div class="p28-flow-meta"><span>'+esc(techName(x.tech))+' · '+E("c_"+CAUSES[x.channel])+'</span><strong>'+f(x.volume*100,3)+'</strong></div></li>').join("")+'</ul>':'<p class="p28-muted">'+E("noFlows")+'</p>')+'</section>';
 }
 function research(){
   const n=cat.nation,q=n.research_queue||[];
   let html='<section class="p28-card" id="p28Research"><div class="p28-card-head"><h3>'+E("research")+'</h3><strong>'+esc(nationName(n.id))+'</strong></div><p class="p28-muted">'+E("researchHint")+'</p>'+
    '<p class="p28-muted">'+E("researchTarget")+': <strong>'+esc(techName(n.research_target))+'</strong> · '+E("researchPoints")+': '+f(n.research_points,1)+'</p><div class="p28-queue">';
   for(let slot=0;slot<3;slot++){
     if(slot>q.length)break;
     const current=q[slot]??-1;
     const choices=cat.technologies.filter(x=>x.id===current||(!x.national&&!q.includes(x.id)));
     html+='<div class="p28-queue-row"><label class="p28-field"><span>'+E("slot",{n:slot+1})+'</span><select id="p28Research-'+slot+'" data-p28-research="'+slot+'">'+
       options([[-1,tr(slot<q.length?"clear":"chooseTech")],...choices.map(x=>[x.id,techName(x.id)+" · "+tr(techState(x)==="research"?"s_research":x.available?"s_available":"s_unknown")])],current)+'</select></label></div>';
   }
   return html+'</div></section>';
 }
 function policy(){
   const n=cat.nation;
   const count=(sim?.snapshot?.provinces||[]).filter(p=>p.owner===n.id).length;
   const per=[0,.5,1.5][n.preservation]??0;
   return '<section class="p28-card" id="p28Policy" tabindex="-1"><div class="p28-card-head"><h3>'+E("policy")+'</h3><strong>'+esc(nationName(n.id))+'</strong></div><div class="p28-policy">'+
    '<div>'+select("policy","knowledgePolicy",[0,1,2].map(i=>[i,tr("pol"+i)]),n.policy,n.cooldown?.[0]>0?" disabled":"")+
    '<p class="p28-muted">'+E("polTip"+n.policy)+'</p><p class="p28-muted">'+E("noCost")+'</p><p class="p28-cooldown" id="p28Cooldown0">'+(n.cooldown?.[0]>0?E("cooldown",{n:f(n.cooldown[0])}):E("ready"))+'</p></div>'+
    '<div>'+select("preservation","preservation",[0,1,2].map(i=>[i,tr("pre"+i)]),n.preservation,n.cooldown?.[1]>0?" disabled":"")+
    '<p class="p28-muted">'+E("preTip"+n.preservation)+'</p><p class="p28-muted">'+E("cost",{n:f(per*count,1),per:f(per,1)})+'</p>'+
    '<p class="p28-muted">'+E("effective")+': '+E("pre"+n.effective_preservation)+' · '+E("paid")+': '+f(n.preservation_paid,1)+' · '+E("totalPaid")+': '+f(n.preservation_total,1)+'</p>'+
    '<p class="p28-cooldown" id="p28Cooldown1">'+(n.cooldown?.[1]>0?E("cooldown",{n:f(n.cooldown[1])}):E("ready"))+'</p></div></div></section>';
 }
 function distribution(){
   const x=cat.technologies[state.tech],d=x.discovery||{};
   const snap=sim.snapshot,ps=snap.provinces||[];
   const W=Math.max(1,Number(snap.mapW)||256),H=Math.max(1,Number(snap.mapH)||256);
   const byId=new Map(base.provinces.map(p=>[p.id,p]));
   let points="";
   for(const p of ps){
    const k=byId.get(p.id);
    const v=k?.knowledge?.find(e=>e[0]===x.id)?.[1]||0;
    const a=k?.archive?.find(e=>e[0]===x.id)?.[1]||0;
    const color=v>=.5?"#79d0c3":v>=.1?"#3d8fa8":a>0?"#c98b65":"#3a4654";
    const origin=d.first_province===p.id;
    points+='<circle cx="'+Number(p.cx)+'" cy="'+Number(p.cy)+'" r="'+(origin?5.5:v>=.1?3.6:2.4)+'" fill="'+color+'"'+(origin?' stroke="#f5d98e" stroke-width="2.5"':"")+' data-p28-focus="'+p.id+'"><title>'+esc(provinceName(p.id)+": "+pct(v))+'</title></circle>';
   }
   const knownOrigin=d.first_province!==null&&d.first_province!==undefined;
   const origin=knownOrigin?focusButton(d.first_province,"origin")+' · '+esc(nationName(d.first_nation))+' · '+E("year")+' '+f(Math.floor((d.first_tick||0)/tpy())):
     E(d.pre_existing?"unknownOrigin":"notDiscovered");
   const n=cat.nation,q=n.research_queue||[];
   const canAdd=!x.national&&!q.includes(x.id)&&q.length<3;
   const bonuses=Object.entries(x.bonuses||{}).filter(([,v])=>v).map(([k,v])=>E("b_"+k)+" +"+pct(v)).join(" · ");
   return '<section class="p28-card" id="p28Details" data-p28-detail-tech="'+x.id+'"><div class="p28-card-head"><h3>'+esc(techName(x.id))+'</h3><span class="p28-badge">'+E("s_"+techState(x))+'</span></div>'+
    '<div class="p28-grid"><div><p>'+E("origin")+': '+origin+'</p><p class="p28-muted">'+E("domain")+': '+E("domain"+x.domain)+' · '+E("epoch")+' '+f(x.epoch)+'</p>'+
    '<p class="p28-muted">'+E("prerequisites")+': '+(x.prerequisites.length?x.prerequisites.map(id=>esc(techName(id))).join(", "):E("none"))+'</p>'+
    '<p class="p28-muted">'+E("researchCost")+': '+f(x.cost)+' · '+E("rediscoveries")+': '+f(d.rediscoveries||0)+'</p>'+
    '<p class="p28-muted">'+E("knownProvinces")+': '+f(x.known_provinces)+' · '+E("widespreadProvinces")+': '+f(x.widespread_provinces)+' · '+E("archivedProvinces")+': '+f(x.archived_provinces)+'</p>'+
    '<p class="p28-muted">'+E("realmKnown")+' ('+esc(nationName(n.id))+'): '+f(x.nation_known_provinces)+'</p>'+
    (bonuses?'<p class="p28-muted">'+E("bonuses")+': '+bonuses+'</p>':"")+
    (canAdd?'<button type="button" id="p28AddResearch" data-p28-action="add-research">'+E("addResearch")+'</button>':"")+
    '</div><div><h4>'+E("distribution")+'</h4><svg class="p28-distribution" id="p28Distribution" viewBox="-8 -8 '+(W+16)+' '+(H+16)+'" role="img" aria-label="'+esc(tr("distribution")+": "+techName(x.id))+'">'+points+'</svg><p class="p28-muted">'+E("distributionHint")+'</p></div></div></section>';
 }
 function tree(){
   const list=cat.technologies.filter(x=>state.domain<0||x.domain===state.domain);
   const epochs=[...new Set(list.map(x=>x.epoch))].sort((a,b)=>a-b);
   const cols=new Map(epochs.map(e=>[e,list.filter(x=>x.epoch===e)]));
   const mobile=win.innerWidth<=760;
   const cw=mobile?132:184,nw=cw-24,nh=54,gap=12;
   const rows=Math.max(1,...[...cols.values()].map(c=>c.length));
   const W=epochs.length*cw,H=36+rows*(nh+gap);
   const pos=new Map();
   epochs.forEach((e,c)=>cols.get(e).forEach((x,r)=>pos.set(x.id,{x:c*cw+12,y:32+r*(nh+gap)})));
   let edges="",nodes="";
   for(const x of list)for(const pre of x.prerequisites){
     const a=pos.get(pre),b=pos.get(x.id);if(!a||!b)continue;
     const x1=a.x+nw,y1=a.y+nh/2,x2=b.x,y2=b.y+nh/2,m=(x1+x2)/2;
     const active=x.id===state.tech||pre===state.tech;
     edges+='<path d="M'+x1+' '+y1+' C'+m+' '+y1+' '+m+' '+y2+' '+x2+' '+y2+'" fill="none" stroke="'+(active?"#f0dfbd":"#526174")+'" stroke-width="'+(active?2.2:1.2)+'" marker-end="url(#p28Arrow)"/>';
   }
   for(const x of list){
     const p=pos.get(x.id),st=techState(x),name=techName(x.id);
     const limit=mobile?17:23;
     const label=name.length>limit?name.slice(0,limit-1)+"…":name;
     nodes+='<g class="p28-node p28-s-'+st+(x.id===state.tech?" selected":"")+'" transform="translate('+p.x+' '+p.y+')" role="button" tabindex="0" data-p28-node="'+x.id+'" data-p28-key="node-'+x.id+'" aria-label="'+esc(name+": "+tr("s_"+st))+'"><title>'+esc(name+": "+tr("s_"+st))+'</title><rect width="'+nw+'" height="'+nh+'" rx="7"/><text x="9" y="22" class="p28-node-name">'+esc(label)+'</text><text x="9" y="41" class="p28-node-state">'+E("s_"+st)+'</text></g>';
   }
   const heads=epochs.map((e,c)=>'<text x="'+(c*cw+12)+'" y="18" class="p28-node-name">'+E("epoch")+' '+f(e)+'</text>').join("");
   return '<section class="p28-card" id="p28Tree"><div class="p28-card-head"><h3>'+E("tree")+'</h3><span class="p28-muted">'+esc(provinceName(state.province))+' · '+esc(nationName(state.nation))+'</span></div>'+
    '<p class="p28-muted">'+E("treeHint")+'</p><ul class="p28-legend">'+STATES.map(s=>'<li><i class="p28-key p28-s-'+s+'"></i><span>'+E("s_"+s)+'</span></li>').join("")+'</ul>'+
    '<div class="p28-tree-scroll"><svg id="p28TreeSvg" viewBox="0 0 '+W+' '+H+'" style="min-width:'+Math.min(W,mobile?W:Math.max(600,W*.8))+'px" width="100%" aria-label="'+E("tree")+'"><defs><marker id="p28Arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#8b9aaa"/></marker></defs>'+heads+edges+nodes+'</svg></div></section>'+distribution();
 }
 function chronicle(){
   const events=(base.events||[]).map((e,i)=>({...e,i})).reverse().filter(e=>{
     if(state.domain>=0&&(e.tech===null||e.tech===undefined||cat.technologies[e.tech]?.domain!==state.domain))return false;
     if(state.filter==="discoveries")return [0,1,2,3].includes(e.kind);
     if(state.filter==="losses")return [6,7,8,10].includes(e.kind);
     return true;
   });
   return '<section class="p28-card" id="p28Timeline"><div class="p28-card-head"><h3>'+E("chronicle")+'</h3>'+
    select("filter","filter",["all","discoveries","losses"].map(k=>[k,tr(k)]),state.filter)+'</div>'+
    (events.length?'<ol class="p28-timeline">'+events.map(e=>'<li data-p28-event="'+e.kind+'"><div class="p28-event-head"><strong>'+E("year")+' '+f(Math.floor(e.tick/tpy()))+'</strong><span class="p28-badge">'+E("e_"+e.name)+'</span></div><div class="p28-flow">'+
      (e.tech!==null&&e.tech!==undefined?techButton(e.tech,"event-tech-"+e.i):"")+(e.province!==null&&e.province!==undefined?focusButton(e.province,"event-"+e.i):"")+
      '<span class="p28-muted">'+esc(nationName(e.nation))+'</span></div></li>').join("")+'</ol>':'<p class="p28-muted">'+E("noEvents")+'</p>')+'</section>';
 }
 function ensureLinks(){
   for(const [selector,id] of [["#p11Cockpit","p28Phase11Open"],['[data-phase18-panel="1"]',"p28Phase18Open"]]){
     const pane=doc.querySelector(selector);if(!pane)continue;
     let b=doc.getElementById(id);
     if(!b||!pane.contains(b)){
       b?.remove();
       b=doc.createElement("button");b.type="button";b.id=id;b.className="p28-entry";
       b.setAttribute("aria-controls","p28Panel");
       b.addEventListener("click",()=>open("tree"));
       pane.prepend(b);
     }
     const text=tr("title");
     if(b.textContent!==text)b.textContent=text;
   }
 }
 const panelLayout=attachPanelLayout({doc,win,ui,panel,phase:28,tr,savePreferences});
 function render(){
   for(const [,id,key] of COMMANDS){
     const b=doc.getElementById(id);
     if(b){b.textContent=tr(key)+((id==="p28CmdArrows"||id.startsWith("p28CmdLayer"))&&!adapter.supported()?" — "+tr("needs"):"");if(id==="p28Open")b.setAttribute("aria-expanded",String(state.open));}
   }
   ensureLinks();
   if(!state.open)return;
   const active=doc.activeElement;
   let focusKey=null;
   if(active&&panel.contains(active)){
     if(active.id)focusKey='[id="'+active.id+'"]';
     else if(active.dataset.p28Key)focusKey='[data-p28-key="'+active.dataset.p28Key+'"]';
   }
   const scroll=panel.querySelector(".p28-body")?.scrollTop||0;
   const treeScroll=panel.querySelector(".p28-tree-scroll")?.scrollLeft||0;
   let body="";
   if(!adapter.supported()){
     body='<div class="p28-card" data-p28-missing><h3>'+E("needs")+'</h3><p>'+E("needsText")+'</p></div>';
   }else{
    try{
     base=data(adapter.all());
     const enabled=base.mode===1;
     body+='<div class="p28-toolbar"><label class="p28-switch"><input type="checkbox" role="switch" id="p28Mode"'+(enabled?" checked":"")+'><span>'+E("mode")+'</span><strong>'+E(enabled?"on":"off")+'</strong></label>'+
       '<button type="button" id="p28Advance" data-p28-action="advance">'+E("advance")+'</button><button type="button" id="p28Advance10" data-p28-action="advance10">'+E("advance10")+'</button><span class="p28-muted">'+E("year")+' '+f(Math.floor(base.tick/tpy()))+' · '+E("tick")+' '+f(base.tick)+'</span></div>';
     if(state.confirmOff)body+='<div class="p28-notice" id="p28Confirm" role="alertdialog" aria-label="'+E("mode")+'"><p>'+E("confirmOff")+'</p><div class="p28-toolbar"><button type="button" id="p28ConfirmOff" data-p28-action="confirm-off">'+E("confirmOffYes")+'</button><button type="button" data-p28-action="cancel-off">'+E("cancel")+'</button></div></div>';
     const load=sim.phase28LoadStatus;
     if(load&&load.revision===sim.worldRevision&&(load.status==="migrated"||load.status==="legacy"))
       body+='<p class="p28-notice" data-p28-load="'+load.status+'" role="status">'+E(load.status)+'</p>';
     if(!enabled)body+='<div class="p28-card"><p>'+E("disabled")+'</p></div>';
     else{
       if(!base.provinces.some(p=>p.id===state.province))state.province=base.provinces[0]?.id??0;
       if(!base.nations.some(n=>n.id===state.nation))state.nation=base.nations[0]?.id??0;
       cat=data(adapter.catalog(state.nation));
       prov=data(adapter.province(state.province)).province;
       body+='<div class="p28-toolbar p28-tabs" role="tablist" aria-label="'+E("title")+'">'+TABS.map(k=>'<button type="button" role="tab" id="p28Tab-'+k+'" data-p28-scope="'+k+'" aria-selected="'+(state.scope===k)+'" aria-controls="p28Content">'+E(k)+'</button>').join("")+'</div><div id="p28Content" role="tabpanel" aria-labelledby="p28Tab-'+state.scope+'">';
       if(state.scope==="province"||state.scope==="tree")
         body+='<div class="p28-toolbar">'+select("province","province",base.provinces.map(p=>[p.id,provinceName(p.id)]),state.province)+'<span class="p28-muted">'+esc(nationName(owner(state.province)))+'</span></div>';
       if(state.scope==="nation"||state.scope==="tree")
         body+='<div class="p28-toolbar">'+select("nation","nation",base.nations.map(n=>[n.id,nationName(n.id)]),state.nation)+'</div>';
       body+=filters();
       if(state.scope==="province"){
         body+=metrics([["population",f(prov.population)],["knownCount",f(prov.knowledge.filter(v=>v>=.1).length)+" / 32"],["epoch",f(prov.local_epoch)],["loss",f(prov.loss_last_year*100,2)]]);
         if(!(prov.population>0))body+='<p class="p28-notice">'+E("empty")+'</p>';
         body+=knowledgeList(prov.knowledge,prov.archive)+history()+'<div class="p28-grid">'+causes()+flows()+'</div>';
       }else if(state.scope==="nation"){
         const n=base.nations.find(n=>n.id===state.nation),u=n.aggregate;
         body+=metrics([["population",f(u.population)],["provinces",f(u.provinces)],["knownCount",f(n.techs.filter(Boolean).length)+" / 32"],["average",pct(sum(u.knowledge)/32)]]);
         body+='<div class="p28-grid">'+research()+policy()+'</div>'+knowledgeList(u.knowledge,u.archive)+history()+flows();
       }else if(state.scope==="tree")body+=tree();
       else if(state.scope==="world"){
         const u=base.world;
         body+=metrics([["population",f(u.population)],["provinces",f(u.provinces)],["knownCount",f(cat.technologies.filter(x=>x.known_provinces>0).length)+" / 32"],["average",pct(sum(u.knowledge)/32)]]);
         body+=history()+knowledgeList(u.knowledge,u.archive);
         body+='<section class="p28-card"><div class="p28-card-head"><h3>'+E("ranking")+'</h3></div><table><thead><tr><th>'+E("nation")+'</th><th>'+E("knownCount")+'</th><th>'+E("average")+'</th><th>'+E("knowledgePolicy")+'</th></tr></thead><tbody>'+
           base.nations.map(n=>'<tr><th scope="row"><button type="button" class="p28-link" data-p28-nation="'+n.id+'">'+esc(nationName(n.id))+'</button></th><td>'+f(n.techs.filter(Boolean).length)+'</td><td>'+pct(sum(n.aggregate.knowledge)/32)+'</td><td>'+E("pol"+n.policy)+'</td></tr>').join("")+'</table></section>';
         body+=distribution()+flows();
       }else body+=chronicle();
       body+='</div>';
     }
     const params=base.params||adapter.params();
     body+='<details class="p28-card" data-p28-detail="params"'+(state.details.has("params")?" open":"")+'><summary>'+E("parameters")+'</summary><div class="p28-toolbar">'+
       [0,1,2].map(i=>'<label class="p28-field"><span>'+E("param"+i)+' (0–2)</span><input type="number" min="0" max="2" step="0.1" value="'+params[i]+'" data-p28-param="'+i+'" data-p28-key="param-'+i+'"></label>').join("")+
       [3,4].map(i=>'<label class="p28-check"><input type="checkbox" data-p28-param="'+i+'" data-p28-key="param-'+i+'"'+(params[i]?" checked":"")+'>'+E("param"+i)+'</label>').join("")+'</div></details>';
    }catch(e){body+='<div class="p28-card" role="alert">'+E("error")+': '+esc(e?.message||e)+'</div>';}
   }
   if(state.error)body='<p class="p28-notice" role="alert">'+E("error")+': '+esc(state.error)+'</p>'+body;
   panel.innerHTML='<header class="p28-head"><div><h2 id="p28Title">'+E("title")+'</h2></div><button type="button" id="p28Close" data-p28-action="close" aria-label="'+E("close")+'">×</button></header><div class="p28-body">'+body+'</div>';
   panel.querySelector(".p28-body").scrollTop=scroll;
   panelLayout.render();
   const ts=panel.querySelector(".p28-tree-scroll");if(ts)ts.scrollLeft=treeScroll;
   if(focusKey)panel.querySelector(focusKey)?.focus({preventScroll:true});
 }
 function refresh(){syncSelection();render();map?.sync(true);}
 function updateMap(){
   try{ui?.viewport?.loadSnapshot?.(sim.snapshot);ui?.updateLiveViews?.();}catch(e){state.error=String(e?.message||e);}
 }
 function open(view){
   for(const k of ["phase25","phase26","phase27"])try{ui?.[k]?.close?.();}catch{}
   for(const k of ["phase22","phase23","phase24"])try{ui?.[k]?.closeAll?.();}catch{}
   try{ui?.phase21?.closeProvinceSpotlight?.();}catch{}
   if(!state.open&&!view)syncSelection(true);
   if(TABS.includes(view))state.scope=view;
   if(view==="policy")state.scope="nation";
   state.open=true;panel.hidden=false;panel.classList.add("uiv22-sheet");
   refresh();
   if(view==="policy")doc.getElementById("p28Policy")?.scrollIntoView({block:"start"});
 }
 function close(){state.open=false;state.confirmOff=false;panel.hidden=true;render();panelLayout.render();}
 function guarded(fn){
   state.error=null;
   try{
     if(ui?.restoreBusy||sim?._p26Import)throw new Error(tr("busy"));
     fn();
   }catch(e){state.error=e?.code===-8?tr("journalFull"):e?.code===-3?tr("rejected"):String(e?.message||e);}
   refresh();
 }
 function toggle(){
   if(!adapter.supported()){open();return;}
   if(adapter.mode()===1){
     if(!state.open)open();
     state.confirmOff=true;render();
     doc.getElementById("p28ConfirmOff")?.focus({preventScroll:true});
   }else guarded(()=>{adapter.setMode(1);updateMap();});
 }
 function chooseTech(id){
   state.tech=id;
   if(adapter.supported())adapter.setLayerTech(id);
   savePreferences({tech:id});
 }
 nav.addEventListener("click",e=>{
   const b=e.target.closest("[data-p28-command]");if(!b)return;
   if(b.id==="p28CmdArrows"||b.id.startsWith("p28CmdLayer")){
     if(!adapter.supported()){ui?.showToast?.(tr("needs"));return;}
     if(!map)return;
     close();
     if(b.id==="p28CmdArrows")map.toggle();
     else map.show(PHASE28_LAYERS[Number(b.id.slice("p28CmdLayer".length))-58]);
     return;
   }
   switch(b.id){
     case "p28Open":if(state.open)close();else open();break;
     case "p28CmdToggle":toggle();break;
     case "p28CmdTree":open("tree");break;
     case "p28CmdPolicy":open("policy");break;
     case "p28CmdProvince":open("province");break;
     case "p28CmdNation":open("nation");break;
     case "p28CmdWorld":open("world");break;
     case "p28CmdChronicle":open("chronicle");break;
   }
 });
 function focusProvince(id){
   setProvince(id);state.scope="province";
   suppressOthersUntil=performance.now()+1000;
   ui?.focusProvince?.(id,{select:true,inspect:false,toast:false,source:"phase28"});
   try{ui?.phase21?.closeProvinceSpotlight?.();}catch{}
   lastSelection=selected();
   refresh();
   const body=panel.querySelector(".p28-body");if(body)body.scrollTop=0;
 }
 panel.addEventListener("click",e=>{
   const b=e.target.closest("button,[data-p28-node],[data-p28-focus]");if(!b||!panel.contains(b))return;
   if(b.dataset.p28Scope){state.scope=b.dataset.p28Scope;render();return;}
   if(b.dataset.p28Focus!==undefined){focusProvince(Number(b.dataset.p28Focus));return;}
   if(b.dataset.p28Node!==undefined||b.dataset.p28Tech!==undefined){
     const node=b.dataset.p28Node!==undefined;
     chooseTech(Number(node?b.dataset.p28Node:b.dataset.p28Tech));
     state.scope="tree";render();
     doc.getElementById("p28Details")?.scrollIntoView({block:"nearest"});
     return;
   }
   if(b.dataset.p28Nation!==undefined){state.nation=Number(b.dataset.p28Nation);state.scope="nation";render();return;}
   switch(b.dataset.p28Action){
     case "close":close();break;
     case "add-research":guarded(()=>{adapter.setResearch(state.nation,cat.nation.research_queue.length,state.tech);updateMap();});break;
     case "advance":case "advance10":{
       const ticks=tpy()*(b.dataset.p28Action==="advance10"?10:1);
       guarded(()=>{ui?.onSpeedChange?.(0);if(typeof ui?.onStep==="function")ui.onStep(ticks);else sim.step(ticks);updateMap();});break;
     }
     case "confirm-off":state.confirmOff=false;guarded(()=>{ui?.onSpeedChange?.(0);adapter.setMode(0,{rebuild:true});ui?.reloadWorldView?.();ui?.phase25?.refresh();ui?.phase26?.refresh();ui?.phase27?.refresh();});break;
     case "cancel-off":state.confirmOff=false;render();break;
   }
 });
 panel.addEventListener("change",e=>{
   const el=e.target;
   if(el.id==="p28Mode"){toggle();return;}
   if(el.dataset.p28Research!==undefined){
     const slot=Number(el.dataset.p28Research),tech=Number(el.value);
     guarded(()=>{adapter.setResearch(state.nation,slot,tech);updateMap();});return;
   }
   if(el.dataset.p28Param!==undefined){
     const id=Number(el.dataset.p28Param);
     const value=id>=3?(el.checked?1:0):(el.value.trim()===""?NaN:Number(el.value));
     guarded(()=>{adapter.setParam(id,value);updateMap();});return;
   }
   const k=el.dataset.p28Field;if(!k)return;
   if(k==="province")setProvince(Number(el.value));
   else if(k==="nation")state.nation=Number(el.value);
   else if(k==="policy"||k==="preservation"){
     const value=Number(el.value);
     guarded(()=>{adapter.setPolicy(state.nation,k==="policy"?0:1,value);updateMap();});return;
   }else if(k==="tech")chooseTech(Number(el.value));
   else if(k==="domain"||k==="flowChannel"){state[k]=Number(el.value);savePreferences({[k]:state[k]});}
   else if(k==="showAll"||k==="flowSelected"){state[k]=el.checked;savePreferences({[k]:state[k]});}
   else if(k==="period"||k==="filter")state[k]=el.value;
   render();
 });
 panel.addEventListener("toggle",e=>{
   const k=e.target?.dataset?.p28Detail;if(!k)return;
   if(e.target.open)state.details.add(k);else state.details.delete(k);
 },true);
 panel.addEventListener("keydown",e=>{
   if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();close();return;}
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k")return;
   const node=e.target.closest?.("[data-p28-node]");
   if(node&&(e.key==="Enter"||e.key===" ")){
     e.preventDefault();chooseTech(Number(node.dataset.p28Node));render();
   }
   const tab=e.target.closest?.('[role="tab"]');
   if(tab&&["ArrowLeft","ArrowRight","Home","End"].includes(e.key)){
     e.preventDefault();
     let i=TABS.indexOf(tab.dataset.p28Scope);
     if(e.key==="Home")i=0;else if(e.key==="End")i=TABS.length-1;
     else i=(i+(e.key==="ArrowRight"?1:-1)+TABS.length)%TABS.length;
     state.scope=TABS[i];render();doc.getElementById("p28Tab-"+state.scope)?.focus({preventScroll:true});
   }
   e.stopPropagation();
 });
 function setLang(l){lang=normalizeLang(l)||lang;refresh();map?.setLang(lang);}
 function notify(key){const msg=tr(key);ui?.showToast?.(msg);ui?.addLog?.(msg);}
 let suppressOthersUntil=0;
 const otherIds=["p27Panel","p26Panel","p25Panel","p24Panel","p23LedgerDrawer","p23CompareDrawer","p23PostcardDrawer","p22ChronicleDrawer","p21ProvinceSpotlight"];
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
 // Finance and science replace their contents on every render, including direct renders.
 const linkObserver=new MutationObserver(()=>ensureLinks());
 for(const id of ["pane-finance","pane-science"]){const el=doc.getElementById(id);if(el)linkObserver.observe(el,{childList:true});}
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
 const storage=e=>{
   if(e.key==="playbot-lang"){const l=normalizeLang(e.newValue);if(l)setLang(l);}
 };
 win.addEventListener("storage",storage);
 // Restore entry links synchronously after rendering, as in phases 26 and 27.
 const wrapped=[];
 if(ui)for(const name of ["renderFinanceTab","renderScienceTab","selectInspectorTab"]){
   if(typeof ui[name]!=="function")continue;
   const original=ui[name],own=Object.prototype.hasOwnProperty.call(ui,name);
   const wrapper=function(...args){const result=original.apply(this,args);ensureLinks();return result;};
   ui[name]=wrapper;
   wrapped.push(()=>{if(ui[name]===wrapper){if(own)ui[name]=original;else delete ui[name];}});
 }
 loadPreferences();render();
 map=attachPhase28Overlays(ui,sim,adapter,{close,open:()=>open(),refresh:()=>render(),tech:()=>state.tech,chooseTech,
   techName:(id,l)=>{const key=cat?.technologies?.[id]?.key||adapter.catalog(0).data?.technologies?.[id]?.key;if(!key)return "#"+id;return (I18N[l]?.techNames?.[key]||I18N.en?.techNames?.[key]||key).replace(/\u00df/g,"ss");}});
 const controller={open,close,refresh,setLang,toggle,notify,loadPreferences:()=>{loadPreferences();panelLayout.load();map?.load(true);render();},adapter,state,map,
   destroy(){panelLayout.destroy();map?.destroy();clearInterval(timer);for(const restore of wrapped)restore();observer.disconnect();linkObserver.disconnect();win.removeEventListener("storage",storage);nav.remove();panel.remove();
     doc.getElementById("p28Phase11Open")?.remove();doc.getElementById("p28Phase18Open")?.remove();}};
 if(ui)ui.phase28=controller;
 return controller;
}
