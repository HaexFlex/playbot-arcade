// camera.js — Grand-Strategy Orbital Camera + Heightmap-Raymarch Picking (de-CH / EN, 0 Eszett)

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}

export function lookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

export function multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  }
  return o;
}

export function invert(m) {
  const inv = new Float32Array(16);
  const a = m;
  inv[0] = a[5] * a[10] * a[15] - a[5] * a[11] * a[14] - a[9] * a[6] * a[15] + a[9] * a[7] * a[14] + a[13] * a[6] * a[11] - a[13] * a[7] * a[10];
  inv[4] = -a[4] * a[10] * a[15] + a[4] * a[11] * a[14] + a[8] * a[6] * a[15] - a[8] * a[7] * a[14] - a[12] * a[6] * a[11] + a[12] * a[7] * a[10];
  inv[8] = a[4] * a[9] * a[15] - a[4] * a[11] * a[13] - a[8] * a[5] * a[15] + a[8] * a[7] * a[13] + a[12] * a[5] * a[11] - a[12] * a[7] * a[9];
  inv[12] = -a[4] * a[9] * a[14] + a[4] * a[10] * a[13] + a[8] * a[5] * a[14] - a[8] * a[6] * a[13] - a[12] * a[5] * a[10] + a[12] * a[6] * a[9];
  inv[1] = -a[1] * a[10] * a[15] + a[1] * a[11] * a[14] + a[9] * a[2] * a[15] - a[9] * a[3] * a[14] - a[13] * a[2] * a[11] + a[13] * a[3] * a[10];
  inv[5] = a[0] * a[10] * a[15] - a[0] * a[11] * a[14] - a[8] * a[2] * a[15] + a[8] * a[3] * a[14] + a[12] * a[2] * a[11] - a[12] * a[3] * a[10];
  inv[9] = -a[0] * a[9] * a[15] + a[0] * a[11] * a[13] + a[8] * a[1] * a[15] - a[8] * a[3] * a[13] - a[12] * a[1] * a[11] + a[12] * a[3] * a[9];
  inv[13] = a[0] * a[9] * a[14] - a[0] * a[10] * a[13] - a[8] * a[1] * a[14] + a[8] * a[2] * a[13] + a[12] * a[1] * a[10] - a[12] * a[2] * a[9];
  inv[2] = a[1] * a[6] * a[15] - a[1] * a[7] * a[14] - a[5] * a[2] * a[15] + a[5] * a[3] * a[14] + a[13] * a[2] * a[7] - a[13] * a[3] * a[6];
  inv[6] = -a[0] * a[6] * a[15] + a[0] * a[7] * a[14] + a[4] * a[2] * a[15] - a[4] * a[3] * a[14] - a[12] * a[2] * a[7] + a[12] * a[3] * a[6];
  inv[10] = a[0] * a[5] * a[15] - a[0] * a[7] * a[13] - a[4] * a[1] * a[15] + a[4] * a[3] * a[13] + a[12] * a[1] * a[7] - a[12] * a[3] * a[5];
  inv[14] = -a[0] * a[5] * a[14] + a[0] * a[6] * a[13] + a[4] * a[1] * a[14] - a[4] * a[2] * a[13] - a[12] * a[1] * a[6] + a[12] * a[2] * a[5];
  inv[3] = -a[1] * a[6] * a[11] + a[1] * a[7] * a[10] + a[5] * a[2] * a[11] - a[5] * a[3] * a[10] - a[9] * a[2] * a[7] + a[9] * a[3] * a[6];
  inv[7] = a[0] * a[6] * a[11] - a[0] * a[7] * a[10] - a[4] * a[2] * a[11] + a[4] * a[3] * a[10] + a[8] * a[2] * a[7] - a[8] * a[3] * a[6];
  inv[11] = -a[0] * a[5] * a[11] + a[0] * a[7] * a[9] + a[4] * a[1] * a[11] - a[4] * a[3] * a[9] - a[8] * a[1] * a[7] + a[8] * a[3] * a[5];
  inv[15] = a[0] * a[5] * a[10] - a[0] * a[6] * a[9] - a[4] * a[1] * a[10] + a[4] * a[2] * a[9] + a[8] * a[1] * a[6] - a[8] * a[2] * a[5];
  let det = a[0] * inv[0] + a[1] * inv[4] + a[2] * inv[8] + a[3] * inv[12];
  if (!det) return inv;
  det = 1 / det;
  for (let i = 0; i < 16; i++) inv[i] *= det;
  return inv;
}

export function projectPoint(m, p) {
  const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
  const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
  const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
  if (w <= 0) return null;
  return [x / w, y / w, w];
}

export class OrbitalCamera {
  constructor(opts = {}) {
    this.fov = (opts.fov ?? 38) * Math.PI / 180;
    this.minDist = opts.minDist ?? 12;
    this.maxDist = opts.maxDist ?? 440;
    this.minPitch = (opts.minPitch ?? 24) * Math.PI / 180;
    this.maxPitch = (opts.maxPitch ?? 80) * Math.PI / 180;
    this.bounds = opts.bounds ?? 125;
    this.target = { x: 0, z: 0 };
    this.dist = 310;
    this.yaw = 0;
    this.pitch = 56 * Math.PI / 180;
    this.goal = { x: 0, z: 0, dist: 310, yaw: 0, pitch: this.pitch };
    this.targetY = 0;
    this.view = new Float32Array(16);
    this.proj = new Float32Array(16);
    this.viewProj = new Float32Array(16);
    this.invViewProj = new Float32Array(16);
    this.eye = [0, 0, 0];
    this.aspect = 1;
    this.enabled = true;
  }

  setState(s, immediate = false) {
    if (this.flight10) this.cancelFlight10();
    const g = this.goal;
    if (s.targetX !== undefined) g.x = s.targetX;
    if (s.targetZ !== undefined) g.z = s.targetZ;
    if (s.distance !== undefined) g.dist = s.distance;
    if (s.yaw !== undefined) g.yaw = s.yaw * Math.PI / 180;
    if (s.pitch !== undefined) g.pitch = s.pitch * Math.PI / 180;
    this.clampGoal();
    if (immediate) {
      this.target.x = g.x;
      this.target.z = g.z;
      this.dist = g.dist;
      this.yaw = g.yaw;
      this.pitch = g.pitch;
    }
  }

  getState() {
    return {
      targetX: this.target.x,
      targetZ: this.target.z,
      distance: this.dist,
      yaw: this.yaw * 180 / Math.PI,
      pitch: this.pitch * 180 / Math.PI,
    };
  }

  clampGoal() {
    const g = this.goal;
    g.dist = clamp(g.dist, this.minDist, this.maxDist);
    g.pitch = clamp(g.pitch, this.minPitch, this.maxPitch);
    g.x = clamp(g.x, -this.bounds, this.bounds);
    g.z = clamp(g.z, -this.bounds, this.bounds);
  }

  pan(dxScreen, dyScreen, viewportH) {
    const k = (2 * this.dist * Math.tan(this.fov / 2)) / Math.max(1, viewportH);
    const fwd = [-Math.sin(this.yaw), -Math.cos(this.yaw)];
    const right = [Math.cos(this.yaw), -Math.sin(this.yaw)];
    const mx = -dxScreen * k;
    const my = dyScreen * k / Math.max(0.35, Math.sin(this.pitch));
    this.cancelAnimation();
    this.goal.x += right[0] * mx + fwd[0] * my;
    this.goal.z += right[1] * mx + fwd[1] * my;
    this.clampGoal();
  }

  zoom(delta) {
    this.cancelAnimation();
    this.goal.dist *= Math.exp(delta);
    this.clampGoal();
  }

  rotate(dx, dy) {
    this.cancelAnimation();
    this.goal.yaw -= dx * 0.0055;
    this.goal.pitch += dy * 0.0045;
    this.clampGoal();
  }

  // Phase 2: zeitgesteuerte Kamerafahrt mit kubischem Ease-out (Standard 350 ms)
  animateTo(s, durationMs = 350) {
    if (this.flight10) this.cancelFlight10();
    const from = { x: this.target.x, z: this.target.z, dist: this.dist, yaw: this.yaw, pitch: this.pitch };
    this.setState(s, false);
    if (!(durationMs > 0)) {
      this.setState({}, true);
      this.anim = null;
      return;
    }
    const g = this.goal;
    let dyaw = g.yaw - from.yaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    this.anim = { from, to: { x: g.x, z: g.z, dist: g.dist, yaw: from.yaw + dyaw, pitch: g.pitch }, t0: performance.now(), dur: durationMs };
  }

  cancelAnimation() {
    if (this.flight10) this.cancelFlight10(); // Phase 10: Nutzer-Eingabe bricht die Bookmark-Fahrt ab
    if (!this.anim) return;
    this.anim = null;
    this.goal.x = this.target.x; this.goal.z = this.target.z; this.goal.dist = this.dist; this.goal.yaw = this.yaw; this.goal.pitch = this.pitch;
  }

  update(dt, keys, viewportH) {
    if (keys) {
      const sp = 1.0 * dt * Math.max(300, viewportH) * 0.85;
      let dx = 0, dy = 0;
      if (keys.KeyW || keys.ArrowUp) dy -= sp;
      if (keys.KeyS || keys.ArrowDown) dy += sp;
      if (keys.KeyA || keys.ArrowLeft) dx -= sp;
      if (keys.KeyD || keys.ArrowRight) dx += sp;
      if (dx || dy) { this.cancelAnimation(); this.pan(-dx, -dy, viewportH); }
      if (keys.KeyQ) this.goal.yaw += dt * 1.2;
      if (keys.KeyE) this.goal.yaw -= dt * 1.2;
    }
    if (this.flight10) { this._updateFlight10(); return; } // Phase 10
    if (this.anim) {
      const A = this.anim;
      const u = Math.min(1, (performance.now() - A.t0) / A.dur);
      const e = 1 - Math.pow(1 - u, 3);
      this.target.x = A.from.x + (A.to.x - A.from.x) * e;
      this.target.z = A.from.z + (A.to.z - A.from.z) * e;
      this.dist = Math.exp(Math.log(A.from.dist) + (Math.log(A.to.dist) - Math.log(A.from.dist)) * e);
      this.yaw = A.from.yaw + (A.to.yaw - A.from.yaw) * e;
      this.pitch = A.from.pitch + (A.to.pitch - A.from.pitch) * e;
      if (u >= 1) this.anim = null;
      return;
    }
    const a = 1 - Math.exp(-dt * 11);
    const g = this.goal;
    this.target.x += (g.x - this.target.x) * a;
    this.target.z += (g.z - this.target.z) * a;
    this.dist = Math.exp(Math.log(this.dist) + (Math.log(g.dist) - Math.log(this.dist)) * a);
    let dyaw = g.yaw - this.yaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    this.yaw += dyaw * a;
    this.pitch += (g.pitch - this.pitch) * a;
  }

  // ---------------- Phase 10: Kamera-Kino (kubisch ease-in-out, zeitbasiert)
  /** Startet eine zeitgesteuerte Fahrt zur Pose (Grad fuer yaw/pitch). */
  startFlight10(to, durationMs) {
    const from = { x: this.target.x, z: this.target.z, dist: this.dist, yaw: this.yaw, pitch: this.pitch };
    this.anim = null;
    const fin = (v, d) => (v !== undefined && v !== null && isFinite(+v) ? +v : d);
    const g = {
      x: clamp(fin(to.targetX, from.x), -this.bounds, this.bounds),
      z: clamp(fin(to.targetZ, from.z), -this.bounds, this.bounds),
      dist: clamp(fin(to.distance, from.dist), this.minDist, this.maxDist),
      yaw: fin(to.yaw, from.yaw * 180 / Math.PI) * Math.PI / 180,
      pitch: clamp(fin(to.pitch, from.pitch * 180 / Math.PI) * Math.PI / 180, this.minPitch, this.maxPitch),
    };
    let dyaw = g.yaw - from.yaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw)); // kuerzester Winkelweg
    g.yaw = from.yaw + dyaw;
    const dur = isFinite(+durationMs) ? Math.max(0, +durationMs) : 900;
    this.goal.x = from.x; this.goal.z = from.z; this.goal.dist = from.dist; this.goal.yaw = from.yaw; this.goal.pitch = from.pitch;
    if (dur <= 0) {
      this.flight10 = null;
      this.target.x = g.x; this.target.z = g.z; this.dist = g.dist; this.yaw = g.yaw; this.pitch = g.pitch;
      this.goal.x = g.x; this.goal.z = g.z; this.goal.dist = g.dist; this.goal.yaw = g.yaw; this.goal.pitch = g.pitch;
      return;
    }
    this.flight10 = { from, to: g, t0: performance.now(), dur };
  }

  cancelFlight10() {
    if (!this.flight10) return;
    this.flight10 = null;
    this.goal.x = this.target.x; this.goal.z = this.target.z; this.goal.dist = this.dist; this.goal.yaw = this.yaw; this.goal.pitch = this.pitch;
  }

  flightProgress10() {
    const F = this.flight10;
    if (!F) return 1;
    return Math.min(1, (performance.now() - F.t0) / F.dur);
  }

  _updateFlight10() {
    const F = this.flight10;
    if (!F) return;
    const u = Math.min(1, (performance.now() - F.t0) / F.dur);
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    this.target.x = F.from.x + (F.to.x - F.from.x) * e;
    this.target.z = F.from.z + (F.to.z - F.from.z) * e;
    this.dist = Math.exp(Math.log(F.from.dist) + (Math.log(F.to.dist) - Math.log(F.from.dist)) * e);
    this.yaw = F.from.yaw + (F.to.yaw - F.from.yaw) * e;
    this.pitch = F.from.pitch + (F.to.pitch - F.from.pitch) * e;
    this.goal.x = this.target.x; this.goal.z = this.target.z; this.goal.dist = this.dist; this.goal.yaw = this.yaw; this.goal.pitch = this.pitch;
    if (u >= 1) {
      this.flight10 = null;
      this.target.x = F.to.x; this.target.z = F.to.z; this.dist = F.to.dist; this.yaw = F.to.yaw; this.pitch = F.to.pitch;
      this.goal.x = F.to.x; this.goal.z = F.to.z; this.goal.dist = F.to.dist; this.goal.yaw = F.to.yaw; this.goal.pitch = F.to.pitch;
    }
  }

  updateMatrices(aspect, groundY) {
    this.aspect = aspect;
    this.targetY += ((groundY ?? 0) - this.targetY) * 0.15;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    this.eye = [
      this.target.x + this.dist * cp * Math.sin(this.yaw),
      this.targetY + this.dist * sp,
      this.target.z + this.dist * cp * Math.cos(this.yaw),
    ];
    const far = this.dist * 4 + 900;
    const near = Math.max(0.3, this.dist * 0.02);
    this.view = lookAt(this.eye, [this.target.x, this.targetY, this.target.z], [0, 1, 0]);
    this.proj = perspective(this.fov, aspect, near, far);
    this.viewProj = multiply(this.proj, this.view);
    this.invViewProj = invert(this.viewProj);
  }

  rayFromNdc(nx, ny) {
    const m = this.invViewProj;
    const un = (z) => {
      const x = m[0] * nx + m[4] * ny + m[8] * z + m[12];
      const y = m[1] * nx + m[5] * ny + m[9] * z + m[13];
      const zz = m[2] * nx + m[6] * ny + m[10] * z + m[14];
      const w = m[3] * nx + m[7] * ny + m[11] * z + m[15];
      return [x / w, y / w, zz / w];
    };
    const p0 = un(-1), p1 = un(1);
    let dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
    const l = Math.hypot(dx, dy, dz) || 1;
    return { origin: this.eye.slice(), dir: [dx / l, dy / l, dz / l] };
  }
}

// Polish (Chunk 64): Overview-Distanz an die Viewport-Aspect-Ratio anpassen.
// Schmale Viewports (z. B. 1280x800 mit offenen Seitenpanels) zeigen die Insel sonst
// so breit, dass die Küstenlinie an die Seitenpanels stösst.
export const OVERVIEW_BASE_DISTANCE = 315;
export const OVERVIEW_REF_ASPECT = 1.36;
export const OVERVIEW_MARGIN = 1.0;

export function overviewDistanceForAspect(aspect, opts = {}) {
  const base = opts.base ?? OVERVIEW_BASE_DISTANCE;
  const ref = opts.refAspect ?? OVERVIEW_REF_ASPECT;
  const margin = opts.margin ?? OVERVIEW_MARGIN;
  const a = Number.isFinite(aspect) && aspect > 0.05 ? aspect : ref;
  const scale = Math.max(1, ref / a);
  return base * scale * margin;
}

export function raymarchHeight(ray, heightFn, opts = {}) {
  const maxT = opts.maxT ?? 2000;
  const o = ray.origin, d = ray.dir;
  let t = 0;
  const maxH = opts.maxH ?? 60;
  if (o[1] > maxH && d[1] < 0) t = (o[1] - maxH) / -d[1];
  let prevT = t;
  let prevDiff = o[1] + d[1] * t - heightFn(o[0] + d[0] * t, o[2] + d[2] * t);
  const step = opts.step ?? 0.6;
  for (let i = 0; i < 4000 && t < maxT; i++) {
    t += step * Math.max(0.35, t * 0.004);
    const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t;
    const diff = y - heightFn(x, z);
    if (diff <= 0 && prevDiff > 0) {
      let a = prevT, b = t;
      for (let k = 0; k < 18; k++) {
        const m = (a + b) * 0.5;
        const dm = o[1] + d[1] * m - heightFn(o[0] + d[0] * m, o[2] + d[2] * m);
        if (dm > 0) a = m; else b = m;
      }
      const m = (a + b) * 0.5;
      return { x: o[0] + d[0] * m, y: o[1] + d[1] * m, z: o[2] + d[2] * m, t: m };
    }
    prevDiff = diff;
    prevT = t;
    if (y < -40) break;
  }
  return null;
}

export function rayPlane(ray, level) {
  const d = ray.dir[1];
  if (Math.abs(d) < 1e-6) return null;
  const t = (level - ray.origin[1]) / d;
  if (t < 0) return null;
  return { x: ray.origin[0] + ray.dir[0] * t, y: level, z: ray.origin[2] + ray.dir[2] * t, t };
}
