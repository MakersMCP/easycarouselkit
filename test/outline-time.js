"use strict";

// How long lib/outline.js takes for 64 KiB of any one sign and of any two in turn, for
// the test files outline-time-1.test.js to -3, which share the work, as none may run for
// over a minute. build() reads an outline before anything is started, and whoever asks
// build() waits two seconds: a pattern that goes back over its own steps takes 6 for a
// line of "[".

const { read } = require("./outlines");
const { ownMs, plainPass } = require("./fixtures/plain-pass");

const SIZE = 64 * 1024;
const MOST = 200;
// Four and a half plain passes over 16 million characters take as long as MOST where it was set.
// Where a machine is slower, or many suites run beside this one, they are the bound.
const most = () => Math.max(MOST, 4.5 * plainPass(1 << 24));
// Every sign section 3 gives a meaning, one of each kind of letter, and what a language
// or a system adds.
const SIGNS = [
  ..."!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~ \n\t1aAx", "ß", "\u0301", "\u00ad", "\u00a0", "ن", "\u200f", "٣", "あ", "的", "ก", "“", "€", "🚀",
];
const ROWS = [
  "**", "~~", "```", "<!--", "-->", "![", "](", "<a", "</a>", "<b ", "&#", "&amp;", "# ", "## ", "- a\n", "> a\n", "1. a\n", "a\n",
  "x\n---\n", "|a|\n", "---\na: b\n", "![a](b)\n", "word ", "[a]", ":a:", "10 000 ", "C:\\", "C:\\_a ", "\\\\a\\", "\\*", "Slide 1\n",
  "# 1 a\n", "1. mai\n",
];

const fill = (text) => text.repeat(Math.ceil(SIZE / text.length)).slice(0, SIZE);

// The least of three tries, in the time of this thread alone.
function timeOf(text) {
  let least = Infinity;
  for (let i = 0; i < 3 && least > MOST / 2; i++) {
    const began = ownMs();
    read(text);
    least = Math.min(least, ownMs() - began);
  }
  return least;
}

// The texts that take too long, with their time. One that did is read again once all others were, twice
// at most: a computer full with other work took nine times as long over one of 220 once, in each of three tries.
function slow(texts) {
  read(fill("# a **b**\n"));
  const over = (some) => some.map(([name, text]) => [name, text, timeOf(text)]).filter(([, , time]) => time >= MOST && time >= most());
  return over(over(over(texts))).map(([name, , time]) => [name, Math.round(time)]);
}

const pairs = SIGNS.flatMap((a, i) => SIGNS.slice(i + 1).map((b) => [JSON.stringify(a + b), fill(a + b)]));

module.exports = { SIZE, SIGNS, ROWS, fill, slow, pairs };
