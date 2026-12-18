// N6c2 "replay last hunt" ring buffer — viewer side only. Reads the live world (typed arrays are copied, never written),
// never calls step() and never touches the sim RNG, so sim.js stays byte-identical and every hash is unchanged.
//
// Recording: every STEP ticks a compact display snapshot is stored in a ring of CAP snapshots (~CAP*STEP ticks).
// A snapshot holds what render.js draws for the agents (kind, alive, position, heading, state, flee, stamina, death tick,
// carcass) plus the plant energy; terrain (plant positions, river, thickets) is static and shared by reference.
// Latch: when a catch happens, the frames from PRE ticks before the catch are copied into a pending clip; recording
// continues into the clip until POST ticks after the catch (meal ~137 ticks) or until the hunter starts resting (+TAIL),
// then the clip becomes "the last hunt".

export const RP = { STEP: 2, CAP: 150, PRE: 170, POST: 60, REST_TAIL: 40, MAX_POST: 420 };

// display copy of the live world at this moment (reads only)
export function captureFrame(w, catches) {
  const n = w.n;
  const f = { tick: w.tick, n, kind: w.kind.slice(0, n), alive: w.alive.slice(0, n), x: w.x.slice(0, n), y: w.y.slice(0, n),
    vx: w.vx.slice(0, n), vy: w.vy.slice(0, n), st: w.st.slice(0, n), flee: w.flee.slice(0, n), stamina: w.stamina.slice(0, n),
    deathTick: w.deathTick.slice(0, n), carc: w.carc.slice(0, n), uid: w.uid.slice(0, n), pe: new Float32Array(w.pe),
    events: catches.slice() };
  return f;
}
// hunter index inside a frame for a permanent uid (-1 if not in that frame)
export function frameIdx(f, uid) { if (uid < 0) return -1; for (let i = 0; i < f.n; i++) if (f.uid[i] === uid) return i; return -1; }

// a world-shaped object for render.js / light() / predSight(): static terrain from the live world, agents from the frame.
// The live world object itself is never modified.
export function frameWorld(w, f) {
  return { tick: f.tick, n: f.n, kind: f.kind, alive: f.alive, x: f.x, y: f.y, vx: f.vx, vy: f.vy, st: f.st, flee: f.flee,
    stamina: f.stamina, deathTick: f.deathTick, carc: f.carc, uid: f.uid, pe: f.pe, events: f.events,
    nPlants: w.nPlants, px: w.px, py: w.py, river: w.river, coverPatches: w.coverPatches, nightOn: w.nightOn, thirstOn: false };
}

export function createReplay() {
  const ring = [];                 // ring[0] = oldest
  let lastRec = -1e9;
  const catches = [];              // recent catch events {t, x, y} for the catch flash (read from w.events, not via hooks)
  const seenCatch = new Set();
  let pendings = [], clip = null;   // several catches can be close together: each gets its own clip
  const pb = { active: false, pos: 0, playing: true, acc: 0 };

  function noteCatches(w) {
    const fresh = [];
    for (const e of w.events) {
      if (e.type !== 'catch') continue;
      const key = `${e.t}|${e.ua}|${e.ub}`;
      if (seenCatch.has(key)) continue;
      seenCatch.add(key); catches.push({ type: 'catch', t: e.t, x: e.x, y: e.y }); fresh.push(e);
    }
    while (catches.length && w.tick - catches[0].t > 60) catches.shift();
    if (seenCatch.size > 400) { seenCatch.clear(); for (const e of w.events) if (e.type === 'catch') seenCatch.add(`${e.t}|${e.ua}|${e.ub}`); }
    return fresh;
  }
  function record(w, force) {
    if (!force && w.tick - lastRec < RP.STEP) return;
    lastRec = w.tick;
    const f = captureFrame(w, catches);
    ring.push(f); if (ring.length > RP.CAP) ring.shift();
    if (pendings.length) { for (const p of pendings) p.frames.push(f); checkDone(w); }
  }
  function hunterResting(w, uid) { const i = frameIdx({ n: w.n, uid: w.uid }, uid); return i >= 0 && (!w.alive[i] || w.st[i] === 4); }
  // clip ends POST ticks after the catch at the earliest; once the hunter rests, TAIL more ticks (rest transition visible);
  // capped at MAX_POST ticks after the catch
  function checkDone(w) {
    const keep = [];
    for (const p of pendings) {
      const since = w.tick - p.catchTick;
      if (since >= RP.POST) {
        if (hunterResting(w, p.hunter) && p.restAt < 0) p.restAt = w.tick;
        if (since >= RP.MAX_POST || (p.restAt >= 0 && w.tick - p.restAt >= RP.REST_TAIL)) { finish(p); continue; }
      }
      keep.push(p);
    }
    pendings = keep;
  }
  function finish(p) {
    if (p.frames.length >= 2 && (!clip || p.catchTick >= clip.catchTick)) clip = { frames: p.frames, catchTick: p.catchTick, hunter: p.hunter, prey: p.prey, catchIdx: p.frames.findIndex(f => f.tick > p.catchTick) };
  }
  function startClip(e) {
    const from = e.t - RP.PRE;
    pendings.push({ frames: ring.filter(f => f.tick >= from), catchTick: e.t, hunter: e.ua ?? -1, prey: e.ub ?? -1, restAt: -1 });
    if (pendings.length > 6) pendings.shift();
  }
  return {
    // call after every live step (and once after the pre-run)
    afterStep(w) {
      const fresh = noteCatches(w);
      for (const e of fresh) { record(w, true); startClip(e); }
      record(w, false);
    },
    get hasClip() { return !!clip; },
    get clip() { return clip; },
    get pending() { return pendings.map(p => ({ catchTick: p.catchTick, frames: p.frames.length })); },
    get ringLen() { return ring.length; },
    get active() { return pb.active; },
    get pos() { return pb.pos; },
    get playing() { return pb.playing; },
    start() { if (!clip) return false; pb.active = true; pb.pos = 0; pb.playing = true; pb.acc = 0; return true; },
    exit() { pb.active = false; pb.acc = 0; },
    setPlaying(v) { pb.playing = !!v; pb.acc = 0; },
    seek(i) { if (!clip) return; pb.pos = Math.max(0, Math.min(clip.frames.length - 1, Math.round(i))); pb.acc = 0; },
    restart() { pb.pos = 0; pb.playing = true; pb.acc = 0; },
    // advance playback by `ticks` replay ticks; stops (paused) at the end
    advance(ticks) {
      if (!pb.active || !clip || !pb.playing) return;
      pb.acc += ticks;
      while (pb.acc >= RP.STEP) { pb.acc -= RP.STEP; if (pb.pos < clip.frames.length - 1) pb.pos++; else { pb.playing = false; pb.acc = 0; break; } }
    },
    frame() { return clip ? clip.frames[Math.min(pb.pos, clip.frames.length - 1)] : null; },
  };
}
