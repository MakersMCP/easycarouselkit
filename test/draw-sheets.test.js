"use strict";

// The sheets: the slides small, with their numbers, for whoever cannot open them all.

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { LIB, WITHOUT_CHROME } = require("./helpers");
const { png } = require("./kits");
const { SHEET, sheetOf } = require(path.join(LIB, "draw"));
const { measure } = require(path.join(LIB, "picturefile"));
const { chrome: browser, close, drawSheets, jobOf, open } = require("./draw-helpers");

const chrome = { skip: WITHOUT_CHROME };
test.before(() => (WITHOUT_CHROME ? null : open()));
test.after(close);

// A run whose slides are drawn already: `bytes(number)` is the picture of each.
async function sheets(many, shape, bytes) {
  const job = jobOf("# One\n", { shape });
  const slides = Array.from({ length: many }, (_, at) => ({ number: at + 1, file: `${String(at + 1).padStart(2, "0")}.png` }));
  for (const { number, file } of slides) job.run.write(file, bytes(number));
  const made = await drawSheets(browser(), job, { slides });
  return made.map((one) => ({ ...one, ...measure(job.run.made.get(one.file), "jpeg") }));
}
const flat = () => png(108, 135);

test("twelve slides fill a sheet, eight at 9:16, and each sheet is no larger than an assistant takes", chrome, async () => {
  const names = async (...given) => (await sheets(...given)).map(({ file }) => file);
  assert.deepEqual(await names(12, "4:5", flat), ["sheet.jpg"]);
  assert.deepEqual(await names(13, "4:5", flat), ["sheet.jpg", "sheet-2.jpg"]);
  assert.deepEqual(await names(35, "1:1", flat), ["sheet.jpg", "sheet-2.jpg", "sheet-3.jpg"]);
  assert.deepEqual(await names(17, "9:16", flat), ["sheet.jpg", "sheet-2.jpg", "sheet-3.jpg"]);
});

test("slides full of detail make a sheet of less quality, then a smaller one, and never a heavier one", chrome, async () => {
  // Noise, which no picture format makes small.
  let seed = 7;
  const next = () => (seed = (seed * 48271) % 2147483647) % 256;
  const noise = png(540, 675, () => [next(), next(), next(), 255]);
  const [sheet] = await sheets(12, "4:5", () => noise);
  assert.ok(sheet.bytes <= SHEET.bytes, `${sheet.bytes} bytes`);
  assert.ok(sheet.width < 1000, `${sheet.width} px wide`);
  const [plain] = await sheets(12, "4:5", flat);
  assert.ok(Math.max(plain.width, plain.height) > 1240);
});

test("a sheet of any number of slides stays within its side and has four in a row", () => {
  for (const [width, height] of [
    [1080, 1350],
    [1080, 1080],
    [1080, 1920],
  ]) {
    for (let many = 1; many <= 12; many++) {
      const one = sheetOf(many, { width, height });
      assert.ok(one.width <= SHEET.side && one.height <= SHEET.side, `${many} of ${width} x ${height}: ${one.width} x ${one.height}`);
      assert.equal(one.across, Math.min(4, many));
      assert.ok(Math.abs(one.high / one.wide - height / width) < 0.01);
    }
  }
});
