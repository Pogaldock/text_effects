// REEL STUDIO effects + transitions. One file, read by the browser (gl.js) AND the final render (clip-fetch fx_gl.py),
// so a change here changes both. Each effect: a header line, its sliders, then vec4 run(vec2 uv).
//   //@ id | Name | fx or tr | Group          fx = on a picture, tr = between two pictures
//   //@p key | Label | min | max | default    a slider; use it in the code as a float called key
// In run(): A(uv) = the picture (tr: the one leaving), B(uv) = the one arriving. uv (0,0) = top left. asp = width / height.
// t = seconds since it started, L = its length in seconds, p = 0..1 through a transition, res = size in pixels.

//@common
float h1(vec2 q) { uvec2 v = uvec2(ivec2(floor(q)) + 32768); v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; return float(v.x >> 8u) / 16777216.; }
float ns(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec2 mir(vec2 u) { return 1. - abs(1. - mod(u, 2.)); }
float io(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
float io5(float x) { x = clamp(x, 0., 1.); return x * x * x * (x * (x * 6. - 15.) + 10.); }
vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
vec2 cam(vec2 uv, vec2 off, float ang, float z) { vec2 d = (uv - .5) * vec2(asp, 1.); d = rot(d, ang) / z; return mir(d / vec2(asp, 1.) + .5 + off); }
vec4 mixA(vec4 a, vec4 b, float k) { float al = mix(a.a, b.a, k); return vec4(mix(a.rgb * a.a, b.rgb * b.a, k) / max(al, 1e-4), al); }

//@ impact | Impact hit | fx | Hits
//@p amount | Strength | 0 | 1 | .6
//@p punch | Zoom punch | 0 | 1 | .5
//@p decay | Settle time | .1 | 1.5 | .5
//@p dir | Angle | 0 | 360 | 25
vec4 run(vec2 uv) { float d = exp(-4.6 * t / decay), w = t / decay; vec2 way = vec2(cos(radians(dir)), sin(radians(dir)));
  vec4 c = vec4(0); for (int i = 0; i < 6; i++) { float tt = w + float(i) * .012; float r = cos(tt * 34.) * d; c += A(cam(uv, way * r * .07 * amount, sin(tt * 25.) * d * .05 * amount, 1. + .12 * amount * d + .3 * punch * exp(-6. * w))); } return c / 6.; }

//@ shake | Shake | fx | Hits
//@p amount | Strength | 0 | 1 | .35
//@p speed | Speed | 1 | 30 | 12
//@p steps | Hand-made steps | 0 | 1 | 0
vec4 run(vec2 uv) { float k = t * speed; if (steps > .5) k = floor(k) + .5; vec2 o = vec2(ns(vec2(k, 3.)), ns(vec2(k, 17.))) - .5; float a = ns(vec2(k * .8, 41.)) - .5;
  return A(cam(uv, o * .09 * amount, a * .1 * amount, 1. + .13 * amount)); }

//@ beatpulse | Beat pulse | fx | Hits
//@p amount | Strength | 0 | 1 | .35
//@p bpm | Beats per minute | 40 | 220 | 120
//@p sharp | Snap | 1 | 14 | 6
vec4 run(vec2 uv) { float b = fract(t * bpm / 60.), e = exp(-b * sharp); return A(cam(uv, vec2(0), 0., 1. + .25 * amount * e)) * vec4(vec3(1. + .25 * amount * e), 1.); }

//@ flash | Flash | fx | Hits
//@p amount | Strength | 0 | 1 | .9
//@p decay | Fade time | .03 | 1 | .18
//@p tint | Warm | 0 | 1 | 0
vec4 run(vec2 uv) { vec4 c = A(uv); float f = amount * exp(-3. * t / decay); vec3 k = mix(vec3(1), vec3(1, .62, .3), tint); c.rgb = mix(c.rgb, k, clamp(f, 0., 1.)); return c; }

//@ strobe | Strobe | fx | Hits
//@p rate | Per second | 1 | 15 | 8
//@p amount | Strength | 0 | 1 | 1
//@p inv | Invert, not black | 0 | 1 | 0
vec4 run(vec2 uv) { vec4 c = A(uv); float k = step(.5, fract(t * rate)) * amount; c.rgb = mix(c.rgb, inv > .5 ? 1. - c.rgb : vec3(0), k); return c; }

//@ pushin | Slow push in | fx | Camera
//@p from | From | .8 | 2 | 1
//@p to | To | .8 | 2 | 1.18
vec4 run(vec2 uv) { return A(cam(uv, vec2(0), 0., mix(from, to, clamp(t / max(L, .01), 0., 1.)))); }

//@ drift | Handheld drift | fx | Camera
//@p amount | Strength | 0 | 1 | .4
//@p speed | Speed | .1 | 4 | .7
vec4 run(vec2 uv) { float k = t * speed; vec2 o = vec2(ns(vec2(k, 7.)) + .5 * ns(vec2(k * 2.3, 9.)), ns(vec2(k, 23.)) + .5 * ns(vec2(k * 2.1, 29.))) - .75; return A(cam(uv, o * .06 * amount, (ns(vec2(k * .7, 51.)) - .5) * .05 * amount, 1. + .09 * amount)); }

//@ fisheye | Fisheye | fx | Camera
//@p amount | Bend | -1 | 1 | .5
vec4 run(vec2 uv) { vec2 d = (uv - .5) * vec2(asp, 1.); float r2 = dot(d, d) * 2.; d *= (1. + amount * r2) / (1. + max(amount, 0.) * .5); return A(mir(d / vec2(asp, 1.) + .5)); }

//@ rgbsplit | Colour split | fx | Glitch
//@p amount | Distance | 0 | 1 | .3
//@p dir | Angle | 0 | 360 | 0
//@p lens | From the centre | 0 | 1 | 0
vec4 run(vec2 uv) { vec2 o = mix(vec2(cos(radians(dir)), sin(radians(dir))), (uv - .5) * 2.2, lens) * amount * .035; vec4 c = A(uv), r = A(uv + o), b = A(uv - o); return vec4(r.r, c.g, b.b, max(c.a, max(r.a, b.a))); }

//@ glitch | Block glitch | fx | Glitch
//@p amount | Strength | 0 | 1 | .5
//@p speed | Changes per second | 1 | 30 | 11
//@p size | Block size | .01 | .3 | .07
vec4 run(vec2 uv) { float f = floor(t * speed), row = floor(uv.y / (size * (.3 + h1(vec2(floor(uv.y * 7.), f))))); float on = step(1. - amount * .65, h1(vec2(row, f))); float s = (h1(vec2(row + 91., f)) - .5) * .5 * amount * on;
  vec2 u = mir(uv + vec2(s, 0)); float k = .014 * amount * (on + .25); vec4 c = A(u); c.r = A(mir(u + vec2(k, 0))).r; c.b = A(mir(u - vec2(k, 0))).b; float hot = step(.985, h1(vec2(row * 3. + floor(uv.x * 9.), f + 7.))) * on; c.rgb = mix(c.rgb, c.gbr, hot); return c; }

//@ syncloss | Sync loss | fx | Glitch
//@p roll | Vertical roll | 0 | 1 | .3
//@p tear | Sideways tear | 0 | 1 | .4
//@p snow | Static | 0 | 1 | .35
vec4 run(vec2 uv) { float y = uv.y + roll * t * .6, fr = floor(t * 30.), ln = floor(uv.y * 288.); float band = exp(-pow((fract(y * .7 - t * .23) - .5) / .09, 2.)); float dx = tear * ((h1(vec2(ln, fr)) - .5) * .02 + band * (.25 * sin(uv.y * 22. + t * 9.) + (h1(vec2(ln, fr + 5.)) - .5) * .2));
  vec2 u = vec2(fract(uv.x + dx), fract(y)); vec4 c = A(u); float bar = step(.965, fract(y)) * step(.01, roll); c.rgb *= 1. - bar; float n = h1(vec2(floor(uv.x * 360.), ln + fr * 311.)); c.rgb = mix(c.rgb, vec3(n), snow * (.25 + .7 * band)); return c; }

//@ vhs | Worn tape | fx | Tape and film
//@p wear | Wear | 0 | 1 | .5
//@p smear | Colour smear | 0 | 1 | .6
vec4 run(vec2 uv) { float fr = floor(t * 25.), ln = floor(uv.y * 480.); float sw = (ns(vec2(uv.y * 5. + t * 1.4, fr * .07)) - .5) * .008 * wear + (h1(vec2(ln, fr)) - .5) * .0025 * wear; float foot = smoothstep(.955, 1., uv.y) * wear; sw += foot * (.05 + .09 * h1(vec2(ln, fr + 3.)));
  vec2 u = vec2(uv.x + sw, uv.y); vec4 c = A(u); float y = lum(c.rgb); vec3 ch = vec3(0); float w = 0.; for (int i = 0; i < 8; i++) { float k = float(i); vec3 q = A(u - vec2(k * .0032 * smear, 0)).rgb; float g = exp(-k * .28); ch += (q - lum(q)) * g; w += g; } vec3 o = vec3(y) + ch / w * 1.15; o = mix(o, vec3(lum(o)), .12 * wear) * (1. - .06 * wear) + .035 * wear;
  o += (h1(vec2(floor(uv.x * 420.), ln + fr * 131.)) - .5) * .13 * wear; float drop = step(.9985 - .001 * wear, h1(vec2(floor(uv.x * 26.), ln + fr * 77.))) * wear; o = mix(o, vec3(.95), drop); return vec4(o, c.a); }

//@ crt | CRT screen | fx | Tape and film
//@p lines | Scanlines | 0 | 1 | .5
//@p bend | Curve | 0 | 1 | .3
//@p glow | Glow | 0 | 1 | .4
vec4 run(vec2 uv) { vec2 d = uv * 2. - 1.; d *= 1. + bend * .12 * dot(d.yx, d.yx) * .5; vec2 u = d * .5 + .5; float in_ = step(0., u.x) * step(u.x, 1.) * step(0., u.y) * step(u.y, 1.); vec4 c = A(clamp(u, 0., 1.)); vec3 g = vec3(0); for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) g += A(clamp(u + vec2(i, j) * .006, 0., 1.)).rgb; g /= 25.; vec3 o = c.rgb + g * g * glow; float s = .5 + .5 * cos(u.y * 400. * 6.2832); o *= 1. - lines * .5 * s * (1. - .5 * lum(o)); float m = mod(floor(uv.x * res.x / max(res.x / 540., 1.)), 3.); o *= mix(vec3(1), vec3(m == 0. ? 1.15 : .88, m == 1. ? 1.15 : .88, m == 2. ? 1.15 : .88), lines); return vec4(o * in_, mix(1., c.a, in_)); }

//@ oldfilm | Old film | fx | Tape and film
//@p dust | Dust and hairs | 0 | 1 | .5
//@p gate | Gate weave | 0 | 1 | .4
//@p flick | Flicker | 0 | 1 | .4
//@p sepia | Sepia | 0 | 1 | .5
vec4 run(vec2 uv) { float fr = floor(t * 16.); vec2 w = (vec2(h1(vec2(fr, 1.)), h1(vec2(fr, 2.))) - .5) * vec2(.006, .012) * gate; vec4 c = A(mir(uv + w)); vec3 o = mix(c.rgb, lum(c.rgb) * vec3(1.08, .92, .68), sepia); o *= 1. + (h1(vec2(fr, 9.)) - .5) * .4 * flick; o += (h1(floor(uv * res / max(res.x / 540., 1.)) + fr * 37.) - .5) * .12;
  for (int i = 0; i < 5; i++) { float k = float(i); if (h1(vec2(fr, k + 20.)) < dust * .7) { vec2 q = vec2(h1(vec2(fr, k + 30.)), h1(vec2(fr, k + 40.))); vec2 d = (uv - q) * vec2(asp, 1.); d = rot(d, h1(vec2(fr, k)) * 6.3); float r = mix(.002, .009, h1(vec2(fr, k + 50.))); float s = k < 3. ? length(d * vec2(1., 1.6)) / r : length(vec2(max(abs(d.x) - .045, 0.), d.y + .25 * d.x * d.x * 60. * .04)) / .0016; o = mix(o, vec3(k == 1. ? .95 : .05), 1. - smoothstep(.7, 1.2, s)); } }
  o *= 1. - .55 * pow(length((uv - .5) * vec2(.9, 1.)) * 1.35, 3.); return vec4(o, c.a); }

//@ discs | Light discs | fx | Light
//@p size | Disc size | .008 | .08 | .03
//@p thr | Only brighter than | .3 | .98 | .72
//@p spark | Small sparkles only | 0 | 1 | .75
//@p dark | Darken the rest | 0 | 1 | .55
//@p amount | Strength | 0 | 1 | 1
vec4 run(vec2 uv) { vec2 as = vec2(asp, 1.), q = uv * as; float cs = size * .62; vec2 b = floor(q / cs); float w = 0., rim = 0., halo = 0.; vec3 col = vec3(0); vec4 src = A(uv);
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 cell = b + vec2(i, j); float best = 0.; vec2 at = vec2(0); vec3 bc = vec3(0); for (int k = 0; k < 4; k++) { vec2 r = vec2(h1(cell + float(k) * 7.3), h1(cell.yx + float(k) * 3.1 + 40.)); vec2 c = (cell + r) * cs / as; if (c.x < 0. || c.y < 0. || c.x > 1. || c.y > 1.) continue; vec3 s = A(c).rgb; float l = lum(s); if (l > best) { best = l; at = c * as; bc = s; } }
    float on = smoothstep(thr, thr + .1, best); if (on <= 0.) continue; float ar = 0.; for (int k = 0; k < 5; k++) { float a = float(k) * 1.2566 + 1.; ar += lum(A(clamp(at / as + vec2(cos(a), sin(a)) * size * 1.5 / as, 0., 1.)).rgb) / 5.; } on *= mix(1., smoothstep(.1, .3, best - ar), spark); if (on <= .02) continue; float R = size * (.82 + .3 * h1(cell + 91.)), d = length(q - at), px = max(2.2 / res.y, R * .05), comb = q.y > at.y ? h1(vec2(floor(q.x * 420.), 5.)) * .07 * R : 0., k = smoothstep(R + comb + px, R + comb - px, d), full = smoothstep(thr + .02, thr + .16, best); k *= mix(.35, 1., full) * on; if (k > w) { w = k; col = mix(bc, vec3(1., .995, .97), .55 + .4 * full); } rim = max(rim, smoothstep(R * .16, 0., abs(d - R * .92)) * on * .3); halo += exp(-max(d - R, 0.) / (R * .22)) * on * full * .3; }
  vec3 bk = vec3(0); for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, r = sqrt(float(i) / 12.) * size * .5; bk += A(clamp(uv + vec2(cos(a), sin(a)) * r / as, 0., 1.)).rgb; } bk /= 12.; bk *= mix(vec3(1), vec3(.42, .5, .55), dark);
  vec3 o = mix(bk, col, w); o += min(halo, .55) * (1. - w) * vec3(.95, .97, .95); o += rim * (1. - w) * .6 * vec3(1., .97, .92); return vec4(mix(src.rgb, o, amount), src.a); }

//@ dragx | Dragged pixels | fx | Glitch
//@p amount | How far | 0 | 1 | .55
//@p thr | Drags what is brighter than | 0 | 1 | .45
//@p rows | Line height | 1 | 12 | 2
//@p breathe | Breathe in and out | 0 | 1 | 0
//@p dir | Angle | 0 | 360 | 0
vec4 run(vec2 uv) { float rh = rows * res.y / 1920. / res.y; vec2 as = vec2(asp, 1.), D = vec2(cos(radians(dir)), sin(radians(dir))), N = vec2(-D.y, D.x), q = uv * as; float al = dot(q, D), ac = (floor(dot(q, N) / rh) + .5) * rh; float r = h1(vec2(floor(dot(q, N) / rh), 3.)), r2 = ns(vec2(dot(q, N) * 26., 7.)); float am = amount * mix(1., .5 - .5 * cos(t * 1.726), breathe); float far = am * am * (.12 + 1.25 * r2 * r2 + .5 * r) * 1.1; vec2 o = al * D + ac * N; vec4 src = A(uv), got = src; float th = mix(1.02, thr, smoothstep(0., .25, am)) - .5 * smoothstep(.6, 1., am);
  if (lum(src.rgb) > th) { const int S = 70; float st = max(far / float(S), 1. / res.y), a0 = floor(al / st) * st; for (int i = 1; i <= S; i++) { vec2 u = (D * (a0 - st * float(i)) + ac * N) / as; if (st * float(i) > far) break; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) break; vec4 c = A(u); if (lum(c.rgb) < th) break; if (lum(c.rgb) > lum(got.rgb) - .015) got = c; } } return vec4(got.rgb, src.a); }

//@ tiles | Broken tiles | fx | Glitch
//@p amount | How broken | 0 | 1 | .42
//@p size | Tile size | .008 | .06 | .027
//@p speed | Changes per second | 0 | 20 | 5
//@p crush | Console colours | 0 | 1 | .8
//@p blue | Blue tiles | 0 | 1 | .5
vec4 run(vec2 uv) { vec2 as = vec2(asp, 1.); float px = size / 8.; vec2 T = floor(uv * as / size), q = (floor(uv * as / px) + .5) * px; vec4 src = A(uv); float k = floor(t * speed);
  float slow = floor(k / 4.) * .31, clump = ns(T * vec2(.10, .16) + vec2(slow, 3.)) * .6 + ns(T * vec2(.24, .55) + vec2(20., slow)) * .4, row = h1(vec2(T.y, floor(k / 6.) + 2.)), run0 = h1(vec2(floor(T.x / 3.), T.y) + 31.), own = h1(T + floor(k * h1(T + 5.)) * 13.);
  float on = step(1., (clump + (row - .5) * .22 + (run0 - .5) * .20) * 1.1 + (own - .5) * .42 + amount * .75 - .02 + step(.985, own) * step(.02, amount));
  vec3 c = A(q / as).rgb; vec2 inT = fract(q / size) * 8.;
  if (on > .5) { float rl = 1. + floor(h1(vec2(T.y, 8.)) * 5.), run_ = floor(T.x / rl), id = floor(h1(vec2(run_, T.y) + floor(k * h1(T.yx) * .6)) * 26.), pal = h1(vec2(id, 4.)); vec2 at = vec2(h1(vec2(id, 1.)), h1(vec2(id, 2.))); at = floor(at / (size / as)) * (size / as); vec2 fl = h1(vec2(id, 3.)) > .5 ? vec2(7. - inT.x + .0, inT.y) : inT; c = A(clamp(at + fl / 8. * size / as, 0., 1.)).rgb; float l = lum(c); vec2 g = floor(inT); float kind = h1(vec2(id, 6.)), pat = kind < .3 ? step(.5, h1(vec2(g.x, id))) : kind < .5 ? step(.5, h1(vec2(id, g.y))) : kind < .7 ? step(.62, h1(vec2(min(g.x, 7. - g.x), g.y) + id)) : h1(g + id * 17.);
    if (pal < blue * .62) { float v = clamp((l - .3) * 1.6 + pat * .75, 0., 1.); c = v < .34 ? vec3(.07, .03, .75) : v < .62 ? vec3(.22, .42, .86) : v < .8 ? vec3(.55, .76, .95) : vec3(.93, .9, 1.); } else if (pal > .9) c = mod(g.x + g.y, 2.) < 1. ? c * 1.5 + .1 : c * .4; else if (pal > .82) c = floor(c.gbr * 3.) / 2.5; else c = (c - .5) * 1.5 + .5 + (pat - .5) * .22; }
  float by = mod(floor(q.x / px) + floor(q.y / px) * 2., 4.) / 4. - .375; vec3 cr = floor(c * 6. + .5 + by * .9) / 6.; cr = mix(vec3(lum(cr)), cr, 1.25); c = mix(on > .5 ? c : src.rgb, clamp(cr, 0., 1.), crush); return vec4(c, src.a); }

//@ marble | Marble lines | fx | Print and pixel
//@p lines | How many lines | 3 | 40 | 20
//@p soft | Smoothness | .004 | .06 | .014
//@p flow | Flow | -2 | 2 | .5
//@p shadow | Shadows stay black | 0 | 1 | .4
//@p colour | Keep colour | 0 | 1 | 0
vec4 run(vec2 uv) { vec4 src = A(uv); vec2 as = vec2(asp, 1.), q = uv * as / soft - .5, b = floor(q), f = q - b; vec4 wx = vec4((1. - f.x) * (1. - f.x) * (1. - f.x), 3. * f.x * f.x * f.x - 6. * f.x * f.x + 4., -3. * f.x * f.x * f.x + 3. * f.x * f.x + 3. * f.x + 1., f.x * f.x * f.x) / 6., wy = vec4((1. - f.y) * (1. - f.y) * (1. - f.y), 3. * f.y * f.y * f.y - 6. * f.y * f.y + 4., -3. * f.y * f.y * f.y + 3. * f.y * f.y + 3. * f.y + 1., f.y * f.y * f.y) / 6.;
  float n = 0.; for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) { vec2 c = (b + vec2(i, j) - .5) * soft; float s = 0.; for (int k = 0; k < 6; k++) { float a = float(k) * 1.0472 + .3, r = k % 2 == 0 ? .3 : .55; s += lum(A(clamp((c + vec2(cos(a), sin(a)) * r * soft) / as, 0., 1.)).rgb); } n += s / 6. * wx[i] * wy[j]; }   // a smooth surface through the picture's light and dark, so its height lines are smooth too
  float h = n * lines - t * flow + (ns(uv * as * 5.) - .5) * .5, fw = clamp(length(vec2(dFdx(n), dFdy(n))) * lines * 1.6 + .02, .02, 1.2); vec3 v; for (int c = 0; c < 3; c++) { float x = abs(fract(h + float(c - 1) * min(.05, fw * .16)) - .5) * 2.; v[c] = smoothstep(.45 - fw, .45 + fw, x); }
  float dk = smoothstep(.03 + shadow * .2, .08 + shadow * .3, n); vec3 ink = mix(vec3(.93, .85, .82), src.rgb * 1.35 + .1, colour); ink = mix(ink, vec3(1.), smoothstep(.84, .97, n)); return vec4(mix(vec3(.05, .05, .055), ink, v * dk), src.a); }

//@ tube | Blue tube | fx | Tape and film
//@p edge | Bright edges | 0 | 1 | .6
//@p hard | Contrast | 0 | 1 | .6
//@p wobble | Line wobble | 0 | 1 | .4
//@p frame | Tube frame | 0 | 1 | 1
//@p blue | Blue | 0 | 1 | 1
vec4 run(vec2 uv) { vec2 d = uv * 2. - 1.; float fr = 1.; vec2 u = uv; if (frame > .01) { vec2 e = d * (1. + frame * .075); e *= 1. + frame * .05 * d.yx * d.yx; u = e * .5 + .5; vec2 a = abs(e); vec2 k = max(a - vec2(.86, .86 + .08 * (1. - asp)), 0.) / vec2(.14, .14 / max(1. / asp * .56, .5)); fr = smoothstep(1.02, .94, max(max(a.x, a.y), length(k) * .5 + .52)); }
  float ln = floor(u.y * 480.); u.x += (h1(vec2(ln, floor(t * 24.))) - .5) * .004 * wobble + (ns(vec2(u.y * 40., t * 3.)) - .5) * .007 * wobble + sin(u.y * 190. + ns(vec2(u.y * 22., 3.)) * 9.) * .0022 * wobble; float px = 1. / 620.; vec4 src = A(clamp(u, 0., 1.)); float l = 0., near = 0.; for (int i = 0; i < 6; i++) { l += lum(A(clamp(u - vec2(px * float(i) * .7, 0.), 0., 1.)).rgb) / 6.; near += lum(A(clamp(u + vec2(px * (float(i) + 2.) * 1.3, 0.), 0., 1.)).rgb) / 6.; } float up = lum(A(clamp(u - vec2(0., px * 3.), 0., 1.)).rgb), g = l - near, gy = l - up;
  float v = l; v = mix(v, smoothstep(.5 - .42 * (1. - hard * .75), .5 + .42 * (1. - hard * .75), v), .55 + .45 * hard) * .72; v += edge * (smoothstep(.015, .11, g) * 1.15 - smoothstep(.03, .2, -g) * .35 + smoothstep(.04, .2, abs(gy)) * .25); v += (h1(vec2(ln, floor(u.x * 640.) + floor(t * 24.) * 7.)) - .5) * .05 + (ns(vec2(u.x * 210., u.y * 300. + floor(t * 24.) * 9.)) - .5) * .13; v *= .94 + .06 * sin(u.y * 480. * 6.2832) ; v = clamp(v, 0., 1.15);
  vec3 b = mix(vec3(.02, .045, .075), vec3(.33, .6, .79), smoothstep(0., .72, v)); b = mix(b, vec3(.93, .985, 1.), smoothstep(.68, 1.05, v)); vec3 o = mix(vec3(v), b, blue); o *= mix(1., .8, dot(d, d) * .35 * frame); o = mix(vec3(.008, .02, .035), o, fr); return vec4(o, frame > .01 ? 1. : src.a); }

//@ grain | Grain | fx | Tape and film
//@p amount | Strength | 0 | 1 | .3
//@p size | Size | 1 | 6 | 1.5
//@p colour | Coloured | 0 | 1 | .3
vec4 run(vec2 uv) { vec4 c = A(uv); vec2 q = floor(uv * res / (size * max(res.x / 540., 1.))); float f = floor(t * 24.) * 53.; vec3 n = vec3(h1(q + f), h1(q + f + 311.), h1(q + f + 733.)); n = mix(vec3(n.x), n, colour) - .5; c.rgb += n * amount * .55 * (1. - .55 * lum(c.rgb)); return c; }

//@ lightleak | Light leak | fx | Light
//@p amount | Strength | 0 | 1 | .6
//@p speed | Speed | .05 | 3 | .5
vec4 run(vec2 uv) { vec4 c = A(uv); float k = t * speed; float e = pow(1. - uv.x, 2.2) * ns(vec2(uv.y * 1.7 + k, k * .6)) + pow(uv.x, 3.) * ns(vec2(uv.y * 2.3 - k * .8, 9. + k * .5)) * .8; vec3 l = mix(vec3(1., .22, .05), vec3(1., .75, .3), e) * e * 1.7 * amount; c.rgb = 1. - (1. - c.rgb) * (1. - clamp(l, 0., 1.)); return c; }

//@ glow | Glow | fx | Light
//@p amount | Strength | 0 | 1 | .5
//@p thr | Only brighter than | 0 | 1 | .55
//@p size | Spread | .005 | .12 | .035
vec4 run(vec2 uv) { vec4 c = A(uv); vec3 g = vec3(0); float w = 0.; for (int i = 0; i < 48; i++) { float k = (float(i) + .5) / 48., a = float(i) * 2.39996; vec2 o = vec2(cos(a) / asp, sin(a)) * sqrt(k) * size; vec4 q = A(clamp(uv + o, 0., 1.)); float f = exp(-k * 2.); g += q.rgb * q.a * smoothstep(thr, thr + .25, lum(q.rgb)) * f; w += f; } g /= w; c.rgb = 1. - (1. - clamp(c.rgb, 0., 1.)) * (1. - clamp(g * amount * 2., 0., 1.)); return c; }

//@ blur | Blur | fx | Blur
//@p amount | Strength | 0 | 1 | .3
vec4 run(vec2 uv) { vec4 s = vec4(0); float w = 0.; for (int i = 0; i < 64; i++) { float k = (float(i) + .5) / 64., a = float(i) * 2.39996; vec2 o = vec2(cos(a) / asp, sin(a)) * sqrt(k) * amount * .11; vec4 q = A(clamp(uv + o, 0., 1.)); float f = exp(-k * 1.8); s += vec4(q.rgb * q.a, q.a) * f; w += f; } s /= w; return vec4(s.rgb / max(s.a, 1e-4), s.a); }

//@ dirblur | Motion blur | fx | Blur
//@p amount | Strength | 0 | 1 | .3
//@p dir | Angle | 0 | 360 | 0
vec4 run(vec2 uv) { vec2 d = vec2(cos(radians(dir)) / asp, sin(radians(dir))) * amount * .3; vec4 s = vec4(0); for (int i = 0; i < 32; i++) { vec4 q = A(mir(uv + d * ((float(i) + .5) / 32. - .5))); s += vec4(q.rgb * q.a, q.a); } s /= 32.; return vec4(s.rgb / max(s.a, 1e-4), s.a); }

//@ zoomblur | Zoom blur | fx | Blur
//@p amount | Strength | 0 | 1 | .4
vec4 run(vec2 uv) { vec4 s = vec4(0); for (int i = 0; i < 32; i++) { float z = 1. - amount * .4 * (float(i) + .5) / 32.; vec4 q = A((uv - .5) * z + .5); s += vec4(q.rgb * q.a, q.a); } s /= 32.; return vec4(s.rgb / max(s.a, 1e-4), s.a); }

//@ pixels | Big pixels | fx | Print and pixel
//@p size | Pixel size | 2 | 80 | 14
vec4 run(vec2 uv) { vec2 n = vec2(size) * res.x / 540. / res; return A((floor(uv / n) + .5) * n); }

//@ halftone | Halftone print | fx | Print and pixel
//@p size | Dot size | 3 | 30 | 8
//@p colour | Keep colour | 0 | 1 | 0
//@p dir | Angle | 0 | 90 | 35
vec4 run(vec2 uv) { float s = size * res.x / 540.; vec2 q = rot(uv * res, radians(dir)) / s, c = floor(q) + .5; vec2 u = rot(c * s, -radians(dir)) / res; vec4 k = A(clamp(u, 0., 1.)); float r = sqrt(1. - clamp(lum(k.rgb), 0., 1.)) * .74, d = length(q - c); float ink = 1. - smoothstep(r - .08, r + .08, d); vec3 paper = vec3(.95, .93, .87); return vec4(mix(paper, mix(vec3(.06), k.rgb * .7, colour), ink), A(uv).a); }

//@ photocopy | Bad photocopy | fx | Print and pixel
//@p hard | Contrast | 0 | 1 | .7
//@p dirt | Dirt | 0 | 1 | .5
vec4 run(vec2 uv) { vec4 c = A(uv); float l = lum(c.rgb), m = 0.; for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996; m += lum(A(clamp(uv + vec2(cos(a) / asp, sin(a)) * .012 * sqrt(float(i) + 1.) * .5, 0., 1.)).rgb); } m /= 16.; float e = l + (l - m) * 1.6; vec2 px = floor(uv * res / max(res.x / 540., 1.)); e += (h1(px) - .5) * .35 * dirt + (ns(uv * vec2(9., 60.)) - .5) * .18 * dirt; float w = mix(.45, .04, hard); float v = smoothstep(.47 - w, .47 + w, e); v = mix(v, 0., step(1. - .004 * dirt, h1(px + 77.))); return vec4(mix(vec3(.07), vec3(.93, .92, .89), v), c.a); }

//@ poster | Posterise | fx | Print and pixel
//@p steps | Levels | 2 | 12 | 4
vec4 run(vec2 uv) { vec4 c = A(uv); float n = floor(steps); c.rgb = floor(clamp(c.rgb, 0., .9999) * n) / max(n - 1., 1.); return c; }

//@ mirror | Mirror | fx | Split
//@p side | Flip side | 0 | 1 | 0
//@p vert | Top and bottom | 0 | 1 | 0
vec4 run(vec2 uv) { vec2 u = uv; float x = vert > .5 ? u.y : u.x; float m = side > .5 ? .5 + abs(x - .5) : .5 - abs(x - .5); if (vert > .5) u.y = m; else u.x = m; return A(u); }

//@ kaleido | Kaleidoscope | fx | Split
//@p sides | Sides | 3 | 16 | 6
//@p spin | Spin | -2 | 2 | .2
vec4 run(vec2 uv) { vec2 d = (uv - .5) * vec2(asp, 1.); float r = length(d), a = atan(d.y, d.x) + spin * t, k = 3.14159 / floor(sides); a = abs(mod(a, 2. * k) - k); d = vec2(cos(a), sin(a)) * r; return A(mir(d / vec2(asp, 1.) + .5)); }

//@ grid | Repeat grid | fx | Split
//@p n | Across | 1 | 8 | 2
//@p gap | Time stagger look | 0 | 1 | 0
vec4 run(vec2 uv) { float k = floor(n); vec2 q = uv * k, c = floor(q); vec4 o = A(fract(q)); o.rgb *= mix(1., .55 + .45 * h1(c + floor(t * 6.)), gap); return o; }

//@ grade | Colour and light | fx | Colour
//@p expo | Exposure | -2 | 2 | 0
//@p contrast | Contrast | 0 | 2 | 1
//@p sat | Saturation | 0 | 2 | 1
//@p temp | Warmth | -1 | 1 | 0
//@p tint | Green to pink | -1 | 1 | 0
//@p fade | Faded blacks | 0 | 1 | 0
//@p vig | Dark corners | 0 | 1 | 0
vec4 run(vec2 uv) { vec4 c = A(uv); vec3 o = c.rgb * pow(2., expo); o *= 1. + vec3(.22, .02, -.24) * temp + vec3(.07, -.13, .07) * tint; o = (o - .5) * contrast + .5; o = mix(vec3(lum(o)), o, sat); o = o * (1. - .22 * fade) + .13 * fade; o *= 1. - vig * .85 * pow(length((uv - .5) * vec2(1., 1.)) * 1.3, 2.4); return vec4(o, c.a); }

//@ duotone | Two colours | fx | Colour
//@p hueA | Dark colour | 0 | 360 | 265
//@p hueB | Light colour | 0 | 360 | 75
//@p amount | Strength | 0 | 1 | 1
vec3 hu(float h) { return clamp(abs(mod(h / 60. + vec3(0, 4, 2), 6.) - 3.) - 1., 0., 1.); }
vec4 run(vec2 uv) { vec4 c = A(uv); float l = clamp(lum(c.rgb), 0., 1.); vec3 a = hu(hueA) * .28, b = mix(vec3(1), hu(hueB), .6); c.rgb = mix(c.rgb, mix(a, b, smoothstep(.05, .95, l)), amount); return c; }

//@ invert | Invert | fx | Colour
//@p amount | Strength | 0 | 1 | 1
vec4 run(vec2 uv) { vec4 c = A(uv); c.rgb = mix(c.rgb, 1. - c.rgb, amount); return c; }

//@ sharpen | Sharpen | fx | Colour
//@p amount | Strength | 0 | 2 | .6
vec4 run(vec2 uv) { vec2 e = 1. / res * max(res.x / 540., 1.); vec4 c = A(uv); vec3 m = (A(uv + vec2(e.x, 0)).rgb + A(uv - vec2(e.x, 0)).rgb + A(uv + vec2(0, e.y)).rgb + A(uv - vec2(0, e.y)).rgb) * .25; c.rgb += (c.rgb - m) * amount * 1.5; return c; }

//@ noblack | Remove black | fx | Cut out
//@p cut | Black level | 0 | .5 | .05
vec4 run(vec2 uv) { vec4 c = A(uv); float m = max(c.r, max(c.g, c.b)), a = clamp((m - cut) / (1. - cut), 0., 1.); return vec4(c.rgb / max(m, 1e-3), a * c.a); }

//@ nogreen | Remove a colour | fx | Cut out
//@p hue | Colour | 0 | 360 | 120
//@p near | How close | .02 | .6 | .22
//@p soft | Soft edge | .01 | .4 | .1
vec3 hu(float h) { return clamp(abs(mod(h / 60. + vec3(0, 4, 2), 6.) - 3.) - 1., 0., 1.); }
vec4 run(vec2 uv) { vec4 c = A(uv); vec3 k = hu(hue); vec3 a = c.rgb - lum(c.rgb), b = normalize(k - lum(k) + 1e-5); float along = dot(a, b), off = length(a - b * along); float key = smoothstep(near * .5, near * .5 + soft, along - off * .8); vec3 o = c.rgb - b * max(along - off, 0.) * step(.001, key) * .9; return vec4(clamp(o, 0., 1.), c.a * (1. - key)); }

//@ burnbw | Black and white glow | fx | Collage
//@p level | What stays white | 0 | .9 | .19
//@p hard | Contrast | .5 | 3 | 1.3
//@p glow | Glow | 0 | 1.5 | .7
//@p neg | Negative | 0 | 1 | 0
//@p grain | Grain | 0 | 1 | .6
float lv(vec2 u) { vec4 c = A(u); float l = lum(c.rgb); if (neg > .5) l = 1. - l; return c.a * smoothstep(-.2, .27, (l - level) * hard); }
vec4 run(vec2 uv) { float s = floor(t * 12.), a0 = A(uv).a; vec2 j = (vec2(h1(floor(uv * res / 2.2) + s), h1(floor(uv * res / 2.2) + s + 40.)) - .5) * 3.4 / res; float l = pow(lv(uv + j), 1.25), r = 0., w = 0.;
  for (int i = 0; i < 8; i++) { float g = float(i) * .7854; vec2 d = vec2(cos(g), sin(g)); r += lv(uv + d * 11. / res); w += lv(uv + d.yx * 34. / res); } r /= 8.; w /= 8.;
  vec3 k = vec3(1., .925, .84) * l + (vec3(1., .2, .07) * r * (1. - l * .9) * .42 + vec3(.85, .16, .06) * w * (1. - l) * .25) * glow; float n = h1(floor(uv * res / 2.4) + s * 7.) - .5; k *= 1. + n * grain * .6 * (.3 + .7 * l); float al = max(a0, max(k.r, max(k.g, k.b))); return vec4(k / max(al, 1e-3), al); }

//@ linedraw | Line drawing | fx | Collage
//@p width | Line width | .5 | 6 | 2.2
//@p detail | Fine lines | 0 | 1 | .75
//@p rough | Broken pencil | 0 | 1 | .5
float lq(vec2 u) { vec4 c = A(u); return lum(c.rgb) * c.a + c.a * .35; }
vec4 run(vec2 uv) { float s = floor(t * 12.); vec2 w = (vec2(ns(uv * res / 28. + s * 3.), ns(uv * res / 28. + 50. + s * 3.)) - .5) * 4. / res, u = uv + w, d = width / res; float a = 0., b = 0.; for (int i = -1; i < 2; i++) { vec2 o = vec2(float(i)) * d * .6; a += lq(u + vec2(d.x, o.y)) - lq(u + vec2(-d.x, o.y)); b += lq(u + vec2(o.x, d.y)) - lq(u + vec2(o.x, -d.y)); }
  float lo = mix(.34, .10, detail), e = smoothstep(lo, lo * 2.4, length(vec2(a, b)) / 3.); e *= mix(1., smoothstep(.1, .45, ns(uv * res / 5. + s * 11.) + .22), rough); e *= .82 + .36 * h1(floor(uv * res / 2.2) + s); float al = max(A(uv).a, e); return vec4(vec3(1., .93, .85) * e / max(al, 1e-3), al); }

//@ printdots | Big print dots | fx | Collage
//@p size | Dot size | 5 | 40 | 13
//@p level | What stays white | 0 | .9 | .2
//@p neg | Negative | 0 | 1 | 0
vec4 run(vec2 uv) { vec2 q = uv * res; vec2 r = vec2(q.x + q.y, q.y - q.x) * .7071 * 6.2832 / size; float w = (cos(r.x) + cos(r.y)) * .25 + .5, l = 0.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec4 c = A(uv + vec2(x, y) * size * .3 / res); float q0 = lum(c.rgb); if (neg > .5) q0 = 1. - q0; l += c.a * smoothstep(-.2, .27, (q0 - level) * 1.3); } l /= 9.;
  float k = clamp((l * 1.05 - w * .92) * 5. + .5, 0., 1.) * step(.06, l), n = h1(floor(q / 2.4) + floor(t * 12.)) - .5; return vec4(vec3(1., .925, .84) * k * (1. + n * .4), max(A(uv).a, k)); }

//@ onecolour | One flat colour | fx | Collage
//@p col | 0 red, 1 orange, 2 blue, 3 cream, 4 black | 0 | 4 | 0
//@p shapes | Keep the photo's shapes | 0 | 1 | 0
//@p grain | Grain | 0 | 1 | .5
vec4 run(vec2 uv) { float a = 0.; for (int i = 0; i < 4; i++) { float g = float(i) * 1.5708 + .78; a += A(uv + vec2(cos(g), sin(g)) * 1.2 / res).a; } a /= 4.; vec3 k = col < .5 ? vec3(.86, .1, .04) : col < 1.5 ? vec3(.95, .58, .15) : col < 2.5 ? vec3(.55, .78, .93) : col < 3.5 ? vec3(1., .92, .84) : vec3(.01); float n = h1(floor(uv * res / 2.5) + floor(t * 12.)) - .5; k *= mix(1., smoothstep(.1, .6, lum(A(uv).rgb)), shapes); return vec4(k * (1. + n * grain * .55), a); }

//@ warmfilm | Warm film | fx | Collage
//@p light | Light | .3 | 2 | 1.1
//@p glow | Glow | 0 | 1.5 | .7
//@p grain | Grain | 0 | 1 | .5
vec4 run(vec2 uv) { float s = floor(t * 12.); vec4 c = A(uv); vec3 k = c.rgb * light; k = mix(k, k * k * (3. - 2. * k), .75); k = mix(vec3(lum(k)), k, 1.22); vec3 g = vec3(0); for (int i = 0; i < 10; i++) { float a = float(i) * 2.4, r = 6. + float(i) * 4.; vec4 q = A(uv + vec2(cos(a), sin(a)) * r / res); g += max(q.rgb * light * q.a - .6, 0.); } k = 1. - (1. - clamp(k, 0., 1.)) * (1. - clamp(vec3(1., .42, .22) * lum(g / 10.) * 1.8 * glow * (1. - lum(k) * .6), 0., 1.));
  float n = h1(floor(uv * res / 2.2) + s * 5.) - .5; k = k * (1. + n * .5 * grain) + n * .03 * grain; return vec4(k, c.a); }

//@ backdrop | Blurred backdrop | fx | Collage
//@p blur | Blur | 0 | 1 | .5
//@p dark | Darker | 0 | 1 | .55
//@p grain | Grain | 0 | 1 | .4
vec4 run(vec2 uv) { vec4 c = vec4(0); float w = 0., r0 = h1(floor(uv * res)) * 6.2832; for (int i = 0; i < 32; i++) { float f = (float(i) + .5) / 32., a = float(i) * 2.39996 + r0 * .25; vec4 q = A(mir(uv + vec2(cos(a), sin(a)) * sqrt(f) * blur * vec2(.13, .13 * asp))); c += q; w += 1.; } c /= w; float n = h1(floor(uv * res / 2.4) + floor(t * 12.)) - .5; vec3 k = c.rgb * mix(vec3(1), c.rgb * (3. - 2. * c.rgb), .6); return vec4(k * (1. - dark) * (1. + n * grain), 1.); }

//@ comeapart | Come apart | fx | Collage
//@p amount | How far | 0 | 1 | .4
//@p n | Pieces | 2 | 14 | 6
//@p loop | Seconds out and back, 0 = hold | 0 | 6 | 2
//@p spin | Pieces turn | 0 | 1 | .4
vec2 sd(vec2 c) { return c + .5 + (vec2(h1(c + 3.), h1(c + 71.)) - .5) * .85; }
vec4 run(vec2 uv) { float k = amount * (loop > .05 ? pow(.5 - .5 * cos(6.2832 * t / loop), .8) : 1.); vec2 S = vec2(asp, 1.) * n, g = uv * S, m = S * .5, b = floor(m + (g - m) / (1. + k * .9)); vec4 best = vec4(0); float top = -1.;
  for (int y = -2; y < 3; y++) for (int x = -2; x < 3; x++) { vec2 c = b + vec2(x, y), q = sd(c), d = q - m; float r1 = h1(c + 17.), r2 = h1(c + 29.); if (r1 < top) continue;
    vec2 at = m + d * (1. + k * (.45 + .9 * r1)) + (vec2(r2, h1(c + 43.)) - .5) * k * 1.3; vec2 l = rot(g - at, (r2 - .5) * k * spin * 3.4) + q; if (length(l - q) > 1.5) continue;
    float d0 = length(l - q), d1 = 9.; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 c2 = floor(l) + vec2(i, j); if (c2 == c) continue; d1 = min(d1, length(l - sd(c2))); }
    if (d1 < d0) continue; vec2 u = l / S; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) continue; vec4 a = A(u); if (a.a < .05) continue; a.rgb *= 1. - .55 * smoothstep(.07, .0, d1 - d0) * min(1., k * 5.); best = a; top = r1; }
  return best; }

//@ slowshutter | Slow shutter | fx | Blur
//@p amount | Drag | 0 | 1 | .5
//@p dir | Angle | 0 | 360 | 15
//@p x | Sharp spot: across | 0 | 1 | .5
//@p y | Sharp spot: down | 0 | 1 | .5
//@p size | Sharp spot: size | 0 | 1 | .35
//@p rate | Changes per second | 0 | 24 | 10
vec4 run(vec2 uv) { float s = floor(t * rate), j = h1(vec2(s, 5.)); vec2 d = (uv - vec2(x, y)) * vec2(asp, 1.); float far = smoothstep(size * .35, size * 1.5 + .05, length(d) + (ns(uv * 5. + s) - .5) * .12);
  float a = radians(dir) + (ns(uv * vec2(asp, 1.) * 1.8 + s * .37) - .5) * .7 + (j - .5) * .3; vec2 w = vec2(cos(a) / asp, sin(a)) * amount * .30 * far * (.65 + .7 * j); vec4 c = vec4(0), hi = vec4(0); float n = h1(floor(uv * res)) - .5;
  for (int i = 0; i < 28; i++) { float f = (float(i) + .5 + n) / 28.; vec4 q = A(mir(uv + w * (f - .35))); q.rgb *= q.a; c += q; hi = max(hi, q * (1. - f * .75)); } c /= 28.; vec4 o = mix(c, max(c, hi), .42 * far); vec4 a0 = A(uv); a0.rgb *= a0.a; o = mix(o, a0, (1. - far) * .8); return vec4(o.rgb / max(o.a, 1e-3), o.a); }

//@ throughdark | Through the dark part | tr | Collage
//@p x | Dark spot: across | 0 | 1 | .5
//@p y | Dark spot: down | 0 | 1 | .5
//@p far | How deep | 2 | 30 | 14
//@p soft | Soft edge | .02 | .5 | .16
vec4 run(vec2 uv) { vec2 c = vec2(x, y), v = (uv - c) * vec2(asp, 1.); float e = pow(p, 1.15), z = exp(log(far) * e); vec2 u = c + (uv - c) / z; float l = 0.; for (int i = 0; i < 9; i++) { float g = float(i) * 2.4; l += lum(A(mir(u + vec2(cos(g) / asp, sin(g)) * .012 * sqrt(float(i)))).rgb); } l /= 9.;
  float R = length(v) / z, reach = .03 + .025 * p + 1.2 * pow(max(p - .84, 0.) / .16, 2.), near = smoothstep(reach + .045, reach, R), th = mix(.0, .34, smoothstep(.08, .45, p)) + 1.4 * smoothstep(.8, .97, p), m = near * smoothstep(soft, -soft * .4, l - th); m = max(m, smoothstep(.9, 1., p));
  float s = mix(.30, 1., 1. - pow(1. - p, 2.2)); vec4 b = B(mir(c + (uv - c) / s)); vec4 a = A(mir(u)); vec3 k = mix(a.rgb, max(b.rgb, a.rgb * .35 * (1. - p)), m); return vec4(k, 1.); }

//@ blownout | Blown out | tr | Collage
//@p white | Brightness of the white | .3 | 1 | 1
//@p wobble | Wobble | 0 | 1 | .5
float ex(float l, float a, float b) { return smoothstep(a, b, l); }
vec4 run(vec2 uv) { float s = floor(p * 9.), f = floor(t * 25.); bool sec = s > 3.5; vec2 w = vec2((ns(vec2(uv.y * 26., f)) - .5) * .05 + sin(uv.y * 40. + f * 2.) * .006, 0.) * wobble * (s == 1. || s == 2. || s == 3. ? 1. : .12); vec2 u = uv + w, d = 2.2 / res; vec3 k, ink = vec3(1., .965, .92) * white;
  if (s < 1.) return A(uv); if (s > 7.5) return B(uv);
  if (s < 3.) { float e = lum(A(u + d).rgb) - lum(A(u - d).rgb), l = lum(A(u).rgb); k = vec3(.9, .93, 1.) * (max(e, 0.) * (s < 2. ? 1.1 : .5) + l * l * (s < 2. ? .07 : .02)); k += ink * ex(l + (h1(vec2(floor(u.y * res.y / 3.), floor(u.x * 46.) + f)) - .5) * .25, s < 2. ? 1.02 : .86, 1.08); return vec4(k * (.8 + .4 * h1(floor(uv * res / 2.) + f)), 1.); }
  float l = lum(B(u).rgb); if (s < 4.) { float cutY = .45 + .08 * sin(f); k = uv.y < cutY ? vec3(l * l * .05) : ink * ex(l, .30, .42); return vec4(k, 1.); }
  if (s < 5.5) return vec4(ink * ex(l, .28, .40), 1.); vec3 b = B(uv).rgb; k = 1. - exp(-b * (s < 7. ? 3.6 : 1.9)); return vec4(mix(k, k * ink / max(ink.r, .01), .5) * mix(white, 1., .5), 1.); }

//@ stripswap | Swapped strip by strip | tr | Collage
//@p n | Strips | 3 | 16 | 8
//@p rate | Changes per second | 4 | 20 | 11
//@p flatc | Flat colours | 0 | 1 | .35
vec4 run(vec2 uv) { float y0 = uv.y * n + (ns(vec2(uv.y * n * .5, 9.)) - .5) * .9, b = floor(y0), fy = fract(y0), hb = h1(vec2(b, 7.)), s = floor(t * rate), a0 = .06 + .30 * h1(vec2(b, 2.)), a1 = .52 + .42 * hb; float sl = (h1(vec2(b, 21.)) - .5) * .05;
  vec4 c; if (p < a0) c = A(mir(uv + vec2(p > .05 ? sl : 0., 0.))); else if (p >= a1) c = B(mir(uv + vec2(p < a1 + .07 ? -sl : 0., 0.))); else { float q = h1(vec2(b + 31. * s, 13.)), r1 = h1(vec2(b + 17. * s, 3.)), r2 = h1(vec2(b + 23. * s, 5.)); vec2 o = vec2(r1, r2); float z = 1.6 + 4. * r2 * r1; vec2 u = mir(o + (uv - .5) * vec2(1., 1.) / z * vec2(r1 > .5 ? 1. : -1., 1.));
    if (q < flatc) { vec3 m = vec3(0); for (int i = 0; i < 6; i++) { float g = float(i); vec2 j = vec2(h1(o * 90. + g), h1(o * 90. + g + 40.)); m += (r1 > .5 ? A(j) : B(j)).rgb; } m /= 6.; float l = lum(m); m = clamp(mix(vec3(l), m, 2.2) * 1.25, 0., 1.); c = vec4(m * (.94 + .1 * ns(uv * res / 3.)), 1.); } else c = (r2 > .45 ? B(u) : A(u)); }
  float line = p > .05 && p < a1 + .07 ? smoothstep(.10, .0, fy) : 0.; c.rgb = mix(c.rgb, c.rgb * .45 + vec3(.5, .47, .42) * smoothstep(.05, .02, fy), line * .7); return vec4(c.rgb, 1.); }

//@ stretchthrough | Stretched through | tr | Collage
//@p x | Where it starts | 0 | 1 | .5
//@p up | Up and down | 0 | 1 | 0
//@p rough | Rows differ | 0 | 1 | .6
vec4 run(vec2 uv) { bool V = up > .5; float a = V ? uv.y : uv.x, b = V ? uv.x : uv.y, R = V ? res.x : res.y; float row = ns(vec2(b * 14., 3.)) * .6 + ns(vec2(b * 60., 8.)) * .25 + h1(vec2(floor(b * R / 5.), 4.)) * .15; bool two = p > .5; float q = two ? (1. - p) * 2. : p * 2.; q = clamp(q * (1. + rough * .7) - rough * .7 * row, 0., 1.); q = q * q * (3. - 2. * q);
  float w = mix(1.05, .0, q), d = a - x, ad = abs(d), k = mix(2., 70., q); float o = ad < w ? ad : w + (1. - exp(-(ad - w) * k)) / k; float u = x + sign(d) * o; u = mir(vec2(u, 0.)).x; vec2 g = V ? vec2(b, u) : vec2(u, b); vec4 ca = A(g), cb = B(g); float m = smoothstep(.44, .56, p + (row - .5) * .10 * rough); vec4 c = mix(ca, cb, two ? max(m, step(.56, p)) : min(m, step(.44, p))); c.rgb *= 1. + .12 * q * (row - .5); return vec4(c.rgb, 1.); }

//@ twistflip | Turns over row by row | tr | Collage
//@p rough | Rows out of step | 0 | 1 | .6
//@p fade | Fades as it turns | 0 | 1 | .6
vec4 run(vec2 uv) { float r = floor(uv.y * res.y / 6.) * 6. / res.y, d = .74 * ns(vec2(r * 2.8, 2.)) + .20 * ns(vec2(r * 13., 5.)) + .06 * h1(vec2(floor(r * 70.), 8.)), g = rough * 1.1, q = clamp(p * (1. + g) - d * g, 0., 1.); q = q * q * (3. - 2. * q); float a = q * 3.14159, c = cos(a), s = sin(a), X = (uv.x - .5) * 2.; float u = X / max(abs(c) + .10 * s, 1e-3), pers = 1. + u * s * .18 * sign(c); u *= pers; if (abs(u) > 1.) return vec4(vec3(.0), 1.); vec2 v = vec2(u * .5 + .5, uv.y);
  vec3 k = c > 0. ? A(v).rgb : B(v).rgb; float l = lum(k); float side = u * sign(c) * .5 + .5; k = mix(k, vec3(1., .93, .82) * mix(.10, .85, side) * (.35 + .65 * l), fade * smoothstep(.15, .85, s)); return vec4(k * (1. - .35 * s), 1.); }

//@ doodles | Felt-tip doodles | fx | Collage
//@p many | How many | 0 | 1 | .6
//@p size | Size | .3 | 2 | 1
//@p shape | Shape: 1 stars, 2 crosses, 3 bolts, 4 loops, 5 mixed | 1 | 5 | 1
//@p ink | Pens: 0 all colours, 1 white, 2 black, 3 one colour | 0 | 3 | 0
//@p hue | The one colour | 0 | 360 | 50
//@p rate | Redrawn per second | 0 | 24 | 10
//@p turn | Keeps turning | 0 | 1 | .35
//@p x | Keep clear: across | 0 | 1 | .5
//@p y | Keep clear: down | 0 | 1 | .5
//@p clear | Keep clear: size | 0 | 1 | .32
float sg(vec2 v, vec2 a, vec2 b) { vec2 d = b - a; return length(v - a - d * clamp(dot(v - a, d) / max(dot(d, d), 1e-6), 0., 1.)); }
vec2 jt(float a, float b, float c) { return vec2(h1(vec2(a * 7. + b, c)), h1(vec2(a * 7. + b + 400., c + 9.))) - .5; }
float doo(vec2 v, float kind, float k) { float d = 9.; vec2 a, b;   // distance to the middle of the pen line; every pass misses by a bit, like a hand going over it again
  if (kind < 1.5) { for (int j = 0; j < 2; j++) for (int i = 0; i < 5; i++) { float q = float(i), w = float(j); a = rot(vec2(0., -1.), q * 1.25664) + jt(q, w, k) * .2; b = rot(vec2(0., -1.), (q + 2.) * 1.25664) + jt(q, w + 20., k) * .2; d = min(d, sg(v, a, b)); }
    for (int i = 0; i < 10; i++) { float q = float(i); a = rot(vec2(0., i % 2 == 0 ? -.96 : -.46), q * .62832) + jt(q, 40., k) * .10; b = rot(vec2(0., i % 2 == 0 ? -.46 : -.96), (q + 1.) * .62832) + jt(q, 60., k) * .10; d = min(d, sg(v, a, b)); }
    for (int i = 0; i < 5; i++) { float q = float(i); a = rot(vec2(0., -.86), q * 1.25664) + jt(q, 80., k) * .10; b = rot(vec2(0., -.22), q * 1.25664) + jt(q, 81., k) * .5; d = min(d, sg(v, a, b)); } return d; }
  if (kind < 2.5) { for (int i = 0; i < 6; i++) { float q = float(i), o = (floor(q / 2.) - 1.) * .13, m = mod(q, 2.) * 2. - 1.; a = vec2(-.7 * m, -.7) + vec2(o, -o * m) + jt(q, 1., k) * .16; b = -vec2(-.7 * m, -.7) + vec2(o, -o * m) + jt(q, 30., k) * .16; d = min(d, sg(v, a, b)); } return d; }
  if (kind < 3.5) { for (int i = 0; i < 4; i++) { float q = float(i), o = (q - 1.5) * .11; vec2 e = vec2(o, o * .4); a = vec2(.34, -1.) + e + jt(q, 1., k) * .13; b = vec2(-.42, .12) + e + jt(q, 2., k) * .1; vec2 c = vec2(.38, -.10) + e + jt(q, 3., k) * .1, f = vec2(-.28, 1.) + e * .3 + jt(q, 4., k) * .1; d = min(d, min(sg(v, a, b), min(sg(v, b, c), sg(v, c, f)))); } return d; }
  a = vec2(9.); for (int i = 0; i < 42; i++) { float q = float(i) / 41., g = q * 18. + h1(vec2(k, 4.)) * 6.; b = vec2(cos(g), sin(g) * .82) * (.92 - .74 * q + (ns(vec2(q * 9., k)) - .5) * .34); if (i > 0) d = min(d, sg(v, a, b)); a = b; } return d; }
vec3 pen(float i) { i = mod(i, 6.); return i < .5 ? vec3(1., .80, .05) : i < 1.5 ? vec3(.14, .34, .92) : i < 2.5 ? vec3(.95, .32, .78) : i < 3.5 ? vec3(.95, .22, .13) : i < 4.5 ? vec3(.09, .76, .85) : vec3(.27, .71, .17); }
vec4 run(vec2 uv) { vec4 a = A(uv); vec2 S = vec2(asp, 1.), G = vec2(4., 6.), g = floor(uv * G); float s = floor(t * rate + 1e-3), al = 0.; vec3 col = vec3(0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = g + vec2(i, j); float id = c.x + 1. + (c.y + 1.) * 7., r0 = h1(vec2(id, 3.)); vec2 q = (c + .5 + (vec2(h1(vec2(id, 11.)), h1(vec2(id, 12.))) - .5) * .5 + vec2(mod(c.y, 2.) * .4 - .2, 0.)) / G, e = (q - vec2(x, y)) * S; if (h1(vec2(id, 5.)) > many * 1.15 || length(e * vec2(1., .62)) < clear * .62) continue;
    float R = (.034 + .044 * r0 * r0) * size * (1. + .13 * sin(s * 1.57 + id * 2.1)), k = id * 31. + s, kind = shape > 4.5 ? 1. + floor(h1(vec2(id, 21.)) * 3.99) : floor(shape + .5); vec2 v = (uv - q) * S / R - jt(id, 90., k) * .10; if (dot(v, v) > 2.2) continue;
    float an = (r0 - .5) * .9 + (kind < 1.5 ? s * .175 * turn * 2.9 * (h1(vec2(id, 8.)) < .5 ? -1. : 1.) : sin(s * .22 + id) * turn * .6), d = doo(rot(v, an), kind, k), w = .068 + .02 * h1(vec2(id, 2.)), ed = 1.2 / (R * res.y); float o = 1. - smoothstep(w - ed, w + ed, d); if (o <= al) continue;
    vec3 p0 = pen(floor(mod(c.x + c.y * 2. + floor(h1(vec2(id, 6.)) * 2.), 6.))); vec3 ho = clamp(abs(mod(hue / 60. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.) * .92 + .04; col = ink < .5 ? p0 : ink < 1.5 ? vec3(.985, .98, .96) : ink < 2.5 ? vec3(.03) : ho; al = o; }
  return vec4(mix(a.rgb, col, al), max(a.a, al)); }

//@ stars | Hand-drawn stars | fx | Collage | stars.png
//@q stars
//@p many | How many | 0 | 1 | .75
//@p size | Size | .4 | 1.6 | 1
//@p line | Line thickness | .5 | 2.5 | 1
//@p front | How many sit in front of the subject | 0 | 1 | .3
//@p clear | Space kept around the subject | 0 | .1 | .02
//@p edge | Colour of the scratched edge | 0 | 360 | 39
//@p rate | Redrawn, times per second (0 = still) | 0 | 12 | 8
//@p swing | Move with the 3D wiggle | 0 | 1 | 1
//@p draw | Seconds to draw themselves on (0 = just there) | 0 | 2 | 0
//@p turn | Turn into other stars: 0 no, 1 yes | 0 | 1 | 0
//@p hold | Seconds before they turn into others | .2 | 6 | 1.25
//@p place | Shuffle where they sit | 0 | 20 | 0
//@p wa | - | 0 | 1 | 0
//@p ws | - | 0 | 9 | 1.8
//@p wn | - | 0 | 2 | 1
//@p wp | - | 0 | 1 | .5
//@p wz | - | 1 | 2 | 1
//@p wm | - | 0 | 1 | .75
//@p wl | - | 0 | 1 | .25
float eq(float k) { return (h1(vec2(k, 7.3)) - .5); }
vec4 scr(vec2 v, float n, float w0, vec2 a, float K, float px, float an) {   // one star at one moment, like a line scratched into film. v: -.5 to .5 is the star, w0: which of the 6 people's versions, a: from and to which part of the line, K: line thickness, px: one screen dot
  vec2 f = vec2(eq(K * 91. + an), eq(an + 13.)) * .011, u1 = clamp((v + f) / 1.24 + .5, .006, .994), u2 = clamp((v + f * .3) / 1.24 + .5, .006, .994), z = vec2(16., 6.);
  vec3 d1 = texture(tb, (vec2(n, w0) + u1) / z).rgb, d2 = texture(tb, (vec2(n, mod(w0 + 1., 6.)) + u2) / z).rgb; float q1 = (1. - d1.r) * .08 / K, q2 = (1. - d2.r) * .08 / K, m1 = step(d1.g, a.y) * step(a.x, d1.b + .002), m2 = step(d2.g, a.y) * step(a.x, d2.b + .002);
  vec2 g = v * 150. / K; float n1 = ns(g * 1.5 + an * 3.1) - .5, n2 = ns(g * .55 + an * 7.7) - .5, e = px / K + .0012, l1 = 1. - smoothstep(-e, e, q1 - .0092 + n1 * .0075), l2 = 1. - smoothstep(-e, e, q2 - .0058 + n1 * .0075), y = 1. - smoothstep(-e * 1.5, e * 1.5, q1 - .0185 + n2 * .026 + n1 * .008);
  return vec4(max(l1 * m1, l2 * m2 * .9), y * m1 * .85, 0., 0.); }
vec4 inkd(vec2 c, float hue) { vec3 hc = clamp(abs(mod(hue / 60. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.) * .83 + .10; float al = c.x + (1. - c.x) * c.y; return vec4(mix(hc, vec3(1., 1., .92), c.x / max(al, 1e-4)), al); }
float lr(float s, float n) { float f = fract(s + 1e-3); return n < .5 ? sin(6.28319 * s) : n < 1.5 ? 1. - abs(floor(f * 6.) - 3.) * 2. / 3. : (f < .5 ? -1. : 1.); }   // same swing as the wiggle on this picture (its settings come in as wa..wl)
vec2 on2(vec2 u) { return hasm > 2.5 ? P(u).rg : hasm > .5 ? M(u).yy : vec2(0.); }   // is the subject here? x: ever, y: always (a clip's map knows everywhere the person goes)
float touch(vec2 q, float r) { float v = on2(q).x, e = r + clear + wa * .03; for (int k = 0; k < 12; k++) { float a = float(k) * .5236, z = k % 2 == 0 ? e : e * .62; v += step(.12, on2(q + vec2(cos(a) / asp, sin(a)) * z).x); } return v / 13.; }   // how much of the subject is inside this circle, wherever the wiggle takes it
vec4 run(vec2 uv) { vec4 a = A(uv); vec2 S = vec2(asp, 1.), G = vec2(max(2., floor(asp * 5.4 + .5)), 5.), g = floor(uv * G); float T = floor(t * 12. + 1e-3) / 12., s = floor(t * rate + 1e-3), sd = floor(place) * 131., cell = min(asp / G.x, 1. / G.y) * .5, sw = lr(t * ws, floor(wn + .5)) * wa * .05 * swing, d0 = mix(wl, wm, wp), kk = 1. / max(wm - wl, .25); vec2 al = vec2(0.); bool moves = turn > .5 || draw > .02;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = g + vec2(i, j); if (c.x < 0. || c.y < 0. || c.x >= G.x || c.y >= G.y) continue; vec2 far2 = max(abs((uv - (c + .5) / G) * S) - .5 / G * S, 0.); if (max(far2.x, far2.y) > cell * .45 + abs(sw) * asp) continue;
    float b0 = c.x + 1. + c.y * 11. + sd, id = b0; vec2 win = vec2(0., 1.); bool still = true;
    if (moves) { float D = draw * mix(.75, 1.25, h1(vec2(b0, 2.))), H = hold * mix(.8, 1.3, h1(vec2(b0, 4.))), W = draw > .02 ? .34 : 0., C = D + H + W + .06, u = T - (draw > .02 ? h1(vec2(b0, 6.)) * min(1.3, L * .3) : 0.), cy = 0.; if (u < 0.) continue; if (turn > .5) { cy = floor(u / C); u -= cy * C; if (u > D + H + W) continue; } id = b0 + cy * 57.;
      if (u < D) { win = vec2(0., u / D); still = false; } else if (turn > .5 && u > D + H) win = vec2((u - D - H) / max(W, 1e-3), 1.); }
    if (h1(vec2(b0, 5.)) > many) continue; bool fr = h1(vec2(b0, 33.)) < front * (hasm > 2.5 ? 2. : 1.); vec2 q; float R = 0.; int tries = hasm > .5 && hasm != 2. ? 9 : 1; bool near = false;   // its place never changes, whatever it turns into
    for (int n = 0; n < tries; n++) { float f = float(n), r = cell * mix(.6, 1.08, h1(vec2(b0, 3.))) * size * (1. - f * .075); vec2 o = (vec2(h1(vec2(b0, 11. + f)), h1(vec2(b0, 71. + f))) - .5) * 2. * max(vec2(.5) / G * S - r * .9, 0.) / S; if (length((uv - (c + .5) / G - o) * S) < r * 1.75 + abs(sw) * asp * 2.) near = true; } if (!near) continue;   // quick way out: this dot can't be in any of its possible places
    for (int n = 0; n < tries; n++) { float f = float(n), r = cell * mix(.6, 1.08, h1(vec2(b0, 3.))) * size * (1. - f * .075); vec2 o = (vec2(h1(vec2(b0, 11. + f)), h1(vec2(b0, 71. + f))) - .5) * 2. * max(vec2(.5) / G * S - r * .9, 0.) / S; q = (c + .5) / G + o; if (hasm < .5) { R = r; break; } vec2 z = (q - .5) / wz + .5; float v = touch(z, r * .95); if (hasm > 1.5 && hasm < 2.5) { R = r * (1. - smoothstep(0., .22, v)); fr = false; break; } if (v < .01) { fr = false; R = r; break; } if (fr && q.y > .5 && on2(z).y > .5 && v > .8) { R = r; break; } }   // the first place that is whole wins, or the square stays empty
    if (R < .012) continue; float dq = fr ? wm : hasm > 2.5 || (hasm > .5 && hasm < 1.5) ? Nb((q - .5) / wz + .5) : wl; q.x += sw * (dq - d0) * kk * wz;   // it moves like whatever it sits on
    vec2 v = rot((uv - q) * S / (2. * R), (h1(vec2(id, 14.)) - .5) * .7); if (max(abs(v.x), abs(v.y)) > .6) continue; float px = 960. * 2. * R, K = line * pow(150. / px, .6);
    vec2 o = scr(v, floor(h1(vec2(id, 15.)) * 15.99), still ? mod(s + b0, 6.) : 0., win, K, .7 / (2. * R * res.y), s + id).xy; if (hasm > 1.5 && hasm < 2.5) o *= 1. - smoothstep(.06, .4, M(uv).y); al = max(al, o); }
  vec4 k = inkd(al, edge); return vec4(mix(a.rgb, k.rgb, k.a), max(a.a, k.a)); }

//@ shape | Line, colour, timing | sh | Collage | stars.png
//@q stars
//@p n | Which star | 0 | 15 | 0
//@p line | Line thickness | .5 | 2.5 | 1
//@p edge | Colour of the scratched edge | 0 | 360 | 39
//@p rate | Redrawn, times per second (0 = still) | 0 | 12 | 8
//@p draw | Seconds to draw itself on (0 = just there) | 0 | 2 | 0
//@p turn | Turns into other stars: 0 no, 1 yes | 0 | 1 | 0
//@p hold | Seconds before it turns into another | .2 | 6 | 1.25
//@p wipe | Wiped off at the end: 0 no, 1 yes | 0 | 1 | 0
float eq(float k) { return (h1(vec2(k, 7.3)) - .5); }
vec4 scr(vec2 v, float n, float w0, vec2 a, float K, float px, float an) {   // one star at one moment, like a line scratched into film. v: -.5 to .5 is the star, w0: which of the 6 people's versions, a: from and to which part of the line, K: line thickness, px: one screen dot
  vec2 f = vec2(eq(K * 91. + an), eq(an + 13.)) * .011, u1 = clamp((v + f) / 1.24 + .5, .006, .994), u2 = clamp((v + f * .3) / 1.24 + .5, .006, .994), z = vec2(16., 6.);
  vec3 d1 = texture(tb, (vec2(n, w0) + u1) / z).rgb, d2 = texture(tb, (vec2(n, mod(w0 + 1., 6.)) + u2) / z).rgb; float q1 = (1. - d1.r) * .08 / K, q2 = (1. - d2.r) * .08 / K, m1 = step(d1.g, a.y) * step(a.x, d1.b + .002), m2 = step(d2.g, a.y) * step(a.x, d2.b + .002);
  vec2 g = v * 150. / K; float n1 = ns(g * 1.5 + an * 3.1) - .5, n2 = ns(g * .55 + an * 7.7) - .5, e = px / K + .0012, l1 = 1. - smoothstep(-e, e, q1 - .0092 + n1 * .0075), l2 = 1. - smoothstep(-e, e, q2 - .0058 + n1 * .0075), y = 1. - smoothstep(-e * 1.5, e * 1.5, q1 - .0185 + n2 * .026 + n1 * .008);
  return vec4(max(l1 * m1, l2 * m2 * .9), y * m1 * .85, 0., 0.); }
vec4 inkd(vec2 c, float hue) { vec3 hc = clamp(abs(mod(hue / 60. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.) * .83 + .10; float al = c.x + (1. - c.x) * c.y; return vec4(mix(hc, vec3(1., 1., .92), c.x / max(al, 1e-4)), al); }
vec4 run(vec2 uv) { float T = floor(t * 12. + 1e-3) / 12., s = floor(t * rate + 1e-3), D = max(draw, .001), W = draw > .02 ? .34 : .001, C = D + hold + W + .06, u = T, cy = 0.; if (turn > .5) { cy = floor(T / C); if (L - cy * C < D + .5 && cy > 0.) cy -= 1.; u = T - cy * C; }   // one star in its own square; no new one if there's no time left to draw it
  float left = L - T, end = turn > .5 && L - (cy + 1.) * C >= D + .5 ? (u - D - hold) / W : wipe > .5 ? (.34 - left) / .34 : 0.; vec2 w = vec2(clamp(end, 0., 1.), draw < .02 ? 1. : min(1., u / D)); if (end >= 1. || (draw > .02 && u <= 0.)) return vec4(1., 1., 1., 0.);
  float id = mod(floor(n + .5) + cy * 7., 16.); vec2 o = scr(rot((uv - .5) * 1.27, (h1(vec2(id, cy)) - .5) * .5 * min(cy, 1.)), id, draw > .02 && u < D ? 0. : mod(s, 6.), w, line, .9 / res.y, s + id * 31.).xy; return inkd(o, edge); }

//@ wiggle | 3D wiggle | fx | Collage
//@q wiggle
//@p amount | How far it swings | 0 | 1 | .6
//@p speed | Swings per second | .1 | 4 | 1.8
//@p snap | Movement: 0 smooth, 1 four views like a real 3D camera, 2 straight flip left and right | 0 | 2 | 1
//@p depth | How round the subject itself is (1 = as the photo says) | 0 | 1.5 | 1
//@p pivot | Still point: 0 the background, 1 the subject | 0 | 1 | .5
//@p behind | Behind the subject: 0 dark, 1 colour from the picture, 2 the colour below, 3 filled in | 0 | 3 | 3
//@p hue | The colour | 0 | 360 | 85
//@p rate | Pictures per second when smooth, 0 = every frame | 0 | 30 | 12
//@p x | What stays still: across | 0 | 1 | .5
//@p y | What stays still: down | 0 | 1 | .5
//@p zoom | Zoom in to hide the edges | 1 | 1.2 | 1.05
float lr(float s, float n) { float f = fract(s + 1e-3); return n < .5 ? sin(6.28319 * s) : n < 1.5 ? 1. - abs(floor(f * 6.) - 3.) * 2. / 3. : (f < .5 ? -1. : 1.); }   // only ever left and right
vec2 march(vec2 uv, vec2 k, float d0, float ms, bool front) {   // a ray for every dot: come down from the nearest height and stop at the first thing in the way
  float hi = 1., lo = 0.; for (int i = 1; i <= 28; i++) { float h = 1. - float(i) / 28.; vec2 z = uv - k * (h - d0); float g = front ? ms + (M(z).x - ms) * depth : Nb(z); if (g >= h) { lo = h; break; } hi = h; }
  for (int i = 0; i < 7; i++) { float h = (hi + lo) * .5; vec2 z = uv - k * (h - d0); float g = front ? ms + (M(z).x - ms) * depth : Nb(z); if (g >= h) lo = h; else hi = h; } return uv - k * (lo - d0); }
vec4 run(vec2 uv) { if (hasm < .5) return A(uv); float s = snap < .5 && rate > .5 ? floor(t * rate + 1e-3) / rate : t; uv = (uv - .5) / zoom + .5;
  vec2 w = vec2(lr(s * speed, floor(snap + .5)) * amount * .05, 0.), c0 = vec2(x, y); vec3 fill = vec3(.018, .016, .02); float bh = floor(behind + .5);
  if (bh > .5 && bh < 1.5) { vec3 m = vec3(0); float W = 0.; for (int i = 0; i < 24; i++) { vec2 z = vec2(h1(vec2(i, 3.)), h1(vec2(i, 8.))); vec3 q = hasm > 1.5 ? A(z).rgb : P(z); float k = max(q.r, max(q.g, q.b)) - min(q.r, min(q.g, q.b)) + .02; m += q * k; W += k; } m /= W; float l = lum(m); fill = clamp(l + (m - l) * 1.7, 0., 1.) * .42; }
  if (bh > 1.5 && bh < 2.5) fill = clamp(abs(mod(hue / 60. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.) * .92 + .04;
  if (hasm > 1.5) { float d0 = mix(.25, .75, pivot); vec2 fu = uv - w * (1. - pivot), q = uv + w * pivot; vec4 bg;   // a clip: the person at .75, the furthest thing at .25 (maps.js), everything moves by how near it is
    if (hasm > 2.5) { for (int i = 0; i < 3; i++) { vec2 m = M(fu); fu = uv - w * 2. * (.75 + (m.x - .75) * depth * smoothstep(.2, .8, m.y) - d0); } q = march(uv, w * 2., d0, .75, false); } q = mir(q);
    float on = smoothstep(.45, .95, M(fu).y) * step(abs(fu.x - .5), .5), e = min(.007, abs(w.x) * .4), c = max(M(q).y, max(M(q + vec2(e, 0.)).y, M(q - vec2(e, 0.)).y)); bg = A(q); if (on > .995) return A(fu);
    if (c > .1) { if (bh < 2.5) bg = mix(bg, vec4(fill, 1.), smoothstep(.15, .5, c)); else { vec4 su = vec4(0); float W = 1e-6; for (int k = 0; k < 2; k++) { float d = k == 0 ? 1. : -1., lo = 0., hi = 0.; for (int n = 1; n < 26; n++) { float r = float(n) * .006; if (M(q + vec2(d * r, 0.)).y < .06 && M(q + vec2(d * (r + .015), 0.)).y < .06 && M(q + vec2(d * (r + .032), 0.)).y < .06) { lo = r - .006; hi = r; break; } } if (hi <= 0.) continue; for (int m = 0; m < 5; m++) { float md = (lo + hi) * .5; if (M(q + vec2(d * md, 0.)).y < .06) hi = md; else lo = md; } vec2 z = q + vec2(d * (2. * hi + .012), 0.); float v = (1. - smoothstep(.06, .3, M(mir(z)).y) + .02) / pow(hi + .003, 4.); su += A(mir(z)) * v; W += v; } if (W > 1e-5) bg = mix(bg, su / W, smoothstep(.1, .3, c)); } }   // behind them: the real room, mirrored from the side of the gap, kept sharp
    return mix(bg, A(fu), on); }
  float ms = 0., lo = 1., ws = 1e-4; for (int j = 0; j < 10; j++) for (int i = 0; i < 7; i++) { vec2 z = (vec2(i, j) + .5) / vec2(7., 10.); float on = M(z).y; ms += M(z).x * on; ws += on; lo = min(lo, Nb(z)); } ms /= ws; if (ws < .5) ms = Nb(vec2(x, y));   // one nearness for the whole subject, and the furthest thing there is
  float gap = max(ms - lo, .25), d0 = mix(lo, ms, pivot), kk = 1. / gap;   // the same rule for every dot, as in a real camera: shift = how much nearer or further than the still point. The furthest thing swings the full way, the ground is locked at the feet, what's in front goes the other way
  vec2 b = march(uv, w * kk, d0, ms, false), f = march(uv, w * kk, d0, ms, true); float over = smoothstep(.0, .06, ms + (M(f).x - ms) * depth - Nb(b) + .10);   // two surfaces: the subject, and the world behind it
  float cov = M(b).y; if (bh > 2.5) for (int i = 0; i < 12; i++) { float g = float(i) * .5236; cov = max(cov, M(b + vec2(cos(g), sin(g) * asp) * (i % 2 == 0 ? .016 : .008)).y); } else { float e = min(.006, abs(w.x) * .3); cov = max(cov, max(M(b + vec2(e, 0.)).y, M(b - vec2(e, 0.)).y)) * step(1e-4, abs(w.x)); }
  vec2 bm = mir(b), fm = mir(f); vec4 bk = bh > 2.5 ? mix(A(bm), vec4(P(bm), 1.), smoothstep(0., .25, cov)) : mix(A(bm), vec4(fill, 1.), smoothstep(.2, .5, cov)); vec4 fr = A(fm); float al = M(f).y * step(abs(f.x - .5), .5) * step(abs(f.y - .5), .5); al = max(al, M(fm).y * step(.5, max(abs(f.x - .5), abs(f.y - .5)))) * over;
  return vec4(mix(bk.rgb, fr.rgb, al), mix(bk.a, fr.a, al)); }

//@ tileflow | Square by square | tr | Collage
//@p n | Squares across | 8 | 60 | 30
//@p wide | How ragged the edge is | .1 | 2 | .9
//@p dir | Comes from: 0 right, 1 left, 2 below, 3 above, 4 everywhere | 0 | 4 | 0
//@p stay | Stays half way for (part of the time) | 0 | .95 | 0
//@p part | Half way = this much covered | .1 | .9 | .4
//@p room | Keeps clear of the subject | 0 | 1 | .5
//@p lines | Grid lines | 0 | 1 | .75
//@p live | Squares change their mind | 0 | 1 | .4
vec4 run(vec2 uv) { float N = floor(n + .5); vec2 G = vec2(N, floor(N / asp + .5)), c = floor(uv * G), f = fract(uv * G), m = (c + .5) / G; float o = dir < .5 ? 1. - m.x : dir < 1.5 ? m.x : dir < 2.5 ? 1. - m.y : dir < 3.5 ? m.y : h1(c + 90.);
  float e = (1. - stay) * .5, k0 = stay < .01 ? p : p < e ? part * p / e : p > 1. - e ? part + (1. - part) * (p - 1. + e) / e : part;
  float beat = floor(t * 5. + h1(c + 7.) * 5.), hh = mix(h1(c), h1(c + beat * 13.), step(1. - live * .35, h1(c + 50.)));
  float near = 0.; if (hasm > .5 && room > .01) for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) { vec2 v = vec2(i, j); float r = length(v); if (r > .5 + room * 3.6) continue; near = max(near, M(m + v / G).y); }   // squares never land on the subject or right beside it, until the very end
  float last = smoothstep(.80, .98, p), q = k0 * (1. + wide) - o - hh * wide, on = step(0., q) * (near > .35 ? step(h1(c + 31.), last) : 1.); if (p <= .001) on = 0.; if (p >= .999) on = 1.;
  vec4 a = mix(A(uv), B(uv), on); vec2 px = G / res; float lw = max(1., res.x / 720. * .9), gl = lines * smoothstep(0., .12, min(p * 1., p * L / .25 * .12)) * (1. - smoothstep(.0, 1., (p * L - L + .2) / .2)); vec2 k = 1. - smoothstep(px * lw * .5, px * (lw * .5 + 1.), min(f, 1. - f)), hi = (1. - smoothstep(px * lw, px * lw * 2.4, f)) * (1. - k);
  a.rgb = mix(a.rgb, a.rgb * .16, max(k.x, k.y) * gl); a.rgb += max(hi.x, hi.y) * .07 * gl; return a; }

//@ dissolve | Dissolve | tr | Soft
vec4 run(vec2 uv) { return mixA(A(uv), B(uv), io(p)); }

//@ blurmix | Blur through | tr | Soft
//@p amount | Blur | .1 | 1 | .5
vec4 run(vec2 uv) { float k = sin(p * 3.14159) * amount * .1; vec4 s = vec4(0); float m = io((p - .3) / .4); for (int i = 0; i < 32; i++) { float r = sqrt((float(i) + .5) / 32.), a = float(i) * 2.39996; vec2 u = clamp(uv + vec2(cos(a) / asp, sin(a)) * r * k, 0., 1.); s += mix(A(u), B(u), m); } return s / 32.; }

//@ dipblack | Dip to black | tr | Soft
//@p white | White instead | 0 | 1 | 0
vec4 run(vec2 uv) { vec4 c = p < .5 ? A(uv) : B(uv); float k = io(1. - abs(p - .5) * 2.); c.rgb = mix(c.rgb, vec3(white), k); c.a = max(c.a, k); return c; }

//@ whip | Whip pan | tr | Camera
//@p dir | Angle | 0 | 270 | 0
//@p blur | Smear | 0 | 1.5 | .8
vec4 whipAt(vec2 u, vec2 d) { vec2 q = floor(u); float n = dot(q, d); return n > .5 ? B(mir(u)) : A(mir(u)); }
vec4 run(vec2 uv) { float a = floor(dir / 90. + .5) * 1.570796; vec2 d = round(vec2(cos(a), sin(a))); float e = io5(p), v = io5(p + .02) - io5(p - .02); vec4 s = vec4(0); for (int i = 0; i < 28; i++) { float o = ((float(i) + .5) / 28. - .5) * v * 5. * blur; vec2 u = uv + d * clamp(e + o * step(.001, p) * step(p, .999), 0., 1.); s += whipAt(u, d); } return s / 28.; }

//@ slide | Slide over | tr | Camera
//@p dir | Angle | 0 | 270 | 0
vec4 run(vec2 uv) { float a = floor(dir / 90. + .5) * 1.570796; vec2 d = round(vec2(cos(a), sin(a))); float e = 1. - pow(1. - p, 3.); vec2 u = uv - d * (1. - e); if (u.x >= 0. && u.x <= 1. && u.y >= 0. && u.y <= 1.) return B(u); vec4 c = A(mir(uv + d * e * .25)); c.rgb *= 1. - .5 * e; return c; }

//@ zoomin | Zoom through | tr | Camera
//@p amount | How far | 1 | 8 | 4
vec4 run(vec2 uv) { float e = io5(p), v = sin(p * 3.14159) * .35, m = smoothstep(.42, .58, p); vec4 s = vec4(0); for (int i = 0; i < 24; i++) { float o = 1. - v * (float(i) + .5) / 24.; vec4 a = A(mir((uv - .5) * o / mix(1., amount, e) + .5)), b = B(mir((uv - .5) * o / mix(1. / amount, 1., e) + .5)); s += mix(a, b, m); } return s / 24.; }

//@ spin | Spin | tr | Camera
//@p turns | Turn | -360 | 360 | 180
vec4 run(vec2 uv) { float e = io5(p), v = io5(p + .02) - io5(p - .02), m = smoothstep(.46, .54, p); vec4 s = vec4(0); for (int i = 0; i < 24; i++) { float o = ((float(i) + .5) / 24. - .5) * v * 2., k = radians(turns); float z = 1. + .5 * sin(p * 3.14159); s += mix(A(cam(uv, vec2(0), (e + o) * k, z)), B(cam(uv, vec2(0), (e + o - 1.) * k, z)), m); } return s / 24.; }

//@ glitchcut | Glitch cut | tr | Broken
//@p amount | Strength | 0 | 1 | .7
vec4 run(vec2 uv) { float f = floor(p * 9.), k = sin(p * 3.14159) * amount, row = floor(uv.y * (6. + 22. * h1(vec2(f, 1.)))); float s = (h1(vec2(row, f)) - .5) * k * .7 * step(.45, h1(vec2(row, f + 9.))); vec2 u = mir(uv + vec2(s, 0)); float w = step(h1(vec2(row, f + 31.)), smoothstep(.2, .8, p)), sp = .03 * k; vec4 a = mix(A(u), B(u), w); a.r = mix(A(mir(u + vec2(sp, 0))), B(mir(u + vec2(sp, 0))), w).r; a.b = mix(A(mir(u - vec2(sp, 0))), B(mir(u - vec2(sp, 0))), w).b; return a; }

//@ signal | Lost signal | tr | Broken
//@p snow | Static | 0 | 1 | .8
vec4 run(vec2 uv) { float k = sin(p * 3.14159), fr = floor(t * 30.), ln = floor(uv.y * 288.); float dx = k * ((h1(vec2(ln, fr)) - .5) * .12 + .2 * sin(uv.y * 14. + t * 21.) * k); vec2 u = vec2(fract(uv.x + dx), fract(uv.y + k * k * .8 * step(p, .5) + k * k * -.8 * step(.5, p))); vec4 c = p < .5 ? A(u) : B(u); float n = h1(vec2(floor(uv.x * 360.), ln + fr * 311.)); c.rgb = mix(c.rgb, vec3(n), snow * smoothstep(.25, .95, k)); c.a = max(c.a, k); return c; }

//@ filmburn | Film burn | tr | Light
//@p warm | Warm | 0 | 1 | .8
vec4 run(vec2 uv) { float k = sin(p * 3.14159), n = ns(uv * vec2(2.4, 3.1) + vec2(p * 3., 4.)) * .65 + ns(uv * 7. + p * 5.) * .35; float e = smoothstep(1. - k * 1.25, 1.15 - k * .75, n + .25 * k); vec4 c = mixA(A(uv), B(uv), smoothstep(.4, .6, p)); vec3 f = mix(vec3(1), mix(vec3(1., .16, .02), vec3(1., .85, .45), e), warm); c.rgb = 1. - (1. - clamp(c.rgb, 0., 1.)) * (1. - clamp(f * e * 1.5, 0., 1.)); c.a = max(c.a, e); return c; }

//@ flashcut | Flash cut | tr | Light
vec4 run(vec2 uv) { vec4 c = p < .5 ? A(uv) : B(uv); float k = p < .5 ? pow(p * 2., 5.) : exp(-(p - .5) * 9.); c.rgb += k * 1.1; c.a = max(c.a, k); return clamp(c, 0., 1.); }

//@ lumamelt | Bright parts first | tr | Shapes
//@p flip | Dark parts first | 0 | 1 | 0
//@p soft | Soft edge | .01 | .5 | .12
vec4 run(vec2 uv) { vec4 a = A(uv), b = B(uv); float l = lum(a.rgb); l = flip > .5 ? l : 1. - l; return mixA(a, b, smoothstep(l * (1.) , l + soft, p * (1. + soft))); }

//@ wipe | Wipe | tr | Shapes
//@p dir | Angle | 0 | 360 | 0
//@p rough | Torn edge | 0 | 1 | 0
vec4 run(vec2 uv) { vec2 d = vec2(cos(radians(dir)), sin(radians(dir))); float r = (abs(d.x) + abs(d.y)) * .5, x = dot(uv - .5, d) / r * .5 + .5; x += rough * ((ns(uv * vec2(14., 14. / asp)) - .5) * .1 + (ns(uv * vec2(70., 70. / asp)) - .5) * .03); float e = p * (1. + .14 * rough) - .07 * rough, k = smoothstep(e - .003, e + .003, x); vec4 c = mixA(B(uv), A(uv), k); float rim = rough * smoothstep(.022, .0, abs(x - e - .012)); c.rgb = mix(c.rgb, vec3(.95, .93, .88), rim * step(.002, p) * step(p, .998)); return c; }

//@ iris | Circle open | tr | Shapes
vec4 run(vec2 uv) { float r = length((uv - .5) * vec2(asp, 1.)), R = .5 * length(vec2(asp, 1.)) * 1.02 * io(p); return mixA(B(uv), A(uv), smoothstep(R - .004, R + .004, r)); }

//@ blinds | Strips | tr | Shapes
//@p n | How many | 2 | 24 | 8
//@p vert | Upright | 0 | 1 | 0
vec4 run(vec2 uv) { float x = (vert > .5 ? uv.x : uv.y) * floor(n), i = floor(x), k = clamp(p * 1.6 - i / floor(n) * .6, 0., 1.); return fract(x) < io(k) ? B(uv) : A(uv); }

//@ pixelcut | Pixels | tr | Broken
vec4 run(vec2 uv) { float k = sin(p * 3.14159), s = max(1., floor(k * k * 60.)) * res.x / 540.; vec2 u = s <= res.x / 540. ? uv : (floor(uv * res / s) + .5) * s / res; return mixA(A(u), B(u), smoothstep(.4, .6, p)); }

//@ ripple | Ripple | tr | Broken
//@p amount | Strength | 0 | 1 | .5
vec4 run(vec2 uv) { vec2 d = (uv - .5) * vec2(asp, 1.); float r = length(d), k = sin(p * 3.14159); vec2 o = d / max(r, 1e-3) * sin(r * 42. - p * 24.) * .05 * amount * k / vec2(asp, 1.); return mixA(A(mir(uv + o)), B(mir(uv + o)), io(p)); }

//@ hide | Hide a face or thing | fx | Cut out | static.jpg
//@p kind | 0 pixels, 1 blur, 2 static, 3 black, 4 white | 0 | 4 | 2
//@p x | Across | 0 | 1 | .5
//@p y | Down | 0 | 1 | .4
//@p w | Width | .02 | 1.5 | .3
//@p h | Height | .02 | 1.5 | .22
//@p round_ | Round, not square | 0 | 1 | 1
//@p soft | Soft edge | 0 | 1 | .25
//@p size | Strength | .02 | 1 | .35
vec4 run(vec2 uv) { vec4 c = A(uv); vec2 q = (uv - vec2(x, y)) / vec2(w, h) * 2.; float d = mix(max(abs(q.x), abs(q.y)), length(q), round_), k = 1. - smoothstep(1. - soft * .6, 1. + soft * .05 + .004, d); if (k <= 0.) return c; vec3 o = vec3(0); int m = int(floor(kind + .5));
  if (m == 0) { float s = max(3., size * w * res.x * .5); vec2 g = (floor(uv * res / s) + .5) * s / res; for (int i = 0; i < 9; i++) o += A(clamp(g + (vec2(i % 3, i / 3) - 1.) * s * .33 / res, 0., 1.)).rgb / 9.; }
  else if (m == 1) { float W = 0.; for (int i = 0; i < 80; i++) { float r = (float(i) + .5) / 80., a = float(i) * 2.39996, f = exp(-r * 1.6); o += A(clamp(uv + vec2(cos(a), sin(a) * asp) * sqrt(r) * size * w * .75, 0., 1.)).rgb * f; W += f; } o /= W; }
  else if (m == 2) { float f = floor(t * 25.), n = floor(h1(vec2(f, 3.)) * 24.); vec2 cell = vec2(mod(n, 6.), floor(n / 6.)), s = clamp(fract(q * .5 * vec2(1., h / w / asp * .5625) + .5 + vec2(h1(vec2(f, 5.)), h1(vec2(f, 7.)))), .01, .99); o = B((cell + s) / vec2(6., 4.)).rgb; k = min(1., k * 1.15); }
  else if (m == 4) o = vec3(1);
  return vec4(mix(c.rgb, o, k), c.a); }

//@ intape | Sits in the footage | in | Live
//@p amount | Strength | 0 | 1 | 1
//@p soft | Softness | 0 | 1 | .5
//@p br | - | 0 | 1 | .05
//@p bg | - | 0 | 1 | .05
//@p bb | - | 0 | 1 | .05
//@p wr | - | 0 | 1 | .9
//@p wg | - | 0 | 1 | .9
//@p wb | - | 0 | 1 | .9
//@p sat | - | 0 | 1 | 1
//@p cx | - | 0 | 1 | .5
//@p cy | - | 0 | 1 | .2
// A = the shot so far, B = the drawing on its own. The drawing gets this shot's black and white, composite video's sideways smear and hard edges,
// noise copied from a calm patch of the same picture (cx, cy), and a real burst of static passes in FRONT of it. live.js / elements.py measure the rest.
vec2 cc(vec3 c) { return vec2(c.r - lum(c), c.b - lum(c)); }
vec4 run(vec2 uv) { vec2 px = vec2(1. / asp, 1.) / 480. * max(soft * 2., .12); vec3 lo = vec3(br, bg, bb), hi = vec3(wr, wg, wb), a0 = A(uv).rgb; float al = 0., Yn = 0., Yw = 0., n1 = 0., n2 = 0., n3 = 0.; vec2 C = vec2(0);
  for (int i = -8; i <= 8; i++) { float x = float(i); vec2 u = uv + vec2(x * px.x, 0.); vec4 b = B(u); vec3 c = mix(A(u).rgb, lo + b.rgb * (hi - lo), b.a); float g1 = exp(-x * x * 1.3), g2 = exp(-x * x * .125), g3 = exp(-(x + 1.) * (x + 1.) * .049), y = lum(c); Yn += y * g1; n1 += g1; Yw += y * g2; al += b.a * g2; n2 += g2; C += cc(c) * g3; n3 += g3; }
  al /= n2; if (al < .004) return vec4(a0, 1.); Yn /= n1; Yw /= n2; C = C / n3 * sat; float Y = Yn + .75 * (Yn - Yw); vec3 o = vec3(Y + C.x, 0., Y + C.y); o.g = (Y - .2126 * o.r - .0722 * o.b) / .7152;
  vec2 ps = vec2(.07 / asp, .07) * .8, q = vec2(cx, cy) + (abs(fract(uv / ps / 2.) * 2. - 1.) - .5) * ps, e = vec2(1. / asp, 1.) / 480.; o += (A(q).rgb - .25 * (A(q + vec2(2. * e.x, 0.)).rgb + A(q - vec2(2. * e.x, 0.)).rgb + A(q + vec2(0., 2. * e.y)).rgb + A(q - vec2(0., 2. * e.y)).rgb)) * 1.1;
  float row = 0.; for (int i = 0; i < 24; i++) { vec2 u = vec2((float(i) + .5) / 24., uv.y); row += min(length(cc(A(u).rgb) - cc(A(u + vec2(3. * e.x, 0.)).rgb)), .25); } row /= 24.;
  float here = 0.; for (int i = -2; i <= 2; i++) here += length(cc(A(uv + vec2(float(i) * 2. * e.x, 0.)).rgb) - cc(A(uv + vec2(float(i) * 2. * e.x + 3. * e.x, 0.)).rgb)) / 5.;
  float hot = smoothstep(.045, .085, row) * clamp(here / .07, 0., 1.), m = clamp(al * 1.5, 0., 1.); vec4 b0 = B(uv); vec3 plain = mix(a0, b0.rgb, b0.a); return vec4(mix(plain, mix(mix(a0, o, m), a0, hot), amount), 1.); }

//@ inkon | His ink in this light | in | Live
//@p bk0 | - | 0 | 1 | 0.05
//@p bk1 | - | 0 | 1 | 0.05
//@p bk2 | - | 0 | 1 | 0.05
//@p wh0 | - | 0 | 1 | 0.9
//@p wh1 | - | 0 | 1 | 0.9
//@p wh2 | - | 0 | 1 | 0.9
//@p da | - | 0 | 1 | 0
//@p db | - | 0 | 1 | 0
//@p sc | - | 0 | 1 | 1
//@p kk | - | 0 | 1 | 1
//@p sat | - | 0 | 1 | 1
//@p md | - | 0 | 1 | 50
//@p fx | - | 0 | 1 | 0
//@p fy | - | 0 | 1 | 0
//@p ux | - | 0 | 1 | 0
//@p uy | - | 0 | 1 | -1
//@p hh | - | 0 | 1 | 100
//@p mx | - | 0 | 1 | 0
//@p my | - | 0 | 1 | 0
// STANDS IN THE SHOT (stand.js, and stand() in clip-fetch elements.py). A = a box of the shot, B = the drawing alone, same box. His black and white become this
// place's black and white (l, h), strong colours stay as strong as the strongest things in this flight (sc) and go deep together (kk, md), darker near the feet,
// smeared along the way the picture moves (mx, my), grey when the signal drops the colour (sat). Approved on the castle flight, 29 Dec 2026: "2 is good".
vec3 toLab(vec3 c) { c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); vec3 q = vec3(dot(c, vec3(.412453, .357580, .180423)) / .950456, dot(c, vec3(.212671, .715160, .072169)), dot(c, vec3(.019334, .119193, .950227)) / 1.088754); q = mix(7.787 * q + 16. / 116., pow(max(q, 1e-6), vec3(1. / 3.)), step(.008856, q)); return vec3(116. * q.y - 16., 500. * (q.x - q.y), 200. * (q.y - q.z)); }
vec3 toRgb(vec3 l) { float y = (l.x + 16.) / 116.; vec3 q = vec3(y + l.y / 500., y, y - l.z / 200.); q = mix((q - 16. / 116.) / 7.787, q * q * q, step(.206893, q)) * vec3(.950456, 1., 1.088754); vec3 c = max(vec3(dot(q, vec3(3.240479, -1.53715, -.498535)), dot(q, vec3(-.969256, 1.875991, .041556)), dot(q, vec3(.055648, -.204043, 1.057311))), 0.); return clamp(mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c)), 0., 1.); }
vec4 run(vec2 uv) { vec4 b = vec4(0.); for (int i = -4; i <= 4; i++) { vec4 q = B(uv + vec2(mx, my) * float(i) / 8.); b += vec4(q.rgb * q.a, q.a) / 9.; } vec3 a0 = A(uv).rgb; if (b.a < .004) return vec4(a0, 1.);
  vec3 lo = vec3(bk0, bk1, bk2), c = lo + b.rgb / b.a * (vec3(wh0, wh1, wh2) - lo), l = toLab(c); l.yz = (l.yz * sc + vec2(da, db)) * sat; float w = clamp((length(l.yz) - 10.) / 20., 0., 1.); l.x = l.x * (1. - w * (1. - kk)) + min(l.x - md, 0.) * w * .55;
  c = toRgb(l) * (1. - .3 * exp(-clamp(dot(uv * res - vec2(fx, fy), vec2(ux, uy)) / hh, 0., 1.) / .16)); return vec4(mix(a0, c, b.a), 1.); }

//@ inksharp | Keep his ink spots | in | Live
//@p amt | - | 0 | 1 | .8
vec4 run(vec2 uv) { vec3 s = vec3(0.); float n = 0.; for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) { vec2 d = vec2(float(i), float(j)) * 2.; float g = exp(-dot(d, d) / 13.52); s += A(uv + d / res).rgb * g; n += g; } vec3 c = A(uv).rgb; return vec4(clamp(c + (c - s / n) * amt, 0., 1.), 1.); }

//@ inkout | His grain, edge and shadow | in | Live
//@p n0 | - | 0 | 1 | 0.014
//@p n1 | - | 0 | 1 | 0.013
//@p n2 | - | 0 | 1 | 0.012
//@p n3 | - | 0 | 1 | 0.014
//@p n4 | - | 0 | 1 | 0.012
//@p n5 | - | 0 | 1 | 0.004
//@p nc | - | 0 | 1 | 0.17
//@p g | - | 0 | 1 | 1
//@p sh | - | 0 | 1 | 0.5
//@p ox | - | 0 | 1 | 0
//@p oy | - | 0 | 1 | 0
//@p hl | - | 0 | 1 | 0
//@p dot0 | - | 0 | 1 | 1.6875
//@p sd | - | 0 | 1 | 0
//@p fx | - | 0 | 1 | 0
//@p fy | - | 0 | 1 | 0
//@p ux | - | 0 | 1 | 0
//@p uy | - | 0 | 1 | -1
//@p hh | - | 0 | 1 | 100
//@p mx | - | 0 | 1 | 0
//@p my | - | 0 | 1 | 0
// A = him through the C03, B = the drawing alone. Grain: this flight's own noise, as strong as it is at that brightness, new every picture, on the camera's 640 x 480 dots.
uvec3 pcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 dice(vec2 c, float s) { return (vec3(pcg(uvec3(ivec3(c + 512., sd * 2. + s))) >> 8u) / 16777216. - .5) * 3.4641; }
vec3 noise3(vec2 u) { vec2 c = floor(u); float y = 0., ny = 0., nk = 0.; vec2 k = vec2(0.); for (int j = -3; j <= 3; j++) for (int i = -2; i <= 2; i++) { vec2 e = c + vec2(float(i), float(j)), d = e + .5 - u; float x = abs(d.x), w = (exp(-x * x / .8) - .13 * exp(-(x - 2.) * (x - 2.) / .5)) * exp(-d.y * d.y / 3.4); y += dice(e, 0.).x * w; ny += w * w; }
  vec2 v = u / 2., f = floor(v); for (int j = -2; j <= 2; j++) for (int i = -3; i <= 3; i++) { vec2 e = f + vec2(float(i), float(j)), d = e + .5 - v; float w = exp(-d.x * d.x / 2.4 - d.y * d.y / 1.4); k += dice(e, 1.).yz * w; nk += w * w; } return vec3(y / sqrt(ny), k / sqrt(nk)); }
float lev(float v) { float x = clamp((v * 255. - 20.) / 40., 0., 5.); return x < 1. ? mix(n0, n1, x) : x < 2. ? mix(n1, n2, x - 1.) : x < 3. ? mix(n2, n3, x - 2.) : x < 4. ? mix(n3, n4, x - 3.) : mix(n4, n5, x - 4.); }
vec4 run(vec2 uv) { float a = 0.; for (int i = -4; i <= 4; i++) { vec2 m = uv + vec2(mx, my) * float(i) / 8.; a += (B(m).a * 2. + B(m + vec2(1., 1.) / res).a + B(m + vec2(-1., 1.) / res).a + B(m + vec2(1., -1.) / res).a + B(m + vec2(-1., -1.) / res).a) / 54.; }
  vec2 P = uv * res - vec2(fx, fy), up = vec2(ux, uy), rt = vec2(-uy, ux); float lx = dot(P, rt), ly = dot(P, up), d = 0., nd = 0.; if (abs(ly) < hh * .13) for (int i = -4; i <= 4; i++) for (int j = 0; j < 3; j++) { float o = float(i) * .03, w = exp(-o * o / .005); d += w * B((vec2(fx, fy) + rt * (lx + o * hh) + up * hh * (.03 + .05 * float(j))) / res).a; nd += w; }
  d = nd > 0. ? clamp(sh * 1.25 * d / nd * exp(-ly * ly / (hh * hh * .0026)), 0., .9) : 0.; if (hl > 0.) { float w = 0., q = 0.; for (int i = -7; i <= 7; i++) { float g = exp(-float(i * i) / 18.); w += g * B(uv + vec2(float(i), 0.) / res).a; q += g; } a = max(a, clamp(w / q * 2.4, 0., 1.) * hl); }   // his edge is the camera's: smeared sideways, colour bleeding out, never cut with scissors
  float t0 = a + d * (1. - a); if (t0 < .003) return vec4(0.);
  vec3 c = A(uv).rgb, n = noise3((uv * res + vec2(ox, oy)) / dot0) * lev(dot(c, vec3(.299, .587, .114))) * g; n.yz *= nc; c += vec3(n.x + 1.403 * n.y, n.x - .714 * n.y - .344 * n.z, n.x + 1.773 * n.z); return vec4(clamp(c, 0., 1.) * a / t0, t0); }

//@ inkcard | He really stands there | in | Live
//@p px | - | 0 | 1 | 0
//@p py | - | 0 | 1 | 0
//@p pz | - | 0 | 1 | 0
//@p rx | - | 0 | 1 | 0
//@p ry | - | 0 | 1 | 0
//@p rz | - | 0 | 1 | 0
//@p qx | - | 0 | 1 | 0
//@p qy | - | 0 | 1 | 0
//@p qz | - | 0 | 1 | 0
//@p fo | - | 0 | 1 | 279
//@p x0 | - | 0 | 1 | 320
//@p y0 | - | 0 | 1 | 240
//@p kb | - | 0 | 1 | 0.17
//@p ex | - | 0 | 1 | 0
//@p ey | - | 0 | 1 | 0
//@p na | - | 0 | 1 | 1
//@p nx | - | 0 | 1 | 0
//@p ny | - | 0 | 1 | 0
//@p op | - | 0 | 1 | 1
// A = the drawing. A flat card standing in the real world, seen through the real lens: for every dot, the line of sight is followed until it hits the card.
// p = where his feet are, r = across him, q = up him (all as the camera sees them, stand3d.js card3). Nothing here breaks when you fly right past him. Same sums in clip-fetch elements.py card().
vec4 run(vec2 uv) { vec2 n = (uv * res * na + vec2(nx, ny) - vec2(ex, ey) - vec2(x0, y0)) / fo; float d = length(n), th = d; for (int i = 0; i < 8; i++) th -= (th * (1. + kb * th * th) - d) / (1. + 3. * kb * th * th); vec3 e = d > 1e-6 ? vec3(n / d * sin(th), cos(th)) : vec3(0., 0., 1.);
  vec3 X = vec3(px, py, pz), R = vec3(rx, ry, rz), Q = vec3(qx, qy, qz), N = cross(R, Q); float z = dot(e, N); if (abs(z) < 1e-9) return vec4(0.); float t = dot(X, N) / z; if (t <= 0.) return vec4(0.); vec3 P = e * t - X; vec2 c = vec2(dot(P, R) / dot(R, R) + .5, 1. - dot(P, Q) / dot(Q, Q));
  if (c.x < 0. || c.y < 0. || c.x > 1. || c.y > 1.) return vec4(0.); vec4 o = A(c); return vec4(o.rgb, o.a * op); }
