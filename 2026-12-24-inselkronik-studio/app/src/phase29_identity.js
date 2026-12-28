// Phase 29: shared, cached display names for cultures and religions.
// Purely presentational; never changes simulation state or saved data.
import {createNameTable,MAX_INDEX,toSwissGerman,familyNameCandidate,languageFamily,FAMILIES,FAMILY_IDS,normalizeLocale} from "./phase29_names.js";
import {parseIKS3} from "./iks3_parser.js";
import {createWasmPhase27Adapter} from "./phase27_adapter.js";
import {normalizeLang,readLang} from "./ui_v22_i18n.js";

const caches=new WeakMap();
const fallbackKey={};

function stateFor(sim){
 const key=sim&&typeof sim==="object"?sim:fallbackKey;
 let c=caches.get(key);
 if(!c){c={adapter:createWasmPhase27Adapter(sim),registry:null,lineage:null,signature:null,table:null,read:null};caches.set(key,c);}
 return c;
}

export function identitySeed(sim){
 let seed=sim?.seedInUse;
 if(seed===null||seed===undefined){
   try{seed=typeof sim?.currentSeed==="function"?sim.currentSeed():sim?.params?.["world.seed"];}catch{seed=undefined;}
 }
 if(typeof seed==="string"||typeof seed==="bigint"||(typeof seed==="number"&&Number.isFinite(seed)))return seed;
 return 42001;
}

export function identityLang(lang){
 return normalizeLang(lang)||readLang(globalThis);
}

function readRegistry(sim,c){
 // Reuse a read only while the simulation snapshot is unchanged.
 const tick=sim?.snapshot?.tick;
 const r=c.read;
 let mode=-1;
 try{mode=c.adapter.supported()?c.adapter.mode():-1;}catch{mode=-1;}
 if(r&&r.snapshot===sim?.snapshot&&r.tick===tick&&r.revision===sim?.worldRevision&&r.handle===sim?.handle&&r.wasm===sim?.wasm&&r.mode===mode&&r.seed===identitySeed(sim))return r.data;
 const result=c.adapter.registry();
 const data=result.status==="ok"?result.data:null;
 c.read={snapshot:sim?.snapshot,tick,revision:sim?.worldRevision,handle:sim?.handle,wasm:sim?.wasm,mode,seed:identitySeed(sim),data};
 return data;
}

function lineageOf(registry){
 const out={cultures:[],religions:[]};
 for(const k of ["cultures","religions"]){
   const list=Array.isArray(registry?.[k])?registry[k]:[];
   // Only immutable origin data; never use current population majorities.
   out[k]=list.map((e,i)=>e?{id:e.id??i,parent:e.parent??null,origin_province:e.origin_province??null}:null);
 }
 return out;
}

/**
 * @param {object} sim
 * @param {"culture"|"religion"} dim
 * @param {number} id zero-based identity id
 * @param {{lang?:string,registry?:object,root?:boolean}} [options]
 */
export function identityName(sim,dim,id,options={}){
 const n=Number(id);
 if((dim!=="culture"&&dim!=="religion")||id===null||id===undefined||id===""||!Number.isInteger(n)||n<0||n>MAX_INDEX)return "—";
 const c=stateFor(sim);
 const seed=identitySeed(sim);
 const lang=identityLang(options.lang);
 const registry=options.registry||readRegistry(sim,c);
 if(registry!==c.registry||!c.lineage){
   c.registry=registry;
   c.lineage=lineageOf(registry);
   c.lineageKey=JSON.stringify(c.lineage);
 }
 const signature=JSON.stringify([String(seed),sim?.worldRevision??0,c.lineage.cultures.length,c.lineage.religions.length,lang,c.lineageKey]);
 if(signature!==c.signature||!c.table){
   c.signature=signature;
   c.table=null;
 }
 if(!c.table||n>=c.table[dim].length){
   const count=Math.max(c.lineage.cultures.length,c.lineage.religions.length,c.table?.culture.length||0,n+1,8);
   const size=Math.min(MAX_INDEX+1,count);
   c.table=createNameTable(seed,{culture:size,religion:size},{locale:lang,registry:c.lineage});
 }
 const entry=c.table[dim][n];
 const value=options.root?entry.root:entry.name;
 return lang==="de-CH"?toSwissGerman(value):value;
}

// Phase 29 AP3: derived map names. Nothing here is written to saves.
const origins=new WeakMap();
const mapCaches=new WeakMap();
const globalMapCache={};
const nameKey=v=>String(v).toLowerCase().replace(/[\u00df\u1e9e]/g,"ss").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const validId=v=>v!==null&&v!==undefined&&v!==""&&Number.isInteger(Number(v))&&Number(v)>=0&&Number(v)<=MAX_INDEX;
const customName=v=>typeof v==="string"&&v.trim()?v.trim():null;
const GENERIC_NATION=/^(?:(?:realm|reich|nation|empire|kingdom|k\u00f6nigreich|staat|state|country|land)\s*#?\s*\d+|#\s*\d+)$/i;

export function isGenericNationName(name){
 return typeof name!=="string"||!name.trim()||GENERIC_NATION.test(name.trim());
}

/** Remember immutable starting cultures in memory only. */
export function rememberOriginCultures(sim,snapshot){
 if(!sim||typeof sim!=="object"||!snapshot||!Array.isArray(snapshot.provinces))return;
 const cultures=new Map();
 for(const p of snapshot.provinces){
   if(p&&p.cultureId!==undefined&&p.cultureId!==null&&Number(p.cultureId)!==255)cultures.set(Number(p.id),Number(p.cultureId));
 }
 origins.set(sim,{seed:String(identitySeed(sim)),revision:sim.worldRevision??0,handle:sim.handle,wasm:sim.wasm,
   count:snapshot.provinces.length,cultures});
}

function originMatches(o,sim,snap){
 return Boolean(o&&o.seed===String(identitySeed(sim))&&o.revision===(sim.worldRevision??0)&&
   o.handle===sim.handle&&o.wasm===sim.wasm&&o.count===snap.provinces.length);
}

function originalCultures(sim,snap){
 if(!sim||typeof sim!=="object")return null;
 const o=origins.get(sim);
 if(originMatches(o,sim,snap))return o.cultures;
 if(snap.tick===0){
   rememberOriginCultures(sim,snap);
   return origins.get(sim).cultures;
 }
 const w=sim.wasm;
 if(sim.mode==="wasm"&&w&&typeof w.sim_create==="function"&&typeof w.sim_rebuild_world==="function"&&typeof w.sim_destroy==="function"){
   let h=0;
   try{
     const seed=Number(identitySeed(sim));
     if(Number.isFinite(seed)&&seed>=0){
       h=w.sim_create(BigInt(Math.trunc(seed)));
       for(const p of sim.schema?.parameters||[]){
         if(p.group!=="world"&&p.key!=="world.seed")continue;
         let v=p.key==="world.seed"?seed:sim.params?.[p.key];
         if(v===undefined)continue;
         if(p.type==="bool")v=v?1:0;
         else if(p.type==="enum"){const opt=(p.options||[]).find(x=>x.value===v);v=opt?opt.index:0;}
         else v=Number(v);
         w.sim_set_param_f64(h,p.id,v);
       }
       w.sim_rebuild_world(h);
       const initial=parseIKS3(w.memory.buffer,w.sim_get_snapshot_ptr(h)>>>0,w.sim_get_snapshot_len(h)>>>0);
       if(initial.provinces.length===snap.provinces.length){
         rememberOriginCultures(sim,initial);
         return origins.get(sim).cultures;
       }
     }
   }catch{ /* Fall back to a deterministic family below. */ }
   finally{if(h){try{w.sim_destroy(h);}catch{}}}
 }
 // Cache the failure as well, so every frame does not rebuild a world.
 origins.set(sim,{seed:String(identitySeed(sim)),revision:sim.worldRevision??0,handle:sim.handle,wasm:sim.wasm,
   count:snap.provinces.length,cultures:null});
 return null;
}

function familyOf(seed,culture,kind,id,registry){
 if(validId(culture)&&Number(culture)!==255)return languageFamily(seed,"culture",Number(culture),registry);
 return FAMILY_IDS[stableHash(String(seed)+"|"+kind+"|"+id)%FAMILY_IDS.length];
}
function stableHash(text){
 let h=2166136261;
 for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}
 return h>>>0;
}
function uniqueCandidate(seed,kind,id,family,used,format=x=>x){
 for(let attempt=0;attempt<4000;attempt++){
   const c=familyNameCandidate(seed,kind,id,family,attempt);
   if(!c)continue;
   const name=format(c);
   if(!used.has(nameKey(name))&&!used.has(nameKey(c)))return name;
 }
 // Extremely large synthetic worlds: still unique, deterministic and readable.
 let suffix=2;
 const base=FAMILIES[family].syllables[0];
 while(used.has(nameKey(base+" "+id+" "+suffix)))suffix++;
 return base[0].toUpperCase()+base.slice(1)+" "+id+" "+suffix;
}
const localized=(name,lang)=>normalizeLocale(lang)==="de-CH"?toSwissGerman(name):String(name);

/**
 * Derive unique province and nation names for a snapshot.
 * legacy: {province(id), nation(id,lang), reservedProvinces, reservedNations}
 */
export function mapNames(sim,snap,lang="de-CH",legacy=LEGACY){
 const seed=snap&&(typeof snap.seed==="number"||typeof snap.seed==="string")?snap.seed:identitySeed(sim);
 const locale=normalizeLocale(lang);
 const provinces=Array.isArray(snap?.provinces)?snap.provinces:[];
 const nations=Array.isArray(snap?.nations)?snap.nations:[];
 let origin=null,registry=null;
 if(sim&&typeof sim==="object"){
   origin=originalCultures(sim,{tick:snap?.tick,provinces});
   try{
     const c=stateFor(sim);
     registry=readRegistry(sim,c);
   }catch{registry=null;}
 }
 const lineage=registry?lineageOf(registry):null;
 const cultureFor=p=>{
   if(origin&&origin.has(Number(p.id)))return origin.get(Number(p.id));
   if(p.cultureId!==undefined&&p.cultureId!==null&&Number(p.cultureId)!==255)return Number(p.cultureId);
   return null;
 };
 const provinceInput=provinces.map((p,i)=>({id:Number(p.id??i),custom:customName(p.name),culture:cultureFor(p)}));
 const nationInput=nations.map((n,i)=>({id:Number(n.id??i),custom:customName(n.name)}));
 const signature=JSON.stringify([String(seed),locale,provinceInput.map(p=>[p.id,p.custom,p.culture]),nationInput.map(n=>[n.id,n.custom]),lineage]);
 const cacheOwner=sim&&typeof sim==="object"?sim:globalMapCache;
 const cached=mapCaches.get(cacheOwner);
 if(cached&&cached.signature===signature&&cached.legacy===legacy)return cached.result;

 const usedP=new Set((legacy.reservedProvinces||[]).map(nameKey));
 const usedN=new Set((legacy.reservedNations||[]).map(nameKey));
 const pNames=new Map(),pFamilies=new Map(),nNames=new Map();
 const sortedP=[...provinceInput].sort((a,b)=>a.id-b.id);

 // Custom names have priority.
 for(const p of sortedP){
   if(p.custom){
     const name=localized(p.custom,locale);
     pNames.set(p.id,name);usedP.add(nameKey(name));
   }
 }
 const claimed=new Set(sortedP.filter(p=>p.custom).map(p=>nameKey(localized(p.custom,locale))));
 const pending=[];
 for(const p of sortedP){
   pFamilies.set(p.id,familyOf(seed,p.culture,"province",p.id,lineage));
   if(p.custom)continue;
   const old=legacy.province(p.id);
   const first=legacy.firstProvince?legacy.firstProvince(p.id):p.id;
   if(first===p.id&&!claimed.has(nameKey(old))){
     pNames.set(p.id,localized(old,locale));
     claimed.add(nameKey(old));
   }else pending.push(p);
 }
 for(const p of pending){
   const name=uniqueCandidate(seed,"province",p.id,pFamilies.get(p.id),usedP);
   usedP.add(nameKey(name));
   pNames.set(p.id,localized(name,locale));
 }

 const sortedN=[...nationInput].sort((a,b)=>a.id-b.id);
 const pendingN=[];
 for(const n of sortedN){
   if(n.custom&&!isGenericNationName(n.custom)){
     nNames.set(n.id,localized(n.custom,locale));
   }else{
     const old=n.custom?null:legacy.nation(n.id,locale);
     if(old&&!isGenericNationName(old)&&!(legacy.repeatedNation&&legacy.repeatedNation(n.id)))nNames.set(n.id,localized(old,locale));
     else pendingN.push(n);
   }
 }
 for(const name of nNames.values())usedN.add(nameKey(name));
 for(const n of pendingN){
   const culture=validId(n.id)&&lookupCulture(lineage,n.id)?n.id:null;
   const family=familyOf(seed,culture,"nation",n.id,lineage);
   const format=c=>locale==="en"?"Realm of "+c:"Reich von "+c;
   const name=uniqueCandidate(seed,"nation",n.id,family,usedN,format);
   usedN.add(nameKey(name));
   nNames.set(n.id,localized(name,locale));
 }
 const result={provinces:pNames,nations:nNames,families:pFamilies,seed};
 mapCaches.set(cacheOwner,{signature,legacy,result});
 return result;
}
function lookupCulture(registry,id){
 return Boolean(registry?.cultures?.some(c=>c&&Number(c.id)===Number(id)));
}

const LEGACY_PREFIX=["Port ","Neu-","Alt-","St. ","Burg ","Hafen ","Markt ","Kron","Val","Sol","Nord","Ost","West","Süd","Hoch","See","Eis"];
const LEGACY_SUFFIX=["haven","stadt","burg","felden","stein","brück","holm","berg","wacht","furt","eck","thal","au","gard","heim"];
export function legacyProvinceName(provId){
 const pre=LEGACY_PREFIX[(provId*7+3)%LEGACY_PREFIX.length];
 const suf=LEGACY_SUFFIX[(provId*13+5)%LEGACY_SUFFIX.length];
 return pre.endsWith(" ")||pre.endsWith("-")?pre+suf[0].toUpperCase()+suf.slice(1):pre+suf;
}
const firstLegacy=new Map();
for(let i=0;i<LEGACY_PREFIX.length*LEGACY_SUFFIX.length;i++){
 const n=legacyProvinceName(i);
 if(!firstLegacy.has(n))firstLegacy.set(n,i);
}
const LEGACY={
 province:legacyProvinceName,
 firstProvince:id=>firstLegacy.get(legacyProvinceName(id)),
 reservedProvinces:[...firstLegacy.keys()],
 nation:()=>null,
 reservedNations:[],
};
export function legacyMapNames(){return LEGACY;}

export function derivedProvinceName(sim,id,lang="de-CH"){
 const snap=sim?.snapshot;
 if(!snap||!validId(id))return null;
 return mapNames(sim,snap,lang).provinces.get(Number(id))??null;
}

/** Fallback for a nation that is not present in the rendered map world. */
export function derivedNationName(sim,id,lang="de-CH"){
 if(!validId(id))return null;
 const n=Number(id),seed=identitySeed(sim),locale=normalizeLocale(lang);
 const snap=sim?.snapshot;
 const nations=Array.isArray(snap?.nations)?snap.nations:[];
 const index=nations.findIndex(x=>Number(x?.id)===n);
 if(index<0)return null;
 const custom=customName(nations[index].name);
 if(custom&&!isGenericNationName(custom))return localized(custom,locale);
 let registry=null;
 try{registry=readRegistry(sim,stateFor(sim));}catch{}
 const family=familyOf(seed,n,"nation",n,registry?lineageOf(registry):null);
 const used=new Set();
 let name=null;
 for(const x of [...nations].sort((a,b)=>Number(a.id)-Number(b.id))){
   const xid=Number(x.id);
   if(!validId(xid)||xid>n)continue;
   const f=familyOf(seed,xid,"nation",xid,registry?lineageOf(registry):null);
   name=uniqueCandidate(seed,"nation",xid,xid===n?family:f,used,c=>locale==="en"?"Realm of "+c:"Reich von "+c);
   used.add(nameKey(name));
 }
 return name?localized(name,locale):null;
}
