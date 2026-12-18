// N6c1: URL parameters, seed / speed parsing, share links and de-CH number formatting (pure, no DOM, no sim access).
// Used by index.html and by test/n6-share.mjs + test/n6-i18n.mjs.

// Watch mode (§4a): display only, never the experiment. It only changes the INITIAL spawn counts through the existing
// createWorld options (predators 40 -> 50); sim.js is unchanged. Probe (seeds 42-50, first 12 model days = the first 30 s
// at default 4x): mean hunting predators 15.2 -> 19.2, catches 106 -> 126 per run.
export const WATCH = { predators: 50 };
export const DEFAULT_SEED = 42, DEFAULT_SPEED = 4, MAX_SEED = 4294967295;

export function parseLang(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().toLowerCase();
  if (s === 'en' || s === 'en-us' || s === 'en-gb') return 'en';
  if (s === 'de-ch' || s === 'de_ch' || s === 'de' || s === 'dech') return 'de-CH';
  return null;
}
// seed: unsigned 32-bit integer (mulberry32 input). Accepts "1'200" / "1 200"; invalid -> default 42.
export function parseSeed(v) {
  if (v === null || v === undefined) return DEFAULT_SEED;
  const s = String(v).replace(/['\u2019\s_]/g, '');
  if (!/^\d+$/.test(s)) return DEFAULT_SEED;
  const n = Number(s);
  return n <= MAX_SEED ? n : DEFAULT_SEED;
}
// speed: accepts decimal comma ("2,5") too; NaN -> default 4; minimum 1 (same as before N6).
export function parseSpeed(v) {
  if (v === null || v === undefined || String(v).trim() === '') return DEFAULT_SPEED;
  const n = +String(v).trim().replace(',', '.');
  return Number.isFinite(n) ? Math.max(1, n) : DEFAULT_SPEED;
}
export const isWatch = q => q.get('watch') === '1';
export const startHidden = q => q.get('start') === '0' || q.get('nostart') === '1';

// createWorld options exactly as index.html built them before N6, plus watch-mode spawn counts.
export function worldOptsFromQuery(q) {
  const plantsQ = q.get('plants'), o = plantsQ === null ? {} : { plants: Math.max(0, +plantsQ) };
  if (q.get('births') === '0') o.births = false; if (q.get('mut') === '0') o.mutation = false;
  if (q.get('river') === '0') o.river = false; if (q.get('thirst') === '0') o.thirst = false;
  if (isWatch(q)) o.predators = WATCH.predators;
  return o;
}

// Share link: ?seed=..&lang=..&speed=..[&watch=1]; world-option params (plants/births/mut/river/thirst) are kept so the
// shared view is the same world; view/test hooks (skip, ticks, pause, frames, zoom, sel, ...) are dropped.
const KEEP = ['plants', 'births', 'mut', 'river', 'thirst'];
export function buildShareUrl(href, { seed, lang, speed, watch }) {
  const u = new URL(href), src = u.searchParams, p = new URLSearchParams();
  p.set('seed', String(seed)); p.set('lang', lang); p.set('speed', String(speed));
  if (watch) p.set('watch', '1');
  for (const k of KEEP) if (src.has(k)) p.set(k, src.get(k));
  u.search = p.toString(); u.hash = '';
  return u.toString();
}
// URL for a reload after changing seed / watch mode: keeps every current param (camera, skip, ...) except the changed ones.
export function reloadUrl(href, { seed, watch, lang }) {
  const u = new URL(href), p = u.searchParams;
  if (seed !== undefined) p.set('seed', String(seed));
  if (watch !== undefined) { if (watch) p.set('watch', '1'); else p.delete('watch'); }
  if (lang) p.set('lang', lang);
  p.set('start', '0');   // the start card was already seen on this page
  u.hash = '';
  return u.toString();
}

// ---- number formatting (§6 de-CH rule: decimal comma, apostrophe thousands) ----
export function fmtDec(v, digits, lang) { const s = Number(v).toFixed(digits); return lang === 'de-CH' ? s.replace('.', ',') : s; }
export function fmtInt(n, lang) {
  const r = Math.round(n), s = String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'de-CH' ? "'" : ',');
  return (r < 0 ? '-' : '') + s;
}
export function fmtSpeed(v, lang) { const s = Number.isInteger(v) ? String(v) : String(+v.toFixed(2)); return lang === 'de-CH' ? s.replace('.', ',') : s; }
