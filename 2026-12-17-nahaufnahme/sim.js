// Nahaufnahme sim core (N1: dynamic plants + prey gut/energy/starvation; N2c1: predator hunt state machine, prey flee) — pure, no DOM. Deterministic for a given seed (no Math.random, no trig).
export const WORLD = 1000;          // metres, square valley patch (~1 km²)
export const TICKS_PER_DAY = 600;
export const DT = 1 / 10;           // seconds of sim time per tick (fixed step)
const CELL = 25;                    // spatial hash cell size (m)
const GW = Math.ceil(WORLD / CELL);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Uniform-grid spatial hash built by counting sort (no per-tick allocation).
export class Grid {
  constructor(cap) {
    this.start = new Int32Array(GW * GW + 1);
    this.items = new Int32Array(cap);
    this.cellOf = new Int32Array(cap);
  }
  static cell(x, y) {
    let cx = (x / CELL) | 0, cy = (y / CELL) | 0;
    if (cx >= GW) cx = GW - 1; if (cy >= GW) cy = GW - 1;
    return cy * GW + cx;
  }
  build(xs, ys, n, filter) {
    const s = this.start; s.fill(0);
    for (let i = 0; i < n; i++) {
      if (filter && !filter(i)) { this.cellOf[i] = -1; continue; }
      const c = Grid.cell(xs[i], ys[i]); this.cellOf[i] = c; s[c + 1]++;
    }
    for (let c = 0; c < GW * GW; c++) s[c + 1] += s[c];
    const fill = s.slice(0, GW * GW);
    for (let i = 0; i < n; i++) { const c = this.cellOf[i]; if (c >= 0) this.items[fill[c]++] = i; }
  }
  // nearest item within radius r (ties broken by lower index -> deterministic)
  nearest(x, y, r, xs, ys, ok, cov, rc2) {   // N3c1: items with cov[j] set are only seen within sqrt(rc2) m
    const x0 = Math.max(0, ((x - r) / CELL) | 0), x1 = Math.min(GW - 1, ((x + r) / CELL) | 0);
    const y0 = Math.max(0, ((y - r) / CELL) | 0), y1 = Math.min(GW - 1, ((y + r) / CELL) | 0);
    let best = -1, bd = r * r;
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const c = cy * GW + cx;
      for (let k = this.start[c], e = this.start[c + 1]; k < e; k++) {
        const j = this.items[k], dx = xs[j] - x, dy = ys[j] - y, d = dx * dx + dy * dy;
        if (ok && !ok[j]) continue;
        if (cov && cov[j] && d > rc2) continue;
        if (d < bd || (d === bd && j < best)) { bd = d; best = j; }
      }
    }
    return best;
  }
}

export const PREY = 0, PRED = 1;

// ---- N1 parameters (units: plant energy "u"; animal energy "E"; per tick unless noted) ----
export const PLANT = {
  cap: 2.0,          // u, max energy of a plant point
  r: 0.0004,         // logistic regrowth rate per tick (max yield r*cap/4 = 0.0002 u/tick = 0.12 u/day per plant).
                     // N1c2 balance: was 0.0025 (plants never limiting, ~93 % full after 40 d); 0.0004 -> plants limit prey
                     // (seed 42, no predators: biomass ~19 % and 89/360 starved by day 60).
  minEat: 0.15,      // u, plants below this are not worth walking to
  delay: 600,        // ticks a plant eaten to ~0 stays bare before regrowing (1 model day)
  seed: 0.1,         // u, energy a bare plant restarts with after the delay
};
export const PREYP = {
  gutCap: 2.0,       // u
  bite: 0.02,        // u/tick eaten while standing on a plant
  digest: 0.004,     // u/tick moved gut -> energy (2.4 u/day)
  conv: 10,          // E per u digested
  eMax: 100, eStart: 60, eStartJitter: 20,
  baseCost: 0.01,    // E/tick standing (6 E/day)
  moveCost: 0.02,    // extra E/tick at full speed (scales with (speed fraction)^2)
  hungryE: 85,       // start foraging when gut < gutLow*gutCap and energy < hungryE
  gutLow: 0.35,
  fade: 600,         // ticks a dead body stays visible (render fade)
};

// ---- N2 chunk 1: predators (state machine search -> stalk -> sprint -> catch -> eat -> rest -> search) ----
export const SEARCH = 0, STALK = 1, SPRINT = 2, EAT = 3, REST = 4;
export const PREDP = {
  searchSpf: 0.4,    // speed fraction of P[PRED].speed (4.5 m/s) while searching (1.8 m/s)
  stalkSpeed: 1.5,   // m/s, slow low-noise approach
  sprintSpeed: 8.0,  // m/s (prey flee at 4.8)
  sprintDist: 25,    // m, start sprint when target closer than this (and stamina >= sprintMin)
  sprintMin: 0.6,    // stamina needed to start a sprint
  sprintDrain: 0.0167, // stamina/tick while sprinting (full stamina = 60 ticks = 6 s)
  recover: 0.002,    // stamina/tick otherwise (full in 500 ticks)
  catchR: 1.5,       // m
  catchBase: 0.25, catchPerMs: 0.08, catchMax: 0.9,   // P(catch) = clamp(base + perMs * closing speed m/s)
  rollCool: 10,      // ticks between catch rolls on the same contact
  gutCap: 4.0, bite: 0.02, digest: 0.0025, conv: 25, // u; u/tick; u/tick (1.5 u/day); E per u
  // N2c1 balance (seed 42, 60 d, 40 predators, no births): conv 25 / baseCost 0.008 / prey sees sprint at 15 m ->
  // ~14 % of sprints catch; prey 140/360 and predators 12/40 alive at day 60 (both declining, no reproduction yet).
  carcass: 6.0,      // u meat in a fresh prey carcass (leftover stays, decays)
  carcDecay: 0.003,  // u/tick leftover decay (~2.8 d for a full carcass)
  eMax: 150, eStart: 100, eStartJitter: 20,
  baseCost: 0.008, moveCost: 0.02, sprintCost: 0.05,  // E/tick; extra at full move speed (·spf²); extra while sprinting
  sate: 0.6,         // gene sate_threshold default (gut fill fraction that ends the meal and starts rest)
  rest: 2,           // gene digest_rest default, model days
  // N2c2
  angleBonus: 0.1,  // catch roll + angleBonus * cos(attack angle): rear attack (prey running away) +, head-on -
  spawnMinDist: 40,  // m, predators spawn at least this far from every prey (no opening massacre; 60 m is infeasible at 360 prey/km²)
  spawnRestMax: 300, // ticks, predators start "settling in" (REST) for 100..spawnRestMax ticks, stamina 0.2-0.5
  lifeCap: 40,       // per-predator life-story ring buffer length
};
export const PREY_FLEE = { seeSprint: 15, seeStalk: 12, spf: 1.6, hold: 20,
  drain: 0.002, recover: 0.004, tiredSpf: 1.0 };   // N2c2 flee fatigue: full flee stamina = 500 ticks (50 s) of fleeing at 4.8 m/s, then only 3 m/s; refills in 250 ticks. Balance sweep seed 42 60 d: drain 0.008 -> 58 % sprint success, prey extinct d40; 0.002 -> 18 %  // m, m, speed fraction (4.8 m/s), ticks fleeing after losing sight

// ---- N3 chunk 1: cover (thickets). Seeded circles on a 5 m bitmap; prey inside are seen by predators only within
// COVER.sight m (vs 120 m) and the catch roll is multiplied by COVER.catchMul. Own RNG stream (seed-derived) so the
// main RNG sequence is unchanged by the patch layout.
// N3c1 balance (seed 42, 60 d): n 28/rMax 40 -> 6.5 % cover, only 25 strikes in cover; n 50/rMax 45 chosen (56 cover strikes).
export const COVER = { n: 50, rMin: 12, rMax: 45, res: 5, sight: 25, catchMul: 0.55 };
// ---- N3 chunk 2: prey behaviour. seek: fleeing prey steer toward the nearest thicket whose edge is within seek m and
// that does not lie behind the predator (cos(away, to-cover) >= minCos); weight blends with the away vector (2.5).
// Sprint alarm: sprinting predators are noticed at seeSprint2 m (was 15), and a fresh flee starts with a burst
// (burstSpf x 3 m/s for burstTicks). Night: prey alarm radii scale like predator sight (sightMin .. 1).
export const PREY_N3 = { seek: 40, minCos: 0.3, seekW: 1.5, hideW: 0.6, seeSprint2: 22, burstSpf: 1.6, burstTicks: 0, night: true, nightMin: 0.75, noSeekSprint: false };
// N3c2 sweep (seed 42, 60 d, tools/n3c2sweep.mjs): seekW 2/minCos -0.2 -> prey herd into thickets, 36.7 % sprint catch, prey 2/16;
// burst 10 ticks x2.0 -> 8.4 % sprint catch (prey near-invincible); prey night alarm 0.5 (= predator) -> prey extinct d60, 0.75 chosen.
export const N3_OFF = { seekW: 0, seeSprint2: 15, burstTicks: 0, night: false };   // reproduces N3c1 exactly
const CG = WORLD / COVER.res;
function makeCover(seed, nPatches) {
  const r = mulberry32((seed * 2654435761 + 0x5eed) >>> 0), patches = [], map = new Uint8Array(CG * CG);
  for (let k = 0; k < nPatches; k++) {
    const cx = r() * WORLD, cy = r() * WORLD, rad = COVER.rMin + r() * (COVER.rMax - COVER.rMin);
    patches.push({ x: cx, y: cy, r: rad });
    for (let gy = Math.max(0, ((cy - rad) / COVER.res) | 0); gy <= Math.min(CG - 1, ((cy + rad) / COVER.res) | 0); gy++)
      for (let gx = Math.max(0, ((cx - rad) / COVER.res) | 0); gx <= Math.min(CG - 1, ((cx + rad) / COVER.res) | 0); gx++) {
        const ex = (gx + 0.5) * COVER.res - cx, ey = (gy + 0.5) * COVER.res - cy; if (ex * ex + ey * ey <= rad * rad) map[gy * CG + gx] = 1;
      }
  }
  return { patches, map };
}
// ---- N3 chunk 1: day/night. Piecewise-linear light over the model day (no trig): day 0-55 %, dusk 55-65 %,
// night 65-90 %, dawn 90-100 % (tick 0 = morning). Predator sight = P.sight * (NIGHT.sightMin + (1 - sightMin) * light).
export const NIGHT = { dusk: 0.55, night: 0.65, dawn: 0.9, sightMin: 0.5 };
export function light(w) {
  const f = (w.tick % TICKS_PER_DAY) / TICKS_PER_DAY;
  if (f < NIGHT.dusk) return 1;
  if (f < NIGHT.night) return 1 - (f - NIGHT.dusk) / (NIGHT.night - NIGHT.dusk);
  if (f < NIGHT.dawn) return 0;
  return (f - NIGHT.dawn) / (1 - NIGHT.dawn);
}
export function predSight(w) { return w.nightOn ? P[PRED].sight * (NIGHT.sightMin + (1 - NIGHT.sightMin) * light(w)) : P[PRED].sight; }
export function inCover(w, x, y) {
  let gx = (x / COVER.res) | 0, gy = (y / COVER.res) | 0; if (gx >= CG) gx = CG - 1; if (gy >= CG) gy = CG - 1; if (gx < 0) gx = 0; if (gy < 0) gy = 0;
  return w.coverMap[gy * CG + gx];
}
export function coverFraction(w) { let s = 0; for (const v of w.coverMap) s += v; return s / w.coverMap.length; }
// ---- N3 chunk 3: river + thirst. One seeded meandering river crosses the valley (west->east or north->south), a band
// 8-15 m wide around a 25 m-step polyline. Decision: the river is SHALLOW - every animal can wade through it at
// RIVER.slow x speed (no swimming, no hard barrier; simplest, keeps both banks reachable). Own RNG streams (river shape,
// initial thirst, ambush draws) so the layout never shifts the main RNG. Per 5 m cell we precompute the nearest
// centre-line point; an animal drinks when within hw + THIRST.bank m of the centre line (= on the bank or wading).
export const RIVER = { wMin: 8, wMax: 15, step: 25, res: 5, slow: 0.4, edge: 150 };
// thirst 0..1: +rate/tick (x runMul while fleeing/sprinting, x restMul while resting); >= seek -> go to the nearest bank
// point (prey skip it while a non-resting predator is within danger m, unless thirst >= dangerMax); drinking lowers
// thirst by drink/tick (~50 ticks for a full drink); thirst 1 -> death. Ambush: a hungry searching predator that sees
// no prey re-draws every ambushEvery ticks with P = ambushP whether to head for the water and patrol within ambushDist m.
export const THIRST = { rate: 1 / 15000, runMul: 2, restMul: 0.3, seek: 0.4, predSeek: 0.35, drink: 0.02, done: 0.03, bank: 1.5,
  bankGrow: 12, bankDist: 60, inland: 150, walkSpf: 0.6, wake: 0.75,   // prey walk to water at 0.6 x 3 m/s (cheap: cost ~ spf^2)
    // riparian plants (within bankDist m of the water) regrow bankGrow x faster
  danger: 30, dangerMax: 0.7, ambushP: 0.15, ambushEvery: 300, ambushDist: 25, startMax: 0.3 };
// N3c3 sweep (seed 42, 60 d, prey/pred at d60): rate 1/3600 -> predators never drank (stalking won), all 40 died of thirst;
// 1/9000 + bankGrow 1 -> banks grazed bare, 166 prey starved; walkSpf 0.6 + inland push + bankGrow 8 -> 31 starved, 0/15;
// rate 1/15000 + bankGrow 12 (chosen) -> 1 starved, 0 thirst deaths, d60 7/15 (N3c2 without river: 19/21; kills 352 vs 336).
// ---- N4 chunk 1: reproduction + inheritance. Energy-gated births with maturity age and cooldown (model days); the parent
// pays `cost` E, the newborn starts with `childE` E next to the parent (within `spread` m). Genes are copied, with optional
// relative Gaussian mutation (sd = BIRTH.mut x value; Irwin-Hall approx., no trig). Prey gene: speed factor gSpd (moves and
// pays move cost x gSpd^2); predator genes: sate, restDays. maxAge 0 = no senescence. Own RNG stream (seed-derived).
// opts.births false -> exactly N3c3 (no RNG use, same hash); opts.mutation false (or mut 0) -> exact copies.
export const BIRTH = {
  prey: { mature: 8, eMin: 85, cost: 35, childE: 40, cool: 8, maxAge: 0, spread: 3, K: 0 },
  pred: { mature: 20, eMin: 100, cost: 55, childE: 60, cool: 10, maxAge: 90, spread: 3, kills: 4, relax: 8, kMin: 1, h: 150, baseCost: 0.006, immMin: 3, immP: 0.2 },
  // N4c5: immMin 3 / immP 0.2 adopted (sweeps/n4c5/, d300 s42-50 both species alive 9/9 vs 6/9 without; s49/s50 rescued after
  // a predator gap). Set immMin 0 for the closed N4c4 system.
  // N4c4 defaults (sweeps/n4c4-sweep.txt): prey childE 30->40, pred kills 5->4, relax 8, h 150 (type III), maxAge 70->90, pred.baseCost
  // 0.006 (upkeep while births on; 0 = PREDP.baseCost 0.008, births-off runs unchanged) -> s42/43/44 both species alive d300,
  // >=10 predator peaks. Fragile: holdout s45 alive d300, s46 preds die d230, s47 d142; predator lows of 1-5 animals.
  // N4c3 rule changes (0 = off = N4c2 rule): pred.relax d -> kills needed = max(kMin, kills - floor(days since last litter / relax))
  // counted from the end of the cooldown (litter threshold relaxes when hunting is poor); prey.K -> prey birth chance x (1 - preyAlive/K) (logistic density damping); pred.h -> catch roll x P^2/(P^2+h^2), P = living prey (type-III response).   // kills: catches needed since the last litter
  // N4c1 sweep (tools/n4sweep.mjs, river on): no kill rule -> prey boom 709 (d10) then predators 109 eat them out (d44);
  // kills 3-4 -> same crash; kills 5-8 + pred maxAge 45-100 + prey cool 6-8 -> coexistence. Chosen: s42/43/44 all >= 120 d.
  mut: 0.05,
  gSpd: [0.6, 1.6], sate: [0.2, 1.0], restDays: [0, 6],
};
const RG = WORLD / RIVER.res;
export function makeRiver(seed) {
  const r = mulberry32((seed * 40503 + 0x41e7) >>> 0);
  const vertical = r() < 0.5, hw = (RIVER.wMin + r() * (RIVER.wMax - RIVER.wMin)) / 2, pts = [];
  let o = 300 + 400 * r(), sl = (r() - 0.5) * 0.6;
  for (let t = 0; t <= WORLD; t += RIVER.step) {
    pts.push(vertical ? [o, t] : [t, o]);
    sl = sl * 0.92 + (r() - 0.5) * 0.35; if (sl > 0.9) sl = 0.9; if (sl < -0.9) sl = -0.9;
    o += sl * RIVER.step;
    if (o < RIVER.edge) { o = RIVER.edge; sl = Math.abs(sl); } if (o > WORLD - RIVER.edge) { o = WORLD - RIVER.edge; sl = -Math.abs(sl); }
  }
  const nx = new Float32Array(RG * RG), ny = new Float32Array(RG * RG), dist = new Float32Array(RG * RG);
  for (let gy = 0; gy < RG; gy++) for (let gx = 0; gx < RG; gx++) {
    const cx = (gx + 0.5) * RIVER.res, cy = (gy + 0.5) * RIVER.res; let bd = 1e18, bx = 0, by = 0;
    for (let k = 0; k + 1 < pts.length; k++) {
      const ax = pts[k][0], ay = pts[k][1], ux = pts[k + 1][0] - ax, uy = pts[k + 1][1] - ay, L2 = ux * ux + uy * uy;
      let f = ((cx - ax) * ux + (cy - ay) * uy) / L2; if (f < 0) f = 0; if (f > 1) f = 1;
      const qx = ax + f * ux, qy = ay + f * uy, d = (cx - qx) * (cx - qx) + (cy - qy) * (cy - qy);
      if (d < bd) { bd = d; bx = qx; by = qy; }
    }
    const c = gy * RG + gx; nx[c] = bx; ny[c] = by; dist[c] = Math.sqrt(bd);
  }
  return { pts, hw, vertical, nx, ny, dist };
}
function rcell(x, y) { let gx = (x / RIVER.res) | 0, gy = (y / RIVER.res) | 0; if (gx >= RG) gx = RG - 1; if (gy >= RG) gy = RG - 1; if (gx < 0) gx = 0; if (gy < 0) gy = 0; return gy * RG + gx; }
// distance (m) from (x, y) to the water edge; < 0 = in the water; Infinity without river
export function waterDist(w, x, y) {
  const R = w.river; if (!R) return Infinity; const c = rcell(x, y), ex = x - R.nx[c], ey = y - R.ny[c];
  return Math.sqrt(ex * ex + ey * ey) - R.hw;
}
// share of the map within m metres of the water (incl. the water itself), 5 m cells
export function nearWaterFraction(w, m) { const R = w.river; if (!R) return 0; let s = 0; for (const d of R.dist) if (d - R.hw <= m) s++; return s / R.dist.length; }
// steering toward the nearest bank point (wx, wy unit vector) or drinking. Returns true while at the water.
function toWater(w, i) {
  const R = w.river, c = rcell(w.x[i], w.y[i]), ex = w.x[i] - R.nx[c], ey = w.y[i] - R.ny[c], d = Math.sqrt(ex * ex + ey * ey);
  if (d <= R.hw + THIRST.bank) return true;
  const bx = R.nx[c] + ex / d * (R.hw - 0.5) - w.x[i], by = R.ny[c] + ey / d * (R.hw - 0.5) - w.y[i], bd = Math.sqrt(bx * bx + by * by) || 1;
  w._wx = bx / bd; w._wy = by / bd; w._wd = bd; return false;
}
function drinkTick(w, i) {
  if (!w.drinking[i]) { w.drinking[i] = 1; w.drinks[w.kind[i]]++; lifeLog(w, i, { type: 'drink', thirst: w.thirst[i] }); stLog(w, i, { type: 'drink' }); if (w.onEvent) w.onEvent({ type: 'drink', a: i, t: w.tick, kind: w.kind[i], x: w.x[i], y: w.y[i] }); }
  w.thirst[i] -= THIRST.drink; if (w.thirst[i] <= THIRST.done) { w.thirst[i] = 0; w.drinking[i] = 0; }
}

const PLANT_KEYS = new Set(['px', 'py', 'pe', 'pBare', 'pOk', 'pr']);
// N4c1 capacity: agent ids are permanent (dead bodies stay); arrays double when full.
function grow(w) {
  const cap = w.cap * 2;
  for (const k of w.agentKeys) { const a = new w[k].constructor(cap); a.set(w[k]); w[k] = a; }
  w.agentGrid = new Grid(cap); w.predGrid = new Grid(cap); w.cap = cap;
}
function gauss(r) { return (r() + r() + r() + r() - 2) * 1.7320508075688772; }   // sd 1 (Irwin-Hall n=4)
function mutate(w, v, lim) { if (!w.mut) return v; v *= 1 + w.mut * gauss(w.brng); return v < lim[0] ? lim[0] : v > lim[1] ? lim[1] : v; }
function addChild(w, p) {
  if (w.n >= w.cap) grow(w);
  const j = w.n++, k = w.kind[p], B = k === PREY ? BIRTH.prey : BIRTH.pred, r = w.brng;
  for (const key of w.agentKeys) w[key][j] = 0;
  for (const key of ['target', 'deathTick', 'lastAte', 'lastCatch', 'lastSprint', 'killedBy', 'fleeFrom', 'hideP']) w[key][j] = -1;
  let cx = w.x[p] + (r() * 2 - 1) * B.spread, cy = w.y[p] + (r() * 2 - 1) * B.spread;
  if (cx < 0) cx = 0; if (cx >= WORLD) cx = WORLD - 1e-6; if (cy < 0) cy = 0; if (cy >= WORLD) cy = WORLD - 1e-6;
  w.kind[j] = k; w.x[j] = cx; w.y[j] = cy; w.vx[j] = r() * 2 - 1; w.vy[j] = r() * 2 - 1; w.alive[j] = 1;
  w.energy[j] = B.childE; w.stamina[j] = 1; w.fstam[j] = 1; w.thirst[j] = w.thirst[p];
  w.born[j] = w.tick; w.lastBirth[j] = w.tick; w.parent[j] = p; w.gSpd[j] = 1; w.uid[j] = w.nextUid++;
  w.energy[p] -= B.cost; w.lastBirth[p] = w.tick; w.cAtBirth[p] = w.catches[p]; w.kids[p]++; w.births[k]++;
  if (k === PREY) { w.gSpd[j] = mutate(w, w.gSpd[p], BIRTH.gSpd); w.preyAlive++; w.life.push(null); w.story.push([]); stLog(w, j, { type: 'born', u: w.uid[p] }); stLog(w, p, { type: 'litter', u: w.uid[j] }); if (w.onEvent) w.onEvent({ type: 'birth', a: p, b: j, t: w.tick, kind: k }); }
  else {
    w.sate[j] = mutate(w, w.sate[p], BIRTH.sate); w.restDays[j] = mutate(w, w.restDays[p], BIRTH.restDays);
    w.st[j] = REST; w.restUntil[j] = w.tick + 100; w.stamina[j] = 0.5; w.predAlive++;
    w.life.push([]); lifeLog(w, j, { type: 'born', parent: p, x: cx, y: cy, sate: w.sate[j], restDays: w.restDays[j] });
    w.story.push([]); stLog(w, j, { type: 'born', u: w.uid[p] });
    ev(w, { type: 'birth', a: p, b: j, x: cx, y: cy, kind: k });   // also the parent's life-story entry 'birth'
  }
}
// N4c5 opt-in predator immigration (BIRTH.pred.immMin > 0): once per model day, if fewer than immMin predators live, with
// chance immP an adult predator walks in from a random map edge (neighbouring population; default genes, eStart energy,
// no catches yet). Own RNG stream (irng) -> other streams untouched; immMin 0 = off = N4c4 exactly.
function immigrate(w) {
  const r = w.irng, side = Math.floor(r() * 4), u = r() * WORLD, e = 1e-6;
  const x = side === 0 ? e : side === 1 ? WORLD - e : u, y = side === 2 ? e : side === 3 ? WORLD - e : u;
  if (w.n >= w.cap) grow(w);
  const j = w.n++;
  for (const key of w.agentKeys) w[key][j] = 0;
  for (const key of ['target', 'deathTick', 'lastAte', 'lastCatch', 'lastSprint', 'killedBy', 'fleeFrom', 'hideP', 'parent']) w[key][j] = -1;
  w.kind[j] = PRED; w.x[j] = x; w.y[j] = y; w.vx[j] = r() * 2 - 1; w.vy[j] = r() * 2 - 1; w.alive[j] = 1;
  w.energy[j] = PREDP.eStart; w.stamina[j] = 0.5; w.fstam[j] = 1; w.thirst[j] = 0.3; w.gSpd[j] = 1;
  w.sate[j] = PREDP.sate; w.restDays[j] = PREDP.rest; w.st[j] = REST; w.restUntil[j] = w.tick + 100;
  w.born[j] = w.tick - BIRTH.pred.mature * TICKS_PER_DAY; w.lastBirth[j] = w.tick; w.uid[j] = w.nextUid++;
  w.predAlive++; w.immigrants++; w.life.push([]); lifeLog(w, j, { type: 'immigrant', x, y });
  w.story.push([]); stLog(w, j, { type: 'immigrant' });
  ev(w, { type: 'immig', a: j, x, y });
}
function stepBirths(w) {
  const n = w.n, t = w.tick, D = TICKS_PER_DAY;
  if (BIRTH.pred.immMin > 0 && t % D === 0 && w.predAlive < BIRTH.pred.immMin && w.irng() < BIRTH.pred.immP) immigrate(w);
  for (let i = 0; i < n; i++) {
    if (!w.alive[i]) continue;
    const k = w.kind[i], B = k === PREY ? BIRTH.prey : BIRTH.pred, age = t - w.born[i];
    if (B.maxAge > 0 && age >= B.maxAge * D) {   // senescence (optional)
      w.alive[i] = 0; w.deathTick[i] = t; w.oldAge[k]++; w.target[i] = -1;
      if (k === PREY) { w.preyAlive--; w.carc[i] = PREDP.carcass * 0.3; } else { w.predAlive--; ev(w, { type: 'old', a: i, x: w.x[i], y: w.y[i] }); }
      stLog(w, i, { type: 'died', cause: 'old' });
      continue;
    }
    if (age < B.mature * D || t - w.lastBirth[i] < B.cool * D || w.energy[i] < B.eMin) continue;
    if (k === PREY) { if (w.flee[i] > 0) continue; if (B.K > 0 && w.brng() >= 1 - w.preyAlive / B.K) { w.lastBirth[i] = t - (B.cool - 1) * D; continue; } }   // N4c3 density: failed roll retries in 1 d
    else { if (w.st[i] === SPRINT) continue; let need = B.kills || 0; if (B.relax > 0) { const late = t - w.lastBirth[i] - B.cool * D; if (late > 0) need -= Math.floor(late / (B.relax * D)); if (need < B.kMin) need = B.kMin; } if (w.catches[i] - w.cAtBirth[i] < need) continue; }
    addChild(w, i);
  }
}

export function createWorld(seed, opts = {}) {
  const nPlants = opts.plants ?? 5000, nPrey = opts.prey ?? 360, nPred = opts.predators ?? 40;
  const n = nPrey + nPred, rng = mulberry32(seed);
  const w = {
    seed, tick: 0, rng, nPlants, n, nPrey, nPred,
    px: new Float64Array(nPlants), py: new Float64Array(nPlants),
    pe: new Float64Array(nPlants),            // plant energy
    pBare: new Int32Array(nPlants),           // ticks left until a bare plant regrows (0 = growing)
    pOk: new Uint8Array(nPlants),             // pe >= minEat (filter for nearest search)
    x: new Float64Array(n), y: new Float64Array(n), vx: new Float64Array(n), vy: new Float64Array(n),
    kind: new Uint8Array(n), target: new Int32Array(n).fill(-1),
    alive: new Uint8Array(n).fill(1), deathTick: new Int32Array(n).fill(-1),
    gut: new Float64Array(n), energy: new Float64Array(n),
    foraging: new Uint8Array(n), eating: new Uint8Array(n), lastAte: new Int32Array(n).fill(-1),
    preyAlive: nPrey, starved: 0, eatenTotal: 0,
    plantGrid: new Grid(nPlants), agentGrid: new Grid(n), preyOk: new Uint8Array(n),
    // N2c1 predator state + genes (per agent arrays; only predators use them) and prey flee
    st: new Uint8Array(n), stamina: new Float64Array(n).fill(1), restUntil: new Int32Array(n), rollT: new Int32Array(n),
    sate: new Float64Array(n), restDays: new Float64Array(n), catches: new Int32Array(n), lastCatch: new Int32Array(n).fill(-1),
    sprints: new Int32Array(n), lastSprint: new Int32Array(n).fill(-1),
    carc: new Float64Array(n), killedBy: new Int32Array(n).fill(-1), flee: new Int32Array(n),
    predGrid: new Grid(n), predAlive: nPred, predStarved: 0, killed: 0, sprintsTotal: 0,
    stalks: new Int32Array(n), attempts: new Int32Array(n), fstam: new Float64Array(n).fill(1),   // N2c2
    life: [],     // N2c2 per-predator life story ring buffers (index = agent id; prey: null)
    story: [],    // N5c1 inspector life-story ring buffers for every animal (max STORY_CAP entries, related animals as permanent uids)
    events: [],   // ring of recent events {t, type: 'catch'|'rest'|'wake'|'starve', a, b, x, y, days}
    onEvent: null, // optional hook (tests)
    // N3c1 cover + strike bookkeeping (strike = one catch roll)
    cov: new Uint8Array(n), fleeFrom: new Int32Array(n).fill(-1),
    strikesOpen: 0, catchesOpen: 0, strikesCover: 0, catchesCover: 0, nightOn: opts.night ?? true,
    fleeT0: new Int32Array(n), hideP: new Int32Array(n).fill(-1), pn3: { ...PREY_N3, ...(opts.n3 || {}) },   // N3c2
    // N3c3 river + thirst (opts.river false -> no river; opts.thirst false -> no thirst; both false == N3c2 exactly)
    thirstOn: opts.thirst ?? true, river: null, thirst: new Float64Array(n), drinking: new Uint8Array(n), ambush: new Uint8Array(n),
    drinks: [0, 0], thirstDeaths: [0, 0], trng: mulberry32((seed * 69069 + 0x7417) >>> 0), _wx: 0, _wy: 0, _wd: 0,
    // N4c1 reproduction (opts.births false -> N3c3 exactly)
    birthsOn: opts.births ?? true, mut: opts.mutation === false ? 0 : (opts.mut ?? BIRTH.mut), brng: mulberry32((seed * 1103515245 + 0xb1e7) >>> 0), irng: mulberry32((seed * 2654435761 + 0x1a2b) >>> 0), immigrants: 0,
    born: new Int32Array(n), lastBirth: new Int32Array(n), parent: new Int32Array(n).fill(-1), kids: new Int32Array(n), cAtBirth: new Int32Array(n), gSpd: new Float64Array(n).fill(1),
    births: [0, 0], oldAge: [0, 0], nbStarved: [0, 0], cap: n,
    uid: Int32Array.from({ length: n }, (_, i) => i), nextUid: n, compactOn: (opts.births ?? true) && (opts.compact ?? true), compacted: 0,   // N4c2
  };
  if (opts.river ?? true) w.river = makeRiver(seed);
  if (w.thirstOn) for (let i = 0; i < n; i++) w.thirst[i] = w.trng() * THIRST.startMax;
  { const c = makeCover(seed, opts.cover ?? COVER.n); w.coverPatches = c.patches; w.coverMap = c.map; }
  for (let i = 0; i < nPlants; i++) {
    w.px[i] = rng() * WORLD; w.py[i] = rng() * WORLD;
    w.pe[i] = PLANT.cap * (0.3 + 0.7 * rng()); w.pOk[i] = 1;
  }
  const spawnMin2 = (opts.spawnMinDist ?? PREDP.spawnMinDist) ** 2;
  for (let i = 0; i < n; i++) {
    w.kind[i] = i < nPrey ? PREY : PRED;
    w.x[i] = rng() * WORLD; w.y[i] = rng() * WORLD;
    if (w.kind[i] === PRED) {   // N2c2 spawn spacing: re-draw (max 60 tries) until >= spawnMinDist from every prey
      for (let k = 0; k < 60; k++) {
        let ok = true;
        for (let j = 0; j < nPrey; j++) { const ex = w.x[j] - w.x[i], ey = w.y[j] - w.y[i]; if (ex * ex + ey * ey < spawnMin2) { ok = false; break; } }
        if (ok) break; w.x[i] = rng() * WORLD; w.y[i] = rng() * WORLD;
      }
    }
    w.vx[i] = rng() * 2 - 1; w.vy[i] = rng() * 2 - 1;
    w.life.push(null);
    w.story.push([]); stLog(w, i, { type: w.kind[i] === PREY ? 'start' : 'spawn' });   // N5c1
    if (w.kind[i] === PREY) { w.energy[i] = PREYP.eStart + (rng() * 2 - 1) * PREYP.eStartJitter; w.gut[i] = 0; }
    else {
      w.energy[i] = PREDP.eStart + (rng() * 2 - 1) * PREDP.eStartJitter; w.sate[i] = opts.sate ?? PREDP.sate; w.restDays[i] = opts.restDays ?? PREDP.rest;
      w.st[i] = REST; w.restUntil[i] = 100 + Math.floor(rng() * (PREDP.spawnRestMax - 100)); w.stamina[i] = 0.2 + 0.3 * rng();   // settle in, not instantly hunting
      w.life[i] = []; lifeLog(w, i, { type: 'spawn', x: w.x[i], y: w.y[i] });
    }
  }
  if (w.river) { w.pr = new Float64Array(nPlants); for (let i = 0; i < nPlants; i++) w.pr[i] = waterDist(w, w.px[i], w.py[i]) <= THIRST.bankDist ? THIRST.bankGrow : 1; }   // N3c3 lush banks
  w.plantGrid.build(w.px, w.py, nPlants);   // plant positions are static; energy filtered via pOk
  w.agentKeys = Object.keys(w).filter(k => ArrayBuffer.isView(w[k]) && w[k].length === n && !PLANT_KEYS.has(k));
  if (w.birthsOn) for (let i = 0; i < n; i++) {   // N4c1: founders are adults of mixed age, staggered birth cooldowns
    const B = w.kind[i] === PREY ? BIRTH.prey : BIRTH.pred;
    w.born[i] = -Math.floor((B.mature + w.brng() * B.mature) * TICKS_PER_DAY); w.lastBirth[i] = -Math.floor(w.brng() * B.cool * TICKS_PER_DAY);
  }
  return w;
}

const P = { // steering params: [speed m/s, sight m, wander strength]
  [PREY]: { speed: 3.0, sight: 60, wander: 0.6 },
  [PRED]: { speed: 4.5, sight: 120, wander: 0.4 },
};

function stepPlants(w) {
  const { pe, pBare, pOk, nPlants } = w, { cap, r, minEat, seed } = PLANT, pr = w.pr;
  for (let i = 0; i < nPlants; i++) {
    if (pBare[i] > 0) { if (--pBare[i] === 0) pe[i] = seed; else continue; }
    const e = pe[i]; pe[i] = e + (pr ? r * pr[i] : r) * e * (1 - e / cap);
    pOk[i] = pe[i] >= minEat ? 1 : 0;
  }
}

// N2c2 per-predator life story (ring buffer of lifeCap events; e.day = model day 1..)
function lifeLog(w, i, e) { const L = w.life[i]; if (!L) return; e.t = w.tick; e.day = Math.floor(w.tick / TICKS_PER_DAY) + 1; L.push(e); if (L.length > PREDP.lifeCap) L.shift(); }
export function lifeStory(w, i) { return w.life[i] ? w.life[i].slice() : []; }
// ---- N5c1 inspector life story: a second, UI-only ring buffer (STORY_CAP entries) for prey AND predators. It only reads
// sim state and writes w.story; it never draws RNG and never feeds back into behaviour, so every hash is unchanged.
// Entries: { t, day, type, u? (related animal's permanent uid), n? (repeat count), days?, cause? }.
export const STORY_CAP = 24;
const STORY_MERGE = new Set(['graze', 'flee', 'drink', 'stalk', 'sprint']);   // repeated bouts on the same day -> one entry with count n
function stLog(w, i, e) {
  const L = w.story[i]; if (!L) return;
  const d = Math.floor(w.tick / TICKS_PER_DAY) + 1, last = L[L.length - 1];
  if (last && last.type === e.type && last.day === d && last.u === e.u && STORY_MERGE.has(e.type)) { last.n = (last.n || 1) + 1; last.t = w.tick; return; }
  e.t = w.tick; e.day = d;
  L.push(e); if (L.length > STORY_CAP) L.shift();
}
export function storyLog(w, i) { return w.story && w.story[i] ? w.story[i].map(e => ({ ...e })) : []; }
export function findUid(w, u) { for (let i = 0; i < w.n; i++) if (w.uid[i] === u) return i; return -1; }
function ev(w, e) { e.t = w.tick; if (e.a >= 0 && w.uid) e.ua = w.uid[e.a]; if (e.b >= 0 && w.uid) e.ub = w.uid[e.b];   // N4c5 permanent uids for UI
  w.events.push(e); if (w.events.length > 60) w.events.shift(); if (w.onEvent) w.onEvent(e); lifeLog(w, e.a, { ...e });
  // N5c1 story mirror (uids): catch/rest/wake/thirst/birth/old/starve/immig
  const s = { type: e.type }; if (e.b >= 0 && e.b < w.n && w.uid) s.u = w.uid[e.b]; if (e.days !== undefined) s.days = e.days; stLog(w, e.a, s);
}

export function step(w) {
  const { x, y, vx, vy, kind, n, rng, alive, preyOk, st } = w;
  stepPlants(w);
  for (let i = 0; i < n; i++) {
    preyOk[i] = kind[i] === PREY && alive[i] ? 1 : 0;
    w.cov[i] = preyOk[i] ? inCover(w, w.x[i], w.y[i]) : 0;
    if (kind[i] === PREY && !alive[i] && w.carc[i] > 0) { w.carc[i] -= PREDP.carcDecay; if (w.carc[i] < 0) w.carc[i] = 0; }  // leftover decays (before eating so a fresh kill is untouched)
  }
  const aSc = (w.pn3.night && w.nightOn) ? w.pn3.nightMin + (1 - w.pn3.nightMin) * light(w) : 1;   // N3c2: night shortens prey alarm radii too
  const pSight = predSight(w), cSight = Math.min(COVER.sight, pSight);   // N3c1 night: shorter predator sight
  w.agentGrid.build(x, y, n, i => preyOk[i] === 1);   // hash of living prey only (predator targets)
  w.predGrid.build(x, y, n, i => kind[i] === PRED && alive[i] === 1 && (st[i] === STALK || st[i] === SPRINT));   // hunting predators (feared)
  for (let i = 0; i < n; i++) {
    if (!alive[i]) continue;
    const p = P[kind[i]], isPrey = kind[i] === PREY;
    let t = -1, fast = true;
    w.eating[i] = 0;
    let dx = 0, dy = 0, spf = 0, speed = isPrey ? p.speed * w.gSpd[i] : p.speed, sprinting = false;   // N4c1 prey speed gene
    if (isPrey) {
      // flee check (N2c1): nearest hunting predator; sprinting ones seen at seeSprint m, stalking ones only at seeStalk m
      const q = w.predGrid.nearest(x[i], y[i], Math.max(PREY_FLEE.seeSprint, w.pn3.seeSprint2) * aSc, x, y);
      let fx = 0, fy = 0, scared = false;
      if (q >= 0) {
        const ex = x[i] - x[q], ey = y[i] - y[q], d = Math.sqrt(ex * ex + ey * ey);
        if ((st[q] === SPRINT && d <= w.pn3.seeSprint2 * aSc) || d <= PREY_FLEE.seeStalk * aSc) { scared = true; if (w.flee[i] === 0) { w.fleeFrom[i] = q; w.fleeT0[i] = w.tick; stLog(w, i, { type: 'flee', u: w.uid[q] }); } w.flee[i] = PREY_FLEE.hold; if (d > 1e-6) { fx = ex / d; fy = ey / d; } }
      }
      if (!scared && w.flee[i] > 0) w.flee[i]--;
      if (w.flee[i] > 0) {
        w.drinking[i] = 0;
        let cx = 0, cy = 0;
        const qf = w.fleeFrom[i], chased = w.pn3.noSeekSprint && qf >= 0 && st[qf] === SPRINT && alive[qf];
        if (w.pn3.seekW > 0 && !chased) {   // N3c2: steer toward the nearest reachable thicket (not behind the predator)
          if (w.cov[i]) { if (fx !== 0 || fy !== 0) w.hideP[i] = -1; const c = w.coverPatches[w.hideP[i] >= 0 ? w.hideP[i] : 0]; if (w.hideP[i] >= 0) { const hx = c.x - x[i], hy = c.y - y[i], hd = Math.sqrt(hx * hx + hy * hy); if (hd > 1) { cx = hx / hd * w.pn3.hideW / w.pn3.seekW; cy = hy / hd * w.pn3.hideW / w.pn3.seekW; } } }
          else {
            let best = -1, bd = w.pn3.seek, bx = 0, by = 0; const P2 = w.coverPatches;
            for (let k = 0; k < P2.length; k++) {
              const hx = P2[k].x - x[i], hy = P2[k].y - y[i], hd = Math.sqrt(hx * hx + hy * hy), edge = hd - P2[k].r;
              if (edge >= bd || hd < 1e-6) continue;
              if ((fx !== 0 || fy !== 0) && (hx * fx + hy * fy) / hd < w.pn3.minCos) continue;   // don't run through the predator
              best = k; bd = edge; bx = hx / hd; by = hy / hd;
            }
            w.hideP[i] = best; if (best >= 0) { cx = bx; cy = by; }
          }
        }
        dx = vx[i] + (rng() * 2 - 1) * 0.2 + fx * 2.5 + cx * w.pn3.seekW; dy = vy[i] + (rng() * 2 - 1) * 0.2 + fy * 2.5 + cy * w.pn3.seekW;
        spf = w.fstam[i] > 0 ? PREY_FLEE.spf : PREY_FLEE.tiredSpf; w.target[i] = -1;
        if (w.tick - w.fleeT0[i] < w.pn3.burstTicks && w.fstam[i] > 0) spf = w.pn3.burstSpf;   // N3c2 startle burst
        w.fstam[i] -= PREY_FLEE.drain; if (w.fstam[i] < 0) w.fstam[i] = 0;
      } else {
        w.fstam[i] += PREY_FLEE.recover; if (w.fstam[i] > 1) w.fstam[i] = 1;
        let thirsty = false;   // N3c3: thirst-seeking (weighs danger: a visible non-resting predator near -> keep grazing)
        if (w.thirstOn && w.river && (w.drinking[i] || w.thirst[i] >= THIRST.seek)) {
          thirsty = true;
          if (!w.drinking[i] && w.thirst[i] < THIRST.dangerMax) {
            for (let j = 0; j < n; j++) if (alive[j] && kind[j] === PRED && st[j] !== REST) { const ex = x[j] - x[i], ey = y[j] - y[i]; if (ex * ex + ey * ey < THIRST.danger * THIRST.danger) { thirsty = false; break; } }
          }
        }
        if (thirsty) {
          w.target[i] = -1; dx = vx[i] + (rng() * 2 - 1) * 0.2; dy = vy[i] + (rng() * 2 - 1) * 0.2;
          if (toWater(w, i)) { dx *= 0.2; dy *= 0.2; spf = 0; drinkTick(w, i); }
          else { w.drinking[i] = 0; dx += w._wx * 2.5; dy += w._wy * 2.5; spf = THIRST.walkSpf; if (w._wd < speed * DT * spf) spf = w._wd / (speed * DT); }
        } else {
        w.drinking[i] = 0;
        // hysteresis: start foraging when gut is low and energy not full, stop when gut is full
        if (!w.foraging[i] && w.gut[i] < PREYP.gutLow * PREYP.gutCap && w.energy[i] < PREYP.hungryE) w.foraging[i] = 1;
        if (w.foraging[i]) {
          // keep current plant while it still has food, else search nearest plant with energy
          const cur = w.target[i];
          t = (cur >= 0 && w.pe[cur] > 1e-6 && w.pBare[cur] === 0) ? cur : w.plantGrid.nearest(x[i], y[i], p.sight, w.px, w.py, w.pOk);
        } else fast = false;
        w.target[i] = t;
        dx = vx[i] + (rng() * 2 - 1) * p.wander; dy = vy[i] + (rng() * 2 - 1) * p.wander;
        spf = w.foraging[i] ? 1 : 0.15;   // hungry prey explore at full speed; sated prey amble (cheap)
        if (t < 0 && w.foraging[i] && w.river) {   // N3c3: hungry prey that see no food near the (grazed) banks head inland
          const R = w.river, c = rcell(x[i], y[i]), ex = x[i] - R.nx[c], ey = y[i] - R.ny[c], d = Math.sqrt(ex * ex + ey * ey);
          if (d > 1e-6 && d - R.hw < THIRST.inland) { dx += ex / d * 1.2; dy += ey / d * 1.2; }
        }
        if (t >= 0) {
          let sx = w.px[t] - x[i], sy = w.py[t] - y[i]; const d = Math.sqrt(sx * sx + sy * sy);
          if (d > 0.5) { dx += sx / d * 1.5; dy += sy / d * 1.5; if (d < speed * DT) spf = d / (speed * DT); }
          else {
            dx *= 0.2; dy *= 0.2; spf = 0;
            const b = Math.min(PREYP.bite, w.pe[t], PREYP.gutCap - w.gut[i]);   // graze: bite limited by plant energy and gut room
            if (b > 0) {
              w.pe[t] -= b; w.gut[i] += b; w.eatenTotal += b; w.eating[i] = 1; if (w.lastAte[i] !== w.tick - 1) stLog(w, i, { type: 'graze' }); w.lastAte[i] = w.tick;   // N5c1 bout start
              if (w.gut[i] >= PREYP.gutCap - 1e-9) { w.gut[i] = PREYP.gutCap; w.foraging[i] = 0; }   // full: stop foraging
              if (w.pe[t] < 1e-3) { w.pe[t] = 0; w.pBare[t] = PLANT.delay; w.pOk[t] = 0; }
              else if (w.pe[t] < PLANT.minEat) w.pOk[t] = 0;
            }
          }
        }
        }   // N3c3 end of not-thirsty
      }
    } else {
      // ---- predator state machine ----
      dx = vx[i] + (rng() * 2 - 1) * p.wander; dy = vy[i] + (rng() * 2 - 1) * p.wander;
      let s = st[i];
      if (w.thirstOn && w.river && (s === REST || s === EAT) && w.thirst[i] >= THIRST.wake) { s = SEARCH; w.target[i] = -1; lifeLog(w, i, { type: 'thirsty' }); stLog(w, i, { type: 'thirsty' }); }   // N3c3: very thirsty -> leave rest/meal for the water
      if (s === REST && w.tick >= w.restUntil[i]) { s = SEARCH; ev(w, { type: 'wake', a: i, x: x[i], y: y[i] }); }
      if (s === EAT) {
        const c = w.target[i];
        if (c < 0 || w.carc[c] <= 0) { s = SEARCH; w.target[i] = -1; lifeLog(w, i, { type: 'eat', gut: w.gut[i], sated: false }); stLog(w, i, { type: 'eat', cause: 'done' }); }   // carcass finished before sated -> hungry again
        else {
          dx *= 0.1; dy *= 0.1; spf = 0;
          const b = Math.min(PREDP.bite, w.carc[c], PREDP.gutCap - w.gut[i]);
          w.carc[c] -= b; w.gut[i] += b; w.eating[i] = 1; w.lastAte[i] = w.tick;
          if (w.sate[i] < 1 && w.gut[i] >= w.sate[i] * PREDP.gutCap - 1e-9) {   // sated (sate_threshold 1.0 = never rests) -> rest for digest_rest days
            s = REST; w.restUntil[i] = w.tick + Math.round(w.restDays[i] * TICKS_PER_DAY); w.target[i] = -1;
            lifeLog(w, i, { type: 'eat', gut: w.gut[i], sated: true }); stLog(w, i, { type: 'eat', cause: 'sated' });
            ev(w, { type: 'rest', a: i, b: c, x: x[i], y: y[i], days: w.restDays[i] });
          }
        }
      }
      if (s === REST) { dx = vx[i] * 0.3; dy = vy[i] * 0.3; spf = 0.03; }
      // N2c2: sated (gut >= sate_threshold) predators do not start or continue stalking, even without a fresh kill; a running sprint finishes
      if ((s === SEARCH || s === STALK) && w.sate[i] < 1 && w.gut[i] >= w.sate[i] * PREDP.gutCap - 1e-9) { s = SEARCH; w.target[i] = -1; t = -1; spf = PREDP.searchSpf * 0.5; }
      else if (s === SEARCH || s === STALK || s === SPRINT) {
        // keep the current target during a sprint, else nearest living prey in sight
        let tg = w.target[i];
        if (!(s === SPRINT && tg >= 0 && alive[tg])) tg = w.agentGrid.nearest(x[i], y[i], pSight, x, y, alive, w.cov, cSight * cSight);   // N3c1: prey in cover only seen within COVER.sight   // alive filter: prey killed earlier this tick are still in the hash (N2c2 fix)
        w.target[i] = t = tg;
        if (tg < 0) { if (s === SPRINT) w.rollT[i] = 0; s = SEARCH; spf = PREDP.searchSpf; }
        else {
          const sx = x[tg] - x[i], sy = y[tg] - y[i], d = Math.sqrt(sx * sx + sy * sy) || 1e-9;
          if (s !== SPRINT) {
            if (d <= PREDP.sprintDist && w.stamina[i] >= PREDP.sprintMin) {
              s = SPRINT; w.sprints[i]++; w.sprintsTotal++; w.lastSprint[i] = w.tick; w.attempts[i]++;
              if (w.onEvent) w.onEvent({ type: 'sprint', a: i, b: tg, t: w.tick });
              lifeLog(w, i, { type: 'sprint', b: tg }); stLog(w, i, { type: 'sprint', u: w.uid[tg] });
            } else {
              if (s === SEARCH) {   // hunt attempt: stalk start (SEARCH -> STALK; exhausted SPRINT -> STALK is the same hunt)
                w.stalks[i]++; w.attempts[i]++;
                if (w.onEvent) w.onEvent({ type: 'stalk', a: i, b: tg, t: w.tick });
                lifeLog(w, i, { type: 'stalk', b: tg }); stLog(w, i, { type: 'stalk', u: w.uid[tg] });
              }
              s = STALK;
            }
          } else if (w.stamina[i] <= 0) { s = STALK; }   // exhausted: sprint failed, back to stalking (needs stamina again)
          dx += sx / d * 2.0; dy += sy / d * 2.0;
          if (s === SPRINT) {
            sprinting = true; speed = PREDP.sprintSpeed; spf = 1;
            if (d < speed * DT) spf = d / (speed * DT);
            if (d <= PREDP.catchR && w.tick >= w.rollT[i]) {   // catch roll by closing speed
              const cs = PREDP.sprintSpeed - P[PREY].speed * w.gSpd[tg] * (w.flee[tg] > 0 ? (w.fstam[tg] > 0 ? PREY_FLEE.spf : PREY_FLEE.tiredSpf) : 1) * Math.max(0, vx[tg] * sx / d + vy[tg] * sy / d);
              // N2c2 attack angle: cos between prey heading and pred->prey line (+1 rear, 0 side, -1 head-on)
              const ca = vx[tg] * sx / d + vy[tg] * sy / d;
              let pc = PREDP.catchBase + PREDP.catchPerMs * cs + PREDP.angleBonus * ca; if (pc > PREDP.catchMax) pc = PREDP.catchMax; if (pc < 0.05) pc = 0.05;
              const ic = inCover(w, x[tg], y[tg]); if (ic) pc *= COVER.catchMul;   // N3c1: thicket hampers the strike
              if (w.birthsOn && BIRTH.pred.h > 0) { const q = w.preyAlive * w.preyAlive; pc *= q / (q + BIRTH.pred.h * BIRTH.pred.h); }   // N4c3 type-III: rare prey -> no search image, strikes fail more
              w.rollT[i] = w.tick + PREDP.rollCool;
              const hit = rng() < pc;
              if (ic) { w.strikesCover++; if (hit) w.catchesCover++; } else { w.strikesOpen++; if (hit) w.catchesOpen++; }
              if (w.onEvent) w.onEvent({ type: 'strike', a: i, b: tg, t: w.tick, inCover: ic, hit, p: pc });
              if (hit) {
                alive[tg] = 0; w.deathTick[tg] = w.tick; w.killedBy[tg] = i; w.preyAlive--; w.killed++; w.carc[tg] = PREDP.carcass;
                w.target[tg] = -1; w.catches[i]++; w.lastCatch[i] = w.tick; s = EAT; w.target[i] = tg; spf = 0; sprinting = false;
                ev(w, { type: 'catch', a: i, b: tg, x: x[tg], y: y[tg] });
                stLog(w, tg, { type: 'died', cause: 'caught', u: w.uid[i] });
              }
            }
          } else { speed = PREDP.stalkSpeed; spf = 1; if (d < speed * DT) spf = d / (speed * DT); }
        }
      }
      if (w.thirstOn && w.river && (s === SEARCH || s === STALK) && (w.drinking[i] || w.thirst[i] >= THIRST.predSeek)) { s = SEARCH; w.target[i] = -1; t = -1; }   // N3c3: thirst beats stalking (not a running sprint)
      if (w.thirstOn && w.river && s === SEARCH && w.target[i] < 0) {   // N3c3: drink when thirsty, else maybe ambush at the water
        if (w.drinking[i] || w.thirst[i] >= THIRST.predSeek) {
          if (toWater(w, i)) { dx = vx[i] * 0.1; dy = vy[i] * 0.1; spf = 0; drinkTick(w, i); }
          else { w.drinking[i] = 0; dx += w._wx * 2.5; dy += w._wy * 2.5; spf = PREDP.searchSpf * 2; }
        } else {
          w.drinking[i] = 0;
          const hungry = !(w.sate[i] < 1 && w.gut[i] >= w.sate[i] * PREDP.gutCap - 1e-9);
          if ((w.tick + w.uid[i]) % THIRST.ambushEvery === 0) w.ambush[i] = hungry && w.trng() < THIRST.ambushP ? 1 : 0;
          if (hungry && w.ambush[i] && waterDist(w, x[i], y[i]) > THIRST.ambushDist && !toWater(w, i)) { dx += w._wx * 1.5; dy += w._wy * 1.5; }
        }
      } else if (w.thirstOn) w.drinking[i] = 0;
      st[i] = s;
      if (sprinting) { w.stamina[i] -= PREDP.sprintDrain; if (w.stamina[i] < 0) w.stamina[i] = 0; }
      else { w.stamina[i] += PREDP.recover; if (w.stamina[i] > 1) w.stamina[i] = 1; }
    }
    const m = Math.sqrt(dx * dx + dy * dy) || 1;
    vx[i] = dx / m; vy[i] = dy / m;
    let sp = speed * spf * DT;
    if (w.river && waterDist(w, x[i], y[i]) < 0) sp *= RIVER.slow;   // N3c3: wading through the shallow river
    let nx = x[i] + vx[i] * sp, ny = y[i] + vy[i] * sp;
    if (nx < 0) { nx = -nx; vx[i] = -vx[i]; } else if (nx >= WORLD) { nx = 2 * WORLD - nx - 1e-6; vx[i] = -vx[i]; }
    if (ny < 0) { ny = -ny; vy[i] = -vy[i]; } else if (ny >= WORLD) { ny = 2 * WORLD - ny - 1e-6; vy[i] = -vy[i]; }
    x[i] = nx; y[i] = ny;
    if (isPrey) {   // physiology: digest gut -> energy, metabolism, starvation
      const dg = Math.min(PREYP.digest, w.gut[i]);
      w.gut[i] -= dg;
      const gs = w.gSpd[i]; let e = w.energy[i] + dg * PREYP.conv - (PREYP.baseCost + PREYP.moveCost * spf * spf * gs * gs);
      if (e > PREYP.eMax) e = PREYP.eMax;
      w.energy[i] = e;
      if (e <= 0) { w.energy[i] = 0; alive[i] = 0; w.deathTick[i] = w.tick; w.preyAlive--; w.starved++; if (w.birthsOn && w.tick - w.born[i] < BIRTH.prey.mature * TICKS_PER_DAY) w.nbStarved[0]++; w.target[i] = -1; w.carc[i] = PREDP.carcass * 0.3; stLog(w, i, { type: 'died', cause: 'starve' }); }
      else if (w.thirstOn) {
        if (!w.drinking[i]) w.thirst[i] += THIRST.rate * (w.flee[i] > 0 ? THIRST.runMul : 1);
        if (w.thirst[i] >= 1) { w.thirst[i] = 1; alive[i] = 0; w.deathTick[i] = w.tick; w.preyAlive--; w.thirstDeaths[PREY]++; w.target[i] = -1; w.carc[i] = PREDP.carcass * 0.3; ev(w, { type: 'thirst', a: i, x: x[i], y: y[i] }); }
      }
    } else {        // predator physiology
      const dg = Math.min(PREDP.digest, w.gut[i]);
      w.gut[i] -= dg;
      const f = sprinting ? 1 : spf * speed / p.speed;
      let e = w.energy[i] + dg * PREDP.conv - ((w.birthsOn && BIRTH.pred.baseCost > 0 ? BIRTH.pred.baseCost : PREDP.baseCost) + PREDP.moveCost * f * f + (sprinting ? PREDP.sprintCost : 0));
      if (e > PREDP.eMax) e = PREDP.eMax;
      w.energy[i] = e;
      if (e <= 0) { w.energy[i] = 0; alive[i] = 0; w.deathTick[i] = w.tick; w.predAlive--; w.predStarved++; if (w.birthsOn && w.tick - w.born[i] < BIRTH.pred.mature * TICKS_PER_DAY) w.nbStarved[1]++; w.target[i] = -1; ev(w, { type: 'starve', a: i, x: x[i], y: y[i] }); }
      else if (w.thirstOn) {
        if (!w.drinking[i]) w.thirst[i] += THIRST.rate * (sprinting ? THIRST.runMul : st[i] === REST ? THIRST.restMul : 1);
        if (w.thirst[i] >= 1) { w.thirst[i] = 1; alive[i] = 0; w.deathTick[i] = w.tick; w.predAlive--; w.thirstDeaths[PRED]++; w.target[i] = -1; ev(w, { type: 'thirst', a: i, x: x[i], y: y[i] }); }
      }
    }
  }
  if (w.birthsOn) stepBirths(w);   // N4c1
  w.tick++;
  if (w.compactOn && w.tick % COMPACT.every === 0) compact(w);   // N4c2
}

// ---- N4 chunk 2: dead-agent compaction (only with births on; opts.compact false -> never). Every COMPACT.every ticks,
// if >= COMPACT.minDead dead agents are removable (dead, carcass gone, not referenced by any living agent's target/fleeFrom),
// the arrays are packed in place keeping the relative order of survivors -> grid tie-breaks (lower index) and the birth
// loop order are unchanged, so living agents evolve exactly as without compaction (test/n4c2.mjs checks livingHash).
// Index references (predator target; prey target is a plant), fleeFrom, killedBy, parent, events a/b) are remapped; references to removed agents -> -1.
// uid = permanent id (founders 0..n-1, newborns nextUid++) for UI / life stories.
export const COMPACT = { every: 600, minDead: 200 };
export function compact(w) {
  const n = w.n, keep = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (w.alive[i] || w.carc[i] > 0) keep[i] = 1;
  for (let i = 0; i < n; i++) if (w.alive[i]) { const t = w.kind[i] === PRED ? w.target[i] : -1, f = w.fleeFrom[i]; if (t >= 0) keep[t] = 1; if (f >= 0) keep[f] = 1; }   // prey target = plant index
  let dead = 0; for (let i = 0; i < n; i++) if (!keep[i]) dead++;
  if (dead < COMPACT.minDead) return 0;
  const map = new Int32Array(n).fill(-1); let m = 0;
  for (let i = 0; i < n; i++) if (keep[i]) map[i] = m++;
  for (const k of w.agentKeys) { const a = w[k]; for (let i = 0; i < n; i++) if (keep[i] && map[i] !== i) a[map[i]] = a[i]; }
  for (const k of ['fleeFrom', 'killedBy', 'parent']) { const a = w[k]; for (let i = 0; i < m; i++) if (a[i] >= 0) a[i] = map[a[i]]; }
  for (let i = 0; i < m; i++) if (w.kind[i] === PRED && w.target[i] >= 0) w.target[i] = map[w.target[i]];
  const life = []; for (let i = 0; i < n; i++) if (keep[i]) life.push(w.life[i]); w.life = life;
  const story = []; for (let i = 0; i < n; i++) if (keep[i]) story.push(w.story[i]); w.story = story;   // N5c1
  for (const e of w.events) { if (e.a >= 0) e.a = e.a < n ? map[e.a] : -1; if (e.b >= 0) e.b = e.b < n ? map[e.b] : -1; }
  w.n = m; w.compacted += dead; return dead;
}
/** FNV-1a over living agents only (in index order) + plants: equal with and without compaction. */
export function livingHash(w) {
  let h = 0x811c9dc5;
  const mix = v => { for (let b = 0; b < 4; b++) { h ^= (v >>> (b * 8)) & 0xff; h = Math.imul(h, 0x01000193); } };
  mix(w.tick);
  for (let i = 0; i < w.n; i++) if (w.alive[i]) {
    mix(w.uid[i]); mix(Math.round(w.x[i] * 1000) | 0); mix(Math.round(w.y[i] * 1000) | 0); mix(Math.round(w.energy[i] * 1000) | 0);
    mix(Math.round(w.gut[i] * 1000) | 0); mix(w.st[i]); mix(Math.round(w.thirst[i] * 10000) | 0); mix(Math.round(w.gSpd[i] * 1e4) | 0); mix(Math.round(w.sate[i] * 1e4) | 0);
  }
  for (let i = 0; i < w.nPlants; i++) mix(Math.round(w.pe[i] * 10000) | 0);
  return (h >>> 0).toString(16).padStart(8, '0');
}

// FNV-1a 32-bit over tick, positions (1 mm), alive flags, energy/gut (1e-3), predator state (N2c1) and plant energy (1e-4).
export function stateHash(w) {
  let h = 0x811c9dc5;
  const mix = v => { for (let b = 0; b < 4; b++) { h ^= (v >>> (b * 8)) & 0xff; h = Math.imul(h, 0x01000193); } };
  mix(w.tick); if (w.birthsOn) mix(w.n);
  for (let i = 0; i < w.n; i++) {
    mix(Math.round(w.x[i] * 1000) | 0); mix(Math.round(w.y[i] * 1000) | 0);
    mix(w.alive[i]); mix(Math.round(w.energy[i] * 1000) | 0); mix(Math.round(w.gut[i] * 1000) | 0); mix(w.st[i]);
    if (w.thirstOn) mix(Math.round(w.thirst[i] * 10000) | 0);   // N3c3 (absent when thirst is off -> old hashes)
    if (w.birthsOn) { mix(Math.round(w.gSpd[i] * 1e4) | 0); mix(Math.round(w.sate[i] * 1e4) | 0); mix(Math.round(w.restDays[i] * 1e4) | 0); }   // N4c1
  }
  for (let i = 0; i < w.nPlants; i++) mix(Math.round(w.pe[i] * 10000) | 0);
  return (h >>> 0).toString(16).padStart(8, '0');
}

export const day = w => Math.floor(w.tick / TICKS_PER_DAY) + 1;
export function plantBiomass(w) { let s = 0; for (let i = 0; i < w.nPlants; i++) s += w.pe[i]; return s; }
export function meanPreyEnergy(w) {
  let s = 0, c = 0; for (let i = 0; i < w.n; i++) if (w.kind[i] === PREY && w.alive[i]) { s += w.energy[i]; c++; }
  return c ? s / c : 0;
}
export function predCounts(w) {
  const c = [0, 0, 0, 0, 0]; for (let i = 0; i < w.n; i++) if (w.kind[i] === PRED && w.alive[i]) c[w.st[i]]++;
  return c;   // [search, stalk, sprint, eat, rest]
}
