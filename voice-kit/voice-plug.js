/* voice-plug.js 2.9.0 (Projects\voice-kit\src\plug.js) */
// plug.js: voices for any page with one line (dist\voice-plug.js; README "The plug"). Jon, December 26, 2026: "easy to put it in other projects with the least amount of effort".
//   VoicePlug.open()                       the whole voice workshop (Voice Manager) in a window of its own
//   VoicePlug.read({ root, pick })         click any part of the page and hear it; without pick: every paragraph, heading, table field
//   VoicePlug.meter(host, { min: 900 })    which AIs are in the graphics card and in the memory, in one line; a small button when the window is narrower than min
//   VoicePlug.running()                    the same as a small window
// A program of the site: VoicePlug.setup({ relay: R, app }). The shell does that for every program (three dots: Voices, Read to me, What is running).
// A page of a small server on this PC: local\voice_door.py, two lines there, and a script tag with src="/voice/plug.js" data-read="..." data-meter="...".
// Nothing is asked, loaded or played before somebody clicks; only a meter that is in sight asks every 4 seconds.
(function (root) {
  "use strict";
  if (root.VoicePlug) return;
  const doc = root.document, me = doc.currentScript, SITE = "https://jonnystokes.github.io/cooltools/", O = { relay: null, app: "", door: "/voice/" };
  const keep = { get: (k, d) => { try { return JSON.parse(root.localStorage.getItem("voice-plug:" + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { root.localStorage.setItem("voice-plug:" + k, JSON.stringify(v)); } catch { /* it works without */ } } };
  const h = (tag, props = {}, ...kids) => { const e = doc.createElement(tag); for (const [k, v] of Object.entries(props)) if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k in e && k !== "list") e[k] = v; else e.setAttribute(k, v); e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false)); return e; };
  const PATH = { ear: "M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12", pause: "M8 5v14M16 5v14", play: "M8 5l11 7-11 7z", stop: "M7 7h10v10H7z", next: "M6 5l9 7-9 7zM18 5v14", x: "M6 6l12 12M18 6L6 18", chip: "M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4" };
  const icon = (k) => { const s = doc.createElementNS("http://www.w3.org/2000/svg", "svg"), p = doc.createElementNS("http://www.w3.org/2000/svg", "path"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", PATH[k]); s.append(p); return s; };

  // ---- where the voices are: Jon's PC, through the relay client, or through the little door of a local server
  async function ask(svc, path, opt = {}) {
    let r;
    try {
      if (O.relay) r = await O.relay.fetch(svc, path, { timeout: 60000, ...opt });
      else r = await root.fetch(O.door + (svc === "voice" ? path : "work"), { ...opt, headers: { ...(opt.headers || {}), "X-Voice": "1" } });
    } catch { throw new Error("Jon's PC does not answer."); }
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "The voices do not answer.");
    return r;
  }
  async function speak(text, voice) {
    const d = await (await ask("voice", "line", { method: "POST", headers: { "Content-Type": "text/plain", Accept: "application/json" }, body: `say ${voice} "${text.replace(/["\n\r]+/g, " ")}"` })).json();
    if (!d.sound) throw new Error(d.text || "The PC sent no sound.");
    return root.URL.createObjectURL(await (await ask("voice", "sound/" + d.sound.split("/").map(encodeURIComponent).join("/"))).blob());
  }

  // ---- the voice workshop
  function open() {
    const w = Math.min(1280, root.screen.availWidth - 60), t = Math.min(900, root.screen.availHeight - 60), at = SITE + "voice-manager/";
    if (root.screen.availWidth < 800) return root.open(at, "voices");
    const p = root.open(at, "voices", `popup,width=${w},height=${t},left=${Math.max(0, root.screen.availWidth - w - 30)},top=30`); if (p) p.focus(); return p;
  }

  // ---- what is read: the words of a part, line by line, each with its place on the page
  const NOT = "button,select,textarea,input,label,audio,video,svg,script,style,noscript,summary,[aria-hidden=true],[data-noread],voice-plug", HANDS = "button,a,select,textarea,input,label,summary,audio,video,[contenteditable],[role=button],[data-noread],voice-plug";
  const EACH = "p,li,h1,h2,h3,h4,h5,dt,dd,blockquote,td,th,pre,figcaption,caption";
  const tidy = (s) => s.replace(/(?:\bnumber )?#(\d+)/gi, "number $1").replace(/(\d) ?GB\b/g, "$1 gigabytes").replace(/(\d) ?MB\b/g, "$1 megabytes").replace(/(\d) ?x ?(?=\d)/g, "$1 by ").replace(/[·•|→]/g, ", ").replace(/[\p{Extended_Pictographic}✓✗★☆▶■×]/gu, " ").replace(/\s+/g, " ").replace(/\s+([,.;:!?])/g, "$1").trim();
  function lines(el) {
    const out = []; let cur = null;
    const end = () => { if (cur) { const t = tidy(cur.t); if (/[\p{L}\p{N}]/u.test(t)) out.push({ text: /[.!?:;,…"”']$/.test(t) ? t : t + ".", range: cur.r }); cur = null; } };
    const add = (n, t) => { if (!t.trim()) { if (cur) cur.t += " "; return; } if (!cur) { cur = { t: "", r: doc.createRange() }; cur.r.setStartBefore(n); } cur.t += t; cur.r.setEndAfter(n); };
    (function walk(e) {
      if (e.dataset && e.dataset.say !== undefined) { end(); add(e, e.dataset.say || " "); return end(); }
      for (const n of e.childNodes) {
        if (n.nodeType === 3) add(n, n.data);
        else if (n.nodeType === 1 && !n.matches(NOT) && !n.hidden) {
          if (n.tagName === "BR") { end(); continue; }
          const d = root.getComputedStyle(n), own = !d.display.startsWith("inline") || d.display === "inline-block" || /flex|grid/.test(root.getComputedStyle(e).display);
          if (d.display === "none" || d.visibility === "hidden") continue;
          if (own) end(); walk(n); if (own) end();
        }
      }
    })(el); end(); return out;
  }
  // 300 characters at most for one breath of the voice: short lines together, long ones cut where a sentence ends
  function pieces(L) {
    const out = []; let p = null;
    for (const l of L) for (const s of l.text.length > 300 ? l.text.match(/[^.!?;]{1,280}(?:[.!?;]+["”']?|\s|$)/g) || [l.text] : [l.text]) {
      if (!p || p.text.length + s.length > (out.length < 2 ? 140 : 300)) out.push(p = { text: "", ranges: [] });
      p.text += (p.text ? " " : "") + s.trim(); if (!p.ranges.includes(l.range)) p.ranges.push(l.range);
    }
    return out;
  }

  // ---- the reader
  const R = { on: null, state: "idle", run: 0, parts: [], at: 0, voice: keep.get("voice", "kokoro:af_heart"), speed: keep.get("speed", 1), why: "" }, sound = new root.Audio(); sound.preload = "auto";
  const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
  const radio = root.BroadcastChannel ? new root.BroadcastChannel("voice-plug") : null; if (radio) radio.onmessage = (e) => { if (e.data === "starts") stop(); };      // two pages never talk at the same time
  doc.addEventListener("play", (e) => { if (e.target !== sound && R.state === "playing") pause(); }, true);
  const light = (rs) => { try { const H = root.CSS.highlights; if (!H) return; if (rs && rs.length) H.set("voice-plug", new root.Highlight(...rs)); else H.delete("voice-plug"); } catch { /* an old browser */ } };
  const parts = () => { const o = R.on || {}, all = [...(o.root || doc.body).querySelectorAll(o.pick || EACH)].filter((e) => e.getClientRects().length && !e.closest("voice-plug")); return all.filter((e) => !all.some((x) => x !== e && x.contains(e)) && lines(e).length); };
  function stop() { R.run++; sound.pause(); R.state = "idle"; R.why = ""; mark(null); light(null); draw(); }
  function pause() { if (R.state !== "playing") return; sound.pause(); R.state = "paused"; draw(); }
  function mark(e) { for (const x of doc.querySelectorAll("[data-vp-now]")) x.removeAttribute("data-vp-now"); if (e) e.setAttribute("data-vp-now", ""); }
  const heard = () => new Promise((ok, no) => { sound.onended = ok; sound.onerror = () => no(new Error("This sound cannot be played.")); });
  async function start(list, at = 0) {
    stop(); const run = ++R.run; if (radio) radio.postMessage("starts");
    R.parts = list; R.state = "loading"; draw(); sound.src = SILENT; sound.play().catch(() => {});      // (inside the click: later ones may then start by themselves)
    try {
      for (R.at = at; R.at < list.length; R.at++) {
        const el = list[R.at], P = pieces(lines(el)), made = [], make = (i) => { if (i < P.length && !made[i]) { made[i] = speak(P[i].text, R.voice); made[i].catch(() => {}); } return made[i]; };
        mark(el); if (el.scrollIntoView && at !== R.at) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
        for (let i = 0; i < P.length; i++) {
          if (i) R.state = R.state === "paused" ? "paused" : "playing"; make(i); make(i + 1); const u = await made[i]; if (run !== R.run) return;
          while (R.state === "paused") { await new Promise((f) => setTimeout(f, 80)); if (run !== R.run) return; }
          light(P[i].ranges); sound.src = u; sound.playbackRate = R.speed; sound.preservesPitch = true; const over = heard(); await sound.play(); if (run !== R.run) return; R.state = "playing"; draw(); await over; root.URL.revokeObjectURL(u); if (run !== R.run) return;
        }
      }
      stop();
    } catch (e) { if (run !== R.run) return; stop(); R.why = e.message; draw(); }
  }
  const toggle = () => { if (R.state === "playing") return pause(); if (R.state === "paused") { R.state = "playing"; if (sound.currentTime && !sound.ended) sound.play().catch(() => {}); return draw(); } if (R.state === "idle") start(parts()); };
  function next() { const L = R.parts.length > 1 ? R.parts : parts(), i = L.indexOf(R.parts[R.at]); const n = L[i + 1]; if (n) { start(R.parts.length > 1 ? L : [n], R.parts.length > 1 ? i + 1 : 0); n.scrollIntoView({ block: "nearest", behavior: "smooth" }); } else stop(); }
  const partOf = (t) => { if (!R.on || !t || !t.closest || t.closest(HANDS)) return null; const e = t.closest(R.on.pick || EACH); return e && (R.on.root || doc.body).contains(e) ? e : null; };
  function clicked(e) {
    if (e.button || e.defaultPrevented) return; const s = root.getSelection(); if (s && !s.isCollapsed) return; const p = partOf(e.target); if (!p || !lines(p).length) return;
    if (R.on.grab) { e.preventDefault(); e.stopPropagation(); }
    if (p.hasAttribute("data-vp-now") && R.state !== "idle") return stop(); start([p]);
  }
  let over = null; const hover = (e) => { const p = partOf(e.target); if (p === over) return; if (over) over.removeAttribute("data-vp-over"); over = p; if (p) p.setAttribute("data-vp-over", ""); };
  function read(o = {}) {
    if (R.on) unread(); R.on = { root: null, pick: "", ...o }; look();
    doc.addEventListener("click", clicked, !!R.on.grab); doc.addEventListener("mouseover", hover); show(); return { off: unread, stop };
  }
  function unread() { if (!R.on) return; stop(); doc.removeEventListener("click", clicked, !!R.on.grab); doc.removeEventListener("mouseover", hover); if (over) over.removeAttribute("data-vp-over"); over = null; R.on = null; if (bar) { bar.remove(); bar = null; } }
  // what a page needs to show it: the part under the mouse, the part that is read, the line that is read
  function look() { if (doc.getElementById("voice-plug-look")) return; const s = h("style", { id: "voice-plug-look" }); s.textContent = `[data-vp-over]{outline:2px dashed color-mix(in srgb,#4f8dff 55%,transparent);outline-offset:4px;border-radius:6px;cursor:pointer}[data-vp-now]{outline:2px solid #4f8dff;outline-offset:4px;border-radius:6px}::highlight(voice-plug){background-color:color-mix(in srgb,#4f8dff 34%,transparent)}@media print{[data-vp-now]{outline:0}}`; doc.head.append(s); }

  // ---- its small bar, apart from the page's own looks
  const CSS = `:host{all:initial;color-scheme:inherit}*{box-sizing:border-box}.b,.m,.pop{font:15px/1.35 "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;color:light-dark(#141a2e,#e9edfb)}
  .b{position:fixed;right:18px;bottom:18px;z-index:2147483000;display:flex;gap:6px;align-items:center;max-width:calc(100vw - 24px);padding:7px;border-radius:18px;background:light-dark(#fff,#18213d);border:1px solid light-dark(#cbd4e8,#36447a);box-shadow:0 8px 30px #0006}
  button,select{font:inherit;color:inherit;min-height:42px;border-radius:12px;border:1px solid light-dark(#cbd4e8,#36447a);background:light-dark(#f3f6fc,#202b50);cursor:pointer;padding:0 12px}button{display:inline-flex;align-items:center;gap:7px;white-space:nowrap}button:hover,select:hover{border-color:#4f8dff}:focus-visible{outline:3px solid #ffc93c;outline-offset:2px}
  .i{padding:0;width:42px;justify-content:center}svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round;stroke-linecap:round;flex:none}select{max-width:150px;padding:0 6px}option{background:light-dark(#fff,#18213d);color:inherit}.why{color:light-dark(#b3261e,#ff9a92);max-width:300px;padding:0 6px}.go{background:#2f6df0;border-color:transparent;color:#fff}
  @media(max-width:700px){.b{left:12px;right:12px;bottom:12px;flex-wrap:wrap;justify-content:center}.b.small{left:auto}}@media print{.b{display:none}}
  .m{display:inline-flex;align-items:center;gap:12px;min-height:40px;padding:3px 11px;border-radius:12px;font-size:14px;white-space:nowrap}.m .g{display:grid;grid-template-columns:auto auto;gap:1px 8px;text-align:left}.m .g span:nth-child(2){text-align:right;font-variant-numeric:tabular-nums;font-weight:650}.t{grid-column:1/-1;display:flex;width:104px;height:7px;border-radius:4px;overflow:hidden;background:light-dark(#d3dbec,#33406e)}.t i{height:100%}.m .who{max-width:190px;overflow:hidden;text-overflow:ellipsis}.m.tight .g,.m.tight .who,.m.mid .who{display:none}
  .chat{background:#4f8dff}.voice{background:#2fbf82}.picture{background:#f09a34}.other{background:light-dark(#8f9ab8,#8792b5)}
  .pop{position:fixed;inset:auto;margin:0;z-index:2147483001;width:min(430px,calc(100vw - 20px));max-height:min(620px,calc(100vh - 20px));overflow:auto;padding:15px 17px;border-radius:16px;background:light-dark(#fff,#18213d);border:1px solid light-dark(#cbd4e8,#36447a);box-shadow:0 14px 50px #0008}.pop .g{display:grid;grid-template-columns:1fr auto;gap:3px 10px;margin:0 0 11px}.pop .t{width:100%;height:12px;border-radius:6px}.pop b{font-weight:650}.dim{color:light-dark(#56617f,#a3b0d4);font-size:14px}
  .ai{display:grid;grid-template-columns:12px 1fr auto;gap:0 10px;align-items:baseline;padding:8px 0;border-top:1px solid light-dark(#dde4f2,#2c3866)}.ai i{width:11px;height:11px;border-radius:50%}.ai .dim{grid-column:2/-1}.head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:17px}`;
  const shell = (...kids) => { const e = h("voice-plug"), s = e.attachShadow({ mode: "open" }), st = doc.createElement("style"); st.textContent = CSS; s.append(st, ...kids); return e; };
  let bar = null, names = null;
  async function voices() { if (names) return; names = []; try { names = (await (await ask("voice", "narrators")).json()).narrators.map((n) => [n.voice, n.name]); } catch { names = null; return; } draw(); }
  function show() { bar = shell(h("div", { className: "b small", role: "group", "aria-label": "Read aloud" })); doc.body.append(bar); draw(); }
  function draw() {
    if (!bar) return; const b = bar.shadowRoot.querySelector(".b"), busy = R.state !== "idle", big = busy || !!R.why, had = bar.shadowRoot.activeElement && bar.shadowRoot.activeElement.dataset.k; b.classList.toggle("small", !big);
    const btn = (k, ic, say, run, words) => h("button", { className: words ? "go" : "i", type: "button", title: say, "aria-label": say, "data-k": k, onclick: run }, icon(ic), words || null);
    if (!big) b.replaceChildren(btn("main", "ear", "Read this page to me. Or click any part of it.", toggle, "Read to me"), R.on && R.on.grab ? btn("x", "x", "Leave the reading", unread) : "");
    else {
      const L = [...(names || [])]; if (!L.some((x) => x[0] === "kokoro:af_heart")) L.unshift(["kokoro:af_heart", "Heart"]); if (!L.some((x) => x[0] === R.voice)) L.unshift([R.voice, R.voice]);
      const vs = h("select", { "aria-label": "Voice", title: "Voice", "data-k": "voice", onchange: (e) => { R.voice = e.target.value; keep.set("voice", R.voice); if (R.state !== "idle") start(R.parts, R.at); } }, L.map(([v, n]) => h("option", { value: v, selected: v === R.voice }, n)));
      const sp = h("select", { "aria-label": "Speed", title: "Speed", "data-k": "speed", onchange: (e) => { R.speed = sound.playbackRate = +e.target.value; keep.set("speed", R.speed); } }, [0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2].map((s) => h("option", { value: s, selected: s === R.speed }, s + "×")));
      b.replaceChildren(...[busy ? btn("main", R.state === "playing" ? "pause" : R.state === "paused" ? "play" : "ear", R.state === "playing" ? "Pause" : R.state === "paused" ? "Go on" : "The voice is coming", R.state === "loading" ? () => {} : toggle) : btn("main", "ear", "Read this page to me", toggle, "Read to me"),
        busy && btn("stop", "stop", "Stop", stop), busy && btn("next", "next", "The next part", next), R.state === "loading" ? h("span", { className: "dim", role: "status" }, "The voice is coming…") : "", R.why ? h("span", { className: "why", role: "alert" }, R.why) : "", vs, sp, btn("open", "ear", "Open the voice workshop", open, "Voices"), R.on && R.on.grab ? btn("x", "x", "Leave the reading", unread) : ""].filter(Boolean)); voices();
    }
    if (had) { const e = bar.shadowRoot.querySelector(`[data-k="${had}"]`) || bar.shadowRoot.querySelector("[data-k=main]"); if (e) e.focus(); }
  }

  // ---- what is running: the graphics card, the memory, the processor, and which AI holds how much of them
  const GROUP = { voice: "voice", listen: "voice", chat: "chat", test: "chat", director: "chat", translate: "chat", search: "chat", picture: "picture", clip: "picture", enlarge: "picture" }, GB = (b, d) => (b / 2 ** 30).toFixed(d ?? (b < 10 * 2 ** 30 ? 1 : 0)), WORD = { works: "at work", loading: "loading", waits: "waits", idle: "waits for work", unknown: "" };
  let last = null; const work = async () => (last = await (await ask("home-link", "api/work")).json());
  function split(d, key, used) { const s = { chat: 0, voice: 0, picture: 0 }; for (const w of d.work || []) { const g = GROUP[w.kind]; if (g) s[g] += w[key] || 0; } const sum = s.chat + s.voice + s.picture, k = sum > used ? used / sum : 1; for (const g in s) s[g] *= k; return { ...s, other: Math.max(0, used - sum) }; }
  const barOf = (d, key, used, total) => h("span", { className: "t" }, Object.entries(split(d, key, used)).filter(([, v]) => v / total > 0.004).map(([g, v]) => { const i = h("i", { className: g }); i.style.width = 100 * v / total + "%"; return i; }));
  const label = (w) => (w.num ? `#${w.num} ` : "") + String(w.name || "An AI").replace(/^#\d+ /, "");
  const stand = (d) => { const p = d.pc || {}; return [p.card_total && ["Graphics card", "vram", p.card_used, p.card_total, p.card_busy], p.ram_total && ["Memory", "ram", p.ram_used, p.ram_total, null]].filter(Boolean); };
  function pop(d) {
    const p = d.pc || {}, L = (d.work || []).slice(0, 12);
    return [stand(d).map(([n, k, u, t]) => h("div", { className: "g" }, h("b", {}, n), h("span", {}, `${GB(u)} of ${GB(t, 0)} GB`), barOf(d, k, u, t))), h("p", { className: "dim", style: "margin:0 0 10px" }, `Processor ${Math.round(p.cpu || 0)}%, graphics card ${Math.round(p.card_busy || 0)}% busy${p.card_temp ? `, ${p.card_temp} °C` : ""}`),
      L.length ? L.map((w) => h("div", { className: "ai" }, h("i", { className: GROUP[w.kind] || "other" }), h("b", {}, label(w)), h("span", { className: "dim" }, [w.vram && GB(w.vram) + " GB card", w.ram && GB(w.ram) + " GB memory"].filter(Boolean).join(", ")), h("span", { className: "dim" }, [w.doing || WORD[w.state], w.speed].filter(Boolean).join(", ")))) : h("p", { className: "dim", style: "margin:0" }, "No AI is loaded now. What is used belongs to Windows and your other programs."),
      h("p", { className: "dim", style: "margin:11px 0 0" }, ["chat", "voice", "picture", "other"].map((g, n) => { const i = h("i", { className: g, style: "display:inline-block;width:11px;height:11px;border-radius:50%;margin:0 5px 0 " + (n ? "13px" : "0") }); return h("span", { style: "white-space:nowrap" }, i, ["Chat", "Voices", "Pictures", "Everything else"][n]); }))].flat(2);
  }
  let card = null, eye = 0; const shut = () => { if (card) card.remove(); card = null; root.clearInterval(eye); doc.removeEventListener("pointerdown", away, true); doc.removeEventListener("keydown", esc, true); }, away = (e) => { const t = e.composedPath(); if (card && !t.includes(card) && !t.some((x) => x.dataset && x.dataset.k === "meter")) shut(); }, esc = (e) => { if (e.key === "Escape" && card) { e.stopPropagation(); shut(); } };
  function running(anchor) {
    if (card) return shut(); const box = h("div", { className: "pop", role: "dialog", "aria-label": "What is running" }), body = h("div"), fill = (d) => body.replaceChildren(...pop(d));
    box.append(h("div", { className: "head" }, h("b", {}, "What is running"), h("button", { className: "i", type: "button", "aria-label": "Close", onclick: shut }, icon("x"))), body); card = shell(box); doc.body.append(card);
    const r = anchor && anchor.getBoundingClientRect(), w = box.offsetWidth; box.style.top = (r ? r.bottom + 8 : 70) + "px"; box.style.left = Math.max(10, Math.min(root.innerWidth - w - 10, r ? r.right - w : root.innerWidth - w - 14)) + "px";
    const go = () => work().then(fill).catch((e) => { body.replaceChildren(h("p", { className: "dim" }, e.message)); }); if (last) fill(last); else body.append(h("p", { className: "dim" }, "Looking…")); go(); eye = root.setInterval(() => { if (!doc.hidden) go(); }, 3000);
    doc.addEventListener("pointerdown", away, true); doc.addEventListener("keydown", esc, true); box.querySelector("button").focus({ preventScroll: true });
  }
  function meter(host, o = {}) {
    if (!host) return null; const b = h("button", { className: "m", type: "button", "data-k": "meter", title: "What is running", "aria-label": "What is running: graphics card and memory", onclick: () => running(b) }, icon("chip")), e = shell(b); e.style.display = "inline-flex"; e.hidden = true; host.append(e);
    const fit = () => { b.classList.toggle("tight", root.innerWidth < (o.min || 900)); b.classList.toggle("mid", root.innerWidth < (o.name || 0)); }; fit(); root.addEventListener("resize", fit);
    const paint = (d) => {
      const S = stand(d); if (!S.length) return; const L = (d.work || []).filter((w) => GROUP[w.kind]);
      b.replaceChildren(icon("chip"), ...S.map(([n, k, u, t]) => h("span", { className: "g" }, h("span", {}, n === "Memory" ? "RAM" : "Card"), h("span", {}, `${GB(u)}/${GB(t, 0)} GB`), barOf(d, k, u, t))), h("span", { className: "g" }, h("span", {}, "CPU"), h("span", {}, Math.round((d.pc || {}).cpu || 0) + "%"), h("span", { className: "t", style: "width:52px" }, (() => { const i = h("i", { className: "other" }); i.style.width = ((d.pc || {}).cpu || 0) + "%"; return i; })())),
        h("span", { className: "who" }, L.length ? label(L[0]) + (L.length > 1 ? ` and ${L.length - 1} more` : "") : "No AI loaded")); e.style.display = "inline-flex"; e.hidden = false; b.title = "What is running";
    };
    let quiet = 0; const go = async () => { if (!e.isConnected) return root.clearInterval(t); if (doc.hidden || quiet-- > 0) return; try { paint(await work()); } catch { quiet = 7; e.style.display = "none"; } }, t = root.setInterval(go, 4000); e.style.display = "none"; go(); return { off: () => { root.clearInterval(t); root.removeEventListener("resize", fit); e.remove(); } };
  }

  root.VoicePlug = { version: "2.9.0", setup: (o) => Object.assign(O, o), open, read, unread, stop, running, meter, get reading() { return !!R.on; }, get state() { return R.state; }, _: { lines, pieces, R } };
  // a page that only has the script tag
  const D = me && me.dataset; if (D && (D.read !== undefined || D.meter !== undefined)) { const go = () => { if (D.read !== undefined) read({ pick: D.read }); if (D.meter) meter(doc.querySelector(D.meter), { min: +D.min || 900 }); }; if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", go); else go(); }
})(globalThis);
