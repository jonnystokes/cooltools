/* apps-button.js 1.61, the loader (Jon, 2026-11-13: "never touch the other apps again"). ONE source:
   Projects\app-kit\apps-loader.js; app-kit\build.py wraps the button (app-kit\apps-button.js) in it. Never edit a copy.

   A page carries this loader (in app-kit\dist\apps.js or dist\apps-button.js, copied in by its build), but on the live
   site the button that runs is the LIVE one: https://jonnystokes.github.io/cooltools/apps/button.js, published with the
   Apps menu. So a change to the Apps button reaches every program when the Apps kit is published, with no program
   rebuilt (the menu itself, the list, the icons and the versions were already live: the button opens apps/ in a frame).
   The copy built in below is the fallback: it runs when the page is not on the live site (a file on this device, a
   test page, PC Relay's own window), when the live file cannot be loaded (offline: an error comes at once), or when it
   has not come after 4 seconds. Whichever runs first serves; the other sees window.AppsKit and stands aside.
   While the live button loads, the place of <apps-button> is kept, so the bar does not jump.
   The live button runs on the page's own window kit (window-kit.js 3, in the page): it must keep working with it. */
(function (root) {
  "use strict";
  if (root.AppsKit || root.__appsKitLoading) return;
  root.__appsKitLoading = true;
  const SITE = "https://jonnystokes.github.io/cooltools/";
  const LIVE = SITE + "apps/button.js";
  const WAIT_MS = 4000;
  let ran = false;
  function builtIn() {
    if (ran || root.AppsKit) return;
    ran = true;
/* apps-button.js 1.61: the Apps button of Jon's web programs. ONE source: Projects\app-kit\apps-button.js.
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
  const VERSION = "1.61";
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
  const NAME = "apps";           // its key in the window kit (localStorage wk-win:apps); the same in every program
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
  const inFrame = () => { try { return root.self !== root.top; } catch (e) { return true; } };

  // ---- the menu window --------------------------------------------------------------------------------------------
  // Its first place is just under the button (the window kit has no place option, so its remembered place is set
  // before it opens); once the person moves or resizes it, the window kit keeps their place and this leaves it be.
  function place(anchor) {
    try {
      const key = "wk-win:" + NAME, seeded = localStorage.getItem("apps-place");
      const saved = localStorage.getItem(key);
      if (saved && saved !== seeded) return;   // the person's own place
      const r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 8, bottom: 8 };
      const y = Math.round(r.bottom + 8);
      const g = JSON.stringify({ x: Math.max(8, Math.round(r.left)), y, w: Math.min(W, innerWidth - 16), h: Math.max(320, Math.min(H, innerHeight - y - 8)), max: false });
      localStorage.setItem(key, g);
      localStorage.setItem("apps-place", g);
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
      title: "Apps", name: NAME, width: W, height: H,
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
    const fail = (kind) => { if (!ok && current === st) show(kind); };
    const arm = () => {
      clearTimeout(slowT);
      slowT = setTimeout(() => fail(why()), 20000);
      if (navigator.onLine === false) fail("offline");
    };
    const onLoad = () => { clearTimeout(loadT); loadT = setTimeout(() => fail(why()), 2500); };
    const onOnline = () => { if (box && box.isConnected && !ok) retry(); };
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
  }
  let href = "";
  try { href = root.location.href; } catch (e) {}
  if (!href.startsWith(SITE) || !root.document || !root.customElements) { builtIn(); return; }
  try {
    const keep = root.document.createElement("style");
    keep.textContent = "apps-button:not(:defined){display:inline-block;flex:none;vertical-align:middle;width:calc(var(--apps-h,36px)*2.9);height:var(--apps-h,36px)}";
    (root.document.head || root.document.documentElement).appendChild(keep);
    const s = root.document.createElement("script");
    s.src = LIVE;
    s.async = true;
    const timer = setTimeout(builtIn, WAIT_MS);
    s.onload = () => { clearTimeout(timer); if (!root.AppsKit) builtIn(); };
    s.onerror = () => { clearTimeout(timer); builtIn(); };
    (root.document.head || root.document.documentElement).appendChild(s);
  } catch (e) { builtIn(); }
})(typeof window !== "undefined" ? window : globalThis);
