"use strict";

// The figure a slide is made of, told from its large line (design 3.7): "31" of "31
// litres", "%40" of "%40 indirim", "10 000" of "10 000 colis". It is drawn in the
// largest letters there are, so a line is taken apart only where all of the number
// is in it, sign and unit too, and nothing else in the line is a number.

const { slice } = require("./inline");
const { wordsIn } = require("./text");
const { digitsOf } = require("./gather");

// Magnitudes and units that stand right after a number. After a space they are words
// like any other, as in "3 km".
const UNITS = [
  ..."k K M B T bn Bn mn Mn Mio Mrd".split(" "),
  ..."KB kB MB GB TB PB kbit Mbit Gbit kbps Mbps Gbps MB/s GB/s Mbit/s Gbit/s px pt dpi ppi fps rpm".split(" "),
  ..."ns µs μs ms s min h d Hz kHz MHz GHz dB".split(" "),
  ..."mm cm dm m km mi ft yd nm µm μm mm² cm² m² km² cm³ m³ ha km/h m/s mph".split(" "),
  ..."mg g kg t lb lbs oz ml cl dl l L kcal cal J kJ".split(" "),
  ..."mV V kV mA A mAh Ah W kW MW GW Wh kWh MWh GWh".split(" "),
].sort((a, b) => b.length - a.length);
const COUNTS = "万萬億亿千百兆만억천조";

const SPACE = String.raw`[^\S\n]`;
// Groups of three may be parted by a space, but no number written so begins with 0,
// as a telephone's does.
const PLAIN = String.raw`\p{Nd}+(?:[.,:/]\p{Nd}+)*`;
const GROUPED = String.raw`(?![0٠۰०])\p{Nd}{1,3}(?:${SPACE}\p{Nd}{3})+(?!\p{Nd})(?:[.,]\p{Nd}+)?`;
const NUMBER = `(?:${GROUPED}|${PLAIN})`;
const SIGN = String.raw`(?:[+\-−~%٪<>≈≤≥±]\p{Sc}?|\p{Sc}[+\-−~]?)`;
const TAIL = String.raw`(?:[+×]|[xX](?![\p{L}\p{M}])|(?:${UNITS.join("|")})(?![\p{L}\p{M}\p{N}'’/])|[${COUNTS}])`;
const MARK = String.raw`${SPACE}?(?:[%‰٪]|°[CF]?(?![\p{L}])|\p{Sc})`;
const FIGURE = new RegExp(`(${SIGN}${SPACE}?)?(${NUMBER}(?:[-\u2013]${NUMBER})?)(${TAIL}*(?:${MARK})?${TAIL}*)`, "uy");
const BEGINS = new RegExp(String.raw`(?:${SIGN}${SPACE}?)?\p{Nd}`, "u");

// Japanese, Chinese and Korean put no space before what is counted. "3つ" is one word
// there, three of a thing, and no number with a unit.
const SPACELESS = /^[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}]/u;
const PARTED_BEFORE = /[\s\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}]$/u;
const parted = (rest) => rest === "" || /^\s/.test(rest) || (/^[\p{L}]/u.test(rest) && SPACELESS.test(rest) && !rest.startsWith("つ"));

// The figure that begins at `at` of the words, as places in them: { from, to, sign,
// digits, tail }, or null.
function at(text, from) {
  FIGURE.lastIndex = from;
  const m = FIGURE.exec(text);
  if (!m) return null;
  const to = from + m[0].length;
  const rest = text.slice(to);
  // "1.", "2026.", "3:" and "40'ı" are no figures, nor is a number among others.
  if (!parted(rest) || /\p{Nd}/u.test(rest)) return null;
  return { from, to, sign: (m[1] || "").trim(), digits: m[2], tail: m[3].trim() };
}

// The number a large line begins with where it can count the slides, as "2 Print the
// label", "2. Print", "2) Print" and "2つ目" do, or null. A price, a share of a hundred or a
// measure counts none, and "1 in 5" is a share: a word or two without a capital and
// then another number.
const COUNTED = /^(?:$|\s|\ufe0f?\u20e3|[.):\]\uff1a\u3001\uff0e\u3002\uff09](?!\p{Nd})|[-\u2013\u2014|]\s)/u;
const SHARE = /^(?:\s+(?!\p{Lu})[\p{L}\p{M}'\u2019]+){1,2}\s+\p{Nd}/u;
function countOf(text) {
  FIGURE.lastIndex = 0;
  const m = FIGURE.exec(text);
  if (!m || m[1] || m[3] || !/^\p{Nd}{1,4}$/u.test(m[2])) return null;
  const rest = text.slice(m[2].length);
  return (COUNTED.test(rest) || SPACELESS.test(rest)) && !SHARE.test(rest) ? digitsOf(m[2]) : null;
}

const MORE_WORDS = 3;
const WORDS_BEFORE = 2;

// Takes a large line apart: { before, figure, unit }, each a part of it as slice()
// gives one, or null, the figure with its sign, digits and tail; null where the line
// has no figure. A line is only read so of its own accord where it begins with the
// figure and holds at most three more words. Where somebody wrote "number:" before
// it, `written`, it can hold more, and one or two words may stand before the figure.
function figureOf(part, written = false) {
  const { text } = part;
  let found = at(text, 0);
  if (found && !written) {
    const rest = text.slice(found.to);
    // "1 - Open the app", with a dash of any length, is a step.
    if (/^\s*[-\u2013\u2014|](?:\s|$)/.test(rest) || wordsIn(rest).length > MORE_WORDS) return null;
  }
  if (!found && written) {
    const from = text.search(BEGINS);
    const before = text.slice(0, Math.max(0, from));
    const words = wordsIn(before).length;
    if (words >= 1 && words <= WORDS_BEFORE && PARTED_BEFORE.test(before)) found = at(text, from);
  }
  if (!found) return null;
  const { from, to, sign, digits, tail } = found;
  const [before, unit] = [slice(part, 0, from), slice(part, to)];
  return { before: before.text ? before : null, figure: { ...slice(part, from, to), sign, digits, tail }, unit: unit.text ? unit : null };
}

module.exports = { UNITS, figureOf, countOf };
