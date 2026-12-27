"use strict";

// Fonts put together for the tests: one of the kit's test font or one of boxes, with the
// names a test wants in it, as each kind of file a font comes in.

const fs = require("node:fs");
const zlib = require("node:zlib");
const { INTER_TTF } = require("./kits");

const u16 = (...values) => Buffer.from(values.flatMap((value) => [(value >> 8) & 255, value & 255]));
const u32 = (...values) => Buffer.concat(values.map((value) => u16(value >>> 16, value & 0xffff)));
const padded = (bytes) => Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);

// ─── its tables ───────────────────────────────────────────────────────────

function tablesOf(sfnt) {
  const tables = {};
  for (let at = 12; at < 12 + sfnt.readUInt16BE(4) * 16; at += 16) {
    const from = sfnt.readUInt32BE(at + 8);
    tables[sfnt.toString("latin1", at, at + 4)] = sfnt.subarray(from, from + sfnt.readUInt32BE(at + 12));
  }
  return tables;
}

// A whole file of tables. Chrome asks for no right sums. `shift`: where it begins in a collection.
function sfntOf(tables, version, shift = 0) {
  const tags = Object.keys(tables).sort();
  let offset = 12 + tags.length * 16 + shift;
  const entries = tags.map((tag) => {
    const entry = Buffer.concat([Buffer.from(tag), u32(0, offset, tables[tag].length)]);
    offset += padded(tables[tag]).length;
    return entry;
  });
  return Buffer.concat([version, u16(tags.length, 128, 3, tags.length * 16 - 128), ...entries, ...tags.map((tag) => padded(tables[tag]))]);
}

// A table of names, { 0: "a copyright", 1: "a family" }, each as Latin and as UTF-16, as
// fonts have them for two systems.
function namesOf(names) {
  const both = [];
  for (const [id, text] of Object.entries(names)) both.push([1, 0, 0, Number(id), Buffer.from(text, "latin1")]);
  for (const [id, text] of Object.entries(names)) both.push([3, 1, 0x409, Number(id), Buffer.from(text, "utf16le").swap16()]);
  let at = 0;
  const records = both.map(([...record]) => {
    const bytes = record.pop();
    at += bytes.length;
    return u16(...record, bytes.length, at - bytes.length);
  });
  return Buffer.concat([u16(0, both.length, 6 + both.length * 12), ...records, ...both.map((record) => record.at(-1))]);
}

const TRUETYPE = u32(0x00010000);
const named = (sfnt, names) => sfntOf({ ...tablesOf(sfnt), name: namesOf(names) }, sfnt.subarray(0, 4));
const truetype = (names) => named(fs.readFileSync(INTER_TTF), names);

// ─── one of CFF outlines ──────────────────────────────────────────────────

function listOf(items) {
  if (!items.length) return u16(0);
  const ends = [1];
  for (const item of items) ends.push(ends.at(-1) + item.length);
  return Buffer.concat([u16(items.length), Buffer.from([4]), u32(...ends), ...items]);
}
const number = (value) => Buffer.concat([Buffer.from([29]), u32(value)]);
const word = (values, ...code) => Buffer.concat([...values.map(number), Buffer.from(code)]);

// CFF of two shapes, nothing and a box, with a notice and a copyright.
function cffOf({ notice, copyright, family }) {
  const box = Buffer.concat([
    ...[60, 0].map((v) => Buffer.concat([Buffer.from([28]), u16(v)])), Buffer.from([21]), // rmoveto
    ...[480, 700, -480].map((v) => Buffer.concat([Buffer.from([28]), u16(v)])), Buffer.from([6, 14]), // hlineto, endchar
  ]);
  const shapes = listOf([Buffer.from([14]), box]);
  const front = Buffer.concat([Buffer.from([1, 0, 4, 4]), listOf([Buffer.from("PlantedBoxes")])]);
  const strings = listOf([notice, copyright, family, "box"].map((text) => Buffer.from(text, "latin1")));
  const own = word([600], 20); // the width of a letter that says none
  const dictionary = (at) => Buffer.concat([
    word([391], 1), word([392], 12, 0), word([393], 2), word([393], 3), word([0, -200, 700, 800], 5),
    word([at.names], 15), word([at.shapes], 17), word([own.length, at.own], 18),
  ]);
  const begins = front.length + listOf([dictionary({ names: 0, shapes: 0, own: 0 })]).length + strings.length + 2;
  const at = { names: begins, shapes: begins + 3, own: begins + 3 + shapes.length };
  return Buffer.concat([front, listOf([dictionary(at)]), strings, listOf([]), Buffer.from([0]), u16(394), shapes, own]);
}

// An .otf whose every letter is a box.
function opentype(names, words) {
  const letters = Buffer.concat([u16(13, 0), u32(16 + 24, 0, 2), u32(0x20, 0xd7ff, 1), u32(0xe000, 0x10ffff, 1)]);
  const tables = {
    "OS/2": Buffer.concat([
      u16(4, 600, 400, 5, 0, 650, 700, 0, 140, 650, 700, 0, 480, 50, 250, 0), Buffer.alloc(10),
      u32(0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff), Buffer.from("KIT "),
      u16(0x40, 0x20, 0xffff, 800, -200, 0, 800, 200), u32(1, 0), u16(500, 700, 0, 0x20, 1),
    ]),
    "CFF ": cffOf(words),
    cmap: Buffer.concat([u16(0, 1, 3, 10), u32(12), letters]),
    head: Buffer.concat([u32(0x00010000, 0x00010000, 0, 0x5f0f3cf5), u16(3, 1000), u32(0, 0, 0, 0), u16(0, -200, 700, 800, 0, 8, 2, 0, 0)]),
    hhea: Buffer.concat([u32(0x00010000), u16(800, -200, 0, 600, 0, 0, 540, 1, 0, 0, 0, 0, 0, 0, 0, 2)]),
    hmtx: u16(600, 0, 600, 60),
    maxp: Buffer.concat([u32(0x00005000), u16(2)]),
    name: namesOf(names),
    post: Buffer.concat([u32(0x00030000, 0), u16(0, 0), u32(0, 0, 0, 0, 0)]),
  };
  return sfntOf(tables, Buffer.from("OTTO"));
}

// ─── the kinds of files ───────────────────────────────────────────────────

function woff(sfnt) {
  const tables = tablesOf(sfnt);
  const tags = Object.keys(tables).sort();
  let offset = 44 + tags.length * 20;
  const packed = tags.map((tag) => {
    const small = zlib.deflateSync(tables[tag]);
    return small.length < tables[tag].length ? small : tables[tag];
  });
  const entries = tags.map((tag, i) => {
    const entry = Buffer.concat([Buffer.from(tag), u32(offset, packed[i].length, tables[tag].length, 0)]);
    offset += padded(packed[i]).length;
    return entry;
  });
  const head = Buffer.concat([
    Buffer.from("wOFF"), sfnt.subarray(0, 4), u32(offset), u16(tags.length, 0), u32(sfnt.length), u16(1, 0), u32(0, 0, 0, 0, 0),
  ]);
  return Buffer.concat([head, ...entries, ...packed.map(padded)]);
}

// Every table as it is and packed as one, its name written out, `glyf` and `loca` marked as
// not made smaller first.
function woff2(sfnt) {
  const tables = tablesOf(sfnt);
  const tags = Object.keys(tables).sort();
  const size = (value) => {
    const seven = [];
    do seven.unshift((value & 127) | (seven.length ? 128 : 0));
    while ((value >>>= 7));
    return Buffer.from(seven);
  };
  const entries = tags.map((tag) => {
    const flags = 63 | (["glyf", "loca"].includes(tag) ? 192 : 0);
    return Buffer.concat([Buffer.from([flags]), Buffer.from(tag), size(tables[tag].length)]);
  });
  const packed = zlib.brotliCompressSync(Buffer.concat(tags.map((tag) => tables[tag])));
  const body = padded(Buffer.concat([...entries, packed]));
  const head = (length) => Buffer.concat([
    Buffer.from("wOF2"), sfnt.subarray(0, 4), u32(length), u16(tags.length, 0), u32(sfnt.length, packed.length), u16(1, 0),
    u32(0, 0, 0, 0, 0),
  ]);
  const { length } = head(0);
  // The file is as long as its last table's end, to four bytes.
  const spare = (4 - ((length + body.length) % 4)) % 4;
  return Buffer.concat([head(length + body.length + spare), body, Buffer.alloc(spare)]);
}

const collection = (sfnt) => Buffer.concat([Buffer.from("ttcf"), u32(0x00010000, 1, 16), sfntOf(tablesOf(sfnt), sfnt.subarray(0, 4), 16)]);

module.exports = { named, truetype, opentype, woff, woff2, collection, namesOf, tablesOf };
