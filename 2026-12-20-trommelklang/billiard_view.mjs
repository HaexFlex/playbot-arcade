import {
BILLIARD_I18N,
isInsidePolygon,
findDefaultRayOrigin,
traceBilliardRay,
findPeriodicOrbits,
comparePairWaveTraces,
} from "./billiard_lab.mjs";
const $ = (id) => document.getElementById(id);
const RAY = ["#c2410c", "#1d4ed8"];
const ORB = ["#15803d", "#7e22ce"];
const DEF_ANGLE = 35;
const ORBIT_OPTS = { maxLength: 10, maxOrbits: 40, angleSteps: 180, maxBounces: 12 };
const X = {
"de-CH": {
bcLabel: "Wellenspur", reset: "Strahl zurücksetzen", drumA: "Trommel A", drumB: "Trommel B",
origin: "Start", bounces: "Reflexionen", corner: "Ecke", closed: "schliesst sich nach",
length: "Länge L", legendRay: "Strahl", legendOrbit: "periodische Bahn",
peaks: "Spitzen", orbits: "Bahnen", peak: "Spitze", orbit: "Bahn", none: "keine",
noMatch: "keine periodische Bahn bis 12 Reflexionen nahe dieser Länge (höhere Reflexionszahl oder diffraktive Ecken-Spitze)",
diffBounce: "gleiche Länge, verschiedene Reflexionszahlen",
pairNote: "Aktives Zwillingspaar",
explain: "Nach Duistermaat–Guillemin (und Poisson) häufen sich die Eigenwerte so, dass |F(L)| genau bei den Längen geschlossener Billardbahnen Spitzen zeigt; isospektrale Zwillinge haben darum dasselbe Längenspektrum, auch wenn ihre Bahnen verschieden oft reflektieren.",
},
en: {
bcLabel: "Wave trace", reset: "Reset ray", drumA: "Drum A", drumB: "Drum B",
origin: "Start", bounces: "bounces", corner: "corner", closed: "closes after",
length: "Length L", legendRay: "ray", legendOrbit: "periodic orbit",
peaks: "peaks", orbits: "orbits", peak: "peak", orbit: "orbit", none: "none",
noMatch: "no periodic orbit up to 12 bounces near this length (higher bounce count or diffractive corner peak)",
diffBounce: "same length, different bounce counts",
pairNote: "Active twin pair",
explain: "By Duistermaat–Guillemin (and Poisson), the eigenvalues cluster so that |F(L)| peaks exactly at the lengths of closed billiard orbits; isospectral twins therefore share the same length spectrum even when their orbits bounce a different number of times.",
},
};
let deps = null;
const st = {
pairId: null, geo: null, neu: null, bc: "dirichlet", built: false,
angle: DEF_ANGLE, bounces: 10, origin: [null, null], ray: [null, null],
orbits: [[], []], cmp: null, items: [], sel: -1, maps: [null, null], chart: null,
};
const lang = () => (deps.getLang() === "en" ? "en" : "de-CH");
const T = (k) => BILLIARD_I18N[lang()][k];
const X_ = (k) => X[lang()][k];
const num = (v, d) => {
if (!Number.isFinite(v)) return "—";
const s = v.toFixed(d);
return lang() === "de-CH" ? s.replace(".", ",") : s;
};
const sci = (v) => {
if (!Number.isFinite(v)) return "—";
if (v === 0) return "0";
const s = v.toExponential(1).replace("e-", "e−");
return lang() === "de-CH" ? s.replace(".", ",") : s;
};
function fitCanvas(c, cssH) {
const dpr = Math.min(window.devicePixelRatio || 1, 2);
const w = Math.max(120, Math.round(c.getBoundingClientRect().width || 300));
const h = cssH || w;
if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
c.width = Math.round(w * dpr);
c.height = Math.round(h * dpr);
}
const ctx = c.getContext("2d");
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
ctx.clearRect(0, 0, w, h);
return { ctx, w, h };
}
function bboxOf(polys) {
const b = [Infinity, -Infinity, Infinity, -Infinity];
for (const p of polys) for (const [x, y] of p) {
b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x);
b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y);
}
return b;
}
function makeTf(b, w, h, pad) {
const dx = Math.max(b[1] - b[0], 1e-6), dy = Math.max(b[3] - b[2], 1e-6);
const s = Math.min((w - 2 * pad) / dx, (h - 2 * pad) / dy);
const ox = (w - dx * s) / 2 - b[0] * s;
const oy = (h + dy * s) / 2 + b[2] * s;
return { s, toS: (x, y) => [ox + x * s, oy - y * s], toW: (sx, sy) => [(sx - ox) / s, (oy - sy) / s] };
}
function polyPath(ctx, poly, tf) {
ctx.beginPath();
poly.forEach(([x, y], i) => { const [sx, sy] = tf.toS(x, y); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); });
ctx.closePath();
}
function drawSegments(ctx, segs, tf, upTo) {
ctx.beginPath();
segs.forEach((sg, i) => {
if (upTo !== undefined && i > upTo) return;
const [x0, y0] = tf.toS(sg.from[0], sg.from[1]);
const [x1, y1] = tf.toS(sg.to[0], sg.to[1]);
ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
});
ctx.stroke();
}
function selectedOrbits(di) {
const it = st.items[st.sel];
if (!it) return [];
return st.orbits[di].filter((o) => Math.abs(o.length - it.L) <= it.tol);
}
function drawDrum(di) {
const c = $(di ? "bil-canvas-b" : "bil-canvas-a");
const poly = st.geo.drums[di].polygon;
const { ctx, w, h } = fitCanvas(c);
const tf = makeTf(bboxOf(st.geo.drums.map((d) => d.polygon)), w, h, 14);
st.maps[di] = tf;
polyPath(ctx, poly, tf);
ctx.fillStyle = "#f6f1e4"; ctx.fill();
ctx.lineWidth = 2; ctx.strokeStyle = "#18202c"; ctx.stroke();
const orbs = selectedOrbits(di);
if (orbs.length) {
ctx.save();
ctx.lineWidth = 7; ctx.strokeStyle = ORB[di] + "55"; ctx.lineJoin = "round";
for (const o of orbs) drawSegments(ctx, o.segments, tf);
ctx.lineWidth = 3; ctx.strokeStyle = ORB[di];
for (const o of orbs) drawSegments(ctx, o.segments, tf);
ctx.restore();
}
const r = st.ray[di];
if (r && r.valid) {
ctx.save();
ctx.lineWidth = 2; ctx.strokeStyle = RAY[di]; ctx.lineJoin = "round";
drawSegments(ctx, r.segments, tf);
ctx.fillStyle = "#fff"; ctx.strokeStyle = RAY[di]; ctx.lineWidth = 1.5;
for (let i = 0; i < r.segments.length - (r.hitCorner ? 0 : 1); i++) {
const [sx, sy] = tf.toS(r.segments[i].to[0], r.segments[i].to[1]);
ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}
if (r.hitCorner && r.segments.length) {
const last = r.segments[r.segments.length - 1].to;
const [sx, sy] = tf.toS(last[0], last[1]);
ctx.fillStyle = "#b91c1c";
ctx.beginPath(); ctx.moveTo(sx, sy - 7); ctx.lineTo(sx + 7, sy); ctx.lineTo(sx, sy + 7); ctx.lineTo(sx - 7, sy); ctx.closePath(); ctx.fill();
}
ctx.restore();
}
const o = st.origin[di];
if (o) {
const [sx, sy] = tf.toS(o[0], o[1]);
ctx.save();
ctx.strokeStyle = "#18202c"; ctx.lineWidth = 1.5;
ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2); ctx.stroke();
ctx.beginPath(); ctx.moveTo(sx - 12, sy); ctx.lineTo(sx + 12, sy); ctx.moveTo(sx, sy - 12); ctx.lineTo(sx, sy + 12); ctx.stroke();
ctx.fillStyle = RAY[di];
ctx.beginPath(); ctx.arc(sx, sy, 4.5, 0, Math.PI * 2); ctx.fill();
ctx.restore();
}
}
function traceRays() {
const a = (st.angle * Math.PI) / 180;
for (const di of [0, 1]) {
st.ray[di] = st.origin[di]
? traceBilliardRay(st.geo.drums[di].polygon, st.origin[di], a, { maxBounces: st.bounces })
: null;
}
}
function rayStats(di) {
const r = st.ray[di];
if (!r || !r.valid) return "—";
let s = `${X_("length")} = ${num(r.totalLength, 2)} · ${r.bounces} ${X_("bounces")}`;
if (r.hitCorner) s += ` · ${X_("corner")} ⚠`;
if (r.nearClosed) s += ` · ${X_("closed")} ${r.nearClosed.bounces} (${num(r.nearClosed.length, 2)})`;
return s;
}
function buildItems() {
const cmp = st.cmp;
const tol = Math.max(0.22, 1.1 * cmp.traceA.resolution);
const items = cmp.peaksA.map((p) => ({ kind: "peak", L: p.L, abs: p.absValue, tol }));
const all = [...st.orbits[0].map((o) => ({ ...o, d: 0 })), ...st.orbits[1].map((o) => ({ ...o, d: 1 }))]
.sort((a, b) => a.length - b.length);
const groups = [];
for (const o of all) {
const g = groups[groups.length - 1];
if (g && Math.abs(o.length - g.L) < 0.06) g.os.push(o);
else groups.push({ L: o.length, os: [o] });
}
for (const g of groups) {
if (!items.some((it) => Math.abs(it.L - g.L) <= tol)) items.push({ kind: "orbit", L: g.L, tol: 0.08 });
}
items.sort((a, b) => a.L - b.L);
st.items = items;
}
function bounceSets() {
return [0, 1].map((di) => [...new Set(selectedOrbits(di).map((o) => o.bounces))].sort((a, b) => a - b));
}
function drawChart() {
const c = $("bil-trace-canvas");
const W = Math.round(c.getBoundingClientRect().width || 600);
const { ctx, w, h } = fitCanvas(c, W < 520 ? 210 : 260);
const cmp = st.cmp;
const pad = { l: 42, r: 22, t: 22, b: 28 };
const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
const Ls = cmp.traceA.L;
const L0 = Ls[0], L1 = Ls[Ls.length - 1];
let ymax = 0;
for (const t of [cmp.traceA, cmp.traceB]) for (const v of t.Wmag) ymax = Math.max(ymax, v);
ymax = ymax * 1.12 || 1;
const X_ = (L) => pad.l + ((L - L0) / (L1 - L0)) * pw;
const Y_ = (v) => pad.t + ph - (v / ymax) * ph;
st.chart = { X: X_, L0, L1 };
ctx.font = "11px system-ui, sans-serif";
ctx.strokeStyle = "#e3dccb"; ctx.fillStyle = "#5a6475"; ctx.lineWidth = 1;
const stepL = L1 - L0 > 7 ? 1 : 0.5;
for (let L = Math.ceil(L0); L <= L1 + 1e-9; L += stepL) {
const x = X_(L);
ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke();
ctx.textAlign = "center"; ctx.fillText(num(L, stepL < 1 ? 1 : 0), x, h - 10);
}
for (const f of [0, 0.5, 1]) {
const y = Y_(ymax * f / 1.12 * 1);
ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
ctx.textAlign = "right"; ctx.fillText(num((ymax * f) / 1.12, 2), pad.l - 4, y + 4);
}
ctx.fillText("|F|", pad.l - 4, pad.t - 8);
ctx.textAlign = "left"; ctx.fillText("L", pad.l + pw + 7, h - 10);
st.items.forEach((it, i) => {
const x = X_(it.L);
const sel = i === st.sel;
ctx.save();
ctx.strokeStyle = sel ? "#b57b28" : it.kind === "peak" ? "#9a8f78" : ORB[0];
ctx.lineWidth = sel ? 2.5 : 1;
ctx.setLineDash(it.kind === "peak" ? [] : [3, 3]);
ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke();
ctx.setLineDash([]);
ctx.fillStyle = ctx.strokeStyle;
ctx.beginPath();
if (it.kind === "peak") { ctx.moveTo(x - 5, pad.t - 9); ctx.lineTo(x + 5, pad.t - 9); ctx.lineTo(x, pad.t - 2); }
else { ctx.moveTo(x, pad.t - 10); ctx.lineTo(x + 4, pad.t - 6); ctx.lineTo(x, pad.t - 2); ctx.lineTo(x - 4, pad.t - 6); }
ctx.closePath(); ctx.fill();
ctx.restore();
});
const curve = (t, color, lw, dash) => {
ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.setLineDash(dash);
ctx.beginPath();
t.L.forEach((L, i) => { const x = X_(L), y = Y_(t.Wmag[i]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
ctx.stroke(); ctx.restore();
};
curve(cmp.traceA, RAY[0], 3.2, []);
curve(cmp.traceB, RAY[1], 1.6, [5, 4]);
}
function renderTexts() {
$("tab-billiard").textContent = T("tab");
if (!st.built) return;
$("bil-title").textContent = T("title");
$("bil-sub").textContent = T("subtitle");
$("bil-bc-label").textContent = X_("bcLabel");
$("bil-bc-d").textContent = "Dirichlet";
$("bil-bc-n").textContent = "Neumann";
$("bil-angle-label").textContent = T("angleLabel");
$("bil-bounces-label").textContent = T("bouncesLabel");
$("bil-reset").textContent = X_("reset");
$("bil-hint").textContent = T("clickHint");
$("bil-name-a").textContent = X_("drumA");
$("bil-name-b").textContent = X_("drumB");
$("bil-trace-title").textContent = "|F(L)| — " + T("waveTraceTitle").replace(/^.*?W\(L\) — /, "");
$("bil-trace-hint").textContent = T("waveTraceHint").replaceAll("W(L)", "|F(L)|");
$("bil-trace-legend").innerHTML = `<span><i style="background:${RAY[0]}"></i>|F_A(L)|</span><span><i class="dashed"></i>|F_B(L)|</span>`;
$("bil-explain").textContent = X_("explain");
$("bil-legend").innerHTML = `<span><i style="background:${RAY[0]}"></i><i style="background:${RAY[1]}"></i>${X_("legendRay")} A/B</span>` +
`<span><i style="background:${ORB[0]}"></i><i style="background:${ORB[1]}"></i>${X_("legendOrbit")} A/B</span>` +
`<span>◎ ${X_("origin")}</span>`;
}
function renderReadouts() {
$("bil-angle-out").textContent = st.angle + "°";
$("bil-bounces-out").textContent = String(st.bounces);
$("bil-angle").value = String(st.angle);
$("bil-bounces").value = String(st.bounces);
$("bil-stats-a").textContent = rayStats(0);
$("bil-stats-b").textContent = rayStats(1);
for (const [id, v] of [["bil-bc-d", "dirichlet"], ["bil-bc-n", "neumann"]]) {
$(id).classList.toggle("active", st.bc === v);
$(id).setAttribute("aria-checked", String(st.bc === v));
}
$("bil-bc-note").textContent = st.bc === "neumann" ? T("neumannNote") : T("dirichletNote");
}
function renderSel() {
const it = st.items[st.sel];
const list = $("bil-list");
list.innerHTML = st.items.map((x, i) =>
`<button type="button" class="chip-btn bil-chip${i === st.sel ? " active" : ""}${x.kind === "orbit" ? " bil-orb" : ""}" data-bil-item="${i}" aria-pressed="${i === st.sel}">${x.kind === "peak" ? "▼" : "◇"} L ${num(x.L, 2)}</button>`).join("");
const out = $("bil-sel");
if (!it) { out.textContent = ""; return; }
const [bA, bB] = bounceSets();
const part = (name, bs) => `${name}: ${bs.length ? bs.join("/") + " " + X_("bounces") : X_("none")}`;
let s = `${it.kind === "peak" ? X_("peak") : X_("orbit")} ${X_("length")} = ${num(it.L, 2)} · ${part("A", bA)} · ${part("B", bB)}`;
const diff = bA.length && bB.length && bA.join() !== bB.join();
if (!bA.length && !bB.length) s += ` · ${X_("noMatch")}`;
else if (!(bA.length && bB.length)) s += ` · ${lang() === "en" ? "orbit found in only one drum" : "Bahn nur in einer Trommel gefunden"}`;
out.textContent = s;
out.classList.toggle("bil-diff", !!diff);
const badge = $("bil-diff-badge");
badge.hidden = !diff;
badge.textContent = X_("diffBounce");
}
function renderMetrics() {
const cmp = st.cmp;
const cells = [
[T("maxDiffLabel").replace("W_A - W_B", "F_A − F_B"), sci(cmp.maxAbsDiff)],
[T("corrLabel"), num(cmp.correlation, 6)],
[X_("peaks") + " A / B", cmp.peaksA.length + " / " + cmp.peaksB.length],
[X_("orbits") + " A / B", st.orbits[0].length + " / " + st.orbits[1].length],
[T("resLabel"), num(cmp.traceA.resolution, 2)],
];
$("bil-metrics").innerHTML = cells.map(([l, v]) => `<div class="bil-kpi"><span>${l}</span><strong>${v}</strong></div>`).join("");
$("bil-identical").textContent = T("identicalBadge");
$("bil-identical").hidden = !(cmp.correlation > 0.999);
}
function computeTrace() {
const src = st.bc === "neumann" && st.neu ? st.neu : st.geo;
const drums = [0, 1].map((i) => ({
eigenvalues: src.drums[i].eigenvalues, area: st.geo.drums[i].area, perimeter: st.geo.drums[i].perimeter,
}));
st.cmp = comparePairWaveTraces(drums[0], drums[1], { bc: st.bc, maxPeaks: 8 });
buildItems();
let best = -1, bestAny = -1;
st.items.forEach((it, i) => {
if (it.kind !== "peak") return;
if (bestAny < 0 || it.abs > st.items[bestAny].abs) bestAny = i;
const hit = [0, 1].some((di) => st.orbits[di].some((o) => Math.abs(o.length - it.L) <= it.tol));
if (hit && (best < 0 || it.abs > st.items[best].abs)) best = i;
});
if (best < 0) best = bestAny;
st.sel = best >= 0 ? best : st.items.length ? 0 : -1;
}
function renderAll() {
if (!st.geo) return;
renderTexts();
traceRays();
renderReadouts();
drawDrum(0); drawDrum(1);
drawChart();
renderSel();
renderMetrics();
$("bil-pair").textContent = X_("pairNote") + ": " + st.pairId.replace("_", " / ");
const sec = $("view-billiard");
sec.dataset.pair = st.pairId;
sec.dataset.bc = st.bc;
sec.dataset.sel = String(st.sel);
}
async function ensureData() {
const id = deps.getPairId();
if (!id) return false;
if (id !== st.pairId || !st.geo) {
st.geo = await deps.fetchDirichlet(id);
st.neu = null;
st.pairId = id;
st.orbits = st.geo.drums.map((d) => findPeriodicOrbits(d.polygon, ORBIT_OPTS));
st.origin = st.geo.drums.map((d) => findDefaultRayOrigin(d.polygon));
st.cmp = null;
}
if (st.bc === "neumann" && !st.neu) {
const n = await deps.fetchNeumann(id);
st.neu = n;
}
if (!st.cmp) computeTrace();
return true;
}
function renderObstruction() {
const obs = !!(deps.isObstruction && deps.isObstruction());
$("bil-obstruction").hidden = !obs;
$("bil-body").hidden = obs;
const sec = $("view-billiard");
sec.dataset.obstruction = String(obs);
if (!obs) return false;
sec.dataset.pair = "13_6";
const tx = deps.getObstructionTexts ? deps.getObstructionTexts() : {};
$("bil-obs-title").textContent = tx.title || "";
$("bil-obs-badge").textContent = tx.badge || "";
$("bil-obs-body").textContent = tx.body || "";
$("bil-obs-algebra").textContent = tx.algebra || "";
$("bil-obs-back").textContent = tx.back || "";
return true;
}
async function render() {
try {
renderTexts();
if (renderObstruction()) return;
if (await ensureData()) renderAll();
} catch (err) {
console.error(err);
$("bil-title").textContent = String(err.message || err);
}
}
function selectItem(i) {
if (i < 0 || i >= st.items.length) return;
st.sel = i;
drawDrum(0); drawDrum(1); drawChart(); renderSel();
$("view-billiard").dataset.sel = String(i);
}
function bindDrum(di) {
const c = $(di ? "bil-canvas-b" : "bil-canvas-a");
c.addEventListener("pointerdown", (ev) => {
if (!st.geo || !st.maps[di]) return;
const r = c.getBoundingClientRect();
const p = st.maps[di].toW(ev.clientX - r.left, ev.clientY - r.top);
if (!isInsidePolygon(p, st.geo.drums[di].polygon)) return;
st.origin[di] = p;
traceRays(); drawDrum(di);
$("bil-stats-" + (di ? "b" : "a")).textContent = rayStats(di);
c.dataset.ox = p[0].toFixed(4); c.dataset.oy = p[1].toFixed(4);
});
}
export function initBilliardView(d) {
deps = d;
st.built = true;
bindDrum(0); bindDrum(1);
$("bil-angle").addEventListener("input", (e) => {
st.angle = Number(e.target.value); traceRays(); drawDrum(0); drawDrum(1); renderReadouts();
});
$("bil-bounces").addEventListener("input", (e) => {
st.bounces = Number(e.target.value); traceRays(); drawDrum(0); drawDrum(1); renderReadouts();
});
$("bil-reset").addEventListener("click", () => {
if (!st.geo) return;
st.origin = st.geo.drums.map((x) => findDefaultRayOrigin(x.polygon));
st.angle = DEF_ANGLE;
for (const di of [0, 1]) { const c = $(di ? "bil-canvas-b" : "bil-canvas-a"); delete c.dataset.ox; delete c.dataset.oy; }
traceRays(); drawDrum(0); drawDrum(1); renderReadouts();
});
for (const [id, v] of [["bil-bc-d", "dirichlet"], ["bil-bc-n", "neumann"]]) {
$(id).addEventListener("click", () => {
if (st.bc === v) return;
st.bc = v; st.cmp = null; render();
});
}
$("bil-trace-canvas").addEventListener("pointerdown", (ev) => {
if (!st.chart || !st.items.length) return;
const r = $("bil-trace-canvas").getBoundingClientRect();
const px = ev.clientX - r.left;
let best = -1, bd = Infinity;
st.items.forEach((it, i) => { const dd = Math.abs(st.chart.X(it.L) - px); if (dd < bd) { bd = dd; best = i; } });
if (best >= 0 && bd <= Math.max(14, r.width * 0.04)) selectItem(best);
});
$("bil-list").addEventListener("click", (ev) => {
const b = ev.target.closest("[data-bil-item]");
if (b) selectItem(Number(b.dataset.bilItem));
});
}
export function renderBilliard() { return render(); }
export function refreshBilliardLang() { renderTexts(); if (!deps.isActive()) return; if (renderObstruction()) return; if (st.geo) renderAll(); }
export function resizeBilliard() { if (!deps.isActive() || (deps.isObstruction && deps.isObstruction())) return; if (st.geo) { drawDrum(0); drawDrum(1); drawChart(); } }
export function getBilliardState() {
return {
pairId: st.pairId, bc: st.bc, angle: st.angle, bounces: st.bounces, sel: st.sel,
origin: st.origin, rays: st.ray.map((r) => r && { L: r.totalLength, bounces: r.bounces, hitCorner: r.hitCorner, segs: r.segments.map((s) => s.to) }),
items: st.items.map((it) => ({ kind: it.kind, L: it.L })),
selectedOrbits: [selectedOrbits(0), selectedOrbits(1)].map((os) => os.map((o) => ({ L: o.length, bounces: o.bounces }))),
maxAbsDiff: st.cmp ? st.cmp.maxAbsDiff : null,
traceSig: st.cmp ? st.cmp.traceA.Wmag.reduce((s, v, i) => s + v * (i + 1), 0) : null,
chartX: st.chart ? st.items.map((it) => st.chart.X(it.L)) : [],
orbitCounts: st.orbits.map((o) => o.length),
};
}
