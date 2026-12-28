// UI-v22: reversible DOM wrapper. Original controls and simulation remain intact.
import {LANG_KEY,readLang,normalizeLang,translate,swiss} from './ui_v22_i18n.js';
export {LANG_KEY,readLang};
export const WORKSPACES=['world','economy','politics','culture','tools'];
export const LEGACY_TOOLBARS=[
 'header.topbar > .toolbar-group','#vpTopHud','#p25Nav','#p26Nav','#p27Nav','#p28Nav',
 '#p23TopbarButtons','#p24TopbarButtons',
 '#p22ChronicleBtn','#p22NationBtn','#p22BookmarksBtn','#p21TourBtn','#uiv2ConfigBtn',
 '.vp-overlay.bottom-left > .seg-bar','.vp-overlay.bottom-left > button'
];
export const SHEET_PANELS=[
 '#p24Panel','#p25Panel','#p26Panel','#p27Panel','#p28Panel','#p22ChronicleDrawer','#p22NationCard','#p22BookmarksPopover',
 '#p20LayersPanel','#p20OverlayPopover','#p21ProvinceSpotlight','#p21TourPopover','#p21TourPanel',
 '#p21OverlayPopover','.p23-panel','#settlementLegendPanel','#p4ToolsOverlay'
];
export const STATUS_SELECTORS=['#bottomBar .status-strip','#bottomBar','.vp-overlay.bottom-right','#perfBadge','.vp-overlay.bottom-left'];

export const fold=s=>swiss(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const own=el=>Boolean(el?.closest?.('[data-uiv22-root]'));
function query(doc,selector){if(!selector)return [];try{return [...doc.querySelectorAll(selector)].filter(el=>!own(el));}catch{return [];}}
function liveLabel(el){
 if(!el)return '';
 const aria=el.getAttribute('aria-label');
 if(aria)return swiss(aria).trim();
 const title=el.getAttribute('title');
 let text='';
 if(el.childNodes){
   const walk=n=>{
     if(n.nodeType===3)return n.textContent||'';
     if(n.nodeType!==1)return '';
     if(n.tagName==='KBD'||n.getAttribute?.('aria-hidden')==='true')return '';
     return [...(n.childNodes||[])].map(walk).join(' ');
   };
   text=walk(el).replace(/\s+/g,' ').trim();
 }else text=String(el.textContent||'').trim();
 return swiss(text||title||'');
}
function disabled(el){return !el||Boolean(el.disabled)||el.getAttribute('aria-disabled')==='true';}

export function buildCommands(inventory,doc=null,lang='de-CH'){
 const commands=[],seen=new Set();
 for(const b of inventory.buttons||[]){
   const matches=doc?query(doc,b.selector):[];
   const targets=matches.length?matches:[null];
   for(const el of targets){
     if(el&&seen.has(el))continue;
     if(el)seen.add(el);
     const stored=swiss(b.label?.[lang]||b.label?.['de-CH']||b.id);
     const live=liveLabel(el);
     const dynamic=b.selectorType==='dynamic-group'||b.kind==='created';
     const label=dynamic&&live&&/[\p{L}\p{N}]/u.test(live)?live:stored;
     commands.push({...b,key:b.id+(el&&matches.length>1?':'+matches.indexOf(el):''),label,element:el,
       searchText:fold([label,live,b.label?.en,b.label?.['de-CH'],b.attributes?.id,b.workspace,translate(lang,b.workspace),b.phase===26?'Bevölkerung & Generationen öffnen Population & Generations':''].filter(Boolean).join(' '))});
   }
 }
 if(doc){
   let n=0;
   for(const el of query(doc,'button,[role="button"]')){
     if(seen.has(el))continue;
     seen.add(el);
     const label=liveLabel(el)||el.id||translate(lang,'command');
     const id=el.id||'';
     const selector=id?'[id="'+id.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"]':null;
     commands.push({id:'live-'+(++n),key:'live-'+n,selector,element:el,label,
       labelMap:null,labels:null,workspace:'tools',location:'panel',
       opensPanel:Boolean(el.getAttribute('aria-controls')||el.getAttribute('data-itab')),
       closesPanel:/close|cancel/i.test(id+' '+(el.getAttribute('data-action')||'')),
       searchText:fold(label+' '+id),runtime:true});
   }
 }
 return commands;
}
export function searchCommands(commands,text='',workspace=null){
 const tokens=fold(text).trim().split(/\s+/).filter(Boolean);
 const q=tokens.join(' ');
 const rank=c=>{
   let m=0;
   if(q){
     const labels=[c.label,...Object.values(c.labels||{})].filter(x=>typeof x==='string').map(fold);
     if(labels.includes(q))m=-8;
     else if(labels.some(x=>x.startsWith(q)))m=-1;
   }
   return (c.element?0:20)+(c.opensPanel?0:1)+(c.closesPanel?2:0)+m;
 };
 return commands.filter(c=>(!workspace||c.workspace===workspace)&&tokens.every(t=>c.searchText.includes(t)))
   .map(c=>({c,r:rank(c)})).sort((a,b)=>a.r-b.r).map(x=>x.c);
}
export function triggerCommand(command,doc=globalThis.document){
 if(!command)return {ok:false,reason:'missing'};
 let el=command.element;
 if(!el||el.isConnected===false)el=query(doc,command.selector)[0]||null;
 if(!el)return {ok:false,reason:'missing'};
 if(disabled(el))return {ok:false,reason:'disabled'};
 if(command.opensPanel&&el.getAttribute('aria-expanded')==='true'){
   const id=el.getAttribute('aria-controls');
   const panel=id?doc.getElementById(id):null;
   if(panel&&!panel.hidden)return {ok:true,reason:'already-open',element:el};
 }
 el.click();
 return {ok:true,reason:'clicked',element:el};
}

export function prepareTradeFlows(lines=[],options={}){
 const mobile=Boolean(options.mobile);
 const requested=options.limit??(mobile?5:10);
 const valid=(lines||[]).filter(l=>Number.isFinite(Number(l.volume))&&Number(l.volume)>0);
 const sorted=valid.slice().sort((a,b)=>Number(b.volume)-Number(a.volume)||String(a.id??'').localeCompare(String(b.id??'')));
 const limit=requested==='all'?sorted.length:Math.max(0,Math.floor(Number(requested)||0));
 const selected=sorted.slice(0,limit);
 const max=selected.reduce((m,l)=>Math.max(m,Number(l.volume)),0);
 const minWidth=mobile?1.5:1.5,maxWidth=mobile?5:7;
 const width=v=>max>0?minWidth+(maxWidth-minWidth)*Math.sqrt(Math.max(0,Number(v))/max):minWidth;
 const flows=selected.map(l=>({...l,volume:Number(l.volume),width:width(l.volume),dash:l.isSea?[6,4]:[]}));
 const goods=[];
 for(const l of flows)if(!goods.some(g=>g.good===l.good))goods.push({good:l.good,color:l.color||'#d8bd89'});
 return {flows,total:valid.length,shown:flows.length,
   totalVolume:valid.reduce((s,l)=>s+Number(l.volume),0),
   shownVolume:flows.reduce((s,l)=>s+l.volume,0),
   legend:{goods,widths:max?[.1,.5,1].map(f=>({volume:max*f,width:width(max*f)})):[]}};
}
export function overlapArea(a,b){
 if(!a||!b)return 0;
 return Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
}
export function sheetBounds({viewportHeight,viewportWidth,top=0,obstacles=[],gap=6}){
 const visible=obstacles.filter(r=>r&&r.width>0&&r.height>0&&r.bottom>0&&r.top<viewportHeight);
 // The lowest protected status elements define the bottom boundary.
 // Ignore a status element only if it is above the upper boundary.
 const lower=visible.filter(r=>r.top>=top);
 const bottom=Math.max(0,Math.min(viewportHeight,...lower.map(r=>r.top))-gap);
 const upper=Math.max(0,Math.min(top+gap,bottom));
 const available=Math.max(0,bottom-upper);
 const height=Math.min(available,Math.max(0,Math.round(viewportHeight*.68)));
 return {left:6,right:6,top:bottom-height,bottom:viewportHeight-bottom,width:Math.max(0,viewportWidth-12),height};
}

export function mountWorkspaces(options={}){
 const doc=options.document||globalThis.document;
 const win=doc.defaultView||globalThis;
 const inventory=options.inventory;
 if(!doc||!inventory)throw new Error('document and inventory are required');
 const existing=doc.querySelector('[data-uiv22-toolbar]');
 if(existing)throw new Error('UI-v22 is already mounted');
 const studio=options.studio||null;
 let clockReady=false;
 const currentLang=()=>studio?(normalizeLang(studio.lang)||'de-CH'):readLang(win);
 let lang=currentLang(),workspace='world',menuOpen=false,paletteOpen=false,paletteWorkspace=null;
 let destroyed=false,returnFocus=null,activeIndex=0,results=[],scheduled=false;
 const listeners=[],hidden=new Set(),marked=new Set();
 const body=doc.body;
 const el=(tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=swiss(text);return e;};
 const on=(target,type,fn,capture=false)=>{if(!target)return;target.addEventListener(type,fn,capture);listeners.push(()=>target.removeEventListener(type,fn,capture));};
 const t=(k,v)=>translate(lang,k,v);
 const button=(text,fn,cls='')=>{const b=el('button',cls,text);b.type='button';on(b,'click',fn);return b;};
 const visible=e=>{
   if(!e||e.hidden||e.isConnected===false)return false;
   const cs=win.getComputedStyle(e);
   if(cs.display==='none'||cs.visibility==='hidden')return false;
   const r=e.getBoundingClientRect();return r.width>0&&r.height>0;
 };

 const root=el('div','uiv22-root');root.setAttribute('data-uiv22-root','');
 const bar=el('nav','uiv22-toolbar');bar.setAttribute('data-uiv22-toolbar','');
 const menu=el('div','uiv22-menu');menu.id='uiv22-workspace-menu';menu.hidden=true;
 const overlay=el('div','uiv22-palette-backdrop');overlay.hidden=true;
 const dialog=el('div','uiv22-palette');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
 const input=el('input','uiv22-search');input.type='search';input.setAttribute('role','combobox');input.setAttribute('aria-controls','uiv22-results');input.setAttribute('aria-expanded','true');input.autocomplete='off';
 const list=el('div','uiv22-results');list.id='uiv22-results';list.setAttribute('role','listbox');
 const hint=el('div','uiv22-hint');
 const paletteHead=el('div','uiv22-palette-head');
 const closeButton=button('×',()=>closePalette(),'uiv22-close');
 paletteHead.append(input,closeButton);dialog.append(paletteHead,list,hint);overlay.append(dialog);
 root.append(bar,menu,overlay);
 const header=doc.querySelector('header.topbar');
 if(options.mount)options.mount.append(root);
 else if(header&&studio)header.append(root);
 else if(header)header.insertAdjacentElement('afterend',root);
 else body.append(root);
 body.classList.add('uiv22-active');

 const legacy=()=>doc.getElementById('quickSearchOverlay');
 let legacyProxy=false;
 let openingLegacy=false;
 function closeLegacy(){
   if(!legacyProxy)return;
   const ov=legacy();
   if(ov&&!ov.hidden)doc.getElementById('quickSearchClose')?.click();
   ov?.classList.remove('uiv22-legacy-search');
   legacyProxy=false;
 }
 function legacyPlaces(q){
   if(!legacyProxy||!q.trim())return [];
   const old=doc.getElementById('quickSearchInput');
   if(!old)return [];
   old.value=q;
   old.dispatchEvent(new win.Event('input',{bubbles:true}));
   return [...doc.querySelectorAll('#quickSearchResults [data-qs-idx]')].slice(0,8).map(row=>({
     place:true,label:swiss(row.querySelector('.qs-label')?.textContent||row.textContent),
     sub:swiss(row.querySelector('.qs-sub')?.textContent||''),row
   }));
 }

 const labelKeys={toggleLeftBtn:'leftPanel',toggleRightBtn:'rightPanel',toggleBottomBtn:'bottomPanel',shortcutsBtn:'help',audioToggleBtn:'sound',langToggle:'switchLanguage'};
 const inventoryById=new Map((inventory.buttons||[]).map(b=>[b.id,b]));
 function commands(){
   const out=buildCommands(inventory,doc,lang);
   if(!studio)return out;
   for(const c of out){
     const id=c.element?.id;
     let label=null;
     if(id&&labelKeys[id])label=t(labelKeys[id]);
     else if(c.element?.hasAttribute('data-speed')&&c.element.getAttribute('data-speed')!=='0')label=t('speed')+' '+c.element.getAttribute('data-speed')+'x';
     if(label){c.label=label;c.searchText=fold(c.searchText+' '+label);}
     c.labels=inventoryById.get(c.id)?.label||null;
   }
   const selects=[['presetSelect','preset','world'],['layoutPresetSelect','layout','tools'],['workstationPresetSelect','workstation','tools']];
   for(const [id,key,w] of selects){
     const sel=doc.getElementById(id);if(!sel)continue;
     for(const o of sel.options){
       if(!o.value)continue;
       const label=t(key)+': '+swiss(o.textContent.trim());
       out.push({id:'select-'+id+'-'+o.value,key:'select-'+id+'-'+o.value,selector:'#'+id,element:sel,label,workspace:w,location:'header',
         searchText:fold(label+' '+id),action:()=>{sel.value=o.value;sel.dispatchEvent(new win.Event('change',{bubbles:true}));}});
     }
   }
   const vol=doc.getElementById('audioVolSlider');
   if(vol)for(const v of [0,25,50,75,100]){
     const label=t('volume')+': '+v+' %';
     out.push({id:'volume-'+v,key:'volume-'+v,selector:'#audioVolSlider',element:vol,label,workspace:'tools',location:'panel',
       searchText:fold(label+' volume lautstärke audio'),action:()=>{
         vol.value=String(v/100);
         vol.dispatchEvent(new win.Event('input',{bubbles:true}));vol.dispatchEvent(new win.Event('change',{bubbles:true}));
       }});
   }
   return out;
 }
 function isPlaying(){
   const speeds=query(doc,'button[data-speed]');
   return speeds.some(b=>b.getAttribute('data-speed')!=='0'&&b.classList.contains('active'));
 }
 function renderBar(){
   const focused=doc.activeElement?.getAttribute?.('data-uiv22-focus');
   bar.replaceChildren();bar.setAttribute('aria-label',t('toolbar'));
   for(const w of WORKSPACES){
     const b=button(t(w),()=>{
       if(workspace===w&&menuOpen)closeMenu();
       else{workspace=w;menuOpen=true;renderBar();renderMenu();}
     },'uiv22-workspace'+(workspace===w&&menuOpen?' is-active':''));
     b.setAttribute('aria-expanded',String(workspace===w&&menuOpen));
     b.setAttribute('aria-controls',menu.id);
     b.setAttribute('data-uiv22-focus',w);
     if(w==='culture'){
       b.replaceChildren(el('span','uiv22-full-label',t(w)),el('span','uiv22-short-label',t('cultureShort')));
       b.setAttribute('aria-label',t(w));
     }
     bar.append(b);
   }
   const search=button(t('search'),()=>openPalette(),'uiv22-search-button');
   search.setAttribute('aria-haspopup','dialog');search.setAttribute('aria-keyshortcuts','/ Control+K Meta+K');
   search.setAttribute('data-uiv22-focus','search');bar.append(search);
   const pause=query(doc,'button[data-speed="0"]')[0];
   if(pause){
    const playing=isPlaying();
    const b=button(playing?'❚❚':'▶',()=>{
      const target=query(doc,isPlaying()?'button[data-speed="0"]':'button[data-speed="1"]')[0];
      if(target&&!disabled(target))target.click();
      renderBar();
    },'uiv22-time');
    b.setAttribute('aria-label',playing?t('pause'):t('play'));b.title=playing?t('pause'):t('play');
    b.setAttribute('data-uiv22-focus','time');bar.append(b);
   }
   if(studio&&clockReady&&clock){
     if(win.innerWidth<=760)bar.insertBefore(clock,bar.querySelector('.uiv22-time'));
     else if(clock.parentElement!==header)header?.append(clock);
   }
   if(focused)bar.querySelector('[data-uiv22-focus="'+focused+'"]')?.focus({preventScroll:true});
 }
 function closeMenu(restore=false){
   menuOpen=false;menu.hidden=true;renderBar();
   if(restore)bar.querySelector('[data-uiv22-focus="'+workspace+'"]')?.focus();
 }
 function run(c){
   closePalette(false);closeMenu(false);
   if(c.place){
     // Legacy place selection is handled by activateResult.
     return;
   }
   let result;
   if(c.action){c.action();result={ok:true,reason:'changed',element:c.element};}
   else result=triggerCommand(c,doc);
   if(studio&&c.element?.hasAttribute('data-itab')){
     const tab=c.element.getAttribute('data-itab');
     if(studio.activeInspectorTab!==tab)studio.selectInspectorTab(tab);
     if(studio.layout?.rightCollapsed)doc.getElementById('toggleRightBtn')?.click();
   }
   layout();
   return result;
 }
 function activateResult(c){
   if(!c)return;
   if(c.place&&c.entry){
     closePalette(false);
     studio.qsResults=[c.entry];studio.qsIndex=0;
     studio.activateQuickSearchResult(0);
     layout();return;
   }
   if(c.place){
     const row=c.row;
     legacyProxy=false;
     legacy()?.classList.remove('uiv22-legacy-search');
     closePalette(false);
     row.click();
     layout();return;
   }
   if(c.element&&disabled(c.element))return;
   if(!c.element&&!query(doc,c.selector).length)return;
   run(c);
 }
 function commandButton(c,fromPalette=false){
   const b=el('button',fromPalette?'uiv22-result':'uiv22-menu-item');b.type='button';
   const label=el('span','uiv22-label',c.label);b.append(label);
   if(fromPalette){
     b.setAttribute('role','option');
     b.append(el('small','uiv22-sub',c.place?t('place')+(c.sub?' · '+c.sub:''):t(c.workspace)));
   }
   const available=c.place||Boolean(c.element);
   b.disabled=!available||(!c.place&&disabled(c.element));
   if(b.disabled)b.title=!available?t('unavailable'):t('disabled');
   b.addEventListener('click',()=>activateResult(c));
   return b;
 }
 function renderMenu(){
   menu.replaceChildren();menu.hidden=!menuOpen;
   if(!menuOpen)return;
   menu.setAttribute('aria-label',t(workspace));
   menu.append(el('div','uiv22-menu-title',t(workspace)));
   const all=commands().filter(c=>c.workspace===workspace&&c.element&&!c.closesPanel);
   const primary=all.filter(c=>c.opensPanel&&c.attributes?.id!=='quickSearchBtn');
   const secondary=all.filter(c=>!c.opensPanel&&c.location!=='panel');
   let chosen=[...primary,...secondary].slice(0,6);
   if(studio){
     const preferred={
       world:['#worldGenBtn','#p20LayersToggle','#p20OverlayMenuBtn','button[data-itab="world"]','button[data-itab="society"]','#p4ToolsToggle'],
       economy:['button[data-itab="economy"]','#p24Btn-market','#p24Btn-trade','#p24Btn-inspector','#p25Open','button[data-itab="finance"]'],
       politics:['button[data-itab="diplomacy"]','#p22NationBtn','#p23BtnCompare','button[data-itab="crisis"]','button[data-itab="intel"]','button[data-itab="justice"]'],
       culture:['button[data-itab="culture"]','button[data-itab="science"]','#p22ChronicleBtn','#p5TimelineToggleBtn','#p22BookmarksBtn','#p23BtnLedger'],
       tools:['#saveScenarioBtn','#loadScenarioBtn','#uiv2ConfigBtn','#langToggle','#audioToggleBtn','#shortcutsBtn']
     }[workspace];
     const picked=preferred.map(s=>all.find(c=>c.element===doc.querySelector(s))).filter(Boolean);
     chosen=[...new Set([...picked,...chosen])].slice(0,6);
   }
   for(const c of chosen)menu.append(commandButton(c));
   if(studio&&win.innerWidth>760){
     const anchor=bar.querySelector('[data-uiv22-focus="'+workspace+'"]');
     if(anchor){
       const left=anchor.getBoundingClientRect().left-root.getBoundingClientRect().left;
       menu.style.left=Math.max(6,Math.min(left,root.getBoundingClientRect().width-326))+'px';
     }
   }else menu.style.removeProperty('left');
   menu.append(button(t('all'),()=>openPalette(workspace),'uiv22-menu-all'));
 }
 function renderResults(){
   const q=input.value;
   const found=searchCommands(commands(),q,paletteWorkspace);
   // Available commands first; unavailable dynamic definitions remain discoverable by searching.
   const usable=q.trim()?found:found.filter(c=>c.element);
   const places=paletteWorkspace?[]:studio?(q.trim()?studio.searchQuick(q,8).map(entry=>({
     place:true,label:swiss(entry.label),sub:swiss(entry.sub||''),entry
   })):[]):legacyPlaces(q);
   const cmds=usable.slice(0,places.length?32:40);
   const fq=fold(q).trim();
   const placeFirst=Boolean(studio&&places.length&&fq&&(
     fold(places[0].label).includes(fq)||/^#?\d+$/.test(fq)));
   const exactCommand=cmds.some(c=>c.element&&fold(c.label)===fq);
   const groups=placeFirst&&!exactCommand?[['placesSection',places],['commandsSection',cmds]]:[['commandsSection',cmds],['placesSection',places]];
   results=groups.flatMap(g=>g[1]);
   if(activeIndex>=results.length)activeIndex=Math.max(0,results.length-1);
   list.replaceChildren();
   if(!results.length)list.append(el('div','uiv22-empty',t('noResults')));
   let i=0;
   const add=(parent,c)=>{
     const b=commandButton(c,true);b.id='uiv22-option-'+i;b.tabIndex=-1;
     b.dataset.uiv22Command=c.place?'place':c.id;
     b.setAttribute('aria-selected',String(i===activeIndex));
     parent.append(b);i++;
   };
   for(const [key,items] of groups){
     if(!items.length)continue;
     if(studio){
       const section=el('div','uiv22-section');section.setAttribute('role','group');
       section.setAttribute('aria-label',t(key));section.dataset.uiv22Section=key;
       const heading=el('div','uiv22-section-title',t(key));heading.setAttribute('aria-hidden','true');section.append(heading);
       list.append(section);
       for(const c of items)add(section,c);
     }else for(const c of items)add(list,c);
   }
   if(results.length)input.setAttribute('aria-activedescendant','uiv22-option-'+activeIndex);
   else input.removeAttribute('aria-activedescendant');
 }
 function openPalette(filter=null){
   openingLegacy=true;
   try{return openPaletteInner(filter);}finally{openingLegacy=false;}
 }
 function openPaletteInner(filter=null){
   if(paletteOpen){input.focus();return;}
   returnFocus=doc.activeElement;
   closeMenu(false);
   paletteWorkspace=typeof filter==='string'&&WORKSPACES.includes(filter)?filter:null;
   paletteOpen=true;overlay.hidden=false;input.value='';activeIndex=0;
   if(studio?.shortcutsOpen)studio.closeShortcuts();
   const old=legacy();
   if(old&&!studio&&options.includeLegacySearch!==false){
     old.classList.add('uiv22-legacy-search');
     if(old.hidden)doc.getElementById('quickSearchBtn')?.dispatchEvent(new win.MouseEvent('click',{bubbles:true,cancelable:true}));
     legacyProxy=!old.hidden;
     if(!legacyProxy)old.classList.remove('uiv22-legacy-search');
   }
   translatePalette();renderResults();input.focus({preventScroll:true});layout();
 }
 function closePalette(restore=true){
   if(!paletteOpen)return;
   paletteOpen=false;overlay.hidden=true;closeLegacy();
   if(restore){
     const target=returnFocus&&returnFocus.isConnected&&!returnFocus.closest('.uiv22-legacy-hidden')?returnFocus:bar.querySelector('[data-uiv22-focus="search"]');
     target?.focus?.({preventScroll:true});
   }
 }
 function translatePalette(){
   input.placeholder=t('placeholder');input.setAttribute('aria-label',t('palette'));
   dialog.setAttribute('aria-label',paletteWorkspace?t(paletteWorkspace):t('palette'));
   closeButton.setAttribute('aria-label',t('close'));hint.textContent=t('paletteHint');
 }
 const editable=e=>Boolean(e&&(['INPUT','SELECT','TEXTAREA'].includes(e.tagName)||e.isContentEditable||e.closest?.('[contenteditable="true"]')));
 function onKey(e){
   if(e.isComposing)return false;
   const combo=(e.ctrlKey||e.metaKey)&&!e.altKey&&(studio?(e.key==='k'||e.key==='K'):(!e.shiftKey&&String(e.key).toLowerCase()==='k'));
   const slash=e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!editable(e.target);
   const consume=()=>{e.preventDefault();e.stopImmediatePropagation();};
   if(combo||slash){
     if(paletteOpen){consume();if(combo)closePalette();return true;}
     // If an earlier legacy listener opened its search, reuse that open dialog as the data source.
     const old=legacy();
     const shortcuts=doc.getElementById('shortcutsOverlay');
     const world=doc.getElementById('worldGenModal');
     if(!studio&&((shortcuts&&!shortcuts.hidden)||(world&&!world.hidden)))return false;
     consume();
     openPalette();return true;
   }
   if(paletteOpen){
     if(e.key==='Escape'){consume();closePalette();return;}
     if(e.key==='ArrowDown'||e.key==='ArrowUp'){
       consume();
       const enabled=results.map((c,i)=>i).filter(i=>results[i].place||(results[i].element&&!disabled(results[i].element)));
       if(enabled.length){
         const pos=enabled.indexOf(activeIndex);
         const next=e.key==='ArrowDown'?(pos+1)%enabled.length:(pos<=0?enabled.length-1:pos-1);
         activeIndex=enabled[next];
         [...list.querySelectorAll('[role=option]')].forEach((row,i)=>row.setAttribute('aria-selected',String(i===activeIndex)));
         input.setAttribute('aria-activedescendant','uiv22-option-'+activeIndex);
         doc.getElementById('uiv22-option-'+activeIndex)?.scrollIntoView?.({block:'nearest'});
       }
       return;
     }
     if(e.key==='Enter'){consume();activateResult(results[activeIndex]);return;}
     if(e.key==='Tab'){
       consume();
       if(doc.activeElement===input)closeButton.focus();else input.focus();
       return;
     }
     // Prevent typing in the palette from triggering simulation shortcuts.
     e.stopImmediatePropagation();
     return true;
   }
   if(menuOpen&&e.key==='Escape'){consume();closeMenu(true);return true;}
   return false;
 }
 // In the studio the existing StudioUI listener is the only keyboard handler for search.
 if(!studio)on(win,'keydown',onKey,true);

 // Redirect the original search button to the unified palette.
 on(win,'click',e=>{
   const target=e.target?.closest?.('#quickSearchBtn');
   if(target&&!openingLegacy&&!studio){
     e.preventDefault();e.stopImmediatePropagation();
     if(paletteOpen)closePalette();else openPalette();
   }else if(menuOpen&&!root.contains(e.target))closeMenu(false);
 },true);

 // A selection inside the unified UI must not count as an outside click that immediately closes the opened panel.
 if(studio){
   on(overlay,'click',e=>e.stopPropagation());
   on(menu,'click',e=>e.stopPropagation());
 }
 on(input,'input',()=>{activeIndex=0;renderResults();});
 on(overlay,'click',e=>{if(e.target===overlay)closePalette();});

 function hideLegacy(){
   for(const selector of LEGACY_TOOLBARS)for(const e of query(doc,selector)){
     if(!hidden.has(e)){hidden.add(e);e.classList.add('uiv22-legacy-hidden');}
   }
 }
 function layout(){
   if(destroyed)return;
   const mobile=win.innerWidth<=760;
   const protectedEls=[];
   for(const s of STATUS_SELECTORS)for(const e of doc.querySelectorAll(s))if(visible(e)&&!protectedEls.includes(e))protectedEls.push(e);
   const barRect=bar.getBoundingClientRect();
   const headerRect=header?.getBoundingClientRect();
   const top=Math.max(barRect.bottom||0,headerRect?.bottom||0);
   const bounds=sheetBounds({viewportHeight:win.innerHeight,viewportWidth:win.innerWidth,top,obstacles:protectedEls.map(e=>e.getBoundingClientRect())});
   const set=(name,value)=>{if(body.style.getPropertyValue(name)!==value)body.style.setProperty(name,value);};
   set('--uiv22-sheet-top',bounds.top+'px');
   set('--uiv22-sheet-height',bounds.height+'px');
   set('--uiv22-sheet-bottom',bounds.bottom+'px');
   set('--uiv22-safe-bottom',bounds.bottom+'px');
   // Full available space between the top bars and the bottom status bar.
   const sheetMax=Math.max(0,Math.floor(win.innerHeight-bounds.bottom-Math.max(0,top)-6));
   set('--sheet-max',sheetMax+'px');
   body.classList.toggle('uiv22-mobile',mobile);
   for(const s of SHEET_PANELS)for(const e of doc.querySelectorAll(s)){
     if(!marked.has(e)){marked.add(e);e.classList.add('uiv22-sheet');}
   }
   // Keep the Phase 24 mobile sheet clear of the remaining map docks.
   const docks=[doc.getElementById('gfxOverlay'),doc.getElementById('p4ToolsOverlay')].filter(Boolean);
   let dockBottom=bounds.top;
   for(const d of docks){
     const cs=win.getComputedStyle(d),r=d.getBoundingClientRect();
     if(!d.hidden&&cs.display!=='none'&&(cs.visibility!=='hidden'||body.classList.contains('uiv22-compact-docks'))&&r.width>0&&r.height>0)
       dockBottom=Math.max(dockBottom,Math.ceil(r.bottom)+6);
   }
   const sheetBottom=win.innerHeight-bounds.bottom;
   const p24=doc.getElementById('p24Panel');
   const compact=mobile&&Boolean(p24&&!p24.hidden)&&sheetBottom-dockBottom<240;
   body.classList.toggle('uiv22-compact-docks',compact);
   const p24Top=compact?bounds.top:dockBottom;
   set('--uiv22-p24-top',p24Top+'px');
   set('--uiv22-p24-height',Math.max(0,Math.min(bounds.height,sheetBottom-p24Top))+'px');
   return bounds;
 }

 // Optional presentation adapter for the existing Phase 24 controller.
 let tradeRestore=null;
 function attachTrade(controller){
   if(!controller||typeof controller.getDrawList!=='function')return;
   const original=controller.getDrawList;
   const ownDescriptor=Object.getOwnPropertyDescriptor(controller,'getDrawList');
   let limit=null;
   const current=()=>prepareTradeFlows(original.call(controller),{mobile:win.innerWidth<=760,limit:limit??(win.innerWidth<=760?5:10)});
   controller.getDrawList=function(){
     if(limit==='all')return original.call(controller);
     return current().flows.slice().reverse();
   };
   let rendering=false;
   function decorate(){
     if(rendering||destroyed)return;
     const panel=controller.panel||doc.getElementById('p24Panel');
     if(!panel||panel.hidden||controller.activePanel!=='trade')return;
     const section=panel.querySelector('#p24TradeCanvas')?.parentElement;
     if(!section)return;
     const data=current();
     const signature=JSON.stringify([lang,limit,data.shown,data.total,data.legend]);
     const old=section.querySelector('[data-uiv22-trade]');
     if(old?.getAttribute('data-signature')===signature)return;
     rendering=true;
     try{
       old?.remove();
       const box=el('div','uiv22-trade');box.setAttribute('data-uiv22-root','');box.setAttribute('data-uiv22-trade','');box.setAttribute('data-signature',signature);
       const label=el('label','uiv22-trade-filter',t('top')+' ');
       const select=el('select');
       for(const [value,key] of [[5,'top5'],[10,'top10'],[20,'top20'],['all','topAll']]){
         const o=el('option','',t(key));o.value=String(value);select.append(o);
       }
       select.value=String(limit??(win.innerWidth<=760?5:10));
       select.addEventListener('change',()=>{limit=select.value==='all'?'all':Number(select.value);controller.render();layout();});
       label.append(select);box.append(label,el('span','uiv22-trade-count',t('shown',{shown:data.shown,total:data.total})));
       const legend=el('div','uiv22-trade-legend');legend.setAttribute('aria-label',t('legend'));
       const fmt=new Intl.NumberFormat(lang==='en'?'en':'de-CH',{maximumFractionDigits:1});
       for(const item of data.legend.widths){
         const row=el('span','uiv22-legend-entry');
         const line=el('span','uiv22-legend-line');line.style.borderTopWidth=item.width+'px';
         row.append(line,el('span','',fmt.format(item.volume)));legend.append(row);
       }
       for(const sea of [false,true]){
         const row=el('span','uiv22-legend-entry');
         const line=el('span','uiv22-legend-line'+(sea?' is-sea':''));
         row.append(line,el('span','',t(sea?'sea':'land')));legend.append(row);
       }
       for(const g of data.legend.goods){
         const row=el('span','uiv22-legend-entry');row.dataset.uiv22Good=g.good;
         const dot=el('span','uiv22-legend-dot');dot.style.background=g.color;
         row.append(dot,el('span','',typeof controller.tr==='function'?controller.tr(g.good):g.good));legend.append(row);
       }
       if(!data.shown)legend.append(el('span','uiv22-legend-entry',t('noTrade')));
       legend.append(el('span','uiv22-legend-entry','→ '+t('direction')));
       box.append(legend);
       section.querySelector('#p24TradeCanvas').insertAdjacentElement('afterend',box);
     }finally{rendering=false;}
   }
   const originalRender=controller.render;
   const renderDescriptor=Object.getOwnPropertyDescriptor(controller,'render');
   if(typeof originalRender==='function'){
     controller.render=function(...args){
       const result=originalRender.apply(this,args);
       decorate();
       return result;
     };
   }
   tradeRestore=()=>{
     if(typeof originalRender==='function'){
       if(renderDescriptor)Object.defineProperty(controller,'render',renderDescriptor);
       else delete controller.render;
     }
     if(ownDescriptor)Object.defineProperty(controller,'getDrawList',ownDescriptor);
     else delete controller.getDrawList;
     for(const e of doc.querySelectorAll('[data-uiv22-trade]'))e.remove();
     if(!controller.destroyed)controller.render?.();
   };
   controller.render?.();
   return decorate;
 }
 let decorateTrade=null;
 if(options.tradeController)decorateTrade=attachTrade(options.tradeController);

 function refreshLanguage(){
   const next=currentLang();
   if(next!==lang){lang=next;renderBar();renderMenu();translatePalette();if(paletteOpen)renderResults();decorateTrade?.();}
 }
 function setLanguage(next){
   const l=normalizeLang(next);if(!l)return;
   try{win.localStorage?.setItem(LANG_KEY,l);}catch{}
   lang=l;renderBar();renderMenu();translatePalette();if(paletteOpen)renderResults();decorateTrade?.();
 }
 on(win,'storage',e=>{if(!e.key||e.key===LANG_KEY)refreshLanguage();});
 // Recalculate after all other listeners of the same event, before the browser paints.
 let viewportPending=false;
 function viewportChanged(){
   layout();
   if(viewportPending||destroyed)return;
   viewportPending=true;
   Promise.resolve().then(()=>{viewportPending=false;if(!destroyed)layout();});
 }
 on(win,'resize',()=>{
   viewportChanged();
   if(clock&&(win.innerWidth<=760)!==(clock.parentElement===bar)){renderBar();layout();}
 });
 on(win.visualViewport,'resize',viewportChanged);
 on(win.visualViewport,'scroll',()=>{if(win.innerWidth<=760)viewportChanged();});
 on(win,'orientationchange',viewportChanged);
 on(win,'pageshow',viewportChanged);

 // Timeline and market monitor must be positioned before their opening call returns.
 const layoutRestores=[];
 function afterLayoutChange(controller,method){
   if(!controller||typeof controller[method]!=='function')return;
   const original=controller[method],descriptor=Object.getOwnPropertyDescriptor(controller,method);
   const wrapped=function(...args){
     try{return original.apply(this,args);}
     finally{if(!destroyed&&win.innerWidth<=760)layout();}
   };
   controller[method]=wrapped;
   layoutRestores.push(()=>{
     if(controller[method]!==wrapped)return;
     if(descriptor)Object.defineProperty(controller,method,descriptor);
     else delete controller[method];
   });
 }
 if(studio){
   afterLayoutChange(studio.phase5,'setOpen');
   for(const method of ['open','hide','closeAll'])afterLayoutChange(options.tradeController,method);
 }
 on(doc,'click',e=>{
   if(e.target?.closest?.('#langToggle'))win.setTimeout(refreshLanguage,0);
 });

 hideLegacy();renderBar();layout();
 const layoutSelector=['#bottomBar','#p5TimelineDrawer','header.topbar','#gfxOverlay','#p4ToolsOverlay',...STATUS_SELECTORS,...SHEET_PANELS].join(',');
 function affectsMobileLayout(r){
   const target=r.target.nodeType===1?r.target:r.target.parentElement;
   if(!target||own(target))return false;
   if(target===body){
     // Ignore the layout's own writes to avoid a mutation loop.
     if(r.type!=='attributes')return r.addedNodes.length>0;
     if(r.attributeName==='class'){
       const clean=v=>(v||'').split(/\s+/).filter(c=>c&&c!=='uiv22-mobile'&&c!=='uiv22-compact-docks').sort().join(' ');
       return clean(r.oldValue)!==clean(body.getAttribute('class'));
     }
     if(r.attributeName==='style'){
       const clean=v=>(v||'').split(';').map(x=>x.trim()).filter(x=>x&&!/^(?:--sheet-max|--uiv22-(sheet-top|sheet-height|sheet-bottom|safe-bottom|p24-top|p24-height))\s*:/.test(x)).join(';');
       return clean(r.oldValue)!==clean(body.getAttribute('style'));
     }
     return true;
   }
   if(r.type==='attributes'){
     if(r.attributeName==='hidden')return true;
     return Boolean(target.closest?.(layoutSelector));
   }
   if(target.closest?.(layoutSelector))return true;
   return [...r.addedNodes].some(n=>n.nodeType===1&&(n.matches(layoutSelector)||n.querySelector(layoutSelector)));
 }
 const observer=win.MutationObserver?new win.MutationObserver(records=>{
   const relevant=records.some(r=>{
     const target=r.target.nodeType===1?r.target:r.target.parentElement;
     return !own(target);
   });
   if(!relevant)return;
   // Mutation callbacks run before paint, independently of delayed animation frames.
   if(win.innerWidth<=760&&!destroyed&&records.some(affectsMobileLayout))layout();
   if(scheduled)return;
   scheduled=true;
   win.requestAnimationFrame?win.requestAnimationFrame(sync):win.setTimeout(sync,0);
 }):null;
 const clock=studio?el('span','uiv22-clock'):null;
 if(clock){clock.setAttribute('data-uiv22-root','');header?.append(clock);}
 function syncClock(){
   if(!clock)return;
   const src=doc.getElementById('clockBadge');
   const text=swiss(src?.textContent||'');
   if(clock.textContent!==text)clock.textContent=text;
   const title=src?.title||'';if(clock.title!==title)clock.title=title;
 }
 clockReady=true;
 syncClock();
 if(clock&&win.innerWidth<=760)renderBar();
 const clockObserver=clock&&win.MutationObserver?new win.MutationObserver(syncClock):null;
 if(clockObserver&&doc.getElementById('clockBadge'))clockObserver.observe(doc.getElementById('clockBadge'),{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title']});
 function sync(){
   scheduled=false;if(destroyed)return;
   hideLegacy();refreshLanguage();layout();decorateTrade?.();syncClock();
   const time=bar.querySelector('[data-uiv22-focus="time"]');
   if(time){
     const playing=isPlaying(),label=playing?t('pause'):t('play');
     if(time.getAttribute('aria-label')!==label){time.textContent=playing?'❚❚':'▶';time.setAttribute('aria-label',label);time.title=label;}
   }else if(query(doc,'button[data-speed="0"]').length)renderBar();
 }
 observer?.observe(body,{subtree:true,childList:true,attributes:true,attributeOldValue:true,attributeFilter:['hidden','class','style']});
 for(const type of ['transitionend','transitioncancel','animationend','animationcancel'])
   on(doc,type,e=>{if(!destroyed&&win.innerWidth<=760&&e.target?.closest?.(layoutSelector))layout();},true);
 const langObserver=win.MutationObserver?new win.MutationObserver(refreshLanguage):null;
 langObserver?.observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});
 const resize=win.ResizeObserver?new win.ResizeObserver(()=>layout()):null;
 if(resize){resize.observe(bar);if(header)resize.observe(header);for(const id of ['gfxOverlay','p4ToolsOverlay']){const d=doc.getElementById(id);if(d)resize.observe(d);}for(const s of STATUS_SELECTORS)for(const e of doc.querySelectorAll(s))resize.observe(e);}

 function destroy(){
   destroyed=true;for(const restore of layoutRestores.reverse())restore();closePalette(false);observer?.disconnect();langObserver?.disconnect();resize?.disconnect();
   tradeRestore?.();
   for(const off of listeners)off();
   for(const e of hidden)e.classList.remove('uiv22-legacy-hidden');
   for(const e of marked)e.classList.remove('uiv22-sheet');
   body.classList.remove('uiv22-active','uiv22-mobile','uiv22-compact-docks');
   for(const n of ['--uiv22-sheet-top','--uiv22-sheet-height','--uiv22-sheet-bottom','--uiv22-safe-bottom','--uiv22-p24-top','--uiv22-p24-height','--sheet-max'])body.style.removeProperty(n);
   clockObserver?.disconnect();clock?.remove();
   if(studio&&studio.unifiedSearch===api)studio.unifiedSearch=null;
   root.remove();
 }
 const api={root,bar,commands,openPalette:(f,q='')=>{
     openPalette(f);
     if(typeof q==='string'&&q){input.value=q;activeIndex=0;renderResults();}
     return true;
   },closePalette,setLanguage,layout,destroy,
   isOpen:()=>paletteOpen,handleKey:onKey,
   selectWorkspace(w){if(!WORKSPACES.includes(w))return false;workspace=w;menuOpen=true;renderBar();renderMenu();return true;}};
 if(studio)studio.unifiedSearch=api;
 return api;
}
