// Canvas 2D Scientific Charts for Inselkronik
import { LINEAGE_META, fmtNum, fmtPct, fmtSigned, getNumberLang } from "./i18n.js";

function prepCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(240, Math.round(rect.width || 480));
  const h = Math.max(120, Math.round(rect.height || 240));
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

export function drawTimelineChart(canvas, keyframes, currentIdx) {
  const { ctx, w, h } = prepCanvas(canvas);
  if (!keyframes || !keyframes.length) return;
  const pad = { l: 34, r: 10, t: 10, b: 22 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const n = keyframes.length;
  const N = keyframes[0].owner.length;

  // Compute area share series per lineage 0..3
  const shares = Array.from({ length: n }, (_, k) => {
    const kf = keyframes[k];
    const c = [0, 0, 0, 0];
    for (let p = 0; p < N; p++) {
      const f = kf.owner[p];
      if (f >= 0) {
        const L = kf.lineage[f];
        if (L >= 0 && L <= 3) c[L]++;
      }
    }
    return c.map(v => v / N);
  });

  // Stacked area from bottom up
  const stack = Array.from({ length: n }, () => [0, 0, 0, 0, 0]);
  for (let k = 0; k < n; k++) {
    let acc = 0;
    for (let L = 0; L < 4; L++) {
      stack[k][L] = acc;
      acc += shares[k][L];
    }
    stack[k][4] = acc;
  }

  for (let L = 0; L < 4; L++) {
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const x = pad.l + (k / (n - 1)) * pw;
      const y = pad.t + (1 - stack[k][L + 1]) * ph;
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let k = n - 1; k >= 0; k--) {
      const x = pad.l + (k / (n - 1)) * pw;
      const y = pad.t + (1 - stack[k][L]) * ph;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = LINEAGE_META[L].color + "cc";
    ctx.fill();
  }

  // Grid & Axes
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1;
  ctx.fillStyle = "#98abc0";
  ctx.font = "10px ui-monospace, monospace";
  ctx.textAlign = "right";
  for (const frac of [0, 0.5, 1]) {
    const y = pad.t + (1 - frac) * ph;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
    ctx.fillText(fmtPct(frac, 0), pad.l - 4, y + 3);
  }
  ctx.textAlign = "center";
  for (let yr = 0; yr <= 5000; yr += 1000) {
    const x = pad.l + (yr / 5000) * pw;
    ctx.fillText(String(yr), x, h - 5);
  }

  // Playhead
  const px = pad.l + (currentIdx / Math.max(1, n - 1)) * pw;
  ctx.strokeStyle = "#fff8e7";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px, pad.t); ctx.lineTo(px, pad.t + ph); ctx.stroke();
}

export function drawAtlasWinBars(canvas, topoData, labels) {
  const { ctx, w, h } = prepCanvas(canvas);
  const order = LINEAGE_META.map(m => m.id);
  const maxV = 0.75;
  // Left padding from the measured lineage label widths (narrow canvases keep room for the plot).
  ctx.font = "12px Inter, sans-serif";
  const maxLabelW = Math.max(...order.map(id => ctx.measureText(labels[id]).width));
  // Right padding reserves space for the percentage label placed right of the upper 95% CI end.
  ctx.font = "11px ui-monospace, monospace";
  const maxPctW = Math.max(...order.map(id => ctx.measureText(fmtPct(topoData.lineages[id].winRate, 1)).width));
  const pad = {
    l: Math.max(56, Math.min(Math.round(w * 0.44), Math.ceil(maxLabelW) + 16)),
    r: Math.ceil(maxPctW) + 12,
    t: 18,
    b: 28,
  };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  // Grid lines
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.fillStyle = "#98abc0";
  ctx.font = "10.5px ui-monospace, monospace";
  ctx.textAlign = "center";
  for (const v of [0, 0.25, 0.5, 0.75]) {
    const x = pad.l + (v / maxV) * pw;
    ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke();
    ctx.fillText(fmtPct(v, 0), x, h - 8);
  }

  const rowH = ph / 4;
  order.forEach((id, i) => {
    const d = topoData.lineages[id];
    const yCenter = pad.t + rowH * (i + 0.5);
    const barH = Math.min(24, rowH * 0.48);

    // Label
    ctx.fillStyle = "#eef2f6";
    ctx.font = "12px Inter, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(labels[id], pad.l - 10, yCenter + 4);

    // Win rate bar
    const bw = (d.winRate / maxV) * pw;
    ctx.fillStyle = LINEAGE_META[i].color;
    ctx.fillRect(pad.l, yCenter - barH / 2, bw, barH);

    // 95% CI whisker
    if (d.winRateCI95) {
      const x1 = pad.l + (d.winRateCI95[0] / maxV) * pw;
      const x2 = pad.l + (d.winRateCI95[1] / maxV) * pw;
      ctx.strokeStyle = "#fff8e7";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x1, yCenter); ctx.lineTo(x2, yCenter);
      ctx.moveTo(x1, yCenter - 5); ctx.lineTo(x1, yCenter + 5);
      ctx.moveTo(x2, yCenter - 5); ctx.lineTo(x2, yCenter + 5);
      ctx.stroke();
    }

    // Value label: always to the right of the upper 95% Wilson-CI endpoint (and of the bar end),
    // clamped so it never clips at the right canvas edge.
    const ciHi = d.winRateCI95 ? Math.max(d.winRateCI95[1], d.winRate) : d.winRate;
    const xCiHi = pad.l + (ciHi / maxV) * pw;
    const pctText = fmtPct(d.winRate, 1);
    ctx.fillStyle = "#f8ecd2";
    ctx.font = "11px ui-monospace, monospace";
    ctx.textAlign = "left";
    const pctW = ctx.measureText(pctText).width;
    const labelX = Math.min(xCiHi + 6, w - 3 - pctW);
    ctx.fillText(pctText, labelX, yCenter + 4);
  });
}

export function drawMultiLineSeries(canvas, years, seriesList, yMax = 0.45) {
  const { ctx, w, h } = prepCanvas(canvas);
  const pad = { l: 42, r: 14, t: 14, b: 26 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  // Grid
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.fillStyle = "#98abc0";
  ctx.font = "10.5px ui-monospace, monospace";
  ctx.textAlign = "right";
  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const v = (yMax * i) / ticks;
    const y = pad.t + (1 - v / yMax) * ph;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
    ctx.fillText(fmtPct(v, 0), pad.l - 6, y + 3);
  }
  ctx.textAlign = "center";
  for (let yr = 0; yr <= 5000; yr += 1000) {
    const x = pad.l + (yr / 5000) * pw;
    ctx.fillText(String(yr), x, h - 6);
  }

  // Lines
  for (const s of seriesList) {
    ctx.save();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width || 2.2;
    if (s.dashed) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    s.values.forEach((v, idx) => {
      const x = pad.l + (years[idx] / 5000) * pw;
      const y = pad.t + (1 - Math.min(yMax, Math.max(0, v)) / yMax) * ph;
      if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();
  }
}

export function drawMorrisScatter(canvas, morrisAxes, metric, axisLabels) {
  const { ctx, w, h } = prepCanvas(canvas);
  const pad = { l: 48, r: 22, t: 18, b: 34 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  const pts = Object.entries(morrisAxes).map(([k, v]) => ({
    key: k,
    label: axisLabels[k]?.name || k,
    x: v[metric].muStar,
    y: v[metric].sigma,
  }));
  const maxX = Math.max(0.05, ...pts.map(p => p.x)) * 1.18;
  const maxY = Math.max(0.05, ...pts.map(p => p.y)) * 1.18;

  // Grid & axes
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.fillStyle = "#98abc0";
  ctx.font = "10.5px ui-monospace, monospace";
  for (let i = 0; i <= 4; i++) {
    const xv = (maxX * i) / 4;
    const x = pad.l + (xv / maxX) * pw;
    ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillText(fmtNum(xv, 2), x, h - 14);

    const yv = (maxY * i) / 4;
    const y = pad.t + (1 - yv / maxY) * ph;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
    ctx.textAlign = "right";
    ctx.fillText(fmtNum(yv, 2), pad.l - 6, y + 3);
  }
  ctx.textAlign = "center";
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText("mu* (mean |EE|)", pad.l + pw / 2, h - 2);

  // Diagonal reference sigma = mu*
  ctx.save();
  ctx.strokeStyle = "rgba(230, 169, 56, 0.35)";
  ctx.setLineDash([4, 4]);
  const dMax = Math.min(maxX, maxY);
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t + ph);
  ctx.lineTo(pad.l + (dMax / maxX) * pw, pad.t + (1 - dMax / maxY) * ph);
  ctx.stroke();
  ctx.restore();

  // Points
  const palette = ["#e6a938", "#3cb878", "#4b8fe2", "#d65a4f", "#b07fe8", "#45c4c0", "#e68549"];
  const circles = pts.map((p) => ({
    x: pad.l + (p.x / maxX) * pw,
    y: pad.t + (1 - p.y / maxY) * ph,
  }));
  circles.forEach((c, idx) => {
    ctx.beginPath();
    ctx.arc(c.x, c.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = palette[idx % palette.length];
    ctx.fill();
    ctx.strokeStyle = "#0b131d";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  // Deterministic label placement with collision avoidance:
  // 1) candidate positions around each point (right/left, then vertical shifts),
  // 2) greedy choice of the lowest-penalty candidate (overlaps with placed labels, points, bounds),
  // 3) relaxation passes that push still-overlapping labels apart vertically/horizontally,
  // 4) thin leader line from a point to any label that was moved away from its default spot.
  const labelFontPx = w < 420 ? 10.5 : 11;
  ctx.font = labelFontPx + "px Inter, sans-serif";
  const LH = labelFontPx + 3; // label box height
  const bounds = { x0: 2, y0: 2, x1: w - 2, y1: h - 16 };
  const GAP = 2;
  const labelsArr = pts.map((p, idx) => {
    const c = circles[idx];
    const tw = ctx.measureText(p.label).width;
    const preferLeft = c.x > pad.l + pw * 0.72;
    return { idx, text: p.label, px: c.x, py: c.y, w: tw, h: LH, preferLeft, x: 0, y: 0, moved: false };
  });

  const rectOverlapArea = (a, b, gap) => {
    const ox = Math.min(a.x + a.w + gap, b.x + b.w + gap) - Math.max(a.x - gap, b.x - gap);
    const oy = Math.min(a.y + a.h + gap, b.y + b.h + gap) - Math.max(a.y - gap, b.y - gap);
    return ox > 0 && oy > 0 ? ox * oy : 0;
  };
  const hitsPoint = (lb, c, r) => {
    const nx = Math.max(lb.x, Math.min(c.x, lb.x + lb.w));
    const ny = Math.max(lb.y, Math.min(c.y, lb.y + lb.h));
    return (c.x - nx) * (c.x - nx) + (c.y - ny) * (c.y - ny) < r * r;
  };
  const outOfBounds = (lb) =>
    Math.max(0, bounds.x0 - lb.x) + Math.max(0, lb.x + lb.w - bounds.x1) +
    Math.max(0, bounds.y0 - lb.y) + Math.max(0, lb.y + lb.h - bounds.y1);

  const clampLabel = (lb) => {
    lb.x = Math.max(bounds.x0, Math.min(bounds.x1 - lb.w, lb.x));
    lb.y = Math.max(bounds.y0, Math.min(bounds.y1 - lb.h, lb.y));
  };

  // Greedy placement, densest-first is unnecessary: deterministic order by x then y.
  const order = labelsArr.map((_, i) => i).sort((a, b) =>
    labelsArr[a].px - labelsArr[b].px || labelsArr[a].py - labelsArr[b].py || a - b);
  const placed = [];
  for (const i of order) {
    const lb = labelsArr[i];
    const sides = lb.preferLeft ? [-1, 1] : [1, -1];
    const cands = [];
    for (const side of sides) {
      for (const dy of [0, -LH, LH, -2 * LH, 2 * LH, -3 * LH, 3 * LH]) {
        const x = side > 0 ? lb.px + 9 : lb.px - 9 - lb.w;
        cands.push({ x, y: lb.py - lb.h / 2 + dy, side, dy, centered: false });
      }
    }
    for (const dy of [-lb.h - 5, lb.h + 5, -2 * lb.h - 5, 2 * lb.h + 5]) {
      cands.push({ x: lb.px - lb.w / 2, y: lb.py - lb.h / 2 + dy, side: 0, dy, centered: true });
    }
    let best = null, bestScore = Infinity;
    for (let ci = 0; ci < cands.length; ci++) {
      const cd = cands[ci];
      const box = { x: cd.x, y: cd.y, w: lb.w, h: lb.h };
      let score = ci * 0.01; // deterministic tie-break: earlier candidate preferred
      score += outOfBounds(box) * 40;
      score += Math.abs(cd.dy) * 0.6;
      if (!cd.centered && cd.side !== sides[0]) score += 4;
      if (cd.centered) score += 3;
      for (const pb of placed) score += rectOverlapArea(box, pb, GAP) > 0 ? 1000 + rectOverlapArea(box, pb, GAP) : 0;
      for (const c of circles) if (hitsPoint(box, c, 7.5)) score += 300;
      if (score < bestScore) { bestScore = score; best = box; }
    }
    lb.x = best.x; lb.y = best.y;
    clampLabel(lb);
    placed.push(lb);
  }

  // Relaxation: separate remaining overlaps (label-label, label-point).
  for (let iter = 0; iter < 60; iter++) {
    let changed = false;
    for (let a = 0; a < labelsArr.length; a++) {
      for (let b = a + 1; b < labelsArr.length; b++) {
        const A = labelsArr[a], B = labelsArr[b];
        if (rectOverlapArea(A, B, GAP) <= 0) continue;
        const overlapY = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y) + GAP;
        const overlapX = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x) + GAP;
        if (overlapY <= overlapX) {
          const dir = (A.y + A.h / 2) <= (B.y + B.h / 2) ? -1 : 1;
          const push = overlapY / 2 + 0.5;
          A.y += dir * push; B.y -= dir * push;
        } else {
          const dir = (A.x + A.w / 2) <= (B.x + B.w / 2) ? -1 : 1;
          const push = overlapX / 2 + 0.5;
          A.x += dir * push; B.x -= dir * push;
        }
        clampLabel(A); clampLabel(B);
        changed = true;
      }
    }
    for (const lb of labelsArr) {
      for (const c of circles) {
        if (!hitsPoint(lb, c, 7.5)) continue;
        // push vertically away from the point
        const mid = lb.y + lb.h / 2;
        lb.y += mid <= c.y ? -3 : 3;
        clampLabel(lb);
        changed = true;
      }
    }
    if (!changed) break;
  }

  // Draw leader lines + labels
  ctx.font = labelFontPx + "px Inter, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  for (const lb of labelsArr) {
    const defaultLeft = lb.preferLeft ? lb.px - 9 - lb.w : lb.px + 9;
    const defaultTop = lb.py - lb.h / 2;
    lb.moved = Math.abs(lb.x - defaultLeft) > 1.5 || Math.abs(lb.y - defaultTop) > 1.5;
    if (lb.moved) {
      // nearest point on label box to the data point
      const tx = Math.max(lb.x, Math.min(lb.px, lb.x + lb.w));
      const ty = Math.max(lb.y, Math.min(lb.py, lb.y + lb.h));
      const ddx = tx - lb.px, ddy = ty - lb.py;
      const dist = Math.hypot(ddx, ddy) || 1;
      if (dist > 8) {
        ctx.save();
        ctx.strokeStyle = "rgba(248, 236, 210, 0.45)";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(lb.px + (ddx / dist) * 7, lb.py + (ddy / dist) * 7);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  for (const lb of labelsArr) {
    // subtle backing so labels stay readable over grid lines
    ctx.fillStyle = "rgba(21, 35, 52, 0.72)";
    ctx.fillRect(lb.x - 1, lb.y, lb.w + 2, lb.h);
  }
  ctx.fillStyle = "#f8ecd2";
  for (const lb of labelsArr) {
    ctx.fillText(lb.text, lb.x, lb.y + lb.h - 3.5);
  }
  // Expose label boxes for layout verification (no visual effect).
  canvas.__labelBoxes = labelsArr.map((lb) => ({ text: lb.text, x: lb.x, y: lb.y, w: lb.w, h: lb.h, moved: lb.moved }));
}

export function drawOatCurve(canvas, levels, oatMetric) {
  const { ctx, w, h } = prepCanvas(canvas);
  const pad = { l: 46, r: 16, t: 16, b: 30 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  const mean = oatMetric.mean;
  const se = oatMetric.se;
  const maxY = Math.max(0.1, ...mean.map((m, i) => m + se[i])) * 1.15;
  const minY = Math.min(0, ...mean.map((m, i) => m - se[i]));
  const span = Math.max(1e-6, maxY - minY);

  const toX = lv => pad.l + lv * pw;
  const toY = v => pad.t + (1 - (v - minY) / span) * ph;

  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.fillStyle = "#98abc0";
  ctx.font = "10.5px ui-monospace, monospace";
  for (let i = 0; i <= 4; i++) {
    const v = minY + (span * i) / 4;
    const y = toY(v);
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
    ctx.textAlign = "right";
    ctx.fillText(fmtNum(v, 2), pad.l - 6, y + 3);
  }
  ctx.textAlign = "center";
  for (const lv of [0, 0.25, 0.5, 0.75, 1]) {
    ctx.fillText(fmtNum(lv, 2), toX(lv), h - 8);
  }

  // +/- 1 SE ribbon
  ctx.beginPath();
  levels.forEach((lv, i) => {
    const x = toX(lv), y = toY(mean[i] + se[i]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  for (let i = levels.length - 1; i >= 0; i--) {
    ctx.lineTo(toX(levels[i]), toY(mean[i] - se[i]));
  }
  ctx.closePath();
  ctx.fillStyle = "rgba(230, 169, 56, 0.22)";
  ctx.fill();

  // Mean curve
  ctx.strokeStyle = "#e6a938";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  levels.forEach((lv, i) => {
    const x = toX(lv), y = toY(mean[i]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Dots
  levels.forEach((lv, i) => {
    ctx.beginPath();
    ctx.arc(toX(lv), toY(mean[i]), 3.5, 0, Math.PI * 2);
    ctx.fillStyle = "#fff8e7";
    ctx.fill();
  });
}

export function drawHeatmap4x4(canvas, grid, rowLabels, colLabels, opts = {}) {
  const { ctx, w, h } = prepCanvas(canvas);
  const pad = { l: opts.leftPad || 64, r: 12, t: 28, b: 22 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const cw = pw / 4;
  const ch = ph / 4;

  let lo = Infinity, hi = -Infinity;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const v = grid[r][c];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (opts.center05) { lo = 0.44; hi = 0.56; }
  const span = Math.max(1e-6, hi - lo);

  ctx.font = "11px ui-monospace, monospace";
  for (let c = 0; c < 4; c++) {
    ctx.fillStyle = "#cbd5e1";
    ctx.textAlign = "center";
    ctx.fillText(colLabels[c], pad.l + (c + 0.5) * cw, pad.t - 8);
  }

  for (let r = 0; r < 4; r++) {
    ctx.fillStyle = "#cbd5e1";
    ctx.textAlign = "right";
    ctx.fillText(rowLabels[r], pad.l - 8, pad.t + (r + 0.5) * ch + 4);
    for (let c = 0; c < 4; c++) {
      const v = grid[r][c];
      const t = Math.max(0, Math.min(1, (v - lo) / span));
      let fill;
      if (opts.center05) {
        // Diverging red <-> slate <-> green around 0.5
        if (v >= 0.5) {
          const u = Math.min(1, (v - 0.5) / 0.06);
          fill = `rgb(${Math.round(35 + 25 * (1 - u))}, ${Math.round(62 + 122 * u)}, ${Math.round(78 + 40 * u)})`;
        } else {
          const u = Math.min(1, (0.5 - v) / 0.06);
          fill = `rgb(${Math.round(35 + 178 * u)}, ${Math.round(62 + 25 * (1 - u))}, ${Math.round(78 - 18 * u)})`;
        }
      } else {
        fill = `rgb(${Math.round(24 + t * 206)}, ${Math.round(45 + t * 124)}, ${Math.round(74 - t * 22)})`;
      }
      ctx.fillStyle = fill;
      ctx.fillRect(pad.l + c * cw + 2, pad.t + r * ch + 2, cw - 4, ch - 4);

      ctx.fillStyle = "#fff8e7";
      ctx.textAlign = "center";
      ctx.fillText(opts.pct ? fmtPct(v, 1) : fmtNum(v, 3), pad.l + (c + 0.5) * cw, pad.t + (r + 0.5) * ch + 4);
    }
  }
}

// ---------------------------------------------------------------------------
// v1.1 Vergleich: Divergenz-Zeitleiste  dA_i(t) = A_{B,i}(t) - A_{A,i}(t) in Prozentpunkten
// diffA/diffB: Arrays [nKeyframes][4] mit Flaechenanteilen 0..1. Liefert die Plot-Geometrie
// (fuer Klick-/Zieh-Scrubbing) zurueck.
// ---------------------------------------------------------------------------
export function drawDivergenceChart(canvas, years, diffA, diffB, currentIdx, opts = {}) {
  const { ctx, w, h } = prepCanvas(canvas);
  const pad = { l: w < 420 ? 46 : 54, r: 12, t: 12, b: 24 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const geom = { padL: pad.l, plotW: pw, w, h };
  canvas.__diffGeom = geom;
  const n = years && years.length ? years.length : 0;
  if (!n || !diffA || !diffB) return geom;

  const deltas = [];
  let maxAbs = 0;
  for (let L = 0; L < 4; L++) {
    const arr = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      arr[k] = ((diffB[k]?.[L] || 0) - (diffA[k]?.[L] || 0)) * 100;
      if (Math.abs(arr[k]) > maxAbs) maxAbs = Math.abs(arr[k]);
    }
    deltas.push(arr);
  }
  // Symmetrische Y-Achse, Schrittweite 5 / 10 / 20 / 25 Pp.
  const steps = [5, 10, 20, 25, 50];
  let step = steps[steps.length - 1];
  for (const s of steps) { if (maxAbs <= 2 * s) { step = s; break; } }
  const yMax = Math.max(step, Math.ceil(maxAbs / step) * step);
  const yOf = (v) => pad.t + (1 - (v + yMax) / (2 * yMax)) * ph;
  const xOf = (k) => pad.l + (n > 1 ? k / (n - 1) : 0) * pw;

  // Grid + Y-Achse (Prozentpunkte, de-CH mit Dezimalkomma und U+2212)
  ctx.font = "10.5px ui-monospace, monospace";
  ctx.textAlign = "right";
  for (let v = -yMax; v <= yMax + 1e-9; v += step) {
    const y = yOf(v);
    const zero = Math.abs(v) < 1e-9;
    ctx.strokeStyle = zero ? "rgba(255, 248, 231, 0.55)" : "rgba(255,255,255,0.10)";
    ctx.lineWidth = zero ? 1.4 : 1;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
    ctx.fillStyle = zero ? "#f8ecd2" : "#98abc0";
    const label = zero ? "0" : (v > 0 ? "+" : "") + fmtNum(v, 0);
    ctx.fillText(label + (opts.ppUnit ? " " + opts.ppUnit : ""), pad.l - 5, y + 3);
  }
  ctx.fillStyle = "#98abc0";
  ctx.textAlign = "center";
  const xStep = w < 420 ? 2500 : 1000;
  for (let yr = 0; yr <= 5000; yr += xStep) {
    const x = pad.l + (yr / 5000) * pw;
    ctx.fillText(String(yr), x, h - 6);
  }

  // Linien
  for (let L = 0; L < 4; L++) {
    ctx.save();
    ctx.strokeStyle = LINEAGE_META[L].color;
    ctx.lineWidth = 2.1;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const x = xOf(k), y = yOf(deltas[L][k]);
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Jahres-Cursor
  const ci = Math.max(0, Math.min(n - 1, currentIdx | 0));
  const px = xOf(ci);
  ctx.strokeStyle = "#fff8e7";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px, pad.t); ctx.lineTo(px, pad.t + ph); ctx.stroke();
  ctx.fillStyle = "#fff8e7";
  ctx.beginPath(); ctx.arc(px, pad.t + 5, 4.5, 0, Math.PI * 2); ctx.fill();
  for (let L = 0; L < 4; L++) {
    ctx.beginPath(); ctx.arc(px, yOf(deltas[L][ci]), 3.2, 0, Math.PI * 2);
    ctx.fillStyle = LINEAGE_META[L].light; ctx.fill();
  }
  return geom;
}

/** Keyframe-Index aus einer Client-X-Position auf der Divergenz-Zeitleiste. */
export function divergenceIndexAt(canvas, clientX, n) {
  const g = canvas.__diffGeom;
  const rect = canvas.getBoundingClientRect();
  if (!g || !rect.width || n < 2) return 0;
  const x = (clientX - rect.left) * (g.w / rect.width);
  const f = (x - g.padL) / g.plotW;
  return Math.max(0, Math.min(n - 1, Math.round(f * (n - 1))));
}

function niceCeil(val, steps) {
  const safe = Math.max(steps[0], val);
  for (const s of steps) {
    if (safe <= s * 4) return Math.ceil(safe / s) * s;
  }
  const last = steps[steps.length - 1];
  return Math.ceil(safe / last) * last;
}

export function drawFlowsChart(canvas, flowTimeline, currentIdx, opts = {}) {
  const { ctx, w, h } = prepCanvas(canvas);
  const series = flowTimeline?.series;
  const n = series?.years?.length || 0;
  if (!n) {
    canvas.__flowsGeom = { padL: 40, plotW: Math.max(100, w - 80), w, h };
    return canvas.__flowsGeom;
  }

  let maxTrade = 0;
  let maxMig = 0;
  for (let k = 0; k < n; k++) {
    if (series.landTrade[k] > maxTrade) maxTrade = series.landTrade[k];
    if (series.seaTrade[k] > maxTrade) maxTrade = series.seaTrade[k];
    if (series.migration[k] > maxMig) maxMig = series.migration[k];
  }

  const tradeMax = niceCeil(maxTrade * 1.12, [0.5, 1, 2, 5, 10, 20, 50]);
  const migMax = niceCeil(maxMig * 1.15, [0.1, 0.2, 0.5, 1, 2, 5]);
  const tradeDec = tradeMax < 4 ? 1 : 0;
  const migDec = migMax < 2 ? 2 : 1;

  const tradeTicks = [0, tradeMax * 0.5, tradeMax];
  const migTicks = [0, migMax * 0.5, migMax];

  ctx.font = "10.5px ui-monospace, monospace";
  const maxLeftW = Math.max(...tradeTicks.map((v) => ctx.measureText(fmtNum(v, tradeDec)).width));
  const maxRightW = Math.max(...migTicks.map((v) => ctx.measureText(fmtNum(v, migDec)).width));

  const pad = {
    l: Math.max(36, Math.ceil(maxLeftW) + 10),
    r: Math.max(36, Math.ceil(maxRightW) + 10),
    t: 20,
    b: 24,
  };
  const pw = Math.max(80, w - pad.l - pad.r);
  const ph = Math.max(60, h - pad.t - pad.b);
  const geom = { padL: pad.l, plotW: pw, w, h };
  canvas.__flowsGeom = geom;

  const xOf = (k) => pad.l + (n > 1 ? k / (n - 1) : 0) * pw;
  const yTrade = (v) => pad.t + (1 - Math.max(0, v) / tradeMax) * ph;
  const yMig = (v) => pad.t + (1 - Math.max(0, v) / migMax) * ph;

  // Anti-hegemon coalition shading bands
  if (series.coalitions) {
    const colW = Math.max(2, pw / Math.max(1, n - 1));
    ctx.fillStyle = "rgba(56, 232, 198, 0.12)";
    for (let k = 0; k < n; k++) {
      if (series.coalitions[k] > 0) {
        const x = xOf(k) - colW * 0.5;
        ctx.fillRect(Math.max(pad.l, x), pad.t, Math.min(colW, pad.l + pw - Math.max(pad.l, x)), ph);
      }
    }
  }

  // Horizontal grid + Left/Right Y-axis labels
  ctx.font = "10.5px ui-monospace, monospace";
  for (let i = 0; i < 3; i++) {
    const frac = i * 0.5;
    const y = pad.t + (1 - frac) * ph;
    ctx.strokeStyle = i === 0 ? "rgba(255,255,255,0.20)" : "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();

    ctx.textAlign = "right";
    ctx.fillStyle = "#d9c89e";
    ctx.fillText(fmtNum(tradeTicks[i], tradeDec), pad.l - 5, y + 3);

    ctx.textAlign = "left";
    ctx.fillStyle = "#e8a2ff";
    ctx.fillText(fmtNum(migTicks[i], migDec), pad.l + pw + 5, y + 3);
  }

  // Axis top captions (never clipped on narrow 390px viewports)
  ctx.font = "10px Inter, sans-serif";
  if (opts.tradeAxisLabel) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#d9c89e";
    ctx.fillText(opts.tradeAxisLabel, pad.l, 12);
  }
  if (opts.migAxisLabel) {
    ctx.textAlign = "right";
    ctx.fillStyle = "#e8a2ff";
    ctx.fillText(opts.migAxisLabel, pad.l + pw, 12);
  }

  // X-axis year ticks
  ctx.font = "10.5px ui-monospace, monospace";
  ctx.fillStyle = "#98abc0";
  ctx.textAlign = "center";
  const xStep = w < 420 ? 2500 : 1000;
  for (let yr = 0; yr <= 5000; yr += xStep) {
    const x = pad.l + (yr / 5000) * pw;
    ctx.fillText(String(yr), x, h - 6);
  }

  // Series helper
  const drawLine = (arr, yFn, color, lineW, dash) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    ctx.lineJoin = "round";
    ctx.setLineDash(dash);
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const x = xOf(k), y = yFn(arr[k]);
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  };

  drawLine(series.landTrade, yTrade, "#f6ca6e", 2.1, []);
  drawLine(series.seaTrade, yTrade, "#5cd6ff", 2.0, [6, 3]);
  drawLine(series.migration, yMig, "#e8a2ff", 1.9, []);

  // Playhead
  const ci = Math.max(0, Math.min(n - 1, currentIdx | 0));
  const px = xOf(ci);
  ctx.strokeStyle = "#fff8e7";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px, pad.t);
  ctx.lineTo(px, pad.t + ph);
  ctx.stroke();

  ctx.fillStyle = "#fff8e7";
  ctx.beginPath();
  ctx.arc(px, pad.t + 4, 4, 0, Math.PI * 2);
  ctx.fill();

  const pts = [
    [yTrade(series.landTrade[ci]), "#f6ca6e"],
    [yTrade(series.seaTrade[ci]), "#5cd6ff"],
    [yMig(series.migration[ci]), "#e8a2ff"],
  ];
  for (const [py, col] of pts) {
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = "#0b131d";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  return geom;
}

export function flowsIndexAt(canvas, clientX, n) {
  const g = canvas.__flowsGeom;
  const rect = canvas.getBoundingClientRect();
  if (!g || !rect.width || n < 2) return 0;
  const x = (clientX - rect.left) * (g.w / rect.width);
  const f = (x - g.padL) / g.plotW;
  return Math.max(0, Math.min(n - 1, Math.round(f * (n - 1))));
}

// ---------------------------------------------------------------------------
// Phase 9 (v2.1): Counterfactual Divergence Timeline & Causal Ensemble CI Plot
// ---------------------------------------------------------------------------

export function drawCounterfactualDivergenceChart(canvas, years, terrDivergence, targetAreaDelta, milestones, currentIdx, opts = {}) {
  const { ctx, w, h } = prepCanvas(canvas);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0d1520";
  ctx.fillRect(0, 0, w, h);

  const n = years ? years.length : 0;
  if (n < 2) return null;

  const pad = { l: 44, r: 44, t: 22, b: 24 };
  const pw = Math.max(80, w - pad.l - pad.r);
  const ph = Math.max(60, h - pad.t - pad.b);
  const geom = { padL: pad.l, plotW: pw, w, h };
  canvas.__cfDivGeom = geom;

  const xOf = (k) => pad.l + (k / (n - 1)) * pw;
  const yDiv = (v) => pad.t + (1 - Math.max(0, Math.min(1, v))) * ph;

  // Symmetric right axis for target area delta (-maxD .. +maxD)
  let maxD = 0.15;
  if (targetAreaDelta) {
    for (let k = 0; k < n; k++) {
      const a = Math.abs(targetAreaDelta[k] || 0);
      if (a > maxD) maxD = a;
    }
  }
  maxD = Math.min(1, Math.ceil(maxD * 20) / 20);
  const yDel = (v) => pad.t + (0.5 - Math.max(-maxD, Math.min(maxD, v)) / (2 * maxD)) * ph;

  // Grid & axes
  ctx.font = "10.5px ui-monospace, monospace";
  for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
    const y = yDiv(frac);
    ctx.strokeStyle = frac === 0.5 ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + pw, y);
    ctx.stroke();

    if (frac === 0 || frac === 0.5 || frac === 1) {
      ctx.textAlign = "right";
      ctx.fillStyle = "#e8b959";
      ctx.fillText(fmtPct(frac, 0), pad.l - 5, y + 3);
    }
  }

  // Right axis ticks for target delta
  ctx.textAlign = "left";
  ctx.fillStyle = "#74d8a3";
  ctx.fillText("+" + fmtPct(maxD, 0), pad.l + pw + 5, pad.t + 4);
  ctx.fillStyle = "#98abc0";
  ctx.fillText("0", pad.l + pw + 5, pad.t + ph * 0.5 + 3);
  ctx.fillStyle = "#f28b82";
  ctx.fillText(fmtSigned(-maxD * 100, 0) + (getNumberLang() === "de" ? " %" : "%"), pad.l + pw + 5, pad.t + ph + 3);

  // Top axis captions
  ctx.font = "10px Inter, sans-serif";
  if (opts.divLabel) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#e8b959";
    ctx.fillText(opts.divLabel, pad.l, 13);
  }
  if (opts.deltaLabel) {
    ctx.textAlign = "right";
    ctx.fillStyle = "#74d8a3";
    ctx.fillText(opts.deltaLabel, pad.l + pw, 13);
  }

  // X-axis year ticks
  ctx.font = "10.5px ui-monospace, monospace";
  ctx.fillStyle = "#98abc0";
  ctx.textAlign = "center";
  const xStep = w < 420 ? 2500 : 1000;
  for (let yr = 0; yr <= 5000; yr += xStep) {
    const x = pad.l + (yr / 5000) * pw;
    ctx.fillText(String(yr), x, h - 6);
  }

  // Milestone vertical markers (10%, 25%, 50%)
  if (milestones) {
    const ms = [
      [milestones.t10Year, "10%"],
      [milestones.t25Year, "25%"],
      [milestones.t50Year, "50%"],
    ];
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "rgba(232, 185, 89, 0.35)";
    ctx.lineWidth = 1;
    for (const [yr] of ms) {
      if (yr >= 0) {
        const x = pad.l + (yr / 5000) * pw;
        ctx.beginPath();
        ctx.moveTo(x, pad.t);
        ctx.lineTo(x, pad.t + ph);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Divergence filled area + line
  ctx.beginPath();
  ctx.moveTo(xOf(0), yDiv(0));
  for (let k = 0; k < n; k++) ctx.lineTo(xOf(k), yDiv(terrDivergence[k]));
  ctx.lineTo(xOf(n - 1), yDiv(0));
  ctx.closePath();
  ctx.fillStyle = "rgba(232, 185, 89, 0.16)";
  ctx.fill();

  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const x = xOf(k), y = yDiv(terrDivergence[k]);
    if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = "#e8b959";
  ctx.lineWidth = 2.1;
  ctx.stroke();

  // Target area delta dashed curve
  if (targetAreaDelta) {
    ctx.save();
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const x = xOf(k), y = yDel(targetAreaDelta[k]);
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "#74d8a3";
    ctx.lineWidth = 1.9;
    ctx.stroke();
    ctx.restore();
  }

  // Playhead
  const ci = Math.max(0, Math.min(n - 1, currentIdx | 0));
  const px = xOf(ci);
  ctx.strokeStyle = "#fff8e7";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px, pad.t);
  ctx.lineTo(px, pad.t + ph);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(px, yDiv(terrDivergence[ci]), 3.5, 0, Math.PI * 2);
  ctx.fillStyle = "#e8b959";
  ctx.fill();
  ctx.strokeStyle = "#0b131d";
  ctx.lineWidth = 1.3;
  ctx.stroke();

  return geom;
}

export function counterfactualIndexAt(canvas, clientX, n) {
  const g = canvas.__cfDivGeom;
  const rect = canvas.getBoundingClientRect();
  if (!g || !rect.width || n < 2) return 0;
  const x = (clientX - rect.left) * (g.w / rect.width);
  const t = Math.max(0, Math.min(1, (x - g.padL) / g.plotW));
  return Math.round(t * (n - 1));
}

export function drawCausalEnsembleChart(canvas, ensemble, opts = {}) {
  const { ctx, w, h } = prepCanvas(canvas);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0d1520";
  ctx.fillRect(0, 0, w, h);

  if (!ensemble || !ensemble.lineages) return;
  const rows = [];
  for (let L = 0; L < 4; L++) {
    const lr = ensemble.lineages[L];
    rows.push({
      label: opts.lineageNames ? opts.lineageNames[L] : "L" + L,
      stat: lr.meanAreaDelta,
      isTarget: L === ensemble.targetLineage,
      isChaos: false,
      color: LINEAGE_META[L]?.light || "#cbd5e1",
    });
  }
  if (ensemble.chaosControl) {
    rows.push({
      label: opts.chaosLabel || "Butterfly",
      stat: ensemble.chaosControl.targetMeanAreaDelta,
      isTarget: false,
      isChaos: true,
      color: "#a7b7ca",
    });
  }

  let maxAbs = 0.05;
  for (const r of rows) {
    const a = Math.max(Math.abs(r.stat.lo95), Math.abs(r.stat.hi95), Math.abs(r.stat.mean));
    if (a > maxAbs) maxAbs = a;
  }
  maxAbs = Math.min(0.6, Math.ceil(maxAbs * 25) / 25);

  ctx.font = w < 420 ? "10.5px Inter, sans-serif" : "11.5px Inter, sans-serif";
  let maxLabW = 0;
  for (const r of rows) maxLabW = Math.max(maxLabW, ctx.measureText(r.label).width);
  const padL = Math.min(Math.round(w * 0.44), Math.max(82, Math.ceil(maxLabW) + 14));
  const pad = { l: padL, r: 28, t: 22, b: 26 };
  const pw = Math.max(80, w - pad.l - pad.r);
  const ph = Math.max(80, h - pad.t - pad.b);

  const xOf = (v) => pad.l + ((v + maxAbs) / (2 * maxAbs)) * pw;
  const zeroX = xOf(0);

  // Title / axis caption
  ctx.font = "10.5px Inter, sans-serif";
  ctx.fillStyle = "#98abc0";
  ctx.textAlign = "left";
  if (opts.title) ctx.fillText(opts.title, pad.l, 14);

  // Vertical grid & zero line
  const ticks = [-maxAbs, -maxAbs * 0.5, 0, maxAbs * 0.5, maxAbs];
  ctx.font = "10px ui-monospace, monospace";
  ctx.textAlign = "center";
  for (let i = 0; i < ticks.length; i++) {
    const tv = ticks[i];
    const x = xOf(tv);
    ctx.strokeStyle = tv === 0 ? "rgba(255,248,231,0.42)" : "rgba(255,255,255,0.08)";
    ctx.lineWidth = tv === 0 ? 1.4 : 1;
    ctx.save();
    if (tv === 0) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + ph);
    ctx.stroke();
    ctx.restore();

    if (w >= 420 || i === 0 || i === 2 || i === 4) {
      ctx.fillStyle = tv === 0 ? "#e8dec8" : "#98abc0";
      const lbl = tv === 0 ? "0" : fmtSigned(tv * 100, 1) + (getNumberLang() === "de" ? " %" : "%");
      ctx.textAlign = i === 0 ? "left" : i === ticks.length - 1 ? "right" : "center";
      ctx.fillText(lbl, x, h - 7);
      ctx.textAlign = "center";
    }
  }

  const rowH = ph / rows.length;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const cy = pad.t + rowH * (i + 0.5);

    // Subtle separator before butterfly control
    if (r.isChaos) {
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.l - 6, pad.t + rowH * i);
      ctx.lineTo(pad.l + pw, pad.t + rowH * i);
      ctx.stroke();
    }

    // Highlight target row
    if (r.isTarget) {
      ctx.fillStyle = "rgba(217, 169, 78, 0.08)";
      ctx.fillRect(4, pad.t + rowH * i + 2, w - 8, rowH - 4);
    }

    // Label (truncate safely if needed)
    ctx.font = (r.isTarget ? "600 " : "") + (w < 420 ? "10.5px" : "11.5px") + " Inter, sans-serif";
    ctx.fillStyle = r.isChaos ? "#b0c0d4" : (r.isTarget ? "#f8ecd2" : "#d5e0ec");
    ctx.textAlign = "right";
    let lbl = r.label;
    const avail = pad.l - 12;
    while (lbl.length > 4 && ctx.measureText(lbl).width > avail) lbl = lbl.slice(0, -2) + "…";
    ctx.fillText(lbl, pad.l - 8, cy + 4);

    // Bar from 0 to mean
    const xMean = xOf(Math.max(-maxAbs, Math.min(maxAbs, r.stat.mean)));
    const xLo = xOf(Math.max(-maxAbs, Math.min(maxAbs, r.stat.lo95)));
    const xHi = xOf(Math.max(-maxAbs, Math.min(maxAbs, r.stat.hi95)));
    const barCol = r.isChaos
      ? "rgba(152, 171, 192, 0.45)"
      : r.stat.significant
        ? (r.stat.mean >= 0 ? "rgba(62, 196, 130, 0.65)" : "rgba(226, 88, 88, 0.65)")
        : "rgba(130, 148, 170, 0.36)";
    const strokeCol = r.isChaos
      ? "#9fb2c8"
      : r.stat.significant
        ? (r.stat.mean >= 0 ? "#5ce09e" : "#f28b82")
        : "#98abc0";

    const bx = Math.min(zeroX, xMean);
    const bw = Math.max(1.5, Math.abs(xMean - zeroX));
    ctx.fillStyle = barCol;
    ctx.fillRect(bx, cy - 6, bw, 12);

    // 95% CI whisker
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(xLo, cy);
    ctx.lineTo(xHi, cy);
    ctx.moveTo(xLo, cy - 5);
    ctx.lineTo(xLo, cy + 5);
    ctx.moveTo(xHi, cy - 5);
    ctx.lineTo(xHi, cy + 5);
    ctx.stroke();

    // Mean dot
    ctx.beginPath();
    ctx.arc(xMean, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = strokeCol;
    ctx.fill();
    ctx.strokeStyle = "#0b131d";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}
