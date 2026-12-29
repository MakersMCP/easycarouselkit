"use strict";

// The fonts of a brand: out of a font folder, off this computer, or the system's; the
// weights of the words; and what source/ keeps of them. fonts.css is read by
// lib/fontscss.js.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { LIB, dir, inTime } = require("./helpers");
const { within, sq } = require("./chrome-helpers");
const { INTER, INTER_TTF, folder, brandFolder, fontFolder } = require("./kits");
const { readBrand, onComputer, askedConfig, siteOf, titleWeight, bodyWeights } = require(path.join(LIB, "brand"));
const { readFontsCss, licenseOf } = require(path.join(LIB, "fontscss"));

const symlinks = { skip: process.platform === "win32" && "a link needs a right there" };
const none = (families) => new Map(families.map((family) => [family, null]));
const all = (families) => new Map(families.map((family) => [family, family]));
const read = (ask, look = none) => readBrand(ask, { look });
const words = (got) => got.notes.filter((one) => one.about === "font").map((one) => one.words);
const inter = fs.readFileSync(INTER);
const OPEN = {
  key: "acmedisplay", name: "Acme Display", cssNames: ["AcmeD"], host: "acme.example",
  license: {
    status: "open", name: "OFL-1.1", url: "https://openfontlicense.org", maker: "Acme\nType", copyright: "Copyright 2020\r\nAcme",
    basis: "the file names it", text: "long",
  },
  free: [{ family: "Inter", from: "Google Fonts", license: "OFL-1.1", id: "inter" }],
};

test("a font folder gives the family of its headings for the large words and that of its text for the others, all their files once, and the license facts", () => {
  const at = fontFolder(
    [
      ["Acme Display", "100 900"], ["Acme Display", "400", "second.woff2", "  unicode-range: U+0100-024F, U+1E??;"], ["Acme Text", "400"],
      ["Acme Text", "700", "bold.woff2"], ["Icons", "400", "icons.woff2"],
    ],
    {
      roles: { heading: "Acme Display", body: "acme text" }, families: [OPEN],
      files: { "files/second.woff2": inter, "files/bold.woff2": inter, "files/icons.woff2": inter },
    },
  );
  const { fonts, keep, notes } = read({ fonts: at });
  assert.deepEqual(
    [fonts.title, fonts.body, fonts.from, fonts.wanted, notes],
    [{ family: "Acme Display", weight: 700 }, { family: "Acme Text", weight: 400, strong: 700 }, "fonts", null, []],
  );
  assert.deepEqual(
    fonts.faces.map(({ family, weight, range, file }) => [family, weight, range, file]),
    [
      ["Acme Display", "100 900", null, "source/fonts/inter.woff2"],
      ["Acme Display", "400", "U+0100-024F, U+1E??", "source/fonts/second.woff2"], ["Acme Text", "400", null, "source/fonts/inter.woff2"],
      ["Acme Text", "700", null, "source/fonts/bold.woff2"],
    ],
  );
  assert.deepEqual(
    { ...fonts.faces[0], bytes: null },
    {
      family: "Acme Display", weight: "100 900", style: "normal", stretch: null, range: null, mime: "font/woff2", format: "woff2",
      file: "source/fonts/inter.woff2", bytes: null,
    },
  );
  assert.deepEqual(fonts.faces[0].bytes, inter);
  assert.deepEqual(
    keep.map((one) => one.file),
    [
      "source/fonts/inter.woff2", "source/fonts/second.woff2", "source/fonts/bold.woff2", "source/fonts/fonts.css",
      "source/fonts/fonts.json",
    ],
  );
  assert.deepEqual(fonts.licenses, [
    {
      family: "Acme Display", status: "open", name: "OFL-1.1", url: "https://openfontlicense.org", maker: "Acme Type",
      from: "acme.example",
      free: { family: "Inter", from: "Google Fonts", license: "OFL-1.1" },
    },
  ]);
});

test("what source/fonts gets is a font folder again: read once more it gives the same fonts and the same licenses", () => {
  const at = fontFolder(
    [['O\\"Hara; Sans', "100 900", "a (1).woff2", "  font-stretch: 75% 100%;"], ["Acme Text", "400", "inter.ttf"]],
    {
      roles: { heading: 'O\\"Hara; Sans', body: "Acme Text" }, families: [{ ...OPEN, name: "Acme Text" }],
      files: { "files/a (1).woff2": inter, "files/inter.ttf": fs.readFileSync(INTER_TTF) },
    },
  );
  // A name CSS would end at has no use in a page: the kit's own rule refuses it.
  assert.equal(words(read({ fonts: at }))[0], "fonts.css has a family by a name no font can have, and the slides do without.");
  const plain = fontFolder(
    [["Hara Sans", "100 900", "a (1).woff2", "  font-stretch: 75% 100%;"], ["Acme Text", "400", "inter.ttf"]],
    {
      roles: { heading: "Hara Sans", body: "Acme Text" }, families: [{ ...OPEN, name: "Acme Text" }],
      files: { "files/a (1).woff2": inter, "files/inter.ttf": fs.readFileSync(INTER_TTF) },
    },
  );
  const first = read({ fonts: plain });
  assert.deepEqual(
    [first.fonts.faces[0].stretch, first.fonts.faces.map((one) => [one.file, one.format])],
    ["75% 100%", [["source/fonts/a-1.woff2", "woff2"], ["source/fonts/inter.ttf", "truetype"]]],
  );
  const again = folder(Object.fromEntries(first.keep.map(({ file, bytes }) => [path.posix.relative("source/fonts", file), bytes])));
  const second = read({ fonts: again });
  assert.deepEqual(second.fonts, first.fonts);
  assert.deepEqual(second.keep, first.keep);
  // The same by a carousel that is changed, whose own facts are taken where no fonts.json lies there.
  fs.rmSync(path.join(again, "fonts.json"));
  assert.deepEqual(
    read({ earlier: { brand: null, fonts: again, logo: null, licenses: [first.fonts.licenses[0]] } }).fonts.licenses, first.fonts.licenses,
  );
});

test("the brand's own names choose in a font folder whose roles say nothing, one font by hand is for all words, and a family with no file gives way to one with", () => {
  const faces = [["Acme Text", "400"], ["Acme Display", "700"]];
  const got = (more, ask = {}) => {
    const { title, body } = read({ fonts: fontFolder(faces, more), ...ask }).fonts;
    return [title.family, body.family];
  };
  assert.deepEqual(got({}, { brand: brandFolder({ logos: [] }) }), ["Acme Display", "Acme Text"]);
  assert.deepEqual(got({}), ["Acme Text", "Acme Text"]);
  assert.deepEqual(got({ roles: { heading: "Not Saved", body: "Acme Display" } }), ["Acme Display", "Acme Display"]);
  assert.deepEqual(
    got({ roles: { heading: "Acme Display", body: "Acme Text" } }, { given: { font: "acme text" } }), ["Acme Text", "Acme Text"],
  );
});

test("the weights of the words are those a font has: of every weight 700, 450 and 650, else bold with 500 or 400, and never one that Chrome would have to make up", () => {
  const faces = (...weights) => weights.map((weight) => ({ weight: Array.isArray(weight) ? weight : [weight, weight] }));
  const of = (...weights) => [titleWeight(faces(...weights)), ...Object.values(bodyWeights(faces(...weights)))];
  assert.deepEqual(of([100, 900]), [700, 450, 650]);
  assert.deepEqual(of([300, 800]), [700, 450, 650]);
  assert.deepEqual(of(400, 600, 700, 800), [700, 400, 700]);
  assert.deepEqual(of(300, 400, 500, 700), [700, 500, 700]);
  assert.deepEqual(of(400), [400, 400, 400]);
  assert.deepEqual(of(900), [900, 900, 900]);
  assert.deepEqual(of(400, 800, 900), [800, 400, 800]);
  assert.deepEqual(of(200, 300), [300, 300, 300]);
  assert.deepEqual(of([400, 600]), [600, 500, 600]);
  // An italic is no upright: its bold says nothing of the other's.
  const at = fontFolder([["Acme", "400"], ["Acme", "700"]], { files: {} });
  fs.writeFileSync(
    path.join(at, "fonts.css"),
    fs.readFileSync(path.join(at, "fonts.css"), "utf8").replace(/700;\n {2}font-style: normal/, "700;\n  font-style: italic"),
  );
  const got = read({ fonts: at });
  assert.deepEqual([got.fonts.title.weight, got.fonts.faces.map((face) => face.style)], [400, ["normal", "italic"]]);
  assert.deepEqual(words(got), ["Acme has no bold file in the font folder, so the large words have its weight 400."]);
});

test("a font file that is not there, that leads out of the folder and that is none is said by its name and left out, and the others are drawn with", symlinks, () => {
  const outside = path.join(dir, "outside.woff2");
  fs.writeFileSync(outside, inter);
  const at = fontFolder(
    [
      ["Acme", "400"], ["Acme", "500", "gone.woff2"], ["Acme", "600", "../../outside.woff2"], ["Acme", "700", "link.woff2"],
      ["Acme", "800", "page.woff2"], ["Acme", "900", "page.woff2"],
    ],
    { files: { "files/page.woff2": "<!doctype html>" } },
  );
  fs.symlinkSync(outside, path.join(at, "files/link.woff2"));
  const got = read({ fonts: at });
  assert.deepEqual(got.fonts.faces.map((face) => face.weight), ["400"]);
  assert.deepEqual(words(got).slice(0, 3), [
    "fonts.css names a font file that is not there: files/gone.woff2. The slides do without.",
    "fonts.css names 2 font files outside its own folder or through links: files/../../outside.woff2 and others. A run takes only those that lie beside fonts.css, where easyfontkit saves them.",
    "fonts.css names a file that is no font: files/page.woff2. The slides do without.",
  ]);
});

test("the source of a face is read as a browser reads it: its first file that can be had, no address and nothing held in the text itself", () => {
  const css = `@import url("https://fonts.example/x.css");
/* @font-face { font-family: No; src: url(files/inter.woff2) } */
@FONT-FACE { font-family: Brand\\;X, "No"; src: url(files/inter.woff2) }
@font-face { FONT-FAMILY: Two  Words; src: local("x"), url(https://a.example/f.woff2), url(//a.example/f.woff2), url("data:font/woff2;base64,AA=="), url( files/a\\(1\\).woff2 ) format("woff2"); font-weight: bold; unicode-range: U+0-FF; }
@font-face { font-family: 'Enc'; src: url("files/a%281%29.woff2"); font-weight: 1e9 40; unicode-range: U+0-FF; } body{background:red}; unicode-range: x }
@supports (x) { @font-face { font-family: "In"; src: url("files/inter.woff2"); font-stretch: expression(1) } }
:root { --font-heading: 'Two Words', serif }
@font-face { font-family: "Never closed; src: url(files/inter.woff2)`;
  const got = readFontsCss(folder({ "fonts.css": css, "files/inter.woff2": inter, "files/a(1).woff2": inter }));
  assert.deepEqual(
    got.faces.map(({ family, name, weight, range, stretch }) => [family, name, weight, range, stretch]),
    [
      ["Two Words", "files/a(1).woff2", [700, 700], "U+0-FF", null], ["Enc", "files/a(1).woff2", [40, 40], "U+0-FF", null],
      ["In", "files/inter.woff2", [400, 400], null, null],
    ],
  );
  assert.deepEqual([got.roles, got.kit], [{ heading: "Two Words" }, null]);
  for (const text of [`${"@font-face{src:url(".repeat(100_000)}${"{".repeat(100_000)}`, `${"\\".repeat(200_001)}${"url(".repeat(50_000)}`]) {
    const at = folder({ "fonts.css": text });
    assert.ok(inTime(2500, () => readFontsCss(at)), text.slice(0, 20));
  }
});

test("where fonts.json is not there, cannot be read or does not know the family, no license is made up, in the look and in source/, and one that cannot be read is said", () => {
  const unread = "The fonts.json of the font folder cannot be read as one easyfontkit wrote, so no license of its fonts is told.";
  for (const [json, said] of [
    [null, []], ['{"families": [', [unread]], ["[]", [unread]], ["3", [unread]], ["\u0000\u0001", [unread]], ['{"families":[]}', []],
    [JSON.stringify({ families: [{ ...OPEN, name: "Another", cssNames: [] }] }), []],
  ]) {
    const at = fontFolder([["Acme", "100 900"]]);
    if (json === null) fs.rmSync(path.join(at, "fonts.json"));
    else fs.writeFileSync(path.join(at, "fonts.json"), json);
    const got = read({ fonts: at });
    assert.deepEqual([got.fonts.licenses, words(got)], [[], said], json);
    assert.ok(!got.keep.some(({ file }) => file === "source/fonts/fonts.json"), json);
  }
});

test("a file given as fonts that is no fonts.css is refused in words that quote nothing of it, and one by another name with a font in it is taken", () => {
  const at = fontFolder([["Acme", "100 900"]], { files: { "brand.json": '{"API": "SECRETVALUE1"}' } });
  assert.throws(() => read({ fonts: path.join(at, "brand.json") }), {
    name: "Faults", message: `${path.join(at, "brand.json")} is neither a font folder nor its fonts.css; give the folder easyfontkit made`,
  });
  fs.copyFileSync(path.join(at, "fonts.css"), path.join(at, "mine.css"));
  assert.equal(read({ fonts: path.join(at, "mine.css") }).fonts.title.family, "Acme");
});

test("fonts.json is read by its own members alone, and one that says something else tells no license", () => {
  assert.equal(
    licenseOf(JSON.parse('{"families":[{"name":"X","__proto__":{}},null,3,{"name":["Acme"]},{"cssNames":"Acme"}]}'), "Acme"), null,
  );
  assert.equal(licenseOf(JSON.parse('{"families":{"0":1}}'), "Acme"), null);
  assert.equal(licenseOf(Object.create({ families: [{ name: "Acme" }] }), "Acme"), null);
  assert.deepEqual(
    licenseOf(JSON.parse('{"families":[{"name":"ACME ","license":[],"free":[{"family":7}]}]}'), "Acme"),
    { family: "Acme", status: "unknown", name: "", url: "", maker: "", from: "", free: null },
  );
  assert.equal(licenseOf({ families: [{ name: "A", license: { name: `${"x".repeat(400)}\u202e` } }] }, "A").name.length, 300);
});

test("the brand's fonts are taken by their names where this computer has them; where it has not, the answer says which, what is drawn with, and the call that brings them", () => {
  const brand = brandFolder({ logos: [] });
  const system = {
    title: { family: "system-ui", weight: 700 }, body: { family: "system-ui", weight: 500, strong: 700 }, faces: [], licenses: [],
  };
  assert.deepEqual(
    read({ brand }, all).fonts,
    {
      title: { family: "Acme Display", weight: 700 }, body: { family: "Acme Text", weight: 500, strong: 700 }, from: "computer",
      wanted: null, faces: [], licenses: [],
    },
  );
  const gone = read({ brand });
  assert.deepEqual(gone.fonts, { ...system, from: "system", wanted: "Acme Display" });
  assert.deepEqual(
    words(gone),
    [
      'The brand\'s fonts Acme Display and Acme Text are not on this computer, so the slides use the system\'s font. easyfontkit brings the font files: {"url": "www.acme.example"}.',
    ],
  );
  const one = read({ brand }, () => new Map([["Acme Display", null], ["Acme Text", "Acme Text"]]));
  assert.deepEqual([one.fonts.title.family, one.fonts.body.family, one.fonts.wanted], ["Acme Text", "Acme Text", "Acme Display"]);
  assert.deepEqual(
    words(one),
    [
      'The brand\'s font Acme Display is not on this computer, so the slides use Acme Text for all words. easyfontkit brings the font files: {"url": "www.acme.example"}.',
    ],
  );
  const alike = read({ given: { font: "Arial" } }, () => new Map([["Arial", "Liberation Sans"]]));
  assert.deepEqual(
    [alike.fonts.title.family, alike.fonts.from, words(alike)],
    ["Liberation Sans", "computer", ["Arial is not on this computer, so the slides use Liberation Sans, whose letters are as wide."]],
  );
});

test("a brand without a font and one whose font is the system's own have the system's with nothing said, and a font by hand that is nowhere is said", () => {
  const silent = (fonts) => read({ brand: brandFolder({ fonts, logos: [] }, { "_brand.yml": "meta:\n  name: Acme\n" }) });
  for (const fonts of [{}, { heading: "", body: null }, { heading: "-apple-system", body: "sans-serif" }]) assert.deepEqual(
    [silent(fonts).fonts.from, silent(fonts).fonts.wanted, words(silent(fonts))], ["system", null, []],
  );
  // A name with signs no font has goes into no page.
  assert.equal(silent({ heading: 'A";}x{', body: "B\u202e" }).fonts.from, "system");
  assert.deepEqual(
    words(read({ given: { font: "Averta" } })),
    ["The font Averta is not on this computer, so the slides use the system's font. easyfontkit brings the font files of a site."],
  );
  assert.deepEqual(
    words(read({ given: { font: "Averta" }, fonts: fontFolder([["Acme", "400 700"]]) })),
    [
      "The font Averta is neither in the font folder nor on this computer, so the slides use the system's font. easyfontkit brings the font files of a site.",
    ],
  );
});

test("a font folder without a font file sends to this computer for the fonts it names", () => {
  const got = read({ fonts: folder({ "fonts.css": ':root { --font-body: "Lato", sans-serif; --font-body-free: "Tinos" }' }) }, all);
  assert.deepEqual(
    [got.fonts.title.family, got.fonts.from, words(got)],
    ["Lato", "computer", ["The font folder has no font file a page can have. Its fonts are looked for on this computer."]],
  );
  assert.throws(
    () => read({ fonts: folder({ "FONTS.md": "x" }) }),
    (err) => err.faults && /holds no fonts\.css; give the folder easyfontkit made, or its fonts\.css$/.test(err.message),
  );
  assert.throws(
    () => read({ fonts: path.join(dir, "no-fonts") }),
    (err) => err.faults && /^There is no font folder .*no-fonts; give the folder easyfontkit made$/.test(err.message),
  );
});

test("the call that brings the fonts names a site by its host alone, and none for an address of this computer or one that is none", () => {
  const site = (url) => siteOf({ url });
  assert.deepEqual(
    ["https://www.hopla.example/a?b=c", "http://user:pass@x-y.co.example:81/", "https://xn--bcher-kva.example/"].map(site),
    ["www.hopla.example", "x-y.co.example", "xn--bcher-kva.example"],
  );
  for (const url of [
    "http://127.0.0.1:8932/", "http://localhost/", "http://[::1]/", "http://printer.local/", "file:///etc/passwd", "acme.example",
    'https://a"b.example', 7, undefined,
  ]) assert.equal(site(url), "", String(url));
});

test("a new brand leaves the fonts of the earlier carousel behind, and new fonts leave its brand", () => {
  const earlier = { call: {}, brand: brandFolder(), fonts: fontFolder([["Old", "400"]]), logo: null, licenses: [] };
  assert.equal(read({ earlier }).fonts.title.family, "Old");
  assert.equal(read({ earlier, brand: brandFolder() }).fonts.from, "system");
  const got = read({ earlier, fonts: fontFolder([["New", "700"]]) });
  assert.deepEqual([got.fonts.title.family, got.name], ["New", "Acme"]);
});

test("font files that come to more than a carousel takes are refused before they go into a page", () => {
  const at = fontFolder([["Acme", "300", "a.woff2"], ["Acme", "400", "b.woff2"], ["Acme", "700", "c.woff2"]]);
  for (const name of ["a", "b", "c"]) {
    fs.writeFileSync(path.join(at, `files/${name}.woff2`), inter);
    fs.truncateSync(path.join(at, `files/${name}.woff2`), 45 << 20);
  }
  assert.throws(
    () => read({ fonts: at }),
    (err) => err.faults && /^The font files of Acme come to more than 128 MiB; give a font folder with fewer weights$/.test(err.message),
  );
});

test("fontconfig is asked by a file of the kit's own in a folder that goes, with no name of a family on the command line", {
  skip: process.platform !== "linux" && "Linux's fontconfig",
}, async () => {
  const at = folder({ tmp: "x" });
  const tmp = path.join(at, "room");
  fs.mkdirSync(tmp, { mode: 0o700 });
  const seen = path.join(at, "seen");
  fs.mkdirSync(path.join(at, "bin"));
  // Answers with a family whose names it has two of, one with a comma in it.
  fs.writeFileSync(
    path.join(at, "bin", "fc-match"),
    `#!/bin/sh\nprintf '%s|' "$@" >> ${sq(seen)}\ncat "$FONTCONFIG_FILE" >> ${sq(seen)}\ngrep -q 'A &amp; B' "$FONTCONFIG_FILE" && printf '%s' 'Other,A & B' && exit\ngrep -q 'Tinos' "$FONTCONFIG_FILE" && printf 'Tinos' && exit\nprintf 'Noto Sans'\n`,
    { mode: 0o755 },
  );
  const { forgetPrograms } = require(path.join(LIB, "program"));
  await within({ PATH: `${path.join(at, "bin")}:${process.env.PATH}`, TMPDIR: tmp }, () => {
    forgetPrograms();
    assert.deepEqual([...onComputer(["A & B", "Times", "Averta"])], [["A & B", "A & B"], ["Times", "Tinos"], ["Averta", null]]);
    // Nobody can say on another system: the drawing finds out.
    assert.deepEqual([...onComputer(["Averta"], { platform: "darwin" })], [["Averta", "Averta"]]);
  });
  forgetPrograms();
  assert.match(fs.readFileSync(seen, "utf8"), /^-f\|%\{family\}\|easycarouselkitasked\|<\?xml/);
  assert.deepEqual(fs.readdirSync(tmp), []);
  assert.match(askedConfig("<b>", "/etc/x&y"), /<string>&lt;b&gt;<\/string>[^]*<include ignore_missing="no">\/etc\/x&amp;y<\/include>/);
});

test("this computer's own fontconfig knows a family it has and one it has not", {
  skip: (process.platform !== "linux" || !require(path.join(LIB, "program")).findProgram("fc-match") || !require(path.join(LIB, "program")).findProgram("fc-list")) && "needs fontconfig",
}, () => {
  const { stdout } = require("node:child_process").spawnSync(
    "fc-list", ["-f", "%{family[0]}\n", ":lang=en:outline=True"], { encoding: "utf8" },
  );
  const family = stdout.split("\n").find((name) => /^[\w ]+$/.test(name));
  if (!family) return;
  assert.deepEqual([...onComputer([family, "No Such Family 7"])], [[family, family], ["No Such Family 7", null]]);
});
