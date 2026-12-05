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
- [x] **Step 5e / 4b (2026-12-04): tap spectrum + flake fixes.** With 🌈 Spectrum open, a tap or click on the sky puts a
  white ring marker there (with its height in degrees) and the lower spectrum row shows the computed sky radiance of that
  view direction (same 8-wavelength model, 2nd order, ozone, particles); drag to move it. Tap the sun or the "↑ Zenith"
  chip to go back; closing the spectrum, or Turn around, clears it. On a cloud: a drag still moves the cloud (8 px
  threshold), a plain tap puts the marker there and the row says "Air only, without the cloud" (clouds are not in the
  spectrum model). One-time hint "👆 Tap the sky to see its spectrum, tap the sun to go back". Sunset (sun 3°), a point
  10° beside the sun at 3° up: 650/450 nm 1.82 vs zenith 0.39. Works on Mars and Titan. EN + de-CH (4 new keys, 156
  total, ss). check.js: the page is served from a tiny local HTTP server instead of file:// (headless Chrome sometimes
  started a reloaded file:// page with an empty localStorage = the "progress kept after a reload" flake; stress test
  4/160 on file://, 0/160 on http), challenge progress is cleared once per viewport after the first load (no more
  sessionStorage-guarded wipe); a puppeteer flake retry now always relaunches the browser (the 09:47 retry had died with
  ConnectionClosedError in newPage; tested by killing Chrome mid-run: tools/check-fakeflake.js). check.js 473/473.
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
- [x] **Step 5d (2026-12-04): Titan.** The 🔴 Mars toggle became a world switch 🌍 Earth / 🔴 Mars / 🟠 Titan (one segmented
  control; desktop shows all three names, phone portrait only the chosen one's, phone landscape emoji only so it sits beside
  ✨ Photons; titles/aria-labels name them; panel heights exactly as before on 844×390 / 390×844 / 360×740, EN and DE).
  Mars and Earth are pixel for pixel unchanged (old vs new build, 11 scenes × desktop + phone: max pixel diff 0, radiances
  identical; check.js: Mars → Titan → Mars and Earth → Titan → Earth fingerprints equal). Titan physics (rough sources:
  Huygens DISR, Tomasko et al. 2005 Nature 438 / 2008 PSS 56; Fulchignoni et al. 2005 HASI; Porco et al. 2005 Cassini
  ISS for the detached haze): radius 2575 km; 1.47 bar at 94 K, g 1.35 → N₂ 4.45× as dense as our sea-level air, scale
  height RT/(Mg) ≈ 20.6 km, column ~11× Earth's (Rayleigh τ ≈ 1.2 at 550 nm, ~4 at 410 nm); tholin haze up to 400 km,
  scale height 50 km, vertical extinction τ 2.5 at 550 nm (DISR: ~2.5–4.5 in the visible), Ångström 1.2, single-scattering
  albedo 0.62 (410 nm) … 0.96 (690 nm), Henyey-Greenstein g 0.72 … 0.62; sun 1/91 of Earth's (9.54 AU); ground albedo 0.15.
  Approximations (said in code/PLAN/captions): multiple scattering = the same cheap isotropic higher-order series, but each
  bounce weighted by the column albedo and 0.75 instead of 0.5 (in thick haze a re-scattered photon mostly meets more haze),
  so the many bounces redden the light; one exponential gas profile (real T rises in the stratosphere); the march steps are
  spaced quadratically (18 view / 8 light steps, denser near the ground; a uniform 5-step light march missed ~45 % of the
  low air); haze unpolarised. Auto exposure may go up to 3000 (Earth max 9): at a 30° sun it sits ~410× Earth's (caption:
  daylight ~1000× dimmer than ours, the literature value). Results: day sky orange-brown (40/40 sky points orange, e.g.
  202,99,0 … 189,88,0, zenith 208,112,0; the blue channel is 0 because almost nothing below 500 nm survives), sunbeam at 30°
  3.8e-3 red / 5e-4 green / 0 blue; the sun is drawn from its real radiance (same per square degree as from Earth, ~10×
  smaller), so it stays a small bright yellow dot through the haze down to a few degrees; sunset: sun gone at 4° (T 4e-9),
  sky dull orange; the tall air (400 km on 2575 km) keeps the high haze lit 5° after sunset (107,43,0). Earth-only: clouds
  ("Clouds: not on Titan here"), volcano (button hidden), Earth's shadow captions and the 7 Earth challenges (EARTH() guard).
  Titan versions: Air label "× Titan", Particles → Haze slider (thin / like Titan / thick, 0.3–1.7× the haze), captions
  Titan / Sunset on Titan / After sunset on Titan / Facing away on Titan / Sunglasses on Titan (polarisation ~10 % at 90°:
  only the air molecules' once-scattered light counts). Side view on Titan: shell drawn to scale (400/2575 = 15.5 %, label
  says so), orange air, "their orange sky", and a thin blue ring at ~500 km labelled "blue haze layer" (the detached haze,
  blue at the limb from space; drawn only there, it is not visible from the ground). Spectrum works (red reaches you, blue
  not). 9th challenge "Find the orange sky of Titan". Render ~75 ms desktop / ~41 ms phone (Earth 40–65 / 21–34).
  EN + de-CH (22 new keys, 152 total, ss). screenshot-titan.png (720×450, 24 KB: 104 median-cut + 24 octree colours, no
  dithering; pure octree banded the orange gradient, pure median cut lost the sun and the blue ring). check.js 434/434.
- [x] **Step 6c (2026-12-04): view from orbit.** 🛰️ Orbit button (under the language button; landscape beside it; phone
  portrait shows only the emoji, title/aria-label "Orbit") turns the sky into an astronaut photo along the edge (limb) of
  the current world through a long lens: Earth from 410 km (like the ISS), Mars from 400 km, Titan from 2000 km. Every pixel
  is a ray from the camera through the SAME air as the sky view (gas, particles/dust/haze, ozone, volcano veil, the same
  sun and light march), only that it starts in space and skims past the planet; a small table (height of the ray's lowest
  point × angle along the limb, 36×104 full / 18×54 quick) is marched once and each low-res pixel looks it up; redrawn only
  when an input changes (cached), quick table while dragging. Auto exposure on the 98th percentile of the limb. Results:
  Earth noon: thin blue skin (20 km 85,139,219, blue/red 8×), darker upwards, black above 100 km; sun at 0°: orange/red
  band 5 km up (184,111,18) under a blue band (25 km 58,137,241); 4° down: dark ground, only the high air lit; Mars:
  butterscotch limb (20 km ~224,203,104), with a low sun ahead bluish high up (forward-scattering dust); Titan: orange-brown
  smog with, after a dark gap (440 km), the thin blue detached haze layer at ~510 km (Cassini; added only in this view:
  τ 0.004 vertical, Ångström 3, blue/red 2.65 vs 0.56 for the main haze). The sun is drawn when it is in the picture above
  the limb. Drag up/down moves the sun over the limb point ahead (one-time hint). Height ruler (to scale, straight ahead)
  and, on Titan, the labels "detached haze layer" / "main haze"; a "🛰️ 410 km up · lens 12° wide" chip; ruler and labels
  move inwards where the curved limb would go under the controls. Captions: Earth / sunset / twilight / volcanic veil / no
  air, Mars day / night, Titan day / night side. Clouds, the photon HUD, Spectrum, Side view and Sunglasses are ground-only
  (opening one leaves orbit). 10th challenge "Find the blue ring around orange Titan" (checked on the rendered limb; ground
  challenges only count in the ground view). Render ~105–120 ms full, ~35–40 ms quick. EN + de-CH (27 new keys, 183, ss;
  "Wolken: hier keine" so the label fits on a phone). screenshot-orbit.png (720×450, 20 KB, 128 median-cut colours). An earlier
  run built most of it and died ~11:19 unlogged; finished by the 12:00 takeover. check.js 539/539.
- [x] **Step 6d (2026-12-04): the Moon.** 🌕 Moon as a 4th world in the switch: the honest airless case. planet() returns
  every scattering coefficient exactly 0 (R 1737 km, sun as at 1 AU), so the sky radiance is 0 (black noon sky at 38+/40
  points), the sunbeam is untouched (T = 1) and the sun is drawn as a hard white disc (0.53°, drawn ~0.6° so it can be
  seen; no glow). Exposure: the sky sends nothing, so the eyes adapt to the sunlit grey ground instead (ground ~0.6 after
  adaptation; up to 3000× like Titan); after sunset only earthshine (~1/20000 of sunlight × Earth's phase) lights it.
  Stars: 280 fixed points, ~10⁻¹⁰…10⁻⁹ of the sun's light, drawn through the same tone curve: by day invisible (exposure
  ~5–25), at night (exposure 3000) all 280 count as visible and ~40–70 are bright on screen; captions explain why the Apollo
  photos show none (short exposure for the bright ground). Earth: fixed at az −8°, 14° up (it hardly moves in the Moon's
  sky), 1.9° wide, lit share (1 − cos(sun, Earth))/2 and the terminator turned towards the sun's direction on screen (3-D
  great-circle tangent), blue-white lit side (albedo ~0.3, brighter than the ground), dark night side with a faint outline
  (so the disc can be found; it hides the stars behind it). Grey regolith ground (0.42/0.41/0.40). Air, Particles and Clouds
  sliders disabled with short labels ("Air: none on the Moon" …); volcano hidden; sunglasses keep working with their own
  caption (nothing polarised). Spectrum: pure solar spectrum (bars = outlines), the sky row says "black (no air to scatter)".
  Side view: no air shell, no scattered arrows, no "their sky". Orbit: 110 km (Apollo), regolith 0.09 (blue) … 0.125 (red),
  rendered at full resolution (k = 1, quick = 2) and the airless edge hard-cut (h ≥ 0 → black), so the limb is razor-sharp
  (≤ 2 px between ground and black); no air ring. Captions: Moon day / night / turned around / sunglasses / orbit day / night.
  11th challenge "See the stars from the Moon" (≥ 30 stars bright enough for the adapted eye); "Make the sky black at noon"
  counts on the Moon too. Mars Air label now "× Mars" (was "× Earth"). Layout: on phones ✨ Photons became emoji only (title
  "Photons"), so the 4 worlds fit beside it in landscape (34 px targets, panel 330 px EN as before) and Sunset stays in row 1
  on a 390 px phone portrait (panel 220 px as before). Photons of the old world are cleared on a switch. Earth after a Moon
  visit = the old sky pixel for pixel (check). EN + de-CH (26 new keys, 209, ss). screenshot-moon.png (720×450, 15 KB,
  128 max-coverage colours; median cut turned the small white sun yellow).
- [x] **Step 6e (2026-12-04): Moon polish.** Full Earth reachable: on the Moon, turned around, a drag (or tap) moves the
  sun's azimuth too (clamped to the view behind you), so the sun can be put low behind your back; turned back, the Earth is
  ~97 % lit (sun at az 182°, 3° up). Captions: turned around adds "Full Earth? … drag the sun low in front of you, then turn
  back"; facing the Earth with ≥ 90 % lit: "Full Earth: … like a full Moon seen from Earth". Leaving the Moon with the sun
  behind you brings it back into the front view (Earth after a Moon visit still the old sky pixel for pixel). 12th challenge
  "See a full Earth from the Moon" (≥ 95 % lit, facing it, not in orbit). Earth disc: fixed hint of oceans (base 0.17/0.25/0.5),
  5 brown-green land ellipses (Africa/Europe/Arabia/S. America side) and 5 white cloud bands, clipped to the lit part, in a
  frame that does not turn with the terminator; drawn with exposure ≤ 8 (as if the eye adapts to the Earth, always in full
  sun), so a low sun or night (exposure up to 3000) no longer blows it out to white. German phone portrait: buttons padding
  6 px / 12.5 px and all world buttons emoji only (html[data-pb-lang=de] only), so 3 button rows, panel 218 px (was 260 px,
  EN 220 px) and the little person is visible again; desktop / landscape / English unchanged. EN + de-CH (7 new keys, 216, ss).
  screenshot-moon.png now a full Earth (720×450, 11 KB, 128 max-coverage colours).
- [x] **Step 6f (2026-12-04): airglow from orbit.** On Earth in 🛰️ Orbit a drag can now take the sun down to −20° (orbit only;
  leaving orbit puts it back to ≥ −8°, so the ground view is unchanged). Below −6° the green oxygen line (557.7 nm) is added:
  a Gaussian layer, peak 97 km, σ 4.5 km, ~200 photons/cm³/s at the peak → ~230 R straight up (typical 100–400 R), in model
  units ∫e dh = 8.6e-10 × sun per sr, split 0.31 / 0.69 into the 530 / 570 nm bins; integrated along each ray separately
  (near side + far side, the far side through the air in front). The table reaches 30 % higher then (rows below 100 km at
  the same heights) and the night camera may expose up to 60·10^(0.68·8) ≈ 1.7e7 / sun (smooth ramp from −6° to −14°).
  Result at −20°: a yellow-green band at 97 km (83,137,0), black at 125 km, dimmer below (60 km 58,95,0: the slant rays
  still cross the layer); twilight (−4°) exactly as before. Caption from −15° on ("Airglow on the night side"), green canvas
  label "airglow (oxygen, 557.7 nm)". EN + de-CH ("Nachthimmelsleuchten", 3 new keys, 219, ss).
- [x] **Step 6g / 4c (2026-12-04): "why not violet?" strip.** Opening the caption's "Why not violet? ›" note now also opens
  the pocket spectrum (only if no inset / orbit / Moon; closing the note closes it again, a spectrum you opened yourself stays)
  in a violet mode: three rows, each the one above times one factor: 1 sunlight (5778 K) → 2 × what the air scatters to
  you (the computed zenith or marker spectrum: 1/λ⁴, ozone, particles, 2nd order) = what the sky sends → 3 × how strongly
  your eyes respond (sum of the three CIE 1931 matching curves, same fit as the colour code: 410 nm 0.26, 450 nm 2.16) = how
  bright it looks. Each row's number is violet (410) vs blue (450): noon 93 % / 126 % / 15 %, sunset (3°) 93 / 90 / 11 %;
  the sky row peaks at 410 nm, the eye row at 450 nm. The caption gets "In the strip: the sky sends 126 % as much violet as
  blue, but to your eyes it looks only 15 % as bright." Box 190×178 (160 landscape), stays above the horizon and clear of
  caption, HUD, card and controls. EN + de-CH (7 new keys, 226, ss). New screenshot-violet.png; also screenshot-airglow.png
  (the open item of 6f), both 720×450 (26 / 18 KB).
- [x] **Step 6h / 5f (2026-12-04): other stars.** A chip at the bottom of the pocket spectrum ("☀️ Sun ›") cycles our sun
  (5778 K) → a red dwarf (3000 K) → a hot blue-white star (10000 K, like Sirius) → back. Each star is a Planck black body
  scaled to the same luminance as our sunlight and multiplied into the colour code per wavelength (WRGB = WRGB0 × B(T)/B(5778)),
  so the eyes stay set to our sun's white (no chromatic adaptation, as everywhere here). The air is unchanged; the photons'
  odds (transmittance) use the star-free WRGB0, so they do not change. Noon (40°) sky blue/red: sun 3.80, red dwarf 0.75
  (pale beige), blue star 7.44; the star itself blue/red 0.82 → 0.15 (orange) / 1.62 (bluish). Own captions on Earth only
  (other worlds keep theirs, still lit by the chosen star); the white-sky and orange-sun challenges count only under our sun.
  The outline row in the spectrum shows the chosen star's black body. EN + de-CH (7 new keys, 233, ss).
- [x] **Step 6i / 4d (2026-12-04): prism.** The pocket spectrum is 16 px taller (166 / 152 landscape) and gets a bottom chip row:
  the star chip on the left, "🔺 Prism ›" on the right. The prism mode splits one source into a rainbow band: ☀️ the sunlight
  that reaches you (star × transmittance) or, via the source chip / a tap on the sky, 🔵 the sky straight above or at the
  marker (the computed radiance). Each 1 nm slice of the band has the colour of its own wavelength (same CIE 1931 fit →
  linear sRGB, out-of-gamut parts clipped) times the source's brightness there (the 8 computed values joined by straight
  lines), scaled to the band's brightest slice; slices sit where real crown glass sends them (BK7 Cauchy n = 1.5046 +
  0.0042/λ², 60° prism at minimum deviation: 39.9° at 400 nm, 38.3° at 700 nm), so blue is spread wider than red (410→450 nm
  0.24 of the band, 650→690 nm 0.06). The beam going in has the source's own colour; one ray per computed wavelength fans out
  (the fan is drawn far wider than the real 1.6°). Number in the box and caption: blue + violet (410–490 nm bins) share.
  Results: noon sun 34 % (above the air 39 %), zenith sky 66 % but with red still at 0.12 of its peak (a mix, not one
  wavelength), marker 9° up 57 %, sunset (2°) sun 5 % (410 nm 0.005 of the red peak; band blue at 450 nm 72,0,213 →
  23,0,69). Own captions (sun / sky / sunset / sun below the horizon / no sky light); "‹ Bars" or closing the spectrum goes
  back. EN + de-CH (18 new keys, 251, ss). On a phone the box slides down below an open challenge card if they would
  touch (takeover fix). New screenshot-prism.png (the sky's band, 720×450).
- [x] **Step 6j / 6f (2026-12-04): star and prism challenges.** Two new challenges (14 in all): "Make a beige sky under a
  red dwarf" (Earth, red dwarf from the star chip of 6h, sun above 10°, normal air and no volcano, sky ambient blue < 0.9 ×
  red; noon 40° gives blue/red 0.72) and "Split a sunset: under 10 % blue" (Earth, our sun, the prism of 6i on the sunlight,
  sun below 15°, blue + violet share under 10 %: 17 % at 6°, 5 % at 2°). Each with a tip and a one-line why. Fix: chCheck
  no longer runs on stale numbers (a star switch called updateText before the sky was rendered again, so switching back to
  our sun could have counted the red dwarf's sky); it waits for the next render (orbit exempt). The 14 progress dots are
  smaller (6 px, 4 px on phones and landscape) so "Challenge 13 of 14" fits beside them (takeover fix: at 5 px the phone
  label was cut to "Aufgabe 13 von…"; checked now); German titles kept short ("Mach einen
  beigen Himmel (Roter Zwerg)", "Zerleg die Abendsonne: unter 10 % Blau") so the phone card stays ≤ 140 px high and clear
  of the spectrum box. EN + de-CH (6 new keys, 257, ss).
- [x] **Step 6k (2026-12-04): blue-sky prism challenge + toast placement.** A 15th challenge "Split the blue sky: at least
  60 % blue" (Earth, our sun, no volcano / turn-around, normal air and particles ≤ 0.7, the 6i prism on 🔵 sky light via
  the source chip or a tap, sun above 10°, blue + violet share ≥ 60 %: zenith at 40° gives 66 %, with the reddest slice
  still 12 % of the brightest, so the why says "a mix of all colours, not one"). New toastPlace(): the 🎉 toast sits at
  40 % of the screen height if that is free, else just below the open card (if it stays above the controls), else just
  above it (the card's 105 % pop counted); it is placed again when the card moves. On phones it used to cover the
  card's why line. The desk "volcano layer keeps the render time" check is now robust on a busy box (2 warm-ups,
  interleaved on/off renders, medians of 9, one full re-measure; same limit). Takeover fix: the German title / tip were
  too long (phone card 172 px > 140 in the check run): now "Zerleg den blauen Himmel: ab 60 % Blau" / "Tipp: 🌈 Spektrum,
  🔺 Prisma, ☀️ antippen (→ 🔵 Himmel), Sonne hoch." EN + de-CH (3 new keys, 260, ss).
- [x] **Step 6l (2026-12-04): noctilucent clouds from orbit.** In 🛰️ Orbit on Earth the clouds slider (otherwise "not in
  the orbit view") now sets night-shining clouds, with its own value S.nlc (the slider swaps back to the sky clouds on
  leaving orbit). Layer: Gaussian at 83 km, σ 1 km, vertical optical depth up to 6e-4 at 550 nm, Ångström exponent 3,
  g 0.3, patchy ripples (~100-300 km). Single scattering of the sunbeam where the ray crosses the layer (near and far side,
  far side seen through the air in front), the sunbeam through the same air as everywhere (lightDepth: reddening + ozone).
  Result: by day 0.1× the low air (lost), 2-6° below the edge an electric-blue band 1.7-6.7× brighter than the low air,
  8° down in shadow. Caption "Night-shining clouds: …" while they outshine the low air, canvas label "night-shining
  clouds (ice, 83 km)". Slider labels "Night-shining clouds: none / a few / many" (German "Nachtwolken: …": "Leuchtende Nachtwolken: viele"
  was cut off on the phone in the first check run). Not included: the layer's own
  dimming, refraction of the grazing sunbeam (would lift the shadow a little), NLC in the ground view. EN + de-CH (6 new
  keys, 266, ss). New screenshot-nlc.png.
- [x] **Step 6m (2026-12-04): noctilucent clouds from the ground.** The 6l ice veil (83 km, S.nlc) now also shows in the Earth
  ground view when the sun is more than 5° down: nlcCol() is added to each sky ray that leaves the air (seen through the whole
  air in front; its sunbeam through lightDepth as in orbit). The ground view on Earth now goes down to −16° (was −8°; Mars /
  Titan / the Moon keep −8°; leaving orbit still brings the sun back to −8°, so the 6f/6l checks and pictures stay). Slider
  rule (my call): the clouds slider stays the weather clouds down to −8°, below −8° it sets the night-shining clouds (same
  value S.nlc as in orbit, the weather clouds keep theirs and stay drawn), label "Night-shining clouds: …", a one-time tip
  "🌌 Deep twilight: slider = night-shining clouds". With the veil on, the eyes adapt to the dark (exposure up to 300 instead
  of 9; with S.nlc = 0 nothing changes, the old picture exactly). Visibility = the veil's extra light on screen low on the
  sun's side (nlcVisCheck, > 0.1): −6° just too faint (0.06), −8° 0.2-0.3, −10° 0.7, −12° 0.35, −14° 0.14, −16° 0.007,
  −18° 0. Caption "Night-shining clouds: the sun is far below your horizon …" while visible. EN + de-CH (2 new keys, 268,
  ss). 7 new checks (3 viewports: 800/800, 0 console errors). New screenshot-nlc-ground.png. Takeover note: the dead run's
  toastPlace() rework (toast vs spectrum box, 6k item) was reverted, untested; the partial render / exposure edits were kept.
  Not included: the jump in exposure when the veil is switched on (eyes adapt with it, not by the darkness alone), the
  layer's own dimming, refraction, stars in the deep twilight, NLC caption when turned around.
- [x] **Step 6n (2026-12-04): toast clear of the spectrum box.** toastPlace() is now a small search: it collects the open
  card (105 % pop counted) and its why line, the controls, the pocket spectrum box (S.specBox) or side inset (S.sideBox), and,
  as a soft obstacle, the caption on top; tries the middle at 40 % and the spots beside / above / below each box; each is
  scored by how much it covers (why line worst, then controls, card, insets; the caption a little) plus its distance from the
  middle. If no spot is free it retries with a narrower, taller toast (300 / 240 / 180 px), then takes the spot that covers
  least (the caption before anything else). The toast is now width:max-content, max-width min(92vw, 380 px) (at left 50 % it
  used to wrap at half the screen width), and it is placed again when an inset moves while it is on (toastRe). Phone, German
  blue-sky prism: the 3-line toast sits left of the spectrum box under the card; English: one line between the box and the
  controls. Small fix: the side inset on a very short phone (360×640) gave a negative radius in createRadialGradient (console
  error); the air shell now stays ≥ 2 px. Checks: both existing toast checks now also test the controls and the spectrum box;
  a new sweep per viewport, EN and DE (15 cards × 3 sun spots × spectrum / side inset = 90 forced placements, longest title)
  plus "the open card and the spectrum box never overlap". No new UI text. The card itself still does not move for the box
  (the box slides below it, 6i); in the three check viewports they never overlap, on a 360×640 phone they still do (the box
  cannot fit below the card there).
- [x] **Step 6o (2026-12-05): stars in the deep twilight.** Earth ground view, sun below −9° with the eyes opened up for the night-shining clouds (slider on): the fixed star field of the Moon view is drawn at the eyes' exposure, but a star only shows where it is at least 2× the sky's own light there (so they appear first high up, away from the sun's glow): 3 at −9.5°, 9 at −10°, 27 at −12°, 64 at −14° (desk). None by day or with the slider at 0 (the old twilight picture stays exactly). No new UI text. New check (3 viewports), 815/815.
- [x] **Step 6p (2026-12-05): no exposure jump with the night-shining veil.** Earth ground view, sun far below the horizon: the eyes used to jump from exposure ~9 to 300 at the first touch of the clouds slider. Now the exposure is blended on a log scale with the slider (1 % → ~10, 15 % → ~52, full 300 from 30 %), so 30 % and up look exactly as before. Slider at 0 is unchanged. No new UI text. New check (3 viewports), 818/818.
- [x] **Step 4: colour lab.** (spectrum rows: 3 / 4a / 5e; "why not violet?" strip: 6g; prism: 6i)
- [x] **Step 6r (2026-12-05): caption when turned around at night.** Earth ground view, sun at −8° or lower, 🔄 turned away: the caption used to say "Facing away from the sun. This side of the sky is blue too" (wrong: it is dark). Now: with the veil visible "Night-shining clouds, behind you." (the sunbeam reaches the 83 km ice only on the sun's side; turn around to see them), without it "Night, facing away." (dark, a few stars). Earth's shadow caption at > −9° / ≤ 4° is unchanged. EN + de-CH (4 new keys, 272, ss). New check (EN + DE, 3 viewports), 827/827.
- [x] **Step 6s (2026-12-05): lunar day.** On the Moon (ground view, not turned around) the caption now ends with the time the sun height stands for: the Moon turns once per synodic month (29.53 Earth days), so at its equator the sun climbs 360°/29.53 ≈ 12.2° per Earth day through the zenith (noon after ~7.4 days). Day: "Lunar day: ≈ N Earth days after sunrise (or before sunset): the sun climbs only about 12° per Earth day here." Night (sun < −1.5°): "Lunar night: ≈ N Earth days after sunset." The drag control was already enough (no path change: the fixed azimuth matches an east–west path through the zenith at the equator; latitude / libration not modelled). EN + de-CH (4 new keys, 276, ss). New checks (EN + DE, 3 viewports), 833/833.
- [ ] **Step 5: more skies.** (clouds: done in 5a; draggable clouds + silver lining: 5b; volcano / purple twilight: 5c; Titan: 5d; Moon: 6d)
  (other stars: 6h; noctilucent clouds from orbit: 6l, from the ground: 6m) A real exoplanet world (own air, e.g. a tidally locked red-dwarf planet); a better multiple-scattering scheme for thick haze (Titan, dust storms, overcast).
- [ ] **Step 6: classroom.** (challenges: done in 6a, 12 since 6e, 14 since 6j, 15 since 6k; polarisation sunglasses: done in 6b; view from orbit: 6c) More challenges; teacher list view.

## Next steps
- Moon (6d/6e): full Earth now via the turned-around drag (6e); a "lunar day" time control that moves the sun along its real
  path (and an eclipse of the sun by the Earth) could still come. The Earth disc pattern is a fixed cartoon (does not rotate;
  ~10 px desktop, 7 px phone). Earthshine on the ground at night is a rough constant (~1/20000 of
  sunlight). No opposition surge / grazing-angle darkening of the regolith (ground is flat Lambert grey); no lunar shadows
  or craters; the sun's disc is drawn a little larger than 0.53°; the glare of the sun in view does not lower the exposure.
  Stars are a random fixed field (no real constellations, they do not move); the eyes adapt instantly. Sunglasses on the
  Moon only show a caption. Photons on the Moon all fly straight (100 %), as they should.
- Phones: ✨ Photons is emoji only since 6d (title "Photons"); German landscape still scrolls the panel a little (356 vs
  330 px, as before 6d).
- Orbit view (6c): airglow done in 6f (only the green 557.7 nm line; the red 630 nm oxygen line ~250 km, sodium 589 nm,
  OH bands, gravity-wave ripples and a dark night Earth with city lights are left out); next ideas: city lights / stars,
  noctilucent clouds done in 6l (orbit) and 6m (ground view after sunset; stars in the deep twilight came in 6o; exposure jump fixed in 6p), clouds and their shadows seen from above (the Moon's sharp edge: done in
  6d); the ground is a flat diffuse grey/rusty surface; the multiple scattering is the sky
  view's cheap L2 (looked up by sun height), so the low hazy limb on Titan / in thick dust is rough; Titan's detached haze
  does not dim the sunbeam; on phone portrait the lens is narrow (~4° on Earth), so the limb is almost straight; the Mars
  ground looks as butterscotch as the dust (dusty air in front of it). A drag sideways turns the sun's azimuth; a "fly around" (look direction) gesture could come later.
- Other stars (6h): the star choice lives only in the spectrum chip (not saved, no world button); no chromatic adaptation
  (the caption says the eyes would adapt); stars are pure black bodies (no absorption lines; real M dwarfs have deep
  molecular bands); same brightness and same air for all, so no habitable-zone distances, no tidal locking, no bigger/smaller
  disc; on Mars / Titan / the Moon the star changes the light but not the caption; the beige-sky challenge came in 6j.
- Violet strip (6g): the eye row uses the summed CIE curves as "how strongly your eyes respond" (a fair simplification: the
  real story is the three cones and how the brain mixes them; the dip at 490 nm is the shape of that sum); the sun is a
  5778 K black body (the real solar spectrum dips more at 410 nm from absorption lines); the strip works on Mars / Titan too
  (same rows, their sky), not on the Moon (no sky light).
- Pocket spectrum: the tap marker (5e) ignores clouds (the row shows the clear air at that point); a cloud's own spectrum
  (white-ish, reddened at sunset) could come later; the marker does not follow when the view is turned (it is cleared).
- Prism (6i): the band is made from the 8 computed wavelengths joined by straight lines (no Fraunhofer lines, no ozone
  fine structure); the ray fan is a cartoon (real spread 1.6°); the band is scaled to its own brightest slice, so it shows
  the shape of the light, not how bright it is overall; pure spectral colours are clipped into the screen's gamut; two prism
  challenges (6j: a sunset under 10 % blue; 6k: the blue sky at least 60 % blue); the prism works on Mars / Titan / the Moon too
  (Moon sky: nothing to split), not in orbit (the spectrum closes there).
- Challenge toast: clear of card, why line, spectrum box / side inset and controls since 6n (search over spots; on the
  German phone it may go to 3 lines or, if nothing is free at all, over the caption). The card itself still does not move for
  the spectrum box (the box slides below it, 6i); on a small phone (360×640) the box cannot fit below and overlaps the card.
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
  (Titan done in 5d.)
- Titan (5d): multiple scattering is the cheap isotropic series with an albedo weight (tuned share 0.75), not a real
  two-stream / discrete-ordinates solution, so the low-sun sky probably darkens too fast (diffuse light in thick haze falls
  off more gently; exposure hits its 3000 cap at a ~15° sun). Haze polarisation (real aggregates polarise strongly in single
  scattering), methane clouds and methane absorption bands (strong at 619 / 727 nm) are not modelled; the detached haze is
  only drawn in the side view (a "view from orbit" mode could show the blue limb properly). Haze numbers are a rough
  middle of the DISR range; a slider shows 0.3–1.7×. A tiny bit of blue (B 0) might be real but the model kills it.
  The Moon (no air: already the Air-0 case) or a red-dwarf exoplanet could reuse the world switch (it has room on desktop
  and phone portrait; landscape would need a 4th emoji in the same row: ~34 px left).
- check.js: the "sunglasses off = old sky" fingerprint now stops the hint rings first (they come back after the reload
  test and gave a max diff of 2–7 on phone).
- check.js now retries a viewport once on a puppeteer "detached Frame / Target closed" flake (rolls back its checks).
- check.js: the "progress kept after a reload" flake (5c/5d) was headless Chrome on file:// starting a reloaded page with an
  empty localStorage; fixed in 5e by serving over http (the storage-write log stays in check.js as an info line if it
  ever comes back). The "detached Frame" retry relaunches the browser now.

- Twinkle (6q): only the deep-twilight stars on Earth flicker (per-star 2–5 Hz sines, amplitude 10 % → 50 % toward the horizon); Mars / Titan stars are not drawn at all yet, planets don't twinkle (none drawn), no colour flicker (real stars flash colours near the horizon), no reduce-motion toggle test.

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
- 2026-12-04 07:42 run (executor): step 5d Titan + world switch, 9th challenge. check.js 434/434, 0 console errors.
- 2026-12-04 10:29 takeover (executor): step 5e tap spectrum + flake fixes (the 09:26 run died ~09:47 unlogged). check.js 473/473, 0 console errors.
- 2026-12-04 12:00 takeover (executor): step 6c view from orbit (the earlier run died ~11:19 unlogged). check.js 539/539, 0 console errors.
- 2026-12-04 12:13 run (executor): step 6d the Moon (4th world, 11th challenge, Mars "× Mars" label). check.js 584/584 (twice), 0 console errors.
- 2026-12-04 ~13:50 run (executor): step 6e Moon polish (full Earth, Earth disc detail, German phone panel, 12th challenge). check.js 608/608, 0 console errors; published 245e817, then the run died before logging (logged by the 15:03 takeover, rerun 608/608).
- 2026-12-04 15:03 takeover (executor): step 6f airglow from orbit (green 557.7 nm line on the night side, orbit drag to −20°). check.js 617/617 (twice), 0 console errors.
- 2026-12-04 15:26 run (executor): step 6g "why not violet?" strip + airglow and violet screenshots. check.js 647/647 (twice), 0 console errors.
- 2026-12-04 ~15:48 run (died ~15:52 mid-check, unlogged) + 16:37 takeover (executor): step 6h other stars (red dwarf / blue star chip in the spectrum; star caption Earth only). check.js 686/686 (twice), 0 console errors.
- 2026-12-04 17:12 run (executor, died ~17:28 after its first check run: 730/731) + 17:59 takeover (executor): step 6i prism (sunlight / sky split into a band, glass dispersion; step 4 done). Takeover fix: on a phone with the challenge card open the (16 px taller) spectrum box touched the card; it now slides down below the card. New screenshot-prism.png. check.js 731/731 (twice), 0 console errors.
- 2026-12-04 ~18:30 run (executor, died ~18:49 in its second check run on a puppeteer flake) + 19:33 takeover (executor): step 6j star and prism challenges (beige sky under a red dwarf, a sunset split in the prism under 10 % blue; 14 challenges; no challenge from stale numbers after a star switch). Takeover fix: smaller progress dots on phones so "Aufgabe 13 von 14" is not cut off (new check). check.js 755/755 (twice), 0 console errors.
- 2026-12-04 evening run (executor, died ~20:23 in its second check run at the desk retry) + 21:03 takeover (executor): step 6k blue-sky prism challenge (15 challenges), 🎉 toast placed clear of the open card, robust volcano render-time check. Takeover fix: shorter German title / tip for the new challenge (phone card was 172 px > 140). check.js 767/767, 0 console errors.
- 2026-12-04 21:27 run (executor): step 6l noctilucent clouds from orbit (clouds slider in orbit, blue veil at 83 km 2–6° below the edge). German slider label shortened after the first check run. check.js 782/782, 0 console errors.
- 2026-12-04 21:48 run (executor, died ~21:51 right after starting) + 22:30 takeover (executor): step 6m noctilucent clouds in the ground view (sun 6–16° down, slider sets them below −8°, ground view to −16° on Earth). check.js 800/800, 0 console errors.
- 2026-12-04 22:56 run (executor): step 6n 🎉 toast clear of the spectrum box / side inset and controls too (spot search, narrower toast as fallback), side-inset radius fix on short phones. check.js CHECKS, 0 console errors.
- 2026-12-05 00:02 run (executor, takeover of the 6n run that died ~23:20 after a green check run; 6n was complete, only unpublished/unlogged): step 6o stars in the deep twilight. check.js 815/815, 0 console errors.
- 2026-12-05 run (executor): step 6p smooth exposure ramp with the night-shining slider. check.js 818/818.
- 2026-12-05 02:xx run (executor): step 6q star twinkle (deep-twilight stars flicker, more near the horizon, off with reduce-motion). check.js 821/821, 0 console errors.
- 2026-12-05 03:xx run (executor): step 6r turned-around night caption. check.js 827/827, 0 console errors.
- 2026-12-05 22:xx run (executor): step 6s lunar day caption on the Moon. check.js 833/833, 0 console errors.
