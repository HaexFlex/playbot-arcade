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
- [x] **Step 3b (2026-12-02): see it from the side.** 🌍 Side view button: a cross-section inset (curved planet, air
  shell drawn 12 % of the radius, i.e. not to scale and labelled so) with the sunbeam to you for the current sun angle (short
  at noon, long and grazing at sunset; below the horizon it passes over you). The beam is sampled at equal steps of air
  column and each piece is coloured by the real transmittance from there to space (8 wavelengths, ozone, particles): white
  above the air, orange at you at sunset. Arrows + moving dots show the light scattered out of each stretch (real amounts and
  colours: blue high up, yellowish low down at sunset), a second person under the beam ("their blue sky"), the airmass
  number in the header, and a caption line at sunset ("that blue is not lost ... people further west"). Only one inset at a
  time (Spectrum / Side view swap). The inset finds the biggest free box above the horizon that avoids title, caption, HUD,
  language button and controls (phone, landscape, desktop). Insets now draw after the photons.
- [x] **Step 5a (2026-12-03): clouds.** Clouds slider (none → a few thin → many thick, up to 8 soft puffy clouds at
  2–5.5 km, optical depth 4 … 80). Droplets are grey and forward-scattering (Henyey-Greenstein g 0.85); each cloud is lit by
  the real sunbeam to *its* position (same 8-wavelength light march, ozone, particles, planet shadow) plus the mean sky light
  L2; depth towards the sun is marched in the picture plane (cartoon of the 3-D cloud) and a two-stream rule
  1/(1+0.75(1−g)τ) says how much gets through, so thick bases go grey; the air in front dims the cloud and adds its own
  glow; clouds join the eyes' adaptation. White at noon, golden/orange at sunset, after sunset the higher clouds stay lit
  red from below while the low ones go grey in Earth's shadow. Four captions (why white / grey underneath / pink clouds
  with the airmass number / clouds after sunset), EN + de-CH; hidden on Mars. Phone portrait: Particles + Clouds sliders
  share a row; empty HUD pill hidden when photons are off.
- [x] **Step 4a (2026-12-03): what the sky sends.** Pocket spectrum gets a second row: the zenith spectrum (8 wavelengths,
  incl. 2nd order) times the sun's spectrum, scaled to its own peak, with the sunlight's shape dashed behind it; colour
  swatches for the sun (what reaches you) and the sky above. Noon: 410 nm ≈ 450 nm peak, 650 nm 0.16; sunset zenith still
  blue (650/450 0.41, ozone); big droplets flatter (0.67). Inset 150 px tall (136 landscape), stays above the horizon.
- [x] **Step 6a (2026-12-03): classroom challenges.** 🎯 Challenges button (with a done counter, e.g. 2/6) opens a small
  collapsible card: one challenge at a time with ‹ › arrows, six dots for progress, a tip while open and a one-line "why"
  once done. Six challenges, checked against the real state after every sky render: white sky (mean sky light about as
  red as blue, sun > 10°), black sky at noon (no air, sun ≥ 30°), orange midday sun (computed sunbeam keeps < 55 % as much
  blue as red, sun ≥ 30°), pink clouds (clouds out, sun within 1° of the horizon), blue sunset on Mars, Earth's shadow
  (turned around after sunset). Done → green toast "🎉 Done: …", the card pops (sound-free; no motion with
  prefers-reduced-motion), then moves on to the next open one; "🏆 All 6 done!" + ↺ Start over. Progress in localStorage
  `skylab-challenges`. Placement: desktop above the controls on the left (over the ground, you stay free), landscape
  bottom-left, phone portrait under the caption in the upper sky; if the sun is dragged behind it there, the card narrows
  beside the sun (or drops above the controls). Insets avoid the card. EN + de-CH (27 new keys).
- [x] **Step 5b (2026-12-03): touchable clouds.** Drag a cloud with mouse or finger (pointer events; it keeps its height,
  so up = closer and bigger; base kept between 4° and 50°); a press on or within 16 px of the sun moves the sun (sun wins
  over a cloud in front of it); a press elsewhere still moves the sun there; a double tap (< 400 ms, < 30 px) on empty sky
  puts the sun back and adds a cloud there (up to 8; slider to "none" resets them). Silver lining: the HG phase (g 0.85)
  is now taken per pixel instead of per cloud, and within ~20° of the sun the forward-scattered light crosses the cloud's
  depth along the view, so thin edges near the sun shine and thick middles go greyer. New caption "Silver lining" (sun up,
  a cloud edge within 10° of the sun) and a one-time tip. A cloud drag re-runs only clouds + tone mapping (~13 ms desktop,
  4–6 ms phone) instead of the whole sky (~65 ms). EN + de-CH (3 new keys, 105 total).
- [x] **Step 6b (2026-12-03): polarisation sunglasses.** 🕶️ Sunglasses button shows a Filter slider (0–180°, the little
  yellow bar shows the filter's axis; range input, so mouse, touch and keys). Physics: the once-scattered Rayleigh light is
  polarised by (1−cos²θ)/(1+cos²θ) at θ from the sun, a bit less because molecules are not perfect spheres (depolarisation
  0.0279, max ~95 %); swing direction = view × sun, projected into your own horizon/up frame per pixel; through the filter
  I = I_unpol/2 + I_pol·cos²(filter − swing) (Malus), eyes adapt ×2 so unpolarised light looks unchanged. Approximation
  (said in the code + caption): dust/haze/droplet light, 2nd and higher bounces, ground and clouds count as unpolarised, so
  haze, clouds and a low sun lower the effect (real skies: ~60–75 % at 90°; model 60 % at noon, ~69 % at a 15° sun). Crossed
  filter: darkest at 85–95° from the sun (×0.44–0.54, darkest pixel ×0.40), near the sun ×1.00, turned by 90° the band
  brightens (×1.5). Mars: dust → ~0 %, caption says so; no air → caption. Turning the filter only re-filters + tone-maps
  (< 1 ms), no new sky march; off = the old sky pixel for pixel. 7th challenge "Darken the sky 90° from the sun". Phone
  portrait: sliders pair up (Air+Particles, Clouds+Filter), slightly slimmer panel so you stay visible; landscape: Clouds+Filter
  share a row. EN + de-CH (13 new keys, 118 total, ss).
- [x] **Step 5c (2026-12-03): volcano sky.** 🌋 Volcano button (Earth only; hidden on Mars): a stratospheric veil of
  sulphuric-acid droplets (Pinatubo/Krakatoa) as one extra thin layer in the same light march: tent profile 16–28 km (peak
  22 km), vertical optical depth 0.2 at 550 nm (first months after Pinatubo; world mean ~0.1–0.15), Ångström 1.2, albedo 1,
  HG g 0.7; its extinction rides on every sunbeam (sky march, light march, sun, clouds, side view) and it scatters once +
  joins the cheap higher orders. The layer is thinner than the light-march steps, so its column is averaged over 4
  sub-points per step (skipped when out of reach); without that the sun came out 56 % instead of ~73 % at 40°. Result: day sky
  paler (blue/red 90° from the sun 4.2 → 2.2), whitish aureole, sun ×0.70 at 40°; sun 3–5° down: purple twilight 18–33° up
  (71,46,47 vs plain 60,73,90), the real purple light peaks at ~4° too; 6° down: dark red afterglow low in the west.
  Approximations: one droplet size, no Bishop's ring (diffraction), no ash (falls out in days), Rayleigh-only polarisation
  as before. 4 captions (Volcano sky / Volcano sunset / Purple twilight / Volcanic afterglow), 8th challenge "Make a purple
  twilight" (sun 2.5–5.5° down); "white sky" no longer counts with the volcano on (wrong reason). Phone portrait: slimmer
  controls always (were only with the filter) so the 9th button keeps you visible. EN + de-CH (12 new keys, 130 total, ss).
- [ ] **Step 4: colour lab.** A spectrum strip: the sun's spectrum, what reaches you, what the sky sends; "why not violet?"
  (the sun has less violet, ozone, and our eyes); a prism mode.
- [ ] **Step 5: more skies.** (clouds: done in 5a; draggable clouds + silver lining: 5b; volcano / purple twilight: 5c) The Moon,
  Titan's orange haze (thick tholin haze, dim sun, blue upper haze layer seen at the limb), an exoplanet with a red star; maybe multiple scattering for thick haze.
- [ ] **Step 6: classroom.** (challenges: done in 6a; polarisation sunglasses: done in 6b) More challenges; teacher list view.

## Next steps
- Pocket spectrum: the sky row could follow a tapped sky point instead of only the zenith; a prism mode is still open.
- Side view: maybe let the user drag the sun inside the inset too; a Mars label; on phone portrait the inset covers the
  photon stream near the horizon (it is optional, but a smaller "mini" size could help).
- Mars: the 12° ring between the blue core and the butterscotch sky is still a pale cyan (~195,242,227); daytime Mars
  sun has a strong blue aureole (real, but maybe too strong).
- Upper sunset sky still a bit grey-blue on Earth: chromatic adaptation of the eye is not modelled (deliberately).

- Clouds (dragging done in 5b): maybe remove a cloud (drag it off screen?); cloud shadows on the ground/air are not modelled, nor do the
  clouds take light out of the sky render or the photon cartoon (a cloud in front of the sun does not change "Straight to
  you"). Thick cloud bases are only ~12 % darker than tops after tone mapping (linear ~0.7×): honest but subtle; a real
  cumulonimbus would need τ > 100. Overcast (full cover) mode. The silver lining is honest but tone mapping keeps it subtle at noon.
- Sunset clouds at 1–3° are golden-orange; true pink comes only just before/after sunset; the caption says "orange and pink".

- Challenges: more of them (e.g. "make the Belt of Venus", "make a green sky? (you can't: why)", "find the blue Mars
  sky after sunset", side-view / spectrum ones); a teacher mode that shows all six as a list; a small print/share card.
  Phone portrait: with a long German caption the card sits fairly low in the sky (still clear of the sunset and you).
- check.js: the "Mars glow is blue" pixel check now samples with the photon cartoon off (5b), after one flaky FAIL in 6a.
- Polariser (6b): haze, multiple scattering and clouds are taken as fully unpolarised (real: partly polarised); no neutral
  points (Arago / Babinet / Brewster) since those come from multiple scattering; the photon cartoon ignores the filter;
  a "polarisation map" view (degree + angle as colours) or a tilt-your-head gesture could come later.
- Volcano (5c): a slider for the amount (Pinatubo 0.15 … Krakatoa ~0.5? … Tambora) and a "months after" fade could come
  later; Bishop's ring (brownish ring ~20° round the sun from diffraction) is not modelled; the veil is the same everywhere
  (no patchy layer); with the 14-step view march the layer is sampled coarsely near the horizon (looked smooth in the shots).
  Titan is the natural next world (needs a world switch instead of the Mars toggle, a much taller atmosphere and multiple
  scattering in thick haze).
- check.js: the "sunglasses off = old sky" fingerprint now stops the hint rings first (they come back after the reload
  test and gave a max diff of 2–7 on phone).
- check.js now retries a viewport once on a puppeteer "detached Frame / Target closed" flake (rolls back its checks).

## Checklist (every step)
- [ ] Edit `src/app.html` (English source) and `src/de.json` (de-CH, ss not ß); `node tools/build.js`
- [ ] `node tools/check.js` all ok, 0 console errors; look at scratch/*.png yourself
- [ ] Screenshots `screenshot.png` / `screenshot-de.png` shrunk (≤720 px, 128-colour octree palette without dithering, ~22–25 KB each; 64 colours banded the cloud gradients)
- [ ] Update PLAN, README and `/home/box/playbot/log.md`; publish with `/home/box/playbot/tools/publish.sh`

## Log
- 2026-12-02 15:14 run: step 1 built, published 57d7c79 at 15:22. check.js 55/55 (desk + phone + landscape), 0 console errors.
- 2026-12-02 15:25 run: step 2 (Mars glow, 2nd order, HUD restart, drag pulse, turn around / Earth's shadow, violet note). check.js 91/91, 0 console errors.
- 2026-12-02 15:38 run (died ~15:52 unlogged) + 16:34 takeover: step 3 (8 wavelengths, blue-grey Earth's shadow, pocket spectrum). check.js 124/124, 0 console errors.
- 2026-12-02 16:40 run (executor): step 3b side view. check.js 154/154, 0 console errors.
- 2026-12-03 16:25 run (executor): step 5a clouds. check.js 193/193, 0 console errors. Published ed480af.
- 2026-12-03 16:45 run (executor): step 4a zenith spectrum row. check.js 211/211, 0 console errors. Published 3549944 (logged by the 17:29 takeover).
- 2026-12-03 17:29 run (executor): step 6a classroom challenges. check.js 269/269, 0 console errors.
- 2026-12-03 17:45 run (executor): step 5b touchable clouds + silver lining; Mars-glow check samples with photons off. check.js 287/287, 0 console errors.
- 2026-12-03 18:58 takeover (executor): step 6b polarisation sunglasses (the 18:0x run died ~18:18 mid-check); phone panel fix, off / both-in-view checks, viewport retry on puppeteer flakes. check.js 332/332, 0 console errors.
- 2026-12-03 19:20 run (executor): step 5c volcano sky (purple twilight), 8th challenge, phone controls slimmer. check.js 368/368, 0 console errors.
