"use strict";

// lib/text.js: letters, words, direction and scripts of the words of slides, and how
// a name is shown.

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  clusters, wordsIn, cjkLanguage, arabicIn, scriptsIn, direction, shown, toJson, terminal, list, grouped, count,
} = require("../skills/easycarouselkit/scripts/lib/text");

test("letters are counted as people see them and words as their language parts them, each with its place", () => {
  assert.deepEqual(clusters("ab"), ["a", "b"]);
  assert.equal(clusters("e\u0301👩‍👩‍👧🏽नि").length, 3);
  assert.deepEqual(
    wordsIn("Don't stop, 3.5 km!"), [{ word: "Don't", at: 0 }, { word: "stop", at: 6 }, { word: "3.5", at: 12 }, { word: "km", at: 16 }],
  );
  assert.ok(wordsIn("水漏れを見つける").length > 1);
  assert.deepEqual(wordsIn("... !"), []);
});

test("direction goes by words: an Arabic line with a long Latin name is from the right, a Latin line with an Arabic word is not", () => {
  assert.equal(direction(["مرحبا MakersMCP"]), "rtl");
  assert.equal(direction(["Say مرحبا to everybody"]), "ltr");
  assert.equal(direction(["שלום"]), "rtl");
  assert.equal(direction(["31", "!"]), "ltr");
  assert.equal(direction([]), "ltr");
});

test("in a language given that is written from the right one word of it is enough, whatever Latin names stand around it", () => {
  const names = ["Hopla Studio Pro 2", "Tidewell", "مع Hopla Studio"];
  assert.equal(direction(names), "ltr");
  for (const lang of ["ar", "AR-EG", "fa", "ur", "ckb", "az-Arab"]) assert.equal(direction(names, lang), "rtl", lang);
  for (const lang of ["en", "de-AT", "ar-Latn", "sd-Deva", "tr"]) assert.equal(direction(names, lang), "ltr", lang);
  assert.equal(direction(["Hopla and שלום"], "he"), "rtl");
  // No word of it at all.
  assert.equal(direction(["Hopla Studio 31"], "ar"), "ltr");
});

test("Japanese, Korean and both kinds of Chinese are told from their letters, and the scripts whose fonts the look names", () => {
  assert.deepEqual([["水漏れ"], ["누수"], ["发现漏水这里"], ["發現漏水這裡"], ["leak"]].map(cjkLanguage), ["ja", "ko", "zh-Hans", "zh-Hant", ""]);
  assert.deepEqual([arabicIn(["a", "سلام"]), arabicIn(["a"])], [true, false]);
  assert.deepEqual(scriptsIn(["สวัสดี", "नमस्ते"]), ["Devanagari", "Thai"]);
});

// The names hold signs that only one of the two old encodings has, though none of the commonest.
test("Chinese words are told to be Traditional by all signs only that kind of Chinese has, and names that hold none of either are Simplified", () => {
  for (const words of ["鹽埕糕餅鋪", "臺灣茶葉專賣店", "麵包與咖啡廳", "龍鳳樓", "聯繫我們的設計師"]) assert.equal(cjkLanguage([words]), "zh-Hant", words);
  for (const words of ["盐城糕饼铺", "台湾茶叶专卖店", "面包与咖啡厅", "龙凤楼", "联系我们的设计师", "山水", "昇腾科技"]) assert.equal(cjkLanguage([words]), "zh-Hans", words);
});

test("a name is shown with nothing in it that acts on a terminal or that no screen shows, and JSON has those as escapes", () => {
  assert.equal(shown("a\nb\u202ec"), "a b?c");
  assert.equal(terminal("a\x1b[2Jb"), "a?[2Jb");
  assert.equal(toJson({ a: "b\u202e\u200b" }), '{"a":"b\\u202e\\u200b"}');
  assert.deepEqual(JSON.parse(toJson({ a: "b\u202e😀" }, 2)), { a: "b\u202e😀" });
});

test("lists and counts are written as English writes them", () => {
  assert.deepEqual([list([]), list(["a"]), list(["a", "b"]), list(["a", "b", "c"], "or")], ["", "a", "a and b", "a, b or c"]);
  assert.deepEqual([0, 999, 1000, 65536, 60000000].map(grouped), ["0", "999", "1,000", "65,536", "60,000,000"]);
  assert.deepEqual([count(1, "slide"), count(1200, "slide"), count(2, "body", "bodies")], ["1 slide", "1,200 slides", "2 bodies"]);
});

test("the words of an outline of 64 KiB are parted in a moment, in Latin letters and in Japanese", () => {
  for (const text of ["a word ".repeat(9362), "水漏れを見つける".repeat(2730)]) {
    const began = process.cpuUsage();
    assert.ok(wordsIn(text).length > 5000);
    assert.ok(process.cpuUsage(began).user < 5e6);
  }
});
