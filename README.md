# Text Effects

Live: https://pogaldock.github.io/text_effects/

Type any text, pick an effect, tweak the sliders, export MP4 / PNG sequence (alpha) / PNG.
"Copy link" puts every setting in the link, so Claude can render the exact same thing headless:

    python3 tools/render.py --link "<link>" --out clip.mp4      # or .mov (ProRes 4444 alpha), or a folder of PNGs
    python3 tools/render.py --list                              # every effect and its controls
    python3 tools/compare.py <effect> <source.gif>              # side by side with the GIF it recreates

How it's built (the After Effects model): a per-letter animator with easing and stagger (`fxlib.js` `E.letters`),
Echo (re-drawing earlier moments), then a stack of standard filters (`F.*`: directional/zoom/chromatic blur, glow,
gooey blur+threshold, turbulent displace, bulge, gradient map, grain). Each effect in `effects/` is a preset.
Fonts are bundled (OFL, from Fontsource) so the browser and headless renders match.
