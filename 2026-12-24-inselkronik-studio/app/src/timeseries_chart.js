// timeseries_chart.js — DPR-bewusste Canvas-Zeitreihen-Charts ohne externe Bibliotheken (de-CH / EN, 0 Eszett)

const registry = new WeakMap();

function niceTicks(min, max, count = 3) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (max - min < 1e-12) {
    const pad = Math.max(Math.abs(max) * 0.05, 0.5);
    min -= pad; max += pad;
  }
  const span = max - min;
  const raw = span / Math.max(1, count);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const start = Math.ceil(min / step) * step;
  const out = [];
  for (let v = start; v <= max + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out.length ? out : [min, max];
}

/**
 * Zeichnet einen Linien-Chart.
 * opts: { series: [{ label, color, values: number[], dash? }], ticks: number[], emptyText, formatY, formatX, hoverIndex }
 * Liefert Statistik für Tests: { points, drawn, width, height, dpr }
 */
export function drawTimeSeries(canvas, opts) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const cssW = Math.max(120, Math.round(canvas.clientWidth || canvas.parentElement?.clientWidth || 260));
  const cssH = Math.max(60, Math.round(canvas.clientHeight || 110));
  const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.fillStyle = "#0b1320";
  ctx.fillRect(0, 0, cssW, cssH);

  const series = (opts.series || []).filter((s) => Array.isArray(s.values));
  const n = Math.max(0, ...series.map((s) => s.values.length));
  const ticksX = opts.ticks || [];
  const fmtY = opts.formatY || ((v) => String(Math.round(v)));
  const fmtX = opts.formatX || ((v) => String(v));
  registry.set(canvas, { n, ticksX, cssW, cssH });
  canvas.dataset.points = String(n);

  ctx.font = "10px system-ui, -apple-system, Segoe UI, sans-serif";
  if (n < 2) {
    ctx.fillStyle = "#9fb0c8";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const lines = String(opts.emptyText || "—").split("\n");
    lines.forEach((ln, i) => ctx.fillText(ln, cssW / 2, cssH / 2 + (i - (lines.length - 1) / 2) * 14));
    canvas.dataset.drawn = "empty";
    return { points: n, drawn: false, width: cssW, height: cssH, dpr };
  }

  let min = Infinity, max = -Infinity;
  for (const s of series) for (const v of s.values) { if (Number.isFinite(v)) { if (v < min) min = v; if (v > max) max = v; } }
  if (!Number.isFinite(min)) { min = 0; max = 1; }
  const padY = (max - min) * 0.08 || Math.max(Math.abs(max) * 0.05, 0.5);
  let yMin = min - padY, yMax = max + padY;
  if (min >= 0 && yMin < 0) yMin = 0;

  const yTicks = niceTicks(yMin, yMax, 3);
  let labelW = 0;
  for (const t of yTicks) labelW = Math.max(labelW, ctx.measureText(fmtY(t)).width);
  const left = Math.ceil(labelW) + 10;
  const right = 8;
  const top = 8;
  const bottom = 18;
  const plotW = Math.max(10, cssW - left - right);
  const plotH = Math.max(10, cssH - top - bottom);
  const xAt = (i) => left + (n <= 1 ? 0 : (i / (n - 1)) * plotW);
  const yAt = (v) => top + plotH - ((v - yMin) / Math.max(1e-12, yMax - yMin)) * plotH;

  // Gitter + Y-Beschriftung
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 1;
  for (const t of yTicks) {
    const y = Math.round(yAt(t)) + 0.5;
    if (y < top - 1 || y > top + plotH + 1) continue;
    ctx.strokeStyle = "rgba(150,170,200,0.16)";
    ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(left + plotW, y); ctx.stroke();
    ctx.fillStyle = "#a9b8cf";
    ctx.fillText(fmtY(t), left - 5, y);
  }
  // Achsen
  ctx.strokeStyle = "rgba(170,190,220,0.45)";
  ctx.beginPath();
  ctx.moveTo(left + 0.5, top); ctx.lineTo(left + 0.5, top + plotH + 0.5); ctx.lineTo(left + plotW, top + plotH + 0.5);
  ctx.stroke();

  // X-Beschriftung (Start, Mitte, Ende)
  ctx.fillStyle = "#a9b8cf";
  ctx.textBaseline = "top";
  const xIdx = n > 3 ? [0, Math.floor((n - 1) / 2), n - 1] : [0, n - 1];
  xIdx.forEach((i, k) => {
    const t = ticksX[i] ?? i;
    ctx.textAlign = k === 0 ? "left" : k === xIdx.length - 1 ? "right" : "center";
    ctx.fillText(fmtX(t), xAt(i), top + plotH + 4);
  });

  // Serien
  for (const s of series) {
    const vals = s.values;
    ctx.save();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width || 1.8;
    ctx.lineJoin = "round";
    if (s.dash) ctx.setLineDash(s.dash);
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (!Number.isFinite(v)) { started = false; continue; }
      if (!started) { ctx.moveTo(xAt(i), yAt(v)); started = true; }
      else ctx.lineTo(xAt(i), yAt(v));
    }
    ctx.stroke();
    ctx.restore();
    // Endpunkt-Marker
    const lv = vals[vals.length - 1];
    if (Number.isFinite(lv)) {
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(xAt(vals.length - 1), yAt(lv), 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Hover-Index
  const hi = Number.isInteger(opts.hoverIndex) && opts.hoverIndex >= 0 && opts.hoverIndex < n ? opts.hoverIndex : -1;
  if (hi >= 0) {
    const x = Math.round(xAt(hi)) + 0.5;
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + plotH); ctx.stroke();
    ctx.setLineDash([]);
    const tip = [(opts.xLabel || "t") + " " + fmtX(ticksX[hi] ?? hi)];
    for (const s of series) {
      const v = s.values[hi];
      ctx.fillStyle = s.color;
      if (Number.isFinite(v)) { ctx.beginPath(); ctx.arc(xAt(hi), yAt(v), 3.2, 0, Math.PI * 2); ctx.fill(); }
      tip.push((s.short || s.label) + ": " + (Number.isFinite(v) ? fmtY(v) : "—"));
    }
    ctx.font = "10px system-ui, -apple-system, Segoe UI, sans-serif";
    const tw = Math.max(...tip.map((l) => ctx.measureText(l).width)) + 12;
    const th = tip.length * 12 + 8;
    let tx = x + 8;
    if (tx + tw > cssW - 2) tx = x - 8 - tw;
    ctx.fillStyle = "rgba(8,14,24,0.92)";
    ctx.strokeStyle = "rgba(200,215,240,0.35)";
    ctx.fillRect(tx, top + 2, tw, th);
    ctx.strokeRect(tx + 0.5, top + 2.5, tw - 1, th - 1);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    tip.forEach((l, i) => { ctx.fillStyle = i === 0 ? "#dbe6f5" : (series[i - 1]?.color || "#fff"); ctx.fillText(l, tx + 6, top + 6 + i * 12); });
  }
  canvas.dataset.drawn = "lines";
  return { points: n, drawn: true, width: cssW, height: cssH, dpr };
}

/** Liefert den Datenindex unter einer Mausposition (CSS-Pixel relativ zum Canvas). */
export function indexAtPointer(canvas, offsetX) {
  const reg = registry.get(canvas);
  if (!reg || reg.n < 2) return -1;
  const frac = Math.min(1, Math.max(0, offsetX / Math.max(1, reg.cssW)));
  return Math.round(frac * (reg.n - 1));
}

/** Zählt Pixel, die von der Hintergrundfarbe abweichen (Renderprüfung). */
export function countInkPixels(canvas) {
  const ctx = canvas.getContext("2d");
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let ink = 0, bright = 0;
  for (let i = 0; i < d.length; i += 4) {
    const diff = Math.abs(d[i] - 11) + Math.abs(d[i + 1] - 19) + Math.abs(d[i + 2] - 32);
    if (diff > 40) ink++;
    if (d[i] + d[i + 1] + d[i + 2] > 420) bright++;
  }
  return { ink, bright, total: d.length / 4 };
}
