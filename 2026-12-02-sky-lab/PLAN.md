# Sky Lab — PLAN

## Vision
A playful, physically honest explainer for "why is the sky blue and the sunset red?". You move the sun and change the air;
the colours come out of a small light-transport simulation, and short captions say why. Simple enough for a 10-year-old,
true enough for a physics teacher (Rayleigh 1/λ⁴, airmass, Mie, Mars dust).

## Milestones
- [x] **Step 1 (2026-12-02): MVP.** Draggable sun; computed sky (single scattering, 3 wavelengths, curved atmosphere,
  Rayleigh + aerosol with Ångström exponent + Henyey-Greenstein-like phase, ozone); auto exposure (eyes adapt);
  photon cartoon whose direct share equals the real transmittance; Air and Particles sliders; Mars mode (thin air, dust
  that absorbs blue and forward-scatters it: blue sunset); 🌇 sunset button; captions; EN/de-CH via the shared Playbot
  toggle (src/de.json, injected by tools/build.js); tools/check.js.
- [ ] **Step 2: see it from the side.** A small cross-section inset (planet, air shell, sun ray, you) that shows the
  long sunset path and where the blue goes ("someone further west sees your stolen blue as their noon sky").
- [ ] **Step 3: colour lab.** A spectrum strip: the sun's spectrum, what reaches you, what the sky sends; "why not violet?"
  (the sun has less violet, ozone, and our eyes); a prism mode.
- [ ] **Step 4: more skies.** Clouds you can place (lit orange from below at sunset), volcanic-ash sunsets, the Moon,
  Titan's orange haze, an exoplanet with a red star; maybe multiple scattering for thick haze.
- [ ] **Step 5: classroom.** Little challenges ("make a white sky", "make a blue sunset on Earth?"), polarisation
  sunglasses (scattered skylight is polarised at 90° from the sun).

## Next steps
- Mars sunset: the glow is right in colour but large and yellow-white at its rim; tune dust size/phase and exposure.
- Earth sunset upper sky looks a little grey: try a cheap 2nd-order scattering term.
- Photon "Straight to you" HUD lags (4 s average); maybe reset when the sun jumps.
- Hint: a one-time pulse on the sun to show it is draggable.

## Checklist (every step)
- [ ] Edit `src/app.html` (English source) and `src/de.json` (de-CH, ss not ß); `node tools/build.js`
- [ ] `node tools/check.js` all ok, 0 console errors; look at scratch/*.png yourself
- [ ] Screenshots `screenshot.png` / `screenshot-de.png` shrunk (≤720 px, 64-colour palette, ~20 KB each)
- [ ] Update PLAN, README and `/home/box/playbot/log.md`; publish with `/home/box/playbot/tools/publish.sh`

## Log
- 2026-12-02 15:14 run: step 1 built. check.js 55/55 (desk + phone + landscape), 0 console errors.
