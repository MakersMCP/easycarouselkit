"use strict";

// The fonts that stand in where the brand's own has no letters, or where there is none: the
// computer's first font, families by script, and families with every accent, which go before
// that first font where it has not all letters of the words (accents.js).

const { arabicIn, cjkLanguage, scriptsIn } = require("./text");

// ─── the families ─────────────────────────────────────────────────────────

// Names that stand for a font of the computer instead of naming one.
const GENERAL = new RegExp(
  "^(?:system-ui|-apple-system|blinkmacsystemfont|ui-(?:sans-serif|serif|monospace|rounded)|sans-serif|serif|" +
    "monospace|cursive|fantasy|math|emoji|fangsong)$",
  "i",
);

// Families that have the letters of Latin, Greek and Cyrillic with each accent in its place,
// those of Linux before those of macOS and Windows.
const WHOLE = ['"Noto Sans"', '"DejaVu Sans"', '"Liberation Sans"', "Arial"];
const WHOLE_MONO = ['"Noto Sans Mono"', '"DejaVu Sans Mono"', '"Liberation Mono"', "Menlo", "Consolas", '"Courier New"'];

// Families made for signs, which have those with a stroke in one piece where the others do not:
// two of macOS, first the one with a bold face of its own, and one of Windows. "Cambria Math" is
// left out, as its line is many times as high.
const FOR_SIGNS = ["Menlo", '"Apple Symbols"', '"Segoe UI Symbol"'];
// Those to name to somebody whose computer has such a sign in no font: a font of the system it
// runs on, elsewhere one of WHOLE. Noto Sans, the first of these, is itself one that sets the
// stroke beside the sign.
const toHaveSigns = (platform = process.platform) =>
  ({ darwin: FOR_SIGNS.slice(0, 2), win32: FOR_SIGNS.slice(2) })[platform] || WHOLE.slice(1);

// The kit's own names for the faces that draw signs such as ≠, and nothing else, where the font of
// the words sets their stroke beside them (accents.js).
const SIGNS = {
  words: '"easycarouselkit signs"', titles: '"easycarouselkit signs in titles"', name: '"easycarouselkit signs of the name"',
  commands: '"easycarouselkit signs in code"',
};
// The same face for the signs of bold words that Chrome is to make bold, as their font has no
// bold face. It stands behind the first.
const madeBold = (face) => `${face.slice(0, -1)} made bold"`;

// By script, each with those of Linux, macOS and Windows; those of an outline's scripts are
// named. All but Armenian, Georgian and Ethiopic are easycaptionkit's, as is the reason: letters
// left to Chrome's own fallback come in a regular face, though the bold one is there.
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
  Armenian: ['"Noto Sans Armenian"', '"Mshtakan"', '"Segoe UI"'],
  Georgian: ['"Noto Sans Georgian"', '"Helvetica Neue"', '"Segoe UI"'],
  Ethiopic: ['"Noto Sans Ethiopic"', '"Kefa"', '"Ebrima"'],
  Thai: ['"Noto Sans Thai"', '"Thonburi"', '"Leelawadee UI"'],
  Lao: ['"Noto Sans Lao"', '"Lao Sangam MN"', '"Leelawadee UI"'],
  Khmer: ['"Noto Sans Khmer"', '"Khmer Sangam MN"', '"Leelawadee UI"'],
  Myanmar: ['"Noto Sans Myanmar"', '"Myanmar Sangam MN"', '"Myanmar Text"'],
};

const CJK = new Set(["ja", "ko", "zh-Hans", "zh-Hant"].flatMap((lang) => SCRIPT_FAMILIES[lang]));
const FROM_THE_RIGHT = new Set([...SCRIPT_FAMILIES.Arabic, ...SCRIPT_FAMILIES.Hebrew]);

// The row of CJK families a language tag asks for, "" where it says none of them: "zh" alone
// does not tell which of the two forms of Chinese it is.
function cjkOf(lang) {
  if (/^(?:ja|ko)(?:-|$)/.test(lang)) return lang.slice(0, 2);
  if (/^(?:zh|yue)-(?:Hant|TW|HK|MO)(?:-|$)/.test(lang)) return "zh-Hant";
  return /^zh-(?:Hans|CN|SG|MY)(?:-|$)/.test(lang) ? "zh-Hans" : "";
}

// Which of them the texts have letters of. `lang` is the language the lines are broken by:
// Japanese, Chinese and Korean draw one sign in different ways.
function standFor(texts, lang) {
  const scripts = scriptsIn(texts);
  if (arabicIn(texts)) scripts.push("Arabic");
  if (/\p{Script=Hebrew}/u.test(texts.join(""))) scripts.push("Hebrew");
  const cjk = cjkLanguage(texts);
  if (cjk) scripts.push(cjkOf(lang) || cjk);
  return scripts.flatMap((script) => SCRIPT_FAMILIES[script] || []);
}

// The kit's own faces for signs where a list of families begins with them, else "", and the rest
// of that list: the font the words ask for goes between the two, as it can be the one that sets
// the stroke beside a sign.
function partedSigns(stand) {
  const [own] = stand.match(/^(?:"easycarouselkit signs[^"]*", )*/);
  return [own.slice(0, -2), stand.slice(own.length)];
}

// ─── the order they come in ───────────────────────────────────────────────

// The families behind a font of the brand's, as a list. The computer's first font is named
// too, as Chrome draws a family that is not there in a serif. It comes first where the brand's
// font may not be there: a line is as high as the first font that is, and by one made for
// another script a figure ran out of its slide. `whole` is the family with every accent that
// goes before it; DejaVu Sans and Arial have some Arabic and Hebrew letters too, so with a font
// that is there it stands behind the families for those. `cjkFirst`: the computer's first font
// has the signs of Chinese and draws them as another language does.
function behind(others, { files, whole = null, cjkFirst = false }) {
  const parted = (names) => [others.filter((one) => names.has(one)), others.filter((one) => !names.has(one))];
  const mending = whole ? [whole] : [];
  if (files) {
    const [fromTheRight, rest] = parted(FROM_THE_RIGHT);
    return [...fromTheRight, ...mending, ...rest, "system-ui"];
  }
  const [first, rest] = cjkFirst ? parted(CJK) : [[], others];
  return [...mending, ...first, "system-ui", ...rest];
}

module.exports = { FOR_SIGNS, GENERAL, SCRIPT_FAMILIES, SIGNS, WHOLE, WHOLE_MONO, behind, cjkOf, madeBold, partedSigns, standFor, toHaveSigns };
