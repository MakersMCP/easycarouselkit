"use strict";

// What a run is stopped by before it makes anything: a value of the call, a file
// it was given, or words of the outline that have to be put right. Such a stop
// has the exit code 2, tells every fault at once, and leaves nothing written. Any
// other error is a failure of the run, with exit code 1.
//
// A fault is { words, slide, line, kind }: what is wrong and what to do, without a
// period at its end; the slide's number from 1, the line of the outline from 1 and
// the slide's kind, each null where it has none.

// The most faults one answer tells.
const MOST = 20;

const fault = (words, { slide = null, line = null, kind = null } = {}) => ({ words, slide, line, kind });

// Where a fault is, as "slide 4 (text, line 22)", "line 6", or "".
function place({ slide, line, kind }) {
  const at = line === null ? "" : `line ${line}`;
  if (slide === null) return at;
  const more = [kind, at].filter(Boolean).join(", ");
  return `slide ${slide}${more ? ` (${more})` : ""}`;
}

const say = (one) => [place(one), one.words].filter(Boolean).join(": ");

// In the order of the slides and, in a slide, of its lines; what belongs to no
// slide first. Faults of one place keep the order they were found in.
const inOrder = (faults) => faults.map((one, at) => ({ one, at })).sort((a, b) => (a.one.slide || 0) - (b.one.slide || 0) || (a.one.line || 0) - (b.one.line || 0) || a.at - b.at).map(({ one }) => one);

function told(faults) {
  const all = inOrder(faults).map(say);
  return all.length > MOST ? [...all.slice(0, MOST), `and ${all.length - MOST} more`] : all;
}

// All of them on one line, as another program gets them, which judges a call with
// build() and has no room for a list.
const oneLine = (faults) => told(faults).join("; ");

// All of them as a run of the kit prints them, a list of lines. One that is of no slide stands
// alone, as every refusal of the siblings does.
function asList(faults) {
  if (faults.length === 1 && !place(faults[0])) return [faults[0].words];
  const where = faults.every((one) => place(one)) ? " in the outline" : "";
  return [
    `Nothing was made: ${faults.length === 1 ? `1 thing${where} does` : `${faults.length} things${where} do`} not work.`,
    ...told(faults).map((line) => `- ${line}`),
  ];
}

class Faults extends Error {
  constructor(faults) {
    super(oneLine(faults));
    this.name = "Faults";
    this.faults = faults;
  }
}

// One fault alone, to be thrown.
const refusal = (words, at) => new Faults([fault(words, at)]);

// What a run says about work that went well, after it: `about` is the one word
// report.js orders and groups the notes by, the rest as a fault's.
const ABOUT = ["gap", "places", "words", "joined", "picture", "alt", "brand", "font", "lang", "settings", "change"];
const note = (about, words, { slide = null, line = null } = {}) => {
  if (!ABOUT.includes(about)) throw new Error(`no note is about ${about}`);
  return { about, words, slide, line };
};

// Throws all faults found, where there are any.
function stopAt(faults) {
  if (faults.length) throw new Faults(faults);
}

module.exports = { MOST, ABOUT, fault, note, Faults, refusal, stopAt, oneLine, asList };
