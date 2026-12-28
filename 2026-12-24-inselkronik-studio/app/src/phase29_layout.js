// Phase 29: non-modal desktop sidebars and mobile bottom sheets.
const LEVELS=["collapsed","half","large"];

export function attachPanelLayout({doc,win,ui,panel,phase,tr,savePreferences}){
 const p="p"+phase;
 let desktopCollapsed=Boolean(ui?.layout?.["phase"+phase]?.panelCollapsed);
 let mobileState="half";
 let wasOpen=!panel.hidden;
 let drag=null,suppressClick=false;
 const mobile=()=>win.innerWidth<=760;
 const button=doc.createElement("button");
 button.type="button";button.id=p+"LayoutToggle";button.className="p29-layout-toggle";
 button.setAttribute("aria-controls",p+"LayoutBody");

 function current(){return mobile()?mobileState:(desktopCollapsed?"collapsed":"half");}
 function notify(){
   try{ui?.phase27?.map?.sync?.(true);ui?.phase28?.map?.sync?.(true);}catch(e){console.error(e);}
 }
 function apply(){
   const state=current(),collapsed=state==="collapsed",m=mobile();
   const body=panel.querySelector("."+p+"-body"),head=panel.querySelector("."+p+"-head");
   if(body)body.id=p+"LayoutBody";
   if(head&&button.parentElement!==head)head.insertBefore(button,head.querySelector("#"+p+"Close"));
   panel.dataset.p29State=state;
   panel.classList.toggle("p29-collapsed",collapsed);
   let label;
   if(collapsed)label=tr(m?"layoutSheetShow":"layoutExpand");
   else if(m)label=tr(state==="large"?"layoutSheetCollapse":"layoutSheetExpand");
   else label=tr("layoutCollapse");
   label=label.replace(/\u00df/g,"ss");
   button.setAttribute("aria-label",label);
   button.title=label;
   button.setAttribute("aria-expanded",String(!collapsed));
   const icon=collapsed?"◀":"▶";
   const html=m?'<span class="p29-grip" aria-hidden="true"></span>'+(collapsed?'<span class="p29-text">'+escapeText(tr("title"))+' · '+escapeText(tr("layoutSheetShow"))+'</span>':""):
     '<span aria-hidden="true">'+icon+'</span>'+(collapsed?'<span class="p29-text">'+escapeText(tr("title"))+'</span>':"");
   if(button.innerHTML!==html)button.innerHTML=html;
 }
 function escapeText(s){return String(s).replace(/\u00df/g,"ss").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
 let savedScroll=0;
 function set(next){
   if(!LEVELS.includes(next)||next===current())return;
   const body=panel.querySelector("."+p+"-body");
   const wasCollapsed=current()==="collapsed";
   if(!wasCollapsed&&body)savedScroll=body.scrollTop;
   if(mobile())mobileState=next;
   else{
     desktopCollapsed=next==="collapsed";
     savePreferences({panelCollapsed:desktopCollapsed});
   }
   apply();
   if(body&&next!=="collapsed")body.scrollTop=savedScroll;
   button.focus({preventScroll:true});
   notify();
 }
 function step(delta){
   if(!mobile()){set(delta>0?"half":"collapsed");return;}
   const i=LEVELS.indexOf(mobileState);
   set(LEVELS[Math.max(0,Math.min(LEVELS.length-1,i+delta))]);
 }
 button.addEventListener("click",e=>{
   e.stopPropagation();
   if(suppressClick&&e.detail!==0){suppressClick=false;e.preventDefault();return;}
   suppressClick=false;
   if(!mobile())set(desktopCollapsed?"half":"collapsed");
   else if(mobileState==="collapsed")set("half");
   else if(mobileState==="half")set("large");
   else set("collapsed");
 });
 button.addEventListener("pointerdown",e=>{
   suppressClick=false;
   if(!mobile()||(e.pointerType==="mouse"&&e.button!==0))return;
   drag={id:e.pointerId,y:e.clientY};
   try{button.setPointerCapture(e.pointerId);}catch{}
 });
 button.addEventListener("pointerup",e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const dy=e.clientY-drag.y;drag=null;
   if(Math.abs(dy)>=24){suppressClick=true;step(dy<0?1:-1);}
 });
 button.addEventListener("pointercancel",()=>{drag=null;});
 button.addEventListener("keydown",e=>{
   if(e.key==="ArrowUp"||e.key==="ArrowDown"){
     e.preventDefault();e.stopPropagation();step(e.key==="ArrowUp"?1:-1);
   }else if(e.key==="Enter"||e.key===" "){
     e.stopPropagation();
   }
 });
 let lastMobile=mobile();
 const resize=()=>{
   const m=mobile();
   if(m!==lastMobile){lastMobile=m;apply();notify();}
 };
 win.addEventListener("resize",resize);
 function render(){
   const open=!panel.hidden;
   if(open&&!wasOpen&&mobile())mobileState="half";
   const body=panel.querySelector("."+p+"-body");
   const scroll=body?.scrollTop||0;
   apply();
   if(body&&current()!=="collapsed"&&scroll)body.scrollTop=scroll;
   if(open!==wasOpen){
     wasOpen=open;
     // Defer until the controller and its map are fully initialized.
     queueMicrotask(notify);
   }
 }
 function load(){
   desktopCollapsed=Boolean(ui?.layout?.["phase"+phase]?.panelCollapsed);
   apply();
 }
 return {render,load,destroy(){win.removeEventListener("resize",resize);}};
}

// Place names have priority. Candidates are processed in the caller's stable order.
export function collectPlaceBoxes(doc,origin){
 const root=doc.getElementById("mapLabels");
 if(!root)return [];
 const rs=doc.defaultView.getComputedStyle(root);
 if(rs.display==="none"||rs.visibility==="hidden"||Number(rs.opacity)===0)return [];
 const out=[];
 for(const el of root.querySelectorAll(".map-label")){
   if(el.style.display==="none"||el.style.visibility==="hidden"||el.hidden)continue;
   const b=el.getBoundingClientRect();
   if(b.width<=0||b.height<=0)continue;
   if(b.right<origin.left||b.left>origin.right||b.bottom<origin.top||b.top>origin.bottom)continue;
   out.push({left:b.left-origin.left,top:b.top-origin.top,right:b.right-origin.left,bottom:b.bottom-origin.top});
 }
 return out;
}
