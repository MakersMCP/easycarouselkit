"use strict";

// The first two steps of reading an outline (outline.js has all five): the text in lines,
// without comments and the settings of other tools, and those in raw slides, each line
// with what it is. What is refused as a whole, a table, a block of code, an address, is
// found here and told by its number and what it is, never by its words.

const { clean, marksStay, codeIn, slashesBefore, endsInPath } = require("./inline");

const KINDS = ["cover", "text", "list", "number", "quote", "picture", "compare", "end"];

// ─── 1. lines ─────────────────────────────────────────────────────────────

const LINE_BREAK = /\r\n?|[\n\v\f\u0085\u2028\u2029]/;

// Takes the comments out of the lines: [{ n, raw }] without those lines that held
// nothing else, and the lines at which one begins that has no end. A `<!--` between
// backticks or after a backslash is words. One without an end hides no more than its
// own line, so that what follows is still read and judged.
function withoutComments(all, open) {
  const kept = [];
  const lastEnd = all.findLastIndex((raw) => raw.includes("-->"));
  // Whether the line begins inside a comment.
  let inside = false;
  all.forEach((raw, i) => {
    const end = inside ? raw.indexOf("-->") : -1;
    if (inside && end < 0) return;
    const { words, had, unclosed } = commentsOut(inside ? raw.slice(end + 3) : raw);
    if (unclosed && i >= lastEnd) open.push(i + 1);
    // A line that held nothing but comments is none.
    if ((!had && !inside) || words.trim()) kept.push({ n: i + 1, raw: words });
    inside = unclosed && i < lastEnd;
  });
  return kept;
}

// One line without its comments: { words, had, unclosed }, whether it had any and whether
// the last one does not end in it. One between backticks is words, and so is one whose <
// has a backslash.
function commentsOut(line) {
  const { spans } = line.includes("<!--") ? codeIn(line) : { spans: [] };
  let [words, had, from, span] = ["", false, 0, 0];
  for (;;) {
    const begin = line.indexOf("<!--", from);
    if (begin < 0) return { words: words + line.slice(from), had, unclosed: false };
    while (span < spans.length && spans[span][1] <= begin) span += 1;
    const inCode = span < spans.length && spans[span][0] < begin;
    if (inCode || slashesBefore(line, begin) % 2) {
      const to = inCode ? spans[span][1] : begin + 4;
      words += line.slice(from, to);
      from = to;
      continue;
    }
    words += line.slice(from, begin);
    had = true;
    const end = line.indexOf("-->", begin + 4);
    if (end < 0) return { words, had, unclosed: true };
    from = end + 3;
  }
}

// How far in a line stands: a tab goes to the next fourth place.
function indentOf(raw) {
  let width = 0;
  for (const letter of raw) {
    if (letter === "\t") width += 4 - (width % 4);
    else if (/\s/.test(letter)) width += 1;
    else break;
  }
  return width;
}

// The settings Marp, Slidev and the front matter of a blog have. Without one of them
// the lines between two `---` are the words of a slide, as opening hours are.
const SETTINGS = new Set(
  ("marp theme class paginate header footer size style headingDivider math title author authors description keywords url " +
    "image background backgroundColor backgroundImage backgroundPosition backgroundRepeat backgroundSize color lang layout " +
    "transition info drawings mdc date tags categories slug draft fonts highlighter lineNumbers level clicks clicksStart " +
    "hideInToc src routeAlias canvasWidth aspectRatio addons defaults download exportFilename export colorSchema favicon zoom " +
    "dragPos disabled preload themeConfig selectable record remoteAssets monaco twoslash presenter titleTemplate permalink " +
    "published excerpt summary weight aliases cover toc type").split(" "),
);
const SETTING = /^([A-Za-z_][\w.-]*)\s*:(?:\s+(.*))?$/;

// The names of the settings the lines from `from` to `to` are, or null where they are
// words: all `key: value`, further in, empty or beginning with "#", or items of the
// setting above them, and one at least has a name of SETTINGS.
function settingsIn(lines, from, to) {
  const names = [];
  let open = false;
  for (let i = from; i < to; i++) {
    const { raw, indent, text } = lines[i];
    if (!text || indent > 0 || raw.startsWith("#")) continue;
    if (open && /^- /.test(text)) continue;
    const m = SETTING.exec(raw.trimEnd());
    if (!m) return null;
    names.push(m[1]);
    open = !m[2];
  }
  return names.some((name) => SETTINGS.has(name)) ? names : null;
}

const isRule = (text) => /^(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/.test(text);
const isFence = (line) => line.indent === 0 && /^---\s*$/.test(line.raw);

// The lines of the text: [{ n, raw, indent, text, hard }], `n` as the person's editor
// counts them, `text` as a screen shows it, `hard` where the line ends by a backslash
// or two spaces; the settings in it by their names; and whether it is a deck of
// another tool, which has such settings at its top. Lines of settings are gone, and
// `begins` stands at the line that ends them, as a slide does begin there.
function linesOf(source, open) {
  const all = withoutComments(source.replace(/^\ufeff/, "").split(LINE_BREAK), open);
  const marks = marksStay(all.map(({ raw }) => raw).join("\n"));
  const shared = all.reduce((least, { raw }) => (raw.trim() ? Math.min(least, indentOf(raw)) : least), Infinity);
  return withoutSettings(all.map((line) => lineOf(line, marks, shared)));
}

// One line with its words alone, how far in it stands, and whether it ends there.
function lineOf({ n, raw }, marks, shared) {
  const words = clean(raw, marks).trim();
  const slash = slashesBefore(words, words.length) % 2 === 1 && !endsInPath(words);
  return {
    n,
    raw: shared ? raw.trimStart() && " ".repeat(indentOf(raw) - shared) + raw.trimStart() : raw,
    indent: raw.trim() ? indentOf(raw) - shared : 0,
    text: withoutMark(slash ? words.slice(0, -1).trimEnd() : words),
    hard: slash || / {2,}$/.test(raw.slice(-2)) || /<br\s*\/?>$/i.test(words.slice(-64)),
  };
}

// The lines without the settings of another tool, their names, and whether it is a deck
// with such at its top. The line that ends settings `begins` a slide.
function withoutSettings(lines) {
  const settings = new Set();
  const out = [];
  const fenceAfter = (at) => lines.findIndex((line, i) => i > at && isFence(line));
  const passOver = (from, end) => {
    const names = end < 0 ? null : settingsIn(lines, from + 1, end);
    if (names) for (const name of names) settings.add(name);
    return Boolean(names);
  };
  const first = lines.findIndex(({ text }) => text);
  const top = first >= 0 && isFence(lines[first]) ? fenceAfter(first) : -1;
  const deck = passOver(first, top);
  if (!deck) return { lines, settings: [], deck };
  out.push({ ...lines[top], begins: true });
  for (let i = top + 1; i < lines.length; ) {
    const end = isFence(lines[i]) ? fenceAfter(i) : -1;
    const passed = passOver(i, end);
    if (passed) out.push({ ...lines[i], begins: true });
    // Else they are words, up to the next line of dashes.
    else out.push(...lines.slice(i, end < 0 ? i + 1 : end));
    i = passed ? end + 1 : end < 0 ? i + 1 : end;
  }
  return { lines: out, settings: [...settings], deck };
}

// A direction mark before a sign of Markdown, as people who write from right to left
// set one at a line's start, would hide the sign.
const MARKED_SIGN = /^[\u061c\u200e\u200f]+(?=#{1,2}\s|[>`|]|[-*•]\s|!\[|\p{Nd}{1,2}[.)]\s|---)/u;
const withoutMark = (text) => text.replace(MARKED_SIGN, "");

// ─── 2. gather ────────────────────────────────────────────────────────────

// What to do about each thing that is not read. Those of a line are told by inline.js.
const REFUSED = {
  code: "a block of code is not drawn; a short command stands in a line between two backticks",
  table: "a table is not drawn; say it as a list or a comparison",
  deeper:
    'a heading with ### or more is not read; "# " begins a slide, "## " one half of a comparison, and any other line stands ' +
    "without a sign",
  underlined:
    'a heading underlined with --- is not read; write it in one line that begins with "# ", or, if the slide shall end here, ' +
    "leave an empty line before the ---",
  equals: 'a line of === is not drawn; write the heading above it in one line that begins with "# "',
  comment: "a comment that begins here with <!-- has no end; write --> where it ends",
  deep: "four spaces or more before a sign make a block of code in Markdown; take the spaces away",
  nested: "an item under an item is not drawn, as a list has one level; write it into the item above it, or as an item of its own",
  empty: "an item has no words; write them, or take the line away",
  note: 'a note box is not drawn; write its words as lines, without the ">" before them',
  inquote: 'a heading, a table, a block of code or a second ">" is not read in a quote; write its words alone after "> "',
  half: 'a "## " has no words; one half of a comparison begins with them, as "## Before"',
  picture:
    "a picture stands alone on its line, as ![what it shows](file.png); give the words beside it, or a second picture, a line " +
    "of their own",
  title: 'after a picture\'s name only "fill" can stand, which lets the picture fill its place; take the other words out',
  noname: "a picture names no file; write its name between the round brackets, as ![what it shows](file.png)",
  web: "a picture is not loaded from an address; save it, write its file's name here and give the folder it is in as pictures",
  whole: "a picture is not taken by its whole path; write its file's name here and give the folder it is in as pictures",
  up: 'a picture\'s name with ".." in it leads out of its folder; write the name as it is in a folder that you give as pictures',
  box: "a box to tick is not drawn; leave the [ ] out",
  footnote: "a footnote is not drawn; write what it says in a line, or leave it out",
  link: "a link is not drawn, as nobody can click on a slide; write its words or its address alone, or code between two backticks",
  address: "an address between < and > is not read; write it without them",
  html: "HTML is not read, only <br> for a new line; write the words alone, or code between two backticks",
  marked: "words marked with == are not read; two stars on both sides make words heavier, as **this**",
  emoji: "an emoji written as its name between two colons is not drawn; write the emoji itself, or leave it out",
  slot: "a slot of Slidev, a name between ::, is not read; leave the line out",
  name: "a sign written as its name, between & and ;, is not read; write the sign itself",
  number: "a number between &# and ; stands for no sign; write the sign itself",
  star: "two stars ** have no second two that end the heavier words; write them, or a backslash before each star that shall be drawn",
  strike: "two signs ~~ have no second two that end the struck words; write them, or a backslash before each that shall be drawn",
  backtick: "a backtick has no second one that ends the command; write it, or ' where it is an apostrophe",
};

const BULLET = "-*+•‣▪◦·";
const ITEM = new RegExp(String.raw`^([${BULLET.replace(/[-*+]/g, "\\$&")}]|\p{Nd}{1,2}[.)])(?:\s+(.*))?$`, "u");
const isBullet = (sign) => BULLET.includes(sign);
// What stands for a sign of section 3 at a line's start, for a line that stands four
// spaces in.
const SIGNED = /^(?:#{1,6}(?:\s|$)|>|!\[|(?:-\s*){3,}$)/;
const FENCE = /^(`{3,}|~{3,})(.*)$/;
const isFenceOfCode = (text) => {
  const m = FENCE.exec(text);
  // What stands between backticks in one line is a command: ```npm test```.
  return m && !(m[1][0] === "`" && m[2].includes("`")) ? m[1] : "";
};
const isRow = (text) => /^\|.*\|$/.test(text);
const isTableRule = (text) => text.includes("|") && text.includes("-") && /^[|:\-\s]+$/.test(text);

// The raw slides: { n, large: { n, text } or null, hash, begun, kind, written, blocks,
// halves: [{ n, text, blocks }], refused }. A block is { type: "line", "item", "quote"
// or "picture", n, last, text, ... }, its text as written; `under` says that it stands
// right under the one before it.
function gather({ lines, deck }) {
  const { slides, faults, said } = new Gathering(lines, deck).all();
  return { slides, faults, said };
}

const isMarkdownHeading = (text) => /^#(?:\s|$)/.test(text);
const justPictures = ({ blocks }) => blocks.length > 0 && blocks.every((block) => block.type === "picture");

// Goes through the lines once, each of which is taken by the first of KINDS_OF_LINE that
// knows it.
class Gathering {
  constructor(lines, deck) {
    Object.assign(this, { lines, deck, slides: [], faults: [], said: { hashes: [], joined: [] } });
    // The slide the lines belong to, and whether a line of dashes, or the settings of a
    // deck, came last.
    this.slide = null;
    this.begun = deck;
    // The item a line further in goes on with, and the last block, for what stands right
    // under it.
    this.item = null;
    this.last = null;
    // The first line after a block of code or a table, and whether it is in a note box.
    this.skip = 0;
    this.boxed = false;
    // For each line, the next one with words, for a heading underlined with ---.
    this.next = [];
    for (let i = lines.length - 1, at = -1; i >= 0; i--) {
      this.next[i] = at;
      if (lines[i].text) at = i;
    }
  }

  all() {
    this.lines.forEach((line, i) => KINDS_OF_LINE.some((take) => take.call(this, line, i)));
    return this;
  }

  begin(n) {
    const begun = this.begun && this.deck;
    this.slide = { n, large: null, hash: false, begun, kind: null, blocks: [], halves: [], refused: false };
    this.slides.push(this.slide);
    this.begun = false;
    this.part();
  }

  // Nothing goes on with what stands above.
  part() {
    this.item = null;
    this.last = null;
  }

  refuse(what, n) {
    if (!this.slide) this.begin(n);
    this.slide.refused = true;
    this.faults.push({ slide: this.slide, what, line: n });
    this.last = null;
  }

  // The lines of the slide, or of its last half.
  get blocks() {
    const { blocks, halves } = this.slide;
    return halves.length ? halves[halves.length - 1].blocks : blocks;
  }

  put(block) {
    if (!this.slide) this.begin(block.n);
    this.blocks.push(block);
    this.last = block;
  }

  // Whether the line `i` stands right under a line of words.
  underWords(i) {
    return Boolean(this.last && this.last.type === "line" && i && this.last.n === this.lines[i - 1].n);
  }

  // The line above a row of dashes or of === is a heading, and is taken so, that what
  // follows is judged as its slide.
  heading(what, block, at = block.n) {
    const { slide } = this;
    this.blocks.pop();
    if (!slide.large && !slide.hash && !slide.blocks.length && !slide.halves.length) this.slides.pop();
    this.begin(block.n);
    this.slide.large = { n: block.n, text: block.text };
    this.refuse(what, at);
    this.item = null;
  }
}

// Each says whether the line is one of its kind, and then does with it what is to be done.
// Their order counts.
const KINDS_OF_LINE = [
  function afterSettings({ begins }) {
    if (!begins) return false;
    this.slide = null;
    this.begun = true;
    return true;
  },

  function empty({ text }) {
    if (text) return false;
    this.last = null;
    this.boxed = false;
    if (this.item) this.item.parted = true;
    return true;
  },

  function insideOfARefused(line, i) {
    return i < this.skip;
  },

  function code({ n, text }, i) {
    const fence = isFenceOfCode(text);
    if (!fence) return false;
    this.refuse("code", n);
    this.skip = fenceEnd(this.lines, i, fence);
    return true;
  },

  function table({ n, text }, i) {
    const { lines } = this;
    const ruled = text.includes("|") && i + 1 < lines.length && isTableRule(lines[i + 1].text);
    if (!isRow(text) && !ruled) return false;
    this.refuse("table", n);
    this.skip = i + 1;
    while (this.skip < lines.length && lines[this.skip].text.includes("|")) this.skip += 1;
    return true;
  },

  function dashes({ text, indent }, i) {
    if (!isRule(text) || indent >= 4) return false;
    // Right under a line of words that begins a paragraph, and with no "# " to come,
    // it is Markdown's underlined heading, and what follows belongs under it.
    const begins = this.underWords(i) && (i < 2 || !this.lines[i - 2].text);
    const then = this.next[i];
    if (begins && /^-+$/.test(text) && then >= 0 && !isMarkdownHeading(this.lines[then].text)) {
      this.heading("underlined", this.last);
      return true;
    }
    this.slide = null;
    this.begun = true;
    this.part();
    return true;
  },

  function equals({ n, text }, i) {
    if (!/^={3,}$/.test(text)) return false;
    if (this.underWords(i)) this.heading("equals", this.last, n);
    else this.refuse("equals", n);
    return true;
  },

  function deeperHeading({ n, text }) {
    if (!/^#{3,}(?:\s|$)/.test(text)) return false;
    this.refuse("deeper", n);
    this.item = null;
    return true;
  },

  function deepSign({ n, text, indent }) {
    if (indent < 4 || !SIGNED.test(text)) return false;
    this.refuse("deep", n);
    return true;
  },

  function largeLine({ n, text }) {
    if (!isMarkdownHeading(text)) return false;
    // A deck of Marp has the slide's picture above its heading.
    const { slide } = this;
    const bare = slide && slide.begun && !slide.large && !slide.hash && !slide.halves.length;
    if (!bare || !justPictures(slide)) this.begin(n);
    const words = withoutClosing(text.slice(1).trim());
    const kind = KIND.exec(words);
    const large = kind ? words.slice(kind[0].length) : words;
    this.slide.hash = true;
    if (kind) this.slide.kind = kind[1].toLowerCase();
    this.slide.large = large ? { n, text: large } : null;
    this.part();
    return true;
  },

  function half({ n, text }) {
    if (!/^##(?:\s|$)/.test(text)) return false;
    const words = withoutClosing(text.slice(2).trim());
    if (!words) this.refuse("half", n);
    else {
      if (!this.slide) this.begin(n);
      this.slide.halves.push({ n, text: words, blocks: [] });
    }
    this.part();
    return true;
  },

  function quote({ n, text, hard }) {
    const { last } = this;
    // ">50 %" is "more than half", but right under a line of a quote it goes on with it.
    if (!text.startsWith(">") || (/^>[\p{Nd}=]/u.test(text) && !(last && last.type === "quote"))) return false;
    this.item = null;
    const words = text.slice(1).trim();
    if (/^\[!\s*[a-z]+\s*\]/i.test(words)) {
      this.refuse("note", n);
      this.boxed = true;
    }
    // The words of a note box are named with it.
    if (this.boxed) return true;
    if (/^(?:>|#{1,6}(?:\s|$))/.test(words) || isRow(words) || isFenceOfCode(words)) this.refuse("inquote", n);
    else {
      const under = Boolean(last && last.type === "quote" && last.text && words);
      this.put({ type: "quote", n, last: n, text: words, hard, under });
    }
    return true;
  },

  function picture({ n, text }) {
    this.boxed = false;
    if (!text.startsWith("![")) return false;
    const { picture, what } = pictureIn(text, this.deck);
    if (what) this.refuse(what, n);
    else this.put({ type: "picture", n, last: n, ...picture });
    this.part();
    return true;
  },

  function item({ n, text, indent, hard }) {
    const m = ITEM.exec(text);
    if (!m) return false;
    const [, sign, words = ""] = m;
    const { item, last } = this;
    // Markdown lets only a list that begins with 1 stand in the middle of a
    // sentence: "Open until" over an indented "24. December" is one item.
    if (item && last === item && indent > item.indent && !isBullet(sign) && digitsOf(sign) !== 1) return false;
    const wrong = item && indent >= item.first + 2 ? "nested" : !item && indent >= 4 ? "deep" : words ? null : "empty";
    if (wrong) {
      this.refuse(wrong, n);
      return true;
    }
    const gap = text.slice(sign.length, text.length - words.length);
    const first = item ? item.first : indent;
    this.put({ type: "item", n, last: n, sign, gap, text: words, hard, indent, first, under: false, parted: false });
    this.item = this.last;
    return true;
  },

  function restOfAnItem({ n, text, indent, hard }) {
    const { item, last } = this;
    if (!item) return false;
    if (indent <= item.indent || (last !== item && indent < item.indent + 2)) {
      if (last !== item) this.item = null;
      return false;
    }
    const ends = item.hard || item.parted;
    if (!ends) this.said.joined.push([item.last, n]);
    Object.assign(item, { text: `${item.text}${ends ? "<br>" : " "}${text}`, hard, parted: false, last: n });
    this.last = item;
    return true;
  },

  function words({ n, text, hard }, i) {
    if (/^(?:#|＃)/.test(text) && (!i || !this.lines[i - 1].text)) this.said.hashes.push(n);
    const { last } = this;
    this.put({ type: "line", n, last: n, text, hard, under: Boolean(last && (last.type === "line" || last.type === "item")) });
    return true;
  },
];

// The kind somebody wrote before the words of the large line.
const KIND = new RegExp(`^(${KINDS.join("|")})\\s*[:：]\\s*`, "i");

// Markdown's closing signs of a heading, "# Options #", which nobody means to draw.
const withoutClosing = (words) => {
  const closed = /(?:^|\s)#+$/.test(words) && slashesBefore(words, words.lastIndexOf("#")) === 0;
  return closed ? words.replace(/#+$/, "").trimEnd() : words;
};

// The line after a block of code. One without an end goes on to the text's end, as in
// Markdown, and is named by its first line.
function fenceEnd(lines, from, fence) {
  for (let i = from + 1; i < lines.length; i++) {
    const m = /^(`{3,}|~{3,})$/.exec(lines[i].text);
    if (m && m[1][0] === fence[0] && m[1].length >= fence.length) return i + 1;
  }
  return lines.length;
}

// A digit of any script as a number. Those of a script stand in a row from 0 to 9, so
// the way back to the first one that is a digit gives the value; four signs of
// mathematics stand in rows right after each other and are taken from their start.
function digitsOf(sign) {
  let value = 0;
  for (const letter of sign) {
    if (!/\p{Nd}/u.test(letter)) break;
    const code = letter.codePointAt(0);
    let zero = code;
    if (code >= 0x1d7ce && code <= 0x1d7ff) zero = 0x1d7ce + Math.floor((code - 0x1d7ce) / 10) * 10;
    else while (zero > code - 9 && /\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero -= 1;
    value = value * 10 + (code - zero);
  }
  return value;
}

// What Marp reads in the words of a picture and no person does: `bg`, a side, a size, a
// filter. A word with a value is Marp's wherever it stands. One without is only where
// all words are Marp's up to it, and there is `bg` or a value among them, or nothing
// else: "fit for winter" is what a picture shows.
const FILTERS = "blur|brightness|contrast|drop-shadow|grayscale|hue-rotate|invert|opacity|saturate|sepia";
const MARP_VALUE = new RegExp(String.raw`^(?:(?:w|h|width|height|left|right|${FILTERS}):\S+|\d+(?:\.\d+)?%)$`, "i");
const MARP_WORD = new RegExp(`^(?:bg|left|right|fit|contain|cover|auto|vertical|${FILTERS})$`, "i");
function withoutMarp(alt) {
  const words = alt.split(/\s+/).filter(Boolean);
  let run = 0;
  while (run < words.length && (MARP_WORD.test(words[run]) || MARP_VALUE.test(words[run]))) run += 1;
  const marps = run === words.length || words.slice(0, run).some((word) => /^bg$/i.test(word) || MARP_VALUE.test(word));
  return words.slice(marps ? run : 0).filter((word) => !MARP_VALUE.test(word)).join(" ");
}

// Whether a bracket among what stands between a picture's brackets closes them, so that
// more stands beside the picture. One written as \) does not, nor one in a name between
// < and >, nor one a file's name goes on after, as in "photo).png" and "Bild 1) neu.png".
function moreBeside(inside) {
  const name = inside.replace(/\s["'“”„‟«»‘’][^"'“”„‟«»‘’]*["'“”„‟«»‘’]$/, "").trimEnd();
  if (/^<[^<>]*>$/.test(name)) return false;
  const text = name.replace(/\\[()]/g, "__");
  let open = 0;
  const at = text.split("").findIndex((sign) => (open += sign === "(" ? 1 : sign === ")" ? -1 : 0) < 0);
  if (at < 0) return false;
  const after = text.slice(at);
  return /\.[a-z][a-z0-9]{2,4}$/i.test(text.slice(0, at)) || !/^[^(]*\.[a-z][a-z0-9]{2,4}$/i.test(after) || /\.[a-z][a-z0-9]{2,4}\)/i.test(after);
}

// Reads a line that begins with "![": { picture: { alt, name, fill } } or { what }, the
// name of what is refused.
function pictureIn(text, deck) {
  const middle = text.indexOf("](");
  if (middle < 0 || !text.endsWith(")")) return { what: "picture" };
  let inside = text.slice(middle + 2, -1).trim();
  if (moreBeside(inside)) return { what: "picture" };
  let fill = false;
  const words = /["'“”„‟«»‘’]$/.test(inside) ? /(?:^|\s)["'“”„‟«»‘’]([^"'“”„‟«»‘’]*)["'“”„‟«»‘’]$/.exec(inside) : null;
  if (words) {
    if (words[1].trim().toLowerCase() !== "fill") return { what: "title" };
    fill = true;
    inside = inside.slice(0, words.index).trim();
  }
  if (/^<.*>$/.test(inside)) inside = inside.slice(1, -1).trim();
  if (/^(?:[a-z][a-z0-9+.-]+:\/\/|data:|blob:|\/\/|www\.)/i.test(inside) && !/^file:/i.test(inside)) return { what: "web" };
  if (/^(?:file:|[a-z]:[\\/]|[\\/~])/i.test(inside)) return { what: "whole" };
  let name = inside.replace(/\\([\\`*_~#>+![\]|<&()])/g, "$1").replace(/\\/g, "/");
  try {
    name = decodeURIComponent(name.replace(/%(?![0-9a-f]{2})/gi, "%25"));
  } catch {
    // Bytes that are no letters: the name is the one that stands there.
  }
  name = clean(name, true).replace(/^(?:\.\/)+/, "");
  if (name.split("/").includes("..")) return { what: "up" };
  if (/^[\\/~]/.test(name)) return { what: "whole" };
  if (!name || /(?:^|\/)\.?$/.test(name)) return { what: "noname" };
  const alt = text.slice(2, middle).trim();
  return { picture: { name, alt: deck ? withoutMarp(alt) : alt, fill } };
}

module.exports = { KINDS, KIND, REFUSED, linesOf, gather, isBullet, digitsOf };
