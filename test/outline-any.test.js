"use strict";

// Outlines nobody wrote: rows of every sign and line section 3 knows, put together by
// chance from a seed. Nothing is thrown, and the shape the drawing is built on holds.

const test = require("node:test");
const assert = require("node:assert/strict");
const { read, wordsOf } = require("./outlines");
const { altOf } = require("../skills/easycarouselkit/scripts/lib/report");

// A row of numbers from a seed (mulberry32), the same on every computer.
function numbers(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BEGINS = [
  "# ", "#", "## ", "##", "- ", "* ", "1. ", "2. ", "٣) ", "> ", ">", "> - ", "\u2014 ", "  ", "    ", "  - ", "\t", "", "", "",
  "# number: ", "# list: ", "## quote: ", "# picture:", "### ", "---\n", "---", "===", "```", "|", "![", "<!--", "-->", "theme: ",
];
const PIECES = [
  "a", "word", "31", "10 000", "€", "%", " ", " ", " ", "*", "**", "***", "~~", "`", "``", "\\", "_", "<br>", "&amp;", "&#39;", "&shy;",
  "&#8203;", "[", "]", "](", ")", "<", ">", "b>", "/b>", "![a](b.png)", '![a](b c.png "fill")', "\u200f", "\u200c", "\u00ad", "مرحبا",
  "日本語", "31リットル", "👩‍👩‍👧", "\u0301", ".", ":", "!", "==",
];

test("of 4,000 texts put together by chance none makes the reader throw, and each slide it gives is whole", () => {
  const next = numbers(20261224);
  const one = (list) => list[Math.floor(next() * list.length)];
  for (let i = 0; i < 4000; i++) {
    const text = Array.from(
      { length: 1 + Math.floor(next() * 12) },
      () => one(BEGINS) + Array.from({ length: Math.floor(next() * 7) }, () => one(PIECES)).join(""),
    ).join("\n");
    const said = JSON.stringify(text);
    const { slides, faults, notes, lang, dir, name } = read(text);
    assert.ok(slides.length || faults.length, said);
    assert.ok(typeof lang === "string" && ["ltr", "rtl"].includes(dir) && !/[\n\u00ad]/.test(name), said);
    for (const { words, slide } of faults) assert.ok(
      words && !/[.\n]$|undefined|null/.test(words) && (slide === null || slide >= 1), `${said}: ${words}`,
    );
    for (const { words } of notes) assert.ok(/\.$/.test(words) && !/undefined|\n/.test(words), `${said}: ${words}`);
    slides.forEach((slide, at) => {
      assert.equal(slide.number, at + 1, said);
      assert.ok(!JSON.stringify(slide, (key, value) => (value === undefined ? "undefined!" : value)).includes("undefined!"), said);
      const parts = wordsOf(slide);
      assert.ok(altOf(slide).length <= 1000, said);
      if (!faults.length) assert.ok(parts.length || slide.picture || slide.halves.length, said);
      for (const part of parts) {
        assert.equal(part.runs.map((run) => run.text).join(""), part.text, said);
        assert.equal(part.text, part.text.trim(), said);
        assert.ok(Number.isInteger(part.line) && part.runs.every((run) => run.text && (!run.break || run.text === "\n")), said);
      }
      if (slide.figure) assert.equal(
        slide.figure.text.replace(/\s/g, ""), `${slide.figure.sign}${slide.figure.digits}${slide.figure.tail}`.replace(/\s/g, ""), said,
      );
    });
  }
});
