// keys.js: a piano that is an organ. 88 real keys, A0 to C8, and behind them 88 pipes, each over its own key: tin over ivory, brass over ebony. A played key goes down when its note is heard and stays down as long as it
// sounds. A short note is a piano's: light runs from the key up its pipe and dies away as a string does. A held one is an organ's: the mouth of its pipe glows and warm light stands in it. Overtones have no key: their
// pipes hum along in a thin cool light (played()). How: pipes, wood and hall are painted ONCE, in small tiles (paint), each picture only gives them light (lit); the keyboard moves, so it is seen anew each time (board).
// Lengths are counted in white keys (23.5 mm): x along the keyboard, 0 to 52; y away from the viewer, 0 = the front edge of the keys; z up, 0 = a white key at rest.
Visual.add({ id: "keys", name: "Ivory and pipes", make(canvas, kit) {
  "use strict";
  const G = Visual.gl(canvas); if (!G) throw new Error("no WebGL 2 here");
  const { min, max, exp, round, floor } = Math, { g } = G, light = G.glow(), TILE = 176, DY = 70, DP = 8.2, COLS = 312;      // how far the eye is before the keys, the pipes behind them; the light along the keyboard: six points a key

  // white key j (0 = A0) is key number white(j); between two that are two half tones apart lies a black one, a little off the middle, as on a real piano
  const KEYS = `
#define S smoothstep
    int white(int j) { return ((j + 5) * 12 + 5) / 7 - 9; }
    bool black(int i) { return i > 0 && i < 52 && white(i) - white(i - 1) == 2; }
    float off(int i) { int s = (i + 4) % 7; return s == 0 ? -.1 : s == 1 ? .1 : s == 3 ? -.15 : s == 5 ? .15 : 0.; }
    float bell(float x, float w) { x /= w; return exp(-x * x); }
    vec3 look(vec2 f, vec2 res, vec4 cam) { return vec3((f.x - res.x * .5) / cam.x, 1., (f.y - cam.y) / cam.x); }`, NEAR = "vec3 near(float r, float x) { return textureLod(X, vec2(x / 52., (r + .5) / 3.), 0.).rgb; }";
  const whiteKey = (j) => (((j + 5) * 12 + 5) / 7 | 0) - 9, isBlack = (k) => (2642 >> k % 12) & 1;

  // ---- what never moves, painted once ----
  const paint = G.program("void main() { gl_Position = vec4(vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2. - 1., 0., 1.); }", `out vec4 o; uniform int part; uniform float sub;
    uniform vec2 res; uniform vec4 cam, org, geo; uniform vec3 bg, ca, cb, cc, cd; vec3 col, wood, warm; vec4 B; float id, px; ${KEYS}
    float h1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    float ns(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
    float cut(float d) { return S(px, -px, d); }
    // one layer over the last: how much, its look at rest, its answer to light (a pipe: where across, -1 to 1; where along, -1 toe, 0 mouth, 1 top; glow of body and mouth. Wood: near light, 0, dull, gloss), which pipe
    void lay(float k, vec3 c, vec4 b, float i) { if (k <= 0.) return; col = mix(col, c, k); B.zw = mix(B.zw, b.zw, k); if (k > .5) { B.xy = b.xy; id = i; } }
    // what polished things at p mirror, looking sideways by the angle a: the two candles, a far lamp, the moon
    vec3 mirror(float a, vec2 p) { vec3 c = warm * .26 * bell(a + .55, .4) + cc * .16 * bell(a - 2.1, .5) * S(5., 50., p.x);
      for (float s = -1.; s < 2.; s += 2.) { float dx = 26. + s * 29.6 - p.x; c += warm * 2.2 * bell(a - atan(dx, 5.), .2) / (1. + abs(dx) / 7.) * bell(p.y - 7., 8. + abs(dx) * .4); } return c; }
    float len(float k) { return org.z * exp2(-k / 12. * geo.w); }
    vec3 timber(vec2 p, float n) { return wood * (.75 + .5 * ns(p * vec2(.5, 9.) + ns(p * .7) * 3.)) * (.35 + .65 * n); }

    // a pipe: the foot, a cone; the mouth with its two lips; the body, open at the top
    void pipe(int k, float xc, float y0, vec2 q, vec3 tint, float dim) {
      float fk = float(k), r = .33 * exp2(-fk / 88.) + .02, y = q.y - y0, dx = q.x - xc, fo = geo.x, L = len(fk), e = .5, R = r * mix(.22, 1., clamp(y / (fo - .5 * r), 0., 1.)); if (abs(dx) > r + px || y < -.2 || y > fo + L + r) return;
      float u = clamp(dx / R, -1., 1.), c = sqrt(max(0., 1. - u * u)), hs = y + e * R * c, k1 = cut(abs(dx) - R) * step(0., y + e * R * c), top = fo + L, a = 2. * asin(u);
      if (hs < top) { vec3 m = tint * (.055 + .11 * c * c + mirror(a, vec2(xc, y)) * 1.25) * dim; float v = hs < fo ? hs / fo - 1. : (hs - fo) / L; vec4 b = vec4(u, v, 1., 0.);
        m *= .55 + .45 * S(-1., -.6, v); lay(k1, m, b, fk);
        float w = .74 * r, h = .62 * r, up = (hs - fo - h) / (3. * r), dn = (fo - hs) / (2.4 * r), ax = abs(dx);      // the lips, pressed flat
        if (up > 0. && up < 1.) { float s = ax - w * pow(1. - up, .55); lay(cut(s), tint * (.10 + .12 * up) * dim, vec4(0., v, .55, .55 * exp(-up * 3.)), fk); col += tint * .13 * dim * S(px * 1.5, 0., abs(s)) * k1; }
        if (dn > 0. && dn < 1.) { float s = ax - w * pow(1. - dn, .6); lay(cut(s), tint * (.22 - .14 * dn) * dim, vec4(0., v, .4, .8 * exp(-dn * 2.5)), fk); }
        if (up <= 0. && hs > fo) lay(cut(ax - w), bg * .15, vec4(0., v, 0., 1.), fk); }
      else { float l = length(vec2(dx / r, (y - top) / (e * r))); lay(S(1. + px / r, 1. - px / r, l), tint * .03 * dim, vec4(0., 1., .15, .4), fk); col += tint * .3 * dim * S(1.7 * px / r, 0., abs(l - 1.)) * step(l, 1. + px / r); } }

    void upper(vec2 q) { // the hall with a window in the moonlight; the case, bent like the side of a grand piano, for it follows the pipes
      float Hh = org.w; vec2 w = (q - vec2(41.5, Hh * .66)) / (Hh * .155); float in2 = abs(abs(w.x) - .5), sm = w.y < -.1 ? in2 - .42 : length(vec2(in2 + .42, w.y + .1)) - .84, ro = length(w - vec2(0., .95)) - .4, pane = S(.04, -.04, min(sm, ro)) * step(-2.6, w.y) * (.6 + .4 * S(.0, .06, min(abs(fract(w.x * 4.) - .5), abs(fract(w.y * 3.) - .5))));
      col = bg * (.5 + .5 * ns(q * .15)) + cc * (pane * (.12 + .15 * ns(w * 1.3 + 4.)) + .02 * exp(-max(min(sm, ro), 0.) * 1.6) + .035 * bell(q.x - 40. + (Hh * .7 - q.y) * 1.2, Hh * .11) * S(Hh * .95, Hh * .55, q.y)); id = 100.; B = vec4(0.);
      float K = clamp(q.x * 88. / 52., -3., 90.), R = geo.y + geo.x + len(K) + 1.3, sl = -len(K) * geo.w * .0977, dn = (q.y - R) / sqrt(1. + sl * sl), al = q.x - q.y;
      if (dn < 1. && abs(q.x - 26.) < 27.4) { lay(cut(dn), wood * (.12 + .08 * ns(q * vec2(7., .3))) * (.6 + .4 * step(.04, fract(q.x / 3.25))), vec4(.5, 0., .6 * exp(-max(0., q.y - geo.x) / (3. + Hh * .3)), 0.), 100.);
        if (dn > -px) { float ny = cos(dn * 9.4) * .7 + (dn - .5) * .9, br = S(.07 + px, .07 - px, abs(dn - .5)); vec3 c = timber(vec2(al * .3, dn * 2.), .5 + .5 * ny) * .9 + mix(wood * 2., cb, br) * (mirror(-.5 * ny + .4 * sl, q) * .5 + .05 * br); c += cc * .12 * S(.6, .95, dn) * bell(q.x - 41.5, 9.); lay(cut(-dn) * cut(dn - 1.), c, vec4(.2, 0., .5 * S(.6, 0., dn), .15 * br), 101.); } }
      if (q.y < geo.y + .35 && abs(q.x - 26.) < 26.8) { float t = S(geo.y - .1, geo.y + .02, q.y); lay(cut(q.y - geo.y - .35), timber(q.xy, .25) * (.5 + 1.1 * t), vec4(.4, 0., .35 + .5 * t, .1 * t), 101.); }
      int i = int(floor(q.x + .5)), j = int(floor(q.x)); vec3 tin = mix(ca, cc, .28); if (black(i)) pipe(white(i) - 1, float(i) + off(i) * .5, geo.y + .2, q, cb, .75);
      if (j >= 0 && j < 52) pipe(white(j), float(j) + .5, 0., q, tin, 1.);
      for (float s = -1.; s < 2.; s += 2.) { // the two posts with their brass balls, and the candles
        float x = q.x - 26. - s * 27.3, y = q.y, T = geo.y + geo.x + len(s < 0. ? -2. : 89.) + 2.1, cap = max(S(.9, .8, y), S(T - 1.1, T - 1., y)), hw = mix(.62, .82, cap), u = clamp(x / hw, -1., 1.), ax = abs(x);
        lay(cut(ax - hw) * cut(y - T), timber(q.yx, .55 - .3 * abs(u) + .12 * cap * sin(y * 14.)) + wood * 2.1 * mirror(1.6 * u + (1. - cap) * .8 * sin(u * 11.), q), vec4(.3, 0., .35 * S(.2, 1., -s * u), .1), 101.);
        vec2 b = vec2(x, y - T - .62) / .68; float l = dot(b, b); lay(S(1. + 3. * px, 1. - 2. * px, l), cb * (.05 + .1 * max(0., 1. - l) + mirror(2.4 * b.x, q) * bell(b.y - .2, .6) * 1.3), vec4(.1, 0., .3, .2), 101.);
        x -= s * 2.4; y += .5; ax = abs(x); float ct = s < 0. ? 6.4 : 5.5, h = (y - ct - .15) / 2.1; vec3 br = mix(cb, ca, .3) * (.06 + .5 * mirror(2. * x, q) + warm * .35 * bell(x + s * .1, .5));
        lay(cut(max(ax - .16 - .16 * bell(y - 1.15, .22) - .9 * exp(-y * 5.), abs(y - 1.05) - 1.05)), br * (1.6 - 2.5 * min(ax, .4)), vec4(0.), 101.); lay(cut(.28 * length(vec2(x, (y - 2.1) / .28)) - .28), br * 1.5 + warm * .12, vec4(0.), 101.);
        lay(cut(max(ax - .4, max(2.1 - y, y - ct - .1 * x * x))), mix(ca, cb, .35) * (.1 + .85 * exp((y - ct) / 1.1)) * (1. - .8 * ax), vec4(0.), 101.);
        if (h > 0. && h < 1.) { float w = .62 * pow(h, .55) * pow(1. - h, .9); lay(S(w + px, w - .12, ax), mix(mix(cc, cb, S(0., .22, h)), ca * 1.25, S(.9, .3, ax / (w + .01)) * S(.08, .4, h)) * 1.5, vec4(0.), 90.); } } }

    void wooden(vec2 p, float n, float shine, vec4 b) { col = timber(p, n) + wood * warm * (1. / (1. + abs(p.x + 3.6) / 4.) + 1. / (1. + abs(p.x - 55.6) / 4.)) * shine; B = b; }
    void lower(vec2 f) { // ledge, board, blocks and rail around the keys; black where the keys are
      vec3 d = look(f, res, cam), e = vec3(26., -cam.z, cam.w), a = e + d * ((geo.z - e.z) / d.z), b = e + d * (cam.z + 6.25), c = e + d * cam.z, h = e + d * ((1. - e.z) / d.z), s = e + d * (((d.x < 0. ? 0. : 52.) - 26.) / d.x); id = 101.; B = vec4(0.); col = vec3(0.);
      if (a.y > 6.25) { float k = (a.y - 6.25) / 1.95, br = bell(k - .3, .05); wooden(a.xy * vec2(1., .4), .5 + .4 * k, .9, vec4(.6, 0., .6, .15 + .1 * k + .15 * br)); col += cb * .06 * br; }
      else if (b.z > geo.z - .6) { float n = 1. - (geo.z - b.z) / .3; wooden(b.xz, .5 + .5 * n, .35 + .6 * bell(n - .5, .35), vec4(.3, 0., .3 * max(0., n) + .15, .12)); }
      else if (c.z < -.8) { float m = -.8 - c.z; wooden(c.xz * vec2(1., .6), .3 - .2 * m, .25 + .9 * bell(m - .12, .12), vec4(0., 0., .12 * exp(-m * 2.), .02)); }
      else if (s.y > 0. && s.y < 6.6 && s.z > 0. && s.z < 1.) wooden(s.xy, .3, .5, vec4(.3, 0., .5, .05));
      else if (abs(c.x - 26.) > 26. && c.z < 1.) wooden(c.xz, .15, .5 + .8 * bell(c.z - .95, .1), vec4(0., 0., .05, 0.));
      else if (abs(h.x - 26.) > 26. && h.y > 0. && h.y < 6.6) wooden(h.xy, .6, 1.1 + .8 * bell(min(abs(h.x - 26.) - 26., h.y), .12), vec4(.2, 0., .3, .05));
      else if ((b + d * .35).z > 0.) wooden(b.xz, .05, .2, vec4(.35, 0., .22, .05)); }

    void main() { vec2 f = gl_FragCoord.xy + sub * vec2(.5, .27); wood = mix(bg, mix(cd, cb, .42), .35) * .5; warm = mix(cb, ca, .45); px = .7 / org.x; if (f.y < org.y) lower(f); else upper(vec2((f.x - res.x * .5) / org.x + 26., (f.y - org.y) / org.x)); o = part == 0 ? vec4(max(col, 0.) * .5, id) : B * .5; }`);

  // ---- the light of this moment on all that ----
  const lit = G.program(G.FULL, `out vec4 o; uniform sampler2D A, B, K, X; uniform vec2 res; uniform vec4 org; uniform vec3 tin, brass, wood, ink, outer; uniform float breath, dim; ${KEYS}
    ${NEAR}
    void main() { ivec2 i = ivec2(gl_FragCoord.xy); vec4 a = texelFetch(A, i, 0), b = texelFetch(B, i, 0); float x = (gl_FragCoord.x - res.x * .5) / org.x + 26.; int id = int(a.w + .5); vec3 e = a.rgb * breath, W = near(2., x);
      if (id < 88) { vec3 t = (2642 >> id % 12 & 1) == 1 ? brass : tin, h = texelFetch(K, ivec2(id, 0), 0).rgb; float u = clamp(b.x, -1., 1.), v = b.y, c = 1. - u * u, s = sin(3.1416 * clamp(v, 0., 1.));
        e += h * (b.z * (v < 0. ? .3 * exp(v * 3.) : .22 + .78 * s * s) * (.18 + .9 * c * c) * 1.35 + b.w * 2.2) + ink * max(h.r, h.g) * b.w * .6;      // its own light, as the sound in an open pipe: strongest in the middle; and the mouth
        // its neighbours: round polished metal shows them as narrow upright lines, the nearest next to its edge
        e += t * b.z * (mix(1., .45, max(v, 0.)) * min(1., 1.2 + v) * ((near(0., x - 1.1) * bell(u + .84, .24) + near(0., x + 1.1) * bell(u - .84, .24)) * 1.6 + (near(1., x - 4.) * bell(u + .5, .24) + near(1., x + 4.) * bell(u - .5, .24)) * 1.3) + W * (.2 + .8 * c) + outer * bell(u - .6, .3) * exp((x - 52.) / 7.)); }
      else if (id > 99) e += wood * (near(0., x) * b.x * b.z + near(1., x) * b.z * .7 + W * b.z * 1.3) + near(0., x) * b.w;
      o = vec4(e * dim, 1.); }`);

  // ---- the keyboard, seen live ----
  const board = G.program(G.FULL, `out vec4 o; uniform sampler2D K, X; uniform vec2 res; uniform vec4 cam, geo; uniform vec3 bg, ivory, warm, wood, felt, outer; uniform float dim, breath, fine; const float P = 9.6, DEEP = .45, BF = 2.45, TALL = .5; ${KEYS}
    ${NEAR}
    vec4 key(int k) { return texelFetch(K, ivec2(clamp(k, 0, 87), 1), 0); }      // its light, how far it is down
    vec3 rest(float x) { return warm * breath * (.2 + .7 / (1. + abs(x + 3.6) / 5.) + .7 / (1. + abs(x - 55.6) / 5.)) + outer * exp((x - 52.) / 5.); }
    float top(vec3 p, vec3 d, float z, float dip) { return (z - p.z - dip * (1. - p.y / P)) / (d.z - dip * d.y / P); }      // where a look meets a key (it turns around a point far behind)
    vec3 seen(vec3 p, vec3 d) { // what one look (from p, in the direction d) meets
      float t = (.3 - p.z) / d.z, x = p.x + d.x * t; int i = int(floor(x + .5)); vec3 h;
      if (black(i)) { vec4 L = key(white(i) - 1); float dip = L.a * DEEP * .9, xc = float(i) + off(i), foot = -dip * (1. - BF / P), sd = d.y > 0. ? sign(26. - xc) : -sign(d.x), q; vec3 re = rest(xc), wide = near(2., xc);
        h = p + d * top(p, d, TALL, dip); q = (h.x - xc) / .205;
        if (abs(q) < 1. && h.y > BF + .28 && h.y < 6.7) { // polished ebony mirrors the pipes
          float zr = (8.2 - h.y) * .82, edge = S(.62, .95, abs(q)); vec3 m = near(0., h.x + q * .5) * (.25 + .75 * bell(zr - 3.6, 2.4));
          return bg * .5 + re * (.012 + .42 * edge * (.25 + .75 * step(0., q * (xc - 26.))) + .3 * bell(h.y - BF - .33, .07)) + m * (.1 + .22 * edge) * (1. - .7 * L.a) + wide * .06 + L.rgb * (.03 + .9 * bell(q, .3) * S(1.5, 7., h.y) + .3 * S(.8, 1., abs(q))); }
        t = (BF - .56 * foot - p.y + .56 * p.z) / (d.y - .56 * d.z); h = p + d * t; q = (h.z - foot) / TALL;
        float low = -.02 - key(white(h.x < float(i) ? i - 1 : i)).a * DEEP * (1. - BF / P); if (d.y > 0. && h.z > low && q < 1.02 && abs(h.x - xc) < .27 - .065 * q) { float e = abs(h.x - xc) / (.27 - .065 * q); return bg * .5 + re * (.03 + .1 * q + .3 * S(.8, 1., q) + .12 * S(.75, 1., e)) + L.rgb * (.04 + .55 * S(.75, 1., q)) + wide * .05; }
        t = (xc + sd * (.27 + .13 * (foot - p.z)) - p.x) / (d.x + sd * .13 * d.z); h = p + d * t; if (h.y > BF && h.y < 6.7 && h.z > -.02 - key(white(sd > 0. ? i : i - 1)).a * DEEP * (1. - h.y / P) && h.z < TALL - dip * (1. - h.y / P)) return bg * .4 + re * .05 + near(0., xc + sd * .5) * .3 + L.rgb * .3; }
      h = p - d * (p.z / d.z); if (h.x < 0. || h.x > 52.) return vec3(0.); int j = int(floor(h.x)); vec4 L = key(white(j)); float dip = L.a * DEEP; h = p + d * top(p, d, 0., dip);
      if (int(floor(h.x)) != j) { int m = int(floor(h.x)); vec4 M = key(white(m)); x = float(max(m, j)); vec3 b = p + d * ((x - p.x) / d.x);      // over the edge: the side of the neighbour, or its top when it is down too
        if (m < 0 || m > 51 || b.z < -M.a * DEEP * (1. - b.y / P)) return ivory * rest(x) * .22 + L.rgb * .75 * S(-2., 6., b.y); j = m; L = M; dip = L.a * DEEP; h = p + d * top(p, d, 0., dip); }
      if (h.y < 0. && d.y > 0.) { t = -p.y / d.y; h = p + d * t; if (h.z < -.82) return vec3(0.); float f = -dip - h.z, e = min(fract(h.x), 1. - fract(h.x)); return ivory * (rest(h.x) * (.95 + .3 * bell(f, .07) - .2 * S(.06, .13, f) - .4 * f) + near(2., h.x) * .2) * S(.01, fine, e) + L.rgb * .22; }
      if (h.y > 6.7) return vec3(0.); x = h.x; float y = h.y, fx = x - float(j), fall = 1. - y / P, a = 1.; vec3 own = L.rgb * (.22 + .78 * S(-1., 6.5, y));
      vec2 dn = max(vec2(0.), L.a - vec2(key(white(j - 1)).a, key(white(j + 1)).a)) * DEEP * fall; a *= (1. - .6 * exp(-fx / (dn.x * .8 + .002)) * step(.01, dn.x)) * (1. - .6 * exp(-(1. - fx) / (dn.y * .8 + .002)) * step(.01, dn.y));      // the shadow of the neighbours on a key that is down
      for (int n = 0; n < 2; n++) { int b = j + n; if (!black(b)) continue; vec4 M = key(white(b) - 1); vec2 v = max(vec2(abs(x - float(b) - off(b)) - .27, BF - y), 0.); float r = length(v); a *= 1. - .62 * exp(-r / (.15 - .08 * M.a)); own += M.rgb * .5 * exp(-r / .16); }      // the black keys: shadow, and light around a played one
      float e = min(fx, 1. - fx), zr = (8.2 - y) * .82, tilt = (fx < .5 ? -1. : 1.) * S(.09, .02, e); vec3 re = rest(x), l = re * (.5 + .55 * S(6., 0., y)) + near(1., x) * (.12 + .3 * S(0., 6.5, y)) + near(2., x) * .7;
      l *= 1. - .1 * S(.035, .01, abs(y - BF + .1)) - .05 * S(.4, .6, fract(sin(float(j) * 91.7) * 437.5));      // the fine joint of real ivory, just before the black keys; no two whites are quite the same
      return (ivory * l * a + own * mix(a, 1., .4)) * S(.0, fine, e) + re * .35 * max(0., tilt * (x - 26.) / 26.) + re * .3 * S(.12, .0, y) + near(0., x + tilt * .3) * .16 * bell(zr - 5., 2.6) * a; }
    void main() { vec3 s = vec3(0.); for (int k = 0; k < 4; k++) { vec2 f = gl_FragCoord.xy + vec2(float(k) - 1.5, k == 0 ? .5 : k == 1 ? -1.5 : k == 2 ? 1.5 : -.5) * .25; vec3 d = look(f, res, cam), p = vec3(26., -cam.z, cam.w), h = p + d * (cam.z + 6.6), w = vec3(1.); bool in1 = abs(h.x - 26.) < 26.; float zf = h.z - d.z * .25;
        if (h.z > .24) { if (!in1 || h.z > geo.z - .5) continue; p = h; d = normalize(vec3(d.x + (float(k) - 1.5) * .012 * h.z, -1., d.z)); w = mix(w, wood, .5) * .8 * (1. - .85 * h.z / geo.z); }      // the board behind the keys mirrors them
        else if (in1 && zf > -.03) { s += felt * (rest(h.x) * .8 + near(0., h.x) * .8 + near(2., h.x) * .3) * (.3 + .7 * sin(clamp(zf * 12.5, 0., 3.))); continue; }
        s += seen(p, d) * w; } o = vec4(s * .25 * dim, 1.); }`);
  // light that runs from a key to its pipe, a line with one bend; in the pipe it swings like a string. a = foot and bend; b = top, half the width, how far it is, strength
  const line = G.program(`layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; uniform vec2 res; out vec2 q; flat out vec4 col, m; flat out float far;
    void main() { int i = gl_VertexID >> 1; float w = b.y + 3., s = float(gl_VertexID & 1) * 2. - 1.; vec2 p = i == 0 ? a.xy : i == 1 ? a.zw : vec2(a.z, b.x); q = vec2(s * w, p.y); col = vec4(c.rgb * b.w, c.a); m = vec4(a.y, a.w, b.x, b.y); far = b.z; gl_Position = vec4((p + vec2(s * w, 0.)) / res * 2. - 1., 0., 1.); }`,
    `in vec2 q; flat in vec4 col, m; flat in float far; out vec4 o; void main() { float v = clamp((q.y - m.y) / (m.z - m.y), 0., 1.), all = (q.y - m.x) / (m.z - m.x), a = m.w * col.a * sin(3.1416 * v), d = abs(q.x), k = smoothstep(far, far - .12, all) * smoothstep(0., .06, all) * smoothstep(1., .9, v) * (q.y < m.y ? .45 : 1.);
      float l = (exp(-max(0., d - a) * max(0., d - a) * .9) * (.35 + .65 * smoothstep(a * .3, a, d)) + exp(-d * d * .9) * .4) / (1. + a * .3); o = vec4(col.rgb * l * k * (1. + 1.5 * exp(-abs(all - far + .1) * 14.) * step(far, 1.1)), 1.); }`);

  // ---- what lives from picture to picture ----
  const F = (n) => new Float32Array(n), held = F(88), struck = F(88), came = F(88), hum = F(88), dip = F(88), down = F(88), table = F(88 * 8), along = F(COLS * 12), data = F(88 * 24), tint = F(88 * 3), lines = G.many([4, 4, 4]), xKey = F(88), xPipe = F(88);
  for (let j = 0; j < 52; j++) { const k = whiteKey(j); xKey[k] = xPipe[k] = j + 0.5; if (j < 51 && isBlack(k + 1)) { const o = [-0.1, 0.1, 0, -0.15, 0, 0.15, 0][(j + 5) % 7]; xKey[k + 1] = j + 1 + o; xPipe[k + 1] = j + 1 + o * 0.5; } }
  const rows = () => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [["MIN_FILTER", g.LINEAR], ["MAG_FILTER", g.LINEAR], ["WRAP_S", g.CLAMP_TO_EDGE], ["WRAP_T", g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, g["TEXTURE_" + k], v); return t; }, keyTex = rows(), alongTex = rows(), send = (t, w, h, a) => { g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.FLOAT, a); };
  const REACH = [10, 36, COLS], spread = [0.55, 1.9, 7].map((s, r) => Float32Array.from({ length: COLS }, (_, i) => (r < 2 ? exp(-((i / 6 / s) ** 2)) : 1 / (1 + (i / 6 / s) ** 2))));      // how the light of a pipe spreads: near, a few keys, the whole front
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), clamp = (x, a, b) => max(a, min(b, x)), step = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  let W = 2, H = 2, maps = [], tiles = [], shown = 0, C = {}, cam = [1, 1, DY, 57], org = [1, 1, 1, 1], geo = [1, 1, 1, 1], push = 0, breath = 0, gain = 1, outer = F(3), tuneX = 6, tuneY = 0;

  function layout() { // the keys keep their true shape in every format; the rest of the height belongs to the pipes
    const w = (W * 0.92) / 52, f = w * DY, front = 0.82 * w + H * 0.035, tall = H / w, DZ = clamp(38 + 0.75 * tall, 57, 70), hf = clamp(tall * 0.055 + 0.7, 1.9, 3.1), sp = f / (DY + DP), hor = front + w * DZ, base = hor + (hf - DZ) * sp, Hh = (H - base) / sp, foot = 0.075 * Hh + 0.8, raise = 0.06 * Hh + 0.7, L = (Hh - foot - raise - 3.8) / 1.07;
    cam = [f, hor, DY, DZ]; org = [sp, base, L, Hh]; geo = [foot, raise, hf, min(0.52, Math.log2(L / 1.7) / 7.25)];      // by law an octave higher is half as long; over seven octaves the smallest would be a hair, so here it is about 0.7 times
  }
  const begin = () => { tiles = []; shown = 0; maps.forEach((m, i) => { g.bindFramebuffer(g.FRAMEBUFFER, m.f); g.clearBufferfv(g.COLOR, 0, [0, 0, 0, i ? 0 : 999]); }); if (C.bg) for (let y = 0; y < H; y += TILE) for (let x = 0; x < W; x += TILE) tiles.push([x, y]); };
  const set = (u, o) => { for (const k in o) if (u[k]) o[k].length ? g["uniform" + o[k].length + "fv"](u[k], o[k]) : g.uniform1f(u[k], o[k]); };
  const place = (prog, o, maps = []) => { const u = prog.use(); set(u, { res: [W, H], cam, org, geo }); set(u, o); maps.forEach(([name, t], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(u[name], i); }); g.bindVertexArray(G.empty); return u; };
  function paintSome() { // two small tiles a picture, each point twice for smooth edges: no single call is heavy
    const u = place(paint, { bg: C.bg, ca: C.a, cb: C.b, cc: C.c, cd: C.d }); g.viewport(0, 0, W, H); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.enable(g.SCISSOR_TEST);
    for (let i = 0; i < 2 && tiles.length; i++) { g.scissor(...tiles.pop(), TILE, TILE); for (let m = 0; m < 2; m++) { g.bindFramebuffer(g.FRAMEBUFFER, maps[m].f); g.uniform1i(u.part, m); g.blendEquationSeparate(g.FUNC_ADD, m ? g.FUNC_ADD : g.MIN); for (const s of [-0.5, 0.5]) { g.uniform1f(u.sub, s); g.drawArrays(g.TRIANGLES, 0, 3); } } } g.blendEquation(g.FUNC_ADD); g.disable(g.SCISSOR_TEST);
  }

  // A played key, or an overtone? The list is full of overtones (a piano string swings in 15 parts at once), and a pianist sees it when a key goes down that nobody touched.
  // An overtone lies over a lower note at 2 to 20 times its pitch and is weaker; and the 5th, 7th, 11th ... lie between the keys. All of them light their pipe; only a played note moves a key.
  function played(n, near) {
    if (n.p < 84) { tuneX = tuneX * 0.99 + n.s * Math.cos(6.2832 * n.p); tuneY = tuneY * 0.99 + n.s * Math.sin(6.2832 * n.p); }      // how the piece is tuned
    const p = n.p - Math.atan2(tuneY, tuneX) / 6.2832; if (n.h || (p > 72 && Math.abs(p - round(p)) > 0.12)) return false;
    for (const m of near) { if (m === n || m.t > n.t + 0.07 || m.end < n.t + 0.02 || m.p > n.p - 11) continue; const k = round(2 ** ((n.p - m.p) / 12)), e = n.p - m.p - 12 * Math.log2(k); if (k > 20 || e < -0.2 || e > 0.2 + 0.02 * k) continue; if (n.s < m.s + (k === 2 ? -0.04 : k < 5 ? 0 : 0.1) && (Math.abs(m.t - n.t) < 0.07 || k > 2 || n.s < m.s - 0.1)) return false; }
    return p < 95.5 || n.s > 0.6;
  }
  const keyOf = (n) => { let k = round(n.p) - 21; while (k > 87) k -= 12; while (k < 0) k += 12; return k; };      // beyond the 88: the nearest of the same name

  function hear(N) { // the notes become light and movement; gives how much is still going on
    const { dt, t } = N, next = N.plays ? N.soon(0.2) : [], jump = N.jump && N.plays; if (jump) for (const a of [held, struck, hum, dip]) a.fill(0); let most = 0, sum = 0; down.fill(0);
    for (const n of N.on) if (n._key === undefined) n._key = played(n, N.on); for (const n of next) if (n._key === undefined && n.t < t + 0.12) n._key = played(n, N.on.concat(next));
    const slow = exp(-dt / 0.16); for (const a of [held, struck, hum, outer]) for (let k = 0; k < a.length; k++) a[k] *= slow;
    for (const n of N.on) { const k = keyOf(n), over = max(0, t - n.end), v = 0.25 + 0.75 * n.s, far = n.p > 108.6;
      if (far) for (let c = 0; c < 3; c++) outer[c] = max(outer[c], C.c[c] * n.glow * (n._key ? 0.9 : 0.25));      // lit from outside
      if (!n._key) { hum[k] = max(hum[k], n.glow * (n.h ? 0.7 : 1) * (far ? 0.5 : 1)); continue; }
      const long = step(0.45, 1.15, n.d), S = v * (1 - 0.55 * long) * exp(-n.age / (1 - 0.7 * (k / 87))) * exp(-over * 5), Q = v * (0.16 + 0.84 * long) * min(1, n.age / (0.03 + 0.07 * long)) * (0.7 + 0.3 * exp(-n.age * 3)) * exp(-over * 8);
      if (S > struck[k] || n.age < 0.03) { struck[k] = max(S, struck[k]); came[k] = n.age; } held[k] = max(held[k], Q); if (t < n.end) down[k] = 1; }
    // a key begins to fall 45 ms before the sound, as under a finger, and is down exactly when the note is heard. Struck again: up a little first
    for (const n of next) if (n._key) { const k = keyOf(n), d = n.t - t; if (d < 0.045) down[k] = 1; else if (d < 0.12 && down[k] && came[k] > 0.08) down[k] = 0.35; }
    for (let k = 0; k < 88; k++) { came[k] += dt; const w = down[k]; dip[k] = jump ? w : w > dip[k] ? min(w, dip[k] + dt / 0.045) : w + (dip[k] - w) * exp(-dt / (w ? 0.02 : 0.07)); if (dip[k] < 0.003) dip[k] = 0; most = max(most, held[k], struck[k], hum[k], dip[k]); sum += held[k] + 0.6 * struck[k] + 0.2 * hum[k]; }
    gain += (min(1, Math.sqrt(5 / max(5, sum))) - gain) * (jump ? 1 : 1 - exp(-dt / 0.2)); along.fill(0);
    for (let k = 0; k < 88; k++) { const h = held[k] * gain, s = struck[k] * gain, u = hum[k] * gain, e = h + 0.55 * s + 0.12 * u, at = xPipe[k] * 6 - 0.5, c = k * 3, own = 0.75 * h + 0.75 * s;
      for (let i = 0; i < 3; i++) { table[k * 4 + i] = tint[c + i] * h; table[(k + 88) * 4 + i] = tint[c + i] * own; } table[(k + 88) * 4 + 3] = dip[k]; if (e < 0.004) continue;
      for (let r = 0; r < 3; r++) for (let x = max(0, Math.ceil(at - REACH[r])), z = min(COLS - 1, floor(at + REACH[r])); x <= z; x++) { const w = e * spread[r][Math.abs(x - at) | 0] * (r === 2 ? 0.2 : r ? 0.45 : 1), o = (r * COLS + x) * 4; along[o] += tint[c] * w; along[o + 1] += tint[c + 1] * w; along[o + 2] += tint[c + 2] * w; } }
    send(keyTex, 88, 2, table); send(alongTex, COLS, 3, along); return most;
  }
  function strings() { // struck notes from their key, overtones only in their pipe
    let n = 0; const s1 = cam[0] / (DY + 6.45), [sp, base, L] = org, [foot, raise, , c] = geo;
    for (let k = 0; k < 88; k++) for (const over of [0, 1]) { const v = (over ? hum[k] * 0.3 : struck[k]) * gain, x = W / 2 + (xPipe[k] - 26) * sp, toe = base + (isBlack(k) ? raise + 0.2 : 0) * sp, mouth = toe + foot * sp, t = k * 3; if (v < 0.006) continue;
      data.set([over ? x : W / 2 + (xKey[k] - 26) * s1, over ? mouth : cam[1] - cam[3] * s1, x, over ? mouth + 2 : toe, mouth + L * 2 ** ((-k / 12) * c) * sp, kit.still || over ? 0 : 0.25 * 2 ** (-k / 88) * sp, over ? 2 : 0.25 + came[k] / 0.14, v * 1.5], n * 12);
      for (let i = 0; i < 3; i++) data[n * 12 + 8 + i] = over ? (C.a[i] + C.c[i]) * 0.5 : tint[t + i] * 0.6 + C.ink[i] * 0.4; data[n++ * 12 + 11] = min(1, struck[k] * 1.3); }
    lines.put(data, n); place(line); lines.draw(6);
  }
  return {
    size(w, h) { W = w; H = h; light.size(w, h); for (const m of maps) m.free(); maps = [0, 1].map(() => G.target(w, h)); layout(); begin(); },
    colors(c) { // the light of a note: ember in the bass, gold, ivory, and cool like the moon at the top
      for (const k in c) C[k] = kit.rgb(c[k]).map((v) => v ** 1.4); const stops = [[0, mix(C.d, C.b, 0.55)], [0.28, C.b], [0.6, mix(C.b, C.a, 0.3)], [0.85, mix(C.b, C.a, 0.8)], [1, mix(C.a, C.c, 0.75)]];
      for (let k = 0; k < 88; k++) { const x = k / 87; let s = 0; while (s < 3 && x > stops[s + 1][0]) s++; const [a, A] = stops[s], [b, B] = stops[s + 1]; tint.set(mix(A, B, (x - a) / (b - a)), k * 3); } begin();
    },
    draw(N) {
      if (tiles.length) paintSome(); else shown = min(1, shown + N.dt * 2.5);
      const most = hear(N); for (const h of N.hits) if (h.band === 0) push = max(push, h.s); push *= exp(-N.dt * 5); breath += (push - breath) * (1 - exp(-N.dt / 0.08));      // a low drum: the candles breathe a little
      light.begin();
      if (shown > 0) { const wood = mix(C.d, C.b, 0.5).map((v) => v * 0.48), same = { wood, outer, breath: 1 + 0.12 * breath, dim: shown }, live = [["K", keyTex], ["X", alongTex]], y0 = floor(cam[1] - (cam[0] / DY) * (cam[3] + 0.9));
        g.disable(g.BLEND); place(lit, { tin: mix(C.a, C.c, 0.28), brass: C.b, ink: C.ink, ...same }, [["A", maps[0].t], ["B", maps[1].t], ...live]); g.drawArrays(g.TRIANGLES, 0, 3); g.enable(g.BLEND);
        place(board, { bg: C.bg, ivory: mix(C.a, C.b, 0.05), warm: mix(C.b, C.a, 0.82), felt: C.d, fine: 0.03 + (0.35 * DY) / cam[0], ...same }, live); g.enable(g.SCISSOR_TEST); g.scissor(0, y0, W, Math.ceil(org[1]) - y0); g.drawArrays(g.TRIANGLES, 0, 3); g.disable(g.SCISSOR_TEST); strings(); }
      light.end({ glow: 0.5, shade: 0 }); return tiles.length > 0 || shown < 1 || most > 0.004 || breath > 0.004;
    },
    stop() { G.free(); },
  };
} });
