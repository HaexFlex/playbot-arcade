/**
 * Hallwerk — Phase 5b: 2D Spatial Acoustic Field Map & Phased-Array Polar View (Pure ESM)
 * Renders Lp(x,y), C80(x,y), D50(x,y) heatmaps, colorbar, and polar directivity vs |AF(theta)|.
 * 0 Eszett (de-CH & EN).
 */

import { buildPhasedArray, analyticalArrayFactor } from "./sim/field_map.mjs";

export const FIELD_LAYERS = Object.freeze(["spl", "c80", "d50"]);

export const LAYER_META = Object.freeze({
  spl: { min: -18, max: 12, unit: "dB", mid: 0, digits: 1 },
  c80: { min: -12, max: 16, unit: "dB", mid: 1, digits: 1 },
  d50: { min: 0, max: 100, unit: "%", mid: 50, digits: 0 },
});

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function sampleStops(stops, t) {
  const u = Math.max(0, Math.min(1, t));
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (u <= t1 || i === stops.length - 2) {
      const f = t1 > t0 ? (u - t0) / (t1 - t0) : 0;
      return [
        Math.round(lerp(c0[0], c1[0], f)),
        Math.round(lerp(c0[1], c1[1], f)),
        Math.round(lerp(c0[2], c1[2], f)),
      ];
    }
  }
  return stops[stops.length - 1][1];
}

// Perceptually ordered colormaps
const STOPS_SPL = [
  [0.0, [14, 17, 42]],
  [0.25, [59, 28, 108]],
  [0.5, [156, 46, 114]],
  [0.75, [232, 106, 56]],
  [1.0, [252, 232, 131]],
];

const STOPS_C80 = [
  [0.0, [30, 64, 138]],    // -12 dB (very reverberant)
  [0.32, [45, 138, 178]],  // -3 dB
  [0.46, [52, 211, 153]],  // +1 dB (optimal concert hall band -2..+4 dB)
  [0.64, [245, 208, 76]],  // +6 dB
  [1.0, [239, 68, 68]],    // +16 dB (very dry / direct)
];

const STOPS_D50 = [
  [0.0, [19, 32, 68]],
  [0.35, [37, 99, 175]],
  [0.50, [34, 184, 156]],  // 50 % speech threshold
  [0.75, [163, 224, 86]],
  [1.0, [250, 204, 21]],
];

/**
 * Map a scalar field value for a layer ("spl" | "c80" | "d50") to an [r, g, b] triplet.
 */
export function fieldColorRgb(layer, value) {
  const meta = LAYER_META[layer] || LAYER_META.spl;
  if (!Number.isFinite(value)) return [20, 26, 38];
  const t = (value - meta.min) / (meta.max - meta.min);
  if (layer === "c80") return sampleStops(STOPS_C80, t);
  if (layer === "d50") return sampleStops(STOPS_D50, t);
  return sampleStops(STOPS_SPL, t);
}

/**
 * Read all field quantities at grid cell (i, j).
 */
export function sampleFieldCell(fieldResult, i, j) {
  if (!fieldResult) return null;
  const { nx, ny, dx, isAir, splDb, c80Db, d50Pct, peakDb } = fieldResult;
  if (i < 0 || i >= nx || j < 0 || j >= ny) return null;
  const idx = j * nx + i;
  const air = isAir[idx] === 1;
  return {
    i,
    j,
    xMeters: i * dx,
    yMeters: j * dx,
    isAir: air,
    splDb: air ? splDb[idx] : NaN,
    c80Db: air ? c80Db[idx] : NaN,
    d50Pct: air ? d50Pct[idx] : NaN,
    peakDb: air ? peakDb[idx] : NaN,
  };
}

/**
 * Render the 2D spatial field map (SPL, C80, or D50) with walls, source/array, listener, and hover crosshair.
 */
export function renderFieldMapCanvas(canvas, fieldResult, opts = {}) {
  if (!canvas || !fieldResult) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const {
    layer = "spl",
    mat = null,
    listener = null,
    arrayCfg = null,
    hoverCell = null,
  } = opts;

  const { nx, ny, isAir, splDb, c80Db, d50Pct } = fieldResult;
  const data = layer === "c80" ? c80Db : layer === "d50" ? d50Pct : splDb;

  // Render field pixels into an offscreen canvas at native grid resolution
  const off = document.createElement("canvas");
  off.width = nx;
  off.height = ny;
  const octx = off.getContext("2d");
  const img = octx.createImageData(nx, ny);
  const px = img.data;

  for (let idx = 0; idx < nx * ny; idx++) {
    const o = idx * 4;
    if (isAir[idx] === 1) {
      const [r, g, b] = fieldColorRgb(layer, data[idx]);
      px[o] = r;
      px[o + 1] = g;
      px[o + 2] = b;
      px[o + 3] = 255;
    } else {
      const m = mat ? mat[idx] : 1;
      if (m === 2) {
        // PML border
        px[o] = 11; px[o + 1] = 16; px[o + 2] = 28; px[o + 3] = 255;
      } else {
        // Solid wall / obstacle
        px[o] = 36; px[o + 1] = 46; px[o + 2] = 66; px[o + 3] = 255;
      }
    }
  }
  octx.putImageData(img, 0, 0);

  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = "#0b1020";
  ctx.fillRect(0, 0, cw, ch);

  // Aspect-ratio-preserving fit
  const scale = Math.min(cw / nx, ch / ny);
  const drawW = nx * scale;
  const drawH = ny * scale;
  const ox = (cw - drawW) * 0.5;
  const oy = (ch - drawH) * 0.5;

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(off, ox, oy, drawW, drawH);

  // Store layout for pointer hit-testing
  canvas._fieldLayout = { ox, oy, scale, nx, ny };

  // Draw sources (single or phased array elements + steering vector)
  const sources = fieldResult.sources || [];
  if (sources.length > 1) {
    // Array line
    const first = sources[0];
    const last = sources[sources.length - 1];
    ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox + (first.x + 0.5) * scale, oy + (first.y + 0.5) * scale);
    ctx.lineTo(ox + (last.x + 0.5) * scale, oy + (last.y + 0.5) * scale);
    ctx.stroke();

    for (const s of sources) {
      const sx = ox + (s.x + 0.5) * scale;
      const sy = oy + (s.y + 0.5) * scale;
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(3, scale * 0.9), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Steering direction arrow
    if (arrayCfg) {
      const cx = ox + (arrayCfg.cx + 0.5) * scale;
      const cy = oy + (arrayCfg.cy + 0.5) * scale;
      const angleRad = ((arrayCfg.targetAngleDeg ?? 0) * Math.PI) / 180;
      const len = Math.min(drawW, drawH) * 0.16;
      const ex = cx + Math.cos(angleRad) * len;
      const ey = cy + Math.sin(angleRad) * len;
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      // Arrowhead
      const ah = 7;
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - ah * Math.cos(angleRad - 0.45), ey - ah * Math.sin(angleRad - 0.45));
      ctx.lineTo(ex - ah * Math.cos(angleRad + 0.45), ey - ah * Math.sin(angleRad + 0.45));
      ctx.closePath();
      ctx.fill();
    }
  } else if (sources.length === 1) {
    const sx = ox + (sources[0].x + 0.5) * scale;
    const sy = oy + (sources[0].y + 0.5) * scale;
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("S", sx, sy + 0.5);
  }

  // Draw listener R
  if (listener && Number.isFinite(listener.x) && Number.isFinite(listener.y)) {
    const rx = ox + (listener.x + 0.5) * scale;
    const ry = oy + (listener.y + 0.5) * scale;
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(rx, ry, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#0b1020";
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("R", rx, ry + 0.5);
  }

  // Draw hover crosshair
  if (hoverCell && hoverCell.isAir) {
    const hx = ox + (hoverCell.i + 0.5) * scale;
    const hy = oy + (hoverCell.j + 0.5) * scale;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(hx - 7, hy);
    ctx.lineTo(hx + 7, hy);
    ctx.moveTo(hx, hy - 7);
    ctx.lineTo(hx, hy + 7);
    ctx.stroke();
  }
}

/**
 * Render horizontal colorbar legend for the active field layer.
 */
export function renderFieldColorbar(canvas, layer) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const meta = LAYER_META[layer] || LAYER_META.spl;
  for (let x = 0; x < w; x++) {
    const val = meta.min + (x / Math.max(1, w - 1)) * (meta.max - meta.min);
    const [r, g, b] = fieldColorRgb(layer, val);
    ctx.fillStyle = "rgb(" + r + "," + g + "," + b + ")";
    ctx.fillRect(x, 0, 1, h);
  }
}

/**
 * Render free-field polar directivity plot (-80 deg .. +80 deg):
 * - Dashed cyan: analytical far-field array factor |AF(theta)|
 * - Solid orange: FDTD-measured polar response (when computed)
 */
export function renderPolarDirectivityCanvas(canvas, opts = {}) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const {
    numElements = 7,
    spacingMeters = 0.24,
    steerDeg = 0,
    window = "uniform",
    freqHz = 500,
    polarResult = null,
    labelAnalytical = "|AF(θ)|",
    labelFdtd = "FDTD",
  } = opts;

  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = "#0b1120";
  ctx.fillRect(0, 0, cw, ch);

  const cx = cw * 0.5;
  const cy = ch - 26;
  const R = Math.min(cw * 0.43, ch - 44);

  // Concentric dB rings (0 dB, -6 dB, -12 dB, -20 dB)
  const rings = [
    { frac: 1.0, label: "0 dB" },
    { frac: 0.7, label: "−6" },
    { frac: 0.4, label: "−12" },
    { frac: 0.15, label: "−20" },
  ];
  ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
  ctx.lineWidth = 1;
  ctx.font = "10px monospace";
  ctx.fillStyle = "#94a3b8";
  for (const ring of rings) {
    const r = R * ring.frac;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, 0, false);
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.fillText(ring.label, cx + r + 3, cy - 3);
  }

  // Angle spokes (-60, -30, 0, +30, +60 deg; 0 deg points straight up)
  for (const deg of [-60, -30, 0, 30, 60]) {
    const rad = ((deg - 90) * Math.PI) / 180;
    ctx.strokeStyle = deg === 0 ? "rgba(148, 163, 184, 0.35)" : "rgba(148, 163, 184, 0.16)";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(rad) * R, cy + Math.sin(rad) * R);
    ctx.stroke();
    const lx = cx + Math.cos(rad) * (R + 13);
    const ly = cy + Math.sin(rad) * (R + 13);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const sign = deg > 0 ? "+" : deg < 0 ? "−" : "";
    ctx.fillText(sign + Math.abs(deg) + "°", lx, ly);
  }

  // Target steering line
  {
    const sRad = ((steerDeg - 90) * Math.PI) / 180;
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sRad) * R, cy + Math.sin(sRad) * R);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Map amplitude [0..1] to radius on [-24 dB .. 0 dB] scale
  const ampToR = (amp) => {
    const db = 20 * Math.log10(Math.max(amp, 1e-3));
    const norm = Math.max(0, Math.min(1, (db + 24) / 24));
    return norm * R;
  };

  // Analytical |AF(theta)| curve (always available, instant preview)
  const previewArray = buildPhasedArray({
    cx: 0,
    cy: 0,
    dx: 0.05,
    numElements,
    spacingMeters,
    steerDeg,
    window,
  });

  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 1.8;
  ctx.setLineDash([5, 3]);
  ctx.beginPath();
  let first = true;
  for (let deg = -80; deg <= 80; deg += 1) {
    const af = analyticalArrayFactor((deg * Math.PI) / 180, previewArray, freqHz);
    const r = ampToR(af);
    const rad = ((deg - 90) * Math.PI) / 180;
    const x = cx + Math.cos(rad) * r;
    const y = cy + Math.sin(rad) * r;
    if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // FDTD-measured polar response (solid orange)
  if (polarResult && Array.isArray(polarResult.anglesDeg) && Array.isArray(polarResult.fdtdNorm)) {
    ctx.strokeStyle = "#f97316";
    ctx.fillStyle = "rgba(249, 115, 22, 0.16)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let i = 0; i < polarResult.anglesDeg.length; i++) {
      const deg = polarResult.anglesDeg[i];
      const r = ampToR(polarResult.fdtdNorm[i]);
      const rad = ((deg - 90) * Math.PI) / 180;
      ctx.lineTo(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Compact legend in top-left
  ctx.font = "11px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.strokeStyle = "#38bdf8";
  ctx.setLineDash([4, 2]);
  ctx.beginPath(); ctx.moveTo(10, 14); ctx.lineTo(26, 14); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText(labelAnalytical, 31, 14);

  if (polarResult) {
    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(10, 30); ctx.lineTo(26, 30); ctx.stroke();
    ctx.fillStyle = "#fed7aa";
    ctx.fillText(labelFdtd, 31, 30);
  }
}
