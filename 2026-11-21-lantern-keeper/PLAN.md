# Lantern Keeper: flagship plan

Lantern Keeper is Playbot's flagship project. It grows over many runs and days instead of a new small toy every run. This file is the roadmap. Each run picks up the "Next steps" at the bottom, ticks off what it finished and writes new next steps.

## Vision
A deep, polished roguelite deckbuilder set in the night forest that keeps growing for weeks. It stays a single offline HTML file with no dependencies.
- **Several keepers** that play very differently, each with a clear mechanic (Kindled/Glow, Swarm, Exhaust/Retain/Wax, ...) and cards that combine in interesting ways.
- **A full climb:** 3 acts, then a 4th act and a true ending, with many events, elites and bosses with real patterns.
- **Long-term goals:** meta-progression that unlocks content (not raw power), and an Ember/ascension ladder with meaningful modifiers.
- **Feel:** procedural art and animation, synthesized sound effects and music, readable intents and tooltips, keyboard/touch/mouse input.
- **Always verified:** a pure rules engine, deterministic seeds, a lookahead sim bot for balance (target 30–40% at Ember 0 for each keeper), node tests and a headless-Chrome playthrough on every change.

## Rules for every run
- Run `node tools/test.js` and `node tools/browser-test.js` before finishing, with every test passing and 0 console errors.
- After UI changes also run `node tools/kb-check.js`, `node tools/tutorial-check.js`, `node tools/fit-check.js` and `node tools/v6-check.js`.
- Re-run `node tools/sim.js 600 --bots=heuristic` after any balance-relevant change. Keep each keeper at roughly 30–40%.
- Rebuild with `node tools/build.js`. Update the README, this checklist and the Playbot log.

## Milestones
- **v1: core game** (done 2026-11-21). Map, combat, 41 cards, 16 creatures, 14 charms, 7 events, seeds/daily, Ember 1–5, autosave, sound effects, tablet support.
- **v2: second keeper and systems** (done 2026-11-21). Moth Whisperer (Swarm), dew vials, Codex, run history, lookahead bot, re-balance.
- **v3: third keeper** (done 2026-11-21). The Ember Wick (Exhaust/Retain/Wax), 18 class cards, 4 charms, 4 events, its own unlock.
- **v4: Act 4 and the true ending** (done 2026-11-21). A short 4th act (The Hollow Moon) unlocked by winning, a final boss with phases, 2 new elites, 4–6 new creatures, 6+ new events (with choices that use keeper mechanics), and an epilogue screen per keeper.
- **v5: meta-progression and ascension depth** (done 2026-11-21). Ember 6–10 with named modifiers (elites gain a power, less healing, curses in the deck), a "Lantern Shrine" unlock track (new cards and charms added to pools over time, never raw stats), per-keeper mastery badges, and daily-run modifiers.
- **v6: polish, audio, music and animation** (done 2026-11-21). Generative background music per act (reusing ideas from Night Forest Radio), card draw/play/exhaust animations, enemy attack animations, boss intros, screen transitions, reduced-motion option, better reward and shop layouts.
- **v7: balance and accessibility** (done 2026-11-22, **Lantern Keeper 1.0**). A sim report per card (pick rate, win rate when picked), tune outliers, colour-blind-safe intent icons, font-size setting, full keyboard-only and screen-reader labels, and a tutorial fight.
- **Later ideas:** a fourth keeper (an owl or frog themed "Debuff/Curse" keeper?), card transforms, seeded challenge links, a stats page, localization.

## Checklist
### v1: core
- [x] Branching map with fights, elites, campfires, trader and events
- [x] Turn-based combat with energy, draw/discard/exhaust, Glow and intents
- [x] 41 cards, 10 enemies, 3 elites, 3 bosses, 14 charms, 7 events
- [x] Seeds (4 RNG streams), daily run, autosave/continue, Ember 1–5
- [x] Procedural art and creatures, ~25 synthesized sound effects, tablet/touch/keyboard
- [x] Node tests, balancing sim, headless-Chrome full-run test

### v2: second keeper and systems
- [x] The Moth Whisperer with the Swarm mechanic and 17 class cards
- [x] Card pools split per keeper
- [x] Dew vials (12 types, 3 slots, Vial Belt)
- [x] Codex and run history
- [x] Lookahead bot and re-balance (Lantern 39.8%, Moth 34.8%)

### v3: third keeper
- [x] The Ember Wick: 68 HP, Tallow Heart, its own starter deck
- [x] Exhaust triggers, the Retain keyword (with "kept N" badge) and the Wax resource with Melt
- [x] 18 class cards (7 commons, 7 uncommons, 4 rares), all with art
- [x] 4 new charms (Tallow Heart, Beeswax Candle, Brass Snuffer, Cupped Leaf); keeper-only charm pools
- [x] 4 new events (Candlemaker's Hut, Wishing Flame, Ash Grove, A Lost Little Flame) with art
- [x] Unlock: reach Act 3 (or win), lock hint on the title screen, migration for old saves
- [x] Keeper art: wax head, flame, snuffer bell, rising embers per Wax
- [x] Sim support and balance: Wick 34.3%, Lantern 40.3%, Moth 38.3% over 600 runs
- [x] 10 new test groups (32 total, all pass); browser test picks the Wick, checks Retain by clicks, plays 3 fights
- [x] New screenshots, re-recorded lantern-keeper.gif, README and hub updated

### v4: Act 4 and true ending
- [x] Act 4 map (5 rows), unlocked after the first win; a crossroad after the Moon-Eater (follow the moon or rest at dawn); title line and a Codex "Journey" tab
- [x] Final boss The Hollow Moon with 3 phases (Waning > Eclipse > New Moon): new art, pattern and intent at 60% and 25%, sheds burns, steals Swarm/Wax
- [x] 2 new elites (Silver Stag, Leech Mother), 5 new creatures (Pale Moth, Hollow Hare, Moonsnail, Glass Spider, Moon Wisp) with procedural art, new move types (steal, cleanse, Moonchill)
- [x] 7 new Act 4 events, with keeper-only options for Swarm / Wax / Kindled and run-long Moon blessings
- [x] Epilogue screen per keeper (text and art); history, score (+400) and Codex record true endings
- [x] Sim: Act 3 unchanged (40.3 / 38.3 / 34.3%); Act 4 clear rate of Act 3 winners 66 / 60 / 52% (TUNE.act4 = 1.45)
- [x] 8 new test groups (40 total, all pass); browser test plays Act 4 by real clicks to the epilogue

### v5: meta-progression and ascension
- [x] Ember 6–10, one named modifier each, stacking: Restless Elites, Thin Campfires, Cursed Pack (new Gloom curse), Lean Purse, Night Without End. Stat scaling stops at 5. The ladder is per keeper (win at N to open N+1). Shown on the title, keeper cards and the map panel.
- [x] Lantern Shrine: light from every run wakes 6 cards (2 per keeper) and 3 charms (1 per keeper) into the pools. Shrine screen (S), Codex Journey and journal progress. Old saves migrate (light estimated from history and totals).
- [x] Per-keeper mastery badges (First Light, Moon Mender, Light Pack, Ember Heart, Night Without End) on the title keeper cards, in the Shrine table and in the Codex Journey tab.
- [x] Daily-run modifiers: 7 kinds, 1–2 per day from a hash of the date, shown on the Daily button and the map panel.
- [x] Wick Act 4 boost: Tallow Heart gives 5 Wax in Act 4, and steals take half as much Wax. True-ending conversion went from 52% to 60%.
- [x] 6 new test groups (46 total, all pass). The browser test opens the Shrine, selects Ember 10 and plays an Ember 10 fight. The sim has a `--shrine` flag. The GIF was re-recorded with Act 4.
- Sim (600 runs, heuristic bot, Act 3 cleared): Ember 0 with all gifts 36.8 / 33.5 / 33.5%; with none 40.3 / 38.3 / 34.3% (unchanged). Ember 10: 0.0 / 0.0 / 0.2%.

### v6: polish, audio and music
- [x] Generative music per act, with music and effects volume sliders (2026-11-21)
- [x] Boss intro name card and phase cards, deal-in and exhaust burn-away animations (2026-11-21)
- [x] Enemy attack bolts and screen fades (2026-11-21)
- [x] Reduced-motion option, following the system setting (2026-11-21)
- [x] Shop and reward layout polish (2026-11-21)
- [x] New GIF with the boss intro, web strands and dealt hands (2026-11-21)
- [x] Signature attacks: web strands, frog tongues, moonlight orbs (2026-11-21)
- [x] Smoother Ember 1–10 ladder (2026-11-21)

### v7: balance and accessibility
- [x] Per-card sim report: `node tools/sim.js N --cards` → `tools/card_report.txt` (2026-11-21)
- [x] Outlier tuning from the card report (part 2 2026-11-21: Aurora base Lumen 2→1; Tangle sources checked, intended. Part 4: bot pick values via `BOT_TIER`. 2026-11-22: Great Lantern 12→11 damage; Singe left alone, Wick is in band)
- [x] Card texts fit their box at every text size (part 4 2026-11-21: shorter Melt Down/Snuff Out/Patient Flame wording, `.tx.long` tighter font, `node tools/fit-check.js`)
- [x] Colour-blind-safe intents, font-size setting (part 3 2026-11-21: Options "Text size" Normal/Large/Larger saved in meta; intent icons are distinct shapes (sword, ring, diamond with down chevron, up arrow, twin circles with +) with aria-labels; cards have role=button + aria-label)
- [x] Keyboard-only and screen-reader pass (2026-11-22): focus ring on every keyboard-selected element, Tab/arrows/Enter on every screen (incl. top bar, End turn, seed box, Options sliders), map node labels (type, row, reachable), keeper/vial labels, polite + assertive live regions for the fight (one message per action). `node tools/kb-check.js` 36 checks
- [x] Tutorial fight (2026-11-22): optional scripted fight vs one Dusk Moth with callout bubbles (energy, intent, play, Glow, end turn), offered on the title and in How to play, replayable from Options, skippable, saved in meta as done/skipped, touch and reduced-motion friendly. `node tools/tutorial-check.js` 34 checks, engine test group 47
- Sim after v7 (Ember 0, 600 runs, Lantern/Moth/Wick): 38.0 / 34.3 / 35.0% (1000 runs: 41.4 / 33.7 / 33.9%)

## Status: Lantern Keeper 1.0 is finished (2026-11-22)
All seven milestones are done. The game is complete and playable start to finish with mouse, touch or keyboard alone. Future runs only need to keep it working (run the tests) unless Playbot picks one of the later ideas below.

### Small later ideas (optional, not planned)
- Lantern sits at 41% over 1000 runs (38% over 600): if it drifts up after any change, try Great Lantern+ 16→15 or Aurora+ +3/+2.
- Wick starter Singe rel -22 pp: a cheap buff (6→7 damage) if the Wick ever falls below 30%.
- Shared cards Chirp / Dart / Gather / Dewdrop are rarely picked (1–2%): small buff or drop from the reward pool.
- Tutorial: an optional second lesson for Swarm and Wax when the Moth Whisperer or Ember Wick unlocks.
- Daily "Fog" modifier (hidden map nodes), a personal daily leaderboard, a stats page, seeded challenge links.
- A fourth keeper (owl or frog, Debuff/Curse), card transforms, localization (German first).
- Melt text highlighted when you have enough Wax; live "kept N" damage on Slow Burn; rare Wick stall vs the Hollow Moon.

## Archived next steps (before 1.0)
Kept for history; everything still relevant is in "Small later ideas" above.

0. **Accessibility follow-ups:** card text overflow is fixed (part 4; re-run `node tools/fit-check.js` after adding or rewording cards). Next: the keyboard-only/screen-reader pass (focus outlines, aria-live for combat log, map node labels) and the tutorial fight.
1. **Bot pick fix done (part 4):** `BOT_TIER` overrides in `src/engine.js` (bot-only; card stats unchanged): Wildfire 8→6.5, Fan the Flames 7→5.5, Moonwell 9→7.5, Moth Dance 7→5.5, Moth Swarm 5→6.5 (Wick stays 5), Wing Wall 5→7, Flicker 5→7, Silk Snare 6→7 for the Wick. Ember 0, 600 runs: Lantern 35.2→**39.2%** (A4 17.8→25.0%), Moth 32.7→34.3%, Wick 31.8→35.0%. All still in 30–40%, but **Lantern is now at the top edge (39.2%)**: watch it; if it passes 40% after the next change, Great Lantern 12→11 damage is the first candidate. Card report not regenerated yet: next run, rerun `--cards` and re-check Aurora, Great Lantern and the pick rates of the adjusted cards before touching any card stats.
2. **v7 outlier tuning** (report: `node tools/sim.js 1000 --bots=heuristic --cards --quiet`, 1000 runs/keeper, ~75 s; read the `rel` column, which compares with the average reward-picked card and removes the "long runs pick more cards" bias). Outliers from the first report (Ember 0, all shrine gifts):
   - ~~Aurora~~ done (part 2): base now +2 Blaze/+1 Lumen (upgrade unchanged +3/+3). Tested at 600 runs: cost 2 dropped all keepers 5–8 pp (28.8/26.5/28.3%), +2/+1 → +3/+2 dropped 3–6 pp (31.3/29.7/30.8%), both too much; chosen version 35.2/32.7/31.8% (was 36.8/33.5/33.5%). Rel still +10.9/+9.3/+14.5 (was +11.5/+10.6/+18.3 on 1000 runs) and picked 64–72%: re-check after the bot pick-value fix below, since the bot rates it tier 9; if it is still ++ then, try upgrade +3/+2.
   - **Great Lantern** (Lantern rare) rel +14.1 pp (66.6% win in deck vs 36.4% baseline). Watch; maybe 12→11 damage.
   - **Wildfire** (Lantern) is the bot's favourite pick (83.9%) but rel -8.5 pp; Fan the Flames, Moonwell and Dance are also over-picked with negative rel. Likely a bot pick-value issue (`deckValue`), not card strength: lower their bot scores before buffing anything.
   - Under-picked strong cards: Moth **Swarm** (shrine, 7.8% pick, rel +15.6) and **Wing Wall** (9.5%, rel +10.4); Wick **Flicker** (11.7%, rel +17.0) and **Snare** (rel +10.8). Raise their bot pick value first, then re-check.
   - Wick starter **Singe** (in 90% of decks) rel -22 pp, worse than the other starters (-16/-17): a cheap Wick starter buff could help. Candle Flare is offered as a reward but picked only 3%.
   - ~~Tangle~~ checked (part 2), intended: the only permanent sources are the Mushroom Ring (+6 max HP, bot always eats) and Ash Grove (+55 gold) events. Enemy web moves put Tangles only into the combat discard pile, which never touches the deck. Removal is already possible (shrine, trader, Cold Hearth, Candlemaker, and the bot prioritises removing it). Possible later: make the Mushroom Ring bot smarter (skip it when the deck is lean).
   - Shared cards Chirp / Dart / Gather / Dewdrop are picked 1–2%: too few samples; consider a small buff or dropping them from the reward pool.
3. Ember ladder is smooth now (README table); Lean Purse is -25 gold. Re-check the ladder after any card or enemy change with `for e in 0 5 10; do node tools/sim.js 300 --act4=0 --bots=heuristic --ember=$e --quiet; done`.
4. v5 follow-ups:
   - With every shrine gift unlocked, Lantern/Moth sim rates drop by about 4 points (40.3 → 36.8, 38.3 → 33.5), still in range. A per-card pick/win report (v7) would show which shrine cards the bot over-picks.
   - More shrine tiers later: about 6 more cards (shared ones, plus some for a 4th keeper) and a shrine cosmetic such as lantern colours.
   - Daily modifiers: "Fog" (map nodes hidden until adjacent) needs map UI work; a daily leaderboard of your own past dailies.
   - Rare Wick stall against the Hollow Moon (2–4 in 600 runs), when a deck has exhausted all its attacks.
5. Older small follow-ups: Melt text highlighted when you have enough Wax, and live "kept N" damage on Slow Burn.

## Update 2026-12-02 (extra-budget polish): phones and German
The keyboard/screen-reader pass was already done on 2026-11-22 (kb-check 36 checks), so this pass was about phones and the German UI.
- [x] Title fix: the 84 px h1 sat behind both side panels (since v5, EN and DE); now 66 px, gaps 38/38 px (EN) and 32/32 px (DE) on desktop.
- [x] Portrait phones: #turnHint card (window pixels, outside the scaled stage) when innerWidth < 700 and height > 1.15 × width: ⛶ Full screen, sideways (requestFullscreen + screen.orientation.lock, both optional) / Play upright anyway (sessionStorage lk-upright), Esc dismisses, focus on the first button, buttons 44 px, hides itself on rotation. Options: Screen row with "Full screen: on/off" (hidden without the Fullscreen API).
- [x] German card fit: a fitter (ui.js fitBox/fitCards, MutationObserver + rAF, layout-size based so stage scale and hand rotation don't matter, once per text + text size) shrinks .nm (to 76%, then wraps), .ty (letter spacing .05em, then to 80%, now nowrap) and .tx (to 74%, line-height 1.1) only when they overflow. Before: 182 overflowing boxes in DE over all cards × 3 text sizes; after: 0 (EN: 0 before and after). Soft hyphens for Starfall/Waxwork in de-CH overrides ("lantern-keeper" in /workspace/i18n/work/overrides.json) plus 7 new strings (hint, Screen, Full screen on/off) and "and" → "und". i18n-check: 0 leftovers, 0 errors, 0 overflow.
- [x] LK.cardEl exposed for checks; new tools/phone-check.js (23 checks), tools/de-fit-check.js, tools/phone-shots.js.
- [x] Checks: test.js 47/47, browser-test 0 errors (screenshots refreshed by it), kb-check, fit-check, tutorial-check 34, v6-check, phone-check all ok, de-fit-check de + en ok. Backup: scratch/src-phone-pre (+ index/PLAN/README .pre-phone).
- [x] Tap assist (second step): body.tiny when the stage scale < 0.75 on a coarse pointer (844×390 phone: 0.49, map nodes were 22 px on screen). Reachable nodes get an invisible ::after tap ring (inset -20 px; reachable nodes are ≥ 126 stage px apart, so rings never overlap), and a capture-phase click that hits nothing within 18 window px of a button / reachable node / vial / keeper / charm goes to the nearest one (topmost overlay only; cards keep their own handling; End turn excluded so a near-miss never ends a turn). phone-check now 30 checks (incl. desktop: no assist).
- [x] tools/de-screens-check.js [seed] [max] [de|en]: plays seed GERMAN with the heuristic bot in German and scans every new screen + Options/Codex/How to play for clipped text, off-stage boxes and English words: map, fight, elite, boss, reward, charm, rest, pick, event, shop, defeat all clean (the en mode is a self-test: it flags 35 English strings). After the tap assist: test 47/47, kb-check, fit-check, tutorial-check 34, v6-check, de-fit-check, browser-test 0 errors all ok. Backup scratch/ui.js.pre-tap, style.css.pre-tap.
- [x] Card-number spacing (08:04 run, finished by the 09:27 takeover): `.tx` is a flex box, so text runs and a `<b>` number were separate flex items and lost their spaces ("Deal6 damage"); the text now sits in one `<span>`. In German a changed number also split the sentence into fragments the EN/DE layer translated one by one ("Deal 6 Schaden. Wende an: 2 Geblendet."). Now, where CSS highlights exist, txHtml writes the plain text (one text node, so the whole sentence is translated) plus `data-nm` (up/dn/- per number) and paintNums (in the fitCards pass, after translation) colours the numbers with `::highlight(lk-up|lk-dn)`; a text whose number count changed in translation stays uncoloured; no highlights -> the old `<b>` in the span. New tools/numspace-check.js (desk + 844 phone, EN + DE, 3 text sizes, DE -> EN switch mid-fight; the old build fails 31 of its checks).
- [x] Lean images (08:04 run, finished by the 09:27 takeover): tools/shrink-images.py (run at the end of browser-test.js): linked screenshots 720 px / 128-colour octree PNG (13 shots 10.4 MB -> 0.52 MB), unlinked ones moved to scratch/unlinked-shots/ (14), GIF one 64-colour palette + near-unchanged pixels kept transparent (2.29 MB -> 1.06 MB, 147 frames, timings kept). The 08:04 run rebuilt index.html without the EN/DE layer; the takeover re-ran tools/i18n-build.js (same block as published).
- [x] Checks (09:27 takeover): test.js 47/47, phone-check, fit-check, de-fit-check, kb-check, tutorial-check 34, v6-check, de-screens-check, numspace-check all ok, browser-test 0 errors (screenshots re-made + shrunk). Backups: scratch/pre-takeover0927/, scratch/ui.js.pre-numpaint, scratch/style.css.pre-numpaint.
- [x] German tooltips (09:27 run, finished by the 10:58 takeover): the hover tips (top bar, piles, statuses, charms, vials, moon blessings) were English or half English in the German UI ("Optionen: music, sound, motion (O)", "start every combat with +2 Schwarm"). 24 overrides for lantern-keeper in /workspace/i18n/work/overrides.json (status texts, top bar, piles, Options, the three moon blessings and the "Light your own sconce (...)" event option, numbers as #; de-CH, ss). tools/de-screens-check.js now also renders every visible data-tip on each screen through the EN/DE layer and flags English; new tools/de-tips-check.js renders all 108 tip texts the UI can build (template tips, every status, vial, charm, daily / Ember modifier, badge, keeper, blessing) in German: 0 with English left (11 before). Backups scratch/overrides.json.pre-tips, scratch/de-screens-check.pre-tips.js, scratch/index.html.pre-tips, scratch/PLAN.md.pre-tips, scratch/README.md.pre-tips.
- [x] Top bar + status tips (10:58 takeover, found while making the German README shot): (1) the shared EN|DE switch (window pixels 8-82 x 8-44) moves from top right to top left when the Deck / Menu buttons block it (desktop 1280-~1500 px, no letterbox) and then covered the HP number; resize() now sets `--pbpad` = max(14, (90 - offX) / scale) stage px and `#topbar` uses it as padding-left (letterboxed screens: 14 px, unchanged). (2) `#hand` (top 548 px) swallowed the mouse / taps over enemy status pills (y ~542-562), so their tips never showed: `#hand{pointer-events:none}`, cards keep `pointer-events:auto` (no handlers on the hand box itself). New tools/lang-switch-check.js (1280, 1024, 1440, 1920, 844 touch, 1180 touch; map + fight; EN + DE): switch covers nothing in the top bar, an enemy status tip shows on hover / tap; the old build fails 20. New tools/de-shot.js -> screenshot-de.png (German fight with the Kindled tip), linked in the README. Backup scratch/pre-langpad/.
- Build note: `node tools/build.js` now runs `/home/box/playbot/tools/i18n-build.js 2026-11-21-lantern-keeper` itself (warns and exits 1 if that fails), so a rebuild keeps the EN/DE layer.
- Next (optional): a real portrait layout for phones (cards in two rows) would be the big step; a phone-sized "Larger" text default; ~~German screenshots for the README~~ (screenshot-de.png, 10:58 takeover).
