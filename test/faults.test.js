"use strict";

// lib/faults.js: how what has to be put right is told, on one line and as a list.

const assert = require("node:assert/strict");
const test = require("node:test");
const { MOST, ABOUT, fault, note, Faults, refusal, stopAt, oneLine, asList } = require("../skills/easycarouselkit/scripts/lib/faults");

test("faults are told in the order of the slides and their lines, what is of no slide first, each with its slide, kind and line", () => {
  const faults = [
    fault("is too long", { slide: 3, line: 14, kind: "text" }), fault("has no words", { slide: 1, line: 2 }),
    fault("the brand has no colors"), fault("stands before the first slide", { line: 6 }),
    fault("names no file", { slide: 3, line: 9, kind: "text" }),
  ];
  assert.equal(
    oneLine(faults),
    "the brand has no colors; line 6: stands before the first slide; slide 1 (line 2): has no words; slide 3 (text, line 9): names no file; slide 3 (text, line 14): is too long",
  );
  assert.equal(asList(faults).length, 6);
  assert.match(asList(faults).join("\n"), /^Nothing was made: 5 things do not work\.\n- the brand has no colors\n- line 6: /);
  // "in the outline" where all of them are.
  assert.match(
    asList([faults[0]]).join("\n"), /^Nothing was made: 1 thing in the outline does not work\.\n- slide 3 \(text, line 14\): is too long$/,
  );
});

test("one fault of no slide stands alone, as a sibling's refusal does, and of many the first 20 are told with how many more there are", () => {
  assert.deepEqual(asList([fault("There is no file \"a.md\"")]), ["There is no file \"a.md\""]);
  const many = Array.from({ length: MOST + 7 }, (_, i) => fault("does not fit", { slide: i + 1, line: i * 3 + 1 }));
  assert.equal(asList(many).length, MOST + 2);
  assert.match(asList(many).join("\n"), /^Nothing was made: 27 things .*\n[\s\S]*\n- slide 20 \(line 58\): does not fit\n- and 7 more$/);
  assert.match(oneLine(many), /; and 7 more$/);
});

test("stopAt throws all faults there are in one error and nothing where there are none, and a note is about one of the words the report knows", () => {
  stopAt([]);
  assert.throws(
    () => stopAt([fault("a"), fault("b")]), (err) => err instanceof Faults && err.faults.length === 2 && err.message === "a; b",
  );
  assert.deepEqual(refusal("a", { slide: 2 }).faults, [{ words: "a", slide: 2, line: null, kind: null }]);
  assert.deepEqual(
    note("gap", "slide 2 is half empty", { slide: 2 }), { about: "gap", words: "slide 2 is half empty", slide: 2, line: null },
  );
  assert.throws(() => note("weather", "rain"), /^Error: no note is about weather$/);
  assert.equal(new Set(ABOUT).size, ABOUT.length);
});
