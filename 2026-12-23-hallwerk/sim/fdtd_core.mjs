/**
 * Hallwerk — 2D Staggered-Grid Acoustic FDTD Solver (Pure ES Module, Browser + Node)
 * Numerical-parity mirror (<= 1e-12) of sim/fdtd_core.c (double-precision Float64Array Yee grid).
 */

export const MAT_AIR   = 0;
export const MAT_RIGID = 1;
export const MAT_ABS   = 2;
export const MAT_PML   = 3;

export function alphaToZeta(alpha) {
  if (alpha <= 0.0) return 1e9;
  if (alpha >= 0.9999) return 1.0;
  const R = Math.sqrt(1.0 - alpha);
  return (1.0 + R) / (1.0 - R);
}

export function ricker(t, t0, f0) {
  const a = Math.PI * f0 * (t - t0);
  const a2 = a * a;
  return (1.0 - 2.0 * a2) * Math.exp(-a2);
}

export class FdtdGrid {
  constructor(nx, ny, dx = 0.05, courant = 0.65) {
    if (!(courant > 0.0 && courant < 0.70)) {
      throw new RangeError(`CFL violation: courant=${courant} must be in (0, 0.70)`);
    }
    this.nx = nx;
    this.ny = ny;
    this.dx = dx;
    this.c = 343.0;
    this.rho = 1.225;
    this.courant = courant;
    this.dt = (courant * dx) / this.c;

    const np = nx * ny;
    const nu = (nx + 1) * ny;
    const nv = nx * (ny + 1);

    this.mat = new Uint8Array(np);
    this.zeta = new Float64Array(np).fill(1e9);
    this.dampP = new Float64Array(np);
    this.dampU = new Float64Array(nu);
    this.dampV = new Float64Array(nv);
    this.p = new Float64Array(np);
    this.u = new Float64Array(nu);
    this.v = new Float64Array(nv);
  }

  setupPml(pmlWidth, sigmaMax = 3500.0) {
    const { nx, ny, mat, dampP, dampU, dampV } = this;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        let dxPml = 0.0, dyPml = 0.0;
        if (i < pmlWidth) dxPml = (pmlWidth - i) / pmlWidth;
        else if (i >= nx - pmlWidth) dxPml = (i - (nx - 1 - pmlWidth)) / pmlWidth;
        if (j < pmlWidth) dyPml = (pmlWidth - j) / pmlWidth;
        else if (j >= ny - pmlWidth) dyPml = (j - (ny - 1 - pmlWidth)) / pmlWidth;
        const s = sigmaMax * (dxPml * dxPml * dxPml + dyPml * dyPml * dyPml);
        if (s > 0.0) {
          mat[j * nx + i] = MAT_PML;
          dampP[j * nx + i] = s;
        }
      }
    }
    for (let j = 0; j < ny; j++) {
      for (let i = 1; i < nx; i++) {
        dampU[j * (nx + 1) + i] = 0.5 * (dampP[j * nx + (i - 1)] + dampP[j * nx + i]);
      }
    }
    for (let j = 1; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        dampV[j * nx + i] = 0.5 * (dampP[(j - 1) * nx + i] + dampP[j * nx + i]);
      }
    }
  }

  step(srcX = -1, srcY = -1, srcVal = 0.0) {
    const { nx, ny, dt, dx, c, rho, courant: S, mat, zeta, dampP, dampU, dampV, p, u, v } = this;
    const dtOverRhoDx = dt / (rho * dx);
    const kDtOverDx = (rho * c * c * dt) / dx;

    // 1. x-velocity u
    for (let j = 0; j < ny; j++) {
      const rowP = j * nx;
      const rowU = j * (nx + 1);
      for (let i = 1; i < nx; i++) {
        const ml = mat[rowP + i - 1];
        const mr = mat[rowP + i];
        const idxU = rowU + i;
        if ((ml === MAT_AIR || ml === MAT_PML) && (mr === MAT_AIR || mr === MAT_PML)) {
          const sig = dampU[idxU] * dt;
          if (sig === 0.0) {
            u[idxU] -= dtOverRhoDx * (p[rowP + i] - p[rowP + i - 1]);
          } else {
            const a = 0.5 * sig;
            u[idxU] = ((1.0 - a) * u[idxU] - dtOverRhoDx * (p[rowP + i] - p[rowP + i - 1])) / (1.0 + a);
          }
        } else if ((ml === MAT_AIR || ml === MAT_PML) && mr === MAT_ABS) {
          const beta = zeta[rowP + i] * S;
          u[idxU] = ((1.0 - beta) * u[idxU] + 2.0 * dtOverRhoDx * p[rowP + i - 1]) / (1.0 + beta);
        } else if (ml === MAT_ABS && (mr === MAT_AIR || mr === MAT_PML)) {
          const beta = zeta[rowP + i - 1] * S;
          u[idxU] = ((1.0 - beta) * u[idxU] - 2.0 * dtOverRhoDx * p[rowP + i]) / (1.0 + beta);
        } else {
          u[idxU] = 0.0;
        }
      }
    }

    // 2. y-velocity v
    for (let j = 1; j < ny; j++) {
      const rowB = (j - 1) * nx;
      const rowT = j * nx;
      for (let i = 0; i < nx; i++) {
        const mb = mat[rowB + i];
        const mt = mat[rowT + i];
        const idxV = rowT + i;
        if ((mb === MAT_AIR || mb === MAT_PML) && (mt === MAT_AIR || mt === MAT_PML)) {
          const sig = dampV[idxV] * dt;
          if (sig === 0.0) {
            v[idxV] -= dtOverRhoDx * (p[rowT + i] - p[rowB + i]);
          } else {
            const a = 0.5 * sig;
            v[idxV] = ((1.0 - a) * v[idxV] - dtOverRhoDx * (p[rowT + i] - p[rowB + i])) / (1.0 + a);
          }
        } else if ((mb === MAT_AIR || mb === MAT_PML) && mt === MAT_ABS) {
          const beta = zeta[rowT + i] * S;
          v[idxV] = ((1.0 - beta) * v[idxV] + 2.0 * dtOverRhoDx * p[rowB + i]) / (1.0 + beta);
        } else if (mb === MAT_ABS && (mt === MAT_AIR || mt === MAT_PML)) {
          const beta = zeta[rowB + i] * S;
          v[idxV] = ((1.0 - beta) * v[idxV] - 2.0 * dtOverRhoDx * p[rowT + i]) / (1.0 + beta);
        } else {
          v[idxV] = 0.0;
        }
      }
    }

    // 3. pressure p
    for (let j = 0; j < ny; j++) {
      const rowP = j * nx;
      const rowU = j * (nx + 1);
      const rowVb = j * nx;
      const rowVt = (j + 1) * nx;
      for (let i = 0; i < nx; i++) {
        const m = mat[rowP + i];
        if (m !== MAT_AIR && m !== MAT_PML) {
          p[rowP + i] = 0.0;
          continue;
        }
        const div = (u[rowU + i + 1] - u[rowU + i]) + (v[rowVt + i] - v[rowVb + i]);
        const sig = dampP[rowP + i] * dt;
        if (sig === 0.0) {
          p[rowP + i] -= kDtOverDx * div;
        } else {
          const a = 0.5 * sig;
          p[rowP + i] = ((1.0 - a) * p[rowP + i] - kDtOverDx * div) / (1.0 + a);
        }
      }
    }

    // 4. soft source
    if (srcVal !== 0.0 && srcX >= 0 && srcX < nx && srcY >= 0 && srcY < ny) {
      p[srcY * nx + srcX] += srcVal;
    }
  }
}
