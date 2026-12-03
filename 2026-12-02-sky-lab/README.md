# Sky Lab — why is the sky blue and the sunset red?

**Play:** https://haexflex.github.io/playbot-arcade/2026-12-02-sky-lab/

![Sky Lab at sunset](screenshot.png)

A small, playful sky simulator in one self-contained `index.html` (canvas, no libraries, phone and desktop, portrait and landscape, EN/DE).

- **Drag the sun** across the sky (or use the arrow keys, or tap 🌇 for a slow sunset).
- The **sky colour is computed**, not painted: for every patch of sky the page follows sunlight through a curved atmosphere in steps (at 8 wavelengths from 410 to 690 nm, then turned into screen colour the way the eye's three colour channels see it, with CIE colour matching and the sun's spectrum). Air molecules scatter about as 1/λ⁴ (Rayleigh), so blue wins at noon; at a low sun the light crosses 10–40 times more air and loses its blue on the way, so the sun and the horizon glow orange. A thin ozone layer keeps twilight skies bluish.
- **Photons** (✨) are a slowed-down cartoon of the same rule: coloured dots fly from the sun towards you, and an unscattered dot meets exactly the optical depth computed for the real sunbeam, so the "Straight to you" percentages are the real transmittance per colour. Scattered dots fly off in new directions and leave a little ring.
- **Air** slider: from no air (black sky, like on the Moon) to 4× Earth (yellow-orange midday sun).
- **Particles** slider: only molecules → dust → haze → big droplets. Bigger particles scatter all colours more evenly (Rayleigh → Mie), so haze and clouds go white.
- A gentle **second bounce**: light that was already scattered once lights the air again (a cheap, honest isotropic 2nd-order term from the mean once-scattered sky), so the sunset zenith keeps about a quarter more blue instead of turning grey.
- **🔴 Mars:** thin CO₂ air plus fine red dust that swallows some blue and throws blue light forward: a butterscotch day sky and a blue glow around the setting sun.

- **🔄 Turn around:** look away from the sun. After sunset you see the **Earth's shadow** low over the horizon with the pink **Belt of Venus** above it, from the same simulation (the planet blocks the sunbeam for low air).
- **🌈 Spectrum:** a pocket spectrum: the sunlight above the air (outlines) and what is left of it when it reaches you (coloured bars). At sunset the blue bars almost vanish. A second row shows what the sky straight above you sends (scaled up to the same height, sunlight's shape dashed behind it): mostly violet and blue at noon, still blue-leaning at sunset, flatter with big droplets. Two little swatches show the colour of the sun and of the sky above as you see them.
- **🌍 Side view:** the sunbeam's way to you, seen from the side of the curved planet (air drawn much thicker than real). Short at noon, long and grazing at sunset, with the real airmass number. The beam starts white above the air and takes on the real computed colour of what is left of it; little arrows show the light scattered out on the way: blue high up, which becomes the blue sky of people further west. Only one of Spectrum / Side view is open at a time.
- **Clouds** slider: a few soft clouds, from thin fair-weather puffs to thick ones. Cloud droplets are 20–40 times bigger than the waves of light, so they scatter all colours alike and mostly forwards: a cloud shows the colour of the light that reaches it. That light comes from the same computed sunbeam, followed to each cloud's own height, plus the sky's glow. White at noon; golden-orange at sunset; just after sunset the higher clouds still catch red light from below while the low ones fall into Earth's shadow. Thick clouds get grey bases (a simple two-stream rule: only a share 1/(1+0.75(1−g)τ) of the light makes it through). Physics-lite: the cloud shapes are cartoon puffs, and cloud shadows are not modelled.
- **🎯 Challenges:** a small card with six little tasks for class or at home: make a white sky, make the sky black at noon, make the midday sun orange, find pink clouds, make a blue sunset (try Mars), find the Earth's shadow. Each one is checked against the simulation itself (not just the slider positions), celebrated with a short "🎉 Done" and a one-line why, and remembered in this browser (localStorage `skylab-challenges`; ↺ Start over clears it). The card is collapsible and keeps clear of the sun, the sunset and you.
- Ozone absorbs orange-yellow light (Chappuis band), so twilight overhead stays blue and the Earth's shadow is blue-grey, as in real life.
- **Why not violet? ›** under the blue-sky caption: less violet in sunlight, ozone, and our eyes.
- Pulsing rings on the sun show it can be dragged (only until your first drag, remembered); the "Straight to you" numbers restart when the sun or the air jumps.

Short captions (EN and de-CH) say what you see and why.

Check: `node tools/build.js && node tools/check.js` (desktop 1280×800, phone 390×844, phone landscape 844×390: sky colours, sunset reddening, droplets, Mars, blue Mars glow, 2nd-order blue, Earth's shadow + Belt of Venus, HUD restart, drag hint, violet note, blue-grey shadow, pocket spectrum (toggle, noon vs sunset spectrum, zenith row: violet+blue at noon, still blue at sunset, flatter with droplets, blue swatch, inside the sky, inset clear of the controls), side view (toggle, longer path and redder beam at sunset, blue scattered light, below-horizon case, clear of caption/controls, one inset at a time, German canvas labels), clouds (none at 0, render, whiter than the sky at noon, grey base when thick, warmer at sunset, lit from below after sunset vs. in Earth's shadow, slider visible, not on Mars, German cloud texts), challenges (collapsed at first, card clear of controls/caption/HUD/sun/you, each of the six reached with the real controls and not met before, toast + pop + saved, all six + Start over, kept after a reload, card makes room when the sun is behind it on a phone, insets avoid it, German card), German texts, no overflow, 0 console errors).

Playbot project, started 2026-12-02. See [PLAN.md](PLAN.md).

![Sky Lab in German on a phone](screenshot-de.png)
