/* sw.js 1.159: Cool tools as an app that also opens without internet (Jon's go of 2026-12-22). Source:
   Projects\app-kit\sw.js; the kit's build publishes it as <site>/sw.js, and the live Apps button's file (shell.js) registers it
   on every page of the site.

   ONE RULE: the newest version always comes first. Every page and script is asked from the site, and the browser may not
   answer from its own ten-minute memory; what came is kept. Only when the site does not answer (no internet, or not within
   WAIT) the copy from last time is shown. So nobody is stuck on an old version while there is a net; and a page that came
   from the copy says "New version: tap to reload" by itself as soon as it can look (apps-button.js).

   What it never touches: the PC (another address), anything asked with "no-store" (version.json, relay.json), parts of files
   (sound and video), and everything big or not a page, a script, a style, a list or a program's icon: the voices and the
   games' sounds have their own stores.

   To switch it off for everybody: publish sw-off.js in its place (its first lines say how). */
"use strict";
const STORE = "ct-app", ROOT = new URL("./", self.location.href).href, WAIT = 4000, BIG = 8 * 1048576;
const FIRST = ["./", "apps/programs.json", "apps/", "apps/button.js", "apps/versions.js", "manifest.webmanifest", "apps/icons/apps-48.png", "apps/icons/apps-192.png"];
const ICONS = ["home-link", "reader", "file-manager", "text-editor", "table-reader", "voice-manager", "screen-peek", "settings", "netpulse", "music-player", "model-constellations-2", "benchmark-review", "thaw", "woodhex", "mayhem", "who-broke-2026", "plan-cutter", "feel-o-meter", "simple-bench", "motherboard-map", "mayhem-lab", "mayhem-keytest", "banding-test", "hyperwave", "model-constellations"];   // every program (the build fills this in): one size of each icon is kept, and stands in for the others
FIRST.push(...ICONS.map((id) => `apps/icons/${id}-96.png`));

// (What the page has just loaded comes from the browser's own memory, not from the site again: 2026-12-23. Any older copy is made new at its next use.)
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(STORE).then((c) => Promise.allSettled(FIRST.map((u) => c.add(new Request(new URL(u, ROOT).href))))));
});
self.addEventListener("activate", (e) => { e.waitUntil(self.clients.claim()); });

function mine(req) {
  if (req.method !== "GET" || !req.url.startsWith(ROOT) || req.cache === "no-store" || req.headers.has("range")) return false;
  if (req.mode === "navigate") return true;
  const p = new URL(req.url).pathname;
  if (/\/(version|relay)\.json$/i.test(p)) return false;   // however it is asked (the start page asks for every program's): an old one says "nothing new"
  return p.endsWith("/") || /\.(html|js|mjs|css|json|webmanifest)$/i.test(p) || /\/apps\/icons\/[^/]+\.png$/i.test(p);
}
self.addEventListener("fetch", (e) => {
  if (e.request.method === "POST" && e.request.url === ROOT + "share/") e.respondWith(shared(e.request));
  else if (mine(e.request)) e.respondWith(answer(e));
});

// "Share, Cool tools" on a phone (the manifest's share_target): what comes is kept here, in this browser, and share/ shows it
// and sends it to the PC when the person says so (app-kit\\share.html). Nothing goes anywhere by itself.
async function shared(req) {
  try {
    const f = await req.formData(), store = await caches.open("ct-share"), at = Date.now(), things = f.getAll("files").filter((x) => x && typeof x === "object" && x.size);
    const words = [f.get("title"), f.get("text"), f.get("url")].map((x) => String(x || "").trim()).filter((x, i, all) => x && all.indexOf(x) === i);
    if (words.length && !things.length) {
      const d = new Date(at), when = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + ", " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":", ".");
      things.push(new File([words.join("\n") + "\n"], `Shared text, ${when}.txt`, { type: "text/plain" }));
    }
    let n = 0;
    for (const x of things) await store.put(`${ROOT}share/${at}-${n++}`, new Response(x, { headers: { "content-type": x.type || "application/octet-stream", "content-length": String(x.size), "x-name": encodeURIComponent(x.name || "file") } }));
  } catch (err) { console.warn("share: " + err.message); return Response.redirect(ROOT + "share/#failed", 303); }
  return Response.redirect(ROOT + "share/", 303);
}

// ---- a page that stops half way (2026-12-23) ----
// On a phone's line a connection can die while the line itself lives, and the browser needs about 50 s to notice: the Book reader stood
// there with 240 of 540 KB. So a program that is not on this device yet is read here, piece by piece. Nothing new for STILL: it is asked for once
// more, every other time without the sign-in data (credentials: "omit"), because the browser has a connection of its own for those. Whichever
// goes on first gives the next piece; what came already is skipped. Only the same version counts (its etag), never two halves of two versions.
const STILL = 5000, TRIES = 6, HALF = new TextEncoder().encode(`<script>(function(root){"use strict";const doc=root.document;if(root.CTHalf||!doc||doc.readyState!=="loading")return;try{if(root.self!==root.top&&!(root.frameElement&&root.frameElement.hasAttribute("data-ct-browser")))return}catch(e){return}root.CTHalf=true;const all=doc.getElementsByTagName("*"),START="https://jonnystokes.github.io/cooltools/";let size="",at=Date.now(),card=null;const el=(tag,css,text)=>{const e=doc.createElement(tag);e.style.cssText="all:initial;font:600 16px/1.4 'Segoe UI',system-ui,sans-serif;"+css;if(text)e.textContent=text;return e};function say(){if(card)return;card=el("div","position:fixed;z-index:2147483647;left:50%;top:50%;transform:translate(-50%,-50%);box-sizing:border-box;width:min(340px,92vw);padding:18px;border-radius:16px;background:#14182a;color:#eaf1ff;border:1px solid #ffd23d;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.5)");card.id="ct-half";card.setAttribute("role","alert");const b="display:block;box-sizing:border-box;width:100%;margin-top:12px;padding:12px;border-radius:12px;text-align:center;cursor:pointer;";const again=el("button",b+"background:#ffd23d;color:#05060c","Try again"),home=el("a",b+"background:#232a44;color:#eaf1ff","The start page");again.type="button";again.onclick=()=>root.location.reload();home.href=START;card.append(el("div","display:block;color:#eaf1ff;font-size:18px","Only a part of this page is here"),el("div","display:block;margin-top:6px;color:#b8c4dc;font-weight:400","The internet stands still, or the connection broke off."),again,home);doc.documentElement.append(card)}const gone=()=>{if(card)card.remove();card=null};const t=setInterval(()=>{if(doc.readyState!=="loading"){clearInterval(t);return gone()}const n=all.length-(card?card.getElementsByTagName("*").length+1:0),now=n+" "+(n?all[n-1].textContent.length:0);if(now!==size){size=now;at=Date.now();gone()}else if(Date.now()-at>6e3)say()},1e3)})(typeof window!=="undefined"?window:globalThis);</script>`);
const later = (ms) => new Promise((f) => setTimeout(f, ms, null));
async function steady(url) {
  const from = [];   // everybody who was asked
  let head = null, tag = "", sent = 0, tries = 0, done;
  const kept = new Promise((f) => { done = f; }), all = [];
  const ask = () => { const n = tries++, s = { at: 0, left: null, p: null, r: null }; s.o = fetch(url, n % 2 ? { cache: "no-store", credentials: "omit", redirect: "manual" } : { cache: n ? "no-store" : "no-cache", credentials: "same-origin", redirect: "manual" }); from.push(s); return s; };
  const same = (res) => res.ok && res.type === "basic" && res.body && (res.headers.get("etag") || "").replace(/^W\//, "") === tag;
  async function more(s) {   // the next piece of this one that is new
    if (!s.r) { const res = await s.o; if (!same(res)) throw new Error("another version, or none"); s.r = res.body.getReader(); }
    for (;;) {
      if (!s.left) { const x = await s.r.read(); if (x.done) { if (s.at < sent) throw new Error("shorter"); return { s, end: true }; } s.left = x.value; }
      if (s.at + s.left.length > sent) return { s };
      s.at += s.left.length; s.left = null;
    }
  }
  // the first answer decides what the page is
  ask();
  for (;;) {
    const got = await Promise.race([Promise.any(from.map((s) => s.o)).catch((x) => x), later(STILL)]);
    if (got instanceof Response) { head = got; break; }
    if (tries >= (got ? 2 : TRIES)) throw new Error("no answer");   // (refused at once, twice: no internet)
    if (got) await later(300);
    ask();
  }
  if (!head.ok || head.type !== "basic" || !head.body) return { res: head, kept: Promise.resolve(null) };
  tag = (head.headers.get("etag") || "").replace(/^W\//, "");
  const h = new Headers(head.headers); h.delete("content-encoding"); h.delete("content-length");
  const over = (ok) => { for (const s of from) if (s.r) s.r.cancel().catch(() => {}); done(ok && sent <= BIG ? new Response(new Blob(all), { headers: h }) : null); };
  const body = new ReadableStream({
    async pull(out) {
      for (;;) {
        for (const s of from) s.p = s.p || more(s).catch(() => ({ s, bad: true }));
        const x = await Promise.race([...from.map((s) => s.p), later(STILL)]);
        if (x && x.end) { out.close(); return over(true); }
        if (!x || x.bad) {
          if (x) from.splice(from.indexOf(x.s), 1);
          if (tries < TRIES && tag) { if (x) await later(500); ask(); } else if (!from.length) { out.error(new TypeError("the connection broke off")); return over(false); }
          continue;
        }
        const s = x.s, piece = s.left.subarray(Math.max(0, sent - s.at)); s.at += s.left.length; s.left = null; s.p = null;
        if (!piece.length) continue;
        const at = sent ? -1 : place(piece);   // (half.js for the pages that were built without it)
        if (at < 0) out.enqueue(piece); else { out.enqueue(piece.subarray(0, at)); out.enqueue(HALF); out.enqueue(piece.slice(at)); }
        sent += piece.length; if (sent <= BIG) all.push(piece.slice()); else all.length = 0;
        return;
      }
    },
    cancel() { over(false); },
  });
  return { res: new Response(body, { status: head.status, headers: h }), kept };
}
function place(b) { const m = /<head[^>]*>/i.exec(new TextDecoder("latin1").decode(b.subarray(0, 4000))); return m ? m.index + m[0].length : -1; }

async function answer(e) {
  const req = e.request, page = req.mode === "navigate", at = new URL(req.url), icon = /\.png$/i.test(at.pathname);
  at.hash = at.search = "";   // one copy of each, whatever stands behind the "?"
  if (at.pathname.endsWith("/index.html")) at.pathname = at.pathname.slice(0, -10);
  const store = await caches.open(STORE);
  const old = async () => (await store.match(at.href)) || (icon ? store.match(at.href.replace(/-\d+\.png$/i, "-96.png")) : undefined);
  if (page && !(await old())) try {
    const { res, kept } = await steady(req.url);
    e.waitUntil(kept.then((whole) => whole && store.put(at.href, whole)).catch(() => {}));
    return res;
  } catch (err) { return nothing(); }
  // (a page's answer may be "it moved": the browser follows that itself, so it is handed on as it is)
  const net = fetch(req.url, page ? { cache: "no-cache", redirect: "manual", credentials: "same-origin" } : { cache: icon ? "default" : "no-cache", credentials: "same-origin" }).then((res) => {
    if (res.ok && res.type === "basic" && !res.redirected && !(Number(res.headers.get("content-length")) > BIG)) { const copy = res.clone(); e.waitUntil(store.put(at.href, copy).catch(() => {})); }
    return res;
  });
  e.waitUntil(net.then(() => {}, () => {}));   // (a slow answer is still kept for next time)
  // On a slow line an answer begins at once and the page itself takes long (17 seconds for the largest, measured 2026-12-22). So
  // where there is a copy, WAIT counts for the WHOLE page; without one it is shown as it comes in.
  const whole = async () => {
    const res = await net;
    if (!page || !res.ok || res.type !== "basic" || !(await old())) return res;
    const body = await res.clone().blob();
    const head = new Headers(res.headers); head.delete("content-encoding"); head.delete("content-length");   // (it is unpacked already)
    return new Response(body, { status: res.status, headers: head });
  };
  try {
    const first = await Promise.race([whole(), new Promise((f) => setTimeout(() => f(null), WAIT))]);
    if (first) return first;
    return (await old()) || (await net);
  } catch (err) {
    const copy = await old();
    if (copy) return copy;
    return page ? nothing() : Response.error();
  }
}
const nothing = () => new Response(NOT_HERE.replaceAll("ROOT/", ROOT), { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

const NOT_HERE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<meta name="color-scheme" content="dark"><title>No internet</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#05060c;color:#eaf1ff;font:17px/1.5 "Segoe UI",system-ui,sans-serif;text-align:center}
main{max-width:24em;padding:24px}h1{font-size:1.5em;margin:0 0 8px}p{color:#b8c4dc}a,button{display:inline-block;margin:8px 6px 0;padding:12px 20px;border:0;border-radius:12px;background:#ffd23d;color:#05060c;font:700 1em "Segoe UI",system-ui,sans-serif;text-decoration:none;cursor:pointer}</style></head>
<body><main><h1>No internet</h1><p>This program was never opened on this device, so there is no copy of it here yet. What you have used before opens without internet too.</p>
<button onclick="location.reload()">Try again</button><a href="ROOT/">The start page</a></main><script>addEventListener("online",()=>location.reload())</script></body></html>`;
