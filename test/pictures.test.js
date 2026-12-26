"use strict";

// lib/pictures.js, findPictures(): which file a name of the outline stands for, and
// which it never does. No browser is started here.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { LIB, dir } = require("./helpers");
const { folder, svg, png } = require("./kits");
const { findPictures, BYTES_MOST, SVG_MOST } = require(path.join(LIB, "pictures"));

const PIC = png(4, 3);
const PICTURES = Object.fromEntries(
  Object.entries(require("./fixtures/pictures.json")).map(([name, text]) => [name, Buffer.from(text, "base64")]),
);
const symlinks = { skip: process.platform === "win32" && "a link needs a right there" };

// A slide for each name, its picture on line 10 of slide 1, 20 of slide 2 and so on.
const slides = (...names) => names.map((name, at) => ({
  number: at + 1, line: at * 10 + 8, kind: "picture", picture: { line: at * 10 + 10, name, alt: "", fill: false }, halves: [],
}));
const find = (names, first, { last = null, earlier = null } = {}) => findPictures(
  slides(...names), { places: { first: [].concat(first), last }, earlier },
);
const words = (got) => got.faults.map((one) => one.words);
const at = (got, name) => got.files.get(name) && got.files.get(name).file;

test("a picture is found by its name in the places given, the first that has it, also in a folder of one", () => {
  const [one, two] = [folder({ "a.png": PIC, "deep/er/b.png": PIC }), folder({ "a.png": PIC, "c.jpg": PICTURES["turned.jpg"] })];
  const got = find(["a.png", "deep/er/b.png", "./c.jpg"], [one, two]);
  assert.deepEqual([got.faults, got.notes], [[], []]);
  assert.deepEqual([...got.files].map(([name, { named, file, type, size, fill, kept }]) => [name, named, file, type, size, fill, kept]), [
    ["a.png", "a.png", path.join(one, "a.png"), "png", PIC.length, false, null],
    ["deep/er/b.png", "deep/er/b.png", path.join(one, "deep/er/b.png"), "png", PIC.length, false, null],
    ["./c.jpg", "./c.jpg", path.join(two, "c.jpg"), "jpeg", PICTURES["turned.jpg"].length, false, null],
  ]);
});

// Two shots of one name from two folders: the second was said to be named nowhere, on a slide that names it.
test("a second picture of a name the outline has is told as that, and a long name is told whole where it has to be written", () => {
  const [mon, tue] = [folder({ "1.png": PIC }), folder({ "1.png": PICTURES["turned.jpg"], "2.png": PIC })];
  const got = find(["1.png"], [path.join(mon, "1.png"), path.join(tue, "1.png")]);
  assert.equal(at(got, "1.png"), path.join(mon, "1.png"));
  assert.deepEqual(got.notes.map((one) => one.words), [
    "More than one picture given has the name 1.png, and the first was taken; give each a name of its own.",
  ]);
  const more = find(["1.png"], [path.join(mon, "1.png"), path.join(tue, "1.png"), path.join(tue, "2.png")]);
  assert.deepEqual(more.notes.map((one) => one.words.split(";")[0]), [
    "More than one picture given has the name 1.png, and the first was taken",
    "2.png was given and is on no slide, as the outline does not name it",
  ]);
  const long = `${"a tap that drips into a red bucket, ".repeat(3)}photo.png`;
  const [words] = find(["1.png"], [path.join(mon, "1.png"), path.join(folder({ [long]: PIC }), long)]).notes.map((one) => one.words);
  assert.ok(words.endsWith(`write ![what it shows](${long}) where it goes.`), words);
  assert.ok(words.length < 2 * long.length + 60, "and cut where it is only named");
});

test("a picture that was given and is on no slide is told by its name, with how a slide gets it; what else lies in a folder is not", () => {
  const place = folder({ "a.png": PIC, "b.png": PIC, "c d.png": PIC, "\u202egnp.png": PIC });
  const said = (names, first, options) => {
    const got = find(names, first, options);
    assert.deepEqual(got.faults, []);
    return got.notes.map((one) => [one.about, one.words]);
  };
  const file = (name) => path.join(place, name);
  const B = [["picture", "b.png was given and is on no slide, as the outline does not name it; write ![what it shows](b.png) where it goes."]];
  assert.deepEqual(said(["a.png"], [file("a.png"), file("b.png")]), B);
  // With no picture in the outline at all, as when an earlier carousel is given another file.
  assert.deepEqual(said([], file("b.png")), B);
  assert.deepEqual(said([], [file("a.png"), file("b.png"), file("c d.png"), file("a.png")]), [
    ["picture", "a.png, b.png and c d.png were given and are on no slide, as the outline does not name them; write ![what it shows](a.png) where it goes."],
  ]);
  const kept = folder({ "k.png": PIC });
  const earlier = { pictures: [{ named: "k.png", file: path.join(kept, "k.png") }] };
  assert.deepEqual(said(["k.png"], file("b.png"), { earlier }).filter(([, words]) => /given/.test(words)), B);
  // A folder says nothing of what it holds, and only where no slide has a picture that it was given.
  assert.deepEqual(said(["a.png"], place), []);
  assert.deepEqual(said([], place), [["picture", "Pictures were given, and the outline names none; write ![what it shows](file.png) where one goes."]]);
  assert.deepEqual(said([], []), []);
  // Six by name, and a name turns no line of the answer round.
  const many = folder(Object.fromEntries(["1", "2", "3", "4", "5", "6", "7"].map((n) => [`${n}.png`, PIC])));
  const [[, words]] = said([], ["1", "2", "3", "4", "5", "6", "7"].map((n) => path.join(many, `${n}.png`)));
  assert.match(words, /^1\.png, .*6\.png and others were given and are on no slide/);
  assert.doesNotMatch(words, /7\.png/);
  assert.doesNotMatch(said([], file("\u202egnp.png"))[0][1], /\u202e/);
  // Where names are missing, that is what is told.
  const missing = find(["x.png"], [file("a.png"), file("b.png")]);
  assert.match(words && missing.faults[0].words, /^x\.png is not in any of the 2 places given/);
});

test("the pictures of a comparison are found too, and one that fills any of its slides is marked so", () => {
  const place = folder({ "a.png": PIC, "b.png": PIC });
  const picture = (name, fill = false) => ({ line: 3, name, alt: "", fill });
  const got = findPictures(
    [
      { number: 1, line: 1, kind: "compare", picture: null, halves: [{ picture: picture("a.png") }, { picture: null }] },
      { number: 2, line: 9, kind: "picture", picture: picture("a.png", true), halves: [] },
      { number: 3, line: 12, kind: "picture", picture: picture("b.png"), halves: [] },
    ],
    { places: { first: [place], last: null } },
  );
  assert.deepEqual([...got.files.values()].map(({ named, fill }) => [named, fill]), [["a.png", true], ["b.png", false]]);
  assert.deepEqual(
    findPictures(
      [{ number: 1, line: 1, kind: "text", picture: null, halves: [] }], { places: { first: [], last: path.join(dir, "not-there") } },
    ),
    { faults: [], notes: [], files: new Map() },
  );
});

test("spaces, brackets, percent signs, letters taken apart and the narrow space of a Mac's screenshots lead to the file", () => {
  const place = folder(
    {
      "Screenshot 2026-12-24 at 2.03.11\u202fPM.png": PIC, "checkout (1).png": PIC, [`Ekran görüntüsü.png`.normalize("NFD")]: PIC,
      "100% off.png": PIC, "a%20b.png": PIC, "a b.png": PICTURES["still.gif"], "Ünal dosya/x.png": PIC,
    },
  );
  const names = [
    "Screenshot 2026-12-24 at 2.03.11 PM.png", "checkout (1).png", "checkout%20(1).png", "Ekran görüntüsü.png",
    "Ekran%20g%C3%B6r%C3%BCnt%C3%BCs%C3%BC.png", "100% off.png", "a%20b.png", "\u00dcnal\u00a0dosya/x.png",
  ];
  const got = find(names, place);
  assert.deepEqual(words(got), []);
  assert.deepEqual(
    [...got.files.values()].map(({ file }) => path.relative(place, file).normalize("NFC")),
    [
      "Screenshot 2026-12-24 at 2.03.11\u202fPM.png", "checkout (1).png", "checkout (1).png", "Ekran görüntüsü.png", "Ekran görüntüsü.png",
      "100% off.png", "a%20b.png", "Ünal dosya/x.png",
    ],
  );
});

test("an address, a whole path, a name that leads up and a picture written into the outline open nothing, and each is told with what to do", () => {
  const place = folder({ "a.png": PIC, "in/b.png": PIC });
  const got = find(
    [
      "https://example.com/a.png", "//cdn.example.com/a.png", "/srv/me/a.png", "~/a.png", "C:\\Users\\me\\a.png", "in/../../a.png",
      "..%2fa.png", "file:///etc/passwd", "data:image/png;base64,AAAA",
    ],
    place,
  );
  assert.equal(got.files.size, 0);
  const advice = "give its folder as pictures and write its name in there";
  assert.deepEqual(words(got), [
    "https://example.com/a.png is not loaded; save the picture and give its folder as pictures",
    "//cdn.example.com/a.png is not loaded; save the picture and give its folder as pictures",
    `/srv/me/a.png is a whole path; ${advice}`,
    `~/a.png is a whole path; ${advice}`,
    `C:\\Users\\me\\a.png is a whole path; ${advice}`,
    `in/../../a.png leads out of its folder; ${advice}`,
    `file:///etc/passwd is an address of a file; ${advice}`,
    "a picture is written into the outline itself, and only files are taken; save it as one and give its folder as pictures",
    `..%2fa.png is not in ${place}; give its file, or the folder it lies in, as pictures`,
  ]);
  assert.match(words(find([path.join(place, "a.png")], place))[0], / is a whole path; /);
  assert.deepEqual({ ...got.faults[1], words: "" }, { words: "", slide: 2, line: 20, kind: "picture" });
});

test("a link that leads out of its folder is refused, a file or a folder on the way, and one that stays inside is followed", symlinks, () => {
  const outside = folder({ "secret.png": PIC });
  const place = folder({ "real.png": PIC, "in/x.png": PIC });
  fs.symlinkSync(path.join(outside, "secret.png"), path.join(place, "out.png"));
  fs.symlinkSync(outside, path.join(place, "folder"));
  fs.symlinkSync("real.png", path.join(place, "alias.png"));
  fs.symlinkSync("nowhere.png", path.join(place, "dangling.png"));
  const got = find(["out.png", "folder/secret.png", "alias.png", "dangling.png"], place);
  assert.deepEqual([...got.files.values()].map((one) => one.file), [path.join(place, "real.png")]);
  assert.deepEqual(
    words(got),
    [
      "out.png is a link that leads out of its folder; put the picture itself there",
      "folder/secret.png is a link that leads out of its folder; put the picture itself there",
      `dangling.png is not in ${place}; give its file, or the folder it lies in, as pictures`,
    ],
  );
  // The place itself may be reached by a link: the person gave it.
  const way = path.join(dir, "way");
  fs.symlinkSync(place, way);
  assert.equal(at(find(["real.png"], way), "real.png"), path.join(place, "real.png"));
});

test("a file given as a place stands for its folder, and files with names of a service's own are taken in their order, which is said", () => {
  const place = folder({ "a1_pictures_1": PIC, "a1_pictures_2": PICTURES["turned.jpg"], "before.png": PIC, "other.png": PIC });
  const file = (name) => path.join(place, name);
  assert.equal(at(find(["other.png"], file("before.png")), "other.png"), file("other.png"));
  const got = find(["x.png", "before.png", "y.jpg"], [file("a1_pictures_2"), file("before.png"), file("a1_pictures_1")]);
  assert.deepEqual(got.faults, []);
  assert.deepEqual(
    [at(got, "x.png"), at(got, "y.jpg"), got.files.get("x.png").type], [file("a1_pictures_2"), file("a1_pictures_1"), "jpeg"],
  );
  assert.deepEqual(
    got.notes.map((one) => [one.about, one.words]),
    [[
      "picture",
      "The pictures given have names of their own, so they were taken in their order for those the outline names: a1_pictures_2 for x.png and a1_pictures_1 for y.jpg.",
    ]],
  );
  assert.match(
    find(["x.png"], file("a1_pictures_1")).notes[0].words,
    /^The picture given has a name of its own, so it was taken for the one the outline names: a1_pictures_1 for x\.png\.$/,
  );
  // One file given twice stands for two pictures, or for the one there is.
  const [one, two] = [file("a1_pictures_1"), file("a1_pictures_2")];
  const twice = find(["x.png", "y.jpg", "z.png"], [one, two, one]);
  assert.deepEqual([twice.faults, ["x.png", "y.jpg", "z.png"].map((name) => at(twice, name))], [[], [one, two, one]]);
  assert.match(twice.notes[0].words, /: a1_pictures_1 for x\.png, a1_pictures_2 for y\.jpg and a1_pictures_1 for z\.png\.$/);
  assert.equal(at(find(["x.png"], [one, one]), "x.png"), one);
  // As many as the names without a file, or nobody can say which is for which: how many there are is told.
  assert.deepEqual(
    words(find(["x.png", "y.png"], one)),
    ["x.png", "y.png"].map((name) => `${name} is not beside ${one}; give its file, or the folder it lies in, as pictures, or one file for each of the 2 pictures missing, in the outline's order: 1 with another name was given`),
  );
  assert.deepEqual(
    words(find(["x.png"], [one, two])),
    ["x.png is not in any of the 2 places given; give its file, or the folder it lies in, as pictures, or one file for it: 2 with other names were given"],
  );
  assert.match(words(find(["x.png", "y.png", "z.png"], [one, one]))[2], /each of the 3 pictures missing, in the outline's order: 2 with other names were given$/);
  assert.deepEqual(
    words(find(["x.png"], file("other.png"), { last: "." })), [], "a single file is taken for a single name, whatever it is called",
  );
  // A folder's files stand for no name.
  assert.deepEqual(words(find(["x.png"], folder({ "z.png": PIC }))).length, 1);
});

test("a picture that is nowhere is told with where it was looked for, once for each name, and a place that is not there too", () => {
  const [one, two] = [folder({}), folder({})];
  assert.deepEqual(
    words(find(["x.png", "x.png"], [one, two])), ["x.png is not in any of the 2 places given; give its file, or the folder it lies in, as pictures"],
  );
  assert.match(
    words(find(["x.png"], [], { last: "." }))[0],
    /^x\.png is not in the folder the run started in; give its file, or the folder it lies in, as pictures$/,
  );
  assert.match(words(find(["x.png"], [], { earlier: { pictures: [] } }))[0], /^x\.png is not in the earlier carousel; /);
  // A folder beside the run is told with "./" before it: "not in in" says nothing.
  const from = process.cwd();
  process.chdir(folder({ "in/y.png": PIC }));
  try {
    assert.match(words(find(["x.png"], ["in"]))[0], /^x\.png is not in \.\/in; give its file/);
    assert.match(words(find(["x.png"], ["./in"]))[0], /^x\.png is not in \.\/in; give its file/);
  } finally {
    process.chdir(from);
  }
  assert.deepEqual(
    find(["x.png"], path.join(dir, "nowhere")).faults.map((fault) => [fault.words, fault.slide])[0],
    [`There is no folder and no file ${path.join(dir, "nowhere")} to take pictures from`, null],
  );
  // Also where no slide names a picture.
  assert.deepEqual(words(find([], path.join(dir, "nowhere"))), [`There is no folder and no file ${path.join(dir, "nowhere")} to take pictures from`]);
  assert.deepEqual(words(find([], one)), []);
  for (const name of [".", "", "a\0b.png", `${"x".repeat(300)}.png`, "x.png/", "sub"]) assert.equal(
    find([name], folder({ "sub/a.png": PIC })).faults.length, 1, JSON.stringify(name),
  );
});

test("an earlier carousel's pictures are taken by the names its outline gave them, after the places given and before the folder the run started in", () => {
  const old = folder({ "source/pictures/before.jpg": PICTURES["turned.jpg"], "source/pictures/shot.png": PIC });
  const entry = (named, file) => ({ named, file: path.join(old, "source/pictures", file), type: "png", bytes: 1, sha256: "", own: null });
  const earlier = { pictures: [entry("a/before.png", "before.jpg"), entry("shot.png", "shot.png")] };
  const [given, started] = [folder({ "shot.png": PIC }), folder({ "a/before.png": PIC, "new.png": PIC })];
  const got = find(["a/before.png", "shot.png", "new.png"], given, { last: started, earlier });
  assert.deepEqual(got.faults, []);
  assert.deepEqual(
    [at(got, "a/before.png"), at(got, "shot.png"), at(got, "new.png")],
    [path.join(old, "source/pictures/before.jpg"), path.join(given, "shot.png"), path.join(started, "new.png")],
  );
  assert.deepEqual([...got.files.values()].map((one) => one.kept), [earlier.pictures[0], null, null]);
  assert.deepEqual(got.notes.map((one) => one.words), ["One picture comes from the earlier carousel: a/before.png."]);
  // A name is the same one however its letters are composed, as an earlier version kept them.
  const apart = { pictures: [entry("a=\u0338b.png", "shot.png")] };
  assert.deepEqual(find(["a≠b.png"], [], { earlier: apart }).files.get("a≠b.png").kept, apart.pictures[0]);
});

test("what is no picture for a slide, one past its bytes and one past its pixels are told by the outline's name before a browser starts", () => {
  const place = folder(
    {
      "a.jpg": PICTURES["photo.tif"], "b.png": "<!doctype html>", "c.png": "", "big.png": PIC, "big.svg": svg(), "wide.png": png(0, 0),
      "cut.jpg": PICTURES["turned.jpg"].subarray(0, 120),
    },
  );
  fs.truncateSync(path.join(place, "big.png"), BYTES_MOST + 1);
  fs.truncateSync(path.join(place, "big.svg"), SVG_MOST + 1);
  const head = Buffer.from(PIC);
  for (const [name, width, height] of [["many.png", 10_001, 5_000], ["long.png", 1_000, 40_000]]) {
    head.writeUInt32BE(width, 16);
    head.writeUInt32BE(height, 20);
    fs.writeFileSync(path.join(place, name), head);
  }
  assert.deepEqual(words(find(["a.jpg", "b.png", "c.png", "big.png", "big.svg", "wide.png", "cut.jpg", "many.png", "long.png"], place)), [
    "a.jpg is a TIFF, and a slide takes JPEG, PNG, WebP, GIF, AVIF or SVG; give it as JPEG or PNG",
    "b.png is no picture, and a slide takes JPEG, PNG, WebP, GIF, AVIF or SVG; give it as JPEG or PNG",
    "c.png is no picture, and a slide takes JPEG, PNG, WebP, GIF, AVIF or SVG; give it as JPEG or PNG",
    "big.png holds more than the 64 MiB a picture may; give a smaller one",
    "big.svg holds more than the 8 MiB an .svg may; give a smaller one",
    "wide.png is cut off or no picture Chrome can draw; give it as JPEG or PNG",
    "cut.jpg is cut off or no picture Chrome can draw; give it as JPEG or PNG",
    "many.png has 10,001 by 5,000 pixels, and a picture may have 50 million; give a smaller one",
    "long.png has 1,000 by 40,000 pixels, and a side may have 32,000; give a smaller one",
  ]);
  // A photo whose size stands past what is read first.
  const far = Buffer.concat([
    PICTURES["turned.jpg"].subarray(0, 2),
    ...Array.from({ length: 20 }, () => Buffer.concat([Buffer.from([0xff, 0xe2, 0xff, 0xff]), Buffer.alloc(65533)])),
    PICTURES["turned.jpg"].subarray(2),
  ]);
  assert.deepEqual(words(find(["far.jpg"], folder({ "far.jpg": far }))), []);
});

test("a name of the outline is shown on one line, with nothing that turns a text around and no longer than a person reads", () => {
  const got = find([`a\u202eb\n${"x".repeat(400)}.png`], folder({}));
  assert.match(words(got)[0], /^a\?b x+/);
  assert.ok(words(got)[0].length < 400);
});

test("many names in a folder of many files are looked up in one listing", () => {
  const place = path.join(dir, "many");
  fs.mkdirSync(place);
  for (let n = 0; n < 5000; n++) fs.writeFileSync(path.join(place, `Shot ${n}\u202fPM.png`), n < 40 ? PIC : "");
  const real = fs.readdirSync;
  let listed = 0;
  fs.readdirSync = (...args) => (listed++, real(...args));
  let got;
  try {
    got = find(Array.from({ length: 40 }, (_, n) => `Shot ${n} PM.png`), place);
  } finally {
    fs.readdirSync = real;
  }
  assert.deepEqual([got.faults.length, got.files.size, listed], [0, 40, 1]);
});
