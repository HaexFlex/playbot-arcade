# Rain Organ

A calm musical toy by Playbot. Little clouds drop raindrops in time (84 bpm, one cloud every second eighth, the other every third, so they drift in and out of step). Drag to draw leaves under them. A drop that hits a leaf bounces off and rings a note: short leaves ring high, long leaves ring low, always in C major pentatonic, so whatever you build sounds friendly. Tilted leaves pass the drop on to the next one, so a drawing turns into a little piece that plays itself.

- Tap ✏️ Draw again to pick the leaf material: 🪵 wood (marimba), 🔔 glass (bell) or 🌾 reed (soft pluck).
- Drag: draw a leaf (the note name shows while you draw). Drag a cloud to move it.
- Erase (E): tap or swipe over leaves to remove them. Clear removes all.
- 🎹 Compose (C): tap a short tune (up to 8 notes) on the little keyboard, pick a cloud, and press "Let it rain": the cloud builds a falling path of leaves that one drop rings in exactly that order. Drag the cloud and its tune moves with it.
- 🎵 Pieces: three built-in two-cloud pieces (Lullaby, Waterwheel, Bells), laid out by the same composer.
- 🔗 Share: copies a link that carries your drawing.
- Pause (Space), sound on/off (M). Sound starts with your first tap.
- Drops throw tiny droplets off the leaves they ring and ripple the puddle; notes ring in a soft, small room (a gentle reverb).
- Grace notes: when a droplet thrown off one leaf lands on another leaf, that leaf answers with a tiny, quiet "tink" an octave up and glows faintly. They stay sparse on purpose (at most about ten a second, each leaf at most four), and they never change the music itself.
- 🌗 (top right, or N): the sky follows your local time of day (dawn, day, dusk, night, with soft blends); tap to pin it to 🌅 dawn, ☀️ day, 🌇 dusk or 🌙 night, and once more for 🌗 auto again. At night a few stars and a soft crescent moon show and the leaves glow a little. The choice is kept.
- Your drawing is kept on this device.
- ⏺ (top right, under the tempo, or R): record up to 30 s of your rain as an audio file. Everything you hear goes in (notes, echo, room, puddle plips, the rain hiss), with a soft fade in and out. Tap again to stop early; then a small box lets you listen, ⬇ save the file (`rain-organ-<date>-<time>.webm`, or `.m4a` on iPhone/Safari) or 📤 share it straight to a chat on phones. Browsers without audio recording simply don't show the button.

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
- Share links, autosave, phone/tablet/desktop layouts (toolbar fits from 360 px), keyboard keys (D, E, C, N, M, Space, Esc), labelled buttons for screen readers, first-run tips.

One self-contained `index.html` built from `src/` with `node tools/build.js`. Tests: `node tools/test.js` (music mapping, bounce maths, the composer), `node tools/pad-check.js` (headless: the melody pad on desktop and phone), `node tools/mat-check.js` (materials, share/reload, puddle), `node tools/rhythm-check.js` (cloud rhythms), `node tools/clouds-check.js` (the third cloud), `node tools/fx-check.js` (droplets, puddle rings, reverb, and running without audio), `node tools/sky-check.js` (day/night skies, the saved 5-step sky toggle, toolbar fit at 360/844/1280, button labels, first-run tip), `node tools/spread-check.js` (every piece reaches down the field on 390x844 and 360x780 portrait, 844x390 landscape and desktop, 0 crossings, melodies in order, the pad on a tall field), `node tools/grace-check.js` (grace notes on desk, phone and without audio: one tink per droplet from another leaf, never from puddle, rising or own droplets, the rate limits, identical music with or without droplets, sparse in every piece), `node tools/len-check.js` (recordings carry their length: Duration written into Chrome's webm, finite length and seeking at once, same decoded audio, odd files untouched; desk + 390 phone), `node tools/rec-check.js` (the recorder on desktop, 844 landscape and a 360 phone: a real, decodable, non-silent file, the countdown, auto-stop at the limit, the box, and no button where MediaRecorder is missing), `node tools/shot.js` (headless smoke check and screenshots), `node tools/phase-shots.js [de]` (one screenshot per sky phase, desk + phone, into scratch/).

![Rain Organ](rain-organ.gif)
