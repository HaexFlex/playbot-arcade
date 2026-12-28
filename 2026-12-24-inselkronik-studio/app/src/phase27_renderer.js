// Phase 27 renderer extension. Pinned Kartenwerk files remain unchanged.
import { MapEngine, OVERLAYS } from "./webgl/map_engine.js";
import { installPhase26Renderer } from "./phase26_renderer.js";

export const PHASE27_OVERLAY_IDS = Object.freeze({culture_dominant:52,religion_dominant:53,ideology_dominant:54,cultural_diversity:55,identity_tension:56,conversion_rate:57});
const NAMES = Object.keys(PHASE27_OVERLAY_IDS);
export const PHASE27_DIMS = Object.freeze({culture_dominant:"culture",religion_dominant:"religion",ideology_dominant:"ideology"});
export const PHASE27_PALETTES = Object.freeze({
  cultural_diversity:[[0.13,0.24,0.39],[0.16,0.62,0.62],[0.96,0.91,0.49]],
  identity_tension:[[0.18,0.29,0.43],[0.85,0.48,0.27],[0.91,0.16,0.27]],
  conversion_rate:[[0.20,0.20,0.38],[0.53,0.37,0.76],[0.98,0.70,0.85]]
});
export const PHASE27_NEUTRAL = [0.50,0.50,0.50];
const ANCHOR = "    // Phase 10: Oekologie-Relief-Modulation";
const vec = c => "vec3(" + c.map(v => v.toFixed(2)).join(", ") + ")";

export function identityColor(dim,id,registry=null){
 if(dim==="ideology")return ["#d8bd89","#79d0c3","#b9a0e8","#f09a80"][id]||"#8b98a5";
 const list=registry?.[dim==="culture"?"cultures":"religions"];
 const c=list?.[id]?.color_index??id;
 const hue=(c*137.508+(dim==="religion"?190:165))%360;
 return "hsl("+hue.toFixed(1)+" 58% "+(c%2?72:62)+"%)";
}
export function colorRGB(color){
 if(color.startsWith("#"))return [1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255);
 const m=color.match(/hsl\(([\d.]+) ([\d.]+)% ([\d.]+)%\)/);
 if(!m)return [...PHASE27_NEUTRAL];
 const h=Number(m[1])/360,s=Number(m[2])/100,l=Number(m[3])/100;
 const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;
 return [h+1/3,h,h-1/3].map(t=>{
   t=(t+1)%1;
   if(t<1/6)return p+(q-p)*6*t;
   if(t<1/2)return q;
   if(t<2/3)return p+(q-p)*(2/3-t)*6;
   return p;
 });
}
export function phase27RGB(d,pid){
 if(!d||!d.populated[pid])return PHASE27_NEUTRAL;
 if(d.categorical)return d.colors[pid]||PHASE27_NEUTRAL;
 const palette=PHASE27_PALETTES[d.name],z=d.values[pid],i=z<.5?0:1,u=z<.5?z*2:(z-.5)*2;
 return palette[i].map((c,k)=>c+(palette[i+1][k]-c)*u);
}

export function extendPhase27Shader(src) {
 if(typeof src!=="string"||!src.includes(ANCHOR)||src.includes("// Phase 27 overlays"))return src;
 const lines=[
  "    // Phase 27 overlays",
  "    if (uOverlay >= 52 && uOverlay <= 57) {",
  "      vec4 d27 = texelFetch(uP18, ivec2(int(min(pid, 511u)), 0), 0);",
  "      vec3 heat27 = d27.w < 0.5 ? vec3(0.50, 0.50, 0.50) : d27.rgb;",
  "      lit = mix(lit * 0.4, heat27 * (0.55 + 0.5 * shade), 0.94);",
  "    }",
  ""
 ];
 return src.replace(ANCHOR,()=>lines.join("\n")+ANCHOR);
}

export function installPhase27Renderer(allLayers=null){
 installPhase26Renderer(allLayers);
 for(const list of [OVERLAYS,allLayers]){
   if(!list)continue;
   for(const n of NAMES)if(!list.includes(n))list.push(n);
 }
 const proto=MapEngine.prototype;
 if(proto.setPhase27OverlayData)return;
 proto.setPhase27OverlayData=function(name,layer){
   if(!NAMES.includes(name))return this;
   this._p27Data={name,layer};
   this._p27Dirty=true;
   return this;
 };
 const bind=proto._p18BindTerrain;
 proto._p18BindTerrain=function(pr){
   const result=bind.call(this,pr);
   if(!NAMES.includes(this.overlay))return result;
   const gl=this.gl;
   gl.activeTexture(gl.TEXTURE13);
   if(!this._p27Tex||!gl.isTexture(this._p27Tex)){
     const tex=gl.createTexture();
     gl.bindTexture(gl.TEXTURE_2D,tex);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,512,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
     this._p27Tex=tex;
     this._p27Dirty=true;
   }
   gl.bindTexture(gl.TEXTURE_2D,this._p27Tex);
   if(this._p27Dirty){
     const data=new Uint8Array(512*4),d=this._p27Data;
     for(let i=0;i<512;i++){
       const ok=Boolean(d&&d.name===this.overlay&&d.layer?.populated[i]);
       const c=ok?phase27RGB(d.layer,i):PHASE27_NEUTRAL;
       for(let k=0;k<3;k++)data[i*4+k]=Math.round(Math.max(0,Math.min(1,c[k]))*255);
       data[i*4+3]=ok?255:0;
     }
     gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,512,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
     this._p27Dirty=false;
   }
   if(pr.u.uP18)gl.uniform1i(pr.u.uP18,13);
   gl.activeTexture(gl.TEXTURE0);
   return result;
 };
 const dispose=proto.dispose;
 proto.dispose=function(...args){
   if(this._p27Tex){this.gl.deleteTexture(this._p27Tex);this._p27Tex=null;}
   return dispose.apply(this,args);
 };
 const init=proto._initGL;
 if(typeof init!=="function")throw new Error("MapEngine._initGL not found");
 proto._initGL=function(...args){
   const glProto=globalThis.WebGL2RenderingContext?.prototype;
   if(!glProto)return init.apply(this,args);
   const original=glProto.shaderSource;
   glProto.shaderSource=function(shader,src){return original.call(this,shader,extendPhase27Shader(src));};
   try{return init.apply(this,args);}
   finally{glProto.shaderSource=original;}
 };
}
