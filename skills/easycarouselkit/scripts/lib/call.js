"use strict";

// The values a call can give of how the slides look, where they go and what is
// made: the check of each, which build() makes of a call's own values and again.js
// of those an earlier carousel.json has, as a file of somebody else's can hold
// anything there; and what comes of the values nobody gave. Nothing here looks at
// anything but the values.

const { clusters, list, grouped, shown, struckWhole } = require("./text");
const { UNSHOWN, withoutHidden } = require("./unseen");
const { parse, contrast, ratio, READS } = require("./color");
const { cut } = require("./params");

// The names `for` takes. What each place wants of a carousel stands in places.js.
const PLACE_NAMES = ["instagram", "linkedin", "tiktok", "x", "threads", "facebook", "bluesky"];
const SHAPES = new Map([
  ["4:5", { width: 1080, height: 1350 }],
  ["1:1", { width: 1080, height: 1080 }],
  ["9:16", { width: 1080, height: 1920 }],
]);
const THEMES = ["light", "dark"];
const PDFS = ["text", "pictures", "none"];

// The most bytes of an outline, as a text, as a file and in an earlier carousel.
const OUTLINE_MOST = 64 * 1024;

// The most bytes `for` may have, counted before a text is split or a list read
// through: the seven names fit in it many times over. A list counts the bytes of
// its texts and a comma between each two.
const FOR_BYTES = 1024;
// The most characters of any other value but a path, told before a pattern reads it:
// more than the longest that is taken, however much in it no screen shows.
const VALUE_MOST = 1024;
const SIGN_LETTERS = 40;
const FONT_LETTERS = 100;

const LINE_OR_CONTROL = /[\u{0}-\u{1f}\u{7f}-\u{9f}\u{2028}\u{2029}]/u;
// What no font's name holds: a control character, a line break, a character no
// screen shows, and the signs that end a name in CSS.
const NO_FONT_HAS = new RegExp(String.raw`[\u{0}-\u{1f}\u{7f}-\u{9f}\u{2028}\u{2029}${UNSHOWN};{}<>\\]`, "u");
// A language tag as BCP 47 writes one: language, perhaps its script, its region and
// variants. Read by its form alone, as what a computer knows of languages differs.
const TAG = /^([a-z]{2,3})(?:-([a-z]{4}))?(?:-([a-z]{2}|\d{3}))?((?:-(?:[a-z0-9]{5,8}|\d[a-z0-9]{3}))*)$/i;

const said = (value) => shown(cut(value, 60));
const wrong = (message) => {
  throw new Error(message);
};
const oneOf = (name, values) => (value) => {
  const each = value.trim().toLowerCase();
  return values.includes(each) ? each : wrong(`--${name} takes ${list(values, "or")}, not ${said(value)}`);
};
const color = (name) => (value) => parse(value) || wrong(`--${name} takes a color like #1a6b45, not ${said(value)}`);

function places(value) {
  const takes = `--for takes ${list(PLACE_NAMES, "or")}, several with commas`;
  const items = Array.isArray(value) ? value : [value];
  let size = -1;
  for (const item of items) if ((size += Buffer.byteLength(item) + 1) > FOR_BYTES) wrong(
    `${takes}, and was given more than the ${FOR_BYTES} bytes a list of them takes`,
  );
  const names = items.flatMap((item) => item.split(",")).map((item) => item.trim().toLowerCase()).filter(Boolean);
  const unknown = names.filter((name) => !PLACE_NAMES.includes(name));
  if (!names.length || unknown.length) wrong(`${takes}${unknown.length ? `, not ${said(unknown.join(", "))}` : ""}`);
  return [...new Set(names)];
}

// "none" as it is, or the path of a file. What the file is, its first bytes say.
const logo = (value) => (value.trim().toLowerCase() === "none" ? "none" : value);

function font(value) {
  const name = value.trim().replace(/^(["'])(.*)\1$/, "$2").trim();
  if (!name || name.length > FONT_LETTERS || NO_FONT_HAS.test(name)) wrong("--font takes a font family name, like Inter");
  return name;
}

function sign(value) {
  const words = struckWhole(withoutHidden(value)).trim();
  if (words.toLowerCase() === "none") return "none";
  if (LINE_OR_CONTROL.test(words)) wrong("--sign takes one line, such as a handle or an address, and was given several");
  const letters = clusters(words).length;
  if (!letters) wrong("--sign takes a handle or an address, or none");
  if (letters > SIGN_LETTERS) wrong(`--sign takes at most ${SIGN_LETTERS} letters, and was given ${grouped(letters)}: ${said(words)}`);
  return words;
}

function lang(value) {
  const parts = TAG.exec(value.trim().replace(/_/g, "-"));
  if (!parts) wrong(`--lang takes a language tag, such as en, de or zh-Hant, not ${said(value)}`);
  const [, language, script, region, more] = parts;
  return [
    language.toLowerCase(), script && script[0].toUpperCase() + script.slice(1).toLowerCase(), region && region.toUpperCase(),
  ].filter(Boolean).join("-") + more.toLowerCase();
}

// Each value by its name, in the order carousel.json's `call` has them, with the
// check that gives it in one form or throws the words for a wrong one. All but
// `for`, which takes a list too, take a text.
const VALUES = new Map([
  ["for", places],
  ["shape", oneOf("shape", [...SHAPES.keys()])],
  ["theme", oneOf("theme", THEMES)],
  ["color", color("color")],
  ["ground", color("ground")],
  ["ink", color("ink")],
  ["logo", logo],
  ["font", font],
  ["sign", sign],
  ["lang", lang],
  ["pdf", oneOf("pdf", PDFS)],
]);

// Refuses an ink that cannot be read on a ground, both given by hand: a brand's own
// colors are never refused, as the look handles them.
function readable(ink, ground) {
  const value = contrast(ink, ground);
  if (value < READS) wrong(
    `--ink ${ink} on --ground ${ground} reads at ${ratio(value)}, and words need ${READS}:1; give a darker or a lighter one of the two`,
  );
}

// The values a call gave, each checked, by name: only those given are in it.
// `source` gives the raw one of a name, undefined where there is none.
function judged(source) {
  const given = {};
  for (const [name, check] of VALUES) {
    const value = source(name);
    if (value === undefined) continue;
    if (name !== "for" && name !== "logo" && value.length > VALUE_MOST) wrong(
      `--${name} is ${grouped(value.length)} characters long, more than any value of it has: ${said(value)}`,
    );
    given[name] = check(value);
  }
  if (given.ink && given.ground) readable(given.ink, given.ground);
  return given;
}

// The values an earlier carousel.json has under `call`, checked as a call's own.
// The file can be somebody else's, so its members are taken by the names of VALUES
// alone, and a value of another form than build() writes is refused by its name,
// without a word of what it held.
function earlier(call) {
  const words = "carousel.json holds a call easycarouselkit did not write";
  if (call === null || typeof call !== "object" || Array.isArray(call)) wrong(words);
  return judged((name) => {
    if (!Object.hasOwn(call, name)) return undefined;
    const value = call[name];
    const fits = name === "for" ? Array.isArray(value) && value.length > 0 && value.every((each) => typeof each === "string") : typeof value === "string" && value !== "" && (name === "logo" || value.length <= VALUE_MOST);
    if (!fits) wrong(`${words}: its ${name} is not one a run writes`);
    try {
      return VALUES.get(name)(value);
    } catch {
      return wrong(`${words}: its ${name} is not one a run writes`);
    }
  });
}

// The values that make the look with the brand, in place of the brand's own.
const OF_BRAND = ["color", "ground", "ink", "logo", "font"];

// The values of an earlier run with those of this call put over them. With a
// `brand` of its own the call leaves behind what was given for the look of the
// earlier one: on another brand's page its colors, its logo and its font are wrong.
function merged(before, now, { brand = false } = {}) {
  const all = {};
  for (const name of VALUES.keys()) {
    const old = brand && OF_BRAND.includes(name) ? undefined : before[name];
    const value = now[name] === undefined ? old : now[name];
    if (value !== undefined) all[name] = value;
  }
  // A ground given now is the page that is asked for now, whatever theme was asked for before.
  if (now.ground !== undefined && now.theme === undefined) delete all.theme;
  if (all.ink && all.ground) readable(all.ink, all.ground);
  return all;
}

// The names of the values a new brand left behind: those of the earlier run that
// merged() put nothing in the place of.
const leftBehind = (before, given) => OF_BRAND.filter((name) => before[name] !== undefined && given[name] === undefined);

// What a run goes by, from the values given: what nobody chose is worked out here,
// each time anew, so a carousel made again for TikTok alone is upright. `slides` is
// how many there are, as a card gets no PDF of its own accord.
function settled(given, slides) {
  const places = given.for || [];
  const shape = given.shape || (places.length === 1 && places[0] === "tiktok" ? "9:16" : "4:5");
  return {
    for: places,
    shape,
    ...SHAPES.get(shape),
    sign: given.sign && given.sign !== "none" ? given.sign : null,
    pdf: given.pdf || (slides === 1 ? "none" : "text"),
  };
}

module.exports = { PLACE_NAMES, SHAPES, SIGN_LETTERS, OUTLINE_MOST, VALUES, judged, earlier, merged, leftBehind, settled };
