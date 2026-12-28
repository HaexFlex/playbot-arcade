// Phase 28: local knowledge and technology. No mock data.
const API=["sim_p28_capabilities", "sim_p28_set_mode", "sim_p28_get_mode", "sim_p28_set_param", "sim_p28_get_param", "sim_p28_set_policy", "sim_p28_set_research", "sim_p28_set_layer_tech", "sim_get_p28_knowledge_json", "sim_get_p28_knowledge_json_len", "sim_get_p28_catalog_json", "sim_get_p28_catalog_json_len", "sim_get_p28_diffusion_json", "sim_get_p28_diffusion_json_len", "sim_get_p28_layers_json", "sim_get_p28_layers_json_len", "sim_save_p28_state", "sim_save_p28_state_len", "sim_p28_load_buffer", "sim_load_p28_state", "sim_load_p28_fresh", "sim_p28_replay_entry", "sim_get_p28_inspect_json", "sim_get_p28_inspect_json_len"];
export const supportsP28=sim=>Boolean(sim?.mode==="wasm"&&sim.handle&&sim.wasm?.memory&&API.every(n=>typeof sim.wasm[n]==="function")&&(sim.wasm.sim_p28_capabilities(sim.handle)&15)===15);
function check(code,what){if(code!==0){const e=new Error("Phase 28 "+what+" error "+code);e.code=code;throw e;}return code;}
function decodeText(w,ptr,len){
 if(!ptr||!len||ptr+len>w.memory.buffer.byteLength)throw new Error("Phase 28: invalid WASM data");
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
  const w=sim.wasm,p=w.sim_get_p28_error?.(sim.handle)>>>0;
  if(!p)return "";
  const b=new Uint8Array(w.memory.buffer),e=b.indexOf(0,p);
  return new TextDecoder().decode(b.subarray(p,e<0?p:e));
 }catch{return "";}
}
export function getP28Mode(sim){return supportsP28(sim)?sim.wasm.sim_p28_get_mode(sim.handle):0;}
export function getP28Params(sim){return supportsP28(sim)?[0,1,2,3,4].map(i=>sim.wasm.sim_p28_get_param(sim.handle,i)):[1,1,1,1,1];}
export function captureP28Rebuild(sim){
 if(!supportsP28(sim))return null;
 if(sim._p26Import||sim._p28Disable)return {mode:0,params:null};
 return {mode:getP28Mode(sim),params:getP28Params(sim)};
}
export function applyP28Rebuild(sim,state){
 if(!state||!supportsP28(sim))return;
 const w=sim.wasm,h=sim.handle;
 if(state.params)state.params.forEach((v,i)=>{if(w.sim_p28_get_param(h,i)!==v)check(w.sim_p28_set_param(h,i,v),"parameter");});
 if(state.mode===1)check(w.sim_p28_set_mode(h,1),"mode");
}
function sync(sim){sim._readState?.();sim._notify?.({type:"phase28"});}
export function setP28Mode(sim,mode,{rebuild=false}={}){
 if(!supportsP28(sim))throw new Error("Needs sim Phase 28");
 if(mode!==0&&mode!==1)throw new Error("Phase 28 mode error -3");
 if(getP28Mode(sim)===mode)return mode;
 if(mode===0){
   if(!rebuild)throw new Error("Phase 28: disabling local knowledge requires rebuilding the world");
   const previous=sim._p28Disable;
   sim._p28Disable=true;
   try{sim.rebuildWorld();}finally{sim._p28Disable=previous;}
   sim._notify?.({type:"phase28"});
   return 0;
 }
 check(sim.wasm.sim_p28_set_mode(sim.handle,1),"mode");
 sync(sim);
 return 1;
}
// New worlds enable generations, then diffusion, then local knowledge, at tick 0.
export function startP28NewWorld(sim,mode=1){
 if(!supportsP28(sim))return 0;
 if(mode!==0&&mode!==1)throw new Error("Phase 28 mode error -3");
 if(mode===1)return setP28Mode(sim,1);
 return setP28Mode(sim,0,{rebuild:true});
}
export function setP28Param(sim,id,value){
 if(!supportsP28(sim))throw new Error("Needs sim Phase 28");
 if(!Number.isInteger(id)||id<0||id>4)throw new Error("Phase 28 parameter error -2");
 if(typeof value!=="number"||!Number.isFinite(value)||(id>=3?(value!==0&&value!==1):(value<0||value>2)))
   throw new Error("Phase 28 parameter error -3");
 if(sim.wasm.sim_p28_get_param(sim.handle,id)!==value){
   check(sim.wasm.sim_p28_set_param(sim.handle,id,value),"parameter");
   sync(sim);
 }
 return sim.wasm.sim_p28_get_param(sim.handle,id);
}
export function setP28Policy(sim,nation,kind,value){
 if(!supportsP28(sim))throw new Error("Needs sim Phase 28");
 if(!Number.isInteger(nation)||nation<0||nation>=(sim.snapshot?.nations?.length??0))throw new Error("Phase 28 policy error -2");
 if((kind!==0&&kind!==1)||!Number.isInteger(value)||value<0||value>2)throw new Error("Phase 28 policy error -3");
 check(sim.wasm.sim_p28_set_policy(sim.handle,nation,kind,value),"policy");
 sync(sim);
 return value;
}
export function setP28Research(sim,nation,slot,tech){
 if(!supportsP28(sim))throw new Error("Needs sim Phase 28");
 if(!Number.isInteger(nation)||nation<0||nation>=(sim.snapshot?.nations?.length??0))throw new Error("Phase 28 research error -2");
 if(!Number.isInteger(slot)||slot<0||slot>2||!Number.isInteger(tech)||tech< -1||tech>31)throw new Error("Phase 28 research error -2");
 check(sim.wasm.sim_p28_set_research(sim.handle,nation,slot,tech),"research");
 sync(sim);
 return tech;
}
export function setP28LayerTech(sim,tech){
 if(!supportsP28(sim))throw new Error("Needs sim Phase 28");
 if(!Number.isInteger(tech)||tech<0||tech>31)throw new Error("Phase 28 technology error -2");
 return check(sim.wasm.sim_p28_set_layer_tech(sim.handle,tech),"layer technology");
}
export function unlockP28At(sim,nation,province,tech){
 if(!supportsP28(sim))throw new Error("Needs sim Phase 28");
 if(typeof sim.wasm.sim_p28_unlock_at!=="function")throw new Error("Needs sim Phase 28");
 if(![nation,province,tech].every(Number.isInteger)||nation<0||province<0||tech<0||tech>31)throw new Error("Phase 28 unlock error -2");
 check(sim.wasm.sim_p28_unlock_at(sim.handle,nation,province,tech),"unlock");
 sync(sim);
}
export function applyP28Replay(sim){
 const r=sim._p26Import?.p28;
 if(!r||!supportsP28(sim))return;
 const tick=sim.snapshot?.tick??0;
 while(r.index<r.journal.length&&r.journal[r.index].tick===tick){
   const e=r.journal[r.index++];
   check(sim.wasm.sim_p28_replay_entry(sim.handle,e.tick,e.kind,e.target,e.value),"replay");
 }
}
export function p28StepLimit(sim,ticks){
 const r=sim._p26Import?.p28;
 if(!r||!r.journal.length)return ticks;
 applyP28Replay(sim);
 const next=r.journal[r.index];
 const tick=sim.snapshot?.tick??0;
 if(next&&next.tick>tick)return Math.min(ticks,next.tick-tick);
 return ticks;
}
export function createWasmPhase28Adapter(sim){
 const read=(name,...args)=>{
   if(!supportsP28(sim))return {status:"missing",data:null};
   try{return {status:"ok",data:json(sim,name,...args)};}
   catch(e){return {status:"error",data:null,error:String(e?.message||e)};}
 };
 return {
   source:"wasm",
   supported:()=>supportsP28(sim),
   mode:()=>getP28Mode(sim),
   setMode:(m,o)=>setP28Mode(sim,m,o),
   params:()=>getP28Params(sim),
   setParam:(i,v)=>setP28Param(sim,i,v),
   setPolicy:(n,k,v)=>setP28Policy(sim,n,k,v),
   setResearch:(n,slot,t)=>setP28Research(sim,n,slot,t),
   setLayerTech:t=>setP28LayerTech(sim,t),
   unlockAt:(n,p,t)=>unlockP28At(sim,n,p,t),
   all:()=>read("sim_get_p28_knowledge_json",-1),
   province:id=>read("sim_get_p28_knowledge_json",id),
   catalog:(nation=0)=>read("sim_get_p28_catalog_json",nation),
   diffusion:(id=-1,tech=-1,limit=10)=>read("sim_get_p28_diffusion_json",id,tech,limit),
   layers:()=>read("sim_get_p28_layers_json")
 };
}

const MAX_BYTES=256*1024*1024;
function encode(bytes){
 let s="";
 for(let i=0;i<bytes.length;i+=32868)s+=String.fromCharCode(...bytes.subarray(i,i+32868));
 return btoa(s);
}
function decode(text){
 if(typeof text!=="string"||!text.length||text.length%4!==0||text.length>MAX_BYTES*2||!/^[A-Za-z0-9+/]+={0,2}$/.test(text))
   throw new Error("Invalid Phase 28 save data");
 const s=atob(text),out=new Uint8Array(s.length);
 for(let i=0;i<s.length;i++)out[i]=s.charCodeAt(i);
 return out;
}
export function validateP28Block(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<20||bytes.length>MAX_BYTES)throw new Error("Invalid Phase 28 P28X block");
 if(String.fromCharCode(...bytes.subarray(0,4))!=="P28X")throw new Error("Invalid Phase 28 P28X block");
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(v.getUint32(4,true)!==1)throw new Error("Unsupported Phase 28 P28X version");
 if(v.getUint32(8,true)!==bytes.length-20)throw new Error("Invalid Phase 28 P28X length");
 let h=0xcbf29ce484222325n;
 const mask=0xffffffffffffffffn,prime=0x100000001b3n;
 for(let i=0;i<bytes.length-8;i++)h=((h^BigInt(bytes[i]))*prime)&mask;
 if(h!==v.getBigUint64(bytes.length-8,true))throw new Error("Phase 28 P28X checksum error");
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
     if(total>limit)throw new Error("Phase 28 decompressed data exceeds expected size");
     chunks.push(value);
   }
   await writing;
 }catch(e){try{await reader.cancel(e);}catch{}throw e;}
 const out=new Uint8Array(total);let offset=0;
 for(const c of chunks){out.set(c,offset);offset+=c.length;}
 return out;
}
export function saveP28State(sim){
 if(!supportsP28(sim))return undefined;
 const w=sim.wasm,h=sim.handle;
 const ptr=w.sim_save_p28_state(h)>>>0,len=w.sim_save_p28_state_len(h)>>>0;
 if(!ptr||!len)throw new Error(errorText(sim)||"Phase 28 save unavailable");
 const bytes=new Uint8Array(w.memory.buffer,ptr,len).slice();
 return {version:1,encoding:"base64",tick:sim.snapshot?.tick??0,mode:getP28Mode(sim),params:getP28Params(sim),data:encode(bytes)};
}
// Version 3: lossless byte differences between corresponding bytes of successive
// 8-byte words, grouped by byte position, followed by gzip.
const DELTA="p28-byte-delta-v1";
function encodeDelta(bytes){
 const out=new Uint8Array(bytes.length);let k=0;
 for(let j=0;j<8;j++){
   let previous=0;
   for(let i=j;i<bytes.length;i+=8){out[k++]=(bytes[i]-previous)&255;previous=bytes[i];}
 }
 return out;
}
function decodeDelta(data){
 const out=new Uint8Array(data.length);let k=0;
 for(let j=0;j<8;j++){
   let previous=0;
   for(let i=j;i<data.length;i+=8){previous=(previous+data[k++])&255;out[i]=previous;}
 }
 return out;
}
export async function decodeP28State(saved){
 if(saved===undefined)return undefined;
 if(!saved||typeof saved!=="object"||Array.isArray(saved))throw new Error("Unsupported Phase 28 save data");
 let bytes;
 if(saved.version===1&&saved.encoding==="base64")bytes=decode(saved.data);
 else if((saved.version===2||saved.version===3)&&saved.encoding==="gzip+base64"){
   if(saved.version===3&&saved.transform!==DELTA)throw new Error("Unsupported Phase 28 delta transform");
   if(saved.version===2&&saved.transform!==undefined)throw new Error("Unsupported Phase 28 compressed save data");
   if(!Number.isSafeInteger(saved.rawLength)||saved.rawLength<=0||saved.rawLength>MAX_BYTES)throw new Error("Invalid Phase 28 compressed save data");
   if(typeof globalThis.DecompressionStream!=="function")throw new Error("Phase 28 compressed save requires a newer browser");
   bytes=await transform(decode(saved.data),new DecompressionStream("gzip"),saved.rawLength);
   if(bytes.length!==saved.rawLength)throw new Error("Invalid Phase 28 compressed save length");
   if(saved.version===3)bytes=decodeDelta(bytes);
 }else throw new Error("Unsupported Phase 28 save data");
 return validateP28Block(bytes);
}
export async function compressP28State(saved){
 if(saved===undefined)return saved;
 const bytes=await decodeP28State(saved);
 if(saved.version===2||saved.version===3)return saved;
 if(typeof globalThis.CompressionStream!=="function"||typeof globalThis.DecompressionStream!=="function")return saved;
 const [packed,delta]=await Promise.all([
   transform(bytes,new CompressionStream("gzip")),
   transform(encodeDelta(bytes),new CompressionStream("gzip"))
 ]);
 if(delta.length<packed.length)
   return {...saved,version:3,encoding:"gzip+base64",transform:DELTA,rawLength:bytes.length,data:encode(delta)};
 const result={...saved,version:2,encoding:"gzip+base64",rawLength:bytes.length,data:encode(packed)};
 delete result.transform;
 return result;
}
function put(sim,bytes){
 const w=sim.wasm,h=sim.handle;
 const p=w.sim_p28_load_buffer(h,bytes.length)>>>0;
 if(!p)throw new Error("Phase 28 load buffer unavailable");
 new Uint8Array(w.memory.buffer,p,bytes.length).set(bytes);
 return bytes.length;
}
export async function prepareP28Load(sim,data,restore){
 const bytes=await decodeP28State(data?.phase28);
 if(!supportsP28(sim)){
   if(bytes)throw new Error("Needs sim Phase 28");
   return null;
 }
 if(!bytes)return {legacy:true,bytes:null,journal:[],index:0};
 const len=put(sim,bytes);
 const w=sim.wasm,h=sim.handle;
 const p=w.sim_get_p28_inspect_json(h,len)>>>0;
 if(!p)throw new Error(errorText(sim)||"Invalid Phase 28 save data");
 const meta=JSON.parse(decodeText(w,p,w.sim_get_p28_inspect_json_len(h)>>>0));
 if(meta.legacy||!Array.isArray(meta.journal))throw new Error("Invalid Phase 28 save data");
 const savedTick=Math.max(0,Math.floor(Number(data.snapshot_meta?.tick)||0));
 if(restore){
   if(meta.tick!==savedTick)throw new Error("Phase 28 load error -7: tick mismatch");
   const rawSeed=data.params?.["world.seed"]??data.seed;
   if(rawSeed!==undefined&&String(Math.max(1,Math.round(Number(rawSeed)||42001)))!==meta.seed)
     throw new Error("Phase 28 load error -7: seed mismatch");
 }
 let previous=0;
 for(const e of meta.journal){
   if(!Number.isInteger(e.tick)||e.tick<previous||e.tick>meta.tick)throw new Error("Invalid Phase 28 journal");
   previous=e.tick;
 }
 return {legacy:false,bytes,meta,journal:restore?meta.journal:[],index:0};
}
export function restoreP28State(sim,plan,restore,options={}){
 if(!plan||!supportsP28(sim))return "unavailable";
 const w=sim.wasm,h=sim.handle;
 let status;
 if(restore){
   applyP28Replay(sim);
   if(plan.index!==plan.journal.length)throw new Error("Phase 28 load error -7: incomplete replay");
 }
 if(plan.legacy){
   if(options.preserveLegacy||options.preserveLegacyKnowledge)status="legacy";
   else{
     check(restore?w.sim_load_p28_state(h,0):w.sim_load_p28_fresh(h,0),"migration");
     status="migrated";
   }
 }else{
   const len=put(sim,plan.bytes);
   check(restore?w.sim_load_p28_state(h,len):w.sim_load_p28_fresh(h,len),"load");
   status=restore?"restored":"fresh";
 }
 sim._readState?.();
 sim.phase28LoadStatus={status,revision:sim.worldRevision};
 return status;
}
