"use strict";

// The outline: from Markdown as people write it to slides (design 3).
//
// It is read in five steps, the first two in gather.js, the third in settle.js and the
// others in slide.js; what is said about the whole is here:
//
//   1. lines    line breaks, comments, the shared indentation, settings of another tool
//   2. gather   which slide each line belongs to and what it is: a heading, an item,
//               a line of a quote, a picture, a line; and what is refused as a whole
//   3. settle   what only the slide as a whole tells: which lines are items of a list,
//               which were wrapped by hand, what a single "## " is, who said a quote
//               (and numbered.js what only all slides tell: whether they number
//               themselves, and which of them are steps)
//   4. build    the words of each line (inline.js), the kind of the slide and its parts
//   5. judge    what a kind takes no more of, and what is said about good words
//
// Nothing is thrown for what the text holds: read() gives all slides it could read
// and all faults it found. It opens no file and asks the computer nothing, as build()
// calls it, and no step goes through the text more than a few times, as whoever asks
// build() waits two seconds. No message holds words of a line that is refused, as a
// file that is no outline could be one of secrets (kit lesson 3.25).

const { cut } = require("./params");
const { fault, note } = require("./faults");
const { direction, list, count, shown } = require("./text");
const { KINDS, REFUSED, linesOf, gather } = require("./gather");
const { numberedLines, stepsOf } = require("./numbered");
const { build, wordsOf } = require("./slide");
const { languageOf, chineseSigns } = require("./language");

const SLIDES = 35;
const PICTURES = 40;
// More words than these are said, as nobody reads them in passing.
const WORDS = 50;

// ─── what is said about good words ────────────────────────────────────────

const TOLD = 5;
// The parts with "and" before the last, and "and 3 more" where there are too many.
const few = (all, most, say = String) => {
  const more = all.length > most ? [`${all.length - most} more`] : [];
  return list([...all.slice(0, most).map(say), ...more]);
};
// "slide 2", "slides 2 and 5", "slides 1, 2, 3, 4, 5 and 7 more".
const some = (all, one) => `${all.length === 1 ? one : `${one}s`} ${few(all, TOLD)}`;
const capital = (words) => words[0].toUpperCase() + words.slice(1);
const named = (text, most = 40) => shown(cut(text.replace(/\s+/g, " "), most));

function gapNote(gaps) {
  if (!gaps.length) return null;
  const slides = new Map();
  for (const [number, all] of gaps) slides.set(number, new Set([...(slides.get(number) || []), ...all]));
  const which = few([...slides], TOLD, ([number, all]) => `slide ${number} still holds ${few([...all], 3, (gap) => named(gap))}`);
  const what = "write what belongs there and run again, or tell the person that it is missing";
  return note("gap", `${capital(which)}: ${what}; words that are meant so go between two backticks.`, { slide: gaps[0][0] });
}

// `words` has for each slide its number and how many words it has.
function wordyNote(words) {
  const wordy = words.filter(([, many]) => many > WORDS);
  if (!wordy.length) return null;
  const [[number, many]] = wordy;
  const slides = capital(some(wordy.map(([one]) => one), "slide"));
  const which = wordy.length === 1 ? `Slide ${number} has ${many} words` : `${slides} have more than ${WORDS} words each`;
  const what = "shorten them, or share them out over more slides";
  return note("words", `${which}, more than anybody reads in passing: ${what}.`, { slide: number });
}

function hashNote(lines) {
  if (!lines.length) return null;
  const [begin, were] = lines.length === 1 ? ["begins", "was"] : ["begin", "were"];
  const which = `${capital(some(lines, "line"))} ${begin} with # and no space and ${were} drawn so`;
  return note("words", `${which}; "# " with a space begins a slide.`, { line: lines[0] });
}

function underlinedNote(all) {
  if (!all.length) return null;
  const lines = [...new Set(all)];
  const instead = "two stars on both sides make words heavier, as **this**";
  return note("words", `The signs _ in ${some(lines, "line")} are drawn as they stand; ${instead}.`, { line: lines[0] });
}

function joinedNote(joined) {
  if (!joined.length) return null;
  const rows = [];
  for (const [from, to] of [...joined].sort((a, b) => a[0] - b[0])) {
    const row = rows[rows.length - 1];
    if (row && row[1] === from) row[1] = to;
    else rows.push([from, to]);
  }
  const at = { line: rows[0][0] };
  const stays = "line that ends in \\ stays a line of its own.";
  if (rows.length === 1) {
    const [[from, to]] = rows;
    const lines = `Lines ${from} ${to === from + 1 ? "and" : "to"} ${to}`;
    return note("joined", `${lines} were joined into one, as a wrapped sentence is; a ${stays}`, at);
  }
  const lines = few(rows, TOLD, ([from, to]) => `${from} to ${to}`);
  return note("joined", `These lines were joined into one each, as wrapped sentences are: ${lines}. A ${stays}`, at);
}

function altNote(pictures) {
  const bare = pictures.filter((picture) => !picture.alt);
  if (!bare.length) return null;
  const [{ slide, line, name }] = bare;
  const all = few(bare, TOLD, (one) => `${named(one.name, 80)} on slide ${one.slide}`);
  const which = bare.length === 1
    ? `Slide ${slide}: ${named(name, 80)} has no words for people who cannot see it`
    : `${all} have no words for people who cannot see them`;
  return note("alt", `${which}; write them as ![what it shows](${named(name, 80)}).`, { slide, line });
}

function settingsNote(settings) {
  if (!settings.length) return null;
  const names = few(settings, 8, (name) => named(name, 30));
  return note("settings", `Settings of another tool were passed over: ${names}. Colors, fonts and the shape are values of the call here.`);
}

const ASK = 'Give the language of the words as "lang", such as "en" or "de", so that screen readers say them right.';
const ASK_CHINESE =
  'Give the language of the words, as "lang": "zh-Hans" or "zh-Hant", or "ja" where they are Japanese: the same signs are drawn ' +
  "differently there, and screen readers say them right.";
function languageNote(lang, texts) {
  if (lang || !/\p{L}/u.test(texts.join(""))) return null;
  return note("lang", chineseSigns(texts) ? ASK_CHINESE : ASK);
}

// ─── what the outline as a whole is refused for ───────────────────────────

const NEW_SLIDE = 'A slide begins with "# " and its large line, or after a line "---"; "## " is one half of a comparison';
// Said behind the last fault, where the one slide there is was begun with "# " and has no
// halves: it can be meant as one card, and what is wrong with it has to be read first.
const ANOTHER = 'a slide begins with "# " and its large line, or after a line "---"';
const TWO = "take some out, or make two carousels of them";
const NUMBERED =
  'number the slides themselves, as "Slide 1" or "1/7" does, and that would be drawn: take it out and write each slide\'s own ' +
  'large line after "# "; the kit knows a cover, a list and an end by their form';

function faultsOf(raws, { refused, open, labels }, found) {
  const faults = [];
  const say = (words, at) => faults.push(fault(words, at));
  if (!raws.length && !open.length) say('The outline has no words; begin each slide with "# " and its large line');
  if (raws.length > SLIDES) say(`The outline has ${count(raws.length, "slide")}, ${SLIDES} is the most; ${TWO}`);
  const card = raws.length === 1 && raws[0].hash && !raws[0].halves.length && !labels.length && !found.begins;
  if (raws.length === 1 && (labels.length || found.holds || found.begins) && !card) say(`The whole text is one slide. ${NEW_SLIDE}`);
  else if (found.begins) say(NEW_SLIDE);
  if (labels.length) say(`${capital(some(labels, "line"))} ${NUMBERED}`);
  const names = new Set(found.pictures.map(({ name }) => name));
  if (names.size > PICTURES) say(`The outline names ${names.size} pictures, ${PICTURES} is the most; ${TWO}`);
  // Comments without an end, each in the slide it stands in.
  for (const line of open) say(REFUSED.comment, { slide: raws.filter(({ n }) => n <= line).length || null, line });
  const numbers = new Map(raws.map((raw, i) => [raw, i + 1]));
  for (const { slide, what, line } of refused) say(REFUSED[what], { slide: numbers.get(slide), line });
  // The last of the faults in what the slide holds: one in how a line is written, a link for one, has no use for the hint.
  const last = card && found.holds
    ? found.faults.filter((one) => one.judged).reduce((one, next) => (one && one.line > next.line ? one : next), null)
    : null;
  for (const one of found.faults) say(
    one === last ? `${one.words}; ${ANOTHER}` : one.words, { slide: one.slide, line: one.line, kind: one.judged ? one.judged.kind : null },
  );
  return faults;
}

// ─── the whole ────────────────────────────────────────────────────────────

// The words the carousel is named by: the first that are drawn, without what a name
// has no use for, a break, a soft hyphen or a direction mark.
function nameOf(slides) {
  const slide = slides.find((one) => wordsOf(one).length);
  if (!slide) return "";
  const { large, before, figure, unit } = slide;
  const words = large ? [large] : figure ? [before, figure, unit].filter(Boolean) : wordsOf(slide).slice(0, 1);
  return words.map((part) => part.text).join(" ").replace(/[\u00ad\u2060\u061c\u200e\u200f]/g, "").replace(/\s+/g, " ").trim();
}

function read(source, { lang = null } = {}) {
  const open = [];
  const { lines, settings, deck } = linesOf(String(source), open);
  const { slides: raws, faults: refused, said } = gather({ lines, deck });
  const labels = numberedLines(raws);
  const steps = stepsOf(raws);
  // What is found in the slides (slide.js). Past the most there can be, the rest is counted
  // and not looked into.
  const found = { faults: [], gaps: [], underlined: [], joined: said.joined, pictures: [], words: [], holds: false, begins: false };
  const place = (raw, i) => ({ number: i + 1, total: raws.length, step: steps.has(raw) });
  const slides = raws.slice(0, SLIDES).map((raw, i) => build(raw, place(raw, i), found));

  const parts = slides.flatMap(wordsOf);
  // A command is of no language.
  const spoken = parts.map((part) => part.runs.filter((run) => !run.command).map((run) => run.text).join(""));
  const tag = lang || languageOf(spoken);
  const notes = [
    gapNote(found.gaps), wordyNote(found.words), hashNote(said.hashes), underlinedNote(found.underlined), joinedNote(found.joined),
    altNote(found.pictures), settingsNote(settings), languageNote(tag, spoken),
  ].filter(Boolean);
  return {
    slides, faults: faultsOf(raws, { refused, open, labels }, found), notes,
    lang: tag, dir: direction(parts.map((part) => part.text), lang), name: nameOf(slides),
  };
}

module.exports = { KINDS, SLIDES, PICTURES, WORDS, read, wordsOf };
