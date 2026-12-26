// phase22_bookmarks.js — Atlas-Kamera-Lesezeichen (bis zu 5 pro Welt, localStorage)

import { t22 } from "./phase22_i18n.js";

export const BOOKMARKS_STORAGE_KEY = "playbot-ik-bookmarks";
export const MAX_BOOKMARKS = 5;

export class AtlasBookmarks {
  constructor(options = {}) {
    this.worldKey = String(options.worldKey || "default");
    this.storage = options.storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    this.items = this._load();
  }

  setWorldKey(worldKey) {
    this.worldKey = String(worldKey || "default");
    this.items = this._load();
    return this.items;
  }

  _readAll() {
    if (!this.storage) return {};
    try {
      const raw = this.storage.getItem(BOOKMARKS_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  _load() {
    const all = this._readAll();
    const list = all[this.worldKey];
    if (!Array.isArray(list)) return [];
    return list.slice(0, MAX_BOOKMARKS);
  }

  _save() {
    if (!this.storage) return;
    try {
      const all = this._readAll();
      all[this.worldKey] = this.items;
      this.storage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(all));
    } catch {
      // ignore storage quota errors
    }
  }

  list() {
    return this.items.slice();
  }

  add({ label, camera, lang = "de" }) {
    if (this.items.length >= MAX_BOOKMARKS) {
      return { ok: false, reason: "full" };
    }
    const cleanLabel = String(label || "").trim().slice(0, 42) || t22(lang, "bookmarksDefaultName", { n: this.items.length + 1 });
    const cam = {
      x: Number(camera?.x) || 0,
      y: Number(camera?.y) || 0,
      zoom: Number(camera?.zoom) || 1,
      provinceId: camera?.provinceId ?? null,
    };
    const finite = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
    const state = camera?.state && typeof camera.state === "object" ? camera.state : null;
    const distance = camera?.distance ?? camera?.dist ?? state?.distance;
    if (finite(distance) && Number(distance) > 0) cam.distance = Number(distance);
    for (const key of ["yaw", "pitch"]) {
      const value = camera?.[key] ?? state?.[key];
      if (finite(value)) cam[key] = Number(value);
    }
    const item = {
      id: "bm-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      label: cleanLabel,
      camera: cam,
    };
    this.items.push(item);
    this._save();
    return { ok: true, item };
  }

  rename(id, newLabel) {
    const clean = String(newLabel || "").trim().slice(0, 42);
    if (!clean) return false;
    const item = this.items.find((b) => b.id === id);
    if (!item) return false;
    item.label = clean;
    this._save();
    return true;
  }

  remove(id) {
    const before = this.items.length;
    this.items = this.items.filter((b) => b.id !== id);
    if (this.items.length !== before) {
      this._save();
      return true;
    }
    return false;
  }

  static findLargestMetropolis(snapshot) {
    const provinces = Array.isArray(snapshot?.provinces) ? snapshot.provinces : [];
    if (provinces.length === 0) return null;
    let best = provinces[0];
    for (const p of provinces) {
      if ((Number(p.pop) || 0) > (Number(best.pop) || 0)) best = p;
    }
    return best;
  }
}
