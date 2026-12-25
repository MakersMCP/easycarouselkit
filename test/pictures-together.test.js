"use strict";

// lib/pictures.js: what the pictures of one carousel may hold together, and the time one
// may take. Whatever each of them is, a run at these bounds has to end in the memory and
// the time a small computer has.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { dir, LIB, WITHOUT_CHROME } = require("./helpers");
const { within } = require("./chrome-helpers");
const { folder, svg, png, brandFolder } = require("./kits");
const { launch } = require(path.join(LIB, "chrome"));
const { readBrand } = require(path.join(LIB, "brand"));
const { digest } = require(path.join(LIB, "files"));
const {
  SVG_MOST, TOGETHER_MOST, SVG_TOGETHER_MOST, SVG_PARTS, SVG_PARTS_TOGETHER, SVG_TIME, PICTURE_TIME, findPictures, preparePictures,
} = require(path.join(LIB, "pictures"));

const chrome = { skip: WITHOUT_CHROME };
const MIB = 1048576;
let browser;
test.before(async () => {
  if (!WITHOUT_CHROME) browser = await launch();
});
test.after(() => browser && browser.close());

const slides = (names) => names.map((name, at) => ({
  number: at + 1, line: at * 10 + 8, kind: "picture", picture: { line: at * 10 + 10, name, alt: "", fill: false }, halves: [],
}));
const find = (names, place, earlier = null) => findPictures(slides(names), { places: { first: place ? [place] : [], last: null }, earlier });
const told = ({ faults }) => faults.map(({ words, slide, line }) => [slide, line, words]);

test("the bounds are what the texts say", () => {
  assert.deepEqual(
    [TOGETHER_MOST, SVG_MOST, SVG_TOGETHER_MOST, SVG_PARTS, SVG_PARTS_TOGETHER, SVG_TIME, PICTURE_TIME],
    [128 * MIB, 8 * MIB, 32 * MIB, 20_000, 100_000, 45_000, 180_000],
  );
});

// ─── bytes ────────────────────────────────────────────────────────────────

// A Chrome that makes of each picture one of so many bytes, and counts the pages it is asked for.
function standIn(sizes) {
  const made = new Map();
  const data = (size) => made.get(size) || made.set(size, Buffer.alloc(size, 7).toString("base64")).get(size);
  const at = { pages: 0 };
  const facts = { type: "png", width: 9, height: 9, edge: "#000000", flat: true, solid: 1, sides: {}, clear: true };
  const openPage = async () => {
    const size = sizes[at.pages++];
    return {
      evaluate: async (asked) => (/^look/.test(asked) || size === null ? { ...facts, refused: size === null } : { ...facts, data: data(size), own: { width: 9, height: 9 } }),
      close: async () => {},
    };
  };
  return { openPage, at };
}
const some = (count) => Object.fromEntries(Array.from({ length: count }, (_, at) => [`p${at + 1}.png`, png(2, 2, [at, 0, 0, 0])]));

test("pictures that hold more than 128 MiB together end the making ready at the one that takes them past it, with how far it came and what helps", async () => {
  const files = some(10);
  const names = Object.keys(files);
  const at = (sizes) => standIn([...sizes, ...names.map(() => MIB)]);
  // At the bound to the last byte they are taken.
  const five = await preparePictures(at([48 * MIB, 48 * MIB, 30 * MIB]), find(names.slice(0, 5), folder(files)), null);
  assert.deepEqual([told(five), five.keep.reduce((sum, one) => sum + one.bytes.length, 0)], [[], TOGETHER_MOST]);

  const chrome = at([20 * MIB, 60 * MIB, 40 * MIB, 8 * MIB + 1]);
  const got = await preparePictures(chrome, find(names, folder(files)), null);
  assert.deepEqual(told(got), [[
    4, 40,
    "the pictures are too large together: made ready for the slides, the first 4 of 10 hold 128.1 MiB, and one carousel may hold 128 MiB. " +
      "The largest is p2.png with 60 MiB. Give photos as JPEG, smaller pictures, or fewer of them",
  ]]);
  assert.equal(chrome.at.pages, 4, "nothing after it is opened");
  assert.deepEqual([...got.pictures].map(([, one]) => Boolean(one)), [true, true, true, ...Array(7).fill(false)]);
  assert.equal([...got.pictures.values()].filter((one) => one === null).length, 7);
});

test("each picture counts once, whatever it is named, one that is refused for nothing, and those of an earlier carousel as the others", async () => {
  const place = folder({ "a.png": png(2, 2), "b.png": png(3, 3), "c.png": png(4, 4) });
  const twice = await preparePictures(standIn([64 * MIB, null, 64 * MIB]), find(["a.png", "./a.png", "b.png", "c.png"], place), null);
  assert.deepEqual(told(twice).map(([, , words]) => words), ["b.png is cut off or no picture Chrome can draw; give it as JPEG or PNG"]);

  const bytes = Buffer.concat([png(5, 5), Buffer.alloc(40 * MIB, 1)]);
  const old = folder({ "source/pictures/old.png": bytes });
  const earlier = { pictures: [{
    named: "old.png", file: path.join(old, "source/pictures/old.png"), type: "png", bytes: bytes.length, sha256: digest(bytes), own: { sha256: "", width: 5, height: 5 },
  }] };
  const got = await preparePictures(standIn([0, 50 * MIB, 50 * MIB]), find(["old.png", "a.png", "b.png"], place, earlier), null);
  assert.match(told(got)[0][2], /made ready for the slides, all 3 hold 140\.1 MiB, and .* The largest is a\.png with 50 MiB\./);

  // One file that fills its slide under one name and not under the other lies twice in source/.
  const both = slides(["a.png", "./a.png"]);
  both[1].picture.fill = true;
  const sides = findPictures(both, { places: { first: [place], last: null } });
  assert.match(told(await preparePictures(standIn([64 * MIB, 64 * MIB + 1]), sides, null))[0][2], /, all 2 hold 128\.1 MiB, and /);
});

test("the .svg files hold at most 32 MiB together, told before Chrome starts; other pictures count for nothing there, and neither does a logo", () => {
  const names = ["one", "two", "three", "four", "five", "six"].map((name) => `${name}.svg`);
  const sized = (sizes) => {
    const place = folder({ ...Object.fromEntries(names.map((name) => [name, svg()])), "photo.png": png(4, 4) });
    sizes.forEach((size, at) => fs.truncateSync(path.join(place, names[at]), size));
    return place;
  };
  const place = sized([4 * MIB, 8 * MIB, 8 * MIB, 8 * MIB, 4 * MIB, 4000]);
  assert.deepEqual(told(find([...names.slice(0, 5), "./one.svg", "photo.png"], place)), []);
  assert.deepEqual(told(find([...names, "photo.png"], place)), [[
    6, 60, "the .svg pictures are too large together: they hold 32.1 MiB, and those of one carousel may hold 32 MiB. The largest is two.svg with 8 MiB; export it as PNG",
  ]]);
  const over = told(find(names, sized([4 * MIB, 6 * MIB, 8 * MIB, 8 * MIB, 8 * MIB, 8 * MIB])));
  assert.deepEqual([over.length, over[0][0]], [1, 5], "on the slide that takes them past it");
  assert.match(over[0][2], /: they hold 42 MiB, .* The largest is three\.svg with 8 MiB; /);
});

// ─── parts ────────────────────────────────────────────────────────────────

const copies = (count) => svg(`<defs><path id="a" d="M0 0h1v1z"/></defs>${'<use href="#a"/>'.repeat(count)}`);
const inside = (text) => `<image href="data:image/svg+xml;base64,${Buffer.from(text).toString("base64")}" width="60" height="20"/>`;

test("the .svg files come to at most 100,000 parts together, with their copies and what is in an .svg inside them", chrome, async () => {
  // 3 + 2 for each copy.
  const names = ["one.svg", "two.svg", "three.svg", "four.svg", "five.svg", "six.svg"];
  const files = Object.fromEntries(names.map((name, at) => [name, copies(at === 1 ? 9_990 : 8_990)]));
  const got = await preparePictures(browser, find(names, folder(files)), null);
  assert.deepEqual(told(got), [[
    6, 60,
    "the .svg pictures have too many parts together: up to this one they come to 109,898 once all their copies (use) are drawn, and those of one carousel may have 100,000. " +
      "The most has two.svg, 19,983; export it as PNG",
  ]]);
  assert.deepEqual([...got.pictures.values()].map(Boolean), [true, true, true, true, true, false]);
  assert.deepEqual(told(await preparePictures(browser, find(names.slice(0, 5), folder(files)), null)), []);

  // One .svg of a few KB that holds others: each copy of them is drawn.
  const nest = svg(`<defs><g id="g">${inside(copies(5_990))}</g></defs>${'<use href="#g"/>'.repeat(9)}`);
  assert.ok(nest.length < 200_000);
  const one = await preparePictures(browser, find(["nest.svg", "one.svg"], folder({ "nest.svg": nest, "one.svg": svg() })), null);
  // It is too much alone, and is not told as one of several.
  assert.match(
    told(one)[0][2],
    /^nest\.svg comes to 119,\d{3} parts once all its copies \(use\) are drawn, and the \.svg pictures of one carousel may have 100,000 together; export it as PNG$/,
  );
  assert.equal([...one.pictures.values()].every((each) => each === null), true, "and nothing after it is opened");
});

test("an .svg inside counts wherever Chrome draws it from: beside a second address of its element, in a style attribute, and once for each element a style sheet gives it to", chrome, async () => {
  const [large, little] = [copies(5_990), svg()].map((text) => `data:image/svg+xml;base64,${Buffer.from(text).toString("base64")}`);
  const nine = (inner) => svg(`<defs><g id="g">${inner}</g></defs>${'<use href="#g"/>'.repeat(9)}`);
  const files = {
    "linked.svg": nine(`<image href="${large}" xlink:href="${little}" width="60" height="20"/>`).replace("<svg ", '<svg xmlns:xlink="http://www.w3.org/1999/xlink" '),
    "styled.svg": nine(`<rect width="60" height="20" style="mask-image:url(${large}),url(${little})"/>`),
    // Written as itself, with the signs a style sheet's own text has to mark.
    "sheet.svg": svg(`<style>@media all{.m{mask-image:url('data:image/svg+xml,${copies(5_990).replace(/#/g, "%23").replace(/</g, "%3c")}')}}</style>${'<rect class="m" width="60" height="20"/>'.repeat(9)}`),
  };
  for (const name of Object.keys(files)) {
    const got = await preparePictures(browser, find([name], folder(files)), null);
    assert.match((told(got)[0] || [])[2] || "", /comes? to 1(?:07|19),\d{3} /, name);
  }
  // Some programs write an address twice, for old readers as well: it is one picture.
  const twice = svg(`<defs><g id="g"><image href="${large}" xlink:href="${large}" width="60" height="20"/></g></defs>${'<use href="#g"/>'.repeat(5)}`)
    .replace("<svg ", '<svg xmlns:xlink="http://www.w3.org/1999/xlink" ');
  assert.deepEqual(told(await preparePictures(browser, find(["twice.svg"], folder({ "twice.svg": twice })), null)), []);
  // One that a sheet gives to nothing is drawn nowhere.
  const none = svg(`<style>.no{mask-image:url(${large})}</style>${'<rect width="60" height="20"/>'.repeat(20)}`);
  assert.deepEqual(told(await preparePictures(browser, find(["none.svg"], folder({ "none.svg": none })), null)), []);
});

test("a logo is on every slide, so what is in an .svg inside it counts to its 20,000 parts too", chrome, async () => {
  const mark = (times) => svg(`<defs><g id="g">${inside(copies(5_990))}</g></defs>${'<use href="#g"/>'.repeat(times)}`);
  const own = folder({ "mark.svg": mark(2), "small.svg": svg(inside(copies(5_990))) });
  const ready = async (file) => preparePictures(
    browser, { files: new Map() }, await readBrand({ brand: null, fonts: null, logo: path.join(own, file), given: {}, earlier: null }),
  );
  assert.deepEqual(
    (await ready("mark.svg")).faults.map(({ words }) => words),
    ["The logo mark.svg comes to more than 20,000 parts once all its copies (use) are drawn; export it as PNG"],
  );
  assert.deepEqual((await ready("small.svg")).faults, []);
});

// ─── time ─────────────────────────────────────────────────────────────────

// Lines in dashes: some seconds of drawing in a few hundred KB.
const slow = (lines = 6000, curves = 12) => {
  let seed = 3;
  const next = (most) => ((seed = (seed * 48271) % 2147483647) % most);
  const curve = () => `M${next(60)} ${next(20)}${Array.from({ length: curves }, () => `c${next(60)} ${next(20)} ${-next(60)} ${-next(20)} ${next(9)} ${next(9)}`).join("")}`;
  return svg(Array.from({ length: lines }, () => `<path fill="none" stroke="#111" stroke-width=".05" stroke-dasharray=".02 .02" d="${curve()}"/>`).join(""));
};

test("a picture that takes too long is named with what helps, the machine is not blamed, and the run ends there at once", chrome, async () => {
  const place = folder({ "a.svg": svg(), "d.svg": slow(), "x.png": png(3000, 3000), "none.svg": svg(undefined, "") });
  const ends = async (names, times, brand = null) => {
    const began = Date.now();
    let err;
    await assert.rejects(preparePictures(browser, find(names, place), brand, { times }), (each) => Boolean((err = each)));
    assert.ok(Date.now() - began < 30_000);
    return err.faults && told(err);
  };
  assert.deepEqual(await ends(["a.svg", "d.svg", "x.png"], { svg: 700, picture: 60_000 }), [[2, 20, "d.svg takes too long to draw; export it as PNG"]]);
  // What was found before is told with it, and nothing after it is opened.
  assert.deepEqual(await ends(["none.svg", "x.png", "d.svg"], { svg: 700, picture: 5 }), [
    [1, 10, "none.svg says no size; give its first tag a viewBox, or a width and a height"], [2, 20, "x.png takes too long to open; give a smaller one"],
  ]);
});

// A Chrome whose pages answer nothing, and are not even closed.
const silent = (asked) => ({ openPage: async () => ({ evaluate: (script, most) => asked.push(most) && new Promise(() => {}), close: () => new Promise(() => {}) }) });
test("an .svg has 45 s and any other picture 180, and a page that does not close holds nothing up", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const turn = () => new Promise((resolve) => setImmediate(resolve));
  const place = folder({ "a.svg": svg(), "x.png": png(3, 3) });
  for (const [name, time, words] of [["a.svg", 45_000, "draw; export it as PNG"], ["x.png", 180_000, "open; give a smaller one"]]) {
    let said = "";
    const asked = [];
    const run = preparePictures(silent(asked), find([name], place), null).catch((err) => (said = err.message));
    await turn();
    assert.ok(asked.length === 1 && asked[0] > time, "Chrome's own bound, whose words name no picture, comes later");
    t.mock.timers.tick(time - 1);
    await turn();
    assert.equal(said, "");
    t.mock.timers.tick(1);
    await turn();
    assert.equal(said, `slide 1 (picture, line 10): ${name} takes too long to ${words}`);
    await run;
  }
});

test("a picture that was ready in time leaves no clock running, which would hold the run's process", async () => {
  const clocks = () => process.getActiveResourcesInfo().filter((one) => one === "Timeout").length;
  const before = clocks();
  await preparePictures(standIn([1, 1]), find(["a.png", "b.png"], folder({ "a.png": png(2, 2), "b.png": png(3, 3) })), null);
  assert.equal(clocks(), before);
});

const PROC = { skip: WITHOUT_CHROME || (process.platform !== "linux" && "reads /proc") };
test("the Chrome that is still busy with such a picture is ended with the run, and nothing of it stays", PROC, async () => {
  const tmp = path.join(dir, "busy");
  fs.mkdirSync(tmp, { mode: 0o700 });
  const running = () => fs.readdirSync("/proc").filter((pid) => {
    try {
      return /^\d+$/.test(pid) && fs.readFileSync(`/proc/${pid}/cmdline`, "latin1").includes(tmp);
    } catch {
      return false;
    }
  });
  await within({ TMPDIR: tmp }, async () => {
    const other = await launch();
    try {
      const long = folder({ "d.svg": slow(18_000) });
      const found = find(["d.svg"], long);
      assert.deepEqual(told(found), []);
      await assert.rejects(preparePictures(other, found, null, { times: { svg: 500, picture: 500 } }), /takes too long to draw/);
      assert.ok(running().length > 1);
    } finally {
      const began = Date.now();
      await other.close();
      assert.ok(Date.now() - began < 20_000);
    }
  });
  // The system takes a moment to let go of a process that was ended while it drew.
  for (let n = 0; n < 100 && running().length; n++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual([running(), fs.readdirSync(tmp)], [[], []]);
});

test("a logo that takes too long is named too, one given by hand and one of a brand's folder", chrome, async () => {
  const own = folder({ "mark.svg": slow() });
  const logoOf = (given) => readBrand({ brand: null, fonts: null, logo: null, given: {}, earlier: null, ...given });
  const ends = async (brand) => {
    let err;
    await assert.rejects(preparePictures(browser, { files: new Map() }, brand, { times: { svg: 700, picture: 60_000 } }), (each) => Boolean((err = each)));
    return err.message;
  };
  assert.equal(await ends(await logoOf({ logo: path.join(own, "mark.svg") })), "The logo mark.svg takes too long to draw; export it as PNG");
  assert.equal(
    await ends(await logoOf({ brand: brandFolder({}, { "logo-01.svg": slow() }) })),
    "The brand's logo logo-01.svg takes too long to draw; give another file as logo, such as a PNG of it",
  );
});
