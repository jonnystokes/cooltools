/* voice-kit.js 2.6.4: read aloud for the Cool tools programs (Projects\voice-kit\README.md). One source: that folder's
   src\ , built by its build.py; a program's build copies this file in. Never edit a copy. */
/* ==== src/core.js ==== */
// core.js: the kit's small shared parts. Voice Kit 1.0 (README.md).
//   VKLOG(type, message, data?)   the kit's own log (12-hour times). Also a global `log` where the page has none (the model
//                                 engines copied from the Book reader call log("voice", ...)); a page that has its own
//                                 log keeps it, and the kit's lines go to it too.
//   VOICEKIT_LOG.lines / .on(fn)  the lines kept (500), and who wants each new one.
//   Emitter(), Store(app)         a tiny event emitter; the per-app settings (localStorage "voice-kit:<app>").
// Nothing here runs anything: it only defines.
(function () {
  const g = globalThis;
  const pad = (n, w) => String(n).padStart(w || 2, "0");
  const clock = (d) => `${d.getHours() % 12 || 12}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)} ${d.getHours() < 12 ? "AM" : "PM"}`;
  const lines = [], watchers = new Set();
  const own = function log(type, message, data) {
    let msg = String(message);
    if (data !== undefined) { try { msg += " " + (typeof data === "string" ? data : data && data.message ? data.message : JSON.stringify(data)); } catch (e) {} }
    const line = { t: clock(new Date()), type: String(type), msg: msg.slice(0, 2000) };
    lines.push(line);
    if (lines.length > 500) lines.shift();
    for (const f of watchers) { try { f(line); } catch (e) {} }
    return line;
  };
  if (typeof g.log !== "function") g.log = own;
  // The kit's own lines: always kept; also given to the page's log when it has one.
  const host = () => (g.log !== own && typeof g.log === "function" ? g.log : null);      // looked up each time: a page may replace its log after the kit loaded
  g.VKLOG = function (type, message, data) {
    const line = own(type, message, data);
    const h = host();
    if (h) { try { h(type, message, data); } catch (e) {} }
    return line;
  };
  g.VOICEKIT_LOG = { lines, clock, on(fn) { watchers.add(fn); return () => watchers.delete(fn); } };

  g.VKCORE = {
    Emitter() {
      const map = new Map();
      return {
        on(name, fn) { if (!map.has(name)) map.set(name, new Set()); map.get(name).add(fn); return () => map.get(name).delete(fn); },
        emit(name, ...a) { for (const f of Array.from(map.get(name) || [])) { try { f(...a); } catch (e) { console.error("voice-kit listener failed", e); } } },
      };
    },
    // The settings of one app, kept in this browser. defaults say which keys exist; anything else is ignored.
    Store(app, defaults) {
      const key = "voice-kit:" + app;
      let data = Object.assign({}, defaults);
      try { const raw = JSON.parse(localStorage.getItem(key)); if (raw && typeof raw === "object") for (const k of Object.keys(defaults)) if (k in raw && typeof raw[k] === typeof defaults[k] || (k in raw && defaults[k] === null)) data[k] = raw[k]; } catch (e) {}
      const em = VKCORE.Emitter();
      const save = () => { try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) {} };
      return {
        key,
        get: (k) => data[k],
        all: () => Object.assign({}, data),
        set(k, v) { if (!(k in defaults) || data[k] === v) return; data[k] = v; save(); em.emit("change", [k]); },
        patch(o) { const ch = []; for (const [k, v] of Object.entries(o)) if (k in defaults && data[k] !== v) { data[k] = v; ch.push(k); } if (ch.length) { save(); em.emit("change", ch); } },
        reset() { data = Object.assign({}, defaults); save(); em.emit("change", Object.keys(defaults)); },
        on: em.on,
      };
    },
  };
})();

/* ==== src/engine.js ==== */
// engine.js: what every voice offers the player, and the registry of voices. An engine is
//   { id, name, voices: [{ id, name }], can: { timing, reroll, copies }, sampleRate, maxChars?, hidden?,
//     init(opts), synth(piece, opts) -> Promise<{ audio: Float32Array, sampleRate, words? }>, stop() }
// init(opts) loads the voice (opts: voice, runOn, precision, pace, steps, copies from the settings;
// calling it again with the same opts does nothing); synth makes one piece's sound from piece.speech
// (words: [[word, from, to], ...] in seconds when can.timing); stop() abandons the work in progress
// and keeps the model loaded. maxChars (the browser voices' 220 for online voices) cuts the pieces
// shorter. A voice that speaks for itself (the device makes the sound: the browser voices) has
// speak(piece, opts, { boundary(chars) }) -> Promise<{ chars, ms, stuck?, cancelled? }> instead of
// synth, resolving when the piece has been said (opts.from: say it from that character on; boundary
// is called with the character position of each word as it is spoken), plus position() ->
// { chars, estimated } for where it has got to and hasBoundaries() -> true / false / null (unknown)
// for whether this voice gives word boundaries; stop() cancels what is being said, and the promise
// resolves { cancelled: true }. describe(caps, runOn, voice) tells the Settings window which knobs
// apply to this voice and what the device can run: { runOn: [{ id: "gpu" | "cpu", label, off }],
// precisions: [{ id, label, size, off }], pace, steps, copies (booleans: the knob applies), speaker
// (the number of speakers of a multi-speaker voice, else 0) }, where `off` is a short reason the
// value can't be used here ("" when it can): the window greys it with that reason. caps is
// VOICEWORK.gpu()'s answer. A model engine also has files(opts) -> [{ url, size }] (the files that voice
// setting needs: the fit check, Save's download, Voice_data.zip) and catalog() -> [{ owner, files }] (every
// file it can use, by owner: Settings → Storage's list and its Delete per voice); `kind` (natural, light, experimental, device: the plain names, below). No fallbacks (PLAN.md): an engine asked for a setting it cannot run here
// fails at init or synth with a plain reason; `cannot` marks a setting that can't run on this device,
// `fatal` one that gave broken sound; the player stops the reading with the message. ENGINE.register(engine)
// adds one (steps 4b and 5); ENGINE.get(id); ENGINE.list() gives the ones for the voice list;
// ENGINE.parse("kokoro:af_heart") splits a voice setting. Built in: the `tone` voice, a quiet short tone
// per piece for the tests and for checking the player with nothing downloaded (hidden from the voice
// list; reachable as voice "tone:tone").
(function () {
  const engines = new Map();

  function register(e) {
    if (!e || !e.id || (typeof e.synth !== "function" && typeof e.speak !== "function") || typeof e.init !== "function") throw new Error("an engine needs an id, init and synth (or speak)");
    engines.set(e.id, Object.assign({ name: e.id, voices: [{ id: e.id, name: e.id }], can: {}, sampleRate: 24000, stop() {} }, e));
    return engines.get(e.id);
  }

  // ---- The tone voice: perChar ms per character (min 0.4 s), a 220 Hz sine at a tenth of full scale
  // with short fades; word times spread over the speech words by their length. For the tests:
  // failNext (the next n pieces fail), hangNext (the next n never answer), delayMs (each piece waits).
  const tone = {
    id: "tone", name: "Test tone", hidden: true,
    voices: [{ id: "tone", name: "Tone" }],
    can: { timing: true, reroll: false, copies: false },
    sampleRate: 24000,
    perChar: 50, failNext: 0, hangNext: 0, delayMs: 0,
    ready: false, inits: 0, stops: 0,
    async init() { this.ready = true; this.inits++; },
    stop() { this.stops++; },
    describe() { return { runOn: [], precisions: [], pace: false, steps: false, copies: false, speaker: 0 }; },
    async synth(piece) {
      if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
      if (this.hangNext > 0) { this.hangNext--; await new Promise(() => {}); }
      if (this.failNext > 0) { this.failNext--; throw new Error("tone test failure (asked for)"); }
      const speech = String(piece && piece.speech || piece || "");
      const rate = this.sampleRate;
      const sec = Math.max(0.4, speech.length * this.perChar / 1000);
      const n = Math.round(sec * rate);
      const audio = new Float32Array(n);
      const fade = Math.min(n >> 1, Math.round(rate * 0.02));
      const k = 2 * Math.PI * 220 / rate;
      for (let i = 0; i < n; i++) {
        const env = i < fade ? i / fade : i >= n - fade ? (n - i) / fade : 1;
        audio[i] = 0.1 * env * Math.sin(k * i);
      }
      return { audio, sampleRate: rate, words: spread(speech, 0, sec) };
    },
  };

  // The words of text spread over [from, to] seconds by length: [[word, from, to], ...].
  function spread(text, from, to) {
    const words = String(text).split(/\s+/).filter(Boolean);
    const total = words.reduce((n, w) => n + w.length + 1, 0) || 1;
    const out = [];
    let at = from;
    for (const w of words) {
      const end = at + (to - from) * (w.length + 1) / total;
      out.push([w, at, end]);
      at = end;
    }
    return out;
  }

  register(tone);

  // ---- The silent-chunk check (job 4, BUGS 9: Supertonic's "Huh?" / "Hmph." came out silent) ---------
  // A chunk whose text has letters or digits must have some sound: silence(audio, rate, text) gives null
  // when it has, else { why, voicedMs, peak }: all silent (peak under 0.001) or near-silent (under
  // MIN_VOICED_MS of 10 ms windows with an RMS of VOICED_RMS or more; the quietest real word, a soft
  // "Hmph.", is well over 100 ms of such windows). Supertonic (seed-based) makes such a chunk again with a
  // new seed (engines/supertonic.js); the other model voices are deterministic, so the player only logs it.
  const VOICED_RMS = 0.01, MIN_VOICED_MS = 60;
  function silence(audio, rate, text) {
    if (!/[\p{L}\p{N}]/u.test(String(text || ""))) return null;
    if (!audio || !audio.length || !(rate > 0)) return { why: "no sound at all", voicedMs: 0, peak: 0 };
    const win = Math.max(1, Math.round(rate / 100));
    let peak = 0, voiced = 0;
    for (let s = 0; s < audio.length; s += win) {
      const e = Math.min(audio.length, s + win);
      let sum = 0;
      for (let i = s; i < e; i++) { const v = audio[i]; sum += v * v; const m = v < 0 ? -v : v; if (m > peak) peak = m; }
      if (Math.sqrt(sum / (e - s)) >= VOICED_RMS) voiced += e - s;
    }
    const voicedMs = Math.round(voiced / rate * 1000);
    if (peak < 0.001) return { why: "all silent", voicedMs, peak };
    if (voicedMs < MIN_VOICED_MS) return { why: `near-silent (${voicedMs} ms of voice in ${(audio.length / rate).toFixed(1)} s, peak ${peak.toFixed(3)})`, voicedMs, peak };
    return null;
  }

  // ---- Another sample rate (2026-12-20, OTHER-LANGUAGES.md): another voice's piece put into the reading's one MP3 stream at
  // the reading voice's rate (Kokoro Chinese's 24 kHz beside Piper's 22.05 kHz). A windowed sinc (a Hann window over 12
  // samples each side, low-passed below the lower rate's limit when going down), its weights in a table of 256 phases:
  // about 24 multiplications a sample, a few ms for a second of sound. Gives a new Float32Array (the same one when the
  // rates are the same).
  function resample(a, from, to) {
    if (!(from > 0 && to > 0) || from === to || !a || !a.length) return a;
    const ratio = from / to, cut = Math.min(1, to / from), W = 12, P = 256, T = 2 * W;
    const table = new Float32Array((P + 1) * T);
    for (let p = 0; p <= P; p++) {
      let sum = 0;
      for (let j = 0; j < T; j++) {
        const d = p / P + W - 1 - j, sd = d * cut;            // the distance from the output sample to input sample c - W + 1 + j
        const w = (sd === 0 ? 1 : Math.sin(Math.PI * sd) / (Math.PI * sd)) * (Math.abs(d) >= W ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * d / W));
        table[p * T + j] = w; sum += w;
      }
      if (sum) for (let j = 0; j < T; j++) table[p * T + j] /= sum;
    }
    const n = Math.max(1, Math.round(a.length / ratio)), out = new Float32Array(n), last = a.length - 1;
    for (let i = 0; i < n; i++) {
      const x = i * ratio, c = Math.floor(x), row = Math.round((x - c) * P) * T, k0 = c - W + 1;
      let s = 0;
      if (k0 >= 0 && k0 + T - 1 <= last) for (let j = 0; j < T; j++) s += a[k0 + j] * table[row + j];
      else for (let j = 0; j < T; j++) { const k = k0 + j; if (k >= 0 && k <= last) s += a[k] * table[row + j]; }
      out[i] = s;
    }
    return out;
  }

  // ---- The quiet edges (2026-12-22, joins without a gap): every voice puts silence before and after what it says (Kokoro about 0.3 and 0.7 s), so pieces put
  // one after another had over a second of dead air between them. trim(audio, rate) takes the silence off both ends and leaves HEAD and TAIL seconds of
  // what is there (a soft "h" or "s" begins and ends under the level), with short fades so nothing clicks. What is quiet: 5 ms windows under 2 % of the
  // loudest one (at least 0.0025). Gives { audio, head, tail } (the seconds taken off); a sound that is quiet all through comes back as it is.
  const HEAD = 0.04, TAIL = 0.06;
  function trim(audio, rate) {
    const none = { audio, head: 0, tail: 0 };
    if (!audio || !audio.length || !(rate > 0)) return none;
    const w = Math.max(1, Math.round(rate / 200)), n = Math.floor(audio.length / w), lv = new Float32Array(n);
    let top = 0;
    for (let k = 0; k < n; k++) { let e = 0; for (let i = k * w; i < (k + 1) * w; i++) e += audio[i] * audio[i]; lv[k] = Math.sqrt(e / w); if (lv[k] > top) top = lv[k]; }
    const quiet = Math.max(0.0025, top * 0.02);
    if (!(top > quiet)) return none;
    let a = 0, b = n - 1;
    while (a < n && lv[a] <= quiet) a++;
    while (b > a && lv[b] <= quiet) b--;
    const from = Math.max(0, a * w - Math.round(HEAD * rate)), to = Math.min(audio.length, (b + 1) * w + Math.round(TAIL * rate));
    if (from < rate * 0.01 && audio.length - to < rate * 0.01) return none;
    const out = audio.slice(from, to), fi = Math.min(out.length >> 1, Math.round(rate * 0.003)), fo = Math.min(out.length >> 1, Math.round(rate * 0.01));
    if (from > 0) for (let i = 0; i < fi; i++) out[i] *= i / fi;
    if (to < audio.length) for (let i = 0; i < fo; i++) out[out.length - 1 - i] *= i / fo;
    return { audio: out, head: from / rate, tail: (audio.length - to) / rate };
  }

  // ---- A voice's gender (2026-12-21, VOICE-SYSTEM.md; Jon: "that way you will know to use a male or female Chinese voice
  // alongside it. you can add that flag to all the other voices in our list"): "male", "female" or "" (unknown). An engine
  // with gender(voice) of its own says it (an app's engine: Home Link's conversation voice and its clones); else by the
  // engine's naming: Kokoro's ids (af_ / am_, the same for the other languages), Supertonic's F1..F5 and M1..M5, Piper's
  // speakers by name (the multi-speaker ones unknown), a browser voice by the words in its name, the PC's voice by the voice
  // it makes. genderOf("engine:voice").
  const PIPER_GENDER = { amy: "female", lessac: "female", kristin: "female", kathleen: "female", ljspeech: "female", hfc_female: "female", jenny_dioco: "female", alba: "female",
    cori: "female", southern_english_female: "female", huayan: "female", ryan: "male", joe: "male", alan: "male", john: "male", kusal: "male", norman: "male", bryce: "male",
    hfc_male: "male", danny: "male", northern_english_male: "male", carlfm: "male", sam: "male" };
  const SAYS_FEMALE = /\b(female|woman|zira|hazel|susan|samantha|karen|moira|tessa|fiona|victoria|veena|catherine|libby|sonia|jenny|aria|michelle|emma|ava|allison|serena|nicky|kathy|flo|grandma|sandy|shelley|heera|huihui|yaoyao|xiaoxiao|xiaoyi|tingting|meijia|sinji|hanhan|kyoko|haruka|ayumi|nanami|sunhi|heami|irina|svetlana|elena|helena|paulina|monica|amelie|anna|alice|ellen|sara|zuzana|ioana|yelda|damayanti|lekha|kanya)\b/i;
  const SAYS_MALE = /\b(male|man|david|mark|george|james|guy|ryan|daniel|alex|fred|thomas|oliver|arthur|aaron|reed|rocko|eddy|grandpa|ralph|bruce|junior|kangkang|yunxi|yunyang|ichiro|keita|otoya|injoon|pavel|dmitry|stefan|pablo|jorge|diego|luca|xander|maged|rishi|ravi)\b/i;
  function genderOf(spec) {
    let s = String(spec || "");
    if (/^mine:/.test(s) && globalThis.VOICES) { const r = VOICES.resolve(s); if (r && r.sex) return r.sex; if (r) s = r.voice; }
    if (/^clip:/.test(s)) s = "pocket:" + s;          // (a voice made from a recording: Pocket TTS)
    const i = s.indexOf(":"), id = i < 0 ? s : s.slice(0, i), v = i < 0 ? "" : s.slice(i + 1), E = engines.get(id);
    if (E && typeof E.gender === "function") { try { const g = E.gender(v); if (g === "male" || g === "female") return g; } catch (e) {} }
    if (id === "kokoro" || id === "kokorozh") return /^[a-z]f_/.test(v) ? "female" : /^[a-z]m_/.test(v) ? "male" : "";
    if (id === "supertonic") return /^F\d/i.test(v) ? "female" : /^M\d/i.test(v) ? "male" : "";
    if (id === "piper" || id === "piperzh") { const m = /^[a-z]{2,3}_[A-Z]{2}-([a-z_]+?)-(?:x_low|low|medium|high)$/.exec(v); return (m && PIPER_GENDER[m[1]]) || ""; }
    if (id === "webspeech") {
      let name = v;
      if (E) { const x = (E.list || []).find((y) => (y.voiceURI || y.name) === v || y.name === v) || (!v ? E.voice : null); if (x) name = x.name; }
      return SAYS_FEMALE.test(name) ? "female" : SAYS_MALE.test(name) ? "male" : "";
    }
    if (id === "cloud") return v && v !== "pc" ? genderOf(v) : "";
    return "";
  }

  // The voice order (PLAN.md): best-sounding first; the voice list follows it.
  const ORDER = ["kokoro", "pocket", "piper", "supertonic", "webspeech"];   // (pocket: Home Link's voices on the PC, engines/pocket.js)
  const rank = (e) => { const i = ORDER.indexOf(e.id); return i < 0 ? ORDER.length : i; };
  const parse = (setting) => { const [engine, ...rest] = String(setting || "").split(":"); return { engine, voice: rest.join(":") || engine }; };

  // ---- Plain words (Jon's plan 4.4, 2026-11-09): what the Settings window, the first-run window and their messages say
  // instead of the family names and the file names. An engine's `kind`: natural (Kokoro: sounds the most human), light
  // (Piper: small and quick), experimental (Supertonic: may slur), device (the browser's own voices). The family names,
  // fp32 and the rest stay in the More folds, Debug and the log.
  const KIND_NAME = { natural: "Natural", light: "Light", experimental: "Experimental", pocket: "Pocket TTS" };
  const GRADE_WORD = { A: "best", "A-": "very good", "B-": "good" };            // Kokoro's makers' grades; C and lower: no word
  const QUALITY = { fp32: "Full quality", fp16: "Half size", q8: "Small (8-bit)", q4: "4-bit", q4f16: "4-bit, half size" };
  // The device in a word: the host's (the reader's play bar says "tablet" too), else from the user agent.
  const device = () => (globalThis.VKPLAY && VKPLAY.host && VKPLAY.host.device) || (globalThis.PLAYBAR && PLAYBAR.device) ||
    (typeof navigator !== "undefined" && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || "") ? "phone" : "computer");
  // "graphics chip" on a phone or tablet, "graphics card" on a computer.
  const chipWord = () => (device() === "computer" ? "graphics card" : "graphics chip");
  // A kind's group name: "Natural voices" ... "This phone's own voices".
  const kindName = (kind) => (kind === "device" ? `This ${device()}'s own voices` : KIND_NAME[kind] ? `${KIND_NAME[kind]} voices` : "Other voices");
  // A voice in plain words: "Heart · US female · best", "Amy · US · faster" (Amy's low copy beside her medium one),
  // "Male 3", "This phone's default voice", a browser voice by its own name.
  function voiceLabel(id) {
    if (/^mine:/.test(id) && globalThis.VOICES) { const v = VOICES.resolve(id); return (v && v.name) || "A voice of yours"; }
    const p = parse(id), E = engines.get(p.engine);
    if (!E) return String(id || "");
    if (E.id === "webspeech" && (!p.voice || p.voice === E.id)) return `This ${device()}'s default voice`;
    const vo = (E.voices || []).find((x) => x.id === p.voice);
    if (!vo) return p.voice;
    if (E.id === "kokoro") { const m = /^(.*?) \((.*)\)/.exec(vo.name.replace(/, grade .*$/, "")); return m ? `${m[1]} · ${m[2]}${GRADE_WORD[vo.grade] ? " · " + GRADE_WORD[vo.grade] : ""}` : vo.name; }
    if (E.id === "piper") {
      const [lang, name, quality] = String(vo.id).split("-");
      const twin = quality !== "medium" && (E.voices || []).some((x) => x.id === `${lang}-${name}-medium`);
      return `${name.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())} · ${lang === "en_GB" ? "UK" : "US"}${twin ? (quality === "low" ? " · faster" : " · " + quality) : ""}`;
    }
    if (E.id === "supertonic") return vo.name.replace(/\s*\([A-Z]\d+\).*$/, "");
    return vo.name;
  }

  globalThis.ENGINE = {
    register, ORDER, parse,
    get: (id) => engines.get(id) || null,
    list: () => Array.from(engines.values()).filter((e) => !e.hidden).sort((a, b) => rank(a) - rank(b)),
    ids: () => Array.from(engines.keys()),
    spread, silence, resample, trim, HEAD, TAIL, genderOf, VOICED_RMS, MIN_VOICED_MS,
    KIND_NAME, GRADE_WORD, QUALITY, chipWord, kindName, voiceLabel,
    // The kind of the voice a setting names ("natural" ... "device"; "" for one not in this build).
    kindOf: (setting) => { const E = engines.get(parse(setting).engine); return (E && E.kind) || ""; },
  };
})();

/* ==== src/act.js ==== */
// act.js: how a line is said, done to the finished sound, so it works with every voice (2026-12-22, the voices that act; Jon: "whispering, yelling, crying").
// A voice that can act by itself does it better and says so (its answer's `acted`); this does what is left.
//   ACT.apply(audio, rate, { loud, tempo, level }) -> audio     loud: "whisper" | "soft" | "" | "loud" | "shout"; tempo: 0.8 ... 1.25 (1 = as it is);
//                                                              level: 0 ... 1, how much acting ("How much acting", 0 = none)
//   ACT.whisper(audio, rate)     the voice's tone taken out: each 25 ms its vowel shape (linear prediction, 1 filter pole per kHz and four more) is kept and
//                                blown with noise instead of the vocal cords, so the words stay clear and the speaker's mouth stays his
//   ACT.stretch(audio, x)        x times as fast with the pitch kept (WSOLA: pieces of 30 ms laid over each other where they fit best)
//   ACT.shelf(audio, rate, hz, db)   brighter or duller above hz
//   ACT.press(audio, amount)     quiet parts louder (a raised voice has less difference between loud and quiet)
// Pure functions on Float32Array: no page, no worker, nothing at load. A second of sound takes a few ms.
(function () {
  // The pitch kept, the time changed. The next piece is taken where it fits the end of the one before best (within 8 ms).
  function stretch(a, x, rate) {
    if (!(x > 0) || Math.abs(x - 1) < 0.02 || !a || a.length < 2000) return a;
    const r = rate || 24000, N = Math.round(r * 0.03) & ~1, H = N >> 1, S = Math.round(r * 0.008), out = new Float32Array(Math.ceil(a.length / x) + N), win = new Float32Array(N);
    for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / N);
    let at = 0, o = 0, end = 0;
    for (; ; o += H) {
      const want = Math.round(o * x);
      if (want + N >= a.length || o + N >= out.length) break;
      let best = want;
      if (o > 0) {                                     // the sound that would have followed the last piece: at + H
        const ref = at + H;
        if (ref + H < a.length) {
          let top = -Infinity;
          for (let c = Math.max(0, want - S); c <= Math.min(a.length - N - 1, want + S); c += 2) { let s = 0, e = 1e-9; for (let k = 0; k < H; k += 4) { s += a[ref + k] * a[c + k]; e += a[c + k] * a[c + k]; } s /= Math.sqrt(e); if (s > top) { top = s; best = c; } }
        }
      }
      for (let i = 0; i < N; i++) out[o + i] += a[best + i] * win[i];
      at = best; end = o + N;
    }
    if (!end) return a;
    const first = Math.min(H, a.length);              // the first half window is alone: as it was
    for (let i = 0; i < first; i++) out[i] = a[i];
    return out.slice(0, end - (H >> 1));
  }

  // The voice without its tone: a whisper.
  function whisper(a, rate) {
    const P = Math.round(rate / 1000) + 4, N = Math.round(rate * 0.025) & ~1, H = N >> 1, out = new Float32Array(a.length + N), win = new Float32Array(N);
    for (let i = 0; i < N; i++) win[i] = Math.sin(Math.PI * (i + 0.5) / N);      // (laid over itself with its square: even)
    const f = new Float32Array(N), R = new Float64Array(P + 1), c = new Float64Array(P + 1), t = new Float64Array(P + 1), y = new Float64Array(N + P);
    let seed = 1234567;
    const noise = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 2147483648 - 1; };
    for (let s = 0; s + N <= a.length; s += H) {
      let e0 = 0, last = s > 0 ? a[s - 1] : 0;
      for (let i = 0; i < N; i++) { const v = a[s + i]; e0 += v * v; f[i] = (v - 0.9 * last) * win[i]; last = v; }   // (the highs lifted first: the filter then sees the vowels, not the tone)
      const rms = Math.sqrt(e0 / N);
      if (rms < 0.0008) continue;
      for (let k = 0; k <= P; k++) { let v = 0; for (let i = k; i < N; i++) v += f[i] * f[i - k]; R[k] = v; }
      R[0] = R[0] * 1.001 + 1e-9;
      c.fill(0); c[0] = 1;
      let err = R[0];
      for (let i = 1; i <= P; i++) {
        let v = R[i];
        for (let j = 1; j < i; j++) v += c[j] * R[i - j];
        const g = -v / err;
        for (let j = 0; j <= i; j++) t[j] = c[j] + (i - j >= 0 && j > 0 ? g * c[i - j] : 0);
        for (let j = 1; j <= i; j++) c[j] = t[j];
        err *= 1 - g * g;
        if (err <= 0) { err = 1e-9; break; }
      }
      y.fill(0);
      let e1 = 1e-12;
      for (let i = 0; i < N; i++) { let v = noise(); for (let j = 1; j <= P; j++) v -= c[j] * y[i + P - j]; y[i + P] = v; e1 += v * v; }
      const g = 0.75 * rms / Math.sqrt(e1 / N);
      for (let i = 0; i < N; i++) out[s + i] += y[i + P] * g * win[i] * win[i];
    }
    return out.slice(0, a.length);
  }

  // One second-order shelf (the audio cookbook's), above hz by db.
  function shelf(a, rate, hz, db) {
    if (!db) return a;
    const A = Math.pow(10, db / 40), w = 2 * Math.PI * Math.min(hz, rate * 0.45) / rate, cs = Math.cos(w), al = Math.sin(w) / 2 * Math.SQRT2, q = 2 * Math.sqrt(A) * al;
    const b0 = A * ((A + 1) + (A - 1) * cs + q), b1 = -2 * A * ((A - 1) + (A + 1) * cs), b2 = A * ((A + 1) + (A - 1) * cs - q), a0 = (A + 1) - (A - 1) * cs + q, a1 = 2 * ((A - 1) - (A + 1) * cs), a2 = (A + 1) - (A - 1) * cs - q;
    const out = new Float32Array(a.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < a.length; i++) { const x = a[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] = y; }
    return out;
  }

  // amount 0 ... 1: the level followed over 10 ms, what is under the loudest lifted toward it.
  function press(a, amount, rate) {
    const out = new Float32Array(a.length), up = Math.exp(-1 / (0.003 * rate)), down = Math.exp(-1 / (0.08 * rate));
    let e = 0, top = 1e-4;
    for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); e = v > e ? up * e + (1 - up) * v : down * e + (1 - down) * v; if (e > top) top = e; }
    e = 0;
    for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); e = v > e ? up * e + (1 - up) * v : down * e + (1 - down) * v; const q = Math.max(0.12, e / top); out[i] = a[i] * Math.pow(q, -0.5 * amount); }
    return out;
  }
  // Louder without breaking up: above 0.8 it bends instead of being cut.
  function gain(a, g) {
    if (Math.abs(g - 1) < 0.01) return a;
    const out = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) { const v = a[i] * g, m = v < 0 ? -v : v; out[i] = m > 0.8 ? (v < 0 ? -1 : 1) * (0.8 + 0.19 * Math.tanh((m - 0.8) / 0.19)) : v; }
    return out;
  }
  const mix = (a, b, k) => { if (k >= 1) return b; const n = Math.min(a.length, b.length), out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = a[i] * (1 - k) + b[i] * k; return out; };

  function apply(a, rate, o) {
    const k = o && o.level != null ? Math.max(0, Math.min(1, Number(o.level))) : 1;
    let out = a;
    if (!a || !a.length || !o || !(k > 0)) return a;
    const tempo = 1 + (Number(o.tempo) > 0 ? (o.tempo - 1) * k : 0);
    if (Math.abs(tempo - 1) >= 0.02) out = stretch(out, tempo, rate);
    if (o.loud === "whisper") { const w = whisper(out, rate); out = gain(k < 0.35 ? out : w, 1 - 0.35 * k); }      // (a little acting: only softer, never half a whisper)
    else if (o.loud === "soft") out = gain(shelf(out, rate, 2500, -4 * k), 1 - 0.32 * k);
    else if (o.loud === "loud") out = gain(shelf(press(out, 0.5 * k, rate), rate, 1800, 3 * k), 1 + 0.25 * k);
    else if (o.loud === "shout") out = gain(shelf(press(out, k, rate), rate, 1500, 6 * k), 1 + 0.45 * k);
    return out;
  }
  globalThis.ACT = { apply, stretch, whisper, shelf, press, gain, mix };
})();

/* ==== src/shape.js ==== */
// shape.js: another voice out of a finished one (2026-12-22, the Voice Manager): deeper, higher, slower, a robot, a radio, a cave. Works with every voice and needs no
// model, so a voice made this way speaks as fast as the one it was made from. After act.js (it uses ACT.stretch, ACT.shelf, ACT.gain).
//   SHAPE.apply(audio, rate, { pitch, speed, loud, fx, much }) -> audio
//        pitch: half tones, -12 ... 12 (the mouth grows or shrinks with it: a giant, a mouse) · speed: 0.5 ... 2, the pitch kept · loud: dB, -12 ... 12
//        fx: one of SHAPE.FX or several with "+" ("robot+radio") · much: 0 ... 1, how much of it (0.7 when not said)
//   SHAPE.FX -> { name: what it is like }     SHAPE.key(knobs) -> "" | short text (the same knobs, the same text: for sound that is kept)
// Pure functions on Float32Array; a second of sound takes 5 to 20 ms.
(function () {
  const FX = { robot: "one flat tone, like a machine", radio: "an old radio", phone: "through a telephone", cave: "echoes in a big cave", giant: "very big and slow", tiny: "very small and quick",
    alien: "wobbles and hums", underwater: "under water", dream: "soft and far away", choir: "three of them at once" };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // The pitch moved by h half tones, the length kept.
  function pitch(a, rate, h) {
    if (!h || Math.abs(h) < 0.05) return a;
    const f = Math.pow(2, h / 12), n = Math.floor(a.length / f), out = new Float32Array(n);
    let src = a;
    if (f > 1) { src = low(a, rate, Math.min(rate * 0.45, rate * 0.45 / f)); }      // (what would fold back goes first)
    for (let i = 0; i < n; i++) { const x = i * f, k = Math.floor(x), t = x - k, p0 = src[k - 1] || 0, p1 = src[k] || 0, p2 = src[k + 1] || 0, p3 = src[k + 2] || 0; out[i] = p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0))); }
    return ACT.stretch(out, 1 / f, rate);
  }
  // Second-order filters (the audio cookbook's).
  function biquad(a, b0, b1, b2, a0, a1, a2) {
    const out = new Float32Array(a.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < a.length; i++) { const x = a[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] = y; }
    return out;
  }
  const poles = (hz, rate, q) => { const w = 2 * Math.PI * Math.min(hz, rate * 0.46) / rate, cs = Math.cos(w), al = Math.sin(w) / (2 * (q || 0.707)); return { cs, al }; };
  function low(a, rate, hz, q) { const { cs, al } = poles(hz, rate, q); return biquad(a, (1 - cs) / 2, 1 - cs, (1 - cs) / 2, 1 + al, -2 * cs, 1 - al); }
  function high(a, rate, hz, q) { const { cs, al } = poles(hz, rate, q); return biquad(a, (1 + cs) / 2, -(1 + cs), (1 + cs) / 2, 1 + al, -2 * cs, 1 - al); }
  const level = (a) => { let e = 0; for (let i = 0; i < a.length; i++) e += a[i] * a[i]; return Math.sqrt(e / Math.max(1, a.length)); };
  const same = (a, out) => { const x = level(a), y = level(out); return y > 1e-6 ? ACT.gain(out, clamp(x / y, 0.1, 8)) : out; };     // as loud as it was
  const drive = (a, k) => { const out = new Float32Array(a.length), n = Math.tanh(k); for (let i = 0; i < a.length; i++) out[i] = Math.tanh(a[i] * k * 3) / n * 0.4; return out; };

  // The voice's own tone replaced by one steady tone (hz); hisses (s, f, sh) stay as they are.
  function monotone(a, rate, hz) {
    const P = Math.round(rate / 1000) + 4, N = Math.round(rate * 0.03) & ~1, H = N >> 1, out = new Float32Array(a.length + N), win = new Float32Array(N);
    for (let i = 0; i < N; i++) win[i] = Math.sin(Math.PI * (i + 0.5) / N);
    const T = Math.round(rate / hz), tone = new Float32Array(a.length + N);
    for (let i = 0; i < tone.length; i++) { const p = (i % T) / T; tone[i] = (p < 0.06 ? 1 - p / 0.06 : 0) - 0.03; }
    let seed = 99; const noise = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 2147483648 - 1; };
    const f = new Float32Array(N), R = new Float64Array(P + 1), c = new Float64Array(P + 1), t = new Float64Array(P + 1), y = new Float64Array(N + P);
    for (let s = 0; s + N <= a.length; s += H) {
      let e0 = 0, cross = 0, last = s > 0 ? a[s - 1] : 0;
      for (let i = 0; i < N; i++) { const v = a[s + i]; e0 += v * v; if (v >= 0 !== last >= 0) cross++; f[i] = (v - 0.9 * last) * win[i]; last = v; }
      const rms = Math.sqrt(e0 / N); if (rms < 0.0008) continue;
      const hiss = cross / N * rate / 2 > 2600;                                       // more than 2,600 waves a second: a hiss, no tone in it
      for (let k = 0; k <= P; k++) { let v = 0; for (let i = k; i < N; i++) v += f[i] * f[i - k]; R[k] = v; }
      R[0] = R[0] * 1.0005 + 1e-9; c.fill(0); c[0] = 1; let err = R[0];
      for (let i = 1; i <= P; i++) { let v = R[i]; for (let j = 1; j < i; j++) v += c[j] * R[i - j]; const g = -v / err; for (let j = 1; j <= i; j++) t[j] = c[j] + g * c[i - j]; for (let j = 1; j <= i; j++) c[j] = t[j]; err *= 1 - g * g; if (err <= 0) { err = 1e-9; break; } }
      y.fill(0); let e1 = 1e-12, p = 0;
      for (let i = 0; i < N; i++) { let v = hiss ? noise() : tone[s + i]; for (let j = 1; j <= P; j++) v -= c[j] * y[i + P - j]; y[i + P] = v; }
      for (let i = 0; i < N; i++) { p = 0.9 * p * (hiss ? 0 : 1) + y[i + P]; y[i + P] = p; e1 += p * p; }        // (the lifted highs put back)
      const g = rms / Math.sqrt(e1 / N);
      for (let i = 0; i < N; i++) out[s + i] += y[i + P] * g * win[i] * win[i];
    }
    return out.slice(0, a.length);
  }
  // A delay whose length swings: deep in seconds, hz times a second.
  function swing(a, rate, deep, hz, base) {
    const out = new Float32Array(a.length), d = deep * rate, b = (base || 0) * rate + d + 2;
    for (let i = 0; i < a.length; i++) { const x = i - b + d * Math.sin(2 * Math.PI * hz * i / rate), k = Math.floor(x), t = x - k; out[i] = k >= 0 ? (a[k] || 0) * (1 - t) + (a[k + 1] || 0) * t : 0; }
    return out;
  }
  // A room: single echoes, then many small ones; the sound grows by `tail` seconds.
  function room(a, rate, wet, tail, first) {
    const n = a.length + Math.round(tail * rate), dry = new Float32Array(n); dry.set(a);
    const sum = new Float32Array(n), loops = [0.0297, 0.0371, 0.0411, 0.0437].map((s) => Math.round(s * rate * (tail > 0.7 ? 1.7 : 1)));
    const src = low(dry, rate, 3500);
    for (const D of loops) { const g = Math.pow(0.001, D / rate / (tail * 1.3)), y = new Float32Array(n); for (let i = 0; i < n; i++) { y[i] = (i >= D ? src[i - D] + g * y[i - D] : 0); sum[i] += y[i] * 0.25; } }
    for (const [s, g] of [[0.005, 0.7], [0.0017, 0.7]]) { const D = Math.round(s * rate), x = sum.slice(); for (let i = D; i < n; i++) sum[i] = -g * x[i] + x[i - D] + g * sum[i - D]; }
    const out = new Float32Array(n), F = Math.round(first * rate);
    for (let i = 0; i < n; i++) out[i] = dry[i] * (1 - 0.35 * wet) + wet * (0.55 * sum[i] + (i >= F ? 0.35 * src[i - F] : 0));
    const e = Math.round(rate * 0.1); for (let i = 0; i < e; i++) out[n - 1 - i] *= i / e;
    return out;
  }
  const mix = (a, b, k) => { const n = Math.max(a.length, b.length), out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = (a[i] || 0) * (1 - k) + (b[i] || 0) * k; return out; };

  function effect(a, rate, name, k) {
    const m = k == null ? 0.7 : clamp(Number(k) || 0, 0, 1);
    if (!(m > 0)) return a;
    switch (name) {
      case "robot": { const r = same(a, monotone(a, rate, 105)), y = new Float32Array(r.length), D = Math.round(rate * 0.006); for (let i = 0; i < r.length; i++) y[i] = r[i] + 0.45 * (i >= D ? r[i - D] : 0); return mix(a, same(a, y), Math.min(1, m * 1.4)); }
      case "radio": { const r = high(high(low(low(drive(a, 0.6 + 2 * m), rate, 3200), rate, 3200), rate, 420), rate, 420), out = same(a, r), top = level(a) * 0.05 * m; let s = 5; for (let i = 0; i < out.length; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; out[i] += (s / 2147483648 - 1) * top; } return out; }
      case "phone": return mix(a, same(a, high(high(low(low(low(a, rate, 3300), rate, 3300), rate, 3300), rate, 320), rate, 320)), Math.min(1, m * 1.4));
      case "cave": return room(a, rate, 0.4 + 0.6 * m, 1.1, 0.23);
      case "dream": return room(low(mix(a, same(a, ACT.whisper(a, rate)), 0.35 * m), rate, 5200), rate, 0.35 + 0.5 * m, 0.7, 0.11);
      case "giant": return same(a, ACT.shelf(pitch(a, rate, -3 - 4 * m), rate, 2200, -3));
      case "tiny": return same(a, pitch(a, rate, 3 + 5 * m));
      case "alien": { const w = swing(a, rate, 0.0016 * (0.5 + m), 6.5), out = new Float32Array(w.length); for (let i = 0; i < w.length; i++) out[i] = w[i] * (1 - 0.6 * m + 0.6 * m * Math.sin(2 * Math.PI * 62 * i / rate) * 1.4); return same(a, out); }
      case "underwater": { const w = swing(low(low(a, rate, 1500 - 900 * m), rate, 1500 - 900 * m), rate, 0.0022, 2.3); for (let i = 0; i < w.length; i++) w[i] *= 1 - 0.3 * m * (0.5 + 0.5 * Math.sin(2 * Math.PI * 3.1 * i / rate)); return same(a, w); }
      case "choir": { const u = swing(pitch(a, rate, 0.22), rate, 0.0022, 0.9, 0.017), d = swing(pitch(a, rate, -0.25), rate, 0.0026, 0.7, 0.031), n = a.length, out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = a[i] + m * ((u[i] || 0) + (d[i] || 0)); return same(a, out); }
      default: return a;
    }
  }

  function clean(o) {
    o = o || {};
    const n = (v, a, b, d) => { const x = Number(v); return Number.isFinite(x) && v !== "" && v != null ? clamp(x, a, b) : d; };
    return { pitch: n(o.pitch, -12, 12, 0), speed: n(o.speed, 0.5, 2, 1), loud: n(o.loud, -12, 12, 0), fx: String(o.fx || "").toLowerCase().split(/[+, ]+/).filter((x) => FX[x]).slice(0, 3).join("+"), much: n(o.much, 0, 1, 0.7) };
  }
  function key(o) {
    const k = clean(o), out = [];
    if (Math.abs(k.pitch) >= 0.05) out.push("p" + k.pitch.toFixed(1)); if (Math.abs(k.speed - 1) >= 0.02) out.push("s" + k.speed.toFixed(2)); if (Math.abs(k.loud) >= 0.1) out.push("l" + k.loud.toFixed(1)); if (k.fx) out.push(k.fx + k.much.toFixed(1));
    return out.join(" ");
  }
  function apply(a, rate, o) {
    if (!a || !a.length || !key(o)) return a;
    const k = clean(o); let out = a;
    if (Math.abs(k.pitch) >= 0.05) out = same(a, pitch(out, rate, k.pitch));
    if (Math.abs(k.speed - 1) >= 0.02) out = ACT.stretch(out, k.speed, rate);
    if (k.fx) for (const f of k.fx.split("+")) out = effect(out, rate, f, k.much);
    if (Math.abs(k.loud) >= 0.1) out = ACT.gain(out, Math.pow(10, k.loud / 20));
    return out;
  }
  globalThis.SHAPE = { FX, apply, key, clean, pitch, low, high };
})();

/* ==== src/pieces.js ==== */
// pieces.js: text to the pieces to read (a trimmed copy of the Book reader's pieces.js, 2026-12-06: no chapters, no
// watermark rules, no sound chunks). PIECES.fromText(text, opts) gives [{ i, from, to, text, speech, words }]:
// `from`..`to` is the piece's span in the SOURCE text (so an app can mark what is being said), `text` that span,
// `speech` what the voice is given (whitespace collapsed, links and marks out). Each paragraph (a blank line ends
// one) is a piece; a long one is cut at sentence ends (opts.maxChars, 240 by default), an over-long sentence at a
// comma, semicolon or dash, never mid-word. A piece of five words or fewer joins its neighbour when the two fit in
// maxChars. Pieces with nothing to say (no letter or digit) are dropped. The first piece is cut short (opts.firstMax,
// 140) so the first sound comes sooner. PIECES.cut(text, max) is what the browser voice uses for online voices.
// Each piece has a `lang` (2026-12-20): the language of its script ("zh", "ja", "ko", "ru" ...; null for Latin letters,
// the reading voice's own), and a piece that mixes scripts is cut where the script changes (scriptRuns, below), so
// the player can give each part to a voice for its language (opts.langs: false keeps the old pieces).
(function () {
  const SHORT = 5;        // words; a piece of this many or fewer joins its neighbour
  const TAIL = 40;        // characters; a cut inside a sentence leaves no tail shorter than this
  // Chinese, Japanese and Korean (2026-12-20): no spaces between words, 。！？ end a sentence without a space after them, and a
  // character takes about 3.5 times as long to say as a letter, so every limit in characters is divided by that (asian, limit).
  const END = /[.!?…]+["'”’)\]]*(?=\s|$)|[。！？]+[。！？!?…]*["'”’」』）】\]]*|…+["'”’」』）】]*(?=[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}“‘「『])/gu;
  const CJK = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/gu, LETTERS = /\p{L}/gu, ASIAN_PACE = 3.5;
  const count = (t, re) => (String(t).match(re) || []).length;
  const asian = (t) => { const n = count(t, CJK); return n > 0 && n >= 0.3 * count(t, LETTERS); };
  const limit = (t, max) => (asian(t) ? Math.max(30, Math.round(max / ASIAN_PACE)) : max);
  const ABBREV = /(?:^|[^A-Za-z])(?:[A-Z]|Mr|Mrs|Ms|Dr|St|Sr|Jr|No|vs|etc|a\.m|p\.m)$/;
  const CLAUSE = /[,;:]\s|\s?[—–]\s?|[，；：、]["'”’」』）】]*/g;
  const WORD = /[\p{L}\p{N}]/u;

  const words = (t) => String(t).split(/\s+/).filter((w) => WORD.test(w)).reduce((n, w) => { const c = count(w, CJK); return n + (c ? Math.ceil(c / 2) : 1); }, 0);   // about two characters to a word
  const speakable = (t) => WORD.test(String(t || ""));

  function trim(t, from, to) {
    while (from < to && /\s/.test(t[from])) from++;
    while (to > from && /\s/.test(t[to - 1])) to--;
    return to > from ? { from, to } : null;
  }

  function sentences(t) {
    const out = [];
    let start = 0, m;
    END.lastIndex = 0;
    while ((m = END.exec(t))) {
      if (ABBREV.test(t.slice(start, m.index))) continue;
      const s = trim(t, start, m.index + m[0].length);
      if (s) out.push(s);
      start = m.index + m[0].length;
    }
    const last = trim(t, start, t.length);
    if (last) out.push(last);
    return out;
  }

  function pack(t, spans, max, over) {
    const out = [];
    let cur = null;
    for (const s of spans) {
      if (s.to - s.from > max && over) { if (cur) { out.push(cur); cur = null; } out.push(...over(s)); continue; }
      if (cur && s.to - cur.from > max) { out.push(cur); cur = { from: s.from, to: s.to }; }
      else cur = cur ? { from: cur.from, to: s.to } : { from: s.from, to: s.to };
    }
    if (cur) out.push(cur);
    return out;
  }

  function splitAt(t, span, re) {
    const out = [];
    let start = span.from, m;
    re.lastIndex = span.from;
    while ((m = re.exec(t)) && m.index < span.to) {
      const s = trim(t, start, Math.min(span.to, m.index + m[0].length));
      if (s) out.push(s);
      start = m.index + m[0].length;
    }
    const last = trim(t, start, span.to);
    if (last) out.push(last);
    return out;
  }

  function cutLong(t, span, max) {
    const plain = (s) => { const r = []; for (let a = s.from; a < s.to; a += max) r.push({ from: a, to: Math.min(s.to, a + max) }); return r; };   // no space to cut at: every max characters
    const byWords = (s) => pack(t, splitAt(t, s, /\s+/g), max, asian(t.slice(s.from, s.to)) ? plain : null);
    const out = pack(t, splitAt(t, span, CLAUSE), max, byWords);
    while (out.length > 1) {
      const last = out[out.length - 1], prev = out[out.length - 2];
      if (last.to - last.from >= limit(t, TAIL) || words(t.slice(prev.from, prev.to)) <= 4) break;
      const cut = t.lastIndexOf(" ", prev.to - 1);
      if (cut <= prev.from) break;
      out[out.length - 2] = trim(t, prev.from, cut);
      out[out.length - 1] = trim(t, cut, last.to);
    }
    return out;
  }

  // A text as spans of at most max characters: whole when it fits, else whole sentences packed.
  function cut(t, max) {
    t = String(t);
    const whole = trim(t, 0, t.length);
    if (!whole) return [];
    max = limit(t, max);
    if (whole.to - whole.from <= max) return [whole];
    return pack(t, sentences(t), max, (s) => cutLong(t, s, max));
  }

  // What the voice is given for a span: whitespace collapsed, zero-width marks out, a web address said as "link",
  // and (opts.markdown) the marks of Markdown out: heading hashes, list bullets, quote marks, emphasis stars, code ticks,
  // [text](address) as its text.
  function speech(s, o) {
    let t = String(s).replace(/[​-‍﻿­]/g, "");
    if (o && o.markdown) {
      t = t.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/^\s{0,3}(#{1,6}|>+|[-*+]|\d+[.)])\s+/gm, "").replace(/(\*\*|__|~~|`+)/g, "").replace(/(^|\s)[*_]+|[*_]+(?=\s|$|[.,;:!?])/g, "$1");
    }
    return t.replace(/\bhttps?:\/\/\S+/g, "link").replace(/\s+/g, " ").trim();
  }

  // ---- The language of a piece (2026-12-20) ---------------------------------------------------------------------------
  // A voice says one language, so each piece goes to a voice for its own. The language is told by the script of the
  // letters: Chinese characters (Japanese when kana are among them), Hangul, Cyrillic, Greek, Arabic, Hebrew, Thai and
  // the scripts of India and its neighbours. Latin letters, and scripts not listed, are the reading voice's own language
  // (lang null). Where a piece mixes scripts it is cut where the script changes, so each part goes to its own voice. The
  // piece's main script decides the small runs: in mostly Chinese (or other) text a short run of Latin letters (an "AI",
  // a name: two words, 12 letters at most) stays with that text, as those voices say Latin letters well; in mostly
  // Latin text one lone letter of another script (a Greek alpha in a formula) stays with the Latin text. Any longer run
  // is a part of its own (a Latin voice says nothing for Chinese characters). A Chinese character counts as 2.5 letters
  // when the main script is weighed. Digits, spaces and punctuation go with the run before them.
  const SCRIPT_RE = /(\p{sc=Latin}+)|([\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]+)|(\p{sc=Hangul}+)|(\p{sc=Cyrillic}+)|(\p{sc=Greek}+)|(\p{sc=Arabic}+)|(\p{sc=Hebrew}+)|(\p{sc=Thai}+)|(\p{sc=Devanagari}+)|(\p{sc=Bengali}+)|(\p{sc=Tamil}+)|(\p{sc=Telugu}+)|(\p{sc=Kannada}+)|(\p{sc=Malayalam}+)|(\p{sc=Gujarati}+)|(\p{sc=Gurmukhi}+)|(\p{sc=Sinhala}+)|(\p{sc=Georgian}+)|(\p{sc=Armenian}+)|(\p{sc=Khmer}+)|(\p{sc=Lao}+)|(\p{sc=Myanmar}+)|(\p{sc=Ethiopic}+)/gu;
  const SCRIPT_LANG = [null, "cjk", "ko", "ru", "el", "ar", "he", "th", "hi", "bn", "ta", "te", "kn", "ml", "gu", "pa", "si", "ka", "hy", "km", "lo", "my", "am"];
  const LANG_NAME = { zh: "Chinese", ja: "Japanese", ko: "Korean", ru: "Russian", el: "Greek", ar: "Arabic", he: "Hebrew", th: "Thai", hi: "Hindi", bn: "Bengali", ta: "Tamil", te: "Telugu",
    kn: "Kannada", ml: "Malayalam", gu: "Gujarati", pa: "Punjabi", si: "Sinhala", ka: "Georgian", hy: "Armenian", km: "Khmer", lo: "Lao", my: "Burmese", am: "Amharic" };
  const KANA = /[\p{sc=Hiragana}\p{sc=Katakana}]/u;
  const langName = (l) => LANG_NAME[l] || String(l || "");
  // t -> [{ from, to, lang }] covering all of t, in order.
  function scriptRuns(t) {
    t = String(t);
    const runs = [];
    SCRIPT_RE.lastIndex = 0;
    for (let m; (m = SCRIPT_RE.exec(t)); ) {
      let k = 1;
      while (m[k] === undefined) k++;
      const lang = SCRIPT_LANG[k - 1], last = runs[runs.length - 1];
      if (last && last.lang === lang) { last.to = m.index + m[0].length; last.letters += m[0].length; last.words++; }
      else runs.push({ from: m.index, to: m.index + m[0].length, lang, letters: m[0].length, words: 1 });
    }
    let latin = 0, other = 0;
    for (const r of runs) { if (r.lang === null) latin += r.letters; else other += r.letters * (r.lang === "cjk" ? 2.5 : 1); }
    const hostLatin = latin >= other;
    const joinTo = (r, i) => {   // the neighbour a small run goes with, or null
      const prev = runs[i - 1], next = runs[i + 1];
      if (r.lang === null) return !hostLatin && r.letters <= 12 && r.words <= 2 ? (prev && prev.lang ? prev : next && next.lang ? next : null) : null;
      if (r.lang !== "cjk" && r.letters <= 1) return hostLatin ? (prev && prev.lang === null ? prev : next && next.lang === null ? next : null) : null;
      return null;
    };
    const fold = (a, b) => { a.from = Math.min(a.from, b.from); a.to = Math.max(a.to, b.to); a.letters += b.letters; a.words += b.words; };
    for (let again = true; again && runs.length > 1; ) {
      again = false;
      for (let i = 0; i < runs.length; i++) {
        const into = joinTo(runs[i], i);
        if (!into) continue;
        fold(into, runs[i]);
        runs.splice(i, 1);
        for (let j = 1; j < runs.length; j++) if (runs[j].lang === runs[j - 1].lang) { fold(runs[j - 1], runs[j]); runs.splice(j, 1); j--; }
        again = true;
        break;
      }
    }
    if (!runs.length) return [{ from: 0, to: t.length, lang: null }];
    return runs.map((r, i) => ({ from: i === 0 ? 0 : r.from, to: i + 1 < runs.length ? runs[i + 1].from : t.length, lang: r.lang === "cjk" ? (KANA.test(t.slice(r.from, r.to)) ? "ja" : "zh") : r.lang }));
  }
  // A piece as its parts by script (one part, with its lang, when it is all one script).
  function byScript(src, p, o) {
    const runs = scriptRuns(src.slice(p.from, p.to));
    if (runs.length === 1) return [Object.assign(p, { lang: runs[0].lang })];
    const out = [];
    for (const r of runs) {
      const s = trim(src, p.from + r.from, p.from + r.to);
      if (!s) continue;
      const sp = speech(src.slice(s.from, s.to), o);
      if (speakable(sp)) out.push({ from: s.from, to: s.to, speech: sp, lang: r.lang });
    }
    return out.length ? out : [Object.assign(p, { lang: null })];
  }

  function fromText(text, opts) {
    const o = Object.assign({ maxChars: 240, firstMax: 140, join: true, markdown: false, langs: true }, opts);
    const src = String(text == null ? "" : text);
    const spans = [];
    const para = /\S[\s\S]*?(?=\n[ \t]*\n|$)/g;
    let m;
    while ((m = para.exec(src))) {
      const base = m.index, t = m[0];
      for (const s of cut(t, o.maxChars)) spans.push({ from: base + s.from, to: base + s.to });
      if (m[0].length === 0) para.lastIndex++;
    }
    let items = spans.map((s) => ({ from: s.from, to: s.to, speech: speech(src.slice(s.from, s.to), o) })).filter((p) => speakable(p.speech));
    if (o.join) {
      const out = [];
      for (const p of items) {
        const last = out[out.length - 1];
        const short = last && (words(p.speech) <= SHORT || words(last.speech) <= SHORT);
        if (last && short && p.to - last.from <= o.maxChars) { last.to = p.to; last.speech = speech(src.slice(last.from, last.to), o); }
        else out.push(Object.assign({}, p));
      }
      items = out;
    }
    if (o.firstMax && items.length && items[0].to - items[0].from > o.firstMax) {
      const f = items[0], sp = cut(src.slice(f.from, f.to), o.firstMax);
      if (sp.length > 1) {
        const head = sp[0], rest = { from: f.from + sp[1].from, to: f.to };
        items.splice(0, 1, { from: f.from + head.from, to: f.from + head.to, speech: speech(src.slice(f.from + head.from, f.from + head.to), o) }, { from: rest.from, to: rest.to, speech: speech(src.slice(rest.from, rest.to), o) });
      }
    }
    if (o.langs) items = items.flatMap((p) => byScript(src, p, o));
    return items.map((p, i) => ({ i, from: p.from, to: p.to, text: src.slice(p.from, p.to), speech: p.speech, words: words(p.speech), lang: p.lang || null }));
  }

  // A piece's speech in chunks for the voice (the player makes a long piece a sentence or two at a time, so its first sound
  // comes soon): the Book reader's rule (2026-12-21, VOICE-SYSTEM.md), sentences packed up to max characters (CHUNK), a
  // short one joined to its neighbour, a chunk with nothing to say never sent alone. [{ from, to, text }].
  const CHUNK = 120, CHUNK_MIN = 60;
  function chunks(speech, max) {
    const t = String(speech || ""), lim = limit(speech, max || CHUNK), min = Math.round(lim / 2);
    const whole = trim(t, 0, t.length);
    if (!whole) return [];
    const out = whole.to - whole.from <= lim ? [whole] : pack(t, sentences(t), lim, null);
    for (let i = 0; i < out.length && out.length > 1; i++) {
      if (out[i].to - out[i].from >= min) continue;
      const prev = out[i - 1], next = out[i + 1];
      const into = prev && (!next || prev.to - prev.from <= next.to - next.from) ? i - 1 : next ? i + 1 : -1;
      if (into < 0) continue;
      const a = Math.min(i, into), b = Math.max(i, into);
      if (out[b].to - out[a].from > lim + min / 2) continue;
      out.splice(a, 2, { from: out[a].from, to: out[b].to });
      i = Math.max(-1, a - 2);
    }
    for (let i = 0; i < out.length && out.length > 1; i++) {
      if (speakable(t.slice(out[i].from, out[i].to))) continue;
      const prev = out[i - 1], next = out[i + 1];
      const a = prev && (!next || prev.to - prev.from <= next.to - next.from) ? i - 1 : i;
      out.splice(a, 2, { from: out[a].from, to: out[a + 1].to });
      i = a - 1;
    }
    return out.map((x) => ({ from: x.from, to: x.to, text: t.slice(x.from, x.to) }));
  }

  globalThis.PIECES = { fromText, cut, chunks, sentences, words, asian, limit, speakable, speech, scriptRuns, langName, LANG_NAME, SHORT, TAIL, CHUNK, CHUNK_MIN };
})();

/* ==== src/models.js ==== */
// models.js: the model file store. Every library and model file a voice or a listener needs is
// kept in the Cache API, in ONE named cache (br1-models) keyed by its web address; nothing is fetched
// at page open. ONE SOURCE besides the store: the web (an offline package, package.js, puts files in the
// store first; the old Voice_data.zip source that served a zip picked this visit went with it, 2026-10-23). MODELS.get(url) is the one "get this
// file" path: a stored file always serves; otherwise the web when the page is online and Offline mode
// is off; otherwise it fails with the file's name and what to do (`cannot`, so the
// player stops with it: no fallbacks). MODELS.offline() / offlineWhy() say which way it goes. A
// download in flight is shared: a second ask for the same file (Settings' Save, then Play) waits for
// it and gets the same progress. MODELS.need(owner, files) registers what a voice needs ([{ url,
// size }]) so the list of stored files can say which voice each file belongs to; MODELS.ensure(files,
// onProgress) gets the files not stored yet, one at a time, with progress (name, loaded, total, from:
// "web" / "zip") and a log line per file; MODELS.put(url, body, size) stores a file exactly as a
// download is stored (the zip's files: a later load cannot tell them apart; a Blob or a stream, never a
// big body in memory, tried once more on a failure: BUGS 37); MODELS.has(url);
// MODELS.fit(files, { freed }) is the storage half of the fit check (the files not yet stored against
// the free space from navigator.storage.estimate(), plus what Slim mode is about to free, said
// plainly); MODELS.fitMemory(mb) the memory half: a voice's peak working memory against the device's
// ceiling as step 7's benchmark measured it (localStorage br1-memory-ceiling = { mb, when, top?, crashed? }:
// top = the check reached its own 4 GB top, a lower bound that never refuses; crashed = where a check
// stopped with the page, a warning, never a refusal), else
// against half of navigator.deviceMemory (rough and rounded, 8 GB at most on phones: a warning, never a
// refusal);
// MODELS.stored() lists what is in the store (name, size, owner); MODELS.remove(urls, why) deletes,
// only ever from a Settings button or Slim mode's Save, never by itself (BUGS 11). MODELS.PEAK_MB /
// MODELS.peak() give each voice's peak working memory. MODELS.WORKER is the worker-side half as source
// text (voicework.js and mp3.js put it first in their workers): fetch() and caches.open() shims, so
// every file a library fetches or caches by itself lands in the same store under the same key (with
// progress messages to the page), importLib(url), which loads a library from the store (its text
// as a blob: address, so a stored library loads with no internet; the web address when the blob
// import fails, online only), and libUrl(url), a stored module's blob: address for a library that imports a file
// by itself (ONNX Runtime's wasmPaths.mjs).
(function () {
  const g = globalThis;
  const KEY = "br1";                  // Voice Kit: the Book reader's cache name for every app on the site (an app's APP_KEY is not used), so a voice downloaded anywhere is found everywhere
  const CACHE = KEY + "-models";
  const CEILING_KEY = KEY + "-memory-ceiling";
  const owners = new Map();           // url -> the voice it belongs to
  const sizes = new Map();            // url -> the size the voice's list says
  const inflight = new Map();         // url -> { done: Promise<stored?>, listeners: Set } (downloads under way)
  const MB = (n) => (n >= 2e9 ? (n / 1e9).toFixed(1) + " GB" : (n >= 1e8 ? (n / 1e6).toFixed(0) : (n / 1e6).toFixed(1)) + " MB");
  const href = (u) => { try { return new URL(u).href; } catch (e) { return String(u); } };
  const say = (type, msg) => { if (typeof g.log === "function") g.log(type, msg); };

  // A short name: the file name, with the package and version for a library from the CDN.
  function nameOf(url) {
    const u = String(url);
    const m = u.match(/^https:\/\/cdn\.jsdelivr\.net\/npm\/((?:@[^/]+\/)?[^/]+)(?:\/.*)?\/([^/]+)$/);
    if (m) return m[1] + "/" + m[2];
    return u.split("/").pop() || u;
  }
  const typeOf = (url) => (/\.wasm$/.test(url) ? "application/wasm" : /(\.m?js|\+esm)$/.test(url) ? "text/javascript" : /\.json$/.test(url) ? "application/json" : "application/octet-stream");
  const open = () => { if (typeof caches === "undefined") throw new Error("this browser has no file store here (Cache API)"); return caches.open(CACHE); };
  const sizeOf = async (res) => Number(res.headers.get("content-length")) || (await res.clone().blob()).size;
  // Offline: Never download is on (the setting `offline`, Settings → Storage), or there is no internet.
  const modeOn = () => !!(g.SETTINGS && g.SETTINGS.get("offline"));
  const offline = () => modeOn() || navigator.onLine === false;
  const offlineWhy = () => (modeOn() ? "Never download is on" : "there is no internet");

  function need(owner, files) {
    for (const f of files) { const u = href(f.url); owners.set(u, owner); if (f.size) sizes.set(u, Number(f.size)); }
    return files;
  }

  // ---- The sources, tried in order. Each gets { url, size } and gives a Response or null (not mine). --
  async function fromStore(file) {
    let c;
    try { c = await open(); } catch (e) { return null; }
    return (await c.match(file.url)) || null;
  }
  const has = async (url) => !!(await fromStore({ url: href(url) }));
  // The web, only when online with Offline mode off. One download per file at a time, shared by every
  // ask (each gets the progress); the stored copy is what goes back.
  async function fromWeb(file, ctx) {
    if (offline()) return null;
    let job = inflight.get(file.url);
    if (!job) {
      job = { listeners: new Set() };
      job.done = download(file, ctx.signal, (name, loaded, total) => { for (const f of job.listeners) f(name, loaded, total, "web"); })
        .finally(() => inflight.delete(file.url));
      inflight.set(file.url, job);
    }
    if (ctx.progress) job.listeners.add(ctx.progress);
    try { await job.done; } finally { if (ctx.progress) job.listeners.delete(ctx.progress); }
    return (await fromStore(file)) || fetch(file.url, { signal: ctx.signal });
  }
  // The body is stored as it streams (one copy in memory at most) while a second reader counts it for
  // the progress. Resolves true when stored, false when it could not be (then each asker fetches).
  async function download(file, signal, progress) {
    const name = nameOf(file.url);
    const t0 = performance.now();
    let res;
    try { res = await fetch(file.url, { signal }); } catch (e) { if (e && e.name === "AbortError") throw e; throw new Error(`${name} could not be downloaded: ${e.message}. To bring it from another device instead, import an offline package (Settings → Storage → Offline package).`); }
    if (!res.ok) throw new Error(`${name} could not be downloaded (HTTP ${res.status})`);
    // A compressed transfer (the CDN's libraries) says the compressed length: the real count comes
    // from reading, and the stored record is given it afterwards.
    let packed = !!res.headers.get("content-encoding");
    // A page of another address (a file, the PC's own) may not see content-encoding: a length that is not the size we know is then the packed one's.
    if (!packed && file.size && Number(res.headers.get("content-length")) > 0 && Number(res.headers.get("content-length")) < file.size) packed = true;
    const total = (!packed && Number(res.headers.get("content-length"))) || file.size || 0;
    const headers = { "content-type": res.headers.get("content-type") || typeOf(file.url) };
    if (!packed && res.headers.get("content-length")) headers["content-length"] = res.headers.get("content-length");
    let c = null;
    try { c = await open(); } catch (e) {}
    if (!c || !res.body) return false;
    const [a, b] = res.body.tee();
    const put = c.put(file.url, new Response(a, { status: 200, headers }));
    put.catch(() => {});                // awaited below; a body that breaks off rejects it too
    const reader = b.getReader();
    let loaded = 0, last = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      loaded += value.length;
      const now = performance.now();
      if (now - last > 150) { last = now; progress(name, loaded, total); }
    }
    progress(name, loaded, total || loaded);
    // A body that ended early without a network error (a proxy, a captive portal, an error page sent
    // with 200) must never be stored (D5): the bytes against the server's content-length (exact, when
    // not compressed); with no length to go by, against the reader's own list (`file.size`: under 90 %
    // of it = cut short); and a web page sent in place of a file (a captive portal's sign-in page).
    const short = headers["content-length"] && loaded !== Number(headers["content-length"]) ? `${loaded} bytes where the server said ${headers["content-length"]}`
      : !headers["content-length"] && file.size && loaded < file.size * 0.9 ? `${loaded} bytes where the reader's list says ${file.size}`
      : /text\/html/i.test(headers["content-type"]) && !/\.html?$/i.test(file.url) ? "the server sent a web page instead of the file" : "";
    if (short) {
      try { await put; } catch (e) {}
      try { await c.delete(file.url); } catch (e) {}
      say("error", `${name} came down incomplete (${short}); it was not kept`);
      throw Object.assign(new Error(`${name} came down incomplete (${short}), so it was not kept. Try again; if it keeps happening, the network is cutting it short: bring it in an offline package instead (Settings → Storage → Offline package).`), { damaged: true });
    }
    try {
      await put;
      if (!headers["content-length"]) { const s = await c.match(file.url); if (s) await c.put(file.url, new Response(await s.blob(), { status: 200, headers: Object.assign({}, headers, { "content-length": String(loaded) }) })); }
    } catch (e) {
      say("error", `${name} downloaded but could not be stored (${e.message}); it will be downloaded again next time`);
      return false;
    }
    say("download", `downloaded ${name} (${MB(loaded)} in ${((performance.now() - t0) / 1000).toFixed(1)} s)`);
    persist();
    return true;
  }
  const SOURCES = [fromStore, fromWeb];

  async function get(url, ctx) {
    const u = href(url);
    const file = { url: u, size: sizes.get(u) || (ctx && ctx.size) || 0 };
    for (const src of SOURCES) { const r = await src(file, ctx || {}); if (r) return r; }
    const name = nameOf(u), owner = owners.get(u);
    if (offline()) {
      throw Object.assign(new Error(`${name} is not stored and ${offlineWhy()}${owner ? ` (${owner} needs it${file.size ? `, ${MB(file.size)}` : ""})` : ""}. Import an offline package that has it: Settings → Storage → Offline package.`),
        { offline: true, cannot: true, missing: u });
    }
    throw new Error(`${name} is not available from any source`);
  }
  // signal (optional): an AbortSignal that cancels between files and the download in hand.
  async function ensure(files, onProgress, signal) {
    const out = { fetched: 0, bytes: 0, had: 0 };
    for (const f of files) {
      if (signal && signal.aborted) throw Object.assign(new Error("cancelled"), { name: "AbortError", stopped: true });
      if (await has(f.url)) { out.had++; continue; }
      const r = await get(f.url, { progress: onProgress, size: f.size, signal });
      out.fetched++; out.bytes += Number(r.headers.get("content-length")) || Number(f.size) || 0;
    }
    return out;
  }
  // A file from elsewhere (Voice_data.zip), stored exactly as a download is. body: a Blob (the zip's own
  // slice, read from disk as it is stored), or a function giving a fresh body (a stream) per try. BUGS 37
  // (2026-10-20): Chrome's Cache.put refuses a big body held in memory ("UnknownError: Unexpected internal
  // error"; Parakeet's 643 MB model_q4.onnx_data every time, as a Uint8Array or a Blob made from one),
  // while the same bytes as the zip's slice or a stream store at once; so voicedata.js never hands this a
  // whole file in memory. A failed put is tried ONCE more after a short pause (logged; whatever it left is
  // deleted first); a full store (QuotaExceededError) is not retried. A second failure throws the plain
  // reason naming the file and its size (`cannot`, `storeFailed`): nothing of it is kept, no fallback.
  const RETRY_MS = 500;
  async function put(url, body, size) {
    const c = await open();
    const u = href(url), name = nameOf(u);
    const make = typeof body === "function" ? body : () => body;
    for (let attempt = 1; ; attempt++) {
      try {
        await c.put(u, new Response(await make(), { status: 200, headers: { "content-type": typeOf(url), "content-length": String(size) } }));
        if (!(await c.match(u))) throw Object.assign(new Error("the store did not keep it"), { name: "NotStored" });
        break;
      } catch (e) {
        try { await c.delete(u); } catch (x) {}
        const full = !!(e && e.name === "QuotaExceededError");
        const why = `${(e && e.name) || "Error"}: ${(e && e.message) || e}`;
        if (attempt === 1 && !full) {
          say("storage", `storing ${name} (${MB(Number(size) || 0)}) failed (${why}); trying once more`);
          await new Promise((r) => setTimeout(r, RETRY_MS));
          continue;
        }
        const reason = full ? `the browser's storage for this page is full (${why}). Nothing of it was kept; remove stored files in Settings → Storage, or free space on the device`
          : `the browser's file store refused it twice (${why}). Nothing of it was kept`;
        throw Object.assign(new Error(`${name} (${MB(Number(size) || 0)}) could not be stored: ${reason}.`), { cannot: true, storeFailed: true, reason, cause: e });
      }
    }
    persist();
  }

  // ---- What is stored, the fit check, removal ------------------------------------------------------
  async function stored() {
    let c;
    try { c = await open(); } catch (e) { return []; }
    const out = [];
    for (const req of await c.keys()) {
      const res = await c.match(req);
      if (res) out.push({ url: req.url, name: nameOf(req.url), size: await sizeOf(res), owner: owners.get(req.url) || "" });
    }
    return out;
  }
  async function remove(urls, why = "at the user's request") {
    const c = await open();
    let n = 0, bytes = 0;
    for (const u of urls) {
      const r = await c.match(href(u));
      if (r) bytes += await sizeOf(r);
      if (await c.delete(href(u))) n++;
    }
    say("storage", `removed ${n} stored file${n === 1 ? "" : "s"} (${MB(bytes)}) ${why}`);
    return n;
  }
  // The storage half of the fit check. opts.freed: bytes about to be freed first (none since Slim mode went).
  async function fit(files, opts = {}) {
    let need = 0;
    for (const f of files) if (!(await has(f.url))) need += Number(f.size) || 0;
    const freed = Number(opts.freed) || 0;
    let free = null, quota = 0, usage = 0;
    try { const e = await navigator.storage.estimate(); quota = e.quota || 0; usage = e.usage || 0; free = Math.max(0, quota - usage); } catch (e) {}
    const room = free === null ? null : free + freed;
    const ok = need === 0 || room === null || need <= room * 0.95;
    const plus = freed ? ` once ${MB(freed)} is freed` : "";
    const text = need === 0 ? "everything it needs is stored"
      : room === null ? `needs ${MB(need)} (the browser does not say how much room there is)`
      : ok ? `needs ${MB(need)}; ${MB(room)} free of ${MB(quota)}${plus}`
      : `won't fit: needs ${MB(need)} and only ${MB(room)} of ${MB(quota)} is free${plus} (remove stored files in Settings → Storage, or free space on the device)`;
    return { need, free, freed, quota, usage, ok, text };
  }
  // The memory half: { mb, measured, gb } — step 7's measured ceiling, else half the browser's rough figure.
  // top: the check reached its own top (4 GB, one WebAssembly memory's limit): a lower bound only.
  function ceiling() {
    try { const m = JSON.parse(localStorage.getItem(CEILING_KEY)); if (m && Number(m.mb) > 0) return { mb: Math.round(Number(m.mb)), measured: true, top: !!m.top, crashed: !!m.crashed }; } catch (e) {}
    const gb = Number(navigator.deviceMemory) || 0;
    return gb ? { mb: Math.round((gb * 1024) / 2), measured: false, gb } : null;
  }
  // mb: the peak working memory wanted. ok false only against a MEASURED ceiling; the rough figure
  // gives a warning (warn) with the note that the benchmark measures the real one.
  function fitMemory(mb) {
    mb = Math.round(Number(mb) || 0);
    if (!mb) return { ok: true, warn: false, mb, text: "" };
    const c = ceiling();
    if (!c) return { ok: true, warn: false, mb, text: `about ${mb} MB of working memory at its peak (this browser does not say how much memory the device has)` };
    if (c.measured && c.top && mb > c.mb) return { ok: true, warn: false, mb, text: `about ${mb} MB of working memory at its peak; this device held all ${c.mb} MB of the memory check (its top), so the real ceiling is higher` };
    // A ceiling from a check that stopped with the page (crashed: true) is where it stopped, not a
    // measured limit: a warning that says so, never a refusal (bug fixes B, D2: nothing locked).
    if (c.measured && c.crashed && mb > c.mb) return { ok: true, warn: true, mb, text: `may not fit in memory: about ${mb} MB of working memory at its peak, over the ${c.mb} MB where this device's memory check stopped last time (the page crashed there, so that may not be the real limit; Check again in Settings → Voice measures it again)` };
    if (c.measured) return mb <= c.mb
      ? { ok: true, warn: false, mb, text: `about ${mb} MB of working memory at its peak, under this device's measured ceiling of ${c.mb} MB` }
      : { ok: false, warn: true, mb, text: `won't fit in memory: about ${mb} MB of working memory at its peak, over this device's measured ceiling of ${c.mb} MB` };
    const note = `this device reports ${c.gb} GB, a rough, rounded figure from the browser (phones say 8 at most); the benchmark will measure the real ceiling`;
    return mb <= c.mb
      ? { ok: true, warn: false, mb, text: `about ${mb} MB of working memory at its peak; should fit (${note})` }
      : { ok: true, warn: true, mb, text: `may not fit in memory: about ${mb} MB of working memory at its peak, over half of the device's memory (${note})` };
  }
  // UX-26 (Jon, 2026-10-20): the one calm line about keeping the stored data, said where the browser has
  // not promised to keep it (first run, Voice data, Storage), instead of "the browser has not promised".
  const KEEP_NOTE = "Your book and voices are stored on this device. If it runs very short of space, the browser may clear them; you would only need to download the voice again (and import the book).";
  let persisted = null;
  function persist() {
    if (persisted || !navigator.storage || !navigator.storage.persist) return;
    persisted = navigator.storage.persist().then((p) => say("storage", p ? "the browser will keep the stored files when space runs short" : "the browser did not promise to keep the stored files when space runs short"), () => {});
  }

  // ---- Peak working memory per voice: MB of worker wasm (graphics memory is extra and cannot be
  // measured). Kokoro from research/device-tests-2026-10-16/REPORT.md (q8 copy 290-599 peak, fp32 758,
  // the card's worker 656); Piper amy-low measured 170 MB on a 5 s piece by the smoke test (test/
  // models.mjs --real, 2026-10-17), 200 with headroom; Supertonic ESTIMATED from its 262 MB of fp32
  // weights until measured (not run headless here).
  const PEAK_MB = {
    "kokoro cpu q8": 600, "kokoro cpu fp32": 760, "kokoro cpu q4": 700, "kokoro gpu": 660,
    "piper cpu": 200,
    "supertonic cpu": 900, "supertonic gpu": 500,
  };
  const peak = (engine, runOn, precision) => PEAK_MB[`${engine} ${runOn} ${precision}`] || PEAK_MB[`${engine} ${runOn}`] || 0;

  // ---- The worker side ---------------------------------------------------------------------------
  // Offline inside the workers (D15): each worker's text starts with the state at its start, and every
  // tracked worker (track(w): voicework.js and mp3.js) is told when it changes (Save of Offline mode,
  // the browser's online / offline events), so a library's own fetch of a file not stored fails naming
  // the file and Voice_data.zip instead of going to the web.
  const live = new Set();
  const offlineMsg = () => ({ type: "br1-offline", on: modeOn(), why: modeOn() ? "Never download is on" : "there is no internet" });
  function track(w) {
    live.add(w);
    const end = w.terminate.bind(w);
    w.terminate = () => { live.delete(w); end(); };
    try { w.postMessage(offlineMsg()); } catch (e) {}
    return w;
  }
  function syncOffline() { const m = offlineMsg(); for (const w of live) { try { w.postMessage(m); } catch (e) {} } }
  if (typeof addEventListener === "function") for (const ev of ["online", "offline"]) addEventListener(ev, syncOffline);
  const workerText = () => `
    const MODELS_CACHE = ${JSON.stringify(CACHE)};
    const nameOf = ${nameOf.toString()};
    let OFFLINE = ${JSON.stringify(modeOn())}, OFFLINE_WHY = ${JSON.stringify(modeOn() ? "Never download is on" : "there is no internet")};
    addEventListener("message", (e) => { const m = e.data; if (m && m.type === "br1-offline") { OFFLINE = !!m.on; OFFLINE_WHY = m.why || OFFLINE_WHY; e.stopImmediatePropagation(); } });
    const offlineNow = () => OFFLINE || navigator.onLine === false;
    const notStored = (url) => nameOf(url) + " is not stored and " + (OFFLINE ? OFFLINE_WHY : "there is no internet") + " (a library asked for it while loading). Import an offline package that has it: Settings → Storage → Offline package.";
    const realOpen = caches.open.bind(caches), realFetch = self.fetch.bind(self);
    let storeP = null;
    const store = () => storeP || (storeP = realOpen(MODELS_CACHE));
    // Every library's own cache is this store; a file already stored is never written twice.
    caches.open = async () => {
      const c = await store();
      return { match: (k, o) => c.match(k, o), matchAll: (k, o) => c.matchAll(k, o), keys: () => c.keys(), delete: (k) => c.delete(k),
        put: async (k, r) => { if (await c.match(k)) return; return c.put(k, r); }, add: (k) => c.add(k), addAll: (ks) => c.addAll(ks) };
    };
    let lastProgress = 0;
    const progress = (url, loaded, total, done) => {
      const now = performance.now();
      if (!done && now - lastProgress < 150) return;
      lastProgress = now;
      postMessage({ type: "progress", url, name: nameOf(url), loaded, total });
    };
    self.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input && input.url;
      if (!/^https?:/.test(url || "") || (init && init.method && init.method !== "GET")) return realFetch(input, init);
      let c = null;
      try {
        c = await store();
        const hit = await c.match(url);
        if (hit) { postMessage({ type: "fetched", url, name: nameOf(url), size: Number(hit.headers.get("content-length")) || 0, from: "store" }); return hit; }
      } catch (e) {}
      // Offline: never the web. A 404 with the reason, not a throw: a library that asks for an optional
      // file (and takes a 404 as "none") goes on as before; a needed one fails with the log line naming it.
      if (offlineNow()) { const why = notStored(url); postMessage({ type: "log", level: "warn", msg: "not downloaded: " + why }); return new Response(why, { status: 404, statusText: "Not stored (offline)" }); }
      const t0 = performance.now();
      const res = await realFetch(input, init);
      if (!res.ok || !res.body || !c) return res;
      const packed = !!res.headers.get("content-encoding");
      const headers = { "content-type": res.headers.get("content-type") || "application/octet-stream" };
      if (!packed && res.headers.get("content-length")) headers["content-length"] = res.headers.get("content-length");
      const total = (!packed && Number(res.headers.get("content-length"))) || 0;
      const [a, b] = res.body.tee();
      const put = c.put(url, new Response(a, { status: 200, headers }));
      put.catch(() => {});
      const reader = b.getReader();
      let loaded = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; loaded += value.length; progress(url, loaded, total); }
      progress(url, loaded, total || loaded, true);
      // Cut short without a network error (D5): never stored, never handed to the library.
      const html = /text\\/html/i.test(headers["content-type"]) && !/\\.html?$/i.test(url);
      if ((total && loaded < total) || html) {   // (more than was said: a packed answer whose packing this page may not see; never a cut one)
        try { await put; } catch (e) {}
        try { await c.delete(url); } catch (e) {}
        const why = nameOf(url) + " came down incomplete (" + (html ? "the server sent a web page instead of the file" : loaded + " bytes where the server said " + total) + "), so it was not kept. Try again; if it keeps happening, bring it in an offline package instead (Settings → Storage → Offline package).";
        postMessage({ type: "log", level: "error", msg: why });
        throw new Error(why);
      }
      try {
        await put;
        if (!headers["content-length"] || Number(headers["content-length"]) !== loaded) { const s = await c.match(url); if (s) await c.put(url, new Response(await s.blob(), { status: 200, headers: Object.assign({}, headers, { "content-length": String(loaded) }) })); }
      } catch (e) { postMessage({ type: "log", level: "warn", msg: nameOf(url) + " downloaded but not stored (" + e.message + ")" }); return realFetch(input, init); }
      postMessage({ type: "fetched", url, name: nameOf(url), size: loaded, ms: Math.round(performance.now() - t0), from: "web" });
      return (await c.match(url)) || realFetch(input, init);
    };
    // A stored module as a blob: address, for a library that imports a file itself with import(url)
    // (ONNX Runtime's .mjs, named in wasmPaths): that import never passes the fetch shim, so offline it
    // would fail; the blob address loads from the store (found by the step-6b round-trip test).
    const libUrls = new Map();
    const libUrl = (url) => {
      if (!libUrls.has(url)) libUrls.set(url, (async () => URL.createObjectURL(new Blob([await (await fetch(url)).text()], { type: "text/javascript" })))());
      return libUrls.get(url);
    };
    const libs = new Map();
    const importLib = (url) => {
      if (!libs.has(url)) libs.set(url, (async () => {
        const text = await (await fetch(url)).text();
        try { return await import(URL.createObjectURL(new Blob([text], { type: "text/javascript" }))); }
        catch (e) {
          if (offlineNow()) throw new Error("importing " + nameOf(url) + " from the store failed (" + e.message + "), and " + (OFFLINE ? OFFLINE_WHY : "there is no internet") + ", so it was not imported from the web either");
          postMessage({ type: "log", level: "warn", msg: "importing " + nameOf(url) + " from the store failed (" + e.message + "); importing it from the web address" });
          return import(url);
        }
      })());
      return libs.get(url);
    };
  `;

  // THE SHARED RUNTIME (EFF-15, 2026-10-20; research/eff15/README.md): Supertonic and the three listeners load
  // Transformers.js 4.3.1 with ONNX Runtime 1.31.0-dev's asyncify build (the ORT JavaScript Transformers.js 4.3.x
  // bundles, now with its own wasm; the Kokoro newer engine used it too until it went on 2026-11-09). One definition,
  // so the addresses stay byte-identical (the store keys by address: one stored copy), and ONE owner name for the three
  // files in every catalog, so Delete of Supertonic or a listener never takes the runtime the others use; only Delete
  // of this owner does. RETIRED: files the reader no longer uses, still in stores made before: the old runtime
  // (Transformers.js 4.3.0 + ORT 1.30.0's wasm, Supertonic's and the listeners' until EFF-15) and, since 2026-11-09, the
  // voices that went (Jon's plan 7, 21-24: the engines hand theirs to retire()). Each is listed under its own "no longer
  // used" owner so Settings → Storage offers a Delete for them, never deleted by themselves (BUGS 11), and an offline
  // package that holds them leaves them out (package.js).
  const T4LIB = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.1/dist/transformers.min.js";
  const T4ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/ort-wasm-simd-threaded.asyncify.";
  const RUNTIME = Object.freeze({ owner: "Transformers.js 4.3.1 runtime (Supertonic, listeners)", lib: T4LIB, ort: T4ORT,
    files: Object.freeze([{ url: T4LIB, size: 586230 }, { url: T4ORT + "mjs", size: 53057 }, { url: T4ORT + "wasm", size: 26861777 }]) });
  const OLDORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/ort-wasm-simd-threaded.asyncify.";
  const GONE_VOICES = "Voices no longer offered";
  const RETIRED = [{ owner: "Old runtime, no longer used (Transformers.js 4.3.0 + ORT 1.30)",
    files: [{ url: "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.0/dist/transformers.min.js", size: 581935 }, { url: OLDORT + "mjs", size: 53057 }, { url: OLDORT + "wasm", size: 26781914 }] },
    { owner: GONE_VOICES, files: [] }];
  // An engine's files for voices that went: under "Voices no longer offered".
  function retire(files) { RETIRED[1].files.push(...files.map((f) => ({ url: href(f.url), size: Number(f.size) || 0 }))); }
  const retired = (url) => RETIRED.some((o) => o.files.some((f) => href(f.url) === href(url)));

  g.MODELS = { KEEP_NOTE, CACHE, CEILING_KEY, SOURCES, RUNTIME, RETIRED, GONE_VOICES, retire, retired, get WORKER() { return workerText(); }, PEAK_MB, peak, nameOf, typeOf, need, get, ensure, put, has, fit, fitMemory, ceiling, stored, remove, persist, MB,
    offline, offlineWhy, href, track, syncOffline, owners: () => new Map(owners), sizes: () => new Map(sizes), downloading: () => Array.from(inflight.keys()) };
})();

/* ==== src/voicework.js ==== */
// voicework.js: the model voices' workers. Each model voice runs in a classic blob worker (a module
// worker made from a blob fails silently on file:// pages; dynamic import() inside a classic one
// works) with its libraries imported there from the store (models.js). VOICEWORK.pool({ id, name,
// code }) makes a pool for an engine's worker-side code: a string defining ENGINE = { init(opts,
// api), synth(text, opts, api), stop() }, which runs after the wasm memory hook, MODELS.WORKER and
// the protocol below. pool.init(opts, copies) starts the first worker and loads the voice in it
// (download progress on pool.status), then grows to `copies` identical workers one at a time in the
// background (processor voices; every worker is single-threaded here: no cross-origin isolation);
// pool.synth(text, opts, ms) gives a piece to a free worker with a watchdog of ms; a worker that dies
// or never answers is ended and replaced and the piece asked for once more; the second failure is
// the voice's, with the real error text (never a bare number: BUGS 1); pool.stop() abandons the work
// in flight (the busy workers are ended, a model loop cannot be interrupted; the idle ones keep the
// model); pool.close() ends them all. Each worker wraps WebAssembly.Memory / instantiate before its
// libraries load and reports its wasm memory with every answer: pool.memory() is the "memory:" text,
// logged (type memory) at load, every 10 pieces and in the player's Stop summary. The worker side
// answers init / synth / stop / memory, posts hello / log / progress / fetched / done / fail, checks
// the sound (nothing, NaN), normalises peaks above 0.98 down (BUGS 8), explains a bare ONNX error
// number in words, and sends a compact copy of the samples. VOICEWORK.gpu() says what WebGPU gives
// here ({ ok, f16, name }, asked once); VOICEWORK.copies(n) is the copies to run on the processor.
// Step 8a: the listeners (listener.js) use the same pools with a `hear` message (ENGINE.hear(audio, opts)
// in the worker; pool.hear(audio, opts, ms) on the page).
(function () {
  const g = globalThis;
  const PEAK = 0.98;
  const MB = (n) => (n >= 1e8 ? (n / 1e6).toFixed(0) : (n / 1e6).toFixed(1)) + " MB";
  const firstLine = (s) => String(s || "").split("\n")[0];

  // Peaks above PEAK scaled down in place. Gives { peak (after), peakBefore, nan }.
  function normalize(audio) {
    let peak = 0, nan = 0;
    for (let i = 0; i < audio.length; i++) {
      const v = audio[i];
      if (v !== v) { nan++; continue; }
      const m = v < 0 ? -v : v;
      if (m > peak) peak = m;
    }
    const peakBefore = peak;
    if (peak > 0.98) { const k = 0.98 / peak; for (let i = 0; i < audio.length; i++) audio[i] *= k; peak = 0.98; }
    return { peak, peakBefore, nan };
  }

  // A bare number is an ONNX Runtime error code, not an explanation; a failed allocation means the
  // model does not fit in memory here.
  function explain(err) {
    let m = firstLine((err && err.message) || err || "unknown error").trim();
    if (/^\d+$/.test(m)) m = `ONNX Runtime error code ${m} with no message: the model could not run here (on a graphics card this usually means it has no 16-bit math, shader-f16, or too little graphics memory)`;
    else if (/allocation failed|out of memory|OOM/i.test(m)) m += " — not enough memory for this voice here";
    return m;
  }

  // ---- The worker side -------------------------------------------------------------------------------
  // The wasm memory hook: every WebAssembly.Memory the libraries make or are given is kept, and
  // wasmMB() adds them up (a wasm memory only grows, so the figure is the peak so far).
  const HOOK = `
    const WASM_MEMS = [];
    function wasmMB() { let t = 0; for (const m of WASM_MEMS) { try { t += m.buffer.byteLength; } catch (e) {} } return Math.round(t / 1048576); }
    (function () {
      if (typeof WebAssembly === "undefined") return;
      const keep = (m) => { if (m instanceof WebAssembly.Memory && WASM_MEMS.indexOf(m) < 0) WASM_MEMS.push(m); };
      const scan = (inst, imports) => {
        try { for (const k in inst.exports) keep(inst.exports[k]); } catch (e) {}
        try { for (const a in imports) for (const b in imports[a]) keep(imports[a][b]); } catch (e) {}
      };
      const Mem = WebAssembly.Memory;
      WebAssembly.Memory = function (d) { const m = new Mem(d); keep(m); return m; };
      WebAssembly.Memory.prototype = Mem.prototype;
      for (const fn of ["instantiate", "instantiateStreaming"]) {
        const orig = WebAssembly[fn];
        if (orig) WebAssembly[fn] = function (src, imports) { return orig.apply(this, arguments).then((r) => { scan(r.instance || r, imports); return r; }); };
      }
    })();
  `;
  const PROTOCOL = `
    const normalize = ${normalize.toString()};
    const explain = ${explain.toString()};
    const firstLine = ${firstLine.toString()};
    const api = { log: (msg, level) => postMessage({ type: "log", level: level || "info", msg: String(msg) }) };
    function finish(r) {
      if (!r || !r.audio || !r.audio.length) throw new Error("the voice gave no sound");
      let audio = r.audio instanceof Float32Array ? r.audio : Float32Array.from(r.audio);
      if (audio.byteOffset || audio.byteLength !== audio.buffer.byteLength) audio = audio.slice();
      const s = normalize(audio);
      if (s.nan) throw new Error("the voice gave broken sound (" + s.nan + " samples are not numbers)");
      return Object.assign({}, r, { audio, peak: s.peak, peakBefore: s.peakBefore });
    }
    let workedUntil = 0;
    onmessage = async (e) => {
      const m = e.data;
      if (m.type === "stop") { try { if (ENGINE.stop) ENGINE.stop(); } catch (x) {} return; }
      if (m.type === "memory") { postMessage({ type: "memory", id: m.id, wasmMB: wasmMB() }); return; }
      try {
        let result;
        if (m.type === "init") result = await ENGINE.init(m.opts, api);
        else if (m.type === "synth") { result = finish(await ENGINE.synth(m.text, m.opts, api)); workedUntil = performance.now(); }
        else if (m.type === "hear") { result = await ENGINE.hear(m.audio, m.opts, api); workedUntil = performance.now(); }
        else throw new Error("unknown message " + m.type);
        postMessage({ type: "done", id: m.id, result: result || {}, wasmMB: wasmMB() }, result && result.audio ? [result.audio.buffer] : []);
      } catch (err) {
        postMessage({ type: "fail", id: m.id, error: explain(err), cannot: /not enough memory/.test(explain(err)), wasmMB: wasmMB() });
      }
    };
    self.addEventListener("unhandledrejection", (e) => api.log("unhandled in the worker: " + firstLine((e.reason && (e.reason.message || e.reason)) || "?"), "warn"));
    let pulse = performance.now();
    setInterval(() => {
      const now = performance.now(), gap = (now - pulse) / 1000, was = pulse;
      pulse = now;
      if (gap > 3 && workedUntil < was) api.log("this worker was not run for " + gap.toFixed(1) + " s", "warn");
    }, 1000);
    postMessage({ type: "hello" });
  `;

  // ---- The page side ---------------------------------------------------------------------------------
  let gpuInfo = null;
  function gpu() {
    if (gpuInfo) return gpuInfo;
    gpuInfo = (async () => {
      if (!navigator.gpu) return { ok: false, f16: false, name: "", why: "this browser gives no WebGPU here" };
      let adapter = null;
      try { adapter = await navigator.gpu.requestAdapter(); } catch (e) { return { ok: false, f16: false, name: "", why: `WebGPU refused an adapter: ${e.message}` }; }
      if (!adapter) return { ok: false, f16: false, name: "", why: "WebGPU found no graphics adapter" };
      const info = adapter.info || {};
      const name = [info.vendor, info.architecture, info.description].filter(Boolean).join(" ") || "unnamed adapter";
      const f16 = !!(adapter.features && adapter.features.has("shader-f16"));
      g.log && g.log("voice", `WebGPU: ${name}, 16-bit math (shader-f16) ${f16 ? "yes" : "no"}`);
      return { ok: true, f16, name, why: "" };
    })();
    return gpuInfo;
  }
  // Copies on the processor: automatic since 2026-11-09 (Jon's plan 7.5; the Copies setting went): half the threads, up
  // to 8 (Jon's PC: 8 copies of Kokoro q8 = 1.9×), as the memory allows: with a measured working-memory ceiling
  // (models.js) no more copies than fit in it, each taking the voice's peak (what: { engine, runOn, precision }). A
  // number n above 0 is taken as it is (the full benchmark and the tests).
  function copies(n, what) {
    if (Number(n) > 0) return Math.max(1, Math.min(16, Math.round(Number(n))));
    const auto = Math.max(1, Math.min(8, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
    const c = what && g.MODELS && MODELS.ceiling ? MODELS.ceiling() : null, each = what && g.MODELS && MODELS.peak ? MODELS.peak(what.engine, what.runOn || "cpu", what.precision) : 0;
    return c && c.measured && !c.top && !c.crashed && each > 0 ? Math.max(1, Math.min(auto, Math.floor(c.mb / each))) : auto;
  }

  function pool(spec) {
    const name = spec.name || spec.id;
    const code = [HOOK, g.MODELS.WORKER, PROTOCOL, spec.code].join("\n");
    const P = { id: spec.id, name, copies: 1, workers: [], status: "", opts: null, key: "", pieces: 0, deaths: 0, growing: false, growFailed: "" };
    const waiters = [];
    let next = 0, seq = 0, startP = null;
    const wake = () => { while (waiters.length) waiters.shift()(); };
    const onStatus = (t) => { P.status = t; if (spec.onStatus) spec.onStatus(t); };
    const live = () => P.workers.filter((r) => r.ready);

    function spawn() {
      return new Promise((resolve, reject) => {
        const rec = { n: ++next, w: null, ready: false, busy: false, jobs: new Map(), wasmMB: 0, peakMB: 0, got: [], gotBytes: 0, dead: false };
        const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
        let w;
        try { w = new Worker(url, { name: `${spec.id}-${rec.n}` }); } catch (e) { URL.revokeObjectURL(url); reject(new Error(`the ${name} worker could not be started: ${e.message}`)); return; }
        URL.revokeObjectURL(url);
        if (g.MODELS && MODELS.track) MODELS.track(w);       // told when Offline mode changes (D15)
        rec.w = w;
        let started = false;
        const timer = setTimeout(() => { if (!started) { w.terminate(); reject(new Error(`the ${name} worker did not start in 10 s`)); } }, 10000);
        w.onerror = (e) => {
          if (e.preventDefault) e.preventDefault();
          const msg = e.message || "the worker stopped without a message";
          if (!started) { clearTimeout(timer); w.terminate(); reject(new Error(`the ${name} worker failed to start: ${msg}`)); return; }
          died(rec, Object.assign(new Error(`the ${name} worker stopped: ${msg}`), { worker: true }));
        };
        w.onmessage = (e) => {
          const m = e.data;
          if (m.type === "hello") { started = true; clearTimeout(timer); resolve(rec); return; }
          if (m.type === "log") { g.log(m.level === "error" ? "error" : "worker", `${name}${rec.n > 1 ? " #" + rec.n : ""}: ${m.msg}`); return; }
          if (m.type === "progress") { onStatus(`${m.total && m.loaded >= m.total ? "Loading" : "Downloading"} ${m.name}: ${MB(m.loaded)}${m.total ? ` of ${MB(m.total)}` : ""}`); return; }
          if (m.type === "fetched") {
            if (m.from === "web") g.log("download", `${name} worker downloaded ${m.name} (${MB(m.size)} in ${(m.ms / 1000).toFixed(1)} s)`);
            else { rec.got.push(m.name); rec.gotBytes += m.size; }
            return;
          }
          if (m.wasmMB) { rec.wasmMB = m.wasmMB; rec.peakMB = Math.max(rec.peakMB, m.wasmMB); }
          const job = rec.jobs.get(m.id);
          if (!job) return;
          rec.jobs.delete(m.id);
          clearTimeout(job.timer);
          if (m.type === "fail") job.rej(Object.assign(new Error(m.error), { cannot: !!m.cannot }));
          else job.res(m.type === "memory" ? m.wasmMB : m.result);
        };
      });
    }
    function send(rec, type, payload, ms, transfer) {
      return new Promise((res, rej) => {
        const id = ++seq;
        const job = { res, rej, type, timer: 0 };
        rec.jobs.set(id, job);
        if (ms > 0) job.timer = setTimeout(() => {
          if (!rec.jobs.has(id)) return;
          const text = payload && payload.text ? ` while making "${String(payload.text).slice(0, 40)}…"` : "";
          died(rec, Object.assign(new Error(`no answer from the ${name} worker in ${Math.round(ms / 1000)} s${text}`), { worker: true, timeout: true }));
        }, ms);
        rec.w.postMessage(Object.assign({ type, id }, payload || {}), transfer || []);
      });
    }
    // A worker that died or hangs: ended, its jobs failed, out of the pool. The next synth replaces it.
    function died(rec, err) {
      if (rec.dead) return;
      rec.dead = true;
      if (!err.stopped) P.deaths++;
      try { rec.w.terminate(); } catch (e) {}
      P.workers = P.workers.filter((r) => r !== rec);
      for (const job of rec.jobs.values()) { clearTimeout(job.timer); job.rej(err); }
      rec.jobs.clear();
      g.log(err.stopped ? "voice" : "error", `${name} worker${rec.n > 1 ? " #" + rec.n : ""} ended: ${err.message}${P.workers.length ? "" : "; it is started again on the next piece"}`);
      wake();
    }
    const INIT_MS = 240000;        // a load that takes longer than this is stuck (the files are prefetched by the page)
    async function startOne() {
      const rec = await spawn();
      P.workers.push(rec);
      const t0 = performance.now();
      try { rec.result = await send(rec, "init", { opts: P.opts }, INIT_MS); }
      catch (e) { if (!rec.dead) { P.workers = P.workers.filter((r) => r !== rec); rec.w.terminate(); } throw e; }
      if (rec.dead) throw new Error(`the ${name} worker stopped while loading`);
      rec.ready = true;
      rec.busy = false;
      g.log("voice", `${name}${rec.n > 1 ? " copy #" + rec.n : ""} loaded in ${((performance.now() - t0) / 1000).toFixed(1)} s${rec.got.length ? ` (${rec.got.length} files from the store, ${MB(rec.gotBytes)})` : ""}`);
      rec.got = []; rec.gotBytes = 0;
      // Fewer copies asked for while this one loaded (init(opts, 1) during a grow): shrink() skipped it
      // then, as it was not ready, so it is ended now instead of running on unwanted (steady-tests 2026-10-22).
      if (live().length > P.copies) shrink();
      wake();
      return rec;
    }
    // The first worker: started once at a time; the pool's init and a restart share it.
    function start() {
      if (!startP) startP = startOne().finally(() => { startP = null; });
      return startP;
    }
    async function grow() {
      if (P.growing) return;
      P.growing = true;
      try {
        while (P.opts && P.workers.length < P.copies && !P.growFailed) {
          try { await startOne(); } catch (e) {
            // A stop while a copy was loading (the reading stopped, the voice changed) is no failure: no error, and the
            // next load grows again. Copies are automatic since 2026-11-09, so the pool grows to several on any processor.
            if (e && e.stopped) { g.log("voice", `${name}: no more copies loaded for now (${firstLine(e.message)}; ${live().length} running)`); break; }
            P.growFailed = firstLine(e.message); g.log("error", `no more ${name} copies: ${P.growFailed} (${live().length} running)`); break;
          }
        }
      } finally { P.growing = false; }
    }

    function shrink() {
      while (live().length > P.copies) {
        const rec = live().reverse().find((r) => !r.busy);
        if (!rec) return;
        rec.dead = true; rec.w.terminate();
        P.workers = P.workers.filter((r) => r !== rec);
        g.log("voice", `${name} copy #${rec.n} ended (${P.copies} wanted)`);
      }
    }
    // Load the voice: the first worker started here (the others follow in the background); workers
    // already loaded get the new opts in place (the worker side decides what that reloads).
    P.init = async function (opts, n) {
      const changed = JSON.stringify(opts) !== P.key;
      P.opts = opts; P.key = JSON.stringify(opts); P.copies = Math.max(1, n || 1);
      if (changed) P.growFailed = "";
      let first = live()[0];
      if (!first) { onStatus(`Loading ${name}`); first = await start(); onStatus(""); g.log("memory", P.memory()); }
      else if (changed) for (const rec of live()) rec.result = await send(rec, "init", { opts }, INIT_MS);
      shrink();
      if (P.workers.length < P.copies) grow();
      return first.result || {};
    };
    async function pick() {
      for (;;) {
        const rec = P.workers.find((r) => r.ready && !r.busy);
        if (rec) { rec.busy = true; return rec; }
        if (!P.workers.length) { if (!P.opts) throw new Error(`${name} is not loaded`); await start(); if (P.workers.length < P.copies) grow(); continue; }
        await new Promise((r) => waiters.push(r));
      }
    }
    P.synth = async function (text, opts, ms) {
      const limit = ms > 0 ? ms : 120000 + 400 * String(text).length;
      for (let attempt = 0; ; attempt++) {
        const rec = await pick();
        try {
          const r = await send(rec, "synth", { text, opts }, limit);
          rec.busy = false;
          wake();
          if (++P.pieces % 10 === 0) g.log("memory", P.memory());
          return r;
        } catch (e) {
          if (!rec.dead) { rec.busy = false; wake(); }
          if (!e.worker || attempt >= 1) throw e;
          g.log("error", `${name}: ${e.message}; a new worker gets the piece once more`);
        }
      }
    };
    // A listener's job (listener.js): the sound (copied to the worker; kept here for a second ask) to ENGINE.hear, with the
    // same watchdog, one more ask on a fresh worker when the first died, then the real error.
    P.hear = async function (audio, opts, ms) {
      for (let attempt = 0; ; attempt++) {
        const rec = await pick();
        const copy = attempt ? audio.slice() : audio;
        try {
          const r = await send(rec, "hear", { audio: copy, opts }, ms > 0 ? ms : 120000, attempt ? [copy.buffer] : []);
          rec.busy = false;
          wake();
          if (++P.pieces % 10 === 0) g.log("memory", P.memory());
          return r;
        } catch (e) {
          if (!rec.dead) { rec.busy = false; wake(); }
          if (!e.worker || attempt >= 1) throw e;
          g.log("error", `${name}: ${e.message}; a new worker gets the piece once more`);
        }
      }
    };
    P.stop = function () {
      for (const rec of P.workers.slice()) {
        if (rec.jobs.size) died(rec, Object.assign(new Error(`${name} was stopped while it was making a piece`), { stopped: true }));
        else { try { rec.w.postMessage({ type: "stop" }); } catch (e) {} }
      }
      wake();
    };
    P.close = function () {
      for (const rec of P.workers) { rec.dead = true; try { rec.w.terminate(); } catch (e) {} for (const job of rec.jobs.values()) { clearTimeout(job.timer); job.rej(Object.assign(new Error(`${name} was closed`), { stopped: true })); } }
      P.workers = [];
      wake();
    };
    P.memory = function () {
      const ws = P.workers.filter((r) => r.wasmMB);
      const peak = Math.max(0, ...P.workers.map((r) => r.peakMB));
      const heap = performance.memory ? ` · page heap ${Math.round(performance.memory.usedJSHeapSize / 1048576)} MB` : "";
      return `memory: ${name} worker wasm ${ws.length ? ws.map((r) => r.wasmMB + " MB").join(" + ") + ` (peak ${peak})` : "– (not reported yet)"}${P.workers.length > 1 ? ` · ${live().length} copies` : ""}${heap}`;
    };
    Object.defineProperty(P, "ready", { get: () => live().length });
    return P;
  }

  // What every model engine's init does: register and fit-check its files (a voice that won't fit
  // is a `cannot`: the player stops with the reason), get the missing ones (MODELS.ensure: the web, or
  // Voice_data.zip when offline; a file neither can give is a `cannot` naming it) with progress on
  // E.status, then load the voice in E.pool (made on first use from spec.code) with spec.copies.
  async function load(E, spec) {
    g.MODELS.need(spec.owner, spec.files);
    const f = await g.MODELS.fit(spec.files);
    g.log("storage", `${spec.owner}: ${f.text}`);
    if (!f.ok) throw Object.assign(new Error(f.text), { cannot: true });
    E.status = "";
    await g.MODELS.ensure(spec.files, (name, loaded, total, from) => { E.status = `${from === "zip" ? "Taking" : "Downloading"} ${name}${from === "zip" ? " from Voice_data.zip" : ""}: ${MB(loaded)}${total ? ` of ${MB(total)}` : ""}`; });
    if (!E.pool) E.pool = pool({ id: E.id, name: E.name, code: spec.code, onStatus: (t) => { E.status = t; } });
    const r = await E.pool.init(spec.opts, spec.copies);
    E.copies = E.pool.copies;
    E.status = "";
    return r;
  }

  g.VOICEWORK = { pool, load, gpu, copies, normalize, explain, PEAK, HOOK, PROTOCOL, MB };
})();

/* ==== src/engines/kokoro.js ==== */
// engines/kokoro.js: Kokoro 82M, the main voice. Voices in their makers' grade order (PLAN.md "Voice
// order", af_heart first). Precisions fp32 / fp16 / q8 / q4 / q4f16, offered only where they run:
// fp16 and q4f16 need a graphics card with 16-bit math (shader-f16; the GTX 1050 Ti has none), q8 on a
// card is slow and was garbled on the 1050 Ti (the label says so), the processor runs q8 / fp32 / q4.
// fp16 is never picked by itself: on the Pixel's Adreno it gave NaN for every piece (BUGS 28), so the
// default is fp32 on every card and fp16 / q4f16 are choices "faster where it works". NO FALLBACKS
// (PLAN.md, BUGS 29): broken sound (NaN, or all zero) is the precision's fault on this device, not the
// voice's: that precision and where it ran go into the `brokenPrecisions` setting for good ("kokoro
// gpu fp16"), and the chunk FAILS with a plain reason marked `fatal` ("Kokoro fp16 gives broken sound
// on this card (the samples are not numbers). Choose fp32 in Settings → Voice."), which the player
// puts on the status line and in the log as it stops the reading; nothing is switched. The memory
// serves the Settings window only (describe() greys the precision with the reason), and a remembered
// precision chosen again fails at the load the same way. "Run on" card or processor; pace is the
// model's own speed. Asked for the card with no WebGPU here, or for a 16-bit precision on a card
// without shader-f16, init fails with `cannot` and the reason, and the player stops. The player gives
// synth() a piece's sentence CHUNKS (pieces.js), so a card run is a sentence or two: measured
// 2026-10-17 (research/gpu-yield), that cuts the screen freezes while the card works from 48 % of
// the time with 1.6 s worst to 8 % with 0.17 s worst on the 1050 Ti, at the same speed.
//
// The model is the TIMESTAMPED export, onnx-community/Kokoro-82M-v1.0-ONNX-timestamped: the same
// files and sizes as the plain one plus a `durations` output, one value per input token (the two pad
// tokens included), one unit = 600 samples at 24 kHz = 25 ms (seconds = value / 40). How it is run:
// kokoro-js 1.2.1 (which bundles Transformers.js 3.5.1 and ONNX Runtime 1.21.0) loads it as it loads
// the plain model, and its phonemizer (espeak-ng through the phonemizer package, with its English
// rules), tokenizer and voice files are used as they are, because that phonemization is what Jon
// judged (0.6 faults per 100 words). Its generate() reads only `waveform` from the model call and
// drops the rest, so the model's forward() is wrapped once at load to keep every output of the last
// call; synth then has the durations and the token ids of the piece it just made. That is the smaller
// path: calling the model through Transformers.js directly would mean re-writing kokoro-js's English
// text normalisation and phoneme post-processing (and its voice slicing) for no gain. The model's
// real output names are read at load and logged; with `durations` there, wordTimes() turns them into
// one time per word (tokens between space tokens = one word; the total is checked against the audio
// length, within 5 % logged as a match, and the times are scaled to the audio either way); when the
// token words do not pair one-to-one with the speech words, that piece falls back to the estimate
// (counted in the log). Without `durations` the log says so once and the highlight uses the estimate.
// Pieces are cut at 300 characters (the model reads at most 510 phonemes at a time).
// One engine (2026-11-09, Jon's plan 7.2): the "Newer (experimental)" engine choice (Transformers.js 4.3.1 / ONNX
// Runtime 1.31 running the same model) and its download went; kokoro-js 1.2.1 as above is the only way Kokoro runs.
// Its files: owners "Kokoro shared files", "Kokoro engine" and one per precision. The voices graded D+ and below went
// too (plan 7.24): their voice files, where a store still holds them, are "Voices no longer offered" (MODELS.retire),
// and a saved one moves to the nearest kept voice (settings.js MOVES), said once.
(function () {
  const LIB = "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js";
  const WASM = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/ort-wasm-simd-threaded.jsep.";
  const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX-timestamped";
  const VOICE_FILES = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/";   // where kokoro-js gets them
  const HF = `https://huggingface.co/${MODEL}/resolve/main/`;
  const UNIT = 1 / 40;
  const MAX_CHARS = 300;

  // id, name, grade (the makers'), in grade order: A to C- (the D+ and lower went on 2026-11-09, Jon's plan 7.24).
  const VOICES = [
    ["af_heart", "Heart (US female)", "A"], ["af_bella", "Bella (US female)", "A-"], ["af_nicole", "Nicole (US female, soft)", "B-"], ["bf_emma", "Emma (UK female)", "B-"],
    ["af_aoede", "Aoede (US female)", "C+"], ["af_kore", "Kore (US female)", "C+"], ["af_sarah", "Sarah (US female)", "C+"], ["am_fenrir", "Fenrir (US male)", "C+"], ["am_michael", "Michael (US male)", "C+"], ["am_puck", "Puck (US male)", "C+"],
    ["af_nova", "Nova (US female)", "C"], ["af_alloy", "Alloy (US female)", "C"], ["bf_isabella", "Isabella (UK female)", "C"], ["bm_george", "George (UK male)", "C"], ["bm_fable", "Fable (UK male)", "C"],
    ["af_sky", "Sky (US female)", "C-"],
    // The eight men below that grade came back on 2026-12-22 (a book's cast needs more than five men; Jon's session lead decided): last in the list.
    ["bm_lewis", "Lewis (UK male)", "D+"], ["am_onyx", "Onyx (US male)", "D"], ["am_echo", "Echo (US male)", "D"], ["am_eric", "Eric (US male)", "D"], ["am_liam", "Liam (US male)", "D"], ["bm_daniel", "Daniel (UK male)", "D"],
    ["am_santa", "Santa (US male)", "D-"], ["am_adam", "Adam (US male)", "F+"],
  ].map(([id, name, grade]) => ({ id, name: `${name}, grade ${grade}`, grade }));
  // The voices that went (D+ and lower): their files, where a store still holds them, are offered for Delete as no
  // longer used, and an offline package that holds them leaves them out (package.js).
  const GONE = ["af_jessica", "af_river", "bf_alice", "bf_lily"];

  // The precisions: file, size, where they run, what to say.
  const PRECISIONS = [
    { id: "fp32", file: "model.onnx", size: 325532171, gpu: true, cpu: true, label: "fp32 (326 MB): the reference sound" },
    { id: "fp16", file: "model_fp16.onnx", size: 163232776, gpu: true, cpu: false, f16: true, label: "fp16 (163 MB): needs a graphics card with 16-bit math; faster where it works, broken sound on some cards" },
    { id: "q8", file: "model_quantized.onnx", size: 92361055, gpu: true, cpu: true, label: "8-bit (92 MB): best on the processor; slow on a graphics card, garbled on a GTX 1050 Ti" },
    { id: "q4", file: "model_q4.onnx", size: 305215905, gpu: true, cpu: true, label: "4-bit (305 MB): runs on either" },
    { id: "q4f16", file: "model_q4f16.onnx", size: 154584426, gpu: true, cpu: false, f16: true, label: "4-bit with fp16 (155 MB): needs a graphics card with 16-bit math; faster where it works, broken sound on some cards" },
  ];
  // Precisions that gave broken sound on this device (BUGS 28), kept in the settings store for good:
  // information for the Settings window, never an automatic switch (BUGS 29).
  const onWhat = (runOn) => (runOn === "gpu" ? "the card" : "the processor");
  const thisWhat = (runOn) => (runOn === "gpu" ? "this card" : "this processor");
  const brokenKey = (runOn, p) => `kokoro ${runOn} ${p}`;
  const brokenList = () => (globalThis.SETTINGS ? SETTINGS.get("brokenPrecisions") : []) || [];
  const isBroken = (runOn, p) => brokenList().includes(brokenKey(runOn, p));
  function markBroken(runOn, p) {
    const list = brokenList().slice();
    if (list.includes(brokenKey(runOn, p))) return;
    list.push(brokenKey(runOn, p));
    if (globalThis.SETTINGS) SETTINGS.set("brokenPrecisions", list);
  }
  const CHOOSE = (p) => `Choose ${p === "fp32" ? "8-bit" : "fp32"} in Settings → Voice.`;
  const fail = (message, kind) => Object.assign(new Error(message), { [kind]: true });
  // Why precision p can't be used on runOn here ("" when it can): the device (caps = VOICEWORK.gpu()'s
  // { ok, f16, name, why }), the precision's own limits, then the memory of broken sound.
  function offReason(caps, runOn, p) {
    if (runOn === "gpu") {
      if (!(caps && caps.ok)) return (caps && caps.why) || "no graphics card here";
      if (p.f16 && !caps.f16) return `needs a graphics card with 16-bit math (shader-f16); ${caps.name || "this card"} has none`;
    } else if (!p.cpu) return "a graphics-card precision; the processor runs fp32, 8-bit or 4-bit";
    if (isBroken(runOn, p.id)) return `gave broken sound on ${thisWhat(runOn)} before (remembered on this device)`;
    return "";
  }
  // The precisions this device can run (no reason against them): [{ id, label, size }].
  const precisions = (caps, runOn) => PRECISIONS.filter((p) => !offReason(caps, runOn, p)).map((p) => ({ id: p.id, label: p.label, size: p.size }));
  // The runtime files kokoro-js needs beside itself (Transformers.js 3.5.1's ONNX Runtime 1.21).
  const ENGINE_LABEL = "kokoro-js 1.2.1, Transformers.js 3.5.1, ONNX Runtime 1.21";
  const RUNTIME_LIBS = [{ url: WASM + "mjs", size: 44484 }, { url: WASM + "wasm", size: 21596019 }];
  const libsOf = () => [{ url: LIB, size: 2135146 }].concat(RUNTIME_LIBS);
  function files(opts) {
    const p = PRECISIONS.find((x) => x.id === opts.precision) || PRECISIONS[0];
    return libsOf().concat([{ url: HF + "config.json", size: 44 }, { url: HF + "tokenizer.json", size: 3497 }, { url: HF + "tokenizer_config.json", size: 113 },
      { url: HF + "onnx/" + p.file, size: p.size }, { url: VOICE_FILES + opts.voice + ".bin", size: 523000 }]);
  }
  // Every file Kokoro can use, by owner (Settings → Storage's list and Delete, the offline package's
  // maker): one model file per precision, and the shared rest (libraries, settings, every voice).
  const catalog = () => [{ owner: "Kokoro shared files", files: files({ precision: "fp32", voice: VOICES[0].id }).filter((f) => !/\/onnx\//.test(f.url) && !/\/voices\//.test(f.url) && !RUNTIME_LIBS.some((l) => l.url === f.url)).concat(VOICES.map((v) => ({ url: VOICE_FILES + v.id + ".bin", size: 523000 }))) },
    { owner: "Kokoro engine", files: RUNTIME_LIBS.map((f) => Object.assign({}, f)) }]
    .concat(PRECISIONS.map((p) => ({ owner: `Kokoro ${p.id} model`, files: [{ url: HF + "onnx/" + p.file, size: p.size }] })));
  if (MODELS.retire) MODELS.retire(GONE.map((id) => ({ url: VOICE_FILES + id + ".bin", size: 523000 })));

  // The word times from the model's durations. phonemes: one symbol per token (the pads as "$");
  // durations: one value per token. The tokens between space tokens are the "token words"; they pair
  // with the speech words in order, but espeak-ng joins some little words to their neighbour ("of
  // the" is one token word) and the text rules can split one, so when the counts differ a token word
  // much longer than the speech word expected takes two speech words (split by their expected
  // length), and a speech word much longer than its token word takes two. Gives { words: [[word,
  // from, to]], total, ratio, ok, matched, merged, split, groups, count }: total is the durations' sum
  // in seconds, ratio total / audio length, ok whether that is within 5 % (the times are scaled to
  // the audio either way), matched whether the counts were equal.
  function wordTimes(speech, phonemes, durations, audioSec) {
    if (!phonemes || !durations || !durations.length || durations.length !== phonemes.length) return null;
    const total = durations.reduce((a, b) => a + Number(b), 0) * UNIT;
    const ratio = audioSec > 0 && total > 0 ? total / audioSec : 0;
    const scale = ratio > 0 ? 1 / ratio : 1;
    const groups = [];
    let start = -1;
    for (let i = 0; i < phonemes.length; i++) {
      const gap = phonemes[i] === " " || ((i === 0 || i === phonemes.length - 1) && phonemes[i] === "$");
      if (gap) { if (start >= 0) { groups.push([start, i]); start = -1; } }
      else if (start < 0) start = i;
    }
    if (start >= 0) groups.push([start, phonemes.length]);
    const words = String(speech).split(/\s+/).filter(Boolean);
    const out = { words: [], total, ratio, ok: ratio > 0 && Math.abs(ratio - 1) <= 0.05, matched: words.length === groups.length, merged: 0, split: 0, groups: groups.length, count: words.length };
    if (!words.length || !groups.length) { out.words = null; return out; }
    const cum = [];
    let c = 0;
    for (const d of durations) { c += Number(d) * UNIT * scale; cum.push(c); }
    // A word starts where the one before it ends; the first after the leading pad token (silence).
    const from = (g) => (g === 0 ? (groups[0][0] > 0 ? cum[groups[0][0] - 1] : 0) : cum[groups[g - 1][1] - 1]), to = (g) => cum[groups[g][1] - 1];
    const lens = groups.map(([a, b]) => b - a);
    const perChar = lens.reduce((n, l) => n + l, 0) / words.reduce((n, w) => n + w.length, 0);
    const expect = words.map((w) => w.length * perChar);
    let g = 0;
    for (let w = 0; w < words.length; w++) {
      const wordsLeft = words.length - w, groupsLeft = groups.length - g;
      if (groupsLeft <= 0) { const end = to(groups.length - 1); out.words.push([words[w], end, end]); continue; }
      if (wordsLeft > groupsLeft && w + 1 < words.length && lens[g] >= 1.5 * expect[w]) {
        const a = from(g), b = to(g), mid = a + (b - a) * expect[w] / (expect[w] + expect[w + 1]);
        out.words.push([words[w], a, mid], [words[w + 1], mid, b]);
        out.merged++; w++; g++;
      } else if (groupsLeft > wordsLeft && g + 1 < groups.length && expect[w] >= 1.5 * lens[g]) {
        out.words.push([words[w], from(g), to(g + 1)]);
        out.split++; g += 2;
      } else { out.words.push([words[w], from(g), to(g)]); g++; }
    }
    if (g < groups.length) out.words[out.words.length - 1][2] = to(groups.length - 1);
    return out;
  }

  const WORKER = `
    const LIB = ${JSON.stringify(LIB)}, WASM = ${JSON.stringify(WASM)}, MODEL = ${JSON.stringify(MODEL)};
    self.ENGINE = {
      tts: null, key: "", last: null, vocab: null, symbols: new Map(), outputs: [],
      async init(opts, api) {
        const key = opts.runOn + " " + opts.precision;
        if (this.tts && this.key === key) return { outputs: this.outputs, same: true };
        const lib = await importLib(LIB);
        lib.env.wasmPaths = { mjs: await libUrl(WASM + "mjs"), wasm: WASM + "wasm" };     // the .mjs from the store (offline too)
        if (this.tts) { try { await this.tts.model.dispose(); } catch (e) {} this.tts = null; this.key = ""; }
        const tts = await lib.KokoroTTS.from_pretrained(MODEL, { dtype: opts.precision, device: opts.runOn === "gpu" ? "webgpu" : "wasm" });
        const model = tts.model, forward = model.forward, me = this;
        model.forward = async function (inputs) { const out = await forward.call(this, inputs); me.last = { ids: inputs.input_ids, out }; return out; };
        const session = model.sessions && model.sessions.model;
        this.outputs = session && session.outputNames ? Array.from(session.outputNames) : [];
        this.vocab = tts.tokenizer && tts.tokenizer.model && Array.isArray(tts.tokenizer.model.vocab) ? tts.tokenizer.model.vocab : null;
        this.tts = tts; this.key = key;
        return { outputs: this.outputs, vocab: !!this.vocab };
      },
      symbol(id) {
        if (this.vocab && this.vocab[id] != null) return this.vocab[id];
        if (!this.symbols.has(id)) { let s = "?"; try { s = this.tts.tokenizer.decode([id], { skip_special_tokens: false }); } catch (e) {} this.symbols.set(id, s); }
        return this.symbols.get(id);
      },
      async synth(text, opts, api) {
        this.last = null;
        const out = await this.tts.generate(text, { voice: opts.voice, speed: Number(opts.pace) > 0 ? Number(opts.pace) : 1 });
        const r = { audio: out.audio, sampleRate: out.sampling_rate };
        const L = this.last;
        if (L && L.out && L.out.durations && L.ids) {
          r.durations = Array.from(L.out.durations.data, Number);
          r.phonemes = Array.from(L.ids.data, Number).map((i) => this.symbol(i)).join("");
        }
        return r;
      },
      stop() {},
    };
  `;

  const E = {
    id: "kokoro", name: "Kokoro", kind: "natural",
    voices: VOICES,
    can: { timing: true, reroll: false, copies: true },
    sampleRate: 24000, maxChars: MAX_CHARS,
    status: "", copies: 1, pool: null,
    where: "", runOn: "", precision: "", caps: null, timed: { pieces: 0, matched: 0, ok: 0, said: false },
    precisions, offReason, files, catalog, wordTimes, PRECISIONS, RUNTIME_LIBS, GONE, LIB, MODEL, code: WORKER,

    async init(opts) {
      if (!VOICES.some((v) => v.id === opts.voice)) throw fail(`Kokoro has no voice "${opts.voice}". Choose one in Settings → Voice.`, "cannot");
      const voice = opts.voice, runOn = opts.runOn === "cpu" ? "cpu" : "gpu";
      const caps = await VOICEWORK.gpu();
      if (runOn === "gpu" && !caps.ok) throw fail(`${caps.why}: Kokoro cannot run on the graphics card here. Choose "Processor" in Settings → Voice → More.`, "cannot");
      const p = PRECISIONS.find((x) => x.id === opts.precision);
      if (!p) throw fail(`Kokoro has no precision "${opts.precision}". Choose one in Settings → Voice.`, "cannot");
      if (isBroken(runOn, p.id)) throw fail(`Kokoro ${p.id} gave broken sound on ${thisWhat(runOn)} before (remembered on this device). ${CHOOSE(p.id)}`, "fatal");
      if (runOn === "gpu" && p.f16 && !caps.f16) throw fail(`This graphics card (${caps.name}) has no 16-bit math (shader-f16), so Kokoro ${p.id} cannot run on it. Choose fp32, 8-bit or 4-bit in Settings → Voice.`, "cannot");
      if (runOn === "cpu" && !p.cpu) throw fail(`Kokoro ${p.id} is a graphics-card precision. On the processor choose 8-bit, fp32 or 4-bit in Settings → Voice.`, "cannot");
      const o = { voice, runOn, precision: p.id, pace: Number(opts.pace) > 0 ? Number(opts.pace) : 1 };
      let r;
      // Copies on the processor: automatic (half the threads, up to 8, as the measured memory allows: Jon's plan 7.5).
      try { r = await VOICEWORK.load(this, { owner: "Kokoro", files: files(o), code: WORKER, opts: o, copies: runOn === "gpu" ? 1 : VOICEWORK.copies(opts.copies, { engine: "kokoro", runOn, precision: p.id }) }); }
      catch (e) {
        // A failed load leaves ONNX Runtime's WebGPU state unusable for the next model in the same
        // worker (research/gpu-experiments, the phone-check dry run): the workers go, the next Play
        // starts fresh ones. No fallbacks: the reading stops with the reason (the player).
        if (this.pool) { this.pool.close(); this.pool = null; log("voice", "Kokoro's workers closed after the failed load"); }
        throw e;
      }
      this.where = runOn === "gpu" ? `the graphics card (${caps.name})` : "the processor";
      this.runsOn = runOn === "gpu" ? "the card" : `the processor (${this.copies} cop${this.copies === 1 ? "y" : "ies"})`;
      this.runOn = runOn; this.precision = p.id; this.caps = caps;
      const outs = r.outputs || [];
      this.can.timing = outs.includes("durations");
      if (!r.same) {
        log("voice", `Kokoro ${voice}, ${p.id}, on ${this.where}, ${ENGINE_LABEL}; model outputs: ${outs.join(", ") || "(not reported)"}`);
        log("timing", this.can.timing ? "the model gives durations: word times come from the voice" : "this model has no durations output: the word highlight falls back to the estimate");
        this.timed = { pieces: 0, matched: 0, ok: 0, said: false };
      }
    },
    // Broken sound is the precision's fault on this device (BUGS 28): remembered for the Settings
    // window, and the reading fails with the reason (BUGS 29); nothing is switched.
    broken(why) {
      markBroken(this.runOn, this.precision);
      log("voice", `remembered on this device: Kokoro ${this.precision} on ${onWhat(this.runOn)} gives broken sound (Settings greys it)`);
      return fail(`Kokoro ${this.precision} gives broken sound on ${thisWhat(this.runOn)} (${why}). ${CHOOSE(this.precision)}`, "fatal");
    },
    async synth(piece, opts) {
      const o = { voice: opts.voice, pace: Number(opts.pace) > 0 ? Number(opts.pace) : 1 };
      let r;
      try { r = await this.pool.synth(piece.speech, o); }
      catch (e) { throw /broken sound|not numbers/.test(String(e && e.message)) ? this.broken("the samples are not numbers") : e; }
      // All zero is broken sound only for a chunk with words in it; silence for one with none is not the precision's fault (P14).
      if (!(r.peak > 0)) throw /[\p{L}\p{N}]/u.test(piece.speech) ? this.broken("all the samples are zero") : new Error(`the voice gave only silence for "${String(piece.speech).slice(0, 40)}" (nothing to say in it)`);
      const out = { audio: r.audio, sampleRate: r.sampleRate, peak: r.peak };
      if (r.durations) {
        const t = wordTimes(piece.speech, r.phonemes, r.durations, r.audio.length / r.sampleRate);
        const T = this.timed;
        T.pieces++;
        if (t) {
          if (t.matched) T.matched++;
          if (t.ok) T.ok++;
          if (T.pieces <= 3 || T.pieces % 20 === 0 || !t.ok) log("timing", `word times: ${t.count} words, ${t.groups} token words${t.matched ? "" : ` (${t.merged} token word${t.merged === 1 ? "" : "s"} shared by two words, ${t.split} word${t.split === 1 ? "" : "s"} over two)`}; the durations add up to ${t.total.toFixed(2)} s against ${(r.audio.length / r.sampleRate).toFixed(2)} s of sound (${t.ok ? "match" : "off by " + Math.round(Math.abs(t.ratio - 1) * 100) + " %"}) · ${T.matched} of ${T.pieces} pieces paired one to one, ${T.ok} within 5 %`);
          if (t.words) out.words = t.words;
        } else if (!T.said) { T.said = true; log("timing", `the durations did not line up with the tokens (${r.durations.length} values, ${(r.phonemes || "").length} tokens): the estimate is used`); }
      }
      return out;
    },
    stop() { if (this.pool) this.pool.stop(); },
    memory() { return this.pool ? this.pool.memory() : ""; },
    isBroken, brokenKey,
    // For the Settings window: the knobs that apply to Kokoro, every value with the reason it can't
    // be used here (greyed there), or "" when it can. Copies are automatic (no knob since 2026-11-09).
    describe(caps, runOn) {
      const gpuOff = caps && caps.ok ? "" : (caps && caps.why) || "no graphics card here";
      return {
        runOn: [{ id: "gpu", label: "Graphics card", off: gpuOff }, { id: "cpu", label: "Processor", off: "" }],
        precisions: PRECISIONS.map((p) => ({ id: p.id, label: p.label, size: p.size, off: offReason(caps, runOn, p) })),
        pace: true, steps: false,
      };
    },
  };
  ENGINE.register(E);
})();

/* ==== src/engines/piper.js ==== */
// engines/piper.js: Piper (VITS) voices, the English voices of rhasspy/piper-voices with one speaker (24, see LIST), on
// the processor only. low / medium / high are not a quality order for Jon: amy and lessac (the tested
// best) come first, then the rest by name. onnxruntime-web 1.22.0 (the wasm build, one thread per
// worker) runs the voice's .onnx; the text goes to phonemes through the espeak-ng phonemizer, the
// phonemizer package 1.2.1, the one the old app used (punctuation kept between the words, as before),
// then to the voice's phoneme ids. Pace is Piper's length scale (1 / pace, so pace above 1 is faster,
// as for Kokoro). No speaker number (the voices with several speakers went, 2026-11-09); there is no
// steps knob (BUGS 6). Copies on the processor, automatic. The sample rate comes from the voice's config (16 kHz low,
// 22.05 kHz medium and high). Pieces are cut at 400 characters. A voice id Piper does not have fails
// at init with the reason (`cannot`; no fallbacks, PLAN.md).
(function () {
  const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";
  const PHON = "https://cdn.jsdelivr.net/npm/phonemizer@1.2.1/dist/phonemizer.js";
  const VOICES_URL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/";
  const MAX_CHARS = 400;

  // id, .onnx bytes, .onnx.json bytes (rhasspy/piper-voices voices.json, 2026-10-17). One speaker each: the voices with
  // many speakers and the Speaker setting went on 2026-11-09 (Jon's plan 7.21), and so did the low and high copies of a
  // speaker who has a medium one (7.22; Amy's low stays: the light-phone pick, 40 % faster than medium). A speaker with
  // only a low copy (Danny, Kathleen, Southern English female) is not a copy and stays.
  const LIST = [
    ["en_US-amy-low", 63104526, 4164], ["en_US-amy-medium", 63201294, 4882], ["en_US-lessac-medium", 63201294, 4885],
    ["en_GB-alan-medium", 63201294, 4888], ["en_GB-alba-medium", 63221984, 4888], ["en_US-bryce-medium", 63531379, 4966],
    ["en_GB-cori-medium", 63221984, 4966], ["en_US-danny-low", 63104526, 4166], ["en_US-hfc_female-medium", 63221984, 5033],
    ["en_US-hfc_male-medium", 63201294, 5033], ["en_GB-jenny_dioco-medium", 63221984, 4895], ["en_US-joe-medium", 63221984, 4794],
    ["en_US-john-medium", 63531379, 4965], ["en_US-kathleen-low", 63104526, 4169], ["en_US-kristin-medium", 63531379, 4968],
    ["en_US-kusal-medium", 63201294, 4884], ["en_US-ljspeech-medium", 63531379, 4972], ["en_US-mike-medium", 63221984, 5439],
    ["en_US-norman-medium", 63531379, 4968], ["en_GB-northern_english_male-medium", 63201294, 4847], ["en_US-reza_ibrahim-medium", 63511038, 4976],
    ["en_US-ryan-medium", 63221984, 4883], ["en_US-sam-medium", 62950044, 5040], ["en_GB-southern_english_female-low", 63104526, 4189],
  ];
  // The voices that went: their files, where a store still holds them, are offered for Delete as no longer used, and
  // an offline package that holds them leaves them out (package.js); a saved one moves to the nearest kept voice
  // (settings.js MOVES), said once.
  const GONE = [
    ["en_US-lessac-low", 63201294, 4882], ["en_US-lessac-high", 113895201, 4883], ["en_GB-alan-low", 63104526, 4170], ["en_GB-cori-high", 114219352, 4963],
    ["en_US-ljspeech-high", 114199011, 4970], ["en_US-ryan-high", 120786792, 4166], ["en_US-ryan-low", 63104526, 4165],
    ["en_US-arctic-medium", 76766385, 5148], ["en_GB-aru-medium", 76754097, 5048], ["en_US-l2arctic-medium", 76778673, 5252], ["en_US-libritts-high", 136673811, 20163],
    ["en_US-libritts_r-medium", 78580914, 20123], ["en_GB-semaine-medium", 76737711, 5076], ["en_GB-vctk-medium", 76952753, 6637],
  ];
  const parts = (id) => { const [lang, name, quality] = id.split("-"); return { lang, name, quality }; };
  const path = (id) => { const p = parts(id); return `${p.lang.split("_")[0]}/${p.lang}/${p.name}/${p.quality}/${id}.onnx`; };
  const pretty = (id) => { const p = parts(id); return p.name.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()); };
  const VOICES = LIST.map(([id, size, jsonSize]) => ({
    id, size, jsonSize,
    name: `${pretty(id)} (${parts(id).lang === "en_GB" ? "UK" : "US"}, ${parts(id).quality}, ${Math.round(size / 1e6)} MB)`,
  }));
  const byId = (id) => VOICES.find((v) => v.id === id) || VOICES[0];
  const LIBS = [{ url: ORT + "ort.wasm.min.mjs", size: 48259 }, { url: ORT + "ort-wasm-simd-threaded.mjs", size: 20856 }, { url: ORT + "ort-wasm-simd-threaded.wasm", size: 11210254 }, { url: PHON, size: 1322380 }];
  const voiceFiles = (v) => [{ url: VOICES_URL + path(v.id) + ".json", size: v.jsonSize }, { url: VOICES_URL + path(v.id), size: v.size }];
  const files = (opts) => LIBS.concat(voiceFiles(byId(opts.voice)));
  // Every file Piper can use, by owner: each voice its own, the libraries shared.
  const catalog = () => [{ owner: "Piper shared files", files: LIBS.slice() }].concat(VOICES.map((v) => ({ owner: `Piper ${v.id}`, files: voiceFiles(v) })));
  if (MODELS.retire) MODELS.retire(GONE.flatMap(([id, size, jsonSize]) => voiceFiles({ id, size, jsonSize })));

  const WORKER = `
    const ORT = ${JSON.stringify(ORT)}, PHON = ${JSON.stringify(PHON)}, VOICES_URL = ${JSON.stringify(VOICES_URL)};
    const path = ${path.toString()}, parts = ${parts.toString()};
    const PUNCT = /(\\s*[;:,.!?¡¿—…"«»“”()]+\\s*)+/g;
    self.ENGINE = {
      ort: null, phonemize: null, session: null, config: null, voice: "",
      async init(opts, api) {
        if (!this.ort) {
          const m = await importLib(ORT + "ort.wasm.min.mjs");
          this.ort = m.default || m;
          this.ort.env.wasm.numThreads = 1;
          this.ort.env.wasm.wasmPaths = { mjs: await libUrl(ORT + "ort-wasm-simd-threaded.mjs"), wasm: ORT + "ort-wasm-simd-threaded.wasm" };   // the .mjs from the store (offline too)
        }
        if (!this.phonemize) this.phonemize = (await importLib(PHON)).phonemize;
        if (this.voice !== opts.voice) {
          const url = VOICES_URL + path(opts.voice);
          const config = await (await fetch(url + ".json")).json();
          const model = await (await fetch(url)).arrayBuffer();
          if (this.session) { try { await this.session.release(); } catch (e) {} this.session = null; }
          this.session = await this.ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
          this.config = config; this.voice = opts.voice;
        }
        const c = this.config;
        return { sampleRate: c.audio.sample_rate, espeak: c.espeak.voice, scales: [c.inference.noise_scale, c.inference.length_scale, c.inference.noise_w] };
      },
      // Words to phonemes, the punctuation kept between them (espeak drops it).
      async phonemes(text) {
        const lang = this.config.espeak.voice;
        const clean = text.replace(/[‘’]/g, "'").replace(/[“”«»"]/g, "").replace(/…/g, "...").replace(/—/g, ", ");
        const bits = [];
        let last = 0;
        for (const m of clean.matchAll(PUNCT)) {
          if (m.index > last) bits.push({ punct: false, text: clean.slice(last, m.index) });
          bits.push({ punct: true, text: m[0] });
          last = m.index + m[0].length;
        }
        if (last < clean.length) bits.push({ punct: false, text: clean.slice(last) });
        const say = async (t) => { try { return (await this.phonemize(t, lang)).join(" "); } catch (e) { return (await this.phonemize(t, "en-us")).join(" "); } };
        const out = [];
        for (const b of bits) out.push(b.punct ? b.text : await say(b.text));
        return out.join("").replace(/\\s+/g, " ").trim();
      },
      async synth(text, opts, api) {
        const ort = this.ort, c = this.config, map = c.phoneme_id_map;
        const ph = await this.phonemes(text);
        const ids = [...map["^"], ...map["_"]];
        for (const ch of ph) { if (map[ch]) ids.push(...map[ch], ...map["_"]); }
        ids.push(...map["$"]);
        const pace = Number(opts.pace) > 0 ? Number(opts.pace) : 1;
        const feeds = {
          input: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
          input_lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]),
          scales: new ort.Tensor("float32", Float32Array.from([c.inference.noise_scale, c.inference.length_scale / pace, c.inference.noise_w]), [3]),
        };
        const out = await this.session.run(feeds);
        return { audio: new Float32Array(out.output.data), sampleRate: c.audio.sample_rate, phonemes: ph };
      },
      stop() {},
    };
  `;

  const E = {
    id: "piper", name: "Piper", kind: "light",
    voices: VOICES,
    can: { timing: false, reroll: false, copies: true },
    sampleRate: 22050, maxChars: MAX_CHARS,
    status: "", copies: 1, pool: null, voice: "",
    files, catalog, path, LIST, GONE, code: WORKER,

    async init(opts) {
      const v = VOICES.find((x) => x.id === opts.voice);
      if (!v) throw Object.assign(new Error(`Piper has no voice "${opts.voice}". Choose one in Settings → Voice.`), { cannot: true });
      if (opts.runOn === "gpu") log("voice", "Piper runs on the processor (its voices are small and fast there); the graphics card setting does not apply");
      const o = { voice: v.id, pace: Number(opts.pace) > 0 ? Number(opts.pace) : 1 };
      const r = await VOICEWORK.load(this, { owner: `Piper ${pretty(v.id)}`, files: files(o), code: WORKER, opts: o, copies: VOICEWORK.copies(opts.copies, { engine: "piper", runOn: "cpu" }) });
      this.sampleRate = r.sampleRate || this.sampleRate;
      this.runsOn = `the processor (${this.copies} cop${this.copies === 1 ? "y" : "ies"})`;
      if (this.voice !== v.id) {
        this.voice = v.id;
        log("voice", `Piper ${v.id}: ${r.sampleRate} Hz, espeak ${r.espeak}, the voice's own scales ${(r.scales || []).join(" / ")}`);
      }
    },
    async synth(piece, opts) {
      const v = byId(opts.voice);
      const r = await this.pool.synth(piece.speech, { voice: v.id, pace: Number(opts.pace) > 0 ? Number(opts.pace) : 1 });
      return { audio: r.audio, sampleRate: r.sampleRate, peak: r.peak };
    },
    stop() { if (this.pool) this.pool.stop(); },
    memory() { return this.pool ? this.pool.memory() : ""; },
    // For the Settings window: Piper runs on the processor only.
    describe() { return { runOn: [{ id: "cpu", label: "Processor", off: "" }], precisions: [], pace: true, steps: false }; },
  };
  ENGINE.register(E);
})();

/* ==== src/engines/piperzh.js ==== */
// engines/piperzh.js: Piper's Chinese voice (zh_CN-huayan-medium, rhasspy/piper-voices, Mandarin), made on this
// device. The player gives it the pieces in Chinese characters whatever the reading voice is, when the voice is made on
// this device (player.js routeLangs; with Jon's desktop the PC makes them, services\voice in pc-relay). It is not in the
// voice list (hidden).
// Piper reads Chinese with espeak-ng's Mandarin ("cmn"), which the phonemizer of engines/piper.js lacks (phonemizer 1.2.1
// knows English only), so the words go to phonemes with piper-phonemize built for the web with the data of every
// espeak-ng language (@diffusionstudio/piper-wasm 1.0.0: 0.8 MB of code and 18 MB of data); the phonemes go to the
// voice's own phoneme ids as engines/piper.js does it (the PC does the same, so both make the same sound), and the voice
// runs on onnxruntime-web 1.22.0 (the same files as Light), one thread per worker, on the processor. Everything comes
// from the model store (models.js), so after the first download (about 93 MB with the runtime, 82 MB when Light is
// already here) it works without internet. A piece is cut at 120 characters (about 34 Chinese characters).
(function () {
  const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";
  const PP = "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize";
  const VOICES_URL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/";
  const VOICE = { id: "zh_CN-huayan-medium", path: "zh/zh_CN/huayan/medium/zh_CN-huayan-medium.onnx", size: 63201294, jsonSize: 4822 };
  const LIBS = [{ url: ORT + "ort.wasm.min.mjs", size: 48259 }, { url: ORT + "ort-wasm-simd-threaded.mjs", size: 20856 }, { url: ORT + "ort-wasm-simd-threaded.wasm", size: 11210254 }];
  const PP_FILES = [{ url: PP + ".js", size: 120714 }, { url: PP + ".wasm", size: 635212 }, { url: PP + ".data", size: 18077249 }];
  const VOICE_FILES = [{ url: VOICES_URL + VOICE.path + ".json", size: VOICE.jsonSize }, { url: VOICES_URL + VOICE.path, size: VOICE.size }];
  const files = () => LIBS.concat(PP_FILES, VOICE_FILES);
  const catalog = () => [{ owner: "Piper shared files", files: LIBS.slice() }, { owner: "Chinese pronunciation (piper-phonemize)", files: PP_FILES.slice() }, { owner: `Piper ${VOICE.id}`, files: VOICE_FILES.slice() }];

  const WORKER = `
    const ORT = ${JSON.stringify(ORT)}, PP = ${JSON.stringify(PP)}, VOICE_URL = ${JSON.stringify(VOICES_URL + VOICE.path)};
    // a stored file as a blob: address of the right type (the library loads its .wasm and .data itself, past the fetch shim)
    const blobOf = async (url, type) => URL.createObjectURL(new Blob([await (await fetch(url)).arrayBuffer()], { type }));
    self.ENGINE = {
      ort: null, pp: null, out: [], err: [], session: null, config: null,
      async init(opts, api) {
        if (!this.ort) {
          const m = await importLib(ORT + "ort.wasm.min.mjs");
          this.ort = m.default || m;
          this.ort.env.wasm.numThreads = 1;
          this.ort.env.wasm.wasmPaths = { mjs: await libUrl(ORT + "ort-wasm-simd-threaded.mjs"), wasm: ORT + "ort-wasm-simd-threaded.wasm" };
        }
        if (!this.pp) {
          importScripts(await libUrl(PP + ".js"));               // defines createPiperPhonemize (an Emscripten module)
          const wasm = await blobOf(PP + ".wasm", "application/wasm"), data = await blobOf(PP + ".data", "application/octet-stream");
          this.pp = await createPiperPhonemize({ print: (l) => this.out.push(l), printErr: (l) => this.err.push(l), locateFile: (f) => (f.endsWith(".wasm") ? wasm : f.endsWith(".data") ? data : f) });
          URL.revokeObjectURL(data); URL.revokeObjectURL(wasm);
        }
        if (!this.session) {
          this.config = await (await fetch(VOICE_URL + ".json")).json();
          this.session = await this.ort.InferenceSession.create(await (await fetch(VOICE_URL)).arrayBuffer(), { executionProviders: ["wasm"] });
        }
        const c = this.config;
        return { sampleRate: c.audio.sample_rate, espeak: c.espeak.voice, scales: [c.inference.noise_scale, c.inference.length_scale, c.inference.noise_w] };
      },
      // Words to phonemes with espeak-ng's own language for the voice (Mandarin: "cmn").
      phonemes(text) {
        this.out.length = 0; this.err.length = 0;
        this.pp.callMain(["-l", this.config.espeak.voice, "--input", JSON.stringify([{ text }]), "--espeak_data", "/espeak-ng-data"]);
        const line = this.out.find((l) => l.trim().startsWith("{"));
        if (!line) throw new Error("the Chinese pronunciation gave nothing" + (this.err.length ? ": " + this.err.join(" ").slice(0, 200) : ""));
        return (JSON.parse(line).phonemes || []).join("");
      },
      async synth(text, opts, api) {
        const ort = this.ort, c = this.config, map = c.phoneme_id_map;
        const ph = this.phonemes(text);
        const ids = [...map["^"], ...map["_"]];
        for (const ch of ph) { if (map[ch]) ids.push(...map[ch], ...map["_"]); }
        ids.push(...map["$"]);
        const pace = Number(opts.pace) > 0 ? Number(opts.pace) : 1;
        const feeds = {
          input: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
          input_lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]),
          scales: new ort.Tensor("float32", Float32Array.from([c.inference.noise_scale, c.inference.length_scale / pace, c.inference.noise_w]), [3]),
        };
        const out = await this.session.run(feeds);
        return { audio: new Float32Array(out.output.data), sampleRate: c.audio.sample_rate, phonemes: ph };
      },
      stop() {},
    };
  `;

  const E = {
    id: "piperzh", name: "Piper Chinese (Huayan)", kind: "light", hidden: true, langs: ["zh"],
    voices: [{ id: VOICE.id, name: "Huayan · Mandarin", size: VOICE.size, jsonSize: VOICE.jsonSize }],
    can: { timing: false, reroll: false, copies: true },
    sampleRate: 22050, maxChars: 120,
    status: "", copies: 1, pool: null, voice: "",
    files, catalog, code: WORKER, VOICE,

    async init(opts) {
      const o = { voice: VOICE.id, pace: Number(opts && opts.pace) > 0 ? Number(opts.pace) : 1 };
      const r = await VOICEWORK.load(this, { owner: "Piper Chinese (Huayan)", files: files(), code: WORKER, opts: o, copies: Math.min(2, VOICEWORK.copies(opts && opts.copies, { engine: "piper", runOn: "cpu" })) });
      this.sampleRate = r.sampleRate || this.sampleRate;
      if (this.voice !== VOICE.id) { this.voice = VOICE.id; log("voice", `Piper Chinese ${VOICE.id}: ${r.sampleRate} Hz, espeak ${r.espeak}, the voice's own scales ${(r.scales || []).join(" / ")}`); }
    },
    async synth(piece, opts) {
      const r = await this.pool.synth(piece.speech, { voice: VOICE.id, pace: Number(opts && opts.pace) > 0 ? Number(opts.pace) : 1 });
      return { audio: r.audio, sampleRate: r.sampleRate, peak: r.peak };
    },
    stop() { if (this.pool) this.pool.stop(); },
    memory() { return this.pool ? this.pool.memory() : ""; },
    describe() { return { runOn: [{ id: "cpu", label: "Processor", off: "" }], precisions: [], pace: true, steps: false }; },
  };
  ENGINE.register(E);
})();

/* ==== src/zh/g2p.js ==== */
// src/zh/g2p.js: Chinese text to phonemes for Kokoro-82M-v1.1-zh. A port of misaki 0.9.4 ZHG2P(version='1.1') (hexgrad/misaki
// zh.py, zh_frontend.py, tone_sandhi.py, and cn2an 0.5.24's an2cn transform), rule for rule, checked against the Python
// original by test\zhg2p.test.mjs. Words and tags come from jieba-wasm, syllables from the pinyin data src\zh\zh-pinyin.json
// (pypinyin as misaki loads it, trimmed by tools\zh-pinyin.py), both passed in; pinyin-pro is the second choice.
// One top-level declaration and nothing outside it: a Web Worker gets it as `(${zhG2PLib})()`, Node with new Function.
//
//   const ZH = zhG2PLib();
//   const g2p = ZH.make({ tag: ZH.fromJieba(jb), pinyin: ZH.fromPinyinData(json), en });   // jb: jieba-wasm after init
//   g2p("今天是2024年12月20日。")  // "ㄐ阴1ㄊ言1/ㄕ十4/ㄦ4ㄌ应2ㄦ4/ㄙㄭ4ㄋ言2/ㄕ十2ㄦ4月4/ㄦ4ㄕ十2ㄖ十4."
//
// make({ tag, pinyin, en, search, context }) returns g2p(text): the phonemes misaki gives for text.
//   tag(text)     [{ word, tag }]: jieba posseg's words and tags (fromJieba(jb) makes it from jieba-wasm). Its tag.search,
//                 or search(word), is jieba cut_for_search, which the tone rules use to split a word in two.
//   pinyin(text)  one syllable per character ("ni3", "le5" or "le0", "lv4" or "lü4"; anything else = no reading).
//                 fromPinyinData(json) or fromPinyinPro(pinyinPro) makes it.
//   en(text)      optional: an English run to phonemes. Without it an English run is "❓", as in misaki. If it returns a
//                 promise, g2p returns a promise too.
//   context       "word": pinyin is asked once per jieba word, as misaki asks pypinyin (fromPinyinData's own choice);
//                 "run": once per Chinese run, so its own word context picks polyphones (fromPinyinPro's). Default: the
//                 pinyin function's .context, else "run".
// Where Python would stop with an IndexError (a syllable without a final, such as 呣 m2 next to a third tone), this goes on.
function zhG2PLib() {
  "use strict";
  const UNK = "\u{2753}", BU = "不", YI = "一";
  const XENG = new Set(["x", "eng"]);
  const set = (s) => new Set(s.split(" "));
  const ZH_MAP = new Map(Object.entries({ b: "ㄅ", p: "ㄆ", m: "ㄇ", f: "ㄈ", d: "ㄉ", t: "ㄊ", n: "ㄋ", l: "ㄌ", g: "ㄍ", k: "ㄎ", h: "ㄏ", j: "ㄐ", q: "ㄑ", x: "ㄒ", zh: "ㄓ", ch: "ㄔ", sh: "ㄕ", r: "ㄖ", z: "ㄗ", c: "ㄘ", s: "ㄙ", a: "ㄚ", o: "ㄛ", e: "ㄜ", ie: "ㄝ", ai: "ㄞ", ei: "ㄟ", ao: "ㄠ", ou: "ㄡ", an: "ㄢ", en: "ㄣ", ang: "ㄤ", eng: "ㄥ", er: "ㄦ", i: "ㄧ", u: "ㄨ", v: "ㄩ", ii: "ㄭ", iii: "十", ve: "月", ia: "压", ian: "言", iang: "阳", iao: "要", in: "阴", ing: "应", iong: "用", iou: "又", ong: "中", ua: "穵", uai: "外", uan: "万", uang: "王", uei: "为", uen: "文", ueng: "瓮", uo: "我", van: "元", vn: "云" }));
  for (const p of ";:,.!?/—…\"()“” 12345R") ZH_MAP.set(p, p);
  const PUNC = new Set(";:,.!?—…\"()“”");       // ZHFrontend.punc
  const SANDHI_PUNC = "、：，；。？！“”‘’':,;.?!";  // ToneSandhi.punc
  // misaki's own pypinyin phrases (as TONE3), used for a word that is one of them (its 地 = "de" is in zh-pinyin.json)
  const PHRASES = new Map(Object.entries({ 开户行: "kai1 hu4 hang2", 发卡行: "fa4 ka3 hang2", 放款行: "fang4 kuan3 hang2", 茧行: "jian3 hang2", 行号: "hang2 hao4", 各地: "ge4 di4", 借还款: "jie4 huan2 kuan3", 时间为: "shi2 jian1 wei2", 为准: "wei2 zhun3", 色差: "se4 cha1", 嗲: "dia3", 呗: "bei5", 不: "bu4", 咗: "zuo5", 嘞: "lei5", 掺和: "chan1 huo5" }).map(([k, v]) => [k, v.split(" ")]));
  const MUST_ERHUA = set("小院儿 胡同儿 范儿 老汉儿 撒欢儿 寻老礼儿 妥妥儿 媳妇儿");
  const NOT_ERHUA = set("虐儿 为儿 护儿 瞒儿 救儿 替儿 有儿 一儿 我儿 俺儿 妻儿 拐儿 聋儿 乞儿 患儿 幼儿 孤儿 婴儿 婴幼儿 连体儿 脑瘫儿 流浪儿 体弱儿 混血儿 蜜雪儿 舫儿 祖儿 美儿 应采儿 可儿 侄儿 孙儿 侄孙儿 女儿 男儿 红孩儿 花儿 虫儿 马儿 鸟儿 猪儿 猫儿 狗儿 少儿");
  const MUST_NEURAL = set("麻烦 麻利 鸳鸯 高粱 骨头 骆驼 马虎 首饰 馒头 馄饨 风筝 难为 队伍 阔气 闺女 门道 锄头 铺盖 铃铛 铁匠 钥匙 里脊 里头 部分 那么 道士 造化 迷糊 连累 这么 这个 运气 过去 软和 转悠 踏实 跳蚤 跟头 趔趄 财主 豆腐 讲究 记性 记号 认识 规矩 见识 裁缝 补丁 衣裳 衣服 衙门 街坊 行李 行当 蛤蟆 蘑菇 薄荷 葫芦 葡萄 萝卜 荸荠 苗条 苗头 苍蝇 芝麻 舒服 舒坦 舌头 自在 膏药 脾气 脑袋 脊梁 能耐 胳膊 胭脂 胡萝 胡琴 胡同 聪明 耽误 耽搁 耷拉 耳朵 老爷 老实 老婆 戏弄 将军 翻腾 罗嗦 罐头 编辑 结实 红火 累赘 糨糊 糊涂 精神 粮食 簸箕 篱笆 算计 算盘 答应 笤帚 笑语 笑话 窟窿 窝囊 窗户 稳当 稀罕 称呼 秧歌 秀气 秀才 福气 祖宗 砚台 码头 石榴 石头 石匠 知识 眼睛 眯缝 眨巴 眉毛 相声 盘算 白净 痢疾 痛快 疟疾 疙瘩 疏忽 畜生 生意 甘蔗 琵琶 琢磨 琉璃 玻璃 玫瑰 玄乎 狐狸 状元 特务 牲口 牙碜 牌楼 爽快 爱人 热闹 烧饼 烟筒 烂糊 点心 炊帚 灯笼 火候 漂亮 滑溜 溜达 温和 清楚 消息 浪头 活泼 比方 正经 欺负 模糊 槟榔 棺材 棒槌 棉花 核桃 栅栏 柴火 架势 枕头 枇杷 机灵 本事 木头 木匠 朋友 月饼 月亮 暖和 明白 时候 新鲜 故事 收拾 收成 提防 挖苦 挑剔 指甲 指头 拾掇 拳头 拨弄 招牌 招呼 抬举 护士 折腾 扫帚 打量 打算 打扮 打听 打发 扎实 扁担 戒指 懒得 意识 意思 悟性 怪物 思量 怎么 念头 念叨 别人 快活 忙活 志气 心思 得罪 张罗 弟兄 开通 应酬 庄稼 干事 帮手 帐篷 希罕 师父 师傅 巴结 巴掌 差事 工夫 岁数 屁股 尾巴 少爷 小气 小伙 将就 对头 对付 寡妇 家伙 客气 实在 官司 学问 字号 嫁妆 媳妇 媒人 婆家 娘家 委屈 姑娘 姐夫 妯娌 妥当 妖精 奴才 女婿 头发 太阳 大爷 大方 大意 大夫 多少 多么 外甥 壮实 地道 地方 在乎 困难 嘴巴 嘱咐 嘟囔 嘀咕 喜欢 喇嘛 喇叭 商量 唾沫 哑巴 哈欠 哆嗦 咳嗽 和尚 告诉 告示 含糊 吓唬 后头 名字 名堂 合同 吆喝 叫唤 口袋 厚道 厉害 千斤 包袱 包涵 匀称 勤快 动静 动弹 功夫 力气 前头 刺猬 刺激 别扭 利落 利索 利害 分析 出息 凑合 凉快 冷战 冤枉 冒失 养活 关系 先生 兄弟 便宜 使唤 佩服 作坊 体面 位置 似的 伙计 休息 什么 人家 亲戚 亲家 交情 云彩 事情 买卖 主意 丫头 丧气 两口 东西 东家 世故 不由 下水 下巴 上头 上司 丈夫 丈人 一辈 那个 菩萨 父亲 母亲 咕噜 邋遢 费用 冤家 甜头 介绍 荒唐 大人 泥鳅 幸福 熟悉 计划 扑腾 蜡烛 姥爷 照顾 喉咙 吉他 弄堂 蚂蚱 凤凰 拖沓 寒碜 糟蹋 倒腾 报复 逻辑 盘缠 喽啰 牢骚 咖喱 扫把 惦记");
  const MUST_NOT_NEURAL = set("男子 女子 分子 原子 量子 莲子 石子 瓜子 电子 人人 虎虎 幺幺 干嘛 学子 哈哈 数数 袅袅 局地 以下 娃哈哈 花花草草 留得 耕地 想想 熙熙 攘攘 卵子 死死 冉冉 恳恳 佼佼 吵吵 打打 考考 整整 莘莘 落地 算子 家家户户 青青");

  // Python string semantics: characters are code points; isspace, strip, isnumeric as Python 3.14 (Unicode 16) has them
  const SPACE = new Set("\u{9}\u{a}\u{b}\u{c}\u{d}\u{1c}\u{1d}\u{1e}\u{1f}\u{20}\u{85}\u{a0}\u{1680}\u{2000}\u{2001}\u{2002}\u{2003}\u{2004}\u{2005}\u{2006}\u{2007}\u{2008}\u{2009}\u{200a}\u{2028}\u{2029}\u{202f}\u{205f}\u{3000}");
  const NUMX = new Set(Array.from("\u{3405}\u{3483}\u{382a}\u{3b4d}\u{4e00}\u{4e03}\u{4e07}\u{4e09}\u{4e24}\u{4e5d}\u{4e8c}\u{4e94}\u{4e96}\u{4eac}\u{4ebf}\u{4ec0}\u{4edf}\u{4ee8}\u{4f0d}\u{4f70}\u{4fe9}\u{5006}\u{5104}\u{5146}\u{5169}\u{516b}\u{516d}\u{5341}\u{5343}\u{5344}\u{5345}\u{534c}\u{53c1}\u{53c2}\u{53c3}\u{53c4}\u{56db}\u{58f1}\u{58f9}\u{5e7a}\u{5efe}\u{5eff}\u{5f0c}\u{5f0d}\u{5f0e}\u{5f10}\u{62d0}\u{62fe}\u{634c}\u{67d2}\u{6d1e}\u{6f06}\u{7396}\u{767e}\u{7695}\u{79ed}\u{8086}\u{842c}\u{8cae}\u{8cb3}\u{8d30}\u{920e}\u{94a9}\u{9621}\u{9646}\u{964c}\u{9678}\u{96f6}\u{f96b}\u{f973}\u{f978}\u{f9b2}\u{f9d1}\u{f9d3}\u{f9fd}\u{20001}\u{20064}\u{200e2}\u{20121}\u{2092a}\u{20983}\u{2098c}\u{2099c}\u{20aea}\u{20afd}\u{20b19}\u{22390}\u{22998}\u{23b1b}\u{2626d}\u{2f890}"));
  const isNumeric = (c) => NUMX.has(c) || /^\p{N}$/u.test(c);
  const isSpace = (s) => s.length > 0 && Array.from(s).every((c) => SPACE.has(c));
  const strip = (s) => { let a = 0, b = s.length; while (a < b && SPACE.has(s[a])) a++; while (b > a && SPACE.has(s[b - 1])) b--; return s.slice(a, b); };
  const cps = (s) => Array.from(s);
  const len = (s) => Array.from(s).length;
  const last = (s) => (typeof s === "string" ? s.slice(-1) : "");   // s[-1], "" where Python would raise
  const retone = (f, d) => f.slice(0, -1) + d;                        // f[:-1] + d
  const put = (a, i, d) => { if (i >= 0 && i < a.length) a[i] = retone(a[i], d); };
  const allThree = (a) => a.every((x) => last(x) === "3");

  // ---- cn2an.transform(text, "an2cn"): Arabic numbers to Chinese
  const NUM = "零一二三四五六七八九";
  const UNITS = ["", "十", "百", "千", "万", "十", "百", "千", "亿", "十", "百", "千", "万", "十", "百", "千"];
  function an2cn(s, mode) {
    let h = "";
    for (const ch of s) { let c = ch.codePointAt(0); if (c === 12288) c = 32; else if (c >= 65281 && c <= 65374) c -= 65248; h += String.fromCodePoint(c); }
    if (!/^[0-9.-]+$/.test(h)) throw new Error("an2cn: " + s);
    let sign = "";
    if (h[0] === "-") { sign = "负"; h = h.slice(1); }
    if (mode === "direct") {
      let o = "";
      for (const d of h) { if (d === ".") o += "点"; else if (d >= "0" && d <= "9") o += NUM[+d]; else throw new Error("an2cn"); }
      return sign + o;
    }
    const parts = h.split(".");
    if (parts.length > 2) throw new Error("an2cn: " + s);
    let o = intCn(parts[0]);
    if (parts.length === 2) {
      let dec = parts[1];
      if (dec.length > 16) dec = dec.slice(0, 16);
      let p = parts[1].length ? "点" : "";
      for (const d of dec) { if (!(d >= "0" && d <= "9")) throw new Error("an2cn"); p += NUM[+d]; }
      o += p;
    }
    return sign + o;
  }
  function intCn(s) {
    if (!/^[0-9]+$/.test(s)) throw new Error("an2cn: " + s);
    s = s.replace(/^0+/, "") || "0";
    const n = s.length;
    if (n > UNITS.length) throw new Error("an2cn: too long");
    let o = "";
    for (let i = 0; i < n; i++) {
      const d = +s[i];
      if (d) o += NUM[d] + UNITS[n - i - 1];
      else {
        if (!((n - i - 1) % 4)) o += NUM[d] + UNITS[n - i - 1];
        if (i > 0 && o[o.length - 1] !== "零") o += NUM[d];
      }
    }
    o = o.split("零零").join("零").split("零万").join("万").split("零亿").join("亿").split("亿万").join("亿").replace(/^零+|零+$/g, "");
    o = o.replace(/([万亿])零([一二三四五六七八九壹贰叁肆伍陆柒捌玖][千仟])/g, "$1$2");
    if (o.slice(0, 2) === "一十") o = o.slice(1);
    return o || "零";
  }
  const sub = (f) => (m) => { if (!m) return ""; try { return f(m); } catch (e) { return m; } };
  function transform(t) {
    t = t.replace(/\p{Nd}+(\.\p{Nd}+)?-\p{Nd}+(\.\p{Nd}+)?(?=(斤|克|千克|公斤|吨|米|厘米|毫米|公里|升|毫升|元|角|分|个|只|条|张|块|瓶|杯|份|本|辆|台|匹|头|位|亩|小时|分钟|秒|天|半))/gu,
      sub((m) => { const [a, b] = m.split("-"); return an2cn(a, "low") + "到" + an2cn(b, "low"); }));
    t = t.replace(/(\p{Nd}{2,4}年)?(\p{Nd}{1,2}月)?(\p{Nd}{1,2}日)?/gu,
      sub((m) => m.replace(/\p{Nd}+(?=年)/gu, (x) => an2cn(x, "direct")).replace(/\p{Nd}+/gu, (x) => an2cn(x, "low"))));
    t = t.replace(/\p{Nd}+\/\p{Nd}+/gu, sub((m) => { const [a, b] = m.replace(/\p{Nd}+/gu, (x) => an2cn(x, "low")).split("/"); return b + "分之" + a; }));
    t = t.replace(/-?(\p{Nd}+\.)?\p{Nd}+%/gu, sub((m) => "百分之" + an2cn(m.slice(0, -1), "low")));
    t = t.replace(/\p{Nd}+℃/gu, sub((m) => an2cn(m.slice(0, -1), "low") + "摄氏度"));
    return t.replace(/-?(\p{Nd}+\.)?\p{Nd}+/gu, sub((m) => an2cn(m, "low")));
  }
  const PUNCT_MAP = [["、", ", "], ["，", ", "], ["。", ". "], ["．", ". "], ["！", "! "], ["：", ": "], ["；", "; "], ["？", "? "], ["«", " “"], ["»", "” "],
    ["《", " “"], ["》", "” "], ["「", " “"], ["」", "” "], ["【", " “"], ["】", "” "], ["（", " ("], ["）", ") "]];
  function normalize(text) {   // cn2an, then ZHG2P.map_punctuation
    let t = transform(text);
    for (const [a, b] of PUNCT_MAP) t = t.split(a).join(b);
    return strip(t);
  }

  // ---- pypinyin's strict INITIALS / FINALS_TONE3 of one TONE3 syllable
  const INITIALS = ["zh", "ch", "sh", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x", "r", "z", "c", "s"];
  const FINALS = set("i u ü a ia ua o uo e ie üe ai uai ei uei ao iao ou iou an ian uan üan en in uen ün ang iang uang eng ing ueng ong iong er ê");
  const initialOf = (p, loose) => { for (const i of INITIALS) if (p.startsWith(i)) return i; return loose && (p[0] === "y" || p[0] === "w") ? p[0] : ""; };
  function syllable(t3) {
    const m = /^([a-zêü]+)([1-5])$/.exec(t3);
    if (!m) return null;
    const raw = m[1].replace(/v/g, "ü"), d = m[2];
    let p = raw;                                                   // convert_zero_consonant
    if (raw[0] === "y") { const r = raw.slice(1); p = r[0] === "u" ? "ü" + r.slice(1) : r[0] === "i" ? r : "i" + r; }
    if (raw[0] === "w") { const r = raw.slice(1); p = r[0] === "u" ? r : "u" + r; }
    if (!FINALS.has(p)) p = raw;
    p = p.replace(/^([jqx])u/, "$1ü").replace(/^([a-z]+)iu$/, "$1iou").replace(/([a-z]+)ui$/, "$1uei").replace(/([a-z]+)un$/, "$1uen");
    let f = p.slice(initialOf(p, false).length);
    if (!FINALS.has(f)) { f = p.slice(initialOf(p, true).length); if (!FINALS.has(f)) f = ""; }
    let ini = initialOf(raw, false);                                // the tone mark sits on ḿ ń ň ǹ: no initial then
    if ((raw === "m" && d === "2") || ((raw === "n" || raw === "ng") && "234".includes(d))) ini = "";
    return [ini, f ? f.replace(/ü/g, "v") + d : ""];
  }
  function norm(s) {           // one provider syllable to TONE3 with 5 for neutral, or null
    if (typeof s !== "string" || !s) return null;
    s = s.toLowerCase().replace(/u:/g, "v").replace(/ü/g, "v");
    if (/^[a-zê]+$/.test(s)) s += "5";
    s = s.replace(/0$/, "5");
    return /^[a-zê]+[1-5]$/.test(s) ? s : null;
  }
  const RE_HANS = /^[\u{3007}\u{e815}-\u{e864}\u{fa18}\u{3400}-\u{4dbf}\u{4e00}-\u{9fff}\u{f900}-\u{faff}\u{20000}-\u{2a6df}\u{2a703}-\u{2b73f}\u{2b740}-\u{2b81d}\u{2b825}-\u{2bfd7}\u{2c025}\u{2c029}-\u{2ce9f}\u{2d016}\u{2d11b}-\u{2ebd9}\u{2ebf4}-\u{2ee5d}\u{2f80a}-\u{2fa1f}\u{30000}-\u{3134a}\u{31350}-\u{32389}]$/u;

  function make(opts) {
    opts = opts || {};
    const tag = opts.tag, pinyin = opts.pinyin, en = opts.en || null;
    if (typeof tag !== "function" || typeof pinyin !== "function") throw new Error("zh g2p: make() needs tag and pinyin");
    const byWord = (opts.context || pinyin.context) === "word";
    const search = opts.search || tag.search || ((w) => tag(w).map((t) => (Array.isArray(t) ? t[0] : t.word)));
    const sylCache = new Map(), cutCache = new Map();
    const cached = (map, k, f) => { let v = map.get(k); if (v === undefined) { if (map.size > 20000) map.clear(); v = f(k); map.set(k, v); } return v; };
    const sylls = (text) => { const a = pinyin(text) || [], n = len(text), r = []; for (let i = 0; i < n; i++) r.push(norm(a[i])); return r; };
    const cat = (a, b) => (a && b ? a.concat(b) : null);

    // lazy_pinyin(word, style=INITIALS / FINALS_TONE3, neutral_tone_with_five=True): non-Han runs stay whole
    function pyItems(s) {
      const cs = cps(s.w);
      const syl = PHRASES.get(s.w) || s.py || cached(sylCache, s.w, sylls);
      const ini = [], fin = [];
      let run = "";
      for (let i = 0; i < cs.length; i++) {
        if (!RE_HANS.test(cs[i])) { run += cs[i]; continue; }
        if (run) { ini.push(run); fin.push(run); run = ""; }
        const sp = (syl[i] && syllable(syl[i])) || ["", ""];
        ini.push(sp[0]); fin.push(sp[1]);
      }
      if (run) { ini.push(run); fin.push(run); }
      for (let i = 0; i < cs.length && i < fin.length; i++) if (cs[i] === "嗯") fin[i] = "n2";
      return [ini, fin];
    }
    function splitWord(word) {   // ToneSandhi._split_word
      const list = cached(cutCache, word, (w) => Array.from(search(w) || [])).slice().sort((a, b) => len(a) - len(b));
      const first = list[0] || word, n = len(first), cs = cps(word);
      if (word.indexOf(first) === 0) return [first, cs.slice(n).join("")];
      return [n ? cs.slice(0, cs.length - n).join("") : "", first];
    }

    // ---- ToneSandhi.pre_merge_for_modify
    function mergeBu(seg) {
      const out = [];
      for (let i = 0; i < seg.length; i++) {
        let { w, t, py } = seg[i];
        if (!XENG.has(t) && i > 0 && seg[i - 1].w === BU) { w = BU + w; py = cat(seg[i - 1].py, py); }
        const next = i + 1 < seg.length ? seg[i + 1].t : null;
        if (w !== BU || next === null || XENG.has(next)) out.push({ w, t, py });
      }
      return out;
    }
    function mergeYi(seg) {
      let out = [];
      for (let i = 0; i < seg.length; i++) {
        const s = seg[i];
        if (i - 1 >= 0 && s.w === YI && i + 1 < seg.length && seg[i - 1].w === seg[i + 1].w && seg[i - 1].t === "v" && !XENG.has(seg[i + 1].t)) {
          const L = out[out.length - 1];
          out[out.length - 1] = { w: L.w + YI + seg[i + 1].w, t: L.t, py: cat(cat(L.py, s.py), seg[i + 1].py) };
          i++;
        } else out.push(s);
      }
      seg = out; out = [];
      for (const s of seg) {
        const L = out[out.length - 1];
        if (L && L.w === YI && !XENG.has(s.t)) out[out.length - 1] = { w: L.w + s.w, t: L.t, py: cat(L.py, s.py) };
        else out.push(s);
      }
      return out;
    }
    function mergeRedup(seg) {
      const out = [];
      for (const s of seg) {
        const L = out[out.length - 1];
        if (L && s.w === L.w && !XENG.has(s.t)) { L.w += s.w; L.py = cat(L.py, s.py); } else out.push({ ...s });
      }
      return out;
    }
    function mergeThree(seg, second) {
      const fins = seg.map((s) => (XENG.has(s.t) ? ["0"] : pyItems(s)[1]));
      const out = [], merged = [];
      for (let i = 0; i < seg.length; i++) {
        const s = seg[i];
        const three = i - 1 >= 0 && (second ? last(fins[i - 1][fins[i - 1].length - 1]) === "3" && last(fins[i][0]) === "3" : allThree(fins[i - 1]) && allThree(fins[i]));
        if (!XENG.has(s.t) && three && !merged[i - 1]) {
          const p = cps(seg[i - 1].w);
          if (!(p.length === 2 && p[0] === p[1]) && p.length + len(s.w) <= 3) {
            const L = out[out.length - 1]; L.w += s.w; L.py = cat(L.py, s.py); merged[i] = true;
          } else out.push({ ...s });
        } else out.push({ ...s });
      }
      return out;
    }
    function mergeEr(seg) {
      const out = [];
      for (let i = 0; i < seg.length; i++) {
        const s = seg[i], L = out[out.length - 1];
        if (i - 1 >= 0 && s.w === "儿" && !XENG.has(L.t)) { L.w += s.w; L.py = cat(L.py, s.py); } else out.push({ ...s });
      }
      return out;
    }

    // ---- ToneSandhi.modified_tone
    function buSandhi(cs, f) {
      if (cs.length === 3 && cs[1] === BU) put(f, 1, "5");
      else for (let i = 0; i < cs.length; i++) if (cs[i] === BU && i + 1 < cs.length && last(f[i + 1]) === "4") put(f, i, "2");
      return f;
    }
    function yiSandhi(cs, f) {
      if (cs.includes(YI) && cs.every((c) => c === YI || isNumeric(c))) return f;
      if (cs.length === 3 && cs[1] === YI && cs[0] === cs[2]) put(f, 1, "5");
      else if (cs[0] === "第" && cs[1] === YI) put(f, 1, "1");
      else for (let i = 0; i < cs.length; i++) {
        if (cs[i] !== YI || i + 1 >= cs.length) continue;
        const n = last(f[i + 1]);
        if (n === "4" || n === "5") put(f, i, "2");
        else if (!SANDHI_PUNC.includes(cs[i + 1])) put(f, i, "4");
      }
      return f;
    }
    function neuralSandhi(word, cs, pos, f) {
      if (MUST_NOT_NEURAL.has(word)) return f;
      const p0 = pos[0];
      for (let j = 1; j < cs.length; j++) if (cs[j] === cs[j - 1] && (p0 === "n" || p0 === "v" || p0 === "a")) put(f, j, "5");
      const ge = cs.indexOf("个"), z = cs[cs.length - 1], end = f.length - 1, two = cs.slice(-2).join("");
      if ("吧呢啊呐噻嘛吖嗨呐哦哒滴哩哟喽啰耶喔诶".includes(z)) put(f, end, "5");
      else if ("的地得".includes(z)) put(f, end, "5");
      else if (cs.length === 1 && "了着过".includes(z) && (pos === "ul" || pos === "uz" || pos === "ug")) put(f, end, "5");
      else if (cs.length > 1 && "们子".includes(z) && (pos === "r" || pos === "n")) put(f, end, "5");
      else if (cs.length > 1 && "上下".includes(z) && (pos === "s" || pos === "l" || pos === "f")) put(f, end, "5");
      else if (cs.length > 1 && "来去".includes(z) && "上下进出回过起开".includes(cs[cs.length - 2])) put(f, end, "5");
      else if ((ge >= 1 && (isNumeric(cs[ge - 1]) || "几有两半多各整每做是".includes(cs[ge - 1]))) || word === "个") put(f, ge, "5");
      else if (MUST_NEURAL.has(word) || MUST_NEURAL.has(two)) put(f, end, "5");
      const wl = splitWord(word), n0 = len(wl[0]);
      const fl = [f.slice(0, n0), f.slice(n0)];
      wl.forEach((w, i) => { if (MUST_NEURAL.has(w) || MUST_NEURAL.has(cps(w).slice(-2).join(""))) put(fl[i], fl[i].length - 1, "5"); });
      return fl[0].concat(fl[1]);
    }
    function threeSandhi(word, cs, f) {
      if (cs.length === 2 && allThree(f)) put(f, 0, "2");
      else if (cs.length === 3) {
        const n0 = len(splitWord(word)[0]);
        if (allThree(f)) {
          if (n0 === 2) { put(f, 0, "2"); put(f, 1, "2"); } else if (n0 === 1) put(f, 1, "2");
        } else {
          const fl = [f.slice(0, n0), f.slice(n0)];
          for (let i = 0; i < 2; i++) {
            const s = fl[i], a = fl[0];
            if (allThree(s) && s.length === 2) put(s, 0, "2");
            else if (i === 1 && !allThree(s) && last(s[0]) === "3" && last(a[a.length - 1]) === "3") put(a, a.length - 1, "2");
            f = fl[0].concat(fl[1]);
          }
        }
      } else if (cs.length === 4) {
        const fl = [f.slice(0, 2), f.slice(2)];
        f = [];
        for (const s of fl) { if (allThree(s)) put(s, 0, "2"); f = f.concat(s); }
      }
      return f;
    }
    function mergeErhua(ini, fin, word, cs, pos) {   // ZHFrontend._merge_erhua
      const k = fin.length - 1;
      if (k >= 0 && cs[k] === "儿" && fin[k] === "er1") fin[k] = "er2";
      if (!MUST_ERHUA.has(word) && (NOT_ERHUA.has(word) || pos === "a" || pos === "j" || pos === "nr")) return [ini, fin];
      if (fin.length !== cs.length) return [ini, fin];
      const ni = [], nf = [];
      for (let i = 0; i < fin.length; i++) {
        if (i === k && cs[i] === "儿" && (fin[i] === "er2" || fin[i] === "er5") && !NOT_ERHUA.has(cs.slice(-2).join("")) && nf.length) {
          const p = nf[nf.length - 1];
          nf[nf.length - 1] = p.slice(0, -1) + "R" + p.slice(-1);
        } else { ni.push(ini[i]); nf.push(fin[i]); }
      }
      return [ni, nf];
    }

    // ---- ZHFrontend.__call__ on one non-English run
    function frontend(text) {
      let seg = Array.from(tag(text) || []).map((t) => (Array.isArray(t) ? { w: String(t[0]), t: String(t[1]), py: null } : { w: String(t.word), t: String(t.tag), py: null }));
      if (!byWord && seg.map((s) => s.w).join("") === text) {
        const syl = sylls(text);
        let k = 0;
        for (const s of seg) { const n = len(s.w); s.py = syl.slice(k, k + n); k += n; }
      }
      seg = mergeEr(mergeThree(mergeThree(mergeRedup(mergeYi(mergeBu(seg))), false), true));
      const toks = [];
      for (const s of seg) {
        const word = s.w, cs = cps(word);
        let pos = s.t;
        if (pos === "x" && cs.every((c) => c >= "\u{4e00}" && c <= "\u{9fff}")) pos = "X";
        else if (pos !== "x" && PUNC.has(word)) pos = "x";
        const tk = { tag: pos, ph: null, ws: "" }, prev = toks[toks.length - 1];
        if (XENG.has(pos)) {
          if (!isSpace(word)) { if (pos === "x" && PUNC.has(word)) tk.ph = word; toks.push(tk); }
          else if (prev) prev.ws += word;
          continue;
        }
        if (prev && !XENG.has(prev.tag) && !prev.ws) prev.ws = "/";
        let [i0, f0] = pyItems(s);
        let ini = [], fin = [];
        for (let k = 0; k < Math.min(i0.length, f0.length); k++) {
          const c = i0[k];
          let v = f0[k];
          if (/^i\p{Nd}/u.test(v)) {
            if (c === "z" || c === "c" || c === "s") v = v.replace(/i/g, "ii");
            else if (c === "zh" || c === "ch" || c === "sh" || c === "r") v = v.replace(/i/g, "iii");
          }
          ini.push(c); fin.push(v);
        }
        fin = threeSandhi(word, cs, neuralSandhi(word, cs, pos, yiSandhi(cs, buSandhi(cs, fin))));
        [ini, fin] = mergeErhua(ini, fin, word, cs, pos);
        const ph = [];
        for (let k = 0; k < Math.min(ini.length, fin.length); k++) {
          const c = ini[k], v = fin[k];
          if (c) ph.push(c);
          if (v && (!PUNC.has(v) || v !== c)) ph.push(v);
        }
        const parts = ph.join("_").split("_eR").join("_er").split("R").join("_R").replace(/(?=\p{Nd})/gu, "_").split("_");
        tk.ph = parts.map((p) => (ZH_MAP.has(p) ? ZH_MAP.get(p) : UNK)).join("");
        toks.push(tk);
      }
      return toks.map((t) => (t.ph === null ? UNK : t.ph) + t.ws).join("");
    }

    // ---- ZHG2P.__call__
    return function g2p(text) {
      text = String(text == null ? "" : text);
      if (!strip(text)) return "";
      text = normalize(text);
      const segs = [];
      for (const m of text.matchAll(/([A-Za-z '-]*[A-Za-z][A-Za-z '-]*)|([^A-Za-z]+)/gu)) {
        const e = strip(m[1] || ""), z = strip(m[2] || "");
        segs.push(z ? frontend(z) : en ? en(e) : UNK);
      }
      return segs.some((s) => s && typeof s.then === "function") ? Promise.all(segs).then((a) => a.join(" ")) : segs.join(" ");
    };
  }

  // jieba-wasm (pkg/web after init, or pkg/nodejs): tag(text), with tag.search (cut_for_search, for the tone rules).
  // jieba-rs has the same dictionary as Python's jieba, but where Python's posseg runs its own part-of-speech HMM on
  // characters that make no dictionary word, jieba-rs runs the plain one, which glues them (开个, 他考, 喝点) and tags 'x'.
  // So: such a word of 2-3 characters that starts or ends with a function character is cut into its characters (with their
  // dictionary tags); any other is tagged 'nr', as posseg mostly tags them (names); and 不不不 stays one word (misaki would
  // repeat a 不). Measured on 768 sentences: 93.1% identical to misaki, against 87.1% with jieba-rs as it is.
  function fromJieba(jieba) {
    const HAN = /^[\u{4e00}-\u{9fff}]+$/u, START = "我你他她它咱这那很太都也就还又再才不没别真最更挺只儿";
    const END = "个点过了着的地得们下上里来去起把被给在和是有会要能就也都只些位条张本件次回遍";
    const single = new Map();
    const dictTag = (c) => { let t = single.get(c); if (t === undefined) { const r = jieba.tag(c, false); t = r.length === 1 ? String(r[0].tag) : "x"; single.set(c, t); } return t; };
    const tag = (text) => {
      const words = [];
      for (const t of jieba.tag(text, true)) {
        const word = String(t.word), cs = Array.from(word);
        if (t.tag !== "x" || cs.length < 2 || !HAN.test(word)) words.push({ word, tag: String(t.tag) });
        else if (cs.length <= 3 && (START.includes(cs[0]) || END.includes(cs[cs.length - 1]))) for (const c of cs) words.push({ word: c, tag: dictTag(c) });
        else words.push({ word, tag: "nr" });
      }
      const out = [];
      for (const w of words) {
        const L = out[out.length - 1];
        if (w.word === BU && L && /^不+$/.test(L.word)) { L.word += BU; L.tag = "d"; } else out.push(w);
      }
      return out;
    };
    tag.search = (word) => jieba.cut_for_search(word, true);
    return tag;
  }
  // pypinyin as misaki sets it up (with pypinyin-dict's large_pinyin phrases), from src\zh\zh-pinyin.json (made by
  // tools\zh-pinyin.py): each Han character's first reading; the phrases whose reading differs from those; and, with no
  // reading of their own, the phrases that pypinyin's phrase cut needs to cut where it does. Asked once per jieba word,
  // as misaki asks pypinyin. The same as pypinyin for every jieba dictionary word X and for 不X, 一X and X儿 (the words
  // misaki joins), XX for X of one or two characters, and A一A.
  function fromPinyinData(data) {
    const syl = data.syl.split(" "), A = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_", D = new Int16Array(128).fill(-1);
    for (let i = 0; i < 64; i++) D[A.charCodeAt(i)] = i;
    const at = (s, i) => syl[D[s.charCodeAt(i)] * 64 + D[s.charCodeAt(i + 1)]];
    const chars = new Map(), phrases = new Map(), prefix = new Set();
    for (const [start, s] of data.chars) for (let i = 0; i < s.length; i += 2) if (s[i] !== "~") chars.set(String.fromCodePoint(start + i / 2), at(s, i));
    for (const line of data.phrases.split("\n")) {
      const t = line.indexOf("\t"), w = line.slice(0, t), r = line.slice(t + 1), rd = [];
      for (let i = 0; i < r.length; i += 2) rd.push(at(r, i));
      phrases.set(w, rd);
      let p = "";
      for (const c of w) prefix.add(p += c);
    }
    // pypinyin's own phrase cut (mmseg Seg.cut, no_non_phrases=True) over each run of Han characters: from each place, the
    // longest phrase met while the text is still a phrase prefix, else one character with its own reading
    const pinyin = (word) => {
      const cs = Array.from(String(word)), out = new Array(cs.length).fill(null);
      for (let k = 0; k < cs.length;) {
        if (!RE_HANS.test(cs[k])) { k++; continue; }
        let w = "", n = 0;
        for (let i = k; i < cs.length && RE_HANS.test(cs[i]) && prefix.has(w += cs[i]); i++) if (phrases.has(w)) n = i + 1 - k;
        if (n) { const rd = phrases.get(cs.slice(k, k + n).join("")); for (let m = 0; m < n; m++) out[k + m] = rd.length ? rd[m] : chars.get(cs[k + m]) || null; k += n; }
        else { out[k] = chars.get(cs[k]) || null; k++; }
      }
      return out;
    };
    pinyin.context = "word";
    return pinyin;
  }
  // pinyin-pro (the second choice): one TONE3 syllable per character, its own 一/不 changes off (misaki makes those).
  // Asked once per Chinese run, so that its word context picks polyphones (per word it does much worse).
  function fromPinyinPro(pp) {
    const P = pp && pp.pinyin ? pp.pinyin : pp;
    const pinyin = (text) => {
      const out = [];
      for (const x of P(text, { type: "all", toneType: "num", toneSandhi: false, v: true })) {
        const n = Math.max(1, len(x.origin || ""));
        out.push(x.isZh ? x.pinyin : null);
        for (let i = 1; i < n; i++) out.push(null);
      }
      return out;
    };
    pinyin.context = "run";
    return pinyin;
  }
  // Cut a long text into pieces of at most max characters: after sentence marks, else after commas, else hard.
  function split(text, max) {
    max = max || 80;
    const pieces = [];
    for (const sent of String(text).match(/[^。！？!?；;\n]+[。！？!?；;\n]*[”’」』）》】"')\]]*|[。！？!?；;\n]+/gu) || []) {
      if (len(sent) <= max) { pieces.push(sent); continue; }
      for (const part of sent.match(/[^，,、：:]+[，,、：:]*|[，,、：:]+/gu)) {
        const cs = cps(part);
        for (let i = 0; i < cs.length; i += max) pieces.push(cs.slice(i, i + max).join(""));
      }
    }
    const out = [];
    let cur = "";
    for (const p of pieces) {
      if (cur && len(cur) + len(p) > max) { out.push(cur); cur = ""; }
      cur += p;
    }
    if (cur) out.push(cur);
    return out.map((s) => s.trim()).filter((s) => s);
  }
  return { make, fromJieba, fromPinyinPro, fromPinyinData, split, normalize, syllable, misaki: "0.9.4" };
}

/* ==== src/engines/kokorozh.js ==== */
// engines/kokorozh.js: Kokoro's Chinese voices (Kokoro-82M-v1.1-zh by hexgrad, 100 Mandarin speakers; the ONNX copy by
// onnx-community), made on this device. Since 2026-12-20 the Chinese parts of a reading go to it by default (Jon: "Switch
// to male Chinese voice. use Kokoro v1.1-zh. Have a female option available to select in voice settings."): a man's
// voice unless the person picks another (player.js langChoice, the Other languages row of the settings). It is not in
// the voice list (hidden). The PC makes the same voices with the same worker code (pc-relay services\voice\voice.mjs
// runs this file's WORKER on onnxruntime-node).
//
// How a piece becomes sound (the worker): the Chinese text goes to the phonemes the model was trained on, misaki's
// ZHG2P version 1.1 ported to JavaScript (zh/g2p.js: jieba's words and their tags (jieba-wasm), pinyin from pypinyin's own
// readings with the phrases misaki loads (zh/zh-pinyin.json, made by tools\zh-pinyin.py; served from Cool tools, one
// address for every app), the tone changes, erhua, bopomofo); English words inside it (AI, OK) go through espeak-ng (the
// phonemizer Light uses). The
// piece is cut at its sentence marks (the model has little training past about 100 phonemes) and each sentence gets
// hexgrad's pace for its length (make_zh.py: 1.1 up to 83 phonemes, slower for longer ones, 0.88 from 183), times the
// reading speed. The model: onnxruntime-web 1.22.0, one thread per worker, on the processor, the full file (339 MB; the
// 8-bit ones fail in the browser, see MODEL); the PC runs the same file natively. Everything comes from the model store
// (models.js), so after the first download (about 360 MB with the runtime) it works without internet; another voice is
// 0.5 MB more.
(function () {
  const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";
  const REPO = "https://huggingface.co/onnx-community/Kokoro-82M-v1.1-zh-ONNX/resolve/main/";
  const JIEBA = "https://cdn.jsdelivr.net/npm/jieba-wasm@2.4.0/pkg/web/";
  // The pinyin data (zh/zh-pinyin.json): one address for every Cool tools program, so a phone keeps one copy; a page
  // somewhere else (a test) sets E.ZHDATA.url before the first Play. The PC reads it from the kit's source.
  // Its name carries the data's own version (build.py checks the two agree), so a rebuilt file is a new address.
  const ZHDATA = { url: "https://jonnystokes.github.io/cooltools/voice-kit/zh-pinyin-257ac36542bf.json", size: 1352716 };
  const PHON = "https://cdn.jsdelivr.net/npm/phonemizer@1.2.1/dist/phonemizer.js";
  // The full model, here and on the PC: in the browser's ONNX Runtime (1.22.0 wasm) the 8-bit files fail (2026-12-21,
  // research in the README: model_quantized / model_uint8 give only NaN, model_int8 needs ConvInteger, which wasm lacks);
  // fp16 needs a graphics card. The full one: 0.5x real time a worker on Jon's PC in Chrome, 1.6x natively (4 threads).
  const MODEL = { file: "onnx/model.onnx", size: 339369442 };
  const VOICE_SIZE = 522240;
  // The voices offered in Settings, deep to high: the two hexgrad made his samples with (zm_010, zf_001: the defaults)
  // and three more of each, picked on 2026-12-20 from all 100 by their measured speaking pitch (the median of the voiced
  // 10 ms frames over three sentences), with a normal pace and clear voicing (README "Other languages"). zm_011 is the
  // nearest to Jon's Pocket TTS voice (107 Hz). Any zm_/zf_ id works in the setting.
  const VOICES = [
    { id: "zm_014", name: "Man, deep", gender: "man", hz: 99 },
    { id: "zm_011", name: "Man, low", gender: "man", hz: 111 },
    { id: "zm_010", name: "Man, middle", gender: "man", hz: 123 },
    { id: "zm_095", name: "Man, higher", gender: "man", hz: 157 },
    { id: "zf_006", name: "Woman, low", gender: "woman", hz: 195 },
    { id: "zf_003", name: "Woman, middle", gender: "woman", hz: 222 },
    { id: "zf_001", name: "Woman, higher", gender: "woman", hz: 250 },
    { id: "zf_072", name: "Woman, high", gender: "woman", hz: 276 },
  ];
  const DEFAULT = Object.freeze({ man: "zm_010", woman: "zf_001" });
  const ID = /^z[fm]_\d{3}$/;
  const LIBS = [{ url: ORT + "ort.wasm.min.mjs", size: 48259 }, { url: ORT + "ort-wasm-simd-threaded.mjs", size: 20856 }, { url: ORT + "ort-wasm-simd-threaded.wasm", size: 11210254 }, { url: PHON, size: 1322380 }];
  const WORDS = () => [{ url: JIEBA + "jieba_rs_wasm.js", size: 13893 }, { url: JIEBA + "jieba_rs_wasm_bg.wasm", size: 4015140 }, { url: ZHDATA.url, size: ZHDATA.size }];
  const MODEL_FILES = [{ url: REPO + "tokenizer.json", size: 4944 }, { url: REPO + MODEL.file, size: MODEL.size }];
  const voiceFile = (id) => ({ url: REPO + "voices/" + id + ".bin", size: VOICE_SIZE });
  const files = (o) => LIBS.concat(WORDS(), MODEL_FILES, [voiceFile((o && o.voice) || DEFAULT.man)]);
  const catalog = () => [{ owner: "Piper shared files", files: LIBS.slice() }, { owner: "Chinese words and pinyin (jieba, pypinyin's readings)", files: WORDS() }, { owner: "Kokoro Chinese", files: MODEL_FILES.concat(VOICES.map((v) => voiceFile(v.id))) }];   // (the voices offered; another zm_/zf_ one shows as other files)

  // The worker code (also run by the PC's voice service, which gives it its own fetch, importLib and libUrl).
  const WORKER = `
    const ORT = ${JSON.stringify(ORT)}, REPO = ${JSON.stringify(REPO)}, JIEBA = ${JSON.stringify(JIEBA)}, PHON = ${JSON.stringify(PHON)};
    const ZH = (${typeof zhG2PLib === "function" ? String(zhG2PLib) : "function () { return null; }"})();
    // hexgrad's pace for a sentence of n phonemes (Kokoro-82M-v1.1-zh samples/make_zh.py: it rushes past about 100)
    const paceFor = (n) => 1.1 * (n <= 83 ? 1 : n < 183 ? 1 - (n - 83) / 500 : 0.8);
    // A piece to its sentences (after each 。！？；… and the closing quotes that follow), each to chunks the model takes.
    const sentences = (t) => (String(t).match(/[^。！？；!?;…]+[。！？；!?;…]*[」』”’"）)]*|[。！？；!?;…]+/g) || []).map((s) => s.trim()).filter(Boolean);
    function fit(ps) {   // phonemes over 300: cut at the punctuation the rules keep (, : ;) near the middle; never over 510
      if (ps.length <= 300) return [ps];
      const mid = ps.length / 2;
      let at = -1;
      for (let i = 0; i < ps.length; i++) if (",:;".includes(ps[i]) && (at < 0 || Math.abs(i - mid) < Math.abs(at - mid))) at = i;
      if (at <= 0 || at >= ps.length - 1) return [ps.slice(0, 510)].concat(ps.length > 510 ? fit(ps.slice(510)) : []);
      return fit(ps.slice(0, at + 1).trim()).concat(fit(ps.slice(at + 1).trim()));
    }
    self.ENGINE = {
      ort: null, session: null, vocab: null, g2p: null, phon: null, voices: new Map(), file: "", en: new Map(),
      async init(opts, api) {
        if (!ZH) throw new Error("the Chinese pronunciation rules are not in this build");
        if (!this.ort) {
          const m = await importLib(ORT + "ort.wasm.min.mjs");
          this.ort = m.default || m;
          this.ort.env.wasm.numThreads = 1;
          this.ort.env.wasm.wasmPaths = { mjs: await libUrl(ORT + "ort-wasm-simd-threaded.mjs"), wasm: ORT + "ort-wasm-simd-threaded.wasm" };
        }
        if (!this.g2p) {
          const jb = await importLib(JIEBA + "jieba_rs_wasm.js");
          await jb.default({ module_or_path: await (await fetch(JIEBA + "jieba_rs_wasm_bg.wasm")).arrayBuffer() });
          const data = await (await fetch(opts.zhData)).json();
          this.g2p = ZH.make({ tag: ZH.fromJieba(jb), pinyin: ZH.fromPinyinData(data), en: (t) => (this.en.has(String(t).trim()) ? this.en.get(String(t).trim()) : null) });
        }
        const file = (opts && opts.file) || "onnx/model.onnx";
        if (!this.session || this.file !== file) {
          this.vocab = (await (await fetch(REPO + "tokenizer.json")).json()).model.vocab;
          this.session = await this.ort.InferenceSession.create(await (await fetch(REPO + file)).arrayBuffer(), { executionProviders: ["wasm"] });
          this.file = file;
        }
        await this.voiceOf((opts && opts.voice) || "zm_010");
        return { sampleRate: 24000, file, inputs: this.session.inputNames, outputs: this.session.outputNames };
      },
      async voiceOf(id) {
        if (!/^z[fm]_[0-9]{3}$/.test(String(id))) throw new Error("not a Chinese voice: " + id);
        if (!this.voices.has(id)) this.voices.set(id, new Float32Array(await (await fetch(REPO + "voices/" + id + ".bin")).arrayBuffer()));
        return this.voices.get(id);
      },
      // English words inside the Chinese: espeak-ng's American English, made as kokoro-js makes it for Kokoro.
      async english(text) {
        const runs = [...new Set((String(text).match(/[A-Za-z '-]*[A-Za-z][A-Za-z '-]*/g) || []).map((s) => s.trim()).filter(Boolean))].filter((s) => !this.en.has(s));
        if (!runs.length) return;
        if (!this.phon) this.phon = (await importLib(PHON)).phonemize;
        for (const s of runs) {
          const ps = (await this.phon(s, "en-us")).join(" ");
          this.en.set(s, ps.replace(/ʲ/g, "j").replace(/r/g, "ɹ").replace(/x/g, "k").replace(/ɬ/g, "l").trim());
        }
      },
      async phonemes(text) { await this.english(text); return this.g2p(text); },
      async synth(text, opts, api) {
        const ort = this.ort, pack = await this.voiceOf((opts && opts.voice) || "zm_010");
        const pace = Number(opts && opts.pace) > 0 ? Number(opts.pace) : 1;
        const parts = [], said = [];
        let n = 0;
        for (const s of sentences(text)) {
          const ps = String(await this.phonemes(s)).trim();
          if (!ps) continue;
          for (const chunk of fit(ps)) {
            const ids = [0];
            for (const ch of chunk) { const id = this.vocab[ch]; if (id !== undefined && ch !== "$") ids.push(id); }
            ids.push(0);
            if (ids.length < 3) continue;
            const row = Math.min(Math.max(chunk.length - 1, 0), 509);
            const feeds = {
              input_ids: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
              style: new ort.Tensor("float32", pack.slice(row * 256, row * 256 + 256), [1, 256]),
              speed: new ort.Tensor("float32", Float32Array.from([paceFor(chunk.length) * pace]), [1]),
            };
            const out = await this.session.run(feeds);
            const wav = out[this.session.outputNames[0]].data;
            parts.push(wav); n += wav.length; said.push(chunk);
          }
        }
        const audio = new Float32Array(n);
        let o = 0;
        for (const p of parts) { audio.set(p, o); o += p.length; }
        return { audio, sampleRate: 24000, phonemes: said.join(" ") };
      },
      stop() {},
    };
  `;

  const valid = (v) => (ID.test(String(v || "")) ? String(v) : "");
  const phone = () => { try { return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent); } catch (e) { return false; } };
  const E = {
    id: "kokorozh", name: "Kokoro Chinese", kind: "natural", hidden: true, langs: ["zh"],
    voices: VOICES.map((v) => ({ id: v.id, name: v.name, gender: v.gender, size: VOICE_SIZE })),
    can: { timing: false, reroll: false, copies: true },
    sampleRate: 24000, maxChars: 120,
    status: "", copies: 1, pool: null, voice: "",
    files, catalog, code: WORKER, VOICES, DEFAULT, MODEL, REPO, ZHDATA, valid,
    nameOf(id) { const v = VOICES.find((x) => x.id === id); return v ? v.name.charAt(0).toLowerCase() + v.name.slice(1) : id; },   // "man, middle" (status lines)

    async init(opts) {
      const o = { voice: valid(opts && opts.voice) || DEFAULT.man, file: MODEL.file, zhData: ZHDATA.url };
      const r = await VOICEWORK.load(this, { owner: "Kokoro Chinese", files: files(o), code: WORKER, opts: o, copies: Math.min(phone() ? 1 : 2, VOICEWORK.copies(opts && opts.copies, { engine: "kokoro", runOn: "cpu", precision: "fp32" })) });   // each copy holds about 800 MB (the Book reader measured 829 and 774): one on a phone
      if (this.voice !== o.voice) { this.voice = o.voice; log("voice", `Kokoro Chinese ${o.voice} (${MODEL.file}): ${r.sampleRate || 24000} Hz, ${this.copies} cop${this.copies === 1 ? "y" : "ies"}`); }
    },
    async synth(piece, opts) {
      const r = await this.pool.synth(piece.speech, { voice: valid(opts && opts.voice) || this.voice || DEFAULT.man, pace: Number(opts && opts.pace) > 0 ? Number(opts.pace) : 1 });
      return { audio: r.audio, sampleRate: r.sampleRate || 24000, peak: r.peak };
    },
    stop() { if (this.pool) this.pool.stop(); },
    memory() { return this.pool ? this.pool.memory() : ""; },
    describe() { return { runOn: [{ id: "cpu", label: "Processor", off: "" }], precisions: [], pace: true, steps: false }; },
  };
  ENGINE.register(E);
})();

/* ==== src/engines/supertonic.js ==== */
// engines/supertonic.js: Supertonic 2 (Supertone), the fallback voice ("sounds drunk sometimes"),
// through Transformers.js 4.3.1 with ONNX Runtime 1.31.0-dev's asyncify build (the files the
// listeners use: one stored copy, MODELS.RUNTIME, EFF-15; the sound is bit-identical to the 4.3.0 / 1.30 wasm it
// used before, research/eff15/README.md). One voice, M3, the clearest (the other nine went on 2026-11-09, Jon's plan
// 7.23: their files are "Voices no longer offered", a saved one moves to M3, said once). Steps (the only engine with
// them: BUGS 12): quality against time; null = 50 on the graphics card, 30 on the processor (below
// 30 the voice stumbles, above 100 nothing is gained, by Jon's ear). Every take starts from a seed
// (the library's random generator is seeded before each take); the seed goes back with the piece
// (`seed`), so a later re-roll can ask for the same text with a new one (can.reroll). A silent or
// near-silent result for a chunk with letters (ENGINE.silence; short lines sometimes give it: BUGS 9)
// is made again with a new seed up to twice; still silent, the reading stops with the reason (job 4). The raw voice is quiet (peaks 0.2-0.3): a fixed gain of 3 is applied, the
// same for every piece, and the protocol's 0.98 cap catches the rare loud one. Card or processor
// (asked for the card with no WebGPU here, init fails with `cannot` and the reason, and the player
// stops: no fallbacks, PLAN.md); copies on the processor. 44.1 kHz. Pieces are cut at 180
// characters (very short pieces garble, long ones lose words).
(function () {
  const LIB = MODELS.RUNTIME.lib;
  const ORT = MODELS.RUNTIME.ort;
  const MODEL = "onnx-community/Supertonic-TTS-2-ONNX";
  const HF = `https://huggingface.co/${MODEL}/resolve/main/`;
  const MAX_CHARS = 180;
  const GAIN = 3;
  const IDS = ["M3"];
  const GONE = ["F1", "F2", "F3", "F4", "F5", "M1", "M2", "M4", "M5"];
  const VOICES = IDS.map((id) => ({ id, name: `${id[0] === "F" ? "Female" : "Male"} ${id[1]} (${id})` }));
  const ONNX = [["text_encoder.onnx", 433173], ["text_encoder.onnx_data", 28530432], ["latent_denoiser.onnx", 397050], ["latent_denoiser.onnx_data", 132098880], ["voice_decoder.onnx", 59730], ["voice_decoder.onnx_data", 101353472]];
  const LIBS = MODELS.RUNTIME.files.map((f) => Object.assign({}, f));
  const files = (opts) => LIBS.concat([{ url: HF + "config.json", size: 247 }, { url: HF + "tokenizer.json", size: 5658 }, { url: HF + "tokenizer_config.json", size: 119 }],
    ONNX.map(([f, size]) => ({ url: HF + "onnx/" + f, size })), [{ url: HF + "voices/" + opts.voice + ".bin", size: 51712 }]);
  // Every file Supertonic can use: its own under "Supertonic" (the voice is 52 kB), the runtime under the shared
  // runtime's owner (so Delete Supertonic keeps what the listeners use).
  const catalog = () => [{ owner: "Supertonic", files: files({ voice: IDS[0] }).slice(LIBS.length) }, { owner: MODELS.RUNTIME.owner, files: LIBS }];
  if (MODELS.retire) MODELS.retire(GONE.map((id) => ({ url: HF + "voices/" + id + ".bin", size: 51712 })));
  const stepsFor = (steps, runOn) => (Number(steps) > 0 ? Math.max(1, Math.min(200, Math.round(Number(steps)))) : runOn === "gpu" ? 50 : 30);

  const WORKER = `
    const LIB = ${JSON.stringify(LIB)}, ORT = ${JSON.stringify(ORT)}, MODEL = ${JSON.stringify(MODEL)}, HF = ${JSON.stringify(HF)}, GAIN = ${GAIN};
    self.ENGINE = {
      T: null, tts: null, key: "", voices: new Map(),
      async init(opts, api) {
        if (!this.T) {
          const T = await importLib(LIB);
          T.env.useBrowserCache = false;
          T.env.allowLocalModels = false;
          const w = T.env.backends && T.env.backends.onnx && T.env.backends.onnx.wasm;
          if (w) { w.numThreads = 1; w.wasmPaths = { mjs: await libUrl(ORT + "mjs"), wasm: ORT + "wasm" }; }   // the .mjs from the store (offline too)
          this.T = T;
        }
        if (!this.tts || this.key !== opts.runOn) {
          if (this.tts) { try { await this.tts.dispose(); } catch (e) {} this.tts = null; }
          this.tts = await this.T.pipeline("text-to-speech", MODEL, { device: opts.runOn === "gpu" ? "webgpu" : "wasm", dtype: "fp32" });
          this.key = opts.runOn;
        }
        await this.voice(opts.voice);
        const R = this.T.random;
        return { sampleRate: this.tts.model.config.sampling_rate, seeded: !!(R && typeof R.seed === "function"), same: false };
      },
      async voice(id) {
        if (!this.voices.has(id)) this.voices.set(id, new Float32Array(await (await fetch(HF + "voices/" + id + ".bin")).arrayBuffer()));
        return this.voices.get(id);
      },
      async synth(text, opts, api) {
        const R = this.T.random, pace = Number(opts.pace) > 0 ? Number(opts.pace) : 1;
        const newSeed = () => (Math.random() * 4294967296) >>> 0;
        const take = async (seed) => {
          if (R && typeof R.seed === "function") R.seed(seed);
          const out = await this.tts("<en>" + text + "</en>", { speaker_embeddings: await this.voice(opts.voice), num_inference_steps: opts.steps, speed: pace });
          return { audio: out.audio, sampleRate: out.sampling_rate };
        };
        const seed = Number.isInteger(opts.seed) ? opts.seed >>> 0 : newSeed();
        const r = await take(seed);         // a silent take is checked and made again on the page (E.synth)
        const audio = r.audio.slice();
        for (let i = 0; i < audio.length; i++) audio[i] *= GAIN;
        return { audio, sampleRate: r.sampleRate, seed, steps: opts.steps };
      },
      stop() {},
    };
  `;

  const E = {
    id: "supertonic", name: "Supertonic", kind: "experimental",
    voices: VOICES,
    can: { timing: false, reroll: true, copies: true },
    sampleRate: 44100, maxChars: MAX_CHARS,
    status: "", copies: 1, pool: null, steps: 0, where: "", voice: "",
    files, catalog, stepsFor, GONE, code: WORKER,

    async init(opts) {
      if (!IDS.includes(opts.voice)) throw Object.assign(new Error(`Supertonic has no voice "${opts.voice}". Choose one in Settings → Voice.`), { cannot: true });
      const voice = opts.voice;
      const runOn = opts.runOn === "cpu" ? "cpu" : "gpu";
      const caps = await VOICEWORK.gpu();
      if (runOn === "gpu" && !caps.ok) throw Object.assign(new Error(`${caps.why}: Supertonic cannot run on the graphics card here. Choose "Processor" in Settings → Voice → More (far below real time there).`), { cannot: true });
      const steps = stepsFor(opts.steps, runOn);
      const o = { voice, runOn };
      const r = await VOICEWORK.load(this, { owner: "Supertonic", files: files(o), code: WORKER, opts: o, copies: runOn === "gpu" ? 1 : VOICEWORK.copies(opts.copies, { engine: "supertonic", runOn }) });
      this.sampleRate = r.sampleRate || 44100;
      this.where = runOn === "gpu" ? `the graphics card (${caps.name})` : "the processor";
      this.runsOn = runOn === "gpu" ? "the card" : `the processor (${this.copies} cop${this.copies === 1 ? "y" : "ies"})`;
      if (this.steps !== steps || this.voice !== voice) {
        this.steps = steps; this.voice = voice;
        log("voice", `Supertonic ${voice} on ${this.where}, ${steps} steps${Number(opts.steps) > 0 ? "" : " (no benchmark yet: the default for " + (runOn === "gpu" ? "a card" : "a processor") + ")"}, seeded takes ${r.seeded ? "yes" : "NO (the library gave no seedable generator: re-rolls will not differ)"}`);
      }
    },
    // A silent or near-silent take of a chunk with letters (ENGINE.silence; BUGS 9: "Huh?", "Hmph.") is made
    // again with a new seed, up to SILENT_RETAKES times; still silent, the chunk FAILS with a plain reason
    // (`fatal`: the reading stops, no fallback). In a listener's re-roll it only ends that re-roll.
    async synth(piece, opts) {
      const o = { voice: IDS.includes(opts.voice) ? opts.voice : IDS[0], steps: this.steps || stepsFor(opts.steps, opts.runOn), pace: Number(opts.pace) > 0 ? Number(opts.pace) : 1 };
      const sp = String(piece.speech), short = sp.length > 40 ? sp.slice(0, 40).trimEnd() + "…" : sp, seeds = [];
      for (let t = 0; ; t++) {
        const r = await this.pool.synth(piece.speech, Object.assign({}, o, { seed: t === 0 && Number.isInteger(opts.seed) ? opts.seed : undefined }));
        const q = ENGINE.silence(r.audio, r.sampleRate, piece.speech);
        if (!q) {
          if (t) log("voice", `Supertonic: "${short}" has sound with seed ${r.seed}, after ${t} silent take${t === 1 ? "" : "s"} (seed${t === 1 ? "" : "s"} ${seeds.join(", ")})`);
          return { audio: r.audio, sampleRate: r.sampleRate, seed: r.seed, peak: r.peak };
        }
        seeds.push(r.seed);
        if (t >= this.SILENT_RETAKES) {
          const msg = `Supertonic gave only silence for "${short}" ${t + 1} times (${q.why}; seeds ${seeds.join(", ")})`;
          throw Object.assign(new Error(piece.retake ? `${msg}: this re-roll is given up`
            : `${msg}. The reading has stopped here: tap the next paragraph and press Play to go on, or choose another voice in Settings → Voice.`), { fatal: !piece.retake, silent: true });
        }
        log("voice", `Supertonic gave silence for "${short}" (${q.why}, seed ${r.seed}): made again with a new seed (${t + 1} of ${this.SILENT_RETAKES})`);
      }
    },
    SILENT_RETAKES: 2,
    stop() { if (this.pool) this.pool.stop(); },
    memory() { return this.pool ? this.pool.memory() : ""; },
    // For the Settings window: card or processor (the card greyed with the reason when there is none), steps.
    describe(caps) {
      const gpuOff = caps && caps.ok ? "" : (caps && caps.why) || "no graphics card here";
      return { runOn: [{ id: "gpu", label: "Graphics card", off: gpuOff }, { id: "cpu", label: "Processor", off: "" }], precisions: [], pace: true, steps: true };
    },
  };
  ENGINE.register(E);
})();

/* ==== src/engines/webspeech.js ==== */
// engines/webspeech.js: the browser's own voices (the Web Speech API, speechSynthesis) as an engine
// that speaks for itself: the device makes the sound and nothing comes back to stream, so the
// player's say() path drives it (player.js) and the keep-alive tone keeps the media session
// (keepalive.js). The voices are whatever the device has (engine.voices: name, language, local or
// online; the list arrives late on most devices and Android lists nothing until its speech engine is
// awake, so init waits, wakes it with a silent empty utterance, and the list is refreshed on
// voiceschanged). A local voice speaks a whole piece in one utterance; an online voice (Google's, in
// Chrome on a computer) is cut off by Chrome after about 15 s, so init sets maxChars = 220 (pieces.js
// then cuts at sentence ends, else clause marks, else spaces) and a joined piece still over that is
// said as several utterances, cut the same way. Word boundaries (local desktop voices give them,
// Android mostly not) reach the player as character positions in the piece's speech; a voice that
// gives none is learned once and logged, and position() then estimates from the time elapsed at the
// rate the voice has shown. Chrome's stalls: an utterance that never starts is asked for again, then
// given up (the player restarts the voice); one that never ends is moved on from; a speechSynthesis
// found paused is resumed before each utterance, and online voices get a pause/resume nudge every
// 10 s (not on Android, where pause() cancels). A pause is a cancel: the player says the piece again
// from two words before the cut (Chrome loses an utterance paused for long; Android cancels it
// anyway). stop() cancels cleanly: the promise resolves { cancelled: true }, nothing is an error, and
// the next utterance waits 300 ms (Android drops one given right after cancel()). The voice setting
// "webspeech" (no voice named) means the device's default English voice; a named voice that is not
// on this device fails at init with the reason (`cannot`; no fallbacks, PLAN.md).
// Other languages (2026-12-20, the Book reader's OTHER-LANGUAGES.md; one file for both since VOICE-SYSTEM.md): a piece with a `lang` (pieces.js: the
// language of its script, "zh", "ja", "ru" ...) is said by the device's own voice for that language (opts.lang, and
// opts.langVoice: the one chosen in Settings → Voice → Other languages, when it is here; else voiceFor: the device's
// offline voices first, then online ones; for Chinese the Mandarin of the mainland, then of Taiwan, then Cantonese).
// The player also uses it for those pieces between a model voice's pieces. listReady() gets the device's list (waking
// Android's speech engine when it lists nothing) without choosing a voice.
(function () {
  const ONLINE_MAX = 220;
  const ANDROID = /Android/i.test(navigator.userAgent);
  const synth = () => globalThis.speechSynthesis;
  const en = (v) => /^en([-_]|$)/i.test(v.lang || "");
  const idOf = (v) => v.voiceURI || v.name;
  // The language tags a device may give its voices, best first (lower case, "-" between the parts).
  const LANG_TAGS = {
    zh: ["zh-cn", "cmn-cn", "cmn-hans-cn", "zh-hans-cn", "zh-hans", "zh-sg", "cmn", "zh-tw", "cmn-tw", "zh-hant-tw", "zh-hant", "zh-hk", "yue-hk", "yue", "zh"],
    ja: ["ja"], ko: ["ko"], ru: ["ru", "uk", "be", "bg", "sr", "mk", "kk"], el: ["el"], ar: ["ar"], he: ["he", "iw"], th: ["th"], hi: ["hi", "mr", "ne"],
    bn: ["bn"], ta: ["ta"], te: ["te"], kn: ["kn"], ml: ["ml"], gu: ["gu"], pa: ["pa"], si: ["si"], ka: ["ka"], hy: ["hy"], km: ["km"], lo: ["lo"], my: ["my"], am: ["am"],
  };
  const tagOf = (v) => String((v && v.lang) || "").toLowerCase().replace(/_/g, "-");

  const E = {
    id: "webspeech", name: "Browser voices", kind: "device",
    voices: [],                   // [{ id, name, lang, local }]: the device's list, English first
    can: { timing: true, reroll: false, copies: false },
    sampleRate: 22050,
    maxChars: 0,                  // 220 once an online voice is picked
    list: [],                     // the SpeechSynthesisVoice objects, same order
    voice: null,                  // the one in use
    known: new Map(),             // voice id -> true / false: it gives word boundaries
    cps: 0,                       // characters a second this voice has shown
    job: null, current: null, nudge: 0, cancelledAt: -1e9, listed: false,

    // The device's list, when it has one. True when there is something in it.
    refresh() {
      const ss = synth();
      const list = ss && ss.getVoices ? ss.getVoices() : [];
      if (!list || !list.length) return false;
      this.list = Array.from(list).sort((a, b) => (en(b) - en(a)) || String(a.lang).localeCompare(String(b.lang)) || a.name.localeCompare(b.name));
      this.voices = this.list.map((v) => ({ id: idOf(v), name: `${v.name} (${v.lang}${v.localService ? "" : ", online"})`, lang: v.lang, local: !!v.localService }));
      return true;
    },
    // Wait up to ms for the list (the voiceschanged event, and polling: Android fires it with an empty list first).
    wait(ms) {
      return new Promise((resolve) => {
        const ss = synth(), t0 = performance.now();
        let poll = 0;
        const done = () => { clearInterval(poll); try { ss.removeEventListener("voiceschanged", tryNow); } catch (e) {} resolve(); };
        const tryNow = () => { if (this.refresh() || performance.now() - t0 > ms) done(); };
        try { ss.addEventListener("voiceschanged", tryNow); } catch (e) {}
        poll = setInterval(tryNow, 200);
      });
    },
    async init(opts) {
      const ss = synth();
      if (!ss || typeof SpeechSynthesisUtterance === "undefined") throw new Error("this browser has no speech synthesis");
      if (!this.refresh()) await this.wait(800);
      if (!this.list.length) {
        log("voice", "no browser voices listed yet: waking the device's speech engine with a silent empty utterance");
        try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; ss.speak(u); } catch (e) {}
        await this.wait(6000);
      }
      if (!this.list.length) throw new Error("This device lists no voices. On Android: Settings > Accessibility > Text-to-speech output, then reload this page.");
      if (!this.listed) { this.listed = true; log("voice", `${this.list.length} browser voices: ` + this.voices.map((v) => v.name).join("; ")); }
      const want = opts && opts.voice && opts.voice !== this.id ? opts.voice : "";
      const named = want ? this.list.find((x) => idOf(x) === want || x.name === want) : null;
      if (want && !named) throw Object.assign(new Error(`The browser voice "${want}" is not on this device. Choose one in Settings → Voice.`), { cannot: true });
      const v = named || this.list.find((x) => en(x) && x.default) || this.list.find((x) => en(x) && x.localService) || this.list.find(en) || this.list.find((x) => x.default) || this.list[0];
      this.voice = v;
      this.maxChars = v.localService ? 0 : ONLINE_MAX;
      log("voice", `browser voice: ${v.name} (${v.lang}, ${v.localService ? "local: whole pieces" : `online: pieces cut at ${ONLINE_MAX} characters`})${want ? "" : " (the device's default English voice)"}; no silent-piece check for a browser voice (the device speaks the text itself and the reader never gets its sound)`);
    },
    // The device's list without choosing a voice (the player asks for the voices of other languages through it). True when there is one.
    async listReady() {
      const ss = synth();
      if (!ss || typeof SpeechSynthesisUtterance === "undefined") return false;
      if (this.refresh()) return true;
      await this.wait(800);
      if (!this.list.length && ANDROID) {   // Android lists nothing until its speech engine is awake
        try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; ss.speak(u); } catch (e) {}
        await this.wait(4000);
      }
      return this.list.length > 0;
    },
    // The device's voice for a language (pieces.js gives each piece the language of its script), or null.
    voiceFor(lang) {
      if (!lang || !this.list.length) return null;
      const want = LANG_TAGS[lang] || [lang];
      let best = null, score = -1;
      for (const v of this.list) {
        const t = tagOf(v), k = want.findIndex((w) => t === w || t.startsWith(w + "-"));
        if (k < 0) continue;
        const sc = (want.length - k) * 4 + (v.localService ? 2 : 0) + (v.default ? 1 : 0);
        if (sc > score) { score = sc; best = v; }
      }
      return best;
    },
    // The device's voice for a language with the one chosen in Settings first (want: its id or name), when it is here AND
    // speaks that language (2026-12-21: a voice of another language, an English one chosen for Chinese by a stale setting,
    // is never used for it: it reads each Chinese character as "Chinese letter").
    pickFor(lang, want) {
      if (want && this.list.length) { const v = this.list.find((x) => idOf(x) === want || x.name === want); if (v && this.speaks(v, lang)) return v; }
      return this.voiceFor(lang);
    },
    // Does this voice (a SpeechSynthesisVoice) speak that language?
    speaks(v, lang) { const t = tagOf(v); return !!t && (LANG_TAGS[lang] || [lang]).some((w) => t === w || t.startsWith(w + "-")); },
    // Every voice the device has for a language, for the Settings window: [{ id, name, online }], the best first.
    voicesFor(lang) {
      if (!lang) return [];
      try { this.refresh(); } catch (e) {}
      const want = LANG_TAGS[lang] || [lang], best = this.voiceFor(lang);
      const out = this.list.filter((v) => { const t = tagOf(v); return want.some((w) => t === w || t.startsWith(w + "-")); });
      out.sort((a, b) => (b === best) - (a === best));
      return out.map((v) => ({ id: idOf(v), name: v.name, online: !v.localService }));
    },
    // The languages (of LANG_TAGS) the device has a voice for: [{ lang, name, online }].
    languages() {
      try { this.refresh(); } catch (e) {}
      return Object.keys(LANG_TAGS).map((l) => ({ lang: l, v: this.voiceFor(l) })).filter((x) => x.v).map((x) => ({ lang: x.lang, name: x.v.name, online: !x.v.localService }));
    },
    LANG_TAGS,
    // For the Settings window: the device speaks; none of the model knobs apply but Talking speed (its rate, times Playback speed).
    describe() { return { runOn: [], precisions: [], pace: true, steps: false, copies: false, speaker: 0 }; },
    hasBoundaries() {
      const k = this.voice ? this.known.get(idOf(this.voice)) : undefined;
      return k === undefined ? null : k;
    },
    // Where the piece being said has got to, in its speech's characters: the last word boundary where
    // the voice gives them, else the time elapsed at the rate learned (15 characters a second x rate to start).
    position() {
      const j = this.job;
      if (!j) return null;
      if (j.bounded || this.hasBoundaries() === true) return { chars: j.chars, estimated: false };
      const cps = this.cps || (j.asian ? 4.5 : 15) * j.rate;
      const chars = j.firstStart ? Math.min(j.len, j.from + ((performance.now() - j.firstStart) / 1000) * cps) : j.from;
      return { chars, estimated: true };
    },

    speak(piece, opts, on) {
      const ss = synth();
      const text = String((piece && piece.speech) || "");
      const from = Math.max(0, Math.min(text.length, Number(opts && opts.from) || 0));
      // A piece in another language: the device's voice for it, and never another one (no voice for it: nothing is said,
      // { skipped: true }; the reading voice of another language would read Chinese as "Chinese letter" over and over).
      const lv = opts && opts.lang ? this.pickFor(opts.lang, opts.langVoice) : null;
      if (opts && opts.lang && !lv) { log("voice", `nothing said for a piece in ${opts.lang}: this device has no voice for it`); return Promise.resolve({ chars: text.length, ms: 0, skipped: true }); }
      const v = lv || this.voice, online = !!(v && !v.localService), vid = v ? idOf(v) : "", vname = v ? v.name : "the browser voice";
      const rate = Math.max(0.1, Math.min(10, (Number(opts && opts.speed) || 1) * (Number(opts && opts.pace) || 1)));
      const volume = opts && opts.volume != null ? Math.max(0, Math.min(1, Number(opts.volume))) : 1;
      const rest = text.slice(from);
      const spans = online && rest.length > PIECES.limit(rest, ONLINE_MAX) ? PIECES.cut(rest, ONLINE_MAX) : [{ from: 0, to: rest.length }];
      return new Promise((resolve, reject) => {
        const job = this.job = { t0: performance.now(), from, base: from, chars: from, len: text.length, rate, n: 0, tries: 0, timer: 0, started: 0, firstStart: 0, settled: false, bounded: false, retrying: false, finish: null, asian: PIECES.asian(text) };
        job.finish = (ok, r) => {
          if (job.settled) return;
          job.settled = true;
          clearTimeout(job.timer);
          this.nudgeOff();
          if (this.job === job) this.job = null;
          this.current = null;
          (ok ? resolve : reject)(r);
        };
        const stateOf = () => (ss.speaking ? "it says it is speaking" : ss.pending ? "the utterance is waiting" : "it is idle");
        // The watchdog: 6 s to start (asked again once), then a generous time to finish.
        const watch = () => {
          clearTimeout(job.timer);
          if (job.settled) return;
          const len = spans[job.n].to - spans[job.n].from;
          const wait = job.started ? Math.max(20000, (len / (4 * rate)) * 1000 + 15000) : 6000;
          job.timer = setTimeout(() => {
            if (job.settled) return;
            if (!job.started) {
              if (job.tries < 2) { log("voice", `${vname} did not start in 6 s (${stateOf()}); asking again`); restart(); }
              else job.finish(false, Object.assign(new Error(`${vname} did not start after two tries (${stateOf()})`), { timeout: true }));
            } else {
              log("voice", `${vname} has not finished an utterance of ${len} characters after ${((performance.now() - job.started) / 1000).toFixed(0)} s; moving on`);
              job.finish(true, { chars: job.len, ms: performance.now() - job.t0, stuck: true });
              try { ss.cancel(); } catch (e) {}
            }
          }, wait);
        };
        const go = () => {
          if (job.settled) return;
          if (ss.paused) { try { ss.resume(); } catch (e) {} }
          const s = spans[job.n];
          const u = new SpeechSynthesisUtterance(rest.slice(s.from, s.to));
          if (v) { u.voice = v; u.lang = v.lang; }
          u.rate = rate;
          u.volume = volume;
          u.onstart = () => { if (u !== this.current) return; job.started = performance.now(); if (!job.firstStart) job.firstStart = job.started; watch(); };
          u.onboundary = (e) => {
            if (u !== this.current || e.charIndex == null || (e.name && e.name !== "word")) return;
            job.chars = job.base + e.charIndex;
            if (!job.bounded) { job.bounded = true; if (this.known.get(vid) !== true) { this.known.set(vid, true); log("timing", `${vname} gives word boundaries: the word tint follows them`); } }
            if (on && on.boundary) on.boundary(job.chars);
          };
          u.onend = () => {
            if (u !== this.current) return;
            if (job.n + 1 < spans.length) { job.n++; job.base = from + spans[job.n].from; job.started = 0; job.tries = 0; clearTimeout(job.timer); go(); return; }
            const now = performance.now();
            if (job.firstStart && rest.length >= 40) { const said = (now - job.firstStart) / 1000; if (said > 0.5) { const cps = rest.length / said; this.cps = this.cps ? this.cps * 0.7 + cps * 0.3 : cps; } }
            if (!job.bounded && rest.length >= 20 && this.known.get(vid) === undefined) { this.known.set(vid, false); log("timing", `${vname} gives no word boundaries here: the word tint follows an estimate`); }
            job.chars = job.len;
            job.finish(true, { chars: job.len, ms: now - job.t0 });
          };
          u.onerror = (e) => {
            if (u !== this.current || job.retrying) return;
            const err = (e && e.error) || "unknown error";
            if (err === "interrupted" || err === "canceled") { job.finish(true, { cancelled: true, chars: job.chars }); return; }
            job.finish(false, new Error(`${vname} failed: ${err}`));
          };
          this.current = u;                  // kept: Chrome drops an utterance nothing refers to
          job.base = from + s.from; job.tries++; job.started = 0;
          ss.speak(u);
          watch();
          if (online && !ANDROID && !this.nudge) this.nudge = setInterval(() => { if (ss.speaking && !ss.paused) { try { ss.pause(); ss.resume(); } catch (e) {} } }, 10000);
        };
        const restart = () => { job.retrying = true; this.current = null; try { ss.cancel(); } catch (e) {} setTimeout(() => { job.retrying = false; go(); }, 300); };
        const begin = () => { if (job.settled) return; if (ss.speaking || ss.pending) restart(); else go(); };
        const wait = 300 - (performance.now() - this.cancelledAt);
        if (wait > 0) setTimeout(begin, wait); else begin();
      });
    },

    stop() {
      this.cancelledAt = performance.now();
      const j = this.job;
      if (j) j.finish(true, { cancelled: true, chars: j.chars });
      this.current = null;
      this.nudgeOff();
      const ss = synth();
      if (ss) { try { ss.cancel(); } catch (e) {} }
    },
    nudgeOff() { if (this.nudge) { clearInterval(this.nudge); this.nudge = 0; } },
  };

  // Voice Kit: nothing is asked of the device's speech engine until a voice is needed (init, or Settings listing the voices).
  ENGINE.register(E);
})();

/* ==== src/engines/cloud.js ==== */
// engines/cloud.js: the `cloud` engine, Jon's desktop's own voice, made by PC Relay's voice service (a trimmed copy of the
// Book reader's engines/cloud.js, 2026-12-06: the same messages to the service, but without the speed-check pages, the
// sound store, the player marks and the Settings tab). The same interface as every engine (engine.js): init connects
// (the relay starts the service; its progress goes to `status`), loads the voice on the PC; synth(piece) sends the
// piece's speech and gets its sound (PCM16) and, for Kokoro, word times back; stop() cancels the PC's work at once.
// The PC is contacted only from init, i.e. from Play. CLOUDVOICE.setRelay(R) gives it the page's relay-client.
// Trying again: a connection that fails for a reason trying can fix (no network, a timeout, the relay or the voice
// starting) is tried again 1, 2, 4, 8 s later, then every 12 s, as long as a reading waits for it, one try at a time;
// `status` says "Can't reach Jon's desktop yet: <reason>. Trying again in 4 s (attempt 3)…". Only a reason trying
// cannot fix (not signed in, not allowed, the PC refused) stops Play, with that reason. No fallbacks: nothing
// switches to this device's voice by itself. A connection that drops while pieces wait keeps them: they are asked
// again once it is back. The voice is Automatic = the PC's own best (its hello's speed check) unless one is picked:
// pcVoice "kokoro:af_heart", pcChip "cuda" | "gpu" | "cpu".
(function () {
  const st = { relay: null, ws: null, hello: null, waiters: new Map(), key: "", prep: null, opts: null, status: "", seq: 0, bytes: 0, pieces: 0, lastMs: 0,
    wait: false, retry: "", chosen: null, hold: false };
  const R = () => { if (!st.relay) throw Object.assign(new Error("this page has no connection to Jon's desktop (no relay client given to the voice kit)"), { cannot: true }); return st.relay; };
  const plain = (e) => String((e && e.message) || e || "").replace(/^Error: /, "");
  const err = (msg, extra) => Object.assign(new Error(msg), extra || {});
  const connected = () => !!(st.ws && st.ws.readyState === 1 && st.hello);
  const clean = (s) => String(s || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 64);
  const pcName = () => { let n = ""; try { const r = R(); if (typeof r.pcName === "function") n = clean(r.pcName()); } catch (e) {} return n || "your PC"; };
  const Cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let stopGen = 0;                       // bumped by stop(): a waiting connect gives up

  const KIND_OF = { kokoro: "natural", piper: "light", supertonic: "experimental", kokorozh: "natural", nano: "natural" };   // (nano: the voice that acts; kokorozh: the Chinese parts of a reading, player.js)
  const RUN_ONS = { natural: ["cuda", "gpu", "cpu"], light: ["cuda", "cpu"], experimental: ["cuda", "gpu", "cpu"] };
  const DEFAULT = Object.freeze({ voice: "kokoro:af_heart", runOn: "cuda" });
  const parseVoice = (v) => { const p = ENGINE.parse(String(v || DEFAULT.voice)); return { engine: p.engine, voice: p.voice }; };

  // What the PC makes with these settings and the speed check's best (the hello's summary): { voice, engine, id, kind, runOn, steps }.
  function choice(o) {
    o = o || {};
    const b = st.hello && st.hello.check && st.hello.check.best ? st.hello.check.best : null;
    let voice = o.pcVoice && KIND_OF[parseVoice(o.pcVoice).engine] ? o.pcVoice : "";
    if (!voice) voice = b ? `${b.engine}:${b.voice}` : DEFAULT.voice;
    const p = parseVoice(voice), kind = KIND_OF[p.engine] || "natural";
    let runOn = o.pcChip && RUN_ONS[kind].includes(o.pcChip) ? o.pcChip : "";
    if (!runOn) runOn = b && b.kind === kind && b.runOn ? b.runOn : DEFAULT.runOn;
    const steps = p.engine === "supertonic" && Number(o.pcSteps) > 0 ? Number(o.pcSteps) : null;
    return { voice: `${p.engine}:${p.voice}`, engine: p.engine, id: p.voice, kind, runOn, steps };
  }

  // The PC's name for a loaded voice (services\\voice\\voice.mjs modelKeyFor, the same rule): its "loaded" says this name. (Until 2026-12-22 Kokoro
  // Chinese was called "kokoro cpu fp32" here and "kokorozh cpu" there: a reading with a Pocket voice waited 30 s for it in vain.)
  function modelKey(engine, runOn, voice) {
    const place = runOn === "cpu" ? "cpu" : runOn === "cuda" ? "cuda" : "gpu";
    return engine === "piper" ? `piper ${runOn === "cuda" ? "cuda" : "cpu"} ${voice}` : engine === "supertonic" ? `supertonic ${place}` : engine === "kokorozh" ? "kokorozh cpu" : engine === "nano" ? "nano cuda" : `kokoro ${place} fp32`;
  }

  // The reason in plain words, and whether trying again can help (relay-client's answer kinds).
  function failure(r) {
    const k = r.kind || (r.signin ? "signin" : "network"), s = r.status || 0, name = pcName();
    const why = k === "offline" ? "this device has no network (no Wi-Fi or mobile data)"
      : k === "timeout" ? `${r.why} (a timeout: a slow or changing network, or ${name} asleep)`
      : k === "network" ? `could not reach ${name} (it may be off or asleep, or the network just changed)`
      : k === "off" ? `${name} answered, but PC Relay is switched off there (its tray icon)`
      : k === "http" && s === 502 ? `${name} answered, but PC Relay is not running there (502)`
      : k === "start" ? `its voice did not start: ${r.why}`
      : k === "signin" ? `the voice on ${name} is only for people allowed to use it, and nobody is signed in`
      : k === "no-access" ? `the voice on ${name} is only for people allowed to use it`
      : r.why || "unknown";
    const retry = ["offline", "timeout", "network", "off", "start", "starting", "dropped"].includes(k) || (k === "http" && [429, 500, 502, 503, 504].includes(s));
    return { ok: false, why, retry, kind: k, status: s };
  }

  // One try at the whole connection: the ping, the voice service started, the WebSocket's hello.
  async function connectOnce() {
    if (connected()) return { ok: true };
    const r = await R().ping(st.answered ? 3000 : 8000);
    if (!r.ok) return failure(r);
    st.answered = true;
    const o = await R().open("voice", (p) => { if (p.state === "starting") { st.status = p.text || `starting the voice on ${pcName()}…`; } });
    if (!o.ok) return failure(o);
    const ws = R().ws("voice", "ws");
    ws.binaryType = "arraybuffer";
    st.hello = null;
    const hs = await new Promise((resolve) => {
      const t = setTimeout(() => { resolve({ ok: false, why: `the voice on ${pcName()} is still starting (no answer within 15 s)`, retry: true, kind: "starting" }); try { ws.close(); } catch (e) {} }, 15000);
      ws.onmessage = (ev) => { onMessage(ev); if (st.hello) { clearTimeout(t); resolve({ ok: true }); } };
      ws.onclose = (ev) => {
        clearTimeout(t);
        if (ev.code === 4401 || ev.code === 4403) { resolve(failure({ kind: ev.code === 4401 ? "signin" : "no-access", why: ev.reason })); return; }
        resolve({ ok: false, why: `the voice on ${pcName()} closed the connection (${ev.reason || "code " + ev.code})`, retry: true, kind: "dropped" });
      };
    });
    if (!hs.ok) { st.hello = null; return hs; }
    ws.onmessage = onMessage;
    ws.onclose = closed(ws);
    st.ws = ws;
    log("voice", `Jon's desktop voice: connected to the voice on ${pcName()}`);
    return { ok: true };
  }

  // A connection, trying again as above while the reading waits for it. One attempt at a time, whoever asks (twenty pieces asked for after a drop used to
  // open twenty connections): the others wait for the same one.
  let going = null;
  function connect(gen) {
    if (connected()) return Promise.resolve();
    if (going && going.gen === gen) return going.p;
    const g = going = { gen, p: null };
    g.p = tryConnect(gen).finally(() => { if (going === g) going = null; });
    return g.p;
  }
  async function tryConnect(gen) {
    for (let n = 1; ; n++) {
      if (gen !== stopGen) throw err("stopped", { stopped: true });
      let r;
      try { r = await connectOnce(); } catch (e) { r = { ok: false, why: plain(e), retry: true }; }
      if (r.ok) { st.retry = ""; return; }
      if (!r.retry) { st.retry = ""; throw err(`${Cap(r.why)}.`, { cannot: true, cloud: true, kind: r.kind }); }
      const ms = n <= 4 ? [1000, 2000, 4000, 8000][n - 1] : 12000;
      const until = Date.now() + ms;
      log("voice", `Jon's desktop voice: attempt ${n} failed: ${r.why}; trying again in ${ms / 1000} s`);
      while (Date.now() < until) {
        if (gen !== stopGen) throw err("stopped", { stopped: true });
        st.retry = `Can't reach ${pcName()} yet: ${r.why}. Trying again in ${Math.max(1, Math.ceil((until - Date.now()) / 1000))} s (attempt ${n + 1})…`;
        await sleep(250);
      }
    }
  }

  function onMessage(ev) {
    if (typeof ev.data !== "string") return audio(ev.data);
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.type === "hello") { st.hello = m; st.hold = !!m.checking; return; }
    if (m.type === "check") { st.hold = m.state === "running"; return; }
    if (m.type === "loading") { st.status = m.text; return; }
    if (m.type === "loaded" || m.type === "prepared") {
      if (m.type === "prepared" && m.checking) { st.hold = true; return; }
      if (m.type === "loaded") st.hold = false;
      if (m.key === st.key && (m.type === "loaded" || m.ready)) { st.status = ""; const w = st.waiters.get("__prepare"); if (w) { st.waiters.delete("__prepare"); w.resolve(); } }
      if (m.error && (m.key === st.key || !m.key)) failPrepare(m.error);
      return;
    }
    if (m.type === "state") { st.hold = !!m.checking; const w = st.waiters.get(m.id); if (w) w.state = m.state; return; }
    if (m.type === "error") {
      if (!m.id) { if (m.cannot && st.waiters.has("__prepare")) failPrepare(m.error); return; }
      const w = st.waiters.get(m.id);
      if (w) { st.waiters.delete(m.id); w.reject(err(`The voice on ${pcName()}: ${m.error}`, { fatal: !!m.fatal, cannot: !!m.cannot })); }
    }
  }
  function failPrepare(msg) { const w = st.waiters.get("__prepare"); if (w) { st.waiters.delete("__prepare"); w.reject(err(`The voice on ${pcName()} could not load: ${msg}`, { cannot: true })); } }
  function audio(buf) {
    st.bytes += buf.byteLength; st.hold = false;
    const n = new DataView(buf).getUint32(0, true);
    let h; try { h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); } catch (e) { return; }
    const w = st.waiters.get(h.id);
    if (!w) return;
    st.waiters.delete(h.id);
    const pcm = new Int16Array(buf.slice(4 + n));
    const out = new Float32Array(pcm.length);
    for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768;
    st.pieces++; st.lastMs = h.ms;
    const r = { audio: out, sampleRate: h.sampleRate || 24000, peak: h.peak, pc: { gen: h.ms || 0, queue: h.queue_ms || 0 } };
    if (h.words) r.words = h.words;
    if (h.acted) r.acted = h.acted;                    // what the voice did by itself (mood, loud, sound): the player does not do it a second time
    w.resolve(r);
  }
  // The connection closed under us: pieces not answered stay (sent again once it is back).
  function closed(ws) {
    return (ev) => {
      if (st.ws !== ws) return;
      st.ws = null; st.hello = null;
      let n = 0;
      for (const [id, w] of st.waiters) {
        if (id === "__prepare") { st.waiters.delete(id); w.reject(err("the connection dropped while the voice loaded", { redo: true })); continue; }
        w.sent = false; n++;
      }
      log("voice", `Jon's desktop voice: the connection closed (${ev.reason || "code " + ev.code})${n ? `; ${n} piece${n === 1 ? "" : "s"} will be asked for again` : ""}`);
      if (n) resend(stopGen);
    };
  }
  let sending = null;                      // one round at a time: a piece asked meanwhile goes with it, or with the next
  function resend(gen) {
    if (sending && sending.gen === gen) { sending.again = true; return; }
    const s = sending = { gen, again: false };
    resendOnce(gen).finally(() => { if (sending === s) sending = null; if (s.again && gen === stopGen && [...st.waiters].some(([id, w]) => id !== "__prepare" && !w.sent)) resend(gen); });
  }
  async function resendOnce(gen) {
    try {
      await connect(gen);
      if (st.prep && !(st.hello.models || []).includes(st.key)) await prepareOn(st.ws);
      for (const [id, w] of st.waiters) { if (id === "__prepare" || w.sent) continue; w.sent = true; st.ws.send(w.msg); }
    } catch (e) {
      if (e && e.stopped) return;
      for (const [id, w] of st.waiters) if (id !== "__prepare" && !w.sent) { st.waiters.delete(id); w.reject(e); }
    }
  }
  // The model loaded on the PC: 90 s at most once the PC is not checking its voices (a check holds every load).
  function prepareOn(ws) {
    const key = st.key, t0 = Date.now();
    return new Promise((resolve, reject) => {
      st.waiters.set("__prepare", { resolve, reject, sent: true });
      ws.send(JSON.stringify(st.prep));
      const t = setInterval(() => {
        const w = st.waiters.get("__prepare");
        if (!w || w.resolve !== resolve) { clearInterval(t); return; }
        if (!st.hold && Date.now() > t0 + 90000) { clearInterval(t); st.waiters.delete("__prepare"); reject(err(`The voice on ${pcName()} did not load within 90 s.`, { cannot: true, cloud: true })); }
      }, 1000);
    }).then(() => { if (st.hello && key === st.key) st.hello.models = Array.from(new Set([...(st.hello.models || []), key])); });
  }

  const SPEC = {
    id: "cloud", name: "Jon's desktop", hidden: true,
    voices: [{ id: "cloud", name: "Jon's desktop" }],
    can: { timing: true, reroll: false, copies: false },
    get depth() { return Math.max(1, Number(st.hello && st.hello.readAhead) || 6); },
    get waiting() { return !!st.retry || st.hold; },
    get status() {
      if (st.retry) return `Waiting for ${pcName()} · ${st.retry}`;
      if (st.hold) return `${Cap(pcName())} is checking its voices' speed (once per new system): the reading waits…`;
      return st.status;
    },
    set status(v) { st.status = v || ""; },
    sampleRate: 24000, maxChars: 300,
    // opts: { pcVoice, pcChip, pcSteps, pace }.
    async init(opts) {
      opts = opts || {};
      const gen = stopGen;
      if (!connected()) { st.status = `connecting to ${pcName()}…`; }
      for (;;) {
        await connect(gen);
        const c = choice(opts);
        const piper = c.engine === "piper", sup = c.engine === "supertonic";
        st.opts = { engine: c.engine, voice: c.id, runOn: c.runOn, precision: "fp32", pace: opts.pace, steps: c.steps };
        st.chosen = c;
        E.sampleRate = piper ? (/-x?_?low$/.test(c.id) ? 16000 : 22050) : sup ? 44100 : 24000;
        E.maxChars = piper ? 400 : sup ? 180 : 300;
        const key = modelKey(c.engine, c.runOn, c.id);
        if (st.key === key && st.hello && (st.hello.models || []).includes(key)) { st.status = ""; return; }
        st.key = key;
        st.prep = { type: "prepare", engine: c.engine, voice: c.id, runOn: c.runOn, precision: "fp32" };
        st.status = `loading ${c.id} on ${pcName()}…`;
        log("voice", `Jon's desktop voice: ${c.voice} on ${c.runOn}`);
        try { await prepareOn(st.ws); break; }
        catch (e) { if (!e.redo) throw e; log("voice", "Jon's desktop voice: the connection dropped while the voice loaded; waiting for it again"); }
      }
      st.status = "";
    },
    // A piece: sent at once when connected, else kept until the connection is back.
    synth(piece, opts) {
      const o = Object.assign({}, st.opts || {}, (opts && opts.over) || {});   // over: another voice for this piece (Chinese: Piper Chinese)
      const id = piece.id || `p${++st.seq}`;
      const msg = JSON.stringify({ type: "synth", id, text: piece.speech, engine: o.engine || "kokoro", voice: o.voice, runOn: o.runOn, precision: o.precision, pace: (opts && opts.pace) || o.pace, steps: o.steps, speed: (opts && opts.speed) || 1, mood: (opts && opts.mood) || undefined, loud: (opts && opts.loud) || undefined, sound: (opts && opts.sound) || undefined });
      return new Promise((resolve, reject) => {
        const w = { resolve, reject, msg, sent: false };
        st.waiters.set(id, w);
        if (connected()) { w.sent = true; st.ws.send(msg); }
        else resend(stopGen);
      });
    },
    // Load another voice on the PC ahead of its pieces (a reading's Chinese parts), without waiting for it.
    warm(o) { if (o && connected()) { try { st.ws.send(JSON.stringify({ type: "prepare", engine: o.engine, voice: o.voice, runOn: o.runOn, precision: "fp32" })); } catch (e) {} } },
    // Some pieces are not wanted any more (other marks, another voice): the PC leaves them out, the others go on.
    drop(ids) { if (connected()) { try { st.ws.send(JSON.stringify({ type: "cancel", ids })); } catch (e) {} } for (const id of ids) { const w = st.waiters.get(id); if (w) { st.waiters.delete(id); w.reject(err("not wanted any more", { stopped: true })); } } },
    stop() {
      stopGen++;
      st.retry = "";
      if (connected()) { try { st.ws.send(JSON.stringify({ type: "cancel" })); } catch (e) {} }
      const prep = st.waiters.get("__prepare");
      for (const [id, w] of st.waiters) if (id !== "__prepare") w.reject(err("stopped", { stopped: true }));
      st.waiters.clear();
      if (prep) st.waiters.set("__prepare", prep);
    },
    describe() { return { runOn: [], precisions: [], pace: true, steps: false, copies: false, speaker: 0 }; },
  };
  const E = ENGINE.register(SPEC);
  for (const k of ["depth", "waiting", "status"]) Object.defineProperty(E, k, Object.assign(Object.getOwnPropertyDescriptor(SPEC, k), { configurable: true }));

  // The voices the PC can make, for the Settings list: Natural (Kokoro) and Light (Piper), by their id "kokoro:af_heart".
  function voices() {
    const out = [];
    for (const [id, kind] of [["kokoro", "Natural"], ["piper", "Light"]]) {
      const e = ENGINE.get(id);
      if (e) for (const v of e.voices) if (!(v.speakers > 1)) out.push({ id: `${id}:${v.id}`, name: v.name.replace(/, grade .*$/, "").replace(/, \d+ MB/, ""), kind });
    }
    return out;
  }
  globalThis.CLOUDVOICE = {
    setRelay(r) { st.relay = r; },
    pcName, choice, voices, modelKey,
    get connected() { return connected(); },
    get info() { return { connected: connected(), bytes: st.bytes, pieces: st.pieces, lastMs: st.lastMs, key: st.key, chosen: st.chosen }; },
    // A light check, no model loaded: { ok, why, name } (the Settings panel's "Check" button, only when pressed).
    async ping() {
      try { const r = await R().ping(8000); return r.ok ? { ok: true, name: pcName(), ms: Number(R().latency) || 0 } : { ok: false, why: failure(r).why }; }
      catch (e) { return { ok: false, why: plain(e) }; }
    },
    close() { stopGen++; if (st.ws) { const ws = st.ws; st.ws = null; st.hello = null; try { ws.close(); } catch (e) {} } },
  };
})();

/* ==== src/engines/pocket.js ==== */
// engines/pocket.js: Pocket TTS, Home Link's voice (VOICE-SYSTEM.md phase 3, 2026-12-21: Jon, "HomeLink has Pocket TTS ...
// I would like all the amazing stuff we have in HomeLink to also be in the book reader and in the text editor"; "when I
// create a voice using the voice creation pocket TTS system it needs to be now available across all devices"). Made on
// Jon's PC by Home Link's live worker, reached through PC Relay (the service "home-link"): GET api/live/preview?engine=
// &voice=&text= gives a 24 kHz WAV of one piece (the worker takes 300 characters at most; the PC makes one at a time, so
// the player asks three at once and the network's round trip is hidden). Any app with a relay can use it: Home Link (its
// Read buttons, as the chat's own voice out), the Text editor, the Book reader.
//
// The voices come live from the PC, from Home Link's own list (GET api/live/voices: the built-in Pocket voices, the PC's
// Kokoro voices, and the clips: the voices Jon made with Home Link's voice creation and his recordings), read when a
// settings panel shows them (list()), never kept on the device: a voice made on any device shows at once everywhere. The
// voice ids are Home Link's own: "pocket:alba", "kokoro:af_heart", "clip:up:<file>" (a clone). Man or woman: the built-in
// voices by name (Home Link's table), Kokoro's by id, a clone as Home Link's prefs say (api/prefs voice_gender, set when it
// is made); the player picks the Chinese voice beside it by that (gender()).
(function () {
  const SVC = "home-link";
  // Home Link's Conv.POCKET_GENDER (src\conv.js): the built-in Pocket voices by name.
  const GENDER = { alba: "female", marius: "male", javert: "male", jean: "male", fantine: "female", cosette: "female", eponine: "female", azelma: "female", anna: "female", vera: "female", charles: "male",
    paul: "male", george: "male", mary: "female", jane: "female", michael: "male", eve: "female", bill_boerst: "male", peter_yearsley: "male", stuart_bell: "male", caro_davy: "female" };
  const BUILT_IN = Object.keys(GENDER);
  const cap = (s) => String(s).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const cannot = (msg) => Object.assign(new Error(msg), { cannot: true });
  // A PC that cannot be reached for a moment (2026-12-22): tried again after 1, 2, 4, 8 s, then every 12 s, as long as the reading waits for it (E.waiting: the
  // player's watchdog waits too); the sound that is ready goes on meanwhile. Only a reason trying cannot fix ends it.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const away = (r) => !r || r.kind === "network" || r.kind === "timeout" || r.kind === "offline" || r.kind === "start" || r.kind === "down" || r.kind === "starting" || r.kind === "off" || [0, 429, 502, 503, 504].includes(Number(r.status) || 0);
  let stopGen = 0, waits = 0, retry = "", own = "";
  const pcName = () => { try { const r = R(); const n = r && typeof r.pcName === "function" ? String(r.pcName() || "").trim() : ""; return n || "your PC"; } catch (e) { return "your PC"; } };
  async function patient(once) {
    const gen = stopGen;
    let told = false;
    for (let n = 1; ; n++) {
      let e;
      try { const v = await once(); return v; } catch (x) { e = x; }
      if (gen !== stopGen) throw Object.assign(new Error("stopped"), { stopped: true });
      if (e && (e.cannot || e.stopped || !e.away)) throw e;
      const ms = n <= 4 ? [1000, 2000, 4000, 8000][n - 1] : 12000, until = Date.now() + ms;
      if (!told) { told = true; log("voice", `Pocket TTS: ${pcName()} cannot be reached (${String(e.message).split("\n")[0]}); tried again until it is back`); if (globalThis.VKPLAY && VKPLAY.say && VKPLAY.state !== "stopped") VKPLAY.say((VKPLAY.ready() || 0) > 1 ? `Can't reach ${pcName()}: the sound already here plays on, and it is tried again.` : `Can't reach ${pcName()} yet. It is tried again.`); }
      waits++;
      try {
        while (Date.now() < until) {
          retry = `Can't reach ${pcName()} yet. Trying again in ${Math.max(1, Math.ceil((until - Date.now()) / 1000))} s (attempt ${n + 1})…`;
          await sleep(200);
          if (gen !== stopGen) throw Object.assign(new Error("stopped"), { stopped: true });
        }
      } finally { waits--; if (!waits) retry = ""; }
    }
  }
  let relay = null, listed = null, listing = null, genders = {}, self = null, hook = null;   // hook: an app's own word on a voice's gender (Home Link's Conv.genderOfVoice)   // self: the engine as registered (ENGINE.register makes its own object)
  const acs = new Set();          // the requests being made (stop cancels them all)
  // The relay: the one an app gave (VoiceKit.create's relay), else the player's host's, else the reader's PC Relay client.
  const R = () => relay || (globalThis.VKPLAY && VKPLAY.host && VKPLAY.host.relay) || (globalThis.PCRELAY && PCRELAY.client ? PCRELAY.client() : null);
  const builtIn = () => BUILT_IN.map((n) => ({ id: "pocket:" + n, name: cap(n), group: "pocket", gender: GENDER[n] }));

  // One voice id -> what the live worker is asked for.
  function ask(v) {
    v = String(v || "pocket:alba");
    if (v.startsWith("kokoro:")) return { engine: "kokoro", voice: v.slice(7) };
    if (v.startsWith("clip:")) return { engine: "pocket", voice: v };
    return { engine: "pocket", voice: v.startsWith("pocket:") ? v.slice(7) || "alba" : v };
  }
  // PCM16 WAV (the live worker's) -> Float32 samples and the rate.
  function wav(buf) {
    const dv = new DataView(buf);
    let o = 12, rate = 24000;
    while (o + 8 <= dv.byteLength) {
      const id = String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3)), n = dv.getUint32(o + 4, true);
      if (id === "fmt ") rate = dv.getUint32(o + 12, true) || rate;
      if (id === "data") { o += 8; const len = Math.min(n, dv.byteLength - o) >> 1, out = new Float32Array(len); for (let i = 0; i < len; i++) out[i] = dv.getInt16(o + 2 * i, true) / 32768; return { audio: out, sampleRate: rate }; }
      o += 8 + n + (n & 1);
    }
    throw new Error("the PC sent no sound");
  }
  // Home Link on the PC, started when it is not running (PC Relay starts programs on demand), then the call.
  async function call(path, timeout) {
    const r = R();
    if (!r) throw cannot("Pocket TTS is made on Jon's PC by Home Link, and this page has no connection to the PC.");
    let res = await r.call(SVC, path, { timeout: timeout || 90000 });
    if (!res.ok && (res.status === 502 || res.status === 503 || res.kind === "start" || res.kind === "down" || res.kind === "network") && typeof r.open === "function") {
      self.status = "Starting Home Link on the PC…";
      const o = await r.open(SVC, (p) => { if (p && p.text) self.status = p.text; }, 90000);
      if (!o.ok) throw Object.assign(new Error(`Home Link could not start on the PC (${o.why})`), { away: away(o) });
      res = await r.call(SVC, path, { timeout: timeout || 90000 });
    }
    if (!res.ok) {
      const why = res.why || `the PC answered ${res.status}`;
      throw res.status === 401 || res.status === 403 || res.signin ? cannot(`Pocket TTS is Home Link's voice on Jon's PC: only for people allowed to use Home Link (${why}).`) : Object.assign(new Error(why), { away: away(res) });
    }
    return res.data;
  }

  const E = {
    id: "pocket", name: "Pocket TTS", kind: "pocket", pc: true,
    voices: builtIn(),
    can: { timing: false, reroll: false, copies: false },
    sampleRate: 24000, maxChars: 280,
    get waiting() { return waits > 0; },
    get status() { return retry || own; }, set status(v) { own = v || ""; },
    setRelay(r) { relay = r || null; },
    setGender(fn) { hook = typeof fn === "function" ? fn : null; },
    // The voices, live from the PC: { voices: [{ id, name, group: "pocket" | "clip" | "kokoro", gender, kind }], cloning,
    // why } (why: the PC could not be asked; the built-in ones are given then). Asked once at a time; again when asked.
    list() {
      if (listing) return listing;
      listing = (async () => {
        try {
          const d = await call("api/live/voices", 90000);
          try { const p = await call("api/prefs", 15000); genders = (p && p.prefs && p.prefs.voice_gender) || {}; } catch (e) {}
          const out = (d.pocket || BUILT_IN).map((n) => ({ id: "pocket:" + n, name: cap(n), group: "pocket", gender: GENDER[n] || "" }));
          for (const c of d.clips || []) {
            const g = (hook && hook("clip:" + c.id)) || genders[c.id];
            out.push({ id: "clip:" + c.id, name: c.name, group: "clip", kind: c.kind, gender: g === "male" || g === "female" ? g : "" });
          }
          for (const k of d.kokoro || []) out.push({ id: "kokoro:" + k, name: (ENGINE.voiceLabel ? ENGINE.voiceLabel("kokoro:" + k) : k).replace(/^kokoro:/, ""), group: "kokoro", gender: /^.f_/.test(k) ? "female" : /^.m_/.test(k) ? "male" : "" });
          self.voices = out;
          listed = { at: Date.now(), cloning: d.cloning };
          return { voices: out, cloning: d.cloning, why: "" };
        } catch (e) {
          return { voices: self.voices, cloning: null, why: String((e && e.message) || e).split("\n")[0], away: !!(e && e.away), cannot: !!(e && e.cannot) };
        } finally { listing = null; }
      })();
      return listing;
    },
    get listed() { return listed; },
    gender(v) {
      v = String(v || "");
      if (hook) { try { const g = hook(v); if (g === "male" || g === "female") return g; } catch (e) {} }
      if (v.startsWith("clip:")) { const g = genders[v.slice(5)]; return g === "male" || g === "female" ? g : ""; }
      if (v.startsWith("kokoro:")) return /^.f_/.test(v.slice(7)) ? "female" : /^.m_/.test(v.slice(7)) ? "male" : "";
      return GENDER[v.startsWith("pocket:") ? v.slice(7) : v] || "";
    },
    // Loading is the PC's: Home Link is started when it is not running, and the live worker wakes (asking for the voices
    // does both), so the first piece does not wait for it. A clone's man or woman comes with the list.
    async init(opts) {
      this.voice = String((opts && opts.voice) || "pocket:alba");
      this.status = "Connecting to Home Link on the PC…";
      try { await patient(() => this.list().then((l) => { if (l.why) throw Object.assign(new Error(l.why), { away: l.away, cannot: l.cannot }); })); }
      catch (e) { this.status = ""; throw e.cannot || e.stopped ? e : new Error(`Pocket TTS could not start on the PC: ${String((e && e.message) || e).split("\n")[0]}`); }
      if (this.voice.startsWith("clip:") && !self.voices.some((v) => v.id === this.voice)) { this.status = ""; throw cannot(`The voice "${this.voice.slice(5)}" is not on the PC any more. Choose another.`); }
      this.status = "";
      this.ready = true;
    },
    async synth(piece, opts) {
      const v = (opts && opts.voice) || this.voice, a = ask(v), r = R();
      if (!r) throw cannot("Pocket TTS is made on Jon's PC by Home Link, and this page has no connection to the PC.");
      return patient(() => this.once(r, piece, v, a));
    },
    async once(r, piece, v, a) {
      const ac = new AbortController();
      acs.add(ac);
      try {
        const q = new URLSearchParams({ engine: a.engine, voice: a.voice, text: piece.speech || piece.text || "" });
        const res = await r.fetch(SVC, "api/live/preview?" + q, { signal: ac.signal, timeout: 120000 });
        if (res.status === 404 && v.startsWith("clip:")) throw cannot(`The voice "${v.slice(5)}" is not on the PC any more. Choose another.`);
        if (!res.ok) throw Object.assign(new Error(`the PC could not make this piece (${res.status})`), { away: res.status !== 502 && away({ status: res.status }) });   // (502 here: Home Link answered, its voice could not: not a matter of waiting)
        return wav(await res.arrayBuffer());
      } catch (e) {
        if (ac.signal.aborted && !acs.has(ac)) throw Object.assign(new Error("stopped"), { stopped: true });
        if (e && e.away === undefined && !e.cannot && (e instanceof TypeError || e.name === "AbortError" || e.name === "TimeoutError")) e.away = true;   // no answer at all: the network, or the PC asleep
        throw e;
      } finally { acs.delete(ac); }
    },
    stop() { stopGen++; const all = [...acs]; acs.clear(); for (const a of all) { try { a.abort(); } catch (e) {} } },
    describe() { return { runOn: [], precisions: [], pace: false, steps: false, copies: false, speaker: 0 }; },
    files() { return []; },
  };
  self = ENGINE.register(E);
  for (const k of ["waiting", "status", "listed"]) Object.defineProperty(self, k, Object.assign(Object.getOwnPropertyDescriptor(E, k), { configurable: true }));   // (register copies values, not getters)
})();

/* ==== src/play/words.js ==== */
// words.js: the word timing (from the Book reader's highlight.js, 2026-12-21: VOICE-SYSTEM.md). VKWORDS.timing(entry, source)
// works out, once per stream entry, when each part and each shown word of a piece is spoken, from the source: "voice" uses
// the engine's word times (aligned to the shown words, which can differ: numbers written out, watermarks left out),
// "listener" the listener's heard words (the reader's listener.js, through VKPLAY.listener), "estimate" spreads the time by
// character count, "off" times the parts only; VKWORDS.at(timing, sec) gives { part, word, from }. VKWORDS.source(engine)
// picks it: off when the setting wordHighlight is off; else the voice's own word times where it gives them, else the
// listener's, else an estimate. wordsOf(text) gives the words with their places (Chinese and Japanese cut by the
// browser's own word list). align / estimate / at / wordsOf are pure (Node runs them).
(function () {
  const g = globalThis;
  const norm = (w) => String(w).toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}']/gu, "");
  // The words of a text with their places. Chinese and Japanese have no spaces: the browser's own word list (Intl.Segmenter) cuts
  // them there, and marks stay with the word beside them.
  const SEG = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("zh", { granularity: "word" }) : null;
  const HAN = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]/u, OPENS = /^[“‘「『（《【"'(]+$/;
  const wordsOf = (text) => {
    const out = [], re = /\S+/g; let m;
    while ((m = re.exec(text))) {
      if (!SEG || !HAN.test(m[0])) { out.push({ text: m[0], from: m.index, to: m.index + m[0].length }); continue; }
      let w = null;
      for (const s of SEG.segment(m[0])) {
        const from = m.index + s.index, to = from + s.segment.length;
        if (w && (OPENS.test(w.text) || (!s.isWordLike && !OPENS.test(s.segment)))) { w.text += s.segment; w.to = to; } else out.push(w = { text: s.segment, from, to });
      }
    }
    return out;
  };

  // The shown words' times from the spoken words' times ([[word, from, to], ...]): equal words pair up
  // in order (looking up to eight spoken words ahead); the unmatched take an even share of the gap.
  function align(shown, spoken, dur) {
    const out = new Array(shown.length).fill(null);
    let j = 0;
    for (let i = 0; i < shown.length; i++) {
      const s = norm(shown[i]);
      if (!s) continue;
      for (let k = j; k < Math.min(spoken.length, j + 8); k++) {
        if (norm(spoken[k][0]) === s) { out[i] = [spoken[k][1], spoken[k][2]]; j = k + 1; break; }
      }
    }
    let prevEnd = 0, i = 0;
    while (i < shown.length) {
      if (out[i]) { prevEnd = out[i][1]; i++; continue; }
      let e = i;
      while (e < shown.length && !out[e]) e++;
      const nextStart = e < shown.length ? out[e][0] : (dur > prevEnd ? dur : prevEnd);
      const n = e - i, span = Math.max(0, nextStart - prevEnd);
      for (let q = 0; q < n; q++) out[i + q] = [prevEnd + span * q / n, prevEnd + span * (q + 1) / n];
      prevEnd = nextStart;
      i = e;
    }
    return out;
  }

  // Words spread over [from, to] by their length: [[from, to], ...].
  function estimate(words, from, to) {
    const total = words.reduce((n, w) => n + String(w).length + 1, 0) || 1;
    const out = [];
    let at = from;
    for (const w of words) { const end = at + (to - from) * (String(w).length + 1) / total; out.push([at, end]); at = end; }
    return out;
  }

  // Where the word highlight's timing comes from (Jon's plan 14, 2026-11-09: the highlight is On / Off and picks its
  // source itself): off when the setting is off; else the voice's own word times where it gives them (Kokoro, the PC's
  // voice, a browser voice with word boundaries), else the listener's heard words (the mistake check on, with an
  // Experimental voice, and a listener that gives times), else an estimate by the words' length. E: the engine that
  // will speak (the player's; none given: the one the settings name); v: settings (default: the saved ones).
  function source(E, v) {
    const P = g.VKPLAY, get = (k) => (v && k in v ? v[k] : P && P.get ? P.get(k) : undefined), L = P && P.listener;
    if (!get("wordHighlight")) return "off";
    if (E && E.can && E.can.timing) return "voice";
    if (L && L.enabled && L.enabled(v) && !L.cannot(v) && !L.timingOff(v)) return "listener";
    return "estimate";
  }

  // "listener": the listener's heard words (listener.js timedFor: each chunk's words shifted to where the
  // chunk starts in the entry), worked out again whenever a check lands (its version).
  const lis = () => (g.VKPLAY && g.VKPLAY.listener) || g.LISTENER || null, listenV = () => (lis() && lis().version ? lis().version() : 0);
  function timing(entry, src) {
    if (entry.timing && entry.timing.source === src && (src !== "listener" || entry.timing.v === listenV())) return entry.timing;
    // A piece only partly in the stream (cover < 1: its first chunks): its words are spread over the
    // duration the whole piece is expected to have, so the tint waits at the last word in (P6).
    const piece = entry.piece, cover = entry.cover > 0 && entry.cover < 1 ? entry.cover : 1, dur = Math.max(0.05, (entry.dur || (entry.end - entry.start) || 0) - (entry.tail || 0)) / cover;
    const shown = piece.parts.map((x) => wordsOf(x.text));
    const t = { source: src, parts: [], words: [], v: listenV() };
    const lens = piece.parts.map((x) => (x.speech || "").length + 1);
    const total = lens.reduce((a, b) => a + b, 0);
    let at = 0;
    lens.forEach((len) => { const end = at + dur * len / total; t.parts.push({ from: at, to: end }); at = end; });
    if (src !== "off") {
      let times = null;
      const spoken = src === "voice" ? entry.words : src === "listener" && lis() ? lis().timedFor(entry) : null;
      if (spoken && spoken.length) {
        times = align(shown.flat().map((w) => w.text), spoken, dur);
        // Partly in: the words after the last one heard or timed start after the sound in so far (P6).
        const real = dur * cover, last = spoken[spoken.length - 1][2];
        if (cover < 1 && dur > last && real > last) {
          const k = (dur - real) / (dur - last), map = (x) => real + (x - last) * k;
          times = times.map(([a, b]) => (a >= last - 1e-9 ? [map(a), map(b)] : [a, b]));
        }
        let n = 0;
        shown.forEach((ws, i) => { if (ws.length) t.parts[i] = { from: times[n][0], to: times[n + ws.length - 1][1] }; n += ws.length; });
        for (let i = 0; i < t.parts.length - 1; i++) t.parts[i].to = t.parts[i + 1].from;
        if (t.parts.length) t.parts[0].from = 0;
      }
      let n = 0;
      shown.forEach((ws, i) => {
        const span = times ? ws.map((w, q) => times[n + q]) : estimate(ws.map((w) => w.text), t.parts[i].from, t.parts[i].to);
        ws.forEach((w, q) => t.words.push({ part: i, i: q, from: span[q][0], to: span[q][1] }));
        n += ws.length;
      });
    }
    entry.timing = t;
    return t;
  }

  // { part, word, from }: from is when that word (or, with no word, the part) was due, in entry seconds.
  function at(t, sec) {
    let part = 0;
    for (let i = 1; i < t.parts.length; i++) if (sec >= t.parts[i].from) part = i;
    let word = -1, from = t.parts[part] ? t.parts[part].from : 0;
    for (const w of t.words) { if (w.part > part) break; if (w.part === part && sec >= w.from) { word = w.i; from = w.from; } }
    return { part, word, from };
  }

  g.VKWORDS = { align, estimate, timing, at, wordsOf, source };
})();

/* ==== src/play/queue.js ==== */
// queue.js (the Voice Kit's, from the Book reader's: VOICE-SYSTEM.md): the reading order inside a section's piece list (a
// chapter's in the reader, a text's in the kit), as pure functions on the list, for the player (Node runs them in the tests). QUEUE.indexOf(list, id); QUEUE.locate(list,
// para) gives { k, part } for the piece and part holding paragraph para (or the next piece after it);
// QUEUE.splitAt(list, k) puts a joined piece's parts in its place (the list changes; gives how many);
// QUEUE.start(list, para) is where Play from stopped begins: paragraph 0 starts at the title piece,
// any other paragraph at that paragraph alone (split out of its joined piece); QUEUE.step(list, k,
// part, d) moves one piece up or down from part `part` of piece k, splitting the piece left and the
// piece landed on so that each step is one paragraph, skipping pause pieces: gives the new k, or -1
// (before the start) or list.length (past the end) for the caller to cross into the next chapter;
// QUEUE.edge(list, d) is the first (d > 0) or last (d < 0) spoken piece, split to a single part.
// QUEUE.watchdogLimit(stats, chars): how long to wait for a piece before calling the voice stuck.
(function () {
  const indexOf = (list, id) => list.findIndex((p) => p.id === id);

  function locate(list, para) {
    for (let k = 0; k < list.length; k++) {
      const i = list[k].parts.findIndex((x) => x.para === para);
      if (i >= 0) return { k, part: i };
    }
    const after = list.findIndex((p) => p.parts[0].para > para);
    return after >= 0 ? { k: after, part: 0 } : list.length ? { k: list.length - 1, part: 0 } : null;
  }

  function splitAt(list, k) {
    const p = list[k];
    if (!p || p.parts.length < 2) return 1;
    const parts = globalThis.PIECES.split(p);
    list.splice(k, 1, ...parts);
    return parts.length;
  }

  function start(list, para) {
    if (!list.length) return -1;
    if (para <= 0 && list[0].title) return 0;
    const at = locate(list, para);
    if (!at) return -1;
    if (at.part > 0) { splitAt(list, at.k); return at.k + at.part; }
    return at.k;
  }

  // The piece at k as a single part (split when joined), then k adjusted to the part wanted.
  function single(list, k, part) {
    const n = splitAt(list, k);
    return k + Math.max(0, Math.min(n - 1, part));
  }

  function step(list, k, part, d) {
    if (!list.length) return d > 0 ? list.length : -1;
    k = single(list, k, part);
    let to = k + d;
    while (to >= 0 && to < list.length && list[to].pause) to += d;
    if (to < 0 || to >= list.length) return to < 0 ? -1 : list.length;
    return single(list, to, d < 0 ? Infinity : 0);
  }

  function edge(list, d) {
    let k = d > 0 ? 0 : list.length - 1;
    while (k >= 0 && k < list.length && list[k].pause) k += d;
    if (k < 0 || k >= list.length) return -1;
    return single(list, k, d < 0 ? Infinity : 0);
  }

  // The same moves when some pieces are better left whole (2026-11-17): keep(piece) true = its sound is already made
  // (player.js: the sound store), so splitting it would throw that sound away (new pieces, new ids, asked of the voice
  // again: Jon's log of 2026-11-17, offline). A kept joined piece is moved through part by part instead; the player
  // starts its sound at that part. Each gives { k, part } (k -1 / list.length: past the edge, for the caller).
  const kept = (list, k, keep) => !!(keep && list[k] && list[k].parts.length > 1 && keep(list[k]));
  function at2(list, k, part, keep) {
    if (kept(list, k, keep)) return { k, part: Math.max(0, Math.min(list[k].parts.length - 1, part)) };
    return { k: single(list, k, part), part: 0 };
  }
  function move(list, k, part, d, keep) {
    if (!list.length) return { k: d > 0 ? list.length : -1, part: 0 };
    const here = at2(list, k, part, keep);
    k = here.k;
    if (kept(list, k, keep) && here.part + d >= 0 && here.part + d < list[k].parts.length) return { k, part: here.part + d };
    let to = k + d;
    while (to >= 0 && to < list.length && list[to].pause) to += d;
    if (to < 0 || to >= list.length) return { k: to < 0 ? -1 : list.length, part: 0 };
    return at2(list, to, d < 0 ? Infinity : 0, keep);
  }
  function edge2(list, d, keep) {
    let k = d > 0 ? 0 : list.length - 1;
    while (k >= 0 && k < list.length && list[k].pause) k += d;
    if (k < 0 || k >= list.length) return { k: -1, part: 0 };
    return at2(list, k, d < 0 ? Infinity : 0, keep);
  }
  function start2(list, para, keep) {
    if (!list.length) return { k: -1, part: 0 };
    if (para <= 0 && list[0].title) return { k: 0, part: 0 };
    const a = locate(list, para);
    if (!a) return { k: -1, part: 0 };
    if (a.part === 0) return { k: a.k, part: 0 };      // it starts there anyway: whole, so its finished sound is used
    return at2(list, a.k, a.part, keep);
  }
  // A tap on a paragraph: { k, part } of it, the piece split only when its sound is not kept.
  function place(list, para, keep) {
    const a = locate(list, para);
    return a ? at2(list, a.k, a.part, keep) : null;
  }

  // Generous until three pieces have shown how fast the voice is; then ten times its usual time for
  // this many characters, never under 12 s. stats: { pieces, chars, synthMs }.
  function watchdogLimit(stats, chars) {
    if (!stats || stats.pieces < 3 || !stats.chars) return 45000 + chars * 300;
    return Math.max(12000, Math.round((stats.synthMs / stats.chars) * chars * 10) + 6000);
  }

  globalThis.QUEUE = { indexOf, locate, splitAt, start, step, edge, move, edge2, start2, place, watchdogLimit };
})();

/* ==== src/play/mp3.js ==== */
// mp3.js (the Voice Kit's, from the Book reader's: VOICE-SYSTEM.md): pieces to MP3 for the stream, in a worker so the page stays fluid. The encoder (lamejs, an
// exact pinned version) is a library like the voices' (models.js): got on the first Play, never
// before, through MODELS.ensure (the store, else the web, else Voice_data.zip when offline: a file
// neither can give fails `cannot` with its name, and the player stops with it), then imported from the
// store by a classic blob worker (importLib: dynamic import() of a blob, since a module worker made
// from a blob fails silently on file:// pages). MP3.FILE is its { url, size } for Voice_data.zip.
// MP3.load() starts the worker and resolves when the library is in; MP3.encode(audio, sampleRate) gives
// a Uint8Array of MP3 frames (mono, 64 kbps; the samples are soft-limited above 0.8 so a rare peak
// cannot clip); MP3.stop() ends the worker (the next load starts a fresh one).
(function () {
  const LIB = "https://cdn.jsdelivr.net/npm/@breezystack/lamejs@1.2.7/+esm";
  const FILE = { url: LIB, size: 169304 };
  const KBPS = 64;
  const WORKER = () => `${globalThis.MODELS ? MODELS.WORKER : "const importLib = (u) => import(u);"}
    let lame = null, loading = null;
    const load = () => loading || (loading = importLib(${JSON.stringify(LIB)}).then((m) => { lame = m.default || m; }));
    onmessage = async (e) => {
      const { id, audio, rate, kbps } = e.data;
      try {
        await load();
        if (id === "load") { postMessage({ id, ok: true }); return; }
        const pcm = new Int16Array(audio.length);
        for (let i = 0; i < audio.length; i++) {
          let s = audio[i] || 0;
          const m = s < 0 ? -s : s;
          if (m > 0.8) s = (s < 0 ? -1 : 1) * (0.8 + 0.2 * Math.tanh((m - 0.8) / 0.2));
          pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }
        const enc = new lame.Mp3Encoder(1, rate, kbps);
        const parts = [];
        let total = 0;
        for (let o = 0; o < pcm.length; o += 1152) {
          const b = enc.encodeBuffer(pcm.subarray(o, Math.min(pcm.length, o + 1152)));
          if (b.length) { parts.push(b); total += b.length; }
        }
        const tail = enc.flush();
        if (tail.length) { parts.push(tail); total += tail.length; }
        const out = new Uint8Array(total);
        let off = 0;
        for (const p of parts) { out.set(p, off); off += p.length; }
        postMessage({ id, mp3: out }, [out.buffer]);
      } catch (err) { postMessage({ id, error: String((err && err.message) || err) }); }
    };`;

  let worker = null, loaded = null, ready = false, next = 0;
  const waiting = new Map();      // id -> { res, rej }

  function start() {
    if (worker) return;
    const url = URL.createObjectURL(new Blob([WORKER()], { type: "text/javascript" }));
    worker = new Worker(url, { name: "mp3" });
    URL.revokeObjectURL(url);
    if (globalThis.MODELS && MODELS.track) MODELS.track(worker);
    worker.onmessage = (e) => {
      const w = waiting.get(e.data.id);
      if (!w) return;
      waiting.delete(e.data.id);
      if (e.data.error) w.rej(new Error("MP3 encoding failed: " + e.data.error)); else w.res(e.data.mp3 || e.data.ok);
    };
    worker.onerror = (e) => { const err = new Error("the MP3 worker failed: " + (e.message || "unknown error")); for (const w of waiting.values()) w.rej(err); waiting.clear(); stop(); };
  }

  function ask(id, msg, transfer) {
    return new Promise((res, rej) => { waiting.set(id, { res, rej }); worker.postMessage(msg, transfer || []); });
  }

  // Resolves once the library is in (the fetch is logged with its time); rejects when it cannot be
  // got (offline without it, or the address gone: `cannot` when the store rule says why), and a later
  // load tries again.
  function load() {
    if (loaded) return loaded;
    const t0 = performance.now();
    if (globalThis.MODELS) MODELS.need("MP3 encoder", [FILE]);
    loaded = (globalThis.MODELS ? MODELS.ensure([FILE]) : Promise.resolve())
      .then(() => { start(); return ask("load", { id: "load" }); })
      .then(() => { ready = true; log("worker", `MP3 encoder ready in ${((performance.now() - t0) / 1000).toFixed(1)} s (${LIB})`); },
        (e) => { loaded = null; stop(); throw Object.assign(new Error(e.cannot ? `The MP3 encoder (for background playback): ${e.message}` : `The MP3 encoder could not be loaded from ${LIB}: ${e.message}`), { cannot: !!e.cannot }); });
    return loaded;
  }

  function encode(audio, sampleRate) {
    if (!worker) start();
    const copy = audio.slice();          // the caller keeps its samples; the worker gets its own
    return ask(++next, { id: next, audio: copy, rate: sampleRate, kbps: KBPS }, [copy.buffer]);
  }

  function stop() {
    if (worker) { worker.terminate(); worker = null; }
    loaded = null; ready = false;
    const err = new Error("the MP3 encoder was stopped");
    for (const w of waiting.values()) w.rej(err);
    waiting.clear();
  }

  globalThis.MP3 = { LIB, FILE, KBPS, load, encode, stop, get ready() { return ready; } };
})();

/* ==== src/play/stream.js ==== */
// stream.js (the Voice Kit's, from the Book reader's: VOICE-SYSTEM.md): the sound path. ONE <audio> element (the page's
// own, given with STREAM.use(element), or one the kit makes at the first Play: #vk-audio, hidden) and, while a reading lasts, ONE MediaSource
// ("audio/mpeg") that pieces are encoded to MP3 (mp3.js) and appended to: that is what keeps Android
// playing with the screen off. The source is never swapped while reading; a jump seeks inside the
// stream when the piece is buffered, else parks at the end of the buffer and waits for the piece to
// be appended there (a new "run": only entries of the current run are ever sought); a chapter change
// keeps appending; a piece made in chunks is appended chunk by chunk, its entry growing (step 5c);
// as much sound is held ahead as the player's Read ahead asks (player.js) and KEEP_BEHIND_SEC behind. A
// browser with no room for more refuses an append with QuotaExceededError (the stream's buffer full) or
// e.room (a clip it cannot keep): the player holds its read-ahead there and says so. Without
// MediaSource, or with Background playback off, mode "clips": each piece plays from its own WAV blob
// URL, one after another, through the same interface. The timeline: entries { id, piece, ch, start,
// end, dur, words, run }, in stream seconds. Events (STREAM.on): "time" (entry, seconds into it, at
// each timeupdate and every 100 ms while playing), "waiting" (the sound ran out), "playing",
// "ended" (after finish()), "blocked" (play() refused), "outside" ("pause" / "play" from the system).
(function () {
  const KEEP_BEHIND_SEC = 60;
  // LEAD: the samples of silence each MP3 piece starts with: LAME's encoder delay (576) + the decoder's (529),
  // measured 1106 (test/timing.mjs). It is taken off the word times (player.js entry.lead). The END of each piece
  // is padded too (its last frame filled out: 50-70 ms, different per piece) and that is NOT compensated, on
  // purpose: every piece's start is anchored to the buffer's measured end when it goes in, so the padding never
  // moves a word, and the sum of the PCM lengths (which drifts by it: -1.7 s after 30 pieces) is used nowhere.
  // Never trim the audio to "fix" that drift: it would cut real sound (pc-relay\external-input.md §3.3).
  const LEAD = 1105;
  // CUT (2026-12-22, joins without a gap): the browser itself can leave out what the encoder added. Each piece goes in with a window (appendWindowStart / End:
  // from the end of the sound before it, as long as its own samples) and moved back by CUT samples (timestampOffset): the 576 of LAME's delay and one; the
  // decoder's 529 Chrome takes off itself. Then the next piece's first sample stands right after this one's last: 0 ms instead of 48 to 64 (measured
  // with tones, test/join.test.mjs). A browser that does not keep to the window (the buffer's end says so) goes on the old way, with LEAD.
  const CUT = 577;
  // The element: made (or taken) at the first Play, never at page load (the kit's rule: nothing before Play). Its events are
  // wired once (wire, below).
  let audio = null;
  function el() {
    if (audio) return audio;
    let a = document.getElementById("vk-audio");
    if (!a) { a = document.createElement("audio"); a.id = "vk-audio"; a.preload = "auto"; a.setAttribute("playsinline", ""); a.hidden = true; document.body.appendChild(a); }
    use(a);
    return audio;
  }
  function use(a) {
    if (!a || a === audio) return;
    audio = a;
    try { audio.preservesPitch = true; } catch (e) {}
    wire(audio);
  }
  const setting = (k) => (globalThis.VKPLAY && VKPLAY.get ? VKPLAY.get(k) : undefined);
  const S = { mode: "", open: false, ms: null, sb: null, url: null, entries: [], run: 0, parked: false, parkAt: null, cur: null, last: null,
    playing: false, started: false, finished: false, appended: 0, busy: "", opens: 0, openTimer: 0 };
  const hooks = { openMs: 0, keepBehind: 0 };       // the tests: a shorter open timeout, a shorter clips keep-behind
  const firstLine = (s) => String(s || "").split("\n")[0];
  const handlers = {};
  const on = (ev, fn) => { (handlers[ev] = handlers[ev] || []).push(fn); };
  const emit = (ev, a, b) => { for (const fn of handlers[ev] || []) { try { fn(a, b); } catch (e) { log("error", `stream listener (${ev})`, e); } } };

  const supported = () => typeof MediaSource !== "undefined" && !!MediaSource && typeof MediaSource.isTypeSupported === "function" && MediaSource.isTypeSupported("audio/mpeg");
  const bufferedEnd = () => (S.sb && S.sb.buffered.length ? S.sb.buffered.end(S.sb.buffered.length - 1) : 0);
  function isBuffered(t) {
    const b = S.sb && S.sb.buffered;
    if (!b) return false;
    for (let n = 0; n < b.length; n++) if (t >= b.start(n) && t <= b.end(n)) return true;
    return false;
  }

  // Speed and volume from the settings; pitch preserved.
  function apply() {
    if (!audio) return;
    const speed = Math.max(0.25, Math.min(4, Number(setting("speed")) || 1));
    audio.defaultPlaybackRate = speed;
    audio.playbackRate = speed;
    const vol = Number(setting("volume"));
    audio.volume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 1));
  }

  // Open for a new reading. wantStream: the Background playback setting. Gives the mode. No fallbacks
  // (P5): with Background playback on, a stream that cannot open throws (e.noStream) with the reason
  // and what to do; clips only when the setting is off. Each open has a token (P16): an older open
  // still waiting for "sourceopen" when a newer one began gives up quietly and touches nothing.
  const noStream = (why) => `Background playback could not start: ${why}. Turn off Keep reading with the screen off (Settings → Reading) to play piece by piece.`;
  async function open(wantStream) {
    el();
    close();
    const my = ++S.opens;
    S.open = true;
    T.frames = 0;
    S.run++;
    S.mode = "clips";
    apply();
    if (wantStream && !supported()) { close(); throw Object.assign(new Error(noStream("this browser has no MediaSource for MP3 sound")), { noStream: true }); }
    if (wantStream) {
      try {
        await MP3.load();
        if (my !== S.opens) throw Object.assign(new Error("a newer reading opened the stream"), { stale: true });
        const ms = new MediaSource();
        S.ms = ms;
        S.url = URL.createObjectURL(ms);
        audio.src = S.url;
        const sb = await new Promise((res, rej) => {
          S.openTimer = setTimeout(() => rej(new Error("the audio stream did not open in 8 s")), hooks.openMs || 8000);
          ms.addEventListener("sourceopen", () => { clearTimeout(S.openTimer); try { res(ms.addSourceBuffer("audio/mpeg")); } catch (e) { rej(e); } }, { once: true });
        });
        if (my !== S.opens) throw Object.assign(new Error("a newer reading opened the stream"), { stale: true });
        S.sb = sb;
        S.mode = "stream";
      } catch (e) {
        if (my !== S.opens) throw Object.assign(new Error("a newer reading opened the stream"), { stale: true });   // the newer open owns the element now
        close();
        throw Object.assign(new Error(noStream(firstLine(e.message))), { noStream: true });
      }
    }
    log("playback", `sound path: ${S.mode === "stream" ? "one MP3 stream (MediaSource)" : "one clip per piece (Background playback is off)"}`);
    return S.mode;
  }

  // offs: where each chunk starts in the entry, in seconds (chunk index -> offset; the listener's word times use it).
  // cover: the share of the piece's speech in the sound so far (1 = all; highlight.js, P6).
  // hold: a placeholder of the player's (other languages, 2026-12-20): "device" (the stream waits there while the device's
  // own voice says the piece) or "skip" (a piece not read); "" for sound.
  const entryOf = (item, start, end, run) => {
    const offs = item.offs ? item.offs.slice() : [];
    if (!item.offs) offs[item.chunk || 0] = 0;
    return { id: item.id, piece: item.piece, ch: item.ch, start, end, dur: item.dur, tail: item.tail || 0, words: item.words || null, run, url: item.url || null, offs, cover: item.cover || 1, hold: item.hold || "" };
  };

  // Add a piece's sound at the end of the timeline. item: { id, piece, ch, dur, sampleRate, words,
  // audio (Float32Array) or mp3 / url from an earlier append }; item.mp3 (stream) or item.url (clips)
  // is filled in so the caller can keep that instead of the samples. Gives the entry.
  async function append(item) {
    if (!S.open) throw new Error("the stream is closed");
    const run = S.run;
    if (S.mode === "stream") {
      S.busy = `encoding ${item.id}`;
      try {
        if (!item.mp3) item.mp3 = await MP3.encode(item.audio, item.sampleRate);
        if (!S.open || !S.sb) throw new Error("the stream closed while a piece was being encoded");
        await trim();
      } finally { S.busy = ""; }
      const sb = S.sb;
      const start = bufferedEnd(), cut = S.cuts !== false && item.dur > 0;
      S.busy = `appending ${item.id}`;
      if (cut) { try { sb.appendWindowEnd = Infinity; sb.appendWindowStart = start; sb.appendWindowEnd = start + item.dur; sb.timestampOffset = start - CUT / item.sampleRate; } catch (e) { cutsOff(sb, firstLine(e.message)); } }
      try {
        await new Promise((res, rej) => {
          const done = () => { off(); res(); };
          const bad = () => { off(); rej(new Error("the browser refused the sound data")); };
          const off = () => { sb.removeEventListener("updateend", done); sb.removeEventListener("error", bad); };
          sb.addEventListener("updateend", done);
          sb.addEventListener("error", bad);
          try { sb.appendBuffer(item.mp3); } catch (e) { off(); rej(e); }
        });
      } finally { S.busy = ""; }
      const exact = cut && S.cuts !== false;
      if (exact && Math.abs(bufferedEnd() - start - item.dur) > 0.06) cutsOff(sb, `${(bufferedEnd() - start).toFixed(3)} s in the buffer for ${item.dur.toFixed(3)} s of sound`);
      const prev = S.entries[S.entries.length - 1];
      // A later chunk of a piece (item.chunk > 0) whose entry is still at the end of the buffer extends
      // that entry: its word times are shifted by where its own MP3 segment starts (every segment has
      // the same lead, so the one lead taken off below still holds).
      if (item.chunk > 0 && prev && prev.id === item.id && prev.run === run && Math.abs(prev.end - start) < 0.05) {
        prev.end = bufferedEnd(); prev.dur += item.dur; prev.tail = item.tail || 0; prev.chunks++; prev.timing = null; prev.cover = item.cover || 1;
        prev.offs[item.chunk] = start - prev.start;
        if (item.words) { const off = start - prev.start; prev.words = (prev.words || []).concat(item.words.map((w) => [w[0], off + w[1], off + w[2]])); }
        if (run === S.run) S.appended += prev.end - start;
        return prev;
      }
      const e = entryOf(item, start, bufferedEnd(), run);
      // Inside the piece the sound starts LEAD samples after its first frame (LAME's 576-sample encoder
      // delay plus the 529 of the decoder; no LAME tag tells the browser to skip them), and the last
      // frame is padded, so each piece's frames run about 50-90 ms longer than its PCM. The start is
      // anchored to the buffer (above) and the lead is taken off the word times (player.js).
      e.lead = exact ? 0 : LEAD / item.sampleRate;    // (cut by the browser: the sound starts at the entry's start)
      e.chunks = 1;
      S.entries.push(e);
      if (run !== S.run) {         // a jump came while this piece went in: it belongs to the reading that was left; wait on at the end
        if (S.parked) { try { audio.currentTime = bufferedEnd(); } catch (x) {} }
        return e;
      }
      S.appended += e.end - e.start;
      if (S.parked) { const off = parkOff(item.id); S.parked = false; S.cur = e; try { audio.currentTime = off ? start + e.lead + off : start + 0.02; } catch (x) {} if (S.playing) play(); }
      return e;
    }
    if (!item.url) {
      // A browser out of room for clips makes the Blob anyway and fails only when it is read (or cannot make the
      // samples' copy at all): its first bytes are read back here, so the player hears "no room" now, not a dead
      // clip minutes later.
      let blob;
      try { blob = new Blob([wav(item.audio, item.sampleRate)], { type: "audio/wav" }); await blob.slice(0, 12).arrayBuffer(); }
      catch (e) { throw Object.assign(new Error(`the browser could not keep more sound (${firstLine((e && e.message) || e)})`), { room: true }); }
      if (!S.open) throw new Error("the stream is closed");
      item.url = URL.createObjectURL(blob);
    }
    const prev = S.entries[S.entries.length - 1];
    const start = prev ? prev.end : 0;
    const e = entryOf(item, start, start + item.dur, run);
    S.entries.push(e);
    S.appended += item.dur;
    if (run === S.run && S.parked) load(e, parkOff(item.id));
    return e;
  }

  // The sound from this piece on is taken out again: it has not been heard, and other sound comes in its place (player.js recast). False: it is too near, or not there.
  async function cutAt(id) {
    const e = S.entries.find((x) => x.id === id && x.run === S.run); if (!S.open || !e || e === S.cur) return false;
    if (S.mode === "stream") {
      const sb = S.sb; if (!sb || e.start < audio.currentTime + 0.4) return false;
      while (sb.updating) { await new Promise((r) => sb.addEventListener("updateend", r, { once: true })); if (S.sb !== sb) return false; }
      try { sb.appendWindowEnd = Infinity; sb.appendWindowStart = 0; } catch (x) {}
      await new Promise((r) => { sb.addEventListener("updateend", r, { once: true }); try { sb.remove(e.start, Infinity); } catch (x) { r(); } }); if (S.sb !== sb) return false;
    }
    const at = S.entries.indexOf(e); S.entries = S.entries.filter((x, i) => i < at || x.run !== S.run); S.finished = false; return true;
  }

  // The windows are not kept to here: from now on as before (every piece with the encoder's silence, its lead taken off the word times).
  function cutsOff(sb, why) {
    S.cuts = false;
    log("playback", `pieces are joined the old way, with the encoder's 50 ms between them (${why})`);
    try { sb.appendWindowEnd = Infinity; sb.appendWindowStart = 0; } catch (e) {}
  }

  // Drop the sound played more than KEEP_BEHIND_SEC ago.
  async function trim() {
    const sb = S.sb;
    if (!sb || !sb.buffered.length || sb.updating) return;
    const cut = audio.currentTime - KEEP_BEHIND_SEC;
    if (cut <= sb.buffered.start(0) + 1) return;
    await new Promise((res) => { sb.addEventListener("updateend", res, { once: true }); try { sb.remove(0, cut); } catch (e) { res(); } });
    S.entries = S.entries.filter((e) => e.end > cut);
  }

  // Clips: play this entry's blob. Entries ended more than KEEP_BEHIND_SEC before it go, as the stream
  // trims its buffer: "dropped" tells the player, which owns the blob URLs, to let their sound go (P3).
  // The offset (s) the park was for, when this piece is the one it waits for (a part of a joined piece: 2026-11-17).
  function parkOff(id) { const a = S.parkAt; S.parkAt = null; return a && a.id === id ? Number(a.off) || 0 : 0; }
  function load(e, off) {
    const keep = hooks.keepBehind || KEEP_BEHIND_SEC;
    const gone = S.entries.filter((x) => x !== e && x.end < e.start - keep);
    if (gone.length) { S.entries = S.entries.filter((x) => !gone.includes(x)); for (const x of gone) emit("dropped", x); }
    S.cur = e; S.last = e; S.parked = false; e.out = true;
    audio.src = e.url;
    apply();
    if (off > 0) audio.addEventListener("loadedmetadata", () => { try { if (S.cur === e) audio.currentTime = off; } catch (x) {} }, { once: true });
    if (S.playing) audio.play().then(() => { S.started = true; }, blocked);
  }
  function blocked(e) {
    if (e && e.name === "AbortError") return;        // our own pause or close came first: not a refusal
    S.playing = false;
    log("playback", `play() was refused: ${e && e.message}`);
    emit("blocked", e);
  }

  // Clips that went in before anything was played (behind Showtime's curtain): the first of them, not heard yet. (2026-12-22: they counted as nothing, so the curtain never opened, or the reading
  // was "finished" before its first word.)
  const unheard = () => (S.mode === "clips" && !S.cur ? S.entries.find((e) => e.run === S.run && !e.out) : null) || null;
  function play() {
    if (!audio) return;
    S.playing = true;
    timer(true);
    if (S.mode === "clips" && !S.cur && !S.parkAt && unheard()) { load(unheard(), 0); return; }
    if (S.mode === "clips" && !S.cur) { S.parked = true; return; }   // the next entry (or the one asked for) starts it
    audio.play().then(() => { S.started = true; }, blocked);
  }
  function pause() { S.playing = false; timer(false); if (audio) audio.pause(); }

  // The player let a piece's sound go (its blob URL revoked): its entries can no longer be played (P3).
  function forget(id) { S.entries = S.entries.filter((x) => x.id !== id || x === S.cur); }

  // Jump to a piece already in the current run, `off` seconds into its sound (0: its start). True when it could be
  // played from.
  function seek(id, off = 0) {
    const e = S.entries.find((x) => x.id === id && x.run === S.run);
    if (!e) return false;
    if (S.mode === "stream") {
      const t = off > 0 ? e.start + (e.lead || 0) + off : e.start + 0.02;
      if (off > 0 && t >= e.end - 0.05) return false;
      if (!isBuffered(e.start + 0.05) || !isBuffered(t)) return false;
      S.parked = false; S.parkAt = null; S.cur = e;
      try { audio.currentTime = t; } catch (x) { return false; }
      if (S.playing) play();
    } else load(e, off);
    return true;
  }

  // Jump to a piece not in the stream: a new run; wait at the end of the buffer for its first piece
  // (a finished stream opens again when that piece is appended: more is coming).
  function park(at) {
    S.run++;
    S.parked = true;
    S.parkAt = at && at.off > 0 ? { id: at.id, off: at.off } : null;   // where in that piece to start (a part of a joined piece)
    S.finished = false;
    S.cur = null;
    if (S.mode === "stream") { try { audio.currentTime = Math.max(audio.currentTime, bufferedEnd()); } catch (x) {} }
    else audio.pause();
  }

  // Nothing more will come: the end of the book, or the chapter with Continue off.
  function finish() {
    S.finished = true;
    if (S.mode === "stream") {
      const ms = S.ms, sb = S.sb;
      if (!ms || ms.readyState !== "open") return;
      const end = () => { try { if (ms.readyState === "open") ms.endOfStream(); } catch (e) {} };
      if (sb && sb.updating) sb.addEventListener("updateend", end, { once: true }); else end();
    } else if (!S.cur && !unheard()) emit("ended");
  }

  // Stop: everything goes; the element is left empty. (Blob URLs belong to the caller.)
  function close() {
    clearTimeout(S.openTimer);
    S.playing = false;
    timer(false);
    if (T.raf) { cancelAnimationFrame(T.raf); T.raf = 0; }
    if (audio) audio.pause();
    if (S.ms && S.ms.readyState === "open") { try { S.ms.endOfStream(); } catch (e) {} }
    S.ms = null; S.sb = null;
    if (S.url) { URL.revokeObjectURL(S.url); S.url = null; }
    if (audio && audio.getAttribute("src")) { audio.removeAttribute("src"); audio.load(); }
    S.entries = []; S.cur = null; S.last = null; S.parkAt = null;
    S.open = false; S.parked = false; S.started = false; S.finished = false; S.appended = 0; S.mode = "";
  }

  // ---- The clock ---------------------------------------------------------------------------------
  // audio.currentTime as the browser gives it, watched: the median gap between its changes is measured
  // (clock.gap); when the updates are coarse (over 50 ms apart) the time between them is filled in
  // with performance.now(), never past one gap; a clock that stops while the sound should be playing
  // is logged (type timing), and the jump when it moves again.
  const clock = { ct: -1, at: 0, gap: 0, gaps: [], stalled: false, stallAt: 0 };
  function readClock() {
    if (!audio) return 0;
    const now = performance.now(), ct = audio.currentTime;
    if (ct !== clock.ct) {
      if (clock.ct >= 0 && ct > clock.ct && ct - clock.ct < 1 && clock.at) {
        clock.gaps.push(now - clock.at);
        if (clock.gaps.length > 9) clock.gaps.shift();        // a short window: a change of step shows within a second
        const s = clock.gaps.slice().sort((a, b) => a - b);
        clock.gap = s[s.length >> 1];
      }
      if (clock.stalled) { log("timing", `the audio clock moved again after ${Math.round(now - clock.stallAt)} ms stopped at ${clock.ct.toFixed(2)} s: now ${ct.toFixed(2)} s (a jump of ${Math.round((ct - clock.ct) * 1000)} ms)`); clock.stalled = false; }
      clock.ct = ct; clock.at = now;
      return ct;
    }
    if (!(S.playing && S.started && !audio.paused && !audio.ended && !S.parked)) return ct;
    const since = now - clock.at;
    if (since > 400 && !clock.stalled) { clock.stalled = true; clock.stallAt = clock.at; log("timing", `the audio clock has not moved for ${Math.round(since)} ms at ${ct.toFixed(2)} s (${audio.readyState < 3 ? "the sound is not ready: buffering" : "the sound should be playing"}; ${globalThis.VKPLAY && VKPLAY.activity ? VKPLAY.activity() : ""})`); }
    return clock.gap > 50 ? ct + Math.min(since, clock.gap) / 1000 * (audio.playbackRate || 1) : ct;
  }
  const time = () => (S.mode === "stream" ? readClock() : S.cur ? S.cur.start + audio.currentTime : S.last ? S.last.end : 0);
  function entryAt(t) {
    if (S.mode !== "stream") return S.cur;
    const es = S.entries;
    for (let n = es.length - 1; n >= 0; n--) if (es[n].run === S.run && t >= es[n].start - 0.02 && t < es[n].end) return es[n];
    return null;
  }
  // Seconds of sound ready beyond the playhead.
  function ahead() {
    if (S.mode === "stream") return S.parked ? 0 : Math.max(0, bufferedEnd() - audio.currentTime);
    if (!S.cur) { if (S.parked || !unheard()) return 0; let s = 0; for (const e of S.entries) if (e.run === S.run && !e.out) s += e.dur; return s; }
    let s = Math.max(0, S.cur.dur - audio.currentTime);
    for (let n = S.entries.indexOf(S.cur) + 1; n < S.entries.length && S.entries[n].run === S.run; n++) s += S.entries[n].dur;
    return s;
  }

  // ---- The tick ----------------------------------------------------------------------------------
  // "time" is emitted every animation frame while the sound plays and the page is visible (the
  // word tint moves with the frames), on timeupdate, and from a 100 ms timer that also restarts the
  // frames. A gap over 100 ms between ticks means the tint froze: the first is logged at once with
  // what the player was doing (type timing), then a summary every 10 s while they go on.
  // Job 3 (research/animation-audit PLAN.md): the frame loop runs only when a word tint can show:
  // wantFrames(false) (word timing Off, C1) stops it, and it stops by itself while parked or while the
  // sound is buffering (C2: the clock stands still); the 100 ms timer and the `playing` event start it
  // again. Without frames the ticks are the 100 ms timer and timeupdate (paragraph marks, the saved spot,
  // the notification title need no more), and the tick gaps are not logged (they would always be near
  // 100 ms; page freezes stay covered by the long-task observer and the heartbeat). T.frames counts
  // the frame callbacks of this reading (the Stop summary, M1). The 100 ms timer runs only while
  // playing (C6).
  const T = { last: 0, why: "", n: 0, max: 0, since: 0, raf: 0, want: true, frames: 0, live: false, timer: 0 };
  const loopLive = () => T.want && !S.parked && audio.readyState >= 3;
  function tick(why) {
    if (!S.open) return;
    const now = performance.now(), live = loopLive();
    if (T.last && T.live && live && S.playing && !audio.paused && document.visibilityState !== "hidden") {
      const gap = now - T.last;
      if (gap > 100) {
        T.n++; T.max = Math.max(T.max, gap);
        const doing = globalThis.VKPLAY && VKPLAY.activity ? VKPLAY.activity() : "?";
        if (!T.since) { T.since = now; log("timing", `tint tick gap ${Math.round(gap)} ms (${T.why} → ${why}) while ${doing}`); }
        else if (now - T.since > 10000) { log("timing", `${T.n} tint tick gaps over 100 ms in the last ${Math.round((now - T.since) / 1000)} s, the longest ${Math.round(T.max)} ms; now ${doing}`); T.since = now; T.n = 0; T.max = 0; }
      }
    }
    T.last = now; T.why = why; T.live = live;
    const t = time(), e = entryAt(t);
    emit("time", e, e ? Math.max(0, t - e.start) : 0);
  }
  function frame() {
    T.raf = 0;
    if (!T.want || !S.open || !S.playing || audio.paused) return;
    T.frames++;
    tick("frame");
    if (S.parked || audio.readyState < 3) return;       // C2: waiting for sound; the timer or `playing` restarts the loop
    T.raf = requestAnimationFrame(frame);
  }
  const frames = () => { if (!T.raf && S.open && S.playing && !audio.paused && loopLive()) T.raf = requestAnimationFrame(frame); };
  function wantFrames(on) {
    T.want = !!on;
    if (!T.want && T.raf) { cancelAnimationFrame(T.raf); T.raf = 0; }
    if (T.want) frames();
  }
  function onTimer() {
    if (!S.open || !S.playing) { timer(false); return; }
    if (!audio.paused && document.visibilityState !== "hidden") { tick("timer"); frames(); }
  }
  function timer(on) {
    if (on && !T.timer) T.timer = setInterval(onTimer, 100);
    else if (!on && T.timer) { clearInterval(T.timer); T.timer = 0; }
  }
  const tickGap = () => (T.last ? performance.now() - T.last : 0);
  // The element's events (wired once, when it is made or given).
  function wire(audio) {
    audio.addEventListener("timeupdate", () => tick("timeupdate"));
    audio.addEventListener("playing", () => { frames(); timer(true); });
    audio.addEventListener("ended", () => {
      if (!S.open) return;
      if (S.mode === "stream") { if (S.finished && !S.parked) emit("ended"); return; }   // parked at the end of a finished stream: waiting, not over
      const n = S.entries[S.entries.indexOf(S.cur) + 1];
      S.cur = null;
      if (n && n.run === S.run) load(n);
      else if (S.finished) emit("ended");
      else { S.parked = true; emit("waiting"); }
    });
    audio.addEventListener("waiting", () => { if (S.open && S.playing && S.started && !S.parked && audio.currentTime > 0.5) emit("waiting"); });
    audio.addEventListener("playing", () => { S.started = true; emit("playing"); });
    // An emptied element (close, a failed open) is not an error of the reading.
    audio.addEventListener("error", () => { if (S.open && audio.getAttribute("src")) { const e = audio.error; log("error", `audio error${e ? ` (code ${e.code}): ${e.message}` : ""} at ${audio.currentTime.toFixed(1)} s`); emit("error", e); } });
    // Paused or started from outside the page (a call, another app, a headset button): the player
    // follows after a moment, so its own pauses (which clear S.playing first) are told apart.
    audio.addEventListener("pause", () => { if (S.open && S.playing && !audio.ended) setTimeout(() => { if (S.open && S.playing && audio.paused && !audio.ended && !(S.parked && S.mode === "clips")) { S.playing = false; emit("outside", "pause"); } }, 300); });   // parked in a stream is not paused by us: a pause then is from outside
    audio.addEventListener("play", () => { if (S.open && !S.playing) setTimeout(() => { if (S.open && !S.playing && !audio.paused) { S.playing = true; timer(true); frames(); emit("outside", "play"); } }, 300); });
  }

  // A 16-bit mono WAV of the samples (soft-limited the same way as the MP3).
  function wav(a, rate) {
    const n = a.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt "); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      let s = a[i] || 0;
      const m = s < 0 ? -s : s;
      if (m > 0.8) s = (s < 0 ? -1 : 1) * (0.8 + 0.2 * Math.tanh((m - 0.8) / 0.2));
      v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return buf;
  }

  globalThis.STREAM = {
    KEEP_BEHIND_SEC, LEAD, CUT, hooks, get cuts() { return S.cuts !== false; }, noStream, supported, use, open, append, play, pause, seek, forget, cutAt, park, finish, close, apply, on, time, entryAt, ahead, wav, tickGap, wantFrames,
    get clock() { return clock; }, get busy() { return S.busy || ""; },
    get frames() { return T.frames; }, get framesOn() { return T.want; }, get looping() { return !!T.raf; }, get timerOn() { return !!T.timer; },   // job 3: frame callbacks this reading, the C1 switch, the loop running now, the 100 ms timer
    get mode() { return S.mode; }, get isOpen() { return S.open; }, get parked() { return S.parked; }, get playing() { return S.playing; },
    get started() { return S.started; }, get entries() { return S.entries; }, get run() { return S.run; }, get appended() { return S.appended; },
    get element() { return el(); },
  };
})();

/* ==== src/play/soundstore.js ==== */
// soundstore.js (the Voice Kit's, from the Book reader's: VOICE-SYSTEM.md; each app its own IndexedDB, "<app key>-sound",
// the reader's "br1-sound"): the sound already made, kept while it can still be used (Jon, 2026-11-17: "this kind of thing needs
// to be processed locally and not be internet dependent"). Every piece whose sound was made (on the PC or on this
// device) and went into the stream is kept here as its MP3 chunks (or, in clips mode, its WAV blob URL), keyed by
// what makes the sound: the voice key (player.js soundKey(): the engine, the voice, its place, Talking speed / pace,
// the PC's resolved voice), the book, the piece's id (chapter, paragraphs, spans) and its spoken text (a hash): a text
// rule that changes one paragraph's speech misses only that paragraph's record. Playback speed is not in the key.
// Memory first, with a cap that fits the device (CAP: phones modest); the record farthest from the reading place goes
// first (another book or voice before anything of this one). Nothing here is dropped because a connection failed.
// IndexedDB `br1-sound` keeps the stream records of the chapters around the reading place (the current chapter, one
// before, two after; this voice and book only) so a reload (a tab Android discarded) can still play them offline;
// warm(sk, book, ch) reads one chapter's records into memory (the player waits for it at most WARM_MS).
// The player owns the reading; the store only says what it has: get(sk, book, piece), has(...), put(...), the made
// marks (flags), and inUse (a clip URL the player still plays is never revoked here).
(function () {
  const PHONE = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (Number(navigator.deviceMemory) > 0 && Number(navigator.deviceMemory) <= 4);
  const CAP = (PHONE ? 48 : 192) * 1024 * 1024;          // bytes in memory (64 kbps MP3: 48 MB is about 100 minutes)
  const DB_CAP = (PHONE ? 40 : 160) * 1024 * 1024;       // bytes in IndexedDB
  const WARM_MS = 1500;
  const DB = () => (globalThis.VKPLAY && VKPLAY.appKey ? VKPLAY.appKey : globalThis.APP_KEY || "br1") + "-sound";   // looked up at the first use (the host is known by then)
  const hooks = { cap: 0, noDb: false };                // the tests: a smaller cap, no IndexedDB
  const mem = new Map();                                  // key -> rec
  let bytes = 0, near = null, inUse = () => false;        // near(rec) -> distance from the reading place (player.js)
  const warmed = new Set();                               // "sk|book|ch" read from IndexedDB this page life
  // The test pages keep nothing on disk unless a test asks (BR1_TEST.soundDb): one test's sound is never another's.
  const noDb = () => hooks.noDb || !!(globalThis.BR1_TEST && !BR1_TEST.soundDb);
  const stats = { hits: 0, puts: 0, evicted: 0, dbPuts: 0, dbLoaded: 0 };

  // A short hash of the spoken text (FNV-1a, 32 bits, plus the length).
  function hash(s) {
    s = String(s || "");
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(36) + "." + s.length;
  }
  const keyOf = (sk, book, id) => `${sk}|${book}|${id}`;
  const group = (sk, book, ch) => `${sk}|${book}|${ch}`;
  const persistable = (book) => !!book && !String(book).startsWith("quick");

  function get(sk, book, piece) {
    const r = mem.get(keyOf(sk, book, piece.id));
    if (!r) return null;
    if (r.h !== hash(piece.speech)) return null;          // the text changed (a text rule): not this piece's sound
    r.at = Date.now();
    stats.hits++;
    return r;
  }
  const peek = (sk, book, piece) => { const r = mem.get(keyOf(sk, book, piece.id)); return r && r.h === hash(piece.speech) ? r : null; };
  const has = (sk, book, piece) => { const r = mem.get(keyOf(sk, book, piece.id)); return !!r && r.h === hash(piece.speech); };
  const hasId = (sk, book, id) => mem.has(keyOf(sk, book, id));
  // rec: { ch, piece, chunks: [{ text, chars, mp3?, dur, words, sampleRate, peak, seed }], dur, url?, offs?, spans }
  function put(sk, book, rec) {
    const k = keyOf(sk, book, rec.piece.id), old = mem.get(k);
    if (old) { bytes -= old.bytes; if (old.url && old.url !== rec.url && !inUse(old.url)) URL.revokeObjectURL(old.url); }
    const r = { k, sk, book, ch: rec.ch, id: rec.piece.id, h: hash(rec.piece.speech), chunks: rec.chunks, dur: rec.dur, url: rec.url || null, offs: rec.offs || null, spans: rec.spans || null, at: Date.now(), bytes: 0 };
    r.bytes = r.chunks.reduce((s, c) => s + (c.mp3 ? c.mp3.byteLength : 0), 0) + (r.url ? Math.round(r.dur * 48000) : 0) + 200;
    mem.set(k, r);
    bytes += r.bytes;
    stats.puts++;
    trim();
    if (!r.url && persistable(book) && !noDb() && r.chunks.every((c) => c.mp3)) dbQueue(r);
    return r;
  }
  // Over the cap: the farthest from the reading place first (near() is the player's), then the oldest.
  function trim() {
    const cap = hooks.cap || CAP;
    if (bytes <= cap) return;
    const all = Array.from(mem.values()).map((r) => ({ r, d: near ? near(r) : 0 }));
    all.sort((a, b) => b.d - a.d || a.r.at - b.r.at);
    for (const { r, d } of all) {
      if (bytes <= cap * 0.9) break;
      if (d <= 0) continue;                               // ahead of the reading, or in the stream now: never
      if (r.url && inUse(r.url)) continue;
      drop(r);
    }
  }
  function drop(r) {
    mem.delete(r.k); bytes -= r.bytes; stats.evicted++;
    if (r.url && !inUse(r.url)) URL.revokeObjectURL(r.url);
  }
  // One piece's record out (the tests: PLAYER.unmake).
  const forget = (sk, book, id) => { const r = mem.get(keyOf(sk, book, id)); if (r) drop(r); };
  // A clip URL this store still keeps (the player then leaves it alone).
  const holds = (url) => { if (!url) return false; for (const r of mem.values()) if (r.url === url) return true; return false; };
  // Everything of another voice key or book goes from memory (not needed: they age out), so nothing here.
  function clear() { for (const r of Array.from(mem.values())) drop(r); warmed.clear(); }

  // ---- IndexedDB: the chapters around the reading place ---------------------------------------------------
  let dbp = null;
  function db() {
    if (noDb() || typeof indexedDB === "undefined") return Promise.reject(new Error("no IndexedDB"));
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const q = indexedDB.open(DB(), 1);
      q.onupgradeneeded = () => { const s = q.result.createObjectStore("pieces", { keyPath: "k" }); s.createIndex("g", "g"); };
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
      q.onblocked = () => rej(new Error("the sound store is blocked by another tab"));
    });
    dbp.catch(() => { dbp = null; });
    return dbp;
  }
  const pending = new Map();
  let since = 0, dbTimer = 0, place = null;                          // place: { sk, book, ch } the reading's chapter
  function dbQueue(r) {
    pending.set(r.k, r);
    if (!dbTimer) dbTimer = setTimeout(dbFlush, 1000);
  }
  async function dbFlush() {
    dbTimer = 0;
    const rs = Array.from(pending.values()); pending.clear();
    if (!rs.length) return;
    try {
      const d = await db();
      await new Promise((res, rej) => {
        const tx = d.transaction("pieces", "readwrite"), s = tx.objectStore("pieces");
        for (const r of rs) {
          if (place && (r.sk !== place.sk || r.book !== place.book || r.ch < place.ch - 1 || r.ch > place.ch + 2)) continue;
          s.put({ k: r.k, g: group(r.sk, r.book, r.ch), sk: r.sk, book: r.book, ch: r.ch, id: r.id, h: r.h, dur: r.dur, spans: r.spans, at: r.at, bytes: r.bytes,
            chunks: r.chunks.map((c) => ({ text: c.text, chars: c.chars, mp3: c.mp3, dur: c.dur, tail: c.tail || 0, words: c.words || null, sampleRate: c.sampleRate, peak: c.peak, seed: c.seed })) });
          stats.dbPuts++;
        }
        tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error("aborted"));
      });
      if ((since += rs.length) >= 60) { since = 0; setTimeout(dbPrune, 500); }   // a page that stays open for days keeps to the cap too
    } catch (e) { if (globalThis.log) log("pieces", `the sound store could not keep pieces on this device: ${(e && e.message) || e}`); }
  }
  // The chapters kept on disk follow the reading: another book, voice or a chapter out of [ch-1, ch+2] goes, and the
  // oldest go past DB_CAP.
  async function dbPrune() {
    if (!place) return;
    try {
      const d = await db();
      await new Promise((res, rej) => {
        const tx = d.transaction("pieces", "readwrite"), s = tx.objectStore("pieces"), keep = [];
        const q = s.openCursor();
        q.onsuccess = () => {
          const c = q.result;
          if (!c) {
            let total = keep.reduce((n, x) => n + x.bytes, 0);
            keep.sort((a, b) => a.at - b.at);
            for (const x of keep) { if (total <= DB_CAP) break; s.delete(x.k); total -= x.bytes; }
            return;
          }
          const v = c.value;
          if (v.sk !== place.sk || v.book !== place.book || v.ch < place.ch - 1 || v.ch > place.ch + 2) c.delete();
          else keep.push({ k: v.k, bytes: v.bytes || 0, at: v.at || 0 });
          c.continue();
        };
        tx.oncomplete = res; tx.onerror = () => rej(tx.error);
      });
    } catch (e) {}
  }
  // One chapter's records from disk into memory (once per page life per chapter and voice), at most WARM_MS. only: just the pieces whose id begins so (the
  // kit's apps keep all their texts as one "chapter": a two-line text used to bring up to 40 MB of other texts' sound into a phone's memory).
  function warm(sk, book, ch, only) {
    const g0 = group(sk, book, ch), g = g0 + (only ? "|" + only : "");
    if (!persistable(book) || warmed.has(g) || noDb()) return Promise.resolve(0);
    warmed.add(g);
    const p = db().then((d) => new Promise((res) => {
      const out = [];
      const tx = d.transaction("pieces", "readonly"), from = keyOf(sk, book, only || "");
      const q = only ? tx.objectStore("pieces").getAll(IDBKeyRange.bound(from, from + "\uffff")) : tx.objectStore("pieces").index("g").getAll(g0);
      q.onsuccess = () => { for (const v of q.result || []) out.push(v); };
      tx.oncomplete = () => res(out); tx.onerror = () => res(out);
    })).then((vs) => {
      let n = 0;
      for (const v of vs) {
        if (mem.has(v.k)) continue;
        const r = { k: v.k, sk: v.sk, book: v.book, ch: v.ch, id: v.id, h: v.h, chunks: v.chunks, dur: v.dur, url: null, offs: null, spans: v.spans, at: v.at, bytes: v.bytes || 0 };
        mem.set(v.k, r); bytes += r.bytes; n++;
      }
      stats.dbLoaded += n;
      if (n && globalThis.log) log("pieces", `${n} piece${n === 1 ? "" : "s"} of sound made earlier read back from this device's store (${globalThis.VKPLAY && VKPLAY.label ? VKPLAY.label(ch) : "part " + (ch + 1)})`);
      trim();
      return n;
    }, () => 0);
    return Promise.race([p, new Promise((r) => setTimeout(() => r(0), WARM_MS))]);
  }
  // The reading's chapter (the disk keeps the chapters around it).
  function at(sk, book, ch) {
    const was = place;
    place = { sk, book, ch };
    if (!was || was.sk !== sk || was.book !== book || was.ch !== ch) setTimeout(dbPrune, 2000);
  }

  globalThis.SOUNDSTORE = {
    hooks, stats, hash, get, peek, has, hasId, holds, put, forget, clear, warm, at,
    set near(f) { near = f; }, set inUse(f) { inUse = f; },
    get bytes() { return bytes; }, get keys() { return Array.from(mem.keys()); }, get count() { return mem.size; }, get cap() { return hooks.cap || CAP; },
    flush: dbFlush,
  };
})();

/* ==== src/play/keepalive.js ==== */
// keepalive.js (the Voice Kit's, from the Book reader's: VOICE-SYSTEM.md; the player is VKPLAY, its settings VKPLAY.get;
// the page's listeners are added by KEEPALIVE.arm(), which VKPLAY.use calls: nothing at page load): the keep-alive tone. A quiet tone (HZ at LEVEL: far below what an ear or an earphone
// makes anything of; Jon is testing 10 Hz) looping on its own <audio> element, so that Android keeps
// the tab playing and shows the lock-screen controls while reading, and so that a page whose voice is
// the device's own (the browser voices make no sound of their own) still has a media session. On
// while reading when "Keep-alive sound" is on; "...also while stopped or paused" keeps it going
// between reads (the browser plays nothing before a tap, so then it starts at the first tap). An
// outside pause of the tone alone while reading starts it again after a moment; an outside pause of
// the reading (a call, another app taking the sound; KEEPALIVE.outside from the player) HOLDS it quiet,
// idle setting or not, until the reader plays again or the page is tapped (BUG-20, job 4). KEEPALIVE.settle(why) after every player state change and
// settings save; KEEPALIVE.on / playing / element for the Debug view and the tests.
(function () {
  const HZ = 10, LEVEL = 0.003, RATE = 8000, LOOP_SEC = 12;   // 120 whole cycles: a seamless loop
  let el = null, on = false, waitingForTap = false, held = false, armed = false;
  const P = () => globalThis.VKPLAY || null, get = (k) => (P() && P().get ? P().get(k) : undefined);

  function element() {
    if (el) return el;
    const n = RATE * LOOP_SEC, a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = LEVEL * Math.sin(2 * Math.PI * HZ * i / RATE);
    el = new Audio(URL.createObjectURL(new Blob([STREAM.wav(a, RATE)], { type: "audio/wav" })));
    el.loop = true;
    el.preload = "auto";
    el.setAttribute("playsinline", "");
    el.addEventListener("pause", () => {
      if (!on) return;                                 // our own stop: on was cleared first
      on = false;
      held = true;
      const reading = !!P() && P().state === "playing";
      log("playback", `the keep-alive tone was paused from outside the page${reading ? "; it starts again in a moment if the reading goes on" : "; it stays quiet until the reader plays again or the page is tapped"}`);
      // Only the tone paused while the reading goes on: start it again. A call or another app pauses the
      // reading too (the player's outside pause): then it stays quiet (held), even with "Keep-alive also
      // while stopped or paused" on, so it never takes the sound back from the call (BUG-20).
      if (reading) setTimeout(() => { if (held && P() && P().state === "playing") { held = false; settle("after an outside pause"); } }, 1500);
      if (globalThis.MEDIA) MEDIA.update();
    });
    el.addEventListener("error", () => log("error", "keep-alive tone error" + (el.error ? ` (code ${el.error.code})` : "")));
    return el;
  }

  const wanted = () => !!P() && !!get("keepAlive") && (P().state === "playing" || !!get("keepAliveIdle"));

  function start(why) {
    const a = element();
    if (on && !a.paused) return;
    a.play().then(() => {
      waitingForTap = false;
      if (!on) { on = true; log("playback", `keep-alive tone on (${HZ} Hz${why ? ", " + why : ""})`); if (globalThis.MEDIA) MEDIA.update(); }
    }, (e) => {
      on = false;
      if (e && e.name === "AbortError") return;        // our own stop came first
      if (!waitingForTap) { waitingForTap = true; log("playback", `the keep-alive tone waits for a tap on the page (the browser plays no sound before one): ${e && e.message}`); }
    });
  }
  function stop() {
    if (!el) return;
    const was = on;
    on = false;
    if (!el.paused) el.pause();
    if (was) log("playback", "keep-alive tone off");
  }
  // Held after an outside pause: quiet until the reader itself plays again (Play, the lock screen or a
  // headset button) or the page is tapped.
  function settle(why) {
    if (!P()) return;
    arm();
    if (held && P().state === "playing") release("the reader plays again");
    if (held) { stop(); return; }
    if (wanted()) start(why); else stop();
  }
  function release(why) { if (!held) return; held = false; log("playback", `keep-alive tone no longer held (${why})`); }
  // The player's outside pause (a call, another app taking the sound): the tone goes quiet with it.
  function outside(why) {
    log("playback", `keep-alive tone held: ${why}; quiet until the reader plays again or the page is tapped`);
    held = true;
    stop();
  }

  // The browser counts an interaction only at the end of a touch, so each of these is tried.
  function arm() {
    if (armed) return;
    armed = true;
    for (const ev of ["pointerup", "touchend", "click", "keydown"]) document.addEventListener(ev, () => {
      if (!P()) return;
      if (held) release("a tap on the page");
      if (!on && wanted()) start(waitingForTap ? "first tap" : "tap");
    }, { capture: true, passive: true });
  }

  globalThis.KEEPALIVE = { HZ, LEVEL, arm, settle, wanted, outside, get held() { return held; }, get on() { return on; }, get playing() { return !!el && !el.paused; }, get element() { return el; } };
})();

/* ==== src/play/media.js ==== */
// media.js (the Voice Kit's, from the Book reader's: VOICE-SYSTEM.md; the player is VKPLAY and the place comes from its
// host's document, VKPLAY.doc; the handlers are set by MEDIA.arm(), which VKPLAY.use calls): the lock-screen / notification controls and the headset buttons (the Media Session API).
// MEDIA.update() puts the chapter being read in the notification (its title; the book as the artist;
// "Chapter N · i of count" as the album); while reading, MEDIA.now(sentence) from the player makes
// the title the sentence being read and the second line "Ch 3103 · ¶ 12" (job 2, E6: the system draws
// the notification, so it moves even while the page is frozen; the metadata is set only when it
// changes, so it stands still while paused). It also sets playbackState from the player: "playing" while
// reading, "paused" when paused (and when stopped while the keep-alive tone plays, so ▶ there starts
// a reading), so that the notification shows ▶ when paused and ▶ there resumes everything (BUGS 18).
// The handlers: play, pause, stop, previous / next track and seek backward / forward (both move by
// one piece); every press is logged (type media). A one-button headset arrives as "pause" whenever
// the browser hears sound from the page (the keep-alive tone is sound), so "pause" while nothing is
// being read means play. Media keys that reach the page as key events (a headset before the page
// has a media session) go through the same handlers. MEDIA.press(action) runs one (the tests).
(function () {
  const ms = navigator.mediaSession || null;
  const P = () => globalThis.VKPLAY || null;
  const handlers = {
    play: () => P().play(),
    pause: () => { if (P().state === "playing") P().pause(); else { log("media", "pause taken as play: nothing was being read"); P().play(); } },
    stop: () => P().stop(),
    previoustrack: () => P().step(-1),
    nexttrack: () => P().step(1),
    seekbackward: () => P().step(-1),
    seekforward: () => P().step(1),
  };
  const set = [];
  function press(action, details) {
    const fn = handlers[action];
    if (!fn) return false;
    if (!P()) return false;
    log("media", `media button: ${action} (player ${P().state})`);
    try { fn(details); } catch (e) { log("error", `the media button ${action} failed`, e); }
    return true;
  }
  let armed = false;
  function arm() {
    if (armed) return;
    armed = true;
    if (ms) for (const a of Object.keys(handlers)) { try { ms.setActionHandler(a, (d) => press(a, d)); set.push(a); } catch (e) {} }
    document.addEventListener("keydown", (e) => {
      const m = /^Media(PlayPause|Play|Pause|Stop|TrackNext|TrackPrevious)$/.exec(e.key || "");
      if (!m || !P()) return;
      e.preventDefault();
      if (e.repeat) return;
      const k = m[1];
      log("media", `media key: ${e.key}`);
      press(k === "PlayPause" ? (P().state === "playing" ? "pause" : "play") : k === "TrackNext" ? "nexttrack" : k === "TrackPrevious" ? "previoustrack" : k.toLowerCase());
    }, true);
  }

  let last = "", lastMeta = "", said = null, sentences = 0;
  function update() {
    const X = P(), D = X && X.doc;
    if (!ms || !X || !D) return;
    arm();
    const state = X.state;
    const pb = state === "playing" ? "playing" : state === "paused" || (globalThis.KEEPALIVE && KEEPALIVE.on) ? "paused" : "none";
    const ph = X.playhead, ch = ph ? ph.ch : X.shown(), info = ch >= 0 ? D.info(ch) : null;
    const book = D.title || "Read aloud";
    // While reading: the sentence as the title, "Ch 3103 · ¶ 12" under it (E6); else the chapter.
    const meta = info ? (said && state !== "stopped" && said.ch === ch ? { title: said.title, artist: said.line, album: `${info.title} · ${book}` }
      : { title: info.title, artist: book, album: D.album ? D.album(ch) : `${D.label(ch)} · ${ch + 1} of ${D.count}` }) : null;   // (a host's own line: the kit's apps)
    try {
      const key = meta ? JSON.stringify(meta) : "";
      if (meta && key !== lastMeta) { ms.metadata = new MediaMetadata(meta); lastMeta = key; }   // only a change (no flicker in the notification)
      ms.playbackState = pb;
    } catch (e) {}
    const now = `${pb} ${info ? info.c : "-"}`;
    if (now !== last) { last = now; log("media", `media session: ${pb}${info ? `, ${D.label(ch).toLowerCase()}` : ""}`); }
  }
  // The sentence being read now (player.js, E6): { title, line, ch, para }, or null when the reading
  // stopped. One media line for the first of a reading; the rest only change the notification.
  function now(s) {
    said = s || null;
    if (said && ++sentences === 1) log("media", `notification title follows the sentence: "${said.title}" · ${said.line}`);
    if (!said) sentences = 0;
    update();
  }

  globalThis.MEDIA = { arm, update, press, now, get sentence() { return said; }, get metadata() { try { const m = ms && ms.metadata; return m ? { title: m.title, artist: m.artist, album: m.album } : null; } catch (e) { return null; } }, actions: () => set.slice(), supported: !!ms, get state() { return ms ? ms.playbackState : "none"; } };
})();

/* ==== src/play/screen.js ==== */
// screen.js (the Voice Kit's, from the Book reader's: VOICE-SYSTEM.md; the player is VKPLAY, its settings VKPLAY.get; the
// page's listeners are added at the first update): keeping the screen on while reading, when "Keep the screen awake" is on. The wake lock
// (navigator.wakeLock) is asked for at every Play, again whenever the page comes back in front (the
// browser lets it go when the page is hidden) and, after a refusal, at the next tap: a refusal is
// never final. Where it is refused or missing (a page opened from a file manager, content:// on
// Android, is always refused) a 2x2 canvas drawn once a second feeds a muted, almost transparent
// <video> in the top-left corner: Chromium keeps the screen on for a video playing in view on a
// visible page, with no permission check. The video plays only while reading and stops with it. One
// log line says which way is in use, one when it changes, one when the screen may sleep again.
// SCREEN.update() after every player state change; SCREEN.state for the Debug view and the tests.
(function () {
  let lock = null, busy = false, again = false, way = "";      // way: "lock", "video" or "" (none)
  const vid = { el: null, ctx: null, timer: 0, frame: 0, broken: "", failed: "" };
  const P = () => globalThis.VKPLAY || null;
  const wanted = () => !!P() && !!(P().get && P().get("screenAwake")) && P().state === "playing";
  let armed = false;
  function arm() {
    if (armed) return;
    armed = true;
    // Hidden: the lock is let go and the video stops (job 3, C7: a hidden page has no screen to keep on; the video drew once
    // a second and played on); visible again: asked for afresh.
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" ? wanted() : lock || vid.timer) update(); });
    document.addEventListener("pointerdown", () => { if (way !== "lock" && wanted()) update(); }, { capture: true, passive: true });
  }
  const why = (e) => `${(e && e.name) || "Error"}: ${String((e && e.message) || e).slice(0, 160)}`;

  function said(w, note) {
    if (w === way) return;
    way = w;
    if (w === "lock") log("page", "keeping the screen awake (wake lock)");
    else if (w === "video") log("page", `keeping the screen awake with a silent 2-pixel video (${note})`);
    else log("page", "the screen may sleep again");
  }
  function draw() { if (vid.ctx) { vid.ctx.fillStyle = vid.frame++ % 2 ? "#010101" : "#020202"; vid.ctx.fillRect(0, 0, 2, 2); } }
  function video(want, note) {
    if (want && !vid.el && !vid.broken) {
      try {
        const c = document.createElement("canvas");
        c.width = c.height = 2;
        vid.ctx = c.getContext("2d");
        draw();
        const v = document.createElement("video");
        v.muted = true; v.playsInline = true; v.disablePictureInPicture = true; v.disableRemotePlayback = true;
        v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true"); v.tabIndex = -1; v.className = "wake";
        v.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:2147483647;margin:0;padding:0;border:0";
        v.srcObject = c.captureStream();
        document.body.appendChild(v);
        vid.el = v;
      } catch (e) { vid.broken = why(e); log("error", `the video that keeps the screen awake could not be made (${vid.broken})`); }
    }
    const v = vid.el;
    if (!v) return;
    if (want) {
      if (!vid.timer) vid.timer = setInterval(draw, 1000);
      if (v.paused) v.play().then(() => { vid.failed = ""; if (wanted() && !lock) said("video", note); else v.pause(); },
        (e) => { if (e && e.name === "AbortError") return;            // our own pause came first (the page hidden or the reading stopped): not a failure
          const w = why(e); if (w !== vid.failed) { vid.failed = w; log("error", `the video that keeps the screen awake did not play (${w}); it is tried again at the next chance`); } });
      else said("video", note);
    } else {
      if (vid.timer) { clearInterval(vid.timer); vid.timer = 0; }
      if (!v.paused) v.pause();
    }
  }

  // One request at a time; a call made meanwhile looks again after.
  async function update() {
    arm();
    if (busy) { again = true; return; }
    busy = true;
    try {
      do {
        again = false;
        const want = wanted(), visible = document.visibilityState === "visible";
        let note = "";
        if (want && !lock && visible) {
          if (navigator.wakeLock && typeof navigator.wakeLock.request === "function") {
            try {
              const w = await navigator.wakeLock.request("screen");
              w.addEventListener("release", () => { if (lock === w) lock = null; });
              lock = w;
            } catch (e) { note = `the wake lock was refused: ${why(e)}`; }
          } else note = "this browser has no wake lock";
        } else if (!want && lock) {
          const w = lock;
          lock = null;
          try { await w.release(); } catch (e) {}
        }
        video(want && !lock && visible, note);
        if (want && lock) said("lock");
        else if (!want) said("");
      } while (again);
    } catch (e) { log("error", "keeping the screen awake failed", e); }
    finally { busy = false; }
  }


  globalThis.SCREEN = { update, get state() { return { way, lock: !!lock, video: !!vid.el && !vid.el.paused, broken: vid.broken || vid.failed }; } };
})();

/* ==== src/play/present.js ==== */
// present.js (the Voice Kit's, from the Book reader's: VOICE-SYSTEM.md; set up at the first mark, never at page load: a page
// without the #present corner, the kit's apps, is simply not measured): when did a frame really reach the screen? Animation frames and the audio clock run on
// while the graphics card is busy (measured 2026-10-17: the page ticked, the tint froze), so the only
// honest measure is the presentation time. The Element Timing API gives it: the first paint of any
// element carrying an elementtiming attribute is reported once, with renderTime = when that frame was
// put on the screen. PRESENT.mark() adds a fresh small marker (a 10 px digit in the corner of the play
// bar, #present; the last eight are kept, stacked) and gives back { id, created, render }: render is filled in
// when the browser reports it, and stays 0 when the frame never showed (the page hidden; headless
// Chrome, which presents nothing). PRESENT.wait(after, cap) resolves true once a frame was presented
// after the given performance.now() time, false after cap ms. PRESENT.last is the latest presentation
// time seen, PRESENT.supported whether the API exists here. The player logs the per-word lag from
// these marks (one timing line per piece); research/gpu-yield measured the page with the same trick.
// A marker must be a BLOCK element with text: the API credits inline text to its containing block
// (measured 2026-10-17: spans were never reported, divs always, in 4 ms steps; headless Chrome
// reports them too).
(function () {
  const g = globalThis;
  let host = null, supported = false, ready = false;
  const P = { last: 0, n: 0, reported: 0, pending: new Map(), waiters: [] };
  function init() {
    if (ready) return;
    ready = true;
    host = typeof document !== "undefined" ? document.getElementById("present") : null;
    supported = !!host && typeof PerformanceElementTiming !== "undefined" && typeof PerformanceObserver !== "undefined";
    if (!supported) return;
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          const m = P.pending.get(e.identifier);
          if (!m) continue;
          P.pending.delete(e.identifier);
          m.render = e.renderTime || 0;
          if (!m.render) continue;
          P.reported++;
          if (m.render > P.last) P.last = m.render;
          const w = P.waiters;
          P.waiters = [];
          for (const x of w) { if (m.render >= x.after) x.res(true); else P.waiters.push(x); }
        }
      }).observe({ type: "element", buffered: true });
    } catch (e) { supported = false; }
  }
  function mark() {
    init();
    const m = { id: "p" + (++P.n), created: performance.now(), render: 0 };
    if (!supported) return m;
    const s = document.createElement("div");
    s.setAttribute("elementtiming", m.id);
    s.textContent = String(P.n % 10);
    host.appendChild(s);
    P.pending.set(m.id, m);
    while (host.children.length > 8) host.removeChild(host.firstChild);
    if (P.pending.size > 64) for (const k of P.pending.keys()) { if (P.pending.size <= 32) break; P.pending.delete(k); }   // never reported (the page hidden): forgotten
    return m;
  }
  function wait(after, cap) {
    init();
    if (!supported) return Promise.resolve(false);
    if (P.last >= after) return Promise.resolve(true);
    mark();
    return new Promise((res) => {
      const w = { after, res: (v) => { clearTimeout(t); res(v); } };
      const t = setTimeout(() => { P.waiters = P.waiters.filter((x) => x !== w); res(false); }, cap);
      P.waiters.push(w);
    });
  }
  g.PRESENT = { mark, wait, get last() { return P.last; }, get supported() { init(); return supported; }, get reported() { return P.reported; } };
})();

/* ==== src/play/outlook.js ==== */
// outlook.js: when may it start, and will it ever run dry? "Throwing a rock at a moving object" (Jon, 2026-12-22; system-review\VOICE-EXPERIMENTS.md).
// For each line two times are known or guessed: when it will be HEARD (the length of all sound before it) and when it will be DONE (everything still to do before it). The wait is
// the largest DONE minus HEARD of all lines, and a margin for wrong guesses: every DONE is taken as later by the slack (a share of the work up to that line, not of the whole book). That one line decides: it is the one everything waits for.
//   OUTLOOK.sum(lines, { rate, slack, margin (seconds, instead of slack), played, wake }) -> { wait_s, because, margin_s, lines: [{ id, state, heard_in, done_in }] }      (pure: made-up numbers in, numbers out)
//     lines, in reading order: { id, sec (its sound), state: "ready" | "making" | "planned", work (seconds of work still to do), lane (who makes it: lanes work side by side, each one line
//     after another), later (seconds until it may begin: the director has not marked it yet), wake (seconds its voice needs to load, once for each lane), load (the voice's own loading, once each voice), voice }
//   OUTLOOK.making(lines, since): lines that are being made give work: the whole of it; the time that went by (since(lane): seconds since this lane began or last gave a line) is taken off once, from
//     the first of them on, for a lane makes one after another even when six were asked for at once
//   OUTLOOK.guess(lane, sec) -> seconds of work · OUTLOOK.learn(lane, sec, work): a line was made · OUTLOOK.woke(lane, s): a voice was loaded · OUTLOOK.expect(lane, s): this once it will be there sooner (it only waits in the PC's memory) · OUTLOOK.judge(guessed, real): the wait that was guessed and the real one, kept to look at (learned.waits)
//   OUTLOOK.slack() -> 0.15: the share by which the work took longer than guessed, in nine of ten of the last stretches of 20 s of work · OUTLOOK.margin(work) -> the same in seconds for this much work
// What was learned stays on this device (localStorage "vk-outlook"), so the second story is guessed better than the first.
(function () {
  const START = { "pc kokoro": 0.2, "pc piper": 0.07, "pc supertonic": 0.35, "pc kokorozh": 0.45, "pc pocket": 0.55, "pc nano": 0.4, "device kokoro": 0.9, "device piper": 0.35, "device supertonic": 0.8 };      // seconds of work for a second of sound, before anything was measured
  const WAKE = { "pc kokoro": 4, "pc piper": 2, "pc pocket": 8, "pc kokorozh": 4, "pc nano": 18, "device kokoro": 12, "device piper": 4 };
  let L = null;
  const load = () => { if (!L) { try { L = JSON.parse(localStorage.getItem("vk-outlook") || "null"); } catch (e) {} if (!L || !L.per) L = { per: {}, wake: {}, wrong: [] }; } return L; };
  let saveT = 0; const save = () => { if (saveT) return; saveT = setTimeout(() => { saveT = 0; try { localStorage.setItem("vk-outlook", JSON.stringify(L)); } catch (e) {} }, 2000); };
  const r1 = (x) => Math.round(x * 10) / 10;

  function sum(lines, o = {}) {
    const rate = o.rate > 0 ? o.rate : 1, lane = new Map(), voices = new Set(), out = []; const slack = o.margin == null && o.slack > 0 ? o.slack : 0; let heard = -(o.played || 0), gap = -Infinity, sure = -Infinity, because = "", work = 0;
    for (const l of lines) {
      let done = 0;
      if (l.state !== "ready") {
        const k = l.lane || "";
        let t = lane.has(k) ? lane.get(k) : l.wake || 0;
        if (l.load && l.voice && !voices.has(l.voice)) { voices.add(l.voice); t += l.load; }
        t = Math.max(t, l.later || 0) + (l.work || 0); lane.set(k, t); done = t; work += l.work || 0;
        if (done * (1 + slack) - heard > sure) { sure = done * (1 + slack) - heard; because = l.id; }
        gap = Math.max(gap, done - heard);
      }
      out.push({ id: l.id, state: heard + l.sec / rate <= 0 ? "heard" : l.state, heard_in: r1(Math.max(0, heard)), done_in: r1(done) });
      heard += l.sec / rate;
    }
    const margin = because ? (o.margin != null ? o.margin : slack ? Math.max(1.5, sure - gap) : 0) : 0;
    return { wait_s: because ? Math.max(0, r1(gap + margin)) : 0, because: because && gap + margin > 0 ? because : "", margin_s: r1(margin), work_s: r1(work), sound_s: r1(heard + (o.played || 0)), lines: out };
  }
  function making(lines, since) {
    const left = new Map();
    for (const l of lines) { if (l.state !== "making") continue; const k = l.lane || ""; if (!left.has(k)) left.set(k, Math.max(0, Number(since(k)) || 0)); const use = Math.min(left.get(k), (l.work || 0) * 0.9); l.work -= use; left.set(k, left.get(k) - use); }
    return lines;
  }
  function guess(lane, sec) { const p = load().per[lane]; return sec * (p ? p.v : START[lane] != null ? START[lane] : 0.5); }
  let block = { g: 0, r: 0 };
  function learn(lane, sec, work) { if (!(sec > 0.3) || !(work > 0)) return; const P = load().per, x = work / sec; if (P[lane]) { block.g += guess(lane, sec); block.r += work; if (block.g > 20) { const w = L.wrong; w.push(Math.round(block.r / block.g * 100) / 100); if (w.length > 20) w.shift(); block = { g: 0, r: 0 }; } }
    const p = P[lane] || (P[lane] = { v: x, n: 0 }); p.n++; p.v += (x - p.v) * Math.max(0.12, 1 / p.n); p.v = Math.round(p.v * 1000) / 1000; save(); }
  const soon = {}, expect = (lane, s) => { soon[lane] = s; };
  const wake = (lane) => { const w = load().wake[lane]; return soon[lane] != null ? soon[lane] : w != null ? w : WAKE[lane] != null ? WAKE[lane] : 5; };
  function woke(lane, s) { if (soon[lane] != null) { delete soon[lane]; return; } if (!(s >= 0)) return; const W = load().wake; W[lane] = Math.round((W[lane] == null ? s : W[lane] * 0.6 + s * 0.4) * 10) / 10; save(); }
  // The wait that was guessed and the real one, in seconds: only to look at.
  function judge(guessed, real) { if (!(guessed > 3) || !(real > 0)) return; const l = load(), w = l.waits || (l.waits = []); w.push([Math.round(guessed), Math.round(real)]); if (w.length > 20) w.shift(); save(); }
  function slack() { const w = load().wrong.slice().sort((a, b) => a - b), x = w.length >= 3 ? w[Math.min(w.length - 1, Math.floor(w.length * 0.9))] : 1.15; return Math.min(1, Math.max(0.05, x - 1)); }
  const margin = (work) => Math.max(0.5, Math.min(60, work * slack()));
  globalThis.OUTLOOK = { sum, making, guess, learn, wake, woke, expect, judge, slack, margin, get learned() { return load(); }, forget() { L = null; try { localStorage.removeItem("vk-outlook"); } catch (e) {} } };
})();

/* ==== src/play/baked.js ==== */
// baked.js: chapters that were baked on the PC (pc-relay\services\voice\bake.mjs), taken by the player before anything is made live (2026-12-22, Jon's Bake).
// A baked chapter is one MP3 (the pieces' own MP3s one after another) and a list with the place, the length and the word times of each piece; both are kept in this browser
// (Cache "vk-baked"), so a chapter that was opened once plays without the PC.
//   BAKED.setRelay(R) · BAKED.load({ cast, key }) -> Promise<number of lines> (0: not baked) · BAKED.of(piece) -> entry | null · BAKED.engine: gives an entry's sound like a voice does
//   BAKED.forget({ cast, key }) · BAKED.at(piece text) the text's mark, as the PC writes it
(function () {
  const STORE = "vk-baked", chapters = new Map(), lines = new Map();       // "cast|key" -> { info, blob } ; piece id -> [{ t, line, chapter }]
  let relay = null;
  const url = (c, kind) => `https://vk-baked.local/${encodeURIComponent(c.cast)}/${encodeURIComponent(c.key)}.${kind}`;
  const path = (c, kind) => `baked/${encodeURIComponent(c.cast)}/${encodeURIComponent(c.key)}.${kind}`;
  const at = (s) => { let h = 2166136261; for (const c of String(s || "").replace(/\s+/g, " ").trim()) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h.toString(36); };
  const box = () => (globalThis.caches ? caches.open(STORE).catch(() => null) : Promise.resolve(null));
  async function load(c) {
    if (!c || !c.cast || !c.key) return 0;
    const id = c.cast + "|" + c.key, B = await box(); let info = null, blob = null, fresh = null;
    if (relay) { try { const r = await relay.call("voice", path(c, "json"), { timeout: 6000 }); if (r.ok) fresh = r.data; else if (r.status === 404 && /not baked/.test(r.why || "")) { await forget(c); return 0; } } catch (e) {} }
    if (B) { try { const j = await B.match(url(c, "json")), m = await B.match(url(c, "mp3")); if (j && m) { info = await j.json(); blob = await m.blob(); } } catch (e) { info = blob = null; } }
    if (fresh && (!info || info.made !== fresh.made || !blob || blob.size !== fresh.bytes)) {
      const r = await relay.fetch("voice", path(c, "mp3"), { timeout: 60000 }).catch(() => null); if (!r || !r.ok) return info ? put(id, info, blob) : 0;
      blob = await r.blob(); info = fresh; if (blob.size !== info.bytes) return 0;
      if (B) { try { await B.put(url(c, "mp3"), new Response(blob, { headers: { "content-type": "audio/mpeg" } })); await B.put(url(c, "json"), new Response(JSON.stringify(info), { headers: { "content-type": "application/json" } })); } catch (e) {} }      // (no room: it plays all the same, from memory)
    }
    return info && blob ? put(id, info, blob) : 0;
  }
  function put(id, info, blob) {
    drop(id); const ch = { id, info, blob }; chapters.set(id, ch);
    for (const l of info.pieces) { if (!lines.has(l.id)) lines.set(l.id, []); lines.get(l.id).push({ t: l.t, line: l, ch }); }
    return info.pieces.length;
  }
  function drop(id) { if (!chapters.delete(id)) return; for (const [k, a] of lines) { const b = a.filter((x) => x.ch.id !== id); if (b.length) lines.set(k, b); else lines.delete(k); } }
  async function forget(c) { drop(c.cast + "|" + c.key); const B = await box(); if (B) { await B.delete(url(c, "json")); await B.delete(url(c, "mp3")); } }
  // The baked line of a piece: the same id and the same text (a changed text is read live).
  const of = (p) => { const a = p && !p.pause && lines.size ? lines.get(p.id) : null; if (!a) return null; const t = at(p.speech); return a.find((x) => x.t === t) || null; };
  const engine = { id: "baked", name: "Baked", hidden: true, voices: [], can: {}, sampleRate: 24000, copies: 3, async init() {}, stop() {},
    async synth(part, o) { const x = o && o.baked; if (!x) throw new Error("no baked sound for this line"); const l = x.line, mp3 = new Uint8Array(await x.ch.blob.slice(l.at, l.at + l.len).arrayBuffer()); if (mp3.length !== l.len) throw new Error("the baked chapter is not whole: bake it again"); return { mp3, sampleRate: l.rate, dur: l.dur, tail: l.tail, words: l.words && l.words.length ? l.words : null }; } };
  // A line whose sound cannot be used: from now on read live.
  function lose(x) { const id = x && x.line.id, a = lines.get(id); if (a) { const b = a.filter((y) => y !== x); if (b.length) lines.set(id, b); else lines.delete(id); } }
  globalThis.BAKED = { lose, setRelay(r) { relay = r || null; }, load, of, at, engine, forget, get chapters() { return [...chapters.values()].map((c) => ({ id: c.id, title: c.info.title, lines: c.info.pieces.length, seconds: c.info.seconds })); }, clear() { chapters.clear(); lines.clear(); } };
})();

/* ==== src/play/player.js ==== */
// play/player.js: VKPLAY, the Voice Kit's player core (VOICE-SYSTEM.md, 2026-12-21, Jon: "all this voice-out technology be
// made into one system, and all three of these would share the same system"). It is the Book reader's player, moved here:
// an app gives it a host (VKPLAY.use(host): its settings, its reading voice, its document of sections and pieces, its
// marks, its status line and its listener) and reads through it. The kit's own API (src/player.js, VKPLAYER) is the host
// for a text; the reader's player.js the host for a book. One per page (one <audio>). Nothing runs before use(): no
// listener, no timer. The reader's description follows, its words kept ("the book", "a chapter": the host's document and
// its sections; "Jon's PC": the PC voice service).
//
// player.js: the player. States stopped / playing / paused. Play from stopped starts at the paragraph
// last read, in the chapter where the reading stopped (the view goes there, even when the page shows
// another chapter because the lock was off), unless Jon moved to another chapter or tapped a paragraph
// by hand since: then at the paragraph read in the chapter shown. Never the screen position. It reads
// on into the next chapter when Continue is on (its pieces prepared ahead). Two kinds of voice
// (engine.js). One gives sound back: the pump hands it the pieces' CHUNKS (pieces.js: a paragraph is
// one piece on the page and in the stream, but the voice makes it a sentence or two at a time), as
// many at once as the voice has copies, earliest chunk of the earliest piece first, never idle while
// chunks wait, with a generation watchdog on every chunk (one that never answers is given up on and
// logged) and a pump watchdog every second (chunks waiting, a worker free, nothing being made:
// restart it, and say so); each chunk's sound goes to the stream (stream.js) as soon as it and the
// chunks before it are made, so the first sound comes after one sentence, and its word times are
// shifted into the piece. The other kind speaks for itself (the browser voices): say() gives it the
// pieces one after another, the playhead follows its word boundaries or its estimate as character
// positions, pause cuts the piece and resume says it again from two words before the cut; the
// keep-alive tone keeps the media session. Pause pieces are half a second of silence, never sent to
// the voice. Tapping a paragraph, ⏮ ⏭ and ↑ ↓ move the reading (also while paused; a joined piece is
// split back into its parts first, queue.js). The paragraph read is saved as it changes (reader.js /
// book.js). A failed chunk: ask again (only the chunks still missing), then restart the voice, then
// stop with a plain message. NO FALLBACKS (PLAN.md, BUGS 29): a chosen setting the voice cannot run
// here (`cannot`) or that gives broken sound (`fatal`) stops the reading at once with the plain
// reason on the status line and in the log; nothing is switched (no other engine, precision or
// device), so Jon can fix the setting. Nothing loads before the first Play. The chunk size follows
// the voice's measured speed on the graphics card (about one second of card time per chunk, BUGS 31).
// PLAYER.settingsChanged(names) is what the Settings window's Save calls; while the full benchmark
// uses the voices, hooks.hold makes Play wait (saying so) and forget() makes the next Play load the
// voice afresh (bench.js). Every state change is told
// to the keep-alive tone (keepalive.js), the media session (media.js) and the screen (screen.js). Log
// lines: one per piece made ("in N chunks"; a chunk line when the log would go quiet for 10 s), the
// sound running out (with why), recoveries, one timing line per piece start and one per piece for the
// word lag (due / moved / on screen, from present.js), the chunk size, a summary at Stop.
// Job 2: "Pause making sound while I scroll" (holdOnScroll, experimental: the next chunk waits while
// the page is scrolled or touched, see holding()), and the sentence being read goes to the media
// session as the notification's title (nowReading() → MEDIA.now).
// Step 8a: the listener (listener.js) hears every chunk made (listen()); in "check before reading" a
// chunk waits in feed() until its check (and re-rolls) are done and a kept re-roll replaces its sound;
// a card voice beside a card listener goes through LIS().gate (one card job at a time, taking turns).
// The status (2026-10-18, the bar 2026-11-08): status() gives the bar's one line (bar: the state and where the sound
// is made, or a problem, playbar.js), the problem for the "Now reading" sheet, the ready seconds and the speed, and
// the technical line (line1: the state and the parts at work, or the error); detail() the sheet's technical details.
// Read ahead (Jon, 2026-11-08): the voice makes sound steadily up to the Read ahead setting (seconds, no upper limit),
// on this device and with the PC; Make sound in bursts (rest at 5 minutes, start again under 2) is gone. A browser with
// no room for more sound holds the read-ahead where it was and says so (room), never a quiet cap.
// The sound store (Jon, 2026-11-17, offline: "this kind of thing needs to be processed locally"): every piece's sound
// that went into the stream is kept in SOUNDSTORE (soundstore.js) under soundKey (what changes the sound) + the book +
// the piece + its text, and a piece found there is never asked of the voice again (restore()): a tap, ⏮ ⏭, a resume
// after Stop, all play it at once, offline too; a joined piece whose sound is kept is never split (QUEUE.move / place:
// the reading starts inside it, at the part). Play from stopped with the start piece stored starts before the voice is
// in (the PC unreachable: the stored sound plays, the PC is asked for the missing pieces when it is back). "Ready" counts
// the stream plus the stored pieces after it (readyNow). A voice, place, Talking speed or text change is another key.
// Other languages (Jon, 2026-12-20; OTHER-LANGUAGES.md, the Voice Kit's design): each piece has the language of its
// script (pieces.js: lang, null for Latin letters) and each language a voice (Settings → Voice → Other languages, the
// setting langVoice; langChoice below), so every piece has a route (routeFor): `main` the reading voice; `pc` Chinese
// made on the PC with the reading's own requests (over: Kokoro's Chinese man unless another is chosen) while the PC
// makes the reading voice; `alt` Chinese made on this device by engines/kokorozh.js (or piperzh.js), loaded when its
// first piece is near; `device` another script said by the device's own voice for it: a short silent placeholder in the
// stream, where the stream waits while the device says the piece (sayDevice); `skip` "Don't read", or no voice for it
// here (a short silence, the reason on the status line). With the browser's voice reading, a piece in another language
// is said by the device's voice for it, and a Chinese piece is made by the Chinese voice and played between (sayAlt).
// Fallbacks: the PC cannot make a Chinese piece: this device makes the Chinese parts; the Chinese voice cannot start: the
// device's own Chinese voice says them, else they are skipped, said. Every voice makes its own pieces' chunks, up to its
// own copies; the read-ahead is shared. Another voice's sound is resampled to the reading voice's rate (one MP3 rate in
// the stream) and brought to its loudness (levelMatch). The reading voice is loaded only when a piece needs it when it is
// a model voice of this device (a Chinese book with Kokoro English chosen never loads the English voice).
(function () {
  const MIN_ROOM_SEC = 10;           // the stream refusing sound with less than this ready is a failure, not a full buffer
  const BACKLOG_SEC = 60;            // made pieces waiting to go into the stream: a voice faster than the MP3 encoder waits at this much (memory), never a cap on Read ahead
  const LOOK_AHEAD = 40;             // pieces beyond the stream head the pump looks at
  const MADE_MAX = 150;              // made pieces kept; the sound of the oldest goes
  const PAUSE_SEC = 0.5;
  const QUIET_MS = 10000;            // a chunk line when no pieces line came for this long
  const CHUNK_FLOOR = 30;            // characters: the smallest chunk the measured speed may ask for
  const TROUBLE = ["asking for the piece again", "restarting the voice, then asking again"];
  const ANDROID = /Android/i.test(navigator.userAgent);
  const hooks = { pumpOff: false, watchdogMs: 0, chunk: 0, hold: "", holdMinAhead: null, holdAfter: 0, holdMomentum: 0, madeMax: 0 };
  const PC_WAIT_MS = 30000;          // an app's voice made on the PC: the PC gets this long to load the Chinese voice, then this device makes it

  // ---- The host (VOICE-SYSTEM.md "The host") ----------------------------------------------------------------------
  // get(key): the settings, by the reader's names; pick(): the reading voice { engine, voice, opts? }; doc: { id (the sound
  // store's), count, title, label(s, short), info(s) -> { c, title }, name?(s, k), pieces(s, { maxChars }) }; shown(): the
  // section on screen; para() / setPara(p, byHand); startAt(last) -> { ch, para }; spot(ch, para) and follow(ch, piece,
  // part, para, picked): where the reading is; showStopped(); edge(d); say(text); marks: { made, unmade, word, speak,
  // refresh }; pieceState(piece, state, info); update(state); refresh(); tick(); ended({ finished, error, msg });
  // rebuild(textToo); voiceLabel(); beforePlay(); listener (the reader's LISTENER); device ("phone" ...); appKey; relay.
  let H = null;
  const NOLISTENER = { active: false, state: { mode: "", why: "", on: false }, shared: false, gate: (k, fn) => Promise.resolve().then(fn), made: () => null, begin() {}, end() {}, reset() {}, why: () => "", note: () => "", brief: () => "",
    jobs: () => [], results: () => null, settingsChanged() {}, version: () => 0, timedFor: () => null, enabled: () => false, cannot: () => true, timingOff: () => true };
  const NOMARKS = { made() {}, unmade() {}, word() {}, speak() {}, refresh() {} };
  const NODOC = { id: "", count: 0, title: "", label: (ch) => `part ${ch + 1}`, info: () => null, pieces: async () => [] };
  const get = (k) => (H && H.get ? H.get(k) : undefined);
  const may = (k) => { try { return get(k); } catch (e) { return undefined; } };   // a setting a host may not have (the Book reader's says so with an error)
  const D = () => (H && H.doc) || NODOC;
  const LIS = () => (H && H.listener) || NOLISTENER;
  const M = () => (H && H.marks) || NOMARKS;
  const hostCall = (name, ...a) => { const f = H && H[name]; if (typeof f !== "function") return undefined; try { return f.apply(H, a); } catch (e) { log("error", `the host's ${name} failed`, e); return undefined; } };
  const shownCh = () => { const v = hostCall("shown"); return typeof v === "number" ? v : 0; };
  const devWord = () => (H && H.device) || (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "phone" : "computer");
  const refresh = () => hostCall("refresh");
  const appKey = () => (H && H.appKey) || globalThis.APP_KEY || "br1";
  const durText = (s) => (H && H.dur ? H.dur(s) : `${Math.round(s)} s`);
  const aheadText = () => (H && H.readAheadText ? H.readAheadText() : `${Math.round(readAheadSec())} s`);
  const clockText = (d) => (globalThis.LOG && LOG.clock ? LOG.clock(d) : globalThis.VOICEKIT_LOG ? VOICEKIT_LOG.clock(d) : d.toLocaleTimeString());
  // A piece's state for the host (the kit's colour bars): making sound, sound ready, playing, done, failed, skipped.
  // PC Relay for a voice made on the PC: the host's (the kit's apps), else the page's own client (the reader's PCRELAY).
  const pcRelay = () => (H && H.relay) || (globalThis.PCRELAY && PCRELAY.client ? PCRELAY.client() : null);
  const pstate = (piece, st, info) => { if (piece && !piece.pause && H && H.pieceState) hostCall("pieceState", piece, st, info || {}); };   // chunk: a size pinned by the tests (0 = by speed); hold: Play waits, saying this (the full benchmark, bench.js); holdMinAhead: the scroll hold's buffer floor in s (null = 30); holdAfter / holdMomentum: its quiet window / momentum in ms (0 = 10000 / 1500)

  let state = "stopped";
  let gen = 0;                       // a Stop makes everything in flight stale
  const lists = new Map();           // chapter index -> its pieces (split in place when a joined piece is tapped)
  const loading = new Map();         // chapter index -> promise of its list
  const made = new Map();            // piece id -> m: { piece, chunks: [{ text, chars, audio?, mp3?, sampleRate?, dur?, words?, ms? }], done, dur, chars, ms, t0, complete, appended (chunks in the stream, in run `run`), url?, peak?, seed? }
  const making = new Map();          // piece id -> rec: { piece, ch, k, name, t0, m, jobs: Map(chunk -> { t0, timer }) }: chunks being made, or the piece being said
  let head = null;                   // { ch, k }: the next piece to append to the stream, or to say
  let playhead = null;               // { ch, id, part, word }: what is being spoken
  let last = null;                   // { ch, para }: where the reading stopped, for Play from stopped
  let engine = null, engineKey = "", engineOpts = null, engineReady = null, engineLoaded = false, copies = 1;
  let soundKey = "";                 // the sound store's key for the voice: engineKey, plus the PC's voice as resolved (Automatic)
  let early = false;                 // this reading plays stored sound while its voice is still loading (start())
  let live = false;                  // the voice speaks for itself (engine.speak): no pump, no stream
  let saying = null, cut = null, liveEntry = null, hiddenPause = false;
  const trouble = new Map();         // "piece id#chunk" -> { n: failures in a row, at }
  let recovering = null;
  let feeding = false, refeed = false;
  let source = "estimate";           // the word timing source for this reading
  // The highlight's source for the engine loaded (HIGHLIGHT.source: off, the voice's own times, the listener's, an
  // estimate); the listener's only while it is checking.
  const timingSource = () => { const s = VKWORDS.source(engine); return s === "listener" && !LIS().active ? "estimate" : s; };
  let endMsg = "", lastStall = -1e9, appendFails = 0, playingSince = 0, mediaCh = -1, lastPiecesLog = 0;
  const stats = {};
  const fresh = () => Object.assign(stats, { pieces: 0, chunks: 0, chars: 0, synthMs: 0, sound: 0, failures: 0, timeouts: 0, stalls: 0, pumpRestarts: 0, playedMs: 0, holds: 0,
    alt: 0, resampled: 0, device: 0, skipped: 0,           // other languages: chunks made by another voice, of them resampled; pieces said by the device, skipped
    spans: [], pc: { n: 0, queue: 0, gen: 0, post: 0, xfer: 0, net: 0, total: 0, bytes: 0, depth: 0 } });
  // Wall-clock time the voice was asked for something (overlapping asks counted once), in ms.
  const busyMs = () => {
    const xs = stats.spans.slice().sort((p, q) => p[0] - q[0]);
    let busy = 0, a = -1, b = -1;
    for (const [x, y] of xs) { if (x > b) { if (b > a) busy += b - a; a = x; b = y; } else if (y > b) b = y; }
    if (b > a) busy += b - a;
    return busy;
  };
  fresh();

  const nameOf = (ch, k) => (D().name ? D().name(ch, k) : `${(D().info(ch) || { c: "?" }).c}:${k}`);
  const firstLine = (s) => String(s || "").split("\n")[0];
  const sec = (ms) => (ms / 1000).toFixed(1);

  // ---- The voice ---------------------------------------------------------------------------------
  // The engine the voice setting names; one not in this build is a failure with the reason (no fallbacks).
  let shapeMain = null;
  function pickEngine() {
    // The host's choice: { engine, voice, opts? } (the reader: the PC's own voice with Use my PC, else this device's; it
    // throws, `cannot`, with the reason when the setting names a voice not in this build).
    const p = H && H.pick ? H.pick() : null;
    if (!p || !p.engine) throw Object.assign(new Error("No voice is chosen. Choose one in Settings."), { cannot: true });
    return p;
  }
  // The reading voice as the settings name it (engine, its key and options, live, the sound store's key), not loaded:
  // nothing changes when it is the one in hand.
  function pickMain() {
    const pick = pickEngine();
    const opts = pick.opts ? Object.assign({}, pick.opts) : pick.engine.id === "cloud"
      ? { voice: pick.voice, pcVoice: get("pcVoice"), pcChip: get("pcChip"), pcSteps: get("pcSteps"), pace: get("pace") }   // the PC's own (Pace applies to whichever voice plays)
      : { voice: pick.voice, runOn: get("runOn"), precision: get("precision"), pace: get("pace"), steps: get("steps") };   // copies: automatic (2026-11-09)
    shapeMain = pick.shape && globalThis.SHAPE && SHAPE.key(pick.shape) ? SHAPE.clean(pick.shape) : null;      // a voice of the Voice Manager: another voice with its pitch, speed and effects changed
    const key = pick.engine.id + " " + JSON.stringify(opts) + (shapeMain ? " #shape " + SHAPE.key(shapeMain) : "");
    if (engine === pick.engine && engineKey === key) return;
    if (engineKey && engineKey !== key) reset();             // another voice: its pieces and sound are not this one's
    if (engine && engine !== pick.engine && engine.pool && typeof engine.pool.close === "function") {   // another engine: the old one's workers go (a phone's memory)
      try { engine.pool.close(); } catch (e) {}
      log("voice", `${engine.name} unloaded: the voice changed to ${pick.engine.name}`);
    }
    engine = pick.engine; engineKey = key; engineOpts = opts; engineLoaded = false; engineReady = null;
    soundKey = soundKeyFor(key, opts, false);
    live = typeof engine.speak === "function";
  }
  function loadEngine() {
    pickMain();
    if (engineReady) return engineReady;
    const key = engineKey, opts = engineOpts;
    const t0 = performance.now();
    const p = Promise.resolve().then(() => engine.init(opts)).then(() => {
      if (engineReady !== p) return;
      engineLoaded = true;
      // The PC's Automatic as the PC resolved it now: another voice than the one remembered = other sound.
      const sk = soundKeyFor(key, opts, true);
      if (sk !== soundKey) { log("pieces", `the sound store: ${pcName()} makes another voice than the one remembered for these settings; the sound made with that one is not used`); for (const [id, m] of made) if (!making.has(id)) made.delete(id); soundKey = sk; }
      copies = copiesNow();
      log("voice", `${engine.name} (${opts.voice}) ready in ${sec(performance.now() - t0)} s${copies > 1 ? `, ${copies} copies` : ""}`);
      warmPC();                                     // the PC asked to load the other language's voice too
    });
    engineReady = p;
    p.catch(() => { if (engineReady === p) engineReady = null; });
    return p;
  }
  // The sound store's key for a voice: the engine and its options (voice, place, precision, Talking speed / pace,
  // steps); with the PC's voice also the voice the PC really makes for Automatic (CLOUDVOICE.choice: its speed check),
  // remembered in this browser per setting (resolved: true, once the PC said) so a page opened offline knows it.
  function soundKeyFor(key, opts, resolved) {
    if (!(globalThis.CLOUDVOICE && CLOUDVOICE.choice && String(key).startsWith("cloud "))) return key;
    const mem = appKey() + "-sound-pc-" + SOUNDSTORE.hash(key);
    let v = "";
    try {
      if (resolved) { const c = CLOUDVOICE.info.chosen || CLOUDVOICE.choice(opts); v = `${c.voice}${c.steps ? " " + c.steps : ""}`; localStorage.setItem(mem, v); }
      else v = localStorage.getItem(mem) || "";
      if (!v) { const c = CLOUDVOICE.choice(opts); v = `${c.voice}${c.steps ? " " + c.steps : ""}`; }
    } catch (e) {}
    return `${key} → ${v}`;
  }
  const engineUp = () => !!(engine && engineLoaded && !recovering);
  // Chunks at a time: the copies RUNNING, read live (the pool loads the others one at a time in the
  // background and may stop short, e.g. out of memory: P7), so no job waits unseen in the pool with its
  // watchdog and its making time running. copiesAsked: what the setting asked for.
  const copiesAsked = () => (engine && engine.can && engine.can.copies ? Math.max(1, Number(engine.copies) || Number(engineOpts && engineOpts.copies) || 1) : 1);
  const copiesNow = () => {
    const asked = copiesAsked(), pool = engine && engine.pool;
    return pool && typeof pool.ready === "number" ? Math.max(1, Math.min(asked, pool.ready)) : asked;
  };
  // A failure of the chosen setting itself (it cannot run here, or it gives broken sound): the reading
  // stops with the engine's plain message, which says what to choose instead. Nothing is switched.
  const settingFailed = (e) => !!(e && (e.cannot || e.fatal));
  // Use my PC (Jon, 2026-10-25): the PC runs flat out and the network's round trip is hidden. Whole pieces
  // (one chunk each), a deep pipeline (as many pieces asked at once as the PC's read-ahead, engine.depth, up to
  // the Read ahead setting's seconds of sound), no copies, no scroll hold; each piece's times (queue, making, on the
  // way) are logged.
  const cloudOn = () => !!(engine && engine.id === "cloud");
  // An app's own voice made on the PC (engine.pc: Home Link's conversation voice): three asked at once (the PC's own lock
  // makes them one after another with no idle gap there, and the network's round trip is hidden), whole pieces.
  const pcMade = () => !!(engine && engine.pc && !cloudOn());
  const inFlightMax = () => (cloudOn() ? Math.max(1, Number(engine.depth) || 6) : pcMade() ? 3 : copiesNow());

  // ---- The chunk size (BUGS 31) --------------------------------------------------------------------
  // A voice on the graphics card makes each chunk in one run that keeps frames from the screen, so a
  // chunk should cost about one second of card time: the size comes from the voice's measured speed
  // (milliseconds of making per character, remembered per voice setting for the next reading on it),
  // between CHUNK_FLOOR and the voice's piece limit; PIECES.CHUNK (120 characters) until it is
  // measured, and always on the processor, where copies run side by side and the screen is not
  // starved. One pieces line per choice says the size and why; hooks.chunk pins it for the tests.
  const speeds = new Map();          // engine key -> { ms: making per character, x: times real time }
  let chunkSize = PIECES.CHUNK;
  const onCard = () => !!(engine && engine.runsOn === "the card");
  const measured = () => ({ ms: stats.synthMs / stats.chars, x: stats.sound / (stats.synthMs / 1000) });
  function chooseChunk() {
    const known = speeds.get(engineKey);
    let why;
    if (hooks.chunk) { chunkSize = hooks.chunk; why = "pinned by the tests"; }
    else if (pcMade()) { chunkSize = Math.max(PIECES.CHUNK, (engine && engine.maxChars) || 300); log("pieces", `whole pieces of up to ${chunkSize} characters, up to ${inFlightMax()} asked at once (made on the PC)`); return; }
    else if (cloudOn()) { chunkSize = Math.max(PIECES.CHUNK, (engine && engine.maxChars) || 300); log("pieces", `whole pieces of up to ${chunkSize} characters, up to ${inFlightMax()} asked at once (${engine.depthKnown === false ? "until the PC answers: then the PC's read-ahead" : "the PC voice: its read-ahead"})`); return; }
    else if (!onCard()) { chunkSize = PIECES.CHUNK; why = "the voice runs on the processor"; }
    else if (known) { chunkSize = Math.max(CHUNK_FLOOR, Math.min((engine && engine.maxChars) || 300, Math.round(1000 / known.ms / 10) * 10)); why = `about 1 s of card time each: ${engine.name} measured at ${known.x.toFixed(1)}× real time on the card`; }
    else { chunkSize = PIECES.CHUNK; why = "until the voice's speed on the card is measured"; }
    log("pieces", `chunks of up to ${chunkSize} characters (${why})`);
  }

  // ---- The pieces of a chapter --------------------------------------------------------------------
  function loadList(ch) {
    if (lists.has(ch)) return Promise.resolve(lists.get(ch));
    if (loading.has(ch)) return loading.get(ch);
    const build = async () => {
      // The host's pieces of the section (the reader: the chapter as the page shows it, or cut again for a voice with a
      // limit of its own; the kit: the text's pieces).
      const pieces = await D().pieces(ch, { maxChars: (engine && engine.maxChars) || 0 });
      if (!pieces) throw new Error(`${D().label(ch)} could not be read`);
      if (!lists.has(ch)) lists.set(ch, pieces);
      if (H && H.bakedOf && globalThis.BAKED && !live) {      // this chapter baked on the PC: its lines are taken from there (8 s at most are waited for it)
        const b = hostCall("bakedOf", ch); if (b) { const n = await Promise.race([BAKED.load(b).catch(() => 0), new Promise((r) => setTimeout(() => r(-1), 8000))]); if (n > 0) log("pieces", `${D().label(ch)}: ${n} lines are baked`); }
      }
      if (soundKey && !live) await SOUNDSTORE.warm(soundKey, D().id, ch, D().only || "");   // the sound made earlier, from this device's store (a reload)
      return lists.get(ch);
    };
    const p = build().finally(() => loading.delete(ch));
    loading.set(ch, p);
    return p;
  }
  const splitAt = (ch, list, k) => {
    const n = QUEUE.splitAt(list, k);
    if (n > 1 && head && head.ch === ch && head.k > k) head.k += n - 1;
    return n;
  };
  // A made piece's sound goes (too many kept, or clips mode left it behind): a clip's blob URL is
  // revoked and the stream forgets its entries, so a jump back makes it again instead of playing a
  // dead address (P3).
  // The sound store keeps a clip's URL: then it is not revoked here, and its marks stay (restore() brings it back).
  function letGo(id, m) {
    if (m.url) { STREAM.forget(id); if (!SOUNDSTORE.holds(m.url)) URL.revokeObjectURL(m.url); }
    made.delete(id);
    if (!(soundKey && SOUNDSTORE.has(soundKey, D().id, m.piece))) M().unmade(m.piece);
  }
  function reset() {
    lists.clear(); loading.clear();
    LIS().reset();
    for (const m of made.values()) if (m.url && !SOUNDSTORE.holds(m.url)) URL.revokeObjectURL(m.url);
    made.clear();
  }
  // ---- The sound store (soundstore.js) ---------------------------------------------------------------
  // A piece's sound from the store, as a made record (complete, its MP3 chunks or its clip), or null.
  function restore(p) {
    if (!soundKey || live || !p || p.pause || !kept(p)) return null;
    const r = SOUNDSTORE.get(soundKey, D().id, sp(p));
    if (!r) return null;
    const clips = STREAM.mode && STREAM.mode !== "stream";
    if (clips ? !r.url : !r.chunks.every((c) => c.mp3)) return null;
    const m = { piece: p, chunks: r.chunks.map((c) => Object.assign({}, c)), spans: r.spans, done: r.chunks.length, dur: r.dur, chars: p.speech.length, ms: 0, t0: performance.now(),
      complete: true, appended: 0, want: STREAM.run, stored: true, route: routeP(p), sig: sigOf(p) };
    if (clips) { m.url = r.url; m.offs = r.offs; }
    made.set(p.id, m);
    M().made(p, m.chunks.map(() => true), m.spans);
    pstate(p, "sound ready", { ms: 0, sec: m.dur, stored: true });
    return m;
  }
  // ---- Other marks or voices while it reads (the AI has understood the next lines; a voice was changed by hand) ----------------
  // How a line sounds, in one string: who says it with which voice, how, and what.
  const sigOf = (p) => { if (!p || p.pause) return ""; const v = personOf(p); return [v ? moodVoice(p, v) : p.lang || "", actKey(actOf(p)), p.speech, p.end || ""].join("|"); };
  // The new list of the chapter being read (its pieces know their place in the text: from, to; one that carries its number, i, as the kit's do, is numbered anew, others keep their paragraphs). What is heard now and in the next seconds stays; of the rest only the lines that really sound
  // different are made anew, and the reading never stops for it. Gives the list that is read from now on, or null when it cannot be done gently (then settingsChanged(["cast"]) starts it anew).
  let recasting = false, recasts = 0;       // (recasts: part of each order's name since then, so a line that was on its way when it was called off is not taken for the new one)
  async function recast(fresh) {
    if (state === "stopped" || live || !playhead || !STREAM.isOpen || recasting || !fresh.length || !fresh.every((p) => p.from >= 0)) return null;
    const ch = playhead.ch, myGen = gen, old = lists.get(ch), cur = old ? QUEUE.indexOf(old, playhead.id) : -1; if (cur < 0) return null;
    recasting = true;
    try {
      while (feeding) { await new Promise((r) => setTimeout(r, 10)); if (gen !== myGen || state === "stopped") return null; }
      feeding = true;                                      // (nothing goes into the stream meanwhile)
      const now = STREAM.time(), entry = new Map(STREAM.entries.filter((e) => e.run === STREAM.run).map((e) => [e.id, e])), was = new Map(old.map((p) => [p.id, p])), rate = Number(get("speed")) || 1;
      const over = (c) => old.find((p) => p.to > c) || old[old.length - 1], soon = (p) => { const e = entry.get(p.id); return !!e && (e.start - now) / rate < 2 + (globalThis.OUTLOOK ? 1.5 * OUTLOOK.guess(laneOf(routeP(p)), estimateSec(p)) : 3); };
      const other = (p) => { const m = made.get(p.id); return !was.has(p.id) || (!!m && m.sig != null && m.sig !== sigOf(p)); };
      let keep = old[cur].to; for (const p of fresh) if (p.to > keep && other(p)) { const o = was.get(p.id) || over(p.from); if (soon(o)) keep = Math.max(keep, o.to); }
      for (let again = true; again;) { again = false; const x = fresh.find((p) => p.from < keep && p.to > keep); if (x) { const o = over(x.to - 1); if (o.to > keep) { keep = o.to; again = true; } } }
      const list = old.filter((p) => p.to <= keep).concat(fresh.filter((p) => p.from >= keep)).map((p, i) => (p.i === undefined || p.i === i ? p : Object.assign({}, p, { i, parts: p.parts.map((x) => Object.assign({}, x, { para: i })) })));
      const first = list.findIndex((p) => p.from >= keep), stay = new Set(list.map((p) => p.id)), gone = [], cancel = [];
      if (first >= 0) for (const p of list.slice(first)) if (other(p) && made.has(p.id)) gone.push(p.id);
      for (const p of old) if (p.from >= keep && !stay.has(p.id) && made.has(p.id)) gone.push(p.id);
      const drop = new Set(gone); let k = first < 0 ? list.length : first; while (k < list.length && entry.has(list[k].id) && !drop.has(list[k].id)) k++;      // k: the first one that has to go into the stream (again)
      const out = STREAM.entries.find((e) => e.run === STREAM.run && e.start > now && (drop.has(e.id) || QUEUE.indexOf(list, e.id) >= k));
      if (out && !(await STREAM.cutAt(out.id))) return null; if (gen !== myGen || state === "stopped") return null;
      for (const id of gone) { const rec = making.get(id); if (rec) { for (const j of rec.jobs.values()) { clearTimeout(j.timer); cancel.push(j.id); } making.delete(id); } letGo(id, made.get(id)); }
      for (const p of list.slice(k)) { const m = made.get(p.id); if (m) { m.run = -1; m.appended = 0; } }
      recasts++; if (cancel.length && engine && engine.drop) engine.drop(cancel);
      lists.set(ch, list); if (!head || head.ch === ch) head = { ch, k };
      log("playback", `the next lines have other voices or moods: ${gone.length} made anew, from ${out ? sec((out.start - now) * 1000) + " s ahead" : "where nothing was made yet"}; the reading goes on`);
      return list;
    } finally { recasting = false; feeding = false; if (gen === myGen && state !== "stopped") { pump(); feed(); } }
  }
  // Sound made for the one stream cannot be used as clips, nor the other way round (Background playback was switched between two readings of the same text): it is made or fetched again.
  const fits = (m) => !m.complete || !STREAM.mode || (STREAM.mode === "stream" ? m.chunks.every((c) => c.audio || c.mp3) : !!m.url || m.chunks.every((c) => c.audio));
  const madeOrStored = (p) => { const m = made.get(p.id); if (m && !fits(m)) { letGo(p.id, m); return restore(p); } return m || restore(p); };
  // Its sound is on hand (made, or in the store): such a joined piece is never split (QUEUE.move, place, start2).
  const keepWhole = (p) => { const m = made.get(p.id); return !!(m && m.complete && !m.hold) || (!!soundKey && !live && kept(p) && SOUNDSTORE.has(soundKey, D().id, sp(p))); };
  // A piece all in the stream (its MP3 chunks, or its clip) goes into the store (not a placeholder: the device's or skipped).
  function storeIt(m, ch) {
    if (m.stored || !soundKey || live || m.piece.pause || !m.complete || m.hold || !kept(m.piece)) return;
    const clips = STREAM.mode !== "stream";
    if (clips ? !m.url : !m.chunks.every((c) => c.mp3)) return;
    SOUNDSTORE.put(soundKey, D().id, { ch, piece: sp(m.piece), dur: m.dur, url: clips ? m.url : null, offs: clips ? m.offs : null, spans: m.spans,
      chunks: m.chunks.map((c) => ({ text: c.text, chars: c.chars, mp3: c.mp3, dur: c.dur, tail: c.tail || 0, words: c.words || null, sampleRate: c.sampleRate, peak: c.peak, seed: c.seed })) });
    m.stored = true;
  }
  // What the store lets go first: another voice or book, then the farthest from the reading place (the pieces just
  // ahead of it, up to 80, never).
  SOUNDSTORE.near = (r) => {
    if (r.sk !== soundKey || r.book !== D().id) return 1e9;
    const at = playhead || head || last;
    if (!at) return 1e6;
    if (r.ch !== at.ch) return (r.ch > at.ch ? r.ch - at.ch : (at.ch - r.ch) * 2) * 1000;
    const list = lists.get(at.ch), k = list ? QUEUE.indexOf(list, r.id) : -1;
    const pk = list && playhead ? QUEUE.indexOf(list, playhead.id) : head ? head.k : 0;
    if (k < 0) return 500;
    return k >= pk ? (k - pk <= 80 ? 0 : k - pk) : (pk - k) * 2;
  };
  SOUNDSTORE.inUse = (url) => STREAM.entries.some((e) => e.url === url);
  // Seconds of sound ready from the playhead: the stream's, then the pieces after it already made or stored, in
  // order, up to the first one missing (a tap into stored sound counts it at once, while it goes into the stream).
  // Stopped: the finished sound that is kept from the place on where Play would start (BR-24: it said 0 beside green marks).
  function readyStopped() {
    if (live || !soundKey) return 0; const l = lists.get(shownCh()), para = Number(hostCall("para")) || 0; if (!l) return 0;
    let k = l.findIndex((p) => p.parts.some((x) => x.para >= para)), s = 0; if (k < 0) return 0;
    for (; k < l.length; k++) { const p = l[k]; if (p.pause) { s += PAUSE_SEC; continue; } const m = made.get(p.id), r = m && m.complete ? m : kept(p) ? SOUNDSTORE.peek(soundKey, D().id, sp(p)) : null; if (!r) break; s += r.dur; }
    return s;
  }
  function readyNow() {
    if (live) return null;
    let s = STREAM.ahead();
    if (!head || !STREAM.isOpen) return s;
    let { ch, k } = head, list = lists.get(ch), n = 0;
    while (list && n < 400) {
      if (k >= list.length) { if (!get("continueChapters") || ch + 1 >= D().count) break; ch++; k = 0; list = lists.get(ch); continue; }
      const p = list[k], m = made.get(p.id);
      if (p.pause) s += PAUSE_SEC;
      else if (m && m.complete) s += m.run === STREAM.run ? m.chunks.slice(Math.min(m.appended, m.chunks.length)).reduce((a, c) => a + (c.dur || 0), 0) : m.dur;
      else { const r = soundKey && kept(p) ? SOUNDSTORE.peek(soundKey, D().id, sp(p)) : null; if (!r) break; s += r.dur; }
      k++; n++;
    }
    return s;
  }

  // ---- Other languages: which voice says each piece (OTHER-LANGUAGES.md) --------------------------------------
  // The choice for a language (settings langVoice, as the Voice Kit's player.js reads it): { kind: "kokorozh" | "piperzh"
  // | "device" | "skip", voice, set }. Chinese: Kokoro's man unless another is chosen; the others: the device's best.
  const MAIN = Object.freeze({ kind: "main", lang: null });
  function langChoice(l, sex) {
    const all = get("langVoice") || {}, c = typeof all[l] === "string" ? all[l] : "", set = !!c && c !== "auto";
    const k = c.indexOf(":"), kind = k < 0 ? c : c.slice(0, k), voice = k < 0 ? "" : c.slice(k + 1);
    if (kind === "skip") return { kind, voice: "", set };
    if (kind === "device") return { kind, voice, set };
    if (l === "zh" && kind === "piperzh" && ENGINE.get("piperzh")) return { kind, voice: "zh_CN-huayan-medium", set };
    const K = ENGINE.get("kokorozh");
    // Automatic (nothing chosen, or "auto"; 2026-12-21, Jon: "that way you will know to use a male or female Chinese voice
    // alongside it"): Kokoro's Chinese woman beside a woman's reading voice, its man beside a man's or an unknown one.
    if (l === "zh" && K) {
      if (K.valid(voice)) return { kind: "kokorozh", voice, set };
      const g = sex || mainGender();
      return { kind: "kokorozh", voice: g === "female" ? K.DEFAULT.woman : K.DEFAULT.man, set, auto: true, gender: g };
    }
    return { kind: "device", voice: "", set };
  }
  // The reading voice's gender: "male", "female" or "" (the engine's own gender(voice), else ENGINE.genderOf by its naming;
  // the PC's voice: the voice the PC makes).
  function mainGender() {
    if (!engine) return "";
    const o = engineOpts || {};
    try {
      if (engine.id === "cloud") { const C = globalThis.CLOUDVOICE, v = o.pcVoice || (C && C.info && C.info.chosen ? C.info.chosen.voice : C && C.choice ? C.choice(o).voice : ""); return ENGINE.genderOf ? ENGINE.genderOf(v) : ""; }
      if (typeof engine.gender === "function") return engine.gender(o.voice) || "";
      return ENGINE.genderOf ? ENGINE.genderOf(`${engine.id}:${o.voice || ""}`) : "";
    } catch (e) { return ""; }
  }
  // Chinese made by a model: the PC's request for it, this device's engine for it, and its name in plain words.
  const zhPC = (c) => (c.kind === "piperzh" ? { engine: "piper", voice: "zh_CN-huayan-medium", runOn: "cpu" } : { engine: "kokorozh", voice: c.voice, runOn: "cpu" });
  const zhHere = (c) => { const id = c && c.kind === "piperzh" ? "piperzh" : "kokorozh"; return c && ENGINE.get(id) ? { id, opts: { voice: c.voice, runOn: "cpu" } } : null; };
  function zhName(c) {
    const K = ENGINE.get("kokorozh"), v = c && c.kind === "kokorozh" && K && K.nameOf ? K.nameOf(c.voice) : "";
    return c && c.kind === "piperzh" ? "Piper Chinese (Huayan)" : `Kokoro Chinese${v ? ", " + v : ""}`;
  }
  // The same in plain words (plan 4.4: no family names on the main screens): "Natural voice (man, middle)", "Light voice (Huayan)".
  function zhPlain(c) {
    const K = ENGINE.get("kokorozh"), v = c && c.kind === "kokorozh" && K && K.VOICES ? K.VOICES.find((x) => x.id === c.voice) : null;
    const name = v ? v.name.charAt(0).toLowerCase() + v.name.slice(1) : c ? c.voice : "";
    return c && c.kind === "piperzh" ? "Light voice (Huayan)" : `Natural voice (${name})`;
  }
  const HOW_TO_ADD = "To add one: on Windows, Settings → Time & language → Speech → Add voices; on Android, Settings → Text-to-speech → the engine's settings → Install voice data.";
  const noVoice = (lang) => `This ${devWord()} has no voice for ${PIECES.langName(lang)}: those parts are skipped. ${HOW_TO_ADD}`;
  // The reading voice says this language itself: a browser voice chosen in that language (a Chinese book read with
  // Google's Mandarin, 2026-12-20 12:15 AM), or a model voice that lists it. Then it reads those pieces, unless another
  // voice was chosen for the language.
  function mainSpeaks(lang) {
    if (!engine || !lang) return false;
    if (live) { const W = engine, v = W.voice, tags = (W.LANG_TAGS && W.LANG_TAGS[lang]) || [lang], t = v ? String(v.lang || "").toLowerCase().replace(/_/g, "-") : ""; return !!t && tags.some((w) => t === w || t.startsWith(w + "-")); }
    return Array.isArray(engine.langs) && engine.langs.includes(lang);
  }
  // The last guard (Jon, 2026-12-21: V1.0.961 read a Chinese book to an English voice, "Chinese letter" for every
  // character): what goes to the reading voice never holds Chinese, Japanese or Korean letters unless it speaks one of
  // those languages (the pieces never give it any: pieces.js cuts them out into pieces of their own). Any that got there
  // anyway (a spelling rule that writes them, say) go as spaces (the length kept, so the marks stay in place), said once.
  const CJK_ANY = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u, CJK_ALL = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/gu;
  let guardSaid = false;
  function forMain(text, route) {
    const t = String(text == null ? "" : text);
    if (route && route.cast && /^(kokorozh|piperzh):/.test(route.cast)) return t;      // (a character with a Chinese voice)
    if (!CJK_ANY.test(t) || mainSpeaks("zh") || mainSpeaks("ja") || mainSpeaks("ko")) return t;
    if (!guardSaid) { guardSaid = true; log("voice", `Chinese, Japanese or Korean letters in a piece for ${engine ? engine.name : "the reading voice"} left out (it cannot say them): "${t.slice(0, 60)}"`); }
    return t.replace(CJK_ALL, " ");
  }
  let routes = new Map();            // lang, or "lang|sex" for a character -> route (its rk), for this reading (start() and a settings change start it again)
  const alts = new Map();            // engine id -> { id, engine, opts, key, ready, loading, failed }: this device's Chinese voice
  // The route of a language for this reading: { kind: "main" | "pc" | "alt" | "device" | "skip", lang, ... }.
  function routeFor(lang, sex) {
    if (!lang) return MAIN;
    const rk = sex ? lang + "|" + sex : lang;
    if (routes.has(rk)) return routes.get(rk);
    const c = langChoice(lang, sex), name = PIECES.langName(lang);
    let r;
    if (c.kind === "skip") r = { kind: "skip", lang, why: `${name} is set to Don't read (Settings → Voice → Other languages): those parts are skipped.` };
    else if (mainSpeaks(lang) && !c.set) r = Object.assign({}, MAIN, { lang, own: true });
    else if (lang === "zh" && c.kind !== "device") {
      const key = `${c.kind}:${c.voice}`;
      if (engine && engine.id === "cloud") r = { kind: "pc", lang, c, key, over: zhPC(c), name: `${zhName(c)} on ${pcName()}` };
      // An app's own voice made on the PC (engine.pc: Home Link's conversation voice): the PC voice service makes the Chinese
      // too (the PC engine with that voice), this device when the PC cannot (altFailed).
      // (Jon: "if I'm using the desktop voice setting, you have it generate both English and Chinese"; the reader too.) Each
      // piece goes with `over`, so a PC engine that loads only its own voices still makes the Chinese one.
      else if (engine && engine.pc && pcRelay() && ENGINE.get("cloud") && globalThis.CLOUDVOICE) { const o = zhPC(c); r = { kind: "alt", lang, c, key, alt: altFor({ id: "cloud", opts: { pcVoice: `${o.engine}:${o.voice}`, pcChip: o.runOn } }), over: o, name: `${zhName(c)} on ${pcName()}`, onPC: true }; }
      else { const h = zhHere(c); r = h ? { kind: "alt", lang, c, key, alt: altFor(h), name: zhName(c) } : deviceRoute(lang, ""); }
    } else r = deviceRoute(lang, c.voice);
    r = Object.assign({}, r, { rk });
    routes.set(rk, r);
    log("voice", `${name}: ${r.kind === "main" ? `read by ${engine ? engine.name : "the reading voice"}${r.langVoice != null ? ` with ${r.name || "the device's voice for it"}` : ""}` : r.kind === "pc" ? `made on ${pcName()} with ${r.over.engine} ${r.over.voice}` : r.kind === "alt" ? `made on this ${devWord()} with ${r.name}` : r.kind === "device" ? `said by this ${devWord()}'s own voice${r.name ? ` (${r.name})` : ""}` : r.why}`);
    if (r.kind === "pc") warmPC();
    return r;
  }
  // Another script said by the device's own voice: by the reading voice itself when it is the browser's (with the
  // device's voice for that language), else between the model voice's pieces; none here: skipped.
  function deviceRoute(lang, want) {
    const W = ENGINE.get("webspeech"), listed = !!(W && W.list && W.list.length), v = listed ? W.pickFor(lang, want) : null;
    if (live) return v ? Object.assign({}, MAIN, { lang, langVoice: want || "", name: v.name }) : { kind: "skip", lang, why: noVoice(lang) };
    if (!W || (listed && !v)) return { kind: "skip", lang, why: noVoice(lang) };
    return { kind: "device", lang, langVoice: want || "", name: v ? v.name : "" };
  }
  // This device's Chinese voice: one record per engine, loaded when its first piece is near (loadAlt).
  function altFor(h, slot) {
    const sk = slot || h.id;
    let a = alts.get(sk);
    if (slot && a && a.engine === ENGINE.get(h.id)) return a;                      // (a cast's: one load for all its voices; each piece names its own)
    if (!a) { a = { id: h.id, engine: ENGINE.get(h.id), opts: h.opts, key: "", ready: false, loading: null, failed: "", cast: !!slot }; alts.set(sk, a); }
    if (a.engine !== ENGINE.get(h.id)) { a.engine = ENGINE.get(h.id); a.ready = false; a.loading = null; a.failed = ""; }   // registered again (an app's, a test's): the new one
    if (JSON.stringify(h.opts) !== JSON.stringify(a.opts)) { a.opts = h.opts; a.ready = false; a.loading = null; }
    return a;
  }
  // Load it (once; its progress on the status line); a voice that cannot start hands its pieces on (altFailed).
  function loadAlt(a) {
    if (a.ready || a.failed) return Promise.resolve(a.ready);
    if (a.loading) return a.loading;
    const t0 = performance.now(), myGen = gen, key = JSON.stringify(a.opts);
    a.key = key;
    const what = a.cast ? "the characters" : "the Chinese parts";
    log("voice", `${a.engine.name} (${a.opts.voice || a.opts.pcVoice}) is started for ${what}`);
    const init = () => {
      const q = a.engine.init(Object.assign({}, a.opts, { pace: get("pace") }));
      if (a.id !== "cloud") return q;                 // this device: as long as its first download takes (the status line shows it)
      return Promise.race([q, new Promise((res, rej) => setTimeout(() => rej(new Error(`it did not answer in ${PC_WAIT_MS / 1000} s`)), PC_WAIT_MS))]);
    };
    const p = a.loading = Promise.resolve().then(init).then(() => {
      if (a.loading !== p) return a.ready;
      a.ready = true; a.loading = null;
      log("voice", `${a.engine.name} (${a.opts.voice || a.opts.pcVoice}) ready for ${what} in ${sec(performance.now() - t0)} s${a.engine.copies > 1 ? `, ${a.engine.copies} copies` : ""}`);
      if (a.id === "cloud" && typeof a.engine.warm === "function") for (const r of routes.values()) if (r.alt === a && r.over) a.engine.warm(r.over);   // the PC loads the Chinese voice ahead
      if (gen === myGen && state !== "stopped") { if (live) say(); else { pump(); feed(); } refresh(); }
      return true;
    }, (e) => {
      if (a.loading !== p) return false;
      a.loading = null;
      altFailed(a, firstLine((e && e.message) || e).slice(0, 200) || "unknown error", myGen);
      return false;
    });
    return p;
  }
  // The Chinese voice cannot start here: the device's own Chinese voice says the Chinese parts, else they are skipped.
  function altFailed(a, why, myGen) {
    a.failed = why;
    log("error", `${a.engine.name} could not start for ${a.cast ? "the characters" : "the Chinese parts"}: ${why}`);
    if (a.id === "cloud") { try { a.engine.stop(); } catch (x) {} }
    for (const [l, r] of routes) {
      if (r.kind !== "alt" || r.alt !== a) continue;
      const h = a.id === "cloud" ? zhHere(r.c) : null;   // the PC could not: this device makes the Chinese parts
      if (h) {
        routes.set(l, { kind: "alt", lang: r.lang, rk: l, c: r.c, key: r.key, alt: altFor(h), name: zhName(r.c) });
        const note = `${Cap(pcName())} could not make the Chinese parts (${why}): this ${devWord()} makes them.`;
        log("voice", note);
        if (gen === myGen && state !== "stopped") status(note);
        continue;
      }
      const d = deviceRoute(r.lang, "");
      const next = d.kind === "skip" ? { kind: "skip", lang: r.lang, why: `The Chinese voice could not start (${why}): the Chinese parts are skipped.` } : d;
      routes.set(l, Object.assign({}, next, { rk: l }));
      const note = next.kind === "skip" ? next.why : `The Chinese voice could not start (${why}): ${next.name || `this ${devWord()}'s own voice`} says the Chinese parts.`;
      log("voice", note);
      if (gen === myGen && state !== "stopped") status(note);
    }
    // A character's voice that cannot start: the narrator's voice says those lines from now on, said once.
    for (const [k, r] of castRoutes) {
      if (r.kind !== "alt" || r.alt !== a) continue;
      castRoutes.set(k, Object.assign({}, MAIN, { cast: k, name: "", gone: true }));
      const note = `${r.name} could not start (${why}): the narrator's voice says those lines.`;
      log("voice", note);
      if (gen === myGen && state !== "stopped") status(note);
    }
    if (gen === myGen && state !== "stopped") { if (live) say(); else { pump(); feed(); } }
  }
  // The PC is asked to load the Chinese voice as the reading starts (once it is connected), so its first piece waits less.
  function warmPC() {
    if (!engine || engine.id !== "cloud" || !engineLoaded || typeof engine.warm !== "function") return;
    for (const r of routes.values()) if (r.kind === "pc" && !r.warmed) r.warmed = engine.warm(r.over);
    for (const r of castRoutes.values()) if (r.over && r.kind === "main" && !r.warmed) r.warmed = engine.warm(r.over);
  }

  // ---- A cast (2026-12-22, the narrator and the voices of the characters; the contract with the Book reader, VOICE-SYSTEM.md "Voices that act") ------
  // A piece may carry who (whose words; none = the narrator's), mood, loud (whisper / soft / loud / shout), pace (slow / fast) and sound (a laugh, a sigh).
  // The host's voiceOf(who, lang) names that person's voice at once: { voice: "engine:id", pace, gain, moods, name } or null (the reading voice; for another
  // language its voice of the same sex). actingLevel() 0 ... 1 says how much of mood, loudness and pace is used. Nothing of it given = as ever.
  // The voice of a piece is its route, as for another language: the reading voice's engine with another voice name (free: Kokoro, Supertonic and Pocket
  // take a voice with every piece; the PC: `over`), else another engine beside it (alts). All sound goes into the one stream, in reading order.
  const castRoutes = new Map();      // "engine:voice" -> route
  const PC_KINDS = { nano: "cuda", kokoro: "cuda", piper: "cuda", supertonic: "cuda", kokorozh: "cpu" };
  const level = () => { const v = H && H.actingLevel ? Number(hostCall("actingLevel")) : 1; return v >= 0 && v <= 1 ? v : 1; };
  // A voice of the Voice Manager ("mine:12") is another voice with its own pitch, speed, effects and moods: VOICES.resolve says which (null: not known here).
  const known = (v) => { if (!/^mine:/.test(v.voice)) return v; const r = globalThis.VOICES && VOICES.resolve ? VOICES.resolve(v.voice) : null; return r ? Object.assign({}, r, v, { voice: r.voice, name: v.name || r.name, moods: Object.assign({}, r.moods, v.moods) }) : v; };
  const personOf = (p) => { const v = p && p.who && H && H.voiceOf && !live ? hostCall("voiceOf", p.who, p.lang || null, p) : null; return v && v.voice ? known(v) : null; };
  const splitVoice = (id) => { const x = ENGINE.parse(id); return x.engine === "clip" || x.engine === "pocket" ? { engine: "pocket", voice: String(id) } : x; };   // ("clip:up:…" is Pocket TTS with that clip)
  // The route of a piece: its person's voice, else its language's, else the reading voice.
  // A line that was baked on the PC (baked.js) comes from there, whoever says it: a route of its own, its "voice" only hands the finished sound over.
  const bakedR = (p) => { const b = globalThis.BAKED && !live ? BAKED.of(p) : null; return b ? b.route || (b.route = { kind: "alt", baked: b, lang: null, key: `baked ${b.ch.info.made}`, name: "", alt: { id: "baked", engine: BAKED.engine, opts: {}, ready: true } }) : null; };
  function routeP(p) {
    if (!p || p.pause) return MAIN;
    const b = bakedR(p); if (b) return b;
    const v = personOf(p);
    if (v) { const r = castRoute(moodVoice(p, v), v.name || ""); return r.gone && p.lang ? routeFor(p.lang) : r; }
    if (!p.lang) return MAIN;
    const own = p.who && H && H.voiceOf && !live ? hostCall("voiceOf", p.who, null, p) : null;      // a character's words in another language: that language's voice of the same sex
    return routeFor(p.lang, own && own.voice ? sexOf(own.voice) : "");
  }
  const sexOf = (id) => { const x = splitVoice(id), E = ENGINE.get(x.engine); try { const g = E && typeof E.gender === "function" ? E.gender(x.voice) : ENGINE.genderOf(`${x.engine}:${x.voice}`); return g === "male" || g === "female" ? g : ""; } catch (e) { return ""; } };
  // A person with a set of moods (one voice made angry, sad, whispering ...): the one for this line, when there is acting at all.
  const moodVoice = (p, v) => { const set = v.moods, k = level(); if (!set || !(k > 0)) return v.voice; return (p.loud === "whisper" && set.whisper) || (p.loud === "shout" && set.shout) || (p.mood && k >= 0.3 && set[p.mood]) || v.voice; };
  function castRoute(id, person) {
    if (castRoutes.has(id)) return castRoutes.get(id);
    const x = splitVoice(id), E = ENGINE.get(x.engine), name = person || (ENGINE.voiceLabel ? ENGINE.voiceLabel(x.engine === "pocket" ? "pocket:" + x.voice : id) : id);
    const over = PC_KINDS[x.engine] ? { engine: x.engine, voice: x.voice, runOn: x.engine === "kokorozh" ? "cpu" : (engineOpts && engineOpts.pcChip) || (globalThis.CLOUDVOICE && CLOUDVOICE.info && CLOUDVOICE.info.chosen ? CLOUDVOICE.info.chosen.runOn : PC_KINDS[x.engine]) } : null;
    const onPC = !!(engine && (engine.id === "cloud" || engine.pc));
    let r;
    if (engine && engine.id === "cloud" && over) r = { kind: "main", over };                                      // the PC's voice reads, the PC makes this one too
    else if (engine && E === engine) r = { kind: "main", voice: x.voice };                                       // the same engine with another voice
    else if (onPC && over && pcRelay() && ENGINE.get("cloud") && globalThis.CLOUDVOICE) r = { kind: "alt", over, alt: altFor({ id: "cloud", opts: { pcVoice: `${x.engine}:${x.voice}`, pcChip: over.runOn } }, "cloud cast") };
    else if (E) r = { kind: "alt", voice: x.voice, alt: altFor({ id: E.id, opts: Object.assign({ voice: x.voice }, E.id === "kokoro" || E.id === "supertonic" ? { runOn: get("runOn") || "cpu", precision: get("precision") || (get("runOn") === "gpu" ? "fp32" : "q8"), steps: get("steps") } : { runOn: "cpu" }) }, E.id + (E.can && E.can.oneVoice ? " " + x.voice : "") + " cast") };
    else { r = { kind: "main", gone: true }; log("voice", `the voice ${id} is not in this build: the narrator's voice says those lines`); }
    r = Object.assign({ lang: null, cast: id, key: "cast " + id, name }, r);
    castRoutes.set(id, r);
    log("voice", `${person || "a character"}: ${r.gone ? "no voice of its own here" : `${id}${r.kind === "alt" ? ` by ${r.alt.engine.name}` : r.over ? ` on ${pcName()}` : ""}`}`);
    warmPC();
    return r;
  }
  // How a piece is said: { mood, loud, pace, sound, tempo, gain, level } (calm: null).
  const TEMPO = { slow: 0.88, fast: 1.14 };
  function actOf(p) {
    if (!p) return null;
    const k = level(), v = personOf(p), sh = v ? (v.shape && globalThis.SHAPE ? SHAPE.clean(v.shape) : null) : p.lang ? null : shapeMain, own = v ? { pace: Number(v.pace) > 0 ? Number(v.pace) : 1, gain: Number(v.gain) > 0 ? Number(v.gain) : 1 } : { pace: 1, gain: 1 };
    const a = { mood: k > 0 ? String(p.mood || "") : "", loud: k > 0 ? String(p.loud || "") : "", sound: k > 0 ? String(p.sound || "") : "", level: k, tempo: own.pace * (sh ? sh.speed : 1) * (1 + ((TEMPO[p.pace] || 1) - 1) * k), gain: own.gain, shape: sh ? Object.assign({}, sh, { speed: 1 }) : null, shapeKey: sh ? SHAPE.key(Object.assign({}, sh, { speed: 1 })) : "" };
    return a.shapeKey || a.mood || a.loud || a.sound || Math.abs(a.tempo - 1) > 0.005 || Math.abs(a.gain - 1) > 0.005 ? a : null;
  }
  const actKey = (a) => (a ? ` #act ${a.mood}|${a.loud}|${a.sound}|${a.tempo.toFixed(2)}|${a.gain.toFixed(2)}|${a.level.toFixed(2)}${a.shapeKey ? "|" + a.shapeKey : ""}` : "");
  const PACED = new Set(["kokoro", "kokorozh", "supertonic", "piper", "piperzh", "cloud"]);
  const madeBy = (r, E) => (r && r.over ? r.over.engine : E && E.id === "cloud" ? ((globalThis.CLOUDVOICE && CLOUDVOICE.info && CLOUDVOICE.info.chosen) || {}).engine || "" : E ? E.id : ""), paced = (r, E) => !!E && PACED.has(E.id) && madeBy(r, E) !== "nano";   // (the voice that acts has no speed of its own)
  // these take the speed themselves; for the others the finished sound is made faster or slower, the pitch kept
  // The PC could not make a Chinese piece: this device makes the Chinese parts from now on (the reading goes on).
  function pcFailed(rec, e) {
    const r = rec.route, why = firstLine((e && e.message) || e).slice(0, 200);
    if (routes.get(r.rk) === r) {
      const h = zhHere(r.c), next = h ? { kind: "alt", lang: r.lang, c: r.c, key: r.key, alt: altFor(h), name: zhName(r.c) } : deviceRoute(r.lang, "");
      routes.set(r.rk, Object.assign({}, next, { rk: r.rk }));
      log("error", `${pcName()} could not make piece ${rec.name} (Chinese): ${why}; this ${devWord()} makes the Chinese parts`);
      status(`${Cap(pcName())} could not make the Chinese parts (${why}): this ${devWord()} makes them.`);
    }
    if (made.get(rec.piece.id) === rec.m && !rec.m.complete) made.delete(rec.piece.id);   // its chunks again, for this device's voice
    pump(true);
  }
  // The reading voice, loaded when a piece first needs it (it is not loaded at Play when the reading starts on a piece
  // another voice makes: a model voice of this device only).
  function wakeMain() {
    if (engineReady || live || !engine) return engineReady;
    const myGen = gen;
    log("voice", `${engine.name} is loaded now: a piece for it comes up`);
    const p = loadEngine();
    p.then(() => { if (gen !== myGen || state === "stopped") return; chooseChunk(); LIS().begin(); pump(); feed(); refresh(); },
      (e) => { if (gen !== myGen || state === "stopped") return; if (settingFailed(e)) stop(firstLine(e.message), true); else giveUp(`The voice could not be loaded: ${firstLine(e.message)}`); });
    return p;
  }
  // The engine a route's pieces are made by, when it is ready to make them now (else null, and it is started).
  function makerOf(r) {
    if (r.kind === "alt") { if (r.alt.ready) return r.alt.engine; loadAlt(r.alt); return null; }
    if (r.kind === "main" || r.kind === "pc") { if (engineLoaded && !recovering) return engine; if (!engineReady && !recovering) wakeMain(); return null; }
    return null;
  }
  // The options a piece's chunks are made with.
  function optsOf(r, a) {
    if (r.baked) return { baked: r.baked };
    const E = r.kind === "alt" ? r.alt.engine : engine;
    let o = r.kind === "alt" ? Object.assign({}, r.alt.opts, { pace: get("pace") }, r.over ? { over: r.over } : {}) : r.kind === "pc" ? Object.assign({}, engineOpts, { over: r.over }) : engineOpts;
    if (r.cast && !r.gone) o = Object.assign({}, o, r.over ? { over: r.over } : { voice: r.voice });
    if (a) o = Object.assign({}, o, { mood: a.mood, loud: a.loud, sound: a.sound, acting: a.level }, paced(r, E) ? { pace: (Number(o && o.pace) || 1) * a.tempo } : {});
    return o;
  }
  // The voice that says a piece, in words, when it is not the reading voice ("" for the reading voice's own): the kit's bars.
  let heardP = null, heardVoice = "";      // the piece whose sound is heard now (its words or its sound), and its voice
  function heardNow(piece) {
    if (!piece || piece === heardP) return;
    if (heardP && heardP.id !== piece.id) pstate(heardP, "done", { voice: heardVoice });
    heardP = piece; heardVoice = otherVoiceName(piece);
    pstate(piece, "playing", { voice: heardVoice });
  }
  function otherVoiceName(p) {
    if (!p || (!p.lang && !p.who)) return "";
    const r = routeP(p);
    if (r.cast) return r.name || "";
    if (!p.lang) return "";
    if (r.kind === "pc" || r.kind === "alt" || r.kind === "device" || (r.kind === "main" && r.name)) return r.name || `this ${devWord()}'s ${PIECES.langName(p.lang)} voice`;
    return "";
  }
  // The voice that says the piece being heard, in words, when it is not the reading voice (the bar's technical line).
  function otherVoice(p) {
    if (!p || (!p.lang && !p.who)) return "";
    const r = routeP(p);
    if (r.cast) return r.name || "";
    if (!p.lang) return "";
    const name = PIECES.langName(p.lang);
    if (r.kind === "pc" || r.kind === "alt") return `${name}: ${r.name}${r.kind === "alt" && !r.onPC ? " (processor)" : ""}`;
    if (r.kind === "device" || (r.kind === "main" && r.name)) return `${name}: ${r.name || `this ${devWord()}'s voice`}`;
    if (r.kind === "skip") return `${name}: not read`;
    return "";
  }
  // The sound store's view of a piece: a piece made by another voice is kept with that voice (another Chinese voice is
  // other sound); a piece the device says (or skips) is never kept.
  const kept = (p) => { if (!p || (!p.lang && !p.who)) return true; const k = routeP(p).kind; return k === "main" || k === "pc" || k === "alt"; };
  function sp(p) {
    const b = p && bakedR(p); if (b) return { id: p.id, speech: `${p.speech} #voice ${b.key}` };
    if (!p || (!p.lang && !p.who && !p.mood && !p.loud && !p.pace && !p.sound)) return p;
    const r = routeP(p), a = actKey(actOf(p));
    return r.key || a ? { id: p.id, speech: `${p.speech}${r.key ? ` #voice ${r.key}` : ""}${a}` } : p;
  }
  // Another voice's piece at the reading voice's rate and loudness (Jon: "Insert it as smoothly as you can"): the level of
  // speech is the 60th percentile of the 50 ms frames that are not quiet; the reading voice's is the median of its last
  // pieces; another voice's piece is scaled to it, between half and twice, never past a 0.98 peak (the Voice Kit's rule).
  let levels = [];
  const voiceLv = new Map();          // a character's voice -> the levels of its last pieces: brought to the narrator's as a whole, so a loud word stays loud
  const median = (xs) => xs.slice().sort((x, y) => x - y)[Math.floor(xs.length / 2)];
  function levelOf(a, rate) {
    const n = Math.max(1, Math.round((rate || 24000) / 20)), f = [];
    for (let s = 0; s + n <= a.length; s += n) { let e = 0; for (let k = s; k < s + n; k++) e += a[k] * a[k]; const v = Math.sqrt(e / n); if (v > 0.01) f.push(v); }
    if (f.length < 4) return 0;
    f.sort((x, y) => x - y);
    return f[Math.floor(f.length * 0.6)];
  }
  function shape(m, i, r) {
    const route = m.route || MAIN;
    if (!r || !r.audio || !r.audio.length) return r;
    if (route.kind === "main" && !route.cast) { const lv = levelOf(r.audio, r.sampleRate); if (lv > 0) { levels.push(lv); if (levels.length > 6) levels.shift(); } return r; }
    let audio = r.audio, rate = r.sampleRate;
    const to = engineLoaded && engine && engine.sampleRate > 0 ? engine.sampleRate : 0;   // (not known yet: the reading voice not loaded; Chrome plays mixed rates too)
    if (to && rate && to !== rate) { audio = ENGINE.resample(audio, rate, to); if (!stats.resampled) log("playback", `${route.cast ? route.name : PIECES.langName(m.piece.lang)} sound at ${rate} Hz is made ${to} Hz, the reading voice's (one rate in the stream)`); stats.resampled++; rate = to; }
    let lv = levelOf(audio, rate);
    if (route.cast && lv > 0) { const l = voiceLv.get(route.cast) || []; l.push(lv); if (l.length > 8) l.shift(); voiceLv.set(route.cast, l); lv = median(l); }
    const ref = levels.length ? median(levels) : route.cast ? 0.11 : 0;        // (nothing of the narrator yet: the usual level of a voice)
    if (lv > 0 && ref > 0) {
      let peak = 0;
      for (let k = 0; k < audio.length; k++) { const v = Math.abs(audio[k]); if (v > peak) peak = v; }
      const g = Math.min(route.cast ? 3.2 : 2, Math.max(route.cast ? 0.3 : 0.5, ref / lv), peak > 0 ? 0.98 / peak : 2);
      if (Math.abs(g - 1) >= 0.08) {
        const out = audio === r.audio ? new Float32Array(audio.length) : audio;
        for (let k = 0; k < audio.length; k++) out[k] = audio[k] * g;
        audio = out;
        if (i === 0 && !route.cast) log("playback", `piece ${m.piece.id} (${PIECES.langName(m.piece.lang)}) at the reading voice's loudness: ×${g.toFixed(2)}`);
      }
    }
    return audio === r.audio && rate === r.sampleRate ? r : Object.assign({}, r, { audio, sampleRate: rate });
  }

  // ---- Joins (2026-12-22): the voice's own silence is cut off each sound (ENGINE.trim) and a pause of our own put after it, by what ends there: inside a
  // sentence, a clause, a sentence, a paragraph. piece.gap (seconds) or piece.end ("join" | "clause" | "sentence" | "para" | "scene") from the host win;
  // else a piece that goes on in the same paragraph ends as its last sign says, any other one ends a paragraph. The setting `pauses` (1 = these; 0.5 =
  // half as long) stretches them, Talking speed shortens them. The pause is part of the sound (c.tail: the word times leave it out).
  const GAP = { none: 0.05, join: 0.05, clause: 0.13, sentence: 0.33, para: 0.6, scene: 1, section: 1 };
  const endsHow = (t) => (/[.!?…。！？]["'”’)\]»」』]*\s*$/.test(t) ? "sentence" : /[,;:—–，；：、]["'”’)\]»」』]*\s*$/.test(t) ? "clause" : "none");
  function gapAfter(m, i) {
    const p = m.piece, lastOne = i === m.chunks.length - 1, text = String((m.chunks[i] && m.chunks[i].text) || "");
    let s;
    if (!lastOne) s = GAP[endsHow(text)];
    else if (typeof p.gap === "number" && p.gap >= 0) s = p.gap;
    else if (GAP[p.end] != null) s = GAP[p.end];
    else {
      let next = null;
      for (const l of lists.values()) { const k = QUEUE.indexOf(l, p.id); if (k >= 0) { next = l[k + 1] || null; break; } }
      const mine = p.parts && p.parts[p.parts.length - 1], its = next && !next.pause && next.parts && next.parts[0];
      s = its && mine && its.para === mine.para ? GAP[endsHow(text)] : GAP.para;
    }
    const v = Number(may("pauses")), pace = Number(get("pace")) || 1;
    return s * (v >= 0 && Number.isFinite(v) ? v : 1) / Math.max(0.5, pace);
  }
  function dress(m, i, r) {
    if (!r || !r.audio || !r.audio.length || hooks.noTrim) return r;
    const act = actOf(m.piece), E = m.route && m.route.kind === "alt" ? m.route.alt.engine : engine;
    let words0 = r.words;
    if (act && globalThis.ACT) {
      const did = r.acted || [], tempo = paced(m.route, E) ? 1 : act.tempo, n0 = r.audio.length;
      let audio = ACT.apply(r.audio, r.sampleRate, { loud: did.includes("loud") ? "" : act.loud, tempo: 1, level: act.level });
      if (Math.abs(tempo - 1) >= 0.02) audio = ACT.stretch(audio, tempo, r.sampleRate);        // (already scaled by "How much acting")
      if (Math.abs(act.gain - 1) > 0.005) audio = ACT.gain(audio, act.gain);
      if (words0 && audio.length !== n0) { const k = audio.length / n0; words0 = words0.map((w) => [w[0], w[1] * k, w[2] * k]); }
      r = Object.assign({}, r, { audio });
    }
    const t = ENGINE.trim(r.audio, r.sampleRate), gap = gapAfter(m, i), end = t.audio.length / r.sampleRate;
    let body = t.audio, n = Math.round(gap * r.sampleRate);
    if (act && act.shapeKey && globalThis.SHAPE) {      // (a cave rings on: its echo fills the pause and at most 0.35 s more, nothing within a sentence)
      body = SHAPE.apply(body, r.sampleRate, act.shape);
      const over = body.length - t.audio.length, most = n + (gap > 0.2 ? Math.round(0.35 * r.sampleRate) : 0);
      if (over > most) { body = body.slice(0, t.audio.length + most); const f = Math.min(body.length, Math.round(0.03 * r.sampleRate)); for (let q = 0; q < f; q++) body[body.length - 1 - q] *= q / f; }
      n = Math.max(0, n - Math.max(0, over));
    }
    const audio = new Float32Array(body.length + n);
    audio.set(body, 0);
    const words = words0 ? words0.map((w) => [w[0], Math.max(0, Math.min(end, w[1] - t.head)), Math.max(0, Math.min(end, w[2] - t.head))]) : words0;
    return Object.assign({}, r, { audio, words, tail: Math.max(0, audio.length / r.sampleRate - end) });
  }

  // ---- Making pieces: the pump -------------------------------------------------------------------
  const estimateSec = (p) => (stats.chars ? stats.sound / stats.chars : 0.06) * p.speech.length;
  // A chunk's mark: true = its sound is here; else false, or with the PC voice where it is on the PC ("queued",
  // "generating", "sending": engines/cloud.js), which highlight.js colours.
  const flagsOf = (m) => m.chunks.map((c, i) => (c.dur != null ? true : (engine && engine.id === "cloud" && globalThis.CLOUDVOICE && CLOUDVOICE.stateOf && CLOUDVOICE.stateOf(`${m.piece.id}#${i}`)) || false));
  function madePause(p) {
    const rate = (engine && engine.sampleRate) || 24000;
    const m = { piece: p, chunks: [{ text: "", chars: 0, audio: new Float32Array(Math.round(rate * PAUSE_SEC)), sampleRate: rate, dur: PAUSE_SEC, words: null, ms: 0 }], done: 1, dur: PAUSE_SEC, chars: 0, ms: 0, t0: performance.now(), complete: true, appended: 0, want: STREAM.run };
    made.set(p.id, m);
    M().made(p, [true]);
  }
  // A piece no voice of ours makes (other languages): the device says it (a placeholder the stream waits at, sayDevice;
  // long enough for the 100 ms ticks to catch at any speed) or it is skipped (a short silence). Never kept in the store.
  const HOLD_SEC = 0.35, SKIP_SEC = 0.2;
  function madeHold(p, r) {
    const rate = (engine && engine.sampleRate) || 24000, s = r.kind === "device" ? HOLD_SEC * Math.max(1, Math.min(3, Number(get("speed")) || 1)) : SKIP_SEC;
    const m = { piece: p, chunks: [{ text: "", chars: 0, audio: new Float32Array(Math.round(rate * s)), sampleRate: rate, dur: s, words: null, ms: 0 }], done: 1, dur: s, chars: 0, ms: 0, t0: performance.now(), complete: true, appended: 0, want: STREAM.run, hold: r.kind, route: r };
    made.set(p.id, m);
    M().made(p, [true]);
    return m;
  }
  // ---- Read ahead (Jon, 2026-11-08: "don't limit me") ------------------------------------------------
  // The voice makes sound steadily: a piece is asked for whenever less than the Read ahead setting is ready (sound in
  // the stream plus the pieces made and on their way to it), on this device and with the PC alike; no rest and resume
  // cycle (Make sound in bursts is gone). No upper limit of our own: when the browser has no room for more sound (the
  // stream's buffer full, QuotaExceededError; a clip it cannot keep), the reading goes on and the read-ahead is held
  // at what was ready then for the rest of the reading (room), said once in the log and in the "Now reading" sheet.
  const readAheadSec = () => { const v = Number(get("readAhead")); return v > 0 ? v : 300; };
  let room = null;                   // { ahead, why, at }: the browser refused more sound this reading
  const aheadMax = () => (room ? Math.min(readAheadSec(), room.ahead) : readAheadSec());
  const noRoom = (e) => !!(e && (e.room || e.name === "QuotaExceededError"));
  function full(e) {
    if (room) return;
    room = { ahead: STREAM.ahead(), why: firstLine((e && e.message) || e), at: Date.now() };
    log("playback", `read ahead held at ${durText(room.ahead)}: this device has no room for more sound (${room.why}); Read ahead is ${aheadText()}. The reading goes on, and more is made as the sound plays`);
    refresh();
  }
  // The next piece to make: from the stream head on, past what is made or being made (a piece with
  // chunks missing after a failure is made again: only those chunks), while less than the read-ahead
  // is ready, into the next chapter when Continue is on. Null when there is nothing to make now
  // (a chapter still loading calls the pump when it is in). A made piece passed on the way is marked
  // as wanted by this run (trimMade keeps it). Made pieces not yet in the stream (the MP3 encoder or the
  // stream behind a very fast voice) stop the making at BACKLOG_SEC of their sound: the pump goes on as
  // they go in, so the read-ahead is reached all the same and memory stays small.
  // Other languages: each piece goes to its own voice (routeFor); a piece whose voice is busy or still loading is passed
  // over, so another voice makes its next piece meanwhile; a placeholder (the device's piece, or one skipped) is made here.
  function nextToMake() {
    if (!head) return null;
    const max = aheadMax();
    let { ch, k } = head, list = lists.get(ch), ahead = STREAM.ahead(), looked = 0, waiting = 0;
    while (list && looked < LOOK_AHEAD && ahead < max && waiting < BACKLOG_SEC) {
      if (k >= list.length) {
        if (!get("continueChapters") || ch + 1 >= D().count) return null;
        ch++; k = 0; list = lists.get(ch);
        if (!list) { loadList(ch).then(() => { pump(); feed(); }, (e) => log("error", "the next chapter could not be prepared", e)); return null; }
        continue;
      }
      const p = list[k], m = madeOrStored(p);         // a stored piece is never asked again
      if (m) m.want = STREAM.run;
      if (m && m.complete) { ahead += m.dur; waiting += m.dur; }
      else if (making.has(p.id)) ahead += (m ? m.dur : 0) + estimateSec(p) * (m ? 1 - m.done / m.chunks.length : 1);
      else if (p.pause) { madePause(p); ahead += PAUSE_SEC; feed(); }
      else {
        const r = routeP(p);
        if (r.kind === "device" || r.kind === "skip") { ahead += madeHold(p, r).dur; feed(); }
        else { const E = makerOf(r); if (E && free(E)) return { ch, k, piece: p, route: r, E }; }
      }
      k++; looked++;
    }
    return null;
  }
  // Chunks in flight per voice, and how many each may have at once: the reading voice its copies (the PC: its
  // read-ahead), another voice its own copies running.
  const jobsOn = (E) => { let n = 0; for (const r of making.values()) if ((r.E || engine) === E) n += r.jobs.size; return n; };
  const limitOf = (E) => (E === engine ? inFlightMax() : E.id === "cloud" ? Math.max(1, Math.min(8, Number(E.depth) || 6)) : Math.max(1, Math.min(3, Number(E.copies) || 1, E.pool && typeof E.pool.ready === "number" ? Math.max(1, E.pool.ready) : 3)));
  const free = (E) => !!E && jobsOn(E) < limitOf(E);
  // The made pieces kept: at most MADE_MAX, the oldest let go first, but never one still ahead of the reading (in
  // the stream, a clip still to play, or made for this run and waiting to go in): with a long Read ahead there can
  // be more pieces ahead than MADE_MAX, and letting those go would make them twice and drop their made marks.
  const waitingToGoIn = (m) => STREAM.isOpen && m.want === STREAM.run && !(m.run === STREAM.run && m.appended >= m.chunks.length);
  function trimMade() {
    const max = hooks.madeMax || MADE_MAX;
    if (made.size <= max) return;
    const now = STREAM.isOpen ? STREAM.time() : 0, ahead = new Set();
    for (const e of STREAM.entries) if (e.end > now) ahead.add(e.id);
    for (const [id, old] of made) {
      if (made.size <= max) break;
      if (!old.complete || old.appending || making.has(id) || ahead.has(id) || waitingToGoIn(old)) continue;
      letGo(id, old);
    }
  }
  // The jobs: one per chunk. The next job is the earliest chunk not yet started of a piece being
  // made, else the first missing chunk of the next piece to make (opened here). peek = only say
  // whether there is one.
  const jobsInFlight = () => { let n = 0; for (const r of making.values()) n += r.jobs.size; return n; };
  let onHold = false;                // hold(true): no new sound is asked for (the card is needed by the director); what is made plays on
  function nextJob(peek) {
    if (onHold) return null;
    for (const rec of making.values()) {
      const E = rec.E || engine;
      if (makerOf(rec.route || MAIN) !== E || !free(E)) continue;    // its voice busy (each voice its own copies), or not up
      const i = rec.m.chunks.findIndex((c, j) => c.dur == null && !rec.jobs.has(j));
      if (i >= 0) return { rec, i };
    }
    const x = nextToMake();
    if (!x || peek) return x ? true : null;
    let m = made.get(x.piece.id);
    if (!m) {
      const spans = x.route.baked ? [] : PIECES.chunks(x.piece.speech, x.route.kind === "alt" && !x.route.over ? PIECES.CHUNK : chunkSize);   // this device's Chinese voice: a sentence or two at a time
      const chunks = spans.map((c) => ({ text: c.text, chars: c.text.length }));
      m = { piece: x.piece, chunks: chunks.length ? chunks : [{ text: x.piece.speech, chars: x.piece.speech.length }], spans: spans.length ? spans : null, done: 0, dur: 0, chars: x.piece.speech.length, ms: 0, t0: performance.now(), complete: false, appended: 0, want: STREAM.run };
      made.set(x.piece.id, m);
      trimMade();
    }
    m.route = x.route; m.sig = sigOf(x.piece);
    const rec = { piece: x.piece, ch: x.ch, k: x.k, name: nameOf(x.ch, x.k), t0: performance.now(), m, jobs: new Map(), route: x.route, E: x.E };
    making.set(x.piece.id, rec);
    return { rec, i: m.chunks.findIndex((c) => c.dur == null) };
  }
  // ---- Pause making sound while I scroll (E3, experimental, setting holdOnScroll) ----------------
  // Jon, 2026-10-19: once the page is touched (scrolled, wheeled, dragged, PageUp/PageDown), no new
  // chunk is handed to the voice until HOLD.after ms have passed with no touch, as long as more than
  // HOLD.minAhead s of sound are ready (at that or less the voice goes on, so the reading never runs
  // dry). The chunk in flight finishes. Each touch starts the window again; there is no limit per
  // interaction. A card busy with a chunk is what makes scrolling stick (research/gpu-yield). One
  // pieces line per hold: how long, and what ended it. A page scroll counts only while a finger is
  // down or within HOLD.momentum ms after a real input (a fling's momentum), so the reader's own
  // auto-scroll never starts or stretches a hold. The tests shrink the times: hooks.holdAfter,
  // hooks.holdMomentum (ms), hooks.holdMinAhead (s).
  const HOLD = { after: 10000, minAhead: 30, momentum: 1500 };
  const holdAfter = () => hooks.holdAfter || HOLD.after;
  const touch = { pressed: false, last: -1e9, input: -1e9 };       // last: any counted event; input: the last real input (not a scroll)
  let held = null, holdTimer = 0;
  let titleStale = false;            // Read the chapter title first changed while reading: cut the prepared chapters again at the Stop

  // ---- The voice's speed now (Jon, job 1: beside "ready N s") -------------------------------------
  // Seconds of sound made ÷ wall-clock seconds the voice spent making them, over the chunks that landed
  // in the last SPEED_WINDOW_S: overlapping jobs (copies side by side) count their time once, a chunk's
  // time starts when it really starts (after the card gate), time waiting for room under the read-ahead
  // is not work.
  const SPEED_WINDOW_S = 60;
  let speedLog = [];                 // { a, b, dur }: a chunk's start and end (performance.now()) and its seconds of sound
  function speedNow(now = performance.now()) {
    const from = now - SPEED_WINDOW_S * 1000;
    speedLog = speedLog.filter((e) => e.b >= from);
    if (!speedLog.length) return null;
    const xs = speedLog.slice().sort((p, q) => p.a - q.a);
    let busy = 0, a = xs[0].a, b = xs[0].b, sound = 0;
    for (const e of xs) {
      sound += e.dur;
      if (e.a > b) { busy += b - a; a = e.a; b = e.b; } else if (e.b > b) b = e.b;
    }
    busy += b - a;
    if (busy <= 0) return null;
    return { x: Math.round(sound / (busy / 1000) * 10) / 10, sound: Math.round(sound * 10) / 10, busy: Math.round(busy / 100) / 10, chunks: xs.length, window: SPEED_WINDOW_S };
  }
  const interacting = (now) => touch.pressed || now - touch.last < holdAfter();
  function onInput(e) {
    const now = performance.now(), t = e.type;
    if (t === "scroll" && !(touch.pressed || now - touch.input < (hooks.holdMomentum || HOLD.momentum))) return;
    if (t === "pointermove" && !e.buttons) return;                // a mouse passing over the page
    if (t === "keydown" && !/^(PageUp|PageDown|Home|End)$/.test(e.key || "")) return;
    if (t === "touchstart" || t === "pointerdown") touch.pressed = true;
    else if (t === "touchend" || t === "touchcancel" || t === "pointerup" || t === "pointercancel") touch.pressed = !!(e.touches && e.touches.length);
    touch.last = now;
    if (t !== "scroll") touch.input = now;
  }
  // Why the next chunk may not wait now ("" = it waits).
  // Use my PC (Jon, 2026-10-25): the PC makes the sound, nothing here busies the phone's card, so the
  // hold never applies; the setting itself is kept for the local voices.
  const holdUsed = () => get("holdOnScroll") && !(engine && engine.id === "cloud");
  function holdOff(now) {
    if (!get("holdOnScroll") || live) return "the setting is off";
    if (!holdUsed()) return "not used with Use my PC";
    if (!interacting(now)) return `${+(holdAfter() / 1000).toFixed(1)} s with no touch`;
    const min = hooks.holdMinAhead != null ? hooks.holdMinAhead : HOLD.minAhead;
    if (STREAM.ahead() <= min) return `${min} s or less of sound ready`;
    return "";
  }
  function endHold(why) {
    if (!held) return;
    const ms = Math.round(performance.now() - held.t0);
    held = null;
    stats.holds++;
    log("pieces", `held the next chunk ${ms} ms while the page was scrolled or touched (released: ${why}) · buffer ${STREAM.ahead().toFixed(0)} s`);
  }
  // True when the pump must wait: a chunk is ready to start and the page is being scrolled. Checked
  // again when the hold can end (job 3, C9: one timeout aimed at that moment instead of a 50 ms poll):
  // every 250 ms while a finger is down, else at the end of the quiet window, or sooner when the sound
  // ready would reach the buffer floor first; a new touch meanwhile is caught when it fires (re-aimed).
  function holding() {
    if (!held && !(holdUsed() && touch.last > -1e9)) return false;
    const now = performance.now(), why = holdOff(now);
    if (why) { endHold(why); return false; }
    if (!nextJob(true)) { endHold("nothing to make"); return false; }
    if (!held) held = { t0: now };
    if (!holdTimer) {
      const min = hooks.holdMinAhead != null ? hooks.holdMinAhead : HOLD.minAhead, rate = STREAM.element.playbackRate || 1;
      let ms = touch.pressed ? 250 : Math.max(50, touch.last + holdAfter() - now + 5);
      const drain = (STREAM.ahead() - min) / rate * 1000;
      if (state === "playing" && drain > 0) ms = Math.min(ms, Math.max(50, drain));
      holdTimer = setTimeout(() => { holdTimer = 0; pump(); }, ms);
    }
    return true;
  }
  function pump(force) {
    if (state === "stopped" || recovering) return;
    if (live) { if (engineUp()) say(); return; }
    if (hooks.pumpOff && !force) return;
    if (gaveUp && !gaveUp.trying) {                 // it rests; then one more try (a new failure rests again: giveUp)
      if (performance.now() - gaveUp.at < (hooks.giveMs || GIVE_MS)) return;
      log("voice", "the voice is tried again");
      gaveUp.trying = true; gaveUp.n = stats.chunks; trouble.clear();
    }
    if (gaveUp && stats.chunks > gaveUp.n) { gaveUp = null; log("voice", "the voice answers again: the reading goes on as before"); status(""); }
    for (;;) {                                     // as many chunks as the voices have room for (each its own: free())
      if (!nextJob(true)) return;                  // (no voice has room now: no hold is started or ended for nothing)
      if (holding()) return;
      const j = nextJob();
      if (!j) return;
      startJob(j.rec, j.i);
    }
  }
  function startJob(rec, i) {
    const m = rec.m, c = m.chunks[i], myGen = gen, E = rec.E || engine, route = rec.route || MAIN;
    const limit = hooks.watchdogMs || QUEUE.watchdogLimit(stats, c.chars);
    // A voice makes one line after another, also when twenty were asked for at once: a line is stuck only when its voice has given NOTHING for that long, or when so many others came
    // before it that it must have been lost. A voice of the PC that has to be loaded first gets that time too. (2026-12-22: the acting voice was restarted twice in 70 s for nothing.)
    const lane = laneOf(route), n0 = answers.get(lane) || 0, before = [...making.values()].reduce((n, r) => n + (laneOf(r.route || MAIN) === lane ? r.jobs.size : 0), 0), cold = !hooks.watchdogMs && /^pc /.test(lane) && globalThis.OUTLOOK && performance.now() - (gave.get(lane) || -1e9) > 60000 ? OUTLOOK.wake(lane) * 1500 : 0;
    const job = { t0: performance.now(), timer: 0 };
    rec.jobs.set(i, job);
    if (!rec.told) { rec.told = true; pstate(rec.piece, "making sound", { route: route.kind, voice: route.kind === "main" ? "" : route.name || "" }); }
    const mine = () => gen === myGen && making.get(rec.piece.id) === rec && rec.jobs.get(i) === job;
    const part = { id: job.id = `${rec.piece.id}#${i}${recasts ? "~" + recasts : ""}`, chapter: rec.piece.chapter, parts: rec.piece.parts, speech: route.kind === "main" || route.cast ? forMain(c.text, route) : c.text, mood: rec.piece.mood || "", chunk: i, chunks: m.chunks.length, title: rec.piece.title };
    // Through the card gate (listener.js): with a card listener beside a card voice, one card job at a
    // time, the voice first; the watchdog starts when the chunk really starts.
    const run = () => {
      if (!mine()) return Promise.reject(Object.assign(new Error("the reading moved on before this chunk's turn"), { stopped: true }));   // a stale job left in the card gate (P11)
      job.t0 = performance.now();
      // Use my PC: while the connection is being tried again (engines/cloud.js), the chunk is not stuck: the
      // watchdog starts over (the chunk is sent again when the PC is back).
      const arm = (ms) => { job.timer = setTimeout(() => { if (!mine()) return; if (E && E.waiting) { arm(limit); return; }
        const quiet = performance.now() - Math.max(job.t0 + ((answers.get(lane) || 0) > n0 ? 0 : cold), gave.get(lane) || 0); if (quiet < limit && (answers.get(lane) || 0) - n0 <= before + 8) { arm(Math.max(250, limit - quiet)); return; }
        failed(rec, i, Object.assign(new Error(`no answer from the voice in ${Math.round(limit / 1000)} s`), { timeout: true })); }, ms); };
      arm(limit + cold);
      return E.synth(part, optsOf(route, actOf(rec.piece)));
    };
    const p = route.kind === "alt" ? Promise.resolve().then(run) : LIS().gate("voice", run);   // this device's Chinese voice runs on the processor: no card turns
    p.then((r) => { if (mine()) done(rec, i, job, r); else if (gen === myGen && made.get(rec.piece.id) === m && c.dur == null && r && ((r.audio && r.audio.length) || r.mp3)) late(m, i, job, r); },
      (e) => {
        if (!mine()) return;
        // Ended by our own stop or restart (another chunk's recovery, the newer Kokoro engine closing its
        // workers after a failed run): not this chunk's failure. It is asked again when the voice is up (P4).
        if (e && e.stopped) { clearTimeout(job.timer); rec.jobs.delete(i); if (recovering) return; setTimeout(() => pump(), 0); return; }
        failed(rec, i, e);
      });
  }
  // A chunk whose piece was given up on meanwhile (another chunk failed) still counts when it lands.
  function late(m, i, job, r) {
    fill(m, i, job, r);
    const rec = making.get(m.piece.id);
    if (rec && rec.jobs.has(i)) { clearTimeout(rec.jobs.get(i).timer); rec.jobs.delete(i); }
    settle(rec || { piece: m.piece, name: m.piece.id, m }, i);
  }
  function fill(m, i, job, r) {
    if (r.mp3) {                                    // baked: finished, with its pause, as the player would have made it
      Object.assign(m.chunks[i], { mp3: r.mp3, sampleRate: r.sampleRate, dur: r.dur, tail: r.tail || 0, words: r.words, ms: 0 }); m.done++; m.dur += r.dur; stats.baked = (stats.baked || 0) + 1;
      if (STREAM.mode && STREAM.mode !== "stream") { m.url = URL.createObjectURL(new Blob([r.mp3], { type: "audio/mpeg" })); m.offs = [0]; }
      return;
    }
    r = dress(m, i, shape(m, i, r));               // another voice's piece: the reading voice's rate and loudness; the quiet edges off, our pause on
    if (m.route && m.route.kind !== "main") stats.alt++;
    // The making time: from when it was asked; with the PC from its LAST asking (a piece asked again after a drop: the
    // time offline is not making time, so the speed figure and the made line measure only the making; 2026-11-17).
    const now = performance.now(), ms = r.pc && r.pc.total > 0 ? Math.min(now - job.t0, r.pc.total) : now - job.t0;
    const c = m.chunks[i], dur = r.audio.length / r.sampleRate;
    job.t0 = now - ms;
    Object.assign(c, { audio: r.audio, sampleRate: r.sampleRate, dur, tail: r.tail || 0, words: r.words || null, ms, peak: r.peak, seed: r.seed });
    m.done++; m.dur += dur; m.ms += ms;
    if (r.peak != null && !(m.peak >= r.peak)) m.peak = r.peak;
    if (r.seed != null) m.seed = r.seed;
    stats.chunks++; stats.chars += c.chars; stats.synthMs += ms; stats.sound += dur;
    if (globalThis.OUTLOOK) { const E = m.route && m.route.kind === "alt" ? m.route.alt.engine : engine; const lane = laneOf(m.route || MAIN); gave.set(lane, performance.now()); answers.set(lane, (answers.get(lane) || 0) + 1); OUTLOOK.learn(lane, dur, r.pc && r.pc.gen > 0 ? r.pc.gen / 1000 : ms / 1000 / Math.max(1, jobsOn(E))); }
    speedLog.push({ a: job.t0, b: job.t0 + ms, dur });
    stats.spans.push([job.t0, job.t0 + ms]);
    if (r.pc) {                                    // Use my PC: where this piece's time went
      const t = r.pc, P = stats.pc;
      P.n++; P.queue += t.queue; P.gen += t.gen; P.post += t.post; P.xfer += t.xfer; P.net += t.net; P.total += t.total; P.bytes += t.bytes; P.depth = Math.max(P.depth, t.depth || 0);
      log("pieces", `PC times for ${(making.get(m.piece.id) || { name: m.piece.id }).name}${m.chunks.length > 1 ? ` chunk ${i + 1}` : ""}: ${dur.toFixed(1)} s of sound here ${sec(t.total)} s after asking: ${sec(t.queue)} s waiting in the PC's queue, ${sec(t.gen)} s making it (${(dur / Math.max(0.001, t.gen / 1000)).toFixed(1)}× real time), ${sec(t.post)} s word times and packing, ${sec(t.xfer)} s bringing ${Math.round(t.bytes / 1024)} KB, ${sec(t.net)} s network and the rest · ${t.depth} asked at once`);
    }
    if (stats.chunks === 3 && onCard() && !speeds.has(engineKey) && stats.chars && !stats.alt) { speeds.set(engineKey, measured()); chooseChunk(); }   // the first measurement of this voice on the card (its own chunks only)
    listen(m, i);
  }
  // The listener (listener.js) hears the chunk: in "check before reading" the chunk waits (c.checked
  // false: feed() holds it) until its check is done, and a re-roll the listener kept replaces its sound.
  function listen(m, i) {
    const c = m.chunks[i], piece = m.piece, myGen = gen;
    if (!LIS().active || !c.audio || !c.text || (m.route && m.route.kind !== "main")) return;   // (another language's voice: the listener hears English)
    const ch = chapterOf(piece), list = lists.get(ch), k = list ? QUEUE.indexOf(list, piece.id) : -1;
    const spans = m.spans || [{ from: 0 }];
    // A re-roll is the voice's work: the same watchdog as a chunk; a failure of the setting itself stops
    // the reading with its reason (no fallbacks); any other failure only ends this chunk's re-rolls (P12).
    const retake = () => LIS().gate("voice", () => {
      if (gen !== myGen) return Promise.reject(Object.assign(new Error("the reading stopped"), { stopped: true }));
      const limit = hooks.watchdogMs || QUEUE.watchdogLimit(stats, c.chars);
      let timer = 0;
      const timeout = new Promise((res, rej) => { timer = setTimeout(() => rej(new Error(`no answer from the voice in ${Math.round(limit / 1000)} s`)), limit); });
      const asked = Promise.resolve().then(() => engine.synth({ id: `${piece.id}#${i}`, chapter: piece.chapter, parts: piece.parts, speech: forMain(c.text), chunk: i, chunks: m.chunks.length, title: piece.title, retake: true }, Object.assign({}, engineOpts, { seed: undefined })));
      return Promise.race([asked, timeout]).finally(() => clearTimeout(timer));
    }).catch((e) => {
      if (gen === myGen && settingFailed(e)) stop(firstLine(e.message), true);
      throw e;
    });
    const p = LIS().made({ piece, ch, name: k >= 0 ? nameOf(ch, k) : piece.id, i, chunks: m.chunks.length, text: c.text, offset: (spans[i] || spans[0]).from || 0,
      audio: c.audio.slice(), sampleRate: c.sampleRate, seed: c.seed, retake });
    if (!p) return;
    c.checked = false;
    const go = (take) => {
      // A check abandoned (Stop, a settings change): the chunk must not stay held for the next reading (P13).
      if (gen !== myGen || made.get(piece.id) !== m) { if (c.checked === false) delete c.checked; return; }
      if (take && take.audio && take.audio.length && c.audio && !(m.run === STREAM.run && m.appended > i)) {
        const t2 = dress(m, i, take), d = t2.audio.length / t2.sampleRate;
        m.dur += d - c.dur;
        Object.assign(c, { audio: t2.audio, sampleRate: t2.sampleRate, dur: d, tail: t2.tail || 0, words: t2.words || null, seed: take.seed, peak: take.peak });
        delete c.mp3;
        if (take.seed != null) m.seed = take.seed;
      }
      c.checked = true;
      feed();
    };
    p.then(go, () => go(null));
  }
  const chapterOf = (piece) => { for (const [ch, list] of lists) if (QUEUE.indexOf(list, piece.id) >= 0) return ch; return -1; };
  function done(rec, i, job, r) {
    if (!(r && ((r.audio && r.audio.length > 0) || (r.mp3 && r.dur > 0)) && r.sampleRate > 0)) { failed(rec, i, new Error("the voice gave no sound")); return; }
    // The silent-chunk check (job 4): a seed-based voice (Supertonic) makes such a chunk again itself; a
    // deterministic one would give the same sound again, so it is only logged, plainly, and played.
    const E = rec.E || engine;
    if (r.audio && !(E.can && E.can.reroll)) {
      const c = rec.m.chunks[i], q = ENGINE.silence(r.audio, r.sampleRate, c && c.text);
      if (q) log("voice", `${E.name} gave ${q.why.replace(/^all silent/, "only silence")} for "${String(c.text).length > 40 ? String(c.text).slice(0, 40).trimEnd() + "…" : c.text}" (piece ${rec.name}${rec.m.chunks.length > 1 ? `, chunk ${i + 1} of ${rec.m.chunks.length}` : ""}); it plays as it is: this voice is not seed-based, so making it again would give the same sound`);
    }
    clearTimeout(job.timer);
    rec.jobs.delete(i);
    fill(rec.m, i, job, r);
    trouble.delete(`${rec.piece.id}#${i}`);
    settle(rec, i);
  }
  // After a chunk landed: the piece complete (its made line), else a chunk line when the log is quiet;
  // the made line's segments; the stream fed; the pump on.
  function settle(rec, i) {
    const m = rec.m, total = m.chunks.length, c = m.chunks[i], now = performance.now();
    if (m.done >= total && !m.complete) {
      m.complete = true;
      making.delete(m.piece.id);
      stats.pieces++;
      lastPiecesLog = now;
      pstate(m.piece, "sound ready", { ms: m.ms, sec: m.dur, voice: m.route && m.route.kind !== "main" ? m.route.name || "" : "" });
      log("pieces", `made ${rec.name} — ${m.chars} chars → ${m.dur.toFixed(1)} s of sound in ${sec(m.ms)} s (${(m.dur / Math.max(0.001, m.ms / 1000)).toFixed(0)}× real time)${total > 1 ? ` in ${total} chunks` : ""} · buffer ${STREAM.ahead().toFixed(0)} s (+${m.dur.toFixed(1)})${m.peak != null ? ` · peak ${Number(m.peak).toFixed(2)}` : ""}${m.seed != null ? ` · seed ${m.seed}` : ""}`);
    } else if (!m.complete && now - lastPiecesLog > QUIET_MS) {
      lastPiecesLog = now;
      log("pieces", `chunk ${i + 1} of ${total} of ${rec.name} — ${c.chars} chars → ${c.dur.toFixed(1)} s of sound in ${sec(c.ms)} s (${m.done} of ${total} made)`);
    }
    M().made(m.piece, flagsOf(m), m.spans);
    feed();
    pump();
    tellOutlook();
  }
  // ---- When may it start, will it run dry (outlook.js) ------------------------------------------------------------------
  // Who makes a route's sound: "pc kokoro", "device piper" ... (lanes work side by side).
  function laneOf(r) {
    if (r.over) return "pc " + r.over.engine;
    const E = r.kind === "alt" ? r.alt.engine : engine; if (!E) return "";
    if (E.id === "cloud") { const c = globalThis.CLOUDVOICE && CLOUDVOICE.info && CLOUDVOICE.info.chosen; return "pc " + ((c && c.engine) || "kokoro"); }
    return (E.pc ? "pc " : "device ") + E.id;
  }
  // From the line being read on: what is ready, being made, planned, and the wait that is needed (null: nothing is read). later(piece): seconds until the director has marked it.
  function outlook(o) {
    if (state === "stopped" || live || !playhead || !globalThis.OUTLOOK) return null;
    o = o || {}; const later = o.later || (H && H.later ? (p) => hostCall("later", p) : null), lines = [], began = new Map(), upto = o.upto || 1800, rate = Number(get("speed")) || 1, now = performance.now();
    let ch = playhead.ch, list = lists.get(ch), k = list ? QUEUE.indexOf(list, playhead.id) : -1, sec = 0, work = 0; if (k < 0) return null;
    const e = STREAM.isOpen ? STREAM.entryAt(STREAM.time()) : null, played = e && e.id === playhead.id ? Math.max(0, STREAM.time() - e.start) / rate : 0;
    for (; list && sec < upto && lines.length < 1500; k++) {
      if (k >= list.length) { if (!get("continueChapters") || ch + 1 >= D().count) break; ch++; k = -1; list = lists.get(ch); continue; }
      const p = list[k]; if (p.pause) { sec += PAUSE_SEC; lines.push({ id: p.id, sec: PAUSE_SEC, state: "ready", work: 0 }); continue; }
      const m = made.get(p.id), rec = making.get(p.id), kept0 = m && m.complete ? null : soundKey && kept(p) ? SOUNDSTORE.peek(soundKey, D().id, sp(p)) : null, r = routeP(p);
      const ready = !!(m && m.complete) || !!kept0 || r.kind === "device" || r.kind === "skip", len = m && m.complete ? m.dur : kept0 ? kept0.dur : r.baked ? r.baked.line.dur : estimateSec(p);
      const lane = ready ? "" : r.baked ? "baked" : laneOf(r), E = r.kind === "alt" ? r.alt.engine : engine, up = r.kind === "alt" ? r.alt.ready : engineLoaded; let w = 0;
      if (!ready) { w = r.baked ? 0.05 : OUTLOOK.guess(lane, len) * (m ? 1 - m.done / Math.max(1, m.chunks.length) : 1); if (rec && rec.jobs.size) began.set(lane, Math.min(began.has(lane) ? began.get(lane) : Infinity, ...[...rec.jobs.values()].map((j) => j.t0))); work += w; }
      lines.push({ id: p.id, sec: len, state: ready ? "ready" : rec ? "making" : "planned", work: w, lane, wake: ready || r.baked || up ? 0 : OUTLOOK.wake(lane), later: later && !ready ? Number(later(p)) || 0 : 0, voice: r.cast || "" });
      sec += len;
    }
    OUTLOOK.making(lines, (k) => (began.has(k) ? (now - Math.max(began.get(k), gave.get(k) || 0)) / 1000 : 0));
    return Object.assign(OUTLOOK.sum(lines, { rate, played, slack: OUTLOOK.slack() }), { curtain: !!curtain && !curtain.soft, playing: state === "playing" && !curtain });
  }
  // The host hears of every change, at most four times a second; a closed curtain opens by itself when nothing can run dry any more.
  let outT = 0, curtain = null; const gave = new Map(), answers = new Map();        // (gave: when a lane last gave a line; answers: how many it gave)
  function tellOutlook() { if (outT || !(H && (H.outlook || curtain))) return; outT = setTimeout(() => { outT = 0; const x = outlook(curtain && curtain.soft ? { later: () => 0 } : undefined); if (!x) return; if (curtain && !curtain.first) curtain.first = { at: performance.now(), wait: x.wait_s }; if (curtain && state === "playing" && x.wait_s <= 0 && STREAM.ahead() > 0.5) raise("everything is ready"); else if (curtain && curtain.soft && state === "playing" && STREAM.ahead() > 0.5 && performance.now() - (curtain.ready || (curtain.ready = performance.now())) > (hooks.softMs || SOFT)) raise("it has waited long enough"); else if (H && H.outlook) hostCall("outlook", x); }, 240); }
  // Without Showtime a story read by the acting voice begins a moment later than its first line is ready: when the next ones will come in time, at most 5 s later. (2026-12-22, seen by the Book reader and in
  // the lab: from a cold voice it stopped for 2 to 4 s right after the first line.)
  const SOFT = 5000, slowStart = (list, k) => !!globalThis.OUTLOOK && list.slice(k, k + 4).some((p) => !p.pause && !madeOrStored(p) && laneOf(routeP(p)) === "pc nano");
  function raise(why) {
    if (!curtain) return; const c = curtain; curtain = null; if (c.soft) log("playback", `the first lines: ${why}`); else if (c.first && !c.early) OUTLOOK.judge(c.first.wait, (performance.now() - c.first.at) / 1000);
    if (!c.soft) log("playback", `the curtain opens: ${why} (after ${c.first ? sec((performance.now() - c.first.at)) : 0} s, guessed ${c.first ? c.first.wait : 0} s)`);
    if (state === "playing" && setup !== gen) { STREAM.play(); pump(); feed(); } if (H && H.outlook) hostCall("outlook", outlook());
  }
  // A chunk that failed: one more layer each time (TROUBLE), then stop. A timeout goes straight to
  // the restart (the voice is stuck, not just wrong). The piece's other chunks in flight are dropped
  // from the record (an answer that still lands is kept); the next ask makes only the missing ones.
  // A chunk that works puts its own trouble count back to the start. A failure of the setting itself
  // (`cannot` / `fatal`) stops at once with the reason: no recovery would change it (no fallbacks).
  async function failed(rec, i, e) {
    const m = rec.m, total = m.chunks.length;
    for (const j of rec.jobs.values()) clearTimeout(j.timer);
    rec.jobs.clear();
    making.delete(rec.piece.id);
    stats.failures++;
    if (e && e.timeout) stats.timeouts++;
    if (rec.route && rec.route.baked) { log("error", `the baked sound of piece ${rec.name} could not be used (${firstLine((e && e.message) || e)}): it is read live`); BAKED.lose(rec.route.baked); if (made.get(rec.piece.id) === rec.m && !rec.m.complete) made.delete(rec.piece.id); pump(true); return; }
    if (rec.route && rec.route.kind === "pc") { pcFailed(rec, e); return; }      // the PC could not make a Chinese piece: this device makes them
    if (rec.route && rec.route.kind === "alt" && !rec.route.cast && rec.route.alt && rec.route.alt.id === "cloud" && !settingFailed(e)) {   // an app's voice on the PC: the same, through the PC engine
      altFailed(rec.route.alt, firstLine((e && e.message) || e).slice(0, 200) || "unknown error", gen);
      if (made.get(rec.piece.id) === rec.m && !rec.m.complete) made.delete(rec.piece.id);
      pump(true);
      return;
    }
    if (settingFailed(e) && !(rec.route && rec.route.cast)) pstate(rec.piece, "failed", { error: firstLine((e && e.message) || e) });
    if (settingFailed(e) && rec.route && rec.route.cast && !rec.route.gone) {      // a character's voice that cannot be used here: the narrator says those lines, the reading goes on
      const note = `${rec.route.name}: ${firstLine(e.message)} The narrator's voice says those lines.`;
      castRoutes.set(rec.route.cast, Object.assign({}, MAIN, { cast: rec.route.cast, name: "", gone: true }));
      log("error", note); status(note);
      if (made.get(rec.piece.id) === rec.m && !rec.m.complete) made.delete(rec.piece.id);
      pump(true); return;
    }
    if (settingFailed(e)) { stop(firstLine(e.message), true); return; }
    // The count is the chunk's own (P15): other chunks made meanwhile by other copies do not reset it.
    const t = trouble.get(`${rec.piece.id}#${i}`) || { n: 0, at: 0 };
    if (Date.now() - t.at > 120000) t.n = 0;
    t.at = Date.now();
    const step = t.n++;
    trouble.set(`${rec.piece.id}#${i}`, t);
    const where = total > 1 ? `piece ${rec.name}, chunk ${i + 1} of ${total}` : `piece ${rec.name}`;
    log("error", `the voice failed on ${where}${e && e.timeout ? " (no answer in time)" : ""}: ${firstLine((e && e.message) || e)}`);
    lastErr = { text: `The voice failed on ${where}${e && e.timeout ? " (no answer in time)" : ""}: ${firstLine((e && e.message) || e)}`, when: Date.now() };
    if (step >= TROUBLE.length) {
      pstate(rec.piece, "failed", { error: firstLine((e && e.message) || e) });
      giveUp(`The voice failed ${TROUBLE.length + 1} times on piece ${rec.name}: ${firstLine((e && e.message) || e)}. The reading has stopped; press Play to try again.`);
      return;
    }
    const restart = step >= 1 || !!(e && e.timeout);
    const what = restart ? TROUBLE[1] + (step === 0 ? " (it gave no answer)" : "") : TROUBLE[0];
    log("error", `recovery ${step + 1} of ${TROUBLE.length}: ${what}`);
    status(`The voice failed: ${what} (${step + 1} of ${TROUBLE.length})`);
    const altR = rec.route && rec.route.kind === "alt" ? rec.route.alt : null;
    if (restart && altR) {                         // this device's Chinese voice: it alone starts again; the reading voice goes on
      const myGen = gen;
      for (const r of making.values()) if (r.E === altR.engine) { for (const j of r.jobs.values()) clearTimeout(j.timer); r.jobs.clear(); }
      try { altR.engine.stop(); } catch (x) {}
      altR.ready = false; altR.loading = null;
      const ok = await loadAlt(altR);
      if (gen !== myGen || !ok) return;            // (it could not start again: altFailed handed its pieces on)
      log("voice", `${altR.engine.name} is back after the restart`);
    } else if (restart) {
      const myGen = gen;
      // Every other chunk in flight goes with the restart: asked again after it (an answer that still lands counts, late()) (P4).
      for (const r of making.values()) { for (const j of r.jobs.values()) clearTimeout(j.timer); r.jobs.clear(); }
      recovering = (async () => {
        try { engine.stop(); } catch (x) {}
        engineReady = null; engineLoaded = false;
        try { await loadEngine(); log("voice", "the voice is back after the restart"); return ""; }
        catch (x) { return firstLine((x && x.message) || x) || "unknown error"; }
      })();
      const bad = await recovering;
      recovering = null;
      if (gen !== myGen) return;
      if (bad) { giveUp(`The voice could not be restarted: ${bad}. The reading has stopped.`); return; }
    }
    pump(true);
  }

  // The voice failed for good (its recovery too): with sound ready the reading does not stop (2026-12-22: a PC away for a moment ended it with minutes of
  // sound in hand). The sound plays on, the voice is tried again every GIVE_MS, and only when it runs dry the reading stops with the reason.
  const GIVE_MS = 15000;
  let gaveUp = null;                 // { msg, at, trying?, n? }
  function giveUp(msg) {
    const ready = live ? 0 : readyNow() || 0;
    if (state === "stopped" || !(ready > 2)) { gaveUp = null; stop(msg, true); return; }
    if (!gaveUp) log("error", `${msg} (${Math.round(ready)} s of sound are ready: they play on, and the voice is tried again every ${GIVE_MS / 1000} s)`);
    gaveUp = { msg, at: performance.now() };
    for (const r of making.values()) for (const j of r.jobs.values()) clearTimeout(j.timer);
    making.clear();
    status(`The voice does not answer. The sound already here plays on (${ready >= 90 ? Math.round(ready / 60) + " minutes" : Math.round(ready) + " s"}), and it is tried again.`);
  }
  // ---- Feeding the stream in reading order ---------------------------------------------------------
  // The whole piece as one item (clips mode): the chunks' sound end to end, the word times shifted.
  function whole(m) {
    const n = m.chunks.reduce((s, c) => s + c.audio.length, 0), audio = new Float32Array(n), words = [], offs = [];
    let at = 0, t = 0;
    for (const c of m.chunks) { offs.push(t); audio.set(c.audio, at); at += c.audio.length; if (c.words) for (const w of c.words) words.push([w[0], t + w[1], t + w[2]]); t += c.dur; }
    return { audio, words: words.length ? words : null, sampleRate: m.chunks[0].sampleRate, dur: m.dur, tail: m.chunks[m.chunks.length - 1].tail || 0, offs };
  }
  // The share of the piece's speech in its chunks 0..i (the word timing spreads the piece over the sound
  // in so far divided by this, so the tint does not race through words still being made: P6).
  const coverOf = (m, i) => { if (i + 1 >= m.chunks.length) return 1; let a = 0, b = 0; m.chunks.forEach((x, j) => { b += x.chars; if (j <= i) a += x.chars; }); return b ? a / b : 1; };
  // A chunk held for its check, only while a listener checks before reading (else a stale mark: P13).
  const waitsForCheck = (x) => x.checked === false && LIS().active && LIS().state.mode === "before";
  async function feed() {
    if (feeding) { refeed = true; return; }
    feeding = true;
    try {
      while (state !== "stopped" && head && STREAM.isOpen) {
        if (STREAM.ahead() > aheadMax()) break;                // the tick tries again
        const h = head, list = lists.get(h.ch);
        if (!list) { loadList(h.ch).then(feed, (e) => stop(`The chapter could not be read: ${e.message}`, true)); break; }
        if (h.k >= list.length) {
          if (get("continueChapters") && h.ch + 1 < D().count) { head = { ch: h.ch + 1, k: 0 }; continue; }
          endMsg = h.ch + 1 >= D().count ? (D().count > 1 ? "The end of the book." : "") : `The end of ${D().label(h.ch).toLowerCase()} (Continue into the next chapter is off).`;
          log("playback", `all the sound is in: ${endMsg}`);
          STREAM.finish();
          head = null;
          break;
        }
        const piece = list[h.k], m = madeOrStored(piece);
        if (!m) { pump(); break; }                               // settle() feeds again when a chunk lands
        const clips = STREAM.mode !== "stream", n = m.chunks.length;
        if (m.run !== STREAM.run) { m.run = STREAM.run; m.appended = 0; }   // a new run (a jump, a new reading): the piece goes in whole again, from its first chunk
        if (m.appended >= n) { if (head === h) head = { ch: h.ch, k: h.k + 1 }; continue; }
        if (clips && !m.complete) { pump(); break; }
        const i = clips ? 0 : m.appended, c = m.chunks[i];
        if (c.dur == null) { pump(); break; }                     // the next chunk in order is not made yet
        if (clips ? m.chunks.some(waitsForCheck) : waitsForCheck(c)) break;   // waiting for the listener (check before reading): it feeds again
        // No room in the browser this reading (room): the next piece goes in once the sound played has made room for it
        // (an almost empty buffer always tries, so a piece longer than the room can never wedge the reading).
        if (room && STREAM.ahead() > 0.5 && STREAM.ahead() + (clips ? m.dur : c.dur) > room.ahead) break;
        const myGen = gen;
        const item = clips ? Object.assign({ id: piece.id, piece, ch: h.ch, url: m.url, dur: m.dur, sampleRate: m.chunks[0].sampleRate, offs: m.offs, hold: m.hold || "" }, m.url ? {} : whole(m))
          : { id: piece.id, piece, ch: h.ch, audio: c.audio, mp3: c.mp3, sampleRate: c.sampleRate, dur: c.dur, tail: c.tail || 0, words: c.words, chunk: i, chunks: n, cover: coverOf(m, i), hold: m.hold || "" };   // hold: a placeholder (the device says the piece there, or it is skipped)
        // m.appending: not let go while its clip is going into the stream. Before (steady-tests 2026-10-22),
        // a piece evicted during this await had no url yet, so letGo skipped STREAM.forget: its entry and
        // blob stayed in the stream with no made record (playfix P3 on a busy PC).
        m.appending = true;
        try {
          try { await STREAM.append(item); } finally { m.appending = false; }
          if (gen !== myGen) break;
          appendFails = 0;
          if (clips) { m.url = item.url; m.offs = item.offs; m.appended = n; for (const x of m.chunks) delete x.audio; }
          else { if (item.mp3) c.mp3 = item.mp3; if (c.mp3) delete c.audio; m.appended = i + 1; }   // the encoded copy is enough from here
          if (m.appended >= n) storeIt(m, h.ch);          // all of it in: kept in the sound store
        } catch (e) {
          if (gen !== myGen) break;
          if (!clips && item.mp3 && !c.mp3) c.mp3 = item.mp3;  // the encoded copy is kept for the next try
          // The browser has no room for more sound: held here, said once (full); the tick tries again as the sound
          // plays. With almost nothing ready that is no full buffer but a failure, and it stops as one.
          if (noRoom(e) && STREAM.ahead() >= MIN_ROOM_SEC) { full(e); break; }
          log("error", `piece ${nameOf(h.ch, h.k)}${n > 1 ? ` (chunk ${i + 1} of ${n})` : ""} could not be added to the sound: ${firstLine(e.message)}`);
          if (++appendFails >= 3) { stop(noRoom(e) ? `This device has no room for the sound (${firstLine(e.message)}). The reading has stopped.` : `The sound could not be played: ${firstLine(e.message)}. The reading has stopped.`, true); break; }
        }
        if (m.appended >= n && head === h) head = { ch: h.ch, k: h.k + 1 };   // else a jump moved it meanwhile
      }
    } catch (e) { log("error", "feeding the stream failed", e); }
    finally {
      feeding = false;
      if (refeed) { refeed = false; feed(); }
    }
  }

  // ---- A voice that speaks for itself --------------------------------------------------------------
  // say() speaks the piece at head and moves head on, piece after piece, across chapters; a pause
  // piece is half a second of waiting. The playhead follows the voice's word boundaries (speak's
  // callback) and, between them or without them, the engine's estimate (the 250 ms tick), both as
  // character positions in the piece's speech: the timing (highlight.js) works on that axis, the
  // piece's length standing in for its duration.
  const liveSrc = () => (source === "off" ? "off" : source === "voice" && engine && engine.hasBoundaries && engine.hasBoundaries() ? "voice" : "estimate");
  function say() {
    if (!live || state !== "playing" || saying || !head || !engineUp()) return;
    const h = head, list = lists.get(h.ch);
    if (!list) { loadList(h.ch).then(say, (e) => stop(`The chapter could not be read: ${e.message}`, true)); return; }
    if (h.k >= list.length) {
      if (get("continueChapters") && h.ch + 1 < D().count) { head = { ch: h.ch + 1, k: 0 }; say(); return; }
      stop(h.ch + 1 >= D().count ? (D().count > 1 ? "The end of the book." : "") : `The end of ${D().label(h.ch).toLowerCase()} (Continue into the next chapter is off).`, false, true);
      return;
    }
    const piece = list[h.k], myGen = gen, route = piece.pause ? MAIN : routeFor(piece.lang);
    const rec = { piece, ch: h.ch, k: h.k, name: nameOf(h.ch, h.k), t0: performance.now(), jobs: new Map(), route };
    saying = rec;
    making.set(piece.id, rec);
    const from = cut && cut.id === piece.id && route.kind === "main" ? wordsBack(piece.speech, cut.chars, 2) : 0;
    cut = null;
    const entry = { id: piece.id, piece, ch: h.ch, dur: piece.speech.length || 1, words: VKWORDS.wordsOf(piece.speech).map((w) => [w.text, w.from, w.to]) };
    liveEntry = entry;
    follow(entry, from);
    const settle = (r) => {
      if (gen !== myGen || saying !== rec) return;
      saying = null; making.delete(piece.id);
      if (r && r.cancelled) return;
      if (r && r.skipped && route.lang) { skipNote({ lang: route.lang, why: noVoice(route.lang) }); stats.skipped++; pstate(piece, "skipped", { why: noVoice(route.lang) }); }   // no voice of its language here (webspeech.js said nothing)
      const ms = performance.now() - rec.t0;
      stats.pieces++; stats.chars += piece.speech.length; stats.synthMs += ms; stats.sound += ms / 1000;
      trouble.delete(`${piece.id}#0`);
      if (!piece.pause) log("pieces", `${route.kind === "skip" ? "skipped" : route.kind === "alt" ? `played (${route.name})` : "said"} ${rec.name} — ${piece.speech.length} chars in ${sec(ms)} s${from ? ` (from character ${from})` : ""}${r && r.stuck ? " (the voice never said it had finished)" : ""}`);
      if (head && head.ch === h.ch && head.k === h.k) head = { ch: h.ch, k: h.k + 1 };   // else a jump moved it meanwhile
      say();
    };
    let p;
    if (piece.pause) p = new Promise((r) => setTimeout(() => r({}), PAUSE_SEC * 1000));
    else if (route.kind === "skip") { skipNote(route); stats.skipped++; pstate(piece, "skipped", { why: route.why }); p = new Promise((r) => setTimeout(() => r({}), SKIP_SEC * 1000)); }
    else if (route.kind === "alt") p = sayAlt(rec, route, entry);
    else {
      const on = { boundary: (chars) => { if (gen === myGen && saying === rec) follow(entry, chars); } };
      const other = !!(route.lang && !route.own), lang = other ? { lang: route.lang, langVoice: route.langVoice || "" } : {};   // another language: the device's voice for it (only a voice of that language: webspeech.js)
      try { p = Promise.resolve(engine.speak(other ? piece : Object.assign({}, piece, { speech: forMain(piece.speech) }), Object.assign({}, engineOpts, { from, speed: get("speed"), volume: get("volume") }, lang), on)); }
      catch (e) { p = Promise.reject(e); }
      prefetchLive(h);                              // the next Chinese pieces are made while this one is said
    }
    p.then(settle, (e) => { if (gen === myGen && saying === rec) { saying = null; failed(Object.assign(rec, { m: { chunks: [{}], done: 0 } }), 0, e); } });
  }
  // ---- Live mode: a Chinese piece made by this device's Chinese voice and played here (an AudioContext of its own),
  // between the browser's pieces; made ahead while the browser speaks (prefetchLive). The browser's own speed is Talking
  // speed times Playback speed, so the Chinese is made at that pace too. Pause suspends it in place; a jump drops it.
  let actx = null, again = null;
  const liveBufs = new Map();        // piece id -> { key, p: Promise of its sound }: Chinese pieces made ahead (live mode)
  function liveCtx() {
    if (!actx || actx.state === "closed") { actx = new (globalThis.AudioContext || globalThis.webkitAudioContext)(); again = actx.createGain(); again.connect(actx.destination); }
    return actx;
  }
  function makeLive(p, route) {
    const pace = (Number(get("pace")) || 1) * (Number(get("speed")) || 1), key = `${route.key} ${pace}`, had = liveBufs.get(p.id);
    if (had && had.key === key) return had.p;
    const a = route.alt;
    const pr = (async () => {
      if (!a.ready && !(await loadAlt(a))) throw Object.assign(new Error("the Chinese voice could not start"), { moved: true });
      const r = await a.engine.synth({ id: `${p.id}#live`, chapter: p.chapter, parts: p.parts, speech: p.speech, chunk: 0, chunks: 1, title: p.title }, Object.assign({}, a.opts, { pace }));
      if (!r || !r.audio || !r.audio.length) throw new Error(`${a.engine.name} gave no sound for piece ${p.id}`);
      return r;
    })();
    pr.catch(() => {});
    liveBufs.set(p.id, { key, p: pr });
    while (liveBufs.size > 8) liveBufs.delete(liveBufs.keys().next().value);
    return pr;
  }
  function prefetchLive(h) {
    const list = lists.get(h.ch);
    if (!list) return;
    for (let k = h.k + 1; k < Math.min(list.length, h.k + 4); k++) { const q = list[k], r = q.pause ? MAIN : routeFor(q.lang); if (r.kind === "alt") makeLive(q, r); }
  }
  async function sayAlt(rec, route, entry) {
    const myGen = gen, p = rec.piece, mine = () => gen === myGen && saying === rec;
    let r;
    try { r = await makeLive(p, route); }
    catch (e) {
      if (!mine()) return { cancelled: true };
      if (e && e.moved) { saying = null; making.delete(p.id); setTimeout(say, 0); return { cancelled: true }; }   // the route changed (altFailed): said the new way
      throw e;
    }
    while (mine() && state === "paused") { await new Promise((w) => { rec.wake = w; }); rec.wake = null; }
    if (!mine()) return { cancelled: true };
    liveBufs.delete(p.id);
    prefetchLive({ ch: rec.ch, k: rec.k });
    const c = liveCtx();
    try { await c.resume(); } catch (e) {}
    if (!mine()) return { cancelled: true };
    const buf = c.createBuffer(1, r.audio.length, r.sampleRate || route.alt.engine.sampleRate || 24000);
    buf.copyToChannel(r.audio instanceof Float32Array ? r.audio : Float32Array.from(r.audio), 0);
    again.gain.value = Math.max(0, Math.min(1, Number(get("volume"))));
    Object.assign(entry, { dur: buf.duration, words: null, timing: null });   // the marks follow its sound's clock (the 250 ms tick)
    return new Promise((res) => {
      const src = c.createBufferSource();
      src.buffer = buf; src.connect(again);
      const play = rec.play = { src, start: c.currentTime + 0.02, done: false };
      const end = (cancelled) => { if (play.done) return; play.done = true; try { src.disconnect(); } catch (e) {} if (rec.play === play) rec.play = null; res(cancelled ? { cancelled: true } : {}); };
      play.cancel = () => { try { src.stop(); } catch (e) {} end(true); };
      src.onended = () => end(false);
      src.start(play.start);
    });
  }
  // A language with no voice here (or set to Don't read): its parts are skipped, said once per reading.
  const skipSaid = new Set();
  function skipNote(route) {
    if (skipSaid.has(route.lang)) return;
    skipSaid.add(route.lang);
    log("voice", route.why);
    status(route.why);
  }
  // Stop saying the piece in hand (a pause, a jump); keeps where it was cut when asked.
  function hush(keep) {
    const r = saying;
    if (!r) { if (!keep) cut = null; return; }
    if (r.route && r.route.kind === "alt") {      // a Chinese piece of our own: a pause suspends it in place, a jump drops it
      if (keep) { if (r.play && actx) { try { actx.suspend(); } catch (e) {} } return; }
      saying = null; making.delete(r.piece.id);
      if (r.play) r.play.cancel();
      if (r.wake) r.wake();
      return;
    }
    const p = keep && !r.piece.pause && engine.position ? engine.position() : null;
    cut = p ? { id: r.piece.id, chars: Math.round(p.chars) } : null;
    saying = null; making.delete(r.piece.id);
    try { engine.stop(); } catch (e) {}
    if (cut) log("playback", `paused at character ${cut.chars} of piece ${r.name}${p.estimated ? " (estimated)" : ""}`);
  }
  // The start of the word `back` words before the one holding character `at` (0 = the start).
  function wordsBack(text, at, back) {
    const starts = VKWORDS.wordsOf(text).map((w) => w.from);
    let k = starts.findIndex((s) => s > at);
    if (k < 0) k = starts.length;
    k = k - 1 - back;
    if (k <= 1 || text.length - starts[k] < PIECES.limit(text, 84) / 3.5) return 0;    // nearly the start, or a few words left: the whole piece
    return starts[k];
  }

  // ---- Following the sound: the playhead, the marks, the paragraph read, the screen -------------
  // The word lag (one timing line per piece, Jon's "due / moved / on screen"): for every word the
  // tint moved to, how long after the clock said it was due the tint moved (this tick), and how long
  // after that the frame reached the screen (a present.js marker; the line waits 600 ms for the
  // last marks to be reported).
  let lag = null;                    // { name, marks: [{ due, moved, m }] } for the piece being spoken
  function lagLine(L) {
    if (!L || !L.marks.length) return;
    const med = (a) => { const s = a.slice().sort((p, q) => p - q); return Math.round(s[s.length >> 1]); }, worst = (a) => Math.round(Math.max(...a));
    const moved = L.marks.map((x) => x.moved - x.due), shown = L.marks.filter((x) => x.m.render > 0).map((x) => x.m.render - x.due), never = L.marks.length - shown.length;
    const screen = shown.length ? `median ${med(shown)} / worst ${worst(shown)} ms${never ? ` (${never} never shown)` : ""}`
      : PRESENT.supported ? `not reported (no frame was presented: the page hidden, or a browser that shows nothing)` : "not measurable here (no Element Timing)";
    lastLag = `piece ${L.name}: ${L.marks.length} words; the tint moved median ${med(moved)} / worst ${worst(moved)} ms after due; on screen ${screen}`;
    log("timing", `word lag, ${lastLag}`);
  }
  // A new piece under the playhead (play, a jump, or the stream moving on): the last piece's lag line
  // goes out, a record is opened for this one (none for a voice that speaks for itself).
  function startLag(name) {
    if (lag) { const L = lag; setTimeout(() => lagLine(L), 600); }
    lag = live ? null : { name, marks: [] };
  }
  function follow(entry, at) {
    const t = VKWORDS.timing(entry, live ? liveSrc() : source);
    const { part, word, from } = VKWORDS.at(t, Math.max(0, at - (entry.lead || 0)));
    // The sound runs on into the next chapter while "Keep reading into the next chapter" is off: it was switched off
    // after that chapter was already made ahead (a live setting; external-input-bug-find 2). The reading ends here,
    // at the end of the chapter being heard, as it would have with the setting off from the start.
    if (playhead && entry.ch > playhead.ch && !get("continueChapters")) {
      stop(`The end of ${D().label(playhead.ch).toLowerCase()} (Continue into the next chapter is off).`, false, true);
      return;
    }
    if (!playhead || playhead.id !== entry.id) {
      const list = lists.get(entry.ch), k = list ? QUEUE.indexOf(list, entry.id) : -1, name = k >= 0 ? nameOf(entry.ch, k) : entry.id;
      startLag(name);
      // One line per piece start: where the piece sits in the stream (its measured start) and where the clock is.
      // (Until 2026-10-26 it also printed "PCM sum would say …, N ms off": the sum of the pieces' sound lengths,
      // which falls behind by each MP3 piece's padding, 50-70 ms a piece. Nothing uses that sum, and in a log it read
      // like a fault (pc-relay\external-input.md §3.3), so it is gone; test/timing.mjs still measures the drift.)
      if (!live && entry.start != null) log("timing", `piece ${name} starts at ${entry.start.toFixed(3)} s in the stream; clock ${(entry.start + at).toFixed(3)} s (+${Math.round(at * 1000)} ms in), tick gap ${Math.round(STREAM.tickGap())} ms, clock step ${Math.round(STREAM.clock.gap)} ms${STREAM.framesOn ? "" : " (word timing off: no frame loop, the clock read every 100 ms)"}${entry.chunks > 1 ? `; ${entry.chunks} chunks` : ""}`);
    }
    if (entry.hold !== "skip") heardNow(entry.piece);   // the kit's bars: this piece playing, the one before done
    if (!playhead || playhead.id !== entry.id || playhead.part !== part) { playhead = { ch: entry.ch, id: entry.id, part, word: -1 }; moved(entry.piece, part); }
    if (word !== playhead.word) {
      playhead.word = word;
      M().word(entry.piece, part, word);
      if (lag && word >= 0 && lag.marks.length < 400 && document.visibilityState === "visible") {
        const now = performance.now();
        lag.marks.push({ due: now - Math.max(0, at - (entry.lead || 0) - from) * 1000 / (Number(get("speed")) || 1), moved: now, m: PRESENT.mark() });
      }
    }
    nowReading(entry, part, word, t, Math.max(0, at - (entry.lead || 0)));
  }
  // ---- The notification title per sentence (E6) ----------------------------------------------------
  // The lock-screen notification is drawn by the system, so it moves even while a busy card freezes
  // the page: its title is the sentence being read now (trimmed to TITLE_MAX characters) and its
  // second line "Ch 3103 · ¶ 12" (media.js). The sentence comes from the word under the playhead (the
  // voice's times or the estimate), else from the time's share of the paragraph (word timing Off).
  // Only a change is passed on; nothing moves while paused (the clock stands still).
  const TITLE_MAX = 80;
  let nowKey = "", nowSaid = null;   // nowSaid: { title, line, ch, para }
  function clip(s) {
    s = String(s).replace(/\s+/g, " ").trim();
    if (s.length <= TITLE_MAX) return s;
    const cut = s.lastIndexOf(" ", TITLE_MAX - 1);
    return s.slice(0, cut > TITLE_MAX / 2 ? cut : TITLE_MAX - 1).replace(/[\s,;:]+$/, "") + "…";
  }
  function nowReading(entry, part, word, t, sec) {
    const x = entry.piece && entry.piece.parts[part];
    if (!x) return;
    const key = word >= 0 ? `${entry.id}|${part}|${word}` : `${entry.id}|${part}|~${Math.floor(sec * 2)}`;
    if (key === nowKey) return;
    nowKey = key;
    const text = String(x.text || "");
    let pos = 0;
    if (word >= 0) { const w = VKWORDS.wordsOf(text)[word]; pos = w ? w.from : 0; }
    else { const p = t.parts[part]; if (p && p.to > p.from) pos = Math.max(0, Math.min(1, (sec - p.from) / (p.to - p.from))) * text.length; }
    const ss = PIECES.sentences(text), s = ss.find((y) => pos < y.to) || ss[ss.length - 1];
    const title = clip(s ? text.slice(s.from, s.to) : text);
    if (!title) return;
    const n = D().label(entry.ch, true), line = D().line ? D().line(entry.ch, x.para) : x.para < 0 ? `${n} · the title` : `${n} · ¶ ${x.para + 1}`;   // (the kit's apps: their own line)
    if (nowSaid && nowSaid.title === title && nowSaid.line === line) return;
    nowSaid = { title, line, ch: entry.ch, para: x.para };
    MEDIA.now(nowSaid);
  }
  // What the player is busy with right now (for the timing lines).
  const progress = (r) => (r.m && r.m.chunks.length > 1 ? ` chunk ${Array.from(r.jobs.keys()).map((i) => i + 1).join("+") || "?"} of ${r.m.chunks.length}` : "");
  function activity() {
    const w = [];
    if (making.size) w.push(`${live ? "saying" : "making"} ${Array.from(making.values()).map((r) => `${r.name}${progress(r)} (${sec(performance.now() - r.t0)} s so far)`).join(", ")}${engine && engine.runsOn ? " on " + engine.runsOn : ""}`);
    if (STREAM.busy) w.push(STREAM.busy);
    if (loading.size) w.push(`preparing ${Array.from(loading.keys()).map((ch) => D().label(ch, true)).join(", ")}`);
    if (recovering) w.push("restarting the voice");
    else if (engine && engineReady && !engineLoaded) w.push("loading the voice");
    for (const a of alts.values()) if (a.loading) w.push(`loading ${a.engine.name}`);
    if (dev) w.push(`the device says ${dev.piece.id} (${PIECES.langName(dev.piece.lang)})`);
    if (!w.length && head && STREAM.ahead() >= aheadMax() - 0.5) return `nothing: the read-ahead is full (${STREAM.ahead().toFixed(0)} s ready)`;
    return w.join("; ") || "nothing (idle)";
  }
  STREAM.on("time", (entry, at) => {
    if (state === "stopped" || !entry || live) return;
    if (dev) return;                                           // the device is saying a piece: its own boundaries move the marks
    if (entry.hold === "device") { if (!entry.said && state === "playing") sayDevice(entry, ""); return; }
    const missed = state === "playing" ? passedHold(entry) : null;
    if (missed) { sayDevice(missed, entry.id); return; }     // a placeholder slipped past between two ticks: said now, then this piece from its start
    if (entry.hold === "skip" && !entry.told) { entry.told = true; skipNote(routeFor(entry.piece.lang)); stats.skipped++; pstate(entry.piece, "skipped", { why: routeFor(entry.piece.lang).why }); }
    follow(entry, at);
  });
  // ---- Another script said by the device's own voice between a model voice's pieces (synth mode) ------------------
  // The stream reaches the piece's placeholder (madeHold): it pauses there, the device says the piece with its voice for
  // that language (the marks follow its word boundaries, or the estimate), then the stream goes on. Pause cuts it (said
  // again from two words before at Play), a jump or Stop drops it. On Android with the page hidden Chrome says nothing:
  // the piece is skipped, said in the log, and the reading goes on.
  let dev = null, devCut = null;     // dev: the piece being said now; devCut: { e, id, from, back } where a pause cut it
  function passedHold(entry) {
    const es = STREAM.entries, i = es.indexOf(entry);
    let found = null;
    for (let j = i - 1; j >= 0 && es[j].run === entry.run && es[j].hold; j--) if (es[j].hold === "device" && !es[j].said) found = es[j];
    return found;
  }
  async function sayDevice(e, back) {
    const piece = e.piece, route = routeFor(piece.lang), W = ENGINE.get("webspeech"), myGen = gen;
    e.said = true;
    STREAM.pause();
    const d = dev = { e, back, piece, W, entry: { id: piece.id, piece, ch: e.ch, dur: piece.speech.length || 1, words: VKWORDS.wordsOf(piece.speech).map((w) => [w.text, w.from, w.to]) } };
    const from = devCut && devCut.id === piece.id ? devCut.from : 0;
    devCut = null;
    follow(d.entry, from);
    const name = PIECES.langName(piece.lang);
    let why = "";
    if (ANDROID && document.visibilityState === "hidden") why = `${name} is said only while the screen is on (Chrome speaks only for a page in view)`;
    else if (!W || !(await W.listReady())) why = `this ${devWord()} lists no voices`;
    if (gen !== myGen || dev !== d) return;
    const v = why ? null : W.pickFor(piece.lang, route.langVoice || "");
    if (!why && !v) why = noVoice(piece.lang);
    if (why) {
      log("voice", `piece ${piece.id} (${name}) not said: ${why}`);
      if (!skipSaid.has(piece.lang + " here")) { skipSaid.add(piece.lang + " here"); status(Cap(why) + (/[.]$/.test(why) ? "" : ": those parts are skipped.")); }
      stats.skipped++;
      devEnd(d);
      return;
    }
    stats.device++;
    let res = null;
    try {
      res = await W.speak({ id: piece.id, speech: piece.speech }, { from, lang: piece.lang, langVoice: route.langVoice || "", speed: get("speed"), pace: get("pace"), volume: get("volume") }, { boundary: (chars) => { if (dev === d) follow(d.entry, chars); } });
    } catch (x) {
      if (gen !== myGen || dev !== d) return;
      log("error", `${v.name} could not say piece ${piece.id} (${name}): ${firstLine((x && x.message) || x)}; the reading goes on`);
      status(`This ${devWord()}'s ${name} voice could not say a part (${firstLine((x && x.message) || x)}): the reading goes on.`);
    }
    if (gen !== myGen || dev !== d || (res && res.cancelled)) return;   // a pause, a jump or a stop took over
    log("pieces", `said ${piece.id} (${name}) with ${v.name}${from ? ` (from character ${from})` : ""}`);
    devEnd(d);
  }
  function devEnd(d) {
    if (dev !== d) return;
    dev = null;
    if (state !== "playing") return;
    if (d.back) STREAM.seek(d.back, 0);           // the piece after it had begun: from its start
    STREAM.play();
  }
  function devStop(keep) {                         // keep: a pause (said again from two words before at Play)
    const d = dev;
    if (!keep) devCut = null;
    if (!d) return;
    dev = null;
    if (keep) { const pos = d.W.position && d.W.position(); devCut = { e: d.e, id: d.piece.id, back: d.back, from: pos ? wordsBack(d.piece.speech, Math.round(pos.chars), 2) : 0 }; d.e.said = false; }
    try { d.W.stop(); } catch (x) {}
  }
  // Where the reading is: the host keeps the spot (the reader: saved per book, P10) and moves the screen (not while a
  // chapter picked by hand is on its way); the kit gives its "piece" event.
  function moved(piece, part) {
    const para = piece.parts[part].para;
    hostCall("spot", playhead.ch, para);
    if (soundKey && !live) SOUNDSTORE.at(soundKey, D().id, playhead.ch);
    M().speak(piece, part);
    if (playhead.ch !== mediaCh) { mediaCh = playhead.ch; MEDIA.update(); }
    hostCall("follow", playhead.ch, piece, part, para, !!picked);
  }
  // The screen back on the reading (the lock turned on, or the chapter drawn again).
  function show() {
    if (state === "stopped") { hostCall("showStopped"); return; }   // nothing plays: the Play-start marker
    if (!playhead || picked) return;
    const list = lists.get(playhead.ch), k = list ? QUEUE.indexOf(list, playhead.id) : -1;
    if (k >= 0) moved(list[k], playhead.part);
  }

  // ---- Moving the reading --------------------------------------------------------------------------
  // Where part `part` of a made piece starts in its sound (s; 0 for the first part): the highlight's own timing.
  function partOffset(m, part) {
    if (!part || !m || !m.complete) return 0;
    const words = [];
    let t = 0;
    for (const c of m.chunks) { if (c.words) for (const w of c.words) words.push([w[0], t + w[1], t + w[2]]); t += c.dur || 0; }
    const tm = VKWORDS.timing({ piece: m.piece, dur: m.dur, words: words.length ? words : null, cover: 1 }, source === "voice" && words.length ? "voice" : "off");
    const p = tm.parts[Math.min(part, tm.parts.length - 1)];
    return p ? Math.max(0, Math.min(m.dur - 0.05, p.from)) : 0;
  }
  // The pieces of a chapter split while moving (QUEUE): head keeps pointing at its own piece.
  function keepHead(ch, fn) {
    const list = lists.get(ch), id = head && head.ch === ch && list && list[head.k] ? list[head.k].id : null;
    const r = fn();
    if (id) { const k = QUEUE.indexOf(list, id); if (k >= 0) head.k = k; }
    return r;
  }
  function jump(ch, k, why, part = 0) {
    const list = lists.get(ch), piece = list[k];
    const m = part ? madeOrStored(piece) : null, off = m ? partOffset(m, part) : 0;
    if (!off) part = 0;
    const where = piece.title ? "the title" : "paragraph " + (piece.parts[part].para + 1);
    log("playback", `${why}: piece ${nameOf(ch, k)} (${where}${part ? `, ${off.toFixed(1)} s into its sound` : ""})`);
    playhead = { ch, id: piece.id, part, word: -1 };
    M().word(null, 0, -1);
    moved(piece, part);
    startLag(nameOf(ch, k));
    if (live) { hush(false); head = { ch, k }; status(""); say(); return; }
    // The device saying another language's piece: dropped, and the stream (waiting for it) plays from the new place. The
    // placeholders before the place jumped to count as passed (never "slipped past": passedHold), those from it on are
    // said when the stream reaches them (a jump back over one says it again).
    const wasDev = !!dev, tgt = STREAM.entries.find((x) => x.id === piece.id && x.run === STREAM.run);
    devStop(false);
    for (const e of STREAM.entries) if (e.hold === "device") e.said = !!(tgt && e.run === tgt.run && e.start < tgt.start);
    if (wasDev && state === "playing") STREAM.play();
    if (STREAM.seek(piece.id, off)) return;
    STREAM.park({ id: piece.id, off });
    // Use my PC: the pieces asked for the old place are dropped on the PC at once, so the new place's
    // piece does not wait behind a deep queue (each is asked again if the reading gets back to it).
    if (cloudOn() && making.size) {
      for (const rec of making.values()) for (const j of rec.jobs.values()) clearTimeout(j.timer);
      making.clear();
      try { engine.stop(); } catch (e) {}
    }
    head = { ch, k };
    status("");
    pump();
    feed();
  }
  async function jumpToPara(ch, para, why) {
    if (state === "stopped") return;
    if (setup === gen) { wanted = { ch, para }; log("playback", `${why} while the voice loads: the reading will start at paragraph ${para + 1}`); return; }   // play() starts there (P8)
    let list;
    try { list = await loadList(ch); } catch (e) { log("error", "the chapter could not be read", e); status(`The reading could not move: the chapter could not be read (${firstLine(e.message)}).`); return; }
    if (state === "stopped") return;
    const at = QUEUE.locate(list, para);
    if (!at) { log("playback", `${why}: nothing to read at or after paragraph ${para + 1}; the reading stays where it is`); status("Nothing to read from that paragraph on: the reading stays where it is."); return; }
    const to = keepHead(ch, () => QUEUE.place(list, para, keepWhole));   // a joined piece with its sound on hand stays whole
    jump(ch, to.k, why, to.part);
  }
  // One step = one paragraph, however many pieces (voices) it has: ⏭ goes to the first piece of the next one, ⏮ to the start of this one, or, at its start,
  // to the start of the one before.
  const paraAt = (list, x) => { const p = list[x.k]; if (!p || !p.parts) return null; const q = p.parts[Math.max(0, Math.min(p.parts.length - 1, x.part || 0))]; return q ? q.para : null; };
  function stepPara(list, k, part, d) {
    const here = paraAt(list, { k, part });
    const prev = k > 0 && !list[k - 1].pause ? paraAt(list, { k: k - 1, part: Infinity }) : null;
    let to;
    if (d < 0 && here != null && prev === here && !(part > 0)) to = { k: k - 1, part: 0 };      // inside a paragraph of several pieces: back to its start
    else { to = QUEUE.move(list, k, part, d, keepWhole); if (d > 0) while (to.k >= 0 && to.k < list.length && here != null && paraAt(list, to) === here) { const n = QUEUE.move(list, to.k, to.part, d, keepWhole); if (n.k === to.k && n.part === to.part) break; to = n; } }
    if (d < 0 && to.k > 0 && to.k < list.length) { const p = paraAt(list, to); while (to.k > 0 && !(to.part > 0) && list[to.k].parts.length === 1 && !list[to.k - 1].pause && paraAt(list, { k: to.k - 1, part: Infinity }) === p) to = { k: to.k - 1, part: list[to.k - 1].parts.length - 1 }; }
    return to;
  }
  async function step(d) {
    if (state === "stopped") { if (shownCh() >= 0) hostCall("setPara", (hostCall("para") || 0) + d, true); return; }
    if (setup === gen) { if (shownCh() >= 0) { const base = wanted && wanted.ch === shownCh() ? wanted.para : hostCall("para") || 0; hostCall("setPara", base + d, true); } return; }   // loading: the "para" event records where to start (P8)
    if (!playhead) return;
    let { ch } = playhead;
    const list = lists.get(ch), k = list ? QUEUE.indexOf(list, playhead.id) : -1;
    if (k < 0) return;
    // A joined piece whose sound is on hand is stepped through part by part, never split (its sound would be lost).
    let to = keepHead(ch, () => stepPara(list, k, playhead.part, d));
    if (to.k < 0 || to.k >= list.length) {
      ch += d;
      if (ch < 0 || ch >= D().count) { hostCall("edge", d); return; }
      let other;
      try { other = await loadList(ch); } catch (e) { log("error", "the chapter could not be read", e); return; }
      if (state === "stopped") return;
      to = keepHead(ch, () => QUEUE.edge2(other, d, keepWhole));
      if (to.k < 0) return;
    }
    jump(ch, to.k, d < 0 ? "previous piece" : "next piece", to.part);
  }

  // ---- Play, pause, stop ---------------------------------------------------------------------------
  // The time spent playing this reading, the span still open included: stop() writes the summary
  // BEFORE it leaves "playing", so stats.playedMs alone said "played 0 min 0 s" after a reading that
  // was never paused (Jon's RedMagic log, V1.0.202).
  const playedNow = () => stats.playedMs + (state === "playing" ? Date.now() - playingSince : 0);
  function setState(s) {
    if (s === state) return;
    if (state === "playing") stats.playedMs += Date.now() - playingSince;
    if (s === "playing") { playingSince = Date.now(); onAir(); if (air) { try { air.postMessage({ t: "plays", me: ME, app: appKey() }); } catch (e) {} } }
    state = s;
    hostCall("update", s);
    log("playback", s);
    KEEPALIVE.settle();
    MEDIA.update();
    SCREEN.update();
  }
  // ---- The status (playbar.js draws it; the bar's line 2026-11-08, the technical line 2026-10-18) ----
  // bar: the one line the bottom bar shows (barNow, below). line1, the technical line (the sheet's technical
  // details): the state and the compute-heavy parts at work ("Playing · Kokoro fp32 (card) · Whisper base (card)",
  // "scroll pause"); an error replaces it when the reading stopped, or leads it (the listener stopped, the reading
  // goes on); a notice (status(text)) shows while the state it was given in lasts (15 s at most while playing).
  // work: the chunks being made and checked ("making 3103: 5 6.2 8 · checking 3103: 3 4"), ready = seconds of sound
  // made ahead of the playhead (STREAM.ahead()), the voice's speed. detail() is the sheet's technical details.
  const NOTICE_MS = 15000;
  let lastStatus = "", lastError = false, statusAt = 0, statusState = "", lastErr = null, lastLag = "";
  function status(text, isError) {
    lastStatus = text || ""; lastError = !!isError && !!lastStatus; statusAt = performance.now(); statusState = state;
    if (lastError) lastErr = { text: lastStatus, when: Date.now() };
    refresh();
  }
  // On Android the device's own voices stop when the screen is off (nothing of ours plays, so nothing
  // resumes from the background: BUGS 24): said on the status line whenever a browser voice is chosen.
  const BROWSER_NOTE = "browser voices stop when the screen is off; a model voice keeps reading";
  const voiceKind = () => { try { return pickEngine().engine.id; } catch (e) { return ""; } };
  const browserNote = () => (ANDROID && !get("useMyPC") && voiceKind() === "webspeech" ? BROWSER_NOTE : "");   // (the PC's voice is never a browser voice)
  // The voice in short: "Kokoro fp32 (card)", "Piper (processor, 4 copies)", "Browser voices (the device speaks)".
  function voiceShort() {
    if (!engine) return "";
    if (engine.id === "cloud" && globalThis.CLOUDVOICE && CLOUDVOICE.short) return CLOUDVOICE.short();
    if (live) return `${engine.name} (the device speaks)`;
    const o = engineOpts || {}, n = copiesNow(), asked = copiesAsked(), short = engine.pool && engine.pool.growFailed;
    const name = engine.name + (engine.id === "kokoro" && o.precision ? " " + o.precision : "");
    const count = n < asked ? `, ${n} of ${asked} copies${short ? ` (no more: ${short})` : ""}` : n > 1 ? `, ${n} copies` : "";
    const where = onCard() ? "card" : engine.runsOn ? `processor${count}` : "";
    return `${name}${where ? ` (${where})` : ""}`;
  }
  const noticeNow = () => (lastStatus && statusState === state && (state !== "playing" || performance.now() - statusAt < NOTICE_MS) ? lastStatus : "");
  // The voice the reading waits for now, or null: the reading voice before it is in (a restart too), or, when the next
  // piece to hear is another voice's, that voice while it loads (the Chinese voice's first download). { E, restart, alt }.
  const nextHeard = () => { const l = head && lists.get(head.ch); return l && head.k < l.length ? l[head.k] : null; };
  const heardPiece = () => { const l = playhead && lists.get(playhead.ch), k = l ? QUEUE.indexOf(l, playhead.id) : -1; return k >= 0 ? l[k] : null; };
  function waitsFor() {
    if (!engine) return { E: null };
    if (recovering) return { E: engine, restart: true };
    const altWait = (r) => (r && r.kind === "alt" && !r.alt.ready && !r.alt.failed ? { E: r.alt.engine, alt: true, who: r.cast ? r.name || "a character" : "" } : null);
    if (live) return !engineLoaded ? { E: engine } : altWait(saying && saying.route);
    const p = nextHeard();
    if (!p) return engineReady && !engineLoaded ? { E: engine } : null;
    const r = routeP(p);
    if (r.kind === "alt") return altWait(r);
    if ((r.kind === "main" || r.kind === "pc") && !engineLoaded) return { E: engine };
    return null;
  }
  function line1() {
    const notice = noticeNow();
    if (state === "stopped") {
      if (lastError && notice) return { lead: "", text: notice, err: true };          // the error replaces the line
      return { lead: "", text: ["Stopped", notice, browserNote(), globalThis.CLOUDVOICE && CLOUDVOICE.using ? CLOUDVOICE.using() : ""].filter(Boolean).join(" · "), err: false };
    }
    const lead = LIS().state.why ? LIS().note() : lastError && notice ? notice : "";
    const parts = [], w = waitsFor();
    if (state === "paused") parts.push("Paused");
    if (w && !w.alt) parts.push(recovering ? "Restarting the voice…" : engine && engine.waiting && engine.status ? "" : "Loading voice…", engine && engine.status ? engine.status : "");   // Use my PC waiting: "Waiting for the PC · Can't reach the PC yet: …"
    else {
      if (state === "playing") parts.push("Playing");
      if (engineLoaded) parts.push(voiceShort());                  // (a reading voice not needed yet is not loaded: other languages)
      const other = otherVoice(dev ? dev.piece : heardPiece());
      if (other) parts.push(other);
      if (w) parts.push(`${w.who ? `the voice of ${w.who}` : "the Chinese voice"}: ${w.E.status || "starting…"}`);
      const L = LIS().brief();
      if (L) parts.push(L);
      if (held) parts.push("scroll pause");
    }
    if (live && browserNote()) parts.push(BROWSER_NOTE);
    if (notice && !lastError) parts.push(notice);
    return { lead, text: parts.filter(Boolean).join(" · "), err: false };
  }
  // ---- The bar's line, the problem, where (Jon's plan 2026-11-08, 1.3 and 1.4) ------------------------
  // Where the sound is made: "on this phone" / "on this computer" / "on this device" (devWord(): a tablet, or
  // unsure), or with Use my PC "on <the PC's name>" (CLOUDVOICE.pcName(): the name PC Relay keeps, "your PC" until
  // it is known). Stopped, the next Play's way (the setting); else the voice in use.
  const pcWanted = () => (state === "stopped" ? !!get("useMyPC") && !!globalThis.CLOUDVOICE : cloudOn());
  const pcName = () => (globalThis.CLOUDVOICE ? CLOUDVOICE.pcName() : "your PC");
  const Cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  function whereNow() {
    if (pcWanted()) { const name = pcName(); return { pc: true, name, words: "on " + name }; }
    const device = devWord();
    return { pc: false, device, name: "this " + device, words: "on this " + device };
  }
  // A problem, for the bar (one short coloured line, "· tap") and the sheet (the reason, and what to do: acts are
  // "tryNow", "useDevice" (the PC off: this device's own voice), "signIn"). An error that stopped the reading; the PC
  // that can't be reached (Play waiting, a dropped connection, the book-open check); the listener that stopped.
  // (The PC keeps its own voice since 2026-11-08, so a voice "the PC can't make" no longer exists: the trap went.)
  function problemNow() {
    const C = globalThis.CLOUDVOICE, notice = noticeNow(), name = pcName();
    if (lastError && notice) {
      if (state === "stopped" && C && C.failed) { const t = `Can't use ${name}`; return { kind: "err", short: t, title: t, text: notice, acts: /nobody is signed in/i.test(notice) ? ["signIn", "useDevice"] : ["useDevice"] }; }   // (Sign in: the account page, when nobody is signed in at this browser; PC Relay 3's accounts, 2026-11-12)
      return { kind: "err", short: notice, title: state === "stopped" ? "The reading stopped" : "Something went wrong", text: notice, acts: [] };
    }
    if (pcWanted() && C && C.retry && C.retry.running && C.retry.why) {
      const r = C.retry, when = r.busy || !r.next ? "Trying again now" : `Trying again in ${Math.max(1, Math.ceil((r.next - Date.now()) / 1000))} s`;
      const keeps = state !== "stopped" && readyNow() > 0.5 ? " The sound already here keeps playing." : "";
      return { kind: "warn", short: `Can't reach ${name}`, title: `Can't reach ${name}`, text: `${Cap(r.why)}. ${when} (try ${r.attempt}).${keeps}`, acts: ["tryNow", "useDevice"] };
    }
    // The PC answered, but its voice is not this person's to use (nobody signed in, or no right to it): said before Play refuses.
    if (state === "stopped" && pcWanted() && C && C.signedOut) return { kind: "warn", short: `Can't use ${name}`, title: `Can't use ${name}`, text: `Its voice is only for people allowed to use it${C.nobody ? ", and nobody is signed in" : ""}.`, acts: C.nobody ? ["signIn", "useDevice"] : ["useDevice"] };
    if (state !== "stopped" && engineLoaded && !recovering && LIS().state.why) return { kind: "warn", short: "Listener stopped", title: "Listener stopped", text: LIS().note(), acts: [] };   // (an earlier reading's failure is not this one's until the voice is in and the listener began)
    return null;
  }
  // The voice's own progress as a percentage ("Loading Cardy 40%", "Downloading model.onnx: 120 MB of 326 MB"), or null.
  function percentOf(s) {
    const t = String(s || ""), p = /(\d{1,3})\s?%/.exec(t);
    if (p) return Math.min(100, Number(p[1]));
    const m = /([\d.]+)\s?MB of ([\d.]+)\s?MB/.exec(t);
    return m && Number(m[2]) > 0 ? Math.min(100, Math.round(Number(m[1]) / Number(m[2]) * 100)) : null;
  }
  // The bar's one line (playbar.js keeps it one line high, a long one ending in "…"): text, kind ("" / "warn" /
  // "err"), suffix (kept whole at the end: " 37%", " · tap").
  function barNow(p) {
    if (p) return { text: p.short, kind: p.kind, suffix: " · tap" };
    const where = whereNow(), notice = noticeNow();
    const word = state === "playing" ? "Playing" : state === "paused" ? "Paused" : "Stopped";
    // Waiting for a voice (its load, a restart; another language's voice when the sound has run out at its piece).
    const w = state !== "stopped" ? waitsFor() : null, dry = live || !STREAM.isOpen || STREAM.ahead() < 0.5;
    if (w && (w.restart || dry) && !(early && !recovering)) {   // (early: stored sound plays meanwhile)
      if (recovering) return { text: "Restarting the voice…", kind: "", suffix: "" };
      // The PC checks its voices' speed (once per new system, or Check again): the reading waits (plan 3.2, E1).
      if (engine && engine.id === "cloud" && engine.checking != null) return { text: `Checking ${where.name}…`, kind: "", suffix: engine.checking ? ` ${engine.checking} s` : "" };
      if (engine && engine.id === "cloud" && engine.waiting) return { text: `Waiting for ${where.name}…`, kind: "", suffix: "" };
      const pct = percentOf(w.E && w.E.status);
      return { text: w.who ? `Getting the voice of ${w.who} ready…` : w.alt ? "Getting the Chinese voice ready…" : "Getting the voice ready…", kind: "", suffix: pct != null ? ` ${pct}%` : "" };
    }
    if (notice) return { text: state === "stopped" || notice.toLowerCase().startsWith(word.toLowerCase()) ? notice : `${word} · ${notice}`, kind: "", suffix: "" };
    return { text: `${word} · ${where.words}`, kind: "", suffix: "" };
  }
  // "3103:5" + chunk 1 of 3 -> { c: "3103", t: "5.2" }; a list of those -> "3103: 5.2 6 3104: 0 +3".
  function label(name, i, n) {
    const s = String(name), at = s.lastIndexOf(":");
    const k = at < 0 ? s : s.slice(at + 1);
    return { c: at < 0 ? "" : s.slice(0, at), t: n > 1 ? `${k}.${i + 1}` : k };
  }
  function group(items, max) {
    const out = [];
    let c = null;
    for (const x of items.slice(0, max)) { if (x.c !== c) { c = x.c; if (c) out.push(c + ":"); } out.push(x.t); }
    if (items.length > max) out.push(`+${items.length - max}`);
    return out.join(" ");
  }
  function work() {
    const mk = [];
    for (const r of making.values()) {
      if (live || !r.m) { mk.push(label(r.name, 0, 1)); continue; }
      for (const i of Array.from(r.jobs.keys()).sort((a, b) => a - b)) mk.push(label(r.name, i, r.m.chunks.length));
    }
    const ck = LIS().jobs().map((j) => label(j.name, j.i, j.chunks));
    return {
      verb: live ? "saying" : "making", making: group(mk, 6), checking: group(ck, 6), counts: { making: mk.length, checking: ck.length },
      ready: state === "stopped" ? readyStopped() : live ? null : readyNow(), idle: state === "stopped",
      speed: state === "stopped" || live || (!engineLoaded && !stats.alt) ? null : speedNow(),
    };
  }
  const statusNow = () => { const p = problemNow(); return { state, loading: state !== "stopped" && !!waitsFor(), live, bar: barNow(p), problem: p, where: whereNow(), line1: line1(), work: work() }; };
  // The full-status window: everything above plus each piece's chunks from the one being read on
  // (waiting / making / made, then to check / checking / checked), the voice's measured speed, the
  // buffer, the last error, the listener and the word lag.
  function pieceRows(max) {
    const at = playhead || head;
    if (!at) return [];
    let ch = at.ch, list = lists.get(ch), k = playhead ? QUEUE.indexOf(list || [], playhead.id) : head.k, idle = 0;
    if (k < 0) k = 0;
    const checks = new Map(LIS().jobs().map((j) => [`${j.id}#${j.i}`, j.busy ? "checking" : "to check"]));
    const rows = [];
    while (list && rows.length < max && idle < 3) {
      if (k >= list.length) { ch++; k = 0; list = lists.get(ch); continue; }
      const p = list[k], m = made.get(p.id), rec = making.get(p.id), res = LIS().results(p.id), chunks = [];
      if (m && !p.pause) {
        m.chunks.forEach((c, i) => {
          const r = res && res.chunks.get(i);
          const chk = r ? (r.res.red ? "checked: issue" : r.res.spelled ? "checked: spelling" : "checked") : checks.get(`${p.id}#${i}`) || (c.checked === false ? "to check" : "");
          chunks.push({ n: i + 1, st: c.dur != null ? "made" : rec && rec.jobs.has(i) ? "making" : "waiting", chk, sec: c.dur != null ? c.dur : null, chars: c.chars });
        });
      }
      rows.push({ name: nameOf(ch, k), title: !!p.title, pause: !!p.pause, reading: !!(playhead && playhead.id === p.id), chars: p.speech.length,
        st: p.pause ? (m ? "pause" : "waiting") : live ? (rec ? "saying" : "waiting") : m && m.complete ? "made" : rec ? "making" : m ? "partly made" : "waiting",
        inStream: m && m.run === STREAM.run ? Math.min(m.appended, m.chunks.length) : 0, chunks });
      idle = m || rec ? 0 : idle + 1;
      k++;
    }
    return rows;
  }
  function detail() {
    const L = LIS().state, x = stats.synthMs ? stats.sound / (stats.synthMs / 1000) : 0;
    return Object.assign(statusNow(), {
      error: lastErr ? { text: lastErr.text, when: clockText(new Date(lastErr.when)) } : null,
      voice: engine ? { short: voiceShort(), loaded: engineLoaded, status: engine.status || "", live, x, now: state === "stopped" || live ? null : speedNow(), window: SPEED_WINDOW_S, chunks: stats.chunks, pieces: stats.pieces, sound: stats.sound, chunkSize, copies: copiesNow(), copiesAsked: copiesAsked(), runsOn: engine.runsOn || "", failures: stats.failures, timeouts: stats.timeouts } : null,
      buffer: { ready: state === "stopped" ? 0 : live ? null : readyNow(), stream: state === "stopped" || live ? null : STREAM.ahead(), store: { pieces: SOUNDSTORE.count, bytes: SOUNDSTORE.bytes, cap: SOUNDSTORE.cap }, mode: STREAM.mode, high: aheadMax(), setting: readAheadSec(), room, stalls: stats.stalls, held: !!held },
      listener: L.on || L.why ? { name: L.name, runOn: L.runOn, loaded: L.loaded, mode: L.mode, why: L.why, stats: L.stats, queue: L.queue + (L.busy ? 1 : 0), shared: LIS().shared, gate: L.gate } : null,
      lag: lastLag,
      activity: state === "stopped" ? "" : activity(),
      pieces: pieceRows(40),
      // Other languages this reading: which voice says each, in plain words ("Chinese: Natural voice, Man 1", the "Now
      // reading" sheet: no family names there, plan 4.4).
      langs: state === "stopped" ? [] : Array.from(routes.values()).filter((r) => !(r.kind === "main" && !r.name)).map((r) => ({ lang: r.lang, kind: r.kind,
        text: `${PIECES.langName(r.lang)}: ${r.kind === "skip" ? "not read" : r.kind === "device" ? `this ${devWord()}'s ${r.name || "own voice"}` : r.kind === "alt" ? zhPlain(r.c) + (r.onPC ? `, on ${pcName()}` : "") : r.kind === "pc" ? `${zhPlain(r.c)}, on ${pcName()}` : r.name || "the reading voice"}${r.kind === "alt" ? (r.alt.ready ? "" : r.alt.failed ? " (could not start)" : " (getting ready…)") : ""}` })),
    });
  }

  // While play() sets up (the voice loading, the stream opening), setup === gen: a Pause then keeps
  // the reading paused once it is set up (P1), a Play goes on, and a tap or a step only records where
  // to start (wanted, P8). The checks after each await ask "stopped meanwhile?" (gen), not "paused?".
  let setup = -1, wanted = null;

  // ---- A chapter picked by hand with the lock on (‹ ›, ← →, the number box + Go, the Index; Jon,
  // 2026-10-23): playing, the reading goes to the start of that chapter (its title piece, else its first
  // paragraph; a heading tap in the Index: that paragraph); paused, the reading moves there and stays
  // paused, so Play starts there; while the voice loads, Play starts there (wanted). Presses within
  // PICK_MS of each other count once: the last one wins. Until it lands, moved() leaves the screen alone.
  const PICK_MS = 350;
  let picked = null, pickTimer = 0;
  function chapterPicked(ch, where) {
    if (state === "stopped" || ch < 0 || ch >= D().count) return;
    const p = picked = { ch, para: where && typeof where.p === "number" ? where.p : -1 };
    clearTimeout(pickTimer);
    pickTimer = setTimeout(async () => {
      if (picked !== p) return;
      if (state === "stopped") { picked = null; return; }
      const why = `chapter picked (${D().label(ch).toLowerCase()}, lock on, ${state})`;
      if (setup === gen) { picked = null; wanted = { ch, para: p.para }; log("playback", `${why} while the voice loads: the reading will start there`); return; }
      try { await loadList(ch); } catch (e) { if (picked === p) picked = null; log("error", "the chapter could not be read", e); return; }
      if (picked !== p) return;                    // a newer press
      picked = null;
      jumpToPara(ch, p.para, why);
    }, PICK_MS);
  }

  function play() {
    if (curtain && curtain.soft && state === "stopped") curtain = null;
    if (state === "playing") return;
    if (state === "paused") { resume(); return; }
    if (!H) return;
    if (shownCh() < 0 || !D().count) { hostCall("say", "No book to read: import one first."); return; }
    if (hooks.hold) { status(hooks.hold); return; }
    if (H.beforePlay && H.beforePlay() === false) return;     // the host first (the reader: the first Play's voice choice)
    const myGen = ++gen;
    setup = myGen; wanted = null;
    return start(myGen).finally(() => { if (setup === myGen) setup = -1; });
  }
  async function start(myGen) {
    fresh();
    gaveUp = null; trouble.clear(); speedLog = []; appendFails = 0; endMsg = ""; cut = null; hiddenPause = false; mediaCh = -1; room = null; lag = null; lastPiecesLog = performance.now();
    setState("playing");
    status(switchNote);                  // line 1 says "Loading voice…" until the voice is in (or "Switching to …" after a change)
    if (switchNote) log("playback", switchNote);
    switchNote = "";
    // Where to start: the host's rule (the reader: back to the chapter where the reading stopped, unless Jon moved by hand
    // since; the kit: the piece asked for).
    const at0 = hostCall("startAt", last) || { ch: shownCh(), para: hostCall("para") || 0 };
    let ch = at0.ch, para = at0.para;
    let voice = null, lazy = false;
    try { pickMain(); } catch (e) { stop(firstLine(e.message), true); return; }
    routes = new Map(); castRoutes.clear(); voiceLv.clear(); levels = []; skipSaid.clear(); dev = null; devCut = null; liveBufs.clear();   // other languages: this reading's routes
    for (const a of alts.values()) a.failed = "";                   // a Chinese voice that could not start is tried again by a new reading
    // Other languages: a model voice of this device that the piece Play starts at does not need (a Chinese book with an
    // English voice chosen) is loaded only when a piece needs it (wakeMain), never for nothing.
    if (!live && (engine.id !== "cloud" || (H.bakedOf && globalThis.BAKED)) && !engineLoaded && !engineReady) {
      try {
        const l0 = await loadList(ch);
        if (gen !== myGen) return;
        const s0 = keepHead(ch, () => QUEUE.start2(l0, para, keepWhole)), p0 = s0.k >= 0 ? l0[s0.k] : null;
        lazy = !!p0 && !p0.pause && routeP(p0).kind !== "main" && (engine.id !== "cloud" || !!routeP(p0).baked);
      } catch (e) { lazy = false; }
      if (gen !== myGen) return;
    }
    if (lazy) log("voice", `${engine.name} is not loaded yet: the reading starts on a piece another voice makes (it loads when a piece needs it)`);
    else { try { voice = loadEngine(); } catch (e) { stop(firstLine(e.message), true); return; } }
    const wantMp3 = () => get("backgroundPlay") && STREAM.supported();
    const mp3 = !live && wantMp3() ? MP3.load().catch((e) => e) : null;
    const voiceFailed = (e) => stop(settingFailed(e) ? firstLine(e.message) : `The voice could not be loaded: ${firstLine(e.message)}`, true);
    // The sound store (2026-11-17): the voice not in yet (the PC to be reached, or out of reach) and the piece Play starts
    // at already made: the reading starts from the store now, and the voice comes in behind it for what is missing.
    early = false;
    if (!live && !engineLoaded && !lazy) {
      try {
        const l0 = await loadList(ch);
        if (gen !== myGen) return;
        const s0 = keepHead(ch, () => QUEUE.start2(l0, para, keepWhole));
        early = s0.k >= 0 && keepWhole(l0[s0.k]);
      } catch (e) { early = false; }
    }
    if (!early && !lazy) {
      try { await voice; }
      catch (e) { if (gen !== myGen) return; voiceFailed(e); return; }
      if (gen !== myGen) return;
      if (!live) chooseChunk();
      LIS().begin();
    }
    if (!live) {
      // Background playback on: the encoder must load, or the reading stops with the reason (no
      // fallbacks, P5): an offline `cannot` says which file; any other failure says how to switch.
      const bad = await (mp3 || (wantMp3() ? MP3.load().catch((e) => e) : null));
      if (gen !== myGen) return;
      if (bad instanceof Error) { stop(bad.cannot ? firstLine(bad.message) : STREAM.noStream(`the MP3 encoder could not be loaded (${firstLine(bad.message)})`), true); return; }
    }
    if (gen !== myGen) return;
    let mode = "speech", list;
    try { if (!live) mode = await STREAM.open(get("backgroundPlay")); list = await loadList(ch); }
    catch (e) { if (gen === myGen) stop(e.noStream ? e.message : `Could not start: ${firstLine(e.message)}`, true); return; }
    if (gen !== myGen) return;
    if (wanted && lists.has(wanted.ch)) { ch = wanted.ch; para = wanted.para; list = lists.get(ch); }   // moved while loading (P8)
    else if (wanted) { try { list = await loadList(wanted.ch); ch = wanted.ch; para = wanted.para; } catch (e) {} if (gen !== myGen) return; }
    const s1 = keepHead(ch, () => QUEUE.start2(list, para, keepWhole)), k = s1.k;   // a joined piece with its sound on hand: not split
    if (k < 0) { stop("Nothing to read in this chapter.", true); return; }
    const part = s1.part, off = part ? partOffset(madeOrStored(list[k]), part) : 0;
    source = timingSource();
    if (!live) STREAM.wantFrames(source !== "off");        // job 3, C1: no frame loop when no word tint can show
    log("timing", `word times: ${source === "off" ? "off (the highlight is off)" : source === "voice" ? (live ? "the voice's word boundaries where it gives them, else estimated" : "from the voice") : source === "listener" ? "from the listener (each chunk's heard words; estimated until a chunk is heard)" : `estimated from the piece length (${engine.name} gives no word times)`}`);
    log("playback", `play: ${D().label(ch).toLowerCase()} from ${list[k].title ? "the title" : "paragraph " + (list[k].parts[off ? part : 0].para + 1)}, ${live ? "the device speaks" : mode === "stream" ? "one stream" : "clips"}, ${engine.name}${lazy ? " (when a piece needs it)" : ""}${live ? "" : `, ${copiesAsked() > 1 ? copiesAsked() + " chunks at a time" : "one chunk at a time"}${copiesNow() < copiesAsked() ? ` (${copiesNow()} running, the others loading)` : ""}`}${early ? " · from the sound already made, while the voice gets ready" : ""}`);
    head = { ch, k };
    playhead = { ch, id: list[k].id, part: off ? part : 0, word: -1 };
    moved(list[k], off ? part : 0);
    startLag(nameOf(ch, k));
    if (off && !live) STREAM.park({ id: list[k].id, off });
    setup = -1;
    if (early && voice) {
      // The voice behind the stored sound: once it is in, the pump makes what is missing; its failure stops as before.
      voice.then(() => { if (gen !== myGen) return; early = false; chooseChunk(); LIS().begin(); log("playback", "the voice is in: the pieces not on hand are made from here"); pump(); feed(); refresh(); },
        (e) => { if (gen !== myGen) return; early = false; voiceFailed(e); });
    }
    if (state === "paused") { if (!live) { pump(); feed(); } return; }   // paused while loading: set up, waiting for ▶ (P1)
    status("");
    if (hiddenHold()) return;
    if (live) { say(); return; }
    if (!curtain && slowStart(list, k)) curtain = { first: null, early: false, soft: true, ready: 0 };
    if (curtain) { pump(); feed(); tellOutlook(); return; }        // (Showtime: raise() starts the sound)
    STREAM.play();
    pump();
    feed();
  }
  let pausedAt = 0;
  function resume() {
    if (state !== "paused") return;
    hiddenPause = false;
    const rest = pausedAt ? (Date.now() - pausedAt) / 1000 : 0; pausedAt = 0;      // after a long break the host may want a few pieces said again: its back(seconds) says how many
    const back = rest > 1 && !live && !curtain && !(devCut && devCut.e) && H && H.back ? Math.max(0, Math.min(20, Math.round(Number(hostCall("back", rest)) || 0))) : 0;
    setState("playing");
    status("");
    if (setup === gen) return;                 // still setting up: play() starts the sound when it is ready (P1)
    if (hiddenHold()) return;
    if (live) {
      if (saying && saying.route && saying.route.kind === "alt") { if (saying.play && actx) { try { actx.resume(); } catch (e) {} } if (saying.wake) saying.wake(); }   // a Chinese piece of our own: on from where it was
      else say();
      return;
    }
    if (curtain) { pump(); feed(); tellOutlook(); return; }
    if (back && playhead && lists.get(playhead.ch)) {
      const l = lists.get(playhead.ch), k0 = QUEUE.indexOf(l, playhead.id); let k = k0, n = back; while (k > 0 && n > 0) { k--; if (!l[k].pause) n--; }
      if (k0 > 0 && k < k0) { jump(playhead.ch, k, `after a break of ${Math.round(rest / 60)} min`, 0); STREAM.play(); pump(); feed(); return; }
    }
    if (devCut && devCut.e) { const c = devCut; sayDevice(c.e, c.back); pump(); feed(); return; }   // the device's piece a pause cut: again from two words before, then the stream
    STREAM.play();
    pump();
    feed();
  }
  // Android, a browser voice, the page hidden (a lock-screen or headset ▶): Chrome would not speak, so
  // the reading stays paused, says why, and goes on when the page is back (P9).
  function hiddenHold() {
    if (!live || !ANDROID || document.visibilityState !== "hidden") return false;
    setState("paused");
    hiddenPause = true;
    status(HIDDEN_NOTE);
    log("playback", "paused: Chrome on Android does not speak for a hidden page; it goes on when the page is back");
    return true;
  }
  function pause() {
    if (state !== "playing") return;
    // Play waiting for the PC (Use my PC, trying again): Pause cancels the waiting, like Stop (Jon, 2026-10-25).
    if (setup === gen && engine && engine.waiting) { log("playback", "pause while waiting for the PC: the waiting is cancelled"); stop(`Stopped waiting for ${pcName()}. Press Play to try again.`); return; }
    setState("paused"); pausedAt = Date.now();
    if (live) hush(true); else { STREAM.pause(); devStop(true); }
  }
  function toggle() { if (state === "playing") pause(); else play(); }
  function summary() {
    const synth = stats.synthMs / 1000, played = Math.round(playedNow() / 1000);
    const time = `played ${Math.floor(played / 60)} min ${played % 60} s`;
    if (live) return `summary: ${stats.pieces} pieces said (${stats.chars} chars in ${synth.toFixed(0)} s) · ${stats.failures} failed (${stats.timeouts} timed out) · ${stats.pumpRestarts} restarts · ${time}`;
    const P = stats.pc, busy = busyMs() / 1000, avg = (v) => (v / Math.max(1, P.n) / 1000).toFixed(1);
    const body = P.n
      ? `${stats.chars} chars → ${stats.sound.toFixed(0)} s of sound arrived from the PC in ${busy.toFixed(1)} s, ${(stats.sound / Math.max(0.001, busy)).toFixed(1)}× real time) · Use my PC: up to ${P.depth} pieces asked at once; per piece on average ${avg(P.total)} s from asking to sound here: ${avg(P.queue)} s in the PC's queue, ${avg(P.gen)} s making (the PC made sound at ${(stats.sound / Math.max(0.001, P.gen / 1000)).toFixed(1)}× real time), ${avg(P.xfer)} s on the way (${Math.round(P.bytes / P.n / 1024)} KB), ${avg(P.net)} s network and the rest`
      : `${stats.chars} chars → ${stats.sound.toFixed(0)} s of sound in ${synth.toFixed(1)} s${synth ? `, ${(stats.sound / synth).toFixed(1)}× real time${copiesNow() > 1 ? " per copy" : ""}` : ""})`;
    return `summary: ${stats.pieces} pieces made${stats.chunks > stats.pieces ? ` in ${stats.chunks} chunks` : ""} (${body} · ${stats.failures} failed (${stats.timeouts} timed out) · ${stats.stalls} times the sound ran out · ${stats.pumpRestarts} pump restarts${stats.holds ? ` · ${stats.holds} holds while scrolling` : ""} · ${time} · frames ${STREAM.frames} (${played ? Math.round(STREAM.frames / (played / 60)) : 0}/min of playing)${engine && typeof engine.memory === "function" && engine.memory() ? " · " + engine.memory() : ""}`;
  }
  function stop(msg, isError, done) {
    clearTimeout(pickTimer); picked = null;
    const wasOn = state !== "stopped";
    if (wasOn && done && !isError && heardP) pstate(heardP, "done", { voice: heardVoice });
    heardP = null; heardVoice = "";
    if (state !== "stopped" && stats.pieces) log("playback", summary());   // summary() counts the playing span still open (playedNow)
    if (state !== "stopped" && stats.chunks >= 3 && stats.chars && engineKey && onCard()) speeds.set(engineKey, measured());   // the next reading on this voice starts with the right chunk size
    if (lag) { const L = lag; lag = null; setTimeout(() => lagLine(L), 600); }
    endHold("the reading stopped");
    LIS().end();
    if (playhead) {
      const list = lists.get(playhead.ch), k = list ? QUEUE.indexOf(list, playhead.id) : -1;
      const para = k >= 0 ? list[k].parts[Math.min(playhead.part, list[k].parts.length - 1)].para : 0;
      last = { ch: playhead.ch, para: Math.max(0, para) };
    }
    gen++;
    for (const rec of making.values()) for (const j of rec.jobs.values()) clearTimeout(j.timer);
    making.clear();
    recovering = null; gaveUp = null;
    const sr = saying;
    saying = null; cut = null; liveEntry = null; hiddenPause = false; mediaCh = -1;
    if (sr && sr.play) sr.play.cancel();          // a Chinese piece of our own playing (live mode)
    if (sr && sr.wake) sr.wake();
    devStop(false);                               // the device saying another language's piece
    if (actx && actx.state === "suspended") { try { actx.resume(); } catch (e) {} }
    liveBufs.clear();
    if (engine) { try { engine.stop(); } catch (e) {} }
    for (const a of alts.values()) if (a.engine && a.engine !== engine) { try { a.engine.stop(); } catch (e) {} }
    STREAM.close();
    head = null; playhead = null;
    nowKey = ""; nowSaid = null; MEDIA.now(null);
    M().speak(null, 0);
    M().word(null, 0, -1);
    setState("stopped");
    if (titleStale) { titleStale = false; reset(); hostCall("rebuild", true); }
    status(msg, isError);                        // line 1 adds the Android browser-voice note itself while it applies
    if (msg) log(isError ? "error" : "playback", msg);
    if (wasOn) hostCall("ended", { finished: !!done && !isError, error: isError ? Object.assign(new Error(msg || "The reading stopped."), { plain: true }) : null, msg: msg || "", restart: restarting });
  }

  // ---- Events from the stream, the reader and the page -------------------------------------------
  function why() {
    const w = [];
    if (recovering) w.push("the voice is being restarted");
    else if (engineReady && !engineLoaded) w.push("the voice is still loading");
    for (const a of alts.values()) if (a.loading) w.push(`${a.engine.name} is still loading${a.engine.status ? ` (${a.engine.status})` : ""}`);
    if (loading.size) w.push("the next chapter is being prepared");
    if (making.size) w.push(`${Array.from(making.values()).map((r) => `${r.name}${progress(r)} is being made${r.route && r.route.kind !== "main" ? ` by ${r.route.name || r.route.kind}` : ""} (${sec(performance.now() - r.t0)} s so far, ${r.piece.speech.length} chars)`).join("; ")}`);
    else if (!recovering && nextJob(true)) { stats.pumpRestarts++; w.push("pieces were waiting with nothing being made: the pump was restarted"); pump(true); }
    else if (!head) w.push("nothing more is queued");
    if (LIS().why()) w.push(LIS().why());
    const n = copiesNow(), speed = cloudOn() ? (busyMs() ? stats.sound / (busyMs() / 1000) : 0) : stats.synthMs ? stats.sound / (stats.synthMs / 1000) * n : 0;   // the copies run side by side: together (Use my PC: the pieces asked at once overlap; their span counts once)
    // The reading uses sound at the Playback speed setting (stream.js; Talking speed is already in the sound made), so "slower" is measured against it (BUGS 56).
    const pace = Math.max(0.25, Math.min(4, Number(get("speed")) || 1));
    if (speed && speed < 1.3 * pace) w.push(`the voice is slower than the reading (${speed.toFixed(1)}× real time${n > 1 ? ` with ${n} copies together` : ""} over ${stats.chunks} chunks${pace !== 1 ? `, played at ${pace}×` : ""})`);
    return w.join("; ") || "no reason found";
  }
  STREAM.on("waiting", () => {
    if (state !== "playing") return;
    if (gaveUp && !(readyNow() > 0.3)) { stop(gaveUp.msg, true); return; }
    const now = performance.now();
    if (now - lastStall < 5000) return;
    lastStall = now;
    stats.stalls++;
    log("playback", `the sound ran out at ${STREAM.time().toFixed(1)} s: ${why()}`);
    sayDry();
  });
  // The lead is used up: said in plain words, with who and why (Jon, 2026-12-22: "Don't hide problems until I know very well about them"). Told to the host once for each such pause.
  function sayDry() {
    const x = outlook(), p = head && lists.get(head.ch) ? lists.get(head.ch)[head.k] : null; if (!x || !p || p.pause) return;
    const r = routeP(p), l = x.lines.find((y) => y.id === p.id && y.state !== "ready") || x.lines.find((y) => y.state !== "ready" && y.state !== "heard"), lane = laneOf(r), later = H && H.later ? Number(hostCall("later", p)) || 0 : 0, E = r.kind === "alt" ? r.alt.engine : engine, info = globalThis.CLOUDVOICE && CLOUDVOICE.info && CLOUDVOICE.info.chosen;
    const who = p.who ? (H && H.nameOf ? hostCall("nameOf", p.who) : "") || r.name || p.who : "The narrator", needs = Math.max(1, Math.round(l ? l.done_in : x.wait_s)), per = lane && globalThis.OUTLOOK ? OUTLOOK.guess(lane, 1) : 0, runOn = r.over ? r.over.runOn : E && E.id === "cloud" ? info && info.runOn : E && E.pc ? "cpu" : (engineOpts && engineOpts.runOn) || "cpu";
    const limit = later > 0.5 ? "director" : E && E.waiting ? "connection" : /^pc /.test(lane) ? (runOn === "cpu" ? "processor" : "graphics card") : "this device", w = Math.round(per * 10) / 10;
    const text = limit === "director" ? `Paused: the AI has not read this far yet, about ${needs} s more.` : limit === "connection" ? `Paused: ${pcName()} cannot be reached; it goes on by itself.` : `Paused: ${who} needs ${needs} s more. ${w ? `This voice takes ${w} s of work for each second of sound, on ${limit === "this device" ? `this ${devWord()}` : `the PC's ${limit}`}.` : ""}`.trim();
    log("playback", text); status(text); if (H && H.paused) hostCall("paused", { who, needs_s: needs, work_per_s: w, limit, text, piece: p.id });
  }
  STREAM.on("dropped", (e) => { const m = made.get(e.id); if (m && m.url && m.url === e.url && !making.has(e.id)) letGo(e.id, m); });
  STREAM.on("ended", () => { if (state !== "stopped") stop(endMsg || (D().count > 1 ? "The end." : ""), false, true); });
  // The <audio> element failed (bad sound data, a dead clip address): it will not play on by itself,
  // so the reading stops with the reason instead of showing "Playing" over silence (P2).
  const MEDIA_ERR = { 1: "the sound was aborted", 2: "a network error", 3: "the browser could not decode the sound", 4: "the browser could not open the sound" };
  STREAM.on("error", (e) => {
    if (state === "stopped") return;
    const why = e ? `${MEDIA_ERR[e.code] || "an error"} (code ${e.code}${e.message ? ": " + firstLine(e.message) : ""})` : "the audio element reported an error";
    stop(`The sound could not be played: ${why}. The reading has stopped; press Play to try again.`, true);
  });
  STREAM.on("blocked", () => { if (state === "playing") { setState("paused"); status("Tap ▶ to continue: the browser plays no sound before a tap."); } });
  STREAM.on("outside", (what) => {
    if (what === "pause" && state === "playing") {
      if (globalThis.KEEPALIVE && KEEPALIVE.outside) KEEPALIVE.outside("the reading was paused from outside the page (a call or another app)");      // BUG-20: no tone taking the sound back
      setState("paused"); log("playback", "the sound was paused from outside the page");
    }
    else if (what === "play" && state === "paused") { setState("playing"); log("playback", "the sound was started from outside the page"); pump(); feed(); }
  });
  const madeState = (id) => { const m = made.get(id); return m && m.done ? { flags: flagsOf(m), spans: m.spans } : soundKey && SOUNDSTORE.hasId(soundKey, D().id, id) ? { flags: [true], spans: null } : null; };
  // The Settings window saved these settings (names): the voice or the text rules change what the
  // pieces are and sound like, so a reading in progress stops (saying so) and everything made goes;
  // the word timing source and the sound settings change in place; Background playback takes effect
  // at the next Play (the stream is opened then), said on the status line while reading.
  // The voice: this device's own (DEVICE_VOICE) or the PC's own (PC_VOICE, while the PC makes it: Jon's plan 2026-11-08,
  // 3.3), so a change to the one not in use changes nothing now; Pace and the switch itself always count.
  const DEVICE_VOICE = ["voice", "runOn", "precision", "steps"], PC_VOICE = ["pcVoice", "pcChip", "pcSteps"];
  const VOICE_KEYS = DEVICE_VOICE.concat(PC_VOICE, ["pace", "useMyPC"]);
  const TEXT_KEYS = ["joinShort", "skipWatermarks", "watermarkRules", "spelling", "capsAsWords", "numbersToWords"];
  const LISTEN_KEYS = ["listenerOn", "listener", "listenMode", "reroll"];
  let switchNote = "";                       // said while the reading starts again with new settings
  let restarting = false;                    // the stop of such a restart (the host's ended() hears restart: true)
  function settingsChanged(names) {
    const has = (keys) => keys.some((k) => names.includes(k));
    const voiceChanged = has(["pace", "useMyPC"]) || has(get("useMyPC") ? PC_VOICE : DEVICE_VOICE), textChanged = has(TEXT_KEYS), listenChanged = has(LISTEN_KEYS);
    const langChanged = names.includes("langVoice") || names.includes("cast") || names.includes("acting") || names.includes("pauses");    // Other languages (2026-12-20): a voice for a language changed; a character's voice, how much acting, the pauses (the store keeps each piece under its own voice: only what changed is made again)
    if (listenChanged) {
      if (state !== "stopped" && !voiceChanged && !textChanged && !langChanged) stop("Stopped: the listener settings changed. Press Play to continue with the new settings.");
      LIS().settingsChanged();
    }
    if (langChanged || voiceChanged) {
      routes = new Map(); castRoutes.clear();
      // This device's Chinese voice the new choice does not use gives its workers back (a phone's memory); the one it uses
      // loads its new voice at its next piece.
      const want = zhHere(langChoice("zh"));
      for (const [id, a] of Array.from(alts)) {
        if ((want && want.id === id) || (a.cast && !voiceChanged)) continue;
        if (a.engine && a.engine.pool && typeof a.engine.pool.close === "function") { try { a.engine.pool.close(); a.engine.pool = null; } catch (e) {} log("voice", `${a.engine.name} unloaded: Other languages no longer use it`); }
        alts.delete(id);
      }
    }
    if (voiceChanged || textChanged || langChanged) {
      // While reading (Jon, 2026-11-15: "it just kept using the old voice"): the reading goes on at once with the new
      // settings from the paragraph being heard; everything made the old way goes (the PC's queue is cancelled by the
      // engine's stop). Paused: stopped, its place kept for Play.
      const what = voiceChanged && textChanged ? "voice and text" : voiceChanged || langChanged ? "voice" : "text", wasPlaying = state === "playing";
      if (state !== "stopped") { restarting = wasPlaying; try { stop(wasPlaying ? "" : `Stopped: the ${what} settings changed. Press Play to continue with the new settings.`); } finally { restarting = false; } }
      else if (lastError) status("");                        // an error about the old settings does not outlive them (2026-10-26)
      reset();
      hostCall("rebuild", !!textChanged);
      if (voiceChanged) { if (engine) { try { engine.stop(); } catch (e) {} } engineReady = null; engineLoaded = false; engineKey = ""; }
      if (wasPlaying) {
        const label = hostCall("voiceLabel") || "the new voice";
        switchNote = voiceChanged ? `Switching to ${label}…` : names.includes("cast") ? "Going on with the character's new voice…" : langChanged && !textChanged ? "Going on with the new voice for other languages…" : "Going on with the new text settings…";
        log("playback", `the ${what} settings changed while reading: going on with them at once${last ? ` from ${D().label(last.ch).toLowerCase()}, paragraph ${last.para + 1}` : ""}`);
        play();
      }
    }
    if (names.includes("wordHighlight") && state !== "stopped") {
      source = timingSource();
      if (playhead) playhead.word = -1;
      M().word(null, 0, -1);
      if (!live) STREAM.wantFrames(source !== "off");      // job 3, C1
      log("timing", `word times now ${source === "off" ? "off" : source === "voice" ? "from the voice" : source === "listener" ? "from the listener" : "estimated"} (changed in Settings)`);
    }
    // Read the chapter title first is a light setting (job 1): saved and used at once. Stopped, the
    // pieces are cut again now; while reading nothing stops: chapters not prepared yet follow it, and
    // the ones already prepared are cut again at the Stop.
    if (names.includes("readTitle") && !voiceChanged && !textChanged) {
      if (state === "stopped") { reset(); hostCall("rebuild", true); }
      else { titleStale = true; status(`Read the chapter title first: ${get("readTitle") ? "on" : "off"} from the next chapter not prepared yet (the rest from the next Play).`); }
    }
    if (names.includes("backgroundPlay") && state !== "stopped") status(`Background playback ${get("backgroundPlay") ? "on" : "off"} from the next Play.`);
    // Read ahead is used at once: more is asked for now when it went up; when it went down nothing more is made
    // until the reading has played down to it (the sound already made stays).
    if ((names.includes("readAhead") || names.includes("readAheadUnit")) && state !== "stopped") { log("playback", `read ahead now ${aheadText()}${room ? ` (held at ${durText(room.ahead)} this reading: no room for more)` : ""}`); pump(); feed(); refresh(); }
  }
  // Chrome on Android does not speak for a hidden page (the screen off, another app in front): the
  // reading pauses, says why, and goes on by itself when the page is back.
  const HIDDEN_NOTE = "Paused: Chrome stops the device's voice while the screen is off or another app is in front. It goes on when you come back.";
  function onVisibility() {
    if (!live || !ANDROID) return;
    if (document.visibilityState === "hidden" && state === "playing") {
      pause();
      hiddenPause = true;
      status(HIDDEN_NOTE);
      log("playback", "paused: Chrome on Android does not speak for a hidden page");
    } else if (document.visibilityState === "visible" && hiddenPause && state === "paused") {
      log("playback", "the page is back: the device's voice goes on from near where it was cut");
      resume();
    }
  }

  // The tick: the pump (chunks become wanted as the sound plays down under the read-ahead), the feed,
  // the pump watchdog (fires only when the pump itself left chunks waiting; for a voice that speaks
  // for itself, when nothing has been said for two seconds with a piece waiting), the status line.
  const pw = { since: 0, lastFire: -1e9 };
  function pumpWatchdog() {
    const now = performance.now();
    if (live) {
      if (state !== "playing" || saying || !head || !engineUp() || loading.size) { pw.since = 0; return; }
      if (!pw.since) { pw.since = now; return; }
      if (now - pw.since < 2000 || now - pw.lastFire < 5000) return;
      pw.lastFire = now;
      stats.pumpRestarts++;
      log("error", `the reading had stalled: piece ${nameOf(head.ch, head.k)} waiting, nothing being said for ${((now - pw.since) / 1000).toFixed(0)} s; restarted it`);
      pw.since = 0;
      say();
      return;
    }
    if (recovering || jobsInFlight() > 0 || held || gaveUp) { pw.since = 0; return; }   // a hold while scrolling is not a stall (a voice not up yet: nextJob has nothing for it)
    if (!nextJob(true)) { pw.since = 0; return; }
    if (!pw.since) { pw.since = now; return; }              // seen once: the normal path gets a second
    if (now - pw.lastFire < 5000) return;
    pw.lastFire = now;
    stats.pumpRestarts++;
    const x = nextToMake();
    log("error", `the generation pump had stalled: piece ${x ? nameOf(x.ch, x.k) : Array.from(making.values()).map((r) => r.name).join(", ")} waiting, the voice free, nothing being made for ${((now - pw.since) / 1000).toFixed(0)} s; restarted it`);
    pw.since = 0;
    pump(true);
  }
  function tick1() {
    if (state === "stopped") return;
    if (gaveUp && state === "playing" && !live && STREAM.ahead() < 0.3 && !(readyNow() > 0.3)) { stop(gaveUp.msg, true); return; }
    if (head && !feeding && STREAM.ahead() < aheadMax()) feed();
    pump();
    try { pumpWatchdog(); } catch (e) { log("error", "the pump watchdog failed", e); }
    if (curtain || (H && H.outlook)) tellOutlook();
    hostCall("tick");                                // (the reader draws its bar only while the page shows: job 3, C3)
  }
  // The estimate between word boundaries, or without them (a plain timer: it runs with the page hidden).
  function tick250() {
    if (state !== "playing") return;
    if (dev && dev.W.position) { const p = dev.W.position(); if (p) follow(dev.entry, p.chars); return; }   // the device saying another language's piece (synth mode)
    if (!live || !saying || !liveEntry || saying.piece.pause) return;
    if (saying.play) { if (actx) follow(liveEntry, Math.max(0, actx.currentTime - saying.play.start)); return; }   // a Chinese piece of our own: its sound's clock
    if (saying.route && saying.route.kind !== "main") return;
    if (!engine.position) return;
    const p = engine.position();
    if (p) follow(liveEntry, p.chars);
  }
  // The page's listeners and the two ticks: started by use(), never at page load.
  let armed = false;
  function armPage() {
    if (armed) return;
    armed = true;
    for (const t of ["wheel", "scroll", "touchstart", "touchmove", "touchend", "touchcancel", "pointerdown", "pointermove", "pointerup", "pointercancel", "keydown"]) {
      window.addEventListener(t, onInput, { capture: true, passive: true });
    }
    document.addEventListener("visibilitychange", onVisibility);
    setInterval(tick1, 1000);
    setInterval(tick250, 250);   // the estimate between word boundaries, or without them (a plain timer: it runs with the page hidden)
    if (globalThis.KEEPALIVE && KEEPALIVE.arm) KEEPALIVE.arm();
    if (globalThis.MEDIA && MEDIA.arm) MEDIA.arm();
  }
  // One program reads at a time on a device (2026-12-22): a reading that starts tells the site's other pages, and one that plays there pauses.
  const ME = Math.random().toString(36).slice(2), NAMES = { "vk-home-link": "Home Link", "vk-text-editor": "The Text editor", br1: "The Book reader" };
  let air = null;
  function onAir() {
    if (air || typeof BroadcastChannel === "undefined") return;
    try {
      air = new BroadcastChannel("vk-reading");
      air.onmessage = (e) => { const d = e.data || {}; if (d.t !== "plays" || d.me === ME || state !== "playing") return; log("playback", `paused: ${d.app} reads aloud now`); pause(); status(`Paused: ${NAMES[d.app] || "Another page"} reads aloud now. Press ▶ to go on here.`); };
    } catch (e) { air = null; }
  }
  // The host: set once by an app (the reader at load; the kit at its first Play). Another host stops a reading first.
  function use(host) {
    if (H === host) return api;
    if (H && state !== "stopped") stop();
    H = host;
    armPage();
    hostCall("update", state);
    return api;
  }
  // Another document (the kit: each text read; the reader: another book): what was prepared for the old one goes (made
  // sound stays: its pieces' ids carry their text).
  function renew() {
    if (state !== "stopped") stop();
    lists.clear(); loading.clear();
    last = null; head = null; playhead = null;
  }

  const api = globalThis.VKPLAY = {
    use, renew, reset, get, madeState, routeFor, mainGender,
    // The voice's workers go (the kit: after 10 minutes without a reading, a phone's memory): loaded again at the next Play.
    unload(why) {
      if (state !== "stopped") return false;
      const gone = [engine].concat(Array.from(alts.values()).map((a) => a.engine)).filter((E, i, all) => E && all.indexOf(E) === i && E.pool && typeof E.pool.close === "function");
      for (const E of gone) { try { E.pool.close(); E.pool = null; } catch (e) {} log("voice", `${E.name} unloaded: ${why || "not needed now"}`); }
      engineReady = null; engineLoaded = false; engineKey = ""; alts.clear();
      return gone.length > 0;
    },
    // What the reading waits for now: { name, status, alt, restart } (the voice loading, the Chinese voice's first download) or null.
    get waitingFor() { const w = state === "stopped" ? null : waitsFor(); return w ? { name: w.E ? w.E.name : "", status: (w.E && w.E.status) || "", alt: !!w.alt, who: w.who || "", restart: !!w.restart } : null; },
    get notice() { return noticeNow(); },            // a short notice for the status line (15 s at most while playing), or ""
    get host() { return H; }, get doc() { return D(); }, get listener() { return (H && H.listener) || null; }, get appKey() { return appKey(); },
    shown: () => shownCh(), label: (ch) => D().label(ch),
    clearLast() { last = null; },                    // the reader: Jon moved by hand while stopped (Play starts where he is)
    get settingUp() { return setup === gen && state !== "stopped"; },
    get heard() { return heardPiece(); },            // the piece being heard (or about to be), or null
    play, pause, resume, toggle, stop, step, jumpToPara, show, chapterPicked, hooks, stats, activity, settingsChanged,
    status: statusNow, detail,
    say: (text) => status(text, false),            // a notice on line 1 (the play bar's own buttons, cloudtab.js): kept until the state changes
    // engines/cloud.js: a chunk's place on the PC changed (queued / generating / sending): its marks are drawn again.
    cloudMark(partId) {
      const pid = String(partId).replace(/#\d+$/, "");
      const r = making.get(pid);
      const m = (r && r.m) || made.get(pid);
      if (m && m.chunks) M().made(m.piece, flagsOf(m), m.spans);
    },
    rebuild: () => { stop(); reset(); SOUNDSTORE.clear(); },
    // The tests: a chapter's sound as if never made (its made records and its sound store records go).
    unmake(ch) { const l = lists.get(ch); if (!l) return 0; let n = 0; for (const p of l) { SOUNDSTORE.forget(soundKey, D().id, p.id); const m = made.get(p.id); if (m && !making.has(p.id)) { letGo(p.id, m); n++; } } return n; },           // everything made goes (the tests; Settings goes through settingsChanged)
    // The voice's workers were used by someone else (the full benchmark): load it afresh at the next Play.
    forget: () => { if (state !== "stopped") stop(); reset(); SOUNDSTORE.clear(); engineReady = null; engineLoaded = false; engineKey = ""; },
    get chunkSize() { return chunkSize; },
    get state() { return state; },
    get playhead() { return playhead; },
    get head() { return head; },
    get last() { return last; },
    get engine() { return engine; },
    get live() { return live; },
    get source() { return live ? liveSrc() : source; },
    get cut() { return cut; },
    pieces: (ch) => lists.get(ch) || null,
    isMade: (id) => { const m = made.get(id); return !!(m && m.complete); },
    get soundKey() { return soundKey; },
    get early() { return early; },
    ready: () => readyNow(),                         // seconds ready from the playhead: the stream and the stored pieces after it
    made: (id) => made.get(id) || null,            // the chunk record (the tests look at it)
    get making() { return Array.from(making.keys()); },
    get jobs() { return jobsInFlight(); },
    // Other languages (2026-12-20): the route of a language this reading ({ kind: main / pc / alt / device / skip, ... }),
    // every route in use, the choice for a language as the settings give it, the device saying a piece now.
    routeOf: (lang) => routeFor(lang || null),
    routeOfPiece: (p) => { const r = routeP(p); return { kind: r.kind, voice: r.cast || "", name: r.name || "", over: r.over || null, gone: !!r.gone, act: actOf(p) }; },
    get routes() { return Array.from(routes.values()).map((r) => ({ lang: r.lang, kind: r.kind, name: r.name || "", why: r.why || "", own: !!r.own })); },
    langChoice,
    get deviceSaying() { return dev ? dev.piece.id : ""; },
    get readAhead() { return aheadMax(); },         // seconds made ahead at most now: the setting, or less when the browser had no room (room)
    get room() { return room; },                    // { ahead, why, at }: the browser refused more sound this reading; null
    get held() { return !!held; },                  // the next chunk waiting while the page is scrolled (E3)
    get sentence() { return nowSaid; },             // what the notification title shows (E6)
    // When may it start, will it run dry (outlook.js): outlook({ later, upto }) now; the host's outlook(x) hears of every change. curtain(true) before Play: the sound waits
    // until nothing can run dry any more (Showtime); curtain(false): start now.
    hold(on) { on = !!on; if (on === onHold) return onHold; onHold = on; log("pieces", on ? "no new sound is asked for now (held by the page)" : "sound is asked for again"); if (!on && state !== "stopped") { pump(true); feed(); } tellOutlook(); return onHold; }, get onHold() { return onHold; },
    outlook, curtain(on) { if (on) { curtain = { first: null, early: false }; return true; } if (curtain) { curtain.early = true; raise("started by hand"); } return false; },
    get curtainDown() { return !!curtain && !curtain.soft; }, recast,
  };
})();

/* ==== src/player.js ==== */
// player.js: the kit's player, VoiceKit.create(...).player (VOICE-SYSTEM.md). Since 2026-12-21 it is the host of the player
// core for a text: the core (play/player.js, VKPLAY) is the Book reader's player, moved into the kit, so every app reads the
// way the reader does (read ahead counted in seconds, made steadily; one <audio> MediaSource stream that keeps playing with
// the screen off on Android; the keep-alive tone, the lock-screen controls and the wake lock; recovery and watchdogs; the
// sound already made kept and never made twice; word timing). The API is the kit's as before:
//
//   const p = kit.player;
//   p.play({ text, markdown?, label? }, { from?: character, demo?: true })   -> Promise<{ finished, error? }>
//   p.play({ text, pieces, voiceOf, nameOf, narrator, curtain, later, outlook, ... })   ready-made pieces, some said by other people (story.js makes them; their places count in text); p.update(pieces):
//                                               other marks or voices while it reads; p.wait({ label, stop }) -> { say, done, fail }: something is prepared first (state loading, Stop calls stop)
//   p.pause()  p.resume()  p.toggle()  p.stop()  p.skip(+1 | -1)  p.setSpeed(1.25)   p.state: idle | loading | playing | paused
//   p.on("state", (state, why) => ...)          the state changed (why at the end: finished | stopped | error)
//   p.on("pieces", (pieces) => ...)             the text was cut: [{ i, from, to, text, speech, words, lang }]
//   p.on("piece", (i, piece) => ...)            the piece now being read (i = -1 when the reading ended): highlight it
//   p.on("word", (i, w, range) => ...)          the word being heard (w: its number in the piece; range: { from, to } in the
//                                               text); only while the setting wordHighlight is on (w = -1: none)
//   p.on("piecestate", (i, state, info) => ...) making sound | sound ready | playing | done | failed | skipped, with timing
//   p.on("status", (text) => ...)               one line for the person: "Downloading ...", "Reading 3 of 12", the failure
//   p.on("end", ({ finished, error }) => ...)   p.on("error", (e) => ...)   p.on("speed", (x) => ...)
//
// Speed is the playback speed (at once, the pitch kept; the browser's own voice takes it from its next piece); the voice's
// own speed is the setting "pace". Nothing happens before play(): no engine, model, connection, element or timer.
(function () {
  const DEFAULT_VOICE = { kokoro: "af_heart", piper: "en_US-amy-medium", supertonic: "M3", webspeech: "", pocket: "pocket:alba" };
  // A voice of Home Link's made on the PC (Pocket TTS: its built-in voices and Jon's own, engines/pocket.js), chosen in the
  // list of the PC's voices: "pocket:alba", "clip:up:<file>".
  const POCKET_ID = /^(pocket|clip):/;
  const APP_NAMES = { "home-link": "Home Link", "text-editor": "Text editor" };   // the lock screen's third line
  const IDLE_UNLOAD_MS = 10 * 60 * 1000;     // a model voice's workers go after this long without a reading (a phone's memory)
  const HOW_TO_ADD = "To add one: on Windows, Settings → Time & language → Speech → Add voices; on Android, Settings → Text-to-speech → the engine's settings → Install voice data.";
  const PHONE = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  // The text's short name (FNV-1a and the length): a piece's id carries it, so the same text read again finds its sound.
  const hashOf = (t) => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36) + "." + t.length; };
  // The kit's setting names -> the core's (the Book reader's) for settingsChanged.
  const CORE_NAMES = { where: ["useMyPC"], engine: ["voice"], voice: ["voice"], runOn: ["runOn"], pcVoice: ["pcVoice"], pcChip: ["pcChip"], pace: ["pace"], langVoice: ["langVoice"],
    wordHighlight: ["wordHighlight"], readAhead: ["readAhead"], readAheadUnit: ["readAheadUnit"], background: ["backgroundPlay"] };

  function create(kit) {
    const ev = VKCORE.Emitter();
    const settings = kit.settings;
    const player = { on: ev.on };
    let waiting = null, run = null, list = [], kitState = "idle", lastStatus = "", idleTimer = 0, gpu = null, pollTimer = 0;

    const P = () => globalThis.VKPLAY;
    const mine = () => !!P() && P().host === host;
    const setState = (s, why) => { if (kitState === s) return; kitState = s; ev.emit("state", s, why); };
    const say = (t) => { t = String(t || ""); if (t === lastStatus) return; lastStatus = t; if (run) run.status = t; ev.emit("status", t); };
    // (a piece that is in the stream already may have had another number before the list changed)
    const num = (p) => { if (!p || !run || !run.src.pieces) return p; const i = list.findIndex((x) => x.id === p.id); return i < 0 || i === p.i ? p : Object.assign({}, p, { i }); };
    const kitPiece = (p) => (p ? { i: p.i, from: p.from, to: p.to, text: p.text, speech: p.speech, words: p.words, lang: p.lang || null } : null);

    // ---- The settings the core asks for, by the reader's names --------------------------------------------------------
    // A story's narrator is a voice of its own (made on the PC), whatever the reading voice is.
    const told = { get: (k) => { const n = run && run.src.narrator; return n && k === "where" ? "pc" : n && k === "pcVoice" ? n : n && k === "pcChip" ? "" : settings.get(k); } };
    function value(k) {
      const s = told;
      switch (k) {
        case "speed": return Number(s.get("speed")) || 1;
        case "volume": { const v = Number(s.get("volume")); return Number.isFinite(v) ? v : 1; }
        case "pace": return Number(s.get("pace")) || 1;
        case "readAhead": return Number(s.get("readAhead")) > 0 ? Number(s.get("readAhead")) : 300;
        case "readAheadUnit": return s.get("readAheadUnit") || "s";
        // Background playback (one MP3 stream): automatic in the kit, where the browser can (an iPhone cannot: one clip per piece).
        case "backgroundPlay": return s.get("background") !== false && !!globalThis.STREAM && STREAM.supported();
        case "keepAlive": return s.get("keepAlive") !== false;
        case "keepAliveIdle": return false;
        case "screenAwake": return s.get("screenAwake") !== false;
        case "holdOnScroll": return false;
        case "wordHighlight": return !!s.get("wordHighlight");
        case "continueChapters": return true;
        case "langVoice": return s.get("langVoice") || {};
        case "pauses": { const v = Number(s.get("pauses")); return v >= 0 && Number.isFinite(v) ? v : 1; }
        case "useMyPC": return s.get("where") === "pc";
        case "voice": return s.get("where") === "pc" ? "cloud:pc" : `${s.get("engine") || "webspeech"}:${s.get("voice") || ""}`;
        case "pcVoice": return s.get("pcVoice") || null;
        case "pcChip": return s.get("pcChip") || null;
        default: return undefined;
      }
    }
    // The reading voice as the settings name it (Natural and Experimental on the graphics card when it has one).
    function pick() {
      let s = settings.all(), shape = null; if (run && run.src.narrator) s = Object.assign({}, s, { where: "pc", pcVoice: run.src.narrator, pcChip: "" });
      const mine = s.where === "pc" ? s.pcVoice : `${s.engine}:${s.voice}`;
      if (/^mine:/.test(mine || "")) {                     // a voice of the Voice Manager: which voice it is made from, and how it is changed
        const r = globalThis.VOICES && VOICES.resolve(mine);
        if (!r) throw Object.assign(new Error("This voice is not known on this device yet: open the list of voices once, with the PC on."), { cannot: true });
        shape = r.shape; const b = ENGINE.parse(r.voice);
        s = Object.assign({}, s, s.where === "pc" || b.engine === "pocket" || b.engine === "clip" ? { where: "pc", pcVoice: r.voice } : { engine: b.engine, voice: b.voice });
      }
      const got = pickOf(s); if (shape) got.shape = shape; return got;
    }
    function pickOf(s) {
      if (s.where === "pc" && POCKET_ID.test(s.pcVoice || "") && ENGINE.get("pocket")) {
        const E = ENGINE.get("pocket");
        if (kit.relay && E.setRelay) E.setRelay(kit.relay);
        return { engine: E, voice: s.pcVoice, opts: { voice: s.pcVoice, pace: value("pace") } };
      }
      if (s.where === "pc") {
        const E = ENGINE.get("cloud");
        if (!E) throw Object.assign(new Error("Jon's desktop's voice is not in this build."), { cannot: true });
        if (kit.relay) CLOUDVOICE.setRelay(kit.relay);
        return { engine: E, voice: "pc", opts: { voice: "pc", pcVoice: s.pcVoice || null, pcChip: s.pcChip || null, pace: value("pace") } };
      }
      const E = ENGINE.get(s.engine);
      if (!E) throw Object.assign(new Error(`The voice "${s.engine}" is not in this build. Choose another in Settings.`), { cannot: true });
      const voice = s.voice || DEFAULT_VOICE[E.id] || "";
      const opts = { voice, pace: value("pace") };
      if (E.id === "kokoro" || E.id === "supertonic") {
        opts.runOn = s.runOn === "cpu" || s.runOn === "gpu" ? s.runOn : gpu && gpu.ok ? "gpu" : "cpu";
        opts.precision = opts.runOn === "gpu" ? "fp32" : "q8";
      } else if (E.id === "piper") opts.runOn = "cpu";
      return { engine: E, voice, opts };
    }

    // ---- The host -----------------------------------------------------------------------------------------------------
    const host = {
      appKey: "vk-" + kit.app,
      get relay() { return kit.relay; },
      device: PHONE ? "phone" : "computer",
      get: value,
      pick,
      get doc() { return run ? run.doc : null; },
      shown: () => 0,
      para: () => (run ? (run.cur >= 0 ? run.cur : run.start) : 0),
      setPara(p) { if (run && P().state !== "stopped") P().jumpToPara(0, Math.max(0, Math.min(list.length - 1, p)), "skip"); },
      startAt(last) { return { ch: 0, para: last && last.ch === 0 && run && run.restarted ? last.para : run ? run.start : 0 }; },
      spot() {},
      follow(ch, piece) { heard(piece); },
      showStopped() {},
      edge(d) { if (d > 0 && P().state !== "stopped") P().stop(); },   // ⏭ on the last piece ends the reading
      say: (t) => { if (run) say(t); },                   // (a lock-screen ▶ after the reading ended: nothing to say)
      marks: {
        made() {}, unmade() {}, refresh() {},
        speak(piece) { if (!piece) return; heard(piece); },
        word(piece, part, w) {
          if (!run) return; piece = num(piece);
          if (!piece || w < 0) { if (run.wordKey) { run.wordKey = ""; ev.emit("word", run.cur, -1, null); } return; }
          if (!value("wordHighlight")) return;
          const x = piece.parts && piece.parts[part];
          const ws = x ? VKWORDS.wordsOf(x.text || "") : [], it = w >= 0 ? ws[w] : null;
          const key = `${piece.i}:${w}`;
          if (run.wordKey === key) return;
          run.wordKey = key;
          ev.emit("word", piece.i, it ? w : -1, it ? { from: x.from + it.from, to: x.from + it.to } : null);
        },
      },
      pieceState(piece, st, info) {
        if (!run || piece.i == null) return; piece = num(piece);
        const p = run.info[piece.i] || (run.info[piece.i] = { state: "", t: {} });
        p.state = st;
        p.t[st] = performance.now();
        if (st === "playing") run.sounding = true;
        ev.emit("piecestate", piece.i, st, Object.assign({ piece: kitPiece(piece), t0: run.t0 }, p, info || {}));
      },
      update() { sync(); },
      refresh() { sync(); },
      tick() { sync(); },
      ended(r) { if (r.restart) { if (run) run.restarted = true; return; } end(r); },
      rebuild() {},
      voiceLabel() { try { const p = pick(); return p.engine.id === "cloud" ? `the voice on ${CLOUDVOICE.pcName()}` : ENGINE.voiceLabel ? ENGINE.voiceLabel(`${p.engine.id}:${p.voice}`) : p.engine.name; } catch (e) { return ""; } },
      beforePlay() { return true; },
    };

    // The piece being read: its "piece" event (once per change).
    function heard(piece) {
      piece = num(piece);
      if (!run || piece.i == null || run.cur === piece.i) return;
      run.cur = piece.i;
      ev.emit("piece", piece.i, kitPiece(piece));
      sync();
    }
    // The kit's state and status line from the core's.
    function sync() {
      if (!run || !mine()) return;
      const X = P(), s = X.state;
      if (s === "stopped") { if (!run.restarted) return; setState("loading"); return; }   // (a restart for new settings: on in a moment)
      if (s === "playing") run.restarted = false;
      const w = X.waitingFor;
      const waits = !run.sounding && !!(X.engine && X.engine.waiting);      // (the PC is away: nothing is heard yet)
      setState(s === "paused" ? "paused" : X.curtainDown || X.settingUp || waits || (w && !run.sounding) ? "loading" : "playing");
      let text;
      const st = X.status();
      if (st.problem && st.problem.kind) text = st.problem.text || st.problem.short;
      else if (s === "paused") text = "Paused";
      else if (X.notice) text = X.notice;
      else if (w) text = w.restart ? "Restarting the voice…" : w.status ? (w.who ? `The voice of ${w.who} · ${w.status}` : w.alt ? `The Chinese voice · ${w.status}` : w.status) : w.who ? `Starting the voice of ${w.who}…` : w.alt ? "Starting the Chinese voice…" : "Starting the voice…";
      else if (X.curtainDown) { const l = X.outlook(); text = l && l.wait_s > 0 ? `Getting ready: it starts in about ${Math.ceil(l.wait_s)} s` : "Getting ready…"; }
      else if (X.settingUp) text = "Starting…";
      else if (waits) text = X.engine.status || "Waiting for the PC…";
      else if (!run.sounding) text = "Making the first sound…";
      else text = `Reading ${run.cur + 1} of ${list.length}`;
      say(text);
      // A voice loading (a download): its own status line is followed closely.
      if ((w || waits) && !pollTimer) pollTimer = setInterval(() => { if (!run || !(P().waitingFor || (P().engine && P().engine.waiting))) { clearInterval(pollTimer); pollTimer = 0; } sync(); }, 300);
    }
    // The end of a reading: finished, stopped, or failed.
    function end(r) {
      const R = run;
      if (!R) return;
      run = null; for (const k of HOOKS) host[k] = undefined;
      clearInterval(pollTimer); pollTimer = 0;
      if (R.wordKey) ev.emit("word", -1, -1, null);
      ev.emit("piece", -1, null);
      const result = r.finished ? { finished: true } : r.error ? { finished: false, error: r.error } : { finished: false };
      if (r.error) { say(r.msg || String(r.error.message || r.error)); ev.emit("error", r.error); }
      else say(r.finished ? "Finished" : "Stopped");
      setState("idle", r.error ? "error" : r.finished ? "finished" : "stopped");
      ev.emit("end", result);
      R.done(result);
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => { if (!run && mine() && P().unload("idle for 10 minutes")) {} }, IDLE_UNLOAD_MS);
    }

    // What a story adds to the host while it is read, and nothing else is changed: without it the reading is what it was.
    const HOOKS = ["voiceOf", "nameOf", "actingLevel", "later", "outlook", "paused"];
    // Ready-made pieces as the core wants them: the piece's number stands for its paragraph; its own place stays in parts[].in, its own id in sid.
    const given = (ps, th) => ps.map((p, i) => Object.assign({}, p, { i, sid: p.id, id: `${th}:${p.id}`, chapter: "t", parts: p.parts.map((x) => Object.assign({}, x, { para: i })) }));
    // Something is prepared before the reading (an AI reads the text first): loading, with its own words; Stop ends it.
    function wait(o) {
      clearTimeout(idleTimer); if (run && mine()) P().stop(); if (waiting) waiting.end(); lastStatus = "";
      const w = waiting = { end() { if (waiting !== w) return; waiting = null; say("Stopped"); setState("idle", "stopped"); ev.emit("end", { finished: false }); if (o.stop) o.stop(); },
        out: { say(t) { if (waiting === w && t) say(t); }, done() { if (waiting !== w) return; waiting = null; say("Stopped"); setState("idle", "stopped"); ev.emit("end", { finished: false }); }, fail(e) { if (waiting !== w) return; waiting = null; say(e.message); ev.emit("error", e); setState("idle", "error"); ev.emit("end", { finished: false, error: e }); } } };
      setState("loading"); say("Starting…"); return w.out;
    }
    // Other marks or other voices while it reads: what is made and still right stays, the rest is made anew.
    let turn = Promise.resolve();
    function update(ps) {
      const R = run; if (!R || !R.src.pieces) return turn; R.src.pieces = ps || R.src.pieces; if (R.due) return turn; R.due = true;
      return (turn = turn.then(async () => {
        R.due = false; if (run !== R || !mine()) return; const want = given(R.src.pieces, R.th), take = (l) => { const cur = list[R.cur]; list = l; R.info = []; if (cur) R.cur = list.findIndex((p) => p.id === cur.id); ev.emit("pieces", list.map(kitPiece)); };
        const l = await P().recast(want); if (run !== R || !mine()) return; if (l) return take(l);
        take(want); P().settingsChanged(["cast"]);
      }).catch((e) => VKLOG("error", "the new marks", e)));
    }

    // Nothing to say at all: every piece in a language set to Don't read, or with no voice here (the reading stops at once
    // with the reason, as before).
    async function nothingToSay(ps) {
      if (ps.some((p) => !p.lang)) return "";
      const W = ENGINE.get("webspeech"), E = (() => { try { return pick().engine; } catch (e) { return null; } })();
      let listed = null;
      const off = [], none = [];
      for (const l of [...new Set(ps.map((p) => p.lang))]) {
        const c = P().langChoice(l);
        if (c.kind === "skip") { off.push(PIECES.langName(l)); continue; }
        if (l === "zh" && c.kind !== "device" && (ENGINE.get("kokorozh") || ENGINE.get("piperzh"))) return "";
        if (E && E.id !== "webspeech" && Array.isArray(E.langs) && E.langs.includes(l)) return "";
        if (listed === null) { listed = false; if (W) { try { listed = await W.listReady(); } catch (e) {} } }
        if (listed && W && (W.pickFor ? W.pickFor(l, c.voice) : W.voiceFor(l))) return "";
        none.push(PIECES.langName(l));
      }
      const notes = [];
      if (none.length) notes.push(`This ${host.device} has no voice for ${none.join(" or ")}. ${HOW_TO_ADD}`);
      if (off.length) notes.push(`${off.join(" and ")} ${off.length > 1 ? "are" : "is"} set to Don't read in Settings → Other languages.`);
      return notes.join(" ");
    }

    // ---- The API ------------------------------------------------------------------------------------------------------
    async function play(source, o) {
      o = o || {};
      clearTimeout(idleTimer);
      if (waiting && waiting.out !== (source && source.waited)) waiting.end(); waiting = null;
      if (run && mine()) P().stop();                       // the reading before ends (stopped)
      const text = typeof source === "string" ? source : (source && source.text) || "";
      const src = typeof source === "string" ? { text } : source || {};
      let E0 = null;
      try { E0 = settings.get("where") === "pc" ? ENGINE.get("cloud") : ENGINE.get(settings.get("engine")); } catch (e) {}
      const raw = src.pieces ? src.pieces : PIECES.speakable(text) ? PIECES.fromText(text, { markdown: !!src.markdown, maxChars: Math.min(240, (E0 && E0.maxChars) || 240) }) : [];
      const failNow = (msg, extra) => {
        const e = Object.assign(new Error(msg), extra || {});
        VKLOG("error", `reading stopped: ${msg}`);
        say(msg); ev.emit("error", e);
        const res = { finished: false, error: e };
        ev.emit("end", res);
        return Promise.resolve(res);
      };
      if (!raw.length) return failNow("There is nothing to read.", { nothing: true });
      const th = hashOf(text);
      const ends = (p, i) => { const n = raw[i + 1]; return !n || /\n[ \t]*\n|\n\s*([-*+#>]|\d+[.)])\s/.test(text.slice(p.to, n.from + 2)) ? { end: "para" } : { end: /[.!?…。！？]["'”’)\]»」』]*\s*$/.test(p.speech) ? "sentence" : /[,;:—–，；：、]["'”’)\]»」』]*\s*$/.test(p.speech) ? "clause" : "join" }; };   // (the pause after it: play/player.js gapAfter)
      list = src.pieces ? given(raw, th) : raw.map((p, i) => Object.assign({}, p, ends(p, i), { i, id: `${th}:${i}`, chapter: "t", parts: [{ para: i, from: p.from, to: p.to, text: text.slice(p.from, p.to), speech: p.speech }] }));
      const label = String(src.label || "the text");
      const R = run = { src, th, demo: !!o.demo, t0: performance.now(), info: [], cur: -1, start: 0, wordKey: "", status: "", sounding: false, restarted: false, done: null,
        doc: { id: kit.app, only: th + ":", count: 1, title: label === "demo" ? "Read aloud" : label, label: () => label, info: () => ({ c: "t", title: label }), name: (ch, k) => String(k + 1), pieces: async () => list,
          album: () => APP_NAMES[kit.app] || "Read aloud", line: (ch, para) => `${label === "demo" ? "Demo" : label} · ${para + 1} of ${list.length}` } };
      const result = new Promise((res) => { R.done = res; });
      if (o.from > 0) { const k = list.findIndex((p) => p.to > o.from); R.start = k < 0 ? 0 : k; }
      lastStatus = "";
      for (const k of HOOKS) host[k] = typeof src[k] === "function" ? src[k] : undefined;
      P().use(host);
      P().renew();
      ev.emit("pieces", list.map(kitPiece));
      setState("loading");
      say("Starting…");
      const why = await nothingToSay(list);
      if (run !== R) return result;
      if (why) { run = null; setState("idle", "error"); return failNow(why, { cannot: true }); }
      // Natural and Experimental voices go on the graphics card when this device has one (asked once, only when needed).
      if (!gpu && settings.get("where") !== "pc" && (settings.get("engine") === "kokoro" || settings.get("engine") === "supertonic") && settings.get("runOn") !== "cpu" && settings.get("runOn") !== "gpu") {
        try { gpu = await VOICEWORK.gpu(); } catch (e) { gpu = { ok: false }; }
        if (run !== R) return result;
      }
      VKLOG("playback", `reading ${list.length} pieces (${label}) from piece ${R.start + 1}`);
      if (src.curtain) P().curtain(true);
      P().play();
      if (run === R && P().state === "stopped") end({ finished: false, error: new Error(lastStatus || "The reading could not start."), msg: lastStatus });
      return result;
    }
    function pause() { if (run && mine()) P().pause(); }
    function resume() { if (run && mine() && P().state === "paused") P().resume(); }
    function stop() { if (waiting) waiting.end(); if (run && mine()) P().stop(); return Promise.resolve(); }
    function skip(d) { if (run && mine() && list.length) P().step(d > 0 ? 1 : -1); }
    function setSpeed(x) {
      x = Math.max(0.5, Math.min(3, Math.round(Number(x) * 20) / 20 || 1));
      if (settings.get("speed") === x) return;
      settings.set("speed", x);
      if (globalThis.STREAM && STREAM.isOpen) STREAM.apply();   // the sound playing now, at once (the pitch kept)
      ev.emit("speed", x);
    }
    // A setting changed while this app reads: the core goes on with it (a voice: from the piece being read).
    settings.on("change", (keys) => {
      if (!mine()) return;                                // (the core is another app's now: it hears its own changes)
      const names = [...new Set(keys.flatMap((k) => CORE_NAMES[k] || []))];
      if (names.length) P().settingsChanged(names);
      if (keys.includes("volume") && globalThis.STREAM && STREAM.isOpen) STREAM.apply();
      if (keys.includes("keepAlive") && globalThis.KEEPALIVE) KEEPALIVE.settle("the setting changed");     // at once, as in the reader
      if (keys.includes("screenAwake") && globalThis.SCREEN) SCREEN.update();
    });

    Object.defineProperties(player, Object.getOwnPropertyDescriptors({
      play, pause, resume, stop, skip, setSpeed, wait, update, coreId: (id) => (run ? `${run.th}:${id}` : ""),
      toggle() { if (waiting) stop(); else if (kitState === "playing" || kitState === "loading") pause(); else if (kitState === "paused") resume(); },
      get state() { return kitState; },
      get index() { return run ? run.cur : -1; },
      get pieces() { return run ? list.map(kitPiece) : []; },
      get running() { return !!run || !!waiting; },
      get demoing() { return !!(run && run.demo); },
      get status() { return run ? run.status : lastStatus; },
      get engine() { return P() && mine() ? P().engine : null; },
      unload(why) { return !!(P() && !run && P().unload(why || "asked")); },
      // The stream's places: the gaps (s) between each piece and the one before (the tests: none).
      __sched() { if (!globalThis.STREAM || !STREAM.isOpen || STREAM.mode !== "stream") return null; const es = STREAM.entries.filter((e) => e.run === STREAM.run); return es.slice(1).map((e, k) => e.start - es[k].end); },
      get info() {
        const X = P();
        return { state: kitState, core: X ? X.state : "", engine: X && X.engine ? X.engine.id : "", key: X ? X.soundKey : "", pieces: run ? list.length : 0, cur: run ? run.cur : -1,
          mode: X && X.live ? "say" : globalThis.STREAM ? STREAM.mode : "", sound: globalThis.STREAM && STREAM.isOpen && STREAM.element ? (STREAM.element.paused ? "paused" : "playing") : "none",
          sched: globalThis.STREAM && STREAM.isOpen ? STREAM.entries.length : 0, routes: X ? X.routes : [], ready: X && X.state !== "stopped" ? X.ready() : 0, current: !!run && mine() };
      },
    }));
    return player;
  }

  globalThis.VKPLAYER = { create };
})();

/* ==== src/voices.js ==== */
// voices.js: one list of all voices, for a cast, for the light Voice Manager and for "Sound and voice" (2026-12-22, VOICE-MANAGER.md; agreed with book-reader).
//   VOICES.list({ pc }) -> Promise<[voice]>   asks the PC too (pc: false: only what is known without it); never fails, VOICES.why says what could not be asked
//   VOICES.now -> [voice]                     what is known at once, without asking anybody
//   VOICES.get("kokoro:af_heart") -> voice | null,  VOICES.on(fn) -> off   (fn runs when the list changed)
// A voice: { id: "engine:voice" (what voiceOf and the settings take), name, sex: "male" | "female" | "", age: "child" | "young" | "adult" | "old" | "", accent: "US" | "UK" | "",
//   langs: ["en"], where: "pc" | "device" | "both", x (times faster than speaking, on the PC; 0 = not known), acts: [moods it can do by itself], alone (this engine holds
//   one voice at a time on this device: not for a cast there), num (Jon's ID number, "88v"; "" = not known here yet, the PC gives it), group: "natural" | "light" | "experimental" | "pocket" | "mine" | "device", mine, star, tags, best (0 = first) }
// More voices come from add(source): { id, now() -> [voice], list() -> Promise<[voice]> } (the Voice Manager's store on the PC is one).
(function () {
  const X = { kokoro: 6, kokorozh: 2.3, piper: 26, supertonic: 3, pocket: 2 };          // measured on Jon's PC (AI\benchmarks\sound); the store's own numbers go over these
  const sources = new Map(), subs = new Set();
  let extra = [], going = null, why = "";
  const cap = (s) => String(s || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const accentOf = (E, id) => (E === "kokoro" ? (id[0] === "b" ? "UK" : id[0] === "a" ? "US" : "") : E === "piper" ? (/^en_GB/.test(id) ? "UK" : /^en_US/.test(id) ? "US" : "") : "");
  const made = (id, o) => { const p = ENGINE.parse(id); return Object.assign({ id, name: ENGINE.voiceLabel(id), sex: ENGINE.genderOf(id), age: "", accent: accentOf(p.engine, p.voice), langs: ["en"], where: "both", x: X[p.engine] || 0,
    acts: [], alone: false, group: "", mine: false, star: false, tags: [], best: 50 }, o); };
  const GRADE = { A: 0, "A-": 1, "B-": 3, "C+": 5, C: 8, "C-": 10, "D+": 20, D: 22, "D-": 24, "F+": 26 };

  // What this build has by itself.
  function own() {
    const out = [], E = (id) => ENGINE.get(id), pc = !!E("cloud");
    if (E("kokoro")) for (const v of E("kokoro").voices) out.push(made("kokoro:" + v.id, { name: v.name.replace(/\s*\(.*$/, ""), group: "natural", where: pc ? "both" : "device", best: GRADE[v.grade] ?? 30, tags: /soft/.test(v.name) ? ["soft"] : [] }));
    if (E("kokorozh")) for (const v of E("kokorozh").voices) out.push(made("kokorozh:" + v.id, { name: v.name, sex: v.gender === "man" || v.gender === "male" ? "male" : v.gender === "woman" || v.gender === "female" ? "female" : "", group: "natural", langs: ["zh"], where: pc ? "both" : "device", best: 12 }));
    if (E("pocket")) for (const v of E("pocket").voices) { if (v.group === "kokoro") continue; const mine = v.group === "clip"; out.push(made(v.id, { name: v.name, sex: v.gender || "", group: mine ? "mine" : "pocket", mine, where: "pc", best: mine ? 2 : 6 })); }
    if (E("piper")) for (const v of E("piper").voices) out.push(made("piper:" + v.id, { name: cap(v.id.split("-")[1]) + (/-(x_)?low$/.test(v.id) && E("piper").voices.some((y) => y.id === v.id.replace(/-(x_)?low$/, "-medium")) ? " (quick)" : ""), group: "light", where: pc ? "both" : "device", best: 30, alone: !pc }));
    if (E("piperzh")) for (const v of E("piperzh").voices) out.push(made("piperzh:" + v.id, { name: v.name, sex: "female", group: "light", langs: ["zh"], where: "device", best: 34, alone: true }));
    if (E("supertonic")) for (const v of E("supertonic").voices) out.push(made("supertonic:" + v.id, { group: "experimental", where: pc ? "both" : "device", best: 40 }));
    if (E("webspeech")) for (const v of E("webspeech").voices) out.push(made("webspeech:" + v.id, { name: v.name.replace(/\s*\([^()]*\)\s*$/, ""), group: "device", where: "device", best: v.local ? 60 : 70, langs: [String(v.lang || "en").slice(0, 2).toLowerCase()] }));
    return out;
  }
  // The ID numbers of all voices, ready-made ones too, as the Voice Manager said them last.
  const NUMS = "vk-voice-nums"; let numbers = null; const nums = () => { if (!numbers) { try { numbers = JSON.parse(localStorage.getItem(NUMS) || "{}") || {}; } catch (e) { numbers = {}; } } return numbers; };
  // The model number that stands before a model's name in every list, "#131 Pocket TTS" (Jon, 2026-12-22): VOICES.model("pocket", "Pocket TTS"). Not the ID number (131m). Without one: the bare name.
  const NOS = "vk-model-nos"; let mnos = null; const model = (k, name) => { if (!mnos) { try { mnos = JSON.parse(localStorage.getItem(NOS) || "{}") || {}; } catch (e) { mnos = {}; } } return Number(mnos[k]) > 0 ? `#${mnos[k]} ${name}` : name; };
  // One list: what a source says of a voice goes over what the kit knows of it (a star, a name of Jon's, tags); its own voices are added.
  function join() {
    const by = new Map(own().map((v) => [v.id, v]));
    for (const list of [extra, ...[...sources.values()].map((s) => { try { return s.now ? s.now() : []; } catch (e) { return []; } })]) for (const v of list || []) if (v && v.id) by.set(v.id, Object.assign(by.get(v.id) || made(v.id), v));
    const n = nums(); for (const v of by.values()) v.num = n[v.id] || v.num || "";
    return [...by.values()].sort((a, b) => (b.star ? 1 : 0) - (a.star ? 1 : 0) || a.best - b.best || a.name.localeCompare(b.name));
  }
  const changed = () => { for (const f of [...subs]) { try { f(); } catch (e) {} } };

  function list(o = {}) {
    if (o.pc === false) return Promise.resolve(join());
    if (going) return going;
    going = (async () => {
      const whys = [];
      const P = ENGINE.get("pocket"), W = ENGINE.get("webspeech");
      const jobs = [];
      if (P && P.list) jobs.push(P.list().then((l) => { if (l && l.why) whys.push(l.why); }));
      if (W && W.refresh) jobs.push((async () => { if (!W.refresh()) { await W.wait(800); W.refresh(); } })().catch(() => {}));   // (Android gives its list late)
      for (const s of sources.values()) if (s.list) jobs.push(Promise.resolve().then(() => s.list()).catch((e) => { whys.push(String((e && e.message) || e).split("\n")[0]); }));
      await Promise.all(jobs.map((p) => Promise.resolve(p).catch((e) => { whys.push(String((e && e.message) || e).split("\n")[0]); })));
      why = [...new Set(whys)].join(" ");
      return join();
    })().finally(() => { going = null; setTimeout(changed, 0); });
    return going;
  }

  // "mine:12" -> { voice: "kokoro:am_echo", shape: { pitch, speed, loud, fx, much }, moods: { whisper: "engine:voice" }, name } (the store's record); any other id: itself; null: not known.
  function resolve(id) {
    id = String(id || "");
    if (!/^mine:/.test(id)) return { voice: id, shape: null, moods: null, name: "" };
    let v = null; for (const s of sources.values()) { try { v = (s.now ? s.now() : []).find((x) => x.id === id) || v; } catch (e) {} }
    v = v || extra.find((x) => x.id === id);
    return v && v.base && !/^mine:/.test(v.base) ? { voice: v.base, shape: v.shape || null, moods: v.moods || null, name: v.name || "", sex: v.sex || "" } : null;
  }

  // The Voice Manager's voices, from the store on the PC (services\\voice\\manager.mjs GET /voices), kept on this device so that a voice he chose is known at once,
  // also when the PC is away. Asked only by list() (a list of voices is on the screen), never at page load.
  const KEEP = "vk-manager-voices";
  let relay = null, store = null;
  const kept = () => { if (!store) { try { store = JSON.parse(localStorage.getItem(KEEP) || "[]"); } catch (e) { store = []; } if (!Array.isArray(store)) store = []; } return store; };
  sources.set("manager", { id: "manager", now: kept, async list() {
    if (!relay) return kept();
    const r = await relay.call("voice", "voices", { timeout: 20000 });
    if (!r.ok) { if (r.status === 404) return kept(); throw new Error(`The Voice Manager's voices could not be asked (${r.why || r.status})`); }
    if (r.data && r.data.models) { mnos = r.data.models; try { localStorage.setItem(NOS, JSON.stringify(mnos)); } catch (e) {} }
    const n = {}; for (const v of (r.data && r.data.voices) || []) if (v.num) n[v.id] = v.num; if (Object.keys(n).length) { numbers = n; try { localStorage.setItem(NUMS, JSON.stringify(n)); } catch (e) {} }
    // his own voices whole; of the built-in ones only what he added to them (a star, tags, a name)
    store = ((r.data && r.data.voices) || []).filter((v) => v.mine || v.star || (v.rev && !v.recorded)).map((v) => (v.mine ? { id: v.id, name: v.name, sex: v.sex, age: v.age, accent: v.accent, langs: v.langs, base: v.base, shape: v.shape, moods: v.moods, tags: v.tags, star: v.star, note: v.note, desc: v.desc, mine: true, group: "mine", where: "pc", best: 1 } : { id: v.id, name: v.name, star: v.star, tags: v.tags }));
    try { localStorage.setItem(KEEP, JSON.stringify(store)); } catch (e) {}
    return store;
  } });

  globalThis.VOICES = {
    resolve, model, setRelay(r) { relay = r || null; },
    list, get now() { return join(); }, get why() { return why; },
    get(id) { return join().find((v) => v.id === id) || null; },
    add(s) { if (!s || !s.id) throw new Error("a source of voices needs an id"); sources.set(s.id, s); changed(); return () => { sources.delete(s.id); changed(); }; },
    set(more) { extra = Array.isArray(more) ? more : []; changed(); },       // voices a program knows of by itself
    on(fn) { subs.add(fn); return () => subs.delete(fn); }, changed,
  };
})();

/* ==== src/panel.js ==== */
// panel.js: the part "Sound and voice" of a program's Settings, as rows for the shell (app-kit\SHELL.md, `sound: () => VOICEPANEL.rows(kit, more)`; 2026-12-22, agreed with
// cool-tools-settings). At once: Voice, Speed, Mark the word being read (and Narrator Experimental where the program has it). Behind Advanced: everything else.
//   VOICEPANEL.rows(kit, { narrator: { get, set }, marks: false, only: ["voice", "speed"] }) -> rows          kit: VoiceKit.create(...)
//   VOICEPANEL.choose(kit) -> Promise<voice | null>   the light Voice Manager over the page; the choice is taken into the kit's settings
//   VOICEPANEL.take(kit, "mine:12")   a voice id into the settings · VOICEPANEL.now(kit) -> { id, name }
(function () {
  const manager = () => (globalThis.VOICEPANEL.url || "../voice-manager/");
  function now(kit) {
    const s = kit.settings.all(), id = s.where === "pc" ? s.pcVoice || "" : `${s.engine || "webspeech"}:${s.voice || ""}`;
    const name = !id ? "Automatic" : /^webspeech:$/.test(id) ? "This device's own" : (VOICES.now.find((v) => v.id === id) || {}).name || ENGINE.voiceLabel(/^clip:/.test(id) ? "pocket:" + id : id);
    return { id, name };
  }
  function take(kit, id) {
    const v = VOICES.get(id) || {}, p = ENGINE.parse(id), S = kit.settings, pcOnly = /^(mine|pocket|clip):/.test(id) || v.where === "pc", here = p.engine === "webspeech" || p.engine === "piperzh" || !kit.relay;
    if (pcOnly || (!here && (S.get("where") === "pc" || (kit.relay && (!kit.relay.canUse || kit.relay.canUse("voice")))))) S.patch({ where: "pc", pcVoice: id }); else S.patch({ where: "device", engine: p.engine, voice: p.voice === p.engine ? "" : p.voice });
    return now(kit);
  }
  async function choose(kit, o = {}) {
    if (!globalThis.WindowKit || !WindowKit.pick) throw new Error("the window kit is not in this page");
    const got = await WindowKit.pick(manager(), { app: kit.app, host: o.host || document.title, title: o.title || "Choose a voice", want: { voice: now(kit).id, device: true, language: o.language || "en" } });
    if (!got || !got.item) return null;
    if (/^mine:/.test(got.item.id) && !VOICES.resolve(got.item.id)) await VOICES.list().catch(() => {});       // made a moment ago: known from now on
    take(kit, got.item.id); if (globalThis.Shell && Shell.refresh) Shell.refresh("sound"); return got.item;
  }
  function rows(kit, o = {}) {
    const S = kit.settings, sw = (key, label, help, more) => Object.assign({ kind: "switch", label, help, get: () => S.get(key) !== false && !!S.get(key), set: (v) => S.set(key, v), def: true }, more), adv = { advanced: true };
    const n = o.narrator, all = [
      ["voice", { kind: "pick", label: "Voice", value: () => now(kit).name, run: () => choose(kit, o).catch((e) => { if (globalThis.Shell && Shell.window) { const p = document.createElement("p"); p.textContent = "The list of voices could not be opened: " + e.message; Shell.window("Voice", p); } }) }],
      n ? ["narrator", { kind: "switch", label: "Narrator Experimental", help: "The AI reads ahead and gives each person a voice", get: n.get, set: n.set, def: false }] : null,
      ["speed", { kind: "amount", label: "Speed", min: 0.5, max: 2.5, step: 0.05, show: (v) => Number(v).toFixed(2) + "×", get: () => Number(S.get("speed")) || 1, set: (v) => (kit.player && kit.player.setSpeed ? kit.player.setSpeed(v) : S.set("speed", v)), def: 1 }],
      o.marks === false ? null : ["marks", sw("wordHighlight", "Mark the word being read", "", { def: false })],
      ["pauses", { kind: "amount", label: "Pauses between sentences", min: 0, max: 2, step: 0.1, show: (v) => (Math.abs(v - 1) < 0.01 ? "normal" : Math.round(v * 100) + "%"), get: () => { const v = Number(S.get("pauses")); return Number.isFinite(v) ? v : 1; }, set: (v) => S.set("pauses", v), def: 1, ...adv }],
      ["pace", { kind: "amount", label: "Talking speed", help: "The voice itself talks slower or faster. The pitch may change a little", min: 0.7, max: 1.5, step: 0.05, show: (v) => Number(v).toFixed(2) + "×", get: () => Number(S.get("pace")) || 1, set: (v) => S.set("pace", v), def: 1, ...adv }],
      ["where", { kind: "choice", label: "Where the voice is made", options: [["pc", "On the PC"], ["device", "Here"]], get: () => S.get("where"), set: (v) => S.set("where", v), when: () => !!kit.relay && !/^(mine|pocket|clip):/.test(S.get("pcVoice") || ""), ...adv }],
      ["screen", sw("screenAwake", "Keep the screen on while reading", "", adv)], ["background", sw("keepAlive", "Keep reading with the screen off", "", adv)]].filter(Boolean);
    return all.filter(([id]) => !o.only || o.only.includes(id)).map(([, r]) => r);
  }
  globalThis.VOICEPANEL = { rows, choose, take, now, url: "" };
})();

/* ==== src/ui.js ==== */
// ui.js: what a person sees and what an app marks: the voice Settings panel, the floating mini player, and the helpers that
// turn a page element's text into offsets and back into a highlighted range. Built by the kit only when asked: the mini
// player at the first Play, the panel when an app puts it on its Settings page.
(function () {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const button = (label, cls, on) => { const b = el("button", cls, label); b.type = "button"; if (on) b.addEventListener("click", on); return b; };
  const fmtSpeed = (x) => `${Number(x).toFixed(2).replace(/0$/, "")}×`;
  const MB = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + " GB" : Math.round(n / 1e6) + " MB");
  const DEMO = "This is a short sample of the voice. If you can hear it clearly, press Stop, or leave it to finish.";

  // ---- The Settings panel -----------------------------------------------------------------------------------
  function settingsPanel(kit, host, opts) {
    opts = opts || {};
    const S = kit.settings, P = kit.player;
    host.classList.add("vk-panel");
    host.textContent = "";
    const title = el("div", "vk-title", opts.title || "Read aloud");
    const rowWhere = el("div", "vk-row"), rowKind = el("div", "vk-row"), rowVoice = el("div", "vk-row"), rowLangs = el("div", "vk-row"), rowSpeed = el("div", "vk-row"), rowDemo = el("div", "vk-row");
    // The Book reader's knobs that fit every app (VOICE-SYSTEM.md phase 4, its names): Talking speed, Read ahead, Highlight
    // the word being read; a More fold with the sound's own: keep reading with the screen off, the screen on, the quiet tone,
    // the volume.
    const rowPace = el("div", "vk-row"), rowAhead = el("div", "vk-row"), rowWord = el("div", "vk-row"), rowMore = el("div", "vk-row");
    if (opts.title !== "") host.append(title);          // title: "" = no heading (the app's own card has one)
    host.append(rowWhere, rowKind, rowVoice, rowLangs, rowSpeed, rowPace, rowAhead, rowWord, rowMore, rowDemo);
    const off = [];
    let demoBtn = null, statusLine = null, speedSync = null;
    const pocket = { asked: false, busy: false, why: "" };            // Home Link's voice list, asked once each time this panel is made
    const langs = { lang: "zh", demo: null, playing: "" };

    const seg = (items, value, on) => {
      const box = el("div", "vk-seg");
      box.setAttribute("role", "group");
      for (const it of items) { const b = button(it.label, "vk-segbtn" + (it.id === value ? " on" : ""), () => on(it.id)); b.setAttribute("aria-pressed", it.id === value ? "true" : "false"); b.dataset.id = it.id; box.append(b); }
      return box;
    };
    const label = (text, sub) => { const d = el("div", "vk-label"); d.append(el("div", "vk-name", text)); if (sub) d.append(el("div", "vk-sub", sub)); return d; };

    function draw() {
      const s = S.all(), pcOk = !!kit.relay;
      const pc = pcOk ? CLOUDVOICE.pcName() : "";
      const pcLabel = pc === "your PC" ? "Your PC" : pc;
      // Where the voice runs
      rowWhere.textContent = "";
      rowWhere.append(label("Where the voice runs"));
      rowWhere.append(seg([{ id: "device", label: "This device" }].concat(pcOk ? [{ id: "pc", label: pcLabel }] : []), s.where, (v) => { S.set("where", v); }));
      if (pcOk && s.where === "pc") {
        let note = /^(pocket|clip):/.test(s.pcVoice || "") ? `Made on ${pc} by Home Link (${VOICES.model("pocket", "Pocket TTS")}) and played here.` : `The voice is made on ${pc} and played here. Press Play to connect; nothing is contacted before.`;
        try { if (kit.relay.account && !kit.relay.account() && kit.relay.canUse && !kit.relay.canUse("voice")) note += " It is only for people allowed to use it: sign in first."; } catch (e) {}
        rowWhere.append(el("div", "vk-sub", note));
      }
      // The kind of voice (this device only)
      rowKind.textContent = "";
      rowKind.hidden = s.where === "pc";
      if (s.where !== "pc") {
        rowKind.append(label("Kind of voice"));
        rowKind.append(seg([{ id: "webspeech", label: "Browser's own" }, { id: "piper", label: "Light" }, { id: "kokoro", label: "Natural" }], s.engine === "supertonic" ? "kokoro" : s.engine, (v) => { S.patch({ engine: v, voice: "" }); }));
        const sub = el("div", "vk-sub", kindNote(s));
        rowKind.append(sub);
        sizeNote(s, sub);
      }
      // The voice
      rowVoice.textContent = "";
      rowVoice.append(label("Voice"));
      const sel = el("select", "vk-select");
      sel.setAttribute("aria-label", "Voice");
      const groups = new Map();
      for (const v of voiceList(s)) {
        const o = el("option", "", v.name);
        o.value = v.id;
        if (!v.group) { sel.append(o); continue; }
        let g = groups.get(v.group);
        if (!g) { g = el("optgroup"); g.label = v.group; groups.set(v.group, g); sel.append(g); }
        g.append(o);
      }
      const now = s.where === "pc" ? s.pcVoice : s.voice;
      sel.value = now;
      if (sel.value !== now) {                         // the voice that is set never shows as another one: by its name, and why it is not in the list
        const nm = String(now).replace(/^(pocket|clip|kokoro|piper):/, "").replace(/^(up|test):/, "").replace(/^\d{10,}-/, "").replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[-_]+/g, " ");
        const why = s.where === "pc" ? (pocket.why ? `${pc} does not answer now` : pocket.asked && !pocket.busy ? "not on the PC any more" : "asking the PC…") : "not on this device";
        const o = el("option", "", `${nm} (${why})`); o.value = now; sel.prepend(o); sel.value = now;
      }
      sel.addEventListener("change", () => S.set(s.where === "pc" ? "pcVoice" : "voice", sel.value));
      rowVoice.append(sel);
      // Pocket TTS: Home Link's voices (its built-in ones, and the ones Jon makes in Home Link), asked of the PC when this list
      // shows them, never kept on the device (Jon, 2026-12-21: a voice made on any device shows at once everywhere).
      const PK = ENGINE.get("pocket");
      if (pcOk && s.where === "pc" && PK && PK.list) {
        const pn = el("div", "vk-sub", pocket.why && !pocket.busy ? `Home Link's voices (Pocket TTS) could not be asked of ${pc}: ${pocket.why}` : pocket.asked && !pocket.busy ? "" : `Asking ${pc} for Home Link's voices (Pocket TTS and your own)…`);
        if (pn.textContent) rowVoice.append(pn);
        if (pocket.why && !pocket.busy) rowVoice.append(button("Ask again", "vk-btn small", () => { pocket.asked = false; pocket.why = ""; draw(); }));
        if (!pocket.asked) {
          pocket.asked = pocket.busy = true;
          Promise.all([PK.list(), VOICES.list()]).then(([l]) => { pocket.busy = false; pocket.why = l.why || ""; if (host.isConnected && S.get("where") === "pc") draw(); });
        }
      }
      // Other languages: a voice for each one (player.js langChoice)
      langs.demo = langBlock(kit, rowLangs, {}, langs);
      // Playback speed (the finished sound, at once, the pitch kept)
      rowSpeed.textContent = "";
      rowSpeed.append(label("Playback speed", "The sound faster or slower, at once; the pitch stays."));
      const sp = el("div", "vk-speed");
      const val = el("span", "vk-speedval", fmtSpeed(S.get("speed")));
      const range = el("input", "vk-range");
      range.type = "range"; range.min = "0.5"; range.max = "2.5"; range.step = "0.05"; range.value = String(S.get("speed"));
      range.setAttribute("aria-label", "Playback speed");
      range.addEventListener("input", () => { P.setSpeed(Number(range.value)); val.textContent = fmtSpeed(S.get("speed")); });
      sp.append(button("−", "vk-btn small", () => { P.setSpeed(S.get("speed") - 0.1); }), range, button("+", "vk-btn small", () => { P.setSpeed(S.get("speed") + 0.1); }), val);
      rowSpeed.append(sp);
      speedSync = () => { range.value = String(S.get("speed")); val.textContent = fmtSpeed(S.get("speed")); };
      knobs(s);
      // Demo
      rowDemo.textContent = "";
      demoBtn = button(P.demoing ? "Stop demo" : "Demo", "vk-btn big", () => { if (P.demoing) P.stop(); else P.play({ text: DEMO, label: "demo" }, { demo: true }); });
      statusLine = el("div", "vk-status", P.running ? P.status : "");
      rowDemo.append(demoBtn, statusLine);
      rowDemo.append(el("div", "vk-sub", s.where === "pc" || s.engine === "webspeech" ? "" : "The first Demo downloads the voice."));
    }

    // ---- The reader's knobs (VOICE-SYSTEM.md phase 4) -----------------------------------------------------------
    const check = (key, name, sub) => {
      const box = el("label", "vk-check"), cb = el("input");
      cb.type = "checkbox"; cb.checked = S.get(key) !== false && !!S.get(key);
      cb.addEventListener("change", () => S.set(key, cb.checked));
      const txt = el("span", "vk-checktext");
      txt.append(el("span", "vk-name", name));
      if (sub) txt.append(el("span", "vk-sub", sub));
      box.append(cb, txt);
      return box;
    };
    const UNITS = { s: 1, min: 60, h: 3600 };
    function knobs(s) {
      // Talking speed: the voice's own (made again from the piece being read)
      rowPace.textContent = "";
      rowPace.hidden = s.where === "pc" && /^(pocket|clip):/.test(s.pcVoice || "");   // (Pocket TTS on the PC has no speed of its own: Playback speed)
      rowPace.append(label("Talking speed", "The voice's own speaking speed: the sound is made again from the piece being read."));
      const pp = el("div", "vk-speed"), pv = el("span", "vk-speedval", fmtSpeed(S.get("pace") || 1)), pr = el("input", "vk-range");
      pr.type = "range"; pr.min = "0.5"; pr.max = "2"; pr.step = "0.05"; pr.value = String(S.get("pace") || 1);
      pr.setAttribute("aria-label", "Talking speed");
      const setPace = (x) => { x = Math.max(0.5, Math.min(2, Math.round(Number(x) * 20) / 20 || 1)); S.set("pace", x); pv.textContent = fmtSpeed(x); pr.value = String(x); };
      pr.addEventListener("change", () => setPace(pr.value));
      pr.addEventListener("input", () => { pv.textContent = fmtSpeed(Number(pr.value)); });
      pp.append(button("−", "vk-btn small", () => setPace((S.get("pace") || 1) - 0.1)), pr, button("+", "vk-btn small", () => setPace((S.get("pace") || 1) + 0.1)), pv);
      rowPace.append(pp);
      // Read ahead: how much sound is made ahead (the reader's: a number and its unit)
      rowAhead.textContent = "";
      rowAhead.append(label("Read ahead", "How much sound is made ahead."));
      const ab = el("div", "vk-ahead"), unit = S.get("readAheadUnit") in UNITS ? S.get("readAheadUnit") : "s";
      const num = el("input", "vk-num");
      num.type = "number"; num.min = "0"; num.step = "any"; num.inputMode = "decimal"; num.value = String(+((Number(S.get("readAhead")) || 300) / UNITS[unit]).toPrecision(12));
      num.setAttribute("aria-label", "Read ahead");
      const us = el("select", "vk-select vk-unit");
      us.setAttribute("aria-label", "Read ahead unit");
      for (const [id, l] of [["s", "seconds"], ["min", "minutes"], ["h", "hours"]]) { const o = el("option", "", l); o.value = id; us.append(o); }
      us.value = unit;
      const aheadNote = el("div", "vk-sub");
      const commit = () => {
        const n = Number(String(num.value).replace(",", ".").trim()), sec = n * UNITS[us.value];
        if (!(n > 0) || !Number.isFinite(sec)) { aheadNote.textContent = "Read ahead needs a number above 0."; return; }
        aheadNote.textContent = "";
        S.patch({ readAhead: sec, readAheadUnit: us.value });
      };
      num.addEventListener("change", commit); us.addEventListener("change", commit);
      ab.append(num, us);
      rowAhead.append(ab, aheadNote);
      // Highlight the word being read
      rowWord.textContent = "";
      rowWord.append(check("wordHighlight", "Highlight the word being read", "Uses a little more battery."));
      // More: the sound's own
      rowMore.textContent = "";
      const more = el("details", "vk-more"), sum = el("summary", "", "More");
      more.open = !!moreOpen;
      more.addEventListener("toggle", () => { moreOpen = more.open; });
      const vol = el("div", "vk-speed"), vv = el("span", "vk-speedval", Math.round((S.get("volume") == null ? 1 : S.get("volume")) * 100) + " %"), vr = el("input", "vk-range");
      vr.type = "range"; vr.min = "0"; vr.max = "1"; vr.step = "0.05"; vr.value = String(S.get("volume") == null ? 1 : S.get("volume"));
      vr.setAttribute("aria-label", "Volume");
      vr.addEventListener("input", () => { S.set("volume", Number(vr.value)); vv.textContent = Math.round(Number(vr.value) * 100) + " %"; });
      vol.append(vr, vv);
      const volRow = el("div", "vk-row");
      volRow.append(label("Volume"), vol);
      more.append(sum,
        check("background", "Keep reading with the screen off", "One sound stream, where this browser can: a phone keeps reading with its screen off. Off: one sound per piece."),
        check("screenAwake", "Keep the screen on while reading"),
        check("keepAlive", "Quiet tone that keeps the sound open", "A phone shows the lock-screen controls and keeps playing."),
        volRow);
      rowMore.append(more);
    }
    let moreOpen = false;

    function kindNote(s) {
      if (s.engine === "webspeech" || !s.engine) return "The voices this device already has. Nothing to download.";
      if (s.engine === "piper") return "Small and quick. Downloads once, then works without internet.";
      return "The most natural sound. A bigger download, once.";
    }
    // "Downloads about 76 MB the first time you press Play" or "Already on this device" for the chosen voice.
    async function sizeNote(s, sub) {
      if (s.engine !== "piper" && s.engine !== "kokoro") return;
      try {
        const E = ENGINE.get(s.engine);
        const voice = s.voice || (s.engine === "piper" ? "en_US-amy-medium" : "af_heart");
        const o = s.engine === "kokoro" ? { voice, precision: navigator.gpu ? "fp32" : "q8", runOn: navigator.gpu ? "gpu" : "cpu" } : { voice, runOn: "cpu" };
        const files = E.files(o);
        const total = files.reduce((n, f) => n + (f.size || 0), 0);
        let have = true;
        for (const f of files) if (!(await MODELS.has(f.url))) { have = false; break; }
        sub.textContent = `${kindNote(s)} ${have ? "Already on this device." : `Downloads about ${MB(total)} the first time you press Play.`}`;
      } catch (e) {}
    }
    function voiceList(s) {
      if (s.where === "pc") {
        const out = [{ id: "", name: "Automatic (the best the PC has)" }].concat(CLOUDVOICE.voices().map((v) => ({ id: v.id, name: withGender(v.id, `${v.name} · ${v.kind}`), group: `${v.kind} voices` })));
        const mine = VOICES.now.filter((v) => /^mine:/.test(v.id));                 // made in the Voice Manager: first, they are the ones he wanted
        out.splice(1, 0, ...mine.map((v) => ({ id: v.id, name: withGender(v.id, v.name), group: "My voices (Voice Manager)" })));
        const PK = ENGINE.get("pocket");
        if (PK) for (const v of PK.voices || []) {
          if (v.group !== "pocket" && v.group !== "clip") continue;
          const g = v.gender === "female" ? " · woman" : v.gender === "male" ? " · man" : "";
          out.push({ id: v.id, name: v.name + g, group: v.group === "pocket" ? VOICES.model("pocket", "Pocket TTS") + " (Home Link)" : v.kind === "upload" ? "Your voices (made in Home Link)" : "Recordings on the PC" });
        }
        return out;
      }
      const E = ENGINE.get(s.engine === "supertonic" ? "kokoro" : s.engine) || ENGINE.get("webspeech");
      if (E.id === "webspeech") {
        try { E.refresh(); } catch (e) {}
        return [{ id: "", name: "This device's default voice" }].concat(E.voices.map((v) => ({ id: v.id, name: withGender(`webspeech:${v.id}`, v.name) })));
      }
      return E.voices.map((v) => ({ id: v.id, name: withGender(`${E.id}:${v.id}`, ENGINE.voiceLabel(`${E.id}:${v.id}`)) }));
    }
    off.push(S.on("change", (keys) => { if (keys.includes("speed") && speedSync) speedSync(); if (keys.some((k) => k !== "speed" && k !== "volume")) draw(); }));   // (the volume slider is not drawn again under the finger)
    // The browser lists its voices late: draw again when it says so (only while the panel is on screen).
    const ss = globalThis.speechSynthesis;
    if (ss && ss.addEventListener) { const f = () => { if (host.isConnected) draw(); }; ss.addEventListener("voiceschanged", f); off.push(() => ss.removeEventListener("voiceschanged", f)); }   // (the voice list, and the languages line)
    off.push(P.on("state", () => { if (demoBtn) demoBtn.textContent = P.demoing && !langs.playing ? "Stop demo" : "Demo"; langDemoLabel(P, langs); }), P.on("status", (t) => { if (statusLine) statusLine.textContent = t; }), P.on("end", () => { if (demoBtn) demoBtn.textContent = "Demo"; langs.playing = ""; langDemoLabel(P, langs); }));
    draw();
    return { refresh: draw, destroy() { for (const f of off) f(); host.textContent = ""; } };
  }

  // ---- Other languages: a voice for each language that is not written in Latin letters ------------------------------
  // One line: the language, its voice, and a Demo that says a short sentence in it; one note under it (where the voice
  // is made, what it downloads). The choice is saved at once (settings "langVoice"; player.js langChoice reads it).
  const SAMPLE = {
    zh: "你好！这是朗读中文时用的声音。", ja: "こんにちは。これは日本語を読むときの声です。", ko: "안녕하세요. 한국어를 읽을 때 쓰는 목소리입니다.",
    ru: "Здравствуйте! Этим голосом читается русский текст.", el: "Γεια σας! Αυτή είναι η φωνή για τα ελληνικά.", ar: "مرحبا! هذا هو الصوت الذي يقرأ العربية.",
    he: "שלום! זה הקול שקורא עברית.", th: "สวัสดี นี่คือเสียงที่ใช้อ่านภาษาไทย", hi: "नमस्ते! यह हिंदी पढ़ने वाली आवाज़ है।",
  };
  const LANG_FIRST = ["zh", "ja", "ko", "ru"];
  const HOW_TO_ADD = "To add one: on Windows, Settings → Time & language → Speech → Add voices; on Android, Settings → Text-to-speech → the engine's settings → Install voice data.";
  // The reading voice's gender as the kit's settings name it: "male", "female" or "" (ENGINE.genderOf).
  function readingGender(kit) {
    const s = kit.settings.all();
    if (!ENGINE.genderOf) return "";
    if (s.where === "pc") return s.pcVoice ? ENGINE.genderOf(/^(pocket|clip):/.test(s.pcVoice) ? "pocket:" + s.pcVoice : s.pcVoice) : "";
    const DEF = { kokoro: "af_heart", piper: "en_US-amy-medium", supertonic: "M3" };
    return ENGINE.genderOf(`${s.engine || "webspeech"}:${s.voice || DEF[s.engine] || ""}`);
  }
  // A voice's name with its gender when the name does not say it ("Amy · US · woman").
  const withGender = (spec, name) => { const g = ENGINE.genderOf ? ENGINE.genderOf(spec) : ""; return !g || /\b(fe)?male\b|\b(wo)?man\b/i.test(name) ? name : `${name} · ${g === "female" ? "woman" : "man"}`; };
  function langDemoLabel(P, st) { if (st.demo) st.demo.textContent = P.demoing && st.playing ? "Stop" : "Demo"; }
  // Fills box; st = { lang (the language on show), demo (its button), playing (the language a demo is saying) }.
  function langBlock(kit, box, opts, st) {
    const S = kit.settings, P = kit.player;
    box.textContent = "";
    const W = ENGINE.get("webspeech"), K = ENGINE.get("kokorozh"), Z = ENGINE.get("piperzh");
    const all = LANG_FIRST.concat(Object.keys(PIECES.LANG_NAME).filter((x) => !LANG_FIRST.includes(x)));
    const l = all.includes(st.lang) ? st.lang : "zh", name = PIECES.langName(l);
    const head = el("div", "vk-label");
    head.append(el("div", "vk-name", "Other languages"), el("div", "vk-sub", "Text not in Latin letters gets a voice for its language."));
    box.append(head);
    const line = el("div", "vk-langs");
    const ls = el("select", "vk-select vk-lang");
    ls.setAttribute("aria-label", "Language");
    for (const x of all) { const o = el("option", "", PIECES.langName(x)); o.value = x; ls.append(o); }
    ls.value = l;
    ls.addEventListener("change", () => { st.lang = ls.value; langBlock(kit, box, opts, st); });
    const vs = el("select", "vk-select vk-langvoice");
    vs.setAttribute("aria-label", `Voice for ${name}`);
    const dev = W && W.voicesFor ? W.voicesFor(l) : [];
    const add = (parent, value, text) => { const o = el("option", "", text); o.value = value; parent.append(o); };
    const group = (label) => { const g = el("optgroup"); g.label = label; vs.append(g); return g; };
    const saved = (S.get("langVoice") || {})[l];
    let cur = typeof saved === "string" && saved ? saved : "device";
    if (l === "zh") {
      if (!saved) cur = K ? "auto" : Z ? "piperzh" : "device";
      // Automatic (the default, 2026-12-21): Kokoro's Chinese man beside a man's reading voice, its woman beside a woman's.
      if (K) add(vs, "auto", "Automatic: a man's or a woman's voice, like the reading voice");
      if (K) { const men = group(VOICES.model("kokorozh", "Kokoro") + " · men"), women = group(VOICES.model("kokorozh", "Kokoro") + " · women"); for (const v of K.VOICES) add(v.gender === "man" ? men : women, "kokorozh:" + v.id, `${v.name} (${v.id})`); }
      const other = group("Other");
      if (Z) add(other, "piperzh", VOICES.model("piper", "Piper") + " · Huayan (a woman, smaller download)");
      add(other, "device", dev.length ? `This device's voice (${dev[0].name})` : "This device's voice (it has none)");
      for (const v of dev.slice(1)) add(other, "device:" + v.id, v.name + (v.online ? " (online)" : ""));
      add(other, "skip", "Don't read Chinese");
    } else {
      add(vs, "device", dev.length ? `This device's best (${dev[0].name})` : `This device has no ${name} voice`);
      for (const v of dev) add(vs, "device:" + v.id, v.name + (v.online ? " (online)" : ""));
      add(vs, "skip", `Don't read ${name}`);
    }
    vs.value = cur;
    if (vs.value !== cur) vs.value = l === "zh" && K ? "auto" : "device";   // a voice no longer here
    vs.addEventListener("change", () => S.set("langVoice", Object.assign({}, S.get("langVoice") || {}, { [l]: vs.value })));
    const demo = button("Demo", "vk-btn", () => {
      if (P.demoing && st.playing) { P.stop(); return; }
      st.playing = l;
      P.play({ text: SAMPLE[l], label: "demo" }, { demo: true }).then(() => { st.playing = ""; langDemoLabel(P, st); });
      langDemoLabel(P, st);
    });
    demo.title = `Hear the voice for ${name}`;
    demo.disabled = !SAMPLE[l] || vs.value === "skip" || (vs.value.startsWith("device") && !dev.length);
    line.append(ls, vs, demo);
    const note = el("div", "vk-sub");
    box.append(line, note);
    const v = vs.value, model = v.startsWith("kokorozh") || v === "piperzh" || v === "auto";
    // Automatic: which one it is now, by the reading voice's gender.
    let auto = "";
    if (v === "auto" && K) {
      const g = readingGender(kit), id = g === "female" ? K.DEFAULT.woman : K.DEFAULT.man, x = K.VOICES.find((y) => y.id === id), name = x ? x.name.toLowerCase() : id;
      auto = g ? `Now: ${name} (the reading voice is a ${g === "female" ? "woman's" : "man's"}). ` : `Now: ${name} (a woman's reading voice gets the woman). `;
    }
    const pc = kit.relay && (S.get("where") === "pc" || (opts && opts.pc));
    if (v === "skip") note.textContent = `${name} parts are skipped.`;
    else if (!model) note.textContent = dev.length ? `Said by this device's own voice${(dev.find((x) => "device:" + x.id === v) || dev[0]).online ? ", which needs the internet" : ""}.` : `${name} parts are skipped until this device has a voice for ${name}. ${HOW_TO_ADD}`;
    else if (pc) note.textContent = `${auto}Made on ${CLOUDVOICE.pcName()} with the rest of the reading${opts && opts.pc ? "; on this device when the PC can't be reached" : ""}.`;
    else {
      note.textContent = `${auto}Made on this device.`;
      (async () => {
        try {
          const E = v === "piperzh" ? Z : K, files = E.files({ voice: v === "piperzh" ? "zh_CN-huayan-medium" : v === "auto" ? K.DEFAULT.man : v.slice(9) });
          let need = 0;
          for (const f of files) if (!(await MODELS.has(f.url))) need += f.size || 0;
          note.textContent = auto + (need ? `Made on this device: about ${MB(need)} to download the first time, then it works without internet.` : "Made on this device; already downloaded, works without internet.");
        } catch (e) {}
      })();
    }
    st.demo = demo;
    langDemoLabel(P, st);
    return demo;
  }
  // Only the Other languages row, for an app that shows the rest of the voice settings its own way (Home Link while its
  // Read voice is the chat's voice: opts.pc, made on the PC).
  function langPanel(kit, host, opts) {
    const st = { lang: "zh", demo: null, playing: "" }, P = kit.player, S = kit.settings;
    host.classList.add("vk-panel", "vk-langpanel");
    const box = el("div", "vk-row");
    host.textContent = "";
    host.append(box);
    const draw = () => langBlock(kit, box, opts || {}, st);
    const off = [S.on("change", (keys) => { if (keys.some((k) => k !== "speed")) draw(); }), P.on("state", () => langDemoLabel(P, st)), P.on("end", () => { st.playing = ""; langDemoLabel(P, st); })];
    const ss = globalThis.speechSynthesis;
    if (ss && ss.addEventListener) { const f = () => { if (host.isConnected) draw(); }; ss.addEventListener("voiceschanged", f); off.push(() => ss.removeEventListener("voiceschanged", f)); }
    draw();
    return { refresh: draw, destroy() { for (const f of off) f(); host.textContent = ""; } };
  }

  // ---- The floating mini player: pause / stop / speed (and skip), while a reading is under way -----------------
  function miniPlayer(kit) {
    const P = kit.player, S = kit.settings;
    const root = el("div", "vk-mini");
    root.setAttribute("role", "region"); root.setAttribute("aria-label", "Read aloud");
    root.hidden = true;
    const status = el("div", "vk-mini-status");
    const row = el("div", "vk-mini-row");
    const back = button("⏮", "vk-btn", () => P.skip(-1)); back.setAttribute("aria-label", "Back one piece"); back.title = "Back one piece";
    const pp = button("⏸", "vk-btn main", () => P.toggle()); pp.setAttribute("aria-label", "Pause");
    const stop = button("⏹", "vk-btn", () => P.stop()); stop.setAttribute("aria-label", "Stop"); stop.title = "Stop";
    const fwd = button("⏭", "vk-btn", () => P.skip(1)); fwd.setAttribute("aria-label", "Forward one piece"); fwd.title = "Forward one piece";
    const slower = button("−", "vk-btn small", () => P.setSpeed(S.get("speed") - 0.1)); slower.setAttribute("aria-label", "Slower");
    const val = el("span", "vk-speedval", fmtSpeed(S.get("speed")));
    const faster = button("+", "vk-btn small", () => P.setSpeed(S.get("speed") + 0.1)); faster.setAttribute("aria-label", "Faster");
    row.append(back, pp, stop, fwd, el("span", "vk-sep"), slower, val, faster);
    root.append(status, row);
    (kit.options.miniParent || document.body).append(root);
    const sync = () => {
      const st = P.state;
      root.hidden = st === "idle";
      pp.textContent = st === "paused" ? "▶" : "⏸";
      pp.setAttribute("aria-label", st === "paused" ? "Resume" : "Pause");
      root.dataset.state = st;
    };
    P.on("state", sync);
    P.on("status", (t) => { status.textContent = t; });
    S.on("change", (k) => { if (k.includes("speed")) val.textContent = fmtSpeed(S.get("speed")); });
    sync();
    return { root, destroy() { root.remove(); } };
  }

  // ---- Marking what is read: a page element's text <-> offsets <-> a Range ------------------------------------------
  const BLOCK = new Set(["P", "DIV", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "PRE", "BLOCKQUOTE", "TABLE", "TR", "TD", "TH", "CAPTION", "SECTION", "ARTICLE", "DETAILS", "SUMMARY", "DT", "DD", "HR", "BR", "FIGURE", "FIGCAPTION"]);
  const SKIP = new Set(["SCRIPT", "STYLE", "BUTTON", "SVG", "TEXTAREA", "INPUT", "SELECT", "NOSCRIPT"]);
  // domText(root, { skip(el) }) -> { text, locate(from, to) -> Range | null }. Block elements are separated by a blank
  // line (so each paragraph is a piece); buttons, scripts and anything with class `vk-skip` are left out.
  function domText(root, o) {
    const skipFn = (o && o.skip) || (() => false);
    let text = "";
    const segs = [];             // { node, start, end } for the text nodes
    const sep = (s) => { if (text && !text.endsWith(s)) text += text.endsWith("\n") ? "\n" : s; };
    (function walk(n) {
      if (n.nodeType === 3) {
        const v = n.nodeValue;
        if (!v) return;
        segs.push({ node: n, start: text.length, end: text.length + v.length });
        text += v;
        return;
      }
      if (n.nodeType !== 1) return;
      if (SKIP.has(n.tagName.toUpperCase()) || (n.classList && n.classList.contains("vk-skip")) || n.hidden || n.getAttribute("aria-hidden") === "true" || skipFn(n)) return;
      const block = BLOCK.has(n.tagName);
      if (block) sep("\n\n");
      for (const c of n.childNodes) walk(c);
      if (block) sep("\n\n");
    })(root);
    function at(off, end) {
      let best = null;
      for (const s of segs) {
        if (off >= s.start && off < s.end) return { node: s.node, offset: off - s.start };
        if (off >= s.end) best = { node: s.node, offset: s.end - s.start };
        else if (!end) return { node: s.node, offset: 0 };
      }
      return best;
    }
    return {
      text, segs,
      locate(from, to) {
        const a = at(from, false), b = at(to, true);
        if (!a || !b) return null;
        const r = document.createRange();
        try { r.setStart(a.node, a.offset); r.setEnd(b.node, b.offset); } catch (e) { return null; }
        return r;
      },
    };
  }
  const HL = "vk-reading", HW = "vk-word";
  function mark(range) {
    if (!(globalThis.CSS && CSS.highlights && globalThis.Highlight)) return false;
    if (!range) { CSS.highlights.delete(HL); CSS.highlights.delete(HW); return true; }
    CSS.highlights.set(HL, new Highlight(range));
    return true;
  }
  // The word being heard, inside the piece's mark (the "word" event, with Highlight the word being read on).
  function markWord(range) {
    if (!(globalThis.CSS && CSS.highlights && globalThis.Highlight)) return false;
    if (!range) { CSS.highlights.delete(HW); return true; }
    CSS.highlights.set(HW, new Highlight(range));
    return true;
  }

  globalThis.VKUI = { settingsPanel, langPanel, miniPlayer, domText, mark, markWord, DEMO, SAMPLE };
})();

/* ==== src/listen.js ==== */
// listen.js: typing by voice, the page's side (system-review\voice-system.md, 3.1). The microphone's sound goes to Jon's PC (Home Link's door
// api/live/dictate), grey words come back while he talks and finished sentences at each pause. This file puts nothing into a text and sends nothing: the program does that.
//   const L = VoiceKit.listener({
//     socket: () => WebSocket (or a promise of one),        the program opens the line, with its own pass
//     app: "home-link", lang: () => "en",
//     preview(text, n), commit(text, at, n), command("new line" | "new paragraph", n),        grey words ("" = none) · a finished piece · instead of one
//     state(s, sentence, n),        "off" | "starting" | "loading" | "listening" | "hears" | "ending" | "error"; the sentence: for "error", and while a broken line is mended
//     level(v),                     0 to 1, about 15 times a second
//     onListening(on),              for sound that is not the kit's own; the kit's player is stopped and goes on by itself
//     mic: () => MediaStream        (another microphone; the tests)
//   });
//   L.start() -> its number n · L.stop() -> promise { complete }: true when the last words have come, false after 3 s (they may still come) · L.cancel(): thrown away · L.on
// Nothing is lost in silence: the sound since the last finished piece is kept here until its text is there, and sent again when the line broke. When that is over after half a minute, it
// says about how many seconds of speech could not be written. Nothing runs, and no microphone is open, before start() and after stop().
(function () {
  "use strict";
  const RATE = 16000, WAIT = 3000, LATE = 20000, TRIES = [300, 700, 1500, 3000, 5000, 5000, 5000, 5000, 5000], KEEP = 10 * 60 * RATE;
  // 16 kHz, one channel, 16 bit, 50 ms at a time, whatever the device gives; each output sample is the mean of the input under it (enough of a filter for speech).
  const WORKLET = `registerProcessor("vk-listen", class extends AudioWorkletProcessor {
    constructor() { super(); this.o = new Int16Array(800); this.n = 0; this.s = 0; this.c = 0; this.p = 0; this.e = 0; this.on = true; this.port.onmessage = () => { this.give(); this.on = false; this.port.postMessage({ last: true }); }; }
    give() { if (!this.n) return; const b = this.o.slice(0, this.n); this.port.postMessage({ b: b.buffer, e: Math.sqrt(this.e / this.n) }, [b.buffer]); this.n = 0; this.e = 0; }
    process(i) {
      if (!this.on) return false;
      const x = i[0] && i[0][0]; if (!x) return true;
      const step = ${RATE} / sampleRate;
      for (let k = 0; k < x.length; k++) {
        this.s += x[k]; this.c++; this.p += step;
        if (this.p >= 1 - 1e-9) { this.p -= 1; const v = Math.max(-1, Math.min(1, this.s / this.c)); this.s = 0; this.c = 0; this.e += v * v; this.o[this.n++] = v < 0 ? v * 32768 : v * 32767; if (this.n === 800) this.give(); }
      }
      return true;
    }
  });`;
  const why = (e) => ({ NotAllowedError: "The microphone is not allowed for this page. Allow it in the browser: the sign beside the address.", SecurityError: "The microphone is not allowed for this page.", NotFoundError: "There is no microphone on this device.", NotReadableError: "The microphone is in use by another program." })[e && e.name] || `The microphone could not be opened: ${(e && e.message) || e}`;
  const secs = (n) => { const s = Math.max(1, Math.round(n / RATE)); return s === 1 ? "1 second" : `${s} seconds`; };
  let count = 0;

  function create(o) {
    let cur = null, paused = false; const quiet = new Set();
    const tell = (f, ...a) => { try { if (o[f]) o[f](...a); } catch (e) { setTimeout(() => { throw e; }); } };

    function run() {
      const n = ++count, r = { n, state: "off", done: false };
      let ws = null, stream = null, ctx = null, node = null, src = null, kept = [], base = 0, pos = 0, sent = 0, k = 1, tries = 0, open = false, stopping = false, micOff = null, timer = 0, late = 0, told = "", wait = "", was = 0;
      let finish; r.ended = new Promise((yes) => { finish = yes; });
      const state = (s, msg) => { if (r.done || (stopping && s !== "ending" && s !== "error" && s !== "off")) return; const key = s + (msg || ""); if (key === told) return; told = key; r.state = s; tell("state", s, msg || "", n); };
      const fromPC = (s) => { if (pos) state(s); else wait = s; };        // ("listening" is said when the microphone is open too)
      const level = (e) => { const v = Math.max(0, Math.min(1, (20 * Math.log10(e + 1e-6) + 58) / 46)); tell("level", v); };

      // ---- the sound: kept from the sample where the last finished piece ended
      function add(buf, e) { const a = new Int16Array(buf); kept.push({ at: pos, a, loud: e > 0.012 }); pos += a.length; if (wait) { const s = wait; wait = ""; state(s); } while (kept.length && pos - kept[0].at > KEEP) { base = kept[0].at + kept[0].a.length; kept.shift(); } send(); }
      function drop(to) { base = Math.max(base, Math.min(to, pos)); while (kept.length && kept[0].at + kept[0].a.length <= base) kept.shift(); }
      function send() { if (!open) return; for (const c of kept) { const end = c.at + c.a.length; if (end <= sent) continue; const from = Math.max(0, sent - c.at); ws.send(from ? c.a.slice(from) : c.a); sent = end; } }
      function letGo() { stream && stream.getTracks().forEach((t) => { t.onended = null; t.stop(); }); stream = null; try { src && src.disconnect(); } catch (e) {} try { ctx && ctx.state !== "closed" && ctx.close(); } catch (e) {} ctx = node = src = null; level(0); }

      function over(complete) {
        if (r.done) return; clearTimeout(timer); clearTimeout(late); open = false; letGo(); tell("preview", "", n);
        if (r.state !== "error") state("off"); r.done = true; const w = ws; ws = null; if (w) { w.onclose = w.onmessage = w.onopen = w.onerror = null; try { w.close(); } catch (e) {} }
        if (cur === r) cur = null; resume(); finish({ complete });
      }
      function fail(msg) { const lost = kept.reduce((s, c) => s + (c.loud ? c.a.length : 0), 0); stopping = false; state("error", lost > RATE / 2 ? `${msg} About ${secs(lost)} of what you said could not be written.` : msg); over(false); }

      // ---- the kit's own player is quiet meanwhile
      function hush() { const first = !quiet.size; quiet.add(r); if (!first) return; const P = globalThis.VKPLAY; if (P && P.state === "playing") { try { P.pause(); paused = true; } catch (e) {} } tell("onListening", true); }
      function resume() { if (!quiet.delete(r) || quiet.size) return; const P = globalThis.VKPLAY; if (paused && P && P.state === "paused") { try { P.toggle(); } catch (e) {} } paused = false; tell("onListening", false); }

      // ---- the line
      async function connect() {
        if (r.done) return; let w = null;
        try { w = await o.socket(); } catch (e) { return broken(e && e.message); }
        if (r.done) { try { w.close(); } catch (e) {} return; }
        ws = w; ws.binaryType = "arraybuffer";
        const begin = () => { if (r.done || ws !== w) return; sent = base; open = true; was = Date.now(); w.send(JSON.stringify({ t: "start", n, lang: (typeof o.lang === "function" ? o.lang() : o.lang) || "en", rate: RATE, k, from: base, app: o.app || "" })); send(); if (stopping && !micOff) w.send(JSON.stringify({ t: "stop", n })); };
        w.onmessage = (e) => { if (typeof e.data === "string") { let m = null; try { m = JSON.parse(e.data); } catch (x) { return; } hear(m); } };
        w.onclose = (e) => { if (ws === w) { ws = null; open = false; broken(e && e.reason); } }; w.onerror = () => {};
        if (w.readyState === 1) begin(); else w.onopen = begin;
      }
      let last = "";
      function broken(reason) {
        if (r.done) return; if (open && Date.now() - was > 15000) tries = 0; open = false; if (reason) last = reason;       // (a line that held for a while: the tries begin anew)
        if (tries >= TRIES.length) return fail(last ? String(last).replace(/([^.!?])$/, "$1.") : "Jon's PC cannot be reached.");
        if (!stopping) state("starting", !tries ? "" : was ? "The line to the PC broke. What you say is kept and written when it is back." : "Waiting for Jon's PC. What you say is kept.");
        timer = setTimeout(connect, TRIES[tries++]);
      }
      function hear(m) {
        if (r.done || !m || m.n !== n) return;
        if (m.t === "state") { if (m.at > base) drop(m.at); if (["loading", "listening", "hears"].includes(m.s)) fromPC(m.s); }
        else if (m.t === "part") { if (m.k >= k) tell("preview", String(m.text || ""), n); }
        else if (m.t === "final" || m.t === "command") {
          if (!(m.k >= k)) return;                                        // (already here: it came before the line broke)
          k = m.k + 1; if (Array.isArray(m.at)) drop(m.at[1]); tries = 0; tell("preview", "", n);
          if (m.t === "command") tell("command", m.what, n); else if (m.text) tell("commit", m.text, m.at || [], n);
        }
        else if (m.t === "error") { last = m.msg || last; if (!m.again) return fail(last || "Typing by voice stopped."); const w = ws; ws = null; if (w) { w.onclose = w.onmessage = null; try { w.close(); } catch (e) {} } broken(m.msg); }
        else if (m.t === "end") over(m.why === "stop");
      }

      // ---- the microphone
      async function mic() {
        if (!o.mic && !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return fail("This browser gives no microphone to this page (it needs a secure address).");
        // The sound part gets ready while the browser opens the microphone, not after it: the first word is not lost to it.
        const load = async (c) => { const u = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" })); try { await c.audioWorklet.addModule(u); } finally { URL.revokeObjectURL(u); } return c; };
        let early = null; try { early = new AudioContext({ sampleRate: RATE }); } catch (e) {} const ready = early ? load(early).catch(() => null) : Promise.resolve(null), drop = () => { if (early && early.state !== "closed") early.close().catch(() => {}); };
        let s = null;
        try { s = await (o.mic ? o.mic() : navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })); } catch (e) { drop(); return fail(why(e)); }
        if (r.done || stopping) { drop(); s.getTracks().forEach((t) => t.stop()); return; }
        stream = s; const t = s.getAudioTracks()[0]; if (t) t.onended = () => { if (!r.done && !stopping) { r.stop(); state("error", "The microphone was taken away (a call, or it was pulled out). What you said until then is written."); } };
        try {
          ctx = early; try { if (!ctx) throw 0; src = ctx.createMediaStreamSource(s); if (!(await ready)) throw 0; } catch (e) { drop(); ctx = new AudioContext(); src = ctx.createMediaStreamSource(s); await load(ctx); }      // (a browser that cannot change the rate)
          if (r.done || !ctx) return; if (ctx.state === "suspended") await ctx.resume(); if (r.done || !ctx) return;
          node = new AudioWorkletNode(ctx, "vk-listen", { numberOfInputs: 1, numberOfOutputs: 0 });
          node.port.onmessage = (e) => { if (e.data.last) { if (micOff) micOff(); return; } add(e.data.b, e.data.e); if (!stopping) level(e.data.e); };
          src.connect(node); if (stopping && micOff) node.port.postMessage("stop");
        } catch (e) { fail(why(e)); }
      }

      r.begin = () => { hush(); state("starting"); connect(); mic(); };
      r.stop = () => {
        if (r.done) return Promise.resolve({ complete: true });
        if (!stopping) {
          stopping = true; state("ending");
          const off = new Promise((yes) => { micOff = yes; }); if (node) node.port.postMessage("stop"); else micOff();
          Promise.race([off, new Promise((y) => setTimeout(y, 300))]).then(() => {          // (the last 50 ms are still with the microphone)
            if (r.done) return; micOff = null; letGo(); resume();
            if (!pos) return over(true);                                // he let go before anything was heard
            if (open) ws.send(JSON.stringify({ t: "stop", n })); late = setTimeout(() => fail("The PC did not finish the last words."), LATE);
          });
        }
        return Promise.race([r.ended, new Promise((y) => setTimeout(() => y({ complete: false }), WAIT))]);
      };
      Object.defineProperty(r, "ending", { get: () => stopping });
      r.cancel = () => { if (r.done) return; if (open) { try { ws.send(JSON.stringify({ t: "cancel", n })); } catch (e) {} } over(false); };
      return r;
    }

    return {
      // One start at a time: the one before is ended first (its last words still come, with their own number).
      start() { if (cur) cur.stop(); cur = run(); cur.begin(); return cur.n; },
      stop() { return cur ? cur.stop() : Promise.resolve({ complete: true }); },
      cancel() { if (cur) cur.cancel(); },
      get on() { return !!cur && !cur.ending; }, get state() { return cur ? cur.state : "off"; },
    };
  }
  globalThis.VKLISTEN = { create, RATE };
})();

/* ==== src/kit.js ==== */
// kit.js: VoiceKit, the one object an app uses (README.md has the whole API and how an app wires it up).
//   const kit = VoiceKit.create({ app: "home-link", relay: R });     // relay: the page's relay-client (for Jon's desktop's voice); optional
//   kit.player.play({ text }); kit.player.on("piece", (i, piece) => ...);
//   kit.panel(hostElement);                                           // the voice Settings panel, into your Settings page
//   kit.langPanel(hostElement, { pc });                               // only its Other languages row (a voice for each language)
//   VoiceKit.listener({ socket, preview, commit, ... })               // typing by voice (listen.js); needs no kit
//   kit.settings.get("speed")                                         // saved per app (this browser, localStorage "voice-kit:<app>")
// Creating a kit loads nothing and starts nothing: no voice, no model, no connection, no audio, no element on the page. The
// floating mini player is built at the first Play (options.mini: false turns it off; options.miniParent says where it goes).
(function () {
  const VERSION = "2.6.4";
  // langVoice: the voice for each other language (the core's langChoice; Chinese unset = Automatic, a man's or a woman's voice
  // like the reading voice). Since 2026-12-21 (VOICE-SYSTEM.md): speed is the playback speed (at once, the pitch kept) and
  // pace the voice's own; readAhead (seconds made ahead), wordHighlight (the "word" event), background (one MP3 stream that
  // keeps playing with the screen off, where the browser can), keepAlive (the quiet tone: Android's lock-screen controls),
  // screenAwake (the wake lock while reading), volume.
  const DEFAULTS = { where: "device", engine: "webspeech", voice: "", pcVoice: "", pcChip: "", runOn: "", speed: 1, langVoice: {},
    pace: 1, pauses: 1, readAhead: 300, readAheadUnit: "s", wordHighlight: false, background: true, keepAlive: true, screenAwake: true, volume: 1 };

  function create(options) {
    const o = Object.assign({ app: "app", relay: null, mini: true, miniParent: null }, options);
    const kit = { VERSION, app: o.app, relay: o.relay, options: o };
    kit.settings = VKCORE.Store(o.app, Object.assign({}, DEFAULTS, o.defaults));
    if (o.relay) {                                       // only remembered: Jon's desktop is not contacted before Play
      CLOUDVOICE.setRelay(o.relay);
      if (globalThis.VOICES) VOICES.setRelay(o.relay);
      if (globalThis.BAKED) BAKED.setRelay(o.relay);
      const PK = ENGINE.get("pocket");                   // Pocket TTS: Home Link's voices, made on the PC (engines/pocket.js)
      if (PK && PK.setRelay) PK.setRelay(o.relay);
    }
    kit.player = VKPLAYER.create(kit);
    let mini = null;
    if (o.mini) kit.player.on("state", (s) => { if (s !== "idle" && !mini) mini = kit.mini = VKUI.miniPlayer(kit); });
    kit.panel = (host, opts) => VKUI.settingsPanel(kit, host, opts);
    kit.langPanel = (host, opts) => VKUI.langPanel(kit, host, opts);   // only the Other languages row (opts.pc: the app's reading voice is made on the PC)
    kit.mini = null;
    // The text of a page element as the voice will get it, with a way back to a Range for marking what is read.
    kit.domText = VKUI.domText;
    kit.mark = VKUI.mark;
    kit.markWord = VKUI.markWord;                       // the word being heard (the "word" event)
    kit.destroy = () => { try { kit.player.stop(); } catch (e) {} if (mini) mini.destroy(); };
    return kit;
  }
  globalThis.VoiceKit = { VERSION, create, domText: VKUI.domText, mark: VKUI.mark, markWord: VKUI.markWord, DEFAULTS, log: VOICEKIT_LOG, listener: VKLISTEN.create, pieces: PIECES, engines: ENGINE };
})();
