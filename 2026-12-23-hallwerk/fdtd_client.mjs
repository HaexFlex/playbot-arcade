/**
 * Hallwerk — Browser Client for the 2D-FDTD Web Worker (Phase 3a, Auflage 3)
 * Provides Promise-based RIR runs with progress callbacks, instant cancellation,
 * and live wavefield stepping without blocking the UI thread.
 */

export class FdtdWorkerClient {
  constructor(workerUrl = new URL("./fdtd_worker.mjs", import.meta.url)) {
    this.workerUrl = workerUrl;
    this.worker = new Worker(workerUrl, { type: "module" });
    this._nextJobId = 1;
    this._pendingRir = new Map();
    this._pendingSingle = new Map();

    this.worker.onmessage = (ev) => this._onMessage(ev.data);
    this.worker.onerror = (err) => {
      const msg = err && err.message ? err.message : "worker_error";
      for (const [, p] of this._pendingRir) p.reject(new Error(msg));
      this._pendingRir.clear();
      for (const [, p] of this._pendingSingle) p.reject(new Error(msg));
      this._pendingSingle.clear();
    };
  }

  _onMessage(msg) {
    if (!msg || typeof msg.type !== "string") return;
    const jobId = msg.jobId;

    if (msg.type === "progress" || msg.type === "field_progress" || msg.type === "tr_progress") {
      const p = this._pendingRir.get(jobId);
      if (p && p.onProgress) p.onProgress(msg);
      return;
    }
    if (msg.type === "done" || msg.type === "field_done" || msg.type === "tr_done") {
      const p = this._pendingRir.get(jobId);
      if (p) {
        this._pendingRir.delete(jobId);
        p.resolve(msg);
      }
      return;
    }
    if (msg.type === "cancelled") {
      const p = this._pendingRir.get(jobId);
      if (p) {
        this._pendingRir.delete(jobId);
        p.resolve({ ...msg, cancelled: true });
      }
      return;
    }
    if (msg.type === "live_ready" || msg.type === "frame" || msg.type === "pong") {
      const p = this._pendingSingle.get(jobId);
      if (p) {
        this._pendingSingle.delete(jobId);
        p.resolve(msg);
      }
      return;
    }
    if (msg.type === "error") {
      const err = new Error(msg.error || "fdtd_worker_error");
      const pr = this._pendingRir.get(jobId);
      if (pr) {
        this._pendingRir.delete(jobId);
        pr.reject(err);
      }
      const ps = this._pendingSingle.get(jobId);
      if (ps) {
        this._pendingSingle.delete(jobId);
        ps.reject(err);
      }
    }
  }

  runRir(params, { onProgress = null } = {}) {
    const jobId = this._nextJobId++;
    const promise = new Promise((resolve, reject) => {
      this._pendingRir.set(jobId, { resolve, reject, onProgress });
    });
    this.worker.postMessage({ type: "run_rir", jobId, ...params });
    return {
      jobId,
      promise,
      cancel: () => this.cancel(jobId),
    };
  }

  runFieldMap(params, { onProgress = null } = {}) {
    const jobId = this._nextJobId++;
    const promise = new Promise((resolve, reject) => {
      this._pendingRir.set(jobId, { resolve, reject, onProgress });
    });
    this.worker.postMessage({ type: "run_field_map", jobId, ...params });
    return { jobId, promise };
  }

  runTimeReversal(params, { onProgress = null } = {}) {
    const jobId = this._nextJobId++;
    const promise = new Promise((resolve, reject) => {
      this._pendingRir.set(jobId, { resolve, reject, onProgress });
    });
    this.worker.postMessage({ type: "run_time_reversal", jobId, ...params });
    return { jobId, promise };
  }

  cancel(jobId = null) {
    this.worker.postMessage({ type: "cancel", jobId });
  }

  initLive(params) {
    const jobId = this._nextJobId++;
    const promise = new Promise((resolve, reject) => {
      this._pendingSingle.set(jobId, { resolve, reject });
    });
    this.worker.postMessage({ type: "init_live", jobId, ...params });
    return promise;
  }

  stepLive({ stepsPerChunk = 6, includeEnergy = false } = {}) {
    const jobId = this._nextJobId++;
    const promise = new Promise((resolve, reject) => {
      this._pendingSingle.set(jobId, { resolve, reject });
    });
    this.worker.postMessage({ type: "step_live", jobId, stepsPerChunk, includeEnergy });
    return promise;
  }

  terminate() {
    this.worker.terminate();
  }
}
