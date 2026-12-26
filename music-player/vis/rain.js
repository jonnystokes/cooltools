// rain.js: "Rain at the window" (VISUALIZERS.md). An evening behind a wet, misted pane; far behind it the lights of a town, out of focus.
// How it shows the notes: each semitone from B2 up has its own drop on the glass, low at the left, high at the right (and a little higher up; the black keys stand above the white ones,
// as on a piano). A note is rain that lands on its drop: it spreads, a fine ring runs out, a lamp in the colour of its layer opens behind it. Held, the drop grows; at its end a heavy one
// lets go, runs down and wipes a clear trail into the mist. Bass: the row of big far lamps, low left to high right. Long quiet notes warm the mist. Highs: the finest droplets.
// Light: the town is drawn three times from one list of lamps: far (through mist: big soft discs), near (through clean glass: small crisp ones), lens (sharp: what a drop sees, upside down).
Visual.add({ id: "rain", name: "Rain at the window", make(canvas, kit) {
  const G = Visual.gl(canvas), { g } = G, light = G.glow(), LOW = 47, KEYS = 85, LAMPS = 24, rnd = kit.rnd, small = kit.small;
  const mix = (a, b, k) => a + (b - a) * k, step = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const QUAD = "vec2 quad() { return vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.; }\n";

  // the town without its lamps: dusk, two rows of roofs, a church, the wet street. Made in small tiles (work, below); `soft` = how far out of focus. Alpha = how thick the mist lies there
  const TOWN = G.program(G.FULL, `in vec2 uv; out vec4 o; uniform vec4 view; uniform float A, soft, win; uniform int taps; uniform vec3 bg, c1, c2, c3;
    float h(float n) { return fract(sin(n * 91.345 + 3.1) * 47453.5453); }
    float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }
    float roofs(float x, float n, float seed) { float i = floor(x * n), f = fract(x * n), a = h(i + seed); return a * .085 + (h(i * 1.7 + seed) > .3 ? (.5 - abs(f - .5)) * .11 : .012 * step(.6, f) * step(f, .75)); }
    vec3 town(vec2 q) {
      float up = q.y - .36, x = q.x * A; vec3 c = mix(c2 * .055 + c3 * .07 + c1 * .085, bg * .72 + c1 * .022, smoothstep(-.03, .40, up));
      c += c3 * .022 * smoothstep(.35, .75, noise(vec2(q.x * 2.2, q.y * 7. + 3.))) * smoothstep(0., .3, up);
      float far = .355 + roofs(x, 9., 5.) * .8, spire = .60 - abs(x - .70 * A) * 9.; if (abs(x - .70 * A) < .022) far = max(far, min(spire, .60)); if (abs(x - .70 * A) < .028) far = max(far, .43);
      c = mix(c, bg * .62 + c1 * .035 + c3 * .012, step(q.y, far)); vec2 w = vec2(x * 46., q.y * 62.); c += win * c2 * .5 * step(q.y, far - .02) * step(.86, h2(floor(w))) * step(.3, fract(w.x)) * step(.3, fract(w.y));
      float roof = .235 + roofs(x + .37, 5.5, 31.) * 1.15; if (q.y < roof) { w = vec2((x + .37) * 22., q.y * 34.); vec2 f = fract(w); float k = h2(floor(w) + 40.); c = bg * .55 + c1 * .012 + win * mix(c2, c3, step(.93, k)) * (.25 + 1.3 * fract(k * 37.)) * step(.62, k) * step(.28, f.x) * step(f.x, .74) * step(.2, f.y) * step(f.y, .82) * step(q.y, roof - .03); }
      float s = smoothstep(.17, -.1, q.y); return mix(c, bg * .5 + c2 * .025 + (c2 * .30 * win + c1 * .03) * pow(noise(vec2(x * 26., q.y * 5.)), 3.), s); }
    void main() { vec2 q = view.xy + uv * view.zw; vec3 c = vec3(0.);
      for (int i = 0; i < 32; i++) { if (i >= taps) break; float r = sqrt((float(i) + .5) / float(taps)), a = float(i) * 2.39996; c += town(q + vec2(cos(a) / A, sin(a)) * r * soft); }
      float m = .96 + .10 * noise(q * vec2(2.6 * A, 2.2) + 7.) + .06 * noise(q * vec2(7. * A, 6.)) - .06; o = vec4(c / float(taps), clamp(m - .10 * smoothstep(.55, 1.05, q.y), 0., 1.)); }`);

  // a lamp out of focus: the disc of a good old lens. Eight blades, rounded; a brighter rim with a trace of colour; cut to a cat's eye toward the corners. kind 1 = light spread in the mist
  const LAMP = G.program(QUAD + `layout(location=0) in vec4 a; layout(location=1) in vec4 c; uniform vec4 view; uniform float A, big, gain; uniform vec2 kinds; out vec2 v; out vec3 col; out float kind; out vec2 eye;
    void main() { v = quad() * 1.08; kind = a.w; col = c.rgb * gain * (kind > .5 ? kinds.y : kinds.x); vec2 p = (a.xy - view.xy) / view.zw; eye = (p - .5) * .42; gl_Position = vec4((p + v * a.z * (kind > .5 ? kinds.y : big) * vec2(1. / A, 1.) / view.zw) * 2. - 1., 0., 1.); }`,
  `in vec2 v; in vec3 col; in float kind; in vec2 eye; out vec4 o; uniform float edge, rim; void main() { float r = length(v);
    if (kind > .5) { float k = max(0., 1. - r * r); o = vec4(col * k * k * k, 0.); return; }
    float t = mod(atan(v.y, v.x) + .3, .7854) - .3927; r = mix(r, r * cos(t) / .955, .55); float cut = max(r, length(v + eye) * .98), k = 1. - smoothstep(1. - edge, 1. + edge * .25, cut), w = smoothstep(.45, 1., cut);
    o = vec4(col * k * (.66 + rim * w * w * vec3(1.18, .98, .86) + .10 * v.y), 0.); }`);

  // the trails: a runner wipes the piece of glass between its last place and this one
  const WIPE = G.program(QUAD + `layout(location=0) in vec4 a; layout(location=1) in vec2 b; uniform vec2 px; out vec2 p; flat out vec4 s; flat out vec2 w; void main() { vec2 q = quad(); p = mix(min(a.xy, a.zw) - b.x * 1.5, max(a.xy, a.zw) + b.x * 1.5, q * .5 + .5); s = a; w = b; gl_Position = vec4(p / px * 2. - 1., 0., 1.); }`,
    "in vec2 p; flat in vec4 s; flat in vec2 w; out vec4 o; void main() { vec2 d = s.zw - s.xy; float k = clamp(dot(p - s.xy, d) / max(dot(d, d), 1e-4), 0., 1.); o = vec4(w.y * (1. - smoothstep(.45, 1.45, length(p - s.xy - d * k) / w.x))); }");
  const FADE = G.program(G.FULL, "out vec4 o; void main() { o = vec4(0.); }");

  // the water: each drop adds its weight and its slope; where the sum passes 0.24 there is water. So two drops that touch melt into one, and their slopes with them
  const DROP = G.program(QUAD + `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; uniform vec2 px; uniform sampler2D wipe; out vec2 v; flat out vec4 col; flat out vec2 f;
    void main() { v = quad() * 1.4; float R = a.z; if (b.w > 0.) R *= 1. - smoothstep(.12, .5, textureLod(wipe, a.xy / px, 0.).r); col = vec4(c.rgb * b.z, R); f = b.xy; gl_Position = vec4((a.xy + v * R * vec2(1., a.w)) / px * 2. - 1., 0., 1.); }`,
  `in vec2 v; flat in vec4 col; flat in vec2 f; layout(location=0) out vec4 o; layout(location=1) out vec4 l; void main() { vec2 d = v; d.x /= 1. - f.x * .55 * smoothstep(-.35, 1.1, d.y); float t = atan(d.y, d.x), r = length(d) * (1. + .05 * sin(2. * t + f.y) + .035 * sin(3. * t + f.y * 1.7) + .05 * d.y * (1. - f.x));
    float k = max(0., 1. - r * r / 1.96); k *= k; o = vec4(d * k, k, 0.); l = vec4(col.rgb * k, 0.); }`);

  // all together: mist or clean glass, and in the water the town upside down
  const PANE = G.program(G.FULL, `in vec2 uv; out vec4 o; uniform sampler2D far, near, lens, wipe, water, tint; uniform vec2 px; uniform float A, lum, dot1, deep; uniform vec3 ink, bg, c1;
    float n(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float grain(vec2 p) { vec2 i = floor(p), f = fract(p) - .5; return n(i) * smoothstep(.75, .1, length(f + .3 * (vec2(n(i + 7.), n(i + 13.)) - .5))); }
    void main() { vec4 F = texture(far, uv), w = texture(water, uv); vec3 clean = texture(near, uv).rgb; float g1 = grain(mat2(.82, .57, -.57, .82) * uv * px / dot1), g2 = grain(uv * px / dot1 / 2.6), wet = smoothstep(.10, .62, texture(wipe, uv).r + (g1 - .4) * .08 + (g2 - .35) * .20), m = F.a * (1. - wet);
      vec3 c = mix(clean * 1.1, F.rgb * (.95 + .12 * g1) + (bg * .38 + c1 * .016) * (.94 + .15 * g1), m) * lum * (1. + .9 * wet * (1. - wet));
      float f = w.b, on = clamp((f - .24) / (fwidth(f) + 1e-4) + .5, 0., 1.), below = texture(water, uv + vec2(0., deep) / px).b; c *= 1. - .34 * smoothstep(.0, .24, max(f, below * .9));
      vec2 s = w.rg / max(f, 1e-4); float fine = log2(max(length(dFdx(s)), length(dFdy(s))) * (.2 + .3 * dot(s, s)) * float(textureSize(lens, 0).y) + 1e-3);      // the smaller the drop, the less of the town it can show
      if (f > .02) { float e = length(s); vec3 t = texture(tint, uv).rgb / f, L = textureLod(lens, (uv - s * (.42 + .22 * e * e) * vec2(1. / A, 1.) + .6) / 2.2, fine).rgb * lum;
        L *= 1.5 - 1.1 * smoothstep(.6, 1.06, e); L += (c1 * .07 + ink * .02) * smoothstep(.35, .95, -s.y) * (1. - smoothstep(.93, 1.03, e));
        vec2 q = s - vec2(0., .06); L += t * (1.35 * exp(-dot(q, q) * 9.) + .30 * (1. - smoothstep(.6, 1., e)) + .75 * smoothstep(.45, .85, -s.y) * (1. - smoothstep(.86, 1., e)));
        L += ink * .22 * smoothstep(.2, .06, length((s - vec2(-.38, .52)) * vec2(.8, 1.5))); c = mix(c, L, on); }
      o = vec4(c, 1.); }`);

  // light on the glass itself: the ring of a drop that lands (kind 0: size, width) and the spark in a fine droplet (kind 1)
  const RING = G.program(QUAD + `layout(location=0) in vec4 a; layout(location=1) in vec4 c; uniform vec2 px; out vec2 v; flat out vec4 col; flat out vec2 s; void main() { float R = a.z + 3. * abs(a.w); v = quad() * R; col = c; s = a.zw; gl_Position = vec4((a.xy + v) / px * 2. - 1., 0., 1.); }`,
    "in vec2 v; flat in vec4 col; flat in vec2 s; out vec4 o; void main() { float r = length(v); if (s.y > 0.) { float d = (r - s.x) / s.y; o = vec4(col.rgb * col.a * (exp(-d * d) + .16 * smoothstep(s.x * .4, s.x, r) * step(r, s.x)), 0.); } else { float d = r / s.x; o = vec4(col.rgb * col.a * exp(-d * d * 3.5), 0.); } }");

  // ---- what is on the glass
  const lampBuf = G.many([4, 4]), townBuf = G.many([4, 4]), wipeBuf = G.many([4, 2]), dropBuf = G.many([4, 4, 4]), fineBuf = G.many([4, 4, 4]), ringBuf = G.many([4, 4]);
  const lampD = new Float32Array(8 * 260), wipeD = new Float32Array(6 * 48), dropD = new Float32Array(12 * 420), ringD = new Float32Array(8 * 260);
  const PC = [0, 0.15, 0.06, 0.19, -0.03, 0.05, 0.16, -0.055, 0.14, 0.025, 0.19, -0.02];          // C, C#, D ...: the same figure in each octave, the black keys above
  const K = Array.from({ length: KEYS }, (_, i) => { const p = LOW + i, v = Math.log(1 + (3 * i) / (KEYS - 1)) / Math.log(4), z = 1 - 0.62 * step(80, 110, p); return { p, x: 0.05 + 0.9 * v, y: 0.47 + 0.29 * v + PC[p % 12] * 0.72, z, rest: z * (0.7 + 0.45 * rnd()), q: 0, g: 0, warm: 0, age: 9, s: 0, held: 0, seed: rnd() * 6.3, c: new Float32Array(3) }; });
  const B = Array.from({ length: LAMPS }, (_, i) => ({ x: 0.05 + 0.9 * (i / (LAMPS - 1)), y: 0.25 + PC[(23 + i) % 12] * 0.75, g: 0 }));
  const runs = [], beads = Array.from({ length: 150 }, () => ({ x: 0, y: 0, r: 0, life: 0, seed: 0 })), rings = Array.from({ length: 56 }, () => ({ x: 0, y: 0, r: 0, s: 0, age: 9, c: null }));
  let W = 1, H = 1, A = 1, U = 1, one = 1, C = null, far, near, lens, wipe, water, tint, base = null, next = null, at = 0, tx = 0, ty = 0, seen = 0, gen = 1, last = -9, paused = 0, breath = 0, lum = 0.8, bead = 0, ring = 0, ready = false, went = -9;
  for (const k of K) k.q = k.rest;

  // colours of the layers: middle voices rain blue, highs turquoise, long notes mauve, bass (the lamps) apricot. Deepened a little, because light adds up
  const deep = (c) => c.map((v) => Math.pow(v, 1.7));
  function tone(n, out) { const hi = step(80, 98, n.p), pad = 0.8 * step(1.1, 2.4, n.d); for (let i = 0; i < 3; i++) out[i] = mix(mix(C.a[i], C.d[i], hi), C.c[i], pad); }

  function paint() {      // everything that stays: the three towns with their small lights
    if (!C || !far) return; ready = true; let seed = 77; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, N = small ? 84 : 104, d = new Float32Array(8 * N), cs = [C.b, C.b, C.b, C.c, C.a, C.d, C.b];
    for (let i = 0; i < N; i++) { const row = r(), c = cs[Math.floor(r() * cs.length)], b = 0.035 + 0.3 * r() ** 4; d.set([-0.55 + 2.1 * ((i + r()) / N), row < 0.6 ? 0.2 + 0.13 * r() : row < 0.9 ? 0.33 + 0.08 * r() : 0.03 + 0.12 * r(), (2 + 5.5 * r() ** 2) * U / H, 0, c[0] * b, c[1] * b, c[2] * b, 0], i * 8); }
    townBuf.put(d, N);
    if (next) next.forEach((t) => t.free()); next = [far, near, lens].map((t) => G.target(t.w, t.h)); at = tx = ty = 0;
    const M = small ? 220 : Math.min(1100, Math.round(480 * Math.max(1, (W * H) / 5e5))), e = new Float32Array(12 * M);      // the finest resting droplets, never on the place of a note
    for (let i = 0, t = 0; i < M && t < 9000; t++) { const x = r(), y = r(), q = 0.16 + 0.5 * r() ** 5, R = Math.max(q * U, 0.8 * one); if (K.some((k) => Math.hypot((k.x - x) * W, (k.y - y) * H) < R + k.z * U * 1.9)) continue; e.set([x * W, y * H, R, 1.05, 0, r() * 6.3, 0, 1, 0, 0, 0, 0], i++ * 12); }
    fineBuf.put(e, M);
  }
  // Never much at once (his screen hangs on the same card): tiles of 128 x 128 points, one or two per picture. Until the new town is ready the old one stays, stretched
  function work() {
    for (let left = small ? 1 : 6e5; next && left > 0; left -= 16384 * TAPS[at % 3]) {
      const t = next[at], u = TOWN.use(); g.disable(g.BLEND); g.bindFramebuffer(g.FRAMEBUFFER, t.f); g.viewport(0, 0, t.w, t.h); g.uniform4fv(u.view, VIEW[at]); g.uniform1f(u.A, A); g.uniform1f(u.soft, SOFT[at]); g.uniform1f(u.win, at ? 1 : 0); g.uniform1i(u.taps, TAPS[at]); g.uniform3fv(u.bg, C.bg); g.uniform3fv(u.c1, C.a); g.uniform3fv(u.c2, C.b); g.uniform3fv(u.c3, C.c);
      g.enable(g.SCISSOR_TEST); g.scissor(tx, ty, 128, 128); g.bindVertexArray(G.empty); g.drawArrays(g.TRIANGLES, 0, 3); g.disable(g.SCISSOR_TEST);
      if ((tx += 128) >= t.w) { tx = 0; ty += 128; } if (ty < t.h) continue;
      ty = 0; g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); lamps(at++, townBuf); if (at > 2) { if (base) base.forEach((b) => b.free()); base = next; next = null; }
    }
  }
  const TAPS = [32, 12, 5], SOFT = [0.085, 0.008, 0.004], VIEW = [[0, 0, 1, 1], [0, 0, 1, 1], [-0.6, -0.6, 2.2, 2.2]], BIG = [1, 0.34, 0.3], GAIN = [1, 3.4, 6], EDGE = [0.24, 0.07, 0.3], RIM = [0.42, 0.75, 0.2];
  function lamps(i, buf) { const u = LAMP.use(); g.uniform4fv(u.view, VIEW[i]); g.uniform1f(u.A, A); g.uniform1f(u.big, BIG[i]); g.uniform1f(u.gain, GAIN[i]); g.uniform1f(u.edge, EDGE[i]); g.uniform1f(u.rim, RIM[i]); g.uniform2f(u.kinds, 1, i ? 0 : 1); buf.draw(); }

  function land(n, k, quiet) {      // a note lands on its drop
    const s = n.s * (n.h ? 0.75 : 1), to = k.z * (1.05 + 1.35 * s * s); k.q = Math.min(3 * k.z, Math.max(k.q, to * 0.8) + 0.24 * to); k.s = s; tone(n, k.c);
    if (quiet) return; k.age = 0; const o = rings[ring++ % rings.length]; o.x = k.x * W; o.y = k.y * H; o.r = k.z; o.s = s; o.age = 0; o.c = o.c || new Float32Array(3); o.c.set(k.c);
  }
  function letGo(k) { if (kit.still || runs.length > (small ? 9 : 14)) return; runs.push({ x: k.x * W, y: k.y * H, ox: k.x * W, oy: k.y * H, r: k.q * 0.86, v: 0, g: k.g, c: Float32Array.from(k.c), seed: k.seed * 9, next: 0, key: k }); k.q = k.rest * 0.55; }
  function forget(N) { gen++; went = -9; runs.length = 0; for (const b of beads) b.life = 0; for (const o of rings) o.age = 9; for (const k of K) { k.q = k.rest; k.g = k.warm = 0; k.age = 9; } for (const b of B) b.g = 0; g.bindFramebuffer(g.FRAMEBUFFER, wipe.f); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
    for (const n of N.recent(5)) if (n.p >= LOW - 0.5) { const k = K[Math.min(KEYS - 1, Math.round(n.p) - LOW)]; land(n, k, true); k.q = mix(k.rest, k.q, Math.exp(-Math.max(0, N.t - n.end) / 5)); } }      // what the last seconds left on the glass

  // a smooth, always equal up and down along the way of a runner: it sticks, slips and wanders a little, as water on glass does
  const wave = (x) => 0.5 + 0.25 * Math.sin(x) + 0.25 * Math.sin(x * 2.17 + 1.3);
  function move(dt) {
    for (let i = runs.length - 1; i >= 0; i--) {
      const r = runs[i], h = r.y / H; r.ox = r.x; r.oy = r.y; const want = (0.05 + 0.17 * r.r * wave(h * 31 + r.seed) ** 1.6) * H; r.v += (want - r.v) * (1 - Math.exp(-dt * 5)); r.y -= r.v * dt; r.x += Math.cos(h * 23 + r.seed) * r.v * dt * 0.16; r.r -= (dt * r.v / H) * 0.9; r.g *= Math.exp(-dt * 1.6);
      r.next -= r.v * dt; if (r.next < 0) { const b = beads[bead++ % beads.length]; b.seed = r.seed + bead; const a = wave(bead * 2.3); b.x = r.x + (a - 0.5) * r.r * U * 0.8; b.y = r.y + r.r * U * 1.7; b.r = (0.16 + 0.22 * a) * Math.min(1.6, r.r); b.life = 1; r.next = (1.6 + 5 * wave(bead * 1.7)) * U; }
      for (const k of K) if (k !== r.key && k.g < 0.05 && Math.abs(k.x * W - r.x) < (r.r + k.q) * U * 0.7 && Math.abs(k.y * H - r.y) < (r.r + k.q) * U * 0.8) { r.r = Math.min(3.2, Math.cbrt(r.r ** 3 + k.q ** 3)); k.q = k.rest * 0.3; }      // it drinks the resting drops on its way
      if (r.y < -4 * U || r.r < 0.5) { if (r.r < 0.5 && r.y > 0) { const b = beads[bead++ % beads.length]; b.x = r.x; b.y = r.y; b.r = r.r; b.life = 1; b.seed = r.seed; } runs.splice(i, 1); }
    }
    for (const b of beads) if (b.life > 0) b.life -= dt / 7;
  }

  function put(D, i, s, a, b, c, d, e, f, h, j, k, l, m, n) { i *= s; D[i] = a; D[i + 1] = b; D[i + 2] = c; D[i + 3] = d; D[i + 4] = e; D[i + 5] = f; if (s > 6) { D[i + 6] = h; D[i + 7] = j; } if (s > 8) { D[i + 8] = k; D[i + 9] = l; D[i + 10] = m; D[i + 11] = n; } }
  function draw(N) {
    if (!ready) return false; const dt = Math.min(0.05, N.dt || 0); work(); if (!base) return true; seen = Math.min(1, seen + Math.max(dt, 0.008) * 3);
    if ((N.jump || last < -5) && Math.abs(N.t - last) > 0.6) forget(N); last = N.t; paused = N.plays ? 0 : paused + dt; const flow = dt * Math.max(0, 1 - paused / 2.4);
    let most = 0; for (const k of K) { k.want = 0; k.long = 0; k.held = 0; } for (const b of B) b.want = 0;
    for (const n of N.on) {
      if (n.p < LOW - 0.5) { const b = B[Math.max(0, Math.round(n.p) - 23)]; b.want = Math.max(b.want, n.glow * (N.t > n.end ? 0.5 : 1)); continue; }
      const k = K[Math.min(KEYS - 1, Math.round(n.p) - LOW)], ended = N.t > n.end; if (n._rain !== gen) { n._rain = gen; n._ran = false; land(n, k, n.age > 0.25); }
      k.want = Math.max(k.want, n.glow); if (!ended) { k.held = 1; if (n.age > 0.25) k.q = Math.max(k.q, Math.min(2.8 * k.z, k.q + flow * 0.4 * n.s * k.z)); if (n.p < 92) k.long = Math.max(k.long, step(0.7, 2, n.d) * (0.4 + 0.6 * n.s)); }
      else if (!n._ran) { n._ran = true; if (k.q > 2.4 && !k.held && N.t - went > 0.4) { went = N.t; letGo(k); } }
    }
    for (const h of N.hits) if (h.band === 0) breath = Math.max(breath, h.s); breath *= Math.exp(-dt * 5); lum += (0.78 + 0.42 * N.loud - lum) * (1 - Math.exp(-dt * 1.5));

    let nl = 0, nw = 0, nd = 0, nr = 0;
    // the far lamps of the bass swell slowly and take their time to go
    for (const b of B) { b.g += (b.want - b.g) * (1 - Math.exp(-dt * (b.want > b.g ? 9 : 2.6))); if (b.g > most) most = b.g; const k = 0.055 + 0.62 * b.g; put(lampD, nl++, 8, b.x, b.y, ((7.5 + 7.5 * b.g) * U) / H, 0, C.b[0] * k, C.b[1] * k, C.b[2] * k, 0); if (b.g > 0.02) put(lampD, nl++, 8, b.x, b.y, (34 * U) / H, 1, C.b[0] * b.g * 0.16, C.b[1] * b.g * 0.16, C.b[2] * b.g * 0.16, 0); }
    for (const k of K) {
      k.g = k.want > k.g ? k.want : Math.max(k.want, k.g * Math.exp(-dt * 8)); k.warm += (k.long - k.warm) * (1 - Math.exp(-dt * (k.long > k.warm ? 1.8 : 1.3))); k.age += dt; if (!k.held) k.q += (k.rest - k.q) * (1 - Math.exp(-flow / 6)); most = Math.max(most, k.g, k.warm);
      const lit = k.g, open = 1 - Math.exp(-k.age * 14), x = k.x * W, y = k.y * H;
      if (lit > 0.01) { const a = lit * mix(0.5, 0.36, k.z); put(lampD, nl++, 8, k.x, k.y, ((2.2 + open * (3.2 + 4.2 * k.s)) * mix(0.35, 1, k.z) * U) / H, 0, k.c[0] * a, k.c[1] * a, k.c[2] * a, 0); }
      if (k.warm > 0.01) { const a = k.warm * 0.14; put(lampD, nl++, 8, k.x, k.y - 0.02, (30 * U) / H, 1, mix(k.c[0], C.c[0], 0.6) * a, mix(k.c[1], C.c[1], 0.6) * a, mix(k.c[2], C.c[2], 0.6) * a, 0); }
      const hit = kit.still ? 0 : k.s * Math.exp(-k.age * 8) * Math.cos(k.age * 34), R = Math.max(k.q * U * (1 + 0.42 * hit), one); put(dropD, nd++, 12, x, y - k.q * U * 0.1, R, (1.04 + 0.05 * k.q) * (1 - 0.25 * hit), 0.16 * Math.max(0, k.q - 1), k.seed, lit * 1.5, 0, k.c[0], k.c[1], k.c[2], 0);
      if (lit > 0.02 && k.z < 0.8) put(ringD, nr++, 8, x, y, (0.7 + 0.9 * lit) * U, -0.1, mix(k.c[0], C.ink[0], 0.35), mix(k.c[1], C.ink[1], 0.35), mix(k.c[2], C.ink[2], 0.35), lit * lit * 1.5 * (0.8 - k.z) / 0.42);
    }
    move(flow);
    for (const r of runs) { const v = r.v / H; put(wipeD, nw++, 6, r.ox, r.oy, r.x, r.y, r.r * U * 0.66, 1); put(dropD, nd++, 12, r.x, r.y, r.r * U * 0.82, 1.15 + 2.2 * Math.min(0.4, v), 0.75, r.seed, r.g, 0, r.c[0], r.c[1], r.c[2], 0); }
    for (const b of beads) if (b.life > 0) put(dropD, nd++, 12, b.x, b.y, Math.max(one * 0.7, b.r * U * Math.min(1, b.life * 2.2)), 1.1, 0.2, b.seed, 0, 0, 0, 0, 0, 0);
    for (const o of rings) if (o.age < 0.9) { o.age += dt; const e = kit.still ? 0.4 : 1 - Math.exp(-o.age * 5.5), a = o.s * o.s * Math.exp(-o.age * 5.2) * 0.8 * (0.35 + 0.65 * o.r); put(ringD, nr++, 8, o.x, o.y, (1.2 + e * (3 + 4.5 * o.s)) * o.r * U, (0.7 + 0.5 * o.s) * one, o.c[0], o.c[1], o.c[2], a); most = Math.max(most, a); }

    // 1. the three towns with their living lamps
    lampBuf.put(lampD, nl); [far, near, lens].forEach((t, i) => { g.bindFramebuffer(g.READ_FRAMEBUFFER, base[i].f); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, t.f); g.blitFramebuffer(0, 0, base[i].w, base[i].h, 0, 0, t.w, t.h, g.COLOR_BUFFER_BIT, g.LINEAR); g.bindFramebuffer(g.FRAMEBUFFER, t.f); g.viewport(0, 0, t.w, t.h); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); lamps(i, lampBuf); });
    g.bindTexture(g.TEXTURE_2D, lens.t); g.generateMipmap(g.TEXTURE_2D);
    // 2. the mist comes back slowly, the runners wipe it
    g.bindFramebuffer(g.FRAMEBUFFER, wipe.f); g.viewport(0, 0, wipe.w, wipe.h); if (flow > 0) { g.blendFunc(g.ZERO, g.CONSTANT_ALPHA); g.blendColor(0, 0, 0, Math.exp(-flow / 6)); FADE.use(); g.bindVertexArray(G.empty); g.drawArrays(g.TRIANGLES, 0, 3); }
    if (nw) { g.blendFunc(g.ONE, g.ONE); g.blendEquation(g.MAX); wipeBuf.put(wipeD, nw); const u = WIPE.use(); g.uniform2f(u.px, W, H); wipeBuf.draw(); g.blendEquation(g.FUNC_ADD); }
    // 3. the water
    g.blendFunc(g.ONE, g.ONE); g.bindFramebuffer(g.FRAMEBUFFER, water.f); g.viewport(0, 0, W, H); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); dropBuf.put(dropD, nd); let u = DROP.use(); g.uniform2f(u.px, W, H); tex(u.wipe, 0, wipe); fineBuf.draw(); dropBuf.draw();
    // 4. the pane, then its rings and sparks, then the glow
    light.begin(); u = PANE.use(); tex(u.far, 0, far); tex(u.near, 1, near); tex(u.lens, 2, lens); tex(u.wipe, 3, wipe); tex(u.water, 4, water); tex(u.tint, 5, tint); g.uniform2f(u.px, W, H); g.uniform1f(u.A, A); g.uniform1f(u.lum, seen * lum * (1 + 0.07 * breath)); g.uniform1f(u.dot1, 2.1 * one); g.uniform1f(u.deep, 0.35 * U); g.uniform3fv(u.ink, C.ink); g.uniform3fv(u.bg, C.bg); g.uniform3fv(u.c1, C.a); g.bindVertexArray(G.empty); g.drawArrays(g.TRIANGLES, 0, 3);
    ringBuf.put(ringD, nr); u = RING.use(); g.uniform2f(u.px, W, H); ringBuf.draw(); light.end({ glow: 0.55, bg: [0, 0, 0], shade: 0 });
    return N.plays || !!next || seen < 1 || paused < 2.5 || most > 0.012;
  }
  function tex(at, i, t) { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t.t); g.uniform1i(at, i); if (i) g.activeTexture(g.TEXTURE0); }

  return {
    size(w, h, px) {
      W = w; H = h; A = w / h; U = Math.sqrt(w * h) / 100; one = px || 1; light.size(w, h); for (const t of [far, near, lens, wipe, water, tint]) if (t) t.free();
      const a = Math.max(8, w >> 1), b = Math.max(8, h >> 1), lh = small ? 256 : 384, lw = Math.round(Math.min(1024, lh * A)); far = G.target(a, b); near = G.target(small ? a : Math.max(8, Math.round(w * 0.7)), small ? b : Math.max(8, Math.round(h * 0.7))); lens = G.target(lw, lh); wipe = G.target(a, b); water = G.target(w, h); tint = G.target(w, h);
      g.bindTexture(g.TEXTURE_2D, lens.t); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.generateMipmap(g.TEXTURE_2D);
      g.bindFramebuffer(g.FRAMEBUFFER, water.f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT1, g.TEXTURE_2D, tint.t, 0); g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]);
      runs.length = 0; for (const q of beads) q.life = 0; for (const o of rings) o.age = 9; paint();
    },
    colors(c) { C = { a: deep(kit.rgb(c.a)), b: deep(kit.rgb(c.b)), c: deep(kit.rgb(c.c)), d: deep(kit.rgb(c.d)), ink: kit.rgb(c.ink), bg: kit.rgb(c.bg) }; paint(); },
    draw, stop() { G.free(); },
  };
} });
