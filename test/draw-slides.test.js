"use strict";

// What drawSlides gives: the files and the notes. draw-faults.test.js has the faults, and what is
// said of a font.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { dir, LIB, WITHOUT_CHROME, withParams } = require("./helpers");
const { measure } = require(path.join(LIB, "picturefile"));
const { png, svg, YML, brandFolder } = require("./kits");
const { HOPLA, close, inter, jobOf, open, picture, planted, slidesDrawn, textOfPdf } = require("./draw-helpers");

const chrome = { skip: WITHOUT_CHROME };
test.before(() => (WITHOUT_CHROME ? null : open()));
test.after(close);

const said = ({ notes }, about) => notes.filter((one) => one.about === about).map((one) => one.words);

test("each slide is a PNG of its size, with its lines, and a JPEG beside it where a place asks for one", chrome, async () => {
  const job = jobOf("# Water finds a way\n\n# text: Soft\u00ad ly now\nA pipe that drips is heard at night.\n", {
    places: ["tiktok"],
    shape: "9:16",
  });
  const { faults, notes, slides, look } = await slidesDrawn(job);
  assert.deepEqual([faults, notes], [[], []]);
  assert.deepEqual([...job.run.made.keys()], ["01.png", "jpg/01.jpg", "02.png", "jpg/02.jpg"]);
  for (const { file, bytes, jpg } of slides) {
    for (const [name, type] of [
      [file, "png"],
      [jpg.file, "jpeg"],
    ]) {
      const { width, height } = measure(job.run.made.get(name), type);
      assert.deepEqual([width, height], [1080, 1920], name);
    }
    assert.equal(bytes, job.run.made.get(file).length);
  }
  assert.deepEqual(
    slides.map(({ number, kind, pictures, fonts }) => [number, kind, pictures, fonts]),
    [
      [1, "cover", [], ["Inter"]],
      [2, "text", [], ["Inter"]],
    ],
  );
  assert.equal(slides[0].lines.map(({ text }) => text).join(" "), "Water finds a way");
  assert.ok(slides[0].lines.every(({ size }) => size >= 51));
  const license = HOPLA.fonts.licenses[0];
  const file = "source/fonts/inter.woff2";
  assert.deepEqual(look, {
    ground: "#fff9f5",
    ink: "#1b1210",
    color: "#ff4a1c",
    theme: "light",
    logo: "source/logo.svg",
    fonts: [
      { family: "Inter", weight: 700, file, license },
      { family: "Inter", weight: 400, file, license },
    ],
  });
  const plain = jobOf("# Water finds a way\n");
  assert.equal((await slidesDrawn(plain)).slides[0].jpg, null);
  assert.deepEqual([...plain.run.made.keys()], ["01.png"]);
});

test("a slide whose PNG is larger than a chosen place takes has a JPEG as well, and no other slide has", chrome, async () => {
  // Noise, as a PNG of a photo is large by its grain.
  let seed = 7;
  const grain = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >> 16) & 255;
  const wall = picture("wall.png", 1080, 1350, { bytes: png(1080, 1350, () => [grain(), grain(), grain(), 255]) });
  const outline = '# picture:\n![x](wall.png "fill")\n\n# text: Two\nA line.';
  const files = async (places) => {
    const job = jobOf(outline, { places, pictures: [["wall.png", wall]] });
    await slidesDrawn(job);
    return [...job.run.made.keys()];
  };
  assert.deepEqual(await files(["bluesky"]), ["01.png", "jpg/01.jpg", "02.png"]);
  assert.deepEqual(await files(["instagram"]), ["01.png", "02.png"]);
});

test("pictures drawn larger than they are, cut pictures, long words are told, each once for the deck", chrome, async () => {
  const pictures = [
    ["small.png", picture("small.png", 600, 600, { own: [300, 300] })],
    ["wide.png", picture("wide.png", 2400, 1000, { own: [6000, 2500] })],
    ["fine.png", picture("fine.png", 2400, 2400)],
  ];
  const outline =
    '# picture: Small\n![x](small.png)\n\n# picture:\n![x](wide.png "fill")\n\n# picture: Fine\n![x](fine.png)\n\n' +
    "# text: Ein Tag als Donaudampfschifffahrtskapitän auf See\n";
  const got = await slidesDrawn(jobOf(outline, { pictures }));
  assert.deepEqual(got.faults, []);
  const about = said(got, "picture");
  assert.equal(
    about[0],
    "Too few pixels: small.png (slide 1) has 300 x 300 pixels and is drawn 1,035 x 1,035; one of at least that size is sharp.",
  );
  assert.match(
    about[1],
    /^Cut away, as "fill" asks for: \d+% of wide\.png on slide 2 \(left and right\)\. Look whether what matters is still there\.$/,
  );
  assert.equal(about.length, 2);
  assert.match(
    said(got, "words").join(),
    /^"Donaudampfschifffahrtskapitän" on slide 4 is so long that it has a line and a size of its own; a soft hyphen/,
  );
  assert.deepEqual(
    got.slides.map(({ pictures: names }) => names),
    [["small.png"], ["wide.png"], ["fine.png"], []],
  );
});

// What most people have, a page's picture of 1200 x 630 and a phone's screenshot, is between
// one and one and a half times its place: sharp in every PNG, so nothing is said of it.
test("a picture is small only where it is drawn larger than it is, by the pixels of its own file", chrome, async () => {
  const drawnAt = async (own, outline = "# picture: Our workshop\n![x](wall.png)") => {
    const pictures = [["wall.png", picture("wall.png", ...own.map((side) => side * 2), { own })]];
    const [words = ""] = said(await slidesDrawn(jobOf(outline, { pictures })), "picture");
    return words;
  };
  assert.equal(await drawnAt([1200, 630]), "");
  assert.equal(await drawnAt([1080, 567]), "");
  assert.match(await drawnAt([1060, 556]), /has 1,060 x 556 pixels and is drawn 1,080 x 567; one of at least that size is sharp\.$/);
  // Cut to its place, a picture is drawn larger than what is seen of it: its height counts here.
  const fill = '# picture:\n![x](wall.png "fill")';
  assert.equal(
    await drawnAt([2600, 1400], fill),
    'Cut away, as "fill" asks for: 57% of wall.png on slide 1 (left and right). Look whether what matters is still there.',
  );
  assert.match(
    await drawnAt([2400, 1300], fill),
    /^Too few pixels: wall\.png \(slide 1\) has 2,400 x 1,300 pixels and is drawn 2,4\d\d x 1,350;/,
  );
});

// A color by hand like the ground went without a word, and carousel.json named it all the same.
// And it said so of a color that was the ground itself, which every slide had; and nothing of one
// for which the slides had no field.
test("a color by hand that is on no slide is told with what helps, unless it is the page's own", chrome, async () => {
  const given = async (color, { outline = "# Water finds a way\n", sign = null, ...brand } = {}) => {
    const own = { name: "", ground: "#ffffff", ink: "#111111", color, colors: [{ hex: color, role: "given" }], ...brand };
    const { look, ...got } = await slidesDrawn(jobOf(outline, { logo: null, sign, brand: own }));
    return [said({ ...got }, "brand"), look.color, look.theme];
  };
  const helps = 'Give it as "ground" to have the page in it.';
  assert.deepEqual(await given("#1c1c1c", { theme: "dark" }), [
    [`The color #1c1c1c can hardly be told from the ground #111111, so no slide has it. ${helps}`], null, "dark",
  ]);
  assert.deepEqual(await given("#111111", { theme: "dark" }), [[], null, "dark"]);
  assert.deepEqual(await given("#ff7a1c", { outline: "# quote:\n> Water finds a way\n" }), [
    [`No slide has the color #ff7a1c, as this slide has one field. ${helps}`], "#ff7a1c", "light",
  ]);
  assert.deepEqual(await given("#ff7a1c"), [[], "#ff7a1c", "light"]);
  // With a theme it is not of, a ground becomes the color of the words, so the advice is to leave that out.
  const quotes = "# quote:\n> Water finds a way\n\n# quote:\n> and takes it\n";
  assert.deepEqual((await given("#fff4e0", { outline: quotes, theme: "dark", themed: true }))[0], [
    'No slide has the color #fff4e0, as each of these slides has one field. Give it as "ground", without "theme", to have the page in it.',
  ]);
  // A page that is dark by its ground alone: nobody gave a theme that could be left out.
  assert.deepEqual((await given("#fff4e0", { outline: quotes, ground: "#111111", ink: "#ffffff", theme: "dark" }))[0], [
    'No slide has the color #fff4e0, as each of these slides has one field. Give it as "ground" to have the page in it.',
  ]);
  // Two fields, and neither is it, as the small sign cannot be read there. It was said to be one.
  const signed = { outline: "# text: Water finds a way\nand takes it", sign: "@hopla", ink: "#3a3a3a" };
  assert.deepEqual((await given("#8a7f78", signed))[0], [
    `No slide has the color #8a7f78, as the small words or the picture on these slides could not be seen on it. ${helps}`,
  ]);
  // A brand's own color was not asked for, so nothing is told of it.
  const own = await slidesDrawn(jobOf("# quote:\n> Water finds a way\n", { logo: null, brand: { name: "" } }));
  assert.deepEqual([said(own, "brand"), own.look.color], [[], "#ff4a1c"]);
});

test("a drawing in dark lines that a dark carousel had to put on a light field is named once, with every slide", chrome, async () => {
  const lines = (name) => [name, picture(name, 1200, 1200, { clear: true, color: [43, 43, 43, 255] })];
  const outline = "# picture: Shut the door\n![x](door.png)\n\n# picture:\n![x](oven.png)\n\n# Come by\nhopla.example";
  const brand = { name: "", ground: "#111111", ink: "#ffffff", color: null, theme: "dark" };
  const got = await slidesDrawn(jobOf(outline, { logo: null, brand, pictures: [lines("door.png"), lines("oven.png")] }));
  const helps = "With light lines, or a ground of its own, such a picture keeps its slide dark.";
  assert.deepEqual(got.notes, [{
    about: "picture", slide: 1, line: null,
    words: `Too dark to be seen on a dark field, so on a light one: door.png (slide 1) and oven.png (slide 2). ${helps}`,
  }]);
});

test("slides without the logo are named in one note", chrome, async () => {
  const without = (word) => planted(`if (section.textContent.includes("${word}")) got.logo = false`);
  const outline = "# Water\n\n# text: Air\n\n# text: Fire\nAir\n\n# text: Earth\n";
  const told = async (word, options) => said(await slidesDrawn(jobOf(outline, options), without(word)), "brand");
  assert.deepEqual(await told("Air"), ["Slides 2 and 3 are without the logo, as the words need its place."]);
  assert.deepEqual(await told("Earth"), ["Slide 4 is without the logo, as the words need its place."]);
  assert.deepEqual(await told(""), ["No slide has the logo, as the words need its place."]);
  // The brand's name stands where there is no logo, and never beside a sign.
  const words = "are without the brand's name, as the words need its place.";
  assert.deepEqual(await told("Air", { logo: null }), [`Slides 2 and 3 ${words}`]);
  assert.deepEqual(await told("", { logo: null }), ["No slide has the brand's name, as the words need its place."]);
  assert.deepEqual(await told("", { logo: null, sign: "hopla.example" }), []);
  assert.deepEqual(await told("", { logo: null, brand: { name: "" } }), []);
  const photo = jobOf("# picture:\n![x](wall.png)", { pictures: [["wall.png", picture("wall.png", 1200, 900)]] });
  const bare = said(await slidesDrawn(photo, without("")), "brand");
  assert.deepEqual(bare, ["No slide has the logo, as the words or the picture need its place."]);
});

// A brand whose logo is a sign alone, from its folder to the texts.
test("a whole run has the brand's name beside its sign on the first and the last slide and on a card, and says so", chrome, () => {
  const sign = svg('<rect width="60" height="60" rx="14" fill="#1a6b45"/>', 'viewBox="0 0 60 60"');
  const made = (name, params) => {
    const brand = brandFolder({ name }, { "logo-01.svg": sign, "_brand.yml": YML.replace("name: Acme", `name: "${name}"`) });
    const { status, stdout, stderr } = withParams({ outline: "# Water finds a way", brand, lang: "en", json: true, ...params });
    assert.equal(status, 0, stderr);
    const { dir: given, look, pdf } = JSON.parse(stdout);
    const at = path.join(dir, given);
    const said = fs.readFileSync(path.join(at, "CAROUSEL.md"), "utf8").split("\n").find((line) => line.startsWith("- the logo"));
    return { named: look.named, said, words: pdf ? textOfPdf(fs.readFileSync(path.join(at, pdf.file))) : [] };
  };
  const logo = "- the logo `source/brand/logo-01.svg`";
  const deck = made("Tide & Well", { outline: "# Water finds a way\n\n# text: Air\n\n# end: Come by" });
  assert.deepEqual([deck.named, deck.said], [[1, 3], `${logo}, on slides 1 and 3 with the brand's name beside it`]);
  // As words in the PDF too.
  assert.deepEqual(deck.words.map((text) => text.includes("Tide&Well")), [true, false, true]);
  const card = made("Tide & Well", { outline: "# text: Air\nWater" });
  assert.deepEqual([card.named, card.said], [[1], `${logo}, on slide 1 with the brand's name beside it`]);
  // A name with a letter no font has is no reason to refuse the words of the slide: the sign is there without it.
  for (const [name, params] of [["Tide \uE9A5", {}], ["Tide & Well", { sign: "@tidewell" }]]) {
    assert.deepEqual([made(name, params).named, made(name, params).said], [undefined, logo], name);
  }
});

// The answer said that the words needed the logo's place, whatever the reason was.
test("a logo whose colors are not seen is told as that, with what helps, and not as one without a place", chrome, async () => {
  const outline = "# We bake at night\n\n# text: Bread is patience\nand a little salt\n\n# Come by\nhopla.example";
  const told = async (code, brand = {}) => said(await slidesDrawn(jobOf(outline, { brand }), planted(code)), "brand");
  const second = 'section.textContent.includes("Bread")';
  const helps = 'give another file as "logo", or another "ground" or "theme"';
  assert.deepEqual(await told("Object.assign(got, { logo: false, unseen: 'all' })"), [
    `No slide has the logo, as not all of its colors can be seen on the color there; ${helps}.`,
  ]);
  assert.deepEqual(await told(`Object.assign(got, ${second} ? { logo: false } : { logo: false, unseen: "all" })`), [
    `Slides 1 and 3 are without the logo, as not all of its colors can be seen on the color there; ${helps}.`,
    "Slide 2 is without the logo, as the words need its place.",
  ]);
  assert.deepEqual(await told(`if (${second}) got.unseen = "some"`), [
    `Some colors of the logo can hardly be seen on slide 2; ${helps}.`,
  ]);
  // The brand's name in the place of a logo is told once for all such slides, for the brand's own
  // logo as for one given by hand. A brand without a logo is told nothing.
  for (const brand of [{}, { logoFile: "source/logo.svg" }]) {
    assert.deepEqual(await told('got.unseen = "all"', brand), [
      `Slides 1, 2 and 3 have the brand's name in place of the logo, as not all of its colors can be seen on the color there; ${helps}.`,
    ]);
  }
  const none = await slidesDrawn(jobOf(outline, { logo: null }));
  assert.deepEqual(said(none, "brand"), []);
});

test("a logo too wide to be read stands on the cover and the end alone, and the answer and CAROUSEL.md say so", chrome, () => {
  const wide = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 100"><path d="M0 0h1200v100H0z"/></svg>';
  fs.writeFileSync(path.join(dir, "wide.svg"), wide);
  const outline = "# We bake at night\n\n# text: Bread is patience\nand a little salt\n\n# text: Rye\n\n# Come by\nhopla.example";
  const run = withParams({ outline, logo: "wide.svg", lang: "en", pdf: "none", json: true });
  assert.equal(run.status, 0, run.stderr);
  const { notes, dir: made } = JSON.parse(run.stdout);
  const said = "Slides 2 and 3 are without the logo: it is so wide that it would be too small there to be read; "
    + 'one that is less wide, given as "logo", stands on the other kinds too.';
  assert.deepEqual(notes.map(({ words }) => words), [said]);
  assert.ok(fs.readFileSync(path.join(dir, made, "CAROUSEL.md"), "utf8").includes(`- ${said}`));
});

test("a yellow and black logo by hand stands on a white page and is told as pale there, in a whole run", chrome, () => {
  const letters = '<path d="M130 25h12v20h16V25h12v50h-12V56h-16v19h-12zM190 25h50v50h-50z" fill="FILL"/>';
  const ring = '<circle cx="50" cy="50" r="45" fill="#ffd400"/><circle cx="50" cy="50" r="25" fill="#111111"/>';
  const pale = '<linearGradient id="g" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#cfd8dc"/></linearGradient>';
  const run = (name, shapes) => {
    fs.writeFileSync(path.join(dir, name), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 100">${shapes}</svg>`);
    const made = withParams({ outline: "# We bake at night\n\n# Come by\nhopla.example", logo: name, lang: "en", pdf: "none", json: true });
    assert.equal(made.status, 0, made.stderr);
    const { look, notes } = JSON.parse(made.stdout);
    return [look.logo, notes.map(({ words }) => words)];
  };
  const helps = 'give another file as "logo", or another "ground" or "theme"';
  assert.deepEqual(run("yellow.svg", ring + letters.replace("FILL", "#ffd400")), [
    "source/logo.svg", [`Some colors of the logo can hardly be seen on slides 1 and 2; ${helps}.`],
  ]);
  assert.deepEqual(run("pale.svg", pale + letters.replace("FILL", "url(#g)")), [
    null, [`No slide has the logo, as not all of its colors can be seen on the color there; ${helps}.`],
  ]);
});

test("a gap is no long word to be broken, as what belongs there comes in its place", chrome, async () => {
  const told = async (outline) => said(await slidesDrawn(jobOf(outline)), "words").filter((words) => words.includes("&shy;"));
  assert.match((await told("# text: Was die Donaudampfschifffahrt uns lehrt")).join(), /^"Donaudampfschifffahrt" on slide 1 is so long /);
  // Nor is an address or a command, in which a soft hyphen would be seen or be five letters.
  const own = async (words) => (await slidesDrawn(jobOf(words))).slides[0].lines.map(({ size }) => size);
  for (const word of ["[numberofalltheselitres]", "tidewell.example/bread/rye", "`hoplamakeallthebreadnow`"]) {
    assert.deepEqual(await told(`# text: Was die ${word} uns lehrt`), [], word);
    assert.equal(new Set(await own(`# text: Was die ${word} uns lehrt`)).size, 2, word); // it has a size of its own
  }
});

// "Unser Qualitätsmanagement" came out in one line of 72 px, and nothing said that &shy; makes it 115.
test("a long word that keeps the large words of a cover small is told as well, and what no hyphen can part is not", chrome, async () => {
  const told = async (outline, shape = "4:5", size = 0) => {
    const got = await slidesDrawn(jobOf(outline, { lang: "de", shape }));
    if (size) assert.equal(got.slides[0].lines[0].size, size, outline);
    return said(got, "words").filter((words) => words.includes("&shy;"));
  };
  const helps = "a soft hyphen (&shy;) in it, where it may be broken, lets them be larger.";
  assert.deepEqual(await told("# Unser Qualitätsmanagement"), [
    `"Qualitätsmanagement" on slide 1 is so long that the large words there are small; ${helps}`,
  ]);
  assert.deepEqual(await told("# Unser Qualitätsmanagement\n\n# text: Was die Donaudampfschifffahrt uns lehrt"), [
    '"Donaudampfschifffahrt" on slide 2 is so long that it has a line and a size of its own, and "Qualitätsmanagement" on slide 1 '
      + `is so long that the large words there are small; ${helps}`,
  ]);
  // With its hyphen it is told no more, nor where the words are large, where they are small by their
  // number, on another kind of slide, or where the word is no word.
  const others = [
    "# Unser Qualitäts&shy;management", "# Unsere Dienstleistungen",
    "# Was wir in all den Jahren auf dem alten Hof am Fluss von Verantwortlichkeit und Geduld gelernt haben "
      + "und was wir heute noch jeden Tag anders machen",
    "# text: Unser Qualitätsmanagement", "# Mit `hoplabakeallthebread`", "# Bei tidewell.example/brot", "# Alle [zahlderlieferungen] da",
  ];
  for (const outline of others) assert.deepEqual(await told(outline), [], outline);
  // From 14 letters on, and under 91 px.
  assert.deepEqual(await told("# Unsere Zusammenhänge", "1:1", 81), []);
  assert.equal((await told("# Unsere Zusammenkünfte", "1:1", 81)).length, 1);
  assert.deepEqual(await told("# Alles in Zusammenhängen", "9:16", 91), []);
});

test("the same slides twice give the same bytes", chrome, async () => {
  const runs = [];
  for (let at = 0; at < 2; at++) {
    const job = jobOf("# Water finds a way\n\n# text: Two\nA line.", { places: ["tiktok"] });
    runs.push((await slidesDrawn(job)).slides);
  }
  assert.deepEqual(runs[0], runs[1]);
  // A photo came in two ways, by up to 17 of 255, while a slide was painted before it was laid out.
  const code = 'if (getComputedStyle(document.documentElement).visibility !== "hidden") throw new Error("painted too soon")';
  const photo = [["wall.png", picture("wall.png", 900, 900)]];
  const early = await slidesDrawn(jobOf("# picture: Our workshop\n![x](wall.png)", { pictures: photo }), planted(code));
  assert.deepEqual([early.faults, early.slides.length], [[], 1]);
});

test("the notes and the drawing itself hold no path and no address", () => {
  const code = fs.readFileSync(path.join(LIB, "draw.js"), "utf8") + fs.readFileSync(path.join(LIB, "page.js"), "utf8");
  assert.doesNotMatch(code, /https?:\/\/(?!www\.w3\.org)/);
});
