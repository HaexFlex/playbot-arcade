// Phase 30: nation traits and peaceful territorial competition. No mock data.
import { applyTradeReplay } from "./phase25_adapter.js";

const API=["sim_p30_capabilities","sim_p30_configure","sim_p30_set_traits","sim_p30_get_trait",
 "sim_get_p30_state_json","sim_get_p30_state_json_len","sim_get_p30_events_json","sim_get_p30_events_json_len",
 "sim_get_p30_layers_json","sim_get_p30_layers_json_len","sim_p30_propose","sim_p30_activate_peaceful",
 "sim_save_p30_state","sim_save_p30_state_len","sim_p30_load_buffer","sim_load_p30_state","sim_load_p30_fresh",
 "sim_p30_replay_entry","sim_get_p30_inspect_json","sim_get_p30_inspect_json_len"];
export const P30_OFFERS=Object.freeze({purchase:0,swap:1,protectorate:2,pressure:3,debtAssumption:4});
export const P30_PHASES=Object.freeze([25,26,27,28,30]);
export const supportsP30=sim=>Boolean(sim?.mode==="wasm"&&sim.handle&&sim.wasm?.memory&&API.every(n=>typeof sim.wasm[n]==="function")&&(sim.wasm.sim_p30_capabilities(sim.handle)&31)===31);
export function p30UnavailableMessage(lang="de-CH"){
 return lang==="en"
   ?"This simulation core does not support nation traits and peaceful territorial competition. Only these new features are disabled."
   :"Dieser Simulationskern unterstuetzt keine Charaktereigenschaften der Nationen und keinen friedlichen Gebietswettbewerb. Nur diese neuen Funktionen sind deaktiviert.";
}
function fail(message,code){const e=new Error(message);if(code!==undefined)e.code=code;throw e;}
function check(code,what){if(code!==0)fail("Phase 30 "+what+" error "+code,code);return code;}
function requireP30(sim){if(!supportsP30(sim))fail("Needs sim Phase 30");}
function decodeText(w,ptr,len){
 if(!ptr||!len||ptr+len>w.memory.buffer.byteLength)throw new Error("Phase 30: invalid WASM data");
 return new TextDecoder().decode(new Uint8Array(w.memory.buffer,ptr,len));
}
function json(sim,name,...args){
 const w=sim.wasm,h=sim.handle;
 const ptr=w[name](h,...args)>>>0;
 const len=w[name+"_len"](h,...args)>>>0;
 return JSON.parse(decodeText(w,ptr,len));
}
function put(sim,bytes){
 const w=sim.wasm,h=sim.handle;
 const p=w.sim_p30_load_buffer(h,bytes.length)>>>0;
 if(!p)throw new Error("Phase 30 load buffer unavailable");
 new Uint8Array(w.memory.buffer,p,bytes.length).set(bytes);
 return bytes.length;
}
function rawSave(sim){
 const w=sim.wasm,h=sim.handle;
 const ptr=w.sim_save_p30_state(h)>>>0,len=w.sim_save_p30_state_len(h)>>>0;
 if(!ptr||!len)throw new Error("Phase 30 save unavailable");
 return new Uint8Array(w.memory.buffer,ptr,len).slice();
}
function inspect(sim,bytes){
 const len=put(sim,bytes),w=sim.wasm,h=sim.handle;
 const p=w.sim_get_p30_inspect_json(h,len)>>>0;
 if(!p)fail("Invalid Phase 30 save data",-6);
 return JSON.parse(decodeText(w,p,w.sim_get_p30_inspect_json_len(h)>>>0));
}
export function getP30State(sim){return supportsP30(sim)?json(sim,"sim_get_p30_state_json"):null;}
function currentMeta(sim){return inspect(sim,rawSave(sim));}
function sync(sim){sim._readState?.();sim._notify?.({type:"phase30"});}
const flag=v=>{
 if(v===true||v===1)return 1;
 if(v===false||v===0)return 0;
 return fail("Phase 30 configuration error -3",-3);
};
function validateTraits(sim,nation,values){
 if(!Number.isInteger(nation)||nation<0||nation>=(sim.snapshot?.nations?.length??0))fail("Phase 30 traits error -2",-2);
 if(!Array.isArray(values)&&!(values instanceof Uint8Array))fail("Phase 30 traits error -6",-6);
 if(values.length!==9||Array.from(values).some(v=>!Number.isInteger(v)||v<0||v>100))fail("Phase 30 traits error -6",-6);
}
function writeTraits(sim,nation,values){
 const len=put(sim,Uint8Array.from(values));
 check(sim.wasm.sim_p30_set_traits(sim.handle,nation,len),"traits");
}
export function configureP30(sim,{traitsEnabled=false,territoryEnabled=false,traits=null}={}){
 requireP30(sim);
 const t=flag(traitsEnabled),p=flag(territoryEnabled);
 if((sim.snapshot?.tick??0)!==0)fail("Phase 30 configuration error -3",-3);
 const entries=[];
 if(traits!==null&&traits!==undefined){
   if(Array.isArray(traits))traits.forEach((v,i)=>{if(v!==null&&v!==undefined)entries.push([i,v]);});
   else if(typeof traits==="object")for(const [k,v] of Object.entries(traits)){
     if(!/^(0|[1-9][0-9]*)$/.test(k))fail("Phase 30 traits error -2",-2);
     entries.push([Number(k),v]);
   }else fail("Phase 30 traits error -6",-6);
   for(const [n,v] of entries)validateTraits(sim,n,v);
 }
 check(sim.wasm.sim_p30_configure(sim.handle,t,p),"configuration");
 for(const [n,v] of entries)writeTraits(sim,n,v);
 sync(sim);
 return getP30State(sim);
}
export function setP30Traits(sim,nation,values){
 requireP30(sim);
 validateTraits(sim,nation,values);
 if((sim.snapshot?.tick??0)!==0)fail("Phase 30 traits error -3",-3);
 writeTraits(sim,nation,values);
 sync(sim);
 return Array.from(values);
}
export function getP30Trait(sim,nation,trait){
 requireP30(sim);
 if(!Number.isInteger(nation)||!Number.isInteger(trait)||nation<0||trait<0)fail("Phase 30 traits error -2",-2);
 const v=sim.wasm.sim_p30_get_trait(sim.handle,nation,trait);
 if(v<0)fail("Phase 30 traits error "+v,v);
 return v;
}
export function activateP30Peaceful(sim){
 requireP30(sim);
 check(sim.wasm.sim_p30_activate_peaceful(sim.handle),"activation");
 sync(sim);
 return 0;
}
/** Returns 0 if accepted and a positive reason code if refused. Invalid calls throw. */
export function proposeP30(sim,kind,a,b,provinceA=-1,provinceB=-1){
 requireP30(sim);
 const args=[kind,a,b,provinceA,provinceB];
 if(args.some(v=>!Number.isInteger(v)||v< -2147483648||v>2147483647))fail("Phase 30 offer error -2",-2);
 const rc=sim.wasm.sim_p30_propose(sim.handle,...args);
 if(rc<0)fail("Phase 30 offer error "+rc,rc);
 sync(sim);
 return rc;
}
export function resetP30(sim){
 requireP30(sim);
 const previous=sim._p30Disable;
 sim._p30Disable=true;
 try{sim.rebuildWorld();}finally{sim._p30Disable=previous;}
 sim._notify?.({type:"phase30"});
}
function initialOf(meta){
 return {traitsEnabled:Boolean(meta.traits_enabled),territoryEnabled:Boolean(meta.initial_peaceful_competition_enabled),
   traits:meta.traits.map(v=>Array.from(v)),isDefault:Boolean(meta.default)};
}
export function captureP30Rebuild(sim){
 if(!supportsP30(sim))return null;
 if(sim._p30Disable)return null;
 const imp=sim._p26Import;
 if(imp?.p30)return imp.p30.legacy?null:{bytes:imp.p30.bytes};
 return initialOf(currentMeta(sim));
}
export function applyP30Rebuild(sim,state){
 if(!state||!supportsP30(sim))return;
 const w=sim.wasm,h=sim.handle;
 if(state.bytes){
   check(w.sim_load_p30_fresh(h,put(sim,state.bytes)),"initial configuration");
   return;
 }
 if(state.isDefault)return;
 check(w.sim_p30_configure(h,state.traitsEnabled?1:0,state.territoryEnabled?1:0),"configuration");
 const count=sim.wasm.sim_get_p30_state_json?getP30State(sim).nations.length:0;
 state.traits.slice(0,count).forEach((v,i)=>writeTraits(sim,i,v));
}

const MAX_BYTES=256*1024*1024;
function encode(bytes){
 let s="";
 for(let i=0;i<bytes.length;i+=32868)s+=String.fromCharCode(...bytes.subarray(i,i+32868));
 return btoa(s);
}
function decode(text){
 if(typeof text!=="string"||!text.length||text.length%4!==0||text.length>MAX_BYTES*2||!/^[A-Za-z0-9+/]+={0,2}$/.test(text))
   throw new Error("Invalid Phase 30 save data");
 const s=atob(text),out=new Uint8Array(s.length);
 for(let i=0;i<s.length;i++)out[i]=s.charCodeAt(i);
 return out;
}
export function validateP30Block(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<20||bytes.length>MAX_BYTES)throw new Error("Invalid Phase 30 P30X block");
 if(String.fromCharCode(...bytes.subarray(0,4))!=="P30X")throw new Error("Invalid Phase 30 P30X block");
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(v.getUint32(4,true)!==1)throw new Error("Unsupported Phase 30 P30X version");
 if(v.getUint32(8,true)!==bytes.length-20)throw new Error("Invalid Phase 30 P30X length");
 let h=0xcbf29ce484222325n;
 const mask=0xffffffffffffffffn,prime=0x100000001b3n;
 for(let i=0;i<bytes.length-8;i++)h=((h^BigInt(bytes[i]))*prime)&mask;
 if(h!==v.getBigUint64(bytes.length-8,true))throw new Error("Phase 30 P30X checksum error");
 return bytes;
}
async function transform(bytes,stream,limit=MAX_BYTES){
 const writer=stream.writable.getWriter();
 const writing=writer.write(bytes).then(()=>writer.close());
 writing.catch(()=>{});
 const reader=stream.readable.getReader();
 const chunks=[];let total=0;
 try{
   while(true){
     const {done,value}=await reader.read();if(done)break;
     total+=value.length;
     if(total>limit)throw new Error("Phase 30 decompressed data exceeds expected size");
     chunks.push(value);
   }
   await writing;
 }catch(e){try{await reader.cancel(e);}catch{}throw e;}
 const out=new Uint8Array(total);let offset=0;
 for(const c of chunks){out.set(c,offset);offset+=c.length;}
 return out;

}

// Cross-phase order of user actions. Entries refer to positions in the individual journals.
const TRACKED={
 26:["sim_p26_set_mode","sim_p26_set_param"],
 27:["sim_p27_set_mode","sim_p27_set_param","sim_p27_set_policy"],
 28:["sim_p28_set_mode","sim_p28_set_param","sim_p28_set_policy","sim_p28_set_research","sim_p28_unlock_at"],
 30:["sim_p30_propose","sim_p30_activate_peaceful","sim_p30_configure"]
};
function liveJournal(sim,phase){
 if(phase===25)return sim._tradeJournal||[];
 if(phase===30)return getP30State(sim)?.journal||[];
 const w=sim._wasmRaw||sim.wasm,h=sim.handle;
 const save="sim_save_p"+phase+"_state";
 if(typeof w[save]!=="function")return [];
 const ptr=w[save](h)>>>0,len=w[save+"_len"](h)>>>0;
 if(!ptr||!len)return [];
 const bytes=new Uint8Array(w.memory.buffer,ptr,len).slice();
 const p=w["sim_p"+phase+"_load_buffer"](h,len)>>>0;
 if(!p)return [];
 new Uint8Array(w.memory.buffer,p,len).set(bytes);
 const q=w["sim_get_p"+phase+"_inspect_json"](h,len)>>>0;
 if(!q)return [];
 return JSON.parse(decodeText(w,q,w["sim_get_p"+phase+"_inspect_json_len"](h)>>>0)).journal||[];
}
function tracking(sim){
 if(!sim._p30Order)sim._p30Order={order:[],known:{}};
 return sim._p30Order;
}
export function resetP30Order(sim){sim._p30Order={order:[],known:{}};}
function syncJournal(sim,phase,journal){
 const t=tracking(sim);
 const next=journal.map(e=>JSON.stringify(e));
 const prev=t.known[phase]||[];
 let common=0;
 while(common<prev.length&&common<next.length&&prev[common]===next[common])common++;
 if(common===prev.length&&common===next.length)return;
 if(common<prev.length){
   // A coalesced or compacted journal: move the changed suffix to the current position.
   t.order=t.order.filter(e=>e.phase!==phase||e.index<common);
 }
 for(let i=common;i<next.length;i++)t.order.push({tick:journal[i].tick,phase,index:i});
 t.known[phase]=next;
}
export function trackJournalWasm(sim,exports){
 if(!exports||typeof exports.sim_p30_capabilities!=="function"){sim._wasmRaw=exports;return exports;}
 if(exports===sim._wasmTracked)return exports;
 const wrapped={...exports};
 sim._wasmRaw=exports;
 for(const [key,names] of Object.entries(TRACKED)){
   const phase=Number(key);
   for(const name of names){
     if(typeof exports[name]!=="function")continue;
     wrapped[name]=function(...args){
       const result=exports[name](...args);
       if(!sim._p26Import&&sim.mode==="wasm"&&sim.handle&&args[0]===sim.handle){
         syncJournal(sim,25,sim._tradeJournal||[]);
         syncJournal(sim,phase,liveJournal(sim,phase));
       }
       return result;
     };
   }
 }
 sim._wasmTracked=wrapped;
 return wrapped;
}
function canonical(journals){
 const out=[];
 for(const phase of P30_PHASES)(journals[phase]||[]).forEach((e,index)=>out.push({tick:e.tick,phase,index}));
 // Array.prototype.sort is stable; phase order above is the tie breaker.
 return out.sort((a,b)=>a.tick-b.tick||P30_PHASES.indexOf(a.phase)-P30_PHASES.indexOf(b.phase));
}
function saveOrder(sim){
 const journals={};
 for(const phase of P30_PHASES){
   journals[phase]=liveJournal(sim,phase);
   syncJournal(sim,phase,journals[phase]);
 }
 const order=tracking(sim).order.map(e=>({...e}));
 order.sort((a,b)=>a.tick-b.tick);
 return order;
}

export function saveP30State(sim){
 if(!supportsP30(sim))return undefined;
 const bytes=rawSave(sim),meta=inspect(sim,bytes);
 if(meta.default)return undefined;
 return {version:1,encoding:"base64",tick:meta.tick,traitsEnabled:meta.traits_enabled,
   territoryEnabled:meta.peaceful_competition_enabled,replayOrder:saveOrder(sim),data:encode(bytes)};
}
export async function decodeP30State(saved){
 if(saved===undefined)return undefined;
 if(!saved||typeof saved!=="object"||Array.isArray(saved))throw new Error("Unsupported Phase 30 save data");
 let bytes;
 if(saved.version===1&&saved.encoding==="base64")bytes=decode(saved.data);
 else if(saved.version===2&&saved.encoding==="gzip+base64"){
   if(saved.transform!==undefined)throw new Error("Unsupported Phase 30 compressed save data");
   if(!Number.isSafeInteger(saved.rawLength)||saved.rawLength<=0||saved.rawLength>MAX_BYTES)throw new Error("Invalid Phase 30 compressed save data");
   if(typeof globalThis.DecompressionStream!=="function")throw new Error("Phase 30 compressed save requires a newer browser");
   bytes=await transform(decode(saved.data),new DecompressionStream("gzip"),saved.rawLength);
   if(bytes.length!==saved.rawLength)throw new Error("Invalid Phase 30 compressed save length");
 }else throw new Error("Unsupported Phase 30 save data");
 return validateP30Block(bytes);
}
export async function compressP30State(saved){
 if(saved===undefined)return saved;
 const bytes=await decodeP30State(saved);
 if(saved.version===2)return saved;
 if(typeof globalThis.CompressionStream!=="function"||typeof globalThis.DecompressionStream!=="function")return saved;
 const packed=await transform(bytes,new CompressionStream("gzip"));
 return {...saved,version:2,encoding:"gzip+base64",rawLength:bytes.length,data:encode(packed)};
}
function planJournals(r){
 return {25:r.tradeJournal||[],26:r.journal||[],27:r.p27?.journal||[],28:r.p28?.journal||[],30:r.p30?.journal||[]};
}
export async function prepareP30Load(sim,data,restore){
 const bytes=await decodeP30State(data?.phase30);
 if(!supportsP30(sim)){
   if(bytes)throw new Error("Needs sim Phase 30");
   return null;
 }
 if(!bytes)return {legacy:true,bytes:null,journal:[],index:0};
 const meta=inspect(sim,bytes);
 const savedTick=Math.max(0,Math.floor(Number(data.snapshot_meta?.tick)||0));
 if(restore){
   if(meta.tick!==savedTick)fail("Phase 30 load error -7: tick mismatch",-7);
   const rawSeed=data.params?.["world.seed"]??data.seed;
   if(rawSeed!==undefined&&String(Math.max(1,Math.round(Number(rawSeed)||42001)))!==meta.seed)
     fail("Phase 30 load error -7: seed mismatch",-7);
 }
 let previous=0;
 for(const e of meta.journal){
   if(!Number.isInteger(e.tick)||e.tick<previous||e.tick>meta.tick)throw new Error("Invalid Phase 30 journal");
   previous=e.tick;
 }
 const order=data.phase30.replayOrder;
 if(order!==undefined){
   if(!Array.isArray(order)||order.length>120000)throw new Error("Invalid Phase 30 replay order");
   let tick=0;
   for(const e of order){
     if(!e||typeof e!=="object"||!P30_PHASES.includes(e.phase)||!Number.isInteger(e.tick)||e.tick<tick||e.tick>meta.tick||
        !Number.isInteger(e.index)||e.index<0)throw new Error("Invalid Phase 30 replay order");
     tick=e.tick;
   }
 }
 return {legacy:false,bytes,meta,journal:restore?meta.journal:[],index:0,
   order:restore&&order?order.map(e=>({tick:e.tick,phase:e.phase,index:e.index})):null};
}

/** Build one chronological schedule. Without a recorded order: 25, 26, 27, 28, 30 within a tick. */
export function attachP30Replay(r){
 if(!r?.p30||r.p30.legacy)return;
 const journals=planJournals(r);
 const recorded=r.p30.order;
 if(!recorded){r.p30.schedule=canonical(journals);r.p30.cursor=0;return;}
 const seen=new Map(P30_PHASES.map(p=>[p,0]));
 const schedule=[];
 for(const e of recorded){
   const list=journals[e.phase];
   // Older exports may omit the trade journal; it is then absent from the plan.
   if(e.phase===25&&list.length===0)continue;
   if(e.index!==seen.get(e.phase)||!list[e.index]||list[e.index].tick!==e.tick)
     throw new Error("Invalid Phase 30 replay order");
   seen.set(e.phase,e.index+1);
   schedule.push(e);
 }
 for(const phase of P30_PHASES)
   if(seen.get(phase)!==journals[phase].length)throw new Error("Invalid Phase 30 replay order");
 r.p30.schedule=schedule;
 r.p30.cursor=0;
}
function cursor(r,phase){
 if(phase===25)return {get:()=>r.tradeIndex||0,set:v=>{r.tradeIndex=v;}};
 const o=phase===26?r:r["p"+phase];
 return {get:()=>o.index,set:v=>{o.index=v;}};
}
export function usesMixedReplay(sim){
 const p=sim._p26Import?.p30;
 return Boolean(p&&!p.legacy&&p.schedule&&supportsP30(sim));
}
export function applyMixedReplay(sim){
 if(!usesMixedReplay(sim))return false;
 const r=sim._p26Import,p=r.p30,w=sim.wasm,h=sim.handle;
 const tick=sim.snapshot?.tick??0;
 const journals=planJournals(r);
 while(p.cursor<p.schedule.length&&p.schedule[p.cursor].tick===tick){
   const item=p.schedule[p.cursor++];
   const e=journals[item.phase][item.index];
   const c=cursor(r,item.phase);
   if(c.get()!==item.index)throw new Error("Phase 30 load error -7: inconsistent replay");
   if(item.phase===25){
     const all=r.tradeJournal;
     r.tradeJournal=[e];r.tradeIndex=0;
     try{applyTradeReplay(sim);}finally{r.tradeJournal=all;r.tradeIndex=item.index+1;}
     continue;
   }
   c.set(item.index+1);
   let rc=0;
   if(item.phase===26)rc=w.sim_p26_replay_entry(h,e.tick,e.param===null?-1:e.param,e.value);
   else if(item.phase===27||item.phase===28)rc=w["sim_p"+item.phase+"_replay_entry"](h,e.tick,e.kind,e.target,e.value);
   else if(item.phase===30){
     rc=w.sim_p30_replay_entry(h,e.tick,e.kind,e.a,e.b,e.province_a,e.province_b);
     if(rc!==e.result)fail("Phase 30 replay error -7: result "+rc+" differs from saved result "+e.result,-7);
     continue;
   }
   if(rc!==0)fail("Phase "+item.phase+" replay error "+rc,rc);
 }
 return true;
}
export function mixedStepLimit(sim,ticks){
 applyMixedReplay(sim);
 const p=sim._p26Import.p30,next=p.schedule[p.cursor],tick=sim.snapshot?.tick??0;
 if(next){
   if(next.tick<tick)throw new Error("Phase 30 load error -7: missed replay tick");
   if(next.tick>tick)return Math.min(ticks,next.tick-tick);
 }
 return ticks;
}
export function restoreP30State(sim,plan,restore){
 if(!plan||!supportsP30(sim))return "unavailable";
 const w=sim.wasm,h=sim.handle;
 let status;
 if(plan.legacy){
   check(restore?w.sim_load_p30_state(h,0):w.sim_load_p30_fresh(h,0),"migration");
   status="migrated";
 }else{
   if(restore){
     applyMixedReplay(sim);
     if(plan.schedule&&plan.cursor!==plan.schedule.length)fail("Phase 30 load error -7: incomplete replay",-7);
   }
   if(!restore){
     // The starting configuration was already applied during the rebuild; reload it cleanly.
     check(w.sim_load_p30_state(h,0),"fresh reset");
   }
   check(restore?w.sim_load_p30_state(h,put(sim,plan.bytes)):w.sim_load_p30_fresh(h,put(sim,plan.bytes)),"load");
   status=restore?"restored":"fresh";
 }
 resetP30Order(sim);
 const t=tracking(sim);
 const journals={};
 for(const phase of P30_PHASES){
   journals[phase]=liveJournal(sim,phase);
   t.known[phase]=journals[phase].map(e=>JSON.stringify(e));
 }
 let order=null;
 if(restore&&plan.schedule){
   const counts=new Map(P30_PHASES.map(p=>[p,0]));
   for(const e of plan.schedule)counts.set(e.phase,counts.get(e.phase)+1);
   if(P30_PHASES.every(p=>counts.get(p)===journals[p].length&&
      plan.schedule.filter(e=>e.phase===p).every(e=>journals[p][e.index]?.tick===e.tick)))
     order=plan.schedule.map(e=>({...e}));
 }
 t.order=order||canonical(journals);
 sim._readState?.();
 sim.phase30LoadStatus={status,revision:sim.worldRevision};
 return status;
}
export function createWasmPhase30Adapter(sim){
 const read=name=>{
   if(!supportsP30(sim))return {status:"missing",data:null};
   try{return {status:"ok",data:json(sim,name)};}
   catch(e){return {status:"error",data:null,error:String(e?.message||e)};}
 };
 return {
   source:"wasm",
   supported:()=>supportsP30(sim),
   unavailableMessage:lang=>p30UnavailableMessage(lang),
   configure:options=>configureP30(sim,options),
   setTraits:(n,v)=>setP30Traits(sim,n,v),
   getTrait:(n,t)=>getP30Trait(sim,n,t),
   activatePeaceful:()=>activateP30Peaceful(sim),
   propose:(...args)=>proposeP30(sim,...args),
   state:()=>read("sim_get_p30_state_json"),
   events:()=>read("sim_get_p30_events_json"),
   layers:()=>read("sim_get_p30_layers_json")
 };
}
