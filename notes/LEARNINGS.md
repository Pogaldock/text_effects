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
