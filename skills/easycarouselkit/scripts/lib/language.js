"use strict";

// The language of the words, told from the words themselves and only where they leave
// no doubt (design 3.12): a page that names a wrong one has a screen reader say
// French with an English voice, and a letter drawn in another language's form.

// What only one language writes. Each row holds by itself; where two hold, or where a
// row holds in a text that is English by its small words, there is a doubt.
const TELLS = [
  ["ja", (text) => /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)],
  ["ko", (text) => /\p{Script=Hangul}/u.test(text)],
  ["th", (text) => /\p{Script=Thai}/u.test(text)],
  ["he", (text) => /(?=\p{L})\p{Script=Hebrew}/u.test(text)],
  ["de", (text) => /[ßẞ]/.test(text)],
  // Azerbaijani has both letters too, and a third one of its own.
  ["tr", (text) => /[ğĞ]/.test(text) && /ı/.test(text) && !/[əƏ]/.test(text)],
];

// English has no letter of its own, and small words that no other language has all of.
const ENGLISH = new Set(["the", "and", "of", "you", "your", "with", "that", "this", "from", "are", "what"]);
const ENOUGH = 3;
const smallWords = (text) => new Set((text.toLowerCase().match(/[a-z]+/g) || []).filter((word) => ENGLISH.has(word))).size;

// The language as a tag, or "".
function languageOf(texts) {
  const text = texts.join("\n");
  const told = TELLS.filter(([, holds]) => holds(text)).map(([tag]) => tag);
  if (smallWords(text) >= ENOUGH) return /(?![a-z])\p{L}/iu.test(text) ? "" : "en";
  return told.length === 1 ? told[0] : "";
}

// Whether the words are written in Chinese signs, by which nobody can tell which of
// the two forms of Chinese they are, or Japanese without kana.
const chineseSigns = (texts) => /\p{Script=Han}/u.test(texts.join("")) && smallWords(texts.join("\n")) < ENOUGH;

module.exports = { languageOf, chineseSigns };
