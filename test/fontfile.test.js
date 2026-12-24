"use strict";

// lib/fontfile.js: a font file is told by its first bytes.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { dir } = require("./helpers");
const { MOST, fontKind, readFont } = require("../skills/easycarouselkit/scripts/lib/fontfile");

const fixture = (name) => path.join(__dirname, "fixtures", name);
const write = (name, bytes) => {
  const file = path.join(dir, name);
  fs.writeFileSync(file, bytes);
  return file;
};

test("a font is told by its first bytes, whatever its name, with the type and the format a page is given it by", () => {
  const woff2 = fs.readFileSync(fixture("inter-latin-400.woff2"));
  assert.deepEqual(fontKind(fixture("inter-latin-400.woff2")), { ending: ".woff2", mime: "font/woff2", format: "woff2", bytes: woff2.length });
  assert.equal(fontKind(fixture("inter-latin-400.ttf")).format, "truetype");
  assert.equal(fontKind(write("named.png", woff2)).ending, ".woff2");
  assert.deepEqual(["OTTO", "wOFF", "ttcf", "true"].map((head) => fontKind(write(`${head}.bin`, `${head}rest`)).ending), [".otf", ".woff", ".ttc", ".ttf"]);
  assert.deepEqual(readFont(fixture("inter-latin-400.woff2")), woff2);
});

test("a file that is no font, an empty one and one past the bound are refused with exit code 2 and what to give", () => {
  for (const [name, bytes] of [["page.woff2", "<!doctype html>"], ["empty.woff2", ""]]) assert.throws(() => fontKind(write(name, bytes)), (err) => err.faults && /it does not start as a font file does; give a WOFF2, WOFF, TTF or OTF file$/.test(err.message));
  const big = write("big.ttf", "OTTO");
  fs.truncateSync(big, MOST + 1);
  assert.throws(() => fontKind(big), (err) => err.faults && /it is past the 64 MiB a font file may have$/.test(err.message));
  assert.throws(() => fontKind(path.join(dir, "none.ttf")), (err) => err.faults && /no such file$/.test(err.message));
});
