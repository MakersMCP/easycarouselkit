"use strict";

// The third step of reading an outline (outline.js has all five): what only the slide as a
// whole tells of its lines, which of them are items of a list, which were one before
// somebody wrapped them, and who said a quote.

const { clusters } = require("./text");
const { isBullet, digitsOf } = require("./gather");

// The months of the languages that write a day with a dot, "1. Januar": German, Danish,
// Norwegian, Finnish, Czech and Slovak.
const MONTH = new RegExp(
  "^(?:januar|jänner|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|" +
    "jan|feb|mär|apr|jun|jul|aug|sept?|okt|nov|dez|" +
    "marts|mars|maj|december|desember|dec|des|(?:tammi|helmi|maalis|huhti|touko|kesä|heinä|elo|syys|loka|marras|joulu)kuuta|" +
    "ledna|února|března|dubna|května|června|července|srpna|září|října|listopadu|prosince|" +
    "januára|februára|marca|apríla|mája|júna|júla|augusta|septembra|októbra|novembra|decembra)(?![\\p{L}\\p{M}\\p{N}])",
  "iu",
);

// Which of the lines with a sign are items. Counted over the whole slide, as each half
// of a comparison can have a single one. A sign that stands once beside one that stands
// more often is a footnote's, "* zzgl. 19 % MwSt." under a list with "-", and its line
// stays as it is, unless it stands in the middle of the list.
// `scopes` are the lines of the slide and those of each half.
function settleItems(slide, scopes) {
  const all = scopes.flat().filter((block) => block.type === "item");
  if (!all.length) return;
  const written = slide.kind === "list";
  const often = new Map();
  for (const block of all) often.set(signOf(block), (often.get(signOf(block)) || 0) + 1);
  const twice = (block) => often.get(signOf(block)) > 1;
  const most = Math.max(...often.values());
  const bullets = all.filter((block) => isBullet(block.sign)).length;
  for (const scope of scopes) {
    const items = scope.filter((block) => block.type === "item");
    const inOrder = numberItems(items.filter((block) => !isBullet(block.sign) && (written || twice(block))));
    items.forEach((block, i) => {
      if (written) block.item = true;
      else if (!isBullet(block.sign)) block.item = twice(block) && inOrder;
      else if (twice(block)) block.item = true;
      else block.item = bullets > 1 && (most < 2 || (i > 0 && i < items.length - 1));
    });
    joinNumbers(items.filter((block) => block.item && block.number !== undefined));
  }
  all.filter((block) => !block.item).forEach(asLine);
}

const signOf = (block) => (isBullet(block.sign) ? block.sign : block.sign.at(-1));

// Gives each item the number that was written, and says whether they go up by one. A row
// of 1. is counted, as Markdown does. Two hours of the 24th of January are not, and no
// more is the first day of two months.
function numberItems(items) {
  const numbers = items.map((block) => digitsOf(block.sign));
  const ones = numbers.length > 1 && numbers.every((number) => number === 1);
  const counted = ones && !items.every((block) => MONTH.test(block.text));
  items.forEach((block, i) => {
    block.number = counted ? i + 1 : numbers[i];
    block.numeral = counted ? inDigitsOf(block.sign, i + 1) : block.sign.slice(0, -1);
  });
  return counted || numbers.every((number, i) => !i || number === numbers[i - 1] + 1);
}

// A number in the digits of a sign that has a 1.
function inDigitsOf(sign, number) {
  const one = sign.slice(0, -1).match(/./gu).pop();
  return Array.from(String(number), (digit) => String.fromCodePoint(one.codePointAt(0) - 1 + Number(digit))).join("");
}

// "24. Januar" and "25. Januar", "1. gün" and "2. gün" are items without a number: it is
// a part of their words, and without its dot, in a column of its own, "1 gün" is one day
// and not the first. So it is where each begins with a month, or all with the same word,
// which has a small letter or is a German one that is counted so. "1. Add flour" and
// "2. Add water" are steps.
const GERMAN = "Tag|Woche|Monat|Quartal|Halbjahr|Jahr|Stunde|Minute|Etage|Stock|Stockwerk|Platz|Kapitel|Teil|Runde|Klasse";
const ORDERED = new RegExp(String.raw`^(?:\p{Ll}|(?:${GERMAN})$)`, "u");
const firstWord = (block) => /^[\p{L}\p{M}]*/u.exec(withoutSigns(block.text))[0];
function joinNumbers(items) {
  if (!items.length || !items.every((block) => block.sign.endsWith("."))) return;
  const word = firstWord(items[0]);
  const rising = items.length > 1 && items.some((block) => digitsOf(block.sign) !== 1);
  const same = rising && ORDERED.test(word) && items.every((block) => firstWord(block) === word);
  if (!same && !items.every((block) => MONTH.test(block.text))) return;
  for (const block of items) {
    Object.assign(block, { text: block.sign + block.gap + block.text, sign: "-", number: null, numeral: null });
  }
}

// What is no item is a line as it stands, but for a single "- ".
function asLine(block) {
  block.type = "line";
  if (block.sign === "-") block.dash = true;
  else block.text = block.sign + block.gap + block.text;
}

const LONG = 40;
const SENTENCE = /[.!?:;…‽。．！？：；｡؟؛۔।॥։።፧၊။។៕]["'“”‘’»›«‹)\]）」』]*$/;
const SMALL = /^["'“”„‘’«»(¿¡]*\p{Ll}/u;
const withoutSigns = (text) => text.replace(/\*\*|~~|`/g, "");
const isLong = (text) => text.length >= LONG && clusters(withoutSigns(text).slice(0, 20 * LONG)).length >= LONG;
// An address or a file's name alone in its line begins with a small letter too, and no
// sentence goes on with it.
const isAddress = (text) => /^\S+[./@]\S+$/.test(text) && !/[.,;:!?)]$/.test(text);

// Whether the line after this one can go on with it.
const goesOn = (line, next) =>
  Boolean(next) && !line.hard && !SENTENCE.test(withoutSigns(line.text)) && isLong(line.text) && !isAddress(next.text);

// Joins the lines that were one before an editor or a program wrapped them, paragraph by
// paragraph. `joined` gets the numbers of each two that were.
function settleLines(blocks, joined) {
  const out = [];
  for (let from = 0, to; from < blocks.length; from = to) {
    const type = blocks[from].type === "quote" ? "quote" : "line";
    to = from + 1;
    while (to < blocks.length && blocks[to].under && blocks[to].type === type) to += 1;
    out.push(...paragraphOf(blocks.slice(from, to), joined));
  }
  return out;
}

function paragraphOf(lines, joined) {
  const open = lines.map((line, i) => goesOn(line, lines[i + 1]));
  // One that begins with a small letter tells that somebody wrapped them.
  if (!open.some((is, i) => is && SMALL.test(withoutSigns(lines[i + 1].text)))) return lines;
  const rows = [];
  lines.forEach((line, i) => {
    if (i && open[i - 1]) {
      rows[rows.length - 1].push(line);
      joined.push([lines[i - 1].last, line.n]);
    } else rows.push([line]);
  });
  return rows.map((row) => ({ ...row[0], last: row[row.length - 1].last, text: row.map((line) => line.text).join(" ") }));
}

const DASH = /^(?:[\u2014\u2013―]|--(?!-)|- )/;

// Parts the lines with ">" into the words of the quote and who said them: the last one,
// where it begins with a dash and is not one of several voices.
function settleQuote(blocks) {
  let lines = blocks.filter((block) => block.type === "quote");
  const from = lines.findIndex((line) => line.text);
  let to = lines.length;
  while (to > 0 && !lines[to - 1].text) to -= 1;
  lines = from < 0 ? [] : lines.slice(from, to).filter((line, i, all) => line.text || all[i - 1].text);
  const full = lines.filter((line) => line.text);
  const last = full[full.length - 1];
  if (full.length < 2 || !DASH.test(last.text) || DASH.test(full[full.length - 2].text)) return { lines, who: [] };
  lines = lines.slice(0, lines.indexOf(last));
  while (!lines[lines.length - 1].text) lines.pop();
  return { lines, who: [{ ...last, text: last.text.replace(/^- /, "") }] };
}

module.exports = { settleItems, settleLines, settleQuote };
