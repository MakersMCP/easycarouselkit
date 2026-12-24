"use strict";

// What the numbers mean that the slides of one outline begin with, which no slide tells
// alone: "Slide 2: The problem" says where a slide stands and is no word to be drawn, and
// "2 Print the label" after "1 Open the app" is a step and no figure (design 3, 2 and 7).

const { KIND, isBullet, digitsOf } = require("./gather");
const { readInline } = require("./inline");
const { countOf } = require("./figure");

// No more of a line is looked at, as its number stands at its start.
const START = 200;
const start = (text) => readInline(text.slice(0, START)).text;

// ─── slides that say their own number ─────────────────────────────────────

// What a slide is called where somebody numbers it, and a page, as LinkedIn has them.
// Not "Dia": it is a slide in Dutch and a day in Portuguese.
const SLIDE = [
  "slide|page|folie|seite|slayt|sayfa|diapositive|diapositiva|diapo|l[aáâ]mina|página|pagina|slajd|strona|слайд|страница",
  "スライド|ページ|枚目|幻灯片|幻燈片|投影片|页|頁|张|張|슬라이드|페이지|(?:ال)?شريحة|(?:ال)?صفحة|اسلاید|صفحه|स्लाइड|สไลด์",
].join("|");
const NUMBER = String.raw`(\p{Nd}{1,3})(?![\p{Nd}])[\ufe0f\u20e3]*`;
const OF_ALL = String.raw`(?:\s*(?:\/|of|von|de|di|sur|van|z|из|من|از)\s*\p{Nd}{1,3})?`;
// After it the line ends or a sign parts it from the words: "Slide 1 is where people
// leave" is a sentence.
const PARTED = String.raw`\s*(?:$|[:：|(（\[【\])）】>→•·]|[.\-](?!\p{Nd})|[\u2013\u2014](?!\p{Nd}))`;
const NAME_FIRST = String.raw`(?:${SLIDE})\s*(?:#|no\.?|nr\.?|№)?\s*${NUMBER}${OF_ALL}`;
const NUMBER_FIRST = String.raw`(?:第\s*)?${NUMBER}[.\s]*(?:${SLIDE})`;
const LABEL = new RegExp(String.raw`^[\s\p{P}\p{S}\ufe0f]*(?:${NAME_FIRST}|${NUMBER_FIRST})${PARTED}`, "iu");

// As a thread counts its posts, "1/7". "1/5 of all mail" is a share.
const COUNT = /^[\s\p{P}]*(\p{Nd}{1,2})\s*\/\s*(\p{Nd}{1,2})(?![\p{Nd}/])/u;

// The number a line gives its own slide, of `total` in all, or null.
function labelOf(text, total = 0) {
  const words = start(text);
  const label = LABEL.exec(words);
  if (label) return digitsOf(label[1] || label[2]);
  const count = COUNT.exec(words);
  return count && digitsOf(count[2]) === total ? digitsOf(count[1]) : null;
}

const asWritten = (block) => (block.type === "item" && !isBullet(block.sign) ? block.sign + block.gap + block.text : block.text);

// The first line of a slide, { n, text }, or null for one of pictures alone.
function firstLine({ large, blocks, halves }) {
  if (large) return large;
  const block = blocks.find(({ type }) => type !== "picture");
  if (block) return { n: block.n, text: asWritten(block) };
  return halves.length ? { n: halves[0].n, text: halves[0].text.replace(KIND, "") } : null;
}

// The lines of a text without a sign that begins a slide at which its writer began one:
// the heads of its halves and the first line of each paragraph, or every line where the
// very first one has its number. A list of what stands on which slide is none.
function beginnings(raw) {
  const first = firstLine(raw);
  if (!first) return [];
  const all = labelOf(first.text) === 1;
  const lines = [...raw.blocks, ...raw.halves.flatMap((half) => [{ ...half, type: "half" }, ...half.blocks])];
  const begins = (block) => (block.type === "item" ? all && !isBullet(block.sign) : block.type !== "picture" && (all || !block.under));
  const begun = lines.filter((block) => block.n !== first.n && begins(block));
  return [first, ...begun.map((block) => ({ n: block.n, text: asWritten(block) }))];
}

// The lines that say the number of the slide they begin, where two or more do. A deck
// about a talk has "Slide 1: the hook" on its second slide, and there it is words.
function numberedLines(raws) {
  let found = [];
  if (raws.length === 1) {
    for (const { n, text } of beginnings(raws[0])) if (labelOf(text) === found.length + 1) found.push(n);
  } else {
    const firsts = raws.map(firstLine);
    found = firsts.filter((line, i) => line && labelOf(line.text, raws.length) === i + 1).map(({ n }) => n);
  }
  return found.length > 1 ? found : [];
}

// ─── steps ────────────────────────────────────────────────────────────────

// The large line of a slide with its kind, where one is written: a single "## " is one, too.
function largeOf({ large, kind, blocks, halves }) {
  if (large) return { kind, text: large.text };
  if (halves.length !== 1 || blocks.some(({ type }) => type !== "picture")) return { kind, text: "" };
  const written = KIND.exec(halves[0].text);
  return { kind: written && written[1].toLowerCase(), text: halves[0].text.slice(written ? written[0].length : 0) };
}

// The slides that are steps: two or more, one right after the other, each large line of
// which begins with a whole number that is one more than the one before.
function stepsOf(raws) {
  const counts = raws.map((raw) => {
    const { kind, text } = largeOf(raw);
    // A figure somebody named is one.
    return kind === "number" ? null : countOf(start(text));
  });
  const goesOn = (i) => i > 0 && i < counts.length && counts[i] !== null && counts[i - 1] === counts[i] - 1;
  return new Set(raws.filter((raw, i) => goesOn(i) || goesOn(i + 1)));
}

module.exports = { numberedLines, stepsOf };
