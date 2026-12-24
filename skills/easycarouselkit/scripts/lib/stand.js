"use strict";

// The families that stand in where a brand's font has no letters of a script, by script,
// each with those of Linux, macOS and Windows; those of an outline's scripts are named
// behind the brand's own. They are easycaptionkit's, as is the reason: letters left to
// Chrome's own fallback come in a regular face, though the bold one is there.

const { arabicIn, cjkLanguage, scriptsIn } = require("./text");

const SCRIPT_FAMILIES = {
  ja: ['"Noto Sans CJK JP"', '"Noto Sans JP"', '"Hiragino Sans"', '"Hiragino Kaku Gothic ProN"', '"Yu Gothic"', '"Meiryo"'],
  ko: ['"Noto Sans CJK KR"', '"Noto Sans KR"', '"Apple SD Gothic Neo"', '"Malgun Gothic"'],
  "zh-Hans": ['"Noto Sans CJK SC"', '"Noto Sans SC"', '"PingFang SC"', '"Microsoft YaHei"'],
  "zh-Hant": ['"Noto Sans CJK TC"', '"Noto Sans TC"', '"PingFang TC"', '"Microsoft JhengHei"'],
  Arabic: ['"Noto Sans Arabic"', '"Noto Naskh Arabic"', '"Geeza Pro"', '"Segoe UI"'],
  Hebrew: ['"Noto Sans Hebrew"', '"Arial Hebrew"', '"Segoe UI"'],
  Devanagari: ['"Noto Sans Devanagari"', '"Kohinoor Devanagari"', '"Devanagari Sangam MN"', '"Nirmala UI"'],
  Bengali: ['"Noto Sans Bengali"', '"Kohinoor Bangla"', '"Bangla Sangam MN"', '"Nirmala UI"'],
  Gurmukhi: ['"Noto Sans Gurmukhi"', '"Gurmukhi Sangam MN"', '"Nirmala UI"'],
  Gujarati: ['"Noto Sans Gujarati"', '"Kohinoor Gujarati"', '"Gujarati Sangam MN"', '"Nirmala UI"'],
  Oriya: ['"Noto Sans Oriya"', '"Oriya Sangam MN"', '"Nirmala UI"'],
  Tamil: ['"Noto Sans Tamil"', '"Tamil Sangam MN"', '"Nirmala UI"'],
  Telugu: ['"Noto Sans Telugu"', '"Kohinoor Telugu"', '"Telugu Sangam MN"', '"Nirmala UI"'],
  Kannada: ['"Noto Sans Kannada"', '"Kannada Sangam MN"', '"Nirmala UI"'],
  Malayalam: ['"Noto Sans Malayalam"', '"Malayalam Sangam MN"', '"Nirmala UI"'],
  Sinhala: ['"Noto Sans Sinhala"', '"Sinhala Sangam MN"', '"Nirmala UI"'],
  Thai: ['"Noto Sans Thai"', '"Thonburi"', '"Leelawadee UI"'],
  Lao: ['"Noto Sans Lao"', '"Lao Sangam MN"', '"Leelawadee UI"'],
  Khmer: ['"Noto Sans Khmer"', '"Khmer Sangam MN"', '"Leelawadee UI"'],
  Myanmar: ['"Noto Sans Myanmar"', '"Myanmar Sangam MN"', '"Myanmar Text"'],
};

// Which of them the texts of an outline have letters of. `lang` is the language the lines
// are broken by: Japanese, Chinese and Korean draw one sign in different ways.
function standFor(texts, lang) {
  const scripts = scriptsIn(texts);
  if (arabicIn(texts)) scripts.push("Arabic");
  if (/\p{Script=Hebrew}/u.test(texts.join(""))) scripts.push("Hebrew");
  const cjk = cjkLanguage(texts);
  if (cjk) scripts.push(["ja", "ko", "zh-Hans", "zh-Hant"].includes(lang) ? lang : cjk);
  return scripts.flatMap((script) => SCRIPT_FAMILIES[script] || []);
}

module.exports = { SCRIPT_FAMILIES, standFor };
