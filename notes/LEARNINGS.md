# Rebuilding saved GIFs as effects: what I got wrong first time, and the rules that came out of it
Read this before every GIF. Add a line every time a check shows my first reading was off.

## Process (in this order)
- Look at CONSECUTIVE frames, not spread samples: `python3 tools/gif_frames.py <id> 0 60 150` (every frame, numbered).
  Spread samples hide the rhythm. 0069 looked like a slow weight morph; frame by frame it is one weight per frame in fast groups.
- MEASURE before guessing: frame durations (they are often uneven, e.g. 80/90/80 ms), ink coverage per frame, text bounding box,
  colours. Numbers from the GIF go straight into the effect (tables like COV69) instead of hand-tuned guesses.
- Replay the GIF's own clock: `K.frameAt(t, durations)` gives the exact GIF frame for any time. Never `t/D*n` (drifts).
- Check frame-exact: `python3 tools/gif_compare.py <gifid> <effect> <aspect> <startFrame> <n> [step] [height]` puts GIF frame i
  above the effect at the same instant. Iterate until each pair matches. Use the GIF's own words, font class, colours.
- Only then mark it done in notes/saved-gifs.md.

## Patterns found so far
- Discrete per-frame states are common (weights, phrases, colours, styles change every frame at 8-14 fps). Encode the exact
  sequence measured from the frames, not a random generator.
- Weight changes: use a true signed distance field of the drawn text (K.sdfOf / K.sdfTex) and threshold it to the measured ink
  coverage. Blur+threshold changes the shape (merges lines, loses counters); SDF keeps real letterforms.
- Condensed type fattens sideways: compute the SDF on a canvas stretched 2x vertically so growth is horizontal and line gaps survive.
- "Melted / balloon" heavy weights = grown shape, then horizontal-biased blur and re-cut. Isotropic blur merges lines.
- Text blocks in these GIFs are usually stretched to fill a box (measure it: 0069 = 69% x 86% of frame), not set at a font size.
- Hairline weights break into pieces because the thinnest strokes vanish first; a little noise on the cut-off reproduces it.

## Engine gotchas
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
- Lesson: ask "how would a human have made this with a camera, a lens, film, a photocopier, paper?" FIRST, and model that
  process (bokeh disc blur, exposure threshold, film grain, misregistration, scan lines) instead of fitting shapes with math.
  The math-shape fits got closer each time but never had the right "feel"; the physical model did on the first try.
