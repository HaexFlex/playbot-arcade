// Phase 30: peaceful competition during a running game.
import {supportsP30,p30UnavailableMessage,activateP30Peaceful,proposeP30} from "./phase30_adapter.js";
import {buildPhase22Snapshot} from "./phase22_ui.js";
import * as D from "./phase30_play_data.js";

export function createPhase30Play(ui){
 const doc=document,win=window;
 const $=id=>doc.getElementById(id);
 const lang=()=>D.p30Lang(ui);
 const tr=(k,v)=>D.tp(lang(),k,v);
 function el(tag,props={},...children){
   const e=doc.createElement(tag);
   for(const [k,v] of Object.entries(props)){
     if(v===undefined||v===null||v===false)continue;
     if(k==="text")e.textContent=v;
     else if(k==="class")e.className=v;
     else if(k.startsWith("on"))e.addEventListener(k.slice(2),v);
     else if(["disabled","hidden","value"].includes(k))e[k]=v;
     else e.setAttribute(k,v===true?"":String(v));
   }
   for(const c of children.flat())if(c!==null&&c!==undefined&&c!==false)e.append(c);
   return e;
 }
 let offer={kind:2,a:0,b:1,pa:-1,pb:-1};
 let filter=-1,limit=6,returnFocus=null,preview=null,busy=false,message=null,lastSig="",worldKey=null,request=0;
 const overlay=el("div",{id:"p30PlayOverlay",hidden:true});
 const dialog=el("div",{id:"p30PlayDialog",role:"dialog","aria-modal":"true","aria-labelledby":"p30PlayTitle",tabindex:"-1"});
 overlay.append(dialog);doc.body.append(overlay);
 const launcher=el("button",{id:"p30PlayOpen",type:"button",class:"btn","aria-haspopup":"dialog","aria-controls":"p30PlayDialog","aria-expanded":"false",onclick:()=>open()});
 const stage=doc.querySelector(".viewport-wrap");
 (stage||doc.body).append(launcher);
 if(stage)launcher.classList.add("p30p-in-stage");

 let snap=null;
 const clean=v=>lang()==="de-CH"?D.swiss(v):String(v??"");
 function nation(id){
   const n=snap?.nations?.find(x=>Number(x.id)===Number(id));
   return clean(n?.name||tr("nation",{n:Number(id)+1}));
 }
 function province(id){
   const p=snap?.provinces?.find(x=>Number(x.id)===Number(id));
   return clean(p?.name||tr("province",{id}));
 }
 const num=(v,d=0)=>D.formatNumber(v,lang(),d);
 const isOpen=()=>!overlay.hidden;
 const tpy=()=>Math.max(1,Number(ui.sim?.params?.["simulation.ticks_per_year"])||4);

 function normalize(){
   const s=ui.sim?.snapshot;if(!s)return;
   const ns=s.nations||[];
   if(!ns[offer.a])offer.a=0;
   if(!ns[offer.b]||offer.b===offer.a)offer.b=ns.findIndex((_,i)=>i!==offer.a);
   if(!ns[filter])filter=-1;
   const ps=s.provinces||[];
   const owned=n=>ps.filter(p=>p.owner===n);
   const first=offer.kind===1?offer.a:offer.b;
   if(offer.kind===0||offer.kind===1||offer.kind===4){
     if(!ps.some(p=>p.id===offer.pa&&p.owner===first))offer.pa=owned(first)[0]?.id??-1;
   }
   if(offer.kind===1&&!ps.some(p=>p.id===offer.pb&&p.owner===offer.b))offer.pb=owned(offer.b)[0]?.id??-1;
 }
 function stateKey(){
   const s=ui.sim;
   if(!supportsP30(s))return "unsupported:"+lang();
   const d=D.readP30(s);
   if(!d)return "error:"+lang();
   return JSON.stringify([s.worldRevision,s.snapshot?.tick,d.state.traits_enabled,d.state.peaceful_competition_enabled,
     d.state.journal.length,d.events.length,d.events.at(-1)?.seq,lang()]);
 }
 function previewKey(){return JSON.stringify([offer,ui.sim?.worldRevision,ui.sim?.snapshot?.tick,D.readP30(ui.sim)?.state.journal.length]);}
 function invalidate(){preview=null;request++;busy=false;}
 function changed(){invalidate();message=null;normalize();render();}

 function button(id,key,fn,props={}){
   return el("button",{id,type:"button",class:"p30p-btn",text:tr(key),onclick:fn,...props});
 }
 function select(id,label,options,value,onChange){
   const s=el("select",{id,onchange:e=>onChange(Number(e.target.value))});
   for(const [v,t] of options)s.append(new Option(t,String(v)));
   if(!options.length){s.append(new Option(tr("noProv"),"-1"));s.disabled=true;}
   else s.value=String(value);
   return el("label",{class:"p30p-field",for:id},el("span",{text:tr(label)}),s);
 }
 function jump(id){
   close(false);
   if(typeof ui.focusProvince==="function")ui.focusProvince(Number(id),{select:true,source:"chronicle"});
   ui.selectProvince?.(Number(id));
 }
 function provButton(id){
   const name=province(id);
   return el("button",{type:"button",class:"p30p-link","data-p30-prov":id,text:name,title:tr("jump",{prov:name}),"aria-label":tr("jump",{prov:name}),onclick:()=>jump(id)});
 }
 function eventData(e){
   return {code:e.code,p:e.provinces.length?province(e.provinces[0]):"—",q:e.provinces.length>1?province(e.provinces[1]):"—",
     fromName:nation(e.from),toName:nation(e.to),amount:e.amount,reasons:e.reasons};
 }
 function eventItem(e){
   const f=D.formatP30Event(eventData(e),lang());
   return el("li",{"data-p30-event":e.code},
     el("div",{class:"p30p-muted",text:tr("tick",{tick:e.tick})}),
     el("div",{text:f.title}),
     f.body?el("div",{class:"p30p-muted",text:f.body}):null,
     e.provinces.length?el("div",{class:"p30p-links"},e.provinces.map(provButton)):null);
 }
 function section(id,key,items,events=false){
   const list=el("ul",{class:"p30p-list"});
   for(const item of items.slice(0,limit))list.append(events?eventItem(item):item);
   return el("section",{id,class:"p30p-section","aria-labelledby":id+"Title"},
     el("h3",{id:id+"Title",text:tr(key)+" ("+items.length+")"}),
     items.length?list:el("p",{class:"p30p-muted",text:tr("none")}),
     items.length>limit?el("button",{type:"button",class:"p30p-btn",text:tr("more"),onclick:()=>{limit+=12;render();}}):null);
 }
 function errorCode(e){return Number.isInteger(e?.code)?e.code:null;}
 function afterAction(){
   ui.viewport?.loadSnapshot?.(ui.sim.snapshot);
   ui.updateLiveViews?.();
   ui.phase22?.syncFromStudio?.(true);
 }
 function activate(){
   try{activateP30Peaceful(ui.sim);message={key:"activated"};invalidate();afterAction();}
   catch(e){message={key:D.resultKey(errorCode(e))};}
   render();
 }
 async function doPreview(){
   if(busy||!D.validOffer(ui.sim,offer))return;
   const id=++request,key=previewKey();
   busy=true;preview=null;message=null;render();
   let result;
   try{result=await D.previewP30(ui,{...offer});}
   catch{result={failed:true};}
   if(id!==request)return;
   busy=false;
   if(result.stale||key!==previewKey()){preview=null;message={key:"stale"};}
   else if(result.failed){preview=null;message={key:"previewFail"};}
   else preview={...result,key};
   render();
 }
 function send(){
   if(busy||!preview||preview.code!==0)return;
   if(preview.key!==previewKey()){invalidate();message={key:"stale"};render();return;}
   try{
     const code=proposeP30(ui.sim,...D.offerArgs(offer));
     message={key:"result",code};
     afterAction();
   }catch(e){message={key:D.resultKey(errorCode(e))};}
   invalidate();normalize();render();
 }
 function messageText(m){
   if(!m)return "";
   return m.code!==undefined?tr(m.key,{value:tr(D.resultKey(m.code))}):tr(m.key);
 }
 function offerForm(st){
   const s=ui.sim,ns=s.snapshot.nations,ps=s.snapshot.provinces;
   const nopts=ns.map((n,i)=>[i,(i+1)+". "+nation(i)]);
   const popts=n=>ps.filter(p=>p.owner===n).map(p=>[p.id,province(p.id)+" (#"+p.id+")"]);
   const k=offer.kind;
   const fields=[
     select("p30OfferKind","kind",[0,4,1,2,3].map(i=>[i,tr("k"+i)]),k,v=>{offer.kind=v;offer.pa=-1;offer.pb=-1;changed();}),
     select("p30OfferA","proposer",nopts,offer.a,v=>{offer.a=v;changed();}),
     select("p30OfferB","target",nopts.filter(([i])=>i!==offer.a),offer.b,v=>{offer.b=v;changed();})
   ];
   if(k===0||k===4)fields.push(select("p30OfferPA","buyProv",popts(offer.b),offer.pa,v=>{offer.pa=v;changed();}));
   if(k===1){
     fields.push(select("p30OfferPA","giveProv",popts(offer.a),offer.pa,v=>{offer.pa=v;changed();}));
     fields.push(select("p30OfferPB","receiveProv",popts(offer.b),offer.pb,v=>{offer.pb=v;changed();}));
   }
   const valid=D.validOffer(s,offer);
   const current=preview&&preview.key===previewKey()?preview:null;
   const box=el("div",{id:"p30OfferPreview",class:"p30p-preview","aria-live":"polite"});
   if(busy)box.append(el("p",{text:tr("previewBusy")}));
   else if(current){
     box.append(el("p",{id:"p30PreviewResult",class:current.code===0?"p30p-ok":"p30p-warn",text:tr("result",{value:tr(D.resultKey(current.code))})}));
     if(current.code===0&&(k===0||k===4))box.append(el("p",{id:"p30PreviewPrice",text:tr("price",{value:num(current.amount,1)})}));
     if(current.code===0&&k===1)box.append(el("p",{id:"p30PreviewPrice",text:tr("compensation",{value:num(current.amount,1)})}));
   }
   if(!current||current.code!==0){
     const estimate=valid?D.estimateP30(s,offer):null;
     if(estimate!==null&&k!==1)box.append(el("p",{class:"p30p-muted",text:tr("estimate",{value:num(estimate,1)})}));
   }
   if(k===2)box.append(el("p",{class:"p30p-muted",text:tr("tribute")}));
   if(k===3)box.append(el("p",{class:"p30p-muted",text:tr("pressureInfo")}));
   if(!valid)box.append(el("p",{class:"p30p-warn",text:tr("invalid")}));
   box.append(el("p",{class:"p30p-muted",text:tr("previewHint")}));
   return el("section",{id:"p30OfferSection",class:"p30p-section","aria-labelledby":"p30OfferTitle"},
     el("h3",{id:"p30OfferTitle",text:tr("propose")}),
     el("div",{class:"p30p-fields"},fields),box,
     el("div",{class:"p30p-actions"},
       button("p30PreviewBtn","preview",doPreview,{disabled:!valid||busy}),
       button("p30SendBtn","send",send,{class:"p30p-btn p30p-primary",disabled:!valid||busy||!current||current.code!==0})));
 }

 function render(){
   const l=lang();
   launcher.textContent=tr("panel");launcher.title=tr("panel");launcher.setAttribute("aria-label",tr("panel"));
   launcher.setAttribute("aria-expanded",String(isOpen()));
   lastSig=stateKey();
   if(!isOpen())return;
   const active=doc.activeElement?.id;
   const scroll=dialog.querySelector(".p30p-body")?.scrollTop||0;
   snap=buildPhase22Snapshot(ui,ui.viewport);
   normalize();
   dialog.lang=l;
   const head=el("header",{class:"p30p-head"},
     el("h2",{id:"p30PlayTitle",text:tr("panel")}),
     el("div",{class:"p30p-actions"},
       button("p30PlayLang","language",()=>{ $("langToggle")?.click();render(); },{"aria-label":tr("languageAria"),title:tr("languageAria")}),
       button("p30PlayClose","close",()=>close(),{"aria-label":tr("close"),title:tr("close")})));
   const body=el("div",{class:"p30p-body"});
   const status=el("p",{id:"p30PlayStatus",class:"p30p-status",role:"status",text:messageText(message)});
   body.append(status);
   const data=D.readP30(ui.sim);
   if(!data){
     body.append(el("p",{role:"status",text:supportsP30(ui.sim)?tr("actionFail"):p30UnavailableMessage(l)}));
   }else{
     const {state:st,events}=data;
     if(!st.peaceful_competition_enabled){
       body.append(el("section",{id:"p30Activation",class:"p30p-section p30p-activation"},
         el("p",{text:tr("inactive")}),el("p",{class:"p30p-muted",text:tr("activateInfo")}),
         button("p30Activate","activate",activate,{class:"p30p-btn p30p-primary"})));
     }else{
       body.append(el("p",{class:"p30p-muted",text:tr("active")}));
       const graceEnd=st.activated_tick+10*tpy();
       if(st.tick<graceEnd)body.append(el("p",{id:"p30Grace",class:"p30p-warn",text:tr("grace",{tick:graceEnd})}));
       const ns=ui.sim.snapshot.nations;
       body.append(select("p30Filter","filterLabel",[[-1,tr("filter")],...ns.map((n,i)=>[i,nation(i)])],filter,v=>{filter=v;render();}));
       const match=(...ids)=>filter<0||ids.includes(filter);
       const layers=D.readP30Layers(ui.sim);
       const votes=(layers?.provinces||[]).filter(p=>p.vote&&match(p.vote.from,p.vote.to)).map(p=>
         el("li",{},el("div",{text:tr("vote",{prov:province(p.id),from:nation(p.vote.from),to:nation(p.vote.to),tick:p.vote.due_tick})}),
           el("div",{class:"p30p-links"},provButton(p.id))));
       const protect=st.treaties.filter(t=>t.kind==="protectorate"&&t.active&&match(t.first,t.second)).map(t=>
         el("li",{},el("div",{text:tr("protectorate",{a:nation(t.first),b:nation(t.second),start:t.start_tick,end:t.expiry_tick})}),
           el("div",{class:"p30p-muted",text:tr("tribute")})));
       const recent=codes=>events.filter(e=>codes.includes(e.code)&&match(e.from,e.to)).slice().reverse();
       const pressures=st.pressures.filter(p=>st.tick<p.end_tick&&match(p.buyer,p.target)).map(p=>
         el("li",{text:tr("pressure",{a:nation(p.target),b:nation(p.buyer),tick:p.end_tick})}));
       const offers=st.journal.filter(j=>j.kind!==5&&match(j.a,j.b)).slice().reverse().map(j=>
         el("li",{},el("div",{text:tr("k"+j.kind)+": "+nation(j.a)+" → "+nation(j.b)}),
           el("div",{class:"p30p-muted",text:tr("tick",{tick:j.tick})+" · "+tr(D.resultKey(j.result))})));
       const left=el("div",{class:"p30p-col"},offerForm(st),section("p30Offers","offers",offers));
       const right=el("div",{class:"p30p-col"},
         section("p30Votes","votes",votes),
         section("p30Protectorates","protectorates",protect),
         section("p30Purchases","purchases",recent(["p30_purchase","p30_debt_assumption"]),true),
         section("p30Swaps","swaps",recent(["p30_swap"]),true),
         pressures.length?section("p30Pressures","pressures",pressures):null,
         section("p30Events","events",events.filter(e=>match(e.from,e.to)).slice().reverse(),true),
         button("p30PlayChronicle","chronicle",()=>{close(false);ui.phase22?.syncFromStudio(true);ui.phase22?.toggleChronicle(true);}));
       body.append(el("div",{class:"p30p-grid"},left,right));
     }
   }
   dialog.replaceChildren(head,body);
   body.scrollTop=scroll;
   if(active){
     const target=$(active);
     if(target&&dialog.contains(target)&&!target.disabled)target.focus({preventScroll:true});
     else if(!dialog.contains(doc.activeElement))dialog.focus({preventScroll:true});
   }
 }
 function open(n=null){
   if(!isOpen())returnFocus=doc.activeElement;
   ui.phase22?.closeAll();
   if(n!==null&&n!==undefined&&Number.isInteger(Number(n))&&ui.sim.snapshot?.nations?.[Number(n)]){
     offer.a=Number(n);filter=-1;invalidate();
   }
   overlay.hidden=false;normalize();render();
   ($("p30PlayClose")||dialog).focus({preventScroll:true});
 }
 function close(restore=true){
   overlay.hidden=true;
   launcher.setAttribute("aria-expanded","false");
   const target=returnFocus;returnFocus=null;
   if(restore){
     const t=target&&doc.contains(target)&&target.getClientRects().length?target:launcher;
     t.focus({preventScroll:true});
   }
 }
 dialog.addEventListener("keydown",e=>{
   if(!isOpen())return;
   if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();close();return;}
   if(e.key==="Tab"){
     const f=[...dialog.querySelectorAll('button,input,select,summary,textarea,a[href],[tabindex]:not([tabindex="-1"])')]
       .filter(x=>!x.disabled&&x.getClientRects().length>0);
     if(!f.length){e.preventDefault();dialog.focus();}
     else if(e.shiftKey&&(doc.activeElement===f[0]||doc.activeElement===dialog)){e.preventDefault();f[f.length-1].focus();}
     else if(!e.shiftKey&&doc.activeElement===f[f.length-1]){e.preventDefault();f[0].focus();}
   }
   e.stopPropagation();
 },true);
 dialog.addEventListener("keyup",e=>{if(isOpen())e.stopPropagation();});
 doc.addEventListener("focusin",e=>{
   if(isOpen()&&!dialog.contains(e.target))(dialog.querySelector("#p30PlayClose")||dialog).focus();
 });
 overlay.addEventListener("click",e=>{if(e.target===overlay)close();});
 function resetWorld(){
   offer={kind:2,a:0,b:1,pa:-1,pb:-1};filter=-1;limit=6;message=null;invalidate();
   worldKey=ui.sim?.worldRevision;
 }
 function worldChanged(){resetWorld();render();}
 const timer=win.setInterval(()=>{
   if(worldKey!==ui.sim?.worldRevision){worldChanged();return;}
   if(!isOpen()){
     if(launcher.textContent!==tr("panel"))render();
     return;
   }
   if(stateKey()!==lastSig){
     // Do not replace a select while the user is choosing an option on some browsers.
     if(doc.activeElement?.tagName==="SELECT"&&dialog.contains(doc.activeElement)&&doc.activeElement.dataset.interacting)return;
     render();
   }
 },700);
 worldKey=ui.sim?.worldRevision;
 render();
 return {open,close,refresh:render,worldChanged,isOpen,get offer(){return {...offer};},
   destroy(){win.clearInterval(timer);overlay.remove();launcher.remove();}};
}
