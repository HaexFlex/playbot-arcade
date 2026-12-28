// Phase 25 adapter. JSON and overlay IDs reconciled with phase25-integration-notes.md.
export const GOODS = Object.freeze(["food","wood","stone","ore","iron","coal","textiles","tools","ships","luxury","knowledge","arms"]);
export const CAUSES = Object.freeze(["no_supply","blockade","capacity","price"]);
export const OVERLAYS = Object.freeze(["unmet_demand","regional_price_index","trade_throughput"]);
export const EXPORTS = Object.freeze({
  network:"sim_get_trade_network_json",
  provinces:"sim_get_province_goods_json",
  history:"sim_get_price_history_json",
  agreements:"sim_set_trade_agreement"
});

export function validateAgreement(a,b,kind,good,nations=null){
  if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a===b) return -2;
  if(nations && (!nations.includes(a)||!nations.includes(b))) return -2;
  if(!Number.isInteger(kind)||kind<0||kind>4) return -3;
  if(!Number.isInteger(good)||good< -1||good>=GOODS.length) return -4;
  if(kind===4 && good===-1) return -4;
  return 0;
}

export function createWasmPhase25Adapter(sim){
  const ex=()=>sim?.mode==="wasm" ? sim.wasm : null;
  const has=f=>Boolean(sim?.handle && typeof ex()?.[f]==="function" && ex()?.memory);
  const session=new Map();
  let revision=sim?.worldRevision;

  function read(feature,...args){
    const name=EXPORTS[feature];
    if(!has(name)) return {status:"missing",data:null};
    try{
      const w=ex();
      const ptr=w[name](sim.handle,...args)>>>0;
      if(!ptr) throw new Error("null pointer");
      // Create the view after the call: WASM memory may have grown.
      const bytes=new Uint8Array(w.memory.buffer);
      let len;
      if(typeof w[name+"_len"]==="function") len=w[name+"_len"](sim.handle,...args)>>>0;
      else{
        const end=bytes.indexOf(0,ptr);
        if(end<0) throw new Error("unterminated JSON");
        len=end-ptr;
      }
      if(!len || ptr+len>bytes.length) throw new Error("invalid JSON length");
      const data=JSON.parse(new TextDecoder().decode(bytes.subarray(ptr,ptr+len)));
      const valid=feature==="network" ? Array.isArray(data?.routes)
        : feature==="provinces" ? Array.isArray(data?.provinces)
        : Array.isArray(data?.goods);
      if(!valid) throw new Error("unexpected JSON shape");
      return {status:"ok",data};
    }catch(e){return {status:"error",data:null,error:String(e?.message||e)};}
  }

  function checkRevision(){
    if(revision!==sim?.worldRevision){session.clear();revision=sim?.worldRevision;}
  }

  return {
    source:"wasm",
    capabilities(){
      return Object.fromEntries(Object.keys(EXPORTS).map(k=>[k,has(EXPORTS[k])]));
    },
    getTradeNetwork:()=>read("network"),
    getProvinceGoods:()=>read("provinces"),
    getPriceHistory:(good=-1)=>read("history",good|0),
    getNations(){return (sim?.snapshot?.nations||[]).map(n=>n.id);},
    getTick(){return sim?.snapshot?.tick ?? null;},
    getAgreements(){
      checkRevision();
      const network=read("network");
      if(network.status==="ok" && Array.isArray(network.data.trade_agreements))
        return {status:"ok",data:network.data.trade_agreements,sessionOnly:false};
      if(!has(EXPORTS.agreements)) return {status:"missing",data:null};
      return {status:"ok",data:[...session.values()],sessionOnly:true};
    },
    setTradeAgreement(a,b,kind,good=-1){
      checkRevision();
      if(!has(EXPORTS.agreements)) return {ok:false,code:-1,status:"missing"};
      const nations=this.getNations();
      const invalid=validateAgreement(a,b,kind,good,nations.length?nations:null);
      if(invalid) return {ok:false,code:invalid,local:true};
      let code;
      try{code=ex().sim_set_trade_agreement(sim.handle,a|0,b|0,kind|0,good|0);}
      catch{return {ok:false,code:-1};}
      if(code===0){
        if(!sim._p26Import){
          const tick=sim.snapshot?.tick??0;
          sim._tradeJournal=[...(sim._tradeJournal||[]),{tick,agreement:{a,b,kind,good}}];
        }
        const lo=Math.min(a,b),hi=Math.max(a,b),key=[lo,hi,good].join(":");
        if(kind===0) session.delete(key);
        else session.set(key,{nation_a:lo,nation_b:hi,kind,good_id:good});
        try{sim._readState?.();sim._notify?.({type:"trade_agreement",nationA:a,nationB:b,kind,goodId:good});}catch{}
      }
      return {ok:code===0,code};
    },
    getOverlay(name){
      if(!OVERLAYS.includes(name)) return {status:"error",data:null};
      if(!has("sim_get_overlay_buffer")||!has("sim_get_overlay_buffer_len")) return deriveOverlay(this,name);
      try{
        const w=ex();
        const ptr=w.sim_get_overlay_buffer(sim.handle,44+OVERLAYS.indexOf(name))>>>0;
        if(!ptr) throw new Error("null overlay pointer");
        const len=w.sim_get_overlay_buffer_len(sim.handle)>>>0;
        const buffer=w.memory.buffer;
        if(!len||ptr%4!==0||ptr+len*4>buffer.byteLength) throw new Error("invalid overlay buffer");
        const values=new Float32Array(buffer,ptr,len);
        const data=Array.from(values,(v,id)=>{
          if(!Number.isFinite(v)||v<0||v>1) throw new Error("invalid overlay value");
          // Convert normalized WASM values into the units shown by the legend.
          const value=name==="unmet_demand"?v*100
            :name==="regional_price_index"?v*200
            :v<1?500*v/(1-v):Number.MAX_VALUE;
          return {id,value};
        });
        return {status:"ok",data};
      }catch(e){return {status:"error",data:null,error:String(e?.message||e)};}
    }
  };
}

export function deriveOverlay(adapter,name){
  if(name==="trade_throughput"){
    const r=adapter.getTradeNetwork();
    if(r.status!=="ok")return r;
    const m=new Map();
    for(const route of r.data.routes){
      const v=(route.goods||[]).reduce((s,g)=>s+(g.volume||0),0);
      const ids=new Set([route.from_prov,route.to_prov,...(route.waypoints||[]).map(waypointProvince)]);
      for(const id of ids)m.set(id,(m.get(id)||0)+v);
    }
    const provinces=adapter.getProvinceGoods();
    if(provinces.status==="ok")for(const p of provinces.data.provinces)if(!m.has(p.id))m.set(p.id,0);
    return {status:"ok",data:[...m].sort((a,b)=>a[0]-b[0]).map(([id,value])=>({id,value}))};
  }
  const r=adapter.getProvinceGoods();
  if(r.status!=="ok")return r;
  const world=new Map();
  if(name==="regional_price_index"){
    const sums=new Map();
    for(const p of r.data.provinces)for(const g of p.goods||[]){
      const s=sums.get(g.good_id)||[0,0];s[0]+=g.price;s[1]++;sums.set(g.good_id,s);
    }
    for(const [g,[s,n]] of sums)world.set(g,n?s/n:0);
  }
  return {status:"ok",data:r.data.provinces.map(p=>{
    const goods=p.goods||[];
    const value=name==="unmet_demand"
      ? goods.reduce((s,g)=>s+(g.unmet_demand||0),0)
      : goods.length ? 100*goods.reduce((s,g)=>s+(world.get(g.good_id)?g.price/world.get(g.good_id):1),0)/goods.length : 100;
    return {id:p.id,value};
  })};
}

export function waypointProvince(w){
  return typeof w==="object" && w!==null ? (w.prov ?? w.province ?? w.id) : w;
}

export const TRADE_PARAMS=Object.freeze([
 ["transport_multiplier",1,0.1,5,0.05],
 ["capacity_multiplier",1,0.1,5,0.05],
 ["loss_multiplier",1,0,5,0.05],
 ["storage_multiplier",1,0.25,4,0.05],
 ["price_adjust",0.25,0.01,1,0.01],
 ["reduced_tariff_factor",0.5,0,1,0.01],
 ["exclusive_tariff",0.02,0,1,0.01],
 ["agreement_cooldown",4,0,100,1]
].map(([name,def,min,max,step],id)=>Object.freeze({id,name,default:def,min,max,step})));

const supported=(sim,names)=>Boolean(sim?.mode==="wasm"&&sim.handle&&sim.wasm?.memory&&names.every(n=>typeof sim.wasm[n]==="function"));
const SAVE_API=["sim_save_trade_state","sim_save_trade_state_len","sim_trade_load_buffer","sim_load_trade_state"];
const PARAM_API=["sim_set_trade_param","sim_get_trade_param"];
export const supportsTradeParams=sim=>supported(sim,PARAM_API);

export function clampTradeParam(id,value){
 const spec=Number.isInteger(id)?TRADE_PARAMS[id]:null;
 if(!spec)throw new Error("Invalid trade parameter");
 if(value===null||value===undefined||typeof value==="boolean"||(typeof value==="string"&&value.trim()===""))
   throw new Error("Invalid trade parameter value");
 const n=Number(value);
 if(!Number.isFinite(n))throw new Error("Invalid trade parameter value");
 const v=Math.min(spec.max,Math.max(spec.min,n));
 return id===7?Math.round(v):v;
}
export function getTradeParams(sim){
 if(!supportsTradeParams(sim))return null;
 return TRADE_PARAMS.map(p=>sim.wasm.sim_get_trade_param(sim.handle,p.id));
}
export function setTradeParam(sim,id,value){
 const v=clampTradeParam(id,value);
 if(!supportsTradeParams(sim))throw new Error("Trade parameters unavailable");
 const before=sim.wasm.sim_get_trade_param(sim.handle,id);
 const code=sim.wasm.sim_set_trade_param(sim.handle,id,v);
 if(code!==0)throw new Error("Trade parameter error "+code);
 const after=sim.wasm.sim_get_trade_param(sim.handle,id);
 if(before!==after&&!sim._p26Import){
   const tick=sim.snapshot?.tick??0;
   sim._tradeJournal=[...(sim._tradeJournal||[]),{tick,id,value:after}];
 }
 return after;
}
export function validateTradeJournal(data){
 const journal=data?.phase25?.tradeJournal;
 if(journal===undefined)return [];
 const tick=Math.max(0,Math.floor(Number(data.snapshot_meta?.tick)||0));
 let previous=0;
 if(!Array.isArray(journal)||journal.length>100000)throw new Error("Invalid trade parameter journal");
 return journal.map(e=>{
   if(e&&typeof e==="object"&&Object.prototype.hasOwnProperty.call(e,"agreement")){
     const g=e.agreement;
     const i32=v=>Number.isInteger(v)&&v>=-2147483648&&v<=2147483647;
     if(!Number.isInteger(e.tick)||e.tick<previous||e.tick>tick||!g||typeof g!=="object"||Array.isArray(g)||
        ![g.a,g.b,g.kind,g.good].every(i32)||validateAgreement(g.a,g.b,g.kind,g.good)!==0)
       throw new Error("Invalid trade parameter journal");
     previous=e.tick;
     return {tick:e.tick,agreement:{a:g.a,b:g.b,kind:g.kind,good:g.good}};
   }
   if(!e||typeof e!=="object"||!Number.isInteger(e.tick)||e.tick<previous||e.tick>tick||
      !Number.isInteger(e.id)||e.id<0||e.id>=TRADE_PARAMS.length||typeof e.value!=="number"||!Number.isFinite(e.value))
     throw new Error("Invalid trade parameter journal");
   previous=e.tick;
   return {tick:e.tick,id:e.id,value:clampTradeParam(e.id,e.value)};
 });
}
export function applyTradeReplay(sim){
 const r=sim._p26Import;
 if(!r?.tradeJournal?.length)return;
 const tick=sim.snapshot?.tick??0;
 while(r.tradeIndex<r.tradeJournal.length&&r.tradeJournal[r.tradeIndex].tick===tick){
   const e=r.tradeJournal[r.tradeIndex++];
   if(e.agreement){
     const g=e.agreement;
     if(typeof sim.wasm.sim_set_trade_agreement!=="function")throw new Error("Trade agreements unavailable");
     const code=sim.wasm.sim_set_trade_agreement(sim.handle,g.a,g.b,g.kind,g.good);
     if(code!==0)throw new Error("Trade agreement replay error "+code);
   }else setTradeParam(sim,e.id,e.value);
   sim._tradeJournal=[...(sim._tradeJournal||[]),{...e}];
 }
}
export function tradeStepLimit(sim,ticks){
 const r=sim._p26Import;
 if(!r?.tradeJournal?.length)return ticks;
 applyTradeReplay(sim);
 const next=r.tradeJournal[r.tradeIndex];
 const tick=sim.snapshot?.tick??0;
 return next&&next.tick>tick?Math.min(ticks,next.tick-tick):ticks;
}
function encodeBytes(bytes){
 let s="";
 for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));
 return btoa(s);
}
function decodeBytes(text){
 if(typeof text!=="string"||!text.length||text.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(text))
   throw new Error("Invalid Phase 25 save data");
 const s=atob(text),out=new Uint8Array(s.length);
 for(let i=0;i<s.length;i++)out[i]=s.charCodeAt(i);
 return out;
}
function loadBytes(sim,bytes){
 const w=sim.wasm,h=sim.handle;
 const ptr=w.sim_trade_load_buffer(h,bytes.length)>>>0;
 if(!ptr)throw new Error("Phase 25 load buffer unavailable");
 new Uint8Array(w.memory.buffer,ptr,bytes.length).set(bytes);
 const code=w.sim_load_trade_state(h,bytes.length);
 if(code!==0)throw new Error("Phase 25 load error "+code);
}
export function saveTradeState(sim){
 if(!supported(sim,SAVE_API))return undefined;
 const w=sim.wasm,h=sim.handle;
 const ptr=w.sim_save_trade_state(h)>>>0;
 const len=w.sim_save_trade_state_len(h)>>>0;
 if(!ptr||!len)throw new Error("Phase 25 save unavailable");
 const bytes=new Uint8Array(w.memory.buffer,ptr,len).slice();
 return {version:1,encoding:"base64",tick:sim.snapshot?.tick??0,params:getTradeParams(sim),data:encodeBytes(bytes)};
}

const MAX_TRADE_BYTES=128*1024*1024;

async function transformTradeBytes(bytes,stream,limit=MAX_TRADE_BYTES){
 const writer=stream.writable.getWriter();
 const writing=writer.write(bytes).then(()=>writer.close());
 writing.catch(()=>{});
 const reader=stream.readable.getReader();
 const chunks=[];
 let total=0;
 try{
   while(true){
     const {done,value}=await reader.read();
     if(done)break;
     total+=value.length;
     if(total>limit)throw new Error("Phase 25 decompressed data exceeds expected size");
     chunks.push(value);
   }
   await writing;
 }catch(e){
   try{await reader.cancel(e);}catch{}
   throw e;
 }
 const out=new Uint8Array(total);
 let offset=0;
 for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.length;}
 return out;
}

export async function compressTradeState(saved){
 if(saved===undefined||saved===null)return saved;
 if(typeof saved==="object"&&saved.version===2&&saved.encoding==="gzip+base64"){
   await decodeTradeState(saved);
   return saved;
 }
 if(typeof saved!=="object"||saved.version!==1||saved.encoding!=="base64")
   throw new Error("Unsupported Phase 25 save data");
 const bytes=decodeBytes(saved.data);
 if(typeof globalThis.CompressionStream!=="function"||typeof globalThis.DecompressionStream!=="function")
   return saved;
 const packed=await transformTradeBytes(bytes,new CompressionStream("gzip"));
 return {...saved,version:2,encoding:"gzip+base64",rawLength:bytes.length,data:encodeBytes(packed)};
}

export async function decodeTradeState(saved){
 if(!saved||typeof saved!=="object"||(saved.version!==2&&saved.encoding!=="gzip+base64"))return undefined;
 if(saved.version!==2||saved.encoding!=="gzip+base64")
   throw new Error("Unsupported Phase 25 save data");
 if(!Number.isSafeInteger(saved.rawLength)||saved.rawLength<=0||saved.rawLength>MAX_TRADE_BYTES)
   throw new Error("Invalid Phase 25 compressed save data");
 if(typeof globalThis.DecompressionStream!=="function")
   throw new Error("Phase 25 compressed save requires a newer browser");
 try{
   const packed=decodeBytes(saved.data);
   const bytes=await transformTradeBytes(packed,new DecompressionStream("gzip"),saved.rawLength);
   if(bytes.length!==saved.rawLength)throw new Error("length mismatch");
   return bytes;
 }catch(e){
   throw new Error("Invalid Phase 25 compressed save data: "+String(e?.message||e));
 }
}

const HISTORY_SCALES=[1,10,100,1000,10000,100000,1000000];
const HISTORY_TRANSFORM="province-delta-v1";
const isRecord=x=>Boolean(x&&typeof x==="object"&&!Array.isArray(x));

/** Lossless: each province is stored as scaled integer differences over time. */
function encodeDeltaHistory(json){
 const history=JSON.parse(json);
 const values=history?.provinces?.values;
 if(!isRecord(values))return null;
 const columns=[];
 let out=new Uint8Array(65536),pos=0;
 const push=b=>{
   if(pos===out.length){const next=new Uint8Array(out.length*2);next.set(out);out=next;}
   out[pos++]=b;
 };
 for(const metric of Object.keys(values)){
   const rows=values[metric];
   if(!Array.isArray(rows)||!rows.length||!Array.isArray(rows[0])||!rows[0].length)continue;
   const count=rows.length,cols=rows[0].length;
   if(!rows.every(r=>Array.isArray(r)&&r.length===cols))continue;
   let scale=0;
   const preferred=metric==="pop"||metric==="gdp"?[10,1]:[10000,1];
   for(const candidate of [...preferred,...HISTORY_SCALES.filter(s=>!preferred.includes(s))]){
     let ok=true,invalid=false;
     outer:for(let t=0;t<count;t++){
       const row=rows[t];
       for(let p=0;p<cols;p++){
         const x=row[p];
         if(typeof x!=="number"||!Number.isFinite(x)){invalid=true;ok=false;break outer;}
         const n=Math.round(x*candidate);
         if(Math.abs(n)>1e12||n/candidate!==x){ok=false;break outer;}
       }
     }
     if(invalid)break;
     if(ok){scale=candidate;break;}
   }
   if(!scale)continue;
   columns.push([metric,count,cols,scale]);
   for(let p=0;p<cols;p++){
     let previous=0;
     for(let t=0;t<count;t++){
       const n=Math.round(rows[t][p]*scale);
       const d=n-previous;previous=n;
       let z=d>=0?d*2:-d*2-1;
       while(z>=128){push((z%128)+128);z=Math.floor(z/128);}
       push(z);
     }
   }
   values[metric]=null;
 }
 if(!columns.length)return null;
 const header=new TextEncoder().encode(JSON.stringify({history,columns}));
 const result=new Uint8Array(4+header.length+pos);
 new DataView(result.buffer).setUint32(0,header.length,true);
 result.set(header,4);result.set(out.subarray(0,pos),4+header.length);
 return result;
}

function decodeDeltaHistory(bytes){
 if(bytes.length<4)throw new Error("invalid delta history");
 const length=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0,true);
 if(length>bytes.length-4)throw new Error("invalid delta history header");
 const header=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(4,4+length)));
 const history=header?.history,columns=header?.columns;
 const values=history?.provinces?.values;
 if(!isRecord(values)||!Array.isArray(columns)||!columns.length)throw new Error("invalid delta history header");
 let pos=4+length,total=0;
 const seen=new Set();
 for(const column of columns){
   if(!Array.isArray(column)||column.length!==4)throw new Error("invalid delta history column");
   const [metric,count,cols,scale]=column;
   if(typeof metric!=="string"||seen.has(metric)||!Object.prototype.hasOwnProperty.call(values,metric)||values[metric]!==null||
      !Number.isSafeInteger(count)||count<=0||!Number.isSafeInteger(cols)||cols<=0||!HISTORY_SCALES.includes(scale))
     throw new Error("invalid delta history column");
   seen.add(metric);
   const size=count*cols;total+=size;
   if(!Number.isSafeInteger(size)||size>bytes.length-pos||total>16000000)throw new Error("invalid delta history size");
   const rows=new Array(count);
   for(let t=0;t<count;t++)rows[t]=new Array(cols);
   for(let p=0;p<cols;p++){
     let previous=0;
     for(let t=0;t<count;t++){
       let z=0,factor=1,b;
       do{
         if(pos>=bytes.length||factor>2**49)throw new Error("invalid delta history data");
         b=bytes[pos++];
         z+=(b&127)*factor;factor*=128;
       }while(b&128);
       if(!Number.isSafeInteger(z))throw new Error("invalid delta history data");
       const d=z%2===0?z/2:-(z+1)/2;
       const n=previous+d;
       if(!Number.isSafeInteger(n)||Math.abs(n)>1e12)throw new Error("invalid delta history value");
       rows[t][p]=n/scale;previous=n;
     }
   }
   values[metric]=rows;
 }
 if(pos!==bytes.length)throw new Error("trailing delta history data");
 return history;
}

export function isCompressedTimeseries(h){
 return Boolean(h&&typeof h==="object"&&!Array.isArray(h)&&
   (h.encoding!==undefined||((h.version===2||h.version===3)&&h.entries===undefined)));
}

/** Serializes synchronously so later simulation steps cannot change the captured history. */
export async function compressTimeseriesHistory(history,options={}){
 if(isCompressedTimeseries(history)){
   const decoded=await decodeTimeseriesHistory(history);
   if(!options.upgrade||history.version===3)return history;
   const upgraded=await compressTimeseriesHistory(decoded);
   return JSON.stringify(upgraded).length<JSON.stringify(history).length?upgraded:history;
 }
 if(!history||typeof history!=="object"||!Array.isArray(history.entries))return history;
 if(typeof globalThis.CompressionStream!=="function"||typeof globalThis.DecompressionStream!=="function")
   return history;
 const json=JSON.stringify(history);
 const bytes=new TextEncoder().encode(json);
 if(bytes.length>MAX_TRADE_BYTES)return history;
 const delta=encodeDeltaHistory(json);
 const deltaEntries=history.entries.length;
 if(delta&&delta.length<=MAX_TRADE_BYTES){
   const packed=await transformTradeBytes(delta,new CompressionStream("gzip"));
   return {version:3,encoding:"gzip+base64",transform:HISTORY_TRANSFORM,rawLength:delta.length,entryCount:deltaEntries,data:encodeBytes(packed)};
 }
 const packed=await transformTradeBytes(bytes,new CompressionStream("gzip"));
 return {version:2,encoding:"gzip+base64",rawLength:bytes.length,entryCount:history.entries.length,data:encodeBytes(packed)};
}

export async function decodeTimeseriesHistory(saved){
 if(!isCompressedTimeseries(saved))return saved;
 const delta=saved.version===3&&saved.transform===HISTORY_TRANSFORM;
 if((saved.version!==2&&!delta)||saved.encoding!=="gzip+base64"||!Number.isSafeInteger(saved.rawLength)||saved.rawLength<=0||
    saved.rawLength>MAX_TRADE_BYTES||!Number.isSafeInteger(saved.entryCount)||saved.entryCount<0||
    (saved.version===2&&saved.transform!==undefined))
   throw new Error("Unsupported time series history save data");
 if(typeof globalThis.DecompressionStream!=="function")
   throw new Error("Compressed time series history requires a newer browser");
 try{
   const packed=decodeBytes(saved.data);
   const bytes=await transformTradeBytes(packed,new DecompressionStream("gzip"),saved.rawLength);
   if(bytes.length!==saved.rawLength)throw new Error("length mismatch");
   const history=delta?decodeDeltaHistory(bytes):JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
   if(!history||typeof history!=="object"||Array.isArray(history)||!Array.isArray(history.entries)||
      history.entries.length!==saved.entryCount||isCompressedTimeseries(history))
     throw new Error("invalid history");
   return history;
 }catch(e){
   throw new Error("Invalid compressed time series history: "+String(e?.message||e));
 }

}

export function isCompressedEpochLedger(l){
 return Boolean(l&&typeof l==="object"&&!Array.isArray(l)&&
   (l.encoding!==undefined||(l.version===2&&l.entries===undefined)));
}

/** Phase 23 epoch ledger: lossless compression, with legacy uncompressed saves still readable. */
export async function compressEpochLedger(ledger){
 if(isCompressedEpochLedger(ledger)){
   await decodeEpochLedger(ledger);
   return ledger;
 }
 if(!ledger||typeof ledger!=="object"||Array.isArray(ledger)||!Array.isArray(ledger.entries))return ledger;
 if(typeof globalThis.CompressionStream!=="function"||typeof globalThis.DecompressionStream!=="function")
   return ledger;
 const bytes=new TextEncoder().encode(JSON.stringify(ledger));
 if(bytes.length>MAX_TRADE_BYTES)return ledger;
 const packed=await transformTradeBytes(bytes,new CompressionStream("gzip"));
 return {version:2,encoding:"gzip+base64",rawLength:bytes.length,entryCount:ledger.entries.length,data:encodeBytes(packed)};
}

export async function decodeEpochLedger(saved){
 if(!isCompressedEpochLedger(saved))return saved;
 if(saved.version!==2||saved.encoding!=="gzip+base64"||!Number.isSafeInteger(saved.rawLength)||saved.rawLength<=0||
    saved.rawLength>MAX_TRADE_BYTES||!Number.isSafeInteger(saved.entryCount)||saved.entryCount<0)
   throw new Error("Invalid Phase 23 compressed epoch ledger");
 if(typeof globalThis.DecompressionStream!=="function")
   throw new Error("Phase 23 compressed epoch ledger requires a newer browser");
 try{
   const packed=decodeBytes(saved.data);
   const bytes=await transformTradeBytes(packed,new DecompressionStream("gzip"),saved.rawLength);
   if(bytes.length!==saved.rawLength)throw new Error("length mismatch");
   const ledger=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
   if(!ledger||typeof ledger!=="object"||Array.isArray(ledger)||!Array.isArray(ledger.entries)||
      ledger.entries.length!==saved.entryCount||isCompressedEpochLedger(ledger))
     throw new Error("invalid epoch ledger");
   return ledger;
 }catch(e){
   throw new Error("Invalid Phase 23 compressed epoch ledger: "+String(e?.message||e));
 }
}

export function scenarioStorageMessage(lang,error,downloaded=false){
 const quota=error?.name==="QuotaExceededError"||error?.name==="NS_ERROR_DOM_QUOTA_REACHED"||error?.code===22||error?.code===1014;
 if(lang==="en"){
   return (quota?"Browser storage is full. ":"The browser could not store the scenario. ")
     +"The change was not saved in browser storage; previously stored saves are unchanged. "
     +(downloaded?"The scenario was downloaded as a JSON file. Keep this file to load it later."
       :"Delete saved scenarios or download the scenario as a JSON file.");
 }
 return (quota?"Der Browserspeicher ist voll. ":"Der Browser konnte das Szenario nicht speichern. ")
   +"Die Änderung wurde nicht im Browserspeicher gespeichert; bisherige Speicherstände bleiben unverändert. "
   +(downloaded?"Das Szenario wurde als JSON-Datei heruntergeladen. Bewahre diese Datei auf, um es später zu laden."
     :"Lösche gespeicherte Szenarien oder lade das Szenario als JSON-Datei herunter.");
}

export function showScenarioWarning(ui,msg){
 const doc=globalThis.document;
 if(doc?.body&&typeof doc.createElement==="function"){
   doc.getElementById("scenarioStorageWarning")?.remove();
   const el=doc.createElement("div");
   el.id="scenarioStorageWarning";
   el.setAttribute("role","alert");
   el.lang=ui.lang==="en"?"en":"de-CH";
   el.style.cssText="position:fixed;z-index:10000;left:50%;bottom:20px;transform:translateX(-50%);box-sizing:border-box;width:max-content;max-width:calc(100vw - 24px);padding:12px 14px;background:#3b2118;color:#fff;border:1px solid #e0a060;border-radius:8px;font:600 14px/1.4 system-ui,sans-serif;display:flex;gap:12px;align-items:flex-start;overflow-wrap:anywhere;";
   const text=doc.createElement("span");
   text.textContent=msg;
   const close=doc.createElement("button");
   close.type="button";
   close.textContent="×";
   close.setAttribute("aria-label",ui.lang==="en"?"Close":"Schliessen");
   close.style.cssText="flex:none;cursor:pointer;background:transparent;color:#fff;border:1px solid #e0a060;border-radius:4px;font-size:16px;";
   close.addEventListener("click",()=>el.remove());
   el.appendChild(text);el.appendChild(close);
   doc.body.appendChild(el);
 }else{
   ui.showToast?.(msg);
 }
 ui.addLog?.(msg);
}

export function scenarioSaveError(ui){
 return ui.lang==="en"?"The scenario could not be saved. Please try again."
   :"Das Szenario konnte nicht gespeichert werden. Bitte versuche es erneut.";
}

export function restoreTradeState(sim,saved,restoreProgress=true,decoded=undefined){
 if(!supported(sim,SAVE_API))return "unavailable";
 let status;
 if(saved===undefined||saved===null){
   if(supportsTradeParams(sim))for(const p of TRADE_PARAMS)setTradeParam(sim,p.id,p.default);
   const w=sim.wasm,h=sim.handle;
   const ptr=w.sim_get_snapshot_ptr(h)>>>0;
   const len=w.sim_get_snapshot_len(h)>>>0;
   if(!ptr||!len)throw new Error("Phase 25 legacy snapshot unavailable");
   loadBytes(sim,new Uint8Array(w.memory.buffer,ptr,len).slice());
   status="legacy";
 }else{
   let bytes;
   if(typeof saved==="object"&&saved.version===2&&saved.encoding==="gzip+base64"&&decoded instanceof Uint8Array){
     bytes=decoded;
   }else{
     if(typeof saved!=="object"||saved.version!==1||saved.encoding!=="base64")
       throw new Error("Unsupported Phase 25 save data");
     bytes=decodeBytes(saved.data);
   }
   if(restoreProgress){
     loadBytes(sim,bytes);
     status="restored";
   }else{
     if(supportsTradeParams(sim)){
       for(const p of TRADE_PARAMS){
         const v=Array.isArray(saved.params)?saved.params[p.id]:undefined;
         setTradeParam(sim,p.id,v===undefined?p.default:clampTradeParam(p.id,v));
       }
     }
     status="parameters";
   }
 }
 sim.phase25LoadStatus={status,revision:sim.worldRevision};
 return status;
}
