// window.js: a great rose window in a dark stone church on a winter night, a few candles below. The window is the instrument:
//   twelve spokes = the twelve half tones, C at the top, then clockwise in fifths (C G D A E B F# C# G# D# A# F): the notes of one key are neighbours, a change of key turns the light round the window
//   nine rings    = the nine octaves (24..131), low in the heart, high at the rim: 0-1 the petals of the rosette, 2-5 the twelve great lights (bass, voices, lead), 6-8 the small panes of the rim,
//                   there 5, 7 and 9 panes stand side by side for one half tone: the finer pitch. In the large panes the light stands left or right of the middle when a tone is a little too low or too high
//   one note = one pane = one colour: every second spoke is warm (ruby, gold), the others are cool (sapphire, emerald), and the colour changes from ring to ring
// How it is made: church and window never move. So relief and glass of the window (its own picture, 1024 x 1024) and, for each point of the church, which place of the window its light comes through and how much of it,
// are calculated once, in small tiles (work). One picture then: light the panes (lit: the window alone, small, with its softer and softer copies), look up for each point what light comes there, add the beams in the air.
Visual.add({ id: "window", name: "Rose window", make(canvas, kit) {
  "use strict";
  const G = Visual.gl(canvas); if (!G) throw new Error("no WebGL 2 here");
  const { g } = G, glow = G.glow(), small = kit.small, WIN = small ? 512 : 1024, LIT = 256, TILE = 128, ROUNDS = small ? 2 : 4;
  const f = (x) => x.toFixed(4), EDGE = [0.08, 0.2, 0.35, 0.466, 0.576, 0.682, 0.795, 0.865, 0.925, 0.985];

  // ---- what the shaders share: metres (x right, y up, z away), the window in its own measure w: middle 0, edge of the glass 1; Q = how much of that its pictures show ------------------------------------
  const BASE = `const float T = .5235988, S = .2588190, K = .9659258, D = 20., R = 4.5, EYE = 3., CY = 6.2, Q = 2.4, E[10] = float[10](${EDGE.map(f).join(",")}); const vec3 LAMP = vec3(0., 25., 34.);
    float h1(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
    float vn(vec2 p) { vec2 i = floor(p), u = p - i; u = u * u * (3. - 2. * u); return mix(mix(h1(i), h1(i + vec2(1., 0.)), u.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), u.x), u.y); }
    float fbm(vec2 p) { float s = 0., k = .52; for (int i = 0; i < 4; i++) { s += vn(p) * k; p = p * 2.03 + 7.1; k *= .52; } return s; }
    int ringOf(float r) { int k = 0; for (int i = 1; i < 9; i++) if (r > E[i]) k = i; return k; }
    vec3 fold(vec2 w) { float a = atan(w.x, w.y) / T, s = floor(a + .5); a -= s; return vec3(length(w) * vec2(sin(a * T), cos(a * T)), mod(s + 12., 12.)); } `;
  // the light behind the glass at w: x = how bright, y = the hot middle of the flame just after the stroke
  const LIGHT = `uniform highp sampler2D cells; vec2 light(vec2 w) { float r = length(w), a = atan(w.x, w.y) / T, s = floor(a + .5), x = a - s; int k = ringOf(r); vec4 c = texelFetch(cells, ivec2((int(s) + 12) % 12, k), 0);
      float th = E[k + 1] - E[k], dx = x - c.y, y = (r - E[k]) / th - .5, wide = k > 5 ? 34. + 14. * float(k - 6) : k == 0 ? 2. : 5., q = dx * dx, near = dx * T * r / th; near = near * near + y * y;
      return vec2(c.x * (mix(.3, .03, step(5.5, float(k))) + .7 * exp(-q * wide)) * (.66 + .6 * exp(-near * 5.)), c.z * exp(-near * (k > 5 ? 3. : 9.))); } `;

  // ---- once: the window as masonry: x = how far it is to the stone (> 0 in an opening), y = how high the stone stands out ---------------------------------------------------------------------------------
  const relief = G.program(G.FULL, BASE + `in vec2 uv; out vec4 o; float arch(vec2 q, float yc, float off, float m) { vec2 v = vec2(abs(q.x) + off, q.y - yc); return dot(v, vec2(S, K)) > 0. ? yc * S + off * K - m - length(v) : q.y * S - abs(q.x) * K - m; }
    float beads(float a, float r, float n, float at, float big) { float u = a * n; return big - length(vec2((u - round(u)) / n * T * r, r - at)); }
    float roll(float x, float at, float r) { x -= at; return sqrt(max(0., r * r - x * x)); }
    void main() { vec2 w = (uv - .5) * Q; vec3 q = fold(w); float r = length(w), a = atan(q.x, q.y) / T, s = min(q.y - .088, arch(q.xy, .283, 0., .0105)); // petals, great lights, the three rows of the rim
      s = max(s, min(q.y - .366, arch(q.xy, .604, .045, .0155))); s = max(s, min(min(r - .809, .86 - r), q.y * S - abs(q.x) * K - .012)); s = max(s, max(beads(a, r, 7., .895, .0255), beads(a, r, 9., .955, .0205)));
      float d = max(0., -s), b = min(d / .017, 1.), h = .017 * sqrt(1. - (1. - b) * (1. - b)) + .006 * smoothstep(.02, .026, d);      // rounded edges
      if (r > .985) { h = max(h, .02 * smoothstep(.985, 1., r)) + roll(r, 1.022, .018) + roll(r, 1.06, .009) * .8 + roll(r, 1.15, .02); vec2 v = vec2((fract(a * 5.) - .5) / 5. * T * r, r - 1.1); float l = length(v), n = atan(v.x, v.y); h += .02 * smoothstep(.027, .012, l * (1.15 - .3 * cos(n * 4.))) - .012 * smoothstep(.008, .003, l); h *= smoothstep(1.18, 1.165, r); }      // the great ring with its carved flowers
      vec2 v = vec2((.5 - abs(a)) * T * r, r - .765); float l = 1.; for (int i = 0; i < 3; i++) { float n = float(i) * 2.0944; l = min(l, length(v - .014 * vec2(sin(n), cos(n))) - .0125); } h -= .012 * smoothstep(.003, -.003, l);      // blind trefoils between the arches
      if (r < .085) h += roll(r, 0., .07) * .5 + .006 * cos(a * T * 6.) * smoothstep(.0, .05, r); o = vec4(s, h, 0., 1.); }`);
  // ---- once: the glass: what it lets through, times how much of the point is glass (alpha). Hand-blown: every piece a little thicker or thinner, streaks in its own direction, bubbles, lead, a little dark paint ----
  const glass = G.program(G.FULL, BASE + `in vec2 uv; out vec4 o; uniform highp sampler2D relief; uniform vec3 A, B, Cc, Dd; const float px = Q / ${WIN}.;
    void main() { vec2 w = (uv - .5) * Q; float open = texture(relief, uv).x; if (open < -px * 2.) { o = vec4(0.); return; } vec3 q = fold(w); float r = length(w), a = atan(q.x, q.y) / T, odd = mod(q.z, 2.); int k = ringOf(r); float fk = float(k), th = E[k + 1] - E[k], id = fk * 7. + q.z * 91., l = 1., med = 1., deep = 1.35;
      vec3 base = odd < .5 ? (mod(fk + q.z * .5, 2.) < .5 ? A : Cc) : (mod(fk + (q.z - 1.) * .5, 2.) < .5 ? B : Dd); vec2 v = vec2(q.x, r - (E[k] + E[k + 1]) * .5);
      if (k > 0 && k < 6) { float big = k == 1 ? .047 : k == 5 ? .036 : .04; v.y += k == 5 ? .008 : k == 1 ? .004 : 0.; vec2 u = abs(v);
        med = k == 2 || k == 5 ? length(vec2(max(u.x, u.y) - big * .5, min(u.x, u.y))) - big * .56 : k == 3 ? length(vec2(u.x + big * .55, u.y)) - big * 1.6 : length(v) - big;
        l = min(abs(med), min(abs(r - E[k]), abs(r - E[k + 1]))); float strip = k > 1 ? q.y * S - abs(q.x) * K - .032 : 1.; l = min(l, abs(strip));
        if (strip < 0.) { float n = r / .0265; l = min(l, (.5 - abs(fract(n) - .5)) * .0265); id += floor(n) * 3.7 + sign(q.x); deep = .75; }      // the narrow pale pieces along the stone
        else if (med > 0.) { l = min(l, abs(v.y)); id += 1.3 + sign(v.y) * .4 + sign(q.x) * .23; deep = 1.75; } else deep = 1.05; }      // the medallion: a lighter piece of the same colour
      else if (k > 5) { float n = k == 6 ? 5. : k == 7 ? 7. : 9., u = a * n + .5; if (k == 6) l = (.5 - abs(fract(u) - .5)) / n * T * r; id += floor(u) * 5.3; deep = 1.05; }
      float n = h1(vec2(id, 3.1)), dir = h1(vec2(id, 8.7)) * 6.283; vec2 z = mat2(cos(dir), -sin(dir), sin(dir), cos(dir)) * w; float streak = fbm(vec2(z.x * 14., z.y * 95.) + id), cloud = vn(w * 34. + id * 1.7);
      vec3 c = pow(base, vec3(deep + .45 * n + (streak - .5) * 1.1 + (cloud - .5) * .5)) * (.75 + .55 * streak);
      vec2 bc = floor(w * 70.), bf = fract(w * 70.) - .5; float bl = length((bf - (vec2(h1(bc), h1(bc + 9.)) - .5) * .5) * vec2(1., .7)); c *= 1. + step(.8, h1(bc + 5.)) * (.55 * smoothstep(.13, .05, bl) - .35 * smoothstep(.05, .0, abs(bl - .15)));
      if (med < 0.) { float p = min(abs(med + .0105), abs(length(v) - .012)); p = min(p, length(v) > .012 && med < -.0105 ? abs(sin(atan(v.x, v.y) * 3.)) * length(v) * .8 : 1.); c *= mix(1., .4, smoothstep(px * .8 + .0012, .0006, p)); }
      c *= .45 + .55 * smoothstep(0., .022, min(l, open)); o = vec4(c * smoothstep(.0042, .0074, l), 1.) * smoothstep(-px * .7, px * .7, open); }`);

  // ---- once: the church, in two pictures, one after the other (part): 0 = [the resting church by candle light, how much of the window it sees], 1 = [the place in the window its light comes through, z, how much] ---
  const church = G.program(G.FULL, BASE + `out vec4 o; uniform highp sampler2D relief; uniform vec4 cam; uniform vec2 jit; uniform float fine; uniform vec3 stone, candle, cool; uniform int part; const float X = 6.3, BAY = 4.4;
    // two rows of clustered piers with shafts, base and capital, pointed arches above
    float nave(vec3 p) { float x = abs(p.x) - X, z = mod(D - p.z + BAY * .5, BAY) - BAY * .5, y = p.y; vec2 q = vec2(x, z), u = abs(q);
      float d = min(length(q) - .43, min(length(vec2(max(u.x, u.y) - .5, min(u.x, u.y))) - .15, length(u - .37) - .085));
      d -= .2 * smoothstep(5.55, 6., y) * step(y, 6.2) + .05 * smoothstep(.06, .03, abs(y - 5.45)) + .1 * smoothstep(.95, .8, y) - .07 * smoothstep(.1, .02, abs(y - .66)) + .16 * smoothstep(.42, .4, y);
      float zz = BAY * .5 - abs(z), h = BAY * .5 - .55, open = y < 6.2 ? h - zz : h + 1.1 - length(vec2(zz + 1.1, y - 6.2)); return min(d, max(min(max(abs(x) - .42, open), max(abs(x) - .58, open + .22)), 6.2 - y)); }
    // light that comes straight through the window from a lamp far outside: which place of the window, how much
    vec3 through(vec3 L, vec3 p, vec3 n) { float t = (L.z - D) / (L.z - p.z); return vec3(((L + (p - L) * t).xy - vec2(0., CY)) / R, max(0., dot(n, normalize(L - p))) * t * t); }
    float by(vec3 L, vec3 p, vec3 n) { vec3 v = L - p; float d = dot(v, v); return max(0., dot(n, v) / sqrt(d) * .85 + .15) / (.7 + d); }
    void main() { vec2 s = gl_FragCoord.xy * fine + jit - cam.xy; vec3 e = vec3(0., EYE, 0.), r = vec3(s / cam.z, 1.), n; float z = D, kind = 0., t = max(4., (X - .9) / max(1e-4, abs(r.x))), len = length(r);
      if (r.y < 0. && -EYE / r.y < z) { z = -EYE / r.y; kind = 1.; }
      if (t < z) for (int i = 0; i < 64; i++) { float d = nave(e + r * t); if (d < .004) { z = t; kind = 2.; break; } t += d * .75 / len; if (t > z) break; }
      if ((X + 4.8) / max(1e-4, abs(r.x)) < z) { z = (X + 4.8) / abs(r.x); kind = 3.; }
      vec3 p = e + r * z, way = vec3(0.); vec2 w = (p.xy - vec2(0., CY)) / R, q = p.xy, size = vec2(1.05, .52); float rw = length(w), ao = 1., cut = 1., in_ = 0.;
      if (kind < .5) { n = vec3(0., 0., -1.); way = vec3(w / max(rw, .01) * .8, .07 * exp(-(rw - 1.) * 2.5)); ao = (.6 + .4 * smoothstep(1.17, 1.3, rw)) * (.55 + .45 * smoothstep(0., .8, p.y));
        if (rw < 1.18) { vec4 dd = vec4(0.); for (int i = 0; i < 4; i++) { vec2 v = i < 2 ? vec2(float(i * 2 - 1), 0.) : vec2(0., float(i * 2 - 5)); vec2 h = texture(relief, (w + v * .0035) / Q + .5).xy; dd.xy += v * h.x; dd.zw += v * h.y; } n = normalize(vec3(-dd.zw / .007, -1.));
          vec2 to = rw < .985 ? dd.xy : -w; to /= length(to) + 1e-5; in_ = max(0., dot(n.xy, to)); float h = texture(relief, w / Q + .5).x; way = vec3(w + to * (rw < .985 ? .03 : rw - .92), (.05 + .8 * in_ + .3 * smoothstep(-.035, 0., h)) * exp(-max(0., rw - .985) * 7.)); ao = .5 + .5 * smoothstep(0., .02, -h); q = w * 9. + 40.; size = vec2(99.); cut = smoothstep(.003, -.003, h); } }
      else if (kind < 1.5) { n = vec3(0., 1., 0.); q = vec2(p.x + p.z, p.x - p.z) * .7071; size = vec2(.82); way = through(LAMP, p, n) * vec3(1., 1., 1.7); ao = .35 + .65 * smoothstep(0., .9, nave(p + vec3(0., .4, 0.))); }
      else if (kind < 2.5) { n = vec3(0.); for (int i = 0; i < 4; i++) { vec3 v = i == 0 ? vec3(1., -1., -1.) : i == 1 ? vec3(-1., -1., 1.) : i == 2 ? vec3(-1., 1., -1.) : vec3(1.); n += v * nave(p + v * .012); } n = normalize(n); q = vec2(p.z + p.x + 40., p.y); size = vec2(99., .55); way = through(vec3(-sign(p.x) * 8., 13., D + 12.), p, n); way.z *= 1.3; ao = clamp(nave(p + n * .5) * 2., .25, 1.); }
      else { n = vec3(-sign(p.x), 0., 0.); q = p.zy; ao = .7; }
      float row = floor(q.y / size.y), qx = q.x + (h1(vec2(row, 2.)) + row * .5) * size.x, id = h1(vec2(floor(qx / size.x), row)); vec2 j = (.5 - abs(fract(vec2(qx, q.y) / size) - .5)) * size;
      float alb = (.55 + .62 * fbm(q * 2.4) + (size.x < 9. ? .3 * (id - .5) : 0.)) * (.68 + .32 * smoothstep(.004, .03, min(j.x, j.y)));
      if (part == 1) { o = vec4(way.xy, z, way.z * alb * (kind > .5 ? ao : 1.)); return; }
      // candles: three on each side before the end wall; more behind the piers, one sees only their light
      vec3 m = vec3(abs(p.x), p.yz), nm = vec3(n.x * sign(p.x), n.yz); float front = by(vec3(4.95, 1.75, 17.9), m, nm) * 1.5, side = smoothstep(X - .5, X + .3, m.x), far = (by(vec3(9., 2.4, 15.6), m, nm) + by(vec3(9.2, 2.4, 9.5), m, nm)) * 3.4 * side;
      vec3 c = stone * alb * ao * (candle * (front + far + .042 + .03 * nm.y * step(.5, kind) + .035 * exp(-p.y * .22)) + cool * .035 * (1. + n.y)); if (size.x > 9. && kind < .5) c += stone * alb * ao * (candle * (.09 + .3 * max(0., -n.y) + .05 * n.x) * (.75 - .3 * w.y) + cool * .1 * max(0., n.y)); c *= cut;
      for (int i = 0; i < 3; i++) { vec3 L = vec3(4.62 + .33 * float(i), i == 1 ? 1.86 : 1.62, 17.9); if (z < L.z) break; vec2 v = vec2(abs(s.x), s.y) * L.z / cam.z - (L.xy - vec2(0., EYE)); float wax = smoothstep(.055, .035, abs(v.x)) * smoothstep(-.06, -.09, v.y), foot = i == 1 ? 1.2 : .96; wax *= step(-foot + .62, v.y);
        c = mix(c, (candle * .8 + .1) * (.12 + .75 * exp((v.y + .08) * 5.)), wax); c *= 1. - .85 * (smoothstep(.035, .015, abs(v.x)) * step(v.y, -foot + .62) + smoothstep(.1, .08, abs(v.x)) * smoothstep(.03, .015, abs(v.y + foot - .62)));
        v.x *= 1. + max(0., v.y * 9.); c += (candle + .12) * 2.6 * exp(-dot(v * vec2(26., 11.), v * vec2(26., 11.))); }      // a flame that stands quite still
      vec3 u = vec3(0., CY, D) - p; float l2 = dot(u, u); u /= sqrt(l2); o = vec4(c, kind < .5 ? .035 * ao * cut : R * R * 1.4 * max(0., dot(n, u) * .8 + .2) * (max(0., u.z) + .15) / (l2 + R * R) * alb * ao * (kind > 1.5 && kind < 2.5 ? mix(2.4, .7, smoothstep(6., 7., p.y)) : 1.)); }`);

  // ---- each picture ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
  const litP = G.program(G.FULL, BASE + LIGHT + `in vec2 uv; out vec4 o; uniform sampler2D glass; uniform vec3 moon; void main() { vec2 l = light((uv - .5) * Q); o = vec4(textureLod(glass, uv, ${Math.log2(WIN / LIT).toFixed(1)}).rgb * (moon * .85 + l.x * 1.9 + l.y * .6), 1.); }`);
  // the air: along the line of sight, wherever the light of a pane crosses it, dust shines
  const airP = G.program(G.FULL, BASE + `in vec2 uv; out vec4 o; uniform highp sampler2D map, lit; uniform vec4 cam; uniform vec2 wh; uniform float time; const int N = ${small ? 12 : 20};
    void main() { vec3 r = vec3((uv * wh - cam.xy) / cam.z, 1.); float z1 = min(D, texture(map, uv).z), z0 = 6., j = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))), dz = (z1 - z0) / float(N); vec3 c = vec3(0.);
      if (dz > 0.) for (int i = 0; i < N; i++) { float z = z0 + (float(i) + j) * dz, away = D - z; vec3 p = vec3(0., EYE, 0.) + r * z; vec2 q = ((LAMP + (p - LAMP) * (LAMP.z - D) / (LAMP.z - z)).xy - vec2(0., CY)) / R; if (p.y > 0. && dot(q, q) < 1.) c += textureLod(lit, q / Q + .5, 2. + away * .1).rgb * exp(-away * .07) * (.4 + 1.2 * vn(p.xy * .8 + vec2(z * .7 + time * .05, time * -.03))); }
      o = vec4(c * dz, 1.); }`);
  const showP = G.program(G.FULL, BASE + LIGHT + `in vec2 uv; out vec4 o; uniform highp sampler2D base, glass, map, lit, air; uniform float seen, breath; uniform vec4 cam; uniform vec2 wh; uniform vec3 moon;
    void main() { vec4 b = texture(base, uv), m = texture(map, uv); vec2 w = (uv * wh - cam.xy) / cam.w; w.y -= (CY - EYE) / R; vec4 p = texture(glass, w / Q + .5, -.4) * smoothstep(D - .6, D - .1, m.z);
      vec2 e = 1. / vec2(textureSize(air, 0)); vec3 dust = (texture(air, uv + e).rgb + texture(air, uv - e).rgb + texture(air, uv + vec2(e.x, -e.y)).rgb + texture(air, uv + vec2(-e.x, e.y)).rgb) * .11;
      vec3 c = b.rgb * (1. + breath) + textureLod(lit, m.xy / Q + .5, .9 + (D - m.z) * .1).rgb * m.w * 3.4;      // what falls straight through the window on floor, piers and carved edges
      c += (textureLod(lit, w / max(1., length(w)) * .33 + .5, 4.5).rgb * .7 + textureLod(lit, vec2(.5), 8.).rgb * .3) * b.a * 30.;      // and what every bright pane sends in all directions
      if (p.a > 0.) { vec2 l = light(w); c += p.rgb * (moon * (.8 + .5 * w.y - .35 * w.x) + l.x * 2.5) + (p.rgb * .6 + .2 * p.a) * l.y * smoothstep(.02, .1, max(p.r, max(p.g, p.b))); }
      o = vec4((c + dust * (1. - .7 * p.a)) * seen, 1.); }`);

  // ---- the lists -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
  const set = (o) => { for (const [k, v] of Object.entries(o)) g.texParameteri(g.TEXTURE_2D, g["TEXTURE_" + k], g[v]); };
  const mip = (n) => { const t = g.createTexture(), b = g.createFramebuffer(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, Math.log2(n) + 1, g.RGBA16F, n, n); set({ MIN_FILTER: "LINEAR_MIPMAP_LINEAR", MAG_FILTER: "LINEAR", WRAP_S: "CLAMP_TO_EDGE", WRAP_T: "CLAMP_TO_EDGE" }); g.bindFramebuffer(g.FRAMEBUFFER, b); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f: b, w: n, h: n }; };
  const soften = (t) => { g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t.t); g.generateMipmap(g.TEXTURE_2D); };
  const lit = mip(LIT), pane = mip(WIN), high = G.target(WIN, WIN), cells = g.createTexture(), data = new Float32Array(12 * 9 * 4), [lev, want, off, hot, pre] = [0, 0, 0, 0, 0].map(() => new Float32Array(108));
  g.bindTexture(g.TEXTURE_2D, cells); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, 12, 9, 0, g.RGBA, g.FLOAT, data); set({ MIN_FILTER: "NEAREST", MAG_FILTER: "NEAREST", WRAP_S: "CLAMP_TO_EDGE", WRAP_T: "CLAMP_TO_EDGE" });
  let W = 0, H = 0, cam = null, C = null, now = null, wait = [], air = null, first = [], jobs = [], carved = false, seen = 0, moon = null, ground = null, breath = 0, gain = 1;
  const free = (s) => { if (s) s.t.forEach((t) => t.free()); }, mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), clear = (p) => p.map((v) => v / Math.max(...p));
  const bind = (u, list) => list.forEach(([name, tex], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, tex); g.uniform1i(u[name], i); });
  const paint = () => { g.bindVertexArray(G.empty); g.drawArrays(g.TRIANGLES, 0, 3); }, onto = (t) => { g.bindFramebuffer(g.FRAMEBUFFER, t.f); g.viewport(0, 0, t.w, t.h); };

  // Never much at once (his screen hangs on the same card): tiles of 128 x 128 points, a few cheap ones or two of the church per picture. Until the new church is ready the old one stays; the later rounds only smooth its edges
  const cut = (list, cost, t, job, done) => { for (let y = 0; y < t.h; y += TILE) for (let x = 0; x < t.w; x += TILE) list.push([cost, () => { g.disable(g.BLEND); onto(t); g.enable(g.SCISSOR_TEST); g.scissor(x, y, TILE, TILE); job(); paint(); g.disable(g.SCISSOR_TEST); g.disable(g.BLEND); if (done && x + TILE >= t.w && y + TILE >= t.h) done(); }]); };
  function work() { for (let left = small ? 1 : 2; left > 0 && (first.length || jobs.length);) { const [cost, job] = (first.length ? first : jobs).shift(); job(); left -= cost; } }
  function planGlass() { first = []; if (!carved) cut(first, 0.25, high, () => relief.use(), () => (carved = true)); cut(first, 0.34, pane, () => { const u = glass.use(); bind(u, [["relief", high.t]]); g.uniform3fv(u.A, C.a); g.uniform3fv(u.B, C.b); g.uniform3fv(u.Cc, C.c); g.uniform3fv(u.Dd, C.d); }, () => soften(pane)); }
  function plan() { // a sketch of half the size stands after half a second; then the whole one, round by round
    if (!C || !W) return; wait.forEach(free); jobs = []; const candle = clear(mix(mix(C.c, C.a, 0.16), C.ink, 0.3)), stone = mix(C.ink, C.c, 0.16), cool = mix(C.b, C.ink, 0.35), make = (w, h) => ({ t: [G.target(w, h), G.target(w, h)], W, H, cam });
    const sketch = make(Math.ceil(W / 2), Math.ceil(H / 2)), whole = make(W, H), show = (s) => () => { free(now); now = s; wait = wait.filter((x) => x !== s); }; wait = [sketch, whole];
    const round = (s, fine, j, done) => { for (const part of [0, 1]) cut(jobs, 1, s.t[part], () => {
      if (j) { g.enable(g.BLEND); g.blendColor(0, 0, 0, 1 / (j + 1)); g.blendFunc(g.CONSTANT_ALPHA, g.ONE_MINUS_CONSTANT_ALPHA); }
      const u = church.use(); bind(u, [["relief", high.t]]); g.uniform1i(u.part, part); g.uniform1f(u.fine, fine); g.uniform3fv(u.stone, stone); g.uniform3fv(u.candle, candle); g.uniform3fv(u.cool, cool); g.uniform4fv(u.cam, s.cam); g.uniform2f(u.jit, [0, 0.4, -0.2, 0.2][j], [0, 0.2, 0.32, -0.32][j]);
    }, part ? done : null); };
    round(sketch, 2, 0, show(sketch)); for (let j = 0; j < ROUNDS; j++) round(whole, 1, j, j ? null : show(whole));
  }

  // which pane: the spoke (circle of fifths) and the ring (octave); and how far beside the middle
  const place = (p) => { const n = Math.max(24, Math.min(131, Math.round(p))); return Math.floor(n / 12 - 2) * 12 + ((n % 12) * 7) % 12; }, beside = (p) => Math.max(-0.5, Math.min(0.5, p - Math.round(p)));

  return {
    size(w, h) {
      W = w; H = h; const U = Math.min(h, w / 1.2), at = 0.071 * U, y = h - 0.385 * U - (h - U) * 0.4; cam = [w / 2, y - 3.2 * at, 20 * at, 4.5 * at]; glow.size(w, h); if (air) air.free(); air = G.target(Math.max(2, w >> 1), Math.max(2, h >> 1)); plan();
    },
    colors(c) { C = {}; for (const k in c) C[k] = kit.rgb(c[k]); moon = mix(C.b, C.ink, 0.72).map((v) => v * 0.125); ground = C.bg.map((v) => v * 0.15); planGlass(); plan(); },
    draw(N) {
      const dt = Math.min(0.05, N.dt || 0); work(); if (!now) return true; seen = Math.min(1, seen + Math.max(dt, 0.008) * 2);
      if (N.jump) { lev.fill(0); hot.fill(0); } want.fill(0); pre.fill(0); let sum = 0, most = 0;
      for (const n of N.on) sum += n.glow; gain += (Math.min(1, Math.sqrt(12 / Math.max(12, sum))) - gain) * (N.jump ? 1 : 1 - Math.exp(-dt * 5));
      for (const n of N.on) { const i = place(n.p), v = n.glow * gain; if (v > want[i]) { want[i] = v; off[i] = beside(n.p); } if (n.age < 0.05) hot[i] = Math.max(hot[i], n.s * gain); }
      if (N.plays) for (const n of N.soon(0.12)) { const i = place(n.p); pre[i] = Math.max(pre[i], (1 - (n.t - N.t) / 0.12) * 0.12 * n.s); if (lev[i] < 0.02) off[i] = beside(n.p); }      // somebody comes with a candle
      const fall = Math.exp(-dt / 0.24), cool = Math.exp(-dt / 0.1);      // glass goes dark a little later than the tone: the echo of the church
      for (let i = 0; i < 108; i++) { lev[i] = Math.max(want[i], pre[i], lev[i] * fall); hot[i] *= cool; most = Math.max(most, lev[i]); data[i * 4] = lev[i]; data[i * 4 + 1] = off[i]; data[i * 4 + 2] = hot[i]; }
      for (const h of N.hits) if (h.band === 0) breath = Math.max(breath, h.s * 0.2); breath *= Math.exp(-dt * 5);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, cells); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, 12, 9, g.RGBA, g.FLOAT, data); g.disable(g.BLEND);
      onto(lit); let u = litP.use(); bind(u, [["cells", cells], ["glass", pane.t]]); g.uniform3fv(u.moon, moon); paint(); soften(lit);
      onto(air); u = airP.use(); bind(u, [["map", now.t[1].t], ["lit", lit.t]]); g.uniform4fv(u.cam, now.cam); g.uniform2f(u.wh, now.W, now.H); g.uniform1f(u.time, kit.still ? 0 : N.t); paint();
      glow.begin(); u = showP.use(); bind(u, [["cells", cells], ["base", now.t[0].t], ["glass", pane.t], ["map", now.t[1].t], ["lit", lit.t], ["air", air.t]]); g.uniform4fv(u.cam, now.cam); g.uniform2f(u.wh, now.W, now.H); g.uniform1f(u.seen, seen); g.uniform1f(u.breath, breath); g.uniform3fv(u.moon, moon); paint();
      glow.end({ glow: 0.55, bg: ground, shade: 1 });
      return first.length > 0 || jobs.length > 0 || seen < 1 || most > 0.004 || breath > 0.004;
    },
    stop() { G.free(); },
  };
} });
