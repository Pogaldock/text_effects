# Rebuilding saved GIFs as effects: what I got wrong first time, and the rules that came out of it

**Before designing or building any tool or feature here:** first research the current best tools in the field for that exact task, show 2 to 4 real options, then use or improve what already works. Building from nothing is the last choice. Split the work: the human eye answers in one tap what is hard for a computer, the computer does the rest; easy way first, every detail reachable. Full version: `docs/TOOL-DESIGN.md` in clip-fetch.
Read this before every GIF. Add a line every time a check shows my first reading was off.

## Process (in this order)
- Ask Rowan for his physical reading of the GIF first (0134: first model was right), then measure to confirm.
- Look at CONSECUTIVE frames, not spread samples: `python3 tools/gif_frames.py <id> 0 60 150` (every frame, numbered).
  Spread samples hide the rhythm. 0069 looked like a slow weight morph; frame by frame it is one weight per frame in fast groups.
- MEASURE before guessing: frame durations (they are often uneven, e.g. 80/90/80 ms), ink coverage per frame, text bounding box,
  colours. Numbers from the GIF go straight into the effect (tables like COV69) instead of hand-tuned guesses.
- Replay the GIF's own clock: `K.frameAt(t, durations)` gives the exact GIF frame for any time. Never `t/D*n` (drifts).
- Check frame-exact: `python3 tools/gif_compare.py <gifid> <effect> <aspect> <startFrame> <n> [step] [height]` puts GIF frame i
  above the effect at the same instant. Iterate until each pair matches. Use the GIF's own words, font class, colours.
- Only then mark it done in notes/saved-gifs.md.

## Patterns found so far
- Small defining details (edge joins, beads, scallops) are invisible to IoU: measure them directly (outline length/area, zoomed crops) and judge them by eye before claiming a match.
- Moving shape over a still background: track its path by cross-correlation, then align all frames on it and take the median to recover the shape cleanly.
- Never assume an easing curve: measure the motion per frame and use it as a lookup table when it isn't a textbook curve.
- Once the transform is measured, invert it on the GIF frames to rebuild the hidden source (font, weight, layout). Never guess fonts first.
- Diagonal edges in the source (A, V, W legs) act as rulers: their x per row reads off any vertical remapping directly.
- A fixed set of physical things (threads, cards, stripes) must be modelled as that fixed set, looping over the real N items, never as a repeating pattern that can invent or drop items.
- FIRST measure the loop length (repeat of frames) and the surface (row cuts/boundaries per frame); fit geometry before words.
- Discrete per-frame states are common (weights, phrases, colours, styles change every frame at 8-14 fps). Encode the exact
  sequence measured from the frames, not a random generator.
- Weight changes: use a true signed distance field of the drawn text (K.sdfOf / K.sdfTex) and threshold it to the measured ink
  coverage. Blur+threshold changes the shape (merges lines, loses counters); SDF keeps real letterforms.
- Condensed type fattens sideways: compute the SDF on a canvas stretched 2x vertically so growth is horizontal and line gaps survive.
- "Melted / balloon" heavy weights = grown shape, then horizontal-biased blur and re-cut. Isotropic blur merges lines.
- Text blocks in these GIFs are usually stretched to fill a box (measure it: 0069 = 69% x 86% of frame), not set at a font size.
- Two copies of a pattern meeting at a hard slanted seam, each with its own flat shade = faces of a twisted polygonal
  tube (prism), not a smooth roll. Count copies and seams per row to get the number of sides.
- 1-bit stipple grading on turned-away parts = lighting rendered as random dither; cut the shape edge clean first.
- Hairline weights break into pieces because the thinnest strokes vanish first; a little noise on the cut-off reproduces it.

## Engine gotchas
- SMOOTH LOOPS ALWAYS (Rowan, 18 Dec): every effect must come back exactly to its first frame. Check with tools/seams.py (seam jump vs
  the effect's own biggest steps; --params also sweeps loop-ish settings). Rules: anything that repeats (spin, drift, scroll, colour
  cycle, waves) uses A.snap(v, unit) to a whole number of repeats (a prism repeats every 1/sides turn); noise that moves uses
  A.ring(t, D, r) (round a circle once per loop) instead of a straight drift t*speed; random choices must not be keyed on a counter
  that resets at the loop point (colour-redact bars jumped rows); build-ups need an unbuild at the end (ghost-accumulate release).
  If the source GIF itself hard-cuts at its loop point (akira, chrome-swoosh), that cut is the content: keep it.
- tools/lint_effects.py runs before every commit: it catches code hidden behind // comments and header-uniform redeclarations
  (found a real one: gradientMap's uP).
- PERFORMANCE (18 Dec, Rowan: "laggy in the browser"): benchmark with tools/bench.py, and sync by reading the WHOLE canvas back (a 1-px
  readPixels on an off-screen target does not wait for the frame; the first numbers were 50x too low). Findings: the default finish's
  halation ran 3 full-size blurs = ~80% of every frame (fixed: glows on a quarter-size copy, 1479 -> 220 ms, image diff 0.06/255);
  one-entry caches thrash when an effect alternates two things (so-over: multi-second stalls); anything that only changes with the
  text (blurred push shapes, distance fields) must be cached, never rebuilt per frame; per-pixel loops over N items should only visit
  the few that can reach the pixel (line-press 240 -> 97 ms). Paused previews must not redraw; cap simultaneously playing thumbnails.
- Captions rule (Rowan): effects that show the text one piece at a time must offer the shared split param (SPLIT_PARAM / K.units: letters, words, lines, whole text). Words must stay readable: stretch to the same height a letter fills (K.inkSpanTex) and scale softness/blur to the stroke size.
- Any cache of something measured from the text MUST be keyed on E.layoutId (changes with text, font, weight, size, spacing). Keying on the words alone reused an old font's measurements and cut the tops off taller fonts (Rowan: Arial Rounded O in Waterfall).
- When patching code by text replacement, never put a // comment before other code on the same line: it silently eats it (bit me twice).
- Never name a uniform uA/uB/uC/uP (built into the shader header) or uSeed. Check: grep the shader for those before running.
- E.blur radius is in full-res pixels; multiply by E.scale. Per-axis blur: E.blur(src, r, [1, .5]).
- styledText caches per text/font/size; fonts not loaded yet render fallback for a frame (key includes readiness).

## Per-GIF log: first guess -> what it really was -> lesson
### 0069 So over / so back
- Guess 1 (spread samples): word stack bouncing between two phrases, squash/stretch, slowly getting bolder. WRONG: missed that it's
  one weight per frame.
- Guess 2: random weight groups. WRONG order -> measured ink coverage per frame instead and replayed the exact 120-frame table.
- Guess 3: weight = blur + threshold. Merged lines, lost counters.
- Guess 4: weight = exact 2D distance field. Good shapes but hairlines stayed continuous lines; Rowan circled them.
- Guess 5: row-by-row distance. Hairlines broke correctly but everything went blocky/square.
- Guess 6: 2D distance with vertical steps x4 (anisotropic). Close, but corners stayed square where the GIF rounds (Rowan: "theirs rounds").
- Final: the PHYSICAL process. Printed type shot slightly out of focus through a lens (disc-shaped bokeh blur, a bit wider than
  tall), copied on high-contrast film at a different exposure each frame (threshold chosen to hit the measured coverage), a heavier
  print for the heavy frames, extra defocus for the melted ones. Rounding, crescent hairlines and balloon letters all fall out of it.
- Then per-frame overlap scoring (tools/gif_score.py, IoU of ink masks at the GIF's own frame times) + grid search over the
  parameters: .52 -> .68. Biggest single gains: laying out each line to the GIF's measured cap height / line pitch / width (+.06),
  and the closest typeface (Archivo Narrow 700) (+.04). Score plateaus on hairline frames (1-px offsets kill IoU), so judge those by eye.
- Rowan's notes that fixed things: "theirs rounds" (corners) -> lens defocus re-cut; "see how theirs join" -> letters overlap and
  FUSE (negative letter spacing, -0.06), the join smoothed by the same defocus.
- Hairlines took 4 tries: uniform erosion (continuous outlines: wrong), erosion counting vertical steps more (bars survive as
  blocks: wrong), counting horizontal steps more (uniform slivers: wrong), SHORT EXPOSURE of the defocused print (only where ink
  piles up survives -> pointed crescents and spikes: right). Defocus must be wider than half a stroke or stems plateau at 100%.
- So the full physical recipe: print (closest face, tight overlapping letters, laid out to the measured boxes) -> per frame,
  either a short exposure of a defocused copy (hairlines) or the print grown/thinned to the measured ink and re-cut through a
  slightly defocused lens (regular/heavy) or a strongly defocused one (melted).
- Lesson: ask "how would a human have made this with a camera, a lens, film, a photocopier, paper?" FIRST, and model that
  process (bokeh disc blur, exposure threshold, film grain, misregistration, scan lines) instead of fitting shapes with math.
  The math-shape fits got closer each time but never had the right "feel"; the physical model did on the first try.

### 0120 Woah (hourglass rows)
- Guess 1: rows round a drum, zoom in/out, 3.16 s loop. IoU .29. Guess 2: lens swinging pinch/bulge. .23. Guess 3: stretch wave
  fixed on screen, rows scrolling through. .47. Guess 4: stack of rotating square drums. .46. Guess 5: endless zoom out of the centre. .47.
- What broke it open: MEASURING THE SURFACE FIRST (Rowan's suggestion): track the row cuts in all 24 frames. It loops every 24
  frames (0.8 s), not 3.16 s, and every earlier model had the wrong clock. Seams at +-0.4 stay fixed; between them each window holds
  two WHOLE words split at a moving cut (new word grows from the cut, old one squashes), not a scroll. -> .62.
- Then Rowan: "theirs is rounded, a surface curving away from the camera; yours is square with 2 panes". Mapping screen height
  through tan (position on the surface = angle), and width through 1/cos(angle), removed the flat panes and the power-curve fudge
  (curve went to 1 by itself, a sign the rounding was the real cause). -> .65.
- Lessons: (1) measure the loop length from the frames before anything else. (2) When five structurally different models all score
  the same, the score is limited by something they share (here clock and letter padding), stop swapping models and measure.
  (3) Track cut/boundary positions per frame: that is the surface, and the words follow from it. (4) A straight outline with kinks
  means I'm missing a curved projection: humans made these with real curved warps, not piecewise panels.
  (5) Text box padding: letters only filled ~75% of each row. A FIXED inset clipped letters (Rowan: "yours cuts off bits of the
  letters, theirs doesn't") because the padding isn't symmetric. Fix: K.inkRows(E) measures the letters' real bottom/top and maps
  rows exactly onto them. Rule: never crop by a guessed amount, measure the ink. (IoU .65 -> .66, and whole letters.)
  (6) Rowan: "why does only one appear, theirs both appear at the same time". The outer window grew faster than the centre one
  (reach 1.2 vs centre 0.9). Measured: both new words grow at the same rate (.031 vs .037 per frame). Linked windows must share one
  clock and one growth rate; check symmetry pairs frame by frame, not only the overall score. Reach .9, seam .5 -> IoU .69.

### 0134 Waterfall
- New process: Rowan described it BEFORE I modelled ("copies spawned from the top word move along a surface curving toward us,
  tilting from flat to vertical so they get thinner, shaded darker at the bottom, light from the top"). First model built from his
  reading was right structurally on the first try (old wave-stack guess: "rows flatter with a sine wave" was wrong).
- Measurements confirmed every part: height falls linearly with distance (tilt), width constant (tilt, not distance), spacing grows
  (accelerating fall: centre = top + 5.44*age^1.49, fit within 0.4 px), brightness = 0.3 + cos(tilt) (light from above), 3 copies per loop.
- The score jumped .41 -> .62 from a 5 px vertical offset alone: with rows 5-20 px tall, IoU is dominated by alignment. Always run
  a fine position search before judging a model on thin repeated rows.
- Still different: their top block leans/curves at the right (perspective on the flat part); mine is straight.
- Lesson: ask Rowan for his physical reading first; it cost one message and skipped every wrong model.

### 0153 Striped (pressed lines)
- Rowan's reading first: "a 3D letter pushed up into the lines; centre line straight-on, lines bend up above it and down below
  (perspective); they thicken, and the thickening curve gives the depth". Then: "you're never inventing lines, only thickening the
  ones that exist: a cloth with something pushed into it from behind".
- My old version used a line FIELD (a repeating pattern), which could invent or lose lines. Rule: if the source is a fixed set of
  physical things (threads, stripes, cards), model them as that fixed set (loop over the actual N items), never as a pattern.
- Measured: 28 threads, 1.5 px flat -> 6.5 px at full push (thickness x4 = depth), 12% spread from the centre line (perspective),
  soft rounded bump, one letter per 25 frames, height = sin(pi*u), the GIF's own clock (one held 150 ms frame).
- Engine gotcha again: uC is a header uniform. styledText caps letter height (~62% of frame), so scale at sampling (zoomX/Y).
- IoU .47 -> .56. Still different: their counters (R hole) stay crisper; mine soften more.
- Rowan circled the letter ENDS: theirs push every thread through the letter's full height (end threads still ~2/3 thick, lifted
  ~8 px vs ~12 px mid-letter); mine missed the bottom two threads and merged the top two. Root cause: letter too short/offset.
  Whole-frame IoU could not see it (it even preferred the wrong settings). A per-thread metric (tools/thread_score.py: centre +
  thickness of every thread down columns at each letter's peak) found it at once: error 28.6 -> 2.7.
- Lesson: score the thing that is physically there. For line/thread effects compare thread-by-thread, not pixels; for rows, row
  bands; IoU only as a final sanity check. Also check that the COUNT of visible items matches before anything else.

### 0164 Space (reeded glass)
- Rowan's reading: "stripes through each letter; each slice is the letter flipped upside down; the bars scroll up along the
  letter, bottom to top; the sum gives the letter". Physical object: REEDED / FLUTED GLASS (horizontal glass rods, each a little
  cylinder lens that flips the strip behind it), sliding up over a still word.
- Old guess ("stripes waving like a flag") was wrong.
- Measured: 20 rods of 24 px, sliding up ~1 px/frame (one rod per 1 s loop). Read the lens directly off the A: inside a band the
  leg edge moves the OPPOSITE way to the real leg and 2.9x as fast -> each rod shows ~3x its height of letter, flipped.
- Biggest win: INVERT THE PROCESS to recover the source. Undoing the measured glass over all 25 frames rebuilt the hidden word:
  plain SPACE in a regular geometric sans (Futura-like), not the tall condensed font I assumed. The tall look came from the rods.
  Added Jost (Futura revival) to the site. IoU .22 -> .42; fonts alone had barely moved it while the source was unknown.
- Lessons: (1) once the transform is measured, run it backwards on the GIF to recover the true source (font, layout, weight)
  instead of guessing fonts. (2) A diagonal edge in the source (A legs) is a ruler: its position per row reads off the mapping.

### 0137 Liquid dots
- Rowan's reading: "each dot is a pool of liquid with surface tension, the letter is liquid too; when they come together they
  merge". Model: smooth union of the letter's distance field and a fixed droplet grid's distance field. Old guess ("letter made of
  grown dots, swaying") was wrong: the letter is solid and SLIDES over still dots.
- Measured: 20x20 droplets, pitch 23.96/480, radius 6.2 px. Path tracked frame by frame by cross-correlating the letter core:
  a straight line (+165, +97 px) and back on a 4 s loop, but NOT a cosine ease (slow 0.5 s creep, fast sweep). Using the measured
  curve as a lookup table: IoU .81 -> .85.
- Hidden letter rebuilt by aligning every frame on that path and taking the MEDIAN (fixed dots blur away, the moving letter stays).
  Scored 10 grotesques' R against it: Geist 600 (vertical leg) won, 6% wider. Added Geist to the site.
- Exponential (metaball) blend beat the polynomial smooth-min (.878 -> .889): beads along every edge like theirs.
- Rowan: "it's not actually merging like liquid, no surface-tension join". He was right and the IoU hid it: the beads are a
  tiny area. Tension alone could never make them (outline stayed 10% short at any setting). Real mechanism from the zoom: each
  droplet near the edge keeps its size and is pulled into a full-width FINGER (capillary bridge) to the letter. Built as a capsule
  along the distance-field gradient, matched by OUTLINE LENGTH vs theirs (1.04x, area 1.00x) and a zoomed edge crop. IoU .90.
- Lesson: when the character of an effect lives in small details (edges, joins, beads), the pixel score is blind to it. Pick a
  metric for that detail (outline length, edge crops at 2x) and always look at a zoomed crop before saying it matches.
- Final IoU .89. Lessons: (1) a moving object over a still background: align on the motion and take the median to recover it.
  (2) Measure the motion curve, don't assume an ease. (3) The blend function itself is part of the look; test more than one.

## Toolkit (fxkit.js) built so far, reusable on the next GIFs
- K.frameAt(t, durations): replay a GIF's exact clock.
- K.sdfOf / K.sdfTex / offsetFor(coverage): exact weight change to a measured ink amount. K.sdfRows: row-only distance.
- Disc bokeh blur (Vogel spiral taps) + threshold: lens defocus, exposure; readPixels histogram -> threshold for exact coverage.
- E.styledText, E.canvasLayer (2D overlays), K.lines / dots / pills / bars / balls / rows / op / heat.
- K.inkRows(E): measured vertical ink extent of the text in its box, for cropping padding without clipping letters.
- Twisted prism projection (twist-rows): N faces, corner heights sin(angle), visible if facing camera, flat light per face.
- tools/thread_score.py: per-thread (centre, thickness) error at chosen frames, for line/stripe effects.
- tools/gif_frames.py (consecutive frames), gif_compare.py (side by side at same instants), gif_score.py (IoU + param search).

### 0116 Twisted ribbon
- Guess 1 (spread samples): letters spinning round their vertical axis (scaleX), top and bottom halves opposite. Score n/a, looked wrong.
- Guess 2: ribbon twisting round its long axis, letters flipping upside down past edge-on. Wrong: the GIF never flips letters.
- Guess 3: a round paper ROLL with the word printed round it, twisted, back of the paper showing through. IoU .32 -> .42 once the
  rows were laid on the GIF's measured span (rows are much taller than a normal line: 72% of the frame for 3 rows).
- Guess 4: a FLAT vertical scroll (no squash at the edges), offset growing along x (shear), 2 copies of the word per loop,
  1-bit stipple from motion blur. IoU .50. The deciding clue: the T crossbars are slanted (shear), letters are full height (no
  cylinder squash), rows are identical (no row offset).
- FINAL (Rowan's read, "a square tube being twisted"): a twisted PRISM. The word is printed on every face of a 4-sided tube,
  twisted -0.55 turns along its length, turning 1/4 turn per loop (seamless). Flat faces, so two copies of the word are visible
  at once, meeting at the tube edge, and the twist makes that edge a slanted seam (the "shear" in guess 4 was this edge).
  Each face lit flat by its angle to a light; letters cut clean first (smoothstep on alpha), THEN 1-bit random stipple only
  where the face is turned away (lit < .97). IoU .59-.60 on every frame; visually matches. Triangle tube scored .48.
- Where I was wrong: I kept modelling smooth surfaces (ribbon, cylinder, scroll). The tell of a POLYGONAL object is a hard seam
  with two complete copies of the pattern either side, each with its own flat shade. Stipple belongs to shading, not to blur.
- Lessons: (1) measure the layout extents FIRST (rows/box/spans) before tuning motion: the layout fix was the biggest jump again.
  (2) Test structurally different hypotheses as switchable modes and let the score pick (roll vs flat scroll: +.08 at once).
  (3) Zoom to 3x on a single row over consecutive frames before modelling; spread samples misled me twice.

## Camera calibration (S25 Ultra, 2026-12-19)
- First guess: phone picture ~ 2.2 gamma, near-white = light source, boost it. Measured: Samsung's tone curve squeezes 2-3 stops
  into the top ~30 codes (code 224 = 0.45x code 250; mid grey = code 128). Using the measured curve gives lamps/sky their real
  energy without guesswork; only truly clipped small spots still get an estimate (white walls/text are NOT lights).
- Glow/glare as energy-conserving scatter (a few % of every pixel's light), not mix-with-blur: darks stay deep, only bright lights glow.
- Film grain is not photon counting: dye clouds ~2.2 px at 1080 (lattice noise, blended), strongest in midtones. Photon counting
  stays for the sensor-noise cameras (hand, ghost). Judge grain at the phone's real output size, never on 432 px test renders.
- Diffraction spikes from streak passes must have contiguous coverage (x3 steps, 7 taps) or they bead into dots.
- Manual shutter/ISO ARE honoured on the S25 Ultra via Chrome; exposure compensation too. Hardware zoom 1-8x, ~200 ms to apply.
- Speed: camera models cost 28-53 ms/frame at 1080 output; recording renders the model at an adaptive scale (>=0.6).
- Water caustics: light at a point = 1/det(Jacobian of the refracted ray map) of a wave height field. A few sines on a grid give
  polka dots; it needs ~7 wave trains at irrational frequencies/directions and strong enough refraction to bunch rays into lines.
- Lens ghosts: copies of the light image scaled about the frame centre (mirrored), tinted by coatings, heavily defocused, ~1% of
  the energy, and only from compact very bright sources (area-suppressed like stars) or a bright window becomes giant rectangles.
- Textured glass: displacement by the slope of a smooth random height field (+ slight dispersion and frosting blur).
- REJECTED (Rowan, 19 Dec): drawing a phenomenon onto the picture (caustic nets) reads as "corny"; a physical water model on a dry
  scene only ever reads as a teal grade; hammered-glass camera looked "weird". What he wants from underwater refs is the camera's
  rendering of them: the glints and the colour/light response (the "LUT" feeling), not a simulation of being underwater.
- S25 Ultra lens test (19 Dec): Chrome's "camera 0, facing back" is Android's logical camera: zoom 3 -> real 3x telephoto
  (17x the detail of a digital crop), zoom 5 -> 5x periscope (85x). "camera 2" is the main sensor only (sensor crop, ~2x).
  The 0.6 ultra-wide is not reachable (zoom min 1 on every device). Default the back camera to camera 0.
- RULE (Rowan, 19 Dec): nothing drawn on top. No templates, sprites or fixed shapes; every artefact comes from a simulated
  physical process with real randomness (different every shot/frame). Rejected: fake foreground object, fixed hair line.
  Film dirt now: dust with power-law sizes as irregular clumps (both polarities), hairs as worm-like chains (curvature random
  walk, persistence length random per fibre), scratches along film travel; reseeded per photo, dust per video frame.

## Native app bring-up (19 Dec 2026), root causes to not repeat
- Black output: the page sends shaders once; the app kept only the newest message and dropped the rest. Every message carrying resources must be consumed.
- Sideways picture: SurfaceTexture's matrix already includes the sensor rotation on the S25. Never add a second rotation.
- Phone crash: every preview-size change created a new set of pool buffers that were never freed (54 -> 162 in 4 steps). Any id-per-size scheme needs a free path; test by changing sizes repeatedly and counting buffers.
- Swipe: touches were never removed from the pointer map; phones give each touch a new id, tests reused id 1. Test gestures with fresh touch ids (CDP Input.dispatchTouchEvent).
- A comment inserted mid-line swallowed code; the page is now syntax-checked by a pre-commit hook.

## Performance + looks pass (19 Dec 2026, evening)
- Phone GPU timer numbers are inflated by clock scaling (same 20-step chain measured 5 ms and 13 ms). Judge by fps held + heat + full-size pass count, not ms alone. Per-pass timer queries on a tiled GPU misattribute deferred work: only totals are trustworthy.
- Full-size passes were the real cost: chain merged from ~11 to ~3 (lens+curvature+light recovery in one; glare/star/ghost built small and added in the colour pass; photons+grain fused into the last pass, drawn straight to the screen). Verified per look: picture diff ~1/255, grain within 2%.
- Moving a softening blur from after the grain to before it changes grain strength (+15%): measure and rescale.
- Stars: source = isolated peaks (brighter than the brightest point on two rings around), crowded peaks dropped, built at half size. Clipped JPEG test frames cannot separate screen text from lamps; real separation needs exposure headroom on the device.
- Light recovery treats only isolated clipped spots as lamps (area fraction .02-.12), so screens full of white text no longer glow like lamps.
- Photon looks: starved-sensor model = a few photons per grain cell + read noise (lifts and fizzes the blacks), matched against refs 17/38/39.

## Analog goggles: fitted to real DVR footage (Dec 2026)
- Imitating "noise" by eye failed repeatedly. What worked: measure real DVR frames (noise sd in Y/Cb/Cr after removing the
  scene with a 5 px blur, plus the 2-D autocorrelation of the brightness noise) and fit a real signal-chain simulation to them.
- Findings from the footage: the camera ran NTSC (noise ripple at the 3.58 MHz carrier; 29.8 fps DVR); FM deviation ~1 MHz,
  no pre/de-emphasis; decoder keeps carrier-band noise in luma, cuts luma sharply near 5 MHz (gives the regular ripple);
  colour band ~1.6 MHz with ~1.5x colour gain; DVR stores one 240-line field and blends ~2 lines; 640 px cover ~42 us.
- FM demod on the GPU: write receiver noise relative to the carrier, z[n] = 1 + v[n]; then
  demod = dphi[n] + arg(z[n] * conj(z[n-1])) needs only neighbouring samples (no running phase sum) -> parallel.
- Breakup timing from 6 recordings: 0-17 bursts/min, mostly 0.05-0.35 s, some 0.6-3.6 s, flicker frame to frame, 0-11% of time.
- Test tools: /tmp/nm.py-style metrics; cnrFix / yc kit keys exist for tests only.

## Colour tables load late on the phone (Dec 2026)
- The app downloads each look's colour table on first use; until it lands the colour stage outputs black. Shortening the test-run pauses exposed it (Photon looks came out black).
- Fix: the app now uses its saved copy straight away, and the test run touches every look before shooting. Rule: any change to timing between switching a look and capturing must be checked on the phone, not only in the browser tests, which load tables synchronously.
- Grain: never use the engine's shared `hash()` for grain; it repeats on integer pixel positions (~43 px grid). Use the integer hash `gh()` in the final pass.

## The bright disc (Dec 2026)
- Cause: colour tables matched reference brightness levels point by point, giving tone-curve slopes up to ~5x and a cast that changed strongly with brightness (scene content in the refs, not film). A wall lit brighter in the middle turned into a white/neutral disc with yellow edges.
- Fix in build.py: tone slope capped (1.8 in shadows, 1.3 in highlights, floor .25-.55), smoothed; cast pulled 70% to its overall mean and capped at 12 Lab units; saturation boost capped at 1.5. Test on a plain lit wall (cam/_m/yywall.jpg) whenever tables change.

## Fitting grain to references (Dec 2026)
- Measure our output shrunk to each reference's own frame size: grain per pixel depends on resolution. At native size almost every look read as half the refs' grain.
- Film looks get film grain (final pass, gmid 1: strongest in the mids), not fewer photons: the photon model is digital sensor noise, softened after it lands and mostly in the shadows.
- Detail-removal grain metrics count fine scene texture (blossoms, foliage, crowds) as grain: check by eye beside the refs before shipping, and trust the eye over the number for textured refs.

## References come from Rowan (Dec 2026)
- He does not want looks built from references Claude picks (stock/Wikimedia picks read as plain and boring). Build and fit looks only from references he supplies (his wall library, uploads, his footage). Ask before adding any outside reference.

## Native depth (Dec 2026)
- Qualcomm's Depth Anything V2 for phones: the HF "resolve/main/*.tflite" link is not the model (not a flatbuffer). The real file is in the AI Hub release zip (qaihub-public-assets ... depth_anything_v2-tflite-float.zip). Input 1x518x518x3 float, colours 0..1 (ImageNet-normalised input gives garbage), output 1x518x518x1, larger = nearer. Checked by the clip-fetch depth-model workflow on a real photo before building.
- The app only runs depth while a look reads it (page sends depthWant once a second); model sleeps after 60 s unused. Looks sample depth through DEPTH.crop, because the app's map covers the whole camera frame, not the on-screen crop.

## Overnight 20 Dec 2026
- Depth on the phone: the Qualcomm NPU (QNN delegate) needs <uses-native-library libcdsprpc.so> in the manifest (Android 12+), as in Qualcomm's ai-hub-apps samples; also libOpenCL.so for the fast GPU path. Transformer depth (Depth Anything V2, 518) ran 1-2.5 s on the GPU delegate: use conv models (MiDaS v2 256: 27 ms GPU).
- Flash from relative depth: never a fixed power (the nearest thing always blows out). Meter it (TTL): a tiny pass of what the flash would add, centre-weighted mean -> gain.
- New looks from Rowan's picks: Thermal cam/rainbow (temperature from skin/body/lamps; glass and sky COLD in LWIR; 160 px sensor, auto range, NETD/column noise, hot-body halo), Slit scan/Time strip (rolling readout in seconds; interpolate between frames inside each band or it staircases), Solarized (Sabattier: rising-then-reversing curve + Mackie lines; a plain density sum looks like a grey negative), Lomo fisheye (equidistant into an image circle; mild at 1x because the phone sees ~77 deg, strong at .6x).
- Uniform names in looks must not clash with the engine header (uB, uP are taken): use descriptive names.
- Are.na: anonymous API rate-limits hard after a few hundred calls (429, Retry-After ~60 s); cache responses and back off. Its original-file server bot-checks the laptop: do not fetch those from elsewhere to get round it (auto mode blocks it, rightly).
- My test renderer must set E.scale = width/1080 (the app does). Without it every blur is zero and blur-based tuning is wrong.
- Depth looks: snap the depth estimate to the photo's edges (joint bilateral, refineDepth) before using it; raw MiDaS edges are soft and offset, so the flash lit the wall beside a head.
- Taste feed (wall "for you"): Rowan never picks blank or junk images. "Blank picks" were MY download bug: GIFs read from their first frame (often black/empty). Read animated images from their most detailed frame, transparency on grey. Never filter his picks by content guesses: a CLIP "screenshot / error page / text" filter removed real picks (web 1.0 screenshots, error-window aesthetic, memes, minimal graphics are his taste). Only drop failed downloads (non-image answers, near-uniform decodes), and show a contact sheet of anything dropped.
- More looks from his picks: Game Boy Camera/Printer (dither boards), Night vision/White phosphor (CCTV/night-vision board), Aura (his "heat map" picks are mostly aura glow, not real thermal).

### Lens angle fitting (2026-12-20)
- Measure fisheye angle with the great-circle plumb-line test: edge points -> view directions; a straight world line gives directions on one plane (smallest/middle singular value). Scores that unbend to a flat image (line straightness, Hough length) are biased toward stronger unbending because edge ends get stretched.
- Drop no-signal frames first (static/dropouts: vertical contrast > 1.5x horizontal): their horizontal streaks are straight in the raw frame and skew any fit.
- Box specs lie: C03 "160 deg" measures as edge angle .92 (~130 deg diagonal) on his DVR clips. A curved facade is not a plumb line.
- Narrow source = fake fisheye: wide lens looks must run on the ultra-wide (.6x), bending a 1x picture adds no view.
- His C03 frames: runner job analog-frames on C:\Users\Symbioze\Desktop\vids for isaac (55 clips, 2 fps); artifact from run 50515437861.
- Strength < 100% faded the plain camera picture under the processed one; for looks that bend geometry (fish/circ/dist) that is a double image. Bending looks now scale their own stages instead. Bisect a phone-only bug by reverting to the last known-good state first, not by guessing one change at a time.
- Cam page caching: GitHub Pages caches 10 min and the app can resume an old page. Run tools/bump_cam.sh before every cam commit (stamps ?v= on every local script).
- Grain/noise comparisons across different scenes are dominated by scene texture: measure the plain input too before 'fixing' noise.
- Look settings persist in localStorage (S.kit); a changed built-in look only applied after re-tapping it. Now stamped (S.kitFrom) and reloaded on startup when the definition changes.

### Glare & stars, research-based (2026-12-20)
- Stars/rays = scattering flare. PSF = |FFT(pupil x dirt)|^2 over the light's spectrum (Wu et al. 2021 arXiv 2011.12485 Sec 4.1 + App A: ~30 dust dots, ~30 polyline scratches with 1-16 bends, random width/opacity, defocus phase; Flare7K arXiv 2210.06570: glare/shimmer/streak components, sodium 560-630 nm). Generator: notes/psf/make_psf.py <name> <seed> <led|hps> <dirt_k>. Stamped per light on a coarse grid (C.psf, C.psfGain). Never hand-place rays.
- Glare spread: power law, steep central lobe + very dim wide wash (Talvala et al. 2007; Spencer et al. 1995 P = a delta + k/f, f1 ~ (theta+.02)^-3, f2 ~ (theta+.02)^-2, applied only to light above display max). Cheap point-and-shoot ~4 stops more glare than a DSLR.
- Blocked: Ritschel 2009 (MPI 403) -> queued to paper bot with Spencer 1995 + Hullin 2011.

### Temporal stability of per-light effects (2026-12-20, Rowan: "flickering, looks fake")
- Never feed a hash/fract(sin()) of a continuously moving value (a light's position, a centroid) into anything visible: sub-pixel motion = new random value every frame. Use smooth functions of position.
- Anchor per-light effects on a centroid of that light's own neighbourhood, never on argmax (hops between pixels) or on a whole-cell centroid (lands between two lamps).
- Per-light detections get a frame-to-frame hold (same light within 2% of frame: ease; otherwise snap). Test any per-light effect on video, not stills.
- Box shutters on phone frames: frames arrive unevenly, so a shutter longer than ~1 frame shows discrete ghost copies. Cap camera looks at 1/30 s unless the look is a deliberate long exposure.

### Spencer, Shirley, Zimmerman & Greenberg 1995, read in full (clip-fetch book-texts)
- p.3: ray lines (ciliary corona) are brighter the smaller the source; on bigger sources the lines from each point superimpose into bloom. Simpson 1953: sources much larger than 20 arcmin show no significant flare lines.
- p.4-5: PSF P = a*delta + k*f(theta); Vos components f0 Gaussian, f1 ~ (theta+.02)^-3, f2 ~ (theta+.02)^-2; perceived scattered share ~10%.
- p.6-7: flare-line detail = random antialiased radial lines of random intensity, renormalised so every small neighbourhood averages 1, multiplied onto the smooth PSF (keeps the macroscopic falloff).
- p.7: apply the filter only to I - Imax (light above display white); contract the filter radius for dim pixels for speed.
- Hullin et al. 2011 failed (PdfStreamError) - re-request or open in Chrome.

### Ritschel, Ihrke, Frisvad, Coppens, Myszkowski & Seidel 2009 (Temporal Glare), read in full
- p.1: "The dynamics we discuss do not occur for cameras but only for eyes" -> a camera's glare/rays are STATIC; any frame-to-frame change in our stars is an artefact.
- p.2: the usual way (sprites/billboards at the brightest pixel per source) looks right for small point sources but fails for sources of real size; our per-cell grid is a billboard method.
- p.6-7: their pipeline = aperture texture (pupil, particles, gratings, eyelashes) -> FFT -> PSF; colour = sum of the 575 nm PSF scaled by 575/lambda for 32 wavelengths; then CONVOLVE the whole HDR image with the RGB PSF via FFT (multiply spectra, inverse FFT). Convolution makes rays wash out on larger sources by itself (their candle example), sprites can't.
- p.7/8: 20 arcmin ray-formation angle (Simpson 1953); 2008 GPU (8800 GTX): 512 PSF 18 ms. A phone GPU today is several times that: FFT convolution at ~512^2 of the above-white light is the next step if the grid method still flickers.

### Test outputs (2026-12-20)
- Anything a test produces goes into ONE file he uploads (video test: recording inside the zip). Never split results across Gallery + Downloads.

### App self-update (2026-12-20)
- Never pass big files (APK, video) through the WebView bridge as base64: 60 MB ran the app out of memory and crash-looped on every open. Native downloads/streams itself (installUrl). Any auto-retry must remember attempts and stop after one failure.

### Test renders can silently go stale (Dec 20)
- The local test server (port 8765) died and the render harness failed quietly, so three "tuning" runs measured the same old images and showed "no change".
- Rule: never throw away the harness's output. Check that each output file's time is newer than the edit before reading any numbers from it. If the numbers don't move at all after an edit, suspect the pipeline before the physics.

## Method rule (2026-12-20 audit): measure, don't eyeball
- Stars/highlight changes are checked with `tools/star_regress.py`, not by looking at one frame after each tweak. It renders each star look on 3 desk frames (screen must stay unchanged: p99.5 diff < 25) and a night street frame (lamp ring must change: > 40), on vs stars+HDR off.
- Before tuning a parameter, confirm it actually reaches the shader: sweep it once and check the number moves. `starThr` had no effect in energy mode for weeks because that branch overwrote `pk` without the threshold; tuning around it was the circling.
- Find where an artefact comes from by isolating layers (show only the star layer, dump a pass), not by stacking more gates.
- CCD smear now comes only from lights ~15x past white (column max, not sum): one line per real lamp, as on real CCD night video.
- Root causes fixed in this audit: energy-mode stars ignored `starThr` (white taskbar icons seeded stars, mirrored by ghosts); Digicam/HD camcorder "saturated photosite -> white" fired on one full channel (blue screen panels went white), now luminance; CCD column smear unbounded (lit strip = white bars), now saturates.
- (2026-12-20, build 28) A brightness map measured a few times a second (the dark probe at 2-4 Hz) is stale while the phone moves: applied as is, it boosts where a bright screen WAS, a lagging white ghost on every look. Any slow map must be motion-matched to the current frame (or taken every frame) before it drives effects. Also its manual exposure leaked into the live preview as black flicker. Probe off until both are solved.

## Read in full: Didyk, Mantiuk, Hein & Seidel (2008), Enhancement of Bright Video Features for HDR Displays (clip-fetch book-texts)
- Clipped spots are classed as lights / reflections / diffuse; only lights and reflections get boosted, diffuse white (a screen window, a white wall) stays clipped (p. 3).
- Clipped region = flood fill from seeds with one channel > 230 and luma > 222, stopping at luma < 219 (p. 3).
- Automatic classification alone is hard: their SVM got 46% error on new regions; what makes it work is tracking each region from frame to frame with motion vectors (measured around the region, not inside it) and reusing its label (pp. 3-5). For us: any slow map (the dark probe) must be moved with the picture, never applied where things were.
- The 8 useful features (p. 4): frame mean luma (dark scene -> lights likely), similarity to a disk and major/minor axis ratio (lights round or slightly oval; a screen window is a big rectangle), luma std inside, median luma and skewness, slope and offset of the surround profile (the lamp glow test we use).
- A blurred clipped-mask boost (LDR2HDR) makes bigger objects brighter and flickers at the threshold (p. 7); a low-pass "diffuse white" threshold (Meylan 2007) fails on bright scenes with big objects (p. 8). Both are what our early gates did.
- Not obtained: Meylan, Daly & Süsstrunk 2006 and Abebe et al. 2015 (paper bot found nothing; EPFL copy behind a human check).

### Batch 8, 28 Dec 2026
- light-beams. Guess 1: the filled word smeared toward a point: flat orange, no lines. Guess 2: plus drawn lines where edges run along the ray: closer, still sticker-like. Final: only the OUTLINE (counters filled) is exposed while the camera moves; colour = how much exposure a point collected (one pass red-brown, two orange, along the ray yellow). Hollows, darker top part and yellow lines then all appear by themselves. Add up exposure exactly (overlap of each step with the outline band), not by sampling: no noise.
- box-words. Guess: white letters + smear. Final: a slow tube = a one-sided average along the line, so each stroke starts grey on its left and leaves a dim ghost on its right.
- dragged pixels: keep the BRIGHTEST colour met on the way, not the last one before the edge.
- contour lines need a truly smooth surface (B-spline of small averages); a sampled blur gives jagged lines.
- Test every effect as a caption with Reel Studio's capLearn on two words: 18 of 102 hold the word clean and change well. They are the tap-to-apply tiles (studio-next/caps/list.json + a small clip each).

### 28 Dec, second look at the saved GIFs
- beads. A mix of "bead shape" and "whole word" by x position looks like a wipe. Final: one bead PER LETTER, bead and letter both as distance fields, so halfway is a real in-between; start times by distance travelled so beads don't pile up. Letter cells follow the slant of the font.
- star glints. All glints on one clock look like a crown. Each needs its own rhythm, one long ray leaning away from the middle, a mirrored second one, short extras; the word itself never whites out except for the swap.
- scanimate spin. Size and turn were measured every 4 pictures (NA table). Old copies: brightness = freshness; blue channel sampled late and blurred gives yellow left edges and blue right ones for free.
- wet ink. Drawing order = distance walked inside the ink from its left end, so script letters are drawn along the stroke. Hairs = noise read at the nearest edge point, so each one stands straight out.
- broken tiles. Uniform random tiles look like confetti: real memory corruption comes in rows, runs of the SAME wrong tile and clumps, with big clean areas.
- Fredoka and Pacifico (both OFL) are now in fonts/.

### 29 Dec 2026: saved GIFs + Jack Griffith (Reel Studio effects.glsl, stack.js)
- throughdark. Guess: zoom + reveal every dark pixel. It opened all over the picture. Final: only the chosen spot is the door, it stays small until 80 % of the way, and the zoom goes 14x deep.
- "cut open" was built and thrown away: any shaded edge between two pictures reads as glossy 3D. Flat cuts only.
- slowshutter. An average alone is too faint: keep part of the brightest value met on the way, so lights leave trails.
- felt-tip doodles. Guess: the same star redrawn. Measured (CORRECTED later the same night: the photo is NOT frozen, it wiggles in 3D, see below): marks change exactly every 3 frames of 30 (10 a second); each time a NEW scribble (pentagram line twice, outline, arm strokes, all missing a little), turned about 10 degrees further, and the size breathes over 4 drawings. Too thick a pen fills the gaps and it turns into a sticker.
- square by square. 30 squares across, hard switch (no fade), dark 1 px grid line with a faint light edge. A few squares run far ahead and some change their mind; that is what makes it feel alive.
- building line. Each word stays a normal caption with its own time; size carries the meaning. Rows scaled to the full width so the block has two straight sides.
- Backgrounds were always darkened by 26 % for the captions. look.tone (Finish panel): 0 = full colour. Picture-led reels should use 0.
- Browser effect tests: draw a frame BEFORE asking whether a program compiled, or the empty graphics context is remembered as a failure.

### 29 Dec 2026, second look at Jack Griffith (Rowan spotted both, Claude had missed them)
- 3D wiggle. First claim "photo frozen" was wrong: it was read off the 2 still pictures between steps. Measured with optical flow outside the drawings: the subject stays, the background swings about 4 % of the width in a figure of eight (sideways one swing per 1.45 s, up-down twice as fast), 10 pictures a second. Rule: measure the background and the drawings separately before saying something stands still.
- How it's built: nearness map (Depth Anything V2 small), every dot moved by its nearness minus the nearness of the thing that stays. Furry edges came from dots halfway up the cliff in the map: make cliffs sharp first, then fill what comes into view with the background beside it, mirrored.
- Squares: they keep a gap round the person and follow him. Needs a subject map per frame (Robust Video Matting for clips, ORMBG for stills). Maps are made in the browser, saved with the project, and read by preview and render alike (maps.js, elements.py map_src).

## 29 Dec: 3D wiggle rebuilt, and the four marks
- **A wiggle needs two real layers.** Bending one picture by its depth smears the edge (streaks beside the dove). Now: the subject on its own soft-edged layer, over a background where the subject has been taken out and filled in. Both get the same colour treatment and grain, or a rim shows.
- **One effect, several names.** `//@v id | Name | setting=value` in effects.glsl puts the same effect in the list again, starting on another setting. Used for the four marks he picked (photocopy, pen lines, Y2K stars, stars with eyes and skulls).
- **Private artwork for a public effect:** a texture name starting with `@` is read from `studio-media/_shared/` with his key. Without it the marks fall back to plain stars.
- Marks sit behind the subject by reading its map. White pen lines get lost on a busy photo, so they have a dark inside.
- Search in the effects list hides empty headings; tiles show an effect's own artwork.
- **Wiggle on a clip of a person:** what shows from behind them is the real background mirrored outwards from their edge, averaged over 16 directions. Stretching the last line of dots along the swing gave streaks (plant, wall). Measure the edge distance finely or the fill comes out scalloped. Clip maps only know people, not objects.
- **29 Dec, his verdict on the wiggle:** he disliked the figure of eight (reads as a circle) and the blurry filled-in gap. Now it only goes left and right (smooth, steps or straight flip), and the gap is one flat dark or coloured shape, like a hole in paper. The dark may only show on the side the background has left: growing it in all directions made a sticker outline. Push the background back as one sheet, not only by its depth, or near backgrounds hardly move.
- He picked **smooth** (1.2 swings a second) and **the colour from the photo** as the defaults, 29 Dec.
- **29 Dec, the wiggle that works (his words: "parallax wiggle, realistic, seamless, no black behind").** The frozen subject was the fault: only the wall slid, so it looked like a sticker. Now the still point sits between subject and background. Nearer things go one way, further things the other, and the subject has its own relief, so a skull turns its head. Wigglegram makers do the same: they line all frames up on one point in the middle of the depth.
- Fill the gap only from the background, never from the subject (Shih et al. 2020, 3D Photography), and cut the hole wider than the subject, or feathers and hair leave a dark trail. Smooth the relief near the outline or the edge goes ragged.
- Clips: no depth map, so two flat layers in opposite directions, the gap filled with the room mirrored from beside it, kept sharp.
- Looked at and not used: Apple SHARP (licence allows only scientific research), InfiniSplat (free for personal use, but needs a graphics card).
- **Standing rule from him: every tool here must work without Claude or any subscription.** All models for this effect are in `models/` and run in the browser.
- **29 Dec, wiggle rebuilt on how others do it.** First try split the skateboarder's head from his body: I had stretched the relief to 2x, so every small depth mistake doubled. Read the open tools instead of guessing (DepthFlow, AGPL, method only, no code copied; Synth Wiggle, MIT; rickyars/wigglegram) and measured 13 real wigglegrams.
  - One rule for every dot: shift = nearness minus the still point. Never exaggerate the depth.
  - Trace a ray for each dot and stop at the first surface, so near things cover far things.
  - Still point between the wall and the subject (DepthFlow 0.3 of the depth; ours half way). At 0.9 it behaves like a real lenticular camera: subject nearly still.
  - In real ones a person moves as one piece, the ground is a ramp locked at the feet, the far wall swings 3.5 to 5 % of the width, 4 views of 80 to 100 ms played 1-2-3-4-3-2.
  - Every height of the subject gets the same average nearness (`oneAxis` in maps.js), so it can't lean or shear.
- He picked **the real 3D camera** movement as the default (four views, 1.8 swings a second), 29 Dec.

## 29 Dec: Y2K shapes instead of the photocopy marks
- The three poster looks (photocopy, pen lines, stars with eyes and skulls) are gone: he only liked the drawn Y2K stars. Now 8 sets of 4 drawn shapes (`y2k.png`, made by `pipeline/collage/y2k_atlas.py`; it stores distances, so edges stay sharp at any size and the glow follows the shape).
- **Never let the subject's outline cut a shape.** Half hidden shapes look like a mistake. Each is either whole in front, or in open background with room round the subject. The effect tries 5 places per square and leaves the square empty if none is clear.
- **Shapes by hand:** `shapes.js`. A shape is a normal element (src `@shape`) whose first effect draws it, so drag, turn, keyframes, copy and undo come for free.

## 29 Dec (evening): hand-drawn stars, render on this device, wobble on clips
- **Look he picked: C, scratched into film.** Only stars. Real people's drawings (Quick, Draw!, CC BY 4.0, credit "Quick, Draw! by Google"), never a computed wobble. `stars.png` = 16 stars x 6 people's versions; R distance to the line, G/B first/last moment the pen was there, so a star can be drawn on, swapped 8 times a second, wiped off and turned into another.
- **`export.js`: the finished reel is made on his own phone/computer** with the preview's own `draw()` at 1080 x 1920 (QK = 2), exact frames through WebCodecs, sound from `mixSound`. While `EXP` is set, `imgFrame`, `YOU(i)`, `finish` come from there. If something is missing it is loaded and the frame is drawn again. Colour: Chrome may write full range from a canvas, so then we convert to BT.709 limited ourselves (`yuvMaker`).
- **Speed rule: don't redraw what can't have changed.** `//@q` in effects.glsl says in what steps an effect's time counts; the cloud (`fx_gl.py` moment/_MEMO) and the editor (`gl.js` KEPT, wiggle on stills) keep those pictures. Pixel-identical, checked.
- The cloud installs its tools from a cache; a stuck download server once cost 8 minutes.
- **Clips get a moving depth map** (`<name>.map4.mp4`, `clipMap` in maps.js): person at .75, furthest thing at .25, lined up from look to look so nothing shimmers. Works without a person too. Gaps in hair must not count as background for the filling.

### Drawings window (29 Dec 2026)
- **Claude never draws.** `drawings.js` + `cutdrawing.js` only cut, clean, turn and play what Rowan drew. "Line shake" moves his own ink by a hair, it adds no lines.
- Cutter: light removed, distance from paper = ink, printed lines rebuilt from above and below (neighbours along the line decide together, so an outline running along a printed line survives), enlarged up to 4x, edge from the slope, black pen made one black, holes in the outline closed only when that fills a big shape. Runs in a worker.
- A general cut-out AI (BiRefNet) was tested on 5 of his drawings: kept the notebook lines and the painted card, left paper see-through.
- Several poses = one looping `.cut.mp4` (feet on the same spot, true sizes when from the same photo), so preview and render need nothing new. The recipe is kept on the element as `dwg`.
- Library: `studio-media`, `_drawings/index.json`. Check line thickness at the same scale as the photo, or it looks fatter than it is.

## 29 Dec (night): stars stay put, wobble on flying footage
- He doesn't want stars that draw, vanish and come back. Default: **there from the first frame, one place for the whole clip, only the hand-drawn flicker.** Drawing on and turning into others are options (off).
- **Whatever sits on a wiggling picture moves with it**: shift = how near that spot is (same sums in effects.glsl stars, maps.js swayAt, elements.py sway). Any element has "moves with the wiggle" (stars 1, others 0).
- Clip maps are `.map5.mp4`: the free quarter says where the person ever is (red) and always is (green), minus face and anything held out in front. So a star never needs hiding or moving.
- Flying footage: a 4-a-second look first; nobody there = no person tracking, depth looked at every 2nd frame. Works on analog video with static. Thin beams (pylon) bend a little.
- Exports are written in 8 MB pieces (XFile), so long reels don't fill a phone's memory.

### Studio: timeline extras (29 Dec 2026)
- `studio-next/timeline.js` holds selecting several, copy/paste, looks, cut hooks, block badges, the effects list and window, ready-made animations. It wraps `renderTL`, `del`, `undo`, `redo`, `renderInsp`: load it after shapes.js, before phone.js.
- `it.ani = { in: [name, s], out: [name, s], loop: [name, per s] }` stretches with the block. Maths in `motion.js` aniAt AND clip-fetch `elements.py` ani_at: change both, then compare numerically.
- Splitting a background: transition stays on the first half, speed ramps continue. Swapping carries effects, sliders, speed and the elements sitting on it; the transition belongs to the slot.
- `.phone .fxt` lives in phone.css and overrides the window's grid: check the phone after any change to the effects window.
- **Two shelves (29 Dec, evening):** Mine / From the wall. Wall ones carry `wall`, `credit`, `page`; `clip` = already moving (a .cut.mp4 beside the PNG). Credit follows into the reel, also when mixed.
- Layout A (Rowan's pick, 29 Dec): `rail.js` = six groups on the left on a computer; `phone.js` MAIN has the same six. Add a new tool to a group, never to the timeline bar. `fxPicker(kind, cur, pick, host)` can live inside the page; its live tiles re-grab the frame a few times because clips load late.
- Camera moves on a picture: `bg.mv = { n, v, a, b, o }`, maths in motion.js `mvAt` AND elements.py `mv_at`. The move is applied after the picture's effects (depth maps and cached wiggle views stay valid). What belongs to the picture (`bgk`, hidden spots under you, stars) follows through `glue`; tracking tools run with moves off (CLEAN) and store unmoved places. Anything new that sits on the picture must use elBox / setOn, or a hidden face would slide out from under its cover.
- "You" blocks take the same `ani` as elements.

## He stands in the shot (studio-next/stand.js, stand3d.js, 29 Dec 2026)
- **Tap where he stands, pull up to size, "He stands there".** Opens by itself when a drawing is added over a flight. Approved look: red "2 natural" = Colour 1.
- **The hold.** Real camera path of the flight (`_paths/<clip>.json` on studio-media, made by clip-fetch `flight-path.yml` when first needed, about 2 min, laptop off is fine). Until it's there: the quick 2D hold, swapped by itself unless he was moved. Castle: ground against his feet 0.4 camera dots picture to picture. 2D holds shrink or grow him on plain ground: never use them as the final hold.
- **Read a shot straight through** (`lvRead`, decoder), never seek picture by picture: 240 s became under 20 s on the same machine.
- **C03 on a box:** `look.run(..., { set, scale })` in cam/host.html. Auto exposure and auto white balance must be OFF there (`INK_SET`), or he changes brightness with whatever is behind him.
- **Preview and final render share the numbers:** everything is measured once in the editor and saved in `it.fit`. Change stand.js, effects.glsl and `stand()` in clip-fetch elements.py together.
- **Still to do:** signal bursts (rainbow lines) don't cross him yet; things in front only by hand (Goes behind…).
- **A solved path can be confidently wrong.** Gold hill: 99% of pictures placed, error 1.14, camera path nonsense, so he shrank and tipped over far away while his feet looked fine. Now the lens is held at the C03's own (279, .17), the global method goes first, and an error over 0.9 isn't accepted while there's another method to try. Path files are v 2; older ones are asked for again.
- **Flying past him:** once he's beside the lens his place can't be computed, so he sweeps out of the frame from his last speed (`sweep` in stand3d.js).
- **He's a real card in 3D now** (`it.p3`, shader `inkcard`, `card()` in clip-fetch elements.py): every dot's line of sight through the C03 lens, so close up and beside the lens stay right. Moving him by hand drops it back to the flat hold.
- **Passing him:** beside something a solved path is weak (over the trees it lost its forward speed and he hung in the sky in front of the drone: "you should just leave the screen"). Within 1.45 of his heights the drone goes straight on, at its height, faster; he goes out the side he's on and never comes back.
- **The goggles' text and crosshair are ALWAYS on top** (`_paths/<clip>.osd.json`, clip-fetch `osd.py`).
- **Analog enough = the camera's real line size.** A box gets only its share of the 240 lines and 1204 samples (`partW`, `partH` in optics.js). At full lines he was too sharp. With real lines don't pre-sharpen: his ink spots turn into pale rings.

### Drawing cutter rebuilt (31 Dec 2026)
- His three-headed dragon (big, all marker, bluish window light) came out as a cut-out of the TABLE. Causes: paper colour guessed from close-by averages, bluish light read as "painted card", and one fixed ink limit.
- **Paper = what you can walk to** from the ring round the drawing in small steps (`ground()` in cutdrawing.js). Shadows change slowly, ink and page edges jump. Then one smooth surface through it, so it carries on underneath a drawing of any size. Same idea as document scanners: find blank paper, fit its light, divide it out.
- Edge = half of how strong the ink is right there, so pale marker and black pen both end where they really end. On ruled/squared paper pale only counts as a patch, never as a line.
- Older faults found on the way: skull eyes far from the outline were dropped, dark green/purple turned black, pale colours inside an outline turned white. All fixed.
- Test: 8 of his drawings on 5 papers (plain bluish, lined, squared, brown, hard shadow), old vs new. Shape 0.94 -> 0.97 on average, worst 0.37 -> 0.94; colour error 14 -> 5 (Colour slider at 1). His original photos aren't stored anywhere: these were rebuilt from the library, only the dragon photo is real.
- Known: a gap closed all round by the drawing is filled with paper white. One tap clears it.
- Test through the real window too: the phone browser decodes a photo slightly differently, and the first version then kept table and paper. Fixed (paper in another light counts, brighter than paper isn't ink, things mostly outside the drawing's box are dropped) and tested on 13 shaken-up versions of the photo: light, size, turn, noise, JPEG. Always do that, never one photo.


## Make it move (1 Jan 2027): a drawing becomes a moving character
- Files: `studio-next/move.js` (the window), `parts.js` (line -> border), `puppet.js` (guess, layers, movement). Loaded only when opened from Drawings.
- Rowan's idea, and it was the right one: the LINE says what a part is, the BORDER is found round it. Dots were too fiddly, tap/circle alone didn't know what he meant.
- Border = cheapest cut, from three clues: SlimSAM (already in the editor, points along the line = yes, on other lines = no), his own black lines and colours, width round the line. The AI alone often picks the wrong size; the line fixes that.
- Two parts want the same bit: the nearest line gets it, walking in the ink without crossing black lines. What he rubs in beats everything and leaves the other parts.
- Guessing parts: a part is a lot of ink behind a narrow place. Tips behind the same place (ears, nose) are one part, unless each is a proper limb by itself. Blocky legs are found going up from the ground.
- No tearing: a border he drew slides, a border through flat colour stretches like rubber. What a part covers is filled underneath, only as wide as the part.
- Loose bits (rays, drops) hang on by an invisible thread, otherwise they vanish when it moves.
- The AI can finish while he's already on the next screen: never assume the parts are final there (that hung the save).
- Test on ALL his drawings, and look at the moving frames big, not only at the coloured parts: patches and crumbs only show when something moves.

### New walk (1 Jan 2027, he said yes)
- One continuous skin. Only a part that truly lies across another one is cut out. Separate layers for everything is what split his neck open.
- Feet are pinned and flat, the leg between hip and foot gives. Hips and chest drop one after the other, everything that hangs follows late.
- The ankle is the middle of the leg, never in the toes. Loose pieces dangle, they never walk.
- Judge movement on many frames at full size before showing it.

## Direct him + the flame guys in the fire (1 Jan 2027)

- **A tool that's only in a panel doesn't exist on a phone.** Direct has its own button in the phone's bottom bar. Found on the way: the button for Move him / Goes behind had been missing on phones, because two buttons in `phone.js` shared the key `z` and Delete overwrote it. Every key in that list must be different.
- **Test at a moment when he's in the picture.** Acting out on an empty spot looks like a broken tool.
- **Firelight is deep red-orange, not "warm white".** Measure the colour of something lit in the shot (here the wood) and light the drawing with that. A neutral light makes black drawings look like grey fog.
- **Black drawings at night need light on their edges,** coming from where the flames really are, or they vanish against dark wood. Inside a flame it's the other way round: a dark shape with the glow eating its edges.
- **Something in front of him sells it more than anything on him.** Flames passing over his feet did the most.
- **Many small ones:** each needs its own size, beat and spots. One shared dance looks like copies.
- **Night clips:** following small picture marks locks on to the video's own noise. Lining up the big dark shapes worked.
- Still to put in the editor: many little ones at once, fire in front of him, fire light on him, following a phone clip with zooms by itself. Method: `clip-fetch/pipeline/characters/fire/`.

## Phone clips that zoom (1 Jan 2027)

- **"He stands there" now works on phone clips, zooms included.** `clip-fetch/pipeline/characters/hold.py`, run by `hold-spot.yml` when the editor writes to branch `hold-requests`. Answer: `_paths/<clip>.hold-<spot>.json`.
- **Never trust the 3D solver on a zoom.** It assumes one lens for the whole clip and still says "ok" (it did on the beast-in-the-field clip). So for upright clips the spot tracker goes first, and 3D is only the fallback. A sideways phone clip with a zoom can still go wrong this way.
- **Don't smooth a camera track.** The hand shake is real. Smoothing it is what made the flame guys slide during the zoom.
- **Lock to a still of the scene, not picture to picture.** Middle value over time = flames, people and noise gone. Small errors can't add up.
- **Check what's stuck to the screen first.** Black bars match perfectly in every picture, and the tracker happily locks on to them.
- **A good match isn't proof.** 0.77 was the bars, 0.51 was right. Compare with a track checked by eye.
- **Fast zooms go 40% per picture.** Then compare the whole picture at every size.
- The goggles look is for flights only. On a phone clip he's clean and sharp.

## Swim, and things in front of him (2 Jan 2027, from the sea serpent in the tea)

- Files: `studio-next/rim.js` (maths: loop -> real rim, where the liquid is), `swim.js` (window + drawing), `front.js` (in front of him), clip-fetch `pipeline/characters/ring.py` (the follower, run by `hold-spot.yml`, req `kind: "ring"`), `elements.py` `front()`.
- **One loop is enough, IF it's snapped onto the rim.** An unsnapped finger loop carries its error through the whole clip, and far from the mark the follower gets lost. Snapped: 71 of 72 shaky loops landed on the same line.
- **Two circles followed apart wobble, one stiff thing doesn't.** The liquid hangs at a fixed depth under the rim. Its own tilt comes from its edge, because liquid stays flat while the cup tips (up to 14 degrees here; holding it flat to the rim was off by 8% of the mug).
- **Mark it while it stands still.** Marked when already tilted, the liquid's level comes out too low.
- **A hand in front:** look round the clock at which parts of the rim still look like it, use only those, start from how the room moved.
- **Waves in a cup are quick and die fast.** Slow ones look like syrup. Milky tea hardly shades: tilt a faint reflection, catch the lamp only where it's steep.
- **Frosted side: soft, a bit milky, bent by the facets, still about 80% there.** "Should be visible when he's behind the frosted glass" (Rowan).
- **He's cut into what sticks out of the water by itself** (head, humps, tail) and each piece follows the path on its own. One stiff card looks dead. A drawing in one piece bobs as one.
- **Everything is baked into one ordinary see-through clip lying still on the frame.** No keyframes on it: rounding between them would make him slide against the mug.
- **In front of him** is a see-through clip too, used as a rubber (`it.behind: [{ src, … }]`). It survives moving him, because the hand really is there.
- **A fast hand can't be guessed between every 5th picture.** Where the guess and the next good look disagree (under 90% overlap), every picture is looked at (`fine` in `thingClip`). Skin and tea have the same colour: only keep what hangs together with where the hand should be, and count a sudden jump in size against a guess.
- Traps: `pxOf` paints black under the picture (no good for reading what's see-through). Pictures drawn into a graphics-chip buffer are stored bottom up.
- Times: follower about 45 s on GitHub for 3 s of clip, 1 to 2 min for 10 s.
