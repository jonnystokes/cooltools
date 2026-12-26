// lasers.js: a dark laser hall. Every pitch has its own projector, and the projectors stand in three rows of three octaves, each low (left) to high (right):
//   floor row    23..59   below the middle C, the bass: broad beams that run low over the floor toward the viewer and die slowly, the lower the broader
//   stage bar    60..95   lead and voice: one thin, exact beam from the bar up to the ceiling; a tone longer than 0.75 s opens into a sheet of light (a scanned beam: brightest at its two edges, as in reality)
//   truss        96..131  bells and highs: the finest, shortest beams, from the truss back to the far wall
// The projectors stand like the keys of a piano: the sharps in a second row behind, every C with a brighter lens. Where a beam begins is its pitch (with decimals); where it points is `side`.
// Everything is one real room in metres (x right, y up, z away from the viewer), so beams cross in depth and the glossy floor mirrors what is really above it.
Visual.add({ id: "lasers", name: "Lasers", make(canvas, kit) {
  "use strict";
  const G = Visual.gl(canvas); if (!G) throw new Error("no WebGL 2 here");
  const { g } = G, light = G.glow(), MAX = 640;
  const EYE = 2.2, TOP = 7, FAR = 20, SEMI = [1, 3, 6, 8, 10];
  // the three rows: pitches, where the projectors stand (z, y, share of the picture's width there), where the beams meet something
  const ROWS = [
    { lo: 23, hi: 59.5, z: 16.4, y: 0.34, wide: 0.6, to: [5.3, 0], span: 0.86, lean: 0.12, back: [0.5, 0.0] },
    { lo: 59.5, hi: 95.5, z: 19, y: 0.62, wide: 0.57, to: [11.3, TOP], span: 0.88, lean: 0.17, back: [0, 0.13] },
    { lo: 95.5, hi: 131.5, z: 14.6, y: 5.95, wide: 0.7, to: [FAR, 4.1], span: 0.54, lean: 0.1, back: [0, 0.13] },
  ];

  // ---- the shaders -------------------------------------------------------------------------------------------------------------
  const CAM = `uniform vec4 cam; uniform float flip; vec3 S(vec3 p) { return vec3(p.x * cam.z / p.z, (p.y * flip - ${EYE.toFixed(2)}) * cam.z / p.z + cam.w, p.z); }`;
  // smoke: a small block of random numbers, read at three sizes, the finer ones bent by the coarse one, so that it hangs in wisps
  const SMOKE = `uniform highp sampler3D fog; uniform float time; float smoke(vec3 p) { p += vec3(.16, -.03, -.1) * time; float a = texture(fog, p * .021).r; vec3 q = p + (a - .5) * vec3(2.6, 1.6, 2.); float b = texture(fog, q * .057).r, c = texture(fog, q * .15 + .37).r, d = texture(fog, q * .41 + .11).r; float w = 1. - abs(2. * b - 1.); return clamp(a * .55 + w * w * .55 + (c - .5) * .7 + (d - .5) * .45, 0., 1.6); }`;
  const LAYOUT = "layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; layout(location=3) in vec4 m; ";
  // a beam: a = from, radius; b = to, seed; c = colour, light; m = white heat, loss per metre, how much smoke shows, thinnest radius in points
  const beam = G.program(LAYOUT + CAM + `uniform float thin; out vec3 off; out vec3 w; out float u; out float end; flat out vec4 col; flat out vec4 mm;
    void main() { end = float(gl_VertexID >> 1) * min(1., a.w * 30.); vec3 A = S(a.xyz), B = S(b.xyz); float e = float(gl_VertexID >> 1), s = float(gl_VertexID & 1) * 2. - 1.; vec3 q = e < .5 ? A : B; vec2 d = normalize(B.xy - A.xy + 1e-4);
      float want = a.w * cam.z / q.z, r = max(want, max(m.w, thin)), E = r * 5.5 + 1.; vec2 at = q.xy + vec2(-d.y, d.x) * s * E;
      off = vec3(s * E, r, 1.) * q.z; u = e * distance(a.xyz, b.xyz); w = mix(a.xyz, b.xyz, e) + vec3(0., 0., b.w); col = c; mm = m; gl_Position = vec4(at / cam.xy, 0., 1.) * q.z; }`,
    SMOKE + `in vec3 off; in vec3 w; in float u; in float end; flat in vec4 col; flat in vec4 mm; out vec4 o;
    void main() { float d = abs(off.x) / off.y, d2 = d * d, core = exp(-d2 * 1.7), rim = exp(-d2 * .3) * .75 + .05 / (1. + d2 * .6) * max(0., 1. - d / 5.5);
      float far = exp(-u * mm.y), near = 1. + .9 * exp(-u * .9) * step(.0001, mm.y), s = mix(1., smoke(w) * 1.7 + .05, mm.z);
      o = vec4((col.rgb * rim + mix(col.rgb, vec3(1.), .8) * core * mm.x) * (col.a * far * near * s * (1. - smoothstep(.965, 1., end))), 1.); }`);
  // a sheet: the same fields; the triangle from the projector to a line of width m.x on the ceiling
  const sheet = G.program(LAYOUT + CAM + `out vec2 q; out vec3 w; flat out vec4 col; void main() { float e = min(1., float(gl_VertexID)), s = gl_VertexID == 2 ? 1. : -1.; w = mix(a.xyz, b.xyz + vec3(s * m.x, 0., 0.), e); vec3 P = S(w); q = vec2(e, e * s); col = c; w.z += b.w; gl_Position = vec4(P.xy / cam.xy, 0., 1.) * P.z; }`,
    SMOKE + `in vec2 q; in vec3 w; flat in vec4 col; out vec4 o; void main() { float v = q.y / max(q.x, 1e-4), s = smoke(w * vec3(1.25, 1., 1.25)); s *= s; float edge = .3 + .7 * v * v * v * v; o = vec4(col.rgb * col.a * edge * (.1 + 1.25 * s) * .34 / (.2 + q.x), 1.); }`);
  // a point of light on a surface: a = place, radius; b = which surface (0 lying, 1 standing, 2 facing the eye), white heat, sharpness; c = colour, light
  const spot = G.program(LAYOUT + CAM + `out vec2 v; flat out vec4 col; flat out vec4 mm; void main() { vec2 s = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.; vec3 P; v = s;
      if (b.x < .5) P = S(a.xyz + vec3(s.x, 0., s.y) * a.w); else if (b.x < 1.5) P = S(a.xyz + vec3(s, 0.) * a.w); else { P = S(a.xyz); P.xy += s * max(a.w * cam.z / P.z, b.w); } col = c; mm = b; gl_Position = vec4(P.xy / cam.xy, 0., 1.) * P.z; }`,
    `in vec2 v; flat in vec4 col; flat in vec4 mm; out vec4 o; void main() { float d2 = dot(v, v); if (d2 > 1.) discard; float f = (1. - d2) * (1. - d2); o = vec4((col.rgb * exp(-d2 * mm.z) + vec3(1.) * mm.y * exp(-d2 * mm.z * 5.)) * col.a * f, 1.); }`);
  // the hall itself, drawn once per size and theme into a picture: the ray from the eye to the floor, a wall, the ceiling or the far end; the floor shows it a second time
  const hall = G.program(G.FULL, `in vec2 uv; out vec4 o; uniform vec4 cam; uniform float hw, cold; uniform vec3 A, B, C, D, K;
    float line(float x, float every, float w) { float f = fwidth(x) + 1e-5, d = abs(fract(x / every + .5) - .5) * every; return (1. - smoothstep(w, w + f * 1.3, d)) * min(1., (w * 2. + .002) / f * 1.4); }
    float h1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    vec3 wall(vec2 p) { // the far end: a low sun made of thin lines of light, or, in cold colours, a row of light tubes on steel
      vec3 c = K * (.35 + .75 * exp(-p.y * .5)); float R = 5.1, y = p.y - .45, d = length(vec2(p.x, y)), f = fwidth(p.y);
      float P = .34, duty = mix(.16, .8, smoothstep(0., R * .95, y)) * P * .5, l = abs(fract(y / P) - .5) * P; vec3 sun = mix(A, D, smoothstep(R * .15, R, y) * .45) * (1. - smoothstep(duty - f * .5, duty + f * .5, l)) * smoothstep(R + f, R - f, d) * step(0., y) * .12;
      float X = .62, tx = abs(fract(p.x / X) - .5) * X, top = 5.9 - .03 * p.x * p.x, fx = fwidth(p.x); vec3 tube = mix(B, C, .35) * (1. - smoothstep(.02, .02 + fx * 1.2, tx)) * smoothstep(.9, .95, p.y) * smoothstep(top, top - .05, p.y) * step(1.5, top) * .15 * (.35 + .65 * exp(-(top - p.y) * .5));
      return c + mix(sun + A * .1 * exp(-abs(d - R) * 7.) * step(R, d) * step(0., y), tube, cold); }
    vec3 room(vec3 e, vec3 r, out vec3 p, out float k) { float t = (${FAR.toFixed(1)} - e.z) / r.z; k = 0.; float x = (hw - abs(e.x)) ; float tx = r.x == 0. ? 1e9 : (sign(r.x) * hw - e.x) / r.x; if (tx < t) { t = tx; k = 1.; } float ty = r.y > 0. ? (${TOP.toFixed(1)} - e.y) / r.y : -e.y / r.y; if (ty < t) { t = ty; k = r.y > 0. ? 2. : 3.; } p = e + r * t; return p; }
    vec3 shade(vec3 p, float k) { float deep = exp(-(${FAR.toFixed(1)} - p.z) * .11) * (1.25 + .5 * cold); vec3 glow = K * deep;
      if (k < .5) return wall(p.xy);
      if (k < 1.5) return glow * .55 + mix(C, B, cold) * deep * (.10 * line(p.z, 2.5, .02) + .04 * line(p.y, 7., .03)) ;
      if (k < 2.5) return glow * .4 + mix(C, B, cold) * deep * (.07 * line(p.z, 2.5, .03) + .03 * line(p.x, 2.2, .012));
      return glow * .25 + mix(C, B * .5, cold) * deep * (.10 * line(p.z, 1.25, .008) + .10 * line(p.x, 1.25, .008)); }
    void main() { vec2 s = (uv * 2. - 1.) * cam.xy; vec3 e = vec3(0., ${EYE.toFixed(2)}, 0.), r = vec3(s.x / cam.z, (s.y - cam.w) / cam.z, 1.), p, p2; float k, k2; room(e, r, p, k); vec3 c = shade(p, k);
      if (k > 2.5) { vec3 n = normalize(r); float f = pow(1. + n.y, 3.); room(p + vec3(0., 1e-3, 0.), r * vec3(1., -1., 1.), p2, k2); c += shade(p2, k2) * (.08 + .8 * f); }
      o = vec4(c, 1.); }`);
  // the glossy floor: the mirrored light, a little displaced from tile to tile, softer and weaker the steeper one looks down
  const floorP = G.program(G.FULL, `in vec2 uv; out vec4 o; uniform sampler2D a; uniform vec4 cam; uniform float hw; float h1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    void main() { vec2 s = (uv * 2. - 1.) * cam.xy; float y = s.y - cam.w; if (y >= 0.) { o = vec4(0.); return; } float z = ${EYE.toFixed(2)} * cam.z / -y, x = s.x * z / cam.z; if (z > ${FAR.toFixed(1)} || abs(x) > hw) { o = vec4(0.); return; }
      vec2 tile = floor(vec2(x, z) / 1.25), j = (vec2(h1(tile), h1(tile + 7.)) - .5) * .0009; float f = pow(1. - ${EYE.toFixed(2)} / length(vec3(x, z, ${EYE.toFixed(2)})), 2.6), b = .0012 + .004 * (1. - z / ${FAR.toFixed(1)}); vec3 c = vec3(0.);
      for (int i = -3; i < 4; i++) c += texture(a, uv + j + vec2(0., float(i) * b)).rgb * (.25 - .06 * abs(float(i))); o = vec4(c * (.05 + .62 * f), 1.); }`);
  const show = G.program(G.FULL, "in vec2 uv; out vec4 o; uniform sampler2D a; uniform float k; void main() { o = vec4(texture(a, uv).rgb * k, 1.); }");

  const fog = g.createTexture(); { const n = 32, d = new Uint8Array(n * n * n); for (let i = 0; i < d.length; i++) d[i] = kit.rnd() * 255; g.bindTexture(g.TEXTURE_3D, fog); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage3D(g.TEXTURE_3D, 0, g.R8, n, n, n, 0, g.RED, g.UNSIGNED_BYTE, d); g.generateMipmap(g.TEXTURE_3D); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.REPEAT], [g.TEXTURE_WRAP_T, g.REPEAT], [g.TEXTURE_WRAP_R, g.REPEAT]]) g.texParameteri(g.TEXTURE_3D, k, v); }

  // ---- lists of things to draw ---------------------------------------------------------------------------------------------------
  const list = () => { const L = { d: new Float32Array(16 * MAX), n: 0, m: G.many([4, 4, 4, 4]), put(x, y, z, r, x1, y1, z1, s, cr, cg, cb, k, a, b, c, d) { if (L.n >= MAX) return; const D = L.d, i = L.n++ * 16; D[i] = x; D[i + 1] = y; D[i + 2] = z; D[i + 3] = r; D[i + 4] = x1; D[i + 5] = y1; D[i + 6] = z1; D[i + 7] = s; D[i + 8] = cr; D[i + 9] = cg; D[i + 10] = cb; D[i + 11] = k; D[i + 12] = a; D[i + 13] = b; D[i + 14] = c; D[i + 15] = d; } }; return L; };
  const beams = list(), sheets = list(), spots = list(); let W = 2, H = 2, cam = [1, 1, 1, 0], hw = 5, fine = 1, still = null, mirror = null, dirty = true, C = {}, time = 0, breath = 0, push = 0, fade = 0, gain = 1, last = [];
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), at = (share, z) => (share * W * z) / cam[2];
  // where the projector of pitch p stands, and whether it is a sharp (second row)
  const row = (p) => (p < ROWS[0].hi ? 0 : p < ROWS[1].hi ? 1 : 2), sharp = (p) => SEMI.includes(((Math.round(p) % 12) + 12) % 12), share = (R, p) => (p - R.lo) / (R.hi - R.lo) - 0.5;

  function draw3(flip, thin) { // all the light of the lists, upright or mirrored
    const set = (P) => { const u = P.use(); g.uniform4fv(u.cam, cam); g.uniform1f(u.flip, flip); if (u.thin) g.uniform1f(u.thin, thin); if (u.fog) { g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_3D, fog); g.uniform1i(u.fog, 0); g.uniform1f(u.time, time); } };
    if (sheets.n) { sheets.m.put(sheets.d, sheets.n); set(sheet); sheets.m.draw(3, g.TRIANGLES); } if (beams.n) { beams.m.put(beams.d, beams.n); set(beam); beams.m.draw(4); } if (spots.n) { spots.m.put(spots.d, spots.n); set(spot); spots.m.draw(4); }
  }
  const full = (P, tex, set) => { const u = P.use(); if (tex) { g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tex); g.uniform1i(u.a, 0); } set(u); g.bindVertexArray(G.empty); g.drawArrays(g.TRIANGLES, 0, 3); };
  const into = (t) => { g.bindFramebuffer(g.FRAMEBUFFER, t.f); g.viewport(0, 0, t.w, t.h); g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); };
  const clear = () => { beams.n = sheets.n = spots.n = 0; };

  // the still picture: the hall, the bar, the truss, the lenses of all projectors
  function build() {
    dirty = false; clear(); const metal = mix(C.bg, C.ink, 0.22), wire = (x0, y0, z0, x1, y1, z1, k, r = 0.02) => beams.put(x0, y0, z0, r, x1, y1, z1, 0, metal[0], metal[1], metal[2], k, 0, 0, 0, 0.5 * fine);
    const T = ROWS[2], tx = at(T.wide / 2 + 0.02, T.z), n = 26; for (const y of [T.y + 0.12, T.y + 0.62]) wire(-tx, y, T.z, tx, y, T.z, 0.5); for (let i = 0; i < n; i++) { const a = -tx + (2 * tx * i) / n, b = a + tx / n, c = b + tx / n; wire(a, T.y + 0.12, T.z, b, T.y + 0.62, T.z, 0.2); wire(b, T.y + 0.62, T.z, c, T.y + 0.12, T.z, 0.2); } for (const s of [-0.8, 0, 0.8]) wire(s * tx, T.y + 0.62, T.z, s * tx, TOP, T.z, 0.35);
    for (const [R, y] of [[ROWS[1], -0.16], [ROWS[0], -0.14]]) { const x = at(R.wide / 2 + 0.015, R.z); wire(-x, R.y + y, R.z, x, R.y + y, R.z, 0.5, 0.03); }
    for (let p = 23; p <= 131; p++) { const i = row(p), R = ROWS[i], b = sharp(p), c = p % 12 === 0, k = c ? 1.2 : b ? 0.5 : 0.8, L = c ? C.ink : metal, x = at(share(R, p) * R.wide, R.z); spots.put(x, R.y + (b ? R.back[1] : 0), R.z + (b ? R.back[0] : 0), 0.02, 2, c ? 0.5 : 0, 2.2, (c ? 2.6 : 2.1) * fine, L[0], L[1], L[2], k, 0, 0, 0, 0); }
    into(still); full(hall, null, (u) => { g.uniform4fv(u.cam, cam); g.uniform1f(u.hw, hw); g.uniform1f(u.cold, C.cold); g.uniform3fv(u.A, C.a); g.uniform3fv(u.B, C.b); g.uniform3fv(u.C, C.c); g.uniform3fv(u.D, C.d); g.uniform3fv(u.K, C.bg); });
    draw3(1, 0); for (const L of [beams, spots]) for (let i = 0; i < L.n; i++) L.d[i * 16 + 11] *= 0.35; draw3(-1, 0); clear();
  }

  // one note as light
  function put(n, k) {
    const i = row(n.p), R = ROWS[i], b = sharp(n.p), s = share(R, n.p), after = Math.max(0, N0.t - n.end); let l = n.glow; if (i === 0 && after) l *= Math.exp(after * 6) * (1 - after * 2) ** 2;      // the bass dies slowly, all the others with the sound
    l *= k * gain; if (l < 0.004) return;
    const col = C.beam[i], strike = Math.exp(-n.age / 0.07), hot = Math.min(1.5, l * 1.5 + strike * 0.5), z0 = R.z + (b ? R.back[0] : 0), y0 = R.y + (b ? R.back[1] : 0), x0 = at(s * R.wide, z0), z1 = i === 1 && b ? R.to[0] + 1.3 : R.to[0], y1 = i === 2 && b ? R.to[1] + 0.35 : R.to[1];
    const edge = i ? 0.47 : 0.45, x1 = at(Math.max(-edge, Math.min(edge, s * R.span + n.side * R.lean)), z1), seed = (n.p * 7.31) % 9, pad = i === 1 && n.d > 0.75;
    if (i === 0) { const low = 0.5 - s; beams.put(x0, y0, z0, 0.022 + 0.04 * low, x1, y1 + 0.02, z1, seed, col[0], col[1], col[2], l, hot * 0.5, 0.05, 0.4, (0.9 + 0.5 * low) * fine); spots.put(x1, y1, z1, 0.5 + 0.5 * low, 0, hot * 0.4, 4, 0, col[0], col[1], col[2], l * 0.35, 0, 0, 0, 0); }
    else if (i === 1) {
      if (pad) { const open = at(0.055, z1) * (kit.still ? 1 : 1 - Math.exp(-n.age * 5)), P = C.c; sheets.put(x0, y0, z0, 0, x1, y1, z1, seed, P[0], P[1], P[2], l * 0.95, open, 0, 0, 0); beams.put(x1 - open, y1, z1, 0.004, x1 + open, y1, z1, 0, P[0], P[1], P[2], l * 0.45, 0.3, 0, 0, 0.7 * fine); for (const e of [-1, 1]) beams.put(x0, y0, z0, 0.004, x1 + e * open, y1, z1, seed, P[0], P[1], P[2], l * 0.4, 0.3, 0.06, 0.8, 0.6 * fine); }
      beams.put(x0, y0, z0, 0.008, x1, y1, z1, seed, col[0], col[1], col[2], l * (pad ? 1 : 1.5), hot, 0.05, 0.7, 0.8 * fine);
      spots.put(x1, y1, z1, 0.5, 0, 0, 4, 0, col[0], col[1], col[2], l * 0.35, 0, 0, 0, 0); spots.put(x1, y1, z1, 0.05, 2, hot, 3, 3.4 * fine, col[0], col[1], col[2], l * 1.6, 0, 0, 0, 0);
    } else { beams.put(x0, y0, z0, 0.003, x1, y1, z1, seed, col[0], col[1], col[2], l * 1.5, hot * 0.8, 0.09, 0.5, 0.58 * fine); spots.put(x1, y1, z1, 0.05, 2, hot, 3, 2.8 * fine, col[0], col[1], col[2], l * 1.5, 0, 0, 0, 0); }
    spots.put(x0, y0, z0, 0.05, 2, hot, 3.2, (i === 0 ? 6 : i === 1 ? 4.2 : 3) * fine, col[0], col[1], col[2], l * 1.4, 0, 0, 0, 0);      // the lens
  }

  let N0 = { t: 0 };
  return {
    size(w, h) {
      W = w; H = h; fine = Math.max(0.8, Math.min(w, h) / 620); const F = 1.03 * h; cam = [w / 2, h / 2, F, h * 0.02]; hw = (0.345 * w * FAR) / F; light.size(w, h);
      for (const t of [still, mirror]) if (t) t.free(); still = G.target(w, h); mirror = G.target(Math.max(2, w >> 1), Math.max(2, h >> 1)); dirty = true;
    },
    colors(c) { for (const k in c) C[k] = kit.rgb(c[k]); C.beam = [C.d, C.a, C.b].map((x) => x.map((v) => v ** 1.6)); C.ground = C.bg.map((v) => v * 0.35); const m = Math.max(...C.c), l = Math.min(...C.c); C.cold = Math.max(0, Math.min(1, 1.25 - ((m - l) / m) * 3)); dirty = true; },
    draw(N) {
      if (dirty) build(); N0 = N; time = kit.still ? 0 : N.t; clear();
      if (N.plays) { last.length = 0; let sum = 0; for (const n of N.on) { last.push(n); sum += n.glow; } fade = 1; gain += (Math.min(1, Math.sqrt(11 / Math.max(11, sum))) - gain) * (N.jump ? 1 : 1 - Math.exp(-N.dt * 6)); } else { fade *= Math.exp(-N.dt * 5); if (fade < 0.01) { fade = 0; last.length = 0; } }
      for (const h of N.hits) if (h.band === 0) push = Math.max(push, h.s * 0.3); push *= Math.exp(-N.dt * 5); breath += (push - breath) * (1 - Math.exp(-N.dt * 18));      // the low drum: the hall breathes, it does not flash
      if (N.plays) for (const n of N.soon(0.3)) { const i = row(n.p), R = ROWS[i], b = sharp(n.p), z = R.z + (b ? R.back[0] : 0), k = (1 - (n.t - N.t) / 0.3) ** 2 * (0.2 + 0.4 * n.s), L = C.beam[i]; spots.put(at(share(R, n.p) * R.wide, z), R.y + (b ? R.back[1] : 0), z, 0.03, 2, 0, 3, 3 * fine, L[0], L[1], L[2], k, 0, 0, 0, 0); }      // a projector whose note is about to come opens its eye
      for (const n of last) put(n, fade);
      const k = 1 + N.loud * 0.5 + breath;
      if (last.length) { into(mirror); draw3(-1, 1.2 * fine); }
      light.begin(); full(show, still.t, (u) => g.uniform1f(u.k, k));
      if (last.length) { full(floorP, mirror.t, (u) => { g.uniform4fv(u.cam, cam); g.uniform1f(u.hw, hw); }); draw3(1, 0); }
      light.end({ glow: 0.55, bg: C.ground, shade: 1 });
      return last.length > 0 || N.loud > 0.004 || breath > 0.004;
    },
    stop() { G.free(); },
  };
} });
