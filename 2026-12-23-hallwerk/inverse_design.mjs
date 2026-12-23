/**
 * Hallwerk — Phase 2 Inverse Acoustics Design UI & Lab Rasterizer (Pure ESM)
 * Visualizes Rechenknecht's verified inverse_design.json:
 *   - Problem 1: Seat Uniformity (seat_uniformity) — closed 12x8 m hall, 25 wall segments per side
 *   - Problem 2: Quiet-Zone Barrier (quiet_zone) — open 12x8 m PML scene, rigid U-shaped barrier
 * Plus 1-click rasterization into the live 2D-FDTD browser lab.
 */

import { FdtdGrid, MAT_AIR, MAT_RIGID, MAT_ABS, alphaToZeta } from "./sim/fdtd_core.mjs";

const MINUS = "−";

export function fmtVal(val, digits = 2, lang = "de") {
  if (val == null || !Number.isFinite(Number(val))) return "—";
  const n = Number(val);
  const absStr = Math.abs(n).toFixed(digits);
  const loc = lang === "de" ? absStr.replace(".", ",") : absStr;
  return n < 0 ? MINUS + loc : loc;
}

export function fmtSigned(val, digits = 2, lang = "de") {
  if (val == null || !Number.isFinite(Number(val))) return "—";
  const n = Number(val);
  const absStr = Math.abs(n).toFixed(digits);
  const loc = lang === "de" ? absStr.replace(".", ",") : absStr;
  if (n > 0) return "+" + loc;
  if (n < 0) return MINUS + loc;
  return loc;
}

export async function loadInverseDesign(url = "./data/inverse_design.json") {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load inverse_design.json: HTTP " + res.status);
  return await res.json();
}

/**
 * Builds an exact FdtdGrid matching Rechenknecht's dx=0.08 m setup for either
 * Problem 1 (seat_uniformity) or Problem 2 (quiet_zone), in "baseline" or "best" variant.
 */
export function buildInverseLabGrid(data, problemKey, variant = "best") {
  if (!data || !data[problemKey]) {
    throw new Error("Missing inverse design problem: " + problemKey);
  }
  const dx = (data.engine && data.engine.constants && data.engine.constants.dx_optimization_m) || 0.08;
  const courant = (data.engine && data.engine.constants && data.engine.constants.courant) || 0.65;

  if (problemKey === "seat_uniformity") {
    const su = data.seat_uniformity;
    const geom = (variant === "baseline" ? su.baseline : su.best).geometry;
    const nx = 152;
    const ny = 126;
    const jBase = 12; // base bottom wall row; interior base j in [13..112] (100 cells = 8.0 m)
    const grid = new FdtdGrid(nx, ny, dx, courant);

    const zSide = alphaToZeta(su.setup.walls.side_walls_alpha || 0.12);
    const zBack = alphaToZeta(su.setup.walls.back_wall_alpha || 0.30);

    // Fill entire grid with absorbing wall first, then carve interior air per 0.48 m segment (6 cells)
    for (let j = 0; j < ny; j++) {
      const row = j * nx;
      for (let i = 0; i < nx; i++) {
        grid.mat[row + i] = MAT_ABS;
        grid.zeta[row + i] = i === nx - 1 ? zBack : zSide;
      }
    }

    const botUnits = geom.bottom_units;
    const topUnits = geom.top_units;
    for (let s = 0; s < 25; s++) {
      const i0 = 1 + s * 6;
      const i1 = i0 + 5;
      const jBot = 13 + (botUnits[s] || 0);
      const jTop = 112 - (topUnits[s] || 0);
      for (let j = jBot; j <= jTop; j++) {
        if (j <= 0 || j >= ny - 1) continue;
        const row = j * nx;
        for (let i = i0; i <= i1; i++) {
          grid.mat[row + i] = MAT_AIR;
          grid.zeta[row + i] = 0;
        }
      }
    }

    const [sxM, syM] = su.setup.source_m;
    const source = {
      x: Math.max(1, Math.min(nx - 2, Math.round(sxM / dx))),
      y: Math.max(1, Math.min(ny - 2, jBase + Math.round(syM / dx))),
    };
    const listeners = (su.setup.listeners || []).map((l) => ({
      id: l.id,
      x: Math.max(1, Math.min(nx - 2, Math.round(l.x_m / dx))),
      y: Math.max(1, Math.min(ny - 2, jBase + Math.round(l.y_m / dx))),
      label: {
        de: l.id + " (" + fmtVal(l.x_m, 1, "de") + " m, " + fmtVal(l.y_m, 1, "de") + " m)",
        en: l.id + " (" + fmtVal(l.x_m, 1, "en") + " m, " + fmtVal(l.y_m, 1, "en") + " m)",
      },
    }));

    return {
      grid,
      source,
      listeners,
      pmlWidth: 0,
      f0: 260.0,
      durationS: 1.2,
      problemKey,
      variant,
      title: {
        de: variant === "baseline"
          ? "Inverses Design: Sitzplatz-Gleichmässigkeit (Basis 12×8 m)"
          : "Inverses Design: Sitzplatz-Gleichmässigkeit (Optimiert)",
        en: variant === "baseline"
          ? "Inverse Design: Seat Uniformity (Baseline 12×8 m)"
          : "Inverse Design: Seat Uniformity (Optimized)",
      },
    };
  }

  if (problemKey === "quiet_zone") {
    const qz = data.quiet_zone;
    const pml = 10;
    const nx = 150 + 2 * pml; // 170
    const ny = 100 + 2 * pml; // 120
    const grid = new FdtdGrid(nx, ny, dx, courant);
    grid.setupPml(pml, (data.engine && data.engine.constants && data.engine.constants.pml_sigma_max) || 3500.0);

    const rects = (variant === "baseline" ? qz.baseline : qz.best).rectangles_m || [];
    for (const [x0, y0, x1, y1] of rects) {
      const i0 = Math.max(pml, Math.min(nx - pml - 1, pml + Math.round(x0 / dx)));
      const i1 = Math.max(i0, Math.min(nx - pml - 1, pml + Math.round(x1 / dx) - 1));
      const j0 = Math.max(pml, Math.min(ny - pml - 1, pml + Math.round(y0 / dx)));
      const j1 = Math.max(j0, Math.min(ny - pml - 1, pml + Math.round(y1 / dx) - 1));
      for (let j = j0; j <= j1; j++) {
        const row = j * nx;
        for (let i = i0; i <= i1; i++) {
          grid.mat[row + i] = MAT_RIGID;
          grid.zeta[row + i] = 1e9;
        }
      }
    }

    const [sxM, syM] = qz.setup.source_m;
    const source = {
      x: Math.max(pml, Math.min(nx - pml - 1, pml + Math.round(sxM / dx))),
      y: Math.max(pml, Math.min(ny - pml - 1, pml + Math.round(syM / dx))),
    };
    const listeners = (qz.setup.quiet_zone_points || []).map((pt) => ({
      id: pt.id,
      x: Math.max(pml, Math.min(nx - pml - 1, pml + Math.round(pt.x_m / dx))),
      y: Math.max(pml, Math.min(ny - pml - 1, pml + Math.round(pt.y_m / dx))),
      label: {
        de: pt.id + " (" + fmtVal(pt.x_m, 1, "de") + " m, " + fmtVal(pt.y_m, 1, "de") + " m)",
        en: pt.id + " (" + fmtVal(pt.x_m, 1, "en") + " m, " + fmtVal(pt.y_m, 1, "en") + " m)",
      },
    }));

    return {
      grid,
      source,
      listeners,
      pmlWidth: pml,
      f0: 260.0,
      durationS: 0.4,
      problemKey,
      variant,
      title: {
        de: variant === "baseline"
          ? "Inverses Design: Ruhezone-Schallschirm (Basis gerade, 3,0 m)"
          : "Inverses Design: Ruhezone-Schallschirm (Optimiert U-Form)",
        en: variant === "baseline"
          ? "Inverse Design: Quiet-Zone Barrier (Baseline straight, 3.0 m)"
          : "Inverse Design: Quiet-Zone Barrier (Optimized U-shape)",
      },
    };
  }

  throw new Error("Unknown problemKey: " + problemKey);
}

/**
 * Draws 2D Geometry Comparison (Baseline dashed vs. Optimized solid) + source & probes.
 */
export function drawInverseGeometry(canvas, data, problemKey, opts = {}) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  const lang = opts.lang || "de";
  const labels = opts.labels || {};

  ctx.fillStyle = "#080c14";
  ctx.fillRect(0, 0, W, H);

  if (!data || !data[problemKey]) {
    ctx.fillStyle = "#94a3b8";
    ctx.font = "13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(opts.emptyText || "Loading …", W / 2, H / 2);
    ctx.textAlign = "left";
    return;
  }

  const padL = 38;
  const padR = 16;
  const padT = 28;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const isSeat = problemKey === "seat_uniformity";
  const xMin = -0.3;
  const xMax = 12.3;
  const yMin = isSeat ? -0.9 : -0.3;
  const yMax = isSeat ? 8.9 : 8.3;

  const scale = Math.min(plotW / (xMax - xMin), plotH / (yMax - yMin));
  const usedW = (xMax - xMin) * scale;
  const usedH = (yMax - yMin) * scale;
  const ox = padL + (plotW - usedW) * 0.5;
  const oy = padT + (plotH - usedH) * 0.5;

  const toX = (x) => ox + (x - xMin) * scale;
  const toY = (y) => oy + (yMax - y) * scale;

  // Subtle meter grid
  ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
  ctx.lineWidth = 1;
  ctx.font = "10px ui-monospace, monospace";
  ctx.fillStyle = "#64748b";
  for (let gx = 0; gx <= 12; gx += 2) {
    const px = toX(gx);
    ctx.beginPath();
    ctx.moveTo(px, toY(yMin));
    ctx.lineTo(px, toY(yMax));
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillText(gx + " m", px, H - 8);
  }
  for (let gy = 0; gy <= 8; gy += 2) {
    const py = toY(gy);
    ctx.beginPath();
    ctx.moveTo(toX(xMin), py);
    ctx.lineTo(toX(xMax), py);
    ctx.stroke();
    ctx.textAlign = "right";
    ctx.fillText(gy + " m", ox - 6, py + 3);
  }
  ctx.textAlign = "left";

  if (isSeat) {
    const su = data.seat_uniformity;
    const basePoly = su.baseline.geometry.polygon_m;
    const bestPoly = su.best.geometry.polygon_m;

    // Optimized room fill + solid cyan stroke
    ctx.beginPath();
    bestPoly.forEach(([x, y], idx) => {
      if (idx === 0) ctx.moveTo(toX(x), toY(y));
      else ctx.lineTo(toX(x), toY(y));
    });
    ctx.closePath();
    ctx.fillStyle = "rgba(56, 189, 248, 0.10)";
    ctx.fill();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Baseline rectangle dashed purple
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    basePoly.forEach(([x, y], idx) => {
      if (idx === 0) ctx.moveTo(toX(x), toY(y));
      else ctx.lineTo(toX(x), toY(y));
    });
    ctx.closePath();
    ctx.strokeStyle = "#c084fc";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // Source S
    const [sx, sy] = su.setup.source_m;
    ctx.beginPath();
    ctx.arc(toX(sx), toY(sy), 6.5, 0, Math.PI * 2);
    ctx.fillStyle = "#f59e0b";
    ctx.fill();
    ctx.strokeStyle = "#080c14";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#080c14";
    ctx.font = "bold 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("S", toX(sx), toY(sy) + 3);

    // 12 Seats with C80 before -> after
    for (const seat of su.per_seat) {
      const px = toX(seat.x_m);
      const py = toY(seat.y_m);
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#34d399";
      ctx.fill();
      ctx.strokeStyle = "#080c14";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const tag = seat.id + " " + fmtVal(seat["c80_best_dx0.08"], 1, lang);
      ctx.font = "9px ui-monospace, monospace";
      ctx.fillStyle = "#cbd5e1";
      ctx.textAlign = "center";
      ctx.fillText(tag, px, py - 8);
    }
    ctx.textAlign = "left";
  } else {
    const qz = data.quiet_zone;

    // Open scene 12 x 8 m frame (PML boundary)
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(toX(0), toY(8), 12 * scale, 8 * scale);
    ctx.restore();

    // Quiet zone shaded box
    ctx.fillStyle = "rgba(52, 211, 153, 0.09)";
    ctx.strokeStyle = "rgba(52, 211, 153, 0.45)";
    ctx.lineWidth = 1;
    ctx.fillRect(toX(7.0), toY(5.6), 3.0 * scale, 3.2 * scale);
    ctx.strokeRect(toX(7.0), toY(5.6), 3.0 * scale, 3.2 * scale);

    ctx.fillStyle = "#6ee7b7";
    ctx.font = "10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(labels.quietZone || "Quiet Zone", toX(8.5), toY(5.78));

    // Baseline straight barrier (dashed purple)
    ctx.save();
    ctx.setLineDash([5, 3]);
    for (const [x0, y0, x1, y1] of qz.baseline.rectangles_m) {
      const rx = toX(x0);
      const ry = toY(y1);
      const rw = Math.max(4, (x1 - x0) * scale);
      const rh = (y1 - y0) * scale;
      ctx.fillStyle = "rgba(192, 132, 252, 0.16)";
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = "#c084fc";
      ctx.lineWidth = 1.8;
      ctx.strokeRect(rx, ry, rw, rh);
    }
    ctx.restore();

    // Optimized U-barrier (solid cyan)
    for (const [x0, y0, x1, y1] of qz.best.rectangles_m) {
      const rx = toX(x0);
      const ry = toY(y1);
      const rw = Math.max(4, (x1 - x0) * scale);
      const rh = Math.max(4, (y1 - y0) * scale);
      ctx.fillStyle = "rgba(56, 189, 248, 0.85)";
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = "#bae6fd";
      ctx.lineWidth = 1;
      ctx.strokeRect(rx, ry, rw, rh);
    }

    // Source S
    const [sx, sy] = qz.setup.source_m;
    ctx.beginPath();
    ctx.arc(toX(sx), toY(sy), 6.5, 0, Math.PI * 2);
    ctx.fillStyle = "#f59e0b";
    ctx.fill();
    ctx.strokeStyle = "#080c14";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#080c14";
    ctx.font = "bold 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("S", toX(sx), toY(sy) + 3);

    // Quiet-zone probes Q1..Q6 with Delta L_eq badges
    for (const pt of qz.per_point) {
      const px = toX(pt.x_m);
      const py = toY(pt.y_m);
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#34d399";
      ctx.fill();
      ctx.strokeStyle = "#080c14";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const dLeq = pt["delta_leq_db_dx0.08_pml10"];
      ctx.font = "9px ui-monospace, monospace";
      ctx.fillStyle = "#e2e8f0";
      ctx.textAlign = "center";
      ctx.fillText(pt.id + " " + fmtSigned(dLeq, 1, lang), px, py - 8);
    }
    ctx.textAlign = "left";
  }

  // Top legend bar inside canvas
  ctx.font = "11px system-ui, sans-serif";
  let lx = padL;
  const ly = 14;
  // Baseline legend
  ctx.save();
  ctx.setLineDash([5, 3]);
  ctx.strokeStyle = "#c084fc";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(lx, ly - 3);
  ctx.lineTo(lx + 18, ly - 3);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#e9d5ff";
  const lblBase = labels.baseline || "Baseline";
  ctx.fillText(lblBase, lx + 23, ly);
  lx += 28 + ctx.measureText(lblBase).width + 12;

  // Optimized legend
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(lx, ly - 3);
  ctx.lineTo(lx + 18, ly - 3);
  ctx.stroke();
  ctx.fillStyle = "#bae6fd";
  const lblOpt = labels.optimized || "Optimized";
  ctx.fillText(lblOpt, lx + 23, ly);
  lx += 28 + ctx.measureText(lblOpt).width + 12;

  // Source dot
  ctx.beginPath();
  ctx.arc(lx + 4, ly - 3, 4, 0, Math.PI * 2);
  ctx.fillStyle = "#f59e0b";
  ctx.fill();
  ctx.fillStyle = "#fde68a";
  ctx.fillText("S", lx + 12, ly);
  lx += 26;

  // Probes dot
  ctx.beginPath();
  ctx.arc(lx + 4, ly - 3, 4, 0, Math.PI * 2);
  ctx.fillStyle = "#34d399";
  ctx.fill();
  ctx.fillStyle = "#a7f3d0";
  ctx.fillText(isSeat ? (labels.seats || "S1..S12") : "Q1..Q6", lx + 12, ly);
}

/**
 * Draws the optimization trace curve (deterministic evaluations) on #inverseTraceCanvas.
 */
export function drawOptimizationTrace(canvas, data, problemKey, opts = {}) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  const lang = opts.lang || "de";
  const labels = opts.labels || {};

  ctx.fillStyle = "#080c14";
  ctx.fillRect(0, 0, W, H);

  if (!data || !data[problemKey]) return;

  const padL = 46;
  const padR = 14;
  const padT = 22;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  if (problemKey === "seat_uniformity") {
    const su = data.seat_uniformity;
    const trace = su.optimization.trace || [];
    if (trace.length === 0) return;

    const baseSig = su.improvement["sigma_baseline_dx0.08"];
    const bestSig = su.improvement["sigma_best_dx0.08"];
    const yMax = Math.max(1.0, baseSig * 1.15);
    const yMin = 0;

    const toX = (idx) => padL + (idx / Math.max(1, trace.length - 1)) * plotW;
    const toY = (v) => padT + (1 - (v - yMin) / (yMax - yMin)) * plotH;

    // Grid lines
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1;
    ctx.font = "10px ui-monospace, monospace";
    ctx.fillStyle = "#64748b";
    for (let v = 0; v <= 1.01; v += 0.25) {
      const py = toY(v);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(W - padR, py);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(fmtVal(v, 2, lang), padL - 5, py + 3);
    }
    ctx.textAlign = "left";

    // Baseline sigma line
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "#c084fc";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(padL, toY(baseSig));
    ctx.lineTo(W - padR, toY(baseSig));
    ctx.stroke();
    ctx.restore();

    // Final robust optimum line
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(padL, toY(bestSig));
    ctx.lineTo(W - padR, toY(bestSig));
    ctx.stroke();
    ctx.restore();

    // Coarse / stage trace curve
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    trace.forEach((pt, idx) => {
      const val = pt.best_sigma_coarse != null ? pt.best_sigma_coarse : pt.best_sigma;
      const px = toX(idx);
      const py = toY(val);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Fine-grid trace points where present (robust_both_grids)
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    let startedFine = false;
    ctx.beginPath();
    trace.forEach((pt, idx) => {
      if (pt.best_sigma_fine != null) {
        const px = toX(idx);
        const py = toY(pt.best_sigma_fine);
        if (!startedFine) {
          ctx.moveTo(px, py);
          startedFine = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
    });
    if (startedFine) ctx.stroke();

    // Axis & Legend labels
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px system-ui, sans-serif";
    ctx.fillText("σ(C80) [dB]", padL, 13);
    ctx.fillStyle = "#c084fc";
    ctx.fillText((labels.baseline || "Basis") + " " + fmtVal(baseSig, 2, lang), padL + 82, 13);
    ctx.fillStyle = "#34d399";
    ctx.fillText((labels.selected || "Auswahl") + " " + fmtVal(bestSig, 2, lang) + " dB", padL + 178, 13);
    ctx.fillStyle = "#64748b";
    ctx.textAlign = "right";
    ctx.fillText((labels.suTraceX || "97 ES-Schritte (2391 FDTD-Läufe)"), W - padR, H - 7);
    ctx.textAlign = "left";
  } else {
    const qz = data.quiet_zone;
    const trace = qz.optimization.trace || [];
    if (trace.length === 0) return;

    const yMin = -2.0;
    const yMax = 5.5;
    const toX = (idx) => padL + (idx / Math.max(1, trace.length - 1)) * plotW;
    const toY = (v) => padT + (1 - (Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * plotH;

    // Grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1;
    ctx.font = "10px ui-monospace, monospace";
    ctx.fillStyle = "#64748b";
    for (const v of [-2, 0, 2, 3, 5]) {
      const py = toY(v);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(W - padR, py);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(fmtSigned(v, 0, lang), padL - 5, py + 3);
    }
    ctx.textAlign = "left";

    // +3 dB gate line
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(padL, toY(3.0));
    ctx.lineTo(W - padR, toY(3.0));
    ctx.stroke();
    ctx.restore();

    // Individual candidate dots
    ctx.fillStyle = "rgba(148, 163, 184, 0.45)";
    for (let i = 0; i < trace.length; i++) {
      const px = toX(i);
      const py = toY(trace[i].delta_leq_db);
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }

    // Running best curve
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    trace.forEach((pt, idx) => {
      const px = toX(idx);
      const py = toY(pt.best_so_far_db);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Anti-artifact selected optimum line
    const selDb = qz.delta_leq["dx0.08_pml10"];
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(padL, toY(selDb));
    ctx.lineTo(W - padR, toY(selDb));
    ctx.stroke();
    ctx.restore();

    // Labels
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px system-ui, sans-serif";
    ctx.fillText("ΔL_eq [dB]", padL, 13);
    ctx.fillStyle = "#f59e0b";
    ctx.fillText("Gate +3,0 dB".replace(",", lang === "de" ? "," : "."), padL + 70, 13);
    ctx.fillStyle = "#34d399";
    ctx.fillText((labels.selected || "Auswahl") + " " + fmtSigned(selDb, 2, lang) + " dB", padL + 158, 13);
    ctx.fillStyle = "#64748b";
    ctx.textAlign = "right";
    ctx.fillText((labels.qzTraceX || "304 deterministische Katalog-Kandidaten"), W - padR, H - 7);
    ctx.textAlign = "left";
  }
}
