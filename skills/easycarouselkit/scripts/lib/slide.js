"use strict";

// The fourth and the fifth step of reading an outline (outline.js has all five): one slide
// from its raw lines, with its kind and its parts, and what is judged about them: what a
// kind does not hold, and what it takes no more of.

const { wordsIn } = require("./text");
const { KIND, REFUSED, isBullet } = require("./gather");
const { readInline } = require("./inline");
const { figureOf } = require("./figure");
const { settleItems, settleLines, settleQuote } = require("./settle");

// The most words of each line of the last slide, for it to be an end of its own
// accord.
const END_WORDS = 12;
const MOST = { cover: 2, end: 2, text: 4, number: 2, items: 7, quote: 4, who: 2, half: 4 };
const HOLDS = { list: "item", quote: "quote", picture: "picture", compare: "half" };
const SAY = { item: "list", quote: "quote", picture: "picture", half: "comparison" };
const BRIEF = '"text: " before the large line takes 4, or give them a slide of their own';
const TAKES = { cover: BRIEF, end: BRIEF, number: BRIEF, text: 'a list begins each with "- "' };

// The lines of a slide past this one are counted and not read: the slide is refused for
// their number, and a text of 30,000 lines of one letter would hold up whoever waits.
const READ = 100;
const each = (blocks, say) => blocks.slice(0, READ).map(say);
const ofType = (blocks, type) => blocks.filter((block) => block.type === type);

// ─── the large line and the kind ──────────────────────────────────────────

// The large line of a slide, its lines and its halves. A single "## " is the large line
// where there is no other, else it is a line.
function partsOf(raw, say) {
  const { large, blocks, halves } = raw;
  if (halves.length !== 1) return { large, blocks, halves };
  const [half] = halves;
  if (raw.hash || large) {
    const line = { type: "line", n: half.n, last: half.n, text: half.text, hard: false, under: false };
    return { large, blocks: [...blocks, line, ...half.blocks], halves: [] };
  }
  const above = blocks.find((block) => block.type !== "picture");
  const begin = 'begin the slide with "# ", or write the line under it';
  if (above) say(`a line stands above the "## " that is the large line here; ${begin}`, above.n);
  const kind = KIND.exec(half.text);
  if (kind) raw.kind = kind[1].toLowerCase();
  const text = kind ? half.text.slice(kind[0].length) : half.text;
  return { large: text ? { n: half.n, text } : null, blocks: [...blocks, ...half.blocks], halves: [] };
}

// Whether the large line's words stand in the next line, as under "# cover:".
function wordsBelow({ kind }, blocks) {
  if (!["cover", "end", "number", "quote"].includes(kind) || !blocks.length || blocks[0].type !== "line") return false;
  return kind !== "quote" || !ofType(blocks, "quote").length;
}

// The figure of a large line taken apart, where "number:" stands before it, or where it is
// not the first of several, nothing but one line stands under it, and it is no step.
function figureIn(large, raw, { blocks, halves }, { number, total, step }) {
  if (!large || step) return null;
  const written = raw.kind === "number";
  const alone = !raw.kind && !halves.length && blocks.length <= 1 && blocks.every((block) => block.type === "line");
  return written || (alone && (number > 1 || total === 1)) ? figureOf(large, written) : null;
}

// The kind somebody wrote, else the first that is true.
function kindOf(large, raw, { blocks, halves }, { number, total, step }, taken) {
  if (raw.kind) return raw.kind;
  if (halves.length) return "compare";
  if (ofType(blocks, "item").length) return "list";
  if (ofType(blocks, "quote").length) return "quote";
  if (ofType(blocks, "picture").length) return "picture";
  if (taken) return "number";
  // Steps are all of one kind, the first and the last one too.
  if (step || !large) return "text";
  if (number === 1 && blocks.length <= MOST.cover) return "cover";
  const brief = (part) => wordsIn(part.text).length <= END_WORDS;
  return number === total && blocks.length <= MOST.end && brief(large) && blocks.every(brief) ? "end" : "text";
}

// ─── what is found while a slide is read ──────────────────────────────────

// The ways the lines of one slide are read, each of which puts what it finds into `found`,
// and `wrong()`, whether a fault was found by now: a slide with one is not told as well that
// it lacks what stands in the refused line.
function readerOf(slide, raw, found) {
  const { number } = slide;
  let wrong = raw.refused;
  const say = (words, line) => {
    wrong = true;
    found.holds = true;
    found.faults.push({ words, slide: number, line, judged: slide });
  };
  const partOf = ({ n, text }, options) => {
    const { refused, gaps, underlined, ...part } = readInline(text, options);
    for (const what of refused) {
      wrong = true;
      found.faults.push({ words: REFUSED[what], slide: number, line: n });
    }
    if (gaps.length) found.gaps.push([number, gaps]);
    if (underlined) found.underlined.push(n);
    return { line: n, ...part };
  };
  const lineOf = (block) => partOf(block, { box: block.dash });
  const itemOf = (block) => {
    const mark = isBullet(block.sign) ? "-" : block.sign;
    return { ...partOf(block, { box: true }), mark, number: block.number ?? null, numeral: block.numeral ?? null };
  };
  const pictureOf = ({ n, name, alt, fill }) => {
    const { text, gaps } = readInline(alt);
    if (gaps.length) found.gaps.push([number, gaps]);
    const words = text.replace(/\s+/g, " ").trim();
    found.pictures.push({ slide: number, line: n, name, alt: words });
    return { line: n, name, alt: words, fill };
  };
  // Says it of the first line past the most there can be.
  const most = (all, bound, words) => {
    if (all.length > bound) say(words, all[bound].n);
  };
  return { say, partOf, lineOf, itemOf, pictureOf, most, wrong: () => wrong };
}

// ─── each kind ────────────────────────────────────────────────────────────

// Says what stands in a slide and belongs to another kind.
function judgeForeign({ kind, written }, { blocks, halves }, found, { say }) {
  const has = (type) => (type === "half" ? halves : ofType(blocks, type));
  const foreign = Object.keys(SAY).filter((type) => type !== HOLDS[kind] && has(type).length);
  if (halves.length > 2) {
    found.begins = true;
    const many = `${halves.length} lines with "## " stand in this slide, and a comparison has two halves`;
    say(`${many}; begin each slide with "# "`, halves[2].n);
  }
  for (const type of foreign) {
    const other = SAY[type];
    const [{ n }] = has(type);
    if (written) say(`"${kind}:" takes no ${other}; take the word away, or give the ${other} a slide of its own`, n);
    else say(`a ${SAY[HOLDS[kind]]} and a ${other} do not stand in one slide; give each a slide of its own`, n);
  }
  const [line] = ofType(blocks, "line");
  if (halves.length && line && !foreign.includes("half")) {
    say('a line stands between the large line and the two halves; write it under one of the "## ", or take it out', line.n);
  }
}

// The lines above the blocks of a type, between them and under them.
function around(blocks, type) {
  const own = ofType(blocks, type);
  const [first, last] = [blocks.indexOf(own[0]), blocks.lastIndexOf(own[own.length - 1])];
  return [blocks.slice(0, first), blocks.slice(first, last), blocks.slice(last + 1)].map((part) => ofType(part, "line"));
}

function fillList(slide, raw, { blocks }, { say, lineOf, itemOf, most, wrong }) {
  const items = ofType(blocks, "item");
  if (!items.length) {
    if (!wrong()) say('"list:" needs items, each a line that begins with "- "', raw.n);
    return;
  }
  const [above, between, after] = around(blocks, "item");
  const only = "a list has one line above its items and one under them; write it into an item, or give it a slide of its own";
  const into = "write it into an item, two spaces further in than its sign, or put it above or under the list";
  if (between.length) say(`a line stands between two items; ${into}`, between[0].n);
  most(above, 1, only);
  most(after, 1, only);
  most(items, MOST.items, `${items.length} items, ${MOST.items} is the most; go on with the rest on the next slide`);
  slide.above = above.length ? lineOf(above[0]) : null;
  slide.items = each(items, itemOf);
  slide.lines = each([...after, ...above.slice(1), ...between], lineOf);
}

const tooMuchUnder = (who) => `${who.length} lines under a quote, ${MOST.who} is the most, for who said it`;

function fillQuote(slide, raw, { blocks }, { say, partOf, lineOf, most, wrong }) {
  const quoted = ofType(blocks, "quote");
  if (!quoted.length) {
    // "# quote: Small, but whole" has its words in the large line.
    if (!slide.large && !wrong()) say('"quote:" needs the words that were said; write them after "> " in the next line', raw.n);
    slide.quote = slide.large ? [slide.large] : [];
    slide.large = null;
    const lines = ofType(blocks, "line");
    most(lines, MOST.who, tooMuchUnder(lines));
    slide.who = each(lines, lineOf);
    return;
  }
  const quote = settleQuote(blocks);
  const [above, between, after] = around(blocks, "quote");
  const who = [...quote.who, ...after];
  const full = quote.lines.filter((line) => line.text);
  if (!quote.lines.length && !wrong()) say('the quote has no words; write them after "> "', quoted[0].n);
  if (between.length) say('a line stands between two lines of the quote; begin it with "> " too, or write it under them', between[0].n);
  most(above, slide.large ? 0 : 1, "a quote has one line above it; take the others out, or give them a slide of their own");
  most(full, MOST.quote, `${full.length} lines of a quote, ${MOST.quote} is the most; shorten it, or go on with it on the next slide`);
  most(who, MOST.who, tooMuchUnder(who));
  slide.above = above.length ? lineOf(above[0]) : null;
  slide.quote = each(quote.lines, (line) => (line.text ? partOf(line, { quote: true }) : { line: line.n, text: "", runs: [] }));
  slide.who = each([...who, ...between], lineOf);
}

function fillCompare(slide, raw, { halves }, reader) {
  const { say, wrong } = reader;
  if (halves.length < 2 && !wrong()) {
    say('"compare:" needs two halves; each begins with "## " and its first words, as "## Before"', raw.n);
  }
  slide.halves = halves.slice(0, 2).map((half) => halfOf(half, reader));
  const bare = slide.halves.filter((half) => !half.picture);
  if (slide.halves.length === 2 && bare.length === 1 && !wrong()) {
    say("one half has a picture and the other has none; give both a picture, or both lines", bare[0].line);
  }
}

function halfOf({ n, text, blocks }, { say, partOf, lineOf, itemOf, pictureOf }) {
  const [lines, items, pictures, quotes] = ["line", "item", "picture", "quote"].map((type) => ofType(blocks, type));
  const half = { line: n, head: partOf({ n, text }), lines: [], items: [], ordered: false, picture: null };
  const both = pictures.length > 0 && items.length > 0;
  if (quotes.length) say("a quote does not stand in one half of a comparison; give it a slide of its own", quotes[0].n);
  if (pictures.length > 1) say(`${pictures.length} pictures in one half of a comparison, 1 is the most`, pictures[1].n);
  if (both) say("one half of a comparison holds a picture or a list, not both; take one out", items[0].n);
  else if (items.length && lines.length) {
    say('one half of a comparison holds lines or items, not both; begin each with "- ", or none', lines[0].n);
  }
  const all = blocks.filter((block) => block.type === "line" || block.type === "item");
  const most = pictures.length ? 1 : MOST.half;
  if (all.length > most && !both) {
    const where = `${all.length} lines ${pictures.length ? "beside a picture " : ""}in one half of a comparison, ${most} is the most`;
    say(pictures.length ? where : `${where}; shorten it, or give each half a slide of its own`, all[most].n);
  }
  half.lines = each(lines, lineOf);
  half.items = each(items, itemOf);
  half.ordered = allNumbered(half.items);
  if (pictures.length) half.picture = pictureOf(pictures[0]);
  return half;
}

function fillPicture(slide, raw, { blocks }, { say, lineOf, pictureOf, most, wrong }) {
  const [pictures, lines] = [ofType(blocks, "picture"), ofType(blocks, "line")];
  if (!pictures.length && !wrong()) say('"picture:" needs one, alone on its line, as ![what it shows](file.png)', raw.n);
  const own = 'give each a slide of its own, or each of two a "## " with its words above it';
  most(pictures, 1, `${pictures.length} pictures, and a slide takes one; ${own}`);
  most(lines, 1, `${lines.length} lines beside a picture, 1 is the most; put the others on a slide of their own`);
  if (pictures.length) slide.picture = pictureOf(pictures[0]);
  slide.lines = each(lines, lineOf);
}

// A cover, an end, a text or a number, whose large line was taken apart.
function fillWords(slide, raw, { blocks }, { say, lineOf, most, wrong }, taken) {
  const { kind } = slide;
  const lines = ofType(blocks, "line");
  most(lines, MOST[kind], `${lines.length} lines, ${MOST[kind]} is the most; ${TAKES[kind]}`);
  slide.lines = each(lines, lineOf);
  if (kind !== "text" && !slide.large && !wrong()) {
    say(`"${kind}:" needs words after it, as "# ${kind}: ${kind === "number" ? "31 litres" : "Find the leak"}"`, raw.n);
  }
  if (!taken) return;
  const on = (part) => part && { line: slide.large.line, ...part };
  Object.assign(slide, { before: on(taken.before), figure: on(taken.figure), unit: on(taken.unit), large: null });
}

const FILL = { list: fillList, quote: fillQuote, compare: fillCompare, picture: fillPicture };
const allNumbered = (items) => items.length > 0 && items.every((item) => item.number !== null);

// ─── one slide ────────────────────────────────────────────────────────────

const emptySlide = (number, line) => ({
  number, line, kind: "text", written: false, large: null, above: null, lines: [], items: [], ordered: false,
  before: null, figure: null, unit: null, quote: [], who: [], picture: null, halves: [],
});

// One slide from its raw form. `place` is { number, total, step }: which slide of how many,
// and whether it is one of several steps. What is found is put into `found`: faults that
// have their words, notes to be joined, how many words it has, and `holds`, whether a fault was about what
// the slide holds.
function build(raw, place, found) {
  const slide = emptySlide(place.number, raw.n);
  const reader = readerOf(slide, raw, found);
  const parts = partsOf(raw, reader.say);
  settleItems(raw, [parts.blocks, ...parts.halves.map((half) => half.blocks)]);
  parts.blocks = settleLines(parts.blocks, found.joined);
  parts.halves = parts.halves.map((half) => ({ ...half, blocks: settleLines(half.blocks, found.joined) }));
  if (!parts.large && wordsBelow(raw, parts.blocks)) {
    parts.large = parts.blocks[0];
    parts.blocks = parts.blocks.slice(1);
  }

  const large = parts.large ? reader.partOf(parts.large) : null;
  slide.large = large && large.text ? large : null;
  const taken = figureIn(slide.large, raw, parts, place);
  slide.written = Boolean(raw.kind);
  slide.kind = kindOf(slide.large, raw, parts, place, taken);
  judgeForeign(slide, parts, found, reader);
  (FILL[slide.kind] || fillWords)(slide, raw, parts, reader, taken);
  slide.ordered = allNumbered(slide.items);

  const words = wordsOf(slide);
  if (!words.length && !slide.picture && !reader.wrong()) {
    const empty = 'this slide has no words; write its large line after "# ", or take the slide out';
    found.faults.push({ words: empty, slide: place.number, line: raw.n, judged: slide });
  }
  found.words.push([place.number, wordsIn(words.map((part) => part.text).join("\n")).length]);
  return slide;
}

// The parts of a slide in the order they are read, which is the order they stand in:
// the one of the summary, of the alt text, of the look at an earlier carousel and of
// the drawing. The line above a list's items stands under its title, the one above a
// quote on top.
function wordsOf(slide) {
  const { large, above, lines, items, before, figure, unit, quote, who, halves } = slide;
  const inHalves = halves.flatMap((half) => [half.head, ...half.lines, ...half.items]);
  const parts = [large, above, before, figure, unit, ...quote, ...items, ...inHalves, ...lines, ...who];
  return parts.filter((part) => part && part.text);
}

module.exports = { build, wordsOf };
