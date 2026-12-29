// Phase 30 start configurator: pure draft logic and application through the adapter.
import {configureP30,getP30State,supportsP30} from "./phase30_adapter.js";

export const CUSTOM_PRESETS_KEY="inselkronik-p30-custom-presets";
// Order: liberty, prosperity, equality, technology, nature, expansion, trade, tradition, defence.
export const PRESETS=Object.freeze({
 neutral:[50,50,50,50,50,50,50,50,50],
 free:[80,55,60,60,50,30,60,30,45],
 trade:[65,80,45,60,40,45,90,40,40],
 solidarity:[60,45,85,50,60,30,50,50,45],
 research:[65,55,50,90,50,40,60,25,45],
 nature:[60,35,60,45,90,25,45,55,40],
 traditional:[25,50,35,40,50,55,45,85,65],
 border:[45,45,50,50,50,35,40,65,90],
 expansion:[30,65,35,55,35,90,45,55,80]
});
const neutral=()=>Array(9).fill(50);
export function parseTrait(value){
 if(typeof value==="string"){
   if(!/^\d+$/.test(value.trim()))return null;
   value=Number(value.trim());
 }
 return Number.isInteger(value)&&value>=0&&value<=100?value:null;
}
function validVector(v){return Array.isArray(v)&&v.length===9&&v.every(x=>Number.isInteger(x)&&x>=0&&x<=100);}
function checkCount(n){if(!Number.isInteger(n)||n<1||n>64)throw new Error("Invalid nation count");return n;}
export function createDraft(count=6){
 return {count:checkCount(count),traitsEnabled:true,territoryEnabled:true,traits:Array.from({length:count},neutral),
   locked:[],invalid:{},selected:0,randomCounter:0,classic:false};
}
export function resizeDraft(d,count){
 checkCount(count);
 while(d.traits.length<count)d.traits.push(neutral());
 d.count=count;
 if(d.selected>=count)d.selected=count-1;
 return d;
}
function checkNation(d,n){if(!Number.isInteger(n)||n<0||n>=d.count)throw new Error("Invalid nation");}
export function setDraftTrait(d,n,t,value){
 checkNation(d,n);
 if(!Number.isInteger(t)||t<0||t>8)throw new Error("Invalid trait");
 const key=n+":"+t,v=parseTrait(value);
 if(v===null){d.invalid[key]=String(value);return false;}
 delete d.invalid[key];d.traits[n][t]=v;d.classic=false;return true;
}
function clearInvalid(d,n){for(const k of Object.keys(d.invalid))if(n===undefined||Number(k.split(":")[0])===n)delete d.invalid[k];}
function putVector(d,n,v){
 if(!validVector(v))throw new Error("Invalid traits");
 d.traits[n]=Array.from(v);clearInvalid(d,n);d.classic=false;
}
export function applyPreset(d,values,n=null){
 if(!validVector(values))throw new Error("Invalid traits");
 if(n!==null){checkNation(d,n);putVector(d,n,values);return;}
 for(let i=0;i<d.count;i++)if(!d.locked[i])putVector(d,i,values);
}
export function copyTraits(d,from,to){
 checkNation(d,from);checkNation(d,to);
 if(Object.keys(d.invalid).some(k=>Number(k.split(":")[0])===from))throw new Error("Invalid traits");
 putVector(d,to,d.traits[from]);
}
export function normalizeSeed(seed){return Math.max(1,Math.round(Number(seed)||42001));}
function randomValues(seed,counter,nation){
 let h=2166136261;
 for(const ch of String(normalizeSeed(seed))+":"+counter+":"+nation){h^=ch.charCodeAt(0);h=Math.imul(h,16777619);}
 let a=h>>>0;
 return Array.from({length:9},()=>{
   a=(a+0x6D2B79F5)>>>0;
   let x=a;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
   const u=((x^(x>>>14))>>>0)/4294967296;
   return 15+Math.floor(u*71);
 });
}
export function randomizeDraft(d,seed,n=null){
 if(n!==null)checkNation(d,n);
 const counter=d.randomCounter++;
 for(let i=0;i<d.count;i++){
   if((n===null||i===n)&&!d.locked[i])putVector(d,i,randomValues(seed,counter,i));
 }
 return d;
}
export function resetNeutral(d){
 d.traits=Array.from({length:d.traits.length},neutral);clearInvalid(d);return d;
}
export function setClassic(d){
 resetNeutral(d);d.traitsEnabled=false;d.territoryEnabled=false;d.locked=[];d.classic=true;return d;
}
export function setSwitch(d,key,value){
 if(key!=="traitsEnabled"&&key!=="territoryEnabled")throw new Error("Invalid switch");
 d[key]=Boolean(value);
 if(value)d.classic=false;
 return d;
}
export function draftErrors(d){
 return Object.keys(d.invalid).filter(k=>Number(k.split(":")[0])<d.count);
}
export function draftConfig(d){
 checkCount(d.count);
 if(draftErrors(d).length)throw new Error("Invalid traits");
 const traits=d.traits.slice(0,d.count).map(v=>Array.from(v));
 if(traits.length!==d.count||!traits.every(validVector))throw new Error("Invalid traits");
 return {traitsEnabled:Boolean(d.traitsEnabled),territoryEnabled:Boolean(d.territoryEnabled),traits,classic:Boolean(d.classic)};
}
/** Apply to a freshly generated world before its first tick. */
export function applyStartConfig(sim,config){
 if(!supportsP30(sim))return null;
 if((sim.snapshot?.tick??0)!==0)throw new Error("Phase 30 configuration error -3");
 if(config.classic){
   const st=getP30State(sim);
   if(st.traits_enabled||st.peaceful_competition_enabled||st.nations.some(n=>n.traits.some(v=>v!==50)))
     throw new Error("Phase 30: classic world was not reset");
   return st;
 }
 return configureP30(sim,{traitsEnabled:config.traitsEnabled,territoryEnabled:config.territoryEnabled,
   traits:config.traits.slice(0,sim.snapshot.nations.length)});
}
export function loadCustomPresets(storage){
 try{
   const data=JSON.parse((storage??globalThis.localStorage)?.getItem(CUSTOM_PRESETS_KEY)||"[]");
   if(!Array.isArray(data))return [];
   return data.filter(p=>p&&typeof p.name==="string"&&p.name.trim()&&validVector(p.values))
     .slice(-30).map(p=>({name:p.name.slice(0,60),values:Array.from(p.values)}));
 }catch{return [];}
}
export function saveCustomPreset(list,name,values,storage){
 const clean=String(name??"").trim().slice(0,60);
 if(!clean||!validVector(values))throw new Error("Invalid preset");
 const next=list.filter(p=>p.name!==clean).map(p=>({name:p.name,values:Array.from(p.values)}));
 next.push({name:clean,values:Array.from(values)});
 const kept=next.slice(-30);
 let persisted=true;
 try{(storage??globalThis.localStorage).setItem(CUSTOM_PRESETS_KEY,JSON.stringify(kept));}catch{persisted=false;}
 return {list:kept,persisted};
}
