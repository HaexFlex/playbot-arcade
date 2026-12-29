// phase22_chronicle.js — Lebendige Meilenstein-Chronik (reines Modul, kein DOM)
// Erkennt Siedlungs-Aufstiege, Wirtschafts-/Bevoelkerungs-Meilensteine, Diplomatie & Krisen.

import { EVENT_CODES, formatP30Event } from "./phase30_play_data.js";
import { t22, formatInt22, formatDec22, formatPctDelta22, crisisLabel22, normalizeCrisis22 } from "./phase22_i18n.js";

export const CHRONICLE_CATEGORIES = ["all", "settlement", "economy", "diplomacy", "crisis"];

export const POP_MILESTONES = [10000, 25000, 50000, 100000, 250000, 500000, 1000000];

export function settlementTierFromPop(pop) {
  const p = Number(pop) || 0;
  if (p >= 60000) return "metropolis";
  if (p >= 20000) return "city";
  if (p >= 5000) return "town";
  return "hamlet";
}

const TIER_RANK = { hamlet: 0, town: 1, city: 2, metropolis: 3 };

function tierLabelKey(tier) {
  if (tier === "metropolis") return "tierMetropolis";
  if (tier === "city") return "tierCity";
  if (tier === "town") return "tierTown";
  return "tierHamlet";
}

export function collectCrises22(entity) {
  const out = new Set();
  if (!entity || typeof entity !== "object") return [];
  const add = (v) => {
    const c = normalizeCrisis22(v);
    if (c) out.add(c);
  };
  add(entity.crisis);
  for (const field of ["crises", "activeCrises", "active_crises", "crisisKinds"]) {
    if (Array.isArray(entity[field])) for (const c of entity[field]) add(c);
  }
  if (entity.hasPlague || entity.plague === true) add("plague");
  if (entity.hasFamine || entity.famine === true) add("famine");
  if (entity.hasRevolt || entity.revolt === true || entity.rebellion === true || entity.inRevolt) add("revolt");
  if (entity.civilWar === true || entity.civil_war === true || entity.hasCivilWar) add("civil_war");
  if (entity.financialPanic === true || entity.financial_panic === true) add("financial_panic");
  if (entity.active_disaster && entity.active_disaster !== "none") add(entity.active_disaster);
  return [...out];
}

function normalizeRelation22(status) {
  const s = String(status || "neutral").toLowerCase();
  if (["alliance", "allied", "allies", "defensive_alliance"].includes(s)) return "ally";
  if (["trade_pact", "customs_union"].includes(s)) return "trade";
  if (["at_war", "war_declared"].includes(s)) return "war";
  return s;
}

export class ChronicleEngine {
  constructor(options = {}) {
    this.maxEntries = options.maxEntries || 160;
    this.entries = [];
    this._seenKeys = new Set();
    this._prevProvTier = new Map();
    this._prevNationPopMilestone = new Map();
    this._prevNationGdpPeak = new Map();
    this._prevNationGdp = new Map();
    this._prevRelations = new Map();
    this._prevLaws = new Map();
    this._prevCrises = new Map();
    this._initialized = false;
    this._seq = 0;
    this.lastTick = 0;
    this.lastYear = 1;
  }

  reset() {
    this._p30World = undefined;
    this._p30Seen = new Map();
    this.entries = [];
    this._seenKeys.clear();
    this._prevProvTier.clear();
    this._prevNationPopMilestone.clear();
    this._prevNationGdpPeak.clear();
    this._prevNationGdp.clear();
    this._prevRelations.clear();
    this._prevLaws.clear();
    this._prevCrises.clear();
    this._initialized = false;
    this._seq = 0;
    this.lastTick = 0;
    this.lastYear = 1;
  }

  _push(dedupKey, entry) {
    if (this._seenKeys.has(dedupKey)) return false;
    this._seenKeys.add(dedupKey);
    this._seq += 1;
    this.entries.unshift({ id: "chr-" + this._seq, ...entry });
    if (this.entries.length > this.maxEntries) {
      this.entries.length = this.maxEntries;
    }
    return true;
  }

  ingestSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== "object") return [];
    const tick = Number(snapshot.tick) || 0;
    const year = Number(snapshot.year) || Math.floor(tick / 4) + 1;
    this.lastTick = tick;
    this.lastYear = year;

    const provinces = Array.isArray(snapshot.provinces) ? snapshot.provinces : [];
    const nations = Array.isArray(snapshot.nations) ? snapshot.nations : [];
    const relations = Array.isArray(snapshot.relations) ? snapshot.relations : [];
    const nationById = new Map(nations.map((n) => [String(n.id), n]));
    const added = [];

    // 1) Settlement tier upgrades
    for (const prov of provinces) {
      const pid = String(prov.id);
      const tier = prov.tier || settlementTierFromPop(prov.pop);
      const prev = this._prevProvTier.get(pid);
      if (this._initialized && prev && TIER_RANK[tier] > TIER_RANK[prev]) {
        const nation = nationById.get(String(prov.nationId));
        const ev = {
          category: "settlement",
          kind: "upgrade",
          tick,
          year,
          provinceId: prov.id,
          nationId: prov.nationId ?? null,
          color: nation?.color || "#d4b886",
          data: {
            prov: prov.name || ("#" + pid),
            nation: nation?.name || "—",
            fromTier: prev,
            tier,
            pop: Number(prov.pop) || 0,
          },
        };
        if (this._push(`upg:${pid}:${tier}`, ev)) added.push(this.entries[0]);
      }
      this._prevProvTier.set(pid, tier);
    }

    // 2) Nation population milestones, GDP peaks/swings, laws & crises
    for (const n of nations) {
      const nid = String(n.id);
      const pop = Number(n.pop) || 0;
      const gdp = Number(n.gdp) || 0;
      const highestMilestone = POP_MILESTONES.reduce((acc, m) => (pop >= m ? m : acc), 0);
      const prevMilestone = this._prevNationPopMilestone.get(nid) ?? 0;

      if (this._initialized && highestMilestone > prevMilestone) {
        const ev = {
          category: "settlement",
          kind: "popMilestone",
          tick,
          year,
          provinceId: n.capitalId ?? null,
          nationId: n.id,
          color: n.color || "#d4b886",
          data: { nation: n.name || nid, milestone: highestMilestone },
        };
        if (this._push(`pop:${nid}:${highestMilestone}`, ev)) added.push(this.entries[0]);
      }
      this._prevNationPopMilestone.set(nid, highestMilestone);

      const prevGdp = this._prevNationGdp.get(nid);
      const prevPeak = this._prevNationGdpPeak.get(nid) ?? 0;
      if (this._initialized && prevGdp && prevGdp > 0) {
        const pct = ((gdp - prevGdp) / prevGdp) * 100;
        if (gdp > prevPeak * 1.15 && prevPeak > 0) {
          const ev = {
            category: "economy",
            kind: "gdpRecord",
            tick,
            year,
            provinceId: n.capitalId ?? null,
            nationId: n.id,
            color: n.color || "#38bdf8",
            data: { nation: n.name || nid, gdp, deltaPct: pct },
          };
          if (this._push(`gdprec:${nid}:${Math.floor(tick / 8)}`, ev)) added.push(this.entries[0]);
          this._prevNationGdpPeak.set(nid, gdp);
        } else if (pct >= 8) {
          const ev = {
            category: "economy",
            kind: "boom",
            tick,
            year,
            provinceId: n.capitalId ?? null,
            nationId: n.id,
            color: n.color || "#34d399",
            data: { nation: n.name || nid, deltaPct: pct },
          };
          if (this._push(`boom:${nid}:${Math.floor(tick / 4)}`, ev)) added.push(this.entries[0]);
        } else if (pct <= -8) {
          const ev = {
            category: "economy",
            kind: "recession",
            tick,
            year,
            provinceId: n.capitalId ?? null,
            nationId: n.id,
            color: n.color || "#f87171",
            data: { nation: n.name || nid, deltaPct: pct },
          };
          if (this._push(`rec:${nid}:${Math.floor(tick / 4)}`, ev)) added.push(this.entries[0]);
        }
      }
      if (gdp > prevPeak) this._prevNationGdpPeak.set(nid, gdp);
      this._prevNationGdp.set(nid, gdp);

      // Laws
      const curLaws = new Set(Array.isArray(n.laws) ? n.laws : []);
      const prevLaws = this._prevLaws.get(nid) || new Set();
      if (this._initialized) {
        for (const law of curLaws) {
          if (!prevLaws.has(law)) {
            const ev = {
              category: "diplomacy",
              kind: "law",
              tick,
              year,
              provinceId: n.capitalId ?? null,
              nationId: n.id,
              color: n.color || "#c084fc",
              data: { nation: n.name || nid, law },
            };
            if (this._push(`law:${nid}:${law}:${tick}`, ev)) added.push(this.entries[0]);
          }
        }
      }
      this._prevLaws.set(nid, curLaws);

      // Crises: nationale und provinzielle Krisen zusammenfuehren
      const curCrises = new Set(collectCrises22(n));
      const crisisProv = new Map();
      for (const prov of provinces) {
        if (String(prov.nationId) !== nid) continue;
        for (const c of collectCrises22(prov)) {
          curCrises.add(c);
          if (!crisisProv.has(c)) crisisProv.set(c, prov);
        }
      }
      for (const c of Array.isArray(snapshot.crises) ? snapshot.crises : []) {
        if (!c || typeof c !== "object") continue;
        const provId = c.provinceId ?? c.prov_id ?? c.province_id;
        const prov = provId != null ? provinces.find((x) => String(x.id) === String(provId)) : null;
        const owner = c.nationId ?? c.nation_id ?? prov?.nationId;
        if (owner == null || String(owner) !== nid) continue;
        const kind = normalizeCrisis22(c);
        if (kind) {
          curCrises.add(kind);
          if (prov && !crisisProv.has(kind)) crisisProv.set(kind, prov);
        }
      }
      const prevCrises = this._prevCrises.get(nid) || new Set();
      if (this._initialized) {
        for (const c of curCrises) {
          if (!prevCrises.has(c)) {
            const ev = {
              category: "crisis",
              kind: "crisisStart",
              tick,
              year,
              provinceId: crisisProv.has(c) ? crisisProv.get(c).id : (n.capitalId ?? null),
              nationId: n.id,
              color: "#f87171",
              data: { nation: n.name || nid, crisis: c },
            };
            if (this._push(`cstart:${nid}:${c}:${tick}:${this._seq + 1}`, ev)) added.push(this.entries[0]);
          }
        }
        for (const c of prevCrises) {
          if (!curCrises.has(c)) {
            const ev = {
              category: "crisis",
              kind: "crisisEnd",
              tick,
              year,
              provinceId: n.capitalId ?? null,
              nationId: n.id,
              color: "#34d399",
              data: { nation: n.name || nid, crisis: c },
            };
            if (this._push(`cend:${nid}:${c}:${tick}:${this._seq + 1}`, ev)) added.push(this.entries[0]);
          }
        }
      }
      this._prevCrises.set(nid, curCrises);
    }

    // 3) Diplomatic transitions: fehlende fruehere Beziehung gilt als neutral
    const currentRelations = new Map();
    const relationRank = { neutral: 0, peace: 0, rival: 1, trade: 2, ally: 3, war: 4 };
    for (const rel of relations) {
      if (!rel || rel.a == null || rel.b == null || String(rel.a) === String(rel.b)) continue;
      const pair = [String(rel.a), String(rel.b)].sort().join("|");
      const status = normalizeRelation22(rel.status);
      const existing = currentRelations.get(pair);
      if (!existing || (relationRank[status] || 0) > (relationRank[existing.status] || 0)) {
        currentRelations.set(pair, { a: rel.a, b: rel.b, status });
      }
    }
    // Beendete Kriege verschwinden aus der Diplomatie-Liste der Simulation.
    for (const [pair, prev] of this._prevRelations) {
      if (!currentRelations.has(pair) && prev === "war") {
        const [a, b] = pair.split("|");
        currentRelations.set(pair, { a, b, status: "peace" });
      }
    }
    for (const [pair, rel] of currentRelations) {
      const status = rel.status;
      const prev = this._prevRelations.get(pair) || "neutral";
      if (this._initialized && prev !== status) {
        const na = nationById.get(String(rel.a));
        const nb = nationById.get(String(rel.b));
        const aName = na?.name || String(rel.a);
        const bName = nb?.name || String(rel.b);
        let kind = null;
        let color = "#d4b886";
        if (status === "ally") { kind = "alliance"; color = "#34d399"; }
        else if (status === "trade") { kind = "trade"; color = "#38bdf8"; }
        else if (status === "war") { kind = "war"; color = "#f87171"; }
        else if (prev === "war" && (status === "peace" || status === "neutral" || status === "rival")) { kind = "peace"; color = "#facc15"; }

        if (kind) {
          const ev = {
            category: "diplomacy",
            kind,
            tick,
            year,
            provinceId: na?.capitalId ?? nb?.capitalId ?? null,
            nationId: na?.id ?? null,
            color,
            data: { a: aName, b: bName },
          };
          if (this._push(`dip:${pair}:${status}:${tick}:${this._seq + 1}`, ev)) added.push(this.entries[0]);
        }
      }
    }
    this._prevRelations = new Map([...currentRelations].map(([pair, rel]) => [pair, rel.status]));

    this._initialized = true;
    return added;
  }

  // Synchronise only Phase 30 entries; other chronicle entries keep their existing behaviour.
  ingestPhase30(events, snapshot, world, ticksPerYear = 4) {
    if (!Array.isArray(events)) return [];
    if (!this._p30Seen) this._p30Seen = new Map();
    const known = events.filter(e => e && EVENT_CODES.includes(e.code));
    const bySeq = new Map(known.map(e => [String(e.seq), JSON.stringify(e)]));
    let replace = this._p30World !== undefined && this._p30World !== world;
    for (const [seq, sig] of bySeq) {
      if (this._p30Seen.has(seq) && this._p30Seen.get(seq) !== sig) replace = true;
    }
    if (replace) {
      this.entries = this.entries.filter(e => e.kind !== "phase30");
      for (const key of [...this._seenKeys]) if (key.startsWith("p30:")) this._seenKeys.delete(key);
      this._p30Seen.clear();
    }
    this._p30World = world;
    const provinces = new Map((snapshot?.provinces || []).map(p => [Number(p.id), p]));
    const nations = new Map((snapshot?.nations || []).map(n => [Number(n.id), n]));
    const tpy = Math.max(1, Number(ticksPerYear) || 4);
    const added = [];
    for (const e of known) {
      const seq = String(e.seq);
      if (this._p30Seen.has(seq)) continue;
      this._p30Seen.set(seq, bySeq.get(seq));
      const ids = Array.isArray(e.provinces) ? e.provinces : [];
      const from = nations.get(Number(e.from)), to = nations.get(Number(e.to));
      const pname = id => provinces.get(Number(id))?.name || ("#" + id);
      let provinceId = ids.length ? ids[0] : null;
      if (provinceId === null) {
        const capital = from?.capitalId ?? to?.capitalId;
        if (capital != null && provinces.has(Number(capital))) provinceId = capital;
        else provinceId = (snapshot?.provinces || []).find(p => Number(p.nationId) === Number(e.from))?.id ?? null;
      }
      const currentTick = Number(snapshot?.tick) || 0;
      const currentYear = Number(snapshot?.year) || Math.floor(currentTick / tpy) + 1;
      const entry = {
        category: ["p30_economic_pressure", "p30_purchase", "p30_debt_assumption"].includes(e.code) ? "economy" : "diplomacy",
        kind: "phase30",
        tick: e.tick,
        year: currentYear - (Math.floor(currentTick / tpy) - Math.floor(e.tick / tpy)),
        provinceId,
        nationId: e.to,
        color: to?.color || "#d4b886",
        data: {
          seq: e.seq, code: e.code,
          p: ids.length ? pname(ids[0]) : "—",
          q: ids.length > 1 ? pname(ids[1]) : "—",
          fromName: from?.name || ("#" + (Number(e.from) + 1)),
          toName: to?.name || ("#" + (Number(e.to) + 1)),
          amount: e.amount,
          reasons: (e.reasons || []).slice(0, 3).map(r => ({ ...r }))
        }
      };
      if (this._push("p30:" + seq, entry)) added.push(this.entries[0]);
    }
    if (added.length) this.entries.sort((a, b) => b.tick - a.tick);
    return added;
  }

  getEntries(category = "all") {
    if (!category || category === "all") return this.entries.slice();
    return this.entries.filter((e) => e.category === category);
  }

  formatEntry(entry, lang = "de") {
    const d = entry.data || {};
    const yearLabel = t22(lang, "yearShort", { y: entry.year });
    const tickLabel = t22(lang, "tickShort", { t: entry.tick });

    switch (entry.kind) {
      case "phase30":
        return { ...formatP30Event(entry, lang), yearLabel, tickLabel };
      case "upgrade":
        return {
          title: t22(lang, "evUpgradeTitle", { prov: d.prov, tier: t22(lang, tierLabelKey(d.tier)) }),
          body: t22(lang, "evUpgradeBody", {
            prov: d.prov,
            nation: d.nation,
            fromTier: t22(lang, tierLabelKey(d.fromTier)),
            tier: t22(lang, tierLabelKey(d.tier)),
            pop: formatInt22(d.pop, lang),
          }),
          yearLabel,
          tickLabel,
        };
      case "popMilestone":
        return {
          title: t22(lang, "evPopMilestoneTitle", { nation: d.nation, milestone: formatInt22(d.milestone, lang) }),
          body: t22(lang, "evPopMilestoneBody", { nation: d.nation, milestone: formatInt22(d.milestone, lang) }),
          yearLabel,
          tickLabel,
        };
      case "gdpRecord":
        return {
          title: t22(lang, "evGdpRecordTitle", { nation: d.nation }),
          body: t22(lang, "evGdpRecordBody", {
            nation: d.nation,
            gdp: formatDec22(d.gdp, 1, lang),
            delta: formatPctDelta22(d.deltaPct, lang),
          }),
          yearLabel,
          tickLabel,
        };
      case "boom":
        return {
          title: t22(lang, "evBoomTitle", { nation: d.nation }),
          body: t22(lang, "evBoomBody", { nation: d.nation, delta: formatPctDelta22(d.deltaPct, lang) }),
          yearLabel,
          tickLabel,
        };
      case "recession":
        return {
          title: t22(lang, "evRecessionTitle", { nation: d.nation }),
          body: t22(lang, "evRecessionBody", { nation: d.nation, delta: formatPctDelta22(d.deltaPct, lang) }),
          yearLabel,
          tickLabel,
        };
      case "alliance":
        return { title: t22(lang, "evAllianceTitle", d), body: t22(lang, "evAllianceBody", d), yearLabel, tickLabel };
      case "trade":
        return { title: t22(lang, "evTradeTitle", d), body: t22(lang, "evTradeBody", d), yearLabel, tickLabel };
      case "war":
        return { title: t22(lang, "evWarTitle", d), body: t22(lang, "evWarBody", d), yearLabel, tickLabel };
      case "peace":
        return { title: t22(lang, "evPeaceTitle", d), body: t22(lang, "evPeaceBody", d), yearLabel, tickLabel };
      case "law":
        return { title: t22(lang, "evLawTitle", d), body: t22(lang, "evLawBody", d), yearLabel, tickLabel };
      case "crisisStart": {
        const vars = { ...d, crisis: crisisLabel22(lang, d.crisis) };
        return { title: t22(lang, "evCrisisStartTitle", vars), body: t22(lang, "evCrisisStartBody", vars), yearLabel, tickLabel };
      }
      case "crisisEnd": {
        const vars = { ...d, crisis: crisisLabel22(lang, d.crisis) };
        return { title: t22(lang, "evCrisisEndTitle", vars), body: t22(lang, "evCrisisEndBody", vars), yearLabel, tickLabel };
      }
      default:
        return { title: String(entry.kind), body: "", yearLabel, tickLabel };
    }
  }

  toMarkdown(lang = "de", worldName = "Inselkronik") {
    const world = String(worldName ?? "").trim();
    const lowerWorld = world.toLowerCase();
    let title;
    if (!world || lowerWorld === "inselkronik") {
      title = lang === "en" ? "# Island Chronicle — Inselkronik" : "# Inselkronik — Inselchronik";
    } else if (lowerWorld === "inselchronik" || lowerWorld === "island chronicle") {
      title = "# " + t22(lang, "chronicleTitle");
    } else {
      title = t22(lang, "mdTitle", { world });
    }
    const lines = [
      title,
      "",
      t22(lang, "mdGenerated", { year: this.lastYear, tick: this.lastTick }),
      "",
    ];
    if (this.entries.length === 0) {
      lines.push(t22(lang, "mdEmpty"));
      return lines.join("\n") + "\n";
    }
    for (const e of this.entries) {
      const f = this.formatEntry(e, lang);
      lines.push(`- **[${f.yearLabel} · ${f.tickLabel}] ${f.title}** — ${f.body}`);
    }
    return lines.join("\n") + "\n";
  }
}
