"use strict";

// Whole outlines as people and other tools write them (test/fixtures/outlines):
//
//   lines.txt  67 short ones, each about one way to write a line
//   whole.txt  15 decks and posts of other tools, pasted as they are
//   lang.txt   16 in ten languages
//   read.txt   what each of those is read as, looked through by hand
//   trial.txt  37 that assistants wrote for the trial of this form, and the decks its
//              look was drawn with, each with the kinds they were meant to have

const test = require("node:test");
const assert = require("node:assert/strict");
const { read, wordsOf, outlinesOf, whole } = require("./outlines");

const expected = new Map(outlinesOf("read.txt").map(({ id, text }) => [id, text.trimEnd().split("\n")]));

for (const name of ["lines.txt", "whole.txt", "lang.txt"]) {
  test(`each outline of ${name} is read as read.txt has it, with its faults and what is said about it`, () => {
    const all = outlinesOf(name);
    assert.equal(all.length, { "lines.txt": 67, "whole.txt": 15, "lang.txt": 16 }[name]);
    for (const { id, about, text } of all) assert.deepEqual(whole(text), expected.get(id), `${id}: ${about}`);
  });
}

test("the outlines of the trial have the kinds they were meant to have, and nothing in them is refused", () => {
  const all = outlinesOf("trial.txt");
  assert.equal(all.length, 37);
  for (const { id, about, text } of all) {
    const { slides, faults } = read(text);
    assert.deepEqual(faults, [], id);
    assert.equal(slides.map(({ kind }) => kind).join(" "), about, id);
  }
});

// What the reader leaves out of a text: the settings of another tool, the signs at a
// line's start, the kinds' names, the pictures, the stars and the backticks.
const bare = (text) =>
  text
    .replace(/^---\n(?:[^\n]*:[^\n]*\n)+---$/gm, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/^!\[.*$/gm, "")
    .replace(/^(?:#{1,2}|[-*]|\d+\.|>)(?=\s)\s*(?:(?:cover|text|list|number|quote|picture|compare|end):)?/gm, "")
    .replace(/^-{3,}$/gm, "")
    .replace(/<br>|\*\*|[*`\s]/g, "");

test("no letter of the trial's outlines is lost and none is there twice", () => {
  for (const { id, text } of outlinesOf("trial.txt")) {
    const said = read(text).slides.flatMap(wordsOf).map((part) => part.text).join("");
    assert.equal([...said.replace(/[*\s]/g, "")].sort().join(""), [...bare(text)].sort().join(""), id);
  }
});
