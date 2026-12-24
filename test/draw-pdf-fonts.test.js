"use strict";

// What the fonts in a PDF say of whoever bought them (lib/fontnames.js): nothing, whatever
// kind of file they came in, while the words of the slides, the pages and the names of the
// fonts stay as they were.

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { LIB, WITHOUT_CHROME } = require("./helpers");
const { emptyFont } = require(path.join(LIB, "fontnames"));
const { truetype, opentype, woff, woff2, collection, namesOf, tablesOf } = require("./fonts-made");
const { HOPLA, chrome: browser, close, drawPdf, inter, jobOf, objectsOf, open, slidesDrawn, textOfPdf } = require("./draw-helpers");

const chrome = { skip: WITHOUT_CHROME };
test.before(() => (WITHOUT_CHROME ? null : open()));
test.after(close);

const BUYER = "licensed-to-brackwater-6604";
const NAMES = {
  0: `Copyright, ${BUYER}`, 1: "Planted Sans", 2: "Bold", 3: `4.0;${BUYER};PlantedSans-Bold`, 4: "Planted Sans Bold",
  5: `Version 4.0, ${BUYER}`, 6: "PlantedSans-Bold", 7: BUYER, 8: BUYER, 9: BUYER, 10: BUYER, 11: BUYER, 13: `This copy is ${BUYER}`,
  14: BUYER, 16: "Planted", 17: "Bold", 256: BUYER,
};
const WORDS = { notice: `Notice, ${BUYER}`, copyright: `Copyright, ${BUYER}`, family: "Planted Boxes" };
const buyerIn = (bytes) => {
  const text = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes, "latin1");
  return [Buffer.from(BUYER), Buffer.from(BUYER, "utf16le"), Buffer.from(BUYER, "utf16le").swap16()].some((one) => text.includes(one));
};

const OUTLINE = "# Water finds a way\n\n# text: Look here first\nA pipe that drips is heard at night.\n";
async function printed(bytes, mime, format) {
  const face = { ...inter("Planted"), file: `source/fonts/planted.${format}`, bytes, mime, format };
  const fonts = {
    ...HOPLA.fonts, title: { family: "Planted", weight: 700 }, body: { family: "Planted", weight: 400, strong: 700 }, faces: [face],
  };
  const job = jobOf(OUTLINE, { brand: { fonts } });
  const drawn = await slidesDrawn(job);
  assert.deepEqual(drawn.faults, []);
  await drawPdf(browser(), job, drawn);
  return { drawn, pdf: job.run.made.get("carousel.pdf") };
}

for (const [kind, bytes, mime, format] of [
  ["TTF", truetype(NAMES), "font/ttf", "truetype"],
  ["OTF, of CFF outlines", opentype(NAMES, WORDS), "font/otf", "opentype"],
  ["WOFF", woff(truetype(NAMES)), "font/woff", "woff"],
  ["WOFF of CFF outlines", woff(opentype(NAMES, WORDS)), "font/woff", "woff"],
  ["WOFF2", woff2(truetype(NAMES)), "font/woff2", "woff2"],
  ["collection", collection(truetype(NAMES)), "font/collection", "collection"],
]) {
  test(`a font that names its buyer, given as ${kind}, names nobody in the PDF, which is the same otherwise`, chrome, async () => {
    const { drawn, pdf } = await printed(bytes, mime, format);
    const all = [...objectsOf(pdf).values()];
    assert.ok(!buyerIn(pdf));
    assert.ok(all.filter(({ stream }) => stream).length > 3);
    for (const { body, stream } of all) assert.ok(!buyerIn(stream) && !buyerIn(body), body.slice(0, 200));
    // The font is in it, by its name. The letters of one with CFF outlines are shapes there.
    const said = all.map(({ body }) => body).join("\n");
    const shapes = kind.includes("CFF");
    assert.match(said, /\/FontName \/[A-Z]{6}\+PlantedSans-Bold/);
    assert.equal(/\/FontFile[23]? \d+ 0 R/.test(said), !shapes);
    if (!shapes) {
      const words = drawn.finished.slides.map(({ lines }) => lines.map(({ text }) => text).join("").replace(/\s/g, ""));
      assert.deepEqual(textOfPdf(pdf), words);
    }
    assert.ok((await printed(bytes, mime, format)).pdf.equals(pdf));
    assert.ok(!buyerIn(JSON.stringify(drawn.look)));
  });
}

test("the names that go are empty and the others whole, in tables of any form, and none makes it fail", () => {
  const font = Buffer.from(truetype(NAMES));
  emptyFont(font);
  const { name } = tablesOf(font);
  const wanted = namesOf(Object.fromEntries(Object.entries(NAMES).filter(([id]) => ["1", "2", "4", "6", "16", "17"].includes(id))));
  const texts = (table) => Array.from({ length: table.readUInt16BE(2) }, (_, i) => {
    const at = 6 + i * 12;
    const from = table.readUInt16BE(4) + table.readUInt16BE(at + 10);
    return [table.readUInt16BE(at), table.readUInt16BE(at + 6), table.toString("latin1", from, from + table.readUInt16BE(at + 8))];
  });
  assert.deepEqual(texts(name).filter(([, , text]) => text), texts(wanted));
  assert.equal(texts(name).length, Object.keys(NAMES).length * 2);
  // A font with CFF outlines, which no Chrome yet puts into a PDF, is told as one that is not emptied.
  assert.equal(emptyFont(Buffer.from(opentype(NAMES, WORDS))), false);
  // A table cut off, one whose list runs past its end, and noise.
  const whole = truetype(NAMES);
  const at = whole.indexOf(tablesOf(whole).name);
  for (const [place, value] of [[2, 0xffff], [4, 0xffff], [4, 0]]) {
    const odd = Buffer.from(whole);
    odd.writeUInt16BE(value, at + place);
    emptyFont(odd);
    assert.ok(!buyerIn(odd), `${place} ${value}`);
  }
  for (let k = 0; k < 4000; k++) {
    const odd = Buffer.from(whole);
    for (let turn = 0; turn < 3; turn++) odd[(k * 48271 + turn * 7919) % (k % 4 > 1 ? 600 : odd.length)] = (k * 31 + turn * 101) & 255;
    assert.doesNotThrow(() => emptyFont(odd), String(k));
    if (k < odd.length) assert.doesNotThrow(() => emptyFont(Buffer.from(odd.subarray(0, k))));
  }
});
