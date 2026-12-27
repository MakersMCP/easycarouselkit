"use strict";

// lib/accents.js and lib/stand.js: the fonts behind the brand's own. Each accent comes over its
// letter and a word in one font, also where the computer's first font is one made for Japanese,
// and words in another script come from a family of that script.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { spawnSync } = require("node:child_process");
const { dir, LIB, WITHOUT_CHROME } = require("./helpers");
const { within } = require("./chrome-helpers");
const { HOPLA, LOGO, drawPdf, inter, jobOf, kitLook, objectsOf } = require("./draw-helpers");
const { named } = require("./fonts-made");
const { probeFont } = require(path.join(LIB, "page"));
const { launch } = require(path.join(LIB, "chrome"));
const { drawSlides } = require(path.join(LIB, "draw"));
const { behind, cjkOf, standFor, toHaveSigns } = require(path.join(LIB, "stand"));

// ─── computers with a few fonts ───────────────────────────────────────────

// A computer that has only the fonts of these families, the first one before all others: the
// path of its fontconfig file, or null where a family is not here.
function computerWith(...families) {
  const at = path.join(dir, families.join(" and "));
  if (fs.existsSync(path.join(at, "fonts.conf"))) return path.join(at, "fonts.conf");
  fs.mkdirSync(path.join(at, "fonts"), { recursive: true });
  for (const family of families) {
    for (const weight of ["regular", "bold"]) {
      const { stdout } = spawnSync("fc-list", [`${family}:${weight}:slant=0`, "file", "family"], { encoding: "utf8" });
      // Of a family with one name alone, and of one in a collection whichever name it has there.
      const found = String(stdout || "").split("\n").map((line) => line.split(": "));
      const file = found.find(([, names]) => names && names.split(",").includes(family));
      if (!file) return null;
      const link = path.join(at, "fonts", path.basename(file[0]));
      if (!fs.existsSync(link)) fs.symlinkSync(file[0], link);
    }
  }
  return configured(at, families[0]);
}
// The fontconfig file in `at`, for the fonts in its folder "fonts".
function configured(at, first) {
  const conf = path.join(at, "fonts.conf");
  fs.writeFileSync(conf, `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig><dir>${at}/fonts</dir><cachedir>${at}/cache</cachedir>
<match target="pattern"><edit name="family" mode="append_last" binding="strong"><string>${first}</string></edit></match>
</fontconfig>
`);
  return conf;
}
// A computer with these families, Noto Sans first, and the faces of DejaVu Sans under other names,
// as { "Apple Symbols": ["regular"] }: the families for signs of systems this one is not.
function computerNaming(made, ...more) {
  const at = path.join(dir, `made ${JSON.stringify([made, more]).replace(/[^\w]+/g, " ")}`);
  fs.mkdirSync(path.join(at, "fonts"), { recursive: true });
  const filesIn = (family) => {
    const folder = path.join(path.dirname(computerWith(family)), "fonts");
    return fs.readdirSync(folder).map((file) => path.join(folder, file));
  };
  for (const file of ["Noto Sans", ...more].flatMap(filesIn)) fs.copyFileSync(file, path.join(at, "fonts", path.basename(file)));
  for (const [family, weights] of Object.entries(made)) {
    for (const weight of weights) {
      const file = filesIn("DejaVu Sans").find((one) => /bold/i.test(one) === (weight === "bold"));
      const [style, plain] = [weight === "bold" ? "Bold" : "Regular", family.replaceAll(" ", "")];
      const names = { 1: family, 2: style, 3: `${family} ${style}`, 4: weight === "bold" ? `${family} Bold` : family, 6: weight === "bold" ? `${plain}-Bold` : plain };
      fs.writeFileSync(path.join(at, "fonts", `${plain}-${style}.ttf`), named(fs.readFileSync(file), names));
    }
  }
  return configured(at, "Noto Sans");
}
const JAPANESE = "Noto Sans CJK JP";
const onLinux = process.platform === "linux";
const ACCENTS = onLinux && ["Noto Sans", "DejaVu Sans", "Liberation Sans"].find((family) => computerWith(family));
const chrome = {
  skip: WITHOUT_CHROME || (!(ACCENTS && computerWith(JAPANESE)) && "the two fonts are not here, or this is not Linux"),
  timeout: 240_000,
};
const [only, japanese, both, bothTurned] = chrome.skip ? [] : [
  computerWith(ACCENTS), computerWith(JAPANESE), computerWith(JAPANESE, ACCENTS), computerWith(ACCENTS, JAPANESE),
];

// The options of a test that needs computers of these fonts too.
const having = (...families) => ({
  ...chrome, skip: chrome.skip || (!families.every((family) => computerWith(family)) && `one of these fonts is not here: ${families.join(", ")}`),
});
// The same for one that needs no other fonts than these.
const havingOnly = (...families) => ({
  ...chrome, skip: WITHOUT_CHROME || (!(onLinux && families.every((family) => computerWith(family))) && `one of these fonts is not here, or this is not Linux: ${families.join(", ")}`),
});

const SYSTEM = {
  title: { family: "system-ui", weight: 700 }, body: { family: "system-ui", weight: 500, strong: 700 }, faces: [], licenses: [], from: "system",
};
// The same for fonts of the brand's own: by a name this computer has, and as files of `family`
// under another name.
const byName = (title, body = title) => ({
  title: { family: title, weight: 700 }, body: { family: body, weight: 400, strong: 700 }, faces: [], licenses: [], from: "computer",
});
function filesOf(family, name) {
  const at = path.join(path.dirname(computerWith(family)), "fonts");
  return fs.readdirSync(at).map((file) => ({
    ...inter(name), weight: /bold/i.test(file) ? "700" : "400", file: `source/fonts/${file}`, mime: "font/ttf", format: "truetype",
    bytes: fs.readFileSync(path.join(at, file)),
  }));
}
// The slides of an outline as this computer draws them, with the PDF, and `stand`, `named` and
// `mono`, the families behind the brand's font, in its name too, and those of commands.
async function drawnOn(conf, outline, { fonts = SYSTEM, name = "", ...more } = {}) {
  let seen;
  const look = { ...kitLook, slide: (slide, brand, ...rest) => (seen = brand) && kitLook.slide(slide, brand, ...rest) };
  const job = jobOf(outline, { brand: { fonts, name }, logo: null, ...more });
  return within({ FONTCONFIG_FILE: conf }, async () => {
    const browser = await launch();
    try {
      const drawn = await drawSlides(browser, job, { look });
      if (!drawn.faults.length && more.pdf !== "none") await drawPdf(browser, job, drawn);
      const pictures = drawn.slides.map(({ file }) => job.run.made.get(file));
      return { ...drawn, pictures, made: job.run.made, stand: seen.stand, named: seen.named, mono: seen.mono, said: drawn.notes.filter((one) => one.about === "font").map((one) => one.words) };
    } finally {
      await browser.close();
    }
  });
}

// The fonts of the slides' PDF, by the names they have for themselves.
function fontsInPdf({ made }) {
  const names = [...objectsOf(made.get("carousel.pdf")).values()].flatMap(({ body }) => [...body.matchAll(/\/(?:BaseFont|FontName) \/(?:[A-Z]{6}\+)?([\w-]+)/g)]);
  return [...new Set(names.map(([, name]) => name))].sort();
}

// ─── letters with accents ─────────────────────────────────────────────────

// Turkish, of which the Japanese font has some letters, and Polish and Greek, whose accents it
// sets beside them.
const TURKISH = "# İğde Şerbeti Şişli'de\n\n# Şişede on iki ay\nŞekeri azaltılmış, **ışıktan** uzakta: `iğde şişe`";
const POLISH = "# Źródło Ćmy świeci\n\n# Nic nie świeci jaśniej\nKażdą **część** można wymienić: `źródło ćmy`";
const GREEK = "# Το νερό βρίσκει δρόμο\n\n# Πώς θα βρείτε τη διαρροή;\nΚλείστε τις βρύσες, **διαβάστε** τον μετρητή";
const INTER = { ...HOPLA.fonts, faces: [{ ...inter("Inter"), weight: "400" }], title: { family: "Inter", weight: 400 } };

for (const [language, lang, outline] of [["Turkish", "tr", TURKISH], ["Polish", "pl", POLISH], ["Greek", "el", GREEK]]) {
  test(`${language} slides are drawn as on a computer with every accent where the first font is one made for Japanese`, chrome, async () => {
    for (const fonts of [SYSTEM, INTER]) {
      const more = { fonts, lang, sign: "źşί.example" };
      const [mixed, whole] = [await drawnOn(both, outline, more), await drawnOn(only, outline, more)];
      assert.deepEqual(mixed.faults, []);
      mixed.pictures.forEach((bytes, at) => assert.ok(bytes.equals(whole.pictures[at]), `slide ${at + 1} in ${fonts.title.family}`));
      assert.deepEqual(mixed.said, whole.said);
      if (fonts === SYSTEM) assert.deepEqual([...new Set(mixed.look.fonts.map(({ family }) => family))], [ACCENTS]);
    }
  });
}

test("the computer's first font stays the first where it has all letters of the words", chrome, async () => {
  const stands = async (...given) => {
    const { stand, mono } = await drawnOn(...given);
    return [stand, mono];
  };
  const asIs = ["system-ui", "monospace"];
  assert.deepEqual(await stands(both, "# Water finds a way\nClose `every tap`"), asIs);
  assert.deepEqual(await stands(only, POLISH, { lang: "pl" }), asIs);
  // Inter has these letters of its own, and nothing is left to the computer.
  assert.deepEqual(await stands(both, "# Señor Müller à Orléans", { fonts: INTER, lang: "fr" }), asIs);
  // Commands and other words are judged apart.
  assert.deepEqual(await stands(both, "# Water: `źródło`"), [`"${ACCENTS}", system-ui`, `"${ACCENTS}", monospace`]);
});

test("where no font of the computer sets the accents over their letters, that is told with what to give", chrome, async () => {
  const { faults, said } = await drawnOn(japanese, "# Nic nowego\nNic tu nie jest świeże", { lang: "pl" });
  assert.deepEqual(faults, []);
  assert.deepEqual(said, [
    "The font of this computer sets the accent of ś and ż beside the letter. Give a font that has them as fonts, or install one, such as Noto Sans.",
  ]);
});

test("a letter of a caron that stands beside it by right is not told of", chrome, async () => {
  const { said } = await drawnOn(japanese, "# Šípy a loďka\nTa ťava má ľad", { lang: "cs" });
  assert.match(said.join(), /sets the accent of Š beside/);
  assert.doesNotMatch(said.join(), /[ďťľ]/);
});

test("letters that come out of another font in the middle of a word are told of, where no family has them all", having("DejaVu Serif"), async () => {
  const { faults, said } = await drawnOn(computerWith(JAPANESE, "DejaVu Serif"), "# Wake up\nBu ağ ve ışık", { lang: "tr" });
  assert.deepEqual(faults, []);
  assert.deepEqual(said, [
    "The font of this computer has no ğ, ı and ş, so they are drawn in another font. Give a font that has them as fonts, or install one, such as Noto Sans.",
  ]);
});

test("the font a note names is not one whose name a font of the call has taken", having("Noto Sans"), async () => {
  const fonts = { ...INTER, faces: [{ ...inter("Noto Sans"), weight: "400" }], title: { family: "Noto Sans", weight: 400 }, body: { ...INTER.body, family: "Noto Sans" } };
  const { said } = await drawnOn(computerWith(JAPANESE, "Noto Sans"), "# Nic tu nie jest świeże", { lang: "pl", fonts });
  assert.match(said.join("\n"), /sets the accent of ż beside the letter\. .* such as DejaVu Sans\.$/);
});

test("a sign that no word is spelled with changes no font", having("Noto Sans", "DejaVu Sans"), async () => {
  const outline = "# World War Ⅱ ended in Zürich\nↀ is a thousand. Run `größe --Ⅳ` today";
  const { stand, mono, said } = await drawnOn(computerWith("Noto Sans", "DejaVu Sans"), outline);
  assert.deepEqual([stand, mono, said], ["system-ui", "monospace", []]);
  // The wide letters of Japanese come from its font by right.
  assert.deepEqual((await drawnOn(bothTurned, "# Plan Ａ für Zürich")).said, []);
});

test("a command keeps letters that are all as wide, but where its accents would stand beside them", having("DejaVu Sans Mono", "DejaVu Sans"), async () => {
  const typed = computerWith("DejaVu Sans Mono", "DejaVu Sans");
  const { mono, said } = await drawnOn(typed, "# Water\nRun `Ҹада`");
  assert.equal(mono, "monospace");
  assert.match(said.join("\n"), /^The font of this computer has no Ҹ, so it is drawn in another font\. Give a font that has it as fonts, or install one, such as Noto Sans\.$/);
  // Where the font of commands is one for Japanese, one with letters all as wide goes first.
  const polish = await drawnOn(computerWith(JAPANESE, "DejaVu Sans", "DejaVu Sans Mono"), "# Water\nRun `źródło`");
  assert.deepEqual([polish.mono, polish.said], ['"DejaVu Sans Mono", monospace', []]);
});

test("nothing is said of the letters that a family put first lacks", having("Noto Sans"), async () => {
  const { stand, said } = await drawnOn(computerWith(JAPANESE, "Noto Sans"), "# Źródło Ⅱ");
  assert.deepEqual([stand, said], ['"Noto Sans", system-ui', []]);
});

// ─── signs of another font ────────────────────────────────────────────────

// Asked beside a character of no script, such as the one that shows how a font's box looks,
// Chrome names the box for ⌘ and ✓ too, though in a line of words it draws them.
test("a sign that only another font of the computer has is drawn, and one that none has is refused by itself", havingOnly("Liberation Sans", "DejaVu Sans"), async () => {
  const conf = computerWith("Liberation Sans", "DejaVu Sans");
  const drawn = await drawnOn(conf, "# Press ⌘K ✓\n★★★★★ and up ↗ again");
  assert.deepEqual([drawn.faults, drawn.said], [[], []]);
  assert.ok(fontsInPdf(drawn).some((name) => name.startsWith("DejaVuSans")), fontsInPdf(drawn).join());
  const { faults } = await drawnOn(conf, "# Press ⌘K \uE9A5");
  assert.match(faults[0].words, /^no font here has the letter [^⌘]*\(U\+E9A5\); write it another way/);
});

test("a mark behind a space is asked for as the slide draws it: with the space, or alone where a line begins with it", havingOnly("DejaVu Sans", "Noto Sans Symbols"), async () => {
  const conf = computerWith("DejaVu Sans", "Noto Sans Symbols");
  const { faults } = await drawnOn(conf, "# No \u20E0 entry");
  assert.match(faults[0].words, /^no font here has the letter .*\(U\+0020 U\+20E0\); write it another way/);
  assert.deepEqual((await drawnOn(conf, "# No entry\n- One here\n- \u20E0 here")).faults, []);
});

// A mark of the Vedas, in one line with its space and no letter of a script: Chrome finds no font
// for it there, and finds one between words.
test("a mark behind a space that Chrome finds a font for between words alone is drawn", havingOnly("Noto Sans", "Noto Sans Bengali"), async () => {
  const conf = computerWith("Noto Sans", "Noto Sans Bengali");
  const drawn = await drawnOn(conf, "# No \u1ce1 entry\nand \u1ce1 here");
  assert.deepEqual([drawn.faults, fontsInPdf(drawn).some((name) => name.startsWith("NotoSansBengali"))], [[], true]);
  // The letter it hangs on can stand further off, not in another line: there it is a box, also
  // where the slide or the one before it has such a mark that is drawn.
  assert.deepEqual((await drawnOn(conf, "# Row 3 \u1ce1 5\n- One, \u1ce1 two\n- (One) \u1ce1 two\n- **One** \u1ce1 two")).faults, []);
  for (const outline of ["# One \u1ce1 two\n3 \u1ce1 5", "# One\nand \u1ce1 here\n\n# Two\n3 \u1ce1 5"]) {
    const [fault, ...others] = (await drawnOn(conf, outline)).faults;
    assert.deepEqual([fault?.slide, others], [outline.includes("# Two") ? 2 : 1, []]);
    assert.match(fault.words, /^no font here has the letter .*\(U\+0020 U\+1CE1\)/);
  }
  // One that no font has is refused among words too.
  const { faults } = await drawnOn(conf, "# No \u20e0 entry");
  assert.match(faults[0].words, /^no font here has the letter .*\(U\+0020 U\+20E0\)/);
});

test("a letter that only another face of the first font has is drawn", havingOnly("DejaVu Sans"), async () => {
  assert.deepEqual((await drawnOn(computerWith("DejaVu Sans"), "# One\nA letter of mathematics: 𝗔")).faults, []);
});

// ─── signs with a stroke ──────────────────────────────────────────────────

test("a sign whose stroke the words' font sets beside it is drawn by one that has it whole, and the words are not", having("Noto Sans", "DejaVu Sans"), async () => {
  const outline = "# Busy ≠ productive\nFast ≠ **good** today";
  const noto = await drawnOn(computerWith("Noto Sans", "DejaVu Sans"), outline);
  assert.equal(noto.stand, '"easycarouselkit signs", system-ui');
  assert.deepEqual([noto.said, noto.look.fonts.map(({ family }) => family), noto.slides[0].fonts], [[], ["system-ui", "system-ui"], ["system-ui"]]);
  assert.deepEqual(fontsInPdf(noto), ["DejaVuSans", "DejaVuSans-Bold", "NotoSans-Bold", "NotoSans-Regular"]);
  // A first font that has it whole draws it, also behind the family that mends the accents.
  const mended = await drawnOn(computerWith(JAPANESE, "Noto Sans", "DejaVu Sans"), "# Źródło ≠ woda", { lang: "pl" });
  assert.equal(mended.stand, '"easycarouselkit signs", "Noto Sans", system-ui');
  assert.deepEqual(fontsInPdf(mended), ["NotoSans-Bold", "NotoSansCJKjp-Bold"]);
  assert.equal((await drawnOn(japanese, "# Busy ≠ productive")).stand, "system-ui");
  // A letter that is struck out is no such sign.
  assert.equal((await drawnOn(computerWith("Noto Sans", "DejaVu Sans"), "# Pay a\u0338 lot")).stand, "system-ui");
});

test("a sign whose stroke the brand's own font sets beside it is drawn by another too, and by its own where that has it whole", having("Noto Sans", "DejaVu Sans", "Liberation Mono"), async () => {
  const conf = computerWith("Noto Sans", "DejaVu Sans");
  const outline = "# Busy ≠ productive";
  const [byItself, named] = [await drawnOn(conf, outline), await drawnOn(conf, outline, { fonts: byName("Noto Sans") })];
  assert.deepEqual([named.said, named.pictures[0].equals(byItself.pictures[0])], [[], true]);
  // As files, of the words and of commands.
  const files = (title, ...faces) => ({ ...HOPLA.fonts, title: { family: title, weight: 700 }, body: { family: "Acme", weight: 400, strong: 700 }, faces });
  const acme = [...filesOf("Noto Sans", "Acme"), ...filesOf("Liberation Mono", "Acme Mono")];
  for (const [outline, helps, fonts] of [
    ["# Busy or productive\n3 ≠ 5 and **3 ≠ 5**", ["DejaVuSans", "DejaVuSans-Bold"], files("Acme", ...acme)],
    ["# Busy or productive\n3 or 5 and `a ≮ b`", ["DejaVuSans"], files("Acme", ...acme)],
  ]) {
    const drawn = await drawnOn(conf, outline, { fonts });
    assert.deepEqual([drawn.said, fontsInPdf(drawn).filter((one) => /^DejaVu/.test(one))], [[], helps], outline);
  }
  // In a title alone, over words in a font that has the sign whole.
  const over = await drawnOn(conf, `${outline}\n3 ≠ 5`, { fonts: byName("Noto Sans", "DejaVu Sans") });
  assert.deepEqual(fontsInPdf(over).filter((one) => /^DejaVu/.test(one)), ["DejaVuSans", "DejaVuSans-Bold"]);
  // A title in a file of its own that has the sign whole keeps it, though the computer has
  // another font of that file's name: this one draws no letter at all.
  const blank = { ...inter("Blank"), weight: "700", file: "source/fonts/blank.ttf", mime: "font/ttf", format: "truetype", bytes: probeFont("NotoSans-Bold", 500) };
  const inBlank = { fonts: files("Blank", blank, ...acme), pdf: "none" };
  const [struck, plain] = [await drawnOn(conf, outline, inBlank), await drawnOn(conf, "# Busy = productive", inBlank)];
  assert.deepEqual([struck.said, struck.pictures[0].equals(plain.pictures[0])], [[], true]);
  // One that has no such sign gets it from the same font, which the note names.
  const { said: lacks } = await drawnOn(conf, outline, { fonts: HOPLA.fonts });
  assert.deepEqual(lacks, ["Inter does not have every letter of these words, so some are drawn in another font: ≠ from DejaVu Sans."]);
  // Told where no font has it.
  const { said } = await drawnOn(computerWith("Noto Sans"), outline, { fonts: byName("Noto Sans") });
  assert.match(said.join(), /sets the stroke of ≠ beside the sign/);
});

// A face for the sign alone has none of its pieces. DejaVu Serif makes ≮ of two and sets them
// well; the other computer has no letter of these words, and Chrome draws a box there.
test("a font that has not the sign itself, or none at all, mends no stroke, and that is told", havingOnly("Noto Sans", "DejaVu Serif", "Noto Sans Symbols"), async () => {
  const told = (sign) => [`The font of these words sets the stroke of ${sign} beside the sign. Give a font that has it as fonts, or install one, such as DejaVu Sans.`];
  const { said } = await drawnOn(computerWith("DejaVu Serif", "Noto Sans"), "# No 5 ≮ 3 here", { fonts: byName("Noto Sans", "Noto Sans") });
  assert.deepEqual(said, told("≮"));
  const acme = { ...HOPLA.fonts, title: { family: "Acme", weight: 700 }, body: { family: "Acme", weight: 400, strong: 700 }, faces: filesOf("Noto Sans", "Acme") };
  const { said: alone } = await drawnOn(computerWith("Noto Sans Symbols"), "# Busy ≠ productive", { fonts: acme });
  assert.deepEqual(alone, told("≠"));
});

test("where no font has the sign whole, that is told with one that has it", having("Noto Sans", "Liberation Sans"), async () => {
  const { said } = await drawnOn(computerWith("Noto Sans"), "# Busy ≠ productive");
  assert.deepEqual(said, [
    "The font of these words sets the stroke of ≠ beside the sign. Give a font that has it as fonts, or install one, such as DejaVu Sans.",
  ]);
  // Noto Sans is not named either where it is not there. Liberation Sans 1.07, as Ubuntu 22.04
  // has it, lacks the sign and its stroke: there the run is refused.
  const { said: saidOf, faults } = await drawnOn(computerWith("Liberation Sans"), "# Two ≮ one");
  if (faults.length) assert.match(faults[0].words, /^no font here has the letter ≮ /);
  else assert.match(saidOf.join(), /the stroke of ≮ .* such as DejaVu Sans\.$/);
});

test("the note on a sign names those alone that stand so on a slide, in the font the slide has them in", having("Noto Sans", "Liberation Sans", "Liberation Mono"), async () => {
  const conf = computerWith("Noto Sans");
  const whole = filesOf("Liberation Sans", "Acme Title");
  const fonts = { ...HOPLA.fonts, title: { family: "Acme Title", weight: 700 }, body: { family: "Noto Sans", weight: 400, strong: 700 }, faces: whole };
  const saidOf = async (outline, more = {}) => (await drawnOn(conf, outline, { fonts, ...more })).said.join("\n");
  // Whole in the title's font, and in no line below it.
  assert.equal(await saidOf("# Busy ≠ productive\nTake a day"), "");
  assert.match(await saidOf("# Busy ≠ productive\n3 ≠ 5"), /sets the stroke of ≠ beside the sign/);
  assert.match(await saidOf("# Busy ≠ productive\n3 ≮ 5"), /sets the stroke of ≮ beside the sign/);
  // The same for a command.
  const typed = { ...fonts, title: { family: "Noto Sans", weight: 700 }, faces: filesOf("Liberation Mono", "Acme Mono") };
  assert.equal(await saidOf("# Busy or productive\nType `a ≠ b`", { fonts: typed }), "");
  assert.match(await saidOf("# Busy ≠ productive\nType `a ≠ b`", { fonts: typed }), /sets the stroke of ≠ beside the sign/);
});

// The faces are DejaVu Sans's: what is asked is which family is taken, and with which weights.
// The other words have the weight 500. For bold ones a single face is given as a regular one, and
// Chrome makes the bold sign of it.
test("where no other font has a sign with a stroke whole, one made for signs draws it, those of macOS and Windows too, bold among bold words", having("Noto Sans", "DejaVu Sans"), async () => {
  const outline = "# Two ≯ one\nand 3 ≯ 5 here";
  for (const [made, fonts, rules] of [
    [{ Menlo: ["regular", "bold"], "Apple Symbols": ["regular"] }, ["Menlo", "Menlo-Bold"], ["Menlo 500", "Menlo-Bold 700"]],
    [{ "Apple Symbols": ["regular"] }, ["AppleSymbols"], ["AppleSymbols 400", "AppleSymbols 500"]],
    [{ "Segoe UI Symbol": ["regular"] }, ["SegoeUISymbol"], ["SegoeUISymbol 400", "SegoeUISymbol 500"]],
  ]) {
    const drawn = await drawnOn(computerNaming(made), outline);
    assert.deepEqual([drawn.said, fontsInPdf(drawn).filter((name) => !name.startsWith("NotoSans"))], [[], fonts]);
    const css = [...drawn.finished.setting.look.css.matchAll(/local\("([\w-]+)"\);font-weight:(\d+)/g)];
    assert.deepEqual([...new Set(css.map(([, font, weight]) => `${font} ${weight}`))].sort(), rules);
  }
  assert.deepEqual(["linux", "darwin", "win32"].map((platform) => toHaveSigns(platform)[0]), ['"DejaVu Sans"', "Menlo", '"Segoe UI Symbol"']);
});

// Of one name Chrome takes the bold faces alone for bold words, and there the one sign has a bold
// face and the other none.
test("two signs in one line are both drawn whole where a family with a bold face has the one and a family without the other", having("Noto Sans", "Liberation Sans", "DejaVu Sans"), async () => {
  const conf = computerNaming({ "Segoe UI Symbol": ["regular"] }, "Liberation Sans");
  for (const [outline, name, font] of [
    ["# Two ≠ one ≯ three", "", "LiberationSans-Bold"],
    ["# Two\nand **3 ≠ 5 ≯ 7** here", "", "LiberationSans-Bold"],
    ["# Two\nand 3 ≠ 5 ≯ 7 here", "", "LiberationSans"],
    ["# Two", "A≯B≠C", "LiberationSans-Bold"],
  ]) {
    const drawn = await drawnOn(conf, outline, { name, logo: null });
    assert.deepEqual([drawn.said, fontsInPdf(drawn).filter((one) => !one.startsWith("NotoSans"))], [[], [font, "SegoeUISymbol"]], outline);
  }
});

// Which signs the fonts of the PDF draw, told by the tables they have for that.
test("between words from right to left a sign with a stroke is turned round, as Chrome turns the plain one", having("Noto Sans", "DejaVu Sans"), async () => {
  const signsIn = ({ made }) =>
    [...objectsOf(made.get("carousel.pdf")).values()].flatMap(({ stream }) => [...stream.matchAll(/<\w+> <(22\w\w)>/g)]).map(([, code]) => String.fromCodePoint(parseInt(code, 16)));
  for (const [outline, dir, signs] of [["# אב ≯ גד ≠ הו", "rtl", "≠≮"], ["# אב ≮ גד", "rtl", "≯"], ["# One ≯ two ≠ three", "ltr", "≠≯"]]) {
    const drawn = await drawnOn(computerWith("Noto Sans", "DejaVu Sans"), outline, { dir });
    assert.match(drawn.stand, /^"easycarouselkit signs", system-ui/);
    assert.equal(signsIn(drawn).sort().join(""), signs, outline);
  }
});

test("a sign written as two characters, the plain one and the stroke, is drawn as the one that it is", having("Noto Sans", "DejaVu Sans"), async () => {
  const conf = computerWith("Noto Sans", "DejaVu Sans");
  const [two, one] = [await drawnOn(conf, "# Busy =\u0338 done\n3 >\u0338 **5**"), await drawnOn(conf, "# Busy ≠ done\n3 ≯ **5**")];
  assert.equal(two.stand, '"easycarouselkit signs", system-ui');
  assert.ok(two.pictures[0].equals(one.pictures[0]));
});

// A family that is not here is asked too, and Chrome then takes ≤, the plain sign of ≰, from the
// font made for Japanese, which has it as wide as a Japanese letter: the stroke of ≰, of another
// font, reaches no further than that. DejaVu Sans is there in two weights, and Chrome by itself
// would take its regular one for the title.
test("a stroke beside its sign is told where the plain sign comes from a wider font", having(JAPANESE, "Liberation Sans", "DejaVu Sans"), async () => {
  const outline = "# 速度 ≰ 基準";
  const { said, faults } = await drawnOn(computerWith("Liberation Sans", JAPANESE), outline, { lang: "ja" });
  if (faults.length) return assert.match(faults[0].words, /^no font here has the letter ≰ /); // Liberation Sans 1.07
  assert.match(said.join(), /the stroke of ≰ .* such as DejaVu Sans\.$/);
  // Or where the words ask for that font by its name.
  const named = await drawnOn(computerWith("Liberation Sans", JAPANESE), "# Two ≰ one", { fonts: byName(JAPANESE) });
  assert.match(named.said.join(), /the stroke of ≰ .* such as DejaVu Sans\.$/);
  const mended = await drawnOn(computerWith("Liberation Sans", JAPANESE, "DejaVu Sans"), outline, { lang: "ja" });
  assert.deepEqual([mended.said, fontsInPdf(mended).includes("DejaVuSans-Bold")], [[], true]);
});

// ─── the brand's name ─────────────────────────────────────────────────────

test("the brand's name is judged by itself, and nothing is told of it where the logo stands in its place", chrome, async () => {
  const outline = "# Water finds a way";
  const name = "Świeży Żuk";
  const withLogo = await drawnOn(japanese, outline, { name, logo: LOGO });
  assert.deepEqual([withLogo.stand, withLogo.said], ["system-ui", []]);
  assert.match((await drawnOn(japanese, outline, { name })).said.join(), /sets the accent of Ś, ż and Ż beside the letter/);
  const mended = await drawnOn(both, outline, { name });
  assert.deepEqual([mended.stand, mended.named, mended.said], ["system-ui", `"${ACCENTS}", system-ui`, []]);
  assert.deepEqual(fontsInPdf(mended), [`${ACCENTS.replaceAll(" ", "")}-Bold`, "NotoSansCJKjp-Bold"].sort());
  // Else it has the font of the words.
  const plain = await drawnOn(both, "# Źródło", { name: "Hopla" });
  assert.deepEqual([plain.named, plain.stand], [`"${ACCENTS}", system-ui`, `"${ACCENTS}", system-ui`]);
  assert.equal((await drawnOn(both, outline, { name, sign: "@water" })).named, "system-ui");
});

test("a sign with a stroke in the brand's name is drawn whole too, or told of where a slide has the name", having("Noto Sans", "DejaVu Sans"), async () => {
  const outline = "# Water finds a way";
  const drawn = await drawnOn(computerWith("Noto Sans", "DejaVu Sans"), outline, { name: "Mind ≠ Machine" });
  assert.deepEqual([drawn.stand, drawn.named, drawn.said], ["system-ui", '"easycarouselkit signs of the name", system-ui', []]);
  assert.deepEqual(fontsInPdf(drawn), ["DejaVuSans-Bold", "NotoSans-Bold"]);
  // Judged as the name is drawn: behind the family that mends its accents, which sets the stroke
  // beside the sign, though the computer's first font has it whole.
  const polish = await drawnOn(both, outline, { name: "Źródło ≠ woda" });
  assert.deepEqual([polish.stand, polish.named, polish.said], ["system-ui", `"easycarouselkit signs of the name", "${ACCENTS}", system-ui`, []]);
  const noto = computerWith("Noto Sans");
  assert.match((await drawnOn(noto, outline, { name: "Mind ≠ Machine" })).said.join(), /sets the stroke of ≠ beside the sign/);
  assert.deepEqual((await drawnOn(noto, outline, { name: "Mind ≠ Machine", logo: LOGO })).said, []);
});

// ─── other scripts ────────────────────────────────────────────────────────

test("Chinese words come from the family of their language where the computer's first font is one made for Japanese", chrome, async () => {
  const chinese = "# Water finds a way\nWe write it as 水总会找到路 **直接 骨** in the other shop";
  assert.match((await drawnOn(both, chinese)).stand, /^"Noto Sans CJK SC",.*, system-ui$/);
  assert.match((await drawnOn(both, `${chinese} in Źródło`)).stand, new RegExp(`^"${ACCENTS}", "Noto Sans CJK SC",.*, system-ui$`));
  // A first font without Chinese signs stays the first, as a line is as high as it is.
  assert.match((await drawnOn(bothTurned, chinese)).stand, /^system-ui, "Noto Sans CJK SC",/);
});

test("words in Armenian, Georgian and Ethiopic come from the families of their scripts", having("Noto Sans Armenian"), async () => {
  assert.deepEqual(["Ջուրը", "წყალი", "ውሃ"].map((word) => standFor([word], "")[0]), [
    '"Noto Sans Armenian"', '"Noto Sans Georgian"', '"Noto Sans Ethiopic"',
  ]);
  const drawn = await drawnOn(computerWith(ACCENTS, "Noto Sans Armenian"), "# Ջուրը միշտ գտնում է");
  assert.ok(fontsInPdf(drawn).includes("NotoSansArmenian-Bold"));
});

test("large words that begin with a wide mark are drawn, though its white reaches out of the slide", chrome, async () => {
  for (const [outline, lang] of [["# “水总会找到路”", "zh-CN"], ["> 「水だ」\n> 田中", "ja"]]) {
    assert.deepEqual((await drawnOn(both, outline, { lang })).faults, []);
  }
});

test("a command in Japanese is drawn, and stands in the PDF where it stands in its picture", chrome, async () => {
  const { faults, said, mono } = await drawnOn(bothTurned, "# 水漏れ\n\n# どこを見る？\n- 流しの下をよく見る：`水道 メーター`\n- 洗濯機の後ろ", { lang: "ja" });
  assert.deepEqual([faults, said], [[], []]);
  assert.match(mono, /^monospace, "Noto Sans CJK JP"/);
});

test("the font that drew a letter of a command is told as the language of the words has it", chrome, async () => {
  // Nobody says that the words are Japanese, so the page itself does not say it either.
  const typed = { ...inter("Inter Mono"), weight: "400", file: "source/fonts/inter-mono.woff2" };
  const fonts = { ...INTER, faces: [...INTER.faces, typed] };
  const { said } = await drawnOn(bothTurned, "# 水漏れ\n\n# どこを見る？\n- 流しの下をよく見る：`й₺`\n- 洗濯機の後ろ", { lang: "", fonts });
  assert.match(said.join("\n"), /^Inter Mono does not have every letter.*: й from Noto Sans (?:Mono )?CJK JP and ₺ from (?!Noto Sans (?:Mono )?CJK)/m);
});

test("the sign and the brand's name have the families of their scripts too", chrome, async () => {
  const { stand, named } = await drawnOn(both, "# Water finds a way", { name: "דליפה" });
  assert.deepEqual([stand, named.split(", ").slice(0, 2)], ["system-ui", ["system-ui", '"Noto Sans Hebrew"']]);
  assert.match((await drawnOn(both, "# Water finds a way", { sign: "@דליפה" })).stand, /^system-ui, "Noto Sans Hebrew"/);
});

test("the language a call names decides which family of Chinese comes first, and the words where it names none", () => {
  assert.deepEqual(["ja", "ja-JP", "ko", "zh-TW", "zh-Hant-HK", "zh-CN", "zh", "en", ""].map(cjkOf), [
    "ja", "ja", "ko", "zh-Hant", "zh-Hant", "zh-Hans", "", "", "",
  ]);
  assert.equal(standFor(["水"], "zh-TW")[0], '"Noto Sans CJK TC"');
  assert.equal(standFor(["水门"], "zh")[0], '"Noto Sans CJK SC"');
  assert.equal(standFor(["水を"], "en")[0], '"Noto Sans CJK JP"');
});

test("a family with every accent goes before the computer's own font, and behind those for Arabic where the brand's font is there", () => {
  const others = standFor(["ماء 水を"], "");
  const whole = '"DejaVu Sans"';
  assert.deepEqual(behind(others, { files: false, whole }).slice(0, 3), [whole, "system-ui", '"Noto Sans Arabic"']);
  const files = behind(others, { files: true, whole });
  assert.ok(files.indexOf('"Noto Sans Arabic"') < files.indexOf(whole) && files.indexOf(whole) < files.indexOf('"Noto Sans CJK JP"'));
  assert.equal(files.at(-1), "system-ui");
});
