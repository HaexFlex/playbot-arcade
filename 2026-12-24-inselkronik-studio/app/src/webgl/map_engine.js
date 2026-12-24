// map_engine.js — WebGL2 3D MapEngine für Inselkronik Studio (adaptiert aus Kartenwerk, 11 Layer, 400+ Provinzen, 0 Eszett)
import { TERRAIN_VS, TERRAIN_FS, OCEAN_VS, OCEAN_FS, RIBBON_VS, RIBBON_FS, INST_VS, INST_FS, CLOUD_VS, CLOUD_FS } from "./shaders.js";
import { OrbitalCamera, raymarchHeight, rayPlane, projectPoint } from "./camera.js";

const N = 256;
const VSCALE = 1.65;
const SEA_Y = 0.0;
const LAND_TRADE_LIFT = 1.35; // Welt-Einheiten über dem Relief (vorher 0.45)
const PROV_TEX_W = 512;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Phase 2: Grafik-Qualitätsstufen
export const QUALITY_PRESETS = {
  low:    { dprCap: 1.0,  waterDetail: 0.15, cloudShadow: 0.0, ao: 0.45, pulseDetail: 0.25, tradeBase: 0.55, cityDensity: 0.45, armyDetail: 0.5,  wakeScale: 0.7 },
  medium: { dprCap: 1.25, waterDetail: 0.55, cloudShadow: 0.5, ao: 0.8,  pulseDetail: 0.6,  tradeBase: 0.7,  cityDensity: 0.72, armyDetail: 0.75, wakeScale: 0.85 },
  high:   { dprCap: 1.5,  waterDetail: 0.85, cloudShadow: 1.0, ao: 1.0,  pulseDetail: 1.0,  tradeBase: 0.85, cityDensity: 1.0,  armyDetail: 1.0,  wakeScale: 1.0 },
  ultra:  { dprCap: 2.0,  waterDetail: 1.0,  cloudShadow: 1.0, ao: 1.15, pulseDetail: 1.0,  tradeBase: 0.9,  cityDensity: 1.2,  armyDetail: 1.0,  wakeScale: 1.25 },
};
export const SEASONS = ["spring", "summer", "autumn", "winter"];
const SEASON_ALIASES = { spring: 0, summer: 1, autumn: 2, fall: 2, winter: 3, fruehling: 0, sommer: 1, herbst: 2 };
export function seasonIndex(v) {
  if (v === null || v === undefined || v === "auto") return -1;
  if (typeof v === "number" && isFinite(v)) return ((Math.round(v) % 4) + 4) % 4;
  const k = String(v).toLowerCase();
  if (k in SEASON_ALIASES) return SEASON_ALIASES[k];
  const n = parseInt(k, 10);
  return isFinite(n) ? ((n % 4) + 4) % 4 : -1;
}
function crisisCode(v) {
  if (v === null || v === undefined || v === false || v === 0 || v === "none") return 0;
  if (v === 2 || v === "plague" || v === "seuche") return 2;
  if (typeof v === "object") return v.plague || v.hasPlague ? 2 : (v.famine || v.hasFamine || v.crisis ? 1 : 0);
  return 1;
}
function provinceCrisis(pr) {
  if (!pr) return 0;
  if (pr.hasPlague || pr.plague) return 2;
  if (pr.hasFamine || pr.famine) return 1;
  return crisisCode(pr.crisis);
}

export const OVERLAYS = [
  "terrain",
  "politics",
  "economy",
  "trade",
  "prices",
  "population",
  "culture",
  "unrest",
  "military",
  "ideology",
  "fertility",
];

export const EPOCHS = {
  antiquity: {
    sunAz: 42, sunEl: 46,
    sun: [1.14, 1.00, 0.80], sky: [0.66, 0.78, 0.90], ground: [0.40, 0.34, 0.25],
    fog: [0.76, 0.83, 0.89], fogDensity: 0.00058, tint: [1.03, 1.00, 0.94],
    clouds: 0.28, deep: [0.05, 0.16, 0.27], shallow: [0.16, 0.56, 0.58],
    wall: [0.92, 0.88, 0.80], roof: [0.78, 0.42, 0.26], accent: [0.85, 0.72, 0.42],
  },
  medieval: {
    sunAz: 52, sunEl: 38,
    sun: [1.06, 0.98, 0.88], sky: [0.60, 0.72, 0.85], ground: [0.32, 0.32, 0.26],
    fog: [0.68, 0.75, 0.83], fogDensity: 0.00068, tint: [0.99, 1.00, 1.00],
    clouds: 0.46, deep: [0.04, 0.13, 0.22], shallow: [0.14, 0.46, 0.48],
    wall: [0.82, 0.78, 0.70], roof: [0.58, 0.32, 0.22], accent: [0.52, 0.50, 0.46],
  },
  industrial: {
    sunAz: 62, sunEl: 32,
    sun: [1.00, 0.91, 0.78], sky: [0.56, 0.63, 0.70], ground: [0.30, 0.27, 0.23],
    fog: [0.64, 0.66, 0.68], fogDensity: 0.00084, tint: [0.98, 0.96, 0.92],
    clouds: 0.60, deep: [0.04, 0.11, 0.18], shallow: [0.14, 0.38, 0.40],
    wall: [0.66, 0.44, 0.36], roof: [0.28, 0.30, 0.34], accent: [0.26, 0.26, 0.28],
  },
  modern: {
    sunAz: 36, sunEl: 54,
    sun: [1.08, 1.06, 1.04], sky: [0.64, 0.80, 0.96], ground: [0.34, 0.36, 0.38],
    fog: [0.74, 0.84, 0.94], fogDensity: 0.00050, tint: [1.00, 1.01, 1.03],
    clouds: 0.26, deep: [0.04, 0.14, 0.24], shallow: [0.12, 0.50, 0.56],
    wall: [0.78, 0.82, 0.86], roof: [0.34, 0.40, 0.46], accent: [0.46, 0.66, 0.82],
  },
};

function rgbArrToFloat(rgb) {
  if (Array.isArray(rgb)) {
    return rgb[0] > 1 || rgb[1] > 1 || rgb[2] > 1
      ? [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255]
      : [rgb[0], rgb[1], rgb[2]];
  }
  if (typeof rgb === "string" && rgb.startsWith("#")) {
    const n = parseInt(rgb.slice(1), 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  return [0.55, 0.55, 0.55];
}

// ------------------------------------------------------------------ Mesh-Baukasten
class MeshBuilder {
  constructor() { this.v = []; this.i = []; }
  vert(p, n, part) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], part); return this.v.length / 7 - 1; }
  quad(a, b, c, d, n, part) {
    const i0 = this.vert(a, n, part), i1 = this.vert(b, n, part), i2 = this.vert(c, n, part), i3 = this.vert(d, n, part);
    this.i.push(i0, i1, i2, i0, i2, i3);
  }
  tri(a, b, c, n, part) { const i0 = this.vert(a, n, part), i1 = this.vert(b, n, part), i2 = this.vert(c, n, part); this.i.push(i0, i1, i2); }
  box(x0, y0, z0, x1, y1, z1, part, top = true, bottom = false) {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], part);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], part);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], part);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], part);
    if (top) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], part);
    if (bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], part);
  }
  gableRoof(x0, x1, z0, z1, y, rh, part, gablePart = 0) {
    const zm = (z0 + z1) * 0.5, hz = (z1 - z0) * 0.5;
    const nl = Math.hypot(hz, rh);
    const n1 = [0, hz / nl, rh / nl], n2 = [0, hz / nl, -rh / nl];
    this.quad([x0, y, z1], [x1, y, z1], [x1, y + rh, zm], [x0, y + rh, zm], n1, part);
    this.quad([x1, y, z0], [x0, y, z0], [x0, y + rh, zm], [x1, y + rh, zm], n2, part);
    this.tri([x0, y, z0], [x0, y, z1], [x0, y + rh, zm], [-1, 0, 0], gablePart);
    this.tri([x1, y, z1], [x1, y, z0], [x1, y + rh, zm], [1, 0, 0], gablePart);
  }
  pyramid(x0, x1, z0, z1, y, rh, part) {
    const xm = (x0 + x1) * 0.5, zm = (z0 + z1) * 0.5;
    const apex = [xm, y + rh, zm];
    const face = (a, b) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = apex[0] - a[0], vy = apex[1] - a[1], vz = apex[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      this.tri(a, b, apex, [nx / l, ny / l, nz / l], part);
    };
    face([x0, y, z1], [x1, y, z1]); face([x1, y, z1], [x1, y, z0]);
    face([x1, y, z0], [x0, y, z0]); face([x0, y, z0], [x0, y, z1]);
  }
  cylinder(cx, cz, r, y0, y1, seg, part, topPart = part) {
    for (let k = 0; k < seg; k++) {
      const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
      const am = (a0 + a1) * 0.5;
      const n = [Math.cos(am), 0, Math.sin(am)];
      const x0 = cx + Math.cos(a0) * r, z0 = cz + Math.sin(a0) * r;
      const x1 = cx + Math.cos(a1) * r, z1 = cz + Math.sin(a1) * r;
      this.quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], n, part);
      this.tri([cx, y1, cz], [x0, y1, z0], [x1, y1, z1], [0, 1, 0], topPart);
    }
  }
  data() { return { vertices: new Float32Array(this.v), indices: new Uint16Array(this.i) }; }
}

function meshHouse() { const m = new MeshBuilder(); m.box(-0.5, 0, -0.4, 0.5, 0.62, 0.4, 0); m.gableRoof(-0.5, 0.5, -0.4, 0.4, 0.62, 0.42, 1); return m.data(); }
function meshTownhouse() { const m = new MeshBuilder(); m.box(-0.42, 0, -0.38, 0.42, 1.15, 0.38, 0); m.gableRoof(-0.42, 0.42, -0.38, 0.38, 1.15, 0.36, 1); m.box(0.18, 1.1, -0.2, 0.30, 1.62, -0.08, 2); return m.data(); }
function meshTower() {
  const m = new MeshBuilder();
  m.box(-0.36, 0, -0.36, 0.36, 1.75, 0.36, 5);
  m.box(-0.44, 1.65, -0.44, 0.44, 1.85, 0.44, 5);
  m.pyramid(-0.42, 0.42, -0.42, 0.42, 1.85, 0.85, 1);
  return m.data();
}
function meshKeep() {
  const m = new MeshBuilder();
  m.box(-0.85, 0, -0.75, 0.85, 1.25, 0.75, 5);
  for (const [sx, sz] of [[-0.8, -0.7], [0.8, -0.7], [-0.8, 0.7], [0.8, 0.7]]) {
    m.box(sx - 0.24, 0, sz - 0.24, sx + 0.24, 1.75, sz + 0.24, 5);
    m.pyramid(sx - 0.28, sx + 0.28, sz - 0.28, sz + 0.28, 1.75, 0.55, 1);
  }
  m.box(-0.42, 1.25, -0.42, 0.42, 2.25, 0.42, 5);
  m.pyramid(-0.46, 0.46, -0.46, 0.46, 2.25, 0.75, 1);
  return m.data();
}
function meshModern() { const m = new MeshBuilder(); m.box(-0.4, 0, -0.4, 0.4, 2.2, 0.4, 0); m.box(-0.42, 2.2, -0.42, 0.42, 2.3, 0.42, 2); m.box(-0.15, 2.3, -0.15, 0.15, 2.55, 0.15, 2); return m.data(); }
function meshIndustrial() { const m = new MeshBuilder(); m.box(-0.7, 0, -0.45, 0.7, 0.8, 0.45, 0); m.gableRoof(-0.7, 0.7, -0.45, 0.45, 0.8, 0.3, 1); m.box(0.35, 0.8, -0.25, 0.52, 2.1, -0.08, 2); return m.data(); }
function meshTemple() {
  const m = new MeshBuilder();
  m.box(-0.85, 0, -0.58, 0.85, 0.22, 0.58, 5);
  m.box(-0.62, 0.22, -0.36, 0.62, 0.95, 0.36, 0);
  for (let i = -3; i <= 3; i++) {
    m.box(i * 0.24 - 0.05, 0.22, 0.46, i * 0.24 + 0.05, 0.98, 0.54, 0);
    m.box(i * 0.24 - 0.05, 0.22, -0.54, i * 0.24 + 0.05, 0.98, -0.46, 0);
  }
  m.gableRoof(-0.86, 0.86, -0.58, 0.58, 0.98, 0.42, 1);
  return m.data();
}
function meshPier() {
  const m = new MeshBuilder();
  m.box(-0.32, 0.15, 0, 0.32, 0.28, 1.0, 3);
  for (const z of [0.15, 0.5, 0.85]) for (const x of [-0.26, 0.26]) m.box(x - 0.05, -0.6, z - 0.05, x + 0.05, 0.34, z + 0.05, 3);
  return m.data();
}
function meshWarehouse() { const m = new MeshBuilder(); m.box(-0.5, 0, -0.35, 0.5, 0.55, 0.35, 3); m.gableRoof(-0.5, 0.5, -0.35, 0.35, 0.55, 0.3, 1, 3); return m.data(); }
function meshShip() {
  const m = new MeshBuilder();
  m.box(-0.32, 0.0, -0.82, 0.32, 0.38, 0.62, 3);
  m.quad([-0.32, 0.0, 0.62], [0, 0.12, 1.18], [0, 0.44, 1.15], [-0.32, 0.38, 0.62], [-0.7, 0.1, 0.7], 3);
  m.quad([0.32, 0.0, 0.62], [0.32, 0.38, 0.62], [0, 0.44, 1.15], [0, 0.12, 1.18], [0.7, 0.1, 0.7], 3);
  m.tri([-0.32, 0.38, 0.62], [0.32, 0.38, 0.62], [0, 0.44, 1.15], [0, 1, 0], 3);
  m.box(-0.30, 0.38, -0.82, 0.30, 0.62, -0.36, 3);
  m.box(-0.04, 0.38, -0.02, 0.04, 1.92, 0.06, 3);
  m.box(-0.58, 1.62, 0.04, 0.58, 1.68, 0.10, 3);
  m.quad([-0.55, 0.66, 0.09], [0.55, 0.66, 0.09], [0.55, 1.62, 0.09], [-0.55, 1.62, 0.09], [0, 0, 1], 4);
  m.quad([0.55, 0.66, 0.06], [-0.55, 0.66, 0.06], [-0.55, 1.62, 0.06], [0.55, 1.62, 0.06], [0, 0, -1], 4);
  m.quad([0, 1.72, 0.02], [0.52, 1.78, 0.02], [0.52, 1.92, 0.02], [0, 1.92, 0.02], [0, 0, 1], 6);
  return m.data();
}
function meshCart() {
  const m = new MeshBuilder();
  m.box(-0.24, 0.16, -0.38, 0.24, 0.40, 0.38, 3);
  m.box(-0.22, 0.40, -0.34, 0.22, 0.68, 0.34, 4);
  for (const sx of [-0.27, 0.27]) for (const sz of [-0.24, 0.24]) m.box(sx - 0.04, 0, sz - 0.12, sx + 0.04, 0.24, sz + 0.12, 3);
  return m.data();
}
function meshSoldier() {
  const m = new MeshBuilder();
  m.box(-0.14, 0, -0.10, 0.14, 0.42, 0.10, 6);
  m.box(-0.10, 0.42, -0.09, 0.10, 0.60, 0.09, 0);
  m.box(0.14, 0.12, -0.02, 0.19, 1.08, 0.03, 3);
  return m.data();
}
function meshBanner() {
  const m = new MeshBuilder();
  // Phase 2: höheres Feldzeichen mit Wimpelspitze und Querholz, damit Armeen auf Distanz lesbar sind
  m.box(-0.035, 0, -0.035, 0.035, 2.6, 0.035, 3);
  m.box(-0.05, 2.5, -0.05, 0.42, 2.58, 0.05, 3);
  m.quad([0.035, 1.62, 0], [1.25, 1.70, 0], [1.25, 2.50, 0], [0.035, 2.56, 0], [0, 0, 1], 6);
  m.quad([1.25, 1.70, -0.01], [0.035, 1.62, -0.01], [0.035, 2.56, -0.01], [1.25, 2.50, -0.01], [0, 0, -1], 6);
  m.tri([1.25, 1.70, 0], [1.62, 2.10, 0], [1.25, 2.50, 0], [0, 0, 1], 6);
  m.tri([1.62, 2.10, -0.01], [1.25, 1.70, -0.01], [1.25, 2.50, -0.01], [0, 0, -1], 6);
  return m.data();
}

// ------------------------------------------------------------------ GL-Helfer
function compile(gl, type, src, name) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error("Shader " + name + ": " + log);
  }
  return sh;
}

function program(gl, vs, fs, name) {
  const p = gl.createProgram();
  const s1 = compile(gl, gl.VERTEX_SHADER, vs, name + " VS");
  const s2 = compile(gl, gl.FRAGMENT_SHADER, fs, name + " FS");
  gl.attachShader(p, s1); gl.attachShader(p, s2); gl.linkProgram(p);
  gl.deleteShader(s1); gl.deleteShader(s2);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("Link " + name + ": " + gl.getProgramInfoLog(p));
  const u = {};
  const cnt = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < cnt; i++) {
    const info = gl.getActiveUniform(p, i);
    u[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}

function prepPolyline(pts) {
  if (!pts || pts.length < 2) return { pts: pts || [[0, 0], [0, 0]], cum: [0, 0], length: 0.001 };
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, length: cum[cum.length - 1] || 0.001 };
}

function samplePolyline(pl, s) {
  s = clamp(s, 0, pl.length);
  const c = pl.cum, pts = pl.pts;
  let lo = 0, hi = c.length - 2;
  while (lo < hi) { const m = (lo + hi) >> 1; if (c[m + 1] < s) lo = m + 1; else hi = m; }
  const seg = c[lo + 1] - c[lo] || 1e-6;
  const t = (s - c[lo]) / seg;
  const a = pts[lo], b = pts[lo + 1];
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  return { x: a[0] + dx * t, z: a[1] + dz * t, tx: dx / l, tz: dz / l };
}

// ------------------------------------------------------------------ MapEngine
export class MapEngine {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.options = options;
    this.gl = canvas.getContext("webgl2", {
      antialias: true,
      alpha: false,
      depth: true,
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? true,
      powerPreference: "high-performance",
    });
    if (!this.gl) throw new Error("WebGL2 nicht verfügbar");
    this.gl.getExtension("EXT_color_buffer_float");

    this.camera = new OrbitalCamera(options.camera);
    this.overlay = options.overlay ?? "politics";
    this.epoch = options.epoch ?? "antiquity";
    this.time = 0;
    this.animTime = 0;
    this.speed = 1;
    this.paused = false;
    this.hoverProv = -1;
    this.selProv = -1;
    // Phase 2
    this.quality = QUALITY_PRESETS[options.quality] ? options.quality : "high";
    this.seasonMode = "auto";
    this.seasonAuto = 0;
    this.seasonValue = 0;
    this.seasonTarget = 0;
    this.tick = null;
    this.sunOverride = null;
    this.nationHighlight = !!options.nationHighlight;
    this.crisisEnabled = options.crises !== false;
    this.tradePulses = options.tradePulses ?? "subtle"; // 'off' | 'subtle' | 'full'
    this.crisisOverride = null;
    this.hoverInfo = null;
    this.world = null;
    this.frame = null;
    this.keys = {};
    this.stats = {
      rendererMode: "webgl2",
      fps: 0,
      frameMs: 0,
      cpuMs: 0,
      drawCalls: 0,
      triangles: 0,
      instances: 0,
      frames: 0,
    };
    this._frameTimes = [];
    this.onHover = options.onHover || null;
    this.onSelect = options.onSelect || null;
    this.onStats = options.onStats || null;
    this.onFrame = options.onFrame || null;
    this.onOverlayChange = options.onOverlayChange || null;
    this.resources = [];
    this.contextLost = false;
    this._hoverPending = null;
    this._drag = null;

    this._initGL();
    this._bindInput();
    this.resize();
    this._startLoop();
  }

  _initGL() {
    const gl = this.gl;
    this.prog = {
      terrain: program(gl, TERRAIN_VS, TERRAIN_FS, "terrain"),
      ocean: program(gl, OCEAN_VS, OCEAN_FS, "ocean"),
      ribbon: program(gl, RIBBON_VS, RIBBON_FS, "ribbon"),
      inst: program(gl, INST_VS, INST_FS, "inst"),
      cloud: program(gl, CLOUD_VS, CLOUD_FS, "cloud"),
    };

    // Terrain 256x256 Gitter
    const verts = new Float32Array(N * N * 2);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = (y * N + x) * 2;
      verts[k] = x; verts[k + 1] = y;
    }
    const idx = new Uint32Array((N - 1) * (N - 1) * 6);
    let p = 0;
    for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) {
      const a = y * N + x, b = a + 1, c = a + N, d = c + 1;
      idx[p++] = a; idx[p++] = c; idx[p++] = b;
      idx[p++] = b; idx[p++] = c; idx[p++] = d;
    }
    this.terrainVAO = gl.createVertexArray();
    gl.bindVertexArray(this.terrainVAO);
    this._buffer(gl.ARRAY_BUFFER, verts);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this._buffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    this.terrainIndexCount = idx.length;

    const makePlane = (size) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      this._buffer(gl.ARRAY_BUFFER, new Float32Array([-size, -size, size, -size, -size, size, size, size]));
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      return vao;
    };
    this.oceanVAO = makePlane(980);
    this.cloudVAO = makePlane(980);
    gl.bindVertexArray(null);

    this.meshes = {};
    const defs = {
      house: meshHouse(), townhouse: meshTownhouse(), tower: meshTower(), keep: meshKeep(),
      modern: meshModern(), industrial: meshIndustrial(), temple: meshTemple(),
      pier: meshPier(), warehouse: meshWarehouse(), ship: meshShip(),
      cart: meshCart(), soldier: meshSoldier(), banner: meshBanner(),
    };
    for (const [k, d] of Object.entries(defs)) this.meshes[k] = this._createInstancedMesh(d);
    this.ribbons = { roads: null, tradeSea: null, tradeLand: null, wakes: null };
    gl.polygonOffset(-1, -1);
  }

  _buffer(target, data, usage = this.gl.STATIC_DRAW) {
    const gl = this.gl;
    const b = gl.createBuffer();
    this.resources.push({ type: "buffer", obj: b });
    gl.bindBuffer(target, b);
    gl.bufferData(target, data, usage);
    return b;
  }

  _createInstancedMesh(d) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    this._buffer(gl.ARRAY_BUFFER, d.vertices);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
    this._buffer(gl.ELEMENT_ARRAY_BUFFER, d.indices);
    const inst = gl.createBuffer();
    this.resources.push({ type: "buffer", obj: inst });
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    gl.bufferData(gl.ARRAY_BUFFER, 48, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 3; k++) {
      gl.enableVertexAttribArray(3 + k);
      gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, 48, k * 16);
      gl.vertexAttribDivisor(3 + k, 1);
    }
    gl.bindVertexArray(null);
    return { vao, inst, count: d.indices.length, triangles: d.indices.length / 3, instances: 0, cap: 1 };
  }

  _uploadInstances(mesh, data) {
    const gl = this.gl;
    mesh.instances = data.length / 12;
    if (!mesh.instances) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.inst);
    if (mesh.instances > mesh.cap) {
      mesh.cap = Math.max(mesh.instances, mesh.cap * 2);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.cap * 48, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
  }

  // ------------------------------------------------ Welt laden & inkrementell aktualisieren
  loadWorld(world, geometryChanged = true) {
    this.world = world;
    this.roadLines = (world.roads || []).map((r) => prepPolyline(r.points));
    this.seaLines = (world.seaRoutes || []).map((r) => prepPolyline(r.points));
    this.landTradeLines = (world.landRoutes || world.roads || []).map((r) => prepPolyline(r.points));
    if (geometryChanged || !this.tex || !this.tex.height) {
      this._epochBuilt = null;
      this._uploadWorld();
      if (this.selProv >= world.provinces.length) this.selProv = -1;
      if (this.hoverProv >= world.provinces.length) this.hoverProv = -1;
    } else {
      this._updateProvData();
      this._buildTradeRibbons();
      if (this._cityCountBuilt !== world.cities.length) {
        this._epochBuilt = null;
      }
    }
    return this;
  }

  _uploadWorld() {
    const gl = this.gl, w = this.world;
    if (!w) return;
    if (!this.tex) this.tex = {};
    const mk = (key) => {
      if (this.tex[key]) gl.deleteTexture(this.tex[key]);
      const t = gl.createTexture();
      this.tex[key] = t;
      return t;
    };

    // Heightmap R32F
    let t = mk("height");
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, N, N, 0, gl.RED, gl.FLOAT, w.heightmap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const toU8 = (arr) => {
      const o = new Uint8Array(arr.length);
      for (let i = 0; i < arr.length; i++) o[i] = Math.round(clamp(arr[i], 0, 1) * 255);
      return o;
    };
    for (const [key, src] of [["moist", w.moisture], ["river", w.riverMask]]) {
      t = mk(key);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, N, N, 0, gl.RED, gl.UNSIGNED_BYTE, toU8(src));
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    // Provinz-IDs R16UI
    t = mk("prov");
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16UI, N, N, 0, gl.RED_INTEGER, gl.UNSIGNED_SHORT, w.provinceIds);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

    // Provinzdaten 512x4 RGBA32F
    t = mk("provData");
    gl.bindTexture(gl.TEXTURE_2D, t);
    this.provData = new Float32Array(PROV_TEX_W * 4 * 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, PROV_TEX_W, 4, 0, gl.RGBA, gl.FLOAT, this.provData);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

    this._updateProvData();
    this._buildRoads();
    this._buildTradeRibbons();
    this._buildStaticInstances();
    this._epochBuilt = null;
  }

  _updateProvData() {
    const w = this.world, d = this.provData;
    if (!w || !d) return;
    const P = Math.min(w.provinces.length, PROV_TEX_W);
    const normField = (fn) => {
      let mn = Infinity, mx = -Infinity;
      const vals = new Float32Array(P);
      for (let i = 0; i < P; i++) {
        const v = fn(w.provinces[i]);
        vals[i] = v;
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      }
      const span = mx - mn;
      for (let i = 0; i < P; i++) vals[i] = span > 1e-6 ? (vals[i] - mn) / span : 0.5;
      return vals;
    };

    const gdpN = normField((p) => p.gdp);
    const popN = normField((p) => p.population);
    const tradeN = normField((p) => p.trade);
    const priceN = normField((p) => p.price);
    const milN = normField((p) => p.military ?? p.garrison ?? 0);

    for (let p = 0; p < P; p++) {
      const pr = w.provinces[p];
      const realm = w.realms[pr.realm];
      const c = realm ? rgbArrToFloat(realm.color) : [0.5, 0.5, 0.5];
      // Row 0: realmR, realmG, realmB, realmId
      const r0 = p * 4;
      d[r0] = c[0]; d[r0 + 1] = c[1]; d[r0 + 2] = c[2]; d[r0 + 3] = pr.realm;
      // Row 1: gdpNorm, popNorm, unrestNorm, tradeNorm
      const r1 = (PROV_TEX_W + p) * 4;
      d[r1] = Math.pow(gdpN[p], 0.65);
      d[r1 + 1] = Math.pow(popN[p], 0.65);
      d[r1 + 2] = clamp(pr.unrest, 0, 1);
      d[r1 + 3] = tradeN[p];
      // Row 2: priceNorm, fertilityNorm, militaryNorm, supplyNorm
      const r2 = (PROV_TEX_W * 2 + p) * 4;
      d[r2] = priceN[p];
      d[r2 + 1] = clamp(pr.fertility, 0, 1);
      d[r2 + 2] = Math.pow(milN[p], 0.55);
      d[r2 + 3] = clamp(pr.supply, 0, 1);
      // Row 3: cultureId, ideologyId, crisisFlags, prosperityNorm
      const r3 = (PROV_TEX_W * 3 + p) * 4;
      d[r3] = typeof pr.culture === "number" ? pr.culture : (pr.realm ?? 0);
      d[r3 + 1] = typeof pr.ideology === "number" ? pr.ideology : (pr.realm ?? 0) % 5;
      d[r3 + 2] = this.crisisOverride && this.crisisOverride[p] !== undefined ? this.crisisOverride[p] : provinceCrisis(pr);
      d[r3 + 3] = clamp(pr.prosperity ?? 0.5, 0, 1);
    }

    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex.provData);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PROV_TEX_W, 4, gl.RGBA, gl.FLOAT, d);
  }

  heightAt(x, z) {
    if (!this.world) return 0;
    const h = this.world.heightmap;
    const fx = clamp(x + 127.5, 0, N - 1.001), fz = clamp(z + 127.5, 0, N - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const a = h[j * N + i], b = h[j * N + i + 1], c = h[(j + 1) * N + i], d = h[(j + 1) * N + i + 1];
    return ((a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz) * VSCALE;
  }

  provinceAt(x, z) {
    if (!this.world) return -1;
    const i = Math.round(x + 127.5), j = Math.round(z + 127.5);
    if (i < 0 || j < 0 || i >= N || j >= N) return -1;
    const p = this.world.provinceIds[j * N + i];
    return p === 0xffff || p >= this.world.provinces.length ? -1 : p;
  }

  // ------------------------------------------------ Bänder
  _createRibbon(verts, prev) {
    const gl = this.gl;
    if (prev && prev.buf) {
      gl.bindBuffer(gl.ARRAY_BUFFER, prev.buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      prev.count = verts.length / 6;
      return prev;
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = this._buffer(gl.ARRAY_BUFFER, verts);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null);
    return { vao, buf, count: verts.length / 6 };
  }

  _ribbonVertices(lines) {
    const out = [];
    for (const L of lines) {
      const pl = L.pl;
      if (!pl || pl.length < 0.1) continue;
      const step = L.step ?? 1.2;
      const n = Math.max(2, Math.min(80, Math.ceil(pl.length / step) + 1));
      const rows = [];
      for (let k = 0; k < n; k++) {
        const s = (k / (n - 1)) * pl.length;
        const p = samplePolyline(pl, s);
        const nx = -p.tz, nz = p.tx;
        const hw = (typeof L.width === "function" ? L.width(s / pl.length, s) : L.width) * 0.5;
        const lx = p.x + nx * hw, lz = p.z + nz * hw, rx = p.x - nx * hw, rz = p.z - nz * hw;
        rows.push([lx, L.yFn(lx, lz, s / pl.length), lz, -1, s, L.param ?? 0, rx, L.yFn(rx, rz, s / pl.length), rz, 1, s, L.param ?? 0]);
      }
      for (let k = 0; k < rows.length - 1; k++) {
        const a = rows[k], b = rows[k + 1];
        out.push(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], b[0], b[1], b[2], b[3], b[4], b[5]);
        out.push(a[6], a[7], a[8], a[9], a[10], a[11], b[6], b[7], b[8], b[9], b[10], b[11], b[0], b[1], b[2], b[3], b[4], b[5]);
      }
    }
    return new Float32Array(out);
  }

  _buildRoads() {
    const yFn = (x, z) => Math.max(this.heightAt(x, z), SEA_Y) + 0.08;
    const verts = this._ribbonVertices(this.roadLines.map((pl) => ({ pl, width: 0.58, yFn })));
    this.ribbons.roads = this._createRibbon(verts, this.ribbons.roads);
  }

  _buildTradeRibbons() {
    const w = this.world;
    // Polish (c): kräftigere, gut sichtbare Handelsrouten-Bänder mit sanften See-Bögen
    const sea = this.seaLines.map((pl, k) => {
      const vol = w.seaRoutes[k]?.volume ?? 1;
      const width = clamp(0.85 + Math.log1p(vol) * 0.35, 0.85, 2.1);
      return {
        pl,
        param: k * 0.37,
        width,
        yFn: (x, z, t) => 0.38 + Math.sin(t * Math.PI) * Math.min(7.5, pl.length * 0.055),
      };
    });
    this.ribbons.tradeSea = this._createRibbon(this._ribbonVertices(sea), this.ribbons.tradeSea);

    const land = this.landTradeLines.map((pl, k) => {
      const vol = (w.landRoutes?.[k]?.volume) ?? 1;
      const width = clamp(0.75 + Math.log1p(vol) * 0.28, 0.75, 1.75);
      return {
        pl,
        param: k * 0.53,
        width,
        // Polish (Chunk 64): höherer Relief-Offset + Nachbarschafts-Maximum, damit die
        // Binnen-Handelsbänder (cyan) nicht mehr vom Terrain geclippt werden.
        yFn: (x, z) => Math.max(
          this.heightAt(x, z),
          this.heightAt(x + 0.7, z), this.heightAt(x - 0.7, z),
          this.heightAt(x, z + 0.7), this.heightAt(x, z - 0.7),
          SEA_Y,
        ) + LAND_TRADE_LIFT,
      };
    });
    this.ribbons.tradeLand = this._createRibbon(this._ribbonVertices(land), this.ribbons.tradeLand);
  }

  // ------------------------------------------------ Gebäude / Instanzen
  _rngFactory(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  _buildStaticInstances() {
    const w = this.world;
    const piers = [], whs = [];
    for (const p of w.ports || []) {
      const rot = Math.atan2(p.dx, p.dz);
      const y = 0.22;
      piers.push([p.x, y, p.z, rot, 1.4, 1, p.length, 0, 0.5, 0.5, 0.5, 0]);
      const c = w.cities[p.city];
      if (c) {
        if (c.capital) {
          const ox = -p.dz * 2.6, oz = p.dx * 2.6;
          piers.push([p.x + ox, y, p.z + oz, rot, 1.1, 1, p.length * 0.75, 0, 0.5, 0.5, 0.5, 0]);
        }
        const bx = c.x - p.dz * 2.0, bz = c.z + p.dx * 2.0;
        const by = this.heightAt(bx, bz);
        if (by > 0) whs.push([bx, by - 0.05, bz, rot, 1.35, 1.35, 1.35, 0, 0.6, 0.5, 0.4, 0]);
      }
    }
    this._uploadInstances(this.meshes.pier, new Float32Array(piers.flat()));
    this._uploadInstances(this.meshes.warehouse, new Float32Array(whs.flat()));
  }

  _buildCityInstances() {
    const w = this.world;
    if (!w) return;
    const epoch = this.epoch;
    const rng = this._rngFactory(4242);
    const lists = { house: [], townhouse: [], tower: [], keep: [], modern: [], industrial: [], temple: [] };
    const epochScale = { antiquity: 0.85, medieval: 1.0, industrial: 1.12, modern: 1.25 }[epoch] || 1.0;

    for (const c of w.cities || []) {
      const popScale = Math.max(200, c.population || 600);
      const dens = QUALITY_PRESETS[this.quality].cityDensity;
      const count = Math.max(2, Math.round(clamp(4 + Math.sqrt(popScale) / 9 + (c.level || 1) * 2.5, 5, 28) * dens));
      const radius = 1.4 + Math.sqrt(count) * 0.55;
      const baseRot = rng() * Math.PI;
      const realm = w.realms[c.realm];
      const realmCol = realm ? rgbArrToFloat(realm.color) : [0.7, 0.7, 0.7];
      const placed = [];
      const cy = Math.max(0.1, this.heightAt(c.x, c.z));
      const center = epoch === "antiquity" ? "temple" : epoch === "modern" ? "modern" : epoch === "industrial" ? "industrial" : (c.capital ? "keep" : "tower");
      const cs = (c.capital ? 1.35 : 0.95) * epochScale;
      lists[center].push([c.x, cy - 0.05, c.z, baseRot, cs, cs * (epoch === "modern" ? 1.4 : 1), cs, 0, realmCol[0], realmCol[1], realmCol[2], 0]);
      placed.push([c.x, c.z, 1.3]);

      if (c.capital && epoch !== "modern") {
        for (let k = 0; k < 2; k++) {
          const a = baseRot + k * Math.PI + 0.6;
          const x = c.x + Math.cos(a) * 2.0, z = c.z + Math.sin(a) * 2.0;
          const y = this.heightAt(x, z);
          if (y > 0.1) {
            lists.tower.push([x, y - 0.05, z, baseRot, cs * 0.75, cs * 0.85, cs * 0.75, 0, realmCol[0], realmCol[1], realmCol[2], 0]);
            placed.push([x, z, 0.85]);
          }
        }
      }

      let tries = 0;
      while (placed.length < count + 1 && tries < 220) {
        tries++;
        const a = rng() * Math.PI * 2;
        const r = Math.sqrt(rng()) * radius;
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        const y = this.heightAt(x, z);
        if (y < 0.12) continue;
        const size = (0.75 + rng() * 0.35) * epochScale;
        if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < (p[2] + size) * 0.68)) continue;
        placed.push([x, z, size]);
        let kind = "house";
        const rr = rng();
        if (epoch === "modern") kind = rr < 0.45 ? "modern" : rr < 0.8 ? "townhouse" : "house";
        else if (epoch === "industrial") kind = rr < 0.25 ? "industrial" : rr < 0.65 ? "townhouse" : "house";
        else if (epoch === "medieval") kind = rr < 0.35 ? "townhouse" : "house";
        else kind = rr < 0.18 ? "townhouse" : "house";
        const rot = baseRot + (rng() - 0.5) * 0.8 + (rng() < 0.5 ? 0 : Math.PI / 2);
        lists[kind].push([x, y - 0.05, z, rot, size, size * (0.9 + rng() * 0.3), size, 0, rng(), rng(), 0.5, 0]);
      }
    }

    for (const k of Object.keys(lists)) this._uploadInstances(this.meshes[k], new Float32Array(lists[k].flat()));
    this._epochBuilt = epoch;
    this._cityCountBuilt = (w.cities || []).length;
  }

  _updateActors() {
    const w = this.world;
    if (!w) return;
    const t = this.time;
    const realmCol = (r) => {
      const rm = w.realms[r];
      return rm ? rgbArrToFloat(rm.color) : [0.8, 0.8, 0.8];
    };
    const pingpong = (u) => { const f = u - Math.floor(u / 2) * 2; return f <= 1 ? [f, 1] : [2 - f, -1]; };

    // Schiffe (Flotten + aktive Seehandels-Schiffe)
    const ships = [], wakes = [];
    for (let k = 0; k < (w.ships || []).length; k++) {
      const s = w.ships[k];
      let px, pz, tx, tz;
      if (s.route >= 0 && this.seaLines[s.route]) {
        const pl = this.seaLines[s.route];
        const r = pingpong(s.offset * 2 + s.speed * t * 2);
        const p = samplePolyline(pl, r[0] * pl.length);
        px = p.x; pz = p.z; tx = p.tx * r[1]; tz = p.tz * r[1];
      } else {
        // Flotte patrouilliert vor der Küste
        const ang = t * 0.45 + s.offset * 6.28;
        const rad = 2.2;
        px = s.x + Math.cos(ang) * rad;
        pz = s.z + Math.sin(ang) * rad;
        tx = -Math.sin(ang);
        tz = Math.cos(ang);
      }
      const heading = Math.atan2(tx, tz);
      const bob = Math.sin(this.animTime * 1.8 + k) * 0.05;
      const sc = s.kind === "warship" ? 1.35 : 1.05;
      const col = realmCol(s.realm);
      ships.push([px, 0.03 + bob, pz, heading, sc, sc, sc, 0, col[0], col[1], col[2], 0]);
      wakes.push({ x: px, z: pz, tx, tz, sc });
    }
    this._uploadInstances(this.meshes.ship, new Float32Array(ships.flat()));

    // Kielwasser
    const wv = [];
    for (const wk of wakes) {
      const len = 4.8 * wk.sc * QUALITY_PRESETS[this.quality].wakeScale * (1.0 + 0.08 * Math.sin(this.animTime * 2.3 + wk.x));
      wk.phase = wk.x * 0.37 + wk.z * 0.11;
      const rows = [];
      for (let q = 0; q <= 6; q++) {
        const f = q / 6;
        const bx = wk.x - wk.tx * (0.7 + f * len), bz = wk.z - wk.tz * (0.7 + f * len);
        const nx = -wk.tz, nz = wk.tx;
        const hw = 0.22 + f * 1.15;
        rows.push([bx + nx * hw, 0.06, bz + nz * hw, -1, f, wk.phase, bx - nx * hw, 0.06, bz - nz * hw, 1, f, wk.phase]);
      }
      for (let q = 0; q < 6; q++) {
        const a = rows[q], b = rows[q + 1];
        wv.push(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11], b[0], b[1], b[2], b[3], b[4], b[5]);
        wv.push(a[6], a[7], a[8], a[9], a[10], a[11], b[6], b[7], b[8], b[9], b[10], b[11], b[0], b[1], b[2], b[3], b[4], b[5]);
      }
    }
    const gl = this.gl;
    if (!this.ribbons.wakes || !this.ribbons.wakes.vao) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = gl.createBuffer();
      this.resources.push({ type: "buffer", obj: buf });
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      gl.bindVertexArray(null);
      this.ribbons.wakes = { vao, buf, count: 0, cap: 0 };
    }
    const arr = new Float32Array(wv);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbons.wakes.buf);
    if (arr.length > this.ribbons.wakes.cap) {
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      this.ribbons.wakes.cap = arr.length;
    } else if (arr.length > 0) {
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr);
    }
    this.ribbons.wakes.count = arr.length / 6;

    // Karawanen auf Landhandelsrouten
    const carts = [];
    for (let k = 0; k < (w.caravans || []).length; k++) {
      const cv = w.caravans[k];
      const pl = this.landTradeLines[cv.road] || this.roadLines[cv.road];
      if (!pl) continue;
      const r = pingpong(cv.offset * 2 + cv.speed * t * 2);
      const p = samplePolyline(pl, r[0] * pl.length);
      const heading = Math.atan2(p.tx * r[1], p.tz * r[1]);
      const y = Math.max(this.heightAt(p.x, p.z), 0) + 0.06;
      const bob = Math.abs(Math.sin(this.animTime * 6 + k)) * 0.03;
      carts.push([p.x, y + bob, p.z, heading, 0.95, 0.95, 0.95, 0, 0.5, 0.5, 0.5, 0]);
    }
    this._uploadInstances(this.meshes.cart, new Float32Array(carts.flat()));

    // Armeen (reale WASM-Armeen mit Soldaten-Formation + Banner)
    const soldiers = [], banners = [];
    const bases = [];
    const armyDetail = QUALITY_PRESETS[this.quality].armyDetail;
    for (let k = 0; k < (w.armies || []).length; k++) {
      const ar = w.armies[k];
      const col = realmCol(ar.realm);
      let px = ar.x, pz = ar.z, tx = 0, tz = 1;
      if (px === undefined && ar.road !== undefined && this.roadLines[ar.road]) {
        // Demo-Welt: Armee marschiert entlang einer Strasse (Phase-1-Format)
        const pl = this.roadLines[ar.road];
        const r = pingpong((ar.offset || 0) * 2 + (ar.speed || 0.005) * t * 2);
        const p = samplePolyline(pl, r[0] * pl.length);
        px = p.x; pz = p.z; tx = p.tx * r[1]; tz = p.tz * r[1];
      }
      if (px === undefined) continue;
      if (ar.targetX !== undefined && (Math.hypot(ar.targetX - ar.x, ar.targetZ - ar.z) > 1.0)) {
        const dx = ar.targetX - ar.x, dz = ar.targetZ - ar.z;
        const l = Math.hypot(dx, dz) || 1;
        tx = dx / l; tz = dz / l;
        const step = (Math.sin(this.animTime * 0.8 + k) * 0.5 + 0.5) * Math.min(2.0, l * 0.25);
        px += tx * step; pz += tz * step;
      }
      const nx = -tz, nz = tx;
      const heading = Math.atan2(tx, tz);
      const count = Math.max(2, Math.round(clamp(3 + (ar.strength || (ar.size ? ar.size * 120 : 200)) / 90, 3, 9) * armyDetail));
      const rows = Math.ceil(count / 3);
      let idx = 0;
      for (let rr = 0; rr < rows; rr++) {
        for (let cc = 0; cc < 3 && idx < count; cc++, idx++) {
          const back = rr * 0.55, side = (cc - 1) * 0.52;
          const x = px - tx * back + nx * side, z = pz - tz * back + nz * side;
          const y = Math.max(this.heightAt(x, z), 0) + 0.05;
          const march = Math.abs(Math.sin(this.animTime * 6 + idx + k)) * 0.035;
          soldiers.push([x, y + march, z, heading, 1.45, 1.45, 1.45, 0, col[0], col[1], col[2], 0]);
        }
      }
      const bx = px - tx * 0.2 + nx * 0.85, bz = pz - tz * 0.2 + nz * 0.85;
      const bob = Math.sin(this.animTime * 2.4 + k * 1.3) * 0.06;
      const bs = 1.55 * clamp(this.camera.dist / 150, 1.0, 2.3);
      banners.push([bx, Math.max(this.heightAt(bx, bz), 0) + 0.05 + bob, bz, heading + Math.sin(this.animTime * 1.1 + k) * 0.12, bs, bs * 1.12, bs, 0, col[0], col[1], col[2], 0]);
      bases.push({ x: px - tx * 0.4, z: pz - tz * 0.4, col, k });
    }
    this._buildArmyBases(bases);
    this._uploadInstances(this.meshes.soldier, new Float32Array(soldiers.flat()));
    this._uploadInstances(this.meshes.banner, new Float32Array(banners.flat()));
    this.actorPositions = { ships: wakes.length, carts: carts.length, soldiers: soldiers.length, armies: banners.length };
  }

  // Phase 2: flache Formationsscheiben unter den Armee-Bannern (Ribbon-Modus 4, pro Scheibe eigene Farbe via Textur nicht möglich -> Farbe im Vertex z)
  _buildArmyBases(bases) {
    const gl = this.gl;
    const v = [];
    const seg = 20;
    for (const b of bases) {
      const R = 1.9;
      const y0 = Math.max(this.heightAt(b.x, b.z), 0);
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
        const p0 = [b.x + Math.cos(a0) * R, b.z + Math.sin(a0) * R], p1 = [b.x + Math.cos(a1) * R, b.z + Math.sin(a1) * R];
        const yA = Math.max(this.heightAt(p0[0], p0[1]), 0) + 0.12, yB = Math.max(this.heightAt(p1[0], p1[1]), 0) + 0.12;
        v.push(b.x, y0 + 0.12, b.z, 0, 0, b.k, p0[0], yA, p0[1], 1, 0, b.k, p1[0], yB, p1[1], 1, 0, b.k);
      }
    }
    if (!this.ribbons.armyBase || !this.ribbons.armyBase.vao) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = gl.createBuffer();
      this.resources.push({ type: "buffer", obj: buf });
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      gl.bindVertexArray(null);
      this.ribbons.armyBase = { vao, buf, count: 0, cap: 0 };
    }
    const arr = new Float32Array(v);
    const rb = this.ribbons.armyBase;
    gl.bindBuffer(gl.ARRAY_BUFFER, rb.buf);
    if (arr.length > rb.cap) { gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW); rb.cap = arr.length; }
    else if (arr.length > 0) gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr);
    rb.count = arr.length / 6;
    this.armyBaseColors = bases.map((b) => b.col);
  }

  // ------------------------------------------------ API
  // ------------------------------------------------ Phase 2 API
  /** Simulationsframe: time, tick (Jahreszeit = tick % 4), epoch, provinces{...}, crises, season, weather. */
  updateFrame(frame = {}) {
    this.frame = frame;
    if (frame.time !== undefined) this.time = frame.time;
    if (frame.epoch !== undefined && frame.epoch !== this.epoch && EPOCHS[frame.epoch]) this.setEpoch(frame.epoch);
    if (frame.tick !== undefined && isFinite(frame.tick)) {
      this.tick = frame.tick;
      this.seasonAuto = ((Math.floor(frame.tick) % 4) + 4) % 4;
    }
    if (frame.season !== undefined) this.setSeason(frame.season);
    if (frame.crises !== undefined) this.setProvinceCrises(frame.crises);
    if (frame.provinces && this.world) {
      const fp = frame.provinces;
      const P = this.world.provinces;
      for (let i = 0; i < P.length; i++) {
        if (fp.gdp && fp.gdp[i] !== undefined) P[i].gdp = fp.gdp[i];
        if (fp.population && fp.population[i] !== undefined) P[i].population = fp.population[i];
        if (fp.unrest && fp.unrest[i] !== undefined) P[i].unrest = fp.unrest[i];
      }
      if (fp.crisis && this.crisisOverride === null) this.setProvinceCrises(fp.crisis, true);
      this._updateProvData();
    }
    if (frame.weather) this.weather = frame.weather;
    return this;
  }

  /** Krisen pro Provinz: Array/TypedArray (0/1/2 oder 'famine'/'plague'), Map oder Objekt {provId: wert}, oder Liste [{province|id, type|crisis}]. null = zurück auf Provinzdaten. */
  setProvinceCrises(crises, keepIfEmpty = false) {
    if (!this.world) return this;
    if (crises === null) { this.crisisOverride = null; this._updateProvData(); return this; }
    const n = this.world.provinces.length;
    const out = new Uint8Array(n);
    if (Array.isArray(crises) || ArrayBuffer.isView(crises)) {
      for (let i = 0; i < crises.length; i++) {
        const e = crises[i];
        if (e && typeof e === "object") {
          const id = e.province ?? e.provId ?? e.id;
          if (id >= 0 && id < n) out[id] = crisisCode(e.type ?? e.crisis ?? 1);
        } else if (i < n) out[i] = crisisCode(e);
      }
    } else if (crises instanceof Map) {
      for (const [id, v] of crises) if (id >= 0 && id < n) out[id] = crisisCode(v);
    } else if (typeof crises === "object") {
      for (const [id, v] of Object.entries(crises)) if (id >= 0 && id < n) out[id] = crisisCode(v);
    }
    this.crisisOverride = out;
    this._updateProvData();
    return this;
  }
  getProvinceCrisis(id) {
    if (!this.world || id < 0 || !this.world.provinces[id]) return 0;
    return this.crisisOverride && this.crisisOverride[id] !== undefined ? this.crisisOverride[id] : provinceCrisis(this.world.provinces[id]);
  }
  setCrisisVisible(on) { this.crisisEnabled = !!on; return this; }

  /** 'auto' | 'spring' | 'summer' | 'autumn' | 'winter' | 0..3 */
  setSeason(season) {
    const idx = seasonIndex(season);
    this.seasonMode = idx < 0 ? "auto" : SEASONS[idx];
    return this;
  }
  getSeason() {
    const i = this._seasonTarget();
    return { mode: this.seasonMode, season: SEASONS[i], index: i, value: this.seasonValue, autoIndex: this.seasonAuto, tick: this.tick };
  }
  _seasonTarget() {
    if (this.seasonMode !== "auto") return SEASONS.indexOf(this.seasonMode);
    if (this.tick !== null) return this.seasonAuto;
    return ((Math.floor(this.time / 6) % 4) + 4) % 4; // ohne Takt: 6 s pro Jahreszeit
  }

  /** Sonnenstand in Grad; null, null = Epochen-Standard. */
  setSunAngle(azimuthDeg, elevationDeg) {
    if (azimuthDeg === null || azimuthDeg === undefined) { this.sunOverride = null; return this; }
    const ep = EPOCHS[this.epoch] || EPOCHS.antiquity;
    this.sunOverride = { az: +azimuthDeg, el: clamp(elevationDeg ?? ep.sunEl, 4, 88) };
    return this;
  }
  getSunAngle() {
    const ep = EPOCHS[this.epoch] || EPOCHS.antiquity;
    return this.sunOverride ? { ...this.sunOverride, source: "manual" } : { az: ep.sunAz, el: ep.sunEl, source: "epoch" };
  }

  setNationHighlight(enabled) { this.nationHighlight = !!enabled; return this; }
  setTradePulses(mode) { if (["off", "subtle", "full"].includes(mode)) this.tradePulses = mode; return this; }

  setQualityPreset(preset) {
    const k = String(preset || "").toLowerCase();
    if (!QUALITY_PRESETS[k]) return this;
    if (k !== this.quality) {
      this.quality = k;
      this._epochBuilt = null;
      this.resize();
    }
    return this;
  }
  getQualityPreset() { return this.quality; }

  setCamera(state, immediate = false) {
    if (immediate && typeof immediate === "object") {
      const d = immediate.durationMs ?? 350;
      if (d > 0) this.camera.animateTo(state, d); else this.camera.setState(state, true);
      return this;
    }
    this.camera.anim = null;
    this.camera.setState(state, immediate === true);
    return this;
  }

  /** Sanfter Kamera-Fokus auf eine Provinz (kubisches Ease-out, Standard 350 ms; durationMs: 0 = sofort). */
  focusProvince(provinceId, opts = {}) {
    const p = this.world && this.world.provinces[provinceId];
    if (!p) return this;
    const city = (this.world.cities || []).find((c) => c.province === provinceId);
    const cx = p.centroid ? p.centroid[0] : (p.cx !== undefined ? p.cx - 127.5 : 0);
    const cz = p.centroid ? p.centroid[1] : (p.cy !== undefined ? p.cy - 127.5 : 0);
    const tx = city ? city.x : cx, tz = city ? city.z : cz;
    const st = { targetX: tx, targetZ: tz, distance: opts.distance ?? 42, pitch: opts.pitch ?? 42 };
    if (opts.yaw !== undefined) st.yaw = opts.yaw;
    const dur = opts.immediate ? 0 : (opts.durationMs ?? 350);
    if (dur > 0) this.camera.animateTo(st, dur); else { this.camera.anim = null; this.camera.setState(st, true); }
    if (opts.select !== false) this.selectProvince(provinceId, opts.notify ?? false);
    return this;
  }

  describeProvince(id) {
    if (!this.world || id === null || id === undefined || id < 0) return null;
    const p = this.world.provinces[id];
    if (!p) return null;
    const cities = (this.world.cities || []).filter((c) => c.province === id);
    const realm = this.world.realms[p.realm] || {};
    return { ...p, realmName: realm.name, realmColor: realm.color, cityNames: cities.map((c) => c.name), isCapital: cities.some((c) => c.capital), crisisType: this.getProvinceCrisis(id) };
  }

  setOverlay(layerId) {
    if (!OVERLAYS.includes(layerId)) return this;
    this.overlay = layerId;
    if (this.onOverlayChange) this.onOverlayChange(layerId);
    return this;
  }

  setEpoch(epochId) {
    if (!EPOCHS[epochId]) return this;
    this.epoch = epochId;
    this._epochBuilt = null;
    return this;
  }

  getCamera() { return this.camera.getState(); }

  /** Hover-Zustand vollständig löschen (inkl. ausstehender Hover-Abfrage), damit nach Welt-Reload kein alter Hover zurückkehrt. */
  clearHover(notify = true) {
    const had = this.hoverProv >= 0;
    this.hoverProv = -1;
    this.hoverInfo = null;
    this._hoverPending = null;
    if (this.canvas) this.canvas.style.cursor = "grab";
    if (notify && had && this.onHover) this.onHover(null);
    return this;
  }

  selectProvince(id, notify = true) {
    if (notify && typeof notify === "object") {
      if (notify.highlightNation !== undefined) this.nationHighlight = !!notify.highlightNation;
      notify = notify.notify ?? true;
    }
    this.selProv = id === null || id === undefined ? -1 : id;
    if (notify && this.onSelect) this.onSelect(this.selProv >= 0 ? this.selProv : null);
  }

  getStats() {
    return {
      ...this.stats,
      rendererMode: "webgl2",
      activeLayer: this.overlay,
      overlay: this.overlay,
      epoch: this.epoch,
      selectedProvinceId: this.selProv >= 0 ? this.selProv : null,
      hoveredProvinceId: this.hoverProv >= 0 ? this.hoverProv : null,
      frameCount: this.stats.frames,
      dpr: this.dpr,
      width: this.canvas.width,
      height: this.canvas.height,
      camera: this.camera.getState(),
      actors: this.actorPositions,
      quality: this.quality,
      qualityConfig: { ...QUALITY_PRESETS[this.quality] },
      season: this.getSeason(),
      sun: this.getSunAngle(),
      nationHighlight: this.nationHighlight,
      selectedRealmId: this._selRealm(),
      crisisProvinces: this.world ? this.world.provinces.map((_, i) => this.getProvinceCrisis(i)).filter((c) => c > 0).length : 0,
      cameraAnimating: !!this.camera.anim,
    };
  }

  _selRealm() {
    if (!this.world || this.selProv < 0 || !this.world.provinces[this.selProv]) return -1;
    return this.world.provinces[this.selProv].realm ?? -1;
  }

  pick(sx, sy) {
    if (!this.world || !this.cssW || !this.cssH) return null;
    const nx = (sx / this.cssW) * 2 - 1;
    const ny = 1 - (sy / this.cssH) * 2;
    const ray = this.camera.rayFromNdc(nx, ny);
    let hit = raymarchHeight(ray, (x, z) => this.heightAt(x, z), { maxH: 40 * VSCALE, step: 0.5 });
    const sea = rayPlane(ray, SEA_Y);
    let kind = "terrain";
    if (sea && (!hit || sea.t < hit.t)) { hit = sea; kind = "sea"; }
    if (!hit) return null;

    let entity = null;
    const scale = clamp(260 / this.camera.dist, 0.6, 3.0);
    for (const c of this.world.cities || []) {
      const sp = projectPoint(this.camera.viewProj, [c.x, this.heightAt(c.x, c.z) + 1.5, c.z]);
      if (!sp) continue;
      const px = (sp[0] * 0.5 + 0.5) * this.cssW, py = (1 - (sp[1] * 0.5 + 0.5)) * this.cssH;
      const d = Math.hypot(px - sx, py - sy);
      if (d < 12 * scale && (!entity || d < entity.d)) entity = { type: "city", ref: c, d };
    }

    const prov = this.provinceAt(hit.x, hit.z);
    const province = entity ? entity.ref.province : prov;
    return { x: hit.x, y: hit.y, z: hit.z, surface: kind, province, city: entity ? entity.ref : null };
  }

  project(x, y, z) {
    const sp = projectPoint(this.camera.viewProj, [x, y, z]);
    if (!sp) return null;
    return [(sp[0] * 0.5 + 0.5) * this.cssW, (1 - (sp[1] * 0.5 + 0.5)) * this.cssH, sp[2]];
  }

  // ------------------------------------------------ Eingabe (nur am Canvas)
  _bindInput() {
    const c = this.canvas;
    const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener("contextmenu", (e) => e.preventDefault());
    c.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.button !== 2) return;
      c.setPointerCapture(e.pointerId);
      const [x, y] = pos(e);
      const mode = e.button === 2 || e.shiftKey ? "orbit" : "pan";
      this._drag = { mode, x, y, sx: x, sy: y, moved: 0, id: e.pointerId };
    });
    c.addEventListener("pointermove", (e) => {
      const [x, y] = pos(e);
      if (this._drag && this._drag.id === e.pointerId) {
        const dx = x - this._drag.x, dy = y - this._drag.y;
        this._drag.x = x; this._drag.y = y;
        this._drag.moved += Math.hypot(dx, dy);
        if (this._drag.mode === "pan") this.camera.pan(dx, dy, this.cssH);
        else this.camera.rotate(dx, dy);
      } else {
        this._hoverPending = [x, y];
      }
    });
    c.addEventListener("pointerup", (e) => {
      if (!this._drag || this._drag.id !== e.pointerId) return;
      const d = this._drag;
      this._drag = null;
      try { c.releasePointerCapture(e.pointerId); } catch {}
      if (d.moved < 5 && e.button === 0) {
        const [x, y] = pos(e);
        const hit = this.pick(x, y);
        const pid = hit && hit.province >= 0 ? hit.province : -1;
        this.selectProvince(pid, true);
      }
    });
    c.addEventListener("pointercancel", () => { this._drag = null; });
    c.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.camera.zoom(Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) * 0.0024);
    }, { passive: false });
    c.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.contextLost = true; });
    c.addEventListener("webglcontextrestored", () => { this.contextLost = false; this._initGL(); if (this.world) this._uploadWorld(); });
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, QUALITY_PRESETS[this.quality].dprCap);
    const rect = this.canvas.getBoundingClientRect();
    this.cssW = Math.max(300, Math.round(rect.width || this.canvas.clientWidth || 800));
    this.cssH = Math.max(240, Math.round(rect.height || this.canvas.clientHeight || 600));
    const w = Math.round(this.cssW * this.dpr), h = Math.round(this.cssH * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  _startLoop() {
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.renderFrame(dt);
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  renderFrame(dt) {
    if (this.contextLost || !this.world) return;
    const gl = this.gl;
    const t0 = performance.now();
    if (!this.paused) {
      this.animTime += dt;
      this.time += dt * this.speed;
    }
    if (this._epochBuilt !== this.epoch) this._buildCityInstances();
    this._updateActors();

    this.camera.update(dt, this.keys, this.cssH);
    const groundY = Math.max(0, this.heightAt(this.camera.target.x, this.camera.target.z)) * 0.75;
    this.camera.updateMatrices(this.cssW / this.cssH, groundY);

    if (this._hoverPending && !this._drag) {
      const [sx, sy] = this._hoverPending;
      this._hoverPending = null;
      const hit = this.pick(sx, sy);
      const hp = hit ? hit.province : -1;
      this.hoverInfo = hit;
      if (hp !== this.hoverProv) {
        this.hoverProv = hp;
        if (this.onHover) this.onHover(hp >= 0 ? hp : null);
      }
      this.canvas.style.cursor = hp >= 0 ? "pointer" : "grab";
    }

    const ep = EPOCHS[this.epoch] || EPOCHS.antiquity;
    const sunCfg = this.sunOverride || { az: ep.sunAz, el: ep.sunEl };
    const az = sunCfg.az * Math.PI / 180, el = sunCfg.el * Math.PI / 180;
    // Phase 2: Jahreszeit weich nachführen (kürzester Weg im Zyklus)
    const sTarget = this._seasonTarget();
    let sDiff = sTarget - this.seasonValue;
    sDiff = ((sDiff + 2) % 4 + 4) % 4 - 2;
    if (this._seasonSnap) { this.seasonValue = sTarget; this._seasonSnap = false; }
    else this.seasonValue = (this.seasonValue + sDiff * (1 - Math.exp(-dt * 2.2)) + 4) % 4;
    const Q = QUALITY_PRESETS[this.quality];
    const sunDir = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
    const overlayIdx = Math.max(0, OVERLAYS.indexOf(this.overlay));

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(ep.fog[0], ep.fog[1], ep.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);

    let draws = 0, tris = 0, inst = 0;
    const cloudScale = 0.018, cloudWind = [0.012, 0.006];
    const bindTex = (unit, tex, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); };

    // 1. Terrain
    let pr = this.prog.terrain;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uViewProj, false, this.camera.viewProj);
    bindTex(0, this.tex.height, pr.u.uHeight);
    bindTex(1, this.tex.moist, pr.u.uMoist);
    bindTex(2, this.tex.river, pr.u.uRiver);
    bindTex(3, this.tex.prov, pr.u.uProv);
    bindTex(4, this.tex.provData, pr.u.uProvData);
    gl.uniform1f(pr.u.uVScale, VSCALE);
    gl.uniform3fv(pr.u.uSunDir, sunDir);
    gl.uniform3fv(pr.u.uSunColor, ep.sun);
    gl.uniform3fv(pr.u.uSkyColor, ep.sky);
    gl.uniform3fv(pr.u.uGroundColor, ep.ground);
    gl.uniform3fv(pr.u.uFogColor, ep.fog);
    gl.uniform1f(pr.u.uFogDensity, ep.fogDensity);
    gl.uniform3fv(pr.u.uCamPos, this.camera.eye);
    gl.uniform1f(pr.u.uTime, this.animTime);
    gl.uniform1i(pr.u.uOverlay, overlayIdx);
    gl.uniform1i(pr.u.uHoverProv, this.hoverProv);
    gl.uniform1i(pr.u.uSelProv, this.selProv);
    gl.uniform1f(pr.u.uCloudAmount, ep.clouds);
    gl.uniform1f(pr.u.uCloudScale, cloudScale);
    gl.uniform2fv(pr.u.uCloudWind, cloudWind);
    gl.uniform3fv(pr.u.uTint, ep.tint);
    gl.uniform1f(pr.u.uBorderStrength, 1.0);
    gl.uniform1f(pr.u.uSeaLevel, SEA_Y);
    gl.uniform1f(pr.u.uSeason, this.seasonValue);
    gl.uniform1f(pr.u.uCloudShadowStrength, Q.cloudShadow);
    gl.uniform1f(pr.u.uAOStrength, Q.ao);
    gl.uniform1i(pr.u.uSelRealm, this._selRealm());
    gl.uniform1i(pr.u.uNationHighlight, this.nationHighlight ? 1 : 0);
    gl.uniform1i(pr.u.uCrisisEnabled, this.crisisEnabled ? 1 : 0);
    gl.uniform1f(pr.u.uSkirtDepth, -16.0);
    gl.uniform3fv(pr.u.uDeepColor, ep.deep);
    gl.bindVertexArray(this.terrainVAO);
    gl.drawElements(gl.TRIANGLES, this.terrainIndexCount, gl.UNSIGNED_INT, 0);
    draws++; tris += this.terrainIndexCount / 3;

    // 2. Strassen
    const rp0 = (g, prog, pd) => { g.useProgram(prog.p); g.uniform1f(prog.u.uPulseDetail, pd); g.uniform1f(prog.u.uPulseGain, 1.0); };
    const drawRibbon = (rb, mode, color, opacity) => {
      if (!rb || !rb.count) return;
      const rp = this.prog.ribbon;
      gl.useProgram(rp.p);
      gl.uniformMatrix4fv(rp.u.uViewProj, false, this.camera.viewProj);
      gl.uniform1i(rp.u.uMode, mode);
      gl.uniform1f(rp.u.uTime, this.animTime);
      gl.uniform3fv(rp.u.uColor, color);
      gl.uniform1f(rp.u.uOpacity, opacity);
      gl.uniform3fv(rp.u.uFogColor, ep.fog);
      gl.uniform3fv(rp.u.uCamPos, this.camera.eye);
      gl.uniform1f(rp.u.uFogDensity, ep.fogDensity);
      gl.bindVertexArray(rb.vao);
      gl.drawArrays(gl.TRIANGLES, 0, rb.count);
      draws++; tris += rb.count / 3;
    };
    const roadOpacity = this.overlay === "trade" ? 0.30 : 0.90;
    gl.enable(gl.POLYGON_OFFSET_FILL);
    drawRibbon(this.ribbons.roads, 0, this.epoch === "modern" ? [0.30, 0.30, 0.32] : [0.56, 0.45, 0.31], roadOpacity);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // 3. Instanzen (Land)
    const ip = this.prog.inst;
    gl.useProgram(ip.p);
    gl.uniformMatrix4fv(ip.u.uViewProj, false, this.camera.viewProj);
    gl.uniform1f(ip.u.uTime, this.animTime);
    gl.uniform3fv(ip.u.uSunDir, sunDir);
    gl.uniform3fv(ip.u.uSunColor, ep.sun);
    gl.uniform3fv(ip.u.uSkyColor, ep.sky);
    gl.uniform3fv(ip.u.uGroundColor, ep.ground);
    gl.uniform3fv(ip.u.uFogColor, ep.fog);
    gl.uniform1f(ip.u.uFogDensity, ep.fogDensity);
    gl.uniform3fv(ip.u.uCamPos, this.camera.eye);
    gl.uniform3fv(ip.u.uWallColor, ep.wall);
    gl.uniform3fv(ip.u.uRoofColor, ep.roof);
    gl.uniform3fv(ip.u.uAccentColor, ep.accent);
    gl.uniform1i(ip.u.uOverlay, overlayIdx);
    const drawMesh = (name) => {
      const m = this.meshes[name];
      if (!m || !m.instances) return;
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, m.instances);
      draws++; tris += m.triangles * m.instances; inst += m.instances;
    };
    for (const n of ["house", "townhouse", "tower", "keep", "modern", "industrial", "temple", "warehouse", "cart", "soldier", "banner"]) drawMesh(n);

    // 3b. Armee-Formationssockel (Phase 2)
    if (this.ribbons.armyBase && this.ribbons.armyBase.count) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      drawRibbon(this.ribbons.armyBase, 4, [0.95, 0.72, 0.30], 0.9);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.disable(gl.BLEND);
    }

    // 4. Meer
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    pr = this.prog.ocean;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uViewProj, false, this.camera.viewProj);
    gl.uniform1f(pr.u.uPlaneY, SEA_Y);
    bindTex(0, this.tex.height, pr.u.uHeight);
    gl.uniform3fv(pr.u.uSunDir, sunDir);
    gl.uniform3fv(pr.u.uSunColor, ep.sun);
    gl.uniform3fv(pr.u.uSkyColor, ep.sky);
    gl.uniform3fv(pr.u.uFogColor, ep.fog);
    gl.uniform1f(pr.u.uFogDensity, ep.fogDensity);
    gl.uniform3fv(pr.u.uCamPos, this.camera.eye);
    gl.uniform1f(pr.u.uTime, this.animTime);
    gl.uniform1i(pr.u.uOverlay, overlayIdx);
    gl.uniform1f(pr.u.uCloudAmount, ep.clouds);
    gl.uniform1f(pr.u.uCloudScale, cloudScale);
    gl.uniform2fv(pr.u.uCloudWind, cloudWind);
    gl.uniform3fv(pr.u.uTint, ep.tint);
    gl.uniform3fv(pr.u.uDeepColor, ep.deep);
    gl.uniform3fv(pr.u.uShallowColor, ep.shallow);
    gl.uniform1f(pr.u.uWaterDetail, Q.waterDetail);
    gl.uniform1f(pr.u.uCloudShadowStrength, Q.cloudShadow);
    gl.uniform1f(pr.u.uSeason, this.seasonValue);
    gl.bindVertexArray(this.oceanVAO);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    draws++; tris += 2;
    gl.depthMask(true);

    // 5. Stege + Schiffe + Kielwasser
    gl.depthMask(false);
    rp0(gl, this.prog.ribbon, Q.pulseDetail);
    drawRibbon(this.ribbons.wakes, 2, [1, 1, 1], 0.85);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(ip.p);
    drawMesh("pier");
    drawMesh("ship");

    // 6. Handelsrouten (Polish c: starker additiver Glow im Trade-Layer; Phase 2: auch in anderen Layern dezent sichtbar)
    const tradeFull = this.overlay === "trade" || this.tradePulses === "full";
    if (this.tradePulses !== "off" || this.overlay === "trade") {
      const rp = this.prog.ribbon;
      gl.useProgram(rp.p);
      gl.uniform1f(rp.u.uPulseDetail, Q.pulseDetail);
      gl.uniform1f(rp.u.uPulseGain, tradeFull ? 1.0 : 0.8);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      // In der Nähe (Stadt-/Hafenebene) werden die Bänder sehr breit: dezente Pulse dort weiter zurücknehmen
      const nearFade = tradeFull ? 1.0 : Math.min(1.0, Math.max(0.28, this.camera.dist / 260));
      const base = tradeFull ? 1.0 : Q.tradeBase * 0.62 * nearFade;
      const landBase = tradeFull ? 0.96 : Q.tradeBase * 0.58 * nearFade;
      drawRibbon(this.ribbons.tradeSea, 1, tradeFull ? [1.0, 0.76, 0.28] : [1.0, 0.80, 0.42], base);
      drawRibbon(this.ribbons.tradeLand, 3, tradeFull ? [0.42, 0.90, 1.0] : [1.0, 0.66, 0.24], landBase);
      gl.depthMask(true);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.BLEND);
    }

    // 7. Hohe Wolkenschicht am Horizont
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    pr = this.prog.cloud;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uViewProj, false, this.camera.viewProj);
    gl.uniform1f(pr.u.uPlaneY, 34.0);
    gl.uniform1f(pr.u.uTime, this.animTime);
    gl.uniform1f(pr.u.uCloudAmount, ep.clouds);
    gl.uniform1f(pr.u.uCloudScale, cloudScale);
    gl.uniform2fv(pr.u.uCloudWind, cloudWind);
    gl.uniform3fv(pr.u.uSunColor, ep.sun);
    gl.bindVertexArray(this.cloudVAO);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    draws++; tris += 2;
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);

    const cpuMs = performance.now() - t0;
    this._frameTimes.push(dt * 1000);
    if (this._frameTimes.length > 60) this._frameTimes.shift();
    const avg = this._frameTimes.reduce((a, b) => a + b, 0) / this._frameTimes.length;
    this.stats.frameMs = avg;
    this.stats.fps = avg > 0 ? 1000 / avg : 0;
    this.stats.cpuMs = cpuMs;
    this.stats.drawCalls = draws;
    this.stats.triangles = tris;
    this.stats.instances = inst;
    this.stats.frames++;
    if (this.onStats && this.stats.frames % 15 === 0) this.onStats(this.getStats());
    if (this.onFrame) this.onFrame(this);
  }

  checkErrors() {
    const gl = this.gl;
    const errs = [];
    let e;
    while ((e = gl.getError()) !== gl.NO_ERROR) errs.push(e);
    return errs;
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    const gl = this.gl;
    for (const r of this.resources) if (r.type === "buffer") gl.deleteBuffer(r.obj);
    if (this.tex) for (const t of Object.values(this.tex)) gl.deleteTexture(t);
    for (const p of Object.values(this.prog)) gl.deleteProgram(p.p);
  }
}

export { VSCALE };
