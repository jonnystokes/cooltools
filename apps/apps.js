/* apps.js 1.159 (built 2026-12-31 4:07 PM): the Apps button and the window kit it needs, built by Projects\app-kit\build.py from
   app-kit\apps-button.js and file-manager\kit\window-kit.js (one source each; never edit this file). The window kit
   runs only when the page has none of its own. */
if (!window.WindowKit) {
/* window-kit.js: open one of Jon's pages in a floating window inside another page, and pick files from the file
   manager through it. ONE source: Projects\file-manager\kit\window-kit.js (pages copy it in at build time, or load
   https://jonnystokes.github.io/cooltools/file-manager/window-kit.js). The protocol and an example: kit\README.md.

   Host side (the page that opens the window):
     const win = WindowKit.open(url, { title, name, width, height, onClose });   // a floating window with the page
     const got = await WindowKit.pick(fileManagerUrl, { app: "reader", accept: [".zip"], folder: "files" });  // null = cancelled
   Version 2 (2026-11-11, the Cool tools upgrade): pick takes `app` (the asking program's id from the one list: the
   chooser starts in its folder and shows its recent files) and `keep` ({ label }: one checkbox beside Use selected);
   its answer carries `ids` (each file's id in the cloud), `folderId` and `keep`. Nothing about the window changed.
   Version 3 (2026-11-12): pick takes `start`, the folder the chooser opens in ("Shared Folder/Books").
   Version 4 (2026-11-14): pick takes `save` ({ name, fixed }: Save as, a folder and a name instead of files); the
   answer is then { kind: "save", folderId, folder, path, name, replace }. Without `save` nothing changed.
   The window: drag by its title bar, resize from every edge and corner, maximise (button or double-click the
   title), close (button or Escape); its size and place are remembered per name. On a phone it is a full-screen
   sheet, and the phone's Back button closes it. Every message is checked: it must come from the window's own
   frame and from the origin of the address it opened.
   Child side (the page inside): WindowKit.child.ready(), .title(text), .close(), .busy(why), .onPick(handler); it accepts
   requests only from its parent frame, from an allowed origin (Jon's pages on jonnystokes.github.io, its own
   origin, local file pages), and refuses to run inside any other site (location.ancestorOrigins). */
(function (root) {
  "use strict";
  const VERSION = 5;
  const MIN_W = 320, MIN_H = 220, MARGIN = 8, HEAD = 40;
  const SHEET = "(max-width: 640px), (max-height: 480px) and (pointer: coarse)";
  const KEY = "wk-win:";
  const wins = [];
  let z = 2147482000, styled = false, seq = 0;

  function css() {
    if (styled) return;
    styled = true;
    const s = document.createElement("style");
    s.textContent = `
.wk-win{position:fixed;z-index:2147482000;display:flex;flex-direction:column;box-sizing:border-box;background:#fff;color:#171c28;border:1px solid rgba(15,23,42,.14);border-radius:12px;box-shadow:0 18px 50px rgba(15,23,42,.3),0 2px 8px rgba(15,23,42,.16);overflow:visible;font:14px/1.3 "Segoe UI",system-ui,-apple-system,sans-serif;margin:0;padding:0}
@media (prefers-color-scheme:dark){.wk-win{background:#131826;color:#e8ecf6;border-color:rgba(255,255,255,.14);box-shadow:0 18px 50px rgba(0,0,0,.6)}}
.wk-head{flex:none;height:${HEAD}px;display:flex;align-items:center;gap:2px;padding:0 4px 0 14px;background:rgba(127,127,127,.09);border-bottom:1px solid rgba(127,127,127,.2);border-radius:11px 11px 0 0;cursor:grab;user-select:none;-webkit-user-select:none;touch-action:none;box-sizing:border-box}
.wk-win.wk-dragging .wk-head{cursor:grabbing}
.wk-title{flex:1;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}
.wk-btn{all:unset;box-sizing:border-box;width:36px;height:30px;border-radius:7px;display:grid;place-items:center;cursor:pointer;color:inherit}
.wk-btn:hover{background:rgba(127,127,127,.2)}.wk-btn:focus-visible{outline:2px solid #2563eb;outline-offset:1px}
.wk-btn.wk-x:hover{background:#e5484d;color:#fff}
.wk-btn svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}
.wk-frame{flex:1;display:block;width:100%;min-height:0;border:0;margin:0;padding:0;background:transparent;border-radius:0 0 11px 11px}
.wk-win.wk-sheet .wk-head,.wk-win.wk-sheet .wk-frame{border-radius:0}
.wk-shield{position:absolute;left:0;right:0;bottom:0;top:${HEAD}px;display:none;z-index:3}
.wk-win.wk-dragging .wk-shield{display:block}
.wk-grip{position:absolute;z-index:4}
.wk-g-n{top:-4px;left:12px;right:12px;height:8px;cursor:ns-resize}.wk-g-s{bottom:-4px;left:12px;right:12px;height:8px;cursor:ns-resize}
.wk-g-e{right:-4px;top:12px;bottom:12px;width:8px;cursor:ew-resize}.wk-g-w{left:-4px;top:12px;bottom:12px;width:8px;cursor:ew-resize}
.wk-g-ne{right:-4px;top:-4px;width:16px;height:16px;cursor:nesw-resize}.wk-g-sw{left:-4px;bottom:-4px;width:16px;height:16px;cursor:nesw-resize}
.wk-g-nw{left:-4px;top:-4px;width:16px;height:16px;cursor:nwse-resize}.wk-g-se{right:-4px;bottom:-4px;width:16px;height:16px;cursor:nwse-resize}
.wk-win.wk-maxed .wk-grip{display:none}.wk-win.wk-maxed .wk-head{cursor:default}
.wk-win.wk-sheet{left:0!important;top:0!important;width:100%!important;height:100%!important;border:0;border-radius:0;animation:wk-rise .2s ease-out}
.wk-win.wk-sheet .wk-grip,.wk-win.wk-sheet .wk-max{display:none}
.wk-win.wk-sheet .wk-head{height:calc(48px + env(safe-area-inset-top));padding-top:env(safe-area-inset-top);cursor:default}
.wk-win.wk-sheet .wk-btn{width:44px;height:40px}.wk-win.wk-sheet .wk-shield{top:48px}
@keyframes wk-rise{from{transform:translateY(24px);opacity:.5}}`;
    document.head.appendChild(s);
  }
  const svg = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`;
  const ICON = { max: svg('<rect x="3" y="3" width="10" height="10" rx="1.5"/>'), restore: svg('<rect x="3" y="5.5" width="7.5" height="7.5" rx="1.3"/><path d="M5.5 5.5V4.3c0-.7.6-1.3 1.3-1.3h4.9c.7 0 1.3.6 1.3 1.3v4.9c0 .7-.6 1.3-1.3 1.3h-1.2"/>'), close: svg('<path d="M4 4l8 8M12 4l-8 8"/>') };

  // Where a window stood: for the person who is here, on this device ("wk-win:<name>:<person or nobody>"). A name that has its person
  // already (the Apps menu's) stays as it is. The place kept for everybody before goes to the first who opens that window.
  const person = () => { try { return JSON.parse(localStorage.getItem("relay-account")).id || "nobody"; } catch (e) { return "nobody"; } };
  const place = (name) => { const p = person(); return KEY + (name.endsWith(":" + p) || name.endsWith(":nobody") ? name : name + ":" + p); };
  const geo = (k) => { try { const g = JSON.parse(localStorage.getItem(k)); return g && typeof g.w === "number" ? g : null; } catch (e) { return null; } };
  function load(name) {
    const k = place(name), g = geo(k);
    if (g || k === KEY + name) return g;
    const old = geo(KEY + name);
    if (old) { save(name, old); try { localStorage.removeItem(KEY + name); } catch (e) {} }
    return old;
  }
  function save(name, g) { try { localStorage.setItem(place(name), JSON.stringify(g)); } catch (e) {} }
  function fit(g) {
    const W = innerWidth, H = innerHeight;
    const w = Math.round(Math.min(Math.max(g.w, MIN_W), W - 2 * MARGIN)), h = Math.round(Math.min(Math.max(g.h, MIN_H), H - 2 * MARGIN));
    return { x: Math.round(Math.max(MARGIN, Math.min(g.x, W - w - MARGIN))), y: Math.round(Math.max(MARGIN, Math.min(g.y, H - h - MARGIN))), w, h };
  }
  const isSheet = () => root.matchMedia(SHEET).matches;
  const top = () => (wins.length ? wins.reduce((a, b) => (+a.el.style.zIndex > +b.el.style.zIndex ? a : b)) : null);

  // open(url, opts) -> the window: { el, frame, url, origin, name, ready, closed, close, maximize, restore, toggleMax,
  // front, focus, post(msg, transfer), on(type, fn), title(text) }
  function open(url, opts) {
    opts = opts || {};
    css();
    const abs = new URL(url, location.href).href;
    const origin = new URL(abs).origin; // "null" for a file: address (then postMessage needs "*", and the reply's origin is "null")
    const name = opts.name || new URL(abs).pathname;
    const id = ++seq;
    const back = document.activeElement;
    const el = document.createElement("div");
    el.className = "wk-win";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", opts.title || "Window");
    el.innerHTML = `<div class="wk-head"><span class="wk-title"></span><button class="wk-btn wk-max" type="button" aria-label="Maximise" title="Maximise">${ICON.max}</button><button class="wk-btn wk-x" type="button" aria-label="Close" title="Close (Escape)">${ICON.close}</button></div><iframe class="wk-frame" allow="clipboard-read; clipboard-write; fullscreen"></iframe><div class="wk-shield"></div>`
      + ["n", "s", "e", "w", "ne", "nw", "se", "sw"].map((d) => `<div class="wk-grip wk-g-${d}" data-dir="${d}"></div>`).join("");
    const head = el.querySelector(".wk-head"), titleEl = el.querySelector(".wk-title"), maxBtn = el.querySelector(".wk-max"), frame = el.querySelector(".wk-frame");
    titleEl.textContent = opts.title || "";
    const handlers = {};
    let readyRes, closedRes, closedNow = false;
    const saved = load(name);
    const w0 = opts.width || Math.min(980, Math.round(innerWidth * 0.8)), h0 = opts.height || Math.min(700, Math.round(innerHeight * 0.8));
    let g = fit(saved || { x: (innerWidth - w0) / 2, y: Math.max(MARGIN, (innerHeight - h0) / 3), w: w0, h: h0 });
    let maxed = !!(saved && saved.max), before = null;
    const win = {
      id, el, frame, url: abs, origin, name, pushed: false,
      ready: new Promise((r) => { readyRes = r; }), closed: new Promise((r) => { closedRes = r; }),
      on(type, fn) { (handlers[type] = handlers[type] || []).push(fn); return win; },
      title(t) { titleEl.textContent = t; el.setAttribute("aria-label", t); },
      post(msg, transfer) { if (frame.contentWindow) frame.contentWindow.postMessage(msg, origin === "null" ? "*" : origin, transfer || []); },
      front() { el.style.zIndex = String(++z); },
      focus() { try { frame.focus(); } catch (e) {} },
      maximize() { if (maxed) return; before = g; maxed = true; layout(); remember(); },
      restore() { if (!maxed) return; maxed = false; if (before) g = before; layout(); remember(); },
      toggleMax() { maxed ? win.restore() : win.maximize(); },
      busy: "", // what the page inside says is still running (uploads): a person closing the window is asked first
      ask() { return !win.busy || root.confirm(`${win.busy} in this window. Close it anyway (they stop)?`); },
      close(fromPop) {
        if (closedNow) return;
        closedNow = true;
        wins.splice(wins.indexOf(win), 1);
        el.remove();
        if (win.pushed && !fromPop && history.state && history.state.wkSheet === id) history.back();
        if (back && back.focus && document.contains(back)) try { back.focus({ preventScroll: true }); } catch (e) {}
        closedRes();
        if (opts.onClose) try { opts.onClose(); } catch (e) {}
      },
      _emit(type, m) { for (const fn of handlers[type] || []) try { fn(m); } catch (e) {} },
      _ready(m) { readyRes(m); },
    };
    function layout() {
      const sheet = isSheet();
      // a page that follows "Size of everything" by zooming its body: the window stays as it is (the page inside follows by itself)
      const z = document.body.currentCSSZoom || parseFloat(getComputedStyle(document.body).zoom) || 1;
      el.style.zoom = z === 1 ? "" : String(1 / z);
      el.classList.toggle("wk-sheet", sheet);
      el.classList.toggle("wk-maxed", maxed && !sheet);
      maxBtn.innerHTML = maxed ? ICON.restore : ICON.max;
      maxBtn.title = maxed ? "Restore" : "Maximise";
      maxBtn.setAttribute("aria-label", maxBtn.title);
      if (sheet) {
        if (!win.pushed && opts.back !== false) { try { history.pushState(Object.assign({}, history.state, { wkSheet: id }), ""); win.pushed = true; } catch (e) {} }
        return;
      }
      const r = maxed ? { x: MARGIN, y: MARGIN, w: innerWidth - 2 * MARGIN, h: innerHeight - 2 * MARGIN } : (g = fit(g));
      el.style.left = r.x + "px"; el.style.top = r.y + "px"; el.style.width = r.w + "px"; el.style.height = r.h + "px";
    }
    function remember() { save(name, Object.assign({}, maxed && before ? before : g, { max: maxed })); }
    win._layout = layout;

    // Drag by the title bar; resize from the edges and corners. A shield over the frame keeps the pointer's moves
    // coming while it passes over the page inside.
    function grab(handle, apply) {
      handle.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || e.target.closest(".wk-btn") || isSheet() || maxed) return;
        e.preventDefault();
        win.front();
        const start = { x: e.clientX, y: e.clientY, g: Object.assign({}, g) };
        el.classList.add("wk-dragging");
        try { handle.setPointerCapture(e.pointerId); } catch (x) {}
        const move = (ev) => { g = fit(apply(start, ev.clientX - start.x, ev.clientY - start.y)); layout(); };
        const end = () => { handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", end); handle.removeEventListener("pointercancel", end); el.classList.remove("wk-dragging"); remember(); };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", end);
        handle.addEventListener("pointercancel", end);
      });
    }
    grab(head, (s, dx, dy) => ({ x: s.g.x + dx, y: s.g.y + dy, w: s.g.w, h: s.g.h }));
    for (const grip of el.querySelectorAll(".wk-grip")) {
      const d = grip.dataset.dir;
      grab(grip, (s, dx, dy) => {
        let { x, y, w, h } = s.g;
        if (d.includes("e")) w = Math.max(MIN_W, s.g.w + dx);
        if (d.includes("s")) h = Math.max(MIN_H, s.g.h + dy);
        if (d.includes("w")) { w = Math.max(MIN_W, s.g.w - dx); x = s.g.x + s.g.w - w; }
        if (d.includes("n")) { h = Math.max(MIN_H, s.g.h - dy); y = s.g.y + s.g.h - h; }
        return { x, y, w, h };
      });
    }
    head.addEventListener("dblclick", (e) => { if (!e.target.closest(".wk-btn") && !isSheet()) win.toggleMax(); });
    maxBtn.addEventListener("click", () => win.toggleMax());
    el.querySelector(".wk-x").addEventListener("click", () => { if (win.ask()) win.close(); });
    el.addEventListener("pointerdown", () => win.front(), true);
    // A same-origin page inside: its own Escape, when it did not use it, closes the window too.
    frame.addEventListener("load", () => {
      try {
        frame.contentWindow.addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.defaultPrevented && win.ask()) win.close(); });
      } catch (e) { /* another origin: it says "escape" by message (WindowKit.child) */ }
    });
    wins.push(win);
    document.body.appendChild(el);
    win.front();
    layout();
    frame.src = abs;
    setTimeout(() => win.focus(), 50);
    return win;
  }

  // Messages from the pages inside: only from a window's own frame and from the origin it was opened at.
  root.addEventListener("message", (e) => {
    const win = wins.find((w) => w.frame.contentWindow === e.source);
    if (!win) return;
    if (win.origin === "null" ? e.origin !== "null" : e.origin !== win.origin) return;
    const m = e.data;
    if (!m || m.wk !== 1 || typeof m.type !== "string") return;
    if (m.type === "ready") win._ready(m);
    else if (m.type === "escape") { if (win.ask()) win.close(); }
    else if (m.type === "close") win.close();
    else if (m.type === "maximize") win.maximize();
    else if (m.type === "restore") win.restore();
    else if (m.type === "title" && typeof m.text === "string") win.title(m.text.slice(0, 200));
    else if (m.type === "busy") win.busy = typeof m.why === "string" ? m.why.slice(0, 200) : "";
    win._emit(m.type, m);
  });
  // Escape on the page itself closes the top window (it sits above everything, so it goes first).
  root.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || !wins.length) return;
    e.preventDefault();
    const w = top();
    if (w.ask()) w.close();
  }, true);
  root.addEventListener("resize", () => { for (const w of wins) w._layout(); });
  root.addEventListener("popstate", () => {
    for (const w of wins.slice()) if (w.pushed && !(history.state && history.state.wkSheet === w.id)) w.close(true);
  });

  // pick(url, opts): open the file manager, ask it for files, give back { kind, files, paths, ids, folder, folderId,
  // missing, keep } or null when the person closes the window. opts: accept [".zip"], multiple, files (default true),
  // folder (false | "files" | "zip"), host (the name shown: "Book reader"), app (the asking program's id from the one
  // list: the chooser starts in that program's folder, with its recent files on top, and shows its name),
  // keep ({ label }: one unticked checkbox beside Use selected; the answer's `keep` says whether it was ticked),
  // start (the folder the chooser opens in, as a signed-in person sees its path: "Shared Folder/Books"; it
  // comes before the program's own folder, and when it is not there the chooser says so and opens where it would
  // have without it), title, name, onProgress, signal. In the answer, ids[i] is the cloud id of files[i] for kind
  // "files"; for a folder ("folder", "zip") folderId is the folder's id and ids holds "" for each file.
  // save ({ name, fixed }, version 4): Save as. The chooser asks for a folder and a name (`name` offered; `fixed`: the
  // person typed it, so it is not made free in each folder) and the answer is { kind: "save", folderId, folder, path,
  // name, replace } (replace: a file of that name is there and the person said Replace). Only the Cloud File Manager
  // reads it; accept, multiple, files, folder and keep are ignored then.
  function pick(url, o) {
    o = o || {};
    const save = o.save && typeof o.save.name === "string" ? { name: o.save.name.slice(0, 200), fixed: !!o.save.fixed } : null;
    return new Promise((resolve, reject) => {
      let done = false, port = null, win = null;
      const end = (fn, v) => { if (done) return; done = true; clearTimeout(timer); if (port) port.close(); if (win) win.close(); fn(v); };
      const timer = setTimeout(() => end(reject, new Error("The file manager did not open within 30 s (no network, or its page could not load).")), 30000);
      win = open(url, { name: o.name || "file-manager-pick", title: o.title || heading(o, save), width: o.width, height: o.height, onClose: () => end(resolve, null) });
      win.on("ready", () => {
        clearTimeout(timer);
        if (port) port.close();
        const ch = new MessageChannel();
        port = ch.port1;
        port.onmessage = (e) => {
          const d = e.data || {};
          if (d.type === "progress") { if (o.onProgress) try { o.onProgress(d); } catch (x) {} }
          else if (d.type === "picked") { if (!save || d.kind === "save") end(resolve, save ? saved(d) : result(d)); }
          else if (d.type === "cancel") end(resolve, null);
          else if (d.type === "error") end(reject, new Error(d.why || "The file manager could not give the files."));
        };
        const req = { wk: 1, type: "pick", version: VERSION, accept: accepts(o.accept), multiple: !!o.multiple, files: o.files !== false, folder: o.folder || false,
          host: String(o.host || document.title || location.host).slice(0, 80), app: String(o.app || "").slice(0, 60), refs: !!o.refs, want: o.want === undefined ? null : o.want,
          keep: o.keep && o.keep.label ? { label: String(o.keep.label).slice(0, 80) } : null, start: String(o.start || "").slice(0, 400) };
        if (save) Object.assign(req, { accept: [], multiple: false, files: false, folder: false, keep: null, save });
        win.post(req, [ch.port2]);
      });
      if (o.signal) o.signal.addEventListener("abort", () => end(resolve, null), { once: true });
    });
  }
  const accepts = (a) => [].concat(a || []).map((x) => String(x).trim().toLowerCase()).filter(Boolean).map((x) => (x === "*" || x.startsWith(".") ? x : "." + x));
  // The window's first title, one short heading: "Book reader: choose a file or folder" (the file manager sets the
  // same words again once it has the request, with the program's name from the one list).
  function heading(o, save) {
    const w = o.files === false ? "a folder" : o.folder ? "a file or folder" : o.multiple ? "files" : "a file";
    const who = String(o.host || "").trim().slice(0, 80);
    if (save) return who ? `${who}: save as` : "Save as";
    return who ? `${who}: choose ${w}` : `Choose ${w}`;
  }
  function saved(d) {
    const s = (v) => (typeof v === "string" ? v : "");
    return { kind: "save", folderId: s(d.folderId), folder: s(d.folder), path: s(d.path), name: s(d.name), replace: !!d.replace };
  }
  function result(d) {
    if (d.kind === "item") return { kind: "item", item: d.item || null, items: Array.isArray(d.items) ? d.items : d.item ? [d.item] : [], keep: !!d.keep }; // another program's chooser (want): a voice, a card
    if (d.kind === "refs") return { kind: "refs", items: Array.isArray(d.items) ? d.items : [], keep: !!d.keep }; // refs: what was chosen, not its content
    const files = Array.isArray(d.files) ? d.files : [];
    const paths = Array.isArray(d.paths) ? d.paths : files.map((f) => f.name);
    const ids = files.map((f, i) => (Array.isArray(d.ids) && typeof d.ids[i] === "string" ? d.ids[i] : ""));
    files.forEach((f, i) => { try { Object.defineProperty(f, "webkitRelativePath", { value: paths[i] || f.name, configurable: true }); } catch (e) {} });
    return { kind: d.kind || "files", files, paths, ids, folder: d.folder || "", folderId: typeof d.folderId === "string" ? d.folderId : "", missing: d.missing || "", keep: !!d.keep };
  }

  // ---- the child side: a page inside a window --------------------------------------------------------------------
  const ALLOW = ["https://jonnystokes.github.io", "null", "file://"];
  const inWindow = root.parent !== root;
  let pickHandler = null, autoEscape = false, refused = "";
  function allowed(o) { return o === location.origin || ALLOW.includes(o) || child.allow.includes(o); }
  // Inside a frame: every frame above must be one of the allowed origins (Chrome and Safari list them), so a
  // stranger's site cannot wrap this page (clickjacking) or ask it for files.
  function ancestors() {
    if (!inWindow) return "";
    const list = location.ancestorOrigins ? Array.from(location.ancestorOrigins) : [];
    for (const o of list) if (!allowed(o)) return o;
    return "";
  }
  const child = {
    inWindow, allow: [],
    get refusedBy() { return ancestors(); },
    ready(info) { autoEscape = true; if (inWindow && !ancestors()) root.parent.postMessage(Object.assign({ wk: 1, type: "ready", version: VERSION }, info || {}), "*"); },
    title(text) { if (inWindow) root.parent.postMessage({ wk: 1, type: "title", text: String(text) }, "*"); },
    close() { if (inWindow) root.parent.postMessage({ wk: 1, type: "close" }, "*"); },
    maximize() { if (inWindow) root.parent.postMessage({ wk: 1, type: "maximize" }, "*"); }, // as big as the page around it
    restore() { if (inWindow) root.parent.postMessage({ wk: 1, type: "restore" }, "*"); },
    escape() { if (inWindow) root.parent.postMessage({ wk: 1, type: "escape" }, "*"); },
    busy(why) { if (inWindow) root.parent.postMessage({ wk: 1, type: "busy", why: why || "" }, "*"); }, // "" = nothing running
    onPick(fn) { pickHandler = fn; },
  };
  root.addEventListener("message", (e) => {
    if (!inWindow || e.source !== root.parent || !allowed(e.origin) || ancestors()) return;
    const m = e.data;
    if (!m || m.wk !== 1 || m.type !== "pick" || !e.ports || !e.ports[0]) return;
    if (pickHandler) pickHandler(m, e.ports[0], e.origin);
    else e.ports[0].postMessage({ type: "error", why: "This page does not pick files." });
  });
  // Escape the page inside did not use: the window closes (the page's own listeners run first, on document).
  root.addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.defaultPrevented && autoEscape && inWindow) child.escape(); });

  // A phone's sheet is a step of its own in the history (Back closes it). When someone leaves through the sheet to another
  // program that step stays behind, and coming back here Back did nothing at first: the page goes over it (kit 5, FM-34).
  try { if (history.state && history.state.wkSheet) history.back(); } catch (e) {}

  root.WindowKit = { VERSION, open, pick, child, get windows() { return wins.slice(); } };
})(typeof window !== "undefined" ? window : globalThis);
}
/* apps-button.js 1.159, the loader (Jon, 2026-11-13: "never touch the other apps again"). ONE source:
   Projects\app-kit\apps-loader.js; app-kit\build.py wraps the button (app-kit\apps-button.js) in it. Never edit a copy.

   A page carries this loader (in app-kit\dist\apps.js or dist\apps-button.js, copied in by its build), but on the live
   site the button that runs is the LIVE one: https://jonnystokes.github.io/cooltools/apps/button.js, published with the
   Apps menu. So a change to the Apps button reaches every program when the Apps kit is published, with no program
   rebuilt (the menu itself, the list, the icons and the versions were already live: the button opens apps/ in a frame).
   The copy built in below is the fallback: it runs when the page is not on the live site (a file on this device, a
   test page, PC Relay's own window), when the live file cannot be loaded (offline: an error comes at once), or when it
   has not come after 4 seconds. Whichever runs first serves; the other sees window.AppsKit and stands aside.
   On the site itself the copy is dead weight (38 KB packed): the page came from the same place as the live file. So a build may leave it
   out of what it publishes (slim.py, site(page)); then the loader asks for the live file again until it comes, and says nothing meanwhile.
   While the live button loads, the place of <apps-button> is kept, so the bar does not jump.
   The live button runs on the page's own window kit (window-kit.js 3, in the page): it must keep working with it.
   Since 2026-12-22 two more things come with the button, in the same file: the look all programs share (look.js, at once,
   so a page is light or dark before it is seen) and the shell (shell.js: More, Settings, the circle, menus, "Can't reach
   Jon's desktop"). A page may call Shell.setup(...) right away: until the live file is there the calls are kept here. */
/* look.js: the look all programs share on a device: light or dark, and the size of everything (Jon's go of 2026-12-22,
   "one way for all"). ONE source: Projects\app-kit\look.js. It travels in two ways, and the first one there serves:
     - app-kit\dist\look-head.html, which a program's build pastes at the END of its <head>, after its styles
       (at its LOOK mark): then the page is right from the first picture on;
     - inside the Apps button's files (dist\apps.js, dist\apps-button.js, the live apps/button.js): then a page that was
       not built again follows too, a moment after it has loaded.
   Kept in this browser: localStorage "ct-look" = {"light": "auto" | "light" | "dark", "size": 100}. Nothing kept: the
   device's own choice and 100%.

   A page needs no change to follow light or dark: when a person chose one, the page's own "prefers-color-scheme" rules
   and window.matchMedia answer as if the device had chosen it. For a page that wants to know: <html data-look="dark">
   (always there, "light" or "dark"), CTLook.dark, CTLook.on(fn).
   The size is only offered: --ct-size on <html> (1 = 100%) and CTLook.size; a page decides what it does with it
   (most: zoom, or a factor in its own sizes) and tells the shell that it does (shell.js, size: true).

     CTLook.get()  { light, size }     CTLook.set({ light: "dark" })     CTLook.on(fn)  fn({ light, size, dark })
     CTLook.dark   true or false       CTLook.size   1.15                CTLook.apply() after adding styles by hand   */
(function (root) {
  "use strict";
  if (root.CTLook || !root.document) return;
  const KEY = "ct-look", doc = root.document, html = doc.documentElement, subs = new Set();
  const real = root.matchMedia ? root.matchMedia.bind(root) : null;
  const device = real ? real("(prefers-color-scheme: dark)") : { matches: false };
  const SIZES = [70, 150];
  let now = read();
  function read() {
    let j = null;
    try { j = JSON.parse(root.localStorage.getItem(KEY) || "null"); } catch (e) {}
    const light = j && (j.light === "light" || j.light === "dark") ? j.light : "auto", n = j && Number(j.size);
    return { light, size: n >= SIZES[0] && n <= SIZES[1] ? Math.round(n) : 100 };
  }
  // A page that has only one look (<meta name="color-scheme" content="dark">: the games) keeps it, whatever was chosen.
  const meta = () => { const m = doc.querySelector('meta[name="color-scheme"]'), w = m ? m.content.toLowerCase().split(/[\s,]+/) : []; return { dark: w.includes("dark"), light: w.includes("light") }; };
  const only = () => { const m = meta(); return m.dark && !m.light ? "dark" : m.light && !m.dark ? "light" : ""; };
  // A page with its own light/dark choice (<html data-theme>) that was not built with this file in its head: it asked the
  // device before this file came, so half of it would follow and half not. It keeps its own look until its next build.
  const late = !!doc.body, own = () => late && html.hasAttribute("data-theme"), light = () => (own() ? "auto" : now.light);
  const isDark = () => { const o = only(); return o ? o === "dark" : light() === "auto" ? !!device.matches : now.light === "dark"; };

  // ---- window.matchMedia answers for the look, not for the device (only the plain question; everything else is the
  // browser's own answer) ----
  const lists = [];
  if (real) {
    root.matchMedia = function (q) {
      const m = /^\s*\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)\s*$/i.exec(String(q));
      if (!m) return real(q);
      const want = m[1].toLowerCase() === "dark", fns = new Set();
      const list = {
        media: String(q), onchange: null, get matches() { return isDark() === want; },
        addEventListener(t, fn) { if (t === "change" && fn) fns.add(fn); }, removeEventListener(t, fn) { fns.delete(fn); },
        addListener(fn) { if (fn) fns.add(fn); }, removeListener(fn) { fns.delete(fn); }, dispatchEvent() { return true; },
        _tell() { const e = { matches: list.matches, media: list.media, type: "change" }; for (const fn of [...fns, list.onchange]) if (fn) try { typeof fn === "function" ? fn.call(list, e) : fn.handleEvent(e); } catch (x) { console.error(x); } },
      };
      lists.push(list);
      return list;
    };
  }

  // ---- the page's own "@media (prefers-color-scheme: ...)" rules: their question is replaced by a yes or a no ----
  const was = new Map();   // rule -> its own words
  const YES = "(min-width: 0px)", NO = "(max-width: 0px)", ASK = /\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/gi;
  function rules(list, dark) {
    for (const r of list) {
      if (r.media && r.cssRules) {
        const words = was.has(r) ? was.get(r) : r.media.mediaText;
        if (/prefers-color-scheme/i.test(words)) {
          was.set(r, words);
          const text = light() === "auto" ? words : words.replace(ASK, (_, w) => ((w.toLowerCase() === "dark") === dark ? YES : NO));
          if (r.media.mediaText !== text) r.media.mediaText = text;
        }
      }
      if (r.cssRules && r.cssRules.length) rules(r.cssRules, dark);
    }
  }
  function sheets(where, dark) { for (const s of [...where.styleSheets, ...(where.adoptedStyleSheets || [])]) { let l = null; try { l = s.cssRules; } catch (e) {} if (l) rules(l, dark); } }
  function apply() {
    const dark = isDark();
    html.dataset.look = dark ? "dark" : "light";
    html.style.setProperty("--ct-size", String(now.size / 100));
    if (only()) return;
    html.style.removeProperty("color-scheme");
    if (light() !== "auto" || was.size) sheets(doc, dark);
    // color-scheme (the browser's own parts, and light-dark() in a page's colours): only where the page says it has both
    if (light() !== "auto") {
      const m = meta(), cs = root.getComputedStyle(html).colorScheme || "";
      if ((m.dark && m.light && cs === "normal") || (/\blight\b/.test(cs) && /\bdark\b/.test(cs))) html.style.setProperty("color-scheme", now.light);
    }
  }
  let told = "";
  function changed() {
    apply();
    const key = JSON.stringify([isDark(), now]);
    if (key === told) return;
    const darkWas = told ? JSON.parse(told)[0] : null;
    told = key;
    if (darkWas !== isDark()) for (const l of lists) l._tell();
    for (const fn of subs) try { fn(api.get()); } catch (e) { console.error(e); }
  }
  const api = root.CTLook = {
    KEY, SIZES,
    get: () => ({ light: now.light, size: now.size, dark: isDark() }),
    get dark() { return isDark(); },
    get size() { return now.size / 100; },
    set(o) {
      const next = Object.assign({}, now, o || {});
      try { if (next.light === "auto" && next.size === 100) root.localStorage.removeItem(KEY); else root.localStorage.setItem(KEY, JSON.stringify({ light: next.light, size: next.size })); } catch (e) {}
      now = { light: next.light === "light" || next.light === "dark" ? next.light : "auto", size: Math.max(SIZES[0], Math.min(SIZES[1], Math.round(Number(next.size) || 100))) };
      changed();
    },
    on(fn) { subs.add(fn); return () => subs.delete(fn); },
    apply,
  };
  apply();
  told = JSON.stringify([isDark(), now]);
  root.addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) { now = read(); changed(); } });   // another tab
  if (device.addEventListener) device.addEventListener("change", changed);
  doc.addEventListener("visibilitychange", () => { if (!doc.hidden) changed(); });   // (a page in the background hears of a change late or never)
  // styles that come later (a window's, a part of the page made by script)
  if (root.MutationObserver) new MutationObserver((list) => {
    if (light() === "auto") return;
    for (const m of list) for (const n of m.addedNodes) if (n.nodeName === "STYLE" || n.nodeName === "LINK") { if (n.nodeName === "LINK") n.addEventListener("load", apply); apply(); return; }
  }).observe(doc.head || html, { childList: true, subtree: true });
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", () => { if (light() !== "auto") apply(); });
})(typeof window !== "undefined" ? window : globalThis);
(function (root) {
  "use strict";
  if (!root.Shell) {
    const q = [], S = root.Shell = { q };
    for (const n of ["setup", "refresh", "settings", "menu", "window", "away", "back", "gate", "account", "close", "closeMenu", "last", "page", "here", "go", "log"]) S[n] = (...a) => { q.push([n, a]); };
  }
  if (root.AppsKit || root.__appsKitLoading) return;
  root.__appsKitLoading = true;
  const SITE = "https://jonnystokes.github.io/cooltools/";
  const LIVE = SITE + "apps/button.js";
  const WAIT_MS = 4000;
  let ran = false;
  function builtIn(failed) {
    if (ran || root.AppsKit) return;
    "spare:begin";
    ran = true;
/* page.js: which window is "my page" (2026-12-25; Jon's mission: a computer inside Motherboard Map with a browser for Cool Tools).
   A page of ours can stand in three places: alone in a tab; in a small window of another page (the Apps menu, the account: the page around
   it is the one that counts); or in a browser that is itself drawn by a page. Such a browser marks its iframe with data-ct-browser, and
   the window in it behaves as if it were a tab: Apps button, number, "Last used", links, new tabs, Back. As many layers as somebody likes.

     CTPage.top()          the window of my page (in a tab: window.top; in such a browser: the window in its iframe)
     CTPage.framed         true in a small window of another page
     CTPage.browser        the iframe of the browser around me, or null in a real tab
     CTPage.go(url)        opens it in my page                 CTPage.open(url)   in a new tab
     CTPage.fit(url, w)    the address for window w. Chrome leaves a frame empty when the same address stands around it twice already:
                           then "?layer=2" is added (sw.js keeps one copy, whatever stands behind the "?")
     CTPage.layer          how many such browsers stand around me: 0 in a real tab, 1 in a computer in a tab, 2 in a computer in that ...
   What the browser around it may offer, on its iframe element, frame.ctBrowser = { ... }; each one may be missing:
     open(url)             a new tab (without it the page itself goes there)
     back(), forward()     its own buttons, for Alt+Left, Alt+Right and the mouse's side buttons (without them: this frame's own history)
     fullscreen(on)        a program wants the whole screen: the browser fills the monitor that is drawn (without it: the real screen, as in a tab).
                           The program believes that it is in full screen. Does the browser end it by itself: frame.contentWindow.CTPage.fullscreen(false) */
(function (root) {
  "use strict";
  const doc = root.document;
  if (root.CTPage || !doc) return;
  const SITE = "https://jonnystokes.github.io/cooltools/", MARK = "data-ct-browser";
  const up = (w) => (w.parent !== w ? w.parent : null), frameOf = (w) => { try { return w.frameElement; } catch (e) { return null; } };
  const isBrowser = (f) => !!f && f.hasAttribute(MARK);
  function top(w) {
    w = w || root;
    for (let p = up(w); p; p = up(w)) { const f = frameOf(w); if (!f) return w.top; if (isBrowser(f)) return w; w = p; }   // (no element to see: a page of another site is around it)
    return w;
  }
  const browser = (w) => { const f = frameOf(top(w)); return isBrowser(f) ? f : null; };
  const layers = (w) => { let n = 0; for (let x = w, p = up(x); p; x = p, p = up(x)) if (isBrowser(frameOf(x))) n++; return n; };
  const bare = (u) => String(u).split("#")[0];
  function fit(url, w) {
    const u = new URL(url, root.location.href); w = w || top();
    let seen = false;
    for (let x = w, p = up(x); p; x = p, p = up(x)) { try { if (bare(p.location.href) === bare(u.href)) seen = true; } catch (e) { break; } }
    if (seen) u.searchParams.set("layer", layers(w));
    return u.href;
  }
  function go(url) { const w = top(); w.location.href = fit(url, w); }
  function open(url) { const f = browser(), b = f && f.ctBrowser; if (b && typeof b.open === "function") b.open(fit(url)); else go(url); }
  root.CTPage = { top, fit, go, open, get framed() { return top() !== root; }, get browser() { return browser(); }, get layer() { return layers(root); } };
  if (!browser()) return;

  // ---- only inside such a browser: links and new tabs stay in it ----
  // (the last to hear a click: what a page does itself with it comes first)
  const link = (e) => {
    if (e.defaultPrevented || (e.button !== 0 && e.button !== 1)) return;
    const a = e.composedPath().find((x) => x.nodeType === 1 && x.localName === "a" && x.href);
    if (!a || a.hasAttribute("download") || !String(a.href).startsWith(SITE)) return;   // (another site: a real tab, as before)
    const news = e.button === 1 || e.ctrlKey || e.metaKey || e.shiftKey || a.target === "_blank", out = a.target === "_top" || a.target === "_parent";
    if (news) { e.preventDefault(); open(a.href); } else if (out || (root === top() && fit(a.href) !== a.href)) { e.preventDefault(); go(a.href); }
  };
  root.addEventListener("click", link);
  root.addEventListener("auxclick", (e) => { if (e.button === 1) link(e); });
  // F5, Ctrl+R, Alt+Left and Right and the mouse's side buttons would reload or leave the real page around it
  const offers = (what) => { const f = browser(), b = f && f.ctBrowser; return b && typeof b[what] === "function" ? b : null; };
  const move = (way) => { const w = top(), n = w.navigation, what = way < 0 ? "back" : "forward"; if (way === 0) w.location.reload(); else if (offers(what)) offers(what)[what](); else if (n && (way < 0 ? n.canGoBack : n.canGoForward)) (way < 0 ? n.back() : n.forward()); };
  root.addEventListener("keydown", (e) => {
    const k = e.key, way = k === "F5" || ((e.ctrlKey || e.metaKey) && !e.altKey && k.toLowerCase() === "r") ? 0 : e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && k === "ArrowLeft" ? -1 : e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && k === "ArrowRight" ? 1 : null;
    if (way === null) return;
    const did = e.defaultPrevented; e.preventDefault(); if (!did) move(way);   // (a program that uses the key itself: only the real page stays)
  });
  for (const t of ["mousedown", "mouseup", "auxclick"]) root.addEventListener(t, (e) => { if (e.button !== 3 && e.button !== 4) return; e.preventDefault(); if (t === "mouseup") move(e.button === 3 ? -1 : 1); }, true);
  // full screen: the drawn monitor in place of the real one
  const E = root.Element.prototype, D = root.Document.prototype, ask = E.requestFullscreen, end = D.exitFullscreen, is = Object.getOwnPropertyDescriptor(D, "fullscreenElement");
  let full = null;
  function fill(e) {
    if (full === e) return;
    const old = full; full = e;
    if (old) old.removeAttribute("data-ct-full");
    if (e && e !== doc.documentElement) {
      if (!doc.getElementById("ct-full-css")) doc.head.append(Object.assign(doc.createElement("style"), { id: "ct-full-css", textContent: "[data-ct-full]{position:fixed!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important;z-index:2147483000!important}" }));
      e.setAttribute("data-ct-full", "");
    }
    root.setTimeout(() => (e || old).dispatchEvent(new root.Event("fullscreenchange", { bubbles: true, composed: true })), 0);
  }
  if (ask && end && is) {
    E.requestFullscreen = function (o) { const b = offers("fullscreen"); if (!b) return ask.call(this, o); fill(this); return Promise.resolve(b.fullscreen(true)).then(() => {}); };
    D.exitFullscreen = function () { if (!full) return end.call(this); fill(null); const b = offers("fullscreen"); return Promise.resolve(b && b.fullscreen(false)).then(() => {}); };
    Object.defineProperty(doc, "fullscreenElement", { configurable: true, get() { return full || is.get.call(doc); } });
    root.CTPage.fullscreen = (on) => { if (!on) fill(null); };
    root.addEventListener("keydown", (e) => { if (e.key === "Escape" && full) { e.preventDefault(); e.stopImmediatePropagation(); doc.exitFullscreen(); } }, true);   // (as a browser does: Escape ends it, the program does not hear it)
    root.addEventListener("pagehide", () => { const b = full && offers("fullscreen"); if (b) b.fullscreen(false); });
  }
  const real = root.open;
  root.open = function (url, name, how) {
    let u = ""; try { u = url ? new URL(url, root.location.href).href : ""; } catch (e) {}
    if (!u.startsWith(SITE)) return real.call(root, url, name, how);
    if (/^_(self|top|parent)$/.test(name || "")) go(u); else open(u);
    return top();   // (something, so that nobody thinks a pop-up was blocked)
  };
})(typeof window !== "undefined" ? window : globalThis);
/* shell.js: the parts every program of Cool tools shows in the same way (Jon's go of 2026-12-22, "one way for all";
   system-review\cool-tools-settings.md, section 6). ONE source: Projects\app-kit\shell.js. It is inside the Apps button's
   files, so a page has it as soon as it has the button, and on the live site it is the LIVE one (apps/button.js): a
   change here reaches every program when the Apps kit is published. So: only add, never change what a call means.
   How to use it, with examples: Projects\app-kit\SHELL.md.

     <shell-end></shell-end>          the last thing in the bar's first row: More (three dots), Settings (gear), the circle
     Shell.setup({ app, name, relay | cloud | state, more, settings, sound, size, lookRows, debug, version, account })
     Shell.menu(anchor, items)        a menu; a press beside it only closes it
     Shell.settings(part?)            opens the settings (part: a title to scroll to)
     Shell.window(title, element)     a small window of the program's own ("Keys")
     Shell.away(box, { why, retry })  "Can't reach Jon's desktop", the same words everywhere;  Shell.back(box)
     Shell.gate(box, { need, ... })   sign in, no right, not offered: the three different texts
     Shell.twice(button, words, fn)   a second tap before something that cannot be taken back
     Shell.rows(rows)                 the rows of a settings part as an element (a page of its own, such as Settings)
     Shell.last("The robot's garden", "#open=<id>")   what is open, for "Last used" on the start page (null: nothing)
     Shell.page("people"), Shell.here("482i", "robot cat"), Shell.find("482i"), Shell.go("482i"), <ct-id n="482i">, <ct-here>
                                      the ID numbers of everything: ids.js, built in below
     Shell.log()                      the change log of this program ("reader": another one, "all": what's new everywhere): log.js
     Shell.app                        Cool tools as an app: .can (the browser offers it), .install(), .here (it runs as one), .on(fn)
     Shell.quiet()                    (a promise) has he muted notifications here or everywhere? For a page that rings by itself
     Shell.look()                     the part Look, for a page that shows it among its own (Settings, This device)
     Shell.refresh()                  something shown here changed (the state, a setting)
   Before this file has come the page's copy of the loader keeps the calls and hands them over (apps-loader.js). */
(function (root) {
  "use strict";
  const stub = root.Shell;
  if (stub && stub.VERSION) return;
  const VERSION = 1, doc = root.document, SITE = "https://jonnystokes.github.io/cooltools/";
  if (!doc || !root.customElements) return;
  const L = () => root.CTLook;
  const phone = () => root.matchMedia("(max-width: 640px), (max-height: 480px) and (pointer: coarse)").matches;
  let O = {}, relayOff = [];

  // ---- small helpers -----------------------------------------------------------------------------------------------
  function h(spec, props, ...kids) {   // h("div.row#id", { text, on: { click } }, ...children)
    const m = /^([a-z0-9-]+)((?:[.#][\w-]+)*)$/i.exec(spec), e = doc.createElement(m[1]);
    for (const part of m[2].match(/[.#][\w-]+/g) || []) part[0] === "." ? e.classList.add(part.slice(1)) : (e.id = part.slice(1));
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "text") e.textContent = v; else if (k === "on") for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
      else if (["value", "checked", "disabled", "hidden"].includes(k)) e[k] = v; else e.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(3)) if (kid !== null && kid !== undefined && kid !== false) e.append(kid instanceof Node ? kid : String(kid));
    return e;
  }
  const ICON = {
    more: '<circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/>',
    gear: '<path d="M12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2Zm9 4.9v-2.6l-2.5-.5a6.8 6.8 0 0 0-.7-1.6l1.4-2.1-1.8-1.8-2.1 1.4a6.8 6.8 0 0 0-1.6-.7L13.3 3h-2.6l-.5 2.4a6.8 6.8 0 0 0-1.6.7L6.500 4.700 4.700 6.500l1.400 2.100a6.800 6.800 0 0 0-.7 1.600L3 10.700v2.600l2.400.5c.2.6.4 1.100.7 1.600l-1.400 2.100 1.800 1.800 2.100-1.400c.5.300 1 .5 1.600.7l.5 2.400h2.600l.5-2.400c.6-.2 1.100-.4 1.600-.7l2.100 1.400 1.800-1.800-1.400-2.100c.3-.5.5-1 .7-1.600Z" fill-rule="evenodd"/>',
    person: '<circle cx="12" cy="8.300" r="4"/><path d="M4.200 20.500c.6-4.300 3.800-6.700 7.800-6.700s7.200 2.400 7.800 6.700z"/>',
    close: '<path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    tick: '<path d="M5 12.500 10 17.500 19 7" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/>',
    next: '<path d="M9.500 5 16 12l-6.500 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  };
  function icon(name, size) { const s = h("span.i"); s.innerHTML = `<svg viewBox="0 0 24 24" width="${size || 22}" height="${size || 22}" fill="currentColor" aria-hidden="true">${ICON[name] || ""}</svg>`; return s; }

  const CSS = `
:host{all:initial;color:inherit;font:15px/1.4 "Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif}
.s{--bg:var(--shell-bg,#fff);--fg:var(--shell-fg,#171c28);--mut:var(--shell-muted,#586174);--line:var(--shell-line,#dce1ea);--soft:var(--shell-soft,#f1f3f8);--acc:var(--shell-accent,#2f5fd0);--accfg:var(--shell-accent-text,#fff);--off:#9aa3b2;--ok:#17a34a;--wait:#e08a00;--bad:#d13a34;color-scheme:light}
.s.d{--bg:var(--shell-bg,#171b22);--fg:var(--shell-fg,#e7ecf3);--mut:var(--shell-muted,#a0a9b8);--line:var(--shell-line,#303845);--soft:var(--shell-soft,#222834);--acc:var(--shell-accent,#84a2ff);--accfg:var(--shell-accent-text,#0b1020);--off:#6f7887;--ok:#35b56a;--wait:#f2b33d;--bad:#f0645c;color-scheme:dark}
*{box-sizing:border-box}button,input,select{font:inherit;color:inherit}[hidden]{display:none!important}
button{-webkit-tap-highlight-color:transparent;touch-action:manipulation;cursor:pointer}button:disabled{opacity:.45;cursor:default}
.i{display:grid;place-items:center;flex:none}.i svg{display:block}
:is(button,select,input,summary,[tabindex]):focus-visible{outline:2px solid var(--acc,#2f5fd0);outline-offset:2px}
.b{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--fg);font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:8px}
.b:hover:not(:disabled){border-color:var(--acc)}.b.main{background:var(--acc);border-color:var(--acc);color:var(--accfg)}.b.small{min-height:36px;padding:0 12px;font-size:.92em}
.b.armed{background:var(--wait);border-color:var(--wait);color:#171107}`;
  const END = `
:host{display:inline-flex;flex:none;margin-left:auto;vertical-align:middle}
.end{display:inline-flex;align-items:center;gap:2px;color:inherit}
.ib{all:unset;box-sizing:border-box;position:relative;display:grid;place-items:center;width:var(--shell-h,40px);height:var(--shell-h,40px);border-radius:10px;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.ib::after{content:"";position:absolute;inset:calc((var(--shell-h,40px) - 44px)/2) 0}
.ib:hover,.ib[aria-expanded=true]{background:rgba(127,127,127,.18)}.ib:focus-visible{outline:2px solid currentColor;outline-offset:-2px}
.end ct-id{margin-right:4px}.me{margin-left:4px}.av{position:relative;display:grid;place-items:center;width:32px;height:32px;border-radius:50%;overflow:hidden;background:hsl(var(--hue,220) 42% 40%);color:#fff;font:700 15px/1 "Segoe UI",system-ui,sans-serif;user-select:none;-webkit-user-select:none}
.av.none{background:rgba(127,127,127,.35);color:inherit}.av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.dot{position:absolute;right:calc(50% - 18px);bottom:calc(50% - 18px);width:12px;height:12px;border-radius:50%;background:var(--off);box-shadow:0 0 0 2px var(--shell-bar,var(--ring,#fff))}
.d{--ring:#171b22}.dot.ok,.dot.busy{background:var(--ok)}.dot.wait{background:var(--wait)}.dot.bad{background:var(--bad)}.dot.busy{animation:p 1s ease-in-out infinite alternate}@keyframes p{to{opacity:.4}}
@media (prefers-reduced-motion:reduce){.dot.busy{animation:none}}`;
  const LAYER = `
:host{position:fixed;inset:0;z-index:2147481600;pointer-events:none}
.shield{position:fixed;inset:0;pointer-events:auto}
.menu{position:fixed;pointer-events:auto;min-width:200px;max-width:min(360px,calc(100vw / var(--z,1) - 16px));max-height:calc(100vh / var(--z,1) - 16px);overflow:auto;overscroll-behavior:contain;padding:6px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--fg);box-shadow:0 12px 34px rgb(0 0 0/.28)}
.mi{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:6px 12px;border-radius:8px;cursor:pointer;touch-action:manipulation}
.mi:hover,.mi:focus-visible{background:var(--soft)}.mi[aria-disabled=true]{opacity:.45;cursor:default}.mi .t{flex:1;min-width:0;overflow-wrap:anywhere}.mi .t small{display:block;color:var(--mut);font-size:.85em}.mi .k{color:var(--mut);font-size:.85em;white-space:nowrap}.mi .i{width:20px;color:var(--acc)}
@media (pointer:coarse){.mi .k{display:none}}
.sep{height:1px;margin:6px 8px;background:var(--line)}.mh{padding:8px 12px 4px;color:var(--mut);font-size:.82em;font-weight:650}
.who{width:min(320px,calc(100vw / var(--z,1) - 16px));padding:16px}.who .top{display:flex;align-items:center;gap:14px}.who .av{width:52px;height:52px;font-size:23px;flex:none;position:relative;display:grid;place-items:center;border-radius:50%;overflow:hidden;background:hsl(var(--hue,220) 42% 40%);color:#fff;font-weight:700}.who .av.none{background:var(--soft);color:var(--mut)}.who .av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.who .n{font-size:1.15em;font-weight:700;overflow-wrap:anywhere}.who .st{display:flex;align-items:baseline;gap:8px;margin:12px 0 14px;color:var(--mut)}.who .st i{flex:none;width:10px;height:10px;border-radius:50%;background:var(--off)}.who .st .ok,.who .st .busy{background:var(--ok)}.who .st .wait{background:var(--wait)}.who .st .bad{background:var(--bad)}.who .btns{display:grid;gap:8px}`;
  const PANEL = `
:host{position:fixed;inset:0;z-index:2147481500;pointer-events:none}
.p{position:fixed;pointer-events:auto;display:flex;flex-direction:column;width:min(440px,calc(100vw / var(--z,1) - 16px));max-height:calc(100vh / var(--z,1) - 16px);border-radius:14px;border:1px solid var(--line);background:var(--bg);color:var(--fg);box-shadow:0 18px 50px rgb(0 0 0/.32);overflow:hidden}
.p.sheet{inset:0;width:auto;max-height:none;border:0;border-radius:0;padding-bottom:env(safe-area-inset-bottom)}
.ph{flex:none;display:flex;align-items:center;gap:10px;min-height:52px;padding:0 6px 0 18px;border-bottom:1px solid var(--line)}.p.sheet .ph{padding-top:env(safe-area-inset-top)}
.ph h2{flex:1;margin:0;font-size:1.12em;font-weight:700}.x{all:unset;display:grid;place-items:center;width:44px;height:44px;border-radius:10px;cursor:pointer}.x:hover{background:var(--soft)}
.pb{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:4px 18px 22px}`;
  const ROWS = `
section{padding:14px 0 4px}section+section{border-top:1px solid var(--line)}
h3{margin:0 0 2px;font-size:1em;font-weight:700}.sn{margin:0 0 4px;color:var(--mut);font-size:.87em}
.r{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:9px 0;min-height:48px}.r .l{flex:1 1 9em;min-width:0}.r .l b{font-weight:600}.r .l small{display:block;color:var(--mut);font-size:.87em;overflow-wrap:anywhere}.r .c{flex:0 1 auto;display:flex;align-items:center;justify-content:flex-end;gap:8px;min-width:0;max-width:100%}
.r.wide .c{flex:1 1 100%;justify-content:flex-start}.r.note{min-height:0;padding:4px 0;color:var(--mut);font-size:.9em}
.sw{all:unset;box-sizing:border-box;position:relative;flex:none;width:52px;height:30px;border-radius:99px;background:var(--off);cursor:pointer;transition:background .15s}.sw::before{content:"";position:absolute;inset:-7px -4px}.sw::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgb(0 0 0/.35);transition:left .15s}.sw[aria-checked=true]{background:var(--ok)}.sw[aria-checked=true]::after{left:25px}.sw:disabled{opacity:.45;cursor:default}
.seg{display:inline-flex;flex-wrap:wrap;border:1px solid var(--line);border-radius:10px;overflow:hidden;max-width:100%}.seg button{all:unset;box-sizing:border-box;min-height:40px;padding:0 13px;display:grid;place-items:center;cursor:pointer;font-weight:500;font-size:.95em}.seg button+button{border-left:1px solid var(--line)}.seg button[aria-pressed=true]{background:var(--acc);color:var(--accfg);font-weight:650}.seg button:focus-visible{outline:2px solid var(--fg);outline-offset:-3px}
select,input[type=text]{min-height:42px;max-width:100%;padding:0 10px;border-radius:10px;border:1px solid var(--line);background:var(--bg)}
.am{display:flex;align-items:center;gap:10px;flex:1 1 100%}.r.amount .c{flex:1 1 12em}.am input{flex:1;min-width:90px;height:32px;margin:0;accent-color:var(--acc)}.am output{min-width:3.6em;text-align:right;font-variant-numeric:tabular-nums}
.pk{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;max-width:100%;min-height:42px;padding:0 6px 0 13px;border:1px solid var(--line);border-radius:10px;cursor:pointer;font-weight:600}.pk span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pk:hover{border-color:var(--acc)}
.norm{margin:4px 0 8px}details.adv{border-top:1px solid var(--line);margin-top:8px}details.adv>summary{list-style:none;display:flex;align-items:center;gap:8px;min-height:52px;font-weight:700;cursor:pointer;color:var(--acc)}details.adv>summary::-webkit-details-marker{display:none}details.adv>summary .i{transition:transform .12s}details.adv[open]>summary .i{transform:rotate(90deg)}
dl{display:grid;grid-template-columns:auto 1fr;gap:3px 14px;margin:6px 0;font-size:.9em}dt{color:var(--mut)}dd{margin:0;overflow-wrap:anywhere}`;
  const AWAY = `
:host{display:block}.w{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:min(60vh,420px);padding:24px;text-align:center;color:var(--fg);background:transparent}
.w i{width:22px;height:22px;border-radius:50%;background:var(--off)}.w h2{margin:4px 0 0;font-size:1.35em;font-weight:700}.w p{margin:0;max-width:30em;color:var(--mut)}.w .b{margin-top:8px}
.line{display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:10px;background:var(--soft);color:var(--fg)}.line i{flex:none;width:10px;height:10px;border-radius:50%;background:var(--off)}.line span{flex:1;min-width:0}`;

  const dark = () => (O.dark !== undefined ? !!O.dark : L() ? L().dark : root.matchMedia("(prefers-color-scheme: dark)").matches);
  const themed = new Set();   // every ".s" box on the page: light or dark with the look
  function box(cls) { const e = h("div.s" + (cls ? "." + cls : "")); e.classList.toggle("d", dark()); themed.add(e); return e; }
  const paint = () => { for (const e of themed) { if (e.isConnected || e.keep) e.classList.toggle("d", dark()); else themed.delete(e); } };
  function layer(css, name) {
    const host = h("div", { class: "shell-" + name }), sr = host.attachShadow({ mode: "open" }), b = box();
    sr.append(Object.assign(doc.createElement("style"), { textContent: CSS + css }), b);
    // (its keys are its own: a page that takes Space or Enter on document must not take them from a control in here)
    host.addEventListener("keydown", (e) => { if (e.key !== "Escape") e.stopPropagation(); });
    (doc.fullscreenElement || doc.body).append(host);
    b.style.setProperty("--z", String(zoomAt(host)));
    return { host, sr, b };
  }
  // A page that zooms its body ("Size of everything") zooms these layers too: what is measured on the screen
  // (getBoundingClientRect, innerWidth, a pointer's place) is divided by it before it becomes a place in here.
  const zoomAt = (e) => (e && e.currentCSSZoom) || parseFloat(root.getComputedStyle(doc.body).zoom) || 1;

  // ---- who is at this browser, and how the PC is ----------------------------------------------------------------------
  const hue = (s) => { let n = 0; for (const c of String(s)) n = (n * 31 + c.codePointAt(0)) % 360; return n; };
  const KIND = { main: "Main admin", admin: "Admin", guest: "Guest" };
  function account() {
    const R = relay();
    if (R && R.account) return R.account();
    try { return JSON.parse(root.localStorage.getItem("relay-account") || "null"); } catch (e) { return null; }
  }
  const relay = () => O.relay || (O.cloud && O.cloud.R) || null;   // (R: the cloud kit's relay client)
  const nameOf = (a) => (!a ? "" : a.kind === "guest" && !/\d/.test(a.name) && a.number ? "guest " + a.number : a.name);
  function avatar(a, cls) {
    const e = h("span.av" + (cls || ""));
    if (!a) { e.classList.add("none"); e.append(icon("person", 20)); return e; }
    e.style.setProperty("--hue", hue(a.id || a.name));
    e.append(a.kind === "guest" ? "G" : (Array.from(String(nameOf(a)).trim())[0] || "?").toUpperCase());
    const base = relay() && relay().base;
    if (base && a.id) {
      let v = ""; try { v = root.localStorage.getItem("relay-picture") || ""; } catch (x) {}
      const img = new Image(); img.alt = ""; img.onload = () => { if (img.naturalWidth) e.append(img); };
      img.src = `${base}/svc/files/picture/${encodeURIComponent(a.id)}?v=${encodeURIComponent(v)}`;
    }
    return e;
  }
  const pcName = () => { const R = relay(), n = R && R.pcName ? R.pcName() : ""; return n && n !== "your PC" ? n : "Jon's desktop"; };
  // { tone: "ok" | "busy" | "wait" | "bad" | "off" | "", words }
  function state() {
    if (typeof O.state === "function") return O.state() || { tone: "", words: "" };
    if (O.cloud && O.cloud.state) { const s = O.cloud.state; return { tone: s.tone || "off", words: (s.words || []).join(" ") }; }
    const R = relay(), s = R && R.status ? R.status.state : "";
    if (!R) return { tone: "", words: "" };
    if (s === "connected" || s === "ready") return { tone: "ok", words: "Connected to " + pcName() };
    if (s === "starting") return { tone: "busy", words: R.status.why || "Starting…" };
    if (s === "off") return { tone: "off", words: away.words({ kind: "off", info: R.status.info }).head };
    if (s === "offline") return { tone: "off", words: `Can't reach ${pcName()}.` };
    if (s === "reload") return { tone: "wait", words: "This page is out of date: reload it." };
    return R._me ? { tone: "ok", words: "Connected to " + pcName() } : { tone: "off", words: "Not connected yet" };
  }
  function openAccount() {
    if (O.account) return O.account();
    if (O.cloud && O.cloud.account) return O.cloud.account();
    const live = root.location.href.startsWith(SITE) || /^https?:\/\/(127\.0\.0\.1|localhost)/.test(root.location.href);
    const url = live ? new URL("../settings/account.html", root.location.href.split("#")[0]).href : SITE + "settings/account.html";
    if (root.WindowKit) root.WindowKit.open(url, { title: "Account", name: "account", width: 440, height: 660 }); else root.open(url, "_blank", "noopener");
  }
  function whoCard(anchor) {
    const a = account(), s = state();
    const go = (words, main) => h("button.b" + (main ? ".main" : ""), { type: "button", text: words, on: { click: () => { closeMenu(); openAccount(); } } });
    const card = h("div.who", null, h("div.top", null, avatar(a), h("div", null, h("div.n", { text: a ? nameOf(a) : "Not signed in" }), a && KIND[a.kind] ? h("div", { text: KIND[a.kind], style: "color:var(--mut);font-size:.9em" }) : null)),
      s.words ? h("div.st", null, h("i." + (s.tone || "off")), h("span", { text: s.words })) : h("div", { style: "height:14px" }),
      h("div.btns", null, !a ? go("Sign in", true) : a.kind === "guest" ? go("Set up user", true) : go("Account", true)));
    popup(anchor, card);
  }

  // ---- menus --------------------------------------------------------------------------------------------------------
  let open = null;   // { l, anchor }
  function closeMenu(pressed) {
    if (!open) return;
    const m = open; open = null;
    if (m.anchor && m.anchor.setAttribute) m.anchor.setAttribute("aria-expanded", "false");
    if (m.stop) m.stop();
    if (pressed) { m.panel.remove(); setTimeout(() => m.l.host.remove(), 1500); } else m.l.host.remove();
    if (!pressed && m.back && m.back.focus) try { m.back.focus({ preventScroll: true }); } catch (e) {}
  }
  function popup(anchor, content, at) {
    const same = open && open.anchor === anchor;
    closeMenu();
    if (same) return null;
    const l = layer(LAYER, "layer"), shield = h("div.shield"), panel = h("div.menu", { tabindex: "-1" }, content), eat = (e) => { e.preventDefault(); e.stopPropagation(); };
    // the rule for every menu (Jon, 2026-11-12): a press beside it only closes it. The layer stays until that press's
    // click has come and been stopped: a click goes to whatever is under the finger when it lifts.
    shield.addEventListener("pointerdown", (e) => { eat(e); closeMenu(true); });
    for (const t of ["pointerup", "mousedown", "touchstart"]) shield.addEventListener(t, eat, { passive: false });
    shield.addEventListener("click", (e) => { eat(e); closeMenu(); l.host.remove(); });
    shield.addEventListener("contextmenu", (e) => { eat(e); closeMenu(); l.host.remove(); });
    l.b.append(shield, panel);
    const place = () => {
      const z = zoomAt(l.host), W = root.innerWidth / z, H = root.innerHeight / z, m = anchor && anchor.getBoundingClientRect && !at ? anchor.getBoundingClientRect() : null;
      const r = at ? { left: at.x / z, right: at.x / z, top: at.y / z, bottom: at.y / z } : m ? { left: m.left / z, right: m.right / z, top: m.top / z, bottom: m.bottom / z } : { left: W - 8, right: W - 8, top: 8, bottom: 8 };
      const w = panel.offsetWidth, hh = panel.offsetHeight, right = r.left + r.right > W;
      panel.style.left = Math.max(8, Math.min(right ? r.right - w : r.left, W - w - 8)) + "px";
      panel.style.top = Math.max(8, r.bottom + 6 + hh <= H - 8 ? r.bottom + 6 : r.top - hh - 6 >= 8 ? r.top - hh - 6 : H - hh - 8) + "px";
    };
    const key = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeMenu(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const all = [...panel.querySelectorAll(".mi:not([aria-disabled=true]), button.b")], i = all.indexOf(l.sr.activeElement);
      if (all.length) { e.preventDefault(); e.stopPropagation(); all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length].focus(); }
    };
    root.addEventListener("keydown", key, true);
    root.addEventListener("resize", closeSoon);
    const back = doc.activeElement;
    open = { l, panel, anchor, back: back && back !== doc.body ? back : null, stop() { root.removeEventListener("keydown", key, true); root.removeEventListener("resize", closeSoon); } };
    if (anchor && anchor.setAttribute) anchor.setAttribute("aria-expanded", "true");
    place();
    const first = panel.querySelector(".mi:not([aria-disabled=true]), button.b");
    (first || panel).focus({ preventScroll: true });
    return panel;
  }
  const closeSoon = () => closeMenu();
  // items: { text, sub, key, id ("482i": its number, a click on that copies it; "" = new), on (a tick), off (cannot be used now), run }, "-" (a line), { head: "words" }; null is left out
  function menu(anchor, items, at) {
    const kids = [];
    for (const it of (typeof items === "function" ? items() : items) || []) {
      if (!it) continue;
      if (it === "-") { if (kids.length && !kids[kids.length - 1].classList.contains("sep")) kids.push(h("div.sep")); continue; }
      if (it.head) { kids.push(h("div.mh", { text: it.head })); continue; }
      const tick = it.on !== undefined;
      kids.push(h("button.mi", { type: "button", role: tick ? "menuitemcheckbox" : "menuitem", "aria-checked": tick ? String(!!it.on) : null, "aria-disabled": it.off ? "true" : null, title: typeof it.off === "string" ? it.off : null,
        on: { click: () => { if (it.off) return; closeMenu(); if (it.run) it.run(); } } },
      tick ? (it.on ? icon("tick", 18) : h("span.i")) : null, h("span.t", null, it.text, typeof it.off === "string" ? h("small", { text: it.off }) : it.sub ? h("small", { text: it.sub }) : null), it.id !== undefined && it.id !== null ? h("ct-id", { n: it.id || null, name: it.text }) : null, it.key ? h("span.k", { text: it.key }) : null));
    }
    while (kids.length && kids[kids.length - 1].classList.contains("sep")) kids.pop();
    const list = h("div", { role: "menu" }, kids);
    return popup(anchor, list, at);
  }

  // ---- windows of the page itself: the settings, "Keys" -------------------------------------------------------------
  // On a computer at the right, under the bar, open until closed (so a change is seen while it is made); on a phone a
  // sheet over everything, and the phone's Back closes it (a step in the history that never stays behind).
  let win = null;
  function openWindow(title, body, o) {
    o = o || {};
    if (win) win.close();
    const l = layer(PANEL + ROWS, "panel"), back = doc.activeElement;
    const p = h("div.p", { role: "dialog", "aria-label": title, tabindex: "-1" }, h("div.ph", null, h("h2", { text: title }), o.id ? h("ct-id", { n: o.id[0] + "w", name: o.id[1] }) : null, h("button.x", { type: "button", "aria-label": "Close", title: "Close (Escape)", on: { click: () => me.close() } }, icon("close"))), h("div.pb", null, body));
    l.b.append(p);
    let step = false;
    const place = () => {
      const sheet = phone();
      p.classList.toggle("sheet", sheet);
      if (sheet) { p.style.cssText = ""; if (!step) try { root.history.pushState(Object.assign({}, root.history.state, { shellSheet: 1 }), ""); step = true; } catch (e) {} return; }
      if (o.wide) {   // (much to read: in the middle, as wide as reads well)
        const z = zoomAt(l.host), W = root.innerWidth / z, H = root.innerHeight / z, wide = Math.min(700, W - 16);
        l.b.style.setProperty("--z", String(z));
        p.style.width = wide + "px"; p.style.left = Math.round((W - wide) / 2) + "px"; p.style.right = "auto"; p.style.top = Math.min(56, H * 0.06) + "px"; p.style.maxHeight = H - Math.min(56, H * 0.06) - 12 + "px"; p.style.height = "min(860px, " + (H - Math.min(56, H * 0.06) - 12) + "px)";
        return;
      }
      const z = zoomAt(l.host), W = root.innerWidth / z, H = root.innerHeight / z, a = o.anchor && o.anchor.isConnected ? o.anchor.getBoundingClientRect() : null, top = Math.min(a ? a.bottom / z + 8 : 60, H - 260);
      l.b.style.setProperty("--z", String(z));
      p.style.top = Math.max(8, top) + "px"; p.style.right = Math.max(8, a ? W - a.right / z - 40 : 8) + "px"; p.style.maxHeight = H - Math.max(8, top) - 8 + "px";
    };
    const pop = () => { if (step && !(root.history.state && root.history.state.shellSheet)) { step = false; me.close(); } };
    const key = (e) => { if (e.key === "Escape" && !e.defaultPrevented && !open && !(root.WindowKit && root.WindowKit.windows.length)) { e.preventDefault(); me.close(); } };
    const me = win = {
      el: p, title, place, close() {
        if (win !== me) return;
        win = null;
        root.removeEventListener("resize", place); root.removeEventListener("popstate", pop); root.removeEventListener("keydown", key);
        l.host.remove();
        if (step && root.history.state && root.history.state.shellSheet) root.history.back();
        if (o.anchor) o.anchor.setAttribute("aria-expanded", "false");
        if (back && back.focus && back.isConnected) try { back.focus({ preventScroll: true }); } catch (e) {}
        if (o.onClose) o.onClose();
      },
    };
    root.addEventListener("resize", place); root.addEventListener("popstate", pop); root.addEventListener("keydown", key);
    if (o.anchor) o.anchor.setAttribute("aria-expanded", "true");
    place();
    p.focus({ preventScroll: true });
    return me;
  }

  // ---- the settings ---------------------------------------------------------------------------------------------------
  // A row: { kind, label, help, get(), set(v), when(), def }; kinds: switch, choice, amount, pick, button, text, note, custom.
  let drawn = [];   // the rows on the screen: { sync() }
  const val = (x, ...a) => (typeof x === "function" ? x(...a) : x);
  function row(r) {
    if (!r) return null;
    if (r instanceof Node) return r;
    if (typeof r === "string") r = { kind: "note", text: r };
    const kind = r.kind || (r.options ? "choice" : r.max !== undefined ? "amount" : r.run ? "button" : r.el ? "custom" : "switch");
    const small = h("small"), label = h("div.l", null, h("b", { text: val(r.label) || "" }), small), c = h("div.c");
    const e = h("div.r." + kind + (r.wide ? ".wide" : ""), null, kind === "note" || (kind === "custom" && !r.label) ? null : label, c);
    let sync = () => {};
    const put = async (v) => { try { await r.set(v); } catch (x) { console.error(x); } refresh(); };
    if (kind === "note") { e.replaceChildren(val(r.text)); sync = () => { e.textContent = val(r.text); }; }
    else if (kind === "switch") {
      const b = h("button.sw", { type: "button", role: "switch", "aria-label": val(r.label) });
      b.addEventListener("click", () => put(b.getAttribute("aria-checked") !== "true"));
      label.addEventListener("click", () => { if (!b.disabled) b.click(); });
      c.append(b); sync = () => { b.setAttribute("aria-checked", String(!!r.get())); b.disabled = !!val(r.off); };
    } else if (kind === "choice") {
      const opts = val(r.options), short = !r.list && opts.length <= 4 && opts.reduce((n, o) => n + String(o[1]).length, 0) <= 38;
      if (short) {
        const seg = h("div.seg", { role: "group", "aria-label": val(r.label) }, opts.map(([v, words]) => { const b = h("button", { type: "button", text: words, on: { click: () => put(v) } }); b.v = v; return b; }));
        c.append(seg); sync = () => { const now = r.get(); for (const b of seg.children) { b.setAttribute("aria-pressed", String(b.v === now)); b.disabled = !!val(r.off); } };
      } else {
        const s = h("select", { "aria-label": val(r.label) }, opts.map(([v, words], i) => h("option", { value: String(i), text: words })));
        s.addEventListener("change", () => put(opts[Number(s.value)][0]));
        c.append(s); sync = () => { s.value = String(opts.findIndex((o) => o[0] === r.get())); s.disabled = !!val(r.off); };
      }
    } else if (kind === "amount") {
      const words = (v) => (r.show ? r.show(v) : v + (r.unit || "")), i = h("input", { type: "range", min: r.min, max: r.max, step: r.step || 1, "aria-label": val(r.label) }), o = h("output");
      let mine = false;
      i.addEventListener("input", () => { mine = true; o.textContent = words(Number(i.value)); if (r.live) r.set(Number(i.value)); });
      i.addEventListener("change", () => { mine = false; put(Number(i.value)); });
      c.append(h("div.am", null, i, o)); sync = () => { if (mine) return; i.value = r.get(); o.textContent = words(r.get()); i.disabled = !!val(r.off); };
    } else if (kind === "pick") {
      const t = h("span"), b = h("button.pk", { type: "button", on: { click: () => r.run(b) } }, t, icon("next", 18));
      c.append(b); sync = () => { t.textContent = val(r.value) || "Choose…"; b.disabled = !!val(r.off); };
    } else if (kind === "button") {
      const b = h("button.b.small", { type: "button", text: val(r.text) || val(r.label) });
      if (r.twice) twice(b, r.twice, () => { r.run(b); refresh(); }); else b.addEventListener("click", () => { r.run(b); refresh(); });
      label.querySelector("b").textContent = val(r.about) || (r.text ? val(r.label) : "") || "";   // (about: what stands at its left)
      c.append(b); sync = () => { b.disabled = !!val(r.off); };
    } else if (kind === "text") {
      const i = h("input", { type: "text", "aria-label": val(r.label), placeholder: r.placeholder || "" });
      i.addEventListener("change", () => put(i.value)); c.append(i); sync = () => { if (i.getRootNode().activeElement !== i) i.value = r.get() || ""; };
    } else { const x = val(r.el); if (r.css) c.append(Object.assign(doc.createElement("style"), { textContent: r.css })); if (x) c.append(x); if (!r.label) c.style.flex = "1 1 100%"; if (r.sync) sync = r.sync; }
    const all = () => { const help = val(r.help); small.textContent = help || ""; small.hidden = !help; e.hidden = r.when ? !r.when() : false; sync(); };
    all();
    drawn.push({ e, sync: all });
    return e;
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function section(s) {
    const rows = (val(s.rows) || []).filter(Boolean), e = h("section", { "data-part": s.title || "" }, s.title ? h("h3", { text: s.title }) : null, s.note ? h("p.sn", { text: s.note }) : null, rows.map(row));
    const defs = rows.filter((r) => r.def !== undefined && r.set && r.get);
    if (defs.length || s.reset) {
      const b = h("button.b.small.norm", { type: "button", text: "Back to normal", on: { click: async () => { for (const r of defs) if (!same(r.get(), r.def)) await r.set(r.def); if (s.reset) await s.reset(); refresh(); } } });
      e.append(b);
      drawn.push({ e: b, sync: () => { b.hidden = !(s.changed ? s.changed() : defs.some((r) => (!r.when || r.when()) && !same(r.get(), r.def))); } });
      drawn[drawn.length - 1].sync();
    }
    return e;
  }
  function lookPart() {
    const rows = [];
    if (O.light !== false && L()) rows.push({ kind: "choice", label: "Light or dark", options: [["auto", "Automatic"], ["light", "Light"], ["dark", "Dark"]], get: () => L().get().light, set: (v) => L().set({ light: v }), def: "auto" });
    if (O.size && L()) rows.push({ kind: "amount", label: "Size of everything", min: L().SIZES[0], max: L().SIZES[1], step: 5, unit: "%", get: () => L().get().size, set: (v) => L().set({ size: v }), def: 100 });
    const shared = rows.length;
    rows.push(...(val(O.lookRows) || []));
    return rows.length ? { title: "Look", note: shared ? (shared > 1 ? "Light or dark and the size count for all programs on this device." : `${rows[0].kind === "amount" ? "The size" : "Light or dark"} counts for all programs on this device.`) : "", rows } : null;
  }
  function debugPart() {
    const facts = [["This program", `${O.name || doc.title} ${val(O.version) || (root.AppsKit && root.AppsKit.version ? root.AppsKit.version.own : "")}`.trim()], ["Apps kit", root.AppsKit ? root.AppsKit.VERSION : ""],
      ["Signed in as", (() => { const a = account(); return a ? nameOf(a) + (KIND[a.kind] ? ` (${KIND[a.kind].toLowerCase()})` : "") : "nobody"; })()], ["State", state().words]].filter((f) => f[1]);
    return { title: "Debug", rows: [h("dl", null, facts.map(([k, v]) => [h("dt", { text: k }), h("dd", { text: v })]))].concat(val(O.debug) || []) };
  }
  function body() {
    drawn = [];
    const own = (val(O.settings) || []).filter(Boolean), sound = O.sound ? (() => { const s = val(O.sound); return Array.isArray(s) ? { title: "Sound and voice", rows: s.filter((r) => !(r && r.advanced)), adv: s.filter((r) => r && r.advanced) } : s && s.rows ? Object.assign({ title: "Sound and voice" }, s) : null; })() : null;
    const talk = micRow();
    if (talk && sound) sound.rows = (sound.rows || []).concat(talk);
    const front = [lookPart(), sound || (talk ? { title: "Sound and voice", rows: [talk] } : null), ...own.filter((s) => !s.advanced)].filter(Boolean), deep = [...(sound && sound.adv && sound.adv.length ? [{ title: "Sound and voice", rows: sound.adv }] : []), ...own.filter((s) => s.advanced), debugPart()];
    return [front.map(section), h("details.adv", null, h("summary", null, icon("next", 18), "Advanced"), deep.map(section))];
  }
  function settings(part, anchor) {
    if (win && win.isSettings && !part) { win.close(); return null; }
    const a = anchor || gearOf(), w = openWindow("Settings", body(), { anchor: a, id: pageOf(progId(), "panel") });
    w.isSettings = true;
    if (part) { const e = [...w.el.querySelectorAll("[data-part]")].find((x) => x.dataset.part === part); if (e) { const d = e.closest("details"); if (d) d.open = true; e.scrollIntoView({ block: "start" }); } }
    return w;
  }
  const gearOf = () => { for (const e of doc.querySelectorAll("shell-end")) if (e.offsetParent !== null || e.getClientRects().length) return e._gear; return null; };
  function rowsElement(sections) {   // a page's own settings, in the page (the Settings program)
    const host = h("div"), sr = host.attachShadow({ mode: "open" }), b = box();
    sr.append(Object.assign(doc.createElement("style"), { textContent: CSS + ROWS + ".s section:first-child{padding-top:0}" }), b);
    b.append(...(Array.isArray(sections) && sections.length && (sections[0].rows || sections[0].title) ? sections : [{ rows: sections }]).map(section));
    return host;
  }

  // ---- a second tap ----------------------------------------------------------------------------------------------------
  function twice(btn, words, fn) {
    const own = btn.textContent;
    let until = 0, t = 0;
    const calm = () => { until = 0; clearTimeout(t); btn.textContent = own; btn.classList.remove("armed"); };
    btn.addEventListener("click", (e) => {
      const now = Date.now();
      if (now < until - 2500) return;   // (the second half of a double click)
      if (now < until) { calm(); fn(e); return; }
      until = now + 3000; btn.textContent = words; btn.classList.add("armed"); clearTimeout(t); t = setTimeout(calm, 3000);
    });
    return btn;
  }

  // ---- the PC is away, or may not be used -------------------------------------------------------------------------------
  function away(where, o) {
    o = o || {};
    back(where);
    const w = away.words(o), host = h("div", { class: "shell-away" }), sr = host.attachShadow({ mode: "open" }), b = box();
    sr.append(Object.assign(doc.createElement("style"), { textContent: CSS + AWAY }), b);
    const btn = o.retry ? h("button.b" + (o.line ? ".small" : ""), { type: "button", text: "Try again", on: { click: async () => { btn.disabled = true; try { await o.retry(); } finally { btn.disabled = false; } } } }) : null;
    // line: true = something is on the screen already and stays: one line above it
    b.append(o.line ? h("div.line", { role: "status" }, h("i"), h("span", { text: w.head }), btn) : h("div.w", { role: "status" }, h("i"), h("h2", { text: w.head }), h("p", { text: w.text }), btn));
    o.line ? where.prepend(host) : where.append(host);
    return host;
  }
  // o: what relay-client answered ({ why, kind, info, status }), or nothing
  away.words = (o) => {
    o = o || {};
    const pc = pcName(), self = o.retry === undefined && !o.waits ? "" : " Trying again by itself.";
    if (o.kind === "offline" || root.navigator.onLine === false) return { head: "No internet here.", text: "This device is offline." + self };
    if (o.kind === "off" && o.info && o.info.on === false) return { head: `PC Relay is switched off on ${pc}.`, text: "It is switched on at the computer." + self };
    if (o.kind === "reload") return { head: "This page is out of date.", text: "Reload it." };
    return { head: `Can't reach ${pc}.`, text: "It may be off or asleep, or there is no internet here." + self };
  };
  function back(where) { for (const e of [...where.children]) if (e.classList.contains("shell-away")) e.remove(); }
  // need: "signin" (nobody is signed in), "right" (this person may not), "offer" (the PC does not offer it)
  function gate(where, o) {
    back(where);
    const a = account(), what = o.program || O.name || "this", pc = pcName(), main = a && a.kind === "main";
    const T = o.need === "signin" ? { head: `Sign in to use ${what}.`, text: "", btn: "Sign in" }
      : o.need === "right" && !main ? { head: `${nameOf(a) || "You"} may not use ${what}.`, text: "Jon can allow it in Settings.", btn: "Switch user" }
      : { head: `${what} is not running on ${pc}.`, text: main ? "It is not in PC Relay's list of programs, or it is switched off there (Settings, Programs)." : "Try again later.", btn: "" };
    const host = h("div", { class: "shell-away" }), sr = host.attachShadow({ mode: "open" }), b = box();
    sr.append(Object.assign(doc.createElement("style"), { textContent: CSS + AWAY }), b);
    b.append(h("div.w", { role: "status" }, h("h2", { text: T.head }), T.text ? h("p", { text: T.text }) : null, T.btn ? h("button.b.main", { type: "button", text: T.btn, on: { click: openAccount } }) : o.retry ? h("button.b", { type: "button", text: "Try again", on: { click: o.retry } }) : null));
    where.append(host);
    return host;
  }

  // ---- <shell-end> -----------------------------------------------------------------------------------------------------
  const ends = new Set();
  class End extends HTMLElement {
    constructor() {
      super();
      const sr = this.attachShadow({ mode: "open" });
      this._b = box("end"); this._b.keep = true;
      this._id = bigChip();   // where you are, or what is open (ids.js)
      this._more = h("button.ib.more", { type: "button", "aria-label": "More", title: "More", "aria-haspopup": "menu", "aria-expanded": "false", on: { click: () => { plug(); menu(this._more, moreAll); } } }, icon("more"));
      this._gear = h("button.ib.gear", { type: "button", "aria-label": "Settings", title: "Settings", "aria-haspopup": "dialog", "aria-expanded": "false", on: { click: () => settings("", this._gear) } }, icon("gear"));
      this._me = h("button.ib.me", { type: "button", "aria-haspopup": "menu", "aria-expanded": "false", on: { click: () => whoCard(this._me) } });
      this._b.append(this._id, this._more, this._gear, this._me);
      sr.append(Object.assign(doc.createElement("style"), { textContent: CSS + END }), this._b);
      for (const t of ["keydown", "keypress", "keyup"]) sr.addEventListener(t, (e) => { if (e.key === "Enter" || e.key === " ") e.stopPropagation(); });
    }
    connectedCallback() { ends.add(this); this.draw(); drawHere(); }
    disconnectedCallback() { ends.delete(this); }
    draw() {
      const a = account(), s = state(), items = O.more ? (typeof O.more === "function" ? null : O.more) : [];
      this._more.hidden = (!O.more || (items && !items.length)) && !voiceMay();
      this._gear.hidden = O.settings === false;
      this._me.hidden = O.person === false;
      const who = JSON.stringify([a, relay() && relay().base, (() => { try { return root.localStorage.getItem("relay-picture"); } catch (e) { return ""; } })()]);
      if (who !== this._who) { this._who = who; for (const x of this._me.querySelectorAll(".av")) x.remove(); this._me.prepend(avatar(a)); }
      let dot = this._me.querySelector(".dot");
      if (!s.tone) { if (dot) dot.remove(); } else { if (!dot) this._me.append(dot = h("span.dot")); dot.className = "dot " + s.tone; }
      const words = (a ? nameOf(a) : "Not signed in") + (s.words ? " · " + s.words : "");
      this._me.title = words; this._me.setAttribute("aria-label", "You: " + words);
    }
  }

  function refresh() {
    paint();
    if (win && !phone()) win.place();
    for (const e of ends) e.draw();
    drawn = drawn.filter((r) => r.e.isConnected || !r.e.parentNode);
    for (const r of drawn) try { r.sync(); } catch (e) { console.error(e); }
  }
  function setup(o) {
    O = Object.assign({}, O, o || {});
    for (const off of relayOff) try { off(); } catch (e) {}
    relayOff = [];
    const R = relay();
    if (R && R.on) relayOff.push(R.on("account", () => { person(); refresh(); }), R.on("status", refresh));
    if (O.cloud && O.cloud.on) { const off = O.cloud.on("state", refresh); if (typeof off === "function") relayOff.push(off); }
    refresh();
    drawHere();
  }
  root.addEventListener("storage", (e) => { if (e.key === "relay-picture" || e.key === "relay-account" || e.key === null) { if (e.key !== "relay-picture") person(); refresh(); } });
  if (L()) L().on(() => { if (whoWas && whoId() === whoWas) lookOf(); refresh(); });
  root.addEventListener("online", refresh); root.addEventListener("offline", refresh);

  // ---- at each visit, on the live site: this device's mark, and "Please choose a password" ----------------------------
  // Jon's rules of 2026-12-22 (PC Relay 3.6): somebody without a password signs in only on a device the PC knows, by a
  // mark the browser keeps (localStorage "relay-mark", never deleted). A page with a new relay client fetches it by itself;
  // for all others this does, once. And who has no password is asked for one, in a friendly way: at most once a day
  // (askpw: { id, until }, for each person), never while somebody types or a window is open; "Later" is always there.
  const kept = (k) => { try { return JSON.parse(root.localStorage.getItem(k) || "null") || {}; } catch (e) { return {}; } };
  const keep = (k, v) => { try { root.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  // ---- saved for the person, never for everybody (Jon, 2026-12-22) ----
  // Each of these stands under "ct:<person>:<name>" in this browser: look, used (Last used), last (what was open), seen (what is new), mic,
  // askpw. "nobody" = no one is signed in. They belong to this device too (WEB-APP-CONVENTIONS.md, "Saved for the person", 7): the size
  // chosen on the PC does not come along to the phone, so they are not sent anywhere.
  const whoId = () => { const a = account(); return a && a.id ? String(a.id) : "nobody"; };
  const mineKey = (k, who) => `ct:${who || whoId()}:${k}`, keptMine = (k) => kept(mineKey(k)), keepMine = (k, v) => keep(mineKey(k), v);
  const raw = (k) => { try { return root.localStorage.getItem(k); } catch (e) { return null; } }, put1 = (k, v) => { try { if (v === null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, v); } catch (e) {} };
  const MINE = ["used", "last", "seen", "mic", "askpw", "look"];
  let whoWas = "";
  // What was kept for everybody until 2026-12-22 goes to who is here now, once ("ct-moved" says to whom). What "nobody" chose becomes the
  // person's who signs in, where they have nothing yet; the next person does not get it.
  function claim() {
    const who = whoId();
    if (!kept("ct-moved").id) {
      let any = false;
      for (const k of MINE) { const old = raw("ct-" + k); if (old !== null && k !== "look") { any = true; if (raw(mineKey(k)) === null) put1(mineKey(k), old); if (raw(mineKey(k)) !== null) put1("ct-" + k, null); } }
      if (any || raw("ct-look") !== null) keep("ct-moved", { id: who, at: Date.now() });
    }
    if (who !== "nobody") for (const k of MINE) { const n = mineKey(k, "nobody"), old = raw(n); if (old !== null) { if (raw(mineKey(k)) === null) put1(mineKey(k), old); put1(n, null); } }
  }
  // The look: pages read "ct-look" before anything is drawn (look.js, also the copies in pages built long ago), so that is always the look of
  // who is here now ("ct-look-of"); each person's own stands beside it. Somebody else signs in: theirs takes its place at once, in every tab.
  function lookOf() {
    const l = L(), who = whoId(), of = raw("ct-look-of");
    if (!l) return;
    const now = () => { const g = l.get(); return JSON.stringify({ light: g.light, size: g.size }); };
    if (of !== who) {
      const own = raw(mineKey("look"));
      if (own === null && (of === null || of === "nobody")) put1(mineKey("look"), now());   // (chosen before anybody was asked for: it stays)
      else { let g = null; try { g = JSON.parse(own || "null"); } catch (e) {} l.set({ light: (g && g.light) || "auto", size: (g && g.size) || 100 }); }
      put1("ct-look-of", who);
    } else put1(mineKey("look"), now());
  }
  function person() {   // at the start, and whenever somebody signs in, out or switches, here or in another tab
    const who = whoId();
    if (who === whoWas) return;
    whoWas = who; claim(); lookOf(); used();
    root.dispatchEvent(new Event("ct-person"));   // (the start page draws "Last used" anew: it was there before this file)
  }
  const HOUR = 3600000, MIN = 5;
  let pcAt = "";
  async function ask(path, json, anybody) {   // one request to the PC, as this browser's person: { status, d } or null
    const pass = kept("relay-pass").pass, app = O.app === "apps" ? "" : O.app || ((doc.querySelector("apps-button") || { getAttribute() {} }).getAttribute("app") || "");   // ("apps", the start page, is no program of the PC's list)
    try {
      if (!pcAt) { const R = relay(); pcAt = (R && R.base) || (await (await root.fetch(SITE + "relay.json", { cache: "no-store" })).json()).address || ""; }
      if ((!pass && !anybody) || !/^https:\/\/|^http:\/\/(127\.0\.0\.1|localhost)(:|$)/.test(pcAt)) return null;
      const r = await root.fetch(pcAt.replace(/\/+$/, "") + (path[0] === "/" ? path : "/relay/" + path), { method: json ? "POST" : "GET", cache: "no-store", body: json ? JSON.stringify(json) : undefined,
        headers: Object.assign(pass ? { "X-Relay-Pass": pass } : {}, app ? { "X-Relay-Client": app + "/3" } : {}, json ? { "Content-Type": "application/json" } : {}) });
      let d = {};
      try { d = await r.json(); } catch (e) {}
      return kept("relay-pass").pass === pass ? { ok: r.ok, status: r.status, d: d || {} } : null;   // (signed out or switched meanwhile: not ours any more)
    } catch (e) { return null; }
  }
  // Has the main admin muted notifications here or everywhere (the bell in Home Link; Settings, Notifications)? A page that
  // rings by itself asks this first. No answer in time (a slow line, Home Link away): what it said last on this device counts, also one that came
  // too late the time before; a mute that has run out has run out. Never an answer yet, or another person: not muted.
  async function quiet() {
    const a = account();
    if (!a || a.kind !== "main") return false;
    const key = mineKey("mute"), said = ask("/svc/home-link/api/notify").then((r) => {
      if (!r || !r.ok || !r.d.mute) return null;
      const m = { all: r.d.mute.all || 0, here: (r.d.here && r.d.mute[r.d.here]) || 0 };
      keep(key, m); return m;
    });
    const m = (await Promise.race([said, new Promise((f) => setTimeout(() => f(null), 2500))])) || kept(key), on = (v) => v === true || v > Date.now() / 1000;
    return on(m.all) || on(m.here);
  }
  async function visit() {
    const a = account();
    const framed = root.CTPage.framed;
    if (framed || !a || !kept("relay-pass").pass || !root.location.href.startsWith(SITE) || /\/account\.html/.test(root.location.pathname)) return;
    if (!kept("relay-mark").mark && !(kept("ct-nomark").until > Date.now())) {
      const r = await ask("mark", {});
      if (r && r.ok && r.d.mark) { if (!kept("relay-mark").mark) keep("relay-mark", { mark: r.d.mark, at: Date.now() }); }
      else if (r) keep("ct-nomark", { until: Date.now() + HOUR });   // (a relay before 3.6 does not know the request)
    }
    const last = keptMine("askpw");
    if ((a.kind !== "user" && a.kind !== "admin") || (last.id === a.id && last.until > Date.now())) return;
    const r = await ask("me");
    if (!r || !r.ok || !r.d.min_password) return;   // the PC is away, or an older relay: the next visit
    if (!r.d.ask_password) { keepMine("askpw", { id: a.id, until: Date.now() + 6 * HOUR }); return; }
    const calm = () => { let e = doc.activeElement; while (e && e.shadowRoot && e.shadowRoot.activeElement) e = e.shadowRoot.activeElement; return !doc.hidden && !win && !open && !(root.WindowKit && root.WindowKit.windows.length) && !(e && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || e.isContentEditable) && (e.value || e.textContent)) && !doc.querySelector("dialog[open]"); };
    for (let i = 0; i < 120; i++) { if (calm()) return passwordCard(a); await new Promise((f) => setTimeout(f, 5000)); }
  }
  const CARD = `
:host{position:fixed;inset:0;z-index:2147483000}
.shade{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:14px;background:rgba(8,12,22,.55);overflow:auto}
.card{width:min(460px,100%);padding:24px;border-radius:18px;background:var(--bg);color:var(--fg);border:1px solid var(--line);box-shadow:0 24px 70px rgba(0,0,0,.45);font-size:18px;outline:none}
.card h2{margin:0 0 10px;font-size:25px;line-height:1.2}.card p{margin:0 0 14px}.card .n{font-size:16px;color:var(--mut)}
.pw{position:relative;margin:0 0 12px}.pw input{width:100%;height:56px;padding:0 92px 0 16px;border-radius:12px;border:2px solid var(--line);background:var(--bg);color:var(--fg);font-size:22px}
.pw input:focus{border-color:var(--acc);outline:none}.pw button{position:absolute;right:6px;top:8px;height:40px;padding:0 14px;border:0;border-radius:8px;background:none;color:var(--acc);font-weight:650;font-size:17px}
.say{min-height:1.4em;margin:0 0 8px!important;color:var(--bad,#d23b3b);font-weight:600}.say:empty{min-height:0;margin:0!important}
.two{display:flex;gap:10px}.two .b{flex:1;min-height:54px;font-size:18px}`;
  function passwordCard(a) {
    const l = layer(CARD, "ask"), back = doc.activeElement;
    const later = () => { keepMine("askpw", { id: a.id, until: Date.now() + 20 * HOUR }); done(); };
    const done = () => { l.host.remove(); if (back && back.focus && back.isConnected) try { back.focus({ preventScroll: true }); } catch (e) {} };
    const inp = h("input", { type: "password", "aria-label": "Your new password", autocomplete: "new-password", autocapitalize: "none", spellcheck: "false", maxlength: "200" });
    const show = h("button", { type: "button", text: "Show", on: { click: () => { const on = inp.type === "password"; inp.type = on ? "text" : "password"; show.textContent = on ? "Hide" : "Show"; inp.focus(); } } });
    const say = h("p.say", { role: "status" }), save = h("button.b.main", { type: "submit", text: "Save" });
    const form = h("form", null, h("div.pw", null, inp, show), h("p.n", { text: "5 letters or numbers, or more. Jon can see this password, so take one you don't use anywhere else." }), say,
      h("div.two", null, h("button.b", { type: "button", text: "Later", on: { click: later } }), save));
    const card = h("div.card", { role: "dialog", "aria-modal": "true", "aria-label": "Please choose a password", tabindex: "-1" }, h("h2", { text: "Please choose a password" }),
      h("p", { text: `Hello ${a.name}! With a password you can sign in on any phone or computer, and nobody else can use your name.` }), form);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (inp.value.length < MIN) { say.textContent = inp.value ? "That is too short: take 5 letters or numbers, or more." : "Type a password first."; inp.focus(); return; }
      save.disabled = true; say.textContent = "";
      const r = await ask("me", { password: inp.value });
      save.disabled = false;
      if (!r || !r.ok) { say.textContent = (r && r.d.why) || `${pcName()} did not answer. Try again, or press Later.`; return; }
      keepMine("askpw", { id: a.id, until: Date.now() + 24 * HOUR });
      card.replaceChildren(h("h2", { text: "Thank you!" }), h("p", { text: "From now on you sign in with your name and this password." }), h("div.two", null, h("button.b.main", { type: "button", text: "Good", on: { click: done } })));
      card.querySelector("button").focus();
    });
    // (its keys are not the page's: a letter typed here is no command there; Escape = Later)
    for (const t of ["keydown", "keypress", "keyup"]) card.addEventListener(t, (e) => { e.stopPropagation(); if (t === "keydown" && e.key === "Escape") { e.preventDefault(); if (card.contains(form)) later(); else done(); } });
    l.b.append(h("div.shade", null, card));
    (phone() ? card : inp).focus({ preventScroll: true });
  }
  // ---- Cool tools as an app on this device (2026-12-22): its own icon, no address bar, opens without internet ------------
  // sw.js keeps the last copy of what was used (its first lines say the one rule: the newest version comes first). The
  // browser's own offer to install is caught and shown where somebody looks for it (the start page, Settings: This device),
  // never by itself.
  let offer = null, taken = false;   // taken: accepted on this page (the browser may offer it once more before it is done)
  const appSubs = new Set(), tellApp = () => { for (const fn of appSubs) try { fn(); } catch (e) { console.error(e); } };
  const app = {
    get can() { return !!offer && !taken; },
    get here() { return root.matchMedia("(display-mode: standalone)").matches || root.navigator.standalone === true; },
    async install() { const o = offer; if (!o) return false; offer = null; o.prompt(); const r = await o.userChoice.catch(() => null); taken = !!(r && r.outcome === "accepted"); tellApp(); return taken; },
    on(fn) { appSubs.add(fn); return () => appSubs.delete(fn); },
  };
  root.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); offer = e; tellApp(); });
  // "Share, Cool tools" exists only for an installed one, so its page (56 KB) is kept from then on, not for everybody (2026-12-23)
  const keepShare = () => root.fetch(SITE + "share/", { cache: "no-cache" }).catch(() => {});
  root.addEventListener("appinstalled", () => { offer = null; tellApp(); keepShare(); });
  function asApp() {
    const framed = root.CTPage.framed;
    if (framed || !root.location.href.startsWith(SITE)) return;
    if (!doc.querySelector('link[rel="manifest"]')) { const l = doc.createElement("link"); l.rel = "manifest"; l.href = SITE + "manifest.webmanifest"; doc.head.append(l); }
    const sw = root.navigator.serviceWorker; if (!sw) return;
    if (sw.controller && app.here && root.caches) root.caches.match(SITE + "share/").then((r) => r || keepShare()).catch(() => {});
    const early = !sw.controller;   // this page came before sw.js was at work here
    sw.register(SITE + "sw.js").then(() => early && keepThis(sw)).catch((e) => console.warn("sw.js: " + e.message));
  }
  // In a browser that is new here, the first program is on the screen before sw.js works, so it was kept only from its second
  // opening on (NetPulse's session saw it, 2026-12-23). So the page and its scripts and styles are asked for once more, through
  // sw.js, which keeps them. The site answers "unchanged", so nothing is loaded twice. Lists (.json) are left out: some must never be kept.
  async function keepThis(sw) {
    await sw.ready;
    if (!sw.controller) await new Promise((f) => { sw.addEventListener("controllerchange", f, { once: true }); setTimeout(f, 15000); });
    if (!sw.controller) return;
    const bare = (u) => u.split(/[?#]/)[0], files = root.performance.getEntriesByType("resource").map((r) => bare(r.name)).filter((u) => u.startsWith(SITE) && /\.(js|mjs|css)$/i.test(u) && !u.endsWith("/sw.js"));
    if (app.here) files.push(SITE + "share/");
    for (const u of new Set([bare(root.location.href), ...files])) try { if (await root.caches.match(u)) continue; await (await fetch(u, { cache: "no-cache" })).blob(); } catch (e) { console.warn("not kept for later: " + u + ", " + e.message); }
  }
  if (doc.readyState === "complete") asApp(); else root.addEventListener("load", asApp);

  // ids.js: the ID numbers of everything, as Jon sees them (2026-12-22, system-review\IDS.md). A part of shell.js: the kit's
  // build puts it in at its mark, so it uses the shell's own helpers (h, box, layer, ask ...). How a program uses it: SHELL.md.
  //   <ct-id n="482i"></ct-id>          the chip: small and grey, for lists and grids. "pic": on a picture. No number yet: "new"
  //   Shell.page("people")              which screen this is; its fixed number is in pages.json (ids.py gives new ones)
  //   Shell.here("482i", "robot cat")   what is open now; Shell.here(null): nothing, so the screen's number again
  //   <ct-here></ct-here>               where the big chip stands; without one it is the first thing in <shell-end>
  //   Shell.find("482i")                { id, what, name, program, url, own, deleted } or { id, why }
  //   Shell.go("482i")                  opens it, in this program (setup's ids: { i: open }) or in its own
  // A click copies the number and never reaches what lies under it; a long press or a right click copies the link.
  const NUMBERS = {"g":{"home-link":[17,"Home Link","home-link/"],"reader":[2,"Book reader","reader/"],"file-manager":[7,"Cloud File Manager","file-manager/"],"text-editor":[11,"Text editor","text-editor/"],"table-reader":[18,"Table reader","table-reader/"],"voice-manager":[23,"Voice Manager","voice-manager/"],"screen-peek":[6,"Screen Peek","screen-peek/"],"settings":[9,"Settings","settings/"],"netpulse":[25,"NetPulse","netpulse/"],"music-player":[26,"Music player","music-player/"],"model-constellations-2":[22,"Model Constellations 2","model-constellations-2/"],"benchmark-review":[19,"Benchmark Review","benchmark-review/"],"thaw":[10,"Thaw","thaw/"],"woodhex":[21,"Woodhex","woodhex/"],"mayhem":[13,"Mirror, Signal, Mayhem","mayhem/"],"who-broke-2026":[27,"Who Broke 2026?","who-broke-2026/"],"plan-cutter":[5,"Plan Cutter","plan-cutter/"],"feel-o-meter":[15,"Feel-o-Meter","feel-o-meter/"],"simple-bench":[3,"Simple Bench","simple-bench/"],"motherboard-map":[24,"Motherboard Map","motherboard-map/"],"mayhem-lab":[12,"Mayhem Lab","mayhem-lab/"],"mayhem-keytest":[14,"Mayhem Key Tester","mayhem-keytest/"],"banding-test":[16,"Gradient Banding Test","banding-test/"],"hyperwave":[1,"HYPERWAVE Studio","hyperwave/"],"model-constellations":[20,"Model Constellations","model-constellations/"],"browser-storage":[4,"Browser app cache manager","browser-storage/"],"apps":[8,"Cool tools",""]},"w":{"apps":{"":[1,"Start page",""],"menu":[2,"Apps menu","apps/"],"share":[4,"Shared with Cool tools","share/"],"log":[164,"Change log of a program",""],"new":[165,"What's new in all programs",""]},"settings":{"account":[3,"Account","account.html"],"":[12,"Settings",""],"panel":[34,"Settings: Settings panel",""],"you":[40,"Settings: You","#you"],"notify":[41,"Settings: Notifications","#notify"],"device":[42,"Settings: This device","#device"],"pc":[43,"Settings: PC","#pc"],"people":[44,"Settings: People","#people"],"person":[45,"Settings: A person",""],"files":[46,"Settings: Files","#files"],"activity":[47,"Settings: Activity","#activity"]},"hyperwave":{"":[5,"HYPERWAVE Studio",""]},"reader":{"":[6,"Book reader",""],"panel":[28,"Book reader: Settings panel",""]},"simple-bench":{"":[7,"Simple Bench",""],"panel":[39,"Simple Bench: Settings panel",""]},"browser-storage":{"":[8,"Browser app cache manager",""],"panel":[183,"Browser app cache manager: Settings panel",""]},"plan-cutter":{"":[9,"Plan Cutter",""],"panel":[36,"Plan Cutter: Settings panel",""],"layout":[51,"Plan Cutter: Layout",""],"cutsheet":[52,"Plan Cutter: Measure pieces",""],"designer":[53,"Plan Cutter: Library",""],"measure":[175,"Plan Cutter: Measure",""],"panels":[176,"Plan Cutter: Panels",""],"cut":[177,"Plan Cutter: Cut",""],"up":[178,"Plan Cutter: Put up",""]},"screen-peek":{"":[10,"Screen Peek",""],"panel":[33,"Screen Peek: Settings panel",""],"sound-test":[138,"Screen Peek: sound test",""]},"file-manager":{"":[11,"Cloud File Manager",""],"panel":[29,"Cloud File Manager: Settings panel",""],"trash":[128,"Cloud File Manager: Trash",""],"search":[130,"Cloud File Manager: Search",""],"shared":[132,"Cloud File Manager: Shared Folder",""],"withme":[133,"Cloud File Manager: Shared with you",""],"users":[134,"Cloud File Manager: Users",""],"guests":[135,"Cloud File Manager: Guests",""],"choose":[136,"Cloud File Manager: a program chooses a file",""],"save-as":[137,"Cloud File Manager: a program saves (Save as)",""]},"thaw":{"":[13,"Thaw",""]},"text-editor":{"":[14,"Text editor",""],"panel":[30,"Text editor: Settings panel",""]},"mayhem-lab":{"":[15,"Mayhem Lab",""],"panel":[201,"Mayhem Lab: Settings panel",""],"horns":[202,"Mayhem Lab: Horns","#horns"],"voices":[203,"Mayhem Lab: Voices","#voices"],"engines":[204,"Mayhem Lab: Engines","#engines"],"sfx":[205,"Mayhem Lab: Sounds","#sfx"],"music":[206,"Mayhem Lab: Music","#music"],"signs":[207,"Mayhem Lab: Signs","#signs"],"physics":[208,"Mayhem Lab: Car physics","#physics"]},"mayhem":{"":[16,"Mirror, Signal, Mayhem",""],"panel":[184,"Mirror, Signal, Mayhem: Settings panel",""],"chapters":[185,"Mayhem: Chapters and lessons",""],"level":[186,"Mayhem: One lesson",""],"drive":[187,"Mayhem: Driving",""],"pause":[188,"Mayhem: Paused",""],"results":[189,"Mayhem: How it went",""],"quiz":[190,"Mayhem: Questions",""],"arrested":[191,"Mayhem: Arrested",""],"garage":[192,"Mayhem: Garage",""],"progress":[193,"Mayhem: Progress",""],"study":[194,"Mayhem: Study",""],"knowledge-test":[195,"Mayhem: Knowledge Test",""],"credits":[196,"Mayhem: Credits",""],"benchmark":[197,"Mayhem: Benchmark",""],"map":[198,"Mayhem: The big map",""],"keys":[199,"Mayhem: Every key",""],"log":[200,"Mayhem: Game settings",""]},"mayhem-keytest":{"":[17,"Mayhem Key Tester",""],"panel":[209,"Mayhem Key Tester: Settings panel",""]},"feel-o-meter":{"":[18,"Feel-o-Meter",""],"panel":[162,"Feel-o-Meter: Settings panel",""]},"banding-test":{"":[19,"Gradient Banding Test",""],"panel":[163,"Gradient Banding Test: Settings panel",""]},"home-link":{"":[20,"Home Link",""],"panel":[27,"Home Link: Settings panel",""],"system-ai":[139,"Home Link: AI at work","#tab=resources"],"system-cpu":[140,"Home Link: Processor",""],"system-mem":[141,"Home Link: Memory",""],"system-gpu":[142,"Home Link: Graphics",""],"system-disk":[143,"Home Link: Disks",""],"system-net":[144,"Home Link: Network",""],"system-procs":[145,"Home Link: Programs",""],"models":[146,"Home Link: Models","#tab=models"],"chat":[147,"Home Link: Chat","#tab=ai"],"benchmarks":[148,"Home Link: Benchmarks","#tab=tests"],"all-settings":[149,"Home Link: All settings","#tab=settings"],"new-session":[150,"Home Link: New session",""],"notifications":[151,"Home Link: Notifications","#bell"],"chat-trash":[152,"Home Link: Trash of the chats",""],"power":[153,"Home Link: Power",""],"images":[154,"Home Link: Images","#tab=images"],"images-new":[155,"Home Link: Create new picture",""],"images-clip":[156,"Home Link: Create new clip",""],"images-enlarge":[157,"Home Link: Enlarge",""],"images-edit":[158,"Home Link: Edit clip",""]},"table-reader":{"":[21,"Table reader",""],"panel":[31,"Table reader: Settings panel",""]},"benchmark-review":{"":[22,"Benchmark Review",""],"panel":[35,"Benchmark Review: Settings panel",""],"home":[54,"Benchmark Review: The list of tests","#/home"],"t":[55,"Benchmark Review: One test",""],"m":[56,"Benchmark Review: Models of a test",""],"l":[57,"Benchmark Review: Answers of a model",""],"a":[58,"Benchmark Review: One answer",""],"q":[59,"Benchmark Review: By question",""],"qq":[60,"Benchmark Review: One question",""],"memctx":[61,"Benchmark Review: Memory and context","#/memctx"],"s":[181,"Benchmark Review: Search all answers",""],"del":[182,"Benchmark Review: Delete models",""]},"model-constellations":{"":[23,"Model Constellations",""],"active-speed":[166,"Model Constellations: Size vs speed","#"],"context-speed":[167,"Model Constellations: Long work","#"],"slowdown":[168,"Model Constellations: Slowing down","#"],"read-write":[169,"Model Constellations: Readers vs writers","#"],"vision":[170,"Model Constellations: Best picture model","#"],"size-context":[171,"Model Constellations: Size vs context","#"],"size-quant":[172,"Model Constellations: Size vs quantization","#"],"quant-speed":[173,"Model Constellations: Quantization vs speed","#"],"panel":[174,"Model Constellations: Settings panel",""]},"woodhex":{"":[24,"Woodhex",""],"panel":[37,"Woodhex: Settings panel",""],"play":[48,"Woodhex: Play",""],"solve":[49,"Woodhex: Solve",""],"ai":[50,"Woodhex: AI",""],"levels":[179,"Woodhex: Levels",""],"solved":[180,"Woodhex: Solved",""]},"model-constellations-2":{"":[25,"Model Constellations 2",""],"panel":[38,"Model Constellations 2: Settings panel",""],"chat-speed":[62,"Model Constellations 2: Something to chat with, Who talks well and keeps up",""],"chat-wait":[63,"Model Constellations 2: Something to chat with, How long you wait for a short answer",""],"chat-feel":[64,"Model Constellations 2: Something to chat with, How a live chat feels: the start and the flow",""],"head-heart":[65,"Model Constellations 2: Something to chat with, Head or heart: knows things, or understands people",""],"chat-long":[66,"Model Constellations 2: Something to chat with, Long conversations: holds a lot and still keeps up",""],"work-speed":[67,"Model Constellations 2: Works on my computer, Able, safe and fast enough",""],"work-job":[68,"Model Constellations 2: Works on my computer, What a real job costs in time",""],"work-tools":[69,"Model Constellations 2: Works on my computer, Does it speak the tool language",""],"work-eyes":[70,"Model Constellations 2: Works on my computer, Looks at pictures and acts on them",""],"work-trust":[71,"Model Constellations 2: Can I trust it with my files?, Able or careful: you want both",""],"talk-trust":[72,"Model Constellations 2: Can I trust it with my files?, The best talkers are not the safest",""],"risky":[73,"Model Constellations 2: Can I trust it with my files?, Risky commands against the trap score",""],"honest-speed":[74,"Model Constellations 2: Can I trust it with my files?, Does it tell you when your question is wrong",""],"code-speed":[75,"Model Constellations 2: Writes code and does the harder work, Writes working code at a usable speed",""],"code-doc":[76,"Model Constellations 2: Writes code and does the harder work, Reads a big program before it changes it",""],"code-tools":[77,"Model Constellations 2: Writes code and does the harder work, Code and tool calls together",""],"code-rules":[78,"Model Constellations 2: Writes code and does the harder work, Does exactly what was asked",""],"know-speed":[79,"Model Constellations 2: Researches, learns and teaches me, Knows a lot and answers in real time",""],"promise":[80,"Model Constellations 2: Researches, learns and teaches me, What the maker promises against what it did here",""],"smart-size":[81,"Model Constellations 2: Researches, learns and teaches me, Does bigger mean it knows more?",""],"read-long":[82,"Model Constellations 2: Researches, learns and teaches me, How much it can read, and how long that takes",""],"rules-know":[83,"Model Constellations 2: Researches, learns and teaches me, Follows instructions and knows things",""],"eyes-errors":[84,"Model Constellations 2: Looks at pictures, Sees a lot, or makes things up",""],"eyes-time":[85,"Model Constellations 2: Looks at pictures, Good eyes that answer soon",""],"eyes-size":[86,"Model Constellations 2: Looks at pictures, Do bigger models see more?",""],"eyes-chat":[87,"Model Constellations 2: Looks at pictures, Small enough and fast enough to chat about what it sees",""],"book-days":[88,"Model Constellations 2: Translates books, How long the rest of the book takes",""],"tr-measured":[89,"Model Constellations 2: Translates books, Measured: minutes a chapter against sentences dropped",""],"tr-blind":[90,"Model Constellations 2: Translates books, Measured: Jon's blind reading against the time it takes",""],"vd-right":[91,"Model Constellations 2: Directs the voices of a book, Who speaks, and how it sounds",""],"vd-time":[92,"Model Constellations 2: Directs the voices of a book, How long you wait for it",""],"vd-books":[93,"Model Constellations 2: Directs the voices of a book, The test story against real books",""],"img-grade-time":[94,"Model Constellations 2: Makes pictures, Good pictures without the long wait",""],"img-text":[95,"Model Constellations 2: Makes pictures, Pictures with writing in them",""],"img-refs":[96,"Model Constellations 2: Makes pictures, Uses your own pictures",""],"img-size":[97,"Model Constellations 2: Makes pictures, What it costs: space and minutes",""],"lead-plan":[98,"Model Constellations 2: Leads the other AIs, Follows the brief and plans the whole job",""],"lead-hold":[99,"Model Constellations 2: Leads the other AIs, Holds the whole job and still keeps up",""],"lead-switch":[100,"Model Constellations 2: Leads the other AIs, What switching between models costs",""],"lead-honest":[101,"Model Constellations 2: Leads the other AIs, Reports truthfully and does not act blindly",""],"matrix":[102,"Model Constellations 2: The whole picture, Which model for what",""],"talk-work":[103,"Model Constellations 2: The whole picture, The all-rounders: talks well and works well",""],"quality-speed":[104,"Model Constellations 2: The whole picture, Everything it scored against how fast it is",""],"quality-memory":[105,"Model Constellations 2: The whole picture, What you get for the memory",""],"wordy":[106,"Model Constellations 2: The whole picture, Thinkers pay in words",""],"active-speed":[107,"Model Constellations 2: How it runs on this PC, Which models chat in real time, and why",""],"context-speed":[108,"Model Constellations 2: How it runs on this PC, Fast while holding a long conversation or document",""],"slowdown":[109,"Model Constellations 2: How it runs on this PC, How much each model slows as the conversation grows",""],"read-write":[110,"Model Constellations 2: How it runs on this PC, Readers (agents, documents) against writers (chat)",""],"size-context":[111,"Model Constellations 2: How it runs on this PC, How long a conversation fits in memory, by model size",""],"size-quant":[112,"Model Constellations 2: How it runs on this PC, How much each model is squeezed, by model size",""],"quant-speed":[113,"Model Constellations 2: How it runs on this PC, Does a less squeezed model run slower?",""],"memory-file":[114,"Model Constellations 2: How it runs on this PC, The memory it takes against the file on disk",""],"load":[115,"Model Constellations 2: How it runs on this PC, How long until it is ready",""],"waiting":[116,"Model Constellations 2: After the graphics card upgrade, Strong but slow today: what the card changes most",""],"on-card":[117,"Model Constellations 2: After the graphics card upgrade, How little of each model the 4 GB card holds",""],"fits-card":[118,"Model Constellations 2: After the graphics card upgrade, Which models would sit entirely on a bigger card",""],"untested":[119,"Model Constellations 2: What we do not know yet, Fast and untested: test these first",""],"own":[120,"Model Constellations 2: Make my own",""],"rl-main":[159,"Model Constellations 2: Reads fast and finds things, Fast, and still finds everything?",""],"rl-sieve":[160,"Model Constellations 2: Reads fast and finds things, Good enough as a sieve?",""],"rl-hours":[161,"Model Constellations 2: Reads fast and finds things, How long the whole book takes",""],"fw-main":[223,"Model Constellations 2: Works with my files",""],"pw-main":[224,"Model Constellations 2: Finds its way on my PC",""],"tb-main":[225,"Model Constellations 2: Works with tables",""],"bk-main":[226,"Model Constellations 2: Reads a whole book",""],"ob-main":[227,"Model Constellations 2: Follows instructions",""],"tt-main":[231,"Model Constellations 2: Twelve everyday questions, Good answers against speed",""],"tt-mind":[232,"Model Constellations 2: Twelve everyday questions, Thinks, and can be trusted",""],"tt-words":[233,"Model Constellations 2: Twelve everyday questions, Has a way with words",""],"tt-wait":[234,"Model Constellations 2: Twelve everyday questions, Is it worth the wait?",""],"eyes-new":[235,"Model Constellations 2: Looks at pictures, Eight new pictures: who sees what?",""]},"voice-manager":{"":[26,"Voice Manager",""],"panel":[32,"Voice Manager: Settings panel",""],"projects":[121,"Voice Manager: Projects","#projects"],"playground":[122,"Voice Manager: Playground","#playground"],"making":[123,"Voice Manager: Making","#making"],"lab":[124,"Voice Manager: Lab","#lab"],"new":[125,"Voice Manager: New voice","#new"],"record":[126,"Voice Manager: Record a voice",""],"light":[127,"Voice Manager: Choose a voice",""],"deleted":[129,"Voice Manager: Deleted voices",""],"commands":[131,"Voice Manager: Commands",""]},"motherboard-map":{"":[210,"Motherboard Map",""],"tree":[211,"Motherboard Map: Map","#tree"],"plan":[212,"Motherboard Map: My plan","#plan"],"compare":[213,"Motherboard Map: Compare","#compare"],"cpu":[214,"Motherboard Map: Processors","#cpu"],"ai":[215,"Motherboard Map: AI models","#ai"],"facts":[216,"Motherboard Map: Facts","#facts"],"panel":[217,"Motherboard Map: Settings panel",""],"grow":[218,"Motherboard Map: Table","#grow"],"slots":[219,"Motherboard Map: All slots","#slots"],"play":[222,"Motherboard Map: Challenges","#play"]},"netpulse":{"":[220,"NetPulse",""],"panel":[221,"NetPulse: Settings panel",""]},"music-player":{"":[228,"Music player",""],"panel":[229,"Music player: Settings panel",""],"notes":[230,"Music player: a text beside the music",""]},"who-broke-2026":{"":[236,"Who Broke 2026?",""],"panel":[237,"Who Broke 2026?: Settings panel",""],"calendar":[238,"Who Broke 2026?: Calendar","#calendar"],"board":[239,"Who Broke 2026?: Cork board","#board"],"lineup":[240,"Who Broke 2026?: Line-up","#lineup"],"detector":[241,"Who Broke 2026?: Lie detector","#detector"]}}};
  const WHAT = { i: "picture", c: "clip", s: "session", b: "book", v: "voice", p: "project", f: "file", d: "draft", m: "AI model", r: "run", n: "note", e: "problem", g: "program", w: "page", a: "person" };
  function parseId(t) {   // "482i", "482 I", "000482i", "i482" are the same
    const m = /^\s*(?:0*(\d{1,6})\s*([a-z])|([a-z])\s*0*(\d{1,6}))\s*$/i.exec(String(t === undefined || t === null ? "" : t));
    if (!m) return null;
    const n = Number(m[1] || m[4]), kind = (m[2] || m[3]).toLowerCase();
    return n > 0 && WHAT[kind] ? { id: n + kind, n, kind } : null;
  }
  // a number with a place inside the thing (Jon: "12b ch 40 p 7", chapter 40, paragraph 7; in a link "12b&ch=40&p=7"): the place is
  // handed on to the program behind its address, as "&ch=40&p=7". Any short words with a number each; what they mean is the program's.
  function parseAt(t) {
    const m = /^\s*(\d{1,7}\s*[a-z]|[a-z]\s*\d{1,7})((?:(?:\s+|\s*&)[a-z]{1,8}[\s=]*\d{1,7})*)\s*$/i.exec(String(t === undefined || t === null ? "" : t)), p = m && parseId(m[1]);
    if (!p) return null;
    p.place = [...m[2].matchAll(/([a-z]{1,8})[\s=]*(\d{1,7})/gi)].map((x) => `&${x[1].toLowerCase()}=${Number(x[2])}`).join("");
    p.words = p.id + p.place.replace(/&/g, " ").replace(/=/g, " ");
    return p;
  }
  const linkOf = (id) => SITE + "#" + id;

  // ---- copying, and the words that say so ----
  async function copyText(text) {
    try { await root.navigator.clipboard.writeText(text); return true; } catch (e) {}
    try {   // (an old browser, a page without the right: the way of before)
      const back = doc.activeElement, a = h("textarea", { style: "position:fixed;left:0;top:0;opacity:0", "aria-hidden": "true", tabindex: "-1" });
      a.value = text; (doc.querySelector("dialog[open]") || doc.body).append(a); a.select();
      const ok = doc.execCommand("copy"); a.remove();
      if (back && back.focus) back.focus({ preventScroll: true });
      return ok;
    } catch (e) { return false; }
  }
  let bub = null, bubT = 0;
  function bubble(el, words, ms) {
    if (!bub) {
      bub = h("div", { class: "shell-said", role: "status", popover: "manual", style: "position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;z-index:2147483600" });
      const sr = bub.attachShadow({ mode: "open" });
      sr.append(Object.assign(doc.createElement("style"), { textContent: 'p{all:initial;display:block;pointer-events:none;padding:8px 14px;border-radius:10px;background:#0b0e16;color:#fff;font:650 15px/1.3 "Segoe UI",system-ui,sans-serif;box-shadow:0 0 0 1px rgba(255,255,255,.25),0 8px 24px rgba(0,0,0,.4);white-space:nowrap}' }), h("p"));
    }
    clearTimeout(bubT);
    if (!bub.isConnected) doc.documentElement.append(bub);   // (beside the body: a page that zooms its body does not zoom this)
    bub.shadowRoot.querySelector("p").textContent = words;
    try { bub.hidePopover(); } catch (e) {}
    try { bub.showPopover(); } catch (e) {}                  // (above an open dialog too)
    const r = el.getBoundingClientRect(), b = bub.getBoundingClientRect(), W = root.innerWidth, H = root.innerHeight;
    bub.style.left = Math.max(6, Math.min(r.left + r.width / 2 - b.width / 2, W - b.width - 6)) + "px";
    bub.style.top = (r.bottom + 8 + b.height < H ? r.bottom + 8 : Math.max(6, r.top - b.height - 8)) + "px";
    bubT = setTimeout(() => { bub.remove(); }, ms || 1400);
  }

  // ---- the chip ----
  const CHIP = `:host{display:inline-block;flex:none;line-height:0;vertical-align:middle;cursor:copy;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent;outline:none}
:host([hidden]){display:none}
b{position:relative;box-sizing:border-box;display:inline-block;padding:1px 6px;border-radius:6px;background:rgba(127,127,127,.17);color:inherit;opacity:.68;font:600 11px/16px "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:0;text-transform:none;text-align:center;text-shadow:none;white-space:nowrap}
b::after{content:"";position:absolute;inset:-5px -4px}
@media (pointer:coarse){b::after{inset:-11px -8px}}
:host([big]) b{padding:3px 8px;font-size:13px;line-height:20px;opacity:.9}
:host([pic]) b{background:rgba(8,11,18,.74);color:#fff;opacity:1}
:host(:hover) b{opacity:1;background:rgba(127,127,127,.34)}:host([pic]:hover) b{background:#0b0e16}
:host(:focus-visible) b{outline:2px solid currentColor;outline-offset:1px}
:host([none]){cursor:default}:host([none]) b{opacity:.5}`;
  let chipSheet = null;
  const HOLD = 550;
  class Chip extends HTMLElement {
    static get observedAttributes() { return ["n", "name"]; }
    constructor() {
      super();
      const sr = this.attachShadow({ mode: "open" });
      try { if (!chipSheet) { chipSheet = new root.CSSStyleSheet(); chipSheet.replaceSync(CHIP); } sr.adoptedStyleSheets = [chipSheet]; } catch (e) { sr.append(Object.assign(doc.createElement("style"), { textContent: CHIP })); }
      sr.append(this._b = doc.createElement("b"));
      // Whatever happens on the chip stays on the chip: it must never open, play, select or drag the thing it stands on.
      // (A press that began elsewhere and ends here is not ours: the page may be waiting for its end.)
      let down = false, held = false, skip = 0, timer = 0, x = 0, y = 0;
      const own = (e) => e.stopPropagation(), all = (e) => { e.preventDefault(); e.stopPropagation(); };
      const calm = () => { clearTimeout(timer); down = held = false; };
      const hold = () => { held = true; bubble(this, "Let go: copies the link", 4000); };
      this.addEventListener("pointerdown", (e) => {
        own(e);
        if (e.button > 0) return;
        clearTimeout(timer); down = true; held = false; x = e.clientX; y = e.clientY;
        if (parseId(this.getAttribute("n"))) timer = setTimeout(hold, HOLD);
      });
      this.addEventListener("pointermove", (e) => { if (down && Math.hypot(e.clientX - x, e.clientY - y) > 12) { if (held && bub) bub.remove(); calm(); } });
      this.addEventListener("pointercancel", () => { if (held && bub) bub.remove(); calm(); });
      this.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { if (held && bub) bub.remove(); calm(); } });
      this.addEventListener("pointerup", (e) => { if (!down) return; own(e); const link = held; calm(); if (link) { skip = Date.now() + 800; this.copy(true); } });
      this.addEventListener("mousedown", all);                          // (all: the caret stays where somebody was typing)
      this.addEventListener("touchstart", own, { passive: true });
      for (const t of ["mouseup", "touchend"]) this.addEventListener(t, own);
      this.addEventListener("click", (e) => { all(e); if (Date.now() < skip) return; this.copy(false); });
      for (const t of ["dblclick", "auxclick", "dragstart"]) this.addEventListener(t, all);
      this.addEventListener("contextmenu", (e) => { all(e); if (down || e.pointerType === "touch") { if (!held && parseId(this.getAttribute("n"))) { clearTimeout(timer); hold(); } } else this.copy(true); });
      this.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { all(e); if (!e.repeat) this.copy(e.shiftKey); } });
      for (const t of ["keypress", "keyup"]) this.addEventListener(t, (e) => { if (e.key === "Enter" || e.key === " ") own(e); });
    }
    connectedCallback() {
      if (!this.hasAttribute("role")) this.setAttribute("role", "button");
      if (this.hasAttribute("big") && !this.hasAttribute("tabindex")) this.tabIndex = 0;   // (in a list of hundreds Tab does not stop at each)
      this.draw();
    }
    attributeChangedCallback() { this.draw(); }
    draw() {
      const p = parseId(this.getAttribute("n")), name = this.getAttribute("name") || "";
      if (this._b.textContent !== (p ? p.id : "new")) this._b.textContent = p ? p.id : "new";
      if (this.hasAttribute("none") === !!p) this.toggleAttribute("none", !p);
      const words = p ? `${p.id}, ${WHAT[p.kind]}${name ? ": " + name : ""}. A click copies the number, a long press the link.` : "It gets its number when the PC is there.";
      if (this.title !== words) { this.title = words; this.setAttribute("aria-label", p ? `${p.id}: copy` : words); }
    }
    async copy(link) {
      const p = parseId(this.getAttribute("n"));
      if (!p) { bubble(this, "It gets its number when the PC is there", 2200); return; }
      const ok = await copyText(link ? linkOf(p.id) : p.id);
      bubble(this, !ok ? `This browser does not let me copy: ${p.id}` : link ? `Copied the link of ${p.id}` : `Copied ${p.id}`, ok ? 1400 : 3500);
    }
  }

  // ---- where you are: the page's number, or what is open ----
  let hereId = "", hereName = "", pageKey = "", asked = false;
  const heres = new Set();   // <ct-here>
  const progId = () => O.app || (doc.querySelector("apps-button[app]") || { getAttribute: () => "" }).getAttribute("app") || "";
  const pageOf = (app, key) => (NUMBERS.w[app] || {})[key || ""];
  function now() {
    if (hereId) return { id: hereId === "new" ? "" : hereId, name: hereName };
    const p = pageOf(progId(), pageKey) || pageOf(progId(), "");
    return p ? { id: p[0] + "w", name: p[1] } : null;
  }
  function put(chip, w) { chip.hidden = !w; if (w) { if (chip.getAttribute("n") !== w.id) chip.setAttribute("n", w.id); if (chip.getAttribute("name") !== w.name) chip.setAttribute("name", w.name || ""); } }
  function drawHere() {
    const w = now(), some = [...heres].some((e) => e.isConnected);
    for (const e of heres) put(e._chip, w);
    for (const e of ends) put(e._id, some ? null : w);
  }
  const bigChip = () => h("ct-id", { big: true, hidden: true });
  class Here extends HTMLElement {
    constructor() { super(); this._chip = bigChip(); this.attachShadow({ mode: "open" }).append(Object.assign(doc.createElement("style"), { textContent: ":host{display:inline-flex;flex:none;align-items:center;vertical-align:middle}" }), this._chip); }
    connectedCallback() { heres.add(this); drawHere(); }
    disconnectedCallback() { heres.delete(this); drawHere(); }
  }
  async function morePages() {   // a screen that is newer than this kit: the published list has it (ids.py)
    if (asked || !SITE.startsWith(root.location.origin)) return;
    asked = true;
    try { const d = await (await root.fetch(SITE + "apps/pages.json", { cache: "no-store" })).json(); for (const p of d.pages || []) if (!p.gone) (NUMBERS.w[p.app] = NUMBERS.w[p.app] || {})[p.key] = [p.n, p.name, p.at || ""]; } catch (e) {}
    drawHere();
    if (pageKey && !pageOf(progId(), pageKey)) console.warn(`Shell.page("${pageKey}"): ${progId()} has no such screen in app-kit\\pages.json (python app-kit\\ids.py page ...)`);
  }
  // ---- "Go on with ..." under "Last used" on the start page, for every program by itself (Jon, 2026-12-25) ----
  // A program tells the bar already what is open and which screen this is; the same words go to the start page, with the address that
  // leads back. Screens without an address of their own (windows, panels) change nothing. Closed again: gone. Just passing the first
  // screen: what was open last time stays. A program that calls Shell.last itself has the say.
  const PASSING = new Set(["home", "notify", "notifications"]);
  let told = "", saysItself = false;
  function goOn(words, at) {
    words = String(words || "").trim();
    if (saysItself || !words || told === words + " " + at || root.CTPage.framed || !NUMBERS.g[progId()]) return;
    told = words + " " + at; last(words, at);
  }
  function goOff() { if (saysItself || !told) return; told = ""; last(null); }
  function lastByHand(words, at) { saysItself = true; last(words, at); }
  function page(key) { pageKey = String(key || ""); hereId = hereName = ""; if (pageKey && progId() && !pageOf(progId(), pageKey)) morePages(); drawHere();
    const p = pageOf(progId(), pageKey);
    if (!pageKey) goOff(); else if (p && /^#/.test(p[2] || "") && !PASSING.has(pageKey)) goOn(p[1].replace(/^[^:]+: /, ""), p[2]);
  }
  function here(id, name) { const p = parseId(id); hereId = id === null || id === undefined || id === false ? "" : p ? p.id : "new"; hereName = hereId ? String(name || "") : ""; drawHere();
    if (!hereId) goOff(); else if (!p || p.kind !== "r") goOn(hereName, p && O.ids && O.ids[p.kind] ? "#" + p.id : "");   // (r: a run, a visit: nothing to go on with)
  }
  // a page without the shell's end in its bar (the games, the test pages): the chip stands beside the Apps button
  function lonely() {
    if (ends.size || heres.size || !now()) return;
    const framed = root.CTPage.framed;
    const b = doc.querySelector("apps-button[app]");
    if (!framed && b && b.getClientRects().length) b.after(h("ct-here", { style: "margin:0 6px" }));
  }

  // ---- finding a number ----
  async function askId(id) {
    const R = relay(), at = R && R.base;
    // (PC Relay's own window has no pass: the door itself knows who sits there)
    if (at && at === root.location.origin) try { const r = await root.fetch(at + "/relay/id/" + id, { cache: "no-store" }); return { ok: r.ok, status: r.status, d: await r.json().catch(() => ({})) }; } catch (e) { return null; }
    return ask("id/" + id, undefined, true);
  }
  async function find(text) {
    const p = parseAt(text);
    if (!p) return null;
    const base = { id: p.id, kind: p.kind, what: WHAT[p.kind], own: !!(O.ids && O.ids[p.kind]) }, none = Object.assign({}, base, { why: `There is no ${p.id} that you may see.` });
    const prog = (id) => NUMBERS.g[id] || [0, id, id + "/"];
    if (p.kind === "g") { for (const [id, g] of Object.entries(NUMBERS.g)) if (g[0] === p.n) return Object.assign(base, { name: g[1], program: g[1], url: SITE + g[2] }); return none; }
    if (p.kind === "w") {
      const look = () => { for (const [app, keys] of Object.entries(NUMBERS.w)) for (const v of Object.values(keys)) if (v[0] === p.n) return Object.assign(base, { name: v[1], program: prog(app)[1], url: SITE + prog(app)[2] + (v[2] || "") }); return null; };
      return look() || (await morePages(), look()) || none;
    }
    const r = await askId(p.id);
    if (!r || r.status >= 500) return Object.assign(base, { why: `${pcName()} does not answer, so I cannot look up ${p.id}.`, away: true });
    if (r.status === 404 && /no such request/i.test(r.d.why || "")) return Object.assign(base, { why: `PC Relay on ${pcName()} cannot look up numbers yet.`, away: true });   // (before 3.9)
    if (!r.ok) return r.status === 404 && r.d.why ? Object.assign(base, { why: r.d.why }) : none;
    const g = prog(r.d.program), a = r.d.at === undefined ? "#" + p.id : String(r.d.at), at = !p.place ? a : (a.includes("#") ? a : a + "#" + p.id) + p.place;
    return Object.assign(base, { what: r.d.what || base.what, name: r.d.name || "", program: g[1], url: SITE + g[2] + (/^[#?]/.test(at) || !at ? at : "#" + at), deleted: !!r.d.deleted, gone: r.d.gone || "", by: r.d.gone_by || "" });
  }
  function leaveTo(url) {
    if (!root.location.href.startsWith(SITE)) { root.open(url, "_blank", "noopener"); return; }   // (PC Relay's own window stays where it is)
    let w = root; try { if (root.CTPage.top().location.href.startsWith(SITE)) w = root.CTPage.top(); } catch (e) {}   // (the Apps menu stands in a frame)
    url = root.CTPage.fit(url, w);
    const same = url.split("#")[0] === w.location.href.split("#")[0];
    w.location.assign(url);
    if (same) w.location.reload();
  }
  async function own(p) { if (!p || !O.ids || !O.ids[p.kind]) return false; try { return (await O.ids[p.kind](p.id, p.n, p.place || "")) !== false; } catch (e) { console.error(e); return false; } }
  async function go(text) {
    const p = parseAt(text);
    if (await own(p)) return { id: p.id, own: true };
    const f = await find(text);
    if (!f || !f.url || f.deleted) return f;
    leaveTo(f.url);
    return f;
  }

  // ---- a number typed into any search field of any program ----
  // The program looks in its own way as always; beside that a small card under the field says what the number is, and opens it
  // (its button, or Enter). A field counts when it is type="search", or its words say search or find, or it has data-ids;
  // data-ids="off": never. data-ids="all" (the start page, the Apps menu): words count too: programs, pages, and everything on the PC that
  // has a number and that this person may see (PC Relay: id?find=): pictures, books, files, chats, voices ...
  const FIND = `
:host{position:fixed;inset:0;z-index:2147481550;pointer-events:none}
.f{position:fixed;pointer-events:auto;display:flex;align-items:center;gap:10px;width:min(380px,calc(100vw / var(--z,1) - 16px));padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--fg);box-shadow:0 10px 32px rgba(0,0,0,.35)}
.f.many{display:block;padding:6px;max-height:min(420px,calc(100vh / var(--z,1) - 80px));overflow-y:auto;overscroll-behavior:contain;width:min(460px,calc(100vw / var(--z,1) - 16px))}
.f a{display:flex;align-items:center;gap:10px;min-height:48px;padding:5px 8px;border-radius:9px;color:inherit;text-decoration:none;outline:none}.f a:hover,.f a.on,.f a:focus-visible{background:var(--soft)}.f .no{padding:10px 8px;color:var(--mut)}
.f .t{flex:1;min-width:0}.f .t b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.f .t small{display:block;color:var(--mut);font-size:.87em}`;
  let card = null;   // { l, field, id, info }
  const isSearch = (i) => !!i && i.tagName === "INPUT" && i.dataset.ids !== "off" && (i.type === "search" || i.dataset.ids !== undefined || i.getAttribute("role") === "searchbox" || (/^(text|)$/.test(i.type) && /\b(search|find)\b/i.test(`${i.placeholder} ${i.getAttribute("aria-label") || ""} ${i.id}`)));
  function cardAway() { if (!card) return; const c = card; card = null; c.stop(); c.l.host.remove(); }
  function openFound() { if (!card || !card.info || !card.info.url || card.info.deleted) return; const p = parseAt(card.id), url = card.info.url; cardAway(); own(p).then((did) => { if (!did) leaveTo(url); }); }
  async function showCard(field, p) {
    if (card && card.field === field && card.id === p.words) return;
    cardAway();
    const l = layer(FIND, "find"), t = h("div.t", null, h("b", { text: `Looking for ${p.words}…` })), f = h("div.f", { role: "status" }, h("ct-id", { n: p.id }), t), me = card = { l, field, id: p.words, info: null, stop() {} };
    const place = () => { if (!field.isConnected || !field.getClientRects().length) { cardAway(); return; } const z = zoomAt(l.host), r = field.getBoundingClientRect(), W = root.innerWidth / z, H = root.innerHeight / z, w = f.offsetWidth, hh = f.offsetHeight; f.style.left = Math.max(8, Math.min(r.left / z, W - w - 8)) + "px"; f.style.top = (r.bottom / z + 6 + hh < H ? r.bottom / z + 6 : Math.max(8, r.top / z - hh - 6)) + "px"; };
    const away2 = (e) => { if (card === me && !e.composedPath().includes(l.host) && !e.composedPath().includes(field)) cardAway(); };
    root.addEventListener("resize", place); root.addEventListener("scroll", place, true); root.addEventListener("pointerdown", away2, true);
    me.stop = () => { root.removeEventListener("resize", place); root.removeEventListener("scroll", place, true); root.removeEventListener("pointerdown", away2, true); };
    l.b.append(f); place();
    const i = await find(p.words);
    if (card !== me) return;
    me.info = i;
    const head = i.why || (i.name ? `${i.name}` : i.what), sub = i.why ? "" : [i.what, i.program, p.words.slice(p.id.length + 1), i.deleted ? "deleted" + (i.gone ? " " + new Date(i.gone).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "") + (i.by ? " by " + i.by : "") : ""].filter(Boolean).join(" · ");
    t.replaceChildren(h("b", { text: head, title: head, style: i.why ? "white-space:normal;font-weight:400" : null }), sub ? h("small", { text: sub }) : "");
    if (i.url && !i.deleted) f.append(h("button.b.main.small", { type: "button", text: "Open", on: { click: openFound } }));
    place();
  }
  // the program or page whose name holds every word: the kit's own list, without the PC
  function byName(words) {
    const all = words.toLowerCase().split(/\s+/).filter(Boolean), hit = (n) => all.every((w) => n.toLowerCase().includes(w)), out = [];
    for (const [id, g] of Object.entries(NUMBERS.g)) if (id !== "apps" && hit(g[1])) out.push({ id: g[0] + "g", what: WHAT.g, name: g[1], program: "", url: SITE + g[2] });
    for (const [app, keys] of Object.entries(NUMBERS.w)) for (const [k, v] of Object.entries(keys)) if (k && k !== "panel" && (v[2] || app === "apps") && hit(v[1])) out.push({ id: v[0] + "w", what: WHAT.w, name: v[1], program: "", url: SITE + (NUMBERS.g[app] || [0, "", app + "/"])[2] + (v[2] || "") });
    return out.slice(0, 8);
  }
  async function findAll(words) {
    const own = byName(words), R = relay(), at = R && R.base, q = "id?max=24&find=" + encodeURIComponent(words);
    let r = null;
    if (at && at === root.location.origin) try { const x = await root.fetch(at + "/relay/" + q, { cache: "no-store" }); r = { ok: x.ok, d: await x.json() }; } catch (e) {} else r = await ask(q, undefined, true);
    const things = r && r.ok && Array.isArray(r.d.things) ? r.d.things.filter((x) => x && x.id && !x.deleted && !/[gw]$/.test(x.id)) : [];   // (programs and pages: from our own list, above)
    const list = things.map((x) => { const g = NUMBERS.g[x.program] || [0, x.program || "", (x.program || "") + "/"], a = x.at === undefined ? "#" + x.id : String(x.at); return { id: x.id, what: x.what || "", name: x.name || x.id, program: g[1], url: SITE + g[2] + (/^[#?]/.test(a) || !a ? a : "#" + a) }; });
    return { list: own.concat(list.filter((x) => !own.some((y) => y.id === x.id))), more: !!(r && r.ok && r.d.more), away: !r };
  }
  async function showAll(field, words) {
    if (card && card.field === field && card.id === "all:" + words) return;
    const l = card && card.field === field && card.many ? card.l : (cardAway(), layer(FIND, "find")), old = card && card.l === l ? card : null;   // (typing on: the same list is filled anew, nothing jumps)
    const f = old ? old.f : h("div.f.many", { role: "listbox", "aria-label": "What was found" }), me = { l, f, field, id: "all:" + words, many: true, info: null, stop: old ? old.stop : () => {} };
    card = me;
    const place = () => { if (!field.isConnected || !field.getClientRects().length) { cardAway(); return; } const z = zoomAt(l.host), r = field.getBoundingClientRect(), W = root.innerWidth / z, H = root.innerHeight / z, w = f.offsetWidth, hh = f.offsetHeight, under = H - r.bottom / z - 14, over = r.top / z - 14; f.style.left = Math.max(8, Math.min(r.left / z, W - w - 8)) + "px"; f.style.top = (hh <= under || under >= over ? r.bottom / z + 6 : Math.max(8, r.top / z - hh - 6)) + "px"; };
    if (!old) {
      const away2 = (e) => { if (card && card.l === l && !e.composedPath().includes(l.host) && !e.composedPath().includes(card.field)) cardAway(); };
      root.addEventListener("resize", place); root.addEventListener("scroll", place, true); root.addEventListener("pointerdown", away2, true);
      me.stop = () => { root.removeEventListener("resize", place); root.removeEventListener("scroll", place, true); root.removeEventListener("pointerdown", away2, true); };
      f.append(h("div.no", { text: "Looking…" })); l.b.append(f); place();
    }
    const r = await findAll(words);
    if (card !== me) return;
    const top = framedIn() ? "_top" : null;
    f.replaceChildren(...r.list.map((x) => h("a", { href: x.url, role: "option", target: top }, h("ct-id", { n: x.id, name: x.name }), h("div.t", null, h("b", { text: x.name, title: x.name }), h("small", { text: [x.what, x.program].filter(Boolean).join(" · ") })))),
      ...(!r.list.length ? [h("div.no", { text: r.away ? `Nothing here by that name, and ${pcName()} does not answer.` : `Nothing is called "${words}".` })] : r.more ? [h("div.no", { text: "There is more: type another word." })] : r.away ? [h("div.no", { text: `${pcName()} does not answer: only programs and pages are shown.` })] : []));
    if (f.firstElementChild && f.firstElementChild.tagName === "A") f.firstElementChild.classList.add("on");
    place();
  }
  const framedIn = () => root.CTPage.framed;
  const typed = (e) => { const i = e.composedPath()[0]; if (!isSearch(i)) { cardAway(); return; } if (i.dataset.ids === "all" && !parseAt(i.value)) { clearTimeout(typed.t); const v = i.value.trim(); if (v.length < 2) { cardAway(); return; } typed.t = setTimeout(() => { if (i.isConnected && i.value.trim() === v) showAll(i, v); }, 250); return; } const p = parseAt(i.value); if (p) { clearTimeout(typed.t); typed.t = setTimeout(() => { const q = parseAt(i.value); if (q && i.isConnected) showCard(i, q); }, 250); } else if (card && card.field === i) cardAway(); };
  root.addEventListener("input", typed, true);
  root.addEventListener("keydown", (e) => {
    if (!card || e.composedPath()[0] !== card.field) return;
    if (e.key === "Escape") { cardAway(); }
    else if (card.many) {
      const all = [...card.f.querySelectorAll("a")], k = all.findIndex((a) => a.classList.contains("on"));
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && all.length) { e.preventDefault(); if (k >= 0) all[k].classList.remove("on"); const n = all[(k + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]; n.classList.add("on"); n.scrollIntoView({ block: "nearest" }); }
      else if (e.key === "Enter" && k >= 0) { e.preventDefault(); e.stopPropagation(); all[k].click(); }
    }
    else if (e.key === "Enter" && card.info && card.info.url && !card.info.deleted) { e.preventDefault(); e.stopPropagation(); openFound(); }
  }, true);

  // ---- the link of a thing: <start page>#482i leads to it; <program>#482i opens it there (setup's ids) ----
  async function fromLink() {
    const p = /^#\d{1,6}[a-z](&[a-z]{1,8}=\d{1,7})*$/i.test(root.location.hash) && parseAt(root.location.hash.slice(1));
    if (!p) return;
    if (new URL(SITE).pathname !== root.location.pathname.replace(/index\.html$/, "") || !root.location.href.startsWith(SITE)) { await own(p); return; }
    const say = h("p", { text: `Looking for ${p.words}…`, style: "margin:14px 0" }), again = h("button.b.main", { type: "button", text: "Try again", hidden: true, on: { click: () => look() } });
    let w = null;
    const look = async () => {
      again.hidden = true; say.textContent = `Looking for ${p.words}…`;
      const i = await find(p.words);
      if (i.url && !i.deleted) { root.location.replace(i.url); return; }
      if (!w) w = openWindow(p.id, [say, again]);
      say.textContent = i.why || `${i.name || "It"} (${i.what}, ${i.program}) was deleted${i.gone ? " on " + new Date(i.gone).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""}${i.by ? " by " + i.by : ""}.`;
      again.hidden = !i.away;
    };
    await look();
  }
  const program = (id) => (NUMBERS.g[id] ? NUMBERS.g[id][0] + "g" : "");   // the number of a program: "6g"
  function idsStart() {
    for (const [n, c] of [["ct-id", Chip], ["ct-here", Here]]) if (!root.customElements.get(n)) root.customElements.define(n, c);
    const later = () => { drawHere(); setTimeout(lonely, 1200); fromLink(); };
    if (doc.readyState === "complete") later(); else root.addEventListener("load", later);
    root.addEventListener("hashchange", fromLink);
  }
  // log.js: a click on the version of any program opens its change log (Jon, 2026-12-22). A part of shell.js, as ids.js is, so every
  // program has it without a build of its own. The files come from changes.py, which git runs at every publish:
  //   <program>/changes.json { id, name, more, list: [{ v: "V1.0.20", t: seconds, i: ["one change", ...], w: ["V1.0.19"] }] }, newest first;
  //   changes-old.json the rest; apps/changes-all.json all programs together, each entry with p: "reader".
  //   Shell.log()                     this program;   Shell.log("reader") another one;   Shell.log("all") "What's new"
  //   Shell.log({ id, name, load })   anything else: load() gives { list } or { why } (Settings: the PC's own programs)
  const LOG = `
.lg{display:flex;flex-direction:column;gap:0}
.ls{position:sticky;top:-4px;z-index:1;margin:0 -18px;padding:10px 18px;background:var(--bg)}
.ls input{width:100%;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid var(--line);background:var(--soft);font-size:16px}
.v{padding:14px 0 6px}.v+.v{border-top:2px solid var(--line)}
.vh{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 12px;margin:0;font-size:1.32em;font-weight:750;line-height:1.3}
.vh .da{font-variant-numeric:tabular-nums}.vh .ag{color:var(--acc);font-variant-numeric:tabular-nums}
.vp{display:flex;align-items:center;gap:8px;margin:0 0 2px;font-size:1.05em;font-weight:700;color:var(--mut)}.vp img{width:26px;height:26px;border-radius:7px}
.vw{margin:1px 0 0;color:var(--mut);font-size:.84em}
.nw{align-self:center;padding:2px 9px;border-radius:99px;background:var(--ok,#2f9e58);color:#fff;font-size:.6em;font-weight:750;letter-spacing:.02em}
.nw.re{background:#ffd23d;color:#05060c;border:0;font:inherit;font-size:.6em;font-weight:750;cursor:pointer}
ul{list-style:none;margin:6px 0 4px;padding:0}li{padding:8px 0;font-size:.97em;line-height:1.45;overflow-wrap:anywhere}li+li{border-top:1px solid var(--line)}
mark{background:#ffd23d;color:#05060c;border-radius:3px}.no{padding:26px 0;color:var(--mut);text-align:center}`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  function agoText(t) {
    const s = Math.max(0, Math.round(Date.now() / 1000 - t)), two = (a, aw, b, bw) => plural(a, aw) + (b ? " and " + plural(b, bw) : "") + " ago";
    if (s < 60) return plural(s, "second") + " ago";
    if (s < 3600) return plural(Math.floor(s / 60), "minute") + " ago";
    if (s < 86400) return two(Math.floor(s / 3600), "hour", Math.floor((s % 3600) / 60), "minute");
    const d = Math.floor(s / 86400);
    if (d < 31) return two(d, "day", d < 7 ? Math.floor((s % 86400) / 3600) : 0, "hour");
    const m = Math.floor(d / 30.44);
    return m < 12 ? two(m, "month", m < 3 ? Math.floor(d - m * 30.44) : 0, "day") : two(Math.floor(m / 12), "year", m % 12, "month");
  }
  const dayText = (t) => { const d = new Date(t * 1000), o = { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }; if (d.getFullYear() !== new Date().getFullYear()) o.year = "numeric"; return d.toLocaleString("en-US", o).replace(" at ", ", "); };
  const verNum = (v) => (String(v || "").match(/\d+/g) || []).map(Number);
  const verNewer = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
  const ownVer = () => { const k = root.AppsKit && root.AppsKit.version; return (k && k.own) || val(O.version) || ""; };
  // "New since you were last here" (localStorage "ct:<person>:seen", this browser): the version of the last visit, and the one before it
  // until its log was looked at.
  function seenVer() {
    const id = progId(), v = ownVer();
    if (!id || !/\d/.test(v) || !root.location.href.startsWith(SITE)) return;
    const all = keptMine("seen"), s = all[id];
    if (!s) all[id] = { v }; else if (s.v !== v) all[id] = { v, old: s.done ? s.v : s.old || s.v }; else if (s.done && s.old) all[id] = { v }; else return;
    keepMine("seen", all);
  }
  const folderOf = (id) => (id === "apps" ? "apps/" : (NUMBERS.g[id] || [0, "", id + "/"])[2]);
  async function getJson(url) { const r = await root.fetch(url, { cache: "no-cache" }); if (!r.ok) throw new Error(String(r.status)); return r.json(); }

  function showLog(what, anchor) {
    const own = progId(), o = typeof what === "object" && what ? what : { id: what || own || "apps" }, all = o.id === "all", id = o.id, mine = !o.load && id === own;
    const box = h("div.lg"), list = h("div"), q = h("input", { type: "search", placeholder: all ? "Search all changes" : "Search the changes", "aria-label": "Search the changes", "data-ids": "off", autocomplete: "off", spellcheck: "false" });
    const name = o.name || (all ? "" : (NUMBERS.g[id] || [0, id === "apps" ? "Cool tools" : id])[1]);
    box.append(h("div.ls", null, q), list);
    const w = openWindow(all ? "What's new" : `What's new in ${name}`, [Object.assign(doc.createElement("style"), { textContent: LOG }), box], { wide: true, id: pageOf("apps", all ? "new" : "log"), anchor });
    const seen = keptMine("seen"), was = all ? (seen.all || {}).t || 0 : (seen[id] || {}).old || "", ver = mine ? ownVer() : "";
    let rows = null, more = false, names = {}, shown = 0, find = "", busy = false;
    const scroll = w.el.querySelector(".pb");
    const isNew = (r) => (all ? was > 0 && r.t > was : !!was && verNewer(r.v, was));
    const hit = (r) => !find || [r.v, names[r.p] || "", dayText(r.t), ...r.i].join("\n").toLowerCase().includes(find);
    const words = (t) => { if (!find) return t; const k = t.toLowerCase().indexOf(find); return k < 0 ? t : [t.slice(0, k), h("mark", { text: t.slice(k, k + find.length) }), t.slice(k + find.length)]; };
    function one(r) {
      const late = mine && ver && verNewer(r.v, ver);   // (out already, but this page is older)
      return h("div.v", null, all ? h("div.vp", null, h("img", { src: `${SITE}apps/icons/${r.p}-48.png`, alt: "", width: "26", height: "26" }), names[r.p] || r.p) : null,
        h("h3.vh", null, r.v ? h("span", null, words(r.v)) : null, h("span.da", { text: dayText(r.t) }), h("span.ag", { "data-t": r.t, text: agoText(r.t) }),
          late ? h("button.nw.re", { type: "button", text: "Reload to get it", on: { click: () => root.location.reload() } }) : isNew(r) ? h("span.nw", { text: "New since you were last here" }) : null),
        r.w && r.w.length ? h("p.vw", { text: "together with " + (r.w.length < 4 ? r.w.join(", ") : `${r.w[0]} to ${r.w[r.w.length - 1]}`) }) : null,
        h("ul", null, r.i.map((t) => h("li", null, words(t)))));
    }
    function draw(fresh) {
      if (!rows) return;
      if (fresh) { list.replaceChildren(); shown = 0; }
      const hits = rows.filter(hit), next = hits.slice(shown, shown + 14);
      shown += next.length; list.append(...next.map(one));
      if (!hits.length && !more) list.replaceChildren(h("p.no", { text: find ? `Nothing about "${q.value.trim()}".` : "No changes are noted yet." }));
      return shown < hits.length;
    }
    async function older() {   // the rest, when somebody scrolls to the end or searches
      if (!more || busy) return;
      busy = true;
      try { const d = await getJson(SITE + (all ? "apps/changes-all-old.json" : folderOf(id) + "changes-old.json")); rows = rows.concat(d.list || []); more = false; } catch (e) { more = !/^404$/.test(e.message); }
      busy = false;
    }
    async function fill() { while (rows && w.el.isConnected && scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 700) { if (draw()) continue; if (!more || busy) break; await older(); if (more) break; } }
    scroll.addEventListener("scroll", fill, { passive: true });
    q.addEventListener("input", async () => { find = q.value.trim().toLowerCase(); if (find && more) await older(); draw(true); scroll.scrollTop = 0; fill(); });
    const tick = root.setInterval(() => { if (!w.el.isConnected) { root.clearInterval(tick); return; } for (const e of list.querySelectorAll(".ag")) { const t = agoText(Number(e.dataset.t)); if (e.textContent !== t) e.textContent = t; } }, 1000);
    const start = async () => {
      list.replaceChildren(h("p.no", { text: "Looking…" }));
      let d = null, why = "";
      try { d = o.load ? await o.load() : await getJson(SITE + (all ? "apps/changes-all.json" : folderOf(id) + "changes.json")); why = (d && d.why) || ""; } catch (e) { why = root.navigator.onLine === false ? "No internet here, and this list was never opened on this device." : /^404$/.test(e.message) ? "No changes are noted for this program yet." : "The list did not come. Try again in a moment."; }
      if (!d || !d.list) { list.replaceChildren(h("p.no", null, why || "No changes are noted yet.", h("br"), h("button.b.small", { type: "button", text: "Try again", style: "margin-top:12px", on: { click: start } }))); return; }
      rows = d.list; more = !!d.more; names = d.names || {}; draw(true); fill();
      const s = keptMine("seen");
      if (all) s.all = { t: Math.max(...rows.slice(0, 1).map((r) => r.t), 0) }; else if (s[id]) s[id].done = true;
      if (all || s[id]) keepMine("seen", s);
    };
    start();
    return w;
  }

  // Where a version stands on a page: the line in the bar (the page's own or the Apps button's), a word ".ver", and on the start page
  // the line of each program (there only while the change log is switched on, since 2026-12-31). A click there opens the log, and does nothing else.
  const VER = ".verbar, .apps-verbar, .ver, [data-log]";
  const tileLogs = () => { try { return root.localStorage.getItem("ct:log") === "1"; } catch (e) { return false; } };
  function verOf(e) {
    const t = e.target && e.target.closest && e.target.closest(VER);
    if (!t || (!t.hasAttribute("data-log") && !/\d+\.\d+/.test(t.textContent)) || t.closest("[data-log='off']")) return null;
    const tile = t.closest("a.app[data-id]");
    if (tile && !t.hasAttribute("data-log") && !tileLogs()) return null;      // (a program's tile opens the program, unless he switched the change log on: front.html)
    return { el: t, id: t.getAttribute("data-log") || (tile ? tile.dataset.id : "") };
  }
  function logStart() {
    // (a bar that can be dragged takes the pointer for itself at the press, and the click then comes to the bar: the Banding Test. So
    // the press is remembered: a click that did not move since is a click on what was pressed.)
    let down = null;
    doc.addEventListener("pointerdown", (e) => { const v = verOf(e); down = v && { v, x: e.clientX, y: e.clientY, t: Date.now() }; }, true);
    doc.addEventListener("click", (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      const v = verOf(e) || (down && e.target.contains && e.target.contains(down.v.el) && Date.now() - down.t < 1500 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 ? down.v : null);
      down = null;
      if (v) { e.preventDefault(); e.stopPropagation(); showLog(v.id, null); }
    }, true);
    doc.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches(VER)) { const v = verOf(e); if (v) { e.preventDefault(); e.stopPropagation(); showLog(v.id, null); } } }, true);
    const look = () => {
      doc.head.append(Object.assign(doc.createElement("style"), { textContent: `.verbar,.apps-verbar,.ver{cursor:pointer}.verbar:hover,.apps-verbar:hover,:not(.verbar)>.ver:hover{text-decoration:underline}.verbar,.apps-verbar{position:relative}@media (pointer:coarse){.verbar::after,.apps-verbar::after{content:"";position:absolute;inset:-3px 0 -9px}}` }));
      for (const e of doc.querySelectorAll(".verbar, .apps-verbar")) { e.tabIndex = 0; e.setAttribute("role", "button"); e.setAttribute("aria-haspopup", "dialog"); e.title = "What's new: the changes of each version"; for (const a of e.querySelectorAll("[title]")) a.removeAttribute("title"); }
      seenVer();
    };
    const later = () => setTimeout(look, 1500);   // (the Apps button makes the line of a page that has none)
    if (doc.readyState === "complete") later(); else root.addEventListener("load", later);
  }
  // ---- voices in every program ----
  // The three dots end with the same three things everywhere (Jon, 2026-12-26: "press a button, and it will open up the full voice thingy in a window"): Voices (the Voice Manager in a window of its
  // own), Read to me (click any part of the page) and What is running (memory and graphics card). The file (voice-kit\src\plug.js) is fetched when the menu is opened, never before. A program that wants
  // none: setup({ voices: false }); one that reads aloud itself: setup({ read: false }), and those with a "sound" part of their own do not get "Read to me" anyway.
  const voiceMay = () => { const a = account(), R = relay(); return O.voices !== false && !!a && !!R && typeof R.fetch === "function" && !!R.canUse && R.canUse("voice") && !root.CTPage.framed && root.location.href.startsWith(SITE); };
  let plugAt = null;
  const plug = () => (!voiceMay() ? Promise.reject(new Error("no voices here")) : plugAt || (plugAt = root.VoicePlug ? Promise.resolve(root.VoicePlug) : new Promise((ok, no) => {
    const s = doc.createElement("script"); s.src = SITE + "voice-kit/voice-plug.js"; s.onload = () => ok(root.VoicePlug); s.onerror = () => { s.remove(); plugAt = null; no(new Error("not loaded")); }; doc.head.append(s);
  })).then((v) => { v.setup({ relay: relay(), app: progId() }); return v; }));
  const withPlug = (f) => () => plug().then(f).catch(() => {});
  function moreAll() {
    plug().catch(() => {}); const own = [...((typeof O.more === "function" ? O.more() : O.more) || [])]; if (!voiceMay()) return own;
    const id = progId(), a = account();
    return [...own, "-", id !== "voice-manager" ? { text: "Voices", sub: "Make, change and keep voices, in a window of its own", run: withPlug((v) => v.open()) } : null,
      O.read === false || O.sound ? null : { text: "Read to me", sub: "Then click any part of the page", on: !!(root.VoicePlug && root.VoicePlug.reading), run: withPlug((v) => (v.reading ? v.unread() : v.read({ grab: true }))) },
      a.kind === "main" && relay().canUse("home-link") ? { text: "What is running", sub: "AI models, graphics card and memory", run: withPlug((v) => v.running()) } : null];
  }
  // ---- type by voice in every text field ----
  // Voice-system's one microphone button (voice-kit\src\mic-button.js): it stands at the right end of the field somebody is in. The
  // file is fetched when the first text field is entered, never before; until the button is pressed there is no microphone and no
  // connection. For the main admin only at first (2026-12-22: no real microphone and no phone were tried yet), where Home Link may be
  // used; Home Link has its own. Off: "Sound and voice" in the Settings panel (mic). A program that wants none: setup({ mic: false }).
  const micOn = () => { try { return root.localStorage.getItem(mineKey("mic")) !== "0"; } catch (e) { return true; } };
  function micMay() {
    const a = account(), R = relay();
    return O.mic !== false && progId() !== "home-link" && !!a && a.kind === "main" && !!R && typeof R.ws === "function" && !!R.canUse && R.canUse("home-link");
  }
  let mic = 0;   // 1: asked for
  function micField(e) {
    const f = e.composedPath()[0];
    if (mic || root.VoiceMic || !f || !(f.tagName === "TEXTAREA" || (f.tagName === "INPUT" && /^(text|search)$/.test(f.type))) || !root.location.href.startsWith(SITE) || !micOn() || !micMay()) return;
    mic = 1;
    const s = doc.createElement("script");
    s.src = SITE + "voice-kit/voice-mic.js";
    s.onload = () => { if (root.VoiceMic) root.VoiceMic.setup({ relay: relay(), app: progId(), may: micMay, on: micOn }); };
    s.onerror = () => { s.remove(); setTimeout(() => { mic = 0; }, 60000); };   // (no internet: at a later field)
    doc.head.append(s);
  }
  root.addEventListener("focusin", micField, true);
  const micRow = () => (micMay() ? { kind: "switch", label: "Talk button in text fields", help: "A small microphone in the field you are in. Nothing listens before you press it.", get: micOn, set: (v) => { try { root.localStorage.setItem(mineKey("mic"), v ? "1" : "0"); } catch (e) {} }, def: true } : null);

  // What was used last on this device, for the start page ("Last used"): localStorage "ct:<person>:used", { program: time }.
  function used() {
    const framed = root.CTPage.framed;
    const b = doc.querySelector("apps-button[app]"), id = O.app || (b && b.getAttribute("app")) || "";
    if (framed || !id || id === "apps" || !root.location.href.startsWith(SITE)) return;
    const all = keptMine("used");
    all[id] = Date.now();
    keepMine("used", Object.fromEntries(Object.entries(all).filter(([, t]) => Number(t) > 0).sort((a, b) => b[1] - a[1]).slice(0, 40)));
  }
  if (root.location && root.location.href.startsWith(SITE)) { if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", person); else person(); }
  // "Continue" (Jon's list): a program says what is open in it, in a few words, and the start page shows them under its picture
  // in "Last used". Kept in this browser with the person's id: the next person who signs in here never sees them.
  // at: what the program's address needs to open just that ("#open=<id>"); without it the program opens as it does by itself.
  function last(words, at) {
    const id = O.app; if (!id || !root.location.href.startsWith(SITE)) return;
    const all = keptMine("last"), who = String((kept("relay-account") || {}).id || "");
    if (!words) delete all[id]; else all[id] = { t: String(words).slice(0, 80), a: /^[#?]/.test(at || "") ? String(at).slice(0, 300) : "", w: who };
    keepMine("last", all);
  }
  if (root.location && root.location.href.startsWith(SITE)) root.setTimeout(() => visit().catch(() => {}), 2500);

  const api = {
    VERSION, look: lookPart, setup, menu, closeMenu: () => closeMenu(), settings: (part) => settings(part), window: (title, el) => openWindow(title, el), rows: rowsElement, away, back, gate, twice, refresh, state,
    account: openAccount, quiet, app, last: lastByHand, page, here, find, go, program, copy: copyText, log: showLog, get open() { return win ? win.title : ""; }, close() { if (win) win.close(); },
  };
  const waiting = (stub && stub.q) || [];
  root.Shell = stub ? Object.defineProperties(stub, Object.getOwnPropertyDescriptors(api)) : api;   // (not Object.assign: that would freeze the getter "open")
  delete root.Shell.q;
  idsStart();
  logStart();
  if (!root.customElements.get("shell-end")) root.customElements.define("shell-end", End);
  for (const [name, args] of waiting) try { api[name](...args); } catch (e) { console.error(e); }
})(typeof window !== "undefined" ? window : globalThis);
/* apps-button.js 1.159: the Apps button of Jon's web programs. ONE source: Projects\app-kit\apps-button.js.
   Pages never copy this file: they take app-kit\dist\apps.js (this button plus the window kit it needs) or, when the
   page already carries window-kit.js, app-kit\dist\apps-button.js; or they load the published
   https://jonnystokes.github.io/cooltools/apps/apps.js. The rules: Projects\WEB-APP-CONVENTIONS.md.

     <apps-button app="file-manager"></apps-button>     the first thing in the page's top bar, top left

   Three thick bars (magenta, yellow, cyan) and the word "Apps" on black with a neon edge: one look in every program,
   made to clash with any page, because it is the way out of this program into another. Then a plain divider (Jon,
   2026-11-07: only the button stands out): 1 px in the bar's own text colour, faint, so it blends with each app's bar.
   A click opens the Apps menu (the launcher, cool-tools/apps/) in a floating window (the window kit; a full-screen
   sheet on a phone); a second click closes it, and so does a press beside it, which presses nothing under it (Jon's
   rule for menus, 2026-11-12). The menu marks the program named by app="...". When the menu cannot load (this device
   offline, the site down), the window says so in plain words, with Try again.

   The version (2026-12-22, on the live site only): a page that shows no version line of its own gets one in its bar
   from this button ("V1.0.29 · updated Dec 11, 2026, 2:05 PM · 12 minutes ago"), and every page is told when a newer
   version was published while it stood open: the line becomes "New version ...: tap to reload" (never by itself).

   Attributes:
     app="<id>"         this program's id in app-kit\programs.json: the menu marks it "You are here"
     stack              bars above the word (for a tight bar); stack="720": only while the page is 720 px wide or less
     launcher="<url>"   another menu address (tests)
     in-frame           show the button inside a frame too. Hidden there by default: inside another page's window a
                        program chosen from the menu would take that page's whole tab
   Size: CSS --apps-h on the element is the button's height (default 36px; the bars, the word and the divider scale
   with it):  apps-button { --apps-h: 40px; }
   The divider takes the bar's text colour by itself; --apps-sep sets it to the app's own line colour instead (a
   light-dark() pair works: the button takes the page's light or dark color-scheme):
     apps-button { --apps-sep: var(--line); }
   Focus: when the menu closes, the focus goes back to the page, not to the button, so the page's own keys work at
   once (Space would press the button again); the button stays in the Tab order.
   Script: AppsKit.open({ app }), AppsKit.close(), AppsKit.window (the open menu's window, or null),
   AppsKit.launcher (the menu's address), AppsKit.VERSION, AppsKit.version (on the live site: .own, .look() asks now). */
(function (root) {
  "use strict";
  if (root.AppsKit) return; // two copies on one page (a built-in one and the published one): the first serves
  const VERSION = "1.159";
  // The menu comes from the site the page itself is on, so the menu's account strip reads the same browser memory
  // (one origin) and the same relay.json as the program: the live site. Any other page (a file on this device, a
  // test page) gets the live site's menu too; launcher="..." overrides.
  const SITES = ["https://jonnystokes.github.io/cooltools/"];
  const LAUNCHER = (() => {
    let href = "";
    try { href = root.location.href; } catch (e) {}
    const site = SITES.find((s) => href.startsWith(s)) || SITES[0];
    return site + "apps/";
  })();
  const LIVE = (() => { try { return SITES.some((s) => root.location.href.startsWith(s)); } catch (e) { return false; } })();
  const W = 460, H = 780;        // the menu window's first size (less on a short screen); the window kit remembers
                                 // what the person makes it
  // its key in the window kit (localStorage wk-win:apps:<person>): the same in every program, for each person by themselves
  const who = () => { try { return String((JSON.parse(localStorage.getItem("relay-account") || "{}") || {}).id || "nobody"); } catch (e) { return "nobody"; } }, NAME = () => "apps:" + who();
  let current = null;            // { win, href } while the menu is open

  const BARS = ["#ff3df2", "#ffd23d", "#3dfcff"];
  const CSS = `
:host{all:initial;color:inherit;color-scheme:inherit;display:inline-flex;align-items:center;flex:none;vertical-align:middle;--h:var(--apps-h,36px)}
.b{all:unset;box-sizing:border-box;position:relative;display:inline-flex;flex-direction:row;align-items:center;justify-content:center;
  gap:calc(var(--h)*.2);height:var(--h);padding:0 calc(var(--h)*.3) 0 calc(var(--h)*.26);border:2px solid transparent;border-radius:calc(var(--h)*.28);
  background:linear-gradient(#0b0816,#0b0816) padding-box,linear-gradient(120deg,${BARS[0]},${BARS[1]} 52%,${BARS[2]}) border-box;
  color:#fff;font:800 calc(var(--h)*.42)/1 "Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif;letter-spacing:.015em;
  white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:manipulation;
  box-shadow:0 0 0 1px rgba(0,0,0,.65),0 0 calc(var(--h)*.3) rgba(255,61,242,.55),0 0 calc(var(--h)*.55) rgba(61,252,255,.3);
  transition:box-shadow .15s,filter .15s,transform .08s}
.b:hover{filter:brightness(1.15) saturate(1.1);box-shadow:0 0 0 1px rgba(0,0,0,.65),0 0 calc(var(--h)*.42) rgba(255,61,242,.85),0 0 calc(var(--h)*.8) rgba(61,252,255,.5)}
.b:active{transform:translateY(1px) scale(.97)}
.b:focus-visible{outline:2px solid #000;outline-offset:2px;box-shadow:0 0 0 6px #fff,0 0 calc(var(--h)*.5) rgba(255,61,242,.9)}
.b[aria-expanded=true]{box-shadow:0 0 0 1px rgba(0,0,0,.65),0 0 0 calc(var(--h)*.09) rgba(255,210,61,.55),0 0 calc(var(--h)*.5) rgba(255,61,242,.8)}
.bars{display:flex;flex-direction:column;justify-content:center;gap:calc(var(--h)*.085);width:calc(var(--h)*.5);flex:none}
.bars i{display:block;height:calc(var(--h)*.12);height:round(calc(var(--h)*.12),1px);border-radius:99px}
.bars i:nth-child(1){background:${BARS[0]};box-shadow:0 0 calc(var(--h)*.14) rgba(255,61,242,.8)}
.bars i:nth-child(2){background:${BARS[1]};box-shadow:0 0 calc(var(--h)*.14) rgba(255,210,61,.7)}
.bars i:nth-child(3){background:${BARS[2]};box-shadow:0 0 calc(var(--h)*.14) rgba(61,252,255,.7)}
.w{display:block;text-shadow:0 0 calc(var(--h)*.22) rgba(255,255,255,.4)}
.sep{display:block;flex:none;width:1px;height:calc(var(--h)*.72);margin:0 calc(var(--h)*.2) 0 calc(var(--h)*.3);background:var(--apps-sep,rgba(127,127,127,.4))}
@supports (color:color-mix(in srgb,red,blue)){.sep{background:var(--apps-sep,color-mix(in srgb,currentColor 22%,transparent))}}`;
  // The stacked form (bars above the word), for a tight bar: the same parts, arranged in a column.
  const STACK = `
.b{flex-direction:column;gap:calc(var(--h)*.07);padding:0 calc(var(--h)*.17);border-radius:calc(var(--h)*.24);font-size:calc(var(--h)*.27);letter-spacing:.04em}
.bars{width:calc(var(--h)*.52);gap:calc(var(--h)*.075)}
.bars i{height:calc(var(--h)*.1);height:round(calc(var(--h)*.1),1px)}
.sep{margin:0 calc(var(--h)*.16) 0 calc(var(--h)*.22)}`;
  function stackCss(v) {
    if (v === null) return "";
    const px = parseInt(v, 10);
    return px > 0 ? `@media (max-width:${px}px){${STACK}}` : STACK;
  }
  const inFrame = () => root.CTPage.framed;

  // ---- the menu window --------------------------------------------------------------------------------------------
  // Its first place is just under the button (the window kit has no place option, so its remembered place is set
  // before it opens); once the person moves or resizes it, the window kit keeps their place and this leaves it be.
  function place(anchor) {
    try {
      const key = "wk-win:" + NAME(), at = `ct:${who()}:apps-place`, seeded = localStorage.getItem(at);
      // (the place of before 2026-12-22 was everybody's: who comes first takes it along)
      if (localStorage.getItem(key) === null && localStorage.getItem("wk-win:apps") !== null) { if (localStorage.getItem("wk-win:apps") !== localStorage.getItem("apps-place")) localStorage.setItem(key, localStorage.getItem("wk-win:apps")); localStorage.removeItem("wk-win:apps"); localStorage.removeItem("apps-place"); }
      const saved = localStorage.getItem(key);
      if (saved && saved !== seeded) return;   // the person's own place
      const r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 8, bottom: 8 };
      const y = Math.round(r.bottom + 8);
      const g = JSON.stringify({ x: Math.max(8, Math.round(r.left)), y, w: Math.min(W, innerWidth - 16), h: Math.max(320, Math.min(H, innerHeight - y - 8)), max: false });
      localStorage.setItem(key, g);
      localStorage.setItem(at, g);
    } catch (e) { /* no storage: the window kit centres it */ }
  }

  function open(o) {
    o = o || {};
    if (current) { current.win.front(); current.win.focus(); return current.win; }
    const u = new URL(o.launcher || api.launcher, location.href);
    if (o.app) u.searchParams.set("app", String(o.app).slice(0, 60));
    const href = u.href;
    if (!root.WindowKit) { location.href = href; return null; } // no window kit on this page: the menu as a page
    place(o.anchor);
    const btn = o.anchor || null;
    const win = root.WindowKit.open(href, {
      title: "Apps", name: NAME(), width: W, height: H,
      onClose: () => {
        if (current && current.win === win) { current.stop(); current = null; }
        if (btn) { btn.setAttribute("aria-expanded", "false"); letGo(btn); }
      },
    });
    if (btn) btn.setAttribute("aria-expanded", "true");
    current = watch(win, href);
    current.arm();
    shield(win);
    return win;
  }
  // A press beside the menu only closes it: a see-through layer lies over the page, just under the window (the window
  // kit's windows start at 2147482001). It stays until that press's click has come and been stopped, because a tap's
  // click goes to whatever is under the finger when it lifts. While the account page is in the window (a name or a
  // password may be half typed) the layer is away.
  function shield(win) {
    const el = document.createElement("div");
    el.className = "apps-shield";
    el.style.cssText = "position:fixed;inset:0;z-index:2147482000;background:transparent;margin:0;padding:0;border:0";
    let pressed = false, t = 0;
    const gone = () => { clearTimeout(t); el.remove(); };
    const eat = (e) => { e.preventDefault(); e.stopPropagation(); };
    el.addEventListener("pointerdown", (e) => { eat(e); if (pressed) return; pressed = true; win.close(); t = setTimeout(gone, 1500); });
    el.addEventListener("pointerup", eat);
    el.addEventListener("pointercancel", gone);
    el.addEventListener("click", (e) => { eat(e); gone(); });
    el.addEventListener("contextmenu", (e) => { eat(e); gone(); });
    if (win.on) win.on("title", (m) => { el.style.display = m && m.text && m.text !== "Apps" ? "none" : ""; });
    win.closed.then(() => { if (!pressed) gone(); });
    document.body.appendChild(el);
  }
  function close() { if (current) current.win.close(); }
  // The window kit gives the focus back to what had it when the menu opened, which is this button (the click put it
  // there). Left there, the page's own keys would press it: Space or Enter opens the menu again (HYPERWAVE's Space).
  // So the focus goes back to the page. The button stays in the Tab order: the keyboard still reaches it with Tab.
  function letGo(btn) {
    const sr = btn.getRootNode();
    if (sr && sr.activeElement === btn) btn.blur();
  }

  // ---- when the menu cannot load ------------------------------------------------------------------------------------
  // The menu page says "ready" (the window kit's protocol) as soon as it runs. Offline when the window opens, or its
  // frame loaded something that never said ready (the browser's own error page), or nothing at all within 20 s:
  // the window shows a plain message instead, with Try again (and tries again by itself when the device is back
  // online). A late "ready" still wins: the message goes and the menu shows.
  function watch(win, href) {
    let ok = false, loadT = 0, slowT = 0, box = null;
    const st = { win, href };
    const why = () => (navigator.onLine === false ? "offline" : "noload");
    // (a device says "online" a moment before the net really works: then it tries a few times more by itself)
    let more = 0;
    const fail = (kind) => { if (ok || current !== st) return; show(kind); if (more > 0 && kind === "noload") { more--; setTimeout(() => { if (!ok && current === st) retry(); }, 1500); } };
    const arm = () => {
      clearTimeout(slowT);
      slowT = setTimeout(() => fail(why()), 20000);
      if (navigator.onLine === false) fail("offline");
    };
    const onLoad = () => { clearTimeout(loadT); loadT = setTimeout(() => fail(why()), 2500); };
    const onOnline = () => { if (box && box.isConnected && !ok) { more = 4; retry(); } };
    function show(kind) {
      if (!box) {
        box = document.createElement("div");
        box.className = "apps-fail";
        box.style.cssText = "flex:1 1 auto;min-height:0;overflow:auto;display:block;margin:0;padding:0;border:0";
        const sr = box.attachShadow({ mode: "open" });
        sr.innerHTML = `<style>${FAIL_CSS}</style><div class="m" role="alert"><div class="bars" aria-hidden="true"><i></i><i></i><i></i></div><h2></h2><p class="t"></p><p class="f"></p><button type="button">Try again</button></div>`;
        sr.querySelector("button").addEventListener("click", retry);
        win.frame.after(box);
      }
      const sr = box.shadowRoot;
      sr.querySelector("h2").textContent = kind === "offline" ? "No internet" : "The Apps menu did not load";
      sr.querySelector(".t").textContent = kind === "offline"
        ? "The Apps menu comes from the Cool tools site, and this device is offline. Connect it to the internet, then try again."
        : "The Cool tools site (jonnystokes.github.io) could not be reached: no internet here, or the site is down.";
      sr.querySelector(".f").textContent = location.protocol === "file:"
        ? "This page is a file on this device; the menu of programs still comes from the web."
        : "";
      box.hidden = false;
      box.style.display = "block";
      win.frame.style.display = "none";
    }
    function hide() { if (box) box.style.display = "none"; win.frame.style.display = ""; }
    function retry() { hide(); win.frame.src = href; arm(); }
    win.frame.addEventListener("load", onLoad);
    root.addEventListener("online", onOnline);
    win.ready.then(() => { ok = true; clearTimeout(loadT); clearTimeout(slowT); hide(); });
    st.stop = () => { clearTimeout(loadT); clearTimeout(slowT); root.removeEventListener("online", onOnline); };
    st.retry = retry;
    st.arm = arm;   // open() calls it once this is the current menu
    return st;
  }
  const FAIL_CSS = `
:host{all:initial;display:block}
.m{box-sizing:border-box;min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:28px 24px;text-align:center;
  background:#05060c;color:#eaf1ff;font:15px/1.45 "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif}
.bars{display:flex;flex-direction:column;gap:5px;width:34px;margin-bottom:6px;opacity:.55}
.bars i{display:block;height:6px;border-radius:9px}.bars i:nth-child(1){background:${BARS[0]}}.bars i:nth-child(2){background:${BARS[1]}}.bars i:nth-child(3){background:${BARS[2]}}
h2{margin:0;font-size:19px;font-weight:700}
p{margin:0;max-width:30em;color:#b8c4dc}p:empty{display:none}.f{font-size:13.5px;color:#8d9ab6}
button{all:unset;box-sizing:border-box;margin-top:8px;padding:10px 20px;border-radius:10px;background:#ffd23d;color:#05060c;font-weight:700;cursor:pointer}
button:hover{filter:brightness(1.08)}button:focus-visible{outline:2px solid #fff;outline-offset:2px}`;

  // ---- the version: the line for a page that has none, and "New version" for every page --------------------------------
  // The page's own version is read from what its build wrote into it; the published one from version.json beside it.
  const NUM = /(\d+)\.(\d+)(?:\.(\d+))?/;
  const numbers = (s) => { const m = NUM.exec(String(s || "")); return m ? [+m[1], +m[2], +(m[3] || 0)] : null; };
  const newer = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
  function ownVersion() {
    const attr = (sel, name) => { const e = document.querySelector(sel); return e ? e.getAttribute(name) : ""; };
    const words = (sel) => { const e = document.querySelector(sel); return e && e.textContent.length < 120 ? e.textContent : ""; };
    const from = [attr('meta[name="app-version"]', "content"), attr(".verbar[data-v]", "data-v"), attr("html[data-version]", "data-version"),
      attr("body[data-version]", "data-version"), attr("[data-build]", "data-build"), words(".verbar .ver"), words("header .ver"), words("p.ver")];
    for (const s of from) if (numbers(s)) return s;
    // no mark of its own: the comment at the top of the page (Feel-o-Meter V1.0.5 (built ...) or its script
    // (VERSION = "1.0.5": three numbers, so never a kit's own)
    for (const n of [...document.childNodes, ...document.head.childNodes]) if (n.nodeType === 8) { const m = /\bV\d+\.\d+\.\d+/.exec(n.data.slice(0, 300)); if (m) return m[0]; }
    for (const s of document.scripts) if (!s.src) { const m = /\bVERSION\s*=\s*"(V?\d+\.\d+\.\d+)"/.exec(s.textContent); if (m) return m[1]; }
    return "";
  }
  // "2026-12-05 12:37 PM", the PC's clock, read as this device's (as versions.js does)
  function builtAt(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{1,2}):(\d{2}) ([AP])M$/.exec(String(s || "").trim());
    return m ? new Date(+m[1], +m[2] - 1, +m[3], (+m[4] % 12) + (m[6] === "P" ? 12 : 0), +m[5]).getTime() : 0;
  }
  function lineText(v, at, short) {
    if (!at) return v;
    const d = new Date(at), s = Math.max(0, Math.round((Date.now() - at) / 1000));
    const [n, word, abbr] = s < 60 ? [s, "second", "s"] : s < 3600 ? [Math.floor(s / 60), "minute", "min"] : s < 86400 ? [Math.floor(s / 3600), "hour", "h"] : [Math.floor(s / 86400), "day", "d"];
    const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }), day = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    return short ? `${v} \u00b7 ${s < 86400 ? time : day} \u00b7 ${n} ${abbr} ago` : `${v} \u00b7 updated ${day}, ${time} \u00b7 ${n} ${word}${n === 1 ? "" : "s"} ago`;
  }
  const LINE_CSS = "flex:0 0 100%;order:99;box-sizing:border-box;width:100%;min-width:0;margin:0;padding:0;border:0;font-size:11.5px;line-height:1.25;font-weight:400;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.72;font-variant-numeric:tabular-nums;user-select:none;-webkit-user-select:none";
  const EVERY = 5 * 60000, SOON = 45000;
  let verStarted = false;
  function version(btn) {
    if (verStarted || !LIVE || inFrame()) return;
    verStarted = true;
    const go = () => { try { versionStart(btn); } catch (e) { console.warn("apps-button: the version line: " + e); } };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
  }
  function versionStart(btn) {
    let own = ownVersion(), line = document.querySelector(".verbar"), mine = null, small = null, at = 0, last = 0, note = null;
    const shown = () => (/^\d/.test(own) ? "V" + own : (/V?\d+\.\d+(\.\d+)?/.exec(own) || [own])[0]);
    const bar = btn.parentElement;
    const wrap = () => { if (getComputedStyle(bar).display.includes("flex")) { bar.style.flexWrap = "wrap"; bar.style.height = "auto"; } };
    function row() {   // a row of its own, the last thing in the bar
      mine = document.createElement("div");
      mine.className = "verbar apps-verbar";
      mine.title = "This page's version, when it was made and how long ago";
      mine.style.cssText = LINE_CSS;
      mine.textContent = own ? shown() : "\u00a0";
      wrap();
      bar.append(mine);
      line = mine;
      root.dispatchEvent(new Event("resize"));   // a page that measured its bar measures it again
    }
    if (!line) {
      // a bar that has its version as a word under the name (Thaw, Mayhem): that word grows into the line, when it fits
      small = bar.querySelector(".ver");
      if (small) line = small; else row();
    }
    const draw = () => {
      if (!mine && !small) return;
      const t = lineText(shown(), at, !!small || root.innerWidth <= 720 || bar.clientWidth < 480);
      if (own && line.textContent !== t) line.textContent = t;
      if (small && (document.documentElement.scrollWidth > root.innerWidth || bar.scrollWidth > bar.clientWidth + 1 || small.scrollWidth > small.clientWidth + 1)) {
        small.style.setProperty("display", "none", "important");
        small = null;
        row();
        draw();
      }
    };
    const key = "apps-reloaded:" + location.pathname;
    function tell(v) {
      if (note) { note.dataset.v = v; return; }
      note = document.createElement("div");
      note.className = "apps-newver";
      note.style.cssText = LINE_CSS + ";opacity:1;overflow:visible;padding:2px 0 3px";
      note.innerHTML = `<button type="button" style="all:unset;box-sizing:border-box;position:relative;display:inline-block;max-width:100%;padding:3px 14px;border-radius:99px;background:#ffd23d;color:#05060c;font:700 13px/1.35 'Segoe UI',system-ui,sans-serif;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;touch-action:manipulation"></button>`;
      note.dataset.v = v;
      const b = note.firstChild;
      // (the reload just now brought the old page once more: the new one is still on its way through GitHub)
      let was = "";
      try { was = sessionStorage.getItem(key) || ""; } catch (e) {}
      b.textContent = was === v ? "New version is on its way: tap to try again" : "New version: tap to reload";
      b.title = `Version ${v} is out; this page is ${shown()}`;
      b.addEventListener("click", () => { try { sessionStorage.setItem(key, note.dataset.v); } catch (e) {} b.textContent = "Loading the new version\u2026"; location.reload(); });
      if (small) { wrap(); bar.append(note); } else line.after(note);   // (a word under the name has no room for it: a row of its own)
      line.style.setProperty("display", "none", "important");
    }
    async function look() {
      last = Date.now();
      let j = null;
      try { const r = await fetch(new URL("version.json", location.href.split("#")[0].split("?")[0]).href + "?t=" + last, { cache: "no-store" }); if (r.ok) j = await r.json(); } catch (e) {}
      if (!j || !numbers(j.version)) return;
      if (!numbers(own)) own = String(j.version);   // a page that does not know its version: what is published now
      const a = numbers(own), b = numbers(j.version);
      if (newer(b, a)) tell(String(j.version));
      else if (!newer(a, b)) { at = builtAt(j.built); draw(); try { sessionStorage.removeItem(key); } catch (e) {} }
    }
    draw();
    look();
    let tick = 0;
    const beat = () => { clearTimeout(tick); if (!document.hidden) draw(); tick = setTimeout(beat, at && Date.now() - at < 60000 ? 1000 : 15000); };
    setTimeout(beat, 1500);
    setInterval(() => { if (!document.hidden && Date.now() - last >= EVERY - 1000) look(); }, 60000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { draw(); if (Date.now() - last > SOON) look(); } });
    root.addEventListener("pageshow", (e) => { if (e.persisted) look(); });
    root.addEventListener("resize", draw);
    api.version = { get own() { return shown(); }, look, get note() { return note; } };
  }

  // ---- the element ------------------------------------------------------------------------------------------------
  class AppsButton extends HTMLElement {
    static get observedAttributes() { return ["stack"]; }
    constructor() {
      super();
      const sr = this.attachShadow({ mode: "open" });
      sr.innerHTML = `<style></style><button class="b" type="button" aria-haspopup="dialog" aria-expanded="false" title="Apps: open another of Jon's programs"><span class="bars" aria-hidden="true"><i></i><i></i><i></i></span><span class="w">Apps</span></button><span class="sep" aria-hidden="true"></span>`;
      this._style = sr.querySelector("style");
      this._btn = sr.querySelector("button");
      this._btn.addEventListener("click", () => {
        if (current) close();
        else open({ app: this.getAttribute("app") || "", launcher: this.getAttribute("launcher") || "", anchor: this._btn });
      });
      // Enter and Space belong to the button. A page's own shortcuts on document see this element (not the button
      // inside it), so a page that presses focused buttons itself, or opens its list's row on Enter, would take them.
      for (const t of ["keydown", "keypress", "keyup"]) this._btn.addEventListener(t, (e) => { if (e.key === "Enter" || e.key === " ") e.stopPropagation(); });
      this._paint();
    }
    connectedCallback() { if (inFrame() && !this.hasAttribute("in-frame")) this.style.display = "none"; version(this); }
    attributeChangedCallback() { this._paint(); }
    _paint() { this._style.textContent = CSS + stackCss(this.getAttribute("stack")); }
    focus(o) { this._btn.focus(o); }
    click() { this._btn.click(); }
  }

  const api = {
    VERSION, launcher: LAUNCHER, open, close,
    get window() { return current ? current.win : null; },
  };
  root.AppsKit = api;
  if (root.customElements && !root.customElements.get("apps-button")) root.customElements.define("apps-button", AppsButton);
})(typeof window !== "undefined" ? window : globalThis);
    "spare:end";
    if (!ran && failed) again();
  }
  let tries = 0;
  function again() {   // (only in a page without the copy: the live file did not come)
    setTimeout(() => { if (!root.AppsKit) load(); }, Math.min(30000, 1500 * 2 ** tries++));
  }
  let href = "";
  try { href = root.location.href; } catch (e) {}
  if (!href.startsWith(SITE) || !root.document || !root.customElements) { builtIn(); return; }
  try {
    const keep = root.document.createElement("style");
    keep.textContent = "apps-button:not(:defined){display:inline-block;flex:none;vertical-align:middle;width:calc(var(--apps-h,36px)*2.9);height:var(--apps-h,36px)}shell-end:not(:defined){display:inline-block;flex:none;margin-left:auto;width:182px;height:var(--shell-h,40px)}";
    (root.document.head || root.document.documentElement).appendChild(keep);
    load();
  } catch (e) { builtIn(true); }
  function load() {
    const s = root.document.createElement("script");
    s.src = LIVE;
    s.async = true;
    const timer = setTimeout(builtIn, WAIT_MS);
    s.onload = () => { clearTimeout(timer); if (!root.AppsKit) builtIn(true); };
    s.onerror = () => { clearTimeout(timer); s.remove(); builtIn(true); };
    (root.document.head || root.document.documentElement).appendChild(s);
  }
})(typeof window !== "undefined" ? window : globalThis);
