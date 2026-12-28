"use strict";

// What a run says and writes about itself: carousel.json for tools and for the next
// run, CAROUSEL.md for the person who posts the slides, and the summary for whoever made
// the call (design 5 and 8). An assistant on the hosted service sees no picture, so the
// summary holds every word of every slide with the kind it was read as: a wrong reading
// shows there or nowhere.
//
// facts() puts carousel.json together; the other two texts are made of that and nothing
// else, so that they say nothing a tool could not read there.

const path = require("node:path");
const { ABOUT, note } = require("./faults");
const { digest } = require("./files");
const { wordsOf } = require("./outline");
const { asCarousel } = require("./paths");
const { PLACES, READ, howToPost, jpegFor, tooMany, checked } = require("./places");
const { clusters, wordsIn, shown, terminal, list, count } = require("./text");
const { code, programOf, paramsJson } = require("./suggest");

// ─── the words of a slide ─────────────────────────────────────────────────

// The most characters of an alt text, the fewest of those places that say a number.
const ALT = 1000;
// Marks for a line's setting that nobody says or reads.
const SETTING = /[\u00ad\u2060\u061c\u200e\u200f]/g;
const oneLine = (text) => text.replace(SETTING, "").replace(/\s+/g, " ").trim();

// The words of a slide as texts, in the order they are read, an item with its number.
const said = (slide) => {
  const items = new Set([...slide.items, ...slide.halves.flatMap((half) => half.items)]);
  return wordsOf(slide).map((part) => ({
    part, text: items.has(part) && part.number !== null ? `${part.numeral}. ${part.text}` : part.text,
  }));
};

// Words as a voice reads them: each part ends as a sentence does, so that there is a
// pause between a heading and what follows. A figure and what it counts are one.
const ENDS = /[.!?:;,…。！？：；、，؟؛،۔।॥།።၊။។]["'“”‘’»›«‹)\]）」』]*$/;
const SPACELESS = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}]$/u;
const ended = (text) => (ENDS.test(text) ? `${text} ` : SPACELESS.test(text) ? `${text}。` : `${text}. `);

function altOf(slide) {
  const { before, figure, unit } = slide;
  const counted = new Set([before, figure, unit].filter(Boolean));
  const quoted = new Set(slide.quote);
  const texts = [];
  let number = false;
  let quote = false;
  for (const { part, text } of said(slide)) {
    const words = oneLine(text);
    // "31 litres is what a tap loses" goes on in the line under the figure.
    const goesOn = number && (counted.has(part) || (part === slide.lines[0] && /^\p{Ll}/u.test(words)));
    // The lines of a quote are one quote.
    if (goesOn || (quote && quoted.has(part))) texts.push(`${texts.pop()} ${words}`);
    else texts.push(words);
    number = counted.has(part);
    quote = quoted.has(part);
  }
  const pictures = [slide.picture, ...slide.halves.map((half) => half.picture)].filter(Boolean);
  return within([...texts, ...pictures.map((picture) => oneLine(picture.alt))].filter(Boolean).map(ended).join("").trim(), ALT);
}

// A text of at most so many characters, cut behind a word, with three dots for the
// rest. Japanese, Chinese and Thai put no space between words, so it is not one that is
// looked for.
function within(text, most) {
  if (text.length <= most) return text;
  const room = most - 3;
  const words = wordsIn(text.slice(0, most + 100)).filter(({ word, at }) => at + word.length <= room);
  const last = words[words.length - 1];
  if (last) return `${text.slice(0, last.at + last.word.length)}...`;
  let cut = "";
  for (const letter of clusters(text.slice(0, most))) {
    if (cut.length + letter.length > room) break;
    cut += letter;
  }
  return `${cut}...`;
}

// ─── carousel.json ────────────────────────────────────────────────────────

const entry = ({ file, bytes, sha256 }) => ({ file, bytes, sha256 });

// The notes in the order an answer tells them, each once. None names a folder of this
// computer: a hosted run has its own, and a carousel.json may be given to anybody.
function inOrder(notes) {
  const start = `${process.cwd()}${path.sep}`;
  const seen = new Set();
  const all = notes.map((one) => ({
    ...one, words: one.words.split(start).join(""),
  })).filter(({ words }) => !seen.has(words) && seen.add(words));
  return ABOUT.flatMap((about) => all.filter((one) => one.about === about)).map(({ about, words, slide, line }) => ({ about, words, slide, line }));
}

// What became another slide since the earlier carousel, so that only those have to be
// looked at again.
function changeNote({ earlier, chrome }, slides) {
  if (!earlier) return [];
  const { drawn, gone, anew } = require("./again").changed(earlier, slides, chrome);
  const from = shown(path.basename(earlier.dir));
  const some = (numbers) => `${numbers.length === 1 ? "slide" : "slides"} ${list(numbers.map(String))}`;
  const parts = [];
  if (drawn.length === slides.length) parts.push(`No slide is as it was in ${from}`);
  else if (drawn.length) parts.push(
    `${some(drawn).replace(/^s/, "S")} ${drawn.length === 1 ? "is" : "are"} new or changed since ${from}, the others are as they were`,
  );
  else parts.push(`Every slide is as it was in ${from}`);
  // A slide with a word changed is a new one here and gone there: said only where slides
  // were taken out.
  if (gone.length > drawn.length && drawn.length !== slides.length) parts.push(
    `${some(gone)} of that one ${gone.length === 1 ? "is" : "are"} not in it any more`,
  );
  if (anew) parts.push("another version of Chrome drew them, so this was told by their words and pictures");
  return [note("change", `${parts.join("; ")}.`)];
}

// The value of carousel.json, of all a run found and made.
function facts(done) {
  const { given, outline, brand, set, prepared, drawn, pdf, sheets, chrome, files, version } = done;
  const read = new Map(outline.slides.map((slide) => [slide.number, slide]));
  const slides = drawn.slides.map((one) => {
    const slide = read.get(one.number);
    return {
      number: one.number,
      kind: one.kind,
      ...entry(one),
      jpg: one.jpg ? entry(one.jpg) : null,
      words: said(slide).map(({ text }) => text),
      lines: one.lines.map(({ text, size }) => ({ text, size })),
      alt: altOf(slide),
      pictures: [...one.pictures],
    };
  });
  const call = { ...given };
  // By its name in source/, where the next run finds it.
  if (call.logo !== undefined && call.logo !== "none") {
    if (brand.logoFile) call.logo = brand.logoFile;
    else delete call.logo;
  }
  const made = [...slides, ...slides.map((slide) => slide.jpg), pdf].filter(Boolean).map(entry);
  const places = checked(set.for, { slides: slides.length, width: set.width, height: set.height, files: made, pdf: pdf ? pdf.file : null });
  return {
    kit: "easycarouselkit",
    version,
    chrome,
    call,
    shape: set.shape,
    width: set.width,
    height: set.height,
    lang: set.lang,
    for: [...set.for],
    look: drawn.look,
    sign: set.sign,
    slides,
    pictures: [...prepared.pictures.values()].filter(Boolean).map(({ named, file, bytes, own }) => ({
      named, file, bytes: bytes.length, sha256: digest(bytes), own,
    })),
    pdf: pdf ? { ...entry(pdf), pages: pdf.pages, kind: pdf.kind } : null,
    sheets: sheets.map(entry),
    source: files.filter(({ file }) => file.startsWith("source/")).map(entry),
    notes: inOrder([...done.notes, ...places, ...changeNote(done, slides)]),
  };
}

// ─── what both texts say ──────────────────────────────────────────────────

// The places the files in jpg/ are for, by the names people know them by.
const jpegPlaces = ({ slides, for: names }) => jpegFor(
  names, Math.max(...slides.map((slide) => slide.bytes)), slides.length,
).map((name) => PLACES.get(name).name);

const sized = ({ slides, width, height }) => `${count(slides.length, "slide")} of ${width} x ${height}`;

// The parameters for a change, and how they are given.
const changeOf = ({ dir, next }) => paramsJson({ carousel: asCarousel(dir), outline: "<the whole outline, changed>", ...(next ? { out: next } : {}) });
const runOf = ({ program }) => `${program} --params-once <that file>`;
// A call that came through stdin was made by a program with a way of its own to make the
// next one, so it is told no command.
const again = (told) => (told.piped
  ? `To change something, make the same call with ${changeOf(told)}.`
  : `To change something, write the parameters ${changeOf(told)} to a new file and run ${runOf(told)}, which removes that file once it has read it.`);

const partsOf = ({ words, pictures }) => [...words.map(oneLine), ...pictures.map((name) => `(picture: ${shown(name)})`)];

// ─── the summary ──────────────────────────────────────────────────────────

function summary(made, told) {
  const { slides, pdf, sheets, notes } = made;
  const along = [];
  // A card goes to LinkedIn as its picture, also where a PDF of it was asked for.
  if (pdf) along.push(`${pdf.file}${made.for.includes("linkedin") && slides.length > 1 ? " for LinkedIn" : ""}`);
  if (slides.some((slide) => slide.jpg)) along.push(`jpg/ for ${list(jpegPlaces(made))}`);
  const over = tooMany(made.for, slides.length);
  const lines = [`${sized(made)} in ${shown(told.dir)}${along.length ? `, with ${list(along)}` : ""}.${over ? ` ${over}` : ""}`];
  const rest = notes.filter(({ words }) => words !== over);
  const gap = ({ about }) => about === "gap";
  lines.push(...rest.filter(gap).map(({ words }) => words));
  const wide = String(slides.length).length;
  for (const slide of slides) lines.push(
    `${String(slide.number).padStart(wide + 1)} ${slide.kind.padEnd(8)} ${partsOf(slide).join(" | ")}`.trimEnd(),
  );
  lines.push('Another kind is written before the words, as in "# text: 31 litres".');
  lines.push(...rest.filter((one) => !gap(one)).map(({ words }) => words));
  lines.push(`Look at ${list(sheets.map(({ file }) => file))} before you hand ${slides.length === 1 ? "the slide" : "the slides"} over.`);
  lines.push(again(told));
  // One line each, as whatever a name or a word holds is none of the list's own.
  return lines.map((line) => line.replace(/[\r\n\v\f\u0085\u2028\u2029]+/g, " ")).join("\n");
}

// ─── CAROUSEL.md ──────────────────────────────────────────────────────────

// A word from outside as a sentence, a heading or an item of CAROUSEL.md holds it: on
// one line, with a backslash before each character that would start Markdown of its own.
// A < is &lt; and the & of an entity &amp;, as right after a web address GitHub takes a
// backslash for a part of it, and the < then starts HTML (kit lesson 3.18).
const REFERENCES = { "<": "&lt;", "&": "&amp;" };
const md = (text) =>
  shown(text)
    .replace(/[\\`*[\]<>|#~]|&(?=#|[a-z][a-z0-9]*;)/gi, (c) => REFERENCES[c] || `\\${c}`)
    .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, "\\_")
    .replace(/^[-+=]/, "\\$&")
    .replace(/^(\d+)([.)])(?=\s|$)/, "$1\\$2");

// An address in angle brackets where it is one, so it is one link to that address and no
// more, else as md() writes text.
function mdAddress(raw) {
  try {
    const url = new URL(String(raw));
    if (/^https?:$/.test(url.protocol) && !/[\s<>\p{Cc}]/u.test(url.href)) return `<${url.href.replace(/&(?=(?:[a-z][a-z0-9]*|#x?[0-9a-f]+);)/gi, "&amp;")}>`;
  } catch {
    // No address.
  }
  return md(raw);
}

const file = (name) => code(shown(name));
const range = (all) => (all.length === 1 ? file(all[0]) : `${file(all[0])} to ${file(all[all.length - 1])}`);
const STATUS = { open: "an open license", commercial: "a commercial license", unknown: "a license easyfontkit could not tell" };

// The JPEGs: every slide's where a place takes no PNG, else those of the slides whose PNG
// is too large for a place.
function jpegs(made) {
  const names = made.slides.filter((slide) => slide.jpg).map((slide) => slide.jpg.file);
  if (!names.length) return [];
  if (made.for.includes("tiktok")) return [`${range(names)}, the same as JPEG, as TikTok takes no PNG`];
  const [is, it] = names.length === 1 ? ["this slide", "its PNG is"] : ["these slides", "their PNGs are"];
  return [`${list(names.map(file))}, the same as JPEG for ${list(jpegPlaces(made))}: post ${is} so there, as ${it} larger than it takes`];
}

function handedOver(made) {
  const { slides, pdf, source } = made;
  const each = slides.length === 1 ? "the slide" : "one a slide";
  const pngs = range(slides.map((slide) => slide.file));
  // For TikTok alone the PNGs and the PDF are no use, so its files come first.
  const alone = made.for.length === 1 && made.for[0] === "tiktok" && slides.every((slide) => slide.jpg);
  const what = alone
    ? [`${range(slides.map((slide) => slide.jpg.file))}, ${each}, for TikTok`, `${pngs}, the same as PNG, which TikTok does not take`]
    : [`${pngs}, ${each}`, ...jpegs(made)];
  if (pdf) {
    const asPictures = pdf.kind === "pictures" ? ", as pictures, so its words cannot be found or copied" : "";
    what.push(`${file(pdf.file)}, all of them on ${count(pdf.pages, "page")}${asPictures}${alone ? "; TikTok takes no PDF either" : ""}`);
  }
  const fonts = source.some((one) => one.file.startsWith("source/fonts/"));
  return [
    "## What to hand over",
    "",
    ...what.map((one) => `- ${one}`),
    "",
    `Keep ${file("source/")} to yourself: it holds what a change needs, and is no part of the carousel.${fonts ? " There are whole font files in it, which their license may not let you pass on." : ""}`,
  ];
}

function slideSection(slide) {
  const pictures = slide.pictures.length ? [
    `- the ${slide.pictures.length === 1 ? "picture" : "pictures"} ${list(slide.pictures.map(file))}`,
  ] : [];
  return [
    `### ${slide.number}. ${slide.kind}, ${file(slide.file)}`, "", ...slide.words.map((text) => `- ${md(oneLine(text))}`), ...pictures, "",
    slide.alt ? `Alt text: ${md(slide.alt)}` : "Alt text: none, as the slide has no words and its picture none either.", "",
  ];
}

function posting(made) {
  if (!made.for.length) return [];
  const { slides, width, height } = made;
  return [
    "## How to post", "", ...made.for.map((name) => `- ${howToPost(name, { slides: slides.length, width, height })}`), "",
    `What each place takes was read on ${READ} and can be another by now.`, "",
  ];
}

function fontLines(fonts) {
  const by = new Map();
  for (const font of fonts) by.set(font.family, by.get(font.family) || font);
  return [...by.values()].map(({ family, file: from, license }) => {
    // The page asks for the computer's own font by a name no person knows it by.
    if (family === "system-ui") return "- the font this computer uses for its own menus and buttons, licensed with the system";
    if (!from) return `- ${md(family)}, by its name from this computer; easycarouselkit has no license facts for it`;
    if (!license) return `- ${md(family)}; its font folder has no license facts for it`;
    const name = license.name ? ` (${md(license.name)})` : "";
    const facts = [
      license.maker && `made by ${md(license.maker)}`, license.url && mdAddress(license.url),
    ].filter(Boolean);
    const free = license.free && license.free.family ? ` A free font close to it is ${md(license.free.family)}.` : "";
    return `- ${md(family)}: ${Object.hasOwn(STATUS, license.status) ? STATUS[license.status] : STATUS.unknown}${name}${facts.length ? `; ${facts.join("; ")}` : ""}.${free}`;
  });
}

function lookSection({ look, sign }) {
  const colors = [
    look.ground && `ground ${file(look.ground)}`, look.ink && `letters ${file(look.ink)}`, look.color && `color ${file(look.color)}`,
  ].filter(Boolean);
  const lines = ["## The look", ""];
  if (colors.length) lines.push(`- ${colors.join(", ")}${look.theme ? `, ${look.theme}` : ""}`);
  const named = look.named ? `, on ${look.named.length === 1 ? "slide" : "slides"} ${list(look.named.map(String))} with the brand's name beside it` : "";
  if (look.logo) lines.push(`- the logo ${file(look.logo)}${named}`);
  if (sign) lines.push(`- the sign ${md(sign)}`);
  const fonts = fontLines(look.fonts || []);
  lines.push(...fonts);
  if ((look.fonts || []).some((font) => font.file)) lines.push(
    "",
    "A picture shows the letters of a font and a PDF carries them in it; whether that is allowed is up to the font's license and the one you hold, not to easycarouselkit.",
  );
  return [...lines, ""];
}

// How the next one is made. The program that called through stdin has a way of its own for that, and hands
// this file on to people who know neither its folder nor the script (makersmcp's hosted service does).
function changing(told) {
  const outline = file("source/outline.md");
  const without = `Without \`outline\` the words are taken from ${outline} as it is by then.`;
  if (told.piped) return [
    "## To change it",
    "",
    `The outline is ${outline}. Make the same call again with this folder, or its ${file("carousel.json")}, as \`carousel\`, and beside it only what is new, as \`outline\` with every slide in it. ${without}`,
  ];
  return [
    "## To change it",
    "",
    `The outline is ${outline}. Write these parameters to a new file and run ${code(runOf(told))} from the folder this run was started in; it removes that file once it has read it. ${without}`,
    "",
    `- ${code(changeOf(told))}`,
  ];
}

function carouselMarkdown(made, told) {
  const first = made.slides.map((slide) => slide.words[0]).find(Boolean);
  const notes = made.notes.length ? ["## To look at", "", ...made.notes.map(({ words }) => `- ${md(words)}`), ""] : [];
  const lines = [
    `# ${first ? md(within(oneLine(first), 120)) : "A carousel"}`,
    "",
    `${sized(made)}, made by easycarouselkit ${made.version}. Look at ${list(made.sheets.map((sheet) => file(sheet.file)))} first: all slides with their numbers.`,
    "",
    ...handedOver(made),
    "",
    ...notes,
    "## The slides",
    "",
    "The words as they are drawn, and an alt text for each picture, for people who do not see it.",
    "",
    ...made.slides.flatMap(slideSection),
    ...posting(made),
    ...lookSection(made),
    ...changing(told),
  ];
  return terminal(`${lines.join("\n")}\n`);
}

module.exports = { ALT, altOf, facts, carouselMarkdown, summary, programOf };
