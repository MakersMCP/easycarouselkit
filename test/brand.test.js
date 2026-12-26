"use strict";

// lib/brand.js: the colors, the ground and the logo of a brand folder, and what of
// one is not taken. Its fonts are in brand-fonts.test.js.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { LIB, dir, inTime } = require("./helpers");
const { folder, svg, png, LOGO, BRAND, YML, brandFolder } = require("./kits");
const { readBrand, yamlTexts } = require(path.join(LIB, "brand"));
const { merged } = require(path.join(LIB, "call"));

const symlinks = { skip: process.platform === "win32" && "a link needs a right there" };
// This computer has every font the tests name, so that no note is of one.
const look = (families) => new Map(families.map((family) => [family, family]));
const read = (ask) => readBrand(ask, { look });
const words = (got, about) => got.notes.filter((one) => one.about === about).map((one) => one.words);
const refused = (ask, message) => assert.throws(() => read(ask), (err) => {
  assert.ok(err.faults, err.stack);
  assert.match(err.message, message);
  return true;
});

test("a brand folder gives its name, its ground and ink from _brand.yml, its colors with their roles, the one the slides are made with, and its logo with the .png beside it", () => {
  const at = brandFolder();
  const got = read({ brand: at });
  assert.deepEqual(
    [got.name, got.ground, got.ink, got.color, got.theme, got.logoFile, got.notes],
    ["Acme", "#f6f5f1", "#131312", "#1a6b45", null, null, []],
  );
  assert.deepEqual(got.colors, BRAND.colors);
  const [svgBytes, pngBytes] = ["logo-01.svg", "logo-01.png"].map((name) => fs.readFileSync(path.join(at, name)));
  assert.deepEqual(
    got.logo,
    {
      files: [
        {
          file: "source/brand/logo-01.svg", named: "logo-01.svg", type: "svg", mime: "image/svg+xml", bytes: svgBytes, ground: "#f6f5f1",
          color: "#1a6b45", width: 368, height: 120,
          instead: { file: "source/brand/logo-01.png", type: "png", mime: "image/png", bytes: pngBytes, ground: "#f6f5f1" },
        },
      ],
    },
  );
  // Kept byte for byte, so that a change of the carousel reads the same brand.
  assert.deepEqual(
    got.keep,
    [
      "brand.json", "_brand.yml", "logo-01.svg", "logo-01.png",
    ].map((name) => ({ file: `source/brand/${name}`, bytes: fs.readFileSync(path.join(at, name)) })),
  );
});

test("either file stands for the folder, which can lie in brand/ too, and both are read then", () => {
  const at = brandFolder();
  const whole = read({ brand: at });
  for (const name of ["brand.json", "_brand.yml"]) assert.deepEqual(read({ brand: path.join(at, name) }), whole);
  const around = folder({ "BRAND.md": "x" });
  fs.cpSync(at, path.join(around, "brand"), { recursive: true });
  assert.deepEqual(read({ brand: around }), whole);
});

test("without a brand the slides are black on white with nothing kept, and a color by hand comes before the brand's", () => {
  assert.deepEqual(
    read({}),
    {
      name: "", ground: "#ffffff", ink: "#111111", color: null, colors: [], theme: null,
      fonts: {
        title: { family: "system-ui", weight: 700 }, body: { family: "system-ui", weight: 500, strong: 700 }, from: "system", wanted: null,
        faces: [], licenses: [],
      },
      logo: null, logoFile: null, notes: [], keep: [],
    },
  );
  const got = read({ brand: brandFolder(), given: { color: "#c02020", ground: "#101010", theme: "dark" } });
  assert.deepEqual(
    [got.color, got.ground, got.theme, got.colors[0], got.colors.length],
    ["#c02020", "#101010", "dark", { hex: "#c02020", role: "given" }, 4],
  );
  // The brand's ink, made for its own page, would not be seen on that ground.
  assert.equal(got.ink, "#ffffff");
  assert.equal(read({ brand: brandFolder(), given: { ground: "#ffeecc" } }).ink, "#131312");
});

test("a dark ground by hand asks for a dark page, as the theme does, and a theme by hand says more than it", () => {
  const theme = (given) => read({ given }).theme;
  assert.deepEqual(
    [theme({ ground: "#101010" }), theme({ ground: "#ffeecc" }), theme({ ground: "#101010", theme: "light" }), theme({ theme: "dark" })],
    ["dark", null, "light", "dark"],
  );
  // White reads better than black on this blue. With "dark" as well, the page was white and the words were blue.
  const blue = read({ given: { ground: "#0d6efd", theme: "dark" } });
  assert.deepEqual([theme({ ground: "#0d6efd" }), blue.ground, blue.ink, blue.notes], ["dark", "#0d6efd", "#ffffff", []]);
});

// A cream ground under "dark" came out as the color of the words, and nobody was told why.
test("a ground by hand that is not of the theme asked for is the color of the words, and the answer says so", () => {
  const told = (given, brand) => words(read({ given, brand }), "brand");
  assert.deepEqual(told({ ground: "#fff4e0", theme: "dark" }), [
    'The ground #fff4e0 is light and the theme is dark, so that is the color of the words, and the page is #111111. Give the ground without "theme" to have the page in #fff4e0.',
  ]);
  assert.deepEqual(told({ ground: "#101010", theme: "light" }, brandFolder()), [
    'The ground #101010 is dark and the theme is light, so that is the color of the words, and the page is #ffffff. Give the ground without "theme" to have the page in #101010.',
  ]);
  for (const given of [{ ground: "#fff4e0", theme: "light" }, { ground: "#101010", theme: "dark" }, { ground: "#101010" }, { theme: "dark" }]) {
    assert.deepEqual(told(given), [], JSON.stringify(given));
  }
  // Where the ground is the page as well, the look hears that it was asked for (look.js).
  const asked = (given) => read({ given }).asked;
  assert.deepEqual([asked({ ground: "#fff4e0", theme: "light" }), asked({ ground: "#fff4e0" }), asked({ ground: "#fff4e0", theme: "dark" }), asked({})], [true, true, undefined, undefined]);
});

// "Leave "theme" out" was the advice for a change of an earlier carousel too, whose theme stayed.
test("in a change a ground given now takes the place of the theme the earlier carousel was asked for, and the answer says so", () => {
  const told = (before, now) => {
    const earlier = { call: before, brand: null, fonts: null, logo: null, licenses: [] };
    const got = read({ earlier, given: merged(before, now) });
    return [got.ground, got.theme, words(got, "brand")];
  };
  const taken = (theme, ground) => `The earlier carousel was asked to be ${theme}; the ground ${ground} given now takes the place of that.`;
  assert.deepEqual(told({ theme: "dark" }, { ground: "#fff4e0" }), ["#fff4e0", null, [taken("dark", "#fff4e0")]]);
  assert.deepEqual(told({ theme: "light" }, { ground: "#101010" }), ["#101010", "dark", [taken("light", "#101010")]]);
  // The same page as before, or a theme given with it, takes the place of nothing.
  assert.deepEqual(told({ theme: "dark" }, { ground: "#101010" }), ["#101010", "dark", []]);
  assert.match(told({ theme: "light" }, { ground: "#fff4e0", theme: "dark" })[2].join(), /^The ground #fff4e0 is light and the theme is dark/);
  // The ground of the earlier call is no news.
  assert.deepEqual(told({ ground: "#fff4e0" }, {}), ["#fff4e0", null, []]);
});

test("brand.json alone gives a white ground and says so, but where it tells the ground itself or the call does, and a surface is never taken for it", () => {
  const alone = (json) => folder({ "brand.json": { ...BRAND, logos: [], ...json } });
  const got = read({ brand: alone() });
  assert.deepEqual([got.ground, got.ink], ["#ffffff", "#111111"]);
  assert.deepEqual(
    words(got, "brand"),
    [
      "brand.json alone does not tell the ground of the brand's page, so it is taken for white. Give the folder with its _brand.yml, or the ground itself as ground.",
    ],
  );
  const told = read({ brand: alone({ background: "#0a0a0a" }) });
  assert.deepEqual([told.ground, told.ink, told.notes], ["#0a0a0a", "#ffffff", []]);
  assert.deepEqual(read({ brand: alone(), given: { ground: "#eeeeee" } }).notes, []);
});

test("a _brand.yml without a ground, or with one that is no color, gives white and says so too, beside a brand.json or alone, but not where the call has the ground", () => {
  const said = [
    "_brand.yml does not tell the ground of the brand's page, so it is taken for white. Where the page is another color, give that as ground.",
  ];
  const without = (line = "", ink = "heading") => YML.replace(/ {2}background.*\n/, line).replace(
    "foreground: heading", `foreground: ${ink}`,
  );
  const json = { ...BRAND, logos: [] };
  for (const files of [
    { "brand.json": json, "_brand.yml": without() }, { "_brand.yml": without() }, { "_brand.yml": without("  background: nowhere\n") },
  ]) {
    const got = read({ brand: folder(files) });
    assert.deepEqual([got.ground, got.ink, words(got, "brand")], ["#ffffff", "#131312", said]);
  }
  assert.deepEqual(read({ brand: folder({ "_brand.yml": without() }), given: { ground: "#eeeeee" } }).notes, []);
  assert.deepEqual(read({ brand: folder({ "brand.json": { ...json, background: "#0a0a0a" }, "_brand.yml": without() }) }).notes, []);
  // An ink that was made for a dark page nobody told of does not go onto the white one that is guessed.
  assert.equal(read({ brand: folder({ "_brand.yml": without("", '"#eeeeee"') }) }).ink, "#111111");
  refused(
    { brand: folder({ "_brand.yml": without("  background: nowhere\n") }), given: { ink: "#ffff00" } },
    /^--ink #ffff00 on the white ground #ffffff reads at 1:1/,
  );
});

test("_brand.yml alone gives the name, the colors, the fonts and the logos it names", () => {
  const got = read(
    {
      brand: folder(
        {
          "_brand.yml": `${YML}logo:\n  images:\n    dark: dark.svg\n    light:\n      path: light.png\n`, "dark.svg": svg(),
          "light.png": png(4, 4),
        },
      ),
    },
  );
  assert.deepEqual(
    [got.name, got.ground, got.ink, got.color, got.fonts.title.family, got.fonts.body.family],
    ["Acme", "#f6f5f1", "#131312", "#1a6b45", "Acme Display", "Acme Text"],
  );
  assert.deepEqual(
    got.logo.files.map(({ named, type, ground }) => [named, type, ground]), [["dark.svg", "svg", null], ["light.png", "png", null]],
  );
});

test("a brand.yml is read by its keys, with its texts quoted either way, its comments, and a key that is a word of JavaScript's", () => {
  const yml = yamlTexts(
    'a:\n  "b c": "x \\" # y" # z\n  d: \'it\'\'s\'\n  e: plain # not this\n  constructor: "#fff"\nf: g\n  - family: no\nh:\n   i: deep\n   j:\n      k: "\\q"\n\tl: tab\na:\n  d: twice',
  );
  assert.deepEqual(
    [...yml],
    [["a.b c", 'x " # y'], ["a.d", "it's"], ["a.e", "plain"], ["a.constructor", "#fff"], ["f", "g"], ["h.i", "deep"], ["h.j.k", ""]],
  );
  const long = `${"  a:\n".repeat(50_000)}${`b: ${"'".repeat(100_000)}`}`;
  assert.ok(inTime(2000, () => yamlTexts(long)));
});

test("values that are no colors are left out and counted, and members of other kinds than the kit writes are passed over", () => {
  const got = read(
    {
      brand: brandFolder(
        {
          colors: [
            { hex: "teal", role: "button" }, { hex: "#12", role: "link" }, null, { role: "logo" }, { hex: ["#fff"] },
            { hex: "0AF", role: "button" },
          ],
          logos: [],
        },
      ),
    },
  );
  assert.deepEqual([got.color, got.colors], ["#00aaff", [{ hex: "#00aaff", role: "button" }]]);
  assert.deepEqual(words(got, "brand"), ["5 values among the brand's colors are no color like #1a6b45, and the slides do without."]);
  const odd = read(
    {
      brand: folder(
        { "brand.json": '{"name":{"a":1},"colors":"red","fonts":[1],"logos":[1,null,"x",{"file":7}],"__proto__":{"name":"Evil"}}' },
      ),
    },
  );
  assert.deepEqual([odd.name, odd.colors, odd.color, odd.logo, odd.fonts.from], ["", [], null, null, "system"]);
  // What no screen shows does not get into a name.
  assert.equal(read({ brand: folder({ "brand.json": { name: "Ac\u202eme\n Inc" } }) }).name, "Ac me Inc");
  // A sign with a stroke that is written as two characters is the one that it is too.
  assert.equal(read({ brand: folder({ "brand.json": { name: "Mind =\u0338 Machine" } }) }).name, "Mind ≠ Machine");
});

test("the color of the slides is the brand's first that is one, by where the page has it: no gray, no near black, not the page's own ground", () => {
  const color = (...colors) => read({ brand: brandFolder({ colors: colors.map(([hex, role]) => ({ hex, role })), logos: [] }) }).color;
  assert.equal(color(["#ffb000", "surface"], ["#cc0000", "logo"], ["#0050ff", "button"]), "#0050ff");
  assert.equal(color(["#808080", "button"], ["#111013", "link"], ["#a9d3e0", "header"]), "#a9d3e0");
  assert.equal(color(["#ececec", "heading"], ["#101010", "footer"]), null);
  assert.equal(
    read(
      {
        brand: brandFolder({ colors: [{ hex: "#ffcc00", role: "button" }, { hex: "#003399", role: "logo" }] }),
        given: { ground: "#ffcc00" },
      },
    ).color,
    "#003399",
  );
  // One as good as the page is none either, and nobody is told of it: this page is #f6f5f1.
  const faint = [["#cfe5ec", "button"], ["#a31c4c", "logo"]];
  assert.deepEqual([color(...faint), color(faint[0])], ["#a31c4c", null]);
});

// "Make it dark" kept the pale blue band behind a page's header as the brand's color, and the cover was a light one.
test("on a page asked to be dark the band of a light page in a pale tint is no color of the brand's, but a button in it is, and a strong band", () => {
  const color = (theme, ...colors) =>
    read({ brand: brandFolder({ colors: colors.map(([hex, role]) => ({ hex, role })), logos: [] }), given: { theme } }).color;
  const band = ["#a9e0f2", "surface"];
  assert.deepEqual([color("light", band), color("dark", band)], ["#a9e0f2", null]);
  assert.equal(color("dark", ["#a9e0f2", "header"], ["#a31c4c", "surface"]), "#a31c4c");
  assert.equal(color("dark", ["#a9e0f2", "button"]), "#a9e0f2");
});

test("an ink by hand that does not read on its ground is a fault with the ratio and what to give, but not where the theme asked for turns that ground; a brand's own never is one", () => {
  refused(
    { brand: brandFolder(), given: { ink: "#aaaaaa" } },
    /^--ink #aaaaaa on the brand's ground #f6f5f1 reads at 2\.1:1, and words need 4\.5:1; give --ground too, or another ink$/,
  );
  refused({ given: { ink: "#ffff00" } }, /^--ink #ffff00 on the white ground #ffffff reads at 1:1/);
  const look = ({ ground, ink, notes }) => ({ ground, ink, notes });
  // The ink is one for the page that was asked for, which is the brand's ink, or black: it was laid on the light page,
  // and the two changed places.
  assert.deepEqual(look(read({ given: { ink: "#ffff00", theme: "dark" } })), { ground: "#111111", ink: "#ffff00", notes: [] });
  assert.deepEqual(look(read({ brand: brandFolder(), given: { ink: "#ffe08a", theme: "dark" } })), { ground: "#131312", ink: "#ffe08a", notes: [] });
  const night = folder({ "_brand.yml": 'color:\n  foreground: "#ececec"\n  background: "#0a0a0a"\n' });
  assert.deepEqual(look(read({ brand: night, given: { ink: "#4a1020", theme: "light" } })), { ground: "#ececec", ink: "#4a1020", notes: [] });
  // One that reads on no dark page becomes that page.
  // An ink that is itself one of that page becomes the page, and the answer says so.
  const turns = read({ given: { ink: "#1a2b4c", theme: "dark" } });
  assert.deepEqual([turns.ground, turns.ink, words(turns, "brand"), turns.notes.length], [
    "#ffffff", "#1a2b4c", ["The ink #1a2b4c cannot be read on a dark page, so it is the color of the page itself, and the words are #ffffff."], 1,
  ]);
  // The brand's own page is told with the one it gave way to: a dark logo made for it lay on the dark page.
  const homes = [{ ink: "#ffe08a", theme: "dark" }, { ink: "#1a2b4c", theme: "dark" }, { ink: "#1a2b4c" }, {}];
  assert.deepEqual(homes.map((given) => read({ brand: brandFolder(), given }).home), ["#f6f5f1", undefined, undefined, undefined]);
  refused({ given: { ink: "#ffff00", theme: "light" } }, /1:1/);
  assert.equal(read({ brand: folder({ "_brand.yml": 'color:\n  foreground: "#cccccc"\n  background: "#ffffff"\n' }) }).ink, "#cccccc");
});

test("of a page's marks those of its header and footer are the brand's, and one seen over a photo alone is none", () => {
  const marks = (logos) => {
    const files = Object.fromEntries(logos.map((one) => [one.file, png(8, 4)]));
    const got = read({ brand: brandFolder({ logos: logos.map((one) => ({ ...LOGO, svg: "", ...one })) }, files) });
    return got.logo && got.logo.files.map((one) => one.named);
  };
  assert.deepEqual(
    marks([{ file: "a.png", where: "page" }, { file: "b.png", where: "footer" }, { file: "c.png", where: "header", onPicture: true }]),
    ["b.png"],
  );
  assert.deepEqual(marks([{ file: "a.png", where: "page" }]), ["a.png"]);
  assert.equal(marks([{ file: "a.png", onPicture: true }]), null);
});

test("a logo file that is named and not there, or is no SVG or PNG, is said and not refused, and the .png stands in for its .svg", () => {
  const got = read(
    {
      brand: brandFolder(
        { logos: [{ ...LOGO, svg: "gone.svg" }, { ...LOGO, file: "page.png", svg: "" }] }, { "page.png": "<!doctype html>" },
      ),
    },
  );
  assert.deepEqual(got.logo.files.map(({ named, type, instead }) => [named, type, instead]), [["logo-01.png", "png", null]]);
  assert.deepEqual(
    words(got, "brand"),
    ["The brand folder names logo files that are not there or no SVG or PNG: gone.svg and page.png. The slides have the others."],
  );
  const none = read({ brand: brandFolder({ logos: [{ ...LOGO, file: "", svg: "gone.svg" }] }) });
  assert.equal(none.logo, null);
  assert.deepEqual(
    words(none, "brand"),
    ["The brand folder names a logo file that is not there or no SVG or PNG: gone.svg. The slides have no logo; give one as logo."],
  );
});

test("a logo's name that leads out of the folder, is hidden or is one of the kit's own files opens nothing", symlinks, () => {
  const outside = path.join(dir, "outside.png");
  fs.writeFileSync(outside, png(8, 4));
  const at = brandFolder(
    {
      logos: [
        "../outside.png", outside, ".hidden.png", "brand.json", "a\\b.png", "a\u202eb.png", ".",
      ].map((file) => ({ ...LOGO, svg: "", file })),
    },
  );
  const got = read({ brand: at });
  assert.deepEqual([got.logo, got.keep.length], [null, 2]);
  assert.deepEqual(
    words(got, "brand"), ["The brand folder names 7 logo files outside itself, and a run takes only files that lie beside brand.json."],
  );
  const linked = brandFolder({ logos: [{ ...LOGO, svg: "", file: "link.png" }] });
  fs.symlinkSync(outside, path.join(linked, "link.png"));
  assert.equal(read({ brand: linked }).logo, null);
});

test("a logo by hand is told by its first bytes and goes into source/ by a name of the kit's, none takes the brand's away, and anything else is refused", () => {
  const file = path.join(folder({ "my logo.png": svg() }), "my logo.png");
  const got = read({ brand: brandFolder(), logo: file });
  assert.deepEqual([got.logoFile, got.logo.files.map(({ named, type }) => [named, type])], ["source/logo.svg", [["my logo.png", "svg"]]]);
  assert.deepEqual(got.keep.map((one) => one.file), ["source/brand/brand.json", "source/brand/_brand.yml", "source/logo.svg"]);
  const none = read({ brand: brandFolder(), logo: "none" });
  assert.deepEqual([none.logo, none.logoFile], [null, null]);
  refused(
    { logo: path.join(folder({ "a.jpg": Buffer.from([0xff, 0xd8, 0xff, 0xe0]) }), "a.jpg") },
    /a\.jpg is no logo the slides can have; give an SVG or a PNG file$/,
  );
  refused({ logo: path.join(dir, "no-logo.svg") }, /no such file$/);
  refused(
    { logo: path.join(folder({ "a.svg": svg(`<!--${" ".repeat(9 << 20)}-->`) }), "a.svg") }, /holds 9 MiB, and an \.svg may hold 8 MiB$/,
  );
});

test("a folder that holds no brand, one that is not there, a file of another name, JSON that is none and one that is a link are refused with what to give, and nothing of the file is quoted", symlinks, () => {
  refused({ brand: folder({ "BRAND.md": "x" }) }, /holds no brand\.json and no _brand\.yml; give the folder easybrandkit made$/);
  refused({ brand: path.join(dir, "no-such") }, /^There is no brand folder /);
  refused({ brand: path.join(folder({ "x.json": "{}" }), "x.json") }, /is neither a brand folder nor its brand\.json or _brand\.yml/);
  refused({ brand: folder({ "brand.json": '{"name": secret-word}' }) }, /^(?!.*secret).*it is not JSON at line 1, column 10/);
  refused({ brand: folder({ "brand.json": "[1]" }) }, /holds no brand; give the folder easybrandkit made$/);
  const at = folder({});
  fs.symlinkSync(path.join(brandFolder(), "brand.json"), path.join(at, "brand.json"));
  refused({ brand: at }, /it is a link; give the file it leads to$/);
});

test("without a new brand the earlier carousel's is taken with its logo, and a new one leaves the old fonts behind and says which of the things given for the old look went", () => {
  const old = brandFolder({ name: "Old" });
  const earlier = { call: {}, brand: old, fonts: null, logo: null, licenses: [] };
  assert.equal(read({ earlier }).name, "Old");
  assert.equal(read({ earlier, brand: brandFolder({ name: "New" }) }).name, "New");
  assert.equal(read({ earlier: { brand: null, fonts: null, logo: null, licenses: [] } }).name, "");
  // As easycarouselkit.js calls it: `given` is what call.js merged() left.
  const by = (call, more = {}) => {
    const before = { ...earlier, ...more.earlier, call };
    return words(
      read(
        {
          earlier: before, brand: more.brand === undefined ? brandFolder({ name: "New" }) : more.brand,
          given: merged(call, more.given || {}, { brand: more.brand !== null }),
        },
      ),
      "brand",
    );
  };
  const call = {
    for: ["x"], theme: "light", color: "#c02020", ground: "#f0f0f0", ink: "#101010", logo: "none", font: "Inter", sign: "@acme",
  };
  const gone = (names) => [`With the new brand, what was given for the earlier look went: ${names}. Give it again to keep it.`];
  assert.deepEqual(by(call), gone("color #c02020, ground #f0f0f0, ink #101010, logo none and font Inter"));
  assert.deepEqual(by(call, { given: { color: "#c02020", ground: "#ffffff", ink: "#101010", font: "Lora" } }), gone("logo none"));
  assert.deepEqual(
    by({ logo: "source/logo.svg" }, { earlier: { fonts: "/there/source/fonts" } }), gone("the logo's file and the font folder"),
  );
  assert.deepEqual([by({ sign: "@acme", theme: "light" }), by(call, { brand: null, given: { logo: "none" } })], [[], []]);
});
