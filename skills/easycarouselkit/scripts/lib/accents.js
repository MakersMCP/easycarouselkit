"use strict";

// Whether the computer's first font has the letters that are left to it. On Ubuntu 22.04 with
// Noto's fonts for Japanese it is one of those, which has no ż or İ of its own and sets the
// accent beside the letter, and leaves ğ and ş to another font in the middle of a word. So
// Chrome draws the letters with accents once, before the first slide, and says how they came
// out; where that font fails, a family with every accent goes before it. The signs with a stroke
// through them, such as ≠, are asked too: Noto Sans sets the stroke of that one beside it.

const { PROBES, documentOf, filesOf, unquoted } = require("./page");
const { family } = require("./slides");
const { FOR_SIGNS, GENERAL, SIGNS, WHOLE, WHOLE_MONO, behind, cjkOf, madeBold, standFor, toHaveSigns } = require("./stand");
const { cjkLanguage, clusters } = require("./text");

const ALPHABET = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}]/u;
const STROKE = "\u0338";

// Whether words are spelled with this letter. Unicode counts signs as Latin too that no word
// needs, such as Ⅳ and the wide Ａ of Japanese, and a font may well leave those to another. A
// letter that somebody struck out is none either.
const isSpelledWith = (letter) =>
  ALPHABET.test(letter) && /^\p{L}/u.test(letter) && !letter.includes(STROKE) && letter.normalize("NFKC") === letter.normalize("NFC");

const signsOf = (texts) => [...new Set(clusters(texts.join(" ")))];
const alphabetIn = (texts) => signsOf(texts).filter(isSpelledWith);
// The signs with a stroke that stand in the words as one character, such as ≠.
const struckIn = (texts) => signsOf(texts).filter((sign) => [...sign].length === 1 && sign.normalize("NFD").includes(STROKE));
const hasMore = (letters) => letters.some((letter) => /[^a-z]/i.test(letter));

// Those signs that are the mirror image of one another, two by two: between words from right to
// left Chrome draws the other one, of a font that has it.
const MIRRORED = "∉∌∤⫮≮≯≰≱≴≵≸≹⊀⊁⊄⊅⊈⊉⋠⋡⋢⋣⋪⋫⋬⋭";
const mirrorOf = (sign) => (MIRRORED.includes(sign) ? MIRRORED[MIRRORED.indexOf(sign) ^ 1] : "");

// ─── in the page ──────────────────────────────────────────────────────────

// One line of the same letters in each of these styles, and nothing else.
function writeLetters(styles, letters) {
  document.body.replaceChildren(
    ...styles.map((style) => Object.assign(document.createElement("p"), { textContent: letters.join(" "), style })),
  );
}

// Writes each { font, letters } once, in a line of its own, and gives for each the letters
// whose accent comes beside them. An accent over its letter reaches out as far on both sides. A
// font that has the letter and the accent and no place for it draws the accent 0.37 to 0.74 of
// the letters' height to the right; no accent in its place comes over 0.23. The caron of d, l
// and t stands beside them by right. Of a sign with a stroke it is told from .1 on, as that is
// asked only where the stroke is a piece of its own. The plain sign can come from another font
// there, a wider one, so a stroke that reaches out of the sign's own room is told too.
function writeAccents(asked) {
  const pen = penFor(languageHere());
  const reach = (text) => {
    const { actualBoundingBoxLeft, actualBoundingBoxRight, width } = pen.measureText(text);
    return [actualBoundingBoxLeft, actualBoundingBoxRight, width];
  };
  const isBeside = (letter) => {
    const [bare, ...marks] = letter.normalize("NFD");
    const struck = marks.includes("\u0338");
    if (!struck && !marks.some((one) => one >= "\u0300" && one <= "\u030c")) return false;
    if (marks.includes("\u030c") && "dltL".includes(bare)) return false;
    const [[left, right, width], [from, to]] = [reach(letter), reach(bare)];
    const further = right - to - (left - from);
    return struck ? Math.max(further, right - width) > 0.1 * 100 : further > 0.3 * 100;
  };
  const lines = asked.map(({ font, letters }) => Object.assign(document.createElement("p"), { textContent: letters.join(""), style: `font:${font}` }));
  document.body.replaceChildren(...lines);
  // Laid out before Chrome is asked for the fonts, else it tells of none.
  document.body.getBoundingClientRect();
  return asked.map(({ font, letters }) => {
    pen.font = font;
    return letters.filter(isBeside);
  });
}

// Whether each of these fonts, called by its PostScript name, has the sign itself. One that makes
// it of two pieces, or that Chrome drew a box with, is no help: a face for the sign alone has none
// of its pieces.
function haveSigns(asked, probes) {
  const pen = penFor(languageHere());
  return Promise.all(asked.map(async ({ bare, sign, font }, at) => {
    const name = `easycarouselkit try ${at}`;
    const face = new FontFace(name, `local(${JSON.stringify(font)})`, { unicodeRange: `U+${sign.codePointAt(0).toString(16)}` });
    if (!(await face.load().then(() => true, () => false))) return false;
    document.fonts.add(face);
    const [one, other] = probes.map((probe) => {
      pen.font = `${bare}"${name}", "${probe}"`;
      return pen.measureText(sign).width;
    });
    document.fonts.delete(face);
    return Math.abs(one - other) < 1;
  }));
}

// Where the slide on the page shows one of these signs: { font, letters }, the sign alone in the
// font its words ask for there, each once.
function signsShown(signs) {
  const found = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode()); ) {
    const here = signs.filter((sign) => node.data.includes(sign));
    if (!here.length || !shown(node.parentElement)) continue;
    const style = getComputedStyle(node.parentElement);
    const font = canvasFont(style, 100, style.fontFamily);
    for (const sign of here) found.set(`${sign} ${font}`, { font, letters: [sign] });
  }
  return [...found.values()];
}

// ─── how letters came out ─────────────────────────────────────────────────

const lacking = (page) => page.evaluate(`lettersLacking(${JSON.stringify(PROBES.map(([name]) => name))})`);
const run = (page, work, ...given) => page.evaluate(`(${work})(${given.map((one) => JSON.stringify(one)).join()})`);

// Draws each { font, letters } in a line of its own and gives for each { beside, fonts }: the
// letters with their accent beside them, and the fonts that drew the line, as Chrome tells them.
async function linesDrawn(page, asked) {
  const beside = await run(page, writeAccents, asked);
  await page.call("DOM.enable");
  await page.call("CSS.enable");
  const { root } = await page.call("DOM.getDocument", { depth: 0 });
  const { nodeIds } = await page.call("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "body > p" });
  const lines = [];
  for (const [at, nodeId] of nodeIds.entries()) {
    lines.push({ beside: beside[at], fonts: (await page.call("CSS.getPlatformFontsForNode", { nodeId })).fonts });
  }
  return lines;
}

// Whether the one sign of such a line has its stroke beside it: only one that is drawn in pieces.
const isApart = ({ beside, fonts }) => beside.length > 0 && fonts.reduce((sum, one) => sum + one.glyphCount, 0) > 1;

// How many letters each of the fonts of a line drew, as a Map from its family, the most first.
function countsOf(fonts) {
  const by = new Map();
  for (const { familyName, glyphCount } of fonts) by.set(familyName, (by.get(familyName) || 0) + glyphCount);
  return new Map([...by].sort(([, one], [, other]) => other - one));
}
const strays = (fonts) => [...countsOf(fonts).values()].slice(1).reduce((sum, one) => sum + one, 0);

// What is wrong with letters as some lists of families draw them, for each of `ways`, which
// holds a { font, letters } for each style: `beside`, the letters with their accent beside
// them, and `wrong`, how many those are and how many come out of another font than the rest.
async function drawnBy(page, ways) {
  const lines = await linesDrawn(page, ways.flat());
  return ways.map((way) => {
    const own = lines.splice(0, way.length);
    return {
      beside: [...new Set(own.flatMap((line) => line.beside))],
      wrong: own.reduce((sum, line) => sum + line.beside.length + strays(line.fonts), 0),
    };
  });
}

// The letters of one of those ways that come out of another font than most: asked one by one,
// as Chrome tells the fonts of a line and not which letter each drew.
async function strayLetters(page, way) {
  const found = new Set();
  for (const { font, letters } of way) {
    const [whole, ...each] = await linesDrawn(page, [letters, ...letters.map((letter) => [letter])].map((some) => ({ font, letters: some })));
    const [most] = countsOf(whole.fonts).keys();
    each.forEach(({ fonts }, at) => fonts.some(({ familyName }) => familyName !== most) && found.add(letters[at]));
  }
  return [...found];
}

// Of the letters each style asks for, those its first family leaves to the ones behind it:
// all, where that is the computer's own.
async function leftOver(page, styles, letters) {
  await run(page, writeLetters, styles, letters);
  const asked = await lacking(page);
  const left = asked.map(({ bare, families, from }) => ({
    bare, letters: GENERAL.test(families[0]) ? letters : from.flatMap((one) => one.letters),
  }));
  return left.filter((one) => one.letters.length);
}

// Whether the computer's first font has a sign of its own for this letter.
async function systemHas(page, letter) {
  await run(page, writeLetters, ["font:16px system-ui"], [letter]);
  const [{ from }] = await lacking(page);
  return !from.length;
}

// Whether the letters of some families, those of commands, are all as wide.
async function isEven(page, families) {
  return run(page, (font) => {
    const pen = Object.assign(penFor(languageHere()), { font });
    return pen.measureText("i").width === pen.measureText("m").width;
  }, `100px ${families}`);
}

// ─── what goes before the computer's font ─────────────────────────────────

// Which family goes before the computer's first font for these letters, as { whole, beside,
// strays }: `first`, or null, where the letters come out well as it is, else the first that
// mends most. `rows` holds the families to try, a later row only where the one before has left
// something, and where it `gives` something up only where accents are still beside their letters.
// `listOf(whole)` is the list behind the brand's font. `beside` holds the letters
// that none of them mends here, `strays` those that come out of another font than the rest.
async function wholeFor(page, { styles, letters, rows, gives = false, listOf, first = null }) {
  const asItIs = { whole: first, beside: [], strays: [] };
  const left = hasMore(letters) ? await leftOver(page, styles, letters) : [];
  if (!left.length) return asItIs;
  const inFront = (whole) => left.map(({ bare, letters }) => ({ font: `${bare}${listOf(whole).join(", ")}`, letters }));
  let best = { whole: first, ...(await drawnBy(page, [inFront(first)]))[0] };
  if (!best.wrong) return asItIs;
  for (const families of rows) {
    const others = (await drawnBy(page, families.map(inFront))).map((one, at) => ({ whole: families[at], ...one }));
    best = others.reduce((best, one) => (one.wrong < best.wrong ? one : best), best);
    if (!best.beside.length && (gives || !best.wrong)) break;
  }
  const { whole, beside, wrong } = best;
  return { whole, beside, strays: wrong > beside.length ? await strayLetters(page, inFront(whole)) : [] };
}

const weightIn = (bare) => bare.split(" ")[1]; // of "normal 700 normal 100px"
const isBold = (bare) => Number(weightIn(bare)) >= 600; // from here on Chrome makes a regular face bold

// Signs the fonts of a list draw, each with `isMade`: whether it stands in bold words and the list
// has the same font for those as for others, as a family made for signs has.
async function withMade(page, signs, list) {
  const plain = await linesDrawn(page, signs.map(({ bare, sign }) => ({ font: `${bare.replace(/ \d+ /, " 400 ")}${list}`, letters: [sign] })));
  return signs.map((one, at) => ({ ...one, isMade: isBold(one.bare) && plain[at].fonts[0].postScriptName === one.font }));
}

// The rule of a face for one sign. One that Chrome is to make bold is called regular, as Chrome
// draws a face that is called bold as it is, thin among bold words. It has a name of its own: of
// one name Chrome takes the bold faces alone for bold words, and would not find it beside them.
function ruleFor({ bare, sign, font, isMade = false }, name) {
  const range = [sign, mirrorOf(sign)].filter(Boolean).map((one) => `U+${one.codePointAt(0).toString(16)}`).join();
  const [face, weight] = isMade ? [madeBold(name), "400"] : [name, weightIn(bare)];
  return `@font-face{font-family:${face};src:local(${JSON.stringify(font)});font-weight:${weight};unicode-range:${range}}`;
}

// Signs with a stroke whose stroke comes beside them, drawn by a font that has them in one
// piece: a face for these signs alone, called `name`, so that the words keep their own font, and
// one of that name made bold.
// `now` is the list behind the font each style asks for, which can be the one that does it, and
// `others` are those to try. For a family that is not here Chrome takes a font of its own, once
// the regular DejaVu Sans for bold words, so what it answers there is good only where no family of
// the lists has the sign itself. Gives { css, faces, apart }: the rules of those faces, "" where
// all signs come out well as it is, the names that have rules, and the signs none mends.
async function strokesFor(page, { styles, signs, name, now, others }) {
  if (!signs.length) return { css: "", faces: [], apart: [] };
  await run(page, writeLetters, styles, signs);
  const behindOwn = ([own]) => (GENERAL.test(own) ? now : `${own}, ${now}`);
  const asked = (await lacking(page)).flatMap(({ bare, families }) => signs.map((sign) => ({ bare, sign, first: behindOwn(families) })));
  const linesOf = (some, listOf) => linesDrawn(page, some.map((one) => ({ font: `${one.bare}${listOf(one)}`, letters: [one.sign] })));
  const lines = await linesOf(asked, ({ first }) => first);
  const withFont = (some, lines) => some.map((one, at) => ({ ...one, font: lines[at].fonts[0].postScriptName }));
  const drawn = withFont(asked, lines).filter((_, at) => !isApart(lines[at]));
  let open = asked.filter((_, at) => isApart(lines[at]));
  const broken = new Set(open.map(({ sign }) => sign));
  const isGeneral = (list) => list.split(", ").every((one) => GENERAL.test(one));
  for (const [list, family] of [...others.map((one) => [one, !isGeneral(one) && unquoted(one)]), ...others.map((one) => [one])]) {
    if (!open.length) break;
    const lines = await linesOf(open, () => list);
    const tried = withFont(open, lines);
    const have = await run(page, haveSigns, tried, PROBES.map(([name]) => name));
    const isGood = (_, at) => have[at] && (!family || lines[at].fonts[0].familyName === family);
    drawn.push(...(await withMade(page, tried.filter(isGood), list)));
    open = open.filter((one, at) => !isGood(one, at));
  }
  const css = drawn.filter(({ sign }) => broken.has(sign)).map((one) => ruleFor(one, name)).join("\n");
  const faces = [name, madeBold(name)].filter((face) => css.includes(`font-family:${face};`));
  return { css, faces, apart: [...new Set(open.map(({ sign }) => sign))] };
}

// Families that would mend what is left as it is, by their names, as { letters, signs }: for each
// the first that is not on this computer, or null. One that mends both is named for both. One
// whose name a font of the call has would not be used.
async function helpFor(page, { beside, strays, apart }) {
  const firstAbsent = async (families) => {
    const lines = await linesDrawn(page, families.map((one) => ({ font: `16px ${one}`, letters: ["n"] })));
    const isAbsent = (one, at) => lines[at].fonts.every(({ familyName, isCustomFont }) => familyName !== unquoted(one) && !isCustomFont);
    return families.find(isAbsent) || null;
  };
  const signs = apart.length ? await firstAbsent(toHaveSigns()) : null;
  const letters = !beside.length && !strays.length ? null : WHOLE.includes(signs) ? signs : await firstAbsent(WHOLE);
  return { letters: nameOf(letters), signs: nameOf(signs) };
}

// Of these signs, those whose stroke stands beside them on the slide that is laid out on this
// page, each asked in the fonts it has there: standOn() asks for every sign in the fonts of all
// words, also in one that no slide has it in. The page holds no slide after it.
async function signsApart(page, signs) {
  if (!signs.length) return [];
  const asked = await run(page, signsShown, signs);
  const lines = await linesDrawn(page, asked);
  return asked.filter((_, at) => isApart(lines[at])).map(({ letters }) => letters[0]);
}

// The styles the words of the slides have, as CSS writes a font.
function stylesOf({ title, body }) {
  const style = (name, weight, stretch) => `font:${weight} 16px ${family(name, "")};font-stretch:${stretch || "100%"}`;
  return [style(title.family, title.weight, title.stretch), style(body.family, body.weight), style(body.family, body.strong)];
}

// All families of commands, as { list, css, whole, beside, strays, apart }: those of wholeFor()
// and strokesFor(). The computer's own font for them has a few scripts alone, so `others` stand
// behind it. Letters that are all as wide are given up only where accents would else stand
// beside them.
async function fontsOfCommands(page, { commands, weight, mono, others }) {
  const own = mono.own ? [mono.own] : [];
  const styles = [`font:${weight} 16px ${[...own, mono.computers].join(", ")}`];
  const letters = alphabetIn(commands);
  const listOf = (whole) => [...(whole ? [whole] : []), mono.computers, ...others];
  const gives = hasMore(letters) && (await isEven(page, mono.computers));
  const found = await wholeFor(page, { styles, letters, rows: [WHOLE_MONO, WHOLE], gives, listOf });
  const list = listOf(found.whole);
  const struck = await strokesFor(page, {
    styles, signs: struckIn(commands), name: SIGNS.commands, now: list.join(", "), others: [mono.computers, ...WHOLE_MONO, ...WHOLE, ...FOR_SIGNS],
  });
  return { ...found, ...struck, list: [...struck.faces, ...own, ...list].join(", ") };
}

const nameOf = (whole) => whole && unquoted(whole);

// What none of some answers mends, together.
function amissIn(...some) {
  const joined = (key) => [...new Set(some.flatMap((one) => one[key] || []))];
  return { beside: joined("beside"), strays: joined("strays"), apart: joined("apart") };
}

// What stands behind the brand's fonts in one run. `texts` are the words of the slides and
// their sign, `commands` those in a code font, `name` the brand's name, or "" where no slide can
// have it, `lang` the language the lines are broken by, `fonts` those of brand.js, and `mono` the
// font of commands as { own, computers }: the brand's, or null, and the computer's.
//
//   stand    the families behind the brand's font, as CSS writes a list of them
//   titled   the same in titles
//   named    the same for the brand's name, which is judged by itself, as it may be on no slide
//   mono     all families of commands
//   css      the faces for signs with a stroke, "" where none is needed
//   before   { words, name, commands }: the family that goes before the computer's first font
//            there, by its name, or null
//   amiss    { words, name, help }: what no font here mends, both as { beside, strays, apart }:
//            letters with their accent beside them, letters from another font than the rest, and
//            signs with their stroke beside them in the font of some words, though maybe not of
//            those that have them (signsApart()); `help` has the families that would mend them
//
// A page is opened only where the words hold letters with accents, signs with a stroke, or signs
// of Chinese that the computer's first font may draw as another language does.
async function standOn(browser, { texts, commands, name, lang, fonts, mono }) {
  const files = fonts.from === "fonts";
  const cjk = cjkOf(lang) || cjkLanguage(texts);
  const all = [...texts, name];
  const [han] = files ? [] : all.join("").match(/\p{Script=Han}/u) || [];
  const isPlain = !han && !hasMore([...alphabetIn([...all, ...commands]), ...struckIn([...all, ...commands])]);
  const { faces } = fonts;
  const page = isPlain ? null : await browser.openPage(documentOf([], { css: "", faces, lang }), { width: 320, height: 320, files: filesOf(faces) });
  try {
    const cjkFirst = Boolean(han) && (await systemHas(page, han));
    const behindIn = (words) => (whole) => behind(standFor(words, cjk), { files, whole, cjkFirst });
    const styles = stylesOf(fonts);
    const words = await wholeFor(page, { styles, letters: alphabetIn(texts), rows: [WHOLE], listOf: behindIn(texts) });
    // The name is drawn as a title, in the font of the words where that draws it well.
    const title = styles.slice(0, 1);
    const named = await wholeFor(page, {
      styles: title, letters: alphabetIn([name]), rows: [WHOLE], listOf: behindIn(all), first: words.whole,
    });
    const signsOver = (list, styles, texts, face) =>
      strokesFor(page, { styles, signs: struckIn(texts), name: face, now: list.join(", "), others: ["system-ui", ...WHOLE, ...FOR_SIGNS] });
    const [stand, called] = [behindIn(texts)(words.whole), behindIn(all)(named.whole)];
    // Each has a face of its own, as the title's font can have a sign whole that the other has not.
    const inTitles = await signsOver(stand, title, texts, SIGNS.titles);
    const inWords = await signsOver(stand, styles.slice(1), texts, SIGNS.words);
    const inName = await signsOver(called, title, [name], SIGNS.name);
    const typed = await fontsOfCommands(page, { commands, weight: fonts.body.weight, mono, others: standFor(texts, cjk) });
    return {
      stand: [...inWords.faces, ...stand].join(", "),
      titled: [...inTitles.faces, ...stand].join(", "),
      named: [...inName.faces, ...called].join(", "),
      mono: typed.list,
      css: [inTitles, inWords, inName, typed].map(({ css }) => css).filter(Boolean).join("\n"),
      before: { words: nameOf(words.whole), name: nameOf(named.whole), commands: nameOf(typed.whole) },
      amiss: {
        words: amissIn(words, inTitles, inWords, typed), name: amissIn(named, inName),
        help: await helpFor(page, amissIn(words, inTitles, inWords, typed, named, inName)),
      },
    };
  } finally {
    if (page) await page.close();
  }
}

module.exports = { signsApart, standOn };
