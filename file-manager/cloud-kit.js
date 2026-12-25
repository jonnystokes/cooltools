/* cloud-kit.js 2: every program opens and saves through the Cloud File Manager with this one script.
   ONE source: Projects\file-manager\kit\cloud-kit.js. A program's build copies it in after relay-client.js (3) and
   window-kit.js; never edit a copy. How to use it, with an example to copy: kit\CLOUD-KIT.md.

     const cloud = CloudKit.for({ app: "plan-cutter", ext: ".plan-cutter", relay: R });
     await cloud.start();                          // is the cloud on, who is this, send up what was kept on this device
     let doc = await cloud.openLast();             // the last document, or null
     doc = await cloud.open({ anchor: button });   // the small Open chooser: Cloud File Manager, This device
     doc = await cloud.openById(id);               // "#open=<id>" from the file manager
     doc = cloud.create("My home");                // a new document: saved at its first save
     await cloud.save(doc, text);                  // now: into this browser first, then to the cloud
     const auto = cloud.autosave(doc, () => text); // auto.touch() on every change, auto.stop() when it is closed
     await cloud.rename(doc, "Garage");   await cloud.list();
     cloud.mine.get("speed", 1);   cloud.mine.set("speed", 3);      // small things of this person: at once here, then on the PC and their other devices
     cloud.here.get("volume", 80); cloud.here.set("volume", 40);   // for this person on this device only
     await cloud.data.get("settings");    await cloud.data.set("settings", value);    // the same as mine, with an answer when it is on the PC
     cloud.on("account", () => { ... });          // somebody else is here: clear the screen, show their things
     <cloud-status></cloud-status>                 // the dot and the few words, in the program's bar
     // a program that works on people's own files (the Text editor, the Table reader):
     const [f] = (await cloud.files.open({ anchor: button, accept: [".txt"] })) || [];   // { ref } or { file }
     const got = await cloud.files.load(f.ref);    // { ok, ref, size, stream(), bytes() }
     const r = await cloud.files.save(got.ref, text);   // asks when it was changed elsewhere; r.ref is the new version
     await cloud.files.saveAs(text, { name: "New file.txt" });

   What it holds to (each has a test in test\cloud-kit.test.mjs):
   - A save goes into this browser first (IndexedDB "cloud-kit"), then to the cloud as that day's file. The cloud off,
     or not answering: the work stays in this browser, the words say so, and it goes up by itself when the cloud is back.
   - Nobody signed in: the first save makes a guest, silently, where guests may store; else "Sign in to save. Saved on this device." A document whose owner signed out waits for them.
   - A new day starts a new dated file. Another device saved the same day's file: both are kept (theirs as
     "<name> <date> (2)"), a small notice says so, nobody is asked anything.
   - The browser refuses to keep a copy (full, private mode): said once, plainly; saving to the cloud goes on.
   - When the page is hidden or closed, what was not yet saved is handed to the browser at once.
   - Everything is saved for the person (section 9 of the conventions): whose it is counts when it is made. Somebody else signs in in the
     middle of work: what is open goes into the space of the one before, nothing of theirs into the new one's; it goes up when they are back.
   - Of two versions of a small value none is thrown away: put together (joins), or the older one is kept as "<key>.before".
   - No timer runs while the page is hidden. "This program is open" (seen) is said once a minute while it is in view.
   Nothing here throws for a failure it expects: results carry ok and why, and cloud.state says where things stand. */
(function (root) {
  "use strict";
  const VERSION = 2;
  const F_SINGLE = 16 * 1048576, F_PIECE = 8 * 1048576; // a file goes up in one request, or in pieces
  const DB = "cloud-kit", SEP = "\n", HIGH = String.fromCharCode(0xffff);
  const SAVE_AFTER = 1500, SAVE_MAX = 8000, SEEN_EVERY = 60000, RETRY = [5000, 10000, 20000, 30000], NOTE_MS = 15000, KEEP_DOCS = 12;
  const KEY = /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,63}$/;
  const BEFORE = ".before", MINE_MOST = 200000; // <key>.before: the value that lost against a newer one; mine: at most so much in one value
  const alike = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);

  // Every word a person reads comes from here, so every program says the same thing.
  const W = {
    cloud: "Cloud File Manager", device: "This device", deviceFile: "This device: a file", deviceFolder: "This device: a folder",
    connecting: "Connecting…", connected: "Connected", saving: "Saving…", saved: "Saved",
    off: "Cloud File Manager is off.", kept: "Saved on this device.", notSaved: "Not saved.",
    notInCloud: "Not saved in Cloud File Manager.", signIn: "Sign in to save.", reload: "This page is out of date. Reload it.",
    isOff: "It is off right now", untitled: "Untitled", account: "Account",
    noCopy: "This browser cannot keep a copy on this device. Your work is saved in Cloud File Manager only.",
    noCopyOff: "This browser cannot keep a copy on this device, and Cloud File Manager is off. Keep this page open.",
    nothing: "There is nothing to save.",
    badKey: "That name cannot be used for a setting.",
    others: "This belongs to the person who was here before. It is saved on this device for them.",
    clash: (n) => `“${n}” was changed on another device too. Both versions are kept.`,
    clashTab: (n) => `“${n}” was changed in another tab too. Both versions are kept.`,
    taken: (n) => `There is already a document named “${n}”.`,
    savedAs: (was, now) => `Saved as “${now}”: there is already a document named “${was}”.`,
    fileGone: "That file is not in the Cloud File Manager any more.", fileChanged: "The file was changed meanwhile.", noRight: "You may not change this file.",
    lost: "The PC lost part of the file on the way. Save again.", nameTaken: (n) => `There is already a file named “${n}”.`,
    // the question every program asks when a file is not what it was (files.save, files.saveAs): the answer that loses nothing first
    ask: {
      changed: { title: (n) => `“${n}” was changed`, text: (when) => `It was changed ${when || "meanwhile"}, on another device or by another program, after you opened it here.`,
        rows: () => [["keep", "Keep both", "Yours is saved beside it, with a number in its name"], ["replace", "Replace it", "Yours takes its place; the other one goes into the trash"], ["theirs", "Open that one", "Yours is not saved"], ["", "Cancel", ""]] },
      gone: { title: (n) => `“${n}” is not there any more`, text: () => "It was deleted after you opened it here.",
        rows: () => [["replace", "Save it there again", ""], ["", "Cancel", "Then you can choose Save as"]] },
      exists: { title: (n) => `“${n}” is there already`, text: () => "Another file in that folder has this name.",
        rows: () => [["keep", "Keep both", "Yours gets a number in its name"], ["replace", "Replace it", "The one there goes into the trash"], ["", "Cancel", ""]] },
    },
    cantOpen: (n, why) => `${n ? `“${n}”` : "That file"} could not be opened${why ? ": " + why : "."}`,
  };

  // ---- small things ---------------------------------------------------------------------------------------------
  const pad = (n) => String(n).padStart(2, "0");
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const lower = (s) => String(s).toLowerCase();
  const rnd = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const q = encodeURIComponent;
  const soft = (p, v) => p.then((x) => x, () => v);
  const enc = new TextEncoder(), dec = new TextDecoder();
  const hidden = () => !!root.document && root.document.visibilityState === "hidden";
  const isBlob = (x) => typeof Blob !== "undefined" && x instanceof Blob;
  const savable = (x) => typeof x === "string" || x instanceof ArrayBuffer || ArrayBuffer.isView(x) || isBlob(x);
  // a reason as the PC or relay-client words it ("could not reach the PC (...)"), as a sentence a person reads
  const sentence = (s) => { s = String(s || "").trim(); if (!s) return ""; s = s[0].toUpperCase() + s.slice(1); return /[.!?…]$/.test(s) ? s : s + "."; };
  const keptIn = (rec) => { if (rec.kept) rec.keptIn = rec.app + SEP + rec.owner; else delete rec.keptIn; return rec; };
  // a failed answer that is worth another try by itself (the cloud is off, busy or not answering), not a refusal
  const isLater = (r) => !r.status || r.status === 429 || r.kind === "off" || (r.status >= 500 && r.status !== 507);
  async function toBytes(data) {
    if (typeof data === "string") return enc.encode(data);
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    if (isBlob(data)) return new Uint8Array(await data.arrayBuffer());
    return null;
  }
  // the PC's version of a file: the first 16 hex characters of its SHA-256 ("" where the browser cannot work it out)
  async function hashOf(bytes) {
    try {
      const d = new Uint8Array(await root.crypto.subtle.digest("SHA-256", bytes));
      let s = "";
      for (let i = 0; i < 8; i++) s += d[i].toString(16).padStart(2, "0");
      return s;
    } catch (e) { return ""; }
  }
  // what a document may be called: Windows' rules and the cloud's own (it hides dot names), in plain words
  function badName(n) {
    if (!n.trim()) return "A name cannot be empty.";
    if (n.length > 80) return "That name is too long.";
    const m = /[\\/:*?"<>|]/.exec(n);
    if (m) return `A name cannot contain ${m[0]}`;
    if (/[\x00-\x1f\x7f]/.test(n)) return "A name cannot contain control characters.";
    if (/[. ]$/.test(n)) return "A name cannot end with a dot or a space.";
    if (/^(\.|~\$)/.test(n) || /\.(tmp|part|partial|crdownload)$/i.test(n) || /^(desktop\.ini|thumbs\.db)$/i.test(n)) return "That name cannot be used. Choose another.";
    if (/^(con|prn|aux|nul|conin\$|conout\$|com\d|lpt\d)$/i.test(n.split(".")[0].trim())) return "Windows keeps that name for itself. Choose another.";
    return "";
  }
  // a file's name: as badName, but longer ones are fine
  const badFile = (n) => (n.length > 80 && n.length <= 255 ? badName(n.slice(-80)) : badName(n));
  // ---- files (kit 2): small pieces ----
  const sizeOf = (r) => Number(r.headers.get("X-Zip-Bytes")) || Number(r.headers.get("Content-Length")) || 0; // (it came packed: how many bytes it is unpacked)
  const inPieces = (name, size) => size > 200e3 && !/\.(txt|md|markdown|csv|tsv|json|jsonl|ndjson|log|html?|xml|svg|css|m?js|ts|py|go|rs|c|h|cpp|cs|java|sql|ini|toml|ya?ml|bat|cmd|ps1|sh|srt|vtt|ass|tex|plan-cutter)$/i.test(name); // big and no text: see _filePieces
  const versionOf = (etag) => { const x = String(etag || "").replace(/^W\//, "").replace(/"/g, ""), m = /^(.+-.+)-[0-9a-f]{8}$/.exec(x); return m ? m[1] : x; };
  const uid24 = () => Array.from(root.crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
  const whenText = (ms) => {
    const d = new Date(ms), time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    return d.toDateString() === new Date().toDateString() ? `at ${time}` : `on ${d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} at ${time}`;
  };
  // the PC's answer about a file (item/<id>, an upload, a list) as the ref a program keeps
  function refOf(d, signed) {
    const it = d.item || {}, f = d.folder || null, path = String(it.path || it.name || ""), up = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    const where = (signed ? up || "Your files" : "Shared Folder" + (up ? "/" + up : "")).split("/").join(" › "); // a visitor's paths begin inside the Shared Folder
    return { id: it.id || "", num: it.no || "", name: it.name || "", path, parent: it.parent || (f && f.id) || "", folder: f, where, size: it.size || 0, mtime: it.mtime || 0, version: it.version || "", writable: d.writable === undefined ? null : !!d.writable };
  }
  // what is saved, a piece at a time: take(n) gives the next n bytes (fewer at the end). text, bytes, a Blob, or { size, pieces }
  async function sourceOf(what) {
    if (what && !isBlob(what) && typeof what === "object" && what.pieces) {
      const p = typeof what.pieces === "function" ? what.pieces() : what.pieces, it = (p[Symbol.asyncIterator] || p[Symbol.iterator]).call(p);
      let left = null, at = 0;
      return { size: what.size, async take(n) {
        const out = new Uint8Array(n);
        let fill = 0;
        while (fill < n) {
          if (!left || at >= left.length) { const s = await it.next(); if (s.done) break; left = s.value; at = 0; continue; }
          const k = Math.min(n - fill, left.length - at);
          out.set(left.subarray(at, at + k), fill);
          fill += k; at += k;
        }
        return fill === n ? out : out.subarray(0, fill);
      } };
    }
    const b = isBlob(what) ? what : new Blob([what]);
    let at = 0;
    return { size: b.size, async take(n) { const p = b.slice(at, at + n); at += p.size; return p; } };
  }
  function unique(name, taken) { // taken: lower-case names
    if (!taken.has(lower(name))) return name;
    const m = /^(.*) \((\d{1,3})\)$/.exec(name), stem = m ? m[1] : name;
    for (let n = m ? +m[2] + 1 : 2; n < 1000; n++) { const c = `${stem} (${n})`; if (!taken.has(lower(c))) return c; }
    return `${stem} (${rnd()})`;
  }
  // the id of a document's file for one day, from the cloud's answer to a rename ({ doc: { files: [{ id, date, copy }] } })
  function fileId(d, date) {
    const files = (d && d.doc && d.doc.files) || [], f = files.find((x) => x.date === date && !x.copy) || files[0];
    return (f && f.id) || "";
  }
  const accepts = (a) => [].concat(a || []).map((x) => lower(x).trim()).filter(Boolean).map((x) => (x === "*" || x.startsWith(".") ? x : "." + x));
  function nameIn(disposition) { // Content-Disposition: inline; filename="a.txt"; filename*=UTF-8''a.txt
    const m = /filename\*=UTF-8''([^;]+)/i.exec(disposition || "") || /filename="([^"]*)"/i.exec(disposition || "");
    try { return m ? decodeURIComponent(m[1]) : ""; } catch (e) { return m ? m[1] : ""; }
  }
  // a page that follows "Size of everything" by zooming its body: places come from the screen, left and top count in the page's size
  const zoomed = () => document.body.currentCSSZoom || parseFloat(getComputedStyle(document.body).zoom) || 1;
  // light or dark: what the page really looks like, however it themes itself
  function isDark() {
    try {
      for (const el of [document.body, document.documentElement]) {
        const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(getComputedStyle(el).backgroundColor);
        if (m && (m[4] === undefined || +m[4] > 0.5)) return 0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3] < 110;
      }
      return root.matchMedia("(prefers-color-scheme: dark)").matches;
    } catch (e) { return false; }
  }

  // ---- this browser's copy (IndexedDB "cloud-kit") --------------------------------------------------------------
  // docs: one record per document { key, app, owner, name, cloudName, version, date, id, rev, hash, size, at, kept }
  // (key = app \n owner \n name in lower case; owner "" = nobody yet); bodies: its content under the same key;
  // values: cloud.data values; marks: what was open last. kept = not in the cloud yet. rev names one content: a
  // record written by another tab has another rev.
  function makeDevice() {
    let db = null, opening = null;
    const dev = { ok: true, why: "" };
    const fail = (e) => { dev.ok = false; dev.why = String((e && e.message) || e || "refused"); };
    function open() {
      if (db) return Promise.resolve(db);
      return opening || (opening = new Promise((res) => {
        let rq;
        try { rq = root.indexedDB.open(DB, 1); } catch (e) { fail(e); return res(null); }
        rq.onupgradeneeded = () => {
          const d = rq.result;
          d.createObjectStore("docs", { keyPath: "key" }).createIndex("kept", "keptIn");
          d.createObjectStore("bodies");
          d.createObjectStore("values", { keyPath: "key" }).createIndex("kept", "keptIn");
          d.createObjectStore("marks", { keyPath: "key" });
        };
        rq.onsuccess = () => {
          const d = (db = rq.result);
          d.onversionchange = d.onclose = () => { try { d.close(); } catch (e) {} if (db === d) db = null; };
          res(d);
        };
        rq.onerror = (ev) => { fail(rq.error); if (ev && ev.preventDefault) ev.preventDefault(); res(null); };
        rq.onblocked = () => { fail("blocked"); res(null); };
      }).then((d) => { opening = null; return d; }));
    }
    // run: one transaction. body(t, done, on) issues the requests (on(request, fn): fn gets its result); the promise
    // resolves with what was handed to done() once everything is committed, and rejects when the browser refuses.
    function run(stores, mode, body, strict) {
      return open().then((d) => new Promise((res, rej) => {
        if (!d) return rej(new Error(dev.why || "no storage"));
        let t, out, thrown = null;
        try { t = d.transaction(stores, mode, strict ? { durability: "strict" } : undefined); } catch (e) { return rej(e); }
        const stop = (e) => { thrown = thrown || e; try { t.abort(); } catch (x) {} rej(thrown); };
        const on = (rq, fn) => { rq.onsuccess = () => { try { fn(rq.result); } catch (e) { stop(e); } }; };
        t.oncomplete = () => res(out);
        t.onabort = t.onerror = () => rej(thrown || t.error || new Error("refused"));
        try { body(t, (v) => { out = v; }, on); } catch (e) { stop(e); }
      })).then((v) => { if (mode === "readwrite") { dev.ok = true; dev.why = ""; } return v; }, (e) => { fail(e); throw e; });
    }
    const range = (app, owner) => IDBKeyRange.bound(app + SEP + owner + SEP, app + SEP + owner + SEP + HIGH);
    dev.open = () => open().then((d) => !!d);
    // putDoc: the document's newest content. A version another tab saved here that has not reached the cloud is not
    // lost: it stays as a copy of its own (displaced), and goes up as "<name> <date> (2)".
    dev.putDoc = (rec, body, expect) => run(["docs", "bodies"], "readwrite", (t, done, on) => {
      const docs = t.objectStore("docs"), bodies = t.objectStore("bodies");
      done({});
      on(docs.get(rec.key), (cur) => {
        if (cur && cur.kept && cur.rev !== expect && !(rec.hash && cur.hash === rec.hash)) {
          on(bodies.get(rec.key), (old) => { const c = Object.assign({}, cur, { key: rec.key + SEP + "#" + cur.rev, copyOf: cur.name }); docs.put(c); bodies.put(old, c.key); done({ displaced: true }); });
        }
        docs.put(rec);
        bodies.put(body, rec.key);
      });
    }, rec.kept);
    // putNow: as the page is hidden or closed. Handed to the browser at once, with nothing to wait for.
    dev.putNow = (rec, body) => {
      if (!db) return false;
      try {
        const t = db.transaction(["docs", "bodies"], "readwrite", { durability: "strict" });
        t.objectStore("docs").put(rec);
        t.objectStore("bodies").put(body, rec.key);
        if (t.commit) t.commit();
        return true;
      } catch (e) { return false; }
    };
    // settle: the cloud has taken the content named rev. The record learns the cloud's version either way; it stops
    // being "kept" only if it still holds that content (a newer save may have arrived meanwhile).
    dev.settle = (key, rev, base) => run(["docs"], "readwrite", (t, done, on) => {
      const s = t.objectStore("docs");
      done(false);
      on(s.get(key), (cur) => { if (!cur) return; Object.assign(cur, base); if (cur.rev === rev) cur.kept = false; s.put(keptIn(cur)); done(cur.rev === rev); });
    });
    dev.getDoc = (key) => run(["docs", "bodies"], "readonly", (t, done, on) => {
      done(null);
      on(t.objectStore("docs").get(key), (rec) => { if (rec) on(t.objectStore("bodies").get(key), (body) => done({ rec, body })); });
    });
    dev.body = (key) => run(["bodies"], "readonly", (t, done, on) => on(t.objectStore("bodies").get(key), done));
    dev.docs = (app, owner) => run(["docs"], "readonly", (t, done, on) => on(t.objectStore("docs").getAll(range(app, owner)), (all) => done(all.filter((r) => !r.copyOf))));
    dev.del = (keys) => run(["docs", "bodies"], "readwrite", (t) => { for (const k of keys) { t.objectStore("docs").delete(k); t.objectStore("bodies").delete(k); } });
    // move: a rename, or nobody's document becoming a person's. change(rec) gives the record its new key and name.
    dev.move = (from, change) => run(["docs", "bodies"], "readwrite", (t, done, on) => {
      const docs = t.objectStore("docs"), bodies = t.objectStore("bodies");
      done(null);
      on(docs.get(from), (cur) => {
        if (cur) on(bodies.get(from), (body) => { const rec = keptIn(change(cur)); if (rec.key !== from) { docs.delete(from); bodies.delete(from); } docs.put(rec); bodies.put(body, rec.key); done(rec); });
      });
    }, true);
    dev.kept = (store, app, owner) => run([store], "readonly", (t, done, on) => on(t.objectStore(store).index("kept").getAll(app + SEP + owner), done));
    dev.count = (app, docOwners, valueOwner) => run(["docs", "values"], "readonly", (t, done, on) => {
      let n = 0;
      const add = (store, owner) => on(t.objectStore(store).index("kept").count(app + SEP + owner), (c) => done((n += c)));
      done(0);
      for (const o of docOwners) add("docs", o);
      if (valueOwner) add("values", valueOwner);
    });
    dev.get = (store, key) => run([store], "readonly", (t, done, on) => on(t.objectStore(store).get(key), (v) => done(v || null)));
    dev.put = (store, rec) => run([store], "readwrite", (t) => { t.objectStore(store).put(keptIn(rec)); }, !!rec.kept);
    dev.remove = (store, key) => run([store], "readwrite", (t) => { t.objectStore(store).delete(key); });
    return dev;
  }

  // ---- what the indicator says ----------------------------------------------------------------------------------
  // tone: ok (green), busy (green, moving), wait (amber: needs a look), off (grey), bad (red)
  function wordsFor(s) {
    if (s.cloud === "checking") return { tone: "off", words: [W.connecting] };
    if (s.unsaved) return { tone: "bad", words: s.cloud === "off" ? [W.notSaved, W.off] : [W.notSaved] };
    if (s.signIn) return { tone: "wait", words: s.kept ? [W.signIn, W.kept] : [W.signIn] };
    if (s.cloud === "off") return { tone: "off", words: s.kept ? [W.off, W.kept] : [s.why === W.reload ? W.reload : W.off] };
    if (s.saving) return { tone: "busy", words: [W.saving] };
    if (s.problem) return { tone: "bad", words: s.kept ? [W.notInCloud, W.kept] : [W.notInCloud] };
    if (s.kept) return { tone: "wait", words: [W.kept] };
    return { tone: "ok", words: [s.savedAt ? W.saved : W.connected] };
  }

  // ---- one program's cloud ---------------------------------------------------------------------------------------
  const kits = new Map(), waiting = new Set(), metas = new WeakMap();
  // what the kit knows about an open document, beside the document itself (which stays a plain object)
  function meta(doc) {
    let m = metas.get(doc);
    if (!m) metas.set(doc, (m = { owner: undefined, cloudName: "", rev: "", seq: 0, done: 0, w: Promise.resolve(), cur: null, queued: null, hold: 0, clashes: 0, clashAt: 0 }));
    return m;
  }

  class Kit {
    constructor(o) {
      this.app = lower(o.app);
      this.ext = o.ext ? (String(o.ext).startsWith(".") ? String(o.ext) : "." + o.ext) : "";
      this.binary = !!o.binary;
      this.R = o.relay;
      this.name = o.name || "";
      this.fileManager = o.fileManager || "../file-manager/";
      this.accountPage = o.accountPage || "../settings/account.html";
      this.saveAfter = o.saveAfter || SAVE_AFTER;
      this._subs = { state: new Set(), notice: new Set(), account: new Set(), data: new Set(), mine: new Set() };
      this._joins = o.joins || {}; // key (or "best.*") -> (this one, the other one) => both together
      this._dev = makeDevice();
      this._q = Promise.resolve(); // one cloud write at a time
      this._autos = new Set();
      this._open = new Map(); // key -> the document open in this page (held weakly)
      this._known = new Set(); // lower-case names of this person's documents, as far as this page knows
      this._vjobs = new Map();
      this._busy = 0;
      this._reach = false;
      this._tries = 0;
      this.state = { cloud: "checking", why: "", account: this.R.account(), saving: false, kept: 0, savedAt: 0, device: true, problem: "", signIn: false, unsaved: false, notice: "" };
      Object.assign(this.state, wordsFor(this.state));
      this.files = { open: (o) => this._fileOpen(o), load: (id, o) => this._fileLoad(id, o), info: (id) => this.start().then(() => this._fileInfo(id)), save: (ref, what, o) => this._fileSave(ref, what, o),
        many: (ids) => this._fileMany(ids), saveAs: (what, o) => this._fileSaveAs(what, o), create: (at, what, o) => this._fileCreate(at, what, o),
        versions: (ref) => this._fileVersions(ref), version: (v, o) => this._fileLoad(v, Object.assign({}, o, { version: true })), bringBack: (ref, v) => this._fileBack(ref, v), rename: (ref, name) => this._fileRename(ref, name), list: (folder) => this._fileList(folder),
        find: (words, o) => this._fileFind(words, o), link: (ref, o) => this._fileLink(ref, o), small: (ref, size, o) => this._fileSmall(ref, size, o), folder: (path, at) => this._fileFolder(path, at), copy: (refs, to, o) => this._fileCopy(refs, to, o),
        number: (ref) => this._fileNumber(ref), notes: { list: (ref, o) => this._noteList(ref, o), get: (ref, key, o) => this._noteGet(ref, key, o), set: (ref, key, data, o) => this._noteSet(ref, key, data, o), remove: (ref, key, o) => this._noteRemove(ref, key, o) } };
      this.data = { get: (k) => this._dataGet(k), set: (k, v) => this._dataSet(k, v), update: (k, fn) => this._dataUpdate(k, fn) };
      this.mine = { get: (k, normal) => this._mineGet(k, normal), set: (k, v, o) => this._mineSet(k, v, o && o.auto ? { auto: true } : null), remove: (k) => this._mineSet(k, null), keys: () => this._lsKeys(this._owner()), take: (from) => this._mineTake(from), flush: () => this._mineFlush() };
      this.here = { get: (k, normal) => this._hereGet(k, normal), set: (k, v) => this._hereSet(k, v) };
      this._lsClaim(this._owner());
    }

    // ---- state and events ----
    on(what, fn) {
      const set = this._subs[what];
      if (what === "mine") this._mineUsed = true;
      if (!set || typeof fn !== "function") return () => {};
      set.add(fn);
      return () => set.delete(fn);
    }
    _emit(what, v) { for (const f of this._subs[what]) { try { f(v); } catch (e) { console.error("cloud-kit:", e); } } }
    _set(patch) {
      const s = Object.assign({}, this.state, patch);
      Object.assign(s, wordsFor(s));
      if (JSON.stringify(s) === JSON.stringify(this.state)) return;
      this.state = s;
      this._emit("state", s);
    }
    _notice(text) {
      this._set({ notice: text });
      this._emit("notice", text);
      clearTimeout(this._noteTimer);
      this._noteTimer = text && !hidden() ? setTimeout(() => { this._noteTimer = 0; this._set({ notice: "" }); }, NOTE_MS) : 0;
    }
    _refused() { // this browser will not keep a copy: said once (and once more if the cloud is off as well)
      this._set({ device: false });
      const text = this._reach ? W.noCopy : W.noCopyOff;
      if (!this._told) this._told = new Set();
      if (this._told.has(text) || !this._started) return;
      this._told.add(text);
      this._notice(text);
    }
    // Work that is on this device only: the browser is asked to keep it (without that it may clear it when the disk is
    // full, and an iPhone after about a week without a visit). Asked once, and only when there is such work.
    _persist() {
      const s = root.navigator && root.navigator.storage;
      if (this._persisted || !s || !s.persist) return;
      this._persisted = true;
      s.persisted().then((p) => p || s.persist()).catch(() => {});
    }
    _away() { return !!this._leaving || hidden(); }
    _owner() { const a = this.R.account(); return (a && a.id) || ""; }
    _key(owner, name) { return this.app + SEP + owner + SEP + lower(name); }
    _work(n) { this._busy += n; this._set({ saving: this._busy > 0 }); }
    _tell(what, key) { try { if (this._bc) this._bc.postMessage({ app: this.app, what, key: key || "" }); } catch (e) {} }

    // ---- start: is the cloud on, who is this, send up what was kept ----
    start() {
      return this._started || (this._started = (async () => {
        try {
          if (!(await this._dev.open())) this._set({ device: false }); // said when something is saved
          await this._claim(this._owner());
          this._listen();
          await this._check();
          await this._sync();
          await this._learn();
          await this._minePull();
          this._tick(true);
        } catch (e) { console.error("cloud-kit:", e); }
        if (this.state.cloud === "checking") this._set({ cloud: "off" });
        return this.state;
      })());
    }
    _listen() {
      const d = root.document;
      this._handlers = [
        [d, "visibilitychange", () => (hidden() ? this._hidden() : this._tick())],
        [root, "pagehide", () => this._hidden()],
        [root, "pageshow", (e) => { if (e.persisted) this._tick(); }],
        [root, "online", () => this._recheck()],
        [root, "storage", (e) => this._lsHeard(e)],
      ];
      for (const [t, n, f] of this._handlers) t.addEventListener(n, f);
      this._offAccount = this.R.on("account", () => { this._account().catch((e) => console.error("cloud-kit:", e)); });
      try { this._bc = new BroadcastChannel("cloud-kit"); this._bc.onmessage = (e) => this._heard(e.data); } catch (e) {}
    }
    // stop: everything the kit set running (for a page that takes the kit down again; tests)
    async stop() {
      this._stopped = true;
      for (const a of Array.from(this._autos)) await a.stop();
      await this._mineFlush();
      for (const [t, n, f] of this._handlers || []) t.removeEventListener(n, f);
      if (this._offAccount) this._offAccount();
      clearInterval(this._seenTimer); clearTimeout(this._retryTimer); clearTimeout(this._noteTimer);
      this._seenTimer = this._retryTimer = this._noteTimer = 0;
      try { if (this._bc) this._bc.close(); } catch (e) {}
      kits.delete(this.app);
    }
    async _check() {
      const p = await this.R.ping(5000);
      if (!p.ok) {
        this._reach = false;
        this._set({ cloud: "off", why: p.kind === "reload" ? W.reload : p.why || "", account: this.R.account() });
        return false;
      }
      await this.R.me();
      this._reach = true;
      this._set({ account: this.R.account() });
      return true;
    }
    _down(why) { // it did not answer: off, and looked at again in a while
      this._reach = false;
      this._set({ cloud: "off", why: why || "" });
      this._later();
    }
    // a failed answer from the cloud: off for now (it is tried again by itself), or refused (said plainly)
    _verdict(r) {
      r = r || {};
      if (r.kind === "guests-look" || r.kind === "guest-look-only") { this._set({ signIn: true }); return { kind: "signin", why: W.signIn }; } // guests store nothing (Jon, 2026-12-22): it waits here until somebody signs in
      if (isLater(r)) { this._down(r.why); return { kind: "later", why: r.why || "" }; }
      this._set({ problem: r.why || W.notInCloud });
      return { kind: "refused", why: r.why || "" };
    }
    _later() { // look again in a while: only while the page is in view and there is a reason to
      if (this._stopped || this._retryTimer || this._away()) return;
      if (this._reach && !this._holdUntil) { this._tries = 0; return; }
      const wait = RETRY[Math.min(this._tries, RETRY.length - 1)];
      this._retryTimer = setTimeout(() => { this._retryTimer = 0; this._tries++; this._recheck(); }, wait);
    }
    _recheck() {
      if (this._stopped || !this._started) return Promise.resolve();
      return this._checking || (this._checking = (async () => {
        clearTimeout(this._retryTimer);
        this._retryTimer = 0;
        try {
          if (!this._reach) await this._check();
          if (this._reach) { await this._sync(); await this._minePull(); }
        } catch (e) { console.error("cloud-kit:", e); }
        this._checking = null;
        this._later();
      })());
    }
    // in view: say "open" once a minute, and look at once if something waits
    _tick(first) {
      if (this._stopped || hidden()) return;
      this._leaving = false;
      if (!this._seenTimer) this._seenTimer = setInterval(() => this._seen(), SEEN_EVERY);
      if (Date.now() - (this._seenAt || 0) >= SEEN_EVERY) this._seen();
      if (this.state.notice && !this._noteTimer) this._noteTimer = setTimeout(() => { this._noteTimer = 0; this._set({ notice: "" }); }, NOTE_MS);
      if (first) this._later(); // start() has just looked
      else if (!this._reach || this.state.kept || (this._mineUsed && Date.now() - (this._pulledAt || 0) > 60000)) this._recheck();
    }
    _seen() {
      this._seenAt = Date.now();
      if (!this._reach || this._away()) return;
      // the same request as relay-client's seen(); asked here so the answer is known (no answer: the cloud is off)
      this.R.api("seen", { method: "POST", json: { app: this.app }, timeout: 8000 }).then((r) => { if (!r.ok && isLater(r) && this._reach) this._down(r.why); });
    }
    // hidden or closing: no timers, and what is not saved yet goes into the browser now
    _hidden() {
      this._leaving = true;
      clearInterval(this._seenTimer); clearTimeout(this._retryTimer); clearTimeout(this._noteTimer);
      this._seenTimer = this._retryTimer = this._noteTimer = 0;
      for (const a of this._autos) a._hide();
      this._mineFlush();
    }
    async _account() { // signed in, out, or another person (this tab or another)
      const a = this.R.account(), was = this.state.account;
      const quiet = this._quiet && !was && a && a.kind === "guest"; // the guest this page's own first save just made
      const other = (a && a.id) !== (was && was.id);
      if (!a) this._heir = ""; // from now on it is nobody's again
      if (other && was) for (const x of Array.from(this._autos)) { // what is still open goes into the space of the one who was here, never into the new one's
        const m = meta(x.doc);
        if (m.owner === undefined) m.owner = was.id;
        x._hide();
      }
      this._docsCache = null;
      this._lastSaid = "";
      this._recentId = "";
      this._pulledAt = 0;
      if (other && a && !was && !quiet) this._lsClaim(a.id); // (before anything is waited for: the program may ask at once)
      if (other && was && was.kind === "guest" && a) { this._lsGuestGone(was.id); this._lsClaim(a.id); await this._guestGone(was.id); } // what a guest left here is nobody's now: it becomes this person's
      if (other && a && !quiet) await this._claim(a.id);
      const said = other && !!was && !quiet;
      if (said) { this._set({ account: a, signIn: false, problem: "" }); this._emit("account", a); } // at once: nothing of the one before stays on the screen while the PC answers
      if (this._reach) await this.R.me();
      this._set({ account: this.R.account(), signIn: false, problem: "" });
      await this._sync();
      await this._learn();
      if (other && !said && !quiet) this._emit("account", this.R.account()); // (nobody was here: first their work becomes this person's)
      await this._minePull();
    }
    // What nobody signed in made here belongs to the first person who signs in, from that moment on: also when the next one signs in a
    // second later and the PC has not answered yet. It goes up as a guest's: it never pushes away what the person has there already.
    // _heir: that first person. What nobody made and what is still on its way into the browser at that moment (a timer, a write that has
    // just begun) goes to them too, not to whoever is signed in when it arrives.
    _lsClaim(me) {
      if (!me) return;
      this._heir = me;
      for (const [id, x] of Array.from(this._mineSoon || [])) if (id.startsWith(SEP)) { clearTimeout(x.timer); this._mineSoon.delete(id); } // (the quick copy has it, and goes along)
      for (const rec of this._lsKept("")) {
        if (this._ls(me, rec.name)) continue; // they have one: _claim puts this one beside it
        if (this._lsPut(me, rec.name, Object.assign({ v: rec.value, at: rec.at, ver: "", g: 1 }, rec.auto ? { a: 1 } : {}))) this._lsDrop("", rec.name);
      }
    }
    async _claim(me) {
      if (!me) return;
      const beside = (name) => this._vkey(me, name) + SEP + "guest";
      for (const rec of await soft(this._dev.kept("values", this.app, ""), [])) {
        if (await soft(this._dev.put("values", Object.assign({}, rec, { key: beside(rec.name), owner: me, guest: true, version: "" })).then(() => true), false)) await soft(this._dev.remove("values", rec.key));
      }
      for (const rec of this._lsKept("")) { // only the quick copy has it (the page was closed at that moment)
        if (await soft(this._dev.get("values", beside(rec.name)), null)) { this._lsDrop("", rec.name); continue; }
        if (await soft(this._dev.put("values", Object.assign({}, rec, { key: beside(rec.name), owner: me, guest: true, version: "" })).then(() => true), false)) this._lsDrop("", rec.name);
      }
      for (const d of this._docsOpen()) { const m = meta(d); if (m.cur && m.cur.rec.kept && !m.cur.rec.owner) await this._adopt(m.cur, me, d); }
      for (const rec of await soft(this._dev.kept("docs", this.app, ""), [])) if (!rec.copyOf && !this._docAt(rec.key)) await this._adopt({ rec, data: await soft(this._dev.body(rec.key), "") }, me, null);
    }
    // a guest stores nothing on the PC: what they made waits in this browser, and goes to the person who signs in after them
    _lsGuestGone(guest) {
      for (const here of [false, true]) {
        const pre = this._lsName(guest, "", here), names = [];
        try { for (let i = 0; i < root.localStorage.length; i++) { const k = root.localStorage.key(i); if (k.startsWith(pre)) names.push(k.slice(pre.length)); } } catch (e) {}
        for (const k of names) { const x = this._ls(guest, k, here); if (x && !x.up && !this._ls("", k, here)) this._lsPut("", k, x, here); this._lsDrop(guest, k, here); }
      }
    }
    async _guestGone(guest) {
      for (const rec of await soft(this._dev.kept("values", this.app, guest), [])) {
        const key = this._vkey("", rec.name);
        if (rec.note) continue; // (about a file: only who may see it can have it)
        if (!(await soft(this._dev.get("values", key), null))) await soft(this._dev.put("values", Object.assign({}, rec, { key, owner: "", version: "" })));
        await soft(this._dev.remove("values", rec.key));
      }
      for (const rec of await soft(this._dev.kept("docs", this.app, guest), [])) {
        if (rec.copyOf) continue;
        const names = new Set((await soft(this._dev.docs(this.app, ""), [])).map((x) => lower(x.name))), name = unique(rec.name, names), key = this._key("", name);
        const moved = await soft(this._dev.move(rec.key, (x) => Object.assign(x, { owner: "", name, key, cloudName: "", version: "", date: "", id: "" })), null);
        const d = this._docAt(rec.key);
        if (d && moved) { const m = meta(d); m.owner = ""; m.cloudName = ""; d.name = name; d.version = d.date = d.id = ""; if (m.cur) m.cur.rec = moved; m.rev = moved.rev; this._remember(d); }
      }
    }
    _heard(m) { // another tab of this browser changed what is kept here
      if (!m || m.app !== this.app) return;
      this._count();
      if (m.what === "data") this._emit("data", m.key);
    }
    async _count() {
      const me = this._owner();
      let n = await soft(this._dev.count(this.app, me ? [me, ""] : [""], me), -1);
      const open = this._docsOpen().map((d) => meta(d).cur).filter((c) => c && c.rec.kept);
      if (n < 0) n = open.length; // no browser copy: what this page holds
      else n += open.filter((c) => c.rec.owner && c.rec.owner !== me).length; // open here, waiting for an owner who signed out
      this._set({ kept: n });
      return n;
    }
    _docsOpen() {
      const out = [];
      for (const [k, ref] of this._open) { const d = ref.deref ? ref.deref() : ref; if (d) out.push(d); else this._open.delete(k); }
      return out;
    }
    _remember(doc) {
      const m = meta(doc);
      for (const [k, ref] of this._open) if ((ref.deref ? ref.deref() : ref) === doc) this._open.delete(k);
      this._open.set(this._key(m.owner || "", doc.name), typeof WeakRef === "function" ? new WeakRef(doc) : doc);
      this._known.add(lower(doc.name));
    }
    _docAt(key) { const ref = this._open.get(key), d = ref && (ref.deref ? ref.deref() : ref); return d || null; }
    async _learn() { // the names in use, so a new document gets one of its own
      const me = this._owner(), known = new Set();
      for (const o of me ? [me, ""] : [""]) for (const r of await soft(this._dev.docs(this.app, o), [])) known.add(lower(r.name));
      if (me && this._reach && this.ext) for (const d of (await this._docs(3000)) || []) known.add(lower(d.name));
      for (const d of this._docsOpen()) known.add(lower(d.name));
      this._known = known;
    }
    async _docs(maxAge) { // this person's documents in the cloud (null: it could not be read)
      const me = this._owner(), c = this._docsCache;
      if (!me) return [];
      if (c && c.owner === me && Date.now() - c.at < (maxAge || 0)) return c.list;
      const r = await this.R.call("files", `app/${this.app}/docs`, { timeout: 20000 });
      if (!r.ok || !Array.isArray(r.data)) { this._failed = r; return null; }
      this._docsCache = { at: Date.now(), owner: me, list: r.data };
      return r.data;
    }

    // ---- sending up what was kept ----
    _sync() {
      if (this._syncing) { this._again = true; return this._syncing; }
      return (this._syncing = (async () => {
        try { do { this._again = false; await this._syncOnce(); } while (this._again && this._reach); }
        catch (e) { console.error("cloud-kit:", e); }
        this._syncing = null;
        await this._count();
        this._later();
      })());
    }
    async _syncOnce() {
      if (!this._reach) return;
      let stuck = false;
      const note = (r) => { if (r && r.kind === "later" && !r.held) stuck = true; };
      // the documents open in this page: through themselves, so each stays in step with what went up
      for (const d of this._docsOpen()) { const c = meta(d).cur; if (c && c.rec.kept && this._reach) note(await this._push(d)); }
      // what else this browser kept (one tab at a time sends it)
      const rest = async () => {
        const me = this._owner();
        for (const o of me ? [me, ""] : [""]) {
          for (const rec of await soft(this._dev.kept("docs", this.app, o), [])) {
            if (!this._reach || this._owner() !== me) return;
            const d = rec.copyOf ? null : this._docAt(rec.key);
            if (d && meta(d).rev === rec.rev) note(await this._push(d)); // this page's own content
            else note(await this._pushKept(rec)); // kept by an earlier visit, or by another tab that has gone
          }
        }
        if (!me) return;
        for (const o of [me, ""]) for (const rec of await soft(this._dev.kept("values", this.app, o), [])) { if (!this._reach || this._owner() !== me) return; note(await (rec.note ? this._pushNote(rec) : this._pushValue(rec, me))); }
        for (const o of [me, ""]) for (const rec of this._lsKept(o)) { if (!this._reach || this._owner() !== me) return; note(await this._pushValue(rec, me)); } // (written as the page closed: only the quick copy has it)
        await this._pushLast(me);
      };
      const locks = root.navigator && root.navigator.locks;
      if (locks) await locks.request("cloud-kit:" + this.app, { ifAvailable: true }, (l) => (l ? rest() : null));
      else await rest();
      if (this._holdUntil && Date.now() >= this._holdUntil) this._holdUntil = 0;
      if (this._reach && !stuck) this._set({ cloud: "on", why: "" });
    }
    _pushKept(rec) { // a kept document that is not open in this page
      this._work(1);
      const job = this._q.then(async () => {
        const body = await soft(this._dev.body(rec.key), undefined);
        if (body === undefined) return { kind: "same" };
        if (rec.copyOf) return this._pushCopy(rec, body);
        return this._pushRec({ rec, data: body }, null);
      }).catch((e) => { console.error("cloud-kit:", e); return { kind: "later" }; });
      this._q = job.then(() => this._work(-1));
      return job;
    }
    async _pushCopy(rec, body) { // another tab's version, displaced here while the cloud was off: "<name> <date> (2)"
      const me = this._owner();
      if (!me || (rec.owner && rec.owner !== me)) return { kind: "signin" };
      const bytes = await toBytes(body);
      const r = await this._putDoc(rec.name, rec.date > today() ? rec.date : today(), bytes, "&as=copy");
      if (!r.ok) return this._verdict(r);
      await soft(this._dev.del([rec.key]));
      return { kind: "saved" };
    }
    async _pushLast(me) { // what was open last: the newer of this browser's word and the cloud's
      const key = this._key(me, "") + "last", mark = await soft(this._dev.get("marks", key), null);
      if (!mark || mark.sent) return;
      const r = await this.R.call("files", `app/${this.app}/last`, { timeout: 15000 });
      if (!r.ok) return;
      const at = (r.data && r.data.value && r.data.value.at) || 0;
      if (mark.at > at) { const p = await this.R.call("files", `app/${this.app}/last`, { method: "PUT", json: { name: mark.name, at: mark.at }, timeout: 15000 }); if (!p.ok) return; }
      mark.sent = true;
      await soft(this._dev.put("marks", mark));
    }
    _guest() { // the first save makes a guest, silently (one at a time, in every tab of this browser)
      const make = async () => {
        if (this._owner()) return { ok: true };
        this._quiet = true; // the open document simply becomes theirs: no "account" event for the program
        const i = await this.R.call("files", "info", { timeout: 15000 }); // guests store nothing: none is made for nothing
        if (i.ok && i.data && i.data.guests_may_store === false) { this._quiet = false; return { ok: false, status: 403, why: W.signIn, kind: "guests-look" }; }
        const r = await this.R.guest().then((x) => x, () => ({ ok: false }));
        this._quiet = false;
        return r.ok ? { ok: true } : { ok: false, status: r.status || 0, why: r.why, kind: r.kind };
      };
      const locks = root.navigator && root.navigator.locks;
      return this._guesting || (this._guesting = (locks ? locks.request("cloud-kit-guest", make) : make()).then((r) => { this._guesting = null; return r; }, () => { this._guesting = null; return { ok: false, status: 0 }; }));
    }
    _putDoc(name, date, bytes, extra, keepalive) {
      const o = { method: "PUT", body: bytes, headers: { "Content-Type": "application/octet-stream" }, timeout: 30000 + Math.round(bytes.byteLength / 20) };
      if (keepalive && bytes.byteLength < 60000) o.keepalive = true; // it may outlive the page
      return this.R.call("files", `app/${this.app}/doc?name=${q(name)}&date=${date}&ext=${q(this.ext)}${extra || ""}`, o);
    }
    async _getDoc(name, extra, etag) { // { ok, bytes, version, date, id } or { ok, same } or { ok: false, status, why, kind }
      let res;
      try { res = await this.R.fetch("files", `app/${this.app}/doc?name=${q(name)}${extra || ""}&z=1`, { cache: "no-store", timeout: 120000, headers: etag ? { "If-None-Match": `"${etag}"` } : {} }); }
      catch (e) { return { ok: false, status: 0, why: this.R.base ? "could not reach the PC" : this.R.where.why, kind: this.R.base ? "network" : "off" }; }
      if (res.status === 304) return { ok: true, same: true };
      if (!res.ok) { const j = await res.json().catch(() => null); return { ok: false, status: res.status, why: (j && j.why) || `the PC answered ${res.status}`, kind: (j && j.kind) || "http" }; }
      const bytes = new Uint8Array(await res.arrayBuffer()), h = (n) => res.headers.get(n) || "";
      if (bytes.length < Number(h("X-Zip-Bytes"))) return { ok: false, status: 0, why: "the answer broke off", kind: "network" }; // (packed: the browser cannot tell)
      let file = "";
      try { file = decodeURIComponent(h("X-Doc-Name")); } catch (e) {}
      return { ok: true, bytes, version: h("X-Doc-Version"), date: h("X-Doc-Date"), id: h("X-Doc-Id"), file };
    }
    // _pushRec: one document's newest content to the cloud. cur = { rec, data, bytes?, hash? }; doc when it is open
    // in this page. Answers { kind: "saved" | "same" | "later" | "refused" | "signin", why }.
    async _pushRec(cur, doc) {
      const m = doc ? meta(doc) : null;
      let rec = cur.rec;
      if (!this._reach) return { kind: "later" };
      if (m && m.hold > Date.now()) return { kind: "later", held: true }; // just after a clash: not again at once (two devices editing at the same time)
      let me = this._owner();
      if (!me) {
        if (rec.owner) { this._set({ signIn: true }); return { kind: "signin", why: W.signIn }; } // its owner signed out: it waits here for them
        const g = await this._guest();
        if (!g.ok) return this._verdict(g);
        me = this._owner();
        if (!me) return { kind: "later" };
      }
      if (rec.owner && rec.owner !== me) return { kind: "other", why: W.others }; // the person before: it waits here for them, never in somebody else's space
      if (!rec.owner && this._heir && this._heir !== me) { await this._adopt(cur, this._heir, doc); return { kind: "other", why: W.others }; } // made by nobody, and somebody signed in before this one
      if (rec.owner !== me) rec = await this._adopt(cur, me, doc);
      if (doc) { rec.version = doc.version || ""; rec.date = doc.date || ""; rec.cloudName = m.cloudName || ""; } // the open document knows what went up last
      const bytes = cur.bytes || (cur.bytes = await toBytes(cur.data));
      const hash = cur.hash || (cur.hash = await hashOf(bytes));
      let clashed = false;
      for (let round = 0; round < 6; round++) {
        if (this._owner() !== me) return { kind: "other", why: W.others }; // somebody else signed in on the way
        if (!rec.cloudName) { // new in the cloud: its name must be free there
          const docs = await this._docs(3000);
          if (!docs) return this._verdict(this._failed);
          const names = new Set(docs.map((d) => lower(d.name)));
          if (names.has(lower(rec.name))) rec = await this._retitle(cur, names, doc);
        } else if (rec.cloudName !== rec.name) { // renamed while the cloud was off
          const r = await this.R.call("files", `app/${this.app}/doc/rename`, { method: "POST", json: { from: rec.cloudName, to: rec.name }, timeout: 30000 });
          if (r.ok) { rec.cloudName = rec.name; rec.id = fileId(r.data, rec.date) || rec.id; if (m) m.cloudName = rec.name; if (doc) doc.id = rec.id; this._docsCache = null; }
          else if (r.status === 409) { const docs = (await this._docs(0)) || []; rec = await this._retitle(cur, new Set(docs.map((d) => lower(d.name)).concat(lower(rec.name))), doc); continue; }
          else if (r.status === 404 && r.kind === "none") { rec.cloudName = ""; rec.version = ""; if (m) m.cloudName = ""; continue; }
          else return this._verdict(r);
        }
        const date = rec.date > today() ? rec.date : today(); // never an earlier day than the file it came from
        if (rec.cloudName && hash && hash === rec.version) return this._settled(cur, doc, {}, clashed); // the cloud has exactly this
        if (this._owner() !== me) return { kind: "other", why: W.others };
        const r = await this._putDoc(rec.name, date, bytes, "&base=" + q(rec.version), cur.keepalive);
        if (r.ok && r.data && r.data.version) return this._settled(cur, doc, r.data, clashed);
        if (r.status === 409 && r.kind === "clash") {
          const theirs = (r.data && r.data.version) || "";
          if (hash && theirs === hash) return this._settled(cur, doc, { version: hash, date }, clashed); // the same content, from another tab
          if (!rec.cloudName) { this._docsCache = null; rec = await this._retitle(cur, new Set([lower(rec.name)]), doc); continue; }
          // both changed it. Theirs is kept as "<name> <date> (2)", then this one goes in: nothing is lost, nobody is asked
          const g = await this._getDoc(rec.name, `&date=${date}&copy=0`);
          if (g.ok) {
            const v = g.version || (await hashOf(g.bytes));
            if (!v) return this._verdict({ status: 0, why: "Cloud File Manager did not say which version it holds" }); // never a copy without knowing what it is a copy of
            const c = await this._putDoc(rec.name, date, g.bytes, "&as=copy");
            if (!c.ok) return this._verdict(c);
            rec.version = v;
          } else if (g.status === 404) rec.version = "";
          else return this._verdict(g);
          clashed = true;
          continue;
        }
        if (r.status === 401 && !this._owner()) { this._set({ signIn: true }); return { kind: "signin", why: W.signIn }; } // the sign-in ended on the PC
        return this._verdict(r);
      }
      return this._verdict({ status: 0, why: "the document keeps changing in Cloud File Manager" }); // tried again in a while
    }
    // the cloud has it: the record and the open document learn the new version
    async _settled(cur, doc, d, clashed) {
      const rec = cur.rec, m = doc ? meta(doc) : null;
      if (d.version) rec.version = d.version;
      if (d.date) rec.date = d.date;
      if (d.id) rec.id = d.id;
      rec.cloudName = rec.name;
      rec.kept = false;
      await soft(this._dev.settle(rec.key, rec.rev, { version: rec.version, date: rec.date, id: rec.id, cloudName: rec.name }), false);
      if (doc) { doc.version = rec.version; doc.date = rec.date; doc.id = rec.id || doc.id || ""; doc.source = "cloud"; m.cloudName = rec.name; m.owner = rec.owner; }
      this._set({ savedAt: Date.now(), problem: "", signIn: false, unsaved: false });
      if (clashed) {
        this._notice(W.clash(rec.name));
        if (m) { // two devices at the same document: each clash makes the next save wait longer, so copies do not pile up
          m.clashes = Date.now() - m.clashAt < 600000 ? m.clashes + 1 : 1;
          m.clashAt = Date.now();
          m.hold = Date.now() + Math.min(300000, 5000 * 2 ** (m.clashes - 1));
          this._holdUntil = Math.max(this._holdUntil || 0, m.hold);
        }
      }
      this._known.add(lower(rec.name));
      this._docsCache = null;
      if (rec.id && rec.id !== this._recentId) { this._recentId = rec.id; this.R.call("files", `app/${this.app}/recent`, { method: "POST", json: { id: rec.id, name: rec.name }, timeout: 15000 }); }
      this._last(rec.name, rec.owner);
      this._trim(rec.owner);
      this._tell("docs");
      return { kind: "saved" };
    }
    // nobody's document becomes this person's (it moves)
    async _adopt(cur, me, doc) {
      const old = cur.rec, names = new Set((await soft(this._dev.docs(this.app, me), [])).map((r) => lower(r.name)));
      const change = (r) => Object.assign(r, { owner: me, name: unique(r.name, names), cloudName: "", version: "", date: "", id: "", kept: true, key: this._key(me, unique(r.name, names)) });
      const rec = (await soft(this._dev.move(old.key, change), null)) || keptIn(change(Object.assign({}, old)));
      cur.rec = rec;
      if (doc) { const m = meta(doc); m.owner = me; m.cloudName = ""; m.rev = rec.rev; doc.name = rec.name; doc.version = ""; doc.date = ""; doc.id = ""; this._remember(doc); }
      return rec;
    }
    // the name is taken in the cloud (taken: lower-case names): a name of its own, free there and in this browser. Here
    // first; the cloud follows at the next step. A notice says which name it got.
    async _retitle(cur, taken, doc) {
      const old = cur.rec, was = old.name;
      for (const r of await soft(this._dev.docs(this.app, old.owner), [])) if (r.key !== old.key) taken.add(lower(r.name));
      const name = unique(was, taken.add(lower(was)));
      const change = (r) => Object.assign(r, { name, key: this._key(old.owner, name), kept: true });
      const rec = (await soft(this._dev.move(old.key, change), null)) || change(old);
      Object.assign(old, { name: rec.name, key: rec.key });
      cur.rec = old;
      if (doc) { doc.name = name; this._remember(doc); }
      this._known.add(lower(name));
      this._notice(W.savedAs(was, name));
      return old;
    }
    async _last(name, whose) { // this is what was open last (whose: the document's person): said here, and to the cloud
      const me = whose === undefined ? this._owner() : whose || "", said = me + SEP + lower(name);
      if (this._lastSaid === said && (this._lastSent || !me || !this._reach)) return;
      this._lastSaid = said; this._lastSent = false;
      const mark = { key: this._key(me, "") + "last", name, at: Date.now(), sent: false };
      await soft(this._dev.put("marks", mark));
      if (!me || !this._reach || me !== this._owner()) return;
      const r = await this.R.call("files", `app/${this.app}/last`, { method: "PUT", json: { name, at: mark.at }, timeout: 15000 });
      if (r.ok) { this._lastSent = mark.sent = true; await soft(this._dev.put("marks", mark)); }
    }
    async _trim(owner) { // the browser keeps the newest few documents that are safe in the cloud, and everything that is not
      const recs = (await soft(this._dev.docs(this.app, owner), [])).filter((r) => !r.kept).sort((a, b) => b.at - a.at);
      const drop = recs.slice(KEEP_DOCS).map((r) => r.key).filter((k) => !this._docAt(k));
      if (drop.length) await soft(this._dev.del(drop));
    }

    // ---- saving ----
    // _write: into this browser first. Resolves the newest write, { rec, data, bytes, hash, ok } (ok: the browser kept it).
    _write(doc, data) {
      const m = meta(doc), seq = ++m.seq, who = this._owner(); // whose it is, is decided now
      return (m.w = m.w.then(async () => {
        if (seq < m.done) return m.cur; // something newer is in already (the page was hidden meanwhile)
        const bytes = await toBytes(data), hash = await hashOf(bytes);
        if (seq < m.done) return m.cur;
        if (m.owner === undefined) m.owner = who;
        if (!m.owner && this._heir) m.owner = this._heir;
        const rec = this._rec(doc, m, hash, bytes.byteLength);
        let ok = false;
        try {
          const r = await this._dev.putDoc(rec, typeof data === "string" ? data : bytes, m.rev);
          ok = true;
          if (r && r.displaced) this._notice(W.clashTab(doc.name));
          this._set({ device: true });
        } catch (e) { this._refused(); }
        m.rev = rec.rev;
        m.done = seq;
        this._remember(doc);
        return (m.cur = { rec, data, bytes, hash, ok, keepalive: !!this._leaving });
      }).catch((e) => { console.error("cloud-kit:", e); return m.cur || { rec: this._rec(doc, m, "", 0), data, ok: false }; }));
    }
    _rec(doc, m, hash, size) {
      return keptIn({ key: this._key(m.owner || "", doc.name), app: this.app, owner: m.owner || "", name: doc.name, cloudName: m.cloudName || "", version: doc.version || "",
        date: doc.date || "", id: doc.id || "", rev: rnd(), hash, size, at: Date.now(), kept: true });
    }
    // _push: the document's newest write to the cloud. Saves that arrive while one waits its turn go up together.
    _push(doc) {
      const m = meta(doc);
      if (m.queued) return m.queued;
      this._work(1);
      const job = this._q.then(async () => {
        m.queued = null;
        await m.w;
        return m.cur ? this._pushRec(m.cur, doc) : { kind: "same" };
      }).catch((e) => { console.error("cloud-kit:", e); return { kind: "later", why: String((e && e.message) || e) }; });
      m.queued = job;
      this._q = job.then(() => this._work(-1));
      return job;
    }
    // save: now. { ok, where: "cloud" | "device", why }
    async save(doc, data) {
      if (!doc || !savable(data)) return { ok: false, where: "", why: W.nothing };
      const why = badName(String(doc.name || ""));
      if (why) return { ok: false, where: "", why };
      doc.data = data;
      await this._dev.open();
      const w = await this._write(doc, data);
      await this.start();
      const r = this._reach ? await this._push(doc) : { kind: "later" };
      const up = r.kind === "saved" || r.kind === "same";
      if (!up && w.ok) { this._persist(); this._last(doc.name, meta(doc).owner); } // (only on this device so far: opened again after a reload all the same)
      if (!up && !w.ok) { this._set({ unsaved: true }); this._refused(); } // neither the cloud nor this browser has it
      await this._count();
      if (!up) this._later();
      if (up) return { ok: true, where: "cloud", why: "" };
      return w.ok ? { ok: true, where: "device", why: r.why || this.state.problem || this.state.why || "" } : { ok: false, where: "", why: r.why || this.state.why || W.notSaved };
    }
    // autosave: touch() on every change. It saves a moment after the last change, and at once when the page is
    // hidden or closed. One per open document; stop() when the document is closed or replaced.
    autosave(doc, getData) {
      const kit = this;
      let timer = 0, first = 0, dirty = false, stopped = false;
      const take = () => { clearTimeout(timer); timer = 0; first = 0; if (!dirty) return undefined; dirty = false; try { return getData(); } catch (e) { console.error("cloud-kit:", e); return undefined; } };
      const fire = () => { const data = take(); return data === undefined ? Promise.resolve(null) : kit.save(doc, data); };
      const a = {
        doc,
        get dirty() { return dirty; },
        touch() {
          if (stopped) return;
          dirty = true;
          if (hidden()) { a._hide(); return; }
          const now = Date.now();
          if (!first) first = now;
          clearTimeout(timer);
          timer = setTimeout(fire, Math.max(0, Math.min(kit.saveAfter, first + SAVE_MAX - now)));
        },
        flush: fire,
        stop() { stopped = true; kit._autos.delete(a); return fire(); },
        _hide() { // into the browser now, with nothing to wait for; then to the cloud as usual
          const data = take();
          if (data === undefined || !savable(data)) return;
          const m = meta(doc);
          if (m.owner === undefined) m.owner = kit._owner();
          const rec = kit._rec(doc, m, "", 0);
          if (kit._dev.putNow(rec, data)) { m.rev = rec.rev; m.done = ++m.seq; m.cur = { rec, data, ok: true, keepalive: true }; kit._remember(doc); kit._last(doc.name, m.owner); }
          kit.save(doc, data);
        },
      };
      this._autos.add(a);
      this._remember(doc);
      return a;
    }
    // rename: here and in the cloud. { ok, why, kind }
    async rename(doc, to) {
      to = String(to == null ? "" : to).trim();
      const m = meta(doc), why = badName(to);
      if (why) return { ok: false, kind: "bad-name", why };
      await this.start();
      this._work(1);
      const job = this._q.then(async () => { // after a save that is on its way: it finishes under the old name first
        await m.w;
        const from = doc.name;
        if (from === to) return { ok: true };
        const me = this._owner(), owner = m.owner === undefined ? me : m.owner;
        if (lower(from) !== lower(to)) {
          const names = new Set((await soft(this._dev.docs(this.app, owner), [])).map((r) => lower(r.name)));
          if (this._reach && me && owner === me) for (const d of (await this._docs(0)) || []) names.add(lower(d.name));
          if (names.has(lower(to))) return { ok: false, kind: "exists", why: W.taken(to) };
        }
        let cloudName = m.cloudName, id = "";
        if (cloudName && this._reach && me && owner === me) {
          const r = await this.R.call("files", `app/${this.app}/doc/rename`, { method: "POST", json: { from: cloudName, to }, timeout: 30000 });
          if (r.ok) { cloudName = to; id = fileId(r.data, doc.date); } // the file has a new id under its new name
          else if (r.status === 409) return { ok: false, kind: "exists", why: W.taken(to) };
          else if (r.status === 404 && r.kind === "none") cloudName = "";
          else if (isLater(r)) this._down(r.why); // it is renamed here; the cloud follows when it is back
          else return { ok: false, kind: r.kind || "refused", why: r.why };
          this._docsCache = null;
        }
        const pending = !!cloudName && cloudName !== to;
        m.w = m.w.then(async () => {
          const change = (r) => Object.assign(r, { name: to, key: this._key(owner, to), cloudName, id: id || r.id, kept: r.kept || pending });
          const rec = await soft(this._dev.move(this._key(owner, from), change), null);
          if (m.cur) { change(m.cur.rec); keptIn(m.cur.rec); if (rec) m.cur.rec.rev = rec.rev; }
          doc.name = to;
          if (id) doc.id = id;
          m.cloudName = cloudName;
          this._remember(doc);
        });
        await m.w;
        this._recent(id, to);
        this._known.delete(lower(from));
        this._lastSaid = "";
        if (m.cur || m.cloudName) this._last(to, m.owner);
        this._tell("docs");
        await this._count();
        if (pending) this._later();
        return { ok: true };
      }).catch((e) => { console.error("cloud-kit:", e); return { ok: false, kind: "failed", why: String((e && e.message) || e) }; });
      this._q = job.then(() => this._work(-1));
      return job;
    }

    // ---- opening ----
    _doc(name, data, o) { return { name, data, date: o.date || "", version: o.version || "", source: o.source, id: o.id || "" }; }
    _asData(body) { // what the program gets: text, or bytes when the kit was made with binary
      if (this.binary) { const b = typeof body === "string" ? enc.encode(body) : body; return b.buffer.byteLength === b.byteLength ? b.buffer : b.slice().buffer; }
      return typeof body === "string" ? body : dec.decode(body);
    }
    _docName(fileName) { // "My home 2026-11-11 (2).plan-cutter" is a file of the document "My home"
      const n = String(fileName || "");
      return this.ext && lower(n).endsWith(lower(this.ext)) ? n.slice(0, -this.ext.length).replace(/ \d{4}-\d{2}-\d{2}( \(\d{1,4}\))?$/, "") : "";
    }
    _stem(fileName) { // any file's name as a new document's name
      let n = this._docName(fileName) || String(fileName || "");
      if (!this._docName(fileName) && n.lastIndexOf(".") > 0) n = n.slice(0, n.lastIndexOf("."));
      n = n.replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g, " ").replace(/[. ]+$/, "").trim().slice(0, 80).trim();
      return badName(n) ? W.untitled : n;
    }
    async _fromRec(got) { // a document from this browser's copy
      const rec = got.rec, body = typeof got.body === "string" ? got.body : (await toBytes(got.body)) || new Uint8Array(0);
      const doc = this._doc(rec.name, this._asData(body), { date: rec.date, version: rec.version, source: rec.cloudName ? "cloud" : "device", id: rec.id });
      const m = meta(doc);
      m.owner = rec.owner; m.cloudName = rec.cloudName || ""; m.rev = rec.rev;
      m.cur = { rec, data: body, hash: rec.hash || "", ok: true };
      this._remember(doc);
      this._last(doc.name, rec.owner);
      return doc;
    }
    async _keepCopy(doc, body, o) { // the silent copy of a document just read from the cloud
      const m = meta(doc);
      m.owner = o.owner === undefined ? this._owner() : o.owner; m.cloudName = doc.name;
      const rec = this._rec(doc, m, o.hash || doc.version, body.byteLength || body.length || 0);
      rec.kept = false; keptIn(rec);
      try { await this._dev.putDoc(rec, body, ""); this._set({ device: true }); } catch (e) { this._refused(); }
      m.rev = rec.rev;
      m.cur = { rec, data: body, hash: rec.hash, ok: true };
      this._remember(doc);
    }
    // create: a new document, at once. Its name is made unique; it is saved at its first save.
    create(name) {
      let n = String(name == null ? "" : name).trim();
      if (badName(n)) n = W.untitled;
      n = unique(n, this._known);
      this._known.add(lower(n));
      const doc = this._doc(n, this.binary ? new ArrayBuffer(0) : "", { source: "new" }), me = this._owner();
      if (me) meta(doc).owner = me; // theirs from the first letter on, also when somebody else signs in before the first save
      return doc;
    }
    // openLast: what this person had open last: the cloud's word, or this browser's when the cloud is off. Or null.
    async openLast() {
      await this.start();
      const me = this._owner(), key = this._key(me, "") + "last";
      let mark = await soft(this._dev.get("marks", key), null);
      if (me && this._reach) {
        const r = await this.R.call("files", `app/${this.app}/last`, { timeout: 15000 });
        const v = r.ok && r.data && r.data.value;
        if (v && v.name && !(mark && !mark.sent && mark.at > (v.at || 0))) {
          mark = { key, name: String(v.name), at: v.at || 0, sent: true };
          await soft(this._dev.put("marks", mark));
        } else if (!r.ok && isLater(r)) this._down(r.why);
      }
      if (this._owner() !== me) return this.openLast(); // somebody else signed in meanwhile: theirs
      if (!mark || !mark.name) return null;
      this._lastSaid = me + SEP + lower(mark.name); this._lastSent = !!mark.sent;
      return this.openDoc(mark.name);
    }
    // openDoc: one of this person's documents, by its name (as list() gives them). Or null.
    async openDoc(name) {
      await this.start();
      const me = this._owner(), key = this._key(me, name);
      const here = this._docAt(key);
      if (here) return here; // already open in this page
      const got = await soft(this._dev.getDoc(key), null);
      if (this._owner() !== me) return null;
      if (got && got.rec.kept) { this._recheck(); return this._fromRec(got); } // newer here than in the cloud: it goes up by itself
      if (me && this._reach && this.ext) {
        const g = await this._getDoc(name, "", got ? got.rec.version : "");
        if (this._owner() !== me) return null; // never one person's document to the next one
        if (g.ok && g.same) return this._fromRec(got); // the browser's copy is what the cloud has
        if (g.ok) {
          const real = this._docName(g.file); // its name as the cloud writes it
          const doc = this._doc(lower(real) === lower(name) ? real : got ? got.rec.name : name, this._asData(g.bytes), { date: g.date, version: g.version, source: "cloud", id: g.id });
          await this._keepCopy(doc, this.binary ? g.bytes : doc.data, { hash: g.version, owner: me });
          this._last(doc.name);
          return doc;
        }
        if (g.status === 404) { if (got) await soft(this._dev.del([key])); return null; } // deleted in the cloud: the silent copy goes too
        if (isLater(g)) this._down(g.why);
        else if (!got) { this._notice(W.cantOpen(name, g.why)); return null; }
      }
      return got ? this._fromRec(got) : null;
    }
    // openById: a file of the Cloud File Manager by its id ("#open=<id>" from the file manager). Or null.
    async openById(id) {
      await this.start();
      id = String(id || "").replace(/^#?open=/, "").split("/")[0];
      if (!/^[0-9a-f]{20}$/.test(id)) { this._notice(W.cantOpen("", "")); return null; }
      if (!this._reach) { this._notice(W.cantOpen("", W.off)); return null; }
      const f = await this._fileLoad(id);
      let data = null;
      if (f.ok) { try { data = await f.bytes(); } catch (e) { Object.assign(f, { ok: false, kind: "network", why: String((e && e.message) || e) }); } }
      if (!f.ok) { this._notice(W.cantOpen("", (f.why || W.off) + (this._owner() || f.kind === "off" || f.kind === "network" ? "" : " Sign in if it is yours."))); return null; }
      return this._fromCloud(new File([data], f.ref.name, { type: f.type }), id);
    }
    _recent(id, name) { // the program's recent files, which the chooser shows on top
      if (!id || !this._owner() || !this._reach) return;
      this._recentId = id;
      this.R.call("files", `app/${this.app}/recent`, { method: "POST", json: { id, name: name || "" }, timeout: 15000 });
    }
    // a file that came from the Cloud File Manager: one of this program's own documents (it goes on as that
    // document), or anything else (its content, as a new document here: the file itself is never changed)
    async _fromCloud(file, id) {
      const me = this._owner();
      let mine = null;
      if (this.ext && me && id) for (const d of (await this._docs(3000)) || []) for (const f of d.files || []) if (f.id === id) mine = { name: d.name, date: f.date, copy: f.copy || 0 };
      const bytes = this.ext ? new Uint8Array(await file.arrayBuffer()) : null;
      if (mine) {
        const here = this._docAt(this._key(me, mine.name));
        let version = await hashOf(bytes);
        if (!version) { const g = await this._getDoc(mine.name, `&date=${mine.date}&copy=${mine.copy}`); version = g.ok ? g.version : ""; }
        if (here && here.version === version) return here;
        const doc = this._doc(mine.name, this._asData(bytes), { date: mine.date, version, source: "cloud", id });
        doc.file = file;
        await this._keepCopy(doc, this.binary ? bytes : doc.data, { hash: version, owner: me });
        this._last(doc.name);
        return doc;
      }
      const doc = this._doc(unique(this._stem(file.name), this._known), bytes ? this._asData(bytes) : null, { source: "cloud", id });
      doc.file = file;
      return doc;
    }
    // open: the small Open chooser, under the program's Open button (o.anchor). Cloud File Manager first, then This
    // device (a file; and a folder when o.folder). o.accept: extensions; o.keep: { label } for one checkbox in the
    // cloud chooser; o.start: the folder the cloud chooser opens in ("Shared Folder/Books"; without it, the
    // program's own folder). Resolves the document (with file, and files / paths for a folder, and keep), or null.
    async open(o) {
      o = o || {};
      await this.start();
      const accept = accepts(o.accept || (this.ext ? [this.ext] : []));
      const rows = [{ id: "cloud", label: W.cloud, sub: this._reach ? "" : W.isOff, off: !this._reach, run: () => this._openCloud(o, accept) }];
      if (o.folder) rows.push({ id: "file", label: W.deviceFile, run: () => this._openDevice(false, accept) }, { id: "folder", label: W.deviceFolder, run: () => this._openDevice(true, accept) });
      else rows.push({ id: "file", label: W.device, run: () => this._openDevice(false, accept) });
      return (await menu(o.anchor, rows)) || null;
    }
    async _openCloud(o, accept) {
      if (!root.WindowKit) { console.error("cloud-kit: window-kit.js is not in the page"); return null; }
      let got;
      try {
        got = await root.WindowKit.pick(this.fileManager, { app: this.app, host: this.name || document.title, accept, multiple: false, files: o.files !== false,
          folder: o.folder === "zip" ? "zip" : o.folder ? "files" : false, keep: o.keep ? (typeof o.keep === "string" ? { label: o.keep } : o.keep) : undefined,
          start: typeof o.start === "string" ? o.start : "" });
      } catch (e) { this._notice(W.cantOpen("", String((e && e.message) || e))); return null; }
      if (!got || !got.files || !got.files.length) return null;
      let doc;
      if (got.kind === "folder" || got.kind === "zip") {
        doc = Object.assign(this._doc(got.folder || W.untitled, null, { source: "cloud", id: got.folderId || "" }), { kind: got.kind, files: got.files, paths: got.paths || [], missing: got.missing || "" });
        if (got.kind === "zip") doc.file = got.files[0];
        this._recent(got.folderId, got.folder);
      } else {
        const id = (got.ids && got.ids[0]) || "";
        doc = await this._fromCloud(got.files[0], id);
        this._recent(id, got.files[0].name);
      }
      doc.keep = !!got.keep;
      return doc;
    }
    async _openDevice(folder, accept) {
      const files = await pickFiles(folder, accept); // asked for inside the person's own click
      if (!files || !files.length) return null;
      if (folder) {
        const paths = files.map((f) => f.webkitRelativePath || f.name);
        return Object.assign(this._doc(paths[0].split("/")[0] || W.untitled, null, { source: "device" }), { kind: "folder", files, paths, missing: "", keep: false });
      }
      const f = files[0];
      const doc = this._doc(unique(this._stem(f.name), this._known), this.ext ? this._asData(new Uint8Array(await f.arrayBuffer())) : null, { source: "device" });
      doc.file = f;
      doc.keep = false;
      return doc;
    }
    // list: this person's documents for this program, newest first: [{ name, modified, date, id, size, kept }]
    async list() {
      await this.start();
      const me = this._owner(), out = new Map();
      const cloud = me && this._reach && this.ext ? await this._docs(0) : null;
      for (const d of cloud || []) { const f = (d.files || [])[0] || {}; out.set(lower(d.name), { name: d.name, modified: d.modified || 0, date: f.date || "", id: f.id || "", size: f.size || 0, kept: false }); }
      const gone = [];
      for (const o of me ? [me, ""] : [""]) {
        for (const r of await soft(this._dev.docs(this.app, o), [])) {
          const it = out.get(lower(r.name));
          if (it) { if (r.kept) { it.kept = true; it.modified = Math.max(it.modified, r.at); } }
          else if (cloud && !r.kept && !this._docAt(r.key)) gone.push(r.key); // deleted in the cloud: the silent copy goes too
          else out.set(lower(r.name), { name: r.name, modified: r.at, date: r.date, id: r.id || "", size: r.size || 0, kept: !!r.kept });
        }
      }
      if (gone.length) await soft(this._dev.del(gone));
      const list = Array.from(out.values()).sort((a, b) => b.modified - a.modified);
      this._known = new Set(list.map((d) => lower(d.name)).concat(this._docsOpen().map((d) => lower(d.name))));
      return list;
    }

    // ---- a copy on this device, and the Save chooser ----
    // downloadCopy: the document as a file in this device's downloads ("<name><ext>")
    async downloadCopy(doc, data) {
      const bytes = await toBytes(data === undefined ? doc.data : data);
      if (!bytes) return { ok: false, where: "", why: W.nothing };
      const a = document.createElement("a"), url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
      a.href = url;
      a.download = doc.name + this.ext;
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return { ok: true, where: "copy", name: a.download, why: "" };
    }
    // saveMenu: the same small chooser for Save: Cloud File Manager (save now), This device (a copy). Or null.
    saveMenu(doc, data, o) {
      return menu(o && o.anchor, [
        { id: "cloud", label: W.cloud, run: () => this.save(doc, data) },
        { id: "device", label: W.device, run: () => this.downloadCopy(doc, data) },
      ]);
    }
    // account: the account window (sign in, set up user), the same page in every program
    account() {
      if (!root.WindowKit) return null;
      return root.WindowKit.open(this.accountPage, { title: W.account, name: "account", width: 440, height: 660 });
    }

    // ---- files: any file of the Cloud File Manager, opened and saved in its place (kit 2, 2026-12-22) ----
    // For a program that works on people's own files (the Text editor, the Table reader), not on documents of its own.
    // A file is known by its ref: { id, name, path, parent, folder, where, size, mtime, version, writable }. version is the
    // one that was opened: a save replaces the file only while it is still that one, else the person is asked.
    // Nothing here throws: { ok: false, kind, why } says what went wrong. kind: "off" (the PC does not answer), "gone",
    // "no-right", "cancelled" (the person closed the question or the chooser), "stopped" (o.signal), "theirs" (the person
    // wants the other version: ref is it), or the PC's own word.

    // info: a file by its id, as it is at this moment (an id from before a rename or a move gives the file with its new one).
    // versions: the earlier versions of a file, the newest first: what each save over it replaced. modified: when it was written;
    // replaced: until when it was the file; by: who saved over it; auto: written by a program saving by itself.
    async _fileVersions(ref) {
      await this.start();
      const r = await this.R.call("files", `item/${q((ref && (ref.num || ref.id)) || ref)}/versions`, { timeout: 30000 });
      if (!r.ok) return this._fileFail(r);
      return { ok: true, ref: refOf({ item: r.data.item, writable: true }, !!this._owner()), bytes: r.data.bytes || 0,
        versions: (r.data.versions || []).map((v) => ({ id: v.tid, name: v.name, size: v.size, modified: v.modified, replaced: v.replaced, by: v.by_name || "", auto: !!v.auto })) };
    }
    // bringBack: that version is the file again; what is there now becomes an earlier version. ref.version is what the program has
    // open: when the file is another one by now nothing is done (kind "changed").
    async _fileBack(ref, v) {
      await this.start();
      const r = await this.R.call("files", "version/back", { method: "POST", json: { tid: (v && v.id) || v, base: (ref && ref.version) || "" }, timeout: 60000 });
      if (!r.ok) return r.kind === "changed" ? { ok: false, kind: "changed", why: sentence(r.why), data: r.data } : this._fileFail(r);
      return Object.assign(this._fileSaved(r.data.item, false), { replaced: r.data.replaced || "" });
    }
    async _fileInfo(id) {
      const r = await this.R.call("files", "item/" + q(id), { timeout: 15000 });
      if (!r.ok) return this._fileFail(r);
      return { ok: true, ref: refOf(r.data, !!this._owner()), moved: !!r.data.moved };
    }
    _fileFail(r) {
      if (r.status === 404) return { ok: false, kind: "gone", status: 404, why: sentence(r.why) || W.fileGone };
      if (r.status === 401 || r.status === 403) return { ok: false, kind: r.kind === "private" ? "private" : "no-right", status: r.status, why: sentence(r.why) };
      if (isLater(r)) { this._down(r.why); return { ok: false, kind: "off", status: r.status || 0, why: sentence(r.why) || W.off }; }
      return { ok: false, kind: r.kind || "refused", status: r.status, why: sentence(r.why) || W.notInCloud, data: r.data };
    }
    // load: a file's content. { ok, ref, size, type, stream(), bytes({ onProgress }) }: stream() as often as wanted (each one
    // reads it again), bytes() the whole of it. o.signal stops it.
    async _fileLoad(id, o) {
      o = o || {};
      const given = id;
      id = typeof id === "object" && id ? id.id : String(id || "").replace(/^#?open=/, "").split("/")[0];
      if (!(o.version ? /^\d{8}-\d{6}-[0-9a-f]{6}$/ : /^([0-9a-f]{20}|\d{1,6}f|n\d{1,9})$/i).test(id)) return { ok: false, kind: "gone", why: W.fileGone };
      const known = typeof given === "object" && given && given.size && given.name ? given : null;
      await this.start();
      let what = null;
      if (typeof this.R.read === "function" && !o.version) { // (an id alone: first what it is)
        what = known && !inPieces(known.name, known.size) ? null : await this._fileInfo(id);
        if (what && what.ok && inPieces(what.ref.name, what.ref.size)) return this._filePieces(id, o, what.ref);
      }
      const get = () => this.R.fetch("files", (o.version ? "version/" : "file/") + id + "?z=1", { cache: "no-store", signal: o.signal }); // (an earlier version: versions(); z=1: a text comes packed)
      let res, info;
      try { [res, info] = await Promise.all([get(), o.version ? { ok: false } : what && what.ok ? what : this._fileInfo(id)]); }
      catch (e) {
        if (o.signal && o.signal.aborted) return { ok: false, kind: "stopped", why: "" };
        this._down("");
        return { ok: false, kind: "off", why: W.off };
      }
      if (!res.ok) { const j = await res.json().catch(() => null); return this._fileFail({ status: res.status, kind: (j && (j.kind || j.code)) || "", why: (j && j.why) || `the PC answered ${res.status}` }); }
      const name = nameIn(res.headers.get("Content-Disposition")) || W.untitled, size = sizeOf(res);
      const ref = Object.assign({ id, num: "", name, path: name, parent: "", folder: null, where: "", mtime: 0, writable: null }, info.ok ? info.ref : {}, { size, version: versionOf(res.headers.get("ETag")) });
      if (!o.version) this._recent(ref.id, ref.name);
      let first = res;
      const stream = async () => {
        const r = first || (await get());
        first = null;
        if (!r.ok) throw new Error(W.fileGone);
        if (versionOf(r.headers.get("ETag")) !== ref.version) throw Object.assign(new Error(W.fileChanged), { kind: "changed" });
        return r.body;
      };
      const bytes = async (b) => {
        b = b || {};
        let parts = [], got = 0, since = Date.now(), tries = 0;
        // the rest of it, after a break (a phone in a tunnel): from the byte where it stopped, while it is still the same file
        const rest = async () => {
          const ac = new AbortController(), stop = () => ac.abort(), late = setTimeout(stop, 8000); // no answer: the browser took another of its dead connections, the next try takes the next
          if (o.signal) o.signal.addEventListener("abort", stop);
          const r = await this.R.fetch("files", (o.version ? "version/" : "file/") + id, { cache: "no-store", signal: ac.signal, headers: { Range: `bytes=${got}-` } }).finally(() => clearTimeout(late));
          if (!r.ok) throw Object.assign(new Error(r.status === 404 ? W.fileGone : "The PC does not answer."), { over: r.status === 404 });
          if (versionOf(r.headers.get("ETag")) !== ref.version) throw Object.assign(new Error(W.fileChanged), { kind: "changed", over: true });
          if (r.status !== 206) { parts = []; got = 0; }
          return r.body;
        };
        for (;;) {
          let timer = 0, silent = false;
          try {
            const rd = (await (got ? rest() : stream())).getReader();
            const arm = () => { clearTimeout(timer); timer = setTimeout(() => { silent = true; rd.cancel().catch(() => {}); }, 20000); }; // 20 seconds without a byte: that connection is dead, another one may live
            for (;;) {
              arm();
              const s = await rd.read();
              if (silent) throw new Error("The PC stopped sending.");
              if (s.done) break;
              parts.push(s.value); got += s.value.length; since = Date.now(); tries = 0;
              if (b.onProgress) b.onProgress(size ? got / size : 0, got, size);
            }
            if (size && got < size) throw new Error("The connection broke before the whole file was here."); // never a part of a file taken for all of it
            break;
          } catch (e) {
            if (!size || e.over || e.kind === "changed" || (o.signal && o.signal.aborted) || Date.now() - since > 180000) throw e; // three minutes without a byte: said
          } finally { clearTimeout(timer); }
          await new Promise((r) => setTimeout(r, Math.min(8000, 500 * 2 ** tries++)));
        }
        const out = new Uint8Array(got);
        let at = 0;
        for (const p of parts) { out.set(p, at); at += p.length; }
        return out;
      };
      return { ok: true, ref, size, type: res.headers.get("Content-Type") || "", stream, bytes };
    }
    // A big file that is no text comes in pieces (R.read of PC Relay's client), two on the way at most: whole, it stands in one queue before
    // the line, and every small answer of every program waits behind it (22 s behind 3 MB, on Jon's phone line). It begins to come at once.
    async _filePieces(id, o, ref) {
      const begin = () => {
        const ac = new AbortController(), j = { parts: [], end: null, stop: () => ac.abort() };
        let wake = null, headed;
        const go = () => { const w = wake; wake = null; if (w) w(); };
        if (o.signal) { if (o.signal.aborted) ac.abort(); else o.signal.addEventListener("abort", j.stop, { once: true }); }
        j.more = () => new Promise((r) => { wake = r; if (j.end) go(); });
        j.head = new Promise((r) => { headed = r; });
        this.R.read("files", "file/" + id, { signal: ac.signal, onHead: (h) => headed(h), onBytes: (b) => { j.parts.push(b); go(); } })
          .catch((e) => ({ ok: false, kind: "network", why: String((e && e.message) || e) })).then((r) => { j.end = r; headed(null); go(); });
        return j;
      };
      const wrong = (r) => Object.assign(new Error(r.kind === "changed" ? W.fileChanged : r.status === 404 ? W.fileGone : r.why || "The PC does not answer."), { kind: r.kind === "stopped" ? "stopped" : r.kind || "" });
      let first = begin();
      const h = await first.head;
      if (!h) {
        const r = first.end;
        if (o.signal && o.signal.aborted) return { ok: false, kind: "stopped", why: "" };
        if (!r.status) { this._down(""); return { ok: false, kind: "off", why: W.off }; }
        return this._fileFail(r);
      }
      ref = Object.assign({}, ref, { version: versionOf(h.get("ETag")) });
      const size = Number((/\/(\d+)$/.exec(h.get("Content-Range") || "") || [])[1]) || sizeOf({ headers: h }) || ref.size;
      ref.size = size;
      this._recent(ref.id, ref.name);
      const take = async () => { // what is on its way already; asked for again: from the beginning, while it is the same file
        const j = first || begin();
        first = null;
        const now = await j.head;
        if (!now) throw wrong(j.end);
        if (versionOf(now.get("ETag")) !== ref.version) { j.stop(); throw wrong({ kind: "changed" }); }
        return j;
      };
      const stream = async () => {
        const j = await take();
        return new ReadableStream({
          async pull(c) {
            while (!j.parts.length && !j.end) await j.more();
            if (j.parts.length) c.enqueue(j.parts.shift());
            else if (j.end.ok) c.close();
            else c.error(wrong(j.end));
          },
          cancel() { j.stop(); },
        });
      };
      const bytes = async (b) => {
        const j = await take(), out = new Uint8Array(size);
        let got = 0;
        for (;;) {
          while (j.parts.length) { const p = j.parts.shift(); if (got + p.length > size) throw wrong({ kind: "changed" }); out.set(p, got); got += p.length; if (b && b.onProgress) b.onProgress(got / size, got, size); }
          if (j.end) break;
          await j.more();
        }
        if (!j.end.ok) throw wrong(j.end);
        if (got < size) throw new Error("The connection broke before the whole file was here.");
        return out;
      };
      return { ok: true, ref, size, type: h.get("Content-Type") || "", stream, bytes };
    }
    // open: the same small chooser as cloud.open (Cloud File Manager, This device), for files as they are. A list, one entry
    // for each: { ref } (load it with cloud.files.load) or { file } (from this device). null: closed.
    async _fileOpen(o) {
      o = o || {};
      await this.start();
      const accept = accepts(o.accept || []);
      const rows = [{ id: "cloud", label: W.cloud, sub: this._reach ? "" : W.isOff, off: !this._reach, run: () => this._filePick(o, accept) },
        { id: "file", label: W.device, run: () => pickFiles(false, accept, !!o.multiple).then((fs) => (fs && fs.length ? fs.map((file) => ({ file })) : null)) }];
      return (await menu(o.anchor, rows)) || null;
    }
    async _filePick(o, accept) {
      let got;
      try {
        got = await root.WindowKit.pick(this.fileManager, { app: this.app, host: this.name || document.title, accept, multiple: !!o.multiple, refs: true, start: typeof o.start === "string" ? o.start : "" });
      } catch (e) { this._notice(W.cantOpen("", String((e && e.message) || e))); return null; }
      if (!got) return null;
      if (got.kind === "refs") return got.items.map((it) => ({ ref: Object.assign(refOf({ item: it }, !!this._owner()), { writable: null }) }));
      return (got.files || []).map((file, i) => ({ file, ref: got.ids && got.ids[i] ? { id: got.ids[i], name: file.name, size: file.size } : undefined })); // a File Manager from before kit 2
    }
    // save: into the file it came from. what: text, bytes, a Blob, or { size, pieces } for something made piece by piece:
    // pieces gives an iterable of Uint8Arrays (a function, so that it can be asked again), size is their exact sum.
    // o: { onProgress(fraction), signal, empty: true (it is meant to be empty), auto: true (the program saves by itself, nobody
    // pressed Save), ask }. { ok, ref (its new version), kept }.
    // Changed elsewhere meanwhile: the person is asked, Keep both first (kept: true, and ref is the new file beside it).
    // Pressed again before the first save has come back (a slow line): the second waits for it and goes on from what it saved. The two
    // are one person's, so nobody is asked about "another device".
    async _fileSave(ref, what, o) {
      if (!ref || !ref.id) return { ok: false, kind: "gone", why: W.fileGone };
      const all = this._saves || (this._saves = new Map()), first = all.get(ref.id), mine = { base: ref.version || "" };
      mine.job = (async () => {
        const r = first && first.base === mine.base ? await first.job.catch(() => null) : null;
        return this._fileSaveOne(r && r.ok ? r.ref : ref, what, o);
      })();
      all.set(ref.id, mine);
      try { return await mine.job; } finally { if (all.get(ref.id) === mine) all.delete(ref.id); }
    }
    async _fileSaveOne(ref, what, o) {
      o = o || {};
      await this.start();
      this._work(1);
      try {
        const now = await this._fileInfo(ref.id), base = ref.version || "";
        if (!now.ok && now.kind !== "gone") return now;
        let at = now.ok ? now.ref : ref, conflict = "replace", over = base || at.version, r = null;
        if (now.ok && at.writable === false) return { ok: false, kind: "no-right", why: W.noRight };
        if (!now.ok || (base && at.version !== base)) r = { kind: "changed", data: now.ok ? { version: at.version, modified: at.mtime, size: at.size } : { gone: true } };
        for (let round = 0; round < 12; round++) {
          if (r && r.kind === "changed") {
            const gone = !!r.data.gone, say = await this._ask(o, gone ? "gone" : "changed", at.name, r.data);
            if (say !== "keep" && say !== "replace") {
              if (r.uid) this.R.call("files", "upload?uid=" + r.uid, { method: "DELETE", timeout: 10000 });
              if (say === "theirs") { const t = await this._fileInfo(at.id); return t.ok ? { ok: false, kind: "theirs", ref: t.ref, why: "" } : t; }
              return { ok: false, kind: "cancelled", why: "" };
            }
            conflict = say; over = say === "replace" && !gone ? r.data.version : "";
            if (r.final) r = await this._fileFinish(r.uid, conflict, over);
            else r = await this._upload(at.parent, at.name, what, Object.assign({}, o, { conflict, base: over }));
          } else r = await this._upload(at.parent, at.name, what, Object.assign({}, o, { conflict, base: over }));
          if (r.ok) return this._fileSaved(r.item, conflict === "keep");
          if (r.kind !== "changed") return r;
        }
        return { ok: false, kind: "refused", why: W.fileChanged };
      } finally { this._work(-1); }
    }
    _fileSaved(item, kept) {
      this._set({ savedAt: Date.now(), problem: "" });
      this._recent(item.id, item.name);
      return { ok: true, ref: refOf({ item, writable: true }, !!this._owner()), kept: !!kept, why: "" };
    }
    // saveAs: the person chooses a folder and a name (the File Manager's Save as), then it is saved there. o.name: the name
    // offered; o.fixed: the person typed it already. Nobody signed in: a guest is made first, so there is a place to save.
    async _fileSaveAs(what, o) {
      o = o || {};
      await this.start();
      if (!this._reach) await this._check();
      if (!this._reach) return { ok: false, kind: "off", why: sentence(this.state.why) || W.off };
      if (!this._owner() && !(await this._guest()).ok) { this._set({ signIn: true }); return { ok: false, kind: "no-right", why: W.signIn }; }
      let at;
      try { at = await root.WindowKit.pick(this.fileManager, { app: this.app, host: this.name || document.title, save: { name: o.name || W.untitled, fixed: !!o.fixed } }); }
      catch (e) { return { ok: false, kind: "refused", why: sentence((e && e.message) || e) }; }
      if (!at) return { ok: false, kind: "cancelled", why: "" };
      return this._fileCreate({ folder: at.folderId, name: at.name }, what, Object.assign({}, o, { conflict: at.replace ? "replace" : "ask" })); // (one may appear there while the person chooses)
    }
    // create: a new file in a folder the program knows (an id, "root", or what list() gave as folder), under the name at.name.
    // o.conflict, when a file of that name is there: "ask" (the usual question), "keep" (beside it, as "name (2)") or "replace".
    // kept: it did get another name; ref has it.
    async _fileCreate(at, what, o) {
      o = o || {};
      const to = (at && at.folder && at.folder.id) || (at && at.folder) || "root", name = String((at && at.name) || "").trim(), why = badFile(name);
      if (why) return { ok: false, kind: "bad-name", why };
      await this.start();
      this._work(1);
      try {
        let conflict = o.conflict === "keep" || o.conflict === "replace" ? o.conflict : "ask", r = await this._upload(to, name, what, Object.assign({}, o, { conflict, base: "" }));
        if (r.kind === "exists") {
          conflict = await this._ask(o, "exists", name, r.data || {});
          if (conflict !== "keep" && conflict !== "replace") { if (r.uid) this.R.call("files", "upload?uid=" + r.uid, { method: "DELETE", timeout: 10000 }); return { ok: false, kind: "cancelled", why: "" }; }
          r = r.final ? await this._fileFinish(r.uid, conflict, "") : await this._upload(to, name, what, Object.assign({}, o, { conflict, base: "" }));
        }
        return r.ok ? this._fileSaved(r.item, conflict === "keep" && r.item.name !== name) : r;
      } finally { this._work(-1); }
    }
    async _fileRename(ref, name) {
      await this.start();
      const why = badFile(String(name || "").trim());
      if (why) return { ok: false, kind: "bad-name", why };
      const r = await this.R.call("files", "rename", { method: "POST", json: { id: ref.id, name: String(name).trim() }, timeout: 30000 });
      if (!r.ok) return r.kind === "exists" ? { ok: false, kind: "exists", why: W.nameTaken(String(name).trim()) } : this._fileFail(r);
      return { ok: true, ref: refOf({ item: r.data.item, writable: true }, !!this._owner()), why: "" };
    }
    // many: how are these files now? (ids or numbers, "482f"; files or folders; any number of them.) One answer for each, in their order:
    // { asked, ref, moved } or { asked, ref: null, gone }. ref.version is another one when it was changed; a folder's when anything in it was.
    async _fileMany(ids) {
      await this.start();
      const out = [], all = Array.from(ids || [], (x) => String((x && (x.num || x.id)) || x || "")).filter(Boolean);
      for (let i = 0; i < all.length; i += 150) {
        const r = await this.R.call("files", "items?ids=" + all.slice(i, i + 150).map(q).join(","), { timeout: 30000 });
        if (!r.ok || !r.data || !Array.isArray(r.data.items)) return this._fileFail(r);
        for (const x of r.data.items) out.push({ asked: x.asked, ref: x.item ? Object.assign(refOf({ item: x.item }, !!this._owner()), { dir: !!x.item.dir }) : null, moved: !!x.moved, gone: x.gone || null });
      }
      return { ok: true, files: out };
    }
    async _fileList(folder) {
      await this.start();
      const r = await this.R.call("files", folder && folder.path ? "list?path=" + q(folder.path) : "list?folder=" + q(folder || "root"), { timeout: 30000 });
      if (!r.ok) return this._fileFail(r);
      for (const i of [r.data.folder, ...(r.data.items || [])]) if (i) i.num = i.no || ""; // the number everybody sees, named as in a ref
      return { ok: true, folder: r.data.folder, items: r.data.items || [], writable: r.data.writable !== false };
    }
    // ---- for a program that shows the cloud as a drive (a computer in a game) ----
    // find: files and folders whose path has all the words; o.in: only below that folder
    async _fileFind(words, o) {
      await this.start();
      const r = await this.R.call("files", "search?q=" + q(words) + (o && o.in ? "&in=" + q(o.in.id || o.in) : ""), { timeout: 30000, signal: o && o.signal });
      if (!r.ok) return this._fileFail(r);
      return { ok: true, more: !!r.data.more, items: (r.data.items || []).map((i) => Object.assign(i, { num: i.no || "" })) };
    }
    // link: an address for <audio>, <video>, <img>, which cannot send who is asking. It plays from any place in the file and works 4 hours,
    // for what this person may see at that moment. Never keep it: ask again. o.download: the browser saves it instead of showing it.
    async _fileLink(ref, o) {
      await this.start();
      const r = await this.R.call("files", "ticket", { method: "POST", json: { ids: [(ref && ref.id) || ref], inline: !(o && o.download) }, timeout: 15000 });
      if (!r.ok) return this._fileFail(r);
      return { ok: true, url: this.R.url("files", r.data.url), name: r.data.name || "", until: Number(r.data.expires) || Date.now() + 4 * 3600000 };
    }
    // small: a small picture of a picture, a film or a PDF, made by the PC: { ok, blob }, blob null when it can make none. size: 128, 256, 512, 1024, 2048
    async _fileSmall(ref, size, o) {
      await this.start();
      let res, blob = null;
      try { res = await this.R.fetch("files", `thumb/${q((ref && ref.id) || ref)}?s=${size || 256}`, { timeout: 60000, signal: o && o.signal }); if (res.status === 200) blob = await res.blob(); }
      catch (e) { return o && o.signal && o.signal.aborted ? { ok: false, kind: "stopped", why: "" } : this._fileFail({ status: 0, net: true, why: e.message }); }
      if (!res.ok) { const j = await res.json().catch(() => null); return this._fileFail({ status: res.status, kind: (j && j.kind) || "", why: (j && j.why) || "" }); }
      return { ok: true, blob };
    }
    // folder: "Motherboard Map/Music" in this person's own files (or below the folder at): it is made where it is missing
    async _fileFolder(path, at) {
      await this.start();
      const r = await this.R.call("files", "mkdir", { method: "POST", json: { parent: (at && at.id) || at || "root", path: String(path) }, timeout: 30000 });
      return r.ok ? { ok: true, folder: Object.assign(r.data.item, { num: r.data.item.no || "" }) } : this._fileFail(r);
    }
    // copy: files and folders into another folder, on the PC itself: nothing travels, however big. A name that is taken there: beside it, as "name (2)".
    async _fileCopy(refs, to, o) {
      await this.start();
      const ids = (Array.isArray(refs) ? refs : [refs]).map((x) => (x && x.id) || x), say = o && o.onProgress;
      let end = null, buf = "";
      try {
        const res = await this.R.fetch("files", "copy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, to: (to && to.id) || to || "root", conflict: "keep" }), signal: o && o.signal });
        if (!res.ok) { const j = await res.json().catch(() => null); return this._fileFail({ status: res.status, kind: (j && j.kind) || "", why: (j && j.why) || "" }); }
        const rd = res.body.getReader(), dec = new TextDecoder();
        for (;;) {
          const { value, done } = await rd.read();
          if (value) buf += dec.decode(value, { stream: true });
          const lines = buf.split("\n"); buf = lines.pop();
          for (const l of lines) { if (!l) continue; const m = JSON.parse(l); if (m.type === "done") end = m; else if (say && m.total) say(m.bytes / m.total); }
          if (done) break;
        }
      } catch (e) { return o && o.signal && o.signal.aborted ? { ok: false, kind: "stopped", why: "" } : this._fileFail({ status: 0, net: true, why: e.message }); }
      if (!end) return { ok: false, kind: "off", status: 0, why: W.off };
      const bad = end.results.find((x) => !x.ok);
      return { ok: !bad, kind: bad ? bad.kind || "refused" : "", why: bad ? sentence(bad.error) : "", files: end.results.map((x) => ({ from: x.id, ok: !!x.ok, id: x.new_id || "", name: x.new_name || x.name, why: x.error || "" })) };
    }
    async _fileFinish(uid, conflict, base) {
      const r = await this.R.call("files", "upload/finish?" + new URLSearchParams(Object.assign({ uid, conflict }, base ? { base } : {})), { method: "POST", json: {}, timeout: 60000 });
      if (r.ok && r.data && r.data.item) return { ok: true, item: r.data.item };
      if (r.status === 409 && (r.kind === "changed" || r.kind === "exists")) return { ok: false, kind: r.kind, data: r.data || {}, uid, final: true };
      return this._fileFail(r);
    }
    // number: a file's lasting number ("482f", the one Jon sees; "n12" while it has none yet): it stays when the file is renamed, moved, or replaced by a newer version, and can be
    // used wherever an id is taken for reading. Keep this, not the id, to know a file again.
    async _fileNumber(ref) {
      await this.start();
      const r = await this.R.call("files", `item/${q((ref && (ref.num || ref.id)) || ref)}?num=1`, { timeout: 15000 });
      return r.ok ? { ok: true, num: r.data.num || "", ref: refOf(r.data, !!this._owner()) } : this._fileFail(r);
    }
    // notes: small things this program keeps about a file, out of everybody's sight, that go along when the file is renamed,
    // moved, or copied inside the cloud. ref: a ref, an id or a number. o.mine: this person's own about the file (anybody
    // may have those); without it they belong to the file (written by who may change it, read by who may see it).
    _notePath(ref, key, o) { return `note/${q((ref && (ref.num || ref.id)) || ref)}/${this.app}${key ? "/" + q(key) : ""}${o && o.mine ? "?mine=1" : ""}`; }
    async _noteList(ref, o) {
      await this.start();
      const r = await this.R.call("files", this._notePath(ref, "", o), { timeout: 15000 });
      return r.ok ? { ok: true, num: r.data.num || "", notes: r.data.notes || [] } : this._fileFail(r);
    }
    async _noteGet(ref, key, o) { // { ok, data: ArrayBuffer } or, with o.json, { ok, value }; none yet: ok with null
      await this.start();
      let res, body;
      const kept = await this._noteKept(this._notePath(ref, key, o)); // not on the PC yet: this one is the newest
      if (kept) {
        body = await new Response(kept.value).arrayBuffer();
        if (!o || !o.json) return { ok: true, data: body };
        try { return { ok: true, value: JSON.parse(dec.decode(body)) }; } catch (e) { return { ok: true, value: null }; }
      }
      try { res = await this.R.fetch("files", this._notePath(ref, key, o), { cache: "no-store", timeout: 30000 }); body = await res.arrayBuffer(); }
      catch (e) { this._down(""); return { ok: false, kind: "off", why: W.off }; }
      if (!res.ok) {
        let j = null; try { j = JSON.parse(dec.decode(body)); } catch (e) {}
        if (res.status === 404 && j && j.kind === "none") return { ok: true, data: null, value: null };
        return this._fileFail({ status: res.status, kind: (j && j.kind) || "", why: (j && j.why) || "" });
      }
      if (!o || !o.json) return { ok: true, data: body };
      try { return { ok: true, value: JSON.parse(dec.decode(body)) }; } catch (e) { return { ok: true, value: null }; }
    }
    async _noteSet(ref, key, data, o) { // data: text, bytes, a Blob; anything else is kept as JSON. Up to 8 MB
      const me = this._owner(), path = this._notePath(ref, key, o), body = new Blob([savable(data) ? data : JSON.stringify(data)]);
      // in this browser first, for this person: with the PC away it waits here and goes up by itself
      const rec = { key: this._vkey(me, "\u{1}" + path), app: this.app, owner: me, name: "\u{1}" + path, note: path, value: body, at: this._now(), kept: true };
      const here = me ? await this._dev.open().then(() => this._dev.put("values", rec)).then(() => true, () => false) : false;
      await this.start();
      if (me && this._owner() !== me) return here ? { ok: true, where: "device", num: "", size: body.size, why: W.others } : { ok: false, kind: "off", why: W.off };
      const r = await this._pushNote(rec);
      if (r.kind === "saved") return { ok: true, where: "cloud", num: r.data.num, size: r.data.size };
      if (r.kind === "later" && here) { await this._count(); this._later(); return { ok: true, where: "device", num: "", size: body.size, why: W.off }; }
      return r.fail;
    }
    async _pushNote(rec) { // up it goes; the PC refuses it (the file is gone, no right): it does not wait for ever
      const r = await this.R.call("files", rec.note, { method: "PUT", body: rec.value, timeout: 60000 });
      const later = !r.ok && isLater(r), gone = async () => { const now = await soft(this._dev.get("values", rec.key), null); if (now && now.at === rec.at) await soft(this._dev.remove("values", rec.key)); };
      if (later) { this._down(r.why); return { kind: "later", why: r.why || "", fail: this._fileFail(r) }; }
      await gone();
      return r.ok ? { kind: "saved", data: r.data || {} } : { kind: "refused", why: r.why || "", fail: this._fileFail(r) };
    }
    _noteKept(path) { return soft(this._dev.get("values", this._vkey(this._owner(), "\u{1}" + path)), null); }
    async _noteRemove(ref, key, o) {
      await this.start();
      const path = this._notePath(ref, key, o);
      await soft(this._dev.remove("values", this._vkey(this._owner(), "\u{1}" + path)));
      const r = await this.R.call("files", path, { method: "DELETE", timeout: 15000 });
      return r.ok ? { ok: true } : this._fileFail(r);
    }
    // _upload: the bytes into the folder `to` as `name`: in one request up to 16 MB, else 8 MB at a time. A connection that
    // breaks is asked about and goes on from the byte the PC has. With the PC away a small save says so after some seconds;
    // one that is under way keeps trying for two minutes.
    async _upload(to, name, what, o) {
      const src = await sourceOf(what), total = src.size, one = total <= F_SINGLE ? total : F_PIECE, uid = uid24();
      const len = (p) => (isBlob(p) ? p.size : p.byteLength), stop = () => !!(o.signal && o.signal.aborted);
      let offset = 0, piece = await src.take(one), have = 0, since = 0, wait = 500; // have: how much of this piece the PC has
      const halt = () => { this.R.call("files", "upload?uid=" + uid, { method: "DELETE", timeout: 10000 }); return { ok: false, kind: "stopped", why: "" }; };
      const next = async () => { offset += len(piece); have = 0; if (o.onProgress) o.onProgress(total ? offset / total : 1); piece = await src.take(Math.min(one, total - offset)); };
      const got = async (n) => { // the PC has n bytes: what is still to send
        if (n < offset || n > offset + len(piece)) return false;
        have = n - offset;
        if (have === len(piece) && offset + have < total) await next();
        return true;
      };
      for (;;) {
        if (stop()) return halt();
        const p = { uid, to, path: name, offset: offset + have, total, mtime: o.mtime || Date.now() };
        if (o.conflict) p.conflict = o.conflict;
        if (o.base) p.base = o.base;
        if (o.empty) p.empty = 1;
        if (o.auto) p.auto = 1; // saved by itself: of a run of these only one in ten minutes is kept as an earlier version
        const body = have ? (isBlob(piece) ? piece.slice(have) : piece.subarray(have)) : piece;
        const r = await this._piece("upload?" + new URLSearchParams(p), new Blob([body]), uid, total, o);
        const d = r.data || {};
        if (r.ok && d.done && o.onProgress) o.onProgress(1);
        if (r.ok && d.done) return d.item ? { ok: true, item: d.item } : { ok: false, kind: "refused", why: W.notInCloud };
        if (r.ok && d.received != null) { since = 0; wait = 500; if (await got(d.received)) continue; return { ok: false, kind: "refused", why: W.lost }; }
        if (stop()) return halt();
        if (r.status === 409 && (r.kind === "changed" || r.kind === "exists")) return { ok: false, kind: r.kind, data: d, uid, final: !!d.final };
        if (r.status === 409 && d.received != null) { if (await got(d.received)) continue; return { ok: false, kind: "refused", why: W.lost }; }
        if (!isLater(r)) return this._fileFail(r);
        const t = Date.now();
        since = since || t;
        if (t - since > (offset + have ? 120000 : 5000)) return this._fileFail(Object.assign({}, r, { status: 0 }));
        await new Promise((res) => setTimeout(res, wait));
        wait = Math.min(8000, wait * 2);
        const s = await this.R.call("files", "upload?uid=" + uid, { timeout: 5000 });
        if (s.ok && s.data) { if (s.data.done) return { ok: true, item: s.data.item }; if (!(await got(s.data.received || 0))) return { ok: false, kind: "refused", why: W.lost }; }
        else if (s.status === 404) { if (offset) return { ok: false, kind: "refused", why: W.lost }; have = 0; }
      }
    }
    // _piece: one request with bytes, and beside it, every 4 s, the question how many of them are there: that is the progress, and it
    // finds a dead connection (a phone that was in a tunnel is never told: nothing moves, for minutes). The PC answers and has no
    // byte more for 12 s: over, the caller goes on from where it is. The PC does not answer: no signal, so it waits.
    async _piece(path, body, uid, total, o) {
      const ac = new AbortController(), stop = () => ac.abort();
      if (o.signal) { if (o.signal.aborted) stop(); else o.signal.addEventListener("abort", stop); }
      let had = -1, at = Date.now(), dead = false, done = null, busy = false;
      const timer = setInterval(async () => {
        if (busy) return;
        busy = true;
        const s = await this.R.call("files", "upload?look=1&uid=" + uid, { timeout: 20000 });
        busy = false;
        if (s.ok && s.data && s.data.done) { done = s; return stop(); }
        const n = s.ok && s.data ? s.data.received || 0 : s.status === 404 ? 0 : -1;
        if (n < 0) at = Date.now();
        else if (n !== had) { had = n; at = Date.now(); if (n && total && o.onProgress) o.onProgress(Math.min(1, n / total)); }
        else if (Date.now() - at > 12000) { dead = true; stop(); }
      }, 4000);
      try {
        const r = await this.R.call("files", path, { method: "PUT", body, timeout: 1800000, signal: ac.signal });
        return done || (dead && !r.ok ? { ok: false, status: 0, kind: "off", why: W.off } : r);
      } finally { clearInterval(timer); if (o.signal) o.signal.removeEventListener("abort", stop); }
    }
    // _ask: the one question every program asks: what: "changed", "gone" or "exists". "keep", "replace", "theirs" or null.
    _ask(o, what, name, d) {
      if (o.ask) return Promise.resolve(o.ask(what, { name, modified: d.modified || 0, size: d.size || 0, version: d.version || "" }));
      const A = W.ask[what], when = d.modified ? whenText(d.modified) : "";
      return askBox(A.title(name), A.text(when), A.rows(name));
    }

    // ---- data: small values that follow the person (settings, places) ----
    _vkey(owner, key) { return this.app + SEP + owner + SEP + key; }
    _vjob(key, fn) { // one at a time per key, in the order asked
      const job = (this._vjobs.get(key) || Promise.resolve()).then(fn).catch((e) => { console.error("cloud-kit:", e); return { ok: false, where: "", why: String((e && e.message) || e) }; });
      this._vjobs.set(key, job);
      job.then(() => { if (this._vjobs.get(key) === job) this._vjobs.delete(key); });
      return job;
    }
    _now() { return (this._at = Math.max(Date.now(), (this._at || 0) + 0.01)); } // never twice the same: two writes in one millisecond keep their order
    // get: the value, or null. The cloud's when it answers; this browser's when it is off or holds a newer one.
    async _dataGet(key) {
      await this.start();
      if (!KEY.test(key)) return null;
      await (this._vjobs.get(key) || Promise.resolve());
      const me = this._owner(), k = this._vkey(me, key), rec = await soft(this._dev.get("values", k), null);
      if (rec && rec.kept) return rec.value;
      if (me && this._reach) {
        const r = await this.R.call("files", `app/${this.app}/data/${q(key)}`, { timeout: 15000 });
        if (this._owner() !== me) return null; // somebody else is here by now: it was not for them
        if (r.ok && r.data) {
          const value = r.data.value === undefined ? null : r.data.value;
          await soft(this._dev.put("values", { key: k, app: this.app, owner: me, name: key, value, version: r.data.version || "", at: r.data.modified || 0, kept: false }));
          return value;
        }
        if (isLater(r)) this._down(r.why);
      }
      return rec ? rec.value : null;
    }
    // set: { ok, where }. Whose it is, is decided now, at the call, and it is in this browser before anything is asked of the PC.
    // Nobody signed in: it stays in this browser (a setting never makes a guest) and goes up when someone signs in who has none
    // yet. The cloud off: kept here, sent when it is back.
    _dataSet(key, value, whose, at, how) {
      if (!KEY.test(key) || key === "last" || key === "recent") return Promise.resolve({ ok: false, where: "", why: W.badKey });
      const me = whose === undefined ? this._owner() : whose, k = this._vkey(me, key);
      const rec = Object.assign({ key: k, app: this.app, owner: me, name: key, value: value === undefined ? null : value, version: "", at: at || this._now(), kept: true }, how || {});
      const first = this._dev.open().then(async () => {
        const old = await soft(this._dev.get("values", k), null);
        if (old && old.at > rec.at && at === undefined) rec.at = this._now(); // (the PC's clock is ahead: this one is the newer all the same)
        if (rec.auto && old && old.kept && !old.auto) return;
        rec.version = old ? old.version || "" : "";
        await this._dev.put("values", rec);
        if (!me && this._heir) await this._claim(this._heir);
      }).then(() => true, () => { this._refused(); return false; });
      return this._vjob(key, async () => {
        const here = await first;
        await this.start();
        const now = await soft(this._dev.get("values", k), null);
        if (now && now.kept && now.at > rec.at) return { ok: true, where: "device", why: "" }; // a newer one follows: that one goes up
        if (now && now.at === rec.at) rec.version = now.version || rec.version;
        let why = "";
        if (me && this._reach && this._owner() === me) {
          if (now && !now.kept) rec.version = now.version || ""; // (the one before went up meanwhile)
          const r = await this._pushValue(rec, me);
          this._tell("data", key);
          if (r.kind === "saved") return { ok: true, where: "cloud", why: "" };
          why = r.why || "";
        } else this._tell("data", key);
        if (me) { await this._count(); this._later(); }
        return here ? { ok: true, where: "device", why } : { ok: false, where: "", why: why || this.state.why || W.notSaved };
      });
    }
    // update: read, change, write, as one step: fn(old) gives the new value. Another device wrote in between: again.
    _dataUpdate(key, fn) {
      if (!KEY.test(key)) return Promise.resolve({ ok: false, where: "", why: W.badKey });
      const me = this._owner(), k = this._vkey(me, key);
      return this._vjob(key, async () => {
        await this.start();
        let rec = await soft(this._dev.get("values", k), null);
        if (me && this._reach && this._owner() === me && !(rec && rec.kept)) {
          let r = await this.R.call("files", `app/${this.app}/data/${q(key)}`, { timeout: 15000 });
          for (let i = 0; i < 5 && r.ok && r.data && this._owner() === me; i++) {
            const value = fn(r.data.value === undefined ? null : r.data.value), version = r.data.version || "";
            const p = await this.R.call("files", `app/${this.app}/data/${q(key)}?base=${q(version)}`, { method: "PUT", json: value === undefined ? null : value, timeout: 20000 });
            if (p.ok && p.data) {
              await soft(this._dev.put("values", { key: k, app: this.app, owner: me, name: key, value, version: p.data.version || "", at: this._now(), kept: false }));
              this._tell("data", key);
              return { ok: true, where: "cloud", value, why: "" };
            }
            if (p.status !== 409) { r = p; break; }
            r = { ok: true, data: p.data }; // the clash answer carries the cloud's value and version
          }
          if (!r.ok && isLater(r)) this._down(r.why);
        }
        const value = fn(rec ? rec.value : null);
        rec = { key: k, app: this.app, owner: me, name: key, value: value === undefined ? null : value, version: rec ? rec.version : "", at: this._now(), kept: true };
        const here = await this._dev.put("values", rec).then(() => true, () => { this._refused(); return false; });
        if (!me && this._heir) await this._claim(this._heir);
        this._tell("data", key);
        if (me) { await this._count(); this._later(); }
        return here ? { ok: true, where: "device", value, why: "" } : { ok: false, where: "", value, why: W.notSaved };
      });
    }
    // _pushValue: a value goes up, into the space of `me`. Somebody (another device, or this person before they signed in here) has
    // another one there: put together when the program said how (joins), else the newest one stands and the other is kept beside it as
    // "<key>.before" ({ value, at }). A guest's never pushes away what the person has. Nothing is thrown away.
    async _pushValue(rec, me) {
      const path = `app/${this.app}/data/${q(rec.name)}`, mine = this._vkey(me, rec.name), guest = !rec.owner || !!rec.guest;
      const join = this._joins[rec.name] || this._joins[Object.keys(this._joins).find((k) => k.endsWith("*") && rec.name.startsWith(k.slice(0, -1)))];
      let value = rec.value, base = guest ? "" : rec.version || "", beside = null, r = null, was = 0;
      for (let i = 0; i < 6; i++) {
        if (this._owner() !== me) return { kind: "other", why: W.others };
        r = await this.R.call("files", `${path}?base=${q(base)}`, { method: "PUT", json: value, timeout: 20000 });
        if (r.ok || r.status !== 409 || !r.data) break;
        const theirs = r.data.value === undefined ? null : r.data.value, there = { ok: true, data: { version: r.data.version || "", modified: r.data.modified || 0 } };
        base = there.data.version;
        if (alike(theirs, value)) { r = there; break; }
        if (theirs === null) continue;
        was = there.data.modified;
        if (rec.auto) { value = theirs; r = there; break; } // nobody chose it
        if (join) {
          let both = theirs;
          try { both = join(value, theirs); } catch (e) { console.error("cloud-kit:", e); }
          value = both === undefined ? null : both;
          if (alike(theirs, value)) { r = there; break; }
        } else if (guest || was > rec.at || (rec.young && typeof theirs === "object")) { beside = { value, at: rec.at }; value = theirs; r = there; break; }
        else beside = { value: theirs, at: was };
      }
      if (!r.ok || !r.data) return this._verdict(r);
      if (beside && beside.value !== null && !rec.name.endsWith(BEFORE) && this._owner() === me) {
        const b = await this.R.call("files", `app/${this.app}/data/${q(rec.name.slice(0, 64 - BEFORE.length) + BEFORE)}`, { method: "PUT", json: beside, timeout: 20000 });
        if (!b.ok && isLater(b)) return this._verdict(b); // (it stays kept here until the other one is safe too)
      }
      const version = r.data.version || "", now = await soft(this._dev.get("values", mine), null), changed = !alike(value, rec.value);
      if (!now || !now.kept || now.at === rec.at || (guest && now.at <= rec.at)) await soft(this._dev.put("values", { key: mine, app: this.app, owner: me, name: rec.name, value, version, at: changed ? r.data.modified || rec.at : rec.at, kept: false }));
      if (guest) { const g = await soft(this._dev.get("values", rec.key), null); if (g && g.at <= rec.at) await soft(this._dev.remove("values", rec.key)); }
      this._mineUp(rec, me, value, version, changed);
      if (guest || changed) this._emit("data", rec.name);
      return { kind: "saved", value };
    }

    // ---- mine and here: small values at once (localStorage), for the person who is here ----
    // mine: at once in this browser, then on the PC like data, by itself. here: for this person on this device only (volume, size).
    // What nobody signed in chose becomes the person's who signs in, when they have none yet.
    _lsName(owner, key, here) { return (here ? "ck-here:" : "ck:") + this.app + ":" + (owner || "nobody") + ":" + key; }
    _ls(owner, key, here) { try { const v = JSON.parse(root.localStorage.getItem(this._lsName(owner, key, here))); return v && typeof v === "object" && "v" in v ? v : null; } catch (e) { return null; } }
    _lsPut(owner, key, rec, here) { try { root.localStorage.setItem(this._lsName(owner, key, here), JSON.stringify(rec)); return true; } catch (e) { return false; } }
    _lsDrop(owner, key, here) { try { root.localStorage.removeItem(this._lsName(owner, key, here)); } catch (e) {} }
    _lsKeys(owner) {
      const pre = this._lsName(owner, ""), out = [];
      try { for (let i = 0; i < root.localStorage.length; i++) { const k = root.localStorage.key(i); if (k.startsWith(pre)) out.push(k.slice(pre.length)); } } catch (e) {}
      return out.filter((k) => KEY.test(k) && (this._ls(owner, k) || { v: null }).v !== null);
    }
    _lsKept(owner) { // what is not on the PC yet, as far as the quick copy knows
      const pre = this._lsName(owner, ""), out = [];
      try { for (let i = 0; i < root.localStorage.length; i++) { const k = root.localStorage.key(i); if (k.startsWith(pre)) out.push(k.slice(pre.length)); } } catch (e) {}
      return out.map((k) => [k, this._ls(owner, k)]).filter(([k, x]) => KEY.test(k) && x && !x.up).map(([k, x]) => Object.assign({ key: this._vkey(owner, k) + (x.g ? SEP + "guest" : ""), app: this.app, owner, name: k, value: x.v, version: x.ver || "", at: x.at || 1, kept: true }, x.g ? { guest: true } : {}, x.a ? { auto: true } : {}, x.y ? { young: true } : {}));
    }
    _lsHeard(e) { // another tab of this browser wrote one
      const pre = this._lsName(this._owner(), "");
      if (!e.key || !e.key.startsWith(pre)) return;
      const key = e.key.slice(pre.length), was = this._parse(e.oldValue), now = this._parse(e.newValue);
      if (!alike(was, now)) this._emit("mine", { key, value: now });
    }
    _parse(s) { try { const x = JSON.parse(s); return x && x.v !== undefined ? x.v : null; } catch (e) { return null; } }
    _mineGet(key, normal) {
      this._mineUsed = true;
      const x = this._ls(this._owner(), key);
      return x && x.v !== null ? x.v : normal === undefined ? null : normal;
    }
    // auto: the program wrote it by itself (random colours at the start): no choice. It is older than anything a person chose, here or on
    // the PC, and never takes its place. young: a whole object that is set before this browser has ever had the PC's answer for this person
    // (one tap on a new phone in its first second): what is on the PC knows more, so it stays, and this one is kept beside it.
    _seenKey(me) { return "ck-seen:" + this.app + ":" + me; }
    _isYoung(me, value, old) {
      if (!me || !value || typeof value !== "object") return false;
      if (old && old.y && !old.up) return true;
      try { return !root.localStorage.getItem(this._seenKey(me)); } catch (e) { return false; }
    }
    _mineSet(key, value, o) { // true: it is in this browser. The PC gets it a second after the last change. o: { at, auto }
      this._mineUsed = true;
      if (!KEY.test(key) || key === "last" || key === "recent") { console.error("cloud-kit: " + W.badKey + " (" + key + ")"); return false; }
      const auto = !!(o && o.auto), me = this._owner(), old = this._ls(me, key), rec = { v: value === undefined ? null : value, at: (o && o.at) || (auto ? 1 : this._now()), ver: old ? old.ver || "" : "" };
      if (auto && old && !old.a) return true; // somebody chose already
      if (old && alike(old.v, rec.v) && (auto || !old.a)) return true;
      if (auto) rec.a = 1; else if (this._isYoung(me, rec.v, old)) rec.y = 1;
      if (JSON.stringify(rec.v).length > MINE_MOST) { console.error(`cloud-kit: mine.set("${key}"): more than ${MINE_MOST / 1000} KB; use cloud.data or a document`); return false; }
      const here = this._lsPut(me, key, rec);
      if (!here) this._refused();
      this._mineSoon = this._mineSoon || new Map();
      const id = me + SEP + key, was = this._mineSoon.get(id);
      if (was) clearTimeout(was.timer);
      const go = () => { this._mineSoon.delete(id); return this._dataSet(key, rec.v, me, rec.at, { auto: auto || undefined, young: rec.y ? true : undefined }); };
      this._mineSoon.set(id, { go, timer: setTimeout(go, 1000) });
      return here;
    }
    _mineFlush() { const all = Array.from((this._mineSoon || new Map()).values()); for (const x of all) clearTimeout(x.timer); return Promise.all(all.map((x) => x.go())); }
    _mineUp(rec, me, value, version, changed) { // the PC has it: the quick copy learns so
      const x = this._ls(me, rec.name), g = rec.owner ? null : this._ls("", rec.name);
      if (!x && !g) return; // (a value of cloud.data: no quick copy)
      if (!x || x.up || x.at <= rec.at) {
        this._lsPut(me, rec.name, Object.assign({ v: value, at: rec.at, ver: version, up: true }, rec.auto && !changed ? { a: 1 } : {}));
        if (changed || !x) this._emit("mine", { key: rec.name, value });
      }
      if (g && g.at <= rec.at) this._lsDrop("", rec.name);
    }
    async _minePull() { // what this person's other devices wrote
      const me = this._owner();
      if (!this._mineUsed || !me || !this._reach) return;
      this._pulledAt = Date.now();
      const r = await this.R.call("files", `app/${this.app}/data?values=1`, { timeout: 30000 });
      if (this._owner() !== me) return;
      if (!r.ok || !r.data || !Array.isArray(r.data.keys)) { if (isLater(r)) this._down(r.why); return; }
      try { root.localStorage.setItem(this._seenKey(me), "1"); } catch (e) {} // this browser has had the PC's answer for them
      const there = new Set();
      for (const k of r.data.keys) {
        there.add(k.key);
        const x = this._ls(me, k.key);
        if (k.key.endsWith(BEFORE) || (x && !x.up) || (x && k.version && x.ver === k.version) || k.size > MINE_MOST) continue; // (not up yet: _sync settles it)
        let value = k.value, version = k.version || "";
        if (value === undefined) { // big ones, or files before 3.13
          if (x && k.modified <= x.at) continue;
          const v = await this.R.call("files", `app/${this.app}/data/${q(k.key)}`, { timeout: 15000 });
          if (this._owner() !== me) return;
          if (!v.ok || !v.data) continue;
          value = v.data.value === undefined ? null : v.data.value; version = v.data.version || "";
        }
        const now = this._ls(me, k.key);
        if (now && !now.up) continue; // changed here meanwhile
        this._lsPut(me, k.key, { v: value, at: k.modified || 1, ver: version, up: true });
        if (!now || !alike(now.v, value)) this._emit("mine", { key: k.key, value });
      }
      for (const key of this._lsKeys(me)) { const x = this._ls(me, key); if (x && x.up && !there.has(key)) { this._lsDrop(me, key); this._emit("mine", { key, value: null }); } }
    }
    _hereGet(key, normal) {
      const me = this._owner();
      let x = this._ls(me, key, true);
      if (!x && me && (x = this._ls("", key, true))) { this._lsPut(me, key, x, true); this._lsDrop("", key, true); } // chosen here before they signed in
      return x && x.v !== null ? x.v : normal === undefined ? null : normal;
    }
    _hereSet(key, value) {
      if (!KEY.test(key)) { console.error("cloud-kit: " + W.badKey + " (" + key + ")"); return false; }
      return this._lsPut(this._owner(), key, { v: value === undefined ? null : value, at: Date.now() }, true);
    }
    // take: what a program kept in localStorage for everybody becomes the person's who is here when the new version opens for the
    // first time. from: { "old-name": "new-key" or { key, parse, here } }, or a function (old name) => one of these or nothing.
    // The old copy stays until the PC has the new one. A person who has a value of their own keeps it (the old one: "<key>.before").
    _mineTake(from) {
      this._mineUsed = true;
      const book = "ck-took:" + this.app, me = this._owner(), took = [];
      let done = {}, names = [];
      try { done = JSON.parse(root.localStorage.getItem(book)) || {}; } catch (e) {}
      try { for (let i = 0; i < root.localStorage.length; i++) names.push(root.localStorage.key(i)); } catch (e) { return took; }
      names = names.filter((n) => !/^(ck:|ck-here:|ck-took:|ck-seen:)/.test(n));
      for (const name of names) {
        let to = typeof from === "function" ? from(name) : Object.prototype.hasOwnProperty.call(from, name) ? from[name] : null;
        if (!to) continue;
        if (typeof to === "string") to = { key: to };
        const raw = root.localStorage.getItem(name), was = done[name];
        if (was) { // copied at an earlier opening: safe on the PC by now?
          const x = was.owner ? this._ls(was.owner, was.key) : me && !this._ls("", was.key) ? { up: true } : null; // (nobody's then: gone from there = it went up with somebody)
          if (x && x.up) { root.localStorage.removeItem(name); delete done[name]; }
          continue;
        }
        let value = raw;
        try { value = to.parse ? to.parse(raw) : JSON.parse(raw); } catch (e) { value = to.parse ? undefined : raw; }
        if (value === undefined || value === null || !KEY.test(to.key)) continue;
        if (to.here) { if (!this._ls(me, to.key, true)) this._hereSet(to.key, value); root.localStorage.removeItem(name); took.push(to.key); continue; }
        const own = this._ls(me, to.key);
        if (own && own.v !== null && !alike(own.v, value)) { this._mineSet(to.key.slice(0, 64 - BEFORE.length) + BEFORE, { value, at: 1 }); }
        else if (!own && !this._mineSet(to.key, value, { at: 1 })) continue; // (at 1: older than anything the person has on the PC)
        done[name] = { owner: me, key: to.key };
        took.push(to.key);
      }
      try { if (Object.keys(done).length) root.localStorage.setItem(book, JSON.stringify(done)); else root.localStorage.removeItem(book); } catch (e) {}
      return took;
    }
  }

  // ---- the small chooser: a menu under a button -----------------------------------------------------------------
  // rows: [{ id, label, sub, off, run }]. A click on a row calls its run() inside the click itself (so a file
  // picker may open) and the menu resolves what run() gives. Escape, or a click elsewhere: null.
  let lastShut = null;
  function menu(anchor, rows) {
    return new Promise((resolve) => {
      if (lastShut && lastShut.anchor === anchor && Date.now() - lastShut.at < 400) { lastShut = null; return resolve(null); } // the button pressed again: it closed
      const host = document.createElement("div"), back = document.activeElement;
      host.className = "cloud-kit-menu";
      const sh = host.attachShadow({ mode: "open" });
      sh.innerHTML = `<style>
.m{position:fixed;z-index:2147481500;box-sizing:border-box;min-width:220px;max-width:calc(100vw - 16px);padding:6px;border-radius:12px;background:var(--cloud-bg,#fff);color:var(--cloud-fg,#171c28);border:1px solid var(--cloud-line,rgba(15,23,42,.16));box-shadow:0 12px 34px rgba(15,23,42,.26),0 2px 6px rgba(15,23,42,.14);font:15px/1.25 "Segoe UI",system-ui,-apple-system,sans-serif}
.m.dark{background:var(--cloud-bg,#1b2130);color:var(--cloud-fg,#e8ecf6);border-color:var(--cloud-line,rgba(255,255,255,.18));box-shadow:0 12px 34px rgba(0,0,0,.6)}
button{all:unset;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;width:100%;min-height:44px;padding:8px 14px;border-radius:8px;cursor:pointer;font-weight:600}
button:hover,button:focus-visible{background:rgba(127,127,127,.18)}
button:focus-visible{outline:2px solid #2563eb;outline-offset:-2px}
button:disabled{cursor:default;opacity:.55;background:none}
.s{font-weight:400;font-size:13px;opacity:.8}.s:empty{display:none}
@media (pointer:coarse){button{min-height:50px;font-size:16px}}
</style><div class="m${isDark() ? " dark" : ""}" role="menu"></div>`;
      const box = sh.querySelector(".m");
      // A click off the menu only closes the menu (the rule for every program, WEB-APP-CONVENTIONS.md "Every page"):
      // a see-through layer covers the page just under the menu and takes that press, so nothing underneath is
      // opened or started by it. The layer stays until the press is over: the click that ends it stops here too (a
      // tap's click goes to whatever is under the finger when it lifts).
      const veil = document.createElement("div");
      veil.className = "cloud-kit-veil";
      veil.style.cssText = "position:fixed;inset:0;z-index:2147481499;margin:0;padding:0;border:0;background:transparent;touch-action:none;-webkit-tap-highlight-color:transparent";
      let done = false, pressed = false, down = false, veilTimer = 0;
      const eat = (e) => { e.preventDefault(); e.stopPropagation(); };
      const unveil = (ms) => { clearTimeout(veilTimer); if (ms === undefined) veil.remove(); else veilTimer = setTimeout(() => veil.remove(), ms); };
      const shut = (v, keepVeil) => {
        if (done) return;
        done = true;
        document.removeEventListener("pointerdown", outside, true);
        document.removeEventListener("keydown", keys, true);
        root.removeEventListener("resize", place);
        root.removeEventListener("blur", away);
        host.remove();
        if (!keepVeil) unveil();
        if (v === null && back && back.focus && document.contains(back)) try { back.focus({ preventScroll: true }); } catch (e) {}
        resolve(v);
      };
      veil.addEventListener("pointerdown", (e) => {
        eat(e);
        if (pressed) return;
        pressed = down = true;
        try { veil.setPointerCapture(e.pointerId); } catch (x) {}
        shut(null, true);
        unveil(8000); // a lost press never leaves the layer in the way
      });
      for (const t of ["pointerup", "pointercancel"]) veil.addEventListener(t, (e) => { eat(e); if (pressed) { down = false; unveil(400); } });
      for (const t of ["click", "dblclick", "auxclick", "contextmenu"]) veil.addEventListener(t, (e) => {
        eat(e);
        if (!pressed || down) return; // a right-click's own-menu event can come at the press (Mac, Linux): wait for the lift
        if (t === "auxclick" && e.button === 2) return; // its own-menu event may still follow
        unveil(0);
      });
      const away = () => shut(null);
      // a press on something that lies over the layer (a window of the window kit): the menu closes, as before
      const outside = (e) => { if (e.target === veil || e.composedPath().includes(host)) return; if (anchor && anchor.contains && anchor.contains(e.target)) lastShut = { anchor, at: Date.now() }; shut(null); };
      const keys = (e) => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return shut(null); }
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        const list = Array.from(box.querySelectorAll("button:not(:disabled)")), i = list.indexOf(sh.activeElement);
        if (list.length) list[(i + (e.key === "ArrowDown" ? 1 : list.length - 1) + (i < 0 && e.key === "ArrowUp" ? 1 : 0)) % list.length].focus();
      };
      for (const r of rows) {
        const b = document.createElement("button");
        b.type = "button";
        b.setAttribute("role", "menuitem");
        b.dataset.id = r.id;
        b.disabled = !!r.off;
        b.innerHTML = '<span class="l"></span><span class="s"></span>';
        b.querySelector(".l").textContent = r.label;
        b.querySelector(".s").textContent = r.sub || "";
        b.addEventListener("click", () => { let v; try { v = r.run ? r.run() : r.id; } catch (e) { console.error("cloud-kit:", e); v = null; } shut(v === null || v === undefined ? false : v); });
        box.appendChild(b);
      }
      document.body.appendChild(veil);
      document.body.appendChild(host);
      const place = () => { // under the button; above it when there is no room below; always inside the window
        const a = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
        const z = zoomed(), w = box.offsetWidth * z, h = box.offsetHeight * z, vw = root.innerWidth, vh = root.innerHeight;
        let x = a ? a.left : (vw - w) / 2, y = a ? a.bottom + 6 : Math.max(12, vh * 0.2);
        if (a && y + h > vh - 8 && a.top - h - 6 >= 8) y = a.top - h - 6;
        box.style.left = Math.round(Math.max(8, Math.min(x, vw - w - 8)) / z) + "px";
        box.style.top = Math.round(Math.max(8, Math.min(y, vh - h - 8)) / z) + "px";
      };
      place();
      document.addEventListener("pointerdown", outside, true);
      document.addEventListener("keydown", keys, true);
      root.addEventListener("resize", place); // a phone's keyboard going away resizes the page: the menu stays, in its place
      root.addEventListener("blur", away);
      const first = box.querySelector("button:not(:disabled)");
      if (first) first.focus({ preventScroll: true });
    });
  }
  // askBox: one question in the middle of the page (at the bottom of a phone), a big button for each answer, the first one
  // the safe one and ready for Enter. Escape, or a tap beside it: null, and nothing happens. The same in every program.
  function askBox(title, text, rows) {
    return new Promise((resolve) => {
      const host = document.createElement("div"), back = document.activeElement;
      host.className = "cloud-kit-ask";
      const sh = host.attachShadow({ mode: "open" });
      sh.innerHTML = `<style>
.v{position:fixed;inset:0;z-index:2147481600;display:grid;place-items:center;padding:12px;background:rgba(8,12,22,.5);touch-action:none}
.b{box-sizing:border-box;width:min(440px,100%);max-height:calc(100dvh - 24px);overflow:auto;padding:20px;border-radius:16px;background:var(--cloud-bg,#fff);color:var(--cloud-fg,#171c28);border:1px solid var(--cloud-line,rgba(15,23,42,.16));box-shadow:0 20px 60px rgba(0,0,0,.35);font:15px/1.4 "Segoe UI",system-ui,-apple-system,sans-serif}
.v.dark .b{background:var(--cloud-bg,#1b2130);color:var(--cloud-fg,#e8ecf6);border-color:var(--cloud-line,rgba(255,255,255,.18))}
h2{margin:0 0 8px;font-size:18px;line-height:1.25;overflow-wrap:anywhere}p{margin:0 0 14px;opacity:.85}
button{all:unset;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;width:100%;min-height:48px;margin-top:8px;padding:8px 14px;border-radius:10px;border:1px solid rgba(127,127,127,.35);cursor:pointer;font-weight:600}
button:hover{background:rgba(127,127,127,.16)}button:focus-visible{outline:3px solid #2563eb;outline-offset:2px}
button.m{background:#2563eb;border-color:#2563eb;color:#fff}button.m:hover{background:#1d4fd0}
.s{font-weight:400;font-size:13px;opacity:.85}.s:empty{display:none}
@media (max-width:560px){.v{place-items:end center;padding:0}.b{width:100%;border-radius:18px 18px 0 0;padding-bottom:calc(18px + env(safe-area-inset-bottom))}}
</style><div class="v${isDark() ? " dark" : ""}"><div class="b" role="alertdialog" aria-modal="true" aria-labelledby="t" aria-describedby="x"><h2 id="t"></h2><p id="x"></p></div></div>`;
      const box = sh.querySelector(".b"), veil = sh.querySelector(".v"), opened = Date.now();
      sh.querySelector("h2").textContent = title;
      sh.querySelector("p").textContent = text;
      const end = (v) => {
        document.removeEventListener("keydown", keys, true);
        host.remove();
        if (back && back.focus && document.contains(back)) try { back.focus({ preventScroll: true }); } catch (e) {}
        resolve(v || null);
      };
      rows.forEach((r, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.id = r[0];
        if (!i) b.className = "m";
        b.innerHTML = '<span class="l"></span><span class="s"></span>';
        b.querySelector(".l").textContent = r[1];
        b.querySelector(".s").textContent = r[2] || "";
        b.addEventListener("click", () => end(r[0]));
        box.appendChild(b);
      });
      veil.addEventListener("click", (e) => { if (e.target === veil && Date.now() - opened > 400) end(null); });
      const keys = (e) => { // the page underneath hears no key while the question stands
        const list = Array.from(box.querySelectorAll("button")), i = list.indexOf(sh.activeElement);
        e.stopPropagation();
        if (e.key === "Escape") { e.preventDefault(); return end(null); }
        if (e.key === "Tab" || e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const back = e.key === "ArrowUp" || e.shiftKey; list[(i + (back ? list.length - 1 : 1)) % list.length].focus(); }
        else if ((e.key === "Enter" || e.key === " ") && i >= 0) { e.preventDefault(); if (!e.repeat) list[i].click(); }
        else if (!e.ctrlKey && !e.metaKey) e.preventDefault();
      };
      document.addEventListener("keydown", keys, true);
      document.body.appendChild(host);
      box.querySelector("button").focus({ preventScroll: true });
    });
  }
  // the browser's own picker for this device: a file, or a folder (the browser has two pickers)
  function pickFiles(folder, accept, multiple) {
    return new Promise((resolve) => {
      for (const old of document.querySelectorAll("input.cloud-kit-file")) old.remove();
      const inp = document.createElement("input");
      inp.type = "file";
      inp.className = "cloud-kit-file";
      inp.style.display = "none";
      if (multiple) inp.multiple = true;
      if (folder) inp.webkitdirectory = true;
      else if (accept.length && !accept.includes("*")) inp.accept = accept.join(",");
      inp.addEventListener("change", () => { const files = Array.from(inp.files || []); inp.remove(); resolve(files); });
      inp.addEventListener("cancel", () => { inp.remove(); resolve(null); });
      document.body.appendChild(inp);
      inp.click();
    });
  }

  // ---- <cloud-status>: the dot and the few words -----------------------------------------------------------------
  // In the program's bar. It takes the bar's font and colour. for="<app>" names the kit when a page has several.
  // A click opens the account window when there is something to do there (nobody signed in, or a guest).
  const HTMLElementBase = root.HTMLElement || function () {};
  class CloudStatus extends HTMLElementBase {
    connectedCallback() {
      if (!this.shadowRoot) {
        this.attachShadow({ mode: "open" }).innerHTML = `<style>
:host{display:inline-flex;min-width:0;max-width:100%;vertical-align:middle;font-size:.875em;line-height:1.2}
.b{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;gap:.5em;min-width:0;max-width:100%;padding:.3em .5em;border-radius:.6em;color:inherit;font:inherit;cursor:default}
.b.act{cursor:pointer}.b.act:hover{background:rgba(127,127,127,.16)}
.b:focus-visible{outline:2px solid #2563eb;outline-offset:1px}
.dot{flex:none;width:.7em;height:.7em;border-radius:50%;background:#8b93a1}
.ok .dot,.busy .dot{background:#22a05b}.wait .dot{background:#e08a00}.bad .dot{background:#e5484d}
.busy .dot{animation:p 1s ease-in-out infinite alternate}
@keyframes p{to{opacity:.35}}
@media (prefers-reduced-motion:reduce){.busy .dot{animation:none}}
.w{min-width:0;text-align:left}.w span{display:inline-block;max-width:100%}
.n{position:fixed;z-index:2147481400;box-sizing:border-box;max-width:min(320px,calc(100vw - 16px));padding:9px 12px;border-radius:10px;font:13px/1.35 "Segoe UI",system-ui,-apple-system,sans-serif;background:var(--cloud-bg,#fff);color:var(--cloud-fg,#171c28);border:1px solid var(--cloud-line,rgba(15,23,42,.16));box-shadow:0 8px 24px rgba(15,23,42,.2);cursor:pointer}
.n.dark{background:var(--cloud-bg,#1b2130);color:var(--cloud-fg,#e8ecf6);border-color:var(--cloud-line,rgba(255,255,255,.18));box-shadow:0 8px 24px rgba(0,0,0,.55)}
.n[hidden]{display:none}
</style><button class="b" type="button"><span class="dot"></span><span class="w" role="status"></span></button><div class="n" role="note" hidden></div>`;
        this.shadowRoot.querySelector(".b").addEventListener("click", () => { if (this._kit && this._act) this._kit.account(); });
        this.shadowRoot.querySelector(".n").addEventListener("click", () => { if (this._kit) this._kit._set({ notice: "" }); this._shut = this._note; this._draw(); });
      }
      this._bind();
    }
    disconnectedCallback() { if (this._off) this._off(); this._off = null; this._kit = null; waiting.delete(this); }
    _bind() {
      const want = this.getAttribute("for"), kit = want ? kits.get(lower(want)) : kits.values().next().value;
      if (!kit) { waiting.add(this); return; }
      waiting.delete(this);
      this._kit = kit;
      this._off = kit.on("state", () => this._draw());
      this._draw();
    }
    _draw() {
      const s = this._kit.state, sh = this.shadowRoot, b = sh.querySelector(".b"), w = sh.querySelector(".w"), n = sh.querySelector(".n");
      const a = s.account;
      this._act = !!root.WindowKit && s.cloud === "on" && (s.signIn || !a || a.kind === "guest");
      b.className = "b " + s.tone + (this._act ? " act" : "");
      b.tabIndex = this._act ? 0 : -1;
      w.textContent = "";
      s.words.forEach((t, i) => { if (i) w.appendChild(document.createTextNode(" ")); const sp = document.createElement("span"); sp.textContent = t; w.appendChild(sp); });
      const who = a ? `Signed in as ${a.name}.` : "Nobody is signed in.";
      b.title = [who, s.cloud === "off" ? sentence(s.why) : "", this._act ? (a && !s.signIn ? "Click to set up a user." : "Click to sign in.") : ""].filter(Boolean).join(" ");
      this._note = s.notice || (s.problem && s.problem !== W.notInCloud ? sentence(s.problem) : "");
      if (this._note !== this._shut) this._shut = "";
      const show = !!this._note && !this._shut;
      n.hidden = !show;
      if (show) {
        n.textContent = this._note;
        n.className = "n" + (isDark() ? " dark" : "");
        const r = this.getBoundingClientRect(), vw = root.innerWidth, z = zoomed();
        n.style.top = Math.round((r.bottom + 6) / z) + "px";
        n.style.left = Math.round(Math.max(8, Math.min(r.left, vw - Math.min(320 * z, vw - 16) - 8)) / z) + "px";
      }
    }
  }
  if (root.customElements && !root.customElements.get("cloud-status")) root.customElements.define("cloud-status", CloudStatus);

  root.CloudKit = {
    VERSION, WORDS: W, kits,
    // for({ app, ext, relay, binary, name }): the program's cloud (the same one when asked twice)
    for(o) {
      o = o || {};
      if (!o.app || !o.relay || typeof o.relay.call !== "function") throw new Error("CloudKit.for needs { app, relay } (relay: RelayClient.create({ app }))");
      const id = lower(o.app);
      if (!kits.has(id)) kits.set(id, new Kit(o));
      for (const el of Array.from(waiting)) el._bind();
      return kits.get(id);
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
