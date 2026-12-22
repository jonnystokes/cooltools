// The choices for notifications: one file for Home Link and for Settings (Jon, 2026-12-22: "mute here", "mute everywhere", the same in both places). It is built into Home Link's page and
// published beside it (home-link/notify-panel.js) for other programs. What is chosen is kept on the PC (api/notify, server\notify.py), so every device shows the same at once.
//   const N = NotifyPanel.make({ call: (json) => R.call("home-link", "api/notify", json ? { method: "POST", json } : {}), changed: () => redraw(), sound: (kind) => play })
//   await N.load();   N.rows() and N.advanced(): rows for Shell.setup({ settings }) (app-kit\SHELL.md);   N.view(): the same as an element, for a page without the shell
//   N.watch(element): asks again every 10 seconds while the element is in view (a page without Home Link's live connection);   N.take(data): something newer came in another way
"use strict";
const NotifyPanel = {
  // its looks come with it; the colours are the page's own (--line, --accent, --soft) or the shell's
  CSS: `.np, .np-list, .np-table { --np-line: var(--line, var(--shell-line, #8884)); --np-accent: var(--accent, var(--shell-accent, #3b82f6)); --np-soft: var(--soft, var(--shell-muted, #888)); }
.np { display: flex; flex-direction: column; } .np details { margin-top: 6px; } .np summary { cursor: pointer; padding: 8px 0; font-weight: 600; } .np-row { display: flex; align-items: center; gap: 6px 12px; flex-wrap: wrap; min-height: 46px; padding: 5px 0; border-bottom: 1px solid var(--np-line); } .np-grow { flex: 1 1 170px; min-width: 0; } .np-tall { align-items: flex-start; } .np-tall > :last-child { flex: 1 1 100%; }
.np-sub { color: var(--np-soft); font-size: 13px; } .np-grow > .np-sub { display: block; } .np-list .np-grow > .np-sub { display: inline; } .np-switch { all: unset; box-sizing: border-box; flex: none; width: 46px; height: 27px; border-radius: 14px; background: #8886; position: relative; cursor: pointer; transition: background .15s; } .np-switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 21px; height: 21px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px #0006; transition: left .15s; }
.np-switch[aria-checked=true] { background: var(--np-accent); } .np-switch[aria-checked=true]::after { left: 22px; } .np-switch:focus-visible { outline: 2px solid var(--np-accent); outline-offset: 2px; } .np-choice { display: inline-flex; flex-wrap: wrap; border: 1px solid var(--np-line); border-radius: 10px; overflow: hidden; } .np-choice button { all: unset; padding: 8px 13px; min-height: 24px; cursor: pointer; font-size: 14px; } .np-choice button.on { background: var(--np-accent); color: #fff; } .np-choice button:focus-visible { outline: 2px solid var(--np-accent); outline-offset: -3px; }
.np-table { display: grid; grid-template-columns: auto auto 1fr auto; gap: 6px 12px; align-items: center; } .np-head { grid-column: 1 / -1; font-weight: 600; margin-top: 8px; } .np-table input, .np-list input { width: 19px; height: 19px; accent-color: var(--np-accent); } .np-play { all: unset; cursor: pointer; padding: 6px; } .np-back { grid-column: 1 / -1; justify-self: start; all: unset; cursor: pointer; color: var(--np-accent); padding: 8px 0; }`,
  make(o) {
    if (!document.getElementById("np-css")) { const s = document.createElement("style"); s.id = "np-css"; s.textContent = NotifyPanel.CSS; document.head.prepend(s); }
    const N = { d: null, why: "", _t: 0 }, same = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("home-link-notify") : null, el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const tell = () => { if (o.changed) o.changed(N.d); for (const v of N._views || []) v(); };
    N.take = (d, from) => { if (!d || typeof d !== "object") return; const key = JSON.stringify(d); if (N._key === key) return; N._key = key; N.d = d; N.why = ""; if (same && !from) same.postMessage(1); tell(); };
    if (same) same.onmessage = () => N.load(true);   // another tab of this browser changed something
    N.load = async (from) => { const r = await o.call(); if (r && r.ok) N.take(r.data, from); else { N.why = (r && r.why) || "Home Link did not answer."; tell(); } return !!(r && r.ok); };
    N.set = async (b) => { const r = await o.call(b); if (r && r.ok) { const n = r.data.missed; delete r.data.missed; N.take(r.data); if (n && o.say) o.say(n === 1 ? "One came in while it was muted. It is in the list." : `${n} came in while it was muted. They are in the list.`); } else if (o.say) o.say((r && r.why) || "Home Link did not answer.", true); return !!(r && r.ok); };
    // ---- mute
    // Is this browser on that PC itself? The same graphics card and as many threads: then "here" means its pop-ups and sounds too
    N.pc = () => {
      if (N._pc != null || !N.d) return !!N._pc; const p = N.d.pc_has || {}; if (!p.gpu) return false; N._pc = false;
      try { const g = document.createElement("canvas").getContext("webgl"), x = g && g.getExtension("WEBGL_debug_renderer_info"), r = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ""; N._pc = r.includes(p.gpu.replace(/^NVIDIA /, "")) && navigator.hardwareConcurrency === p.threads; const l = g && g.getExtension("WEBGL_lose_context"); if (l) l.loseContext(); } catch (e) {}
      return N._pc;
    };
    const on = (k) => { const v = k && N.d && N.d.mute[k]; return !!v && (v === true || v > Date.now() / 1000); };
    N.here = () => (N.d ? N.d.here : ""); N.muted = () => (on("all") ? "everywhere" : on(N.here()) ? "here" : "");
    N.mute = (dev, yes, minutes) => N.set({ mute: { device: dev, on: yes, minutes: minutes || 0, pc: dev === "here" && N.pc() } }); N.is = (dev) => on(dev === "here" ? N.here() : dev);
    N.until = (dev) => { const v = N.d && N.d.mute[dev === "here" ? N.here() : dev]; return v && v !== true && v > Date.now() / 1000 ? "until " + new Date(v * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : ""; };
    const phone = () => /Android|iPhone|iPad/.test(navigator.userAgent), me = () => (phone() ? "This phone" : N.pc() ? "This PC: this browser, its pop-ups and sounds" : "This browser");
    N.names = () => (N.d ? N.d.devices : []).map((x) => ({ ...x, text: x.id === "pc" ? "This PC: pop-ups and sounds" : x.name + (x.id === N.here() ? " (this one)" : ""), when: x.id === "pc" ? "" : x.used || x.poll ? new Date(1000 * Math.max(x.used, x.poll)).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "" }));
    // ---- the rows (the kinds of app-kit\SHELL.md)
    const sw = (label, help, get, set, more) => ({ kind: "switch", label, help, get, set, ...(more || {}) });
    N.rows = () => (!N.d ? [{ kind: "note", text: N.why || "Asking Home Link…" }] : [
      sw("Mute here", me() + (N.until("here") ? ", " + N.until("here") : ""), () => N.is("here"), (v) => N.mute("here", v)),
      sw("Mute everywhere", "All your devices" + (N.until("all") ? ", " + N.until("all") : ""), () => N.is("all"), (v) => N.mute("all", v)),
      { kind: "choice", label: "Tell me about", options: [["needs", "What needs me"], ["done", "Longer work too"], ["all", "Everything"]], get: () => N.d.about, set: (v) => N.set({ about: v }), def: "done" },
      { kind: "choice", label: "Where", options: [["auto", "Where I am"], ["pc", "PC"], ["phone", "Phone"], ["both", "Both"]], get: () => N.d.where, set: (v) => N.set({ where: v }), def: "auto" },
      sw("With sound", "", () => N.d.sound, (v) => N.set({ sound: v }), { def: true }),
      sw("Mute messages for you", "What an AI or a person sends you on purpose." + (N.d.warnings === false ? "" : " Password warnings still come"), () => !!N.d.messages_mute.all, (v) => N.set({ messages_mute: { device: "all", on: v } })),
    ]);
    N.advanced = () => (!N.d ? [] : [
      { kind: "amount", label: "Longer work is", min: 0, max: 30, step: 1, unit: "minutes or more", get: () => N.d.longer, set: (v) => N.set({ longer: v }), def: 2 },
      { kind: "choice", label: "Keep the list for", options: [["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["365", "1 year"]], get: () => String(N.d.keep_days), set: (v) => N.set({ keep_days: +v }), def: "30" },
      sw("Password warnings come through a mute", "Somebody is guessing at a password", () => N.d.warnings !== false, (v) => N.set({ warnings: v }), { def: true }),
      { kind: "custom", label: "Your devices", el: N.devices(), css: NotifyPanel.CSS }, { kind: "custom", label: "Each kind", el: N.table(), css: NotifyPanel.CSS },   // css: the shell's rows stand where a page's styles do not reach
      ...(N.d.popups_off ? [{ kind: "note", text: "Windows itself shows no pop-ups on that PC (its notifications are switched off): only the sound comes." }] : []),
    ]);
    const tick = (yes, label, fn) => { const c = el("input"); c.type = "checkbox"; c.checked = !!yes; c.setAttribute("aria-label", label); c.onchange = () => fn(c.checked); return c; };
    N.devices = () => { const b = el("div", "np-list"); for (const x of N.names()) { const r = el("label", "np-row"), t = el("span", "np-grow", x.text); if (x.when) t.append(el("small", "np-sub", " " + x.when)); r.append(t, el("small", "np-sub", "muted"), tick(on(x.id), "Muted: " + x.text, (v) => N.mute(x.id, v))); b.append(r); } return b; };
    // every kind with Send and Sound: a tick that differs from what was chosen above is his own choice for that kind
    N.table = () => {
      const b = el("div", "np-table"), d = N.d, sent = (x) => d.kinds[x.kind] ?? (x.group === "needs" || d.about === "all" || (x.group === "done" && d.about === "done")); b.append(el("b", "", "Send"), el("b", "", "Sound"), el("b", ""), el("b", ""));
      for (const [g, name] of [["needs", "Needs you"], ["done", "Something is done"], ["rest", "The rest"]]) { b.append(el("div", "np-head", name)); for (const x of d.list.filter((y) => y.group === g)) { const s = el("button", "np-play", "🔊"); s.type = "button"; s.title = "Play its sound"; s.setAttribute("aria-label", "Play its sound"); s.onclick = () => o.sound && o.sound(x.kind); if (!o.sound) s.hidden = true; b.append(tick(sent(x), "Send: " + x.text, (v) => N.set({ kinds: { [x.kind]: v } })), tick(d.sounds[x.kind] !== false && d.sound, "Sound: " + x.text, (v) => N.set({ sounds: { [x.kind]: v } })), el("span", "", x.text), s); } }
      const own = Object.keys(d.kinds).length + Object.keys(d.sounds).length; if (own) { const a = el("button", "np-back", "Back to normal"); a.type = "button"; a.onclick = () => N.set({ kinds: Object.fromEntries(Object.keys(d.kinds).map((k) => [k, null])), sounds: Object.fromEntries(Object.keys(d.sounds).map((k) => [k, null])) }); b.append(a); } return b;
    };
    // ---- the same as an element, for a page without the shell
    N.view = () => {
      const box = el("div", "np"), fold = el("details"), row = (x) => {
        if (x.kind === "note") return el("p", "np-sub", x.text); const r = el("div", "np-row" + (x.kind === "custom" ? " np-tall" : "")), t = el("div", "np-grow", x.label); if (x.help) t.append(el("small", "np-sub", x.help)); r.append(t);
        if (x.kind === "switch") { const s = el("button", "np-switch"); s.type = "button"; s.setAttribute("role", "switch"); s.setAttribute("aria-label", x.label); s.setAttribute("aria-checked", String(!!x.get())); s.onclick = () => { s.setAttribute("aria-checked", String(!x.get())); x.set(!x.get()); }; r.append(s); }
        if (x.kind === "choice") { const g = el("div", "np-choice"); g.setAttribute("role", "group"); g.setAttribute("aria-label", x.label); for (const [v, l] of x.options) { const b = el("button", x.get() === v ? "on" : "", l); b.type = "button"; b.setAttribute("aria-pressed", String(x.get() === v)); b.onclick = () => x.set(v); g.append(b); } r.append(g); }
        if (x.kind === "amount") { const i = el("input"), s = el("small", "np-sub", x.get() + " " + (x.unit || "")); i.type = "range"; i.min = x.min; i.max = x.max; i.step = x.step; i.value = x.get(); i.setAttribute("aria-label", x.label); i.oninput = () => { s.textContent = i.value + " " + (x.unit || ""); }; i.onchange = () => x.set(+i.value); r.append(i, s); }
        if (x.kind === "custom") r.append(x.el); return r;
      };
      fold.append(el("summary", "", "Advanced")); const fill = () => { const open = fold.open, at = fold.isConnected && document.activeElement && document.activeElement.getAttribute("aria-label"); box.replaceChildren(...N.rows().map(row), fold); fold.replaceChildren(el("summary", "", "Advanced"), ...N.advanced().map(row)); fold.open = open; fold.hidden = !N.d; const f = at && [...box.querySelectorAll("[aria-label]")].find((e) => e.getAttribute("aria-label") === at); if (f) f.focus({ preventScroll: true }); };
      N._views = (N._views || []).filter((v) => v.box.isConnected); fill.box = box; const later = () => { if (box.isConnected) fill(); }; later.box = box; N._views.push(later); fill(); return box;
    };
    N.watch = (e) => { clearInterval(N._t); N._t = setInterval(() => { if (!e.isConnected) return clearInterval(N._t); if (!document.hidden && e.getClientRects().length) N.load(); }, 10000); };
    return N;
  },
};
