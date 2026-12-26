// score.js: the piece as its own score, travelling past a line of light. Left to right is time, up and down is pitch (a line at every C), each note as long as it sounds.
// What is still to come is dim, what sounds is lit up to the line, what has been stays as a trace. Below, small, the whole piece at once, with the place where we are.
// Jon, December 25, 2026, about the still picture of the fugue: "This is cool."
// A piece whose notes we wrote ourselves brings them along (now.score, made from the file <piece>.score.json beside it): then every voice has its own colour and the tune is thick
// and tied together, so that its shape can be seen. For all other music the notes found in the sound are drawn, coloured from low to high; overtones are thin.
Visual.add({ id: "score", name: "The score", make(canvas, kit) {
  "use strict";
  const G = Visual.gl(canvas); if (!G) throw new Error("no WebGL 2 here");
  const { g } = G, light = G.glow(), MAX = 1400, MAPMAX = 6000;
  // a = left, right, height above the bottom, radius (points); b = colour, light; c = where the line stands (points), how much brighter left of it, white heat, second height (a tie leans)
  const bar = G.program(`layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; uniform vec2 size; out vec2 at; flat out vec4 A; flat out vec4 B; flat out vec4 K;
    void main() { float e = a.w * 5. + 2.; vec2 s = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)), lo = vec2(a.x - e, min(a.z, c.w) - e), hi = vec2(a.y + e, max(a.z, c.w) + e); at = mix(lo, hi, s); A = a; B = b; K = c; gl_Position = vec4(at / size * 2. - 1., 0., 1.); }`,
    `in vec2 at; flat in vec4 A; flat in vec4 B; flat in vec4 K; out vec4 o;
    void main() { vec2 p = vec2(A.x + A.w, A.z), q = vec2(max(A.x + A.w, A.y - A.w), K.w), v = q - p; float h = clamp(dot(at - p, v) / max(dot(v, v), 1e-4), 0., 1.), d = length(at - p - v * h) - A.w;
      float body = 1. - smoothstep(-.7, .7, d), halo = exp(-max(d, 0.) / (A.w * .9 + .6)) * (1. - body), core = 1. - smoothstep(-A.w, -A.w * .25, d);
      float lit = 1. + K.y * (1. - smoothstep(K.x - 1.5, K.x + 1.5, at.x)), near = exp(-abs(at.x - K.x) / (A.w * 7. + 6.)) * step(.001, K.z);
      vec3 col = B.rgb * (body * lit + halo * .30 * (lit - 1. + near * K.z)) + (B.rgb * .5 + .5) * core * K.z * near * step(at.x, K.x + 1.); o = vec4(col * B.a, 1.); }`);
  const show = G.program(G.FULL, "in vec2 uv; out vec4 o; uniform sampler2D a; uniform float part; void main() { vec3 c = texture(a, uv).rgb; o = vec4(c * (uv.x < part ? 1. : .42), 1.); }");
  const list = (max) => { const L = { d: new Float32Array(12 * max), n: 0, m: G.many([4, 4, 4]), put(x0, x1, y, r, c, l, at, more, hot, y2) { if (L.n >= max) return; const D = L.d, i = L.n++ * 12; D[i] = x0; D[i + 1] = x1; D[i + 2] = y; D[i + 3] = r; D[i + 4] = c[0]; D[i + 5] = c[1]; D[i + 6] = c[2]; D[i + 7] = l; D[i + 8] = at; D[i + 9] = more; D[i + 10] = hot; D[i + 11] = y2 === undefined ? y : y2; } }; return L; };
  const bars = list(MAX), small = list(MAPMAX);
  let W = 2, H = 2, unit = 1, sec = 12, C = {}, map = null, stale = true, own = null, all = [], long = 0, lo = 40, hi = 90, dur = 1, breath = 0, on = 0, key = "";
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

  // the notes as this picture needs them: t, end, p, colour, thick (the tune), thin (an overtone), next = the following note of the tune in the same voice
  function read(N) {
    if (all.length && !stale && !N.jump && (N.score || null) === own) return;      // the list changes only with the piece, a jump or "how much it reacts"
    const src = N.score && N.score.notes && N.score.notes.length ? N.score : null, name = src ? "own" + src.notes.length : "found" + N.recent(1e9).length + N.soon(1e9).length; own = src; if (name === key && !stale) return; key = name;
    if (src) all = src.notes.map((n) => ({ t: n.t, end: n.end, p: n.p, v: n.voice, tune: !!n.tune, s: 0.8, h: 0, col: C.voice[n.voice % 5] }));
    else all = N.recent(1e9).concat(N.soon(1e9)).map((n) => ({ t: n.t, end: n.end, p: n.p, v: -1, tune: false, s: n.s, h: n.h, col: null }));
    all.sort((a, b) => a.t - b.t); const P = all.filter((n) => !n.h).map((n) => n.p).sort((a, b) => a - b); if (!P.length) return;
    lo = P[Math.floor(P.length * (own ? 0 : 0.02))] - 2; hi = P[Math.min(P.length - 1, Math.floor(P.length * (own ? 1 : 0.98)))] + 2; if (hi - lo < 30) { const m = (hi + lo) / 2; lo = m - 15; hi = m + 15; }
    dur = Math.max(N.part > 0.001 ? N.t / N.part : 0, ...all.slice(-40).map((n) => n.end), 1); const last = {};
    for (const n of all) { if (!n.col) { const k = Math.max(0, Math.min(2.999, ((n.p - lo) / (hi - lo)) * 3)), i = Math.floor(k); n.col = mix(C.range[i], C.range[i + 1], k - i); } if (n.tune) { const b = last[n.v]; if (b && n.t - b.end < 0.45 && Math.abs(n.p - b.p) < 13) b.next = n; last[n.v] = n; } }
    long = 0; for (const n of all) long = Math.max(long, (n.next ? n.next.t : n.end) - n.t); stale = true;
  }
  // the first note that can still be seen when the left edge stands at the time t
  const first = (t) => { let a = 0, b = all.length; while (a < b) { const m = (a + b) >> 1; if (all[m].t < t - long - 1) a = m + 1; else b = m; } return a; };
  const FLOOR = 0.2, y = (p) => H * (FLOOR + (0.955 - FLOOR) * Math.max(-0.02, Math.min(1.02, (p - lo) / (hi - lo))));
  const paint = (L, into, w, h) => { L.m.put(L.d, L.n); const u = bar.use(); g.uniform2f(u.size, w, h); L.m.draw(4); };

  // the whole piece, small, drawn once
  function build() {
    stale = false; if (!map) return; small.n = 0; const step = Math.max(1, Math.ceil(all.length / MAPMAX));
    for (let i = 0; i < all.length; i += step) { const n = all[i], r = Math.max(0.55 * unit, n.tune ? 1.25 * unit : 0.6 * unit), x0 = W * (0.03 + 0.94 * (n.t / dur)), x1 = W * (0.03 + 0.94 * (n.end / dur)); if (n.h) continue; small.put(x0, Math.max(x1, x0 + r * 2), map.h * (0.1 + 0.8 * Math.max(0, Math.min(1, (n.p - lo) / (hi - lo)))), r, n.col, n.tune ? 0.8 : own ? 0.3 : 0.22 + 0.2 * n.s, -99, 0, 0); }
    g.bindFramebuffer(g.FRAMEBUFFER, map.f); g.viewport(0, 0, map.w, map.h); g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); paint(small, map, map.w, map.h);
  }

  return {
    size(w, h) { W = w; H = h; unit = Math.max(0.8, Math.min(w / 1100, h / 560)) * (kit.small ? 1.25 : 1); sec = Math.max(6, Math.min(15, (w / h) * 6.2)); light.size(w, h); if (map) map.free(); map = G.target(w, Math.max(8, Math.round(h * 0.125))); stale = true; },
    colors(c) { for (const k in c) C[k] = kit.rgb(c[k]); C.voice = [C.a, C.b, C.c, C.d, C.ink].map((x) => x.map((v) => v ** 1.5)); C.range = [C.d, C.b, C.a, C.c].map((x) => x.map((v) => v ** 1.5)); C.ground = C.bg.map((v) => v * 0.5); stale = true; },
    draw(N) {
      read(N); if (stale) build(); bars.n = 0; on += ((N.plays ? 1 : 0) - on) * (1 - Math.exp(-N.dt * 5)); for (const h of N.hits) if (h.band === 0) breath = Math.max(breath, h.s * 0.35); breath *= Math.exp(-N.dt * 6);
      const pps = W / sec, line = W * 0.42, page = sec * 0.9, from = kit.still ? Math.floor(N.t / page) * page - sec * 0.05 : N.t - line / pps, X = (t) => (t - from) * pps, now = X(N.t), top = H * 0.965, grey = mix(C.bg, C.ink, 0.35);
      for (let p = Math.ceil(lo / 12) * 12; p <= hi; p += 12) bars.put(-9, W + 9, y(p), 0.5 * unit, grey, 0.13, -99, 0, 0);
      if (N.beat.sure > 0.5 || own) { const b = N.beat.bpm ? 60 / N.beat.bpm : 0; if (b) { const t0 = N.t - (N.beat.n + N.beat.phase) * b; for (let i = Math.max(0, Math.ceil((from - t0) / b)); t0 + i * b < from + sec; i++) { const x = X(t0 + i * b); for (let p = Math.ceil(lo / 12) * 12; p <= hi; p += 12) bars.put(x - unit, x + unit, y(p), 0.9 * unit, grey, 0.2, -99, 0, 0); } } }
      const R = Math.max(1.3 * unit, Math.min(4.6 * unit, (H * 0.36) / (hi - lo)));
      for (let i = first(from); i < all.length; i++) {
        const n = all[i]; if (n.t > from + sec + 1) break; if (n.end < from - 1 && !(n.next && n.next.t > from - 1)) continue;
        const x0 = X(n.t), x1 = Math.max(X(n.end) - 1.2 * unit, x0 + 2.2 * unit), sounds = N.t >= n.t && N.t < n.end + 0.5, age = N.t - n.t, r = n.tune ? R * 1.25 : n.h ? R * 0.42 : own ? R * 0.62 : R * (0.55 + 0.45 * n.s), yy = y(n.p);
        const glow = sounds ? on * Math.min(1, age / 0.012 + 0.3) * (0.45 + 0.55 * Math.exp(-age * 2.4)) * (N.t > n.end ? Math.exp(-(N.t - n.end) * 7) : 1) : 0, was = N.t > n.end, base = (n.tune ? 0.6 : own ? 0.34 : 0.22 + 0.2 * n.s) * (n.h ? 0.55 : 1) * (was ? 0.72 : 1);
        bars.put(x0, x1, yy, r * (1 + 0.16 * glow), n.col, base * (1 + glow * 1.2), sounds ? Math.min(now, x1 + 9 * unit) : now, sounds ? glow * 2.6 : 0, glow * (n.tune ? 1.5 : 1.05));
        if (n.next) bars.put(x1 - r, X(n.next.t) + r, yy, 0.55 * unit, n.col, was ? 0.34 : 0.2, -99, 0, 0, y(n.next.p));
      }
      light.begin(); paint(bars, null, W, H);
      g.viewport(0, Math.round(H * 0.035), W, map.h); { const u = show.use(); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, map.t); g.uniform1i(u.a, 0); g.uniform1f(u.part, 0.03 + 0.94 * Math.min(1, N.t / dur)); g.bindVertexArray(G.empty); g.drawArrays(g.TRIANGLES, 0, 3); } g.viewport(0, 0, W, H);
      bars.n = 0; const ink = mix(C.ink, C.a, 0.25), k = 0.10 + 0.10 * on + breath * 0.3; for (let i = 0; i < 14; i++) { const a = H * (FLOOR - 0.01) + ((top - H * (FLOOR - 0.01)) * i) / 14, b = H * (FLOOR - 0.01) + ((top - H * (FLOOR - 0.01)) * (i + 1)) / 14; bars.put(now - 0.6 * unit, now + 0.6 * unit, a, 0.6 * unit, ink, k * Math.sin((Math.PI * (i + 0.5)) / 14), -99, 0, 0, b); }
      const mx = W * (0.03 + 0.94 * Math.min(1, N.t / dur)); bars.put(mx - 0.6 * unit, mx + 0.6 * unit, H * 0.04, 0.6 * unit, ink, 0.4, -99, 0, 0, H * 0.155); paint(bars, null, W, H);
      light.end({ glow: 0.5, bg: C.ground, shade: 1 });
      return N.plays || on > 0.01 || breath > 0.01;
    },
    stop() { G.free(); },
  };
} });
