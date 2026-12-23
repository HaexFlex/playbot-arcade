/**
 * Hallwerk — 2D Eigenmode Atlas Renderer & Data Helpers (Phase 3c)
 * Pure ESM, zero dependencies, EN & de-CH (0 Eszett).
 */

export function decodeB64Uint8(b64) {
  if (typeof Uint8Array.fromBase64 === "function") {
    return Uint8Array.fromBase64(b64);
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function loadModeAtlas(url = "./data/mode_atlas.json") {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load mode_atlas.json: HTTP " + res.status);
  const data = await res.json();
  const byId = Object.create(null);
  for (const p of data.presets || []) {
    byId[p.id] = p;
  }
  return { raw: data, byId };
}

/**
 * Perceptual heatmap for normalized |P(x, y; f_k)| in [0, 1]:
 * 0.00 -> dark navy (#070b14, nodal line)
 * 0.25 -> deep indigo/blue (#1d4ed8)
 * 0.55 -> cyan-teal (#06b6d4)
 * 0.80 -> warm amber (#f59e0b)
 * 1.00 -> bright gold (#fef08a, antinode)
 */
export function modeColorRgb(norm) {
  const t = Math.max(0, Math.min(1, norm));
  const stops = [
    [0.0, 7, 11, 20],
    [0.25, 29, 78, 216],
    [0.52, 6, 182, 212],
    [0.78, 245, 158, 11],
    [1.0, 254, 240, 138],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, r0, g0, b0] = stops[i];
    const [t1, r1, g1, b1] = stops[i + 1];
    if (t <= t1) {
      const u = (t - t0) / (t1 - t0 || 1);
      return [
        Math.round(r0 + u * (r1 - r0)),
        Math.round(g0 + u * (g1 - g0)),
        Math.round(b0 + u * (b1 - b0)),
      ];
    }
  }
  return [254, 240, 138];
}

let offModeCanvas = null;
let offModeCtx = null;

export function drawModeMap(canvas, presetAtlas, modeIndex, opts = {}) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = "#080c14";
  ctx.fillRect(0, 0, W, H);

  if (!presetAtlas || !presetAtlas.modes || !presetAtlas.modes[modeIndex]) {
    ctx.fillStyle = "#64748b";
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(opts.emptyText || "No mode data", W / 2, H / 2);
    return;
  }

  const mode = presetAtlas.modes[modeIndex];
  const mw = mode.map.w;
  const mh = mode.map.h;
  const vals = decodeB64Uint8(mode.map.b64);
  const mask = presetAtlas.mask ? decodeB64Uint8(presetAtlas.mask.b64) : null;

  if (!offModeCanvas) {
    offModeCanvas = document.createElement("canvas");
    offModeCtx = offModeCanvas.getContext("2d");
  }
  if (offModeCanvas.width !== mw || offModeCanvas.height !== mh) {
    offModeCanvas.width = mw;
    offModeCanvas.height = mh;
  }

  const img = offModeCtx.createImageData(mw, mh);
  const d = img.data;

  for (let k = 0; k < mw * mh; k++) {
    const o = k * 4;
    const mk = mask ? mask[k] : 255;
    if (mk === 0) {
      // Solid wall / pillar
      d[o] = 56; d[o + 1] = 68; d[o + 2] = 88; d[o + 3] = 255;
    } else if (mk === 128) {
      // Open PML boundary
      d[o] = 17; d[o + 1] = 24; d[o + 2] = 39; d[o + 3] = 255;
    } else {
      const norm = vals[k] / 255;
      const [r, g, b] = modeColorRgb(norm);
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
  }
  offModeCtx.putImageData(img, 0, 0);

  // Fit inside canvas preserving exact room aspect ratio
  const pad = 8;
  const availW = W - pad * 2;
  const availH = H - pad * 2;
  const aspect = mw / mh;
  let drawW = availW;
  let drawH = drawW / aspect;
  if (drawH > availH) {
    drawH = availH;
    drawW = drawH * aspect;
  }
  const ox = Math.round((W - drawW) / 2);
  const oy = Math.round((H - drawH) / 2);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(offModeCanvas, ox, oy, drawW, drawH);

  // Border around room map
  ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(ox + 0.5, oy + 0.5, drawW - 1, drawH - 1);

  // Draw source & listener markers from room metadata
  const room = presetAtlas.room;
  if (room && room.gridNx && room.gridNy) {
    const sx = drawW / room.gridNx;
    const sy = drawH / room.gridNy;

    if (Array.isArray(room.listeners)) {
      room.listeners.forEach((l, idx) => {
        const lx = ox + l.cell[0] * sx;
        const ly = oy + l.cell[1] * sy;
        const isActive = opts.activeListenerId === l.id;
        ctx.beginPath();
        ctx.arc(lx, ly, isActive ? 5.5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = isActive ? "#34d399" : "rgba(52, 211, 153, 0.65)";
        ctx.fill();
        ctx.lineWidth = isActive ? 2 : 1;
        ctx.strokeStyle = "#060910";
        ctx.stroke();
        if (isActive) {
          ctx.fillStyle = "#e2e8f0";
          ctx.font = "bold 9px ui-monospace, monospace";
          ctx.textAlign = "center";
          ctx.fillText("R" + (idx + 1), lx, ly - 8);
        }
      });
    }

    if (Array.isArray(room.sourceCell)) {
      const srcX = ox + room.sourceCell[0] * sx;
      const srcY = oy + room.sourceCell[1] * sy;
      ctx.beginPath();
      ctx.arc(srcX, srcY, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#f59e0b";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#060910";
      ctx.stroke();
    }
  }

  // Compact colorbar in top-right corner
  const barW = 76;
  const barH = 8;
  const bx = ox + drawW - barW - 8;
  const by = oy + 8;
  const grad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
  grad.addColorStop(0.0, "#070b14");
  grad.addColorStop(0.25, "#1d4ed8");
  grad.addColorStop(0.52, "#06b6d4");
  grad.addColorStop(0.78, "#f59e0b");
  grad.addColorStop(1.0, "#fef08a");
  ctx.fillStyle = "rgba(6, 9, 16, 0.72)";
  ctx.fillRect(bx - 4, by - 4, barW + 8, barH + 16);
  ctx.fillStyle = grad;
  ctx.fillRect(bx, by, barW, barH);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "9px ui-monospace, monospace";
  ctx.textAlign = "left";
  ctx.fillText("0", bx, by + barH + 9);
  ctx.textAlign = "right";
  ctx.fillText("|P| max", bx + barW, by + barH + 9);

  ctx.restore();
}
