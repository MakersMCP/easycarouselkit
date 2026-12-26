"use strict";

// What drawSlides refuses, the faults of all slides together, and what it says of letters
// that came from another font than the one meant.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { LIB, WITHOUT_CHROME } = require("./helpers");
const { probeFont } = require(path.join(LIB, "page"));
const { INTER, png } = require("./kits");
const { HOPLA, close, inter, jobOf, kitLook, open, picture, slidesDrawn } = require("./draw-helpers");

const chrome = { skip: WITHOUT_CHROME };
test.before(() => (WITHOUT_CHROME ? null : open()));
test.after(close);

const words = (many) => Array.from({ length: many }, (_, at) => ["water", "finds", "a", "way", "out"][at % 5]).join(" ");
const said = ({ notes }, about) => notes.filter((one) => one.about === about).map((one) => one.words);
const fontsOf = (faces, title = "Inter", body = "Inter") => ({
  ...HOPLA.fonts,
  title: { family: title, weight: 700 },
  body: { family: body, weight: 400, strong: 700 },
  faces,
  from: faces.length ? "fonts" : "computer",
});

test("the faults of all slides come together, each with its slide, its kind and its line", chrome, async () => {
  const outline = `# Water finds a way\n\n# text: Two\nShort.\n\n${words(300)}\n\n# list: Three\n- One\n- \uE9A5 and \uE9A6\n`;
  const { faults, slides } = await slidesDrawn(jobOf(outline));
  assert.deepEqual(
    faults.map(({ slide, line, kind }) => [slide, line, kind]),
    [
      [2, 6, "text"],
      [3, 10, "list"],
    ],
  );
  assert.match(faults[0].words, /^\d+ words too many, from "[a-z ]+" on; at the smallest size \d+ words fit under this large line$/);
  assert.match(
    faults[1].words,
    /^no font here has the letters .*U\+E9A5.* and .*U\+E9A6.*; write them another way, or give a font that has them as fonts$/,
  );
  assert.ok(slides.length < 3, "no picture is taken of the slides after a fault");
});

test("where words fit at 4:5 and not at 1:1 or 9:16, the fault says so, and nowhere else", chrome, async () => {
  const seen = new Set();
  for (const [shape, many] of [
    ["1:1", 60],
    ["1:1", 158],
    ["9:16", 158],
    ["1:1", 200],
    ["9:16", 200],
    ["4:5", 200],
  ]) {
    const outline = `# text: One\n${words(many)}`;
    const { faults } = await slidesDrawn(jobOf(outline, { shape }));
    if (!faults.length) continue;
    const at45 = (await slidesDrawn(jobOf(outline))).faults.length === 0;
    assert.equal(/; at 4:5 they fit$/.test(faults[0].words), at45, `${shape} ${many}: ${faults[0].words}`);
    seen.add(`${shape} ${at45}`);
  }
  assert.deepEqual([...seen].sort(), ["1:1 false", "1:1 true", "4:5 false", "9:16 false", "9:16 true"]);
});

test("a picture that could not be made ready leaves the faults alone to be looked for", chrome, async () => {
  const job = jobOf(`# Water\n\n# picture: Our workshop\n![A wall](wall.png)\n\n# text: Two\n${words(300)}`, {
    pictures: [["wall.png", null]],
  });
  const { faults, slides } = await slidesDrawn(job);
  assert.deepEqual([faults.length, faults[0].slide, slides, job.run.made.size], [1, 3, [], 0]);
});

test("a font file that begins as one and is cut off or damaged further in stops the run by its name, before any slide is drawn", chrome, async () => {
  const whole = fs.readFileSync(INTER);
  const turned = Buffer.from(whole);
  turned[turned.length >> 1] ^= 0xff;
  const noise = Buffer.concat([Buffer.from("wOF2"), Buffer.from(Array.from({ length: 5000 }, (_, at) => (at * 48271) % 251))]);
  const [sound] = HOPLA.fonts.faces;
  const help = "Make the font folder again with easyfontkit";
  for (const bytes of [whole.subarray(0, 9000), turned, noise]) {
    const faces = [{ ...sound, weight: "400" }, { ...sound, weight: "700", file: "source/fonts/bold.woff2", bytes }];
    const job = jobOf("# Find the leak\n\n# Two\nof it", { brand: { fonts: fontsOf(faces) } });
    await assert.rejects(slidesDrawn(job), { name: "Faults", message: `Chrome cannot read the font file bold.woff2: it is cut off or damaged. ${help}` });
    assert.deepEqual([...job.run.made.keys()], []);
  }
  const both = ["a", "b"].map((name, at) => ({ ...sound, weight: ["400", "700"][at], file: `source/fonts/${name}.woff2`, bytes: turned }));
  await assert.rejects(
    slidesDrawn(jobOf("# text: Find the leak\nunder the sink", { brand: { fonts: fontsOf(both) } })),
    { message: `Chrome cannot read the font files a.woff2 and b.woff2: they are cut off or damaged. ${help}` },
  );
});

test("a letter that a font given has is no fault, and those of another font are named with it", chrome, async () => {
  const other = {
    ...inter("Noto Sans Arabic"),
    file: "source/fonts/arabic.ttf",
    mime: "font/ttf",
    format: "truetype",
    bytes: probeFont("Hopla Naskh", 500),
  };
  const fonts = fontsOf([inter("Inter"), other]);
  const got = await slidesDrawn(jobOf("# الماء يجد طريقه\n\n# text: Night\nالماء", { brand: { fonts }, lang: "ar", dir: "rtl" }));
  assert.deepEqual(got.faults, []);
  assert.deepEqual(said(got, "font"), [
    "Inter does not have every letter of these words, so some are drawn in another font: ا ل م ء ي ج د ط ر ق ه from Hopla Naskh.",
  ]);
  // Each slide has letters none before it had, in two weights: of the second Chrome tells no
  // font at all where it is asked before the page is laid out again.
  const letters = [..."ابتثجحخدذرزسشصضطظعغفقكلمنهوي"];
  const deck = Array.from({ length: 14 }, (_, at) => `# text: ${letters[at * 2]}\n${letters[at * 2 + 1]}`).join("\n\n");
  const each = await slidesDrawn(jobOf(deck, { brand: { fonts }, lang: "ar", dir: "rtl" }));
  assert.match(said(each, "font").join(), /another font: (?:. ){12}and 16 more from Hopla Naskh\.$/);
  const own = { ...other, family: "Hopla Naskh" };
  const all = await slidesDrawn(jobOf("# \uE9A5", { brand: { fonts: fontsOf([own], "Hopla Naskh", "Hopla Naskh") } }));
  assert.deepEqual([all.faults, said(all, "font")], [[], []]);
});

test("a font that is not on the computer is named with the one that drew the words", chrome, async () => {
  const { faults, notes, look, slides } = await slidesDrawn(
    jobOf("# Water finds a way\n\n# text: Two\nA line.", {
      brand: { fonts: fontsOf([], "Hopla Grotesk Nowhere", "Hopla Grotesk Nowhere") },
    }),
  );
  assert.deepEqual([faults, notes.length], [[], 1]);
  const [, drew] =
    /^The font Hopla Grotesk Nowhere is not on this computer, so the slides use (.+)\. easyfontkit brings the font files of a site\.$/.exec(
      notes[0].words,
    );
  assert.ok(drew && !/Nowhere/.test(drew));
  assert.deepEqual([look.fonts[0].family === "Hopla Grotesk Nowhere", look.fonts[0].file, slides[0].fonts.length], [false, null, 1]);
});

test("letters of another script stand behind the brand's own font, and behind the system's where that may be missing", chrome, async () => {
  const stands = [];
  const look = { ...kitLook, slide: (slide, brand, ...more) => stands.push(brand.stand) && kitLook.slide(slide, brand, ...more) };
  for (const faces of [[inter("Inter")], []]) {
    await slidesDrawn(jobOf("# الماء 水漏れを", { brand: { fonts: fontsOf(faces) }, lang: "ar", dir: "rtl" }), look);
  }
  assert.match(stands[0], /^"Noto Sans Arabic".*"Noto Sans CJK JP".*, system-ui$/);
  // The Japanese families stand before the system's where its first font is one of them.
  assert.match(stands[1], /^(?:"Noto Sans CJK JP".*, )?system-ui, "Noto Sans Arabic"/);
  assert.match(stands[1], /"Noto Sans CJK JP"/);
});
