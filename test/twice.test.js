"use strict";

// Whole runs. One made twice: whoever keeps a carousel in a repository, or gets a change of it,
// sees in what differs what was changed, and never the hour it was made at. And one of an
// outline's file, which has a folder nobody spoke of.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { dir, WITHOUT_CHROME, withParams } = require("./helpers");
const { brandFolder, folder, png } = require("./kits");

const OUTLINE = "# Find the leak\n\n# It sits under the sink\n![Our tap](tap.png)\n\n# Look here first\n1. Under the sink\n2. Behind the washer\n\n# Ask us\n";

// Every file of a folder by its name, with its bytes; `own`, the folder's name, taken out of the
// one text that has it, in the call for a change.
function filesOf(own) {
  const at = path.join(dir, own);
  const names = fs.readdirSync(at, { recursive: true }).map(String).filter((name) => fs.statSync(path.join(at, name)).isFile());
  return Object.fromEntries(names.sort().map((name) => {
    const bytes = fs.readFileSync(path.join(at, name));
    return [name, name === "CAROUSEL.md" ? Buffer.from(bytes.toString().replaceAll(own, "")) : bytes];
  }));
}

test("the same call made twice, more than a second apart, writes the same files byte for byte", { skip: WITHOUT_CHROME }, () => {
  const call = { outline: OUTLINE, brand: brandFolder(), pictures: folder({ "tap.png": png(600, 400) }), for: ["linkedin", "tiktok"] };
  const began = Date.now();
  const [first, second] = ["slides-a", "slides-b"].map((out) => {
    const made = withParams({ ...call, out });
    assert.equal(made.status, 0, made.stderr);
    return filesOf(out);
  });
  // The hour stands in a PDF by the second.
  assert.ok(Date.now() - began > 1000);
  assert.deepEqual(Object.keys(second), Object.keys(first));
  for (const name of ["04.png", "jpg/04.jpg", "carousel.pdf", "sheet.jpg", "carousel.json", "CAROUSEL.md"]) assert.ok(first[path.normalize(name)], name);
  assert.deepEqual(Object.keys(first).filter((name) => !first[name].equals(second[name])), []);
});

// Each run of an outline's file said "Pictures were given", of the folder that file lies in.
test("of the folder an outline's file lies in nothing is said, as nobody gave it; of one that was given it is", { skip: WITHOUT_CHROME }, () => {
  const at = folder({ "slides.md": "# Find the leak\n\n# Ask us\n", "tap.png": png(600, 400) });
  const about = (more, out) => {
    const made = withParams({ outline: path.join(at, "slides.md"), pdf: "none", json: true, out, ...more });
    assert.equal(made.status, 0, made.stderr);
    return JSON.parse(made.stdout).notes.filter((one) => one.about === "picture").map((one) => one.words);
  };
  assert.deepEqual(about({}, "slides-c"), []);
  assert.deepEqual(about({ pictures: at }, "slides-d"), ["Pictures were given, and the outline names none; write ![what it shows](file.png) where one goes."]);
});
