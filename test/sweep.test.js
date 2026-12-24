"use strict";

// A slice of the sweep over the look (sweep.js), in which each brand, deck, shape, theme and
// sign comes up: nothing outside or cut, no words over others, over a picture or the logo, all
// that can be read, sizes of the scale, the words of the outline, the sign, the logo where it
// has to be.

const assert = require("node:assert/strict");
const test = require("node:test");
const { WITHOUT_CHROME } = require("./helpers");
const { open, close } = require("./look-helpers");
const { allSets, sweep } = require("./sweep");

test.before(() => (WITHOUT_CHROME ? null : open()));
test.after(close);

test("many carousels of made-up brands come out right, and ordinary slides are not refused", { skip: WITHOUT_CHROME }, async () => {
  const sets = allSets().filter((_, at) => at % 11 === 0); // 11 has no divisor in common with the counts it walks through
  for (const name of ["on", "theme", "deck", "shape", "sign"]) {
    assert.equal(new Set(sets.map((set) => set[name])).size, new Set(allSets().map((set) => set[name])).size, name);
  }
  const { slides, wrong, refused } = await sweep(sets);
  assert.ok(slides > 300);
  assert.deepEqual(wrong, []);
  assert.ok(refused.length < slides / 50 && refused.every((each) => / long /.test(each)), refused.join("\n"));
});
