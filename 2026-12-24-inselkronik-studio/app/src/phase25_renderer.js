// Phase 25 renderer extension. Keeps the pinned Kartenwerk map engine and shaders byte-identical.
import { MapEngine, OVERLAYS } from "./webgl/map_engine.js";
import { PHASE25_OVERLAY_IDS, PHASE25_PALETTES } from "./phase25_overlays.js";

const NAMES = Object.keys(PHASE25_OVERLAY_IDS);
const ANCHOR = "    // Phase 10: Oekologie-Relief-Modulation";
const vec = c => "vec3(" + c.map(v => v.toFixed(2)).join(", ") + ")";

export function extendPhase25Shader(src) {
  if (typeof src !== "string" || !src.includes(ANCHOR) || src.includes("// Phase 25 overlays")) return src;
  const lines = [
    "    // Phase 25 overlays",
    "    if (uOverlay >= 44 && uOverlay <= 46) {",
    "      vec4 d25 = texelFetch(uP18, ivec2(int(min(pid, 511u)), 0), 0);",
    "      vec3 heat25;",
    ...NAMES.map((n, i) => "      " + (i ? "else if" : "if") + " (uOverlay == " + PHASE25_OVERLAY_IDS[n] + ") heat25 = ramp3(" +
      PHASE25_PALETTES[n].map(vec).join(", ") + ", d25." + "xyz"[i] + ");"),
    "      else heat25 = vec3(0.0);",
    "      lit = mix(lit * 0.4, heat25 * (0.55 + 0.5 * shade), 0.94);",
    "    }",
    ""
  ];
  return src.replace(ANCHOR, () => lines.join("\n") + ANCHOR);
}

export function installPhase25Renderer(allLayers = null) {
  for (const list of [OVERLAYS, allLayers]) {
    if (!list) continue;
    for (const n of NAMES) if (!list.includes(n)) list.push(n);
  }
  const proto = MapEngine.prototype;
  if (proto.setPhase25OverlayData) return;

  proto.setPhase25OverlayData = function (name, values) {
    if (!NAMES.includes(name)) return this;
    if (!this._p25Data) this._p25Data = {};
    this._p25Data[name] = Float32Array.from(values || []);
    this._p25Dirty = true;
    return this;
  };

  const bind = proto._p18BindTerrain;
  proto._p18BindTerrain = function (pr) {
    const result = bind.call(this, pr);
    if (!NAMES.includes(this.overlay)) return result;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE13);
    if (!this._p25Tex || !gl.isTexture(this._p25Tex)) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this._p25Tex = t;
      this._p25Dirty = true;
    }
    gl.bindTexture(gl.TEXTURE_2D, this._p25Tex);
    if (this._p25Dirty) {
      const data = new Uint8Array(512 * 4);
      for (let i = 0; i < 512; i++) {
        NAMES.forEach((n, c) => {
          const v = this._p25Data?.[n]?.[i] ?? 0;
          data[i * 4 + c] = Math.round(Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0)) * 255);
        });
        data[i * 4 + 3] = 255;
      }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
      this._p25Dirty = false;
    }
    if (pr.u.uP18) gl.uniform1i(pr.u.uP18, 13);
    gl.activeTexture(gl.TEXTURE0);
    return result;
  };

  const dispose = proto.dispose;
  proto.dispose = function (...args) {
    if (this._p25Tex) { this.gl.deleteTexture(this._p25Tex); this._p25Tex = null; }
    return dispose.apply(this, args);
  };

  // Extend only the terrain shader while the map engine initializes its WebGL programs.
  const init = proto._initGL;
  if (typeof init !== "function") throw new Error("MapEngine._initGL not found");
  proto._initGL = function (...args) {
    const glProto = globalThis.WebGL2RenderingContext?.prototype;
    if (!glProto) return init.apply(this, args);
    const original = glProto.shaderSource;
    glProto.shaderSource = function (shader, src) {
      return original.call(this, shader, extendPhase25Shader(src));
    };
    try { return init.apply(this, args); }
    finally { glProto.shaderSource = original; }
  };
}
