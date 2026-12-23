/* sw.js 1.120: Cool tools as an app that also opens without internet (Jon's go of 2026-12-22). Source:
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
const FIRST = ["./", "share/", "apps/programs.json", "apps/", "apps/button.js", "apps/versions.js", "manifest.webmanifest", "apps/icons/apps-48.png", "apps/icons/apps-192.png"];
const ICONS = ["home-link", "reader", "file-manager", "text-editor", "table-reader", "voice-manager", "screen-peek", "settings", "netpulse", "model-constellations-2", "benchmark-review", "thaw", "woodhex", "mayhem", "plan-cutter", "feel-o-meter", "simple-bench", "motherboard-map", "mayhem-lab", "mayhem-keytest", "banding-test", "hyperwave", "model-constellations"];   // every program (the build fills this in): one size of each icon is kept, and stands in for the others
FIRST.push(...ICONS.map((id) => `apps/icons/${id}-96.png`));

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(STORE).then((c) => Promise.allSettled(FIRST.map((u) => c.add(new Request(new URL(u, ROOT).href, { cache: "no-cache" }))))));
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

async function answer(e) {
  const req = e.request, page = req.mode === "navigate", at = new URL(req.url), icon = /\.png$/i.test(at.pathname);
  at.hash = at.search = "";   // one copy of each, whatever stands behind the "?"
  if (at.pathname.endsWith("/index.html")) at.pathname = at.pathname.slice(0, -10);
  const store = await caches.open(STORE);
  const old = async () => (await store.match(at.href)) || (icon ? store.match(at.href.replace(/-\d+\.png$/i, "-96.png")) : undefined);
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
    if (!page) return Response.error();
    return new Response(NOT_HERE.replaceAll("ROOT/", ROOT), { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  }
}

const NOT_HERE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<meta name="color-scheme" content="dark"><title>No internet</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#05060c;color:#eaf1ff;font:17px/1.5 "Segoe UI",system-ui,sans-serif;text-align:center}
main{max-width:24em;padding:24px}h1{font-size:1.5em;margin:0 0 8px}p{color:#b8c4dc}a,button{display:inline-block;margin:8px 6px 0;padding:12px 20px;border:0;border-radius:12px;background:#ffd23d;color:#05060c;font:700 1em "Segoe UI",system-ui,sans-serif;text-decoration:none;cursor:pointer}</style></head>
<body><main><h1>No internet</h1><p>This program was never opened on this device, so there is no copy of it here yet. What you have used before opens without internet too.</p>
<button onclick="location.reload()">Try again</button><a href="ROOT/">The start page</a></main><script>addEventListener("online",()=>location.reload())</script></body></html>`;
