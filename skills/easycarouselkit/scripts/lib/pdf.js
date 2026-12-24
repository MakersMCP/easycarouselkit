"use strict";

// The PDF Chrome wrote, read as far as the kit has to: where the lines stand on each page, and
// what it says about itself, which is taken out.
//
// The file is read as its own end says: the offset after "startxref" leads to the table of its
// objects, the trailer behind that names the first ones, and the table says where each begins.
// Nothing is ever searched for in it, as the words of a slide and its picture could hold
// anything. One that is written another way, with its table packed or its objects in another
// form than Chrome gives them, is not read: withoutOrigin() leaves it as it is, linesOn() gives
// null.

const zlib = require("node:zlib");

const ENTRY = 20; //        the bytes of one object in the table
const MOST = 64 * 1024; //  more than the longest dictionary Chrome writes here
const PAGE = 8 * 1024 * 1024; // more than what draws a slide, unpacked

// ─── its objects ──────────────────────────────────────────────────────────

// { root, info: the numbers of these two, NaN where none is named, numbers(): those of all,
// textOf(number): the object as text, "" where it is not there, at(number): where it begins, or
// -1 }, or null.
function objectsOf(pdf) {
  const text = (from, length) => pdf.toString("latin1", from, from + length);
  const start = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(text(Math.max(0, pdf.length - 64), 64));
  if (!start || !/^xref\s/.test(text(Number(start[1]), 5))) return null;
  // The table comes in runs of objects, each with its first number and its count before it.
  const runs = [];
  let end = Number(start[1]) + 5;
  for (let head; (head = /^(\d+) (\d+)\s/.exec(text(end, 32))); ) {
    const [first, count] = [Number(head[1]), Number(head[2])];
    runs.push({ first, count, from: end + head[0].length });
    end += head[0].length + count * ENTRY;
  }
  const [trailer] = /^trailer\s*<<[^]*?>>/.exec(text(end, 1024)) || [""];
  const named = (name) => Number((new RegExp(`/${name} (\\d+) 0 R\\b`).exec(trailer) || [])[1]);
  const at = (number) => {
    const run = runs.find(({ first, count }) => number >= first && number < first + count);
    const place = run && /^(\d{10}) \d{5} n/.exec(text(run.from + (number - run.first) * ENTRY, ENTRY));
    return place && text(Number(place[1]), 32).startsWith(`${number} 0 obj`) ? Number(place[1]) : -1;
  };
  const textOf = (number) => {
    const from = at(number);
    return from < 0 ? "" : text(from, MOST).split(/\bendobj\b/, 1)[0];
  };
  const most = Math.floor(pdf.length / ENTRY); // a table says how long it is, and no longer than the file
  const numbers = () => runs.flatMap(({ first, count }) => Array.from({ length: Math.min(count, most) }, (_, i) => first + i));
  return { root: named("Root"), info: named("Info"), numbers, at, textOf };
}

// ─── where its lines stand ────────────────────────────────────────────────

const REFERENCE = /(\d+) 0 R\b/g;
const all = (text, pattern) => [...text.matchAll(pattern)].map(([, value]) => Number(value));

// Of each page in their order the heights at which letters stand, from its top, in the PDF's own
// points, of which the kit's pages have one for each pixel of a slide; or null.
function linesOn(pdf) {
  const objects = objectsOf(pdf);
  if (!objects) return null;
  const pages = [];
  const seen = new Set();
  const walk = (number) => {
    const text = seen.has(number) ? "" : objects.textOf(number);
    seen.add(number);
    const kids = /\/Kids\s*\[([^\]]*)\]/.exec(text);
    if (kids) return all(kids[1], REFERENCE).forEach(walk);
    const contents = /\/Type \/Page\b/.test(text) && /\/Contents (\d+) 0 R\b/.exec(text);
    const height = /\/MediaBox \[0 0 [\d.]+ ([\d.]+)\]/.exec(text);
    pages.push(contents && height ? standing(streamOf(pdf, objects, Number(contents[1])), Number(height[1])) : null);
  };
  walk(Number((/\/Pages (\d+) 0 R\b/.exec(objects.textOf(objects.root)) || [])[1]));
  return pages.includes(null) ? null : pages;
}

// What an object's stream holds, unpacked, or null.
function streamOf(pdf, { at, textOf }, number) {
  const head = /^\d+ 0 obj\s*<<([^]*?)>>\s*stream\r?\n/.exec(textOf(number));
  const length = head && /\/Length (\d+)(?! \d+ R)/.exec(head[1]);
  if (!length || !/\/Filter \/FlateDecode\b/.test(head[1])) return null;
  const from = at(number) + head[0].length;
  try {
    return zlib.inflateSync(pdf.subarray(from, from + Number(length[1])), { maxOutputLength: PAGE }).toString("latin1");
  } catch {
    return null;
  }
}

// The heights in what draws a page: its matrices (cm), kept (q) and taken back (Q), the place a
// text begins (Tm) and the steps from letter to letter (Td). [a b c d e f] takes a point (x, y)
// to (ax + cy + e, bx + dy + f).
function standing(drawing, height) {
  if (drawing === null) return null;
  const number = "(-?[\\d.]+)";
  const steps = new RegExp(`(?<=^|\\s)(?:([qQ])|(?:${`${number}\\s+`.repeat(6)}(cm|Tm))|(?:${number}\\s+${number}\\s+Td))(?=\\s|$)`, "g");
  const within = ([a, b, c, d, e, f], [A, B, C, D, E, F]) =>
    [a * A + b * C, a * B + b * D, c * A + d * C, c * B + d * D, e * A + f * C + E, e * B + f * D + F];
  const found = new Set();
  const kept = [];
  let page = [1, 0, 0, 1, 0, 0];
  let line = page;
  for (const [, saves, a, b, c, d, e, f, sets, x, y] of drawing.matchAll(steps)) {
    if (saves === "q") kept.push(page);
    else if (saves) page = kept.pop() || page;
    else if (sets === "cm") page = within([a, b, c, d, e, f].map(Number), page);
    else {
      line = sets ? [a, b, c, d, e, f].map(Number) : within([1, 0, 0, 1, Number(x), Number(y)], line);
      found.add(Math.round((height - within(line, page)[5]) * 10) / 10);
    }
  }
  return [...found].sort((one, other) => one - other);
}

// ─── what it says about itself ────────────────────────────────────────────

const GOES = new Set(["CreationDate", "ModDate", "Creator"]);

// The PDF without when it was made and by which browser on which system, changed in place: the
// same slides give the same file, whenever they are printed. What goes becomes spaces, as many
// as it had letters, so that every offset of the table stays true.
function withoutOrigin(pdf) {
  const objects = objectsOf(pdf);
  const facts = objects ? objects.textOf(objects.info) : "";
  const open = /^\d+ 0 obj\s*<</.exec(facts);
  if (!open) return pdf;
  const at = objects.at(objects.info);
  const entry = /\s*\/([^\s()<>[\]{}/%]+)\s*(?:\((?:[^\\()]|\\[^])*\)|<[\da-f\s]*>)/giy;
  const gone = [];
  let end = open[0].length;
  for (let one; ((entry.lastIndex = end), (one = entry.exec(facts))); end = entry.lastIndex) {
    if (GOES.has(one[1])) gone.push([at + one.index, at + entry.lastIndex]);
  }
  if (!/^\s*>>/.test(facts.slice(end))) return pdf;
  for (const [from, to] of gone) pdf.fill(" ", from, to);
  return pdf;
}

module.exports = { objectsOf, linesOn, withoutOrigin };
