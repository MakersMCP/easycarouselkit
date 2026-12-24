"use strict";

// What the tests of lib/outline.js share: a result in a form that is written and read in
// a line, and the outlines of test/fixtures/outlines.

const fs = require("node:fs");
const path = require("node:path");

const lib = (name) => require(path.join(__dirname, "../skills/easycarouselkit/scripts/lib", name));
const { read, wordsOf } = lib("outline");
const { oneLine } = lib("faults");

// The words of a part with its marks: *heavier*, `command`, ~struck~, / for a break.
const marksOf = (run) => [run.struck && "~", run.command && "`", run.heavier && "*"].filter(Boolean);
const marked = (run) => marksOf(run).reduce((text, mark) => `${mark}${text}${mark}`, run.text);
const runs = (part) => part.runs.map((run) => (run.break ? "/" : marked(run))).join("");
const items = (of) => of.items.map((item) => `${item.mark}${item.number === null ? "" : `(${item.number})`} ${runs(item)}`);
const picture = (of) => (of.picture ? [`P:${of.picture.name}|${of.picture.alt}${of.picture.fill ? "|fill" : ""}`] : []);

// One slide in a line: its kind, with ! where it was written, and its parts by letters:
// L the large line, A above, B before a figure, F the figure as sign|digits|tail, U its
// unit, Q a line of a quote, H the head of a half, l a line, W who said it, P a picture.
function line(slide) {
  const part = (letter, one) => (one ? [`${letter}:${runs(one)}`] : []);
  const { figure } = slide;
  const parts = [
    ...part("L", slide.large),
    ...part("A", slide.above),
    ...part("B", slide.before),
    ...(figure ? [`F:${figure.sign}|${figure.digits}|${figure.tail}`] : []),
    ...part("U", slide.unit),
    ...slide.quote.flatMap((one) => part("Q", one)),
    ...items(slide),
    ...slide.halves.flatMap((half) => [
      ...part("H", half.head), ...half.lines.flatMap((one) => part("l", one)), ...items(half), ...picture(half),
    ]),
    ...slide.lines.flatMap((one) => part("l", one)),
    ...slide.who.flatMap((one) => part("W", one)),
    ...picture(slide),
  ];
  return [`${slide.kind}${slide.written ? "!" : ""}`, ...parts].join(" ¦ ");
}

const slides = (text, options) => read(text, options).slides.map(line);
// The faults as an answer tells them, and what one of them says.
const wrong = (text, options) => oneLine(read(text, options).faults);
function notes(text, about, options) {
  const said = read(text, options).notes.filter((note) => !about || note.about === about);
  return said.map((note) => note.words);
}

// The outlines of a file there: [{ id, about, text }].
function outlinesOf(name) {
  const all = fs.readFileSync(path.join(__dirname, "fixtures/outlines", name), "utf8").split(/^@@ /m).slice(1);
  return all.map((one) => {
    const at = one.indexOf("\n");
    const [id, ...about] = one.slice(0, at).split(" | ");
    return { id, about: about.join(" | "), text: one.slice(at + 1) };
  });
}

// All a reading gives, in lines.
function whole(text) {
  const all = read(text, { lang: null });
  return [
    ...all.slides.map(line),
    ...all.faults.map((one) => `wrong: ${oneLine([one])}`),
    ...all.notes.map((one) => `${one.about}: ${one.words}`),
    `lang "${all.lang}" dir "${all.dir}" name "${all.name}"`,
  ];
}

module.exports = { read, wordsOf, slides, wrong, notes, outlinesOf, whole };
