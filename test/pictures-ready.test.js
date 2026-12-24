"use strict";

// lib/pictures.js, preparePictures(): each picture as Chrome makes it ready. An .svg
// and the logo are in pictures-svg.test.js.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { LIB, WITHOUT_CHROME } = require("./helpers");
const { folder, png } = require("./kits");
const { launch } = require(path.join(LIB, "chrome"));
const { findPictures, preparePictures } = require(path.join(LIB, "pictures"));
const { digest } = require(path.join(LIB, "files"));
const { measure } = require(path.join(LIB, "picturefile"));

const chrome = { skip: WITHOUT_CHROME };
const PICTURES = Object.fromEntries(
  Object.entries(require("./fixtures/pictures.json")).map(([name, text]) => [name, Buffer.from(text, "base64")]),
);
let browser;
let eye;
test.before(async () => {
  if (WITHOUT_CHROME) return;
  browser = await launch();
  eye = await browser.openPage("<!doctype html><title>x</title>", { width: 300, height: 200 });
});
test.after(() => browser && browser.close());

const slides = (names, fill = false) => names.map((name, at) => ({
  number: at + 1, line: at * 10 + 8, kind: "picture", picture: { line: at * 10 + 10, name, alt: "", fill }, halves: [],
}));
async function prepare(files, { fill = false, earlier = null, names = Object.keys(files) } = {}) {
  const found = findPictures(slides(names, fill), { places: { first: [folder(files)], last: null }, earlier });
  assert.deepEqual(found.faults, []);
  return preparePictures(browser, found, null);
}
// The color of a picture at some places of it, each a share of its sides, as "#rrggbb"
// to the nearest 32, with "/0" behind it where it is see-through.
let looked = 0;
async function colorsAt({ bytes, mime }, ...places) {
  const name = `eye-${++looked}`;
  eye.give(name, { bytes, mime });
  return eye.evaluate(
    `(async () => { const b = await createImageBitmap(await (await fetch("${name}")).blob()), c = new OffscreenCanvas(b.width, b.height).getContext("2d"); c.drawImage(b, 0, 0); return ${JSON.stringify(places)}.map(([x, y]) => { const [r, g, u, a] = c.getImageData(Math.floor(x * b.width), Math.floor(y * b.height), 1, 1).data; return a < 128 ? "clear" : [r, g, u].map((v) => Math.min(7, Math.round(v / 32))).join(""); }); })()`,
  );
}
const RED = "611";
const BLUE = "126";

test("a photo is turned as its EXIF says, and nothing of its file but its picture goes on: no place, no maker", chrome, async () => {
  const got = (await prepare({ "turned.jpg": PICTURES["turned.jpg"] })).pictures.get("turned.jpg");
  assert.deepEqual([got.width, got.height, got.own], [32, 48, { sha256: digest(PICTURES["turned.jpg"]), width: 32, height: 48 }]);
  // Red on the left as stored, a quarter turn to the right: red above.
  assert.deepEqual(await colorsAt(got, [0.5, 0.2], [0.5, 0.8]), [RED, BLUE]);
  assert.ok(PICTURES["turned.jpg"].includes("SECRETPHONE") && PICTURES["turned.jpg"].includes("Exif"));
  assert.ok(!got.bytes.includes("SECRETPHONE") && !got.bytes.includes("Exif"));
});

test("every kind goes on as PNG or JPEG in its own colors, a moving one with its first picture, which is said", chrome, async () => {
  const names = Object.keys(PICTURES).filter((name) => !["photo.tif", "turned.jpg", "cmyk.jpg"].includes(name));
  const got = await prepare(Object.fromEntries(names.map((name) => [name, PICTURES[name]])));
  assert.deepEqual(got.faults, []);
  for (const name of names) {
    const one = got.pictures.get(name);
    assert.deepEqual([one.named, one.type, one.mime, one.width, one.height, one.clear], [name, "png", "image/png", 24, 16, false], name);
    assert.deepEqual(await colorsAt(one, [0.2, 0.5], [0.8, 0.5]), [RED, BLUE], name);
    assert.equal(one.moving, name.startsWith("moving"), name);
  }
  assert.deepEqual(
    got.notes.map((one) => [one.about, one.words]),
    [["picture", "moving.gif, moving.png and moving.webp move, and their slides have their first picture."]],
  );
  assert.equal((await prepare({ "a.gif": PICTURES["moving.gif"] })).notes[0].words, "a.gif moves, and its slide has its first picture.");
  // Names of one stem, and of one but for its letters' case, get files of their own.
  assert.deepEqual(
    got.keep.map((one) => one.file),
    [
      "plain.png", "plain-2.png", "lossy.png", "moving.png", "still.png", "moving-2.png", "moving-3.png",
    ].map((name) => `source/pictures/${name}`),
  );
  assert.deepEqual(got.keep.map((one) => one.bytes), names.map((name) => got.pictures.get(name).bytes));
  assert.equal((await prepare({ "a.jpg": PICTURES["cmyk.jpg"] })).faults.length, 0);
});

// Noise as a photo is made of it, many times larger as PNG than as JPEG.
const noise = (width, height, hole = () => false) => {
  let seed = 11;
  return png(
    width, height,
    (x, y) => [0, 0, 0, hole(x, y) ? 0 : 255].map((value, k) => (k === 3 ? value : (seed = (seed * 48271) % 2147483647) & 255)),
  );
};

test("a photo goes on as JPEG, one that is see-through and one that is flat as a screen is as PNG, and only see-through ones say so", chrome, async () => {
  const hole = (x, y) => (x > 20 && x < 40 && y > 20 && y < 40 ? [0, 0, 0, 0] : [200, 30, 30, 255]);
  const got = await prepare(
    {
      "noise.png": noise(400, 300), "hole.png": png(100, 60, hole), "torn.png": noise(400, 300, (x) => x < 200),
      "faint.png": png(100, 60, [200, 30, 30, 251]), "flat.png": png(100, 60, [200, 30, 30, 255]),
    },
  );
  const facts = Object.fromEntries([...got.pictures].map(([name, one]) => [name, [one.type, one.clear, one.flat]]));
  assert.deepEqual(
    [facts["noise.png"][0], facts["hole.png"], facts["faint.png"][1], facts["flat.png"][2]], ["jpeg", ["png", true, true], false, true],
  );
  assert.deepEqual(facts["torn.png"].slice(0, 2), ["png", true]);
  assert.equal(got.pictures.get("noise.png").file, "source/pictures/noise.jpg");
  assert.deepEqual(await colorsAt(got.pictures.get("hole.png"), [0.3, 0.5], [0.8, 0.5]), ["clear", RED]);
});

test("the edge of a picture is told: its mean color, and whether nearly all of it has that color", chrome, async () => {
  const frame = (x, y) => (x > 30 && x < 98 && y > 30 && y < 98 ? [0, 0, 0, 255] : [246, 245, 241, 255]);
  const halves = (x) => (x < 64 ? [0, 0, 0, 255] : [255, 255, 255, 255]);
  // With a tenth of its edge in a gray it is flat still; with a quarter it is not.
  const bar = (most) => (x, y) => (y < 4 && x < most ? [200, 200, 200, 255] : [246, 245, 241, 255]);
  const got = await prepare(
    {
      "frame.png": png(128, 128, frame), "halves.png": png(128, 128, halves), "small.png": png(128, 128, bar(48)),
      "large.png": png(128, 128, bar(128)), "clear.png": png(128, 128, [200, 30, 30, 0]),
    },
  );
  const edges = Object.fromEntries([...got.pictures].map(([name, { edge, flat }]) => [name, [edge, flat]]));
  assert.deepEqual(
    [edges["frame.png"], edges["halves.png"][1], edges["small.png"][1], edges["large.png"][1], edges["clear.png"]],
    [["#f6f5f1", true], false, true, false, ["#ffffff", false]],
  );
});

test("each side of a picture has its color, a see-through one that of the first solid point met from there", chrome, async () => {
  const [red, blue, gray] = [[200, 0, 0, 255], [0, 0, 200, 255], [120, 120, 120, 255]];
  // Red above, blue below, gray in the first eighth of the left.
  const flag = (x, y) => (x < 8 ? gray : y < 32 ? red : blue);
  // A red bar over a blue one in the middle of nothing, and a shadow that is hardly there.
  const mark = (x, y) => (x > 15 && x < 48 && y > 15 && y < 48 ? (y < 32 ? red : blue) : [0, 0, 0, 40]);
  const files = {
    "flag.png": png(64, 64, flag), "mark.png": png(64, 64, mark), "nothing.png": png(64, 64, [9, 9, 9, 0]),
    "flag.svg": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="#c80000" d="M0 0h64v32H0z"/><path fill="#0000c8" d="M0 32h64v32H0z"/></svg>',
  };
  const sides = Object.fromEntries([...(await prepare(files)).pictures].map(([name, one]) => [name, one.sides]));
  assert.deepEqual(sides["flag.png"], { top: "#be0f0f", right: "#640064", bottom: "#0f0fbe", left: "#787878" });
  assert.deepEqual(sides["mark.png"], { top: "#c80000", right: "#640064", bottom: "#0000c8", left: "#640064" });
  assert.deepEqual(sides["nothing.png"], { top: "#ffffff", right: "#ffffff", bottom: "#ffffff", left: "#ffffff" });
  assert.deepEqual([sides["flag.svg"].top, sides["flag.svg"].bottom], ["#c80000", "#0000c8"]);
});

test("a picture is drawn no wider than 2,160 and no higher than 3,840, one that fills its slide with 3,840 on its longer side, and none is made larger", chrome, async () => {
  const wide = png(5000, 100);
  const high = png(60, 5000);
  const files = { "wide.png": wide, "high.png": high, "small.png": png(30, 20) };
  const sizes = async (fill) => [
    ...(await prepare(files, { fill })).pictures.values(),
  ].map(({ width, height, own }) => `${width} x ${height} of ${own.width} x ${own.height}`);
  assert.deepEqual(await sizes(false), ["2160 x 43 of 5000 x 100", "46 x 3840 of 60 x 5000", "30 x 20 of 30 x 20"]);
  assert.deepEqual(await sizes(true), ["3840 x 77 of 5000 x 100", "46 x 3840 of 60 x 5000", "30 x 20 of 30 x 20"]);
  // A line one pixel high does not vanish.
  assert.equal((await prepare({ "thin.png": png(9000, 1) })).pictures.get("thin.png").height, 1);
});

test("one that is cut off is a fault of its slide, all of them in one answer, and the others are made ready", chrome, async () => {
  const whole = noise(200, 150);
  const got = await prepare(
    {
      "a.png": whole.subarray(0, whole.length >> 1), "b.png": png(3, 3), "c.jpg": PICTURES["turned.jpg"].subarray(0, 700),
      "d.avif": PICTURES["plain.avif"].subarray(0, 300),
    },
  );
  assert.deepEqual(
    got.faults,
    [["a.png", 1], ["c.jpg", 3], ["d.avif", 4]].map(([name, slide]) => ({
      words: `${name} is cut off or no picture Chrome can draw; give it as JPEG or PNG`, slide, line: slide * 10, kind: "picture",
    })),
  );
  assert.deepEqual(
    [...got.pictures].map(([name, one]) => [name, one && one.type]), [["a.png", null], ["b.png", "png"], ["c.jpg", null], ["d.avif", null]],
  );
  assert.equal(got.keep.length, 1);
});

test("two names of one file are one file in source/, and the same picture twice gives the same bytes", chrome, async () => {
  const files = { "deep/a b.png": noise(60, 40) };
  const names = ["deep/a b.png", "./deep/a%20b.png"];
  const [one, two] = [await prepare(files, { names }), await prepare(files, { names })];
  assert.deepEqual(
    [one.keep.length, one.keep[0].file, [...one.pictures.keys()], [...one.pictures.values()].map((each) => each.named)],
    [1, "source/pictures/a-b.png", names, names],
  );
  assert.deepEqual(one, two);
});

// A screenshot with round corners was taken for a drawing in lines, and its dark slide became a white one.
test("of a see-through picture it is told how much of it is solid: most of a window with round corners, little of a drawing in lines", chrome, async () => {
  const far = (x, y) => Math.hypot(Math.max(0, 14 - Math.min(x, 127 - x)), Math.max(0, 14 - Math.min(y, 127 - y)));
  const text = (x, y) => x > 20 && x < 100 && y > 40 && y < 52;
  const window = (x, y) => (far(x, y) > 14 ? [0, 0, 0, 0] : text(x, y) ? [220, 220, 220, 255] : [30, 30, 30, 255]);
  // The same with the wide soft edge a Mac draws around a small window, and a sign filled with one color.
  const inside = (x, y) => x >= 32 && x < 96 && y >= 40 && y < 88;
  const shadow = (x, y) => (inside(x, y) ? (y > 50 && y < 60 && x > 40 && x < 80 ? [220, 220, 220, 255] : [30, 30, 30, 255]) : [0, 0, 0, 60]);
  const sign = (x, y) => (Math.hypot(x - 64, y - 64) < 60 ? [30, 30, 30, 255] : [0, 0, 0, 0]);
  const lines = (x, y) => (Math.abs(Math.hypot(x - 64, y - 64) - 50) < 4 ? [30, 30, 30, 255] : [0, 0, 0, 0]);
  const svg = (inside) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${inside}</svg>`;
  const got = await prepare({
    "window.png": png(128, 128, window), "lines.png": png(128, 128, lines), "shadow.png": png(128, 128, shadow), "sign.png": png(128, 128, sign), "photo.png": png(128, 128, [30, 30, 30, 255]),
    "window.svg": svg('<rect width="128" height="128" rx="14"/><rect x="20" y="40" width="80" height="12" fill="#ddd"/>'), "lines.svg": svg('<circle cx="64" cy="64" r="50" fill="none" stroke="#111" stroke-width="8"/>'),
  });
  const told = Object.fromEntries([...got.pictures].map(([name, { clear, solid }]) => [name, [clear, solid > 0.9 ? "most" : solid < 0.3 ? "little" : solid]]));
  assert.deepEqual(told, {
    "window.png": [true, "most"], "lines.png": [true, "little"], "shadow.png": [true, "most"], "sign.png": [true, "little"], "photo.png": [false, "most"], "window.svg": [true, "most"], "lines.svg": [true, "little"],
  });
});

test("a picture of the earlier carousel is taken byte for byte with its own facts, and one that is not that file any more is refused", chrome, async () => {
  const first = await prepare(
    {
      "shots/photo.png": noise(300, 200),
      "a.svg": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="30" height="20"/></svg>',
    },
  );
  const old = folder(Object.fromEntries(first.keep.map(({ file, bytes }) => [file, bytes])));
  const earlier = {
    pictures: [...first.pictures.values()].map(({ named, file, type, bytes, own }) => ({
      named, file: path.join(old, file), type, bytes: bytes.length, sha256: digest(bytes), own,
    })),
  };
  const again = async () => preparePictures(
    browser, findPictures(slides(["shots/photo.png", "a.svg"]), { places: { first: [], last: null }, earlier }), null,
  );
  const second = await again();
  assert.deepEqual([...second.pictures], [...first.pictures]);
  assert.deepEqual(second.keep, first.keep);
  earlier.pictures[0].sha256 = "0".repeat(64);
  const third = await again();
  assert.deepEqual(
    [third.faults.map((one) => one.words), third.pictures.get("shots/photo.png")],
    [["shots/photo.png is not the file the earlier carousel wrote any more; give the picture itself"], null],
  );
});

test("a file that changes between the finding and the drawing ends the run in words", chrome, async () => {
  const at = folder({ "a.png": png(5, 5) });
  const found = findPictures(slides(["a.png"]), { places: { first: [at], last: null } });
  // One of another length: two writes within a tick of the system's clock have one time.
  fs.writeFileSync(path.join(at, "a.png"), png(60, 60));
  await assert.rejects(preparePictures(browser, found, null), (err) => err.faults && /it changed while the run worked/.test(err.message));
});

test("what JPEG gives of a red and a blue half is red and blue: the colors are sRGB's on every computer", chrome, async () => {
  const big = png(800, 600, (x, y) => ((x * 7919 + y * 104729) % 97 < 48 ? [180, 40, 30, 255] : [200, 30, 40, 255]));
  const one = (await prepare({ "a.png": big })).pictures.get("a.png");
  assert.equal(measure(one.bytes, one.type).width, 800);
  assert.match((await colorsAt(one, [0.5, 0.5]))[0], /^[56]1[01]$/);
});
