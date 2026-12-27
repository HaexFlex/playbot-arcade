// Phase 26 renderer extension. Pinned Kartenwerk files remain unchanged.
import { MapEngine, OVERLAYS } from "./webgl/map_engine.js";
import { installPhase25Renderer } from "./phase25_renderer.js";

export const PHASE26_OVERLAY_IDS = Object.freeze({age_youth:47, age_elderly:48, natural_growth:49, net_migration_cohorts:50, labor_availability:51});
const NAMES = Object.keys(PHASE26_OVERLAY_IDS);
const DIVERGING = [[0.85,0.25,0.22],[0.93,0.90,0.76],[0.10,0.48,0.78]];
export const PHASE26_PALETTES = Object.freeze({
  age_youth:[[0.12,0.25,0.38],[0.20,0.65,0.55],[0.96,0.88,0.35]],
  age_elderly:[[0.15,0.25,0.40],[0.57,0.38,0.68],[0.98,0.76,0.55]],
  natural_growth:DIVERGING,
  net_migration_cohorts:DIVERGING,
  labor_availability:[[0.30,0.18,0.32],[0.20,0.55,0.65],[0.65,0.92,0.55]]
});
export const PHASE26_NEUTRAL = [0.50,0.50,0.50];
const ANCHOR = "    // Phase 10: Oekologie-Relief-Modulation";
const vec = c => "vec3(" + c.map(v => v.toFixed(2)).join(", ") + ")";

export function extendPhase26Shader(src) {
  if (typeof src !== "string" || !src.includes(ANCHOR) || src.includes("// Phase 26 overlays")) return src;
  const lines = [
    "    // Phase 26 overlays",
    "    if (uOverlay >= 47 && uOverlay <= 51) {",
    "      vec4 d26 = texelFetch(uP18, ivec2(int(min(pid, 511u)), 0), 0);",
    "      vec3 heat26;",
    ...NAMES.map((n,i) => "      " + (i ? "else if" : "if") + " (uOverlay == " + PHASE26_OVERLAY_IDS[n] + ") heat26 = ramp3(" +
      PHASE26_PALETTES[n].map(vec).join(", ") + ", d26.x);"),
    "      else heat26 = vec3(0.5);",
    "      if (d26.y < 0.5) heat26 = vec3(0.50, 0.50, 0.50);",
    "      lit = mix(lit * 0.4, heat26 * (0.55 + 0.5 * shade), 0.94);",
    "    }",
    ""
  ];
  return src.replace(ANCHOR, () => lines.join("\n") + ANCHOR);
}

export function installPhase26Renderer(allLayers = null) {
  installPhase25Renderer(allLayers);
  for (const list of [OVERLAYS, allLayers]) {
    if (!list) continue;
    for (const n of NAMES) if (!list.includes(n)) list.push(n);
  }
  const proto = MapEngine.prototype;
  if (proto.setPhase26OverlayData) return;

  proto.setPhase26OverlayData = function(name, values, populated) {
    if (!NAMES.includes(name)) return this;
    this._p26Data = {name, values:Float32Array.from(values || []), populated:Array.from(populated || [], Boolean)};
    this._p26Dirty = true;
    return this;
  };

  const bind = proto._p18BindTerrain;
  proto._p18BindTerrain = function(pr) {
    const result = bind.call(this, pr);
    if (!NAMES.includes(this.overlay)) return result;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE13);
    if (!this._p26Tex || !gl.isTexture(this._p26Tex)) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this._p26Tex = tex;
      this._p26Dirty = true;
    }
    gl.bindTexture(gl.TEXTURE_2D, this._p26Tex);
    if (this._p26Dirty) {
      const data = new Uint8Array(512 * 4);
      const d = this._p26Data;
      for (let i = 0; i < 512; i++) {
        const v = d?.values[i];
        const ok = Boolean(d && d.name === this.overlay && d.populated[i] && Number.isFinite(v));
        data[i*4] = ok ? Math.round(Math.max(0,Math.min(1,v))*255) : 128;
        data[i*4+1] = ok ? 255 : 0;
        data[i*4+3] = 255;
      }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
      this._p26Dirty = false;
    }
    if (pr.u.uP18) gl.uniform1i(pr.u.uP18, 13);
    gl.activeTexture(gl.TEXTURE0);
    return result;
  };

  const dispose = proto.dispose;
  proto.dispose = function(...args) {
    if (this._p26Tex) { this.gl.deleteTexture(this._p26Tex); this._p26Tex = null; }
    return dispose.apply(this,args);
  };

  const init = proto._initGL;
  if (typeof init !== "function") throw new Error("MapEngine._initGL not found");
  proto._initGL = function(...args) {
    const glProto = globalThis.WebGL2RenderingContext?.prototype;
    if (!glProto) return init.apply(this,args);
    const original = glProto.shaderSource;
    glProto.shaderSource = function(shader,src) {
      return original.call(this,shader,extendPhase26Shader(src));
    };
    try { return init.apply(this,args); }
    finally { glProto.shaderSource = original; }
  };
}
