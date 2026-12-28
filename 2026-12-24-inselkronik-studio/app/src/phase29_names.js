// Inselkronik Phase 29: pure, seed-based display names.
// No DOM, storage, clock, Math.random or simulation state is used.

const freezeFamily = (label, syllables, endings) => Object.freeze({
  label: Object.freeze(label),
  syllables: Object.freeze(syllables),
  endings: Object.freeze(endings),
});

export const FAMILIES = Object.freeze({
  nordmark: freezeFamily(
    { "de-CH": "Nordmarkisch", en: "Nordmarkian" },
    ["ar", "bel", "dor", "el", "gar", "hal", "ir", "kor", "mir", "nor", "or", "ran", "sel", "tor", "ul", "var", "ven", "dal", "fen", "mor"],
    { culture: ["heim", "ar", "en"], religion: ["orn", "ir", "un"], province: ["dal", "holm"], nation: ["gard", "mark"] },
  ),
  lumerisch: freezeFamily(
    { "de-CH": "Lumerisch", en: "Lumerian" },
    ["la", "lu", "me", "mi", "ne", "ni", "ra", "re", "ri", "sa", "se", "ta", "te", "va", "ve", "lo", "ma", "no", "li", "ro"],
    { culture: ["nia", "lia", "ra"], religion: ["ora", "ea", "isa"], province: ["ello", "ina"], nation: ["oria", "ena"] },
  ),
  sahari: freezeFamily(
    { "de-CH": "Saharisch", en: "Saharian" },
    ["za", "zu", "ka", "ki", "ha", "hu", "da", "di", "ya", "yu", "ba", "bu", "qa", "qi", "sha", "shi", "ta", "tu", "ma", "mu"],
    { culture: ["ani", "ari", "un"], religion: ["ahim", "uz", "esh"], province: ["ara", "id"], nation: ["istan", "ad"] },
  ),
  kelori: freezeFamily(
    { "de-CH": "Kelorianisch", en: "Kelorian" },
    ["ke", "ko", "a", "o", "na", "nu", "we", "wi", "mo", "me", "hi", "ho", "su", "so", "le", "yo", "e", "i", "u", "pa"],
    { culture: ["owa", "ai", "eo"], religion: ["umi", "oe", "ai"], province: ["oka", "ewa"], nation: ["oru", "awa"] },
  ),
  velisch: freezeFamily(
    { "de-CH": "Velisch", en: "Velian" },
    ["vel", "bre", "cal", "dra", "fen", "gle", "lyn", "mel", "pren", "ros", "syl", "tre", "wyn", "aer", "bri", "cor", "el", "is", "mor", "thal"],
    { culture: ["wen", "ys", "eth"], religion: ["ael", "ion", "oth"], province: ["wick", "mere"], nation: ["dor", "wyn"] },
  ),
});

export const FAMILY_IDS = Object.freeze(Object.keys(FAMILIES));
const KINDS = Object.freeze(["culture", "religion", "province", "nation"]);
export const MAX_INDEX = 4095;

// Substrings are checked across syllable boundaries as well.
export const BLOCKLIST = Object.freeze([
  "fuck", "shit", "cunt", "dick", "cock", "pussy", "bitch", "whore", "slut",
  "nigg", "fag", "rape", "porn", "sex", "penis", "vagin", "anus", "anal",
  "ass", "tit", "cum", "nazi", "hitler", "heil", "kkk", "isis",
  "fick", "fotz", "hure", "hur", "scheis", "arsch", "wichs", "nutte",
  "schwul", "neger", "kanak", "jud", "kaka", "kot", "mist", "sau",
  "homo", "pedo", "pimmel", "muschi", "wich", "verreck", "mord",
]);

function normalize(text) {
  return String(text).toLowerCase()
    .replace(/\u00df/g, "ss").replace(/\u1e9e/g, "ss")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function isBlocked(text) {
  const n = normalize(text);
  return BLOCKLIST.some((word) => n.includes(word));
}

export function normalizeLocale(locale = "de-CH") {
  return String(locale).toLowerCase().startsWith("en") ? "en" : "de-CH";
}

export function toSwissGerman(text) {
  return String(text).replace(/\u00df/g, "ss").replace(/\u1e9e/g, "SS");
}

function hash(text) {
  // FNV-1a over UTF-16 code units, followed by a final avalanche.
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  h ^= h >>> 16;
  return h >>> 0;
}

function random(key) {
  let a = hash(key);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function check(seed, index) {
  if (!((typeof seed === "string") || (typeof seed === "bigint") ||
        (typeof seed === "number" && Number.isFinite(seed)))) {
    throw new TypeError("seed must be a finite number, bigint or string");
  }
  if (!Number.isInteger(index) || index < 0 || index > MAX_INDEX) {
    throw new RangeError("index must be an integer between 0 and " + MAX_INDEX);
  }
  return String(seed);
}

function checkKind(kind) {
  if (!KINDS.includes(kind)) throw new RangeError("unknown name kind: " + kind);
}

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/** Default language family of a root culture. */
export function cultureFamily(seed, index) {
  const s = check(seed, index);
  const offset = hash(s + "|families") % FAMILY_IDS.length;
  // The first cultures cover every family; later roots vary by seed.
  if (index < FAMILY_IDS.length) return FAMILY_IDS[(offset + index) % FAMILY_IDS.length];
  return FAMILY_IDS[hash(s + "|culture-family|" + index) % FAMILY_IDS.length];
}

function validRoot(root) {
  if (root.length < 4 || root.length > 14) return false;
  if (isBlocked(root)) return false;
  if (/(.)\1\1/.test(root)) return false;
  if (/[aeiouy]{3}/.test(root)) return false;
  if (/(.)\1/.test(root)) return false;
  if (/(oo|uo|ua|ui|iu|eu|ae|oe|ao|oa)/.test(root)) return false;
  if (/[^aeiouy]{4}/.test(root)) return false;
  return true;
}

function candidate(s, kind, index, family, attempt) {
  const rng = random([s, kind, index, family, attempt].join("|"));
  const f = FAMILIES[family];
  const count = rng() < 0.55 ? 2 : 3;
  const parts = [];
  for (let i = 0; i < count; i++) {
    let syl = pick(rng, f.syllables);
    if (parts.length && parts[parts.length - 1] === syl) {
      syl = f.syllables[(f.syllables.indexOf(syl) + 1) % f.syllables.length];
    }
    parts.push(syl);
  }
  if (rng() < 0.65) {
    if (parts.length === 3) parts.pop();
    parts.push(pick(rng, f.endings[kind]));
  }
  let root = parts[0];
  for (const part of parts.slice(1)) {
    // Merge identical vowels at syllable boundaries (Bamu + uz -> Bamuz).
    if (root.at(-1) === part[0] && /[aeiouy]/.test(part[0])) root += part.slice(1);
    else root += part;
  }
  return root[0].toUpperCase() + root.slice(1);
}

function lookup(registry, kind, id) {
  const list = registry?.[kind === "culture" ? "cultures" : "religions"];
  if (!list) return null;
  if (Array.isArray(list)) {
    const direct = list[id];
    if (direct && (direct.id === undefined || Number(direct.id) === id)) return direct;
    return list.find((e) => e && Number(e.id) === id) || null;
  }
  return list[id] || null;
}

function hasId(v) {
  return v !== null && v !== undefined && Number.isInteger(Number(v)) && Number(v) >= 0;
}

/**
 * Resolve the language family. Child identities inherit their parent's family.
 * A religion follows the culture that was dominant in its origin province when
 * the caller supplies registry.provinceCultures[province], otherwise it uses a
 * deterministic culture. Only stable origin data should be passed in.
 */
export function languageFamily(seed, kind, index, registry = null) {
  const s = check(seed, index);
  checkKind(kind);
  const seen = new Set();
  let k = kind, i = index;
  while (true) {
    const key = k + ":" + i;
    if (seen.has(key)) break;
    seen.add(key);
    if (k === "culture" || k === "religion") {
      const e = lookup(registry, k, i);
      if (e && hasId(e.parent) && Number(e.parent) <= MAX_INDEX) {
        i = Number(e.parent);
        continue;
      }
      if (k === "religion") {
        const p = e?.origin_province;
        const mapped = hasId(p) ? registry?.provinceCultures?.[p] : undefined;
        if (hasId(mapped) && Number(mapped) <= MAX_INDEX) {
          k = "culture";
          i = Number(mapped);
          continue;
        }
        // Religions and cultures with the same index share a family by default.
        return cultureFamily(s, i);
      }
      return cultureFamily(s, i);
    }
    break;
  }
  if (k === "culture" || k === "religion") return cultureFamily(s, index);
  return FAMILY_IDS[hash(s + "|" + kind + "-family|" + index) % FAMILY_IDS.length];
}

/**
 * Generate all roots up to the requested index in a fixed order.
 * Cultures and religions share one namespace, so their roots never collide.
 * Provinces and nations each have their own namespace.
 * Earlier names never change when later identities are added.
 */
function rootFor(seed, kind, index, registry) {
  const s = check(seed, index);
  checkKind(kind);
  const used = new Set();
  const shared = kind === "culture" || kind === "religion";
  const order = shared ? ["culture", "religion"] : [kind];
  for (let i = 0; i <= index; i++) {
    for (const k of order) {
      const family = languageFamily(s, k, i, registry);
      let chosen = null;
      for (let attempt = 0; attempt < 2000; attempt++) {
        const c = candidate(s, k, i, family, attempt);
        const key = c.toLowerCase();
        if (validRoot(key) && !used.has(key)) {
          chosen = c;
          break;
        }
      }
      if (chosen === null) throw new Error("name space exhausted");
      if (i === index && k === kind) return { root: chosen, family };
      used.add(chosen.toLowerCase());
    }
  }
  throw new Error("unreachable");
}

const RELIGION_FORMS = [
  { "de-CH": "Kult von {name}", en: "Cult of {name}" },
  { "de-CH": "Lehre von {name}", en: "Teachings of {name}" },
  { "de-CH": "Weg von {name}", en: "Way of {name}" },
  { "de-CH": "Glaube an {name}", en: "Faith in {name}" },
];

/**
 * @param {number|string|bigint} seed
 * @param {"culture"|"religion"|"province"|"nation"} kind
 * @param {number} index zero-based stable identity id
 * @param {{locale?: string, registry?: object}} [options]
 */
export function generateName(seed, kind, index, options = {}) {
  const { locale = "de-CH", registry = null } = options;
  const lang = normalizeLocale(locale);
  const { root, family } = rootFor(seed, kind, index, registry);
  let name = root;
  if (kind === "religion") {
    const form = RELIGION_FORMS[hash(String(seed) + "|religion-form|" + index) % RELIGION_FORMS.length];
    name = form[lang].replace("{name}", root);
  }
  if (lang === "de-CH") name = toSwissGerman(name);
  return { name, root, family, kind, index };
}

export function cultureName(seed, index, options) {
  return generateName(seed, "culture", index, options).name;
}
export function religionName(seed, index, options) {
  return generateName(seed, "religion", index, options).name;
}
export function provinceName(seed, index, options) {
  return generateName(seed, "province", index, options).name;
}
export function nationName(seed, index, options) {
  return generateName(seed, "nation", index, options).name;
}

/** Build a lookup table once, for panels, maps and exports. */
export function createNameTable(seed, counts = {}, options = {}) {
  const result = {};
  for (const kind of KINDS) {
    const count = counts[kind] ?? 0;
    if (!Number.isInteger(count) || count < 0 || count > MAX_INDEX + 1) {
      throw new RangeError("invalid count for " + kind);
    }
    result[kind] = [];
  }
  const s = check(seed, 0);
  const registry = options.registry ?? null;
  const lang = normalizeLocale(options.locale ?? "de-CH");

  // Linear generation: same ordering and collision rules as rootFor.
  const groups = [["culture", "religion"], ["province"], ["nation"]];
  for (const group of groups) {
    const used = new Set();
    const limit = Math.max(...group.map((k) => counts[k] ?? 0));
    for (let i = 0; i < limit; i++) {
      for (const k of group) {
        // Shared namespace must include earlier entries even if only one kind is requested.
        const needed = group.some((g) => (counts[g] ?? 0) > i);
        if (!needed) continue;
        const family = languageFamily(s, k, i, registry);
        let chosen = null;
        for (let attempt = 0; attempt < 2000; attempt++) {
          const c = candidate(s, k, i, family, attempt);
          const key = c.toLowerCase();
          if (validRoot(key) && !used.has(key)) {
            chosen = c;
            break;
          }
        }
        if (chosen === null) throw new Error("name space exhausted");
        used.add(chosen.toLowerCase());
        if (i < (counts[k] ?? 0)) {
          let name = chosen;
          if (k === "religion") {
            const form = RELIGION_FORMS[hash(s + "|religion-form|" + i) % RELIGION_FORMS.length];
            name = form[lang].replace("{name}", chosen);
          }
          if (lang === "de-CH") name = toSwissGerman(name);
          result[k].push({ name, root: chosen, family, kind: k, index: i });
        }
      }
    }
  }
  return result;
}

/** A pronounceable candidate in an explicitly chosen language family.
 * Used by map names, where existing place names must also be avoided. */
export function familyNameCandidate(seed, kind, index, family, attempt = 0) {
  const s = check(seed, 0);
  checkKind(kind);
  if (!FAMILIES[family]) throw new RangeError("unknown language family: " + family);
  const c = candidate(s + "|map", kind, index, family, attempt);
  return validRoot(c.toLowerCase()) ? c : null;
}
