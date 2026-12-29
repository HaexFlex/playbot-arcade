// Phase 30 renderer extension. Pinned Kartenwerk files remain unchanged.
import { MapEngine, OVERLAYS } from "./webgl/map_engine.js";
import { installPhase28Renderer } from "./phase28_renderer.js";

export const PHASE30_OVERLAY_IDS = Object.freeze({p30_cultural_pull:64,p30_transfers:65,p30_economic_pressure:66,p30_treaties:67});
const NAMES = Object.keys(PHASE30_OVERLAY_IDS);
// Okabe-Ito based palette; symbols distinguish repeated colours.
export const PHASE30_NATION_COLORS=Object.freeze(["#E69F00","#56B4E9","#009E73","#F0E442","#0072B2","#D55E00","#CC79A7","#BBBBBB"]);
export const PHASE30_SYMBOLS=Object.freeze(["●","▲","■","◆","✚","★","▼","⬟"]);
export const PHASE30_TRANSFER_COLORS=Object.freeze({vote:"#F0E442",cooldown:"#999999",p30_defection:"#56B4E9",p30_purchase:"#E69F00",p30_debt_assumption:"#D55E00",p30_swap:"#CC79A7"});
export const PHASE30_NEUTRAL=[0.30,0.32,0.34];
const ANCHOR = "    // Phase 10: Oekologie-Relief-Modulation";
export const rgb30=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
export const mix30=(a,b,t)=>a.map((c,k)=>c+(b[k]-c)*Math.max(0,Math.min(1,t)));
export function divergent30(v){
 const x=Math.max(0,Math.min(1,v));
 return x<.5?mix30(rgb30("#D55E00"),rgb30("#E8E4D8"),x*2):mix30(rgb30("#E8E4D8"),rgb30("#0072B2"),(x-.5)*2);
}
export function sequential30(v){
 const x=Math.max(0,Math.min(1,v));
 return x<.5?mix30(rgb30("#253858"),rgb30("#009E73"),x*2):mix30(rgb30("#009E73"),rgb30("#F0E442"),(x-.5)*2);
}
export function phase30RGB(d,pid){
 if(!d||!d.populated[pid])return PHASE30_NEUTRAL;
 return d.colors[pid]||PHASE30_NEUTRAL;
}

export function extendPhase30Shader(src) {
 if(typeof src!=="string"||!src.includes(ANCHOR)||src.includes("// Phase 30 overlays"))return src;
 const lines=[
  "    // Phase 30 overlays",
  "    if (uOverlay >= 64 && uOverlay <= 67) {",
  "      vec4 d30 = texelFetch(uP18, ivec2(int(min(pid, 511u)), 0), 0);",
  "      vec3 heat30 = d30.w < 0.25 ? vec3(0.30, 0.32, 0.34) : d30.rgb;",
  "      if (d30.a > 0.25 && d30.a < 0.75 && mod(floor((gl_FragCoord.x + gl_FragCoord.y) / 3.0), 2.0) < 1.0) heat30 *= 0.55;",
  "      lit = mix(lit * 0.4, heat30 * (0.55 + 0.5 * shade), 0.94);",
  "    }",
  ""
 ];
 return src.replace(ANCHOR,()=>lines.join("\n")+ANCHOR);
}

export function installPhase30Renderer(allLayers=null){
 installPhase28Renderer(allLayers);
 for(const list of [OVERLAYS,allLayers]){
   if(!list)continue;
   for(const n of NAMES)if(!list.includes(n))list.push(n);
 }
 const proto=MapEngine.prototype;
 if(proto.setPhase30OverlayData)return;
 proto.setPhase30OverlayData=function(name,layer){
   if(!NAMES.includes(name))return this;
   this._p30Data={name,layer};
   this._p30Dirty=true;
   return this;
 };
 const bind=proto._p18BindTerrain;
 proto._p18BindTerrain=function(pr){
   const result=bind.call(this,pr);
   if(!NAMES.includes(this.overlay))return result;
   const gl=this.gl;
   gl.activeTexture(gl.TEXTURE13);
   if(!this._p30Tex||!gl.isTexture(this._p30Tex)){
     const tex=gl.createTexture();
     gl.bindTexture(gl.TEXTURE_2D,tex);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,512,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
     this._p30Tex=tex;
     this._p30Dirty=true;
   }
   gl.bindTexture(gl.TEXTURE_2D,this._p30Tex);
   if(this._p30Dirty){
     const data=new Uint8Array(512*4),d=this._p30Data;
     for(let i=0;i<512;i++){
       const ok=Boolean(d&&d.name===this.overlay&&d.layer?.populated[i]);
       const c=ok?phase30RGB(d.layer,i):PHASE30_NEUTRAL;
       for(let k=0;k<3;k++)data[i*4+k]=Math.round(Math.max(0,Math.min(1,c[k]))*255);
       data[i*4+3]=ok?(d.layer.hatch?.[i]?128:255):0;
     }
     gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,512,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
     this._p30Dirty=false;
   }
   if(pr.u.uP18)gl.uniform1i(pr.u.uP18,13);
   gl.activeTexture(gl.TEXTURE0);
   return result;
 };
 const dispose=proto.dispose;
 proto.dispose=function(...args){
   if(this._p30Tex){this.gl.deleteTexture(this._p30Tex);this._p30Tex=null;}
   return dispose.apply(this,args);
 };
 const init=proto._initGL;
 if(typeof init!=="function")throw new Error("MapEngine._initGL not found");
 proto._initGL=function(...args){
   const glProto=globalThis.WebGL2RenderingContext?.prototype;
   if(!glProto)return init.apply(this,args);
   const original=glProto.shaderSource;
   glProto.shaderSource=function(shader,src){return original.call(this,shader,extendPhase30Shader(src));};
   try{return init.apply(this,args);}
   finally{glProto.shaderSource=original;}
 };
}
