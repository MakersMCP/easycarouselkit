"use strict";

// The PDF of the slides, both ways, and the count of its pages.

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { LIB, WITHOUT_CHROME } = require("./helpers");
const { pageCounter } = require(path.join(LIB, "draw"));
const { linesOn } = require(path.join(LIB, "pdf"));
const { chrome: browser, close, drawPdf, jobOf, kitLook, objectsOf, open, slidesDrawn, textOfPdf } = require("./draw-helpers");
const PICTURES = require("./fixtures/pictures.json");

const chrome = { skip: WITHOUT_CHROME };
test.before(() => (WITHOUT_CHROME ? null : open()));
test.after(close);

const OUTLINE =
  "# Water finds a way\n\n# text: Donau\u00addampf\u00adschifffahrts\u00adgesellschafts\u00adkapitän\n" +
  "A pipe that drips is heard at night.\n\n" +
  '# picture: Our workshop\n![A wall of "tools"](wall.jpg)\n\n# list: Two rules\n1. Look first\n2. Then cut\n';
// The photo carries a phone number in its EXIF, as a real one may carry a place.
const photo = () => {
  const bytes = Buffer.from(PICTURES["turned.jpg"], "base64");
  const one = {
    named: "wall.jpg",
    file: "source/wall.jpg",
    type: "jpeg",
    mime: "image/jpeg",
    bytes,
    width: 40,
    height: 20,
    own: { width: 40, height: 20 },
  };
  return {
    ...one,
    edge: "#808080",
    flat: true,
    clear: false,
    sides: { top: "#808080", right: "#808080", bottom: "#808080", left: "#808080" },
  };
};
const job = (options) => jobOf(OUTLINE, { pictures: [["wall.jpg", photo()]], ...options });
async function printed(one, look) {
  const drawn = await slidesDrawn(one, look);
  assert.deepEqual(drawn.faults, []);
  const got = await drawPdf(browser(), one, drawn);
  return { drawn, got, pdf: one.run.made.get("carousel.pdf") };
}
const boxes = (pdf) => [...pdf.toString("latin1").matchAll(/\/MediaBox \[([^\]]+)\]/g)].map(([, box]) => box);

test("a PDF of text has a page for each slide, its words in the order they are read, and what a reader aloud needs", chrome, async () => {
  const { got, pdf, drawn } = await printed(job());
  assert.deepEqual([got.file, got.kind, got.pages, got.bytes], ["carousel.pdf", "text", 4, pdf.length]);
  assert.deepEqual(boxes(pdf), Array(4).fill("0 0 1080 1350"));
  const pages = textOfPdf(pdf);
  drawn.slides.forEach(({ lines }, at) => {
    const numbers = at === 3 ? /[12]/g : /$^/g;
    assert.equal(
      pages[at].replace(numbers, ""),
      lines
        .map(({ text }) => text)
        .join("")
        .replace(/\s/g, ""),
      `page ${at + 1}`,
    );
  });
  // A hyphen is written only where the word is broken, which rests on how wide the font is.
  assert.match(pages[1], /^(?=.*-)Donaudampf-?schifffahrts-?gesellschafts-?kapitänApipethatdripsisheardatnight\.$/);
  const all = [...objectsOf(pdf).values()].map(({ body }) => body).join("\n");
  assert.match(all, /\/Lang \(en\)/);
  assert.match(all, /\/Title \(Water finds a way\)/);
  assert.match(all, /\/Alt \(A wall of "tools"\)/);
  // In its own colors on one slide and in one ink on another, it is told on each.
  assert.deepEqual([...new Set(drawn.finished.slides.map(({ section }) => /<(img|i) class="mark/.exec(section)[1]))].sort(), ["i", "img"]);
  assert.equal(all.match(/\/Alt \(Hopla\)/g).length, 4);
});

test("nothing of a photo but its picture is in the PDF", chrome, async () => {
  const { pdf } = await printed(job());
  assert.ok(photo().bytes.includes("SECRETPHONE"), "the photo carries it");
  assert.ok(!pdf.includes("SECRETPHONE"));
  assert.ok(![...objectsOf(pdf).values()].some(({ stream }) => stream.includes("SECRETPHONE")));
});

test("a PDF of pictures has the same pages, twice the pixels and the words as what is told of each picture", chrome, async () => {
  const { got, pdf } = await printed(job({ pdf: "pictures", shape: "1:1" }));
  assert.deepEqual([got.kind, got.pages], ["pictures", 4]);
  assert.deepEqual(boxes(pdf), Array(4).fill("0 0 1080 1080"));
  const bodies = [...objectsOf(pdf).values()].map(({ body }) => body);
  const images = bodies.filter((body) => /\/Subtype \/Image/.test(body) && /\/Width 2160/.test(body) && /\/Height 2160/.test(body));
  assert.equal(images.length, 4);
  assert.equal(images.filter((body) => /DCTDecode/.test(body)).length, 1, "the one with the photo is a JPEG");
  assert.ok(bodies.some((body) => /\/Alt \([^)]*Water finds a way/.test(body)));
  assert.equal(textOfPdf(pdf).join(""), "");
});

test("without a PDF asked for there is none", chrome, async () => {
  const one = job({ pdf: "none" });
  assert.equal(await drawPdf(browser(), one, await slidesDrawn(one)), null);
  assert.ok(!one.run.made.has("carousel.pdf"));
});

test("the same slides print to the same file a second later, which says neither when nor on what system it was made", chrome, async () => {
  for (const kind of ["text", "pictures"]) {
    const { pdf } = await printed(job({ pdf: kind }));
    await new Promise((resolve) => setTimeout(resolve, 1100)); // the dates in a PDF go by seconds
    const { pdf: again } = await printed(job({ pdf: kind }));
    assert.ok(pdf.equals(again), kind);
    const text = pdf.toString("latin1");
    assert.doesNotMatch(text, /\/(?:CreationDate|ModDate|Creator)\b|Chrome\/|Linux|Windows|Macintosh/);
    assert.match(text, /\/Title \(Water finds a way\)/);
    // Every offset of its table still leads to its object.
    const table = /\nxref\n0 (\d+)\n((?:\d{10} \d{5} [nf] ?\r?\n)+)trailer/.exec(text);
    const offsets = table[2].trim().split(/\s*\n/).map((row) => Number(row.slice(0, 10)));
    assert.equal(offsets.length, Number(table[1]));
    offsets.slice(1).forEach((at, i) => assert.ok(text.startsWith(`${i + 1} 0 obj`, at), `object ${i + 1}`));
  }
});

test("lines that stand elsewhere in the PDF than in the pictures stop the run and name the other way", chrome, async () => {
  for (const css of ["@media print{.large{transform:translateX(9px)}}", "@media print{li{display:none}}"]) {
    const look = { ...kitLook, css: kitLook.css + css };
    await assert.rejects(
      printed(job(), look),
      /^Error: Slide \d has other lines in the PDF than in its picture; give pdf as "pictures", which makes/,
      css,
    );
  }
});

// Its last item stands at the very foot of its field. Chrome took such a list apart at the end
// of its page and drew that item 140 px lower, half out of the page, though its section asked
// for no break inside; the page on the screen, which was all that was asked, had it in its place.
const FULL =
  "# list: Five things that slow a parcel down\n- A door with no name on it\n- A bell that nobody hears\n- The wrong floor\n" +
  "- Rain on the label\n- A dog at the gate\n\n# text: Ring twice\nThen wait.\n";

test("every line stands on its page in the PDF where it stands in its picture, the last of a full slide too", chrome, async () => {
  for (const [shape, sign] of [["4:5", null], ["4:5", "@hopla"], ["9:16", "@hopla"]]) {
    const { drawn, pdf } = await printed(jobOf(FULL, { shape, sign }));
    const pages = linesOn(pdf);
    assert.equal(pages.length, 2);
    drawn.finished.slides.forEach(({ lines }, at) => {
      for (const { text, base } of lines) assert.ok(pages[at].some((height) => Math.abs(height - base) < 1), `${shape} ${text}`);
    });
  }
});

test("a line the printer moves, which the page does not tell, stops the run and names the other way", chrome, async () => {
  const css = "section{contain:none!important}li:last-child{break-before:page}";
  const look = { ...kitLook, css: kitLook.css + css };
  await assert.rejects(
    printed(jobOf(FULL), look),
    /^Error: Slide 1 has other lines in the PDF than in its picture; give pdf as "pictures", which makes/,
  );
});

test("pages are counted across the pieces of a stream, wherever it is cut", () => {
  const pdf = Buffer.from(
    "%PDF\n" +
      "<</Type /Page\n/MediaBox [0 0 1080 1350]\n>>\n".repeat(3) +
      "<</Type /Pages /Count 3>><</Type /Page /MediaBox [0 0 1080 1351]>>\n",
  );
  for (let size = 1; size <= pdf.length; size += size < 60 ? 1 : 37) {
    const counted = pageCounter(1080, 1350);
    for (let at = 0; at < pdf.length; at += size) counted.take(pdf.subarray(at, at + size));
    assert.deepEqual([counted.found(), counted.sized()], [4, 3], `pieces of ${size}`);
  }
});
