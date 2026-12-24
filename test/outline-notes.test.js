"use strict";

// What is said about words that are taken (design 3, 9, 11 and 12), the language and the
// direction that are told from them, and the name the carousel gets.

const test = require("node:test");
const assert = require("node:assert/strict");
const { read, wrong, notes } = require("./outlines");

const GAP = ": write what belongs there and run again, or tell the person that it is missing; " +
  "words that are meant so go between two backticks.";

test("a place that waits for words is said, by slide and in one sentence", () => {
  const gaps = (text) => notes(text, "gap");
  assert.deepEqual(gaps("# a\n[price] a month"), [`Slide 1 still holds [price]${GAP}`]);
  assert.deepEqual(
    gaps("# a\n[Q3 revenue]\n<your name>\n\n# b\n- [**one**]\n- c\n\n# d\n![the [thing]](a.png)"),
    [`Slide 1 still holds [Q3 revenue] and <your name>, slide 2 still holds [one] and slide 3 still holds [thing]${GAP}`],
  );
  assert.deepEqual(gaps(`# a\n[${"x".repeat(60)}]`), [`Slide 1 still holds [${"x".repeat(39)}...${GAP}`]);
  assert.match(
    gaps(Array.from({ length: 8 }, (_, i) => `# [a${i}] [b${i}] [c${i}] [d${i}]`).join("\n"))[0],
    /^Slide 1 still holds \[a0\], \[b0\], \[c0\] and 1 more, .* and 3 more: write/,
  );
  for (const text of [
    "[1] [x] [X] [ ] []", "arr[i] and arr[i][j]", "`[price]` \\[price\\]", "Array<string>", "a <- b -> c", "<3",
  ]) assert.deepEqual(gaps(`# a\n${text}`), [], text);
  // An editor's words in a quote are none, a whole line is.
  assert.deepEqual(gaps("> [The team] shipped it […] in days [sic]."), []);
  assert.deepEqual(gaps("> [the quote]\nName"), [`Slide 1 still holds [the quote]${GAP}`]);
  // Words that are meant so, and what is done about them.
  assert.deepEqual(gaps("# a\nEs passt auf [a-z]+"), [`Slide 1 still holds [a-z]${GAP}`]);
  assert.deepEqual(gaps("# a\nEs passt auf `[a-z]+`"), []);
  // A gap is no fault: the slides can be drawn.
  assert.equal(wrong("# a\n[price]"), "");
});

test("more than 50 words on a slide are said", () => {
  const words = (n) => Array.from({ length: n }, () => "word").join(" ");
  assert.deepEqual(notes(`# a\n${words(49)}`, "words"), []);
  assert.deepEqual(
    notes(`# a\n${words(50)}`, "words"),
    ["Slide 1 has 51 words, more than anybody reads in passing: shorten them, or share them out over more slides."],
  );
  assert.match(notes(`# a\n${words(50)}\n# b\n${words(60)}`, "words")[0], /^Slides 1 and 2 have more than 50 words each, more than/);
});

test("a picture without words for people who cannot see it is said, with how they are written", () => {
  assert.deepEqual(
    notes("# a\n![](before.png)", "alt"),
    ["Slide 1: before.png has no words for people who cannot see it; write them as ![what it shows](before.png)."],
  );
  assert.deepEqual(
    notes("# a\n## b\n![](c.png)\n## d\n![ ](e.png)", "alt"),
    ["c.png on slide 1 and e.png on slide 1 have no words for people who cannot see them; write them as ![what it shows](c.png)."],
  );
  assert.deepEqual(notes("# a\n![b](c.png)", "alt"), []);
});

test("_words_ that look like Markdown are said, names with the sign in them are not", () => {
  assert.deepEqual(
    notes("# a\n_really_ good\n__Two words__", "words"),
    ["The signs _ in lines 2 and 3 are drawn as they stand; two stars on both sides make words heavier, as **this**."],
  );
  assert.deepEqual(notes("# a\nsnake_case __init__ _x `_y_` a_b_", "words"), []);
});

test("the language is told where the words leave no doubt, and asked for where they do", () => {
  const lang = (text) => read(text).lang;
  for (const [text, tag] of [
    ["# これは本です", "ja"],
    ["# カタログ", "ja"],
    ["# 안녕하세요", "ko"],
    ["# สวัสดี", "th"],
    ["# שלום", "he"],
    ["# Die Straße", "de"],
    ["# Dağ ve ışık", "tr"],
    ["# What you and your team do", "en"],
  ]) assert.equal(lang(text), tag, text);
  for (const text of [
    "# Hello world", "# the and the and", "# Dağ", "# ışık", "# Dağ ışığı ə", "# Straße ve dağ ışığı", "# What you and your Straße",
    "# What you and your café", "# Bonjour", "# مرحبا", "# 你好", "# `what you and your team`",
  ]) assert.equal(lang(text), "", text);
  // What was given stands.
  assert.equal(read("# Straße", { lang: "de-AT" }).lang, "de-AT");
  assert.deepEqual(
    notes("# Bonjour", "lang"), ['Give the language of the words as "lang", such as "en" or "de", so that screen readers say them right.'],
  );
  assert.match(
    notes("# 你好", "lang")[0], /^Give the language of the words, as "lang": "zh-Hans" or "zh-Hant", or "ja" where they are Japanese/,
  );
  for (const text of ["# 123", "# `npm test`", "# Straße"]) assert.deepEqual(notes(text, "lang"), [], text);
  assert.deepEqual(notes("# Bonjour", "lang", { lang: "fr" }), []);
});

test("words are from right to left where half of them are, and the name is that of the first large line", () => {
  assert.equal(read("# مرحبا بالعالم\nMakersMCP").dir, "rtl");
  assert.equal(read("# Hello\nمرحبا the world").dir, "ltr");
  assert.equal(read("# Hopla Studio Pro\nمرحبا").dir, "ltr");
  assert.equal(read("# Hopla Studio Pro\nمرحبا", { lang: "ar" }).dir, "rtl");
  const name = (text) => read(text).name;
  assert.equal(name("# Find the **leak**<br>today\n- a\n- b"), "Find the leak today");
  assert.equal(name("# number: About 31 litres"), "About 31 litres");
  assert.equal(name("---\nJust a line\nand one more"), "Just a line");
  assert.equal(name("![a](b.png)\n\n# Two"), "Two");
  assert.equal(name("# Donau\u00addampf\u2060schiff"), "Donaudampfschiff");
  assert.equal(name("![a](b.png)"), "");
});

test("all faults come in one answer in the order of the slides, 20 at most, and none has a word of a line that is refused", () => {
  const text = `# a\n<b>secret</b>\n\n# b\n### secret\n\n# c\n[secret](x)\n![secret](/etc/secret)`;
  assert.deepEqual(
    wrong(text).split("; ").filter((part) => /^slide/.test(part)).map((part) => /^slide \d/.exec(part)[0]),
    ["slide 1", "slide 2", "slide 3", "slide 3"],
  );
  assert.doesNotMatch(wrong(text), /secret/);
  assert.match(wrong(`# a\n${"### b\n".repeat(27)}`), /; and 7 more$/);
});
