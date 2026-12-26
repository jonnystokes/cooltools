// flight.js: the night flight. We fly high over an endless sea. Every note comes out of the distance as a light on its own lane (low notes left, high notes right, one lane per half tone; as long as the note
// lasts), reaches the fine line in front of us at the very moment it is heard, burns there, throws its path of light on the water and passes under us. The sky remembers: the nearest curtain of the aurora
// glows with what has just been heard, each farther one with what was before; the light wanders from curtain to curtain into the distance. Every curtain stands over the same lanes.
// The world: X to the right, Y up from the horizon, both in heights of the picture; z = distance in SECONDS (the line is at z = a), so a light that is t seconds away is drawn at z = a + t.
Visual.add({ id: "flight", name: "Night flight", make(canvas, kit) {
  const G = Visual.gl(canvas), { g } = G, light = G.glow(), small = !!kit.small, still = !!kit.still;
  const MID = 77, AHEAD = 7.5, SEG = 240, ARCS = 5, MOST = 1400, LOOKS = small ? 2 : 4;           // pitch in the middle of the picture; seconds one can see ahead; half tones x 2 of a curtain; curtains; looks into the mirror per point of the sea
  const HOR = 0.595, LINE = 0.375, BEND = 0.016, FOC = 0.95;                 // the horizon (from below), the line under it, how round the earth is, the lens
  let W = 1, H = 1, PX = 1, half = null, back = null, stale = true, C = null, lane = 0.01, a = 1.8;

  // ---------- shaders ----------
  const WORLD = `
    uniform vec4 V, Q; uniform vec3 ca, cb, cc, cd;                        // V: width, height, points per pixel, lane width at the line; Q: a, moment on the sea, how alive, loudness
    const float HOR = ${HOR}, LINE = ${LINE}, BEND = ${BEND}, FOC = ${FOC}, MID = ${MID}.;
    vec3 tone(float p) { return mix(mix(mix(cd, cb, smoothstep(34., 56., p)), ca, smoothstep(58., 82., p)), cc, smoothstep(92., 116., p)); }
    vec4 put(float X, float Y) { return vec4(X * 2. * V.y / V.x, (HOR + Y - BEND * X * X) * 2. - 1., 0., 1.); }
    float wide(float p) { return mix(.40, .20, smoothstep(30., 100., p)); }`;
  const SEEN = "vec2 S = vec2((gl_FragCoord.x - .5 * V.x) / V.y, gl_FragCoord.y / V.y - HOR); S.y += BEND * S.x * S.x;";

  // the sky that never changes: air glow, a far galaxy, stars. Painted once per size
  const backP = G.program(G.FULL, WORLD + `in vec2 uv; out vec4 o; uniform float few;
    float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
    float fbm(vec2 p) { float s = 0., k = .5; for (int i = 0; i < 6; i++) { s += k * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; k *= .5; } return s; }
    void main() { ${SEEN} vec3 c = vec3(0.); vec2 q = mat2(.90, .43, -.43, .90) * (S - vec2(.16, .23)), w = q + .05 * vec2(fbm(q * 6. + 1.), fbm(q * 6. + 8.));       // the galaxy lies across the sky, with its bright heart and the dark dust in front of it
      float band = exp(-q.y * q.y * 70.) * (.30 + .9 * exp(-q.x * q.x * 7.)), f = fbm(w * vec2(6., 11.) + 2.), dust = smoothstep(.40, .60, fbm(w * vec2(8., 21.) + 9.)) * exp(-pow(q.y + .012, 2.) * 330.), heart = exp(-dot(q * vec2(1., 2.3), q * vec2(1., 2.3)) * 34.);
      c += band * (.25 + 1.6 * f * f) * (1. - dust * .88) * mix(mix(cb, ca, .35), mix(cd, cc, .55), heart * .75 + .15 * f) * .40;
      for (int k = 0; k < 4; k++) { float cell = (k == 0 ? 74. : k == 1 ? 31. : k == 2 ? 15. : 7.5) * V.z * few; vec2 g = gl_FragCoord.xy / cell + float(k) * 17.3, i = floor(g), r = vec2(h(i + .7), h(i + 5.1)); float m = h(i + 9.3), d = length((g - i - .2 - .6 * r) * cell) / V.z, big = h(i + 2.2);
        float on = step(k == 0 ? .45 : k == 1 ? .55 : k == 2 ? .80 - .5 * band : 1. - .75 * band * (1. - dust) * f, m), b = k == 0 ? .5 + 1.1 * big * big : k == 1 ? .12 + .5 * big * big : k == 2 ? .20 * big + .05 : .16 * big + .03; vec3 tint = mix(vec3(1.), h(i + 3.3) > .45 ? ca : h(i + 3.3) > .2 ? cc : cd, .5);
        c += on * b * (exp(-d * d * (k == 0 ? 1.3 : 2.2)) + (k == 0 ? .05 * exp(-d * .55) : 0.)) * tint * smoothstep(.01, .14, S.y); }
      o = vec4(c * step(0., S.y), 1.); }`);

  // the curtains of the aurora: one wall of light each, folded in depth; seen along a fold it shines more, as a real one does
  const arcP = G.program(WORLD + `uniform highp sampler2D mem; uniform float sway; out float v, e, bright;
    vec2 plan(float u, float k) { float w = sway * (.8 + .1 * k); return vec2((mix(17., 137., u) - MID) * V.w + .035 * sin(u * 17. + k * 2.6 + w) , (1. + k * .42 + k * k * .07) * (1. + .13 * sin(u * 7.5 + k * 1.9 + w * .6) + .06 * sin(u * 19. - k * 3.1 - w))); }
    void main() { float k = float(gl_InstanceID); int i = gl_VertexID >> 1; float u = float(i) / ${SEG}.; v = float(gl_VertexID & 1); e = texelFetch(mem, ivec2(i, gl_InstanceID), 0).r;
      vec2 q = plan(u, k), t = normalize(plan(u + .004, k) - plan(u - .004, k)), s = normalize(vec2(q.x, q.y * FOC)); bright = min(1. / max(.2, abs(t.x * s.y - t.y * s.x)), 2.6) * (1. - .09 * k);
      float foot = .235, tall = .13 + .5 * e / (.6 + e); gl_Position = put(q.x / mix(1., q.y, .55), (foot + v * tall) / q.y); }`,
    WORLD + `in float v, e, bright; out vec4 o; void main() { float k = smoothstep(0., .07, v) * (exp(-v * 4.4) + .30 * exp(-v * 1.5)) * smoothstep(1., .6, v); vec3 c = mix(mix(ca, cb, smoothstep(.05, .34, v)), cd, smoothstep(.28, .75, v)); o = vec4(c * k * e * bright, 1.); }`);

  // the lights of the notes: mir = 0 the light itself, 1 its image in the water. A capsule of light from the beginning of the note to its end, brightest at its beginning, as the note is
  const noteP = G.program("layout(location=0) in vec4 n; layout(location=1) in vec4 m;" + WORLD + `uniform float mir; flat out vec4 N; flat out vec4 M; flat out vec4 seg; flat out float up;
    void main() { up = mir > .5 ? 1.05 : .95; float A = LINE * Q.x * up, zn = A / (HOR + .05), z0 = max(Q.x + n.y, zn), z1 = max(Q.x + n.z, z0), one = V.z / V.y, X = (n.x - MID) * V.w * Q.x; N = n; M = m; vec2 p0 = vec2(X, -A) / z0, p1 = vec2(X, -A) / z1; seg = vec4(p0, p1);
      vec2 e = normalize(vec2(-X, A)); float far = float(gl_VertexID >> 1), r = max(wide(n.x) * V.w * Q.x / mix(z0, z1, far), .7 * one) * 3.4; vec2 q = mix(p0, p1, far) + e * r * (far * 2. - 1.) + vec2(-e.y, e.x) * r * (float(gl_VertexID & 1) * 2. - 1.);
      gl_Position = Q.x + n.z <= zn ? vec4(2., 2., 2., 1.) : put(q.x, q.y); }`,
    WORLD + `flat in vec4 N; flat in vec4 M; flat in vec4 seg; flat in float up; out vec4 o; uniform float mir;
    void main() { ${SEEN} float A = LINE * Q.x * up, one = V.z / V.y; vec2 l = seg.zw - seg.xy, q = seg.xy + l * clamp(dot(S - seg.xy, l) / max(dot(l, l), 1e-9), 0., 1.); float z = A / max(-q.y, 1e-4), t = z - Q.x, at = max(t - N.y, 0.);
      float w0 = wide(N.x) * V.w * Q.x / z, w = max(w0, .7 * one), d = length(S - q) / w, core = exp(-d * d), side = (core + .10 * exp(-d * 1.1)) * min(1., w0 / w * 1.6);
      float k = (.24 + .76 * exp(-at * 3.2)) * M.x * smoothstep(-.02, .10, N.z - t);
      float ahead = (.44 + .3 * exp(-max(t, 0.) * .7)) * exp(-max(t, 0.) * .06) * smoothstep(${AHEAD.toFixed(1)}, ${(AHEAD - 2.2).toFixed(1)}, t) * (t > 0. ? 1. : exp(t * 6.)), hot = t > 0. ? exp(-t * 26.) : exp(t * 5.);
      o = vec4(mix(tone(N.x), vec3(1.), (.18 + .55 * hot * Q.z) * core) * k * side * (ahead + hot * Q.z * 1.3) * (mir > .5 ? (t > 0. ? .6 : 1.1) : 1.), 1.); }`);

  // the moment itself: the light that burns on the line, and (mir = 1) its path on the water toward us
  const fireP = G.program("layout(location=0) in vec4 n; layout(location=1) in vec4 m;" + WORLD + `uniform float mir; out vec2 v; flat out vec3 c; flat out float p; flat out float b;
    void main() { vec2 s = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.; v = s; p = n.x; b = m.y; c = tone(n.x); float w = V.w * (mir > .5 ? 4.5 : 8.) * (.6 + wide(n.x)), X = (n.x - MID) * V.w, y = -LINE * (mir > .5 ? 1.05 : .95);
      gl_Position = m.y < .004 ? vec4(2., 2., 2., 1.) : mir > .5 ? put(X * (1. + (s.y < 0. ? .3 : 0.)) + s.x * w, s.y < 0. ? y - .26 : y + .02) : put(X + s.x * w, y + s.y * w * .8); }`,
    WORLD + `in vec2 v; flat in vec3 c; flat in float p; flat in float b; out vec4 o; uniform float mir;
    void main() { if (mir > .5) { float d = (1. - v.y) * .5; o = vec4(c * b * exp(-v.x * v.x * (9. - 5. * d)) * smoothstep(0., .07, d) * exp(-d * 3.2) * smoothstep(1., .7, d) * 1.2, 1.); return; }
      float r = dot(v, v), star = exp(-abs(v.y) * 34.) * exp(-abs(v.x) * 4.5) * .9 + exp(-r * 110.) * 1.7 + exp(-r * 8.) * .15; o = vec4(mix(c, vec3(1.), exp(-r * 90.) * .85) * b * star * smoothstep(1., .75, r), 1.); }`);

  // the whole picture: sky, and the sea that mirrors it, broken by its waves
  const seaP = G.program(G.FULL, WORLD + `in vec2 uv; out vec4 o; uniform sampler2D back, half_, waves; uniform vec4 bar;       // bar: where in the bar we are (0 to 1), bars per second, how sure
    vec3 sky(float X, float Y) { vec3 s = texture(half_, vec2(X * V.y / V.x + .5, HOR + Y - BEND * X * X)).rgb; return s * 1.25 / (1. + .62 * max(max(s.r, s.g), s.b)); }        // curtains behind one another add up, but keep their colours
    void main() { ${SEEN} float one = V.z / V.y, y = abs(S.y); vec3 air = mix(ca, cb, .35), c = vec3(0.); float rim = exp(-y / .010) * .16 + exp(-y / .055) * .10, breath = .45 + .9 * Q.w;
      if (S.y > 0.) { o = vec4(texture(back, uv).rgb + sky(S.x, S.y) + air * rim * breath, 1.); return; }
      float z = LINE * Q.x / y, far = smoothstep(.0, .10, y); vec2 w = vec2(S.x / y, FOC / y + Q.y * FOC / (LINE * Q.x));
      vec2 n1 = texture(waves, w * .37).xy - .5, n2 = texture(waves, w * vec2(1.07, 1.21) + .31).xy - .5, n = (n1 + n2 * .8) * far;
      float Y = y * 1.02 + n.y * (.05 + .16 * y); vec3 m = vec3(0.); for (int i = 0; i < ${LOOKS}; i++) { float j = float(i) * ${(4 / LOOKS).toFixed(1)}; m += sky(S.x + n.x * (.03 + .02 * j), max(.004, Y * (1. + .16 * j) + n.y * .02 * j)); }
      c += m / ${LOOKS}. * mix(.8, .32, smoothstep(0., .3, y)) * (1. + n.y * 1.6); float yb = max(.004, Y * 1.1 + n.y * .05); c += texture(back, vec2(uv.x + n.x * .06 * V.y / V.x, HOR - BEND * S.x * S.x + yb)).rgb * mix(.6, .2, smoothstep(0., .25, y)) * (1. + n.y * 2.5) * smoothstep(1. - HOR, .8 - HOR, yb);
      vec3 r = vec3(0.); float top = HOR - BEND * S.x * S.x - .004; for (int i = 0; i < ${LOOKS - 1}; i++) { vec2 q = uv + vec2(n.x * .05 * V.y / V.x, n.y * .16 + (float(i) - .7) * .012) * (.25 + y); r += texture(half_, vec2(q.x, min(q.y, top))).rgb; } c += r / ${LOOKS - 1}. * smoothstep(-.32, .42, n.y + n2.y * .5) * 1.9;
      c += air * exp(-y / .004) * .16 * breath + air * exp(-y / .045) * .10 * breath * (1. + n.y * 2.) + air * max(0., n.y) * .035 * far * exp(-y * 2.5);
      float t = z - Q.x, soft = z * z / (LINE * Q.x) * one, b = bar.x + t * bar.y, fade = exp(-max(t, 0.) * .32) * exp(min(t, 0.) * 1.5) * bar.z, edge = exp(-pow(S.x / (V.w * 62.), 6.));       // bars and beats, as fine lines on the water
      float d4 = abs(fract(b + .5) - .5) / bar.y / soft, d1 = abs(fract(b * 4. + .5) - .5) / (bar.y * 4.) / soft; c += air * fade * edge * (exp(-d4 * d4) * .12 + exp(-d1 * d1) * .035) * (1. + n.y * 1.5);
      float L = V.w * Q.x / z, p = MID + S.x / L, oct = abs(fract(p / 12. + .5) - .5) * 12. * L / one; c += air * exp(-oct * oct) * .036 * exp(-abs(t) * .7) * edge;        // every C: a hair line
      float l = (y - LINE * .95) / one; c += mix(air, vec3(1.), .4) * edge * (exp(-l * l * 1.3) * .30 + (oct < 1.5 ? .30 : .0) * smoothstep(min(9., .014 / one), 0., abs(l)) * exp(-oct * oct));
      o = vec4(max(c, 0.), 1.); }`);

  // ---------- things that are made once ----------
  const tex = (inner, w, h, form, type, data, filter, wrap) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, inner, w, h, 0, form, type, data); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, filter); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, filter === g.NEAREST ? filter : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, wrap); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, wrap); return t; };
  const waves = (() => {                                                   // the slope of the sea, endless in both directions: 36 real waves, most of them running toward us
    const N = 256, gx = new Float32Array(N * N), gy = new Float32Array(N * N), sin = Float32Array.from({ length: N }, (_, i) => Math.sin((i / N) * 2 * Math.PI)), out = new Uint8Array(N * N * 2); let top = 0;
    for (let i = 0; i < 36; i++) { const k = 3 + 30 * (i / 36) ** 1.5, turn = (kit.rnd() - 0.5) * 1.9, kx = Math.round(k * Math.sin(turn)), ky = Math.round(k * Math.cos(turn)) || 1, ph = Math.floor(kit.rnd() * N), amp = 1 / Math.pow(k, 0.55); for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) { const s = sin[(((kx * x + ky * y + ph) % N) + N) % N] * amp; gx[o] += (s * kx) / k; gy[o] += (s * ky) / k; } }
    for (let i = 0; i < N * N; i++) top = Math.max(top, Math.abs(gx[i]), Math.abs(gy[i])); for (let i = 0; i < N * N; i++) { out[i * 2] = 127.5 + (gx[i] / top) * 127; out[i * 2 + 1] = 127.5 + (gy[i] / top) * 127; }
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1); const t = tex(g.RG8, N, N, g.RG, g.UNSIGNED_BYTE, out, g.LINEAR_MIPMAP_LINEAR, g.REPEAT); g.generateMipmap(g.TEXTURE_2D); const x = g.getExtension("EXT_texture_filter_anisotropic"); if (x) g.texParameterf(g.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, small ? 4 : 8); return t;
  })();
  const BINS = SEG + 1, mem = new Float32Array(BINS * ARCS), show = new Float32Array(BINS * ARCS), feed = new Float32Array(BINS), wideFeed = new Float32Array(BINS), memT = tex(g.R32F, BINS, ARCS, g.RED, g.FLOAT, show, g.NEAREST, g.CLAMP_TO_EDGE);
  const notes = G.many([4, 4]), data = new Float32Array(8 * MOST);

  // ---------- the memory of the sky ----------
  function remember(list, t, dt) {                                         // what sounds at the moment t goes into the nearest curtain, from there slowly into the farther ones
    feed.fill(0);
    for (const n of list) { if (n.t > t || n.end + 0.3 < t) continue; const gl = (0.35 + 0.65 * Math.exp(-(t - n.t) * 2)) * (0.3 + 0.7 * n.s) * (t > n.end ? Math.exp((n.end - t) * 9) : 1), at = (n.p - 17) * 2, w = n.p < 60 ? 2.4 : 1.5, r = Math.ceil(w * 2.4); for (let i = Math.max(0, Math.ceil(at - r)); i <= Math.min(SEG, at + r); i++) feed[i] += gl * Math.exp(-(((i - at) / w) ** 2)); }
    let s = 0; const R = 9; for (let i = 0; i < R; i++) s += feed[i]; for (let i = 0; i < BINS; i++) { s += (i + R < BINS ? feed[i + R] : 0) - (i - R - 1 >= 0 ? feed[i - R - 1] : 0); wideFeed[i] = s / (R * 2 + 1); }   // a veil around the rays: neighbours glow along
    const up = 1 - Math.exp(-dt / 0.28), down = 1 - Math.exp(-dt / 1.5), on = 1 - Math.exp(-dt / 1.7);
    for (let k = ARCS - 1; k > 0; k--) for (let i = 0, o = k * BINS; i < BINS; i++, o++) mem[o] += (mem[o - BINS] - mem[o]) * on;
    for (let i = 0; i < BINS; i++) { const x = feed[i] * 0.7 + wideFeed[i] * 1.5; mem[i] += (x - mem[i]) * (x > mem[i] ? up : down); }
  }

  let last = -9, list = [], until = -9, near = [], loud = 0, alive = 0, kick = 0, drum = 0;
  const set = (P) => { const u = P.use(); g.uniform4f(u.V, W, H, PX, lane); g.uniform4f(u.Q, a, still ? 0 : last % 4096, alive, loud + kick * 0.3); g.uniform3fv(u.ca, C.a); g.uniform3fv(u.cb, C.b); g.uniform3fv(u.cc, C.c); g.uniform3fv(u.cd, C.d); return u; };
  const into = (t) => { g.bindFramebuffer(g.FRAMEBUFFER, t.f); g.viewport(0, 0, t.w, t.h); }, bind = (i, t, at) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(at, i); };
  function paintBack() { stale = false; into(back); g.disable(g.BLEND); const u = set(backP); g.uniform1f(u.few, small ? 1.25 : 1); g.bindVertexArray(G.empty); g.drawArrays(g.TRIANGLES, 0, 3); }

  return {
    size(w, h, px) { W = w; H = h; PX = px || 1; lane = (0.455 * W) / H / 54; light.size(W, H); if (half) half.free(); if (back) back.free(); half = G.target(Math.max(2, W >> 1), Math.max(2, H >> 1)); back = G.target(W, H); stale = true; },
    colors(c) { C = { bg: kit.rgb(c.bg), a: kit.rgb(c.a), b: kit.rgb(c.b), c: kit.rgb(c.c), d: kit.rgb(c.d) }; stale = true; },
    draw(N) {
      const t = N.t, dt = Math.min(0.1, N.dt || 0), jumped = t < last - 0.02 || t > last + 0.5;
      if (jumped) { near = []; mem.fill(0); const old = N.recent(22); for (let s = t - 13; s < t; s += 0.1) remember(old, s, 0.1); loud = N.loud; }
      last = t; if (N.plays) remember(N.on, t, dt);
      const bpm = N.beat.bpm, pace = bpm ? bpm * 2 ** -Math.round(Math.log2(bpm / 128)) : 128; a = 1.8 * (N.beat.sure > 0.5 ? Math.max(0.8, Math.min(1.25, 128 / pace)) : 1);      // the flight keeps the pace of the beat
      if (jumped || !N.plays || t > until) { list = N.recent(9).filter((n) => n.end > t - 1.2).concat(N.soon(AHEAD + 0.6)); until = t + 0.5; }
      for (const n of N.on) { if (n._of !== near) { n._of = near; near.push(n); } n._f = Math.max(0.005, n.glow); n._on = t; }
      let k = 0, busy = N.plays, w = 0; const crowd = 1 / (1 + Math.max(0, near.length - 14) * 0.03); for (const n of near) { if (n._on !== t || !N.plays) n._f *= Math.exp(-dt / 0.22); if (n._f > 0.004) near[w++] = n; else n._f = n._of = 0; } near.length = w; if (w) busy = true;
      for (const h of N.hits) if (h.band === 0) drum = Math.max(drum, h.s); drum *= Math.exp(-dt / 0.16); kick += (drum - kick) * (1 - Math.exp(-dt / 0.04));       // the kick: a breath of light along the horizon, no more
      const live = N.plays ? 1 : 0.25, ease = 1 - Math.exp(-dt / (N.plays ? 0.15 : 0.6)); alive += (live - alive) * ease; loud += (N.loud - loud) * (1 - Math.exp(-dt / 0.9)); if (Math.abs(live - alive) > 0.01 || (!N.plays && loud > 0.01)) busy = true;
      for (const n of list) { if (k >= MOST) break; const o = k * 8; data[o] = n.p; data[o + 1] = still ? -0.05 : n.t - t; data[o + 2] = still ? 0.05 : n.end - t; data[o + 4] = (0.25 + 0.75 * n.s) * (n.h ? 0.7 : 1) * (still ? (n._of === near ? Math.min(1, n._f * 2) : 0) : 1); data[o + 5] = n._of === near ? n._f * crowd : 0; k++; }
      notes.put(data, k);
      // the sky opens with the slow loudness (a breakdown is about 0.55, the full sound 0.77); many notes at once: wide, but it never burns out
      const x = Math.max(0, Math.min(1, (loud - 0.45) / 0.35)), open = 0.3 + 0.98 * x * x * (3 - 2 * x); for (let i = 0; i < mem.length; i++) show[i] = (mem[i] / (1 + 0.62 * mem[i])) * open; g.bindTexture(g.TEXTURE_2D, memT); g.pixelStorei(g.UNPACK_ALIGNMENT, 4); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, BINS, ARCS, g.RED, g.FLOAT, show);
      if (stale) paintBack();
      // half the size: the aurora above, the images of the lights below; the sea looks into both
      let u; into(half); g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); const w0 = W, h0 = H, p0 = PX; W = half.w; H = half.h; PX = p0 / 2;
      u = set(arcP); bind(0, memT, u.mem); g.uniform1f(u.sway, still ? 0 : t * 0.045); g.bindVertexArray(G.empty); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, BINS * 2, ARCS);
      u = set(noteP); g.uniform1f(u.mir, 1); notes.draw(); u = set(fireP); g.uniform1f(u.mir, 1); notes.draw(); W = w0; H = h0; PX = p0;
      light.begin(); g.disable(g.BLEND); u = set(seaP); bind(0, back.t, u.back); bind(1, half.t, u.half_); bind(2, waves, u.waves); const sure = still ? 0 : Math.max(0, Math.min(1, (N.beat.sure - 0.5) * 3)); g.uniform4f(u.bar, ((((N.beat.n % 4) + 4) % 4) + N.beat.phase) / 4, (bpm || 120) / 240, sure, 0); g.bindVertexArray(G.empty); g.drawArrays(g.TRIANGLES, 0, 3); g.enable(g.BLEND);
      u = set(noteP); g.uniform1f(u.mir, 0); notes.draw(); u = set(fireP); g.uniform1f(u.mir, 0); notes.draw();
      light.end({ glow: 0.9, bg: C.bg, shade: 0.7 });
      return busy;
    },
    stop() { G.free(); },
  };
} });
