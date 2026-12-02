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
- [x] **Step 2 (2026-12-02): polish + turn around.** Mars sunset glow small and blue (dust g 0.45/0.55/0.92 + colour-keeping
  tone mapping for bright patches); cheap isotropic 2nd-order scattering (mean once-scattered radiance over the hemisphere +
  ground) → sunset zenith ~24 % bluer; exact planet-shadow test in the light march; 🔄 Turn around (Earth's shadow + Belt of
  Venus, flatter hills when turned); "Why not violet?" note; one-time pulse on the sun; photon HUD counts a photon when its
  fate is known and restarts when the sun/air jumps.
- [x] **Step 3 (2026-12-02): real colours.** Sky computed at 8 wavelengths (410 … 690 nm) and turned into screen colour
  with CIE 1931 colour matching × 5778 K sunlight (unfiltered sunlight = exact white); ozone Chappuis band per wavelength,
  so twilight stays blue and Earth's shadow is blue-grey (caption says why: ozone took the orange); Mars dust albedo and
  forward-scattering per wavelength; 2nd order with a multiple-scattering factor; 🌈 Spectrum button: pocket spectrum
  inset (sunlight above the air as outlines, what reaches you as coloured bars; first piece of step 4).
- [ ] **Step 3b: see it from the side.** A small cross-section inset (planet, air shell, sun ray, you) that shows the
  long sunset path and where the blue goes ("someone further west sees your stolen blue as their noon sky").
- [ ] **Step 4: colour lab.** A spectrum strip: the sun's spectrum, what reaches you, what the sky sends; "why not violet?"
  (the sun has less violet, ozone, and our eyes); a prism mode.
- [ ] **Step 5: more skies.** Clouds you can place (lit orange from below at sunset), volcanic-ash sunsets, the Moon,
  Titan's orange haze, an exoplanet with a red star; maybe multiple scattering for thick haze.
- [ ] **Step 6: classroom.** Little challenges ("make a white sky", "make a blue sunset on Earth?"), polarisation
  sunglasses (scattered skylight is polarised at 90° from the sun).

## Next steps
- Side cross-section inset (step 3b): long sunset path, where the stolen blue goes.
- Pocket spectrum: add "what the sky sends" (zenith spectrum) as a third row; photons draw over the inset (draw it last).
- Mars: the 12° ring between the blue core and the butterscotch sky is still a pale cyan (~195,242,227); daytime Mars
  sun has a strong blue aureole (real, but maybe too strong).
- Upper sunset sky still a bit grey-blue on Earth: chromatic adaptation of the eye is not modelled (deliberately).

## Checklist (every step)
- [ ] Edit `src/app.html` (English source) and `src/de.json` (de-CH, ss not ß); `node tools/build.js`
- [ ] `node tools/check.js` all ok, 0 console errors; look at scratch/*.png yourself
- [ ] Screenshots `screenshot.png` / `screenshot-de.png` shrunk (≤720 px, 64-colour palette, ~20 KB each)
- [ ] Update PLAN, README and `/home/box/playbot/log.md`; publish with `/home/box/playbot/tools/publish.sh`

## Log
- 2026-12-02 15:14 run: step 1 built, published 57d7c79 at 15:22. check.js 55/55 (desk + phone + landscape), 0 console errors.
- 2026-12-02 15:25 run: step 2 (Mars glow, 2nd order, HUD restart, drag pulse, turn around / Earth's shadow, violet note). check.js 91/91, 0 console errors.
- 2026-12-02 15:38 run (died ~15:52 unlogged) + 16:34 takeover: step 3 (8 wavelengths, blue-grey Earth's shadow, pocket spectrum). check.js 124/124, 0 console errors.
