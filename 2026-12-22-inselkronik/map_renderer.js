// Top-Down Shaded Voronoi Relief Map Renderer (Canvas 2D)
import { LINEAGE_META } from "./i18n.js";

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const LINEAGE_RGB = LINEAGE_META.map(m => hexToRgb(m.color));


function quadPoint(x1, y1, cx, cy, x2, y2, t) {
  const mt = 1 - t;
  return {
    x: mt * mt * x1 + 2 * mt * t * cx + t * t * x2,
    y: mt * mt * y1 + 2 * mt * t * cy + t * t * y2,
  };
}

function quadTangent(x1, y1, cx, cy, x2, y2, t) {
  const mt = 1 - t;
  return {
    dx: 2 * mt * (cx - x1) + 2 * t * (x2 - cx),
    dy: 2 * mt * (cy - y1) + 2 * t * (y2 - cy),
  };
}

function curveCtrlNorm(x1, y1, x2, y2, bend) {
  const mx = 0.5 * (x1 + x2);
  const my = 0.5 * (y1 + y2);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  return {
    cx: Math.max(-0.96, Math.min(0.96, mx + (-dy / len) * bend)),
    cy: Math.max(-0.96, Math.min(0.96, my + (dx / len) * bend)),
  };
}

function drawFlowOverlays(ctx, W, flows, ov) {
  if (!flows || !ov) return;
  const toPx = (v) => ((v + 1) * 0.5) * W;

  // 1) Diplomatic arcs (anti-hegemon coalition, trade pact, rivalry)
  if (ov.diplomacy && flows.diplomacy && flows.lineageStats) {
    for (const d of flows.diplomacy) {
      if (d.stance === "neutral") continue;
      const stA = flows.lineageStats[d.a];
      const stB = flows.lineageStats[d.b];
      if (!stA || !stB || !stA.alive || !stB.alive) continue;
      const bend = d.stance === "coalition" ? 0.16 : d.stance === "rivalry" ? -0.17 : 0.13;
      const ctrl = curveCtrlNorm(stA.cx, stA.cy, stB.cx, stB.cy, bend);
      const x1 = toPx(stA.cx), y1 = toPx(stA.cy);
      const x2 = toPx(stB.cx), y2 = toPx(stB.cy);
      const cx = toPx(ctrl.cx), cy = toPx(ctrl.cy);

      const isCoal = d.stance === "coalition";
      const isPact = d.stance === "trade_pact";
      const lineW = isCoal ? 2.8 : isPact ? 2.1 : 2.0 + Math.min(1.2, (d.tension || 0) * 1.1);
      const dash = isCoal ? [] : isPact ? [7, 4] : [4, 4];
      const color = isCoal ? "rgba(56, 232, 198, 0.94)" : isPact ? "rgba(100, 224, 155, 0.88)" : "rgba(242, 95, 92, 0.88)";

      ctx.save();
      ctx.lineCap = "round";
      ctx.setLineDash(dash);
      ctx.strokeStyle = "rgba(7, 13, 22, 0.76)";
      ctx.lineWidth = lineW + 2.8;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = lineW;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();

      if (isCoal) {
        ctx.setLineDash([]);
        const mid = quadPoint(x1, y1, cx, cy, x2, y2, 0.5);
        ctx.beginPath();
        ctx.moveTo(mid.x, mid.y - 5);
        ctx.lineTo(mid.x + 5, mid.y);
        ctx.lineTo(mid.x, mid.y + 5);
        ctx.lineTo(mid.x - 5, mid.y);
        ctx.closePath();
        ctx.fillStyle = "#38e8c6";
        ctx.fill();
        ctx.strokeStyle = "#070d16";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 2) Land & Sea trade corridors
  if (ov.trade && flows.tradeFlows) {
    for (const f of flows.tradeFlows) {
      const x1 = toPx(f.x1), y1 = toPx(f.y1);
      const x2 = toPx(f.x2), y2 = toPx(f.y2);
      const cx = toPx(f.cx), cy = toPx(f.cy);
      const isSea = f.kind === "sea";
      const lineW = Math.max(1.6, Math.min(6.0, 1.35 + Math.sqrt(Math.max(0, f.volume)) * 1.15));
      const dash = isSea ? [7, 5] : [];
      const color = isSea ? "rgba(92, 214, 255, 0.94)" : "rgba(246, 202, 110, 0.93)";

      ctx.save();
      ctx.lineCap = "round";
      ctx.setLineDash(dash);
      ctx.strokeStyle = "rgba(7, 13, 22, 0.74)";
      ctx.lineWidth = lineW + 2.8;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = lineW;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();

      // Anchor dots
      ctx.setLineDash([]);
      const r = 2.3 + Math.min(1.5, lineW * 0.24);
      for (const [ax, ay] of [[x1, y1], [x2, y2]]) {
        ctx.beginPath();
        ctx.arc(ax, ay, r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = "rgba(7, 13, 22, 0.85)";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 3) Directed net migration arrows
  if (ov.migration && flows.migrationFlows) {
    for (const f of flows.migrationFlows) {
      const x1 = toPx(f.x1), y1 = toPx(f.y1);
      const x2 = toPx(f.x2), y2 = toPx(f.y2);
      const cx = toPx(f.cx), cy = toPx(f.cy);
      const lineW = Math.max(1.6, Math.min(5.0, 1.45 + Math.sqrt(Math.max(0, f.volume)) * 2.8));

      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(7, 13, 22, 0.78)";
      ctx.lineWidth = lineW + 2.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(232, 162, 255, 0.95)";
      ctx.lineWidth = lineW;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();

      // Arrowhead near target (t = 0.88 so it does not cover capital pins)
      const tip = quadPoint(x1, y1, cx, cy, x2, y2, 0.88);
      const tan = quadTangent(x1, y1, cx, cy, x2, y2, 0.88);
      const ang = Math.atan2(tan.dy, tan.dx);
      const headLen = 7.5 + lineW * 0.9;
      const headHalf = headLen * 0.56;

      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(
        tip.x - headLen * Math.cos(ang) + headHalf * Math.sin(ang),
        tip.y - headLen * Math.sin(ang) - headHalf * Math.cos(ang)
      );
      ctx.lineTo(
        tip.x - headLen * Math.cos(ang) - headHalf * Math.sin(ang),
        tip.y - headLen * Math.sin(ang) + headHalf * Math.cos(ang)
      );
      ctx.closePath();
      ctx.strokeStyle = "rgba(7, 13, 22, 0.88)";
      ctx.lineWidth = 2.2;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.fillStyle = "#f3c8ff";
      ctx.fill();
      ctx.restore();
    }
  }
}

export class IslandMapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { willReadFrequently: true });
    this.size = 512;
    this.canvas.width = this.size;
    this.canvas.height = this.size;

    // Offscreen 128x128 pixel buffer for crisp raster compositing + 512x512 hillshade/border overlay
    this.off = document.createElement("canvas");
    this.off.width = 256;
    this.off.height = 256;
    this.octx = this.off.getContext("2d", { willReadFrequently: true });
    this.imgData = this.octx.createImageData(256, 256);

    this.island = null;
    this.hillshade = null;
    this.borderMask = null;
    this.coastMask = null;
    this.oceanRgb = null;
  }

  setIsland(island) {
    this.island = island;
    const R = island.rasterSize; // 128
    const elev = island.elevRaster;
    const own = island.ownerRaster;
    const S = 256;

    this.hillshade = new Float32Array(S * S);
    this.borderMask = new Uint8Array(S * S);
    this.coastMask = new Uint8Array(S * S);
    this.provAt = new Int16Array(S * S);
    this.oceanRgb = new Uint8ClampedArray(S * S * 3);

    // Precompute smooth 256x256 bilinear elevation & hillshade, plus crisp Voronoi province borders
    const sampleElev = (fx, fy) => {
      const x0 = Math.max(0, Math.min(R - 1, Math.floor(fx)));
      const y0 = Math.max(0, Math.min(R - 1, Math.floor(fy)));
      const x1 = Math.min(R - 1, x0 + 1);
      const y1 = Math.min(R - 1, y0 + 1);
      const tx = fx - x0;
      const ty = fy - y0;
      const a = elev[y0 * R + x0];
      const b = elev[y0 * R + x1];
      const c = elev[y1 * R + x0];
      const d = elev[y1 * R + x1];
      return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    };

    for (let y = 0; y < S; y++) {
      const ry = Math.min(R - 1, y >> 1);
      const fy = (y + 0.5) * (R / S) - 0.5;
      for (let x = 0; x < S; x++) {
        const rx = Math.min(R - 1, x >> 1);
        const fx = (x + 0.5) * (R / S) - 0.5;
        const idx = y * S + x;
        const p = own[ry * R + rx];
        this.provAt[idx] = p;

        const e = sampleElev(fx, fy);
        // Directional NW light hillshade
        const eL = sampleElev(fx - 0.7, fy);
        const eR = sampleElev(fx + 0.7, fy);
        const eU = sampleElev(fx, fy - 0.7);
        const eD = sampleElev(fx, fy + 0.7);
        const dzdx = (eR - eL) * 4.5;
        const dzdy = (eD - eU) * 4.5;
        const shade = Math.max(0.58, Math.min(1.32, 0.96 - dzdx * 0.65 - dzdy * 0.65 + e * 0.14));
        this.hillshade[idx] = shade;

        // Ocean bathymetry gradient
        const depth = Math.max(0, Math.min(1, -e * 1.45));
        const shelf = Math.exp(-depth * 7.5);
        // Subtle contour bands in ocean
        const band = (Math.floor(depth * 9) % 2 === 0) ? 3 : 0;
        this.oceanRgb[idx * 3 + 0] = Math.round(9 + shelf * 24 + band);
        this.oceanRgb[idx * 3 + 1] = Math.round(24 + shelf * 52 + band * 1.3);
        this.oceanRgb[idx * 3 + 2] = Math.round(42 + shelf * 62 + band * 1.6);
      }
    }

    // Border & coastline detection at 256x256
    for (let y = 1; y < S - 1; y++) {
      for (let x = 1; x < S - 1; x++) {
        const idx = y * S + x;
        const p = this.provAt[idx];
        if (p < 0) continue;
        const pL = this.provAt[idx - 1];
        const pR = this.provAt[idx + 1];
        const pU = this.provAt[idx - S];
        const pD = this.provAt[idx + S];
        if (pL < 0 || pR < 0 || pU < 0 || pD < 0) {
          this.coastMask[idx] = 1;
        } else if (pL !== p || pR !== p || pU !== p || pD !== p) {
          this.borderMask[idx] = 1;
        }
      }
    }
  }

  provinceAtCanvasPoint(clientX, clientY) {
    if (!this.island) return -1;
    const rect = this.canvas.getBoundingClientRect();
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    if (nx < 0 || nx >= 1 || ny < 0 || ny >= 1) return -1;
    const sx = Math.floor(nx * 256);
    const sy = Math.floor(ny * 256);
    return this.provAt[sy * 256 + sx];
  }

  render(kf, options = {}) {
    if (!this.island || !kf) return;
    const { layer = "ideology", selectedProv = -1, hoverProv = -1, showCapitals = true, flows = null, flowOverlays = null } = options;
    const S = 256;
    const data = this.imgData.data;
    const island = this.island;
    const owner = kf.owner;
    const lineage = kf.lineage;
    const wealth = kf.wealth;
    const unrest = kf.unrest;

    // Precompute RGB per province for speed
    const N = island.nProvinces;
    const pr = new Uint8Array(N);
    const pg = new Uint8Array(N);
    const pb = new Uint8Array(N);
    const isSplinter = new Uint8Array(N);

    for (let p = 0; p < N; p++) {
      let r = 82, g = 92, b = 88;
      if (layer === "ideology") {
        const fac = owner[p];
        if (fac >= 0) {
          const lin = lineage[fac];
          const base = LINEAGE_RGB[lin] || [140, 140, 140];
          r = base[0]; g = base[1]; b = base[2];
          if (fac >= 4) {
            // Splinter state: slightly lighter warm tint + subtle hatch in pixel loop
            isSplinter[p] = 1;
            r = Math.min(255, Math.round(r * 0.78 + 56));
            g = Math.min(255, Math.round(g * 0.78 + 56));
            b = Math.min(255, Math.round(b * 0.78 + 56));
          }
          // Subtle unrest tint
          if (unrest[p] > 0.62) {
            const u = Math.min(1, (unrest[p] - 0.62) * 2.2);
            r = Math.round(r * (1 - u * 0.45) + 235 * (u * 0.45));
            g = Math.round(g * (1 - u * 0.45) + 45 * (u * 0.45));
            b = Math.round(b * (1 - u * 0.45) + 45 * (u * 0.45));
          }
        }
      } else if (layer === "wealth") {
        const t = Math.max(0, Math.min(1, (wealth[p] - 0.5) / 3.2));
        r = Math.round(35 + t * 210);
        g = Math.round(60 + t * 145);
        b = Math.round(92 - t * 48);
      } else if (layer === "unrest") {
        const t = Math.max(0, Math.min(1, unrest[p]));
        r = Math.round(36 + t * 204);
        g = Math.round(78 - t * 38);
        b = Math.round(108 - t * 68);
      } else if (layer === "resources") {
        const fert = island.fertility[p];
        const ore = island.ore[p];
        const el = island.elevation[p];
        r = Math.round(45 + ore * 165 + el * 30);
        g = Math.round(65 + fert * 145 + el * 15);
        b = Math.round(52 + el * 45);
      }
      pr[p] = r; pg[p] = g; pb[p] = b;
    }

    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const idx = y * S + x;
        const p = this.provAt[idx];
        const o4 = idx * 4;
        if (p < 0) {
          data[o4] = this.oceanRgb[idx * 3];
          data[o4 + 1] = this.oceanRgb[idx * 3 + 1];
          data[o4 + 2] = this.oceanRgb[idx * 3 + 2];
          data[o4 + 3] = 255;
        } else {
          let sh = this.hillshade[idx];
          let r = pr[p] * sh;
          let g = pg[p] * sh;
          let b = pb[p] * sh;

          if (isSplinter[p] && ((x + y) & 3) === 0) {
            r *= 0.84; g *= 0.84; b *= 0.84;
          }
          if (this.coastMask[idx]) {
            r = r * 0.35 + 14;
            g = g * 0.35 + 20;
            b = b * 0.35 + 28;
          } else if (this.borderMask[idx]) {
            // Check if border is between different factions (stronger) vs same faction (subtle)
            const pR = this.provAt[idx + 1];
            const pD = this.provAt[idx + S];
            const fac = owner[p];
            const diffFac = (pR >= 0 && owner[pR] !== fac) || (pD >= 0 && owner[pD] !== fac);
            const k = diffFac ? 0.42 : 0.84;
            r *= k; g *= k; b *= k;
          }
          if (p === selectedProv || p === hoverProv) {
            const mix = p === selectedProv ? 0.42 : 0.22;
            r = r * (1 - mix) + 255 * mix;
            g = g * (1 - mix) + 248 * mix;
            b = b * (1 - mix) + 220 * mix;
          }
          data[o4] = r > 255 ? 255 : r;
          data[o4 + 1] = g > 255 ? 255 : g;
          data[o4 + 2] = b > 255 ? 255 : b;
          data[o4 + 3] = 255;
        }
      }
    }

    this.octx.putImageData(this.imgData, 0, 0);

    const ctx = this.ctx;
    const W = this.size;
    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, W, W);
    ctx.drawImage(this.off, 0, 0, W, W);

    // Subtle cartographic graticule
    ctx.strokeStyle = "rgba(180, 210, 240, 0.06)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const g = (W * i) / 4;
      ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, W); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(W, g); ctx.stroke();
    }

    // v2.0 Flow & diplomacy overlays
    if (flows && flowOverlays) {
      drawFlowOverlays(ctx, W, flows, flowOverlays);
    }

    // Founding capital pins
    if (showCapitals) {
      for (let q = 0; q < 4; q++) {
        const cap = island.startCapitals[q];
        const cx = ((island.x[cap] + 1) * 0.5) * W;
        const cy = ((island.y[cap] + 1) * 0.5) * W;
        const fac = owner[cap];
        const lin = fac >= 0 ? lineage[fac] : -1;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = "#0b131d";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = lin >= 0 ? LINEAGE_META[lin].light : "#cbd5e1";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = "#fff8e7";
        ctx.fill();
        ctx.restore();
      }
    }

    // Highlight selected province center ring
    if (selectedProv >= 0 && selectedProv < N) {
      const cx = ((island.x[selectedProv] + 1) * 0.5) * W;
      const cy = ((island.y[selectedProv] + 1) * 0.5) * W;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.strokeStyle = "#fff8e7";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * 2.5D shaded Voronoi province diff map for Phase 9 Counterfactual tab.
   * diffStates[p]: 0 = same, 1 = gained by target in B, 2 = lost by target in B, 3 = swapped between other lineages
   */
  renderDiff(diffStates, kfA, kfB, options = {}) {
    if (!this.island || !diffStates || !kfA || !kfB) return;
    const { selectedProv = -1, hoverProv = -1, showCapitals = true } = options;
    const S = 256;
    const data = this.imgData.data;
    const island = this.island;
    const N = island.nProvinces;
    const pr = new Uint8Array(N);
    const pg = new Uint8Array(N);
    const pb = new Uint8Array(N);
    const lift = new Float32Array(N);

    for (let p = 0; p < N; p++) {
      const st = diffStates[p];
      if (st === 1) {
        // Gained by target in B: emerald
        pr[p] = 48; pg[p] = 186; pb[p] = 114; lift[p] = 1.09;
      } else if (st === 2) {
        // Lost by target in B: crimson
        pr[p] = 222; pg[p] = 76; pb[p] = 76; lift[p] = 1.04;
      } else if (st === 3) {
        // Other lineage swap: warm amber
        pr[p] = 228; pg[p] = 162; pb[p] = 58; lift[p] = 1.05;
      } else {
        // Same owner: subtle desaturated tint of baseline lineage A so geography stays readable
        const facA = kfA.owner[p];
        const linA = facA >= 0 ? kfA.lineage[facA] : -1;
        const base = LINEAGE_RGB[linA] || [104, 118, 134];
        pr[p] = Math.round(74 * 0.72 + base[0] * 0.28);
        pg[p] = Math.round(86 * 0.72 + base[1] * 0.28);
        pb[p] = Math.round(102 * 0.72 + base[2] * 0.28);
        lift[p] = 0.92;
      }
    }

    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const idx = y * S + x;
        const p = this.provAt[idx];
        const o4 = idx * 4;
        if (p < 0) {
          data[o4] = this.oceanRgb[idx * 3];
          data[o4 + 1] = this.oceanRgb[idx * 3 + 1];
          data[o4 + 2] = this.oceanRgb[idx * 3 + 2];
          data[o4 + 3] = 255;
        } else {
          const sh = this.hillshade[idx] * lift[p];
          let r = pr[p] * sh;
          let g = pg[p] * sh;
          let b = pb[p] * sh;

          // Subtle diagonal hatch on "otherSwap" provinces for colorblind legibility
          if (diffStates[p] === 3 && ((x + y) & 3) === 0) {
            r *= 0.84; g *= 0.84; b *= 0.84;
          }

          if (this.coastMask[idx]) {
            r = r * 0.35 + 14;
            g = g * 0.35 + 20;
            b = b * 0.35 + 28;
          } else if (this.borderMask[idx]) {
            const pR = this.provAt[idx + 1];
            const pD = this.provAt[idx + S];
            const st = diffStates[p];
            const diffEdge = (pR >= 0 && diffStates[pR] !== st) || (pD >= 0 && diffStates[pD] !== st);
            const k = diffEdge ? 0.34 : 0.82;
            r *= k; g *= k; b *= k;
          }

          if (p === selectedProv || p === hoverProv) {
            const mix = p === selectedProv ? 0.44 : 0.24;
            r = r * (1 - mix) + 255 * mix;
            g = g * (1 - mix) + 248 * mix;
            b = b * (1 - mix) + 220 * mix;
          }

          data[o4] = r > 255 ? 255 : r;
          data[o4 + 1] = g > 255 ? 255 : g;
          data[o4 + 2] = b > 255 ? 255 : b;
          data[o4 + 3] = 255;
        }
      }
    }

    this.octx.putImageData(this.imgData, 0, 0);

    const ctx = this.ctx;
    const W = this.size;
    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, W, W);
    ctx.drawImage(this.off, 0, 0, W, W);

    // Subtle cartographic graticule
    ctx.strokeStyle = "rgba(180, 210, 240, 0.06)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const g = (W * i) / 4;
      ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, W); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(W, g); ctx.stroke();
    }

    if (showCapitals) {
      for (let q = 0; q < 4; q++) {
        const cap = island.startCapitals[q];
        const cx = ((island.x[cap] + 1) * 0.5) * W;
        const cy = ((island.y[cap] + 1) * 0.5) * W;
        const facB = kfB.owner[cap];
        const linB = facB >= 0 ? kfB.lineage[facB] : -1;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 5.0, 0, Math.PI * 2);
        ctx.fillStyle = "#0b131d";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = linB >= 0 ? LINEAGE_META[linB].light : "#cbd5e1";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, 2.0, 0, Math.PI * 2);
        ctx.fillStyle = "#fff8e7";
        ctx.fill();
        ctx.restore();
      }
    }

    if (selectedProv >= 0 && selectedProv < N) {
      const cx = ((island.x[selectedProv] + 1) * 0.5) * W;
      const cy = ((island.y[selectedProv] + 1) * 0.5) * W;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.strokeStyle = "#fff8e7";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }
}
