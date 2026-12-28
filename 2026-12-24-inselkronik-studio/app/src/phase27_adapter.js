// Phase 27: cultures, religions and ideologies. No mock data.
const API=["sim_p27_capabilities","sim_p27_set_mode","sim_p27_get_mode","sim_p27_set_param","sim_p27_get_param","sim_p27_set_policy",
 "sim_get_p27_identity_json","sim_get_p27_identity_json_len","sim_get_p27_registry_json","sim_get_p27_registry_json_len",
 "sim_get_p27_diffusion_json","sim_get_p27_diffusion_json_len","sim_get_p27_layers_json","sim_get_p27_layers_json_len",
 "sim_save_p27_state","sim_save_p27_state_len","sim_p27_load_buffer","sim_load_p27_state","sim_load_p27_fresh",
 "sim_p27_replay_entry","sim_get_p27_inspect_json","sim_get_p27_inspect_json_len"];
export const supportsP27=sim=>Boolean(sim?.mode==="wasm"&&sim.handle&&sim.wasm?.memory&&API.every(n=>typeof sim.wasm[n]==="function")&&(sim.wasm.sim_p27_capabilities(sim.handle)&15)===15);
function check(code,what){if(code!==0){const e=new Error("Phase 27 "+what+" error "+code);e.code=code;throw e;}return code;}
function decodeText(w,ptr,len){
 if(!ptr||!len||ptr+len>w.memory.buffer.byteLength)throw new Error("Phase 27: invalid WASM data");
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
  const w=sim.wasm,p=w.sim_get_p27_error?.(sim.handle)>>>0;
  if(!p)return "";
  const b=new Uint8Array(w.memory.buffer),e=b.indexOf(0,p);
  return new TextDecoder().decode(b.subarray(p,e<0?p:e));
 }catch{return "";}
}
export function getP27Mode(sim){return supportsP27(sim)?sim.wasm.sim_p27_get_mode(sim.handle):0;}
export function getP27Params(sim){return supportsP27(sim)?[0,1,2,3,4].map(i=>sim.wasm.sim_p27_get_param(sim.handle,i)):[1,1,1,1,1];}
export function captureP27Rebuild(sim){
 if(!supportsP27(sim))return null;
 if(sim._p26Import||sim._p27Disable)return {mode:0,params:null};
 return {mode:getP27Mode(sim),params:getP27Params(sim)};
}
export function applyP27Rebuild(sim,state){
 if(!state||!supportsP27(sim))return;
 const w=sim.wasm,h=sim.handle;
 if(state.params)state.params.forEach((v,i)=>{if(w.sim_p27_get_param(h,i)!==v)check(w.sim_p27_set_param(h,i,v),"parameter");});
 if(state.mode===1)check(w.sim_p27_set_mode(h,1),"mode");
}
function sync(sim){sim._readState?.();sim._notify?.({type:"phase27"});}
export function setP27Mode(sim,mode,{rebuild=false}={}){
 if(!supportsP27(sim))throw new Error("Needs sim Phase 27");
 if(mode!==0&&mode!==1)throw new Error("Phase 27 mode error -3");
 if(getP27Mode(sim)===mode)return mode;
 if(mode===0){
   if(!rebuild)throw new Error("Phase 27: disabling diffusion requires rebuilding the world");
   const previous=sim._p27Disable;
   sim._p27Disable=true;
   try{sim.rebuildWorld();}finally{sim._p27Disable=previous;}
   sim._notify?.({type:"phase27"});
   return 0;
 }
 check(sim.wasm.sim_p27_set_mode(sim.handle,1),"mode");
 sync(sim);
 return 1;
}
// Studio v28.0: new worlds enable generations first, then diffusion, at tick 0.
export function startP27NewWorld(sim,mode=1){
 if(!supportsP27(sim))return 0;
 if(mode!==0&&mode!==1)throw new Error("Phase 27 mode error -3");
 if(mode===1)return setP27Mode(sim,1);
 return setP27Mode(sim,0,{rebuild:true});
}
export function setP27Param(sim,id,value){
 if(!supportsP27(sim))throw new Error("Needs sim Phase 27");
 if(!Number.isInteger(id)||id<0||id>4)throw new Error("Phase 27 parameter error -2");
 if(typeof value!=="number"||!Number.isFinite(value)||(id>=3?(value!==0&&value!==1):(value<0||value>2)))
   throw new Error("Phase 27 parameter error -3");
 if(sim.wasm.sim_p27_get_param(sim.handle,id)!==value){
   check(sim.wasm.sim_p27_set_param(sim.handle,id,value),"parameter");
   sync(sim);
 }
 return sim.wasm.sim_p27_get_param(sim.handle,id);
}
export function setP27Policy(sim,nation,kind,value){
 if(!supportsP27(sim))throw new Error("Needs sim Phase 27");
 if(!Number.isInteger(nation)||nation<0||nation>=(sim.snapshot?.nations?.length??0))throw new Error("Phase 27 policy error -2");
 if((kind!==0&&kind!==1)||!Number.isInteger(value)||value<0||value>(kind===0?3:2))throw new Error("Phase 27 policy error -3");
 check(sim.wasm.sim_p27_set_policy(sim.handle,nation,kind,value),"policy");
 sync(sim);
 return value;
}
export function applyP27Replay(sim){
 const r=sim._p26Import?.p27;
 if(!r||!supportsP27(sim))return;
 const tick=sim.snapshot?.tick??0;
 while(r.index<r.journal.length&&r.journal[r.index].tick===tick){
   const e=r.journal[r.index++];
   check(sim.wasm.sim_p27_replay_entry(sim.handle,e.tick,e.kind,e.target,e.value),"replay");
 }
}
export function p27StepLimit(sim,ticks){
 const r=sim._p26Import?.p27;
 if(!r||!r.journal.length)return ticks;
 applyP27Replay(sim);
 const next=r.journal[r.index];
 const tick=sim.snapshot?.tick??0;
 if(next&&next.tick>tick)return Math.min(ticks,next.tick-tick);
 return ticks;
}
export function createWasmPhase27Adapter(sim){
 const read=(name,...args)=>{
   if(!supportsP27(sim))return {status:"missing",data:null};
   try{return {status:"ok",data:json(sim,name,...args)};}
   catch(e){return {status:"error",data:null,error:String(e?.message||e)};}
 };
 return {
   source:"wasm",
   supported:()=>supportsP27(sim),
   mode:()=>getP27Mode(sim),
   setMode:(m,o)=>setP27Mode(sim,m,o),
   params:()=>getP27Params(sim),
   setParam:(i,v)=>setP27Param(sim,i,v),
   setPolicy:(n,k,v)=>setP27Policy(sim,n,k,v),
   all:()=>read("sim_get_p27_identity_json",-1),
   province:id=>read("sim_get_p27_identity_json",id),
   registry:()=>read("sim_get_p27_registry_json"),
   diffusion:(id=-1,limit=10)=>read("sim_get_p27_diffusion_json",id,limit),
   layers:()=>read("sim_get_p27_layers_json")
 };
}

const MAX_BYTES=256*1024*1024;
function encode(bytes){
 let s="";
 for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));
 return btoa(s);
}
function decode(text){
 if(typeof text!=="string"||!text.length||text.length%4!==0||text.length>MAX_BYTES*2||!/^[A-Za-z0-9+/]+={0,2}$/.test(text))
   throw new Error("Invalid Phase 27 save data");
 const s=atob(text),out=new Uint8Array(s.length);
 for(let i=0;i<s.length;i++)out[i]=s.charCodeAt(i);
 return out;
}
export function validateP27Block(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<20||bytes.length>MAX_BYTES)throw new Error("Invalid Phase 27 P27X block");
 if(String.fromCharCode(...bytes.subarray(0,4))!=="P27X")throw new Error("Invalid Phase 27 P27X block");
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(v.getUint32(4,true)!==1)throw new Error("Unsupported Phase 27 P27X version");
 if(v.getUint32(8,true)!==bytes.length-20)throw new Error("Invalid Phase 27 P27X length");
 let h=0xcbf29ce484222325n;
 const mask=0xffffffffffffffffn,prime=0x100000001b3n;
 for(let i=0;i<bytes.length-8;i++)h=((h^BigInt(bytes[i]))*prime)&mask;
 if(h!==v.getBigUint64(bytes.length-8,true))throw new Error("Phase 27 P27X checksum error");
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
     if(total>limit)throw new Error("Phase 27 decompressed data exceeds expected size");
     chunks.push(value);
   }
   await writing;
 }catch(e){try{await reader.cancel(e);}catch{}throw e;}
 const out=new Uint8Array(total);let offset=0;
 for(const c of chunks){out.set(c,offset);offset+=c.length;}
 return out;
}
export function saveP27State(sim){
 if(!supportsP27(sim))return undefined;
 const w=sim.wasm,h=sim.handle;
 const ptr=w.sim_save_p27_state(h)>>>0,len=w.sim_save_p27_state_len(h)>>>0;
 if(!ptr||!len)throw new Error(errorText(sim)||"Phase 27 save unavailable");
 const bytes=new Uint8Array(w.memory.buffer,ptr,len).slice();
 return {version:1,encoding:"base64",tick:sim.snapshot?.tick??0,mode:getP27Mode(sim),params:getP27Params(sim),data:encode(bytes)};
}
export async function decodeP27State(saved){
 if(saved===undefined)return undefined;
 if(!saved||typeof saved!=="object"||Array.isArray(saved))throw new Error("Unsupported Phase 27 save data");
 let bytes;
 if(saved.version===1&&saved.encoding==="base64")bytes=decode(saved.data);
 else if(saved.version===2&&saved.encoding==="gzip+base64"){
   if(!Number.isSafeInteger(saved.rawLength)||saved.rawLength<=0||saved.rawLength>MAX_BYTES)throw new Error("Invalid Phase 27 compressed save data");
   if(typeof globalThis.DecompressionStream!=="function")throw new Error("Phase 27 compressed save requires a newer browser");
   bytes=await transform(decode(saved.data),new DecompressionStream("gzip"),saved.rawLength);
   if(bytes.length!==saved.rawLength)throw new Error("Invalid Phase 27 compressed save length");
 }else throw new Error("Unsupported Phase 27 save data");
 return validateP27Block(bytes);
}
export async function compressP27State(saved){
 if(saved===undefined)return saved;
 const bytes=await decodeP27State(saved);
 if(saved.version===2)return saved;
 if(typeof globalThis.CompressionStream!=="function"||typeof globalThis.DecompressionStream!=="function")return saved;
 const packed=await transform(bytes,new CompressionStream("gzip"));
 return {...saved,version:2,encoding:"gzip+base64",rawLength:bytes.length,data:encode(packed)};
}
function put(sim,bytes){
 const w=sim.wasm,h=sim.handle;
 const p=w.sim_p27_load_buffer(h,bytes.length)>>>0;
 if(!p)throw new Error("Phase 27 load buffer unavailable");
 new Uint8Array(w.memory.buffer,p,bytes.length).set(bytes);
 return bytes.length;
}
export async function prepareP27Load(sim,data,restore){
 const bytes=await decodeP27State(data?.phase27);
 if(!supportsP27(sim)){
   if(bytes)throw new Error("Needs sim Phase 27");
   return null;
 }
 if(!bytes)return {legacy:true,bytes:null,journal:[],index:0};
 const len=put(sim,bytes);
 const w=sim.wasm,h=sim.handle;
 const p=w.sim_get_p27_inspect_json(h,len)>>>0;
 if(!p)throw new Error(errorText(sim)||"Invalid Phase 27 save data");
 const meta=JSON.parse(decodeText(w,p,w.sim_get_p27_inspect_json_len(h)>>>0));
 if(meta.legacy||!Array.isArray(meta.journal))throw new Error("Invalid Phase 27 save data");
 const savedTick=Math.max(0,Math.floor(Number(data.snapshot_meta?.tick)||0));
 if(restore){
   if(meta.tick!==savedTick)throw new Error("Phase 27 load error -7: tick mismatch");
   const rawSeed=data.params?.["world.seed"]??data.seed;
   if(rawSeed!==undefined&&String(Math.max(1,Math.round(Number(rawSeed)||42001)))!==meta.seed)
     throw new Error("Phase 27 load error -7: seed mismatch");
 }
 let previous=0;
 for(const e of meta.journal){
   if(!Number.isInteger(e.tick)||e.tick<previous||e.tick>meta.tick)throw new Error("Invalid Phase 27 journal");
   previous=e.tick;
 }
 return {legacy:false,bytes,meta,journal:restore?meta.journal:[],index:0};
}
export function restoreP27State(sim,plan,restore,options={}){
 if(!plan||!supportsP27(sim))return "unavailable";
 const w=sim.wasm,h=sim.handle;
 let status;
 if(restore){
   applyP27Replay(sim);
   if(plan.index!==plan.journal.length)throw new Error("Phase 27 load error -7: incomplete replay");
 }
 if(plan.legacy){
   if(options.preserveLegacy||options.preserveLegacyCulture)status="legacy";
   else{
     check(restore?w.sim_load_p27_state(h,0):w.sim_load_p27_fresh(h,0),"migration");
     status="migrated";
   }
 }else{
   const len=put(sim,plan.bytes);
   check(restore?w.sim_load_p27_state(h,len):w.sim_load_p27_fresh(h,len),"load");
   status=restore?"restored":"fresh";
 }
 sim._readState?.();
 sim.phase27LoadStatus={status,revision:sim.worldRevision};
 return status;
}
