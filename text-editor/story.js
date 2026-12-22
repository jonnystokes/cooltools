/* voice-story.js 2.6.4: any text read as a story (Projects\voice-kit\src\story.js, with Projects\director). After voice-kit.js. */
(function () { const kit = globalThis.PIECES;
// numbers.js: numbers to words, British style, for the text sent to the voice (a voice reading digits
// guesses, and guesses differently each time). NUMBERS.speak(text) spells every number by its shape
// and the words around it; pure text in, text out, no page needed:
//   2080 -> two thousand and eighty; 3,129,467 -> three million, one hundred and twenty-nine thousand,
//   four hundred and sixty-seven; 13th -> thirteenth; 1/4th -> one quarter; 0.5% -> zero point five
//   percent; 65:35 -> sixty-five to thirty-five (ratio); 13:27 -> thirteen twenty-seven (clock);
//   04:58:36 -> four hours, fifty-eight minutes and thirty-six seconds; #989823 -> number nine eight
//   nine eight two three; January 2025 -> January twenty twenty-five (years only in a clear date);
//   300 BC -> three hundred B C; $5.2M -> five point two million dollars; 30km -> thirty kilometers;
//   x2 -> times two; -10 -> minus ten; 007 -> zero zero seven; 3D -> three D; 20-year-old keeps its
//   hyphens; 12/22/2026 and 2026-12-22 -> December twenty-second twenty twenty-six; 555-1234 -> five five five, one two
//   three four. Roman numerals have no digits and are left alone.
(function () {
  const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven",
    "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  const SCALES = ["", "thousand", "million", "billion", "trillion", "quadrillion", "quintillion"];
  const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
  const UNITS = { km: "kilometer", kg: "kilogram", cm: "centimeter", mm: "millimeter", ms: "millisecond", mph: "miles per hour",
    kph: "kilometers per hour", "km/h": "kilometers per hour", m: "meter", g: "gram", h: "hour", hr: "hour", hrs: "hour",
    min: "minute", sec: "second", ft: "foot", lb: "pound", lbs: "pound" };
  const PLURALS = { foot: "feet" };
  const SCALE_WORDS = { k: "thousand", K: "thousand", m: "million", M: "million", mn: "million", b: "billion", B: "billion", bn: "billion",
    thousand: "thousand", million: "million", billion: "billion", trillion: "trillion" };
  const CURRENCY = { $: ["dollar", "dollars", "cent", "cents"], "€": ["euro", "euros", "cent", "cents"], "£": ["pound", "pounds", "penny", "pence"] };
  // A number as written: plain digits, or thousands groups with commas, with an optional decimal part.
  const N = "(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?";
  // A spelled number is fenced so that at the end a space goes only where letters would run together.
  const FENCE = String.fromCharCode(1);
  const sp = (w) => FENCE + w + FENCE;

  const under100 = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : ""));
  const under1000 = (n) => (n < 100 ? under100(n) : ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " and " + under100(n % 100) : ""));
  const digits = (s) => String(s).replace(/\D/g, "").split("").map((d) => ONES[+d]).join(" ");

  // A whole number (any length of digits) -> words. Three-digit groups, "and" before a small last
  // group (two thousand and eighty), commas between long groups.
  function cardinal(s) {
    s = String(s).replace(/\D/g, "").replace(/^0+(?=\d)/, "");
    if (!s) return "";
    if (s.length > 3 * SCALES.length) return digits(s);
    const groups = [];
    for (let i = s.length; i > 0; i -= 3) groups.unshift(Number(s.slice(Math.max(0, i - 3), i)));
    if (groups.every((g) => g === 0)) return "zero";
    const parts = [], values = [];
    groups.forEach((g, k) => {
      if (!g) return;
      const scale = SCALES[groups.length - 1 - k];
      parts.push(under1000(g) + (scale ? " " + scale : ""));
      values.push(g);
    });
    const last = groups[groups.length - 1];
    const tail = parts.length > 1 && last > 0 && last < 100 ? " and " + parts.pop() : "";
    const long = parts.length > 2 || (parts.length === 2 && values[0] >= 100 && values[1] >= 100);
    return parts.join(long ? ", " : " ") + tail;
  }

  const IRREGULAR = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
  const ordinalWords = (w) => w.replace(/([a-z]+)$/, (x) => IRREGULAR[x] || (x.endsWith("y") ? x.slice(0, -1) + "ieth" : x + "th"));
  const ordinal = (s) => ordinalWords(cardinal(s));
  const plural = (w) => w.replace(/([a-z]+)$/, (x) => (x.endsWith("y") ? x.slice(0, -1) + "ies" : x === "six" ? "sixes" : x + "s"));

  // 12.50 -> twelve point five zero; .5 -> point five.
  function decimal(s) {
    const [i, f] = String(s).replace(/,/g, "").split(".");
    const whole = i ? cardinal(i) : "";
    if (!f) return whole;
    return (whole ? whole + " " : "") + "point " + digits(f);
  }

  // 2025 -> twenty twenty-five; 1905 -> nineteen oh five; 1900 -> nineteen hundred; 2005 -> two thousand and five.
  function year(s) {
    const n = Number(s);
    if (String(s).length !== 4 || n < 1000 || (n >= 2000 && n < 2010)) return cardinal(s);
    const hi = Math.floor(n / 100), lo = n % 100;
    if (!lo) return under100(hi) + " hundred";
    return under100(hi) + " " + (lo < 10 ? "oh " + ONES[lo] : under100(lo));
  }

  // 10:00 -> ten o'clock; 15:00 -> fifteen hundred; 3:05 -> three oh five; 13:27 -> thirteen twenty-seven.
  function clock(h, m) {
    h = Number(h); m = Number(m);
    const hour = cardinal(String(h));
    if (!m) return h >= 1 && h <= 12 ? hour + " o'clock" : hour + " hundred";
    return hour + " " + (m < 10 ? "oh " + ONES[m] : under100(m));
  }

  function duration(h, m, s) {
    const unit = (n, name) => cardinal(String(n)) + " " + name + (Number(n) === 1 ? "" : "s");
    const parts = [];
    if (+h) parts.push(unit(h, "hour"));
    if (+m) parts.push(unit(m, "minute"));
    if (+s) parts.push(unit(s, "second"));
    if (!parts.length) return "zero seconds";
    return parts.length === 1 ? parts[0] : parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
  }

  // A date in figures -> "December twenty-second twenty twenty-six", or "" when it is none. American order; a first number
  // over 12 can only be the day.
  function date(y, m, d) {
    if (+m > 12 && +d <= 12) [m, d] = [d, m];
    if (+m < 1 || +m > 12 || +d < 1 || +d > 31) return "";
    return `${MONTHS.split("|")[+m - 1]} ${ordinal(d)} ${y.length === 4 ? year(y) : +y ? (+y < 10 ? "oh " : "") + under100(+y) : "two thousand"}`;
  }
  // A phone number's groups, digit by digit. 300-1000 (both end in 0) and 980-1066 (years close together) are ranges.
  const phone = (groups) => groups.filter(Boolean).map(digits).join(", ");
  const isRange = (a, b, before) => ((/0$/.test(a) && /0$/.test(b)) || (+b >= 1000 && +b - +a <= 300)) && !/(?:call|phone|dial|number|text)\W*(?:\w+\W+)?$/i.test(before);

  const NAMED = { "1/2": "one half", "1/3": "one third", "2/3": "two thirds", "1/4": "one quarter", "3/4": "three quarters" };
  function fraction(n, d, asWords) {
    n = Number(n); d = Number(d);
    if (NAMED[n + "/" + d]) return NAMED[n + "/" + d];
    if (asWords && d > 1 && d <= 100) {
      const denom = ordinal(String(d));
      return cardinal(String(n)) + " " + (n === 1 ? denom : plural(denom));
    }
    return cardinal(String(n)) + " of " + cardinal(String(d));
  }

  // Any number as written: 3,129,467 / 2.5 / 007 (a code: digit by digit) / 2080.
  function number(s) {
    s = String(s).replace(/,/g, "");
    if (s.includes(".")) return decimal(s);
    if (/^0\d/.test(s)) return digits(s);
    return cardinal(s);
  }

  function withUnit(amount, unit) {
    const name = UNITS[unit];
    if (/ per /.test(name)) return number(amount) + " " + name;
    return number(amount) + " " + (Number(amount.replace(/,/g, "")) === 1 ? name : PLURALS[name] || name + "s");
  }

  function money(cur, amt, scale) {
    const [one, many, sub1, subMany] = CURRENCY[cur];
    const plain = amt.replace(/,/g, "");
    if (scale) return number(plain) + " " + SCALE_WORDS[scale] + " " + many;
    const [whole, cents] = plain.split(".");
    if (cents && cents.length === 2) {
      const c = Number(cents);
      const main = cardinal(whole) + " " + (Number(whole) === 1 ? one : many);
      return c ? main + " and " + cardinal(cents) + " " + (c === 1 ? sub1 : subMany) : main;
    }
    return number(plain) + " " + (Number(plain) === 1 ? one : many);
  }

  function speak(text) {
    let t = String(text);
    if (!/\d/.test(t)) return t;
    const re = (s, f) => new RegExp(s, f || "g");

    // Money: $5.2M, $3.50, £1, $5 million
    t = t.replace(re(`([$€£])\\s?(${N})\\s?(k|K|mn|bn|m|M|b|B|thousand|million|billion|trillion)?\\b`), (_, cur, amt, scale) => sp(money(cur, amt, scale)));
    t = t.replace(re(`([$€£])\\s?(${N})`), (_, cur, amt) => sp(money(cur, amt)));

    // Dates: January 5, 2025 / January 2025 / March 3rd / the year 1905 / 300 BC
    t = t.replace(re(`\\b(${MONTHS})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`), (_, mon, day, yr) => `${mon} ${ordinal(day)}${yr ? " " + year(yr) : ""}`);
    t = t.replace(re(`\\b(${MONTHS})\\s+(\\d{4})\\b`), (_, mon, yr) => `${mon} ${year(yr)}`);
    t = t.replace(/\b([Yy]ear)\s+(\d{4})\b/g, (_, w, yr) => `${w} ${year(yr)}`);
    t = t.replace(/\b(\d{3,4})\s?(AD|BC|BCE|CE)\b/g, (_, yr, era) => `${year(yr)} ${era.split("").join(" ")}`);

    // Dates in figures: 12/22/2026, 12/22/26, 2026-12-22; phone numbers: 1-800-555-1234, (555) 123-4567, 555-1234
    t = t.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/g, (all, m, d, y) => { const w = date(y, m, d); return w ? sp(w) : all; });
    t = t.replace(/\b(\d{4})-(\d{2})-(\d{2})\b(?!-)/g, (all, y, m, d) => { const w = +m <= 12 ? date(y, m, d) : ""; return w ? sp(w) : all; });
    t = t.replace(/(^|[^\w.,/-])(\+?)(?:(\d{1,2})[ .-])?(?:\((\d{3})\) ?|(\d{3})[ .-])(\d{3})[ .-](\d{4})(?![\w-])/g, (all, pre, plus, land, a, b, c, d) => (!plus && !a && /\d \d/.test(all) ? all : pre + sp((plus ? "plus " : "") + phone([land, a || b, c, d]))));
    t = t.replace(/(^|[^\w.,/-])(\d{3})-(\d{4})(?![\w,%-]|\.\d)/g, (all, pre, a, b, at, s) => (isRange(a, b, s.slice(Math.max(0, at - 24), at + pre.length)) ? all : pre + sp(phone([a, b]))));

    // Decades: 1990s, '90s, 20s
    t = t.replace(/(^|[^\w.])['’]?(\d{0,2}\d0)['’]?s\b/g, (_, pre, d) => pre + sp(plural(d.length === 4 ? year(d) : cardinal(d))));

    // Durations 04:58:36; clock times 13:27, 10:00; ratios 65:35, 1:2, 1:1:1
    t = t.replace(/\b(\d{1,2}):(\d{2}):(\d{2})\b/g, (_, h, m, s) => sp(duration(h, m, s)));
    t = t.replace(/\b\d+(?::\d+)+\b/g, (m, at, all) => {
      const parts = m.split(":");
      const around = (all.slice(Math.max(0, at - 24), at) + all.slice(at + m.length, at + m.length + 12)).toLowerCase();
      const ratio = /ratio|split|odds|score|proportion/.test(around);
      if (parts.length === 2 && !ratio && /^\d{2}$/.test(parts[1]) && +parts[0] <= 23 && +parts[1] <= 59) return sp(clock(parts[0], parts[1]));
      return sp(parts.map(cardinal).join(" to "));
    });

    // Fractions: 24/7, 1/4th, 2/5ths, 1/2, 3/5 of, 1/1/2020
    t = t.replace(/\b24\/7\b/g, sp("twenty-four seven"));
    t = t.replace(/\b(\d{1,3})\/(\d{1,3})(?:st|nd|rd|th)s?\b/g, (_, n, d) => sp(fraction(n, d, true)));
    t = t.replace(/\b(\d{1,3})\/(\d{1,3})\b(?!\/)(\s+of\b)?/g, (_, n, d, of) => sp(fraction(n, d, !!of) + (of || "")));
    t = t.replace(/\b(\d+)\/(\d+)\/(\d+)\b/g, (_, a, b, c) => sp([a, b, c].map(cardinal).join(" slash ")));

    // Ranges: 20-30, 90-70%, 3–5
    t = t.replace(re(`(^|[^\\w.,-])(${N})\\s?[-–—]\\s?(${N})(\\s?%)?(?![\\w-])`), (_, pre, a, b, pct) => pre + sp(number(a) + " to " + number(b) + (pct ? " percent" : "")));

    // Percent and degrees
    t = t.replace(re(`(${N})\\s?%`), (_, a) => sp(number(a) + " percent"));
    t = t.replace(re(`(${N})\\s?°\\s?([CF])\\b`), (_, a, u) => sp(number(a) + " degrees " + (u === "C" ? "Celsius" : "Fahrenheit")));
    t = t.replace(re(`(${N})\\s?°`), (_, a) => sp(number(a) + (a === "1" ? " degree" : " degrees")));

    // Ordinals: 1st, 22nd, 108th
    t = t.replace(/\b(\d+)(?:st|nd|rd|th)\b/gi, (_, n) => sp(ordinal(n)));

    // Labels: #989823 (a long one digit by digit), No. 5
    t = t.replace(/#\s?(\d+)/g, (_, n) => sp("number " + (n.length >= 5 ? digits(n) : cardinal(n))));
    t = t.replace(/\bNo\.\s?(\d+)\b/g, (_, n) => sp("number " + cardinal(n)));

    // Multipliers and signs: x2, 3x, +5, -10
    t = t.replace(re(`(^|[\\s(])[x×]\\s?(${N})\\b`), (_, pre, n) => pre + sp("times " + number(n)));
    t = t.replace(re(`\\b(${N})[x×](?=[\\s.,!?)]|$)`), (_, n) => sp(number(n) + " times"));
    t = t.replace(re(`(^|[\\s(])\\+(${N})`), (_, pre, n) => pre + sp("plus " + number(n)));
    t = t.replace(re(`(^|[\\s(])[-−](${N})`), (_, pre, n) => pre + sp("minus " + number(n)));

    // Units and scales: 30km, 5 kg, 100m, 2h, 10k, 5M, 2.5bn
    t = t.replace(re(`(${N})\\s?(km\\/h|kph|mph|km|kg|cm|mm|ft|lbs|lb)\\b`), (_, n, u) => sp(withUnit(n, u)));
    t = t.replace(re(`(${N})(ms|hrs|hr|min|sec|m|g|h)\\b`), (_, n, u) => sp(withUnit(n, u)));
    t = t.replace(re(`(${N})(k|K|M|B|bn|mn)\\b`), (_, n, s) => sp(number(n) + " " + SCALE_WORDS[s]));

    // Dotted sequences that are not decimals: 1.2.3
    t = t.replace(/\b\d+(?:\.\d+){2,}\b/g, (m) => sp(m.split(".").map(cardinal).join(" point ")));

    // Everything else: .5, 3,129,467, 2.5, 2080, 007
    t = t.replace(/(^|\s)\.(\d+)\b/g, (_, pre, f) => pre + sp("point " + digits(f)));
    t = t.replace(re(`${N}(?!\\d)`), (m) => sp(number(m)));

    return t.split(FENCE).reduce((out, piece) => out + (/[A-Za-z0-9]$/.test(out) && /^[A-Za-z0-9]/.test(piece) ? " " : "") + piece, "");
  }

  globalThis.NUMBERS = { speak, cardinal, ordinal, year, digits, decimal };
})();
// text.js: the text sent to the voice, from one piece of a paragraph. Pure functions (Node runs them in
// the tests): TEXT.clean(text, opts) gives { text, skipped } (the speech text and every watermark
// removed, as written, each once); TEXT.speech(text, opts) just the text; TEXT.speakable(text) says
// whether a piece makes any sound (letters or digits); TEXT.options(SETTINGS) builds opts from the
// settings. The stored book is never changed: all of this happens at speaking time. The rules, in
// order: accents joined to their letters, signs (℃, №, 5²), watermarks (word by word, then the lead-in phrases: TEXT.RULES holds the built-in lists, the
// Watermark rules setting may replace them; real words that look like junk stay either way), <Item> brackets, footnote marks [1], underscores,
// scraper glue ("3!I think"), sound effects (~BOOM~ -> "Boom!"), ALL-CAPS words read as ordinary
// words, the comma after a speech verb ("said, spreading"), numbers to words (numbers.js), the
// spelling replacements, and a full stop when the piece ends without one.
(function () {
  const g = globalThis;
  const BS = String.fromCharCode(92);          // a backslash, built so no escape sequence is in this file
  const GONE = String.fromCharCode(2);         // marks where a watermark word was, until the phrases are done
  const cp = (n) => String.fromCodePoint(n);
  const ZERO_WIDTH = new RegExp("[" + cp(0x200B) + "-" + cp(0x200D) + cp(0x2060) + cp(0xFEFF) + "]", "g");   // zero-width spaces and joiners, the byte-order mark
  const LETTER = /[\p{L}\p{N}]/u;
  const CJK = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u;
  const isAsian = (t) => { const n = (t.match(/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/gu) || []).length; return n > 0 && n >= 0.3 * (t.match(/\p{L}/gu) || []).length; };

  // ---- Watermark rules: data, one pattern per line ------------------------------------------------
  // characters: a hex code point or range ("0370-03FF", a note may follow); a word holding one is junk.
  // words: plain text = the word contains it (capitals ignored); /regex/flags tested on the word as
  //   written and with the punctuation at its ends removed. keep: real words that would match a words
  //   pattern but stay (plain = the whole word, capitals ignored, possessive removed; or /regex/).
  // phrases: removed from the text once the junk words are gone; plain text, capitals ignored, where
  //   * stands for the removed words ("please visit *"); or /regex/ (it cannot refer to the removed words).
  const RULES = {
    characters: [
      "0180-024F Latin letters with hooks and strokes (ƀ ƈ ɏ)",
      "0250-02AF phonetic letters (ɐ ɓ ʂ)",
      "0300-036F combining marks (o͍ S̈)",
      "0370-03FF Greek (α ν ο)",
      "0400-04FF Cyrillic (Й п с ё)",
      "0530-058F Armenian (Օ)",
      "0A80-0AFF Gujarati (૦)",
      "0E00-0E7F Thai (๓ ฿)",
      "1D00-1DBF small capitals and superscript letters (ɴ ᴏ ᵈ)",
      "1E00-1EFF Latin letters with extra marks (ṇ ṙ Ộ)",
      "16A0-16FF Runic (ᛒ)",
      "20A0-20AB currency signs other than the euro (₦)", "20AD-20CF currency signs (₿)",
      "2100-214F letter-like symbols (ℕ ℓ ℞)",
      "2200-22FF mathematical operators (∅)",
      "2C60-2C7F more Latin letters (Ɽ Ⱦ)",
      "A720-A7FF more Latin letters (Ꝋ Ꞑ ꞓ)",
      "AB30-AB6F more Latin letters (ꭆ)",
      "FF10-FF19 fullwidth digits", "FF21-FFEF fullwidth letters (Ｎ Ｂ)",   // not the wide marks ！，？：（）: Chinese and Japanese books use them
      "10300-1034F Old Italic and Gothic (𐌔 𐍂)",
      "1D400-1D7FF mathematical letters (𝐀 𝒆 𝟡)",
      "3001 the Chinese comma (、)",
    ],
    words: [
      "/[.]c[o0ο]m(?![a-z0-9])/i",              // .com .c0m
      "co)m",
      "nove1", "n0vel", "n0ve1", "(nov)e1", "freewebnov", "lightsnovel",
      "/p[aα]nd[aα][-`~:(),]/i",                // panda- panda: pαnda(
      "/pAnda|pAn,Da|^pA$/",                    // only with these capitals: "expandable" and a real panda stay
      "/n[^a-z0-9]*[o0][^a-z0-9]*v[^a-z0-9]*[e3][^a-z0-9]*[l1]/i",   // novel with junk between the letters: n<0,>v,e1, novelfire.net
      "/[a-z][|()][a-z]/i",                     // a bar or bracket inside a word: f(r)eew(e)b, f|re(e)w
      "/^[0-9]{1,3}([.][0-9]{1,3}){3}$/",       // an IP address
      "/^(?=.*[0-9])(?=.*[a-f])[0-9a-f]{12,}$/i",   // a long hex code
      "/[a-z][0-9]/i",                          // a letter followed by a digit: ker1, B1n
    ],
    keep: [
      "novel", "novels", "novella", "novellas", "novelist", "novelists", "novelty", "novelties", "novelistic", "novelette", "novelettes", "novela", "novelas", "novelle", "novellen", "novelă",
      "/^[x×][0-9]+$/i",                        // x2, x10
      "/^[a-z]+[(]s[)]?$/i",                    // item(s) (the bare word loses its closing bracket)
    ],
    phrases: [
      "I think you should take a look at *",
      "please visit *",
      "Novel Fire - *", "Novel Fire *",
      "latest chapters at *", "latest chapter at *", "latest * at * Only", "latest * at *",
      "New chapters are published on *", "New novel chapters are published on *", "New novel are published on *", "New * are published on *", "New are published on *",
      "This chapter is updated by *", "This content is updated by *", "This is updated by *",
      "This chapter is * by *", "This content is * by *", "This is * by *", "This chapter is by *", "This content is by *", "This is by *",
      "This chapter is taken from *", "This content is taken from *", "This is taken from *",
      "The source of this content is *", "The * of this content is *", "The of this content is *",
      "Correct content is on *",
      "Follow current novels on *", "current novels on *",
      "Visit * for the best novel reading experience", "Visit * for the best novel reading *", "Visit * for the best novel reading",
      "/New WSA Books? is out!?/",
      "/(?<=^|[.!?…][\"'”’]?[ ])(?:[01][0-9]|2[0-3]):[0-5][0-9](?=[ ]|$)/",   // a stray clock time: alone, or after a sentence
    ],
  };

  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, (c) => BS + c);
  const asRegex = (line) => { const m = /^\/(.+)\/([a-z]*)$/.exec(line); return m ? new RegExp(m[1], m[2].replace(/g/g, "")) : null; };
  const lines = (list) => (Array.isArray(list) ? list : String(list || "").split("\n")).map((s) => String(s).trim()).filter(Boolean);

  const compiled = new WeakMap();
  let compiledDefault = null;
  // The rule lists as regexes. A list missing from `rules` is the built-in one; a line that is not a
  // valid pattern is reported (log type "text") and skipped.
  function compile(rules) {
    if (!rules || typeof rules !== "object") { if (!compiledDefault) compiledDefault = compile(RULES); return compiledDefault; }
    if (compiled.has(rules)) return compiled.get(rules);
    const bad = [];
    // The lines of a list through fn: a regex is kept, null is a bad line, undefined is a line that is not fn's business.
    const take = (name, fn) => {
      const out = [];
      for (const line of lines(rules[name] === undefined ? RULES[name] : rules[name])) {
        try { const r = fn(line); if (r) out.push(r); else if (r !== undefined) bad.push(name + ": " + line); } catch (e) { bad.push(name + ": " + line); }
      }
      return out;
    };
    const chars = take("characters", (line) => {
      const r = asRegex(line);
      if (r) { new RegExp(r.source, "u"); return r; }   // they are joined under the u flag below: a line that is not valid there (/\-/) is a bad line, not a broken list
      const m = /^([0-9A-Fa-f]{4,6})(?:-([0-9A-Fa-f]{4,6}))?(?:\s|$)/.exec(line);
      if (!m) return null;
      const a = parseInt(m[1], 16), b = m[2] ? parseInt(m[2], 16) : a;
      return new RegExp("[" + String.fromCodePoint(a) + (b > a ? "-" + String.fromCodePoint(b) : "") + "]", "u");
    });
    const c = {
      chars: chars.length ? new RegExp(chars.map((r) => r.source).join("|"), "u") : null,
      words: take("words", (line) => asRegex(line) || new RegExp(escape(line), "i")),
      keepRe: take("keep", (line) => (/^\/.+\/[a-z]*$/.test(line) ? asRegex(line) : undefined)),
      keep: new Set(lines(rules.keep === undefined ? RULES.keep : rules.keep).filter((l) => !/^\/.+\/[a-z]*$/.test(l)).map((l) => l.toLowerCase())),
      phrases: take("phrases", (line) => {
        const r = asRegex(line);
        if (r) return new RegExp(r.source, r.flags + "g");
        const body = line.split(/\s+/).map((w) => (w === "*" ? "(?:" + BS + "s*" + GONE + ")+" : escape(w))).join(BS + "s+");
        return new RegExp("(?<![A-Za-z])" + body + "(?![A-Za-z])[" + BS + "s.]*", "gi");
      }),
      bad,
    };
    // For the real words (below), with the built-in lists and with edited ones:
    c.codeRules = new Set(c.words.filter((r) => r.test("qz7")));    // the rules about any letter with a digit after it
    c.promo = new Set(lines(rules.phrases === undefined ? RULES.phrases : rules.phrases).join(" ").toLowerCase().match(/[a-z]{4,}/g) || []);   // the words of the sites' own lines ("updated", "visit")
    compiled.set(rules, c);
    if (bad.length && typeof g.log === "function") g.log("text", `watermark rules not usable: ${bad.join("; ")}`);
    return c;
  }

  // ---- Real words that look like junk to the lists (BR-7, 2026-12-22) ------------------------------
  // The lists were made for one site's disguised names; other books hold R2D2, H2O, −5, Nguyễn, hǎo and Brașov. These stay
  // whatever the lists say (an edited list too), unless the word spells a site once its extra marks are gone.
  // A code: capitals with digits (C3PO, D1-3-2, GV-K990, F16s), a name with a number (Windows10), a version (v2.5), one small
  // letter with a number (i7, b12; not "e1", the end of a disguised "novel"), a few other small ones.
  const CODE = /^(?:[A-Z0-9]+(?:[-./][A-Z0-9]+)*s?|[A-Z][a-z]{3,}[0-9]{1,4}|v[0-9]+(?:[.][0-9]+)*|(?!e1$)[a-z][1-9][0-9]{0,2})$/;
  const SMALL_CODES = new Set("mp3 mp3s mp4 mp4s h2o co2 o2 x86 x64 p2p b2b md5 utf8 h264 h265".split(" "));
  const isCode = (w) => w.replace(/['’][sS]$/, "").split(/[-/]/).every((p) => CODE.test(p) || SMALL_CODES.has(p) || !/[a-z][0-9]/i.test(p));
  // Figures and signs without letters (−5, ≤), a Greek unit (5Ω, 80μm), a Greek letter alone or with a word (α, ω_ω, κ-complete).
  const FIGURES = /^(?=.*[\d−≈≠≡≤≥∞√∑])[\d\p{P}\p{Sc}+<=>^|~×÷±−∙√∑∏∆∂∫∞≈≠≡≤≥]+$/u;
  const UNIT = /^[\d.,]*[kM]?(?:Ω|μ[A-Za-z]{1,2})$/u, GREEK = /^(?:[\p{sc=Greek}ℵ][\p{No}\d]*|[A-Za-z]{3,})$/u;
  // Latin letters whose mark is part of the letter, as the plain letter they look like (to see a site's name behind them).
  const LOOKS = { "ə": "e", "ɛ": "e", "ǝ": "e", "ɔ": "o", "ɓ": "b", "ƀ": "b", "ɗ": "d", "đ": "d", "ƒ": "f", "ƙ": "k", "ƥ": "p", "ƴ": "y", "ƈ": "c", "ɳ": "n", "ŋ": "n", "ɾ": "r", "ɱ": "m", "ı": "i", "ł": "l", "ø": "o" };
  const unmarked = (w) => w.normalize("NFD").replace(/\p{M}/gu, "");
  const plainOf = (w) => Array.from(unmarked(w), (ch) => LOOKS[ch.toLowerCase()] || ch).join("");
  const LATIN_WORD = /^[\p{sc=Latin}\p{M}'’-]+$/u, PLAIN_WORD = /^[A-Za-zÀ-ÿĀ-ſẞ'’-]+$/;
  const LOOSE = /\p{L}\p{M}+/gu, TONED = /^[aeioumn][\u{300}-\u{304}\u{30C}\u{323}]+$/iu;   // marks no letter of their own exists for: only tone marks on a vowel, m or n (Yoruba), never "S̈"
  const SITE = /novel|freeweb|webn|panda/i;
  // A word of a language with extra marks: plain letters with marks, and without them no site's name or line. marks: this
  // chapter is in such a language (marked() below), so its other letters (ə, ɓ) are real too.
  function isForeign(w, c, marks) {
    const plain = LATIN_WORD.test(w) ? plainOf(w) : "";
    if (!plain || SITE.test(plain) || c.words.some((r) => r.test(plain))) return false;
    return !!marks || (PLAIN_WORD.test(unmarked(w)) && !c.promo.has(plain.toLowerCase()) && (w.match(LOOSE) || []).every((x) => TONED.test(x.normalize("NFD"))));
  }
  // w: a word holding a letter of the Characters list; bare: without the marks around it.
  function isReal(w, bare, c, marks) {
    if (!c.chars.test(bare)) return FIGURES.test(w);
    return FIGURES.test(w) || UNIT.test(bare) || bare.split(/[-_/]/).every((p) => GREEK.test(p) && !SITE.test(p)) || isForeign(bare, c, marks);
  }
  // Is this chapter in a language with letters the Characters list calls junk? Eight such words at least, and one word in twenty.
  function marked(paras, rules) {
    const c = compile(rules);
    let all = 0, odd = 0;
    if (c.chars) for (const p of paras || []) for (const w of String(p).normalize("NFC").split(/\s+/)) {
      if (!LETTER.test(w)) continue;
      all++;
      if (c.chars.test(w) && isForeign(bareOf(w), c, true)) odd++;
    }
    return odd >= 8 && odd >= all / 20;
  }

  const bareOf = (w) => w.replace(/^[^\p{L}\p{N}#$€£+-]+|[^\p{L}\p{M}\p{N}%]+$/gu, "");
  // Is this (the bare word, possessive gone) a real word on the keep list? A hyphenated word is kept
  // when each part is kept or matches no words pattern.
  function kept(bare, c) {
    const w = bare.replace(/['’][sS]$/, "");
    const isKept = (part) => c.keep.has(part.toLowerCase()) || c.keepRe.some((r) => r.test(part));
    return isKept(w) || (w.includes("-") && w.split("-").every((part) => isKept(part) || !c.words.some((r) => r.test(part))));
  }
  // Is this word (as written, between spaces) a watermark? In Chinese, Japanese or Korean text the odd characters are ordinary
  // (，！？、 are its marks, and a whole paragraph has no space in it): there only the words rules apply, to words with none of its letters.
  function junk(w, c, asian, marks) {
    c = c && c.words ? c : compile(c);
    if (asian && CJK.test(w)) return false;
    const bare = bareOf(w);
    if (!asian && c.chars && c.chars.test(w) && !isReal(w, bare, c, marks)) return true;
    return c.words.some((r) => (r.test(w) || r.test(bare)) && !(c.codeRules.has(r) && isCode(bare))) && !kept(bare, c);
  }

  // The watermark stage: junk words go (a real word of three or more letters glued in front of one is
  // kept: "spoke.<site>"; two letters would also rescue the "eb." of "eb.n\ovel"), then the phrases
  // that led up to them. Every removal is pushed to `skipped` (once each).
  function skipWatermarks(t, c, skipped, asian, marks) {
    const seen = new Set(skipped);
    const note = (w) => { if (!seen.has(w)) { seen.add(w); skipped.push(w); } };
    const kept = [];
    for (const w of t.split(/\s+/)) {
      if (!w) continue;
      if (!junk(w, c, asian, marks)) { kept.push(w); continue; }
      note(w);
      const glued = /^(~[^~]+~|[\p{L}'’-]{3,}[.?!…]+["'”’]?)(.+)$/u.exec(w);
      if (glued && !junk(glued[1], c, asian, marks)) kept.push(glued[1]);
      kept.push(GONE);
    }
    // A mark with no letters between two removed words (", " in "ραпdα -n૦νe| , c૦m") was part of them.
    for (let i = 1; i < kept.length - 1; i++) if (kept[i - 1] === GONE && kept[i + 1] === GONE && !LETTER.test(kept[i])) kept[i] = GONE;
    t = kept.join(" ");
    for (const re of c.phrases) t = t.replace(re, (m) => { const shown = m.split(GONE).join(" ").replace(/\s+/g, " ").trim(); if (shown) note(shown); return " "; });
    return t.split(GONE).join(" ");
  }

  // ---- Signs a voice has no word for ----------------------------------------------------------------
  // 20℃ is said as 20°C, № 5 as number 5, ™ not at all, 5² and 20 m² as squared, 10⁶ as to the power of 6 (a small figure
  // after a word is a note's mark: left alone).
  const SQUARED = /(?<=(?:^|[^\p{L}\p{N}])(?:[\d.,]*\d|\d*(?:[a-z]|mm|cm|km|ft|in|mi|mc)))\s?([²³])(?!\p{N})/giu;
  const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  const signs = (t) => (/[℃℉№™℠]/.test(t) ? t.replace(/℃/g, "°C").replace(/℉/g, "°F").replace(/№\s?(?=\d)/g, "number ").replace(/(?<=[\p{L}\p{N}])[™℠]/gu, "") : t);
  const powers = (t) => (/[⁰¹²³⁴-⁹]/.test(t) ? t.replace(SQUARED, (_, x) => (x === "²" ? " squared" : " cubed"))
    .replace(/(?<=\d)(⁻?)([⁰¹²³⁴-⁹]{1,2})/g, (_, minus, x) => ` to the power of ${minus ? "minus " : ""}${Array.from(x, (ch) => RAISED.indexOf(ch)).join("")}`) : t);

  // ---- Sound effects: ~BOOM~, ~SHUA~SHUA~, or one capitalised word repeated (BOOM BOOM) ------------
  // said as words: "Boom!", "Shua, shua!". A shouted sentence in capitals is not an effect (capsDown).
  function effects(t) {
    const s = t.trim();
    let words = null;
    if (/^~[^~]+~$/.test(s)) words = [s.replace(/~/g, "").trim()];
    else if (/^~[^~\s]+(?:~\s*[^~\s]+)+~?$/.test(s)) words = s.split("~").map((x) => x.trim()).filter(Boolean);
    else if (/^[A-Z]{3,}(?:[ -][A-Z]{3,})*[.!]*$/.test(s)) {
      words = s.replace(/[.!]+$/, "").split(/[ -]/);
      if (new Set(words).size > 1 || isAbbreviation(words[0], "", "")) words = null;
    }
    if (!words || !words.length || !words.some((w) => LETTER.test(w))) return t;
    const out = words.map((w) => (w === w.toUpperCase() ? w.toLowerCase() : w)).join(", ");
    return out.charAt(0).toUpperCase() + out.slice(1) + "!";
  }

  // ---- ALL-CAPS words as ordinary words --------------------------------------------------------
  // "YOU DID WHAT?" goes to the voice in lower case (it stumbles on capitals); a sentence start keeps
  // its capital, "I'LL" keeps its I. Left alone: Roman numerals of I V X, a word right after a number ("9 AM", "300 BC"),
  // the letters of a code ("GV-K990"), a rank ("SSS-rank"), and abbreviations (BR-26, 2026-12-22): the ones below, and two
  // to five letters without a vowel (FTL, CCTV; also LED and UPS) between words that are not capitals. A list, not a rule, for those with a
  // vowel: a book full of HONG, DENG and HUA would have its sounds spelled out.
  const CAPS_KEEP = new Set(("VIP WSA OK TV DNA CEO USA UK "
    + "ABC ADHD AFK AI AKA AOE API ASAP ATM BBC BBQ BIOS CFO CIA CIO CNN CPR CPU CTO DIY DJ DOA DVD ECG EEG EKG EMP EMT ESP ETA EU EXP FAQ FBI FIFA GIF GMO GPA GPS GPU GUI HIV HR HTML HUD IBM ICBM ICU ID IED IMF IOU IPO IQ IRS "
    + "ISBN ISO ISP JFK JPEG KFC LAPD LCD LLC MBA MMO MMORPG MRI NASA NATO NBA NBC NGO NHS NPC NSA NYC NYPD OCD OMG PDF PHD PR PSA PTSD PVE PVP RNA RPG SMS SOS SSD SUV TNT UAV UFO UI UN UNESCO UNICEF URL USB UV VPN VR "
    + "WIFI WTF WWI WWII XO XP YMCA").split(" "));
  const ROMAN = /^X{0,3}(?:IX|IV|V?I{0,3})$/;
  const NO_VOWEL = /^[B-DF-HJ-NP-TV-XZ]{2,5}$/;
  const NOISE = /([FHMNRSZ])\1|^(?:[BCGKPS]R|[CGPST]H|CK|MR|MRS|MS|DR|ST|JR|SR|VS|MT|LT|SGT|CPT|H?RN?GH|NGH|HM+|HMP[FH]|PST|PSH+T?|SHT|TSK|TCH|PF+T?|ZT)$/;   // sounds (GRRR, BZZT, HMPH), and the ones a voice says as words (MR, DR)
  function isAbbreviation(w, before, after) {
    if (CAPS_KEEP.has(w)) return true;
    if (w === "US") return /\b[Tt]he\s$/.test(before);
    if (/^S{2,3}$/.test(w)) return /^[- ](?:rank|level|grade|tier|class)/i.test(after);
    return (w === "LED" || w === "UPS" || (NO_VOWEL.test(w) && !NOISE.test(w))) && !/[A-Z]{2,}[^A-Za-z0-9]*$/.test(before) && !/^[^A-Za-z0-9]*[A-Z]{2,}/.test(after);
  }
  function capsDown(t) {
    return t.replace(/(^|[^A-Za-z0-9])([A-Z][A-Z'’]*[A-Z])(?![A-Za-z0-9])/g, (m, pre, w, at, all) => {
      const before = all.slice(0, at + pre.length), after = all.slice(at + m.length);
      if (ROMAN.test(w) || /\d(?:\s?|-)$/.test(before) || /^-[A-Z]*\d/.test(after)) return m;
      if (isAbbreviation(w.replace(/['’]S$/, ""), before, after)) return pre + w.replace(/(['’])S$/, "$1s");
      let low = w.toLowerCase();
      const b = before.replace(/[\s"'”’)\]~*-]+$/, "");
      if (/^i['’]/.test(low)) low = "I" + low.slice(1);
      else if (!b || /[“‘"(\[]$/.test(b) || /[.!?…:]$/.test(b)) low = low.charAt(0).toUpperCase() + low.slice(1);
      return pre + low;
    });
  }

  // ---- The comma after a speech verb -------------------------------------------------------------
  // "said spreading its fins": the voice swallows "said"; with the comma good punctuation would have it
  // says it. Only speech verbs, only before an -ing action word (not "said nothing", not "continued walking").
  const VERBS = "said|asked|replied|added|muttered|spoke|stated|explained|answered|questioned|agreed|murmured|wondered|whispered|chuckled|laughed|confirmed|shouted|inquired|suggested|admitted|guessed|sighed|exclaimed|responded|remarked|commented|noted|declared|announced|yelled|cried|growled|snapped|grumbled|mumbled|retorted|insisted|warned|reminded|promised|joked|scoffed|sneered|snorted|greeted|reckoned|exhaled|recalled|analyzed|assessed|chirped|urged|pleaded|begged|protested|complained|interjected|interrupted|echoed|repeated|concluded|observed|mused|pondered|stammered|stuttered|hissed|roared|bellowed|screamed|shrieked|groaned|moaned|gasped|giggled|snickered|taunted|teased|mocked|boasted|praised|cursed|scolded|lamented|cheered|advised|cautioned|instructed|ordered|commanded|demanded|requested|proposed|offered|informed|reported|revealed|clarified|elaborated|argued|countered|claimed|asserted|acknowledged|conceded|assured|reassured|swore|vowed";
  const NOT_ACTIONS = "nothing|something|anything|everything|during|being|thing|king|morning|evening|ring|bring|spring|string|sibling|darling|willing|ceiling|wing|sing|sting|swing|cling|fling|sling|wring";
  const SPEECH_COMMA = new RegExp(`\\b(${VERBS})\\s+(?!(?:${NOT_ACTIONS})\\b)([a-z]{3,}ing)\\b`, "g");
  const speechComma = (t) => t.replace(SPEECH_COMMA, "$1, $2");

  // ---- Spelling replacements ------------------------------------------------------------------
  // [from, to] pairs: whole words, capitals ignored, a capital first letter kept ("Qi" -> "Chee"); a
  // mark with no letters or digits ("-", ",") is changed wherever it is.
  const spellings = new WeakMap();
  function spellingRules(list) {
    if (!Array.isArray(list)) return [];
    if (spellings.has(list)) return spellings.get(list);
    const out = [];
    for (const pair of list) {
      const from = Array.isArray(pair) ? String(pair[0] || "").trim() : "";
      if (!from) continue;
      const to = String(pair[1] == null ? "" : pair[1]);
      const body = escape(from).replace(/\s+/g, BS + "s+");
      try {
        if (!LETTER.test(from)) out.push({ re: new RegExp(body, "g"), to, mark: true });
        else out.push({ re: new RegExp("(?<![\\p{L}\\p{N}])" + body + "(?![\\p{L}\\p{N}])", "giu"), to: to.trim() });
      } catch (e) { if (typeof g.log === "function") g.log("text", `spelling replacement not usable: ${from}`); }
    }
    spellings.set(list, out);
    return out;
  }
  // A mark rule leaves digits' own marks alone (D14: with "Read numbers as words" off, "1,000" and
  // "2026-10-19" stay as they are, and so does the minus of "-5"); with it on the digits are words by now.
  const DIGIT = /\d/, WORDCH = /[\p{L}\p{N}]/u;
  const numberMark = (m, at, s) => { const a = s[at - 1] || "", b = s[at + m.length] || ""; return DIGIT.test(b) && (DIGIT.test(a) || (m.trim() === "-" && !WORDCH.test(a))); };
  function replacements(t, list) {
    for (const r of spellingRules(list)) {
      t = t.replace(r.re, (m, ...rest) => {
        if (r.mark) { const s = rest[rest.length - 1], at = rest[rest.length - 2]; return numberMark(m, at, s) ? m : r.to; }
        return r.to && /^\p{Lu}/u.test(m) ? r.to.charAt(0).toUpperCase() + r.to.slice(1) : r.to;
      });
    }
    return t;
  }

  const ENDS = /[.!?…]["'”’)\]]*$/;
  const asianStop = (s) => (/[.!?…。！？]["'”’」』）】)\]]*$/.test(s) ? s : s.replace(/[\s,;:—–，；：、-]+$/, "") + "。");
  const endStop = (s) => (ENDS.test(s) ? s : s.replace(/[\s,;:—–-]+$/, "") + ".");
  const speakable = (t) => LETTER.test(String(t || ""));

  const DEFAULTS = { skipWatermarks: true, rules: null, spelling: [], capsAsWords: true, numbersToWords: true };
  function options(settings) {
    const s = settings || g.SETTINGS;
    return { skipWatermarks: s.get("skipWatermarks"), rules: s.get("watermarkRules") || null, spelling: s.get("spelling"), capsAsWords: s.get("capsAsWords"), numbersToWords: s.get("numbersToWords") };
  }

  // opts.lang (2026-12-20, OTHER-LANGUAGES.md): the piece is in another script's language ("zh", "ja", "ru" ...: pieces.js
  // gives each piece the language of its script), said by a voice for that language: it takes the Chinese path below (the
  // watermark words rules only, never the Characters list, which holds Greek and Cyrillic; no English number words,
  // capitals or speech-verb commas), ending in "。" when it is Chinese, Japanese or Korean, else in ".".
  function clean(raw, opts) {
    const o = Object.assign({}, DEFAULTS, opts);
    const skipped = [];
    let t = signs(String(raw == null ? "" : raw).normalize("NFC").replace(ZERO_WIDTH, "").replace(/&nbsp;/gi, " "));   // NFC: "e" + accent (as Macs store it) is one letter
    const cjk = isAsian(t), asian = cjk || !!o.lang;
    if (o.skipWatermarks) t = skipWatermarks(t, compile(o.rules), skipped, asian, o.marks);
    if (asian) {   // the steps below are about English: numbers as English words, capitals, speech verbs
      t = replacements(t.replace(/[~_<>]/g, " ").replace(/\[\d{1,2}\]/g, ""), o.spelling).replace(/\s+/g, " ").trim();
      return { text: speakable(t) ? (cjk ? asianStop(t) : endStop(t)) : t, skipped };
    }
    t = powers(t).replace(/_/g, " ").replace(/\[\d{1,2}\]/g, "")
      .replace(/([a-z0-9][!?])(?=[A-Z])/g, "$1 ")
      .replace(/(^|\s)<\s(?=\d)/g, "$1less than ").replace(/(^|\s)>\s(?=\d)/g, "$1more than ")
      .replace(/[<>]/g, " ");
    t = effects(t);
    if (o.capsAsWords) t = capsDown(t);
    t = speechComma(t);
    if (o.numbersToWords && g.NUMBERS) t = g.NUMBERS.speak(t);
    t = replacements(t.replace(/~/g, ""), o.spelling);
    t = t.replace(/\s+/g, " ").trim();
    if (speakable(t)) t = endStop(t);
    return { text: t, skipped };
  }

  g.TEXT = {
    RULES, VERBS, compile, junk, marked, effects, capsDown, speechComma, replacements, endStop, speakable, options, clean,
    speech: (raw, opts) => clean(raw, opts).text,
  };
})();
// pieces.js: a chapter to the list of pieces to read. PIECES.build({ n, title, text: [paragraphs] },
// opts) gives { pieces, before, skipped }: the pieces, how many there were before joining, and the
// watermarks text.js removed. Each paragraph is a piece; a long one is cut at sentence ends (opts.
// maxChars, 600 by default; the browser-voice step passes 220 for online voices), and never mid-
// sentence at a fixed length: an over-long sentence is cut at a comma, semicolon or dash with no tail
// under 40 characters (BUGS 10). The title is piece 0 when opts.readTitle (as "Chapter N. Title"; it
// never joins). Then Jon's joining rule (opts.joinShort): a piece of five words or fewer joins the
// piece before it, and so on along a run of short pieces; a short piece at the start of a chapter (or
// after a pause piece) joins forward onto the next; joining crosses paragraphs. A piece:
//   { id, chapter, parts: [{ para, from, to, text, speech, words }], text, speech, pause, words, title? }
// id = "chapter:para:from-to" (parts joined by "+"); from-to is the span in the paragraph (-1 = the
// title); text is what is shown, speech what the voice gets (text.js); words counts the shown words
// less any watermarks; pause is true when nothing can be said (a line of "***": half a second of
// silence, never sent to the voice); a paragraph that was only a watermark is dropped.
// PIECES.split(piece) gives a joined piece back as one piece per part.
// PIECES.chunks(speech) cuts a piece's speech into the chunks the voice makes it in (step 5c): whole
// sentences packed up to CHUNK characters, a chunk under CHUNK_MIN merged into its shorter neighbour
// when that stays under CHUNK + CHUNK_MIN / 2; a chunk never breaks a sentence (an over-long one stays
// whole), and the small tag after a closing speech mark ("…?" asked the cat.) never starts one: it goes with the speech
// before it (2026-12-22). The piece stays one piece on the page and in the stream; the player makes the chunks in
// parallel and appends each as it is ready.
// Other languages (2026-12-20, OTHER-LANGUAGES.md; the Voice Kit's rule): each piece has a `lang`, the language of its
// script (null for Latin letters: the reading voice's own; "zh", "ja", "ko", "ru" ...), and a paragraph span that mixes
// scripts is cut where the script changes (scriptRuns), so the player can give each piece to a voice for its language.
// Pieces join only with pieces of the same language. The watermark guard: in a span, a run of a script the watermark
// rules call junk (TEXT's Characters list: Greek, Cyrillic ...) is a language of its own only when it is real text
// (whole words of that script, two words or four letters at least); else it stays with the text around it, whose
// rules remove it as before. opts.langs: false keeps the old pieces (no lang, no cut).
// Narrator Experimental (2026-12-22, who.js, cast.js): opts.lines, the lines of the chapter with who says each, cuts a
// paragraph where another person speaks. Such a piece carries `who` (a person's id; none = the narrator), and as far as the
// text says so `mood`, `loud`, `pace`, `sound`; its speech is without the speech marks. Every piece of such a chapter says
// what follows it (`end`: "join" the same sentence goes on, "clause", "sentence", "para"), for the player's pauses (the
// contract with voice-system: system-review\book-reader.md, 3 G). Pieces join only when the same person says them the same way.
// Without opts.lines nothing changes: the same pieces, the same ids.
(function () {
  const SHORT = 5;        // words; a piece of this many or fewer joins its neighbour
  const TAIL = 40;        // characters; a cut inside a sentence leaves no tail shorter than this
  const CHUNK = 120, CHUNK_MIN = 60;   // characters; the sentence chunks the voice gets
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

  // A span of t with the whitespace at its ends left out, or null when nothing is left.
  function trim(t, from, to) {
    while (from < to && /\s/.test(t[from])) from++;
    while (to > from && /\s/.test(t[to - 1])) to--;
    return to > from ? { from, to } : null;
  }

  // The sentences of t as spans. An end is . ! ? … (with closing quotes or brackets) before a space or
  // the end of the text, except after an initial or a common abbreviation.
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

  // Pack spans in order into pieces of at most max characters; a span longer than max goes through `over`.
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

  // The spans of a text split at a regex (the separator stays with the part before it).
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

  // An over-long sentence: cut at clause marks, then (a clause still too long) at spaces; a short last
  // piece takes words back from the one before it, which keeps at least four.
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

  // A paragraph as piece spans: whole when it fits in max characters, else whole sentences packed.
  function cut(t, max) {
    t = String(t);
    const whole = trim(t, 0, t.length);
    if (!whole) return [];
    max = limit(t, max);
    if (whole.to - whole.from <= max) return [whole];
    return pack(t, sentences(t), max, (s) => cutLong(t, s, max));
  }

  function finish(p) {
    p.id = p.chapter + ":" + p.parts.map((x) => `${x.para}:${x.from}-${x.to}`).join("+");
    // Its place in the chapter in one line, growing from piece to piece (the title before the first paragraph): the player's recast needs it.
    const a = p.parts[0], z = p.parts[p.parts.length - 1]; p.from = (a.para + 1) * 1e6 + a.from; p.to = (z.para + 1) * 1e6 + z.to;
    p.text = p.parts.map((x) => x.text).join(" ");
    p.speech = p.parts.map((x) => x.speech).filter(Boolean).join(" ");
    p.words = p.parts.reduce((n, x) => n + x.words, 0);
    p.pause = !globalThis.TEXT.speakable(p.speech);
    return p;
  }

  // ---- The language of a piece (2026-12-20; the Voice Kit's pieces.js, with the reader's watermark guard) -------------
  // A voice says one language, so each piece goes to a voice for its own. The language is told by the script of the
  // letters: Chinese characters (Japanese when kana are among them), Hangul, Cyrillic, Greek, Arabic, Hebrew, Thai and
  // the scripts of India and its neighbours. Latin letters, and scripts not listed, are the reading voice's own (null).
  // The main script decides the small runs: in mostly Chinese (or other) text a short run of Latin letters (an "AI", a
  // name: two words, 12 letters at most) stays with it; in mostly Latin text one lone letter of another script stays
  // with the Latin. A Chinese character counts as 2.5 letters when the main script is weighed. Digits, spaces and
  // punctuation go with the run before them.
  const SCRIPTS = [["Latin", null], ["Han", "cjk", "Hiragana", "Katakana"], ["Hangul", "ko"], ["Cyrillic", "ru"], ["Greek", "el"], ["Arabic", "ar"], ["Hebrew", "he"], ["Thai", "th"],
    ["Devanagari", "hi"], ["Bengali", "bn"], ["Tamil", "ta"], ["Telugu", "te"], ["Kannada", "kn"], ["Malayalam", "ml"], ["Gujarati", "gu"], ["Gurmukhi", "pa"], ["Sinhala", "si"],
    ["Georgian", "ka"], ["Armenian", "hy"], ["Khmer", "km"], ["Lao", "lo"], ["Myanmar", "my"], ["Ethiopic", "am"]];
  const classOf = (s) => [s[0]].concat(s.slice(2)).map((n) => `\\p{sc=${n}}`).join("");
  const SCRIPT_RE = new RegExp(SCRIPTS.map((s) => `([${classOf(s)}]+)`).join("|"), "gu");
  const SCRIPT_OF = SCRIPTS.map((s) => new RegExp(`[${classOf(s)}]`, "u"));     // a letter of script k
  const LANG_NAME = { zh: "Chinese", ja: "Japanese", ko: "Korean", ru: "Russian", el: "Greek", ar: "Arabic", he: "Hebrew", th: "Thai", hi: "Hindi", bn: "Bengali", ta: "Tamil", te: "Telugu",
    kn: "Kannada", ml: "Malayalam", gu: "Gujarati", pa: "Punjabi", si: "Sinhala", ka: "Georgian", hy: "Armenian", km: "Khmer", lo: "Lao", my: "Burmese", am: "Amharic",
    es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese", nl: "Dutch", sv: "Swedish", pl: "Polish", tr: "Turkish" };      // (in Latin letters: the language of the whole book, opts.bookLang; lang.js finds it)
  const KANA = /[\p{sc=Hiragana}\p{sc=Katakana}]/u, LETTER = /\p{L}/u;
  const langName = (l) => LANG_NAME[l] || String(l || "");
  // t -> [{ from, to, lang }] covering all of t, in order. junk: the watermark rules' Characters (TEXT.compile(rules).chars),
  // or null when website junk is not skipped: a run of such a script stays only when it is real text (the guard above).
  function scriptRuns(t, junk) {
    t = String(t);
    const runs = [];
    SCRIPT_RE.lastIndex = 0;
    for (let m; (m = SCRIPT_RE.exec(t)); ) {
      let k = 1;
      while (m[k] === undefined) k++;
      const lang = SCRIPTS[k - 1][1], last = runs[runs.length - 1];
      if (last && last.lang === lang) { last.to = m.index + m[0].length; last.letters += m[0].length; last.words++; }
      else runs.push({ from: m.index, to: m.index + m[0].length, lang, k: k - 1, letters: m[0].length, words: 1 });
    }
    // The guard: a run the watermark rules would remove is no language of its own unless it is real text.
    if (junk) {
      const glued = (r) => {     // a word of the run holds a letter of another script ("ραпdα", "Йᴏνê1,сòМ")
        const re = /\S+/g; let m;
        while ((m = re.exec(t))) {
          if (m.index >= r.to) break;
          if (m.index + m[0].length <= r.from) continue;
          for (const ch of m[0]) if (LETTER.test(ch) && !SCRIPT_OF[r.k].test(ch)) return true;
        }
        return false;
      };
      let changed = false;
      for (const r of runs) {
        if (r.lang === null || r.lang === "cjk" || !junk.test(t.slice(r.from, r.to))) continue;
        if (!glued(r) && (r.words >= 2 || r.letters >= 4)) continue;
        r.lang = null; r.k = 0; changed = true;
      }
      if (changed) for (let j = 1; j < runs.length; j++) if (runs[j].lang === runs[j - 1].lang) { const a = runs[j - 1], b = runs[j]; a.to = b.to; a.letters += b.letters; a.words += b.words; runs.splice(j, 1); j--; }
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
  // A paragraph's span as its parts by script, in the paragraph's characters: [{ from, to, lang }] (one when all one script).
  function byScript(para, s, junk) {
    const runs = scriptRuns(para.slice(s.from, s.to), junk);
    if (runs.length === 1) return [{ from: s.from, to: s.to, lang: runs[0].lang }];
    const out = [];
    for (const r of runs) { const x = trim(para, s.from + r.from, s.from + r.to); if (x) out.push({ from: x.from, to: x.to, lang: r.lang }); }
    return out.length ? out : [{ from: s.from, to: s.to, lang: null }];
  }
  // The watermark rules' Characters as one regex, when website junk is skipped (opts.text: TEXT.options()).
  const junkOf = (text) => { const T = globalThis.TEXT; if (!T || (text && text.skipWatermarks === false)) return null; try { return T.compile(text && text.rules).chars || null; } catch (e) { return null; } };

  function build(ch, opts) {
    const o = Object.assign({ readTitle: true, joinShort: true, maxChars: 600, text: undefined, langs: true }, opts);
    const TEXT = globalThis.TEXT;
    const paras = ch.text || ch.paras || [];
    const skipped = [], seen = new Set();
    const items = [];
    const junk = o.langs ? junkOf(o.text) : null;
    if (junk && TEXT.marked && TEXT.marked(paras, o.text && o.text.rules)) o.text = Object.assign({}, o.text, { marks: true });   // a language with extra letters (Azerbaijani): its words are no junk
    const byPara = new Map();                      // the chapter's lines, by paragraph (only paragraphs where somebody speaks)
    for (const l of o.lines || []) { if (!byPara.has(l.p)) byPara.set(l.p, []); byPara.get(l.p).push(l); }
    const nth = new Map();                         // line -> which spoken line of its paragraph (1, 2 ...), kept on its pieces as `said`
    for (const [i, ls] of byPara) { if (!ls.some((l) => l.kind)) byPara.delete(i); else ls.filter((l) => l.kind).forEach((l, k) => nth.set(l, k + 1)); }
    const make = (para, from, to, shown, title, lang, line) => {
      lang = lang || o.bookLang || null;                   // a Spanish book: what is not in another script is Spanish
      const c = TEXT.clean(line && line.kind ? unquote(shown) : shown, lang ? Object.assign({}, o.text, { lang }) : o.text);
      for (const w of c.skipped) if (!seen.has(w)) { seen.add(w); skipped.push(w); }
      if (!c.text && c.skipped.length && TEXT.speakable(shown)) return null;      // only a watermark: nothing to read
      const spoken = c.skipped.reduce((s, w) => s.split(w).join(" "), c.skipped.length ? shown.normalize("NFC") : shown);     // the words that count: not the watermarks
      const p = { chapter: ch.c != null ? ch.c : ch.n, parts: [{ para, from, to, text: shown, speech: c.text, words: words(spoken) }], lang: lang || null };
      if (title) p.title = true;
      if (line && line.who) for (const k of WAYS) if (line[k]) p[k] = line[k];
      if (nth.has(line)) p.said = nth.get(line);
      return finish(p);
    };
    if (o.readTitle && ch.title && ch.heading !== false) {      // a file name or a part label is not read aloud (library)
      const title = String(ch.title);
      const plain = /^chapter\s+\d+\b/i.test(title) || ch.n == null || asian(title);   // "Chapter N." only when the chapter has a number
      const runs = o.langs ? byScript(title, { from: 0, to: title.length }, junk) : [{ from: 0, to: title.length, lang: null }];
      if (runs.length === 1) {
        const p = make(-1, 0, title.length, plain ? title : `${o.bookLang ? "" : "Chapter "}${ch.n}. ${title}`, true, runs[0].lang);
        if (p) items.push(p);
      } else {                                                  // a title in two scripts: a title piece for each
        if (!plain && runs[0].lang !== null) { const p = make(-1, 0, 0, `${o.bookLang ? "" : "Chapter "}${ch.n}.`, true, null); if (p) items.push(p); }
        runs.forEach((r, j) => {
          const shown = title.slice(r.from, r.to);
          const p = make(-1, r.from, r.to, !plain && j === 0 && r.lang === null ? `${o.bookLang ? "" : "Chapter "}${ch.n}. ${shown}` : shown, true, r.lang);
          if (p) items.push(p);
        });
      }
    }
    paras.forEach((para, i) => {
      const text = String(para);
      for (const line of byPara.get(i) || [null]) {
        for (const s of line ? cut(text.slice(line.from, line.to), o.maxChars).map((y) => ({ from: y.from + line.from, to: y.to + line.from })) : cut(para, o.maxChars)) {
          for (const x of o.langs ? byScript(text, s, junk) : [{ from: s.from, to: s.to, lang: null }]) {
            const p = make(i, x.from, x.to, text.slice(x.from, x.to), false, x.lang, line);
            if (p) items.push(p);
          }
        }
      }
    });
    const pieces = o.joinShort ? join(items) : items;
    if (o.lines) pieces.forEach((p, k) => { p.end = endOf(p, pieces[k + 1]); });
    return { pieces, before: items.length, skipped };
  }

  // How a piece is said, beside its words: the same for two pieces that join, kept when a joined piece is split.
  const WAYS = ["who", "mood", "loud", "pace", "sound"];
  const waysOf = (p) => { const o = {}; for (const k of WAYS) if (p[k]) o[k] = p[k]; return o; };
  const sameWay = (a, b) => WAYS.every((k) => (a[k] || "") === (b[k] || ""));
  const unquote = (t) => t.replace(/^\s*["“„«‹「『'‘]+\s*/, "").replace(/\s*["”“»›」』'’]+\s*$/, "");
  // What follows a piece: another paragraph, or more of the same one (by its last sign).
  function endOf(p, next) {
    const a = p.parts[p.parts.length - 1], b = next && next.parts[0];
    if (!b || p.title || b.para !== a.para) return "para";
    const t = a.text.replace(/["”“»›」』'’)\]\s]+$/, "");
    return /[.!?…。！？]$/.test(t) ? "sentence" : /[,;:，；：、—–]$/.test(t) ? "clause" : "join";
  }

  // Jon's rule. The title and pause pieces stand alone and end a run; pieces in other languages join only their own.
  function join(items) {
    const out = [];
    for (const p of items) {
      const last = out[out.length - 1];
      if (last && !last.title && !last.pause && !p.title && !p.pause && (last.lang || null) === (p.lang || null) && sameWay(last, p) && !last.said && !p.said && (p.words <= SHORT || last.words <= SHORT)) {
        last.parts.push(...p.parts);
        finish(last);
      } else out.push(p);
    }
    return out;
  }

  const split = (piece) => piece.parts.map((part) => finish({ chapter: piece.chapter, parts: [part], lang: piece.lang || null, ...(piece.title ? { title: true } : {}), ...waysOf(piece) }));

  // For the chunks: the sentences, each small tag after a closing speech mark joined to its speech, whatever the size (up to
  // TAG_ROOM characters in all, for a tag that runs on and on). A tag starts with a small letter, or names who speaks
  // ("Lin Mu asked."); in Chinese and Japanese with a word of saying close by.
  const TAG_ROOM = 300, SPEECH_END = /["'”’」』]$/;
  const ASIAN_TAG = /^(?:と|って|[^。！？，、：；“「『]{0,12}?[说道问喊叫答笑叹吼説問])/;
  let namedTag = null;
  function isTag(s) {
    if (/^\p{Ll}/u.test(s) || ASIAN_TAG.test(s)) return true;
    if (!namedTag && globalThis.TEXT && TEXT.VERBS) namedTag = new RegExp(`^(?:[^\\s,.!?]+\\s+){1,4}(?:${TEXT.VERBS})\\b`);
    return !!namedTag && s.length <= 60 && namedTag.test(s);
  }
  function withTags(t, spans) {
    const out = [];
    for (const s of spans) {
      const last = out[out.length - 1];
      if (last && s.to - last.from <= TAG_ROOM && SPEECH_END.test(t.slice(last.from, last.to)) && isTag(t.slice(s.from, s.to))) last.to = s.to;
      else out.push({ from: s.from, to: s.to });
    }
    return out;
  }

  // The chunks of a speech text: [{ from, to, text }] in its characters (one chunk when it fits).
  function chunks(speech, max) {
    const t = String(speech || ""), lim = limit(speech, max || CHUNK), min = Math.round(lim / 2);
    const whole = trim(t, 0, t.length);
    if (!whole) return [];
    const out = whole.to - whole.from <= lim ? [whole] : pack(t, withTags(t, sentences(t)), lim, null);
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
    // A chunk with nothing to say ("…", a lone dash) joins its shorter neighbour whatever the size: a
    // voice must never be sent it (PLAN: a line with nothing to speak is never sent; P14).
    const say = (c) => !globalThis.TEXT || globalThis.TEXT.speakable(t.slice(c.from, c.to));
    for (let i = 0; i < out.length && out.length > 1; i++) {
      if (say(out[i])) continue;
      const prev = out[i - 1], next = out[i + 1];
      const a = prev && (!next || prev.to - prev.from <= next.to - next.from) ? i - 1 : i;
      out.splice(a, 2, { from: out[a].from, to: out[a + 1].to });
      i = a - 1;
    }
    return out.map((s) => ({ from: s.from, to: s.to, text: t.slice(s.from, s.to) }));
  }

  function options(settings) {
    const s = settings || globalThis.SETTINGS;
    return { readTitle: s.get("readTitle"), joinShort: s.get("joinShort"), maxChars: 600, text: globalThis.TEXT.options(s), bookLang: (globalThis.BOOK && BOOK.lang) || "" };
  }

  globalThis.PIECES = { build, split, cut, chunks, sentences, words, asian, limit, options, scriptRuns, byScript, langName, LANG_NAME, SHORT, TAIL, CHUNK, CHUNK_MIN };
})();
// who.js: who says what, and how, found by rules alone, no AI (2026-12-22, Jon: "Narrator voice and all character voices are
// separated"; the design: Projects\system-review\book-reader.md, part 3). Pure functions; Node runs them in the tests.
//   WHO.segments(paras)          each paragraph cut at its speech marks: [{ p, from, to, kind }], kind "say" (spoken words, their
//                                marks included), "think" ('single quotes', a thought) or "" (the narrator). Speech marks of
//                                every kind: " " “ ” „ “ « » 「 」 『 』; a long speech whose mark is closed paragraphs later;
//                                marks round a term, a title or a sound are not speech.
//   WHO.scan(found, paras, c)    gathers the names of a chapter (c: its number) into `found` (WHO.found() to begin with)
//   WHO.people(found)            the people of the book, most lines first: [{ id, name, also, sex, said, n, first }]: sex "man",
//                                "woman" or "" by the title and the pronouns near the name; first: the chapter first met.
//   WHO.style(found)             where the book puts the names: "" (beside the speech) or "after" (in the paragraph after it)
//   WHO.lines(paras, people, style)   (style left out: this chapter alone decides) the segments with who says them: + { who (a person's id, "" = nobody known: the narrator), how,
//                                sure 0-1, mood, loud, pace, sound }. how: "tag" (a name with a word of saying), "beat" (the
//                                person who acts in the same paragraph), "he" (he / she, resolved), "turns" (two people
//                                taking turns), "" (nobody found).
// Only what the text says is acted: "she whispered" gives loud "whisper"; nothing said = calm (all four empty).
// Names are found by their capitals next to words of saying; in Chinese by what stands before 说 and 道 again and again.
(function () {
  const OPEN = { "“": "”", "\"": "\"", "„": "“", "«": "»", "「": "」", "『": "』", "‹": "›" };
  const HAN = /\p{sc=Han}/u, WORDCH = /[\p{L}\p{N}]/u;
  // Words of saying, and what each says about how it is said (VOICE: loud, mood, pace, sound; {} = said plainly).
  const V = (loud, mood, sound, pace) => { const o = {}; if (loud) o.loud = loud; if (mood) o.mood = mood; if (sound) o.sound = sound; if (pace) o.pace = pace; return o; };
  const plain = "said says say asked asks replied replies answered answers added adds continued continues explained explains spoke speaks told tells responded responds remarked remarks inquired questioned declared announced stated states agreed agrees ordered interrupted suggested urged repeated admitted insisted began offered noted observed concluded corrected confirmed protested retorted countered reminded reassured informed instructed commented clarified revealed reported recalled greeted warned wondered thought mused pondered guessed prompted pressed quipped uttered greeted finished accused argued vowed swore boasted lied joked pointed gulped stuttered chimed interjected complained praised";
  const VOICE = Object.fromEntries(plain.split(" ").map((w) => [w, {}]));
  for (const [how, words] of [
    [V("whisper"), "whispered whispers breathed"],
    [V("soft"), "muttered mutters murmured murmurs mumbled mumbles"],
    [V("shout"), "shouted shouts yelled yells roared roars bellowed bellows screamed screams hollered howled shrieked thundered"],
    [V("loud", "surprised"), "yelped squealed squeaked"],
    [V("loud"), "exclaimed exclaims called calls cried cries declared proclaimed blurted"],
    [V("", "angry"), "snapped snaps growled growls snarled snarls barked barks hissed hisses scolded cursed demanded demands spat grumbled"],
    [V("", "crying"), "sobbed sobs wept weeps wailed wails whimpered"],
    [V("", "sad"), "pleaded pleads begged begs lamented mourned"],
    [V("", "", "sigh"), "sighed sighs"],
    [V("", "happy", "laugh"), "laughed laughs giggled giggles cackled gurgled"],
    [V("", "happy", "chuckle"), "chuckled chuckles"],
    [V("", "happy"), "cheered cheers joked jokes teased teases grinned beamed chirped smiled"],
    [V("", "sarcastic"), "sneered sneers scoffed scoffs mocked jeered smirked snorted"],
    [V("", "surprised", "gasp"), "gasped gasps"],
    [V("", "", "groan"), "groaned groans moaned"],
    [V("", "afraid"), "stammered stammers stuttered stutters quavered"],
    [V("", "tender"), "cooed soothed purred comforted"],
  ]) for (const w of words.split(" ")) VOICE[w] = how;
  const ADVERB = {};
  for (const [how, words] of [
    [V("whisper"), "whisperingly inaudibly"], [V("soft"), "softly quietly gently lowly weakly faintly"], [V("loud"), "loudly firmly"],
    [V("", "angry"), "angrily furiously irritably bitterly harshly"], [V("", "happy"), "happily cheerfully joyfully excitedly brightly playfully proudly gleefully"],
    [V("", "sad"), "sadly gloomily mournfully sorrowfully"], [V("", "afraid"), "nervously fearfully anxiously timidly shakily"], [V("", "sarcastic"), "sarcastically dryly mockingly"],
    [V("", "tender"), "tenderly lovingly warmly kindly"], [V("", "", "", "slow"), "slowly hesitantly sleepily tiredly"], [V("", "", "", "fast"), "quickly hurriedly hastily breathlessly urgently"],
  ]) for (const w of words.split(" ")) ADVERB[w] = how;
  const SAY = Object.keys(VOICE).join("|"), SAY2 = `(?:${SAY}|went on|let out|spoke up|cut in|called out|cried out)`;
  // Words with a capital that are no names: they start sentences, or are titles of nobody in particular.
  const NOT_NAME = new Set(("The A An And But Or So Yet If When While As At In On Of To For From With By After Before Then Now There Here This That These Those It Its He She They We You I His Her Their My Your Our Not No Yes What Who Why How Where Which One Two Three Four Five Some Many Most All Every Each Even Just Only Once Since Because Although Though However Still Suddenly Finally Perhaps Maybe Seeing Hearing Looking Having Being Knowing Chapter God Oh Ah Hey Well Okay OK Such Another Other Others Both Either Neither Nobody Everyone Everybody Someone Anyone Nothing Something Everything Upon Until Without Within Under Over Through During Despite Instead Meanwhile Moreover Besides Indeed Naturally Obviously Clearly Apparently Unfortunately Fortunately Sigh Hmm Huh Good Great Let Lets Please Thank Thanks Sorry Never Always Again Soon Today Tomorrow Yesterday Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December").split(" "));
  // Titles before a name, and what they say about the person.
  const TITLE = { mr: "man", sir: "man", lord: "man", king: "man", prince: "man", emperor: "man", brother: "man", uncle: "man", father: "man", grandfather: "man", grandpa: "man", duke: "man", baron: "man", mister: "man",
    mrs: "woman", ms: "woman", miss: "woman", lady: "woman", queen: "woman", princess: "woman", empress: "woman", sister: "woman", aunt: "woman", mother: "woman", grandmother: "woman", grandma: "woman", madam: "woman", madame: "woman", mistress: "woman", duchess: "woman",
    dr: "", doctor: "", professor: "", captain: "", general: "", commander: "", master: "", elder: "", senior: "", junior: "", old: "", young: "", little: "", big: "", crown: "", saint: "",
    count: "man", wizard: "man", knight: "man", countess: "woman", witch: "woman", nurse: "", mayor: "", judge: "", detective: "", inspector: "", officer: "", sergeant: "", colonel: "", major: "", admiral: "", president: "", chief: "", coach: "" };
  // Titles that name one person when only one in the book has them ("the mayor" is Mayor Plume), and people without a name
  // ("the moon sobbed"): words written small that are nobody in particular.
  const ALONE = new Set("king queen prince princess emperor empress duke duchess baron count countess captain general commander professor doctor wizard witch mayor judge detective inspector sergeant colonel admiral president".split(" "));
  const ANYBODY = new Set("man woman boy girl men women boys girls guy lady gentleman guard guards soldier soldiers other others one ones voice voices crowd people person stranger figure kid kids child children baby group rest first second third last latter former youth youngster elder elders disciple disciples speaker leader boss owner servant maid waiter clerk driver doctor nurse teacher student students brother sister father mother son daughter uncle aunt husband wife couple pair trio two three four five villager villagers everyone audience team player players members member enemy enemies opponent attendant merchant customer host hostess expert experts master old young same next least most whole end point time way moment".split(" "));
  const NAME = "(?:(?:Mr|Mrs|Ms|Dr|St|Prof)\\. )?[A-Z][\\p{L}'’-]+(?: (?:of |the |de |von |van )?[A-Z][\\p{L}'’-]+){0,3}";
  const NAME_G = new RegExp(NAME, "gu"), bare = (s) => s.replace(/['’]s?$/, "").replace(/['’]s$/, "");
  const words = (m) => { const w = bare(m).replace(/^(\w+)\. /, "$1 ").split(" "); while (w.length && (NOT_NAME.has(w[0]) || !/^[A-Z]/.test(w[0]))) w.shift(); while (w.length && !/^[A-Z]/.test(w[w.length - 1])) w.pop(); return w; };

  // ---- Paragraphs cut at their speech marks -------------------------------------------------------------------------
  const THINK = /(?:^|[\s(—–-])(['‘])(?=[\p{L}])/gu;       // an opening single mark: a letter after it, nothing glued before it
  function segments(paras) {
    const out = [];
    let open = "";                         // the closing mark of a speech that runs on into the next paragraph
    // A straight mark that stays open: the speech goes on when one of the next paragraphs holds the lost closing mark (an odd
    // number of marks, none at its start); else it was only forgotten.
    const marks = (x) => (String(x || "").match(/"/g) || []).length;
    const goesOn = (p) => { for (let q = p + 1; q < Math.min(paras.length, p + 5); q++) { if (/^\s*"/.test(paras[q] || "")) return false; const n = marks(paras[q]); if (n) return n % 2 === 1; } return false; };
    paras.forEach((raw, p) => {
      const t = String(raw || "");
      let at = 0, close = "";
      const mine = [];
      const push = (from, to, kind) => { while (from < to && /\s/.test(t[from])) from++; while (to > from && /\s/.test(t[to - 1])) to--; if (to > from && WORDCH.test(t.slice(from, to))) mine.push({ p, from, to, kind }); };
      if (open && !OPEN[t.trimStart()[0]]) close = open;       // (each paragraph of a long speech opens its mark again, or simply goes on)
      open = "";
      for (let i = 0; i < t.length; i++) {
        const ch = t[i];
        if (!close) { if (OPEN[ch] && !(ch === "\"" && /\d/.test(t[i - 1] || "") && /[\s.,)]|$/.test(t[i + 1] || ""))) { push(at, i, ""); at = i; close = OPEN[ch]; } }
        else if (ch === close) { push(at, i + 1, "say"); at = i + 1; close = ""; }
      }
      if (close) { push(at, t.length, "say"); if (close !== "\"" || goesOn(p)) open = close; } else push(at, t.length, "");
      // Marks round a term, a title or a sound: few words, no end mark inside, in the middle of a sentence.
      for (const s of mine) if (s.kind === "say" && isTerm(t, s)) s.kind = "";
      // Thoughts between single marks: a whole sentence ('Where did it go?'), not an apostrophe.
      const cut = [];
      for (const s of mine) {
        if (s.kind) { cut.push(s); continue; }
        let a = s.from;
        THINK.lastIndex = Math.max(0, s.from - 1);
        for (let m; (m = THINK.exec(t)) && m.index < s.to; ) {
          const b = m.index + m[0].length - 1, endMark = m[1] === "‘" ? "’" : "'";
          let e = b + 1;
          for (; e < s.to; e++) if (t[e] === endMark && /[.!?,…—-]/.test(t[e - 1]) && !/[\p{L}]/u.test(t[e + 1] || "")) break;
          if (b < a || e >= s.to || t.slice(b, e).split(/\s+/).length < 2) continue;
          if (b > a) cut.push({ p, from: a, to: b, kind: "" });
          cut.push({ p, from: b, to: e + 1, kind: "think" });
          a = e + 1; THINK.lastIndex = a;
        }
        if (a < s.to) cut.push({ p, from: a, to: s.to, kind: "" });
      }
      // Joined again where nothing changes, trimmed, empty ones gone.
      for (const s of cut) {
        while (s.from < s.to && /\s/.test(t[s.from])) s.from++;
        while (s.to > s.from && /\s/.test(t[s.to - 1])) s.to--;
        if (s.to <= s.from || !WORDCH.test(t.slice(s.from, s.to))) continue;
        const last = out[out.length - 1];
        if (last && last.p === p && !last.kind && !s.kind) last.to = s.to; else out.push(s);
      }
    });
    return out;
  }
  const BEFORE_SAY = new RegExp(`(?:\\b${SAY2}\\b[^.!?]{0,30}[,:]|\\b(?:said|says|asked|asks|replied|shouted|yelled|whispered|muttered)|[:：，]|道|说|說|問|问|喊|叫)$`);
  function isTerm(t, s) {
    const inner = t.slice(s.from + 1, s.to - (/[”"」』»›]$/.test(t.slice(s.from, s.to)) ? 1 : 0)).trim(), before = t.slice(0, s.from).trimEnd(), after = t.slice(s.to).trimStart();
    const n = HAN.test(inner) ? inner.length / 2 : inner.split(/\s+/).length;
    if (n > 6 || inner.length > 40 || /[.,!?…—。！？，～~-]$/.test(inner)) return false;
    if (BEFORE_SAY.test(before)) return false;
    if (before && !/[.!?…。！？"”」』]$/.test(before)) return true;
    return /^\p{Ll}/u.test(after) && !new RegExp(`^(?:he|she|they|i|it|the|a|an|his|her|came|${SAY})\\b`, "i").test(after);
  }

  // ---- The people of a book -----------------------------------------------------------------------------------------
  const found = () => ({ names: new Map(), low: new Map(), roles: new Map(), zh: new Map(), chapters: 0, inside: 0, behind: 0 });
  const TAG_A = new RegExp(`(${NAME}),? (?:\\p{Ll}+ly |then |also |finally |suddenly |quickly )?${SAY2}\\b`, "gu"), TAG_B = new RegExp(`\\b${SAY2} (?:the |old |young )?(${NAME})`, "gu");
  const ROLE_G = /\b[Tt]he (\p{Ll}{3,})\b/gu, ROLE_A = new RegExp(`\\b[Tt]he (?:\\p{Ll}+ )?(\\p{Ll}{3,}) (?:\\p{Ll}+ly )?${SAY2}\\b`, "gu"), ROLE_B = new RegExp(`\\b${SAY2} the (?:\\p{Ll}+ )?(\\p{Ll}{3,})\\b`, "gu");
  const HE = /\b(he|his|him|himself|she|her|hers|herself)\b/, HE_NEXT = /^[^.!?]{0,60}[.!?]\s+(He|She|His|Her)\b/, HE_SAYS = new RegExp(`^\\s*[,-]?\\s*(he|she) ${SAY2}\\b`), man = (w) => /^(?:he|his|him|himself)$/i.test(w);
  const ZH_SAY = "(?:说道|說道|问道|問道|笑道|答道|喊道|叫道|怒道|叹道|冷声道|低声道|轻声道|大声道|开口道|回答道|说|說|问|問|喊|道)";
// No name begins with these, and none holds one of the small words of grammar (ZH_GRAM).
  const ZH_NOT = /^(?:大家|众人|对方|于是|然后|接着|忽然|突然|连忙|立刻|如果|因为|所以|自己|心中|心里|一个|两人|三人|老人|男人|女人|少年|少女|男子|女子|虽然|毕竟|现在|淡淡|即便|旁边|一旁|按照|按理|之前|一道|此刻|此时|随着|随后|随即|开口|当即|当下|喃喃|低声|轻声|大声|高声|沉声|冷声|厉声|甚至|毫不|再次|继续|面对|否则|如今|其中|同时|难道|本来|原来|刚才|方才|直接|可以|缓缓|慢慢|微微|轻轻|有人|至于|对于|关于|与此|紧接|片刻|良久|终于|似乎|仿佛|显然|当然|果然|竟然|居然|依旧|仍然|依然|虽说|要知|早知|哪怕|无论|不过|只是|但是|见状|闻言|听到|看到|想到|说完|话音|笑着|点头|摇头|皱眉|抬头|转头|回头|冷笑|微笑|苦笑|大笑|有些|有点|今天|今日|明天|昨天|时间|时候|这时|那时|若是|倘若|假如|除了|除非|通过|根据|作为|身为|身后|身旁|身边|面前|眼前|前方|后方|远处|四周|周围|下方|上方|空中|最后|最终|首先|其次|另外|此外|总之|反正|好在|幸好|可惜|也许|或许|恐怕|大概|应该|必须|需要|无奈|激动|恭敬|颤声|怒吼|声音|急忙|暗自|低沉|如实|惊讶|惊恐|惊怒|幽幽|下意识|语气|为首|认真|欣喜|淡笑|淡然|淡定|抱拳|咬牙|凝重|谨慎|安慰|随口|小心|紧张|好奇|惊声|诧异|解释|冷漠|冷静|平静|平淡|高兴|高呼|疑惑|愤怒|温和|温柔|严肃|郑重|满意|满脸|赶忙|赶紧|主动|故意|继而|纷纷|齐声|一脸|一边|一声)/, ZH_GRAM = /[的了是不也都而且但或这那他她它我你您们着过还很更最又再只被把让给没会能有在与和及其之]/;
  // The family names most Chinese people have, and what stands at the end of a title: somebody without either must speak often to be a person.
  const ZH_FAMILY = new Set("王李张張刘劉陈陳杨楊黄黃赵趙吴吳周徐孙孫马馬朱胡郭何高林罗羅郑鄭梁谢謝宋唐许許韩韓冯馮邓鄧曹彭曾肖萧蕭田董袁潘于蒋蔣蔡余杜叶葉程苏蘇魏吕呂丁任沈姚卢盧姜崔钟鍾谭譚陆陸汪范金石廖贾賈夏韦韋付方白邹鄒孟熊秦邱江尹薛闫阎段雷侯龙龍史陶黎贺賀顾顧毛郝龚邵万萬钱錢严嚴覃武戴莫孔向汤湯楚墨慕凌洛柳宫穆纪纪柯尤巫燕冷云雲风風花欧歐司上皇诸諸令独獨南东東西北玄青紫黑红紅蓝赤小老阿".split("")), ZH_TITLE = /(?:子|人|者|老|祖|帝|皇|王|主|君|尊|圣|仙|神|魔|师|兄|弟|姐|妹|哥|叔|伯|爷|婆|娘|母|父|爹|妈|爸|长|官|将|军|士|兽|龙|熊|狐|狼)$/;
  const ZH_LEAD = /^(?:但|而|却|只见|见|听|当|就|于是|此时|这时|此刻|随后|随即|一旁的?|旁边的?|身旁的?|前方的?)+(?=[\p{sc=Han}]{2})/u;
  function scan(f, paras, c) {
    const nth = f.chapters++;
    const see = (n) => { let r = f.names.get(n); if (!r) f.names.set(n, r = { n: 0, said: 0, he: 0, she: 0, first: c }); return r; };
    const role = (n) => { let r = f.roles.get(n); if (!r) f.roles.set(n, r = { n: 0, said: 0, he: 0, she: 0, first: c }); return r; };
    const S = segments(paras);
    S.forEach((s, i) => {                  // where this book puts the names: beside the speech, or in the paragraph after it (style())
      if (s.kind) { const b = S[i + 1]; if (b && !b.kind && b.p === s.p + 1 && !(S[i - 1] && S[i - 1].p === s.p && !S[i - 1].kind) && (HAN.test(paras[b.p]) ? /^[^。！？]{0,30}?(?:道(?=[，。：:！]|$)|说|问|喊|开口)/.test(String(paras[b.p]).slice(b.from, b.to)) : LATER.test(String(paras[b.p]).slice(b.from, b.to).split(/(?<=[.!?…])\s/)[0]))) f.behind++; }
      else if (((S[i - 1] && S[i - 1].kind && S[i - 1].p === s.p) || (S[i + 1] && S[i + 1].kind && S[i + 1].p === s.p)) && (HAN.test(paras[s.p]) ? ZH_BEFORE.test(String(paras[s.p]).slice(s.from, s.to)) || ZH_AFTER.test(String(paras[s.p]).slice(s.from, s.to)) : SAID.test(String(paras[s.p]).slice(s.from, s.to)))) f.inside++;
    });
    let end = null, endP = -9;             // who ended a paragraph: The moon giggled. / "Stop!" HE gurgled.
    let last = null, lastP = -1;           // who spoke in this paragraph: "I dream," said Mimi. "It sings," SHE added.
    for (const s of S) {
      if (s.kind) continue;
      const t = String(paras[s.p]).slice(s.from, s.to);
      if (HAN.test(t)) { const i = S.indexOf(s), a = S[i - 1], b = S[i + 1]; scanZh(f, paras, s, t, c, (a && a.kind && s.p - a.p <= 1) || (b && b.kind && b.p - s.p <= 1)); zhSex(f, t, nth); continue; }
      if (s.p !== lastP) { last = null; lastP = s.p; }
      const again = last && HE_SAYS.exec(t);
      if (again) { if (again[1] === "he") last.he += 2; else last.she += 2; }
      else if (end && s.p === endP + 1 && !last) { const g = HE_SAYS.exec(t); if (g) { if (g[1] === "he") end.he++; else end.she++; } }
      for (const m of t.matchAll(NAME_G)) {
        const w = words(m[0]);
        if (!w.length) continue;
        const r = see(w.join(" "));
        r.n++;
        // he or she: in the same sentence after the name, or as the first word of the next one ("said Bolt. He put ...")
        const rest = t.slice(m.index + m[0].length, m.index + m[0].length + 160), same = rest.split(/[.!?]/)[0], g = HE.exec(same) || HE_NEXT.exec(rest);
        if (g) { if (man(g[1])) r.he++; else r.she++; }
      }
      const small = t.includes("he ");
      if (small) for (const m of t.matchAll(ROLE_G)) { const x = ALONE.has(m[1]) || !ANYBODY.has(m[1]) ? role(m[1]) : null; if (!x) continue; x.n++; const g = HE.exec(t.slice(m.index + m[0].length, m.index + m[0].length + 160).split(/[.!?]/)[0]); if (g) { if (man(g[1])) x.he++; else x.she++; } }
      for (const R of [TAG_A, TAG_B]) for (const m of t.matchAll(R)) { const w = words(m[1]); if (!w.length) continue; const r = see(w.join(" ")); r.said++; if (!last) last = r; const g = /^[.!]\s+(He|She)\b/.exec(t.slice(m.index + m[0].length)); if (g) { if (g[1] === "He") r.he++; else r.she++; } }      // "said Mimi. She yawned.": surely she
      if (small) for (const R of [ROLE_A, ROLE_B]) for (const m of t.matchAll(R)) if (ALONE.has(m[1]) || !ANYBODY.has(m[1])) { const r = role(m[1]); r.said++; if (!last) last = r; }
      if (s.to >= String(paras[s.p]).trimEnd().length) {
        const z = t.split(/(?<=[.!?])\s+/).pop(), m = /^(?:And |But |Then )?[Tt]he (\p{Ll}{3,})\b/u.exec(z), k = m ? null : new RegExp(`^${NAME}`, "u").exec(z), w = k && words(k[0]);
        end = m && !ANYBODY.has(m[1]) ? role(m[1]) : w && w.length ? see(w.join(" ")) : null; endP = s.p;
      }
      if (nth % 8 === 0) for (const w of t.match(/\b[a-z]{2,}\b/g) || []) f.low.set(w, (f.low.get(w) || 0) + 1);      // words written small: "having" is no name
    }
    return f;
  }
  // A name in Chinese: what stands before a word of saying, beside a speech or in the paragraph before or behind one. The word alone
  // (道, 说) also ends 知道, 难道, 或者说 ...: those are no speaking.
  const ZH_SAY1 = "(?:[\\p{sc=Han}]{0,4}?(?:说道|說道|问道|問道|(?<![知难難味通街频頻轨軌管隧霸])道|开口|喊|叫|喝|吼)|说|說|问|問)";
  const ZH_S1 = new RegExp(`(?:^|[，。！？；\\s])([\\p{sc=Han}]{2,4}?)${ZH_SAY1}[：:，,。]?\\s*$`, "u"), ZH_S2 = new RegExp(`^[，,]?\\s*([\\p{sc=Han}]{2,4}?)${ZH_SAY1}(?=[：:，,。！]|$)`, "u");
  const ZH_S3 = new RegExp(`^\\s*[\\p{sc=Han}]{2,4}[^。！？]{0,30}?(?:${ZH_SAY1})(?=[：:，,。！]|$)`, "u");                                      // 陈小鱼抬起头，轻轻说道。
  function scanZh(f, paras, s, t, c, beside) {
    if (!beside) return;
    let m = ZH_S1.exec(t) || ZH_S2.exec(t);
    if (!m && ZH_FAMILY.has(t.trimStart()[0])) m = ZH_S3.exec(t);
    if (!m) return;
    const whole = m[0].replace(/^[，。！？；,\s]+/, "").replace(ZH_LEAD, "");
    for (const k of [2, 3, 4]) { const n = whole.slice(0, k); if (n.length < k || !/^\p{sc=Han}+$/u.test(n) || ZH_NOT.test(n) || ZH_GRAM.test(n) || /[道说說笑问問喊叫吼声聲抬点點摇搖看走站转轉皱皺淡低沉缓緩拿伸望盯咬握拍坐起回听聽见見想跑]$/.test(n)) break;
      let r = f.zh.get(n); if (!r) f.zh.set(n, r = { n: 0, said: 0, he: 0, she: 0, first: c, exact: 0 }); r.n++; r.said++; if (new RegExp(`^${ZH_SAY1}(?:[：:，,。！]|\\s*$)`, "u").test(whole.slice(k)) && /^(?:说|說|问|問|道|笑|开口|喊|叫|喝|吼)/.test(whole.slice(k))) r.exact++;
      const g = /[他她]/.exec(String(paras[s.p]).slice(s.from + m.index + m[0].length).replace(/[“「][^”」]*[”」]?/g, "").slice(0, 40)); if (g) { if (g[0] === "他") r.he++; else r.she++; } }
  }
  // He or she, in Chinese: the first 他 or 她 behind a name that is known already, in the same sentence or at the start of the next.
  function zhSex(f, t, nth) {
    if (!f.zhRe || nth >= f.zhRe.at + 12) { const l = Array.from(f.zh).filter(([n, x]) => x.said >= 3 && ZH_FAMILY.has(n[0])).map(([n]) => n).sort((a, b) => b.length - a.length).slice(0, 400); f.zhRe = { at: nth, re: l.length ? new RegExp(l.join("|"), "gu") : null }; }
    if (!f.zhRe.re) return;
    for (const m of t.matchAll(f.zhRe.re)) {
      const rest = t.slice(m.index + m[0].length, m.index + m[0].length + 50), one = rest.split(/[。！？]/), g = /[他她](?!们)/.exec(one[0]) || /^[他她](?!们)/.exec(one[1] || "");
      if (!g) continue;
      const other = f.zhRe.re.source && rest.slice(0, g.index).match(f.zhRe.re); if (other) continue;                   // (somebody else is named in between)
      const r = f.zh.get(m[0]); if (g[0] === "他") r.he++; else r.she++;
    }
  }
  const sexOf = (r, name) => { const t = TITLE[String(name).split(" ")[0].toLowerCase()]; const few = r.n <= 12 ? 1 : 2; return t || (r.he >= few && r.he > 2 * r.she ? "man" : r.she >= few && r.she > 2 * r.he ? "woman" : ""); };
  // min: how often a name must have spoken to be a person (2; 1 for a single chapter, before the whole book was looked at).
  function people(f, min) {
    const small = (w) => (f.low.get(w.toLowerCase()) || 0) * 8;
    const ok = [];
    for (const [name, r] of f.names) {
      if (r.said < (min || 2) || r.said / r.n < 0.02) continue;
      const ws = name.split(" "), common = ws.every((w) => small(w) > 0.2 * r.n);      // "Having", "Qi": as often written small
      if (common && (r.said < 5 || r.said / r.n < 0.05)) continue;
      ok.push(Object.assign({ name }, r));
    }
    for (const [name, r] of f.zh) {
      if (r.said < (min || 3)) continue;
      const longer = Array.from(f.zh).some(([o, x]) => o !== name && o.startsWith(name) && x.said >= 0.7 * r.said);      // "王小" is the start of "王小明"
      if (longer) continue;
      if (!min && f.chapters > 8 && !ZH_FAMILY.has(name[0]) && r.said < (ZH_TITLE.test(name) ? 4 : 15)) continue;
      if (name.length > 2 && (f.zh.get(name.slice(0, 2)) || { said: 0 }).said > 3 * r.said) continue;
      if (name.length > 2 && [2, 3].some((k) => k < name.length && (f.zh.get(name.slice(0, k)) || { said: 0 }).said > 1.3 * r.said) && r.exact < 0.3 * r.said) continue;      // "陈寒淡淡" is 陈寒, who speaks calmly
      ok.push(Object.assign({ name, zh: true }, r));
    }
    // People without a name: in a story of a few chapters two lines are enough, in a long book (where "the fox" may be many
    // foxes) many.
    for (const [w, r] of f.roles) if (!ALONE.has(w) && r.said >= (f.chapters <= 3 ? 2 : 40) && r.n && r.said <= 2 * r.n && r.said >= 0.15 * r.n && !f.names.has(w[0].toUpperCase() + w.slice(1))) ok.push(Object.assign({ name: "The " + w, role: w }, r));
    ok.sort((a, b) => b.said - a.said || b.n - a.n);
    // One person, two names: "Captain Whiskers" and "Whiskers", "Mimi" and "Mimi Snow": the short one belongs to the long one
    // when only one long one holds it.
    const out = [], by = new Map();
    for (const x of ok) {
      const ws = x.name.split(" ");
      const kin = x.zh || x.role ? [] : out.filter((o) => { if (o.role) return false; const a = o.name.split(" "), long = a.length >= ws.length ? a : ws, short = long === a ? ws : a; if (long.length === short.length) return false; if (short.length === 2 && short[0].toLowerCase() in TITLE && long[0] === short[0] && long[long.length - 1] === short[1]) return true; const rest = long.slice(0, long.length - short.length); return (long.slice(-short.length).join(" ") === short.join(" ") && rest.every((w) => w.toLowerCase() in TITLE)) || (short.length === 1 && short[0].length > 2 && long[0] === short[0] && !(long[0].toLowerCase() in TITLE)); });
      if (kin.length === 1) { const o = kin[0]; o.also.push(x.name); for (const k of ["said", "n", "he", "she"]) o[k] += x[k]; o.first = Math.min(o.first, x.first); by.set(x.name, o); continue; }
      const o = Object.assign({}, x, { also: [] });
      out.push(o); by.set(x.name, o);
    }
    // "Whiskers" too rare to be a person alone, but "Captain Whiskers" is one: another name of his.
    for (const o of out) {
      const ws = o.name.split(" "), rest = ws.slice(1).join(" "), r = rest && ws[0].toLowerCase() in TITLE && !by.has(rest) ? f.names.get(rest) : null;
      if (!r || !r.said) continue;
      o.also.push(rest); by.set(rest, o);
      for (const k of ["said", "n", "he", "she"]) o[k] += r[k];
      o.first = Math.min(o.first, r.first);
    }
    // A longer form said once only ("Captain Barnaby Rust" of Captain Rust): another name of that person.
    for (const [name, r] of f.names) {
      const w = name.split(" ");
      if (!r.said || by.has(name) || w.length < 3 || !(w[0].toLowerCase() in TITLE)) continue;
      const own = out.filter((o) => { const a = o.name.split(" "); return a.length === 2 && a[0] === w[0] && a[1] === w[w.length - 1]; });
      if (own.length !== 1) continue;
      const o = own[0]; o.also.push(name); by.set(name, o);
      for (const k of ["said", "n", "he", "she"]) o[k] += r[k];
      o.first = Math.min(o.first, r.first);
    }
    // "the mayor" is Mayor Plume when no other mayor is in the book: what was seen beside the word belongs to Plume.
    // (Not in a book of hundreds of chapters: there the mayor of today is not the one of last year.)
    if (f.chapters <= 200) for (const [w, r] of f.roles) if (ALONE.has(w)) { const own = out.filter((o) => o.name.split(" ").length > 1 && o.name.split(" ")[0].toLowerCase() === w); if (own.length === 1) { const o = own[0]; o.alias = w; for (const k of ["said", "n", "he", "she"]) o[k] += r[k]; o.first = Math.min(o.first, r.first); } }
    const ids = new Set();
    return out.sort((a, b) => b.said - a.said || b.n - a.n).map((o) => {
      let id = o.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40) || "x", k = 2;
      const base = id; while (ids.has(id)) id = `${base}-${k++}`;
      ids.add(id);
      return { id, name: o.name, also: o.also, sex: sexOf(o, [o.name, ...o.also].find((n) => TITLE[n.split(" ")[0].toLowerCase()]) || o.name), said: o.said, n: o.n, first: o.first, ...(o.role || o.alias ? { role: o.role || o.alias } : {}) };
    });
  }

  // ---- Who says each line -------------------------------------------------------------------------------------------
  // A look-up made once per list of people: every name (and other name) -> the person.
  const looked = new WeakMap();
  function lookUp(list) {
    let L = looked.get(list);
    if (L) return L;
    const names = new Map(), zh = [];
    for (const x of list) for (const n of [x.name, ...(x.also || [])]) { if (HAN.test(n)) zh.push([n, x]); else names.set(n, x); }
    zh.sort((a, b) => b[0].length - a[0].length);
    // People called by a word written small ("the moon", "the mayor"): that word gets a capital before the look-up, no more.
    const small = list.filter((x) => x.role);
    for (const x of small) { const w = x.role[0].toUpperCase() + x.role.slice(1); if (!names.has(w)) names.set(w, x); }
    looked.set(list, L = { names, zh, roles: small.length ? new RegExp(`\\b([Tt]he (?:\\p{Ll}+ )?)(${small.map((x) => x.role).join("|")})\\b`, "gu") : null });
    return L;
  }
  // The first person named in t from `from` on: { x (the person), at, own ("Bolt's ...") }, or null.
  function personIn(t, L, from = 0) {
    if (L.zh.length && HAN.test(t)) { let best = null; for (const [n, x] of L.zh) { const at = t.indexOf(n, from); if (at >= 0 && (!best || at < best.at)) best = { x, at, own: t[at + n.length] === "的" }; } return best; }
    NAME_G.lastIndex = from;
    for (let m; (m = NAME_G.exec(t)); ) {
      const w = words(m[0]);
      for (let n = w.length; n > 0; n--) for (let i = 0; i + n <= w.length; i++) { const x = L.names.get(w.slice(i, i + n).join(" ")); if (x) return { x, at: m.index, end: m.index + bare(m[0]).length, own: /['’]s?$/.test(m[0]) && !new RegExp(`^ ?${SAY2}`).test(t.slice(m.index + m[0].length)) }; }
    }
    return null;
  }
  const TAG_1 = new RegExp(`(?:^|[.!?,;:]\\s*|\\b)(${NAME}|[Hh]e|[Ss]he)\\b(?:['’]s)?(?:,? [\\p{Ll}'’-]+){0,3}? (${SAY2})\\b`, "u"), TAG_2 = new RegExp(`^\\s*[,-]?\\s*(${SAY2}) (?:the |old |young )?(${NAME}|he|she)\\b`, "u");
  const HIS_VOICE = new RegExp(`(${NAME})['’]s (?:\\p{Ll}+ )?(?:voice|words|answer|reply|shout|laugh)`, "u");
  const TAG_3 = new RegExp(`^\\s*(${NAME}|[Hh]e|[Ss]he) (?:\\p{Ll}+ ){0,3}?${SAY2}\\b`, "u");
  // "he turned toward Mimi and asked": Mimi stands behind such a word, so somebody else is asking: whoever the sentence began with.
  const TOWARD = /\b(?:toward|towards|at|to|with|for|of|from|by|behind|beside|near|on|upon|over|about|before|past|after|against|facing|beckoned|patted|asked|told|let|made|saw|watched)\s+$/i, WHOM = new RegExp(`(?:^|[^\\p{L}])(${NAME}|[Hh]e|[Ss]he)(?![\\p{L}])`, "u");
  // The paragraph behind a speech may tell who spoke ("As soon as Bolt spoke, Mimi ...") or only who heard it ("Hearing this, Mimi ...").
  const SPOKE_1 = new RegExp(`^(?:As soon as|The moment|The instant|When|Once|After|Just as|No sooner had) (${NAME}|[Hh]e|[Ss]he)(?:['’]s (?:words|voice|question|answer))?(?: had| has)?(?: just| finally)? (?:spoke|spoken|said|finished|asked|fell|ended|stopped|uttered|opened)\\b`, "u"), HEARD = new RegExp(`^(?:Upon |On |After )?[Hh]earing (?:(${NAME})['’]s|(?:this|that|these|those|the|his|her|it|what)\\b)`, "u");
  // The first person of a text who does something, not one who is looked at or turned to ("Looking at Bolt, he said": he is not Bolt).
  function doer(t, L) { for (let from = 0; ;) { const y = personIn(t, L, from); if (!y || !y.end || !TOWARD.test(t.slice(0, y.at))) return y; from = y.end; } }
  const BODY = /^['’]s? (?:\p{Ll}+ )?(?:eyes?|eyebrows?|brows?|eyelids?|face|hands?|fingers?|lips|mouth|smile|voice|gaze|expression|heart|head|body|jaw|throat|cheeks|ears|shoulders|breath|tone|paws?|tail|whiskers)\b/u;
  // The same in Chinese: whom the first sentence of the paragraph behind a speech is about, and whether it tells of speaking.
  const ZH_SPOKE = /道(?=[，。：:！]|$)|说|說|問|问|喊|叫|答|开口|出声|嗓|声音|语气|吼|骂|喝/, ZH_BODY = /^的(?:声音|语气|目光|眼|脸|嘴|眉|心|手|身|神|表情|笑|头|呼吸|瞳)/;
  function zhSubject(s, L) {
    const one = String(s).split(/[。！？!?…]/)[0], y = personIn(one.slice(0, 22), L), he = /(?:^|[，,])(?:只见|此时|这时|随即|而|但)?([他她])(?!们)/.exec(one.slice(0, 16));
    if (y && (!he || y.at < he.index) && !(y.own && !ZH_BODY.test(one.slice(y.at + y.x.name.length)))) return { x: y.x, he: "", say: ZH_SPOKE.test(one) };
    return he ? { x: null, he: he[1] === "她" ? "she" : "he", say: ZH_SPOKE.test(one) } : null;
  }
  const LATER = new RegExp(`^(?:[^,.!?"]{0,48}, )?(?:${NAME}|[Hh]e|[Ss]he) [^.!?]{0,60}?\\b${SAY2}\\b`, "u");
  const AFTER = new RegExp(`^(?:[^,.!?"]{0,48}, )?(${NAME}|[Hh]e|[Ss]he)(?![\\p{L}])`, "u"), SAID = new RegExp(`\\b${SAY2}\\b`);
  const ZH_BEFORE = new RegExp(`${ZH_SAY}[：:，,]?\\s*$`, "u"), ZH_AFTER = new RegExp(`^[，,]?\\s*[^，。！？“「]{0,14}?${ZH_SAY}`, "u");
  // How it is said, by the words of the tag: the verb, an adverb beside it, "in a low voice".
  function manner(x, verb) {
    const o = Object.assign({}, VOICE[verb] || {}), near = x.slice(0, 160);
    for (const m of near.matchAll(/\b\p{Ll}+ly\b/gu)) if (ADVERB[m[0]]) for (const [k, v] of Object.entries(ADVERB[m[0]])) if (!o[k]) o[k] = v;
    const v = /\b(?:in|with) (?:a |an )?(?:\p{Ll}+ )?(low|quiet|soft|gentle|weak|small|tiny|hushed|whispering|loud|booming|angry|sad|happy|cheerful|shaky|trembling|cold|warm|tender) (?:voice|tone|whisper|smile)/u.exec(near);
    if (v) { const w = v[1]; if (/low|quiet|soft|gentle|weak|small|tiny/.test(w)) o.loud = o.loud || "soft"; else if (/hushed|whispering/.test(w)) o.loud = "whisper"; else if (/loud|booming/.test(w)) o.loud = o.loud || "loud"; else if (/warm|tender/.test(w)) o.mood = o.mood || "tender"; else if (/shaky|trembling/.test(w)) o.mood = o.mood || "afraid"; else if (w !== "cold") o.mood = o.mood || (w === "cheerful" ? "happy" : w); }
    if (/^[^.!?]*,[^.!?]*\b(?:soft|softly|quiet|quietly)\b/.test(near) && (!o.loud || o.loud === "loud")) o.loud = "soft";      // "he called, deep and soft"
    return o;
  }
  // Does this book put the names behind the speech, in the next paragraph? "after" or "" (lines(paras, people, style)).
  const style = (f) => (f.behind >= 3 && f.behind * 2 >= f.inside ? "after" : "");
  function lines(paras, list, how0) {
    const L = lookUp(list || []), segs = segments(paras), byP = new Map();
    for (const s of segs) { s.who = ""; s.how = ""; s.sure = 0; if (!byP.has(s.p)) byP.set(s.p, []); byP.get(s.p).push(s); }
    const recent = [], when = new Map();   // the people acting or speaking, newest first; in which paragraph last
    const touch = (x, p) => { when.set(x, p); const i = recent.indexOf(x); if (i >= 0) recent.splice(i, 1); recent.unshift(x); if (recent.length > 8) recent.pop(); };
    let now = 0;
    // He or she: the last one of whom it is known; but somebody not known who came after them is meant first.
    const heShe = (w, not) => { const sex = /^he$/i.test(w) ? "man" : "woman", a = recent.find((x) => x.sex === sex && x !== not), b = recent.find((x) => !x.sex && x !== not); return a && b && now - when.get(b) <= 1 && when.get(a) < when.get(b) ? b : a || b || null; };
    // Some books put the name into the paragraph AFTER the speech ("What are they?" / Mimi looked at Bolt.). A chapter that does
    // so again and again is read that way; there, speeches one after another belong to one person, except a question and its answer.
    const all = paras.map((x) => (L.roles ? String(x || "").replace(L.roles, (m, a, b) => a + b[0].toUpperCase() + b.slice(1)) : String(x || "")));
    const only = (p) => { const m = byP.get(p); return !!m && m.length > 0 && m.every((s) => s.kind); };
    function subject(p) {
      const m0 = byP.get(p), t = all[p] || "";
      if (!m0 || !m0.length || m0[0].kind) return null;
      if (HAN.test(t)) return zhSubject(t.slice(m0[0].from, m0[0].to), L);
      const s = t.slice(m0[0].from, m0[0].to).split(/(?<=[.!?…])\s/)[0], sp = SPOKE_1.exec(s), hd = sp ? null : HEARD.exec(s);
      if (sp || (hd && hd[1])) { const w = sp ? sp[1] : hd[1], he = /^s?he$/i.test(w), y = he ? null : personIn(w, L); return y || he ? { x: y && y.x, he: he ? w : "", say: true } : null; }
      if (hd) return null;
      const m = AFTER.exec(s);
      if (!m || NOT_NAME.has(m[1].split(" ")[0]) && !/^s?he$/i.test(m[1])) return null;
      const say = SAID.test(s), he = /^s?he$/i.test(m[1]), y = he ? null : personIn(m[1], L);
      if (y && y.own && !BODY.test(s.slice(s.indexOf(m[1]) + bare(m[1]).length))) return null;
      return y || he ? { x: y && y.x, he: he ? m[1] : "", say } : null;
    }
    let inside = 0, behind = 0;
    for (const [p, mine] of byP) { if (!mine.some((s) => s.kind)) continue; if (!only(p)) { if (mine.some((s) => !s.kind && (HAN.test(all[p]) ? ZH_BEFORE : SAID).test(all[p].slice(s.from, s.to)))) inside++; } else { const y = subject(p + 1); if (y && y.say) behind++; } }
    const after = how0 !== undefined ? how0 === "after" : behind >= 2 && behind * 2 >= inside;
    let talk = [], lastP = -9;             // the speakers of the last paragraphs with speech, newest last
    for (const [p, mine] of byP) {
      now = p;
      const t0 = String(paras[p]), t = L.roles ? t0.replace(L.roles, (m, a, b) => a + b[0].toUpperCase() + b.slice(1)) : t0, qs = mine.filter((s) => s.kind), ns = mine.filter((s) => !s.kind), zh = HAN.test(t);
      let x = null, how = "", sure = 0, act = {};
      if (qs.length) {
        const take = (who, h, s) => { if (who && !x) { x = who; how = h; sure = s; } };
        if (zh) {
          for (const n of ns) { const a = t.slice(n.from, n.to); const front = ZH_BEFORE.test(a) || /[：:]\s*$/.test(a); if (x || !(front || ZH_AFTER.test(a))) continue; const y = personIn(front ? a.split(/[。！？；]/).filter((z) => z.trim()).pop() || a : a, L); if (y) take(y.x, "tag", 0.9); else if (/[他她]/.test(a)) take(heShe(a.includes("她") ? "she" : "he"), "he", 0.6); }
        } else {
          for (const n of ns) {                       // a name, or he / she, with a word of saying beside the speech
            const a = t.slice(n.from, n.to), m = TAG_1.exec(a), m2 = TAG_2.exec(a), to = m && !m2 ? a.slice(0, a.indexOf(m[1], m.index)) : "", whom = TOWARD.test(to) ? WHOM.exec(to.split(/[.!?]\s+/).pop()) : null, w = m2 ? m2[2] : whom ? whom[1] : m && m[1], verb = m2 ? m2[1] : m && m[2];
            if (!w) continue;
            const did = manner(a, verb);
            if (/^s?he$/i.test(w)) {
              let y = doer(a.slice(0, m2 ? 0 : m.index), L);
              for (const o of ns) if (!y && o.from < n.from) y = personIn(t.slice(o.from, o.to), L);
              if (!x) act = did;
              take(y ? y.x : heShe(w, (personIn(a.slice(0, m2 ? 0 : m.index), L) || {}).x), "he", y ? 0.8 : 0.6);
            } else {
              const y = personIn(w, L);
              if (y && how !== "tag") { x = y.x; how = "tag"; sure = 0.95; act = did; break; }
              if (!y && !x) act = did;                // said by somebody without a name here ("the guard whispered")
            }
          }
          if (!x) for (const n of ns) { const m = HIS_VOICE.exec(t.slice(n.from, n.to)), y = m && personIn(m[1], L); if (y) take(y.x, "tag", 0.85); }
        }
        const nobody = !x && !zh && ns.some((n) => { const a = t.slice(n.from, n.to); return new RegExp(`^\\s*[,-]?\\s*(?:the|a|an|another|one|someone|somebody) [^.!?]{0,40}?\\b${SAY2}\\b`, "iu").test(a) || new RegExp(`^\\s*[,-]?\\s*${SAY2} (?:the|a|an|another|one)\\b`, "u").test(a); });
        if (!nobody) {
          if (!x) for (const n of ns) { const a = t.slice(n.from, n.to), y = zh ? personIn(a, L) : doer(a, L); if (y && (!y.own || BODY.test(a.slice(y.end)))) { take(y.x, "beat", 0.75); break; } }
          if (!x && !zh) for (const n of ns) { const m = /\b(he|she)\b/i.exec(t.slice(n.from, n.to)); if (m) { take(heShe(m[1]), "he", 0.5); break; } }
          if (after && !x && !ns.length) {
            let q = p; while (only(q + 1)) { if (/[?？]["”»」]*$/.test(all[q].trim()) && !/[?？]["”»」]*$/.test(all[q + 1].trim())) { q = -1; break; } q++; }
            const y = q >= 0 ? subject(q + 1) : null, z = y && (y.x || heShe(y.he));
            if (z) take(z, y.say ? "tag" : "beat", y.say ? (y.x ? 0.9 : 0.7) : 0.6);
          }
          if (!x && !after && !ns.length && p - lastP <= 2 && talk.length >= 2) { const a = talk[talk.length - 1], b = talk.slice().reverse().find((y) => y && y !== a); if (a && b) take(b, "turns", 0.6); }
          if (!x && !after && !ns.length && p === lastP + 1 && talk.length === 1 && talk[0]) take(recent.find((y) => y !== talk[0]) || null, "turns", 0.4);
          if (!x && p > 0) { const was = byP.get(p - 1); if (was && !was.some((s) => s.kind) && /[:：,，]\s*$/.test(paras[p - 1])) { const y = personIn(String(paras[p - 1]).split(/[.!?。！？]\s*/).pop() || "", L); if (y) take(y.x, "beat", 0.7); } }
        }
        if (nobody) how = "nobody";                     // ("said the guard": surely somebody without a name here)
        // Two people in one paragraph: each speech with a name of its own right behind it is that person's.
        const own = new Map();
        if (!zh && qs.length > 1) {
          const names = new Set(); let last = null;
          for (const s of qs) {
            const n = mine[mine.indexOf(s) + 1], a = n && !n.kind ? t.slice(n.from, n.to) : "", m2 = TAG_2.exec(a), m1 = m2 ? null : TAG_3.exec(a), w = m2 ? m2[2] : m1 ? m1[1] : "", y = w && !/^s?he$/i.test(w) ? personIn(w, L) : null;
            if (y) { last = y.x; names.add(last); }
            if (last) own.set(s, last);
          }
          if (names.size < 2) own.clear();
        }
        for (const s of qs) {
          const y = own.get(s) || x;
          s.who = y ? y.id : ""; s.how = own.has(s) ? "tag" : how; s.sure = own.has(s) ? 0.9 : sure;
          Object.assign(s, act);
          const said = t.slice(s.from, s.to);
          if ((!s.loud || s.loud === "loud") && /\p{Lu}{4,}/u.test(said) && !/\p{Ll}/u.test(said) && /!/.test(said)) s.loud = "shout";       // "WATCH OUT!"
          if (/^(?:whisper|soft)$/.test(s.loud || "") && s !== qs[0] && /!["”»」]*$/.test(said) && /\p{Lu}{4,}/u.test(said)) delete s.loud;      // "Again," she breathed. "I want to go AGAIN!"
          if (s.kind === "think" && !s.loud) s.loud = "soft";
        }
        for (const s of qs.slice(1)) delete s.sound;                       // one sigh is enough
        if (p - lastP > 3) talk = [];
        talk.push(x); if (talk.length > 6) talk.shift();
        lastP = p;
      }
      for (const n of ns) { const y = personIn(t.slice(n.from, n.to), L); if (y) touch(y.x, p); }
      if (x) touch(x, p);
    }
    return segs;
  }

  globalThis.WHO = { segments, found, scan, people, style, lines, personIn: (t, list) => { const y = personIn(t, lookUp(list)); return y ? y.x : null; },
    MOODS: ["happy", "sad", "angry", "afraid", "surprised", "tender", "sarcastic", "crying", "tense"], LOUD: ["whisper", "soft", "loud", "shout"], PACE: ["slow", "fast"], SOUNDS: ["laugh", "chuckle", "sigh", "gasp", "cough", "sniff", "groan", "shush", "clear throat"] };
})();
// direct.js: the voice director. An AI model reads a text and says who speaks each line and how it sounds, so that every
// person of a story gets a voice and a mood (Jon, 2026-12-22; Projects\system-review\VOICE-MANAGER.md part 5, VOICE-EXPERIMENTS.md).
// Pure: no page, no network, no story of its own; any program that has paragraphs can use it (the Book reader first, then
// the Text editor). It writes the questions and reads the answers; asking is the program's business (through Home Link).
//   DIRECT.rules("short" | "long")            the rule book: the system prompt, always the same letters, always in front, so
//                                             that a model's memory of it can be kept ("the trained memory")
//   DIRECT.number(paras, segs, o)             the text with a number before each spoken line; segs: WHO.segments / WHO.lines;
//                                             o.hints: the rules' guess of the name behind the number. { text, lines: [{ n, p, k, text, seg }] }
//   DIRECT.start(o)                           the first question: { title, cast (known people), sofar, text, ask }
//   DIRECT.cast(), .lines(from, to, names, o), .describe(names), .sofar()
//                                             the questions: { say, grammar, read(answer) }. grammar: llama.cpp's GBNF, the only form
//                                             the answer can have. read: rows out of the answer, forgiving (it also reads the free form)
// One conversation for each chapter: rules · the text · the cast · the lines in portions. The text is read once only.
(function () {
  const VERSION = 1;
  const MOODS = ["happy", "sad", "crying", "angry", "afraid", "surprised", "tender", "sarcastic", "dramatic", "tense"];
  const LOUD = ["whisper", "soft", "loud", "shout"], PACE = ["slow", "fast"], SOUNDS = ["laugh", "chuckle", "sigh", "gasp", "sniff", "groan", "cough"];
  const SEX = ["man", "woman"], AGE = ["child", "teen", "young", "grown", "old"], KIND = ["human", "robot", "animal", "creature"], ACCENT = ["uk", "us"];
  const SOUND_OF = ["deep", "low", "high", "soft", "rough", "warm", "cold", "thin", "rich", "nasal", "breathy", "bright", "hollow", "metallic", "clear"];
  const TEMPER = ["calm", "lively", "shy", "proud", "kind", "stern", "nervous", "grand", "sly", "gentle", "wild", "dry", "cheerful", "gruff"];

  // ---- The rule book ------------------------------------------------------------------------------------------------
  const FORM = `You are the voice director of an audiobook. You get a piece of a story. Every spoken line in it has a number in front, like {7}"Hello." You decide who says each line and how it sounds. A program reads your answers, so you write rows in the form shown here and nothing else.

The question LINES 1-20 means: write one row for each number from 1 to 20.
A row is: the number, the name, then only the words that are needed, in this order: mood, loudness, speed, sound.
7 Mimi
8 Bolt afraid whisper
9 Captain Whiskers angry shout fast
10 Mimi sad soft slow sigh

Name: only names from the cast, written exactly as there. When the story does not tell who speaks: Narrator.
Mood: ${MOODS.join(", ")}. No word means calm.
Loudness: ${LOUD.join(", ")}. No word means normal.
Speed: ${PACE.join(", ")}. No word means normal.
Sound, made just before the words: ${SOUNDS.join(", ")}. No word means none.

The question CAST means: write one row for each person named in it, and one for anybody else who speaks: the name, man or woman (the voice, also for animals, robots and things), the age (${AGE.join(", ")}), what the person is (${KIND.join(", ")}; a giant, a dragon or the moon is a creature), two or three words for the sound of the voice (${SOUND_OF.join(", ")}), one or two for the temper (${TEMPER.join(", ")}). Only if the story tells where the person is from: uk or us at the end. The last row is END.
Captain Whiskers = man, old, human, deep rough, gruff kind
Bolt = man, young, robot, clear metallic, calm`;
  const SHORT = `${FORM}

How to decide:
- Who: the words beside the line say it ("said Bolt"). Without such words, two people who talk take turns. A line cut in two by "said Bolt" is Bolt's in both halves.
- How: first what the story says ("she whispered" = whisper, "he sobbed" = crying, "she laughed" = happy, laugh). Then what the words and the moment say: somebody in danger is afraid, somebody who boasts is dramatic.
- WORDS IN CAPITALS are loud or shouted.
- Ordinary talk is calm: write no mood. Do not overact.`;
  const LONG = `${FORM}

HOW TO FIND WHO SPEAKS
1. Look at the words beside the line: "said Bolt", "Mimi asked", "whispered the captain". They decide, whatever else is near.
2. "he" and "she" mean the last person of that kind who did something. In "Mimi put down her cup. {4}"No," she said." it is Mimi.
3. A line without such words belongs to the person who acts in the same paragraph: Bolt scratched his head. {5}"Strange."
4. Lines alone in their paragraphs, one after another: the two people who talk take turns. Count back to the last line with a name.
5. A line cut in two by "said Bolt" is Bolt's in both halves.
6. The person who is spoken to is not the speaker: {6}"Thank you, Bolt." is not said by Bolt.
7. Somebody without a name ("a voice from the back", "one of the sailors", the whole crowd) is the Narrator, unless the cast has them.
8. Not sure? Narrator. A wrong voice is worse than none.
9. People have more names than one ("the captain", "Whiskers", "Grandpa"). Write the name of the cast.

HOW TO FIND THE MOOD
1. What the story says comes first. whispered, breathed: whisper. muttered, murmured, "in a small voice": soft. called, cried, exclaimed: loud. shouted, yelled, roared, screamed, bellowed: shout. sobbed, wept, wailed: crying. laughed, giggled: happy, laugh. sighed: sigh. gasped: surprised, gasp. growled, snapped, snarled: angry. stammered: afraid. sneered: sarcastic. "slowly": slow. "quickly", "all in one breath": fast.
2. Then what the words say. "Help!" is afraid. "Hooray!" is happy. "I am ruined! Ruined!" is dramatic. "How clever of you" to somebody who broke a plate is sarcastic. "There, there, little one" is tender.
3. Then the moment. In a burning house people are afraid or tense, also when nobody says so. After good news they are happy. A person who cried a moment ago is still sad.
4. Then the person. A robot who is never excited stays calm in a storm. A grand lady is dramatic about cold tea.
5. WORDS IN CAPITALS are loud; a whole line of them is shouted.
6. The mood goes on from one line to the next while the moment lasts, and it changes when the story turns.
7. Ordinary talk is calm: no mood word. Most lines in most books are calm. Do not overact.
8. A joke said with a straight face is calm or sarcastic, not happy.
9. angry is not always loud: a quiet threat is angry soft slow.

FIVE EXAMPLES. First the story, then the questions, each with the right answer. You only ever write what stands under "Answer:", for the one question asked.

Example 1: the easy case.
{1}"Good morning," said Bolt the robot. {2}"Did you sleep well?"
{3}"No!" cried Mimi. The cat jumped off the stove. {4}"There is a fish in my bed!"
{5}"A fish?" whispered Bolt. He looked at the door. {6}"Is it... a big one?"
Question: CAST: Bolt, Mimi
Answer:
Bolt = man, young, robot, clear metallic, calm kind
Mimi = woman, young, animal, bright high, lively
END
Question: LINES 1-6
Answer:
1 Bolt
2 Bolt
3 Mimi surprised loud
4 Mimi surprised loud fast
5 Bolt afraid whisper
6 Bolt afraid whisper slow

Example 2: two people take turns, and nobody says who.
Captain Whiskers looked at the empty plate, then at Bolt.
{1}"Where is my cake?"
{2}"What cake?"
{3}"The one with the candles. The one for MY birthday."
{4}"Ah," said Bolt. {5}"That cake."
{6}"Yes. That cake."
{7}"It was delicious, captain."
Question: CAST: Bolt
Answer:
Bolt = man, young, robot, clear metallic, calm dry
Captain Whiskers = man, old, human, deep rough, gruff proud
END
Question: LINES 1-7
Answer:
1 Captain Whiskers tense
2 Bolt
3 Captain Whiskers angry loud
4 Bolt
5 Bolt slow
6 Captain Whiskers angry soft slow
7 Bolt

Example 3: he, she, and the person spoken to.
Lady Ada knelt down beside the little owl. {1}"There, there," she said. {2}"It is only a scratch."
The owl sniffed. {3}"It hurts," he said in a very small voice.
{4}"I know, Oskar." She took off her scarf and tied it round his wing. {5}"Better?"
{6}"A little." He tried to smile. {7}"Will I fly again, Lady Ada?"
{8}"By Sunday," she laughed.
Question: CAST: Lady Ada
Answer:
Lady Ada = woman, grown, human, warm rich, kind calm
Oskar = man, child, animal, high thin, shy gentle
END
Question: LINES 1-8
Answer:
1 Lady Ada tender soft
2 Lady Ada tender soft
3 Oskar sad soft slow sniff
4 Lady Ada tender soft
5 Lady Ada tender
6 Oskar soft
7 Oskar afraid soft
8 Lady Ada happy laugh

Example 4: a crowd, a quiet threat, and somebody who is never excited.
{1}"FIRE!" somebody screamed. {2}"FIRE IN THE CHEESE SHOP!"
People ran in all directions. Mimi stood in the door with her arms crossed.
{3}"Who," she said very quietly, {4}"left the oven on?"
{5}"Interesting," said Bolt. {6}"The cheese has reached four hundred degrees. I would step back."
{7}"BOLT!"
{8}"It was me," Captain Whiskers muttered. He looked at his boots. {9}"I wanted toast."
Question: CAST: Bolt, Mimi, Captain Whiskers
Answer:
Bolt = man, young, robot, clear metallic, calm dry
Mimi = woman, young, animal, bright clear, lively stern
Captain Whiskers = man, old, human, deep rough, gruff shy
END
Question: LINES 1-9
Answer:
1 Narrator afraid shout
2 Narrator afraid shout fast
3 Mimi angry soft slow
4 Mimi angry soft slow
5 Bolt
6 Bolt
7 Mimi angry shout
8 Captain Whiskers sad soft
9 Captain Whiskers sad soft

Example 5: a later chapter. The cast is known, one person is new, and the moment gives the mood.
Known cast: Bolt, Mimi, Captain Whiskers
So far: The three have built a boat out of a bathtub. A storm has carried them far out to sea, and Mimi is angry with the captain.
The wave was as high as a church.
{1}"Hold on!" Something cracked. {2}"The mast! Bolt, the mast!"
{3}"I have it, captain."
{4}"I told you," Mimi said through her teeth. {5}"Did I tell you? A bathtub, I said. What a WONDERFUL idea."
Then a large, friendly head came out of the water. It belonged to a whale.
{6}"Good evening," said the whale. {7}"Are you lost?"
Nobody said a word. Then Mimi began to laugh and could not stop. {8}"Lost?" she said. {9}"Us? Never!"
Question: CAST: anybody who speaks and is not known yet
Answer:
The whale = man, old, animal, deep hollow, gentle calm
END
Question: LINES 1-9
Answer:
1 Captain Whiskers tense shout
2 Captain Whiskers afraid shout fast
3 Bolt
4 Mimi angry soft
5 Mimi sarcastic
6 The whale soft slow
7 The whale tender soft slow
8 Mimi happy laugh
9 Mimi happy loud

TWO MORE QUESTIONS YOU MAY GET
DESCRIBE Bolt means: two or three sentences about how this voice sounds, for somebody who has to make it: man or woman, age, high or deep, the sound, the way of speaking, the temper. Only what the story shows so far. Nothing about what happens in the story.
SO FAR means: at most five short sentences for yourself, to read before the next chapter: who is where, who is with or against whom, who feels what, what is about to happen.

Now the real work begins. Remember: only rows, only names of the cast, every number once, and calm when it is calm.`;
  const rules = (which) => (which === "short" ? SHORT : LONG);

  // ---- The text with its numbers --------------------------------------------------------------------------------------
  // Spoken lines and thoughts get a number; k: which spoken line of its paragraph it is (as in the reader's notes).
  function number(paras, segs, o = {}) {
    const by = new Map(), lines = [], out = [];
    for (const s of segs) { if (!s.kind) continue; if (!by.has(s.p)) by.set(s.p, []); by.get(s.p).push(s); }
    let n = o.first || 1;
    paras.forEach((p, i) => {
      let at = 0, t = "";
      (by.get(i) || []).forEach((s, k) => {
        const guess = o.hints && o.names && o.names.get(s.who);
        t += p.slice(at, s.from) + `{${n}${guess ? " " + guess : ""}}` + p.slice(s.from, s.to);
        lines.push({ n: n++, p: i, k, text: p.slice(s.from, s.to), seg: s });
        at = s.to;
      });
      t += p.slice(at);
      if (t.trim()) out.push(t.trim());
    });
    return { text: out.join("\n"), lines };
  }

  // ---- The questions ----------------------------------------------------------------------------------------------------
  const lit = (s) => JSON.stringify(String(s)), any = (list) => list.map(lit).join(" | ");
  const NARRATOR = "Narrator";
  // The text of a chapter in front of the first question. Always the same order, so that what was read stays in memory.
  function start(o) {
    return [o.title ? `Title: ${o.title}` : "", o.cast && o.cast.length ? `Known cast: ${o.cast.join(", ")}` : "", o.sofar ? `So far: ${o.sofar}` : "",
      o.tell ? `The listener asks for this, and it comes before everything else: ${String(o.tell).replace(/\s+/g, " ").trim().slice(0, 600)}` : "",
      o.hints ? "The name behind a number is the guess of a simple program. It is mostly right; correct it where the story says otherwise." : "", o.text].filter(Boolean).join("\n");
  }
// A new name: words of letters with capitals, no numbers, no long run of spaces, and not a word of the questions.
  const NAME_G = `name ::= first (" " word){0,3} | [\u{4E00}-\u{9FFF}]{2,6}\nfirst ::= [A-Z\u{C0}-\u{DE}] [a-z\u{DF}-\u{17F}'’-]{1,14}\nword ::= [A-Za-z\u{C0}-\u{17F}] [a-z\u{DF}-\u{17F}'’-]{0,14}`;
  // The listener's wish again in front of each question about lines: said once at the beginning only, it was mostly forgotten (measured: 2 of 11 lines).
  const wish = (t) => (t ? `The listener's wish: ${String(t).replace(/\s+/g, " ").trim().slice(0, 600)}\nIn every row of a person the wish speaks of, write the words that fit the wish, also where the story says otherwise.\n` : "");
  function cast(o = {}) {
    const fixed = (o.names || []).filter((n) => n !== NARRATOR);          // only these (the rules found them), else whoever the AI finds
    const who = fixed.length ? fixed.map((n) => `${lit(n + " = ")} what "\\n"`) : null, more = o.more === undefined ? 3 : o.more;
    return {
      // (everybody known already: only who is new)
      say: o.known && !fixed.length ? "CAST: anybody who speaks and is not known yet" : fixed.length ? `CAST: ${fixed.join(", ")}${more ? "; then anybody else who speaks" : ""}` : "CAST",
      grammar: [o.known && !fixed.length ? `root ::= row{0,${more}} "END\\n"\nrow ::= name " = " what "\\n"\n${NAME_G}` : who ? `root ::= ${who.join(" ")}${more ? ` row{0,${more}} "END\\n"\nrow ::= name " = " what "\\n"\n${NAME_G}` : ""}` : `root ::= row{1,${o.max || 14}} "END\\n"\nrow ::= name " = " what "\\n"\n${NAME_G}`,
        `what ::= sex ", " age ", " kind ", " sound (" " sound){0,2} ", " temper (" " temper)? (", " accent)?`, `kind ::= ${any(KIND)}`, `accent ::= ${any(ACCENT)}`, `sex ::= ${any(SEX)}`, `age ::= ${any(AGE)}`, `sound ::= ${any(SOUND_OF)}`, `temper ::= ${any(TEMPER)}`].join("\n"),
      read(answer) {
        const out = [];
        for (const line of clean(answer)) {
          const m = /^[-*\s]*(.{1,60}?)\s*(?:=|:|\|)\s*(.+)$/.exec(line);
          if (!m) continue;
          const w = m[2].toLowerCase().split(/[^\p{L}]+/u), has = (list, max) => w.filter((x, i) => list.includes(x) && w.indexOf(x) === i).slice(0, max);
          const sex = w.includes("woman") || w.includes("female") || w.includes("girl") ? "woman" : w.includes("man") || w.includes("male") || w.includes("boy") ? "man" : "";
          const name = m[1].replace(/[*"]/g, "").trim();
          if (name && name !== NARRATOR && !out.some((x) => x.name === name)) out.push({ name, sex, age: has(AGE, 1)[0] || (w.includes("girl") || w.includes("boy") ? "child" : ""), kind: (has(KIND, 1)[0] || "").replace("human", ""), accent: has(ACCENT, 1)[0] || "", sound: has(SOUND_OF, 3), temper: has(TEMPER, 2) });
        }
        return out;
      },
    };
  }
  // The lines from..to (numbers), names: the cast. o.only: rows only for lines that are not plain and calm, or whose guess is wrong.
  function lines(from, to, names, o = {}) {
    const all = Array.from(new Set([...names, NARRATOR])), rows = [];
    for (let n = from; n <= to; n++) rows.push(n);
    const row = `who how "\\n"`;
    return {
      say: o.only ? `LINES ${from}-${to}, only the rows where the guessed name is wrong or a word for the sound is needed` : `${wish(o.tell)}LINES ${from}-${to}`,
      grammar: [o.only ? `root ::= row{0,${rows.length}}\nrow ::= num " " ${row}\nnum ::= ${rows.map((n) => lit(String(n))).join(" | ")}` : `root ::= ${rows.map((n) => `${lit(n + " ")} ${row}`).join(" ")}`,
        `who ::= ${any(all)}`, `how ::= (" " mood)? (" " loud)? (" " pace)? (" " sound)?`, `mood ::= ${any(MOODS)}`, `loud ::= ${any(LOUD)}`, `pace ::= ${any(PACE)}`, `sound ::= ${any(SOUNDS)}`].join("\n"),
      // { rows: [{ n, who, mood, loud, pace, sound }], missing: [numbers without a usable row] }
      read(answer) {
        const got = new Map(), low = all.map((x) => [x.toLowerCase(), x]).sort((a, b) => b[0].length - a[0].length);
        for (const line of clean(answer)) {
          const m = /^[^\d]{0,3}(\d{1,5})\W+(.+)$/.exec(line), n = m && Number(m[1]);
          if (!m || n < from || n > to || got.has(n)) continue;
          const t = m[2].toLowerCase(), hit = low.find(([x]) => t.startsWith(x)) || low.find(([x]) => t.includes(x));
          if (!hit) continue;                                              // a name nobody has: asked again
          const w = t.replace(hit[0], " ").split(/[^\p{L}]+/u), of = (list) => w.find((x) => list.includes(x)) || "";
          got.set(n, { n, who: hit[1] === NARRATOR ? "" : hit[1], mood: of(MOODS), loud: of(LOUD), pace: of(PACE), sound: of(SOUNDS) });
        }
        return { rows: Array.from(got.values()), missing: o.only ? [] : rows.filter((n) => !got.has(n)) };
      },
    };
  }
  const plainText = (max) => ({ grammar: `root ::= [^\\n<>{}]{20,${max}} "\\n"`, read: (a) => clean(a).join(" ").slice(0, max) });
  const describe = (name) => Object.assign({ say: `DESCRIBE ${name}` }, plainText(420));
  const sofar = () => Object.assign({ say: "SO FAR" }, plainText(700));
  // The answer's lines, without what a thinking model says to itself and without fences.
  const clean = (a) => String(a || "").replace(/<think>[\s\S]*?(?:<\/think>|$)/g, "").replace(/```\w*/g, "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

  globalThis.DIRECT = { VERSION, NARRATOR, MOODS, LOUD, PACE, SOUNDS, SEX, AGE, KIND, ACCENT, SOUND_OF, TEMPER, rules, number, start, cast, lines, describe, sofar };
})();
// director.js: text in, cast and marked lines out. The rules (who.js) answer at once; an AI model (direct.js: the questions)
// lays its better answers over them while it works. No page and no program in here: the Book reader, the Voice Manager's
// playground and the tests all call the same thing.
//   const job = DIRECTOR.run({
//     paras,                        the paragraphs (strings), as they are read aloud
//     title, chapter,               for the first question (chapter: its number, 1 when left out)
//     style,                        WHO.style of the whole book (where it puts the names), when known
//     people,                       people known before (from WHO.people or an earlier run), or none
//     sofar,                        the short notes of the chapters before, or ""
//     ask,                          (messages, { grammar, max }) => { text, stats }; DIRECTOR.router(...) makes one. None = rules only
//     rules: "long" | "short", portion: 20, trust: true (a name that stands beside the speech is not given to the AI to change), hints: false, only: false, cast: true, story: false (write "so far" at the end)
//     signal,                       an AbortSignal: stops after the question being asked
//     on: (what, job) => {}         "rules" (at once), "cast", "lines" (after each portion), "done", "error"
//   });
//   job.people   [{ id, name, also, sex, age, kind ("" a human, "robot", "animal", "creature"), accent ("", "uk", "us"), sound: [], temper: [], said, first, by: "rules" | "AI" }]
//   job.lines    [{ n, p, k, text, who (an id, "" = the narrator), mood, loud, pace, sound, by: "rules" | "AI" }]
//   job.stats    { model, asks: [{ what, read, kept (tokens from memory), wrote, first_s, s, tps, tries }], first_line_s, s, read, kept, wrote }
//   await job.done
// Tokens: "read" are those the model really had to read, "kept" those it still had in its memory.
(function () {
  const G = globalThis;
  const flat = (s) => String(s || "").toLowerCase().replace(/^the /, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const idOf = (name, taken) => { const base = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40) || "x"; let id = base, k = 2; while (taken.has(id)) id = `${base}-${k++}`; return id; };

  // Which known person a name of the AI's means: the same name, another name of theirs, or one that shares a word nobody else has.
  function match(name, people) {
    const n = flat(name), all = (x) => [x.name, ...(x.also || [])].map(flat);
    const same = people.find((x) => all(x).includes(n));
    if (same) return same;
    const w = n.split(" "), hits = people.filter((x) => all(x).some((y) => { const z = y.split(" "); return z[z.length - 1] === w[w.length - 1] || (z.length === 1 && w.includes(z[0])) || (w.length === 1 && z.includes(w[0])); }));
    return hits.length === 1 ? hits[0] : null;
  }

  function run(o) {
    const now = () => performance.now(), t0 = now(), secs = (t) => Math.round((now() - t) / 10) / 100;
    const paras = o.paras.map(String), chapter = o.chapter || 1, emit = (what) => { if (o.on) o.on(what, job); };
    const job = { title: o.title || "", people: [], lines: [], sofar: o.sofar || "", stats: { model: (o.ask && o.ask.model) || "rules", asks: [], first_line_s: 0, s: 0, read: 0, kept: 0, wrote: 0 }, error: "" };

    // 1. The rules, at once.
    let people = o.people;
    if (!people) { const f = WHO.found(); WHO.scan(f, paras, chapter); people = WHO.people(f, 1); }
    job.people = people.map((x) => Object.assign({ also: [], age: "", kind: "", accent: "", sound: [], temper: [], by: "rules" }, x));
    const segs = WHO.lines(paras, job.people, o.style), names = new Map(job.people.map((x) => [x.id, x.name]));
    const said = segs.filter((s) => s.kind), here = new Set(said.map((s) => s.who).filter(Boolean));
    // ... and the known people whose name stands in this text: one of them may speak where the rules could not tell.
    const whole = paras.join("\n");
    for (const x of job.people) if (!here.has(x.id) && [x.name, ...(x.also || [])].some((n) => n.length > 2 && whole.includes(n.replace(/^The /, "")))) here.add(x.id);
    const num = DIRECT.number(paras, segs, { hints: o.hints, names });
    job.lines = num.lines.map((x) => ({ n: x.n, p: x.p, k: x.k, text: x.text, who: x.seg.sure >= 0.5 ? x.seg.who : "", mood: x.seg.mood || "", loud: x.seg.loud || "", pace: x.seg.pace || "", sound: x.seg.sound || "", by: "rules", sure: x.seg.how === "tag" ? x.seg.sure : 0, nobody: x.seg.how === "nobody" }));
    emit("rules");

    // 2. The AI: the cast, then the lines in portions, in one conversation.
    const again = () => { if (o.signal && o.signal.aborted) throw Object.assign(new Error("stopped"), { stopped: true }); };
    async function work() {
      if (!o.ask || !job.lines.length) return;
      const known = job.people.filter((x) => here.has(x.id));
      const talk = [{ role: "system", content: DIRECT.rules(o.rules) }].concat(o.before || []);      // before: the talk about earlier chapters, when it is kept (tools/stretch.mjs)
      const open = DIRECT.start({ title: o.title, cast: o.people ? known.map((x) => x.name) : [], sofar: o.sofar, tell: o.tell, hints: o.hints, text: num.text });
      let first = true;
      // One question: asked, its answer read; what is missing is asked for once more.
      const ask = async (what, q, max) => {
        again();
        const t = now(), say = first ? `${open}\n\n${q.say}` : q.say;
        const r = await o.ask(talk.concat({ role: "user", content: say }), { grammar: o.free ? "" : q.grammar, max });
        again();
        first = false;
        talk.push({ role: "user", content: say }, { role: "assistant", content: r.text });
        const s = Object.assign({ what, read: 0, kept: 0, wrote: 0, first_s: 0, s: secs(t), tps: 0 }, r.stats);
        job.stats.asks.push(s);
        for (const k of ["read", "kept", "wrote"]) job.stats[k] += s[k];
        if (r.stats && r.stats.model) job.stats.model = r.stats.model;
        return q.read(r.text);
      };
      if (o.cast !== false) {
        const taken = new Set(job.people.map((x) => x.id));
        for (const c of await ask("cast", DIRECT.cast({ names: known.filter((x) => !x.age).map((x) => x.name), more: 3, known: known.length > 0 }), 500)) {
          const x = match(c.name, job.people);
          if (x) { Object.assign(x, { sex: c.sex || x.sex, age: c.age || x.age, kind: c.kind || x.kind || "", accent: c.accent || x.accent || "", sound: c.sound.length ? c.sound : x.sound, temper: c.temper.length ? c.temper : x.temper }); if (flat(x.name) !== flat(c.name) && !x.also.some((y) => flat(y) === flat(c.name))) x.also = [...x.also, c.name]; x.ai = c.name; here.add(x.id); }
          else { const id = idOf(c.name, taken); taken.add(id); job.people.push(Object.assign({ id, also: [], said: 0, n: 0, first: chapter, by: "AI", ai: c.name }, c)); here.add(id); }
        }
        emit("cast");
      }
      const named = new Set(people.filter((x) => !/^The \p{Ll}/u.test(x.name)).map((x) => x.id)), cast = job.people.filter((x) => here.has(x.id)), word = new Map(cast.map((x) => [x.ai || x.name, x.id])), last = job.lines.length, step = o.portion || 20;
      for (let from = 1; from <= last; from += step) {
        const to = Math.min(last, from + step - 1), q = DIRECT.lines(from, to, Array.from(word.keys()), { only: o.only, tell: o.tell });
        let got = await ask(`lines ${from}-${to}`, q, (to - from + 1) * 24 + 40);
        if (got.missing.length && got.missing.length < to - from + 1) {
          const a = got.missing[0], b = got.missing[got.missing.length - 1], more = await ask(`lines ${a}-${b} again`, DIRECT.lines(a, b, Array.from(word.keys()), { tell: o.tell }), (b - a + 1) * 24 + 40), have = new Set(got.rows.map((r) => r.n));
          got = { rows: got.rows.concat(more.rows.filter((r) => !have.has(r.n))), missing: [] };
        }
        if (o.trust !== false) habit(got.rows);
        // What stands in the text itself is not given away: "said Bolt" beside the speech, and "she whispered" (trust).
        for (const r of got.rows) {
          const l = job.lines[r.n - 1], sure = o.trust !== false, told = l.told || (l.told = { mood: l.mood, loud: l.loud, pace: l.pace, sound: l.sound });
          Object.assign(l, { who: sure && l.sure >= 0.9 ? l.who : r.who ? word.get(r.who) || "" : "", by: "AI" });
          if (sure && l.nobody && l.who && named.has(l.who)) l.who = "";        // ("said the guard": not one of the people the text calls by name; somebody new, "The guard", may be)
          for (const k of ["mood", "loud", "pace", "sound"]) l[k] = (sure && told[k]) || r[k];
        }
        if (!job.stats.first_line_s) job.stats.first_line_s = secs(t0);
        emit("lines");
      }
      for (const x of job.people) x.said = Math.max(x.said || 0, job.lines.filter((l) => l.who === x.id).length);
      if (o.story) { job.sofar = await ask("so far", DIRECT.sofar(), 220); emit("story"); }
      job.talk = talk;                                                      // (for DESCRIBE, or to go on)
    }
    job.done = Promise.resolve().then(work).then(() => { job.stats.s = secs(t0); emit("done"); return job; }, (e) => {
      job.stats.s = secs(t0); job.error = e && e.stopped ? "stopped" : String((e && e.message) || e); emit("error"); return job;
    });
    return job;
  }

  // A model sometimes falls into a rut and gives one person the same manner line after line ("tense slow" fifteen times). That is
  // no mood but a habit: from five lines on, when it is most of what the person says in one answer, it goes. (Shouts and whispers stay.)
  function habit(rows) {
    const by = new Map(), how = (r) => [r.mood, r.loud, r.pace].filter(Boolean).join(" ");
    for (const r of rows) if (r.who && r.who !== "Narrator") by.set(r.who, [...(by.get(r.who) || []), r]);
    for (const l of by.values()) {
      const n = new Map(); for (const r of l) if (how(r) && !/shout|whisper/.test(r.loud || "")) n.set(how(r), (n.get(how(r)) || 0) + 1);
      for (const [h, k] of n) if (k >= 5 && k >= 0.7 * l.length) for (const r of l) if (how(r) === h) Object.assign(r, { mood: "", loud: "", pace: "" });
    }
    return rows;
  }

  // Asks a model through Home Link's router (OpenAI's form, streamed, so the first word's time is known). extra: added to the
  // body (e.g. { chat_template_kwargs: { enable_thinking: false } }). A page cannot reach the router: it gives `send`, which hands
  // the question to Home Link (its api/ask: { model, messages, grammar, max_tokens, temperature, title, caller, memory, extra,
  // stream }; home-link-pc\server\ask.py) and returns the Response. memory: the rule book is read once and kept. on(status). Only the first
  // question asks for the memory: after it the model still has the talk itself.
  function router({ base = "http://127.0.0.1:8080", model, title = "Voice director", caller = "voice-director", extra = {}, signal, send, on, memory = { name: "voice-director-v" + DIRECT.VERSION, front: 1 } } = {}) {
    const post = (body) => fetch(`${base}/v1/chat/completions`, { method: "POST", signal, headers: { "Content-Type": "application/json", "X-HL-Title": encodeURI(title).replace(/%20/g, " "), "X-HL-Caller": caller }, body: JSON.stringify(Object.assign({ cache_prompt: true, stream_options: { include_usage: true } }, body, extra)) });
    const ask = async (messages, { grammar, max } = {}) => {
      const t = performance.now(), body = Object.assign({ model, messages, stream: true, temperature: 0, max_tokens: max || 400 }, grammar ? { grammar } : {});
      const r = await (send ? send(Object.assign(body, Object.assign({ title, caller, extra }, messages.length <= 2 ? { memory } : {})), signal) : post(body));
      if (!r.ok) throw new Error(`the AI model did not answer (${r.status}): ${(await r.text()).slice(0, 300)}`);
      let text = "", think = 0, first = 0, usage = null, tim = null, rest = "", kept0 = null;
      const dec = new TextDecoder();
      for await (const part of r.body) {
        rest += dec.decode(part, { stream: true });
        const rows = rest.split("\n"); rest = rows.pop();
        for (const row of rows) {
          if (!row.startsWith("data:") || row.includes("[DONE]")) continue;
          let e; try { e = JSON.parse(row.slice(5)); } catch (x) { continue; }
          if (e.error) throw new Error(String(e.error.message || e.error));
          if (e.status) { if (on) on(e.status, e); if (e.status === "memory") kept0 = e; }                    // (Home Link's own form: waits, loading, memory, reading; then content, thinking, done)
          if (e.content || e.thinking) { if (!first) first = performance.now() - t; if (e.content) text += e.content; else think += e.thinking.length; }
          if (e.done) { if (typeof e.text === "string") text = e.text; if (e.memory) kept0 = e.memory; }
          const d = (e.choices && e.choices[0] && e.choices[0].delta) || {};
          if ((d.content || d.reasoning_content) && !first) first = performance.now() - t;
          if (d.reasoning_content) think += d.reasoning_content.length;
          if (d.content) text += d.content;
          if (e.usage) usage = e.usage;
          if (e.timings) tim = e.timings;
        }
      }
      const round = (x, k = 100) => Math.round(x * k) / k, kept = tim ? tim.cache_n || 0 : 0;
      return { text, stats: { model, read: tim ? tim.prompt_n : (usage || {}).prompt_tokens || 0, kept, wrote: (usage || {}).completion_tokens || (tim ? tim.predicted_n : 0), first_s: round(first / 1000), s: round((performance.now() - t) / 1000), tps: tim ? round(tim.predicted_per_second, 10) : 0, read_tps: tim ? round(tim.prompt_per_second, 10) : 0, thought: think, memory: kept0 } };
    };
    ask.model = model;
    return ask;
  }

  G.DIRECTOR = { run, router, match, habit };
})();
globalThis.STORYPIECES = globalThis.PIECES; globalThis.PIECES = kit; })();
// story.js: any text read as a story, the way the Book reader reads it: the shared director (Projects\director: who speaks, how), a voice for everybody (POST svc/voice/casting), the kit's own
// player, so the mini player, the settings and the marks in the text stay the program's own. Built with the director's files into dist\voice-story.js: one file beside voice-kit.js.
// (Made for the Voice Manager's Playground; shared with the Text editor since kit 2.6.0.)
//   const S = VoiceStory.create({ kit, relay, name: "Text editor" });
//   S.start({ text | paras: [{ text, at }], from, label, title, ai, model, curtain, narrator, single, lang, cast: { id: "text-editor:n12", item: "n12", title }, people: { who: voice } })
//        -> promise { finished, error? }, as kit.player.play. The player's events (piece, word) count in the text that was given.
//      ai: an AI on the PC reads the text too (Home Link's api/ask). curtain (Showtime): nothing is heard before the AI has read and nothing can run dry any more; without it the reading starts at once
//      with the rules' marks and the AI reads beside it. narrator: a voice's id; none = the troupe's Narrator. single: one voice for everything. cast: who has which voice, and the marked lines, are
//      kept in the Voice Manager's store under this id: a second reading needs no AI, and a voice changed there counts here. Without cast nothing is kept.
//   S.stop() · S.toggle() · S.voice(who, voiceId): by hand · S.people() -> [{ id, name, voice, why, lines }] · S.rows(): every piece with its state and numbers · S.job: all of the reading going on
//   S.on("people" | "note" | "outlook" | "heard" | "start" | "ended", f)        note: one sentence for the person
// A long text is read by the AI in stretches of about a chapter; the curtain waits for the first one only, the others are read while the voice speaks.
// One graphics card for two (4 GB; VOICE-EXPERIMENTS.md, experiment 5): behind the curtain the voice steps aside, the AI works on the card and leaves it, then the voices come. Beside a voice that
// speaks the AI works on the processor. When the AI fails, the curtain does not open and it says why: nothing weaker starts by itself. Without the curtain it says so once and reads on.
(function () {
  "use strict";
  const CUT = globalThis.STORYPIECES, STRETCH = 20000, KEPT = 60;
  const BEST = ["qwen3.6-35b-a3b-ud-q4_k_m", "minicpm-v-4.7-35b-a3b-q4_k_m"], FIRST = { load: 25, cast: 30, line: 0.7, swap: 3 };      // seconds, before anything was measured on this PC
  const mem = (k, d) => { try { return JSON.parse(localStorage.getItem("vm-" + k)) || d; } catch (e) { return d; } }, put = (k, v) => { try { localStorage.setItem("vm-" + k, JSON.stringify(v)); } catch (e) {} };
  const times = () => Object.assign({}, FIRST, mem("director", {})), learn = (k, v) => { if (!(v > 0)) return; const t = mem("director", {}); t[k] = Math.round((t[k] ? t[k] * 0.4 + v * 0.6 : v) * 100) / 100; put("director", t); };
  const pauseFor = (ms) => new Promise((r) => setTimeout(r, ms)), hash = (t) => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36) + "-" + t.length; };

  // The paragraphs of a text, each with the place where it begins in it. A heading's # is not read.
  function paras(text) { const out = [], re = /[^\n]+/g; let m; while ((m = re.exec(String(text || "")))) { const a = /^\s*(#+\s*)?/.exec(m[0])[0].length, t = m[0].slice(a).trimEnd(); if (t) out.push(Object.assign({ text: t, at: m.index + a }, /^\s*#/.test(m[0]) ? { head: true } : {})); } return out; }
  // The director's marks laid over the lines the pieces are cut by.
  function lined(ps, d) { const segs = WHO.lines(ps, d.people), k = new Map(), by = new Map(d.lines.map((l) => [l.p + "." + l.k, l])); for (const s of segs) if (s.kind) { const n = (k.get(s.p) || 0) + 1; k.set(s.p, n); const l = by.get(s.p + "." + (n - 1)); if (l) { s.who = l.who; for (const w of ["mood", "loud", "pace", "sound"]) s[w] = l[w]; } } return segs; }
  function pieces(P, d) {
    const ps = P.map((x) => x.text), at = (x, n) => P[x.para].at + n;
    return CUT.build({ n: 1, c: "story", title: "", heading: false, text: ps }, { readTitle: false, joinShort: true, maxChars: 240, lines: d && d.lines.length ? lined(ps, d) : null, text: {} }).pieces
      .map((p) => { const parts = p.parts.map((x) => Object.assign({}, x, { from: at(x, x.from), to: at(x, x.to), in: x.para })); return Object.assign({}, p, { parts, from: parts[0].from, to: parts[parts.length - 1].to }); });
  }
  const marked = (l) => l.filter((x) => x.by === "AI").length;

  function create(o0) {
    const kit = o0.kit, R = o0.relay, NAME = o0.name || kit.app, subs = new Map(); let job = null;
    const emit = (k, ...a) => { for (const f of subs.get(k) || []) { try { f(...a); } catch (e) { setTimeout(() => { throw e; }); } } };
    const secs = (my) => (performance.now() - my.t0) / 1000, here = (my) => job === my, note = (my, t) => { my.note = t; if (my.wait) my.wait.say(t); if (here(my)) emit("note", t, my); };
    const call = (svc, path, x) => R.call(svc, path, x).catch((e) => ({ ok: false, why: e.message }));
    kit.player.on("piece", (i) => { const my = job; if (!my || !my.reads || i < 0) return; const p = my.list[i]; if (!p) return; my.heard = p.id; my.word = null; if (!my.first) { my.first = secs(my); if (my.guess > 3) { const l = mem("guesses", []); l.push({ at: new Date().toISOString(), guess: my.guess, real: Math.round(my.first * 10) / 10, ai: !!my.o.ai, lines: my.list.length }); put("guesses", l.slice(-30)); } } emit("heard", p, my); });

    // ---- the cast kept on the PC: who has which voice, and the lines the AI has marked
    const path = (my, more) => `casts/${encodeURIComponent(my.o.cast.id)}${more || ""}`;
    async function recall(my) {
      if (!my.o.cast) return; const c = my.o.cast, r = await call("voice", path(my, "/open"), { method: "POST", json: { item: c.item || "", title: c.title || "" }, timeout: 15000 });
      if (r.ok && r.data && r.data.people) my.have = r.data; my.open = !!my.have;
      if (!my.have) return; const n = await R.fetch("voice", path(my, "/notes/" + my.key), { timeout: 15000 }).then((x) => (x.ok ? x.text() : "")).catch(() => ""); if (n) my.kept = readNote(n);
    }
    // One line for each spoken line, as the Voice Manager's command `note` writes them: paragraph.line | who | mood | loud | pace | sound
    function readNote(t) { const l = new Map(); let v = ""; for (const row of t.split("\n")) { if (row[0] === "#") { v = (/director (\S+)/.exec(row) || [])[1] || v; continue; } const x = row.split("|").map((y) => y.trim()); if (/^\d+\.\d+$/.test(x[0])) l.set(x[0], { who: x[1] || "", mood: x[2] || "", loud: x[3] || "", pace: x[4] || "", sound: x[5] || "" }); } return v === String(DIRECT.VERSION) ? l : null; }
    async function keep(my) {
      if (!my.o.cast || !marked(my.d.lines)) return; const t = [`# read by an AI, director ${DIRECT.VERSION}`].concat(my.d.lines.filter((l) => l.by === "AI").map((l) => [`${l.p}.${l.k}`, l.who, l.mood, l.loud, l.pace, l.sound].join(" | "))).join("\n");
      const r = await call("voice", path(my, "/notes/" + my.key), { method: "PUT", body: t, headers: { "Content-Type": "text/plain" }, timeout: 15000 }); if (!r.ok) return;
      const l = await call("voice", path(my, "/notes"), { timeout: 15000 }), old = ((l.ok && l.data && l.data.notes) || []).filter((k) => /^s-/.test(k) && k !== my.key); for (const k of old.slice(0, Math.max(0, old.length - KEPT))) await call("voice", path(my, "/notes/" + k), { method: "DELETE", timeout: 15000 });
    }
    // Everybody who speaks gets a voice; somebody known from before keeps the one he has.
    async function casting(my) {
      const says = new Map(); for (const l of my.d.lines) if (l.who) says.set(l.who, (says.get(l.who) || 0) + 1);
      const all = my.d.people.filter((p) => !p.not && says.has(p.id)), need = all.filter((p) => !my.cast[p.id]); if (!need.length) return; const c = my.o.cast;
      if (c) await call("voice", path(my), { method: "POST", json: { title: c.title || "", item: c.item || "", by: "AI", changes: all.map((p) => ({ who: p.id, set: Object.assign({ name: p.name, lines: says.get(p.id) }, p.sex ? { sex: p.sex } : {}, p.age ? { age: p.age } : {}, p.kind ? { kind: p.kind } : {}) })) }, timeout: 20000 });
      const r = await R.call("voice", "casting", { method: "POST", json: Object.assign({ lang: my.o.lang || "en", narrator: my.narrator, people: all.map((p) => Object.assign({}, p, { said: says.get(p.id) })) }, c ? { cast: c.id, keep: true, title: c.title || "" } : {}), timeout: 20000 });
      if (!r.ok) throw new Error(r.why || "nobody could be given a voice"); my.cast = Object.assign({}, r.data.voices, my.cast, my.o.people && Object.fromEntries(Object.entries(my.o.people).map(([k, v]) => [k, typeof v === "string" ? { voice: v, why: "chosen by hand" } : v]))); emit("people", my);
    }

    // ---- the director
    const known = (my, ps) => {      // the people this text's rules find, and those known from before, each with the id he has there
      const have = Object.entries((my.have && my.have.people) || {}).filter(([, p]) => p && p.name && !p.into && !p.not); if (!have.length) return undefined;
      const f = WHO.found(); WHO.scan(f, ps, 1); const l = WHO.people(f, 1);
      for (const [id, p] of have) { if (l.some((x) => x.id === id)) continue; const m = DIRECTOR.match(p.name, l); if (m) m.id = id; else l.push({ id, name: p.name, also: p.also || [], sex: p.sex || "", age: p.age || "", kind: p.kind || "", accent: p.accent || "", sound: p.sound || [], temper: p.temper || [], said: 0, first: 1 }); }
      return l;
    };
    const cut = (my) => { const old = new Map(my.list.map((p) => [p.id, p])); my.list = pieces(my.P, my.o.single ? null : my.d).map((p) => { const x = old.get(p.id); return x && JSON.stringify(x) === JSON.stringify(p) ? x : p; }); };
    const stretches = (P) => { const out = []; let a = 0, n = 0; P.forEach((p, i) => { if (p.head && n > STRETCH / 4) { out.push({ a, b: i }); a = i; n = 0; } n += p.text.length; if (n >= STRETCH || i === P.length - 1) { out.push({ a, b: i + 1 }); a = i + 1; n = 0; } }); return out; };      // (at a heading, else at a paragraph's end)
    // The AI's model leaves the card, unless somebody else is asking it something. (Home Link's list is up to 2 s old: right after our own last question it still says "busy", so it is asked again for
    // a while. Found on 2026-12-22: it stayed on the card, and the voices were half as fast.)
    async function leave(my) {
      if (!my.carded) return; my.carded = false; let w = null;
      for (let k = 0; k < 8; k++) { const r = await call("home-link", "api/pool", { timeout: 8000 }); if (!r.ok) { my.warn = "Home Link did not say whether the AI is still on the graphics card: the voices may be slow."; return; } w = ((r.data && r.data.workers) || []).find((x) => x.id === my.model); if (!w) return; if (!(w.inflight > 0)) break; await pauseFor(500); }
      if (w.inflight > 0) { my.warn = "Another program is using the AI on the graphics card: the voices may be slow."; return; }
      const r = await call("home-link", "api/pool/stop", { method: "POST", timeout: 20000, json: { port: w.port } }); if (!r.ok || (r.data && r.data.ok === false)) { my.warn = "The AI did not leave the graphics card: the voices may be slow."; return; } my.left_card = true; await pauseFor(1200);
    }
    function asker(my, model, card) {
      my.model = model; my.ctl = new AbortController(); my.loaded = 0;
      return DIRECTOR.router({ model, title: `${NAME}: ${my.title || "a story"}`, caller: kit.app, extra: { chat_template_kwargs: { enable_thinking: false } }, signal: my.ctl.signal, on: (s) => { if (s === "reading" && !my.loaded) my.loaded = secs(my); },
        send: (b, signal) => R.fetch("home-link", "api/ask", { method: "POST", signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ busy: "now", card }, b)) }) });
    }
    // One stretch read by the AI; its marks go into the whole. on(what, job)
    async function read(my, s, model, card, on) {
      const ps = my.P.slice(s.a, s.b).map((x) => x.text), take = (x) => {
        const p = new Map(my.d.people.map((y) => [y.id, y])); for (const y of x.people) p.set(y.id, Object.assign({}, p.get(y.id), y)); my.d.people = [...p.values()];
        const at = new Map(my.d.lines.map((l, i) => [l.p + "." + l.k, i])); for (const l of x.lines) if (l.by === "AI") { const i = at.get(l.p + s.a + "." + l.k); if (i != null) my.d.lines[i] = Object.assign({}, my.d.lines[i], l, { p: l.p + s.a, n: my.d.lines[i].n }); } my.sofar = x.sofar || my.sofar; };
      const x = DIRECTOR.run({ paras: ps, title: my.title, chapter: my.S.indexOf(s) + 1, people: my.S.length > 1 || my.have ? my.d.people.map((p) => Object.assign({}, p)) : undefined, style: my.style, sofar: my.sofar || "", story: my.S.length > 1, ask: asker(my, model, card), signal: my.ctl.signal, rules: "long", on: (w) => { if (!here(my) || w === "rules") return; if (w !== "error") take(x); on(w, x); } });
      my.reading = x; await x.done; const st = my.d.stats; st.model = model; for (const k of ["read", "kept", "wrote"]) st[k] += x.stats[k]; st.s = Math.round((st.s + x.stats.s) * 100) / 100; return x;
    }
    const lines = (my, s) => my.d.lines.filter((l) => l.p >= s.a && l.p < s.b), unread = (my) => my.S.filter((s) => lines(my, s).some((l) => l.by !== "AI"));

    // How long the voices will need before nothing can run dry, from the text alone.
    function voicesNeed(my) {
      const lane = (id) => { const r = id && VOICES.resolve(id); return "pc " + ((r && ENGINE.parse(r.voice).engine) || "kokoro"); }, rows = my.list.slice(my.at || 0, (my.at || 0) + 400).map((p) => { if (p.pause) return { id: p.id, sec: 0.4, state: "ready", work: 0 }; const l = lane(p.who && my.cast[p.who] ? my.cast[p.who].voice : my.narrator), sec = p.speech.length * 0.066; return { id: p.id, sec, state: "planned", work: OUTLOOK.guess(l, sec), lane: l, wake: my.o.ai ? Math.min(3, OUTLOOK.wake(l)) : OUTLOOK.wake(l) }; });
      return OUTLOOK.sum(rows, { slack: OUTLOOK.slack() }).wait_s;
    }
    // Behind the curtain: the AI reads the first stretch before anything is heard.
    async function readFirst(my, s) {
      const o = my.o, T = times(), n = lines(my, s).length, voices = voicesNeed(my); my.guess = Math.round(T.load + T.cast + n * T.line + T.swap + voices + 1);
      const say = (left, what) => { my.left = Math.max(1, Math.round(left + T.swap + voices)); note(my, `${what} · the curtain opens in about ${my.left} s`); };
      say(T.load + T.cast + n * T.line, "The voices make room for the AI"); await Promise.race([call("voice", "rest", { method: "POST", timeout: 20000, json: { for: "director" } }), pauseFor(1500)]);
      let why = "";
      for (const model of o.model ? [o.model] : BEST) {
        if (!here(my)) return false; const t0 = secs(my); let cast = 0; my.carded = true; say(T.load + T.cast + n * T.line, "The AI wakes up"); my.loaded = 0;
        const tick = setInterval(() => { if (!here(my) || cast) return clearInterval(tick); const t = secs(my) - t0; say(Math.max(1, T.load + T.cast - t) + n * T.line, my.loaded ? "The AI reads the text" : "The AI wakes up"); }, 1000);
        const x = await read(my, s, model, true, (w, d) => { if (w === "cast") { cast = secs(my); learn("load", my.loaded - t0); learn("cast", cast - (my.loaded || t0)); } if (w === "cast" || w === "lines") say((d.lines.length - marked(d.lines)) * T.line, `The AI marks the lines: ${marked(d.lines)} of ${d.lines.length}`); });
        clearInterval(tick); if (!here(my)) return false; const t = secs(my);
        if (!x.error) { if (n) learn("line", (t - cast) / n); note(my, "The voices come back"); await leave(my); OUTLOOK.expect("pc nano", 2); learn("swap", secs(my) - t); return true; }
        why = x.error; await leave(my); if (o.model || !/load|start|memory|not answer/i.test(why)) break;
      }
      throw new Error(`The AI could not read it: ${why}. Nothing was started. Without the AI it is read with the simple rules.`);
    }
    // While a voice speaks: one stretch after another, on the processor, from where he listens.
    async function readOn(my) {
      try {
        for (;;) {
          const l = unread(my); if (!l.length || !here(my)) return; const p = my.list.find((x) => x.id === my.heard), at = p ? p.parts[0].in : my.P.findIndex((x) => x.at + x.text.length > (my.o.from || 0)), s = l.find((x) => x.b > at) || null; if (!s) return;
          const x = await read(my, s, my.model || my.o.model || BEST[0], false, async () => { try { await casting(my); } catch (e) { note(my, e.message); } if (here(my)) recut(my); });
          if (!here(my)) return; if (x.error) { note(my, `The AI stopped reading ahead: ${x.error} It goes on with the simple rules.`); return; }
          if (lines(my, s).some((y) => y.by !== "AI")) for (const y of lines(my, s)) y.by = "AI";      // (a line it gave no answer for: not asked for again and again)
          await casting(my); recut(my); await keep(my);
        }
      } catch (e) { if (here(my)) note(my, "The AI stopped reading ahead: " + e.message); }
    }
    function recut(my) { const was = my.list, w0 = my.voiced; cut(my); my.voiced = JSON.stringify(my.cast); if (my.reads && (w0 !== my.voiced || my.list.length !== was.length || my.list.some((p, i) => p !== was[i]))) kit.player.update(my.list); emit("people", my); }

    // ---- the reading
    async function start(o) {
      stop(); const P = o.paras ? o.paras.filter((x) => x && x.text && x.text.trim()) : paras(o.text), my = job = { o, P, S: stretches(P), title: o.title || (o.cast && o.cast.title) || "", key: "s-" + hash(P.map((x) => x.text).join("\n")), d: null, cast: {}, list: [], heard: "", word: null, look: null, t0: performance.now(), first: 0, note: "", narrator: o.narrator || "", playing: true, at: 0 };
      my.id = my.key; const fail = (e) => { const err = e instanceof Error ? e : new Error(String(e)); if (here(my)) { my.playing = false; my.ended = { error: err, msg: err.message }; my.note = err.message; const w = my.wait; my.wait = null; job = null; if (w) w.fail(err); emit("note", err.message, my); emit("ended", my.ended, my); shut(my); } return { finished: false, error: err }; };
      if (!P.length) return fail("There is nothing to read."); if (!R) return fail("Reading as a story needs Jon's PC.");
      my.wait = kit.player.wait({ label: o.label || my.title || "the text", stop: () => { if (here(my)) stop(); } }); emit("start", my);
      try {
        let l = VOICES.now; if (!l.some((v) => v.mine)) l = (await VOICES.list().catch(() => null)) || VOICES.now; if (!here(my)) return { finished: false };
        await recall(my); if (!here(my)) return { finished: false };
        if (!my.narrator && my.have && my.have.narrator) my.narrator = my.have.narrator;
        if (!my.narrator) { const n = l.filter((v) => /^nano:/.test(v.base || "")), t = n.find((v) => v.name === "Narrator") || n.find((v) => (v.tags || []).includes("narrator")); my.narrator = t ? t.id : ""; }
        if (!o.single) {
          for (const [k, p] of Object.entries((my.have && my.have.people) || {})) if (p.voice && !p.into && !p.not) my.cast[k] = { voice: p.voice, shape: p.shape || null, why: "as before" };
          const ps = P.map((x) => x.text); if (my.S.length > 1) { const f = WHO.found(); my.S.forEach((s, i) => WHO.scan(f, ps.slice(s.a, s.b), i + 1)); my.style = WHO.style(f); }      // (where this text puts the names: found once, over all of it)
          const d = DIRECTOR.run({ paras: ps, title: my.title, people: known(my, ps), style: my.style, rules: "long" }); await d.done; my.d = d; d.stats = Object.assign({ model: "rules", read: 0, kept: 0, wrote: 0, s: 0 }, { s: 0 });
          if (my.kept) { const ids = new Set(d.people.map((p) => p.id)); d.lines = d.lines.map((x) => { const y = my.kept.get(x.p + "." + x.k); return y && (!y.who || ids.has(y.who)) ? Object.assign({}, x, y, { by: "AI" }) : x; }); }
          await casting(my); if (!here(my)) return { finished: false };
        }
        cut(my); my.voiced = JSON.stringify(my.cast); my.at = Math.max(0, my.list.findIndex((p) => p.to > (o.from || 0)));
        const ai = !!o.ai && !o.single && my.d.lines.length > 0, first = my.list[my.at] ? my.S.find((s) => s.b > my.list[my.at].parts[0].in) : null;
        if (ai && o.curtain && first && unread(my).includes(first)) { const old = my.cast; if (!(await readFirst(my, first)) || !here(my)) return { finished: false }; my.cast = my.have || o.cast ? old : {}; await casting(my); cut(my); my.voiced = JSON.stringify(my.cast); keep(my); }
        if (!here(my)) return { finished: false };
        if (!my.guess) my.guess = o.curtain ? Math.round(voicesNeed(my)) : 0; my.voicesFrom = secs(my); note(my, my.warn || "");
        const w = my.wait; my.wait = null; my.reads = true;
        const done = kit.player.play({ text: o.text || P.map((x) => x.text).join("\n"), pieces: my.list, label: o.label || my.title || "the text", narrator: my.narrator, curtain: !!o.curtain, waited: w,
          voiceOf: (who, lang) => { const c = !lang && my.cast[who]; return c ? { voice: c.voice, shape: c.shape || undefined, name: nameOf(my, who) } : null; }, nameOf: (who) => nameOf(my, who), actingLevel: () => 1,
          later: (p) => (ai && !o.curtain && my.reading && !my.reading.stats.s && p.said && !my.d.lines.some((x) => x.by === "AI" && x.p === p.parts[0].in) ? 5 : 0), outlook: (x) => { my.look = x; if (here(my)) emit("outlook", x, my); } }, { from: o.from || 0 });
        if (ai && unread(my).length) readOn(my);
        const r = await done; if (here(my)) { my.playing = false; my.ended = r; if (r.error) my.note = r.error.message; if (my.ctl) my.ctl.abort(); shut(my); emit("ended", r, my); } return r;
      } catch (e) { return here(my) ? fail(e) : { finished: false }; }
    }
    const nameOf = (my, who) => ((my.d && my.d.people.find((p) => p.id === who)) || {}).name || who;
    function shut(my) { if (my.open || (my.o.cast && my.d && Object.keys(my.cast).length)) { my.open = false; call("voice", path(my, "/close"), { method: "POST", json: {}, timeout: 10000 }); } }
    function stop() { const my = job; if (!my) return; job = null; my.playing = false; if (my.ctl) my.ctl.abort(); if (my.carded) setTimeout(() => { if (!job || !job.carded) leave(my); }, 1500); const w = my.wait; my.wait = null; if (w) w.done(); if (my.reads && !my.ended) kit.player.stop(); shut(my); }
    function voice(who, id) {      // by hand: it counts at once, and stays with the file
      const my = job; if (!my) return; my.cast[who] = { voice: id, why: "chosen by hand" }; my.voiced = JSON.stringify(my.cast); if (my.reads) kit.player.update(my.list); if (my.o.cast) call("voice", path(my), { method: "POST", json: { changes: [{ who, set: { voice: id, shape: null } }] }, timeout: 15000 }); emit("people", my);
    }
    function people() { const my = job; if (!my || !my.d) return []; const n = new Map(); for (const l of my.d.lines) if (l.who) n.set(l.who, (n.get(l.who) || 0) + 1); return my.d.people.filter((p) => n.has(p.id)).map((p) => ({ id: p.id, name: p.name, sex: p.sex || "", age: p.age || "", kind: p.kind || "", voice: my.cast[p.id] ? my.cast[p.id].voice : "", why: my.cast[p.id] ? my.cast[p.id].why || "" : "", lines: n.get(p.id) })); }
    function rows() {
      const my = job; if (!my) return []; const look = new Map(((my.look && my.look.lines) || []).map((l) => [l.id, l])), core = kit.player.coreId;
      return my.list.filter((p) => !p.pause).map((p) => { const id = my.reads ? core(p.id) : "", m = id && VKPLAY.made(id), l = look.get(id), c = my.cast[p.who], done = !!(m && m.complete); return { id: p.id, who: p.who ? nameOf(my, p.who) : "", voice: c ? c.voice : my.narrator, mood: [p.mood, p.loud, p.pace, p.sound].filter(Boolean).join(" "), state: p.id === my.heard ? "now" : done ? "ready" : l ? l.state : "planned", sec: m && m.dur ? m.dur : 0, ms: m ? m.ms : 0, x: m && m.ms ? m.dur / (m.ms / 1000) : 0, done_in: l ? l.done_in : 0, text: p.speech }; });
    }
    return { start, stop, voice, people, rows, toggle() { kit.player.toggle(); }, on(k, f) { if (!subs.has(k)) subs.set(k, new Set()); subs.get(k).add(f); return () => subs.get(k).delete(f); }, get job() { return job; } };
  }
  globalThis.VoiceStory = { create, paras, pieces, STRETCH, BEST };
})();
