// Phase 28 renderer extension. Pinned Kartenwerk files remain unchanged.
import { MapEngine, OVERLAYS } from "./webgl/map_engine.js";
import { installPhase27Renderer, colorRGB } from "./phase27_renderer.js";

export const PHASE28_OVERLAY_IDS = Object.freeze({tech_selected:58,knowledge_level:59,knowledge_epoch:60,knowledge_archive:61,knowledge_loss:62,knowledge_gap:63});
const NAMES = Object.keys(PHASE28_OVERLAY_IDS);
export const PHASE28_EPOCH_COLORS=Object.freeze(["#6d8fb3","#55b9a8","#d8c46a","#ed9a58","#d77fc4"]);
export const PHASE28_PALETTES = Object.freeze({
  tech_selected:[[0.12,0.22,0.38],[0.13,0.57,0.64],[0.83,0.96,0.57]],
  knowledge_level:[[0.15,0.19,0.40],[0.36,0.43,0.78],[0.96,0.86,0.55]],
  knowledge_archive:[[0.23,0.20,0.16],[0.62,0.46,0.25],[0.98,0.88,0.62]],
  knowledge_loss:[[0.18,0.27,0.36],[0.76,0.39,0.28],[0.96,0.20,0.24]],
  knowledge_gap:[[0.88,0.36,0.25],[0.88,0.86,0.76],[0.16,0.55,0.78]]
});
export const PHASE28_NEUTRAL = [0.50,0.50,0.50];
const ANCHOR = "    // Phase 10: Oekologie-Relief-Modulation";
const vec = c => "vec3(" + c.map(v => v.toFixed(2)).join(", ") + ")";

export function phase28RGB(d,pid){
 if(!d||!d.populated[pid])return PHASE28_NEUTRAL;
 if(d.categorical)return d.colors[pid]||PHASE28_NEUTRAL;
 const palette=PHASE28_PALETTES[d.name],z=d.values[pid],i=z<.5?0:1,u=z<.5?z*2:(z-.5)*2;
 return palette[i].map((c,k)=>c+(palette[i+1][k]-c)*u);
}

export function extendPhase28Shader(src) {
 if(typeof src!=="string"||!src.includes(ANCHOR)||src.includes("// Phase 28 overlays"))return src;
 const lines=[
  "    // Phase 28 overlays",
  "    if (uOverlay >= 58 && uOverlay <= 63) {",
  "      vec4 d28 = texelFetch(uP18, ivec2(int(min(pid, 511u)), 0), 0);",
  "      vec3 heat28 = d28.w < 0.5 ? vec3(0.50, 0.50, 0.50) : d28.rgb;",
  "      lit = mix(lit * 0.4, heat28 * (0.55 + 0.5 * shade), 0.94);",
  "    }",
  ""
 ];
 return src.replace(ANCHOR,()=>lines.join("\n")+ANCHOR);
}

export function installPhase28Renderer(allLayers=null){
 installPhase27Renderer(allLayers);
 for(const list of [OVERLAYS,allLayers]){
   if(!list)continue;
   for(const n of NAMES)if(!list.includes(n))list.push(n);
 }
 const proto=MapEngine.prototype;
 if(proto.setPhase28OverlayData)return;
 proto.setPhase28OverlayData=function(name,layer){
   if(!NAMES.includes(name))return this;
   this._p28Data={name,layer};
   this._p28Dirty=true;
   return this;
 };
 const bind=proto._p18BindTerrain;
 proto._p18BindTerrain=function(pr){
   const result=bind.call(this,pr);
   if(!NAMES.includes(this.overlay))return result;
   const gl=this.gl;
   gl.activeTexture(gl.TEXTURE13);
   if(!this._p28Tex||!gl.isTexture(this._p28Tex)){
     const tex=gl.createTexture();
     gl.bindTexture(gl.TEXTURE_2D,tex);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,512,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
     this._p28Tex=tex;
     this._p28Dirty=true;
   }
   gl.bindTexture(gl.TEXTURE_2D,this._p28Tex);
   if(this._p28Dirty){
     const data=new Uint8Array(512*4),d=this._p28Data;
     for(let i=0;i<512;i++){
       const ok=Boolean(d&&d.name===this.overlay&&d.layer?.populated[i]);
       const c=ok?phase28RGB(d.layer,i):PHASE28_NEUTRAL;
       for(let k=0;k<3;k++)data[i*4+k]=Math.round(Math.max(0,Math.min(1,c[k]))*255);
       data[i*4+3]=ok?255:0;
     }
     gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,512,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
     this._p28Dirty=false;
   }
   if(pr.u.uP18)gl.uniform1i(pr.u.uP18,13);
   gl.activeTexture(gl.TEXTURE0);
   return result;
 };
 const dispose=proto.dispose;
 proto.dispose=function(...args){
   if(this._p28Tex){this.gl.deleteTexture(this._p28Tex);this._p28Tex=null;}
   return dispose.apply(this,args);
 };
 const init=proto._initGL;
 if(typeof init!=="function")throw new Error("MapEngine._initGL not found");
 proto._initGL=function(...args){
   const glProto=globalThis.WebGL2RenderingContext?.prototype;
   if(!glProto)return init.apply(this,args);
   const original=glProto.shaderSource;
   glProto.shaderSource=function(shader,src){return original.call(this,shader,extendPhase28Shader(src));};
   try{return init.apply(this,args);}
   finally{glProto.shaderSource=original;}
 };
}
