// hall.js: the hall of stone, deep under a mountain. The only light in it is the music.
// Where a note lives: below C3 in the cracks of the floor, the deepest nearest; C3 to B7 on five pairs of pillars, an octave each, from the great near ones away into the depth, twelve signs one above the other, the same sign
// for the same tone in every octave; from C8 up in the crystal veins of the vault, back toward us. Left and right: where it sounds.
// The hall stands still, so it is calculated once how each of 52 lamps lights each point (stone, shadows, haze); a picture only turns the lamps up and down. That calculation is cut into small pieces: one tile of
// 256 x 256 points per picture, never more than about 60 steps per point in one call, so that the graphics card is never held up.
Visual.add({ id: "hall", name: "Hall of stone", make(canvas, kit) {
  const { max, min, exp, floor, sqrt, abs, round, pow } = Math, G = Visual.gl(canvas), { g } = G, light = G.glow(), NOTES = 109, FLOOR = 25, OCT = 5, PIL = 9, LAMPS = 52, LAYERS = LAMPS/4, TEX = g.TEXTURE_2D, AA = kit.small ? 2 : 4, TILE = 256, PX = 128, PZ = 192;
  const fine = g.getExtension("EXT_color_buffer_float") ? g.RGBA32F : (g.getExtension("EXT_color_buffer_half_float"), g.RGBA16F);

  // twelve invented signs, straight strokes only: corners on a grid, 0 to 4 across and 0 to 6 up; "." lifts the chisel
  const SIGNS = "002640.102330 0406464404.2420 2003264320.0343 062446.042244.0040 000222244446.2040 000516364540.2023 06034346.2320.2625 0646004006 0004.2026.4044 40000646422224 2604224426.2220.2040.2141 26050120414526.2224".split(" ");

  // cam: aspect, lens, horizon, eye; dim: width of a pillar, its top, rise of the vault, side wall; pil: inner edge, front, first sign, step; bays, along the hall: half width, rib, start and length of the bay
  const SCENE = `
#define ss smoothstep
uniform vec4 cam, dim, zone, org, pil[9], rune[84]; uniform vec2 px; uniform float deep, zend; uniform int sub; uniform highp sampler2D bays, vault, hit, face, skin;
const vec2 SUB[4] = vec2[4](vec2(-.125, -.375), vec2(.375, -.125), vec2(.125, .375), vec2(-.375, .125));
vec3 ray() { vec2 s = ((gl_FragCoord.xy + org.xy + SUB[sub])/px*2. - 1.)*vec2(cam.x, 1.); return normalize(vec3(s.x, s.y - cam.z, cam.y)); }
vec4 got(sampler2D t) { return texelFetch(t, ivec2(gl_FragCoord.xy - org.zw), 0); }
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
vec2 h2(vec2 p) { return vec2(h1(p), h1(p + 71.7)); }
float no(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f*(3. - 2.*f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
float fb(vec2 p) { return no(p)*.5 + no(p*2.1 + 7.)*.27 + no(p*4.3 + 3.)*.15 + no(p*9.1)*.08; }
// broken stone: x = way to the nearest crack, y = number of the piece
vec2 cell(vec2 p) { vec2 b = floor(p), m, r; float d = 9., e = 9.; for (int i = 0; i < 9; i++) { vec2 c = vec2(i % 3, i/3) - 1., v = c + h2(b + c)*.86 + .07 - fract(p); float q = dot(v, v); if (q < d) { d = q; r = v; m = c; } }
  for (int i = 0; i < 9; i++) { vec2 c = m + vec2(i % 3, i/3) - 1., v = c + h2(b + c)*.86 + .07 - fract(p); if (i != 4) e = min(e, dot(.5*(v + r), normalize(v - r))); } return vec2(e, h1(b + m + 3.3)); }
vec2 slab(vec2 p) { return cell(p*vec2(1.7, 1.15)); }
struct Hit { float t; vec3 n; float m, k; };      // m: 0 floor, 1 front of a pillar, 2 the rest of it, 3 vault, 4 dark wall
// the pillars of one row: shaft, two steps at the foot, two at the head
void row(vec3 o, vec3 d, float x, inout Hit h) { vec3 i = 1. / (d + vec3(equal(d, vec3(0)))*1e-6); float w = dim.x*.5;
  for (int k = 0; k < 9; k++) for (int b = 0; b < 5; b++) { float y0 = b < 3 ? 0. : dim.y - (b < 4 ? .3 : .16), y1 = b == 1 ? .2 : b == 2 ? .1 : dim.y, e = b == 0 ? 0. : b == 1 || b == 3 ? .035 : .075;
    vec3 c = vec3(x*(pil[k].x + w), (y0 + y1)*.5, pil[k].y + deep*.5), r = vec3(w + e, (y1 - y0)*.5, deep*.5 + e), n = i*(o - c), a = abs(i)*r, t1 = -n - a, t2 = -n + a; float N = max(max(t1.x, t1.y), t1.z), F = min(min(t2.x, t2.y), t2.z);
    if (N < F && N > 1e-3 && N < h.t) { h.t = N; h.n = -sign(d)*step(t1.yzx, t1.xyz)*step(t1.zxy, t1.xyz); h.k = float(k); h.m = b == 0 && h.n.z < -.5 ? 1. : 2.; } } }
// a sign: the way from a point to its nearest stroke
vec2 sign_(vec2 q, int k, int i) { if (i < 0 || i > 11) return vec2(9.); float s = pil[k].w, d = 1e3; vec2 z = vec2(dim.x*.135, s*.8), p = (q - vec2((float(i & 1) - .5)*dim.x*.4, pil[k].z + (float(i) + .5)*s))/z, best = vec2(9.);
  for (int j = 0; j < 7; j++) { vec4 l = rune[i*7 + j]; if (l.x < -8.) break; vec2 a = p - l.xy, b = l.zw - l.xy, v = b*clamp(dot(a, b)/dot(b, b), 0., 1.) - a; float e = dot(v, v); if (e < d) { d = e; best = v; } } return best*z; }
// which sign a point on the front of a pillar belongs to; q = the place on it
int seat(vec3 p, int k, out vec2 q) { q = vec2(p.x - sign(p.x)*(pil[k].x + dim.x*.5), p.y); int c = q.x < 0. ? 0 : 1; return clamp(int(floor(((q.y - pil[k].z)/pil[k].w - float(c))*.5 + .25))*2 + c, c, 10 + c); }
float low(float z) { return (zone.x - 1. / z)/(zone.x - zone.y); }
float high(float z) { return (1. / z - zone.z)/(zone.w - zone.z); }
vec2 place(vec3 p, vec3 n, vec4 h) { return h.y == 0. ? p.xz : h.y == 3. ? vec2(p.x*1.2, p.z) : abs(n.z) > .5 ? p.xy + h.z*3.1 : p.zy + 9.; }
vec2 vein(vec3 p) { vec4 b = texelFetch(bays, ivec2(p.z/zend*1024., 0), 0); return vec2(atan(p.x, p.y - dim.y)*7. / b.z + b.z*7., (p.z - b.z)/b.w*3.4/b.z); }
`, START = "vec3 e = vec3(0., cam.w, 0.), d = ray(), n = got(face).xyz; vec4 h = got(hit); vec3 p = e + d*h.x; float al, pt = h.x/(cam.y*px.y*.5); int k = int(h.z); ", SKIN = START + "vec4 s = got(skin); al = s.w; ";

  const OUT = (n) => [0, 1, 2, 3].slice(0, n).map((i) => `layout(location=${i}) out vec4 o${i}; `).join(""), piece = (text) => G.program(G.FULL, SCENE + text);
  // 1. the vault: a barrel with ribs, by feeling along the ray
  const P1 = piece(`out vec4 o; float arch(vec3 p) { vec2 b = texture(bays, vec2(p.z/zend, .5)).xy; return p.y < dim.y ? -1. : length(vec2(p.x/(b.x + dim.x*.62 - b.y*.06), (p.y - dim.y)/(dim.z - b.y*.08))) - 1.; }
void main() { vec3 e = vec3(0., cam.w, 0.), d = ray(); o = vec4(0., 0., 0., 99.); if (d.y <= 0.) return; float a = (dim.y - e.y)/d.y, b = a; bool in_ = false; for (int j = 0; j < 40; j++) { b = a*1.035 + .02; if (arch(e + d*b) > 0.) { in_ = true; break; } a = b; } if (!in_) return;
  for (int j = 0; j < 8; j++) { float m = (a + b)*.5; if (arch(e + d*m) > 0.) b = m; else a = m; } vec3 p = e + d*a; p.y = max(p.y, dim.y + .003); vec2 x = vec2(.002, 0.); float f = arch(p); o = vec4(p.y < dim.y + .004 ? vec3(0, -1, 0) : -normalize(vec3(arch(p + x.xyy) - f, arch(p + x.yxy) - f, arch(p + x.yyx) - f)), a); }`);
  // 2. what the ray meets first
  const P2 = piece(`${OUT(2)}void main() { vec3 e = vec3(0., cam.w, 0.), d = ray(); float x = d.x < 0. ? -1. : 1., t = zend/d.z; Hit h = Hit(dim.w/max(abs(d.x), 1e-5), vec3(-x, 0, 0), 4., 0.); if (t < h.t) { h.t = t; h.n = vec3(0, 0, -1); }
  if (d.y < 0. && -e.y/d.y < h.t) h = Hit(-e.y/d.y, vec3(0, 1, 0), 0., 0.); vec4 v = got(vault); if (v.w < h.t) h = Hit(v.w, v.xyz, v.y < -.999 && e.y + d.y*v.w < dim.y + .01 ? 4. : 3., 0.); row(e, d, x, h); o0 = vec4(h.t, h.m, h.k, x); o1 = vec4(h.n, 0.); }`);
  // 3. the stone itself: strokes of the chisel over the waves of the rock, worn edges, the grooves of the signs, the flags of the floor, the gate at the end; darker where little light can come
  const P3 = piece(`out vec4 o; float hew(vec2 p, float m) { if (m == 0.) return fb(p*5.)*.05; vec2 q = mat2(.82, .57, -.57, .82)*p; return no(vec2(q.x*46., q.y*7.))*.01 + no(vec2(q.x*21. + 5., q.y*4.))*.016 + fb(p*3.)*.06 + no(p*90.)*.003; }
void main() { ${START} vec2 c = place(p, n, h), i = vec2(.004, 0.); vec3 N = n; float a = hew(c, h.y), x = (hew(c + i, h.y) - a)/i.x, y = (hew(c + i.yx, h.y) - a)/i.x; al = .42 + .5*fb(c*2.3 + 4.) + .22*(no(c*31.) - .5);
  if (h.y == 0.) { vec2 f = slab(c); n = normalize(vec3(-x*.25 + (f.y - .5)*.035, 1., -y*.25 + (fract(f.y*7.) - .5)*.035)); al *= .6*(.8 + .3*f.y)*ss(0., .03, f.x);
    for (int k = 0; k < 9; k++) { vec2 b = vec2(dim.x, deep)*.5, q = abs(vec2(abs(p.x), p.z) - pil[k].xy - b) - b - .07; al *= 1. - .6*exp(-max(length(max(q, 0.)) + min(max(q.x, q.y), 0.), 0.)*9.); } }
  else { vec3 u = abs(n.z) > .5 || h.y == 3. ? vec3(1, 0, 0) : vec3(0, 0, 1), v = h.y == 3. ? vec3(0, 0, 1) : vec3(0, 1, 0); n = normalize(n - (u*x + v*y)*.75);
    if (h.y == 4.) { al *= .5; if (N.z < -.5) { float q = abs(p.x), f = max(q - .24, (q*.9 + p.y - 1.75)*.74); al *= f < 0. ? .5 + step(q, .006)*1.5 + 1.6*step(abs(f + .05), .008) : .7 + .9*step(fract(f*11.), .35)*step(f, .36); } }
    if (h.y == 1. || h.y == 2.) { vec2 b = vec2(dim.x, deep)*.5, f = vec2(p.x - h.w*(pil[k].x + b.x), p.z - pil[k].y - b.y), w = ss(b - .008 - .022*no(p.yy*vec2(9., 3.) + h.z), b, abs(f))*sign(f)*1.1; if (abs(N.y) < .5) n = normalize(n + (abs(N.z) > .5 ? vec3(w.x, 0, 0) : vec3(0, 0, w.y)));
      if (h.y == 1. && k < 5) { vec2 q; int s = seat(p, k, q); vec2 v = sign_(q, k, s); float l = length(v), w = max(dim.x*.024, pt*.75), g = ss(w*1.25, w*.7, l); al *= (1. - .8*g)*(1. - .6*ss(.012, .004, abs(abs(q.x) - dim.x*.44))); n = normalize(n - vec3(v/max(l, 1e-4), 0.)*ss(w*2., w, l)*(1. - g)*.6); } }
    if (h.y < 3.) al *= (1. - .5*exp(-p.y*6.))*(1. - .55*exp(-max(dim.y - p.y, 0.)*5.)); }
  o = vec4(n, al); }`);
  // 4. how much of 16 lamps arrives there: straight (with the shadows of the plan), from the walls, and through the haze. Kept as roots: more steps in the dark
  const P4 = piece(`${OUT(4)}uniform highp sampler2DArray plan; uniform int first, count; uniform vec4 at[16]; uniform vec3 big[16];
void main() { ${SKIN} vec4 sum[4]; for (int i = 0; i < 4; i++) sum[i] = vec4(0); vec3 off = vec3(SUB[sub].x*2., float(sub)*.5 - .75, SUB[sub].y*2.);
  for (int l = 0; l < 16; l++) { if (l >= count) break; vec4 L = at[l]; float T;
    if (L.w > 8.) T = al*(.35 + .65*clamp(dot(s.xyz, normalize(vec3(-p.x*1.3, 1.1, -.45))), 0., 1.))*exp(-h.x*.2)*(h.y == 3. ? .5 : 1.)*.5;
    else { vec3 v = L.xyz + big[l]*off - p; float r = dot(v, v); v /= sqrt(r); float c = max(dot(s.xyz, v), 0.)*step(-.02, dot(n, v)), m = L.w < 1. ? max(v.z, 0.) : L.w < 2. ? max(-v.y, 0.)*.8 + .2 : L.w < 3. ? max(v.y, 0.)*.8 + .2 : 1.;
      T = c*m*texture(plan, vec3(p.x/dim.w*.5 + .5, p.z/zend, float(first + (l >> 2))))[l & 3]/(r + .05); vec3 u = (L.w < 1. ? vec3(L.x*.5, L.y*.8 + .1, L.z - .45) : L.xyz) - p; float q = dot(u, u); T = al*(T + (L.w < 1. ? .16 : .05)*(max(dot(s.xyz, u/sqrt(q)), 0.)*.8 + .2)/(q + .25));
      vec3 w = L.xyz - e; float b = dot(w, d), y = sqrt(max(dot(w, w) - b*b, 0.) + .02); T += (atan((h.x - b)/y) + atan(b/y))/y*.005; }
    sum[l >> 2][l & 3] = T; }
  o0 = sqrt(sum[0]*.25); o1 = sqrt(sum[1]*.25); o2 = sqrt(sum[2]*.25); o3 = sqrt(sum[3]*.25); }`);
  // 5. the signs, cracks and veins, and their light close around them (own sign, the next, the one before); the channels that fill with fire
  const P5 = piece(`${OUT(2)}float line(float d, float w) { return ss(w, -w*.2, d); }
void main() { ${SKIN} vec4 o = vec4(0); float f = 0.;
  if (h.y == 1. && k < 5) { vec2 q; int i = seat(p, k, q); float w = max(dim.x*.024, pt*.75);
    for (int a = 0; a < 3; a++) { vec2 v = sign_(q, k, a == 0 ? i : a == 1 ? i + 1 : i - 1); float l = length(v), t = max(l - w, 0.)/pil[k].w, b = (.8*exp(-t*4.) + .26*exp(-t*1.2))*(.55 + 1.1*clamp(dot(s.xy, v/max(l, 1e-4)), -.4, 1.))*al; if (a == 0) { o.x = line(l - w, pt*.7)*(.62 + .38*ss(w, 0., l)); o.y = b; } else if (a == 1) o.z = b; else o.w = b; }
    float c = abs(abs(q.x) - dim.x*.44); vec2 cr = cell(q*vec2(7., 3.2) + h.z*5.); f = line(c - max(.007, pt*.5), pt*.8) + exp(-c*45.)*.16*al + (line(cr.x - .012, pt*3.)*.6 + exp(-cr.x*14.)*.16)*ss(.4, .7, no(q*4. + h.z*9.)); f *= ss(1.01, .97, (q.y - .1)/(pil[k].z + pil[k].w*13. - .1)); }
  if (h.y == 0.) { vec2 q = p.xz; float c = slab(q).x/1.4 + (no(q*14.) - .5)*.035, b = cell(q*vec2(5., 3.6) + 3.).x/4.2 + .006 + (no(q*9. + 4.) - .5)*.03, w = max(.012, pt*.6), a = min(max(c, 0.), max(b, 0.)*2.); o.x = line(c - w, pt*.9) + .55*line(b - w*.3, pt); o.y = (.6*exp(-a*14.) + .35*exp(-a*4.))*al; o *= ss(1.12, 1., low(p.z)); }
  if (h.y == 3.) { vec2 v = vein(p), q = v + (vec2(no(v*3.), no(v*3. + 9.)) - .5)*.5, a = cell(q), b = cell(q*5.5 + 5.); float K = 7. / texelFetch(bays, ivec2(p.z/zend*1024., 0), 0).z, w = pt/dim.z*K, c = a.x, i = b.x/5.5, r = ss(.3, .65, no(v*1.3 + 2.));
    o.x = line(c - w*.35, w)*(.25 + .75*r) + .4*line(i - w*.1, w)*r*ss(.3, .05, c) + step(.7, b.y)*ss(.13, .02, c)*ss(0., w*1.2, i)*(.15 + 3.*(b.y - .7)); o.y = .22*exp(-c*9.)*(.3 + .7*r)*al; o *= ss(-.1, .04, high(p.z)); }
  o0 = vec4(o.x, sqrt(o.yzw*.5)); o1 = vec4(f); }`);
  // 6. whose note it is, and what the polished floor mirrors there
  const P6 = piece(`${OUT(2)}void main() { ${SKIN} float x = p.x < 0. ? .25 : .75, y = ss(-.6, .6, p.x/pil[0].x)*.5 + .25; o0 = o1 = vec4(0);
  if (h.y == 1. && k < 5) { vec2 q; int i = seat(p, k, q); o0 = vec4(25 + k*12 + i, clamp((q.y - .1)/(pil[k].z + pil[k].w*13. - .1), 0., 1.2), 1. + h.z, x); }
  if (h.y == 3.) o0 = vec4(clamp(85. + high(p.z)*23. + (no(vein(p)*.8) - .5)*1.5, 85., 108.), 0., 11., y);
  if (h.y == 0.) { o0 = vec4(clamp(clamp(low(p.z), 0., 1.05)*24. + (no(p.xz*vec2(2.2, 1.6)) - .5)*2.4, 0., 24.), 0., 10., y); vec3 r = reflect(d, normalize(vec3(s.x*.5, 1., s.z*.5))); r.y = abs(r.y); Hit k = Hit(min(dim.w/max(abs(r.x), 1e-5), zend/r.z), vec3(0), 4., 0.); row(p + vec3(0, .002, 0), r, sign(p.x), k); vec3 q = p + r*k.t;
    o1 = vec4(vec2(cam.y*q.x/q.z/cam.x, cam.y*(q.y - cam.w)/q.z + cam.z)*.5 + .5, (.18 + .8*pow(1. - abs(d.y), 9.))*(.55 + .7*no(p.xz*3.))*ss(.01, .04, slab(p.xz).x), 0.); } }`);
  // before all that: the shadows, seen from above. The pillars stand upright, so a small plan of the hall per lamp is enough
  const P0 = piece(`in vec2 uv; out vec4 o; uniform vec4 at[4]; uniform vec3 big[4]; uniform vec2 off; void main() { vec2 a = vec2((uv.x*2. - 1.)*dim.w, uv.y*zend), w = vec2(dim.x, deep)*.5; vec4 v = vec4(1.);
  for (int l = 0; l < 4; l++) { vec2 d = at[l].xz + big[l].xz*off - a, i = 1. / (d + vec2(equal(d, vec2(0)))*1e-6); for (int k = 0; k < 16; k++) { vec4 q = pil[k >> 1]; vec2 c = a - vec2(((k & 1) == 0 ? -1. : 1.)*(q.x + w.x), q.y + w.y), n = i*c, r = abs(i)*(w - .004); if (all(lessThan(abs(c), w + .01))) continue; vec2 t1 = -n - r, t2 = -n + r; v[l] *= 1. - ss(0., .05, min(min(t2.x, t2.y), 1.) - max(max(t1.x, t1.y), 0.)); } } o = v; }`);

  // each picture: the lamps times what is kept, and the glowing signs, cracks and veins themselves
  const show = G.program(G.FULL, `out vec4 o; uniform highp sampler2DArray lamps; uniform highp sampler2D near, more, who, notes; uniform vec3 E[${LAMPS}], full[10]; uniform float fill[10], seen;
void main() { ivec2 q = ivec2(gl_FragCoord.xy); vec3 c = vec3(0); for (int i = 0; i < ${LAYERS}; i++) { vec4 t = texelFetch(lamps, ivec3(q, i), 0); t *= t; c += E[i*4]*t.x + E[i*4 + 1]*t.y + E[i*4 + 2]*t.z + E[i*4 + 3]*t.w; } c *= 4.;
  vec4 a = texelFetch(near, q, 0), w = texelFetch(who, q, 0); a.yzw *= a.yzw*2.; if (w.z > .5) { vec2 x = vec2((w.x + .5)/${NOTES}., w.w), y = vec2(1. / ${NOTES}., 0.); c += texture(notes, x).rgb*(a.x*1.5 + a.y);
    if (w.z < 9.) { c += texture(notes, x + y).rgb*a.z + texture(notes, x - y).rgb*a.w; int k = int(w.z - .5)*2 + (w.w > .5 ? 1 : 0); c += full[k]*texelFetch(more, q, 0).x*smoothstep(0., .16, fill[k]*1.25 - w.y); } }
  o = vec4(c*seen, 1.); }`);
  const mirror = G.program(G.FULL, `in vec2 uv; out vec4 o; uniform highp sampler2D a, who, glass; void main() { ivec2 q = ivec2(uv*vec2(textureSize(a, 0))); vec3 c = texture(a, uv).rgb; if (texelFetch(who, q, 0).z == 10.) { vec4 m = texelFetch(glass, q, 0); vec3 r = vec3(0); float s = max(m.y - uv.y, 0.)*.06;
  for (int i = -2; i <= 2; i++) r += texture(a, m.xy + vec2(0., float(i)*s)).rgb*(i == 0 ? .3 : i*i == 1 ? .22 : .13); c += min(r, 3.)*m.z*smoothstep(1., .9, m.y); } o = vec4(c, 1.); }`);
  const UNIT = { bays: 0, vault: 1, hit: 2, face: 3, skin: 4, plan: 5, lamps: 6, near: 7, more: 8, who: 9, glass: 10, notes: 11, a: 12 }, once = [P0, P1, P2, P3, P4, P5, P6];
  let named = false; const name = () => { if (named) return; named = true; for (const p of [...once, show, mirror]) { const u = p.use(); for (const k in UNIT) if (u[k]) g.uniform1i(u[k], UNIT[k]); } };      // (not in make: the first use() waits until Windows has translated a program)

  function tex(kind, w, h, smooth, layers) { const to = layers ? g.TEXTURE_2D_ARRAY : TEX, t = g.createTexture(), f = smooth ? g.LINEAR : g.NEAREST; g.activeTexture(g.TEXTURE0); g.bindTexture(to, t); if (layers) g.texStorage3D(to, 1, kind, w, h, layers); else g.texStorage2D(to, 1, kind, w, h); for (const n of ["MIN_FILTER", "MAG_FILTER", "WRAP_S", "WRAP_T"]) g.texParameteri(to, g["TEXTURE_" + n], n[4] === "_" ? g.CLAMP_TO_EDGE : f); return { t, to }; }
  const bind = () => { for (const n in UNIT) { g.activeTexture(g.TEXTURE0 + UNIT[n]); g.bindTexture(K[n].to, K[n].t); } };
  // draw into these textures: [texture, layer]
  function into(...list) { g.bindFramebuffer(g.FRAMEBUFFER, frame); for (let i = 0; i < 4; i++) { const [x, layer] = list[i] || [], at = g.COLOR_ATTACHMENT0 + i; if (x && layer >= 0) g.framebufferTextureLayer(g.FRAMEBUFFER, at, x.t, 0, layer); else g.framebufferTexture2D(g.FRAMEBUFFER, at, TEX, x ? x.t : null, 0); } g.drawBuffers(list.map((x, i) => g.COLOR_ATTACHMENT0 + i)); }

  const heat = new Float32Array(NOTES*2), want = new Float32Array(NOTES*2), data = new Float32Array(NOTES*8), E = new Float32Array(LAMPS*3), full = new Float32Array(30), fill = new Float32Array(10), sum = new Float32Array(10), echo = new Float32Array(8), rgb = [0, 0, 0];
  const strokes = new Float32Array(84*4).fill(-9); SIGNS.forEach((s, i) => { let n = i*7; for (const line of s.split(".")) for (let k = 0; k + 3 < line.length; k += 2) strokes.set([line[k]/2 - 1, line[k + 1]/3 - 1, line[k + 2]/2 - 1, line[k + 3]/3 - 1], 4*n++); });
  const frame = g.createFramebuffer(), notes = tex(g.RGBA16F, NOTES, 2, true), S = {}; for (const n of ["vault", "hit", "face", "skin"]) S[n] = tex(fine, TILE, TILE);
  let W = 1, H = 1, K = null, iron = [], ore = [], ground = [0, 0, 0], ink = [1, 1, 1], live = 0, eyes = 1, since = 0;

  // the plan of the hall for this shape of picture, the lamps, and the list of the small pieces of work
  function build() {
    if (K) for (const n of ["bays", "plan", "lamps", "near", "more", "who", "glass", "a"]) g.deleteTexture(K[n].t);
    const A = W/H, lens = 1.5, hor = -.42, eye = .44, z0 = 1.5, w = (.21 + .055*A)*min(1, A/1.5), deep = w*.55, a0 = (.95*A*z0)/lens - w, end = .16*sqrt(A), top = 2.05, roof = .92;
    const Z = [z0]; for (let k = 1; k < PIL; k++) Z.push(Z[k - 1] + .34*(k < OCT ? 1 + .07*k : 1.3 + .3*(k - OCT))); const a4 = (end*Z[4])/lens, slope = (a0 - a4)/(Z[4] - z0), a = Z.map((z) => max(a0 - slope*(z - z0), a4));      // the rows draw together, so that each pillar shows its face beside the one before it
    const pil = new Float32Array(PIL*4), first = .3, step = [], zend = Z[8] + 1.5; for (let k = 0; k < PIL; k++) { step[k] = (min(top - .33, eye + ((.93 - hor)*Z[k])/lens) - first)/13; pil.set([a[k], Z[k], first, step[k]], k*4); }
    const bays = new Float32Array(4096); for (let i = 0; i < 1024; i++) { const z = ((i + .5)/1024)*zend; let k = -1, rib = 0; while (k < 8 && Z[k + 1] < z) k++; for (const q of Z) rib = max(rib, min(1, max(0, 1 - (abs(z - q - deep/2) - deep*.36)/.02))); bays.set([max(a0 - slope*(z - z0), a4), rib, k < 0 ? 1 : Z[k], k < 0 ? 1 : (Z[k + 1] || zend) - Z[k]], i*4); }
    const at = new Float32Array(LAMPS*4), big = new Float32Array(LAMPS*3), near = (lens*eye)/(1 + hor), far = Z[4]*1.25, crown = ((top + roof*.7 - eye)*lens)/(1 - hor), ends = [1/near, 1/far, 1/Z[6], 1/crown]; let n = 0; const lamp = (x, y, z, kind, bx, by, bz) => { at.set([x, y, z, kind], n*4); big.set([bx, by, bz], n++ * 3); };
    for (let k = 0; k < OCT; k++) for (const s of [-1, 1]) for (let j = 0; j < 3; j++) lamp(s*(a[k] + w/2), first + (j*4 + 2)*step[k], Z[k] - .03, 0, w*.4, step[k]*2, 0);
    for (let j = 0; j < 3; j++) for (const s of [-1, 1]) { const z = 1/(ends[0] + ((ends[1] - ends[0])*(j + .5))/3); lamp(s*.3*a0, .02, z, 1, a0*.3, 0, z*.12); }
    for (let j = 0; j < 3; j++) for (const s of [-1, 1]) lamp(s*.35*a0, top + roof*.62, 1/(ends[2] + ((ends[3] - ends[2])*(j + .5))/3), 2, .2, 0, .2);
    for (let j = 0; j < 8; j++) lamp(0, 1.1, (Z[j] + Z[j + 1])/2 + deep/2, 3, .05, .6, .1);
    lamp(0, 0, 0, 9, 0, 0, 0); lamp(0, -50, 0, 3, 0, 0, 0);
    K = { ...S, notes, bays: tex(g.RGBA16F, 1024, 1, true), plan: tex(g.RGBA8, PX, PZ, true, LAYERS), lamps: tex(g.RGBA8, W, H, false, LAYERS), near: tex(g.RGBA8, W, H), more: tex(g.RGBA8, W, H), who: tex(g.RGBA16F, W, H), glass: tex(g.RGBA16F, W, H), a: tex(g.RGBA16F, W, H, true), at, big, work: [], tiles: 0, seen: 0 };
    g.bindTexture(TEX, K.bays.t); g.texSubImage2D(TEX, 0, 0, 0, 1024, 1, g.RGBA, g.FLOAT, bays);
    for (const p of once) { const u = p.use(); g.uniform4f(u.cam, A, lens, hor, eye); g.uniform4f(u.dim, w, top, roof, a0 + w + .9); g.uniform4fv(u.zone, ends); g.uniform4fv(u.pil, pil); g.uniform4fv(u.rune, strokes); g.uniform2f(u.px, W, H); g.uniform1f(u.deep, deep); g.uniform1f(u.zend, zend); }
    for (let i = 0; i < 4; i++) for (let k = 0; k < LAYERS; k++) K.work.push(() => shadow(k, i));
    for (let j = 0; j < AA; j++) for (let y = 0; y < H; y += TILE) for (let x = 0; x < W; x += TILE) { K.work.push(() => tile(x, y, j)); if (!j) K.tiles++; }
    K.done = 0;
  }
  const average = (j) => { if (j) { g.enable(g.BLEND); g.blendFunc(g.CONSTANT_ALPHA, g.ONE_MINUS_CONSTANT_ALPHA); g.blendColor(0, 0, 0, 1/(j + 1)); } else g.disable(g.BLEND); }, paint = () => g.drawArrays(g.TRIANGLES, 0, 3);
  function shadow(k, i) { into([K.plan, k]); average(i); g.viewport(0, 0, PX, PZ); const u = P0.use(); g.uniform4fv(u.at, K.at.subarray(k*16, k*16 + 16)); g.uniform3fv(u.big, K.big.subarray(k*12, k*12 + 12)); g.uniform2f(u.off, [-.75, -.25, .25, .75][i], [.25, -.75, .75, -.25][i]); paint(); }
  function tile(x, y, j) {
    const w = min(TILE, W - x), h = min(TILE, H - y), use = (p, own) => { const u = p.use(); g.uniform1i(u.sub, j); g.uniform4f(u.org, own ? x : 0, own ? y : 0, own ? 0 : x, own ? 0 : y); return u; };
    g.disable(g.BLEND); g.viewport(0, 0, w, h); into([K.vault]); use(P1, 1); paint(); into([K.hit], [K.face]); use(P2, 1); paint(); into([K.skin]); use(P3, 1); paint();
    g.viewport(0, 0, W, H); g.enable(g.SCISSOR_TEST); g.scissor(x, y, w, h); if (!j) { into([K.who], [K.glass]); use(P6); paint(); } average(j); into([K.near], [K.more]); use(P5); paint();
    for (let i = 0; i < LAYERS; i += 4) { const n = min(4, LAYERS - i), l = []; for (let q = 0; q < n; q++) l.push([K.lamps, i + q]); into(...l); const u = use(P4); g.uniform1i(u.first, i); g.uniform1i(u.count, n*4); g.uniform4fv(u.at, K.at.subarray(i*16, (i + n)*16)); g.uniform3fv(u.big, K.big.subarray(i*12, (i + n)*12)); paint(); }
    g.disable(g.SCISSOR_TEST);
  }

  // the colour of hot iron: dark red, orange, gold, nearly white; the light grows much faster than the heat
  function shine(ramp, h) { let i = 1; while (i < ramp.length - 1 && ramp[i][0] < h) i++; const a = ramp[i - 1], b = ramp[i], m = min(1, max(0, (h - a[0])/(b[0] - a[0]))), l = 2.3*pow(h, 2.3); for (let c = 0; c < 3; c++) rgb[c] = (a[1][c] + (b[1][c] - a[1][c])*m)*l; return rgb; }
  const part = (x) => max(0, min(1, x));

  return {
    size(w, h) { const q = min(1, sqrt((kit.small ? 6e5 : 1.2e6)/(w*h))); W = round(w*q); H = round(h*q); light.size(w, h); name(); build(); },      // (a very large picture is calculated a little smaller)
    colors(c) { const [a, b, o, d] = [c.a, c.b, c.c, c.d].map(kit.rgb), mix = (x, y, m) => x.map((v, i) => v + (y[i] - v)*m), black = [0, 0, 0], blue = o.map((v) => v ** 2.2*1.6); ground = kit.rgb(c.bg); ink = kit.rgb(c.ink);
      iron = [[0, mix(black, d, .7)], [.22, d], [.46, mix(d, a, .85)], [.7, mix(a, b, .55)], [1, mix(b, ink, .55)]]; ore = [[0, mix(black, blue, .7)], [.5, blue], [.75, o], [1, mix(o, ink, .6)]]; },
    draw(now) {
      if (g.isContextLost()) return false; const dt = min(now.dt, .1); let busy = false; if (now.jump) { heat.fill(0); fill.fill(0); since = now.t - .05; }
      g.bindVertexArray(G.empty); bind(); for (let n = K.done < LAYERS*4 ? 8 : 1; n && K.done < K.work.length; n--) K.work[K.done++](); if (K.done < K.work.length || K.seen < 1) busy = true; if (K.done >= LAYERS*4 + K.tiles) K.seen = min(1, K.seen + dt*2.5);
      want.fill(0); sum.fill(0); E.fill(0); data.fill(0);
      for (const n of now.on) { const i = max(0, min(NOTES - 1, round(n.p) - 23)); want[i] = max(want[i], n.glow*part(1 - n.side*2.2)); want[i + NOTES] = max(want[i + NOTES], n.glow*part(1 + n.side*2.2)); }
      for (let i = 0; i < NOTES*2; i++) {      // struck at once; cools like iron: fast while it is white, slowly when it is dark red
        const s = i < NOTES ? 0 : 1, k = i - s*NOTES, sign = k >= FLOOR && k < 85, deep = k < FLOOR; let h = heat[i]; h -= dt*(3.2*h*h*h + (now.plays ? .5 + .7*(k/NOTES) : 1.1)*h); if (want[i] > h) h += (want[i] - h)*(1 - exp(-dt/.012)); if (h < .02) h = 0; heat[i] = h;
        let l, m; if (sign) { const o = floor((k - FLOOR)/12)*2 + s; l = o*3 + floor(((k - FLOOR) % 12)/4); m = .06 + .14*fill[o]; sum[o] += want[i]; } else if (deep) { l = 30 + min(2, floor((k/FLOOR)*3))*2 + s; m = .7; } else { l = 36 + min(2, floor((k - 85)/8))*2 + s; m = .09; }
        if (!h) continue; busy = true; shine(sign || deep ? iron : ore, h); for (let c = 0; c < 3; c++) E[l*3 + c] += rgb[c]*m;
        const lo = sign ? k : max(k - 4, deep ? 0 : 85), hi = sign ? k : min(k + 4, deep ? FLOOR - 1 : NOTES - 1); for (let j = lo; j <= hi; j++) { const v = sign ? 1 : exp(-(j - k)*(j - k)*(deep ? .22 : .9))*(deep ? 1.6 : 1.3); for (let c = 0; c < 3; c++) data[(j + s*NOTES)*4 + c] += rgb[c]*v; }      // cracks and veins glow a little beyond their note
      }
      for (let k = 0; k < 10; k++) {      // held chords: the pillar slowly fills with fire
        const to = part((sum[k] - .35)/2); fill[k] += (to - fill[k])*(1 - exp(-dt/(to > fill[k] ? 1.5 : 1.1))); if (fill[k] < .004) fill[k] = 0; else busy = true; shine(iron, .18 + .62*fill[k]); for (let c = 0; c < 3; c++) { full[k*3 + c] = rgb[c]*eyes; for (let j = 0; j < 3; j++) E[(k*3 + j)*3 + c] += rgb[c]*fill[k]*.32*part(fill[k]*3.6 - j); }
      }
      live += ((now.plays ? 1 : 0) - live)*(1 - exp(-dt/.5)); if (live > .01) busy = true; echo.fill(0);      // the echo walks away from pillar to pillar
      for (const n of now.recent(3.5)) { const k = max(0, floor((n.p - 48)/12)); if (k > 4 || n.t < since) continue; for (let j = k; j < 8; j++) { const t = now.t - n.t - (kit.still ? 0 : .14*(j - k + 1)); if (t > 0) echo[j] += (.2 + .8*n.s)*min(1, n.d*3)*(1 - exp(-t*9))*exp(-t*2)*pow(.86, j - k); } }
      shine(iron, .4); const rest = 3.6 + now.loud*1.4; for (let c = 0; c < 3; c++) { for (let j = 0; j < 8; j++) E[(42 + j)*3 + c] = rgb[c]*echo[j]*live*.1; E[150 + c] = (ground[c]*1.2 + ore[1][1][c]*.06 + ink[c]*.02)*rest; }

      let all = 0; for (let l = 0; l < 50; l++) all += E[l*3]; eyes += ((all > 3 ? (3 + 3.5*(1 - exp((3 - all)/3.5)))/all : 1) - eyes)*(1 - exp(-dt/.25)); for (let l = 0; l < 150; l++) E[l] *= eyes;      // very much light at once: the eyes adapt, as in a real hall
      g.activeTexture(g.TEXTURE0 + UNIT.notes); g.texSubImage2D(TEX, 0, 0, 0, NOTES, 2, g.RGBA, g.FLOAT, data);
      g.disable(g.BLEND); g.viewport(0, 0, W, H); into([K.a]); let u = show.use(); g.uniform3fv(u.E, E); g.uniform3fv(u.full, full); g.uniform1fv(u.fill, fill); g.uniform1f(u.seen, K.seen); paint();
      light.begin(); mirror.use(); bind(); g.bindVertexArray(G.empty); paint(); light.end({ glow: .9, bg: [0, 0, 0], shade: .8 });
      return busy;
    },
    stop() { G.free(); },
  };
} });
