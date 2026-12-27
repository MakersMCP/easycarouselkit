"use strict";

// Text the way this kit counts and shows it: letters as people see them (a
// letter with its accents, an emoji with its modifiers), words as each language
// parts them, the scripts and the direction of some words, and names and results
// as a terminal and a JSON file get them.

const { UNSHOWN, UNSEEN } = require("./unseen");

// Both with a language of their own, so that a text is parted alike on every
// computer, and a hosted call is judged as the run judges it.
const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });
const parting = new Intl.Segmenter("en", { granularity: "word" });

// A printable ASCII character is a letter of its own, and the segmenter takes
// far longer to say so.
const ASCII = /^[\x20-\x7e]*$/;

function clusters(text) {
  const string = String(text);
  if (ASCII.test(string)) return string.split("");
  return Array.from(graphemes.segment(string), (part) => part.segment);
}

// The words of a text with the place each begins at, signs and spaces left out.
// Japanese, Chinese and Thai put no space between theirs, so nothing here goes by
// spaces.
function wordsIn(text) {
  const words = Array.from(parting.segment(String(text))).filter((part) => part.isWordLike);
  return words.map((part) => ({ word: part.segment, at: part.index }));
}

// A sign with a stroke through it that is written as two characters, > and the stroke, as the one
// character that it is too, ≯: by that one the font that draws it is chosen (accents.js).
const struckWhole = (text) => text.replace(/.\u0338/gsu, (two) => two.normalize("NFC"));

// The signs of an old encoding of two bytes: the first byte runs from `row` to 0xf9, the second
// one from `column` to 0xfe. A Node.js without the tables of such encodings gives none.
function signsIn(encoding, row, column) {
  const bytes = [];
  for (let first = row; first <= 0xf9; first++) for (let second = column; second <= 0xfe; second++) bytes.push(first, second);
  try {
    return new Set(new TextDecoder(encoding).decode(Uint8Array.from(bytes)));
  } catch {
    return new Set();
  }
}

// Whether Chinese words are in Traditional signs: more of them are only in Big5, the encoding of
// Taiwan, than only in GB 2312, the mainland's first one, which has the Simplified signs.
let tables = null;
function isTraditional(text) {
  tables ||= { big5: signsIn("big5", 0xa4, 0x40), gb2312: signsIn("gb18030", 0xb0, 0xa1) };
  const signs = text.match(/\p{Script=Han}/gu);
  const only = (one, other) => signs.filter((sign) => one.has(sign) && !other.has(sign)).length;
  return only(tables.big5, tables.gb2312) > only(tables.gb2312, tables.big5);
}

// The language of CJK words, from their letters: Japanese where there is
// kana, Korean where there is Hangul, else Chinese for Han. "ja", "ko",
// "zh-Hans", "zh-Hant", or "" for words with none of them.
function cjkLanguage(texts) {
  const text = texts.join(" ");
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return "ja";
  if (/\p{Script=Hangul}/u.test(text)) return "ko";
  if (!/\p{Script=Han}/u.test(text)) return "";
  return isTraditional(text) ? "zh-Hant" : "zh-Hans";
}

// A letter of the Arabic script, which Arabic, Persian and Urdu are
// written in, with the comma, digits and marks it shares with others.
const ARABIC = /\p{Script_Extensions=Arabic}/u;

// Whether words hold Arabic letters.
const arabicIn = (texts) => texts.some((text) => ARABIC.test(text));

// The scripts of India, Southeast Asia, the Caucasus and Ethiopia whose families
// the look names, in the order it names them.
const SCRIPTS = [
  "Devanagari", "Bengali", "Gurmukhi", "Gujarati", "Oriya", "Tamil", "Telugu", "Kannada", "Malayalam", "Sinhala",
  "Thai", "Lao", "Khmer", "Myanmar", "Armenian", "Georgian", "Ethiopic",
];
const SCRIPT_LETTER = Object.fromEntries(SCRIPTS.map((name) => [name, new RegExp(`\\p{Script=${name}}`, "u")]));

// Which of those scripts words hold letters of.
const scriptsIn = (texts) => SCRIPTS.filter((name) => texts.some((text) => SCRIPT_LETTER[name].test(text)));

// A letter of a script written from right to left: Arabic, Hebrew,
// Syriac, Thaana, NKo and the others Unicode gives that direction.
const FROM_THE_RIGHT = [
  "Arabic", "Hebrew", "Syriac", "Thaana", "Nko", "Samaritan", "Mandaic", "Adlam", "Hanifi_Rohingya", "Yezidi", "Mende_Kikakui",
];
const RTL = new RegExp(`[${FROM_THE_RIGHT.map((name) => `\\p{Script=${name}}`).join("")}]`, "u");

// The languages written from right to left where their tag names no script, and the
// scripts a tag can name that are.
const BACK_LANGUAGES = new Set(["ar", "arc", "ckb", "dv", "fa", "he", "iw", "ji", "ks", "nqo", "ps", "sd", "syr", "ug", "ur", "yi"]);
const BACK_SCRIPTS = new Set(["adlm", "arab", "hebr", "mand", "nkoo", "rohg", "samr", "syrc", "thaa", "yezi"]);
function writtenBack(lang) {
  const [language, ...more] = String(lang || "").toLowerCase().split("-");
  const script = more.find((part) => /^[a-z]{4}$/.test(part));
  return script ? BACK_SCRIPTS.has(script) : BACK_LANGUAGES.has(language);
}

// The direction of some words together. Where `lang`, the language the caller gave, is
// written from right to left, one word in its letters is enough: the names of an Arabic
// deck can well be more than its other words. Else "rtl" where at least half of the words
// have such a letter. Words are counted and not letters, as one long Latin name outweighs
// an Arabic greeting.
function direction(texts, lang = "") {
  const all = texts.join(" ").split(/\s+/).filter((word) => /\p{L}/u.test(word));
  const back = all.filter((word) => RTL.test(word)).length;
  return back && (writtenBack(lang) || back * 2 >= all.length) ? "rtl" : "ltr";
}

// A name as a report or a terminal shows it: a file's or a folder's, a font's from
// a kit, or text a program sent. Each run of control characters (C0, DEL and C1)
// and of line and paragraph separators is a space, so the name stays on its line,
// and each character no screen shows is a ? where nothing needs it (unseen.js), so
// a name turns no text around and hides nothing.
const LINE_OR_CONTROL = /[\u{0}-\u{1f}\u{7f}-\u{9f}\u{2028}\u{2029}]+/gu;
const shown = (name) => String(name).replace(LINE_OR_CONTROL, " ").replace(UNSEEN, "?");

// JSON as stdout and carousel.json get it: every character that acts on a
// terminal or hides in text, which JSON.stringify writes as it is past C0,
// written as a \u escape, as JSON's own rules allow, so the value reads back the
// same and nothing in it turns a text around (kit lessons 3.18).
const HIDES = new RegExp(String.raw`[\u{7f}-\u{9f}\u{2028}\u{2029}${UNSHOWN}]`, "gu");
const escaped = (character) => character.replace(/[^]/g, (unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`);
const toJson = (value, space) => JSON.stringify(value, null, space).replace(HIDES, escaped);

// Text for a terminal: every character that acts on it, but the line feeds
// between the kit's own lines, and every one no screen shows that nothing there
// needs stands as ?. The names in a line are shown() first, so their controls are
// spaces.
const TERMINAL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u{2028}\u{2029}]/gu;
const terminal = (text) => String(text).replace(TERMINAL, "?").replace(UNSEEN, "?");

// "a, b and c".
function list(items, word = "and") {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${word} ${items[items.length - 1]}`;
}

// A whole number as English writes it, 65,536. Not by toLocaleString(), which asks the
// machine for a language's rules, and build() asks it nothing.
const grouped = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");

// "1 slide", "8 slides".
const count = (n, one, many = `${one}s`) => `${grouped(n)} ${n === 1 ? one : many}`;

module.exports = { clusters, wordsIn, struckWhole, cjkLanguage, arabicIn, scriptsIn, direction, shown, toJson, terminal, list, grouped, count };
