"use strict";

// What a font says about itself inside a PDF. Chrome puts the whole table of names of each
// font into the PDF it prints, and a bought font often names there who bought it, as "licensed
// to ..." and the number of the order, which everybody who gets the PDF can read. Here all of
// it goes but what names the font: its family, its style, its whole name and its PostScript name.
//
// The fonts are changed in the finished PDF and not before it is printed, so that it holds for
// every kind of file a font comes in, a collection too, and for one that this computer has
// installed. Each stays as long as it was, its words becoming nothing, and so does the PDF:
// every offset stays true. A font comes from outside, so each number in it is held against its
// end first. One with CFF outlines, an .otf, has a notice of its own beside its names, and
// Chrome 155 draws its letters as shapes and takes no font along. Should another version take
// one, the run ends, as nobody could say what is still in it.

const zlib = require("node:zlib");
const { objectsOf } = require("./pdf");

// The names that stay, by their numbers in a font: family, style, whole name, PostScript name,
// and the family and the style once more as programs group them.
const KEPT = new Set([1, 2, 4, 6, 16, 17]);
// No font of a page is this large unpacked.
const FONT_MOST = 256 * 1024 * 1024;

// ─── the table of names ───────────────────────────────────────────────────

// Empties the names that go. A table that is not as one has to be loses every byte.
function emptyNames(table) {
  if (table.length < 6) return void table.fill(0);
  const [count, storage] = [table.readUInt16BE(2), table.readUInt16BE(4)];
  if (6 + count * 12 > storage || storage > table.length) return void table.fill(0);
  const stays = [];
  for (let at = 6; at < 6 + count * 12; at += 12) {
    const from = storage + table.readUInt16BE(at + 10);
    if (KEPT.has(table.readUInt16BE(at + 6))) stays.push([from, from + table.readUInt16BE(at + 8)]);
    else table.writeUInt16BE(0, at + 8);
  }
  // By its bytes and not by its names, as text can lie there that no name leads to, from the
  // end of the list of names on.
  let from = 6 + count * 12;
  for (const [start, end] of stays.sort(([a], [b]) => a - b)) {
    if (start > from) table.fill(0, from, Math.min(start, table.length));
    from = Math.max(from, end);
  }
  if (from < table.length) table.fill(0, from);
}

// ─── a font ───────────────────────────────────────────────────────────────

const TRUETYPE = new Set(["\u0000\u0001\u0000\u0000", "true"]);

// The sum a font keeps of each of its tables: of its numbers of four bytes.
function sumOf(table) {
  let sum = 0;
  for (let at = 0; at < table.length; at++) sum = (sum + table[at] * 2 ** (24 - 8 * (at % 4))) % 2 ** 32;
  return sum;
}

// Takes the words out of a font of TrueType outlines. False for one of another kind.
function emptyFont(font) {
  if (font.length < 12 || !TRUETYPE.has(font.toString("latin1", 0, 4))) return false;
  const count = font.readUInt16BE(4);
  for (let at = 12; at < 12 + count * 16 && at + 16 <= font.length; at += 16) {
    const name = font.toString("latin1", at, at + 4);
    if (name === "CFF ") return false;
    if (name !== "name") continue;
    const from = font.readUInt32BE(at + 8);
    const table = font.subarray(from, from + font.readUInt32BE(at + 12));
    emptyNames(table);
    font.writeUInt32BE(sumOf(table), at + 4);
  }
  return true;
}

// ─── the PDF ──────────────────────────────────────────────────────────────

const unread = () => new Error("a font of the PDF could not be read, so what it says of whoever bought it could not be taken out");

// The PDF with what its fonts say of their buyer taken out, changed in place.
function withoutFontWords(pdf) {
  const objects = objectsOf(pdf);
  if (!objects) throw unread();
  const fonts = new Set();
  for (const number of objects.numbers()) {
    const text = objects.textOf(number);
    const [, font] = (/\/Type \/FontDescriptor\b/.test(text) && /\/FontFile[23]? (\d+) 0 R\b/.exec(text)) || [];
    if (font) fonts.add(Number(font));
  }
  for (const number of fonts) emptyStream(pdf, objects, number);
  return pdf;
}

// The stream of one font, unpacked, emptied and packed again at its place. It is shorter then,
// so its end moves up, and spaces fill what is left before the next object.
function emptyStream(pdf, objects, number) {
  const text = objects.textOf(number);
  const head = /^\d+ 0 obj\s*<<[^]*?>>\s*stream\r?\n/.exec(text);
  const length = head && /\/Length (\d+)(?! \d+ R)/.exec(head[0]);
  const packing = head && (/\/Filter (\/\w+|\[[^\]]*\])/.exec(head[0]) || [])[1];
  if (!length || (packing && packing !== "/FlateDecode")) throw unread();
  const from = objects.at(number) + head[0].length;
  const until = from + Number(length[1]);
  if (!packing) {
    if (!emptyFont(pdf.subarray(from, until))) throw unread();
    return;
  }
  const given = zlib.inflateSync(pdf.subarray(from, until), { maxOutputLength: FONT_MOST });
  const font = Buffer.from(given);
  if (!emptyFont(font)) throw unread();
  if (font.equals(given)) return; // it said nothing, and packed anew it could be larger than its place
  // The second way is Chrome's own, in which less to pack takes less room.
  const packed = [{ level: 9, memLevel: 9 }, {}].map((how) => zlib.deflateSync(font, how)).find(({ length: size }) => size <= until - from);
  const tail = /^\s*endstream\s*endobj/.exec(pdf.toString("latin1", until, until + 32));
  if (!packed || !tail) throw unread();
  pdf.write(String(packed.length).padEnd(length[1].length), objects.at(number) + length.index + "/Length ".length, "latin1");
  pdf.fill(" ", from + packed.length, until + tail[0].length);
  packed.copy(pdf, from);
  pdf.write(tail[0], from + packed.length, "latin1");
}

module.exports = { withoutFontWords, emptyFont };
