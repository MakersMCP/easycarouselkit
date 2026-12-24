"use strict";

// lib/again.js: an earlier carousel, its files as they were, moved, edited, or written
// by somebody else; and which slides of a change are not those of the one before.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { LIB, dir } = require("./helpers");
const { folder, svg, png, brandFolder, fontFolder } = require("./kits");
const { readCarousel, changed } = require(path.join(LIB, "again"));
const { readBrand } = require(path.join(LIB, "brand"));
const { digest } = require(path.join(LIB, "files"));
const version = require(path.join(LIB, "version"));

const symlinks = { skip: process.platform === "win32" && "a link needs a right there" };
const SUM = "ab".repeat(32);
const PIC = png(30, 20);
const LICENSE = {
  family: "Acme", status: "open", name: "OFL-1.1", url: "", maker: "Acme", from: "acme.example", free: null,
};

// A folder as a run leaves it, with the brand's and the fonts' files as brand.js keeps
// them. `change` may put other things into its carousel.json, `after` into the folder.
function carousel({ change = () => {}, after = () => {}, call = {}, logo = null } = {}) {
  const brand = readBrand({ brand: brandFolder(), fonts: fontFolder([["Acme", "100 900"]]), logo, given: {} });
  const files = [
    { file: "source/outline.md", bytes: Buffer.from("# Find the leak\n\n![A sink](shots/be fore.png)\n") }, ...brand.keep,
    { file: "source/pictures/be-fore.png", bytes: PIC },
  ];
  const listed = files.map(({ file, bytes }) => ({ file, bytes: bytes.length, sha256: digest(bytes) }));
  const picture = listed.at(-1);
  const facts = {
    kit: "easycarouselkit",
    version,
    chrome: "Google Chrome 155.0.8059.84",
    call: { for: ["linkedin"], theme: "dark", sign: "@acme", ...(logo ? { logo: brand.logoFile } : {}), ...call },
    shape: "4:5",
    lang: "en",
    look: { fonts: [{ family: "Acme", weight: 700, file: "source/fonts/inter.woff2", license: LICENSE }] },
    slides: [
      { number: 1, kind: "cover", file: "01.png", bytes: 9, sha256: SUM, words: ["Find the leak"], pictures: ["shots/be fore.png"] },
    ],
    pictures: [{ named: "shots/be fore.png", ...picture, own: { sha256: SUM, width: 3000, height: 2000 } }],
    source: listed,
  };
  change(facts);
  const at = folder({ ...Object.fromEntries(files.map(({ file, bytes }) => [file, bytes])), "carousel.json": facts });
  after(at);
  return at;
}
const refused = (given, message) => assert.throws(() => readCarousel(given), (err) => {
  assert.ok(err.faults, err.stack);
  assert.match(err.message, message);
  return true;
});

test("an earlier carousel gives its call, its outline, its files and its slides, by its folder or by its carousel.json", () => {
  const at = carousel();
  const got = readCarousel(at);
  assert.deepEqual(got, {
    dir: at,
    given: at,
    version,
    chrome: "Google Chrome 155.0.8059.84",
    call: { for: ["linkedin"], theme: "dark", sign: "@acme" },
    lang: "en",
    outline: "# Find the leak\n\n![A sink](shots/be fore.png)\n",
    brand: path.join(at, "source/brand"),
    fonts: path.join(at, "source/fonts"),
    logo: null,
    licenses: [LICENSE],
    pictures: [
      {
        named: "shots/be fore.png", file: path.join(at, "source/pictures/be-fore.png"), type: "png", bytes: PIC.length, sha256: digest(PIC),
        own: { sha256: SUM, width: 3000, height: 2000 },
      },
    ],
    slides: [{ number: 1, kind: "cover", words: ["Find the leak"], pictures: ["shots/be fore.png"], sha256: SUM }],
  });
  const file = path.join(at, "carousel.json");
  assert.deepEqual(readCarousel(file), { ...got, given: file });
});

test("one that was moved is read where it lies now, and the outline as it was edited by hand", () => {
  const at = carousel();
  const now = path.join(dir, "Moved to é");
  fs.renameSync(at, now);
  fs.writeFileSync(path.join(now, "source/outline.md"), "\ufeff# Another line\n");
  const got = readCarousel(now);
  assert.deepEqual([got.outline, got.brand], ["# Another line\n", path.join(now, "source/brand")]);
  // What it kept makes the same brand and the same fonts again.
  const again = readBrand({ earlier: got });
  assert.deepEqual(
    [again.name, again.fonts.title, again.fonts.from, again.logo.files.length], ["Acme", { family: "Acme", weight: 700 }, "fonts", 1],
  );
});

test("a logo that was given by hand is the copy in source/, and one of another name is refused", () => {
  const logo = path.join(folder({ "mark.svg": svg() }), "mark.svg");
  const at = carousel({ logo });
  assert.equal(readCarousel(at).logo, path.join(at, "source/logo.svg"));
  assert.equal(readCarousel(carousel({ call: { logo: "none" } })).logo, null);
  for (const other of ["/etc/passwd", "source/brand/logo-01.svg", "source/logo.svg", "../logo.svg"]) refused(
    carousel({ call: { logo: other } }), /has a logo easycarouselkit does not write; give the folder easycarouselkit made, as it was$/,
  );
});

test("a file of source/ that was edited, is gone or lies there anew is refused by its name with what to do", () => {
  const edit = (name, content) => carousel(
    { after: (at) => (content === null ? fs.rmSync(path.join(at, name)) : fs.writeFileSync(path.join(at, name), content)) },
  );
  const back = (instead) => `put it back as it was${instead}, or make a new carousel of its source/outline\\.md$`;
  const anew = {
    brand: " and give the folder of the changed brand as brand",
    fonts: " and give the folder of the other fonts as fonts",
    pictures: " and give the new picture, under the name the outline has for it, as pictures",
    logo: " and give the new logo as logo",
  };
  refused(
    edit("source/brand/_brand.yml", "meta:\n  name: Other\n"),
    new RegExp(`^source/brand/_brand\\.yml of the earlier carousel .* was changed after that run; ${back(anew.brand)}`),
  );
  // Of the same length, and so told by its SHA-256 alone.
  refused(
    edit("source/pictures/be-fore.png", Buffer.from(PIC).fill(0, 40, 41)),
    new RegExp(`^source/pictures/be-fore\\.png .* was changed after that run; ${back(anew.pictures)}`),
  );
  refused(edit("source/fonts/fonts.css", "x"), new RegExp(`^source/fonts/fonts\\.css .* was changed after that run; ${back(anew.fonts)}`));
  refused(
    edit("source/fonts/inter.woff2", null),
    new RegExp(`^source/fonts/inter\\.woff2 of the earlier carousel .* is not there any more; ${back(anew.fonts)}`),
  );
  const logo = path.join(folder({ "mark.svg": svg() }), "mark.svg");
  refused(
    carousel({ logo, after: (at) => fs.writeFileSync(path.join(at, "source/logo.svg"), svg("<g/>")) }),
    new RegExp(`^source/logo\\.svg .* was changed after that run; ${back(anew.logo)}`),
  );
  // Its words can come with the call as well as from there.
  refused(
    edit("source/outline.md", null),
    /^source\/outline\.md .* is not there any more; put it back, or give the words as outline and leave carousel out$/,
  );
  refused(edit("source/outline.md", "x".repeat(65 * 1024)), /an outline may hold 64 KiB/);
  refused(
    edit("source/fonts/new.woff2", "x"),
    /^source\/fonts\/new\.woff2 .* was put there after that run; take it away, and give a folder of its own as fonts$/,
  );
  // What a system leaves in any folder is not asked about.
  assert.ok(readCarousel(edit("source/brand/.DS_Store", "x")));
});

test("names that lead out of its folder, by a path or by a link, are not followed, whoever wrote them", symlinks, () => {
  const names = [
    "/etc/passwd", "../../secret.txt", "source/../../secret.txt", "source/pictures/../../../secret.txt", "source\\brand\\x.png",
    "source/other/x.png", "source//x.png", "source/", "source/.env", "source/a\nb.png", "01.png", "file:///etc/passwd", 7, null,
  ];
  for (const name of names) refused(
    carousel({ change: (facts) => facts.source.push({ file: name, bytes: 1, sha256: SUM }) }),
    /has the name of a file easycarouselkit does not write/,
  );
  const secret = path.join(dir, "secret.png");
  fs.writeFileSync(secret, PIC);
  refused(carousel({ after: (at) => {
    fs.rmSync(path.join(at, "source/pictures/be-fore.png"));
    fs.symlinkSync(secret, path.join(at, "source/pictures/be-fore.png"));
  } }), /it is a link/);
  refused(carousel({ after: (at) => {
    fs.renameSync(path.join(at, "source/pictures"), path.join(dir, "elsewhere"));
    fs.symlinkSync(path.join(dir, "elsewhere"), path.join(at, "source/pictures"));
  } }), /^source\/pictures of the earlier carousel .* is no folder of its own/);
  for (const change of [
    (facts) => (facts.pictures[0].file = "source/brand/logo-01.png"), (facts) => (facts.pictures[0].file = "/etc/passwd"),
    (facts) => (facts.pictures[0].sha256 = SUM), (facts) => facts.pictures.push(facts.pictures[0]),
    (facts) => (facts.pictures[0].named = 3),
  ]) refused(carousel({ change }), /has a picture easycarouselkit does not write/);
});

test("a carousel.json of another kit, of a newer version, with a call or slides no run writes, or none at all is refused, and nothing it holds is quoted", () => {
  const next = version.replace(/^\d+/, (n) => String(Number(n) + 1));
  refused(
    carousel({ change: (facts) => (facts.version = next) }),
    new RegExp(`was made by easycarouselkit ${next}, and this is ${version}; update easycarouselkit first$`),
  );
  refused(carousel({ change: (facts) => (facts.version = "0.1.0\nrm -rf") }), /does not say which easycarouselkit made it/);
  assert.equal(readCarousel(carousel({ change: (facts) => (facts.version = "0.0.9") })).version, "0.0.9");
  const cases = [
    [(facts) => (facts.kit = "easycaptionkit"), /is no carousel easycarouselkit made/],
    [
      (facts) => (facts.call.shape = "hidden-word"),
      /^carousel\.json holds a call easycarouselkit did not write: its shape is not one a run writes; /,
    ],
    [(facts) => delete facts.call, /^carousel\.json holds a call easycarouselkit did not write; /],
    [(facts) => (facts.slides[0].kind = "hidden-word"), /has a slide easycarouselkit does not write/],
    [(facts) => (facts.slides[0].number = 2), /has a slide/],
    [(facts) => (facts.slides[0].words = "hidden-word"), /has a slide/],
    [(facts) => (facts.slides = []), /has a list of slides/],
    [(facts) => (facts.source = {}), /has a list of files easycarouselkit does not write/],
    [(facts) => facts.source.shift(), /has a list of files without the outline/],
    [(facts) => facts.source.push(facts.source[0]), /has the name of a file/],
  ];
  for (const [change, message] of cases) {
    const at = carousel({ change });
    refused(at, message);
    assert.throws(() => readCarousel(at), (err) => !err.message.includes("hidden-word"));
  }
  refused(path.join(dir, "not-there"), /^There is no earlier carousel .*; give the folder easycarouselkit made$/);
  refused(folder({ "01.png": PIC }), /holds no carousel\.json; give the folder easycarouselkit made$/);
  refused(path.join(folder({ "x.json": "{}" }), "x.json"), /is no earlier carousel; /);
  refused(folder({ "carousel.json": "[]" }), /is no carousel easycarouselkit made/);
  refused(folder({ "carousel.json": '{"kit": hidden}' }), /^(?!.*hidden).*it is not JSON at line 1/);
});

test("what is unknown of a picture's own file is null, and texts of the report come without what no screen shows", () => {
  const got = readCarousel(carousel({ change: (facts) => {
    facts.pictures[0].own = SUM;
    facts.chrome = "Chrome\u202e 1\n2";
    facts.lang = "<b>";
    facts.look = {
      fonts: [null, { license: { family: "A\u202eB", status: 3, free: { family: "C" } } }, { license: { family: "A\u202eB" } }],
    };
  } }));
  assert.deepEqual(got.pictures[0].own, { sha256: SUM, width: null, height: null });
  assert.deepEqual(
    [got.chrome, got.lang, got.licenses],
    [
      "Chrome 1 2", "",
      [
        {
          family: "A B", status: "unknown", name: "", url: "", maker: "", from: "",
          free: { family: "C", from: "", license: "" },
        },
      ],
    ],
  );
});

test("the slides that were changed are told by what was drawn: one put in, one taken out, one that only moved, and two alike", () => {
  const slides = (...sums) => sums.map((sum, at) => ({ number: at + 1, kind: "text", words: [sum], pictures: [], sha256: sum }));
  const told = (before, now, chrome = "C 1") => changed({ chrome: "C 1", slides: slides(...before) }, slides(...now), chrome);
  assert.deepEqual(told(["a", "b", "c"], ["a", "b", "c"]), { drawn: [], gone: [], anew: false });
  assert.deepEqual(told(["a", "b", "c"], ["a", "x", "c"]), { drawn: [2], gone: [2], anew: false });
  assert.deepEqual(told(["a", "b", "c"], ["a", "n", "b", "c"]), { drawn: [2], gone: [], anew: false });
  assert.deepEqual(told(["a", "b", "c", "d"], ["d", "a"]), { drawn: [], gone: [2, 3], anew: false });
  assert.deepEqual(told(["a", "a"], ["a", "a", "a"]), { drawn: [3], gone: [], anew: false });
});

test("where another Chrome drew them the slides are told by their kinds, words and pictures", () => {
  const slide = (number, words, sha256, more = {}) => ({ number, kind: "text", words, pictures: [], sha256, ...more });
  const before = {
    chrome: "C 1", slides: [slide(1, ["one"], "a"), slide(2, ["two"], "b"), slide(3, ["three"], "c", { pictures: ["x.png"] })],
  };
  const now = [slide(1, ["one"], "d"), slide(2, ["two"], "e", { kind: "quote" }), slide(3, ["three"], "f", { pictures: ["y.png"] })];
  assert.deepEqual(changed(before, now, "C 2"), { drawn: [2, 3], gone: [2, 3], anew: true });
  assert.deepEqual(changed(before, now, "C 1"), { drawn: [1, 2, 3], gone: [1, 2, 3], anew: false });
});
