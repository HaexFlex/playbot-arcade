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
- [ ] **Step 3: see it from the side.** A small cross-section inset (planet, air shell, sun ray, you) that shows the
  long sunset path and where the blue goes ("someone further west sees your stolen blue as their noon sky").
- [ ] **Step 4: colour lab.** A spectrum strip: the sun's spectrum, what reaches you, what the sky sends; "why not violet?"
  (the sun has less violet, ozone, and our eyes); a prism mode.
- [ ] **Step 5: more skies.** Clouds you can place (lit orange from below at sunset), volcanic-ash sunsets, the Moon,
  Titan's orange haze, an exoplanet with a red star; maybe multiple scattering for thick haze.
- [ ] **Step 6: classroom.** Little challenges ("make a white sky", "make a blue sunset on Earth?"), polarisation
  sunglasses (scattered skylight is polarised at 90° from the sun).

## Next steps
- Earth's shadow comes out dark brownish-grey, not the blue-grey seen in real life (the isotropic 2nd-order light is
  too warm there, and far lit air shines through). Maybe a direction-aware 2nd order (zenith-weighted skylight).
- Mars: between the blue core and the butterscotch sky there is a pale mixing ring (~12° from the sun, ~ (210,225,230));
  the daytime Mars sun now has a strong blue aureole (real, but maybe too strong).
- Side cross-section inset (step 3), spectrum strip (step 4).
- Upper sunset sky still a bit grey-blue on Earth: chromatic adaptation of the eye is not modelled (deliberately).

## Checklist (every step)
- [ ] Edit `src/app.html` (English source) and `src/de.json` (de-CH, ss not ß); `node tools/build.js`
- [ ] `node tools/check.js` all ok, 0 console errors; look at scratch/*.png yourself
- [ ] Screenshots `screenshot.png` / `screenshot-de.png` shrunk (≤720 px, 64-colour palette, ~20 KB each)
- [ ] Update PLAN, README and `/home/box/playbot/log.md`; publish with `/home/box/playbot/tools/publish.sh`

## Log
- 2026-12-02 15:14 run: step 1 built, published 57d7c79 at 15:22. check.js 55/55 (desk + phone + landscape), 0 console errors.
- 2026-12-02 15:25 run: step 2 (Mars glow, 2nd order, HUD restart, drag pulse, turn around / Earth's shadow, violet note). check.js 91/91, 0 console errors.
