"use strict";

// What a font file is, told by its first bytes and never by its name: whether the
// page can be given it, and as what. Of easycaptionkit's lib/fontfile.js this kit
// needs no more, as Chrome reads the font itself and the page finds the letters a
// font has not (design 7.3).

const { readHead, readBytes, named } = require("./files");
const { refusal } = require("./faults");

// No font file for slides is this big.
const MOST = 64 * 1048576;

// By the four bytes a font file starts with: the ending of a copy, the type the
// page is handed it with, and the name fonts.css has for it in format().
const KINDS = new Map([
  ["wOF2", { ending: ".woff2", mime: "font/woff2", format: "woff2" }],
  ["wOFF", { ending: ".woff", mime: "font/woff", format: "woff" }],
  ["\u0000\u0001\u0000\u0000", { ending: ".ttf", mime: "font/ttf", format: "truetype" }],
  ["true", { ending: ".ttf", mime: "font/ttf", format: "truetype" }],
  ["OTTO", { ending: ".otf", mime: "font/otf", format: "opentype" }],
  ["ttcf", { ending: ".ttc", mime: "font/collection", format: "collection" }],
]);

// { ending, mime, format, bytes } of a font file, or a refusal of a file that is
// none, that is past MOST, or that files.js refuses. Its first bytes alone are
// read, so a film named as a font is not.
function fontKind(file) {
  const { head, size } = readHead(file, 4, { again: true });
  const kind = KINDS.get(head.toString("latin1"));
  if (!kind) throw refusal(`Cannot read ${named(file)}: it does not start as a font file does; give a WOFF2, WOFF, TTF or OTF file`);
  if (size > MOST) throw refusal(`Cannot read ${named(file)}: it is past the ${MOST / 1048576} MiB a font file may have`);
  return { ...kind, bytes: size };
}

const readFont = (file) => readBytes(file, MOST, "a font file", { again: true });

module.exports = { MOST, fontKind, readFont };
