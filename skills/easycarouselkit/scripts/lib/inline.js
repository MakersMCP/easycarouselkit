"use strict";

// What stands inside one line of an outline (design 3.4, 3.5 and 3.9): words that
// are heavier, struck or a command, line breaks, signs written by name or number,
// and what is refused there. All other signs are words and are drawn as they stand:
// a star in "Kund*innen", an underscore in "max_retries".
//
// Every step here goes through a line once, or from one sign to the next of its
// kind, so its time grows with the line and no faster: build() reads an outline of
// 64 KiB in one line, and whoever asks build() waits two seconds and no longer.

const { struckWhole } = require("./text");
const { withoutHidden } = require("./unseen");

// ─── characters no screen shows ───────────────────────────────────────────

// Three that a slide needs and unseen.js takes away: the soft hyphen, where a long
// word may part, the word joiner, which is a hard space without a width, and the
// direction marks, without which "C++" stands on the wrong side in an Arabic line.
const DIRECTION = /[\u061c\u200e\u200f]/g;
const KEPT = /[^\u00ad\u2060\u061c\u200e\u200f]+/g;
const REPEATED = /([\u00ad\u2060\u061c\u200e\u200f])[\u00ad\u2060\u061c\u200e\u200f]+/g;
const NEEDLESS = /(?<![\p{L}\p{M}])\u00ad|\u00ad(?![\p{L}\p{M}])|(?<!\S)\u2060|\u2060(?!\S)/gu;
const RIGHT_TO_LEFT = /(?=\p{L})[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}]/gu;
// Three signs every font of letters has, which this selector would turn into colored pictures.
const COLORED_SIGN = /(?<=[\u00a9\u00ae\u2122])\ufe0f/g;
const count = (pattern, text) => (text.match(pattern) || []).length;

// Whether the direction marks of a whole text stay: only where it has a letter
// written from right to left for each of them, as a row of marks can spell what no
// screen shows (kit lesson 3.40).
const marksStay = (text) => count(DIRECTION, text) <= count(RIGHT_TO_LEFT, text);

// One line as a screen shows it: a tab as a space, the other control characters and
// what no screen shows out, but for what a language needs, and a sign with a stroke
// as one character.
const PLAIN = /^[\x20-\x7e]*$/;
function clean(line, marks) {
  if (PLAIN.test(line)) return line;
  const kept = marks ? line : line.replace(DIRECTION, "");
  return struckWhole(kept
    .replace(/\t/g, " ")
    .replace(/[\u0000-\u001f\u007f-\u009f]+/g, "")
    .replace(KEPT, (piece) => withoutHidden(piece))
    .replace(REPEATED, "$1")
    .replace(COLORED_SIGN, "")
    .replace(NEEDLESS, ""));
}

// ─── the signs of a line ──────────────────────────────────────────────────

// Where the backticks of a line begin and end what is written as it stands: a run of
// them is closed by the next run of the same length. { spans: [[from, to, ticks]],
// open: whether a run has no second one }.
function codeIn(line) {
  const runs = [];
  for (const m of line.matchAll(/`+/g)) {
    // A backslash before a backtick draws it, so what opens begins one later. One that
    // closes is not looked at so, as a path between backticks may end in a backslash.
    const drawn = slashesBefore(line, m.index) % 2;
    runs.push({ at: m.index, drawn, ticks: m[0].length, next: -1 });
  }
  // The next run of the same length, found from the end of the line to its start.
  const after = new Map();
  for (let i = runs.length - 1; i >= 0; i--) {
    const ticks = runs[i].ticks - runs[i].drawn;
    if (ticks && after.has(ticks)) runs[i].next = after.get(ticks);
    after.set(runs[i].ticks, i);
  }
  const spans = [];
  let open = false;
  for (let i = 0; i < runs.length; i++) {
    const { at, drawn, ticks, next } = runs[i];
    if (next >= 0) {
      spans.push([at + drawn, runs[next].at + runs[next].ticks, ticks - drawn]);
      i = next;
    } else if (ticks > drawn) open = true;
  }
  return { spans, open };
}

function slashesBefore(line, at) {
  let n = 0;
  while (at - n > 0 && line[at - n - 1] === "\\") n += 1;
  return n;
}

// A path of Windows up to the next space, backtick or break, as C:\_data\[old] and
// \\server\_share: its backslashes part folders and are drawn. Where the first ones are
// written twice, C:\\data, somebody escaped them, and one of two is drawn as elsewhere.
const DRIVE = String.raw`[a-z]:\\(?!\\)`;
const SHARED = String.raw`\\\\(?=[\p{L}\p{N}_]|[.?]\\)`;
// Japanese, Chinese, Korean and Thai put no space before it.
const WITHIN = String.raw`(?<![\p{N}\p{M}_:/\\.]|(?![\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}\p{Script=Thai}])\p{L})`;
const PATH = new RegExp(`${WITHIN}(?:${DRIVE}|${SHARED})(?:(?!<br)[^\\s\`])*`, "giu");

// Where the paths of a line begin and end: [[from, to]]. Stars on both sides of one, as in
// **C:\_data\**, make it heavier and are none of it.
function pathsIn(line) {
  if (!line.includes("\\")) return [];
  return [...line.matchAll(PATH)].map((m) => {
    const [from, to] = [m.index, m.index + m[0].length];
    const [stars] = /\*{0,3}$/.exec(line.slice(Math.max(0, from - 3), from));
    const last = /\\(\*{1,3})[^\p{L}\p{N}\\*]{0,4}$/u.exec(m[0].slice(-8));
    return [from, stars && last && last[1] === stars ? to - last[0].length + 1 : to];
  });
}

// Whether a line ends with a path, "It lies in C:\data\", the last backslash of which is
// no break.
const endsInPath = (line) => pathsIn(line).some(([, to]) => to === line.length);

// What a backslash draws as itself; before anything else it is a word's own, as in
// C:\data.
const ESCAPED = new Set("\\`*_~#>-+![].|<&");
const NAMED = new Map([["nbsp", "\u00a0"], ["shy", "\u00ad"], ["amp", "&"], ["lt", "<"], ["gt", ">"], ["quot", '"']]);
const REFERENCE = /&(?:#(\d{1,8})|#[xX]([0-9a-fA-F]{1,7})|([a-zA-Z][a-zA-Z0-9]{1,31}));/y;
const BREAK = /<br\s*\/?>/iy;

// The sign a number stands for, or "" for one that stands for none.
function byNumber(decimal, hexadecimal) {
  const code = decimal ? parseInt(decimal, 10) : parseInt(hexadecimal, 16);
  const none = code < 32 || (code > 126 && code < 160) || (code >= 0xd800 && code <= 0xdfff) || code > 0x10ffff;
  return none ? "" : String.fromCodePoint(code);
}

// A letter for the rule of a single star. Those of Japanese, Chinese, Korean and
// Thai are none there: they stand beside a star without a space.
const LETTER = /(?![\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}\p{Script=Thai}])[\p{L}\p{N}\p{M}]/u;
const charBefore = (line, at) => (at <= 0 ? "" : /[\udc00-\udfff]/.test(line[at - 1]) && at > 1 ? line.slice(at - 2, at) : line[at - 1]);
const charAfter = (line, at) => (at >= line.length ? "" : String.fromCodePoint(line.codePointAt(at)));

// Whether a single star may begin or end heavier words; any other is drawn.
const opens = (before, after) => !(before && (LETTER.test(before) || /[./*\\]/.test(before))) && after !== "" && !/[\s./]/.test(after);
const closes = (before, after) => before !== "" && !/\s/.test(before) && !(after && (LETTER.test(after) || /[/*]/.test(after)));

// A line in pieces: { text }, { text, command }, { break } and the marks { star: n }
// and { strike }, with what the marks need to be told apart; and `bare`, the line
// with each sign that is only drawn there blanked, for the patterns of refusals().
function pieces(line) {
  const taken = new Pieces(line);
  taken.all();
  const { out, wrong, bare } = taken;
  return { out, wrong, bare };
}

// Goes through a line from sign to sign.
class Pieces {
  constructor(line) {
    const { spans, open } = codeIn(line);
    // `bare` is as long as the line, without what stands between backticks or is taken.
    Object.assign(this, { line, out: [], wrong: new Set(open ? ["backtick"] : []), bare: "", from: 0 });
    // The code and the paths of the line, each as places in it, and the ones that are next.
    Object.assign(this, { spans, span: 0, paths: pathsIn(line), path: 0 });
  }

  all() {
    const { line, spans, paths } = this;
    const signs = /[\\`*~&<]/g;
    for (;;) {
      signs.lastIndex = this.from;
      const m = signs.exec(line);
      const at = m ? m.index : line.length;
      this.words(line.slice(this.from, at));
      this.seen(at);
      if (!m) return;
      while (this.span < spans.length && spans[this.span][0] < at) this.span += 1;
      while (this.path < paths.length && paths[this.path][1] <= at) this.path += 1;
      this[TAKEN_BY[m[0]]](at);
    }
  }

  words(text) {
    const last = this.out[this.out.length - 1];
    if (!text) return;
    if (last && last.text !== undefined && !last.command) last.text += text;
    else this.out.push({ text });
  }

  blank(to) {
    this.bare += BLANK.repeat(to - this.from);
    this.from = to;
  }

  seen(to) {
    this.bare += this.line.slice(this.from, to);
    this.from = to;
  }

  backslash(at) {
    const { line } = this;
    const next = line[at + 1];
    const path = this.paths[this.path];
    if (path && path[0] <= at) this.inPath(at, path[1]);
    else if (next !== undefined && ESCAPED.has(next)) {
      this.words(next);
      this.blank(at + 2);
    } else {
      this.words("\\");
      this.seen(at + 1);
    }
  }

  // With the sign after it, or with all the stars of src\**\a.ts, which are the path's.
  inPath(at, end) {
    const { line } = this;
    let to = at + 1;
    if (to < end && ESCAPED.has(line[to])) to += 1;
    while (line[at + 1] === "*" && to < end && line[to] === "*") to += 1;
    this.words(line.slice(at, to));
    this.blank(to);
  }

  backtick(at) {
    const { line } = this;
    const span = this.spans[this.span];
    if (!span || span[0] !== at) {
      let to = at;
      while (line[to] === "`") to += 1;
      this.words(line.slice(at, to));
      this.blank(to);
      return;
    }
    const [, to, ticks] = span;
    const text = line.slice(at + ticks, to - ticks);
    // One space on each side parts the words from a backtick of their own.
    const parted = text.startsWith(" ") && text.endsWith(" ") && /[^ ]/.test(text);
    this.out.push({ text: parted ? text.slice(1, -1) : text, command: true });
    this.blank(to);
  }

  marks(at) {
    const { line } = this;
    const sign = line[at];
    let to = at;
    while (line[to] === sign) to += 1;
    const many = to - at;
    const [before, after] = [charBefore(line, at), charAfter(line, to)];
    // "src/**/a.ts" and "**/*.ts" are names of files.
    const glob = many === 2 && after === "/" && (before === "/" || line[to + 1] === "*");
    if (sign === "*" && many < 4 && !glob) {
      this.out.push({ star: many, opens: opens(before, after), closes: closes(before, after) });
    } else if (sign === "~" && many === 2) this.out.push({ strike: true });
    else this.words(line.slice(at, to));
    this.seen(to);
  }

  reference(at) {
    REFERENCE.lastIndex = at;
    const sign = REFERENCE.exec(this.line);
    if (!sign) {
      this.words("&");
      this.seen(at + 1);
      return;
    }
    const [all, decimal, hex, name] = sign;
    const drawn = name ? NAMED.get(name) || "" : byNumber(decimal, hex);
    if (!drawn) this.wrong.add(name ? "name" : "number");
    this.words(drawn);
    this.blank(at + all.length);
  }

  lineBreak(at) {
    BREAK.lastIndex = at;
    const found = BREAK.exec(this.line);
    if (!found) {
      this.words("<");
      this.seen(at + 1);
      return;
    }
    this.out.push({ break: true });
    this.blank(at + found[0].length);
  }
}

const TAKEN_BY = { "\\": "backslash", "`": "backtick", "*": "marks", "~": "marks", "&": "reference", "<": "lineBreak" };
// Stands for what a pattern must not look into. No outline has it: it is of no
// script, and one that is in a text is read as nothing more than itself.
const BLANK = "\ue000";

// ─── heavier and struck words ─────────────────────────────────────────────

// Which of the stars make words heavier and which are drawn. Two stars do wherever
// they stand; a single one only where opens() and closes() let it, and only up to
// the very next one, so "Kund*innen und Partner*innen" keeps both. Three are both.
function weigh(out, wrong) {
  const stars = out.filter((piece) => piece.star);
  const double = stars.filter((piece) => piece.star > 1);
  if (double.length % 2) {
    wrong.add("star");
    double.pop().plain = "**";
  }
  for (const piece of double) piece.twice = true;
  const single = stars.filter((piece) => piece.star !== 2);
  const three = single.filter((piece) => piece.star === 3);
  for (let i = 0; i + 1 < three.length; i += 2) three[i].paired = three[i + 1].paired = true;
  for (let i = 0; i < single.length; i++) {
    const [one, next] = [single[i], single[i + 1]];
    if (one.paired) continue;
    // The third star of "***a** b*" goes with the single one after it.
    const pair = next && !next.paired && (one.star === 3 || next.star === 3 || (one.opens && next.closes));
    if (!pair) {
      one.plain = (one.plain || "") + "*";
      continue;
    }
    one.once = next.once = true;
    i += 1;
  }
  const strikes = out.filter((piece) => piece.strike);
  if (strikes.length % 2) {
    wrong.add("strike");
    strikes.pop().plain = "~~";
  }
}

// The runs of a line: the pieces with their marks worked into them, each row of
// spaces one space, and none at the line's ends or beside a break. `hidden` says that a
// sign in it may be one no screen shows.
function runsOf(out, hidden) {
  const runs = [];
  let [twice, once, struck] = [false, false, false];
  let space = true;
  const put = (text, command) => {
    let words = (hidden ? clean(text, true) : text).replace(/ {2,}/g, " ");
    if (space) words = words.replace(/^ /, "");
    if (!words) return;
    space = words.endsWith(" ");
    const run = { text: words };
    if (twice || once) run.heavier = true;
    if (command) run.command = true;
    if (struck) run.struck = true;
    const last = runs[runs.length - 1];
    if (last && !last.break && ["heavier", "command", "struck"].every((mark) => last[mark] === run[mark])) last.text += words;
    else runs.push(run);
  };
  for (const piece of out) {
    if (piece.break) {
      trimEnd(runs);
      if (runs.length) runs.push({ break: true, text: "\n" });
      space = true;
    } else if (piece.star) {
      if (piece.twice) twice = !twice;
      if (piece.once) once = !once;
      if (piece.plain) put(piece.plain);
    } else if (piece.strike) {
      if (piece.plain) put(piece.plain);
      else struck = !struck;
    } else put(piece.text, piece.command);
  }
  trimEnd(runs);
  while (runs.length && runs[runs.length - 1].break) runs.pop();
  return runs;
}

// Takes the space off the end of the last run, and the run with it where it was no
// more than that.
function trimEnd(runs) {
  const last = runs[runs.length - 1];
  if (!last || last.break) return;
  last.text = last.text.replace(/ $/, "");
  if (!last.text) runs.pop();
}

// ─── what is refused in a line ────────────────────────────────────────────

const HTML = new Set(
  ("a abbr acronym address applet area article aside audio b base basefont bdi bdo big blink blockquote body button canvas " +
    "caption center circle cite code col colgroup data datalist dd del details dfn dialog dir div dl dt em embed fieldset " +
    "figcaption figure font footer form frame frameset g h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins " +
    "kbd label legend li line link main map mark marquee menu meta meter nav nobr noframes noscript object ol optgroup option " +
    "output p param path picture polygon pre progress q rect rp rt ruby s samp script search section select slot small source " +
    "span strike strong style sub summary sup svg table tbody td template textarea tfoot th thead time title tr track tt u ul " +
    "var video wbr").split(" "),
);
const VOID = new Set(["area", "base", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
// The name ends where its letters do, so that a "<" with a long word after it and no ">"
// is looked at once and not once for each letter.
const TAG = /<(\/?)(\p{L}[\p{L}\p{M}\p{N}]*)(?![\p{L}\p{M}\p{N}])([^<>]*)>/gu;
const JOINED = /[\p{L}\p{N}\p{M}_]/u;

// What stands between < and > in a line: { html: true } where a name is one of
// HTML's, and the places that wait for words, as <your name>. "Array<string>" and
// "a<b and c>d" have one right after a letter and are words, but for a tag with a
// second one or with a value.
function tagsOf(bare) {
  const tags = [...bare.matchAll(TAG)];
  const closed = new Set(tags.filter((m) => m[1]).map((m) => m[2].toLowerCase()));
  const gaps = [];
  let html = /<(?:!|\?)[a-zA-Z]/.test(bare) || closed.size > 0;
  for (const m of tags) {
    if (m[1]) continue;
    const name = m[2].toLowerCase();
    const beside = JOINED.test(charBefore(bare, m.index));
    if (HTML.has(name) && /^(?:[\s/]|$)/.test(m[3])) {
      if (!beside || closed.has(name) || VOID.has(name) || m[3].includes("=")) html = true;
    } else if (!beside && !/^(?::\/\/|:[^\s]|[^\s@]*@)/.test(m[3])) gaps.push([m.index, m.index + m[0].length]);
  }
  return { html, gaps };
}

// Any [...] with a letter in it waits for words, but [x], a footnote or a note's
// name, and one right after a letter or another bracket, as in arr[i][j].
const GAP = /(?<![\p{L}\p{N}\p{M}_)\]])\[([^[\]]*)\](?![[(])/gu;
const isGap = (inside) => /\p{L}/u.test(inside) && !/^(?:x|[\^!].*)$/iu.test(inside);

const ADDRESS = /<(?:[a-z][a-z0-9+.-]{1,30}:\/\/|mailto:|tel:)[^\s<>]*>|<[^\s<>@]{1,64}@[^\s<>@]+>/i;
const EMOJI = /(?<!\S):([a-z0-9_+-]{1,64}):(?!\S)/g;
const MARKED = /(?<![\p{L}\p{N}=])==(?![=\s])[^=]*[^=\s]==(?![\p{L}\p{N}=])/u;
// `_word_`, and `__two words__` or `__Word__`, as `__init__` is a name.
const UNDERLINED = /(?<![\p{L}\p{N}\p{M}_])(_{1,2})(?![\s_])([^_]*[^\s_])\1(?![\p{L}\p{N}\p{M}_])/gu;

// [words](address), [words][1], and the line that gives such a number its address.
const NUMBERED_LINK = /(?<![\p{L}\p{N}\p{M}_)\]])\[[^[\]]+\]\[[^[\]]*\]/u;
const LINK_ADDRESS = /^\[[^[\]]+\]:\s*(?:[a-z][a-z0-9+.-]{1,30}:\/\/|www\.|<)/i;
function linkIn(bare) {
  const from = bare.indexOf("[");
  const middle = from < 0 ? -1 : bare.slice(from).search(/\]\((?=\S)/);
  return (middle >= 0 && bare.indexOf(")", from + middle) >= 0) || NUMBERED_LINK.test(bare) || LINK_ADDRESS.test(bare);
}

// The names of what a line holds that is refused, in the order they are told.
function refusals(bare, wrong, { box = false } = {}) {
  const found = [];
  const picture = /!\[[^[\]]*\]\(/.test(bare);
  if (picture) found.push("picture");
  if ((box ? /^\[[ xX]?\](?:\s|$)/ : /^\[ ?\](?:\s|$)/).test(bare)) found.push("box");
  if (/\[\^[^\s[\]]+\]/.test(bare)) found.push("footnote");
  else if (!picture && linkIn(bare)) found.push("link");
  if (ADDRESS.test(bare)) found.push("address");
  if (tagsOf(bare).html) found.push("html");
  if (MARKED.test(bare)) found.push("marked");
  if ([...bare.matchAll(EMOJI)].some((m) => /[a-z]/.test(m[1]))) found.push("emoji");
  if (/^::[\w-]{1,64}::$/.test(bare)) found.push("slot");
  return [...found, ...wrong];
}

// ─── one line ─────────────────────────────────────────────────────────────

// The words of a line without its marks, for a message.
const unmarked = (text) => text.replace(/\*\*|~~|`/g, "").replace(/<br\s*\/?>/gi, " ").trim();

const SIGNS = /[\\`*~&<[_=:]/;

// Reads the words of one line: { text, runs, refused: the names of what cannot be
// read (outline.js has the words for them), gaps: ["[price]"], underlined: true
// where _word_ looks like Markdown }. `box` says that the line may begin with a box
// to tick, as an item does; `quote` that a gap in it counts only where it is the
// whole line, as an editor's words stand in brackets in a quote.
function readInline(line, { box = false, quote = false } = {}) {
  // Most lines have none of the signs all of this is about.
  if (!SIGNS.test(line)) {
    const text = line.trim().replace(/ {2,}/g, " ");
    return { text, runs: text ? [{ text }] : [], refused: [], gaps: [], underlined: false };
  }
  const { out, wrong, bare } = pieces(line);
  weigh(out, wrong);
  // A sign by its number or name can be one no screen shows, too.
  const runs = runsOf(out, /&(?:#|shy;)/.test(line));
  const waiting = [...bare.matchAll(GAP)].filter((m) => isGap(m[1])).map((m) => [m.index, m.index + m[0].length]);
  const places = [...waiting, ...tagsOf(bare).gaps].sort((a, b) => a[0] - b[0]);
  const whole = unmarked(line);
  const gaps = places.map(([from, to]) => unmarked(line.slice(from, to))).filter((gap) => !quote || gap === whole);
  const underlined = [...bare.matchAll(UNDERLINED)].some((m) => m[1] === "_" || !/^[a-z0-9]+$/.test(m[2]));
  return { text: runs.map((run) => run.text).join(""), runs, refused: refusals(bare, wrong, { box }), gaps, underlined };
}

// Part of what readInline() gave, from one place of its text to another, without
// the spaces and breaks at its ends.
function slice({ text, runs }, from, to = text.length) {
  while (from < to && /\s/.test(text[from])) from += 1;
  while (to > from && /\s/.test(text[to - 1])) to -= 1;
  const cut = [];
  let at = 0;
  for (const run of runs) {
    const [a, b] = [Math.max(from, at), Math.min(to, at + run.text.length)];
    if (a < b) cut.push({ ...run, text: run.text.slice(a - at, b - at) });
    at += run.text.length;
  }
  return { text: text.slice(from, to), runs: cut };
}

module.exports = { clean, marksStay, codeIn, slashesBefore, endsInPath, readInline, slice };
