"use strict";

// lib/picturefile.js: what a picture is, by its bytes. The pictures of
// fixtures/pictures.json were made with Pillow, 24 by 16 in two halves of color:
// turned.jpg is 48 by 32 as stored, with an EXIF that turns it, a maker's name and a
// place in it; the moving ones have two frames.

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { LIB, inTime } = require("./helpers");
const { svg, png } = require("./kits");
const { KINDS, kindOf, otherKind, isSvg, measure, tooLarge } = require(path.join(LIB, "picturefile"));

const PICTURES = Object.fromEntries(
  Object.entries(require("./fixtures/pictures.json")).map(([name, text]) => [name, Buffer.from(text, "base64")]),
);

test("a picture is told by its first bytes, with its sides and whether it moves, and nothing needs its name", () => {
  const told = (name) => {
    const type = kindOf(PICTURES[name]);
    const { width, height, moving } = measure(PICTURES[name], type);
    return `${type} ${width} x ${height}${moving ? " moving" : ""}`;
  };
  assert.deepEqual(Object.fromEntries(Object.keys(PICTURES).filter((name) => name !== "photo.tif").map((name) => [name, told(name)])), {
    "turned.jpg": "jpeg 48 x 32",
    "plain.avif": "avif 24 x 16",
    "plain.webp": "webp 24 x 16",
    "lossy.webp": "webp 24 x 16",
    "moving.gif": "gif 24 x 16 moving",
    "still.gif": "gif 24 x 16",
    "moving.png": "png 24 x 16 moving",
    "moving.webp": "webp 24 x 16 moving",
    "cmyk.jpg": "jpeg 24 x 16",
  });
  assert.deepEqual(measure(png(300, 7), "png"), { width: 300, height: 7, moving: false });
  for (const type of Object.keys(KINDS)) assert.match(KINDS[type].mime, /^image\//);
});

test("what is no picture for a slide is called by its name where it has one", () => {
  const heic = Buffer.from("\0\0\0\u0018ftypheic\0\0\0\0mif1heic", "latin1");
  assert.deepEqual([kindOf(heic), otherKind(heic)], ["", "a HEIC photo"]);
  // The general brands of the family, with AVIF's among them, are an AVIF.
  assert.equal(kindOf(Buffer.from("\0\0\0\u001cftypmif1\0\0\0\0miafavif", "latin1")), "avif");
  // A brand past the end of its box is none.
  assert.equal(kindOf(Buffer.from("\0\0\0\u0014ftypheic\0\0\0\0heicavif", "latin1")), "");
  assert.deepEqual(
    [
      PICTURES["photo.tif"], "%PDF-1.7", "BM123", "\0\0\u0001\0", "PK\u0003\u0004", "\0\0\0\u0018ftypisom\0\0\0\0isom", "<html>", "",
    ].map((one) => otherKind(Buffer.from(one, "latin1"))),
    ["a TIFF", "a PDF", "a BMP", "an icon file", "a packed file", "a film", "", ""],
  );
});

test("a start of a file says its sides or that more of it is needed, and no cut and no lie in one makes it fail", () => {
  // A photo whose EXIF part is longer than what was read.
  const long = Buffer.concat([
    PICTURES["turned.jpg"].subarray(0, 2), Buffer.from([0xff, 0xe2, 0xff, 0xff]), Buffer.alloc(65533, 0xff),
    PICTURES["turned.jpg"].subarray(2),
  ]);
  assert.equal(measure(long.subarray(0, 60_000), "jpeg"), null);
  assert.equal(measure(long, "jpeg").width, 48);
  let seed = 7;
  for (const [name, bytes] of Object.entries(PICTURES)) {
    const type = kindOf(bytes);
    if (!type) continue;
    for (let at = 0; at <= Math.min(bytes.length, 400); at++) measure(bytes.subarray(0, at), type);
    for (let round = 0; round < 400; round++) {
      const other = Buffer.from(bytes);
      for (let n = 0; n < 3; n++) other[(seed = (seed * 48271) % 2147483647) % other.length] = seed >> 8;
      const size = measure(other, type);
      assert.ok(size === null || (size.width > 0 && size.height > 0), name);
    }
  }
  // Sides of 0 are none.
  assert.equal(measure(png(0, 5), "png"), null);
});

test("sides past 32,000 px or 50 million pixels together are too large, told with both sides and the bound that was passed", () => {
  assert.deepEqual(
    [[32_000, 1562], [1562, 32_000], [10_000, 5000], [1, 1]].map(([width, height]) => tooLarge({ width, height })), ["", "", "", ""],
  );
  assert.equal(tooLarge({ width: 32_001, height: 40 }), "32,001 by 40 pixels, and a side may have 32,000");
  assert.equal(tooLarge({ width: 1290, height: 1_225_000 }), "1,290 by 1,225,000 pixels, and a side may have 32,000");
  assert.equal(tooLarge({ width: 10_001, height: 5000 }), "10,001 by 5,000 pixels, and a picture may have 50 million");
});

test("a file of blocks without end is walked once", () => {
  for (const [kind, file] of [
    ["gif", Buffer.concat([PICTURES["still.gif"].subarray(0, 13), Buffer.alloc(4 << 20, 0x21)])],
    ["jpeg", Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(4 << 20, 0xff)])],
    ["avif", Buffer.from("ispe".repeat(1 << 18))],
  ]) assert.ok(inTime(1000, () => measure(file, kind)), kind);
});

test("an .svg is known by its root, past the lines that may stand before it, and a page with one in it is none", () => {
  for (const text of [
    svg(),
    `\ufeff<?xml version="1.0"?>\n<!-- a > b -->\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/x.dtd">\n${svg()}`,
    '<!DOCTYPE svg [ <!ENTITY a "b"> ]><svg:svg xmlns:svg="x"/>', "  <svg>",
  ]) assert.equal(isSvg(Buffer.from(text)), true, text);
  for (const text of [
    "", `<!doctype html><body>${svg()}`, "<svgfoo>", "svg", "<!-- <svg> ",
  ]) assert.equal(isSvg(Buffer.from(text)), false, text);
  for (const text of ["<!--".repeat(20_000), "<!---->".repeat(9_000)]) assert.ok(inTime(1000, () => isSvg(Buffer.from(text))), text.slice(0, 8));
});
