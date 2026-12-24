"use strict";

// lib/pdf.js on files put together here: which entries go, what stays as it is, and at which
// heights letters stand. The PDF of real slides is held by draw-pdf.test.js.

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const zlib = require("node:zlib");
const { LIB } = require("./helpers");
const { linesOn, withoutOrigin } = require(path.join(LIB, "pdf"));
const { withoutFontWords } = require(path.join(LIB, "fontnames"));
const { truetype, opentype } = require("./fonts-made");

const DATE = "(D:20261224071500+00'00')";
const CHROME = "(Mozilla/5.0 \\(X11; Linux x86_64\\) HeadlessChrome/155)";
const FACTS = `<</Title (Water)\n/Creator ${CHROME}\n/Producer (Skia/PDF m155)\n/CreationDate ${DATE}\n/ModDate ${DATE}>>`;

// A PDF of these objects with its table and its trailer, `info` naming the facts' object.
function pdfOf(objects, { info = "/Info 1 0 R", table = (rows) => `xref\n0 ${rows.length}\n${rows.join("")}`, end = "\n%%EOF\n" } = {}) {
  let text = "%PDF-1.4\n";
  const rows = ["0000000000 65535 f \n"];
  objects.forEach((body, at) => {
    rows.push(`${String(text.length).padStart(10, "0")} 00000 n \n`);
    text += `${at + 1} 0 obj\n${body}\nendobj\n`;
  });
  const start = text.length;
  text += `${table(rows)}trailer\n<</Size ${rows.length}\n/Root 2 0 R\n${info}>>\nstartxref\n${start}${end}`;
  return text;
}
const gone = (text) => withoutOrigin(Buffer.from(text, "latin1")).toString("latin1");
const spaces = (text) => " ".repeat(text.length);

test("when a PDF was made and by what goes, as many spaces in its place, and all else stays", () => {
  const text = pdfOf([FACTS, "<</Type /Catalog>>"]);
  let wanted = text;
  for (const entry of [
    `\n/Creator ${CHROME}`, `\n/CreationDate ${DATE}`, `\n/ModDate ${DATE}`,
  ]) wanted = wanted.replace(entry, spaces(entry));
  assert.notEqual(wanted, text);
  assert.equal(gone(text), wanted);
  assert.equal(gone(gone(text)), wanted);
  const hex = pdfOf(["<</Creator <FEFF0043>/Title <FEFF0057>>>"]);
  assert.equal(gone(hex), hex.replace("/Creator <FEFF0043>", spaces("/Creator <FEFF0043>")));
});

test("the facts are found by the table and never by a search: what looks like them elsewhere stays", () => {
  const other = `<</Title (a slide about /CreationDate ${DATE.replace(/[()]/g, "\\$&")})/ModDate ${DATE}>>`;
  const early = pdfOf([other, FACTS, "<<>>"], { info: "/Info 2 0 R" });
  const got = gone(early);
  assert.ok(got.includes(other));
  assert.equal(got.split("/CreationDate").length, 2);
  // The table may come in runs of objects, and the one asked for stand in a later one.
  const runs = (rows) => `xref\n0 1\n${rows[0]}1 ${rows.length - 1}\n${rows.slice(1).join("")}`;
  assert.equal(gone(pdfOf([other, FACTS], { info: "/Info 2 0 R", table: runs })).split("/CreationDate").length, 2);
  // A title that holds an entry's name keeps it.
  const title = pdfOf([`<</Title (/ModDate ${DATE.replace(/[()]/g, "\\$&")})/ModDate ${DATE}>>`]);
  assert.equal(gone(title), title.replace(`/ModDate ${DATE}>>`, `${spaces(`/ModDate ${DATE}`)}>>`));
});

test("a PDF whose facts are not found or not in plain text stays as it is, and none is an error", () => {
  const others = [
    "", "%PDF-1.4\n", "startxref\n9\n%%EOF", "startxref\n99999999999999999999\n%%EOF",
    pdfOf([FACTS], { info: "" }),
    pdfOf([FACTS], { info: "/Info 7 0 R" }),
    pdfOf([FACTS], { info: "/Info 0 0 R" }),
    pdfOf([FACTS], { end: "9\n%%EOF" }),
    pdfOf([FACTS], { end: "" }),
    pdfOf([FACTS], { table: () => "1 0 obj <</Type /XRef>>\n" }),
    pdfOf([FACTS, "<<>>"], { info: "/Info 2 0 R" }),
    pdfOf([FACTS, FACTS], { table: (rows) => `xref\n0 2\n${rows[0]}${rows[2]}` }),
    pdfOf([FACTS.replace("/Producer (Skia/PDF m155)", "/Producer 9 0 R")]),
    pdfOf([FACTS.replace("/Producer (Skia/PDF m155)", "/Producer (Skia (PDF) m155)")]),
    pdfOf([FACTS.replace(/>>$/, "")]),
  ];
  for (const text of others) assert.equal(gone(text), text, text.slice(0, 200));
});

// A page of 100 by 200 with this drawing on it, and a stream as Chrome writes one.
const page = (contents, box = "0 0 100 200") => `<</Type /Page\n/MediaBox [${box}]\n/Contents ${contents} 0 R>>`;
const stream = (drawing) => {
  const packed = zlib.deflateSync(drawing).toString("latin1");
  return `<</Filter /FlateDecode\n/Length ${packed.length}>> stream\n${packed}\nendstream`;
};
const CATALOG = "<</Type /Catalog\n/Pages 3 0 R>>";

test("the heights of letters are told of each page, in the order of the pages, through all that moves them", () => {
  const first = [
    "1 0 0 -1 0 200 cm", "q", "2 0 0 2 0 10 cm", "BT", "/F4 12 Tf", "1 0 0 -1 5 20 Tm", "<0029> Tj", "7.5 0 Td <004C> Tj",
    "0 -3 Td <0051> Tj", "ET", "Q", "BT", "1 0 0 -1 5 90.5 Tm", "<0029> Tj", "ET", "",
  ].join("\n");
  const file = pdfOf([
    FACTS, CATALOG, "<</Type /Pages\n/Kids [4 0 R 5 0 R]\n/Count 3>>",
    "<</Type /Pages\n/Kids [6 0 R 7 0 R]\n/Count 2>>", page(8), page(9), page(10),
    stream("BT 1 0 0 1 0 150 Tm <01> Tj ET"), stream(first), stream("0 0 100 200 re f"),
  ]);
  assert.deepEqual(linesOn(Buffer.from(file, "latin1")), [[50, 56, 90.5], [], [50]]);
});

test("a PDF that is written another way tells no heights, and none is an error", () => {
  const pages = (kid, ...more) => pdfOf([FACTS, CATALOG, `<</Type /Pages\n/Kids [${kid}]>>`, ...more]);
  const others = [
    "", pdfOf([FACTS]), pdfOf([FACTS, "<</Type /Catalog>>"]), pages("9 0 R"), pages("3 0 R"),
    pages("4 0 R", "<</Type /Page\n/MediaBox [0 0 100 200]>>"),
    pages("4 0 R", page(5)),
    pages("4 0 R", page(5, "0 0 a b"), stream("q Q")),
    pages("4 0 R", page(5), "<</Length 3>> stream\nq Q\nendstream"),
    pages("4 0 R", page(5), stream("q Q").replace(/stream\n[^]{4}/, "stream\nnone")),
  ];
  for (const text of others) assert.equal(linesOn(Buffer.from(text, "latin1")), null, text.slice(0, 300));
});

// What a real font's words are in a real PDF is held by draw-pdf-fonts.test.js.
test("a font in the PDF is emptied at its place, one that says nothing stays as it is, and one that cannot be read ends the run", () => {
  const flate = "/Filter /FlateDecode\n";
  const holding = (bytes, { filter = flate, packed = zlib.deflateSync(bytes, { level: 1 }), key = "FontFile2" } = {}) => pdfOf([
    FACTS, CATALOG, `<</Type /FontDescriptor\n/${key} 4 0 R>>`,
    `<<${filter}/Length1 ${bytes.length}\n/Length ${packed.length}>> stream\n${packed.toString("latin1")}\nendstream`, "<<>>",
  ]);
  const emptied = (text) => withoutFontWords(Buffer.from(text, "latin1")).toString("latin1");
  const named = truetype({ 0: "licensed to Brackwater", 1: "Planted" });
  const text = holding(named);
  const got = emptied(text);
  assert.equal(got.length, text.length);
  const length = Number(/\/Length (\d+) *>>/.exec(got)[1]);
  const from = got.indexOf("stream\n") + 7;
  const font = zlib.inflateSync(Buffer.from(got.slice(from, from + length), "latin1"));
  assert.deepEqual([font.length, font.includes("Brackwater"), font.includes("Planted")], [named.length, false, true]);
  assert.match(got.slice(from + length), /^\nendstream\nendobj *\n5 0 obj\n/);
  assert.equal(emptied(got), got);
  assert.equal(emptied(pdfOf([FACTS, CATALOG])), pdfOf([FACTS, CATALOG]));
  const plain = holding(named, { filter: "", packed: named });
  assert.ok(plain.includes("Brackwater") && !emptied(plain).includes("Brackwater"));
  for (const other of [
    "no PDF", holding(named, { filter: "/Filter /LZWDecode\n" }), holding(Buffer.from("a font of another kind, long enough")),
    holding(opentype({ 1: "Planted" }, { notice: "", copyright: "", family: "" }), { key: "FontFile3" }),
  ]) assert.throws(() => emptied(other), /^Error: a font of the PDF could not be read, so what it says of whoever bought it/);
});
