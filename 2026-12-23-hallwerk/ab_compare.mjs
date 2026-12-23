/**
 * Hallwerk — A/B Room Comparison & Floorplan Undo Stack (Phase 3d)
 * Pure ESM, zero dependencies, EN & de-CH (0 Eszett).
 */

export function createUndoStack(maxDepth = 20) {
  const stack = [];
  return {
    push(grid, source, receiver) {
      if (!grid || !grid.mat || !grid.zeta) return;
      stack.push({
        nx: grid.nx,
        ny: grid.ny,
        mat: new Uint8Array(grid.mat),
        zeta: new Float64Array(grid.zeta),
        source: { x: source.x, y: source.y },
        receiver: { x: receiver.x, y: receiver.y },
      });
      if (stack.length > maxDepth) stack.shift();
    },
    pop() {
      return stack.length > 0 ? stack.pop() : null;
    },
    clear() {
      stack.length = 0;
    },
    size() {
      return stack.length;
    },
    canUndo() {
      return stack.length > 0;
    },
  };
}

export function createAbSnapshot(rirResult, meta = {}) {
  if (!rirResult || !rirResult.rir || !rirResult.iso3382) return null;
  const iso = rirResult.iso3382;
  const curve = iso.curve
    ? {
        tMs: iso.curve.tMs ? Float64Array.from(iso.curve.tMs) : null,
        edcDb: iso.curve.edcDb ? Float64Array.from(iso.curve.edcDb) : null,
      }
    : null;
  return {
    label: meta.label || "A",
    presetId: meta.presetId || null,
    fs: rirResult.fs,
    dx: rirResult.dx,
    steps: rirResult.steps,
    rir: Float64Array.from(rirResult.rir),
    iso3382: {
      edt: iso.edt ?? null,
      t20: iso.t20 ?? null,
      t30: iso.t30 ?? null,
      c80: iso.c80 ?? null,
      c50: iso.c50 ?? null,
      d50: iso.d50 ?? null,
      ts: iso.ts ?? null,
      curve,
    },
    sabineEyring: rirResult.sabineEyring ? { ...rirResult.sabineEyring } : null,
    geometry: rirResult.geometry ? { ...rirResult.geometry } : null,
  };
}

function diffOrNull(b, a) {
  if (b == null || a == null || !Number.isFinite(b) || !Number.isFinite(a)) return null;
  return b - a;
}

export function computeMetricDeltas(refA, curB) {
  if (!refA || !refA.iso3382 || !curB || !curB.iso3382) return null;
  const a = refA.iso3382;
  const b = curB.iso3382;
  return {
    edt: diffOrNull(b.edt, a.edt),
    t20: diffOrNull(b.t20, a.t20),
    t30: diffOrNull(b.t30, a.t30),
    c80: diffOrNull(b.c80, a.c80),
    c50: diffOrNull(b.c50, a.c50),
    d50: diffOrNull(b.d50, a.d50),
    ts: diffOrNull(b.ts, a.ts),
  };
}

export function formatDelta(val, digits = 2, unit = "", lang = "de") {
  if (val == null || !Number.isFinite(val)) return null;
  const eps = Math.pow(10, -(digits + 1));
  const abs = Math.abs(val) < eps ? 0 : Math.abs(val);
  let numStr = abs.toFixed(digits);
  if (lang === "de") numStr = numStr.replace(".", ",");
  const sign = abs === 0 ? "±" : val > 0 ? "+" : "\u2212";
  const cls = abs === 0 ? "zero" : val > 0 ? "pos" : "neg";
  const suffix = unit ? " " + unit : "";
  return { text: "Δ " + sign + numStr + suffix, cls };
}
