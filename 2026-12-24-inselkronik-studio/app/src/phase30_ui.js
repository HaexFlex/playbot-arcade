// Phase 30: start configurator dialog.
import {supportsP30,p30UnavailableMessage} from "./phase30_adapter.js";
import {p30Lang,t30} from "./phase30_i18n.js";
import {derivedNationName} from "./phase29_identity.js";
import * as C from "./phase30_config.js";

const FALLBACK_COLORS=["#d9a441","#5fa8d3","#d16b6b","#7dbb7a","#b58bd1","#e08e4f","#5fc2b5","#c9c27a"];

export function createPhase30Configurator(ui){
 const doc=document,win=window;
 const $=id=>doc.getElementById(id);
 let draft=null,custom=C.loadCustomPresets(),chosen="b:neutral",customName="",copyTarget=1,moreOpen=false;
 let message="",returnFocus=null,sheet="large";
 const lang=()=>p30Lang(ui);
 const tr=(k,v)=>t30(lang(),k,v);
 function el(tag,props={},...children){
   const e=doc.createElement(tag);
   for(const [k,v] of Object.entries(props)){
     if(v===undefined||v===null||v===false)continue;
     if(k==="text")e.textContent=v;
     else if(k==="class")e.className=v;
     else if(k.startsWith("on"))e.addEventListener(k.slice(2),v);
     else if(k==="checked"||k==="disabled"||k==="value"||k==="hidden")e[k]=v;
     else e.setAttribute(k,v===true?"":String(v));
   }
   for(const c of children.flat())if(c!==null&&c!==undefined&&c!==false)e.append(c);
   return e;
 }
 const button=(id,key,fn,props={})=>el("button",{id,type:"button",class:"p30-btn",text:tr(key),onclick:fn,...props});
 const seed=()=>C.normalizeSeed($("wgSeed")?.value);
 function countFromField(){
   const n=Number($("wgNationCount")?.value);
   return Number.isInteger(n)&&n>=1&&n<=64?n:(draft?.count||6);
 }
 function nationInfo(i){
   const s=ui.sim,current=s.snapshot?.nations?.[i];
   const same=Number(s.currentSeed?.()??s.params?.["world.seed"])===seed();
   let name=null;
   try{
     if(same&&current)name=ui.nationName?.(i);
     else{
       const nations=Array.from({length:Math.max(draft.count,i+1)},(_,j)=>({id:j}));
       name=derivedNationName({seedInUse:seed(),snapshot:{nations}},i,lang());
     }
   }catch{name=null;}
   if(!name)name=tr("nation",{n:i+1});
   name=String(name);
   if(lang()==="de-CH")name=name.replace(/\u00df/g,"ss");
   const color=current&&Array.isArray(current.color)?"rgb("+current.color.join(",")+")":FALLBACK_COLORS[i%FALLBACK_COLORS.length];
   return {name,color};
 }
 const section=el("section",{id:"wgP30Section",class:"p30-section","aria-labelledby":"wgP30Title"});
 const overlay=el("div",{id:"p30Overlay",hidden:true});
 const dialog=el("div",{id:"p30Dialog",class:"p30-dialog",role:"dialog","aria-modal":"true","aria-labelledby":"p30Title","aria-describedby":"p30Intro",tabindex:"-1"});
 overlay.append(dialog);
 doc.body.append(overlay);
 const host=doc.querySelector("#worldGenModal .wg-custom-col");
 host?.append(section);
 const direct=el("button",{id:"p30OpenNew",type:"button",class:"btn",onclick:()=>openDirect()});
 $("worldGenBtn")?.after(direct);

 function isOpen(){return !overlay.hidden;}
 function syncCount(){
   if(!draft)return;
   const n=countFromField();
   if(n!==draft.count)C.resizeDraft(draft,n);
 }
 function switches(prefix){
   const supported=supportsP30(ui.sim);
   const make=(id,key,label,tip)=>el("label",{class:"p30-switch"+(key==="territoryEnabled"?" p30-peace":""),title:tr(tip),for:id},
     el("input",{id,type:"checkbox",checked:draft[key],disabled:!supported,onchange:e=>{C.setSwitch(draft,key,e.target.checked);render();}}),
     el("span",{},el("strong",{text:tr(label)}),prefix==="p30"?el("small",{text:tr(tip)}):null));
   return el("div",{class:"p30-switches"},
     make(prefix+"Peace","territoryEnabled","peaceful","peacefulTip"),
     make(prefix+"Traits","traitsEnabled","traits","traitsTip"));
 }
 function renderSection(){
   direct.textContent=tr("openNew");direct.title=tr("openNew");direct.setAttribute("aria-label",tr("openNew"));
   if(!draft){section.hidden=true;return;}
   section.hidden=false;
   const supported=supportsP30(ui.sim);
   const children=[el("h3",{id:"wgP30Title",text:tr("title")})];
   if(!supported)children.push(el("p",{role:"status",text:p30UnavailableMessage(lang())}));
   else{
     children.push(switches("wgP30"),
       el("p",{id:"wgP30Summary",class:"p30-muted",text:tr("summary",{n:draft.count,traits:tr(draft.traitsEnabled?"on":"off"),peace:tr(draft.territoryEnabled?"on":"off")})}),
       el("div",{class:"p30-actions"},
         button("wgP30Open","open",()=>openDialog()),
         button("wgP30Classic","classic",()=>{C.setClassic(draft);message="";render();},{title:tr("classicTip")})));
   }
   section.replaceChildren(...children);
 }
 function presetValues(){
   if(chosen.startsWith("c:")){const p=custom[Number(chosen.slice(2))];return p?p.values.slice():null;}
   const p=C.PRESETS[chosen.slice(2)];return p?p.slice():null;
 }
 function status(key,vars){message=key?tr(key,vars):"";const s=$("p30Status");if(s)s.textContent=message;}
 function renderDialog(){
   if(!isOpen()||!draft)return;
   const active=doc.activeElement?.id;
   const bodyScroll=dialog.querySelector(".p30-body")?.scrollTop||0;
   const listScroll=dialog.querySelector(".p30-nations")?.scrollTop||0;
   dialog.dataset.sheet=sheet;
   dialog.lang=lang();
   const i=draft.selected,info=nationInfo(i),supported=supportsP30(ui.sim);

   const head=el("div",{class:"p30-head"},
     el("button",{id:"p30SheetToggle",type:"button",class:"p30-sheet-toggle","aria-label":tr(sheet==="large"?"collapse":"expand"),
       title:tr(sheet==="large"?"collapse":"expand"),"aria-expanded":String(sheet==="large"),
       onclick:()=>{sheet=sheet==="large"?"half":"large";renderDialog();}},el("span",{class:"p30-grip","aria-hidden":"true"})),
     el("div",{class:"p30-headrow"},
       el("div",{},el("h2",{id:"p30Title",text:tr("title")}),el("p",{id:"p30Intro",class:"p30-muted",text:tr("intro")})),
       button("p30Lang","language",()=>{
         const toggle=$("langToggle");
         if(toggle)toggle.click();
         render();
       },{"aria-label":tr("languageAria"),title:tr("languageAria")})));

   const spec=ui.sim.paramByKey?.get("world.nation_count");
   const count=el("select",{id:"p30Count",onchange:e=>{
     const field=$("wgNationCount");field.value=e.target.value;
     if($("wgNationCountVal"))$("wgNationCountVal").textContent=e.target.value;
     syncCount();render();
   }});
   for(let n=Number(spec?.min??2);n<=Number(spec?.max??16);n++)count.append(new Option(String(n),String(n)));
   count.value=String(draft.count);
   const seedInput=el("input",{id:"p30Seed",type:"number",min:"1",max:"2147483647",step:"1",value:String($("wgSeed").value),
     onchange:e=>{$("wgSeed").value=e.target.value;render();}});

   const list=el("ul",{class:"p30-nations","aria-label":tr("nations")});
   for(let n=0;n<draft.count;n++){
     const ni=nationInfo(n);
     const sw=el("span",{class:"p30-swatch","aria-hidden":"true"});sw.style.background=ni.color;
     list.append(el("li",{},
       el("button",{id:"p30Nation"+n,type:"button",class:"p30-nation","aria-pressed":String(n===i),onclick:()=>{draft.selected=n;message="";renderDialog();}},
         sw,el("span",{class:"p30-nation-name",text:(n+1)+". "+ni.name}),draft.locked[n]?el("small",{text:tr("locked")}):null),
       el("label",{class:"p30-lock",title:tr("lockAria",{name:ni.name})},
         el("input",{id:"p30Lock"+n,type:"checkbox",checked:Boolean(draft.locked[n]),"aria-label":tr("lockAria",{name:ni.name}),
           onchange:e=>{draft.locked[n]=e.target.checked;renderDialog();}}),
         el("span",{text:tr("lock"),"aria-hidden":"true"}))));
   }

   const preset=el("select",{id:"p30Preset",onchange:e=>{chosen=e.target.value;}});
   for(const k of Object.keys(C.PRESETS))preset.append(new Option(tr("p_"+k),"b:"+k));
   custom.forEach((p,j)=>preset.append(new Option(p.name,"c:"+j)));
   preset.value=chosen;
   const apply=all=>{const v=presetValues();if(v){C.applyPreset(draft,v,all?null:draft.selected);message="";render();}};
   if(copyTarget>=draft.count||copyTarget===i)copyTarget=i===0?1:0;
   const copySelect=el("select",{id:"p30CopyTarget",onchange:e=>{copyTarget=Number(e.target.value);}});
   for(let n=0;n<draft.count;n++)if(n!==i)copySelect.append(new Option((n+1)+". "+nationInfo(n).name,String(n)));
   copySelect.value=String(copyTarget);
   const nameInput=el("input",{id:"p30CustomName",type:"text",maxlength:"60",value:customName,placeholder:tr("customName"),"aria-label":tr("customName"),
     oninput:e=>{customName=e.target.value;}});

   function trait(t){
     const key=i+":"+t,bad=Object.prototype.hasOwnProperty.call(draft.invalid,key);
     const value=bad?draft.invalid[key]:String(draft.traits[i][t]);
     const desc=tr("d"+t),label=tr("t"+t);
     const range=el("input",{id:"p30Range"+t,type:"range",min:"0",max:"100",step:"1",value:String(draft.traits[i][t]),
       "aria-label":tr("sliderAria",{trait:label,name:info.name}),"aria-describedby":"p30Desc"+t,
       "aria-valuetext":tr("valueText",{value:draft.traits[i][t]}),title:desc});
     const num=el("input",{id:"p30Num"+t,type:"number",min:"0",max:"100",step:"1",inputmode:"numeric",value,
       "aria-label":tr("numberAria",{trait:label,name:info.name}),"aria-describedby":"p30Desc"+t,
       "aria-invalid":String(bad),title:desc});
     const update=(source)=>{
       const ok=C.setDraftTrait(draft,i,t,source.value);
       num.setAttribute("aria-invalid",String(!ok));
       if(ok){
         if(source!==range)range.value=String(draft.traits[i][t]);
         if(source!==num)num.value=String(draft.traits[i][t]);
         range.setAttribute("aria-valuetext",tr("valueText",{value:draft.traits[i][t]}));
       }
       status(C.draftErrors(draft).length?"invalid":"");
       validateButtons();renderSection();
     };
     range.addEventListener("input",()=>update(range));
     num.addEventListener("input",()=>update(num));
     return el("div",{class:"p30-trait"},
       el("label",{class:"p30-trait-label",for:"p30Range"+t,text:label}),
       el("div",{class:"p30-slider"},range,el("span",{class:"p30-mid","aria-hidden":"true"}),el("span",{class:"p30-midlabel","aria-hidden":"true",text:tr("neutralMark")})),
       num,el("p",{id:"p30Desc"+t,class:"p30-desc",text:desc}));
   }
   const details=el("details",{id:"p30More"},el("summary",{id:"p30MoreSummary",text:tr("more")}),[5,6,7,8].map(trait));
   details.open=moreOpen;
   details.addEventListener("toggle",()=>{moreOpen=details.open;});

   const swatch=el("span",{class:"p30-swatch","aria-hidden":"true"});swatch.style.background=info.color;
   const editor=el("div",{class:"p30-editor"},
     el("h3",{class:"p30-editor-title"},swatch,el("span",{text:info.name})),
     el("div",{class:"p30-actions"},el("label",{class:"p30-inline",for:"p30Preset"},el("span",{text:tr("preset")}),preset),
       button("p30ApplyOne","applyOne",()=>apply(false)),button("p30ApplyAll","applyAll",()=>apply(true))),
     el("div",{class:"p30-actions"},nameInput,
       button("p30SaveCustom","saveCustom",()=>{
         if(!customName.trim()){status("needName");return;}
         if(C.draftErrors(draft).some(k=>Number(k.split(":")[0])===i)){status("invalid");return;}
         const r=C.saveCustomPreset(custom,customName,draft.traits[i]);
         custom=r.list;chosen="c:"+(custom.length-1);customName="";
         message=tr(r.persisted?"saved":"storageFail");renderDialog();
       })),
     el("div",{class:"p30-actions"},el("label",{class:"p30-inline",for:"p30CopyTarget"},el("span",{text:tr("copyTo")}),copySelect),
       button("p30Copy","copy",()=>{
         try{C.copyTraits(draft,i,copyTarget);message="";render();}catch{status("invalid");}
       }),
       button("p30RandomOne","randomOne",()=>{C.randomizeDraft(draft,seed(),i);message="";render();},{disabled:Boolean(draft.locked[i])}),
       button("p30RandomAll","randomAll",()=>{C.randomizeDraft(draft,seed());message="";render();})),
     !draft.traitsEnabled?el("p",{class:"p30-muted",text:tr("traitsOff")}):null,
     [0,1,2,3,4].map(trait),details);

   const body=el("div",{class:"p30-body"},
     el("div",{class:"p30-top"},switches("p30"),
       el("div",{class:"p30-actions"},
         el("label",{class:"p30-inline",for:"p30Count"},el("span",{text:tr("nationCount")}),count),
         el("label",{class:"p30-inline",for:"p30Seed"},el("span",{text:tr("seed")}),seedInput),
         button("p30Classic","classic",()=>{C.setClassic(draft);message="";render();},{title:tr("classicTip")}))),
     !supported?el("p",{role:"status",text:p30UnavailableMessage(lang())}):null,
     el("div",{class:"p30-columns"},el("nav",{class:"p30-side","aria-label":tr("nations")},list),editor));
   const footer=el("div",{class:"p30-foot"},
     el("div",{id:"p30Status",class:"p30-status",role:"status","aria-live":"polite",text:message}),
     el("div",{class:"p30-actions p30-foot-actions"},
       button("p30Reset","reset",()=>{C.resetNeutral(draft);message="";render();}),
       button("p30Back","back",()=>back()),
       button("p30Cancel","cancel",()=>cancel()),
       button("p30Start","start",()=>start(),{class:"p30-btn p30-primary"})));
   dialog.replaceChildren(head,body,footer);
   validateButtons();
   body.scrollTop=bodyScroll;list.scrollTop=listScroll;
   if(active&&$(active)&&dialog.contains($(active)))$(active).focus({preventScroll:true});
 }
 function validateButtons(){
   const bad=Boolean(draft&&C.draftErrors(draft).length);
   if($("p30Start"))$("p30Start").disabled=bad;
 }
 function render(){
   const active=doc.activeElement?.id;
   renderSection();renderDialog();
   if(active&&$(active)&&doc.activeElement!==$(active))$(active).focus({preventScroll:true});
 }
 function begin(){
   if(typeof doc.createElement!=="function")return;
   const n=Number($("wgNationCount")?.value);
   draft=C.createDraft(Number.isInteger(n)&&n>=1&&n<=64?n:6);
   message="";custom=C.loadCustomPresets();chosen="b:neutral";customName="";
   renderSection();
 }
 function openDialog(){
   if(!draft)begin();
   syncCount();
   returnFocus=doc.activeElement;
   overlay.hidden=false;sheet="large";
   message=C.draftErrors(draft).length?tr("invalid"):"";
   renderDialog();
   ($("p30Nation"+draft.selected)||dialog).focus({preventScroll:true});
 }
 function openDirect(){
   const trigger=doc.activeElement;
   ui._populateWorldGenFields();
   openDialog();
   returnFocus=trigger;
 }
 function hide(){
   overlay.hidden=true;
   const target=returnFocus;
   returnFocus=null;
   if(target&&doc.contains(target)&&target.getClientRects().length)target.focus({preventScroll:true});
 }
 function back(){hide();const m=$("worldGenModal");if(m)m.hidden=false;renderSection();$("wgP30Open")?.focus({preventScroll:true});}
 function cancel(){
   hide();
   const m=$("worldGenModal");if(m)m.hidden=true;
   draft=null;renderSection();
   const fallback=$("worldGenBtn");
   if(fallback&&(!doc.activeElement||doc.activeElement===doc.body||overlay.contains(doc.activeElement)))fallback.focus({preventScroll:true});
 }
 function start(){
   if(!draft)return;
   const seedInput=$("p30Seed");
   if(seedInput)$("wgSeed").value=seedInput.value;
   if(C.draftErrors(draft).length){status("invalid");return;}
   try{
     $("wgCreateBtn").click();
   }catch(e){status("startFail",{error:String(e?.message||e)});return;}
   if(draft)status("startFail",{error:""});
 }
 function prepare(){
   if(!draft||!supportsP30(ui.sim))return null;
   syncCount();
   try{return C.draftConfig(draft);}
   catch{
     if(!isOpen())openDialog();
     status("invalid");
     const first=C.draftErrors(draft)[0];
     if(first){
       const [n,t]=first.split(":").map(Number);draft.selected=n;if(t>=5)moreOpen=true;renderDialog();
       $("p30Num"+t)?.focus();
     }
     return false;
   }
 }
 function finish(){draft=null;overlay.hidden=true;renderSection();
   const target=returnFocus;returnFocus=null;
   if(target&&doc.contains(target)&&target.getClientRects().length)target.focus({preventScroll:true});
 }
 function discard(){draft=null;overlay.hidden=true;returnFocus=null;renderSection();}
 function focusables(){
   return [...dialog.querySelectorAll('button,input,select,summary,textarea,a[href],[tabindex]:not([tabindex="-1"])')]
     .filter(e=>!e.disabled&&e.getClientRects().length>0);
 }
 dialog.addEventListener("keydown",e=>{
   if(!isOpen())return;
   if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();cancel();return;}
   if(e.key==="Tab"){
     const f=focusables();
     if(!f.length){e.preventDefault();dialog.focus();}
     else if(e.shiftKey&&(doc.activeElement===f[0]||!dialog.contains(doc.activeElement))){e.preventDefault();f[f.length-1].focus();}
     else if(!e.shiftKey&&(doc.activeElement===f[f.length-1]||!dialog.contains(doc.activeElement))){e.preventDefault();f[0].focus();}
   }
   e.stopPropagation();
 },true);
 // Keep global shortcuts from acting on the world behind the dialog.
 dialog.addEventListener("keyup",e=>{if(isOpen())e.stopPropagation();});
 doc.addEventListener("focusin",e=>{if(isOpen()&&!dialog.contains(e.target))(focusables()[0]||dialog).focus();});
 win.addEventListener("storage",e=>{
   if(e.key===C.CUSTOM_PRESETS_KEY){custom=C.loadCustomPresets();if(chosen.startsWith("c:"))chosen="b:neutral";render();}
 });
 for(const id of ["wgNationCount","wgSeed"]){
   $(id)?.addEventListener("input",()=>{if(draft){syncCount();render();}});
   $(id)?.addEventListener("change",()=>{if(draft){syncCount();render();}});
 }
 renderSection();
 return {begin,open:openDialog,openDirect,cancel,discard,prepare,finish,refresh:render,isOpen,
   get draft(){return draft;},reportError(e){if(!isOpen()&&draft)openDialog();status("startFail",{error:String(e?.message||e)});}};
}
