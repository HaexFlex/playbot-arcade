// Phase 24 — pure market and trade-flow data layer.
export const GOODS = Object.freeze(["food","wood","stone","ore","iron","coal","textiles","tools","ships","luxury","knowledge","arms"]);
export const GOOD_COLORS = Object.freeze({
  food:"#f2c14e", wood:"#a3d977", stone:"#d6d3c8", ore:"#f08a5d",
  iron:"#b8c7ff", coal:"#c792ea", textiles:"#f49ac2", tools:"#5ed6c0",
  ships:"#62b6ff", luxury:"#ff6f91", knowledge:"#e8f58a", arms:"#ff9f43"
});
export const num = (v) => {
  if (v === null || v === undefined || v === "" || typeof v === "boolean") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const arr = (v) => Array.isArray(v) ? v : [];
const idOf = (v) => { const n=num(v); return n!==null && Number.isInteger(n) && n>=0 ? n : null; };

export class RingBuffer {
  constructor(capacity=60) {
    if (!Number.isInteger(capacity) || capacity<1) throw new RangeError("capacity");
    this.capacity=capacity; this.reset();
  }
  reset(){ this.items=new Array(this.capacity); this.start=0; this.length=0; }
  push(value){
    if(this.length<this.capacity){ this.items[(this.start+this.length)%this.capacity]=value; this.length++; }
    else { this.items[this.start]=value; this.start=(this.start+1)%this.capacity; }
  }
  last(){ return this.length ? this.items[(this.start+this.length-1)%this.capacity] : undefined; }
  replaceLast(value){ if(this.length) this.items[(this.start+this.length-1)%this.capacity]=value; else this.push(value); }
  toArray(){ return Array.from({length:this.length},(_,i)=>this.items[(this.start+i)%this.capacity]); }
}

export class MarketHistory {
  constructor(capacity=60){ this.buffer=new RingBuffer(capacity); this.revision=undefined; }
  reset(){ this.buffer.reset(); this.revision=undefined; }
  ingest(data){
    if(!data?.snapshot) return false;
    const tick=num(data.snapshot.tick);
    if(tick===null) return false;
    const last=this.buffer.last();
    if((this.revision!==undefined && data.worldRevision!==this.revision) || (last && tick<last.tick)) this.buffer.reset();
    this.revision=data.worldRevision;
    const prices={};
    for(const g of GOODS) prices[g]=priceOf(data.metrics,g);
    const sample={tick,year:num(data.snapshot.year),prices};
    const current=this.buffer.last();
    if(current && current.tick===tick) this.buffer.replaceLast(sample);
    else this.buffer.push(sample);
    return true;
  }
  series(good){ return this.buffer.toArray().map(s=>({tick:s.tick,year:s.year,price:s.prices[good] ?? null})); }
}

export function priceOf(metrics,good){
  return num(metrics?.avg_prices?.[good]) ?? num(metrics?.goods_balance?.[good]?.avg_price);
}

export function buildMarket(data,history,details=null){
  const m=data?.metrics || {};
  const ds=arr(details);
  return GOODS.map((good,index)=>{
    const b=m.goods_balance?.[good] || {};
    const series=history ? history.series(good) : [];
    const valid=series.filter(s=>s.price!==null);
    const price=priceOf(m,good);
    const first=valid[0]?.price ?? null;
    const last=valid.at(-1)?.price ?? null;
    const change=valid.length>1 && first!==null && first>0 && last!==null ? (last-first)/first : null;
    const supply=num(b.supply), demand=num(b.demand);
    const globalShortage=supply!==null && demand!==null && demand-supply>1e-6;
    const nations=arr(m.nations_summary).filter(n=>arr(n.top_shortages).includes(index)).map(n=>n.id);
    let localShortages=0;
    for(const d of ds){
      const x=d?.goods?.[good], a=num(x?.supply), c=num(x?.demand);
      if(a!==null && c!==null && c-a>1e-6) localShortages++;
    }
    return {
      good,index,color:GOOD_COLORS[good],price,supply,demand,
      production:num(b.production),consumption:num(b.consumption),stockpile:num(b.stockpile),
      minPrice:num(b.min_price),maxPrice:num(b.max_price),tradeVolume:num(b.trade_volume),
      deficit:supply!==null && demand!==null ? Math.max(0,demand-supply) : null,
      globalShortage,shortageNations:nations,localShortages:details ? localShortages : null,
      shortage:globalShortage || nations.length>0 || localShortages>0,
      change,series
    };
  });
}

export function biggestMovers(rows,limit=3){
  return rows.filter(r=>r.change!==null && Number.isFinite(r.change) && Math.abs(r.change)>1e-12)
    .slice().sort((a,b)=>Math.abs(b.change)-Math.abs(a.change) || a.index-b.index).slice(0,limit);
}

export function sparklinePoints(series,width=100,height=26,pad=2){
  const values=arr(series).map(s=>num(typeof s==="object" && s!==null ? s.price : s));
  const valid=values.filter(v=>v!==null);
  if(!valid.length) return [];
  const min=Math.min(...valid),max=Math.max(...valid);
  const out=[];
  values.forEach((v,i)=>{
    if(v===null) return;
    const x=values.length===1 ? width/2 : pad+(width-2*pad)*i/(values.length-1);
    const y=max===min ? height/2 : height-pad-(height-2*pad)*(v-min)/(max-min);
    out.push([Number(x.toFixed(2)),Number(y.toFixed(2))]);
  });
  return out;
}

function pairMatches(entry,a,b){
  if(Array.isArray(entry)) return (entry[0]===a && entry[1]===b)||(entry[0]===b && entry[1]===a);
  if(!entry || typeof entry!=="object") return false;
  const x=entry.nation_a ?? entry.a ?? entry.from_nation ?? entry.attacker;
  const y=entry.nation_b ?? entry.b ?? entry.to_nation ?? entry.defender;
  return (x===a && y===b)||(x===b && y===a);
}

export function computeFlows(data){
  const s=data?.snapshot || {}, m=data?.metrics || {};
  const provinces=new Map(arr(s.provinces).map(p=>[p.id,p]));
  const useSnapshot=Array.isArray(s.routes);
  const raw=useSnapshot ? s.routes : arr(m.trade_flows).map(f=>({
    fromProv:f.from_prov,toProv:f.to_prov,goodId:f.good_id,isSea:f.sea_route,volume:f.volume,value:f.value
  }));
  const corridors=new Map();
  const byGood=Object.fromEntries(GOODS.map(g=>[g,{volume:0,value:0,routes:0}]));
  let totalVolume=0,totalValue=0,skipped=0,accepted=0;
  const blockades=arr(m.blockades);
  for(const r of raw){
    if(!r){skipped++;continue;}
    const from=provinces.get(r.fromProv),to=provinces.get(r.toProv);
    const gi=idOf(r.goodId),volume=num(r.volume);
    if(!from || !to || gi===null || gi>=GOODS.length || volume===null || volume<=0){skipped++;continue;}
    const good=GOODS[gi],value=Math.max(0,num(r.value) ?? 0);
    const isSea=Boolean(r.isSea);
    const key=from.id+">"+to.id+":"+(isSea?"sea":"land");
    let c=corridors.get(key);
    if(!c){
      const a=idOf(from.owner),b=idOf(to.owner);
      const d=m.diplomacy || {};
      c={
        id:key,fromProv:from.id,toProv:to.id,fromNation:a,toNation:b,isSea,
        crossBorder:a!==null && b!==null && a!==b,
        volume:0,value:0,byGood:{},
        relation:a!==null && b!==null && a!==b ? num(d.relations?.[a]?.[b]) : null,
        war:a!==null && b!==null && a!==b && arr(d.wars).some(e=>pairMatches(e,a,b)),
        embargo:a!==null && b!==null && a!==b && arr(d.embargoes).some(e=>pairMatches(e,a,b)),
        tradePact:a!==null && b!==null && a!==b && arr(d.trade_pacts).some(e=>pairMatches(e,a,b)),
        blockaded:isSea && blockades.some(x=>x && (x.target_province===from.id || x.target_province===to.id))
      };
      corridors.set(key,c);
    }
    if(!c.byGood[good]) c.byGood[good]={volume:0,value:0};
    c.byGood[good].volume+=volume; c.byGood[good].value+=value;
    c.volume+=volume;c.value+=value;
    byGood[good].volume+=volume;byGood[good].value+=value;byGood[good].routes++;
    totalVolume+=volume;totalValue+=value;accepted++;
  }
  const worldVolume=num(m.trade_volume) ?? num(s.tradeVol);
  return {
    source:useSnapshot?"snapshot.routes":"metrics.trade_flows",
    corridors:[...corridors.values()],byGood,totalVolume,totalValue,accepted,skipped,
    worldVolume,coverage:worldVolume!==null && worldVolume>0 ? totalVolume/worldVolume : null
  };
}

// Coordinates remain in simulation map units; renderers apply their own projection.
export function buildTradeDrawList(data,options={}){
  const flows=computeFlows(data);
  const s=data?.snapshot || {};
  const provinces=new Map(arr(s.provinces).map(p=>[p.id,p]));
  const maxWidth=num(options.maxWidth)>0 ? Number(options.maxWidth) : 8;
  const entries=[];
  for(const c of flows.corridors){
    const goods=GOODS.filter(g=>c.byGood[g]);
    goods.forEach((good,i)=>entries.push({c,good,i,n:goods.length,...c.byGood[good]}));
  }
  const maxVolume=entries.reduce((v,e)=>Math.max(v,e.volume),0);
  const out=[];
  for(const e of entries){
    const {c,good}=e;
    if(options.good && options.good!=="all" && options.good!==good) continue;
    if(options.transport==="sea" && !c.isSea) continue;
    if(options.transport==="land" && c.isSea) continue;
    if(options.crossBorderOnly && !c.crossBorder) continue;
    const a=provinces.get(c.fromProv),b=provinces.get(c.toProv);
    const ax=num(a.cx),ay=num(a.cy),bx=num(b.cx),by=num(b.cy);
    if([ax,ay,bx,by].some(v=>v===null)) continue;
    const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);
    const nx=len ? -dy/len : 0,ny=len ? dx/len : 0;
    const bend=len*(c.isSea?0.10:0.025)+(e.i-(e.n-1)/2)*2.5;
    const cx=(ax+bx)/2+nx*bend,cy=(ay+by)/2+ny*bend;
    const points=[];
    for(let k=0;k<=12;k++){
      const t=k/12,u=1-t;
      points.push([u*u*ax+2*u*t*cx+t*t*bx,u*u*ay+2*u*t*cy+t*t*by]);
    }
    out.push({
      id:c.id+":"+good,corridorId:c.id,fromProv:c.fromProv,toProv:c.toProv,
      fromNation:c.fromNation,toNation:c.toNation,good,color:GOOD_COLORS[good],
      volume:e.volume,value:e.value,width:maxWidth*e.volume/maxVolume,
      points,isSea:c.isSea,dash:c.isSea?[6,4]:[],crossBorder:c.crossBorder,
      relation:c.relation,war:c.war,embargo:c.embargo,tradePact:c.tradePact,blockaded:c.blockaded
    });
  }
  out.sort((a,b)=>a.volume-b.volume || (a.id<b.id?-1:a.id>b.id?1:0));
  return out;
}

export function inspectGood(data,good,details=null,limit=5){
  const s=data?.snapshot || {};
  const provinces=new Map(arr(s.provinces).map(p=>[p.id,p]));
  const producers=[],consumers=[];
  let available=0;
  for(const d of arr(details)){
    const p=provinces.get(d?.id),g=d?.goods?.[good];
    if(!p || !g) continue;
    available++;
    const row={id:p.id,nation:idOf(p.owner),production:num(g.production),consumption:num(g.consumption),
      supply:num(g.supply),demand:num(g.demand),stockpile:num(g.stockpile),price:num(g.price)};
    if(row.production>0) producers.push(row);
    if(row.consumption>0) consumers.push(row);
  }
  producers.sort((a,b)=>b.production-a.production || a.id-b.id);
  consumers.sort((a,b)=>b.consumption-a.consumption || a.id-b.id);
  const nations=new Map(arr(s.nations).map(n=>[n.id,{
    id:n.id,imports:0,exports:0,importValue:0,exportValue:0,domestic:0,net:0
  }]));
  const flows=computeFlows(data);
  for(const c of flows.corridors){
    const f=c.byGood[good]; if(!f) continue;
    if(c.fromNation!==null && c.fromNation===c.toNation){
      const n=nations.get(c.fromNation); if(n)n.domestic+=f.volume;
    } else if(c.crossBorder){
      const a=nations.get(c.fromNation),b=nations.get(c.toNation);
      if(a){a.exports+=f.volume;a.exportValue+=f.value;}
      if(b){b.imports+=f.volume;b.importValue+=f.value;}
    }
  }
  for(const n of nations.values()) n.net=n.exports-n.imports;
  return {good,producers:producers.slice(0,limit),consumers:consumers.slice(0,limit),
    nations:[...nations.values()],available,totalProvinces:provinces.size,
    flow:flows.byGood[good] || {volume:0,value:0,routes:0}};
}
