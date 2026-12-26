// valves.js: the open back of an old tube amplifier. Nine valves, one per octave (from the tall power tube of the bass at the left to the smallest at the right), and in each valve twelve heater wires,
// one per half tone, C at the left, B at the right. So a note is always the same wire, and the same note of all octaves stands at the same place in its valve. A struck note makes its wire flare
// white-yellow; it holds in amber and cools to a dull red, the long wires of the bass slower than the short ones: tungsten.
// How: the amplifier is painted ONCE, in small tiles (paint), into three pictures: A how it looks in the dark (and which part it is), B how each point answers the wires of its own valve (where on the row
// of wires it looks, how much sharp and soft light it shows, blue haze), C which way it faces, how dull, how glossy. Then every picture only adds light (lit): the own wires from a small table, the
// other valves as nine glowing lines. So the light really falls on plates, glass, steel and neighbours, and stays cheap.
Visual.add({ id: "valves", name: "Glowing valves", make(canvas, kit) {
  "use strict";
  const G = Visual.gl(canvas); if (!G) throw new Error("no WebGL 2 here");
  const { g } = G, light = G.glow(), TUBES = 9, WIRES = 108, LOW = 24, COLS = 72, TILE = 176, E = "0.17";      // E: we look a little from above, a lying circle is this flat

  // ---- the amplifier, painted once -------------------------------------------------------------------------------------------------
  const paint = G.program("void main() { gl_Position = vec4(vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2. - 1., 0., 1.); }", `out vec4 o; uniform int part; uniform float sub;
    uniform vec2 res, deck; uniform vec4 T[9]; uniform vec2 Y[9]; uniform vec3 bg, ink, ca, cb, cc, cd; const float E = ${E}; vec3 col, steel; vec4 B, C; float id, px;
    float h1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    float ns(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
    // hammered steel: every dimple is a shallow bowl, its slope is the way to its middle
    vec2 hammer(vec2 p) { vec2 i = floor(p), best = vec2(0.); float m = 9.; for (int k = 0; k < 9; k++) { vec2 c = i + vec2(k % 3 - 1, k / 3 - 1), d = p - c - .5 - (vec2(h1(c), h1(c + 9.)) - .5) * .8; float l = dot(d, d); if (l < m) { m = l; best = d; } } return best; }
    // what a smooth thing mirrors of the dark room: a tall window at the left, a crack of warm light at the right, a little sky
    vec3 room(vec3 n) { vec3 r = vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.); float a = atan(r.x, r.z), w = smoothstep(.2, .12, abs(a + 1.1)) * smoothstep(-.4, -.3, r.y) * smoothstep(.7, .6, r.y) * (1. - .8 * smoothstep(.035, .02, abs(r.y - .2))), d = smoothstep(.1, .03, abs(a - 1.4)) * smoothstep(-.6, -.2, r.y) * smoothstep(.8, .5, r.y);
      return mix(cb, ink, .5) * w * .2 + mix(ca, ink, .4) * d * .07 + mix(bg, cb, .08) * smoothstep(-.3, 1., r.y) * .5; }
    float amb(vec3 n) { return .35 + .9 * max(0., dot(n, vec3(-.62, .45, .64))); }
    vec3 N3(float x, float y) { vec2 a = clamp(vec2(x, y), -.98, .98); return vec3(a, sqrt(max(.02, 1. - dot(a, a)))); }
    float cut(float d) { return smoothstep(px, -px, d); }
    // one layer over the last: how much, its look in the dark, its answer to the own wires, how it faces, dull, gloss
    void lay(float k, vec3 c, vec4 b, vec2 n, float dull, float gloss) { if (k <= 0.) return; if (k * (b.y + b.z) > (1. - k) * (B.y + B.z)) B.x = b.x; col = mix(col, c, k); B.yzw = mix(B.yzw, b.yzw, k); C = mix(C, vec4(n, dull, gloss), k); }
    float box(vec2 p, vec2 h, float r) { vec2 d = abs(p) - h + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }

    // a transformer: a stack of thin sheets, a pressed cover, four bolts
    void iron(vec2 q, vec2 h, float s) { float d = box(q, h, .006 * s); if (d > px) return; vec4 o = vec4(0.); float line = .5 + .5 * sin(q.x * 620. / s * min(1., res.y / 700.)); vec3 n = N3(0., .25); lay(cut(d), steel * .8 * amb(n) * (.7 + .3 * line), o, n.xy, .2 + .15 * line, .05);
      h -= vec2(.022, .03) * s; float b = box(q, h, .045 * s); vec2 e = vec2(box(q + vec2(.002, 0.), h, .045 * s), box(q + vec2(0., .002), h, .045 * s)) - b; e *= 420. * smoothstep(-.035 * s, 0., b); n = N3(e.x + (ns(q * 210.) - .5) * .07, e.y); lay(cut(b), steel * .55 * amb(n) + room(n) * .3, o, n.xy, .32, .35);
      q = (abs(q) - h - vec2(.008, .016) * s) / (.0085 * s); d = length(q); n = N3(q.x * .7, q.y * .7); lay(smoothstep(1.1, .9, d), steel * 1.2 * amb(n), o, n.xy, .3, .6); }
    // behind the valves: the wall, a tag board with resistors, laced wires, two transformers
    void behind(vec2 q) { float A = res.x / res.y, fl = deck.x / res.y, up = .36 * (1. - min(1., A / 1.9)), y = q.y - fl - .335 - up * .6, s = min(1., A / 1.75); vec4 o = vec4(0.); vec3 n; id = 9.; B = o; C = vec4(0., 0., .16, 0.); col = bg * (.9 + .9 * smoothstep(1., .2, q.y));
      if (abs(y) < .08) { lay(cut(abs(y) - .075), mix(bg, ca, .07) * .5 * (.9 + .2 * ns(q * vec2(20., 300.))), o, vec2(0.), .2, .03); float u = q.x / .062, i = floor(u), x = (u - i - .5) * .062, r = .0095 - .0015 * smoothstep(.02, 0., abs(y));
        if (h1(vec2(i, 3.)) > .16) { lay(max(cut(abs(x) - .0014) * step(abs(y), .06), smoothstep(1.2, .8, length(vec2(x, abs(y) - .06)) / .005)), steel * .55, o, vec2(0.), .3, .3);
          if (abs(y) < .032 && abs(x) < r) { float v = (y + .032) / .0091, k = floor(v), c = h1(vec2(i, k)); n = N3(x / r, 0.); vec3 w = mix(mix(cc, ca, .45), bg, .55); if (abs(v - k - .5) < .22 && k > .5 && k < 6.) w = mix(c < .25 ? ca : c < .5 ? cd : c < .75 ? cb : c < .9 ? cc : bg, bg, .25); lay(1., w * .13 * amb(n), o, n.xy, .5, .1); } } }
      float v = (q.y - fl - .479 - up) / .0125, k = floor(v), w = (v - k - .5) * 2.15; if (k >= 0. && k < 5. && abs(w) < 1.) { n = N3(0., w * .95); lay(1., mix(mix(k < 1. ? cd : k < 2. ? cb : k < 3. ? cc : k < 4. ? ca : ink, bg, .45), cc * .6, step(fract(q.x / .19 + .2), .03)) * .075 * amb(n), o, n.xy, .35, .08); }
      iron(q - vec2(A * .81, fl + .255 * s), vec2(.16, .235) * s, s); iron(q - vec2(A * .93, fl + .19 * s), vec2(.105, .17) * s, s * .8); }
    // the chassis: hammered steel that mirrors the valves, its bright front edge, screws, the lamp of the power supply
    void chassis(vec2 q, int t) { vec3 n; float d = deck.y / res.y - q.y, m = deck.y / res.y * .45; if (q.y > deck.x / res.y) return;
      if (d > 0.) { vec2 k = hammer(q * 95.) * .25; float e = smoothstep(.007, .002, d); n = N3(k.x, k.y + .75 * e); id = 20.; B = vec4(0.); C = vec4(n.xy, .04 + .5 * e, e); col = steel * (.5 + e) * amb(n) + room(n) * .1; vec2 o = vec2((fract(q.x / .33) - .5) * .33, m - d) / .0075, l = vec2(q.x - res.x / res.y + .1, m - d) / .0125; float r = length(l), a = length(o);
        if (r < 4.) { float f = .7 + .3 * cos(atan(l.y, l.x) * 8. + step(.5, r) * 3.14), in1 = smoothstep(1.05, .95, r); n = N3(l.x * .6, l.y * .6); id = 30.; col = mix(mix(col, steel * 1.3 * amb(n), smoothstep(.25, .1, abs(r - 1.2))), cd * .07 * f + room(n) * .8, in1); B.y = in1 * f * (1.1 - r * .5) + .1 * pow(max(0., 1. - r / 4.), 2.); }
        else if (a < 1.3) { n = N3(o.x * .4, o.y * .4); lay(smoothstep(1.1, .9, a), steel * 1.1 * amb(n) * (1. - .7 * smoothstep(.25, .12, abs(o.x + o.y * .4))), vec4(0.), n.xy, .04, 0.); } return; }
      vec2 k = hammer(q * vec2(1., 1. / (E * 2.2)) * 62.); vec4 w = T[t]; float x = (q.x * res.y - w.x) / w.z + k.x * .3, y = (w.y - q.y * res.y) / w.z, near = smoothstep(1.5, .3, abs(x)), sh = smoothstep(.1, .9, length(vec2(x * .85, y / E * .8))); n = normalize(vec3(k.x * .5, 1., .42 + k.y * .4));
      id = 10. + float(t); col = (steel * .5 * amb(n) + room(n) * .35) * (.35 + .65 * sh); B = vec4(x / 1.5 + .5, near * .3 * exp(-abs(y + .1) * 1.1) * (.75 + k.y), near * .1 * exp(-abs(y) * .9), 0.); C = vec4(n.xy, .22 * sh, .5 * sh); }

    // the outline of the glass at height y (in radii): kind 0 a power tube with shoulders, 1 a straight one, 2 a miniature with its pip
    float rad(float y, float h, int k) { float r = .92, d = .8; if (k == 0) { r = mix(mix(.62, 1., smoothstep(.75, 1.7, y)), .72, smoothstep(h - 1.85, h - 1.2, y)); d = .62; } else if (k == 1) { r = mix(.76, .96, smoothstep(.65, 1.05, y)); d = .85; }
      float u = max(0., (y - h + d) / d); r *= sqrt(max(0., 1. - u * u)); return k == 2 ? max(r, .13 * sqrt(max(0., 1. - pow((y - h) / .24, 2.)))) : r; }
    void valve(int j, vec2 q) { vec4 t = T[j]; int k = j / 3; float h = t.w, fj = float(j); px = 1. / t.z; vec2 p = (q * res.y - t.xy) / t.z; if (abs(p.x) > 1.3 || p.y < -.4 || p.y > h + .3) return;
      float x = p.x, y = p.y, ax = abs(x), ya = Y[j].x, yb = Y[j].y, y0 = k == 0 ? .8 : k == 1 ? .72 : .14, rb = k == 0 ? .66 : k == 1 ? .8 : .86, s = x / 1.5 + .5, r = length(vec2(x, y / E)) - rb * 1.32; vec3 metal = steel * 1.6, n;
      if (r < .05) { float e = smoothstep(.07, .02, abs(r + .04)); n = N3(x * .6, .7); id = 10. + fj; lay(smoothstep(px * 4., -px, r), mix(bg * .25, k == 2 ? cc * .1 : metal * .8, e) * amb(n), vec4(s, .12 * e, .1 * e, 0.), n.xy, .3 * e, .5 * e); }      // the socket
      r = rad(y, h, k); float zb = sqrt(max(0., rb * rb - x * x)), a = r - ax, zone = smoothstep(ya - .5, ya + .25, y) * smoothstep(yb + .6, yb - .25, y);
      if (a > -px && y > y0 - E * zb && y < h + (k == 2 ? .23 : 0.)) { float in0 = smoothstep(0., px * 2., a - .035), rib = .8; id = fj; col *= .62; C.zw *= .25; B = vec4(s, 0., .05 * zone, 0.);
        if (y < ya) { float g = mix(.13, .3, smoothstep(y0, ya, y)), i = clamp(floor(x / g + .5), -2., 2.); lay(cut(abs(x - i * g) - .012) * in0, metal * .6, vec4(s, .1, .4 * smoothstep(ya - 1., ya, y), 0.), vec2(0.), .2, .3); }      // the lead wires from the foot
        // the anode: a folded grey sheet behind the wires, three panels, a row of holes, a wing at each side
        float top = yb - .1, bot = ya + .1, m = cut(ax - rib) * cut(y - top) * cut(bot - y); if (m > 0.) { float u = x / rib * 1.5, c = abs(fract(u) - .5) * 2., wing = smoothstep(rib - .1, rib - .06, ax), hole = smoothstep(.055 + px, .055 - px, length(vec2(x, mod(y - bot, .36) - .18)));
          float dull = (.85 + .3 * ns(p * vec2(3., 14.) + fj)) * (1. - .75 * hole), f = (.45 + .55 * smoothstep(0., .5, y - bot) * smoothstep(0., .5, top - y)) * dull; n = N3(sign(fract(u) - .5) * -.55 * smoothstep(.75, 1., c) - sign(x) * wing * .5, .1 * sin(y * 9.));
          lay(m * in0, mix(bg, ink, .16) * .34 * amb(n) * dull, vec4(s - n.x * .05, .3 * f * (1. - .35 * smoothstep(.88, 1., c)), .13 * f * (1. + .9 * wing), 0.), n.xy, .34 * dull, 0.); }
        lay(cut(abs(ax - rib - .035) - .02) * in0 * step(ya - .2, y) * step(y, yb + .25), metal * .8, vec4(s, .5, .4, 0.), vec2(0.), .3, .5);      // two posts, and around them the wire of the front grid, where it is wide enough to be seen
        float gl = smoothstep(px * 1.6, px * .4, abs(fract(y / .115) - .5) * .115) * smoothstep(4., 9., .115 / px) * m; col += metal * gl * .3; B.yz += vec2(.16, .05) * gl;
        // the micas: thin toothed discs that hold everything against the glass; light runs in them to the edge
        for (int i = 0; i < 2; i++) { float ym = i == 0 ? ya : yb, dy = (y - ym) / E, l = length(vec2(x, dy)), w = rad(ym, h, k) - .05 - .035 * step(0., sin(atan(dy, x) * 16.)), e = smoothstep(px * 3., -px, l - w), rim = e * smoothstep(w - .16, w, l) * (dy < 0. ? 1. : .5); lay(e * (.42 + .4 * rim), mix(bg, cc, .3) * (.2 + .35 * rim), vec4(s, .28 + .2 * rim, .3 + .5 * rim, 0.), vec2(0., .8), .12, .2); }
        // the getter: its ring on a post, and the silver it left inside the dome
        float yr = yb + (k == 0 ? .75 : .42), ring = abs(length(vec2(x, (y - yr) / E)) - .3); lay(max(smoothstep(.07, .03, ring) * .9, cut(abs(x - .3) - .015) * step(yb, y) * step(y, yr)) * in0, metal * .9, vec4(.5 + x, .3, .5, 0.), vec2(0., .5), .3, .4);
        float dr = (rad(y + .02, h, k) - rad(y - .02, h, k)) / .04, f; n = normalize(vec3(x, -r * dr, sqrt(max(0., r * r - x * x)) + .02)); f = pow(1. - n.z, 2.2);
        float ln = y - h + (k == 0 ? .75 : k == 1 ? .85 : .6) - .16 * (ns(vec2(x * 3. + fj * 5., fj)) - .5) + .12 * n.z * r, sil = smoothstep(-.12, .1, ln), sky = smoothstep(-.1, .95, n.y * .8 - n.x * .45);
        lay(sil * .95 * smoothstep(0., px * 2., a), mix(bg * .5, mix(cb, ink, .7) * .16, sky * sky) + room(n) * 1.3 + ca * .035 * smoothstep(.5, 0., abs(sil - .5)), vec4(.5 + .5 * x / max(r, .1), .5 * exp(-ln * 2.4), .45 * exp(-ln * 1.6), 0.), n.xy, 0., .8);
        // the glass: what it mirrors, the double line of its wall, the wires once more in its bent edge; the haze that electrons draw on it from inside
        float wall = smoothstep(px * 1.6, 0., abs(a - px)) + .5 * smoothstep(px * 1.4, 0., abs(a - .06)) * step(.03, a - px), edge = a / max(r, .1), cloud = ns(p * vec2(2.2, 1.7) + fj * 3.) * .6 + ns(p * vec2(5., 3.3) + fj) * .4;
        col += room(n) * (1. - .5 * sil) * (.7 + f) + mix(cb, ink, .5) * wall * .035; if (edge < .13 && sil < .5) B.x = .5 + sign(x) * (.55 - edge * 2.2); B.y += (.22 * wall + .3 * f * smoothstep(.13, 0., edge)) * zone; B.z += .16 * f * zone; C.xy = mix(C.xy, n.xy, clamp(.25 + f + sil + step(C.z, .1), 0., 1.)); C.w = max(C.w, .14 + .4 * f);
        if (k == 0) B.w = (.12 + .95 * smoothstep(.35, .02, edge) * smoothstep(0., .05, a) + .3 * smoothstep(ya + .5, ya, y) + .3 * smoothstep(yb - .4, yb + .1, y)) * smoothstep(.25, .75, cloud) * smoothstep(ya - .5, ya + .1, y) * smoothstep(yb + .75, yb + .1, y) * (1. - sil); }
      // the foot: black bakelite with a metal collar; a miniature stands in a cream coloured ceramic ring
      float v = y + E * zb, foot = k == 2 ? .16 : y0; if (ax < rb && v > 0. && v < foot) { float e = smoothstep(.05, 0., abs(v - foot + .03)), c = k == 2 ? 0. : smoothstep(0., .02, v - (k == 1 ? .3 : y0 - .13)); n = N3(x / rb, 0.); id = 10. + fj;
        lay(smoothstep(0., px, rb - ax), (k == 2 ? cc * .075 : mix(bg * .16, metal * .6, c)) * amb(n) * (1. + e) + room(n) * mix(.35, .8, c), vec4(s, .05 * e, .16 * e, 0.), n.xy, k == 2 ? .4 : .05 + .15 * c, mix(.25, .7, c)); } }

    void main() { steel = mix(bg, ink, .14) * .5; vec2 q = (gl_FragCoord.xy + sub * vec2(.5, .26)) / res.y, best = vec2(1e9); ivec2 t = ivec2(0, 1); for (int j = 0; j < 9; j++) { float a = abs(q.x * res.y - T[j].x) / T[j].z; if (j % 2 == 0) { if (a < best.x) { best.x = a; t.x = j; } } else if (a < best.y) { best.y = a; t.y = j; } }      // the nearest valve of the front row, of the back row
      px = 1. / res.y; behind(q); chassis(q, best.x < best.y ? t.x : t.y); for (int r = 1; r >= 0; r--) valve(t[r], q); o = part == 0 ? vec4(max(col, 0.) * .5, id) : part == 1 ? vec4(B.x * (B.y + B.z + 1e-4), B.yzw * .5) : C * .5; }`);
  // (every point is painted twice, half a point apart, and added up: smooth edges. One picture at a time and one point at a time, for Windows translates a short program much faster; and into three pictures at
  // once it would translate it a second time, at the first stroke, with the page standing still)

  // ---- the light of this moment, on everything ---------------------------------------------------------------------------------------
  const lit = G.program(G.FULL, `out vec4 o; uniform sampler2D A, B, C, P; uniform vec2 res, deck, Y[9], Q[9]; uniform vec4 T[9]; uniform vec3 L[9], blue, red; uniform float dim, lamp;
    void main() { ivec2 i = ivec2(gl_FragCoord.xy); vec2 q = gl_FragCoord.xy; vec4 a = texelFetch(A, i, 0), b = texelFetch(B, i, 0), c = texelFetch(C, i, 0); b.x /= 2. * (b.y + b.z) + 2e-4; int id = int(a.w + .5), own = id < 9 ? id : id == 9 ? 99 : id < 19 ? id - 10 : 99; vec3 e = a.rgb;
      if (own < 9) { float t = (b.x + .25) / 1.5, v = float(own) * 2.; e += texture(P, vec2(t, (v + .5) / 18.)).rgb * b.y + texture(P, vec2(t, (v + 1.5) / 18.)).rgb * b.z + blue * Q[own].x * b.w; if (id < 9) e += red * Q[own].y * c.z; } else if (id == 30) e += red * lamp * b.y;
      vec3 n = vec3(c.xy, sqrt(max(0., 1. - dot(c.xy, c.xy)))), V = vec3(0., .2, .98), r = 2. * dot(n, V) * n - V, dull = vec3(0.), gloss = dull, p;
      if (id < 9) p = vec3(q.x, q.y - T[id].y, (deck.x - T[id].y) / ${E} + n.z * T[id].z); else if (id == 9) p = vec3(q.x, q.y - deck.x, -.12 * res.y); else p = vec3(q.x, 0., (deck.x - q.y) / ${E});
      for (int j = 0; j < 9; j++) if (j != id) { vec4 t = T[j]; vec2 y = Y[j] * t.z; vec3 d = vec3(t.x - p.x, clamp(p.y, y.x, y.y) - p.y, (deck.x - t.y) / ${E} - p.z); float dd = dot(d, d), k = t.z * (y.y - y.x) / (dd + .012 * res.y * res.y); dull += L[j] * k * max(0., dot(n, d) / sqrt(dd));
        d.y = clamp(p.y + r.y / (length(r.xz) + 1e-3) * length(d.xz), y.x, y.y) - p.y; gloss += L[j] * sqrt(k) * exp((dot(r, normalize(d)) - 1.) * 70.); }
      o = vec4((e + dull * c.z * mix(vec3(1.), a.rgb / (max(a.r, max(a.g, a.b)) + 1e-4), .6) * (id < 9 ? .7 : 2.4) + gloss * c.w * 1.3) * dim, 1.); }`);
  // a heater wire: a = x, y from, y to, half its thickness; b = its light, how clearly one sees the turns of its coil. Its ends stay cooler: there it is held
  const wire = G.program("layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec2 res; out vec2 q; flat out vec4 c; flat out vec2 m; void main() { m = vec2(max(a.w, .55), a.z - a.y); q = vec2((float(gl_VertexID & 1) * 2. - 1.) * (m.x * 5. + 1.), float(gl_VertexID >> 1) * m.y); c = b; gl_Position = vec4((a.xy + q) / res * 2. - 1., 0., 1.); }",
    "in vec2 q; flat in vec4 c; flat in vec2 m; out vec4 o; void main() { float v = q.y / m.y, d = abs(q.x) / m.x, turn = 1. - c.a * (.5 + .5 * sin(q.y * 2.99 / m.x + q.x / m.x * 1.2)); o = vec4(c.rgb * ((1. - smoothstep(.6, 1.35, d)) * turn * 1.5 + exp(-d * d * .35) * .35 + .05 / (1. + d * d * .5) * max(0., 1. - d / 5.)) * (.12 + .88 * smoothstep(0., .16, v) * smoothstep(1., .84, v)), 1.); }");

  // ---- what lives from picture to picture ----------------------------------------------------------------------------------------------
  const F = (n) => new Float32Array(n), heat = F(WIRES), want = F(WIRES), flare = F(WIRES), rgb = F(WIRES * 3), T = F(36), Y = F(18), L = F(27), Q = F(18), rows = F(COLS * TUBES * 8), data = F(WIRES * 8), many = G.many([4, 4]), RAMP = 96, ramp = F((RAMP + 1) * 3);
  const table = g.createTexture(); g.bindTexture(g.TEXTURE_2D, table); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
  const near = F(COLS), wide = F(COLS); for (let i = 0; i < COLS; i++) { const s = (i + 0.5) / 48; near[i] = 1 / (1 + (s / 0.026) ** 2); wide[i] = 0.55 * Math.exp(-((s / 0.26) ** 2)); }      // the light of one wire along the row: sharp (on the plate behind it), soft (through the whole valve)
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), ease = (dt, sec) => 1 - Math.exp(-dt / sec); let W = 2, H = 2, maps = [], tiles = [], shown = 0, C = {}, deck = [0, 0], lamp = 0, push = 0, gain = 1;

  function layout() { // where the valves stand: slots that get narrower to the right, every second one a little further back; in a high picture longer valves and more of the chassis
    const q = 0.955, m = 0.03 * W, slim = Math.min(1, W / H / 1.9), w0 = (W - 2 * m) / ((1 - q ** TUBES) / (1 - q)), tall = Math.min(0.74 * H, 3.65 * w0); deck = [H * (0.36 - 0.1 * slim), H * (0.1 - 0.02 * slim)]; let x = m;
    for (let j = 0; j < TUBES; j++) { const w = w0 * q ** j, R = w * (0.5 + 0.12 * (1 - slim)), h = (tall * [1, 0.965, 0.93, 0.76, 0.725, 0.69, 0.5, 0.47, 0.44][j]) / R; T.set([x + w / 2, deck[1] + (deck[0] - deck[1]) * (j & 1 ? 0.72 : 0.44), R, h], j * 4); Y.set(j < 3 ? [1.45, h - 1.85] : j < 6 ? [1.15, h - 1.45] : [0.6, h - 1.05], j * 2); x += w; }
  }
  function begin() { tiles = []; shown = 0; maps.forEach((m, i) => { g.bindFramebuffer(g.FRAMEBUFFER, m.f); g.clearBufferfv(g.COLOR, 0, [0, 0, 0, i ? 0 : 99]); }); if (C.bg) for (let y = 0; y < H; y += TILE) for (let x = 0; x < W; x += TILE) tiles.push([x, y]); }
  function paintSome() { // two small tiles per picture: no single call is heavy for the card
    g.viewport(0, 0, W, H); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.enable(g.SCISSOR_TEST); const u = paint.use(); place(u); for (const [n, c] of [["bg", "bg"], ["ink", "ink"], ["ca", "a"], ["cb", "b"], ["cc", "c"], ["cd", "d"]]) g.uniform3fv(u[n], C[c]);
    for (let i = 0; i < 2 && tiles.length; i++) { g.scissor(...tiles.pop(), TILE, TILE); for (let m = 0; m < 3; m++) { g.bindFramebuffer(g.FRAMEBUFFER, maps[m].f); g.uniform1i(u.part, m); g.blendEquationSeparate(g.FUNC_ADD, m ? g.FUNC_ADD : g.MIN); for (const sub of [-0.5, 0.5]) { g.uniform1f(u.sub, sub); g.drawArrays(g.TRIANGLES, 0, 3); } } } g.blendEquation(g.FUNC_ADD); g.disable(g.SCISSOR_TEST);
  }
  const place = (u) => { g.uniform2f(u.res, W, H); g.uniform2fv(u.deck, deck); g.uniform4fv(u.T, T); g.uniform2fv(u.Y, Y); g.bindVertexArray(G.empty); };

  function warm(N) { // the wires: hot at once when struck, then cooling; the bass holds its heat longer. Gives how much is still warm
    want.fill(0); if (N.jump && N.plays) { heat.fill(0); flare.fill(0); Q.fill(0); } let sum = 0, most = 0;
    for (const n of N.on) { const k = Math.max(0, Math.min(WIRES - 1, Math.round(n.p) - LOW)); want[k] = Math.max(want[k], n.glow); flare[k] = Math.max(flare[k], (0.35 + 0.65 * n.s) * Math.exp(-n.age / 0.13)); sum += n.glow; }
    gain += (Math.min(1, Math.sqrt(12 / Math.max(12, sum))) - gain) * (N.jump ? 1 : ease(N.dt, 0.2)); L.fill(0); rows.fill(0);
    for (let k = 0; k < WIRES; k++) {
      heat[k] = want[k] > heat[k] ? want[k] : want[k] + (heat[k] - want[k]) * Math.exp(-N.dt / (0.34 - 0.24 * (k / WIRES))); if (!want[k]) flare[k] *= Math.exp(-N.dt / 0.05); const h = heat[k], f = flare[k], j = (k / 12) | 0; most = Math.max(most, h);
      const temp = Math.min(1, 0.13 + 0.5 * Math.sqrt(h) + 0.42 * f * Math.sqrt(h)) * RAMP, i = Math.min(RAMP - 1, temp | 0), s = (1.3 * h ** 1.25 + 0.7 * f * h) * gain, at = 4 * (k % 12) + 14, a = j * COLS * 8, b = a + COLS * 4;
      for (let c = 0; c < 3; c++) { const w = ramp[i * 3 + c] + (ramp[i * 3 + 3 + c] - ramp[i * 3 + c]) * (temp - i), v = w * (s + 0.012); rgb[k * 3 + c] = w * (s + 0.12); L[j * 3 + c] += v * 0.22; for (let x = 0; x < COLS; x++) { const d = x >= at ? x - at : at - 1 - x; rows[a + x * 4 + c] += v * near[d]; rows[b + x * 4 + c] += v * wide[d]; } }      // its light in the table of its valve; + 0.12: at rest all wires are just visible, but light nothing
    }
    for (let j = 0; j < TUBES; j++) { // the blue haze of a power tube that works hard; the anode of a valve with many hot wires begins to glow by itself
      let all = 0, low = 0; for (let k = j * 12; k < j * 12 + 12; k++) { all += heat[k]; low = Math.max(low, heat[k]); } const z = j < 3 ? Math.max(0, low - 0.24) * 0.9 : 0, r = Math.min(0.6, Math.max(0, all - 1) * 0.3), i = j * 2; Q[i] += (z - Q[i]) * ease(N.dt, z > Q[i] ? 0.25 : 0.5); Q[i + 1] += (r - Q[i + 1]) * ease(N.dt, 0.5); most = Math.max(most, Q[i], Q[i + 1]); }
    g.bindTexture(g.TEXTURE_2D, table); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, COLS, TUBES * 2, 0, g.RGBA, g.FLOAT, rows); return most;
  }
  return {
    size(w, h) {
      W = w; H = h; light.size(w, h); for (const m of maps) m.free(); maps = [0, 1, 2].map(() => G.target(w, h)); layout(); begin();
    },
    colors(c) { // the colours of heat: dull red, orange, amber, cream, nearly white
      for (const k in c) C[k] = kit.rgb(c[k]).map((v) => v ** 1.5); const O = [0, 0, 0], stops = [[0, mix(O, C.d, 0.25)], [0.22, mix(O, C.d, 0.75)], [0.42, mix(C.d, C.a, 0.55)], [0.62, C.a], [0.82, mix(C.a, C.c, 0.7)], [1, mix(C.c, C.ink, 0.45)]];
      for (let i = 0; i <= RAMP; i++) { const x = i / RAMP; let s = 0; while (s < 4 && x > stops[s + 1][0]) s++; const [a, A] = stops[s], [b, B] = stops[s + 1]; ramp.set(mix(A, B, (x - a) / (b - a)), i * 3); } begin();
    },
    draw(N) {
      if (tiles.length) paintSome(); else shown = Math.min(1, shown + N.dt * 2.5);
      const most = warm(N); for (const h of N.hits) if (h.band === 0) push = Math.max(push, h.s); push *= Math.exp(-N.dt * 5); lamp += (push - lamp) * ease(N.dt, 0.07);      // the low drum: the lamp of the power supply breathes
      light.begin(); if (shown > 0) { g.disable(g.BLEND); const u = lit.use(); place(u); [maps[0].t, maps[1].t, maps[2].t, table].forEach((t, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(u["ABCP"[i]], i); }); g.uniform3fv(u.L, L); g.uniform2fv(u.Q, Q); g.uniform3fv(u.blue, C.b); g.uniform3fv(u.red, C.d); g.uniform1f(u.dim, shown); g.uniform1f(u.lamp, 0.12 + 0.55 * lamp); g.drawArrays(g.TRIANGLES, 0, 3); g.enable(g.BLEND); }
      for (let k = 0, o = 0; k < WIRES; k++, o += 8) { const j = (k / 12) | 0, R = T[j * 4 + 2], y = T[j * 4 + 1], w = R * 0.02 * (1 + 0.5 * flare[k]); data[o] = T[j * 4] + ((k % 12) - 5.5) * 0.125 * R; data[o + 1] = y + Y[j * 2] * R; data[o + 2] = y + Y[j * 2 + 1] * R; data[o + 3] = w; for (let c = 0; c < 3; c++) data[o + 4 + c] = rgb[k * 3 + c] * 1.05; data[o + 7] = 0.45 * Math.max(0, Math.min(1, w - 0.9)); }
      many.put(data, WIRES); g.uniform2f(wire.use().res, W, H); many.draw(4); light.end({ glow: 0.5, shade: 0 });
      return tiles.length > 0 || shown < 1 || most > 0.004 || lamp > 0.004;
    },
    stop() { G.free(); },
  };
} });
