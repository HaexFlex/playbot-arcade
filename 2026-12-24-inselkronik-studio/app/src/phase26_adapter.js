// Phase 26: provincial generations, workforce and migration. No mock data.
export const COHORTS=Object.freeze(["0–4","5–14","15–24","25–44","45–64","65+"]);
const API=["sim_p26_capabilities","sim_p26_set_mode","sim_p26_get_mode","sim_p26_set_param","sim_p26_get_param",
 "sim_get_p26_demography_json","sim_get_p26_demography_json_len","sim_get_p26_migration_json","sim_get_p26_migration_json_len",
 "sim_save_p26_state","sim_save_p26_state_len","sim_p26_load_buffer","sim_load_p26_state","sim_load_p26_fresh",
 "sim_p26_replay_entry","sim_get_p26_inspect_json","sim_get_p26_inspect_json_len","sim_p26_migrate_legacy"];
export const supportsP26=sim=>Boolean(sim?.mode==="wasm"&&sim.handle&&sim.wasm?.memory&&API.every(n=>typeof sim.wasm[n]==="function")&&(sim.wasm.sim_p26_capabilities(sim.handle)&7)===7);
const sum=a=>(a||[]).reduce((s,v)=>s+(Number(v)||0),0);
function check(code,what){if(code!==0)throw new Error("Phase 26 "+what+" error "+code);return code;}
function decodeText(w,ptr,len){
 if(!ptr||!len||ptr+len>w.memory.buffer.byteLength)throw new Error("Phase 26: invalid WASM data");
 return new TextDecoder().decode(new Uint8Array(w.memory.buffer,ptr,len));
}
function json(sim,name,...args){
 const w=sim.wasm,h=sim.handle;
 const ptr=w[name](h,...args)>>>0;
 const len=w[name+"_len"](h,...args)>>>0;
 return JSON.parse(decodeText(w,ptr,len));
}
function errorText(sim){
 try{
  const w=sim.wasm,p=w.sim_get_p26_error?.(sim.handle)>>>0;
  if(!p)return "";
  const b=new Uint8Array(w.memory.buffer),e=b.indexOf(0,p);
  return new TextDecoder().decode(b.subarray(p,e<0?p:e));
 }catch{return "";}
}
export function getP26Mode(sim){return supportsP26(sim)?sim.wasm.sim_p26_get_mode(sim.handle):0;}
export function getP26Params(sim){return supportsP26(sim)?[0,1,2,3].map(i=>sim.wasm.sim_p26_get_param(sim.handle,i)):[1,1,1,1];}

/** Remember the desired mode before the core rebuilds the world. */
export function captureP26Rebuild(sim){
 if(!supportsP26(sim))return null;
 if(sim._p26Import)return {mode:0,params:null};
 return {mode:getP26Mode(sim),params:getP26Params(sim)};
}
export function applyP26Rebuild(sim,state){
 if(!state||!supportsP26(sim))return;
 const w=sim.wasm,h=sim.handle;
 if(state.params)state.params.forEach((v,i)=>{if(w.sim_p26_get_param(h,i)!==v)check(w.sim_p26_set_param(h,i,v),"parameter");});
 if(state.mode===1)check(w.sim_p26_set_mode(h,1),"mode");
}
function sync(sim,type="phase26"){
 sim._readState?.();
 sim._notify?.({type});
}
export function setP26Mode(sim,mode,{rebuild=false}={}){
 if(!supportsP26(sim))throw new Error("Needs sim Phase 26");
 if(mode!==0&&mode!==1)throw new Error("Phase 26 mode error -3");
 if(getP26Mode(sim)===mode)return mode;
 if(mode===0){
   if(!rebuild)throw new Error("Phase 26: disabling generations requires rebuilding the world");
   // Rebuild directly in legacy mode; do not temporarily reapply the old mode.
   const previous=sim._p26Import;
   sim._p26Import={journal:[],index:0};
   try{sim.rebuildWorld();}finally{sim._p26Import=previous;}
   sim._notify?.({type:"phase26"});
   return 0;
 }
 check(sim.wasm.sim_p26_set_mode(sim.handle,1),"mode");
 sync(sim);
 return 1;
}
export function setP26Param(sim,id,value){
 if(!supportsP26(sim))throw new Error("Needs sim Phase 26");
 if(!Number.isInteger(id)||id<0||id>3)throw new Error("Phase 26 parameter error -2");
 if(typeof value!=="number"||!Number.isFinite(value)||(id===3?(value!==0&&value!==1):(value<0||value>2)))
   throw new Error("Phase 26 parameter error -3");
 if(sim.wasm.sim_p26_get_param(sim.handle,id)!==value){
   check(sim.wasm.sim_p26_set_param(sim.handle,id,value),"parameter");
   sync(sim);
 }
 return sim.wasm.sim_p26_get_param(sim.handle,id);
}

/** Apply journal entries at the current tick boundary. */
export function applyP26Replay(sim){
 const r=sim._p26Import;
 if(!r||!supportsP26(sim))return;
 const tick=sim.snapshot?.tick??0;
 while(r.index<r.journal.length&&r.journal[r.index].tick===tick){
   const e=r.journal[r.index++];
   check(sim.wasm.sim_p26_replay_entry(sim.handle,e.tick,e.param===null?-1:e.param,e.value),"replay");
 }
}
export function p26StepLimit(sim,ticks){
 const r=sim._p26Import;
 if(!r||!r.journal.length)return ticks;
 applyP26Replay(sim);
 const next=r.journal[r.index];
 const tick=sim.snapshot?.tick??0;
 if(next&&next.tick>tick)return Math.min(ticks,next.tick-tick);
 return ticks;
}

export function pyramidData(sim,scope="world",id=-1,all=null){
 if(!supportsP26(sim))return {status:"missing",data:null};
 try{
   const base=all||json(sim,"sim_get_p26_demography_json",-1);
   if(!base.enabled)return {status:"disabled",data:null,base};
   let unit,comparison=null,comparisonLabel=null;
   if(scope==="province"){
     const d=json(sim,"sim_get_p26_demography_json",id);
     unit=d.province;
     comparison=base.nations.find(n=>n.id===d.owner)||base.world;
     comparisonLabel=base.nations.some(n=>n.id===d.owner)?"nation":"world";
   }else if(scope==="nation"){
     unit=base.nations.find(n=>n.id===id);
     comparison=base.world;comparisonLabel="world";
   }else unit=base.world;
   if(!unit)return {status:"error",data:null,error:"Phase 26: unknown selection"};
   return {status:"ok",data:{scope,id:unit.id,tick:base.tick,unit,comparison,comparisonLabel,
     cohorts:COHORTS.map((label,i)=>({index:i,label,population:unit.ages[i],share:unit.total>0?unit.ages[i]/unit.total:0,labor:unit.labor?.[i]||0})),
     sum:sum(unit.ages),population:unit.total},base};
 }catch(e){return {status:"error",data:null,error:String(e?.message||e)};}
}
export function migrationData(sim,scope="world",id=-1,limit=10){
 if(!supportsP26(sim))return {status:"missing",data:null};
 try{
   const national=scope==="nation";
   const d=json(sim,"sim_get_p26_migration_json",scope==="province"?id:-1,national?0:limit);
   if(national){
     const flows=d.flows.filter(f=>f.from_nation===id||f.to_nation===id);
     d.total_count=flows.length;d.total_volume=flows.reduce((s,f)=>s+f.volume,0);
     d.flows=limit>0?flows.slice(0,limit):flows;
   }
   return {status:"ok",data:d};
 }catch(e){return {status:"error",data:null,error:String(e?.message||e)};}
}
export function createWasmPhase26Adapter(sim){
 return {
   source:"wasm",
   supported:()=>supportsP26(sim),
   mode:()=>getP26Mode(sim),
   setMode:(m,o)=>setP26Mode(sim,m,o),
   params:()=>getP26Params(sim),
   setParam:(i,v)=>setP26Param(sim,i,v),
   all:()=>{
     if(!supportsP26(sim))return {status:"missing",data:null};
     try{return {status:"ok",data:json(sim,"sim_get_p26_demography_json",-1)};}
     catch(e){return {status:"error",data:null,error:String(e?.message||e)};}
   },
   pyramid:(scope,id,all)=>pyramidData(sim,scope,id,all),
   migration:(scope,id,limit)=>migrationData(sim,scope,id,limit),
   layers:()=>{
     if(!supportsP26(sim)||typeof sim.wasm.sim_get_p26_layers_json!=="function")return {status:"missing",data:null};
     try{return {status:"ok",data:json(sim,"sim_get_p26_layers_json")};}
     catch(e){return {status:"error",data:null,error:String(e?.message||e)};}
   }
 };
}

const MAX_BYTES=128*1024*1024;
function encode(bytes){
 let s="";
 for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));
 return btoa(s);
}
function decode(text){
 if(typeof text!=="string"||!text.length||text.length%4!==0||text.length>MAX_BYTES*2||!/^[A-Za-z0-9+/]+={0,2}$/.test(text))
   throw new Error("Invalid Phase 26 save data");
 const s=atob(text),out=new Uint8Array(s.length);
 for(let i=0;i<s.length;i++)out[i]=s.charCodeAt(i);
 return out;
}
export function validateP26Block(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<20||bytes.length>MAX_BYTES)throw new Error("Invalid Phase 26 P26X block");
 if(String.fromCharCode(...bytes.subarray(0,4))!=="P26X")throw new Error("Invalid Phase 26 P26X block");
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(v.getUint32(4,true)!==1)throw new Error("Unsupported Phase 26 P26X version");
 if(v.getUint32(8,true)!==bytes.length-20)throw new Error("Invalid Phase 26 P26X length");
 let h=0xcbf29ce484222325n;
 const mask=0xffffffffffffffffn,prime=0x100000001b3n;
 for(let i=0;i<bytes.length-8;i++)h=((h^BigInt(bytes[i]))*prime)&mask;
 if(h!==v.getBigUint64(bytes.length-8,true))throw new Error("Phase 26 P26X checksum error");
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
     if(total>limit)throw new Error("Phase 26 decompressed data exceeds expected size");
     chunks.push(value);
   }
   await writing;
 }catch(e){try{await reader.cancel(e);}catch{}throw e;}
 const out=new Uint8Array(total);let offset=0;
 for(const c of chunks){out.set(c,offset);offset+=c.length;}
 return out;
}
export function saveP26State(sim){
 if(!supportsP26(sim))return undefined;
 const w=sim.wasm,h=sim.handle;
 const ptr=w.sim_save_p26_state(h)>>>0,len=w.sim_save_p26_state_len(h)>>>0;
 if(!ptr||!len)throw new Error(errorText(sim)||"Phase 26 save unavailable");
 const bytes=new Uint8Array(w.memory.buffer,ptr,len).slice();
 return {version:1,encoding:"base64",tick:sim.snapshot?.tick??0,mode:getP26Mode(sim),params:getP26Params(sim),data:encode(bytes)};
}
export async function decodeP26State(saved){
 if(saved===undefined)return undefined;
 if(!saved||typeof saved!=="object"||Array.isArray(saved))throw new Error("Unsupported Phase 26 save data");
 let bytes;
 if(saved.version===1&&saved.encoding==="base64")bytes=decode(saved.data);
 else if(saved.version===2&&saved.encoding==="gzip+base64"){
   if(!Number.isSafeInteger(saved.rawLength)||saved.rawLength<=0||saved.rawLength>MAX_BYTES)throw new Error("Invalid Phase 26 compressed save data");
   if(typeof globalThis.DecompressionStream!=="function")throw new Error("Phase 26 compressed save requires a newer browser");
   bytes=await transform(decode(saved.data),new DecompressionStream("gzip"),saved.rawLength);
   if(bytes.length!==saved.rawLength)throw new Error("Invalid Phase 26 compressed save length");
 }else throw new Error("Unsupported Phase 26 save data");
 return validateP26Block(bytes);
}
export async function compressP26State(saved){
 if(saved===undefined)return saved;
 const bytes=await decodeP26State(saved);
 if(saved.version===2)return saved;
 if(typeof globalThis.CompressionStream!=="function"||typeof globalThis.DecompressionStream!=="function")return saved;
 const packed=await transform(bytes,new CompressionStream("gzip"));
 return {...saved,version:2,encoding:"gzip+base64",rawLength:bytes.length,data:encode(packed)};
}
function put(sim,bytes){
 const w=sim.wasm,h=sim.handle;
 const p=w.sim_p26_load_buffer(h,bytes.length)>>>0;
 if(!p)throw new Error("Phase 26 load buffer unavailable");
 new Uint8Array(w.memory.buffer,p,bytes.length).set(bytes);
 return bytes.length;
}
export async function prepareP26Load(sim,data,restore){
 const saved=data?.phase26;
 const bytes=await decodeP26State(saved);
 if(!supportsP26(sim)){
   if(bytes)throw new Error("Needs sim Phase 26");
   return null;
 }
 if(!bytes)return {legacy:true,bytes:null,journal:[],index:0};
 const len=put(sim,bytes);
 const w=sim.wasm,h=sim.handle;
 const p=w.sim_get_p26_inspect_json(h,len)>>>0;
 if(!p)throw new Error(errorText(sim)||"Invalid Phase 26 save data");
 const meta=JSON.parse(decodeText(w,p,w.sim_get_p26_inspect_json_len(h)>>>0));
 if(meta.legacy||!Array.isArray(meta.journal))throw new Error("Invalid Phase 26 save data");
 const savedTick=Math.max(0,Math.floor(Number(data.snapshot_meta?.tick)||0));
 if(restore){
   if(meta.tick!==savedTick)throw new Error("Phase 26 load error -7: tick mismatch");
   const rawSeed=data.params?.["world.seed"]??data.seed;
   if(rawSeed!==undefined&&String(Math.max(1,Math.round(Number(rawSeed)||42001)))!==meta.seed)
     throw new Error("Phase 26 load error -7: seed mismatch");
 }
 let previous=0;
 for(const e of meta.journal){
   if(!Number.isInteger(e.tick)||e.tick<previous||e.tick>meta.tick)throw new Error("Invalid Phase 26 journal");
   previous=e.tick;
 }
 return {legacy:false,bytes,meta,journal:restore?meta.journal:[],index:0};
}
export function restoreP26State(sim,plan,restore,options={}){
 if(!plan||!supportsP26(sim))return "unavailable";
 const w=sim.wasm,h=sim.handle;
 let status;
 if(restore){
   applyP26Replay(sim);
   if(plan.index!==plan.journal.length)throw new Error("Phase 26 load error -7: incomplete replay");
 }
 if(plan.legacy){
   // Saved worlds keep their original model. Only newly launched starter
   // templates explicitly request generations through options.startGenerations.
   if(options.preserveLegacy||!options.startGenerations)status="legacy";
   else if(restore){
     check(w.sim_load_p26_state(h,0),"migration");status="migrated";
   }else{
     check(w.sim_load_p26_fresh(h,0),"migration");status="migrated";
   }
 }else{
   const len=put(sim,plan.bytes);
   check(restore?w.sim_load_p26_state(h,len):w.sim_load_p26_fresh(h,len),"load");
   status=restore?"restored":"fresh";
 }
 sim._readState?.();
 let mismatches=0;
 if(getP26Mode(sim)===1){
   try{mismatches=json(sim,"sim_get_p26_demography_json",-1).restored_population_mismatches||0;}catch{}
 }
 sim.phase26LoadStatus={status,mismatches,revision:sim.worldRevision};
 return status;
}
