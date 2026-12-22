/* voice-mic.js 2.6.2: type by voice in every text field (Projects\voice-kit\src\mic-button.js, listen.js) */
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
// mic-button.js: one microphone button for every text field of every program (system-review\voice-system.md, 3.1). Built with listen.js into dist\voice-mic.js, one file of its own: a page needs nothing else.
//   VoiceMic.setup({ relay: R, app: "file-manager", may: () => true, lang: () => "en", on: () => true })
//        relay: the page's relay client. may: may this person type by voice (asked each time)? on: his own switch, when the program has one. From then on the button stands at the right end of the
//        field he is in: textarea, text and search fields. Never in password, number, date and mail fields, nor where data-mic="off" stands; data-mic="on" says yes for another one.
//   const b = VoiceMic.button({ relay, app, may, insert(text), title, socket, mic })         the same button for a place of the program's own (a bar, CodeMirror): b.el, b.stop(), b.on
//        insert(text): put it at the cursor; "\n" and "\n\n" are "new line" and "new paragraph". Without it the text goes into b.field, the field that is asked for with field: () => element.
//   VoiceMic.put(field, text): at the cursor, with a space where one is needed, as one step that Ctrl+Z takes back · VoiceMic.gap(before, text)
// A tap begins and ends it; held down it listens as long as held. The grey words stand in a small card at the field, never in the text; a finished piece goes in at the cursor. Nothing is ever sent
// or searched by itself (a search field hears "input" as if he had typed). Before the first press: no microphone, no connection, nothing loaded.
(function () {
  "use strict";
  const HOLD = 350, doc = document, WORDS = { starting: "Starting…", loading: "Getting ready. You can speak already.", listening: "Speak…", hears: "…", ending: "The last words…" };
  const gap = (before, text) => (before && !/[\s([{"'“‘\-/]$/.test(before) && !/^[\s,.;:!?)\]}…]/.test(text) && !/[\p{Script=Han}、。，！？：；]$/u.test(before) ? " " : "");
  function put(el, text) {
    if (el.isContentEditable) { el.focus({ preventScroll: true }); doc.execCommand("insertText", false, text); return; }
    if (el.tagName === "INPUT") text = text.replace(/\n+/g, " ").replace(/^ $/, ""); if (!text) return;
    const v = el.value, a = el.selectionStart ?? v.length, z = el.selectionEnd ?? a, after = v.slice(z), s = gap(v.slice(0, a), text) + text, tail = after && !/^[\s,.;:!?)\]}…]/.test(after) && !/\s$/.test(text) ? " " : "";
    const root = el.getRootNode(), here = root.activeElement === el; if (!here || !doc.execCommand("insertText", false, s + tail)) { el.setRangeText(s + tail, a, z, "end"); el.dispatchEvent(new Event("input", { bubbles: true, composed: true })); }
    try { el.setSelectionRange(a + s.length, a + s.length); } catch (e) {} if (!after) { el.scrollTop = el.scrollHeight; el.scrollLeft = el.scrollWidth; }
  }
  const CSS = `:host{all:initial;position:fixed;z-index:2147483000;font:14px/1.4 system-ui,"Segoe UI",sans-serif;color-scheme:light dark}:host([own]){position:static;display:inline-block;vertical-align:middle}
button{all:unset;box-sizing:border-box;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;cursor:pointer;color:light-dark(#4a4f63,#c9cde0);background:light-dark(rgba(255,255,255,.86),rgba(40,43,58,.86));touch-action:none;-webkit-tap-highlight-color:transparent;position:relative}
button::after{content:"";position:absolute;inset:-7px}button:hover{background:light-dark(#e9ebf7,#3a3f58)}button:focus-visible{outline:2px solid #6a3df0}svg{width:18px;height:18px;fill:currentColor}
:host([hearing]) .mic{background:#d92d4a;color:#fff;box-shadow:0 0 0 calc(var(--lv,0)*9px) rgba(217,45,74,.28)}
.card{position:fixed;box-sizing:border-box;max-width:min(440px,calc(100vw - 16px));min-width:150px;padding:8px 6px 8px 12px;border-radius:12px;background:light-dark(#fff,#23273a);color:light-dark(#1a1f33,#eceefa);box-shadow:0 0 0 1px light-dark(#dde1ee,#3a4060),0 10px 28px rgba(0,0,0,.24);display:flex;align-items:center;gap:8px}
.card[hidden]{display:none}.card p{all:unset;flex:1;overflow-wrap:anywhere;max-height:7.2em;overflow:auto}.card p.grey{color:light-dark(#6b7280,#a0a8c6)}.card p.bad{color:light-dark(#b3261e,#ffb4ab)}.card button{width:26px;height:26px;background:none;font-size:15px}`;
  const MIC = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14.5a3.5 3.5 0 0 0 3.5-3.5V5.5a3.5 3.5 0 0 0-7 0V11a3.5 3.5 0 0 0 3.5 3.5Zm6-3.5a1 1 0 1 1 2 0 8 8 0 0 1-7 7.94V21a1 1 0 1 1-2 0v-2.06A8 8 0 0 1 4 11a1 1 0 1 1 2 0 6 6 0 0 0 12 0Z"/></svg>`;

  function button(o) {
    const el = doc.createElement("voice-mic"), sr = el.attachShadow({ mode: "open" }), st = doc.createElement("style"), b = doc.createElement("button"), card = doc.createElement("div"), p = doc.createElement("p"), x = doc.createElement("button"); if (!o.float) el.setAttribute("own", "");
    st.textContent = CSS; b.type = x.type = "button"; b.className = "mic"; b.innerHTML = MIC; b.title = o.title || "Type by voice: tap to begin and to end, or hold it while you speak"; b.setAttribute("aria-label", "Type by voice"); b.setAttribute("aria-pressed", "false"); b.tabIndex = o.float ? -1 : 0; card.className = "card"; card.hidden = true; card.setAttribute("role", "status"); x.textContent = "✕"; x.title = "Stop, and leave out what is still grey"; x.setAttribute("aria-label", "Stop listening"); card.append(p, x); sr.append(st, b, card);
    let L = null, s = "off", msg = "", grey = "", T = {}, down = 0, was = false, me;
    const on = () => !["off", "error"].includes(s);
    function draw() {
      el.toggleAttribute("hearing", on()); b.setAttribute("aria-pressed", String(on())); const show = on() || s === "error"; card.hidden = !show; if (show) { p.textContent = msg || grey || WORDS[s] || ""; p.className = s === "error" ? "bad" : !msg && grey ? "grey" : ""; const r = b.getBoundingClientRect(), W = innerWidth, H = innerHeight, c = card.getBoundingClientRect(); card.style.left = Math.max(8, Math.min(r.right - c.width, W - c.width - 8)) + "px"; card.style.top = (r.bottom + 8 + c.height < H ? r.bottom + 8 : Math.max(8, r.top - c.height - 8)) + "px"; p.scrollTop = 1e9; }
      if (o.changed) o.changed(on(), s);
    }
    function begin() {
      if (o.may && !o.may()) { s = "error"; msg = "Typing by voice is not switched on for you. Jon can allow it."; draw(); return; }
      if (!L) L = VKLISTEN.create({ app: o.app || "", lang: o.lang || (() => "en"), mic: o.mic, socket: o.socket || (() => o.relay.ws("home-link", "api/live/dictate")), onListening: o.onListening,
        preview: (t) => { grey = t; draw(); }, commit: (t, at, n) => give(t, n), command: (w, n) => give(w === "new paragraph" ? "\n\n" : "\n", n), level: (v) => el.style.setProperty("--lv", v.toFixed(2)), state: (z, m, n) => { if (n !== me && z === "off") return; s = z; msg = m; if (z === "off" || z === "error") grey = ""; draw(); } });
      const f = o.field ? o.field() : null; me = L.start(); T[me] = f; for (const k of Object.keys(T)) if (k < me - 4) delete T[k];
    }
    const give = (t, n) => { if (o.insert) return o.insert(t); const f = T[n]; if (f && f.isConnected) put(f, t); };
    const stop = () => (L && on() ? L.stop() : Promise.resolve({ complete: true }));
    // A tap begins at once (no first word is lost); let go after a while: it was held, so it ends. The next tap ends it. The field keeps its cursor.
    b.addEventListener("pointerdown", (e) => { if (e.button) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} down = e.timeStamp || 1; was = on(); if (!was) begin(); });
    const up = (e) => { if (!down) return; const held = e.timeStamp - down;      // (the events' own times: opening the microphone may keep the page busy for a moment)
      down = 0; if (was || held > HOLD) stop(); }; b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", (e) => { e.stopPropagation(); if (e.detail === 0) { if (on()) stop(); else begin(); } });       // (from the keyboard)
    x.addEventListener("pointerdown", (e) => e.preventDefault()); x.addEventListener("click", (e) => { e.stopPropagation(); if (on()) L.cancel(); s = "off"; msg = grey = ""; draw(); });
    return { el, stop, begin, draw, get on() { return on(); }, get state() { return s; }, cancel() { if (L) L.cancel(); s = "off"; msg = grey = ""; draw(); } };
  }

  // The button that follows him from field to field.
  let one = null, field = null, opt = null, raf = 0;
  const OK = new Set(["", "text", "search"]);
  function fits(e) {
    if (!e || e.nodeType !== 1) return false; const w = e.closest && e.closest("[data-mic]"), say = w && w.getAttribute("data-mic"); if (say === "off") return false; if (e.readOnly || e.disabled) return false;
    if (e.tagName === "TEXTAREA") return true; if (e.tagName !== "INPUT") return false; if (say === "on") return true; return OK.has((e.getAttribute("type") || "").toLowerCase()) && !/numeric|decimal|tel|email|url/.test(e.inputMode || "") && !/password|email|username|cc-|one-time/.test(e.autocomplete || "") && e.offsetWidth > 130;
  }
  const inside = () => { let e = doc.activeElement; while (e && e.shadowRoot && e.shadowRoot.activeElement) e = e.shadowRoot.activeElement; return e; };
  function place() {
    raf = 0; if (!one || !field) return; const r = field.getBoundingClientRect(); if (!field.isConnected || (!r.width && !r.height)) return leave(true);
    const many = field.tagName === "TEXTAREA" && r.height > 60, rtl = getComputedStyle(field).direction === "rtl", clear = field.type === "search" && field.value ? 24 : 0, bar = many && field.scrollHeight > field.clientHeight ? 16 : 0;
    one.el.style.left = (rtl ? r.left + 5 : r.right - 35 - clear - bar) + "px"; one.el.style.top = (many ? r.bottom - 36 : r.top + r.height / 2 - 15) + "px"; one.el.style.visibility = r.bottom < 0 || r.top > innerHeight ? "hidden" : ""; if (one.on || one.state === "error") one.draw();
  }
  const soon = () => { if (!raf && field) raf = requestAnimationFrame(place); };
  function enter(e) { if (!fits(e) || !opt || (opt.on && !opt.on()) || (opt.may && !opt.may())) return; if (one && one.on && e !== field) one.stop(); field = e; if (!one) one = button(Object.assign({}, opt, { float: true, field: () => field })); const home = e.closest("dialog[open]") || (e.getRootNode().host && e.getRootNode().host.closest("dialog[open]")) || doc.body; if (one.el.parentNode !== home) home.append(one.el); one.el.style.display = ""; place(); }
  function leave(now) { if (!one) return; if (one.on && !now) return; if (one.on) one.stop(); one.el.style.display = "none"; field = null; }
  function setup(o) {
    const first = !opt; opt = o; if (!first) return;
    doc.addEventListener("focusin", () => { const e = inside(); if (e && e.tagName === "VOICE-MIC") return; if (fits(e)) enter(e); else leave(); }, true); doc.addEventListener("focusout", () => setTimeout(() => { const e = inside(); if (!fits(e)) leave(); }, 120), true);
    addEventListener("scroll", soon, true); addEventListener("resize", soon); doc.addEventListener("input", soon, true); if (globalThis.visualViewport) visualViewport.addEventListener("resize", soon); addEventListener("pagehide", () => { if (one && one.on) one.cancel(); }); setInterval(() => { if (field) return soon(); const e = inside(); if (fits(e)) enter(e); }, 700);        // (also when the right to it is known only after he went into the field) const e = inside(); if (fits(e)) enter(e);
  }
  globalThis.VoiceMic = { setup, button, put, gap, get field() { return field; }, get the() { return one; } };
})();
