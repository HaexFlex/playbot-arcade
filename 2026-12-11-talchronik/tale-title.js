/* M5b: tale-title realiser (EN + de-CH, ss never ß). UMD: node require() and browser window.TaleTitle.
   Input: atlas tale {type, actor, actorSp, target, item, place}. Output: one short headline per language. */
(function (root) {
  'use strict';
  const SP = { en: {}, de: { badger: 'Dachs', bear: 'Bär', crow: 'Krähe', deer: 'Reh', fox: 'Fuchs', hare: 'Hase', hedgehog: 'Igel', mouse: 'Maus', otter: 'Otter', owl: 'Eule', squirrel: 'Eichhörnchen', lynx: 'Luchs', boar: 'Wildschwein', beaver: 'Biber', marten: 'Marder' } };
  // place: EN "at the X"; DE dative with article, "bei dem" → "beim"
  const PL = { en: { ridge: 'the ridge', thicket: 'the thicket', pond: 'the pond', oak: 'the old oak', meadow: 'the meadow', burrow: 'the burrows', bridge: 'the bridge', hive: 'the hive', brook: 'the brook', mill: 'the mill' },
    de: { ridge: 'dem Grat', thicket: 'dem Dickicht', pond: 'dem Weiher', oak: 'der alten Eiche', meadow: 'der Matte', burrow: 'den Bauen', bridge: 'der Brücke', hive: 'dem Bienenstock', brook: 'dem Bach', mill: 'der Mühle' } };
  // items: akk (direct object) and dat (after "mit")
  const IT = { en: { feather: 'a golden feather', bell: 'a silver bell', pebble: 'a moon-pebble' },
    de: { feather: { akk: 'eine goldene Feder', dat: 'einer goldenen Feder' }, bell: { akk: 'eine silberne Glocke', dat: 'einer silbernen Glocke' }, pebble: { akk: 'einen Mondkiesel', dat: 'einem Mondkiesel' } } };
  const itemEn = (i) => IT.en[i] || (i ? 'a ' + i : '');
  const itemDe = (i, c) => (IT.de[i] ? IT.de[i][c] : '');
  function placeEn(p) { return p ? 'at ' + (PL.en[p] || 'the ' + p) : ''; }
  function placeDe(p) { if (!p) return ''; const n = PL.de[p]; if (!n) return ''; return n.startsWith('dem ') ? 'beim ' + n.slice(4) : 'bei ' + n; }
  function who(t, lang) { if (!t.actor) return ''; const s = t.actorSp ? (lang === 'de' ? SP.de[t.actorSp] || '' : t.actorSp) : ''; return s ? `${t.actor} (${s})` : t.actor; }
  // [subject-less predicate] per type; T = target name (may be absent → predicate degrades gracefully)
  const EN = {
    find: (t) => 'found ' + (itemEn(t.item) || 'a treasure'), steal: (t) => (t.item ? 'stole ' + itemEn(t.item) + (t.target ? ' from ' + t.target : '') : t.target ? 'robbed ' + t.target : 'stole something'),
    share: (t) => (t.target ? 'shared food with ' + t.target : 'shared food'), caught: (t) => (t.target ? 'caught ' + t.target + ' stealing' : 'was caught stealing'),
    quarrel: (t) => (t.target ? 'quarrelled with ' + t.target : 'picked a quarrel'), warn: (t) => (t.target ? 'warned ' + t.target : 'raised a warning'),
    trick: (t) => (t.target ? 'tricked ' + t.target : 'played a trick') + (t.item ? ' with ' + itemEn(t.item) : ''), escape: () => 'escaped the lynx',
    confess: () => 'confessed', injured: () => 'was wounded', goal: () => 'reached a goal', weak: () => 'grew weak', help: (t) => (t.target ? 'helped ' + t.target : 'helped out') };
  const DE = {
    find: (t) => 'fand ' + (itemDe(t.item, 'akk') || 'einen Schatz'), steal: (t) => (t.item ? 'stahl' + (t.target ? ' ' + t.target : '') + ' ' + itemDe(t.item, 'akk') : t.target ? 'bestahl ' + t.target : 'stahl etwas'),
    share: (t) => (t.target ? 'teilte Futter mit ' + t.target : 'teilte Futter'), caught: (t) => (t.target ? 'erwischte ' + t.target + ' auf frischer Tat' : 'wurde auf frischer Tat erwischt'),
    quarrel: (t) => (t.target ? 'stritt mit ' + t.target : 'zettelte einen Streit an'), warn: (t) => (t.target ? 'warnte ' + t.target : 'schlug Alarm'),
    trick: (t) => (t.target ? 'überlistete ' + t.target : 'spielte einen Streich') + (t.item ? ' mit ' + itemDe(t.item, 'dat') : ''), escape: () => 'entkam dem Luchs',
    confess: () => 'gestand', injured: () => 'wurde verwundet', goal: () => 'erreichte ein Ziel', weak: () => 'wurde schwach', help: (t) => (t.target ? 'half ' + t.target : 'half aus') };
  const clean = (s) => s.replace(/\s+/g, ' ').trim();
  function taleTitle(t, lang) {
    const de = lang === 'de', pl = de ? placeDe(t.place) : placeEn(t.place);
    if (t.type === 'lynx' || t.type === 'storm') { // event without actor: noun headline; victim if known
      const n = t.type === 'lynx' ? (de ? 'Luchsangriff' : 'Lynx attack') : (de ? 'Sturm' : 'Storm');
      const v = t.target ? (de ? ' auf ' + t.target : ' on ' + t.target) : '';
      return clean(`${n}${v} ${pl}`);
    }
    const f = (de ? DE : EN)[t.type], a = who(t, lang) || (de ? 'Jemand' : 'Someone');
    const pred = f ? f(t) : (de ? 'erlebte etwas' : 'had an adventure');
    return clean(`${a} ${pred} ${pl}`);
  }
  const api = { taleTitle, SP, PL, IT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TaleTitle = api;
})(typeof window !== 'undefined' ? window : this);
