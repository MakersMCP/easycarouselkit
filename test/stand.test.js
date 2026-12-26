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
const { launch } = require(path.join(LIB, "chrome"));
const { drawSlides } = require(path.join(LIB, "draw"));
const { behind, cjkOf, standFor } = require(path.join(LIB, "stand"));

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
  const conf = path.join(at, "fonts.conf");
  fs.writeFileSync(conf, `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig><dir>${at}/fonts</dir><cachedir>${at}/cache</cachedir>
<match target="pattern"><edit name="family" mode="append_last" binding="strong"><string>${families[0]}</string></edit></match>
</fontconfig>
`);
  return conf;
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

const SYSTEM = {
  title: { family: "system-ui", weight: 700 }, body: { family: "system-ui", weight: 500, strong: 700 }, faces: [], licenses: [], from: "system",
};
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
      if (!drawn.faults.length) await drawPdf(browser, job, drawn);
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

test("where no font has the sign whole, that is told with one that has it", having("Noto Sans", "Liberation Sans"), async () => {
  const { said } = await drawnOn(computerWith("Noto Sans"), "# Busy ≠ productive");
  assert.deepEqual(said, [
    "The font of this computer sets the stroke of ≠ beside the sign. Give a font that has it as fonts, or install one, such as DejaVu Sans.",
  ]);
  // Noto Sans is not named either where it is not there. Liberation Sans 1.07, as Ubuntu 22.04
  // has it, lacks the sign and its stroke: there the run is refused.
  const { said: saidOf, faults } = await drawnOn(computerWith("Liberation Sans"), "# Two ≮ one");
  if (faults.length) assert.match(faults[0].words, /^no font here has the letter ≮ /);
  else assert.match(saidOf.join(), /the stroke of ≮ .* such as DejaVu Sans\.$/);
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
