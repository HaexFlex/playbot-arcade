// Nahaufnahme renderer — Canvas 2D. Plants = dots (size/brightness by energy, 5 batched buckets),
// prey = cream circles (fleeing prey: orange + '!'; dead prey fade out grey over PREYP.fade ticks; carcass meat = dark red),
// predators = triangles coloured by state (N2c1): search red, stalk orange, sprint yellow + ring, eat purple, rest dim + 'zZ';
// catch = expanding white flash ring for 40 ticks.
// N7: full-viewport canvas (390x844 mobile & 1280x800 desktop), DPR cap 2, opaque context, viewport culling + single-pass plant bucketing.
import { WORLD, PREY, PLANT, PREYP, PREDP, SEARCH, STALK, SPRINT, EAT, REST, light, predSight } from './sim.js';
// N3c1: cover thickets = soft dark-green blobs under the plants; night = blue dimming by (1 - light); view.ring = agent id -> sight ring.
const PRED_COL = ['#e0503a', '#f08a30', '#ffd23a', '#b060d0', '#7a5550'];

const PLANT_COLORS = ['#3a4a2e', '#46632f', '#548035', '#5f9a3b', '#72b844'];   // bare .. full
const INV_PLANT_CAP = 1 / PLANT.cap;

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const wb = document.getElementById('watchbadge');
    const topH = (wb && !wb.hidden) ? Math.ceil(wb.getBoundingClientRect().height) : 0;
    const cssW = Math.max(100, window.innerWidth);
    const cssH = Math.max(100, window.innerHeight - topH);
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    const pw = Math.floor(cssW * dpr), ph = Math.floor(cssH * dpr);
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
  }
  resize(); window.addEventListener('resize', resize);
  let bCap = 0, bIdx = null;
  const bLen = new Int32Array(5);

  // view: {zoom, cx, cy, yOff} in world metres; zoom 1 fits whole 1000x1000 valley into min(cw, ch), zoom > 1 fills full viewport.
  function draw(w, view = { zoom: 1, cx: WORLD / 2, cy: WORLD / 2 }) {
    const cw = canvas.width, ch = canvas.height, minDim = cw < ch ? cw : ch;
    const z = view.zoom > 1 ? view.zoom : 1;
    const k = minDim / WORLD * z;
    const visW = cw / k, visH = ch / k;
    const ox = visW >= WORLD ? (WORLD - visW) * 0.5 : Math.min(WORLD - visW * 0.5, Math.max(visW * 0.5, view.cx)) - visW * 0.5;
    const cy = view.cy - (view.yOff || 0);
    const oy = visH >= WORLD ? (WORLD - visH) * 0.5 : Math.min(WORLD - visH * 0.5, Math.max(visH * 0.5, cy)) - visH * 0.5;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const clipped = visW > WORLD + 0.5 || visH > WORLD + 0.5;
    if (clipped) {
      ctx.fillStyle = '#131c13';
      ctx.fillRect(0, 0, cw, ch);
      ctx.save();
      ctx.beginPath();
      ctx.rect(-ox * k, -oy * k, WORLD * k, WORLD * k);
      ctx.clip();
      ctx.fillStyle = '#20301f';
      ctx.fillRect(-ox * k, -oy * k, WORLD * k, WORLD * k);
    } else {
      ctx.fillStyle = '#20301f';
      ctx.fillRect(0, 0, cw, ch);
    }

    ctx.setTransform(1, 0, 0, 1, -ox * k, -oy * k);
    const pad = 16 / Math.max(1, z) + 8;
    const minX = ox - pad, maxX = ox + visW + pad, minY = oy - pad, maxY = oy + visH + pad;

    if (w.river) {   // N3c3 river: wide pale bank stroke + blue water band (round joins)
      const R = w.river; ctx.lineJoin = ctx.lineCap = 'round';
      const pts = R.pts, pn = pts.length;
      for (const [col, wd] of [['rgba(70,110,90,0.55)', 2 * R.hw + 8], ['#2a6aa8', 2 * R.hw], ['rgba(120,180,230,0.35)', R.hw * 0.6]]) {
        ctx.strokeStyle = col; ctx.lineWidth = wd * k; ctx.beginPath();
        for (let j = 0; j < pn; j++) {
          const px = pts[j][0] * k, py = pts[j][1] * k;
          if (j) ctx.lineTo(px, py); else ctx.moveTo(px, py);
        }
        ctx.stroke();
      }
      ctx.lineJoin = ctx.lineCap = 'butt';
    }
    if (w.coverPatches) {   // N3c1 cover: two soft layers per patch (viewport culled)
      const cps = w.coverPatches;
      for (const [a, f] of [[0.35, 1.08], [0.55, 0.92]]) {
        ctx.fillStyle = `rgba(14,40,18,${a})`; ctx.beginPath();
        for (let j = 0; j < cps.length; j++) {
          const c = cps[j], cr = c.r * f;
          if (c.x + cr < minX || c.x - cr > maxX || c.y + cr < minY || c.y - cr > maxY) continue;
          ctx.moveTo((c.x + cr) * k, c.y * k);
          ctx.arc(c.x * k, c.y * k, cr * k, 0, 6.2832);
        }
        ctx.fill();
      }
    }

    // Single-pass viewport-culled plant bucketing
    const nP = w.nPlants, pxArr = w.px, pyArr = w.py, peArr = w.pe;
    if (!bIdx || bCap < nP) {
      bCap = nP;
      bIdx = [new Int32Array(nP), new Int32Array(nP), new Int32Array(nP), new Int32Array(nP), new Int32Array(nP)];
    }
    bLen[0] = bLen[1] = bLen[2] = bLen[3] = bLen[4] = 0;
    for (let i = 0; i < nP; i++) {
      const px = pxArr[i]; if (px < minX || px > maxX) continue;
      const py = pyArr[i]; if (py < minY || py > maxY) continue;
      const f = peArr[i] * INV_PLANT_CAP;
      const b = f <= 0.02 ? 0 : f < 0.25 ? 1 : f < 0.5 ? 2 : f < 0.8 ? 3 : 4;
      bIdx[b][bLen[b]++] = i;
    }
    for (let b = 0; b < 5; b++) {
      const len = bLen[b];
      if (!len) continue;
      const r = Math.max(1, k * (0.8 + 0.5 * b)), hr = r * 0.5;
      const list = bIdx[b];
      ctx.fillStyle = PLANT_COLORS[b]; ctx.beginPath();
      for (let j = 0; j < len; j++) {
        const i = list[j];
        ctx.rect(pxArr[i] * k - hr, pyArr[i] * k - hr, r, r);
      }
      ctx.fill();
    }

    const rp = Math.max(2, k * 3.5), rq = Math.max(3, k * 6);
    const n = w.n, kind = w.kind, alive = w.alive, wx = w.x, wy = w.y, vx = w.vx, vy = w.vy, st = w.st, fleeArr = w.flee;
    // dead prey: grey, fading (culled)
    ctx.fillStyle = '#8a8a80';
    for (let i = 0; i < n; i++) if (kind[i] === PREY && !alive[i]) {
      const x = wx[i]; if (x < minX || x > maxX) continue;
      const y = wy[i]; if (y < minY || y > maxY) continue;
      const a = 1 - (w.tick - w.deathTick[i]) / PREYP.fade; if (a <= 0) continue;
      ctx.globalAlpha = a * 0.8; ctx.beginPath(); ctx.arc(x * k, y * k, rp, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // carcass meat (killed prey, leftovers decay; culled)
    ctx.fillStyle = '#8a1e1e';
    for (let i = 0; i < n; i++) if (kind[i] === PREY && !alive[i] && w.carc[i] > 0) {
      const x = wx[i]; if (x < minX || x > maxX) continue;
      const y = wy[i]; if (y < minY || y > maxY) continue;
      ctx.globalAlpha = 0.35 + 0.65 * Math.min(1, w.carc[i] / PREDP.carcass); ctx.beginPath(); ctx.arc(x * k, y * k, rp * 1.1, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // N5c2 trails (UI-side ring buffers passed in view.trails: [{ pts: [[x,y],...], col, alpha, w }])
    if (view.trails && view.trails.length) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const BANDS = 4, lwScale = Math.min(2.2, Math.sqrt(z));
      for (let ti = 0; ti < view.trails.length; ti++) {
        const tr = view.trails[ti], pts = tr.pts, m = pts.length;
        if (m < 2) continue;
        ctx.strokeStyle = tr.col;
        ctx.lineWidth = Math.max(1, (tr.w || 1.4) * lwScale);
        const baseA = tr.alpha || 0.45;
        for (let b = 0; b < BANDS; b++) {
          const i0 = (b * (m - 1) / BANDS) | 0, i1 = ((b + 1) * (m - 1) / BANDS) | 0;
          if (i1 <= i0) continue;
          ctx.globalAlpha = baseA * Math.pow((b + 1) / BANDS, 1.4);
          ctx.beginPath();
          let started = false, lx = 0, ly = 0;
          for (let j = i0; j <= i1; j++) {
            const p = pts[j], px = p[0], py = p[1];
            if (!started || (px - lx) * (px - lx) + (py - ly) * (py - ly) > 10000) {
              ctx.moveTo(px * k, py * k); started = true;
            } else ctx.lineTo(px * k, py * k);
            lx = px; ly = py;
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    }
    // living prey (culled)
    for (let flee = 0; flee <= 1; flee++) {
      ctx.fillStyle = flee ? '#ff9a4a' : '#e8e2b0'; ctx.beginPath();
      for (let i = 0; i < n; i++) if (kind[i] === PREY && alive[i] && (fleeArr[i] > 0 ? 1 : 0) === flee) {
        const x = wx[i]; if (x < minX || x > maxX) continue;
        const y = wy[i]; if (y < minY || y > maxY) continue;
        const X = x * k, Y = y * k; ctx.moveTo(X + rp, Y); ctx.arc(X, Y, rp, 0, 6.2832);
      }
      ctx.fill();
    }
    const fs = Math.min(22, Math.max(9, Math.round(k * 10)));
    ctx.font = `bold ${fs}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#ffb070';
    for (let i = 0; i < n; i++) if (kind[i] === PREY && alive[i] && fleeArr[i] > 0) {
      const x = wx[i]; if (x < minX || x > maxX) continue;
      const y = wy[i]; if (y < minY || y > maxY) continue;
      ctx.fillText('!', x * k, y * k - rp);
    }
    for (let s = 0; s < 5; s++) {
      ctx.fillStyle = PRED_COL[s]; ctx.beginPath();
      for (let i = 0; i < n; i++) if (kind[i] !== PREY && alive[i] && st[i] === s) {
        const x = wx[i]; if (x < minX || x > maxX) continue;
        const y = wy[i]; if (y < minY || y > maxY) continue;
        const X = x * k, Y = y * k, ux = vx[i], uy = vy[i];
        ctx.moveTo(X + ux * rq, Y + uy * rq);
        ctx.lineTo(X - ux * rq * 0.6 - uy * rq * 0.6, Y - uy * rq * 0.6 + ux * rq * 0.6);
        ctx.lineTo(X - ux * rq * 0.6 + uy * rq * 0.6, Y - uy * rq * 0.6 - ux * rq * 0.6);
        ctx.closePath();
      }
      ctx.fill();
    }
    // sprint ring (radius shrinks with stamina) + resting 'zZ'
    ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = Math.max(1, k * 1.2); ctx.beginPath();
    for (let i = 0; i < n; i++) if (kind[i] !== PREY && alive[i] && st[i] === SPRINT) {
      const x = wx[i]; if (x < minX || x > maxX) continue;
      const y = wy[i]; if (y < minY || y > maxY) continue;
      const X = x * k, Y = y * k, r = rq * (1.4 + w.stamina[i]); ctx.moveTo(X + r, Y); ctx.arc(X, Y, r, 0, 6.2832);
    }
    ctx.stroke();
    ctx.fillStyle = '#c8d8ff'; ctx.textAlign = 'left';
    for (let i = 0; i < n; i++) if (kind[i] !== PREY && alive[i] && st[i] === REST) {
      const x = wx[i]; if (x < minX || x > maxX) continue;
      const y = wy[i]; if (y < minY || y > maxY) continue;
      ctx.fillText('zZ', x * k + rq * 0.6, y * k - rq * 0.4);
    }
    // catch flash
    ctx.strokeStyle = '#ffffff';
    for (const e of w.events) if (e.type === 'catch' && w.tick - e.t < 40) {
      const f = (w.tick - e.t) / 40; ctx.globalAlpha = 1 - f; ctx.lineWidth = Math.max(1.5, k * 2);
      ctx.beginPath(); ctx.arc(e.x * k, e.y * k, rq * (1 + 4 * f), 0, 6.2832); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // N3c1 night dimming (world-space rect over the visible area) + sight ring of the followed animal
    const L = w.nightOn === false ? 1 : light(w);
    if (L < 1) { ctx.fillStyle = `rgba(8,12,40,${(0.5 * (1 - L)).toFixed(3)})`; ctx.fillRect(ox * k, oy * k, cw, ch); }
    const ri = view.ring ?? -1;
    if (ri >= 0 && ri < n && alive[ri] && kind[ri] !== PREY) {
      ctx.strokeStyle = 'rgba(200,220,255,0.7)'; ctx.setLineDash([6, 5]); ctx.lineWidth = Math.max(1, k * 0.8);
      ctx.beginPath(); ctx.arc(wx[ri] * k, wy[ri] * k, predSight(w) * k, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
    }
    if (ri >= 0 && ri < n && alive[ri] && w.thirstOn) {   // N3c3 thirst bar above the followed animal (blue = thirst)
      const bw = Math.max(24, rq * 4), bh = Math.max(3, rq * 0.5), X = wx[ri] * k - bw * 0.5, Y = wy[ri] * k - rq * 2.2;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(X - 1, Y - 1, bw + 2, bh + 2);
      ctx.fillStyle = w.thirst[ri] >= 0.7 ? '#ff6a4a' : '#5ab0ff'; ctx.fillRect(X, Y, bw * Math.min(1, w.thirst[ri]), bh);
    }
    const si = view.sel ?? -1;   // N5c1 selection ring (white; cyan + brackets while the follow-cam is on)
    if (si >= 0 && si < n && alive[si]) {
      const X = wx[si] * k, Y = wy[si] * k, r = Math.max(kind[si] === PREY ? rp : rq, 4) * 2.2 + 4, fw = view.followSel;
      ctx.strokeStyle = fw ? '#5ff0ff' : '#ffffff'; ctx.lineWidth = fw ? 2.5 : 1.8;
      ctx.beginPath(); ctx.arc(X, Y, r, 0, 6.2832); ctx.stroke();
      if (fw) {
        const b = r * 0.55, o = r * 1.35; ctx.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(X + sx * o, Y + sy * (o - b)); ctx.lineTo(X + sx * o, Y + sy * o); ctx.lineTo(X + sx * (o - b), Y + sy * o); }
        ctx.stroke();
      }
    }
    if (clipped) ctx.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  draw.resize = resize;
  return draw;
}
