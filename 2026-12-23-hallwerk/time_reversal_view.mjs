/**
 * Hallwerk — Phase 6b: Acoustic Time-Reversal Mirror (TRM) Canvas Renderers (Pure ESM)
 * Renders 2D pressure wavefield snapshots / focal map and temporal compression trace p_T(t).
 * 0 Eszett (de-CH & EN).
 */

import { MAT_AIR, MAT_PML } from "./sim/fdtd_core.mjs";
import { fmtNum } from "./i18n.mjs";

/**
 * Symmetric diverging blue-white-red colormap for normalized pressure in [-1, 1].
 * Soft power compression keeps scattered ripples legible while letting the focal peak pop.
 */
export function trPressureRgb(normVal) {
  if (!Number.isFinite(normVal)) return [241, 245, 249];
  const clamped = Math.max(-1, Math.min(1, normVal));
  const mag = Math.pow(Math.abs(clamped), 0.72);
  if (clamped >= 0) {
    // White (#f1f5f9) -> Coral (#fb923c / #f87171) -> Vivid Crimson (#dc2626)
    if (mag < 0.45) {
      const f = mag / 0.45;
      return [
        Math.round(241 + (248 - 241) * f),
        Math.round(245 + (132 - 245) * f),
        Math.round(249 + (113 - 249) * f),
      ];
    }
    const f = (mag - 0.45) / 0.55;
    return [
      Math.round(248 + (210 - 248) * f),
      Math.round(132 + (24 - 132) * f),
      Math.round(113 + (32 - 113) * f),
    ];
  } else {
    // White (#f1f5f9) -> Sky Blue (#60a5fa) -> Deep Royal Blue (#1d4ed8)
    if (mag < 0.45) {
      const f = mag / 0.45;
      return [
        Math.round(241 + (96 - 241) * f),
        Math.round(245 + (165 - 245) * f),
        Math.round(249 + (250 - 249) * f),
      ];
    }
    const f = (mag - 0.45) / 0.55;
    return [
      Math.round(96 + (23 - 96) * f),
      Math.round(165 + (68 - 165) * f),
      Math.round(250 + (208 - 250) * f),
    ];
  }
}

/**
 * Compute a robust peak normalization scale excluding the immediate mirror transducer cells
 * so re-emission singularities do not wash out the room wavefield.
 */
function computeFieldScale(field, mat, nx, ny, mirror) {
  const guardR2 = 9; // 3 cells
  let maxRoom = 0.0;
  let maxAll = 0.0;
  for (let j = 0; j < ny; j++) {
    const row = j * nx;
    for (let i = 0; i < nx; i++) {
      if (mat[row + i] !== MAT_AIR) continue;
      const a = Math.abs(field[row + i]);
      if (a > maxAll) maxAll = a;
      let near = false;
      if (mirror) {
        for (let m = 0; m < mirror.length; m++) {
          const ddx = i - mirror[m].x;
          const ddy = j - mirror[m].y;
          if (ddx * ddx + ddy * ddy <= guardR2) {
            near = true;
            break;
          }
        }
      }
      if (!near && a > maxRoom) maxRoom = a;
    }
  }
  const ref = maxRoom > 1e-12 ? maxRoom : maxAll;
  return ref > 1e-12 ? ref : 1.0;
}

/**
 * Render the 2D Time-Reversal wavefield or Delay-and-Sum focal field onto a canvas.
 */
export function renderTrWavefield(canvas, payload, opts = {}) {
  if (!canvas || !payload) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const {
    frameIndex = -1,
    showBaseline = false,
    lang = "de",
  } = opts;

  const { nx, ny, dx, mat, mirror = [], targets = [] } = payload;
  let field = payload.focalField;
  let activePhase = "focus";
  let activeTimeSec = payload.focalTimeSec;
  let activeMetrics = payload.metrics;

  if (showBaseline && payload.baseline && payload.baseline.focalField) {
    field = payload.baseline.focalField;
    activePhase = "baseline";
    activeTimeSec = payload.baseline.focalTimeSec;
    activeMetrics = payload.baseline.metrics;
  } else if (frameIndex >= 0 && payload.frames && payload.frames[frameIndex]) {
    const fr = payload.frames[frameIndex];
    field = fr.field;
    activePhase = fr.phase;
    activeTimeSec = fr.timeSec;
  }

  const scale = computeFieldScale(field, mat, nx, ny, mirror);

  // Render native grid into offscreen canvas
  const off = document.createElement("canvas");
  off.width = nx;
  off.height = ny;
  const octx = off.getContext("2d");
  const img = octx.createImageData(nx, ny);
  const px = img.data;

  for (let j = 0; j < ny; j++) {
    const row = j * nx;
    for (let i = 0; i < nx; i++) {
      const idx = row + i;
      const p4 = idx * 4;
      const m = mat[idx];
      if (m === MAT_AIR) {
        const [r, g, b] = trPressureRgb(field[idx] / scale);
        px[p4] = r;
        px[p4 + 1] = g;
        px[p4 + 2] = b;
        px[p4 + 3] = 255;
      } else if (m === MAT_PML) {
        px[p4] = 15;
        px[p4 + 1] = 23;
        px[p4 + 2] = 42;
        px[p4 + 3] = 255;
      } else {
        // Walls, baffles, scatterer pillars in dark slate
        px[p4] = 30;
        px[p4 + 1] = 41;
        px[p4 + 2] = 59;
        px[p4 + 3] = 255;
      }
    }
  }
  octx.putImageData(img, 0, 0);

  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = "#0b1120";
  ctx.fillRect(0, 0, W, H);

  const pad = 12;
  const drawScale = Math.min((W - 2 * pad) / nx, (H - 2 * pad) / ny);
  const drawW = nx * drawScale;
  const drawH = ny * drawScale;
  const ox = (W - drawW) * 0.5;
  const oy = (H - drawH) * 0.5;

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, ox, oy, drawW, drawH);

  // Subtle room frame
  ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(ox, oy, drawW, drawH);

  const toX = (gx) => ox + (gx + 0.5) * drawScale;
  const toY = (gy) => oy + (gy + 0.5) * drawScale;

  // Draw transducer mirror dots (cyan)
  for (let m = 0; m < mirror.length; m++) {
    const cx = toX(mirror[m].x);
    const cy = toY(mirror[m].y);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2.6, Math.min(4.5, drawScale * 0.65)), 0, Math.PI * 2);
    ctx.fillStyle = "#22d3ee";
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "#083344";
    ctx.stroke();
  }

  // Draw measured max marker on focus or baseline view
  if ((activePhase === "focus" || activePhase === "baseline") && activeMetrics && activeMetrics.maxCell) {
    const mx = toX(activeMetrics.maxCell.x);
    const my = toY(activeMetrics.maxCell.y);
    const r = 6.5;
    ctx.save();
    ctx.strokeStyle = activePhase === "baseline" ? "#f59e0b" : "#10b981";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx, my - r);
    ctx.lineTo(mx + r, my);
    ctx.lineTo(mx, my + r);
    ctx.lineTo(mx - r, my);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // Draw target crosshair(s) T1 / T2 (gold)
  for (let k = 0; k < targets.length; k++) {
    const tx = toX(targets[k].x);
    const ty = toY(targets[k].y);
    const arm = 8;
    ctx.save();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(tx - arm, ty);
    ctx.lineTo(tx + arm, ty);
    ctx.moveTo(tx, ty - arm);
    ctx.lineTo(tx, ty + arm);
    ctx.stroke();

    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(tx - arm, ty);
    ctx.lineTo(tx + arm, ty);
    ctx.moveTo(tx, ty - arm);
    ctx.lineTo(tx, ty + arm);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(tx, ty, 4.5, 0, Math.PI * 2);
    ctx.stroke();

    const lbl = "T" + (k + 1);
    ctx.font = "bold 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fillRect(tx + 6, ty - 17, 20, 14);
    ctx.fillStyle = "#fde68a";
    ctx.fillText(lbl, tx + 8, ty - 5);
    ctx.restore();
  }

  // Corner overlay badge
  const phaseLabel =
    activePhase === "baseline"
      ? "Delay-and-Sum"
      : activePhase === "forward"
        ? (lang === "de" ? "Hinlauf" : "Forward")
        : activePhase === "focus"
          ? (lang === "de" ? "Fokus-Moment" : "Focus Instant")
          : (lang === "de" ? "Rücklauf" : "Time-Reversed");

  const badgeTxt =
    phaseLabel +
    " · t = " +
    fmtNum((activeTimeSec || 0) * 1000, 1, lang) +
    " ms · " +
    fmtNum(nx * dx, 1, lang) +
    "×" +
    fmtNum(ny * dx, 1, lang) +
    " m";

  ctx.save();
  ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
  const tw = ctx.measureText(badgeTxt).width;
  const bx = ox + 6;
  const by = oy + 6;
  ctx.fillStyle = "rgba(11, 17, 32, 0.82)";
  ctx.fillRect(bx, by, tw + 12, 20);
  ctx.strokeStyle = activePhase === "baseline" ? "rgba(245, 158, 11, 0.6)" : "rgba(34, 211, 238, 0.45)";
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, tw + 12, 20);
  ctx.fillStyle = "#e2e8f0";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(badgeTxt, bx + 6, by + 10);
  ctx.restore();
}

/**
 * Plot temporal compression trace p_T(t) at target T1, with focalTimeSec marker,
 * animation playhead cursor, and optional dashed Delay-and-Sum overlay.
 */
export function renderTrTrace(canvas, payload, opts = {}) {
  if (!canvas || !payload || !payload.targetTrace) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const {
    activeTimeSec = null,
    showBaseline = false,
    lang = "de",
  } = opts;

  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = "#0b1120";
  ctx.fillRect(0, 0, W, H);

  const trace = payload.targetTrace;
  const dt = payload.dt || 1e-4;
  const baseTrace = payload.baseline && payload.baseline.targetTrace ? payload.baseline.targetTrace : null;
  const maxSteps = Math.max(trace.length, baseTrace ? baseTrace.length : 0);
  const maxTimeMs = Math.max(1, (maxSteps - 1) * dt * 1000);

  const padL = 44;
  const padR = 14;
  const padT = 22;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const midY = padT + plotH * 0.5;

  // Grid lines
  ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
  ctx.lineWidth = 1;
  for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
    const y = padT + frac * plotH;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
  }

  // Zero axis
  ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
  ctx.beginPath();
  ctx.moveTo(padL, midY);
  ctx.lineTo(padL + plotW, midY);
  ctx.stroke();

  const xOfMs = (ms) => padL + (ms / maxTimeMs) * plotW;

  // X ticks
  ctx.fillStyle = "#94a3b8";
  ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const tickCount = 5;
  for (let k = 0; k <= tickCount; k++) {
    const ms = (k / tickCount) * maxTimeMs;
    const x = xOfMs(ms);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + plotH);
    ctx.stroke();
    ctx.fillText(fmtNum(ms, 0, lang) + " ms", x, padT + plotH + 6);
  }

  // Y labels (+1, 0, −1)
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("+1", padL - 6, padT + 4);
  ctx.fillText("0", padL - 6, midY);
  ctx.fillText("−1", padL - 6, padT + plotH - 4);

  const drawSeries = (arr, color, dashed, lineW, alpha) => {
    let peak = 0;
    for (let i = 0; i < arr.length; i++) {
      const a = Math.abs(arr[i]);
      if (a > peak) peak = a;
    }
    if (peak < 1e-12) peak = 1;
    const stride = Math.max(1, Math.floor(arr.length / Math.max(1, plotW * 2)));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    if (dashed) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    for (let i = 0; i < arr.length; i += stride) {
      const x = xOfMs(i * dt * 1000);
      const y = midY - (arr[i] / peak) * (plotH * 0.44);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  };

  // Dashed baseline overlay when present
  if (baseTrace) {
    drawSeries(baseTrace, "#f59e0b", true, showBaseline ? 2.0 : 1.4, showBaseline ? 0.95 : 0.72);
  }

  // Primary TRM trace
  drawSeries(trace, "#38bdf8", false, showBaseline ? 1.3 : 1.8, showBaseline ? 0.55 : 0.98);

  // Vertical focalTimeSec marker
  const focalMs = (payload.focalTimeSec || 0) * 1000;
  const fx = xOfMs(focalMs);
  ctx.save();
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(fx, padT);
  ctx.lineTo(fx, padT + plotH);
  ctx.stroke();
  ctx.fillStyle = "#fde68a";
  ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = fx > padL + plotW - 90 ? "right" : "left";
  ctx.textBaseline = "top";
  ctx.fillText(
    "t_focus " + fmtNum(focalMs, 1, lang) + " ms",
    fx > padL + plotW - 90 ? fx - 4 : fx + 4,
    padT + 3
  );
  ctx.restore();

  // Playhead cursor for current animation frame (backward/focus phase)
  if (activeTimeSec != null && Number.isFinite(activeTimeSec)) {
    const px = xOfMs(activeTimeSec * 1000);
    if (px >= padL && px <= padL + plotW) {
      ctx.save();
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, padT);
      ctx.lineTo(px, padT + plotH);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Compact top legend
  ctx.save();
  ctx.font = "10.5px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(padL, 8, 12, 3);
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText("TRM p_T(t)", padL + 16, 10);
  if (baseTrace) {
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(padL + 96, 10);
    ctx.lineTo(padL + 112, 10);
    ctx.stroke();
    ctx.fillStyle = "#fcd34d";
    ctx.fillText("Delay-and-Sum", padL + 116, 10);
  }
  ctx.restore();
}
