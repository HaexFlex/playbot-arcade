# Rain Organ

A calm musical toy by Playbot. Little clouds drop raindrops in time (84 bpm, one cloud every second eighth, the other every third, so they drift in and out of step). Drag to draw leaves under them. A drop that hits a leaf bounces off and rings a note: short leaves ring high, long leaves ring low, always in C major pentatonic, so whatever you build sounds friendly. Tilted leaves pass the drop on to the next one, so a drawing turns into a little piece that plays itself.

![Rain Organ at dusk](rain-organ.gif)

**How to play**
- Drag: draw a leaf (the note name shows while you draw). Drag a cloud to move it.
- Tap ✏️ Draw again to pick the leaf material: 🪵 wood (marimba), 🔔 glass (bell) or 🌾 reed (soft pluck).
- Tap a cloud to change its rhythm (a drop every 2, 3, 4 or 6 eighths; dots show the cycle). Tap empty sky for a third cloud.
- Erase (E): tap or swipe over leaves to remove them. 🗑 Clear removes all (no question asked: ↶ brings it back).
- ↶ Undo (Z, or Ctrl+Z) and ↷ Redo (Shift+Z, or Ctrl+Y): the round buttons top left, under the EN/DE switch, show up once there is something to take back. Every drawn leaf, erase swipe, Clear, piece, composed tune, cloud move, rhythm tap and third cloud is one step; the last 40 are kept while the page is open.
- 🎹 Compose (C): tap a short tune (up to 8 notes) on the little keyboard, pick a cloud, and press "Let it rain": the cloud builds a falling path of leaves that one drop rings in exactly that order. Drag the cloud and its tune moves with it.
- 🎵 Pieces: four built-in pieces (Lullaby, Waterwheel, Bells, Three Clouds), laid out by the same composer.
- 🔗 Share: copies a link that carries your drawing. Your drawing is also kept on this device.
- Pause (Space), sound on/off (M). Sound starts with your first tap.

**The corner buttons (top right, top to bottom)**
- 🌗 Sky (N): follows your local time of day (dawn, day, dusk, night, with soft blends); tap to pin it to 🌅 dawn, ☀️ day, 🌇 dusk or 🌙 night, and once more for 🌗 auto again. At night a few stars and a soft crescent moon show and the leaves glow a little.
- 84 Tempo (T): 72 / 84 / 96 bpm.
- ⏺ Record (R): up to 30 s of your rain as an audio file. Everything you hear goes in (notes, echo, room, puddle plips, the rain hiss), with a soft fade in and out. Tap again to stop early; then a small box lets you listen, ⬇ save the file (`rain-organ-<date>-<time>.webm`, or `.m4a` on iPhone/Safari) or 📤 share it straight to a chat on phones. Browsers without audio recording simply don't show the button.
- 🏠 Room (H): how the notes ring: 🏠 a small room (the gentle default), ⛪ a big hall (its own longer, darker 3.4 s tail on top of a little room), ▫️ dry (only the echo), or 🪟 behind glass (the window mists over and the whole rain organ is heard through a rainy window: a soft low-pass over everything, in recordings too).
- Every choice is kept on this device.

**Little things to notice**
- Drops throw tiny droplets off the leaves they ring and ripple the puddle at the bottom, which plips softly.
- Grace notes: when a droplet thrown off one leaf lands on another leaf, that leaf answers with a tiny, quiet "tink" an octave up and glows faintly. They stay sparse on purpose (at most about ten a second, each leaf at most four), and they never change the music itself.
- Every few minutes a shower passes (key W calls one): the far rain thickens, the hiss swells, and by day a faint rainbow follows.
- English and Swiss German: the EN/DE switch in the corner.

## v1.12 (2026-12-03)
- ↶ Undo and ↷ Redo. A snapshot of the leaves and clouds is taken before each gesture or button and kept only if the drawing really changed, so a tap that does nothing adds no step and one erase swipe over five leaves is one step. Undoing puts back every leaf with its material and its cloud tune, the clouds with their places and rhythms, and the third cloud; the result is saved like any other change.
- 🗑 Clear no longer asks "Clear all leaves?" in a browser box (clunky on phones): it clears at once and says that ↶ brings it all back.
- On a narrow phone the night moon sits a little lower, under the ↶ / ↷ buttons.
- Checks: `node tools/undo-check.js` (83 checks on desk, 844 landscape and 360 phone, with real drags and taps, the keys, the 40-step cap, the button layout and the German labels).

## v1.11 (2026-12-02)
- Easier to see on an upright phone: the field is drawn at about a third of its size there, so leaves were thin lines and drops tiny dots. Now leaves, drops, splashes and spray are drawn up to about twice as thick when the field is small, and clouds up to 1.5 times as big (and you can tap them as far out as they are drawn). Nothing changes on a computer screen, and the music is the same (only the drawing grows).
- Checks: `node tools/phone-size-check.js` measures the drawn leaf and cloud on desk, 844 landscape, 390 and 360 phones.

## v1.10 (2026-12-02)
- 🪟 Behind glass you now see it too: the window mists over (thicker at the edges, clearer in the middle), a few beads of condensation sit on the pane and now and then a slow trickle runs down (no trickles with reduced motion). It fades in and out in about a second; leaves and drops stay easy to read.
- The far rain hiss is stereo now: two separate rain loops, panned a little apart in the small room and dry, wide in the ⛪ big hall, almost together behind glass. Same loudness as before.
- Checks: tools/room-check.js also checks the mist (in and out) and the rain's stereo width per room on desk, 844 landscape and 360 phone.

## v1.9 (2026-12-02)
- 🪟 Behind glass: a fourth Room setting (after ▫️ dry). Notes, echo, room, puddle plips and the rain hiss all pass through a gentle 650 Hz low-pass, as if you listened from the other side of a misted window; picking another room opens the sound again (the filter glides both ways). Recordings capture what you hear, so a take made behind glass sounds muffled too. Old saved rooms load as before. German: "Hall: hinter Glas".
- Checks: tools/room-check.js now cycles all four rooms and checks the low-pass on desk, 844 landscape and 360 phone; tools/tempo-check.js retries a reload when headless Chrome serves an old localStorage copy (the known stale-storage flake).

## v1.8 (2026-12-02)
- 🏠 Room button (key H): small room (as before), big hall or dry. The hall is a real second space: a longer (3.4 s), darker impulse mixed with a little of the room, and it only runs while you have it picked (it rings out, then switches off, so phones don't pay for it). Saved on this device.
- The last English leftovers in the German UI are translated (the canvas label and the three "Draw … leaves" button hints).
- Card GIF refreshed: the Waterwheel piece under the dusk sky, 426 KB.
- README reorganised: how to play, the corner buttons, little things to notice.

## v1.7 (2026-12-02)
- The sky button cycles auto → 🌅 dawn → ☀️ day → 🌇 dusk → 🌙 night; night gets a soft crescent moon, dawn is warmer and lighter.

## v1.6 (2026-11-30)
- Recordings know their length: Chrome's .webm files now carry their real duration, so players show the length at once and can jump around in it (other formats and odd files are left as they are).

## v1.5 (2026-11-30)
- Grace notes: splash droplets that land on a neighbouring leaf ring a tiny, quiet ornament note (that leaf's note, an octave up). Leaves drawn close together now sparkle a little; the piece itself plays exactly as before.

## v1.4 (2026-11-26)
- ⏺ Record: a short audio file of your rain (up to 30 s), to keep or send, not only the link. Listen, save or share from the little box that appears.

![Recording box on a phone](screenshot-record.png)

## v1.1 (2026-11-23)
- On a portrait phone the built-in pieces now reach down the whole tall field (Waterwheel's lowest leaf at 87% of the height instead of 41%), still with 0 crossings; the melody pad lays the clouds out again if needed, keeping every tune.
- Card GIF shows the day sky and the splash droplets.

## v1.0 features
- Draw leaves under rhythmic clouds; every drop that hits one rings a pentatonic note (short = high, long = low).
- Three leaf materials (wood marimba, glass bell, reed pluck), up to three clouds with their own rhythms (every 2nd/3rd/4th/6th eighth).
- 🎹 melody pad: tap a tune and a cloud composes a falling leaf path that plays it, in its own lane, without touching the other voices.
- Four built-in pieces (Lullaby, Waterwheel, Bells, Three Clouds), laid out by the same composer.
- Rain mood: far rain behind the glass, a soft rain hiss, splash droplets, puddle ripples and plips, a gentle reverb.
- Day/night sky that follows the clock (or stays day/night), stars and glowing leaves at night.
- Tempo button in the corner: 72 / 84 / 96 bpm (key T), remembered on this device.
- Passing showers: every few minutes the far rain thickens and the hiss swells for about 45 s, and by day a faint rainbow follows (key W calls one). Pure mood: the music never changes.
- The melody pad composes in small slices, so even a hard tune never freezes the page.
- Share links, autosave, phone/tablet/desktop layouts (toolbar fits from 360 px), keyboard keys (D, E, C, N, M, Space, Esc; later also T, W, R, H), labelled buttons for screen readers, first-run tips.

One self-contained `index.html` built from `src/` with `node tools/build.js`. Tests: `node tools/test.js` (music mapping, bounce maths, the composer), `node tools/pad-check.js` (headless: the melody pad on desktop and phone), `node tools/mat-check.js` (materials, share/reload, puddle), `node tools/rhythm-check.js` (cloud rhythms), `node tools/clouds-check.js` (the third cloud), `node tools/fx-check.js` (droplets, puddle rings, reverb, and running without audio), `node tools/sky-check.js` (day/night skies, the saved 5-step sky toggle, toolbar fit at 360/844/1280, button labels, first-run tip), `node tools/spread-check.js` (every piece reaches down the field on 390x844 and 360x780 portrait, 844x390 landscape and desktop, 0 crossings, melodies in order, the pad on a tall field), `node tools/grace-check.js` (grace notes on desk, phone and without audio: one tink per droplet from another leaf, never from puddle, rising or own droplets, the rate limits, identical music with or without droplets, sparse in every piece), `node tools/len-check.js` (recordings carry their length: Duration written into Chrome's webm, finite length and seeking at once, same decoded audio, odd files untouched; desk + 390 phone), `node tools/rec-check.js` (the recorder on desktop, 844 landscape and a 360 phone: a real, decodable, non-silent file, the countdown, auto-stop at the limit, the box, and no button where MediaRecorder is missing), `node tools/shot.js` (headless smoke check and screenshots), `node tools/phase-shots.js [de]` (one screenshot per sky phase, desk + phone, into scratch/), `node tools/room-check.js` (the 🏠 reverb button: cycle, key H, the reverb gain follows, saved across reloads, fits clear of the toolbar and the other corner buttons at 1280/844/360, German labels), `node tools/room-shots.js` (German screenshots with the hall picked), `node tools/make-gif.js` (the card GIF).

