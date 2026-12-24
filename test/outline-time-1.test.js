"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { SIGNS, ROWS, SIZE, fill, slow } = require("./outline-time");

test("64 KiB of any one sign are read in under 200 ms, alone, as a large line and as an item", () => {
  const texts = [...SIGNS, ...ROWS].flatMap((sign) => ["", "# ", "# x\n- "].map((before) => [
    JSON.stringify(before + sign), fill(sign).replace(/^/, before),
  ]));
  assert.deepEqual(slow(texts), []);
});

test("a long row of one sign with another before or after it is read in under 200 ms", () => {
  const half = (sign) => fill(sign).slice(0, SIZE / 2);
  const few = ["<", "[", "*", "`", "(", "&", "&#", "a", "1", " ", "\u00ad", "的", "|"];
  const texts = few.flatMap((a) => few.filter((b) => b !== a).map((b) => [JSON.stringify([a, b]), half(a) + half(b)]));
  assert.deepEqual(slow(texts), []);
});
