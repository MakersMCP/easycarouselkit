"use strict";

// The page around a slide, and what runs in it: the letters no font has, and the look at
// the finished slide (design 7). Whatever is checked here is read from the page as Chrome
// laid it out and never from what the fit meant to do, so that a fault of either shows.
//
// The functions of the second half are the browser's. They are handed over as text, see no
// variable of this file and no module of the kit, and find in the page:
//
//   section              one slide
//   [data-part]          the words of one Part of the outline, or of a whole quote
//   li > b               the number of an item
//   .sign                the sign at the foot
//   .mark                the logo: an <img>, an element painted through a mask, or .word,
//                        the brand's name in letters; or .named, which holds such a logo as
//                        .logo and the name beside it
//   code                 a command, whose letters are a little smaller than its line's

const { fontsCss } = require("./fontscss");

// ─── the page ─────────────────────────────────────────────────────────────

// The two fonts below by the names the page has for them, which no brand's font has.
const PROBES = [["easycarouselkit probe", 5000], ["easycarouselkit wide probe", 7000]];

const escaped = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
// Nothing in a style sheet ends its element: a name of a font is the one value in it that
// comes from outside.
const styled = (css) => css.replace(/</g, "\\3c ");

// A whole page of one or more slides. `pages` prints each on a page of its own. A slide that
// is still to be laid out is not painted before settled(): else a photo came out
// in one of two ways, a little apart, most likely by a smaller copy Chrome had kept of it.
function documentOf(sections, { css, faces = [], title = "", lang = "", pages = false }) {
  // Only what cannot be broken at all stays as it was laid out: from a section that merely asks
  // for no break inside, Chrome moved the last lines near a page's foot down and out of the page.
  const breaks = "section{break-after:page;contain:size}section:last-of-type{break-after:auto}";
  const printed = pages ? breaks : "html{visibility:hidden}";
  const probes = PROBES.map(([family], at) => `@font-face{font-family:"${family}";src:url("probe-${at}.ttf")}`).join("\n");
  const own = faces.length ? fontsCss(faces, { heading: faces[0].family, body: faces[0].family }) : "";
  const style = styled(`${own}\n${probes}\nhtml,body{margin:0}\n${css}\n${printed}`);
  return [
    `<!doctype html><html lang="${escaped(lang)}"><head><meta charset="utf-8"><title>${escaped(title)}</title>`,
    `<style>${style}</style><script>\n${SCRIPT}\n</script></head>`,
    `<body>${sections.join("")}</body></html>`,
  ].join("\n");
}

// The files that page finds beside it: the faces by the names fontsCss() gives them, and
// the two fonts that find the letters no other has.
function filesOf(faces) {
  const files = {};
  for (const { file, bytes, mime } of faces) files[file.slice(file.lastIndexOf("/") + 1)] = { bytes, mime };
  PROBES.forEach(([family, advance], at) => (files[`probe-${at}.ttf`] = { bytes: probeFont(family, advance), mime: "font/ttf" }));
  return files;
}

// ─── the font that has every letter ───────────────────────────────────────

const u16 = (...values) => {
  const bytes = Buffer.alloc(values.length * 2);
  values.forEach((value, at) => bytes.writeUInt16BE(value & 0xffff, at * 2));
  return bytes;
};
const u32 = (...values) => {
  const bytes = Buffer.alloc(values.length * 4);
  values.forEach((value, at) => bytes.writeUInt32BE(value >>> 0, at * 4));
  return bytes;
};
const padded = (bytes) => Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);
const checksum = (bytes) => {
  const whole = padded(bytes);
  let sum = 0;
  for (let at = 0; at < whole.length; at += 4) sum = (sum + whole.readUInt32BE(at)) >>> 0;
  return sum;
};

// A font of some 700 bytes, made here, with one empty glyph for every code point, as wide
// as `advance` says (1,000 is the height of the letters). Named behind another font it
// draws what that one lacks, so that a letter the other has not is told by its width, on
// every system, with no font file read and no program asked.
function probeFont(family, advance) {
  const texts = [[1, family], [2, "Regular"], [3, family], [4, family], [5, "Version 1.0"], [6, family]];
  const names = texts.map(([id, text]) => [id, Buffer.from(text, "utf16le").swap16()]);
  let at = 0;
  const records = names.map(([id, bytes]) => {
    const record = u16(3, 1, 0x409, id, bytes.length, at);
    at += bytes.length;
    return record;
  });
  // Format 13 of cmap gives many code points one glyph: all of them but the surrogates.
  const groups = [[0x20, 0xd7ff, 1], [0xe000, 0x10ffff, 1]];
  const letters = Buffer.concat([u16(13, 0), u32(16 + groups.length * 12, 0, groups.length), ...groups.map((group) => u32(...group))]);
  const tables = {
    "OS/2": Buffer.concat([
      u16(4, advance, 400, 5, 0, 650, 700, 0, 140, 650, 700, 0, 480, 50, 250, 0), Buffer.alloc(10),
      u32(0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff), Buffer.from("KIT "),
      u16(0x40, 0x20, 0xffff, 800, -200, 0, 800, 200), u32(1, 0), u16(500, 700, 0, 0x20, 1),
    ]),
    cmap: Buffer.concat([u16(0, 1, 3, 10), u32(12), letters]),
    glyf: Buffer.alloc(4),
    head: Buffer.concat([u32(0x00010000, 0x00010000, 0, 0x5f0f3cf5), u16(3, 1000), u32(0, 0, 0, 0), u16(0, 0, 0, 0, 0, 8, 2, 0, 0)]),
    hhea: Buffer.concat([u32(0x00010000), u16(800, -200, 0, advance, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 2)]),
    hmtx: u16(advance, 0, advance, 0),
    loca: u16(0, 0, 0),
    maxp: Buffer.concat([u32(0x00010000), u16(2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)]),
    name: Buffer.concat([u16(0, names.length, 6 + names.length * 12), ...records, ...names.map(([, bytes]) => bytes)]),
    post: Buffer.concat([u32(0x00030000, 0), u16(0, 0), u32(0, 0, 0, 0, 0)]),
  };
  const tags = Object.keys(tables).sort();
  const [step, range] = [Math.floor(Math.log2(tags.length)), 16 << Math.floor(Math.log2(tags.length))];
  let offset = 12 + tags.length * 16;
  const entries = tags.map((tag) => {
    const entry = Buffer.concat([Buffer.from(tag.padEnd(4)), u32(checksum(tables[tag]), offset, tables[tag].length)]);
    offset += padded(tables[tag]).length;
    return entry;
  });
  const top = u16(tags.length, range, step, tags.length * 16 - range);
  const font = Buffer.concat([u32(0x00010000), top, ...entries, ...tags.map((tag) => padded(tables[tag]))]);
  // The head's own field makes the sum of the whole file what the format asks for.
  const head = font.readUInt32BE(12 + tags.indexOf("head") * 16 + 8);
  font.writeUInt32BE((0xb1b0afba - checksum(font)) >>> 0, head + 8);
  return font;
}

// ─── in the page: what a font has ─────────────────────────────────────────

// Whether an element is drawn at all: none that is in a part no slide shows.
function shown(element) {
  return element.getClientRects().length > 0;
}

// The font of an element as a canvas takes it, at a size, from the families given.
function canvasFont(style, size, families) {
  const widths = [
    ["ultra-condensed", 50], ["extra-condensed", 62.5], ["condensed", 75], ["semi-condensed", 87.5], ["normal", 100],
    ["semi-expanded", 112.5], ["expanded", 125], ["extra-expanded", 150], ["ultra-expanded", 200],
  ];
  const stretch = parseFloat(style.fontStretch) || 100;
  const [width] = widths.reduce((best, one) => (Math.abs(one[1] - stretch) < Math.abs(best[1] - stretch) ? one : best));
  return `${style.fontStyle} ${style.fontWeight} ${width} ${size}px ${families}`;
}

// A pen that measures words in the font the page draws them with. Chrome has another font for
// "monospace" in Japanese than in other languages, so the pen is told the language too.
function penFor(lang) {
  return Object.assign(document.createElement("canvas"), { lang }).getContext("2d");
}
// The language of the words on the page.
const languageHere = () => (document.querySelector("section") || document.documentElement).lang;

// The families of a style, each as CSS writes it, and one of them as it is said. The kit's own
// faces for a few signs (SIGNS in stand.js) are no first family: the words ask for the one behind
// them, and what that one lacks can come out of those faces.
function familiesOf(style) {
  const all = style.fontFamily.match(/"(?:[^"\\]|\\.)*"|[^,\s][^,]*/g) || [];
  const at = all.findIndex((one) => !one.startsWith('"easycarouselkit signs'));
  return [all[at], ...all.slice(0, at), ...all.slice(at + 1)];
}
const unquoted = (family) => family.replace(/^"|"$/g, "").replace(/\\(.)/g, "$1");

// Each font the words of the page ask for, with the letters nobody can do without: those
// of what the slide does not show too, as the fit may show it later. Its faces are loaded
// once this is done, so that no letter is measured in the font that stands in meanwhile;
// one Chrome cannot load is no error here, as an error of the page names no file.
async function fontsAsked() {
  const asked = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode()); ) {
    if (!node.data.trim()) continue;
    const style = getComputedStyle(node.parentElement);
    const key = canvasFont(style, 100, style.fontFamily);
    if (!asked.has(key)) asked.set(key, { font: key, bare: canvasFont(style, 100, ""), families: familiesOf(style), text: "" });
    asked.get(key).text += `${node.data}\n`;
  }
  await Promise.all([...asked.values()].map(({ font, text }) => document.fonts.load(font, text).catch(() => {})));
  await document.fonts.ready;
  return [...asked.values()];
}

// Which of the first `count` faces of the page Chrome could not load for its words, as a
// file cut off or damaged further in than its first bytes: their places among the faces of
// documentOf(), whose rules come first in its style sheet.
async function facesBroken(count) {
  await fontsAsked();
  return [...document.fonts].slice(0, count).flatMap((face, at) => (face.status === "error" ? [at] : []));
}

// Of each font asked for, the letters its first family lacks, by the family further down
// the list that has them, `null` for those none of the list has; and whether that first
// family is there at all, as one that lacks the plainest letters is not.
async function lettersLacking(probes) {
  const asked = await fontsAsked();
  await Promise.all(probes.map((probe) => document.fonts.load(`100px "${probe}"`, "n")));
  const pen = penFor(languageHere());
  const parting = new Intl.Segmenter("en", { granularity: "grapheme" });
  const invisible = /^[\s\p{Default_Ignorable_Code_Point}\p{Cc}]*$/u;
  return asked.map(({ bare, families, text }) => {
    // A letter a family has is as wide whichever probe stands behind that family.
    const lacks = (family, letter) => {
      const [one, other] = probes.map((probe) => {
        pen.font = `${bare}${family}, "${probe}"`;
        return pen.measureText(letter).width;
      });
      return Math.abs(one - other) > 1;
    };
    const [first, ...others] = families;
    const letters = new Set(Array.from(parting.segment(text), (part) => part.segment));
    let open = [...letters].filter((letter) => !invisible.test(letter) && lacks(first, letter));
    const from = [];
    for (const family of others) {
      const had = open.filter((letter) => !lacks(family, letter));
      if (had.length) from.push({ family, letters: had });
      open = open.filter((letter) => lacks(family, letter));
    }
    if (open.length) from.push({ family: null, letters: open });
    return { bare, families, there: !["n", "0", "\u0627", "\u3042", "\u4e00"].every((letter) => lacks(first, letter)), from };
  });
}

// Letters laid into the page one by one, so that Chrome can be asked which font drew each;
// the last is a code point nobody has given a letter, which every font draws as a box. Each has
// a line of its own: in one with that code point Chrome finds no other font for ⌘ or ✓ either.
// Its space stays: a mark behind a space is one letter with it.
function layLetters(font, letters) {
  const holder = document.createElement("div");
  holder.id = "easycarouselkit-letters";
  holder.lang = languageHere();
  holder.style.cssText = "position:absolute;left:0;top:0;white-space:pre";
  holder.style.font = font;
  for (const letter of [...letters, "\u{50005}"]) {
    holder.append(Object.assign(document.createElement("span"), { textContent: letter, style: "display:block" }));
  }
  document.body.append(holder);
  // Laid out before Chrome is asked, else it tells of no font at all.
  return holder.getBoundingClientRect().width;
}
// The texts of the slide that have this letter, each whole, from its first word to its last.
function linesWith(letter) {
  const lines = new Set();
  const walker = document.createTreeWalker(document.querySelector("section"), NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode()); ) {
    if (!node.data.includes(letter)) continue;
    let block = node.parentElement;
    while (getComputedStyle(block).display === "inline") block = block.parentElement;
    lines.add(block.textContent);
  }
  return [...lines];
}
function dropLetters() {
  document.getElementById("easycarouselkit-letters").remove();
}

// ─── in the page: the words where they are drawn ──────────────────────────

// Every word of a slide as it stands: its text and the space behind it, the element it is
// in and the part of the slide that belongs to, its line's foot (`base`), the box of its
// ink, the size of its line (`size`) and that of its letters (`letters`), as a command's are smaller.
function wordsDrawn(section) {
  const parting = new Intl.Segmenter(section.lang || "en", { granularity: "word" });
  const pen = penFor(section.lang);
  const range = document.createRange();
  const corner = section.getBoundingClientRect();
  const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
  const words = [];
  for (let node; (node = walker.nextNode()); ) {
    const own = node.parentElement;
    if (!node.data.trim() || !shown(own)) continue;
    const style = getComputedStyle(own);
    const sized = own.closest("code") ? own.closest("code").parentElement : own;
    const sizes = { size: parseFloat(getComputedStyle(sized).fontSize), letters: parseFloat(style.fontSize) };
    const facts = { own, part: own.closest("[data-part],.sign,.mark,li>b") || section, ...sizes };
    pen.font = canvasFont(style, parseFloat(style.fontSize), style.fontFamily);
    pen.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    const { fontBoundingBoxAscent: rise, actualBoundingBoxAscent: capital } = pen.measureText("H");
    for (const { segment, index } of parting.segment(node.data)) {
      range.setStart(node, index);
      range.setEnd(node, index + segment.length);
      const boxes = [...range.getClientRects()].filter((box) => box.width > 0.01);
      if (!segment.trim() || !boxes.length) {
        if (words.length && words[words.length - 1].part === facts.part) words[words.length - 1].after += segment;
        continue;
      }
      const ink = pen.measureText(segment);
      const feet = [...new Set(boxes.map((box) => Math.round(box.top - corner.top + rise)))];
      const left = Math.min(...boxes.map((box) => box.left)) - corner.left;
      const right = Math.max(...boxes.map((box) => box.right)) - corner.left;
      const base = boxes[0].top - corner.top + rise;
      words.push({
        ...facts, text: segment, after: "", base, capital, torn: feet.length > 1, left, right,
        ink: {
          left: Math.max(left - ink.actualBoundingBoxLeft, left - facts.size), right: left + ink.actualBoundingBoxRight,
          top: base - ink.actualBoundingBoxAscent, bottom: base + ink.actualBoundingBoxDescent,
        },
      });
    }
  }
  return words;
}

// The slide's parts in the order they are read, each with its text as it stands in the
// page and its lines. Words stand in one line where they stand on one foot.
function partsDrawn(section, words = wordsDrawn(section)) {
  const parts = new Map();
  for (const word of words) {
    if (!parts.has(word.part)) parts.set(word.part, { part: nameOf(word.part), raw: "", lines: [], torn: [] });
    const part = parts.get(word.part);
    let line = part.lines[part.lines.length - 1];
    if (!line || Math.abs(line.base - word.base) > 2) {
      line = { text: "", size: word.size, base: word.base, left: word.left, right: word.right };
      part.lines.push(line);
    }
    line.text += word.text + word.after;
    line.left = Math.min(line.left, word.left);
    line.right = Math.max(line.right, word.right);
    part.raw += word.text + word.after;
    if (word.torn) part.torn.push(word.text);
  }
  for (const { lines } of parts.values()) {
    // A soft hyphen shows at the end of a line alone.
    lines.forEach((line, at) => {
      line.soft = at < lines.length - 1 && /\u00ad\s*$/.test(line.text);
      line.text = `${line.text.replace(/\u00ad/g, "").trim()}${line.soft ? "-" : ""}`;
    });
    for (const line of lines) for (const side of ["base", "left", "right"]) line[side] = Math.round(line[side] * 10) / 10;
  }
  return [...parts.values()];
}

function nameOf(element) {
  if (element.matches(".mark")) return "name";
  if (element.matches(".sign")) return "sign";
  if (element.matches("li>b")) return "number";
  return element.dataset.part || "";
}

// ─── in the page: what may not happen ─────────────────────────────────────

const quoted = (text) => `"${[...text.trim()].slice(0, 30).join("")}"`;

// The words of the page against those of the outline: each part once and none more, the
// numbers, the sign and no other name than the brand's; no word broken but at a hyphen;
// and in Japanese and Chinese no line that begins or ends with the wrong sign.
function wrongWords(parts, { texts, numbers, sign, name, lang }) {
  const wrong = [];
  // A mark that a text begins with takes no room, so wordsDrawn() has none of it.
  const bare = (text) => text.replace(/[\s\u00ad]/g, "").replace(/^\p{M}+/u, "");
  const left = texts.map((text) => ({ ...text, bare: bare(text.text) }));
  const found = { number: [], sign: [], name: [] };
  for (const part of parts) {
    const own = bare(part.raw);
    if (Object.hasOwn(found, part.part)) {
      found[part.part].push(own);
      continue;
    }
    const at = left.findIndex((one) => one.bare === own);
    if (at < 0) wrong.push(`${quoted(part.raw)} is not in the outline of this slide, or stands on it twice`);
    else wrong.push(...wrongBreaks(part, left.splice(at, 1)[0], lang));
  }
  for (const one of left) wrong.push(`${quoted(one.text)} is missing`);
  if (found.number.map((text) => text.replace(/[.)]$/, "")).join(" ") !== numbers.join(" ")) {
    wrong.push(`the numbers are ${found.number.join(", ") || "missing"} and not ${numbers.join(", ") || "none"}`);
  }
  if (found.sign.join(" ") !== bare(sign)) {
    wrong.push(sign ? `the sign ${quoted(sign)} is not there once` : "a sign stands on it that nobody gave");
  }
  if (found.name.some((text) => text !== bare(name)) || found.name.length > 1) wrong.push("the brand's name is not as it is written");
  return wrong;
}

// Breaks of one part's lines. Where a word may be parted is asked of the whole text and of
// each run of it, as Thai and Japanese words are told by what stands around them.
function wrongBreaks({ lines, torn }, { text, runs }, lang) {
  const wrong = torn.map((word) => `the word ${quoted(word)} is broken over two lines`);
  const parting = new Intl.Segmenter(lang || "en", { granularity: "word" });
  const ends = new Set();
  const mark = (words, start) => {
    let at = start;
    for (const { segment } of parting.segment(words)) ends.add((at += segment.replace(/[\s\u00ad]/g, "").length));
    return at;
  };
  mark(text, 0);
  runs.reduce((at, run) => mark(run, at), 0);
  const cjk = /^(?:ja|zh)/.test(lang);
  let at = 0;
  lines.slice(0, -1).forEach((line, k) => {
    const bare = line.text.replace(/\s/g, "");
    at += bare.length - (line.soft ? 1 : 0);
    if (!line.soft && !ends.has(at) && !/[-\u2010/]$/.test(bare)) {
      wrong.push(`a word is broken between ${quoted(line.text.slice(-12))} and ${quoted(lines[k + 1].text.slice(0, 12))}`);
    }
  });
  if (!cjk) return wrong;
  lines.forEach((line, k) => {
    if (k && /^[。，、；：？！）」』】》〉…]/u.test(line.text)) wrong.push(`the line ${quoted(line.text)} begins with a sign that closes`);
    if (k < lines.length - 1 && /[「『（《〈【“‘]$/u.test(line.text)) wrong.push(`the line ${quoted(line.text)} ends with a sign that opens`);
  });
  return wrong;
}

// Whether an element puts anything between the page and the eye.
function paints(element, style = getComputedStyle(element)) {
  if (/^(?:img|svg|canvas|video)$/i.test(element.tagName) || style.backgroundImage !== "none") return true;
  if (parts4(style.backgroundColor)[3] > 0) return true;
  const drawn = (side) => style[`border${side}Style`] !== "none" && parseFloat(style[`border${side}Width`]) > 0;
  return ["Top", "Right", "Bottom", "Left"].some(drawn);
}
// The same at one point of the window: the place of a picture can be larger than what is
// seen of it, and beside that it paints nothing.
function paintsAt(element, left, top) {
  if (element.tagName !== "IMG") return paints(element);
  const { seen } = placed(element);
  return left >= seen.left && left <= seen.left + seen.width && top >= seen.top && top <= seen.top + seen.height;
}
// A color as Chrome tells it, "rgb(26, 107, 69)" or "color(srgb 0.1 0.4 0.3 / 0.5)", as
// red, green, blue and what of it is seen, each from 0 to 1.
function parts4(color) {
  const [r = 0, g = 0, b = 0, a = 1] = (color.match(/[\d.]+(?:e-?\d+)?/g) || []).map(Number);
  return color.startsWith("color(") ? [r, g, b, a] : [r / 255, g / 255, b / 255, a];
}
function contrastOf(one, other) {
  const [light, dark] = [one, other].map((color) => {
    const [r, g, b] = parts4(color).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }).sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

// One word: whole, seen, large enough, in the space its slide leaves free, and read on
// what is painted behind it. What lies over a word and what lies behind it is asked of
// the page at points of the word, as neither the boxes of the elements nor the word's
// parents tell it: a band may be drawn over it later, and its ground may be nobody's parent.
function wrongWord(word, section, { free }) {
  const { own, part, size, letters, ink } = word;
  const said = quoted(word.text);
  const style = getComputedStyle(own);
  const corner = section.getBoundingClientRect();
  const least = part.matches(".sign") ? 33 : 40;
  if (letters < least - 0.01) return `${said} is ${Math.round(letters * 10) / 10} px large, and ${least} is the least`;
  const inside = (left, top, right, bottom) =>
    ink.left >= left - 1 && ink.top >= top - 1 && ink.right <= right + 1 && ink.bottom <= bottom + 1;
  if (!inside(0, 0, corner.width, corner.height)) return `${said} runs out of the slide`;
  if (word.base - word.capital < free.top - 1) return `${said} stands too near the top`;
  if (word.base > free.bottom + 1) return `${said} stands too near the foot`;
  if (ink.right > free.right + 1) return `${said} stands where the buttons of the place are`;
  let seen = 1;
  for (let at = own; at; at = at.parentElement) {
    const around = getComputedStyle(at);
    seen *= Number(around.opacity);
    if (at === section || around.display === "inline" || around.overflowX === "visible") continue;
    const box = at.getBoundingClientRect();
    const [left, top] = [box.left - corner.left, box.top - corner.top];
    if (!inside(left, top, left + box.width, top + box.height)) return `${said} is cut off`;
  }
  if (seen < 1) return `${said} is see-through`;
  // Near its left, in its middle and near its right, at three heights of its line each; and,
  // where letters hang below the line, the middle of what hangs. The box of a line can be
  // lower than its letters, so of three heights one has to be met.
  const hangs = ink.bottom - word.base;
  const points = [0.1, 0.5, 0.9].flatMap((x) => [0.2, 0.5, 0.8].map((up) => [x, up]));
  if (hangs > size * 0.1) points.push([0.5, -hangs / 2 / word.capital]);
  // A wide “ or 「 at the start of large words has its ink on their edge, and the white before it
  // can reach out of the slide, where nothing can be asked.
  const [from, to] = [Math.max(word.left, 0), Math.min(word.right, corner.width)];
  const met = new Set();
  for (const [x, up] of points) {
    const point = [corner.left + from + (to - from) * x, corner.top + word.base - word.capital * up];
    const all = document.elementsFromPoint(...point);
    if (all.includes(own) || all.includes(part)) met.add(x);
    const at = all.findIndex((element) => element.contains(own));
    if (all.slice(0, at).some((element) => paintsAt(element, ...point))) return `${said} lies under something that is drawn over it`;
    const ground = all.slice(at).find((element) => paintsAt(element, ...point));
    if (!ground) return `${said} stands on no color`;
    const behind = getComputedStyle(ground);
    if (ground.tagName === "IMG" || behind.backgroundImage !== "none") return `${said} stands on a picture`;
    if (parts4(behind.backgroundColor)[3] < 1) return `${said} stands on a color that is see-through`;
    const contrast = contrastOf(style.color, behind.backgroundColor);
    const least = size >= 64 ? 3 : 4.5;
    if (contrast < least - 0.005) return `${said} has a contrast of ${Math.floor(contrast * 10) / 10}:1 on what is behind it`;
  }
  return met.size < 3 ? `${said} is hidden` : "";
}

// Words of two lines whose ink meets, as lines set closer than their letters allow do.
function meeting(words) {
  const wrong = [];
  words.forEach((one, at) => {
    for (const other of words.slice(at + 1)) {
      if (one.part === other.part && Math.abs(one.base - other.base) <= 2) continue;
      const wide = Math.min(one.ink.right, other.ink.right) - Math.max(one.ink.left, other.ink.left);
      const high = Math.min(one.ink.bottom, other.ink.bottom) - Math.max(one.ink.top, other.ink.top);
      if (wide > 2 && high > 2) wrong.push(`${quoted(one.text)} and ${quoted(other.text)} run into each other`);
    }
  });
  return wrong;
}

// How a picture stands in its place: the size it is drawn at, whether that is in its own
// shape, the share of its width and of its height the place cuts away, and the box of what
// is seen of it. The place of one that is not cut can be larger than the picture.
function placed(image) {
  const box = image.getBoundingClientRect();
  const { objectFit: fit, objectPosition } = getComputedStyle(image);
  const [across, down] = [box.width / image.naturalWidth, box.height / image.naturalHeight];
  const scale = fit === "cover" ? Math.max(across, down) : Math.min(across, down);
  const even = fit === "cover" || fit === "contain" || Math.abs(across - down) < 0.01 * scale;
  const [width, height] = [image.naturalWidth * scale, image.naturalHeight * scale];
  const [x, y] = objectPosition.split(" ").map((share) => (parseFloat(share) || 0) / 100);
  const seen = {
    left: box.left + Math.max(0, (box.width - width) * x), top: box.top + Math.max(0, (box.height - height) * y),
    width: Math.min(box.width, width), height: Math.min(box.height, height),
  };
  return { width, height, even, cut: [1 - seen.width / width, 1 - seen.height / height], seen };
}

// Whether every picture and the logo came, whole and in their own shape, and each where
// it is seen: a page draws one that did not come as nothing and says so nowhere.
async function wrongPictures(section, srcs) {
  const wrong = [];
  const images = [...section.querySelectorAll("img")].filter(shown);
  const isLogo = (image) => image.matches(".mark,.logo");
  const own = images.filter((image) => !isLogo(image));
  if (own.map((image) => image.getAttribute("src")).join("\n") !== srcs.join("\n")) {
    wrong.push(`it shows ${own.length} pictures and not its ${srcs.length}`);
  }
  for (const image of images) {
    const said = isLogo(image) ? "the logo" : `the picture ${image.getAttribute("src")}`;
    if (!image.complete || !image.naturalWidth) wrong.push(`${said} did not come`);
    else if (image.getBoundingClientRect().width < 2 || image.getBoundingClientRect().height < 2) wrong.push(`${said} has no place`);
    else if (!isLogo(image) && !placed(image).even) wrong.push(`${said} is drawn out of shape`);
    else {
      const box = isLogo(image) ? image.getBoundingClientRect() : placed(image).seen;
      const over = [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].some(([x, y]) => {
        const point = [box.left + box.width * x, box.top + box.height * y];
        const all = document.elementsFromPoint(...point);
        return !all.includes(image) || all.slice(0, all.indexOf(image)).some((element) => paintsAt(element, ...point));
      });
      if (over) wrong.push(`${said} lies under something or runs out of its slide`);
    }
  }
  for (const mark of [...section.querySelectorAll(".mark,.logo")].filter(shown)) {
    const address = /url\("([^"]+)"\)/.exec(getComputedStyle(mark).maskImage);
    if (mark.tagName === "IMG" || mark.matches(".word,.named")) continue;
    const image = new Image();
    image.src = address ? address[1] : "";
    if (!address || !(await image.decode().then(() => image.naturalWidth > 0, () => false))) wrong.push("the logo did not come");
  }
  return wrong;
}

// All that is asked of a finished slide, and what the answer tells of it: its lines, its
// pictures as they stand, the files of its logo, and whether that has the name beside it.
async function inspect(asked) {
  await document.fonts.ready;
  const section = document.querySelector("section");
  const words = wordsDrawn(section);
  const parts = partsDrawn(section, words);
  const corner = section.getBoundingClientRect();
  const whole = corner.width === asked.width && corner.height === asked.height && !corner.left && !corner.top;
  const wrong = [
    ...(whole ? [] : ["it does not have the size of its picture"]),
    ...wrongWords(parts, asked),
    ...words.map((word) => wrongWord(word, section, asked)).filter(Boolean),
    ...meeting(words),
    ...(await wrongPictures(section, asked.srcs)),
  ];
  const pictures = [...section.querySelectorAll("img:not(.mark,.logo)")]
    .filter(shown)
    .map((image) => ({ src: image.getAttribute("src"), ...placed(image) }));
  const srcOf = (mark) => (mark.dataset.mark ? JSON.parse(mark.dataset.mark).src : "");
  const marks = [...section.querySelectorAll(".mark")].filter(shown).map(srcOf);
  const named = [...section.querySelectorAll(".named")].some(shown);
  const fonts = [...new Set(words.map(({ own }) => familiesOf(getComputedStyle(own))[0]))].map(unquoted);
  return { wrong: [...new Set(wrong)], parts, pictures, marks, named, fonts };
}

// The slide as it ended, for the document that is printed: every size, break and place
// the fit found is in it. Its pictures get their words for people who do not see them.
function finished(alts, name) {
  const section = document.querySelector("section");
  [...section.querySelectorAll("img:not(.mark,.logo)")].filter(shown).forEach((image, at) => (image.alt = alts[at] || ""));
  for (const mark of section.querySelectorAll(".mark:not(.word,.named)")) {
    if (mark.tagName === "IMG") mark.alt = name;
    else if (name) Object.assign(mark, { role: "img", ariaLabel: name });
  }
  return section.outerHTML;
}

// The lines of every slide of the document that is printed.
async function linesOfAll() {
  await document.fonts.ready;
  return [...document.querySelectorAll("section")].map((section) => partsDrawn(section).flatMap(({ lines }) => lines));
}

// Takes the name from beside each sign, and says whether there was one.
function dropNames() {
  const names = document.querySelectorAll(".named>.word");
  for (const name of names) name.remove();
  return names.length > 0;
}

// The slide is shown, every picture decoded with its frame, so that no shot is taken before
// one is there.
async function settled() {
  document.documentElement.style.visibility = "visible";
  for (const image of document.images) image.decoding = "sync";
  await Promise.all([document.fonts.ready, ...[...document.images].filter(shown).map((image) => image.decode().catch(() => {}))]);
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

const FUNCTIONS = [
  shown, canvasFont, penFor, familiesOf, fontsAsked, facesBroken, lettersLacking, layLetters, linesWith, dropLetters, wordsDrawn, partsDrawn, nameOf,
  wrongWords, wrongBreaks, paints, paintsAt, parts4, contrastOf, wrongWord, meeting, placed, wrongPictures, inspect, finished, dropNames,
  linesOfAll, settled,
];
const SCRIPT = [`const quoted = ${quoted};`, `const languageHere = ${languageHere};`, `const unquoted = ${unquoted};`, ...FUNCTIONS.map(String)]
  .join("\n")
  .replace(/<\/(script)/gi, "<\\/$1");

module.exports = { PROBES, documentOf, filesOf, probeFont, unquoted };
