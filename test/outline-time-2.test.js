"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { slow, pairs } = require("./outline-time");

test("64 KiB of any two signs in turn are read in under 200 ms, first half", () => {
  assert.deepEqual(slow(pairs.slice(0, pairs.length / 2)), []);
});
